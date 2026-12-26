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

/** Cambia la luz de una imagen: toda, o más abajo que arriba. */
function alumbrar(lec, { todo = 1, abajo = 0 }) {
  const { rgb, g128, g64 } = lec;
  for (let k = 0; k < N * N; k++) {
    const f = todo * (1 - abajo * (Math.floor(k / N) + 0.5) / N);
    g128[k] *= f;
    for (let c = 0; c < 3; c++) rgb[k * 3 + c] *= f;
  }
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const i = y * 256 + x * 2;
      g64[y * 64 + x] = (g128[i] + g128[i + 1] + g128[i + N] + g128[i + N + 1]) / 4;
    }
  }
  return lec;
}

/** Baja por la lámina, con la luz que toque en cada momento. */
function bajar({ semilla, luz, hasta = 2200 }) {
  const tejido = crearTejido(semilla), r = azar(semilla + 1), DT = 1 / 12;
  const ajustes = { calmado: true, sinTemblor: true, seriados: null };
  const op = { M: 10, upp: 2, guiado: false, capacidades: { enfoque: 'sistema' }, ajustes };
  const motor = new Opitascopio.motor.Motor(op), enfocado = { listo: true, copiar: [], orden: null, fase: 'ok' };
  motor.foco.evaluar = () => enfocado;
  motor.f = enfocado;
  motor.lente.mirar = () => false;
  let t = 0, y = -2200, perdidos = 0;
  for (let k = 0; y < hasta; k++, t += DT) {
    if (k % 20 < 11) y += 30;
    motor.procesar(alumbrar(mirar(tejido, { x: 0, y }, [0, 0, 0], r), luz(t)), t);
    perdidos += motor.estado !== 'siguiendo';
  }
  return { motor, tejido, r, t, y, perdidos };
}

for (const semilla of [7, 101]) {
  test(`un lado más oscuro no se toma por un cambio de lámpara, semilla ${semilla}`, () => {
    const { motor, perdidos } = bajar({ semilla, luz: () => ({ abajo: 0.25 }) });
    assert.ok(motor.det.gan > 0.85 && motor.det.gan < 1.18, `la cuenta de la luz llegó a ${motor.det.gan.toFixed(2)}`);
    assert.equal(perdidos, 0);
  });
}

test('un cambio de lámpara de verdad sí se nota', () => {
  const { motor, perdidos } = bajar({ semilla: 7, luz: t => ({ todo: t < 5 ? 1 : 0.55, abajo: 0.25 }) });
  assert.ok(motor.det.gan > 0.48 && motor.det.gan < 0.64, `la cuenta de la luz quedó en ${motor.det.gan.toFixed(2)}`);
  assert.equal(perdidos, 0);
});

test('si la lámpara sube, o baja y vuelve, el vidrio se sigue calculando bien', () => {
  const sube = t => ({ todo: t < 5 ? 0.6 : Math.min(1, 0.6 + (t - 5) / 10) });
  const baja = t => ({ todo: t > 5 && t < 12 ? 0.55 : 1 });
  for (const [nombre, luz] of Object.entries({ sube, baja })) {
    const { motor } = bajar({ semilla: 7, luz }), medio = (8 * 16 + 8) * 3 + 1;
    const vidrio = motor.det.liso[medio] * motor.det.gan / 176; // 176: el verde del vidrio en el tejido inventado
    assert.ok(vidrio > 0.86 && vidrio < 1.14, `${nombre}: calcula el vidrio a ${vidrio.toFixed(2)} del verdadero`);
  }
});

test('con la cuenta de la luz mal, encuentra el lugar y no lo vuelve a soltar', () => {
  for (const mala of [0.3, 6, 20]) {
    const { motor, tejido, r, t, y } = bajar({ semilla: 7, luz: () => ({}), hasta: -400 });
    motor.det.gan = mala;
    motor.perderse('perdido');
    const cuenta = { reencontrado: 0, perdido: 0 };
    for (let k = 1; k < 96; k++) {
      const s = motor.procesar(mirar(tejido, { x: 0, y: y - 60 }, [0, 0, 0], r), t + k / 12);
      for (const e of s.eventos) if (e in cuenta) cuenta[e]++;
    }
    assert.deepEqual(cuenta, { reencontrado: 1, perdido: 0 }, `con la luz en ${mala}`);
    assert.equal(motor.estado, 'siguiendo');
  }
});

test('un corte de la cámara no hace perder el lugar, y una lámpara apagada sí se avisa', () => {
  const { motor, tejido, r, t, y } = bajar({ semilla: 7, luz: () => ({}), hasta: -900 });
  const negra = () => alumbrar(mirar(tejido, { x: 0, y }, [0, 0, 0], r), { todo: 0 });
  let ahora = t;
  for (const fin = t + 2.6; ahora < fin; ahora += 1 / 12) motor.procesar(negra(), ahora);
  const antes = { ...motor.pos };
  for (const fin = ahora + 1; ahora < fin; ahora += 1 / 12) {
    motor.procesar(mirar(tejido, { x: 0, y }, [0, 0, 0], r), ahora);
    assert.equal(motor.estado, 'siguiendo');
  }
  assert.ok(Math.hypot(motor.pos.x - antes.x, motor.pos.y - antes.y) < 8);
  let s;
  for (const fin = ahora + 7; ahora < fin; ahora += 1 / 12) s = motor.procesar(negra(), ahora);
  assert.ok(s.bloqueo, 'siguió callado con todo negro');
});

test('una foto guardada con la cuenta de la luz mal no convierte el vidrio en tejido', () => {
  const { motor, tejido, r } = bajar({ semilla: 7, luz: () => ({}), hasta: -1500 });
  const vidrio = mirar(new Float32Array(LADO * LADO), { x: 0, y: 0 }, [0, 0, 0], r).rgb;
  const mitad = mirar(tejido, { x: 0, y: 0 }, [0, 0, 0], r).rgb;
  for (let k = 0; k < N * N * 3; k++) if (k % (N * 3) >= N * 1.5) mitad[k] = vidrio[k];
  const { m, tex } = motor.det.bloques(mitad);
  for (const gan of [0.1, 1, 9]) {
    motor.fotos = [{ ...motor.fotos[0], blq: { m, t: tex }, gan, fija: null }];
    motor.det.gan = 1;
    motor.aprenderFondo(vidrio, 2);
    const { tej } = motor.fotos[0];
    let enVidrio = 0, enTejido = 0;
    for (let k = 0; k < 256; k++) if (k % 16 > 8) enVidrio += tej[k]; else if (k % 16 < 7) enTejido += tej[k];
    assert.ok(enVidrio < 8 && enTejido > 90, `con la luz en ${gan}: ${enVidrio} de vidrio y ${enTejido} de tejido`);
  }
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
