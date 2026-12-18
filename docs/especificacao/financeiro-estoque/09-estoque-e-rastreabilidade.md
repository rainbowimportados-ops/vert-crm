# 09 — Estoque unitário, etiquetas e inventário

## Identidade e hierarquia

**Produto mestre** (ex.: resina cor BL2) → **Lote** (fabricante/fornecedor, lote, validade) → **Item físico único** (ex.: uma seringa específica) → **Movimentações/consumos**.

Cada unidade física recebe **identificador próprio**, ainda que seja do mesmo produto e lote. EAN/GTIN do fabricante identifica o tipo comercial, mas **não substitui o código interno exclusivo** do item. Código interno não deve ser reciclado.

**Localização:** empresa → unidade → estoque → sala → armário → gaveta (níveis opcionais). Status: em recebimento, disponível, reservado, em uso, transferido/em trânsito, consumido/esgotado, vencido, descartado, perdido, em divergência. Separar localização física de condição/estado.

## Entrada em lote sem retrabalho

Selecionar produto mestre existente ou cadastrar uma única vez → quantidade → lote → validade → custo → fornecedor → NF/anexos → unidade/local → confirmar → sistema gera N identificadores únicos e fila de impressão de **N etiquetas**. Etiquetas compactas, referência inicial **48 × 30 mm**, configurável por impressora, com QR/Code 128, código legível e nome abreviado. Testar leitura em impressora real antes de definir layout final.

**Importação:** catálogo, planilha e identificação por código comercial, com validação de repetidos. Mesmo produtos cadastrados múltiplas vezes devem ser detectados/mesclados via fluxo controlado; não mesclar histórias de lotes automaticamente.

## Bipagem e saídas

Entrada manual ou scanner USB/Bluetooth (modo teclado), câmera em celular e leitor de código compatível. Bipar item → mostrar produto, código, lote, validade, unidade/local, condição e ações permitidas: consumir/usar, transferir, reservar, descartar, devolver, inventariar, ver histórico.

Motivos: consumo em atendimento/paciente, consumo geral, transferência interna, transferência entre filiais, perda, dano, descarte por vencimento, devolução, acerto de inventário. Vinculação clínica de consumo é opcional conforme tipo de material e privacidade.

## Materiais parcialmente consumíveis

O usuário deseja etiqueta **por embalagem/unidade física**, mas uma seringa de resina pode ser utilizada parcialmente em vários pacientes. Portanto separar:

- **Item físico único (embalagem):** identidade, quantidade nominal, unidade de medida e abertura.
- **Consumo/baixa parcial:** quantidade retirada, remanescente estimado, atendimento (se aplicável), usuário e motivo.
- **Finalização:** esgotado/descartado/vencido.

Permitir estratégias de controle por item (inteiro, parcial, kit/fracionado), com tolerâncias e método de custo definidos. Não marcar embalagem toda como consumida se apenas uma parte foi usada.

## Inventário semanal por bipagem

Escolher unidade/sala/local → congelar uma fotografia da quantidade/itens esperados na data/hora → bipar físicos encontrados → detectar repetido, item de outro lugar e item desconhecido → mostrar conferidos / esperados → revisar divergências → aprovação do responsável → ajustes auditáveis.

**Exemplo de divergência:** esperado item IV-0186 na Sala 2; bipado na Sala 3. Sugerir investigação ou movimentação de localização, não apagar rastro.

Conferência pode ser parcial por zona e periodicidade configurável (semanal inicial). Suportar mais de um operador sem duplicar contagens; lidar com movimentações durante o inventário (bloqueio pontual ou reconciliação, decisão técnica).

## Alertas

Estoque mínimo, validade próxima, vencido, inventário pendente, diferença de inventário, item sem local definido, lote com possível recall, recebimento não conferido e transferência não recebida. Sugerir FEFO (primeiro a vencer, primeiro a sair) sem forçar troca clínica indevida.

## Invariantes

- Código interno do item único em todo escopo definido e não reutilizável.
- Ninguém pode movimentar item de outra empresa.
- Movimentação não pode duplicar item nem criar estoque negativo inadvertido.
- Cada evento mantém quem/quando/de/para/motivo/referência.
- Excluir produto mestre não deve apagar itens ou movimentações históricas.
- Inventário fechado produz diferença e ajustes rastreáveis, não sobrescrita invisível.
