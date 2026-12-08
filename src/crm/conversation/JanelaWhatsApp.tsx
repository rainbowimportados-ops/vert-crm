import { useEffect, useState } from "react";
import { Clock, Loader2, Lock, RotateCcw, Send } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { useJanela24h } from "../services/ativacao";
import { preencherModelo, primeiroNome, useEnviarModelo, useModelosWhatsApp } from "../services/sendMessage";

function restante(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}min` : `${m}min`;
}

/** Faixa com o estado da janela de 24 h (só para conexões oficiais). */
export function FaixaJanela({ ultimaEntradaEm }: { ultimaEntradaEm: string | null }) {
  const j = useJanela24h(ultimaEntradaEm);
  const acabando = j.aberta && j.restanteMin <= 120;
  return (
    <div
      role="status"
      className={cn(
        "flex items-center gap-1.5 border-b border-border px-4 py-1.5 text-xs font-medium",
        !j.aberta ? "bg-destructive/10 text-destructive" : acabando ? "bg-warning/10 text-warning" : "bg-success/10 text-success",
      )}
    >
      {j.aberta ? <Clock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
      {j.aberta ? `Janela aberta — fecha em ${restante(j.restanteMin)}` : "Janela fechada"}
      <span className="ml-auto hidden font-normal text-muted-foreground sm:inline">WhatsApp oficial · 24 h após a última mensagem do contato</span>
    </div>
  );
}

/**
 * No lugar do campo de mensagem quando a janela fechou: a Meta só aceita
 * modelo aprovado. "Retomar com modelo" abre a prévia já com o primeiro nome
 * do contato; nada sai sem o atendente apertar "Enviar".
 */
export function JanelaFechada({
  conversationId,
  contactName,
}: {
  conversationId: string;
  contactName?: string | null;
}) {
  const { toast } = useToast();
  const modelos = useModelosWhatsApp(conversationId, true);
  const enviarModelo = useEnviarModelo();
  const lista = modelos.data ?? [];
  const [aberto, setAberto] = useState(false);
  const [escolhido, setEscolhido] = useState(0);
  const [valores, setValores] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);
  const modelo = lista[escolhido] ?? null;

  // ao trocar de conversa ou de modelo, começa de novo com o primeiro nome
  useEffect(() => {
    setAberto(false);
    setEscolhido(0);
  }, [conversationId]);
  useEffect(() => {
    if (!modelo) return;
    const nome = primeiroNome(contactName);
    setValores(Array.from({ length: modelo.variaveis }, (_, i) => (i === 0 ? nome : "")));
  }, [modelo, contactName]);

  const completo = !!modelo && valores.length === modelo.variaveis && valores.every((v) => v.trim());
  const texto = modelo ? preencherModelo(modelo.body, valores.map((v) => v.trim())) : "";

  const enviar = async () => {
    if (!modelo || !completo || enviando) return;
    setEnviando(true);
    try {
      await enviarModelo(conversationId, modelo, valores.map((v) => v.trim()));
      setAberto(false);
      toast({ title: "Modelo enviado. Quando o contato responder, a janela abre de novo." });
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : "Não deu para enviar agora.", variant: "destructive" });
    } finally {
      setEnviando(false);
    }
  };

  const semModelo = !modelos.isLoading && !modelos.isError && lista.length === 0;

  return (
    <div className="border-t border-border bg-card px-4 py-3">
      <p className="text-sm text-foreground">
        Passaram 24h desde a última mensagem do contato. Envie um modelo aprovado para retomar a conversa.
      </p>

      {!aberto && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAberto(true)}
            disabled={!lista.length}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {modelos.isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
            Retomar com modelo
          </button>
          {modelos.isLoading && <span className="text-xs text-muted-foreground">Consultando modelos aprovados…</span>}
          {semModelo && (
            <span className="text-xs text-muted-foreground">
              O modelo de retomada está em análise na Meta. O botão libera sozinho quando for aprovado.
            </span>
          )}
          {modelos.isError && (
            <span className="text-xs text-destructive">
              {modelos.error instanceof Error ? modelos.error.message : "Não foi possível consultar os modelos."}{" "}
              <button type="button" className="underline" onClick={() => modelos.refetch()}>Tentar de novo</button>
            </span>
          )}
        </div>
      )}

      {aberto && modelo && (
        <div className="mt-3 space-y-3 rounded-2xl border border-border bg-background p-3">
          {lista.length > 1 && (
            <label className="block text-xs font-medium text-muted-foreground">
              Modelo
              <select
                value={escolhido}
                onChange={(e) => setEscolhido(Number(e.target.value))}
                className="mt-1 block w-full rounded-lg border border-input bg-background px-2 py-1.5 text-sm text-foreground"
              >
                {lista.map((m, i) => (
                  <option key={`${m.name}-${m.language}`} value={i}>{m.name.replace(/_/g, " ")}</option>
                ))}
              </select>
            </label>
          )}

          {valores.map((v, i) => (
            <label key={i} className="block text-xs font-medium text-muted-foreground">
              {i === 0 ? "Nome do contato" : `Campo {{${i + 1}}}`}
              <Input
                value={v}
                maxLength={60}
                onChange={(e) => setValores((atual) => atual.map((x, j) => (j === i ? e.target.value : x)))}
                className="mt-1 h-9"
                placeholder={i === 0 ? "Primeiro nome" : ""}
              />
            </label>
          ))}

          <div>
            <p className="mb-1 text-xs font-medium text-muted-foreground">O contato vai receber:</p>
            <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-primary/10 px-3 py-2 text-sm text-foreground whitespace-pre-wrap">
              {texto}
            </div>
            {modelo.buttons.length > 0 && (
              <div className="ml-auto mt-1 flex max-w-[85%] flex-wrap justify-end gap-1">
                {modelo.buttons.map((b) => (
                  <span key={b} className="rounded-full border border-border bg-card px-2.5 py-0.5 text-xs text-primary">{b}</span>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setAberto(false)}
              disabled={enviando}
              className="rounded-xl border border-border px-3 py-2 text-sm text-foreground disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={enviar}
              disabled={!completo || enviando}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
            >
              {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Enviar modelo
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
