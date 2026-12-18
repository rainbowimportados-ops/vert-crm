# Modelo de dados

## Regras para toda tabela de negócio

1. `organization_id uuid not null` + `unit_id` quando o dado é físico/operacional (agenda, caixa, estoque, sala).
2. RLS habilitada com **uma política RESTRICTIVE de isolamento** + políticas PERMISSIVE por papel. Nunca isolamento como PERMISSIVE.
3. FKs compostas `(id, organization_id)` entre tabelas de negócio, para o banco garantir que referências não cruzam clínicas.
4. `created_at`, `created_by` preenchidos **pelo banco** (default/gatilho), nunca pelo cliente.
5. Histórico clínico, financeiro, de agenda e de estoque **não tem DELETE**: cancelamento, estorno ou adendo.
6. Gatilho genérico de auditoria nas tabelas sensíveis: `select private.enable_audit('public.tabela')` na própria migration (F0-08).
7. Escrita que toca mais de uma tabela = função de banco (RPC) transacional.

## Entidades por domínio

### Plataforma
| Tabela | Notas |
|---|---|
| `organizations` | tenant; razão social, CNPJ (numérico ou alfanumérico, com dígito verificador), telefone, `configured_at` (onboarding concluído, F0-12); status da assinatura |
| `units` | filial; fuso horário, endereço, `opening_hours` (funcionamento semanal `{"seg": [["08:00","12:00"],["13:00","18:00"]]}`, validado no banco) |
| `rooms`, `resources` | sala e recurso físico por unidade |
| `memberships` | usuário × organização × unidade × papel (substitui `profiles.organization_id` como fonte de verdade) |
| `role_permissions` | **por organização**, papel × ação; catálogo em `private.permission_catalog` (ver `07-permissoes.md`) |
| `invitations` | convite por e-mail com papel e unidades; guarda só o hash do token; aceite cria os vínculos (F0-07) |
| `audit_events` | append-only, com `organization_id`, unidade, ator, ação, entidade, antes/depois, campos alterados, motivo (F0-08) |

#### Contexto de acesso (F0-04, migration `20261024134911_nucleo_multiempresa.sql`)

- `memberships.unit_id` nulo = vínculo com **todas** as unidades; preenchido = só aquela unidade. `status` `active|revoked` (revogar preserva o histórico; não há `DELETE`).
- `organizations`, `units`, `rooms`, `resources`: sem `DELETE` para `authenticated`; desativar com `active = false`. Nenhuma tabela concede nada a `anon`.
- FKs compostas `(unit_id, organization_id)` e `(room_id, unit_id, organization_id)`: sala, recurso e vínculo nunca apontam para unidade de outra organização, e o recurso só usa sala da própria unidade.
- `units.timezone` validado no banco (IANA, padrão `America/Sao_Paulo`).

| Função | Papel |
|---|---|
| `app.current_org()` | Organização ativa: a escolhida em `private.active_organizations` (se o vínculo segue ativo) ou a única com vínculo ativo; nula caso contrário. |
| `app.current_units()` | Unidades da organização ativa liberadas pelos vínculos. Base das políticas de leitura de `rooms` e `resources`. |
| `app.can_access_unit(unit)` | Vínculo com a unidade, consultando só `memberships`. Usada na leitura de `units`, para que `INSERT … RETURNING` da própria linha passe. |
| `app.has_org_role(roles)` / `app.has_unit_role(unit, roles)` | Papel com alcance na organização inteira / na unidade. |
| `create_organization(nome, unidade, fuso)` | Cria organização + primeira unidade + vínculo de admin de quem chama, e ativa a organização. |
| `finish_onboarding()` | Só admin: marca a organização ativa como configurada (`configured_at`, não muda se repetir). `my_access().organizacao.configurada` diz à interface se o admin ainda cai em `/configurar`. Dados da empresa (`legal_name`, `tax_id`, `phone`) e horário da unidade são gravados direto nas tabelas, pelas políticas de admin; CHECK valida CNPJ, telefone e horário (teste `080_onboarding`). |
| `set_active_organization(org)` · `my_organizations()` | Troca e lista as organizações do usuário; exige vínculo ativo. |
| `grant_membership(usuário, papel, unidade)` · `revoke_membership(id)` | Únicas portas de escrita em `memberships`: só admin da organização inteira, nunca sobre o próprio vínculo. Níveis entre papéis chegam na F0-06. |

As funções `app.*` ficam no schema `app`, fora da API REST (F0-05): só as políticas e as funções de escrita as usam.

Testes: `supabase/tests/database/010_plataforma_vinculos.test.sql`.

#### Convites e sessão (F0-07, migration `20261026190000_autenticacao_convites.sql`)

- `invitations.unit_ids` vazio = convite para a organização inteira; preenchido = vínculo em cada unidade listada. Expira em 7 dias. Estados: pendente, aceito (`accepted_at`), revogado (`revoked_at`); nada se apaga.
- O token aparece **uma vez**, na resposta de `create_invitation`; a tabela guarda `sha256(token)`, e a coluna `token_hash` não é legível pela API (grant por coluna). Sem `INSERT`/`UPDATE` direto: só pelas funções.

| Função | Papel |
|---|---|
| `create_invitation(e-mail, papel, unidades)` | Emite convite na organização ativa e devolve `(id, token)`. Mesmas regras de `grant_membership` para cada unidade; revoga convite pendente anterior do mesmo e-mail. |
| `revoke_invitation(id)` | Revoga convite pendente, com as mesmas regras. |
| `accept_invitation(token)` | Exige conta com **o mesmo e-mail, já confirmado**; cria os vínculos, marca aceito e ativa a organização. Token usado, revogado ou expirado é recusado. |
| `my_access()` | JSON da sessão na organização ativa: organização, vínculos, unidades, permissões, `mfa_exigido`, `mfa_ok`. A interface monta menu e guardas a partir dele. |

Testes: `supabase/tests/database/040_convites_acesso.test.sql`.

#### Auditoria (F0-08, migration `20261027120000_auditoria.sql`)

- `audit_events` é **append-only**: gatilhos barram `UPDATE`, `DELETE` e `TRUNCATE` até do dono da tabela; `authenticated` só lê (política `audit_events_select`: `auditoria.ver` + MFA do admin). Ninguém grava pelo cliente: só o gatilho.
- `private.enable_audit(tabela, chave, ignorar)` liga o gatilho `private.audit_log_change()` (`AFTER INSERT OR UPDATE OR DELETE`, por linha). Cada evento guarda organização, unidade (`unit_id` da linha), ator (`auth.uid()`; nulo = sistema), ação, entidade (nome da tabela), `entity_id` (chave; composta vira `a:b`), antes/depois em JSON, campos alterados e motivo.
- `UPDATE` que só muda colunas ignoradas não gera evento. Colunas sensíveis entram em `ignorar` e nunca chegam à trilha (ex.: `invitations.token_hash`).
- **Motivo**: a RPC que muda o dado chama `set_config('app.motivo', p_motivo, true)` antes de gravar; o evento leva o texto.
- Auditadas hoje: `organizations`, `units`, `rooms`, `resources`, `memberships`, `role_permissions` (chave `role:action`, ignora `updated_at/by`), `invitations` (ignora `token_hash`). Tabela sensível nova liga na própria migration.
- `audit_trail(entidade, registro, limite)`: consulta da tela, com o e-mail de quem fez; mesmas regras de leitura.

#### Arquivos (F0-09, migration `20261028120000_storage_privado.sql`)

- Todo arquivo mora em `<organization_id>/<uuid>-<nome>`. A política **RESTRICTIVE** `org_isolation` em `storage.objects` confere o prefixo (`app.storage_org(name) = app.current_org()`) em qualquer bucket, para leitura e escrita.
- Bucket só nasce por `private.create_private_bucket(bucket, ação_ver, ação_enviar, limite_bytes, tipos)`, que registra em `private.storage_buckets` e força `public = false`. As políticas `ver_pelo_catalogo` e `enviar_pelo_catalogo` liberam pela ação do catálogo (`app.storage_permite`). Bucket fora do catálogo não abre para ninguém.
- Sem `UPDATE` e sem `DELETE` para `authenticated`: arquivo enviado não muda nem some. Correção é um arquivo novo.
- Leitura só por URL assinada de 60 s (`urlTemporaria` em `features/plataforma/api/arquivos.ts`), que passa pelas mesmas políticas: quem não pode ver recebe erro, não URL.
- Buckets hoje: `anexos-clinicos` (ver e enviar: `prontuario.ver`; 20 MB; JPEG, PNG, WebP e PDF). Desde a F3-04 (`20261121120000_anexos_clinicos.sql`), duas políticas restritivas a mais: o envio só vai para `<org>/pacientes/<paciente>/…` de paciente que existe e que a pessoa atende (`app.pode_enviar_anexo`); a leitura (e a URL assinada) só passa para o anexo registrado em `clinical_attachments` com abertura registrada pela mesma pessoa nos últimos 2 minutos (`app.pode_ler_anexo`), ou para quem enviou, enquanto não registrou.
- Testes: `supabase/tests/database/070_storage_privado.test.sql`.

Testes: `supabase/tests/database/050_auditoria.test.sql`.

#### Padrão de isolamento (F0-05, migration `20261024185843_rls_padrao.sql`)

Toda tabela de negócio nova, na própria migration:

```sql
create table public.exemplo (id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations (id), ...);
select private.enable_org_isolation('public.exemplo');   -- RLS + org_isolation RESTRICTIVE (leitura e escrita) + revoke de anon
-- depois: políticas PERMISSIVE por papel e GRANT só do necessário (nunca DELETE)
```

Catracas no CI (leem o catálogo; valem para tabelas futuras sem editar o teste):

| Teste | Falha quando |
|---|---|
| `001_rls_padrao.test.sql` | tabela em `public` sem `organization_id`, sem RLS, sem a `org_isolation` do gerador; política `USING (true)`/`WITH CHECK (true)`; privilégio para `anon`; `DELETE`/`TRUNCATE` para `authenticated`; `SECURITY DEFINER` sem `search_path`; função de `public` executável por `anon` |
| `020_isolamento_por_papel.test.sql` | algum papel da clínica A lê ou altera linha da clínica B em qualquer tabela; tabela sem massa fictícia da clínica B no teste; admin não enxerga a própria organização |
| `060_massa_ficticia.test.sql` | `supabase/seed.sql` não carrega inteiro; e-mail fora de `exemplo.test`; conta da massa sem a senha documentada; pessoa da massa enxerga unidade ou clínica que não é dela |

### Pacientes

F1-01, migration `20261030120000_pacientes.sql`; testes `090_pacientes.test.sql` (e `020`, que cobre o isolamento das 4 tabelas).

| Tabela | Notas |
|---|---|
| `patients` | nome, nome social, nascimento (não no futuro), sexo, CPF (dígito verificador; **único por organização**, índice parcial quando nulo), e-mail principal, endereço (jsonb), observações administrativas, arquivamento (`archived_at/by`, `archive_reason`), autoria e `updated_at/by` por gatilho |
| `patient_contacts` | celular, telefone ou e-mail extra; `whatsapp` só em celular; um principal ativo por tipo; desativar em vez de apagar |
| `responsible_parties` | responsável legal/financeiro (parentesco, CPF, telefone, `financial`); desativar em vez de apagar |
| `patient_unit_links` | onde o paciente é atendido (chave paciente × unidade); só vincula unidade que quem cadastra alcança |
| `consent_terms` | termo de consentimento versionado por tipo (F1-04) |
| `patient_consents` | aceite ou recusa de uma versão do termo: data, canal, quem assinou (F1-04) |

- Cadastro **da organização**, compartilhado entre as unidades (D-03); o vínculo de unidade filtra a lista da unidade.
- Ler: `paciente.ver`. Gravar: `paciente.cadastrar`. **Sem `DELETE`** (nem privilégio): arquivar com motivo (`archive_patient`) e desarquivar (`unarchive_patient`); o motivo vai para a auditoria. `UPDATE` só nas colunas editáveis (organização, autoria e arquivamento ficam fora).
- `register_patient(p_dados jsonb)` (SECURITY INVOKER): paciente, celular, responsável e vínculo de unidade numa transação; as políticas decidem.
- As 4 tabelas são auditadas (`patients` ignora `updated_at/by`).

#### Busca (F1-02, migration `20261031120000_busca_pacientes.sql`; testes `100_busca_pacientes.test.sql`)

- `patients.search_name`: coluna **gerada** com nome + nome social normalizados por `app.normalizar` (sem acento via `unaccent`, minúsculo, espaços simples). Não se grava.
- Índices trigram (`pg_trgm`, GIN) em `search_name`, `cpf` e `patient_contacts.value` (contatos ativos que não são e-mail): `like '%pedaço%'` usa índice.
- `search_patients(p_termo, p_unidade, p_arquivados, p_limite, p_pagina)` (SECURITY INVOKER, só `authenticated`): todas as palavras do termo, em qualquer ordem, no nome; **ou** ao menos 3 dígitos no CPF ou num telefone ativo. Filtra arquivados e unidade; quem começa com o termo vem primeiro. Página de até 50 itens com `total` de achados. As políticas decidem o que cada papel vê (`paciente.ver`).
- App: lista `/pacientes` com "Carregar mais", `SeletorDePaciente` (até 8 sugestões, para a agenda) e pacientes na busca ⌘K — todos pelo hook `useBuscaDePacientes` (pausa de 250 ms na digitação).

#### Consentimentos LGPD (F1-04, migration `20261101120000_consentimentos.sql`; testes `110_consentimentos.test.sql`)

- `consent_terms`: tipos `tratamento_dados`, `comunicacao`, `uso_imagem`; versão inteira por tipo e organização; título e texto. **Versão publicada não muda**: sem INSERT/UPDATE pelo cliente; `publish_consent_term(tipo, título, texto)` (exige `termo.gerir`, admin e gestor) cria a próxima versão e retira a vigente (`retired_at/by`). Uma vigente por tipo (índice parcial).
- `patient_consents`: paciente, versão do termo, decisão (`aceito`/`recusado`), canal (`presencial`, `assinatura_digital`, `whatsapp`, `email`, `telefone`), data da decisão, responsável que assinou (opcional), quem registrou e quando. Gatilho recusa versão retirada, data no futuro e responsável de outro paciente. INSERT só nas colunas do registro (`paciente.cadastrar`); sem UPDATE pelo cliente e sem DELETE: `revoke_consent(id, motivo)` marca a revogação e o motivo vai para a auditoria.
- Ler: `paciente.ver` (termos também com `termo.gerir`). As duas tabelas são auditadas.
- App: aba Documentos da ficha (situação por termo vigente, registrar, revogar, histórico) e `/configuracoes/termos` (publicar versão; por versão, quem aceitou ou recusou, quando e por qual canal).

#### Importação por planilha (F1-05, migration `20261102120000_importacao_pacientes.sql`; testes `120_importacao_pacientes.test.sql`)

- Sem tabela nova: `import_patients(p_linhas)` (SECURITY INVOKER, exige `paciente.cadastrar`) recebe até 500 linhas `[{linha, dados}]` no formato de `register_patient` e devolve, por linha, `situacao` (`importado`/`recusado`), `motivo`, `aviso` e `paciente_id`.
- Duplicados: CPF já cadastrado na organização → recusa; mesmo telefone e mesmo nome normalizado → recusa; mesmo telefone com outro nome → importa com aviso (família divide o celular). Cada linha roda em subtransação: erro numa linha não derruba o lote.
- App (`/pacientes/importar`): lê CSV (`;`, `,` ou tab; aspas; BOM), sugere o mapeamento pelos nomes das colunas em português, valida (nome, CPF, data dd/mm/aaaa ou aaaa-mm-dd, telefones, e-mail), acha duplicados dentro da planilha, envia em lotes de 200 com progresso e termina num relatório (recusadas com linha e motivo, avisos, CSV para baixar). Limite de 5.000 linhas por arquivo; `.xlsx` pede para salvar como CSV.

### Agenda
| Tabela | Notas |
|---|---|
| `appointments` | `unit_id`, `room_id`, `professional_id`, `patient_id` (por id), `case_id`, `treatment_session_id`, `period tstzrange`, `status` (enum do sistema), `status_label_id` (rótulo da clínica), `checked_in_at`, `started_at`, `finished_at`, `overbook_authorized_by` |
| `appointment_events` | histórico: tipo (criado, remarcado, cancelado, falta, check-in…), de/para, motivo, ator |
| `busy_blocks` | almoço, reunião, férias, manutenção, externo — **sem paciente fictício** |
| `availability_rules` | escala, faixas, exceções (evolução de `agenda_preferences`) |
| `waitlist_entries` | fila com preferência e oferta |
| `holidays` | com `organization_id`/`unit_id` |

**Trava anti-conflito:** `EXCLUDE USING gist (professional_id WITH =, period WITH &&) WHERE (status in ativos and overbook_authorized_by is null)` e equivalente para `room_id`. Ver [ADR 0003](adr/0003-trava-de-conflito-da-agenda-no-banco.md).

#### Implementado (F1-06, migration `20261103120000_agendamentos.sql`; testes `130_agendamentos.test.sql` e `e2e/agenda-concorrencia.spec.ts`)

- `appointments`: unidade, sala (opcional, D-14), profissional (usuário com vínculo `dentista` ativo na unidade), paciente (não arquivado), `case_id` (sem FK até existirem os casos), `starts_at`/`ends_at` e `period tstzrange` **gerado** como `[início, fim)` (horário colado não conflita), título, observações, `status` (`agendado`, `confirmado`, `chegou`, `em_atendimento`, `concluido`, `cancelado`, `falta`), encaixe (`overbook_authorized_by` + motivo), cancelamento e falta com data, autor e motivo.
- Trava (`btree_gist`): `appointments_sem_conflito_profissional` e `appointments_sem_conflito_sala`, ambas `EXCLUDE (organization_id =, … =, period &&)` só para agendamento ativo (não cancelado nem falta) e sem encaixe.
- Leitura: `agenda.ver` na unidade. **Sem INSERT/UPDATE/DELETE pelo cliente**: só as RPCs (SECURITY DEFINER, conferem `agenda.agendar` na unidade; encaixe exige `agenda.encaixe`):
  - `book_appointment(unidade, profissional, paciente, início, minutos, sala?, título?, observações?, motivo_do_encaixe?)` → id;
  - `reschedule_appointment(id, início, minutos, profissional, sala, motivo, motivo_do_encaixe?)` (só agendado/confirmado);
  - `cancel_appointment(id, motivo)` (agendado/confirmado/chegou; libera o horário);
  - `mark_no_show(id, motivo)` (só depois do horário).
- **Erro tipado** no `hint`: `conflito_profissional`, `conflito_sala` (SQLSTATE `23P01`, `detail` = id de quem ocupa o horário), `sem_permissao`, `sem_permissao_encaixe`, `periodo_invalido`, `unidade_invalida`, `paciente_invalido`, `sala_invalida`, `profissional_invalido`, `motivo_obrigatorio`, `estado_invalido`, `nao_encontrado`. No app: `ErroDeAgenda` (`src/features/agenda`).
- Auditada; o motivo de remarcar, cancelar e faltar vai para a trilha. `appointment_events` (histórico próprio) entra na F1-08; bloqueios, escala e feriados, na F1-09.

#### Implementado (F1-07, migration `20261104120000_estados_agendamento.sql`; testes `140_estados_agendamento.test.sql` e `e2e/estados-agenda.spec.ts`)

- Estados fixos e transições: ver [Estados e eventos](03-estados-e-eventos.md#agendamento-estados-do-sistema-f1-07-migration-20261104120000_estados_agendamentosql). `appointments` ganhou `confirmed_at/by`, `arrived_at`, `started_at`, `finished_at` (checados contra o estado). `set_appointment_status(id, estado)` avança (exige `agenda.agendar` na unidade).
- `appointment_status_labels` (organização, estado, nome, cor; chave organização + estado): só aparência, em vez do `status_label_id` desenhado acima. Leitura com `agenda.ver` ou `agenda.configurar`; sem gravação direta: `set_appointment_status_label(estado, nome, cor)` (exige `agenda.configurar`, admin e gestor) recusa com `rotulo_invalido`, `rotulo_repetido` ou `cor_invalida`. Auditada.
- `appointment_statuses()` devolve os estados na ordem com nome e cor vigentes da organização (e os padrões ao lado).

#### Implementado (F1-08, migration `20261105120000_historico_agendamento.sql`; testes `150_historico_agendamento.test.sql` e `e2e/historico-agenda.spec.ts`)

- `appointment_events` (append-only): `kind` (`criado`, `remarcado`, `confirmado`, `chegada`, `inicio`, `fim`, `cancelado`, `falta`), estado de/para, horário, profissional e sala de/para, encaixe, motivo, autor (`actor_id`) e `occurred_at` (`clock_timestamp()`, para a ordem dentro da mesma transação).
- Gravado pelo gatilho `historico` em `appointments` (após INSERT/UPDATE): estado mudou → evento do estado (motivo de cancelar/faltar vem da própria linha); horário, profissional ou sala mudou → `remarcado` com o motivo de `app.motivo`. Mudar só título ou observações não vira evento (fica na auditoria). Agendamentos anteriores ganharam os eventos pelas datas já gravadas.
- **Motivo obrigatório até no banco**: `remarcado`, `cancelado` e `falta` sem motivo (mín. 3 caracteres) são recusados pela tabela, então nem um UPDATE direto muda horário sem dizer por quê. Sem UPDATE/DELETE/TRUNCATE para ninguém, nem para o dono.
- Leitura: `agenda.ver` na unidade. `appointment_history(id)` traz os eventos em ordem com o nome de quem fez (`raw_user_meta_data.nome` ou e-mail).
- `no_show_rate(unidade, de, até)` → `appointments`, `no_shows`, `rate` (%): faltas ÷ consultas do período que já começaram e não foram canceladas; sem consulta, taxa nula.

#### Implementado (F1-09, migration `20261106120000_disponibilidade.sql`; testes `160_disponibilidade.test.sql` e `e2e/disponibilidade.spec.ts`)

- `professional_schedules` (no lugar de `availability_rules`): unidade, profissional, dia da semana (0 = domingo), faixa `starts_time`–`ends_time`, `recurrence` `semanal` ou `quinzenal` (quinzenal conta a partir de `valid_from`, que cai no próprio dia), vigência `valid_from`/`valid_until`. Exceção de um dia = faixa com de = até. Encerrar marca `ended_at/by` e motivo.
- `busy_blocks`: tipo (`almoco`, `reuniao`, `ferias`, `manutencao`, `externo`, `outro`), `starts_at`/`ends_at` (até 90 dias) e `period` gerado, profissional e/ou sala (nenhum dos dois = unidade inteira), motivo. Remover marca `removed_at/by` e motivo.
- `holidays`: data e nome, da organização (`unit_id` nulo) ou de uma unidade; um ativo por dia e alcance.
- Leitura: `agenda.ver` na unidade (feriado da organização: em qualquer unidade). Sem gravação direta; RPCs: `add_professional_schedule`, `end_professional_schedule`, `add_holiday`, `remove_holiday` (exigem `agenda.configurar`, admin e gestor; feriado da organização inteira só com vínculo sem unidade) e `add_busy_block`, `remove_busy_block` (exigem `agenda.agendar`). Auditadas. `agenda_professionals(unidade)` lista os dentistas da unidade com nome.
- F1-10 (`20261107120000_grade_agenda.sql`, teste `170_grade_agenda.test.sql`): `units.agenda_default_mode` (`sala` ou `profissional`, padrão `sala`), alterado por `set_unit_agenda_mode(unidade, modo)` com `agenda.configurar` na unidade; `appointments`, `busy_blocks` e `holidays` na publicação `supabase_realtime`.
- F1-11 (`20261108120000_sugestoes_agenda.sql`, teste `180_sugestoes_agenda.test.sql`): `suggest_free_slots(unidade, profissional, sala, início, minutos, quantas = 3)` devolve `(starts_at, room_id)`: o mesmo horário em outra sala ativa, depois os próximos horários de 15 em 15 min (até 14 dias) na sala pedida. Cada candidato passa pela trava de conflito (sem encaixe) e por `conferir_disponibilidade`. Exige `agenda.agendar` na unidade; não grava nada.
- F1-12 (`20261109120000_remarcar_previa.sql`, teste `190_remarcar_previa.test.sql`): `check_reschedule(agendamento, início, minutos, profissional, sala)` faz as conferências de `reschedule_appointment` (permissão, estado, unidade, sala, profissional, disponibilidade e trava de conflito ignorando o próprio agendamento), com os mesmos `hint`, e não grava. Desfazer = nova remarcação de volta (dois eventos `remarcado`).
- F1-14 (`20261110120000_resumo_mes.sql`, teste `200_resumo_mes.test.sql`): `agenda_month_summary(unidade, primeiro, último)` (até 62 dias, `agenda.ver`) devolve por dia local `appointments`, `booked_minutes` (sem cancelado e falta), `open_minutes` (funcionamento × salas ativas; nulo sem horário, zero em feriado ou dia fechado) e `holiday`.
- F1-15 (`20261111120000_recorrencia.sql`, teste `210_recorrencia.test.sql`): `appointments.series_id` e `series_index` (1 = primeira, contando as puladas). `preview_appointment_series(unidade, profissional, paciente, início, minutos, a_cada_semanas 1–4, sessões 2–52, sala)` devolve por sessão `ok`, `hint` e `message` sem gravar; `book_appointment_series(…, título, pular int[])` grava por `book_appointment` numa transação só (recusa: "Sessão N (DD/MM HH:MI): …", com o `hint` original).
- F1-16 (`20261112120000_lista_de_espera.sql`, teste `220_lista_de_espera.test.sql`): `waitlist_entries` (unidade, paciente, profissional opcional, título, minutos, `weekdays` 0–6, `time_from`/`time_until`, `earliest_date`, observação; `status` `aguardando` → `agendado` com `appointment_id` ou `removido` com motivo; uma entrada aguardando por paciente e unidade; ordem por `created_at` com `clock_timestamp()`). Leitura com `agenda.ver`; gravação só por `add_waitlist_entry`, `remove_waitlist_entry`, `book_from_waitlist` (`agenda.agendar`). `waitlist_candidates(unidade, início, minutos, profissional)` devolve quem cabe (nome só para quem tem `paciente.ver`).
- **Conferência ao gravar**: `private.conferir_disponibilidade`, chamada por `conferir_agendamento` (portanto por `book_appointment` e `reschedule_appointment`), no fuso da unidade. Recusa com `feriado` (qualquer dia local que o atendimento ocupa; terminar à meia-noite não entra no dia seguinte), `fora_do_horario` (faixas de `units.opening_hours`; sem horário informado não restringe), `bloqueio` (`detail` = id do bloqueio) e `fora_da_escala` (só para quem tem escala na unidade). Encaixe não passa por cima de nenhuma delas.

### Jornada
- F2-01 (`20261113120000_casos.sql`, teste `230_casos.test.sql`): `patient_cases` (paciente, unidade opcional, `title` = motivo resumido sem detalhe clínico, `responsible_id` dentista ativo, `status` do sistema, `status_reason`, `next_action` e `next_action_due`, `opened_at`/`closed_at`) e `patient_case_events` (de, para, motivo, quem, quando; só acrescenta, gatilho bloqueia alteração). `appointments.case_id` com chave estrangeira `(case_id, patient_id, organization_id)`: consulta só se liga a caso do mesmo paciente. Leitura `paciente.ver`; `open_patient_case`, `update_patient_case`, `set_patient_case_status` (`paciente.cadastrar`; suspender e cancelar com motivo); `link_appointment_case` (`agenda.agendar`; só caso aberto, travado até ligar); `book_appointment_in_case(caso, ...)` agenda e liga ao caso na mesma transação (caso fechado não deixa consulta solta); `patient_cases_overview(paciente)` (invoker) com a próxima consulta ativa de cada caso e o fuso da unidade dela. `organization_dentists()` (`paciente.ver`): nomes dos dentistas da clínica toda, para o caso cujo responsável atende em outra unidade.
- F2-02 (`20261114120000_tarefas.sql`, teste `240_tarefas.test.sql`): `tasks` (unidade, paciente opcional vindo da origem, `title` sem detalhe clínico, `source_type`/`source_id`, `rule_id` para o motor, `assignee_id` **ou** `assignee_role`, `priority`, `due_at` obrigatório, `status`, `resolution_reason`, `last_notified_at`, `closed_at`; índice único parcial: uma pendente por regra e origem) e `task_events` (de, para, motivo, prazo, quem, quando; só acrescenta). Vê e mexe, sempre com acesso à unidade (vínculo revogado ou trocado tira o acesso): o responsável (a pessoa, ou quem tem o papel na unidade), quem criou e admin/gestor da unidade (`app.tarefa_e_minha`). `create_task` (vínculo com acesso à unidade; com paciente, `paciente.ver`), `set_task_status` (dispensar com justificativa), `postpone_task` (data futura e motivo), `task_assignees(unidade)`.
- F2-03 (`20261115120000_eventos.sql`, teste `250_eventos.test.sql`): `domain_events` (outbox: tipo `dominio.acao`, origem `agendamento`/`caso`, paciente, `payload`, `status` `pendente` → `processado` ou `falhou` com `attempts`, `last_error`, `next_attempt_at`; só o estado anda, gatilho bloqueia o resto), gravado por gatilho em `appointments` (`agendamento.criado`, `.estado_mudou`, `.remarcado`) e `patient_cases` (`caso.aberto`, `.estado_mudou`). `task_rules` (ajuste por clínica ou unidade: `enabled`, `due_hours`, `assignee_role`). `tasks.event_id` (no máximo uma tarefa por evento e regra). Worker `private.processar_eventos` (`for update skip locked`, bloco por evento, até 3 tentativas com espera crescente) agendado pelo `pg_cron` a cada minuto. Regra `contatar_falta`. Painel com `automacao.gerir`: `domain_events_overview()`, `retry_domain_event(evento)`, `process_domain_events_now()`.
- F2-04 (`20261116120000_regras_de_tarefa.sql`, teste `260_regras_de_tarefa.test.sql`): `task_rules.limit_minutes`; catálogo `private.catalogo_de_regras()` (código, nome, descrição, prazo, papel, limite, prioridade); `private.regra_efetiva(org, unidade, código)` (unidade → clínica → padrão, com a origem); regras `confirmar_presenca` e `verificar_espera` por `private.varrer_regras_de_tempo(org)` (mesmo cron). RPCs `task_rules_effective(unidade)`, `set_task_rule`, `reset_task_rule` (`automacao.gerir`).

`patient_cases` (episódio: motivo, responsável clínico, estado) · `tasks` (origem `source_type/source_id`, `rule_id`, responsável usuário ou papel, prioridade, `due_at`, estado, `resolution_reason`, `last_notified_at`) · `task_rules` (gatilho, prazo, responsável, por unidade) · `domain_events` (outbox, já existe) · `notifications` (F2-06: destinatário, tipo, título sem dado clínico, tarefa, evento de origem, `read_at`; só a leitura muda).

**Linha do tempo (F2-07, `20261118120000_linha_do_tempo.sql`):** não é tabela. `patient_timeline(paciente, categorias, cursor, limite)` lê na hora os históricos que já existem (`patients`, `appointment_events`, `patient_case_events`, `task_events`, `patient_consents`), com `security invoker`: cada fonte aplica a RLS de quem pede. Módulo novo com histórico entra na função com a sua categoria.

### Clínico
`anamnesis_templates` + `anamnesis_template_versions` · `anamnesis_responses` (versão do modelo, respostas, validado_por/em — implementadas na F3-01, `20261120120000_anamnese.sql`: perguntas tipadas em jsonb validado pelo banco, `sim_nao`/`texto`/`escolha`, com `obrigatoria` e `alerta`; versão publicada não muda; a anamnese aponta para a versão e não muda, só ganha a validação uma vez; leitura por `app.ve_prontuario`; alertas clínicos por `patient_clinical_alerts`, da mais recente de cada modelo) · `clinical_entries` (append-only, autor obrigatório, `amends_entry_id` para adendo — implementada na F3-02, `20261119120000_evolucao_clinica.sql`: autor e data pelo banco, gatilho recusa UPDATE/DELETE/TRUNCATE até para o dono, leitura por `app.ve_prontuario`) · `odontogram_marks` (implementada na F3-03 como `odontogram_marks`, `20261127120000_odontograma.sql`: dente FDI permanente ou decíduo, faces `O/M/D/V/L` (vazio = dente todo), tipo `achado|planejado|executado`, código e nome do catálogo `odontogram_catalog` — achado só com condição, planejado/executado só com procedimento —, observação, autor; o planejado pode entrar num plano aberto como item proposto (`plan_item_id`) e aparece executado quando o item é realizado; não muda nem some: só se retifica uma vez, com motivo, e a retificada fica no histórico; leitura por `app.ve_prontuario`) · `clinical_attachments` (F3-04: tipo `foto|radiografia|exame|documento`, título, caminho, formato e tamanho lidos do objeto, quem enviou, caso e consulta opcionais; não muda nem some) + `clinical_attachment_accesses` (quem abriu e quando; `open_clinical_attachment` grava e devolve o caminho para a URL de 60 s).

### Tratamentos, exames, laboratório
`treatment_plans` · `treatment_plan_items` (do `quote_line`) — implementados na F3-05 (`20261122120000_planos_de_tratamento.sql`): plano com responsável, caso opcional e estado; itens em ordem com procedimento, dente FDI e observação, digitados até o odontograma (F3-03) e o orçamento (Etapa 4) chegarem; `treatment_plan_events` com cada mudança; leitura por `app.ve_prontuario`, que conta o plano como vínculo; F3-07 (`20261124120000_progresso_do_plano.sql`): `weight` de 1 a 10 por item (padrão 1), progresso clínico = Σ peso dos realizados ÷ Σ peso dos não cancelados, devolvido por `patient_treatment_plans` (`weight_done`, `weight_total`) e mostrado com a fórmula · `treatment_sessions` (ligada ao agendamento) — F3-06 (`20261123120000_sessoes_de_tratamento.sql`): sessão do plano numa consulta do mesmo paciente (chave composta), `agendada → realizada | cancelada`; `treatment_session_items` guarda o estado de antes e o resultado (`realizado`, `iniciado`, `nao_realizado`); só o profissional da consulta confirma, com o atendimento iniciado; realizado gera o evento `tratamento.procedimento_realizado` (financeiro e estoque, Etapas 4 e 5); consulta cancelada ou falta cancela a sessão e devolve os itens · `treatment_dependencies` (F3-05: outro item do mesmo plano, ou exame/laboratório por descrição; F3-08: `exam_order_id` liga a dependência ao pedido de exame, que se resolve sozinha quando o exame é analisado e reabre se for refeito) · `exam_orders` + `exam_events` + `exam_results` — F3-08 (`20261125120000_exames.sql`): pedido com nome, observação, quem pediu, estado e motivo; o laudo e quem revisou ficam no próprio pedido (`report`, `reviewed_by`, `reviewed_at`, no lugar de uma `exam_reviews` à parte, porque a revisão é uma só); `exam_results` liga o arquivo do resultado, que é um anexo clínico privado (F3-04), ao pedido; `exam_events` guarda cada mudança; leitura por `app.ve_prontuario`; nada se apaga · `lab_orders` + `lab_order_events` + `laboratories` — F3-09 (`20261126120000_laboratorio.sql`): laboratório da clínica (nome único, telefone); ordem com a peça, o laboratório, a data prometida (`due_date`, data no fuso da unidade), o item do plano (vira dependência `laboratorio` com `lab_order_id`, que se resolve quando a peça chega e reabre no ajuste) e a consulta de instalação (do mesmo paciente, chave composta); `lab_order_events` guarda cada mudança e cada nova data; quem vê: dentista só dos pacientes que atende, os outros papéis com `laboratorio.gerir`; nada se apaga. Dependência ligada a exame ou ordem cancelados pode ser resolvida à mão.

### Comercial e documentos
`procedures` (mantém as 4 faixas de preço) · `price_lists` · `quotes` + `quote_versions` + `quote_lines` (evolução de `budgets`/`budget_items`) · `discount_approvals` · `payment_conditions` · `document_templates` + `template_versions` · `document_instances` (conteúdo congelado + dados usados + hash) · `signature_requests` + `signature_events`.

### Financeiro
| Tabela | Notas |
|---|---|
| `receivables` | obrigação do paciente (origem: orçamento aprovado, avulso) |
| `installments` | parcelas do recebível |
| `payments` | liquidação total/parcial: forma, bandeira, taxa, valor bruto e líquido, caixa, **imutável** |
| `refunds` | estorno referenciando o pagamento |
| `cash_accounts`, `cash_sessions`, `cash_movements` | caixa por unidade, abertura/fechamento |
| `fee_rules` | taxa por forma/bandeira/prazo |
| `payables` | despesas (evolução de `financial_expenses`, mantém recorrência) |
| `payout_rules`, `payouts` | repasse por profissional/procedimento sobre valor recebido ou realizado |
| `fiscal_documents` | NFS-e (status; provedor a definir) |

### Estoque
`products` · `stock_lots` (lote, validade, custo, fornecedor, NF) · `stock_items` (**código interno único, nunca reciclado**, quantidade nominal, unidade, aberto em) · `locations` (hierarquia unidade → estoque → sala → armário → gaveta) · `stock_movements` (append-only, `numeric`, de/para local, motivo, `appointment_id`/`patient_id` opcionais) · `inventory_counts` (fotografia do esperado) + `inventory_count_lines` · `label_print_jobs`. Ver [ADR 0004](adr/0004-estoque-por-item-fisico-unico.md).

## Invariantes (testadas no CI)

1. Nenhuma linha referencia outra de organização diferente.
2. Agendamento ativo não sobrepõe profissional nem sala sem encaixe autorizado.
3. Registro clínico, pagamento e movimento de estoque não podem ser apagados nem alterados após confirmação.
4. Documento assinado aponta para conteúdo congelado com hash.
5. Parcela, pagamento, taxa e repasse são objetos distintos.
6. Código de etiqueta resolve para exatamente um item.
7. Saldo de estoque nunca negativo sem ajuste autorizado.

## Evolução do schema e importação de dados

- Mudança de schema em produção sempre **por expansão e contração**: cria a estrutura nova, migra os dados com script versionado e testado em homologação, troca a leitura, depois remove o antigo. Nunca renomear/apagar coluna em uso no mesmo PR que cria a nova.
- Clínicas vindas de outros sistemas entram por **importadores** (pacientes, agenda, procedimentos), com relatório de linhas recusadas e detecção de duplicados.
