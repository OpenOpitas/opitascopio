// Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
// Láminas enormes inventadas, cada una distinta, que llegan curvadas del escaneo. Si la persona dice que sí la
// enderecen, ¿queda mejor?, ¿alguna empeora? De aquí salen las cifras de docs/rendimiento.md.
//   node src/pruebas/dobladas.mjs                  200 láminas, en unos minutos
//   node src/pruebas/dobladas.mjs 50 --semilla 7   otras 50
// No usa imágenes: inventa los puntos iguales, con su error. Con imágenes: comparar.mjs --derecha.
import { fork } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const op = (n, d) => (process.argv.includes(`--${n}`) ? process.argv[process.argv.indexOf(`--${n}`) + 1] : d);
const cuantas = Number(process.argv[2]) || 200, semilla = Number(op('semilla', 1));

const crearAzar = s => () => {
  s = (s * 1664525 + 1013904223) % 4294967296;
  return s / 4294967296;
};

/** Cómo estuvo el teléfono durante el escaneo: su giro y su tamaño en la foto k, de n. */
const TELEFONO = {
  fijo: () => ({}),
  'con un temblor': (azar, n) => {
    const lista = tope => Array.from({ length: n }, () => (azar() - 0.5) * 2 * tope);
    const giros = lista(azar() * 0.012), tamanos = lista(azar() * 0.006);
    return { giro: k => giros[k], tam: k => tamanos[k] };
  },
  'con un golpe': (azar, n) => {
    const cuando = azar() * n, giro = (azar() - 0.5) * 0.12;
    return { giro: k => (k > cuando ? giro : 0) };
  },
  'resbalando de a poco': (azar, n) => {
    const giro = (azar() - 0.5) * 0.2;
    return { giro: k => (giro * k) / n };
  },
  'vuelto a montar': (azar, n) => {
    const cuando = (0.3 + azar() * 0.4) * n, giro = (azar() < 0.5 ? -1 : 1) * (0.01 + azar() * 0.08);
    const tam = (azar() - 0.5) * 0.06;
    return { giro: k => (k > cuando ? giro : 0), tam: k => (k > cuando ? tam : 0) };
  },
};
const CASOS = Object.keys(TELEFONO);
const PIEZAS = [
  'nucleo/optica', 'nucleo/registro', 'nucleo/lente', 'nucleo/union', 'app/curva', 'pruebas/lamina-grande',
];

/* ---------- cada proceso prueba unas cuantas ---------- */

async function probar(k) {
  const { union, curva } = globalThis.Opitascopio, azar = crearAzar(semilla * 100003 + k * 7919);
  const caso = CASOS[k % CASOS.length], n = 210 + Math.floor(azar() * 250);
  const L = globalThis.crearLaminaDoblada({
    azar, n, columnas: 9 + Math.floor(azar() * 22), curva: ((azar() - 0.5) * 0.08) / 8000, desorden: 30,
    ruido: 0.4 + azar() * 1.5, puntos: 6 + Math.floor(azar() * 24), ...TELEFONO[caso](azar, n),
  });
  const geo = await union.geometria(L.fotos, { medir: L.medir, afinar: union.afinar });
  const otra = await union.quitarCurva(geo, union.afinar), { mayor } = curva.comparar(geo.ms, otra.ms);
  // lo mismo que le diría la app a la persona
  const dice = !otra.encaja ? 'no puede' : mayor < curva.POCO ? 'no hace falta' : 'derecha';
  return { caso, n, dice, antes: L.contra(geo.ms).peor, despues: L.contra(otra.ms).peor };
}

async function parte(cual, partes) {
  globalThis.Opitascopio = { app: {} };
  for (const f of PIEZAS) {
    vm.runInThisContext(readFileSync(new URL(`../${f}.js`, import.meta.url), 'utf8'), { filename: `${f}.js` });
  }
  for (let k = cual; k < cuantas; k += partes) process.send(await probar(k));
}

/* ---------- el resumen ---------- */

const num = v => v.toLocaleString('es', { maximumFractionDigits: v < 10 ? 1 : 0 });
const ANCHOS = [22, 7, 8, 13, 8, 21, 8];
const fila = celdas => console.log(celdas.map((c, i) => (
  i === 0 || i === 5 ? String(c).padEnd(ANCHOS[i]) : String(c).padStart(ANCHOS[i]))).join('  '));

function resumir(todas) {
  console.log(`${todas.length} láminas de 210 a 460 fotos.`);
  console.log('«Veces mejor»: cuánto se acerca la peor foto a su lugar.\n');
  fila(['El teléfono', 'Láminas', 'No puede', 'No hace falta', 'Derechas', 'Veces mejor', 'Empeoran']);
  for (const caso of CASOS) {
    const L = todas.filter(q => q.caso === caso), D = L.filter(q => q.dice === 'derecha');
    const veces = D.map(q => q.antes / q.despues).sort((a, b) => a - b), mal = D.filter(q => q.despues > q.antes);
    const cuenta = d => L.filter(q => q.dice === d).length, mitad = veces[veces.length >> 1];
    const rango = D.length ? `${num(veces[0])} a ${num(veces.at(-1))}, mitad ${num(mitad)}` : '';
    fila([caso, L.length, cuenta('no puede'), cuenta('no hace falta'), D.length, rango, mal.length]);
    for (const q of mal) console.log(`    ${q.n} fotos: la peor pasó de ${num(q.antes)} a ${num(q.despues)} píxeles`);
  }
}

if (op('parte')) await parte(Number(op('parte')) - 1, Number(op('partes')));
else {
  const partes = Math.max(1, Math.min(6, cpus().length >> 1, cuantas)), todas = [];
  const acaba = await Promise.all(Array.from({ length: partes }, (_, i) => new Promise(ok => {
    const args = [cuantas, '--semilla', semilla, '--parte', i + 1, '--partes', partes].map(String);
    fork(fileURLToPath(import.meta.url), args).on('message', q => todas.push(q)).on('exit', ok);
  })));
  resumir(todas);
  if (op('json')) writeFileSync(op('json'), JSON.stringify(todas));
  // si el teléfono se movió, alguna puede empeorar: por eso la app pregunta. Si estuvo fijo, ninguna debe
  const falla = q => q.dice === 'derecha' && q.despues > q.antes && CASOS.indexOf(q.caso) < 2;
  process.exitCode = acaba.some(Boolean) || todas.length !== cuantas || todas.some(falla) ? 1 : 0;
}
