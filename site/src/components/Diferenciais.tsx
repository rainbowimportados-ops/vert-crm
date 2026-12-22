import { diferenciais } from '../config/site'
import { Reveal } from './Reveal'

export function Diferenciais() {
  return (
    <section className="secao">
      <div className="container-vert grid gap-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-12">
        <Reveal>
          <p className="olho">Por que a Vert</p>
          <h2 className="titulo-secao mt-3">
            Menos promessa,
            <br />
            mais previsibilidade
          </h2>
          <p className="lead mt-4 max-w-md">
            Nosso trabalho é tirar a incerteza do caminho. Você entende o diagnóstico, conhece as
            alternativas e decide com informação — não com pressa.
          </p>
        </Reveal>

        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
          {diferenciais.map((item, indice) => (
            <Reveal key={item.titulo} delay={indice * 60} className="h-full">
              <div className="diferencial-cartao glass-card interactive-card h-full">
                <span className="diferencial-cartao__numero" aria-hidden="true">{String(indice + 1).padStart(2, '0')}</span>
                <h3 className="font-display text-xl leading-tight text-conteudo">{item.titulo}</h3>
                <p className="mt-2 text-sm leading-relaxed text-conteudo-suave">{item.texto}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}
