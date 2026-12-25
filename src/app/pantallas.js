/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Pantallas sin cámara: bienvenida, láminas, nuevo escaneo, microscopio, revisar, unir, compartir, organizar fotos, comunidad y ajustes. */
(() => {
  const A = Opitascopio.app, { $, $$, raiz, esc, num, lim, plural, ic, aj, guardarAj, tono, lienzo, animar, avisar, cargando, cab, inter, seg, hoja, P, E, ir, vigente, espera, quieto, lz } = A, Se = Opitascopio.sesion, Al = Opitascopio.almacen, Mu = Opitascopio.muestras, Pl = Opitascopio.plan, Cr = Opitascopio.creditos, F = 640;
  const COL = { 'H&E': '#f6c5d6', PAS: '#e8b9e6', 'Tricrómico': '#bcd6f3', Giemsa: '#cfcdf2', Plata: '#d9d4c8', IHQ: '#ead3b6', 'Sin teñir': '#eeeeea', Otra: '#e6e3da' }, HEX = { rojo: '#e0332c', amarillo: '#f3c515', verde: '#2f9e4f', turquesa: '#23a7a5', celeste: '#69b7e8', azul: '#2456b8', blanco: '#ffffff', gris: '#8a8a8a' };
  const cuando = t => { const d = new Date(t), h = new Date(); return d.toDateString() === h.toDateString() ? 'hoy' : d.toLocaleDateString('es', { day: 'numeric', month: 'short' }); };
  const tarjeta = l => `<div class="porta" style="--c:${COL[l.tin] || COL.Otra}"><div class="etq"><b>${esc(l.nombre)}</b><span>${esc(l.tin)}, ${l.M}×</span><span>${l.demo ? 'Ejemplo' : cuando(l.fecha)}</span></div><div class="vid"><canvas data-mini="${l.id}" aria-hidden="true"></canvas></div></div>`;
  async function minis(lista) { const v = vigente(); for (const cv of $$('canvas[data-mini]', raiz)) { const l = lista.find(q => q.id === cv.dataset.mini), im = l && await Se.miniatura(l).catch(() => null); if (!v()) return; if (!im) continue; const { c, w, h } = lienzo(cv), e = Math.min(w / im.width, h / im.height); c.imageSmoothingQuality = 'high'; c.drawImage(im, (w - im.width * e) / 2, (h - im.height * e) / 2, im.width * e, im.height * e); await espera(0); } }
  const tabs = a => `<nav class="tabs" aria-label="Secciones"><button data-a="ir" data-ir="laminas" ${a === 'b' ? 'aria-current="page"' : ''}>${ic('lam')}Mis láminas</button><button class="mas" data-a="ir" data-ir="nuevo">${ic('cam')}Escanear</button><button data-a="ir" data-ir="comunidad" ${a === 'c' ? 'aria-current="page"' : ''}>${ic('gente')}Comunidad</button></nav>`;
  /** Ajustes con su nombre: un engranaje solo no se entiende. */
  const aAjustes = () => `<button class="aAjustes" data-a="ir" data-ir="ajustes">${ic('eng')}Ajustes</button>`;
  const noGuarda = () => Al.modo === 'memoria' ? '<p class="fijo">Este navegador no deja guardar. Lo que hagas se pierde al cerrar la página.</p>' : '';
  A.tarjeta = tarjeta; A.minis = minis; A.COL = COL;

  /* ---------- bienvenida ---------- */
  const MICRO = `<svg viewBox="0 0 400 440" preserveAspectRatio="xMidYMid meet" aria-label="Teléfono sujeto con un adaptador al ocular de un microscopio" role="img"><ellipse cx="205" cy="412" rx="150" ry="13" fill="#eeb7ca"/><path d="M92 378h226q14 0 14 16v14H78v-14q0-16 14-16z" fill="#2a1c5e"/><path d="M78 400h254v8H78z" fill="#1b1140"/><path d="M262 380V250q0-66-56-92l22-40q86 34 86 134v128z" fill="#40308c"/><path d="M290 380V250q0-78-70-112l8-20q86 34 86 134v128z" fill="#33257a"/><rect x="92" y="298" width="186" height="16" rx="5" fill="#1b1140"/><rect x="104" y="291" width="124" height="7" rx="2" fill="#fff"/><rect x="104" y="291" width="30" height="7" fill="#d92f6c"/><path d="M150 330h52l-8 26h-36z" fill="#5b4aa8"/><circle cx="288" cy="330" r="19" fill="#5b4aa8"/><circle cx="288" cy="330" r="10" fill="#8f82c4"/><path d="M146 210h60l-6 26h-48z" fill="#5b4aa8"/><rect x="160" y="236" width="32" height="42" rx="3" fill="#cfc8e8"/><rect x="160" y="262" width="32" height="6" fill="#f3c515"/><path d="M165 278h22l-4 10h-14z" fill="#a79bd6"/><path d="M150 212l-2-46 58-20 22 40-20 26z" fill="#40308c"/><g transform="rotate(-32 170 130)"><rect x="150" y="98" width="42" height="74" rx="5" fill="#2a1c5e"/><rect x="144" y="86" width="54" height="22" rx="6" fill="#d92f6c"/></g><g transform="rotate(-32 132 78)"><rect x="44" y="4" width="176" height="88" rx="15" fill="#0f0a22"/><rect x="51" y="10" width="162" height="76" rx="9" fill="#2c2b30"/><circle cx="132" cy="48" r="34" fill="#fbeff4"/><path d="M100 40q30-20 64 2v18q-30 18-62-2z" fill="#d98ab0"/><path d="M106 42v16M116 38v24M126 36v28M136 36v29M146 37v27M156 40v20" stroke="#56399a" stroke-width="4" stroke-linecap="round"/></g></svg>`;
  P.bienvenida = {
    n: 'Bienvenida', notas: [['Dos ideas y una pregunta', 'Qué obtienes y qué necesitas. Después pregunta si ya sabes enfocar, y con eso ajusta cuánta ayuda dar.'], ['Sin cuenta ni internet', 'Todo ocurre y se guarda en el teléfono.'], ['Honesta desde el inicio', 'Dice que es para estudiar y enseñar, no para diagnosticar.']],
    ver(i = 0) {
      const T = [['Muchas fotos, una sola lámina', 'Mueve la muestra en tu microscopio. La app toma las fotos y las une en un lienzo que crece hacia donde tú vayas.'], ['Tu teléfono, un adaptador y tu microscopio', 'Sirve casi cualquier microscopio, con perillas o moviendo la lámina con el dedo. Funciona en iPhone y Android. Recomendamos iPhone: es donde más se ha probado.'], ['¿Ya sabes enfocar un microscopio?', 'Así decido cuánto ayudarte. Puedes cambiarlo en Ajustes. Esta app es para estudiar y enseñar, no para diagnosticar.']][i];
      raiz.innerHTML = `<section class="bv"><div class="cuadro">${i ? MICRO : '<canvas id="bvc"></canvas>'}</div><div class="tx"><h1>${T[0]}</h1><p class="dim">${T[1]}</p>${i ? '' : `<p class="dim pq" style="margin-top:10px">${Cr.nombre}, un proyecto de ${Cr.comunidad}</p>`}</div><div class="pts" aria-label="Paso ${i + 1} de 3">${[0, 1, 2].map(k => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div><div class="pie sin">${i < 2 ? '<button class="b" data-a="sig">Continuar</button><button class="b t" data-a="salta">Saltar</button>' : '<button class="b" data-a="modo" data-v="principiante">Todavía no, enséñame</button><button class="b s" data-a="modo" data-v="experto">Sí, ya sé</button>'}</div></section>`;
      E.acc.sig = () => ir('bienvenida', i + 1); E.acc.salta = () => ir('bienvenida', 2); E.acc.modo = b => { aj.modo = b.dataset.v; if (aj.modo === 'principiante') aj.voz = aj.voz || false; guardarAj(); ir('laminas'); }; const cv = $('#bvc'); if (!cv) return;
      let im = null; Se.ejemplo('colon', 20, 1080).then(q => { im = q; }); const r = Tejido.azar(4), q = []; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) q.push({ x: 560 + x * 400, y: 230 + y * 400, dx: (r() - .5) * 2600, dy: (r() - .5) * 2600, g: (r() - .5) * 1.6 }); let t = 0;
      animar(dt => { t += dt; const { c, w, h } = lienzo(cv), e = Math.max(w / 1560, h / 1640); c.fillStyle = '#fde7ef'; c.fillRect(0, 0, w, h); if (!im) return; const u = t % 9; c.translate(w / 2, h / 2); c.scale(e, e); c.translate(-1360, -1030); q.forEach((f, k) => { let a = quieto ? 1 : lim((u - .3 - k * .16) / .9, 0, 1); if (!quieto && u > 8.2) a = lim(1 - (u - 8.2) / .7, 0, 1); a = 1 - (1 - a) ** 3; c.save(); c.translate(f.x + 200 + f.dx * (1 - a), f.y + 200 + f.dy * (1 - a)); c.rotate(f.g * (1 - a)); c.globalAlpha = .25 + .75 * a; c.drawImage(im, f.x * .3, f.y * .3, 120, 120, -200, -200, 401, 401); if (a < 1) { c.strokeStyle = '#fff'; c.lineWidth = 9; c.strokeRect(-200, -200, 400, 400); } c.restore(); }); });
    },
  };

  /* ---------- mis láminas ---------- */
  /** Un detalle se abre desde su lámina. Si ella ya no está, o era un ejemplo, tiene que aparecer en la lista. */
  const tieneMadre = l => Boolean(l.padre) && Se.visibles().some(p => p.id === l.padre);
  const nuevasSinUnir = l => (l.lista && l.conf ? Math.max(0, l.n - l.conf.fotos) : 0);

  function estado(l) {
    const fotos = `<b>${plural(l.n, 'foto', 'fotos')}</b>`;
    if (!l.lista) return `${fotos}${l.padre ? ', detalle a medias' : l.sinFuente ? ', sin unir' : ', lienzo abierto'}`;
    const sueltas = nuevasSinUnir(l), detalles = l.detalles?.length;
    if (sueltas) return `${fotos}, <b>${sueltas} sin unir</b>`;
    return `${fotos} unidas${detalles ? `, ${plural(detalles, 'detalle', 'detalles')}` : ''}`;
  }

  function filaLamina(l) {
    const accion = l.lista ? 'ver' : l.sinFuente ? 'unirla' : 'seguir';
    const pie = l.demo ? '<span>Con etiquetas para estudiar</span><span class="va">Abrir</span>' : `<span>${estado(l)}</span>`;
    const menu = l.demo ? '' : `<button class="ib mb" data-a="menu" data-id="${l.id}"
      aria-label="Opciones de ${esc(l.nombre)}">${ic('puntos')}</button>`;
    return `<div class="lam-f"><button class="lam" data-a="${accion}" data-id="${l.id}">${tarjeta(l)}
      <span class="est">${pie}</span></button>${menu}</div>`;
  }

  /** Lo que coincide con la búsqueda: nombre, tinción, objetivo, apuntes o el nombre de una etiqueta. */
  const sinTildes = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function coincide(l, texto) {
    const donde = [l.nombre, l.tin, `${l.M}x`, l.apuntes, ...(l.notas ?? []).map(n => n.n)].map(sinTildes).join(' ');
    return sinTildes(texto).split(/\s+/).every(p => donde.includes(p));
  }

  P.laminas = {
    n: 'Mis láminas',
    notas: [
      ['Cada tarjeta es un portaobjetos', 'Etiqueta esmerilada y tejido en el vidrio. El color indica la tinción.'],
      ['Se guarda sola', 'Cada foto queda en el teléfono, con su lugar, antes de darse por buena. Si algo se corta, sigues donde ibas.'],
      ['Nada se esconde', 'Todos los lienzos a medias aparecen, también los detalles. Lo que borras espera 30 días en la papelera.']],
    ver(buscado = '') {
      const todas = Se.visibles(), buscar = todas.length > 5 || buscado;
      const L = todas.filter(l => coincide(l, buscado)), cur = L.filter(l => !l.lista), ok = L.filter(l => l.lista && !tieneMadre(l));
      const fav = [...ok.filter(l => l.favorita), ...ok.filter(l => !l.favorita)];
      const vacia = `<div class="caja" style="margin-bottom:22px">${buscado
        ? '<b>Ninguna lámina coincide.</b><br>Busca por nombre, tinción, objetivo o etiqueta.'
        : '<b>Aún no tienes láminas propias.</b><br>Toca «Escanear» para hacer la primera, o abre un ejemplo.'}</div>`;
      const enlace = (a, icono, titulo, nota) => `<button class="enl" ${a}>${ic(icono)}
        <span><b>${titulo}</b><small>${nota}</small></span>${ic('ir')}</button>`;
      const lista = () => `${cur.length ? `<div class="cont"><h2>Sigue donde quedaste</h2>${cur.map(filaLamina)
        .join('<div style="height:16px"></div>')}</div>` : ''}
        ${fav.length ? `<h2 class="t2">Terminadas</h2>${fav.map(filaLamina).join('')}` : ''}
        ${!L.length && !Se.falla ? vacia : ''}`;
      const borradas = Se.papelera().length;
      raiz.innerHTML = `${noGuarda()}<header class="cab"><h1>Mis láminas<small class="version">Versión ${Cr.version}</small></h1>
        ${aAjustes()}</header><div id="novedad"></div><div class="cu">
        ${Se.falla ? `<p class="caja ojo" role="alert" style="margin-bottom:18px"><b>No pude leer tus láminas.</b><br>Siguen en el
          teléfono: es un tropiezo al abrirlas.<br><button class="b s" data-a="relee" style="margin-top:10px">Volver a intentar</button></p>` : ''}
        ${buscar ? `<input type="search" id="busca" value="${esc(buscado)}" placeholder="Buscar por nombre o etiqueta"
          aria-label="Buscar láminas" style="margin-bottom:16px">` : ''}
        <div id="lista">${lista()}</div>
        ${enlace('data-a="ir" data-ir="video" style="border-top:1px solid var(--linea)"', 'cam', 'Escanear desde un video',
    'Grábalo con la cámara normal y arma la lámina después')}
        ${enlace('data-a="ir" data-ir="importar"', 'foto', 'Organizar fotos que ya tengo',
    'En cualquier orden: la app encuentra dónde va cada una')}
        ${borradas ? enlace('data-a="ir" data-ir="papelera"', 'basura', 'Papelera',
    `${plural(borradas, 'lámina', 'láminas')}. Se pueden recuperar`) : ''}
        <h2 class="t2" style="margin-top:26px">Ejemplos</h2>${Se.DEMOS.map(filaLamina).join('')}</div>${tabs('b')}`;
      const de = b => [...Se.L, ...Se.DEMOS].find(l => l.id === b.dataset.id);
      minis([...todas, ...Se.DEMOS]);
      Opitascopio.instalar.pintar();
      Opitascopio.bolsillo.recordar?.();
      const campo = $('#busca');
      if (campo) campo.oninput = () => {
        clearTimeout(this.espera);
        this.espera = setTimeout(() => {
          if (!campo.isConnected) return;
          this.ver(campo.value.trim());
          const otro = $('#busca');
          otro?.focus();
          otro?.setSelectionRange(otro.value.length, otro.value.length);
        }, 250);
      };
      E.acc.relee = async () => { await Se.cargar(); ir('laminas'); };
      E.acc.seguir = b => { const l = de(b); ir(l.real && Se.S?.l !== l ? 'preparar' : 'escanear', l); };
      E.acc.ver = b => ir('visor', de(b));
      E.acc.unirla = b => unirSinMicroscopio(de(b));
      E.acc.menu = b => menuLamina(de(b), b);
    },
  };

  /** Une sin cámara ni microscopio: basta con las fotos guardadas. */
  async function unirSinMicroscopio(l) {
    cargando('Abriendo las fotos');
    await Se.abrir(l, Se.fuenteQuieta(l));
    ir('revisar');
  }

  function menuLamina(l, b) {
    const antes = $('.men', raiz);
    antes?.remove();
    if (antes?.dataset.id === l.id) return;
    const m = document.createElement('div'), boton = (a, icono, t) => `<button data-a="${a}">${ic(icono)}${t}</button>`;
    m.className = 'men';
    m.dataset.id = l.id;
    m.innerHTML = [
      l.n > 0 && (!l.lista || nuevasSinUnir(l)) ? boton('unirla2', 'capas', 'Unir ahora, sin microscopio') : '',
      l.lista && !l.sinFuente ? boton('mas', 'cam', 'Seguir escaneando') : '',
      boton('datos', 'lapiz', 'Nombre y apuntes'),
      l.lista ? boton('favorita', 'si', l.favorita ? 'Quitar de favoritas' : 'Poner de primera') : '',
      l.n > 0 && !l.padre ? boton('copiaUna', 'comp', 'Copia de esta lámina') : '',
      boton('borra', 'basura', 'Borrar'),
    ].join('');
    b.parentElement.append(m);
    $('button', m).focus();
    const mal = e => avisar(`No se pudo guardar: ${e.message}`), cerrar = () => $('.velo', raiz)?.remove();
    Object.assign(E.acc, {
      unirla2: () => unirSinMicroscopio(l),
      mas: () => ir(l.real ? 'preparar' : 'escanear', l),
      favorita: () => Al.cambiar(l, { favorita: !l.favorita }).then(() => ir('laminas'), mal),
      copiaUna: () => { m.remove(); Opitascopio.bolsillo.copiarUna(l); },
      datos: () => {
        m.remove();
        hoja('Nombre y apuntes', `<input type="text" id="nn" value="${esc(l.nombre)}" maxlength="60" aria-label="Nombre">
          <textarea id="na" rows="4" maxlength="2000" style="margin-top:10px" aria-label="Apuntes"
            placeholder="Qué mirar, de dónde viene, quién la preparó…">${esc(l.apuntes ?? '')}</textarea>
          <p class="dim pq">No escribas nombres ni códigos de pacientes.</p>
          <button class="b" data-a="datosOk" style="width:100%;margin-top:14px">Guardar</button>`, { donde: raiz });
        $('#nn').focus();
        E.acc.datosOk = () => {
          const campos = { nombre: $('#nn').value.trim() || l.nombre, apuntes: $('#na').value.trim() };
          Al.cambiar(l, campos).then(() => ir('laminas'), mal);
        };
      },
      borra: () => {
        m.remove();
        const detalles = Se.L.filter(q => q.padre === l.id).length;
        hoja('¿Borrar esta lámina?', `<p style="margin-bottom:14px"><b>${esc(l.nombre)}</b>, con sus
          ${plural(l.n, 'foto', 'fotos')}${detalles ? ` y ${plural(detalles, 'detalle', 'detalles')}` : ''}, pasa a la papelera.
          Allí se queda 30 días por si cambias de opinión.</p><div style="display:grid;gap:8px">
          <button class="b" data-a="cierraH">Conservar</button><button class="b s" data-a="borraOk">Borrar</button></div>`,
        { donde: raiz });
        E.acc.cierraH = cerrar;
        E.acc.borraOk = () => Se.borrar(l).then(() => { ir('laminas'); avisar('Está en la papelera'); }, mal);
      },
    });
  }

  /* ---------- papelera ---------- */
  P.papelera = {
    n: 'Papelera',
    notas: [['Un borrado se puede arreglar', 'Lo que borras espera 30 días aquí. Ocupa el mismo espacio hasta que se va del todo.']],
    ver() {
      const L = Se.papelera(), dias = l => Math.max(1, 30 - Math.floor((Date.now() - l.borrada) / 864e5));
      const fila = l => `<div class="lam-f"><div class="lam">${tarjeta(l)}<span class="est">
        <span>${plural(l.n, 'foto', 'fotos')}. Se va en ${plural(dias(l), 'día', 'días')}</span></span></div>
        <div class="fila" style="margin:8px 0 20px"><button class="b s" data-a="vuelve" data-id="${l.id}">Recuperar</button>
        <button class="b t" data-a="fuera" data-id="${l.id}">Borrar del todo</button></div></div>`;
      raiz.innerHTML = `${cab('Papelera', 'laminas')}<div class="cu">${L.map(fila).join('')
        || '<div class="caja"><b>La papelera está vacía.</b></div>'}</div>`;
      minis(L);
      const de = b => Se.L.find(l => l.id === b.dataset.id), mal = e => avisar(`No se pudo: ${e.message}`);
      E.acc.vuelve = b => Se.recuperar(de(b)).then(() => { ir('laminas'); avisar('Recuperada'); }, mal);
      E.acc.fuera = b => {
        const l = de(b);
        hoja('¿Borrarla del todo?', `<p style="margin-bottom:14px"><b>${esc(l.nombre)}</b> y sus
          ${plural(l.n, 'foto', 'fotos')} se van de este teléfono. Esto no se puede deshacer.</p>
          <div style="display:grid;gap:8px"><button class="b" data-a="cierraH">Conservar</button>
          <button class="b s" data-a="fueraOk">Borrar del todo</button></div>`, { donde: raiz });
        E.acc.cierraH = () => $('.velo', raiz)?.remove();
        E.acc.fueraOk = () => Se.quitarDelTodo(l).then(() => ir('papelera'), mal);
      };
    },
  };

  /* ---------- nuevo escaneo ---------- */
  const cuandoCorto = () => new Date().toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const TAM = { 5: ['Pequeña', 5, 5], 15: ['Mediana', 15, 15], 40: ['Grande', 25, 40] }, tiempo = s => s < 90 ? 'alrededor de 1 minuto' : s < 5400 ? `unos ${num(s < 1200 ? Math.round(s / 60) : Math.round(s / 300) * 5)} minutos` : s < 86400 ? `unas ${num(Math.round(s / 3600))} horas` : 'más de un día seguido', red = n => n < 30 ? n : n < 300 ? Math.round(n / 10) * 10 : Math.round(n / 100) * 100;
  let serie = null;
  P.nuevo = {
    n: 'Nuevo escaneo', notas: [['No supone tu laboratorio', 'Los objetivos salen de tu microscopio, y el tiempo del tamaño real de tu tejido.'], ['Dice cuánto cuesta', 'Si algo tomaría horas, lo avisa y propone algo que sí se puede hacer.'], ['Pregunta lo que no puede ver', 'Si hay varios cortes iguales, si tiene cubreobjetos: eso cambia cómo ayuda.'], ['Modo serie', 'Para digitalizar una caja entera: la siguiente lámina hereda todo.']],
    ver(h = serie) {
      const cam = Se.conCamara(), no = Opitascopio.microscopioReal.impedimento(), sm = aj.sim, pf = () => Se.perfil(), objs = () => pf().objetivos, base = () => objs().includes(10) ? 10 : objs().filter(o => o >= 10)[0] || objs()[0], f = { nombre: h ? h.base + ' ' + (h.n + 1) : cam ? 'Lámina ' + cuandoCorto() : Mu.MUESTRAS[sm.muestra].n, guiado: true, M: base(), tam: 5, tin: cam ? 'H&E' : Mu.MUESTRAS[sm.muestra].tin, seriados: null, sinCubre: !cam && Mu.MUESTRAS[sm.muestra].cubre === 'sin', serie: !!h, ...(h?.f || {}) };
      const pinta = () => {
        if (!objs().includes(f.M)) f.M = base(); const [, a, b] = TAM[f.tam], q = f.guiado ? Pl.estimar(f.M, a * 1000, b * 1000) : Pl.estimar(f.M, 500, 500), caro = f.guiado && q.seg > 3000 && f.M > 10, y = $('.cu', raiz)?.scrollTop || 0, sel = (id, o, v, t) => `<label>${t}<select class="sel" id="${id}">${Object.entries(o).map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${n.n}</option>`).join('')}</select></label>`, foc = document.activeElement?.dataset?.foc;
        raiz.innerHTML = `${cab('Nuevo escaneo', 'laminas')}<div class="cu"><div class="campo solo-taller"><h3>De dónde viene la imagen</h3>${seg('fuente', [['camara', 'Cámara'], ['simulador', 'Simulador']], cam ? 'camara' : 'simulador')}${no ? `<p class="dim pq" style="margin-top:8px">La cámara no está disponible aquí. ${no}</p>` : ''}</div><div class="simin claro2" ${cam ? 'hidden' : ''}><p><b>Simulador.</b> Qué hay en tu mesa. La app no lo sabe: tiene que descubrirlo.</p>${sel('sMu', Mu.MUESTRAS, sm.muestra, 'Muestra')}${sel('sEq', Mu.EQUIPOS, sm.equipo, 'Microscopio')}${sel('sTe', Mu.TELEFONOS, sm.telefono, 'Teléfono')}</div>
          <div class="campo"><label for="nom">Nombre</label><input type="text" id="nom" value="${esc(f.nombre)}" autocomplete="off" maxlength="60"><p class="dim pq" style="margin-top:6px">Describe el tejido. No escribas nombres ni códigos de pacientes.</p></div>
          <div class="campo"><h3>Qué quieres capturar</h3><div class="fila"><button class="op ch" data-foc="g1" data-a="g" data-v="1" aria-pressed="${f.guiado}"><span><b>Toda la muestra</b><small>Te llevo hueco por hueco</small></span></button><button class="op ch" data-foc="g0" data-a="g" data-v="" aria-pressed="${!f.guiado}"><span><b>Una zona</b><small>Te mueves a tu gusto</small></span></button></div></div>
          ${f.guiado ? `<div class="campo"><h3>¿Cuánto mide el tejido?</h3><div class="fila">${Object.entries(TAM).map(([k, t]) => `<button class="op ch" data-foc="t${k}" data-a="t" data-v="${k}" aria-pressed="${f.tam == k}"><span><b>${t[0]}</b><small>${t[1]} × ${t[2]} mm</small></span></button>`).join('')}</div></div>` : ''}
          <div class="campo"><h3>Objetivo que vas a usar</h3><div class="chips" role="group">${objs().map(o => `<button data-foc="o${o}" data-a="o" data-v="${o}" aria-pressed="${o === f.M}"><i class="anillo" style="background:${HEX[Opitascopio.optica.objetivo(o).anillo]}"></i>${o}×</button>`).join('')}</div><p class="dim pq" style="margin-top:8px">El número y el anillo de color están grabados en el objetivo. <button data-a="ir" data-ir="equipo" style="color:var(--hema2);font-weight:650;min-height:32px">Mi microscopio: ${esc(pf().n)}</button></p>
            <div class="caja ${caro ? 'ojo' : ''}" style="margin-top:8px" role="status">${q.fotos === 1 ? '<b>1 foto</b>' : `Unas <b>${num(red(q.fotos))} fotos</b>`}, <b>${tiempo(q.seg)}</b>${f.guiado ? '' : ' para una zona de medio milímetro'}.${caro ? ` Mejor toda la muestra a 10× y después detalles a ${f.M}× donde importe.${objs().includes(10) ? '<button class="b s" data-a="mejor" style="width:100%;margin-top:10px">Hacerlo así</button>' : ''}` : f.M >= 40 ? ' A este aumento casi cada foto necesita enfoque: lo intento yo primero y te aviso si hace falta.' : ''}${f.M >= 100 && !A.experto() ? ' El 100× lleva aceite y es delicado: hazlo con alguien que ya sepa.' : ''}</div></div>
          ${cam ? `<div class="campo"><h3>¿Cómo sujetas el teléfono?</h3>${seg('agarre', [['adaptador', 'Con adaptador'], ['mano', 'Con la mano']], f.aMano ? 'mano' : 'adaptador')}${f.aMano ? '<p class="dim pq" style="margin-top:8px">Apoya el teléfono en el ocular y no lo gires. Compenso el pulso, pero con adaptador sale mejor.</p>' : ''}</div>` : ''}
          <div class="campo"><h3>Tinción</h3><div class="chips" role="group">${Object.keys(COL).map(k => `<button data-foc="c${k}" data-a="c" data-v="${esc(k)}" aria-pressed="${k === f.tin}">${esc(k)}</button>`).join('')}</div></div>
          <div class="campo"><h3>¿Cuántos cortes hay en la lámina?</h3><div class="chips" role="group" style="margin-bottom:8px">${[['uno', 'Uno', false], ['varios', 'Varios', true], ['nose', 'No sé', null]].map(q => `<button data-foc="s${q[0]}" data-a="cor" data-v="${q[0]}" aria-pressed="${f.seriados === q[2]}">${q[1]}</button>`).join('')}</div><p class="dim pq" style="margin-bottom:10px">Dos cortes seguidos son casi idénticos. Si puede haber más de uno, te pregunto antes de mezclarlos.</p>${inter('sinCubre', 'No tiene cubreobjetos', 'Como un frotis: con el 40× seco se verá menos nítido', f.sinCubre, 'x')}${inter('serie', 'Voy a digitalizar varias', 'La siguiente lámina hereda estos datos', f.serie, 'x')}</div></div><div class="pie"><button class="b" data-a="prep">Preparar el microscopio</button></div>`;
        $('.cu', raiz).scrollTop = y; if (foc) $(`[data-foc="${CSS.escape(foc)}"]`, raiz)?.focus(); $('#nom').oninput = e => f.nombre = e.target.value;
        $('#sMu').onchange = e => { sm.muestra = e.target.value; const m = Mu.MUESTRAS[sm.muestra]; f.nombre = m.n; f.tin = m.tin; f.seriados = null; f.sinCubre = m.cubre === 'sin'; guardarAj(); pinta(); $('#sMu').focus(); }; $('#sEq').onchange = e => { sm.equipo = aj.perfil = e.target.value; guardarAj(); f.M = base(); pinta(); $('#sEq').focus(); }; $('#sTe').onchange = e => { sm.telefono = e.target.value; guardarAj(); };
      };
      pinta(); if (no) $('[data-g=fuente][data-v=camara]', raiz).disabled = true; Object.assign(E.acc, { seg: b => { if (b.dataset.g === 'agarre') { f.aMano = b.dataset.v === 'mano'; return pinta(); } aj.fuente = b.dataset.v; guardarAj(); this.ver(h); }, g: b => { f.guiado = !!b.dataset.v; pinta(); }, t: b => { f.tam = +b.dataset.v; pinta(); }, o: b => { f.M = +b.dataset.v; pinta(); }, c: b => { f.tin = b.dataset.v; pinta(); }, cor: b => { f.seriados = { uno: false, varios: true, nose: null }[b.dataset.v]; pinta(); }, x: b => { f[b.dataset.k] = !f[b.dataset.k]; b.setAttribute('aria-checked', f[b.dataset.k]); }, mejor: () => { f.M = 10; pinta(); avisar('Al terminar, en el visor usa «Detalle» para el aumento mayor'); },
        prep: () => { const nombre = f.nombre.trim() || 'Lámina sin nombre'; serie = f.serie ? { base: h?.base || nombre.replace(/\s*\d+$/, ''), n: (h?.n || 0) + 1, f: { M: f.M, tam: f.tam, tin: f.tin, guiado: f.guiado, seriados: f.seriados, sinCubre: f.sinCubre, serie: true } } : null; const l = Se.nueva({ nombre, tin: f.tin, M: f.M, guiado: f.guiado, seriados: f.seriados, sinCubre: f.sinCubre, dedo: pf().platina === 'dedo', medida: f.guiado ? TAM[f.tam].slice(1) : null, real: cam, aMano: cam && !!f.aMano, sim: { ...sm }, serie: !!serie }); ir('preparar', l); } });
    },
  };

  /* ---------- mi microscopio ---------- */
  P.equipo = {
    n: 'Mi microscopio', notas: [['Varios perfiles', 'En un teléfono compartido, cada microscopio guarda sus objetivos, su platina y su escala.'], ['Escala por objetivo', 'Con el número FN grabado en el ocular sale una escala aproximada. Medirla con una regla de microscopio está pendiente.']],
    ver() {
      const T = Se.PERFILES(), k = aj.perfil, p = T[k], propio = !!aj.perfiles?.[k], edita = fn => { const q = structuredClone(p); fn(q); (aj.perfiles ||= {})[k] = q; guardarAj(); this.ver(); };
      raiz.innerHTML = `${cab('Mi microscopio', 'nuevo')}<div class="cu"><div class="campo"><h3>Perfil</h3><div class="chips" role="group">${Object.entries(T).map(([i, q]) => `<button data-a="per" data-v="${i}" aria-pressed="${i === k}">${esc(q.n)}</button>`).join('')}</div></div>
        <div class="campo"><h3>Objetivos que tiene</h3><div class="chips" role="group">${[2, 4, 5, 10, 20, 25, 40, 50, 60, 63, 100].map(o => `<button data-a="ob" data-v="${o}" aria-pressed="${p.objetivos.includes(o)}"><i class="anillo" style="background:${HEX[Opitascopio.optica.objetivo(o).anillo]}"></i>${o}×</button>`).join('')}</div></div>
        <div class="campo"><h3>¿Cómo se mueve la lámina?</h3>${seg('platina', [['carro', 'Con dos perillas'], ['dedo', 'Con el dedo']], p.platina)}</div><div class="campo"><h3>Luz</h3>${seg('luz', [['led', 'LED'], ['halogena', 'Amarilla'], ['espejo', 'Espejo']], p.luz)}</div><div class="campo"><h3>Número de campo del ocular</h3>${seg('fn', [16, 18, 20, 22].map(n => [n, 'FN ' + n]), p.fn)}<p class="dim pq" style="margin-top:8px">Está grabado en el ocular, por ejemplo «10×/18».</p></div>
        <h2 class="t2">Escala</h2><p class="dim pq" style="margin-bottom:6px">Es aproximada: sale del número de campo. Todavía no se puede calibrar con una regla de microscopio.</p>${p.objetivos.map(o => `<div class="enl">${ic('regla')}<span><b>Objetivo ${o}×</b><small>Campo de unos ${num(p.fn / o, 2)} mm</small></span></div>`).join('')}${propio ? '<button class="b t" data-a="orig" style="margin-top:12px">Volver a los datos originales</button>' : ''}</div>`;
      Object.assign(E.acc, { per: b => { aj.perfil = b.dataset.v; guardarAj(); this.ver(); }, ob: b => { const o = +b.dataset.v; if (p.objetivos.length === 1 && p.objetivos[0] === o) return avisar('Necesitas al menos un objetivo'); edita(q => { q.objetivos = q.objetivos.includes(o) ? q.objetivos.filter(x => x !== o) : [...q.objetivos, o].sort((a, c) => a - c); }); }, seg: b => edita(q => { q[b.dataset.g] = b.dataset.g === 'fn' ? +b.dataset.v : b.dataset.v; }), orig: () => { delete aj.perfiles[k]; guardarAj(); this.ver(); } });
    },
  };

  /* ---------- revisar ---------- */
  const lazos = m => { const n = new Map(m.fotos.map(f => [f.id, 0])); m.fotos.forEach(f => f.uniones.forEach(u => { if (n.has(u.con)) { n.set(f.id, n.get(f.id) + 1); n.set(u.con, n.get(u.con) + 1); } })); return n; };
  P.revisar = {
    n: 'Revisar', notas: [['Tres miradas', 'El lienzo, qué tan nítido quedó y qué tan segura es la posición de cada foto.'], ['No dice «todo en orden» si no lo está', 'Los huecos que dejaste siguen en la lista y se pueden recuperar.'], ['Sin depender del color', 'Lo borroso lleva trama y cruz; lo nítido queda limpio.'], ['La muestra sigue puesta', 'Por eso se revisa aquí: volver a montarla cuesta mucho más.']],
    ver(modo = 'lienzo') {
      const S = Se.S; if (!S || !S.motor.fotos.length) { raiz.innerHTML = `${cab('Revisar', 'laminas')}<div class="cu"><div class="caja"><b>No hay un escaneo abierto.</b><br>Empieza uno o continúa el que tengas a medias.</div></div><div class="pie"><button class="b" data-a="ir" data-ir="laminas">Ir a mis láminas</button></div>`; return; }
      Opitascopio.obreros.preparar(); const sigue = S.sim.quieta && S.l.real ? 'preparar' : 'escanear'; const m = S.motor, suelta = S.l.sinFuente, L = m.fotos, z = lazos(m), malas = L.filter(f => f.mala), ab = suelta ? [] : m.plan.abiertos, om = m.omitidos, dud = L.filter(f => !f.mala && f.nd?.length), flojas = L.filter(f => L.length > 1 && (z.get(f.id) || 0) < 2), nIs = Object.keys(m.islas).filter(i => L.some(f => f.isla == i)).length, limpio = !malas.length && !dud.length && !ab.length && !om.length && !m.plan.dejados;
      raiz.innerHTML = `${cab('Revisar el lienzo', suelta ? 'laminas' : 'escanear')}<div class="cu"><div class="seg" style="margin-bottom:12px">${[['lienzo', 'Lienzo'], ['nitidez', 'Nitidez'], ['seguridad', 'Posición']].map(q => `<button data-a="vm" data-v="${q[0]}" aria-pressed="${q[0] === modo}">${q[1]}</button>`).join('')}</div><div class="liz"><canvas id="rv"></canvas>${malas.map((f, i) => `<button class="pin" data-a="rep" data-i="${i}" aria-label="Foto borrosa ${i + 1}, repetir"></button>`).join('')}</div>
        ${modo === 'nitidez' ? '<div class="ley"><span><i class="va"></i>Nítido</span><span><i class="ra"></i>Regular</span><span><i class="tr"></i>Borroso ×</span><span><i class="nd">?</i>Sin medir</span></div>' : modo === 'seguridad' ? '<div class="ley"><span><i class="va"></i>Confirmada por 2 o más vecinas</span><span><i class="ra"></i>Solo una</span></div>' : ''}
        ${limpio ? `<p class="caja bien" style="margin-bottom:14px"><b>${plural(L.length, 'foto nítida', 'fotos nítidas')}, sin huecos en lo que recorriste.</b> Solo tú sabes si queda más tejido en la lámina.</p>` : ''}
        ${malas.slice(0, 40).map((f, i) => `<button class="enl" data-a="rep" data-i="${i}">${ic('foco')}<span><b>Foto ${f.id} con zonas borrosas</b><small>${suelta ? 'Si tienes otra de este lugar, vuelve a organizar con ella' : f.aceptada ? 'La aceptaste así' : 'Repetirla toma unos segundos'}</small></span>${suelta ? '' : ic('ir')}</button>`).join('')}${malas.length > 40 ? `<p class="dim pq">Y ${malas.length - 40} más, marcadas en el lienzo.</p>` : ''}
        ${dud.length ? `<button class="enl" data-a="vm" data-v="nitidez">${ic('ayuda')}<span><b>${plural(dud.reduce((a, f) => a + f.nd.length, 0), 'zona que no pude medir', 'zonas que no pude medir')}</b><small>Tejido muy liso, o un pliegue fuera de foco. Míralas tú: llevan un «?»</small></span>${ic('ir')}</button>` : ''}
        ${ab.length ? `<button class="enl" data-a="llena">${ic('mano')}<span><b>${plural(ab.length, 'hueco por llenar', 'huecos por llenar')}</b><small>El tejido sigue más allá de lo capturado</small></span>${ic('ir')}</button>` : ''}
        ${om.length ? `<button class="enl" data-a="recu">${ic('rep')}<span><b>${plural(om.length, 'hueco que dejaste', 'huecos que dejaste')}</b><small>Volver a incluirlos para intentarlo otra vez</small></span>${ic('ir')}</button>` : ''}
        ${flojas.length ? `<div class="enl">${ic('capas')}<span><b>${plural(flojas.length, 'foto con posición por confirmar', 'fotos con posición por confirmar')}</b><small>Encajan con una sola vecina. Una foto más entre ellas lo asegura</small></span></div>` : ''}
        ${nIs > 1 ? `<div class="enl">${ic('cambio')}<span><b>${nIs} fragmentos separados</b><small>Su posición entre sí es aproximada</small></span></div>` : ''}</div>
        <div class="pie"><button class="b" data-a="ir" data-ir="unir">${limpio ? 'Unir el lienzo' : 'Unir así como está'}</button>${suelta ? '' : '<button class="b t" data-a="llena">Buscar más tejido</button>'}</div>`;
      const b = Pl.marco(L), mw = b[2] - b[0] + 120, mh = b[3] - b[1] + 120, cv = $('#rv'); cv.style.aspectRatio = `${mw}/${Math.max(mh, mw * .45)}`; const { c, w, h } = lienzo(cv), e = Math.min(w / mw, h / mh), X = x => (x - b[0] + 60) * e + (w - mw * e) / 2, Y = y => (y - b[1] + 60) * e + (h - mh * e) / 2; c.imageSmoothingQuality = 'high';
      const trama = (x, y, q, t) => { c.save(); c.beginPath(); c.rect(x, y, q, q); c.clip(); c.lineWidth = t === 'x' ? 2.4 : 2; c.strokeStyle = t === 'x' ? '#d92f6c' : '#e79a1c'; c.beginPath(); if (t === 'x') { c.fillStyle = 'rgba(217,47,108,.28)'; c.fillRect(x, y, q, q); c.moveTo(x, y); c.lineTo(x + q, y + q); c.moveTo(x + q, y); c.lineTo(x, y + q); } else for (let i = 3; i < q; i += 6) { c.moveTo(x + i, y); c.lineTo(x + i, y + q); } c.stroke(); c.restore(); };
      const pinta = () => { if (!cv.isConnected) return; c.clearRect(0, 0, w, h); S.mos.vivo.dibujar(c, X, Y, e, w, h); encima(); }, encima = () => {
      if (modo === 'nitidez') L.forEach(f => f.nz.forEach((n, i) => { if (n == null || n >= .5) return; const t = F / 3 * e; trama(X(f.gx - F / 2 + (i % 3) * F / 3), Y(f.gy - F / 2 + (i / 3 | 0) * F / 3), t, n < .36 ? 'x' : 'r'); }));
      if (modo === 'nitidez') { c.textAlign = 'center'; c.textBaseline = 'middle'; L.forEach(f => f.nd?.forEach(i => { const t = F / 3 * e, x = X(f.gx - F / 2 + (i % 3 + .5) * F / 3), y = Y(f.gy - F / 2 + ((i / 3 | 0) + .5) * F / 3), r = Math.max(9, t * .3); c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#1b1433'; c.stroke(); c.fillStyle = '#1b1433'; c.font = `700 ${r * 1.3}px system-ui,sans-serif`; c.fillText('?', x, y + 1); })); }
      if (modo !== 'lienzo') L.forEach(f => { const s = modo === 'seguridad' && (z.get(f.id) || 0) < 2 && L.length > 1; if (s) trama(X(f.gx - F / 2), Y(f.gy - F / 2), F * e, 'r'); c.strokeStyle = s ? '#b46a00' : '#0b7350'; c.lineWidth = 1.6; c.strokeRect(X(f.gx - F / 2), Y(f.gy - F / 2), F * e, F * e); });
      malas.forEach(f => { c.strokeStyle = '#3d1f00'; c.lineWidth = 5; c.strokeRect(X(f.gx - F / 2), Y(f.gy - F / 2), F * e, F * e); c.strokeStyle = '#ffb545'; c.lineWidth = 3; c.strokeRect(X(f.gx - F / 2), Y(f.gy - F / 2), F * e, F * e); }); }; S.mos.vivo.alCambiar = pinta; pinta(); $$('.pin', raiz).forEach((n, i) => { n.style.left = X(malas[i].gx) / w * 100 + '%'; n.style.top = Y(malas[i].gy) / h * 100 + '%'; });
      Object.assign(E.acc, { vm: n => this.ver(n.dataset.v), rep: n => { const f = malas[+n.dataset.i]; ir(sigue, S.l, { repetir: { x: f.gx, y: f.gy, isla: f.isla } }); }, llena: () => ir(sigue, S.l), recu: () => { m.incluirTodos(); m.fallidas = []; Se.guardar().catch(() => { }); ir(sigue, S.l); avisar('Los huecos vuelven a la lista'); } }); if (S.l.sinFuente) $$('.enl[data-a],.pin', raiz).forEach(q => q.disabled = true);
    },
  };

  /* ---------- unir ---------- */
  P.unir = {
    n: 'Unir', notas: [['Mide antes de unir', 'Compara cientos de puntos entre fotos vecinas y corrige posición, giro y la deformación del lente. Después iguala la luz y el color.'], ['Sin subir nada', 'Todo ocurre en el teléfono, sin internet.'], ['Conserva los originales', 'Las fotos no se tocan: el lienzo unido siempre se puede rehacer.']],
    async ver() {
      const S = Se.S, viva = vigente(); if (!S || !S.motor.fotos.length) return ir('revisar'); const { l, motor, mos } = S, L = motor.fotos, T = ['Encajar las fotos con precisión', 'Igualar la luz y el color', 'Armar y guardar el lienzo'];
      raiz.innerHTML = `${cab('Unir el lienzo', 'revisar')}<div class="cu"><div class="comp"><canvas id="ca"></canvas><canvas id="cb"></canvas><span style="left:10px">Unido</span><span style="right:10px">Sin unir</span><i class="raya" id="ry"></i></div><input type="range" id="cr" min="0" max="100" value="0" aria-label="Comparar antes y después">${l.M >= 100 ? `<p class="caja ojo" style="margin-bottom:8px"><b>Limpia el objetivo 100× ahora</b>, con papel para lentes. ${l.sinCubre ? 'La lámina no tiene cubreobjetos: apoya el papel sin frotar, o arrancarás las células.' : 'Después quita el aceite de la lámina con suavidad.'}</p>` : ''}<div class="barrap"><i id="pb" style="width:0"></i></div><div id="ts">${T.map(t => `<div class="tarea"><i></i>${t}</div>`).join('')}</div></div><div class="pie"><button class="b" id="ab" data-a="abre" disabled>Uniendo ${plural(L.length, 'foto', 'fotos')}…</button></div>`;
      const cr = $('#cr'), pon = v => { cr.value = v; $('#cb').style.clipPath = `inset(0 ${100 - v}% 0 0)`; $('#ry').style.left = v + '%'; }; cr.oninput = () => pon(+cr.value); pon(0);
      const cen = L.reduce((a, f) => (f.uniones.length > a.uniones.length ? f : a), L[0]);
      const vista = (q, te) => { // con te == null solo limpia
        const { c, w, h } = lienzo($(q)), z = w / 1150;
        c.fillStyle = '#d9d8dc';
        c.fillRect(0, 0, w, h);
        c.imageSmoothingQuality = 'high';
        return te.pintar(c, x => (x - cen.gx) * z + w / 2, y => (y - cen.gy) * z + h / 2, z, w, h);
      };
      vista('#ca', mos.vivo).catch(() => {});
      await espera(60);
      const tk = $$('.tarea', raiz);
      const pasa = n => tk.forEach((t, k) => {
        if (k < n && !t.classList.contains('ya')) {
          t.className = 'tarea ya';
          $('i', t).innerHTML = ic('si');
        } else if (k === n) t.classList.add('va');
      });
      pasa(0);
      let encendida = null; // que la pantalla no se apague a la mitad
      navigator.wakeLock?.request('screen').then(q => { encendida = q; }, () => {});
      anotarUnion(l, L);
      const t0 = performance.now();
      const avance = (parte, p) => {
        if (!viva()) return;
        $('#pb').style.width = `${[0, 45, 50][parte] + p * [45, 5, 48][parte]}%`;
        pasa(parte);
      };
      const r = await unirYGuardar(S, { sigue: viva, avance }).catch(e => ({ mal: e }));
      encendida?.release().catch(() => {});
      if (r?.mal && viva()) return noSeUnio(S, r.mal);
      if (!r || !viva()) return undefined;
      const { fin, guardado } = r;
      Opitascopio.grabadora.union(mos, performance.now() - t0);
      await vista('#cb', fin);
      if (!viva()) return undefined;
      if (l.padre) await incrustar(l, fin);
      if (!viva()) return undefined;
      pasa(4);
      $('#pb').style.width = '100%';
      pon(50);
      const ab = $('#ab');
      ab.disabled = false;
      ab.textContent = l.padre ? 'Ver en su lugar' : 'Abrir la lámina';
      tono(784, 1046);
      if (!guardado) avisar('No hubo espacio para guardar el lienzo unido. Las fotos sí están');
      else if (mos.union.faltan) avisar(`${plural(mos.union.faltan, 'foto no se pudo leer', 'fotos no se pudieron leer')}`);
      if (l.serie) { const n = document.createElement('button'); n.className = 'b s'; n.dataset.a = 'otraS'; n.textContent = 'Siguiente lámina de la serie'; $('.pie', raiz).append(n); } E.acc.otraS = () => ir('nuevo'); E.acc.abre = () => { const p = Se.L.find(q => q.id === l.padre) || Se.DEMOS.find(q => q.id === l.padre); ir('visor', p || l, p ? l.id : null); };
    },
  };
  /** Con qué se unió, para poder repetirlo si alguien manda la grabación. */
  function anotarUnion(l, L) {
    if (!Opitascopio.grabadora.activa) return;
    const fotos = L.map(({ id, forma, isla, gx, gy, ang, esc: e, nz, fija, tej }) => (
      { id, forma, isla, gx, gy, ang, esc: e, nz, fija, tej: Array.from(tej || []).join('') }
    ));
    Opitascopio.grabadora.anotar('por unir', { lamina: l.id, fotos });
  }

  /** Une y va guardando cada cuadro. El lienzo anterior no se toca hasta que el nuevo está completo: si algo falla
      a la mitad, la lámina sigue como estaba. */
  async function unirYGuardar(S, { sigue, avance }) {
    const { l, motor, mos } = S, L = motor.fotos, gen = (l.gen ?? 0) + 1;
    const nombre = (nivel, k) => Se.claveCuadro(gen, nivel, k), mia = k => k.startsWith(`${gen}/`);
    const hay = await Al.fotosGuardadas(l.id).catch(() => null), op = { sigue, avance, hay };
    const guardar = (nivel, k, b) => Al.guardarTesela(l.id, nombre(nivel, k), b);
    const leerCuadro = (nivel, k) => Al.leerTesela(l.id, nombre(nivel, k));
    const limpiar = () => Al.borrarTeselas(l.id, mia).catch(() => {});
    let fin = null, guardado = true;
    try {
      fin = await mos.unir(L, { ...op, guardar, leerCuadro });
    } catch (e) {
      await limpiar();
      if (e?.name !== 'QuotaExceededError') throw e;
      if (l.teselas?.length) throw Object.assign(new Error('No hay espacio'), { sinEspacio: true });
      guardado = false; // no cabe: al menos se puede ver ahora
      fin = await mos.unir(L, op);
    }
    if (!fin) {
      await limpiar();
      return null;
    }
    const u = mos.union, fragmentos = new Set(L.map(f => f.isla)).size;
    const conf = {
      fotos: L.length, malas: L.filter(f => f.mala).length, fragmentos,
      dejados: motor.plan.dejados + motor.omitidos.length,
    };
    const campos = { marco: u.marco, lente: u.forma, lista: true, upp: motor.upp, conf };
    if (guardado) Object.assign(campos, { teselas: fin.claves, niveles: fin.hay.length, gen });
    Se.resumir(S);
    try {
      await Al.cambiarLienzo(l, campos);
    } catch (e) {
      if (e instanceof Al.OtraVentana) throw e;
      Object.assign(l, campos);
      return { fin, guardado: false };
    }
    if (guardado) await Al.borrarTeselas(l.id, k => !mia(k)).catch(() => {});
    Se.guardarMini(S).catch(() => {});
    return { fin, guardado };
  }

  function noSeUnio(S, e) {
    const { l } = S;
    console.warn('Unir', e?.message);
    if (!e.sinEspacio) {
      raiz.innerHTML = `${cab('Unir el lienzo', 'revisar')}<div class="cu"><p class="caja ojo" role="alert">
        <b>No pude unir el lienzo.</b><br>${esc(e.message)}. Tus fotos siguen guardadas.</p></div>
        <div class="pie"><button class="b" data-a="ir" data-ir="unir">Volver a intentar</button></div>`;
      return;
    }
    raiz.innerHTML = `${cab('Unir el lienzo', 'revisar')}<div class="cu"><p class="caja ojo" role="alert">
      <b>No cabe un segundo lienzo en el teléfono.</b><br>El que ya tenías sigue ahí. Puedes liberar espacio, o quitar
      primero el anterior. Las fotos no se tocan.</p></div><div class="pie">
      <button class="b" data-a="ir" data-ir="unir">Ya liberé espacio</button>
      <button class="b s" data-a="reemplaza">Quitar el anterior y unir</button></div>`;
    E.acc.reemplaza = async () => {
      await Al.cambiarLienzo(l, { teselas: null, lista: false });
      await Al.borrarTeselas(l.id);
      ir('unir');
    };
  }

  /** Iguala el color del detalle al del lienzo que lo rodea: se ven juntos y cada objetivo deja pasar distinta luz. */
  async function igualar(l, fin, G) {
    if (G.every(q => Math.abs(q - 1) < .02)) return;
    const cv = lz(512), c = cv.getContext('2d', { willReadFrequently: true });
    for (let nivel = 0; nivel < fin.hay.length; nivel++) {
      for (const k of fin.hay[nivel]) {
        const im = await fin.abrir(nivel, k);
        if (!im) continue;
        c.globalCompositeOperation = 'copy';
        c.drawImage(im, 0, 0);
        im.close();
        const d = c.getImageData(0, 0, 512, 512), p = d.data;
        for (let i = 0; i < p.length; i += 4) for (let q = 0; q < 3; q++) p[i + q] = Math.min(255, p[i + q] * G[q]);
        c.putImageData(d, 0, 0);
        const b = await new Promise(ok => cv.toBlob(ok, 'image/png'));
        if (l.teselas) await Al.guardarTesela(l.id, Se.claveCuadro(l.gen, nivel, k), b).catch(() => {});
      }
    }
    cv.width = 0;
    fin.olvidar();
    await fin.preparar();
  }
  /** Coloca el detalle dentro de su lámina comparando imágenes. Si no hay parecido suficiente, queda como aproximado. */
  async function incrustar(l, fin) {
    const p = Se.L.find(q => q.id === l.padre) || Se.DEMOS.find(q => q.id === l.padre); if (!p) return; const r = p.M / l.M, b = l.marco, an = (b[2] - b[0]) * r, al = (b[3] - b[1]) * r, o = l.punto; let x = o.x + (b[0] + b[2]) / 2 * r, y = o.y + (b[1] + b[3]) / 2 * r, conf = 0;
    try {
      const f = await Opitascopio.visor.fuente(p), lado = Math.max(an, al) * 1.7, k = 128 / lado, z = 256 / lado, zd = z * r, N = 128;
      // gris reducido a 128 x 128 y dónde hay imagen de verdad
      const g = async (fn, vacio) => { const c = lz(256), q = c.getContext('2d'); if (!vacio) { q.fillStyle = '#f6f6f6'; q.fillRect(0, 0, 256, 256); } q.imageSmoothingQuality = 'high'; await fn(q); const e = lz(N), s = e.getContext('2d', { willReadFrequently: true }); s.imageSmoothingQuality = 'high'; s.drawImage(c, 0, 0, N, N); const d = s.getImageData(0, 0, N, N).data, o = new Float32Array(N * N), sin = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) { o[i] = .3 * d[i * 4] + .59 * d[i * 4 + 1] + .11 * d[i * 4 + 2]; sin[i] = d[i * 4 + 3] < 250 ? 1 : 0; } return { o, sin, d }; };
      const base = await g(c => f.pintar(c, q => (q - x) * z + 128, q => (q - y) * z + 128, z, 256, 256)), det = await g(c => fin.pintar(c, q => (q - (b[0] + b[2]) / 2) * zd + 128, q => (q - (b[1] + b[3]) / 2) * zd + 128, zd, 256, 256), true), tapa = new Uint8Array(N * N);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) if (det.sin[lim(j + v, 0, N - 1) * N + lim(i + u, 0, N - 1)]) tapa[j * N + i] = 1;
      const C = Opitascopio.registro.c128, q = C.comparar(C.preparar(base.o), C.preparar(det.o, tapa), { radio: 26, min: .3 }), dx = Math.round(q.dx), dy = Math.round(q.dy);
      // parecido solo donde el detalle tiene imagen
      let n = 0, sa = 0, sb = 0, aa = 0, bb = 0, ab = 0; const ca = [0, 0, 0], cb = [0, 0, 0]; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const u = i + dx, v = j + dy; if (tapa[j * N + i] || u < 0 || v < 0 || u >= N || v >= N) continue; const m = det.o[j * N + i], h = base.o[v * N + u]; for (let q = 0; q < 3; q++) { ca[q] += det.d[(j * N + i) * 4 + q]; cb[q] += base.d[(v * N + u) * 4 + q]; } n++; sa += m; sb += h; aa += m * m; bb += h * h; ab += m * h; }
      const pr = n > 60 ? (ab - sa * sb / n) / Math.sqrt((aa - sa * sa / n) * (bb - sb * sb / n) + 1e-6) : 0; if (pr > .5 && q.unico > .15) { x += q.dx / k; y += q.dy / k; conf = +pr.toFixed(2); await igualar(l, fin, ca.map((q, i) => lim(cb[i] / Math.max(1, q), .7, 1.5))); } f.soltar?.(); } catch (e) { console.warn('Detalle sin afinar', e?.message); }
    const detalles = [...(p.detalles || []).filter(d => d.lam !== l.id), { lam: l.id, M: l.M, x: x - an / 2, y: y - al / 2, w: an, h: al, conf }]; if (p.demo) p.detalles = detalles; else await Al.cambiar(p, { detalles }).catch(() => avisar('No pude guardar el lugar del detalle'));
  }

  /* ---------- compartir ---------- */
  const { entregar: entrega, escala } = Opitascopio.entregar;
  /** TIFF sin comprimir con la resolución en píxeles por centímetro, para que los programas de imagen lean la escala. */
  function tiff(cv, upp) { const w = cv.width, h = cv.height, n = w * h * 3, B = new ArrayBuffer(260 + n), v = new DataView(B), u = new Uint8Array(B), c = cv.getContext('2d', { willReadFrequently: true }); v.setUint16(0, 0x4949, false); v.setUint16(2, 42, true); v.setUint32(4, 8, true); const firma = new TextEncoder().encode(Cr.firma.replace('Hecho con ', '') + '\0'), T = [[256, 4, 1, w], [257, 4, 1, h], [258, 3, 3, 200], [259, 3, 1, 1], [262, 3, 1, 2], [273, 4, 1, 260], [277, 3, 1, 3], [278, 4, 1, h], [279, 4, 1, n], [282, 5, 1, 208], [283, 5, 1, 216], [296, 3, 1, 3], [305, 2, firma.length, 224]]; u.set(firma, 224); v.setUint16(8, T.length, true); T.forEach(([t, ty, q, x], i) => { const o = 10 + i * 12; v.setUint16(o, t, true); v.setUint16(o + 2, ty, true); v.setUint32(o + 4, q, true); if (ty === 3 && q === 1) v.setUint16(o + 8, x, true); else v.setUint32(o + 8, x, true); }); v.setUint32(10 + T.length * 12, 0, true); [200, 202, 204].forEach(o => v.setUint16(o, 8, true)); const ppc = Math.round(1e4 / upp * 100); for (const o of [208, 216]) { v.setUint32(o, ppc, true); v.setUint32(o + 4, 100, true); } let o = 260; for (let y = 0; y < h; y += 256) { const d = c.getImageData(0, y, w, Math.min(256, h - y)).data; for (let i = 0; i < d.length; i += 4) { u[o++] = d[i]; u[o++] = d[i + 1]; u[o++] = d[i + 2]; } } return new Blob([B], { type: 'image/tiff' }); }
  /** La lámina entera a tamaño real. Con cientos de fotos toma su tiempo: se ve cuánto falta y se puede cancelar. */
  async function exportarEntera(l, f, tipo, nombre, viva) {
    let sigue = true;
    const parar = () => { sigue = false; };
    hoja('Preparando la lámina completa', `<div class="barrap"><i id="pe" style="width:0"></i></div>
      <p class="dim pq" style="margin:10px 0 14px">Deja la app abierta hasta que termine.</p>
      <button class="b t" data-a="pararE" style="width:100%">Cancelar</button>`, { donde: raiz, alCerrar: parar });
    E.acc.pararE = () => {
      parar();
      $('.velo', raiz)?.remove();
    };
    const op = {
      marco: f.marco, upp: f.upp, sigue: () => sigue && viva(),
      firma: `${l.nombre}. ${l.tin}, ${l.M}x. Uso docente. ${Cr.firma}`.normalize('NFD').replace(/[^\x20-\x7e]/g, ''),
      avance: p => { if ($('#pe')) $('#pe').style.width = `${Math.round(p * 100)}%`; },
    };
    try {
      const b = await Opitascopio.exportar[tipo](f.lienzo, op);
      if (sigue && viva()) entrega(b, `${nombre}-completa.${tipo === 'png' ? 'png' : 'tif'}`, 'Lámina completa creada');
    } catch (e) {
      if (e.cancelada) return;
      $('.velo', raiz)?.remove();
      avisar(`No se pudo crear: ${e.message}`);
    }
  }

  P.compartir = {
    n: 'Compartir', notas: [['Nada sale sin que lo mires', 'Antes de exportar muestra la imagen y pregunta si se ve una etiqueta o un nombre.'], ['Archivos de verdad', 'PNG con franja de uso docente, TIFF con la escala incluida y un archivo de datos con el origen de cada foto.'], ['Sin enlaces todavía', 'Un enlace para la clase exige un servidor. Prefiero no simularlo.']],
    async ver(l) {
      const viva = vigente(); l = l || Se.L.find(q => q.lista) || Se.DEMOS[0]; cargando('Preparando la imagen'); await espera(30); const f = await Opitascopio.visor.fuente(l); if (!viva()) return f.soltar?.(); const b = f.marco, W = b[2] - b[0], H = b[3] - b[1], med = !l.demo && Se.escalaMedida(l); const saca = async (mx, franja) => { const e = escala(W, H, mx), w = Math.round(W * e), h = Math.round(H * e), fr = franja ? Math.max(26, Math.round(w * .022)) : 0, cv = lz(w, h + fr), c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, w, h + fr); c.imageSmoothingQuality = 'high'; await f.pintar(c, x => (x - b[0]) * e, y => (y - b[1]) * e, e, w, h); if (fr) { c.fillStyle = '#fff'; c.fillRect(0, h, w, fr); const u = f.upp / e, p = [10, 20, 50, 100, 200, 500, 1000, 2000].filter(q => q / u < w * .25).pop() || 10; c.fillStyle = '#1b1433'; c.font = `600 ${fr * .52}px system-ui,sans-serif`; c.textBaseline = 'middle'; c.fillText(`${l.nombre}. ${l.tin}, ${l.M}×. Uso docente, no diagnóstico. ${Cr.firma}`, fr * .4, h + fr / 2, w * .68); c.textAlign = 'right'; c.fillText(`${med ? '' : '≈ '}${p >= 1000 ? p / 1000 + ' mm' : p + ' µm'}`, w - p / u - fr * .8, h + fr / 2); c.fillRect(w - p / u - fr * .4, h + fr * .42, p / u, fr * .16); } cv.upp = f.upp / e; return cv; };
      E.salir = () => f.soltar?.(); let visto = false; const limpioN = l.nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '-').toLowerCase().slice(0, 40) || 'lamina';
      raiz.innerHTML = `${cab('Compartir', 'laminas')}<div class="cu"><div class="prev"><canvas id="pr"></canvas></div><p style="margin-bottom:6px"><b>Mira bien la imagen.</b></p>${inter('visto', 'No se ve ninguna etiqueta, nombre ni código', 'Si se ve algo, vuelve y repite esa foto', false, 'v')}<h2 class="t2" style="margin-top:24px">Guardar un archivo</h2><button class="enl" data-a="png" disabled>${ic('foto')}<span><b>Imagen PNG</b><small>Para una clase o un documento</small></span>${ic('ir')}</button><button class="enl" data-a="unHtml" disabled>${ic('lam')}<span><b>Lámina en un solo HTML</b><small>Se abre sin internet, con zoom y etiquetas</small></span>${ic('ir')}</button><button class="enl" data-a="tif" disabled>${ic('capas')}<span><b>TIFF con escala</b><small>Para programas de análisis de imagen</small></span>${ic('ir')}</button>${f.lienzo && Opitascopio.exportar.sePuede() ? `<button class="enl" data-a="entera" data-t="tiff" disabled>${ic('micro')}<span><b>Lámina completa, a tamaño real</b><small>${num(Math.ceil(W))} × ${num(Math.ceil(H))} píxeles, sin perder nada. Para QuPath o ImageJ</small></span>${ic('ir')}</button><button class="enl" data-a="entera" data-t="png" disabled>${ic('todo')}<span><b>PNG a tamaño real</b><small>La misma, en una sola imagen. Puede ser muy grande</small></span>${ic('ir')}</button>` : ''}<button class="enl" data-a="dat" disabled>${ic('cod')}<span><b>Datos del lienzo</b><small>De dónde salió cada foto y qué tan segura es</small></span>${ic('ir')}</button><p class="dim pq" style="margin-top:16px">Los archivos no incluyen ubicación ni datos del teléfono. ${med ? '' : 'La escala es aproximada.'}</p></div>`;
      const p = await saca(900); if (!viva()) return; $('#pr').width = p.width; $('#pr').height = p.height; $('#pr').getContext('2d').drawImage(p, 0, 0);
      Object.assign(E.acc, { ir: () => ir('visor', l), v: q => { visto = !visto; q.setAttribute('aria-checked', visto); $$('.enl', raiz).forEach(n => n.disabled = !visto); }, png: async () => { avisar('Preparando la imagen'); const c = await saca(4096, true); c.toBlob(q => { c.width = 0; if (!q) return avisar('No hubo memoria para esta imagen'); entrega(q, limpioN + '.png', 'Imagen creada'); }); }, unHtml: async () => { avisar('Preparando la lámina'); await espera(30); try { const q = await Opitascopio.laminaHtml.crear(l, f, [...f.marcas, ...(l.notas || [])]); await entrega(q, limpioN + '.html', 'Lámina creada'); } catch (e) { console.warn('HTML', e?.message); avisar('No hubo memoria para esta lámina'); } }, entera: q => exportarEntera(l, f, q.dataset.t, limpioN, viva), tif: async () => { avisar('Preparando el TIFF'); const c = await saca(4096), q = tiff(c, c.upp); c.width = 0; entrega(q, limpioN + '.tif', 'TIFF creado, con escala aproximada'); }, dat: async () => { const m = l.demo ? null : { fotos: await f.detalles(), omitidos: l.motorD?.omitidos }, d = { programa: l.real ? Cr.nombre : Cr.nombre + ', simulación', version: Cr.version, autor: Cr.comunidad, enlace: Cr.enlace, lente: l.lente ?? null, uso: 'docencia, no diagnóstico', lamina: l.nombre, tincion: l.tin, objetivo: l.M, um_por_pixel: f.upp, escala: med ? 'medida' : 'aproximada', fotos: (m?.fotos || []).map(q => ({ id: q.id, fragmento: q.isla, x: +q.gx.toFixed(1), y: +q.gy.toFixed(1), giro: +(q.ang || 0).toFixed(4), nitidez_por_zona: q.nz.map(v => v == null ? null : +v.toFixed(2)), zonas_sin_medir: q.nd || [], planos_fusionados: !!q.planos, aceptada_a_mano: !!q.aceptada, uniones: q.uniones.map(u => ({ con: u.con, parecido: +u.v.toFixed(3) })) })), huecos_dejados: m?.omitidos?.length || 0, etiquetas: l.notas }; entrega(new Blob([JSON.stringify(d, null, 1)], { type: 'application/json' }), limpioN + '.json', 'Datos creados'); } });
    },
  };

  /* ---------- organizar fotos ---------- */
  P.importar = {
    n: 'Organizar fotos', notas: [['Prueba con tus propias fotos', 'Elige varias tomadas por el ocular, encimadas entre sí. Todo se calcula aquí, nada se sube.'], ['Con trampas a propósito', 'El ejemplo trae una foto de otro tejido y otra borrosa.'], ['Prefiere dejar fuera a adivinar', 'Si una foto no tiene detalle suficiente o encaja en dos sitios, no la coloca.'], ['Límite conocido', 'No corrige todavía la deformación del lente: con muchas fotos reales el lienzo puede curvarse.']],
    ver() {
      const viva = vigente(); let fotos = [], fin = null; raiz.innerHTML = `${cab('Organizar fotos', 'laminas')}<div class="cu"><div class="monton" id="mo"></div><div id="tx" role="status"><p class="dim">Elige fotos tomadas por el ocular, que se encimen un poco entre sí.</p></div><div class="fila" style="margin-top:14px"><label class="b s" for="fi" style="cursor:pointer">Usar mis fotos</label><input type="file" id="fi" accept="image/*" multiple><button class="b s" data-a="ej">Fotos de ejemplo</button></div></div><div class="pie"><button class="b" id="org" data-a="org" disabled>Organizar</button></div>`;
      const mo = $('#mo'), tx = $('#tx'), bt = $('#org'), N = 128, r = Tejido.azar(Date.now() % 1e6 | 0);
      const muestra = () => { mo.textContent = ''; const lado = mo.clientWidth, cols = Math.max(4, Math.ceil(Math.sqrt(fotos.length))), paso = lado / cols; fotos.forEach((f, i) => { f.el = lz(160); f.el.getContext('2d').drawImage(f.cv, 0, 0, 160, 160); f.el.style.transform = `translate(${(i % cols + .5) * paso - paso * .46}px,${(Math.floor(i / cols) + .5) * paso * .86 - paso * .42}px) scale(${paso * .84 / 160}) rotate(${(r() - .5) * 5}deg)`; mo.append(f.el); const l = Opitascopio.lector.leer(f.cv); f.g = l.g128; f.lec = l; }); tx.innerHTML = `<b>${plural(fotos.length, 'foto', 'fotos')}, en cualquier orden</b><p class="dim pq">Toca «Organizar» y mira cómo encuentra el lugar de cada una.</p>`; bt.disabled = fotos.length < 2; bt.textContent = 'Organizar'; fin = null; };
      $('#fi').onchange = async e => { const L = [...e.target.files].slice(0, 60); fotos = []; tx.innerHTML = '<b>Leyendo fotos…</b>'; for (const q of L) { try { const im = await createImageBitmap(q), s = Math.min(im.width, im.height), c = lz(F); c.getContext('2d').drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, F, F); im.close(); fotos.push({ cv: c, propia: true }); } catch { /* no es una imagen */ } if (!viva()) return; } if (!fotos.length) { tx.innerHTML = '<b>No pude leer esas fotos</b><p class="dim pq">Prueba con JPG o PNG.</p>'; return; } muestra(); };
      E.acc.ej = async () => { tx.innerHTML = '<b>Tomando fotos de ejemplo…</b>'; await espera(40); const s = new Opitascopio.microscopio.Microscopio({ muestra: 'colon', objetivo: 20, telefono: 'fijo', semilla: Date.now() % 900 + 2 }), o = new Opitascopio.microscopio.Microscopio({ muestra: 'rinon', objetivo: 20, telefono: 'fijo' }), toma = (m, x, y, dz) => { m.ir(x, y); m.z = m.plano(x, y) + dz; m.vib = 0; for (let i = 0; i < 2; i++) { m.paso(.03); m.cuadro(); } const c = lz(F); c.getContext('2d').drawImage(m.cuadro(), 0, 0); return c; }; fotos = []; for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) { const x = 860 + i * 440 + (r() - .5) * 80, y = 480 + j * 430 + (r() - .5) * 80; fotos.push({ cv: toma(s, x, y, j * 5 + i === 7 ? 16 : 0), x, y }); if (!viva()) return; } fotos.push({ cv: toma(o, 1500, 1200, 0), ajena: true }); s.liberar(); o.liberar(); for (let i = fotos.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0;[fotos[i], fotos[j]] = [fotos[j], fotos[i]]; } muestra(); };
      E.acc.org = async () => {
        if (fin) return fin(); bt.disabled = true; bt.textContent = 'Organizando…'; tx.innerHTML = '<b id="pt"></b><div class="barrap"><i id="pb" style="width:0"></i></div><p class="dim pq" id="pu"></p>'; const t0 = performance.now(), res = await Opitascopio.registro.organizar(fotos.map(f => f.g), (k, n, u) => { if (!viva()) return; $('#pt').textContent = `Comparando ${num(k)} de ${num(n)} pares`; $('#pb').style.width = k / n * 100 + '%'; $('#pu').textContent = plural(u, 'posible unión', 'posibles uniones'); }, () => !viva()); if (!res || !viva()) return;
        const cu = {}; res.grupo.forEach(g => cu[g] = (cu[g] || 0) + 1); const may = +Object.keys(cu).sort((a, b) => cu[b] - cu[a])[0], ok = fotos.map((f, i) => ({ f, i, x: res.pos[i][0] * 5, y: res.pos[i][1] * 5 })).filter(q => res.grupo[q.i] === may && cu[may] > 1), fuera = fotos.filter((f, i) => res.grupo[i] !== may || cu[may] < 2), seg = (performance.now() - t0) / 1000;
        if (!ok.length) { tx.innerHTML = '<p class="caja ojo"><b>No encontré cómo unirlas.</b> Pueden tener poco solape, estar giradas entre sí o ser de tejidos muy lisos. Deja que cada foto repita una cuarta parte de la anterior.</p>'; bt.textContent = 'Organizar'; return; }
        const lado = mo.clientWidth, bx = [Math.min(...ok.map(q => q.x)) - 320, Math.min(...ok.map(q => q.y)) - 320, Math.max(...ok.map(q => q.x)) + 320, Math.max(...ok.map(q => q.y)) + 320], z = Math.min(lado * .94 / (bx[2] - bx[0]), lado * .84 / (bx[3] - bx[1])); ok.forEach((q, i) => { const s = q.f.el.style; s.transitionDelay = quieto ? '0s' : i * .05 + 's'; s.boxShadow = 'none'; s.transform = `translate(${(q.x - 320 - bx[0]) * z + (lado - (bx[2] - bx[0]) * z) / 2}px,${(q.y - 320 - bx[1]) * z + lado * .03}px) scale(${640 * z / 160})`; }); fuera.forEach((f, i) => { const s = f.el.style; s.zIndex = 2; s.boxShadow = '0 0 0 6px #ffb545'; s.transform = `translate(${lado - 62 - i % 5 * 60}px,${lado * 1.06 - 62}px) scale(.34)`; }); tono(784, 988, 1318);
        const co = ok.filter(q => q.f.x != null), mx = co.reduce((a, q) => a + q.f.x - q.x, 0) / co.length, my = co.reduce((a, q) => a + q.f.y - q.y, 0) / co.length, er = co.map(q => Math.hypot(q.x + mx - q.f.x, q.y + my - q.f.y)), du = res.dudas.filter(i => res.grupo[i] === may).length;
        tx.innerHTML = `<div class="res"><span><b>${ok.length}</b>en su lugar</span><span><b>${fuera.length}</b>sin ubicar</span><span><b>${num(seg, 1)} s</b>en este equipo</span></div>${fuera.length ? `<p class="caja ojo">No encontré con seguridad dónde ${fuera.length === 1 ? 'va la foto marcada' : 'van las fotos marcadas'}. ${fuera.length === 1 ? 'Puede' : 'Pueden'} ser de otra muestra o tener poco solape.</p>` : ''}${du ? `<p class="dim pq" style="margin-top:8px">${plural(du, 'foto encaja', 'fotos encajan')} con una sola vecina: míralas en Revisar.</p>` : ''}${er.length ? `<p class="dim pq" style="margin-top:8px">Ejemplo simulado: diferencia mayor con la posición real, ${num(Math.max(...er), 1)} de 640 píxeles.</p>` : ''}`; bt.disabled = false; bt.textContent = 'Abrir este lienzo'; $('.cu', raiz).scrollTop = 1e4;
        fin = async () => { let fallas = 0; cargando('Armando el lienzo'); await Se.cerrar(); const l = Se.nueva({ nombre: 'Fotos organizadas', tin: 'Otra', M: 20, guiado: true, sinFuente: true, sim: { muestra: 'colon', equipo: 'investigacion', telefono: 'fijo' } }), S = await Se.abrir(l), m = S.motor, md = new Opitascopio.nitidez.Medidor(), id = new Map(ok.map((q, i) => [q.i, i + 1])); for (const [n, q] of ok.entries()) { const nz = md.medir(q.f.lec.parches, {}).zonas.map(v => v.v), tej = m.det.tejido(q.f.lec.rgb, 2), f = { id: n + 1, isla: 1, gx: q.x, gy: q.y, ang: 0, esc: 0, nz, mala: nz.filter(v => v != null && v < .3).length >= 3, tej: Uint8Array.from(tej), gan: 1, g128: Uint8Array.from(q.f.g), forma: [0, 0, 0], uniones: res.uniones.filter(u => u.j === q.i && id.has(u.i)).map(u => ({ con: id.get(u.i), dx: u.dx * 5, dy: u.dy * 5, w: u.w, v: u.v })), t: Date.now() }; m.fotos.push(f); m.sig = n + 2; const g = await Se.guardarFoto(f, q.f.cv, S); q.f.cv.width = 0; if (!g.ok) fallas++; } m.replan(); await Se.guardar().catch(() => { fallas++; }); if (!viva()) return; ir('revisar'); if (fallas) avisar(`No se pudieron guardar ${plural(fallas, 'foto', 'fotos')}. No cierres la app: libera espacio y toca «Unir»`); };
      };
    },
  };

  /* ---------- comunidad ---------- */
  P.comunidad = {
    n: 'Comunidad', notas: [['Solo lo que ya puede existir', 'Láminas de ejemplo y formas de colaborar. Publicar láminas necesita servidor, moderación y reglas para menores: va después.'], ['Adaptadores imprimibles', 'Cada microscopio necesita el suyo. Es donde una comunidad más ayuda.']],
    ver() {
      raiz.innerHTML = `<header class="cab"><h1>Comunidad</h1>${aAjustes()}</header><div id="novedad"></div><div class="cu"><p style="margin-bottom:8px"><b>${Cr.nombre} es un proyecto de ${Cr.comunidad}</b>, una comunidad abierta de investigación y desarrollo de código abierto. Gratis, sin anuncios y hecho entre todos.</p><p style="margin-bottom:16px"><a href="${Cr.enlace}" target="_blank" rel="noopener" style="color:var(--hema2);font-weight:650">Ver el proyecto y participar</a></p>${[['tel', 'Adaptadores para imprimir', 'Diseños 3D por modelo de microscopio'], ['pin', 'Etiquetar láminas', 'Nombra estructuras o corrige las de otros'], ['voz', 'Traducir la app', 'Empezando por español e inglés'], ['micro', 'Contar cómo te fue', 'Tu microscopio, tu teléfono y qué falló'], ['cod', 'Programar', 'Código, errores y propuestas']].map(o => `<div class="enl">${ic(o[0])}<span><b>${o[1]}</b><small>${o[2]}</small></span></div>`).join('')}<h2 class="t2" style="margin-top:28px">Para estudiar</h2>${Se.DEMOS.map(l => `<button class="lam" data-a="ver" data-id="${l.id}">${tarjeta(l)}<span class="est">Con etiquetas para estudiar<span class="va">Abrir</span></span></button>`).join('')}</div>${tabs('c')}`; minis(Se.DEMOS); E.acc.ver = b => ir('visor', Se.DEMOS.find(l => l.id === b.dataset.id));
      Opitascopio.instalar.pintar();
    },
  };

  /* ---------- ajustes ---------- */
  /* ---------- acerca de ---------- */
  P.acerca = {
    n: 'Acerca de',
    notas: [['Los nombres se agregan en un solo lugar', 'Están en app/creditos.js: una línea por persona.']],
    ver() {
      const enlace = (a, t) => `<a href="${esc(a)}" target="_blank" rel="noopener" style="color:var(--hema2);font-weight:650">${esc(t)}</a>`;
      const redes = q => Object.entries(q.enlaces ?? {}).map(([nombre, url]) => enlace(url, nombre)).join(' · ');
      const persona = q => `<div class="enl"><span><b>${esc(q.nombre)}</b><small>${esc(q.aporte || '')}</small>
        ${q.enlaces ? `<span style="display:block;padding-top:8px">${redes(q)}</span>` : ''}</span></div>`;
      const nadie = '<p class="dim">Aquí van los nombres de quienes lo hacen posible. El tuyo puede ser el siguiente.</p>';
      raiz.innerHTML = `${cab('Acerca de', 'ajustes')}<div class="cu">
        <h2 class="t2">${Cr.nombre} ${Cr.versionExacta}</h2>
        <p style="margin-bottom:10px">Escáner histológico de código abierto: une las fotos de tu microscopio en una sola lámina.</p>
        <div class="caja"><b>Un proyecto de ${Cr.comunidad}</b><br>${Cr.lema}.<br>${enlace(Cr.enlace, 'Código, errores y propuestas')}</div>
        <h2 class="t2" style="margin-top:28px">Quiénes lo hacen</h2>
        ${Cr.personas.length ? Cr.personas.map(persona).join('') : nadie}
        <h2 class="t2" style="margin-top:28px">Licencia</h2>
        <p>${Cr.licencia}. Puedes usarlo, estudiarlo, cambiarlo y compartirlo, conservando los créditos de ${Cr.comunidad}.</p>
        <p class="caja ojo" style="margin-top:20px">Es para estudiar y enseñar. No está validado para diagnóstico.</p>
        <p class="dim pq" style="margin-top:16px">iPhone y Safari son marcas de Apple Inc. Android y Chrome son marcas de Google LLC. Este proyecto no tiene relación con ellas.</p></div>`;
    },
  };

  P.ajustes = {
    n: 'Ajustes', notas: [['Pensado para manos ocupadas', 'Voz, sonidos, letras grandes y controles para zurdos: mientras escaneas, una mano está en el microscopio.'], ['Cuánta ayuda quieres', 'Principiante o experto, cambiable cuando quieras.']],
    async ver() {
      const v = vigente(); raiz.innerHTML = `${cab('Ajustes', 'laminas')}<div class="cu"><h2 class="t2">Cuánta ayuda</h2>${seg('modo', [['principiante', 'Principiante'], ['experto', 'Experto']], aj.modo || 'principiante')}<h2 class="t2" style="margin-top:28px">Al escanear</h2>${inter('auto', 'Tomar fotos automáticamente', 'Apágalo para usar solo el botón')}${inter('planos', 'Foco por planos', 'Junta lo nítido de varios planos. Hace falta a 40× y 100×')}${inter('voz', 'Voz guía', 'Dice en voz alta qué hacer')}${inter('sonido', 'Sonidos', 'Un tono por foto y otro que sube al enfocar. Apágalo para un laboratorio en silencio')}${inter('grande', 'Letras grandes al escanear', 'Para ver el teléfono de lejos')}${inter('zurdo', 'Controles para zurdos', 'Cambia de lado los botones')}
        <h2 class="t2" style="margin-top:28px">Equipo</h2><button class="enl" data-a="ir" data-ir="equipo">${ic('micro')}<span><b>Mi microscopio: ${esc(Se.perfil().n)}</b><small>Objetivos, platina, luz y escala</small></span>${ic('ir')}</button><h2 class="t2" style="margin-top:28px">Este teléfono</h2><div class="caja" id="esp">${Al.modo === 'disco' ? 'Calculando el espacio…' : '<b>Este navegador no deja guardar.</b> Prueba fuera del modo privado.'}</div><div class="caja" id="instalacion" style="margin-top:12px"></div><div id="bolsillo"></div><button class="enl" data-a="ir" data-ir="bienvenida">${ic('ayuda')}<span><b>Ver la bienvenida otra vez</b></span>${ic('ir')}</button><button class="enl" data-a="ir" data-ir="acerca">${ic('cod')}<span><b>Acerca de ${Cr.nombre}</b><small>Un proyecto de ${Cr.comunidad}. Versión ${Cr.version}</small></span>${ic('ir')}</button><p class="caja ojo" style="margin-top:20px">Hecha para estudiar y enseñar. No está validada para diagnosticar pacientes.</p></div>`;
      Opitascopio.instalar.pintar(); Opitascopio.bolsillo.pintar(); E.acc.seg = b => { aj.modo = b.dataset.v; guardarAj(); $$('[data-g=modo]', raiz).forEach(q => q.setAttribute('aria-pressed', q === b)); }; if (Al.modo === 'disco') Opitascopio.espacio.pintar($('#esp'), v);
    },
  };
})();
