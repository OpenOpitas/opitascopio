/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Graba la sesión de prueba: lo que vio la cámara, lo que mostró la pantalla, lo que decidió el motor,
   los avisos, los toques y los errores. Solo si la persona acepta.
   Con el código QR va al computador mientras ocurre, sin salir de su red. En la versión de bolsillo se queda
   en el teléfono hasta que la persona la comparta (grabaciones.js). */
Opitascopio.grabadora = (() => {
  const A = Opitascopio.app, { $, raiz } = A;
  const codigo = /^#([0-9a-f]{10})$/.exec(location.hash)?.[1] ?? null;
  const enTelefono = !codigo && Opitascopio.instalar.deBolsillo;
  const pidePermiso = Boolean(codigo) || (enTelefono && new URLSearchParams(location.search).has('probar'));
  const CADA = 0.25; // segundos entre imágenes de la cámara
  const CADA_QUIETO = 1; // si nada se mueve, basta con una por segundo
  const CADA_PANTALLA = 1.5;
  const TOPE_ESPERA = 80e6; // lo que se guarda en memoria si se corta el Wi-Fi

  const inicio = performance.now();
  const ahora = () => (performance.now() - inicio) / 1000;
  const ms = t => String(Math.round(t * 1000)).padStart(8, '0');

  let activa = false, sesion = '', eventos = [], parte = 0;
  let cola = [], enEspera = 0, subiendo = 0, fallos = 0, enviados = 0, perdidas = 0;
  let ultima = -9, ultimaPantalla = -9, comprimiendo = 0, ultimoAviso = '', ocupada = false, noAntes = 0;

  /* ---------- envío ---------- */

  function encolar(nombre, cuerpo) {
    const peso = cuerpo.size ?? cuerpo.length;
    if (enEspera + peso > TOPE_ESPERA && nombre.endsWith('.jpg')) {
      perdidas++;
      return;
    }
    cola.push({ nombre, cuerpo, peso });
    enEspera += peso;
    subir();
  }

  async function alComputador(pieza) {
    const r = await fetch(`/mediciones/${sesion}/${pieza.nombre}`, {
      method: 'POST',
      headers: { 'x-codigo': codigo },
      body: pieza.cuerpo,
    });
    if (r.status === 403 || r.status >= 500) throw new Error(String(r.status));
  }

  /** Sin espacio se pierden imágenes de la grabación, nunca las fotos de la lámina, que van por otro camino. */
  async function alTelefono(pieza) {
    try {
      await Opitascopio.grabaciones.guardar(sesion, pieza.nombre, pieza.cuerpo);
    } catch (e) {
      if (!pieza.nombre.endsWith('.jpg')) throw e;
      perdidas++;
    }
  }

  async function subir() {
    if (subiendo >= (fallos ? 1 : 2) || !cola.length || performance.now() < noAntes) return;
    const pieza = cola.shift();
    subiendo++;
    try {
      await (codigo ? alComputador(pieza) : alTelefono(pieza));
      enEspera -= pieza.peso;
      enviados++;
      fallos = 0;
    } catch {
      cola.unshift(pieza); // se reintenta: el computador puede haber quedado sin red un momento
      fallos++;
      noAntes = performance.now() + Math.min(8000, 500 * 2 ** Math.min(fallos, 4));
    }
    subiendo--;
    pintar();
    if (fallos) setTimeout(subir, noAntes - performance.now() + 20);
    else subir();
  }

  function vaciarEventos() {
    if (!eventos.length) return;
    encolar(`e-${String(++parte).padStart(5, '0')}.json`, JSON.stringify(eventos));
    eventos = [];
  }

  /* ---------- qué se graba ---------- */

  function anotar(tipo, datos) {
    if (activa) eventos.push([+ahora().toFixed(3), tipo, datos]);
  }

  function comprimir(canvas, nombre, calidad) {
    if (comprimiendo > 2) return;
    comprimiendo++;
    canvas.toBlob(b => {
      comprimiendo--;
      if (b) encolar(nombre, b);
    }, 'image/jpeg', calidad);
  }

  /** La imagen que recibió el motor («c»), o toda la vista mientras se encuadra («a»).
      Con las primeras se puede repetir la sesión sin el microscopio. */
  function camara(canvas, quieto, tipo = 'c') {
    const t = ahora();
    if (!activa || t - ultima < (quieto ? CADA_QUIETO : CADA)) return;
    ultima = t;
    comprimir(canvas, `${tipo}-${ms(t)}.jpg`, 0.76);
  }

  /** Lo que veía la persona, en pequeño. */
  function pantalla(canvas, ya = false) {
    const t = ahora();
    if (!activa || !canvas?.width || (!ya && t - ultimaPantalla < CADA_PANTALLA)) return;
    ultimaPantalla = t;
    const c = document.createElement('canvas');
    c.width = 360;
    c.height = Math.round((360 * canvas.height) / canvas.width);
    c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height);
    comprimir(c, `p-${ms(t)}.jpg`, 0.6);
  }

  /** La foto tal como quedó guardada: con ellas se puede repetir la unión. */
  function fotoGuardada(lamina, id, blob) {
    if (activa) encolar(`f-${lamina}-${String(id).padStart(4, '0')}.jpg`, blob);
  }

  /** El resultado de unir: qué se corrigió y cómo quedó. */
  async function union(mosaico, duracion) {
    if (!activa) return;
    const { marco: m, ...datos } = mosaico.union;
    anotar('union', { ...datos, marco: m, ms: Math.round(duracion) });
    for (const [nombre, capa] of [['antes', mosaico.vivo], ['unido', mosaico.final]]) {
      const e = Math.min(1, 1800 / Math.max(m[2] - m[0], m[3] - m[1]));
      const c = document.createElement('canvas');
      c.width = (m[2] - m[0]) * e;
      c.height = (m[3] - m[1]) * e;
      const k = c.getContext('2d');
      k.fillStyle = '#fff';
      k.fillRect(0, 0, c.width, c.height);
      await capa.pintar(k, x => (x - m[0]) * e, y => (y - m[1]) * e, e, c.width, c.height);
      c.toBlob(b => b && encolar(`u-${ms(ahora())}-${nombre}.jpg`, b), 'image/jpeg', 0.88);
    }
  }

  /** Las pantallas que no tienen su propio ciclo: revisar, unir, ver y compartir. */
  const LIENZOS = ['#vc', '#rv', '#cb', '#pr'];
  function vigilarPantallas() {
    if (document.hidden) return;
    const c = LIENZOS.map(s => $(s)).find(q => q?.isConnected);
    if (c) pantalla(c);
  }

  function foto(f, motivo) {
    const { g128, gc, blq, tej, mini, ...resto } = f;
    anotar('foto', { ...resto, motivo });
  }

  function mirarTextos() {
    const revisar = () => {
      const t = $('#guia', raiz)?.innerText.replace(/\s+/g, ' ').trim() ?? '';
      if (t === ultimoAviso) return;
      ultimoAviso = t;
      if (t) anotar('aviso', t);
    };
    new MutationObserver(revisar).observe(raiz, { childList: true, subtree: true, characterData: true });
    const breve = $('#aviso');
    new MutationObserver(() => anotar('breve', breve.textContent)).observe(breve, { childList: true });
  }

  function mirarToques() {
    raiz.addEventListener('click', e => {
      const b = e.target.closest('button,select,input,label');
      if (!b) return;
      const nombre = (b.innerText || b.getAttribute('aria-label') || b.id || '').replace(/\s+/g, ' ').slice(0, 60);
      anotar('toque', { accion: b.dataset.a ?? b.id ?? '', nombre });
    }, true);
  }

  function mirarErrores() {
    addEventListener('error', e => anotar('error', `${e.message} ${e.filename?.split('/').pop()}:${e.lineno}`));
    addEventListener('unhandledrejection', e => anotar('error', String(e.reason?.stack ?? e.reason).slice(0, 500)));
    const avisar = console.warn;
    console.warn = (...a) => {
      anotar('error', a.map(String).join(' ').slice(0, 300));
      avisar.apply(console, a);
    };
    document.addEventListener('visibilitychange', () => {
      anotar('visible', !document.hidden);
      vaciarEventos();
    });
  }

  /* ---------- arranque y barra superior ---------- */

  function empezar() {
    if (activa) return;
    const local = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4);
    sesion = `${local.toISOString().slice(0, 19).replace(/[:T]/g, '-')}-sesion-${Math.random().toString(36).slice(2, 5)}`;
    activa = true;
    if (!codigo) Opitascopio.grabaciones.hacerSitio().catch(() => {});
    encolar('sesion.json', JSON.stringify({
      version: Opitascopio.creditos.versionExacta,
      cuando: new Date().toISOString(),
      navegador: navigator.userAgent,
      pantalla: [innerWidth, innerHeight, devicePixelRatio],
      simulada: new URLSearchParams(location.search).has('simulada'),
      ajustes: A.aj,
    }));
    mirarTextos();
    mirarToques();
    mirarErrores();
    setInterval(vaciarEventos, 2000);
    setInterval(vigilarPantallas, 1500);
    pintar();
  }

  function pintar() {
    const b = $('#grabando');
    if (!b) return;
    b.hidden = !activa;
    const mal = codigo ? `Sin conexión con el computador. Guardo ${Math.round(enEspera / 1e6)} MB` : 'No pude guardar la grabación';
    $('#grabandoTexto').textContent = fallos > 2 ? mal : codigo ? 'Grabando la prueba' : 'Grabando en este teléfono';
    b.classList.toggle('mal', fallos > 2);
  }

  /* ---------- «Esto salió mal» ---------- */

  const MOTIVOS = [
    'La imagen unida quedó mal',
    'Tomó fotos sin que yo quisiera',
    'No tomó la foto',
    'Perdió el lugar',
    'La foto quedó mal puesta',
    'Se ve borroso',
    'No entiendo qué hacer',
    'Se trabó',
  ];

  function reportar() {
    pantalla(['#lz', '#pv', ...LIENZOS].map(s => $(s)).find(Boolean), true);
    anotar('problema', { paso: 'abrió el reporte' });
    ocupada = true;
    const opciones = MOTIVOS.map(m => `<button data-a="motivo" aria-pressed="false">${m}</button>`).join('');
    A.hoja('¿Qué salió mal?', `
      <div class="chips motivos">${opciones}</div>
      <label class="dim pq" for="detalle">Qué esperabas que pasara</label>
      <textarea id="detalle" rows="3" maxlength="500"></textarea>
      <button class="b" data-a="mandar" style="width:100%;margin-top:14px">Guardar y seguir</button>`, {
      alCerrar: () => { ocupada = false; },
    });
    A.E.acc.motivo = b => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true');
    A.E.acc.mandar = () => {
      const elegidos = [...raiz.querySelectorAll('.motivos [aria-pressed=true]')].map(b => b.textContent);
      anotar('problema', { motivos: elegidos, texto: $('#detalle').value.trim() });
      vaciarEventos();
      $('.velo', raiz)?.remove();
      ocupada = false;
      A.avisar(codigo ? 'Anotado, gracias' : 'Anotado. Comparte la grabación desde Ajustes');
    };
  }

  /* ---------- pedir permiso ---------- */

  A.P.permiso = {
    n: 'Permiso',
    notas: [['Pide permiso antes de grabar', 'Explica qué se guarda y dónde, y deja usar la app sin grabar.']],
    ver() {
      raiz.innerHTML = `
        <header class="cab"><h1>Vas a probar Opitascopio</h1></header>
        <div class="cu">
          <p style="margin-bottom:14px">Para mejorarla, esta prueba guarda lo que ocurre mientras la usas:</p>
          <ul class="permiso">
            <li>lo que ve la cámara y lo que muestra la pantalla,</li>
            <li>los botones que tocas y los errores.</li>
          </ul>
          <p class="caja bien" style="margin:16px 0">${codigo
    ? 'Se guarda en el computador donde escaneaste el código. <b>No sale a internet</b> y no graba sonido.'
    : 'Se guarda <b>en este teléfono</b> y no graba sonido. Nadie la recibe hasta que la compartas desde Ajustes.'}</p>
          <p class="caja ojo">Revisa que no se vea ninguna etiqueta con datos de pacientes.</p>
          <p class="dim" style="margin-top:16px">Si algo no funciona como esperabas, toca <b>«Esto salió mal»</b>, arriba.</p>
          <p class="dim pq" style="margin-top:16px">Un proyecto abierto de OpenOpitas.</p>
        </div>
        <div class="pie">
          <button class="b" data-a="grabar">Empezar</button>
          <button class="b t" data-a="sinGrabar">Usarla sin grabar</button>
        </div>`;
      const seguir = () => A.ir(A.aj.modo ? 'laminas' : 'bienvenida');
      A.E.acc.grabar = () => { empezar(); seguir(); };
      A.E.acc.sinGrabar = seguir;
    },
  };

  if (codigo) document.body.classList.add('produccion');
  $('#malo').addEventListener('click', reportar);

  return {
    codigo, pidePermiso, empezar, anotar, camara, pantalla, foto, fotoGuardada, union, vaciarEventos,
    get activa() { return activa; },
    get ocupada() { return ocupada; },
    get estado() { return { activa, sesion, enviados, enEspera, enCola: cola.length, fallos, perdidas }; },
  };
})();
