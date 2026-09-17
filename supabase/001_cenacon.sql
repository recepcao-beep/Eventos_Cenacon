-- Execute este arquivo inteiro no SQL Editor do projeto Mesas_cenacon.
-- Pode ser executado novamente sem apagar dados ou permissões existentes.
begin;

create table if not exists public.cenacon_acessos (
  usuario_id uuid primary key references auth.users(id) on delete cascade,
  papel text not null check (papel in ('recepcao', 'equipe')),
  criado_em timestamptz not null default now()
);
alter table public.cenacon_acessos enable row level security;
revoke all on public.cenacon_acessos from public, anon, authenticated;
grant select on public.cenacon_acessos to authenticated;
drop policy if exists acesso_proprio on public.cenacon_acessos;
create policy acesso_proprio on public.cenacon_acessos for select to authenticated
  using (usuario_id = (select auth.uid()));

-- Um documento versionado mantém mapa, hóspedes e reservas consistentes na mesma transação.
-- Adequado ao fluxo de um computador de recepção e vários celulares de consulta.
create table if not exists public.cenacon_estado (
  id integer primary key check (id = 1),
  revisao bigint not null default 0,
  dados jsonb not null default '{"eventos":[],"imagens":{}}'::jsonb,
  ultima_operacao uuid,
  atualizado_por uuid references auth.users(id),
  atualizado_em timestamptz not null default now()
);
insert into public.cenacon_estado (id) values (1) on conflict do nothing;
alter table public.cenacon_estado enable row level security;
revoke all on public.cenacon_estado from public, anon, authenticated;
grant select on public.cenacon_estado to authenticated;
drop policy if exists equipe_consulta on public.cenacon_estado;
create policy equipe_consulta on public.cenacon_estado for select to authenticated
  using (exists (select 1 from public.cenacon_acessos where usuario_id = (select auth.uid())));

create or replace function public.cenacon_salvar(
  revisao_esperada bigint, documento jsonb, operacao uuid
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare atual public.cenacon_estado; evento jsonb;
begin
  if not exists (select 1 from public.cenacon_acessos where usuario_id = auth.uid() and papel = 'recepcao') then
    raise exception 'Acesso de recepcao necessario' using errcode = '42501';
  end if;
  if operacao is null or revisao_esperada is null or documento is null
     or jsonb_typeof(documento->'eventos') is distinct from 'array'
     or jsonb_typeof(documento->'imagens') is distinct from 'object' then
    raise exception 'Documento invalido' using errcode = '22023';
  end if;
  if pg_column_size(documento) > 15000000 then raise exception 'Documento excede o limite de 15 MB'; end if;
  for evento in select value from jsonb_array_elements(documento->'eventos') loop
    if coalesce(evento->'evento'->>'id', '') = ''
       or jsonb_typeof(evento->'mesas') is distinct from 'array'
       or jsonb_typeof(evento->'elementos') is distinct from 'array'
       or jsonb_typeof(evento->'apartamentos') is distinct from 'array'
       or jsonb_typeof(evento->'reservas') is distinct from 'array' then
      raise exception 'Evento invalido' using errcode = '22023';
    end if;
    if exists (
      select 1 from jsonb_array_elements(evento->'reservas') r,
        lateral jsonb_array_elements_text(r->'mesaIds') m
      group by m having count(*) > 1
    ) then raise exception 'Mesa reservada mais de uma vez' using errcode = '23505'; end if;
  end loop;
  if exists (select 1 from jsonb_array_elements(documento->'eventos') e group by e->'evento'->>'id' having count(*) > 1) then
    raise exception 'Evento duplicado' using errcode = '23505';
  end if;
  select * into atual from public.cenacon_estado where id = 1 for update;
  if atual.ultima_operacao = operacao then return atual.revisao; end if;
  if atual.revisao <> revisao_esperada then
    raise exception 'CONFLITO: os dados foram alterados em outro dispositivo' using errcode = '40001';
  end if;
  update public.cenacon_estado set dados = documento, revisao = atual.revisao + 1,
    ultima_operacao = operacao, atualizado_por = auth.uid(), atualizado_em = now() where id = 1;
  return atual.revisao + 1;
end;
$$;
revoke all on function public.cenacon_salvar(bigint, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.cenacon_salvar(bigint, jsonb, uuid) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cenacon-imagens', 'cenacon-imagens', false, 10485760, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists cenacon_imagens_leitura on storage.objects;
create policy cenacon_imagens_leitura on storage.objects for select to authenticated
  using (bucket_id = 'cenacon-imagens' and exists (
    select 1 from public.cenacon_acessos where usuario_id = (select auth.uid())
  ));
drop policy if exists cenacon_imagens_envio on storage.objects;
create policy cenacon_imagens_envio on storage.objects for insert to authenticated
  with check (bucket_id = 'cenacon-imagens' and exists (
    select 1 from public.cenacon_acessos where usuario_id = (select auth.uid()) and papel = 'recepcao'
  ));
-- Imagens são imutáveis, identificadas pelo hash. Funcionários não podem enviar/alterar/excluir.
commit;

-- Próximo passo: Authentication > Users > Add user > Create new user.
-- Crie os usuários com email e senha, marcando Auto Confirm User.
-- Depois execute separadamente, substituindo o email:
-- insert into public.cenacon_acessos (usuario_id, papel)
-- select id, 'recepcao' from auth.users where email = 'SEU-EMAIL-DA-RECEPCAO'
-- on conflict (usuario_id) do update set papel = excluded.papel;
-- Para funcionários, use o mesmo comando trocando 'recepcao' por 'equipe'.
