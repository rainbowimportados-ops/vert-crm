# Padrão visual do site do Instituto Vert

Este arquivo é o padrão aprovado pelo Breno para a página principal do site
(`site/src`). O `DESIGN.md` ao lado é só uma análise de referência do Airbnb e
não vale como regra do site.

Aprovado em 23/12/2026. Alcance: polir mantendo a identidade.

## Direção

- **Identidade:** a que já existe. Nada de fonte, cor ou animação nova.
- **Fontes:** Cormorant Garamond nos títulos e Montserrat no texto.
- **Cores:** só as variáveis do site (`--cor-marca-forte`, `--cor-conteudo`,
  `--cor-conteudo-suave`, `--cor-superficie` e as demais de `src/index.css`).
- **Ação principal da página:** agendar avaliação. Todo botão de agendar usa
  `BotaoWhatsApp` com `intencao="avaliacao"`, que abre o formulário de captura.
- **Tamanho mínimo de texto:** 12px (`0.75rem`).

## As 10 regras

Sempre:

1. Nenhum texto de leitura abaixo de 12px, fora a linha legal das mídias de paciente.
2. Há um botão de agendar a no máximo três seções de distância em qualquer ponto da página.
3. Todo botão de agendar novo usa o componente e o rastreio que já existem
   (`BotaoWhatsApp`, com um nome próprio em `rastreio`).
4. O aviso de cookies não cobre botão nem selo na primeira tela, em 390 e em 1440px.
5. A página funciona em 390px sem cortar nada.

Nunca:

6. Mudar palavra, lugar ou tamanho da linha legal das mídias de paciente
   (`marca-midia-paciente.css`, `MarcaMidiaPaciente.tsx`).
7. Mudar texto, foto ou ordem de seção.
8. Número, depoimento ou selo inventado.
9. Fonte, cor ou animação nova.
10. Alteração em formulário, rastreio, banco ou login.

## Exceções conhecidas

- **Regra 4 no celular:** em 390px o aviso de cookies fica embaixo e cobre os
  selos "Por escrito" e "Sem retoque" até a pessoa escolher. Sobram só 22px
  abaixo dos selos, então nenhum aviso no rodapé da tela os deixa à vista. A
  alternativa era pôr o aviso no topo, sobre o rosto da foto; o Breno deixou a
  escolha em aberto e ficou embaixo (28/12/2026). O botão "Agendar avaliação"
  e o "2 unidades" ficam livres. No computador (1024px ou mais) a regra é
  cumprida.
- **Regra 1 no formulário:** "Etapa 1 de 2", em `Captura.tsx`, tem 11px. Subir
  exige mexer no formulário, que a regra 10 proíbe.

## Aviso de cookies

- Os textos e os dois botões ("Continuar sem métricas" e "Aceitar") não mudam.
- No computador é uma faixa de uma linha, alinhada à esquerda da primeira tela,
  que reserva 15,5rem à direita para "Nossas unidades". Se a lista de unidades
  crescer no painel, confira de novo se a faixa encosta nela.
- O título "Cookies e proteção de dados" aparece só em 1280px ou mais. Abaixo
  disso fica oculto na tela e continua disponível para leitores de tela.

## Como conferir uma mudança

- `npm run typecheck`, `npm run build` e `npm run e2e` dentro de `site/`.
- A compilação local usa o banco real do site. Ao abrir a página fora dos
  testes, bloqueie todo envio que não seja leitura e não aceite o aviso de
  cookies.
