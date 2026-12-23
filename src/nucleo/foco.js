/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Escalera de enfoque. Primero lo intenta el teléfono; si se queda corto, pide ayuda a la persona,
   y le dice exactamente qué perilla y con qué objetivo. No conoce la posición de ninguna perilla: solo ve la nitidez.
   Pasos: ok > espera > auto > micro > macro (solo 4x y 10x) o volver (40x y 100x) > rescate. */
Opitascopio.foco = (() => {
  const { ZONA, SUFICIENTE } = Opitascopio.nitidez;
  const PASOS = [0, .17, .34, .5, .67, .84, 1];
  class Foco {
    constructor({ M, capacidades, planos = true }) { this.M = M; this.cap = capacidades; this.planos = planos; this.fallidos = []; this.logros = 0; this.V = 0; this.nuevoSitio(0); }
    get prohibidoMacro() { return this.M >= 40; }
    /** La muestra cambió de lugar: lo aprendido del foco ya no vale. */
    nuevoSitio(t) { this.best = new Float32Array(9); this.mejorV = new Float32Array(9).fill(-1); this.fase = null; this.t0 = t; this.pico = 0; this.picoG = 0; this.h = []; this.giro = 0; this.sinMejora = 0; this.sentidos = 0; this.dir = 0; this.barrido = null; this.autos = 0; this.pila = false; this.curva = []; this.quietoDesde = t; this.tFase = t; this.lado = 0; this.bajoTras = false; }
    ir(f, t) { if (this.fase !== f) { this.fase = f; this.tFase = t; if (f === 'micro' || f === 'macro') this.sinMejora = 0; } }
    /** m: resultado del Medidor. exigir: hay que lograr foco aquí. Devuelve {listo, fase, orden, copiar, faltan, aviso}. */
    evaluar(m, { t, dt, quieto, exigir, textura = 0, refTextura = 0 }) {
      const r = { listo: false, orden: null, copiar: [], faltan: [], fase: null }, z = m.zonas, n = m.n;
      if (n == null) { r.listo = true; r.vidrio = true; return r; }
      // memoria del mejor plano de cada zona mientras la muestra siga quieta
      if (quieto || this.barrido) z.forEach((q, i) => { if (q.v != null && q.motivo === 'ok' && q.v > this.best[i] + .03) { this.best[i] = q.v; this.mejorV[i] = this.V; r.copiar.push(i); } });
      const ok = i => z[i].v == null && !this.best[i] || (this.planos ? this.best[i] >= ZONA : z[i].v >= ZONA) || (this.planos && this.best[i] > .34 && z[i].v < this.best[i] - .12 && this.bajoTras);
      for (let i = 0; i < 9; i++) if (!ok(i)) r.faltan.push(i);
      // señal para guiar la mano: cerca del foco manda la nitidez; lejos, el contraste que queda
      const guia = n + .9 * Math.log1p(textura) / Math.log1p(refTextura || 12); r.guia = guia;
      this.h.push([t, guia]); while (this.h[0][0] < t - .5) this.h.shift(); const v = this.h.map(q => q[1]), dif = v.at(-1) - v[0], girando = Math.max(...v) - Math.min(...v) > .035; this.picoG = Math.max(this.picoG || 0, guia); r.picoG = this.picoG; this.sube = dif;
      this.pico = Math.max(this.pico, n); if (n < this.pico - .1) this.bajoTras = true;
      if (girando && !this.barrido) { this.giro += dt; this.tGiro = t; const s = dif > .015 ? 1 : dif < -.015 ? -1 : 0; if (s && s !== this.dir) { if (this.dir) this.sentidos++; this.dir = s; } }
      const nuncaTodas = z.filter(q => q.v != null).every(q => q.v >= ZONA); this.pila = !nuncaTodas; r.listo = !r.faltan.length; r.pila = this.pila;
      if (r.listo) { if (this.fase && this.fase !== 'ok') this.logros++; this.ir('ok', t); this.barrido = null; r.fase = 'ok'; return r; }
      if (!exigir) { r.fase = this.fase === 'ok' ? null : this.fase; return r; }

      const ef = this.cap.enfoque; if (!this.fase || this.fase === 'ok') this.ir('espera', t); const en = t - this.tFase;
      if (this.fase === 'espera') { if (ef === 'fijo') this.ir('micro', t); else if (en > (ef === 'controlable' ? .3 : 1.3) && dif < .02) { this.ir('auto', t); this.autos++; if (ef === 'controlable') this.barrido = { i: 0, t, val: [] }; else r.orden = { tipo: 'reiniciar' }; } }
      else if (this.fase === 'auto') {
        if (ef === 'controlable') this.barrer(m, t, r); else if (en > 2.2) this.ir('micro', t);
      } else if (this.fase === 'micro' || this.fase === 'macro' || this.fase === 'volver') {
        this.sinMejora = n > (this.nPrev ?? 0) + .03 ? 0 : this.sinMejora + dt;
        // recuperó algo de detalle y soltó la perilla: el teléfono afina el resto
        if (ef === 'controlable' && this.giro > .3 && t - (this.tGiro || 0) > .7 && this.pico > .15 && this.autos < 6) { this.giro = 0; this.ir('auto', t); this.autos++; this.barrido = { i: 0, t, val: [] }; }
        else if (ef === 'sistema' && this.giro > .3 && t - (this.tGiro || 0) > 1.4 && n > .3 && this.autos < 5) { this.giro = 0; this.autos++; r.orden = { tipo: 'reiniciar' }; }
        const perdido = n < .12 && textura < Math.max(1.6, (refTextura || 8) * .42);
        if (this.fase === 'micro' && perdido && (en > 3 || this.giro > 2.5)) this.ir(this.prohibidoMacro ? 'volver' : 'macro', t);
        else if (this.fase === 'micro' && !perdido && en > 14 && this.sinMejora > 8 && this.pico < .3) this.ir(this.prohibidoMacro ? 'volver' : 'macro', t);
        else if (this.fase !== 'micro' && !perdido && n > .22) this.ir('micro', t);
        else if ((this.fase === 'micro' && (this.sentidos >= 5 && en > 6 && this.pico > .2 || en > 26)) || (this.fase === 'macro' && en > 60) || (this.fase === 'volver' && en > 26)) this.ir('rescate', t);
      }
      this.nPrev = Math.max(n, (this.nPrev || 0) * .995); r.fase = this.fase; r.sube = girando ? dif : 0; r.girando = girando; r.lado = this.lado; r.sinPrisa = en; return r;
    }
    /** Barrido del lente del teléfono: prueba siete posiciones y se queda con la mejor. */
    barrer(m, t, r) {
      const b = this.barrido; if (!b) return this.ir('micro', t);
      if (b.i === 0 && b.val.length === 0 && !b.listo) { b.listo = true; b.t = t; this.V = PASOS[0]; r.orden = { tipo: 'enfocar', v: PASOS[0] }; return; }
      if (t - b.t < .16) return; b.val.push([PASOS[b.i], m.n]); b.i++;
      if (b.i < PASOS.length) { this.V = PASOS[b.i]; b.t = t; r.orden = { tipo: 'enfocar', v: this.V }; return; }
      const mej = b.val.reduce((a, q) => q[1] > a[1] ? q : a), k = b.val.indexOf(mej); let v = mej[0];
      if (k > 0 && k < PASOS.length - 1) { const [p, c, q] = [b.val[k - 1][1], mej[1], b.val[k + 1][1]], d = p - 2 * c + q; if (d < 0) v += .167 * Math.max(-.5, Math.min(.5, .5 * (p - q) / d)); }
      // si lo mejor quedó en un extremo, el lente se quedó sin recorrido: hace falta la perilla
      this.lado = mej[1] < .3 ? 0 : k === 0 ? -1 : k === PASOS.length - 1 ? 1 : 0; this.V = v; r.orden = { tipo: 'enfocar', v }; this.barrido = null; this.ir('micro', t);
    }
    /** Anota que aquí no se pudo. Varias veces seguidas apunta al objetivo o a la lámina, no a la perilla. */
    fallo() { this.fallidos.push(this.pico); if (this.fallidos.length > 4) this.fallidos.shift(); }
    exito() { this.fallidos = []; }
    get sospecha() { return this.M >= 40 && (this.fase === 'rescate' && this.pico < .5 || this.fallidos.length >= 2 && this.fallidos.every(p => p < .5)); }
  }
  return { Foco, PASOS };
})();
