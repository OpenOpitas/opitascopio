/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Sesión de escaneo: une una lámina guardada con el motor, el mosaico y la fuente de imagen.
   La fuente puede ser el simulador o la cámara real: solo cambia crearFuente(). */
Opitascopio.sesion = (() => {
  const A = Opitascopio.app, { aj, lz } = A, Al = Opitascopio.almacen, Mu = Opitascopio.muestras, { Mosaico } = Opitascopio.mosaico;
  const L = []; let S = null;

  const PERFILES = () => ({ ...Object.fromEntries(Object.entries(Mu.EQUIPOS).map(([k, q]) => [k, { n: q.n, objetivos: q.objetivos, platina: q.platina, luz: q.luz, fn: q.fn }])), ...(aj.perfiles || {}) });
  const perfil = () => PERFILES()[aj.perfil] || PERFILES().clinico;
  /** Todavía no hay forma de calibrar con una regla de microscopio: toda escala se muestra como aproximada. */
  const escalaMedida = () => false;

  /** Con cámara o con simulador. Si la persona no eligió, se usa la cámara en teléfonos donde esté disponible. */
  const conCamara = () => {
    if (Opitascopio.microscopioReal.impedimento()) return false;
    if (Opitascopio.grabadora.codigo) return true; // abierta con el código QR: siempre con la cámara
    return aj.fuente ? aj.fuente === 'camara' : matchMedia('(pointer: coarse)').matches;
  };

  async function abrirCamara(l) {
    if (aj.grabar && Opitascopio.instalar.deBolsillo) Opitascopio.grabadora.empezar();
    const fuente = new Opitascopio.microscopioReal.MicroscopioReal({ M: l.M, fn: perfil().fn });
    fuente.recuperar(l.simD);
    if (l.motorD?.fotos?.length) fuente.escalaFija = l.motorD.upp; // al volver otro día, misma escala que las fotos anteriores
    await fuente.abrir({ id: aj.camara || null });
    Opitascopio.grabadora.anotar('camara', { ...fuente.ajustes(), id: undefined, capacidades: { ...fuente.capacidades, crudas: undefined } });
    fuente.alCortarse = () => A.avisar('La cámara se cortó. Vuelve a abrir el escaneo para seguir');
    return fuente;
  }

  /** Fuera de las pantallas con cámara se apaga: ahorra batería y la persona no se siente grabada. */
  function soltarCamara(pantalla) {
    if (!['preparar', 'escanear'].includes(pantalla) && S?.sim.real) S.sim.cerrar();
  }

  const crearFuente = async (l) => l.real ? abrirCamara(l) : l.simD ? Opitascopio.microscopio.Microscopio.abrir(l.simD) : new Opitascopio.microscopio.Microscopio({ ...l.sim, objetivo: l.M, centro: l.centro, semilla: (Date.now() % 997) + 3 });
  const opMotor = (l, sim) => ({ capacidades: sim.capacidades, ajustes: { auto: aj.auto, planos: aj.planos, dedo: l.dedo || l.aMano, calmado: !!l.real, seriados: l.seriados ?? null } });

  /** Prepara la sesión. Si la lámina ya tenía fotos, empieza buscando una zona conocida. */
  async function abrir(l, fuente = null) {
    document.body.classList.toggle('con-camara', !!l.real); if (S?.l === l) { if (l.real) await S.sim.reanudar(); return S; } await cerrar(); const sim = fuente ?? await crearFuente(l), motor = l.motorD ? Opitascopio.motor.Motor.abrir(l.motorD, opMotor(l, sim)) : new Opitascopio.motor.Motor({ M: l.M, upp: sim.upp, guiado: l.guiado, ...opMotor(l, sim) }), mos = new Mosaico();
    S = { l, sim, motor, mos, retoma: motor.fotos.length > 0, leer: n => Al.leerFoto(l.id, n) }; if (motor.fotos.length) await mos.repintar(motor.fotos, S.leer); else if (l.inicio) { sim.ir(...l.inicio); sim.z = sim.plano(sim.x, sim.y) + Opitascopio.optica.campo(sim.M) * .3; } else if (l.real) { /* la persona ya puso y enfocó la muestra */ } else if (l.padre) sim.z = sim.plano(sim.x, sim.y) + Opitascopio.optica.campo(sim.M) * .3; else colocarInicio(sim); return S;
  }
  /** Al empezar, la persona ya puso la muestra bajo el objetivo y la enfocó más o menos. */
  function colocarInicio(sim) {
    const { W, H } = Mu, c = lz(90, 65), k = c.getContext('2d', { willReadFrequently: true }); k.imageSmoothingQuality = 'high'; k.drawImage(sim.mundo.cv, 0, 0, 90, 65); const d = k.getImageData(0, 0, 90, 65).data, g = Math.max(d[1], d[5], 200); let m = null;
    for (let y = 8; y < 57; y += 2) for (let x = 8; x < 82; x += 2) { let s = 0; for (let j = -7; j <= 7; j += 2) for (let i = -7; i <= 7; i += 2) { const q = ((y + j) * 90 + x + i) * 4; s += g - d[q + 1] > 6 ? 1 : 0; } const p = Math.min(s, 52) * 10 - x * .4 - y * .6; if (!m || p > m[2]) m = [x, y, p]; }
    sim.ir(m[0] * 40, m[1] * 40); sim.z = sim.plano(sim.x, sim.y) + Opitascopio.optica.campo(sim.M) * .3;
  }
  async function cerrar() { if (!S) return; const s = S; S = null; if (s.motor.fotos.length && !s.l.demo) { try { await guardar(s); } catch { /* ya se avisó */ } } s.sim.liberar(); s.mos.vaciar(); }
  function resumen(s) { const { l, motor, sim } = s; l.motorD = motor.serializar(); l.simD = sim.guardar(); l.n = motor.fotos.length; l.estado = motor.plan.estado; l.toca = Date.now(); l.mini = null; }
  async function guardar(s = S) { resumen(s); await Al.guardarLamina(s.l); }
  /** Guarda una foto antes de darla por buena. Devuelve false si no hubo espacio. */
  async function guardarFoto(f, cv, s = S) {
    try { const b = await s.mos.agregar(f, cv); Opitascopio.grabadora.fotoGuardada(s.l.id, f.id, b); await Al.guardarFoto(s.l.id, f.id, b); if (f.quita || f.movidas?.length || f.fundida) s.mos.repintar(s.motor.fotos, s.leer); await guardar(s); return true; } catch (e) { console.warn('No se guardó la foto', e?.name); return false; }
  }

  const nueva = d => { const l = { id: 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), fecha: Date.now(), toca: Date.now(), lista: false, n: 0, notas: [], detalles: [], perfil: aj.perfil, ...d }; L.unshift(l); return l; };
  const DEMOS = [{ id: 'demo-rinon', demo: true, lista: true, nombre: 'Riñón, corteza', tin: 'H&E', M: 20, sim: { muestra: 'rinon' }, n: 32, notas: [], detalles: [] }, { id: 'demo-frotis', demo: true, lista: true, nombre: 'Frotis de sangre', tin: 'Giemsa', M: 100, sim: { muestra: 'frotis' }, n: 41, notas: [], detalles: [] }, { id: 'demo-colon', demo: true, lista: true, nombre: 'Colon, pared completa', tin: 'H&E', M: 20, sim: { muestra: 'colon' }, n: 32, notas: [], detalles: [] }, { id: 'demo-ihq', demo: true, lista: true, nombre: 'Colon, inmunohistoquímica', tin: 'IHQ', M: 20, sim: { muestra: 'ihq' }, n: 32, notas: [], detalles: [] }];
  async function cargar() { await Al.abrir(); try { L.push(...(await Al.todas()).sort((a, b) => (b.toca || 0) - (a.toca || 0))); } catch { /* sin datos */ } }
  async function borrar(l) { if (S?.l === l) { S.sim.liberar(); S.mos.vaciar(); S = null; } for (const d of l.detalles || []) { const h = L.find(q => q.id === d.lam); if (h) { L.splice(L.indexOf(h), 1); await Al.borrarLamina(h.id); } } const i = L.indexOf(l); if (i >= 0) L.splice(i, 1); const p = L.find(q => q.id === l.padre); if (p) { p.detalles = p.detalles.filter(d => d.lam !== l.id); await Al.guardarLamina(p); } await Al.borrarLamina(l.id); }

  /** Miniatura: demo desde el simulador; propia desde sus teselas o fotos. */
  const minis = {};
  /** La lámina ya unida, en pequeño. Devuelve null si falta alguna tesela: entonces se arma con las fotos. */
  async function miniaturaUnida(l, s) {
    if (!l.lista || !l.marco) return null;
    const b = l.marco, cv = lz(560, 400), c = cv.getContext('2d');
    const e = Math.min(560 / (b[2] - b[0]), 400 / (b[3] - b[1])) * 0.96;
    const X = x => (x - (b[0] + b[2]) / 2) * e + 280, Y = y => (y - (b[1] + b[3]) / 2) * e + 200;
    c.imageSmoothingQuality = 'high';
    if (s?.mos.final) {
      s.mos.final.dibujar(c, X, Y, e, 560, 400);
      return cv;
    }
    for (const k of l.teselas ?? []) {
      const [i, j] = k.split(',').map(Number), im = await Al.leerTesela(l.id, k).then(q => q && createImageBitmap(q));
      if (!im) return null;
      c.drawImage(im, X(i * 512), Y(j * 512), 512 * e + 0.5, 512 * e + 0.5);
      im.close();
    }
    return l.teselas?.length ? cv : null;
  }
  async function miniatura(l) {
    if (l.demo) return minis[l.sim.muestra + l.M] ||= Mu.miniatura(l.sim.muestra, l.M, 600); if (l.mini) return l.mini; const s = S?.l === l ? S : null, fotos = s ? s.motor.fotos : l.motorD?.fotos || []; if (!fotos.length) return null;
    const unida = await miniaturaUnida(l, s).catch(() => null);
    if (unida) return l.mini = unida;
    const b = Opitascopio.plan.marco(fotos), cv = lz(560, 400), c = cv.getContext('2d'), e = Math.min(560 / (b[2] - b[0]), 400 / (b[3] - b[1])) * .96; c.imageSmoothingQuality = 'high'; const X = x => (x - (b[0] + b[2]) / 2) * e + 280, Y = y => (y - (b[1] + b[3]) / 2) * e + 200;
    if (s) s.mos.vivo.dibujar(c, X, Y, e, 560, 400); else for (const f of [...fotos].sort((a, q) => a.id - q.id)) { const im = await Al.leerFoto(l.id, f.id).then(q => q && createImageBitmap(q)); if (!im) continue; c.drawImage(im, X(f.gx - 320), Y(f.gy - 320), 640 * e + .5, 640 * e + .5); im.close(); }
    return l.mini = cv;
  }
  return { conCamara, soltarCamara, L, DEMOS, PERFILES, perfil, escalaMedida, abrir, cerrar, guardar, guardarFoto, nueva, cargar, borrar, miniatura, get S() { return S; } };
})();
