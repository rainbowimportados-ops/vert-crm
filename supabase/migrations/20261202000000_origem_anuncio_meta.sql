-- Origem dos leads que vêm de anúncio da Meta "clique para o WhatsApp".
-- A Meta manda o código do clique (ctwa_clid) e o anúncio na primeira
-- mensagem; a Zernio repassa isso no webhook. Até aqui o CRM ignorava e o
-- contato aparecia como "WhatsApp direto".
--
-- 1. conversations.anuncio guarda o anúncio que abriu a conversa (1º toque).
-- 2. crm_zernio_anuncio grava o anúncio e cria um lead "anuncio:meta" com o
--    ctwa_clid e a campanha no utm (uma vez por clique).
-- 3. crm_origem_lead passa a contar ctwa_clid como Meta Ads.

alter table public.conversations add column if not exists anuncio jsonb;

create or replace function public.crm_zernio_anuncio(
  _connection uuid,
  _provider_conv_id text,
  _participant_id text,
  _anuncio jsonb
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  conn public.whatsapp_connections;
  conv public.conversations;
  clid text := nullif(_anuncio->>'ctwa_clid', '');
  ad_id text := nullif(_anuncio->>'ad_id', '');
  fim text := right(regexp_replace(coalesce(_participant_id, ''), '\D', '', 'g'), 10);
  lead uuid;
begin
  if clid is null and ad_id is null then return null; end if;
  select * into conn from public.whatsapp_connections where id = _connection;
  if conn.id is null then return null; end if;

  if _provider_conv_id is not null then
    select * into conv from public.conversations
    where connection_id = _connection and provider_conversation_id = _provider_conv_id
    limit 1;
  end if;
  if conv.id is null and length(fim) = 10 then
    select c.* into conv from public.conversations c
    join public.crm_contacts ct on ct.id = c.contact_id
    where c.connection_id = _connection
      and right(regexp_replace(coalesce(ct.phone, ''), '\D', '', 'g'), 10) = fim
    order by c.last_message_at desc nulls last
    limit 1;
  end if;
  if conv.id is null then return null; end if; -- a mensagem ainda não entrou; o message.received traz de novo

  update public.conversations set anuncio = _anuncio where id = conv.id and anuncio is null;

  -- um lead por clique (ou por anúncio, quando a Meta não manda o clique)
  select id into lead from public.crm_leads
  where organization_id = conn.organization_id and contact_id = conv.contact_id
    and source = 'anuncio:meta'
    and (utm->>'ctwa_clid' = clid or (clid is null and utm->>'ad_id' = ad_id))
  limit 1;
  if lead is not null then return lead; end if;

  insert into public.crm_leads (organization_id, contact_id, connection_id, source, source_surface, utm, created_at)
  values (
    conn.organization_id, conv.contact_id, conv.connection_id, 'anuncio:meta', 'whatsapp',
    jsonb_strip_nulls(jsonb_build_object(
      'utm_source', 'meta',
      'utm_medium', 'ctwa',
      'utm_campaign', _anuncio->>'campaign_name',
      'utm_content', coalesce(_anuncio->>'ad_name', _anuncio->>'headline'),
      'ctwa_clid', clid,
      'ad_id', ad_id,
      'adset_id', _anuncio->>'adset_id',
      'campaign_id', _anuncio->>'campaign_id',
      'source_url', _anuncio->>'source_url'
    )),
    coalesce((_anuncio->>'capturado_em')::timestamptz, now())
  )
  returning id into lead;
  return lead;
end;
$$;

revoke all on function public.crm_zernio_anuncio(uuid, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.crm_zernio_anuncio(uuid, text, text, jsonb) to service_role;

create or replace function public.crm_origem_lead(_source text, _utm jsonb, _canal text)
returns text
language sql
immutable
as $$
  select case
    when _utm ?| array['gclid', 'gad_source', 'gbraid', 'wbraid'] then 'google_ads'
    when _source = 'anuncio:meta'
      or _utm ?| array['fbclid', 'ctwa_clid']
      or lower(coalesce(_utm->>'utm_medium', '')) in ('cpc', 'paid', 'paid_social', 'ads', 'ppc')
      or lower(coalesce(_utm->>'utm_source', '')) in ('facebook_ads', 'meta_ads', 'fb_ads', 'meta') then 'meta_ads'
    when _source like 'site:%' and lower(coalesce(_utm->>'utm_source', '')) in ('ig', 'instagram') then 'instagram'
    when _source like 'site:%' then 'site'
    when _canal = 'instagram' then 'instagram'
    else 'direto'
  end;
$$;
