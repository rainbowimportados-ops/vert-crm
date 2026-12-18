-- Logins criados pela Base Vert não ganham perfil no CRM.
--
-- A Base Vert (site privado) usa o mesmo Supabase Auth deste banco. O gatilho
-- on_auth_user_created chama handle_new_user() para TODO usuário novo e cria uma linha
-- em public.profiles (aprovada, salvo cadastro por Google). Sem esta regra, quem fosse
-- convidado para a Base nasceria com perfil aprovado no CRM.
--
-- Regra: se o usuário novo traz app_metadata {"origem": "base"}, a função sai sem criar
-- perfil. A Base grava esse valor pela API de administração; app_metadata não é editável
-- pelo próprio usuário, então ninguém consegue se marcar sozinho.
--
-- Todo o resto continua igual ao que era: mesma lógica de nome, e-mail e aprovação.
-- Usuários que já existem no CRM não são tocados (a função só roda em INSERT).

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  -- Login da Base Vert: sem perfil no CRM.
  if coalesce(new.raw_app_meta_data->>'origem', '') = 'base' then
    return new;
  end if;

  insert into public.profiles (id, full_name, email, approval_status)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', 'Usuário'),
    new.email,
    case
      when coalesce(new.raw_app_meta_data->>'provider', '') = 'google'
       and not exists (
         select 1 from public.profiles p where lower(p.email) = lower(new.email)
       )
      then 'pendente'
      else 'aprovado'
    end
  )
  on conflict (id) do nothing;
  return new;
end;
$function$
;

revoke all on function public.handle_new_user() from public, anon, authenticated, service_role;
grant execute on function public.handle_new_user() to service_role;
