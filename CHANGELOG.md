# Cambios

Las versiones siguen el [versionado semántico](https://semver.org/lang/es/).

## 1.2.1

Dos errores que aparecieron en un iPhone, con una lámina real de 232 fotos.

- Corregido: en láminas grandes la app **perdía el lugar aunque la imagen encajara**. A veces lo encontraba y lo soltaba cada segundo; otras, no volvía a encontrarlo hasta cerrar la app. Casi siempre un lado del ocular se ve algo más oscuro que el otro, y la app lo tomaba por un cambio de lámpara. Al avanzar lo iba acumulando, hasta quedarse sin contraste. Pasaba desde la 1.0.0, pero se necesitaban muchas fotos para notarlo.
- Si lleva un rato perdida, la app revisa sola su cuenta de la luz. Antes solo se arreglaba saliendo y volviendo a entrar.
- Corregido: **«Sigue donde quedaste» parecía empezar un escaneo nuevo**. Ahora abre directo en el lienzo. A 40× y 100×, si pasaron varias horas, recuerda cómo poner el objetivo sin romper la lámina.
- Si el teléfono quedó en otra posición, «Volver a encuadrar» sale en el mismo aviso.
- Abrir los controles del teléfono, empezar a grabar la pantalla o recibir una llamada ya no hace perder el lugar.
- Corregido: el aviso «Creo reconocerlo» se quedaba puesto aunque ya no reconociera nada.

Las láminas empezadas con versiones anteriores se siguen igual.

## 1.2.0

Hecha para láminas grandes. Con las mismas imágenes, cada posición y cada píxel salen iguales que en la 1.1.2. Las cifras, y cómo comprobarlas, en [docs/rendimiento.md](docs/rendimiento.md).

**Láminas de cientos o miles de fotos**

- Corregido: con unas 50 fotos la app empezaba a trabarse, y con 100 casi nunca volvía a encontrar el lugar si se perdía. Ahora lo encuentra en uno o dos segundos, también con mil.
- Cada foto se escribe una sola vez. Antes, con cada una se volvía a guardar toda la lámina.
- En la memoria solo está la parte del lienzo que se mira.
- La unión se reparte entre los núcleos del teléfono y guarda cada parte en cuanto está lista.
- Una lámina guardada se abre al instante, y la lista de láminas también: la app ya no se congela al arrancar.
- **Enderezar láminas enormes.** Con más de 200 fotos, la lámina puede quedar un poco curvada de punta a punta. Al terminar de unir, la app muestra cómo está y cómo quedaría derecha, y pregunta lo único que ella no puede saber: si el teléfono estuvo fijo en el ocular todo el tiempo. Con mil fotos, la peor pasa de estar a 109 píxeles de su lugar a 1,1. Las etiquetas, las medidas y los detalles se mueven con el tejido, y se puede volver a como estaba. Si no se usa, nada cambia.

**Que no se pierda nada**

- Mientras escaneas se ve «Guardado» con la hora. Si no se puede guardar, la foto espera en la memoria, se explica por qué y se vuelve a intentar sola en cuanto haya espacio. La lámina no se cierra sin preguntarte.
- Papelera: lo que borras se puede recuperar durante 30 días.
- Si la app se cierra a la mitad, la lámina queda como estaba antes de esa foto, nunca a medias.
- Dos ventanas abiertas ya no se pisan.
- Volver a unir no toca el lienzo anterior hasta que el nuevo está completo.
- Corregido: al salir mientras se armaba una lámina desde un video, un fallo del video podía borrarla entera.
- Corregido: una copia de seguridad con una lámina vacía no se podía recuperar. Las copias ya hechas también se arreglan.
- Copias de una sola lámina, solo de lo nuevo, o en varias partes si son muy grandes. Se pueden comprobar sin recuperarlas.
- Al recuperar una copia en un teléfono que ya tenía la lámina, se suman las etiquetas, medidas, apuntes y detalles de los dos lados.
- Una etiqueta que borraste ya no viaja dentro de la copia.
- En Ajustes: si el teléfono puede borrar tus láminas, cuántas fotos caben todavía y qué se puede liberar.

**Además**

- Corregido: con la imagen muy desenfocada, la app repetía «Espera un momento» y no llegaba a decir qué perilla girar.
- Unir sin microscopio: se escanea en el laboratorio y se une después, en cualquier parte.
- Lámina completa a tamaño real, sin perder nada: TIFF para QuPath, ImageJ y programas parecidos, y PNG.
- Organizar fotos que ya tenías: hasta 400 de una vez, antes 60.
- Buscar láminas por nombre, tinción, apunte o etiqueta, y poner de primeras las favoritas.
- Las etiquetas pueden llevar una explicación, que sale al estudiar, y las medidas se guardan.
- La pantalla no se apaga al volver de una llamada ni mientras se une.

Las láminas de versiones anteriores se abren igual. Una vez abiertas con esta, una versión anterior de la app ya no las sabe leer.

**Para quien programa:** `npm run comparar` y `npm run gemelos` miden y comparan dos versiones cualesquiera, y `npm run test:navegador` prueba el guardado y la app completa en un navegador real.

## 1.1.2

- El aviso de versión nueva sale solo en la pantalla principal, con un botón «Actualizar». La app también pregunta al volver a ella, sin tener que cerrarla.
- «Ajustes» lleva su nombre: antes era un engranaje sin texto.
- La versión en uso se ve en la pantalla principal, y con su código exacto en Ajustes y «Acerca de».
- Botón «Buscar versión nueva» en Ajustes.
- Corregido: a veces «Usar la versión nueva» no recargaba la app.
- Los nombres del equipo, en «Acerca de».

## 1.1.1

- Corregido: en iPhone no se podía exportar. El teléfono solo deja compartir en el instante de un toque, y la app tardaba más preparando el fichero. Ahora lo prepara primero y después ofrece «Compartir o guardar».
- Si compartir falla, la app lo dice y ofrece descargar.
- Las imágenes grandes ya no pasan del tamaño que admite un iPhone.

## 1.1.0

Funciona solo con el teléfono, sin computador. Probada con el simulador; falta probarla en teléfonos reales.

- Se instala desde un enlace o un código QR: la pantalla reconoce el teléfono y muestra qué tocar.
- Abre sin internet y avisa cuando hay una versión nueva.
- Hoja con el código QR, para imprimir o mandar como imagen.
- Escanear desde un video grabado con la cámara normal.
- Copia de seguridad de todas las láminas, para recuperarlas en este teléfono o en otro.
- Una lámina en un solo HTML, con zoom y etiquetas, que se abre sin internet.
- Las grabaciones de fallos se guardan en el teléfono y se comparten en un `.zip`.
- Código QR para que otra persona abra la app.

## 1.0.0

Primera versión pública, por OpenOpitas.

- Escaneo guiado con la cámara del teléfono, en iPhone y Android: seguimiento, foto automática y recuperación del lugar.
- Aprende la inclinación del teléfono sobre el ocular y la curva del lente mientras se prepara el microscopio.
- Unión de fotos con corrección de posición, giro, lente, sombra, brillo y color.
- Visor con aumentos, medidas, etiquetas, modo de estudio y detalles a mayor aumento.
- Exportación en PNG, TIFF con escala y datos en JSON.
- Microscopio simulado con 28 situaciones difíciles, para aprender y para probar cambios sin equipo.
- Grabación opcional de una sesión, para poder repetir un fallo.
- Paquete para Windows que no requiere instalar nada.
