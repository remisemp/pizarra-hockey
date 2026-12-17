-- RinkLab / HCCocentainta
-- Enlace de solo lectura para UNA jugada concreta (sin cuenta).
-- Ejecutar una sola vez desde Supabase > SQL Editor, después de setup.sql. Es idempotente.
--
-- Cada jugada puede tener su propio token (plays.share_token). Quien lo tenga recibe solo esa
-- jugada mediante get_shared_play(token); el rol anónimo no accede a ninguna tabla.
-- Crear o quitar el token lo pueden hacer administradores y editores (política "editors update plays").

begin;

alter table public.plays add column if not exists share_token uuid;

create unique index if not exists plays_share_token_key
  on public.plays (share_token)
  where share_token is not null;

grant update (share_token) on public.plays to authenticated;

create or replace function public.get_shared_play(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'team', team.name,
    'plays', jsonb_build_array(
      jsonb_build_object(
        'id', play.id,
        'name', play.name,
        'duration_ms', play.duration_ms,
        'payload', play.payload,
        'created_at', play.created_at,
        'updated_at', play.updated_at
      )
    )
  )
  from public.plays as play
  join public.teams as team on team.id = play.team_id
  where p_token is not null
    and play.share_token = p_token;
$$;

revoke all on function public.get_shared_play(uuid) from public;
grant execute on function public.get_shared_play(uuid) to anon, authenticated;

commit;
