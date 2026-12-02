# Escenarios Grandes Y Scripts De Personajes

## Rendimiento

- Las ediciones usan copia estructural: modificar una posicion no duplica todos los JSON de personajes, animaciones y capas. El historial de deshacer sigue siendo inmutable.
- Capas monta solo las filas cercanas al area visible. Todas las capas permanecen en el modelo, se pueden seleccionar, reordenar, bloquear, ocultar y exportar.
- La vista previa no pinta los objetos que estan fuera del lienzo, pero mantiene su geometria y evalua los comportamientos. Los rayos, flashes globales y estados de Lua no desaparecen por salir de camara.
- Se reutilizan indices de personajes y recursos, geometria y expresiones. Lluvia e iluminacion global se calculan una vez por escena/fotograma, no por cada personaje.
- En pausa no hay un bucle continuo de dibujo. Los cambios relevantes solicitan un fotograma; abrir paneles o mostrar avisos no vuelve a dibujar toda la escena.
- El cache de tintes tiene presupuesto de memoria y los tintes se preparan al pintar, no para cada sprite fuera de camara. La vista previa del codigo de exportacion espera al final de una rafaga de ediciones; copiar o descargar usa siempre el estado actual.

La comparativa automatizada uso 932 capas y 120 extras, el mismo navegador y una vista con la mayoria de objetos fuera de camara. Antes se montaban 932 filas y se registraban unas 1919 operaciones de pintado por fotograma; despues, 17 filas y unas 87 operaciones. El desplazamiento paso de unos 32 ms a unos 17 ms por fotograma. Son medidas de ese escenario, no una garantia de FPS para cualquier combinacion de imagenes y shaders visibles.

Tambien se compararon los pixeles de escenas con tintes, lluvia, personajes y fantasmas iluminados: el resultado visible coincidio, conservando todos los objetos en el modelo.

## Lua Externos

Los campos de comportamiento propio y shader propio de BF, GF, DAD y extras generan archivos en `mods/.../scripts/`. Los nombres de los principales mantienen el patron `ESCENARIO_dad.lua`, `ESCENARIO_gf.lua` y `ESCENARIO_boyfriend.lua`. Los extras usan `ESCENARIO_extra_ID.lua`; la ruta exacta se muestra en sus propiedades y en LEEME.txt.

Los scripts se cargan por la convencion normal del motor, pero solo ejecutan su codigo en el escenario correspondiente. Los extras esperan una marca de instancia publicada por el creador nativo; asi no leen un Character inexistente, tampoco cuando se precarga otro escenario mediante Change Stage. GF oculta no ejecuta su codigo.

Se admiten fragmentos y funciones Lua completas. El cuerpo original se conserva entre marcadores para recuperarlo al reimportar un ZIP editado externamente. Las funciones de creacion se inicializan cuando el personaje esta disponible; despues se reenvian los callbacks de actualizacion, beats, pasos, eventos y notas. El contexto `TAG`, `t`, `elapsed` y `beatJustHit` permanece disponible.

El Lua del escenario conserva la creacion, camara, efectos generales y canto automatico. No contiene el comportamiento propio del personaje. Los archivos `.frag` de personajes quedan en `shaders/`, controlados por su Lua externo.

Actualizar la web no cambia un ZIP anterior: vuelve a exportar e instala tambien `scripts/`. Las pruebas de Lua y navegador no sustituyen una cancion completa en el motor o port concreto.