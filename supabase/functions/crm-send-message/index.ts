// Envio de texto e mídia pelo CRM (atendente -> backend -> Evolution).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const EVOLUTION_BASE_URL = Deno.env.get("EVOLUTION_BASE_URL") ?? "";
const EVOLUTION_API_KEY = Deno.env.get("EVOLUTION_API_KEY") ?? "";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

function mediaLabel(type: string, fileName?: string, duration?: number) {
  if (type === "audio") return duration ? `Áudio · ${duration}s` : "Áudio";
  if (type === "image") return "Imagem";
  if (type === "video") return "Vídeo";
  return fileName ? `Documento · ${fileName}` : "Documento";
}

function safeFileName(value: string) {
  return value.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120) || "arquivo";
}

function mimeParaStorage(value: string) {
  return (value.split(";")[0] || "").trim() || "application/octet-stream";
}

function decodeBase64(value: string) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

// ---------- Zernio (WhatsApp oficial e Instagram) ----------

const ZERNIO_API = "https://zernio.com/api/v1";
const ZERNIO_API_KEY = (Deno.env.get("ZERNIO_API_KEY") ?? "").trim().replace(/^["'`]+|["'`]+$/g, "").trim();

/** Telefone do contato no formato que a Zernio espera (com DDI 55). */
function telefoneInternacional(phone: string) {
  const d = (phone || "").replace(/\D/g, "");
  return d.length <= 11 ? `55${d}` : d;
}

/** Texto amigável para os erros mais comuns da API oficial. */
function erroZernio(status: number, output: any) {
  const code = output?.code ?? output?.error?.code ?? "";
  const msg = output?.message ?? output?.error?.message ?? output?.error ?? "";
  if (status === 403 || /window|24.?h/i.test(String(msg)) || String(code) === "131047") {
    return "Fora da janela de 24 horas: o WhatsApp só aceita um modelo aprovado até o cliente responder.";
  }
  if (status === 402) return "Sem saldo na Zernio para enviar.";
  return (typeof msg === "string" && msg) || `HTTP ${status}`;
}

// ---------- Modelos aprovados (retomar conversa com a janela fechada) ----------

type Modelo = {
  name: string;
  language: string;
  category: string;
  body: string;
  buttons: string[];
  variaveis: number;
};

/** Modelos APROVADOS pela Meta para esta conta da Zernio, já no formato da tela. */
async function modelosAprovados(accountId: string): Promise<Modelo[]> {
  const url = `${ZERNIO_API}/whatsapp/templates?accountId=${encodeURIComponent(accountId)}&status=APPROVED`;
  const response = await fetch(url, { headers: { Authorization: `Bearer ${ZERNIO_API_KEY}` } });
  const output = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(erroZernio(response.status, output));
  const lista: any[] = output?.templates ?? output?.data?.templates ?? output?.data ?? [];
  return (Array.isArray(lista) ? lista : [])
    .filter((t) => String(t?.status ?? "").toUpperCase() === "APPROVED")
    .map((t) => {
      const comps: any[] = Array.isArray(t?.components) ? t.components : [];
      const body = String(comps.find((c) => String(c?.type).toUpperCase() === "BODY")?.text ?? "");
      const buttons = (comps.find((c) => String(c?.type).toUpperCase() === "BUTTONS")?.buttons ?? [])
        .map((b: any) => String(b?.text ?? "")).filter(Boolean);
      const nums = [...body.matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));
      return {
        name: String(t?.name ?? ""),
        language: String(t?.language ?? ""),
        category: String(t?.category ?? ""),
        body,
        buttons,
        variaveis: nums.length ? Math.max(...nums) : 0,
      };
    })
    .filter((m) => m.name && m.body);
}

function preencherModelo(body: string, params: string[]) {
  return body.replace(/\{\{(\d+)\}\}/g, (_, n) => params[Number(n) - 1] ?? "");
}

/**
 * action "modelos": lista os modelos aprovados da conexão da conversa.
 * type "template": envia um modelo aprovado. Só chega aqui depois que o
 * atendente confirmou na tela o texto já preenchido.
 */
async function tratarModelo(auth: string, body: any) {
  const conversationId = String(body.conversationId ?? "");
  if (!conversationId) return json({ error: "missing conversationId" }, 400);

  const userClient = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: auth } } });
  const { data: userRes } = await userClient.auth.getUser();
  const userId = userRes?.user?.id ?? null;
  const { data: conv, error: convErr } = await userClient
    .from("conversations")
    .select("id, organization_id, connection_id, provider_conversation_id, contact:crm_contacts(phone)")
    .eq("id", conversationId)
    .maybeSingle();
  if (convErr || !conv) return json({ error: "forbidden" }, 403);

  const db = createClient(SUPABASE_URL, SERVICE_KEY);
  const { data: connRow } = await db
    .from("whatsapp_connections")
    .select("provider, instance_id, channel")
    .eq("organization_id", conv.organization_id)
    .eq("id", conv.connection_id)
    .maybeSingle();
  const conn = connRow as any;
  if (conn?.provider !== "zernio" || (conn?.channel ?? "whatsapp") !== "whatsapp" || !conn?.instance_id) {
    return json({ ok: false, error: "Modelos só existem no WhatsApp oficial." }, 200);
  }
  if (!ZERNIO_API_KEY) return json({ ok: false, error: "Conexão Zernio sem chave de API configurada." }, 200);

  let modelos: Modelo[];
  try {
    modelos = await modelosAprovados(conn.instance_id);
  } catch (error) {
    return json({ ok: false, error: `Não foi possível consultar os modelos: ${String((error as Error)?.message ?? error)}` }, 200);
  }
  if (body.action === "modelos") return json({ ok: true, modelos });

  const nome = String(body.templateName ?? "");
  const idioma = String(body.templateLanguage ?? "");
  const modelo = modelos.find((m) => m.name === nome && (!idioma || m.language === idioma));
  if (!modelo) return json({ ok: false, error: "Esse modelo ainda não está aprovado pela Meta." }, 200);

  const params: string[] = (Array.isArray(body.templateParams) ? body.templateParams : [])
    .map((v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, 60));
  if (params.length !== modelo.variaveis || params.some((v) => !v)) {
    return json({ ok: false, error: "Preencha todos os campos do modelo." }, 200);
  }
  const phone = (conv as any).contact?.phone ?? "";
  if (!phone) return json({ ok: false, error: "O contato não tem telefone." }, 200);

  const texto = preencherModelo(modelo.body, params);
  const nowIso = new Date().toISOString();
  const { data: msg, error: insErr } = await db
    .from("messages")
    .insert({
      organization_id: conv.organization_id,
      conversation_id: conversationId,
      direction: "out",
      type: "text",
      content: texto,
      sender_user_id: userId,
      delivery_status: "pending",
      message_at: nowIso,
    })
    .select("id")
    .single();
  if (insErr) return json({ error: insErr.message }, 500);
  await db.from("conversations")
    .update({ last_message_preview: texto.slice(0, 120), last_message_at: nowIso })
    .eq("id", conversationId);

  const falhar = async (erro: string) => {
    await db.from("messages").update({ delivery_status: "failed", delivery_error: erro.slice(0, 600) }).eq("id", msg.id);
    return json({ ok: false, sent: false, messageId: msg.id, error: erro }, 200);
  };
  try {
    // criar a conversa com modelo serve tanto para contato novo quanto para retomar
    const response = await fetch(`${ZERNIO_API}/inbox/conversations`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ZERNIO_API_KEY}`,
        "Content-Type": "application/json",
        "Idempotency-Key": msg.id,
      },
      body: JSON.stringify({
        accountId: conn.instance_id,
        participantId: telefoneInternacional(phone),
        templateName: modelo.name,
        templateLanguage: modelo.language,
        templateParams: params,
      }),
    });
    const output = await response.json().catch(() => ({}));
    if (!response.ok) return await falhar(erroZernio(response.status, output));
    const data = output?.data ?? output;
    const providerId = data?.platformMessageId ?? data?.messageId ?? data?.message?.id ?? null;
    await db.from("messages").update({ delivery_status: "sent", provider_message_id: providerId }).eq("id", msg.id);
    const convZernio = data?.conversationId ?? data?.conversation?.id ?? null;
    if (convZernio && convZernio !== (conv as any).provider_conversation_id) {
      await db.from("conversations").update({ provider_conversation_id: convZernio }).eq("id", conv.id);
    }
    return json({ ok: true, sent: true, messageId: msg.id, providerMessageId: providerId, type: "template" });
  } catch (error) {
    return await falhar(String(error));
  }
}

async function enviarPelaZernio(p: {
  db: ReturnType<typeof createClient>;
  conv: any;
  accountId: string;
  channel: string;
  messageId: string;
  type: string;
  textContent: string;
  fileName: string;
}) {
  const { db, conv, accountId, channel, messageId, type, textContent, fileName } = p;
  const falhar = async (erro: string) => {
    await db.from("messages").update({ delivery_status: "failed", delivery_error: erro.slice(0, 600) }).eq("id", messageId);
    return json({ ok: false, sent: false, messageId, error: erro }, 200);
  };
  if (!ZERNIO_API_KEY || !accountId) return await falhar("Conexão Zernio sem chave de API configurada.");

  const body: Record<string, unknown> = { accountId };
  if (textContent) body.message = textContent;

  if (type !== "text") {
    // a mídia já foi para o bucket crm-media; a Zernio busca por um link assinado
    const { data: row } = await db.from("messages").select("media_url").eq("id", messageId).maybeSingle();
    const path = String(row?.media_url ?? "").replace(/^crm-media:/, "");
    if (!path) return await falhar("Não foi possível preparar o arquivo para envio.");
    const { data: signed } = await db.storage.from("crm-media").createSignedUrl(path, 3600);
    if (!signed?.signedUrl) return await falhar("Não foi possível preparar o arquivo para envio.");
    body.attachmentUrl = signed.signedUrl;
    body.attachmentType = type === "document" ? "file" : type;
    if (type === "document") body.attachmentName = fileName;
    if (type === "audio") body.voiceNote = true;
  }

  let url: string;
  if (conv.provider_conversation_id) {
    url = `${ZERNIO_API}/inbox/conversations/${encodeURIComponent(conv.provider_conversation_id)}/messages`;
  } else if (channel === "whatsapp" && conv.contact?.phone) {
    // primeira mensagem para esse contato pela API oficial
    url = `${ZERNIO_API}/inbox/conversations`;
    body.participantId = telefoneInternacional(conv.contact.phone);
  } else {
    return await falhar("No Instagram só dá para responder quem já mandou mensagem.");
  }

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ZERNIO_API_KEY}`,
        "Content-Type": "application/json",
        "Idempotency-Key": messageId,
      },
      body: JSON.stringify(body),
    });
    const output = await response.json().catch(() => ({}));
    if (!response.ok) return await falhar(erroZernio(response.status, output));

    const data = output?.data ?? output;
    const providerId = data?.platformMessageId ?? data?.messageId ?? data?.id ?? null;
    await db.from("messages").update({ delivery_status: "sent", provider_message_id: providerId }).eq("id", messageId);
    const novaConversa = data?.conversationId ?? data?.conversation?.id ?? null;
    if (novaConversa && !conv.provider_conversation_id) {
      await db.from("conversations").update({ provider_conversation_id: novaConversa }).eq("id", conv.id);
    }
    return json({ ok: true, sent: true, messageId, providerMessageId: providerId, type });
  } catch (error) {
    return await falhar(String(error));
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth) return json({ error: "unauthorized" }, 401);

  const body = await req.json().catch(() => ({}));
  if (body.action === "modelos" || String(body.type ?? "").toLowerCase() === "template") {
    return await tratarModelo(auth, body);
  }
  const conversationId = body.conversationId as string;
  const type = ((body.type as string) || "text").toLowerCase();
  const textContent = ((body.content as string) ?? "").trim();
  const mediaBase64 = ((body.mediaBase64 as string) ?? "").replace(
    /^data:[^;]+;base64,/,
    "",
  );
  const mimeType =
    (body.mimeType as string) ||
    (type === "audio" ? "audio/webm" : "application/octet-stream");
  const fileName = ((body.fileName as string) || `${type}-${Date.now()}`).slice(
    0,
    180,
  );
  const duration = Number(body.duration ?? 0) || 0;
  const isMedia = ["audio", "image", "video", "document"].includes(type);
  if (!conversationId || (!textContent && !isMedia))
    return json({ error: "missing conversationId/content" }, 400);
  if (isMedia && !mediaBase64)
    return json({ error: "missing mediaBase64" }, 400);
  if (mediaBase64.length > 24_000_000)
    return json(
      {
        error: "media_too_large",
        message: "Arquivo maior que o limite de 18 MB.",
      },
      413,
    );

  const userClient = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: auth } },
  });
  const { data: userRes } = await userClient.auth.getUser();
  const userId = userRes?.user?.id ?? null;

  const { data: conv, error: convErr } = await userClient
    .from("conversations")
    .select("id, organization_id, connection_id, provider_conversation_id, contact:crm_contacts(phone, instagram_id)")
    .eq("id", conversationId)
    .maybeSingle();
  if (convErr || !conv) return json({ error: "forbidden" }, 403);

  const db = createClient(SUPABASE_URL, SERVICE_KEY);
  const nowIso = new Date().toISOString();
  const preview = textContent || mediaLabel(type, fileName, duration);
  const messageContent = type === "text" ? textContent : preview;

  const { data: msg, error: insErr } = await db
    .from("messages")
    .insert({
      organization_id: conv.organization_id,
      conversation_id: conversationId,
      direction: "out",
      type,
      content: messageContent,
      sender_user_id: userId,
      delivery_status: "pending",
      message_at: nowIso,
    })
    .select("id")
    .single();
  if (insErr) return json({ error: insErr.message }, 500);

  if (isMedia) {
    try {
      const storagePath = `${conv.organization_id}/${conversationId}/${msg.id}/${safeFileName(fileName)}`;
      const { error: uploadError } = await db.storage
        .from("crm-media")
        .upload(storagePath, decodeBase64(mediaBase64), {
          contentType: mimeParaStorage(mimeType),
          upsert: true,
        });
      if (!uploadError) {
        await db.from("messages").update({ media_url: `crm-media:${storagePath}` }).eq("id", msg.id);
      } else {
        console.error("crm-send-message media upload", { messageId: msg.id, error: uploadError.message });
      }
    } catch (storageError) {
      console.error("crm-send-message media storage", { messageId: msg.id, error: String(storageError) });
    }
  }

  await db
    .from("conversations")
    .update({
      last_message_preview: preview.slice(0, 120),
      last_message_at: nowIso,
    })
    .eq("id", conversationId);

  const { data: connRow } = await db
    .from("whatsapp_connections")
    .select("instance_name, base_url, status, api_key, provider, instance_id, channel")
    .eq("organization_id", conv.organization_id)
    .eq("id", conv.connection_id)
    .maybeSingle();

  if ((connRow as any)?.provider === "zernio") {
    return await enviarPelaZernio({
      db,
      conv: conv as any,
      accountId: (connRow as any).instance_id,
      channel: (connRow as any).channel ?? "whatsapp",
      messageId: msg.id,
      type,
      textContent,
      fileName,
    });
  }

  const baseUrl = (connRow?.base_url || EVOLUTION_BASE_URL || "").replace(
    /\/+$/,
    "",
  );
  const instance = connRow?.instance_name || "";
  const apiKey = (connRow as any)?.api_key || EVOLUTION_API_KEY;
  const phone = (conv as any).contact?.phone?.replace(/\D/g, "") ?? "";

  if (!baseUrl || !apiKey || !instance || !phone)
    return json({
      ok: true,
      sent: false,
      queued: true,
      reason: "no_connection",
      messageId: msg.id,
    });

  const request = async (path: string, payload: Record<string, unknown>) => {
    const response = await fetch(
      `${baseUrl}${path}/${encodeURIComponent(instance)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: apiKey },
        body: JSON.stringify(payload),
      },
    );
    const output = await response.json().catch(() => ({}));
    return { response, output };
  };

  try {
    let result: { response: Response; output: any };
    if (type === "text") {
      result = await request("/message/sendText", {
        number: phone,
        text: textContent,
      });
    } else if (type === "audio") {
      // Evolution v2 espera base64 puro ou URL — prefixo data: derruba a validacao.
      result = await request("/message/sendWhatsAppAudio", {
        number: phone,
        audio: mediaBase64,
        encoding: true,
      });
      if (
        !result.response.ok &&
        [400, 404, 405].includes(result.response.status)
      ) {
        result = await request("/message/sendMedia", {
          number: phone,
          mediatype: "audio",
          mimetype: mimeType,
          media: mediaBase64,
          fileName,
        });
      }
    } else {
      const mediatype = type === "document" ? "document" : type;
      result = await request("/message/sendMedia", {
        number: phone,
        mediatype,
        mimetype: mimeType,
        media: mediaBase64,
        fileName,
        caption: textContent || undefined,
      });
    }

    if (!result.response.ok) {
      const detalhe =
        typeof result.output?.message === "string"
          ? result.output.message
          : JSON.stringify(result.output?.response ?? result.output ?? {}).slice(0, 500);
      await db
        .from("messages")
        .update({
          delivery_status: "failed",
          delivery_error: `HTTP ${result.response.status}: ${detalhe}`.slice(0, 600),
        })
        .eq("id", msg.id);
      return json(
        {
          ok: false,
          sent: false,
          messageId: msg.id,
          error: result.output?.message || `HTTP ${result.response.status}`,
        },
        200,
      );
    }
    const providerId = result.output?.key?.id ?? null;
    await db
      .from("messages")
      .update({ delivery_status: "sent", provider_message_id: providerId })
      .eq("id", msg.id);
    return json({
      ok: true,
      sent: true,
      messageId: msg.id,
      providerMessageId: providerId,
      type,
    });
  } catch (error) {
    await db
      .from("messages")
      .update({ delivery_status: "failed", delivery_error: String(error).slice(0, 600) })
      .eq("id", msg.id);
    return json(
      { ok: false, sent: false, messageId: msg.id, error: String(error) },
      200,
    );
  }
});
