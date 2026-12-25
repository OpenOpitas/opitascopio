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

  /** Una forma se reconoce por sus tres números redondeados a la diezmilésima. */
  const clave = (n, f) => `${n},${f[0].toFixed(4)},${f[1].toFixed(4)},${f[2].toFixed(4)}`;
  let ultima = { n: 0, a: 0, b: 0, c: 0, m: null };

  function mapa(n, f) {
    const u = ultima;
    if (u.n === n && u.a === f[0] && u.b === f[1] && u.c === f[2]) return u.m;
    const k = clave(n, f);
    let m = grande?.clave === k ? grande : mapas.get(k);
    if (!m) {
      m = crearMapa(n, f, k);
      if (n > 200) grande = m;
      else {
        if (mapas.size > 8) mapas.delete(mapas.keys().next().value);
        mapas.set(k, m);
      }
    }
    if (n <= 200) ultima = { n, a: f[0], b: f[1], c: f[2], m }; // el grande no se retiene dos veces
    return m;
  }

  function crearMapa(n, f, nombre) {
    const i = new Int32Array(n * n), p = new Float32Array(n * n), q = new Float32Array(n * n);
    const sin = new Uint8Array(n * n);
    const h = n / 2, tope = n - 1.001;
    for (let y = 0, k = 0; y < n; y++) {
      const v = (y + 0.5 - h) / h;
      for (let x = 0; x < n; x++, k++) {
        const u = (x + 0.5 - h) / h, s = inverso(f, u, v), a = u * s, b = v * s;
        let X = a * h + h - 0.5, Y = b * h + h - 0.5;
        X = X < 0 ? 0 : X > tope ? tope : X;
        Y = Y < 0 ? 0 : Y > tope ? tope : Y;
        sin[k] = a > 1 || a < -1 || b > 1 || b < -1 ? 1 : 0;
        i[k] = (Y | 0) * n + (X | 0);
        p[k] = X - (X | 0);
        q[k] = Y - (Y | 0);
      }
    }
    return { clave: nombre, i, p, q, sin };
  }

  /** Imagen gris de n x n sin la deformación. o: dónde dejarla, para no gastar memoria en cada cuadro. */
  function enderezar(g, n, f, o = null) {
    if (esPlana(f)) return g;
    const m = mapa(n, f), { i, p, q } = m;
    o ??= new Float32Array(n * n);
    for (let k = 0; k < o.length; k++) {
      const a = i[k], u = p[k], v = q[k];
      o[k] = (g[a] * (1 - u) + g[a + 1] * u) * (1 - v) + (g[a + n] * (1 - u) + g[a + n + 1] * u) * v;
    }
    return o;
  }

  /** Lo mismo con los píxeles de color de una foto (RGBA). Lo que la cámara no vio queda transparente. */
  function enderezarColor(pix, n, f, o = null) {
    if (esPlana(f)) return pix;
    const { i, p, q, sin } = mapa(n, f), fila = n * 4;
    if (o) o.fill(0);
    else o = new Uint8ClampedArray(n * n * 4);
    for (let k = 0, d = 0; k < n * n; k++, d += 4) {
      if (sin[k]) continue;
      const a = i[k] * 4, b = a + fila, u = p[k], v = q[k], u1 = 1 - u, v1 = 1 - v;
      o[d] = (pix[a] * u1 + pix[a + 4] * u) * v1 + (pix[b] * u1 + pix[b + 4] * u) * v;
      o[d + 1] = (pix[a + 1] * u1 + pix[a + 5] * u) * v1 + (pix[b + 1] * u1 + pix[b + 5] * u) * v;
      o[d + 2] = (pix[a + 2] * u1 + pix[a + 6] * u) * v1 + (pix[b + 2] * u1 + pix[b + 6] * u) * v;
      o[d + 3] = (pix[a + 3] * u1 + pix[a + 7] * u) * v1 + (pix[b + 3] * u1 + pix[b + 7] * u) * v;
    }
    return o;
  }

  /* ---------- comparar pedazos ---------- */

  const sumas = new Float64Array((N + 1) ** 2);

  /** Quita el tono general y deja el detalle, que es lo que se compara. */
  function detalle(g, R = 4, o = new Float32Array(N * N)) {
    const M = N + 1, s = sumas;
    for (let y = 0; y < N; y++) {
      let fila = 0;
      for (let x = 0; x < N; x++) {
        fila += g[y * N + x];
        s[(y + 1) * M + x + 1] = s[y * M + x + 1] + fila;
      }
    }
    for (let y = 0; y < N; y++) {
      const y0 = Math.max(0, y - R), y1 = Math.min(N, y + R + 1), arriba = y0 * M, abajo = y1 * M;
      const alto = y1 - y0;
      for (let x = 0; x < N; x++) {
        const x0 = x > R ? x - R : 0, x1 = x + R + 1 < N ? x + R + 1 : N;
        const total = s[abajo + x1] - s[arriba + x1] - s[abajo + x0] + s[arriba + x0];
        o[y * N + x] = g[y * N + x] - total / ((x1 - x0) * alto);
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

  /** Resuelve A x = b por eliminación. A, de n x n en una sola lista, se pierde. */
  function resolver(A, b) {
    const n = b.length, fila = Int32Array.from({ length: n }, (_, i) => i * n);
    for (let i = 0; i < n; i++) {
      let m = i;
      for (let k = i + 1; k < n; k++) if (Math.abs(A[fila[k] + i]) > Math.abs(A[fila[m] + i])) m = k;
      [fila[i], fila[m]] = [fila[m], fila[i]];
      [b[i], b[m]] = [b[m], b[i]];
      const o = fila[i], divisor = A[o + i] || 1e-12;
      for (let k = i + 1; k < n; k++) {
        const p = fila[k], r = A[p + i] / divisor;
        if (!r) continue;
        for (let j = i; j < n; j++) A[p + j] -= r * A[o + j];
        b[k] -= r * b[i];
      }
    }
    const x = new Float64Array(n);
    for (let i = n - 1; i >= 0; i--) {
      const o = fila[i];
      let s = b[i];
      for (let j = i + 1; j < n; j++) s -= A[o + j] * x[j];
      x[i] = s / (A[o + i] || 1e-12);
    }
    return x;
  }

  /** pares: [[{ x, y, u, v }]], el mismo punto en dos imágenes. Busca una sola forma para todos y, por par,
      un corrimiento, un giro y un tamaño. fija: una forma que no se toca, para comparar cuánto mejora la
      libre. */
  function ajustar(pares, fija = null) {
    const n = 3 + pares.length * 4, pesos = pares.map(p => new Float64Array(p.length).fill(1));
    const puntos = pares.map(p => ecuaciones(p)), A = new Float64Array(n * n), b = new Float64Array(n);
    const lugar = new Int32Array(6);
    let sol = null, restos = [];
    for (let vuelta = 0; vuelta < 6; vuelta++) {
      A.fill(0);
      b.fill(0);
      for (let k = 0; k < 3; k++) {
        A[k * n + k] = fija ? 1e9 : 0.02;
        b[k] = fija ? 1e9 * fija[k] : 0;
      }
      for (let k = 0; k < pares.length; k++) {
        const o = 3 + k * 4, E = puntos[k];
        A[o * n + o] = A[(o + 1) * n + o + 1] = 1e-9;
        // con adaptador nada gira: solo si los puntos lo piden de verdad
        A[(o + 2) * n + o + 2] = A[(o + 3) * n + o + 3] = 0.5;
        for (let q = 0; q < E.length; q += 7) {
          const peso = pesos[k][(q / 14) | 0], igual = E[q + 6];
          columnasDe(lugar, o, q % 14 !== 0);
          for (let i = 0; i < 6; i++) {
            const va = peso * E[q + i], a = lugar[i];
            b[a] += va * igual;
            for (let j = 0; j < 6; j++) A[a * n + lugar[j]] += va * E[q + j];
          }
        }
      }
      sol = resolver(A, b);
      restos = [];
      for (let k = 0; k < pares.length; k++) {
        const E = puntos[k], o = 3 + k * 4;
        for (let q = 0; q < E.length; q += 14) {
          const e = Math.hypot(sobra(E, q, sol, lugar, o, false), sobra(E, q + 7, sol, lugar, o, true));
          restos.push(e);
          pesos[k][q / 14] = 1 / (1 + (e / 0.008) ** 2);
        }
      }
    }
    restos.sort((p, q) => p - q);
    return { forma: [sol[0], sol[1], sol[2]], resto: restos[restos.length >> 1] };
  }

  /** Las dos ecuaciones de cada punto: primera imagen, girada y agrandada un poco, menos la segunda =
      corrimiento. Cada una son siete números: los seis factores y el resultado. */
  function ecuaciones(puntos) {
    const E = new Float64Array(puntos.length * 14);
    puntos.forEach(({ x, y, u, v }, i) => {
      const r = x * x + y * y, s = u * u + v * v;
      E.set([x * x - u * u, x * y - u * v, r * x - s * u, -1, -y, x, u - x], i * 14);
      E.set([x * y - u * v, y * y - v * v, r * y - s * v, -1, x, y, v - y], i * 14 + 7);
    });
    return E;
  }

  /** A qué incógnita corresponde cada factor. o: la primera de este par. */
  function columnasDe(lugar, o, segunda) {
    lugar[0] = 0;
    lugar[1] = 1;
    lugar[2] = 2;
    lugar[3] = segunda ? o + 1 : o;
    lugar[4] = o + 2;
    lugar[5] = o + 3;
  }

  function sobra(E, q, sol, lugar, o, segunda) {
    columnasDe(lugar, o, segunda);
    let s = E[q + 6];
    for (let i = 0; i < 6; i++) s -= E[q + i] * sol[lugar[i]];
    return s;
  }

  const PARES = 12;

  /** Mira las imágenes mientras la lámina se mueve y va afinando la forma. */
  class Aprendiz {
    constructor(forma = PLANA) {
      this.forma = [...forma];
      this.pares = [];
      this.ref = null;
      this.t = -9;
      this.chica = new Float32Array(4096);
      this.recta = new Float32Array(4096);
      this.libre = null;
    }

    /** Hay suficientes pares para fiarse. */
    get maduro() {
      return this.pares.length >= 4;
    }

    /** plano: imagen gris de 128 x 128, sin la sombra de la lámpara. Devuelve true si la forma cambió. */
    mirar(plano, t) {
      if (t >= this.t && t - this.t < 0.18) return false;
      this.t = t;
      const chica = this.chica, recta = this.recta;
      for (let y = 0; y < 64; y++) {
        for (let x = 0; x < 64; x++) {
          const i = y * 256 + x * 2;
          chica[y * 64 + x] = (plano[i] + plano[i + 1] + plano[i + N] + plano[i + N + 1]) / 4;
        }
      }
      const k = c64.preparar(enderezar(chica, 64, this.forma, recta), null, false, this.libre ?? c64.nueva());
      const ref = this.ref, yo = { k, d: null, plano, dx: 0, dy: 0 }, cambio = this.aprender(ref, yo);
      this.libre = this.ref === yo ? ref?.k : k; // lo que ya no es referencia sirve para la próxima
      return cambio;
    }

    aprender(ref, yo) {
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

    /** Se conservan los más recientes, pero siempre de las dos direcciones: cada una enseña cosas
        distintas. */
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

  /** Lo que aporta una sola de las dos imágenes: su suma y la de sus cuadrados, en los puntos que se
      comparan. */
  function propias(a, x0, x1, y0, y1, corrida, S) {
    let s = 0, ss = 0;
    for (let y = y0; y < y1; y++) {
      for (let i = y * N + x0 + (y & 1) + corrida, fin = y * N + x1 + corrida; i < fin; i += 2) {
        const p = a[i];
        s += p;
        ss += p * p;
      }
    }
    S[0] = s;
    S[1] = ss;
  }

  const SA = new Float64Array(2), SB = new Float64Array(2); // borradores
  const GIRADA = new Float32Array(N * N), DETALLE = new Float32Array(N * N);

  /** Parecido de -1 a 1 con b corrida (dx, dy) respecto de a. Usa uno de cada dos puntos, que alcanza.
      fijas: lo ya calculado de a, que no cambia mientras se prueban giros de b. */
  function parecido(a, b, dx, dy, fijas) {
    const x0 = Math.max(0, dx), x1 = Math.min(N, N + dx), y0 = Math.max(0, dy), y1 = Math.min(N, N + dy);
    const corrida = -dy * N - dx, k = (dy + 256) * 1024 + dx + 256;
    let n = 0;
    for (let y = y0; y < y1; y++) n += Math.max(0, (x1 - x0 - (y & 1) + 1) >> 1);
    if (n < 500) return -1;
    let mias = fijas.get(k), ab = 0;
    if (!mias) {
      propias(a, x0, x1, y0, y1, 0, SA);
      fijas.set(k, mias = [SA[0], SA[1]]);
    }
    propias(b, x0, x1, y0, y1, corrida, SB);
    for (let y = y0; y < y1; y++) {
      const fin = y * N + x1;
      for (let i = y * N + x0 + (y & 1); i < fin; i += 2) ab += a[i] * b[i + corrida];
    }
    const sa = mias[0], aa = mias[1], sb = SB[0], bb = SB[1];
    return (ab - (sa * sb) / n) / Math.sqrt(Math.max(1e-6, (aa - (sa * sa) / n) * (bb - (sb * sb) / n)));
  }

  /** nueva: imagen ya enderezada. vecinas: [{ g, dx, dy }], fotos ya puestas en el lienzo y el corrimiento
      esperado en píxeles de 128. Prueba giros y tamaños pequeños mientras el parecido mejore de verdad.
      Devuelve { ang, esc, nota }. */
  function orientar(nueva, vecinas, inicio) {
    const lugar = vecinas.map(v => [Math.round(v.dx), Math.round(v.dy)]);
    const fijas = vecinas.map(v => ({ g: detalle(v.g), sumas: new Map() }));
    const probar = ([ang, esc], alcance = 2) => {
      const b = detalle(transformar(nueva, N, ang, 1 + esc, GIRADA), 4, DETALLE);
      let suma = 0;
      const donde = fijas.map((a, k) => {
        let m = [-1, ...lugar[k]];
        for (let j = -alcance; j <= alcance; j++) {
          for (let i = -alcance; i <= alcance; i++) {
            const n = parecido(a.g, b, lugar[k][0] + i, lugar[k][1] + j, a.sumas);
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
