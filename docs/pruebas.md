# Pruebas

## Automáticas

```
npm test
```

Comprueban, sin navegador, que todo el código se puede leer, que el motor sigue una lámina inventada con el teléfono torcido sin poner mal ninguna foto, y que el servidor, el código QR, el certificado y los paquetes funcionan. Corren también en cada propuesta de cambio.

## En el navegador

Con `npm start`, en <http://localhost:5190>:

| Qué cambió | Dónde comprobarlo |
|---|---|
| El motor | `/pruebas/banco.html`, con **tres semillas o más**, por ejemplo `7 101 411`. `/pruebas/partes.html` lo reparte entre varios navegadores; con `&calmado` prueba el modo que usa el teléfono |
| La nitidez | `/pruebas/banco.html`, botón «Medir la nitidez» |
| La unión | `/pruebas/union.html?caso=mano&muestra=rinon`, que compara con la verdad. Casos: `ideal`, `adaptador`, `mano`, `dura` |
| Cámara o pantallas | `/?simulada`: el microscopio simulado hace de cámara |
| La app de punta a punta | Con `/?simulada&fondo&inclinado#<código>` abierto, cargar `pruebas/recorrido.js` y llamar `recorrer({ mano, objetivo })` |
| Una sesión grabada | `/pruebas/sesion.html`: cámara, pantalla, avisos y decisiones, momento a momento, y volver a unir sus fotos |

Opciones de la cámara simulada, que se pueden combinar: `&inclinado` (teléfono torcido, **usarlo siempre**), `&pulso` (en la mano), `&lente=0.06` (lente curvo y luz que cambia), `&sinmicro` (sin microscopio delante), `&fondo` (funciona aunque la ventana esté tapada), `&muestra`, `&objetivo` y `&semilla`. El código aparece en la terminal.

**Aceptable:** todas las situaciones superadas y **ninguna foto mal puesta**.

## Con imágenes reales

Una prueba real vale más que cien simuladas. Hay dos formas de repetirla:

- **Con la grabación de la app** («Guardar resultados»): se copia en `mediciones/` y se abre en `/pruebas/sesion.html`.
- **Con un video de la pantalla del teléfono:** `herramientas/cinta.py` saca de él lo que veía la cámara, y `node src/pruebas/cinta.mjs <carpeta>` lo pasa por el motor. `herramientas/ver-video.mjs` además escribe lo que se dice, sin internet; necesita Python y un modelo Whisper en el equipo.

La carpeta `mediciones/` está fuera del repositorio a propósito: puede mostrar láminas de personas.

## Resultados

### Reales

Se ha usado en un iPhone y en un Android. Con el video de un escaneo real a 40×, en iPhone con adaptador, se midió el seguimiento: el motor pierde el lugar el 8 % del tiempo y lo recupera solo en pocos segundos. Esas imágenes no se publican, así que nadie de fuera puede repetir esa cifra; sí puede medir la suya con las herramientas de arriba. Son **pocos equipos**: hacen falta más microscopios y teléfonos.

### Simulados

| Prueba | Resultado |
|---|---|
| 28 situaciones con 3 semillas, en el modo del teléfono | 84 de 84 superadas, ninguna foto mal puesta |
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

En un navegador sin ventana y sin tarjeta gráfica, «calor», «macro» y «escolar» pueden fallar con algunas semillas. Conviene repetirlas en uno normal antes de sacar conclusiones.

### Lo que esto no demuestra

- Que funcione con cualquier microscopio, teléfono o tejido.
- Que las medidas en micras sean exactas: hay que calibrar con una regla de microscopio.
- Que el enfoque automático baste a 100× con aceite: no se ha probado de verdad.
- Que sirva para diagnosticar. No es su propósito.
