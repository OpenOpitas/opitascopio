/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Motor de escaneo. Entra una lectura de la imagen por cuadro; sale qué hacer y qué decir.
   No sabe si detrás hay un microscopio simulado o uno real: nunca recibe posiciones ni alturas verdaderas. */
Opitascopio.motor = (() => {
  const { c128, c64, c32, transformar, relajar } = Opitascopio.registro, { enderezar, orientar, Aprendiz, PLANA } = Opitascopio.lente, Pl = Opitascopio.plan, { F, PASO } = Pl, E64 = F / 64, E128 = F / 128;
  /* Una foto o la cámara pueden estar algo giradas respecto del lienzo. Estas dos pasan un corrimiento de la imagen
     a corrimiento del lienzo, y al revés. o: { ang, esc } de quien mira. */
  function mundo(o, x, y) {
    const e = 1 + (o.esc || 0), c = Math.cos(o.ang || 0) * e, s = Math.sin(o.ang || 0) * e;
    return [c * x - s * y, s * x + c * y];
  }
  function propio(o, x, y) {
    const e = 1 + (o.esc || 0), c = Math.cos(o.ang || 0) / e, s = Math.sin(o.ang || 0) / e;
    return [c * x + s * y, c * y - s * x];
  }
  const RECTO = { ang: 0, esc: 0 };
  /** Las láminas guardadas por versiones anteriores solo tienen la imagen ya girada. */
  const eje = f => (f.gc ? f : RECTO);
  /** Imagen de n x n a la mitad. Se escribe en o, para no gastar memoria nueva. */
  function reducir(g, n, o) {
    const m = n >> 1;
    for (let y = 0; y < m; y++) {
      for (let x = 0; x < m; x++) {
        const i = y * 2 * n + x * 2;
        o[y * m + x] = (g[i] + g[i + 1] + g[i + n] + g[i + n + 1]) / 4;
      }
    }
    return o;
  }
  const mitad = (g, o) => reducir(g, 128, o);
  const contar = v => {
    let n = 0;
    for (let i = 0; i < v.length; i++) n += v[i];
    return n;
  };
  const TANDA = 26; // cuántas fotos se comparan en un intento de reencuentro
  const VISTAZO = 40; // con más fotos, cuántas se miran por encima en cada cuadro
  const LISO = 1.4; // con menos detalle que esto no hay de qué agarrarse para seguir la imagen
  const CHICAS = 40; // fotos en pequeño que se tienen a la mano: más de las que se comparan en un intento
  const med = a => { const o = [...a].sort((x, y) => x - y); return o[o.length >> 1]; };

  class Motor {
    constructor({ M, upp, capacidades, guiado = true, ajustes = {} }) {
      Object.assign(this, { M, upp, cap: capacidades, guiado, aj: { auto: true, planos: true, dedo: false, seriados: false, ...ajustes } });
      this.fotos = []; this.islas = { 1: { ox: 0, oy: 0 } }; this.omitidos = []; this.limites = {}; this.vacias = new Set(); this.ops = []; this.sig = 1; this.forzado = null;
      this.med = new Opitascopio.nitidez.Medidor(); this.det = new Opitascopio.detectores.Detectores(); this.foco = new Opitascopio.foco.Foco({ M, capacidades, planos: this.aj.planos });
      this.pos = { x: 0, y: 0 }; this.isla = 1; this.vel = { x: 0, y: 0 }; this.ang = 0; this.esc = 0; this.key = null; this.estado = 'inicio'; this.t = null; this.fallos = 0; this.sitio = { x: 0, y: 0 };
      this.quieto = false; this.cq = 0; this.ult = -9; this.ultPos = null; this.esperaMov = null; this.vs = [.9]; this.cache = new Map(); this.rec = null; this.gananciaAviso = 0; this.perdidoDesde = 0; this.eventos = []; this.desv = null; this.nuevaIsla = false; this.rechazos = 0; this.lente = this.aj.calmado ? new Aprendiz() : null; this.crudas = new Map(); this.chicas = new Map(); this.porFundir = []; this.parecidas = []; this.gChica = new Float32Array(4096); this.gRecta = new Float32Array(16384); this.gEnderezada = new Float32Array(4096); this.g32 = new Float32Array(1024); this.gEntera = new Float32Array(16384); this.bolsa = []; this.acerca = null; this.cadena = false; this.replan();
    }
    /** ¿Hay que preguntar si es el mismo corte? seriados: true varios, false uno solo, null no se sabe. */
    dudaCorte(v, lejos) { return this.aj.seriados !== false && lejos || v < this.tipica - .035; }
    /** Pasó por vidrio vacío: ya se sabe cómo es la luz sola. Se corrige también lo que se creyó tejido en las fotos anteriores. */
    aprenderFondo(rgb, ruido) {
      const g = this.det.gan;
      this.det.fijarFondo(rgb);
      for (const f of this.fotos) {
        if (!f.blq) continue;
        // hasta la 1.2.0 una foto podía guardarse con una cuenta de la luz imposible
        const luz = this.det.luzPosible(f.blq.m, (f.gan || 1) / g), t = this.det.mascara(f.blq.m, f.blq.t, ruido, luz);
        for (let k = 0; f.fija && k < 256; k++) {
          const x = (k % 16 + .5) / 16 - f.fija.x, y = ((k >> 4) + .5) / 16 - f.fija.y;
          if (Math.hypot(x, y) < f.fija.r + .05) t[k] = 0;
        }
        f.tej = t;
      }
      this.replan();
      this.eventos.push('fondo');
    }
    /** Cómo deforma la imagen el conjunto de ocular y teléfono. */
    get forma() { return this.lente?.forma ?? PLANA; }
    get tipica() { return med(this.vs.slice(-15)); }
    replan() { this.plan = Pl.planear(this.fotos, this.islas, { x: this.pos.x, y: this.pos.y, isla: this.estado === 'siguiendo' ? this.isla : null, omitidos: this.omitidos, limites: this.limites, vacias: this.vacias, forzado: this.forzado || this.acerca, previo: this.plan?.objetivo, antes: this.plan?.mapa, castigo: q => 800 * (this.fallidas?.filter(p => Math.hypot(p.x - q.x, p.y - q.y) < 160).length || 0) }); this.tRuta = -9; }
    /** Se perdió camino a un hueco: la próxima vez se prefiere otro, y tras cuatro intentos se deja para revisar. */
    tropiezo() { const o = this.plan.objetivo; if (!o || this.forzado) return; (this.fallidas ||= []).push({ x: o.x, y: o.y }); if (this.fallidas.filter(p => Math.hypot(p.x - o.x, p.y - o.y) < 160).length >= 4) { this.omitidos.push({ x: o.x, y: o.y, isla: o.isla, solo: true }); this.eventos.push('hueco_dificil'); } this.replan(); }
    /** Una foto a 128, lista para comparar. Cada una pesa 1,4 MB: se tienen diez, y la más vieja presta su lugar. */
    preparada(nombre, g) {
      const L = this.cache, ya = L.get(nombre);
      if (ya) {
        L.delete(nombre); // vuelve al final: nunca se presta el lugar de una que se acaba de pedir
        L.set(nombre, ya);
        return ya;
      }
      let lugar;
      if (L.size > 10) {
        const vieja = L.keys().next().value;
        lugar = L.get(vieja);
        L.delete(vieja);
      }
      this.gEntera.set(g);
      const p = c128.preparar(this.gEntera, null, false, lugar);
      L.set(nombre, p);
      return p;
    }
    p128(f) { return this.preparada(f.id, f.g128); }
    /** La foto tal como la vio la cámara, sin girar: así se compara con lo que la cámara ve ahora. */
    p128c(f) { return !f.gc || f.gc === f.g128 ? this.p128(f) : this.preparada('c' + f.id, f.gc); }
    /** La foto en pequeño, lista para comparar. Cada una pesa 0,4 MB: solo se guardan las últimas que se usaron. */
    p64(f) {
      const L = this.chicas, o = f.gc ?? f.g128;
      let c = L.get(f.id);
      if (c && c.de === o) {
        L.delete(f.id); // vuelve al final: la que lleva más tiempo sin usarse queda primera
        L.set(f.id, c);
        return c.k;
      }
      if (c) L.delete(f.id);
      else if (L.size >= CHICAS) {
        const vieja = L.keys().next().value;
        c = L.get(vieja);
        L.delete(vieja);
      }
      c = { de: o, k: c64.preparar(mitad(o, this.gChica), null, false, c?.k) };
      L.set(f.id, c);
      return c.k;
    }
    /** El cuadro de ahora en pequeño y sin la deformación del lente. Se conserva: la búsqueda lo vuelve a usar. */
    enderezado64(plano64) {
      const g = enderezar(plano64, 64, this.forma, this.gEnderezada);
      if (g !== this.gEnderezada) this.gEnderezada.set(g);
      return this.gEnderezada;
    }
    /** Dónde preparar el cuadro de ahora: un lugar que ya nadie esté usando. */
    lugarLibre() {
      const usados = [this.kAhora, this.kAntes, this.key?.k, this.rec?.k, this.pregunta?.k];
      const libre = this.bolsa.find(k => !usados.includes(k));
      if (libre) return libre;
      const k = c64.nueva();
      this.bolsa.push(k);
      return k;
    }

    /** Un cuadro. lec: salida del lector. t: segundos. Devuelve el estado que necesita la pantalla. */
    procesar(lec, t) {
      if (this.sal && (this.repetida(lec.g64) || this.cortada(lec.g64, t))) return this.igualQueAntes();
      this.ultG = lec.g64;
      const dt = this.t == null ? .05 : Math.max(.001, t - this.t); this.t = t; this.eventos = [];
      const ruido = this.med.R ? Math.sqrt(this.med.R[0] / 20) : 2, tej = this.det.tejido(lec.rgb, ruido), hay = contar(tej) / 256, plano = this.det.aplanar(lec.g128, 128), otra = this.lente?.mirar(plano, t) && this.cambiarForma(), plano64 = this.plano64 = this.det.aplanar(lec.g64, 64), k = this.kAhora = c64.preparar(this.enderezado64(plano64), this.det.tapa64, this.det.bandas > .12, this.lugarLibre()), p0 = { ...this.pos }, e0 = this.estado; lec = { ...lec, g128: enderezar(plano, 128, this.forma, this.gRecta), plano, crudo128: lec.g128 }; this.lec = lec; this.tej = tej; this.textura = k.textura; this.g64 = lec.g64; this.hay = hay;
      this.seguir(k, hay, dt);
      if (this.estado === 'perdido') {
        this.mirarPorEncima();
        this.buscar(k, lec);
        this.reponerLuz();
      }
      if (!this.det.medido && this.estado === 'vidrio' && this.det.vidrioSeguro(lec.rgb)) this.aprenderFondo(lec.rgb, ruido);
      this.tQuieto = this.quieto ? (this.tQuieto || 0) + dt : 0;
      const zona = this.zonas(tej, this.desvUsado); this.desvUsado = this.desv = this.elegirParches(tej);
      let m = this.m; if (lec.parches) { m = this.m = this.med.medir(lec.parches, { quieto: this.quieto && !this.foco.barrido, hay: zona }); }
      const borroso = m?.n != null && m.n < .3;
      // ¿la muestra cambió de lugar? sinTemblor: muy borrosa, la posición tiembla unos píxeles aunque esté quieta.
      // Si eso contara como moverse, la guía del enfoque volvería a empezar cada segundo y nunca diría qué girar
      const corrida = Math.hypot(this.pos.x - this.sitio.x, this.pos.y - this.sitio.y);
      const margen = this.aj.calmado && !(borroso && this.aj.sinTemblor) ? 5 : 16;
      if (corrida > margen || this.estado !== this.estPrev) {
        this.sitio = { ...this.pos };
        this.foco.nuevoSitio(t);
        this.foco.V = this.foco.V || 0;
      }
      this.estPrev = this.estado;
      const s = this.sen = this.det.mirar({ g128: lec.crudo128, g64: lec.g64, liso: lec.plano }, { mov: e0 === 'siguiendo' && this.estado === e0 && this.fallos === 0 ? { dx: (this.pos.x - p0.x) / E128, dy: (this.pos.y - p0.y) / E128 } : this.quieto ? { dx: 0, dy: 0 } : null, dt, borroso }), v = this.v = Pl.vista(this.plan.mapa, this.pos.x, this.pos.y, tej);
      this.bloqueo = s.telefono ? 'telefono' : s.fija?.tipo === 'burbuja' && !this.aceptada?.burbuja ? 'burbuja' : s.fija?.tipo === 'mota' && !this.aceptada?.mota ? 'mota' : s.brillo < 34 ? 'oscuro' : s.parpadeo && !this.aceptada?.parpadeo ? 'parpadeo' : this.luzCambio && !this.aceptada?.luz ? 'luz' : null;
      const lugar = this.enLugar = this.estado === 'siguiendo' && !this.bloqueo && !this.pregunta && this.conviene(v), vel = Math.hypot(this.vel.x, this.vel.y); this.rapidez = vel;
      const f = this.f = lec.parches ? this.foco.evaluar(m, { t, dt, textura: this.textura, refTextura: this.refTex, quieto: this.cq > 1 && vel < 60, exigir: lugar && vel < 120 || this.estado === 'perdido' && hay > .1 && (m.n ?? 0) < .4 }) : { ...this.f, orden: null, copiar: [] };
      // vidrio visto con la muestra quieta: ya no hace falta fotografiarlo
      if (this.estado === 'siguiendo' && this.cq >= 4 && this.cq % 6 === 4 && this.fotos.length && !this.bloqueo) { let nuevas = 0; const ob = this.plan.objetivo, migajas = ob && !this.forzado && Math.hypot(ob.x - this.pos.x, ob.y - this.pos.y) < 60 && v.nuevo <= .02; const cx = Math.round((this.pos.x - F / 2) / 40), cy = Math.round((this.pos.y - F / 2) / 40); for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { if (tej[j * 16 + i] && !migajas) continue; const q = Pl.clave(cx + i, cy + j); if (!this.vacias.has(q)) { this.vacias.add(q); nuevas++; } } if (nuevas) this.replan(); }
      // la platina llegó a su tope: la persona mueve, pero el hueco no se acerca
      const ob = this.plan.objetivo; if (this.estado === 'siguiendo' && ob && !lugar && !this.bloqueo) { const d = Math.hypot(ob.x - this.pos.x, ob.y - this.pos.y), c = ob.x + ',' + ob.y; if (c !== this.obC || d < this.obD - 25) { this.obC = c; this.obD = d; this.obT = t; } this.sinAvance = t - this.obT; this.aleja = d > this.obD + 150 && !this.camino; } else { this.obT = t; this.sinAvance = 0; this.aleja = false; }
      if (this.estado === 'siguiendo' && ob && t - (this.tRuta ?? -9) > .8) { this.tRuta = t; this.camino = Pl.ruta(this.plan.mapa, this.pos.x, this.pos.y, ob.x, ob.y); } const ir = ob ? this.camino || ob : null;
      let tomar = null; const calma = this.aj.calmado ? this.cq > 4 && vel < 90 : this.M >= 40 ? this.cq > 3 : vel < 420; // con una cámara real, solo con la imagen quieta
      // hay tejido que aún no se pudo medir: se espera un poco por una medida mejor antes de darlo por bueno
      const sinMedir = m?.zonas?.some((q, i) => q.motivo === 'sin_detalle' && !(this.foco.best[i] > .3)); this.tNd = lugar && sinMedir ? (this.tNd || 0) + dt : 0;
      if (lugar && f.listo && calma && (!sinMedir || this.tNd > 1.2) && this.aj.auto && t - this.ult > (this.aj.calmado ? 1 : .55) && !this.foco.barrido) tomar = this.capturar(lec);
      this.seguirFundiendo();
      return this.sal = { ir, sinAvance: this.sinAvance, aleja: this.aleja, pregunta: this.pregunta, estado: this.estado, pos: this.pos, medida: m, foco: f, vista: v, senales: s, bloqueo: this.bloqueo, lugar, tomar, orden: f?.orden, eventos: this.eventos, plan: this.plan };
    }

    /** La cámara repitió el cuadro (teléfono lento): no aporta nada nuevo. */
    repetida(g) {
      if (!this.ultG) return false;
      for (let i = 0; i < 4096; i += 37) if (g[i] !== this.ultG[i]) return false;
      return true;
    }
    /** El teléfono apaga la cámara un momento al abrir sus controles, al empezar a grabar la pantalla o con una
        llamada, y la imagen llega negra. La lámina no se movió: se espera, en vez de dar el lugar por perdido. */
    cortada(g, t) {
      for (let i = 0; i < 4096; i += 37) {
        if (g[i] < 6) continue;
        this.tNegro = null;
        return false;
      }
      this.tNegro ??= t;
      if (t - this.tNegro > 5) return false; // demasiado para un corte: la lámpara está apagada o hay algo delante
      this.t = t;
      this.vel = { x: 0, y: 0 };
      return true;
    }
    igualQueAntes() {
      const { foco } = this.sal;
      return {
        ...this.sal, pregunta: this.pregunta, estado: this.estado, tomar: null, orden: null, eventos: [], repetido: true,
        foco: foco && { ...foco, copiar: [] },
      };
    }

    /* ---- seguimiento ---- */
    seguir(k, hay, dt) {
      const antes = this.kAntes; this.kAntes = k; if (this.estado !== 'siguiendo' && antes) { const r = c64.comparar(antes, k, { radio: 8, min: .3 }); this.arrastrar(r); this.quieto = this.textura < LISO || r.v > .5 && Math.hypot(r.dx, r.dy) < .35; this.cq = this.quieto ? this.cq + 1 : 0; }
      const nuevaKey = () => { this.key = this.referencia(k); };
      if (this.estado === 'inicio') { nuevaKey(); this.estado = 'siguiendo'; return; }
      if (this.estado === 'vidrio') { if (hay > .1) { this.estado = this.fotos.length ? 'perdido' : 'siguiendo'; this.perdidoDesde = this.t; if (!this.fotos.length) nuevaKey(); } return; }
      if (this.estado !== 'siguiendo') return;
      // sin tejido a la vista, lo único que se parece entre cuadros es la sombra de la lámpara, que no se mueve: no sirve para seguir
      this.sinTej = hay < .03 ? (this.sinTej || 0) + dt : 0; if (this.fotos.length && this.sinTej > .45) { this.sinTej = this.fallos = 0; this.vel = { x: 0, y: 0 }; this.quieto = false; this.cq = 0; this.estado = 'vidrio'; this.desdeVidrio = true; this.tVid = this.t; this.tropiezo(); return; }
      const [qx, qy] = propio(this.key, this.pos.x - this.key.x + this.vel.x * dt, this.pos.y - this.key.y + this.vel.y * dt), r = c64.comparar(this.key.k, k, { x: qx / E64, y: qy / E64, radio: 3 + Math.min(12, dt * 45) + this.fallos * 2.5 + Math.hypot(this.vel.x, this.vel.y) * dt / E64 * .8, min: .1 });
      const bueno = r.cel >= 3 && this.textura > LISO && r.v > .45; this.ajuste = r.v;
      if (bueno) {
        const [mx, my] = mundo(this.key, r.dx * E64, r.dy * E64), x = this.key.x + mx, y = this.key.y + my, d = Math.hypot(x - this.pos.x, y - this.pos.y); this.vel = { x: this.vel.x * .4 + (x - this.pos.x) / dt * .6, y: this.vel.y * .4 + (y - this.pos.y) / dt * .6 }; this.pos = { x, y }; this.fallos = 0; this.luz(r); this.quieto = d < (this.aj.calmado ? 5 : 3); this.cq = this.quieto ? this.cq + 1 : 0;
        const o = c64.solape(r.dx, r.dy); if (o < .55 || (r.v < .72 && this.quieto && this.cq > 3)) { this.anclar(k); nuevaKey(); } else if (this.cq === 3 || this.t - (this.tAncla || 0) > .4) this.anclar(k);
      } else if (this.puente(antes, k, dt)) { this.anclar(k); nuevaKey(); } else {
        this.quieto = false; this.cq = 0; this.fallos++; this.pos = { x: this.pos.x + this.vel.x * dt * .8, y: this.pos.y + this.vel.y * dt * .8 }; this.vel = { x: this.vel.x * .8, y: this.vel.y * .8 };
        if (this.fallos >= 6) { this.fallos = 0; this.vel = { x: 0, y: 0 }; if (hay < .05) { this.estado = 'vidrio'; this.desdeVidrio = true; this.tVid = this.t; this.tropiezo(); } else if (!this.fotos.length) nuevaKey(); else this.perderse('perdido'); }
      }
      if (!this.fotos.length && hay < .02 && this.fallos > 2) { nuevaKey(); this.fallos = 0; }
    }
    referencia(k) { return { k, p: this.plano64, x: this.pos.x, y: this.pos.y, ang: this.ang, esc: this.esc, g: this.g64, gan: this.det.gan }; }
    /** La referencia ya no se reconoce, pero la imagen anterior sí: se sigue el movimiento de una a otra.
        La posición puede correrse un poco; se corrige en cuanto aparece una foto conocida. */
    puente(antes, k, dt) {
      if (!antes || this.fallos || this.textura <= LISO) return false;
      const [qx, qy] = propio(this, this.vel.x * dt, this.vel.y * dt);
      const r = c64.comparar(antes, k, { x: qx / E64, y: qy / E64, radio: 4 + Math.min(14, dt * 50), min: .15 });
      if (r.v < .55 || r.cel < 3) return false;
      const [x, y] = mundo(this, r.dx * E64, r.dy * E64);
      this.vel = { x: this.vel.x * .4 + x / dt * .6, y: this.vel.y * .4 + y / dt * .6 };
      this.pos = { x: this.pos.x + x, y: this.pos.y + y };
      this.quieto = Math.hypot(x, y) < (this.aj.calmado ? 5 : 3);
      this.cq = this.quieto ? this.cq + 1 : 0;
      return true;
    }
    perderse(motivo) {
      this.estado = 'perdido';
      this.perdidoDesde = this.t;
      this.rec = this.acerca = null;
      this.cadena = true;
      this.eventos.push(motivo);
      this.tropiezo();
    }
    /** Aun perdido se lleva la cuenta de cuánto se ha movido: al reencontrarse, se sabe si el lugar es posible. */
    arrastrar(r) {
      if (this.estado !== 'perdido') return;
      if (r.v < .5) { this.cadena = false; return; }
      const [x, y] = mundo(this, r.dx * E64, r.dy * E64);
      this.pos = { x: this.pos.x + x, y: this.pos.y + y };
    }
    /** Cambio de luz: el mismo tejido, en el mismo lugar, se ve más claro u oscuro. Se compensa solo y se avisa si es grande. */
    luz(r) {
      const K = this.key;
      if (!K.g) return;
      const dx = Math.round(r.dx), dy = Math.round(r.dy), S = this.det.plano?.[64];
      let a = 0, b = 0;
      // Se compara ya sin la sombra del ocular. Casi siempre un lado se ve más oscuro: el mismo tejido cambia de brillo
      // solo por pasar de un lado al otro, y tomarlo por un cambio de lámpara se acumulaba a lo largo de la lámina
      for (let y = Math.max(0, dy); y < Math.min(64, 64 + dy); y += 2) {
        for (let x = Math.max(0, dx); x < Math.min(64, 64 + dx); x += 2) {
          const i = y * 64 + x, j = i - dy * 64 - dx;
          a += K.g[i] * (S ? S[i] : 1);
          b += this.g64[j] * (S ? S[j] : 1);
        }
      }
      const g = K.gan * b / Math.max(1, a);
      if (Math.abs(Math.log(g / this.det.gan)) < .05) return;
      this.det.avisarCambio();
      this.det.gan += (g - this.det.gan) * .4;
      if (Math.abs(Math.log(this.det.gan / (this.ganBase ||= 1))) > .2) { this.luzVista = true; this.ganBase = this.det.gan; this.eventos.push('luz'); }
    }
    /** Lleva un rato perdido. Si la cuenta de la luz no cuadra con lo que se ve, se empieza de nuevo con lo de ahora:
        con ella mal, la imagen queda sin contraste y ningún lugar se reconoce por más que se busque. */
    reponerLuz() {
      if (this.estado !== 'perdido' || this.t - Math.max(this.perdidoDesde, this.tLuz ?? -9) < 1.5) return;
      this.tLuz = this.t;
      if (!this.det.reponerLuz()) return;
      this.ganBase = this.det.gan;
      this.olvidarPista();
    }
    /** Lo que se creyó reconocer no era. */
    olvidarPista() {
      this.rec = null;
      this.confirma = false;
    }
    /** Corrige la deriva comparando con la foto guardada más cercana. */
    anclar(k) {
      this.tAncla = this.t;
      let f = null; for (const q of this.fotos) if (q.isla === this.isla) { const d = Math.hypot(q.gx - this.pos.x, q.gy - this.pos.y); if (d < 330 && (!f || d < f.d)) f = { q, d }; } if (!f) return;
      const [qx, qy] = propio(eje(f.q), this.pos.x - f.q.gx, this.pos.y - f.q.gy), r = c64.comparar(this.p64(f.q), k, { x: qx / E64, y: qy / E64, radio: 6, min: .12 });
      if (r.v > .7) { const [mx, my] = mundo(eje(f.q), r.dx * E64, r.dy * E64), x = f.q.gx + mx, y = f.q.gy + my, dx = x - this.pos.x, dy = y - this.pos.y; if (this.key) { this.key.x += dx; this.key.y += dy; } this.pos = { x, y }; }
    }
    /** Una mirada rápida, con la imagen muy pequeña, a unas cuantas fotos en cada cuadro. Repartido así, ni con
        miles de fotos se nota un tirón. Deja anotadas las que más se parecen. */
    mirarPorEncima() {
      const L = this.fotos, i0 = this.iBusca || 0;
      if (this.hay < .1) this.parecidas = []; // sobre vidrio no hay nada que reconocer
      if (L.length <= TANDA || this.hay < .1) return;
      const yo = this.k32 = c32.preparar(reducir(this.gEnderezada, 64, this.g32), null, false, this.k32);
      for (let j = 0; j < Math.min(VISTAZO, L.length); j++) {
        const f = L[(i0 + j) % L.length];
        this.parecidas.push({ f, v: c32.pico(this.preparar32(f), yo, .3) });
      }
      this.iBusca = (i0 + VISTAZO) % L.length;
    }
    preparar32(f) {
      const chica = reducir(mitad(f.gc ?? f.g128, this.gChica), 64, this.g32);
      return this.otra32 = c32.preparar(chica, null, false, this.otra32);
    }
    /** Con qué fotos comparar en este intento. Si son pocas, con todas. Si son muchas: primero donde el intento
        anterior creyó reconocer el lugar, después las cercanas a donde se perdió y las que más se parecieron en la
        mirada rápida. Así se tarda casi lo mismo con cincuenta fotos que con mil. */
    candidatas() {
      const L = this.fotos;
      if (L.length <= TANDA) {
        const i0 = this.iBusca || 0;
        this.iBusca = (i0 + L.length) % L.length;
        return L.map((_, j) => L[(i0 + j) % L.length]);
      }
      const elegidas = new Set();
      const cercanas = (p, cuantas) => {
        const orden = L.map(f => ({ f, d: Math.hypot(f.gx - p.x, f.gy - p.y) })).sort((a, b) => a.d - b.d);
        for (const { f } of orden.slice(0, cuantas)) elegidas.add(f);
      };
      if (this.rec) cercanas(this.rec, 6);
      cercanas(this.pos, 5);
      this.parecidas.sort((a, b) => b.v - a.v);
      for (const { f } of this.parecidas) {
        if (elegidas.size >= 18) break;
        if (L.includes(f)) elegidas.add(f);
      }
      this.parecidas = [];
      return [...elegidas];
    }
    /** Perdido: compara lo que se ve con las fotos. Exige parecido alto, sin rival y dos aciertos seguidos. */
    buscar(k, lec) {
      if (this.t - (this.tBusca || -9) < .22 || this.hay < .1) return;
      this.tBusca = this.t;
      if (this.textura <= LISO) return this.olvidarPista(); // sin detalle no se podría seguir: se soltaría enseguida
      const c = this.candidatas().map(f => {
        const r = c64.comparar(this.p64(f), k, { min: .3 }), [mx, my] = mundo(eje(f), r.dx * E64, r.dy * E64);
        return { f, v: r.v, unico: r.unico, cel: r.cel, x: f.gx + mx, y: f.gy + my, dx: r.dx, dy: r.dy };
      });
            c.sort((a, b) => b.v - a.v); const m = c[0]; if (!m) return; const rival = c.find(q => Math.hypot(q.x - m.x, q.y - m.y) > 90)?.v ?? -1; this.parecidoMax = m.v;
      // en tejido real el parecido es menor que en uno dibujado, pero el lugar correcto no tiene rival
      const claro = this.lente && m.v > .45 && m.v - rival > .18 && m.unico > .4 && m.cel >= 16;
      if (!claro && (m.v < .72 || m.v - rival < .12 || m.unico < .2 || m.cel < 6)) return this.olvidarPista();
      const v = c128.parecido(this.p128c(m.f), this.k128 = c128.preparar(lec.g128, this.det.tapa, false, this.k128), m.dx * 2, m.dy * 2); this.parecidoFino = v; if (v < (claro ? .3 : .5)) return this.olvidarPista();
      // segunda prueba: la imagen se movió y la posición deducida se movió lo mismo
      let si = false; if (this.rec) { const r = c64.comparar(this.rec.k, k, { min: .2 }), [mx, my] = mundo(eje(m.f), r.dx * E64, r.dy * E64), ex = this.rec.x + mx, ey = this.rec.y + my, mov = Math.hypot(r.dx, r.dy) * E64; si = r.v > .5 && Math.hypot(ex - m.x, ey - m.y) < 40 && (mov > 40 || (m.v > .82 && m.unico > .35 && ++this.rec.n > 1) || (claro && ++this.rec.n > 3)); this.confirma = !si && mov < 40; }
      if (si) { this.confirma = false;
        // tras cruzar vidrio puede ser otro corte casi idéntico: ningún parecido lo descarta, así que se pregunta
        // sin cruzar vidrio el tejido es continuo: volver a lo ya escaneado es lo normal y no hay nada que preguntar
        const posible = 350 + (this.cadena ? 0 : 300 * (this.t - this.perdidoDesde));
        const salto = !this.sinRef && (this.desdeVidrio || this.aj.seriados) && Math.hypot(m.x - this.pos.x, m.y - this.pos.y) > posible, cruzo = this.desdeVidrio && this.t - (this.tVid ?? -9) > 3 || this.sinRef && this.aj.seriados;
        if (!this.mismoCorte && this.dudaCorte(this.desdeVidrio && (this.m?.n ?? 0) > .75 && !m.f.mala ? v : 1, salto || cruzo)) { this.pregunta = { x: m.x, y: m.y, isla: m.f.isla, k }; return; }
        this.desdeVidrio = this.mismoCorte = this.sinRef = false; this.pregunta = null; this.pos = { x: m.x, y: m.y }; this.isla = m.f.isla; this.vel = { x: 0, y: 0 }; this.ang = eje(m.f).ang; this.esc = eje(m.f).esc; this.key = this.referencia(k); this.estado = 'siguiendo'; this.rec = null; this.casi = 0; this.eventos.push('reencontrado'); this.replan(); } else if (!this.rec || Math.hypot(this.rec.x - m.x, this.rec.y - m.y) > 600) this.rec = { x: m.x, y: m.y, k, n: 0 };
    }
    /** Respuesta a «¿es el mismo corte?». Dos fragmentos que la persona separó no se vuelven a unir solos. */
    soloUno() { this.aj.seriados = false; this.responderCorte(true); }
    responderCorte(mismo) { const p = this.pregunta; this.pregunta = null; if (p?.fusion) { if (mismo) { this.juntar(p.fusion); this.replan(); } else { this.islas[p.fusion.de].distinta = true; } return; } if (mismo) { this.mismoCorte = true; this.rec = null; } else { this.desdeVidrio = false; this.islas[this.empezarFragmento()].distinta = true; } }
    /** La persona dice que esto es otro pedazo de tejido: se coloca aparte, con posición aproximada. */
    empezarFragmento(k) {
      const id = Math.max(0, ...Object.keys(this.islas).map(Number)) + 1; let x = 0, y = 0; if (this.fotos.length) { const b = Pl.marco(this.fotos); x = b[2] + 520; y = (b[1] + b[3]) / 2; }
      this.islas[id] = { ox: x, oy: y, aprox: this.fotos.length > 0 }; this.isla = id; this.pos = { x, y }; this.vel = { x: 0, y: 0 }; this.estado = 'inicio'; this.nuevaIsla = true; this.pregunta = null; this.rec = null; this.replan(); return id;
    }

    /* ---- dónde medir y cuándo conviene una foto ---- */
    elegirParches(tej) { return Array.from({ length: 9 }, (_, z) => { const cx = (z % 3 + .5) * F / 3, cy = ((z / 3 | 0) + .5) * F / 3; let m = null; for (const dy of [0, -60, 60]) for (const dx of [0, -60, 60]) { const c = this.cobertura(tej, cx + dx, cy + dy); if (!m || c > m[2] + .05) m = [dx, dy, c]; } return m; }); }
    cobertura(tej, x, y) { let n = 0, t = 0; for (let v = Math.floor((y - 31) / 40); v <= Math.floor((y + 31) / 40); v++) for (let u = Math.floor((x - 31) / 40); u <= Math.floor((x + 31) / 40); u++) { n++; t += u >= 0 && v >= 0 && u < 16 && v < 16 ? tej[v * 16 + u] : 0; } return t / n; }
    zonas(tej, d) { return Array.from({ length: 9 }, (_, z) => { const c = this.cobertura(tej, (z % 3 + .5) * F / 3 + (d?.[z][0] || 0), ((z / 3 | 0) + .5) * F / 3 + (d?.[z][1] || 0)); return c < .7 ? 0 : c; }); }
    conviene(v) {
      if (this.esperaMov) { if (Math.hypot(this.pos.x - this.esperaMov.x, this.pos.y - this.esperaMov.y) < 90) return false; this.esperaMov = null; }
      const propias = this.fotos.some(f => f.isla === this.isla); if (!propias) return v.tej > .12;
      if (this.ultPos && !this.forzado && Math.hypot(this.pos.x - this.ultPos.x, this.pos.y - this.ultPos.y) < 60) return false;
      const o = this.plan.objetivo, cerca = o && Math.hypot(o.x - this.pos.x, o.y - this.pos.y) < (this.M >= 40 || this.aj.dedo || this.aj.calmado ? 75 : 50); if (this.forzado) return !!cerca;
      if (this.acerca) return !!cerca || this.tQuieto > .7 && v.cub > .4 && v.nuevo > .05;
      // con guía solo se dispara en el hueco indicado, salvo que la persona se quede un rato en otro lugar a propósito
      if (this.aj.calmado && this.guiado && o && !cerca && !(this.tQuieto > .7 && v.nuevo > .18)) return false;
      return (cerca && v.nuevo > .02 && v.tej > .05) || (v.cub > .12 && v.cub < (this.guiado && !this.aj.dedo ? .66 : .74) && v.nuevo > .05);
    }

    /** Cuánto giró o se acercó el teléfono respecto de las fotos vecinas. */
    orientarse(lec, cerca) {
      const vecinas = cerca.slice(0, 2).map(({ f }) => (
        { g: f.g128, dx: (this.pos.x - f.gx) / E128, dy: (this.pos.y - f.gy) / E128 }
      ));
      const r = orientar(lec.g128, vecinas, { ang: this.ang, esc: this.esc });
      if (r.nota < 0.5) return; // no parecen el mismo tejido: no enseña nada
      this.ang = r.ang;
      this.esc = r.esc;
    }
    /** Se conoce mejor la deformación: se rehace lo que se había enderezado con la anterior. */
    cambiarForma() {
      for (const f of this.fotos) {
        const g = this.crudas.get(f.id);
        if (!g) continue;
        const recta = enderezar(g, 128, this.forma), limpia = v => Math.max(0, Math.min(255, v));
        f.gc = Uint8Array.from(recta, limpia);
        f.g128 = f.ang || f.esc ? Uint8Array.from(transformar(recta, 128, f.ang, 1 + f.esc), limpia) : f.gc;
        f.forma = [...this.forma];
      }
      if (this.lente.maduro) this.crudas.clear();
      this.cache.clear();
      this.chicas.clear();
      this.kAntes = null;
      if (this.key?.p) this.key.k = c64.preparar(enderezar(this.key.p, 64, this.forma), this.det.tapa64);
      this.eventos.push('forma');
    }
    /** La foto no encajó tan lejos: antes de darse por perdido, se pide una más cerca de lo ya capturado. */
    acercarse(f) {
      const x = this.pos.x - f.gx, y = this.pos.y - f.gy, d = Math.hypot(x, y);
      if (this.acerca || d < 330) return false;
      this.acerca = { x: f.gx + x / d * 290, y: f.gy + y / d * 290, isla: f.isla };
      this.eventos.push('acercar');
      this.replan();
      return true;
    }

    /* ---- tomar, sustituir, omitir, deshacer ---- */
    capturar(lec = this.lec, { forzar = false } = {}) {
      if (!lec || !this.tej) return null;
      const isla = this.isla, vecinas = this.fotos.filter(f => f.isla === isla), z = this.m?.zonas || [], pila = this.aj.planos && this.foco.pila, nz = z.map((q, i) => q.v == null && !this.foco.best[i] ? null : pila ? Math.max(this.foco.best[i], q.v || 0) : q.v);
      const malas = nz.filter(v => v != null && v < .36).length, foto = { id: this.sig, isla, gx: this.pos.x, gy: this.pos.y, ang: this.ang, esc: this.esc, nz, mala: malas >= 2, planos: pila, aceptada: forzar && malas > 0,
        // hay tejido pero sin detalle que medir: puede ser liso o estar totalmente borroso, y una imagen sola no lo distingue
        nd: z.map((q, i) => q.motivo === 'sin_detalle' && !(this.foco.best[i] > .3) ? i : -1).filter(i => i >= 0), tej: Uint8Array.from(this.tej), blq: { m: this.det.blq.m, t: this.det.blq.tex }, gan: this.det.gan, brillo: this.sen?.brillo, t: Date.now(), g128: null, uniones: [], fija: this.det.fija ? { ...this.det.fija } : null };
      let g = lec.g128; const cerca = vecinas.map(f => ({ f, o: c128.solape((f.gx - this.pos.x) / E128, (f.gy - this.pos.y) / E128) })).filter(q => q.o > .1).sort((a, b) => b.o - a.o).slice(0, 5);
      if (cerca.length) {
        const previa = { ang: this.ang, esc: this.esc };
        if (this.lente) this.orientarse(lec, cerca);
        const prueba = (ang, esc, lista) => { const h = transformar(lec.g128, 128, ang, 1 + esc), p = this.k128 = c128.preparar(h, this.det.tapa, false, this.k128); return { ang, esc, h, p, r: lista.map(q => ({ f: q.f, o: q.o, ...c128.comparar(this.p128(q.f), p, { x: (this.pos.x - q.f.gx) / E128, y: (this.pos.y - q.f.gy) / E128, radio: 7, min: .08 }) })) }; };
        const nota = q => q.r.reduce((a, b) => a + b.v * b.o, 0) / q.r.reduce((a, b) => a + b.o, 0); let mejor = prueba(this.ang, this.esc, cerca), nm = nota(mejor);
        // el lente del teléfono cambia un poco la escala, y una lámina movida con el dedo gira: se busca el mejor ajuste
        if (!this.lente && (nm < this.tipica - .02 || this.aj.dedo)) { const l2 = cerca.slice(0, 2), intenta = (a, e) => { const q = prueba(a, e, l2), n = nota(q); return { q, n, a, e }; }; let act = intenta(this.ang, this.esc); for (const paso of [[.03, .015], [.012, .006]]) { const c = [act]; for (const s of [-1, 1]) { c.push(intenta(act.a, act.e + s * paso[1])); if (this.aj.dedo) c.push(intenta(act.a + s * paso[0], act.e)); } act = c.reduce((a, b) => b.n > a.n + .012 ? b : a); } if (act.a !== this.ang || act.e !== this.esc) { const q = prueba(act.a, act.e, cerca), n = nota(q); if (n > nm + .015) { mejor = q; nm = n; } } }
        const u = Math.max(.45, this.tipica - .16), buenas = mejor.r.filter(q => q.v > u && q.cel >= 4 && (q.unico > .1 || q.v > this.tipica - .06) || this.lente && q.v > .42 && q.unico > .45 && q.cel >= 16);
        if (!buenas.length) { Object.assign(this, previa); this.rechazos++; if (forzar || this.rechazos > 2) { this.rechazos = 0; if (!this.acercarse(cerca[0].f)) this.perderse('no_encaja'); this.foco.nuevoSitio(this.t); } return null; }
        this.rechazos = 0; let x = 0, y = 0, w = 0; for (const q of buenas) { const p = q.v * q.o; x += (q.f.gx + q.dx * E128) * p; y += (q.f.gy + q.dy * E128) * p; w += p; } foto.gx = x / w; foto.gy = y / w; foto.ang = mejor.ang; foto.esc = mejor.esc; this.ang = mejor.ang; this.esc = mejor.esc; g = mejor.h;
        foto.uniones = buenas.map(q => ({ con: q.f.id, dx: q.dx * E128, dy: q.dy * E128, w: q.v * Math.sqrt(q.o), v: q.v })); this.vs.push(med(buenas.map(q => q.v))); foto.conf = nm;
      } else if (vecinas.length) { this.eventos.push('lejos'); return null; } else foto.conf = 1;
      foto.g128 = Uint8Array.from(g, v => Math.max(0, Math.min(255, v))); foto.forma = [...this.forma];
      foto.gc = foto.ang || foto.esc ? Uint8Array.from(lec.g128, v => Math.max(0, Math.min(255, v))) : foto.g128;
      const dist = f => Math.hypot(f.gx - foto.gx, f.gy - foto.gy), vieja = vecinas.filter(f => dist(f) < 130 && (this.forzado || f.mala)).sort((a, b) => dist(a) - dist(b))[0]; let quitada = null;
      if (vieja) { if (foto.mala && !forzar && (vieja.nz.filter(v => v != null && v < .36).length <= malas)) { this.forzado = null; this.ultPos = { ...this.pos }; this.ult = this.t; this.replan(); this.eventos.push('no_mejoro'); return null; } quitada = vieja; this.fotos.splice(this.fotos.indexOf(vieja), 1); this.cache.delete(vieja.id); }
      else if (vecinas.some(f => dist(f) < 45)) { this.eventos.push('repetida'); this.ultPos = { ...this.pos }; return null; }
      if (this.lente && !this.lente.maduro) this.crudas.set(foto.id, Float32Array.from(lec.plano));
      this.acerca = null;
      this.sig++; if (!vecinas.length) { this.islas[isla].ox = foto.gx; this.islas[isla].oy = foto.gy; } this.fotos.push(foto); this.nuevaIsla = false; const movidas = this.ajustar(isla);
      this.pos = { x: foto.gx, y: foto.gy }; this.ultPos = { ...this.pos }; this.ult = this.t; this.key = this.referencia(this.kAhora); this.sitio = { ...this.pos };
      if (!foto.mala) { this.refTex = this.refTex ? this.refTex * .8 + this.textura * .2 : this.textura; this.med.aprender(z.filter(q => q.motivo === 'ok').map(q => q.crudo)); this.foco.exito(); } else this.foco.fallo(); this.forzado = null; this.foco.nuevoSitio(this.t); this.ops.push({ tipo: 'foto', id: foto.id, quitada }); foto.movidas = movidas; foto.quita = quitada?.id;
      const u = Object.keys(this.islas).length > 1 ? this.fundir(foto) : null; if (u) { foto.fundida = u; this.eventos.push('fundidas'); } this.replan(); this.eventos.push(this.plan.estado === 'completo' ? 'completo' : 'foto'); return foto;
    }
    /** Ajuste conjunto del fragmento. Devuelve las fotos que se movieron más de 2 px. */
    ajustar(isla) {
      const L = this.fotos.filter(f => f.isla === isla), ix = new Map(L.map((f, i) => [f.id, i])), U = []; L.forEach((f, i) => f.uniones.forEach(u => { const j = ix.get(u.con); if (j != null) U.push({ i: j, j: i, dx: u.dx, dy: u.dy, w: u.w }); })); if (U.length < 2) return [];
      const p = relajar(L.map(f => [f.gx, f.gy]), U, 40, 0), m = []; L.forEach((f, i) => { if (Math.hypot(p[i][0] - f.gx, p[i][1] - f.gy) > 2) m.push(f.id); f.gx = p[i][0]; f.gy = p[i][1]; }); return m;
    }
    /** ¿La foto nueva también encaja en otro fragmento? Entonces eran el mismo tejido. */
    fundir(foto) {
      if (this.islas[foto.isla].distinta) return null;
      const otras = this.fotos.filter(f => f.isla !== foto.isla && !this.islas[f.isla].distinta);
      if (otras.length <= CHICAS) return this.fundirCon(foto, otras);
      this.porFundir.push({ foto, otras, i: 0, notas: [] }); // son muchas: se miran unas pocas en cada cuadro
      return null;
    }
    fundirCon(foto, otras) {
      let m = null;
      for (const f of otras) {
        const r = c64.comparar(this.p64(f), this.p64(foto), { min: .16 });
        if (r.v > .5 && (!m || r.v > m.r.v)) m = { f, r };
      }
      if (!m) return null;
      const [mx, my] = mundo(eje(m.f), m.r.dx * 2, m.r.dy * 2);
      const r = c128.comparar(this.p128(m.f), this.p128(foto), { x: mx, y: my, radio: 5, min: .1 });
      if (r.v < Math.max(.55, this.tipica - .1)) return null;
      const u = { de: foto.isla, a: m.f.isla, foto, con: m.f.id, rx: r.dx * E128, ry: r.dy * E128, v: r.v };
      // dos cortes seguidos también encajan: si hay motivo para dudar, decide la persona
      if (this.dudaCorte(r.v, true)) { this.pregunta = { x: m.f.gx + u.rx, y: m.f.gy + u.ry, isla: u.a, fusion: u }; return null; }
      return this.juntar(u);
    }
    /** Sigue con las comparaciones pendientes entre fragmentos grandes: una mirada rápida a todas y, al final,
        una de verdad a las que más se parecen. */
    seguirFundiendo() {
      const p = this.porFundir[0];
      if (!p || this.pregunta) return;
      const { foto } = p;
      if (p.i < p.otras.length) {
        const chica = reducir(mitad(foto.gc ?? foto.g128, this.gChica), 64, this.g32);
        this.nueva32 = c32.preparar(chica, null, false, this.nueva32);
        for (const f of p.otras.slice(p.i, p.i + VISTAZO)) {
          p.notas.push({ f, v: c32.pico(this.preparar32(f), this.nueva32, .16) });
        }
        p.i += VISTAZO;
        return;
      }
      this.porFundir.shift();
      const siguen = new Set(this.fotos), mejores = p.notas.sort((a, b) => b.v - a.v).slice(0, 16).map(q => q.f);
      if (!siguen.has(foto) || this.islas[foto.isla]?.distinta) return;
      const u = this.fundirCon(foto, mejores.filter(f => (
        siguen.has(f) && f.isla !== foto.isla && !this.islas[f.isla].distinta)));
      if (!u) return;
      foto.fundida = u;
      this.eventos.push('fundidas');
      this.replan();
    }
    juntar({ de, a, foto, con, rx, ry, v }) {
      const base = this.fotos.find(f => f.id === con); if (!base || !this.fotos.includes(foto) || !this.islas[a]) return null; const dx = base.gx + rx - foto.gx, dy = base.gy + ry - foto.gy, aqui = this.isla === de; for (const f of this.fotos) if (f.isla === de) { f.gx += dx; f.gy += dy; f.isla = a; } this.vacias.clear(); for (const o of this.omitidos) if (o.isla === de) { o.x += dx; o.y += dy; o.isla = a; }
      foto.uniones.push({ con, dx: rx, dy: ry, w: v * .5, v }); delete this.islas[de]; if (aqui) { this.isla = a; this.pos = { x: this.pos.x + dx, y: this.pos.y + dy }; if (this.key) { this.key.x += dx; this.key.y += dy; } if (this.ultPos) this.ultPos = { x: this.ultPos.x + dx, y: this.ultPos.y + dy }; this.sitio = { ...this.pos }; } return a;
    }
    omitir() { const o = this.plan.objetivo && Math.hypot(this.plan.objetivo.x - this.pos.x, this.plan.objetivo.y - this.pos.y) < 200 ? this.plan.objetivo : { ...this.pos, isla: this.isla }; this.foco.fallo(); if (!this.forzado) { this.omitidos.push({ x: o.x, y: o.y, isla: o.isla ?? this.isla }); this.ops.push({ tipo: 'omitir' }); } this.forzado = null; this.esperaMov = { ...this.pos }; this.replan(); }
    /** No se puede ir más allá en esa dirección: descarta de una vez todos los huecos que quedan detrás del tope. */
    tope() { if (!this.plan.objetivo) return; const o = this.camino || this.plan.objetivo, dx = o.x - this.pos.x, dy = o.y - this.pos.y, L = this.limites[this.isla] ||= {}; if (Math.abs(dx) > Math.abs(dy)) L[dx < 0 ? 'x0' : 'x1'] = this.pos.x + (dx < 0 ? -50 : 50); else L[dy < 0 ? 'y0' : 'y1'] = this.pos.y + (dy < 0 ? -50 : 50); this.sinAvance = 0; this.obC = null; this.replan(); }
    incluir(i) { this.omitidos.splice(i, 1); this.replan(); }
    incluirTodos() { this.omitidos = []; this.replan(); }
    deshacer() {
      const o = this.ops.pop(); if (!o) return null; if (o.tipo === 'omitir') this.omitidos.pop();
      else { const i = this.fotos.findIndex(f => f.id === o.id); if (i >= 0) this.fotos.splice(i, 1); if (o.quitada) this.fotos.push(o.quitada); this.cache.delete(o.id); if (!this.fotos.length && this.estado !== 'siguiendo') this.estado = 'inicio'; }
      this.forzado = null; this.ultPos = null; this.esperaMov = { ...this.pos }; this.foco.nuevoSitio(this.t || 0); this.replan(); return o;
    }
    /** Esta foto no se pudo guardar: se quita ella, no la última. */
    quitar(id) { const i = this.fotos.findIndex(f => f.id === id); if (i < 0) return; this.fotos.splice(i, 1); const k = this.ops.findIndex(o => o.id === id); if (k >= 0) { const [o] = this.ops.splice(k, 1); if (o.quitada) this.fotos.push(o.quitada); } this.cache.delete(id); this.ultPos = null; this.replan(); }
    repetir(p) { this.forzado = p ? { x: p.x, y: p.y, isla: p.isla } : null; this.esperaMov = null; this.replan(); }
    retomar() { this.estado = this.fotos.length ? 'perdido' : 'inicio'; this.perdidoDesde = this.t || 0; this.key = null; this.rec = null; this.sinRef = true; }

    serializar() { return { v: 1, M: this.M, forma: [...this.forma], upp: this.upp, guiado: this.guiado, islas: this.islas, omitidos: this.omitidos, limites: this.limites, sig: this.sig, vs: this.vs.slice(-15), ref: this.med.ref, fondo: this.det.medido ? this.det.fondo : null, texVidrio: this.det.texVidrio, fotos: this.fotos.slice() }; }
    static abrir(d, op) { const m = new Motor({ M: d.M, upp: d.upp, guiado: d.guiado, ...op }); m.fotos = d.fotos.map(f => ({ ...f })); m.islas = structuredClone(d.islas); m.omitidos = structuredClone(d.omitidos); m.limites = structuredClone(d.limites || {}); m.sig = d.sig; m.vs = [...d.vs]; if (m.lente) m.lente.forma = d.forma ? [...d.forma] : [0, 0, d.curva || 0]; m.med.ref = d.ref; if (d.fondo) { m.det.fondo = Float32Array.from(d.fondo); m.det.medido = true; m.det.texVidrio = d.texVidrio; m.det.ajustarFondo(); } m.retomar(); m.replan(); return m; }
  }
  return { Motor, E64, E128 };
})();
