import { useEffect, useState } from "react";
import { Gauge, Loader2, Save } from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { NOME_SERVICO, dolar, nivelDoGasto, useGastos, useSalvarLimites } from "../services/gastos";

const campo =
  "h-10 w-full rounded-lg border border-border bg-white px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/10";

function Barra({ titulo, usado, limite, alerta }: { titulo: string; usado: number; limite: number; alerta: number }) {
  const { fracao, nivel } = nivelDoGasto(usado, limite, alerta);
  return (
    <div className="rounded-xl border border-border bg-white p-4">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium">{titulo}</span>
        <span className="text-sm tabular-nums text-muted-foreground">
          <strong className="text-foreground">{dolar(usado)}</strong> de {dolar(limite)}
        </span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={titulo} aria-valuenow={Math.round(fracao * 100)} aria-valuemin={0} aria-valuemax={100}>
        <div
          className={cn("h-full rounded-full transition-all", nivel === "ok" ? "bg-success" : nivel === "alerta" ? "bg-warning" : "bg-destructive")}
          style={{ width: `${Math.min(fracao, 1) * 100}%` }}
        />
      </div>
      {nivel === "estourado" && <p className="mt-2 text-xs text-destructive">Limite atingido: a IA fica pausada até virar o período.</p>}
      {nivel === "alerta" && <p className="mt-2 text-xs text-warning">Passou de {alerta}% do limite.</p>}
    </div>
  );
}

/**
 * Configurações → Limite de gastos. Toda chamada de IA (Claude, transcrição,
 * assistente) reserva o custo antes; passou do limite do dia ou do mês, não chama.
 * Só administrador altera (o banco confere).
 */
export function LimiteGastosSettings() {
  const { data, isLoading, error } = useGastos();
  const salvarLimites = useSalvarLimites();
  const { toast } = useToast();
  const [dia, setDia] = useState("5");
  const [mes, setMes] = useState("60");
  const [alerta, setAlerta] = useState("80");
  const [ativo, setAtivo] = useState(true);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!data) return;
    setDia(String(data.limite_dia_usd));
    setMes(String(data.limite_mes_usd));
    setAlerta(String(data.alerta_pct));
    setAtivo(data.ativo);
  }, [data]);

  const numero = (v: string) => Number(v.replace(",", "."));
  const valido = [numero(dia), numero(mes)].every((n) => Number.isFinite(n) && n >= 0)
    && Number.isInteger(numero(alerta)) && numero(alerta) >= 1 && numero(alerta) <= 100;

  const salvar = async () => {
    setSalvando(true);
    try {
      await salvarLimites({ dia: numero(dia), mes: numero(mes), alerta: numero(alerta), ativo });
      toast({ title: "Limite de gastos salvo" });
    } catch (e) {
      toast({ title: "Não salvou", description: (e as Error).message, variant: "destructive" });
    } finally {
      setSalvando(false);
    }
  };

  if (isLoading) return <div className="flex items-center gap-2 p-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Carregando…</div>;
  if (error || !data) return <p className="p-6 text-sm text-destructive">Não consegui ler os gastos agora.</p>;

  const servicos = Object.entries(data.por_servico ?? {}).sort((a, b) => b[1] - a[1]);

  return (
    <div className="max-w-3xl space-y-5">
      <header>
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Gauge className="h-5 w-5 text-primary" />Limite de gastos com IA</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Antes de cada uso da IA (copiloto, resumos, Central, transcrição de áudio, assistente), o CRM confere quanto já foi gasto.
          Se passar do limite do dia ou do mês, a IA pausa até o próximo período. Dia e mês no horário de Brasília.
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2">
        <Barra titulo="Hoje" usado={data.hoje_usd} limite={data.limite_dia_usd} alerta={data.alerta_pct} />
        <Barra titulo="Este mês" usado={data.mes_usd} limite={data.limite_mes_usd} alerta={data.alerta_pct} />
      </div>

      <div className="rounded-xl border border-border bg-white p-4 text-sm">
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-muted-foreground">
          <span><strong className="tabular-nums text-foreground">{data.chamadas_mes}</strong> usos da IA no mês</span>
          <span><strong className={cn("tabular-nums", data.bloqueios_hoje ? "text-destructive" : "text-foreground")}>{data.bloqueios_hoje}</strong> pedidos barrados hoje</span>
        </div>
        {servicos.length > 0 && (
          <ul className="mt-3 space-y-1">
            {servicos.map(([s, v]) => (
              <li key={s} className="flex justify-between gap-3">
                <span>{NOME_SERVICO[s] ?? s}</span>
                <span className="tabular-nums">{dolar(v)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <section className="rounded-xl border border-border bg-white p-5">
        <h3 className="text-sm font-semibold">Limites</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <label className="text-xs font-medium text-muted-foreground">Por dia (US$)
            <input className={cn(campo, "mt-1")} inputMode="decimal" value={dia} onChange={(e) => setDia(e.target.value)} />
          </label>
          <label className="text-xs font-medium text-muted-foreground">Por mês (US$)
            <input className={cn(campo, "mt-1")} inputMode="decimal" value={mes} onChange={(e) => setMes(e.target.value)} />
          </label>
          <label className="text-xs font-medium text-muted-foreground">Avisar a partir de (%)
            <input className={cn(campo, "mt-1")} inputMode="numeric" value={alerta} onChange={(e) => setAlerta(e.target.value)} />
          </label>
        </div>
        <label className="mt-4 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} className="h-4 w-4 accent-primary" />
          Limite ligado (desligado, a IA não para, mas os gastos continuam anotados)
        </label>
        <div className="mt-5 flex items-center gap-3">
          <button
            onClick={() => void salvar()}
            disabled={!valido || salvando}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-white disabled:opacity-50"
          >
            {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Salvar
          </button>
          <span className="text-xs text-muted-foreground">Só administradores podem alterar.</span>
        </div>
      </section>
    </div>
  );
}
