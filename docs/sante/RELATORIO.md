# Engenharia reversa Santé Odonto — levantamento e validação

Atualizado em 01/11/2026. Alvo: https://app.sistemaodontologicoonline.com.br/. Objetivo: especificar um sistema próprio semelhante. Este documento distingue observação de interface, análise estática e efeito de escrita confirmado. O protótipo VERT local ainda não tem paridade com o original.

## Cobertura comprovada

- 68 caminhos de páginas/formulários percorridos na conta, incluindo redirecionamentos. São caminhos observados, não 68 funcionalidades completas ou percentual de cobertura.
- 10 abas da ficha: Ficha, Anamnese, Orçamentos, Prontuário, Tratamentos, Débitos, Consultas, Arquivos, Documentos e Dr.Cash.
- Matriz de 70 permissões observada no cadastro de regras. Aplicação das regras no servidor e segregação entre perfis ainda não testadas.
- 101 arquivos JavaScript adquiridos do CDN oficial a partir de referências observadas na aplicação. Todos aceitos pelo parser sintático independente. Manifesto inclui origem, bytes e SHA-256.
- 1.074 ocorrências candidatas de contratos de requisição e 721 caminhos candidatos distintos. As 43.089 funções sintáticas incluem bibliotecas empacotadas: não representam funções do produto nem contratos confirmados.

## Escritas autorizadas e verificadas

O usuário designou o paciente Breno Lara de Pádua para teste na conta atual. Nenhum outro paciente foi usado em escrita.

| Teste | Resultado | Estado final |
|---|---|---|
| Alterar apelido para marcador temporário | Mensagem de sucesso; valor mantido após recarga | Valor original restaurado e confirmado após nova recarga |
| Novo orçamento sem procedimentos | Criou imediatamente um orçamento vazio | Orçamento de teste posteriormente inativado |
| Renomear orçamento vazio | Título TESTE REA - VAZIO - REMOVER persistiu após recarga | Marcador mantido no registro inativo para identificação |
| Inativar orçamento de teste | Confirmação da interface dizia “Sim, inativar!”; registro deixou a listagem ativa após recarga | Inativo; histórico/auditoria podem permanecer |

O rótulo Excluir orçamento abre uma confirmação de inativação. Não se conclui daí que qualquer outra exclusão seja recuperável. Não houve aprovação de procedimentos, inclusão de valores, recebimento, estorno, emissão fiscal, assinatura ou envio de mensagens nesse teste.

## O que foi observado por módulo

### Clínica e paciente

Ficha contempla identidade, apelido, código/pasta, filiação, responsável, contatos/endereço, convênio, profissão, profissional, tags e observações. Anamnese tem modelos configuráveis com perguntas e obrigatoriedade. Prontuário expõe controles de profissional, observação, registros inativos e exames com linhas/colunas. Arquivos tem pastas, ordenação, seleção e upload múltiplo. Documentos reúne atestados, prescrições, exames, encaminhamentos, relatórios, recibos, contratos, notas e iDoc.

No código aparecem planos/tratamentos, evolução, consumo de produtos, atribuição profissional, auditoria, arquivos/áudio/transcrição e integrações de prescrição. Esses contratos não comprovam disponibilidade na licença nem funcionamento do servidor. Rodada ampliada: o odontograma original foi observado em execução com seleção múltipla, alternância permanentes/decíduos e marcação de face. A face V do 51 ativou o dente no seletor. A persistência de procedimentos associados a faces continua não validada; o protótipo ainda exige comparação detalhada.

### Agenda

No paciente de teste, o formulário Adicionar agendamento foi aberto e descartado sem salvar. Campos observados: profissional, sala, tipo/situação, contatos, convênio, data, início/fim, repetição e observação. Há opção explícita de confirmação automática por WhatsApp. O término da repetição oferece data final ou número de ocorrências. A existência de outros disparos automáticos fora desse formulário permanece desconhecida.

Visualização por sala/profissional, horários e tipos/situações, encaixes, retorno e impressão. Código contém verificação de repetição, recorrência, alertas e teleconsulta. Regras exatas de conflito, fusos, recorrência e efeitos em notificações não foram validadas por escrita.

### Orçamentos e tratamentos

Estados Aguardando, Aprovado e Não aprovado. Condições incluem valor antecipado/posterior, entrada, parcelas e observação. Código relaciona aprovação à geração de receita, procedimentos a evolução/estoque e impressão a opções de valores, identificação, validade e assinatura. Apenas criação, renomeação e inativação do orçamento vazio foram verificadas no servidor.

### Financeiro

Contas a pagar redirecionam para /paid_accounts/open, com interface moderna. Há cartões, convênios/glosas, cheques, contas caixa, categorias, formas de pagamento, conciliação e relatórios. Código contém importação de boleto, parcelas, pagamentos em lote, anexos, histórico, anotações, recorrência e integrações de cobrança. Nenhum pagamento real foi executado. Fórmulas de taxa, juros, multa, comissões, saldo e estorno continuam sem validação transacional.

### CRM

Quadros e guias configuráveis, ordenação/renomeação/inativação e oportunidades com estado Em andamento, Ganho ou Perdido. Estado da oportunidade é distinto da guia do quadro. Filtros por cliente/telefone/procedimento, profissional, status, período, idade, gênero, campanha e tags. Código também contém troca de quadro, vinculação a consulta e limites freemium. Não foram criadas oportunidades nem disparadas mensagens.

### Configurações, fiscal e integrações

Cadastros de clínica, profissionais, regras, salas, feriados, tipos e situações de agenda, fornecedores/produtos, questionários, modelos de documentos, convênios e parâmetros financeiros observados. Profissionais incluem acesso, horários e comissões. Configuração da clínica reúne impressão, agenda e restrições clínicas. Fiscal tem parâmetros NFS-e e certificado; validação de certificado, emissão e assinatura não executadas.

As três rotas de campanhas (/campaigns/panel, /campaigns, /campaigns/block_list) redirecionaram para /campaigns/buy_module. O conteúdo operacional desse módulo está bloqueado pela licença da conta. Não houve compra nem tentativa de contornar a licença.

## Evidência REA e limites

Primeira fase: 41 arquivos, 0 falhas de parse, 0 ignorados; análise semântica parcial por limites de grafo/aliases. Evidence principal: ev_b1b08aac569b4f1c0aa39fc77d17f8d63974dfb2a93e28e68fccbf1d8b1fab1f. Resumo: ev_f33f277401645b2d0904acd176d9e1e55823e4cba66bea6069ce0b2934dc4860.

Expansão de 39 arquivos: atingiu deadline por fonte; observação parcial ev_b6336b163bfeca40357683f48967b0a03dc96ad7c362b4360a8314f02dd0f5ec. Retomada apenas de fontes pendentes, com limites semânticos reduzidos e deadline ampliado, também atingiu deadline: ev_00f8eb0cb665488e62814acbdb2b63b62038f42f1fe2448e6d4735fbbe230140. Resumos e erros estão em evidencias-rea.json. Os 101 arquivos do inventário sintático não equivalem a 101 arquivos semanticamente completos no REA.

O parser independente recupera estrutura e referências sem executar o código; métodos UNSPECIFIED continuam desconhecidos. POST pode transportar leitura. Eventos de rede disponíveis foram limitados/truncados, portanto não constituem HAR completo. Não foram obtidos código do servidor, esquema original do banco ou contratos formais do fornecedor.

## Rodada ampliada autorizada — sem emissão fiscal

O usuário autorizou testar comandos no paciente designado e excluiu expressamente emitir nota fiscal. O diário TESTES-PACIENTE.md e a matriz TESTES-PACIENTE.csv detalham 32 cenários, incluindo etapas confirmadas, validações, testes não executados e pendências de limpeza. Esse total não significa 32 fluxos completos nem cobertura total.

Anamnese técnica criada/reaberta/editada e removida com confirmação específica; prontuário vazio criado e inativado; validação de profissional obrigatório confirmada; segundo orçamento técnico inativado sem procedimentos; odontograma testado apenas em memória. Consulta técnica desmarcada criada em 01/01/2000 e editada para 12:00–12:10, com WhatsApp automático desmarcado. A exclusão específica dessa consulta aguarda confirmação.

## Arquivos

- CONTRATOS.csv: ocorrências candidatas, origem, posição e hash.
- inventario-estatico.json: funções, eventos, contratos e limites do extrator.
- manifesto-fontes.json: identidade dos 101 scripts.
- evidencias-rea.json: resumos retidos e limitações de processamento.
- COBERTURA.csv: caminhos observados, redirecionamentos e estado de observação.
- LACUNAS-PARA-PARIDADE.md: trabalho restante para especificação e implementação.

Não há base para declarar engenharia reversa de 100% do sistema ou clonagem completa. A conta atual permite prosseguir nos testes reversíveis do paciente designado; módulos licenciados, perfis alternativos e operações com efeitos externos permanecem lacunas explícitas.

Atualização de continuação: consultar TESTES-PACIENTE.md para recuperação de prontuário, persistência de procedimento zero/condições e pasta vazia. Os resultados anteriores permanecem históricos; a matriz distingue as novas confirmações.

## Limpeza autorizada concluída — 01/11/2026

O usuário confirmou especificamente a exclusão da pasta vazia TESTE REA - PASTA VAZIA RENOMEADA e do agendamento técnico de 01/01/2000, 12:00–12:10. Ambos foram removidos pela interface. A pasta exigiu uma segunda confirmação com a palavra excluir. O sistema exibiu sucesso nas duas operações. A ausência foi confirmada após recarga; no caso da consulta, a lista já havia carregado os controles dos demais agendamentos. As menções anteriores a autorização pendente descrevem o histórico e estão resolvidas por esta atualização.

Os orçamentos técnicos e o prontuário vazio permanecem inativos, conforme registrado. Nenhuma nota fiscal foi emitida. A limpeza não equivale a validação de pagamentos, assinaturas, envios externos ou módulos bloqueados.

## Rodada 3 — inspeção sem gravação (01/11/2026)

Formulários de evolução, débito, atestado e recorrência de agenda foram inspecionados no paciente designado, sem salvar. Contratos de formulário observados: `POST /incomes` (parcelas aninhadas, parcelar/repetir) e `POST /appointments` (recorrência semanal, mensal, anual ou personalizada, com prévia editável por ocorrência). Detalhes em TESTES-PACIENTE.md, seção Rodada 3.
