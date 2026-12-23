import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { type Linha, perfisDaResposta, publicacoesDaResposta } from './zernio.ts'

/**
 * Mantém atualizados os perfis do Instagram exibidos na landing
 * (institutovert.app, seção "No Instagram"). Roda a cada 6 h pelo pg_cron.
 *
 * Lê da Zernio, que o CRM já usa e que fala com a Meta: seguidores, seguindo
 * e total de posts de cada perfil conectado lá, e as 6 publicações mais
 * recentes do feed. As capas são copiadas para o Storage (bucket
 * digital-card-media, pasta instagram/<usuario>/) para não depender de link
 * de terceiro.
 *
 * Antes a fonte era a Windsor.ai. Ela pausou as leituras quando a conta
 * gratuita passou do limite de contas conectadas, e o site ficou meses sem
 * atualizar.
 *
 * A Zernio não entrega a bio nem o link do perfil: esses dois campos não são
 * enviados na gravação e ficam como estão no banco.
 *
 * Perfil que não está conectado na Zernio é só pulado, com o motivo no
 * relatório; ao ser conectado lá, entra sozinho na leitura seguinte.
 *
 * Regra: na dúvida, não grava. O site já mostra dados válidos; trocá-los por
 * lixo é pior do que deixá-los envelhecer algumas horas.
 */

const ZERNIO = 'https://zernio.com/api/v1'
const PERFIS = ['institutovert.br', 'dra.anitaalmeida']
const BUCKET = 'digital-card-media'
const POSTS_POR_PERFIL = 6
const VARIACAO_MAXIMA = 0.35
const HORAS_ENTRE_LEITURAS = 5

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

Deno.serve(async (req) => {
  const chaveZernio = (Deno.env.get('ZERNIO_API_KEY') ?? '').trim().replace(/^["'`]+|["'`]+$/g, '').trim()
  const url = Deno.env.get('SUPABASE_URL')
  const servico = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!chaveZernio) return responder(500, { ok: false, etapa: 'configuracao', erro: 'ZERNIO_API_KEY nao esta nos secrets do projeto' })
  if (!url || !servico) return responder(500, { ok: false, etapa: 'configuracao', erro: 'ambiente sem SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY' })

  const db = { apikey: servico, Authorization: `Bearer ${servico}`, 'Content-Type': 'application/json' }
  const forcar = req.headers.get('x-forcar') === servico

  // 1. Reserva atômica no banco: com a chave publicável qualquer um chama esta
  // função, então só uma chamada por janela chega à Zernio.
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

  // 3. Perfis conectados na Zernio, com os números de hoje.
  let perfis
  try {
    perfis = perfisDaResposta(await zernio(chaveZernio, '/accounts/follower-stats', { granularity: 'daily' }), PERFIS)
  } catch (e) {
    return responder(502, { ok: false, etapa: 'zernio', erro: String(e) })
  }

  const relatorio: Record<string, unknown> = {}

  for (const usuario of PERFIS) {
    const p = perfis.get(usuario)
    if (!p) {
      relatorio[usuario] = { gravado: false, motivo: 'perfil nao conectado na Zernio ou numeros invalidos' }
      continue
    }
    const { seguidores, seguindo, publicacoes } = p
    const anterior = inteiroGravado(atuais.get(usuario)?.seguidores)
    if (anterior && Math.abs(seguidores - anterior) / anterior > VARIACAO_MAXIMA) {
      relatorio[usuario] = { gravado: false, motivo: 'variacao implausivel', anterior, recebido: seguidores }
      continue
    }

    // 4. Publicações mais recentes do feed, com a capa copiada para o Storage.
    // Falha aqui não impede gravar os números: a grade anterior continua.
    let recentes: ReturnType<typeof publicacoesDaResposta> = []
    let erroPosts: string | null = null
    try {
      // Pede mais do que usa, porque os stories vêm na mesma lista e saem no filtro.
      recentes = publicacoesDaResposta(
        await zernio(chaveZernio, '/analytics', { accountId: p.contaId, platform: 'instagram', source: 'external', limit: '40' }),
        POSTS_POR_PERFIL,
      )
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

    // Bio e site não vêm da Zernio: fora do registro, ficam como estão.
    const registro: Linha = { usuario, seguidores, seguindo, publicacoes, atualizado_em: new Date().toISOString() }
    if (p.nome) registro.nome = p.nome
    // Com menos de 3 capas, mantém a grade anterior em vez de mostrar buracos.
    if (posts.length >= 3) registro.posts = posts

    const g = await fetch(`${url}/rest/v1/site_instagram?on_conflict=usuario`, {
      method: 'POST',
      headers: { ...db, Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(registro),
    })
    relatorio[usuario] = g.ok
      ? { gravado: true, seguidores, posts: posts.length, ...(erroPosts ? { aviso_posts: erroPosts } : {}) }
      : { gravado: false, motivo: `gravacao HTTP ${g.status}`, corpo: (await g.text()).slice(0, 300) }
  }

  return responder(200, { ok: true, etapa: 'concluido', fonte: 'zernio', perfis: relatorio })
})
