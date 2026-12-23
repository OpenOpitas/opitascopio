/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Encaja imágenes por su contenido: correlación cruzada normalizada con FFT.
   Sirve para seguir el movimiento en vivo, colocar cada foto y organizar fotos sueltas. */
Opitascopio.registro = (() => {
  class Correlador {
    constructor(N) {
      const P = this.P = N * 2; this.N = N; this.cos = new Float64Array(N); this.sen = new Float64Array(N); this.rev = new Uint16Array(P); this.R = N > 64 ? 4 : 3;
      for (let i = 0; i < N; i++) { this.cos[i] = Math.cos(2 * Math.PI * i / P); this.sen[i] = Math.sin(2 * Math.PI * i / P); }
      for (let i = 0; i < P; i++) { let x = i, y = 0; for (let b = 1; b < P; b <<= 1) { y = (y << 1) | (x & 1); x >>= 1; } this.rev[i] = y; }
      this.tr = new Float64Array(P * P); this.ti = new Float64Array(P * P);
    }
    fft1(re, im, o, paso, signo) {
      const P = this.P, rev = this.rev;
      for (let i = 0; i < P; i++) { const j = rev[i]; if (j > i) { const a = o + i * paso, b = o + j * paso; let t = re[a]; re[a] = re[b]; re[b] = t; t = im[a]; im[a] = im[b]; im[b] = t; } }
      for (let l = 2; l <= P; l <<= 1) {
        const m = l >> 1, k = P / l;
        for (let j = 0; j < m; j++) {
          const wr = this.cos[j * k], wi = signo * this.sen[j * k];
          for (let i = 0; i < P; i += l) { const a = o + (i + j) * paso, b = a + m * paso, xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr; re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; }
        }
      }
    }
    fft2(re, im, signo, filas = this.P) { const P = this.P; for (let y = 0; y < filas; y++) this.fft1(re, im, y * P, 1, signo); for (let x = 0; x < P; x++) this.fft1(re, im, x, P, signo); }
    integral(v) { const N = this.N, M = N + 1, s = new Float64Array(M * M); for (let y = 0; y < N; y++) { let f = 0; for (let x = 0; x < N; x++) { f += v[y * N + x]; s[(y + 1) * M + x + 1] = s[y * M + x + 1] + f; } } return s; }
    suma(s, x0, y0, x1, y1) { const M = this.N + 1; return s[y1 * M + x1] - s[y0 * M + x1] - s[y1 * M + x0] + s[y0 * M + x0]; }
    /** gris: N x N. tapa: máscara opcional de píxeles que no son de la muestra (mota, borde negro). */
    preparar(gris, tapa, filas) {
      const N = this.N, P = this.P, R = this.R; let g = gris;
      if (tapa) { g = Float32Array.from(gris); let m = 0, n = 0; for (let i = 0; i < g.length; i++) if (!tapa[i]) { m += g[i]; n++; } m /= n || 1; for (let i = 0; i < g.length; i++) if (tapa[i]) g[i] = m; }
      const I = this.integral(g), f = new Float64Array(N * N); let e = 0;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const x0 = Math.max(0, x - R), y0 = Math.max(0, y - R), x1 = Math.min(N, x + R + 1), y1 = Math.min(N, y + R + 1), v = tapa?.[y * N + x] ? 0 : g[y * N + x] - this.suma(I, x0, y0, x1, y1) / ((x1 - x0) * (y1 - y0)); f[y * N + x] = v; e += v * v; }
      if (filas) for (let y = 0; y < N; y++) { let m = 0; for (let x = 0; x < N; x++) m += f[y * N + x]; m /= N; for (let x = 0; x < N; x++) f[y * N + x] -= m; } // quita bandas de parpadeo
      const re = new Float64Array(P * P), im = new Float64Array(P * P); for (let y = 0; y < N; y++) re.set(f.subarray(y * N, y * N + N), y * P);
      const Q = N >> 3, bt = new Float32Array(Q * Q); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) bt[(y >> 3) * Q + (x >> 3)] += f[y * N + x] ** 2 / 64; // detalle por bloque: evidencia
      this.fft2(re, im, -1, N); return { f, re, im, bt, s: this.integral(f), ss: this.integral(f.map(v => v * v)), textura: Math.sqrt(e / f.length) };
    }
    /** Mejor desplazamiento de b respecto de a, en píxeles de esta escala. {x, y, radio}: dónde buscar. */
    comparar(a, b, { x = 0, y = 0, radio = 1e9, min = .13, lejos = 5 } = {}) {
      const N = this.N, P = this.P, re = this.tr, im = this.ti;
      for (let i = 0; i < P * P; i++) { re[i] = a.re[i] * b.re[i] + a.im[i] * b.im[i]; im[i] = a.im[i] * b.re[i] - a.re[i] * b.im[i]; }
      this.fft2(re, im, 1);
      const L = Math.floor(N * .88), mn = min * N * N, val = (dx, dy) => {
        const w = N - Math.abs(dx), h = N - Math.abs(dy), n = w * h; if (n < mn || w < 4 || h < 4) return -1;
        const ax = Math.max(0, dx), ay = Math.max(0, dy), bx = Math.max(0, -dx), by = Math.max(0, -dy), sa = this.suma(a.s, ax, ay, ax + w, ay + h), sb = this.suma(b.s, bx, by, bx + w, by + h);
        const va = this.suma(a.ss, ax, ay, ax + w, ay + h) - sa * sa / n, vb = this.suma(b.ss, bx, by, bx + w, by + h) - sb * sb / n; if (va < n * .02 || vb < n * .02) return -1;
        return (re[((dy + P) % P) * P + (dx + P) % P] / (P * P) - sa * sb / n) / Math.sqrt(va * vb);
      };
      const x0 = Math.max(-L, Math.round(x - radio)), x1 = Math.min(L, Math.round(x + radio)), y0 = Math.max(-L, Math.round(y - radio)), y1 = Math.min(L, Math.round(y + radio));
      const w = x1 - x0 + 1, h = y1 - y0 + 1; if (w < 1 || h < 1) return { v: -1, dx: x, dy: y, v2: -1 }; const V = new Float32Array(w * h); let m = -1, mx = Math.round(x), my = Math.round(y), v2 = -1;
      for (let dy = y0; dy <= y1; dy++) for (let dx = x0; dx <= x1; dx++) { const v = V[(dy - y0) * w + dx - x0] = val(dx, dy); if (v > m) { m = v; mx = dx; my = dy; } }
      for (let dy = y0; dy <= y1; dy++) for (let dx = x0; dx <= x1; dx++) if (Math.abs(dx - mx) > lejos || Math.abs(dy - my) > lejos) v2 = Math.max(v2, V[(dy - y0) * w + dx - x0]);
      const sub = (p, c, q) => { const d = p - 2 * c + q; return d < 0 && p > -1 && q > -1 ? Math.max(-.5, Math.min(.5, .5 * (p - q) / d)) : 0; };
      const fz = q => Math.atanh(Math.min(.999, Math.max(0, q))) * Math.sqrt(this.solape(mx, my)), unico = m > 0 ? 1 - fz(v2) / fz(m) : 0;
      return { v: m, v2, unico, cel: this.evidencia(a, b, mx, my), dx: mx + sub(val(mx - 1, my), m, val(mx + 1, my)), dy: my + sub(val(mx, my - 1), m, val(mx, my + 1)) };
    }
    /** Bloques del solape con detalle real en ambas imágenes. Sin evidencia, un buen parecido no prueba nada. */
    evidencia(a, b, dx, dy, u = 2.2) { const Q = this.N >> 3, ex = Math.round(dx / 8), ey = Math.round(dy / 8); let n = 0; for (let y = Math.max(0, ey); y < Math.min(Q, Q + ey); y++) for (let x = Math.max(0, ex); x < Math.min(Q, Q + ex); x++) if (a.bt[y * Q + x] > u && b.bt[(y - ey) * Q + x - ex] > u) n++; return n; }
    /** Parecido en un desplazamiento dado, tolerando +-2 píxeles. */
    parecido(a, b, dx0, dy0) {
      const N = this.N; let m = -1;
      for (let dy = Math.round(dy0) - 2; dy <= Math.round(dy0) + 2; dy++) for (let dx = Math.round(dx0) - 2; dx <= Math.round(dx0) + 2; dx++) {
        const w = N - Math.abs(dx), h = N - Math.abs(dy); if (w < 6 || h < 6) continue; const ax = Math.max(0, dx), ay = Math.max(0, dy); let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = a.f[(ay + y) * N + ax + x], q = b.f[(ay + y - dy) * N + ax + x - dx]; sa += p; sb += q; saa += p * p; sbb += q * q; sab += p * q; }
        const n = w * h; m = Math.max(m, (sab - sa * sb / n) / Math.sqrt((saa - sa * sa / n) * (sbb - sb * sb / n) + 1e-9));
      }
      return m;
    }
    solape(dx, dy) { const N = this.N; return Math.max(0, N - Math.abs(dx)) * Math.max(0, N - Math.abs(dy)) / (N * N); }
  }
  /** Gira y escala una imagen N x N alrededor de su centro (ang en radianes). */
  function transformar(g, N, ang, esc = 1) {
    if (Math.abs(ang) < 1e-4 && Math.abs(esc - 1) < 1e-4) return g; const o = new Float32Array(N * N), c = Math.cos(ang) / esc, s = Math.sin(ang) / esc, m = (N - 1) / 2;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = Math.max(0, Math.min(N - 1.001, m + (x - m) * c + (y - m) * s)), v = Math.max(0, Math.min(N - 1.001, m - (x - m) * s + (y - m) * c)), a = u | 0, b = v | 0, p = u - a, q = v - b, i = b * N + a; o[y * N + x] = (g[i] * (1 - p) + g[i + 1] * p) * (1 - q) + (g[i + N] * (1 - p) + g[i + N + 1] * p) * q; }
    return o;
  }
  /** Lo que aparece en el mismo sitio de todas las fotos está en un lente, no en la muestra. */
  function mascaraFija(grises, N = 128) {
    if (grises.length < 6) return null; const n = grises.length, L = grises.map(g => { let m = 0; for (const v of g) m += v; m /= g.length; return Float32Array.from(g, v => v / m); }), med = new Float32Array(N * N), v = new Float32Array(n);
    for (let i = 0; i < N * N; i++) { for (let k = 0; k < n; k++) v[k] = L[k][i]; v.sort(); med[i] = v[n >> 1]; }
    const o = [...med].sort((a, b) => a - b), c = o[o.length >> 1], u = Math.max(.16, 4 * (c - o[Math.floor(o.length * .2)])), t = new Uint8Array(N * N); let k = 0; for (let y = 3; y < N - 3; y++) for (let x = 3; x < N - 3; x++) if (med[y * N + x] < c - u) { k++; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) t[(y + b) * N + x + a] = 1; }
    return k > 6 && k < N * N * .3 ? t : null;
  }
  const c128 = new Correlador(128), c64 = new Correlador(64);
  const fuerza = e => Math.atanh(Math.min(.999, Math.max(0, e.v))) * Math.sqrt(c128.solape(e.dx, e.dy));

  /** Reparte el error entre todas las uniones. pos: arreglo de [x, y]; uniones: {i, j, dx, dy, w}. */
  function relajar(pos, uniones, vueltas = 60, fijo = 0) {
    for (let k = 0; k < vueltas; k++) for (let i = 0; i < pos.length; i++) {
      if (i === fijo || !pos[i]) continue; let x = 0, y = 0, w = 0;
      for (const e of uniones) { if (e.i === i && pos[e.j]) { x += (pos[e.j][0] - e.dx) * e.w; y += (pos[e.j][1] - e.dy) * e.w; w += e.w; } else if (e.j === i && pos[e.i]) { x += (pos[e.i][0] + e.dx) * e.w; y += (pos[e.i][1] + e.dy) * e.w; w += e.w; } }
      if (w) pos[i] = [x / w, y / w];
    }
    return pos;
  }
  /** Une grupos de la unión más segura a la menos segura, solo si todo lo que quedaría encimado concuerda. */
  function resolver(prep, uniones, minimo = .45) {
    const n = prep.length, pos = Array.from({ length: n }, () => [0, 0]), grupo = Array.from({ length: n }, (_, i) => i), C = c128, dudas = new Set();
    for (const e of [...uniones].sort((a, b) => fuerza(b) - fuerza(a))) {
      const gi = grupo[e.i], gj = grupo[e.j]; if (gi === gj || e.cel < 8 || e.unico < .12) continue; const mx = pos[e.i][0] + e.dx - pos[e.j][0], my = pos[e.i][1] + e.dy - pos[e.j][1]; let peso = 0, sum = 0, apoyo = 0, mal = 0;
      for (let a = 0; a < n; a++) if (grupo[a] === gi) for (let b = 0; b < n; b++) if (grupo[b] === gj) { const dx = pos[b][0] + mx - pos[a][0], dy = pos[b][1] + my - pos[a][1], o = C.solape(dx, dy); if (o < .06) continue; const v = C.parecido(prep[a], prep[b], dx, dy); peso += o; sum += o * v; if (v > minimo) apoyo++; else if (o > .1 && v < .3) mal++; }
      if (sum / peso < minimo || mal || (apoyo < 2 && fuerza(e) < .4)) continue; if (apoyo < 2) { dudas.add(e.i); dudas.add(e.j); }
      for (let b = 0; b < n; b++) if (grupo[b] === gj) { pos[b][0] += mx; pos[b][1] += my; grupo[b] = gi; }
    }
    const buenas = uniones.filter(e => grupo[e.i] === grupo[e.j] && Math.hypot(pos[e.j][0] - pos[e.i][0] - e.dx, pos[e.j][1] - pos[e.i][1] - e.dy) < 3).map(e => ({ ...e, w: fuerza(e) }));
    relajar(pos, buenas, 200, -1); return { pos, grupo, uniones: buenas, dudas: [...dudas].filter(i => buenas.filter(e => e.i === i || e.j === i).length < 2) };
  }
  /** Organiza fotos sueltas. grises: Float32Array(128*128). cancelar(): devuelve true para parar. */
  async function organizar(grises, avance = () => { }, cancelar = () => false, umbral = .4) {
    const tapa = mascaraFija(grises), prep = []; for (const g of grises) { prep.push(c128.preparar(g, tapa)); if (prep.length % 4 === 0) await new Promise(r => setTimeout(r)); }
    const n = prep.length, total = n * (n - 1) / 2, U = []; let k = 0, t = performance.now();
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const m = c128.comparar(prep[i], prep[j]); if (m.v > umbral) U.push({ i, j, ...m }); k++;
      if (performance.now() - t > 30) { avance(k, total, U.length); await new Promise(r => setTimeout(r)); if (cancelar()) return null; t = performance.now(); }
    }
    avance(total, total, U.length); return resolver(prep, U);
  }
  return { Correlador, c128, c64, mascaraFija, transformar, relajar, resolver, organizar, fuerza };
})();
