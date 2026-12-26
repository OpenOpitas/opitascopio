<div align="center">

<img src="src/app/icono-192.png" width="112" alt="Logotipo de Opitascopio: una lupa con células">

# Opitascopio

**Tu teléfono y un microscopio, convertidos en un escáner de láminas histológicas.**

Un proyecto abierto de [OpenOpitas](https://github.com/openopitas) · [English](README.en.md)

[![Licencia Apache 2.0](https://img.shields.io/badge/licencia-Apache%202.0-40308c)](LICENSE)
[![Pruebas](https://github.com/openopitas/opitascopio/actions/workflows/pruebas.yml/badge.svg)](https://github.com/openopitas/opitascopio/actions/workflows/pruebas.yml)
![Sin dependencias](https://img.shields.io/badge/dependencias-ninguna-0b7350)

</div>

## Instalarla en tu celular

<a href="https://openopitas.github.io/opitascopio/"><img src="docs/imagenes/instalar.png" width="300" align="right" alt="Hoja con el código QR para instalar Opitascopio"></a>

1. **Desde el celular, abre <https://openopitas.github.io/opitascopio/>.** Si estás en un computador, apunta la cámara del celular al código.
2. **Sigue los tres pasos de la pantalla.** Reconoce tu teléfono y te muestra qué tocar.
3. **Ábrela con su icono,** como cualquier otra app.

Es gratis, no pide cuenta ni pasa por una tienda, y después funciona sin internet. No tienes que descargar nada de esta página de GitHub.

**¿Ya la tienes?** Cuando hay una versión nueva, la app lo avisa en la pantalla principal. Si no te aparece, mira [cómo actualizarla](docs/continuidad.md#si-usas-la-app).

¿La quieres en un salón o junto al microscopio? [Imprime la hoja con el código](https://openopitas.github.io/opitascopio/hoja.html).

<br clear="right">

## Qué es

Un escáner de láminas cuesta miles de dólares. Opitascopio hace algo parecido con lo que ya hay en un laboratorio o un salón de clase: apoyas el teléfono en el ocular, mueves la lámina con la mano y la app toma las fotos, las une y te deja una sola imagen grande para explorar, medir y anotar.

<div align="center">
<img src="docs/imagenes/escanear.jpg" width="230" alt="Pantalla de escaneo: el marco señala el siguiente lugar">
<img src="docs/imagenes/visor.jpg" width="230" alt="Visor: la lámina unida, con escala y aumentos">
<img src="docs/imagenes/laminas.jpg" width="230" alt="Lista de láminas guardadas">

<sub>Imágenes hechas con el microscopio simulado que viene incluido.</sub>
</div>

> [!IMPORTANT]
> Es para **estudiar y enseñar**. No está validado para diagnóstico y no es un dispositivo médico.

## Qué hace

- **Sigue la lámina mirando solo la imagen.** No necesita motores ni sensores: sirve casi cualquier microscopio.
- **Toma la foto sola** cuando la imagen está quieta y nítida, y te sugiere por dónde seguir.
- **Corrige el teléfono torcido.** Aprende cómo queda la cámara sobre el ocular y endereza cada imagen.
- **Une de verdad:** posición, giro, lente, sombra, brillo y color, medidos entre fotos vecinas.
- **Aguanta láminas grandes.** Probada en un computador con miles de fotos: tomar la última cuesta casi lo mismo que tomar la primera.
- **Cuida lo que haces.** Guarda cada foto en el momento, avisa si alguna no cupo, tiene papelera y hace copias de seguridad.
- **Te deja estudiar:** visor con aumentos, regla, etiquetas, preguntas y exportación en PNG, TIFF y datos.
- **Exporta la lámina completa a tamaño real,** sin perder nada, para QuPath o ImageJ.
- **Comparte la lámina en un solo HTML,** con zoom y etiquetas, que se abre sin internet.
- **También arma láminas desde un video** grabado con la cámara normal.
- **Es privada.** Sin cuentas ni anuncios, y nada sale a internet. Tus láminas quedan en el teléfono; si aceptas grabar una prueba, esa grabación queda en tu teléfono o en tu computador, según cómo la abras.

## Qué necesitas

| | |
|---|---|
| Teléfono | iPhone con iOS 16.4 o posterior, o Android con Chrome. **Recomendamos iPhone:** es donde más se ha probado |
| Microscopio | Cualquiera de luz transmitida, de 4× a 100×. Con aceite, a 100×, falta probarlo de verdad |
| Adaptador | Uno que sujete el teléfono al ocular. Sin él funciona, pero hay que apoyarlo muy firme |
| Computador | **No hace falta.** Solo si prefieres servir la app desde el tuyo: Windows o Mac, en la misma Wi-Fi |

## Empezar

### Solo con el teléfono

Es la forma más sencilla: [instálala en tu celular](#instalarla-en-tu-celular). La página solo entrega la app: tus fotos y láminas no salen del teléfono. Guarda una copia de vez en cuando, en **Ajustes → Copiar todo**, porque el navegador puede borrar sus datos.

### Desde un computador con Windows, sin instalar nada

1. Descarga `Opitascopio-…-Windows.zip` desde [Versiones](https://github.com/openopitas/opitascopio/releases) y extráelo.
2. Haz doble clic en **Iniciar prueba**.
3. Escanea con el teléfono el código que aparece y sigue la pantalla.

### Desde el código

Solo hace falta [Node.js](https://nodejs.org) 20 o posterior. No hay nada que compilar ni dependencias que instalar.

```
git clone https://github.com/openopitas/opitascopio.git
cd opitascopio
npm run telefono     # abre la app para usarla con tu teléfono
npm start            # solo en este computador, con un microscopio simulado
npm test             # pruebas automáticas
```

El navegador avisará de que la conexión no es privada. Es normal: el certificado lo crea tu propio computador, porque los teléfonos solo prestan la cámara a páginas `https`.

## Qué tan bien funciona

Se ha usado con teléfonos reales, un iPhone y un Android. Las cifras de esta tabla son de **pruebas simuladas**, donde se conoce la respuesta correcta:

| Prueba | Resultado |
|---|---|
| 28 situaciones difíciles, con 3 semillas de azar, como con un teléfono | 84 de 84 superadas, ninguna foto mal puesta |
| Desajuste habitual entre la lámina unida y la verdadera | menos de 1 píxel, en fotos de 640 |
| Teléfono en la mano, torcido y con pulso | entre 16 y 22 fotos en 30 a 40 segundos |
| Lámina armada desde un video de 24 segundos, en la mano | 13 fotos en un solo lienzo |

La versión sin computador ya se ha usado en un iPhone y en un Android. La 1.2.0 se usó en un iPhone con una lámina de 232 fotos. Lo corregido en la 1.2.1, enderezar láminas enormes y el escaneo desde un video se han comprobado en un computador: **falta probarlos en teléfonos reales**. Los detalles, y lo que **no** está demostrado, en [docs/pruebas.md](docs/pruebas.md).

## Límites

- **Las medidas en micras son aproximadas.** Todavía no se puede calibrar con una regla de microscopio.
- Muchos navegadores, como Safari, no dejan controlar el foco de la cámara; por eso a veces pide mover la perilla pequeña.
- Se ha probado con pocos microscopios. El tuyo puede comportarse distinto: [cuéntanoslo](CONTRIBUTING.md).
- Con cientos de fotos, la forma general de la lámina se deforma un poco: con mil, alrededor del 0,6 %. No se ven costuras, y si el teléfono estuvo fijo la app la puede enderezar.
- No cubre fluorescencia, contraste de fases, polarización ni estereoscopios.

## Participar

Buscamos sobre todo **microscopios distintos**: cuéntanos cómo te fue con el tuyo, aunque haya fallado. También hacen falta adaptadores para imprimir, traducciones, etiquetas de láminas y código. Empieza por [CONTRIBUTING.md](CONTRIBUTING.md).

| Documento | Para qué |
|---|---|
| [Cómo funciona](docs/como-funciona.md) | El motor, el lente y la unión, explicados |
| [Pruebas](docs/pruebas.md) | Cómo comprobar un cambio y qué resultados hay |
| [Rendimiento](docs/rendimiento.md) | Cuánto aguanta, con cifras, y cómo compararla con otra versión |
| [Ideas](docs/ideas.md) | Qué falta, qué se descartó y por qué |
| [Privacidad](docs/privacidad.md) | Qué se guarda, dónde, y qué cuidar con láminas de pacientes |
| [Guía técnica](AGENTS.md) | Mapa del código y reglas para cambiarlo |
| [Para que dure](docs/continuidad.md) | Actualizar la app, no perder láminas y continuar el proyecto dentro de años |
| [Mantenimiento](docs/mantenimiento.md) | Publicar versiones y administrar el repositorio |

## Créditos y licencia

Opitascopio es un proyecto de **[OpenOpitas](https://github.com/openopitas)**, comunidad abierta de investigación y desarrollo de código abierto. Las personas que lo hacen posible están en [AUTORES.md](AUTORES.md).

Se publica con la licencia [Apache 2.0](LICENSE): puedes usarlo, estudiarlo, cambiarlo y compartirlo, también en productos propios. A cambio, toda copia o versión modificada que distribuyas debe incluir la licencia, conservar los créditos de OpenOpitas que están en [NOTICE](NOTICE) e indicar qué cambiaste.

Si lo usas en una clase o una publicación, puedes citarlo con [CITATION.cff](CITATION.cff).
