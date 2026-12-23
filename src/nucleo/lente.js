/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Cómo deforma la imagen el conjunto de ocular y teléfono, y cómo deshacerlo.
   Un teléfono algo inclinado agranda un lado más que otro: al mover la lámina, el tejido parece estirarse y girar
   aunque nada gire. Se averigua mirando cómo se mueve la imagen, sin rejillas ni pasos extra.

   forma = [ix, iy, c]: inclinación de lado, inclinación de arriba abajo y curva del lente. Un punto a (x, y) del
   centro, medido en medias imágenes, pasa a estar a (x, y) por 1 + ix x + iy y + c (x² + y²). */
Opitascopio.lente = (() => {
  const { transformar, c64 } = Opitascopio.registro;
  const PLANA = Object.freeze([0, 0, 0]);
  const N = 128, H = N / 2;

  const factor = (f, x, y) => 1 + f[0] * x + f[1] * y + f[2] * (x * x + y * y);

  /** Lo contrario de factor: por cuánto hay que multiplicar un punto ya corregido para volver a la imagen. */
  function inverso(f, x, y) {
    const g = f[0] * x + f[1] * y, c = f[2] * (x * x + y * y);
    let s = 1 / (1 + g + c);
    for (let i = 0; i < 3; i++) s -= (s * (1 + s * (g + s * c)) - 1) / (1 + s * (2 * g + 3 * s * c));
    return s;
  }

  const esPlana = f => !f || (!f[0] && !f[1] && !f[2]);

  /* ---------- enderezar ---------- */

  const mapas = new Map(); // de dónde sale cada píxel, para no recalcularlo en cada cuadro
  let grande = null; // el de una foto entera pesa 5 MB: se guarda uno solo

  function mapa(n, f) {
    const clave = `${n},${f.map(v => v.toFixed(4)).join()}`;
    let m = grande?.clave === clave ? grande : mapas.get(clave);
    if (m) return m;
    m = { clave, i: new Int32Array(n * n), p: new Float32Array(n * n), q: new Float32Array(n * n), sin: new Uint8Array(n * n) };
    const h = n / 2, dentro = v => Math.max(0, Math.min(n - 1.001, v));
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const u = (x + 0.5 - h) / h, v = (y + 0.5 - h) / h, s = inverso(f, u, v), k = y * n + x;
        const X = dentro(u * s * h + h - 0.5), Y = dentro(v * s * h + h - 0.5);
        m.sin[k] = Math.abs(u * s) > 1 || Math.abs(v * s) > 1 ? 1 : 0;
        m.i[k] = (Y | 0) * n + (X | 0);
        m.p[k] = X - (X | 0);
        m.q[k] = Y - (Y | 0);
      }
    }
    if (n > 200) {
      grande = m;
      return m;
    }
    if (mapas.size > 8) mapas.delete(mapas.keys().next().value);
    mapas.set(clave, m);
    return m;
  }

  /** Imagen gris de n x n sin la deformación. */
  function enderezar(g, n, f) {
    if (esPlana(f)) return g;
    const m = mapa(n, f), o = new Float32Array(n * n);
    for (let k = 0; k < o.length; k++) {
      const a = m.i[k], p = m.p[k], q = m.q[k];
      o[k] = (g[a] * (1 - p) + g[a + 1] * p) * (1 - q) + (g[a + n] * (1 - p) + g[a + n + 1] * p) * q;
    }
    return o;
  }

  /** Lo mismo con los píxeles de color de una foto (RGBA). Lo que la cámara no vio queda transparente. */
  function enderezarColor(pix, n, f) {
    if (esPlana(f)) return pix;
    const m = mapa(n, f), o = new Uint8ClampedArray(n * n * 4), fila = n * 4;
    for (let k = 0; k < n * n; k++) {
      if (m.sin[k]) continue;
      const a = m.i[k] * 4, p = m.p[k], q = m.q[k];
      for (let c = 0; c < 4; c++) {
        const b = a + c;
        const arriba = pix[b] * (1 - p) + pix[b + 4] * p, abajo = pix[b + fila] * (1 - p) + pix[b + fila + 4] * p;
        o[k * 4 + c] = arriba * (1 - q) + abajo * q;
      }
    }
    return o;
  }

  /* ---------- comparar pedazos ---------- */

  /** Quita el tono general y deja el detalle, que es lo que se compara. */
  function detalle(g, R = 4) {
    const M = N + 1, s = new Float64Array(M * M), o = new Float32Array(N * N);
    for (let y = 0; y < N; y++) {
      let fila = 0;
      for (let x = 0; x < N; x++) {
        fila += g[y * N + x];
        s[(y + 1) * M + x + 1] = s[y * M + x + 1] + fila;
      }
    }
    for (let y = 0; y < N; y++) {
      const y0 = Math.max(0, y - R), y1 = Math.min(N, y + R + 1);
      for (let x = 0; x < N; x++) {
        const x0 = Math.max(0, x - R), x1 = Math.min(N, x + R + 1);
        const total = s[y1 * M + x1] - s[y0 * M + x1] - s[y1 * M + x0] + s[y0 * M + x0];
        o[y * N + x] = g[y * N + x] - total / ((x1 - x0) * (y1 - y0));
      }
    }
    return o;
  }

  const LADO = 8, BUSCA = 6; // medio pedazo y hasta dónde se busca, en píxeles de 128

  /** Parecido de -1 a 1 entre el pedazo de a centrado en (ax, ay) y el de b en (bx, by). */
  function pedazo(a, b, ax, ay, bx, by) {
    let sa = 0, sb = 0, aa = 0, bb = 0, ab = 0;
    for (let j = -LADO; j <= LADO; j++) {
      const p = (ay + j) * N + ax, q = (by + j) * N + bx;
      for (let i = -LADO; i <= LADO; i++) {
        const u = a[p + i], v = b[q + i];
        sa += u;
        sb += v;
        aa += u * u;
        bb += v * v;
        ab += u * v;
      }
    }
    const n = (2 * LADO + 1) ** 2, va = aa - (sa * sa) / n, vb = bb - (sb * sb) / n;
    return va < n || vb < n ? -1 : (ab - (sa * sb) / n) / Math.sqrt(va * vb);
  }

  const cima = (l, c, r) => {
    const d = l - 2 * c + r;
    return d < 0 && l > -1 && r > -1 ? Math.max(-0.5, Math.min(0.5, (l - r) / (2 * d))) : 0;
  };

  /** Dónde quedó en b el pedazo de a que rodea a (ax, ay), buscando cerca de (bx, by). */
  function buscarPedazo(a, b, ax, ay, bx, by) {
    const cabe = (x, y) => x > LADO && y > LADO && x < N - LADO - 1 && y < N - LADO - 1;
    const ver = (x, y) => (cabe(x, y) ? pedazo(a, b, ax, ay, x, y) : -1);
    let m = [-1, bx, by];
    for (let j = -BUSCA; j <= BUSCA; j += 2) {
      for (let i = -BUSCA; i <= BUSCA; i += 2) {
        const v = ver(bx + i, by + j);
        if (v > m[0]) m = [v, bx + i, by + j];
      }
    }
    if (m[0] < 0.3) return null;
    const [, cx, cy] = m;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const v = ver(cx + i, cy + j);
        if (v > m[0]) m = [v, cx + i, cy + j];
      }
    }
    const [v, x, y] = m;
    if (v < 0.6) return null;
    return { x: x + cima(ver(x - 1, y), v, ver(x + 1, y)), y: y + cima(ver(x, y - 1), v, ver(x, y + 1)) };
  }

  /* ---------- aprender la forma ---------- */

  const aMedia = v => (v + 0.5 - H) / H; // de píxel de 128 a medias imágenes desde el centro
  const aPixel = v => Math.round(v * H + H - 0.5);

  /** Resuelve A x = b por eliminación. A se pierde. */
  function resolver(A, b) {
    const n = b.length;
    for (let i = 0; i < n; i++) {
      let m = i;
      for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[m][i])) m = k;
      [A[i], A[m]] = [A[m], A[i]];
      [b[i], b[m]] = [b[m], b[i]];
      for (let k = i + 1; k < n; k++) {
        const r = A[k][i] / (A[i][i] || 1e-12);
        if (!r) continue;
        for (let j = i; j < n; j++) A[k][j] -= r * A[i][j];
        b[k] -= r * b[i];
      }
    }
    const x = new Float64Array(n);
    for (let i = n - 1; i >= 0; i--) {
      let s = b[i];
      for (let j = i + 1; j < n; j++) s -= A[i][j] * x[j];
      x[i] = s / (A[i][i] || 1e-12);
    }
    return x;
  }

  /** pares: [[{ x, y, u, v }]], el mismo punto en dos imágenes. Busca una sola forma para todos y, por par, un
      corrimiento, un giro y un tamaño. fija: una forma que no se toca, para comparar cuánto mejora la libre. */
  function ajustar(pares, fija = null) {
    const n = 3 + pares.length * 4, pesos = pares.map(p => new Float64Array(p.length).fill(1));
    let sol = null, restos = [];
    for (let vuelta = 0; vuelta < 6; vuelta++) {
      const A = Array.from({ length: n }, () => new Float64Array(n)), b = new Float64Array(n);
      for (let k = 0; k < 3; k++) {
        A[k][k] = fija ? 1e9 : 0.02;
        b[k] = fija ? 1e9 * fija[k] : 0;
      }
      pares.forEach((p, k) => {
        const o = 3 + k * 4;
        A[o][o] = A[o + 1][o + 1] = 1e-9;
        A[o + 2][o + 2] = A[o + 3][o + 3] = 0.5; // con adaptador nada gira: solo si los puntos lo piden de verdad
        p.forEach((q, i) => {
          for (const f of filas(q, o)) {
            for (const [a, va] of f.c) {
              b[a] += pesos[k][i] * va * f.b;
              for (const [c, vc] of f.c) A[a][c] += pesos[k][i] * va * vc;
            }
          }
        });
      });
      sol = resolver(A, b);
      restos = [];
      pares.forEach((p, k) => p.forEach((q, i) => {
        const e = Math.hypot(...filas(q, 3 + k * 4).map(f => f.c.reduce((s, [a, v]) => s - v * sol[a], f.b)));
        restos.push(e);
        pesos[k][i] = 1 / (1 + (e / 0.008) ** 2);
      }));
    }
    restos.sort((p, q) => p - q);
    return { forma: [sol[0], sol[1], sol[2]], resto: restos[restos.length >> 1] };
  }

  /** Las dos ecuaciones de un punto: primera imagen, girada y agrandada un poco, menos la segunda = corrimiento. */
  function filas({ x, y, u, v }, o) {
    const r = x * x + y * y, s = u * u + v * v;
    return [
      { c: [[0, x * x - u * u], [1, x * y - u * v], [2, r * x - s * u], [o, -1], [o + 2, -y], [o + 3, x]], b: u - x },
      { c: [[0, x * y - u * v], [1, y * y - v * v], [2, r * y - s * v], [o + 1, -1], [o + 2, x], [o + 3, y]], b: v - y },
    ];
  }

  const PARES = 12;

  /** Mira las imágenes mientras la lámina se mueve y va afinando la forma. */
  class Aprendiz {
    constructor(forma = PLANA) {
      this.forma = [...forma];
      this.pares = [];
      this.ref = null;
      this.t = -9;
    }

    /** Hay suficientes pares para fiarse. */
    get maduro() {
      return this.pares.length >= 4;
    }

    /** plano: imagen gris de 128 x 128, sin la sombra de la lámpara. Devuelve true si la forma cambió. */
    mirar(plano, t) {
      if (t >= this.t && t - this.t < 0.18) return false;
      this.t = t;
      const chica = new Float32Array(4096);
      for (let y = 0; y < 64; y++) {
        for (let x = 0; x < 64; x++) {
          const i = y * 256 + x * 2;
          chica[y * 64 + x] = (plano[i] + plano[i + 1] + plano[i + N] + plano[i + N + 1]) / 4;
        }
      }
      const yo = { k: c64.preparar(enderezar(chica, 64, this.forma)), d: null, plano, dx: 0, dy: 0 };
      const ref = this.ref;
      if (!ref) {
        this.ref = yo;
        return false;
      }
      const r = c64.comparar(ref.k, yo.k, { min: 0.22 });
      if (r.v < 0.35 || r.cel < 4 || r.unico < 0.1) { // demasiado lejos o movida: se empieza desde aquí
        if (yo.k.textura > ref.k.textura * 0.6) this.ref = yo;
        return false;
      }
      const lejos = Math.hypot(r.dx, r.dy), nuevo = Math.hypot(r.dx - ref.dx, r.dy - ref.dy);
      if (lejos < 12 || nuevo < 8 || yo.k.textura < ref.k.textura * 0.75) return false;
      const puntos = this.puntos(ref, yo, r);
      ref.dx = r.dx;
      ref.dy = r.dy;
      if (lejos > 34) this.ref = yo;
      if (puntos.length < 14) return false;
      this.guardar({ puntos, lado: Math.abs(r.dx) > Math.abs(r.dy) });
      return this.decidir();
    }

    puntos(ref, yo, r) {
      ref.d ??= detalle(ref.plano, 6);
      yo.d ??= detalle(yo.plano, 6);
      const L = [], f = this.forma;
      for (let ay = 12; ay < N - 10; ay += 13) {
        for (let ax = 12; ax < N - 10; ax += 13) {
          const x = aMedia(ax), y = aMedia(ay), s = factor(f, x, y);
          const X = x * s - r.dx / 32, Y = y * s - r.dy / 32, i = inverso(f, X, Y);
          const bx = aPixel(X * i), by = aPixel(Y * i);
          if (bx < 5 || by < 5 || bx > N - 6 || by > N - 6) continue;
          const m = buscarPedazo(ref.d, yo.d, ax, ay, bx, by);
          if (m) L.push({ x, y, u: aMedia(m.x), v: aMedia(m.y) });
        }
      }
      return L;
    }

    /** Se conservan los más recientes, pero siempre de las dos direcciones: cada una enseña cosas distintas. */
    guardar(par) {
      this.pares.push(par);
      if (this.pares.length <= PARES) return;
      const mismos = this.pares.filter(p => p.lado === par.lado);
      this.pares.splice(this.pares.indexOf(mismos.length > PARES / 2 ? mismos[0] : this.pares[0]), 1);
    }

    decidir() {
      if (this.pares.length < 2) return false;
      const L = this.pares.map(p => p.puntos), plana = ajustar(L, PLANA), mejor = ajustar(L);
      const actual = esPlana(this.forma) ? plana : ajustar(L, this.forma);
      const sirve = mejor.resto < plana.resto * 0.75 && mejor.forma.every(v => Math.abs(v) < 0.2);
      const forma = sirve ? mejor.forma : [0, 0, 0];
      this.resto = [plana.resto * 320, mejor.resto * 320];
      if (forma.every((v, k) => Math.abs(v - this.forma[k]) < 0.003)) return false;
      if (!esPlana(this.forma) && mejor.resto > actual.resto * 0.88) return false; // cambiar por casi nada confunde
      this.forma = forma;
      this.ref = null;
      return true;
    }
  }

  /* ---------- giro y tamaño de una foto ---------- */

  /** Parecido de -1 a 1 con b corrida (dx, dy) respecto de a. Usa uno de cada dos puntos, que alcanza. */
  function parecido(a, b, dx, dy) {
    const x0 = Math.max(0, dx), x1 = Math.min(N, N + dx), y0 = Math.max(0, dy), y1 = Math.min(N, N + dy);
    let n = 0, sa = 0, sb = 0, aa = 0, bb = 0, ab = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0 + (y & 1); x < x1; x += 2) {
        const p = a[y * N + x], q = b[(y - dy) * N + x - dx];
        n++;
        sa += p;
        sb += q;
        aa += p * p;
        bb += q * q;
        ab += p * q;
      }
    }
    if (n < 500) return -1;
    return (ab - (sa * sb) / n) / Math.sqrt(Math.max(1e-6, (aa - (sa * sa) / n) * (bb - (sb * sb) / n)));
  }

  /** nueva: imagen ya enderezada. vecinas: [{ g, dx, dy }], fotos ya puestas en el lienzo y el corrimiento
      esperado en píxeles de 128. Prueba giros y tamaños pequeños mientras el parecido mejore de verdad.
      Devuelve { ang, esc, nota }. */
  function orientar(nueva, vecinas, inicio) {
    const lugar = vecinas.map(v => [Math.round(v.dx), Math.round(v.dy)]), fijas = vecinas.map(v => detalle(v.g));
    const probar = ([ang, esc], alcance = 2) => {
      const b = detalle(transformar(nueva, N, ang, 1 + esc));
      let suma = 0;
      const donde = fijas.map((a, k) => {
        let m = [-1, ...lugar[k]];
        for (let j = -alcance; j <= alcance; j++) {
          for (let i = -alcance; i <= alcance; i++) {
            const n = parecido(a, b, lugar[k][0] + i, lugar[k][1] + j);
            if (n > m[0]) m = [n, lugar[k][0] + i, lugar[k][1] + j];
          }
        }
        suma += m[0];
        return [m[1], m[2]];
      });
      // cambiar respecto de la foto anterior tiene que ganárselo: evita ir acumulando giros que no existen
      const cambio = Math.abs(ang - inicio.ang) + Math.abs(esc - inicio.esc);
      return { nota: suma / vecinas.length - 0.6 * cambio, donde };
    };

    let e = [inicio.ang, inicio.esc], act = probar(e, 7);
    for (const giro of act.nota > 0.8 ? [] : [-0.03, 0.03]) {
      const c = [inicio.ang + giro, inicio.esc], r = probar(c, 7);
      if (r.nota > act.nota + 0.01) [e, act] = [c, r];
    }
    act.donde.forEach((d, k) => (lugar[k] = d));
    for (const paso of [[0.02, 0.014], [0.008, 0.006], [0.004, 0.003]]) {
      for (let vuelta = 0; vuelta < 6; vuelta++) {
        let mejor = null;
        for (let i = 0; i < 2; i++) {
          for (const s of [-1, 1]) {
            const c = [...e];
            c[i] += s * paso[i];
            const r = probar(c);
            if (r.nota > (mejor?.r.nota ?? act.nota + 0.003)) mejor = { c, r };
          }
        }
        if (!mejor) break;
        e = mejor.c;
        act = mejor.r;
        act.donde.forEach((d, k) => (lugar[k] = d));
      }
    }
    return { ang: e[0], esc: e[1], nota: act.nota };
  }

  return { PLANA, factor, inverso, esPlana, enderezar, enderezarColor, orientar, ajustar, Aprendiz };
})();
