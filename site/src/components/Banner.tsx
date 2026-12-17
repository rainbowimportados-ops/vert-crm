import { registrarClique } from '../lib/analytics'
import { useConteudo } from '../lib/ConteudoContexto'
import { imagemLeve } from '../lib/imagem'
import { Reveal } from './Reveal'

/** Campanha em destaque. Não aparece enquanto não houver imagem ou título. */
export function Banner() {
  const { banner } = useConteudo()
  if (!banner) return null

  const conteudo = (
    <div className="glass-card overflow-hidden rounded-painel border border-borda bg-superficie shadow-1">
      {banner.imagem && (
        <img
          src={imagemLeve(banner.imagem, 1280)}
          onError={(e) => {
            // otimizador indisponível: mostra o arquivo original
            if (banner.imagem && e.currentTarget.src !== banner.imagem) e.currentTarget.src = banner.imagem
          }}
          alt={banner.titulo ?? 'Campanha do Instituto Vert'}
          className="w-full object-cover"
          loading="lazy"
        />
      )}
      {(banner.titulo || banner.texto) && (
        <div className="p-6 sm:p-8">
          {banner.titulo && (
            <h2 className="font-display text-2xl text-conteudo">{banner.titulo}</h2>
          )}
          {banner.texto && <p className="lead mt-2">{banner.texto}</p>}
        </div>
      )}
    </div>
  )

  return (
    <section className="pt-10 sm:pt-14">
      <div className="container-vert">
        <Reveal>
          {banner.link ? (
            <a
              href={banner.link}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => registrarClique('banner_campanha')}
              className="block transition duration-padrao ease-saida hover-fino:hover:-translate-y-1"
            >
              {conteudo}
            </a>
          ) : (
            conteudo
          )}
        </Reveal>
      </div>
    </section>
  )
}
