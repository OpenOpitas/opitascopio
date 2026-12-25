// Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
// Junta todo en un solo HTML para abrir con doble clic o enviar:  node src/empaquetar.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const leeBytes = f => readFileSync(new URL(f, import.meta.url));
// las imágenes van dentro del código: en un solo fichero no hay otra parte de donde leerlas
const conImagenes = texto => texto.replace(/'(app\/ejemplos\/[\w-]+\.jpg)'/g, (_, f) => (
  `'data:image/jpeg;base64,${leeBytes(f).toString('base64')}'`));
const lee = f => conImagenes(leeBytes(f).toString('utf8'));

/** Toda la app en una sola página, como texto. No escribe nada: el paquete y las pruebas la arman a la vez que otros. */
export function enUnaPagina() {
  const html = lee('index.html')
    .replace(/<link rel="stylesheet" href="([^"]+)">/, (_, f) => `<style>\n${lee(f)}</style>`)
    .replace(/<link rel="(manifest|apple-touch-icon)"[^>]*>\n/g, '') // en un solo fichero no hay adónde apuntar
    .replace('app/icono.svg', () => 'data:image/svg+xml,' + encodeURIComponent(lee('app/icono.svg')))
    // cada pieza lleva su nombre: con ellas se arma el código de los obreros (app/obreros.js)
    .replace(/<script src="([^"]+)"><\/script>/g, (_, f) => `<script data-f="${f}">\n${lee(f)}</script>`)
    // el cierre de la página es el último: dentro del código hay otros «</body>» que son texto
    .replace(/<\/body>\s*<\/html>\s*$/, () => `<script type="text/plain" data-f="app/obrero.js">\n${lee('app/obrero.js')}</script>\n</body>\n</html>\n`);
  // el fichero suelto también lleva los créditos y dice dónde está la licencia
  const creditos = `<!--\n${lee('../NOTICE')}\nLicencia Apache 2.0: https://www.apache.org/licenses/LICENSE-2.0\n-->\n`;
  return html.replace(/^<!DOCTYPE html>\n/, inicio => inicio + creditos.replace('----', ''));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const pagina = enUnaPagina();
  writeFileSync(new URL('../opitascopio.html', import.meta.url), pagina);
  console.log(`opitascopio.html, ${Math.round(pagina.length / 1024)} KB`);
}
