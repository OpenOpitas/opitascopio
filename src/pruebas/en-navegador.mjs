// Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
// Lo que solo se puede comprobar en un navegador: guardado, copias, exportación y un paseo por toda la app.
//   npm run test:navegador
// Usa el Chrome, Edge, Brave o Chromium del equipo, sin ventana y con un perfil vacío que se borra al terminar.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { abrir, RAIZ } from './navegador.mjs';

async function pagina(ruta) {
  const p = await abrir(ruta), bien = await p.hasta('Boolean(globalThis.RESULTADO)', 300);
  const r = bien ? await p.evaluar('RESULTADO') : { error: 'No terminó a tiempo' };
  p.cerrar();
  return { fallas: r.fallas || (r.error ? 1 : 0), texto: r.texto ?? r.error, detalles: r.detalles ?? [] };
}

/** La app, tocada como lo haría una persona. sinObreros: como en un navegador que no deja repartir el
    trabajo. */
async function paseo({ sinObreros = false } = {}) {
  const p = await abrir('?bolsillo', { telefono: true });
  await p.hasta('globalThis.Opitascopio?.app?.E?.actual', 90);
  if (sinObreros) await p.evaluar('Opitascopio.obreros.sinObreros()');
  await p.evaluar(`${readFileSync(join(RAIZ, 'pruebas', 'paseo.js'), 'utf8')};pasear();0`);
  await p.hasta('window.RES?.fin', 400);
  const r = await p.evaluar('RES'), errores = [...(r.errores ?? []), ...p.errores];
  p.cerrar();
  const mal = r.fallo ?? (r.bien ? '' : `se quedó en «${r.ahora}»`);
  const texto = `${mal || errores.length ? '✖' : '✔'} ${r.pasos.length} pasos: ${r.pasos.join(', ')}${mal ? `\n  ${mal}` : ''}`;
  return { fallas: mal || errores.length ? 1 : 0, texto, detalles: errores.map(error => ({ nombre: 'aviso', error })) };
}

/** La pantalla que endereza una lámina enorme. */
async function curva() {
  const p = await abrir('?bolsillo', { telefono: true });
  await p.hasta('globalThis.Opitascopio?.app?.E?.actual', 90);
  for (const f of ['lamina-grande', 'curva']) {
    await p.evaluar(`${readFileSync(join(RAIZ, 'pruebas', `${f}.js`), 'utf8')};0`);
  }
  await p.evaluar('probarCurva();0');
  await p.hasta('window.RES?.fin', 300);
  const r = await p.evaluar('RES');
  const aProposito = /Unir|QuotaExceeded|Al cerrar OtraVentana/; // los que la prueba provoca
  const errores = [...r.errores, ...p.errores].filter(e => !aProposito.test(e));
  p.cerrar();
  const mal = r.fallo ?? (r.bien ? '' : `se quedó en «${r.ahora}»`);
  const texto = `${mal || errores.length ? '✖' : '✔'} ${r.pasos.length} pasos: ${r.pasos.join(', ')}${mal ? `\n  ${mal}` : ''}`;
  return { fallas: mal || errores.length ? 1 : 0, texto, detalles: errores.map(error => ({ nombre: 'aviso', error })) };
}

/** Dejar un escaneo a medias, cerrar la app y seguir donde quedó. */
async function seguir() {
  const p = await abrir('?simulada&inclinado&fondo&objetivo=40', { telefono: true }), L = [];
  const lista = 'globalThis.Opitascopio?.camaraSimulada && Opitascopio.app.E.actual';
  const cargar = async () => {
    await p.hasta(lista, 90);
    for (const f of ['recorrido', 'seguir']) {
      await p.evaluar(`${readFileSync(join(RAIZ, 'pruebas', `${f}.js`), 'utf8')};0`);
    }
  };
  const correr = async orden => {
    await p.evaluar(`${orden};0`);
    await p.hasta('window.RES?.fin', 150);
    return p.evaluar('RES');
  };
  await cargar();
  const antes = await correr('empezarYDejar()');
  let falla = antes.fallo;
  for (const viejo of falla ? [] : [false, true]) {
    await p.evaluar('window.RES = null; delete globalThis.Opitascopio; location.reload(); 0');
    await cargar();
    const r = await correr(`seguir(${JSON.stringify({ x: antes.x, y: antes.y, fotos: antes.fotos, viejo })})`);
    L.push(...r.pasos);
    falla ??= r.fallo ?? r.errores[0];
  }
  p.cerrar();
  const texto = `${falla ? '✖' : '✔'} ${L.length} pasos: ${L.join(', ')}${falla ? `\n  ${falla}` : ''}`;
  return { fallas: falla ? 1 : 0, texto, detalles: [] };
}

/** Un video grabado con el microscopio simulado: se arma entero y, otra vez, saliendo a la mitad. */
async function video() {
  const p = await abrir('?simulada&inclinado'); // sin &fondo: esa opción pone la cámara en lugar del video
  await p.hasta('globalThis.Opitascopio?.camaraSimulada && Opitascopio.app.E.actual', 90);
  for (const f of ['recorrido', 'video-simulado']) {
    await p.evaluar(`${readFileSync(join(RAIZ, 'pruebas', `${f}.js`), 'utf8')};0`);
  }
  const op = '{ columnas: 3, filas: 2 }', L = [];
  const todo = await p.evaluar(`probarVideo(${op})`), salir = await p.evaluar(`salirDelVideo(${op})`);
  // más de 60 píxeles sería una foto mal puesta, como en el banco de situaciones
  const bien = todo.fotos >= 5 && todo.lugar?.every(q => q.peor < 60);
  L.push(`${bien ? '✔' : '✖'} ${todo.fotos} fotos de un video de ${todo.dura} s, la peor a ${todo.lugar?.[0]?.peor} píxeles`);
  L.push(`${salir.bien ? '✔' : '✖'} al salir a la mitad se conservan las ${salir.habia} fotos que ya estaban`);
  p.cerrar();
  const detalles = [todo, salir].map(q => ({ nombre: 'video', error: JSON.stringify(q) }));
  return { fallas: (bien ? 0 : 1) + (salir.bien ? 0 : 1), texto: L.join('\n'), detalles };
}

const TODO = {
  'Guardado y copias': () => pagina('pruebas/almacen.html'),
  'Exportación a tamaño real': () => pagina('pruebas/exportar.html'),
  'Paseo por la app': () => paseo(),
  'Paseo por la app, sin obreros': () => paseo({ sinObreros: true }),
  'Seguir donde quedó': seguir,
  'Desde un video': video,
  'Enderezar una lámina enorme': curva,
};
const solo = process.argv[2]; // el comienzo de un nombre, para correr solo esa
let fallas = 0;
for (const [nombre, hacer] of Object.entries(TODO).filter(([n]) => !solo || n.startsWith(solo))) {
  const r = await hacer().catch(e => ({ fallas: 1, texto: `✖ ${e.message}`, detalles: [] }));
  fallas += r.fallas;
  console.log(`\n${nombre}\n${r.texto.trim()}`);
  if (r.fallas) for (const d of r.detalles) console.log(`  ${d.nombre}: ${d.error}`);
}
console.log(fallas ? `\n${fallas} mal` : '\nTodo bien');
process.exit(fallas ? 1 : 0);
