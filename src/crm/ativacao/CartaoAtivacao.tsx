import { Flame, Lock, MessageCircleWarning, ShieldCheck, Sparkles, Target, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { maskPhone } from "../sdk/phone";
import {
  NOME_OBJECAO,
  estaResolvida,
  resumoEmDia,
  tempoDeEspera,
  type FichaAtivacao,
  type Gaveta,
} from "../services/ativacao";
import { nomeDaFicha } from "./Organizador";

const TEMPERATURA = {
  quente: { rotulo: "Quente", barras: 3, cor: "bg-destructive", texto: "text-destructive" },
  morna: { rotulo: "Morna", barras: 2, cor: "bg-warning", texto: "text-warning" },
  fria: { rotulo: "Fria", barras: 1, cor: "bg-primary/60", texto: "text-primary" },
} as const;

function Termometro({ t }: { t: keyof typeof TEMPERATURA }) {
  const v = TEMPERATURA[t];
  return (
    <span className={cn("inline-flex items-center gap-1 text-[11px] font-semibold", v.texto)} title={`Temperatura: ${v.rotulo}`}>
      <Flame className="h-3.5 w-3.5" />
      <span className="flex items-end gap-0.5" aria-hidden>
        {[1, 2, 3].map((i) => (
          <span key={i} className={cn("w-1 rounded-sm", i <= v.barras ? v.cor : "bg-muted")} style={{ height: 4 + i * 3 }} />
        ))}
      </span>
      {v.rotulo}
    </span>
  );
}

function Linha({ icone: Icone, titulo, children, tom = "neutro" }: {
  icone: typeof Target;
  titulo: string;
  children: React.ReactNode;
  tom?: "neutro" | "trava";
}) {
  return (
    <div className={cn("flex gap-2 rounded-lg px-2.5 py-2 text-xs", tom === "trava" ? "bg-destructive/10" : "bg-muted/60")}>
      <Icone className={cn("mt-0.5 h-3.5 w-3.5 flex-none", tom === "trava" ? "text-destructive" : "text-primary")} />
      <div className="min-w-0">
        <span className="block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{titulo}</span>
        <span className="block leading-snug text-foreground">{children}</span>
      </div>
    </div>
  );
}

/** Leitura do Claude em linha (topo do painel Ativar): gancho, trava, objeção, aprovação. */
export function LeituraAtivacao({ ficha: f }: { ficha: FichaAtivacao }) {
  const r = f.resumo && (f.resumo.versao ?? 1) >= 2 ? f.resumo : null;
  if (!r || (!r.gancho && !r.trava)) return null;
  const precisaAprovar = !!r.aprovacao && !/^n[ãa]o precisa/i.test(r.aprovacao);
  const objecao = r.objecao && r.objecao !== "nenhuma" ? NOME_OBJECAO[r.objecao] : null;
  return (
    <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
      {r.gancho && <Linha icone={Target} titulo="Gancho">{r.gancho}</Linha>}
      {r.trava && (
        <Linha icone={MessageCircleWarning} titulo="O que trava" tom="trava">
          <q className="italic">{r.trava.replace(/^["“]|["”]$/g, "")}</q>
        </Linha>
      )}
      <div className="flex flex-wrap items-center gap-1.5 sm:col-span-2">
        {r.temperatura && <Termometro t={r.temperatura} />}
        {objecao && (
          <span className="inline-flex items-center gap-1 rounded-full border border-destructive/40 px-2 py-0.5 text-[11px] text-destructive">
            <Lock className="h-3 w-3" /> {objecao}
          </span>
        )}
        {r.aprovacao && (
          <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px]",
            precisaAprovar ? "border-warning/50 text-warning" : "border-success/50 text-success")}>
            <ShieldCheck className="h-3 w-3" /> {precisaAprovar ? `Aprovação: ${r.aprovacao}` : "Sem aprovação"}
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Cartão de ativação: em um olhar, o gancho para retomar, o que o paciente diz
 * que trava o fechamento, a objeção, quem precisa aprovar e o próximo passo.
 */
export function CartaoAtivacao({
  ficha: f,
  gaveta,
  resumindo,
  onAtivar,
  selecionavel = false,
  selecionada = false,
  onSelecionar,
}: {
  ficha: FichaAtivacao;
  gaveta: Gaveta;
  resumindo: boolean;
  onAtivar: () => void;
  selecionavel?: boolean;
  selecionada?: boolean;
  onSelecionar?: () => void;
}) {
  const r = f.resumo && (f.resumo.versao ?? 1) >= 2 ? f.resumo : null;
  const resolvida = estaResolvida(f);
  const urgente = gaveta === "parado" || (gaveta === "hoje" && Date.now() - new Date(f.ultimaMsgEm).getTime() > 12 * 3600_000);
  const precisaAprovar = !!r?.aprovacao && !/^n[ãa]o precisa/i.test(r.aprovacao);
  const objecao = r?.objecao && r.objecao !== "nenhuma" ? NOME_OBJECAO[r.objecao] : null;
  const desatualizado = !!r && !resumoEmDia(f);

  return (
    <article
      className={cn(
        "flex min-w-0 flex-col rounded-2xl border bg-card p-3.5 shadow-elevation-sm transition hover:shadow-elevation-md",
        selecionada ? "border-primary ring-1 ring-primary" : "border-border",
        resolvida && "opacity-50",
        selecionavel && "cursor-pointer",
      )}
      onClick={selecionavel ? onSelecionar : undefined}
    >
      <header className="flex items-start gap-2.5">
        {selecionavel && (
          <input type="checkbox" checked={selecionada} onChange={onSelecionar} onClick={(e) => e.stopPropagation()}
            aria-label={`Selecionar ${nomeDaFicha(f)}`} className="mt-1 flex-none" />
        )}
        <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
          {nomeDaFicha(f).charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <strong className="block truncate text-sm font-semibold">{nomeDaFicha(f)}</strong>
          <span className="block truncate text-[11px] text-muted-foreground">
            {f.telefone ? maskPhone(f.telefone) : f.instagram ? "Instagram" : ""}
            {r?.valor ? <> · <b className="text-foreground">{r.valor}</b></> : null}
          </span>
        </div>
        <div className="flex-none text-right">
          <b className={cn("block text-sm tabular-nums", urgente ? "text-destructive" : "text-foreground")}>{tempoDeEspera(f.ultimaMsgEm)}</b>
          {r?.temperatura ? <Termometro t={r.temperatura} /> : (
            <span className="text-[10px] text-muted-foreground">{f.ultimaDirecao === "in" ? "esperando" : "sem resposta"}</span>
          )}
        </div>
      </header>

      {r ? (
        <div className="mt-3 space-y-1.5">
          {r.gancho && <Linha icone={Target} titulo="Gancho">{r.gancho}</Linha>}
          {r.trava && (
            <Linha icone={MessageCircleWarning} titulo="O que trava" tom="trava">
              <q className="italic">{r.trava.replace(/^["“]|["”]$/g, "")}</q>
            </Linha>
          )}
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {objecao && (
              <span className="inline-flex items-center gap-1 rounded-full border border-destructive/40 px-2 py-0.5 text-[11px] text-destructive">
                <Lock className="h-3 w-3" /> {objecao}
              </span>
            )}
            {r.aprovacao && (
              <span
                className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px]",
                  precisaAprovar ? "border-warning/50 text-warning" : "border-success/50 text-success")}
                title={precisaAprovar ? `Aprovação: ${r.aprovacao}` : "Não precisa de aprovação"}
              >
                <ShieldCheck className="h-3 w-3" /> {precisaAprovar ? r.aprovacao : "Sem aprovação"}
              </span>
            )}
          </div>
          {desatualizado && (
            <p className="text-[10px] text-muted-foreground">{resumindo ? "Atualizando com a mensagem nova…" : "Chegou mensagem depois desta leitura."}</p>
          )}
        </div>
      ) : (
        <div className="mt-3 rounded-lg bg-muted/60 px-2.5 py-2 text-xs text-foreground/80">
          <p className="line-clamp-3">
            <span className="text-muted-foreground">{f.ultimaDirecao === "in" ? "Paciente: " : "Clínica: "}</span>
            {f.ultimoTexto || "(mídia)"}
          </p>
          <span className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground">
            <Sparkles className="h-3 w-3 text-primary" /> {resumindo ? "Claude lendo a conversa…" : "Leitura do Claude pendente"}
          </span>
        </div>
      )}

      <footer className="mt-3 flex items-center gap-2 border-t border-border pt-3">
        <p className="min-w-0 flex-1 truncate text-xs font-medium" title={r?.proximo ?? ""}>
          {r?.proximo ? <><span className="text-muted-foreground">Próximo: </span>{r.proximo}</> : <span className="text-muted-foreground">{resolvida ? "Resolvido" : "Abra para ver os caminhos"}</span>}
        </p>
        <button
          onClick={(e) => { e.stopPropagation(); onAtivar(); }}
          className="inline-flex h-9 flex-none items-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-semibold text-primary-foreground shadow-elevation-sm hover:brightness-95"
        >
          <Zap className="h-3.5 w-3.5" /> Ativar
        </button>
      </footer>
    </article>
  );
}
