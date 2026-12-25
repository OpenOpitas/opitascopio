/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Unión definitiva de las fotos. No confía en que las posiciones ni la luz sean perfectas: las mide.
   1. Busca puntos iguales en fotos vecinas y corrige posición, giro, tamaño y la forma del lente (ver lente.js).
   2. Compara el color donde se enciman y corrige la sombra y los cambios de brillo que hace el teléfono.
   3. En cada lugar usa sobre todo la foto que lo tiene más al centro, que es donde el lente es más fiel.
   Solo hace cálculos: no toca la página ni sabe de dónde vienen las imágenes. */
Opitascopio.union = (() => {
  const { factor, inverso, PLANA } = Opitascopio.lente;
  const F = 640; // lado de cada foto
  const H = F / 2;
  const G = 320; // lado de la foto en gris con que se buscan puntos iguales
  const C = 40; // lado de la foto reducida con que se compara el color

  /* ---------- dónde cae cada píxel ---------- */

  /** lienzo = (x, y) + [[a, b], [c, d]] · p, con p medido desde el centro de la foto ya enderezada con f. */
  function matriz(f) {
    const e = 1 + (f.esc || 0), g = f.ang || 0;
    const co = Math.cos(g) * e, se = Math.sin(g) * e;
    return { x: f.gx, y: f.gy, a: co, b: -se, c: se, d: co, f: [...(f.forma ?? PLANA)] };
  }

  function inversa(m) {
    const det = m.a * m.d - m.b * m.c;
    return { a: m.d / det, b: -m.b / det, c: -m.c / det, d: m.a / det };
  }

  function alLienzo(m, px, py) {
    const k = factor(m.f, px / H, py / H);
    const x = px * k, y = py * k;
    return [m.x + m.a * x + m.b * y, m.y + m.c * x + m.d * y];
  }

  function aLaFoto(m, inv, X, Y) {
    const dx = X - m.x, dy = Y - m.y;
    const qx = inv.a * dx + inv.b * dy, qy = inv.c * dx + inv.d * dy;
    const k = inverso(m.f, qx / H, qy / H);
    return [qx * k, qy * k];
  }

  /** Parejas de fotos del mismo fragmento que se enciman lo suficiente. */
  function emparejar(fotos) {
    const pares = [];
    for (let i = 0; i < fotos.length; i++) {
      for (let j = i + 1; j < fotos.length; j++) {
        if (fotos[i].isla !== fotos[j].isla) continue;
        const u = 1 - Math.abs(fotos[i].gx - fotos[j].gx) / F;
        const v = 1 - Math.abs(fotos[i].gy - fotos[j].gy) / F;
        if (u > 0.08 && v > 0.08 && u * v > 0.09) pares.push([i, j]);
      }
    }
    return pares;
  }

  /* ---------- mínimos cuadrados con desconfianza ---------- */

  const K = 9; // incógnitas que toca cada ecuación

  /** Muchas ecuaciones de nueve factores, en listas corridas. Con cientos de fotos son más de cien mil:
      guardarlas como objetos sueltos llenaría la memoria del teléfono. */
  class Ecuaciones {
    constructor(cuantas = 256) {
      this.n = 0;
      this.reservar(cuantas);
    }
    reservar(cuantas) {
      const { i, v, b } = this;
      this.i = new Int32Array(cuantas * K);
      this.v = new Float64Array(cuantas * K);
      this.b = new Float64Array(cuantas);
      if (!i) return;
      this.i.set(i);
      this.v.set(v);
      this.b.set(b);
    }
    /** Sitio para una más. Devuelve dónde escribir sus nueve incógnitas y factores. */
    otra(b) {
      if (this.n === this.b.length) this.reservar(this.n * 2);
      this.b[this.n] = b;
      return this.n++ * K;
    }
    vaciar() {
      this.n = 0;
      return this;
    }
  }

  /** rigidez: cuánto se resiste cada incógnita a alejarse de cero. Lo que no concuerda con el resto pesa
      cada vez menos. */
  function resolver(n, E, rigidez, escala, vueltas = 5) {
    const { i: I, v: V, b: B, n: m } = E, x = new Float64Array(n), peso = new Float64Array(m).fill(1);
    const r = new Float64Array(n), z = new Float64Array(n), p = new Float64Array(n), ap = new Float64Array(n);
    const diag = new Float64Array(n);
    const punto = (a, b) => {
      let s = 0;
      for (let k = 0; k < n; k++) s += a[k] * b[k];
      return s;
    };
    for (let vuelta = 0; vuelta < vueltas; vuelta++) {
      r.fill(0);
      diag.set(rigidez);
      for (let q = 0, o = 0; q < m; q++, o += K) {
        let e = B[q];
        for (let k = o; k < o + K; k++) e -= V[k] * x[I[k]];
        const d = e / escala, w = peso[q] = 1 / (1 + d * d);
        for (let k = o; k < o + K; k++) {
          r[I[k]] += w * V[k] * e;
          diag[I[k]] += w * V[k] * V[k];
        }
      }
      for (let k = 0; k < n; k++) {
        r[k] -= rigidez[k] * x[k];
        z[k] = r[k] / diag[k];
      }
      p.set(z);
      let rz = punto(r, z);
      const meta = rz * 1e-10;
      for (let it = 0; it < 250 && rz > meta && rz > 1e-14; it++) {
        producto(ap, p, I, V, peso, rigidez, n, m);
        const alfa = rz / punto(p, ap);
        for (let k = 0; k < n; k++) {
          x[k] += alfa * p[k];
          r[k] -= alfa * ap[k];
          z[k] = r[k] / diag[k];
        }
        const nuevo = punto(r, z), beta = nuevo / rz;
        rz = nuevo;
        for (let k = 0; k < n; k++) p[k] = z[k] + beta * p[k];
      }
    }
    return { x, peso };
  }

  /** s = (AᵀWA + rigidez) v */
  function producto(s, v, I, V, peso, rigidez, n, m) {
    for (let k = 0; k < n; k++) s[k] = rigidez[k] * v[k];
    for (let q = 0, o = 0; q < m; q++, o += K) {
      let r = 0;
      for (let k = o; k < o + K; k++) r += V[k] * v[I[k]];
      r *= peso[q];
      for (let k = o; k < o + K; k++) s[I[k]] += V[k] * r;
    }
  }

  /* ---------- 1. puntos iguales y posición fina ---------- */

  const R = 12; // medio lado del cuadro que se busca, en la imagen gris

  /** El cuadro que rodea a un punto, sin su tono medio. Se escribe en a, que se reusa. */
  function cuadro(a, g, x, y, salto) {
    const { v } = a;
    let s = 0, n = 0;
    for (let j = -R; j <= R; j += salto) {
      for (let i = -R, k = (y + j) * G + x - R; i <= R; i += salto, k += salto) {
        s += v[n++] = g[k];
      }
    }
    const media = s / n;
    let e = 0;
    for (let k = 0; k < n; k++) {
      const q = v[k] -= media;
      e += q * q;
    }
    a.e = e;
    a.n = n;
    return a;
  }

  function parecido(a, g, x, y, salto) {
    const v = a.v;
    let s = 0, ss = 0, sa = 0, k = 0;
    for (let j = -R; j <= R; j += salto) {
      const fila = (y + j) * G + x;
      for (let i = -R; i <= R; i += salto) {
        const q = g[fila + i];
        s += q;
        ss += q * q;
        sa += v[k++] * q;
      }
    }
    return sa / Math.sqrt(a.e * Math.max(1e-6, ss - (s * s) / k));
  }

  // borradores de la búsqueda: el cuadro tosco, el fino y los parecidos ya calculados
  const TOSCO = { v: new Float64Array(169), e: 0, n: 0 }, FINO = { v: new Float64Array(625), e: 0, n: 0 };
  const AN = 61, VISTOS = new Float64Array(AN * AN), TOSCOS = new Float64Array(AN * AN);
  const ALREDEDOR = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const dentro = (x, y) => x >= R + 1 && y >= R + 1 && x < G - R - 1 && y < G - R - 1;
  const cima = (a, b, c) => {
    const d = a - 2 * b + c;
    return d < 0 ? Math.max(-0.5, Math.min(0.5, (a - c) / (2 * d))) : 0;
  };

  /** Busca en B el cuadro que rodea a (ax, ay) en A. Devuelve el lugar con decimales, o null si hay duda. */
  function buscarCuadro(ga, gb, ax, ay, bx, by, alcance) {
    const tosco = cuadro(TOSCO, ga, ax, ay, 2);
    if (tosco.e / tosco.n < 9) return null; // vidrio o tejido liso: no hay de qué agarrarse
    let mejor = -1, mx = 0, my = 0, n = 0;
    for (let j = -alcance; j <= alcance; j += 2) {
      for (let i = -alcance; i <= alcance; i += 2, n++) {
        const v = TOSCOS[n] = dentro(bx + i, by + j) ? parecido(tosco, gb, bx + i, by + j, 2) : -1;
        if (v > mejor) {
          mejor = v;
          mx = i;
          my = j;
        }
      }
    }
    if (mejor < 0.55) return null;
    let rival = -1;
    n = 0;
    for (let j = -alcance; j <= alcance; j += 2) {
      for (let i = -alcance; i <= alcance; i += 2, n++) {
        if (TOSCOS[n] > rival && (i - mx) * (i - mx) + (j - my) * (j - my) > 25) rival = TOSCOS[n];
      }
    }
    if (mejor - rival < 0.06) return null; // tejido repetido: podría ser cualquiera de los dos
    const fino = cuadro(FINO, ga, ax, ay, 1), medio = AN >> 1;
    VISTOS.fill(-2);
    const ver = (i, j) => {
      const k = (j + medio) * AN + i + medio;
      if (VISTOS[k] === -2) VISTOS[k] = dentro(bx + i, by + j) ? parecido(fino, gb, bx + i, by + j, 1) : -1;
      return VISTOS[k];
    };
    let cx = mx, cy = my;
    for (let paso = 0; paso < 6; paso++) {
      let v = ver(cx, cy), qx = cx, qy = cy;
      for (const [i, j] of ALREDEDOR) {
        const w = ver(cx + i, cy + j);
        if (w <= v) continue;
        v = w;
        qx = cx + i;
        qy = cy + j;
      }
      if (qx === cx && qy === cy) break;
      cx = qx;
      cy = qy;
    }
    const v = ver(cx, cy);
    if (v < 0.7) return null;
    return {
      v,
      x: bx + cx + cima(ver(cx - 1, cy), v, ver(cx + 1, cy)),
      y: by + cy + cima(ver(cx, cy - 1), v, ver(cx, cy + 1)),
    };
  }

  const aGris = p => (p + H) / 2 - 0.25; // de píxel de foto (desde el centro) a píxel de la imagen gris
  const deGris = q => (q + 0.25) * 2 - H;

  function puntosDePar(i, j, ms, grises, alcance) {
    const mi = ms[i], mj = ms[j], inv = inversa(mj), L = [];
    const x0 = Math.max(mi.x, mj.x) - H, x1 = Math.min(mi.x, mj.x) + H;
    const y0 = Math.max(mi.y, mj.y) - H, y1 = Math.min(mi.y, mj.y) + H;
    const cuantos = largo => Math.max(2, Math.min(6, Math.round(largo / 85)));
    const nx = cuantos(x1 - x0), ny = cuantos(y1 - y0);
    const invI = inversa(mi);
    for (let v = 0; v < ny; v++) {
      for (let u = 0; u < nx; u++) {
        const X = x0 + ((u + 0.5) / nx) * (x1 - x0), Y = y0 + ((v + 0.5) / ny) * (y1 - y0);
        const [px, py] = aLaFoto(mi, invI, X, Y);
        const margen = R + 2;
        const ax = Math.max(margen, Math.min(G - 1 - margen, Math.round(aGris(px))));
        const ay = Math.max(margen, Math.min(G - 1 - margen, Math.round(aGris(py))));
        const [wx, wy] = alLienzo(mi, deGris(ax), deGris(ay));
        const [qx, qy] = aLaFoto(mj, inv, wx, wy);
        const bx = Math.round(aGris(qx)), by = Math.round(aGris(qy));
        if (bx < margen || by < margen || bx > G - 1 - margen || by > G - 1 - margen) continue;
        const r = buscarCuadro(grises[i], grises[j], ax, ay, bx, by, alcance);
        if (r) L.push({ i, j, px: deGris(ax), py: deGris(ay), qx: deGris(r.x), qy: deGris(r.y), v: r.v });
      }
    }
    return L;
  }

  /** Incógnitas: por foto, corrimiento x, y, tamaño y giro; y un solo cambio de la forma del lente para
      todas. */
  function afinar(ms, puntos) {
    const G0 = ms.length * 4, n = G0 + 3, E = new Ecuaciones(puntos.length * 2);
    for (const p of puntos) {
      const mi = ms[p.i], mj = ms[p.j];
      const [ax, ay] = alLienzo(mi, p.px, p.py), [bx, by] = alLienzo(mj, p.qx, p.qy);
      const ux = (mi.a * p.px + mi.b * p.py) / H, uy = (mi.c * p.px + mi.d * p.py) / H;
      const wx = (mj.a * p.qx + mj.b * p.qy) / H, wy = (mj.c * p.qx + mj.d * p.qy) / H;
      const fa = [p.px / H, p.py / H, (p.px * p.px + p.py * p.py) / (H * H)];
      const fb = [p.qx / H, p.qy / H, (p.qx * p.qx + p.qy * p.qy) / (H * H)];
      const I = p.i * 4, J = p.j * 4, x = E.otra(bx - ax), y = E.otra(by - ay);
      E.i.set([I, I + 2, I + 3, J, J + 2, J + 3, G0, G0 + 1, G0 + 2], x);
      E.v.set([1, ux, -uy, -1, -wx, wy], x);
      E.i.set([I + 1, I + 2, I + 3, J + 1, J + 2, J + 3, G0, G0 + 1, G0 + 2], y);
      E.v.set([1, uy, ux, -1, -wy, -wx], y);
      for (let k = 0; k < 3; k++) {
        E.v[x + 6 + k] = ux * fa[k] - wx * fb[k];
        E.v[y + 6 + k] = uy * fa[k] - wy * fb[k];
      }
    }
    const rigidez = new Float64Array(n);
    for (let k = 0; k < ms.length; k++) {
      rigidez[k * 4] = rigidez[k * 4 + 1] = 1 / 60 ** 2;
      rigidez[k * 4 + 2] = 1 / 3 ** 2;
      rigidez[k * 4 + 3] = 1 / 6 ** 2;
    }
    for (let k = 0; k < 3; k++) rigidez[G0 + k] = 1 / 40 ** 2;
    const { x } = resolver(n, E, rigidez, 1.5);
    const nuevas = ms.map((m, k) => {
      const s = 1 + x[k * 4 + 2] / H, t = x[k * 4 + 3] / H;
      return {
        x: m.x + x[k * 4], y: m.y + x[k * 4 + 1],
        a: s * m.a - t * m.c, b: s * m.b - t * m.d,
        c: s * m.c + t * m.a, d: s * m.d + t * m.b,
        f: m.f.map((v, i) => Math.max(-0.25, Math.min(0.25, v + x[G0 + i] / H))),
      };
    });
    return nuevas;
  }

  function desajuste(ms, puntos) {
    if (!puntos.length) return null;
    const e = puntos.map(p => {
      const [ax, ay] = alLienzo(ms[p.i], p.px, p.py), [bx, by] = alLienzo(ms[p.j], p.qx, p.qy);
      return Math.hypot(ax - bx, ay - by);
    }).sort((a, b) => a - b);
    return { mitad: e[e.length >> 1], casiTodos: e[Math.floor(e.length * 0.9)], puntos: e.length };
  }

  /** De seis números corridos por punto (pareja, x, y, x, y, parecido) a fichas, en el orden de las
      parejas. */
  function desplegar(n, pares) {
    const L = [];
    for (let k = 0; k < n.length; k += 6) {
      const [i, j] = pares[n[k]];
      L.push({ i, j, px: n[k + 1], py: n[k + 2], qx: n[k + 3], qy: n[k + 4], v: n[k + 5] });
    }
    return L;
  }

  /** Corrige posiciones, giros y lente, a partir de lo que ya sabe cada foto. Quien llama decide si las
      cuentas se hacen aquí mismo (dando las fotos en gris) o repartidas: medir(pares, ms, alcance) busca los
      puntos iguales y afina(ms, puntos, pares) corrige con ellos. El resultado es el mismo. */
  async function geometria(fotos, como) {
    const grises = Array.isArray(como) ? como : null;
    const medir = grises
      ? (pares, ms, alcance) => pares.flatMap(([i, j]) => puntosDePar(i, j, ms, grises, alcance))
      : como.medir;
    let ms = fotos.map(matriz), antes = null, puntos = [];
    const pares = emparejar(fotos);
    for (const alcance of [14, 6]) {
      puntos = await medir(pares, ms, alcance);
      antes ??= desajuste(ms, puntos);
      if (puntos.length < 6) break; // muy poco en común: se dejan como estaban
      ms = await (grises ? afinar : como.afinar)(ms, puntos, pares);
    }
    return { ms, forma: ms.at(-1).f, pares, antes, despues: desajuste(ms, puntos) };
  }

  /* ---------- 2. luz y color ---------- */

  const base = (x, y) => {
    const r = x * x + y * y;
    return [x, y, x * x, y * y, x * y, r * r, r * r * r];
  };
  const NB = 7;
  /** La misma cuenta para cada uno de los 40 x 40 cuadros de la foto, hecha una sola vez. */
  const BASES = Array.from({ length: C * C }, (_, k) => (
    base(((k % C + 0.5) * 16 - H) / H, (((k / C | 0) + 0.5) * 16 - H) / H)
  ));

  /** Cuadros de vidrio vacío: sin tejido alrededor, lisos y de los más claros de la foto.
      El vidrio es igual en toda la lámina, así que sirve para comparar fotos aunque no se encimen. */
  function buscarVidrio(f, chica) {
    if (!f.tej) return [];
    const verde = (u, v) => chica[(v * C + u) * 3 + 1];
    const orden = Array.from({ length: C * C }, (_, k) => chica[k * 3 + 1]).sort((a, b) => a - b);
    const claro = orden[Math.floor(orden.length * 0.95)] * 0.6;
    const L = [];
    for (let v = 1; v < C - 1; v += 2) {
      for (let u = 1; u < C - 1; u += 2) {
        const x = Math.floor((u * 16) / C), y = Math.floor((v * 16) / C), g = verde(u, v);
        let hay = g < claro;
        for (let j = -1; j <= 1 && !hay; j++) {
          for (let i = -1; i <= 1 && !hay; i++) {
            hay = Boolean(f.tej[Math.max(0, Math.min(15, y + j)) * 16 + Math.max(0, Math.min(15, x + i))]);
            hay ||= Math.abs(verde(u + i, v + j) - g) > g * 0.035;
          }
        }
        if (!hay) L.push([u, v]);
      }
    }
    return L;
  }

  /** Cuadros que ven dos fotos a la vez: cuál es en la primera (a), dónde cae en la segunda (s, t) y cuánto
      cambia entre los dos lugares la forma de la sombra (d). */
  function muestrear(ms, invs, pares) {
    const tope = pares.length * 169;
    const M = {
      n: 0, i: new Int32Array(tope), j: new Int32Array(tope), a: new Int32Array(tope),
      s: new Float64Array(tope), t: new Float64Array(tope), d: new Float64Array(tope * NB),
    };
    for (const [i, j] of pares) {
      for (let v = 1; v < C; v += 3) {
        for (let u = 1; u < C; u += 3) {
          const [X, Y] = alLienzo(ms[i], (u + 0.5) * 16 - H, (v + 0.5) * 16 - H);
          const [qx, qy] = aLaFoto(ms[j], invs[j], X, Y);
          const s = (qx + H) / 16 - 0.5, t = (qy + H) / 16 - 0.5;
          if (s < 0 || t < 0 || s > C - 1.01 || t > C - 1.01) continue;
          const m = M.n++, fa = BASES[v * C + u], fb = base(qx / H, qy / H);
          M.i[m] = i;
          M.j[m] = j;
          M.a[m] = v * C + u;
          M.s[m] = s;
          M.t[m] = t;
          for (let k = 0; k < NB; k++) M.d[m * NB + k] = fa[k] - fb[k];
        }
      }
    }
    return M;
  }

  /** chicas: por foto, 40 x 40 x 3 con el color medio de cada cuadro de 16 píxeles.
      Devuelve por canal, en logaritmos, el brillo de cada foto, la sombra común y el brillo del vidrio. */
  function luz(ms, pares, chicas, fotos) {
    const comun = prepararLuz(ms, pares, chicas, fotos);
    return completar([0, 1, 2].map(ch => luzDeCanal(comun, chicas, ch)));
  }

  /** Lo que es igual para los tres colores: qué cuadros se comparan y dónde hay vidrio. */
  function prepararLuz(ms, pares, chicas, fotos) {
    const vidrio = fotos.map((f, k) => buscarVidrio(f, chicas[k]));
    const cuantos = vidrio.reduce((s, v) => s + v.length, 0), M = muestrear(ms, ms.map(inversa), pares);
    return { n: ms.length, M, vidrio, cuantos };
  }

  /** Un color: rojo, verde o azul. No depende de los otros, así que cada uno lo puede calcular un obrero. */
  function luzDeCanal({ n, M, vidrio, cuantos }, chicas, ch) {
    const E = new Ecuaciones(M.n + cuantos), rigidez = new Float64Array(n + NB + 1).fill(0.05);
    const datos = new Uint16Array(n);
    for (let k = 0; k < n; k++) rigidez[k] = 1.5;
    vidrio.forEach((L, foto) => {
      for (const [u, v] of L) {
        const c = chicas[foto][(v * C + u) * 3 + ch];
        if (c < 14 || c > 252) continue;
        const b = base((u + 0.5) * 16 / H - 1, (v + 0.5) * 16 / H - 1), o = E.otra(Math.log(c / 200));
        E.i[o] = foto;
        E.i[o + 1] = n + NB;
        E.v[o] = E.v[o + 1] = 1;
        for (let k = 0; k < NB; k++) {
          E.i[o + 2 + k] = n + k;
          E.v[o + 2 + k] = b[k];
        }
        datos[foto]++;
      }
    });
    for (let m = 0; m < M.n; m++) {
      const i = M.i[m], j = M.j[m], va = chicas[i][M.a[m] * 3 + ch];
      const vb = tomar(chicas[j], M.s[m], M.t[m], ch);
      if (va < 14 || vb < 14 || va > 251 || vb > 251) continue;
      const o = E.otra(Math.log(va / vb));
      E.i[o] = i;
      E.i[o + 1] = j;
      E.v[o] = 1;
      E.v[o + 1] = -1;
      for (let k = 0; k < NB; k++) {
        E.i[o + 2 + k] = n + k;
        E.v[o + 2 + k] = M.d[m * NB + k];
      }
      datos[i]++;
      datos[j]++;
    }
    const { x } = resolver(n + NB + 1, E, rigidez, 0.05, 6);
    const visto = cuantos >= 40 ? 200 * Math.exp(x[n + NB]) : null;
    return { brillo: x.slice(0, n), sombra: x.slice(n, n + NB), vidrio: visto, datos };
  }

  /** Si el teléfono quemó un color en una foto, no hay con qué medirlo: se deduce del mejor medido. */
  function completar(canales) {
    const n = canales[0].brillo.length;
    const firme = (c, k) => c.datos[k] >= 0.4 * Math.max(...canales.map(q => q.datos[k]));
    for (const c of canales) {
      for (let k = 0; k < n; k++) {
        if (firme(c, k)) continue;
        const guia = canales.reduce((a, b) => (b.datos[k] > a.datos[k] ? b : a));
        const L = [];
        for (let q = 0; q < n; q++) if (firme(c, q) && firme(guia, q)) L.push(c.brillo[q] - guia.brillo[q]);
        L.sort((a, b) => a - b);
        c.brillo[k] = guia.brillo[k] + (L.length ? L[L.length >> 1] : 0);
      }
    }
    return canales;
  }

  function tomar(c, s, t, ch) {
    const i = s | 0, j = t | 0, p = s - i, q = t - j, k = (j * C + i) * 3 + ch, abajo = C * 3;
    return (c[k] * (1 - p) + c[k + 3] * p) * (1 - q) + (c[k + abajo] * (1 - p) + c[k + abajo + 3] * p) * q;
  }

  /** Factor por el que se multiplica cada canal en cada cuadro de 4 píxeles de la foto. */
  const L4 = F / 4;
  function correcciones(canales) {
    return canales.map(canal => {
      const { sombra } = canal;
      const o = new Float32Array(L4 * L4);
      let suma = 0;
      for (let y = 0; y < L4; y++) {
        for (let x = 0; x < L4; x++) {
          const b = base((x + 0.5) / (L4 / 2) - 1, (y + 0.5) / (L4 / 2) - 1);
          let s = 0;
          for (let k = 0; k < NB; k++) s += sombra[k] * b[k];
          o[y * L4 + x] = s;
          suma += s;
        }
      }
      const media = suma / o.length; // que la foto típica conserve su brillo
      canal.media = media;
      return o.map(s => Math.exp(Math.max(-1.2, Math.min(1.2, media - s))));
    });
  }

  const VIDRIO = 244;
  /** El vidrio vacío debe verse blanco. Si nunca se vio, se conservan los colores tal como salieron. */
  function blanco(canales) {
    if (canales.some(c => c.vidrio == null)) return [1, 1, 1];
    return canales.map(c => Math.max(0.75, Math.min(2.4, VIDRIO / (c.vidrio * Math.exp(c.media)))));
  }

  /* ---------- 3. armar el lienzo ---------- */

  /** Peso según la distancia al centro: gana la foto más céntrica, con una transición corta. */
  const PESO = (() => {
    const n = 1024, t = new Float32Array(n + 1);
    for (let i = 0; i <= n; i++) t[i] = Math.max(0, 1 - Math.sqrt((i / n) * 2) / 1.45) ** 16 + 1e-9;
    return { t, n };
  })();

  /** Bloques de vidrio con todas sus vecinas también vacías: dentro del tejido nunca se toca el color. */
  function sinTejido(tej) {
    if (!tej) return null;
    return Uint8Array.from(tej, (_, k) => {
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const x = (k % 16) + i, y = (k >> 4) + j;
          if (x >= 0 && y >= 0 && x < 16 && y < 16 && tej[y * 16 + x]) return 0;
        }
      }
      return 1;
    });
  }

  /** Prepara todo lo que hace falta para pintar, foto por foto. */
  function preparar(fotos, geo, canales) {
    const factores = correcciones(canales), tono = blanco(canales);
    return fotos.map((f, n) => {
      const m = geo.ms[n];
      const esquinas = [[-H, -H], [H, -H], [H, H], [-H, H]].map(([x, y]) => alLienzo(m, x, y));
      const xs = esquinas.map(e => e[0]), ys = esquinas.map(e => e[1]);
      return {
        id: f.id, m, inv: inversa(m), fija: f.fija, factores,
        vacio: canales[0].vidrio == null ? null : sinTejido(f.tej),
        gana: [0, 1, 2].map(ch => tono[ch] * Math.exp(-canales[ch].brillo[n])),
        // lo borroso solo se usa si no hay otra
        zona: (f.nz || []).map(v => (v != null && v < 0.36 ? 0.02 : 1)),
        caja: [Math.min(...xs) - 4, Math.min(...ys) - 4, Math.max(...xs) + 4, Math.max(...ys) + 4],
      };
    });
  }

  // Una fila de la tesela: dónde cae cada píxel en la foto y cuánto pesa. Es la cuenta que más se repite de toda
  // la app. Va en tres pasadas cortas porque el navegador las acelera mucho mejor que una larga.
  const FX = new Float64Array(2048), FY = new Float64Array(2048), FW = new Float64Array(2048);

  /** Dónde caen en la foto n píxeles seguidos del lienzo, empezando en (X, Y). */
  function ubicar({ inv, m }, X, Y, n) {
    const { a, c } = inv, centro = m.x, dy = Y - m.y, bx = inv.b * dy, by = inv.d * dy, [ix, iy, curva] = m.f;
    for (let x = 0; x < n; x++) {
      const dx = X + x - centro, qx = a * dx + bx, qy = c * dx + by, nx = qx / H, ny = qy / H;
      const g = ix * nx + iy * ny, r = curva * (nx * nx + ny * ny), gg = 2 * g; // lo mismo que lente.inverso
      let k = 1 / (1 + g + r);
      k -= (k * (1 + k * (g + k * r)) - 1) / (1 + k * (gg + 3 * k * r));
      k -= (k * (1 + k * (g + k * r)) - 1) / (1 + k * (gg + 3 * k * r));
      k -= (k * (1 + k * (g + k * r)) - 1) / (1 + k * (gg + 3 * k * r));
      FX[x] = qx * k;
      FY[x] = qy * k;
    }
  }

  /** Cuánto pesa cada uno: más cerca del centro, más. Cero si cae fuera de la foto. */
  function pesar(n, zona, fija) {
    const tope = H - 1.5, t = PESO.t, cuantos = PESO.n;
    for (let x = 0; x < n; x++) {
      const px = FX[x], py = FY[x], lx = px < 0 ? -px : px, ly = py < 0 ? -py : py;
      const borde = tope - (lx > ly ? lx : ly);
      if (!(borde > 0)) {
        FW[x] = 0;
        continue;
      }
      const lugar = (((px * px + py * py) / (H * H)) * 0.5 * cuantos) | 0;
      let w = t[lugar < cuantos ? lugar : cuantos];
      if (borde < 14) {
        const r = borde / 14;
        w *= r * r;
      }
      FW[x] = w;
    }
    if (zona) {
      for (let x = 0; x < n; x++) {
        FW[x] *= zona[((((FY[x] + H) * 3) / F) | 0) * 3 + (((FX[x] + H) * 3) / F | 0)] ?? 1;
      }
    }
    if (!fija) return;
    const mx = (fija.x - 0.5) * F, my = (fija.y - 0.5) * F, mr = ((fija.r + 0.04) * F) ** 2;
    for (let x = 0; x < n; x++) {
      const ex = FX[x] - mx, ey = FY[x] - my;
      if (ex * ex + ey * ey < mr) FW[x] *= 1e-4;
    }
  }

  /** Suma los colores de una fila, ya corregidos. o: primer valor de la fila en el acumulador. */
  function mezclar(ac, o, n, q, pix) {
    const { factores: [f0, f1, f2], gana: [g0, g1, g2], vacio } = q;
    for (let x = 0; x < n; x++, o += 4) {
      const w = FW[x];
      if (w === 0) continue;
      const u = FX[x] + H - 0.5, v = FY[x] + H - 0.5, i = u | 0, j = v | 0, p = u - i, s = v - j;
      const a = (j * F + i) * 4, b = a + F * 4, l = (j >> 2) * L4 + (i >> 2);
      const c00 = (1 - p) * (1 - s), c10 = p * (1 - s), c01 = (1 - p) * s, c11 = p * s;
      const rojo = pix[a] * c00 + pix[a + 4] * c10 + pix[b] * c01 + pix[b + 4] * c11;
      const verde = pix[a + 1] * c00 + pix[a + 5] * c10 + pix[b + 1] * c01 + pix[b + 5] * c11;
      const azul = pix[a + 2] * c00 + pix[a + 6] * c10 + pix[b + 2] * c01 + pix[b + 6] * c11;
      let cr = g0 * f0[l] * rojo, cg = g1 * f1[l] * verde, cb = g2 * f2[l] * azul;
      if (vacio && (rojo > 243 || verde > 243 || azul > 243) && vacio[(j / 40 | 0) * 16 + (i / 40 | 0)]) {
        // vidrio quemado: el valor real era mayor
        const t = Math.min(1, (Math.max(rojo, verde, azul) - 243) / 10);
        if (cr < VIDRIO) cr += (VIDRIO - cr) * t;
        if (cg < VIDRIO) cg += (VIDRIO - cg) * t;
        if (cb < VIDRIO) cb += (VIDRIO - cb) * t;
      }
      ac[o] += w * cr;
      ac[o + 1] += w * cg;
      ac[o + 2] += w * cb;
      ac[o + 3] += w;
    }
  }

  /** Suma una foto dentro de una tesela. pix: 640 x 640 RGBA. ac: acumulador de 4 valores por píxel. */
  function sumar(ac, T, X0, Y0, q, pix) {
    const x0 = Math.max(0, Math.floor(q.caja[0] - X0)), x1 = Math.min(T, Math.ceil(q.caja[2] - X0));
    const y0 = Math.max(0, Math.floor(q.caja[1] - Y0)), y1 = Math.min(T, Math.ceil(q.caja[3] - Y0));
    if (x1 <= x0) return;
    const zona = q.zona.every(v => v === 1) && (q.zona.length === 9 || !q.zona.length) ? null : q.zona;
    for (let y = y0; y < y1; y++) {
      ubicar(q, X0 + x0 + 0.5, Y0 + y + 0.5, x1 - x0);
      pesar(x1 - x0, zona, q.fija);
      mezclar(ac, (y * T + x0) * 4, x1 - x0, q, pix);
    }
  }

  function terminar(ac, salida) {
    for (let k = 0; k < ac.length; k += 4) {
      const w = ac[k + 3];
      if (!w) continue;
      salida[k] = ac[k] / w;
      salida[k + 1] = ac[k + 1] / w;
      salida[k + 2] = ac[k + 2] / w;
      salida[k + 3] = 255;
    }
  }

  /** Versión gris de 320 y versión de color de 40, promediando de verdad para no inventar detalle.
      Se recorre por cuadros de 16 x 16. Los colores se suman como enteros, que no se redondean. */
  function reducir(p) {
    const gris = new Float32Array(G * G), chica = new Float32Array(C * C * 3), W = F * 4, tono = Math.fround;
    for (let q = 0; q < C * C; q++) {
      const x0 = (q % C) * 16, y0 = ((q / C) | 0) * 16;
      let rojo = 0, verde = 0, azul = 0;
      for (let y = y0; y < y0 + 16; y += 2) {
        let a = y * W + x0 * 4, d = (y >> 1) * G + (x0 >> 1);
        for (let x = 0; x < 8; x++, a += 8, d++) {
          const b = a + W;
          const r1 = p[a], g1 = p[a + 1], b1 = p[a + 2], r2 = p[a + 4], g2 = p[a + 5], b2 = p[a + 6];
          const r3 = p[b], g3 = p[b + 1], b3 = p[b + 2], r4 = p[b + 4], g4 = p[b + 5], b4 = p[b + 6];
          rojo += r1 + r2 + r3 + r4;
          verde += g1 + g2 + g3 + g4;
          azul += b1 + b2 + b3 + b4;
          let v = tono((0.3 * r1 + 0.59 * g1 + 0.11 * b1) / 4);
          v = tono(v + (0.3 * r2 + 0.59 * g2 + 0.11 * b2) / 4);
          v = tono(v + (0.3 * r3 + 0.59 * g3 + 0.11 * b3) / 4);
          gris[d] = v + (0.3 * r4 + 0.59 * g4 + 0.11 * b4) / 4;
        }
      }
      chica[q * 3] = rojo / 256;
      chica[q * 3 + 1] = verde / 256;
      chica[q * 3 + 2] = azul / 256;
    }
    return { gris, chica };
  }

  return {
    F, G, C, geometria, puntosDePar, desplegar, afinar, luz, prepararLuz, luzDeCanal, completar,
    preparar, sumar, terminar, reducir, Ecuaciones, resolver,
  };
})();
