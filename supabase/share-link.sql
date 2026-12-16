-- RinkLab / HCCocentainta
-- Enlace de solo lectura para jugadores (sin cuenta).
-- Ejecutar una sola vez desde Supabase > SQL Editor, DESPUÉS de setup.sql. Es idempotente.
--
-- Cómo funciona:
--   * Un administrador genera un token aleatorio desde la app (teams.share_token).
--   * Quien tenga el enlace llama a get_shared_library(token) y recibe las jugadas del
--     equipo, solo lectura. No se concede ningún acceso directo a las tablas al rol anon.
--   * Para revocar el acceso, el administrador desactiva el enlace (token = null) y,
--     si quiere, crea uno nuevo; el enlace anterior deja de funcionar al instante.

begin;

alter table public.teams add column if not exists share_token uuid;

create unique index if not exists teams_share_token_key
  on public.teams (share_token)
  where share_token is not null;

-- Solo los administradores pueden activar o desactivar el enlace
-- (la política "admins update team" ya restringe el UPDATE a administradores).
grant update (share_token) on public.teams to authenticated;

create or replace function public.get_shared_library(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'team', team.name,
    'plays', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', play.id,
          'name', play.name,
          'duration_ms', play.duration_ms,
          'payload', play.payload,
          'created_at', play.created_at,
          'updated_at', play.updated_at
        )
        order by play.created_at desc
      )
      from public.plays as play
      where play.team_id = team.id
    ), '[]'::jsonb)
  )
  from public.teams as team
  where p_token is not null
    and team.share_token = p_token;
$$;

revoke all on function public.get_shared_library(uuid) from public;
grant execute on function public.get_shared_library(uuid) to anon, authenticated;

commit;
