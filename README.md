# FunkLab

Un espacio en español para Friday Night Funkin’, con cuatro editores nativos: Personajes, Notas, Sprites y Stages.

## Abrir sin instalar nada

Descarga y descomprime **todo el proyecto** y abre `index.html`. Mantén `src/` y `public/` junto al HTML. También se puede abrir `dist/index.html` después de compilar, conservando todo su contenido.

Las páginas de `Editores Web FNF/` son las fuentes históricas: no se cargan dentro de la aplicación. Los editores utilizan componentes DOM con estilos aislados, no iframes. Los motores se cargan localmente. Stages conserva los catálogos opcionales de su versión original, que pueden descargar recursos de Internet al solicitarlos.

## Funkfiles

La pestaña **Funkfiles** reúne 27 MIDIs y 22 archivos FLA del catálogo incluido: búsqueda por nombre/semana, descargas, actualización manual desde GitHub y vista previa MIDI sintetizada con pausa, posición, volumen y silenciamiento de pistas. No sustituye a los cuatro editores. Sus descargas y escucha requieren Internet; el catálogo se puede consultar sin conexión. Al pulsar Escuchar se pausa inmediatamente la música de fondo; el botón de pausa del MIDI también funciona durante la carga y no deja que una respuesta tardía lo reproduzca por su cuenta.

FunkLab se mantiene únicamente como **versión web**, tanto servida en un navegador como abierta directamente desde `index.html`. No incluye una edición de PC, ejecutables, generadores de EXE ni dependencias de Electron.

## Colores de Notas y splashes: Psych, P-Slice y forks

En **Notas**, abre **Paleta RGB** en cada dirección y cambia **Principal, Luz y Sombra**. Notas y splashes comparten la paleta normal; las variantes pixel comparten otra paleta independiente.

### Lua RGB · Auto

**Ajustes de matriz → Descargar Lua RGB**, o **Atlas y exportación → Lua RGB · Auto**, descarga `NOTE_assets-NOMBRE-rgb.lua`. Ya no filtra por número/nombre de versión: detecta las propiedades RGB de Psych, P-Slice y forks con la misma API, y prueba tanto `states.PlayState` como `PlayState`.

Necesita una skin en canales R/G/B, shaders activos y **Disable Note RGB desactivado**. Configura notas, sustains, receptores pulsados/de acierto y splashes; conserva la flecha estática, las piezas **Normal**, los splashes horneados y los tipos de nota especiales. No modifica preferencias globales. Si el motor solo tiene HSV u otra API, muestra un aviso que indica usar el ZIP compatible, sin escribir propiedades RGB inexistentes. En escenas sin notas/receptores iniciales espera a que se creen.

La opción **Lua RGB en ZIP** sigue siendo opcional, desactivada inicialmente, y se guarda con el proyecto `.funklab`. La exportación normal de imágenes no cambia sus canales ni formatos.

### ZIP compatible · colores en PNG + Lua

Si no funciona el Lua RGB o usas un Psych antiguo/HSV, pulsa **ZIP compatible**, desde Ajustes de matriz o Atlas. Descarga `NOTE_assets-NOMBRE-compatible.zip` con:

- **PNG ya coloreados** con el cálculo RGB de la vista previa: no aproxima los tres canales con un solo color/HSV. Incluye notas, sustains y splashes normales y pixel, con nombres `-colors` separados de las hojas originales.
- XML Sparrow, JSON de splash con `allowRGB: false`, hojas pixel principal y `ENDS`, y la licencia original. Los prefijos de animación existentes son compatibles con las versiones de Psych revisadas.
- Un **Lua cargador** en `scripts/` que selecciona esas texturas, evita un segundo tinte RGB/HSV en los sprites normales y deja intactas las notas especiales. Las imágenes contienen los colores: el Lua por sí solo **no** basta. No requiere shaders ni cambia `ClientPrefs`.
- `LEEME-COMPATIBLE.txt` con instalación por canción, global y manual.

**Instalación:** copia `images/` a `mods/TU_MOD/`. Para **una canción**, mueve el Lua desde `scripts/` a `mods/TU_MOD/data/NOMBRE-CANCION/`, junto al chart. Para **todo el mod**, deja `scripts/` dentro de `mods/TU_MOD/`. No dupliques el archivo ni lo combines con el Lua RGB nativo o con versiones viejas. Otros scripts que cambien texturas pueden entrar en conflicto.

El cargador se basa en las APIs revisadas de **Psych 0.6.3 (HSV), Psych 0.7.3 / 1.0.4 (RGB) y P-Slice master**. Detecta clases y propiedades, no etiquetas de versión. **No existe un Lua universal:** un motor que no admita Lua o cambie estas APIs necesitará instalar/adaptar los PNG/XML manualmente a sus rutas y formatos. Para la instalación manual en motores RGB hay que desactivar su tinte; en HSV debe usarse HSV neutro. El README del ZIP explica las rutas de cada hoja. No se afirma compatibilidad automática con todos los motores FNF.

Implementación: `src/notes-psych-lua.js` y el exportador nativo de `src/editors/notes.js`, también disponibles al abrir fuente/dist con `file://`. Se revisaron [Psych 0.6.3](https://github.com/ShadowMario/FNF-PsychEngine/tree/0.6.3/source), [Psych 0.7.3](https://github.com/ShadowMario/FNF-PsychEngine/tree/0.7.3/source/objects), [Psych 1.0.4](https://github.com/ShadowMario/FNF-PsychEngine/tree/1.0.4/source/objects) y [P-Slice](https://github.com/Psych-Slice/P-Slice/tree/master/source/objects). `npm run test:notes-lua` ejecuta los dos Lua en Fengari con APIs de propiedades simuladas (RGB, HSV, clases con/sin paquete, pixel, receptores tardíos, forks con otro nombre y errores). Las pruebas de navegador comparan los píxeles de las notas y splashes exportados con el cálculo de los tres canales, comprueban las descargas/ZIP reales y verifican que exportar colores horneados no modifique los atlas originales. Esto **no sustituye probar el juego completo** ni todos sus forks.

## Inicio e interfaz

La capa visual `src/space-studio.css` adapta las referencias de estudio a **gris espacial**: paneles oscuros con esquinas de 20 px (14 px en móvil), marcos grises, barras de proyecto diferenciadas y controles redondeados. Se comparte con los cuatro editores y Funkfiles, incluso al abrir `index.html` directamente. Es solo estética: conserva las fuentes Tiny5 Duo/Freckle Face, las ilustraciones, la disposición de paneles, los motores y los formatos de importación/exportación. Los scrollbars siguen grises en todos sus estados.

- Inicio exclusivamente informativo: presenta la función y los formatos de cada editor y conserva sus ilustraciones de FNF. No tiene favoritos, filtros, historial ni botones de selección de herramientas.
- El menú pequeño es el acceso a los cuatro editores; también hay búsqueda con Ctrl/Cmd + K.
- Diseño sencillo gris oscuro, sin panel lateral de navegación ni franjas superiores.
- **Tiny5 Duo** en textos, menús, controles y etiquetas de los lienzos. **Freckle Face** queda en el logotipo y el menú superior de editores, que conserva su estilo gris original. El código utiliza una fuente monoespaciada del sistema para facilitar su lectura. Ambas fuentes de la interfaz se sirven localmente; Tiny5 Duo está comprimida a WOFF2 (~83 KB).
- Botones y pestañas mayoritariamente grises. El azul queda como acento puntual en Exportar y Aplicar, en rangos, foco de teclado, insignias Erect, y el icono de ampliar código; las barras de desplazamiento son grises también al pasar el ratón. Icono de la web: una flecha sencilla de estilo FNF, con el mismo acento.
- Al entrar en cualquiera de los cuatro editores aparece una barra de carga, también al volver a una sesión abierta. La primera entrada espera al motor (y al proyecto inicial de Stages); las siguientes muestran una transición breve sin recargar el editor.
- Sesiones en memoria: cambiar de editor o volver al inicio conserva los archivos abiertos. **Exporta antes de cerrar o recargar**. Stages conserva además el autoguardado IndexedDB de su versión original cuando el navegador lo permite; las demás herramientas mantienen sus sesiones en memoria.

## Android y controles táctiles

Los editores se reorganizan al ancho del teléfono, en lugar de mostrar una página de escritorio de 700 px:

- **Personajes:** botones para Lienzo, Personajes y Propiedades; arrastre táctil del personaje y línea de tiempo adaptada.
- **Notas:** paneles Piezas y Propiedades; seleccionar una pieza abre su inspector. El simulador dispone de cuatro teclas táctiles además del teclado físico.
- **Sprites:** paneles Fotogramas, Ajustes y Animación; importación desde el selector de archivos, controles de empaquetado y menús accesibles al tacto.
- **Stages:** conserva sus paneles inferiores táctiles de Capas, Editar, Escenario, Recursos, Exportar.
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

## Espacio de trabajo

Los cuatro editores ocupan todo el ancho de la ventana, sin los márgenes ni el marco redondeado de una página incrustada. La navegación y el pie son compactos al editar; Inicio conserva su composición centrada. Notas elimina el límite de ancho interno para aprovechar monitores grandes, reserva sitio real para los controles de proyecto y reduce espacios sobre la matriz. Sprites adapta sus paneles laterales al ancho disponible. Los paneles siguen desplazándose por dentro, sin scroll general ni escalado artificial de la interfaz.

Personajes, Sprites y Stages comparten `src/editor-theme.css`; Notas tiene su interfaz independiente en `src/notes-workspace.css`. Mantienen el mismo lenguaje visual: superficies grises, bordes, radios de 5 px, controles de 32 px (38 px táctiles), campos, pestañas y selección. No se fuerzan diseños de paneles incompatibles: cada herramienta conserva su distribución, comandos y exportaciones. El estilo común solo afecta a la interfaz; no filtra lienzos, imágenes, colores de proyecto, badges Erect ni sintaxis del editor de código. La navegación exterior mantiene Freckle Face y el cuerpo usa Tiny5 Duo. Si falla la carga de esta hoja, se muestra el reintento normal del editor en vez de un espacio vacío.

`tests/editor-design.spec.js` verifica la igualdad de estilos computados entre los cuatro motores, sus estados activos, controles táctiles y carga por `file://` en ambos HTML.

`tests/editor-space.spec.js` comprueba los cuatro editores en 2560×1440, 1366×768, 1024×768, 390×844 y 844×390, además de ambos HTML por `file://`.

## Espacios de trabajo y opciones por tarea

Hay un solo diseño por editor, sin selector sencilla/completa. Los grupos se abren individualmente con clic, Enter o Espacio y no modifican el proyecto al desplegarse.

- **Personajes:** listas separadas de Animaciones y Personajes. Elegir un personaje vuelve a sus animaciones. Cámara, ajustes de motor y referencia fantasma se consultan cuando hacen falta. Ctrl/Cmd+K enfoca la búsqueda del catálogo.
- **Sprites:** Nombres/separación, interpretación Adobe e iconos son grupos plegables. Seleccionar, clonar y nombrar animaciones están en Organizar selección; FLA y Estructura XML están en Más herramientas. La exportación principal conserva el ZIP de PNG + XML.
- **Notas:** interfaz reconstruida: visor principal grande, tira inferior con las cuatro direcciones y propiedades separadas. El fondo del visor se puede cambiar entre claro y oscuro. Los siete modos están a la vista en escritorio y en un desplegable móvil. Conserva dimensiones de pieza/fila, paletas RGB, carga de imágenes, fotogramas de splash, simulador táctil, atlas, guía y exportaciones. Los estados sustituyen la matriz apretada sin eliminar ninguna pieza; los listados largos se paginan, sin scroll interno. Prueba tiene un recorrido más largo, selección de direcciones y filtros de notas/notas largas/splash, con recorrido y separación ajustables. En móvil los ajustes se despliegan sobre la pista para no restarle altura.
- **Stages:** paneles independientes de edición, escenario, cámara, biblioteca de escenarios y guardados, efectos, vista previa/rendimiento y exportación. En móvil se eligen con el selector de paneles. La lluvia de una imagen no se propaga a los personajes; el Lua exportado conserva el mismo ámbito.

`src/editor-workflow.js` y `src/notes-workspace.js` mueven los nodos originales, sin clonar controles ni reemplazar modelos. Los menús admiten Escape y cierre al pulsar fuera. Las pruebas usan los mismos desplegables que el usuario. `src/scrollbars.css` se carga al final de la página y de cada Shadow DOM, con grises también al pasar el puntero o arrastrar.

## Proyectos `.funklab` en los cuatro editores

**Guardar proyecto** descarga un archivo `.funklab` con recursos y ajustes editables, identificado para su editor (Personajes, Notas, Sprites, o Stages). Notas y Sprites disponen ahora de botones **Guardar .funklab / Abrir proyecto** junto a su barra de herramientas. Personajes conserva su botón Guardar y abre `.funklab` desde Archivo. Se conservan las exportaciones PNG/XML/JSON/Lua/ZIP/FLA para el juego: no son proyectos y no se cambian de extensión.

El contenedor tiene cabecera `FUNKLAB/1` y metadatos de versión/editor; no es simplemente renombrar un PNG o un ZIP. Incluye imágenes incrustadas, animaciones, propiedades y códigos propios según el editor. En Sprites se conservan además los recursos y matrices de Adobe Animate necesarios para reexportar FLA. Cada editor rechaza proyectos de otra herramienta sin vaciar el trabajo actual. Stages y Personajes siguen leyendo sus proyectos anteriores para migrarlos al guardar.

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

## Interfaz compacta, estilo Adobe

Inicio utiliza una bienvenida breve y cuatro tarjetas equilibradas, con imagen y explicación. Sigue siendo informativo; la navegación superior abre los editores. Se conservan las ilustraciones originales.

Notas muestra la matriz completa de piezas sin scroll, con cuatro carriles y navegación de modos independiente. En móvil se alternan Piezas y Propiedades. La guía, las coordenadas XML y los fotogramas del splash usan páginas para no depender de barras de desplazamiento. Paletas y tamaños de fila siguen disponibles.

Stages separa la navegación del proyecto, el explorador y el inspector. Las herramientas de cámara y la reproducción están acopladas fuera del lienzo tanto en escritorio como en móvil, sin tapar los recursos. En móvil, los paneles conservan su expansión y las herramientas de cámara vuelven al cerrar la hoja. Los prefijos numéricos decorativos de los títulos se han eliminado; se mantienen los contadores de piezas y fotogramas.

Los cuatro espacios comparten controles planos y compactos de 5 px, tipografía Tiny5 Duo y una composición: barra de proyecto, biblioteca o capas, lienzo amplio e inspector. Las superficies grises, listas, campos, pestañas y acciones principales usan la misma jerarquía visual. Las herramientas se mantienen en sus motores nativos, sin iframes ni filtros sobre los dibujos. La vista sencilla/completa sigue disponible sin descartar cambios.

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

Publica `dist/` en un alojamiento estático, incluida una subcarpeta. Los archivos de edición se procesan en el navegador. No hay API de archivos, cuentas ni servicios externos. La música global también se sirve desde el propio proyecto; los catálogos opcionales de Stages mantienen sus fuentes originales.

## Pruebas

```bash
npx playwright install chromium
npm run build
npm test
npm run test:stages
```

Se verifican: inicio informativo, varias resoluciones sin scroll general, búsqueda, carga diferida del atlas, catálogo completo, persistencia de sesiones, importación PNG, exportaciones JSON y ZIP, apertura directa de ambos HTML, tipografía, paneles Android, teclas táctiles y controles de música. Define `CHROMIUM_PATH` para usar un Chromium instalado.

## Mantenimiento

- `src/main.js`: inicio y navegación.
- `src/native-editors.js`: contexto DOM, fuentes, recursos diferidos y sesiones.
- `src/editor-theme.css`: base compartida de controles y paneles de los cuatro editores.
- `src/studio-design.css`: composición Studio de los cuatro espacios y sus adaptaciones táctiles.
- `src/studio-home.css`: base de la portada informativa.
- `src/adobe-design.css`: interfaz compacta final compartida, matriz sin scroll y panel de música superior.
- `src/editor-workflow.js`: agrupación por tareas y navegación local de los editores.
- `src/project-file.js`: contenedor `.funklab`, serialización de recursos y validación de editor/versión.
- `src/project-bridges.js`: adaptadores de proyecto dentro de los motores aislados de Notas y Sprites.
- `src/editor-mobile.css`: presentación táctil de los tres editores.
- `src/music.js`: reproductor opcional y audio local.
- `src/stages/`: editor de stages original, tema gris y adaptador de montaje.
- `vite.stages.config.js`: genera el módulo clásico y sus estilos aislados.
- `src/editors/{character,notes,sprites}.js`: controles y motores migrados.

`scripts/migrate-editors.py` documenta la extracción inicial de los HTML históricos (Python y Pillow). Después de una nueva extracción, ejecuta `python3 scripts/split-catalog.py` para repartir los atlas. No se ejecutan durante desarrollo o compilación; no hace falta regenerarlos al modificar el diseño.

Licencias de fuentes: `public/fonts/`. Avisos de terceros conservados en los motores. Procedencia de los sprites: `public/fnf/ATTRIBUTION.md`.

### Música en la franja superior

El botón Música está en la esquina superior derecha, tanto en Inicio como en los editores. Abre un panel con reproducir/pausar y volumen persistente. Solo usa `EditorMusic.mp3`, sin subir audio ni servicios externos. La pista se solicita únicamente al pulsar reproducir y continúa al cambiar de editor.

La pantalla de créditos de Stages y el editor HUD se han retirado de la aplicación, del Inicio y del proceso de compilación. Se conservan los avisos de licencia y atribución de los recursos.

### Legibilidad y controles

`src/workspace-polish.css` amplía los controles y etiquetas, mejora los estados activos de Personajes y unifica también los deslizadores de rango (volumen, cámara, efectos) en gris. La música conserva el MP3 local y sus controles, con un panel visual renovado. `tests/workspace-refinements.spec.js` cubre el generador configurable, la pista móvil/escritorio, estados de botones, paneles de Stages y ámbito de lluvia en render/Lua.

### Herramientas de Stages y atajos

Las pestañas principales de Stages están centradas: **Editar, Escenario, Cámara, Biblioteca, Efectos, Prueba y Exportar**. Las opciones de cada una aparecen dentro de su propio panel, sin un selector global de herramientas. Transformar, apariencia, profundidad/cámara, animaciones, comportamientos y shaders ya no comparten un inspector interminable. Eventos, lluvia, reproducción, rendimiento, escenarios oficiales, guardados, proyectos, exportación, código generado, diagnóstico y guía tienen sus propias vistas. En Android, el selector solo cambia entre los paneles principales; sus opciones se muestran dentro del panel, igual que en escritorio.

Atajos (también con **⌘** en lugar de Ctrl):

| Atajo                    | Acción                                                                   |
| ------------------------ | ------------------------------------------------------------------------ |
| Ctrl+Z                   | Deshacer                                                                 |
| Ctrl+Shift+Z / Ctrl+Y    | Rehacer                                                                  |
| Ctrl+C / Ctrl+X / Ctrl+V | Copiar / cortar / pegar la selección                                     |
| Ctrl+D                   | Duplicar capas (Stages), animaciones (Personajes) o fotogramas (Sprites) |
| Ctrl+A                   | Seleccionar todos los fotogramas en Sprites                              |
| Ctrl+S / Ctrl+O          | Guardar / abrir proyecto `.funklab`                                      |
| Ctrl+Shift+E             | Exportación                                                              |
| ?                        | Mostrar la guía de atajos (también desde Ayuda)                          |

El portapapeles de objetos es interno por editor y funciona sin permisos, también en `file://`: offsets en Personajes, pieza seleccionada en Notas, fotogramas en Sprites y capas en Stages. Los personajes base de Stages no se cortan ni duplican; sí los extras. Cortar conserva una copia independiente, por lo que pegar sigue funcionando después de eliminar el original. Notas y Sprites incorporan historial limitado a 25 estados con referencias a imágenes, sin volver a codificar todos los PNG en cada pulsación. Abrir un proyecto reinicia estos historiales.

Los campos de texto y el editor de código conservan su selección, portapapeles y deshacer nativos. Los editores ocultos y las ventanas de código no reciben comandos de objetos. Los nuevos acentos de `src/color-accents.css` distinguen herramientas, categorías, foco y selecciones sin teñir los dibujos ni las barras de desplazamiento o deslizadores, que siguen grises.

Implementación: `src/shortcuts.js` (enrutamiento, historial y ayuda), `src/shortcut-adapters.js` (adaptadores dentro de los motores nativos) y `src/stages/src/lib/actions.ts` (portapapeles de capas). Pruebas: `tests/shortcuts-and-tools.spec.js` y `src/stages/tests/layer-clipboard.test.ts`.

### Catálogo de comportamientos de Stages

La sección Comportamientos usa un buscador y categorías **Movimiento, Ritmo, Luz y clima, Código y Presets FNF**. Cada efecto básico aparece una sola vez: lluvia, tren, nubes, ventanas, tanque y bop no se repiten como presets idénticos. Se mantienen los presets que cambian de verdad la mecánica (coche de Limo y rayo iluminado de Spooky Mansion Erect).

Nuevos efectos con parámetros editables, vista previa y exportación Lua para Psych 0.6/0.7/1.0:

- **Balanceo:** oscilación del ángulo.
- **Respiración:** expansión/contracción suave de escala, independiente del beat.
- **Vibración:** sacudida de la capa en X/Y, sin mover la cámara ni otras capas.
- **Intermitencia:** dos opacidades, periodo, desfase y proporción del tiempo encendido; incluye aviso sobre fotosensibilidad.

Los efectos añadidos tienen fichas plegables, interruptores accesibles y controles para subir, bajar y eliminar. Lluvia y shader propio solo admiten una instancia nueva por capa. Los proyectos antiguos no se limpian automáticamente: **Quitar duplicados** conserva el primer efecto activo de cada tipo (o el primero si todos están apagados) y se puede deshacer. Los comportamientos combinables, como flotar en X y en Y, se conservan. Los proyectos `.funklab` guardan el orden y los parámetros.

`src/stages/src/lib/behaviorCatalog.ts` define categorías y limpieza; `src/stages/behaviors.css` solo afecta a esta sección. Las pruebas comparan los valores de la vista previa con el Lua exportado ejecutado en Fengari (con callbacks de propiedades simulados, no un motor Psych completo), además de comprobar catálogo, orden, activación, duplicados, Android y apertura sin servidor.

### Cursor FNF

`public/cursors/fnf-arrow.png` es el recorte transparente de la flecha blanca de la imagen proporcionada por el usuario. `fnf-arrow-32.png` es la versión de 32 × 32 para el navegador, con punto activo en (2, 2). Se usa en Inicio y en los cuatro editores mediante `src/fnf-cursor.css`, también al abrir `index.html` sin servidor. Los campos de texto, arrastre, redimensionado y controles desactivados conservan sus cursores funcionales. No modifica los controles táctiles.

`scripts/extract-cursor.py <imagen-original.png>` permite regenerar ambos PNG con Pillow a partir de la hoja original de 256 × 256. La hoja completa no se incluye en el cursor.
