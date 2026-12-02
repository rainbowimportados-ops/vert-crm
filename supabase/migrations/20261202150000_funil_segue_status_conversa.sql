-- O kanban de Leads acompanha o status da conversa no chat.
--   em_atendimento -> lead "Em contato" (em_atendimento)
--   aguardando     -> lead "Negociação" (aguardando)
-- Só anda para a frente: nunca volta etapa e não mexe em lead Ganho ou Perdido.
-- "Finalizado" não diz se fechou ou não: a tela pergunta Ganho/Perdido e grava
-- a etapa direto no lead.

create or replace function public.crm_funil_segue_conversa()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  ordem constant text[] := array['novo', 'em_atendimento', 'aguardando'];
  alvo text;
  lead public.crm_leads;
begin
  alvo := case new.status when 'em_atendimento' then 'em_atendimento' when 'aguardando' then 'aguardando' end;
  if alvo is null or new.contact_id is null then return new; end if;

  -- o lead aberto mais recente do contato
  select * into lead from public.crm_leads
  where organization_id = new.organization_id and contact_id = new.contact_id
    and coalesce(status, 'novo') not in ('finalizado', 'perdido')
  order by created_at desc
  limit 1;
  if lead.id is null then return new; end if;

  if coalesce(array_position(ordem, coalesce(lead.status, 'novo')), 1) < array_position(ordem, alvo) then
    update public.crm_leads set status = alvo where id = lead.id;
  end if;
  return new;
exception when others then
  raise warning 'crm_funil_segue_conversa: %', sqlerrm;
  return new;
end;
$$;
revoke all on function public.crm_funil_segue_conversa() from public, anon, authenticated;

drop trigger if exists trg_conversations_funil on public.conversations;
create trigger trg_conversations_funil
  after update of status on public.conversations
  for each row
  when (new.status is distinct from old.status)
  execute function public.crm_funil_segue_conversa();
