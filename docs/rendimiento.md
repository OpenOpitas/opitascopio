# Rendimiento

Cuánto aguanta Opitascopio, qué cambió en la 1.2.0 y cómo comprobarlo o compararlo con otra versión.

## Qué se midió y qué no

- Las cifras son de **un computador** (de escritorio, de gama alta, con 20 hilos), en un navegador sin ventana y con láminas inventadas. Sirven para comparar versiones entre sí, no para saber cuánto tarda un teléfono.
- Ese computador hacía **otros trabajos a la vez**, a menudo al 100 %. Lo más perjudicado es «Unir y guardar», que reparte el trabajo entre núcleos que aquí no estaban libres.
- **En teléfonos reales falta medirlo.** Un teléfono es varias veces más lento, así que ahí los tiempos serán mayores. Lo que se escribe y lo que ocupa cada foto no depende de la velocidad.
- Lo que tarda varía de una corrida a otra: de cada tamaño se corrieron las dos versiones 4 veces, una detrás de la otra, y se muestra el mejor tiempo de cada una. Los datos escritos y las huellas no varían.

## El resultado es el mismo

Las dos versiones reciben exactamente las mismas imágenes. Al final se compara, con una huella que cambia si cambia un solo bit:

| | 50 fotos | 100 fotos | 200 fotos |
|---|---|---|---|
| Posición, giro y tamaño de cada foto | idéntico | idéntico | idéntico |
| Bytes de las fotos guardadas | idéntico | idéntico | idéntico |
| Lámina final, píxel a píxel, leída otra vez del almacenamiento | idéntico | idéntico | idéntico |
| Posiciones después de cerrar y volver a abrir | idéntico | idéntico | idéntico |

Además:

- El motor y la unión dan los mismos números, bit a bit, en 10 casos inventados y con las imágenes de un escaneo real a 40× en un iPhone (esas imágenes no se publican).
- Las 28 situaciones difíciles del simulador, con 3 semillas, terminan igual que en la 1.1.2, palabra por palabra: 83 de 84 superadas en las dos. En el modo del teléfono pasaba lo mismo, las 84 idénticas, hasta que se arregló lo de la tercera excepción: ahora se superan las 84, y la 1.1.2 supera 81.
- La lámina exportada a tamaño real, en TIFF y en PNG, tiene los mismos píxeles que el lienzo.

**Tres excepciones, a propósito:**

1. Con **más de 26 fotos** cambia cómo se busca el lugar perdido, porque lo anterior no funcionaba.
2. El lienzo que se ve **mientras se escanea** repinta antes las fotos que se movieron. El final no cambia.
3. Con la imagen **muy desenfocada**, la app ya no reinicia la guía del enfoque cada segundo: ahora sí llega a decir qué perilla girar.

## Contra la verdad

En una lámina inventada se sabe dónde se tomó cada foto. Esto es cuánto se aparta la unión, en píxeles de los 640 que mide una foto, sin contar el giro ni el tamaño de toda la lámina:

| Fotos | Error habitual | La peor foto | La peor, respecto de sus vecinas |
|---|---|---|---|
| 50 | 0,3 | 1,2 | 0,7 |
| 100 | 3,5 | 10,1 | 3,6 |
| 200 | 1,3 | 5,3 | 1,6 |
| 500 | 22,9 | 65,9 | 10,4 |
| 1 000 | 36,4 | 109 | 12,6 |
| 2 500 | 41,1 | 402 | 47,5 |

Con cientos de fotos **la forma general se deforma un poco**: con mil, la peor foto queda a 109 píxeles de su lugar en una lámina de 18 000, y alguna zona queda girada hasta 1,4 grados o estirada hasta 1,4 %. Donde dos fotos se enciman, coinciden tan bien como en una lámina pequeña, a 0,8 píxeles, así que no se ven costuras: lo que se curva es el conjunto. Es un límite que ya tenía la 1.1.2.

### Enderezarla

Con más de 200 fotos, la app ofrece enderezar la lámina si el teléfono estuvo fijo en el ocular todo el tiempo. [Cómo funciona](como-funciona.md#láminas-enormes-enderezarlas), y por qué pregunta en vez de hacerlo sola. La peor foto, antes y después, y lo que tarda:

| Fotos | Sin enderezar | Enderezada | Tarda |
|---|---|---|---|
| 500 | 65,9 px | 0,9 px | 8,4 s |
| 1 000 | 109 px | 1,1 px | 16,3 s |
| 2 500 | 402 px | 1,5 px | 45,4 s |

**Volver a como estaba deja la lámina idéntica**, píxel a píxel: se comprobó en todos los tamaños de la tabla.

¿Y si alguien dice que sí y no era cierto? Se probaron 200 láminas inventadas al azar, de 210 a 460 fotos, con el teléfono fijo y con el teléfono en movimiento. «Veces mejor» es cuánto se acerca la peor foto a su lugar:

| El teléfono estuvo… | Láminas | La app no puede | No hace falta | Enderezadas | Veces mejor | Quedaron peor |
|---|---|---|---|---|---|---|
| fijo | 40 | 1 | 9 | 30 | 57 (de 8,6 a 189) | 0 |
| con un temblor | 40 | 0 | 11 | 29 | 19 (de 3,8 a 66) | 0 |
| con un golpe | 40 | 15 | 4 | 21 | 22 (de 0,9 a 124) | 1 |
| resbalando de a poco | 40 | 6 | 8 | 26 | 17 (de 0,7 a 54) | 1 |
| vuelto a montar | 40 | 37 | 0 | 3 | 3,9 (de 0,5 a 7) | 1 |

Con el teléfono fijo o con un temblor pequeño, ninguna empeoró. Si se movió, 3 quedaron peor sin que las imágenes lo delaten: la que más, de 26 a 55 píxeles. Por eso se pregunta, y por eso se puede volver atrás. Se repite con `node src/pruebas/dobladas.mjs`.

**Falta probarlo con una lámina real grande.**

## De la 1.1.2 a la 1.2.0

Con 200 fotos:

| | 1.1.2 | 1.2.0 | Mejora |
|---|---|---|---|
| Escribir la última foto | 7 390 KB | 115 KB | 64 veces |
| Todo lo escrito al escanear | 764 MB | 23 MB | 33 veces |
| Volver a abrir la lámina para seguir | 3,5 s | 73 ms | 48 veces |
| Volver a verla entera | 3,5 s | 191 ms | 19 veces |
| Leer la lista de láminas | 11 ms | 1 ms | 11 veces |
| Unir y guardar | 17 s | 4,4 s | 3,9 veces |
| Guardar una foto | 90 ms | 33 ms | 2,7 veces |
| Colocar una foto | 70 ms | 38 ms | 1,9 veces |
| Cada imagen de la cámara | 3,7 ms | 1,9 ms | 2,0 veces |
| La imagen que más tardó | 53 ms | 14 ms | 3,7 veces |
| Memoria al terminar de escanear | 117 MB | 71 MB | 1,6 veces |

Con 100:

| | 1.1.2 | 1.2.0 | Mejora |
|---|---|---|---|
| Escribir la última foto | 3 653 KB | 112 KB | 33 veces |
| Todo lo escrito al escanear | 195 MB | 11,4 MB | 17 veces |
| Volver a abrir la lámina para seguir | 1,8 s | 32 ms | 55 veces |
| Volver a verla entera | 1,8 s | 87 ms | 20 veces |
| Leer la lista de láminas | 10 ms | 1 ms | 10 veces |
| Unir y guardar | 6,4 s | 2 s | 3,3 veces |
| Guardar una foto | 65 ms | 29 ms | 2,2 veces |
| Colocar una foto | 58 ms | 31 ms | 1,9 veces |
| Cada imagen de la cámara | 3,7 ms | 1,9 ms | 2,0 veces |
| La imagen que más tardó | 47 ms | 14 ms | 3,5 veces |
| Memoria al terminar de escanear | 76 MB | 67 MB | 1,1 veces |

Con 50, donde la gente empezó a notar que se trababa:

| | 1.1.2 | 1.2.0 | Mejora |
|---|---|---|---|
| Escribir la última foto | 1 785 KB | 111 KB | 16 veces |
| Todo lo escrito al escanear | 51 MB | 5,7 MB | 8,9 veces |
| Volver a abrir la lámina para seguir | 757 ms | 20 ms | 38 veces |
| Volver a verla entera | 757 ms | 44 ms | 17 veces |
| Leer la lista de láminas | 4 ms | 1 ms | 4,0 veces |
| Unir y guardar | 3,1 s | 1,4 s | 2,3 veces |
| Guardar una foto | 27 ms | 19 ms | 1,4 veces |
| Colocar una foto | 43 ms | 33 ms | 1,3 veces |
| Cada imagen de la cámara | 3,7 ms | 1,8 ms | 2,1 veces |
| La imagen que más tardó | 46 ms | 13 ms | 3,5 veces |
| Memoria al terminar de escanear | 55 MB | 50 MB | 1,1 veces |

Otras partes:

| | 1.1.2 | 1.2.0 |
|---|---|---|
| Volver a encontrar el lugar, con 100 fotos | casi nunca en 25 s | siempre, en 1,1 s o menos; con 1 000 fotos, en 2,4 s o menos |
| Abrir la app en un equipo frenado 4 veces | lista en 1,8 s, y la pantalla congelada más de 1 s | lista en 0,3 s, sin congelarse |
| Organizar fotos sueltas | hasta 60 | hasta 400; 200 en 5 s y 400 en 14 s |
| Memoria que deja por limpiar cada imagen de la cámara | 870 KB | 100 KB |
| Exportar la lámina a tamaño real | reducida a 4096 píxeles | completa, en TIFF y PNG |

No todo mejora lo mismo. Lo que crecía con cada foto es decenas de veces más ligero, y más cuanto mayor es la lámina. Las cuentas de cada imagen y de la unión ya estaban cerca de lo necesario: ahí la mejora es de unas 2 a 4 veces, porque dar el mismo resultado bit a bit no deja usar atajos.

## Hasta dónde llega

Solo la 1.2.0. La 1.1.2 no se midió más allá de 200: con cada foto vuelve a escribir unos 37 KB por cada una de las que ya hay, así que por cuenta, con mil escribiría 18 GB en total, y la última foto sola, 37 MB.

| Fotos | Cada imagen de la cámara | Escribir la última foto | Memoria | Unir y guardar | Volver a abrirla |
|---|---|---|---|---|---|
| 200 | 1,9 ms | 115 KB | 71 MB | 4,4 s | 73 ms |
| 500 | 1,8 ms | 122 KB | 86 MB | 11,9 s | 270 ms |
| 1 000 | 1,8 ms | 134 KB | 101 MB | 23,8 s | 430 ms |
| 2 500 | 2 ms | 169 KB | 178 MB | 68 s | 1,1 s |

No se llegó a un punto en que se rompa: la prueba más grande se paró en 2 500 fotos porque es mucho más de lo que alguien toma en una sesión. Lo primero que se acabaría es el espacio del teléfono: en estas láminas inventadas cada foto ocupa unos 0,55 MB con su parte del lienzo unido, así que mil son algo más de medio giga. En Ajustes se ve cuántas caben.

## Cómo compararla con otra versión

Sirve para cualquier copia del proyecto que conserve la misma estructura. Hace falta Node.js 22 o posterior y un navegador Chrome, Edge, Brave o Chromium.

```
git worktree add ../publicada v1.1.2
node src/pruebas/comparar.mjs ../publicada/src --fotos 200
```

Corre las dos, una después de la otra, con las mismas fotos. Dice si el resultado es idéntico, cuánto se aparta cada una de la verdad, y muestra las cifras lado a lado. Opciones: `--fotos`, `--semilla`, `--freno 4` para parecerse a un teléfono más lento, `--minutos` y `--json fichero`.

Para el motor y la unión solos, sin navegador, número por número y diciendo en qué momento cambia algo:

```
node src/pruebas/gemelos.mjs ../publicada/src
```

**Al leer las cifras:** una versión más rápida con huellas distintas no es mejor, es otra cosa. Primero hay que mirar que diga «IDÉNTICO» y, si no lo dice, cuál queda más cerca de la verdad.

## Qué se hizo

| Antes | Ahora |
|---|---|
| Con cada foto se volvía a escribir toda la lámina | Cada foto se escribe una vez; la ficha solo lleva las posiciones |
| Si una foto se movía 2 píxeles, se repintaba el lienzo entero, abriendo otra vez todas las fotos | Se repinta lo que se está mirando y rodea a esa foto |
| El plan de lo que falta se rehacía con todas las fotos | Se corrige solo donde algo cambió |
| Todo el lienzo unido estaba en memoria | Cuadros en varios tamaños, que se abren al mirarlos |
| La unión usaba un solo núcleo y bloqueaba la pantalla | Se reparte entre varios, a cada uno una zona de la lámina; la pantalla queda libre |
| Corregir las posiciones recorría cada ecuación completa, mil veces | Cada punto se guarda una vez y se suma en el mismo orden: 3 veces menos procesador |
| Los tres colores de todas las fotos se copiaban a cada núcleo | A cada uno su color, en 16 bits exactos: 3,6 veces menos memoria |
| Cada imagen de la cámara dejaba 870 KB de memoria por limpiar, hasta 26 MB por segundo | Se reutilizan los mismos espacios: deja 100 KB |
| Las miniaturas de los ejemplos se dibujaban al abrir la app | Ya vienen hechas |

Las cuentas optimizadas tienen al lado una versión lenta y evidente en `src/pruebas/piezas.test.mjs`: si alguna vez dejan de coincidir, `npm test` lo dice.
