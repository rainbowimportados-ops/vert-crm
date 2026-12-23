-- Estado do ChatGPT e do Claude para a aba Integrações do /admin do site.
-- Só leitura e só números agregados de crm_gastos: nenhuma chave, texto de
-- conversa ou dado de paciente sai daqui. As chaves continuam nos segredos
-- das funções; esta consulta mostra apenas se as chamadas estão acontecendo.
--
-- Olha só a organização do Instituto, a mesma que o site usa ao gravar um
-- contato (site_capturar_lead): ser admin do site não dá acesso a outra.
-- O provedor vem do modelo gravado na resposta. crm-ai-assist cai no Gemini
-- quando não há chave da OpenAI, então a função sozinha não prova ChatGPT;
-- tentativa sem modelo só conta para o ChatGPT quando é do agente automático,
-- que só fala com a OpenAI.
create or replace function public.site_integracoes_ia() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  v_org constant uuid := '00000000-0000-0000-0000-000000000001';
  resultado jsonb;
begin
  if not site_private.admin() then raise exception 'Acesso negado'; end if;
  with chamadas as (
    select case
             when g.modelo ilike 'claude%' or g.servico = 'claude' then 'claude'
             when g.modelo ilike 'gpt%' or (g.modelo is null and g.funcao like 'crm-ai-agent%') then 'chatgpt'
           end as provedor,
           g.status, g.modelo, g.custo_usd, g.criado_em
    from public.crm_gastos g
    where g.organization_id = v_org and g.criado_em >= now() - interval '90 days'
  ), por_provedor as (
    select c.provedor,
           count(*) filter (where c.status = 'confirmado' and c.criado_em >= now() - interval '30 days') as chamadas_30d,
           count(*) filter (where c.status <> 'confirmado' and c.criado_em >= now() - interval '30 days') as sem_resposta_30d,
           max(c.criado_em) filter (where c.status = 'confirmado') as ultima_resposta,
           max(c.criado_em) as ultima_tentativa,
           coalesce(sum(c.custo_usd) filter (where c.status = 'confirmado' and c.criado_em >= date_trunc('month', now())), 0) as mes_usd,
           (array_agg(c.modelo order by c.criado_em desc) filter (where c.modelo is not null))[1] as modelo
    from chamadas c where c.provedor is not null group by c.provedor
  )
  select jsonb_build_object(
    'provedores', coalesce((select jsonb_object_agg(p.provedor, to_jsonb(p) - 'provedor') from por_provedor p), '{}'::jsonb),
    'agente', (select jsonb_build_object('ligado', s.enabled, 'responde_sozinho', s.auto_reply,
                 'classifica', s.auto_classify, 'le_comprovante', s.auto_ocr, 'modelo', s.model)
               from public.ai_agent_settings s where s.organization_id = v_org)
  ) into resultado;
  return resultado;
end $$;
revoke all on function public.site_integracoes_ia() from public, anon;
grant execute on function public.site_integracoes_ia() to authenticated;
