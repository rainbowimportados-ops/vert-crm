-- Kanban de Leads anda pela atividade do chat (regra aprovada em 02/12):
--   equipe responde (mensagem enviada, não IA)  -> Em contato   (em_atendimento)
--   resumo/etiqueta "negociando valor"          -> Negociação   (aguardando)
--   resumo/etiqueta "agendada"                  -> Ganho        (finalizado)
--   status da conversa Em atendimento/Aguardando -> como antes
-- Sempre só para a frente; Ganho e Perdido não mudam sozinhos. Vale para o
-- lead aberto mais recente do contato (quem não é lead não entra no kanban).

create or replace function public.crm_lead_avancar(_org uuid, _contact uuid, _alvo text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  ordem constant text[] := array['novo', 'em_atendimento', 'aguardando', 'finalizado'];
  lead public.crm_leads;
begin
  if _contact is null or array_position(ordem, _alvo) is null then return; end if;
  select * into lead from public.crm_leads
  where organization_id = _org and contact_id = _contact
    and coalesce(status, 'novo') not in ('finalizado', 'perdido')
  order by created_at desc
  limit 1;
  if lead.id is null then return; end if;
  if coalesce(array_position(ordem, coalesce(lead.status, 'novo')), 1) < array_position(ordem, _alvo) then
    update public.crm_leads set status = _alvo where id = lead.id;
  end if;
end;
$$;
revoke all on function public.crm_lead_avancar(uuid, uuid, text) from public, anon, authenticated;

-- status da conversa (mesma regra de antes, agora pela função comum)
create or replace function public.crm_funil_segue_conversa()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if new.status in ('em_atendimento', 'aguardando') then
    perform public.crm_lead_avancar(new.organization_id, new.contact_id, new.status);
  end if;
  return new;
exception when others then
  raise warning 'crm_funil_segue_conversa: %', sqlerrm;
  return new;
end;
$$;

-- equipe respondeu
create or replace function public.crm_funil_resposta()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  perform public.crm_lead_avancar(c.organization_id, c.contact_id, 'em_atendimento')
  from public.conversations c where c.id = new.conversation_id;
  return new;
exception when others then
  raise warning 'crm_funil_resposta: %', sqlerrm;
  return new;
end;
$$;
revoke all on function public.crm_funil_resposta() from public, anon, authenticated;

drop trigger if exists trg_messages_funil_resposta on public.messages;
create trigger trg_messages_funil_resposta
  after insert on public.messages
  for each row
  when (new.direction = 'out' and coalesce(new.is_ai, false) = false)
  execute function public.crm_funil_resposta();

-- etiquetas do resumo automático (Ativar pacientes)
create or replace function public.crm_funil_resumo()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  alvo text;
begin
  alvo := case
    when 'agendada' = any(new.etiquetas) then 'finalizado'
    when 'negociando valor' = any(new.etiquetas) then 'aguardando'
  end;
  if alvo is not null then
    perform public.crm_lead_avancar(c.organization_id, c.contact_id, alvo)
    from public.conversations c where c.id = new.conversation_id;
  end if;
  return new;
exception when others then
  raise warning 'crm_funil_resumo: %', sqlerrm;
  return new;
end;
$$;
revoke all on function public.crm_funil_resumo() from public, anon, authenticated;

drop trigger if exists trg_resumos_funil on public.crm_ativacao_resumos;
create trigger trg_resumos_funil
  after insert or update of etiquetas on public.crm_ativacao_resumos
  for each row
  execute function public.crm_funil_resumo();

-- etiqueta manual no contato ("Agendada"/"Agendado" -> Ganho; "Em negociação" -> Negociação)
create or replace function public.crm_funil_etiqueta()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  rotulo text;
  alvo text;
begin
  select lower(label) into rotulo from public.tags where id = new.tag_id;
  alvo := case
    when rotulo like 'agendad%' then 'finalizado'
    when rotulo like 'em negocia%' or rotulo like 'negociando%' then 'aguardando'
  end;
  if alvo is not null then
    perform public.crm_lead_avancar(new.organization_id, new.contact_id, alvo);
  end if;
  return new;
exception when others then
  raise warning 'crm_funil_etiqueta: %', sqlerrm;
  return new;
end;
$$;
revoke all on function public.crm_funil_etiqueta() from public, anon, authenticated;

drop trigger if exists trg_contact_tags_funil on public.contact_tags;
create trigger trg_contact_tags_funil
  after insert on public.contact_tags
  for each row
  execute function public.crm_funil_etiqueta();

-- aplica a regra ao que já aconteceu
do $$
declare
  r record;
begin
  -- resumos com agendada / negociando valor
  for r in
    select c.organization_id, c.contact_id,
      case when bool_or('agendada' = any(s.etiquetas)) then 'finalizado' else 'aguardando' end alvo
    from public.crm_ativacao_resumos s join public.conversations c on c.id = s.conversation_id
    where 'agendada' = any(s.etiquetas) or 'negociando valor' = any(s.etiquetas)
    group by 1, 2
  loop
    perform public.crm_lead_avancar(r.organization_id, r.contact_id, r.alvo);
  end loop;
  -- leads que a equipe já respondeu
  for r in
    select distinct c.organization_id, c.contact_id
    from public.messages m join public.conversations c on c.id = m.conversation_id
    where m.direction = 'out' and coalesce(m.is_ai, false) = false
      and exists (select 1 from public.crm_leads l where l.contact_id = c.contact_id and coalesce(l.status, 'novo') = 'novo')
  loop
    perform public.crm_lead_avancar(r.organization_id, r.contact_id, 'em_atendimento');
  end loop;
end $$;
