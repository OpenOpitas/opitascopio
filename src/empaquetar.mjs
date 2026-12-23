// Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
// Junta todo en un solo HTML para abrir con doble clic o enviar:  node src/empaquetar.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const lee = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const html = lee('index.html')
  .replace(/<link rel="stylesheet" href="([^"]+)">/, (_, f) => `<style>\n${lee(f)}</style>`)
  .replace(/<link rel="(manifest|apple-touch-icon)"[^>]*>\n/g, '') // en un solo fichero no hay adónde apuntar
  .replace('app/icono.svg', () => 'data:image/svg+xml,' + encodeURIComponent(lee('app/icono.svg')))
  .replace(/<script src="([^"]+)"><\/script>/g, (_, f) => `<script>\n${lee(f)}</script>`);
// el fichero suelto también lleva los créditos y dice dónde está la licencia
const creditos = `<!--\n${lee('../NOTICE')}\nLicencia Apache 2.0: https://www.apache.org/licenses/LICENSE-2.0\n-->\n`;
const completo = html.replace(/^<!DOCTYPE html>\n/, inicio => inicio + creditos.replace('----', ''));
writeFileSync(new URL('../opitascopio.html', import.meta.url), completo);
console.log(`opitascopio.html, ${Math.round(html.length / 1024)} KB`);
