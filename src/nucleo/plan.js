/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Plan del lienzo: qué está cubierto, por dónde sigue el tejido y cuál es el siguiente hueco.
   Funciones puras. Las coordenadas son píxeles del lienzo; una foto mide F x F. */
Opitascopio.plan = (() => {
  const F = 640, PASO = 460, CEL = 40, LADO = 16, clave = (x, y) => (x + 20000) * 50000 + y + 20000;
  const deClave = k => [Math.floor(k / 50000) - 20000, k % 50000 - 20000];
  const celda = (v) => Math.floor(v / CEL);

  /** Mapa de celdas cubiertas. Valor: 1 vidrio, 2 tejido. Un borde de 10 px se descarta por seguridad. */
  function cubrir(fotos) {
    const m = new Map();
    for (const f of fotos) for (let j = 0; j < LADO; j++) for (let i = 0; i < LADO; i++) { const k = clave(Math.round((f.gx - F / 2) / CEL) + i, Math.round((f.gy - F / 2) / CEL) + j), t = f.tej[j * LADO + i] ? 2 : 1; if ((m.get(k) || 0) < t) m.set(k, t); }
    return m;
  }
  /** Qué ve la cámara en una posición: cuánto ya está cubierto y cuánto tejido nuevo hay. */
  function vista(mapa, x, y, tej) {
    let c = 0, t = 0, nu = 0; const cx = Math.round((x - F / 2) / CEL), cy = Math.round((y - F / 2) / CEL);
    for (let j = 0; j < LADO; j++) for (let i = 0; i < LADO; i++) { const q = mapa.get(clave(cx + i, cy + j)), h = tej?.[j * LADO + i] ? 1 : 0; if (q) c++; if (h) { t++; if (!q) nu++; } }
    return { cub: c / 256, tej: t / 256, nuevo: nu / 256 };
  }
  const apoyo = (mapa, x, y) => { let n = 0; const cx = Math.round((x - F / 2) / CEL), cy = Math.round((y - F / 2) / CEL); for (let j = 0; j < LADO; j++) for (let i = 0; i < LADO; i++) if (mapa.get(clave(cx + i, cy + j)) === 2) n++; return n; };
  /** fotos: [{gx, gy, isla, tej}], islas: {id: {ox, oy}} con un origen fijo que no cambia al deshacer. */
  function planear(fotos, islas, { x = 0, y = 0, isla = null, omitidos = [], limites = null, vacias = null, forzado = null, previo = null, castigo = null } = {}) {
    const mapa = cubrir(fotos), dueno = new Map(), bordes = [], red = new Map();
    for (const f of fotos) for (let j = 0; j < LADO; j++) for (let i = 0; i < LADO; i++) dueno.set(clave(Math.round((f.gx - F / 2) / CEL) + i, Math.round((f.gy - F / 2) / CEL) + j), f.isla);
    for (const [k, v] of mapa) {
      if (v < 2) continue; const [cx, cy] = deClave(k);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const kv = clave(cx + a, cy + b); if (mapa.has(kv) || vacias?.has(kv)) continue; bordes.push([cx, cy, a, b]);
        const id = dueno.get(k), o = islas[id] || { ox: 0, oy: 0 }, gi = Math.round(((cx + a + .5) * CEL - o.ox) / PASO), gj = Math.round(((cy + b + .5) * CEL - o.oy) / PASO), q = id + ':' + gi + ',' + gj, r = red.get(q);
        if (r) { r.n++; r.fx += cx + a; r.fy += cy + b; r.ix -= a; r.iy -= b; } else red.set(q, { x: o.ox + gi * PASO, y: o.oy + gj * PASO, n: 1, isla: id, fx: cx + a, fy: cy + b, ix: -a, iy: -b });
      }
    }
    // cada hueco debe conservar tejido conocido en su encuadre: sobre vidrio vacío no hay con qué orientarse
    for (const q of red.values()) { q.apoyo = apoyo(mapa, q.x, q.y); if (q.apoyo >= 30) continue; const h = Math.hypot(q.ix, q.iy) || 1, fx = (q.fx / q.n + .5) * CEL, fy = (q.fy / q.n + .5) * CEL; for (const s of [-170, -100, -30, 50, 130, 210]) { q.x = fx + q.ix / h * s; q.y = fy + q.iy / h * s; q.apoyo = apoyo(mapa, q.x, q.y); if (q.apoyo >= 30) break; } }
    const todos = [...red.values()].filter(q => q.n > 1), om = q => omitidos.some(p => Math.hypot(p.x - q.x, p.y - q.y) < PASO * .55), L = limites?.[isla] || {}, fuera = q => q.x < (L.x0 ?? -1e9) || q.x > (L.x1 ?? 1e9) || q.y < (L.y0 ?? -1e9) || q.y > (L.y1 ?? 1e9), abiertos = todos.filter(q => !om(q) && !fuera(q));
    // cruzar vidrio vacío hace perder el lugar: se prefiere un hueco al que se llega sin dejar de ver tejido
    const cruce = q => { let m = 99; for (const k of [.33, .66]) m = Math.min(m, apoyo(mapa, x + (q.x - x) * k, y + (q.y - y) * k)); return m < 8 ? 700 : m < 16 ? 150 : 0; };
    const cerca = abiertos.filter(q => isla == null || q.isla === isla), costo = q => Math.abs(q.x - x) + 1.35 * Math.abs(q.y - y) - Math.min(q.n, 10) * 12 - Math.min(q.apoyo, 40) * 3 + cruce(q) + (castigo?.(q) || 0) - (previo && Math.hypot(previo.x - q.x, previo.y - q.y) < 30 ? 60 : 0);
    const objetivo = forzado || cerca.reduce((m, q) => !m || costo(q) < costo(m) ? q : m, null);
    let tejido = 0; for (const v of mapa.values()) if (v === 2) tejido++;
    return { mapa, bordes, abiertos, dejados: todos.length - abiertos.length, objetivo, tejido, estado: !fotos.length ? 'vacio' : !tejido ? 'sin_tejido' : abiertos.length ? 'abierto' : todos.length ? 'con_huecos' : 'completo' };
  }
  /** Camino hasta un hueco sin dejar de ver tejido conocido. Devuelve el siguiente punto al que ir. */
  function ruta(mapa, x, y, ox, oy) {
    const G = 80, libre = (a, b, c, d) => { const n = Math.ceil(Math.hypot(c - a, d - b) / 90); for (let k = 1; k < n; k++) if (apoyo(mapa, a + (c - a) * k / n, b + (d - b) * k / n) < 12) return false; return true; };
    if (libre(x, y, ox, oy)) return { x: ox, y: oy, directo: true };
    const m = 640, x0 = Math.min(x, ox) - m, y0 = Math.min(y, oy) - m, A = Math.ceil((Math.max(x, ox) + m - x0) / G), B = Math.ceil((Math.max(y, oy) + m - y0) / G); if (A * B > 6000) return { x: ox, y: oy };
    const N = A * B, dist = new Float32Array(N).fill(1e9), prev = new Int32Array(N).fill(-1), hecho = new Uint8Array(N), co = new Float32Array(N), id = (a, b) => Math.max(0, Math.min(B - 1, Math.round((b - y0) / G))) * A + Math.max(0, Math.min(A - 1, Math.round((a - x0) / G))), s = id(x, y), f = id(ox, oy); dist[s] = 0; const cola = [[0, s]];
    while (cola.length) {
      let mi = 0; for (let i = 1; i < cola.length; i++) if (cola[i][0] < cola[mi][0]) mi = i; const [d, k] = cola.splice(mi, 1)[0]; if (hecho[k]) continue; hecho[k] = 1; if (k === f) break; const kx = k % A, ky = k / A | 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const u = kx + a, v = ky + b; if (!a && !b || u < 0 || v < 0 || u >= A || v >= B) continue; const q = v * A + u; if (hecho[q]) continue; if (!co[q]) co[q] = apoyo(mapa, x0 + u * G, y0 + v * G) >= 16 ? 1 : 12; const e = d + Math.hypot(a, b) * co[q]; if (e < dist[q]) { dist[q] = e; prev[q] = k; cola.push([e, q]); } }
    }
    const c = []; for (let k = f; k >= 0; k = prev[k]) c.push([x0 + k % A * G, y0 + (k / A | 0) * G]); c.reverse(); let i = 1; while (i + 1 < c.length && libre(x, y, ...c[i + 1])) i++; const p = c[Math.min(i, c.length - 1)] || [ox, oy]; return { x: p[0], y: p[1], cruza: dist[f] > 60 };
  }
  const marco = fotos => fotos.reduce((b, f) => [Math.min(b[0], f.gx - F / 2), Math.min(b[1], f.gy - F / 2), Math.max(b[2], f.gx + F / 2), Math.max(b[3], f.gy + F / 2)], [1e9, 1e9, -1e9, -1e9]);
  /** Fotos y tiempo para cubrir una muestra. lado en µm; upp: µm por píxel. */
  const SEG = { 4: 1.5, 10: 1.7, 20: 2, 40: 4, 100: 6 };
  function estimar(M, ancho, alto, upp = 20 / M) { const p = PASO * upp, n = Math.max(1, Math.ceil(ancho / p) * Math.ceil(alto / p)), k = Object.keys(SEG).map(Number).reduce((a, b) => Math.abs(b - M) < Math.abs(a - M) ? b : a); return { fotos: n, seg: n * SEG[k] }; }
  return { F, PASO, CEL, LADO, clave, deClave, celda, cubrir, vista, planear, ruta, marco, estimar };
})();
