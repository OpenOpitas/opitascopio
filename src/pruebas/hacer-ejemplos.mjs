// Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
// Dibuja las miniaturas de las láminas de ejemplo y las guarda en src/app/ejemplos:
//   node src/pruebas/hacer-ejemplos.mjs
// Hacerlas en el teléfono tomaba varios segundos cada vez que se abría la app. Hay que repetirlo si cambian los tejidos
// de src/simulador o la lista de ejemplos de src/app/sesion.js.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { abrir, RAIZ } from './navegador.mjs';

const p = await abrir('index.html');
await p.hasta('globalThis.Opitascopio?.sesion?.DEMOS');
const CUALES = await p.evaluar(`[...Opitascopio.sesion.DEMOS.map(l => [l.sim.muestra, l.M, 600]), ['colon', 20, 1080]]`);
for (const [muestra, M, ancho] of CUALES) {
  const datos = await p.evaluar(`Opitascopio.muestras.miniatura('${muestra}', ${M}, ${ancho}).toDataURL('image/jpeg', 0.86)`);
  const nombre = `${muestra}-${M}-${ancho}.jpg`, bytes = Buffer.from(datos.split(',')[1], 'base64');
  writeFileSync(join(RAIZ, 'app', 'ejemplos', nombre), bytes);
  console.log(nombre, `${Math.round(bytes.length / 1024)} KB`);
}
p.cerrar();
process.exit(0);
