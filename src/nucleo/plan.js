/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Plan del lienzo: qué está cubierto, por dónde sigue el tejido y cuál es el siguiente hueco.
   Funciones puras. Las coordenadas son píxeles del lienzo; una foto mide F x F. */
Opitascopio.plan = (() => {
  const F = 640, PASO = 460, CEL = 40, LADO = 16;
  const clave = (x, y) => (x + 20000) * 50000 + y + 20000;
  const deClave = k => [Math.floor(k / 50000) - 20000, k % 50000 - 20000];
  const celda = v => Math.floor(v / CEL);
  /** Primera celda, de izquierda a derecha o de arriba abajo, que cubre una foto centrada en v. */
  const esquina = v => Math.round((v - F / 2) / CEL);
  const VECINAS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  /** Mapa de celdas cubiertas. Valor: 0 nada, 1 vidrio, 2 tejido. Es una cuadrícula que crece hacia donde
      haga falta. Agregar una foto cuesta lo mismo con diez que con mil, y si alguna se movió de celda solo
      se rehace lo que la rodea. */
  class Mapa {
    constructor() {
      this.x0 = this.y0 = this.w = this.h = 0;
      this.v = new Uint8Array(0);
      this.de = new Int32Array(0); // a qué fragmento pertenece cada celda: al de la última foto que la cubre
      this.puestas = [];
      this.cuantas = 0;
      this.orilla = []; // celdas que pueden tener algo sin cubrir al lado: [x, y, turno en que se cubrió]
      this.tejido = 0;
      this.sumas = null;
    }

    en(cx, cy) {
      const x = cx - this.x0, y = cy - this.y0;
      return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.v[y * this.w + x];
    }
    get(k) { return this.en(...deClave(k)) || undefined; }
    has(k) { return this.en(...deClave(k)) > 0; }

    crecer(cx, cy) {
      const cabe = cx >= this.x0 && cy >= this.y0
        && cx + LADO <= this.x0 + this.w && cy + LADO <= this.y0 + this.h;
      if (this.w && cabe) return;
      const aire = 24, vacio = !this.w;
      const x0 = vacio ? cx - aire : Math.min(this.x0, cx - aire);
      const y0 = vacio ? cy - aire : Math.min(this.y0, cy - aire);
      const x1 = Math.max(vacio ? -Infinity : this.x0 + this.w, cx + LADO + aire);
      const y1 = Math.max(vacio ? -Infinity : this.y0 + this.h, cy + LADO + aire);
      const w = x1 - x0, h = y1 - y0, v = new Uint8Array(w * h), de = new Int32Array(w * h);
      for (let y = 0; y < this.h; y++) {
        const a = y * this.w, b = (y + this.y0 - y0) * w + this.x0 - x0;
        v.set(this.v.subarray(a, a + this.w), b);
        de.set(this.de.subarray(a, a + this.w), b);
      }
      Object.assign(this, { x0, y0, w, h, v, de });
    }

    poner(f) {
      const cx = esquina(f.gx), cy = esquina(f.gy), turno = this.cuantas++;
      this.crecer(cx, cy);
      for (let j = 0; j < LADO; j++) {
        for (let i = 0; i < LADO; i++) {
          const k = (cy + j - this.y0) * this.w + cx + i - this.x0, t = f.tej[j * LADO + i] ? 2 : 1;
          const habia = this.v[k];
          if (!habia) this.orilla.push([cx + i, cy + j, turno * 256 + j * LADO + i]);
          if (habia < t) {
            this.v[k] = t;
            if (t === 2) this.tejido++;
          }
          this.de[k] = f.isla;
        }
      }
      this.puestas.push({ f, cx, cy, tej: f.tej, isla: f.isla, turno });
      this.sumas = null;
    }

    /** Pone el mapa al día con estas fotos. Devuelve false si cambió tanto que sale mejor empezar de
        nuevo. */
    alDia(fotos) {
      const quedan = [], zonas = [], tope = Math.max(12, fotos.length >> 3);
      let j = 0;
      for (const p of this.puestas) {
        if (fotos[j] !== p.f) { // se quitó
          zonas.push([p.cx, p.cy]);
          continue;
        }
        const f = fotos[j++], cx = esquina(f.gx), cy = esquina(f.gy);
        quedan.push(p);
        if (p.tej === f.tej && p.isla === f.isla && p.cx === cx && p.cy === cy) continue;
        zonas.push([p.cx, p.cy]);
        if (p.cx !== cx || p.cy !== cy) zonas.push([cx, cy]);
        Object.assign(p, { cx, cy, tej: f.tej, isla: f.isla });
        if (zonas.length > tope) return false;
      }
      if (zonas.length > tope) return false;
      this.puestas = quedan;
      if (zonas.length) this.rehacer(zonas);
      for (; j < fotos.length; j++) this.poner(fotos[j]);
      return true;
    }

    /** Vuelve a calcular las celdas de unos recuadros de 16 x 16, mirando solo las fotos que los tocan. */
    rehacer(zonas) {
      const turno = new Map(); // de cada celda rehecha: cuándo se cubrió por primera vez
      const cerca = (p, [x, y]) => Math.abs(p.cx - x) < LADO && Math.abs(p.cy - y) < LADO;
      for (const z of zonas) this.crecer(...z);
      for (const [x, y] of zonas) {
        for (let j = 0; j < LADO; j++) {
          for (let i = 0; i < LADO; i++) {
            const k = (y + j - this.y0) * this.w + x + i - this.x0;
            if (this.v[k] === 2) this.tejido--;
            this.v[k] = this.de[k] = 0;
            turno.set(k, -1);
          }
        }
      }
      for (const p of this.puestas) {
        if (!zonas.some(z => cerca(p, z))) continue;
        for (let j = 0; j < LADO; j++) {
          for (let i = 0; i < LADO; i++) {
            const k = (p.cy + j - this.y0) * this.w + p.cx + i - this.x0, antes = turno.get(k);
            if (antes === undefined) continue;
            const t = p.tej[j * LADO + i] ? 2 : 1;
            if (antes < 0) turno.set(k, p.turno * 256 + j * LADO + i);
            if (this.v[k] < t) {
              this.v[k] = t;
              if (t === 2) this.tejido++;
            }
            this.de[k] = p.isla;
          }
        }
      }
      this.rehacerOrilla(turno);
      this.sumas = null;
    }

    /** Las celdas rehechas, y las que las rodean, pueden volver a ser orilla. El orden es el de siempre. */
    rehacerOrilla(turno) {
      const tocadas = new Set(turno.keys()), w = this.w;
      for (const k of turno.keys()) for (const d of [1, -1, w, -w]) tocadas.add(k + d);
      const indice = ([x, y]) => (y - this.y0) * w + x - this.x0;
      this.orilla = this.orilla.filter(c => !tocadas.has(indice(c)));
      for (const k of tocadas) {
        if (!this.v[k]) continue;
        const x = k % w + this.x0, y = Math.floor(k / w) + this.y0;
        this.orilla.push([x, y, turno.get(k) ?? this.primerTurno(x, y)]);
      }
      this.orilla.sort((a, b) => a[2] - b[2]);
    }
    primerTurno(x, y) {
      const p = this.puestas.find(q => x >= q.cx && y >= q.cy && x < q.cx + LADO && y < q.cy + LADO);
      return p.turno * 256 + (y - p.cy) * LADO + x - p.cx;
    }

    /** Cuántas celdas de tejido conocido se verían desde un lugar. */
    apoyo(x, y) {
      const s = (this.sumas ??= this.sumar()), w = this.w, M = w + 1;
      const a = esquina(x) - this.x0, b = esquina(y) - this.y0;
      const x0 = Math.max(0, Math.min(w, a)), x1 = Math.max(0, Math.min(w, a + LADO));
      const y0 = Math.max(0, Math.min(this.h, b)), y1 = Math.max(0, Math.min(this.h, b + LADO));
      return s[y1 * M + x1] - s[y0 * M + x1] - s[y1 * M + x0] + s[y0 * M + x0];
    }
    sumar() {
      const { w, h, v } = this, M = w + 1, s = new Int32Array(M * (h + 1));
      for (let y = 0; y < h; y++) {
        let fila = 0;
        for (let x = 0; x < w; x++) {
          if (v[y * w + x] === 2) fila++;
          s[(y + 1) * M + x + 1] = s[y * M + x + 1] + fila;
        }
      }
      return s;
    }

    /** Bordes del tejido por donde se puede seguir: [celda x, celda y, hacia x, hacia y]. */
    bordes(vacias) {
      const L = [], quedan = [];
      for (const c of this.orilla) {
        const [cx, cy] = c, t = this.en(cx, cy) === 2;
        let abierta = false;
        for (const [a, b] of VECINAS) {
          if (this.en(cx + a, cy + b)) continue;
          abierta = true;
          if (t && !vacias?.has(clave(cx + a, cy + b))) L.push([cx, cy, a, b]);
        }
        if (abierta) quedan.push(c); // rodeada por los cuatro lados ya nunca vuelve a ser borde
      }
      this.orilla = quedan;
      return L;
    }
  }

  /** El mapa de estas fotos. previo: el de la vez anterior, para seguir desde ahí. */
  function cubrir(fotos, previo = null) {
    if (previo?.alDia(fotos)) return previo;
    const m = new Mapa();
    for (const f of fotos) m.poner(f);
    return m;
  }

  /** Qué ve la cámara en una posición: cuánto ya está cubierto y cuánto tejido nuevo hay. */
  function vista(mapa, x, y, tej) {
    let c = 0, t = 0, nu = 0;
    const cx = esquina(x), cy = esquina(y);
    for (let j = 0; j < LADO; j++) {
      for (let i = 0; i < LADO; i++) {
        const q = mapa.en(cx + i, cy + j);
        if (q) c++;
        if (!tej?.[j * LADO + i]) continue;
        t++;
        if (!q) nu++;
      }
    }
    return { cub: c / 256, tej: t / 256, nuevo: nu / 256 };
  }

  /** Huecos por donde sigue el tejido, uno por cada lugar de la red de fotos. */
  function buscarHuecos(mapa, bordes, islas) {
    const red = new Map();
    for (const [cx, cy, a, b] of bordes) {
      const id = mapa.de[(cy - mapa.y0) * mapa.w + cx - mapa.x0], o = islas[id] || { ox: 0, oy: 0 };
      const gi = Math.round(((cx + a + .5) * CEL - o.ox) / PASO);
      const gj = Math.round(((cy + b + .5) * CEL - o.oy) / PASO);
      const q = id + ':' + gi + ',' + gj, r = red.get(q);
      if (r) {
        r.n++;
        r.fx += cx + a;
        r.fy += cy + b;
        r.ix -= a;
        r.iy -= b;
      } else {
        const x = o.ox + gi * PASO, y = o.oy + gj * PASO;
        red.set(q, { x, y, n: 1, isla: id, fx: cx + a, fy: cy + b, ix: -a, iy: -b });
      }
    }
    // cada hueco debe conservar tejido conocido en su encuadre: sobre vidrio vacío no hay con qué orientarse
    for (const q of red.values()) {
      q.apoyo = mapa.apoyo(q.x, q.y);
      if (q.apoyo >= 30) continue;
      const h = Math.hypot(q.ix, q.iy) || 1, fx = (q.fx / q.n + .5) * CEL, fy = (q.fy / q.n + .5) * CEL;
      for (const s of [-170, -100, -30, 50, 130, 210]) {
        q.x = fx + q.ix / h * s;
        q.y = fy + q.iy / h * s;
        q.apoyo = mapa.apoyo(q.x, q.y);
        if (q.apoyo >= 30) break;
      }
    }
    return [...red.values()].filter(q => q.n > 1);
  }

  /** Qué tan caro es ir a un hueco desde (x, y). */
  function costo(mapa, q, { x, y, previo, castigo }) {
    // cruzar vidrio vacío hace perder el lugar: se prefiere un hueco al que se llega sin dejar de ver tejido
    let m = 99;
    for (const k of [.33, .66]) m = Math.min(m, mapa.apoyo(x + (q.x - x) * k, y + (q.y - y) * k));
    const cruce = m < 8 ? 700 : m < 16 ? 150 : 0;
    const mismo = previo && Math.hypot(previo.x - q.x, previo.y - q.y) < 30 ? 60 : 0;
    return Math.abs(q.x - x) + 1.35 * Math.abs(q.y - y) - Math.min(q.n, 10) * 12 - Math.min(q.apoyo, 40) * 3
      + cruce + (castigo?.(q) || 0) - mismo;
  }

  /** fotos: [{gx, gy, isla, tej}], islas: {id: {ox, oy}} con un origen fijo que no cambia al deshacer.
      antes: el mapa del plan anterior; se aprovecha y deja de valer por separado. */
  function planear(fotos, islas, op = {}) {
    const { x = 0, y = 0, isla = null, omitidos = [], limites = null, vacias = null } = op;
    const { forzado = null, previo = null, castigo = null, antes = null } = op;
    const mapa = cubrir(fotos, antes), bordes = mapa.bordes(vacias);
    const todos = buscarHuecos(mapa, bordes, islas);
    const om = q => omitidos.some(p => Math.hypot(p.x - q.x, p.y - q.y) < PASO * .55);
    const L = limites?.[isla] || {};
    const { x0: izq = -1e9, x1: der = 1e9, y0: arr = -1e9, y1: aba = 1e9 } = L;
    const fuera = q => q.x < izq || q.x > der || q.y < arr || q.y > aba;
    const abiertos = todos.filter(q => !om(q) && !fuera(q));
    let mejor = null, menos = 0;
    if (!forzado) {
      for (const q of abiertos) {
        if (isla != null && q.isla !== isla) continue;
        const c = costo(mapa, q, { x, y, previo, castigo });
        if (mejor && !(c < menos)) continue;
        mejor = q;
        menos = c;
      }
    }
    const conHuecos = abiertos.length ? 'abierto' : todos.length ? 'con_huecos' : 'completo';
    const estado = !fotos.length ? 'vacio' : !mapa.tejido ? 'sin_tejido' : conHuecos;
    const dejados = todos.length - abiertos.length;
    return { mapa, bordes, abiertos, dejados, objetivo: forzado || mejor, tejido: mapa.tejido, estado };
  }

  /** Fila de espera en la que siempre sale primero el más cercano; si empatan, el que llegó antes. */
  class Fila {
    constructor() { this.L = []; this.n = 0; }
    antes(a, b) { return a[0] < b[0] || a[0] === b[0] && a[2] < b[2]; }
    meter(d, k) {
      const L = this.L, q = [d, k, this.n++];
      let i = L.length;
      while (i) {
        const p = (i - 1) >> 1;
        if (!this.antes(q, L[p])) break;
        L[i] = L[p];
        i = p;
      }
      L[i] = q;
    }
    sacar() {
      const L = this.L, primero = L[0], q = L.pop();
      if (!L.length) return primero;
      let i = 0;
      for (;;) {
        let h = i * 2 + 1;
        if (h >= L.length) break;
        if (h + 1 < L.length && this.antes(L[h + 1], L[h])) h++;
        if (!this.antes(L[h], q)) break;
        L[i] = L[h];
        i = h;
      }
      L[i] = q;
      return primero;
    }
  }

  /** Camino hasta un hueco sin dejar de ver tejido conocido. Devuelve el siguiente punto al que ir. */
  function ruta(mapa, x, y, ox, oy) {
    const G = 80, m = 640;
    const libre = (a, b, c, d) => {
      const n = Math.ceil(Math.hypot(c - a, d - b) / 90);
      for (let k = 1; k < n; k++) if (mapa.apoyo(a + (c - a) * k / n, b + (d - b) * k / n) < 12) return false;
      return true;
    };
    if (libre(x, y, ox, oy)) return { x: ox, y: oy, directo: true };
    const x0 = Math.min(x, ox) - m, y0 = Math.min(y, oy) - m;
    const A = Math.ceil((Math.max(x, ox) + m - x0) / G), B = Math.ceil((Math.max(y, oy) + m - y0) / G);
    if (A * B > 6000) return { x: ox, y: oy };
    const N = A * B, dist = new Float32Array(N).fill(1e9), prev = new Int32Array(N).fill(-1);
    const hecho = new Uint8Array(N), co = new Uint8Array(N), cola = new Fila();
    const dentro = (v, tope) => Math.max(0, Math.min(tope - 1, Math.round(v / G)));
    const id = (a, b) => dentro(b - y0, B) * A + dentro(a - x0, A), s = id(x, y), f = id(ox, oy);
    dist[s] = 0;
    cola.meter(0, s);
    while (cola.L.length) {
      const [d, k] = cola.sacar();
      if (hecho[k]) continue;
      hecho[k] = 1;
      if (k === f) break;
      const kx = k % A, ky = k / A | 0;
      for (let b = -1; b <= 1; b++) {
        for (let a = -1; a <= 1; a++) {
          const u = kx + a, v = ky + b, q = v * A + u;
          if (!a && !b || u < 0 || v < 0 || u >= A || v >= B || hecho[q]) continue;
          if (!co[q]) co[q] = mapa.apoyo(x0 + u * G, y0 + v * G) >= 16 ? 1 : 12;
          const e = d + Math.hypot(a, b) * co[q];
          if (e >= dist[q]) continue;
          dist[q] = e;
          prev[q] = k;
          cola.meter(e, q);
        }
      }
    }
    const c = [];
    for (let k = f; k >= 0; k = prev[k]) c.push([x0 + k % A * G, y0 + (k / A | 0) * G]);
    c.reverse();
    let i = 1;
    while (i + 1 < c.length && libre(x, y, ...c[i + 1])) i++;
    const p = c[Math.min(i, c.length - 1)] || [ox, oy];
    return { x: p[0], y: p[1], cruza: dist[f] > 60 };
  }

  /** El recuadro que ocupan estas fotos: [izquierda, arriba, derecha, abajo]. */
  function marco(fotos) {
    const b = [1e9, 1e9, -1e9, -1e9], m = F / 2;
    for (const { gx, gy } of fotos) {
      if (gx - m < b[0]) b[0] = gx - m;
      if (gy - m < b[1]) b[1] = gy - m;
      if (gx + m > b[2]) b[2] = gx + m;
      if (gy + m > b[3]) b[3] = gy + m;
    }
    return b;
  }
  /** Fotos y tiempo para cubrir una muestra. lado en µm; upp: µm por píxel. */
  const SEG = { 4: 1.5, 10: 1.7, 20: 2, 40: 4, 100: 6 };
  function estimar(M, ancho, alto, upp = 20 / M) { const p = PASO * upp, n = Math.max(1, Math.ceil(ancho / p) * Math.ceil(alto / p)), k = Object.keys(SEG).map(Number).reduce((a, b) => Math.abs(b - M) < Math.abs(a - M) ? b : a); return { fotos: n, seg: n * SEG[k] }; }
  return { F, PASO, CEL, LADO, Mapa, clave, deClave, celda, cubrir, vista, planear, ruta, marco, estimar };
})();
