// Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
// Sirve la app como lo haría GitHub Pages: ficheros sueltos en una carpeta, sin nada del servidor propio.
//   node src/pruebas/como-pagina.mjs            http://localhost:5290/opitascopio/?bolsillo
// GitHub Pages deja usar copias de hasta 10 minutos; aquí no, para ver siempre el último cambio.
// Para probarla sin internet: ábrela una vez, cierra este programa y vuelve a cargar la página.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = '/opitascopio/', PUERTO = 5290;
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webmanifest': 'application/manifest+json',
};

async function atender(pedido, respuesta) {
  try {
    const ruta = decodeURIComponent(new URL(pedido.url, 'http://x').pathname);
    if (pedido.method !== 'GET' || !ruta.startsWith(BASE)) throw new Error('No está');
    const fichero = resolve(raiz, ruta.slice(BASE.length) || 'index.html');
    const tipo = TIPOS[extname(fichero)];
    if (!fichero.startsWith(raiz + sep) || !tipo) throw new Error('No está');
    const datos = await readFile(fichero);
    respuesta.writeHead(200, { 'content-type': tipo, 'cache-control': 'no-cache' });
    respuesta.end(datos);
  } catch {
    respuesta.writeHead(404);
    respuesta.end('No encontrado');
  }
}

createServer(atender).listen(PUERTO, '127.0.0.1', () => {
  console.log(`Como en GitHub Pages: http://localhost:${PUERTO}${BASE}?bolsillo`);
});
