/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Mano simulada: hace lo que haría una persona siguiendo los avisos de la app.
   Solo usa lo que la app dice (hacia dónde, si mejora o empeora). La excepción es «volver a un sitio conocido»:
   una persona reconoce el tejido con los ojos, y aquí eso se imita recordando dónde se tomó cada foto. */
Opitascopio.mano = (() => {
  const O = Opitascopio.optica;
  class Mano {
    constructor(sim, motor, semilla = 3) { Object.assign(this, { sim, motor, r: Tejido.azar(semilla), dir: 1, t: 0, sitios: [], cambio: 0, espera: 0, fase: '' }); }
    recordar() { this.sitios.push([this.sim.x, this.sim.y, this.motor.fotos.at(-1)?.id]); }
    /** Devuelve una acción de interfaz si la persona tendría que tocar un botón. */
    paso(dt, s) {
      const { sim, motor } = this, f = s.foco; this.t += dt; if (this.fase !== (f?.fase || s.estado)) { this.fase = f?.fase || s.estado; this.tf = this.t; } const en = this.t - this.tf;
      if (s.bloqueo) return en > .8 ? 'resolver' : null;
      if (s.pregunta) return en > .5 ? 'pregunta' : null;
      if (s.estado === 'perdido' || s.estado === 'vidrio') {
        // primero recuperar la imagen, después buscar el lugar
        if (f && !f.listo && ['micro', 'macro', 'volver', 'rescate'].includes(f.fase) && (s.medida?.n ?? 0) < .4) { this.enfocar(dt, s, en); return null; }
        if (!this.sitios.length) { this.aSimpleVista(dt); return null; } if (s.estado === 'perdido' && en > 16) { this.tf = this.t; return 'fragmento'; } if (!this.meta) { const k = [...this.sitios].sort((a, b) => Math.hypot(a[0] - sim.x, a[1] - sim.y) - Math.hypot(b[0] - sim.x, b[1] - sim.y)); this.meta = k[Math.min(k.length - 1, (this.vuelta = (this.vuelta || 0) + 1) - 1)]; this.tm = this.t; }
        const dx = this.meta[0] - sim.x, dy = this.meta[1] - sim.y, d = Math.hypot(dx, dy); if (d > 12) { const v = Math.min(d, Math.min(700, d * 4 + 60) * dt); sim.mover(dx / d * v, dy / d * v); } else { this.afinar(dt, s, true); if (this.t - this.tm > 5) this.meta = null; } return null;
      }
      this.meta = null; this.vuelta = 0; const lugar = s.lugar && (Math.hypot(motor.vel.x, motor.vel.y) < 200 || f?.fase);
      if (f?.fase === 'rescate') return en > 1 ? 'aceptar' : null;
      if (lugar && !f.listo) { this.enfocar(dt, s, en); return null; }
      const o = s.ir || s.plan.objetivo; if (!o) { if (!motor.fotos.some(q => q.isla === motor.isla) && (motor.hay ?? 0) < .15) this.aSimpleVista(dt); else this.otroFragmento(dt, s); return null; } // «tope» solo si lleva rato empujando sin que nada avance
      this.empuja = s.sinAvance > this.sa && this.sa != null ? (this.empuja || 0) + dt : 0; this.sa = s.sinAvance; if (this.empuja > 2.5) { this.empuja = 0; return 'tope'; } let dx = o.x - s.pos.x, dy = o.y - s.pos.y; const d = Math.hypot(dx, dy); if (d < 8) return null;
      const v = Math.min(d, Math.min(620, d * 3.5 + 70) * dt); sim.mover(dx / d * v, dy / d * v); return null;
    }
    /** Empezó sobre vidrio: la persona mira la lámina sin microscopio y lleva el tejido hacia la luz. */
    aSimpleVista(dt) { const { sim } = this, dx = 1800 - sim.x, dy = 1250 - sim.y, d = Math.hypot(dx, dy); if (d > 20) { const v = Math.min(d, 420 * dt); sim.mover(dx / d * v, dy / d * v); } }
    /** Este pedazo ya está; al otro le faltan huecos: la persona vuelve a él. */
    otroFragmento(dt, s) { const { sim, motor } = this, a = s.plan.abiertos[0]; if (!a) return; const q = this.sitios.filter(p => motor.fotos.find(f => f.id === p[2])?.isla === a.isla).sort((m, n) => Math.hypot(m[0] - sim.x, m[1] - sim.y) - Math.hypot(n[0] - sim.x, n[1] - sim.y))[0]; if (!q) return; const dx = q[0] - sim.x, dy = q[1] - sim.y, d = Math.hypot(dx, dy); if (d > 20) { const v = Math.min(d, 420 * dt); sim.mover(dx / d * v, dy / d * v); } }
    enfocar(dt, s, en) { const { sim } = this, f = s.foco; if (f.fase === 'micro' || f.fase === 'rescate') this.afinar(dt, s); else if (f.fase === 'macro') this.girar(dt, s, d => sim.girarMacro(d * ((f.guia ?? 0) > (this.g0 ?? 9) + .05 ? 70 : 300) * dt)); else if (f.fase === 'volver' && en > 2) { sim.z = sim.plano(sim.x, sim.y) + (this.r() - .5) * 5 * O.campo(sim.M); sim.contacto = false; this.tf = this.t; } }
    /* Gira en un sentido; si empeora respecto de lo mejor desde que cambió, invierte. Sin señal, va y viene cada vez más lejos. */
    girar(dt, s, mueve) { const g = s.foco?.guia ?? 0; this.cambio += dt; this.mejor = Math.max(this.mejor ?? g, g); if (this.cambio > .45 && g < this.mejor - .07 || this.cambio > (this.largo || 2.2) && this.mejor < (this.g0 ?? g) + .06) { this.dir *= -1; this.cambio = 0; this.mejor = this.g0 = g; this.largo = Math.min(9, (this.largo || 2.2) * 1.45); } mueve(this.dir); }
    afinar(dt, s) { const q = s.estado + this.motor.sitio.x + this.motor.sitio.y; if (this.sitioF !== q) { this.largo = 1.6; this.cambio = 0; this.mejor = null; this.g0 = null; this.sitioF = q; } this.girar(dt, s, d => this.sim.girar(d * 2.6 * O.campo(this.sim.M) * dt)); }
  }
  return { Mano };
})();
