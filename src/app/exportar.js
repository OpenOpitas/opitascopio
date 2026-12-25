/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* La lámina unida, a tamaño real y sin perder nada, en un fichero que abren otros programas.
   Un lienzo de cientos de fotos no cabe en la memoria de un teléfono, así que se escribe por partes:
   - TIFF por cuadros y con varios tamaños (piramidal), como los de los escáneres de láminas. Lo leen QuPath,
     OpenSlide, ImageJ con Bio-Formats y libvips.
   - PNG normal, línea por línea.
   Los dos comprimen sin pérdida con lo que ya trae el navegador. */
Opitascopio.exportar = (() => {
  const { comprimir, aRgb, T } = Opitascopio.taller, Ob = Opitascopio.obreros, { lz } = Opitascopio.app;
  const LIMITE = 4e9; // un TIFF normal no puede pasar de aquí

  /** Hace falta que el navegador sepa comprimir: iPhone desde iOS 16.4 y cualquier Chrome reciente. */
  const sePuede = () => typeof CompressionStream === 'function';

  /* ---------- TIFF ---------- */

  const CORTO = 3, LARGO = 4, RAZON = 5, TEXTO = 2;

  /** Junta los datos y las fichas de cada tamaño. Lo que pesa va en trozos sueltos, que el navegador puede
      dejar en el disco. */
  class Tiff {
    constructor() {
      this.partes = [new Uint8Array(8)];
      this.bytes = 8;
      this.fichas = [];
    }
    agregar(b) {
      const donde = this.bytes;
      this.partes.push(b instanceof Blob ? b : new Blob([b]));
      this.bytes += b.size ?? b.byteLength;
      if (this.bytes % 2) { // cada dato empieza en un número par
        this.partes.push(new Uint8Array(1));
        this.bytes++;
      }
      return donde;
    }

    /** campos: [etiqueta, tipo, valores]. Los valores que no caben en la ficha van aparte. */
    ficha(campos) {
      const listos = campos.sort((a, b) => a[0] - b[0]).map(([etiqueta, tipo, valores]) => {
        const cada = { [CORTO]: 2, [LARGO]: 4, [RAZON]: 8, [TEXTO]: 1 }[tipo];
        const b = new DataView(new ArrayBuffer(valores.length * cada));
        valores.forEach((v, i) => {
          if (tipo === CORTO) b.setUint16(i * 2, v, true);
          else if (tipo === LARGO) b.setUint32(i * 4, v, true);
          else if (tipo === RAZON) {
            b.setUint32(i * 8, Math.round(v * 1000), true);
            b.setUint32(i * 8 + 4, 1000, true);
          } else b.setUint8(i, v);
        });
        return { etiqueta, tipo, n: valores.length, b };
      });
      for (const c of listos) if (c.b.byteLength > 4) c.donde = this.agregar(new Uint8Array(c.b.buffer));
      const v = new DataView(new ArrayBuffer(2 + listos.length * 12 + 4));
      v.setUint16(0, listos.length, true);
      listos.forEach((c, i) => {
        const o = 2 + i * 12;
        v.setUint16(o, c.etiqueta, true);
        v.setUint16(o + 2, c.tipo, true);
        v.setUint32(o + 4, c.n, true);
        if (c.donde != null) v.setUint32(o + 8, c.donde, true);
        else for (let k = 0; k < c.b.byteLength; k++) v.setUint8(o + 8 + k, c.b.getUint8(k));
      });
      this.fichas.push(v);
    }

    terminar() {
      const inicio = this.partes[0], cabeza = new DataView(inicio.buffer), lugares = [];
      for (const f of this.fichas) {
        lugares.push(this.bytes);
        this.bytes += f.byteLength + (f.byteLength % 2);
      }
      this.fichas.forEach((f, i) => {
        f.setUint32(f.byteLength - 4, lugares[i + 1] ?? 0, true);
        this.partes.push(f.buffer);
        if (f.byteLength % 2) this.partes.push(new Uint8Array(1));
      });
      cabeza.setUint16(0, 0x4949, false); // «II»: los números empiezan por la parte pequeña
      cabeza.setUint16(2, 42, true);
      cabeza.setUint32(4, lugares[0], true);
      return new Blob(this.partes, { type: 'image/tiff' });
    }
  }

  /** Los tamaños del fichero, cada uno la mitad del anterior, hasta que quepa en un cuadro. */
  function tamanos(ancho, alto) {
    const L = [];
    for (let w = ancho, h = alto; ; w = Math.ceil(w / 2), h = Math.ceil(h / 2)) {
      const cols = Math.ceil(w / T), filas = Math.ceil(h / T);
      const n = cols * filas;
      L.push({ w, h, cols, filas, donde: new Array(n), cuanto: new Array(n), arriba: new Map() });
      if (cols * filas === 1) return L;
    }
  }

  /** lienzo: una Piramide. marco: [izquierda, arriba, derecha, abajo]. upp: micras por píxel. */
  async function tiff(lienzo, { marco, upp, firma, avance = () => {}, sigue = () => true }) {
    // los cuadros a tamaño real se copian píxel por píxel: el borde del fichero cae donde empieza el primero
    const x0 = Math.floor(marco[0] / T), y0 = Math.floor(marco[1] / T), t = new Tiff();
    const L = tamanos(Math.ceil(marco[2]) - x0 * T, Math.ceil(marco[3]) - y0 * T);
    const blanco = await comprimir(aRgb(new Uint8ClampedArray(T * T * 4), T, T, true));
    let vacio = null, hechos = 0;

    /** Anota un cuadro terminado y le pasa su mitad al que lo contiene en el tamaño siguiente. */
    const anotar = async (n, i, j, q) => {
      const { cols, donde, cuanto } = L[n], k = j * cols + i;
      donde[k] = q ? t.agregar(q.bytes) : (vacio ??= t.agregar(blanco)); // los vacíos comparten el mismo dato
      cuanto[k] = (q?.bytes ?? blanco).byteLength;
      if (t.bytes > LIMITE) throw new Error('Es demasiado grande para un solo TIFF');
      const sig = L[n + 1];
      if (!sig) return;
      const a = i >> 1, b = j >> 1, nombre = `${a},${b}`, M = T / 2;
      const hijos = Math.min(2, cols - a * 2) * Math.min(2, L[n].filas - b * 2);
      const p = sig.arriba.get(nombre) ?? { faltan: hijos, pixeles: null };
      sig.arriba.set(nombre, p);
      if (q) {
        p.pixeles ??= new Uint8ClampedArray(T * T * 4);
        for (let y = 0; y < M; y++) {
          const linea = q.mitad.subarray(y * M * 4, (y + 1) * M * 4);
          p.pixeles.set(linea, (((j & 1) * M + y) * T + (i & 1) * M) * 4);
        }
      }
      if (--p.faltan) return;
      sig.arriba.delete(nombre);
      const como = p.pixeles && { pasar: [p.pixeles.buffer], pronto: true };
      await anotar(n + 1, a, b, p.pixeles && await Ob.hacer('paraTiff', { pixeles: p.pixeles }, como));
    };

    const { cols, filas } = L[0];
    const pedidos = Array.from({ length: cols * filas }, (_, k) => [k % cols, Math.floor(k / cols)]);
    await enOrden(pedidos, Ob.cuantos() * 2, async ([i, j]) => {
      const k = `${x0 + i},${y0 + j}`, png = lienzo.hay[0].has(k) ? await lienzo.leer(0, k) : null;
      return { i, j, q: png && await Ob.hacer('paraTiff', { png }) };
    }, async ({ i, j, q }) => {
      if (!sigue()) throw Object.assign(new Error('Cancelado'), { cancelada: true });
      await anotar(0, i, j, q);
      avance(++hechos / pedidos.length);
    });

    L.forEach(({ w, h, donde, cuanto }, n) => {
      const ppc = 1e4 / (upp * 2 ** n);
      t.ficha([
        [254, LARGO, [n ? 1 : 0]], // 1: es una versión reducida de la primera
        [256, LARGO, [w]], [257, LARGO, [h]], [258, CORTO, [8, 8, 8]], [277, CORTO, [3]],
        [259, CORTO, [8]], [317, CORTO, [2]], // comprimido sin pérdida, y como diferencias con el de la izquierda
        [262, CORTO, [2]], [284, CORTO, [1]], // RGB, los tres colores juntos
        [270, TEXTO, [...new TextEncoder().encode(firma), 0]],
        [282, RAZON, [ppc]], [283, RAZON, [ppc]], [296, CORTO, [3]], // píxeles por centímetro
        [322, LARGO, [T]], [323, LARGO, [T]], [324, LARGO, donde], [325, LARGO, cuanto],
      ]);
    });
    return t.terminar();
  }

  /** Hace varios a la vez, pero los entrega en orden. */
  async function enOrden(L, aLaVez, hacer, entregar) {
    const cola = [];
    let i = 0;
    while (i < L.length || cola.length) {
      while (i < L.length && cola.length < aLaVez) {
        const p = hacer(L[i++]);
        p.catch(() => {}); // el fallo se atiende cuando le toque su turno
        cola.push(p);
      }
      await entregar(await cola.shift());
    }
  }

  /* ---------- PNG ---------- */

  const { crc32 } = Opitascopio.zip;
  function trozo(nombre, datos) {
    const b = new Uint8Array(12 + datos.length), v = new DataView(b.buffer);
    v.setUint32(0, datos.length);
    for (let i = 0; i < 4; i++) b[4 + i] = nombre.charCodeAt(i);
    b.set(datos, 8);
    v.setUint32(8 + datos.length, crc32(b.subarray(4, 8 + datos.length)));
    return b;
  }

  /** Una imagen del tamaño que sea. Solo se tiene en la memoria una fila de cuadros a la vez. */
  async function png(lienzo, { marco, upp, firma, avance = () => {}, sigue = () => true }) {
    const X0 = Math.floor(marco[0]), Y0 = Math.floor(marco[1]);
    const w = Math.ceil(marco[2]) - X0, h = Math.ceil(marco[3]) - Y0;
    const W = w * 3 + 1; // cada línea empieza con un número que dice cómo viene escrita
    const ihdr = new DataView(new ArrayBuffer(13)), fisico = new DataView(new ArrayBuffer(9));
    ihdr.setUint32(0, w);
    ihdr.setUint32(4, h);
    ihdr.setUint8(8, 8); // ocho bits por color
    ihdr.setUint8(9, 2); // RGB
    const porMetro = Math.round(1e6 / upp);
    fisico.setUint32(0, porMetro);
    fisico.setUint32(4, porMetro);
    fisico.setUint8(8, 1);
    const partes = [
      Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), trozo('IHDR', new Uint8Array(ihdr.buffer)),
      trozo('pHYs', new Uint8Array(fisico.buffer)),
      trozo('tEXt', new TextEncoder().encode(`Software\0${firma}`)),
    ];
    const c = new CompressionStream('deflate'), entra = c.writable.getWriter(), sale = c.readable.getReader();
    const juntar = (async () => {
      for (let q = await sale.read(); !q.done; q = await sale.read()) {
        partes.push(new Blob([trozo('IDAT', q.value)]));
      }
    })();
    juntar.catch(() => {}); // si se cancela, el aviso lo da quien llamó
    const cv = lz(T), k = cv.getContext('2d', { willReadFrequently: true });
    for (let j = Math.floor(Y0 / T); j * T < Y0 + h; j++) {
      const a = Math.max(j * T, Y0), alto = Math.min((j + 1) * T, Y0 + h) - a;
      const franja = new Uint8Array(W * alto).fill(255);
      for (let y = 0; y < alto; y++) franja[y * W] = 1; // 1: cada valor es la diferencia con el de su izquierda
      for (let i = Math.floor(X0 / T); i * T < X0 + w; i++) {
        const im = lienzo.hay[0].has(`${i},${j}`) ? await lienzo.abrir(0, `${i},${j}`) : null;
        if (!im) continue;
        k.globalCompositeOperation = 'copy';
        k.drawImage(im, 0, 0);
        im.close();
        const rgb = aRgb(k.getImageData(0, a - j * T, T, alto).data, T, alto, false);
        const desde = Math.max(0, X0 - i * T), hasta = Math.min(T, X0 + w - i * T);
        for (let y = 0; y < alto; y++) {
          const linea = rgb.subarray((y * T + desde) * 3, (y * T + hasta) * 3);
          franja.set(linea, y * W + 1 + (i * T + desde - X0) * 3);
        }
      }
      for (let y = 0; y < alto; y++) {
        const o = y * W + 1;
        for (let d = o + w * 3 - 1; d >= o + 3; d--) franja[d] -= franja[d - 3];
      }
      if (!sigue()) {
        entra.abort().catch(() => {});
        throw Object.assign(new Error('Cancelado'), { cancelada: true });
      }
      await entra.write(franja);
      avance((a + alto - Y0) / h);
    }
    await entra.close();
    await juntar;
    cv.width = 0;
    partes.push(trozo('IEND', new Uint8Array(0)));
    return new Blob(partes, { type: 'image/png' });
  }

  return { tiff, png, sePuede };
})();
