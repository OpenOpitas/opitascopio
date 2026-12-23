// Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
// Crea un certificado propio para servir la app por https dentro de tu red.
// El navegador del teléfono solo entrega la cámara a páginas https.
// Sin dependencias: arma el certificado X.509 a mano con node:crypto.
import { generateKeyPairSync, randomBytes, sign, X509Certificate } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const DIAS = 180;

/* ---------- DER: cada dato va como tipo, longitud y contenido ---------- */

function longitud(n) {
  if (n < 128) return Buffer.from([n]);
  const bytes = [];
  for (let x = n; x > 0; x >>= 8) bytes.unshift(x & 255);
  return Buffer.from([128 | bytes.length, ...bytes]);
}

function der(tipo, ...partes) {
  const contenido = Buffer.concat(partes);
  return Buffer.concat([Buffer.from([tipo]), longitud(contenido.length), contenido]);
}

const secuencia = (...partes) => der(0x30, ...partes);
const entero = bytes => der(0x02, bytes);
const texto = t => der(0x0c, Buffer.from(t, 'utf8'));
const bits = contenido => der(0x03, Buffer.from([0]), contenido);

function oid(numeros) {
  const [a, b, ...resto] = numeros.split('.').map(Number);
  const bytes = [a * 40 + b];
  for (const n of resto) {
    const grupo = [n & 127];
    for (let x = Math.floor(n / 128); x > 0; x = Math.floor(x / 128)) grupo.unshift(128 | (x & 127));
    bytes.push(...grupo);
  }
  return der(0x06, Buffer.from(bytes));
}

const fecha = d => der(0x17, Buffer.from(d.toISOString().replace(/[-:T]/g, '').slice(2, 14) + 'Z'));

function extension(id, valor, critica = false) {
  const marca = critica ? [der(0x01, Buffer.from([255]))] : [];
  return secuencia(oid(id), ...marca, der(0x04, valor));
}

/* ---------- certificado ---------- */

export function crearCertificado(ips, nombre = 'Opitascopio en tu red') {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const algoritmo = secuencia(oid('1.2.840.10045.4.3.2')); // ECDSA con SHA-256
  const titular = secuencia(der(0x31, secuencia(oid('2.5.4.3'), texto(nombre))));
  const serie = randomBytes(16);
  serie[0] = (serie[0] & 127) | 1; // positivo y distinto de cero
  const ahora = Date.now();
  const alternativos = secuencia(
    der(0x82, Buffer.from('localhost')),
    ...ips.map(ip => der(0x87, Buffer.from(ip.split('.').map(Number)))),
  );
  const extensiones = secuencia(
    extension('2.5.29.19', secuencia(), true), // no es una autoridad: solo sirve para esta página
    extension('2.5.29.15', Buffer.from([3, 2, 7, 128]), true), // firma digital
    extension('2.5.29.37', secuencia(oid('1.3.6.1.5.5.7.3.1'))), // servidor web
    extension('2.5.29.17', alternativos),
  );
  const cuerpo = secuencia(
    der(0xa0, entero(Buffer.from([2]))),
    entero(serie),
    algoritmo,
    titular,
    secuencia(fecha(new Date(ahora - 864e5)), fecha(new Date(ahora + DIAS * 864e5))),
    titular,
    publicKey.export({ type: 'spki', format: 'der' }),
    der(0xa3, extensiones),
  );
  const completo = secuencia(cuerpo, algoritmo, bits(sign('sha256', cuerpo, privateKey)));
  const lineas = completo.toString('base64').match(/.{1,64}/g).join('\n');
  return {
    cert: `-----BEGIN CERTIFICATE-----\n${lineas}\n-----END CERTIFICATE-----\n`,
    key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
  };
}

/** Reutiliza el certificado guardado mientras sirva para estas direcciones y no esté por vencer. */
export function obtenerCertificado(carpeta, ips) {
  const rutas = { cert: join(carpeta, 'certificado.pem'), key: join(carpeta, 'clave.pem') };
  if (existsSync(rutas.cert) && existsSync(rutas.key)) {
    const cert = readFileSync(rutas.cert, 'utf8');
    const datos = new X509Certificate(cert);
    const vigente = Date.parse(datos.validTo) > Date.now() + 2 * 864e5;
    if (vigente && ips.every(ip => datos.checkIP(ip))) return { cert, key: readFileSync(rutas.key, 'utf8') };
  }
  const nuevo = crearCertificado(ips);
  mkdirSync(carpeta, { recursive: true });
  writeFileSync(rutas.cert, nuevo.cert);
  writeFileSync(rutas.key, nuevo.key, { mode: 0o600 });
  return nuevo;
}
