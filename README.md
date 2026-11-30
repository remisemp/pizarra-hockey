# RinkLab · Pizarra táctica de hockey sobre patines

Aplicación web sin dependencias de compilación. Permite colocar fichas, dibujar recorridos, pases y disparos, grabar jugadas y reproducirlas. Las jugadas y la personalización del equipo local se guardan en `localStorage`.

La pista utiliza la identidad visual de HCCocentainta. La bola indica visualmente quién tiene la posesión, acompaña al poseedor cuando se mueve, viaja hasta el receptor en los pases y sale animada hacia portería en los disparos.

La interacción usa Pointer Events y está preparada para ratón, lápiz digital y pantallas táctiles. En móviles y tablets la pista bloquea el desplazamiento accidental mientras se dibuja o arrastra una ficha, amplía los objetivos táctiles y adapta la biblioteca a un panel deslizable.

En dispositivos táctiles colocados en horizontal, las herramientas se convierten en una barra flotante plegable. Se cierra automáticamente después de elegir una acción, puede fijarse abierta con la chincheta y se puede mover manteniendo pulsado su botón principal y arrastrando.

## Uso

Abre `index.html` directamente en un navegador moderno. Para servirla localmente desde PowerShell también puedes ejecutar:

```powershell
python -m http.server 8080 --directory pizarra-hockey
```

Después visita `http://localhost:8080`.

## Controles

- `1`: mover fichas sin trazo
- `2`: mover fichas dejando la estela de movimiento
- `3`: dibujar un pase
- `4`: dibujar un disparo
- `Ctrl+Z`: deshacer la última acción

Con la herramienta **Mover**, toca una ficha sin arrastrarla para asignarle la posesión. Al usar **Pase**, toca o arrastra hasta otra ficha para que la bola viaje y cambie de poseedor.

Las jugadas guardadas son locales al navegador y dispositivo utilizados.
