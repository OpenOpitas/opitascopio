/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Detecta problemas mirando solo la imagen: luz, parpadeo, mota o burbuja fija, teléfono movido, lentitud.
   También separa tejido de vidrio comparando con el fondo, sin suponer que el vidrio es blanco. */
Opitascopio.detectores = (() => {
  const D = 10; // cuántos números describen la superficie del fondo
  const base = k => {
    const x = (k % 16 - 7.5) / 8, y = ((k >> 4) - 7.5) / 8, r = x * x + y * y;
    return [1, x, y, x * x, y * y, x * y, r * r, r * x, r * y, r * r * r];
  };
  const BASE = Float64Array.from({ length: 256 * D }, (_, i) => base((i / D) | 0)[i % D]);
  const evalua = (p, k) => {
    let s = 0;
    for (let i = 0; i < D; i++) s += p[i] * BASE[k * D + i];
    return s;
  };

  /** Resuelve el sistema de D x (D + 1) por eliminación. */
  function lineal(A) {
    const n = D;
    for (let i = 0; i < n; i++) {
      let m = i;
      for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[m][i])) m = k;
      [A[i], A[m]] = [A[m], A[i]];
      for (let k = i + 1; k < n; k++) {
        const f = A[k][i] / (A[i][i] || 1e-9);
        for (let j = i; j <= n; j++) A[k][j] -= f * A[i][j];
      }
    }
    const x = new Float64Array(n);
    for (let i = n - 1; i >= 0; i--) {
      let s = A[i][n];
      for (let j = i + 1; j < n; j++) s -= A[i][j] * x[j];
      x[i] = s / (A[i][i] || 1e-9);
    }
    return x;
  }

  /** De menor a mayor, sin tocar el original. Ordenar números en su propia lista es mucho más rápido. */
  const ordenar = v => Float32Array.from(v).sort();
  const N = 128, B = 16, L = 8; // 16 x 16 bloques de 8 px de la imagen reducida; cada bloque son 40 px de la foto
  class Detectores {
    constructor() { this.fondo = new Float32Array(B * B * 3); this.medido = false; this.gan = 1; this.prev = null; this.suma = null; this.n = 0; this.ult = null; this.fps = []; this.bandas = 0; this.negro = 0; this.sal = 0; this.tapa = null; this.tapa64 = null; this.fija = null; this.vistas = 0; }
    /** Color medio y textura de cada bloque. */
    bloques(rgb) {
      const o = new Float32Array(B * B * 3), te = new Float32Array(B * B), n = L * L;
      for (let k = 0; k < B * B; k++) {
        let r = 0, g = 0, b = 0, s2 = 0;
        for (let j = 0, q = ((k >> 4) * L * N + (k & 15) * L) * 3; j < L; j++, q += N * 3) {
          for (let i = q; i < q + L * 3; i += 3) {
            const v = rgb[i + 1];
            r += rgb[i];
            g += v;
            b += rgb[i + 2];
            s2 += v * v;
          }
        }
        o[k * 3] = r / n;
        o[k * 3 + 1] = g / n;
        o[k * 3 + 2] = b / n;
        te[k] = Math.sqrt(Math.max(0, s2 / n - (g / n) * (g / n))) / Math.max(20, g / n);
      }
      return { m: o, tex: te };
    }
    /** El fondo es suave: se ajusta una superficie cuadrática para no confundir tejido con sombra de la lámpara. */
    ajustarFondo() {
      const Q = this.model = [0, 1, 2].map(c => this.superficie(c));
      this.liso = new Float32Array(768);
      for (let k = 0; k < 256; k++) for (let c = 0; c < 3; c++) this.liso[k * 3 + c] = Math.max(12, evalua(Q[c], k));
      this.plano = {};
    }
    superficie(c) {
      const w = new Float32Array(256).fill(1);
      let p = null;
      for (let it = 0; it < 4; it++) {
        const A = Array.from({ length: D }, (_, i) => {
          const f = new Float64Array(D + 1);
          f[i] = i > 5 ? .5 : 1e-4;
          return f;
        });
        for (let k = 0; k < 256; k++) {
          const v = this.fondo[k * 3 + c], o = k * D;
          for (let i = 0; i < D; i++) {
            const f = A[i], wb = w[k] * BASE[o + i];
            for (let j = 0; j < D; j++) f[j] += wb * BASE[o + j];
            f[D] += wb * v;
          }
        }
        p = lineal(A);
        if (this.medido) break;
        for (let k = 0; k < 256; k++) {
          const e = this.fondo[k * 3 + c] - evalua(p, k);
          w[k] = e < -3 ? .08 : e > 3 ? 1.6 : 1;
        }
      }
      return p;
    }
    /** Quita la sombra de la lámpara: deja la imagen como si la luz fuera pareja (vidrio = 200). */
    aplanar(g, N, o = new Float32Array(N * N)) {
      if (!this.liso) {
        o.set(g);
        return o;
      }
      const F = this.plano[N] ||= this.sombra(N), e = 1 / this.gan;
      for (let i = 0; i < o.length; i++) {
        const v = g[i] * F[i] * e;
        o[i] = v > 255 ? 255 : v;
      }
      return o;
    }
    /** Por cuánto se multiplica cada píxel de una imagen de N x N para quitarle la sombra. */
    sombra(N) {
      const o = new Float32Array(N * N), L = this.liso, k = N / 16;
      const y1 = Float64Array.from({ length: 256 }, (_, i) => .3 * L[i * 3] + .59 * L[i * 3 + 1] + .11 * L[i * 3 + 2]);
      for (let y = 0; y < N; y++) {
        const v = Math.max(0, Math.min(14.999, (y + .5) / k - .5)), b = v | 0, q = v - b;
        for (let x = 0; x < N; x++) {
          const u = Math.max(0, Math.min(14.999, (x + .5) / k - .5)), a = u | 0, p = u - a, i = b * 16 + a;
          const arriba = y1[i] * (1 - p) + y1[i + 1] * p, abajo = y1[i + 16] * (1 - p) + y1[i + 17] * p;
          o[y * N + x] = 200 / (arriba * (1 - q) + abajo * q);
        }
      }
      return o;
    }
    /** La lámpara está cambiando. Lo aprendido en este mismo cuadro se deshace: aún no se sabía. */
    avisarCambio() {
      this.cambiaLuz = true;
      if (this.medido || !this.previo) return;
      this.fondo = this.previo;
      this.previo = null;
      this.ajustarFondo();
    }
    /** ¿Es posible esa cuenta de la luz para una imagen? m: sus bloques. Nada se ve más claro que el vidrio, y casi
        siempre hay algo al menos la mitad de claro. Si no cabe entre esas dos, devuelve la que sale de lo más claro. */
    luzPosible(m, gan) {
      const claro = v => ordenar(Float32Array.from({ length: 256 }, (_, k) => v[k * 3 + 1]))[243];
      const suya = claro(m) / claro(this.liso);
      return !(suya > .02) || (gan > suya * .9 && gan < suya * 2) ? gan : suya;
    }
    /** Revisa la cuenta con lo que se ve ahora. Devuelve si estaba mal. */
    reponerLuz() {
      if (!this.liso || !this.blq) return false;
      const antes = this.gan;
      this.gan = this.luzPosible(this.blq.m, antes);
      return this.gan !== antes;
    }
    /** La persona mostró vidrio vacío: este es el fondo exacto. */
    fijarFondo(rgb) { const q = this.bloques(rgb); this.fondo = q.m; this.medido = true; this.gan = 1; this.ajustarFondo(); this.texVidrio = ordenar(q.tex)[230]; }
    /** La persona asegura que hay tejido aunque casi no se vea: se baja la exigencia. */
    masSensible() { this.sensible = true; }
    /** Cuánto se puede confiar en que rgb es vidrio vacío (0 a 1). */
    esVidrio(rgb) { const { tex } = this.bloques(rgb), o = ordenar(tex); return o[250] < .03 ? 1 : o[250] < .045 ? .5 : 0; }
    /** Vidrio sin ninguna duda: ni un bloque con textura. Sirve para aprender el fondo sin pedirlo. */
    vidrioSeguro(rgb) { const { m, tex } = this.bloques(rgb), md = ordenar(tex)[128]; let a = 0, b = 0; if (this.liso) for (let i = 1; i < 768; i += 3) { a += m[i]; b += this.liso[i] * this.gan; } const ok = Math.max(...tex) < Math.min(.045, md * 1.53) && a > b * .94; this.seguidos = ok ? (this.seguidos || 0) + 1 : 0; return this.seguidos >= 4; }
    /** Máscara de tejido de 16 x 16. Combina absorción de luz y textura, relativas al fondo. */
    tejido(rgb, ruido) {
      const { m, tex } = this.blq = this.bloques(rgb);
      const espera = this.cambiaLuz && this.vistas; // mientras la lámpara cambia, lo claro puede ser solo la lámpara
      this.cambiaLuz = false;
      if (!this.medido && !espera) { // fondo automático: lo más claro visto en cada lugar, suavizado con el conjunto
        this.previo = this.fondo.slice();
        const mx = [0, 1, 2].map(c => Float32Array.from({ length: 256 }, (_, k) => m[k * 3 + c]).sort()[243]);
        const G = this.fondo, e = 1 / this.gan; // el fondo se guarda como si la lámpara no hubiera cambiado
        for (let i = 0; i < G.length; i++) {
          const v = m[i] * e, claro = mx[i % 3] * e;
          G[i] = this.vistas ? Math.max(G[i] * .9996, v, claro * .72) : Math.max(v, claro * .82);
        }
        if (this.vistas++ % 6 === 0) this.ajustarFondo();
      }
      return this.mascara(m, tex, ruido, this.gan);
    }
    mascara(m, tex, ruido, gan) {
      const F = this.liso, o = new Uint8Array(B * B), od = new Float32Array(B * B), s = this.sensible ? .6 : 1, u = (this.medido ? .014 : .035) * s, ut = Math.max(this.medido ? (this.texVidrio || .01) * 1.5 : .03 * s, ruido / 200 * 1.6);
      for (let k = 0; k < B * B; k++) { let d = 0; for (let c = 0; c < 3; c++) d += -Math.log10(Math.max(2, m[k * 3 + c]) / Math.max(8, F[k * 3 + c] * gan)); od[k] = d / 3; const rx = (k % 16 - 7.5) / 8, ry = ((k >> 4) - 7.5) / 8, esq = !this.medido && rx * rx + ry * ry > 1.1 ? 2 : 1; o[k] = od[k] > u * esq || tex[k] > ut ? 1 : 0; if (this.tapa16?.[k]) o[k] = 0; }
      this.od = od; return o;
    }
    /** Señales del cuadro. pos: posición en el lienzo si se conoce; quieto: sin movimiento desde el anterior. */
    mirar(lec, { mov, dt, borroso }) {
      const g = lec.g128, r = {}; let neg = 0, tot = 0, s = 0, sat = 0;
      for (let i = 0; i < N; i++) for (const k of [i, (N - 1) * N + i, i * N, i * N + N - 1, 2 * N + i, (N - 3) * N + i, i * N + 2, i * N + N - 3]) { tot++; if (g[k] < 17) neg++; }
      for (let i = 0; i < g.length; i += 7) { s += g[i]; if (g[i] > 252) sat++; } s /= Math.ceil(g.length / 7); r.brillo = s; r.saturado = sat / Math.ceil(g.length / 7);
      this.negro += (neg / tot - this.negro) * .3; r.telefono = this.negro > .06; if (r.telefono) r.borde = this.centroClaro(g);
      // parpadeo: al superponer dos cuadros seguidos (ya alineados), cambian franjas horizontales enteras
      if (mov && this.prev && Math.abs(mov.dy) < 60 && Math.abs(mov.dx) < 60) {
        const dx = Math.round(mov.dx), dy = Math.round(mov.dy), f = []; for (let y = Math.max(0, -dy); y < Math.min(N, N - dy); y++) { let a = 0, b = 0; for (let x = Math.max(0, -dx); x < Math.min(N, N - dx); x++) { a += lec.liso[y * N + x]; b += this.prev[(y + dy) * N + x + dx]; } f.push(a / Math.max(1, b)); }
        const n = f.length; let sx = 0, sy = 0, sxy = 0, sxx = 0; f.forEach((q, i) => { sx += i; sy += q; sxy += i * q; sxx += i * i; }); const pe = (n * sxy - sx * sy) / (n * sxx - sx * sx), or = (sy - pe * sx) / n; let cr = 0; for (let i = 0; i < n; i++) { f[i] -= or + pe * i; if (i && f[i] * f[i - 1] < 0) cr++; }
        const m = 0; let v = 0, c = 0; for (let y = 0; y < f.length; y++) { v += (f[y] - m) ** 2; if (y > 1) c += (f[y] - m) * (f[y - 2] - m); } v /= f.length; c /= f.length * (v + 1e-9); this.bandas += ((Math.sqrt(v) > .018 && c > .8 && cr >= 3 && cr <= 24 ? 1 : 0) - this.bandas) * .15;
      }
      r.parpadeo = this.parp = this.bandas > (this.parp ? .3 : .55); this.prev = lec.liso;
      // algo fijo en la imagen mientras la escena cambia: está en un lente, no en el tejido.
      // No depende de saber la posición, porque una mancha grande justamente impide saberla.
      if (!borroso && !r.telefono && this.escenaNueva(lec.g64)) {
        const q = lec.g64, F = this.liso, S = this.suma ||= new Float32Array(4096), D = this.minimos ||= new Float32Array(4096).fill(2), A = this.act ||= new Float32Array(4096); this.n++;
        for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const b = ((y >> 2) * B + (x >> 2)) * 3, f = (.3 * F[b] + .59 * F[b + 1] + .11 * F[b + 2]) * this.gan || 200, i = y * 64 + x, v = A[i] = Math.min(1.1, q[i] / f); S[i] = Math.max(S[i] - .004, v); D[i] = Math.min(D[i] + .004, v); }
        // un punto del tejido se aclara en algún momento al moverse; una mota sigue oscura siempre
        if (this.n >= 8) this.buscarFija(S);
      }
      r.fija = this.fija; if (dt) { this.fps.push(dt); if (this.fps.length > 24) this.fps.shift(); } r.lento = this.fps.length > 20 && this.fps.reduce((a, b) => a + b) / this.fps.length > .12;
      return r;
    }
    /** ¿Cambió la escena desde la última muestra? Compara sin desplazar, por fuera de lo que ya se sabe fijo. */
    escenaNueva(g) { const p = this.ultE; if (!p) { this.ultE = g; return true; } let a = 0, b = 0, c = 0, ma = 0, mb = 0, n = 0; for (let i = 0; i < 4096; i += 3) { if (this.tapa64?.[i]) continue; ma += g[i]; mb += p[i]; n++; } ma /= n; mb /= n; let d = 0; for (let i = 0; i < 4096; i += 3) { if (this.tapa64?.[i]) continue; const x = g[i] - ma, y = p[i] - mb; a += x * x; b += y * y; c += x * y; d += Math.abs(x - y); } d /= n; if (d < 7 || c / Math.sqrt(a * b + 1) > .82) return false; this.ultE = g; return true; }
    buscarFija(S) {
      const o = ordenar(S), med = o[2048], u = med - Math.max(.2, (med - o[300]) * 2.2), q = new Uint8Array(4096); let n = 0; for (let i = 0; i < 4096; i++) if (S[i] < u) { q[i] = 1; n++; }
      // el grupo conectado más grande
      let mejor = null; const vis = new Uint8Array(4096); for (let i = 0; i < 4096; i++) if (q[i] && !vis[i]) { const p = [i], g = []; vis[i] = 1; while (p.length) { const k = p.pop(); g.push(k); for (const d of [1, -1, 64, -64]) { const j = k + d; if (j >= 0 && j < 4096 && q[j] && !vis[j]) { vis[j] = 1; p.push(j); } } } if (!mejor || g.length > mejor.length) mejor = g; }
      if (!mejor || mejor.length < 8) { this.fija = null; this.tapa = this.tapa64 = this.tapa16 = null; return; }
      const xs = mejor.map(k => k % 64), ys = mejor.map(k => k >> 6), an = Math.max(...xs) - Math.min(...xs) + 1, al = Math.max(...ys) - Math.min(...ys) + 1; if (Math.min(...xs) < 1 || Math.min(...ys) < 1 || Math.max(...xs) > 62 || Math.max(...ys) > 62) { this.fija = null; this.tapa = this.tapa64 = this.tapa16 = null; return; }
      // debe contrastar con lo que la rodea: si el entorno también es oscuro, es tejido
      const en = new Set(mejor), an2 = []; for (let y = Math.max(0, Math.min(...ys) - 4); y <= Math.min(63, Math.max(...ys) + 4); y++) for (let x = Math.max(0, Math.min(...xs) - 4); x <= Math.min(63, Math.max(...xs) + 4); x++) if (!en.has(y * 64 + x)) an2.push(S[y * 64 + x]);
      const mb = mejor.reduce((a, k) => a + S[k], 0) / mejor.length, ma = an2.sort((a, b) => a - b)[an2.length >> 1]; const cambia = mejor.reduce((a, k) => a + S[k] - this.minimos[k], 0) / mejor.length; if (ma - mb < .22 || cambia > .2) { this.fija = null; this.tapa = this.tapa64 = this.tapa16 = null; return; }
      if (!this.fija) { // en varios cuadros distintos debe verse aislada por sus cuatro lados: una capa del tejido sigue de largo por alguno
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), A = this.act, prom = (a, b, c, d) => { let s = 0, n = 0; for (let y = Math.max(0, c); y <= Math.min(63, d); y++) for (let x = Math.max(0, a); x <= Math.min(63, b); x++) { s += A[y * 64 + x]; n++; } return n ? s / n : 1; }, dentro = mejor.reduce((a, k) => a + A[k], 0) / mejor.length;
        const solo = Math.min(prom(x0 - 4, x0 - 2, y0, y1), prom(x1 + 2, x1 + 4, y0, y1), prom(x0, x1, y0 - 4, y0 - 2), prom(x0, x1, y1 + 2, y1 + 4)) - dentro > .1, c = this.cand, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; if (!c || Math.hypot(c.x - cx, c.y - cy) > 7) { this.cand = { x: cx, y: cy, si: +solo, no: +!solo }; return; } solo ? c.si++ : c.no++; c.x = cx; c.y = cy; if (c.si < 3 || c.no * 3 > c.si) { this.tapa = this.tapa64 = this.tapa16 = null; return; }
      }
      this.fija = { tipo: an > 18 && al > 18 ? 'burbuja' : 'mota', x: (Math.min(...xs) + an / 2) / 64, y: (Math.min(...ys) + al / 2) / 64, r: Math.max(an, al) / 128 };
      const t = this.tapa = new Uint8Array(N * N), t6 = this.tapa64 = new Uint8Array(4096), t1 = this.tapa16 = new Uint8Array(256), R = this.fija.r + .035;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (Math.hypot(x / N - this.fija.x, y / N - this.fija.y) < R) { t[y * N + x] = 1; t6[(y >> 1) * 64 + (x >> 1)] = 1; t1[(y >> 3) * B + (x >> 3)] = 1; }
    }
    olvidarFija() { this.cand = null; this.suma = this.minimos = this.ultE = null; this.n = 0; this.fija = null; this.tapa = this.tapa64 = this.tapa16 = null; this.ult = null; }
    centroClaro(g) { let x = 0, y = 0, n = 0; for (let j = 0; j < N; j += 2) for (let i = 0; i < N; i += 2) if (g[j * N + i] >= 17) { x += i; y += j; n++; } return { x: x / n / N - .5, y: y / n / N - .5 }; }
    /** Círculo del ocular en la vista amplia: centro y radio como fracción del ancho. */
    static circulo(g) { let x0 = N, x1 = 0, y0 = N, y1 = 0, n = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (g[y * N + x] > 24) { n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return n < 200 ? null : { x: (x0 + x1 + 1) / 2 / N, y: (y0 + y1 + 1) / 2 / N, r: Math.max(x1 - x0, y1 - y0) / 2 / N, entero: x0 > 1 && y0 > 1 && x1 < N - 2 && y1 < N - 2 }; }
  }
  return { Detectores, N, B };
})();
