/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* El lienzo de una lámina: lo que se ve mientras se escanea y la unión definitiva a tamaño real.
   Aquí se decide qué hacer y en qué orden. Las cuentas están en nucleo/union.js y las hacen los obreros. */
Opitascopio.mosaico = (() => {
  const U = Opitascopio.union, F = U.F;
  const { Vivas, Piramide, padres, nivelesPara, T } = Opitascopio.teselas, Ob = Opitascopio.obreros;
  const FILA = 460; // alto de una fila de fotos, para recorrerlas en zigzag
  const POR_TROZO = [3, 14]; // fotos que mide un obrero en cada encargo: mínimo y máximo
  const CUADROS_POR_TROZO = 8;
  const ABIERTAS = 12; // fotos enderezadas que se tienen a la mano; cada una ocupa 1,6 MB
  let cuentas = 0;

  const zigzag = (fotos, y0) => fotos.map((f, i) => ({ i, fila: Math.floor((f.gy - y0) / FILA), x: f.gx }))
    .sort((a, b) => a.fila - b.fila || (a.fila % 2 ? b.x - a.x : a.x - b.x)).map(q => q.i);

  const trozos = (L, n) => (
    Array.from({ length: Math.ceil(L.length / n) }, (_, k) => L.slice(k * n, k * n + n)));

  class Mosaico {
    /** leer(número): promesa de la foto comprimida que está en el almacenamiento. */
    constructor(leer = null) {
      this.leer = leer;
      this.nombre = `mosaico${++cuentas}`;
      this.im = new Map(); // fotos comprimidas que todavía no están a salvo en el disco
      this.rectas = new Map(); // abiertas y enderezadas: los cuadros vecinos las comparten
      this.vivo = new Vivas({
        abrir: (f, lejos) => (lejos ? this.miniatura(f) : this.recta(f)),
        soltar: (f, lejos, im) => (lejos ? im?.close() : this.usada(f)),
        aLaVez: Ob.cuantos() * 2,
      });
      this.enCamino = new Set(); // recién tomadas, enderezándose
      this.pintando = null;
      this.final = null;
      this.union = null;
      Ob.fuente(this.nombre, n => this.comprimida(n));
    }

    /* ---------- fotos ---------- */

    /** Foto recién tomada: se pinta en cuanto está enderezada y, aparte, se comprime para guardarla. */
    async agregar(f, cv) {
      const antes = this.pintando, derecha = this.enderezar(f, cv);
      this.enCamino.add(f.id);
      this.pintando = (async () => { // en el orden en que se tomaron
        await antes;
        const im = await derecha.catch(() => null);
        this.enCamino.delete(f.id);
        if (im) this.vivo.agregar(f, im);
        else this.vivo.anotar(f);
        im?.close();
      })();
      const b = await new Promise((ok, mal) => {
        cv.toBlob(q => (q ? ok(q) : mal(new Error('No hubo memoria para la foto'))), 'image/jpeg', 0.92);
      });
      this.im.set(f.id, b);
      await derecha.catch(() => null); // trae la miniatura, que se guarda con la foto
      return b;
    }

    /** La foto ya está escrita en el teléfono: no hace falta tenerla también en la memoria. */
    aSalvo(n) {
      if (this.leer) this.im.delete(n);
    }

    async comprimida(n) {
      return this.im.get(n) ?? (await this.leer?.(n)) ?? null;
    }

    async enderezar(f, cv) {
      const im = await createImageBitmap(cv);
      const datos = { lam: this.nombre, id: f.id, im, forma: formaDe(f), conMini: true };
      const q = await Ob.hacer('enderezar', datos, { pasar: [im], pronto: true });
      ponerMini(f, q.mini);
      return q.im;
    }

    /** La foto en muy pequeño, para la vista de lejos. Se guarda con ella: así una lámina de mil fotos se ve
        entera apenas se abre. Las de versiones anteriores no la traen y se hace la primera vez. */
    async miniatura(f) {
      if (!f.mini || f.miniDe !== String(formaDe(f))) {
        const datos = { lam: this.nombre, id: f.id, forma: formaDe(f), soloMini: true };
        ponerMini(f, (await Ob.hacer('enderezar', datos)).mini);
      }
      return f.mini ? createImageBitmap(new Blob([f.mini], { type: 'image/jpeg' })) : null;
    }

    /** La foto sin la deformación del lente, para que las vecinas coincidan también mientras se escanea.
        Quien la pide avisa con usada() cuando termina: solo entonces se puede soltar. */
    recta(f) {
      const k = nombreRecta(f);
      let q = this.rectas.get(k);
      if (q) this.rectas.delete(k); // vuelve al final: la que lleva más tiempo sin usarse queda primera
      else {
        const datos = { lam: this.nombre, id: f.id, forma: formaDe(f) };
        q = { usos: 0, im: Ob.hacer('enderezar', datos, { pronto: true }).then(o => o.im) };
      }
      q.usos++;
      this.rectas.set(k, q);
      return q.im;
    }
    usada(f) {
      const q = this.rectas.get(nombreRecta(f));
      if (q) q.usos--;
      for (const [k, v] of this.rectas) {
        if (this.rectas.size <= ABIERTAS) return;
        if (v.usos > 0) continue;
        this.rectas.delete(k);
        v.im.then(im => im?.close(), () => {});
      }
    }

    async imagen(f) {
      const b = await this.comprimida(f.id);
      return b ? createImageBitmap(b) : null;
    }

    /** Pone el lienzo al día con las fotos que hay. No hay que esperar: lo que se mira aparece primero. */
    repintar(fotos) {
      const listas = this.enCamino.size ? fotos.filter(f => !this.enCamino.has(f.id)) : fotos;
      return this.vivo.sincronizar(listas);
    }

    /** Cuando ya no queda nada por pintar. */
    async listo() {
      await this.pintando;
      await this.vivo.listo();
    }

    /* ---------- unión definitiva ---------- */

    /** avance(parte, fracción): 0 medir, 1 luz, 2 armar y guardar. guardar(nivel, clave, png): qué hacer con
        cada cuadro terminado; sin él se quedan en la memoria. hay: números de las fotos que de verdad están.
        fuera: cuántas se dejaron ya por no poderse leer. Devuelve la pirámide del lienzo, o null si se
        canceló. */
    async unir(todas, opciones = {}) {
      const { avance = () => {}, sigue = () => true, guardar = null, leerCuadro = null } = opciones;
      const { hay = null, fuera = 0 } = opciones;
      const fotos = hay ? todas.filter(f => hay.has(f.id) || this.im.has(f.id)) : [...todas];
      if (!fotos.length) return null;
      const orden = zigzag(fotos, fotos.reduce((m, f) => Math.min(m, f.gy), Infinity));
      // tres encargos por obrero: el que termina antes toma otro, y nadie espera al más lento
      const justo = Math.ceil(fotos.length / (Ob.cuantos() * 3)), [min, max] = POR_TROZO;
      const cuantas = Math.max(min, Math.min(max, justo)), encargos = trozos(orden, cuantas);
      const chicas = new Array(fotos.length).fill(null), ids = fotos.map(f => f.id), duenos = [];
      let hechos = 0;

      const medir = async (pares, ms, alcance) => {
        const lugar = new Map(orden.map((i, k) => [i, Math.floor(k / cuantas)]));
        const por = encargos.map(() => []);
        const primera = alcance === 14, partes = [];
        pares.forEach(([i, j], n) => por[lugar.get(i)].push([n, i, j]));
        await this.porTurnos(encargos.length, primera ? null : duenos, async (n, quien) => {
          const suyas = primera ? encargos[n] : [];
          const datos = { lam: this.nombre, ids, ms, pares: por[n], alcance, suyas };
          const q = await this.pedir('medir', datos, { quien }, sigue);
          if (q.ilegibles.length) {
            throw Object.assign(new Error('Hay fotos dañadas'), { danadas: q.ilegibles });
          }
          if (primera) {
            encargos[n].forEach((i, k) => { chicas[i] = q.chicas[k]; });
            duenos[n] = quien;
          }
          partes[n] = q.puntos;
          avance(0, ++hechos / (encargos.length * 2));
        });
        return this.enOrden(partes, pares);
      };
      const afinar = (ms, puntos, pares) => (
        this.pedir('afinar', { ms, pares, puntos: this.plegar(puntos, pares) }, {}, sigue)
      );

      try {
        const geo = await U.geometria(fotos, { medir, afinar });
        avance(0, 1);
        const pocas = fotos.map(({ id, tej, nz, fija }) => ({ id, tej, nz, fija }));
        const luz = { ms: geo.ms, pares: geo.pares, chicas, fotos: pocas };
        const canales = U.completar(await Promise.all([0, 1, 2].map(canal => (
          this.pedir('luz', { ...luz, canal }, {}, sigue)))));
        avance(1, 1);
        const obra = { lam: this.nombre, fotos: pocas, geo: { ms: geo.ms }, canales };
        const partes = U.preparar(pocas, geo, canales).map(q => q.caja);
        const S = await this.armar(partes, obra, { avance: p => avance(2, p), sigue, guardar, leerCuadro });
        const lado = (i, fn) => partes.reduce((a, c) => fn(a, c[i]), partes[0][i]);
        this.union = {
          marco: [lado(0, Math.min), lado(1, Math.min), lado(2, Math.max), lado(3, Math.max)],
          forma: geo.forma, antes: geo.antes, despues: geo.despues,
          brillos: canales.map(c => Array.from(c.brillo)),
          fotos: fotos.map((f, n) => ({ id: f.id, ...geo.ms[n] })),
          faltan: fuera + todas.length - fotos.length,
        };
        this.final?.vaciar();
        return (this.final = S);
      } catch (e) {
        if (e.cancelada) return null;
        if (e.danadas) { // sin las que no se pueden leer: mejor una lámina con un hueco que ninguna
          const malas = new Set(e.danadas.map(i => fotos[i].id)), buenas = fotos.filter(f => !malas.has(f.id));
          const otra = { avance, sigue, guardar, leerCuadro, fuera: fuera + todas.length - buenas.length };
          return this.unir(buenas, otra);
        }
        throw e;
      } finally {
        Ob.todos('acabar', null).catch(() => {});
      }
    }

    async pedir(tarea, datos, como, sigue) {
      if (!sigue()) throw Object.assign(new Error('Cancelada'), { cancelada: true });
      const q = await Ob.hacer(tarea, datos, como);
      if (!sigue()) throw Object.assign(new Error('Cancelada'), { cancelada: true });
      return q;
    }

    /** Reparte n encargos: cada obrero toma el siguiente cuando termina. duenos: si se da, cada uno empieza
        por los que ya hizo antes, porque todavía tiene abiertas esas fotos, y después ayuda con los de
        otros. Si uno falla, los demás no toman más, y solo se avisa cuando ya nadie está escribiendo. */
    async porTurnos(n, duenos, hacer) {
      const quedan = new Set(Array.from({ length: n }, (_, i) => i)), fallos = [];
      const tomar = quien => {
        const [primero] = quedan, mio = duenos ? [...quedan].find(i => duenos[i] === quien) : undefined;
        const i = mio ?? primero;
        quedan.delete(i);
        return i;
      };
      const turno = async quien => {
        try {
          while (quedan.size) await hacer(tomar(quien), quien, () => !fallos.length);
        } catch (e) {
          fallos.push(e);
          quedan.clear();
        }
      };
      await Promise.all(Array.from({ length: Ob.cuantos() }, (_, quien) => turno(quien)));
      if (fallos.length) throw fallos[0];
    }

    /** Los puntos llegan por grupos y en cualquier orden, pero se usan en el orden de las parejas: sumar lo
        mismo en otro orden daría un resultado apenas distinto. */
    enOrden(partes, pares) {
      const por = pares.map(() => []);
      for (const p of partes) for (const q of trozosDe(p)) por[q[0]].push(q);
      const L = [];
      por.forEach((suyos, n) => {
        const [i, j] = pares[n];
        for (const q of suyos) L.push({ i, j, px: q[1], py: q[2], qx: q[3], qy: q[4], v: q[5] });
      });
      return L;
    }
    plegar(puntos, pares) {
      const n = new Map(pares.map(([i, j], k) => [i * 1e6 + j, k])), o = new Float64Array(puntos.length * 6);
      puntos.forEach((p, k) => o.set([n.get(p.i * 1e6 + p.j), p.px, p.py, p.qx, p.qy, p.v], k * 6));
      return o;
    }

    /** Pinta y guarda cuadro por cuadro: nunca hace falta tener todo el lienzo en memoria. */
    async armar(cajas, obra, { avance, sigue, guardar, leerCuadro }) {
      await Ob.todos('empezar', obra);
      const por = new Map();
      cajas.forEach((c, n) => {
        for (let j = Math.floor(c[1] / T); j * T < c[3]; j++) {
          for (let i = Math.floor(c[0] / T); i * T < c[2]; i++) {
            const k = `${i},${j}`;
            if (!por.has(k)) por.set(k, { i, j, cuales: [] });
            por.get(k).cuales.push(n);
          }
        }
      });
      // en zigzag, para volver a usar las fotos ya abiertas
      const orden = [...por.values()].sort((a, b) => a.j - b.j || (a.j % 2 ? b.i - a.i : a.i - b.i));
      const claves = orden.map(q => `${q.i},${q.j}`), enMemoria = new Map();
      const poner = guardar ?? (async (nivel, k, b) => { enMemoria.set(`${nivel}/${k}`, b); });
      const niveles = new Niveles(claves, poner), grupos = trozos(orden, CUADROS_POR_TROZO);
      let hechos = 0;
      await this.porTurnos(grupos.length, null, async (n, quien, vamos) => {
        for (const q of grupos[n]) {
          if (!vamos()) return;
          const { png, mitad } = await this.cuadro(q, obra, quien, sigue);
          await niveles.poner(0, q.i, q.j, png, mitad);
          avance(++hechos / orden.length);
        }
      });
      const leer = guardar ? leerCuadro : async (nivel, k) => enMemoria.get(`${nivel}/${k}`);
      return new Piramide({ claves, niveles: niveles.cuantos, leer }).preparar();
    }

    /** Si un obrero se cayó a la mitad, el que lo reemplaza no conoce esta lámina: se la explica y se
        repite. */
    async cuadro(q, obra, quien, sigue) {
      try {
        return await this.pedir('cuadro', q, { quien }, sigue);
      } catch (e) {
        if (!/sin empezar/.test(e.message)) throw e;
        await Ob.todos('empezar', obra);
        return this.pedir('cuadro', q, { quien }, sigue);
      }
    }

    vaciar() {
      Ob.olvidar(this.nombre);
      this.vivo.vaciar();
      this.final?.vaciar();
      this.im.clear();
      for (const q of this.rectas.values()) q.im.then(im => im?.close(), () => {});
      this.rectas.clear();
    }
  }

  const formaDe = f => f.forma ?? [0, 0, 0];
  const nombreRecta = f => `${f.id}/${formaDe(f)}`;
  function ponerMini(f, mini) {
    if (!mini) return;
    f.mini = mini;
    f.miniDe = String(formaDe(f)); // si cambia lo que se sabe del lente, hay que hacerla otra vez
  }

  const trozosDe = p => Array.from({ length: p.length / 6 }, (_, k) => p.subarray(k * 6, k * 6 + 6));

  /** Los cuadros más pequeños, para ver el lienzo de lejos. Cada uno se arma con cuatro del nivel anterior, a
      medida que se terminan: en la memoria solo están los que tienen alguno pendiente. */
  class Niveles {
    /** guardar(nivel, clave, png) */
    constructor(claves, guardar) {
      this.guardar = guardar;
      this.cuantos = nivelesPara(claves);
      this.faltan = new Map();
      let L = new Set(claves);
      for (let n = 1; n < this.cuantos; n++) {
        const hijos = new Map();
        for (const k of L) {
          const [i, j] = k.split(',').map(Number), p = `${i >> 1},${j >> 1}`;
          hijos.set(p, (hijos.get(p) ?? 0) + 1);
        }
        for (const [p, cuantos] of hijos) this.faltan.set(`${n}/${p}`, { cuantos, pixeles: null });
        L = padres(L);
      }
    }

    /** Terminó un cuadro. png: null si ya estaba guardado. mitad: sus píxeles a la mitad, 256 x 256. */
    async poner(nivel, i, j, png, mitad) {
      if (png) await this.guardar(nivel, `${i},${j}`, png);
      const a = i >> 1, b = j >> 1, k = `${nivel + 1}/${a},${b}`, q = this.faltan.get(k);
      if (!q) return;
      q.pixeles ??= new Uint8ClampedArray(T * T * 4);
      const M = T / 2, ox = (i - a * 2) * M, oy = (j - b * 2) * M;
      for (let y = 0; y < M; y++) {
        q.pixeles.set(mitad.subarray(y * M * 4, (y + 1) * M * 4), ((oy + y) * T + ox) * 4);
      }
      if (--q.cuantos) return;
      this.faltan.delete(k);
      // se manda una copia, no el original: si ese obrero se cae, hay que poder repetirlo
      const hecho = await Ob.hacer('comprimir', { pixeles: q.pixeles }, { pronto: true });
      await this.poner(nivel + 1, a, b, hecho.png, hecho.mitad);
    }
  }

  /** Láminas unidas antes de que existieran los niveles: se crean a partir de los cuadros guardados.
      Devuelve cuántos niveles quedaron. */
  async function hacerNiveles(claves, leer, guardar, avance = () => {}) {
    const N = new Niveles(claves, guardar);
    let hechos = 0;
    if (N.cuantos < 2) return N.cuantos;
    for (const grupo of trozos(claves, Ob.cuantos() * 2)) {
      await Promise.all(grupo.map(async k => {
        const png = await leer(0, k), [i, j] = k.split(',').map(Number);
        const mitad = png ? (await Ob.hacer('reducir', { png })).mitad : new Uint8ClampedArray(T * T);
        await N.poner(0, i, j, null, mitad);
        avance(++hechos / claves.length);
      }));
    }
    return N.cuantos;
  }

  return { Mosaico, hacerNiveles, F, T };
})();
