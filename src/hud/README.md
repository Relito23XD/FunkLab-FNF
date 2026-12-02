# FunkLab HUD

Editor nativo independiente. `index.js` monta su interfaz en el mismo ShadowRoot que el adaptador `funk-editor`; no hay iframe, servidor, CDN ni llamadas a servicios de archivos. El tema gris, Tiny5 Duo y la navegación exterior existente se conservan.

## Archivos

- `model.js`: modelo v1, validación de proyectos, posiciones animadas y catálogo de shaders.
- `index.js`: selección de receptores/líneas, inspector, lienzo Canvas 2D, historial, archivos locales y diálogos de código. El modo Probar vuelve al tiempo 0 al detenerse para editar siempre las posiciones base. Al salir del editor se detiene el RAF.
- `shader-preview.js`: compilador WebGL1 para fragmentos compatibles con `#pragma header`, `bitmap`, `openfl_TextureCoordv`, `openfl_TextureSize`, `flixel_texture2D` e `iTime`. Caché máxima de 20 programas, una sola textura/buffer reutilizados. Los sprites filtrados tienen un máximo de 1024 px en su lado mayor durante la vista previa; las imágenes exportadas conservan su resolución original.
- `export.js`: Lua, conversión de imágenes a PNG y ZIP. JSZip se empaqueta localmente; no se carga el motor de Stages. El editor CodeMirror se comparte como script clásico y se carga solo al abrir código.
- `style.css`: paneles internos con scroll; en móvil se alternan Capas / Lienzo / Editar. El tamaño CSS del lienzo se ajusta sin cambiar sus coordenadas lógicas ni su proporción.

```sh
npm run build:hud  # regenera el script clásico versionado src/editors/hud.js
npm run test:hud   # modelo y ejecución Lua simulada con Fengari
npm test -- tests/hud.spec.js tests/editor-entry.spec.js
```

`npm run dev` y `npm run build` compilan HUD automáticamente. El build principal copia fuentes, estilos, bundle y recursos a `dist/`, con rutas relativas que también sirven en `file://`.

## Formato v1

Payload en el contenedor `.funklab` (cabecera `FUNKLAB/1`, editor `hud`), con `format: "funklab-hud"`, `version: 1`, `name`, `hudShader`, `notesShader` e `items`. Los elementos base tienen IDs estables (`note0`…`note7`, `healthBar`, `iconP1`, `iconP2`, `scoreTxt`, `timeBar`, `timeTxt`). Las imágenes tienen IDs `img_*`, un data URL local, cuadrícula, FPS y parámetros de movimiento. Los nombres de archivo no se usan como rutas ni como código. Los nombres visibles se escapan antes de insertarlos en el DOM.

- Máximo 150 elementos y 35 MB de datos de imagen codificados por proyecto (también al duplicar).
- Archivos de imagen de hasta 15 MB, máximo 8192 px por lado y 16 megapíxeles. PNG/JPEG/WebP; la animación exportable usa una hoja PNG uniforme, no GIF/WebP animado.
- Cuadrículas que dividan exactamente las dimensiones de la imagen, hasta 512 filas/columnas/frames; FPS enteros (interfaz 1–120). Frames consecutivos de izquierda a derecha, después la siguiente fila.
- Dimensiones lógicas de elementos 1–4096; las barras necesitan al menos 9 px para su borde. Posiciones y giros numéricos finitos, alfa 0–1, IDs nativos obligatorios y únicos; el importador elimina campos de movimiento inesperados en elementos nativos.
- Hasta 100 KB de código por shader. Archivos de proyecto de hasta 100 MB antes de validar esquema y límites de recursos.
- Importación atómica: una imagen o JSON inválido no reemplaza el proyecto. Historial de 30 snapshots con objetos separados y strings de recursos inmutables compartidos, en vez de serializar imágenes en cada movimiento.
- Se siguen leyendo JSON de HUD v1 anteriores; al faltar las opciones nuevas se conserva el modo de iconos fijos. No hay autoguardado ni almacenamiento remoto: descarga el .funklab antes de cerrar o recargar.

## Lua y motor de destino

Objetivo: **Psych Engine 0.7.3 / 1.0 con Lua y HScript**. El juego oficial actual (Funkin / V-Slice) no consume scripts Psych Lua. Se han consultado las APIs de `source/psychlua/FunkinLua.hx`, `source/objects/Bar.hx`, `source/objects/Note.hx` y `source/states/PlayState.hx` de ShadowMario/FNF-PsychEngine, tag 0.7.3, y la estructura de Bar en 1.0.

- `onCreatePost`: crea imágenes, carga hojas con `loadGraphic`/`addAnimation`, ordena imágenes y elementos nativos mediante `uiGroup`, o coloca las imágenes del plano de fondo antes de `noteGroup` e inicializa shaders. Las barras Psych modernas son grupos: se regeneran las tres superficies (`bg`, `leftBar`, `rightBar`) y sus clips a las dimensiones elegidas, sin dividir por el `frameWidth` vacío del grupo. Las barras siguen leyendo salud/tiempo del motor.
- `onUpdate` **y** `onUpdatePost`: posición, tamaño y visibilidad de receptores y objetos. En modo fijo, las actualizaciones normales del motor no devuelven los iconos a la barra de vida; en modo seguimiento se calcula su posición con la salud viva y las dimensiones/giro de la barra. El movimiento sinusoidal parte siempre de la posición base, nunca acumula desplazamientos. Los tamaños de iconos y receptores actualizan sus hitboxes.
- `onSpawnNote`: mapea mustPress + noteData al receptor correcto, aplica ancho, alto solo a notas no sustain y shader. No duplica alfa/giro: los copia el motor desde el receptor. Conserva la longitud de los sustains y adapta su flipY a downscroll.
- Shaders: Haxe asigna instancias directamente a receptores, sprites, hijos de barras o filtros de camHUD. Las notas generadas comparten la instancia de su receptor. Solo se anima `iTime` cuando el shader declara ese uniform. La cámara HUD filtra también notas e imágenes: sus efectos se componen con los individuales. Un shader individual tiene prioridad sobre el global de notas.

El diseño es fijo 1280 × 720 y deliberadamente sustituye las posiciones de preferencias de middlescroll/downscroll; la dirección de caída se edita por receptor/línea. Otros scripts, skins especiales, versiones/forks del motor o notas personalizadas pueden requerir ajustes. La vista previa genera notas de secuencia o aleatorias y vida sinusoidal, pero no incluye un chart real ni simula el motor de gameplay. La aproximación WebGL no implementa todas las extensiones de OpenFL; la opción de omitir validación es explícita y no significa que el código sea válido en el motor.

**Validación disponible:** tests de navegador de importación/exportación, hojas y reproducción, shaders válidos/erróneos, recuperación de fallos, navegación, tamaños móviles y gestos touch; apertura sin servidor de source y dist. Tests de modelo que ejecutan el Lua con Fengari y callbacks del motor simulados para comprobar que se restauran posiciones tras un cambio externo, el mapeo de líneas, sustains y movimiento sin deriva. **No se ha ejecutado el resultado en Psych Engine real.**

## Ampliación de disposición, prueba y código propio

`options` conserva `downscroll`, `middlescroll`, `hideOpponent`, `followIcons`, `previewPattern` (sequence/random) y `previewSpeed`. Los presets cambian posiciones/dirección de los receptores, sin borrar sus shaders o Lua. Los resets de líneas restablecen la geometría y conservan código; restablecer todo el HUD elimina las imágenes y código tras confirmar y se puede deshacer. El historial copia también las opciones, sin referencias mutables compartidas entre pasos.

`previewNotes` usa una secuencia o pseudoaleatoriedad determinista; el desplazamiento se calcula respecto a la posición del receptor, desde abajo en upscroll o desde arriba en downscroll. Las notas de prueba tienen colores por dirección. `healthAt` simula la variación de vida durante Probar. `displayItem` ubica los iconos sobre el límite de vida de la barra (incluido su giro); al desactivar seguimiento se guarda la posición visible para que no salten.

Cada elemento incluye `lua`; `hudLua` añade código global. El diálogo compartido permite importar `.lua` o `.frag`, aplicar un borrador, buscar y ajustar líneas. **Nunca ejecutamos Lua en el navegador.** El exportador instala cada script en un entorno Lua aislado (`loadstring/setfenv` en LuaJIT, `load` con entorno en Lua 5.3), con globals del motor disponibles, `target`, `lane`, `element` y `elements` por ID. Se despachan onCreatePost, onUpdate, onUpdatePost, onSpawnNote y eventos habituales de canción/beat/step/notas. Cambiar `element.x/y/angle/alpha` en onUpdate conserva los cambios en la configuración viva; un setProperty directo en onUpdate puede ser sobreescrito por el layout, así que usa `element` o onUpdatePost. El Lua global puede referirse a `elements.note0`, etc. Los errores de callbacks se informan en el motor, sin romper los otros scripts. Los valores de retorno de callbacks de usuario no cancelan eventos del motor.

Los ocho receptores conservan su orden lógico dentro del motor. Las barras, textos, iconos e imágenes del plano HUD se reordenan dentro de `uiGroup` según la lista; las imágenes de fondo van antes de `noteGroup`. Los botones de orden no se ocultan al hacer scroll por la lista. La lista representa el orden de dibujo: los últimos elementos se pintan delante, con las notas como grupo y las imágenes de fondo en un plano separado.

La vista WebGL usa recursos base incrustados en `preview-assets.js` para que no se contamine el canvas al abrir directamente el HTML. Si falla un efecto, se conserva la vista sin ese efecto y un indicador discreto abre un diálogo Diagnóstico con los detalles técnicos desplegables; no se inyectan errores de consola sobre el lienzo. El nuevo arte de Inicio es `public/fnf/hud-preview.svg`, una ilustración del HUD con recursos originales locales.
