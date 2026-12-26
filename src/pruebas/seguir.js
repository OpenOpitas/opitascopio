/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Dejar un escaneo a medias, cerrar la app y seguir, con la cámara simulada y a 40×. Va después de recorrido.js.
   empezarYDejar() toma unas fotos y cierra. Luego se recarga la página y seguir() continúa.
   Lo que pasó queda en window.RES. */

window.empezarYDejar = async ({ fotos = 2 } = {}) => {
  const R = (window.RES = { pasos: [], errores: [] }), objetivo = 40;
  const d = ms => new Promise(r => setTimeout(r, ms));
  const C = Opitascopio.camaraSimulada, campo = Opitascopio.optica.campo(objetivo), Se = Opitascopio.sesion;
  try {
    await empezarEscaneo(R, { objetivo });
    C.mano.mover = (s, dt, t) => {
      const m = Se.S?.motor;
      if (!m?.sal) return;
      const ayuda = m.sal.lugar && m.sal.foco && !m.sal.foco.listo;
      s.z = s.plano(s.x, s.y) + (ayuda ? Math.sin(t * 2) * campo * 1.3 : 0);
      if (m.fotos.length && !R.x) [R.x, R.y] = [s.x, s.y];
      const o = m.sal.ir;
      if (!o || m.sal.lugar || m.estado !== 'siguiendo') return;
      const dx = o.x - m.pos.x, dy = o.y - m.pos.y, q = Math.hypot(dx, dy);
      if (q > 12) s.mover(dx / q * 120 * dt, dy / q * 120 * dt);
    };
    const t0 = performance.now();
    while (Se.S.motor.fotos.length < fotos) {
      if (performance.now() - t0 > 60000) throw new Error(`Solo tomó ${Se.S.motor.fotos.length} fotos`);
      await d(100);
    }
    R.fotos = Se.S.motor.fotos.length;
    await Se.cerrar();
  } catch (e) {
    R.fallo = e.message;
  }
  R.fin = true;
};

/** x, y: dónde se tomó la primera foto. viejo: como si hubieran pasado varias horas. */
window.seguir = async ({ x, y, fotos, viejo = false }) => {
  const R = (window.RES = { pasos: [], errores: [] });
  addEventListener('error', e => R.errores.push(`${e.message} ${e.filename?.split('/').pop()}:${e.lineno}`));
  const d = ms => new Promise(r => setTimeout(r, ms));
  const $ = s => document.querySelector(s);
  const { E } = Opitascopio.app, Se = Opitascopio.sesion, { sim } = Opitascopio.camaraSimulada;
  const pantallas = [];
  const hasta = async (f, que, tope = 20000) => {
    const t = performance.now();
    while (!f()) {
      if (pantallas.at(-1) !== E.actual) pantallas.push(E.actual);
      if (performance.now() - t > tope) throw new Error(`No apareció: ${que}. Pantallas: ${pantallas.join(', ')}`);
      await d(40);
    }
  };
  const paso = t => R.pasos.push(t), cierto = (c, t) => {
    if (!c) throw new Error(t);
  };
  try {
    await hasta(() => $('[data-a=seguir]'), 'el botón para seguir');
    if (viejo) for (const l of Se.L) l.toca = Date.now() - 5 * 36e5;
    sim.ir(x, y);
    sim.z = sim.plano(x, y);
    $('[data-a=seguir]').click();
    await hasta(() => $('#lz'), 'el lienzo');
    pantallas.push(E.actual);
    cierto(!pantallas.some(q => ['preparar', 'nuevo'].includes(q)), `pasó por ${pantallas.join(', ')}`);
    paso('abre directo en el lienzo');
    cierto(Boolean($('.velo')) === viejo, viejo ? 'no recordó cómo poner el 40×' : 'volvió a explicar el 40×');
    if (viejo) paso('pasadas unas horas, recuerda cómo poner el 40×');
    $('[data-a=cierraH]')?.click();
    await hasta(() => Se.S?.motor.estado === 'siguiendo', 'el lugar de antes');
    cierto(Se.S.motor.fotos.length >= fotos, `quedaron ${Se.S.motor.fotos.length} fotos de ${fotos}`);
    paso('reconoce el lugar, con todas sus fotos');
    E.acc.encuadrar();
    await hasta(() => $('#pv'), 'volver a encuadrar');
    cierto(/Seguir el escaneo/.test($('.barra').innerText), 'parece un escaneo nuevo');
    cierto(!$('.velo'), 'volvió a explicar el 40×');
    $('[data-a=atras]').click();
    await hasta(() => E.actual !== 'preparar', 'salir de encuadrar');
    cierto(E.actual === 'laminas', `la flecha de volver llevó a «${E.actual}»`);
    paso('al volver a encuadrar, la flecha regresa a las láminas');
    R.bien = true;
  } catch (e) {
    R.fallo = e.message;
  }
  R.fin = true;
};
