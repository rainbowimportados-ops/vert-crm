# Resumo executivo

O VERT Gestão **não é um protótipo**: é um SaaS multi-tenant em uso, com agenda com arrastar e soltar, ficha do paciente com 13 abas, orçamento por dente/face com faixas de preço, CRM de WhatsApp completo (Evolution API), financeiro e estoque básicos, PWA e CI com testes.

**Recomendação original:** evoluir o sistema existente. **Decisão tomada (D-01):** o Sistema Odonto é um produto independente, construído do zero; o VERT Control segue como sistema interno e recebe suas próprias correções.

## Os quatro problemas estruturais

1. **Segurança (bloqueante).** No schema versionado, um usuário consegue trocar a própria organização, um admin de clínica consegue virar super admin, seis tabelas têm isolamento permissivo e o storage clínico não separa clínicas. Corrigir antes de qualquer funcionalidade nova. Ver [05-seguranca.md](05-seguranca.md).
2. **Módulos que não conversam.** Aprovar orçamento, finalizar consulta ou receber parcela não gera nada em outro módulo. Não existe **caso** do paciente nem **tarefa** clínica; o motor de alertas não existe.
3. **Três domínios com modelo insuficiente.**
   - Financeiro: sem contas a receber, caixa ou estorno; vínculo com o paciente por **nome**.
   - Estoque: sem lote, item físico único, saldo por local ou inventário; venda baixa o estoque duas vezes.
   - Prontuário: editável e apagável pela recepção, sem autor.
4. **Código concentrado.** `Agenda.tsx` tem 4.404 linhas e 69 `useState`; ~85% das consultas ao banco estão dentro das telas; TypeScript sem `strict`.

## O que já está bom e deve ser mantido

Processo Issue → PR · baseline de schema replayável · CI que confere tabelas consultadas × banco · design system com testes de padrão · CRM com camada de serviço · `budget_items` transacional · faixas de preço · `fdi.ts` · importadores de pacientes e agenda.

## O que isto ensina ao Sistema Odonto

- Isolamento entre clínicas por vínculos e RLS restritiva, provado por teste — não por coluna editável.
- Trava de agenda, prontuário imutável, estorno financeiro e estoque por item físico nascem no banco.
- Telas não falam direto com o banco; regras em funções puras testadas.
- Reimplementar as boas ideias: faixas de preço, itens de orçamento por dente/face, processo Issue → PR, catracas de design no CI.

Roadmap do Sistema Odonto em `docs/roadmap/`.
