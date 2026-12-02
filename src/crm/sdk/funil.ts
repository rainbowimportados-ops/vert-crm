// Funil de vendas e origem dos leads.
//
// As etapas reaproveitam os valores que já existem em crm_leads.status, para não
// quebrar relatórios nem dados antigos: só o nome mostrado mudou e entrou "perdido".

export type EtapaFunil = "novo" | "em_atendimento" | "aguardando" | "finalizado" | "perdido";

export const ETAPAS: { key: EtapaFunil; label: string; tone: "neutral" | "blue" | "amber" | "green" | "red" }[] = [
  { key: "novo", label: "Novo", tone: "neutral" },
  { key: "em_atendimento", label: "Em contato", tone: "blue" },
  { key: "aguardando", label: "Negociação", tone: "amber" },
  { key: "finalizado", label: "Ganho", tone: "green" },
  { key: "perdido", label: "Perdido", tone: "red" },
];

export function etapaDe(status: string | null | undefined): EtapaFunil {
  return ETAPAS.some((e) => e.key === status) ? (status as EtapaFunil) : "novo";
}

export function nomeDaEtapa(status: string | null | undefined): string {
  return ETAPAS.find((e) => e.key === etapaDe(status))!.label;
}

export type OrigemLead = "google_ads" | "meta_ads" | "landing" | "digital_card" | "manual" | "whatsapp";

export const ORIGENS: { key: OrigemLead; label: string }[] = [
  { key: "google_ads", label: "Google Ads" },
  { key: "meta_ads", label: "Anúncio Meta" },
  { key: "landing", label: "Landing page" },
  { key: "digital_card", label: "Cartão digital" },
  { key: "manual", label: "Cadastro manual" },
  { key: "whatsapp", label: "WhatsApp direto" },
];

const CLIQUE_GOOGLE = ["gclid", "gad_source", "gbraid", "wbraid"];
const MIDIA_PAGA = ["cpc", "paid", "paid_social", "ads", "ppc"];
const FONTE_META = ["facebook_ads", "meta_ads", "fb_ads", "meta"];

/**
 * Origem a partir de crm_leads.source e crm_leads.utm (a mesma regra de
 * crm_origem_lead no banco). Sem lead = a pessoa chamou direto no WhatsApp.
 */
export function origemDe(
  source: string | null | undefined,
  temLead: boolean,
  utm?: Record<string, unknown> | null,
): OrigemLead {
  const u = utm ?? {};
  const txt = (k: string) => String(u[k] ?? "").toLowerCase();
  if (temLead && CLIQUE_GOOGLE.some((k) => k in u)) return "google_ads";
  if (
    temLead &&
    (source === "anuncio:meta" || "ctwa_clid" in u || "fbclid" in u || MIDIA_PAGA.includes(txt("utm_medium")) || FONTE_META.includes(txt("utm_source")))
  ) {
    return "meta_ads";
  }
  if (!temLead || (source ?? "").toLowerCase() === "whatsapp") return "whatsapp";
  if (source === "site:landing") return "landing";
  if (source === "site:digital_card") return "digital_card";
  return "manual";
}

export function nomeDaOrigem(origem: OrigemLead): string {
  return ORIGENS.find((o) => o.key === origem)!.label;
}
