/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Catálogo de situaciones reales. Cada una dice cómo se provoca, qué debe notar la app y cómo se sale.
   Lo usan el panel del simulador, el banco de situaciones de la app y las pruebas automáticas.
     sim, motor   condiciones de partida
     tras         número de fotos tras las que ocurre (0: desde el inicio)
     provoca(c)   c = {sim, motor}
     nota(c)      la app se dio cuenta; c añade s (salida del motor)
     arregla(c)   lo que hace la persona
     meta         'sigue' (se recupera y toma más fotos) | 'completo' | 'pregunta' | 'rescate' */
Opitascopio.situaciones = (() => {
  const C10 = { muestra: 'colon', objetivo: 10, inicio: [1500, 1100] }, C40 = { muestra: 'colon', objetivo: 40, inicio: [1400, 1100] }, R10 = { muestra: 'rinon', objetivo: 10, inicio: [1600, 1100] };
  const bloqueo = id => c => c.s.bloqueo === id, resuelve = id => c => c.sim.resolver(id);
  const LISTA = [
    /* laboratorio y muestras */
    { id: 'normal', g: 'Laboratorio', n: 'Todo normal', d: 'Clínico, objetivo 10×, hematoxilina y eosina.', sim: C10, meta: 'completo' },
    { id: 'escolar', g: 'Laboratorio', n: 'Lámina movida con el dedo', d: 'Microscopio escolar sin perillas de platina: tiembla y gira un poco.', sim: { ...R10, equipo: 'escolar' }, meta: 'completo' },
    { id: 'antiguo', g: 'Laboratorio', n: 'Lámpara amarilla y perillas flojas', d: 'Equipo antiguo, con luz halógena y holgura.', sim: { ...C10, equipo: 'antiguo' }, meta: 'completo' },
    { id: 'palida', g: 'Laboratorio', n: 'Tinción desvanecida', d: 'Casi sin color: el tejido se confunde con el vidrio.', sim: { ...C10, muestra: 'palida' }, meta: 'completo' },
    { id: 'sintenir', g: 'Laboratorio', n: 'Sin teñir', d: 'Solo se distingue por textura. Necesita el fondo medido.', sim: { ...R10, muestra: 'sintenir' }, fondo: true, meta: 'completo' },
    { id: 'plata', g: 'Laboratorio', n: 'Impregnación con plata', d: 'Gris y negro, sin color que ayude.', sim: { ...R10, muestra: 'plata' }, meta: 'completo' },
    { id: 'ihq', g: 'Laboratorio', n: 'Inmunohistoquímica', d: 'Marrón y azul en lugar de rosa y violeta.', sim: { ...C10, muestra: 'ihq' }, meta: 'completo' },
    { id: 'frotis', g: 'Laboratorio', n: 'Frotis a 100× con aceite', d: 'Células sueltas, sin cubreobjetos.', sim: { muestra: 'frotis', objetivo: 100, inicio: [1500, 1200] }, meta: 'sigue', fotos: 6 },
    { id: 'gruesa', g: 'Laboratorio', n: 'Corte más grueso que el foco', d: 'Células a dos alturas: no entran juntas en foco.', sim: { muestra: 'gruesa', objetivo: 40, inicio: [1500, 1200], telefono: 'nativo' }, meta: 'sigue', fotos: 3 },
    { id: 'biopsias', g: 'Laboratorio', n: 'Cortes seriados casi idénticos', d: 'Tres cortes de la misma biopsia. La app debe preguntar o ponerlos aparte, nunca mezclarlos.', sim: { muestra: 'biopsias', objetivo: 10, inicio: [1385, 1010] }, motor: { ajustes: { seriados: true } }, tras: 3, provoca: c => { c.otra = [2185, 1060]; }, nota: c => c.s.pregunta || c.t > c.t0 + 1 && c.s.estado === 'siguiendo', meta: 'sigue', plazo: 90 },
    { id: 'biopsias2', g: 'Laboratorio', n: 'Cortes seriados sin avisar', d: 'La persona no dijo que había varios. Al volver del vidrio, la app igual debe preguntar.', sim: { muestra: 'biopsias', objetivo: 10, inicio: [1385, 1010] }, motor: { ajustes: { seriados: null } }, tras: 3, provoca: c => { c.otra = [2185, 1060]; }, nota: c => c.s.pregunta || c.t > c.t0 + 1 && c.s.estado === 'siguiendo', meta: 'sigue', plazo: 90 },
    { id: 'tma', g: 'Laboratorio', n: 'Muchos discos pequeños', d: 'Micromatriz: tejido en islas separadas por vidrio.', sim: { muestra: 'tma', objetivo: 10 }, meta: 'sigue', fotos: 6 },
    /* foco */
    { id: 'fijo', g: 'Enfoque', n: 'Teléfono sin autoenfoque', d: 'Todo depende de la persona.', sim: { ...R10, telefono: 'fijo' }, meta: 'completo' },
    { id: 'auto', g: 'Enfoque', n: 'Autoenfoque a 40×', d: 'El teléfono corrige lo que alcanza y solo entonces pide la perilla.', sim: { ...C40, telefono: 'nativo' }, meta: 'sigue', fotos: 8 },
    { id: 'macro', g: 'Enfoque', n: 'Foco perdido a 10×', d: 'Alguien giró el macrométrico. Aquí sí es seguro usarlo.', sim: C10, tras: 2, provoca: c => c.sim.inyectar('macro'), nota: c => c.s.foco?.fase === 'macro', meta: 'sigue', plazo: 60 },
    { id: 'macro40', g: 'Enfoque', n: 'Foco perdido a 40×', d: 'El macrométrico podría romper la lámina: debe mandar a volver al 10×.', sim: C40, tras: 2, provoca: c => c.sim.subir(-120), nota: c => c.s.foco?.fase === 'volver', prohibe: c => c.s.foco?.fase === 'macro', meta: 'sigue', plazo: 70 },
    { id: 'pliegue', g: 'Enfoque', n: 'Pliegue en el tejido', d: 'Una zona que nunca enfocará. No debe atascar a nadie ni pasar por nítida.', sim: C40, tras: 2, provoca: c => { const o = c.motor.plan.objetivo; c.sim.pliegues.push({ x: c.sim.x + o.x - c.motor.pos.x, y: c.sim.y + o.y - c.motor.pos.y }); }, nota: c => c.s.foco?.fase === 'rescate' || c.motor.omitidos.length > 0 || c.motor.fotos.at(-1).nd.length > 0, meta: 'sigue', plazo: 90 },
    { id: 'aceite40', g: 'Enfoque', n: 'Aceite en el objetivo seco', d: 'Se ve velado y girar no lo arregla.', sim: C40, tras: 1, provoca: c => c.sim.inyectar('aceite40'), nota: c => c.motor.foco.sospecha, arregla: resuelve('aceite40'), meta: 'sigue', plazo: 150 },
    { id: 'alreves', g: 'Enfoque', n: 'Lámina al revés', d: 'A 10× enfoca, a 40× hay un vidrio de por medio.', sim: C40, provoca: c => c.sim.inyectar('alreves'), nota: c => ['volver', 'rescate'].includes(c.s.foco?.fase), arregla: c => { c.sim.resolver('alreves'); c.sim.z = c.sim.plano(c.sim.x, c.sim.y); }, meta: 'sigue', plazo: 90 },
    /* accidentes */
    { id: 'golpe', g: 'Accidentes', n: 'Golpe a la mesa', d: 'La lámina salta a otro sitio.', sim: C10, tras: 4, provoca: c => c.sim.inyectar('golpe'), nota: c => ['perdido', 'vidrio'].includes(c.s.estado), meta: 'sigue' },
    { id: 'telefono', g: 'Accidentes', n: 'El teléfono se corre', d: 'Aparece un borde negro.', sim: C10, tras: 3, provoca: c => c.sim.inyectar('telefono'), nota: bloqueo('telefono'), arregla: resuelve('telefono'), meta: 'sigue' },
    { id: 'objetivo', g: 'Accidentes', n: 'Cambio de objetivo sin avisar', d: 'La escala cambia de golpe.', sim: C10, tras: 4, provoca: c => c.sim.inyectar('objetivo'), nota: c => ['perdido', 'vidrio'].includes(c.s.estado), arregla: resuelve('objetivo'), espera: 6, meta: 'sigue' },
    { id: 'otra', g: 'Accidentes', n: 'Cambiaron la lámina', d: 'Ya no es la misma muestra: no debe mezclarla.', sim: C10, tras: 5, provoca: c => c.sim.inyectar('otra'), nota: c => ['perdido', 'vidrio'].includes(c.s.estado), arregla: resuelve('otra'), espera: 9, meta: 'sigue' },
    /* luz y óptica */
    { id: 'luz', g: 'Luz y lentes', n: 'Baja la luz de golpe', d: 'Cambian el brillo y el color.', sim: C10, tras: 3, provoca: c => c.sim.inyectar('luz'), nota: c => c.motor.luzVista, meta: 'sigue' },
    { id: 'parpadeo', g: 'Luz y lentes', n: 'LED que parpadea', d: 'Bandas que recorren la imagen.', sim: C10, tras: 2, provoca: c => c.sim.inyectar('parpadeo'), nota: bloqueo('parpadeo'), arregla: resuelve('parpadeo'), meta: 'sigue' },
    { id: 'mota', g: 'Luz y lentes', n: 'Mota en un lente', d: 'Está fija aunque la muestra se mueva.', sim: C10, tras: 1, provoca: c => c.sim.inyectar('mota'), nota: bloqueo('mota'), arregla: resuelve('mota'), meta: 'sigue' },
    { id: 'burbuja', g: 'Luz y lentes', n: 'Burbuja en el aceite', d: 'Una mancha grande a 100×.', sim: { muestra: 'colon', objetivo: 100, inicio: [1500, 1300], telefono: 'nativo' }, tras: 1, provoca: c => c.sim.inyectar('burbuja'), nota: c => c.s.bloqueo === 'burbuja' || c.s.bloqueo === 'mota', arregla: resuelve('burbuja'), meta: 'sigue', plazo: 120 },
    { id: 'calor', g: 'Luz y lentes', n: 'El teléfono se calienta', d: 'La cámara va a tirones.', sim: C10, tras: 2, provoca: c => c.sim.inyectar('calor'), nota: c => c.s.senales.lento, arregla: resuelve('calor'), meta: 'sigue' },
  ];
  return { LISTA, de: id => LISTA.find(q => q.id === id) };
})();
