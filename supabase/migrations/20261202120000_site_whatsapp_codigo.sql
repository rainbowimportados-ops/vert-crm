-- Código de origem no WhatsApp da landing page.
--
-- Quem prefere não preencher o formulário vai direto ao WhatsApp com uma
-- mensagem que termina em "(código VT-XXXXX)". No clique, a página grava o
-- código com a origem da visita (campanha, gclid, página e botão; campanha só
-- com o aceite das métricas). Quando a mensagem com o código chega ao CRM, o
-- gatilho cria o lead "site:landing" com essa origem, e o CRM separa Google
-- Ads, Meta Ads, Instagram e site como faz com o formulário.

create table if not exists public.site_whatsapp_refs (
  codigo text primary key check (codigo ~ '^[A-HJ-NP-Z2-9]{5}$'),
  criado_em timestamptz not null default now(),
  superficie text not null default 'landing',
  cta text,
  unidade text,
  intencao text,
  pagina text,
  referrer text,
  utm jsonb not null default '{}'::jsonb,
  usado_em timestamptz,
  lead_id uuid,
  conversation_id uuid
);
create index if not exists site_whatsapp_refs_criado on public.site_whatsapp_refs (criado_em desc);

-- Só as funções abaixo leem e gravam (sem acesso direto pela API).
alter table public.site_whatsapp_refs enable row level security;
revoke all on public.site_whatsapp_refs from anon, authenticated;
grant all on public.site_whatsapp_refs to service_role;

-- Chamada pela landing (chave pública) no clique do WhatsApp.
create or replace function public.site_registrar_whatsapp(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  cod text := upper(coalesce(p->>'codigo', ''));
  chaves text[] := array['utm_source','utm_medium','utm_campaign','utm_content','utm_term','gclid','gbraid','wbraid','gad_source','gad_campaignid'];
  utm jsonb := '{}'::jsonb;
  k text;
begin
  if cod !~ '^[A-HJ-NP-Z2-9]{5}$' then
    return jsonb_build_object('ok', false, 'erro', 'codigo');
  end if;
  -- trava simples contra enxurrada de chamadas
  if (select count(*) from public.site_whatsapp_refs where criado_em > now() - interval '1 minute') > 120 then
    return jsonb_build_object('ok', false, 'erro', 'limite');
  end if;
  if jsonb_typeof(p->'utm') = 'object' then
    foreach k in array chaves loop
      if coalesce(p->'utm'->>k, '') <> '' then
        utm := utm || jsonb_build_object(k, left(p->'utm'->>k, 200));
      end if;
    end loop;
  end if;
  insert into public.site_whatsapp_refs (codigo, superficie, cta, unidade, intencao, pagina, referrer, utm)
  values (
    cod,
    case when p->>'superficie' in ('landing', 'digital_card') then p->>'superficie' else 'landing' end,
    left(nullif(p->>'cta', ''), 60),
    left(nullif(p->>'unidade', ''), 60),
    case when p->>'intencao' in ('avaliacao','lentes','estetica','ortodontia','implante','curso','locacao','paciente_atual') then p->>'intencao' end,
    left(nullif(p->>'pagina', ''), 300),
    left(nullif(p->>'referrer', ''), 100),
    utm
  )
  on conflict (codigo) do nothing;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.site_registrar_whatsapp(jsonb) from public;
grant execute on function public.site_registrar_whatsapp(jsonb) to anon, authenticated, service_role;

-- Mensagem recebida com o código: cria o lead com a origem gravada no clique.
create or replace function public.crm_vincular_codigo_site()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  cod text := substring(new.content from 'VT-([A-HJ-NP-Z2-9]{5})');
  ref public.site_whatsapp_refs;
  conv public.conversations;
  lead uuid;
begin
  if cod is null then return new; end if;
  select * into ref from public.site_whatsapp_refs
  where codigo = cod and usado_em is null and criado_em > now() - interval '14 days'
  for update skip locked;
  if ref.codigo is null then return new; end if;
  select * into conv from public.conversations where id = new.conversation_id;
  if conv.id is null or conv.contact_id is null then return new; end if;

  insert into public.crm_leads (organization_id, contact_id, connection_id, source, source_surface, intent, utm, entry_page, entry_cta, created_at)
  values (new.organization_id, conv.contact_id, conv.connection_id, 'site:' || ref.superficie, ref.superficie,
          coalesce(ref.intencao, 'avaliacao'), ref.utm, ref.pagina, coalesce(ref.cta, 'whatsapp_direto'), new.message_at)
  returning id into lead;

  update public.site_whatsapp_refs set usado_em = now(), lead_id = lead, conversation_id = conv.id where codigo = cod;
  return new;
exception when others then
  -- nunca derruba a gravação da mensagem
  raise warning 'crm_vincular_codigo_site: %', sqlerrm;
  return new;
end;
$$;
revoke all on function public.crm_vincular_codigo_site() from public, anon, authenticated;

drop trigger if exists trg_messages_codigo_site on public.messages;
create trigger trg_messages_codigo_site
  after insert on public.messages
  for each row
  when (new.direction = 'in' and new.content like '%VT-%')
  execute function public.crm_vincular_codigo_site();
