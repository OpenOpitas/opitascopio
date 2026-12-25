// Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
// ¿Dos versiones del motor deciden exactamente lo mismo? Les da las mismas imágenes y compara cada número, bit a bit.
//   node src/pruebas/gemelos.mjs otra-version/src
//   node src/pruebas/gemelos.mjs otra-version/src --cinta mediciones/mi-cinta --empieza 40
// Sirve para optimizar sin miedo: si algo cambia, dice en qué momento. También compara cuánto tarda cada una.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const AQUI = dirname(fileURLToPath(import.meta.url)), YO = fileURLToPath(import.meta.url);
const PARTES = ['optica', 'nitidez', 'registro', 'lente', 'plan', 'detectores', 'foco', 'motor', 'union'];
const op = (n, d) => (process.argv.includes('--' + n) ? process.argv[process.argv.indexOf('--' + n) + 1] : d);

/* ---------- huella: un número que cambia si cambia un solo bit ---------- */

const f64 = new Float64Array(1), u32 = new Uint32Array(f64.buffer);
class Huella {
  constructor() { this.h = 2166136261; }
  n(v) {
    f64[0] = v;
    this.h = Math.imul(this.h ^ u32[0], 16777619);
    this.h = Math.imul(this.h ^ u32[1], 16777619);
  }
  /** Cualquier dato: números, textos, listas y fichas. */
  dato(v) {
    if (typeof v === 'number') return this.n(v);
    if (v == null) return this.n(v === null ? -1.5 : -2.5);
    if (typeof v === 'boolean') return this.n(v ? 1 : 0);
    if (typeof v === 'string') {
      for (let i = 0; i < v.length; i++) this.n(v.charCodeAt(i));
      return this.n(v.length);
    }
    if (ArrayBuffer.isView(v) || Array.isArray(v)) {
      this.n(v.length);
      for (let i = 0; i < v.length; i++) this.dato(v[i]);
      return undefined;
    }
    for (const k of Object.keys(v).sort()) {
      this.dato(k);
      this.dato(v[k]);
    }
    return undefined;
  }
  get valor() { return this.h >>> 0; }
}

/** Todo lo que decide el motor en un cuadro. */
function retrato(H, motor, s) {
  const { plan } = motor;
  H.dato([motor.estado, motor.pos.x, motor.pos.y, motor.vel.x, motor.vel.y, motor.ang, motor.esc, motor.isla]);
  H.dato([motor.cq, motor.fallos, motor.ajuste, motor.textura, motor.hay, motor.parecidoMax, motor.parecidoFino]);
  H.dato([motor.det.gan, motor.det.bandas, motor.det.negro, motor.forma, motor.sinAvance, motor.tQuieto]);
  H.dato([motor.pregunta && [motor.pregunta.x, motor.pregunta.y, motor.pregunta.isla], motor.camino, motor.acerca]);
  H.dato([plan.objetivo, plan.estado, plan.tejido, plan.abiertos.length, plan.dejados, plan.bordes.length]);
  if (!s) return;
  const { medida: m, senales: q } = s;
  H.dato([s.lugar, s.ir, s.bloqueo, s.aleja, s.eventos, s.vista, s.tomar?.id ?? null]);
  H.dato([m?.n, m?.ruido, m?.detalle, m?.zonas?.map(z => [z.v, z.crudo, z.conf, z.motivo])]);
  H.dato([q?.brillo, q?.saturado, q?.telefono, q?.parpadeo, q?.fija]);
}

const retratoFoto = (H, f) => H.dato([
  f.id, f.isla, f.gx, f.gy, f.ang, f.esc, f.conf, f.mala, f.nz, f.nd, f.tej, f.g128, f.gc, f.forma, f.movidas, f.quita,
  f.fundida, f.uniones.map(u => [u.con, u.dx, u.dy, u.w, u.v]),
]);

/* ---------- lo que se prueba ---------- */

const azar = semilla => {
  let s = semilla;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
};

/** Nueve recortes de 64 x 64, como los que da la cámara, para medir la nitidez de verdad. */
function recortes(foto, desv) {
  return Array.from({ length: 9 }, (_, z) => {
    const o = new Float32Array(4096), x0 = Math.round((z % 3 + 0.5) * 640 / 3 - 32 + (desv?.[z][0] || 0));
    const y0 = Math.round(((z / 3 | 0) + 0.5) * 640 / 3 - 32 + (desv?.[z][1] || 0));
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const k = ((y0 + y) * 640 + x0 + x) * 4;
        o[y * 64 + x] = 0.3 * foto[k] + 0.59 * foto[k + 1] + 0.11 * foto[k + 2];
      }
    }
    return o;
  });
}

/** La versión nueva recibe siempre los mismos arreglos, como en la app: si el motor guardara uno por error,
    se nota. */
const fijos = {};
function enLosMismos(lec) {
  if (resolve(op('version')) !== resolve(AQUI, '..')) return lec;
  const copiar = (n, v) => {
    fijos[n] ??= new Float32Array(v.length);
    fijos[n].set(v);
    return fijos[n];
  };
  const parches = lec.parches?.map((p, i) => copiar('parche' + i, p)) ?? null;
  return { ...lec, rgb: copiar('rgb', lec.rgb), g128: copiar('g128', lec.g128), parches };
}

/** Escanea con una mano que obedece la guía y, cada tanto, hace algo inesperado. */
function mano(O, { semilla, cuadros, calmado, dedo = false, vidrio = true, locuras = true, seriados = null, medir = false }) {
  const lamina = globalThis.crearLaminaGrande({ semilla, ancho: 4600, alto: 3600, vidrio });
  const r = azar(semilla + 5), DT = 1 / 15, H = new Huella(), marcas = [], lugar = { x: 1300, y: 1200 };
  const motor = new O.motor.Motor({
    M: 10, upp: 2, capacidades: { enfoque: 'sistema' }, ajustes: { calmado, dedo, seriados },
  });
  if (!medir) {
    const enfocado = { listo: true, copiar: [], orden: null, fase: 'ok' };
    motor.foco.evaluar = () => enfocado;
    motor.f = enfocado;
  }
  let ms = 0, tomadas = 0, brillo = 1, ocupado = 0;
  const acciones = [
    () => { lugar.x += (r() - 0.5) * 2600; lugar.y += (r() - 0.5) * 2200; }, // un tirón a la lámina
    () => motor.deshacer(), () => motor.omitir(), () => motor.tope(), () => motor.empezarFragmento(),
    () => motor.retomar(), () => { brillo = 0.75 + r() * 0.4; }, () => motor.capturar(motor.lec, { forzar: true }),
    () => motor.fotos.length && motor.repetir({ x: motor.fotos[0].gx, y: motor.fotos[0].gy, isla: motor.fotos[0].isla }),
    () => motor.fotos.length > 3 && motor.quitar(motor.fotos[1].id), () => motor.repetir(null),
  ];
  for (let k = 0; k < cuadros; k++) {
    lugar.x = Math.max(400, Math.min(4200, lugar.x));
    lugar.y = Math.max(400, Math.min(3200, lugar.y));
    const lec = lamina.lectura(lugar, brillo);
    if (medir && k % 3 === 0) lec.parches = recortes(lamina.foto(lugar, brillo), motor.desv);
    let a = performance.now();
    const s = motor.procesar(enLosMismos(lec), k * DT);
    ms += performance.now() - a;
    if (s.tomar) {
      tomadas++;
      retratoFoto(H, s.tomar);
    }
    retrato(H, motor, s);
    if (motor.pregunta && r() < 0.1) {
      const si = r() < 0.6;
      si ? motor.responderCorte(true) : motor.responderCorte(false);
    }
    a = performance.now();
    if (locuras && k > 60 && r() < 0.012) acciones[Math.floor(r() * acciones.length)]();
    ms += performance.now() - a;
    marcas.push(H.valor);
    if (motor.estado === 'perdido' && motor.fotos.length && ocupado-- <= 0) { // vuelve hacia algo conocido
      const f = motor.fotos[Math.floor(r() * motor.fotos.length)];
      lugar.x += (r() - 0.5) * 300 + Math.sign(f.gx - lugar.x) * 20;
      lugar.y += (r() - 0.5) * 300;
      ocupado = 12;
    }
    if (!s.ir || s.lugar || motor.estado !== 'siguiendo') {
      lugar.x += (r() - 0.5) * 3;
      lugar.y += (r() - 0.5) * 3;
      continue;
    }
    const dx = s.ir.x - motor.pos.x, dy = s.ir.y - motor.pos.y, d = Math.hypot(dx, dy);
    if (d < 15) continue;
    const avance = Math.min(d, Math.min(330, d * 2 + 40) * DT);
    lugar.x += (dx / d) * avance;
    lugar.y += (dy / d) * avance;
  }
  for (const f of motor.fotos) retratoFoto(H, f);
  // guardar, volver a abrir y seguir
  const otra = O.motor.Motor.abrir(structuredClone(motor.serializar()), { capacidades: motor.cap, ajustes: motor.aj });
  retrato(H, otra, otra.procesar(lamina.lectura(lugar), cuadros * DT));
  marcas.push(H.valor);
  return { marcas, ms, nota: `${tomadas} fotos, ${Object.keys(motor.islas).length} fragmentos` };
}

/** La unión definitiva, sin comprimir las fotos: solo cálculos. */
async function unir(O, { semilla, n }) {
  const U = O.union, lamina = globalThis.crearLaminaGrande({ semilla, ...globalThis.medidasPara(n) });
  const r = azar(semilla), fotos = [], pix = [], H = new Huella(), marcas = [];
  for (const [k, p] of lamina.recorrido(n).entries()) {
    const f = {
      id: k + 1, isla: 1, gx: p.x + (r() - 0.5) * 9, gy: p.y + (r() - 0.5) * 9, ang: (r() - 0.5) * 0.01,
      esc: (r() - 0.5) * 0.01, forma: [-0.02, 0.05, -0.003], nz: Array.from({ length: 9 }, () => (r() < 0.1 ? 0.2 : 0.8)),
      tej: Uint8Array.from({ length: 256 }, () => (r() < 0.7 ? 1 : 0)), fija: k === 2 ? { x: 0.4, y: 0.6, r: 0.05 } : null,
    };
    fotos.push(f);
    pix.push(lamina.foto(p, 0.9 + r() * 0.35));
  }
  const grises = [], chicas = [];
  for (const p of pix) {
    const gris = new Float32Array(U.G * U.G), chica = new Float32Array(U.C * U.C * 3);
    for (let y = 0; y < 640; y++) {
      for (let x = 0; x < 640; x++) {
        const k = (y * 640 + x) * 4, q = ((y >> 4) * U.C + (x >> 4)) * 3;
        gris[(y >> 1) * U.G + (x >> 1)] += (0.3 * p[k] + 0.59 * p[k + 1] + 0.11 * p[k + 2]) / 4;
        for (let c = 0; c < 3; c++) chica[q + c] += p[k + c] / 256;
      }
    }
    grises.push(gris);
    chicas.push(chica);
  }
  const a = performance.now(), geo = await U.geometria(fotos, grises);
  H.dato([geo.ms, geo.forma, geo.antes, geo.despues]);
  marcas.push(H.valor);
  const canales = U.luz(geo.ms, geo.pares, chicas, fotos);
  H.dato(canales.map(c => [c.brillo, c.sombra, c.vidrio, c.datos]));
  marcas.push(H.valor);
  const partes = U.preparar(fotos, geo, canales), T = 512;
  const caja = i => partes.map(p => p.caja[i]);
  const ac = new Float32Array(T * T * 4), salida = new Uint8ClampedArray(T * T * 4);
  for (let y = Math.floor(Math.min(...caja(1)) / T); y * T < Math.max(...caja(3)); y++) {
    for (let x = Math.floor(Math.min(...caja(0)) / T); x * T < Math.max(...caja(2)); x++) {
      ac.fill(0);
      salida.fill(0);
      partes.forEach((q, k) => U.sumar(ac, T, x * T, y * T, q, pix[k]));
      U.terminar(ac, salida);
      let h = H.h;
      for (let k = 0; k < salida.length; k++) h = Math.imul(h ^ salida[k], 16777619);
      H.h = h;
      marcas.push(H.valor);
    }
  }
  return { marcas, ms: performance.now() - a, nota: `${n} fotos, ${geo.despues.puntos} puntos` };
}

/** Lo que vio una cámara real (ver herramientas/cinta.py). */
function cinta(O, { carpeta, empieza }) {
  const { t: tiempos } = JSON.parse(readFileSync(join(carpeta, 'cinta.json'), 'utf8'));
  const datos = readFileSync(join(carpeta, 'cinta.bin')), N = 128, PESO = N * N * 3, H = new Huella();
  const marcas = [];
  const motor = new O.motor.Motor({
    M: 40, upp: 0.5, capacidades: { enfoque: 'sistema' }, ajustes: { calmado: true, seriados: null },
  });
  const enfocado = { listo: true, copiar: [], orden: null, fase: 'ok' };
  motor.foco.evaluar = () => enfocado;
  motor.f = enfocado;
  let ms = 0;
  for (const [i, t] of tiempos.entries()) {
    const d = datos.subarray(i * PESO, (i + 1) * PESO), g128 = new Float32Array(N * N);
    const g64 = new Float32Array(4096);
    for (let k = 0; k < N * N; k++) g128[k] = 0.3 * d[k * 3] + 0.59 * d[k * 3 + 1] + 0.11 * d[k * 3 + 2];
    for (let k = 0; k < 4096; k++) {
      const q = (k >> 6) * 256 + (k & 63) * 2;
      g64[k] = (g128[q] + g128[q + 1] + g128[q + N] + g128[q + N + 1]) / 4;
    }
    const lec = enLosMismos({ g128, g64, rgb: Float32Array.from(d), parches: null }), a = performance.now();
    if (t < empieza) {
      motor.det.tejido(lec.rgb, 2);
      if (motor.lente.mirar(motor.det.aplanar(lec.g128, N), t)) motor.cambiarForma();
    } else retrato(H, motor, motor.procesar(lec, t));
    ms += performance.now() - a;
    marcas.push(H.valor);
  }
  for (const f of motor.fotos) retratoFoto(H, f);
  marcas.push(H.valor);
  return { marcas, ms, nota: `${motor.fotos.length} fotos` };
}

const CASOS = {
  'teléfono, semilla 7': O => mano(O, { semilla: 7, cuadros: 900, calmado: true }),
  'teléfono, semilla 101': O => mano(O, { semilla: 101, cuadros: 900, calmado: true }),
  'teléfono, semilla 411': O => mano(O, { semilla: 411, cuadros: 900, calmado: true, seriados: false }),
  'teléfono, sin sobresaltos': O => mano(O, { semilla: 23, cuadros: 1100, calmado: true, vidrio: false, locuras: false }),
  'con nitidez medida': O => mano(O, { semilla: 57, cuadros: 420, calmado: true, medir: true }),
  'simulador, semilla 7': O => mano(O, { semilla: 7, cuadros: 800, calmado: false }),
  'simulador, semilla 101': O => mano(O, { semilla: 101, cuadros: 800, calmado: false, seriados: true }),
  'lámina movida con el dedo': O => mano(O, { semilla: 411, cuadros: 600, calmado: false, dedo: true }),
  'unión de 14 fotos': O => unir(O, { semilla: 7, n: 14 }),
  'unión de 24 fotos': O => unir(O, { semilla: 101, n: 24 }),
};
if (op('cinta')) CASOS['cinta real'] = O => cinta(O, { carpeta: op('cinta'), empieza: +op('empieza', 0) });

if (op('una')) { // un solo caso con una sola versión, en su propio proceso
  for (const n of PARTES) {
    const f = join(op('version'), 'nucleo', n + '.js');
    vm.runInThisContext(readFileSync(f, 'utf8'), { filename: f });
  }
  vm.runInThisContext(readFileSync(join(AQUI, 'lamina-grande.js'), 'utf8'), { filename: 'lamina-grande.js' });
  const r = await CASOS[op('una')](globalThis.Opitascopio);
  process.stdout.write(JSON.stringify(r));
} else {
  const vieja = resolve(process.argv[2] ?? ''), nueva = resolve(AQUI, '..');
  if (!existsSync(join(vieja, 'nucleo', 'motor.js'))) throw new Error('Falta la carpeta «src» de la otra versión');
  const correr = (caso, version) => new Promise((ok, mal) => {
    const h = spawn(process.execPath, [YO, ...process.argv.slice(2), '--una', caso, '--version', version]);
    let sale = '', error = '';
    h.stdout.on('data', d => { sale += d; });
    h.stderr.on('data', d => { error += d; });
    h.on('close', c => (c ? mal(new Error(`${caso}: ${error.slice(0, 900)}`)) : ok(JSON.parse(sale))));
  });
  const solo = op('solo'), cola = Object.keys(CASOS).filter(c => !solo || c.includes(solo));
  let mal = 0, antes = 0, ahora = 0;
  const obrero = async () => {
    for (let c = cola.shift(); c; c = cola.shift()) {
      try {
        const [a, b] = await Promise.all([correr(c, vieja), correr(c, nueva)]);
        const k = a.marcas.findIndex((v, i) => v !== b.marcas[i]);
        const igual = k < 0 && a.marcas.length === b.marcas.length;
        if (!igual) mal++;
        antes += a.ms;
        ahora += b.ms;
        const veces = (a.ms / b.ms).toFixed(1);
        const donde = igual ? 'IDÉNTICO' : `CAMBIA en ${k} de ${a.marcas.length}`;
        console.log(`${donde.padEnd(24)} ${c.padEnd(28)} ${Math.round(a.ms)} → ${Math.round(b.ms)} ms (${veces}×), ${b.nota}`);
      } catch (e) {
        mal++;
        console.log(`FALLA ${e.message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(5, cpus().length >> 2)) }, obrero));
  console.log(`\n${mal ? `${mal} casos cambian` : 'Todo idéntico, bit a bit'}. Total ${(antes / ahora).toFixed(2)}× más rápido`);
  process.exitCode = mal ? 1 : 0;
}
