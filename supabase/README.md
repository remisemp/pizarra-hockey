# Configuración de Supabase para RinkLab

## 1. Crear la estructura

Abre **SQL Editor** en Supabase, crea una consulta nueva, pega el contenido completo de `setup.sql` y pulsa **Run**.

El script crea:

- `teams`: equipos disponibles.
- `team_members`: usuarios y roles (`admin`, `editor`, `viewer`).
- `plays`: jugadas compartidas, con el contenido completo en `payload` JSONB.
- Políticas RLS para que solo los miembros de HCCocentainta accedan a su biblioteca.

## 2. Crear el primer usuario

En **Authentication → Users**, usa **Add user** para crear o invitar al administrador.

Después ejecuta en SQL Editor, sustituyendo el correo:

```sql
insert into public.team_members (team_id, user_id, role)
select team.id, app_user.id, 'admin'
from public.teams as team
cross join auth.users as app_user
where team.slug = 'hccocentainta'
  and lower(app_user.email) = lower('TU_CORREO@EJEMPLO.COM')
on conflict (team_id, user_id) do update set role = excluded.role;
```

Comprueba que se creó la membresía:

```sql
select team.name, app_user.email, member.role
from public.team_members as member
join public.teams as team on team.id = member.team_id
join auth.users as app_user on app_user.id = member.user_id;
```

## 3. Configurar la URL de autenticación

En **Authentication → URL Configuration**:

- Site URL: `https://remisemp.github.io/pizarra-hockey/`
- Redirect URLs: añade `https://remisemp.github.io/pizarra-hockey/**`

## 4. Datos necesarios para conectar RinkLab

Desde **Connect** o **Settings → API Keys**, copia únicamente:

- Project URL: `https://...supabase.co`
- Publishable key: `sb_publishable_...`

No compartas la contraseña de la base de datos ni ninguna clave `sb_secret_...`.


## 5. Enlace de solo lectura para jugadores (opcional)

Ejecuta en **SQL Editor** el contenido completo de `share-link.sql` (después de `setup.sql`; se puede repetir sin problema). Añade `teams.share_token` y la función `get_shared_library(token)`, el único acceso que tienen los usuarios anónimos: no pueden leer las tablas directamente, solo recibir las jugadas si presentan un token válido. Solo los administradores pueden crear o desactivar el token (política `admins update team`).

Después, un administrador genera el enlace desde la app en **Conectar → Enlace para jugadores**.

## 6. Enlaces de jugadas sueltas (opcional)

Ejecuta `share-play.sql` en **SQL Editor** (idempotente). Añade `plays.share_token` y la función `get_shared_play(token)`, que devuelve únicamente la jugada de ese token. Administradores y editores pueden crear o quitar el token desde el menú **⋯** de cada jugada.
