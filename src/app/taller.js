/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Los trabajos pesados con las fotos: abrirlas, enderezarlas, medirlas y armar los cuadros del lienzo unido.
   No sabe nada de la página: corre igual en un obrero aparte (obrero.js) o aquí mismo, y da lo mismo bit a
   bit. */
Opitascopio.taller = (() => {
  const U = Opitascopio.union, { esPlana, enderezarColor } = Opitascopio.lente;
  const F = U.F, T = 512, M = T / 2; // lado de una foto, de un cuadro del lienzo y de su mitad
  const CHICA = 128; // lado de la foto en miniatura

  /** Memoria corta: al llenarse suelta lo que lleva más tiempo sin usarse. */
  class Reciente {
    constructor(tope) {
      this.tope = tope;
      this.m = new Map();
    }
    get(k) {
      const v = this.m.get(k);
      if (v === undefined) return undefined;
      this.m.delete(k);
      this.m.set(k, v);
      return v;
    }
    set(k, v) {
      this.m.set(k, v);
      if (this.m.size > this.tope) this.m.delete(this.m.keys().next().value);
    }
    clear() { this.m.clear(); }
  }

  const enPagina = typeof document !== 'undefined';
  function lienzo(lado) {
    if (!enPagina) return new OffscreenCanvas(lado, lado);
    const c = document.createElement('canvas');
    c.width = c.height = lado;
    return c;
  }
  const aPng = c => (c.convertToBlob ? c.convertToBlob({ type: 'image/png' }) : new Promise((ok, mal) => {
    c.toBlob(b => (b ? ok(b) : mal(new Error('No hubo memoria para este cuadro'))), 'image/png');
  }));

  const aJpeg = c => (c.convertToBlob ? c.convertToBlob({ type: 'image/jpeg', quality: 0.82 })
    : new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.82)));

  /** Un cuadro a la mitad: promedia de cuatro en cuatro, sin contar lo que nadie fotografió. */
  function aLaMitad(p) {
    const o = new Uint8ClampedArray(M * M * 4), fila = T * 4;
    for (let y = 0, d = 0; y < M; y++) {
      for (let x = 0, a = y * 2 * fila; x < M; x++, a += 8, d += 4) {
        const b = a + fila, n = (p[a + 3] + p[a + 7] + p[b + 3] + p[b + 7]) / 255;
        if (!n) continue;
        for (let c = 0; c < 3; c++) o[d + c] = (p[a + c] + p[a + 4 + c] + p[b + c] + p[b + 4 + c]) / n;
        o[d + 3] = 255;
      }
    }
    return o;
  }

  /** Comprime con zlib, sin pérdida: es la compresión que usan TIFF y PNG. */
  async function comprimir(bytes) {
    const flujo = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
    return new Uint8Array(await new Response(flujo).arrayBuffer());
  }

  /** De RGBA a RGB sobre blanco. Con «resta», cada valor queda como la diferencia con el de su izquierda:
      comprime mucho mejor y se deshace exacto. */
  function aRgb(p, w, h, resta) {
    const o = new Uint8Array(w * h * 3);
    for (let i = 0, d = 0; i < p.length; i += 4, d += 3) {
      const hay = p[i + 3];
      o[d] = hay ? p[i] : 255;
      o[d + 1] = hay ? p[i + 1] : 255;
      o[d + 2] = hay ? p[i + 2] : 255;
    }
    if (!resta) return o;
    for (let y = 0; y < h; y++) {
      for (let d = (y + 1) * w * 3 - 1, fin = y * w * 3 + 3; d >= fin; d--) o[d] -= o[d - 3];
    }
    return o;
  }

  class Taller {
    /** leer(lamina, foto): devuelve la foto comprimida, o null si no está. */
    constructor(leer, { abiertas = 10, grises = 40 } = {}) {
      this.leer = leer;
      this.abiertas = new Reciente(abiertas); // ya descomprimidas; cada una ocupa 1,6 MB
      this.grises = new Reciente(grises); // 0,4 MB cada una
      this.obra = null;
    }

    /** Hace un trabajo por su nombre. Devuelve { salida, pasar }: pasar es lo que se entrega sin copiar. */
    hacer(tarea, datos) {
      if (!Taller.TAREAS.includes(tarea)) throw new Error(`No sé hacer «${tarea}»`);
      return this[tarea](datos);
    }

    /* ---------- píxeles ---------- */

    leerPixeles(im) {
      this.lectura ??= lienzo(F).getContext('2d', { willReadFrequently: true });
      this.lectura.globalCompositeOperation = 'copy';
      this.lectura.drawImage(im, 0, 0, F, F);
      return this.lectura.getImageData(0, 0, F, F).data;
    }

    async pixeles(lam, id) {
      const k = `${lam}/${id}`, ya = this.abiertas.get(k);
      if (ya) return ya;
      const b = await this.leer(lam, id), im = b && await createImageBitmap(b).catch(() => null);
      if (!im) return null;
      const p = this.leerPixeles(im);
      im.close();
      this.abiertas.set(k, p);
      return p;
    }

    async gris(lam, id, chicas = null) {
      const k = `${lam}/${id}`, ya = this.grises.get(k);
      if (ya && !chicas) return ya;
      const p = await this.pixeles(lam, id);
      if (!p) return null;
      const { gris, chica } = U.reducir(p);
      this.grises.set(k, gris);
      if (chicas) chicas.push(chica);
      return gris;
    }

    /** La foto sin la deformación del lente, lista para dibujar. im: si ya está abierta. conMini: además, la
        misma en muy pequeño y comprimida, para ver el lienzo de lejos sin abrir las fotos enteras. */
    async enderezar({ lam, id, im = null, forma, conMini = false, soloMini = false }) {
      const b = im ? null : await this.leer(lam, id);
      let foto = im ?? (b && await createImageBitmap(b).catch(() => null));
      if (!foto) return { salida: { im: null, mini: null } };
      if (!esPlana(forma)) {
        this.recta ??= new Uint8ClampedArray(F * F * 4);
        const p = enderezarColor(this.leerPixeles(foto), F, forma, this.recta);
        foto.close();
        foto = await createImageBitmap(new ImageData(p, F, F));
      }
      const mini = conMini || soloMini ? await this.enMiniatura(foto) : null;
      if (!soloMini) return { salida: { im: foto, mini }, pasar: [foto] };
      foto.close();
      return { salida: { im: null, mini } };
    }

    async enMiniatura(foto) {
      this.chica ??= lienzo(CHICA);
      const c = this.chica.getContext('2d');
      c.imageSmoothingQuality = 'high';
      c.globalCompositeOperation = 'copy';
      c.drawImage(foto, 0, 0, CHICA, CHICA);
      return new Uint8Array(await (await aJpeg(this.chica)).arrayBuffer());
    }

    /* ---------- medir ---------- */

    /** Busca puntos iguales en unas parejas de fotos. pares: [número de pareja, i, j]. ids: el de cada foto.
        suyas: fotos de las que además se pide el color reducido: tres listas, una por color, con todas seguidas.
        Cada punto son seis números corridos. */
    async medir({ lam, ids, ms, pares, alcance, suyas = [] }) {
      const chicas = [], puntos = [], ilegibles = [];
      for (const i of suyas) if (!await this.gris(lam, ids[i], chicas)) ilegibles.push(i);
      for (const [n, i, j] of pares) {
        const a = await this.gris(lam, ids[i]), b = await this.gris(lam, ids[j]);
        if (!a || !b) continue;
        for (const p of U.puntosDePar(i, j, ms, { [i]: a, [j]: b }, alcance)) {
          puntos.push(n, p.px, p.py, p.qx, p.qy, p.v);
        }
      }
      const colores = [0, 1, 2].map(ch => U.empacarColor(chicas, ch));
      const salida = { puntos: Float64Array.from(puntos), colores, ilegibles };
      return { salida, pasar: [salida.puntos.buffer, ...colores.map(c => c.buffer)] };
    }

    async afinar({ ms, pares, puntos, comun }) {
      return { salida: U.afinar(ms, puntos, pares, comun) };
    }

    /** El brillo y la sombra de un color. verde: con él se sabe dónde hay vidrio. */
    async luz({ ms, pares, fotos, color, verde }) {
      return { salida: U.luzDeCanal(U.prepararLuz(ms, pares, verde, fotos), color) };
    }

    /* ---------- armar ---------- */

    /** Deja listo todo lo que hace falta para pintar cuadros de esta lámina. */
    async empezar({ lam, fotos, geo, canales }) {
      this.obra = { lam, fotos, partes: U.preparar(fotos, geo, canales) };
      this.grises.clear();
      return { salida: true };
    }

    /** Un cuadro del lienzo a tamaño real. cuales: las fotos que lo tocan, en su orden. */
    async cuadro({ i, j, cuales }) {
      if (!this.obra) throw new Error('Obrero sin empezar'); // lo reemplazaron a la mitad
      const { lam, fotos, partes } = this.obra;
      const ac = (this.ac ??= new Float32Array(T * T * 4)).fill(0), sale = new ImageData(T, T);
      for (const n of cuales) {
        const p = await this.pixeles(lam, fotos[n].id);
        if (p) U.sumar(ac, T, i * T, j * T, partes[n], p);
      }
      U.terminar(ac, sale.data);
      return this.guardable(sale);
    }

    /** Lo pasa a PNG, que no pierde nada, y saca su mitad para el nivel siguiente. */
    async guardable(sale) {
      const c = lienzo(T);
      c.getContext('2d').putImageData(sale, 0, 0);
      const png = await aPng(c), mitad = aLaMitad(sale.data);
      c.width = 0;
      return { salida: { png, mitad }, pasar: [mitad.buffer] };
    }
    async comprimir({ pixeles }) {
      return this.guardable(new ImageData(pixeles, T, T));
    }

    async abrirCuadro(png) {
      const im = await createImageBitmap(png);
      this.hoja ??= lienzo(T).getContext('2d', { willReadFrequently: true });
      this.hoja.globalCompositeOperation = 'copy';
      this.hoja.drawImage(im, 0, 0);
      im.close();
      return this.hoja.getImageData(0, 0, T, T).data;
    }

    /** La mitad de un cuadro ya guardado: para láminas hechas antes de que existieran los niveles. */
    async reducir({ png }) {
      const mitad = aLaMitad(await this.abrirCuadro(png));
      return { salida: { mitad }, pasar: [mitad.buffer] };
    }

    /** Un cuadro comprimido como lo pide un TIFF, y su mitad para el tamaño siguiente. */
    async paraTiff({ png = null, pixeles = null }) {
      const p = pixeles ?? await this.abrirCuadro(png), mitad = aLaMitad(p);
      const bytes = await comprimir(aRgb(p, T, T, true));
      return { salida: { bytes, mitad }, pasar: [bytes.buffer, mitad.buffer] };
    }

    /* ---------- fotos sueltas ---------- */

    exigirMonton() {
      if (!this.monton) throw new Error('Obrero sin empezar');
    }

    async sueltas({ grises, tapa }) {
      this.monton = new Opitascopio.registro.Sueltas(grises, { tapa });
      return { salida: true };
    }
    async cribar({ filas }) {
      this.exigirMonton();
      return { salida: filas.map(i => this.monton.cribar(i)) };
    }
    async parejas({ pares }) {
      this.exigirMonton();
      return { salida: this.monton.comparar(pares) };
    }
    async juntar({ uniones }) {
      this.exigirMonton();
      return { salida: this.monton.juntar(uniones) };
    }

    /** Terminó una lámina: se suelta todo lo que ocupaba. */
    async acabar() {
      this.obra = this.ac = this.monton = null;
      this.abiertas.clear();
      this.grises.clear();
      return { salida: true };
    }
  }
  Taller.TAREAS = [
    'enderezar', 'medir', 'afinar', 'luz', 'empezar', 'cuadro', 'comprimir', 'reducir', 'paraTiff',
    'sueltas', 'cribar', 'parejas', 'juntar',
    'acabar',
  ];

  return { Taller, comprimir, aRgb, F, T };
})();
