# Cambios

Las versiones siguen el [versionado semántico](https://semver.org/lang/es/).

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
