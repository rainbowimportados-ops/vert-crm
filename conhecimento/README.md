# 🧠 Vert Cérebro — base de conhecimento da Vert Clínica Odontológica

Fonte única de verdade sobre a clínica. Tudo o que um atendente, um chat, uma extensão
ou uma automação de WhatsApp precisa saber vem **daqui** — e de nenhum outro lugar.

## Como funciona
1. Você edita os arquivos `.md` das pastas abaixo (texto simples, fácil de manter).
2. Roda `python3 ferramentas/gerar_contexto.py`.
3. Ele gera em `dist/`:
   - `cerebro.md`  → tudo em um arquivo, para colar como contexto/prompt de um chat.
   - `cerebro.json` → lista de seções, para a extensão ou a automação buscarem por assunto.
   - `painel.html` → **painel** para achar, ler, baixar e editar tudo, com a linha do tempo
     e as pendências. Abra com dois cliques (ou `open dist/painel.html`). Ele se refaz sozinho
     toda vez que o gerador roda, então o que for adicionado nas pastas já aparece lá.
   - **Painel online (privado)**: https://claude.ai/artifact/3nggikKbL3ofpRASwfvmn1 — abre de qualquer
     computador ou celular com a conta Claude do Breno. Versão gerada com
     `python3 ferramentas/gerar_painel.py --web ARQUIVO` e republicada pelo Claude a cada atualização.
4. Sobe a pasta para a nuvem (GitHub privado, Google Drive ou Supabase Storage) e
   aponte o chat/extensão/automação para `dist/`.

## Uso no CRM
O copiloto comercial do CRM (`supabase/functions/crm-ativacao`) lê este cérebro junto com a
skill VERT Closer. Depois de editar os `.md`, rode `python3 conhecimento/ferramentas/gerar_para_crm.py`
(na raiz do repositório) e publique a função `crm-ativacao` de novo. Ficam de fora `08-registro`,
os prompts de outros bots e as notas de fotos.

## Mapa
| Pasta | O que guarda |
|---|---|
| `00-inicio` | Regras para IA e glossário |
| `01-clinica` | Identidade, endereço, horários, equipe, contatos |
| `02-servicos` | Procedimentos, preços, convênios, formas de pagamento |
| `03-atendimento` | Tom de voz, FAQ, objeções, roteiros de WhatsApp e textos padrão vigentes |
| `04-marketing` | Posicionamento, campanhas, ofertas vigentes |
| `05-financeiro` | Políticas de pagamento, parcelamento, cancelamento |
| `06-processos` | POPs: agendamento, confirmação, pós-consulta, reativação |
| `07-automacoes` | Prompts do bot de WhatsApp e regras de passagem para humano |
| `08-registro` | Decisões e mudanças (o que mudou, quando e por quê) |

## ⚠️ LGPD — o que NÃO entra aqui
Nada de dados de pacientes (nome + telefone, prontuário, exames, fotos clínicas, CPF).
Isso é dado sensível de saúde e fica no sistema da clínica / banco com controle de acesso.
O cérebro guarda **conhecimento da clínica**, não **dados de pessoas**.
