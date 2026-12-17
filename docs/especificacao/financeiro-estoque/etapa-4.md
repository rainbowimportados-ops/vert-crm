# Etapa 4 — Comercial e financeiro

Catálogo com faixas de preço, orçamento checkout versionado, documentos, recebíveis, pagamentos, estorno, caixa e indicadores.

**Aceite da etapa:** Achado → plano → orçamento → aprovação → recebíveis → pagamento conciliável, sem declarar pagamento na aprovação.

| # | ID | Título | Prioridade | Tamanho | Depende de |
|---|---|---|---|---|---|
| #70 | F4-01 | Catálogo de procedimentos com faixas de preço | P1 | M | — |
| #71 | F4-02 | Orçamento estilo checkout | P1 | G | F4-01 |
| #72 | F4-03 | Versões do orçamento | P1 | M | F4-02 |
| #73 | F4-04 | Descontos com limites e aprovação | P1 | M | F4-02, D-07 |
| #74 | F4-05 | Condições de pagamento e simulação de taxas | P1 | M | F4-02 |
| #75 | F4-06 | Aprovação gera plano, documento e recebíveis | P0 | G | F4-03, F3-05, F4-08 |
| #76 | F4-07 | Modelos versionados e documento imutável | P1 | M | — |
| #77 | F4-08 | Recebíveis, parcelas e pagamentos | P0 | G | — |
| #78 | F4-09 | Estorno e imutabilidade | P0 | M | F4-08 |
| #79 | F4-10 | Caixa por unidade | P1 | M | F4-08 |
| #80 | F4-11 | Despesas e contas a pagar | P1 | M | — |
| #81 | F4-12 | Repasses por profissional | P2 | M | D-15, F4-08 |
| #82 | F4-13 | Indicadores com fórmula declarada | P1 | M | F4-08 |
| #83 | F4-14 | Rentabilidade por procedimento | P2 | M | F5-06 |

## Critérios de pronto

- **F4-01** — Constraint de ordem das faixas no banco
- **F4-02** — Orçamento com 5 itens em menos de 1 minuto
- **F4-03** — Nova versão preserva a anterior
- **F4-04** — Desconto acima do limite fica pendente até aprovação
- **F4-05** — Simulação bate com cálculo de referência
- **F4-06** — Uma aprovação produz os três registros atomicamente
- **F4-07** — Editar o modelo não altera documento emitido
- **F4-08** — Receber parcela é atômico
- **F4-09** — Estornar mantém original e estorno visíveis
- **F4-10** — Fechamento mostra diferença
- **F4-11** — Despesa recorrente gera ocorrências sem duplicar
- **F4-12** — Extrato reproduzível a partir dos pagamentos
- **F4-13** — Drill-down chega às transações
- **F4-14** — Margem por procedimento com critério visível
