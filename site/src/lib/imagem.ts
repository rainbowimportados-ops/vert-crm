/**
 * Imagens de divulgação guardadas no Storage da Supabase (logo, campanha,
 * capas do Instagram) chegam no tamanho original, às vezes com mais de 1 MB.
 * Entregá-las direto gasta o tráfego de saída da Supabase a cada visita.
 *
 * `imagemLeve` troca o endereço pelo otimizador de imagens da Vercel: ele busca
 * o original uma vez, guarda no cache uma versão redimensionada (WebP/AVIF) e
 * serve essa versão aos visitantes. Só reduz e comprime; não usa IA.
 *
 * Fotos de antes e depois (pasta landing/casos) ficam de fora de propósito: já
 * são publicadas leves e devem aparecer exatamente como foram enviadas.
 *
 * A lista de larguras e o domínio permitido estão em vercel.json (`images`).
 */
const ORIGEM = 'https://xiskevunqbvmoclygppc.supabase.co/storage/v1/object/public/digital-card-media/'
const LARGURAS = [160, 320, 480, 640, 960, 1280, 1920] as const

export function imagemLeve(url: string | undefined, largura: number, qualidade = 80): string {
  if (!url || !url.startsWith(ORIGEM) || url.startsWith(`${ORIGEM}landing/casos/`)) return url ?? ''
  // Fora da Vercel (npm run dev) o otimizador não existe: usa o original.
  if (import.meta.env.DEV) return url
  const w = LARGURAS.find((l) => l >= largura) ?? LARGURAS[LARGURAS.length - 1]
  return `/_vercel/image?url=${encodeURIComponent(url)}&w=${w}&q=${qualidade}`
}
