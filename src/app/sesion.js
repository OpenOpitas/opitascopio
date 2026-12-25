/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Sesión de escaneo: une una lámina guardada con el motor, el mosaico y la fuente de imagen.
   La fuente puede ser el simulador o la cámara real: solo cambia crearFuente(). */
Opitascopio.sesion = (() => {
  const A = Opitascopio.app, { aj, lz } = A, Al = Opitascopio.almacen, Mu = Opitascopio.muestras, { Mosaico } = Opitascopio.mosaico;
  const { Piramide } = Opitascopio.teselas;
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

  /** Para unir en casa lo que se escaneó en el laboratorio: hace de microscopio, pero no ve nada. */
  const fuenteQuieta = l => ({
    real: Boolean(l.real), quieta: true, M: l.M, upp: l.motorD?.upp, capacidades: { enfoque: 'sistema' },
    guardar: () => l.simD, async reanudar() {}, liberar() {}, cerrar() {},
  });

  /** Prepara la sesión. Si la lámina ya tenía fotos, empieza buscando una zona conocida. */
  async function abrir(l, fuente = null) {
    document.body.classList.toggle('con-camara', !!l.real);
    if (S?.l === l && (!S.sim.quieta || fuente?.quieta)) {
      if (l.real) await S.sim.reanudar();
      return S;
    }
    await cerrar();
    await Al.completar(l);
    const sim = fuente ?? await crearFuente(l), op = opMotor(l, sim);
    const motor = l.motorD
      ? Opitascopio.motor.Motor.abrir(l.motorD, op)
      : new Opitascopio.motor.Motor({ M: l.M, upp: sim.upp, guiado: l.guiado, ...op });
    const leer = n => Al.leerFoto(l.id, n);
    S = {
      l, sim, motor, mos: new Mosaico(leer), leer, retoma: motor.fotos.length > 0,
      pendientes: new Set(), sinGuardar: new Map(), estado: null, perdidas: 0,
    };
    if (motor.fotos.length) {
      await quitarSinImagen(S);
      S.mos.repintar(motor.fotos);
    } else if (l.inicio) {
      sim.ir(...l.inicio);
      sim.z = sim.plano(sim.x, sim.y) + Opitascopio.optica.campo(sim.M) * .3;
    } else if (l.real) { /* la persona ya puso y enfocó la muestra */
    } else if (l.padre) sim.z = sim.plano(sim.x, sim.y) + Opitascopio.optica.campo(sim.M) * .3;
    else colocarInicio(sim);
    return S;
  }

  /** Si la app se cerró de golpe, puede faltar la imagen de alguna foto. Se quita: así el hueco se ve y se puede
      repetir, en vez de decir que no falta nada. */
  async function quitarSinImagen(s) {
    const hay = await Al.fotosGuardadas(s.l.id).catch(() => null);
    if (!hay) return;
    const faltan = s.motor.fotos.filter(f => !hay.has(f.id));
    if (faltan.length && faltan.length < s.motor.fotos.length) for (const f of faltan) s.motor.quitar(f.id);
    s.perdidas = faltan.length + (s.l.incompletas ?? 0);
  }

  /** Al empezar, la persona ya puso la muestra bajo el objetivo y la enfocó más o menos. */
  function colocarInicio(sim) {
    const { W, H } = Mu, c = lz(90, 65), k = c.getContext('2d', { willReadFrequently: true }); k.imageSmoothingQuality = 'high'; k.drawImage(sim.mundo.cv, 0, 0, 90, 65); const d = k.getImageData(0, 0, 90, 65).data, g = Math.max(d[1], d[5], 200); let m = null;
    for (let y = 8; y < 57; y += 2) for (let x = 8; x < 82; x += 2) { let s = 0; for (let j = -7; j <= 7; j += 2) for (let i = -7; i <= 7; i += 2) { const q = ((y + j) * 90 + x + i) * 4; s += g - d[q + 1] > 6 ? 1 : 0; } const p = Math.min(s, 52) * 10 - x * .4 - y * .6; if (!m || p > m[2]) m = [x, y, p]; }
    sim.ir(m[0] * 40, m[1] * 40); sim.z = sim.plano(sim.x, sim.y) + Opitascopio.optica.campo(sim.M) * .3;
  }
  /* ---------- guardar ---------- */

  const alGuardar = new Set(); // quien quiera saber si ya está a salvo
  function marcar(s, estado, motivo = '') {
    s.estado = { estado, motivo, cuando: Date.now(), faltan: s.sinGuardar.size };
    for (const f of alGuardar) f(s);
  }

  /** Lo que se va a escribir. Una foto cuya imagen aún no está a salvo no se nombra todavía: si la app se cerrara
      ahora, la lámina quedaría como estaba antes de tomarla. n: la que se escribe en este mismo paso. */
  function resumir(s, n = null) {
    const { l, motor, sim } = s, d = motor.serializar(), faltan = new Set(s.pendientes);
    faltan.delete(n);
    if (faltan.size) {
      const antes = motor.ops.filter(o => faltan.has(o.id) && o.quitada).map(o => o.quitada);
      d.fotos = [...d.fotos.filter(f => !faltan.has(f.id)), ...antes.filter(f => !faltan.has(f.id))];
    }
    l.motorD = d;
    l.simD = sim.guardar();
    l.n = d.fotos.length;
    l.estado = motor.plan.estado;
    l.toca = Date.now();
    l.mini = null;
  }

  async function guardar(s = S) {
    await Al.guardarLamina(s.l, { preparar: () => resumir(s) });
  }

  const motivoDe = e => (
    e?.name === 'QuotaExceededError' ? 'lleno' : e instanceof Al.OtraVentana ? 'ventana' : 'fallo'
  );

  /** Escribe una foto y su lámina en un solo paso. Si falla, la foto no se pierde: queda en la memoria. */
  async function escribir(s, n) {
    for (let intento = 0; ; intento++) {
      if (!s.motor.fotos.some(f => f.id === n)) { // se deshizo mientras tanto
        s.pendientes.delete(n);
        s.sinGuardar.delete(n);
        return { ok: true };
      }
      try {
        const foto = { n, bytes: s.sinGuardar.get(n) };
        await Al.guardarLamina(s.l, { foto, preparar: () => resumir(s, n) });
        s.pendientes.delete(n);
        s.sinGuardar.delete(n);
        s.mos.aSalvo(n);
        marcar(s, 'bien');
        return { ok: true };
      } catch (e) {
        const motivo = motivoDe(e);
        console.warn('No se guardó la foto', e?.name);
        if (motivo !== 'fallo' || intento > 1) {
          marcar(s, 'mal', motivo);
          return { ok: false, motivo };
        }
        await A.espera(400 * (intento + 1));
      }
    }
  }

  /** Guarda una foto recién tomada. Devuelve { ok, motivo }: lleno, ventana, memoria o fallo. */
  async function guardarFoto(f, cv, s = S) {
    s.pendientes.add(f.id);
    marcar(s, 'guardando');
    try {
      const b = await s.mos.agregar(f, cv);
      Opitascopio.grabadora.fotoGuardada(s.l.id, f.id, b);
      s.sinGuardar.set(f.id, await b.arrayBuffer());
    } catch (e) { // el teléfono no tuvo memoria ni para comprimirla: no hay nada que conservar
      console.warn('No se pudo preparar la foto', e?.name);
      s.pendientes.delete(f.id);
      marcar(s, 'mal', 'memoria');
      return { ok: false, motivo: 'memoria' };
    }
    s.mos.repintar(s.motor.fotos);
    const r = await escribir(s, f.id);
    if (r.ok && s.motor.fotos.length % 12 === 0) guardarMini(s).catch(() => {});
    return r;
  }

  /** Vuelve a intentar con todas las que no se pudieron guardar. */
  async function reintentar(s = S) {
    for (const n of [...s.sinGuardar.keys()]) {
      const r = await escribir(s, n);
      if (!r.ok) return r;
    }
    return { ok: true };
  }

  async function cerrar() {
    if (!S) return;
    const s = S;
    S = null;
    if (s.motor.fotos.length && !s.l.demo && !s.l.borrada) {
      try {
        if (s.sinGuardar.size) await reintentar(s);
        await guardar(s);
        await guardarMini(s);
        await Al.soltarFotos(s.l.id, new Set([...s.motor.fotos.map(f => f.id), ...s.pendientes]));
      } catch (e) {
        console.warn('Al cerrar', e?.name);
      }
    }
    s.sim.liberar();
    s.mos.vaciar();
    if (!s.sinGuardar.size) Al.aligerar(s.l);
  }

  const nueva = d => { const l = { id: 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), fecha: Date.now(), toca: Date.now(), lista: false, n: 0, notas: [], detalles: [], perfil: aj.perfil, ...d }; L.unshift(l); return l; };
  const DEMOS = [{ id: 'demo-rinon', demo: true, lista: true, nombre: 'Riñón, corteza', tin: 'H&E', M: 20, sim: { muestra: 'rinon' }, n: 32, notas: [], detalles: [] }, { id: 'demo-frotis', demo: true, lista: true, nombre: 'Frotis de sangre', tin: 'Giemsa', M: 100, sim: { muestra: 'frotis' }, n: 41, notas: [], detalles: [] }, { id: 'demo-colon', demo: true, lista: true, nombre: 'Colon, pared completa', tin: 'H&E', M: 20, sim: { muestra: 'colon' }, n: 32, notas: [], detalles: [] }, { id: 'demo-ihq', demo: true, lista: true, nombre: 'Colon, inmunohistoquímica', tin: 'IHQ', M: 20, sim: { muestra: 'ihq' }, n: 32, notas: [], detalles: [] }];
  /* ---------- la lista ---------- */

  const EN_PAPELERA = 30 * 864e5;
  let falla = null;

  /** Lee las láminas del teléfono. Si no se puede, se dice: una lista vacía haría creer que se perdió todo. */
  async function cargar({ alTardar } = {}) {
    await Al.abrir({ alTardar });
    try {
      const L0 = await Al.todas();
      falla = null;
      L.splice(0, L.length, ...L0.sort((a, b) => (b.toca || 0) - (a.toca || 0)));
    } catch (e) {
      falla = e;
      console.warn('Láminas', e?.name);
      return;
    }
    for (const l of L.filter(q => q.borrada && Date.now() - q.borrada > EN_PAPELERA)) {
      await quitarDelTodo(l).catch(() => {});
    }
  }

  const visibles = () => L.filter(l => !l.borrada);
  const papelera = () => L.filter(l => l.borrada && !L.some(p => p.id === l.padre && p.borrada));
  const suyas = l => [l, ...L.filter(q => q.padre === l.id)];

  function descartar(l) {
    if (S?.l !== l) return;
    S.sim.liberar();
    S.mos.vaciar();
    S = null;
  }

  /** A la papelera, con sus detalles. Se puede recuperar durante 30 días. */
  async function borrar(l) {
    if (!l.n && !l.motorD?.fotos?.length) return quitarDelTodo(l);
    if (S && suyas(l).includes(S.l)) await cerrar();
    const borrada = Date.now();
    for (const q of suyas(l)) await Al.cambiar(q, { borrada });
    return undefined;
  }

  async function recuperar(l) {
    for (const q of suyas(l)) await Al.cambiar(q, { borrada: null });
  }

  /** Sin vuelta atrás. */
  async function quitarDelTodo(l) {
    for (const q of suyas(l)) {
      descartar(q);
      await Al.borrarLamina(q.id);
      const i = L.indexOf(q);
      if (i >= 0) L.splice(i, 1);
    }
    const p = L.find(q => q.id === l.padre);
    if (p) await Al.cambiar(p, { detalles: (p.detalles ?? []).filter(d => d.lam !== l.id) });
  }

  /* ---------- lienzo unido ---------- */

  /** Nombre con que se guarda un cuadro. gen: cuál de las uniones; cada vez que se une hay una nueva y solo cuando
      está completa se borra la anterior. Las láminas de antes usaban la clave sola. */
  const claveCuadro = (gen, nivel, k) => (!gen && !nivel ? k : `${gen ?? 0}/${nivel}/${k}`);

  function lienzoDe(l) {
    return new Piramide({
      claves: l.teselas, niveles: l.niveles ?? 1,
      leer: (nivel, k) => Al.leerTesela(l.id, claveCuadro(l.gen, nivel, k)),
    });
  }

  /** Las láminas unidas por versiones anteriores no traen los tamaños pequeños: se crean la primera vez. */
  async function conNiveles(l, avance) {
    if (l.niveles || !l.teselas?.length) return;
    const leer = (nivel, k) => Al.leerTesela(l.id, claveCuadro(l.gen, nivel, k));
    const guardarCuadro = (nivel, k, b) => Al.guardarTesela(l.id, claveCuadro(l.gen, nivel, k), b);
    try {
      const niveles = await Opitascopio.mosaico.hacerNiveles(l.teselas, leer, guardarCuadro, avance);
      await Al.cambiar(l, { niveles });
    } catch (e) {
      console.warn('Niveles', e?.name); // sin espacio: se ve igual, solo que más despacio
    }
  }

  /** Miniatura: demo desde el simulador; propia desde sus teselas o fotos. */
  const minis = {};
  const MINI = [560, 400];

  /** Dibuja en pequeño un marco del lienzo. pintar(c, X, Y, escala, ancho, alto) */
  async function enPequeno(b, pintar) {
    const [w, h] = MINI, cv = lz(w, h), c = cv.getContext('2d');
    const e = Math.min(w / (b[2] - b[0]), h / (b[3] - b[1])) * 0.96;
    const X = x => (x - (b[0] + b[2]) / 2) * e + w / 2, Y = y => (y - (b[1] + b[3]) / 2) * e + h / 2;
    c.imageSmoothingQuality = 'high';
    await pintar(c, X, Y, e, w, h);
    return cv;
  }

  async function dibujarMini(l, s) {
    if (l.lista && l.marco && (s?.mos.final || l.teselas?.length)) {
      const T = s?.mos.final ?? lienzoDe(l);
      return enPequeno(l.marco, (...a) => T.pintar(...a, { ligero: true }));
    }
    const fotos = s ? s.motor.fotos : l.motorD?.fotos ?? [];
    if (!fotos.length) return null;
    const marco = Opitascopio.plan.marco(fotos);
    if (s) return enPequeno(marco, (...a) => s.mos.vivo.pintar(...a));
    return enPequeno(marco, async (c, X, Y, e) => {
      for (const f of [...fotos].sort((a, b) => a.id - b.id)) {
        const im = await Al.leerFoto(l.id, f.id).then(q => q && createImageBitmap(q));
        if (!im) continue;
        c.drawImage(im, X(f.gx - 320), Y(f.gy - 320), 640 * e + .5, 640 * e + .5);
        im.close();
      }
    });
  }

  /** La miniatura se guarda: la lista de láminas abre al instante, tengan las fotos que tengan. */
  async function guardarMini(s) {
    const cv = await dibujarMini(s.l, s);
    if (cv) await escribirMini(s.l, cv);
  }
  async function escribirMini(l, cv) {
    const c = lz(cv.width, cv.height), k = c.getContext('2d');
    k.fillStyle = '#f7f6f8';
    k.fillRect(0, 0, c.width, c.height);
    k.drawImage(cv, 0, 0);
    const b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .85));
    if (b) await Al.guardarMini(l.id, b);
  }

  /** Los ejemplos ya vienen dibujados (pruebas/hacer-ejemplos.mjs): hacerlos aquí congelaba la app varios segundos
      cada vez que se abría. Si falta el fichero, se dibujan. */
  const EJEMPLOS = {
    'rinon-20-600': 'app/ejemplos/rinon-20-600.jpg', 'frotis-100-600': 'app/ejemplos/frotis-100-600.jpg',
    'colon-20-600': 'app/ejemplos/colon-20-600.jpg', 'ihq-20-600': 'app/ejemplos/ihq-20-600.jpg',
    'colon-20-1080': 'app/ejemplos/colon-20-1080.jpg',
  };
  function ejemplo(muestra, M, ancho) {
    const n = `${muestra}-${M}-${ancho}`;
    return minis[n] ||= new Promise((ok, mal) => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = mal;
      im.src = EJEMPLOS[n];
    }).catch(() => Mu.miniatura(muestra, M, ancho));
  }

  async function miniatura(l) {
    if (l.demo) return ejemplo(l.sim.muestra, l.M, 600);
    if (l.mini) return l.mini;
    const s = S?.l === l ? S : null;
    if (!s) {
      const b = await Al.leerMini(l.id).catch(() => null);
      if (b) return l.mini = await createImageBitmap(b);
    }
    const cv = await dibujarMini(l, s);
    if (cv && !s) escribirMini(l, cv).catch(() => {});
    return l.mini = cv;
  }
  return {
    conCamara, soltarCamara, L, visibles, papelera, DEMOS, PERFILES, perfil, escalaMedida, fuenteQuieta,
    abrir, cerrar, guardar, guardarFoto, reintentar, guardarMini, resumir, alGuardar,
    nueva, cargar, borrar, recuperar, quitarDelTodo, miniatura, ejemplo, claveCuadro, lienzoDe, conNiveles,
    get S() { return S; }, get falla() { return falla; },
  };
})();
