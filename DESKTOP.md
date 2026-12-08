# FunkLab: aplicación independiente para Windows

La edición de escritorio actual usa **Electron con Node.js y Chromium incluidos**. Abre una ventana propia con los cuatro editores y Funkfiles, conserva la interfaz gris y las fuentes de FunkLab, y no necesita Edge, Chrome, Node instalado ni un servidor HTTP.

**El ZIP anterior `FunkLab-Node-Windows-x64.zip` queda obsoleto:** era un lanzador de Edge/Chrome y no corresponde a esta edición. Se retiraron ese lanzador y su script de construcción del código actual. No debe presentarse ese ZIP como la aplicación independiente corregida.

## ZIP para obtener el EXE sin instalar herramientas

`FunkLab-Windows-Generador-v2.zip` es el entregable actual. **Es un generador, no contiene `FunkLab.exe` ya terminado.** Incluye un Node Windows x64 verificado, toda la interfaz ya compilada y un CMD de doble clic. En Windows:

1. Extrae todo el ZIP en una carpeta normal.
2. Abre **`CREAR-FUNKLAB.cmd`**.
3. Espera a que descargue el Electron oficial, compruebe SHA-256 y prepare el programa.
4. Abre **`FunkLab/FunkLab.exe`**. También se crea **`FunkLab.zip`** portable.

No hace falta instalar Node, npm ni herramientas de desarrollo. La primera ejecución necesita Internet para descargar unos 160 MB y unos 2 GB libres. Usa PowerShell de Windows solo para extraer/comprimir; no cambia políticas de ejecución, PATH ni configuraciones del sistema. No necesita administrador. Si ya hay una carpeta/ZIP FunkLab, crea FunkLab-2, FunkLab-3, etc., sin borrar proyectos.

El resultado usa su propio Electron/Chromium/Node, **no Edge o Chrome**, y no abre un servidor local. La carpeta `aplicacion` incluye los cuatro editores, Funkfiles y las correcciones de miniaturas, canvas/blob y tipografía. Los archivos de la interfaz se verifican contra su manifiesto SHA-256 antes de generar el programa.

Si la red de Windows también bloquea la descarga, descarga por otra conexión el archivo oficial `electron-v45.6.1-win32-x64.zip` y colócalo sin extraer en `motor/`. Siempre se verifica su SHA-256 fijado. El generador rechaza archivos distintos y no desactiva TLS.

Para reproducir el ZIP generador en desarrollo: `npm run desktop:generator`. Pruebas: `npm run test:generator`. El código del generador y su descarga/ensamblado se han probado automáticamente con fixtures desde Linux; **no se ha ejecutado manualmente en Windows ni se ha probado el arranque del EXE final**. El icono del archivo EXE conserva el del runtime; la ventana usa el icono y estilo de FunkLab. Esta ruta distribuye la aplicación local en `resources/app`, sin ASAR ni edición de los recursos del EXE, para no necesitar compiladores ni herramientas de firma.

### Si Windows indica que el ZIP está dañado

La revisión v2 usa ZIP clásico 2.0 con cabeceras DOS explícitas, sin ZIP64, cifrado ni volúmenes separados. El empaquetado comprueba todos los CRC antes de publicar el nombre final (escritura temporal y renombrado). Además se valida la entrega con lectores independientes en el entorno de desarrollo. Esto no demuestra por qué falló la copia descargada por el usuario ni sustituye una prueba del extractor de Windows.

Descarga la revisión v2 completa, comprueba el tamaño indicado en la entrega y usa **Extraer todo** sobre el archivo ZIP, no sobre su SHA256. Si el mensaje aparece antes de abrir CREAR-FUNKLAB.cmd, envía una captura y el tamaño del archivo descargado para distinguir truncamiento, extractor y fallos del generador. No hace falta desactivar el antivirus.

## Estado de entrega

El código y el empaquetado Electron están preparados. **En este entorno no se ha generado todavía el nuevo EXE/ZIP independiente**: la conexión a los hosts que sirven los binarios de Electron se interrumpe antes de completar TLS. No se ha desactivado la validación de certificados ni sustituido Electron por un runtime antiguo.

La conexión de GitHub tampoco permite crear workflows (`workflows`): por eso la plantilla de Windows está en `desktop/build/windows-desktop.yml`, no activa en `.github/workflows`. Se puede instalar manualmente con una conexión que sí tenga ese permiso.

No se debe confundir una prueba de la interfaz en Chromium con haber ejecutado Electron o Windows. La prueba nativa `desktop:smoke` solo se puede ejecutar cuando hay un runtime Electron real disponible.

## Construir el programa

En un equipo Windows 10/11 x64 con acceso a las descargas de Electron y Node.js 22:

1. Extrae/descarga el código completo.
2. Abre `CONSTRUIR-WINDOWS.cmd`, o ejecuta:

```sh
npm ci
npm run desktop:build
```

Salida prevista: `release/FunkLab-1.1.0-Windows-x64.zip`. **Este nombre indica la salida del script, no un binario ya generado en esta sesión.**

La construcción descarga el runtime y herramientas de empaquetado. No hay credenciales ni certificados de firma incluidos. Para comprobar el EXE generado en PowerShell:

```powershell
$env:FUNKLAB_EXE = 'release/win-unpacked/FunkLab.exe'
npm run desktop:smoke
```

`npm run desktop:dev` abre el programa de desarrollo con el mismo motor integrado. `npm run desktop:prepare` construye los editores y copia los recursos necesarios a `desktop/web`, sin ZIP históricos, fuentes de Stages ni tests. `npm run desktop:source` genera un ZIP de fuentes, **no un EXE**.

## Abrir el ZIP una vez construido

Extrae **todo** el ZIP y abre `FunkLab.exe`. No ejecutes desde el ZIP ni separes el EXE de las DLL y carpetas `locales` y `resources`. No se necesita instalar Node, Edge o Chrome, ni permisos de administrador.

No está firmado: SmartScreen puede mostrar un aviso de editor desconocido. Exporta tus proyectos `.funklab` antes de salir. Los menús Archivo/Editar/Ver ofrecen portapapeles, zoom, pantalla completa y salida. El perfil y el almacenamiento de la aplicación son propios, no un perfil temporal de Edge.

## Visores y seguridad

- Origen privado y estable `funklab://app/`, registrado como estándar y seguro antes de iniciar Electron. La aplicación carga recursos locales directamente, **sin localhost, servidor ni navegador externo**.
- `local-protocol.cjs` solo sirve archivos dentro de `desktop/web`, comprueba rutas reales/symlinks, origen, métodos GET/HEAD y rutas de Windows. No expone código principal, proyectos del usuario ni acceso genérico a disco.
- La CSP permite las imágenes oficiales de Stages en `raw.githubusercontent.com` y su espejo `cdn.jsdelivr.net`. Permite `data:` y `blob:` en `connect-src`: son necesarios para generar/cargar recursos de lienzo y vistas previas. Antes se bloqueaban en el paquete Windows.
- La descarga de recursos opcionales admite la API de GitHub, raw, los ZIP de GitHub y el espejo jsDelivr. **No permite scripts remotos**. El código de los editores sigue siendo local; los heredados necesitan `unsafe-eval`.
- `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, `webSecurity: true`; sin preload ni IPC accesible desde la interfaz. No hay webviews. Permisos denegados por defecto.
- No se navega a páginas externas dentro de la aplicación. Solo los enlaces explícitos HTTPS a GitHub/raw se abren en el navegador del sistema; abrir FunkLab y usar sus editores no abre un navegador externo.

## Funciones y conexión

Personajes, Notas, Sprites y Stages conservan sus motores, importaciones y exportaciones. Música, fuentes y recursos integrados se cargan del disco. Los catálogos opcionales de escenarios/personajes descargan sus recursos al solicitarlos; no se afirma que todo el catálogo de Internet esté incluido sin conexión.

Funkfiles mantiene su catálogo incluido de 27 MIDI / 22 FLA, búsqueda, descargas, actualización/cache de GitHub y reproductor MIDI con pausa, posición, volumen y pistas. Descargas y reproducción de MIDIs remotos requieren Internet. No se incluyen los 92 MB de FLA. La vista previa MIDI es sintetizada, no el audio/instrumentos originales de FNF. El título completo «Funkfiles» usa Freckle Face, manteniendo «files» en azul claro.

## Pruebas

```sh
npm run test:desktop
npm run test:midi
npm run test:stages
npm test
```

`test:desktop` comprueba el aislamiento del protocolo con Node. `tests/desktop-renderer.spec.js` prueba la interfaz preparada y su CSP en Chromium: miniaturas oficiales, espejo, canvas/data/blob, ZIP remotos y tipografía. Son pruebas con respuestas de imagen simuladas, no una comprobación de disponibilidad de repositorios externos.

`desktop:smoke` abre Electron real y comprueba `funklab://app`, los cuatro editores, miniaturas de Stages, blob/fetch, IndexedDB y ausencia de Node en el renderer. La plantilla de Actions construye en Windows, ejecuta ese smoke test, verifica PE/ASAR y adjunta ZIP + SHA256. No equivale a una prueba manual en un PC del usuario.
