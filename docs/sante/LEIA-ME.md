# Santé — referência para o conector

O Santé (app.santeodonto.io) é a fonte da verdade de agenda e prontuário. O CRM só lê (função `supabase/functions/crm-clinica`).

- `AGENDA-OBSERVADA.md` e `RELATORIO.md`: como a agenda do Santé funciona por dentro (rotas `/appointments`, situações, tipos). Base para espelhar a agenda no CRM.
- `CONTRATOS.csv`: rotas candidatas encontradas no código público do Santé. "Candidato" = visto no código, não testado.
- `inventario-telas-sante.md`: inventário das telas.

Origem: repositórios `vert-clinica` (engenharia reversa) e `vertcontrol` (tools/recon). Nenhum dado de paciente.
