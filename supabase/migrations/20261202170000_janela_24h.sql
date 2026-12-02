-- Janela de 24 h do WhatsApp oficial: hora da última mensagem RECEBIDA do
-- contato em cada conversa (cada conversa já é de uma conexão). A tela mostra
-- "Janela aberta — fecha em…" ou "Janela fechada" a partir daqui.

alter table public.conversations add column if not exists last_inbound_at timestamptz;

create or replace function public.crm_marca_ultima_entrada()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  update public.conversations
  set last_inbound_at = new.message_at
  where id = new.conversation_id
    and (last_inbound_at is null or last_inbound_at < new.message_at);
  return new;
end;
$$;
revoke all on function public.crm_marca_ultima_entrada() from public, anon, authenticated;

drop trigger if exists trg_messages_ultima_entrada on public.messages;
create trigger trg_messages_ultima_entrada
  after insert on public.messages
  for each row
  when (new.direction = 'in' and new.message_at is not null)
  execute function public.crm_marca_ultima_entrada();

-- conversas que já existem: última mensagem recebida
update public.conversations c
set last_inbound_at = m.ultima
from (
  select conversation_id, max(message_at) ultima
  from public.messages
  where direction = 'in'
  group by conversation_id
) m
where m.conversation_id = c.id
  and (c.last_inbound_at is null or c.last_inbound_at < m.ultima);
