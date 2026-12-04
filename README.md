# FunkLab

Un espacio en español para Friday Night Funkin’, con cinco editores nativos: Personajes, Notas, Sprites, Stages y HUD.

## Abrir sin instalar nada

Descarga y descomprime **todo el proyecto** y abre `index.html`. Mantén `src/` y `public/` junto al HTML. También se puede abrir `dist/index.html` después de compilar, conservando todo su contenido.

Las páginas de `Editores Web FNF/` son las fuentes históricas: no se cargan dentro de la aplicación. Los editores utilizan componentes DOM con estilos aislados, no iframes. Los motores se cargan localmente. Stages conserva los catálogos y créditos opcionales de su versión original, que pueden descargar recursos de Internet al solicitarlos.

## Inicio e interfaz

- Inicio exclusivamente informativo: presenta la función y los formatos de cada editor y conserva sus ilustraciones de FNF. No tiene favoritos, filtros, historial ni botones de selección de herramientas.
- El menú pequeño es el acceso a los cinco editores; también hay búsqueda con Ctrl/Cmd + K.
- Diseño sencillo gris oscuro, sin panel lateral de navegación ni franjas superiores.
- **Tiny5 Duo** en textos, menús, controles y etiquetas de los lienzos. **Freckle Face** queda en el logotipo, títulos cortos de la portada/ayuda y el menú superior de editores, que conserva su estilo gris original. El código utiliza una fuente monoespaciada del sistema para facilitar su lectura. Ambas fuentes de la interfaz se sirven localmente; Tiny5 Duo está comprimida a WOFF2 (~83 KB).
- Botones, pestañas y barras de desplazamiento mayoritariamente grises. El azul claro queda como acento puntual en rangos, foco de teclado, insignias Erect, el icono de ampliar código y la acción Aplicar; el pulgar de desplazamiento solo se colorea al pasar el ratón. Icono de la web: una flecha sencilla de estilo FNF, con el mismo acento.
- Al entrar en cualquiera de los cinco editores aparece una barra de carga, también al volver a una sesión abierta. La primera entrada espera al motor (y al proyecto inicial de Stages); las siguientes muestran una transición breve sin recargar el editor.
- Sesiones en memoria: cambiar de editor o volver al inicio conserva los archivos abiertos. **Exporta antes de cerrar o recargar**. Stages conserva además el autoguardado IndexedDB de su versión original cuando el navegador lo permite; las demás herramientas mantienen sus sesiones en memoria.

## Android y controles táctiles

Los editores se reorganizan al ancho del teléfono, en lugar de mostrar una página de escritorio de 700 px:

- **Personajes:** botones para Lienzo, Personajes y Propiedades; arrastre táctil del personaje y línea de tiempo adaptada.
- **Notas:** paneles Piezas y Propiedades; seleccionar una pieza abre su inspector. El simulador dispone de cuatro teclas táctiles además del teclado físico.
- **Sprites:** paneles Fotogramas, Ajustes y Animación; importación desde el selector de archivos, controles de empaquetado y menús accesibles al tacto.
- **Stages:** conserva sus paneles inferiores táctiles de Capas, Editar, Escenario, Recursos, Exportar y Créditos.
- **HUD:** paneles inferiores Capas, Lienzo y Editar; arrastre y redimensionado táctil, campos numéricos y editor GLSL ampliado.
- Inputs de 16 px, controles más grandes, barras de herramientas reorganizadas y consideración de las áreas seguras de pantalla.

El inicio cabe en la ventana. Los paneles con muchas opciones, matrices o fotogramas tienen desplazamiento interno cuando lo necesitan. La adaptación se prueba en Chromium con viewport móvil, emulación táctil e `isMobile`; no equivale a probar cada modelo físico de Android.

## Editores

Se conservan los motores existentes:

- **Personajes:** 50 personajes, animaciones, offsets, iconos, escenario de referencia, importación, proyecto, JSON y mod ZIP.
- **Notas:** notas, splashes, variantes pixel, colores, tamaños, prueba de juego y exportación PNG/XML/ZIP.
- **Sprites:** importación PNG, PNG/XML y atlas; selección, clonación, orden, animación, empaquetado y exportaciones PNG/XML/ZIP, JSON y conversión de atlas Adobe Animate a FLA.

### Stages: mismo editor, interfaz gris

La pestaña **Stages** integra `Editor Stages Web.zip` de `main` sin iframe. Se conserva el editor completo: capas, imágenes y atlas, personajes, escenarios base, ajustes de cámara, animaciones, comportamientos, shaders, guardado/apertura `.funklab` (y lectura de `.psychstage` anterior) y exportación JSON/Lua/ZIP para Psych Engine.

El cambio de apariencia solo afecta al editor: paneles, botones, menús, bordes y tipografía. Las imágenes, los colores elegidos y los efectos de los escenarios no se desaturan. El inicio incluye una cuarta tarjeta informativa de Stages con arte local de FNF; los otros tres editores mantienen sus funciones. Se puede entrar también desde la búsqueda de herramientas.

Los campos de **Lua propio y shader propio (.frag)** de personajes y capas del escenario tienen un botón **Abrir editor ampliado**. El panel permite ver números de línea, colores de sintaxis, plegar bloques, buscar/reemplazar, ajustar líneas y cambiar el tamaño del código. Se edita un borrador con su propio deshacer: **Aplicar cambios** lo guarda en el proyecto y **Cancelar** lo descarta tras confirmar si hay cambios. La reproducción se pausa mientras se edita y se recupera al cerrar. El motor de código se carga solo cuando se abre el panel, también sin servidor; no se descarga ni arranca desde Inicio.

Código, procedencia y compilación del módulo: [`src/stages/README.md`](src/stages/README.md).

### HUD: notas, barras, iconos y capas

La pestaña **HUD** incorpora un editor independiente, sin iframe, con paneles de elementos y propiedades alrededor de un lienzo de **1280 × 720**. Usa los receptores e iconos base de FNF como referencia y conserva su sesión al cambiar de herramienta.

- Ocho receptores independientes o selección de las cuatro notas de **BF / oponente**. Mover una línea mantiene la separación de sus notas. Posición, tamaño, giro, opacidad, visibilidad y dirección downscroll por nota/línea; las notas de juego siguen sus receptores en la exportación, no se trata de un editor de charts.
- Barra de vida, barra de tiempo, iconos y textos con posición y tamaño editables. Las barras conservan sus valores vivos y los iconos conservan sus frames del motor, y se puede elegir entre seguir el límite de vida (también al cambiar ancho/alto de la barra) o quedarse fijos; arrastrar o editar X/Y de un icono desactiva el seguimiento.
- Imágenes PNG/JPEG/WebP por capas, orden, duplicación y eliminación. Animación de hojas PNG en cuadrícula uniforme con frames/FPS, y movimiento sinusoidal horizontal, vertical o de rotación sobre su posición base. Las imágenes pueden colocarse detrás de las notas o intercalarse con las barras, iconos y textos; las herramientas de orden permanecen visibles al pie del panel de capas.
- Shaders `.frag` OpenFL por elemento, para todas las notas o para la cámara HUD completa. Panel de código ampliado con sintaxis, búsqueda y ajuste de líneas; también admite **Lua propio por elemento/línea y global del HUD**, con callbacks aislados que solo se ejecutan dentro de Psych Engine. Compilación y vista previa local WebGL; `iTime` se anima con **Probar**. Hay una opción explícita para guardar sin validación si un shader necesita el motor o WebGL no está disponible. Un error de compilación no sustituye el código guardado por defecto.
- Arrastre, asa para cambiar tamaño, ajuste de cuadrícula, flechas (1 px) y Mayús + flechas (10 px), deshacer/rehacer de 30 pasos, guardado/apertura de proyecto `.funklab` y exportación ZIP con `scripts/funklab-hud.lua`, imágenes PNG, shaders, proyecto y guía de instalación. **Ver Lua** permite descargar una copia; editar esa copia no modifica el proyecto ni el Lua del ZIP.

**Destino de exportación: Psych Engine 0.7.3 / 1.0, con Lua y HScript. No funciona directamente en el juego oficial vanilla / V-Slice.** El script aplica las posiciones en `onCreatePost`, `onUpdate` y `onUpdatePost` para contrarrestar las recolocaciones habituales del motor, incluidos los iconos. Las notas nuevas reciben el tamaño y shader de su receptor; los sustains mantienen la longitud controlada por el motor. Copia `scripts/`, `images/` y `shaders/` a la raíz de tu mod. Evita otros scripts que también fuercen el HUD.

La prueba del HUD genera notas normales de secuencia o aleatorias, desde arriba o abajo según el receptor, con velocidad configurable; simula subidas y bajadas de vida. Incluye presets Normal, Downscroll, Middlescroll y Middle + Downscroll, ocultación de notas del oponente y resets de línea, de notas o de todo el HUD con deshacer.

El diseño es más compacto, con paneles y controles planos, Tiny5 Duo en el cuerpo y Freckle Face en encabezados puntuales. Las incidencias gráficas se consultan con **Diagnóstico → Detalles técnicos**, nunca como un bloque de consola sobre el lienzo. Los recursos base del HUD se incluyen como data URLs para evitar el canvas contaminado al usar WebGL en `file://`.

La previsualización es orientativa, no ejecuta un chart real ni el motor FNF; las skins y extensiones GLSL del motor pueden verse distintas. El diseño fijo sustituye las posiciones de middlescroll/downscroll de las preferencias: configura la dirección de cada línea en el editor. Para imágenes animadas usa una hoja PNG: GIF/WebP animado se exportaría como una imagen estática. **Los ZIP se verifican estructuralmente y el Lua se ejecuta con funciones del motor simuladas en pruebas; no se ha probado dentro de Psych Engine.** Prueba tu mod antes de distribuirlo.

Detalle de arquitectura, formatos y límites: [`src/hud/README.md`](src/hud/README.md).

## Espacio de trabajo

Los cinco editores ocupan todo el ancho de la ventana, sin los márgenes ni el marco redondeado de una página incrustada. La navegación y el pie son compactos al editar; Inicio conserva su composición centrada. Notas elimina el límite de ancho interno para aprovechar monitores grandes, reserva sitio real para los controles de proyecto y reduce espacios sobre la matriz. Sprites adapta sus paneles laterales al ancho disponible. Los paneles siguen desplazándose por dentro, sin scroll general ni escalado artificial de la interfaz.

Los cinco motores cargan una misma capa visual, `src/editor-theme.css`, al final de su Shadow DOM: superficies grises, bordes, radios de 7 px, controles de 32 px (38 px táctiles), campos, pestañas y selección. No se fuerzan diseños de paneles incompatibles: cada herramienta conserva su distribución, comandos y exportaciones. El estilo común solo afecta a la interfaz; no filtra lienzos, imágenes, colores de proyecto, badges Erect ni sintaxis del editor de código. La navegación exterior mantiene Freckle Face y el cuerpo usa Tiny5 Duo. Si falla la carga de esta hoja, se muestra el reintento normal del editor en vez de un espacio vacío.

`tests/editor-design.spec.js` verifica la igualdad de estilos computados entre los cinco motores, sus estados activos, controles táctiles y carga por `file://` en ambos HTML.

`tests/editor-space.spec.js` comprueba los cinco editores en 2560×1440, 1366×768, 1024×768, 390×844 y 844×390, además de ambos HTML por `file://`.

## Vista sencilla y opciones por tarea

La vista inicial prioriza el lienzo, una selección clara y las propiedades habituales. El botón **Vista sencilla / Vista completa**, junto a la navegación, permite desplegar las opciones en los cinco editores sin modificar el proyecto. Esta elección se conserva al cambiar de pestaña durante la sesión; recargar vuelve a la vista sencilla. Cada grupo también puede abrirse individualmente con clic, Enter o Espacio.

- **Personajes:** listas separadas de Animaciones y Personajes, en vez de dos catálogos apretados a la vez. Elegir un personaje vuelve a sus animaciones. Identidad y Transformación están abiertas; Cámara, ajustes de motor y referencia fantasma se consultan cuando hacen falta. Ctrl/Cmd+K muestra y enfoca la búsqueda del catálogo.
- **Sprites:** importar, preparar la hoja y probar son los pasos visibles. Nombres/separación, interpretación Adobe e iconos son grupos plegables. Seleccionar, clonar y nombrar animaciones están en Organizar selección; FLA y Estructura XML están en Más herramientas. La exportación principal sigue produciendo el mismo ZIP de PNG + XML.
- **Notas:** navegación principal más corta, con los dos tipos Pixel juntos en un menú. La matriz, Propiedades, Prueba y Atlas mantienen sus funciones.
- **Stages:** posición/tamaño y opciones habituales primero; scroll factor, cámara, apariencia, comportamientos vacíos, código y ajustes secundarios pueden desplegarse. Los datos, la exportación y el render no cambian.
- **HUD:** posición/tamaño y visibilidad primero; Lua, shaders y efectos globales en grupos propios. Restablecer notas y herramientas secundarias no compiten con Guardar, Probar y Exportar.

`src/editor-workflow.js` organiza los controles clásicos moviendo sus nodos originales (no los clona ni sustituye sus listeners). HUD renueva los grupos al cambiar la selección; las secciones React de Stages responden al mismo cambio de vista. Los menús admiten Escape y cierre al pulsar fuera. Los atajos de lienzo no interceptan la activación de los desplegables. Cambiar de vista no crea un paso de deshacer ni altera recursos, Lua o propiedades.

Las pruebas históricas de funciones usan Vista completa; `tests/editor-workflow.spec.js` añade rutas reales en la vista sencilla, incluyendo importación/duplicación/exportación de Sprites, edición de cámara, Lua de HUD, tipos Pixel, listas de personaje, móvil, teclado y ambos HTML sin servidor.

## Proyectos `.funklab` en los cinco editores

**Guardar proyecto** descarga un archivo `.funklab` con recursos y ajustes editables, identificado para su editor (Personajes, Notas, Sprites, Stages o HUD). Notas y Sprites disponen ahora de botones **Guardar .funklab / Abrir proyecto** junto a su barra de herramientas. Personajes conserva su botón Guardar y abre `.funklab` desde Archivo. Se conservan las exportaciones PNG/XML/JSON/Lua/ZIP/FLA para el juego: no son proyectos y no se cambian de extensión.

El contenedor tiene cabecera `FUNKLAB/1` y metadatos de versión/editor; no es simplemente renombrar un PNG o un ZIP. Incluye imágenes incrustadas, animaciones, propiedades y códigos propios según el editor. En Sprites se conservan además los recursos y matrices de Adobe Animate necesarios para reexportar FLA. Cada editor rechaza proyectos de otra herramienta sin vaciar el trabajo actual. HUD, Stages y Personajes siguen leyendo sus proyectos anteriores para migrarlos al guardar.

Es un formato de proyecto diseñado para abrirse en FunkLab, **no un sistema de cifrado o DRM**. No se puede garantizar que ninguna otra aplicación pueda interpretar sus datos. Los archivos son locales y no se suben a servicios externos. Máximo 150 MB por contenedor; los límites de recursos de cada editor siguen aplicándose. Guarda antes de cerrar o recargar.

## Rendimiento

- El inicio no descarga motores, catálogo ni recursos de los editores.
- El bootstrap del catálogo pasó de **74.960.721 a 736.665 bytes**: más de un 99% menos para ese archivo, no para el conjunto de todos los recursos.
- Los 50 recursos de imagen del catálogo están separados en `src/editors/resources/`; se solicita únicamente el atlas que necesita el personaje elegido. El catálogo sigue completo.
- Los atlas se convierten a URLs Blob reutilizables. Los scripts temporales y sus datos base64 se liberan tras cargarlos; el motor limita los atlas decodificados inactivos.
- Los bucles de animación de los editores se suspenden al salir de su pestaña y se reanudan al volver. Al abrir Stages, las otras sesiones quedan desconectadas del documento y sus callbacks no ejecutan el dibujo de fondo; no se altera la música elegida.
- Las miniaturas animadas y la vista de lluvia de Stages se detienen fuera de pantalla, al salir del editor y mientras se manipula el lienzo. Cuando están visibles se actualizan a un máximo de 24 FPS para dar prioridad al escenario.
- Stages agrupa los movimientos por fotograma, conserva la última posición al soltar y reutiliza las capas estáticas a ambos lados de la selección. La caché tiene un límite de 48 MiB y se desactiva para mezclas especiales, lluvia, shaders personalizados y durante la reproducción.
- Durante una manipulación en modo Nítido, Stages utiliza temporalmente el presupuesto del modo Fluido (DPR máximo 1,5). Al soltar se restaura el modo elegido. No cambia el proyecto, los archivos exportados ni la calidad final.
- Se mantienen los scripts clásicos y las rutas relativas para funcionar con `file://`, sin depender de un backend.

## Música de fondo

El tema del reproductor global sigue siendo **`EditorMusic.mp3`**, tomado de `main` e incluido en la carpeta principal del proyecto. La compilación lo copia a `dist/EditorMusic.mp3`.

El botón **Música** muestra un panel mínimo: reproducción/pausa, una barra de volumen y su porcentaje. El tema se repite automáticamente. Cerrar el panel o cambiar de editor no interrumpe la canción. El volumen se conserva en este navegador si localStorage está disponible.

El panel global no tiene YouTube, enlaces externos, selector de archivos ni otras pistas. La sección de créditos interna de Stages conserva su reproductor original y se detiene al salir de esa herramienta. Funciona también al abrir el HTML directamente y sin conexión. El archivo solo se carga al pulsar reproducir por primera vez; no se fuerza autoplay, para respetar las restricciones de Android y otros navegadores.

## Importación Adobe Animate (Sprites / XML)

Selecciona juntos `Animation.json`, `spritemap1.json` y su PNG (incluye también las demás spritemaps si existen). Se admiten matrices M3D en objeto o array y MX de BetterTextureAtlas.

El modo **Matrices del JSON (estándar)** compone las transformaciones de padres e hijos. `BM.POS` es una posición local del bitmap dentro de su instancia SI, igual que en el [renderer de referencia de Starling para Adobe Animate](https://github.com/Gamua/Starling-Extension-Adobe-Animate/blob/master/src/starling/extensions/animate/Symbol.as). No se confunde con `ASI.POS`, ni se resta `TRP` como otro desplazamiento de cada dibujo.

En **Ajustes del sprite → Bitmaps de Adobe (SI.BM)** también está disponible **Atlas prerenderizado (primera pose)** para PNG cuyas piezas ya incluyen la escala/giro de su primera aparición. Este modo elimina esa base de cada bitmap, pero conserva los cambios relativos de escala, giro, reflexión y posición de las poses siguientes. Solo afecta a bitmaps SI.BM; los símbolos anidados y ASI mantienen sus matrices. No se activa por el nombre del personaje, las dimensiones del PNG ni la versión del exportador: el JSON no declara si el raster se ha transformado previamente.

Se puede elegir el modo antes de importar o cambiarlo después. En este último caso se pide confirmación y se regeneran únicamente los fotogramas del último atlas Adobe, sin duplicarlos ni borrar otras imágenes importadas. Los cambios manuales de esos fotogramas se pierden al regenerarlos. Se conservan los datos originales en memoria para poder volver al modo estándar sin acumular transformaciones.

Los timelines con cambios de transformación o varias instancias se renderizan completos, manteniendo su duración y modos de reproducción. Solo se desenvuelve un contenedor estático de un fotograma sin efectos, para ofrecer las animaciones de su símbolo hijo. La exportación FLA utiliza la misma geometría y el mismo modo que la previsualización y el PNG/XML Sparrow.

Las pruebas incluyen el atlas PNG de DJ proporcionado por el usuario, sus 19 regiones y una reproducción compacta de su timeline de 14 fotogramas a 24 FPS. Se verifican ambos modos, la regeneración reversible, los tamaños de píxel, las matrices y el origen común de la exportación Sparrow. Un atlas sintético permite comprobar también el color y la transparencia de píxeles concretos. La elección del modo prerenderizado no sustituye la comparación con una reproducción de referencia del proyecto Animate original.

## Diseño Studio

Inicio utiliza una cabecera editorial y una galería asimétrica: Personajes ocupa la tarjeta principal y los otros cuatro editores se presentan con imagen y explicación. Sigue siendo informativo; la navegación superior abre los editores. Se conservan las ilustraciones originales.

Notas presenta una galería de piezas agrupadas por estado, con cuatro carriles, navegación de modos independiente y un inspector de previsualización grande. La galería se desplaza internamente: todas las piezas, paletas y tamaños de fila siguen disponibles, también al cambiar a splash o pixel.

Stages separa la navegación del proyecto, el explorador y el inspector. Las herramientas de cámara y la reproducción están acopladas fuera del lienzo tanto en escritorio como en móvil, sin tapar los recursos. En móvil, los paneles conservan su expansión y las herramientas de cámara vuelven al cerrar la hoja. Los prefijos numéricos decorativos de los títulos se han eliminado; se mantienen los contadores de piezas y fotogramas.

Los cinco espacios comparten una composición de tarjetas independientes: barra de proyecto, biblioteca o capas, lienzo amplio e inspector. Las superficies grises, listas, campos, pestañas y acciones principales usan la misma jerarquía visual. Las herramientas se mantienen en sus motores nativos, sin iframes ni filtros sobre los dibujos. La vista sencilla/completa sigue disponible sin descartar cambios.

En pantallas estrechas los paneles se alternan mediante pestañas táctiles; el documento no se desplaza y las listas largas tienen scroll interno. Los estilos Studio se cargan también al abrir `index.html` o `dist/index.html` directamente. En Personajes, la entrada espera al atlas inicial para impedir que la carga sobrescriba una edición temprana.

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

Publica `dist/` en un alojamiento estático, incluida una subcarpeta. Los archivos de edición se procesan en el navegador. No hay API de archivos, cuentas ni servicios externos. La música global también se sirve desde el propio proyecto; los catálogos y créditos opcionales de Stages mantienen sus fuentes originales.

## Pruebas

```bash
npx playwright install chromium
npm run build
npm test
npm run test:stages
npm run test:hud
```

Se verifican: inicio informativo, varias resoluciones sin scroll general, búsqueda, carga diferida del atlas, catálogo completo, persistencia de sesiones, importación PNG, exportaciones JSON y ZIP, apertura directa de ambos HTML, tipografía, paneles Android, teclas táctiles y controles de música. Define `CHROMIUM_PATH` para usar un Chromium instalado.

## Mantenimiento

- `src/main.js`: inicio y navegación.
- `src/native-editors.js`: contexto DOM, fuentes, recursos diferidos y sesiones.
- `src/editor-theme.css`: base compartida de controles y paneles de los cinco editores.
- `src/studio-design.css`: composición Studio de los cinco espacios y sus adaptaciones táctiles.
- `src/studio-home.css`: cabecera y galería informativa de Inicio.
- `src/editor-workflow.js`: agrupación por tareas y cambio entre vista sencilla/completa.
- `src/project-file.js`: contenedor `.funklab`, serialización de recursos y validación de editor/versión.
- `src/project-bridges.js`: adaptadores de proyecto dentro de los motores aislados de Notas y Sprites.
- `src/editor-mobile.css`: presentación táctil de los tres editores.
- `src/music.js`: reproductor opcional y audio local.
- `src/stages/`: editor de stages original, tema gris y adaptador de montaje.
- `src/hud/`: modelo, lienzo, exportador Psych Lua/ZIP y vista previa GLSL del HUD.
- `vite.hud.config.js`: genera `src/editors/hud.js` como script clásico diferido (se recompila en `dev` y `build`).
- `vite.stages.config.js`: genera el módulo clásico y sus estilos aislados.
- `src/editors/{character,notes,sprites}.js`: controles y motores migrados.

`scripts/migrate-editors.py` documenta la extracción inicial de los HTML históricos (Python y Pillow). Después de una nueva extracción, ejecuta `python3 scripts/split-catalog.py` para repartir los atlas. No se ejecutan durante desarrollo o compilación; no hace falta regenerarlos al modificar el diseño.

Licencias de fuentes: `public/fonts/`. Avisos de terceros conservados en los motores. Procedencia de los sprites: `public/fnf/ATTRIBUTION.md`.
