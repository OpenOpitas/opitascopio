# Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
"""Saca de un video de la pantalla del teléfono lo que veía la cámara, para volver a pasarlo por el motor.

Sirve cuando quien prueba manda un video y no la grabación. Reconoce el recuadro de la app: blanco o verde mientras
sigue, rosado de puntos cuando se pierde. Deja en la carpeta de salida cinta.bin (128 x 128 en color por cuadro) y
cinta.json (el momento de cada uno). Después: node src/pruebas/cinta.mjs <carpeta>

Uso: python herramientas/cinta.py video.mp4 mediciones/cinta-nombre --de 36 --a 174
"""
import argparse
import json
from pathlib import Path

import av
import numpy as np
from PIL import Image

LADO = 128
ANCHO = 384  # las medidas de abajo valen para un video de este ancho


def corridas(m):
    """Por columna, el tramo seguido más largo de verdaderos y dónde empieza."""
    mejor, inicio, actual = (np.zeros(m.shape[1], int) for _ in range(3))
    for y, fila in enumerate(m):
        actual = np.where(fila, actual + 1, 0)
        gana = actual > mejor
        inicio = np.where(gana, y - actual + 1, inicio)
        mejor = np.where(gana, actual, mejor)
    return mejor, inicio


def recuadro_firme(a):
    """El marco blanco o verde. Devuelve (x, y, lado) de la imagen que encierra."""
    r, g, b = (a[:, :, i].astype(int) for i in range(3))
    verde = (g > 150) & (r < 140) & (b < 190) & (g - r > 50)
    borde = ((r > 195) & (g > 195) & (b > 190)) | verde
    largo, inicio = corridas(borde[290:720])
    c = np.where(largo > 95)[0]
    if len(c) < 2 or c[-1] - c[0] < 90:
        return None
    izq, der = [x for x in c if x - c[0] < 5], [x for x in c if c[-1] - x < 5]
    alto = min(largo[izq].max(), largo[der].max())
    if abs(alto - (c[-1] - c[0])) > 16:
        return None
    x, y = max(izq) + 2, 290 + max(inicio[izq].min(), inicio[der].min()) + 4
    return x, y, min(min(der) - x, alto - 6) - 1


def recuadro_perdido(a):
    """El marco rosado de puntos. La imagen llega justo al centro de la línea."""
    r, g, b = (a[:, :, i].astype(int) for i in range(3))
    rosa = np.clip(r - g - 60, 0, 90) * (b > g + 15) * (b < r - 60)
    zona = rosa[440:625, 120:264].astype(float)

    def orillas(suma):
        fuerte = np.where(suma > max(suma.max() * 0.45, 700))[0]
        if len(fuerte) < 2 or fuerte[-1] - fuerte[0] < 40:
            return None
        lados = []
        for centro in (fuerte[0], fuerte[-1]):
            k = np.arange(max(0, centro - 3), min(len(suma), centro + 4))
            lados.append((k * suma[k]).sum() / suma[k].sum())
        return lados

    v, h = orillas(zona.sum(1)), orillas(zona.sum(0))
    if not v or not h or abs((v[1] - v[0]) - (h[1] - h[0])) > 8:
        return None
    return 120 + h[0] + 2.5, 440 + v[0] + 2.5, ((v[1] - v[0]) + (h[1] - h[0])) / 2 - 4


def quitar_flecha(im):
    """La app dibuja una flecha rosada sobre la imagen: se tapa con el color de alrededor."""
    a = np.asarray(im).copy()
    r, g, b = (a[:, :, i].astype(int) for i in range(3))
    ys, xs = np.where((r > 180) & (g < 85) & (b > 85) & (b < 150))
    if len(ys) < 150:
        return im
    y, x = np.mgrid[: a.shape[0], : a.shape[1]]
    d = np.hypot(y - np.median(ys), x - np.median(xs))
    a[d < 24] = a[(d >= 24) & (d < 32)].mean(0)
    return Image.fromarray(a)


def principal():
    p = argparse.ArgumentParser(description='Saca de un video de pantalla lo que veía la cámara.')
    p.add_argument('video', type=Path)
    p.add_argument('salida', type=Path)
    p.add_argument('--de', type=float, default=0)
    p.add_argument('--a', type=float, default=1e9)
    p.add_argument('--cada', type=float, default=0.1)
    op = p.parse_args()
    op.salida.mkdir(parents=True, exist_ok=True)
    tiempos, cuadros, siguiente = [], [], op.de
    with av.open(str(op.video)) as video:
        video.seek(int(max(0, op.de - 3) * 1e6))
        for cuadro in video.decode(video=0):
            if cuadro.time < siguiente:
                continue
            if cuadro.time > op.a:
                break
            siguiente = cuadro.time + op.cada
            im = cuadro.to_image()
            if im.width != ANCHO:
                im = im.resize((ANCHO, round(im.height * ANCHO / im.width)), Image.LANCZOS)
            a = np.asarray(im)
            firme = recuadro_firme(a)
            caja = firme or recuadro_perdido(a)
            if not caja or caja[2] < 40:
                continue
            x, y, lado = caja
            n = max(LADO, round(lado))
            vista = im.transform((n, n), Image.EXTENT, (x, y, x + lado, y + lado), Image.BICUBIC)
            if firme and lado < 300:
                vista = quitar_flecha(vista)
            cuadros.append(np.asarray(vista.resize((LADO, LADO), Image.LANCZOS)))
            tiempos.append(round(cuadro.time, 3))
    np.stack(cuadros).astype(np.uint8).tofile(op.salida / 'cinta.bin')
    (op.salida / 'cinta.json').write_text(json.dumps({'t': tiempos}))
    print(f'{len(tiempos)} cuadros en {op.salida}')


if __name__ == '__main__':
    principal()
