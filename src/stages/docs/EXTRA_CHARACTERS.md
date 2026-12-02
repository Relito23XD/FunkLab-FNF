# Personajes extra

## Uso En El Editor

1. En Capas, pulsa **Personaje extra**, debajo de Imagen, Animado y Rect.
2. Elige el personaje en el mismo selector de GF, BF y DAD: FNF oficial, Mis personajes o importacion de JSON, PNG y XML/TXT.
3. Selecciona su capa para cambiar posicion, camara, tinte, alpha, scroll factor, shaders y comportamiento. Arrastralo en modo Libre, usa X/Y o las flechas del teclado. Se puede ordenar, bloquear, ocultar, duplicar, borrar y deshacer como las demas capas.
4. En **Personaje extra y canto**, elige las notas de DAD, BF, ambos lados o un Note Type del chart. Los extras no sustituyen a los tres personajes principales.
5. Para una pista independiente, usa un tipo de nota propio y asignalo a las notas correspondientes en el editor de charts. **Que cante solo el extra** activa `noAnimation` en esas notas para no animar tambien al personaje principal.

La animacion de prueba de la web no representa un chart cargado. La web no inventa notas ni genera voces: el audio pertenece a la cancion del juego.

## Alt Y Variantes Personalizadas

En las propiedades de un extra abre **Alt y notas personalizadas**. **Nota Alt** crea un tipo dedicado que usa `-alt`; **Personalizada** permite crear otros tipos sin cambiar el canto normal del extra.

El nombre de la nota y el sufijo son independientes. Por ejemplo, el Note Type **Furia** con sufijo **-angry** requiere los nombres `singLEFT-angry`, `singDOWN-angry`, `singUP-angry` y `singRIGHT-angry`. Alt requiere los mismos cuatro nombres terminados en `-alt`. Tambien se admiten sufijos como `_robot`. Si escribes `angry`, se normaliza a `-angry` y se muestran los cuatro nombres completos.

Son los campos `anim` del JSON del personaje, no los prefijos `name` del XML. Deben apuntar a animaciones reales con sus cuadros, FPS y offsets. Cambiar estos ajustes no genera sprites ni inventa animaciones. La web avisa si el JSON importado no contiene los nombres requeridos.

Cada tipo puede limitarse al lado del jugador, del oponente o a ambos. **Evitar el canto automatico de BF/DAD** controla la animacion principal de esas notas, no el audio ni las reglas de otros extras. Para seleccionar exactamente un grupo de participantes, usa una nota compartida.

**Usar canto normal si falta la variante** permite volver al `singLEFT`/`singDOWN`/`singUP`/`singRIGHT` correspondiente. Si se desactiva, se omite la direccion inexistente sin intentar reproducir un nombre invalido. Para sustains son opcionales nombres como `singUP-angry-hold` y `singUP-angry-hold-loop`; no se reinicia innecesariamente el mismo hold.

Las notas compartidas tambien incluyen **Animacion de canto**: seguir el chart, normal, Alt o un sufijo personalizado para todos sus participantes. La eleccion explicita no se concatena con otro sufijo del chart, asi que no produce nombres como `singLEFT-alt-alt`.

Las notas `Alt Animation` estandar del motor siguen funcionando cuando el extra sigue ese lado del chart. Las variantes dedicadas se exportan en `custom_notetypes/` y se eligen por su propio nombre. No sobrescribas los tipos reservados del motor. Guarda el proyecto o reimporta el ZIP para conservar todas las variantes.

## Notas Compartidas

En un extra, elige **Cantar con > Una nota compartida (varios personajes)**. Marca los participantes: BF, GF, DAD y cualquiera de los extras que hayas agregado. El contador indica cuantos estan seleccionados, sin un limite fijo de personajes. En los personajes principales, la misma configuracion esta en **Notas compartidas**.

Puedes crear varios tipos de nota, cada uno con su nombre, lado del chart y grupo de participantes. Editar una nota desde otro personaje modifica el mismo grupo, no crea una copia. Los nombres deben ser distintos de otros tipos propios y de los tipos reservados del motor.

Al exportar, el ZIP incluye `custom_notetypes/NOMBRE.lua`. Asigna ese Note Type a las notas correspondientes del chart. En esas notas se desactiva solo la animacion predeterminada y los callbacks hacen cantar una vez a cada personaje marcado. El resto de personajes no canta esa nota, aunque tenga configurado seguir normalmente a BF o DAD. Las notas de otros tipos mantienen su comportamiento anterior.

Las notas sostenidas reinician el tiempo de canto sin reiniciar innecesariamente una animacion hold. BF vuelve a idle sin cortar una nota normal posterior. GF oculta no se activa, los extras sin personaje requieren asignar uno antes de exportar y borrar un extra actualiza los grupos con posibilidad de deshacer.

La configuracion se guarda en el proyecto y en los metadatos seguros del ZIP. Requiere Lua/HScript, como los extras nativos; no se utiliza el campo `objects` del cargador que causaba cierres. Para aplicar cambios en el juego, vuelve a exportar e instala tanto el Lua del escenario como los tipos de nota.

## Exportacion

El ZIP incluye un JSON de personaje y todas sus hojas de sprites. Usa nombres propios del escenario para no sobrescribir BF, GF, DAD u otro personaje instalado.

El comportamiento propio de todos los personajes se exporta por separado en `scripts/`: un archivo para GF, otro para DAD, otro para BF y uno por cada extra con codigo o shader propio. El editor muestra la ruta exacta. Los extras usan un identificador estable para que renombrarlos no deje un segundo comportamiento activo. Ninguno de esos cuerpos de codigo se ejecuta dentro del Lua del escenario.

Los fragmentos de codigo se ejecutan por frame; los scripts con funciones `onCreate`, `onUpdate`, `onBeatHit`, etc. conservan sus variables locales y callbacks. `TAG`, `t`, `elapsed` y `beatJustHit` siguen disponibles. El Lua externo solo se activa en su escenario y espera a que el Character extra exista; no aplica su codigo a otros escenarios instalados. Los `.frag` siguen en `shaders/` y su controlador Lua tambien queda en `scripts/`.

Para reimportar cambios realizados directamente en el Lua, conserva los comentarios `PSS_CHARACTER_CODE_BEGIN` / `PSS_CHARACTER_CODE_END` y modifica su contenido. El importador recupera ese cuerpo del archivo externo, ademas de guardar una copia editable en los metadatos del proyecto. Instala siempre la carpeta `scripts/` junto al JSON y Lua nuevos del escenario.

El script crea `new Character(x, y, character, isPlayer)` mediante `runHaxeCode` y registra la instancia en `game.variables`. Se conservan las animaciones, indices, offsets, posicion, escala, orientacion y `sing_duration` del JSON. No se reconstruye el personaje con `makeAnimatedLuaSprite`.

El canto usa los callbacks reales `goodNoteHit` y `opponentNoteHit`, cuya direccion es 0 = LEFT, 1 = DOWN, 2 = UP y 3 = RIGHT. Las notas sostenidas mantienen la animacion y reinician `holdTimer`; los extras de jugador tienen tambien retorno a idle. El baile usa `dance()` y `danceEveryNumBeats`, sin interrumpir el canto. P-Slice puede usar las variantes `-hold` y `-loop` del personaje.

Se incluyen los tipos de nota en `custom_notetypes/`. No hay que colocar un evento por cada nota. El evento anterior **Cantar extra** sigue disponible como control manual opcional. **Enfocar extra** usa el tag, los offsets de camara y el zoom del extra; un Value 1 vacio devuelve el seguimiento al chart.

Requiere un motor o port con Lua y HScript habilitados. Psych 0.6.3 usa la clase `Character` del paquete raiz y `runHaxeCode`; Psych 0.7 y 1.0 usan `objects.Character`. Si el interprete no puede iniciarse, el extra no se activa y se conserva el escenario en vez de acceder a una instancia inexistente. Los personajes de varias hojas necesitan Psych 1.0/P-Slice; la exportacion bloquea ese formato para 0.6/0.7 antes de producir un ZIP que el motor no puede cargar.

Los proyectos antiguos se migran sin borrar extras ni cambiar su posicion visual. El archivo `.psychstage` guarda los recursos de los extras, incluso si ningun personaje principal utiliza esas imagenes. El JSON exportado incluye metadatos que el motor ignora para recuperar los extras al reimportar el ZIP en esta web.

Las capas se crean desde el Lua tambien en 1.0. El grafo editable queda en `_psychStageStudio.objects`, no en el campo `objects` que dispara una excepcion del cargador oficial. Instala juntos el JSON y el Lua recien exportados. Los extras que usan la misma imagen comparten su ruta para no duplicar texturas en la GPU. Consulta `docs/CRASH_COMPATIBILITY.md` para el diagnostico y las comprobaciones.

## Fuentes Oficiales

- [Psych Engine: Character.hx](https://github.com/ShadowMario/FNF-PsychEngine/blob/main/source/objects/Character.hx): constructor, offsets, `playAnim`, `holdTimer`, `singDuration` y `dance`.
- [Psych Engine: PlayState.hx](https://github.com/ShadowMario/FNF-PsychEngine/blob/main/source/states/PlayState.hx): carga de tipos de nota y callbacks de acierto.
- [P-Slice: Character.hx](https://github.com/Psych-Slice/P-Slice/blob/master/source/objects/Character.hx): personajes nativos del motor.
- [P-Slice: PlayState.hx](https://github.com/Psych-Slice/P-Slice/blob/master/source/states/PlayState.hx): `goodNoteHit`, `opponentNoteHit`, notas sostenidas y `characterBopper`.
- [Psych 0.6.3: Character.hx](https://github.com/ShadowMario/FNF-PsychEngine/blob/0.6.3/source/Character.hx) y [FunkinLua.hx](https://github.com/ShadowMario/FNF-PsychEngine/blob/0.6.3/source/FunkinLua.hx): clase sin paquete `objects`, acceso a `variables` y `runHaxeCode`.
- [API oficial de scripts](https://shadowmario.github.io/psychengine.lua/pages/script.html): `addHaxeLibrary`, `runHaxeCode` y `runHaxeFunction`.

## Pruebas

`tests/extra-characters.test.ts` cubre configuraciones compartidas, migracion, historial, camara, atlas y exportacion. `tests/native-stage-loader.test.ts` reproduce la excepcion de tipos con Haxe instalado. Ejecutar: `npx tsx --test tests/*.test.ts`.

Las comprobaciones de navegador y de Lua con un motor simulado no sustituyen una prueba del ZIP en la compilacion concreta de Psych Engine o P-Slice que se vaya a usar.