# RinkLab · Pizarra táctica de hockey sobre patines

Aplicación web sin dependencias de compilación. Permite colocar fichas, dibujar recorridos, pases y disparos, grabar jugadas y reproducirlas. La personalización del equipo se guarda localmente y las jugadas pueden sincronizarse con la biblioteca compartida de HCCocentainta en Supabase.

La pista utiliza la identidad visual de HCCocentainta. La bola indica visualmente quién tiene la posesión, acompaña al poseedor cuando se mueve, viaja hasta el receptor en los pases y sale animada hacia portería en los disparos.

La interacción usa Pointer Events y está preparada para ratón, lápiz digital y pantallas táctiles. En móviles y tablets la pista bloquea el desplazamiento accidental mientras se dibuja o arrastra una ficha, amplía los objetivos táctiles y adapta la biblioteca a un panel deslizable.

En dispositivos táctiles colocados en horizontal, las herramientas se convierten en una barra flotante plegable. Se cierra automáticamente después de elegir una acción, puede fijarse abierta con la chincheta y se puede mover manteniendo pulsado su botón principal y arrastrando.

## Uso

Abre `index.html` directamente en un navegador moderno. Para servirla localmente desde PowerShell también puedes ejecutar:

```powershell
python -m http.server 8080 --directory pizarra-hockey
```

Después visita `http://localhost:8080`.

## Instalación y uso sin conexión (PWA)

Servida por HTTPS (o `localhost`), la aplicación registra un service worker que guarda en caché todos sus archivos: tras la primera carga se abre y funciona sin conexión, y puede instalarse en la pantalla de inicio del móvil o la tablet. Las jugadas grabadas sin red quedan en el dispositivo y se suben a la biblioteca al recuperar la conexión. Al publicar una versión nueva, se aplica en la siguiente apertura; para forzar el refresco de la caché, cambia `CACHE` en `sw.js`. Abrir `index.html` con `file://` no activa el modo sin conexión.

## Controles

- `1`: mover fichas sin trazo
- `2`: mover fichas dejando la estela de movimiento
- `3`: dibujar un pase
- `4`: dibujar un disparo
- `Ctrl+Z`: deshacer la última acción

Con la herramienta **Mover**, toca una ficha sin arrastrarla para asignarle la posesión. Al usar **Pase**, toca o arrastra hasta otra ficha para que la bola viaje y cambie de poseedor.

## Biblioteca compartida

Pulsa **Conectar** e inicia sesión con un miembro de HCCocentainta. Al conectar por primera vez, las jugadas que ya existan en el dispositivo se suben a la biblioteca y pasan a estar disponibles desde el móvil, la tablet o cualquier otro equipo.

La aplicación mantiene además una copia local para que sea posible seguir trabajando temporalmente sin conexión. Las nuevas jugadas pendientes se sincronizan cuando vuelve a haber conexión. Los perfiles disponibles son:

- **Administrador**: crea, consulta y elimina cualquier jugada.
- **Editor**: crea jugadas y elimina las que ha creado.
- **Solo lectura**: consulta y reproduce la biblioteca, pero sus nuevas grabaciones permanecen locales.

### Enlace para jugadores (sin cuenta)

Un **administrador** puede crear desde **Conectar → Enlace para jugadores** un enlace que se comparte por WhatsApp. Quien lo abra entra en *modo jugador*: ve y reproduce todas las jugadas del equipo, sin cuenta y sin poder grabar, borrar ni modificar nada. La biblioteca se guarda en el dispositivo y sigue disponible sin conexión; al abrir la app con red se actualiza sola. Si el administrador desactiva el enlace, deja de funcionar al instante y puede crear uno nuevo. Requiere ejecutar `supabase/share-link.sql` una vez.

### Editar y compartir jugadas sueltas

Cada jugada tiene un menú **⋯** con estas acciones:

- **Renombrar**.
- **Regrabar y reemplazar**: carga el estado inicial de la jugada, graba de nuevo y sustituye la original (conserva su identificador y su enlace).
- **Compartir enlace de esta jugada**: genera un enlace propio (`?play=...`) que muestra y reproduce solo esa jugada, sin cuenta. Quien lo abre la recibe en *modo jugador* y la mantiene en su dispositivo. **Dejar de compartir** lo revoca. Requiere ejecutar `supabase/share-play.sql` una vez.
- **Eliminar** (con confirmación).

Si se edita sin conexión, la jugada queda marcada como «Cambios sin subir» y se envía al sincronizar. Si dos personas editan la misma jugada, prevalece el último cambio enviado.

La configuración inicial y el SQL de la base de datos están documentados en [`supabase/README.md`](supabase/README.md). La web solo contiene la clave pública de Supabase; nunca debe añadirse al repositorio una clave secreta.

### Miembros del equipo

Los administradores gestionan miembros y roles desde **Conectar → Miembros del equipo**, y cada persona puede crear su cuenta desde **Conectar → Crear cuenta**. Requiere ejecutar `supabase/members.sql` y activar el registro en Supabase (ver `supabase/README.md`, sección 7).
