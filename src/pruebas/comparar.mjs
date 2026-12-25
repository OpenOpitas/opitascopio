// Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
// Compara esta versión con cualquier otra: mismas fotos, mismo navegador, una después de la otra.
//   node src/pruebas/comparar.mjs ../otra-version/src --fotos 200
//   node src/pruebas/comparar.mjs --fotos 1000          (solo esta)
// Dice cuánto tarda, cuánta memoria usa y cuánto escribe cada una y, con las huellas, si el resultado es idéntico: las
// posiciones, los bytes de las fotos guardadas y todos los píxeles de la lámina final.
// Opciones: --freno 4 (como un teléfono más lento), --semilla 7, --minutos 10, --json fichero, --derecha (con más de 200
// fotos, además la endereza y la vuelve a dejar como estaba)
import { existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { cpus } from 'node:os';
import { abrir, RAIZ } from './navegador.mjs';

const op = (n, d) => (process.argv.includes('--' + n) ? process.argv[process.argv.indexOf('--' + n) + 1] : d);
const fotos = +op('fotos', 50), freno = +op('freno', 1), semilla = +op('semilla', 7);
const minutos = +op('minutos', 10);
const otra = process.argv[2] && !process.argv[2].startsWith('--') ? resolve(process.argv[2]) : null;
if (otra && !existsSync(join(otra, 'nucleo', 'motor.js'))) throw new Error('Falta la carpeta «src» de la otra versión');

const NUESTRAS = ['pruebas/rendimiento.html', 'pruebas/lamina-grande.js']; // el banco es el mismo para las dos

async function medir(carpeta) {
  const mas = process.argv.includes('--derecha') ? '&derecha' : '';
  const p = await abrir(`pruebas/rendimiento.html?fotos=${fotos}&semilla=${semilla}&perdido&reabrir${mas}`, {
    carpeta, propias: NUESTRAS, freno,
  });
  try {
    if (!await p.hasta('Boolean(globalThis.RESULTADO)', minutos * 60)) {
      return { error: `No terminó en ${minutos} minutos`, hasta: await p.evaluar('document.querySelector("#salida").textContent') };
    }
    return await p.evaluar('RESULTADO');
  } finally {
    p.cerrar();
  }
}

const HUELLAS = {
  huellaPosiciones: 'Posición de cada foto', huellaFotos: 'Fotos guardadas, byte a byte',
  huellaUnion: 'Lámina final, píxel a píxel', huellaAlReabrir: 'Posiciones al cerrar y reabrir',
};
const MEDIDAS = {
  cuadroUltimos: ['Cada imagen de la cámara', 'ms'], cuadroPeor: ['La imagen que más tardó', 'ms'],
  capturaUltimas: ['Colocar una foto', 'ms'], guardarUltimas: ['Guardar una foto', 'ms'],
  escritoUltimaKB: ['Escrito por la última foto', 'KB'], escritoTotalMB: ['Escrito al escanear', 'MB'],
  repintarTotal: ['Repintar el lienzo', 'ms'], memoriaMB: ['Memoria al terminar', 'MB'],
  teselasVivas: ['Cuadros del lienzo en memoria', ''], perdido: ['Buscar el lugar perdido', 'ms'],
  unirMs: ['Unir y guardar la lámina', 'ms'], reabrir: ['Volver a abrir la lámina', 'ms'],
  reabrirTodo: ['Volver a verla entera', 'ms'], leerLista: ['Leer la lista de láminas', 'ms'],
  enderezarMs: ['Enderezarla y guardar', 'ms'],
};

const antes = otra && await medir(otra), ahora = await medir(RAIZ);
const frenado = freno > 1 ? `, frenado ${freno} veces` : '';
const nombre = `${cpus()[0]?.model.trim()}, ${cpus().length} hilos${frenado}`;
console.log(`\n${fotos} fotos en ${nombre}\n`);
for (const [n, r] of [['la otra versión', antes], ['esta', ahora]]) if (r?.error) console.log(`${n}: ${r.error}`);
if (antes) {
  for (const [k, t] of Object.entries(HUELLAS)) {
    const igual = antes[k] && antes[k] === ahora[k];
    console.log(`${igual ? 'IDÉNTICO' : 'DISTINTO'}  ${t}  ${antes[k] ?? '?'} ${ahora[k] ?? '?'}`);
  }
  console.log('');
}
const fila = (a, b, c, d) => console.log(`${a.padEnd(34)}${b.padStart(12)}${c.padStart(12)}${d.padStart(10)}`);
fila('', antes ? 'otra' : '', 'esta', antes ? 'mejora' : '');
for (const [k, [t, u]] of Object.entries(MEDIDAS)) {
  if (k === 'enderezarMs' && !ahora[k]) continue;
  const a = antes?.[k], b = ahora[k], veces = a && b ? `${(a / b).toFixed(1)}×` : '';
  fila(`${t}${u ? `, ${u}` : ''}`, a == null ? '' : String(a), b == null ? '?' : String(b), veces);
}
const contra = v => `${v.habitual} habitual, ${v.peor} la peor; respecto de sus vecinas, ${v.vecinaPeor} la peor`;
console.log('\nContra el lugar verdadero de cada foto, en píxeles de los 640 que mide:');
for (const [t, r] of [['otra', antes], ['esta', ahora]]) {
  if (r?.alEscanear) console.log(`  ${t}, al escanear: ${contra(r.alEscanear)}`);
  if (r?.alUnir) console.log(`  ${t}, ya unida:    ${contra(r.alUnir)}`);
  if (!r?.alEnderezar) continue;
  console.log(`  ${t}, enderezada:  ${contra(r.alEnderezar)}. ${r.encaja ? 'Encaja' : 'No encaja: se dejó como estaba'}`);
  console.log(`  ${t}, al volver a como estaba: ${r.huellaAlVolver === r.huellaUnion ? 'IDÉNTICA' : 'DISTINTA'} a la primera`);
}
if (op('json')) writeFileSync(op('json'), JSON.stringify({ fotos, equipo: nombre, antes, ahora }, null, 1));
const distinta = antes && Object.keys(HUELLAS).some(k => antes[k] && antes[k] !== ahora[k]);
const noVolvio = ahora.huellaAlVolver && ahora.huellaAlVolver !== ahora.huellaUnion;
const mal = ahora.error || distinta || noVolvio;
process.exit(mal ? 1 : 0);
