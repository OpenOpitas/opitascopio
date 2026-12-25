// Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
// Arma los .zip para probar en otro computador:  node src/paquete.mjs
//   Opitascopio-1.0.0-Windows.zip   incluye Node.js: no hay que instalar nada
//   Opitascopio-1.0.0-ligera.zip    para Mac, o para quien ya tenga Node.js
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { enUnaPagina } from './empaquetar.mjs';
import { crearZip } from './servidor/zip.mjs';

const fuente = dirname(fileURLToPath(import.meta.url));
const proyecto = join(fuente, '..');
const salida = join(proyecto, 'paquetes');
const CARPETA = 'Opitascopio';
const { version } = JSON.parse(readFileSync(join(proyecto, 'package.json'), 'utf8'));

// ni claves de este equipo, ni pruebas temporales, ni herramientas para armar el propio paquete
const FUERA = [/^\.local(\/|$)/, /^pruebas\/_/, /^paquete(\/|\.mjs$)/, /^empaquetar\.mjs$/, /\.test\.mjs$/];

function recorrer(carpeta) {
  return readdirSync(carpeta, { withFileTypes: true }).flatMap(e => {
    const ruta = join(carpeta, e.name);
    const corta = relative(fuente, ruta).split(sep).join('/');
    if (FUERA.some(f => f.test(corta))) return [];
    return e.isDirectory() ? recorrer(ruta) : [{ nombre: `${CARPETA}/src/${corta}`, datos: readFileSync(ruta) }];
  });
}

const plantilla = nombre => readFileSync(join(fuente, 'paquete', nombre), 'utf8').replace(/\r\n/g, '\n');
const paraWindows = texto => texto.replace(/\n/g, '\r\n'); // el Bloc de notas y los .bat lo necesitan

const base = [
  { nombre: `${CARPETA}/LEEME.txt`, datos: Buffer.from('\ufeff' + paraWindows(plantilla('LEEME.txt'))) },
  { nombre: `${CARPETA}/Iniciar prueba.bat`, datos: Buffer.from(paraWindows(plantilla('Iniciar prueba.bat'))) },
  { nombre: `${CARPETA}/Simulador.html`, datos: Buffer.from(enUnaPagina()) },
  // quien recibe una copia recibe también la licencia y los créditos
  { nombre: `${CARPETA}/LICENSE.txt`, datos: readFileSync(join(proyecto, 'LICENSE')) },
  { nombre: `${CARPETA}/NOTICE.txt`, datos: readFileSync(join(proyecto, 'NOTICE')) },
  ...recorrer(fuente),
];
const mac = { nombre: `${CARPETA}/Iniciar en Mac.command`, datos: Buffer.from(plantilla('Iniciar en Mac.command')), ejecutable: true };

function guardar(nombre, entradas) {
  const vacio = entradas.find(e => !e.datos.length); // mejor no armarlo que entregar uno roto
  if (vacio) throw new Error(`${vacio.nombre} está vacío. Vuelve a armar el paquete.`);
  const datos = crearZip(entradas);
  writeFileSync(join(salida, nombre), datos);
  console.log(`paquetes/${nombre}: ${(datos.length / 1e6).toFixed(1)} MB, ${entradas.length} archivos`);
}

mkdirSync(salida, { recursive: true });
guardar(`${CARPETA}-${version}-ligera.zip`, [...base, mac]);

const licencia = join(dirname(process.execPath), 'LICENSE');
if (process.platform !== 'win32' || !existsSync(licencia)) {
  console.log('El paquete con Node.js solo se puede armar en Windows y con su licencia al lado.');
} else {
  guardar(`${CARPETA}-${version}-Windows.zip`, [
    ...base,
    { nombre: `${CARPETA}/node/node.exe`, datos: readFileSync(process.execPath) },
    { nombre: `${CARPETA}/node/LICENSE.txt`, datos: readFileSync(licencia) },
  ]);
}
