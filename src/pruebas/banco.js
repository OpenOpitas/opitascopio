/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Banco: recorre un escaneo completo con reloj simulado y compara contra la verdad del simulador. */
Opitascopio.banco = (() => {
  const F = 640;
  const cede = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });
  async function correr({ sim: op, motor: om = {}, tMax = 120, alPaso, hasta, prep, cadaT = .033 }) {
    const sim = new Opitascopio.microscopio.Microscopio({ semilla: 7, ...op }), x0 = op.inicio; if (x0) { sim.ir(...x0); sim.z = sim.plano(...x0); }
    const motor = new Opitascopio.motor.Motor({ M: sim.M, upp: sim.upp, capacidades: sim.capacidades, ajustes: { dedo: sim.eq.platina === 'dedo', ...om.ajustes }, guiado: om.guiado ?? true }), mano = new Opitascopio.mano.Mano(sim, motor), reg = [], ev = {}; prep?.({ sim, motor, mano }); let t = 0, s = null, k = 0, fases = {}, maxEsc = 0, ms = 0;
    for (; t < tMax; t += cadaT) {
      if (k % 30 === 29) await cede();
      sim.paso(cadaT); const a = performance.now(), im = sim.cuadro(), lec = Opitascopio.lector.leer(im, { parches: k++ % 3 === 0, desv: motor.desv, reusar: true }); s = motor.procesar(lec, t); ms += performance.now() - a;
      if (s.orden?.tipo === 'enfocar') sim.enfocar(s.orden.v); if (s.orden?.tipo === 'reiniciar') sim.reiniciarEnfoque();
      s.eventos.forEach(e => ev[e] = (ev[e] || 0) + 1); if (s.foco?.fase) fases[s.foco.fase] = +((fases[s.foco.fase] || 0) + cadaT).toFixed(2); if (s.bloqueo) ev['bloqueo_' + s.bloqueo] = (ev['bloqueo_' + s.bloqueo] || 0) + 1;
      if (s.tomar) { reg.push({ f: s.tomar, x: sim.x, y: sim.y, ang: sim.ang, er: sim.errores() }); mano.recordar(); }
      const acc = alPaso ? alPaso({ sim, motor, mano, s, t, reg }) : mano.paso(cadaT, s); if (acc === 'tope') motor.tope(); if (acc === 'fragmento') motor.empezarFragmento(); if (acc === 'pregunta') { const p = motor.pregunta, q = reg.reduce((a, r) => Math.hypot(r.f.gx - p.x, r.f.gy - p.y) < Math.hypot(a.f.gx - p.x, a.f.gy - p.y) ? r : a); motor.responderCorte(Math.hypot(sim.x - q.x - (p.x - q.f.gx), sim.y - q.y - (p.y - q.f.gy)) < 80); } if (acc === 'aceptar') { const f = motor.capturar(motor.lec, { forzar: true }); if (f) { reg.push({ f, x: sim.x, y: sim.y, ang: sim.ang, er: sim.errores() }); mano.recordar(); } else motor.omitir(); }
      if (hasta ? hasta({ sim, motor, s, t }) : motor.fotos.length && (motor.plan.estado === 'completo' || motor.plan.estado === 'con_huecos')) break;
    }
    return { sim, motor, reg, t: +t.toFixed(1), ev, fases, ms: +(ms / k).toFixed(1), s, ...medir(reg, motor) };
  }
  /** Corre una situación del catálogo y dice si la app la notó y si se salió de ella. */
  async function situacion(q, tope = 120) {
    const c = { t0: null, tn: null, malo: false }, n0 = q.tras ?? 0; let antes = 0;
    const prep = ({ sim, motor }) => { if (q.fondo) { const [x, y] = [sim.x, sim.y]; sim.ir(420, 380); sim.z = sim.plano(sim.x, sim.y); for (let i = 0; i < 3; i++) { sim.paso(.05); sim.vib = 0; sim.cuadro(); } motor.det.fijarFondo(Opitascopio.lector.leer(sim.cuadro()).rgb); sim.ir(x, y); sim.z = sim.plano(x, y); sim.cuadro(); } };
    const r = await correr({ sim: q.sim, motor: q.motor, tMax: q.plazo ? q.plazo + 30 : tope, prep, alPaso: p => {
      Object.assign(c, p); if (c.t0 == null && q.provoca && (n0 === 'completo' ? ['completo', 'con_huecos'].includes(p.motor.plan.estado) : p.motor.fotos.length >= n0)) { c.t0 = p.t; antes = p.motor.fotos.length; q.provoca(c); if (c.otra) { p.sim.ir(...c.otra); p.motor.estado = 'vidrio'; p.motor.desdeVidrio = true; } }
      if (c.t0 != null) { if (q.prohibe?.(c)) c.malo = true; if (c.tn == null && (q.nota ? q.nota(c) : q.meta === 'pregunta' ? p.s.pregunta : true)) c.tn = p.t; if (c.tn != null && q.arregla && !c.hecho && p.t - c.tn > (q.espera ?? 1.2)) { c.hecho = true; q.arregla(c); if (p.motor.det.fija) p.motor.det.olvidarFija(); } if (q.arregla && !c.hecho && (p.s.bloqueo || q.espera)) return p.mano.paso(.033, { ...p.s, bloqueo: null, lugar: false, plan: { objetivo: q.espera ? null : p.s.plan.objetivo } }); }
      return p.mano.paso(.033, p.s);
    }, hasta: ({ motor, s, t }) => { const fin = ['completo', 'con_huecos'].includes(motor.plan.estado); if (q.meta === 'pregunta') return c.tn != null; if (q.meta === 'completo') return fin; const mas = motor.fotos.length - antes; return q.provoca ? c.tn != null && (!q.arregla || c.hecho) && (mas >= 2 || fin && c.t0 != null && t > c.t0 + 1) : motor.fotos.length >= (q.fotos || 5) || fin; } });
    const fin = ['completo', 'con_huecos'].includes(r.motor.plan.estado), limite = q.plazo ? q.plazo + 29 : tope - 1, ok = r.falsas === 0 && !c.malo && r.t < limite && (q.meta === 'completo' ? fin : true) && (!q.provoca || c.tn != null); r.sim.liberar();
    return { id: q.id, ok, noto: c.tn == null ? null : +(c.tn - (c.t0 ?? 0)).toFixed(1), malo: c.malo, r, texto: `${ok ? 'BIEN' : 'FALLA'} ${q.id} noto ${c.tn == null ? '-' : (c.tn - (c.t0 ?? 0)).toFixed(1) + 's'}${c.malo ? ' PROHIBIDO' : ''} :: ${resumen(r)}` };
  }
  /** Error de colocación por fragmento, quitando el desplazamiento común. */
  function medir(reg, motor) {
    const vivos = reg.filter(r => motor.fotos.includes(r.f)), er = []; for (const id of new Set(vivos.map(r => r.f.isla))) { const g = vivos.filter(r => r.f.isla === id), md = a => { const o = [...a].sort((p, q) => p - q); return o[o.length >> 1]; }, mx = md(g.map(r => r.x - r.f.gx)), my = md(g.map(r => r.y - r.f.gy)); g.forEach(r => { r.error = Math.hypot(r.x - r.f.gx - mx, r.y - r.f.gy - my); er.push(r.error); }); }
    er.sort((a, b) => a - b); return { n: vivos.length, errMed: +(er[er.length >> 1] || 0).toFixed(1), errMax: +(er.at(-1) || 0).toFixed(1), falsas: er.filter(e => e > 60).length, malas: motor.fotos.filter(f => f.mala).length };
  }
  const resumen = r => `t ${r.t}s fotos ${r.n} err ${r.errMed}/${r.errMax}px falsas ${r.falsas} malas ${r.malas} islas ${Object.keys(r.motor.islas).length} plan ${r.motor.plan.estado}(${r.motor.plan.abiertos.length}) est ${r.s.estado} ${r.ms}ms ev ${JSON.stringify(r.ev)} fases ${JSON.stringify(r.fases)}`;
  return { correr, medir, resumen, situacion };
})();
