# Stage Editor integrado

Fuente: `Editor Stages Web.zip` de `origin/main`, commit `4bfa962dc5cc773600d007b7a0e16e2cf62ba40a`, blob del ZIP `b374a0484e6e29ee1d7309a1194b67d809839ff9`.

Se conserva el código del editor en `src/`, sus documentos en `docs/` y sus pruebas originales en `tests/`. No se ejecuta otra página ni se utiliza iframe. FunkLab monta la aplicación React dentro del mismo componente nativo aislado que alberga las demás herramientas, con carga diferida al abrir **Stages**.

## Cambios limitados a apariencia e integración

- `gray.css` y `vite.stages.config.js`: interfaz en tonos grises y Freckle Face. La neutralización se hace sobre las declaraciones de la hoja CSS compilada, nunca sobre imágenes, valores de colores del proyecto, shaders o arte del canvas. La insignia Erect es la excepción explícita: azul claro con texto oscuro. Se inicializan las variables de Tailwind en el Shadow DOM para conservar gradientes, sombras y centrado de los paneles en navegadores que no registran allí `@property`.
- `workspace.tsx` y `src/workspace-host.ts`: montaje y estado de visibilidad de la pestaña.
- `components/StageControls.tsx`: sustituye la antigua franja con el nombre del editor por controles flotantes sobre el lienzo, sin perder deshacer, rehacer, probar ni exportar.
- `App.tsx`: tamaños relativos al espacio disponible en FunkLab en lugar de a la ventana completa; atajos activos solo dentro de esta herramienta y detección de inputs a través del Shadow DOM.
- `StageCanvas.tsx`: suspender el bucle de dibujo al salir de la pestaña, reanudarlo al volver y fondo/tipografía del editor. No cambia el render de los escenarios.
- `CreditsPanel.tsx`: detener su reproductor original al salir de Stages y no capturar Escape desde otra herramienta.
- `AnimationsEditor.tsx` y las etiquetas de `lib/render.ts`: tipografía local.

La lógica de importación, exportación, proyectos, assets, capas, personajes, comportamientos y shaders se mantiene. Los catálogos y créditos conservan las descargas opcionales de su versión original; requieren conexión. El escenario de ejemplo y los archivos locales funcionan sin esas descargas. El reproductor global de FunkLab no cambia.

## Compilación

Desde la raíz de FunkLab:

```bash
npm run build:stages
npm run test:stages
npx tsc -p src/stages/tsconfig.json --noEmit
```

Se generan `src/editors/stages.js` (script clásico IIFE) y `src/editors/stages.css`. Se versionan para que el `index.html` de la raíz siga funcionando al abrirse directamente, sin Node ni servidor. `npm run dev` y `npm run build` los regeneran. Después de editar este módulo con el servidor ya abierto, vuelve a ejecutar `npm run build:stages` y recarga la página.

Las pruebas originales que necesitan Lua o Haxe se omiten automáticamente cuando esos ejecutables no están instalados. Las pruebas de integración en `tests/stages.spec.js` de la raíz cubren edición, deshacer/rehacer, proyecto `.psychstage`, ZIP Psych, reapertura, sesiones, pausa del canvas, Android y ambos HTML vía `file://`.

## Ajustes de rendimiento

Los presets de render se reutilizan como objetos inmutables en lugar de crear objetos nuevos por fotograma; no se reducen su resolución ni calidad. El autoguardado escribe proyecto y metadatos de recursos en una única transacción atómica de IndexedDB. Los contenidos de paneles se memorizan para evitar renders al expandir la hoja móvil sin cambiar de panel y las miniaturas remotas solicitan decodificación asíncrona.
