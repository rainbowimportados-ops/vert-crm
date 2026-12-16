-- Duas fontes para o mesmo número de WhatsApp (Zernio oficial + Evolution), sem duplicar.
--
-- 1) messages.wa_chave: o código interno da mensagem no WhatsApp. A Evolution entrega
--    esse código direto (key.id, ex.: 3A983D90D779D7E62EF9); a Zernio entrega o wamid
--    oficial, que traz o mesmo código dentro (base64). Conferido em 16/12: 402 das 525
--    mensagens recebidas pelas duas fontes entre 24/11 e 09/12 tinham o mesmo código.
-- 2) Antes de gravar uma mensagem, o banco olha se o código já existe na organização.
--    Se existe, descarta a segunda: a fonte que chegar primeiro grava, e o que roda
--    depois da gravação (funil, avisos, mídia) não roda duas vezes.
-- 3) whatsapp_connections.espelho_de: uma conexão "espelho" (a Evolution do número
--    principal) grava as mensagens na conversa da conexão de destino (a Zernio), para a
--    pessoa não aparecer em duas conversas. O espelho continua com is_active = false,
--    então não aparece como canal nas telas nem é usado para enviar.

alter table public.whatsapp_connections
  add column if not exists espelho_de uuid references public.whatsapp_connections(id) on delete set null;
comment on column public.whatsapp_connections.espelho_de is
  'Conexão espelho: as mensagens recebidas por esta conexão são gravadas na conversa da conexão indicada (mesmo número por outra fonte).';

alter table public.messages add column if not exists wa_chave text;
comment on column public.messages.wa_chave is
  'Código interno da mensagem no WhatsApp (igual na Evolution e dentro do wamid da Zernio). Usado para não gravar duas vezes.';

create or replace function public.crm_wa_chave(_id text)
returns text
language plpgsql immutable
set search_path to ''
as $$
declare
  _b64 text;
begin
  if _id is null or _id = '' then return null; end if;
  if _id like 'wamid.%' then
    _b64 := translate(substr(_id, 7), '-_', '+/');
    _b64 := rpad(_b64, ((length(_b64) + 3) / 4) * 4, '=');
    return substring(encode(decode(_b64, 'base64'), 'escape') from '([0-9A-Za-z]{12,64})\\000$');
  end if;
  if _id ~ '^[0-9A-Za-z]{12,64}$' then return _id; end if;
  return null;
exception when others then
  return null;
end;
$$;

create index if not exists messages_wa_chave_idx
  on public.messages (organization_id, wa_chave) where wa_chave is not null;

create or replace function public.crm_messages_wa_chave_insert()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  new.wa_chave := coalesce(new.wa_chave, public.crm_wa_chave(new.provider_message_id));
  if new.wa_chave is null then return new; end if;

  -- As duas fontes chegam quase juntas: a trava serializa a checagem por mensagem.
  perform pg_advisory_xact_lock(hashtextextended(new.organization_id::text || ':' || new.wa_chave, 0));

  if exists (select 1 from public.messages m
              where m.organization_id = new.organization_id and m.wa_chave = new.wa_chave) then
    return null;
  end if;

  -- Eco de uma mensagem que o próprio CRM acabou de enviar e que ainda não recebeu
  -- o id da plataforma: mesma conversa, mesmo texto, poucos minutos.
  if new.direction = 'out' and exists (
       select 1 from public.messages m
        where m.conversation_id = new.conversation_id
          and m.direction = 'out'
          and m.provider_message_id is null
          and m.created_at > now() - interval '3 minutes'
          and coalesce(m.content, '') = coalesce(new.content, '')) then
    return null;
  end if;

  return new;
end;
$$;

create or replace function public.crm_messages_wa_chave_update()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  new.wa_chave := coalesce(public.crm_wa_chave(new.provider_message_id), new.wa_chave);
  return new;
end;
$$;

drop trigger if exists trg_messages_wa_chave_insert on public.messages;
create trigger trg_messages_wa_chave_insert
  before insert on public.messages
  for each row execute function public.crm_messages_wa_chave_insert();

drop trigger if exists trg_messages_wa_chave_update on public.messages;
create trigger trg_messages_wa_chave_update
  before update of provider_message_id on public.messages
  for each row when (new.provider_message_id is distinct from old.provider_message_id)
  execute function public.crm_messages_wa_chave_update();

-- Mensagens já gravadas: preenche o código para que ecos atrasados também sejam reconhecidos.
update public.messages
   set wa_chave = public.crm_wa_chave(provider_message_id)
 where wa_chave is null and provider_message_id is not null
   and public.crm_wa_chave(provider_message_id) is not null;

-- Entrada pela Evolution: aceita a conexão espelho e grava na conversa da conexão de destino.
create or replace function public.crm_ingest_message(_org uuid, _connection uuid, _phone text, _push_name text, _direction text, _content text, _provider_msg_id text, _msg_at timestamp with time zone, _type text DEFAULT 'text'::text)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_norm text; v_patient uuid; v_contact uuid; v_conv uuid; v_msg uuid;
  v_install uuid; v_default_assignee uuid; v_sector text;
  v_new_contact boolean := false; v_name text; v_conn uuid;
begin
  select coalesce(alvo.id, w.id),
         coalesce(alvo.installation_id, w.installation_id),
         coalesce(alvo.default_assignee_id, w.default_assignee_id),
         coalesce(alvo.sector, w.sector)
    into v_conn, v_install, v_default_assignee, v_sector
  from public.whatsapp_connections w
  left join public.whatsapp_connections alvo
         on alvo.id = w.espelho_de and alvo.organization_id = w.organization_id and alvo.is_active
  where w.id = _connection and w.organization_id = _org
    and (w.is_active or alvo.id is not null)
  limit 1;

  if _connection is null or v_conn is null then raise exception 'conexao de WhatsApp invalida'; end if;

  v_norm := public.crm_normalize_phone(_phone);
  if v_norm is null or v_norm = '' then return null; end if;
  v_patient := public.crm_match_patient(_org, v_norm);
  v_name := case when _direction = 'in' then public.crm_nome_de_pessoa(_push_name) else null end;

  select id into v_contact from public.crm_contacts
  where organization_id = _org and phone_normalized = v_norm and deleted_at is null limit 1;

  if v_contact is null then
    insert into public.crm_contacts (organization_id, installation_id, patient_id, name, phone)
    values (_org, v_install, v_patient, coalesce(v_name, _phone), _phone)
    returning id into v_contact;
    v_new_contact := true;
  else
    update public.crm_contacts
    set patient_id = coalesce(patient_id, v_patient),
        name = case when v_name is not null and (name is null or name = phone or name = phone_normalized)
          then v_name else name end
    where id = v_contact;
  end if;

  select id into v_conv from public.conversations
  where organization_id = _org and contact_id = v_contact and connection_id = v_conn
  order by last_message_at desc nulls last limit 1;

  if v_conv is null then
    insert into public.conversations (
      organization_id, installation_id, connection_id, contact_id,
      status, is_new_lead, assignee_id, routing_sector
    ) values (_org, v_install, v_conn, v_contact, 'novo', false, v_default_assignee, v_sector)
    returning id into v_conv;
  elsif _direction = 'in' then
    update public.conversations
    set status = case when status = 'finalizado' then 'novo' else status end,
        assignee_id = coalesce(assignee_id, v_default_assignee),
        routing_sector = coalesce(routing_sector, v_sector)
    where id = v_conv;
  end if;

  insert into public.messages (
    organization_id, conversation_id, direction, type, content,
    provider_message_id, delivery_status, message_at
  ) values (
    _org, v_conv, _direction, coalesce(_type, 'text'), _content,
    _provider_msg_id, case when _direction = 'in' then 'read' else 'sent' end,
    coalesce(_msg_at, now())
  )
  on conflict (organization_id, provider_message_id) where provider_message_id is not null
  do nothing returning id into v_msg;

  if v_msg is null then return null; end if;

  update public.conversations
  set last_message_preview = left(coalesce(_content, ''), 120),
      last_message_at = greatest(coalesce(last_message_at, coalesce(_msg_at, now())), coalesce(_msg_at, now())),
      unread_count = case when _direction = 'in' then unread_count + 1 else unread_count end,
      updated_at = now()
  where id = v_conv;

  insert into public.domain_events (organization_id, event_type, conversation_id, contact_id, payload)
  values (
    _org, case when _direction = 'in' then 'message.received' else 'message.sent' end,
    v_conv, v_contact,
    jsonb_build_object('messageId', v_msg, 'direction', _direction, 'content', _content,
      'phone', _phone, 'connectionId', v_conn, 'viaConnectionId', _connection, 'newContact', v_new_contact,
      'isPatient', (v_patient is not null))
  );
  return v_msg;
end;
$function$;
