// Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
// Lo que el teléfono hace sin computador: ficheros .zip propios que cualquiera puede abrir, y al revés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { crearZip } from '../servidor/zip.mjs';

function cargar(...ficheros) {
  const mundo = vm.createContext({
    Opitascopio: {}, Blob, Response, DecompressionStream, TextEncoder, TextDecoder,
    Uint8Array, Uint32Array, ArrayBuffer, DataView, Error, Map, Date, console,
  });
  for (const f of ficheros) vm.runInContext(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), mundo);
  return mundo.Opitascopio;
}

const { zip } = cargar('app/zip.js');
const texto = bytes => new TextDecoder().decode(bytes);

test('un .zip creado en el teléfono se vuelve a abrir igual', async () => {
  const foto = Uint8Array.from({ length: 5000 }, (_, i) => (i * 7) & 255);
  const blob = await zip.crear([
    { nombre: 'láminas/ñandú.json', cuerpo: '{"a":1}' },
    { nombre: 'f.jpg', cuerpo: foto },
  ]);
  const dentro = await zip.abrir(blob);
  assert.deepEqual([...dentro.keys()], ['láminas/ñandú.json', 'f.jpg']);
  assert.equal(texto(await dentro.get('láminas/ñandú.json')()), '{"a":1}');
  assert.deepEqual(Buffer.from(await dentro.get('f.jpg')()), Buffer.from(foto));
});

test('también abre uno comprimido en un computador', async () => {
  const largo = 'colon '.repeat(500);
  const blob = new Blob([crearZip([{ nombre: 'notas.json', datos: Buffer.from(largo) }])]);
  const dentro = await zip.abrir(blob);
  assert.equal(texto(await dentro.get('notas.json')()), largo);
});

test('un .zip dañado o cortado se rechaza, no se abre a medias', async () => {
  const sano = await zip.crear([{ nombre: 'a.txt', cuerpo: 'hola mundo' }]);
  const bytes = new Uint8Array(await sano.arrayBuffer());
  await assert.rejects(zip.abrir(new Blob([bytes.slice(0, 40)])), /incompleto/);
  bytes[37] ^= 1; // un bit del contenido
  const dentro = await zip.abrir(new Blob([bytes]));
  await assert.rejects(dentro.get('a.txt')(), /dañado/);
});
