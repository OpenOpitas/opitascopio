// Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
// El motor sigue una lámina inventada, con el teléfono torcido sobre el ocular como en un uso real.
// No necesita navegador: el tejido son manchas al azar y cada imagen se calcula aquí.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

for (const n of ['optica', 'nitidez', 'registro', 'lente', 'plan', 'detectores', 'foco', 'motor']) {
  vm.runInThisContext(readFileSync(new URL(`../nucleo/${n}.js`, import.meta.url), 'utf8'), { filename: n + '.js' });
}
const { Opitascopio } = globalThis;

const N = 128; // lado de la imagen que recibe el motor
const FOTO = 640; // y lo que mide esa imagen en píxeles del lienzo
const GRANO = 5; // cada punto del tejido mide 5 píxeles del lienzo
const LADO = 1100;

/** Números al azar que siempre salen iguales para la misma semilla. */
function azar(semilla) {
  let s = semilla;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** Tejido inventado: manchas de varios tamaños, sin nada que se repita. */
function crearTejido(semilla) {
  const r = azar(semilla), t = new Float32Array(LADO * LADO);
  for (let m = 0; m < 26000; m++) {
    const cx = r() * LADO, cy = r() * LADO, radio = 1.4 + r() ** 3 * 9, fuerza = 0.25 + r() * 0.75;
    const x0 = Math.max(0, Math.floor(cx - radio)), x1 = Math.min(LADO - 1, Math.ceil(cx + radio));
    const y0 = Math.max(0, Math.floor(cy - radio)), y1 = Math.min(LADO - 1, Math.ceil(cy + radio));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d = ((x - cx) ** 2 + (y - cy) ** 2) / (radio * radio);
        if (d < 1) t[y * LADO + x] = Math.max(t[y * LADO + x], fuerza * (1 - d * d));
      }
    }
  }
  return t;
}

/** Lo que ve la cámara en un lugar de la lámina, con la deformación del lente y algo de ruido. */
function mirar(tejido, lugar, forma, r) {
  const rgb = new Float32Array(N * N * 3), g128 = new Float32Array(N * N), g64 = new Float32Array(4096);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = (x + 0.5) / (N / 2) - 1, v = (y + 0.5) / (N / 2) - 1, f = Opitascopio.lente.factor(forma, u, v);
      const X = (lugar.x + u * f * FOTO / 2) / GRANO + LADO / 2, Y = (lugar.y + v * f * FOTO / 2) / GRANO + LADO / 2;
      const i = X | 0, j = Y | 0, p = X - i, q = Y - j, k = j * LADO + i, n = y * N + x;
      const mancha = (tejido[k] * (1 - p) + tejido[k + 1] * p) * (1 - q)
        + (tejido[k + LADO] * (1 - p) + tejido[k + LADO + 1] * p) * q;
      const ruido = (r() - 0.5) * 5;
      rgb[n * 3] = 226 - 120 * mancha + ruido;
      rgb[n * 3 + 1] = 176 - 128 * mancha + ruido;
      rgb[n * 3 + 2] = 202 - 74 * mancha + ruido;
      g128[n] = 0.3 * rgb[n * 3] + 0.59 * rgb[n * 3 + 1] + 0.11 * rgb[n * 3 + 2];
    }
  }
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const i = y * 256 + x * 2;
      g64[y * 64 + x] = (g128[i] + g128[i + 1] + g128[i + N] + g128[i + N + 1]) / 4;
    }
  }
  return { rgb, g128, g64, parches: null };
}

/** Prepara y escanea como lo haría una persona: mueve la lámina hacia el hueco y se detiene. */
function escanear({ semilla, forma, segundos = 45, fotos = 9 }) {
  const tejido = crearTejido(semilla), r = azar(semilla + 1), lugar = { x: 0, y: 0 }, DT = 1 / 15;
  const ajustes = { calmado: true, sinTemblor: true, seriados: null };
  const motor = new Opitascopio.motor.Motor({ M: 10, upp: 2, capacidades: { enfoque: 'sistema' }, ajustes });
  const enfocado = { listo: true, copiar: [], orden: null, fase: 'ok' };
  motor.foco.evaluar = () => enfocado; // el enfoque se prueba aparte, en el navegador
  motor.f = enfocado;

  // «Preparar»: primero una perilla y después la otra
  let t = 0;
  for (const [vx, vy] of [[260, 0], [-260, 0], [0, 260], [0, -260]]) {
    for (let k = 0; k < 18; k++) {
      lugar.x += vx * DT;
      lugar.y += vy * DT;
      const lec = mirar(tejido, lugar, forma, r);
      motor.det.tejido(lec.rgb, 2);
      if (motor.lente.mirar(motor.det.aplanar(lec.g128, N), t)) motor.cambiarForma();
      t += DT;
    }
  }

  const tomas = [];
  let perdidos = 0, total = 0;
  for (const fin = t + segundos; t < fin && tomas.length < fotos; t += DT) {
    const s = motor.procesar(mirar(tejido, lugar, forma, r), t);
    total++;
    if (motor.estado !== 'siguiendo') perdidos++;
    if (s.tomar) tomas.push({ foto: s.tomar, x: lugar.x, y: lugar.y });
    if (!s.ir || s.lugar || motor.estado !== 'siguiendo') continue;
    const dx = s.ir.x - motor.pos.x, dy = s.ir.y - motor.pos.y, d = Math.hypot(dx, dy);
    if (d < 15) continue;
    const avance = Math.min(d, Math.min(330, d * 2 + 40) * DT);
    lugar.x += dx / d * avance;
    lugar.y += dy / d * avance;
  }
  const primera = tomas[0];
  const errores = tomas.map(q => Math.hypot(
    q.foto.gx - primera.foto.gx - (q.x - primera.x),
    q.foto.gy - primera.foto.gy - (q.y - primera.y),
  ));
  return { motor, tomas, perdido: perdidos / total, peor: Math.max(...errores), tejido };
}

const TORCIDO = [-0.022, 0.052, -0.004]; // lo medido con un teléfono real

for (const semilla of [7, 101, 411]) {
  test(`sigue la lámina con el teléfono torcido, semilla ${semilla}`, () => {
    const { motor, tomas, perdido, peor } = escanear({ semilla, forma: TORCIDO });
    assert.ok(tomas.length >= 8, `solo tomó ${tomas.length} fotos`);
    assert.ok(perdido < 0.05, `perdió el lugar el ${Math.round(perdido * 100)} % del tiempo`);
    assert.ok(peor < 25, `una foto quedó a ${peor.toFixed(0)} píxeles de su sitio`);
    motor.forma.forEach((v, k) => {
      assert.ok(Math.abs(v - TORCIDO[k]) < 0.015, `forma del lente: ${motor.forma.map(q => q.toFixed(3))}`);
    });
  });
}

test('con el teléfono recto no inventa una inclinación', () => {
  const { motor, tomas, peor } = escanear({ semilla: 7, forma: [0, 0, 0], fotos: 6 });
  assert.ok(tomas.length >= 6, `solo tomó ${tomas.length} fotos`);
  assert.ok(peor < 25, `una foto quedó a ${peor.toFixed(0)} píxeles de su sitio`);
  assert.ok(motor.forma.every(v => Math.abs(v) < 0.012), `forma: ${motor.forma}`);
});

test('reconoce cualquier foto ya tomada, no solo la primera', () => {
  const { motor, tomas, tejido } = escanear({ semilla: 101, forma: TORCIDO, fotos: 6 });
  const ultima = tomas.at(-1), r = azar(5);
  motor.perderse('perdido');
  let t = motor.t;
  for (let k = 0; k < 75 && motor.estado !== 'siguiendo'; k++) {
    t += 1 / 15;
    const lugar = { x: ultima.x + 40 + k * 2, y: ultima.y - 30 };
    motor.procesar(mirar(tejido, lugar, TORCIDO, r), t);
  }
  assert.equal(motor.estado, 'siguiendo');
  assert.equal(motor.pregunta, null);
});

test('deshacer la deformación devuelve el punto original', () => {
  const { factor, inverso } = Opitascopio.lente;
  for (const forma of [TORCIDO, [0.08, -0.06, 0.03], [0, 0, 0]]) {
    for (const [x, y] of [[0.9, 0.9], [-0.8, 0.4], [0, -1], [0.1, 0]]) {
      const f = factor(forma, x, y), s = inverso(forma, x * f, y * f);
      assert.ok(Math.abs(x * f * s - x) < 1e-4 && Math.abs(y * f * s - y) < 1e-4);
    }
  }
});
