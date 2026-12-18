# Etapa 5 — Estoque e compras

Estoque por item físico único com lote, local, etiquetas, bipagem, consumo parcial e inventário.

**Aceite da etapa:** 10 itens iguais → 10 etiquetas únicas → transferir → inventariar → custo por atendimento.

| # | ID | Título | Prioridade | Tamanho | Depende de |
|---|---|---|---|---|---|
| #84 | F5-01 | Modelo de estoque: produto, lote, item físico e local | P1 | G | F0-05 |
| #85 | F5-02 | Movimentações por funções transacionais | P1 | M | F5-01 |
| #86 | F5-03 | Entrada em lote com etiquetas 48×30 | P1 | M | F5-01, D-10 |
| #87 | F5-04 | Bipagem com ações por item | P1 | M | F5-02 |
| #88 | F5-05 | Consumo parcial | P2 | M | F5-02, D-09 |
| #89 | F5-06 | Consumo ligado ao atendimento | P2 | M | F3-06 |
| #90 | F5-07 | Inventário com divergências | P1 | G | F5-04 |
| #91 | F5-08 | Compras e recebimento | P2 | M | F5-03 |
| #92 | F5-09 | Alertas de mínimo, validade e FEFO | P2 | P | F2-03 |

## Critérios de pronto

- **F5-01** — Apagar produto não apaga histórico
- **F5-02** — Dois operadores no mesmo item: só um vence (teste)
- **F5-03** — 10 itens iguais geram 10 etiquetas distintas lidas pelo scanner
- **F5-04** — Transferir item entre salas só bipando
- **F5-05** — Três consumos parciais e remanescente visíveis
- **F5-06** — Custo de material aparece na sessão
- **F5-07** — Inventário fechado gera ajustes rastreáveis
- **F5-08** — Receber compra cria itens e etiquetas
- **F5-09** — Lote vencendo gera tarefa
