/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Reparte los trabajos pesados entre varios obreros. Si el navegador no deja tener obreros (al abrir la app
   con doble clic, por ejemplo) los hace aquí mismo, de a poco: tarda más, pero el resultado es idéntico. */
Opitascopio.obreros = (() => {
  const { Taller } = Opitascopio.taller;
  const PIEZAS = [
    'nucleo/optica.js', 'nucleo/registro.js', 'nucleo/lente.js', 'nucleo/union.js', 'app/taller.js',
  ];
  const MIO = document.currentScript?.src ?? '';
  const OCIO = 40000; // sin trabajo durante este tiempo se despiden: así devuelven su memoria
  const ARRANQUE = 6000;

  const nucleos = navigator.hardwareConcurrency || 2, enTelefono = matchMedia('(pointer: coarse)').matches;
  const CUANTOS = Math.max(1, Math.min(enTelefono ? 3 : 6, nucleos - 1));

  let equipo = [], roto = false, numero = 0, reloj = 0, local = null;
  const cola = [], fuentes = new Map();

  const leer = async (lam, id) => (await fuentes.get(lam)?.(id)) ?? null;

  /* ---------- contratar ---------- */

  /** De dónde sale el código del obrero. En un solo HTML va dentro de la página. */
  let direccion = null;
  function codigo() {
    if (direccion) return direccion;
    const dentro = n => document.querySelector(`script[data-f="${n}"]`)?.textContent;
    const textos = [...PIEZAS, 'app/obrero.js'].map(dentro);
    if (textos.every(Boolean)) {
      direccion = URL.createObjectURL(new Blob([textos.join('\n;\n')], { type: 'text/javascript' }));
    } else if (MIO) direccion = new URL('obrero.js', MIO).href;
    else throw new Error('Sin código para el obrero');
    return direccion;
  }

  function contratar() {
    if (equipo.length || roto) return;
    try {
      const url = codigo();
      equipo = Array.from({ length: CUANTOS }, (_, n) => nuevo(url, n));
    } catch {
      rendirse();
    }
  }

  function nuevo(url, n) {
    const o = { n, w: new Worker(url), listo: false, trabajo: null, suyos: [] };
    o.w.onmessage = ({ data }) => recibir(o, data);
    o.w.onerror = e => {
      e.preventDefault?.();
      rendirse();
    };
    o.plazo = setTimeout(() => { if (!o.listo) rendirse(); }, ARRANQUE);
    return o;
  }

  function recibir(o, data) {
    if (data.noSirvo) return rendirse();
    if (data.listo) {
      o.listo = true;
      clearTimeout(o.plazo);
      return repartir();
    }
    if (data.pide) {
      return leer(data.lam, data.id).catch(() => null)
        .then(foto => o.w.postMessage({ trae: data.pide, foto }));
    }
    const t = o.trabajo;
    if (!t || t.n !== data.fin) return undefined;
    if (data.error && !/sin empezar/.test(data.error)) { // quizá le faltó memoria: se repite aquí, sin prisa
      console.warn('Obrero', data.error);
      return rendirse();
    }
    o.trabajo = null;
    if (data.error) t.mal(new Error(data.error));
    else t.ok(data.salida);
    return repartir();
  }

  /** Los obreros no sirven aquí: lo que tenían pendiente se hace en la página. */
  function rendirse() {
    if (roto) return;
    roto = true;
    const quedan = equipo.flatMap(o => [o.trabajo, ...o.suyos]).filter(Boolean);
    despedir();
    for (const t of [...quedan, ...cola.splice(0)]) aqui(t);
  }

  function despedir() {
    clearTimeout(reloj);
    for (const o of equipo) {
      clearTimeout(o.plazo);
      o.w.terminate();
    }
    equipo = [];
  }

  /* ---------- repartir ---------- */

  function repartir() {
    clearTimeout(reloj);
    for (const o of equipo) {
      if (!o.listo || o.trabajo) continue;
      const t = o.suyos.shift() ?? cola.shift();
      if (!t) continue;
      o.trabajo = t;
      try {
        o.w.postMessage({ n: t.n, tarea: t.tarea, datos: t.datos }, t.pasar);
      } catch (e) {
        o.trabajo = null;
        t.mal(e);
      }
    }
    if (equipo.every(o => !o.trabajo && !o.suyos.length) && !cola.length) reloj = setTimeout(despedir, OCIO);
  }

  let turno = Promise.resolve();
  const respirar = () => new Promise(ok => {
    const c = new MessageChannel();
    c.port1.onmessage = () => ok();
    c.port2.postMessage(0);
  });
  function aqui(t) {
    local ??= new Taller(leer, { abiertas: 10, grises: 24 });
    turno = turno.then(respirar).then(() => local.hacer(t.tarea, t.datos)).then(q => t.ok(q.salida), t.mal);
  }

  /** Pide un trabajo. quien: número de obrero, para que aproveche lo que ya tiene abierto. pronto: se
      cuela. */
  function hacer(tarea, datos, { quien = null, pasar = [], pronto = false } = {}) {
    return new Promise((ok, mal) => {
      const t = { n: ++numero, tarea, datos, pasar, ok, mal };
      contratar();
      if (roto) return aqui(t);
      const donde = quien == null ? cola : equipo[quien % equipo.length].suyos;
      if (pronto) donde.unshift(t);
      else donde.push(t);
      return repartir();
    });
  }

  /** El mismo trabajo para todos: por ejemplo, «empieza esta lámina». */
  function todos(tarea, datos) {
    contratar();
    return Promise.all(Array.from({ length: cuantos() }, (_, quien) => hacer(tarea, datos, { quien })));
  }

  const cuantos = () => (roto ? 1 : CUANTOS);

  return {
    hacer, todos, cuantos,
    /** Que vayan llegando: arrancar toma un momento y conviene que ya estén cuando haya trabajo. */
    preparar: () => {
      contratar();
      if (!roto) repartir();
    },
    /** De dónde se leen las fotos de una lámina: f(número) devuelve la imagen comprimida. */
    fuente: (lam, f) => { fuentes.set(lam, f); },
    olvidar: lam => { fuentes.delete(lam); },
    get aparte() { return !roto; },
    /** Para las pruebas: obliga a trabajar en la página, como en un navegador sin obreros. */
    sinObreros: rendirse,
    /** Para las pruebas: uno deja de responder a la mitad de su trabajo. */
    tumbar: () => equipo.find(o => o.trabajo)?.w.dispatchEvent(new Event('error')),
  };
})();
