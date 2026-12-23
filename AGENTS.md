# Guía técnica

Para continuar este proyecto, sea quien sea y con las herramientas que sea, con o sin internet. Antes conviene leer [README.md](README.md) y [docs/como-funciona.md](docs/como-funciona.md).

## Reglas del proyecto

1. **Los créditos son de personas y comunidades.** No agregar firmas automáticas de herramientas en ficheros, commits ni textos. Conservar los de OpenOpitas.
2. **Preguntar antes de borrar o publicar.** Ordenar de forma reversible está bien.
3. **Que se pueda continuar sin internet.** Nada de servicios obligatorios.
4. **Decir la verdad sobre lo probado.** Separar siempre lo simulado, lo real y lo no comprobado.
5. **Ningún dato de pacientes** en el repositorio. `mediciones/` queda fuera.
6. Interfaz, comentarios y nombres en **español claro**, sin tecnicismos en pantalla.

## Reglas del código

- **El motor (`src/nucleo/`) solo recibe imágenes.** Nunca posiciones ni alturas verdaderas del simulador. Tampoco toca la página.
- Sin dependencias ni compilación: HTML, CSS y JavaScript clásicos, un solo espacio global `Opitascopio`. Debe abrir con doble clic y funcionar en Safari de iOS 16.4 o posterior y en Chrome de Android.
- El orden de los `<script>` en `src/index.html` es el orden de carga. Todo lo que pida va también en la lista de `src/sw.js`; una prueba lo vigila.
- Código nuevo: una instrucción por línea, menos de 110 columnas, funciones cortas. Varios ficheros antiguos no lo cumplen; se van ordenando al tocarlos, no de golpe.
- A 40× y 100× **nunca** pedir la perilla grande: puede romper la lámina.
- Si una imagen no permite decidir (cortes seriados, tejido liso o borroso), **preguntar o marcarlo**, no adivinar.
- El servidor atiende solo en la red local e intenta dejar fuera las redes privadas virtuales. Lo que solo es para este equipo pasa por `esteEquipo`.

## Mapa

| Ruta | Qué hace |
|---|---|
| `src/nucleo/motor.js` | Une todo: seguimiento, fotos, pérdida y reencuentro |
| `src/nucleo/registro.js` | Compara imágenes y las coloca |
| `src/nucleo/lente.js` | Aprende y quita la deformación: inclinación del teléfono y curva. Solo con cámara real (`calmado`) |
| `src/nucleo/union.js` | Unión definitiva: posición fina, luz y mezcla |
| `src/nucleo/nitidez.js`, `foco.js` | Mide el enfoque y decide qué pedir |
| `src/nucleo/ocular.js` | Reconoce el círculo del ocular |
| `src/nucleo/detectores.js`, `plan.js` | Problemas de luz y lentes; qué falta por capturar |
| `src/app/camara.js`, `microscopio-real.js` | La cámara, con la misma forma que el simulador |
| `src/app/escanear.js`, `pantallas.js`, `visor.js` | Pantallas |
| `src/app/creditos.js` | Versión, comunidad y personas que muestra la app |
| `src/app/grabadora.js`, `grabaciones.js` | Graba una sesión de prueba: la manda al computador o la guarda en el teléfono |
| `src/sw.js`, `src/app/instalar.js` | La app en el teléfono: sin internet y versiones nuevas |
| `src/app/guia-instalar.js`, `src/hoja.html` | Cómo instalarla, según el teléfono, y la hoja con el código QR |
| `src/app/video.js` | Arma una lámina con un video, por el mismo motor |
| `src/app/copias.js`, `zip.js` | Copia de seguridad y ficheros `.zip` |
| `src/app/entregar.js` | Compartir y descargar. Primero se prepara y después se comparte, dentro del toque |
| `src/app/lamina-html.js` | Una lámina en un solo HTML |
| `src/app/bolsillo.js`, `qr.js` | Lo que Ajustes solo muestra sin computador, y el código QR |
| `src/app/prueba-camara.js`, `medidas-camara.js` | Prueba de cámara y cómo se califica |
| `src/simulador/` | Microscopio y mano simulados, y catálogo de situaciones |
| `src/servidor/` | Certificado local, recepción de grabaciones, código QR, página de inicio y `.zip` |
| `src/paquete/` | Lanzadores e instrucciones que recibe quien descarga el `.zip` |
| `src/pruebas/` | Pruebas automáticas y páginas de comprobación |
| `herramientas/` | Escuchar y ver los videos que manda quien prueba, sin internet |

## Comandos

```
npm start                 # http://localhost:5190
npm run telefono          # https en la red local, para usar la cámara del teléfono
npm run bolsillo          # la versión sin computador, como la entrega GitHub Pages
npm test                  # pruebas automáticas
npm run paquete           # opitascopio.html y los .zip, en paquetes/
node herramientas/ver-video.mjs video.mov    # voz a texto e imágenes de cada momento
```

`ver-video` necesita `herramientas/equipo.json`: se copia `equipo-ejemplo.json` y se pone la ruta de un Python con `av numpy pillow torch transformers` y la del modelo `openai/whisper-large-v3-turbo`. Lo marcado «dudoso» puede ser un invento del modelo.

## Que el proyecto dure

[docs/continuidad.md](docs/continuidad.md): qué puede dejar de funcionar con los años y dónde se arregla, cómo cambiar de sitio y cómo pasarle el proyecto a alguien más.

## Comprobar un cambio

La tabla está en [docs/pruebas.md](docs/pruebas.md). Lo mínimo: `npm test`, y si cambia el motor, `/pruebas/banco.html` con tres semillas. Una foto mal puesta sin aviso es el peor fallo posible.

## Qué sigue

1. Probar con más microscopios y teléfonos, y reunir los resultados.
2. Calibrar la escala con una regla de microscopio. Hoy `escalaMedida` siempre responde que no, y toda medida se muestra como aproximada.
3. Probar en teléfonos reales la versión sin computador y el escaneo desde un video. Después, traducir la interfaz.
4. App nativa, solo si el navegador no enfoca bien a 40× o 100×.
