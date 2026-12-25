# Ideas

Qué se ha pensado para Opitascopio, qué ya está y qué se descartó. Sirve para elegir por dónde seguir y para no volver a discutir lo mismo. ¿Tienes otra? [Cuéntala](https://github.com/openopitas/opitascopio/issues/new/choose).

## Ya están, desde la 1.2.0

| Idea | Qué gana la persona |
|---|---|
| Guardado en un solo paso, con letrero | Cada foto queda completa o no queda, y se ve cuándo está a salvo |
| Reintentar sin botar la foto | Si falta espacio, la foto espera en la memoria |
| Papelera de 30 días | Un borrado por error se arregla |
| Una sola ventana escribe | Dos ventanas abiertas no se pisan |
| Unir sin microscopio | Se escanea en el laboratorio y se une en casa |
| Unión con relevo | El lienzo anterior no se toca hasta que el nuevo está completo |
| Copia de una lámina, de lo nuevo, o en varias partes | Ficheros más pequeños y colecciones grandes |
| Comprobar una copia | Saber si sirve antes de borrar la app o cambiar de teléfono |
| Conservar las dos | Si la lámina de la copia trae otras fotos, no se pierde ninguna |
| Sumar lo anotado | Si trae las mismas fotos, se juntan las etiquetas, medidas y apuntes de los dos teléfonos |
| Recordatorio de copia | Avisa cuando hay varias láminas que solo están en el teléfono |
| Saber si el teléfono puede borrarlas | Está en Ajustes, con qué hacer |
| Liberar espacio | Solo lo que se puede rehacer: nunca las fotos |
| Buscar, favoritas y apuntes | Encontrar una lámina por nombre, etiqueta o apunte |
| Etiquetas con explicación | El porqué sale al estudiar |
| Medidas que se guardan | No hay que medir dos veces |
| Lámina completa a tamaño real | TIFF por cuadros y PNG, sin perder nada |

## Buenas para seguir

| Idea | Qué gana la persona | Tamaño |
|---|---|---|
| Calibrar con una regla de microscopio | Medidas en micras de verdad, no aproximadas | Mediano |
| Enderezar láminas enormes | Con mil fotos la peor queda a 109 píxeles de su lugar; se podría dejar en 1. [Detalles](#enderezar-láminas-enormes) | Mediano |
| Repaso espaciado | Repite las etiquetas que más falla | Mediano |
| Examen en un solo HTML | Se manda la lámina con preguntas y sin nombres | Mediano |
| Recorrido guiado | Paradas con texto, en orden, para una clase | Mediano |
| Comparar dos láminas | Normal y tinción especial, lado a lado | Mediano |
| Pasar solo las etiquetas | Un grupo suma etiquetas sin mandar la lámina | Pequeño |
| Pasar un microscopio por código QR | Todo el salón queda configurado | Pequeño |
| Tapar una zona antes de compartir | Cubrir una etiqueta sin repetir la foto | Mediano |
| Video que se retoma | Una llamada no obliga a empezar otra vez | Mediano |
| Deshacer que sobrevive al cierre | Corregir al día siguiente | Mediano |
| Hoja para imprimir | Imagen, escala y etiquetas en papel | Pequeño |
| Lámina para lector de pantalla | Las etiquetas en una lista, con su posición | Mediano |
| Letra grande y más contraste en toda la app | Se lee mejor | Pequeño |
| La app en inglés | Llega a más gente | Grande |
| Recibir una copia desde otra app | «Compartir → Opitascopio». Solo Android lo permite | Mediano |
| Copia automática a una carpeta | Sin acordarse. Solo Android y computadores | Mediano |

### Enderezar láminas enormes

La unión ancla el giro y el tamaño de cada foto a los que tenía al terminar de escanear. Con cientos de fotos esa ancla pesa más que los puntos medidos, y la lámina conserva una curva suave. Si se supone que el teléfono no fue girando a lo largo de la lámina, y se acepta solo cuando los puntos encajan igual de bien, el error de la peor foto baja así en láminas inventadas:

| Fotos | Hoy | Con la idea |
|---|---|---|
| 500 | 55 píxeles | 0,9 |
| 1.000 | 109 | 1,1 |
| 2.500 | 402 | 1,5 |

No está en la app porque cambia el resultado respecto de versiones anteriores y porque, en láminas angostas donde el teléfono de verdad se giró o se alejó mucho, a veces lo empeora sin que se pueda detectar: las imágenes encajan igual con las dos explicaciones. Lo más prometedor es ofrecerlo como opción, mostrando antes y después. Falta probarlo con una lámina real grande.

## Descartadas, y por qué

| Idea | Motivo |
|---|---|
| Conectar con Drive, Dropbox o parecidos | Exige cuentas, permisos y servicios ajenos. Con «Compartir» ya se puede guardar allí |
| Enlaces para compartir láminas | Exigen un servidor y moderación |
| Sincronizar en segundo plano | iPhone no lo permite y no hay con qué sincronizar |
| Copia espejo dentro del mismo navegador | Cuando borra, borra todo: no protege de nada |
| Copias cifradas por defecto | Una contraseña olvidada sería perderlo todo |
| Borrar solas las láminas viejas | Contradice lo principal: no perder láminas |
| Mezclar solas dos versiones de una lámina | Podría poner mal una foto sin avisar |
| Leer el código o la etiqueta del portaobjetos | Invita a guardar datos de pacientes |
| Contar o clasificar células | Sugiere un uso diagnóstico, y no está validado |
