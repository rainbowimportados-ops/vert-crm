import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { type Linha, type PerfilLido, perfisDaResposta, type PublicacaoLida, publicacoesDaResposta } from './zernio.ts'
import { bioESiteDaWindsor, perfilDaWindsor, publicacoesDaWindsor } from './windsor.ts'

/**
 * Mantém atualizados os perfis do Instagram exibidos na landing
 * (institutovert.app, seção "No Instagram"). Roda a cada 6 h pelo pg_cron.
 *
 * Duas fontes, nesta ordem:
 *
 * 1. Zernio (principal). O CRM já usa e ela fala com a Meta: seguidores,
 *    seguindo e total de posts de cada perfil conectado lá, e as publicações
 *    mais recentes do feed.
 * 2. Windsor.ai (reserva). Entra para o perfil que não está conectado na
 *    Zernio, e para a bio e o link do perfil, que a Zernio não entrega.
 *
 * As duas ficam ligadas de propósito: cada uma cobre a falha da outra. A
 * Windsor pausa as leituras quando a conta passa do limite de contas do
 * plano e a função fica meses sem dados; a Zernio só lê o perfil que foi
 * conectado nela. Falha de uma fonte não derruba a outra.
 *
 * As capas são copiadas para o Storage (bucket digital-card-media, pasta
 * instagram/<usuario>/) para não depender de link de terceiro. Bio e link só
 * são regravados quando a Windsor devolve o perfil; senão ficam como estão.
 *
 * Regra: na dúvida, não grava. O site já mostra dados válidos; trocá-los por
 * lixo é pior do que deixá-los envelhecer algumas horas.
 */

const ZERNIO = 'https://zernio.com/api/v1'
const WINDSOR = 'https://connectors.windsor.ai/instagram'
const PERFIS = ['institutovert.br', 'dra.anitaalmeida']
const BUCKET = 'digital-card-media'
const POSTS_POR_PERFIL = 6
const VARIACAO_MAXIMA = 0.35
const HORAS_ENTRE_LEITURAS = 5
// A lista da Zernio mistura stories e feed, 40 por página. Uma conta que
// posta muitos stories pode ter poucas publicações do feed na primeira página.
const PAGINAS_ZERNIO = 5

function responder(status: number, corpo: Record<string, unknown>) {
  return new Response(JSON.stringify(corpo, null, 2), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  })
}

function inteiroGravado(v: unknown): number | null {
  const n = Number(v)
  return Number.isInteger(n) && n >= 0 ? n : null
}

async function zernio(chave: string, caminho: string, parametros: Record<string, string>): Promise<unknown> {
  const r = await fetch(`${ZERNIO}${caminho}?${new URLSearchParams(parametros)}`, {
    headers: { Authorization: `Bearer ${chave}` },
  })
  const texto = await r.text()
  // O corpo de erro pode repetir o pedido; só o código sai no relatório.
  if (!r.ok) throw new Error(`Zernio HTTP ${r.status} em ${caminho}`)
  return JSON.parse(texto)
}

/** Lê páginas da Zernio até juntar as publicações do feed pedidas, ou acabar a lista. */
async function publicacoesDaZernio(chave: string, contaId: string): Promise<PublicacaoLida[]> {
  const brutas: unknown[] = []
  for (let pagina = 1; pagina <= PAGINAS_ZERNIO; pagina++) {
    const corpo = (await zernio(chave, '/analytics', {
      accountId: contaId, platform: 'instagram', source: 'external', limit: '40', page: String(pagina),
    })) as { posts?: unknown; pagination?: { pages?: unknown } }
    if (!Array.isArray(corpo?.posts)) break
    // Página vazia no meio é normal na Zernio: quem diz que acabou é pagination.pages.
    brutas.push(...corpo.posts)
    if (publicacoesDaResposta({ posts: brutas }, POSTS_POR_PERFIL).length >= POSTS_POR_PERFIL) break
    if (pagina >= Number(corpo.pagination?.pages ?? 0)) break
  }
  return publicacoesDaResposta({ posts: brutas }, POSTS_POR_PERFIL)
}

async function windsor(chave: string, campos: string[], preset: string): Promise<unknown> {
  const p = new URLSearchParams({ api_key: chave, date_preset: preset, fields: campos.join(',') })
  const r = await fetch(`${WINDSOR}?${p}`)
  const texto = await r.text()
  // O endereço leva a chave: só o código sai no relatório.
  if (!r.ok) throw new Error(`Windsor HTTP ${r.status}`)
  return JSON.parse(texto)?.data
}

Deno.serve(async (req) => {
  const chaveZernio = (Deno.env.get('ZERNIO_API_KEY') ?? '').trim().replace(/^["'`]+|["'`]+$/g, '').trim()
  const url = Deno.env.get('SUPABASE_URL')
  const servico = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const chaveWindsor = (Deno.env.get('WINDSOR_API_KEY') ?? '').trim()
  if (!chaveZernio && !chaveWindsor) return responder(500, { ok: false, etapa: 'configuracao', erro: 'nem ZERNIO_API_KEY nem WINDSOR_API_KEY estao nos secrets do projeto' })
  if (!url || !servico) return responder(500, { ok: false, etapa: 'configuracao', erro: 'ambiente sem SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY' })

  const db = { apikey: servico, Authorization: `Bearer ${servico}`, 'Content-Type': 'application/json' }
  const forcar = req.headers.get('x-forcar') === servico

  // 1. Reserva atômica no banco: com a chave publicável qualquer um chama esta
  // função, então só uma chamada por janela chega às fontes.
  if (!forcar) {
    const r = await fetch(`${url}/rest/v1/rpc/reservar_sincronizacao_instagram`, {
      method: 'POST',
      headers: db,
      body: JSON.stringify({ p_horas: HORAS_ENTRE_LEITURAS }),
    })
    if (!r.ok) return responder(500, { ok: false, etapa: 'reserva', erro: `HTTP ${r.status}` })
    if ((await r.json()) !== true) return responder(200, { ok: true, etapa: 'ignorado', motivo: 'leitura recente' })
  }

  // 2. O que já está gravado, para a comparação. Sem essa base as travas não
  // valem, então uma falha de leitura interrompe tudo.
  const atuais = new Map<string, Linha>()
  try {
    const r = await fetch(`${url}/rest/v1/site_instagram?select=*`, { headers: db })
    const linhas = await r.json()
    if (!r.ok || !Array.isArray(linhas)) throw new Error(`HTTP ${r.status}`)
    for (const l of linhas as Linha[]) atuais.set(String(l.usuario), l)
  } catch (e) {
    return responder(500, { ok: false, etapa: 'leitura', erro: String(e) })
  }

  // 3. Perfis nas duas fontes. Falha de uma não interrompe: a outra pode servir.
  const fontes: Record<string, string> = {}
  let perfisZernio = new Map<string, PerfilLido>()
  if (chaveZernio) {
    try {
      perfisZernio = perfisDaResposta(await zernio(chaveZernio, '/accounts/follower-stats', { granularity: 'daily' }), PERFIS)
      fontes.zernio = `ok, ${perfisZernio.size} perfil(is)`
    } catch (e) {
      fontes.zernio = String(e)
    }
  } else fontes.zernio = 'sem chave'

  let linhasWindsor: unknown = null
  if (chaveWindsor) {
    try {
      linhasWindsor = await windsor(chaveWindsor, ['username', 'name', 'followers_count', 'follows_count', 'media_count', 'biography', 'website'], 'last_1dT')
      const lidos = PERFIS.filter((u) => perfilDaWindsor(linhasWindsor, u)).length
      fontes.windsor = lidos ? `ok, ${lidos} perfil(is)` : 'respondeu sem os perfis (limite do plano ou conta desconectada)'
    } catch (e) {
      fontes.windsor = String(e)
    }
  } else fontes.windsor = 'sem chave'

  // As publicações da Windsor só são pedidas se algum perfil depender dela.
  let midiasWindsor: unknown
  async function midiasDaWindsor(): Promise<unknown> {
    if (midiasWindsor === undefined) {
      midiasWindsor = await windsor(chaveWindsor, ['username', 'media_id', 'media_type', 'media_product_type', 'timestamp', 'media_permalink', 'media_url', 'media_thumbnail_url'], 'last_90dT')
    }
    return midiasWindsor
  }

  const relatorio: Record<string, unknown> = {}

  for (const usuario of PERFIS) {
    const z = perfisZernio.get(usuario)
    const w = z ? null : perfilDaWindsor(linhasWindsor, usuario)
    const p = z ?? w
    if (!p) {
      relatorio[usuario] = { gravado: false, motivo: 'perfil sem dados validos na Zernio e na Windsor' }
      continue
    }
    const fonte = z ? 'zernio' : 'windsor'
    const { seguidores, seguindo, publicacoes } = p
    const anterior = inteiroGravado(atuais.get(usuario)?.seguidores)
    if (anterior && Math.abs(seguidores - anterior) / anterior > VARIACAO_MAXIMA) {
      relatorio[usuario] = { gravado: false, fonte, motivo: 'variacao implausivel', anterior, recebido: seguidores }
      continue
    }

    // 4. Publicações mais recentes do feed, da mesma fonte dos números, com a
    // capa copiada para o Storage. Falha aqui não impede gravar os números:
    // a grade anterior continua.
    let recentes: PublicacaoLida[] = []
    let erroPosts: string | null = null
    try {
      recentes = z
        ? await publicacoesDaZernio(chaveZernio, z.contaId)
        : publicacoesDaWindsor(await midiasDaWindsor(), usuario, POSTS_POR_PERFIL)
    } catch (e) {
      erroPosts = String(e)
    }
    const posts: Linha[] = []
    for (const m of recentes) {
      const caminho = `instagram/${usuario}/${m.id}.jpg`
      try {
        const img = await fetch(m.capa)
        if (!img.ok) continue
        const envio = await fetch(`${url}/storage/v1/object/${BUCKET}/${caminho}`, {
          method: 'POST',
          headers: { apikey: servico, Authorization: `Bearer ${servico}`, 'Content-Type': 'image/jpeg', 'x-upsert': 'true', 'cache-control': '31536000' },
          body: await img.arrayBuffer(),
        })
        if (!envio.ok) continue
      } catch { continue }
      posts.push({ id: m.id, link: m.link, imagem: `${url}/storage/v1/object/public/${BUCKET}/${caminho}`, tipo: m.tipo, data: m.data })
    }

    // Bio e link só entram quando a Windsor devolveu o perfil; senão ficam como estão.
    const registro: Linha = { usuario, seguidores, seguindo, publicacoes, atualizado_em: new Date().toISOString(), ...bioESiteDaWindsor(linhasWindsor, usuario) }
    if (p.nome) registro.nome = p.nome
    // Com menos de 3 capas, mantém a grade anterior em vez de mostrar buracos.
    if (posts.length >= 3) registro.posts = posts

    const g = await fetch(`${url}/rest/v1/site_instagram?on_conflict=usuario`, {
      method: 'POST',
      headers: { ...db, Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(registro),
    })
    relatorio[usuario] = g.ok
      ? { gravado: true, fonte, seguidores, publicacoes_lidas: recentes.length, posts: posts.length, ...(erroPosts ? { aviso_posts: erroPosts } : {}) }
      : { gravado: false, fonte, motivo: `gravacao HTTP ${g.status}`, corpo: (await g.text()).slice(0, 300) }
  }

  return responder(200, { ok: true, etapa: 'concluido', fontes, perfis: relatorio })
})
