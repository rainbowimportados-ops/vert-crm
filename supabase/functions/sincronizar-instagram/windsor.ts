// Regras puras da leitura de reserva pela Windsor.ai. Sem rede e sem Deno.
// A Windsor é usada só para o que a Zernio não entrega: perfil que não está
// conectado lá, e a bio e o link do perfil.
import { inteiro, type Linha, type PublicacaoLida } from './zernio.ts'

export interface PerfilWindsor {
  usuario: string
  nome: string | null
  seguidores: number
  seguindo: number
  publicacoes: number
}

const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)

/**
 * Perfil na resposta da Windsor. Quando o plano estoura, ela devolve uma frase
 * de upgrade no lugar dos dados: exigir o username exato e números válidos
 * barra esse caso.
 */
export function perfilDaWindsor(linhas: unknown, usuario: string): PerfilWindsor | null {
  if (!Array.isArray(linhas)) return null
  const p = (linhas as Linha[]).find((l) => l?.username === usuario)
  if (!p) return null
  const seguidores = inteiro(p.followers_count)
  const seguindo = inteiro(p.follows_count)
  const publicacoes = inteiro(p.media_count)
  if (!seguidores || seguindo === null || !publicacoes) return null
  return { usuario, nome: texto(p.name), seguidores, seguindo, publicacoes }
}

/** Bio e link do perfil, que só a Windsor entrega. Vazio quando ela não responde com o perfil. */
export function bioESiteDaWindsor(linhas: unknown, usuario: string): { bio?: string; site?: string } {
  if (!Array.isArray(linhas)) return {}
  const p = (linhas as Linha[]).find((l) => l?.username === usuario)
  if (!p) return {}
  const bio = texto(p.biography)
  const site = texto(p.website)
  return { ...(bio ? { bio } : {}), ...(site && /^https?:\/\//.test(site) ? { site } : {}) }
}

/** Publicações do perfil na resposta da Windsor, da mais nova para a mais antiga. */
export function publicacoesDaWindsor(linhas: unknown, usuario: string, limite: number): PublicacaoLida[] {
  if (!Array.isArray(linhas)) return []
  const validas: PublicacaoLida[] = []
  for (const m of linhas as Linha[]) {
    if (m?.username !== usuario) continue
    const tipo = String(m.media_type ?? '').toUpperCase()
    const link = String(m.media_permalink ?? '')
    // Vídeo sem miniatura não tem capa: o media_url dele é o arquivo de vídeo.
    const capa = String(m.media_thumbnail_url || (tipo === 'VIDEO' || tipo === 'REELS' ? '' : m.media_url) || '')
    const id = String(m.media_id ?? '')
    if (!/^https:\/\/www\.instagram\.com\/(p|reel|tv)\//.test(link) || !capa.startsWith('https://') || !/^[A-Za-z0-9_-]+$/.test(id)) continue
    validas.push({ id, link, capa, tipo, data: String(m.timestamp ?? '') })
  }
  validas.sort((a, b) => (Date.parse(b.data) || 0) - (Date.parse(a.data) || 0))
  return validas.slice(0, limite)
}
