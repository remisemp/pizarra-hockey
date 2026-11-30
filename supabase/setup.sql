-- RinkLab / HCCocentainta
-- Biblioteca compartida de jugadas con autenticación y Row Level Security.
-- Ejecutar una sola vez desde Supabase > SQL Editor.

begin;

create extension if not exists pgcrypto;
create schema if not exists private;

revoke all on schema private from public;
grant usage on schema private to authenticated;

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  created_at timestamptz not null default now()
);

create table if not exists public.team_members (
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'viewer' check (role in ('admin', 'editor', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (team_id, user_id)
);

create table if not exists public.plays (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete restrict default auth.uid(),
  name text not null check (char_length(name) between 1 and 80),
  duration_ms bigint not null default 0 check (duration_ms >= 0),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists team_members_user_id_idx on public.team_members(user_id);
create index if not exists plays_team_created_at_idx on public.plays(team_id, created_at desc);
create index if not exists plays_created_by_idx on public.plays(created_by);

-- Estas funciones se crean fuera de public para no exponerlas como endpoints.
-- SECURITY DEFINER evita la recursión al consultar team_members desde sus propias políticas.
create or replace function private.team_role(target_team_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select member.role
  from public.team_members as member
  where member.team_id = target_team_id
    and member.user_id = (select auth.uid())
  limit 1;
$$;

create or replace function private.is_team_member(target_team_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.team_members as member
    where member.team_id = target_team_id
      and member.user_id = (select auth.uid())
  );
$$;

revoke all on function private.team_role(uuid) from public, anon, authenticated;
revoke all on function private.is_team_member(uuid) from public, anon, authenticated;
grant execute on function private.team_role(uuid) to authenticated;
grant execute on function private.is_team_member(uuid) to authenticated;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists plays_set_updated_at on public.plays;
create trigger plays_set_updated_at
before update on public.plays
for each row execute function private.set_updated_at();

alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.plays enable row level security;

-- Eliminamos privilegios automáticos y devolvemos solo los necesarios.
revoke all on public.teams from anon, authenticated;
revoke all on public.team_members from anon, authenticated;
revoke all on public.plays from anon, authenticated;

grant select on public.teams to authenticated;
grant update (name) on public.teams to authenticated;
grant select, insert, delete on public.team_members to authenticated;
grant update (role) on public.team_members to authenticated;
grant select, insert, delete on public.plays to authenticated;
grant update (name, duration_ms, payload, version, updated_at) on public.plays to authenticated;

drop policy if exists "members read team" on public.teams;
create policy "members read team"
on public.teams for select
to authenticated
using (private.is_team_member(id));

drop policy if exists "admins update team" on public.teams;
create policy "admins update team"
on public.teams for update
to authenticated
using (private.team_role(id) = 'admin')
with check (private.team_role(id) = 'admin');

drop policy if exists "members read memberships" on public.team_members;
create policy "members read memberships"
on public.team_members for select
to authenticated
using (private.is_team_member(team_id));

drop policy if exists "admins add memberships" on public.team_members;
create policy "admins add memberships"
on public.team_members for insert
to authenticated
with check (private.team_role(team_id) = 'admin');

drop policy if exists "admins update memberships" on public.team_members;
create policy "admins update memberships"
on public.team_members for update
to authenticated
using (private.team_role(team_id) = 'admin')
with check (private.team_role(team_id) = 'admin');

drop policy if exists "admins remove memberships" on public.team_members;
create policy "admins remove memberships"
on public.team_members for delete
to authenticated
using (private.team_role(team_id) = 'admin');

drop policy if exists "members read plays" on public.plays;
create policy "members read plays"
on public.plays for select
to authenticated
using (private.is_team_member(team_id));

drop policy if exists "editors create plays" on public.plays;
create policy "editors create plays"
on public.plays for insert
to authenticated
with check (
  private.team_role(team_id) in ('admin', 'editor')
  and created_by = (select auth.uid())
);

drop policy if exists "editors update plays" on public.plays;
create policy "editors update plays"
on public.plays for update
to authenticated
using (private.team_role(team_id) in ('admin', 'editor'))
with check (private.team_role(team_id) in ('admin', 'editor'));

drop policy if exists "owners or admins delete plays" on public.plays;
create policy "owners or admins delete plays"
on public.plays for delete
to authenticated
using (
  created_by = (select auth.uid())
  or private.team_role(team_id) = 'admin'
);

insert into public.teams (name, slug)
values ('HCCocentainta', 'hccocentainta')
on conflict (slug) do update set name = excluded.name;

commit;

-- Muestra el identificador del equipo creado.
select id, name, slug, created_at
from public.teams
where slug = 'hccocentainta';

