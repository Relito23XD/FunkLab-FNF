# Stage Editor integrado

Fuente: `Editor Stages Web.zip` de `origin/main`, commit `4bfa962dc5cc773600d007b7a0e16e2cf62ba40a`, blob del ZIP `b374a0484e6e29ee1d7309a1194b67d809839ff9`.

Se conserva el código del editor en `src/`, sus documentos en `docs/` y sus pruebas originales en `tests/`. No se ejecuta otra página ni se utiliza iframe. FunkLab monta la aplicación React dentro del mismo componente nativo aislado que alberga las demás herramientas, con carga diferida al abrir **Stages**.

## Cambios limitados a apariencia e integración

- `gray.css` y `vite.stages.config.js`: interfaz en tonos grises con Tiny5 Duo y acentos azules compartidos (`src/ui-theme.css`). La neutralización se hace sobre las declaraciones de la hoja CSS compilada, nunca sobre imágenes, valores de colores del proyecto, shaders o arte del canvas. Los colores `--fl-*` conservan explícitamente el azul claro solicitado en acentos puntuales (rangos, foco, insignias y Aplicar del editor de código); el código resaltado conserva sus colores de sintaxis. Se inicializan las variables de Tailwind en el Shadow DOM para conservar gradientes, sombras y centrado de los paneles en navegadores que no registran allí `@property`.
- `workspace.tsx` y `src/workspace-host.ts`: montaje y estado de visibilidad de la pestaña.
- `components/StageControls.tsx`: sustituye la antigua franja con el nombre del editor por controles flotantes sobre el lienzo, sin perder deshacer, rehacer, probar ni exportar.
- `App.tsx`: tamaños relativos al espacio disponible en FunkLab en lugar de a la ventana completa; atajos activos solo dentro de esta herramienta y detección de inputs a través del Shadow DOM.
- `StageCanvas.tsx`: suspender el bucle de dibujo al salir de la pestaña, reanudarlo al volver y fondo/tipografía del editor. No cambia el render de los escenarios.
- `AnimationsEditor.tsx` y las etiquetas de `lib/render.ts`: tipografía local.

La lógica de importación, exportación, proyectos, assets, capas, personajes, comportamientos y shaders se mantiene. Los catálogos conservan las descargas opcionales de su versión original; requieren conexión. El escenario de ejemplo y los archivos locales funcionan sin esas descargas. El reproductor global de FunkLab no cambia.

## Compilación

Desde la raíz de FunkLab:

```bash
npm run build:stages
npm run test:stages
npx tsc -p src/stages/tsconfig.json --noEmit
```

Se generan `src/editors/stages.js` (script clásico IIFE) y `src/editors/stages.css`. Se versionan para que el `index.html` de la raíz siga funcionando al abrirse directamente, sin Node ni servidor. `npm run dev` y `npm run build` los regeneran. Después de editar este módulo con el servidor ya abierto, vuelve a ejecutar `npm run build:stages` y recarga la página.

Las pruebas originales que necesitan Lua o Haxe se omiten automáticamente cuando esos ejecutables no están instalados. Las pruebas de integración en `tests/stages.spec.js` de la raíz cubren edición, deshacer/rehacer, proyecto `.funklab`, ZIP Psych, reapertura, sesiones, pausa del canvas, Android y ambos HTML vía `file://`.

## Ajustes de rendimiento

Los presets de render se reutilizan como objetos inmutables en lugar de crear objetos nuevos por fotograma; no se reducen su resolución ni calidad. El autoguardado escribe proyecto y metadatos de recursos en una única transacción atómica de IndexedDB. Los contenidos de paneles se memorizan para evitar renders al expandir la hoja móvil sin cambiar de panel y las miniaturas remotas solicitan decodificación asíncrona.


### Interacción del lienzo y entrada a la pestaña

- `StageCanvas.tsx`: conserva el último evento de movimiento de cada puntero y procesa el grupo justo antes del dibujo, como máximo una vez por fotograma. La liberación fuerza la aplicación de la posición pendiente, conservando el gesto, el pellizco y un solo paso de deshacer. No se actualiza el bitmap al recibir medidas nulas de un editor desconectado.
- `lib/previewLoop.ts`: las miniaturas animadas y RainPreview solo dibujan si el editor y su canvas están visibles y no hay un gesto sobre el lienzo. Se cancelan RAF/timers al ocultarse y se limitan a 24 FPS sin alterar la animación principal.
- `lib/pausedSceneCache.ts`: rasteriza por separado las capas estáticas anteriores y posteriores a la selección. Compara todos los datos de dibujo y las seis componentes de cada matriz antes de reutilizarlos. Solo agrupa composición source-over; lluvia, shaders propios y mezclas especiales usan el camino original. Se invalida al cambiar un recurso, la selección, la cámara, el tamaño, los valores de dibujo o la calidad. Se evita reconstruir la caché durante movimientos de cámara (se usa directamente el renderer original), se libera al salir de la pestaña o al reproducir, con un límite de 48 MiB para los dos bitmaps.
- Solo durante la manipulación en modo Nítido se aplica el presupuesto de previsualización Fluido. Al soltar, se vuelve a dibujar con el DPR y los shaders completos de la opción elegida. No modifica ajustes ni exportaciones.
- `workspace.tsx` no notifica que está listo hasta terminar la restauración/demo inicial. La barra compartida de FunkLab espera esa señal en la primera entrada y conserva las sesiones en las siguientes. Es indeterminada: no simula un porcentaje de descarga.

Las pruebas comprueban reutilización e invalidación de la caché, igualdad de píxeles en una escena de prueba, posición final del arrastre, deshacer, restauración del DPR en HiDPI, carga repetida, error/reintento y navegación rápida. La emulación y estas pruebas no garantizan un número de FPS en todos los teléfonos ni cubren visualmente todos los shaders externos.


## Panel ampliado de código

`components/ExpandedCodeEditor.tsx` añade el panel nativo `<dialog>` a los cuatro campos propios: Lua y GLSL de personajes, y Lua/GLSL de comportamientos de las capas del escenario. Reutiliza los setters originales, sin cambiar formato ni exportación.

El motor CodeMirror vive en `lib/codeEditorRuntime.ts`, se compila por separado con `vite.code.config.js` a `src/editors/code-editor.js` y se solicita como script clásico solo al abrir el panel. No se añade al motor inicial de Stages. El editor se destruye al cerrar para liberar observadores y memoria. El borrador no recompila shaders ni escribe el proyecto hasta pulsar Aplicar. Su historial y teclado están aislados de los atajos del escenario. Los paneles secundarios y la reproducción se pausan durante la sesión de código.

`npm run build:stages` también reconstruye este motor; ambos scripts generados se versionan para conservar `file://`. Las pruebas de `tests/stage-code-editor.spec.js` comprueban los cuatro campos, exportación, cancelación, herramientas, móvil y ambos HTML sin servidor.

## Formato de proyecto unificado

Guardar proyecto y descargar escenarios archivados usan ahora `.funklab`, con cabecera, versión y editor `stages` del contenedor común. El payload conserva los mismos datos, assets, biblioteca de personajes y categorías; se siguen leyendo `.psychstage` y JSON anteriores. Las exportaciones para el motor (JSON/Lua/ZIP) no se envuelven ni renombran.

## Diseño compartido de FunkLab

El host aplica `src/editor-theme.css` después del montaje, igual que en Personajes y Sprites (Notas usa su propia composición). Las clases `fl-*` de componentes UI, paneles, listas y toolbars son puntos de estilo estables: no cambian callbacks, estado, orden de capas, dimensiones del proyecto ni exportación. Se unifican superficies, radios y controles manteniendo las muestras de color, el arte del lienzo y la excepción de badges Erect.

Las secciones secundarias empiezan plegadas y se abren desde su título con clic o teclado. Cada sección conserva su control individual con `aria-expanded`; no hay selector de vista sencilla/completa ni eventos globales de densidad. No se cambia ningún comportamiento del escenario ni se elimina una opción.

La pantalla de créditos original se ha retirado. Los avisos de atribución y licencia permanecen en el repositorio. El único reproductor visible es el panel global de FunkLab, en la franja superior.
