import { useEffect, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCrmContext } from "../provider/CrmProvider";
import type { CrmConversation, CrmMessage, CrmTag, InboxFilterKey } from "../sdk/types";
import { ETAPAS, ORIGENS, etapaDe, origemDe, type EtapaFunil, type OrigemLead } from "../sdk/funil";
import { DEMO_CONVERSATIONS, DEMO_MESSAGES, isDemoMode } from "./demo";
import { resolverAvatares } from "./avatars";

// Camada de serviço da caixa de entrada — dados reais do Supabase (com fallback de demo via ?demo=1).

export function matchesFilter(c: CrmConversation, filter: InboxFilterKey, userId?: string | null): boolean {
  switch (filter) {
    case "all": return true;
    case "mine": return !!userId && c.assigneeId === userId;
    case "unread": return c.unread > 0;
    case "patients": return c.isPatient;
    case "in_progress": return c.status === "em_atendimento";
    case "waiting": return c.status === "aguardando";
    case "closed": return c.status === "finalizado";
    case "unassigned": return !c.assigneeId && !c.assigneeName;
    default: return true;
  }
}

interface LeadResumo { id: string; status: string | null; source: string | null; utm?: Record<string, unknown> | null }

function mapRow(
  r: any,
  users?: Record<string, string>,
  tagsByContact?: Record<string, CrmTag[]>,
  leadsByContact?: Record<string, LeadResumo>,
): CrmConversation {
  const contact = r.contact ?? {};
  const connection = Array.isArray(r.connection) ? r.connection[0] ?? {} : r.connection ?? {};
  const contactId = contact.id ?? r.contact_id;
  const lead = leadsByContact?.[contactId] ?? null;
  return {
    id: r.id,
    connectionId: r.connection_id ?? connection.id ?? null,
    connectionName: connection.display_name ?? connection.phone_number ?? connection.instance_name ?? null,
    connectionPhone: connection.phone_number ?? null,
    contact: {
      id: contactId,
      name: contact.name ?? "Sem nome",
      phone: contact.phone ?? "",
      avatarUrl: contact.avatar_url ?? null,
      city: contact.city ?? null,
      unit: null,
      patientId: contact.patient_id ?? null,
    },
    tags: tagsByContact?.[contactId] ?? [],
    status: r.status ?? "novo",
    lastMessage: r.last_message_preview ?? "",
    lastMessageAt: r.last_message_at ?? r.created_at,
    lastInboundAt: r.last_inbound_at ?? null,
    unread: r.unread_count ?? 0,
    primaryTag: null, // procedimentos ficam no sistema da clínica (ainda não conectado)
    interest: null,
    assigneeId: r.assignee_id ?? null,
    assigneeName: r.assignee_id ? (users?.[r.assignee_id] ?? "Responsável") : null,
    leadId: lead?.id ?? null,
    leadStage: lead ? etapaDe(lead.status) : null,
    leadOrigin: origemDe(lead?.source, !!lead, lead?.utm),
    priority: r.priority ?? null,
    isNewLead: !!r.is_new_lead,
    isPatient: !!contact.patient_id,
    aiMode: (r.ai_mode as "default" | "on" | "off") ?? "default",
  };
}

async function fetchConversations(orgId: string, connectionId: string): Promise<CrmConversation[]> {
  const [{ data, error }, usersRes, tagsRes, leadsRes] = await Promise.all([
    supabase
      .from("conversations")
      .select("id, contact_id, connection_id, status, priority, is_new_lead, ai_mode, unread_count, assignee_id, last_message_preview, last_message_at, last_inbound_at, created_at, connection:whatsapp_connections(id, display_name, phone_number, instance_name), contact:crm_contacts(id, name, phone, avatar_url, city, patient_id)")
      .eq("organization_id", orgId)
      .eq("connection_id", connectionId)
      .order("last_message_at", { ascending: false, nullsFirst: false })
      .limit(300),
    supabase.from("profiles").select("id, full_name, email").eq("organization_id", orgId),
    supabase.from("contact_tags").select("contact_id, tag:tags(id, label, color, source)").eq("organization_id", orgId).limit(5000),
    supabase
      .from("crm_leads")
      .select("id, contact_id, status, source, utm, created_at")
      .eq("organization_id", orgId)
      .eq("connection_id", connectionId)
      .order("created_at", { ascending: false })
      .limit(5000),
  ]);
  if (error) throw error;

  // contato -> lead mais recente neste número (a lista vem do mais novo para o mais antigo)
  const leadsByContact: Record<string, LeadResumo> = {};
  (leadsRes.data ?? []).forEach((l) => {
    if (l.contact_id && !leadsByContact[l.contact_id]) {
      leadsByContact[l.contact_id] = { id: l.id, status: l.status, source: l.source, utm: (l.utm ?? null) as Record<string, unknown> | null };
    }
  });
  const users: Record<string, string> = {};
  (usersRes.data ?? []).forEach((p: any) => { users[p.id] = p.full_name || p.email || "Usuário"; });

  // contato -> etiquetas (as do WhatsApp vêm primeiro)
  const tagsByContact: Record<string, CrmTag[]> = {};
  (tagsRes.data ?? []).forEach((row: any) => {
    const t = row.tag;
    if (!t) return;
    const list = (tagsByContact[row.contact_id] ??= []);
    if (!list.some((x) => x.id === t.id)) list.push({ id: t.id, label: t.label, color: t.color ?? null, source: t.source ?? null });
  });
  Object.values(tagsByContact).forEach((list) =>
    list.sort((a, b) => (a.source === "whatsapp" ? 0 : 1) - (b.source === "whatsapp" ? 0 : 1) || a.label.localeCompare(b.label)),
  );

  const lista = (data ?? []).map((r) => mapRow(r, users, tagsByContact, leadsByContact));
  // as fotos vêm como referência interna do bucket; assina todas de uma vez
  const fotos = await resolverAvatares(lista.map((c) => c.contact.avatarUrl));
  lista.forEach((c, i) => { c.contact.avatarUrl = fotos[i]; });
  return lista;
}

/**
 * Assina Realtime de conversas/mensagens da organização e invalida as queries.
 * Se o canal cair (rede, notebook dormindo, aba em segundo plano), assina de
 * novo com espera crescente; ao voltar para a aba ou a rede voltar, recarrega a
 * lista e as mensagens para pegar o que chegou enquanto estava desconectado.
 */
export function useCrmRealtime() {
  const { organizationId } = useCrmContext();
  const qc = useQueryClient();
  useEffect(() => {
    if (isDemoMode() || !organizationId) return;
    let ativo = true;
    // Agrupa os eventos: numa importação chegam centenas por minuto e cada um
    // recarregava a lista inteira (conversas, leads, perfis, etiquetas e fotos)
    // até o navegador recusar pedidos (ERR_INSUFFICIENT_RESOURCES).
    let timer: ReturnType<typeof setTimeout> | null = null;
    let mensagens = false;
    const recarregar = (comMensagens: boolean) => {
      if (comMensagens) qc.invalidateQueries({ queryKey: ["crm-messages"] });
      qc.invalidateQueries({ queryKey: ["crm-conversations", organizationId] });
    };
    const agendar = (comMensagens: boolean) => {
      mensagens ||= comMensagens;
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        recarregar(mensagens);
        mensagens = false;
      }, 1500);
    };

    let ch: ReturnType<typeof supabase.channel> | null = null;
    let tentativa = 0;
    let religar: ReturnType<typeof setTimeout> | null = null;
    const assinar = () => {
      if (!ativo) return;
      // Tirar o canal antigo dispara "CLOSED" nele: o aviso tem de ser ignorado,
      // senão vira um laço de religar (e recarregar a lista) a cada segundo.
      const antigo = ch;
      ch = null;
      if (antigo) void supabase.removeChannel(antigo);
      const este = supabase
        .channel(`crm-${organizationId}-${Date.now()}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "conversations", filter: `organization_id=eq.${organizationId}` },
          () => agendar(false))
        .on("postgres_changes", { event: "*", schema: "public", table: "messages", filter: `organization_id=eq.${organizationId}` },
          () => agendar(true))
        .subscribe((status) => {
          if (!ativo || ch !== este) return; // aviso de um canal que já foi trocado
          if (status === "SUBSCRIBED") {
            // religou depois de cair: busca o que chegou nesse meio tempo
            if (tentativa > 0) recarregar(true);
            tentativa = 0;
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
            if (religar) return;
            const espera = Math.min(30_000, 1000 * 2 ** tentativa);
            tentativa += 1;
            religar = setTimeout(() => { religar = null; assinar(); }, espera);
          }
        });
      ch = este;
    };
    assinar();

    let ultimaVolta = 0;
    const aoVoltar = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - ultimaVolta < 3000) return;
      ultimaVolta = Date.now();
      recarregar(true);
      // só religa se o canal caiu de verdade (não enquanto ainda está entrando)
      const caido = !ch || ch.state === "closed" || ch.state === "errored";
      if (caido && !religar) { tentativa = Math.max(tentativa, 1); assinar(); }
    };
    document.addEventListener("visibilitychange", aoVoltar);
    window.addEventListener("focus", aoVoltar);
    window.addEventListener("online", aoVoltar);

    return () => {
      ativo = false;
      if (timer) clearTimeout(timer);
      if (religar) clearTimeout(religar);
      document.removeEventListener("visibilitychange", aoVoltar);
      window.removeEventListener("focus", aoVoltar);
      window.removeEventListener("online", aoVoltar);
      const ultimo = ch;
      ch = null;
      if (ultimo) void supabase.removeChannel(ultimo);
    };
  }, [organizationId, qc]);
}

function useConversationList(): CrmConversation[] {
  const { organizationId, activeConnectionId } = useCrmContext();
  const demo = isDemoMode();
  const { data } = useQuery({
    queryKey: ["crm-conversations", organizationId, activeConnectionId],
    queryFn: () => fetchConversations(organizationId, activeConnectionId!),
    enabled: !demo && !!organizationId && !!activeConnectionId,
    staleTime: 15_000,
    // rede de segurança caso algum evento do Realtime se perca (só com a aba visível)
    refetchInterval: 45_000,
    refetchIntervalInBackground: false,
  });
  return demo ? DEMO_CONVERSATIONS : (data ?? []);
}

export function useConversations(
  filter: InboxFilterKey,
  search: string,
  tagId?: string | null,
  connectionId?: string | null,
  etapa?: EtapaFunil | null,
  origem?: OrigemLead | null,
): CrmConversation[] {
  const base = useConversationList();
  const { userId } = useCrmContext();
  return useMemo(() => {
    const q = search.trim().toLowerCase();
    const digits = q.replace(/\D/g, "");
    return base
      .filter((c) => matchesFilter(c, filter, userId))
      .filter((c) => !etapa || c.leadStage === etapa)
      .filter((c) => !origem || c.leadOrigin === origem)
      .filter((c) => !connectionId || c.connectionId === connectionId)
      .filter((c) => !tagId || (c.tags ?? []).some((t) => t.id === tagId))
      .filter((c) => !q || c.contact.name.toLowerCase().includes(q) || (!!digits && c.contact.phone.includes(digits)))
      .sort((a, b) => (b.lastMessageAt ?? "").localeCompare(a.lastMessageAt ?? ""));
  }, [base, filter, search, tagId, connectionId, etapa, origem, userId]);
}

export function useInboxCounts(): Record<InboxFilterKey, number> {
  const base = useConversationList();
  const { userId } = useCrmContext();
  return useMemo(() => {
    const keys: InboxFilterKey[] = ["all", "mine", "unread", "patients", "in_progress", "waiting", "closed", "unassigned"];
    const out = {} as Record<InboxFilterKey, number>;
    keys.forEach((k) => { out[k] = base.filter((c) => matchesFilter(c, k, userId)).length; });
    return out;
  }, [base, userId]);
}

/** Quantas conversas há em cada etapa do funil e em cada origem. */
export function useFunilCounts(): { etapas: Record<EtapaFunil, number>; origens: Record<OrigemLead, number> } {
  const base = useConversationList();
  return useMemo(() => {
    const etapas = Object.fromEntries(ETAPAS.map((e) => [e.key, 0])) as Record<EtapaFunil, number>;
    const origens = Object.fromEntries(ORIGENS.map((o) => [o.key, 0])) as Record<OrigemLead, number>;
    base.forEach((c) => {
      if (c.leadStage) etapas[c.leadStage] += 1;
      if (c.leadOrigin) origens[c.leadOrigin] += 1;
    });
    return { etapas, origens };
  }, [base]);
}

/** Etiquetas presentes nas conversas (as do WhatsApp primeiro), com a contagem de cada uma. */
export function useInboxTags(): (CrmTag & { count: number })[] {
  const base = useConversationList();
  return useMemo(() => {
    const map = new Map<string, CrmTag & { count: number }>();
    base.forEach((c) => (c.tags ?? []).forEach((t) => {
      const cur = map.get(t.id);
      if (cur) cur.count += 1;
      else map.set(t.id, { ...t, count: 1 });
    }));
    return Array.from(map.values()).sort(
      (a, b) => (a.source === "whatsapp" ? 0 : 1) - (b.source === "whatsapp" ? 0 : 1) || b.count - a.count || a.label.localeCompare(b.label),
    );
  }, [base]);
}

async function fetchMessages(conversationId: string): Promise<CrmMessage[]> {
  // Busca as 500 MAIS RECENTES (desc) e devolve em ordem cronológica.
  // Com histórico grande (>500), ordem crescente cortava justamente as novas.
  const { data, error } = await supabase
    .from("messages")
    .select("id, conversation_id, direction, type, content, media_url, delivery_status, message_at, transcricao")
    .eq("conversation_id", conversationId)
    .order("message_at", { ascending: false })
    .limit(500);
  if (error) throw error;
  return (data ?? []).reverse().map((m: any) => ({
    id: m.id,
    conversationId: m.conversation_id,
    direction: m.direction,
    type: m.type,
    content: m.content ?? "",
    mediaUrl: m.media_url,
    createdAt: m.message_at,
    deliveryStatus: m.delivery_status,
    transcricao: m.transcricao ?? null,
  }));
}

export function useMessages(conversationId: string | null): CrmMessage[] {
  const demo = isDemoMode();
  const { data } = useQuery({
    queryKey: ["crm-messages", conversationId],
    queryFn: () => fetchMessages(conversationId!),
    enabled: !demo && !!conversationId,
    staleTime: 5_000,
    // conversa aberta: confere a cada 20 s mesmo sem evento do Realtime
    refetchInterval: 20_000,
    refetchIntervalInBackground: false,
  });
  if (demo) return conversationId ? DEMO_MESSAGES[conversationId] ?? [] : [];
  return data ?? [];
}
