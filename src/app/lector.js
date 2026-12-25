/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Convierte una imagen de la cámara (canvas de 640 x 640) en los números que usa el motor.
   Una sola lectura de píxeles por cuadro: es lo más caro en un teléfono. */
Opitascopio.lector = (() => {
  const T = 64, N = 128;
  const ANCHO = T * 3 + N; // los nueve recortes a la izquierda y la imagen reducida a la derecha
  let k = null, a = null, ka = null, mios = null;

  function preparar() {
    const cv = document.createElement('canvas');
    cv.width = ANCHO;
    cv.height = T * 3;
    k = cv.getContext('2d', { willReadFrequently: true });
    a = document.createElement('canvas');
    a.width = a.height = 320;
    ka = a.getContext('2d');
    ka.imageSmoothingQuality = k.imageSmoothingQuality = 'medium';
  }

  const nuevos = () => ({
    g128: new Float32Array(N * N), rgb: new Float32Array(N * N * 3),
    parches: Array.from({ length: 9 }, () => new Float32Array(T * T)),
  });

  /** desv: desplazamiento de cada parche dentro de su zona, para medir donde hay tejido. reusar: escribe
      siempre en los mismos lugares. Es lo normal al escanear: sin esto, cada segundo quedarían más de 10 MB
      por limpiar. Quien quiera conservar una lectura debe pedirla sin reusar. */
  function leer(im, { parches: conParches = true, desv = null, reusar = false } = {}) {
    if (!k) preparar();
    const F = im.width, p = F / 3, { g128: g, rgb, parches } = reusar ? (mios ??= nuevos()) : nuevos();
    ka.drawImage(im, 0, 0, F, F, 0, 0, 320, 320);
    k.drawImage(a, 0, 0, 320, 320, T * 3, 0, N, N);
    if (conParches) {
      for (let i = 0; i < 9; i++) {
        const x = Math.round((i % 3 + .5) * p - T / 2 + (desv?.[i][0] || 0));
        const y = Math.round(((i / 3 | 0) + .5) * p - T / 2 + (desv?.[i][1] || 0));
        k.drawImage(im, x, y, T, T, (i % 3) * T, (i / 3 | 0) * T, T, T);
      }
    }
    // sin recortes, solo se lee la mitad derecha: menos píxeles que traer
    const ox = conParches ? T * 3 : 0, w = N + ox;
    const d = k.getImageData(T * 3 - ox, 0, w, conParches ? T * 3 : N).data;
    for (let y = 0; y < N; y++) {
      for (let x = 0, q = (y * w + ox) * 4, i = y * N; x < N; x++, q += 4, i++) {
        const r = d[q], v = d[q + 1], b = d[q + 2];
        rgb[i * 3] = r;
        rgb[i * 3 + 1] = v;
        rgb[i * 3 + 2] = b;
        g[i] = .3 * r + .59 * v + .11 * b;
      }
    }
    const g64 = new Float32Array(4096); // esta sí es nueva: el motor la conserva como referencia
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const i = y * 2 * N + x * 2;
        g64[y * 64 + x] = (g[i] + g[i + 1] + g[i + N] + g[i + N + 1]) / 4;
      }
    }
    if (!conParches) return { g128: g, g64, rgb, parches: null };
    for (let z = 0; z < 9; z++) {
      const r = parches[z], o = ((z / 3 | 0) * T * w + (z % 3) * T) * 4;
      for (let y = 0; y < T; y++) {
        for (let x = 0, q = o + y * w * 4, i = y * T; x < T; x++, q += 4, i++) {
          r[i] = .3 * d[q] + .59 * d[q + 1] + .11 * d[q + 2];
        }
      }
    }
    return { g128: g, g64, rgb, parches };
  }
  return { leer, N };
})();
