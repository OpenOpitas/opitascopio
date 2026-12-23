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

  /** filas: [{ i: índices, v: valores, b }]. rigidez: cuánto se resiste cada incógnita a alejarse de cero.
      Lo que no concuerda con el resto pesa cada vez menos. */
  function resolver(n, filas, rigidez, escala, vueltas = 5) {
    const x = new Float64Array(n), peso = new Float64Array(filas.length).fill(1);
    const prod = v => { // (AᵀWA + rigidez) v
      const s = new Float64Array(n);
      for (let k = 0; k < n; k++) s[k] = rigidez[k] * v[k];
      filas.forEach((f, q) => {
        let r = 0;
        for (let k = 0; k < f.i.length; k++) r += f.v[k] * v[f.i[k]];
        r *= peso[q];
        for (let k = 0; k < f.i.length; k++) s[f.i[k]] += f.v[k] * r;
      });
      return s;
    };
    for (let vuelta = 0; vuelta < vueltas; vuelta++) {
      const r = new Float64Array(n), diag = Float64Array.from(rigidez);
      filas.forEach((f, q) => {
        let e = f.b;
        for (let k = 0; k < f.i.length; k++) e -= f.v[k] * x[f.i[k]];
        peso[q] = 1 / (1 + (e / escala) ** 2);
        for (let k = 0; k < f.i.length; k++) {
          r[f.i[k]] += peso[q] * f.v[k] * e;
          diag[f.i[k]] += peso[q] * f.v[k] * f.v[k];
        }
      });
      for (let k = 0; k < n; k++) r[k] -= rigidez[k] * x[k];
      let z = r.map((v, k) => v / diag[k]), p = z.slice(), rz = r.reduce((s, v, k) => s + v * z[k], 0);
      const meta = rz * 1e-10;
      for (let it = 0; it < 250 && rz > meta && rz > 1e-14; it++) {
        const ap = prod(p);
        const alfa = rz / p.reduce((s, v, k) => s + v * ap[k], 0);
        for (let k = 0; k < n; k++) {
          x[k] += alfa * p[k];
          r[k] -= alfa * ap[k];
        }
        z = r.map((v, k) => v / diag[k]);
        const nuevo = r.reduce((s, v, k) => s + v * z[k], 0);
        const beta = nuevo / rz;
        rz = nuevo;
        for (let k = 0; k < n; k++) p[k] = z[k] + beta * p[k];
      }
    }
    return { x, peso };
  }

  /* ---------- 1. puntos iguales y posición fina ---------- */

  const R = 12; // medio lado del cuadro que se busca, en la imagen gris

  function cuadro(g, x, y, salto) {
    const v = [];
    let s = 0;
    for (let j = -R; j <= R; j += salto) {
      for (let i = -R; i <= R; i += salto) {
        const q = g[(y + j) * G + x + i];
        v.push(q);
        s += q;
      }
    }
    const media = s / v.length;
    let e = 0;
    for (let k = 0; k < v.length; k++) {
      v[k] -= media;
      e += v[k] * v[k];
    }
    return { v, e };
  }

  function parecido(a, g, x, y, salto) {
    let s = 0, ss = 0, sa = 0, k = 0;
    for (let j = -R; j <= R; j += salto) {
      const fila = (y + j) * G + x;
      for (let i = -R; i <= R; i += salto) {
        const q = g[fila + i];
        s += q;
        ss += q * q;
        sa += a.v[k++] * q;
      }
    }
    return sa / Math.sqrt(a.e * Math.max(1e-6, ss - (s * s) / k));
  }

  /** Busca en B el cuadro que rodea a (ax, ay) en A. Devuelve el lugar con decimales, o null si hay duda. */
  function buscarCuadro(ga, gb, ax, ay, bx, by, alcance) {
    const dentro = (x, y) => x >= R + 1 && y >= R + 1 && x < G - R - 1 && y < G - R - 1;
    const tosco = cuadro(ga, ax, ay, 2);
    if (tosco.e / tosco.v.length < 9) return null; // vidrio o tejido liso: no hay de qué agarrarse
    let mejor = -1, mx = 0, my = 0;
    const vistos = [];
    for (let j = -alcance; j <= alcance; j += 2) {
      for (let i = -alcance; i <= alcance; i += 2) {
        if (!dentro(bx + i, by + j)) continue;
        const v = parecido(tosco, gb, bx + i, by + j, 2);
        vistos.push([v, i, j]);
        if (v > mejor) { mejor = v; mx = i; my = j; }
      }
    }
    if (mejor < 0.55) return null;
    const rival = Math.max(-1, ...vistos.filter(q => Math.hypot(q[1] - mx, q[2] - my) > 5).map(q => q[0]));
    if (mejor - rival < 0.06) return null; // tejido repetido: podría ser cualquiera de los dos
    const fino = cuadro(ga, ax, ay, 1), en = new Map();
    const ver = (i, j) => {
      const c = `${i},${j}`;
      if (!en.has(c)) en.set(c, dentro(bx + i, by + j) ? parecido(fino, gb, bx + i, by + j, 1) : -1);
      return en.get(c);
    };
    let cx = mx, cy = my;
    for (let paso = 0; paso < 6; paso++) {
      let q = [ver(cx, cy), cx, cy];
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const v = ver(cx + i, cy + j);
        if (v > q[0]) q = [v, cx + i, cy + j];
      }
      if (q[1] === cx && q[2] === cy) break;
      [, cx, cy] = q;
    }
    const v = ver(cx, cy);
    if (v < 0.7) return null;
    const cima = (a, b, c) => {
      const d = a - 2 * b + c;
      return d < 0 ? Math.max(-0.5, Math.min(0.5, (a - c) / (2 * d))) : 0;
    };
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

  /** Incógnitas: por foto, corrimiento x, y, tamaño y giro; y un solo cambio de la forma del lente para todas. */
  function afinar(ms, puntos) {
    const G0 = ms.length * 4, n = G0 + 3, filas = [];
    for (const p of puntos) {
      const mi = ms[p.i], mj = ms[p.j];
      const [ax, ay] = alLienzo(mi, p.px, p.py), [bx, by] = alLienzo(mj, p.qx, p.qy);
      const ux = (mi.a * p.px + mi.b * p.py) / H, uy = (mi.c * p.px + mi.d * p.py) / H;
      const wx = (mj.a * p.qx + mj.b * p.qy) / H, wy = (mj.c * p.qx + mj.d * p.qy) / H;
      const fa = [p.px / H, p.py / H, (p.px ** 2 + p.py ** 2) / (H * H)];
      const fb = [p.qx / H, p.qy / H, (p.qx ** 2 + p.qy ** 2) / (H * H)];
      const I = p.i * 4, J = p.j * 4;
      const enX = [1, ux, -uy, -1, -wx, wy, ...fa.map((v, k) => ux * v - wx * fb[k])];
      const enY = [1, uy, ux, -1, -wy, -wx, ...fa.map((v, k) => uy * v - wy * fb[k])];
      filas.push({ i: [I, I + 2, I + 3, J, J + 2, J + 3, G0, G0 + 1, G0 + 2], v: enX, b: bx - ax });
      filas.push({ i: [I + 1, I + 2, I + 3, J + 1, J + 2, J + 3, G0, G0 + 1, G0 + 2], v: enY, b: by - ay });
    }
    const rigidez = new Float64Array(n);
    for (let k = 0; k < ms.length; k++) {
      rigidez[k * 4] = rigidez[k * 4 + 1] = 1 / 60 ** 2;
      rigidez[k * 4 + 2] = 1 / 3 ** 2;
      rigidez[k * 4 + 3] = 1 / 6 ** 2;
    }
    for (let k = 0; k < 3; k++) rigidez[G0 + k] = 1 / 40 ** 2;
    const { x } = resolver(n, filas, rigidez, 1.5);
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

  /** Corrige posiciones, giros y lente, a partir de lo que ya sabe cada foto. ceder: para no bloquear la pantalla. */
  async function geometria(fotos, grises, ceder = async () => {}) {
    let ms = fotos.map(matriz), antes = null, puntos = [];
    const pares = emparejar(fotos);
    for (const alcance of [14, 6]) {
      puntos = [];
      for (const [k, [i, j]] of pares.entries()) {
        puntos.push(...puntosDePar(i, j, ms, grises, alcance));
        if (k % 4 === 3) await ceder();
      }
      antes ??= desajuste(ms, puntos);
      if (puntos.length < 6) break; // muy poco en común: se dejan como estaban
      ms = afinar(ms, puntos);
      await ceder();
    }
    return { ms, forma: ms.at(-1).f, pares, antes, despues: desajuste(ms, puntos) };
  }

  /* ---------- 2. luz y color ---------- */

  const base = (x, y) => {
    const r = x * x + y * y;
    return [x, y, x * x, y * y, x * y, r * r, r * r * r];
  };
  const NB = 7;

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

  /** chicas: por foto, 40 x 40 x 3 con el color medio de cada cuadro de 16 píxeles.
      Devuelve por canal, en logaritmos, el brillo de cada foto, la sombra común y el brillo del vidrio. */
  function luz(ms, pares, chicas, fotos) {
    const invs = ms.map(inversa), n = ms.length;
    const muestras = [];
    for (const [i, j] of pares) {
      for (let v = 1; v < C; v += 3) {
        for (let u = 1; u < C; u += 3) {
          const px = (u + 0.5) * 16 - H, py = (v + 0.5) * 16 - H;
          const [X, Y] = alLienzo(ms[i], px, py);
          const [qx, qy] = aLaFoto(ms[j], invs[j], X, Y);
          const s = (qx + H) / 16 - 0.5, t = (qy + H) / 16 - 0.5;
          if (s < 0 || t < 0 || s > C - 1.01 || t > C - 1.01) continue;
          const fa = base(px / H, py / H), fb = base(qx / H, qy / H);
          muestras.push({ i, j, a: (v * C + u) * 3, s, t, fa, fb });
        }
      }
    }
    const vidrio = fotos.map((f, k) => buscarVidrio(f, chicas[k]));
    const cuantos = vidrio.reduce((s, v) => s + v.length, 0);
    const canales = [0, 1, 2].map(ch => {
      const filas = [], datos = new Uint16Array(n);
      vidrio.forEach((L, foto) => {
        for (const [u, v] of L) {
          const c = chicas[foto][(v * C + u) * 3 + ch];
          if (c < 14 || c > 252) continue;
          const b = base((u + 0.5) * 16 / H - 1, (v + 0.5) * 16 / H - 1), idx = [foto, n + NB], val = [1, 1];
          for (let k = 0; k < NB; k++) {
            idx.push(n + k);
            val.push(b[k]);
          }
          filas.push({ i: idx, v: val, b: Math.log(c / 200) });
          datos[foto]++;
        }
      });
      for (const m of muestras) {
        const va = chicas[m.i][m.a + ch], vb = tomar(chicas[m.j], m.s, m.t, ch);
        if (va < 14 || vb < 14 || va > 251 || vb > 251) continue;
        const idx = [m.i, m.j], val = [1, -1];
        for (let k = 0; k < NB; k++) {
          idx.push(n + k);
          val.push(m.fa[k] - m.fb[k]);
        }
        filas.push({ i: idx, v: val, b: Math.log(va / vb) });
        datos[m.i]++;
        datos[m.j]++;
      }
      const rigidez = new Float64Array(n + NB + 1).fill(0.05);
      for (let k = 0; k < n; k++) rigidez[k] = 1.5;
      const { x } = resolver(n + NB + 1, filas, rigidez, 0.05, 6);
      const visto = cuantos >= 40;
      const vidrioVisto = visto ? 200 * Math.exp(x[n + NB]) : null;
      return { brillo: x.slice(0, n), sombra: x.slice(n, n + NB), vidrio: vidrioVisto, datos };
    });
    completar(canales, n);
    return canales;
  }

  /** Si el teléfono quemó un color en una foto, no hay con qué medirlo: se deduce del mejor medido. */
  function completar(canales, n) {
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

  /** Suma una foto dentro de una tesela. pix: 640 x 640 RGBA. ac: acumulador de 4 valores por píxel. */
  function sumar(ac, T, X0, Y0, q, pix) {
    const x0 = Math.max(0, Math.floor(q.caja[0] - X0)), x1 = Math.min(T, Math.ceil(q.caja[2] - X0));
    const y0 = Math.max(0, Math.floor(q.caja[1] - Y0)), y1 = Math.min(T, Math.ceil(q.caja[3] - Y0));
    const { inv, m, gana, factores, zona, fija } = q, [f0, f1, f2] = factores, tope = H - 1.5;
    const mx = fija ? (fija.x - 0.5) * F : 0, my = fija ? (fija.y - 0.5) * F : 0;
    const mr = fija ? ((fija.r + 0.04) * F) ** 2 : 0;
    for (let y = y0; y < y1; y++) {
      const dy = Y0 + y + 0.5 - m.y;
      for (let x = x0; x < x1; x++) {
        const dx = X0 + x + 0.5 - m.x;
        const qx = inv.a * dx + inv.b * dy, qy = inv.c * dx + inv.d * dy;
        const k = inverso(m.f, qx / H, qy / H);
        const px = qx * k, py = qy * k;
        const borde = tope - Math.max(px < 0 ? -px : px, py < 0 ? -py : py);
        if (borde <= 0) continue;
        let w = PESO.t[Math.min(PESO.n, (((px * px + py * py) / (H * H)) * 0.5 * PESO.n) | 0)];
        if (borde < 14) w *= (borde / 14) ** 2;
        w *= zona[((((py + H) * 3) / F) | 0) * 3 + (((px + H) * 3) / F | 0)] ?? 1;
        if (fija && (px - mx) ** 2 + (py - my) ** 2 < mr) w *= 1e-4;
        const u = px + H - 0.5, v = py + H - 0.5, i = u | 0, j = v | 0, p = u - i, s = v - j;
        const a = (j * F + i) * 4, b = a + F * 4;
        const c00 = (1 - p) * (1 - s), c10 = p * (1 - s), c01 = (1 - p) * s, c11 = p * s;
        const l = ((j >> 2) * L4) + (i >> 2), o = (y * T + x) * 4;
        const r = pix[a] * c00 + pix[a + 4] * c10 + pix[b] * c01 + pix[b + 4] * c11;
        const g = pix[a + 1] * c00 + pix[a + 5] * c10 + pix[b + 1] * c01 + pix[b + 5] * c11;
        const z = pix[a + 2] * c00 + pix[a + 6] * c10 + pix[b + 2] * c01 + pix[b + 6] * c11;
        let cr = gana[0] * f0[l] * r, cg = gana[1] * f1[l] * g, cb = gana[2] * f2[l] * z;
        const alto = Math.max(r, g, z);
        // vidrio quemado: el valor real era mayor
        if (alto > 243 && q.vacio?.[(j / 40 | 0) * 16 + (i / 40 | 0)]) {
          const t = Math.min(1, (alto - 243) / 10);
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

  return { F, G, C, geometria, luz, preparar, sumar, terminar, resolver };
})();
