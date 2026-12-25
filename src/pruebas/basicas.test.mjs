// Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
// Lo que debe cumplirse siempre: código que se puede leer, créditos en su sitio, nada privado y un servidor sano.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { crearCertificado } from '../servidor/certificado.mjs';
import { crearLector, crearReceptor, esteEquipo, obtenerCodigo } from '../servidor/mediciones.mjs';
import { qrEnSvg } from '../servidor/qr.mjs';
import { crearZip } from '../servidor/zip.mjs';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const FUERA = /^(\.git|node_modules|mediciones|paquetes|src\/\.local|herramientas\/equipo\.json)(\/|$)|^opitascopio\.html$|\/_/;

function recorrer(carpeta = RAIZ) {
  return readdirSync(carpeta, { withFileTypes: true }).flatMap(e => {
    const ruta = join(carpeta, e.name), corta = relative(RAIZ, ruta).split(sep).join('/');
    if (FUERA.test(corta)) return [];
    return e.isDirectory() ? recorrer(ruta) : [corta];
  });
}

const TODOS = recorrer();
const leer = ruta => readFileSync(join(RAIZ, ruta), 'utf8');
const CODIGO = TODOS.filter(r => /\.(js|mjs|css|html|py|bat|command)$/.test(r));

test('el JavaScript clásico se puede leer', () => {
  for (const ruta of TODOS.filter(r => r.endsWith('.js'))) {
    assert.doesNotThrow(() => new vm.Script(leer(ruta), { filename: ruta }));
  }
});

test('las páginas solo cargan ficheros que existen', () => {
  for (const pagina of TODOS.filter(r => r.endsWith('.html'))) {
    const base = new URL(pagina, 'http://x/');
    for (const [, destino] of leer(pagina).matchAll(/<(?:script src|link[^>]* href)="([^":#]+)"/g)) {
      const ruta = decodeURIComponent(new URL(destino, base).pathname.slice(1));
      assert.ok(TODOS.includes(ruta), `${pagina} pide ${ruta}, que no existe`);
    }
  }
});

test('sin internet se guarda exactamente lo que pide la app', () => {
  const [, lista] = leer('src/sw.js').match(/const FICHEROS = \[([\s\S]*?)\];/);
  const guardados = [...lista.matchAll(/'([^']+)'/g)].map(m => m[1]).filter(f => f !== './');
  const pedidos = [...leer('src/index.html').matchAll(/<(?:script src|link[^>]* href)="([^":#]+)"/g)].map(m => m[1]);
  const iconos = JSON.parse(leer('src/app.webmanifest')).icons.map(i => i.src);
  // no los pide la página, sino app/obreros.js y app/sesion.js
  const aparte = ['app/obrero.js', ...TODOS.filter(r => r.startsWith('src/app/ejemplos/')).map(r => r.slice(4))];
  assert.deepEqual([...new Set(guardados)].sort(), [...new Set([...pedidos, ...iconos, ...aparte])].sort());
});

test('nada cierra una etiqueta script antes de tiempo al juntar la app en un solo HTML', () => {
  for (const [, ruta] of leer('src/index.html').matchAll(/<script src="([^"]+)"/g)) {
    assert.doesNotMatch(leer('src/' + ruta), /<\/script/i, ruta);
  }
});

test('un solo HTML lleva dentro el código de los obreros y las imágenes', () => {
  const [, listo] = spawnSync(process.execPath, [join(RAIZ, 'src/empaquetar.mjs')], { encoding: 'utf8' }).output;
  assert.match(listo, /opitascopio\.html/);
  const html = readFileSync(join(RAIZ, 'opitascopio.html'), 'utf8');
  for (const [, texto] of html.matchAll(/<script data-f="[^"]+">\n([\s\S]*?)<\/script>/g)) {
    assert.doesNotThrow(() => new vm.Script(texto));
  }
  for (const pieza of ['nucleo/union.js', 'app/taller.js', 'app/obrero.js']) assert.ok(html.includes(`data-f="${pieza}"`), pieza);
  assert.ok(!html.includes("'app/ejemplos/"), 'las miniaturas de ejemplo tienen que ir dentro');
});

test('cada fichero de código lleva la licencia y el crédito a OpenOpitas', () => {
  for (const ruta of CODIGO) {
    const inicio = leer(ruta).slice(0, 400);
    assert.match(inicio, /OpenOpitas y colaboradores\. SPDX-License-Identifier: Apache-2\.0/, ruta);
  }
  assert.match(leer('NOTICE'), /OpenOpitas/);
  assert.match(leer('LICENSE'), /Apache License\s+Version 2\.0/);
});

test('la versión es la misma en todas partes', () => {
  const { version } = JSON.parse(leer('package.json'));
  assert.match(leer('src/app/creditos.js'), new RegExp(`version: '${version}'`));
  assert.match(leer('CITATION.cff'), new RegExp(`^version: ${version}$`, 'm'));
  assert.match(leer('CHANGELOG.md'), new RegExp(`^## ${version}`, 'm'));
});

test('no hay rutas de un computador, correos ni direcciones de red privadas', () => {
  const privado = /[A-Z]:\\+Users\\|\/(?:Users|home)\/[a-z]|[\w.+-]+@[\w-]+\.(?:com|org|net|co|es)\b|\b192\.168\.\d+\.\d+/i;
  for (const ruta of TODOS.filter(r => !/\.(png|jpg)$/.test(r) && r !== 'LICENSE' && r !== 'src/pruebas/basicas.test.mjs')) {
    assert.doesNotMatch(leer(ruta), privado, ruta);
  }
});

test('la app no llama a ningún servidor de fuera', () => {
  for (const ruta of TODOS.filter(r => /^src\/(app|nucleo|simulador)\/.*\.js$/.test(r))) {
    assert.doesNotMatch(leer(ruta), /(?:fetch|import|WebSocket|sendBeacon|EventSource)\(\s*['"`]https?:/, ruta);
  }
});

test('el certificado propio es válido para las direcciones pedidas', () => {
  const { cert } = crearCertificado(['10.0.0.7']);
  const c = new X509Certificate(cert);
  assert.match(c.subjectAltName, /10\.0\.0\.7/);
  assert.match(c.subjectAltName, /localhost/);
  assert.ok(c.verify(c.publicKey));
  assert.ok(new Date(c.validTo) > new Date());
});

test('el código QR y el .zip se crean', () => {
  assert.match(qrEnSvg('https://10.0.0.7:5191/#0123456789'), /^<svg[\s\S]*<\/svg>$/);
  const zip = crearZip([{ nombre: 'hola.txt', datos: Buffer.from('hola') }]);
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50);
});

test('una página ajena no puede hacerse pasar por este equipo', async () => {
  const servidor = createServer((pedido, respuesta) => respuesta.end(String(esteEquipo(pedido))));
  await new Promise(ok => servidor.listen(0, '127.0.0.1', ok));
  const { port } = servidor.address();
  const preguntar = headers => new Promise((ok, mal) => {
    request({ host: '127.0.0.1', port, headers }, async r => {
      let texto = '';
      for await (const trozo of r) texto += trozo;
      ok(texto);
    }).on('error', mal).end();
  });
  try {
    assert.equal(await preguntar({ host: `localhost:${port}` }), 'true');
    assert.equal(await preguntar({ host: '127.0.0.1' }), 'true');
    assert.equal(await preguntar({ host: 'atacante.example' }), 'false');
    assert.equal(await preguntar({ host: 'localhost.atacante.example' }), 'false');
    assert.equal(await preguntar({ host: 'localhost', 'x-forwarded-for': '10.0.0.9' }), 'false');
  } finally {
    servidor.close();
    servidor.closeAllConnections();
  }
});

test('solo recibe grabaciones de quien tiene el código, y no reemplaza nada', async () => {
  const carpeta = mkdtempSync(join(tmpdir(), 'opitascopio-'));
  const codigo = obtenerCodigo(carpeta);
  assert.equal(obtenerCodigo(carpeta), codigo, 'el código debe ser el mismo al volver a abrir');
  const recibir = crearReceptor({ carpeta, codigo, avisar: () => {} }), entregar = crearLector({ carpeta });
  const servidor = createServer(async (pedido, respuesta) => {
    if (await entregar(pedido, respuesta, pedido.url)) return;
    if (await recibir(pedido, respuesta, pedido.url)) return;
    respuesta.writeHead(404).end();
  });
  await new Promise(ok => servidor.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${servidor.address().port}/mediciones/prueba-1`;
  const mandar = (nombre, clave, cuerpo) => fetch(`${base}/${nombre}`, {
    method: 'POST',
    headers: { 'x-codigo': clave },
    body: cuerpo,
  });
  try {
    assert.equal((await mandar('sesion.json', '0000000000', '{}')).status, 403);
    assert.ok((await mandar('sesion.json', codigo, '{"a":1}')).ok);
    await mandar('sesion.json', codigo, '{"a":2}');
    assert.equal(await (await fetch(`${base}/sesion.json`)).text(), '{"a":1}');
    assert.equal((await mandar('..%2Ffuera.json', codigo, '{}')).ok, false, 'no se puede salir de la carpeta');
    assert.deepEqual(readdirSync(carpeta).sort(), ['codigo.txt', 'prueba-1']);
  } finally {
    servidor.close();
    servidor.closeAllConnections();
    rmSync(carpeta, { recursive: true, force: true });
  }
});

test('las personas que muestra la app son las mismas de AUTORES.md, con los mismos enlaces', () => {
  const mundo = vm.createContext({ Opitascopio: {} });
  vm.runInContext(leer('src/app/creditos.js'), mundo);
  const filas = leer('AUTORES.md').split('\n');
  for (const { nombre, aporte, enlaces = {} } of mundo.Opitascopio.creditos.personas) {
    const fila = filas.find(q => q.startsWith(`| ${nombre} |`));
    assert.ok(fila?.includes(aporte), nombre);
    for (const url of Object.values(enlaces)) assert.ok(fila.includes(url), url);
  }
});

test('los flujos de GitHub no llevan órdenes que rompan su formato', () => {
  for (const ruta of TODOS.filter(r => /^\.github\/workflows\/.*\.yml$/.test(r))) {
    for (const [, orden] of leer(ruta).matchAll(/^\s*- run: (?!\|)(.+)$/gm)) {
      assert.doesNotMatch(orden, /: | #/, `${ruta}: con dos puntos o almohadilla, usar «run: |»`);
    }
  }
});
