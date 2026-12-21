import { useId, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent, ReactNode } from 'react'
import { IconImagem, IconPausa, IconPlay } from './Icon'
import { CreditosMidiaPaciente, MarcaMidiaPaciente } from './MarcaMidiaPaciente'
import './sorrisos.css'
import { useLarguraNitida, useTransicao } from './useTransicao'

// Montagens originais: antes em cima e depois embaixo. A janela apenas revela
// cada metade; não há retoque, morphing ou geração de dentes.
export type Registro = { url: string; titulo: string; largura: number; altura: number }

/** Controles abaixo da foto (não cobrem o sorriso), iguais para todos os comparadores. */
export function BarraControles({
  reproduzindo,
  bloqueado = false,
  aoVerAntes,
  aoReproduzir,
  aoVerDepois,
}: {
  reproduzindo: boolean
  bloqueado?: boolean
  aoVerAntes: () => void
  aoReproduzir: () => void
  aoVerDepois: () => void
}) {
  const parar = (e: PointerEvent) => e.stopPropagation()
  return (
    <div className="sorriso-barra" onPointerDown={parar}>
      <button type="button" onClick={aoVerAntes} disabled={bloqueado}>
        <IconImagem className="h-[18px] w-[18px]" /> <span>Ver antes</span>
      </button>
      <button type="button" onClick={aoReproduzir} disabled={bloqueado}>
        {reproduzindo ? <IconPausa className="h-[18px] w-[18px]" /> : <IconPlay className="h-[18px] w-[18px]" />}
        <span className="rotulo-longo">{reproduzindo ? 'Pausar' : 'Reproduzir transição'}</span>
        <span className="rotulo-curto" aria-hidden="true">{reproduzindo ? 'Pausar' : 'Reproduzir'}</span>
      </button>
      <button type="button" onClick={aoVerDepois} disabled={bloqueado}>
        <IconImagem className="h-[18px] w-[18px]" /> <span>Ver depois</span>
      </button>
    </div>
  )
}

export function RotulosAntesDepois({ antes = true, depois = true }: { antes?: boolean; depois?: boolean }) {
  return (
    <div className="sorriso-rotulos" aria-hidden="true">
      <span style={{ visibility: antes ? 'visible' : 'hidden' }}>Antes</span>
      <span style={{ visibility: depois ? 'visible' : 'hidden' }}>Depois</span>
    </div>
  )
}

/**
 * `divisor` é a posição da linha, em % da largura: à esquerda fica o ANTES,
 * à direita o DEPOIS (convenção de leitura). 100 = só antes, 0 = só depois.
 */
export function ComparadorSorriso({
  registro,
  className = '',
  creditos = false,
  children,
}: {
  registro: Registro
  className?: string
  /** A linha de créditos aparece uma vez por seção; a marca d'água fica em toda foto. */
  creditos?: boolean
  children?: ReactNode
}) {
  const [carregou, setCarregou] = useState(false)
  const [falhou, setFalhou] = useState(false)
  const figura = useRef<HTMLElement>(null)
  const bloqueado = !carregou || falhou
  const { divisor, reproduzindo, mover, alternar } = useTransicao(figura, !bloqueado)
  const larguraMaxima = useLarguraNitida(registro.largura)
  const id = useId()

  function arrastar(evento: PointerEvent<HTMLDivElement>) {
    const area = evento.currentTarget.getBoundingClientRect()
    mover(((evento.clientX - area.left) / area.width) * 100)
  }

  const antes = Math.round(divisor)
  const depois = 100 - antes

  return (
    <figure ref={figura} className={`sorriso-comparador ${className}`} style={{ '--proporcao': registro.largura / (registro.altura / 2), '--largura-nitida': `${larguraMaxima}px` } as CSSProperties}>
      <div className="sorriso-janela" style={{ aspectRatio: `${registro.largura} / ${registro.altura / 2}` }}
        onPointerDown={(e) => {
          if (e.button !== 0 || bloqueado) return
          e.currentTarget.setPointerCapture(e.pointerId)
          arrastar(e)
        }}
        onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) arrastar(e) }}
        onPointerUp={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId) }}>
        <div className="sorriso-metade sorriso-depois">
          <img src={registro.url} alt={`${registro.titulo}: depois do tratamento`} width={registro.largura} height={registro.altura} loading="lazy" draggable={false}
            onLoad={() => setCarregou(true)} onError={() => setFalhou(true)} />
        </div>
        <div className="sorriso-metade" style={{ clipPath: `inset(0 ${100 - divisor}% 0 0)` }}>
          <img src={registro.url} alt={`${registro.titulo}: antes do tratamento`} width={registro.largura} height={registro.altura} loading="lazy" draggable={false} />
        </div>
        <MarcaMidiaPaciente />
        <div className="sorriso-divisor sorriso-divisor--sutil" style={{ left: `${divisor}%` }} aria-hidden="true" />
        <RotulosAntesDepois antes={divisor > 12} depois={divisor < 88} />
        {children}
      </div>
      <BarraControles reproduzindo={reproduzindo} bloqueado={bloqueado}
        aoVerAntes={() => mover(100)} aoReproduzir={alternar} aoVerDepois={() => mover(0)} />
      {falhou && <p role="status" className="mt-2 text-sm">Não foi possível carregar a foto. Tente atualizar a página.</p>}
      {/* O arraste é visual; teclado e leitores de tela usam este controle. */}
      <label htmlFor={id} className="sr-only">Comparar antes e depois: {registro.titulo}</label>
      <input id={id} className="sr-only" type="range" min="0" max="100" value={divisor} disabled={bloqueado}
        aria-valuetext={`${antes} por cento antes, ${depois} por cento depois`}
        onChange={(e) => mover(Number(e.target.value))} />
      {creditos && <CreditosMidiaPaciente />}
    </figure>
  )
}
