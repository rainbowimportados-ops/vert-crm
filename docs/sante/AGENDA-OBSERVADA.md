# Agenda do original: comportamento observado

Observação de 02/11/2026, somente leitura: nenhum agendamento criado, alterado ou excluído. Os formulários foram abertos e fechados sem salvar. Não há nomes de pacientes, telefones ou profissionais neste registro.

## Tela principal (`/appointment_by_chair`)

- **Cabeçalho:** botão ☰, que recolhe o painel esquerdo; título "Agendamentos"; setas ‹ › e botão "Hoje". O título do período ("segunda-feira, 2 de novembro de 2026" ou "1 – 7 de nov. de 2026") tem uma seta que abre um calendário mensal.
- **Botões à direita do cabeçalho:**
  - lupa: "Pesquisa de agendamento";
  - "Possíveis Retornos", com selo de contagem;
  - impressora.
- **Painel esquerdo:**
  - Mini calendário mensal: o dia atual fica em amarelo e o selecionado em azul. Dias com agendamento têm marcador triangular.
  - "Minhas agendas":
    - menu ⋮ com "Mostrar todas as salas";
    - alternância **Lado a lado (Diário)** / **Individuais (Semanal)**;
    - lista de salas com caixa de seleção e ⋮ "Mostrar apenas esta sala".
  - "Encaixe" (?): dica "Clique em um encaixe e arraste sobre a agenda para que seja feito o agendamento", com botão "+ Adicionar".
- **Grade:** FullCalendar.
  - Visão diária com uma coluna por sala ("Lado a lado"). Visão semanal com abas por sala e colunas dom–sáb ("Individuais").
  - Horário de 06:30 a 20:00, com intervalos de 15 minutos.
- **Feriado:** faixa no topo do dia ("Finados (feriado nacional)"), além de um bloco no dia inteiro com a situação "Folga/Feriado".
- **Cartão de agendamento:**
  - Fundo na cor da **situação**.
  - Quadradinho colorido, horário "08:00 - 09:30" e nome do paciente (ou o título, quando é compromisso).
  - Observação em itálico logo abaixo, cortada pela altura do cartão.
  - Vários cartões no mesmo horário ficam lado a lado.

## Detalhes do agendamento (clique no cartão)

- **Cabeçalho:** ícone, "Detalhes do agendamento", selo com o **tipo** ("Consulta"), seletor de **situação** com bolinha colorida, menu ⋮ e ×.
- **Coluna esquerda:** avatar, nome e telefone ("Telefone não informado"). Em "INFORMAÇÕES": data por extenso com o intervalo de horário, profissional e sala.
- **Coluna direita:** "PROCEDIMENTOS". Sem procedimentos, mostra "Nenhum procedimento vinculado — Clique em Editar para adicionar".
- **Rodapé:** "Criado em dd/mm/aaaa hh:mm" e botão "Editar".
- **Menu ⋮:** Editar agendamento, Gerar atestado, Gerar prescrição, Auditoria agendamento e, em vermelho, Excluir agendamento.

## Adicionar agendamento (clique em horário vazio)

- **Cabeçalho:** "Adicionar agendamento" e botão de **tipo** com menu: Consulta, Avaliação, Compromisso pessoal, Outro, Reconsulta e Retorno.
- **Cliente:**
  - busca "Digite o nome, CPF ou telefone", com botão para cadastrar novo paciente;
  - Celular e Telefone Residencial com DDI (+55);
  - aviso "Cliente não cadastrado." quando a busca não encontra ninguém.
- **Data e Horário:** Data, Início, Término (padrão de 1 hora a partir do horário clicado) e Situação do agendamento (padrão "Confirmar").
  - O botão "Horários" abre o seletor "Escolha o dia e a hora": uma agenda menor, diária ou semanal, por sala.
- **Profissional e Sala:** dois seletores.
- **Observação:** texto livre.
- **Procedimentos:** só com paciente cadastrado ("Clique aqui para adicionar procedimento").
- **Convênio:** seletor.
- **Opções Extras:**
  - "Repetir agendamento" (a repetição já descrita em TESTES-PACIENTE);
  - "Mensagem de confirmação" (WhatsApp).
- **Rodapé:** Fechar e Salvar.

## Pesquisa de agendamento (lupa)

- **Filtros:** Datas (intervalo, padrão de hoje até 31/12/2099), Nome do cliente, Profissional, Observação e a chave "Ver excluídos".
- **Tabela:** Data, Hora, Cliente, Profissional, Observação, Sala, Situação (selo colorido) e Tipo (selo). Cada linha pode ser expandida (▶). A paginação mostra 10 por página.

## Possíveis retornos

- **Filtros:** período, busca por paciente ou observação, profissional.
- **Botões:** Novo, PDF, Imprimir.
- **Tabela:** Data, Cliente (com situação "Em dia"/"Em atraso"), Telefone, Profissional, Observações e menu de ações: Agendar, Enviar WhatsApp, Ver auditoria, Anotações, Editar, Excluir.
- **Totais:** Total de retornos, Retornos em atraso e Retornos em dia.

## Configurações ligadas à agenda

- **Situações de agendamento:** Nome, Cor (hexadecimal) e Ativo.
  - Padrões do sistema: Atendido #3a63a1, Cliente chegou #50b1b7, Confirmado #4aa15e, Confirmar #c86088, Desmarcou #8f8f24, Em atendimento #d8a271, Faltou #808284.
  - A clínica cria as próprias. Exemplos genéricos vistos: Almoço, Folga/Feriado, Lembrete, Reunião, Compromisso / Não agendar, Desistiu do tratamento, Cancelado pela clínica — aguardando novo agendamento.
- **Tipos de agendamento:** só Nome. Padrões: Avaliação, Consulta, Reconsulta, Retorno. O menu do formulário também oferece "Compromisso pessoal" e "Outro".
- **Feriados:** Nome, Data e Status. Os feriados nacionais já vêm cadastrados.
- **Salas:** Nome e Status.
- **Chamada de paciente:** salas de chamada para TV, com os botões Abrir TV, Configurações, Validar TV e Nova sala.

## Ainda não observado

- Arrastar e soltar ou redimensionar cartões na grade: não testado, porque grava.
- O que "Encaixe › Adicionar" pede.
- A tela de impressão.
- O conteúdo da auditoria do agendamento.
