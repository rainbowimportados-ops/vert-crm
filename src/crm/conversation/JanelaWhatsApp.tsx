import { Clock, FileText, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { useJanela24h } from "../services/ativacao";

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
 * modelo aprovado. O seletor de modelos entra no botão (item 2).
 */
export function JanelaFechada({ onEnviarModelo }: { onEnviarModelo?: () => void }) {
  return (
    <div className="border-t border-border bg-card px-4 py-3">
      <p className="text-sm text-foreground">
        Passaram 24h desde a última mensagem do contato. Envie um modelo aprovado para retomar a conversa.
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onEnviarModelo}
          disabled={!onEnviarModelo}
          className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
        >
          <FileText className="h-4 w-4" /> Enviar modelo
        </button>
        {!onEnviarModelo && (
          <span className="text-xs text-muted-foreground">
            Ainda não há modelo aprovado pela Meta para este número.
          </span>
        )}
      </div>
    </div>
  );
}
