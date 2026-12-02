// Limitador de gastos com IA (tabelas crm_limites_gasto e crm_gastos).
//
// Antes de cada chamada paga: reserva o custo estimado. Se a soma do dia ou do
// mês passar do limite da clínica, a chamada NÃO acontece (LimiteAtingido).
// Depois da resposta: confirma o custo real pelos tokens usados. Se a chamada
// falhar, a reserva é cancelada.
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

// US$ por milhão de tokens (entrada, saída).
const PRECOS: Record<string, { in: number; out: number }> = {
  "claude-opus-5-5": { in: 4, out: 20 },
  "gpt-4o-mini": { in: 0.15, out: 0.6 },
  "gpt-4o": { in: 2.5, out: 10 },
  "gpt-4.1": { in: 2, out: 8 },
  "gpt-4.1-mini": { in: 0.4, out: 1.6 },
  "gpt-4.1-nano": { in: 0.1, out: 0.4 },
  "gpt-5": { in: 1.25, out: 10 },
  "gpt-5-mini": { in: 0.25, out: 2 },
  "gpt-5-nano": { in: 0.05, out: 0.4 },
  "google/gemini-2.5-flash": { in: 0.3, out: 2.5 },
  "google/gemini-2.5-flash:audio": { in: 1, out: 2.5 },
};
// Modelo fora da tabela: conta pelo preço mais alto, para não estourar.
const PRECO_DESCONHECIDO = { in: 5, out: 25 };

export function precoDe(modelo: string) {
  const m = modelo.toLowerCase();
  if (PRECOS[m]) return PRECOS[m];
  // versões com data (ex.: gpt-4o-mini-2024-07-18) caem no nome base
  const base = Object.keys(PRECOS).sort((a, b) => b.length - a.length).find((k) => m.startsWith(k));
  return base ? PRECOS[base] : PRECO_DESCONHECIDO;
}

/** Custo estimado: texto de entrada (~3,5 caracteres por token) + o máximo de saída. */
export function estimar(modelo: string, caracteresEntrada: number, maxSaida: number) {
  const p = precoDe(modelo);
  return (Math.ceil(caracteresEntrada / 3.5) * p.in + maxSaida * p.out) / 1_000_000;
}

export interface Uso {
  modelo: string;
  tokensIn: number;
  tokensOut: number;
  /** custo informado pelo provedor (OpenRouter), quando houver */
  custoUsd?: number;
}

/** Uso de uma resposta do Claude (SDK da Anthropic). */
// deno-lint-ignore no-explicit-any
export function usoClaude(resposta: any, modelo: string): Uso {
  const u = resposta?.usage ?? {};
  const cacheEscrita = Number(u.cache_creation_input_tokens ?? 0);
  const cacheLeitura = Number(u.cache_read_input_tokens ?? 0);
  return {
    modelo: resposta?.model ?? modelo,
    // escrita no cache custa 1,25x e leitura 0,1x a entrada normal
    tokensIn: Math.ceil(Number(u.input_tokens ?? 0) + cacheEscrita * 1.25 + cacheLeitura * 0.1),
    tokensOut: Number(u.output_tokens ?? 0),
  };
}

/** Uso de uma resposta no formato OpenAI/OpenRouter (chat/completions). */
// deno-lint-ignore no-explicit-any
export function usoChat(resposta: any, modelo: string): Uso {
  const u = resposta?.usage ?? {};
  const custo = Number(u.cost);
  return {
    modelo,
    tokensIn: Number(u.prompt_tokens ?? 0),
    tokensOut: Number(u.completion_tokens ?? 0),
    custoUsd: Number.isFinite(custo) && custo > 0 ? custo : undefined,
  };
}

export class LimiteAtingido extends Error {
  constructor(public motivo: "dia" | "mes", public usado: number, public limite: number) {
    super(
      `Limite de gastos com IA ${motivo === "dia" ? "de hoje" : "do mês"} atingido ` +
        `(US$ ${usado.toFixed(2)} de US$ ${Number(limite).toFixed(2)}). ` +
        "Um administrador pode ajustar em Configurações > Limite de gastos.",
    );
  }
}

let admin: SupabaseClient | null = null;
const db = () =>
  (admin ??= createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!));

/**
 * Reserva, chama e confirma. `servico`: claude | transcricao | assistente.
 * `funcao`: edge function e ação, para o painel (ex.: "crm-ativacao:escrever").
 */
export async function comLimite<T>(
  p: { org: string; servico: string; funcao: string; modelo: string; estimado: number },
  chamar: () => Promise<T>,
  uso: (r: T) => Uso,
): Promise<T> {
  const { data, error } = await db().rpc("crm_gasto_reservar", {
    _org: p.org,
    _servico: p.servico,
    _funcao: p.funcao,
    _estimado: Math.max(p.estimado, 0.000001),
  });
  // sem conseguir reservar, não chama: o limite existe para não extrapolar
  if (error) throw new Error(`Não consegui conferir o limite de gastos: ${error.message}`);
  const r = data as { ok: boolean; id?: string; motivo?: "dia" | "mes"; usado?: number; limite?: number };
  if (!r?.ok || !r.id) throw new LimiteAtingido(r?.motivo ?? "dia", Number(r?.usado ?? 0), Number(r?.limite ?? 0));

  let resultado: T;
  try {
    resultado = await chamar();
  } catch (e) {
    await db().rpc("crm_gasto_cancelar", { _id: r.id });
    throw e;
  }
  try {
    const u = uso(resultado);
    const preco = precoDe(u.modelo);
    const custo = u.custoUsd ?? (u.tokensIn * preco.in + u.tokensOut * preco.out) / 1_000_000;
    await db().rpc("crm_gasto_confirmar", {
      _id: r.id,
      _custo: custo,
      _modelo: u.modelo,
      _tokens_in: u.tokensIn,
      _tokens_out: u.tokensOut,
    });
  } catch (e) {
    // a reserva fica valendo pelo valor estimado (conta por 15 min)
    console.error("gastos confirmar", String((e as Error)?.message ?? e));
  }
  return resultado;
}
