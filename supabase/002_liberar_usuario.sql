-- Antes: crie o usuário em Authentication > Users > Add user > Create new user.
-- Defina email e senha e marque Auto Confirm User.
-- Depois: altere email_conta abaixo e execute no SQL Editor.
-- Para funcionários, troque papel_conta para 'equipe'. Repita para cada usuário.
do $$
declare
  email_conta text := 'recepcao@vilageinn.com.br';
  papel_conta text := 'recepcao';
  usuario uuid;
begin
  if papel_conta not in ('recepcao', 'equipe') then raise exception 'Papel deve ser recepcao ou equipe'; end if;
  select id into usuario from auth.users where lower(email) = lower(trim(email_conta));
  if usuario is null then
    raise exception 'Email não encontrado. Crie o usuário em Authentication > Users e preencha email_conta neste script.';
  end if;
  insert into public.cenacon_acessos (usuario_id, papel) values (usuario, papel_conta)
  on conflict (usuario_id) do update set papel = excluded.papel;
end;
$$;
