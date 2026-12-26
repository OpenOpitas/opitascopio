// Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
// Lo que vive quien ya usaba la app: tiene láminas guardadas con otra versión, llega esta y sigue sin internet.
//   node src/pruebas/actualizar.mjs ../version-anterior/src
// En el mismo navegador: hace una lámina unida y otra a medias con la anterior, pasa a esta con el botón «Actualizar» y
// comprueba que las dos siguen, que se ven igual y que la app abre y une con el servidor apagado.
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { abrir, RAIZ } from './navegador.mjs';

const vieja = resolve(process.argv[2] ?? '');
if (!existsSync(join(vieja, 'nucleo', 'motor.js'))) throw new Error('Falta la carpeta «src» de la versión anterior');
let fallas = 0;
const ver = (bien, que) => {
  if (!bien) fallas++;
  console.log(`${bien ? '✔' : '✖'} ${que}`);
};

const p = await abrir('?bolsillo', { carpeta: vieja });
const AYUDAS = `
  var d = ms => new Promise(ok => { setTimeout(ok, ms); }), $ = s => document.querySelector(s);
  var hasta = async (f, que, tope = 40000) => {
    for (const t = performance.now(); performance.now() - t < tope; await d(80)) { const v = await f(); if (v) return v; }
    throw new Error('No apareció: ' + que);
  };
  /** Cómo se ve la lámina entera, en 40 x 40: para comparar antes y después. */
  var retrato = async l => {
    const f = await Opitascopio.visor.fuente(l), m = f.marco, e = 320 / Math.max(m[2] - m[0], m[3] - m[1]);
    const c = document.createElement('canvas'), k = c.getContext('2d', { willReadFrequently: true });
    c.width = c.height = 320;
    k.fillStyle = '#fff';
    k.fillRect(0, 0, 320, 320);
    k.imageSmoothingQuality = 'high';
    await (f.pintar ?? f.dibujar)(k, x => (x - m[0]) * e, y => (y - m[1]) * e, e, 320, 320);
    f.soltar?.();
    return Array.from(k.getImageData(0, 0, 320, 320).data);
  };0`;
const correr = async (que, js) => {
  try {
    return await p.evaluar(`(async () => { ${js} })()`);
  } catch (e) {
    ver(false, `${que}: ${e.message.split('\n')[0]}`);
    return null;
  }
};

/* ---------- con la versión anterior ---------- */

await p.hasta('globalThis.Opitascopio?.app?.E?.actual');
await p.evaluar(AYUDAS);
const antes = await correr('hacer las láminas', `
  const { app: A, sesion: Se, almacen: Al, creditos } = Opitascopio;
  $('[data-a=sinInstalar]')?.click();
  Object.assign(A.aj, { modo: 'experto', sinInstalar: true });
  A.guardarAj();
  // desde la 1.2.0, lo que no pasa por el almacén no se guarda
  const anotar = campos => (Al.cambiar ? Al.cambiar(Se.S.l, campos) : Object.assign(Se.S.l, campos));
  const hacer = async nombre => {
    A.ir('importar');
    $('[data-a=ej]').click();
    await hasta(() => !$('#org').disabled, 'los ejemplos');
    $('#org').click();
    await hasta(() => /Abrir este/.test($('#org').innerText), 'organizar');
    $('#org').click();
    await hasta(() => $('#rv'), 'revisar');
    await Se.guardar();
    await anotar({ nombre });
  };
  await hacer('A medias');
  await Se.cerrar();
  await hacer('Unida');
  await anotar({ notas: [{ x: 500, y: 500, n: 'Cripta', d: 'Etiqueta tuya.', mia: true }] });
  $('[data-ir=unir]').click();
  await hasta(() => $('#ab') && !$('#ab').disabled, 'unir');
  await Se.cerrar();
  await navigator.serviceWorker.ready;
  const L = await Al.todas();
  return {
    version: creditos.version, laminas: L.map(l => [l.nombre, l.n, l.lista, l.teselas?.length ?? 0]).sort(),
    retrato: await retrato(Se.L.find(l => l.nombre === 'Unida')), fotos: L.map(l => l.motorD.fotos.map(f => [f.id, f.gx, f.gy])),
  };`);
if (!antes) {
  p.cerrar();
  process.exit(1);
}
ver(antes.laminas.length === 2, `con la ${antes.version}: ${antes.laminas.map(l => l.join(', ')).join(' | ')}`);

/* ---------- llega esta versión ---------- */

p.servirDesde(RAIZ);
await p.evaluar(`Opitascopio.app.ir('laminas')`);
await correr('buscar la nueva', `await Opitascopio.instalar.buscar(); await hasta(() => $('[data-a=actualizar]'), 'el botón Actualizar');`);
await p.evaluar(`window.vieja = true; $('[data-a=actualizar]').click()`);
const paso = await p.hasta(`!window.vieja && globalThis.Opitascopio?.app?.E?.actual === 'laminas'`, 30);
ver(paso, 'el botón «Actualizar» cambia de versión');
await p.evaluar(AYUDAS);
const ahora = await correr('ver las láminas', `
  const { sesion: Se, almacen: Al, creditos } = Opitascopio;
  await hasta(() => /Unida/.test($('#lista').innerText) && /A medias/.test($('#lista').innerText), 'las dos láminas');
  const L = Se.L, unida = L.find(l => l.nombre === 'Unida'), medias = L.find(l => l.nombre === 'A medias');
  const r = {
    version: creditos.version, laminas: L.map(l => [l.nombre, l.n, l.lista, l.teselas?.length ?? 0]).sort(),
    retrato: await retrato(unida), fotos: null, niveles: unida.niveles, notas: unida.notas.map(n => n.n),
  };
  r.fotos = (await Al.todas()).map(l => l.motorD.fotos.map(f => [f.id, f.gx, f.gy]));
  // la que estaba a medias se une ahora, sin microscopio
  await Se.abrir(medias, Se.fuenteQuieta(medias));
  Opitascopio.app.ir('unir');
  await hasta(() => $('#ab') && !$('#ab').disabled, 'unir la que estaba a medias');
  r.ahoraUnida = [medias.lista, medias.teselas.length > 3, medias.gen];
  await Se.cerrar();
  return r;`);
if (ahora) {
  ver(JSON.stringify(ahora.laminas) === JSON.stringify(antes.laminas), `con esta versión siguen las mismas láminas`);
  ver(JSON.stringify(ahora.fotos.sort()) === JSON.stringify(antes.fotos.sort()), 'cada foto en el mismo lugar, bit a bit');
  const distintos = ahora.retrato.filter((v, i) => v !== antes.retrato[i]).length;
  ver(distintos === 0, `la lámina unida se ve igual: ${distintos} valores distintos de ${antes.retrato.length}`);
  ver(ahora.niveles > 0 && ahora.notas[0] === 'Cripta', `se prepararon ${ahora.niveles} tamaños y la etiqueta sigue`);
  ver(ahora.ahoraUnida[0] && ahora.ahoraUnida[1], 'la que estaba a medias se pudo unir');
}

/* ---------- sin internet ---------- */

await correr('guardar la app', `await navigator.serviceWorker.ready;`);
p.servirDesde(null);
await p.evaluar('window.vieja = true');
await p.pedir('Page.reload');
ver(await p.hasta(`!window.vieja && globalThis.Opitascopio?.app?.E?.actual === 'laminas'`, 20), 'sin internet, la app abre');
await p.evaluar(AYUDAS);
const sin = await correr('unir sin internet', `
  const { sesion: Se, obreros: Ob, app: A } = Opitascopio;
  await hasta(() => Se.L.length === 2, 'las láminas');
  const l = Se.L.find(q => q.nombre === 'Unida');
  await Se.abrir(l, Se.fuenteQuieta(l));
  A.ir('unir');
  await hasta(() => $('#ab') && !$('#ab').disabled, 'unir');
  await hasta(() => A.E.actual, 'pantalla');
  return { aparte: Ob.aparte, gen: l.gen, imagenes: (await Se.ejemplo('colon', 20, 600)).width };`);
if (sin) ver(sin.aparte && sin.gen >= 1 && sin.imagenes === 600, 'y une con varios obreros, también sin internet');
if (p.errores.size) console.log(`Avisos de la página:\n  ${[...p.errores].join('\n  ')}`);
console.log(fallas ? `\n${fallas} mal` : '\nTodo bien');
p.cerrar();
process.exit(fallas ? 1 : 0);
