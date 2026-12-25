// Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
// Abre páginas de la app en un navegador de verdad, sin ventana, para probar lo que Node no puede: lienzos, obreros y
// almacenamiento. Usa el Chrome, Edge, Brave o Chromium que ya haya en el equipo. No instala nada.
//   node src/pruebas/navegador.mjs pruebas/almacen.html
// También se importa: import { abrir } from './navegador.mjs'
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
export const RAIZ = resolve(AQUI, '..');
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json',
};
const espera = ms => new Promise(ok => { setTimeout(ok, ms); });

const { env } = process, WIN = [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean);
const LUGARES = [
  env.NAVEGADOR,
  ...WIN.flatMap(p => [
    'Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe',
    'BraveSoftware/Brave-Browser/Application/brave.exe', 'Chromium/Application/chrome.exe',
  ].map(r => join(p, r))),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/brave-browser',
  '/usr/bin/microsoft-edge', '/snap/bin/chromium',
].filter(Boolean);

export function buscarNavegador() {
  const n = LUGARES.find(l => existsSync(l));
  if (!n) throw new Error('No encontré Chrome, Edge, Brave ni Chromium. Di dónde está con la variable NAVEGADOR');
  return n;
}

/** Sirve una carpeta «src». propias: ficheros que siempre salen de esta versión aunque la carpeta sea de
    otra. donde.carpeta se puede cambiar en marcha: así se prueba pasar de una versión a otra. null: sin
    internet. */
function servir(donde, propias = []) {
  const s = createServer((pedido, r) => {
    try {
      const ruta = decodeURIComponent(new URL(pedido.url, 'http://x').pathname).slice(1) || 'index.html';
      if (!donde.carpeta) return pedido.socket.destroy();
      const datos = readFileSync(join(propias.includes(ruta) ? RAIZ : donde.carpeta, ruta));
      const aislada = { 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp' };
      const tipo = TIPOS[extname(ruta)] ?? 'text/plain';
      r.writeHead(200, { 'content-type': tipo, 'cache-control': 'no-store', ...aislada });
      return r.end(datos);
    } catch {
      r.writeHead(404);
      return r.end();
    }
  });
  return new Promise(ok => { s.listen(0, '127.0.0.1', () => ok(s)); });
}

/** Un perfil nuevo y vacío, que se borra al terminar. */
function crearPerfil() {
  const perfil = mkdtempSync(join(tmpdir(), 'opitascopio-')), si = { '*,*': { setting: 1 } };
  mkdirSync(join(perfil, 'Default'));
  // Brave cambia un poco lo que se lee de un lienzo para evitar que lo rastreen: aquí haría distinta cada huella
  const permisos = { exceptions: { fingerprintingV2: si, braveShields: { '*,*': { setting: 2 } } } };
  writeFileSync(join(perfil, 'Default', 'Preferences'), JSON.stringify({ profile: { content_settings: permisos } }));
  return perfil;
}

/** Por dónde se le habla al navegador. Tarda más en estar listo si el equipo está ocupado. */
async function direccionDe(perfil) {
  const fichero = join(perfil, 'DevToolsActivePort');
  for (let i = 0; i < 400; i++, await espera(100)) {
    if (!existsSync(fichero)) continue;
    const [puerto] = readFileSync(fichero, 'utf8').split('\n');
    const lista = await fetch(`http://127.0.0.1:${puerto}/json`).then(r => r.json(), () => []);
    const pagina = lista.find(p => p.type === 'page' && p.webSocketDebuggerUrl);
    if (pagina) return pagina.webSocketDebuggerUrl;
  }
  throw new Error('El navegador no arrancó');
}

const abiertos = new Set(); // lo que hay que cerrar si el programa termina antes de tiempo
process.on('exit', () => { for (const cerrar of [...abiertos]) cerrar(); });
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(s, () => process.exit(1));

/** Arranca un navegador sin ventana. Devuelve su perfil y cómo cerrarlo. */
function arrancar(servidor) {
  const perfil = crearPerfil();
  const opciones = [
    '--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--mute-audio',
    '--enable-precise-memory-info', '--remote-debugging-port=0', `--user-data-dir=${perfil}`,
    ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank',
  ];
  const n = spawn(buscarNavegador(), opciones, { stdio: 'ignore', detached: process.platform !== 'win32' });
  // El navegador se vuelve a lanzar a sí mismo con otro número de proceso, así que cerrar el que se abrió aquí no
  // basta: se busca por su perfil, que no comparte con nadie. Solo se cierran los de esta corrida.
  const cerrar = () => {
    if (!abiertos.delete(cerrar)) return;
    if (process.platform === 'win32') {
      const suyos = `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*${basename(perfil)}*' `
        + "-and $_.Name -notlike 'powershell*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }";
      spawnSync('powershell', ['-NoProfile', '-Command', suyos], { stdio: 'ignore' });
    } else {
      try {
        process.kill(-n.pid, 'SIGKILL');
      } catch { /* ya se había cerrado */ }
    }
    servidor.close();
    try {
      rmSync(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch { /* Windows tarda en soltarlo: queda en la carpeta temporal */ }
  };
  abiertos.add(cerrar);
  return { perfil, cerrar };
}

/** Se conecta con el navegador. errores: lo que la página haya dicho que salió mal. */
async function conectar(perfil) {
  const ws = new WebSocket(await direccionDe(perfil)), pendientes = new Map(), errores = new Set();
  await new Promise((ok, mal) => {
    ws.onopen = ok;
    ws.onerror = () => mal(new Error('El navegador no contestó'));
  });
  let numero = 0;
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data), { params: p } = m;
    if (m.method === 'Runtime.exceptionThrown') {
      errores.add((p.exceptionDetails.exception?.description ?? p.exceptionDetails.text).slice(0, 300));
    }
    if (m.method === 'Runtime.consoleAPICalled' && ['warning', 'error'].includes(p.type)) {
      errores.add(`${p.type}: ${p.args.map(a => a.value ?? a.description).join(' ').slice(0, 300)}`);
    }
    pendientes.get(m.id)?.ok(m.result ?? m.error);
    pendientes.delete(m.id);
  };
  ws.onclose = () => { // si el navegador se cae, quien esperaba se entera
    for (const { mal } of pendientes.values()) mal(new Error('El navegador se cerró'));
    pendientes.clear();
  };
  const pedir = (method, params = {}) => new Promise((ok, mal) => {
    if (ws.readyState !== WebSocket.OPEN) throw new Error('El navegador se cerró');
    pendientes.set(++numero, { ok, mal });
    ws.send(JSON.stringify({ id: numero, method, params }));
  });
  return { pedir, errores };
}

const conTope = (tarea, segundos, que) => Promise.race([
  tarea, espera(segundos * 1000).then(() => { throw new Error(que); }),
]);

/** Abre una página. Devuelve { evaluar, hasta, foto, pedir, errores, cerrar, servirDesde }.
    telefono: con el tamaño y el toque de un celular. freno: cuántas veces más lento, para parecerse a uno.
    En un equipo muy ocupado un navegador puede quedarse a medio abrir: se cierra y se prueba con otro. */
export async function abrir(ruta, opciones = {}) {
  for (let intento = 1; ; intento++) {
    const { carpeta = RAIZ, propias = [] } = opciones, donde = { carpeta }, servidor = await servir(donde, propias);
    const { perfil, cerrar } = arrancar(servidor);
    const url = ruta.startsWith('file:') ? ruta : `http://127.0.0.1:${servidor.address().port}/${ruta}`;
    try {
      const p = await conTope(preparar(perfil, url, opciones), 90, 'El navegador no terminó de abrir la página');
      return { ...p, cerrar, servirDesde: c => { donde.carpeta = c; } };
    } catch (e) {
      cerrar();
      if (intento === 3) throw e;
    }
  }
}

async function preparar(perfil, url, { telefono = false, freno = 1 }) {
  const { pedir, errores } = await conectar(perfil);
  /** Corre algo dentro de la página y devuelve su resultado. */
  const evaluar = async expression => {
    const r = await pedir('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result?.value;
  };
  /** Espera a que algo sea cierto dentro de la página. Si la página se congela, también se deja de esperar. */
  const hasta = async (expression, segundos = 60) => {
    for (const fin = Date.now() + segundos * 1000; Date.now() < fin; await espera(250)) {
      if (await Promise.race([evaluar(expression), espera(fin - Date.now())])) return true;
    }
    return false;
  };
  const foto = async destino => {
    const r = await pedir('Page.captureScreenshot', { format: 'png' });
    writeFileSync(destino, Buffer.from(r.data, 'base64'));
  };

  await pedir('Page.enable');
  await pedir('Runtime.enable');
  if (telefono) {
    await pedir('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await pedir('Emulation.setTouchEmulationEnabled', { enabled: true });
  }
  if (freno > 1) await pedir('Emulation.setCPUThrottlingRate', { rate: freno });
  await pedir('Page.navigate', { url });
  if (!await hasta(`location.href !== 'about:blank' && document.readyState !== 'loading'`, 60)) {
    throw new Error('La página no cargó');
  }
  return { evaluar, hasta, foto, pedir, errores };
}

/** Las páginas de prueba dejan lo que encontraron en RESULTADO. */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ruta = process.argv[2];
  if (!ruta) throw new Error('Di qué página abrir, por ejemplo pruebas/almacen.html');
  const p = await abrir(ruta);
  const bien = await p.hasta('Boolean(globalThis.RESULTADO)', +(process.argv[3] ?? 60));
  const r = bien ? await p.evaluar('RESULTADO') : { error: 'No terminó a tiempo' };
  console.log(r.texto ?? JSON.stringify(r, null, 1));
  for (const d of r.detalles ?? []) console.log(`${d.nombre}\n  ${d.error}`);
  if (p.errores.size) console.log(`Avisos de la página:\n  ${[...p.errores].join('\n  ')}`);
  p.cerrar();
  process.exit(!bien || r.error || r.fallas ? 1 : 0);
}
