import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCrmContext } from "../provider/CrmProvider";
import { ETAPAS, ORIGENS, etapaDe, origemDe, type EtapaFunil, type OrigemLead } from "../sdk/funil";

// Controle da clínica: de onde vêm os leads e onde eles estão no funil.
// Lê todos os leads da clínica (todas as caixas), porque a pergunta é de gestão
// e não de uma caixa de entrada.

export interface LeadControle {
  status: string | null;
  source: string | null;
  utm: Record<string, unknown> | null;
  created_at: string;
}

export interface MesControle {
  /** "2026-12" */
  chave: string;
  /** "dezembro" */
  nome: string;
  total: number;
  porOrigem: Partial<Record<OrigemLead, number>>;
}

export interface ResumoControle {
  /** Os três últimos meses, do mais antigo para o atual. */
  meses: MesControle[];
  /** Todos os leads da clínica, por etapa. */
  funil: Record<EtapaFunil, number>;
  total: number;
  /** Origens que aparecem nos três meses, na ordem da maior para a menor no mês atual. */
  origens: OrigemLead[];
}

const NOMES_MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

const chaveDoMes = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

export const rotuloOrigem = (origem: OrigemLead) => ORIGENS.find((o) => o.key === origem)?.label ?? origem;

export function resumirLeads(leads: LeadControle[], agora: Date): ResumoControle {
  const meses: MesControle[] = [2, 1, 0].map((atras) => {
    const d = new Date(agora.getFullYear(), agora.getMonth() - atras, 1);
    return { chave: chaveDoMes(d), nome: NOMES_MES[d.getMonth()], total: 0, porOrigem: {} };
  });
  const funil = Object.fromEntries(ETAPAS.map((e) => [e.key, 0])) as Record<EtapaFunil, number>;

  for (const lead of leads) {
    funil[etapaDe(lead.status)] += 1;
    const criado = new Date(lead.created_at);
    if (Number.isNaN(criado.getTime())) continue;
    const mes = meses.find((m) => m.chave === chaveDoMes(criado));
    if (!mes) continue;
    const origem = origemDe(lead.source, true, lead.utm);
    mes.total += 1;
    mes.porOrigem[origem] = (mes.porOrigem[origem] ?? 0) + 1;
  }

  const atual = meses[2];
  const somaNosTresMeses = (o: OrigemLead) => meses.reduce((s, m) => s + (m.porOrigem[o] ?? 0), 0);
  const origens = ORIGENS.map((o) => o.key)
    .filter((o) => somaNosTresMeses(o) > 0)
    .sort((a, b) => (atual.porOrigem[b] ?? 0) - (atual.porOrigem[a] ?? 0) || somaNosTresMeses(b) - somaNosTresMeses(a));

  return { meses, funil, total: leads.length, origens };
}

export interface FraseControle {
  /** "24 leads em dezembro." */
  principal: string;
  /** Quem ainda está na etapa Novo; nulo quando não há ninguém. */
  alerta: string | null;
  apoio: string | null;
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** O estado do mês em uma frase, do jeito que se diria em voz alta. */
export function fraseControle(r: ResumoControle): FraseControle {
  const [, anterior, atual] = r.meses;
  const principal =
    atual.total === 0 ? `Nenhum lead em ${atual.nome} até agora.` : `${plural(atual.total, "lead", "leads")} em ${atual.nome}.`;

  const novos = r.funil.novo;
  const alerta = novos > 0 ? `${novos} ainda ${novos === 1 ? "espera" : "esperam"} o primeiro atendimento.` : null;

  const partes: string[] = [];
  const maior = r.origens[0];
  const doMaior = maior ? (atual.porOrigem[maior] ?? 0) : 0;
  if (atual.total > 0 && doMaior > 0) {
    partes.push(`${rotuloOrigem(maior)} foi a principal origem do mês, com ${doMaior} de ${atual.total}.`);
  }
  if (anterior.total > 0) {
    partes.push(`${anterior.nome.charAt(0).toUpperCase()}${anterior.nome.slice(1)} fechou com ${anterior.total}.`);
  }
  return { principal, alerta, apoio: partes.length ? partes.join(" ") : null };
}

/** Linhas pedidas por vez. O servidor pode devolver menos (o padrão do Supabase é 1.000 no máximo). */
export const TAMANHO_DA_PAGINA = 1000;

/**
 * Lê todas as páginas de uma consulta. O funil e o total são sobre todos os
 * leads da clínica: parar na primeira página mostraria um total menor sem avisar.
 *
 * Só para quando uma página vem vazia. Parar em "veio menos que o pedido" quebraria
 * se o servidor tiver um teto de linhas menor que o tamanho pedido.
 */
export async function lerTodasAsPaginas<T>(
  buscar: (de: number, ate: number) => Promise<T[]>,
  tamanho = TAMANHO_DA_PAGINA,
): Promise<T[]> {
  const tudo: T[] = [];
  for (;;) {
    const pagina = await buscar(tudo.length, tudo.length + tamanho - 1);
    if (pagina.length === 0) return tudo;
    tudo.push(...pagina);
  }
}

export function useControle() {
  const { organizationId } = useCrmContext();
  return useQuery({
    queryKey: ["crm-controle", organizationId],
    enabled: !!organizationId,
    staleTime: 60_000,
    queryFn: async (): Promise<ResumoControle> => {
      const leads = await lerTodasAsPaginas<LeadControle>(async (de, ate) => {
        const { data, error } = await supabase
          .from("crm_leads")
          .select("status, source, utm, created_at")
          .eq("organization_id", organizationId)
          // ordem estável: sem o desempate por id, leads criados no mesmo instante
          // poderiam cair em duas páginas ou em nenhuma
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range(de, ate);
        if (error) throw error;
        return (data ?? []) as unknown as LeadControle[];
      });
      return resumirLeads(leads, new Date());
    },
  });
}
