# Instituto Vert — repositório único

Tudo o que a Vert opera hoje mora aqui, sobre um banco só (Supabase `xiskevunqbvmoclygppc`).

| Pasta | O que é | Publicado em |
|---|---|---|
| `src/` (raiz) | CRM de vendas: WhatsApp (Zernio + Evolution), funil, ativação de pacientes, campanhas, IA | projeto Vercel `vert-crm` |
| `site/` | Landing, cartão digital (`/cartao`) e painel `/admin` (leads, origens, Google Ads) | projeto Vercel `instituto-vert` (Root Directory = `site`) — institutovert.app |
| `supabase/` | Migrações e edge functions do CRM **e** do site. Única fonte do banco | Supabase |
| `conhecimento/` | O "cérebro" da clínica (antigo repo vert-cerebro): serviços, preços, regras, tom de voz, decisões. Fonte das IAs | gerado por `python3 conhecimento/ferramentas/gerar_contexto.py` |
| `docs/sante/` | Mapeamento do Santé (rotas, agenda) para o conector `crm-clinica` | — |
| `docs/especificacao/financeiro-estoque/` | Especificação do controle financeiro e de estoque interno (vinda do sistema-odonto). Ainda não implementado | — |

Repositórios antigos absorvidos aqui (só leitura, para arquivar): Landing-page-anita-vert, vert-cerebro, vertcontrol, vert-clinica, vert_clinic_system, sistema-odonto.

## CRM

CRM de WhatsApp do Instituto Vert: conversas, contatos, leads, etiquetas, respostas rápidas, campanhas e relatórios.

## Banco

O CRM usa o Supabase do Instituto Vert (`xiskevunqbvmoclygppc`). Desde 30/10/2026 esse banco é só do CRM e do site institutovert.app: as tabelas da clínica (VertControl) foram exportadas para backup e removidas.

| Migração | Para quê |
|---|---|
| `20261030120000_schema_do_crm.sql` | Recria o banco do CRM do zero num projeto novo. Não rodar no banco atual. |
| `20261030150000_remove_tabelas_da_clinica.sql` | Tira as tabelas da clínica do banco atual. Só depois do backup conferido. |
| `20261124120000_leads_do_site_no_whatsapp.sql` | Leads da landing page e do cartão digital entram no WhatsApp padrão com conversa aberta. Corrige os que já entraram. |
| `20261124230000_ativacao_resumos.sql` | Resumo, próximo passo e etiquetas dos cartões de "Ativar pacientes" (`crm_ativacao_resumos`). |

## Vendas

- **Conversas** separadas por vendedor (Todas, Minhas, Sem responsável, Não lidas), por etapa do funil, por origem do lead (landing page, cartão digital, cadastro manual, WhatsApp direto) e por número de WhatsApp (seletor no menu).
- **Funil** (tela Leads): Novo → Em contato → Negociação → Ganho / Perdido. As etapas usam os valores de `crm_leads.status` (`novo`, `em_atendimento`, `aguardando`, `finalizado`, `perdido`); nomes em `src/crm/sdk/funil.ts`.
- Na conversa, o seletor "Funil" muda a etapa ou transforma o contato em lead.

## Ativar pacientes

Menu com as conversas que pedem retorno, em quatro gavetas (Responder hoje, Sem resposta 4+ dias, Follow-up, Manutenção), montadas por `crm_ativacao_lista` a partir de quem falou por último. Na ficha, o Claude (`claude-opus-5-5`, edge function `crm-ativacao`) sugere caminhos e escreve a mensagem seguindo roteiros editáveis; o envio passa pelo `crm-send-message` só depois de confirmado. Nas conexões da Zernio a ficha mostra a janela de 24 h do WhatsApp oficial.

Cada cartão mostra um resumo de 1 ou 2 frases, o próximo passo e etiquetas. O resumo é escrito pelo Claude e guardado em `crm_ativacao_resumos`; só é refeito quando chega mensagem nova. A gaveta "Responder hoje" se resume sozinha ao abrir a tela; as outras têm o botão "Resumir com Claude" (12 cartões por vez). Parte das etiquetas vem do próprio CRM, sem custo: lead/cliente (pelo funil), "ouvir áudio" (áudio do paciente sem resposta) e risco de perda ou de reclamação (pelo texto do paciente). Precisa do segredo `ANTHROPIC_API_KEY` nas edge functions. Orçamentos do Santé ainda não entram.

Detalhes, edge functions e segredos em `supabase/MIGRACAO.md`.

## Rodar

```sh
cp .env.example .env   # preencher com o projeto Supabase do CRM
npm install
npm run dev            # http://localhost:8080
npm run build          # gera dist/ (Vercel)
npm test
```

## Variáveis

| Variável | O que é |
|---|---|
| `VITE_SUPABASE_URL` | URL do projeto Supabase do CRM |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Chave publicável do mesmo projeto |

Na Vercel, as duas vão em Settings → Environment Variables.

## Rotas

| Rota | Tela |
|---|---|
| `/login` | Entrar (e-mail/senha ou Google) |
| `/reset-password` | Nova senha |
| `/` | CRM em tela cheia — exige login, clínica ativa e acesso ao módulo `crm` |

Qualquer outra rota volta para `/`.

## Pacientes e agenda

O CRM não guarda pacientes nem agendamentos. Toda a ligação com esses dados fica em `src/crm/services/clinic.ts` e só é usada quando a integração está ligada no manifesto da instalação (`crm_installations.manifest.integrations`: `patients`, `agenda`, `procedures`, `budgets`). Desligadas, o CRM funciona normalmente e esconde "Agendar", "Valores" e os dados da ficha.

Quando o banco de pacientes e agendamentos for conectado, é ali que a integração entra.

## Origem

Extraído do VertControl em 30/10/2026 (`src/crm`, login e permissões). O VertControl não depende deste repositório.
