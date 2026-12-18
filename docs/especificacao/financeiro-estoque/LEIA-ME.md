# Controle financeiro e de estoque interno — especificação

Origem: repositório `sistema-odonto` (docs de arquitetura, planejamento e roadmap). Lá só existia a especificação; nenhuma tabela ou tela foi construída.

Decisão do dono (17/12/2026): manter um controle financeiro e de estoque **interno**, próprio da Vert, dentro do CRM. O Santé continua mandando na agenda e no prontuário.

Ao implementar, simplificar a especificação:
- sem multiempresa/multiunidade (uma organização só);
- sem etiquetas e bipagem 48×30;
- consumo por atendimento vem do Santé (espelho), não de agenda própria.

`diagnostico-vertcontrol.md` lista os defeitos do financeiro/estoque antigo do VertControl (paciente ligado por nome, baixa dupla de estoque, sem contas a receber/caixa/estorno) — não repetir.
