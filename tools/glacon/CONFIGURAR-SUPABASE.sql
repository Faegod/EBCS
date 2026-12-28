-- EBCS Glacon | Executar inteiro no SQL Editor do projeto da EBCS.
-- O resultado final é privado. Guarde o código em Chaves e publicação no EBCS Glacon.
-- Uma nova execução troca o código e preserva os placares.
begin;

create schema if not exists ebcs_interno;
revoke all on schema ebcs_interno from public, anon, authenticated;
grant usage on schema ebcs_interno to anon;
create table if not exists ebcs_interno.publicador (
  unico boolean primary key default true check (unico),
  resumo bytea not null
);
revoke all on ebcs_interno.publicador from public, anon, authenticated;
alter table ebcs_interno.publicador enable row level security;

create table if not exists public.ebcs_placar (
  tipo text primary key check (tipo in ('draft', 'live')),
  dados jsonb not null,
  atualizado_em timestamptz not null default now()
);
alter table public.ebcs_placar enable row level security;
revoke all on public.ebcs_placar from public, anon, authenticated;
grant select on public.ebcs_placar to anon, authenticated;
do $$
begin
  if not exists (select from pg_policies where schemaname='public'
    and tablename='ebcs_placar' and policyname='leitura_ebcs') then
    create policy leitura_ebcs on public.ebcs_placar for select to anon, authenticated using (true);
  end if;
  if not exists (select from pg_publication_tables where pubname='supabase_realtime'
    and schemaname='public' and tablename='ebcs_placar') then
    alter publication supabase_realtime add table public.ebcs_placar;
  end if;
end $$;

-- O publicador só pode enviar as duas respostas públicas da edição.
create or replace function ebcs_interno.gravar(p_codigo text, p_draft jsonb, p_live jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v integer;
  anterior jsonb;
  ultima integer;
begin
  if p_codigo is null or length(p_codigo) <> 69 or not exists (
    select from ebcs_interno.publicador where resumo = sha256(convert_to(p_codigo,'UTF8')) for update
  ) then
    raise exception 'Código de publicação inválido.' using errcode='42501';
  end if;
  if jsonb_typeof(p_live) is distinct from 'object'
    or jsonb_typeof(p_live->'matches') is distinct from 'array'
    or jsonb_typeof(p_live->'version') is distinct from 'number'
    or (p_live->>'version') !~ '^[0-9]{1,9}$'
    or p_live - array['matches','version'] <> '{}'::jsonb then
    raise exception 'Parcial inválida.' using errcode='22023';
  end if;
  v := (p_live->>'version')::integer;
  select dados into anterior from public.ebcs_placar where tipo='draft';
  ultima := (anterior->>'version')::integer;
  if v < ultima then
    raise exception 'Versão mais antiga que a publicada.' using errcode='22023';
  end if;
  if p_draft is null then
    if ultima is distinct from v then
      raise exception 'Envie os dados oficiais.' using errcode='P0002';
    end if;
  else
    if jsonb_typeof(p_draft) is distinct from 'object'
      or p_draft->'version' is distinct from p_live->'version'
      or p_draft - array['version','title','kind','date','archive','updatedAt','teams','games','standings','playoffs','ranking','players'] <> '{}'::jsonb
      or exists (select from unnest(array['teams','games','standings','ranking','players']) as k
                 where jsonb_typeof(p_draft->k) is distinct from 'array') then
      raise exception 'Dados oficiais inválidos.' using errcode='22023';
    end if;
    -- Uma troca de foto não muda a revisão das súmulas.
    if v=ultima and anterior<>p_draft and (
      anterior - 'players' <> p_draft - 'players' or
      (select jsonb_agg(j - 'avatar' order by i) from jsonb_array_elements(anterior->'players') with ordinality a(j,i))
        is distinct from
      (select jsonb_agg(j - 'avatar' order by i) from jsonb_array_elements(p_draft->'players') with ordinality a(j,i))
    ) then
      raise exception 'A mesma versão contém dados divergentes.' using errcode='22023';
    end if;
    if anterior is distinct from p_draft then
      insert into public.ebcs_placar(tipo,dados) values ('draft',p_draft)
        on conflict (tipo) do update set dados=excluded.dados, atualizado_em=now();
    end if;
  end if;
  insert into public.ebcs_placar(tipo,dados) values ('live',p_live)
    on conflict (tipo) do update set dados=excluded.dados, atualizado_em=now();
  return v;
end $$;

create or replace function public.ebcs_publicar(p_codigo text, p_draft jsonb, p_live jsonb)
returns integer language sql volatile security invoker set search_path = '' as $$
  select ebcs_interno.gravar(p_codigo,p_draft,p_live);
$$;
revoke all on function ebcs_interno.gravar(text,jsonb,jsonb) from public, anon, authenticated;
revoke all on function public.ebcs_publicar(text,jsonb,jsonb) from public, anon, authenticated;
grant execute on function ebcs_interno.gravar(text,jsonb,jsonb) to anon;
grant execute on function public.ebcs_publicar(text,jsonb,jsonb) to anon;
notify pgrst, 'reload schema';
commit;

-- O código é gerado no seu projeto. Apenas seu resumo fica na tabela privada.
with novo as materialized (
  select 'ebcs_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') as codigo
), salvar as (
  insert into ebcs_interno.publicador(resumo)
    select sha256(convert_to(codigo,'UTF8')) from novo
    on conflict (unico) do update set resumo=excluded.resumo returning unico
)
select codigo as codigo_privado_do_publicador from novo cross join salvar;
