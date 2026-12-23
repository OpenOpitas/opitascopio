/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Convierte una imagen de la cámara (canvas de 640 x 640) en los números que usa el motor.
   Una sola lectura de píxeles por cuadro: es lo más caro en un teléfono. */
Opitascopio.lector = (() => {
  const T = 64, N = 128; let cv, k, a, ka;
  /** desv: desplazamiento de cada parche dentro de su zona, para medir donde hay tejido. */
  function leer(im, { parches: conParches = true, desv = null } = {}) {
    if (!cv) { cv = document.createElement('canvas'); cv.width = T * 3 + N; cv.height = T * 3; k = cv.getContext('2d', { willReadFrequently: true }); a = document.createElement('canvas'); a.width = a.height = 320; ka = a.getContext('2d'); ka.imageSmoothingQuality = 'medium'; k.imageSmoothingQuality = 'medium'; }
    const F = im.width, p = F / 3; ka.drawImage(im, 0, 0, F, F, 0, 0, 320, 320); k.drawImage(a, 0, 0, 320, 320, T * 3, 0, N, N);
    if (conParches) for (let i = 0; i < 9; i++) k.drawImage(im, Math.round((i % 3 + .5) * p - T / 2 + (desv?.[i][0] || 0)), Math.round(((i / 3 | 0) + .5) * p - T / 2 + (desv?.[i][1] || 0)), T, T, (i % 3) * T, (i / 3 | 0) * T, T, T);
    const w = cv.width, d = k.getImageData(0, 0, w, T * 3).data, g = new Float32Array(N * N), rgb = new Float32Array(N * N * 3);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const q = (y * w + T * 3 + x) * 4, i = y * N + x; rgb[i * 3] = d[q]; rgb[i * 3 + 1] = d[q + 1]; rgb[i * 3 + 2] = d[q + 2]; g[i] = .3 * d[q] + .59 * d[q + 1] + .11 * d[q + 2]; }
    const g64 = new Float32Array(4096); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const i = y * 2 * N + x * 2; g64[y * 64 + x] = (g[i] + g[i + 1] + g[i + N] + g[i + N + 1]) / 4; }
    let parches = null;
    if (conParches) parches = Array.from({ length: 9 }, (_, z) => { const r = new Float32Array(T * T), ox = (z % 3) * T, oy = (z / 3 | 0) * T; for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const q = ((oy + y) * w + ox + x) * 4; r[y * T + x] = .3 * d[q] + .59 * d[q + 1] + .11 * d[q + 2]; } return r; });
    return { g128: g, g64, rgb, parches };
  }
  return { leer, N };
})();
