# FunkLab para Windows

Aplicación con interfaz nativa de ventana y los cuatro editores integrados, más Funkfiles. Electron incluye Node.js en el proceso principal y Chromium para la interfaz; el usuario final **no instala Node ni abre un servidor**.

## Usar el ZIP portable

Windows 10/11 x64. Extrae **todo** `FunkLab-1.1.0-Windows-x64.zip` y abre `FunkLab.exe`. No ejecutes dentro del ZIP ni separes el EXE de sus DLL, `locales` y `resources`.

El binario no está firmado: SmartScreen puede advertir que el editor es desconocido. No necesita administrador. Exporta tus `.funklab` antes de cerrar. Los menús Archivo/Editar/Ver ofrecen salida, portapapeles, zoom y pantalla completa.

Los recursos y editores se cargan del disco. El catálogo de Funkfiles se incluye en la aplicación; sus descargas, su actualización desde GitHub y la reproducción de MIDIs remotos requieren Internet. **No se incluyen los 92 MB de archivos FLA**. La escucha MIDI es sintetizada, no reproduce las voces/instrumentos originales de FNF. Al empezar una escucha MIDI se pausa la música del editor para que no se mezclen.

## Construir desde el código

Instala Node.js 22 x64. Abre `CONSTRUIR-WINDOWS.cmd` o ejecuta:

```sh
npm ci
npm run desktop:build
```

Salida: `release/FunkLab-1.1.0-Windows-x64.zip`. La construcción descarga Electron y las herramientas de empaquetado, por lo que necesita Internet. No contiene certificados de firma ni credenciales. `npm run desktop:dev` abre la versión de desarrollo con la misma interfaz local.

`desktop:prepare` genera `dist` y copia solo el runtime necesario a `desktop/web`; excluye fuentes de Stages, tests y los ZIP antiguos del repositorio. `electron-builder.yml` empaqueta `desktop` en ASAR, no los `node_modules` de desarrollo. `npm run desktop:source` crea **un ZIP de fuentes**, `deliverables/FunkLab-fuentes-Windows.zip`; ese archivo no es un binario ni contiene un EXE ya compilado.

## Compilación en Windows con GitHub Actions

La plantilla `desktop/build/windows-desktop.yml`, una vez instalada en `.github/workflows/windows-desktop.yml`, construye en `windows-latest` al subir cambios de escritorio a la rama de trabajo o mediante `workflow_dispatch`. La tarea verifica la cabecera PE del EXE y la existencia de `app.asar`, y adjunta el ZIP y su SHA-256 como artefacto durante 30 días. El artefacto de Actions contiene el ZIP portable en su interior.

La conexión actual de GitHub no tiene permiso `workflows`: por eso la plantilla se entrega fuera de `.github/workflows` y no se ha podido ejecutar en Actions desde esta sesión.

La construcción automatizada **no equivale a una prueba manual del ejecutable en un PC Windows**. Si no existe un artefacto de una ejecución correcta, no se debe afirmar que el EXE está compilado.

## Seguridad

`nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, `webSecurity: true`; sin preload ni IPC accesible desde páginas. Permisos denegados por defecto. No se cargan páginas externas en la ventana: solo se permite abrir enlaces HTTPS de GitHub/raw en el navegador del sistema. No se permiten webviews. Se mantiene CSP local; los editores heredados necesitan `unsafe-eval` para su código empaquetado, pero no reciben acceso a Node.

## Funkfiles

- `src/funkfiles-catalog.js`: catálogo incluido para abrir sin consultar la red al entrar. Regeneración: `npm run update:funkfiles`.
- Botón **Actualizar**: árbol público de ambos repositorios, con protección frente a respuestas truncadas, errores y límite de GitHub. Conserva la lista anterior por repositorio cuando falla y guarda todos los cambios correctos, incluso si cambia un archivo sin variar el número total.
- Los MIDIs se obtienen por SHA con la API de blobs (no enlaces antiguos a nombres que se han renombrado). FLA: descarga directa desde la rama del repositorio.
- `src/midi-player.js`: parser acotado de SMF 0/1, cambios de tempo, SMPTE, running status y notas por canal; Web Audio con pausa, búsqueda y silenciamiento de pistas. Rechaza archivos truncados y formato 2. Cancela la carga al cambiar de canción o salir.
- El reproductor no está activo al cambiar de pestaña. Solo se desplaza la lista interna, no la página completa. Fuentes, cursores FNF y barras de desplazamiento grises compartidos.

Pruebas: `npm run test:midi`, `npm test`, `npm run test:stages` y `npm run build`.
