# Pruebas

## Automáticas

```
npm test
```

Comprueban, sin navegador, que todo el código se puede leer, que el motor sigue una lámina inventada con el teléfono torcido sin poner mal ninguna foto, que cada cuenta optimizada da lo mismo que su versión lenta y evidente, y que el servidor, el código QR, el certificado y los paquetes funcionan. Corren también en cada propuesta de cambio.

```
npm run test:navegador
```

Lo que solo se puede ver en un navegador, con el Chrome, Edge, Brave o Chromium que ya haya en el equipo y sin abrir ninguna ventana: el guardado (cierres a la mitad, falta de espacio, dos ventanas, láminas de versiones anteriores), las copias de seguridad, incluso dañadas, la exportación a tamaño real, una lámina armada desde un video, dejar un escaneo a medias y seguirlo con la app recién abierta, la pantalla que endereza láminas enormes y un paseo por toda la app tocando los botones, con obreros y sin ellos. Necesita Node.js 22 o posterior.

Para correr solo una parte: `npm run test:navegador -- Guardado`, o el comienzo de cualquier otro nombre de los que imprime.

## ¿Cambió algo sin querer?

Con otra versión del proyecto en otra carpeta, por ejemplo la publicada (`git worktree add ../publicada v1.1.2`):

| Qué se compara | Con qué |
|---|---|
| El motor y la unión, número por número | `node src/pruebas/gemelos.mjs ../publicada/src`. Agregar `--cinta <carpeta>` para usar imágenes reales |
| La app en el navegador: posiciones, fotos guardadas y lámina final, píxel a píxel, con tiempos, memoria y datos escritos | `node src/pruebas/comparar.mjs ../publicada/src --fotos 200` |
| Pasar de una versión a otra con láminas guardadas, y seguir sin internet | `node src/pruebas/actualizar.mjs ../publicada/src` |

Las tres terminan con error si algo no coincide. [rendimiento.md](rendimiento.md) explica cómo leer las cifras.

La opción de enderezar láminas enormes se compara con la verdad, así que no necesita otra versión:

| Qué se comprueba | Con qué |
|---|---|
| Que cada foto llegue a su lugar, y que al volver a como estaba la lámina quede idéntica | `node src/pruebas/comparar.mjs --fotos 1000 --derecha` |
| Que con el teléfono fijo ninguna empeore, y cuántas empeoran si se había movido | `node src/pruebas/dobladas.mjs` |

## En el navegador

Con `npm start`, en <http://localhost:5190>:

| Qué cambió | Dónde comprobarlo |
|---|---|
| El motor | `/pruebas/banco.html`, con **tres semillas o más**, por ejemplo `7 101 411`. `/pruebas/partes.html` lo reparte entre varios navegadores; con `&calmado` prueba el modo que usa el teléfono |
| La nitidez | `/pruebas/banco.html`, botón «Medir la nitidez» |
| La unión | `/pruebas/union.html?caso=mano&muestra=rinon`, que compara con la verdad. Casos: `ideal`, `adaptador`, `mano`, `dura` |
| Cámara o pantallas | `/?simulada`: el microscopio simulado hace de cámara |
| La app de punta a punta | Con `/?simulada&fondo&inclinado#<código>` abierto, cargar `pruebas/recorrido.js` y llamar `recorrer({ mano, objetivo })` |
| La versión sin computador | `npm run bolsillo` la sirve como GitHub Pages. Abrirla una vez, cerrar el programa y recargar: debe seguir funcionando |
| Cómo se instala | `npm run bolsillo` y agregar `&como=iphone`, `iphone-chrome`, `iphone-otra`, `android`, `android-otra`, `computador` o `instalada` |
| El escaneo desde un video | Con `/?simulada&inclinado&pulso` a la vista, y **sin** `&fondo`, cargar `pruebas/recorrido.js` y `pruebas/video-simulado.js`, y llamar `probarVideo()` |
| Lo que no necesita microscopio | Con `npm run bolsillo` abierto, cargar `pruebas/paseo.js` y llamar `pasear()` |
| Una sesión grabada | `/pruebas/sesion.html`: cámara, pantalla, avisos y decisiones, momento a momento, y volver a unir sus fotos |

Opciones de la cámara simulada, que se pueden combinar: `&inclinado` (teléfono torcido, **usarlo siempre**), `&pulso` (en la mano), `&lente=0.06` (lente curvo y luz que cambia), `&sinmicro` (sin microscopio delante), `&fondo` (funciona aunque la ventana esté tapada), `&muestra`, `&objetivo` y `&semilla`. El código aparece en la terminal.

**Aceptable:** todas las situaciones superadas y **ninguna foto mal puesta**.

## Con imágenes reales

Una prueba real vale más que cien simuladas. Hay dos formas de repetirla:

- **Con la grabación de la app:** se copia en `mediciones/` y se abre en `/pruebas/sesion.html`. La que se comparte desde el teléfono es un `.zip` que ya trae esa carpeta.
- **Con un video de la pantalla del teléfono:** `herramientas/cinta.py` saca de él lo que veía la cámara, y `node src/pruebas/cinta.mjs <carpeta>` lo pasa por el motor. `herramientas/ver-video.mjs` además escribe lo que se dice, sin internet; necesita Python y un modelo Whisper en el equipo.

La carpeta `mediciones/` está fuera del repositorio a propósito: puede mostrar láminas de personas.

## Resultados

### Reales

Se ha usado en un iPhone y en un Android. Con el video de un escaneo real a 40×, en iPhone con adaptador, se midió el seguimiento: el motor pierde el lugar el 9 % del tiempo y lo recupera solo en pocos segundos. Esas imágenes no se publican, así que nadie de fuera puede repetir esa cifra; sí puede medir la suya con las herramientas de arriba. Son **pocos equipos**: hacen falta más microscopios y teléfonos.

La 1.2.0 se usó en un iPhone con una lámina real de 232 fotos, que se pudo volver a abrir y seguir escaneando. Ahí aparecieron los dos errores que corrige la 1.2.1. Sus causas se encontraron con dos videos de la pantalla, y se reproducen en `seguimiento.test.mjs` y en `Seguir donde quedó`. **Falta comprobar la 1.2.1 en un teléfono.**

### Simulados

| Prueba | Resultado |
|---|---|
| 28 situaciones con 3 semillas, en el modo del teléfono (`&calmado`) | 84 de 84 superadas, ninguna foto mal puesta. La 1.1.2 supera 81 |
| Las mismas, en el modo del simulador | 83 de 84. «Biopsias» con la semilla 411 no se supera en ese orden, y sola sí. En la 1.1.2 pasa lo mismo |
| Nitidez: 9 muestras con 3 niveles de ruido | 26 de 27. Falla en una lámina sin teñir, muy desenfocada |

| Unión, 20 fotos por caso | Desajuste habitual | Diferencia de color, de 255 |
|---|---|---|
| Con adaptador, teléfono inclinado | 0,8 px | 0,6 |
| En la mano, con giro y lente curvo | 0,6 px | 0,9 |
| Muy difícil | 2,5 px | 1,6 |

| App completa, teléfono inclinado | Fotos en 40 s | Peor foto ya unida, de 640 px |
|---|---|---|
| Adaptador, colon a 10× | 20 | 2,7 px |
| Adaptador, colon a 40× | 6 | 1,4 px |
| En la mano, riñón a 10× | 22 | 4,8 px |
| En la mano, piel a 10× | 16, en 30 s | 6,7 px |

| Sin computador, teléfono emulado e inclinado, en la mano | Fotos en 30 s | Peor foto ya unida |
|---|---|---|
| Riñón a 10×, grabando en el teléfono | 22 | 3,5 px |
| Piel a 10×, con el servidor apagado y sin internet | 18 | 3,2 px |

| Desde un video simulado, en la mano e inclinado, a 10× | Fotos | Peor foto, sin unir |
|---|---|---|
| Colon, 24 s con pausas | 13, un solo lienzo | 10 px |
| Riñón, 16 s sin pausas | 9, un solo lienzo | 15 px |

La diferencia del video incluye el error de saber en qué instante exacto se tomó cada cuadro.

| Láminas grandes inventadas, ya unidas | Error habitual | La peor foto | La peor, respecto de sus vecinas |
|---|---|---|---|
| 50 | 0,3 | 1,2 | 0,7 |
| 100 | 3,5 | 10,1 | 3,6 |
| 200 | 1,3 | 5,3 | 1,6 |
| 500 | 22,9 | 65,9 | 10,4 |
| 1 000 | 36,4 | 109 | 12,6 |
| 2 500 | 41,1 | 402 | 47,5 |

Con cientos de fotos la forma general se deforma un poco, aunque no se ven costuras. Ver [rendimiento.md](rendimiento.md#contra-la-verdad).

El orden en que se corren las situaciones cambia algo los resultados: para comparar dos versiones hay que usar el mismo reparto en las dos.

### Lo que esto no demuestra

- Que funcione con cualquier microscopio, teléfono o tejido.
- Que las medidas en micras sean exactas: hay que calibrar con una regla de microscopio.
- Que el enfoque automático baste a 100× con aceite: no se ha probado de verdad.
- Que lo corregido en la 1.2.1, enderezar una lámina enorme y el escaneo desde un video vayan bien en un teléfono real: se han comprobado en un computador, con cámara y teléfono simulados.
- Cuánto tarda en un teléfono una lámina de cientos de fotos: las cifras de [rendimiento.md](rendimiento.md) son de un computador.
- Que sirva para diagnosticar. No es su propósito.
