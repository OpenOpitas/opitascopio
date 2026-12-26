# Cómo funciona

La regla principal: **el motor solo recibe imágenes**. Nunca se le dice dónde está la lámina ni si está enfocada. Por eso el mismo motor sirve con una cámara real y con el microscopio simulado: solo cambia de dónde sale la imagen.

```
cámara o simulador → lector → motor → pantalla
                              ├ registro     dónde estoy, por parecido entre imágenes
                              ├ lente        cómo deforma la imagen este teléfono en este ocular
                              ├ nitidez      qué tan enfocada está cada una de 9 zonas
                              ├ foco         qué hacer si no está enfocada
                              ├ detectores   vidrio, luz, parpadeo, motas, teléfono corrido
                              └ plan         qué falta y por dónde ir

fotos guardadas → union → lienzo final
```

## Antes de tomar una foto

- Debe verse el círculo de luz del ocular, o la persona debe confirmar que el tejido llena la imagen.
- Hay tejido enfocado y la imagen está quieta.
- El lugar encaja con lo ya capturado. El hueco punteado es una sugerencia: si la persona se detiene donde hay tejido nuevo, la foto se toma ahí.

El mismo círculo sirve para compensar el pulso de la mano.

## El teléfono nunca queda recto

Medido en un uso real, cuyas imágenes no se publican: con el teléfono algo inclinado sobre el ocular, al mover la lámina media pantalla la imagen se agranda hasta un 10 % y parece girar 1 o 2 grados. Al volver al mismo punto, no había girado nada.

`nucleo/lente.js` describe eso con tres números: inclinación de lado, inclinación de arriba abajo y curva. Un punto a (x, y) del centro pasa a estar a (x, y) multiplicado por `1 + ix·x + iy·y + c·(x² + y²)`. Los aprende solo, comparando pedazos de la imagen mientras se mueve la lámina. En aquel uso real le bastó segundo y medio, y el desajuste entre imágenes vecinas bajó de entre 4 y 10 píxeles a cerca de 1.

## No perder el lugar

- Cada foto se compara tal como la vio la cámara, sin girarla.
- Si la referencia deja de reconocerse, se sigue el movimiento de una imagen a la siguiente.
- Si una foto no encaja, se pide una más cerca antes de darse por perdido.
- En tejido real, dos vecinas correctas se parecen entre 0,6 y 0,8, no 0,9 como en el simulador. Por eso también vale que el lugar no tenga rival.
- Solo se pregunta si es otro corte cuando se cruzó vidrio vacío: sin cruzarlo, el tejido es continuo.
- El brillo del mismo tejido en dos momentos dice si la lámpara cambió. Se compara **después de quitar la sombra del ocular**: si no, pasar de un lado más claro a uno más oscuro parece un cambio de lámpara, y ese error se multiplica en cada campo que se avanza.
- Si pasa segundo y medio perdido, se comprueba que esa cuenta de la luz sea posible: nada puede verse más claro que el vidrio.
- Si la cámara se corta un momento y llega todo negro, se espera hasta 5 segundos sin dar el lugar por perdido.

## Unir las fotos

`nucleo/union.js` no confía en que las posiciones ni la luz sean perfectas: las mide.

1. Busca cientos de puntos iguales entre fotos vecinas y corrige a la vez posición, giro y tamaño de cada una, y la forma del lente, que es la misma para todas.
2. Compara el color donde se enciman y sobre el vidrio vacío. Así separa la sombra de la lámpara, que no cambia, del brillo y el color que el teléfono ajusta solo en cada foto.
3. En cada lugar usa sobre todo la foto que lo tiene más al centro. La mezcla es corta, para no ver tejido doble.

El color del tejido no se retoca aparte: solo se aplica la corrección medida de cada foto. Las fotos originales se conservan y la unión siempre se puede rehacer.

## Cientos o miles de fotos

La regla: **lo que cuesta una foto no puede depender de cuántas hay**. Así se cumple en cada parte:

| Parte | Cómo |
|---|---|
| Plan de lo que falta (`nucleo/plan.js`) | Una cuadrícula que crece. Si una foto se mueve, solo se rehace lo que la rodea |
| Reencontrar el lugar (`nucleo/motor.js`) | Con muchas fotos no se comparan todas a la vez: primero las cercanas y, repartidas entre cuadro y cuadro, las que más se parecen en una imagen muy pequeña |
| Lienzo mientras se escanea (`app/teselas.js`) | Cuadros de 512 píxeles. Solo se guardan en memoria los que se miran, y se repintan solo los que cambiaron |
| Guardado (`app/almacen.js`) | Cada foto se escribe una vez. La ficha de la lámina solo lleva las posiciones, 24 bytes por foto |
| Unión (`app/mosaico.js`, `app/taller.js`) | Se reparte entre varios núcleos: a cada uno le toca una zona de la lámina, para no abrir la misma foto en dos sitios. Cada cuadro se guarda en cuanto está listo |
| Visor | El lienzo se guarda en varios tamaños, como un mapa: de lejos basta con los pequeños |

Todo eso cambió **cómo** se calcula, no **qué**: con las mismas imágenes, cada posición y cada píxel salen iguales a los de la versión 1.1.2. [rendimiento.md](rendimiento.md) explica cómo se comprueba.

Los «obreros» (`app/obrero.js`) son otros hilos del navegador. Si no los permite, por ejemplo al abrir la app con doble clic desde una carpeta, el mismo trabajo se hace en la página, de a poco, con el mismo resultado.

### Láminas enormes: enderezarlas

En una lámina de cientos de fotos la forma general se deforma un poco. Donde dos fotos se enciman coinciden bien, pero el error de medir el giro de cada una se va sumando de vecina en vecina: con mil fotos, alrededor del 0,6 % de punta a punta.

Se puede corregir (`quitarCurva`, en `nucleo/union.js`) si se sabe que el teléfono estuvo fijo en el ocular. Entonces el giro y el tamaño varían un poco de una foto a otra, pero no se van yendo. Cuánto varían se ve comparando vecinas; lo que se aparte más es error acumulado.

La app **no lo hace sola**. Comprueba que los puntos iguales sigan coincidiendo, pero eso no basta: si el teléfono de verdad se movió mucho, a veces las dos formas encajan igual de bien. Eso solo lo sabe quien escaneó, así que `app/curva.js` muestra las dos y se lo pregunta. Con menos de 200 fotos ni aparece.

Lo que la persona puso encima (etiquetas, medidas y detalles) se mueve con las fotos que tiene más cerca (`mudanza`), para que siga señalando la misma célula. La forma, el lienzo y lo anotado se guardan en un solo paso: si algo falla, la lámina queda como estaba.

La ficha de una lámina enderezada recuerda dónde va cada foto en las dos formas (`app/lugares.js`). Por eso se puede volver, y una copia de seguridad hecha antes de enderezarla suma sus etiquetas donde corresponde. Volver a como estaba usa los mismos números de la primera vez: queda idéntica.

## Que ninguna foto se pierda

- Una foto y la ficha que la nombra se escriben juntas: o quedan las dos o ninguna.
- Si no cabe, espera en la memoria, la pantalla dice «Sin guardar» y se vuelve a intentar con la siguiente foto, al volver a la lámina y al unir.
- Mientras quede alguna sin guardar, la lámina no se puede cerrar ni abrir otra sin que la persona decida qué hacer con ella.
- Al repetir una foto, la anterior solo se borra cuando la nueva ya está a salvo.
- Un lienzo nuevo no reemplaza al anterior hasta que está completo. Si a la mitad falta espacio, se quita lo que alcanzó a escribirse.

Cada una de estas reglas tiene su prueba en `src/pruebas/almacen.js`.

## Qué se guarda en el teléfono

En la base `opitascopio` del navegador:

| Tabla | Clave | Contenido |
|---|---|---|
| `laminas` | identificador | Nombre, tinción, etiquetas, posición de las fotos y `rev`, un número que sube con cada guardado |
| `fotos` | `[lámina, número]` | La foto, en JPEG, tal como se tomó |
| `fotos` | `[lámina, 'f', número]` | Lo que el motor sabe de esa foto, y su miniatura |
| `fotos` | `[lámina, 'mini']` | La miniatura de la lista |
| `teselas` | `[lámina, 'unión/nivel/x,y']` | Los cuadros del lienzo unido, en PNG |

- La foto y la ficha se escriben en un solo paso: si el teléfono se apaga a la mitad, no queda nada a medias.
- Si otra ventana guardó algo más nuevo, `rev` lo delata y no se escribe encima.
- Cada unión tiene su número. La lámina pasa a la nueva cuando está completa, y solo entonces se borra la anterior.
- Las láminas de versiones anteriores se leen igual y se pasan a esta forma solas, una por una.

## Decisiones

| Decisión | Motivo |
|---|---|
| Página web antes que app nativa | Sirve en iPhone y Android con un solo código, y es fácil de compartir |
| Teléfono sobre el ocular | Funciona con casi cualquier microscopio, sin modificarlo |
| Sin dependencias ni compilación | Se puede leer, abrir y continuar dentro de diez años, y sin internet |
| Enfoca primero el teléfono; después se pide la perilla pequeña | A 40× y 100× el objetivo casi toca la lámina: la perilla grande puede romperla |
| Preguntar si es el mismo corte | Dos cortes seguidos se parecen 0,91 y el mismo corte 0,94: ninguna imagen lo decide con seguridad |
| Muestra completa a 10× y detalles a 40× o 100× en el mismo lienzo | Una muestra de 15 × 15 mm a 100× serían decenas de miles de fotos |
| Mostrar qué tan segura es cada foto | Un error de colocación que no se ve es peor que un hueco |

## Lecciones aprendidas

- Un simulador puede compartir los errores de quien lo escribió. El nuestro suponía un teléfono recto y escondió el peor fallo; tres minutos de video real lo mostraron. Ante una queja, lo primero es conseguir imágenes reales y repetirlas.
- El ruido parece detalle fino. Una medida de nitidez probada sin ruido acertaba siempre, y no servía.
- Los tejidos repetitivos, como las criptas del colon, producen uniones falsas muy convincentes. Solo se busca donde la lámina pudo llegar en ese tiempo.
- Sobre vidrio vacío, la sombra de la lámpara no se mueve y hace creer que la lámina está quieta.
- Una zona sin detalle puede ser tejido liso o estar totalmente borrosa. Una imagen sola no lo distingue: se marca con «?».
- Probar con una sola semilla de azar ocultó fallos graves. Hay que usar varias.
- Probar siempre con pocas fotos también: con 20 el reencuentro tardaba menos de un segundo y con 100 casi nunca llegaba. Lo contó una persona que la usó de verdad, no las pruebas.
- Antes de acelerar algo, medirlo. Lo más lento al abrir la app no era el motor, sino dibujar las miniaturas de los ejemplos.
