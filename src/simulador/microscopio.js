/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Microscopio + teléfono simulados. Cumple el mismo contrato que tendrá la cámara real:
     capacidades            qué puede hacer el teléfono
     cuadro(t)              imagen de 640 x 640 en un canvas
     cuadroAmplio()         imagen con el círculo del ocular, para encuadrar
     enfocar(v)             mueve el lente del teléfono (0 a 1); solo si es 'controlable'
     reiniciarEnfoque()     empuja al autoenfoque del sistema a buscar otra vez
   Lo demás (mover, girar, inyectar, verdad) existe solo aquí: es la mano de la persona y el banco de pruebas. */
Opitascopio.microscopio = (() => {
  const O = Opitascopio.optica, Mu = Opitascopio.muestras, { W, H, VIDRIO, azar } = Tejido;
  const F = 640, B = 760, ZB = 334, FOCAL = .0068, lim = (v, a, b) => Math.max(a, Math.min(b, v));
  const lz = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  let P = null; // piezas compartidas, se crean una vez
  function piezas() {
    if (P) return P;
    P = { base: lz(B), chico: lz(B), zona: lz(ZB), pluma: lz(ZB), sal: lz(F), mov: lz(F), ruido: [lz(256), lz(256)], vin: lz(160), capa: lz(F) };
    let c = P.pluma.getContext('2d'); c.fillRect(0, 0, ZB, ZB); c.globalCompositeOperation = 'destination-out';
    [[0, 0, 1, 0], [ZB, 0, -1, 0], [0, 0, 0, 1], [0, ZB, 0, -1]].forEach(([x, y, u, v]) => { const g = c.createLinearGradient(x, y, x + u * 118, y + v * 118); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, ZB, ZB); });
    const r = azar(8), gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.283 * r());
    P.ruido.forEach(cv => { const k = cv.getContext('2d'), d = k.createImageData(256, 256); for (let i = 0; i < 65536; i++) { const g = gauss(); d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = g > 0 ? 255 : 0; d.data[i * 4 + 3] = Math.min(255, Math.abs(g) * 64); } k.putImageData(d, 0, 0); });
    c = P.vin.getContext('2d'); const g = c.createRadialGradient(76, 84, 40, 80, 80, 118); g.addColorStop(0, '#fff'); g.addColorStop(1, '#8f8a86'); c.fillStyle = g; c.fillRect(0, 0, 160, 160);
    return P;
  }
  const difu = s => s < .22 ? 0 : Math.min(30, 2.1 * s);

  class Microscopio {
    constructor({ muestra = 'colon', equipo = 'clinico', telefono = 'web', objetivo = 10, centro, semilla = 7, lamina = 'comun' } = {}) {
      piezas(); this.op = { muestra, equipo, telefono, objetivo, centro, semilla, lamina };
      this.eq = Mu.EQUIPOS[equipo]; this.tel = Mu.TELEFONOS[telefono]; this.M = objetivo; this.r = azar(semilla);
      this.mundo = Mu.mundo(muestra, objetivo, centro); this.capas = Mu.MUESTRAS[muestra].capas || 0; this.upp = this.mundo.upp;
      this.capacidades = { enfoque: this.tel.enfoque, exposicion: this.tel.exposicion, balance: this.tel.balance, vibra: this.tel.vibra, camara: this.tel.n };
      this.x = W / 2; this.y = H / 2; this.vx = this.vy = 0; this.ang = 0;
      this.signo = this.r() < .5 ? -1 : 1; this.juego = 0; this.ultGiro = 0;
      this.orient = { esp: this.r() < .5 ? -1 : 1, giro: (this.r() - .5) * .5 + (this.r() < .3 ? Math.PI / 2 : 0) };
      this.fase = this.r() * 6; this.z = this.plano(this.x, this.y); this.V = 0; this.Vobj = 0; this.af = { t: 0, busca: 0, espera: 0, desde: 0 };
      this.ev = {}; this.pliegues = []; this.vib = 0; this.t = 0; this.gan = 1; this.ganObj = 1; this.tinte = { led: '#ffffff', halogena: '#ffdf9e', espejo: '#f3f1e4' }[this.eq.luz];
      this.tel0 = { x: 0, y: 0 }; this.ruidoN = this.eq.luz === 'espejo' ? 3.2 : this.eq.luz === 'halogena' ? 2.6 : 1.6; this.contacto = false; this.cuadros = 0; this.ult = null; this.descalibrado = 0;
    }
    /** Altura de enfoque en cada punto, en µm. La lámina nunca está plana. */
    plano(x, y) {
      const X = x * this.upp + this.mundo.rec.x, Y = y * this.upp + this.mundo.rec.y, f = this.fase || 0;
      return X * .006 + Y * .0022 + 1.3 * Math.sin(X / 260 + f) + 1.1 * Math.sin(Y / 310 + X / 700 + f);
    }
    get rango() { return this.tel.enfoque === 'fijo' ? 0 : O.rangoTelefono(this.M, this.tel.dMin); }
    /** Error de foco en cada zona, en µm, ya descontado lo que corrige el teléfono. */
    errores(x = this.x, y = this.y, V = this.V, capa = 0) {
      const o = [], co = Math.cos(this.ang), se = Math.sin(this.ang), c = this.rango * V + this.alReves();
      for (let i = 0; i < 9; i++) {
        const u = (i % 3 - 1) * F / 3, v = ((i / 3 | 0) - 1) * F / 3, a = x + u * co + v * se, b = y - u * se + v * co;
        let d = this.z - this.plano(a, b) - c - capa;
        for (const p of this.pliegues) if (Math.hypot(a - p.x, (b - p.y) * .55) < 175) d = (d < 0 ? -1 : 1) * Math.max(Math.abs(d), 4 * O.campo(this.M));
        o.push(d);
      }
      return o;
    }
    /** Lámina al revés: con 40x o más, el vidrio impide acercarse lo suficiente. */
    alReves() { return this.ev.alreves && this.M >= 40 ? 900 : 0; }
    /** Desenfoque mínimo que ninguna perilla arregla. */
    piso() { return (this.ev.aceite40 ? 3.2 : 0) + (this.ev.burbuja ? 1.4 : 0); }

    /* ---- la mano de la persona ---- */
    mover(dx, dy) {
      if (this.eq.platina === 'dedo') { const d = Math.hypot(dx, dy); this.ang = lim(this.ang + (this.r() - .5) * d * .00022, -.07, .07); dx += (this.r() - .5) * d * .22; dy += (this.r() - .5) * d * .22; }
      this.x = lim(this.x + dx, F / 2, W - F / 2); this.y = lim(this.y + dy, F / 2, H - F / 2);
    }
    /** Mueve la lámina (no la imagen): la orientación real depende del microscopio y del adaptador. */
    moverLamina(lx, ly) { const { esp, giro } = this.orient, c = Math.cos(giro), s = Math.sin(giro), a = lx * esp; this.mover(-(a * c - ly * s), -(a * s + ly * c)); }
    ir(x, y) { this.x = lim(x, F / 2, W - F / 2); this.y = lim(y, F / 2, H - F / 2); }
    /** Gira el micrométrico, en µm de perilla. Tiene holgura al cambiar de sentido y un sentido que nadie conoce de antemano. */
    girar(d) {
      if (!d) return; const h = this.eq.holgura * O.campo(this.M);
      if (Math.sign(d) !== this.ultGiro) { this.ultGiro = Math.sign(d); this.juego = h; }
      const uso = Math.min(this.juego, Math.abs(d)); this.juego -= uso; this.subir((Math.abs(d) - uso) * Math.sign(d) * this.signo); this.vib = Math.min(1, this.vib + Math.abs(d) / O.campo(this.M) * .04);
    }
    girarMacro(d) { this.subir(d * this.signo); this.vib = 1; }
    subir(dz) {
      this.z += dz; const tope = O.objetivo(this.M).dt * 1000;
      if (this.z > tope) { this.z = tope; if (!this.contacto) { this.contacto = true; this.golpes = (this.golpes || 0) + 1; } } else if (this.z < tope * .97) this.contacto = false;
    }
    cambiarObjetivo(M) { if (M === this.M) return; const u = this.upp; this.M0 = this.M; this.zoom = M / this.M; this.M = M; this.z += (this.r() - .3) * 60; void u; }
    volverObjetivo() { if (this.M0) { this.M = this.M0; this.zoom = 1; this.M0 = 0; } }

    /* ---- órdenes que sí existen en un teléfono ---- */
    enfocar(v) { if (this.tel.enfoque !== 'controlable') return false; this.Vobj = lim(v, 0, 1); return true; }
    reiniciarEnfoque() { if (this.tel.enfoque !== 'sistema') return false; this.af.busca = .9; return true; }
    bloquearBalance() { this.balance = true; }

    /* ---- imprevistos ---- */
    inyectar(id, dato) {
      const e = this.ev; e[id] = dato ?? true;
      if (id === 'golpe') { let m = null; for (let k = 0; k < 40; k++) { const x = F / 2 + this.r() * (W - F), y = F / 2 + this.r() * (H - F), d = Math.hypot(x - this.x, y - this.y); if (d > 700 && (!m || Math.abs(d - 900) < m[2])) m = [x, y, Math.abs(d - 900)]; } if (m) this.ir(m[0], m[1]); this.z += (this.r() - .5) * 6 * O.campo(this.M); this.vib = 3; delete e.golpe; }
      if (id === 'luz') this.ganObj = this.gan < .8 ? 1 : .55;
      if (id === 'telefono') this.tel0 = { x: .24, y: .17 };
      if (id === 'pliegue') this.pliegues.push(dato || { x: this.x + 90, y: this.y });
      if (id === 'macro') { this.z -= 700; delete e.macro; }
      if (id === 'objetivo') { const l = this.eq.objetivos, i = l.indexOf(this.M); this.cambiarObjetivo(l[i + 1] || l[i - 1]); }
      if (id === 'otra') { this.otraDe ??= this.mundo; const q = Object.keys(Mu.MUESTRAS).filter(k => k !== this.op.muestra && !Mu.MUESTRAS[k].comp && !Mu.MUESTRAS[k].efecto); this.mundo = { ...Mu.mundo(q[1], this.op.objetivo), upp: this.upp }; }
      return this;
    }
    resolver(id) {
      delete this.ev[id];
      if (id === 'luz') this.ganObj = 1; if (id === 'telefono') this.tel0 = { x: 0, y: 0 };
      if (id === 'objetivo') this.volverObjetivo(); if (id === 'otra' && this.otraDe) { this.mundo = this.otraDe; this.otraDe = null; }
      return this;
    }

    /** Avanza la física. El autoenfoque del sistema es lento, a veces duda y solo corrige hacia un lado. */
    paso(dt) {
      this.t += dt; this.gan += (this.ganObj - this.gan) * Math.min(1, dt * 5); this.vib *= Math.exp(-dt / .25);
      if (this.eq.luz === 'espejo' && !this.ev.luz) this.ganObj = .93 + .07 * Math.sin(this.t / 9);
      const a = this.af, d = this.errores(this.x, this.y, 0)[4], ideal = this.rango ? lim(d / this.rango, 0, 1) : 0;
      if (this.tel.enfoque === 'sistema') {
        a.t += dt; const res = Math.abs(d - this.V * this.rango), mal = O.borroso(this.M, res, this.upp) > .9;
        a.desde = mal ? a.desde + dt : 0;
        if (a.busca > 0) { a.busca -= dt; this.Vobj = a.busca > .45 ? 1 : a.busca > .2 ? 0 : lim(ideal + (this.r() - .5) * .08, 0, 1); }
        else if (a.desde > .7 && a.t - a.espera > 2.6) { a.espera = a.t; a.busca = .9; }
      }
      this.V += ((this.Vobj ?? this.Vobj0 ?? this.V) - this.V) * Math.min(1, dt / (this.tel.enfoque === 'controlable' ? .05 : .12));
      if (this.ev.calor) this.lento = true; else this.lento = false;
    }

    /* ---- imagen ---- */
    cuadro() {
      if (this.lento && this.ult && this.cuadros++ % 5) return this.ult;
      const p = piezas(), c = p.sal.getContext('2d'), esc = (this.zoom || 1) / (1 - FOCAL * (this.V / (this.tel.dMin || 1) || 0));
      const vx = this.vib * .35 / this.upp * Math.cos(this.t * 75), vy = this.vib * .3 / this.upp * Math.sin(this.t * 68), x = this.x + vx, y = this.y + vy;
      this.recorte(p.base, this.mundo.cv, x, y, esc); this.revelar(c, p.base, this.errores(x, y));
      if (this.capas) { // corte grueso: segunda capa de células a otra altura
        this.recorte(p.base, this.mundo.cv, x + 420, y + 260, esc); const k = p.capa.getContext('2d'); this.revelar(k, p.base, this.errores(x, y, this.V, this.capas));
        c.globalCompositeOperation = 'multiply'; c.globalAlpha = .55; c.drawImage(p.capa, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      }
      const mx = (x - (this.px ?? x)), my = (y - (this.py ?? y)), v = Math.hypot(mx, my) / Math.max(.001, this.t - (this.pt ?? this.t - 1)), bl = Math.min(46, v / 125); this.px = x; this.py = y; this.pt = this.t;
      if (bl > 1.2) { const m = p.mov.getContext('2d'), h = Math.hypot(mx, my) || 1; m.drawImage(p.sal, 0, 0); for (const [q, al] of [[-.5, .5], [-.25, .33], [.25, .25], [.5, .2]]) { c.globalAlpha = al; c.drawImage(p.mov, mx / h * bl * q, my / h * bl * q); } c.globalAlpha = 1; }
      this.sensor(c); return this.ult = p.sal;
    }
    recorte(cv, src, x, y, esc) {
      const c = cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = VIDRIO; c.fillRect(0, 0, B, B); c.imageSmoothingQuality = 'low';
      if (this.ang || Math.abs(esc - 1) > .0005) { c.translate(B / 2, B / 2); c.scale(esc, esc); c.rotate(-this.ang); const R = B * .56 / Math.min(1, esc) + 8; const a = Math.floor(x - R), b = Math.floor(y - R), n = Math.ceil(R * 2) + 1; c.drawImage(src, a, b, n, n, a - x, b - y, n, n); c.setTransform(1, 0, 0, 1, 0, 0); }
      else c.drawImage(src, x - B / 2, y - B / 2, B, B, 0, 0, B, B);
      for (const q of this.pliegues) { const u = B / 2 + (q.x - x) * esc, v = B / 2 + (q.y - y) * esc; if (u < -200 || v < -300 || u > B + 200 || v > B + 300) continue; c.globalCompositeOperation = 'multiply'; c.lineCap = 'round'; for (const [col, an] of [['rgba(190,110,165,.55)', 96], ['rgba(150,70,140,.6)', 46], ['rgba(110,40,110,.55)', 14]]) { c.strokeStyle = col; c.lineWidth = an * esc; c.beginPath(); c.moveTo(u - 30, v - 250); c.bezierCurveTo(u + 60, v - 90, u - 70, v + 80, u + 30, v + 250); c.stroke(); } c.globalCompositeOperation = 'source-over'; }
      if (this.ev.sucia) { c.save(); c.translate(B / 2 - x, B / 2 - y); c.strokeStyle = 'rgba(30,60,170,.75)'; c.lineWidth = 26; c.lineCap = 'round'; c.beginPath(); c.moveTo(900, 700); c.bezierCurveTo(1300, 500, 1500, 1100, 2100, 860); c.stroke(); c.strokeStyle = 'rgba(70,60,60,.6)'; c.lineWidth = 2.5; for (let i = 0; i < 14; i++) { c.beginPath(); c.moveTo(500 + i * 190, 200); c.lineTo(700 + i * 210, 2300); c.stroke(); } c.restore(); }
    }
    borron(out, x, y, L, b) {
      const p = piezas(), c = out.getContext ? out.getContext('2d') : out;
      if (b < .15) { c.drawImage(p.base, x, y, L, L, 0, 0, L, L); return; }
      // se toma un margen extra para que el borde no se oscurezca al suavizar
      const g = Math.min(56, x, y, B - x - L, B - y - L), T = L + 2 * g, n = Math.max(12, Math.round(T / (1 + b))), k = p.chico.getContext('2d'), q = T / n; k.globalCompositeOperation = 'copy'; k.imageSmoothingQuality = c.imageSmoothingQuality = 'high';
      k.drawImage(p.base, x - g, y - g, T, T, 0, 0, n, n); const e = g > 2 ? 1 : 0; c.drawImage(p.chico, e, e, n - 2 * e, n - 2 * e, -g + e * q, -g + e * q, T - 2 * e * q, T - 2 * e * q);
    }
    revelar(c, base, er) {
      const m = (B - F) / 2, b = er.map(d => difu(Math.hypot(O.borroso(this.M, Math.max(0, Math.abs(d)), this.upp), this.piso()))), mn = Math.min(...b), mx = Math.max(...b), p = piezas();
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; this.borron(c, m, m, F, mx - mn < .5 ? (mn + mx) / 2 : b.reduce((a, q) => a + q) / 9);
      if (mx - mn < .5) return; const z = p.zona.getContext('2d');
      b.forEach((q, i) => { const u = (i % 3 + .5) * F / 3 - ZB / 2, v = ((i / 3 | 0) + .5) * F / 3 - ZB / 2; z.globalCompositeOperation = 'copy'; this.borron(z, lim(u + m, 0, B - ZB), lim(v + m, 0, B - ZB), ZB, q); z.globalCompositeOperation = 'destination-in'; z.drawImage(p.pluma, 0, 0); z.globalCompositeOperation = 'source-over'; c.drawImage(p.zona, lim(u + m, 0, B - ZB) - m, lim(v + m, 0, B - ZB) - m); });
    }
    /** Lo que añade el mundo real a la imagen: lámpara, viñeta, parpadeo, suciedad y ruido. */
    sensor(c) {
      const p = piezas(), e = this.ev; c.globalCompositeOperation = 'multiply'; c.fillStyle = this.tinte; c.fillRect(0, 0, F, F); c.drawImage(p.vin, 0, 0, 160, 160, 0, 0, F, F);
      const g = Math.round(255 * lim(this.gan * (this.ev.burbuja ? .9 : 1), 0, 1)); if (g < 253) { c.fillStyle = `rgb(${g},${Math.round(g * (this.gan < .8 ? .94 : 1))},${Math.round(g * (this.gan < .8 ? .82 : 1))})`; c.fillRect(0, 0, F, F); }
      if (e.parpadeo) { const f = this.t * 163; for (let y = 0; y < F; y += 16) { const v = Math.round(255 * (1 - .11 * (1 + Math.sin(y / 38 + f)))); c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(0, y, F, 16); } }
      c.globalCompositeOperation = 'source-over';
      if (e.aceite40) { c.fillStyle = 'rgba(240,232,220,.3)'; c.fillRect(0, 0, F, F); }
      if (e.mota) { const x = F * .7, y = F * .3, q = c.createRadialGradient(x, y, 1, x, y, 44); q.addColorStop(0, 'rgba(25,18,18,.92)'); q.addColorStop(.6, 'rgba(35,25,25,.72)'); q.addColorStop(1, 'rgba(35,25,25,0)'); c.fillStyle = q; c.fillRect(x - 50, y - 50, 100, 100); }
      if (e.burbuja) { c.beginPath(); c.arc(F * .36, F * .62, F * .3, 0, 7); c.fillStyle = 'rgba(245,240,244,.6)'; c.fill(); c.lineWidth = F * .05; c.strokeStyle = 'rgba(30,22,34,.8)'; c.stroke(); }
      if (this.tel0.x) { c.beginPath(); c.rect(0, 0, F, F); const x = F * (.5 + this.tel0.x), y = F * (.5 + this.tel0.y); c.moveTo(x + F * .74, y); c.arc(x, y, F * .74, 0, 6.2832); c.fillStyle = '#050407'; c.fill('evenodd'); }
      for (const [i, cv] of p.ruido.entries()) { c.globalAlpha = Math.min(1, this.ruidoN / 255 * 4 * (this.gan < .8 ? 1.8 : 1) * .7); const a = -(this.r() * 255 | 0), b = -(this.r() * 255 | 0); c.save(); c.translate(a, b); c.fillStyle = this['pat' + i] ||= c.createPattern(cv, 'repeat'); c.fillRect(-a, -b, F, F); c.restore(); } c.globalAlpha = 1;
    }
    /** Vista completa del ocular, para encuadrar el teléfono. */
    cuadroAmplio(ox = 0, oy = 0) {
      const im = this.cuadro(), p = piezas(), c = p.mov.getContext('2d'), R = F * .4, x = F / 2 + ox, y = F / 2 + oy; c.globalAlpha = 1; c.fillStyle = '#0a090c'; c.fillRect(0, 0, F, F);
      c.save(); c.beginPath(); c.arc(x, y, R, 0, 7); c.clip(); c.drawImage(im, x - R, y - R, R * 2, R * 2); c.restore(); return p.mov;
    }
    /** Solo para pruebas y para el panel del simulador. El motor nunca la llama. */
    verdad() { return { x: this.x, y: this.y, z: this.z, ang: this.ang, V: this.V, error: this.errores(), upp: this.upp, M: this.M }; }
    guardar() { return { op: this.op, x: this.x, y: this.y, z: this.z, signo: this.signo, orient: this.orient, fase: this.fase, pliegues: this.pliegues }; }
    static abrir(d) { const s = new Microscopio(d.op); Object.assign(s, { x: d.x, y: d.y, z: d.z, signo: d.signo, orient: d.orient, fase: d.fase, pliegues: d.pliegues || [] }); return s; }
    liberar() { this.mundo.cv.width = 0; }
  }
  return { Microscopio, F, W, H };
})();
