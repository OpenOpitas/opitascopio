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

/* ---------- cómo se instala ---------- */

const GUIA = readFileSync(new URL('../app/guia-instalar.js', import.meta.url), 'utf8');
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const DROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko)';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)';

function guia(userAgent, { toques = 5, instalada = false, sinInstalar = false } = {}) {
  const mundo = vm.createContext({
    Opitascopio: {
      app: { P: {}, E: {}, aj: { sinInstalar } },
      instalar: { deBolsillo: true, instalada: () => instalada },
      creditos: {},
    },
    navigator: { userAgent, maxTouchPoints: toques }, location: { search: '' }, URLSearchParams,
  });
  vm.runInContext(GUIA, mundo);
  return mundo.Opitascopio.guiaInstalar;
}

test('la guía de instalación reconoce cada teléfono', () => {
  const casos = [
    [`${IOS} Version/18.5 Mobile/15E148 Safari/604.1`, 'iphone'],
    [`${IOS} CriOS/140.0.0.0 Mobile/15E148 Safari/604.1`, 'iphone-chrome'],
    [`${IOS} Mobile/15E148 Instagram 300.0.0`, 'iphone-otra'],
    [`${IOS} FxiOS/140.0 Mobile/15E148 Safari/605.1.15`, 'iphone-otra'],
    [`${DROID} Chrome/140.0.0.0 Mobile Safari/537.36`, 'android'],
    [`${DROID.replace('Pixel 8', 'Pixel 8; wv')} Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36`, 'android-otra'],
    [`${DROID} SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36`, 'android-otra'],
    [`${MAC} Version/18.5 Safari/605.1.15`, 'iphone'], // un iPad se presenta como Mac, pero con pantalla táctil
  ];
  for (const [ua, esperado] of casos) assert.equal(guia(ua).caso(), esperado, ua);
  assert.equal(guia(`${MAC} Version/18.5 Safari/605.1.15`, { toques: 0 }).caso(), 'computador');
});

test('la guía no insiste a quien ya instaló o prefirió no hacerlo', () => {
  const ua = `${IOS} Version/18.5 Mobile/15E148 Safari/604.1`;
  assert.equal(guia(ua).toca(), true);
  assert.equal(guia(ua, { instalada: true }).toca(), false);
  assert.equal(guia(ua, { sinInstalar: true }).toca(), false);
});

/* ---------- entregar lo creado ---------- */

test('ninguna imagen pasa del tamaño que admite un iPhone, ni siquiera con la franja de créditos', () => {
  const mundo = vm.createContext({ Opitascopio: { app: {} }, Math });
  vm.runInContext(readFileSync(new URL('../app/entregar.js', import.meta.url), 'utf8'), mundo);
  const { escala } = mundo.Opitascopio.entregar;
  for (const [ancho, alto] of [[9000, 9000], [4096, 4096], [20000, 3000], [3000, 20000], [900, 600]]) {
    const e = escala(ancho, alto, 4096), w = Math.round(ancho * e), h = Math.round(alto * e);
    const franja = Math.max(26, Math.round(w * 0.022));
    assert.ok(w * (h + franja) <= 16777216, `${ancho} x ${alto}`);
    assert.ok(Math.max(w, h) <= 4096 && e <= 1);
  }
  assert.equal(escala(900, 600, 4096), 1); // las pequeñas no se tocan
});
