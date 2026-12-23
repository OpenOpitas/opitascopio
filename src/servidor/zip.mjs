// Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
// Crea archivos .zip sin dependencias.
import { deflateRawSync } from 'node:zlib';

const TABLA = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(datos) {
  let c = 0xffffffff;
  for (const b of datos) c = TABLA[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function fechaDos(d) {
  const hora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const dia = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return [hora, dia];
}

/** entradas: [{ nombre, datos: Buffer, ejecutable }]. Los nombres usan «/» como separador. */
export function crearZip(entradas) {
  const partes = [], indice = [];
  const [hora, dia] = fechaDos(new Date());
  let posicion = 0;
  for (const { nombre, datos, ejecutable = false } of entradas) {
    const n = Buffer.from(nombre, 'utf8');
    const yaComprimido = /\.(jpg|png|zip)$/.test(nombre); // volver a comprimirlos tarda y no ahorra nada
    const comprimido = yaComprimido ? datos : deflateRawSync(datos, { level: 9 });
    const usar = comprimido.length < datos.length;
    const cuerpo = usar ? comprimido : datos;

    const comun = Buffer.alloc(26);
    comun.writeUInt16LE(20, 0); // versión necesaria: 2.0
    comun.writeUInt16LE(0x0800, 2); // nombres en UTF-8
    comun.writeUInt16LE(usar ? 8 : 0, 4);
    comun.writeUInt16LE(hora, 6);
    comun.writeUInt16LE(dia, 8);
    comun.writeUInt32LE(crc32(datos), 10);
    comun.writeUInt32LE(cuerpo.length, 14);
    comun.writeUInt32LE(datos.length, 18);
    comun.writeUInt16LE(n.length, 22);

    const local = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), comun, n]);
    partes.push(local, cuerpo);

    const final = Buffer.alloc(14);
    const permisos = ejecutable ? 0o100755 : 0o100644; // en Mac permite abrir el lanzador con doble clic
    final.writeUInt32LE((permisos << 16) >>> 0, 6);
    final.writeUInt32LE(posicion, 10);
    indice.push(Buffer.concat([Buffer.from('PK\x01\x02', 'latin1'), Buffer.from([20, 3]), comun, final, n]));
    posicion += local.length + cuerpo.length;
  }
  const directorio = Buffer.concat(indice);
  const cierre = Buffer.alloc(22);
  cierre.write('PK\x05\x06', 0, 'latin1');
  cierre.writeUInt16LE(entradas.length, 8);
  cierre.writeUInt16LE(entradas.length, 10);
  cierre.writeUInt32LE(directorio.length, 12);
  cierre.writeUInt32LE(posicion, 16);
  return Buffer.concat([...partes, directorio, cierre]);
}
