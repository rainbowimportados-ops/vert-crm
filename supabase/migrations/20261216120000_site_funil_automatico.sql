-- Funil automático do painel: os contatos do site e do cartão (digital_card_leads)
-- avançam conforme o atendimento acontece no WhatsApp do CRM.
--
-- Regras (só avançam, nunca voltam; "Concluído" e "Perdido" continuam manuais):
--   Novo -> Em contato: a equipe enviou uma mensagem ao contato depois que ele chegou.
--                       A resposta automática de "fora do horário" não conta.
--   -> Agendado: a equipe enviou o modelo de confirmação
--                "Sua consulta foi agendada ... Data: DD/MM ... Horário: HH:MM".
--                A data e a hora da mensagem viram o horário da avaliação.
--                Um novo envio do modelo (remarcação) atualiza o horário.

-- Busca do contato do site pelo telefone normalizado.
create index if not exists digital_card_leads_phone_norm_idx
  on public.digital_card_leads (public.crm_normalize_phone(phone));

-- Lê o modelo de confirmação e devolve o horário marcado (fuso de São Paulo).
create or replace function public.site_funil_horario_agendado(_texto text, _enviada timestamptz)
returns timestamptz
language plpgsql
immutable
set search_path = public
as $$
declare
  t text := regexp_replace(coalesce(_texto, ''), '\s+', ' ', 'g');
  d text[];
  h text[];
  ano int;
  base date := (_enviada at time zone 'America/Sao_Paulo')::date;
  dia date;
begin
  if t !~* 'consulta foi agendada' then return null; end if;
  d := regexp_match(t, 'Data:\s*\*?\s*(\d{1,2})/(\d{1,2})(?:/(\d{2,4}))?', 'i');
  if d is null then return null; end if;
  h := regexp_match(t, 'Hor[aá]rio:\s*\*?\s*(\d{1,2})\s*[:h]\s*(\d{2})?', 'i');
  if d[3] is not null then
    ano := d[3]::int;
    if ano < 100 then ano := ano + 2000; end if;
  else
    ano := extract(year from base)::int;
  end if;
  begin
    dia := make_date(ano, d[2]::int, d[1]::int);
  exception when others then
    return null;
  end;
  -- "Data: 05/01" enviado em dezembro é janeiro do ano seguinte.
  if d[3] is null and dia < base - 60 then
    dia := make_date(ano + 1, d[2]::int, d[1]::int);
  end if;
  return make_timestamptz(
    extract(year from dia)::int, extract(month from dia)::int, extract(day from dia)::int,
    coalesce(h[1]::int, 0), coalesce(h[2]::int, 0), 0, 'America/Sao_Paulo');
exception when others then
  return null;
end;
$$;

-- Aplica as regras a partir de uma mensagem enviada pela equipe.
create or replace function public.site_funil_aplicar_mensagem(
  _conversa uuid, _texto text, _enviada timestamptz)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  fone text;
  horario timestamptz;
  ld record;
  alterados int := 0;
begin
  if coalesce(_texto, '') ~* 'fora do hor[aá]rio de atendimento' then return 0; end if;

  select ct.phone_normalized into fone
  from public.conversations cv
  join public.crm_contacts ct on ct.id = cv.contact_id
  where cv.id = _conversa;
  if coalesce(fone, '') = '' then return 0; end if;

  horario := public.site_funil_horario_agendado(_texto, _enviada);

  for ld in
    select id, coalesce(pipeline_status, 'novo') etapa, appointment_at
    from public.digital_card_leads
    where public.crm_normalize_phone(phone) = fone
      and created_at <= _enviada + interval '5 minutes'
      and coalesce(pipeline_status, 'novo') in ('novo', 'em_contato', 'agendado')
  loop
    if horario is not null then
      if ld.etapa <> 'agendado' or ld.appointment_at is distinct from horario then
        perform set_config('site.funil_auto', '1', true);
        update public.digital_card_leads
           set pipeline_status = 'agendado', appointment_at = horario, updated_at = now()
         where id = ld.id;
        perform set_config('site.funil_auto', '', true);
        insert into public.site_lead_activity (lead_id, kind, detail)
        values (ld.id, 'auto',
          case when ld.etapa = 'agendado'
            then 'Avaliação remarcada pelo WhatsApp para '
            else 'Movido para Agendado: avaliação confirmada pelo WhatsApp para ' end
          || to_char(horario at time zone 'America/Sao_Paulo', 'DD/MM/YYYY "às" HH24:MI'));
        alterados := alterados + 1;
      end if;
    elsif ld.etapa = 'novo' then
      perform set_config('site.funil_auto', '1', true);
      update public.digital_card_leads
         set pipeline_status = 'em_contato', updated_at = now()
       where id = ld.id;
      perform set_config('site.funil_auto', '', true);
      insert into public.site_lead_activity (lead_id, kind, detail)
      values (ld.id, 'auto', 'Movido para Em contato: a equipe respondeu pelo WhatsApp');
      alterados := alterados + 1;
    end if;
  end loop;
  return alterados;
end;
$$;

revoke all on function public.site_funil_aplicar_mensagem(uuid, text, timestamptz) from public, anon, authenticated;
revoke all on function public.site_funil_horario_agendado(text, timestamptz) from public, anon, authenticated;

-- Gatilho nas mensagens: nunca pode impedir a gravação da mensagem.
create or replace function public.site_funil_mensagem_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.site_funil_aplicar_mensagem(new.conversation_id, new.content, coalesce(new.message_at, new.created_at, now()));
  return new;
exception when others then
  raise warning 'site_funil_mensagem_trigger: %', sqlerrm;
  return new;
end;
$$;

drop trigger if exists trg_messages_site_funil on public.messages;
create trigger trg_messages_site_funil
  after insert on public.messages
  for each row
  when (new.direction = 'out' and coalesce(new.is_ai, false) = false)
  execute function public.site_funil_mensagem_trigger();

-- O histórico registra a mudança automática uma vez só, com o motivo,
-- em vez de "Etapa alterada" + "Avaliação atualizada".
create or replace function public.site_record_lead_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.site_lead_activity (lead_id, kind, detail)
    values (new.id, 'created', coalesce(new.button, 'Novo contato'));
  else
    if coalesce(current_setting('site.funil_auto', true), '') <> '1' then
      if new.pipeline_status is distinct from old.pipeline_status then
        insert into public.site_lead_activity (lead_id, kind, detail)
        values (new.id, 'stage', new.pipeline_status);
      end if;
      if new.appointment_at is distinct from old.appointment_at then
        insert into public.site_lead_activity (lead_id, kind, detail)
        values (new.id, 'appointment', coalesce(new.appointment_at::text, 'cancelado'));
      end if;
    end if;
    if new.internal_notes is distinct from old.internal_notes and new.internal_notes is not null then
      insert into public.site_lead_activity (lead_id, kind, detail)
      values (new.id, 'note', new.internal_notes);
    end if;
  end if;
  return new;
end;
$$;

-- Aplica as regras ao que já aconteceu, mensagem a mensagem, em ordem.
do $$
declare m record;
begin
  for m in
    select g.conversation_id, g.content, coalesce(g.message_at, g.created_at) quando
    from public.messages g
    join public.conversations cv on cv.id = g.conversation_id
    join public.crm_contacts ct on ct.id = cv.contact_id
    where g.direction = 'out' and coalesce(g.is_ai, false) = false
      and exists (select 1 from public.digital_card_leads d
                  where public.crm_normalize_phone(d.phone) = ct.phone_normalized)
    order by coalesce(g.message_at, g.created_at)
  loop
    perform public.site_funil_aplicar_mensagem(m.conversation_id, m.content, m.quando);
  end loop;
end $$;
