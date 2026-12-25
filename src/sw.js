/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Guarda la app en el teléfono para abrirla sin internet y sin computador.
   Solo guarda los ficheros de la app: las fotos y las láminas van aparte, en app/almacen.js. */
self.Opitascopio = {};
importScripts('app/creditos.js');

const SELLO = ''; // al publicar la página se cambia por la versión exacta del código
const CAJA = `opitascopio-${Opitascopio.creditos.version}${SELLO && '-' + SELLO}`;

/* Todo lo que pide index.html. Una prueba avisa si falta o sobra algo. */
const FICHEROS = [
  './',
  'app.webmanifest',
  'app/icono.svg',
  'app/icono-192.png',
  'app/icono-512.png',
  'app/estilo.css',
  'app/ejemplos/rinon-20-600.jpg',
  'app/ejemplos/frotis-100-600.jpg',
  'app/ejemplos/colon-20-600.jpg',
  'app/ejemplos/ihq-20-600.jpg',
  'app/ejemplos/colon-20-1080.jpg',
  'nucleo/optica.js',
  'app/creditos.js',
  'nucleo/nitidez.js',
  'nucleo/registro.js',
  'nucleo/lente.js',
  'nucleo/plan.js',
  'nucleo/ocular.js',
  'nucleo/detectores.js',
  'nucleo/foco.js',
  'nucleo/motor.js',
  'nucleo/union.js',
  'app/lugares.js',
  'app/taller.js',
  'simulador/tejido.js',
  'simulador/muestras.js',
  'simulador/microscopio.js',
  'simulador/mano.js',
  'simulador/situaciones.js',
  'pruebas/banco.js',
  'app/lector.js',
  'app/camara.js',
  'app/microscopio-real.js',
  'app/base.js',
  'app/instalar.js',
  'app/zip.js',
  'app/qr.js',
  'app/grabaciones.js',
  'app/grabadora.js',
  'app/almacen.js',
  'app/obreros.js',
  'app/obrero.js', // no está en index.html: lo pide obreros.js
  'app/teselas.js',
  'app/mosaico.js',
  'app/sesion.js',
  'app/espacio.js',
  'app/ayudas.js',
  'app/entregar.js',
  'app/pantallas.js',
  'app/organizar.js',
  'app/curva.js',
  'app/copias.js',
  'app/lamina-html.js',
  'app/exportar.js',
  'app/bolsillo.js',
  'app/guia-instalar.js',
  'app/video.js',
  'app/visor.js',
  'app/escanear.js',
  'app/concha.js',
];

const direccion = f => new URL(f, self.registration.scope).href;

/** Se guarda todo o nada: una app a medias fallaría justo cuando no hay internet. */
async function guardarTodo() {
  const caja = await caches.open(CAJA);
  await caja.addAll(FICHEROS.map(f => new Request(direccion(f), { cache: 'reload' })));
}

async function quitarViejas() {
  const nombres = await caches.keys();
  const viejas = nombres.filter(n => n.startsWith('opitascopio-') && n !== CAJA);
  await Promise.all(viejas.map(n => caches.delete(n)));
  await self.clients.claim();
}

/** Primero lo guardado: abre igual de rápido con buena señal, con mala o sin ella. */
async function responder(pedido) {
  const caja = await caches.open(CAJA);
  const buscado = pedido.mode === 'navigate' && esInicio(pedido.url) ? direccion('./') : pedido;
  const guardado = await caja.match(buscado, { ignoreSearch: true });
  return guardado ?? fetch(pedido);
}

function esInicio(url) {
  const ruta = new URL(url).pathname;
  const base = new URL(self.registration.scope).pathname;
  return ruta === base || ruta === `${base}index.html`;
}

self.addEventListener('install', e => e.waitUntil(guardarTodo()));
self.addEventListener('activate', e => e.waitUntil(quitarViejas()));
self.addEventListener('message', e => {
  // la página lo pide cuando la persona acepta: nunca se cambia la app a mitad de un escaneo
  if (e.data === 'usar la nueva') self.skipWaiting();
});
self.addEventListener('fetch', e => {
  const propio = e.request.url.startsWith(self.registration.scope);
  if (e.request.method === 'GET' && propio) e.respondWith(responder(e.request));
});
