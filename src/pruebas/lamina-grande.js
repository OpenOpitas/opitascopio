/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Una lámina inventada tan grande como haga falta, para medir qué pasa con cientos de fotos. Siempre sale
   igual para la misma semilla: así dos versiones de la app reciben exactamente las mismas imágenes. */
globalThis.crearLaminaGrande = (opciones = {}) => {
  // vidrio: deja islas de tejido separadas por vidrio vacío, como en una biopsia con varios cortes
  const { semilla = 7, ancho = 9000, alto = 5000, forma = [-0.022, 0.052, -0.004], vidrio = false } = opciones;
  const GRANO = 4, F = 640, N = 128;
  const W = Math.ceil(ancho / GRANO) + 400, H = Math.ceil(alto / GRANO) + 400;
  let s = semilla;
  const azar = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };

  /* ---------- el tejido: manchas de varios tamaños, sin nada que se repita ---------- */

  const vacio = (x, y) => vidrio && Math.sin(x / 95 + semilla) + Math.sin(y / 80 + semilla * 2) > 0.55;
  const tejido = new Float32Array(W * H);
  for (let m = Math.round(W * H * 0.024); m > 0; m--) {
    const cx = azar() * W, cy = azar() * H, radio = 1.4 + azar() ** 3 * 9, fuerza = 0.25 + azar() * 0.75;
    if (vacio(cx, cy)) continue;
    const x0 = Math.max(0, Math.floor(cx - radio)), x1 = Math.min(W - 1, Math.ceil(cx + radio));
    const y0 = Math.max(0, Math.floor(cy - radio)), y1 = Math.min(H - 1, Math.ceil(cy + radio));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d = ((x - cx) ** 2 + (y - cy) ** 2) / (radio * radio), v = fuerza * (1 - d * d);
        if (d < 1 && v > tejido[y * W + x]) tejido[y * W + x] = v;
      }
    }
  }

  /** De dónde sale cada píxel, con la deformación del lente, y cuánta sombra tiene. */
  const mapas = new Map();
  function mapa(n) {
    if (mapas.has(n)) return mapas.get(n);
    const m = { x: new Float32Array(n * n), y: new Float32Array(n * n), sombra: new Float32Array(n * n) };
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const u = (x + 0.5) / (n / 2) - 1, v = (y + 0.5) / (n / 2) - 1;
        const f = Opitascopio.lente.factor(forma, u, v);
        const k = y * n + x;
        m.x[k] = u * f * F / 2 / GRANO;
        m.y[k] = v * f * F / 2 / GRANO;
        m.sombra[k] = 1 - 0.12 * (u * u + v * v);
      }
    }
    mapas.set(n, m);
    return m;
  }

  function girado(m, { giro = 0, tam = 0 }) {
    if (!giro && !tam) return m;
    const c = Math.cos(giro) * (1 + tam), s = Math.sin(giro) * (1 + tam);
    return {
      x: m.x.map((x, k) => c * x - s * m.y[k]), y: m.y.map((y, k) => s * m.x[k] + c * y), sombra: m.sombra,
    };
  }

  /** Lo que ve la cámara en un lugar. poner(k, r, g, b) recibe cada píxel. lugar.giro y lugar.tam, si se dan: el
      teléfono girado, y más cerca o más lejos, como en la mano. */
  function mirar(lugar, n, brillo, ruido, poner) {
    const m = girado(mapa(n), lugar), ox = lugar.x / GRANO + 200, oy = lugar.y / GRANO + 200;
    let q = (Math.round(lugar.x) * 7919 + Math.round(lugar.y) * 104729 + n) >>> 0;
    for (let k = 0; k < n * n; k++) {
      const X = ox + m.x[k], Y = oy + m.y[k], i = X | 0, j = Y | 0, p = X - i, t = Y - j, a = j * W + i;
      const v = (tejido[a] * (1 - p) + tejido[a + 1] * p) * (1 - t)
        + (tejido[a + W] * (1 - p) + tejido[a + W + 1] * p) * t;
      q = (Math.imul(q, 1664525) + 1013904223) >>> 0;
      const z = (q / 4294967296 - 0.5) * ruido, l = m.sombra[k] * brillo;
      poner(k, (226 - 120 * v) * l + z, (176 - 128 * v) * l + z, (202 - 74 * v) * l + z);
    }
  }

  /** La imagen reducida que recibe el motor en cada cuadro. */
  function lectura(lugar, brillo = 1) {
    const rgb = new Float32Array(N * N * 3), g128 = new Float32Array(N * N), g64 = new Float32Array(4096);
    mirar(lugar, N, brillo, 4, (k, r, g, b) => {
      rgb[k * 3] = r;
      rgb[k * 3 + 1] = g;
      rgb[k * 3 + 2] = b;
      g128[k] = 0.3 * r + 0.59 * g + 0.11 * b;
    });
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const i = y * 256 + x * 2;
        g64[y * 64 + x] = (g128[i] + g128[i + 1] + g128[i + N] + g128[i + N + 1]) / 4;
      }
    }
    return { rgb, g128, g64, parches: null };
  }

  /** La foto completa, en RGBA. */
  function foto(lugar, brillo = 1) {
    const o = new Uint8ClampedArray(F * F * 4);
    mirar(lugar, F, brillo, 5, (k, r, g, b) => {
      o[k * 4] = r;
      o[k * 4 + 1] = g;
      o[k * 4 + 2] = b;
      o[k * 4 + 3] = 255;
    });
    return o;
  }

  /** Lugares en zigzag para tomar n fotos, con un poco de desorden como en una mano real. */
  function recorrido(n, paso = 420) {
    const columnas = Math.ceil(Math.sqrt(n * 1.7)), L = [];
    for (let k = 0; k < n; k++) {
      const j = Math.floor(k / columnas), i = j % 2 ? columnas - 1 - (k % columnas) : k % columnas;
      L.push({ x: 400 + i * paso + (azar() - 0.5) * 60, y: 400 + j * paso + (azar() - 0.5) * 60 });
    }
    return L;
  }

  return { lectura, foto, recorrido, brillo: () => 0.94 + azar() * 0.12, bytes: tejido.byteLength };
};

/** Con el lugar verdadero de cada foto, que aquí se conoce: cuánto se aparta el que encontró la app, en píxeles de
    los 640 de una foto. lugares: [{ x, y, u, v }], donde (u, v) es el verdadero. No cuenta el corrimiento, el giro ni
    el tamaño de toda la lámina. vecinas: lo mismo, pero respecto de las fotos de al lado; es lo que delata a una mal
    puesta, porque en una lámina enorme un error pequeñísimo se acumula de una punta a la otra sin que se note. */
globalThis.contraLaVerdad = lugares => {
  const n = lugares.length, centro = k => lugares.reduce((s, q) => s + q[k], 0) / n;
  const [mx, my, mu, mv] = ['x', 'y', 'u', 'v'].map(centro);
  let a = 0, b = 0, t = 0;
  for (const q of lugares) {
    const x = q.x - mx, y = q.y - my, u = q.u - mu, v = q.v - mv;
    a += u * x + v * y;
    b += u * y - v * x;
    t += u * u + v * v;
  }
  const R = lugares.map(q => {
    const u = q.u - mu, v = q.v - mv;
    return { u, v, x: q.x - mx - (a * u - b * v) / t, y: q.y - my - (b * u + a * v) / t };
  });
  const enMedio = L => L.sort((p, q) => p - q)[L.length >> 1];
  const deVecinas = R.map(q => {
    const L = R.filter(o => o !== q && Math.abs(o.u - q.u) < 700 && Math.abs(o.v - q.v) < 700);
    return L.length ? Math.hypot(q.x - enMedio(L.map(o => o.x)), q.y - enMedio(L.map(o => o.y))) : 0;
  });
  const todas = R.map(q => Math.hypot(q.x, q.y)), corto = v => +v.toFixed(2);
  return {
    habitual: corto(enMedio([...todas])), peor: corto(Math.max(...todas)),
    vecinas: corto(enMedio([...deVecinas])), vecinaPeor: corto(Math.max(...deVecinas)),
  };
};

/** Cuánto debe medir la lámina para que quepan n fotos. */
globalThis.medidasPara = (n, paso = 420) => {
  const columnas = Math.ceil(Math.sqrt(n * 1.7));
  return { ancho: columnas * paso + 1000, alto: Math.ceil(n / columnas) * paso + 1000 };
};

/** Una lámina grande sin imágenes, tal como llega de un escaneo largo: cada foto bien con sus vecinas y el conjunto
    curvado. giro(k), tam(k): cómo estaba el teléfono en la foto k. ruido: el error de cada punto igual, en píxeles.
    Devuelve las fotos, una función que mide puntos iguales y otra que compara unas posiciones con la verdad. */
globalThis.crearLaminaDoblada = opciones => {
  const { azar, n, columnas, curva, puntos = 14, ruido = 1.2, desorden = 0, giro = () => 0, tam = () => 0 } = opciones;
  const suelto = d => (azar() - 0.5) * 2 * d;
  const verdad = Array.from({ length: n }, (_, k) => {
    const fila = Math.floor(k / columnas), x = fila % 2 ? columnas - 1 - (k % columnas) : k % columnas;
    return { x: x * 420 + suelto(desorden), y: fila * 420 + suelto(desorden), g: giro(k), t: 1 + tam(k) };
  });
  // la curva dobla el conjunto sin desarmar lo cercano: cada foto se corre, gira y cambia de tamaño a la vez
  const fotos = verdad.map(({ x, y, g, t }, k) => ({
    id: k + 1, isla: 1, gx: x - curva * x * y + suelto(3), gy: y + (curva * (x * x - y * y)) / 2 + suelto(3),
    ang: g + curva * x + suelto(0.002), esc: t - 1 - curva * y + suelto(0.002), forma: [0, 0, 0],
  }));
  const enFoto = (v, X, Y) => {
    const c = Math.cos(-v.g) / v.t, s = Math.sin(-v.g) / v.t, x = X - v.x, y = Y - v.y;
    return [c * x - s * y + suelto(ruido), s * x + c * y + suelto(ruido)];
  };
  const medir = async pares => Float64Array.from(pares.flatMap(([i, j], k) => Array.from({ length: puntos }, () => {
    const a = verdad[i], b = verdad[j], X = (a.x + b.x) / 2 + suelto(100), Y = (a.y + b.y) / 2 + suelto(100);
    return [k, ...enFoto(a, X, Y), ...enFoto(b, X, Y), 0.9];
  }).flat()));
  const contra = ms => contraLaVerdad(ms.map((m, k) => ({ x: m.x, y: m.y, u: verdad[k].x, v: verdad[k].y })));
  return { fotos, verdad, medir, contra };
};
