import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCrmContext } from "../provider/CrmProvider";

/** Gastos com IA de hoje e do mês, e os limites da clínica (crm_gastos_resumo). */
export interface ResumoGastos {
  limite_dia_usd: number;
  limite_mes_usd: number;
  alerta_pct: number;
  ativo: boolean;
  hoje_usd: number;
  mes_usd: number;
  por_servico: Record<string, number>;
  chamadas_mes: number;
  bloqueios_hoje: number;
}

export const NOME_SERVICO: Record<string, string> = {
  claude: "Claude (copiloto, resumos, Central, sistema da clínica)",
  transcricao: "Transcrição de áudios",
  assistente: "Assistente e agente automático",
};

export function useGastos() {
  const { organizationId } = useCrmContext();
  return useQuery({
    queryKey: ["crm-gastos", organizationId],
    enabled: !!organizationId,
    refetchInterval: 60_000,
    staleTime: 20_000,
    queryFn: async (): Promise<ResumoGastos | null> => {
      const { data, error } = await supabase.rpc("crm_gastos_resumo" as never);
      if (error) throw error;
      return (data as unknown as ResumoGastos) ?? null;
    },
  });
}

export function useSalvarLimites() {
  const { organizationId } = useCrmContext();
  const qc = useQueryClient();
  return async (v: { dia: number; mes: number; alerta: number; ativo: boolean }) => {
    const { error } = await supabase.rpc("crm_gasto_definir_limites" as never, {
      _dia: v.dia, _mes: v.mes, _alerta: v.alerta, _ativo: v.ativo,
    } as never);
    if (error) throw error;
    await qc.invalidateQueries({ queryKey: ["crm-gastos", organizationId] });
  };
}

/** Fração usada (0 a 1+) e o nível para a cor da barra. */
export function nivelDoGasto(usado: number, limite: number, alertaPct: number) {
  const fracao = limite > 0 ? usado / limite : usado > 0 ? 1 : 0;
  const nivel = fracao >= 1 ? "estourado" : fracao * 100 >= alertaPct ? "alerta" : "ok";
  return { fracao, nivel } as const;
}

export const dolar = (v: number) =>
  `US$ ${Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
