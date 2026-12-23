# Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
"""Convierte un video en algo que se puede leer: qué se dice, en qué momento, y qué se veía entonces.

Todo ocurre en este equipo, sin internet. Deja en la carpeta de salida:
  relato.md      lo que se dice, con su minuto y la imagen de ese momento
  relato.json    lo mismo, para programas
  hoja-01.jpg    imágenes en orden, con el minuto y la frase debajo
  cuadros/       cada imagen por separado, a mayor tamaño

Uso normal: node herramientas/ver-video.mjs video.mov
Necesita Python con av, numpy, pillow, torch y transformers, y un modelo Whisper ya descargado.
"""
import argparse
import contextlib
import io
import json
import os
import re
import sys
import time
from pathlib import Path

import av
import numpy as np
from PIL import Image, ImageDraw, ImageFont

HZ = 16000
LADO = 1280  # lado mayor de cada imagen guardada
MEMORIA_MINIMA = 3.5e9  # lo que Whisper turbo necesita libre en la tarjeta gráfica
INVENTOS = re.compile(r'gracias por ver|suscr[ií]b|subt[ií]tulos|amara\.org|hasta la pr[oó]xima', re.I)


def decir(texto):
    print(texto, flush=True)


def reloj(t):
    return f'{int(t // 60)}:{t % 60:04.1f}'


# ---------- sonido ----------

def leer_pista(ruta, indice):
    """Una pista de sonido a 16 kHz en un solo canal, colocada en su momento del video."""
    trozos, inicio = [], None
    with av.open(str(ruta)) as video:
        pista = video.streams.audio[indice]
        cero = (video.start_time or 0) / av.time_base
        conversor = av.AudioResampler(format='flt', layout='mono', rate=HZ)
        for cuadro in video.decode(pista):
            if inicio is None:
                inicio = max(0, (cuadro.time or 0) - cero)
            trozos += [c.to_ndarray().reshape(-1) for c in conversor.resample(cuadro)]
        trozos += [c.to_ndarray().reshape(-1) for c in conversor.resample(None)]
    if not trozos:
        return None
    return np.concatenate([np.zeros(int(inicio * HZ)), *trozos]).astype(np.float32)


def leer_sonido(ruta):
    """La pista con más volumen. Los iPhone nuevos añaden otra que casi nada puede abrir: esa se salta."""
    with av.open(str(ruta)) as video:
        cuantas = len(video.streams.audio)
    mejor, fuerza = None, 0
    for i in range(cuantas):
        try:
            x = leer_pista(ruta, i)
        except Exception as e:  # formato desconocido: se prueba con la siguiente
            decir(f'La pista de sonido {i + 1} no se pudo abrir: {e}')
            continue
        if x is not None and np.sqrt(np.mean(x**2)) > fuerza:
            mejor, fuerza = x, np.sqrt(np.mean(x**2))
    return mejor


def niveles(x, paso=0.05):
    """Volumen de la banda de la voz, en decibelios, cada 50 milésimas: así el ruido del cuarto molesta menos."""
    n = int(HZ * paso)
    y = x[: len(x) // n * n].reshape(-1, n) * np.hanning(n)
    hz = np.fft.rfftfreq(n, 1 / HZ)
    fuerza = np.abs(np.fft.rfft(y, axis=1))[:, (hz > 200) & (hz < 3400)] ** 2
    return 10 * np.log10(fuerza.sum(axis=1) / n**2 + 1e-10)


def emparejar_volumen(x):
    """Sube una voz grabada de lejos, sin que los golpes fuertes manden."""
    fuerte = np.percentile(np.abs(x), 99.5)
    return np.clip(x * min(30, 0.5 / max(fuerte, 1e-4)), -1, 1)


# ---------- voz a texto ----------

@contextlib.contextmanager
def turno_de_grafica(carpeta):
    """Dice si se puede usar la tarjeta gráfica. Si otro programa la reservó, no se la quita."""
    import torch
    if not torch.cuda.is_available() or torch.cuda.mem_get_info()[0] < MEMORIA_MINIMA:
        yield False
        return
    if not carpeta or not (Path(carpeta) / 'factory' / 'core' / 'gpu.py').exists():
        yield True
        return
    sys.path.insert(0, str(Path(carpeta).resolve()))
    from factory.core import gpu
    turno = gpu.lock('ver_video: voz a texto', timeout=5, free_first=False)
    try:
        turno.__enter__()
    except gpu.LockTimeout:
        yield False
        return
    try:
        yield True
    finally:
        turno.__exit__(None, None, None)


def reconocer(x, modelo, idioma, grafica):
    import torch
    from transformers import pipeline
    voz = pipeline(
        'automatic-speech-recognition',
        model=str(modelo),
        dtype=torch.float16 if grafica else torch.float32,
        device='cuda' if grafica else 'cpu',
    )
    opciones = {
        'task': 'transcribe',
        'condition_on_prev_tokens': False,  # un error no debe arrastrarse a las frases siguientes
        'temperature': (0.0, 0.2, 0.4, 0.6, 0.8),
        'compression_ratio_threshold': 1.35,
        'logprob_threshold': -1.0,
        'no_speech_threshold': 0.6,
    }
    if idioma != 'auto':
        opciones['language'] = idioma
    r = voz({'raw': x, 'sampling_rate': HZ}, return_timestamps=True, generate_kwargs=opciones)
    return r['chunks']


def ajustar_tiempos(db, a, b, fondo):
    """El modelo suele empezar la frase en el silencio anterior: se corre hasta donde de verdad hay voz."""
    limite = fondo + max(3, 0.4 * (np.percentile(db, 95) - fondo))
    fuerte = db[int(a / 0.05): int(b / 0.05) + 1] > limite
    seguido = [k for k in range(len(fuerte)) if fuerte[k: k + 6].sum() >= 4]
    if not seguido:
        return a, b
    return a + seguido[0] * 0.05, min(b, a + (seguido[-1] + 6) * 0.05)


def marcar_dudas(trozos, x):
    """En silencio, estos modelos inventan frases. Se marca lo que suena como el fondo, se repite o es típico."""
    db = niveles(x)
    fondo = np.percentile(db, 10)
    frases = []
    for c in trozos:
        a, b = c['timestamp']
        texto = c['text'].strip()
        if not texto or a is None:
            continue
        b = b or min(a + 5, len(x) / HZ)
        tramo = db[int(a / 0.05): int(b / 0.05) + 1]
        sobre_fondo = float(np.percentile(tramo, 80) - fondo) if len(tramo) else 0
        a, b = ajustar_tiempos(db, a, b, fondo)
        repetida = len(frases) > 1 and all(f['texto'] == texto for f in frases[-2:])
        duda = bool(sobre_fondo < 2 or repetida or INVENTOS.search(texto))
        frases.append({'de': round(a, 2), 'a': round(b, 2), 'texto': texto, 'duda': duda})
    return frases


# ---------- imagen ----------

def enderezar(cuadro):
    """Los teléfonos guardan el video acostado y anotan el giro aparte."""
    im = cuadro.to_image()
    im.thumbnail((LADO, LADO), Image.LANCZOS)
    giro = getattr(cuadro, 'rotation', 0) or 0
    return im.rotate(giro, expand=True) if giro else im


def leer_muestras(ruta, cada):
    """Recorre el video una vez y guarda una imagen comprimida cada cierto tiempo."""
    muestras, siguiente = [], 0
    with av.open(str(ruta)) as video:
        if not video.streams.video:
            return muestras
        pista = video.streams.video[0]
        pista.thread_type = 'AUTO'
        cero = (video.start_time or 0) / av.time_base
        for cuadro in video.decode(pista):
            t = (cuadro.time or 0) - cero
            if t < siguiente:
                continue
            siguiente = t + cada
            im = enderezar(cuadro)
            gris = np.asarray(im.convert('L').resize((192, 192)), dtype=np.float32)
            borde = np.abs(np.diff(gris, 2, axis=0)).mean() + np.abs(np.diff(gris, 2, axis=1)).mean()
            chica = gris.reshape(24, 8, 24, 8).mean(axis=(1, 3))
            bytes_ = io.BytesIO()
            im.save(bytes_, 'JPEG', quality=88)
            muestras.append({'t': t, 'jpg': bytes_.getvalue(), 'chica': chica, 'nitidez': float(borde)})
    return muestras


def elegir(muestras, frases, tope):
    """Qué imágenes valen la pena: donde alguien habla, donde cambia lo que se ve y, si no, cada 6 segundos."""
    if not muestras:
        return []
    ts = np.array([m['t'] for m in muestras])

    def nitida(t, margen=0.8):
        cerca = [i for i in range(len(ts)) if t <= ts[i] + 1e-6 and ts[i] <= t + margen]
        cerca = cerca or [int(np.argmin(np.abs(ts - t)))]
        return max(cerca, key=lambda i: muestras[i]['nitidez'])

    elegidas = {0}
    for f in frases:
        for t in np.arange(f['de'], max(f['a'] - 1, f['de'] + 0.1), 4):
            elegidas.add(nitida(t))
    cambios, ultima = [], muestras[0]['chica']
    for i, m in enumerate(muestras):
        distinto = float(np.abs(m['chica'] - ultima).mean())
        if distinto > 10:
            cambios.append((distinto, i))
            ultima = m['chica']
    for _, i in sorted(cambios, reverse=True)[: max(0, tope - len(elegidas))]:
        elegidas.add(nitida(ts[i], 0.5))
    orden = sorted(elegidas) + [len(ts) - 1]
    for a, b in zip(orden, orden[1:]):
        elegidas.update(nitida(t) for t in np.arange(ts[a] + 6, ts[b] - 3, 6))
    final = sorted(elegidas)
    if len(final) > tope:
        final = [final[int(k)] for k in np.linspace(0, len(final) - 1, tope)]
    return final


# ---------- resultado ----------

def letra(tam):
    for nombre in ('segoeui.ttf', 'DejaVuSans.ttf', 'Arial.ttf'):
        try:
            return ImageFont.truetype(nombre, tam)
        except OSError:
            pass
    return ImageFont.load_default(tam)


def partir(texto, fuente, ancho, lineas):
    salida, linea = [], ''
    for palabra in texto.split():
        prueba = f'{linea} {palabra}'.strip()
        if fuente.getlength(prueba) > ancho and linea:
            salida.append(linea)
            prueba = palabra
        linea = prueba
    salida.append(linea)
    if len(salida) > lineas:
        salida = salida[:lineas]
        salida[-1] += '…'
    return salida


def hacer_hojas(cuadros, carpeta):
    """Varias imágenes por hoja, en orden de lectura, con su minuto y lo que se decía."""
    if not cuadros:
        return []
    w, h = Image.open(carpeta / cuadros[0]['imagen']).size
    columnas, filas = (4, 2) if h > w else (2, 3)
    ancho = 1560 // columnas
    alto, pie = round(ancho * h / w), 92
    normal, fuerte = letra(17), letra(21)
    hojas, por_hoja = [], columnas * filas
    for n in range(0, len(cuadros), por_hoja):
        hoja = Image.new('RGB', (columnas * ancho, filas * (alto + pie)), 'white')
        lapiz = ImageDraw.Draw(hoja)
        for k, c in enumerate(cuadros[n: n + por_hoja]):
            x, y = k % columnas * ancho, k // columnas * (alto + pie)
            im = Image.open(carpeta / c['imagen'])
            im.thumbnail((ancho - 8, alto))
            hoja.paste(im, (x + 4, y))
            lapiz.text((x + 6, y + alto + 2), reloj(c['t']), fill='#b0124f', font=fuerte)
            for i, linea in enumerate(partir(c['dice'], normal, ancho - 14, 3)):
                lapiz.text((x + 6, y + alto + 27 + i * 21), linea, fill='#1b1433', font=normal)
        nombre = f'hoja-{n // por_hoja + 1:02d}.jpg'
        hoja.save(carpeta / nombre, quality=88)
        hojas.append(nombre)
    return hojas


def escribir_relato(carpeta, datos):
    L = [f"# {datos['video']}", '']
    L.append(f"Duración {reloj(datos['duracion'])}. {len(datos['cuadros'])} imágenes en {len(datos['hojas'])} hojas.")
    L += ['', '## Lo que se dice', '']
    if not datos['frases']:
        L.append('No se reconoció ninguna voz.')
    for f in datos['frases']:
        L.append(f"- **{reloj(f['de'])}** {f['texto']}{' *(dudoso)*' if f['duda'] else ''}")
    L += ['', '«Dudoso»: suena como el fondo, se repite o es típico; puede ser un invento del modelo.', '', '## Imágenes', '']
    for c in datos['cuadros']:
        L.append(f"- {reloj(c['t'])} [{c['imagen']}]({c['imagen']}){': ' + c['dice'] if c['dice'] else ''}")
    (carpeta / 'relato.md').write_text('\n'.join(L) + '\n', encoding='utf-8')
    (carpeta / 'relato.json').write_text(json.dumps(datos, ensure_ascii=False, indent=1), encoding='utf-8')


def escuchar(ruta, op):
    x = leer_sonido(ruta)
    if x is None or niveles(x).max() < -65:
        decir('El video no tiene sonido, o está en silencio')
        return []
    x = emparejar_volumen(x)
    with turno_de_grafica(op.cola) as grafica:
        decir(f"Escuchando {reloj(len(x) / HZ)} con {'la tarjeta gráfica' if grafica else 'el procesador'}…")
        return marcar_dudas(reconocer(x, op.modelo, op.idioma, grafica), x)


def principal():
    p = argparse.ArgumentParser(description='Convierte un video en texto e imágenes que se pueden leer.')
    p.add_argument('video', type=Path)
    p.add_argument('--salida', type=Path, required=True)
    p.add_argument('--modelo', type=Path, required=True, help='carpeta del modelo Whisper')
    p.add_argument('--cola', help='carpeta del proyecto que reparte la tarjeta gráfica, si hay uno')
    p.add_argument('--idioma', default='es', help='es, en… o auto')
    p.add_argument('--tope', type=int, default=96, help='máximo de imágenes')
    op = p.parse_args()
    t0 = time.time()
    (op.salida / 'cuadros').mkdir(parents=True, exist_ok=True)

    with av.open(str(op.video)) as video:
        duracion = (video.duration or 0) / av.time_base
    frases = escuchar(op.video, op)
    decir(f'{len(frases)} frases. Mirando las imágenes…')
    muestras = leer_muestras(op.video, max(0.4, duracion / 1200))
    cuadros = []
    for i in elegir(muestras, frases, op.tope):
        t = muestras[i]['t']
        nombre = f'cuadros/{int(t * 10):05d}.jpg'  # décimas de segundo
        (op.salida / nombre).write_bytes(muestras[i]['jpg'])
        dice = ' '.join(f['texto'] for f in frases if f['de'] - 0.5 <= t <= f['a'])
        cuadros.append({'t': round(t, 1), 'imagen': nombre, 'dice': dice})
    datos = {'video': op.video.name, 'duracion': round(duracion, 1), 'frases': frases, 'cuadros': cuadros}
    datos['hojas'] = hacer_hojas(cuadros, op.salida)
    escribir_relato(op.salida, datos)
    decir(f'Listo en {time.time() - t0:.0f} s: {op.salida}')


if __name__ == '__main__':
    os.environ.setdefault('HF_HUB_OFFLINE', '1')  # nunca sale a buscar nada a internet
    os.environ.setdefault('TRANSFORMERS_VERBOSITY', 'error')
    os.environ.setdefault('TQDM_DISABLE', '1')
    sys.stdout.reconfigure(encoding='utf-8')
    principal()
