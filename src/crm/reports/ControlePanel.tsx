import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { SkeletonText } from "@/components/ui/skeletons";
import { useCrmContext } from "../provider/CrmProvider";
import { ETAPAS, type EtapaFunil } from "../sdk/funil";
import { formatarDuracao } from "../sdk/duracao";
import { fraseControle, rotuloOrigem, useControle, type ResumoControle } from "../services/controle";
import { useGastos } from "../services/gastos";
import { useSistemaClinica } from "../services/clinica";
import { useReport } from "../services/reports";

/**
 * Controle da clínica: a tela de gestão. Responde três perguntas, nesta ordem:
 * os leads estão chegando, de onde vêm e onde estão parados.
 *
 * Substitui a antiga tela de Relatórios, que tinha cinco abas e só uma com
 * dados. O que ela mostrava de útil (atendimento por conexão) ficou no fim.
 */
export function ControlePanel({ onVerLeads }: { onVerLeads?: () => void }) {
  const { data, isPending, isError, error, refetch, isFetching } = useControle();

  return (
    <div className="mx-auto w-full max-w-[1180px] px-5 py-7 lg:px-12 lg:py-10">
      {isError ? (
        <Aviso
          titulo="Não foi possível carregar o controle"
          texto={(error as Error)?.message ?? "Erro ao consultar os leads."}
          acao={{ rotulo: isFetching ? "Tentando…" : "Tentar de novo", onClick: () => refetch(), ocupado: isFetching }}
        />
      ) : isPending ? (
        <div aria-busy="true" className="max-w-xl space-y-6">
          <SkeletonText lines={3} />
          <SkeletonText lines={5} />
        </div>
      ) : (
        <Conteudo resumo={data} onVerLeads={onVerLeads} />
      )}
    </div>
  );
}

function Conteudo({ resumo, onVerLeads }: { resumo: ResumoControle; onVerLeads?: () => void }) {
  const frase = fraseControle(resumo);
  const novos = resumo.funil.novo;

  return (
    <>
      <p className="text-[13px] text-muted-foreground">Controle da clínica</p>
      <h1 className="mt-3 max-w-[22ch] text-balance text-[clamp(2rem,1.1rem+3vw,3.4rem)] font-semibold leading-[1.06] tracking-[-0.035em] text-foreground">
        {frase.principal}
        {frase.alerta && <span className="text-destructive"> {frase.alerta}</span>}
      </h1>
      {frase.apoio && <p className="mt-4 max-w-[62ch] text-[15px] text-muted-foreground">{frase.apoio}</p>}
      {novos > 0 && onVerLeads && (
        <button
          type="button"
          onClick={onVerLeads}
          className="mt-6 inline-flex min-h-[46px] items-center rounded-full bg-foreground px-6 text-sm font-semibold text-background transition-colors hover:bg-foreground/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Ver os leads
        </button>
      )}

      <Secao titulo="O caminho do paciente" lado={`${resumo.total} ${resumo.total === 1 ? "lead" : "leads"} no CRM`}>
        <Caminho funil={resumo.funil} />
        {resumo.funil.perdido > 0 && (
          <p className="mt-6 text-[13px] text-muted-foreground">
            {resumo.funil.perdido} {resumo.funil.perdido === 1 ? "lead marcado como perdido" : "leads marcados como perdidos"}.
          </p>
        )}
      </Secao>

      <div className="mt-12 grid gap-x-16 gap-y-12 border-t border-border pt-7 lg:grid-cols-[1.25fr_1fr]">
        <Origens resumo={resumo} />
        <Integracoes />
      </div>

      <Atendimento />
    </>
  );
}

function Secao({ titulo, lado, children }: { titulo: string; lado?: string; children: React.ReactNode }) {
  return (
    <section className="mt-12 border-t border-border pt-7">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-xl font-semibold tracking-[-0.02em] text-foreground">{titulo}</h2>
        {lado && <p className="text-[13px] text-muted-foreground">{lado}</p>}
      </div>
      {children}
    </section>
  );
}

/** Etapas na ordem em que o paciente anda; "perdido" sai do trilho e vira nota. */
const PARADAS = ETAPAS.filter((e) => e.key !== "perdido");

const LEGENDA: Record<Exclude<EtapaFunil, "perdido">, string> = {
  novo: "chegaram e ninguém atendeu ainda",
  em_atendimento: "conversa aberta com a equipe",
  aguardando: "proposta feita, esperando a decisão",
  finalizado: "fecharam o tratamento",
};

function Caminho({ funil }: { funil: ResumoControle["funil"] }) {
  return (
    <ol
      className={cn(
        "relative mt-8 grid gap-6 md:grid-cols-4 md:gap-0",
        "before:absolute before:bottom-7 before:left-7 before:top-7 before:w-px before:bg-border",
        "md:before:bottom-auto md:before:left-[12.5%] md:before:right-[12.5%] md:before:h-px md:before:w-auto",
      )}
    >
      {PARADAS.map((etapa) => {
        const n = funil[etapa.key];
        const alerta = etapa.key === "novo" && n > 0;
        return (
          <li key={etapa.key} className="relative grid grid-cols-[56px_1fr] content-start gap-x-4 md:grid-cols-1 md:justify-items-center md:px-2 md:text-center">
            <span className="row-span-3 flex h-14 w-14 items-center justify-center rounded-full border border-border bg-card shadow-sm md:row-span-1">
              <span className={cn("h-3.5 w-3.5 rounded-full", alerta ? "bg-destructive" : n > 0 ? "bg-primary" : "bg-border")} />
            </span>
            <strong
              className={cn(
                "block text-[2.6rem] font-semibold leading-none tracking-[-0.04em] tabular-nums md:mt-4",
                alerta ? "text-destructive" : n > 0 ? "text-foreground" : "text-muted-foreground/60",
              )}
            >
              {n}
            </strong>
            <b className="mt-1.5 block text-sm font-semibold text-foreground">{etapa.label}</b>
            <small className="mt-0.5 block text-[12.5px] text-muted-foreground md:max-w-[20ch]">{LEGENDA[etapa.key as keyof typeof LEGENDA]}</small>
          </li>
        );
      })}
    </ol>
  );
}

function Origens({ resumo }: { resumo: ResumoControle }) {
  const { meses, origens } = resumo;
  const atual = meses[2];
  const maior = Math.max(1, ...origens.map((o) => atual.porOrigem[o] ?? 0));
  const celula = "border-b border-border py-2.5 text-right tabular-nums";
  // A tabela abaixo dispensa as faixas de fundo das listagens: é uma leitura, não uma grade de registros.

  return (
    <section aria-labelledby="controle-origens">
      <h2 id="controle-origens" className="text-xl font-semibold tracking-[-0.02em] text-foreground">
        De onde vêm
      </h2>
      {origens.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">Nenhum lead nos últimos três meses.</p>
      ) : (
        <table className="mt-3 w-full border-collapse text-sm [&_td]:!bg-transparent [&_th]:!bg-transparent [&_thead]:!bg-transparent [&_tr]:!bg-transparent">
          <thead>
            <tr className="text-[12.5px] text-muted-foreground">
              <th scope="col" className="border-b border-border pb-2.5 text-left font-medium">Origem</th>
              {meses.map((m) => (
                <th key={m.chave} scope="col" className="w-14 border-b border-border pb-2.5 text-right font-medium capitalize">
                  {m.nome.slice(0, 3)}
                </th>
              ))}
              <th scope="col" className="hidden w-[34%] border-b border-border sm:table-cell">
                <span className="sr-only">Proporção em {atual.nome}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {origens.map((o) => (
              <tr key={o}>
                <th scope="row" className="border-b border-border py-2.5 text-left font-medium">{rotuloOrigem(o)}</th>
                {meses.map((m, i) => (
                  <td key={m.chave} className={cn(celula, i === 2 && "font-semibold")}>{m.porOrigem[o] ?? 0}</td>
                ))}
                <td className="hidden border-b border-border py-2.5 pl-4 sm:table-cell">
                  <span className="block h-2 rounded-full bg-primary" style={{ width: `${((atual.porOrigem[o] ?? 0) / maior) * 100}%` }} />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-semibold">
              <th scope="row" className="pt-3 text-left">Total</th>
              {meses.map((m) => (
                <td key={m.chave} className="pt-3 text-right tabular-nums">{m.total}</td>
              ))}
              <td className="hidden sm:table-cell" />
            </tr>
          </tfoot>
        </table>
      )}
      <p className="mt-4 max-w-[58ch] text-[12.5px] text-muted-foreground">
        O custo por lead ainda não aparece aqui, porque o gasto de anúncios não entra no CRM.
      </p>
    </section>
  );
}

function Integracoes() {
  const { connections } = useCrmContext();
  const gastos = useGastos();
  const sistema = useSistemaClinica();

  const ligadas = connections.filter((c) => c.status === "connected").length;
  const linhas: { nome: string; detalhe: string; estado: string; tom: "ok" | "atencao" | "neutro" }[] = [
    {
      nome: "WhatsApp e Instagram",
      detalhe: `${ligadas} de ${connections.length} ${connections.length === 1 ? "caixa ligada" : "caixas ligadas"}`,
      estado: connections.length === 0 ? "Sem caixa" : ligadas === connections.length ? "Ativo" : ligadas > 0 ? "Parcial" : "Desligado",
      tom: connections.length > 0 && ligadas === connections.length ? "ok" : "atencao",
    },
  ];

  if (gastos.data) {
    const g = gastos.data;
    linhas.push({
      nome: "Inteligência artificial",
      detalhe: `US$ ${g.mes_usd.toFixed(2)} de US$ ${g.limite_mes_usd.toFixed(2)} no mês`,
      estado: !g.ativo ? "Sem limite" : g.bloqueios_hoje > 0 ? "No limite" : "Ativo",
      tom: g.bloqueios_hoje > 0 ? "atencao" : "ok",
    });
  }

  if (sistema.data) {
    linhas.push({
      nome: `Sistema da clínica (${sistema.data.nome})`,
      detalhe: sistema.data.ativo ? "lê a ficha e os orçamentos do paciente" : "cadastrado, mas desligado",
      estado: sistema.data.ativo ? "Ativo" : "Desligado",
      tom: sistema.data.ativo ? "ok" : "atencao",
    });
  } else if (sistema.isSuccess) {
    linhas.push({ nome: "Sistema da clínica", detalhe: "nenhum sistema cadastrado", estado: "Não ligado", tom: "neutro" });
  }

  return (
    <section aria-labelledby="controle-integracoes">
      <h2 id="controle-integracoes" className="text-xl font-semibold tracking-[-0.02em] text-foreground">
        Integrações
      </h2>
      <ul className="mt-3">
        {linhas.map((l) => (
          <li key={l.nome} className="grid grid-cols-[1fr_auto] items-baseline gap-x-4 border-b border-border py-2.5">
            <b className="text-sm font-semibold text-foreground">{l.nome}</b>
            <span className={cn("text-[13px] font-semibold", l.tom === "ok" ? "text-success" : l.tom === "atencao" ? "text-destructive" : "text-muted-foreground")}>
              {l.estado}
            </span>
            <small className="col-span-2 text-[12.5px] text-muted-foreground">{l.detalhe}</small>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-[12.5px] text-muted-foreground">As conexões são ajustadas em Configurações.</p>
    </section>
  );
}

/** Janela dos últimos 30 dias, contada a partir de agora. */
function ultimosTrintaDias(): { de: string; ate: string } {
  const de = new Date();
  de.setDate(de.getDate() - 30);
  de.setHours(0, 0, 0, 0);
  return { de: de.toISOString(), ate: new Date().toISOString() };
}

/** O que a antiga tela de Relatórios tinha de real: atendimento da caixa escolhida. */
function Atendimento() {
  const { activeConnection } = useCrmContext();
  // Calculada a cada vez que a tela abre (e fixa enquanto está aberta, para a consulta
  // não mudar de chave a cada render). Fora do componente, a data ficava presa ao
  // momento em que o CRM foi carregado.
  const [janela] = useState(ultimosTrintaDias);
  const { data: r, isPending, fetchStatus, isError } = useReport(janela.de, janela.ate);
  if (isPending && fetchStatus === "idle") return null; // sem caixa ativa: não há o que mostrar
  if (isError) return null;

  const itens = r
    ? [
        { rotulo: "Conversas iniciadas", valor: String(r.conversations_period) },
        { rotulo: "Primeira resposta, em média", valor: formatarDuracao(r.avg_first_response_seconds) },
        { rotulo: "Mensagens recebidas", valor: String(r.messages_in) },
        { rotulo: "Mensagens enviadas", valor: String(r.messages_out) },
        { rotulo: "Falhas de envio", valor: String(r.failed_sends) },
      ]
    : [];

  return (
    <Secao titulo="Atendimento nos últimos 30 dias" lado={activeConnection?.displayName ? `caixa ${activeConnection.displayName}` : undefined}>
      {isPending ? (
        <div className="mt-4 max-w-md" aria-busy="true">
          <SkeletonText lines={3} />
        </div>
      ) : itens.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">Nenhuma conversa nesta caixa no período.</p>
      ) : (
        <dl className="mt-5 grid grid-cols-2 gap-x-8 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
          {itens.map((i) => (
            <div key={i.rotulo}>
              <dt className="text-[12.5px] text-muted-foreground">{i.rotulo}</dt>
              <dd className="mt-1 text-2xl font-semibold tracking-[-0.03em] tabular-nums text-foreground">{i.valor}</dd>
            </div>
          ))}
        </dl>
      )}
    </Secao>
  );
}

function Aviso({ titulo, texto, acao }: { titulo: string; texto: string; acao: { rotulo: string; onClick: () => void; ocupado: boolean } }) {
  return (
    <div className="max-w-lg" role="alert">
      <h1 className="text-xl font-semibold text-foreground">{titulo}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{texto}</p>
      <button
        type="button"
        onClick={acao.onClick}
        disabled={acao.ocupado}
        className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-border px-4 text-sm font-medium transition-colors hover:bg-muted disabled:opacity-60"
      >
        <RotateCcw className={cn("h-4 w-4", acao.ocupado && "animate-spin")} />
        {acao.rotulo}
      </button>
    </div>
  );
}
