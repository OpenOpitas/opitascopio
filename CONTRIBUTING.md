# Cómo participar

[English](CONTRIBUTING.en.md)

Gracias por estar aquí. No hace falta saber programar para ayudar.

## Lo que más ayuda

1. **Probarlo con tu microscopio** y contar cómo te fue, con el formulario [«Mi microscopio»](https://github.com/openopitas/opitascopio/issues/new/choose). Que haya fallado es igual de útil.
2. **Adaptadores para imprimir en 3D** de tu modelo de microscopio.
3. **Traducir** la app o la documentación.
4. **Etiquetar láminas** o corregir nombres de estructuras.
5. **Código**: errores, rendimiento, accesibilidad.

## Si algo falló

La app puede grabar lo que pasó, y eso vale más que cualquier descripción:

1. Ábrela con el código QR y acepta la grabación.
2. Cuando algo salga mal, toca **«Esto salió mal»**.
3. Al terminar, en el computador toca **«Guardar resultados»**.

> [!WARNING]
> Ese fichero contiene imágenes de tu lámina. **No lo subas** si se ve una etiqueta, un nombre o cualquier dato de un paciente. Ante la duda, descríbelo con palabras.

## Cambiar el código

Necesitas Node.js 20 o posterior. No hay dependencias ni compilación.

```
npm start     # http://localhost:5190
npm test      # debe pasar antes de proponer un cambio
```

1. Lee la [guía técnica](AGENTS.md): el mapa del código y sus reglas.
2. Haz una rama con un cambio pequeño y un solo propósito.
3. Comprueba lo que toca según la tabla de [docs/pruebas.md](docs/pruebas.md). Si cambias el motor, prueba con tres semillas o más.
4. En el pull request di qué probaste de verdad, qué solo simulaste y qué no pudiste comprobar.
5. Agrega tu nombre en [AUTORES.md](AUTORES.md), si quieres.

### Reglas de la casa

- **Español claro** en la interfaz, los comentarios y los nombres. Sin tecnicismos en pantalla.
- **Sin dependencias.** Si crees que hace falta una, abre primero una propuesta.
- **Una foto mal puesta sin aviso es el peor fallo posible.** Si la imagen no permite decidir, se pregunta o se marca.
- **La verdad sobre lo probado**, siempre separando lo simulado de lo real.
- Los créditos son de personas y comunidades: no agregues firmas automáticas de herramientas en commits ni ficheros.

## Licencia de los aportes

Lo que aportes se publica con la misma licencia [Apache 2.0](LICENSE) del proyecto, según su sección 5. Aporta solo lo que tengas derecho a compartir. Los ficheros nuevos de código llevan esta línea al principio:

```
Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
```

Al participar aceptas el [código de conducta](CODE_OF_CONDUCT.md).
