/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Crea y abre ficheros .zip en el propio teléfono, sin dependencias. Sirve para las grabaciones y las copias
   de seguridad. No comprime: casi todo son fotos, que ya vienen comprimidas. */
Opitascopio.zip = (() => {
  const MAX_ENTRADAS = 65000, MAX_BYTES = 4e9; // límites del formato .zip sencillo
  const LOCAL = 0x04034b50, INDICE = 0x02014b50, CIERRE = 0x06054b50;
  const UTF8 = 0x0800;

  const TABLA = Uint32Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });

  /** Siete tablas más, para avanzar de a ocho bytes: la suma de comprobación sale igual en mucho menos
      tiempo. */
  const OCHO = new Uint32Array(2048);
  OCHO.set(TABLA);
  for (let i = 256; i < 2048; i++) OCHO[i] = TABLA[OCHO[i - 256] & 255] ^ (OCHO[i - 256] >>> 8);

  function crc32(bytes) {
    const n = bytes.length, t = OCHO;
    let c = 0xffffffff, i = 0;
    for (; i + 8 <= n; i += 8) {
      c ^= bytes[i] | (bytes[i + 1] << 8) | (bytes[i + 2] << 16) | (bytes[i + 3] << 24);
      c = t[1792 + (c & 255)] ^ t[1536 + ((c >>> 8) & 255)] ^ t[1280 + ((c >>> 16) & 255)]
        ^ t[1024 + (c >>> 24)] ^ t[768 + bytes[i + 4]] ^ t[512 + bytes[i + 5]] ^ t[256 + bytes[i + 6]] ^ t[bytes[i + 7]];
    }
    for (; i < n; i++) c = t[(c ^ bytes[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function fechaDos(d) {
    const hora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const dia = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    return [hora, dia];
  }

  async function aBytes(cuerpo) {
    if (typeof cuerpo === 'string') return new TextEncoder().encode(cuerpo);
    if (cuerpo instanceof Uint8Array) return cuerpo;
    return new Uint8Array(cuerpo instanceof ArrayBuffer ? cuerpo : await cuerpo.arrayBuffer());
  }

  /** Los 26 bytes que se repiten en la cabecera de cada fichero y en el índice. */
  function comunes(v, desde, { crc, largo, nombre, hora, dia }) {
    v.setUint16(desde, 20, true); // versión necesaria: 2.0
    v.setUint16(desde + 2, UTF8, true);
    v.setUint16(desde + 4, 0, true); // sin comprimir
    v.setUint16(desde + 6, hora, true);
    v.setUint16(desde + 8, dia, true);
    v.setUint32(desde + 10, crc, true);
    v.setUint32(desde + 14, largo, true);
    v.setUint32(desde + 18, largo, true);
    v.setUint16(desde + 22, nombre.length, true);
  }

  /** Escribe un .zip fichero por fichero, sin tenerlos todos en la memoria. */
  class Escritor {
    constructor() {
      this.partes = [];
      this.indice = [];
      this.bytes = 0;
      this.cuando = fechaDos(new Date());
    }
    get cuantos() { return this.indice.length / 2; }

    async agregar(texto, cuerpo) {
      const nombre = new TextEncoder().encode(texto), bytes = await aBytes(cuerpo), [hora, dia] = this.cuando;
      const largo = 30 + nombre.length + bytes.length;
      if (this.bytes + largo > MAX_BYTES || this.cuantos >= MAX_ENTRADAS) {
        throw new Error('Es demasiado grande para un solo .zip');
      }
      const datos = { crc: crc32(bytes), largo: bytes.length, nombre, hora, dia };
      const cabeza = new DataView(new ArrayBuffer(30)), ficha = new DataView(new ArrayBuffer(46));
      cabeza.setUint32(0, LOCAL, true);
      comunes(cabeza, 4, datos);
      // el Blob deja que el teléfono saque los datos de la memoria
      this.partes.push(cabeza.buffer, nombre, new Blob([bytes]));
      ficha.setUint32(0, INDICE, true);
      ficha.setUint16(4, 20, true);
      comunes(ficha, 6, datos);
      ficha.setUint32(42, this.bytes, true);
      this.indice.push(ficha.buffer, nombre);
      this.bytes += largo;
    }

    terminar() {
      const largo = this.indice.reduce((s, p) => s + (p.byteLength ?? p.length), 0);
      const cierre = new DataView(new ArrayBuffer(22));
      cierre.setUint32(0, CIERRE, true);
      cierre.setUint16(8, this.cuantos, true);
      cierre.setUint16(10, this.cuantos, true);
      cierre.setUint32(12, largo, true);
      cierre.setUint32(16, this.bytes, true);
      return new Blob([...this.partes, ...this.indice, cierre.buffer], { type: 'application/zip' });
    }
  }

  /** entradas: lista, o generador con esperas, de { nombre, cuerpo }. */
  async function crear(entradas) {
    const z = new Escritor();
    for await (const { nombre, cuerpo } of entradas) await z.agregar(nombre, cuerpo);
    return z.terminar();
  }

  /* ---------- abrir ---------- */

  const vista = async (blob, desde, hasta) => new DataView(await blob.slice(desde, hasta).arrayBuffer());

  async function buscarCierre(blob) {
    const desde = Math.max(0, blob.size - 22 - 65535);
    const v = await vista(blob, desde, blob.size);
    for (let i = v.byteLength - 22; i >= 0; i--) if (v.getUint32(i, true) === CIERRE) return { v, i };
    throw new Error('Este fichero no es un .zip o está incompleto');
  }

  /** Por si alguien lo volvió a comprimir en un computador antes de devolverlo. */
  async function descomprimir(blob) {
    const flujo = blob.stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(flujo).blob();
  }

  async function sacar(blob, e) {
    const cabeza = await vista(blob, e.posicion, e.posicion + 30);
    if (cabeza.getUint32(0, true) !== LOCAL) throw new Error('El .zip está dañado');
    const desde = e.posicion + 30 + cabeza.getUint16(26, true) + cabeza.getUint16(28, true);
    const trozo = blob.slice(desde, desde + e.guardado);
    const cuerpo = e.metodo === 8 ? await descomprimir(trozo) : trozo;
    const bytes = await aBytes(cuerpo);
    if (bytes.length !== e.largo || crc32(bytes) !== e.crc) throw new Error(`Llegó dañado: ${e.nombre}`);
    return bytes;
  }

  /** Devuelve un Map de nombre a función que lee ese fichero y comprueba que llegó completo. */
  async function abrir(blob) {
    const { v, i } = await buscarCierre(blob);
    const cuantas = v.getUint16(i + 10, true);
    const largo = v.getUint32(i + 12, true), desde = v.getUint32(i + 16, true);
    const d = await vista(blob, desde, desde + largo);
    const salida = new Map();
    let p = 0;
    for (let n = 0; n < cuantas; n++) {
      if (d.getUint32(p, true) !== INDICE) throw new Error('El .zip está dañado');
      const ln = d.getUint16(p + 28, true);
      const extra = d.getUint16(p + 30, true), nota = d.getUint16(p + 32, true);
      const nombre = new TextDecoder().decode(new Uint8Array(d.buffer, p + 46, ln));
      const e = {
        nombre,
        metodo: d.getUint16(p + 10, true),
        crc: d.getUint32(p + 16, true),
        guardado: d.getUint32(p + 20, true),
        largo: d.getUint32(p + 24, true),
        posicion: d.getUint32(p + 42, true),
      };
      if (!nombre.endsWith('/')) salida.set(nombre, () => sacar(blob, e));
      p += 46 + ln + extra + nota;
    }
    return salida;
  }

  return { Escritor, crear, abrir, crc32 };
})();
