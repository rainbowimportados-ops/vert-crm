import { SUPABASE_ANON_KEY, SUPABASE_URL, linkWhatsApp } from './analytics'
import type { Intencao } from './captura'
import { origemDaVisita } from './origem'
import { escolhaPrivacidade } from './privacidade'

/**
 * WhatsApp direto, sem formulário, com um código de origem no fim da mensagem
 * ("código VT-K7Q2M"). No clique, o código é gravado com a origem da visita pela
 * função pública `site_registrar_whatsapp`; quando a mensagem chega ao CRM, o
 * banco cria o lead com essa origem (Google Ads, Instagram, site...).
 * Campanha e identificadores de clique só vão junto com o aceite das métricas,
 * a mesma regra do formulário.
 */

// Sem 0/O, 1/I/L: fácil de ler e difícil de digitar errado.
const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export function gerarCodigo(): string {
  const bytes = new Uint8Array(5)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => ALFABETO[b % ALFABETO.length]).join('')
}

export function mensagemComCodigo(mensagem: string, codigo: string): string {
  return `${mensagem.trim()}\n\n(código VT-${codigo})`
}

type Clique = {
  numero: string
  mensagem: string
  cta: string
  unidade?: string | null
  intencao?: Intencao | null
}

/** Grava o código (sem bloquear a navegação) e devolve o link do WhatsApp com ele. */
export function linkWhatsAppComCodigo(clique: Clique): string {
  const codigo = gerarCodigo()
  const comMetricas = escolhaPrivacidade() === 'accepted'
  const origem = comMetricas ? origemDaVisita() : { utm: {}, referrer: '', pagina: '' }

  if (!window.location.pathname.startsWith('/preview')) {
    void fetch(`${SUPABASE_URL}/rest/v1/rpc/site_registrar_whatsapp`, {
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({
        p: {
          codigo,
          superficie: 'landing',
          cta: clique.cta,
          unidade: clique.unidade ?? null,
          intencao: clique.intencao ?? null,
          pagina: comMetricas ? origem.pagina || window.location.pathname : window.location.pathname,
          referrer: comMetricas ? origem.referrer || 'direto' : '',
          utm: origem.utm,
        },
      }),
    }).catch(() => {
      // Sem registro o contato ainda chega pelo WhatsApp, só sem a origem.
    })
  }

  return linkWhatsApp(clique.numero, mensagemComCodigo(clique.mensagem, codigo))
}
