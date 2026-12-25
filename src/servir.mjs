// Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
// Sirve la app sin dependencias.
//   node src/servir.mjs            solo este equipo, http://localhost:5190
//   node src/servir.mjs --red      también otros equipos de tu red, sin cámara
//   node src/servir.mjs --telefono https en tu red: permite usar la cámara del teléfono
// Opciones: --abrir       muestra en el navegador la página con el código QR
//           --sin-abrir   anula --abrir, para pruebas automáticas
//           --solo-aqui   con --telefono, prueba el https sin abrir la red
import { createServer } from 'node:http';
import { createServer as createServerSeguro } from 'node:https';
import { spawn } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { obtenerCertificado } from './servidor/certificado.mjs';
import { paginaInicio } from './servidor/inicio.mjs';
import { crearLector, crearReceptor, describir, esteEquipo, obtenerCodigo } from './servidor/mediciones.mjs';
import { crearZip } from './servidor/zip.mjs';

const raiz = dirname(fileURLToPath(import.meta.url));
const local = join(raiz, '.local');
const mediciones = join(raiz, '..', 'mediciones');
const pide = opcion => process.argv.includes(opcion);
const telefono = pide('--telefono') || pide('--iphone'); // --iphone: nombre anterior, sigue sirviendo
const abierto = !pide('--solo-aqui') && (telefono || pide('--red'));
const PUERTO = 5190, PUERTO_SEGURO = 5191;
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webmanifest': 'application/manifest+json',
};

// Solo la red de la casa. Las de máquinas virtuales no llegan al teléfono, las VPN no se tocan,
// y 169.254.x.x es una tarjeta sin conexión.
const ajena = /vEthernet|WSL|VirtualBox|VMware|Docker|tailscale|zerotier|vpn|wireguard|nordlynx|^(utun|tun|tap|ipsec)/i;
const sirve = i => i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.');
const redes = Object.entries(networkInterfaces())
  .filter(([nombre]) => !ajena.test(nombre))
  .flatMap(([nombre, lista]) => lista.filter(sirve).map(i => ({ nombre, ip: i.address })));

const codigo = obtenerCodigo(local);
const enlace = ip => `https://${ip}:${PUERTO_SEGURO}/#${codigo}`;
const leer = crearLector({ carpeta: mediciones });
const recibir = crearReceptor({
  carpeta: mediciones,
  codigo,
  avisar: ({ sesion, archivo }) => /^(sesion|resultado)\.json$/.test(archivo) && console.log(`Recibiendo: mediciones/${sesion}`),
});

/* ---------- respuestas ---------- */

function responder(respuesta, tipo, datos, extra = {}) {
  respuesta.writeHead(200, { 'content-type': tipo, 'cache-control': 'no-store', ...extra });
  respuesta.end(datos);
}

async function servirArchivo(ruta, respuesta) {
  const archivo = resolve(raiz, '.' + (ruta === '/' ? '/index.html' : ruta));
  const tipo = TIPOS[extname(archivo)];
  const permitido = archivo.startsWith(raiz + sep) && !archivo.startsWith(local) && tipo;
  if (!permitido) throw new Error('No permitido');
  responder(respuesta, tipo, await readFile(archivo));
}

/** Todas las mediciones completas en un solo archivo, para mandarlas a otra persona. */
async function servirResultados(respuesta) {
  const entradas = [];
  for (const sesion of await readdir(mediciones)) {
    const d = await describir(mediciones, sesion);
    for (const a of [...(d?.datos ?? []), ...(d?.imagenes ?? [])]) {
      entradas.push({ nombre: `mediciones/${sesion}/${a}`, datos: await readFile(join(mediciones, sesion, a)) });
    }
  }
  if (!entradas.length) throw new Error('Sin resultados');
  const nombre = `resultados-opitascopio-${new Date().toISOString().slice(0, 10)}.zip`;
  responder(respuesta, 'application/zip', crearZip(entradas), { 'content-disposition': `attachment; filename="${nombre}"` });
}

async function atender(pedido, respuesta) {
  try {
    const ruta = decodeURIComponent(new URL(pedido.url, 'http://x').pathname);
    if (esteEquipo(pedido) && ruta === '/inicio') {
      const lista = redes.map(r => ({ nombre: r.nombre, direccion: enlace(r.ip) }));
      return responder(respuesta, 'text/html; charset=utf-8', paginaInicio(lista));
    }
    if (esteEquipo(pedido) && ruta === '/resultados.zip') return await servirResultados(respuesta);
    if (await leer(pedido, respuesta, ruta)) return;
    if (await recibir(pedido, respuesta, ruta)) return;
    await servirArchivo(ruta, respuesta);
  } catch {
    respuesta.writeHead(404);
    respuesta.end('No encontrado');
  }
}

/* ---------- arranque ---------- */

function escuchar(servidor, puerto, host) {
  return new Promise((listo, mal) => {
    servidor.once('error', mal);
    servidor.listen(puerto, host, () => listo(servidor.address().port));
  });
}

function terminar(e, puerto) {
  const ocupado = e.code === 'EADDRINUSE';
  console.error(ocupado ? `Opitascopio ya está abierta en otra ventana (puerto ${puerto}). Ciérrala y vuelve a intentar.` : e.message);
  process.exit(1);
}

function abrirNavegador(direccion) {
  const programas = { win32: ['cmd', '/c', 'start', ''], darwin: ['open'] };
  const [programa, ...args] = programas[process.platform] ?? ['xdg-open'];
  spawn(programa, [...args, direccion], { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}

if (telefono) {
  const certificado = obtenerCertificado(local, redes.map(r => r.ip));
  // se atiende solo en la red de la casa: ni VPN ni otras redes ven este programa
  for (const ip of abierto ? redes.map(r => r.ip) : ['127.0.0.1']) {
    await escuchar(createServerSeguro(certificado, atender), PUERTO_SEGURO, ip).catch(e => terminar(e, PUERTO_SEGURO));
  }
  // la página con el QR es solo para este equipo; si el puerto habitual está ocupado, sirve cualquier otro
  const puerto = await escuchar(createServer(atender), PUERTO, '127.0.0.1')
    .catch(() => escuchar(createServer(atender), 0, '127.0.0.1'));
  const inicio = `http://localhost:${puerto}/inicio`;
  console.log('\nOpitascopio, un proyecto de OpenOpitas. Deja esta ventana abierta mientras lo usas.\n');
  console.log(`Instrucciones y código QR:  ${inicio}\n`);
  console.log('Direcciones para el navegador del teléfono, que debe estar en la misma red:');
  redes.forEach(r => console.log(`  ${enlace(r.ip)}   (${r.nombre})`));
  console.log('\nSi Windows pregunta, permite el acceso en redes privadas.');
  console.log('Los resultados quedan en la carpeta «mediciones». Para terminar, cierra esta ventana.\n');
  if (pide('--abrir') && !pide('--sin-abrir')) abrirNavegador(inicio);
} else {
  await escuchar(createServer(atender), PUERTO, '127.0.0.1').catch(e => terminar(e, PUERTO));
  for (const { ip } of abierto ? redes : []) await escuchar(createServer(atender), PUERTO, ip).catch(e => terminar(e, PUERTO));
  console.log(`Opitascopio: http://localhost:${PUERTO}`);
  console.log(`App con cámara simulada:    http://localhost:${PUERTO}/?simulada#${codigo}`);
  console.log(`Prueba con cámara simulada: http://localhost:${PUERTO}/camara.html?simulada#${codigo}`);
  if (abierto) redes.forEach(r => console.log(`En tu red (${r.nombre}): http://${r.ip}:${PUERTO}`));
}
