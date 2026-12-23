// Regras puras da leitura do Instagram pela Zernio: o que vale como perfil
// e como publicação. Sem rede e sem Deno, para o teste em src/ importar.

export type Linha = Record<string, unknown>

export interface PerfilLido {
  usuario: string
  contaId: string
  nome: string | null
  seguidores: number
  seguindo: number
  publicacoes: number
}

export interface PublicacaoLida {
  id: string
  link: string
  capa: string
  tipo: string
  data: string
}

export function inteiro(v: unknown): number | null {
  const n = Number(v)
  return Number.isInteger(n) && n >= 0 ? n : null
}

/**
 * Perfis do Instagram na resposta de /accounts/follower-stats, só os pedidos.
 * Conta de outra rede, inativa ou com números inválidos fica de fora: na
 * dúvida, não grava.
 */
export function perfisDaResposta(corpo: unknown, pedidos: string[]): Map<string, PerfilLido> {
  const saida = new Map<string, PerfilLido>()
  const contas = (corpo as { accounts?: unknown })?.accounts
  if (!Array.isArray(contas)) return saida
  for (const c of contas as Linha[]) {
    const usuario = String(c.username ?? '').replace(/^@/, '').toLowerCase()
    if (c.platform !== 'instagram' || !pedidos.includes(usuario) || c.isActive === false) continue
    const estat = (c.accountStats ?? {}) as Linha
    const seguidores = inteiro(c.currentFollowers)
    const seguindo = inteiro(estat.followsCount)
    const publicacoes = inteiro(estat.mediaCount)
    const contaId = String(c._id ?? '')
    if (!contaId || !seguidores || seguindo === null || !publicacoes) continue
    saida.set(usuario, {
      usuario,
      contaId,
      nome: typeof c.displayName === 'string' && c.displayName.trim() ? c.displayName.trim() : null,
      seguidores,
      seguindo,
      publicacoes,
    })
  }
  return saida
}

/**
 * Publicações do feed na resposta de /analytics, da mais nova para a mais
 * antiga. Story sai (some em 24 h e o link deixa de abrir); item sem capa
 * https ou sem link do Instagram também.
 */
export function publicacoesDaResposta(corpo: unknown, limite: number): PublicacaoLida[] {
  const posts = (corpo as { posts?: unknown })?.posts
  if (!Array.isArray(posts)) return []
  const validas: PublicacaoLida[] = []
  for (const p of posts as Linha[]) {
    if (p.platform !== 'instagram' || String(p.mediaProductType ?? '').toUpperCase() === 'STORY') continue
    const link = String(p.platformPostUrl ?? '')
    const capa = String(p.thumbnailUrl ?? '')
    const plataformas = Array.isArray(p.platforms) ? (p.platforms as Linha[]) : []
    const id = String(plataformas[0]?.platformPostId ?? p._id ?? '')
    if (!/^https:\/\/www\.instagram\.com\/(p|reel|tv)\//.test(link) || !capa.startsWith('https://') || !/^[A-Za-z0-9_-]+$/.test(id)) continue
    validas.push({ id, link, capa, tipo: String(p.mediaType ?? '').toUpperCase(), data: String(p.publishedAt ?? '') })
  }
  validas.sort((a, b) => (Date.parse(b.data) || 0) - (Date.parse(a.data) || 0))
  return validas.slice(0, limite)
}
