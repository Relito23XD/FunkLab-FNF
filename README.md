# FunkLab

Un espacio de trabajo en español para Friday Night Funkin’, con tres editores nativos en pestañas: Character Editor, NoteSkin Editor y Spritesheet & XML.

## Abrir sin instalar nada

Descarga y descomprime **todo el proyecto** y abre `index.html`. Mantén las carpetas `src/` y `public/` junto al HTML. También se puede abrir `dist/index.html` después de compilar, conservando todo el contenido de `dist/`.

No se cargan las páginas de `Editores Web FNF/` ni se usan iframes. Esa carpeta contiene únicamente las fuentes históricas de las herramientas. La aplicación usa componentes DOM nativos con estilos aislados y motores de edición extraídos de esas fuentes.

## Interfaz

- Diseño sencillo gris oscuro, sin panel lateral, barras de estado ni franjas superiores. Una navegación mínima permite volver al inicio y alternar entre los tres editores.
- Freckle Face en **toda** la interfaz: textos, botones, campos, menús, ayuda, código y etiquetas dibujadas en los lienzos de los editores. La fuente se sirve localmente.
- Sprites reales de Boyfriend, Girlfriend, Daddy Dearest, Pico y notas del juego, procedentes de los recursos ya incluidos en el repositorio.
- Inicio ajustado al alto de la ventana, sin desplazamiento general. Bibliotecas y paneles densos pueden desplazarse internamente; en móvil los editores complejos mantienen desplazamiento interno para acceder a todos sus controles.
- Navegación sencilla con sesiones en memoria: cambiar de herramienta o volver al inicio no destruye el trabajo abierto.
- Buscador Ctrl/Cmd + K, filtros, favoritos e historial local.

## Editores

Se conservan los motores existentes, no se sustituyen por demostraciones:

- **Personajes:** catálogo completo de 50 personajes, animaciones, offsets, iconos, escenario de referencia, importación, guardado del proyecto, JSON y mod ZIP.
- **Notas:** notas, splashes, variantes pixel, colores y tamaños, prueba de juego, atlas PNG/XML y ZIP.
- **Spritesheets:** PNGs, hojas PNG/XML y atlas, selección, clonación, orden, animación, empaquetado, JSON, PNG/XML/ZIP y conversión de atlas Adobe Animate a FLA.

Los recursos pesados del catálogo se cargan solo al abrir Personajes por primera vez. Su preparación inicial puede tardar unos segundos. El archivo `src/editors/character-assets.js` incluye el catálogo original comprimido para conservar la apertura directa con `file://`, sin depender de peticiones de red.

**Exporta antes de cerrar o recargar:** las sesiones de los editores solo permanecen en memoria. Favoritos y accesos recientes usan localStorage; si el navegador lo bloquea, el panel sigue funcionando durante la sesión.

## Desarrollo y producción

```bash
npm ci
npm run dev
```

El servidor escucha en `0.0.0.0:5173` y admite hosts de vista previa.

```bash
npm run build
npm run preview
```

Publica `dist/` en un alojamiento estático, incluida una subcarpeta. No hay API de archivos ni servidor de cuentas. Los scripts clásicos se copian expresamente durante la compilación para seguir funcionando al abrir el HTML directamente.

## Pruebas

```bash
npx playwright install chromium
npm run build
npm test
```

La suite verifica filtros, favoritos, búsqueda, ausencia de scroll general en varios tamaños de escritorio, componentes sin iframes, conservación de sesiones y PNGs importados, catálogo completo, exportación JSON y ZIP, ejecución directa de ambos HTML y navegación móvil. Define `CHROMIUM_PATH` para usar un Chromium instalado.

## Mantenimiento de los motores

`src/native-editors.js` proporciona el contexto DOM y los estilos compartidos de cada componente. `src/editors/{character,notes,sprites}.js` contiene sus controles y lógica de edición. `scripts/migrate-editors.py` documenta la extracción inicial desde los HTML históricos (requiere Python y Pillow); no se ejecuta durante desarrollo o compilación. No hace falta regenerar ni añadir otra copia del catálogo al modificar la interfaz.

Las licencias de las fuentes se encuentran en `public/fonts/`. Los avisos de terceros de los motores se conservan en los scripts extraídos. Ver `public/fnf/ATTRIBUTION.md` para la procedencia de los sprites.
