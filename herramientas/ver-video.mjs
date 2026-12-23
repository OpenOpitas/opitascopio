// Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
// Escucha y mira un video, y deja un relato que se puede leer. Todo en este equipo, sin internet.
//   node herramientas/ver-video.mjs video.mov
//   node herramientas/ver-video.mjs video.mov --idioma auto --tope 40
// Dónde están Python y el modelo se lee de herramientas/equipo.json (ver equipo-ejemplo.json).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const [video, ...resto] = process.argv.slice(2);

function salir(texto) {
  console.error(texto);
  process.exit(1);
}

if (!video) salir('Falta el video: node herramientas/ver-video.mjs video.mov');
if (!existsSync(video)) salir(`No encuentro ${video}`);
const ajustes = join(AQUI, 'equipo.json');
if (!existsSync(ajustes)) salir('Falta herramientas/equipo.json. Copia equipo-ejemplo.json y pon tus rutas.');

const { python, modelo, cola } = JSON.parse(readFileSync(ajustes, 'utf8'));
for (const ruta of [python, modelo]) {
  if (!existsSync(ruta)) salir(`equipo.json apunta a algo que no existe: ${ruta}`);
}

// los videos pueden mostrar láminas y voces de personas: el resultado va a una carpeta que git no guarda
const nombre = basename(video, extname(video)).normalize('NFD').replace(/[^\w-]+/g, '') || 'video';
const salida = resolve(AQUI, '..', 'mediciones', 'videos', nombre);
const orden = [join(AQUI, 'ver_video.py'), resolve(video), '--salida', salida, '--modelo', modelo];
if (cola && existsSync(cola)) orden.push('--cola', cola);
const r = spawnSync(python, [...orden, ...resto], { stdio: 'inherit' });
process.exit(r.status ?? 1);
