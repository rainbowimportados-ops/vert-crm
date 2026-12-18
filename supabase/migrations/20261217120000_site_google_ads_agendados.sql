-- Envio de quem agendou para o Google Ads (importação de conversões off-line por clique).
--
-- O Google Ads busca, uma vez por dia, um CSV num endereço HTTPS com usuário e senha
-- (Metas > Uploads > Programações). A função "google-ads-conversoes" serve esse CSV
-- e confere a senha guardada aqui. Só entram leads que:
--   * deram consentimento e chegaram por anúncio do Google (têm gclid);
--   * chegaram à etapa Agendado (manual ou automática pelo WhatsApp) ou Concluído;
--   * tiveram o clique nos últimos 90 dias (limite do Google para conversões por clique).
-- O CSV leva só o código do clique e o momento do agendamento: nenhum nome, telefone
-- ou e-mail sai do banco. O horário é o primeiro registro de "Agendado" no histórico,
-- que não muda, então reenviar todo dia não duplica a conversão (o Google descarta
-- gclid + ação + horário repetidos).

create table if not exists site_private.google_ads_envio (
  id int primary key default 1 check (id = 1),
  senha text not null,
  criada_em timestamptz not null default now(),
  ultimo_acesso timestamptz,
  ultimo_total int
);
alter table site_private.google_ads_envio enable row level security;
revoke all on site_private.google_ads_envio from public, anon, authenticated;

create or replace function site_private.google_ads_linhas()
returns table (lead_id uuid, gclid text, momento timestamptz, criado_em timestamptz)
language sql stable security definer set search_path to ''
as $$
  with agendou as (
    select a.lead_id, min(a.created_at) as primeiro
    from public.site_lead_activity a
    where (a.kind = 'stage' and a.detail in ('agendado', 'concluido'))
       or (a.kind = 'auto' and a.detail like 'Movido para Agendado%')
    group by a.lead_id
  )
  select l.id, btrim(l.gclid), coalesce(ag.primeiro, l.created_at), l.created_at
  from public.digital_card_leads l
  left join agendou ag on ag.lead_id = l.id
  where l.consent is true
    and btrim(l.gclid) ~ '^[A-Za-z0-9_-]+$'
    and l.created_at >= now() - interval '90 days'
    and (ag.lead_id is not null or l.pipeline_status in ('agendado', 'concluido'));
$$;
revoke all on function site_private.google_ads_linhas() from public, anon, authenticated;

-- Nome da ação de conversão: precisa ser idêntico ao criado no Google Ads.
create or replace function site_private.google_ads_nome_conversao() returns text
language sql immutable set search_path to '' as $$ select 'Avaliação agendada (site)'::text $$;
revoke all on function site_private.google_ads_nome_conversao() from public, anon, authenticated;

-- Chamada só pela função do servidor (service role), com a senha recebida do Google.
create or replace function public.site_google_ads_csv(p_senha text)
returns text
language plpgsql volatile security definer set search_path to ''
as $$
declare
  _senha text;
  _csv text;
  _total int;
begin
  select senha into _senha from site_private.google_ads_envio where id = 1;
  if _senha is null or p_senha is null or p_senha <> _senha then
    raise exception 'nao_autorizado';
  end if;

  select count(*),
         string_agg(format('%s,%s,%s,,', r.gclid, site_private.google_ads_nome_conversao(),
                           to_char(r.momento at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI:SS')),
                    E'\n' order by r.momento)
    into _total, _csv
  from site_private.google_ads_linhas() r;

  update site_private.google_ads_envio set ultimo_acesso = now(), ultimo_total = _total where id = 1;

  return 'Parameters:TimeZone=America/Sao_Paulo' || E'\n'
      || 'Google Click ID,Conversion Name,Conversion Time,Conversion Value,Conversion Currency'
      || coalesce(E'\n' || _csv, '') || E'\n';
end;
$$;
revoke all on function public.site_google_ads_csv(text) from public, anon, authenticated;
grant execute on function public.site_google_ads_csv(text) to service_role;

-- Painel: só a diretoria vê a senha e o resumo. Cria a senha na primeira vez.
create or replace function public.site_google_ads_painel(p_nova_senha boolean default false)
returns jsonb
language plpgsql volatile security definer set search_path to ''
as $$
declare
  _envio site_private.google_ads_envio;
begin
  if not site_private.diretoria() then
    raise exception 'sem_permissao';
  end if;

  insert into site_private.google_ads_envio (id, senha)
  values (1, encode(extensions.gen_random_bytes(18), 'hex'))
  on conflict (id) do nothing;

  if p_nova_senha then
    update site_private.google_ads_envio
       set senha = encode(extensions.gen_random_bytes(18), 'hex'), criada_em = now(), ultimo_acesso = null, ultimo_total = null
     where id = 1;
  end if;

  select * into _envio from site_private.google_ads_envio where id = 1;

  return jsonb_build_object(
    'usuario', 'googleads',
    'senha', _envio.senha,
    'nome_conversao', site_private.google_ads_nome_conversao(),
    'ultimo_acesso', _envio.ultimo_acesso,
    'ultimo_total', _envio.ultimo_total,
    'prontas', (select count(*) from site_private.google_ads_linhas()),
    'com_clique', (select count(*) from public.digital_card_leads l
                    where l.consent is true and nullif(btrim(l.gclid), '') is not null
                      and l.created_at >= now() - interval '90 days')
  );
end;
$$;
revoke all on function public.site_google_ads_painel(boolean) from public, anon;
grant execute on function public.site_google_ads_painel(boolean) to authenticated;
