# O que o VertControl já faz em Agenda e Ficha

Linha de base do levantamento de paridade. Existe para que a comparação com o
sistema que a clínica usa hoje seja um **diff**, e não um levantamento do zero —
e para que ninguém reconstrua o que já está pronto.

Levantado lendo o código em `main`, não a tela. Onde diz "não encontrado", quer
dizer que não há ocorrência no código; vale confirmar na interface antes de virar
tarefa.

## Agenda (`/`, `src/pages/Agenda.tsx`, 3.959 linhas)

**Tem:**

| Recurso | Observação |
|---|---|
| Visão dia e semana | `"day"` e `"week"` |
| Salas | O recurso mais presente da tela (140 referências): grade por sala, transferência entre salas, "enviar para a sala" |
| Situação do agendamento | `agendado`, `confirmado`, `atendendo`, `finalizado`, `cancelado` — mais a tabela `appointment_statuses`, que permite status próprios da clínica |
| Troca rápida de situação | `handleQuickStatusUpdate` |
| Cronômetro de consulta | `ConsultationTimer` + marca "em atendimento" |
| Encaixe | 3 referências |
| Bloqueio de horário | 7 referências |
| Feriados | 18 referências, tabela `holidays` |
| Horário de funcionamento | Tabela `working_hours` |
| Confirmação por WhatsApp | 18 referências |
| Cronograma de tratamento | `handleLoadCronograma`, integra `treatment_plans` |
| Sugestão de horário por IA | Edge function `suggest-agenda-slots` |
| Preferências por usuário | `agenda_preferences` |

**Campos do agendamento:** paciente, doutor, sala, data, hora, duração,
procedimento(s), tipo de consulta, situação de agendamento, status do
atendimento, marcação, observações, valores, documentação.

**Não encontrado no código** — candidatos naturais a lacuna, comuns em software
odontológico:

- **Recorrência** de agendamento (zero ocorrências).
- **Lista de espera / fila de encaixe** (zero).
- **Arrastar e soltar para remarcar** (zero) — hoje remarcar exige abrir o
  agendamento. É a diferença de agilidade que mais aparece no balcão.
- **Visão de mês** — a constante `"month"` existe uma vez, contra 11 de `"day"` e
  10 de `"week"`; provavelmente não é uma visão completa.

## Ficha do paciente (`/pacientes`, `src/components/PatientProfile.tsx`, 2.124 linhas)

**13 abas:** ficha · anamnese · prontuário · tratamento · avaliações · exames ·
orçamentos · contratos · financeiro · agenda · recall · notas · timeline.

**Tem:** plano de tratamento com evolução por sessão, anamnese com tokens,
exames com laudo, orçamentos com faixa de preço e margem, contratos e termos com
modelo, parcelas e recebimento, histórico de agendamentos, recall, notas livres
e linha do tempo do paciente.

## Migração de dados — o caminho já existe e já foi usado

- `src/components/ImportPatients.tsx` — importa pacientes de planilha, já
  entendendo cabeçalho em português (Nome, CPF, Data de nascimento, Telefones,
  Rua, Bairro, Cidade, CEP, Código, Campanha, Status).
- `src/components/ImportAgenda.tsx` + `src/lib/importAgendaParsers.ts` — importa
  agenda, normalizando situação (`realizado`, `faltou`, `cancelado`,
  `confirmado`, `aguardando`, `desmarcou e reagendou`) e detectando formato de
  data (DMY/MDY/ISO) com desempate por evidência.

**Leia o cabeçalho de `importAgendaParsers.ts` antes de mexer nisso.** Uma
importação anterior — a planilha real do Instituto Vert, 8.441 linhas — gravou
**todos** os agendamentos 3 horas adiantados, porque a hora vinha como número de
série do Excel e o fuso entrava na conta na leitura. O arquivo existe, com teste,
justamente para isso não se repetir. Qualquer importador novo lê o número de
série direto da célula.

## Sistema de origem: Santé Odonto (`app.santeodonto.io`)

O domínio está **bloqueado pela política de rede do ambiente** — o proxy responde
403 ao CONNECT, tanto para `app.santeodonto.io` quanto para `santeodonto.io`.
Enquanto não for liberado, o `levantar.mjs` não roda.

O que segue foi levantado da **documentação pública** do produto, não da conta da
clínica. Vale como primeira aproximação; confirmar na tela quando o acesso abrir.

### Já em paridade — não reconstruir

Bloqueio de horário · multiprofissional · encaixe · confirmação e lembrete por
WhatsApp · retorno/recall · financeiro (contas, fluxo de caixa, comissões) ·
plano de tratamento · orçamento · documentos com modelo.

### Lacunas confirmadas — uma Issue cada

| Lacuna | Situação no VertControl | Issue |
|---|---|---|
| **Odontograma interativo** | Nenhuma noção de dente no sistema | #49 |
| **Remarcar arrastando** | Remarcar exige abrir o agendamento | #50 |
| **Lista de espera com oferta automática** | Não existe fila | #51 |

**A #49 é a única que é de modelo de dados, e é a que bloqueia a migração.** O
sistema hoje sabe que um procedimento foi feito em "10 dentes" (`allow_quantity`
+ `unit_label`) mas não sabe **quais** — não há tabela, coluna, nem numeração FDI.
O histórico clínico por dente do Santé não tem para onde ir.

### A confirmar quando o acesso abrir

- Aniversário por WhatsApp (1 arquivo cita `birthday` aqui).
- Assinatura digital de documentos — aqui o fluxo é imprimir e assinar no papel.
- Visão de mês na agenda.
- Recorrência de agendamento.
- Módulo de Harmonização Facial (diagrama facial e plano de aplicação), que o
  Santé oferece e aqui não existe — só entra no escopo se a clínica usar.

## O que falta para fechar o levantamento

1. **Liberar `app.santeodonto.io`** na política de rede do ambiente.
2. Conta de teste, sem paciente real.
3. Rodar `tools/recon/levantar.mjs` e comparar a saída com este inventário.
4. Uma Issue por lacuna nova confirmada — não uma Issue guarda-chuva.
