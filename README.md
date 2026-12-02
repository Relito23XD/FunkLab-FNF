# FunkLab

Un espacio en español para Friday Night Funkin’, con tres editores nativos: Personajes, Notas y Sprites.

## Abrir sin instalar nada

Descarga y descomprime **todo el proyecto** y abre `index.html`. Mantén `src/` y `public/` junto al HTML. También se puede abrir `dist/index.html` después de compilar, conservando todo su contenido.

Las páginas de `Editores Web FNF/` son las fuentes históricas: no se cargan dentro de la aplicación. Los editores utilizan componentes DOM con estilos aislados, no iframes. La única integración con iframe es el reproductor opcional de YouTube, que se crea cuando el usuario pide reproducir música.

## Inicio e interfaz

- Inicio exclusivamente informativo: presenta la función y los formatos de cada editor y conserva sus ilustraciones de FNF. No tiene favoritos, filtros, historial ni botones de selección de herramientas.
- El menú pequeño es el acceso a los tres editores; también hay búsqueda con Ctrl/Cmd + K.
- Diseño sencillo gris oscuro, sin panel lateral de navegación ni franjas superiores.
- Freckle Face en toda la interfaz, incluidos controles, menús, ayuda y etiquetas de los lienzos. La fuente y las ilustraciones se sirven localmente.
- Sesiones en memoria: cambiar de editor o volver al inicio conserva los archivos abiertos. **Exporta antes de cerrar o recargar**; no hay guardado permanente automático.

## Android y controles táctiles

Los editores se reorganizan al ancho del teléfono, en lugar de mostrar una página de escritorio de 700 px:

- **Personajes:** botones para Lienzo, Personajes y Propiedades; arrastre táctil del personaje y línea de tiempo adaptada.
- **Notas:** paneles Piezas y Propiedades; seleccionar una pieza abre su inspector. El simulador dispone de cuatro teclas táctiles además del teclado físico.
- **Sprites:** paneles Fotogramas, Ajustes y Animación; importación desde el selector de archivos, controles de empaquetado y menús accesibles al tacto.
- Inputs de 16 px, controles más grandes, barras de herramientas reorganizadas y consideración de las áreas seguras de pantalla.

El inicio cabe en la ventana. Los paneles con muchas opciones, matrices o fotogramas tienen desplazamiento interno cuando lo necesitan. La adaptación se prueba en Chromium con viewport móvil, emulación táctil e `isMobile`; no equivale a probar cada modelo físico de Android.

## Editores

Se conservan los motores existentes:

- **Personajes:** 50 personajes, animaciones, offsets, iconos, escenario de referencia, importación, proyecto, JSON y mod ZIP.
- **Notas:** notas, splashes, variantes pixel, colores, tamaños, prueba de juego y exportación PNG/XML/ZIP.
- **Sprites:** importación PNG, PNG/XML y atlas; selección, clonación, orden, animación, empaquetado y exportaciones PNG/XML/ZIP, JSON y conversión de atlas Adobe Animate a FLA.

## Rendimiento

- El inicio no descarga motores, catálogo ni recursos de los editores.
- El bootstrap del catálogo pasó de **74.960.721 a 736.665 bytes**: más de un 99% menos para ese archivo, no para el conjunto de todos los recursos.
- Los 50 recursos de imagen del catálogo están separados en `src/editors/resources/`; se solicita únicamente el atlas que necesita el personaje elegido. El catálogo sigue completo.
- Los atlas se convierten a URLs Blob reutilizables. Los scripts temporales y sus datos base64 se liberan tras cargarlos; el motor limita los atlas decodificados inactivos.
- Los bucles de animación de los editores se suspenden al salir de su pestaña y se reanudan al volver.
- Se mantienen los scripts clásicos y las rutas relativas para funcionar con `file://`, sin depender de un backend.

## Música de fondo

El botón **Música** abre los controles de la canción solicitada:

https://www.youtube.com/watch?v=rjJhvb3P8ic

Incluye reproducción/pausa, repetición y volumen persistente. No se hacen solicitudes a YouTube antes de que el usuario pulse reproducir. El vídeo permanece visible durante la reproducción; cerrar sus controles o dejar la web en segundo plano lo pausa. Se utiliza el reproductor oficial, no una extracción ni una copia del audio.

YouTube necesita internet y puede impedir la reproducción por permisos del vídeo, políticas del navegador, bloqueadores, origen `file://` u otras restricciones. Se muestran mensajes de error y el enlace original. Como alternativa, se puede seleccionar un archivo de audio propio: se reproduce localmente, en bucle y con el mismo volumen, también sin conexión. El navegador necesita una interacción para iniciar audio; no se fuerza autoplay. Las pruebas automatizadas verifican la integración con una API de YouTube simulada, no la disponibilidad real del vídeo en cada país o dispositivo.

## Desarrollo y publicación

```bash
npm ci
npm run dev
```

El servidor escucha en `0.0.0.0:5173` y admite hosts de vista previa.

```bash
npm run build
npm run preview
```

Publica `dist/` en un alojamiento estático, incluida una subcarpeta. Los archivos de edición se procesan en el navegador. No hay API de archivos ni cuentas; la música de YouTube es el único servicio externo opcional.

## Pruebas

```bash
npx playwright install chromium
npm run build
npm test
```

Se verifican: inicio informativo, varias resoluciones sin scroll general, búsqueda, carga diferida del atlas, catálogo completo, persistencia de sesiones, importación PNG, exportaciones JSON y ZIP, apertura directa de ambos HTML, tipografía, paneles Android, teclas táctiles y controles de música. Define `CHROMIUM_PATH` para usar un Chromium instalado.

## Mantenimiento

- `src/main.js`: inicio y navegación.
- `src/native-editors.js`: contexto DOM, fuentes, recursos diferidos y sesiones.
- `src/editor-mobile.css`: presentación táctil de los tres editores.
- `src/music.js`: reproductor opcional y audio local.
- `src/editors/{character,notes,sprites}.js`: controles y motores migrados.

`scripts/migrate-editors.py` documenta la extracción inicial de los HTML históricos (Python y Pillow). Después de una nueva extracción, ejecuta `python3 scripts/split-catalog.py` para repartir los atlas. No se ejecutan durante desarrollo o compilación; no hace falta regenerarlos al modificar el diseño.

Licencias de fuentes: `public/fonts/`. Avisos de terceros conservados en los motores. Procedencia de los sprites: `public/fnf/ATTRIBUTION.md`.
