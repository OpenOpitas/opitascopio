/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Encaja imágenes por su contenido: correlación cruzada normalizada con FFT.
   Sirve para seguir el movimiento en vivo, colocar cada foto y organizar fotos sueltas. */
Opitascopio.registro = (() => {
  const TIRA = 32; // columnas que se transforman juntas: caben en la memoria rápida del procesador

  class Correlador {
    constructor(N) {
      const P = this.P = N * 2;
      this.N = N;
      this.R = N > 64 ? 4 : 3;
      this.cos = new Float64Array(N);
      this.sen = new Float64Array(N);
      this.rev = new Uint16Array(P);
      for (let i = 0; i < N; i++) {
        this.cos[i] = Math.cos(2 * Math.PI * i / P);
        this.sen[i] = Math.sin(2 * Math.PI * i / P);
      }
      for (let i = 0; i < P; i++) {
        let x = i, y = 0;
        for (let b = 1; b < P; b <<= 1) {
          y = (y << 1) | (x & 1);
          x >>= 1;
        }
        this.rev[i] = y;
      }
      // borradores que se reusan en cada llamada: así no se llena la memoria del teléfono de basura
      this.tr = new Float64Array(P * P);
      this.ti = new Float64Array(P * P);
      this.gris = new Float32Array(N * N);
      this.cuadrado = new Float64Array(N * N);
      this.acumulado = new Float64Array((N + 1) * (N + 1));
      this.valores = new Float32Array((2 * N + 1) ** 2);
      this.exactos = new Float64Array(2 * N + 1);
    }

    /* ---------- transformada de Fourier ---------- */

    /** Transforma las primeras n filas, una por una. */
    filas(re, im, signo, n) {
      const { P, rev, cos, sen } = this;
      for (let o = 0; o < n * P; o += P) {
        for (let i = 0; i < P; i++) {
          const j = rev[i];
          if (j <= i) continue;
          const a = o + i, b = o + j, r = re[a], q = im[a];
          re[a] = re[b];
          re[b] = r;
          im[a] = im[b];
          im[b] = q;
        }
        for (let a = o; a < o + P; a += 2) { // primer nivel: solo sumas y restas
          const xr = re[a + 1], xi = im[a + 1];
          re[a + 1] = re[a] - xr;
          im[a + 1] = im[a] - xi;
          re[a] += xr;
          im[a] += xi;
        }
        for (let l = 4; l <= P; l <<= 1) {
          const m = l >> 1, k = P / l;
          for (let j = 0; j < m; j++) {
            const wr = cos[j * k], wi = signo * sen[j * k];
            for (let a = o + j; a < o + P; a += l) {
              const b = a + m, br = re[b], bi = im[b];
              const xr = br * wr - bi * wi, xi = br * wi + bi * wr, ar = re[a], ai = im[a];
              re[b] = ar - xr;
              im[b] = ai - xi;
              re[a] = ar + xr;
              im[a] = ai + xi;
            }
          }
        }
      }
    }

    /** Transforma las columnas x0 a x1 (sin incluir x1), varias a la vez, recorriendo la memoria en orden. */
    columnas(re, im, signo, x0, x1) {
      for (let x = x0; x < x1; x += TIRA) this.tira(re, im, signo, x, Math.min(x1, x + TIRA));
    }

    tira(re, im, signo, x0, x1) {
      const { P, rev, cos, sen } = this, n = x1 - x0;
      for (let i = 0; i < P; i++) {
        const j = rev[i];
        if (j <= i) continue;
        for (let a = i * P + x0, b = j * P + x0, fin = a + n; a < fin; a++, b++) {
          const r = re[a], q = im[a];
          re[a] = re[b];
          re[b] = r;
          im[a] = im[b];
          im[b] = q;
        }
      }
      for (let l = 2; l <= P; l <<= 1) {
        const m = l >> 1, k = P / l, salto = m * P;
        for (let j = 0; j < m; j++) {
          const wr = cos[j * k], wi = signo * sen[j * k];
          for (let i = j; i < P; i += l) {
            for (let a = i * P + x0, fin = a + n; a < fin; a++) {
              const b = a + salto, br = re[b], bi = im[b];
              const xr = br * wr - bi * wi, xi = br * wi + bi * wr, ar = re[a], ai = im[a];
              re[b] = ar - xr;
              im[b] = ai - xi;
              re[a] = ar + xr;
              im[a] = ai + xi;
            }
          }
        }
      }
    }

    /* ---------- preparar una imagen ---------- */

    /** Suma acumulada: después, la suma de cualquier recuadro cuesta cuatro lecturas. */
    integral(v, s = new Float64Array((this.N + 1) ** 2)) {
      const N = this.N, M = N + 1;
      for (let y = 0; y < N; y++) {
        let f = 0;
        for (let k = y * N, o = (y + 1) * M + 1, fin = k + N; k < fin; k++, o++) {
          f += v[k];
          s[o] = s[o - M] + f;
        }
      }
      return s;
    }

    /** Lugar vacío donde preparar una imagen. Quien prepara muchas seguidas puede reusarlo. */
    nueva() {
      const { N, P } = this, Q = N >> 3, M = (N + 1) ** 2;
      return {
        f: new Float64Array(N * N), re: new Float64Array(P * P), im: new Float64Array(P * P),
        bt: new Float32Array(Q * Q), s: new Float64Array(M), ss: new Float64Array(M), textura: 0,
      };
    }

    /** Quita el tono de alrededor y deja solo el detalle, en f. Devuelve su energía total. */
    detalle(gris, tapa, f) {
      const { N, R } = this, M = N + 1, g = tapa ? this.sinTapa(gris, tapa) : gris;
      const I = this.integral(g, this.acumulado);
      let e = 0;
      for (let y = 0; y < N; y++) {
        const y0 = Math.max(0, y - R), y1 = Math.min(N, y + R + 1);
        const arriba = y0 * M, abajo = y1 * M, alto = y1 - y0;
        for (let x = 0; x < N; x++) {
          const k = y * N + x;
          if (tapa?.[k]) {
            f[k] = 0;
            continue;
          }
          const x0 = x > R ? x - R : 0, x1 = x + R + 1 < N ? x + R + 1 : N;
          const suma = I[abajo + x1] - I[arriba + x1] - I[abajo + x0] + I[arriba + x0];
          const v = f[k] = g[k] - suma / ((x1 - x0) * alto);
          e += v * v;
        }
      }
      return e;
    }

    /** gris: N x N. tapa: máscara opcional de píxeles que no son de la muestra (mota, borde negro).
        filas: quita las bandas del parpadeo. en: dónde dejar el resultado, para no gastar memoria nueva. */
    preparar(gris, tapa, filas, en = this.nueva()) {
      const { N, P } = this, { f, re, im, bt } = en, e = this.detalle(gris, tapa, f);
      if (filas) this.quitarBandas(f);
      re.fill(0);
      im.fill(0);
      bt.fill(0);
      const Q = N >> 3, dos = this.cuadrado;
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const v = f[y * N + x], v2 = v * v;
          re[y * P + x] = v;
          dos[y * N + x] = v2;
          bt[(y >> 3) * Q + (x >> 3)] += v2 / 64; // detalle por bloque: evidencia
        }
      }
      this.filas(re, im, -1, N);
      this.columnas(re, im, -1, 0, P);
      this.integral(f, en.s);
      this.integral(dos, en.ss);
      en.textura = Math.sqrt(e / f.length);
      return en;
    }

    /** Lo tapado toma el tono medio de lo demás. */
    sinTapa(gris, tapa) {
      const g = this.gris;
      let m = 0, n = 0;
      for (let i = 0; i < g.length; i++) {
        g[i] = gris[i];
        if (tapa[i]) continue;
        m += g[i];
        n++;
      }
      m /= n || 1;
      for (let i = 0; i < g.length; i++) if (tapa[i]) g[i] = m;
      return g;
    }

    quitarBandas(f) {
      const N = this.N;
      for (let o = 0; o < N * N; o += N) {
        let m = 0;
        for (let x = 0; x < N; x++) m += f[o + x];
        m /= N;
        for (let x = 0; x < N; x++) f[o + x] -= m;
      }
    }

    /* ---------- comparar dos ---------- */

    /** Parecido con b corrida (dx, dy), una vez hecha la correlación. -1 si se enciman muy poco o es liso. */
    valor(a, b, dx, dy, mn) {
      const { N, P } = this, M = N + 1, w = N - Math.abs(dx), h = N - Math.abs(dy), n = w * h;
      if (n < mn || w < 4 || h < 4) return -1;
      const ax = dx > 0 ? dx : 0, bx = dx < 0 ? -dx : 0;
      const a0 = (dy > 0 ? dy : 0) * M + ax, a1 = a0 + h * M, b0 = (dy < 0 ? -dy : 0) * M + bx;
      const b1 = b0 + h * M;
      const { s, ss } = a, t = b.s, tt = b.ss;
      const sa = s[a1 + w] - s[a0 + w] - s[a1] + s[a0], sb = t[b1 + w] - t[b0 + w] - t[b1] + t[b0];
      const va = ss[a1 + w] - ss[a0 + w] - ss[a1] + ss[a0] - sa * sa / n;
      const vb = tt[b1 + w] - tt[b0 + w] - tt[b1] + tt[b0] - sb * sb / n;
      if (va < n * .02 || vb < n * .02) return -1;
      const r = this.tr[(dy < 0 ? dy + P : dy) * P + (dx < 0 ? dx + P : dx)];
      return (r / (P * P) - sa * sb / n) / Math.sqrt(va * vb);
    }

    /** Correlación de las dos. Solo se calculan las columnas que hacen falta, de x0 a x1. */
    correlacion(a, b, x0, x1) {
      const { P } = this, re = this.tr, im = this.ti, ar = a.re, ai = a.im, br = b.re, bi = b.im;
      for (let i = 0; i < P * P; i++) {
        re[i] = ar[i] * br[i] + ai[i] * bi[i];
        im[i] = ai[i] * br[i] - ar[i] * bi[i];
      }
      this.filas(re, im, 1, P);
      if (x0 >= 0 || x1 < 0) this.columnas(re, im, 1, x0 < 0 ? x0 + P : x0, (x0 < 0 ? x1 + P : x1) + 1);
      else {
        this.columnas(re, im, 1, x0 + P, P);
        this.columnas(re, im, 1, 0, x1 + 1);
      }
    }

    /** Una fila de parecidos: el mismo dy y todos los dx de x0 a x1. Es lo mismo que llamar a valor() muchas
        veces, pero sin repetir lo que no cambia. Los que se enciman menos de mn quedan en -1. Escribe en V
        desde o. */
    fila(a, b, dy, x0, x1, mn, V, o) {
      const { N, P, tr } = this, M = N + 1, h = N - Math.abs(dy), menos = Math.max(4, Math.ceil(mn / h));
      for (let k = o + x1 - x0; k >= o; k--) V[k] = -1;
      if (h < 4 || menos > N) return;
      const { s, ss } = a, t = b.s, tt = b.ss, fila = (dy < 0 ? dy + P : dy) * P, PP = P * P;
      const a0 = (dy > 0 ? dy : 0) * M, a1 = a0 + h * M, b0 = (dy < 0 ? -dy : 0) * M, b1 = b0 + h * M;
      for (let dx = Math.max(x0, menos - N), fin = Math.min(x1, N - menos); dx <= fin; dx++) {
        const w = N - (dx < 0 ? -dx : dx), n = w * h;
        if (n < mn) continue;
        const ax = dx > 0 ? dx : 0, bx = dx < 0 ? -dx : 0, aw = ax + w, bw = bx + w;
        const sa = s[a1 + aw] - s[a0 + aw] - s[a1 + ax] + s[a0 + ax];
        const sb = t[b1 + bw] - t[b0 + bw] - t[b1 + bx] + t[b0 + bx];
        const va = ss[a1 + aw] - ss[a0 + aw] - ss[a1 + ax] + ss[a0 + ax] - sa * sa / n;
        const vb = tt[b1 + bw] - tt[b0 + bw] - tt[b1 + bx] + tt[b0 + bx] - sb * sb / n;
        if (va < n * .02 || vb < n * .02) continue;
        V[o + dx - x0] = (tr[fila + (dx < 0 ? dx + P : dx)] / PP - sa * sb / n) / Math.sqrt(va * vb);
      }
    }

    /** Solo el mayor parecido, en cualquier desplazamiento. Sirve para elegir a cuáles vale la pena mirar
        bien. */
    pico(a, b, min) {
      const N = this.N, L = Math.floor(N * .88), mn = min * N * N, V = this.exactos;
      let m = -1;
      this.correlacion(a, b, -L, L);
      for (let dy = -L; dy <= L; dy++) {
        this.fila(a, b, dy, -L, L, mn, V, 0);
        for (let k = 0; k <= 2 * L; k++) if (V[k] > m) m = V[k];
      }
      return m;
    }

    /** Mejor desplazamiento de b respecto de a, en píxeles de esta escala. {x, y, radio}: dónde buscar. */
    comparar(a, b, { x = 0, y = 0, radio = 1e9, min = .13, lejos = 5 } = {}) {
      const N = this.N, L = Math.floor(N * .88), mn = min * N * N, V = this.valores;
      const x0 = Math.max(-L, Math.round(x - radio)), x1 = Math.min(L, Math.round(x + radio));
      const y0 = Math.max(-L, Math.round(y - radio)), y1 = Math.min(L, Math.round(y + radio));
      const w = x1 - x0 + 1, h = y1 - y0 + 1;
      if (w < 1 || h < 1) return { v: -1, dx: x, dy: y, v2: -1 };
      this.correlacion(a, b, x0 - 1, x1 + 1);
      let m = -1, mx = Math.round(x), my = Math.round(y), v2 = -1;
      const U = this.exactos;
      for (let dy = y0, k = 0; dy <= y1; dy++) {
        this.fila(a, b, dy, x0, x1, mn, U, 0);
        for (let i = 0; i < w; i++, k++) {
          const v = V[k] = U[i];
          if (v > m) {
            m = v;
            mx = x0 + i;
            my = dy;
          }
        }
      }
      for (let dy = y0, k = 0; dy <= y1; dy++) {
        const aparte = Math.abs(dy - my) > lejos;
        for (let dx = x0; dx <= x1; dx++, k++) if (V[k] > v2 && (aparte || Math.abs(dx - mx) > lejos)) v2 = V[k];
      }
      const val = (dx, dy) => this.valor(a, b, dx, dy, mn);
      const sub = (p, c, q) => {
        const d = p - 2 * c + q;
        return d < 0 && p > -1 && q > -1 ? Math.max(-.5, Math.min(.5, .5 * (p - q) / d)) : 0;
      };
      const fz = q => Math.atanh(Math.min(.999, Math.max(0, q))) * Math.sqrt(this.solape(mx, my));
      return {
        v: m, v2, unico: m > 0 ? 1 - fz(v2) / fz(m) : 0, cel: this.evidencia(a, b, mx, my),
        dx: mx + sub(val(mx - 1, my), m, val(mx + 1, my)),
        dy: my + sub(val(mx, my - 1), m, val(mx, my + 1)),
      };
    }

    /** Bloques del solape con detalle real en ambas imágenes. Sin evidencia, un buen parecido no prueba
        nada. */
    evidencia(a, b, dx, dy, u = 2.2) {
      const Q = this.N >> 3, ex = Math.round(dx / 8), ey = Math.round(dy / 8);
      let n = 0;
      for (let y = Math.max(0, ey); y < Math.min(Q, Q + ey); y++) {
        for (let x = Math.max(0, ex); x < Math.min(Q, Q + ex); x++) {
          if (a.bt[y * Q + x] > u && b.bt[(y - ey) * Q + x - ex] > u) n++;
        }
      }
      return n;
    }

    /** Parecido en un desplazamiento dado, tolerando +-2 píxeles. */
    parecido(a, b, dx0, dy0) {
      const N = this.N, f = a.f, g = b.f;
      let m = -1;
      for (let dy = Math.round(dy0) - 2; dy <= Math.round(dy0) + 2; dy++) {
        for (let dx = Math.round(dx0) - 2; dx <= Math.round(dx0) + 2; dx++) {
          const w = N - Math.abs(dx), h = N - Math.abs(dy);
          if (w < 6 || h < 6) continue;
          const ax = Math.max(0, dx), ay = Math.max(0, dy);
          let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
          for (let y = 0; y < h; y++) {
            for (let i = (ay + y) * N + ax, j = (ay + y - dy) * N + ax - dx, fin = i + w; i < fin; i++, j++) {
              const p = f[i], q = g[j];
              sa += p;
              sb += q;
              saa += p * p;
              sbb += q * q;
              sab += p * q;
            }
          }
          const n = w * h, va = saa - sa * sa / n, vb = sbb - sb * sb / n;
          m = Math.max(m, (sab - sa * sb / n) / Math.sqrt(va * vb + 1e-9));
        }
      }
      return m;
    }

    solape(dx, dy) {
      const N = this.N;
      return Math.max(0, N - Math.abs(dx)) * Math.max(0, N - Math.abs(dy)) / (N * N);
    }
  }
  /** Gira y escala una imagen N x N alrededor de su centro (ang en radianes). */
  function transformar(g, N, ang, esc = 1, o = new Float32Array(N * N)) {
    if (Math.abs(ang) < 1e-4 && Math.abs(esc - 1) < 1e-4) return g;
    const c = Math.cos(ang) / esc, s = Math.sin(ang) / esc, m = (N - 1) / 2, tope = N - 1.001;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        let u = m + (x - m) * c + (y - m) * s, v = m - (x - m) * s + (y - m) * c;
        u = u < 0 ? 0 : u > tope ? tope : u;
        v = v < 0 ? 0 : v > tope ? tope : v;
        const a = u | 0, b = v | 0, p = u - a, q = v - b, i = b * N + a;
        o[y * N + x] = (g[i] * (1 - p) + g[i + 1] * p) * (1 - q) + (g[i + N] * (1 - p) + g[i + N + 1] * p) * q;
      }
    }
    return o;
  }
  /** Lo que aparece en el mismo sitio de todas las fotos está en un lente, no en la muestra. */
  function mascaraFija(grises, N = 128) {
    if (grises.length < 6) return null; const n = grises.length, L = grises.map(g => { let m = 0; for (const v of g) m += v; m /= g.length; return Float32Array.from(g, v => v / m); }), med = new Float32Array(N * N), v = new Float32Array(n);
    for (let i = 0; i < N * N; i++) { for (let k = 0; k < n; k++) v[k] = L[k][i]; v.sort(); med[i] = v[n >> 1]; }
    const o = [...med].sort((a, b) => a - b), c = o[o.length >> 1], u = Math.max(.16, 4 * (c - o[Math.floor(o.length * .2)])), t = new Uint8Array(N * N); let k = 0; for (let y = 3; y < N - 3; y++) for (let x = 3; x < N - 3; x++) if (med[y * N + x] < c - u) { k++; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) t[(y + b) * N + x + a] = 1; }
    return k > 6 && k < N * N * .3 ? t : null;
  }
  const c128 = new Correlador(128), c64 = new Correlador(64), c32 = new Correlador(32);
  const fuerza = e => Math.atanh(Math.min(.999, Math.max(0, e.v))) * Math.sqrt(c128.solape(e.dx, e.dy));

  /** Reparte el error entre todas las uniones. pos: arreglo de [x, y]; uniones: {i, j, dx, dy, w}.
      Cada foto solo mira sus propias uniones, y se detiene en cuanto ya nada se mueve. */
  function relajar(pos, uniones, vueltas = 60, fijo = 0) {
    const n = pos.length, desde = new Int32Array(n + 1), utiles = uniones.filter(e => pos[e.i] && pos[e.j]);
    for (const e of utiles) {
      desde[e.i + 1]++;
      if (e.j !== e.i) desde[e.j + 1]++;
    }
    for (let i = 0; i < n; i++) desde[i + 1] += desde[i];
    const m = desde[n], libre = desde.slice(), con = new Int32Array(m);
    const ex = new Float64Array(m), ey = new Float64Array(m), peso = new Float64Array(m);
    const anotar = (i, j, dx, dy, w) => {
      const k = libre[i]++;
      con[k] = j;
      ex[k] = dx;
      ey[k] = dy;
      peso[k] = w;
    };
    for (const e of utiles) {
      anotar(e.i, e.j, -e.dx, -e.dy, e.w);
      if (e.j !== e.i) anotar(e.j, e.i, e.dx, e.dy, e.w);
    }
    const X = Float64Array.from(pos, p => (p ? p[0] : 0)), Y = Float64Array.from(pos, p => (p ? p[1] : 0));
    for (let vuelta = 0; vuelta < vueltas; vuelta++) {
      let quietas = true;
      for (let i = 0; i < n; i++) {
        if (i === fijo) continue;
        let x = 0, y = 0, w = 0;
        for (let k = desde[i]; k < desde[i + 1]; k++) {
          x += (X[con[k]] + ex[k]) * peso[k];
          y += (Y[con[k]] + ey[k]) * peso[k];
          w += peso[k];
        }
        if (!w) continue;
        x /= w;
        y /= w;
        if (x !== X[i] || y !== Y[i]) quietas = false;
        X[i] = x;
        Y[i] = y;
      }
      if (quietas) break;
    }
    for (let i = 0; i < n; i++) if (pos[i]) pos[i] = [X[i], Y[i]];
    return pos;
  }
  /** Une grupos de la unión más segura a la menos segura, solo si todo lo que quedaría encimado concuerda.
      n: cuántas fotos. dame(i): el detalle de una, para comparar. */
  function resolver(n, dame, uniones, minimo = .45) {
    const pos = Array.from({ length: n }, () => [0, 0]), grupo = Array.from({ length: n }, (_, i) => i);
    const miembros = grupo.map(i => [i]), dudas = new Set();
    /** ¿Concuerda todo lo que se encimaría si el grupo gj se corre (mx, my)? */
    const revisar = (gi, gj, mx, my) => {
      let peso = 0, suma = 0, apoyo = 0, mal = 0;
      for (const a of miembros[gi]) {
        for (const b of miembros[gj]) {
          const dx = pos[b][0] + mx - pos[a][0], dy = pos[b][1] + my - pos[a][1], o = c128.solape(dx, dy);
          if (o < .06) continue;
          const v = c128.parecido(dame(a), dame(b), dx, dy);
          peso += o;
          suma += o * v;
          if (v > minimo) apoyo++;
          else if (o > .1 && v < .3) mal++;
        }
      }
      return { parecido: suma / peso, apoyo, mal };
    };
    for (const e of [...uniones].sort((a, b) => fuerza(b) - fuerza(a))) {
      const gi = grupo[e.i], gj = grupo[e.j];
      if (gi === gj || e.cel < 8 || e.unico < .12) continue;
      const mx = pos[e.i][0] + e.dx - pos[e.j][0], my = pos[e.i][1] + e.dy - pos[e.j][1];
      const { parecido, apoyo, mal } = revisar(gi, gj, mx, my);
      if (parecido < minimo || mal || (apoyo < 2 && fuerza(e) < .4)) continue;
      if (apoyo < 2) {
        dudas.add(e.i);
        dudas.add(e.j);
      }
      for (const b of miembros[gj]) {
        pos[b][0] += mx;
        pos[b][1] += my;
        grupo[b] = gi;
      }
      miembros[gi] = [...miembros[gi], ...miembros[gj]].sort((a, b) => a - b);
      miembros[gj] = [];
    }
    const buenas = uniones.filter(e => {
      const [ax, ay] = pos[e.i], [bx, by] = pos[e.j];
      return grupo[e.i] === grupo[e.j] && Math.hypot(bx - ax - e.dx, by - ay - e.dy) < 3;
    }).map(e => ({ ...e, w: fuerza(e) }));
    relajar(pos, buenas, 200, -1);
    const flojas = [...dudas].filter(i => buenas.filter(e => e.i === i || e.j === i).length < 2);
    return { pos, grupo, uniones: buenas, dudas: flojas };
  }

  /** Fotos sueltas, de 128 x 128 en gris, para averiguar dónde va cada una. Listas para comparar pesan 1,4
      MB, así que solo se tienen unas pocas a la vez: conviene pedir las parejas por grupos de vecinas. */
  class Sueltas {
    constructor(grises, { tapa = mascaraFija(grises), abiertas = 18 } = {}) {
      Object.assign(this, { grises, tapa, tope: abiertas });
      this.enteras = new Map();
      this.chicas = [];
      this.detalles = [];
    }

    entera(i) {
      const L = this.enteras;
      let p = L.get(i), lugar;
      if (p) L.delete(i);
      else {
        if (L.size >= this.tope) {
          const [vieja] = L.keys();
          lugar = L.get(vieja);
          L.delete(vieja);
        }
        p = c128.preparar(this.grises[i], this.tapa, false, lugar);
      }
      L.set(i, p);
      return p;
    }

    chica(i) {
      return this.chicas[i] ??= (() => {
        const g = this.tapa ? c128.sinTapa(this.grises[i], this.tapa) : this.grises[i];
        const o = new Float32Array(1024);
        for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) o[(y >> 2) * 32 + (x >> 2)] += g[y * 128 + x] / 16;
        return c32.preparar(o);
      })();
    }

    detalle(i) {
      return this.detalles[i] ??= (() => {
        const f = new Float64Array(128 * 128);
        c128.detalle(this.grises[i], this.tapa, f);
        return { f };
      })();
    }

    /** Cuánto se parece, en una mirada rápida, la foto i a cada una de las que le siguen. */
    cribar(i) {
      return Float32Array.from({ length: this.grises.length - i - 1 }, (_, k) => (
        c32.pico(this.chica(i), this.chica(i + 1 + k), .13)));
    }

    /** Compara de verdad unas parejas [i, j]. Devuelve las que se parecen bastante. */
    comparar(pares, umbral = .4) {
      const L = [];
      for (const [i, j] of pares) {
        const m = c128.comparar(this.entera(i), this.entera(j));
        if (m.v > umbral) L.push({ i, j, ...m });
      }
      return L;
    }

    /** Coloca todas a partir de las uniones encontradas, en el orden (i, j). */
    juntar(uniones) {
      return resolver(this.grises.length, i => this.detalle(i), uniones);
    }
  }

  return { Correlador, c128, c64, c32, mascaraFija, transformar, relajar, resolver, Sueltas, fuerza };
})();
