import { useEffect, useRef } from 'react'
import { registrarClique } from '../lib/analytics'
import { ativarGoogle } from '../lib/google'
import { origemDaVisita } from '../lib/origem'
import { escolhaPrivacidade, guardarEscolha } from '../lib/privacidade'

export function AvisoPrivacidade() {
  const dialogo = useRef<HTMLDialogElement>(null)
  const inicializado = useRef(false)

  // Abre sem bloquear a página e sem tirar o foco de onde a pessoa está.
  function abrir() {
    const d = dialogo.current
    if (!d || d.open) return
    const antes = document.activeElement as HTMLElement | null
    d.show()
    if (d.contains(document.activeElement)) (document.activeElement as HTMLElement).blur()
    antes?.focus?.({ preventScroll: true })
  }

  useEffect(() => {
    if (!inicializado.current) {
      inicializado.current = true
      if (escolhaPrivacidade() === 'accepted') {
        ativarGoogle()
        origemDaVisita()
        registrarClique('visualizacao_pagina', null, 'page_view')
      } else if (!escolhaPrivacidade()) {
        abrir()
      }
    }
    const reabrir = () => abrir()
    window.addEventListener('vert:privacy-settings', reabrir)
    return () => window.removeEventListener('vert:privacy-settings', reabrir)
  }, [])

  function escolher(opcao: 'accepted' | 'declined') {
    guardarEscolha(opcao)
    dialogo.current?.close()
    if (opcao === 'accepted') {
      ativarGoogle()
      origemDaVisita()
      registrarClique('visualizacao_pagina', null, 'page_view')
    }
  }

  // Faixa no canto, sem bloquear a página: nada é medido enquanto a pessoa não escolhe.
  return (
    <dialog ref={dialogo} className="aviso-privacidade" aria-labelledby="aviso-privacidade-titulo"
      aria-describedby="aviso-privacidade-descricao">
      <div className="aviso-privacidade__corpo">
        <div className="aviso-privacidade__texto">
        <h2 id="aviso-privacidade-titulo" className="font-display text-xl font-normal leading-tight">Cookies e proteção de dados</h2>
        <p id="aviso-privacidade-descricao" className="mt-1.5 text-[0.8125rem] leading-relaxed text-conteudo-suave">
          Guardamos só o necessário para lembrar sua escolha. Se aceitar, medimos acessos, origem e cliques para melhorar o site e o atendimento.
        </p>
        <details className="aviso-privacidade__detalhes">
          <summary>Saiba mais</summary>
          <p>
            Nome e WhatsApp são pedidos só quando você decide falar com a equipe, e usados apenas para responder ao pedido. Origem e campanha só acompanham o contato se você aceitar as métricas. Você pode mudar sua escolha em “Privacidade e dados”, no rodapé.{' '}
            <a href="/privacidade" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Ler a política de privacidade</a>
          </p>
        </details>
        </div>
        <div className="aviso-privacidade__acoes">
          <button className="aviso-privacidade__recusar" type="button" onClick={() => escolher('declined')}>Continuar sem métricas</button>
          <button className="aviso-privacidade__autorizar" type="button" onClick={() => escolher('accepted')}>Aceitar</button>
        </div>
      </div>
    </dialog>
  )
}
