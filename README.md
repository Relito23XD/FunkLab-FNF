# FunkLab

Un espacio creativo para Friday Night Funkin’: panel en español que reúne Character Editor, NoteSkin Editor y Spritesheet & XML.

## Abrir con doble clic (sin instalar nada)

Descarga y descomprime **todo el proyecto** y abre el `index.html` de la carpeta principal. No necesitas Node ni un servidor para usar el panel y abrir los editores. Conserva las carpetas `src/`, `public/` y `Editores Web FNF/` junto al HTML: el archivo no es independiente.

También puedes abrir `dist/index.html` directamente después de compilar, conservando todo el contenido de `dist/`. Las rutas son relativas, así que puedes publicar esa carpeta en un subdirectorio.

Si el navegador bloquea el almacenamiento local, el panel sigue funcionando, pero los favoritos y accesos recientes solo durarán la sesión.

## Desarrollo

```bash
npm ci
npm run dev
```

Abre el puerto 5173. El servidor escucha en `0.0.0.0` y admite hosts de vista previa.

## Producción

```bash
npm run build
npm run preview
```

Publica el contenido de `dist/` en cualquier alojamiento estático. La compilación incluye automáticamente los tres documentos de `Editores Web FNF/`, que siguen siendo la fuente de los editores originales. En desarrollo se sirven sin transformar para preservar sus scripts y recursos integrados.

## Funciones

- Panel adaptable a móvil con acceso a los tres editores originales en el mismo espacio.
- Búsqueda por nombre, descripción y formatos, con atajo Ctrl/Cmd + K.
- Filtros por tipo de herramienta y favoritos persistentes.
- Historial local de herramientas abiertas (no de documentos guardados).
- Guía de cada editor y aviso antes de abandonar una sesión de edición.
- Freckle Face en el título y detalles; DM Sans para la interfaz. Fuentes servidas localmente con sus licencias OFL en `public/fonts/`.

No hay servidor de archivos ni cuentas. Los archivos de trabajo se procesan en el navegador. **Los cambios de los editores no se conservan al salir: exporta el resultado antes de cambiar de herramienta o recargar.** Favoritos y accesos recientes se conservan en localStorage.

## Pruebas

```bash
npx playwright install chromium
npm test
```

La suite verifica filtros, favoritos, búsqueda, carga de los tres editores y navegación móvil. Para utilizar un navegador instalado, define `CHROMIUM_PATH` con la ruta de su ejecutable.
