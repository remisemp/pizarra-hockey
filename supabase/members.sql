-- RinkLab / HCCocentainta
-- Gestión de miembros del equipo desde la app (solo administradores).
-- Ejecutar una sola vez desde Supabase > SQL Editor, después de setup.sql. Es idempotente.
--
-- Las funciones son SECURITY DEFINER porque necesitan leer auth.users (correos), que el navegador
-- no puede consultar. Todas comprueban que quien llama es administrador del equipo, nunca se
-- conceden a anon, y ninguna permite dejar un equipo sin administradores.
-- Errores posibles (mensaje de la excepción): not_admin, invalid_role, user_not_found,
-- user_in_other_team, member_not_found, last_admin.

begin;

create or replace function public.list_team_members()
returns table (user_id uuid, email text, role text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_team uuid;
begin
  select member.team_id into v_team
  from public.team_members as member
  where member.user_id = (select auth.uid()) and member.role = 'admin'
  limit 1;
  if v_team is null then raise exception 'not_admin'; end if;

  return query
  select member.user_id, app_user.email::text, member.role, member.created_at
  from public.team_members as member
  join auth.users as app_user on app_user.id = member.user_id
  where member.team_id = v_team
  order by case member.role when 'admin' then 0 when 'editor' then 1 else 2 end, app_user.email;
end;
$$;

create or replace function public.add_team_member(p_email text, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_team uuid;
  v_user uuid;
  v_current text;
begin
  select member.team_id into v_team
  from public.team_members as member
  where member.user_id = (select auth.uid()) and member.role = 'admin'
  limit 1;
  if v_team is null then raise exception 'not_admin'; end if;
  if p_role is null or p_role not in ('admin', 'editor', 'viewer') then raise exception 'invalid_role'; end if;

  select app_user.id into v_user
  from auth.users as app_user
  where lower(app_user.email) = lower(btrim(coalesce(p_email, '')))
  limit 1;
  if v_user is null then raise exception 'user_not_found'; end if;

  -- La app lee una sola pertenencia por usuario: se exige un único equipo por persona.
  if exists (select 1 from public.team_members as member where member.user_id = v_user and member.team_id <> v_team) then
    raise exception 'user_in_other_team';
  end if;

  select member.role into v_current
  from public.team_members as member
  where member.team_id = v_team and member.user_id = v_user;
  if v_current = 'admin' and p_role <> 'admin'
     and (select count(*) from public.team_members as member where member.team_id = v_team and member.role = 'admin') <= 1 then
    raise exception 'last_admin';
  end if;

  insert into public.team_members (team_id, user_id, role)
  values (v_team, v_user, p_role)
  on conflict (team_id, user_id) do update set role = excluded.role;
end;
$$;

create or replace function public.set_team_member_role(p_user_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_team uuid;
  v_current text;
begin
  select member.team_id into v_team
  from public.team_members as member
  where member.user_id = (select auth.uid()) and member.role = 'admin'
  limit 1;
  if v_team is null then raise exception 'not_admin'; end if;
  if p_role is null or p_role not in ('admin', 'editor', 'viewer') then raise exception 'invalid_role'; end if;

  select member.role into v_current
  from public.team_members as member
  where member.team_id = v_team and member.user_id = p_user_id;
  if v_current is null then raise exception 'member_not_found'; end if;
  if v_current = 'admin' and p_role <> 'admin'
     and (select count(*) from public.team_members as member where member.team_id = v_team and member.role = 'admin') <= 1 then
    raise exception 'last_admin';
  end if;

  update public.team_members as member set role = p_role
  where member.team_id = v_team and member.user_id = p_user_id;
end;
$$;

create or replace function public.remove_team_member(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_team uuid;
  v_current text;
begin
  select member.team_id into v_team
  from public.team_members as member
  where member.user_id = (select auth.uid()) and member.role = 'admin'
  limit 1;
  if v_team is null then raise exception 'not_admin'; end if;

  select member.role into v_current
  from public.team_members as member
  where member.team_id = v_team and member.user_id = p_user_id;
  if v_current is null then raise exception 'member_not_found'; end if;
  if v_current = 'admin'
     and (select count(*) from public.team_members as member where member.team_id = v_team and member.role = 'admin') <= 1 then
    raise exception 'last_admin';
  end if;

  delete from public.team_members as member where member.team_id = v_team and member.user_id = p_user_id;
end;
$$;

revoke all on function public.list_team_members() from public, anon;
revoke all on function public.add_team_member(text, text) from public, anon;
revoke all on function public.set_team_member_role(uuid, text) from public, anon;
revoke all on function public.remove_team_member(uuid) from public, anon;
grant execute on function public.list_team_members() to authenticated;
grant execute on function public.add_team_member(text, text) to authenticated;
grant execute on function public.set_team_member_role(uuid, text) to authenticated;
grant execute on function public.remove_team_member(uuid) to authenticated;

commit;
