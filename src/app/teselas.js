/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* El lienzo en cuadros de 512 píxeles. Uno de mil fotos no cabe en la memoria de un teléfono, así que solo se
   tienen a la mano los cuadros que se están mirando:
   - Vivas: el lienzo mientras se escanea. Un cuadro que falta se rehace con las fotos que lo tocan.
   - Piramide: el lienzo ya unido. Se lee del almacenamiento, en varios tamaños: de lejos bastan los pequeños. */
Opitascopio.teselas = (() => {
  const { lz } = Opitascopio.app, F = 640, T = 512;

  const clave = (i, j) => (j + 32768) * 65536 + i + 32768;
  const escalaDe = c => Math.abs(c.getTransform?.().a ?? 1) || 1;

  /** Qué parte del lienzo se ve en una pantalla de w x h, si X e Y llevan de lienzo a pantalla. */
  function visible(X, Y, z, w, h) {
    const x0 = -X(0) / z, y0 = -Y(0) / z;
    return [x0, y0, x0 + w / z, y0 + h / z];
  }

  /** Cuadros de este lado que toca un recuadro. hacer(i, j). */
  function recorrer([x0, y0, x1, y1], lado, hacer) {
    for (let j = Math.floor(y0 / lado); j * lado < y1; j++) {
      for (let i = Math.floor(x0 / lado); i * lado < x1; i++) hacer(i, j);
    }
  }

  function soltar(c) {
    if (c.close) c.close();
    else c.width = 0; // un iPhone no devuelve la memoria de un lienzo hasta que se le quita el tamaño
  }

  /* ================= mientras se escanea ================= */

  /** De cerca y de lejos. esc: píxeles del cuadro por píxel del lienzo. holgura: cuánto puede moverse una
      foto antes de que se note y haya que repintar. */
  const CAPAS = [{ esc: 0.5, holgura: 2 }, { esc: 0.2, holgura: 5 }];
  const DE_LEJOS = 0.24; // por debajo de esta escala se usa la segunda
  const TOPE_VIVAS = 48;

  const cajaDe = f => [f.gx - F * 0.56, f.gy - F * 0.56, f.gx + F * 0.56, f.gy + F * 0.56];
  const lugarDe = f => ({ gx: f.gx, gy: f.gy, ang: f.ang || 0, esc: f.esc || 0 });
  const corrida = (a, b) => Math.hypot(a.gx - b.gx, a.gy - b.gy)
    + (Math.abs(a.ang - (b.ang || 0)) + Math.abs(a.esc - (b.esc || 0))) * F * 0.5;

  /** Coloca una imagen de 640 x 640 con su giro y escala alrededor del centro de la foto. */
  function colocar(c, im, f) {
    c.translate(f.gx, f.gy);
    if (f.ang) c.rotate(f.ang);
    const e = 1 + (f.esc || 0);
    c.scale(e, e);
    c.drawImage(im, -F / 2, -F / 2, F, F);
  }

  function pintarEn(cv, esc, i, j, im, lugar) {
    const c = cv.getContext('2d');
    c.setTransform(esc, 0, 0, esc, -i * T, -j * T);
    c.imageSmoothingQuality = esc < 0.4 ? 'high' : 'low';
    colocar(c, im, lugar);
    c.setTransform(1, 0, 0, 1, 0, 0);
  }

  class Vivas {
    /** abrir(foto, deLejos): promesa de la imagen sin la deformación del lente, entera o en miniatura.
        soltar(foto, deLejos, imagen): ya se usó. aLaVez: cuántas se pueden tener abiertas esperando turno. */
    constructor({ abrir, soltar = () => {}, aLaVez = 4 }) {
      Object.assign(this, { abrir, soltar, aLaVez });
      this.capas = CAPAS.map(c => ({ ...c, lado: T / c.esc, t: new Map() }));
      this.puestas = new Map(); // de cada foto, dónde quedó pintada en cada capa
      this.reloj = 0;
      this.trabajo = this.paso = null;
      this.cerrada = false;
      this.cambios = 0; // cuántas veces se pintó algo nuevo
      this.alCambiar = null;
    }

    cambio() {
      this.cambios++;
      this.alCambiar?.();
    }

    /** Cuadros que ocupan memoria ahora mismo. */
    get cuantas() {
      return this.capas.reduce((s, c) => s + [...c.t.values()].filter(t => t.cv).length, 0);
    }

    cuadro(capa, i, j) {
      const k = clave(i, j);
      let t = capa.t.get(k);
      if (!t) capa.t.set(k, t = { i, j, cv: null, sucia: false, vacia: true, visto: -9, rev: 0 });
      return t;
    }

    ensuciar(capa, lugar) {
      recorrer(cajaDe(lugar), capa.lado, (i, j) => {
        const t = this.cuadro(capa, i, j);
        t.sucia = true;
        t.vacia = false;
        t.rev++;
      });
    }

    /** Una foto recién tomada: se pinta encima de lo que haya, sin rehacer nada. */
    agregar(f, im) {
      if (this.cerrada) return;
      const lugar = lugarDe(f);
      this.puestas.set(f.id, { f, lugares: this.capas.map(() => lugar) });
      for (const capa of this.capas) {
        recorrer(cajaDe(lugar), capa.lado, (i, j) => {
          const t = this.cuadro(capa, i, j);
          if (t.vacia) {
            t.cv = lz(T);
            t.vacia = false;
          }
          if (t.cv) pintarEn(t.cv, capa.esc, i, j, im, lugar); // aunque le falte repintarse, que se vea ya
          else t.sucia = true;
          t.rev++;
        });
      }
      this.recortar();
      this.cambio();
    }

    /** Una foto de la que solo está la copia comprimida: se pinta con las demás cuando se mire. */
    anotar(f) {
      const lugar = lugarDe(f);
      this.puestas.set(f.id, { f, lugares: this.capas.map(() => lugar) });
      for (const capa of this.capas) this.ensuciar(capa, lugar);
    }

    /** Pone el lienzo al día: solo se repinta lo que rodea a las fotos que se movieron o se quitaron. */
    sincronizar(fotos) {
      const vivas = new Set();
      for (const f of fotos) {
        vivas.add(f.id);
        const p = this.puestas.get(f.id);
        if (!p) {
          this.anotar(f);
          continue;
        }
        p.f = f;
        this.capas.forEach((capa, n) => {
          if (corrida(p.lugares[n], f) <= capa.holgura) return;
          this.ensuciar(capa, p.lugares[n]);
          p.lugares[n] = lugarDe(f);
          this.ensuciar(capa, p.lugares[n]);
        });
      }
      for (const [id, p] of this.puestas) {
        if (vivas.has(id)) continue;
        this.capas.forEach((capa, n) => this.ensuciar(capa, p.lugares[n]));
        this.puestas.delete(id);
      }
      return this.trabajar();
    }

    /* ---------- rehacer lo que haga falta ---------- */

    /** Qué rehacer ahora: primero lo que se mira. De la vista de lejos, solo lo que nunca se ha pintado,
        para que esté lista cuando se pida. Lo demás espera a que alguien lo mire. */
    siguientes() {
      let mejor = null, nota = 0, donde = null;
      this.capas.forEach((capa, n) => {
        for (const t of capa.t.values()) {
          if (!t.sucia) continue;
          const v = t.visto >= this.reloj - 2 ? 2 : n && !t.cv ? 1 : 0;
          if (v > nota) [mejor, nota, donde] = [t, v, capa];
        }
      });
      if (!mejor) return null;
      // los vecinos comparten casi las mismas fotos: sale más barato rehacerlos juntos
      const juntos = [...donde.t.values()].filter(t => (
        t.sucia && Math.abs(t.i - mejor.i) <= 1 && Math.abs(t.j - mejor.j) <= 1
      ));
      return { capa: donde, cuadros: juntos.slice(0, donde === this.capas[0] ? 6 : 2) };
    }

    trabajar() {
      this.trabajo ??= (async () => {
        await 0;
        for (let q = this.siguientes(); q && !this.cerrada; q = this.siguientes()) {
          this.paso = this.rehacer(q);
          await this.paso;
        }
      })().catch(e => console.warn('Lienzo', e?.message)).finally(() => { this.trabajo = null; });
      return this.trabajo;
    }

    /** Cuando termina todo lo que se necesita ahora. */
    async listo() {
      while (this.trabajo || this.siguientes()) await (this.trabajo ?? this.trabajar());
    }

    async rehacer({ capa, cuadros }) {
      const n = this.capas.indexOf(capa), nuevos = cuadros.map(t => ({ t, cv: lz(T), rev: t.rev }));
      const toca = (lugar, t) => {
        const [x0, y0, x1, y1] = cajaDe(lugar), L = capa.lado;
        return x0 < (t.i + 1) * L && x1 > t.i * L && y0 < (t.j + 1) * L && y1 > t.j * L;
      };
      const fotos = [...this.puestas.values()].map(p => ({ f: p.f, lugar: p.lugares[n] }))
        .filter(p => cuadros.some(t => toca(p.lugar, t))).sort((a, b) => a.f.id - b.f.id);
      const abiertas = []; // se piden varias por adelantado, porque hay varios obreros abriéndolas
      for (const [k, p] of fotos.entries()) {
        while (abiertas.length < Math.min(fotos.length, k + this.aLaVez)) {
          abiertas.push(this.abrir(fotos[abiertas.length].f, n > 0).catch(() => null));
        }
        const im = await abiertas[k];
        if (im && !this.cerrada) {
          for (const { t, cv } of nuevos) if (toca(p.lugar, t)) pintarEn(cv, capa.esc, t.i, t.j, im, p.lugar);
        }
        this.soltar(p.f, n > 0, im);
      }
      for (const { t, cv, rev } of nuevos) {
        if (this.cerrada) {
          soltar(cv);
          continue;
        }
        if (t.cv) soltar(t.cv);
        t.cv = cv;
        t.sucia = t.rev !== rev; // algo cambió mientras tanto: se muestra esto y se vuelve a rehacer
      }
      this.recortar();
      this.cambio();
    }

    /** Suelta los cuadros de cerca que llevan más tiempo sin mirarse. Si vuelven a hacer falta, se
        rehacen. */
    recortar() {
      const con = [...this.capas[0].t.values()].filter(t => t.cv);
      if (con.length <= TOPE_VIVAS) return;
      con.sort((a, b) => a.visto - b.visto);
      for (const t of con.slice(0, con.length - TOPE_VIVAS)) {
        if (t.visto >= this.reloj - 2) break;
        soltar(t.cv);
        t.cv = null;
        t.sucia = true;
      }
    }

    /* ---------- mostrar ---------- */

    /** Dibuja lo que haya a la mano. Lo que falte se pide y aparece en los cuadros siguientes. */
    dibujar(c, X, Y, z, w, h) {
      const [cerca, lejos] = this.capas, usaLejos = z * escalaDe(c) <= DE_LEJOS;
      const zona = visible(X, Y, z, w, h);
      let falta = false;
      this.reloj++;
      const poner = (capa, avisar) => recorrer(zona, capa.lado, (i, j) => {
        const t = capa.t.get(clave(i, j)), s = capa.lado * z;
        if (!t || t.vacia) return;
        if (avisar) {
          t.visto = this.reloj;
          falta ||= t.sucia;
        }
        if (t.cv) c.drawImage(t.cv, X(i * capa.lado), Y(j * capa.lado), s + 0.6, s + 0.6);
      });
      if (usaLejos) poner(lejos, true);
      else {
        if (this.faltaAlguna(cerca, zona)) poner(lejos, false);
        poner(cerca, true);
      }
      if (falta) this.trabajar();
      return !falta;
    }
    faltaAlguna(capa, zona) {
      let si = false;
      recorrer(zona, capa.lado, (i, j) => {
        const t = capa.t.get(clave(i, j));
        si ||= Boolean(t && !t.vacia && !t.cv);
      });
      return si;
    }

    /** Dibuja y espera a que no falte nada: para pantallas que se pintan una sola vez. */
    async pintar(...donde) {
      for (let n = 0; n < 400 && !this.dibujar(...donde) && !this.cerrada; n++) await this.paso;
    }

    vaciar() {
      this.cerrada = true;
      for (const capa of this.capas) {
        for (const t of capa.t.values()) if (t.cv) soltar(t.cv);
        capa.t.clear();
      }
      this.puestas.clear();
    }
  }

  /* ================= ya unido ================= */

  const TOPE_CUADROS = 64, A_LA_VEZ = 4;

  /** Los cuadros de un nivel que contienen a los del nivel anterior. */
  const padres = claves => {
    const s = new Set();
    for (const k of claves) {
      const [i, j] = k.split(',').map(Number);
      s.add(`${i >> 1},${j >> 1}`);
    }
    return s;
  };

  /** Cuántos niveles hacen falta para que el más pequeño quepa en cuatro cuadros. */
  function nivelesPara(claves) {
    let n = 1, L = new Set(claves);
    while (L.size > 4 && n < 9) {
      L = padres(L);
      n++;
    }
    return n;
  }

  class Piramide {
    /** claves: los cuadros a tamaño real, «x,y». leer(nivel, clave): promesa del PNG guardado, o null. */
    constructor({ claves, niveles = 1, leer }) {
      this.claves = [...claves];
      this.leer = leer;
      this.hay = [new Set(this.claves)];
      while (this.hay.length < niveles) this.hay.push(padres(this.hay.at(-1)));
      this.a = new Map(); // abiertos: nombre → imagen, del más viejo al más usado
      this.pedidos = new Map();
      this.perdidos = new Set(); // los que no están en el teléfono: no se vuelven a pedir
      this.abriendo = 0;
      this.reloj = 0;
      this.cambios = 0;
      this.cerrada = false;
    }

    async abrir(nivel, k) {
      const b = await this.leer(nivel, k);
      return b ? createImageBitmap(b) : null;
    }

    /** Abre los más pequeños, para que nunca se vea en blanco. */
    async preparar() {
      const n = this.hay.length - 1;
      await Promise.all([...this.hay[n]].map(async k => {
        const im = await this.abrir(n, k).catch(() => null);
        if (im) this.a.set(`${n}/${k}`, { im, visto: Infinity });
      }));
      return this;
    }

    /** Dibuja lo que haya a la mano, en el tamaño que conviene a este acercamiento, y pide lo que falte. */
    dibujar(c, X, Y, z, w, h) {
      const s = z * escalaDe(c), zona = visible(X, Y, z, w, h);
      const nivel = Math.max(0, Math.min(this.hay.length - 1, Math.floor(Math.log2(1 / s) + 1e-6)));
      const L = T * 2 ** nivel, faltan = [];
      let quieto = true;
      this.reloj++;
      recorrer(zona, L, (i, j) => {
        const k = `${i},${j}`;
        if (!this.hay[nivel].has(k)) return;
        const n = `${nivel}/${k}`, q = this.a.get(n), x = X(i * L), y = Y(j * L), g = L * z + 0.6;
        if (q) {
          q.visto = Math.max(q.visto, this.reloj);
          c.drawImage(q.im, x, y, g, g);
          return;
        }
        if (q === undefined) faltan.push([nivel, k]); // null: ya viene en camino, o no está
        else quieto &&= this.perdidos.has(n);
        this.sustituir(c, nivel, i, j, x, y, g);
      });
      this.pedidos = new Map(faltan.map(([a, k]) => [`${a}/${k}`, [a, k]]));
      this.traer();
      return quieto && !faltan.length;
    }

    /** Mientras llega un cuadro se muestra el mismo lugar tomado de uno más pequeño. */
    sustituir(c, nivel, i, j, x, y, g) {
      for (let n = nivel + 1, d = 2; n < this.hay.length; n++, d *= 2) {
        const q = this.a.get(`${n}/${Math.floor(i / d)},${Math.floor(j / d)}`);
        if (!q) continue;
        const u = T / d;
        c.drawImage(q.im, (i - Math.floor(i / d) * d) * u, (j - Math.floor(j / d) * d) * u, u, u, x, y, g, g);
        return;
      }
    }

    traer() {
      for (const [n, [nivel, k]] of this.pedidos) {
        if (this.abriendo >= A_LA_VEZ || this.cerrada) return;
        this.pedidos.delete(n);
        this.abriendo++;
        this.a.set(n, null); // para no pedirlo dos veces
        this.abrir(nivel, k).catch(() => null).then(im => {
          this.abriendo--;
          if (im && !this.cerrada) this.a.set(n, { im, visto: this.reloj });
          else im?.close();
          if (!im) this.perdidos.add(n);
          this.cambios++;
          this.recortar();
          this.traer();
        });
      }
    }

    recortar() {
      const L = [...this.a].filter(([, q]) => q && q.visto !== Infinity);
      if (L.length <= TOPE_CUADROS) return;
      L.sort((p, q) => p[1].visto - q[1].visto);
      for (const [n, q] of L.slice(0, L.length - TOPE_CUADROS)) {
        if (q.visto >= this.reloj - 1) return;
        q.im.close();
        this.a.delete(n);
      }
    }

    /** Dibuja todo de verdad, a tamaño real y cuadro por cuadro: para exportar. No depende de lo que haya a
        la mano ni llena la memoria. ligero: de lejos usa los cuadros pequeños; para miniaturas. */
    async pintar(c, X, Y, z, w, h, { ligero = false } = {}) {
      const s = z * escalaDe(c), [x0, y0, x1, y1] = visible(X, Y, z, w, h);
      const nivel = ligero ? Math.max(0, Math.min(this.hay.length - 1, Math.floor(Math.log2(1 / s)))) : 0;
      const L = T * 2 ** nivel, lista = nivel ? [...this.hay[nivel]] : this.claves;
      for (const k of lista) {
        const [i, j] = k.split(',').map(Number);
        if (i * L > x1 || j * L > y1 || (i + 1) * L < x0 || (j + 1) * L < y0) continue;
        const im = await this.abrir(nivel, k).catch(() => null);
        if (!im) continue;
        c.drawImage(im, X(i * L), Y(j * L), L * z + 0.6, L * z + 0.6);
        im.close();
      }
    }

    /** Los cuadros guardados cambiaron: lo que estaba abierto ya no vale. */
    olvidar() {
      for (const q of this.a.values()) q?.im.close();
      this.a.clear();
      this.pedidos.clear();
    }
    vaciar() {
      this.cerrada = true;
      this.olvidar();
    }
  }

  return { Vivas, Piramide, padres, nivelesPara, colocar, visible, F, T };
})();
