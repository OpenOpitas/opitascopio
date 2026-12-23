/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* El lienzo en píxeles. Mientras se escanea usa teselas a media escala; al unir, se arma otra vez a tamaño real.
   Las teselas permiten que el lienzo crezca hacia cualquier lado sin un tamaño máximo fijado de antemano. */
Opitascopio.mosaico = (() => {
  const { esPlana, enderezarColor } = Opitascopio.lente;
  const U = Opitascopio.union, F = U.F, T = 512, { lz } = Opitascopio.app;
  const FOTOS_EN_MEMORIA = 12; // ya descomprimidas; cada una ocupa 1,6 MB

  class Teselas {
    /** esc: píxeles de tesela por píxel del lienzo. */
    constructor(esc) {
      this.esc = esc;
      this.t = new Map();
      this.lado = T / esc;
    }

    en(x, y, crear) {
      const k = `${x},${y}`;
      let c = this.t.get(k);
      if (!c && crear) {
        c = lz(T);
        this.t.set(k, c);
      }
      return c;
    }

    /** Dibuja algo que ocupa el recuadro x, y, w, h del lienzo en todas las teselas que toca. */
    poner(x, y, w, h, fn) {
      const L = this.lado;
      for (let j = Math.floor(y / L); j * L < y + h; j++) {
        for (let i = Math.floor(x / L); i * L < x + w; i++) {
          const c = this.en(i, j, true).getContext('2d');
          c.setTransform(this.esc, 0, 0, this.esc, -i * T, -j * T);
          fn(c);
          c.setTransform(1, 0, 0, 1, 0, 0);
        }
      }
    }

    dibujar(c, X, Y, z, w, h) {
      const L = this.lado, s = L * z;
      for (const [k, cv] of this.t) {
        const [i, j] = k.split(',').map(Number), a = X(i * L), b = Y(j * L);
        if (a > w || b > h || a + s < 0 || b + s < 0) continue;
        c.drawImage(cv, a, b, s + 0.6, s + 0.6);
      }
    }

    vaciar() {
      for (const c of this.t.values()) c.width = 0;
      this.t.clear();
    }
  }

  /** Coloca una imagen de 640 x 640 con su giro y escala alrededor del centro de la foto. */
  function colocar(c, im, f) {
    c.translate(f.gx, f.gy);
    if (f.ang) c.rotate(f.ang);
    const e = 1 + (f.esc || 0);
    c.scale(e, e);
    c.drawImage(im, -F / 2, -F / 2);
  }

  const caja = f => [f.gx - F * 0.56, f.gy - F * 0.56, F * 1.12, F * 1.12];

  /** Deja respirar a la pantalla sin depender de los relojes, que se frenan con la app en segundo plano. */
  const ceder = () => new Promise(ok => {
    const c = new MessageChannel();
    c.port1.onmessage = () => ok();
    c.port2.postMessage(0);
  });

  /* ---------- lectura de píxeles ---------- */

  let lectura = null;
  function pixeles(im) {
    lectura ??= lz(F).getContext('2d', { willReadFrequently: true });
    lectura.globalCompositeOperation = 'copy';
    lectura.drawImage(im, 0, 0, F, F);
    return lectura.getImageData(0, 0, F, F).data;
  }

  /** Versión gris de 320 y versión de color de 40, promediando de verdad para no inventar detalle. */
  function reducir(p) {
    const gris = new Float32Array(U.G * U.G), chica = new Float32Array(U.C * U.C * 3);
    for (let y = 0; y < F; y++) {
      for (let x = 0; x < F; x++) {
        const k = (y * F + x) * 4, r = p[k], g = p[k + 1], b = p[k + 2];
        gris[(y >> 1) * U.G + (x >> 1)] += (0.3 * r + 0.59 * g + 0.11 * b) / 4;
        const q = ((y >> 4) * U.C + (x >> 4)) * 3;
        chica[q] += r / 256;
        chica[q + 1] += g / 256;
        chica[q + 2] += b / 256;
      }
    }
    return { gris, chica };
  }

  /** La foto sin la deformación del lente, para que las vecinas coincidan también mientras se escanea. */
  let taller = null;
  function recta(im, f) {
    if (esPlana(f.forma)) return im;
    taller ??= lz(F);
    const p = enderezarColor(pixeles(im), F, f.forma);
    taller.getContext('2d').putImageData(new ImageData(p, F, F), 0, 0);
    return taller;
  }

  class Mosaico {
    constructor() {
      this.vivo = new Teselas(0.5);
      this.final = null;
      this.im = new Map();
    }

    /** Foto recién tomada: se pinta ya, y se comprime aparte para guardarla. */
    async agregar(f, cv) {
      const derecha = recta(cv, f);
      this.vivo.poner(...caja(f), c => colocar(c, derecha, f));
      const b = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.92));
      this.im.set(f.id, b);
      return b;
    }

    async comprimida(f, leer) {
      let b = this.im.get(f.id);
      if (!b && leer) {
        b = await leer(f.id);
        if (b) this.im.set(f.id, b);
      }
      return b;
    }

    async imagen(f, leer) {
      const b = await this.comprimida(f, leer);
      return b ? createImageBitmap(b) : null;
    }

    async repintar(fotos, leer) {
      const v = (this.ver = (this.ver || 0) + 1), n = new Teselas(0.5);
      for (const f of [...fotos].sort((a, b) => a.id - b.id)) {
        const im = await this.imagen(f, leer);
        if (v !== this.ver) { // empezó otra pasada: esta ya no sirve
          im?.close();
          n.vaciar();
          return false;
        }
        if (!im) continue;
        const derecha = recta(im, f);
        n.poner(...caja(f), c => colocar(c, derecha, f));
        im.close();
      }
      this.vivo.vaciar();
      this.vivo = n;
      return true;
    }

    /** Unión definitiva. avance(parte, fracción): 0 medir, 1 luz, 2 armar.
        Devuelve las teselas, o null si se canceló. */
    async unir(todas, leer, { avance = () => {}, sigue = () => true } = {}) {
      const fotos = [], grises = [], chicas = [], abiertas = new Map();
      const abrir = async f => {
        let p = abiertas.get(f.id);
        if (p) abiertas.delete(f.id); // se vuelve a poner al final: la menos usada queda primera
        else {
          const im = await this.imagen(f, leer);
          if (!im) return null;
          p = pixeles(im);
          im.close();
        }
        abiertas.set(f.id, p);
        if (abiertas.size > FOTOS_EN_MEMORIA) abiertas.delete(abiertas.keys().next().value);
        return p;
      };

      for (const [n, f] of todas.entries()) {
        const p = await abrir(f);
        if (!sigue()) return null;
        if (!p) continue;
        const { gris, chica } = reducir(p);
        fotos.push(f);
        grises.push(gris);
        chicas.push(chica);
        avance(0, (n + 1) / todas.length / 2);
      }
      if (!fotos.length) return null;

      const geo = await U.geometria(fotos, grises, ceder);
      if (!sigue()) return null;
      avance(0, 1);
      await ceder();
      const canales = U.luz(geo.ms, geo.pares, chicas, fotos);
      const partes = U.preparar(fotos, geo, canales);
      avance(1, 1);
      await ceder();

      const S = await this.armar(fotos, partes, abrir, p => avance(2, p), sigue);
      if (!S) return null;
      this.final?.vaciar();
      this.final = S;
      const lado = (i, fn) => fn(...partes.map(q => q.caja[i]));
      this.union = {
        marco: [lado(0, Math.min), lado(1, Math.min), lado(2, Math.max), lado(3, Math.max)],
        forma: geo.forma,
        antes: geo.antes,
        despues: geo.despues,
        brillos: canales.map(c => Array.from(c.brillo)),
        fotos: fotos.map((f, n) => ({ id: f.id, ...geo.ms[n] })),
      };
      return S;
    }

    /** Pinta tesela por tesela: así nunca hace falta tener todo el lienzo con decimales en memoria. */
    async armar(fotos, partes, abrir, avance, sigue) {
      const S = new Teselas(1), porTesela = new Map();
      for (const [n, q] of partes.entries()) {
        for (let j = Math.floor(q.caja[1] / T); j * T < q.caja[3]; j++) {
          for (let i = Math.floor(q.caja[0] / T); i * T < q.caja[2]; i++) {
            const k = `${i},${j}`;
            if (!porTesela.has(k)) porTesela.set(k, { i, j, n: [] });
            porTesela.get(k).n.push(n);
          }
        }
      }
      // en zigzag, para volver a usar las fotos ya abiertas
      const orden = [...porTesela.values()].sort((a, b) => a.j - b.j || (a.j % 2 ? b.i - a.i : a.i - b.i));
      const ac = new Float32Array(T * T * 4);
      for (const [k, { i, j, n }] of orden.entries()) {
        ac.fill(0);
        for (const q of n) {
          const p = await abrir(fotos[q]);
          if (p) U.sumar(ac, T, i * T, j * T, partes[q], p);
        }
        const salida = new ImageData(T, T);
        U.terminar(ac, salida.data);
        S.en(i, j, true).getContext('2d').putImageData(salida, 0, 0);
        avance((k + 1) / orden.length);
        await ceder();
        if (!sigue()) {
          S.vaciar();
          return null;
        }
      }
      return S;
    }

    vaciar() {
      this.vivo.vaciar();
      this.final?.vaciar();
      this.im.clear();
    }
  }

  return { Mosaico, Teselas, F, T };
})();
