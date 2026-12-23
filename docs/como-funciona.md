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

## Unir las fotos

`nucleo/union.js` no confía en que las posiciones ni la luz sean perfectas: las mide.

1. Busca cientos de puntos iguales entre fotos vecinas y corrige a la vez posición, giro y tamaño de cada una, y la forma del lente, que es la misma para todas.
2. Compara el color donde se enciman y sobre el vidrio vacío. Así separa la sombra de la lámpara, que no cambia, del brillo y el color que el teléfono ajusta solo en cada foto.
3. En cada lugar usa sobre todo la foto que lo tiene más al centro. La mezcla es corta, para no ver tejido doble.

El color del tejido no se retoca aparte: solo se aplica la corrección medida de cada foto. Las fotos originales se conservan y la unión siempre se puede rehacer.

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
