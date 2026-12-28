import { etapas } from '../config/site'
import { useConteudo } from '../lib/ConteudoContexto'
import { BotaoWhatsApp } from './CTA'
import { Reveal } from './Reveal'

// Mesma mensagem dos outros botões de agendar da página.
const MENSAGEM = 'Olá! Vim pelo site e gostaria de agendar uma avaliação.'

/** Linha do tempo: horizontal no computador, vertical no celular (sem carrossel cortado). */
export function Etapas() {
  const { clinica } = useConteudo()
  return (
    <section id="como-funciona" className="secao">
      <div className="container-vert">
        <Reveal className="max-w-texto">
          <p className="olho">Como funciona</p>
          <h2 className="titulo-secao mt-3">Do primeiro contato ao retorno</h2>
        </Reveal>

        <ol className="etapas-linha mt-8 sm:mt-12">
          {etapas.map((etapa, indice) => (
            /* `as="li"` mantém o item como filho direto de <ol>. */
            <Reveal key={etapa.titulo} as="li" delay={indice * 90} className="etapas-linha__item">
              <span className="etapas-linha__numero" aria-hidden="true">{String(indice + 1).padStart(2, '0')}</span>
              <div>
                <h3 className="font-display text-xl text-conteudo">{etapa.titulo}</h3>
                <p className="mt-2 text-sm leading-relaxed text-conteudo-suave">{etapa.texto}</p>
              </div>
            </Reveal>
          ))}
        </ol>

        <div className="mt-8 sm:mt-12">
          <BotaoWhatsApp
            rastreio="etapas_agendar"
            intencao="avaliacao"
            numero={clinica.whatsappComercial}
            mensagem={MENSAGEM}
            icone="seta"
          >
            Agendar avaliação
          </BotaoWhatsApp>
        </div>
      </div>
    </section>
  )
}
