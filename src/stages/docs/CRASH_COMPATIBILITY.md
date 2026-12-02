# Compatibilidad Al Entrar Al Escenario

## Fallos Confirmados

El codigo oficial de [Psych Engine](https://github.com/ShadowMario/FNF-PsychEngine/blob/main/source/backend/StageData.hx) y [P-Slice](https://github.com/Psych-Slice/P-Slice/blob/master/source/backend/StageData.hx) inicia `addObjectsToState` con un `Map<String, FlxSprite>` y consulta `addedObjects.exists(data)`, donde `data` es un objeto del array JSON, no una cadena. En el interprete nativo de Haxe esa instruccion lanza `Unexpected value VObject(...), expected string`. Se reprodujo ejecutando la funcion oficial sin modificar con un JSON exportado por la web, antes incluso de crear los graficos.

La nueva exportacion omite `objects` en la raiz del JSON y crea las capas mediante `onCreate` de Lua, tambien para 1.0. El grafo se conserva como metadatos privados del editor y se recupera al reimportar. No se modifica el motor ni hay que recompilarlo. El evento Change Stage tampoco vuelve a llamar al cargador defectuoso para escenarios secundarios.

El HScript anterior de los extras tambien llamaba a `Reflect` sin importarlo. Los presets de HScript de ambos motores no lo incluyen. Se reprodujo `EUnknownVariable(Reflect)` usando Iris, el interprete real. Ahora los tres grupos se resuelven directamente y los demas objetos mediante sus registros, sin esa dependencia.

La inicializacion comprueba su resultado y la existencia del Character antes de registrar propiedades, shaders o canto. Un interprete deshabilitado o un extra fallido no provoca accesos a objetos nulos.

## Recursos Que No Se Deben Instalar

- Un Character nativo necesita su PNG y un atlas XML/TXT con cuadros validos. La vista previa de la web puede mostrar un PNG sin atlas, pero el motor no puede cargarlo como personaje animado.
- Psych 0.6.3 y 0.7.3 cargan una sola ruta de atlas. Una cadena `image` con varias hojas necesita 1.0/P-Slice; en versiones antiguas se rechaza antes de descargar el ZIP.
- Una animacion de reposo inexistente, cuadros de tamano negativo, rutas de imagen ausentes o texturas mayores de 8192 px se detectan antes de exportar. Los cuadros transparentes de tamano cero se conservan.
- Los extras duplicados comparten texturas. La estimacion de memoria incluye las imagenes de los extras y no cuenta dos veces un recurso compartido.

## Actualizar Un Escenario Existente

1. Abre tu proyecto guardado, o importa el ZIP anterior en la web.
2. Selecciona la version real de tu motor y revisa los errores de Exportar.
3. Descarga un ZIP nuevo. Instala el JSON, el Lua, los personajes y las imagenes juntos, sustituyendo los archivos anteriores.
4. Cierra y vuelve a abrir el motor para vaciar sus caches.

Actualizar la web no modifica los ZIP que ya se habian descargado.

## Verificacion Y Limites

Se comprobaron los JSON antes/despues con la funcion original de StageData, la ejecucion del HScript generado con Iris y HScript, la sintaxis y el inicio de los Lua exportados, los archivos del ZIP y el ciclo de importacion en navegador. Los tests nativos usan objetos graficos de prueba: no equivalen a ejecutar una cancion completa con HaxeFlixel, audio, GPU y un port concreto.

Si aun ocurre un cierre, hacen falta el registro o captura del error, la version exacta del motor/port y el proyecto o ZIP que falla para identificar otro motivo sin adivinar.