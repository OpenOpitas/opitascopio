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
  const CUAL = new Int32Array(K), POR = new Float64Array(K); // la ecuación que se está mirando

  /** Muchas ecuaciones con las mismas incógnitas. ecuacion(q) deja en CUAL qué incógnitas toca y en POR por
      cuánto se multiplica cada una; b[q] es lo que deberían sumar. Aquí está la forma lenta y evidente de
      las dos cuentas; las láminas usan las clases de abajo, que dan lo mismo sin escribir cada ecuación
      completa. */
  class Sistema {
    /** r: lo que falta por explicar. diag: cuánto se sabe de cada incógnita. peso: cuánto se cree cada
        ecuación. */
    residuo(x, r, diag, peso, escala) {
      for (let q = 0; q < this.cuantas; q++) {
        this.ecuacion(q);
        let e = this.b[q];
        for (let k = 0; k < K; k++) e -= POR[k] * x[CUAL[k]];
        const d = e / escala, w = peso[q] = 1 / (1 + d * d);
        for (let k = 0; k < K; k++) {
          r[CUAL[k]] += w * POR[k] * e;
          diag[CUAL[k]] += w * POR[k] * POR[k];
        }
      }
    }
    /** s += AᵀWA v. Se repite más de mil veces por lámina. */
    producto(s, v, peso) {
      for (let q = 0; q < this.cuantas; q++) {
        this.ecuacion(q);
        let r = 0;
        for (let k = 0; k < K; k++) r += POR[k] * v[CUAL[k]];
        r *= peso[q];
        for (let k = 0; k < K; k++) s[CUAL[k]] += POR[k] * r;
      }
    }
  }

  /** Ecuaciones sueltas, cada una con hasta nueve incógnitas. */
  class Ecuaciones extends Sistema {
    constructor() {
      super();
      this.i = [];
      this.v = [];
      this.b = [];
    }
    get cuantas() { return this.b.length; }
    agregar(incognitas, factores, b) {
      for (let k = 0; k < K; k++) {
        this.i.push(incognitas[k] ?? 0);
        this.v.push(factores[k] ?? 0);
      }
      this.b.push(b);
    }
    ecuacion(q) {
      for (let k = 0; k < K; k++) {
        CUAL[k] = this.i[q * K + k];
        POR[k] = this.v[q * K + k];
      }
    }
  }

  /* Una lámina de miles de fotos tiene cientos de miles de ecuaciones. Lo que tarda es traerlas de la
     memoria, así que las dos clases que siguen guardan solo lo que cambia de una a otra y llevan las
     incógnitas comunes a todas en variables sueltas. Suman en el mismo orden que la forma evidente: con
     otro, el redondeo daría algo distinto. */

  /** El mismo punto visto en dos fotos da dos ecuaciones: la de x y la de y. Incógnitas: por foto, corrimiento x, y,
      tamaño y giro; y al final las tres del lente, iguales para todas. sabidas: ecuaciones de más, de una sola
      incógnita, con lo que ya se sabe de cada foto (ver abajo). */
  class Puntos extends Sistema {
    constructor(cuantos, fotos, sabidas = 0) {
      super();
      this.cuantos = cuantos;
      this.cuantas = cuantos * 2 + sabidas;
      this.cual = new Int32Array(sabidas);
      this.por = new Float64Array(sabidas);
      this.lente = fotos * 4;
      this.ij = new Int32Array(cuantos * 2); // la primera incógnita de cada una de las dos fotos
      this.c = new Float64Array(cuantos * 10); // ux, uy, wx, wy; el lente en x (tres) y en y (tres)
      this.b = new Float64Array(this.cuantas);
    }

    ecuacion(q) {
      const de = q - this.cuantos * 2;
      if (de >= 0) {
        CUAL.fill(this.cual[de]);
        POR.fill(0);
        POR[0] = this.por[de];
        return;
      }
      const n = q >> 1, y = q & 1, I = this.ij[n * 2], J = this.ij[n * 2 + 1], { c, lente } = this;
      const o = n * 10;
      const ux = c[o], uy = c[o + 1], wx = c[o + 2], wy = c[o + 3];
      CUAL.set([I + y, I + 2, I + 3, J + y, J + 2, J + 3, lente, lente + 1, lente + 2]);
      if (y) POR.set([1, uy, ux, -1, -wy, -wx, c[o + 7], c[o + 8], c[o + 9]]);
      else POR.set([1, ux, -uy, -1, -wx, wy, c[o + 4], c[o + 5], c[o + 6]]);
    }

    producto(s, v, peso) {
      const { ij, c, lente: L } = this, v0 = v[L], v1 = v[L + 1], v2 = v[L + 2];
      let s0 = s[L], s1 = s[L + 1], s2 = s[L + 2];
      const dobles = this.cuantos * 2;
      for (let q = 0, o = 0; q < dobles; q += 2, o += 10) {
        const I = ij[q], J = ij[q + 1], ux = c[o], uy = c[o + 1], wx = c[o + 2], wy = c[o + 3];
        const x0 = c[o + 4], x1 = c[o + 5], x2 = c[o + 6], y0 = c[o + 7], y1 = c[o + 8], y2 = c[o + 9];
        const i2 = v[I + 2], i3 = v[I + 3], j2 = v[J + 2], j3 = v[J + 3];
        const rx = (v[I] + ux * i2 - uy * i3 - v[J] - wx * j2 + wy * j3 + x0 * v0 + x1 * v1 + x2 * v2)
          * peso[q];
        const ry = (v[I + 1] + uy * i2 + ux * i3 - v[J + 1] - wy * j2 - wx * j3 + y0 * v0 + y1 * v1 + y2 * v2)
          * peso[q + 1];
        s[I] += rx;
        s[I + 1] += ry;
        s[I + 2] = s[I + 2] + ux * rx + uy * ry;
        s[I + 3] = s[I + 3] - uy * rx + ux * ry;
        s[J] -= rx;
        s[J + 1] -= ry;
        s[J + 2] = s[J + 2] - wx * rx - wy * ry;
        s[J + 3] = s[J + 3] + wy * rx - wx * ry;
        s0 = s0 + x0 * rx + y0 * ry;
        s1 = s1 + x1 * rx + y1 * ry;
        s2 = s2 + x2 * rx + y2 * ry;
      }
      s[L] = s0;
      s[L + 1] = s1;
      s[L + 2] = s2;
      this.cual.forEach((k, q) => { s[k] += this.por[q] * (this.por[q] * v[k] * peso[dobles + q]); });
    }
  }

  /** El brillo de un color. Primero los cuadros de vidrio vacío, que deben verse iguales en toda la lámina;
      después los que ven dos fotos a la vez. Incógnitas: el brillo de cada foto, la sombra común (siete) y
      el del vidrio. */
  class Brillos extends Sistema {
    /** M: los cuadros que ven dos fotos, de muestrear(). Los tres colores comparten esa lista. */
    constructor(n, M, tope) {
      super();
      Object.assign(this, { n, M, vidrios: 0, cuantas: 0 });
      this.a = new Int32Array(tope); // vidrio: la foto. Si no, qué cuadro de M
      this.donde = new Int32Array(tope); // vidrio: qué cuadro de la foto
      this.b = new Float64Array(tope);
    }
    vidrio(foto, cuadro, b) {
      this.a[this.cuantas] = foto;
      this.donde[this.cuantas] = cuadro;
      this.b[this.cuantas++] = b;
      this.vidrios = this.cuantas;
    }
    par(m, b) {
      this.a[this.cuantas] = m;
      this.b[this.cuantas++] = b;
    }

    ecuacion(q) {
      const { n, M } = this, k = this.a[q], vidrio = q < this.vidrios;
      CUAL[0] = vidrio ? k : M.i[k];
      CUAL[1] = vidrio ? n + NB : M.j[k];
      POR[0] = 1;
      POR[1] = vidrio ? 1 : -1;
      for (let t = 0; t < NB; t++) {
        CUAL[2 + t] = n + t;
        POR[2 + t] = vidrio ? BASES_VIDRIO[this.donde[q] * NB + t] : M.d[k * NB + t];
      }
    }

    producto(s, v, peso) {
      const { n, a, donde, vidrios, M: { i: Mi, j: Mj, d: Md } } = this;
      const v0 = v[n], v1 = v[n + 1], v2 = v[n + 2], v3 = v[n + 3], v4 = v[n + 4], v5 = v[n + 5];
      const v6 = v[n + 6];
      const vv = v[n + NB];
      let s0 = s[n], s1 = s[n + 1], s2 = s[n + 2], s3 = s[n + 3], s4 = s[n + 4], s5 = s[n + 5], s6 = s[n + 6];
      let sv = s[n + NB];
      for (let q = 0; q < this.cuantas; q++) {
        const k = a[q], esVidrio = q < vidrios, d = esVidrio ? BASES_VIDRIO : Md;
        const o = (esVidrio ? donde[q] : k) * NB;
        const d0 = d[o], d1 = d[o + 1], d2 = d[o + 2], d3 = d[o + 3], d4 = d[o + 4], d5 = d[o + 5];
        const d6 = d[o + 6];
        const i = esVidrio ? k : Mi[k], entre = esVidrio ? v[i] + vv : v[i] - v[Mj[k]];
        const r = (entre + d0 * v0 + d1 * v1 + d2 * v2 + d3 * v3 + d4 * v4 + d5 * v5 + d6 * v6) * peso[q];
        s[i] += r;
        if (esVidrio) sv += r;
        else s[Mj[k]] -= r;
        s0 += d0 * r;
        s1 += d1 * r;
        s2 += d2 * r;
        s3 += d3 * r;
        s4 += d4 * r;
        s5 += d5 * r;
        s6 += d6 * r;
      }
      s.set([s0, s1, s2, s3, s4, s5, s6, sv], n);
    }
  }

  /** Busca los valores que menos contradicen a todas las ecuaciones. rigidez: cuánto se resiste cada
      incógnita a alejarse de cero. Lo que no concuerda con el resto pesa cada vez menos. */
  function resolver(n, E, rigidez, escala, vueltas = 5) {
    const x = new Float64Array(n), peso = new Float64Array(E.cuantas).fill(1), diag = new Float64Array(n);
    const r = new Float64Array(n), z = new Float64Array(n), p = new Float64Array(n), ap = new Float64Array(n);
    const punto = (a, b) => {
      let s = 0;
      for (let k = 0; k < n; k++) s += a[k] * b[k];
      return s;
    };
    for (let vuelta = 0; vuelta < vueltas; vuelta++) {
      r.fill(0);
      diag.set(rigidez);
      E.residuo(x, r, diag, peso, escala);
      for (let k = 0; k < n; k++) {
        r[k] -= rigidez[k] * x[k];
        z[k] = r[k] / diag[k];
      }
      p.set(z);
      let rz = punto(r, z);
      const meta = rz * 1e-10;
      for (let it = 0; it < 250 && rz > meta && rz > 1e-14; it++) {
        for (let k = 0; k < n; k++) ap[k] = rigidez[k] * p[k];
        E.producto(ap, p, peso);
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

  // Todos los puntos van en una sola lista de números, seis por punto: qué pareja, dónde está en la primera
  // foto (px, py), dónde en la segunda (qx, qy) y cuánto se parecen. Siempre en el orden de las parejas.
  const POR_PUNTO = 6;

  /** Incógnitas: por foto, corrimiento x, y, tamaño y giro; y un solo cambio de la forma del lente para
      todas. comun: ver quitarCurva. */
  function afinar(ms, puntos, pares, comun = null) {
    const cuantos = puntos.length / POR_PUNTO, E = new Puntos(cuantos, ms.length, comun?.juego ? ms.length * 2 : 0);
    const G0 = ms.length * 4, n = G0 + 3;
    for (let q = 0; q < cuantos; q++) {
      const [par, px, py, qx, qy] = puntos.subarray(q * POR_PUNTO, q * POR_PUNTO + 5), [i, j] = pares[par];
      const mi = ms[i], mj = ms[j], [ax, ay] = alLienzo(mi, px, py), [bx, by] = alLienzo(mj, qx, qy);
      const ux = (mi.a * px + mi.b * py) / H, uy = (mi.c * px + mi.d * py) / H;
      const wx = (mj.a * qx + mj.b * qy) / H, wy = (mj.c * qx + mj.d * qy) / H;
      const fa = [px / H, py / H, (px * px + py * py) / (H * H)];
      const fb = [qx / H, qy / H, (qx * qx + qy * qy) / (H * H)];
      E.ij[q * 2] = i * 4;
      E.ij[q * 2 + 1] = j * 4;
      E.b[q * 2] = bx - ax;
      E.b[q * 2 + 1] = by - ay;
      E.c.set([ux, uy, wx, wy], q * 10);
      for (let k = 0; k < 3; k++) {
        E.c[q * 10 + 4 + k] = ux * fa[k] - wx * fb[k];
        E.c[q * 10 + 7 + k] = uy * fa[k] - wy * fb[k];
      }
    }
    const rigidez = new Float64Array(n);
    for (let k = 0; k < ms.length; k++) {
      rigidez[k * 4] = rigidez[k * 4 + 1] = 1 / (comun ? 3000 : 60) ** 2;
      rigidez[k * 4 + 2] = comun && !comun.juego ? 1e6 : 1 / 3 ** 2;
      rigidez[k * 4 + 3] = comun && !comun.juego ? 1e6 : 1 / 6 ** 2;
      if (!comun?.juego) continue;
      const falta = [1 - tamanoDe(ms[k]), -giroDe(ms[k])]; // de su tamaño y sin girar
      for (let q = 0; q < 2; q++) { // apartarse lo que suele variar cuesta como un punto que se aparta lo habitual
        E.cual[k * 2 + q] = k * 4 + 2 + q;
        E.por[k * 2 + q] = comun.ruido / (comun.juego[q] * H);
        E.b[cuantos * 2 + k * 2 + q] = E.por[k * 2 + q] * falta[q] * H;
      }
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

  /** De cada punto, a qué distancia quedan sus dos lugares en el lienzo. */
  function distancias(ms, puntos, pares) {
    const e = new Float64Array(puntos.length / POR_PUNTO);
    for (let q = 0, o = 0; q < e.length; q++, o += POR_PUNTO) {
      const [i, j] = pares[puntos[o]], [ax, ay] = alLienzo(ms[i], puntos[o + 1], puntos[o + 2]);
      const [bx, by] = alLienzo(ms[j], puntos[o + 3], puntos[o + 4]);
      e[q] = Math.hypot(ax - bx, ay - by);
    }
    return e;
  }

  function desajuste(ms, puntos, pares) {
    if (!puntos.length) return null;
    const e = distancias(ms, puntos, pares).sort();
    return { mitad: e[e.length >> 1], casiTodos: e[Math.floor(e.length * 0.9)], puntos: e.length };
  }

  /* ---------- láminas enormes ---------- */

  // El error de medir el giro de cada foto se suma de vecina en vecina. Con pocas no se nota; con mil, la lámina se
  // curva unos cien píxeles de punta a punta. La unión no lo corrige sola: ver quitarCurva.
  const MUCHAS = 200;
  const enMedio = L => Float64Array.from(L).sort()[L.length >> 1];
  const giroDe = m => Math.atan2(m.c, m.a), tamanoDe = m => Math.hypot(m.a, m.c);

  /** Cómo quedaría la lámina si el teléfono estuvo fijo en el ocular todo el tiempo. Entonces el giro y el tamaño
      varían un poco de una foto a otra, pero no se van yendo. Cuánto varían (el juego) se ve comparando vecinas; lo
      que se aparte más es error acumulado. Primero se pone el mismo giro a todas, y después cada una se puede apartar
      lo que suele variar. Devuelve { ms, encaja }: encaja dice si los puntos coinciden igual de bien que antes.
      Que encaje no basta para usarla: si el teléfono de verdad se movió mucho, a veces las dos formas encajan igual.
      Eso solo lo sabe quien escaneó, así que se le pregunta. */
  async function quitarCurva({ ms, puntos, pares }, corregir) {
    if (!puntos.length) return { ms, encaja: false };
    const suyos = [ms.map(tamanoDe), ms.map(giroDe)], [tamano, giro] = suyos.map(enMedio);
    const ruido = desajuste(ms, puntos, pares).mitad;
    const juego = suyos.map(v => { // la diferencia entre dos varía raíz de 2 veces más que cada una
      return Math.max(2e-4, 1.05 * enMedio(pares.map(([i, j]) => Math.abs(v[i] - v[j]))));
    });
    // se gira y se ajusta toda la lámina a la vez, para que cada foto quede como la vio la cámara: sin giro y a su
    // tamaño. Así la escala también es la de la cámara
    const c = Math.cos(giro) / tamano, s = Math.sin(giro) / tamano, o = ms[0];
    let otras = ms.map(({ x, y, f }) => {
      const dx = x - o.x, dy = y - o.y;
      return matriz({ gx: o.x + c * dx + s * dy, gy: o.y - s * dx + c * dy, ang: 0, esc: 0, forma: f });
    });
    for (const comun of [{}, { juego, ruido }, { juego, ruido }]) otras = await corregir(otras, puntos, pares, comun);
    otras = llevarSueltas(ms, otras, puntos, pares);
    return { ms: otras, encaja: encajaIgual(ms, otras, puntos, pares, tamano) };
  }

  /** Una foto sin puntos iguales con el resto, o unas pocas que solo coinciden entre sí, no tienen quién las lleve a su
      nuevo lugar. Cada grupo se mueve entero, para quedar junto a lo que tiene al lado igual que antes. */
  function llevarSueltas(ms, otras, puntos, pares) {
    const grupos = agrupar(ms.length, puntos, pares);
    if (grupos.length < 2) return otras;
    const vecinas = ms.map(() => []), nuevas = [...otras], puestas = new Set();
    for (const [i, j] of pares) {
      vecinas[i].push(j);
      vecinas[j].push(i);
    }
    const junto = k => vecinas[k].some(j => puestas.has(j));
    const lejos = (k, j) => Math.hypot(ms[k].x - ms[j].x, ms[k].y - ms[j].y);
    while (grupos.length) { // primero el más grande; después, los que ya tengan al lado a alguien en su lugar
      const [suyas] = grupos.splice(Math.max(0, grupos.findIndex(g => g.some(junto))), 1);
      if (puestas.size) {
        const L = [...puestas], donde = de => L.map(k => [k, de[k].x, de[k].y]), a = mudanza(donde(ms), donde(nuevas));
        let borde = suyas.filter(junto);
        if (!borde.length) { // otro fragmento: su lugar es aproximado, pero que no quede encima del primero
          const falta = k => L.reduce((d, j) => Math.min(d, lejos(k, j)), Infinity);
          borde = [suyas.map(k => [falta(k), k]).reduce((p, q) => (q[0] < p[0] ? q : p))[1]];
        }
        const faltan = borde.map(k => a(ms[k].x, ms[k].y).map((v, eje) => v - (eje ? otras[k].y : otras[k].x)));
        const [dx, dy] = [0, 1].map(eje => faltan.reduce((s, q) => s + q[eje], 0) / borde.length);
        for (const k of suyas) nuevas[k] = { ...otras[k], x: otras[k].x + dx, y: otras[k].y + dy };
      }
      for (const k of suyas) puestas.add(k);
    }
    return nuevas;
  }

  /** Las fotos unidas entre sí por puntos iguales, de una en otra. Devuelve los grupos, primero el más grande. */
  function agrupar(cuantas, puntos, pares) {
    const jefe = Array.from({ length: cuantas }, (_, k) => k), grupos = new Map();
    const elDe = k => {
      while (jefe[k] !== k) k = jefe[k] = jefe[jefe[k]];
      return k;
    };
    for (let o = 0; o < puntos.length; o += POR_PUNTO) {
      if (o && puntos[o] === puntos[o - POR_PUNTO]) continue; // la misma pareja
      const [i, j] = pares[puntos[o]];
      jefe[elDe(i)] = elDe(j);
    }
    for (let k = 0; k < cuantas; k++) {
      const g = elDe(k);
      if (!grupos.has(g)) grupos.set(g, []);
      grupos.get(g).push(k);
    }
    return [...grupos.values()].sort((a, b) => b.length - a.length);
  }

  /** ¿La segunda forma encaja tan bien como la primera, y ninguna foto sale perdiendo? tamano: cuánto más grande es
      el primer lienzo, para medir las dos con la misma regla. */
  function encajaIgual(ms, otras, puntos, pares, tamano) {
    const antes = distancias(ms, puntos, pares), ahora = distancias(otras, puntos, pares).map(d => d * tamano);
    let suma = 0, pesos = 0, sobra = 0; // lo que ya no concordaba con el resto cuenta poco
    for (let q = 0; q < antes.length; q++) {
      const w = 1 / (1 + (antes[q] / 1.5) ** 2);
      suma += w * antes[q] ** 2;
      pesos += w;
      sobra += w * (ahora[q] ** 2 - antes[q] ** 2);
    }
    // Fijar del todo el giro y el tamaño le quita dos incógnitas a cada foto. Si eran error, el desajuste crece como
    // mucho en dos veces el de medir un punto en una dirección; aquí quedan a medio fijar, así que se tolera una vez.
    // Con el teléfono fijo, en cientos de láminas inventadas nunca pasó de 0,9; vuelto a montar, llega a miles
    if (sobra / (suma / pesos / 2) > ms.length) return false;
    const suyas = ms.map(() => [[], []]); // en el total no se notarían unas pocas fotos mal puestas
    for (let q = 0; q < antes.length; q++) {
      for (const k of pares[puntos[q * POR_PUNTO]]) {
        suyas[k][0].push(antes[q]);
        suyas[k][1].push(ahora[q]);
      }
    }
    return suyas.every(([a, b]) => a.length < 4 || enMedio(b) < Math.max(enMedio(a) * 1.6, enMedio(a) + 0.8));
  }

  /** Lleva unos puntos a otros con un solo corrimiento, giro y tamaño: los que mejor cuadran. L: [{ x, y, u, v, w }],
      de (x, y) a (u, v), y cuánto cuenta cada uno. solo: el giro y el tamaño que se usan si hay un único punto.
      Devuelve la función que los lleva. */
  function semejanza(L, solo = [1, 0]) {
    const total = L.reduce((s, q) => s + q.w, 0), medio = k => L.reduce((s, q) => s + q.w * q[k], 0) / total;
    const [mx, my, mu, mv] = ['x', 'y', 'u', 'v'].map(medio);
    let a = 0, b = 0, t = 0;
    for (const q of L) {
      const x = q.x - mx, y = q.y - my, u = q.u - mu, v = q.v - mv;
      a += q.w * (x * u + y * v);
      b += q.w * (x * v - y * u);
      t += q.w * (x * x + y * y);
    }
    [a, b] = t > 0 ? [a / t, b / t] : solo;
    return (x, y) => [mu + a * (x - mx) - b * (y - my), mv + b * (x - mx) + a * (y - my)];
  }

  /** Las n más cercanas a un punto, empezando por la que más. */
  function cercanas(L, x, y, n) {
    const C = [];
    for (const q of L) {
      const d = Math.hypot(q.x - x, q.y - y);
      if (C.length === n && d >= C[n - 1].d) continue;
      let k = Math.min(C.length, n - 1);
      for (; k > 0 && C[k - 1].d > d; k--) C[k] = C[k - 1];
      C[k] = { ...q, d };
    }
    return C;
  }

  /** Cuánto giró y cambió de tamaño el conjunto: lo habitual entre una foto y la que tiene más cerca. */
  function cambioComun(L) {
    const paso = Math.max(1, Math.floor(L.length / 31)), giros = [], tamanos = [];
    for (let k = 0; k < L.length; k += paso) {
      const p = L[k], q = cercanas(L, p.x, p.y, 2)[1];
      if (!q?.d) continue;
      const x = q.x - p.x, y = q.y - p.y, u = q.u - p.u, v = q.v - p.v;
      giros.push(Math.atan2(x * v - y * u, x * u + y * v));
      tamanos.push(Math.hypot(u, v) / q.d);
    }
    if (!giros.length) return [1, 0];
    const giro = enMedio(giros), tamano = enMedio(tamanos);
    return [tamano * Math.cos(giro), tamano * Math.sin(giro)];
  }

  /** Dónde queda un lugar del lienzo cuando las fotos cambian de sitio: se mueve con las que tiene más cerca. Así una
      etiqueta sigue señalando la misma célula. Si dos fragmentos se juntaron, las del otro se movieron distinto: solo
      cuentan las que van con la más cercana. antes, ahora: de cada foto, su centro en el lienzo: [id, x, y]. */
  function mudanza(antes, ahora) {
    const nuevas = new Map(ahora.map(([id, x, y]) => [id, [x, y]])), L = [];
    for (const [id, x, y] of antes) if (nuevas.has(id)) L.push({ x, y, u: nuevas.get(id)[0], v: nuevas.get(id)[1] });
    if (!L.length) return (x, y) => [x, y];
    const [a, b] = cambioComun(L);
    const vanJuntas = (p, q) => { // se enciman y, sin contar lo que giró todo, se movieron casi igual
      const x = q.x - p.x, y = q.y - p.y, u = q.u - p.u, v = q.v - p.v;
      if (Math.abs(x) >= F || Math.abs(y) >= F) return false;
      return Math.hypot(u - a * x + b * y, v - b * x - a * y) <= Math.max(20, 0.1 * Math.hypot(x, y));
    };
    return (x, y) => {
      const cerca = cercanas(L, x, y, 12), suyas = cerca.filter(q => vanJuntas(cerca[0], q)).slice(0, 5);
      return semejanza(suyas.map(q => ({ ...q, w: 1 / (100 + q.d) ** 3 })), [a, b])(x, y);
    };
  }

  /** Los puntos llegan por grupos y en cualquier orden de parejas; aquí quedan en su orden. Importa: sumar lo
      mismo en otro orden daría un resultado apenas distinto. */
  function enOrden(partes, parejas) {
    const van = new Int32Array(parejas + 1); // cuántos hay antes de los de cada pareja
    for (const p of partes) for (let k = 0; k < p.length; k += POR_PUNTO) van[p[k] + 1]++;
    for (let n = 0; n < parejas; n++) van[n + 1] += van[n];
    const o = new Float64Array(van[parejas] * POR_PUNTO);
    for (const p of partes) {
      for (let k = 0; k < p.length; k += POR_PUNTO) {
        o.set(p.subarray(k, k + POR_PUNTO), van[p[k]]++ * POR_PUNTO);
      }
    }
    return o;
  }

  /** Corrige posiciones, giros y lente, a partir de lo que ya sabe cada foto. Quien llama decide si las
      cuentas se hacen aquí mismo (dando las fotos en gris) o repartidas: medir(pares, ms, alcance) busca los
      puntos iguales y afinar(ms, puntos, pares) corrige con ellos. El resultado es el mismo. */
  async function geometria(fotos, como) {
    const grises = Array.isArray(como) ? como : null;
    const aqui = (pares, ms, alcance) => Float64Array.from(pares.flatMap(([i, j], n) => (
      puntosDePar(i, j, ms, grises, alcance).flatMap(p => [n, p.px, p.py, p.qx, p.qy, p.v]))));
    const medir = grises ? aqui : como.medir, corregir = grises ? afinar : como.afinar;
    let ms = fotos.map(matriz), antes = null, puntos = [];
    const pares = emparejar(fotos);
    for (const alcance of [14, 6]) {
      puntos = await medir(pares, ms, alcance);
      antes ??= desajuste(ms, puntos, pares);
      if (puntos.length < 6 * POR_PUNTO) break; // muy poco en común: se dejan como estaban
      ms = await corregir(ms, puntos, pares);
    }
    return { ms, forma: ms.at(-1).f, pares, puntos, antes, despues: desajuste(ms, puntos, pares) };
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
  const BASES_VIDRIO = Float64Array.from(Array.from({ length: C * C }, (_, k) => (
    base((k % C + 0.5) * 16 / H - 1, ((k / C | 0) + 0.5) * 16 / H - 1)
  )).flat());

  /** Cuadros de vidrio vacío: sin tejido alrededor, lisos y de los más claros de la foto.
      El vidrio es igual en toda la lámina, así que sirve para comparar fotos aunque no se encimen. */
  function buscarVidrio(f, verdes) {
    if (!f.tej) return [];
    const verde = (u, v) => verdes[v * C + u], orden = verdes.slice().sort();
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

  // de los 40 x 40 cuadros de una foto se miran 13 x 13, repartidos por igual
  const MIRADOS = Array.from({ length: 169 }, (_, k) => ((k / 13 | 0) * 3 + 1) * C + (k % 13) * 3 + 1);

  /** Los que ven dos fotos: por cada uno, las dos fotos (i, j), cuál es en la primera (a), dónde cae en la
      segunda (s, t) y cuánto cambia entre los dos lugares la forma de la sombra (d). Son cientos de miles:
      van en listas compactas que crecen a medida que hace falta. */
  class Compartidos {
    constructor(cuantos) {
      this.n = 0;
      this.crecer(Math.max(169, cuantos));
    }
    crecer(tope) {
      const mas = (Tipo, antes, n) => {
        const L = new Tipo(n);
        if (antes) L.set(antes);
        return L;
      };
      this.tope = tope;
      for (const k of ['i', 'j', 'a']) this[k] = mas(Int32Array, this[k], tope);
      for (const k of ['s', 't']) this[k] = mas(Float64Array, this[k], tope);
      this.d = mas(Float64Array, this.d, tope * NB);
    }
  }

  function muestrear(ms, invs, pares) {
    const M = new Compartidos(pares.length * 60), X = new Float64Array(169), Y = new Float64Array(169);
    let de = -1;
    for (const [i, j] of pares) {
      if (i !== de) { // en qué lugar del lienzo caen los de la primera foto: sirve para todas sus parejas
        de = i;
        MIRADOS.forEach((a, k) => {
          [X[k], Y[k]] = alLienzo(ms[i], (a % C + 0.5) * 16 - H, ((a / C | 0) + 0.5) * 16 - H);
        });
      }
      if (M.n + 169 > M.tope) M.crecer(Math.ceil(M.tope * 1.5) + 169);
      enLaSegunda(M, i, j, ms[j], invs[j], X, Y);
    }
    return M;
  }

  function enLaSegunda(M, i, j, mj, inv, X, Y) {
    for (let k = 0; k < 169; k++) {
      const dx = X[k] - mj.x, dy = Y[k] - mj.y; // lo mismo que aLaFoto
      const qx = inv.a * dx + inv.b * dy, qy = inv.c * dx + inv.d * dy, e = inverso(mj.f, qx / H, qy / H);
      const px = qx * e, py = qy * e, s = (px + H) / 16 - 0.5, t = (py + H) / 16 - 0.5;
      if (s < 0 || t < 0 || s > C - 1.01 || t > C - 1.01) continue;
      const m = M.n++, a = MIRADOS[k];
      M.i[m] = i;
      M.j[m] = j;
      M.a[m] = a;
      M.s[m] = s;
      M.t[m] = t;
      // base() en el primer lugar menos base() en el segundo
      const x = px / H, y = py / H, xx = x * x, yy = y * y, r = xx + yy, fa = BASES[a], { d } = M, o = m * NB;
      d[o] = fa[0] - x;
      d[o + 1] = fa[1] - y;
      d[o + 2] = fa[2] - xx;
      d[o + 3] = fa[3] - yy;
      d[o + 4] = fa[4] - x * y;
      d[o + 5] = fa[5] - r * r;
      d[o + 6] = fa[6] - r * r * r;
    }
  }

  // El color medio de cada cuadro de 16 x 16 píxeles es una suma de números enteros partida por 256: guardado
  // como la suma, cabe exacto en 16 bits. Un color de todas las fotos va en una sola lista, 40 x 40 por foto.
  const CC = C * C;
  function empacarColor(chicas, ch) {
    const o = new Uint16Array(chicas.length * CC);
    chicas.forEach((c, n) => { for (let k = 0; k < CC; k++) o[n * CC + k] = c[k * 3 + ch] * 256; });
    return o;
  }

  /** chicas: por foto, 40 x 40 x 3 con el color medio de cada cuadro de 16 píxeles.
      Devuelve por canal, en logaritmos, el brillo de cada foto, la sombra común y el brillo del vidrio. */
  function luz(ms, pares, chicas, fotos) {
    const colores = [0, 1, 2].map(ch => empacarColor(chicas, ch));
    const comun = prepararLuz(ms, pares, colores[1], fotos);
    return completar(colores.map(color => luzDeCanal(comun, color)));
  }

  /** Lo que es igual para los tres colores: qué cuadros se comparan y dónde hay vidrio. Se busca en el verde. */
  function prepararLuz(ms, pares, verde, fotos) {
    const vidrio = fotos.map((f, n) => buscarVidrio(f, verde.subarray(n * CC, (n + 1) * CC)));
    const cuantos = vidrio.reduce((s, v) => s + v.length, 0), M = muestrear(ms, ms.map(inversa), pares);
    return { n: ms.length, M, vidrio, cuantos };
  }

  /** Un color: rojo, verde o azul. No depende de los otros, así que cada uno lo puede calcular un obrero. */
  function luzDeCanal({ n, M, vidrio, cuantos }, color) {
    const E = new Brillos(n, M, M.n + cuantos), rigidez = new Float64Array(n + NB + 1).fill(0.05);
    const datos = new Uint16Array(n);
    for (let k = 0; k < n; k++) rigidez[k] = 1.5;
    vidrio.forEach((L, foto) => {
      for (const [u, v] of L) {
        const c = color[foto * CC + v * C + u] / 256;
        if (c < 14 || c > 252) continue;
        E.vidrio(foto, v * C + u, Math.log(c / 200));
        datos[foto]++;
      }
    });
    for (let m = 0; m < M.n; m++) {
      const i = M.i[m], j = M.j[m], va = color[i * CC + M.a[m]] / 256;
      const vb = tomar(color, j * CC, M.s[m], M.t[m]) / 256;
      if (va < 14 || vb < 14 || va > 251 || vb > 251) continue;
      E.par(m, Math.log(va / vb));
      datos[i]++;
      datos[j]++;
    }
    const { x } = resolver(n + NB + 1, E, rigidez, 0.05, 6);
    const visto = cuantos >= 40 ? 200 * Math.exp(x[n + NB]) : null;
    return { brillo: x.slice(0, n), sombra: x.slice(n, n + NB), vidrio: visto, datos };
  }

  /** Si el teléfono quemó un color en una foto, no hay con qué medirlo: se deduce del mejor medido. */
  function completar(canales) {
    const n = canales[0].brillo.length, todas = Array.from({ length: n }, (_, k) => k);
    const mas = todas.map(k => Math.max(...canales.map(q => q.datos[k])));
    const firmes = new Map(canales.map(c => [c, todas.map(k => c.datos[k] >= 0.4 * mas[k])]));
    /** Cuánto se diferencian dos colores en las fotos donde los dos se midieron bien. */
    const diferencia = (c, guia) => {
      const buenas = todas.filter(q => firmes.get(c)[q] && firmes.get(guia)[q]);
      const L = buenas.map(q => c.brillo[q] - guia.brillo[q]).sort((a, b) => a - b);
      return L.length ? L[L.length >> 1] : 0;
    };
    for (const c of canales) {
      const de = new Map(); // solo depende de los dos colores: se calcula una vez, no por cada foto
      for (let k = 0; k < n; k++) {
        if (firmes.get(c)[k]) continue;
        const guia = canales.reduce((a, b) => (b.datos[k] > a.datos[k] ? b : a));
        if (!de.has(guia)) de.set(guia, diferencia(c, guia));
        c.brillo[k] = guia.brillo[k] + de.get(guia);
      }
    }
    return canales;
  }

  /** El color entre cuatro cuadros. o: dónde empieza la foto en la lista. */
  function tomar(c, o, s, t) {
    const i = s | 0, j = t | 0, p = s - i, q = t - j, k = o + j * C + i;
    return (c[k] * (1 - p) + c[k + 1] * p) * (1 - q) + (c[k + C] * (1 - p) + c[k + C + 1] * p) * q;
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
    F, G, C, geometria, puntosDePar, enOrden, afinar, luz, empacarColor, prepararLuz, luzDeCanal, completar,
    preparar, sumar, terminar, reducir, resolver, Sistema, Ecuaciones, Puntos, Brillos,
    MUCHAS, quitarCurva, desajuste, semejanza, mudanza,
  };
})();
