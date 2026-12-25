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

  /** Lo que ve la cámara en un lugar. poner(k, r, g, b) recibe cada píxel. */
  function mirar(lugar, n, brillo, ruido, poner) {
    const m = mapa(n), ox = lugar.x / GRANO + 200, oy = lugar.y / GRANO + 200;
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

  return { lectura, foto, recorrido, brillo: () => 0.94 + azar() * 0.12 };
};

/** Cuánto debe medir la lámina para que quepan n fotos. */
globalThis.medidasPara = (n, paso = 420) => {
  const columnas = Math.ceil(Math.sqrt(n * 1.7));
  return { ancho: columnas * paso + 1000, alto: Math.ceil(n / columnas) * paso + 1000 };
};
