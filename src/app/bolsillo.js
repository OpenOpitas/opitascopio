/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* La parte de Ajustes que solo existe cuando la app vive en el teléfono, sin computador. */
Opitascopio.bolsillo = (() => {
  const A = Opitascopio.app, { $, esc, num, ic, avisar, inter } = A;
  const Gb = Opitascopio.grabaciones, Co = Opitascopio.copias, { plural } = A;

  const mb = bytes => `${num(bytes / 1e6, bytes < 1e7 ? 1 : 0)} MB`;
  const FECHA = { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' };
  const cuando = t => new Date(t).toLocaleString('es', FECHA);

  /* ---------- grabaciones ---------- */

  function fila(g) {
    const boton = (accion, nombre, icono) => `<button class="ib" data-a="${accion}" data-id="${esc(g.id)}"
      aria-label="${nombre} esta grabación">${ic(icono)}</button>`;
    return `<div class="enl"><span><b>${esc(cuando(g.cuando))}</b><small>${mb(g.bytes)}</small></span>
      ${boton('mandarG', 'Compartir', 'comp')}${boton('borrarG', 'Borrar', 'basura')}</div>`;
  }

  async function pintarGrabaciones() {
    const lista = await Gb.lista();
    const caja = $('#grabaciones');
    if (caja) caja.innerHTML = lista.map(fila).join('');
  }

  async function mandar(id) {
    avisar('Preparando la grabación');
    const zip = await Gb.empaquetar(id);
    await A.entrega(zip, `opitascopio-${id}.zip`, 'Grabación creada');
  }

  function borrar(id) {
    A.hoja('¿Borrar esta grabación?', `
      <p style="margin-bottom:14px">Se borra de este teléfono. No se puede deshacer.
        Tus láminas no se tocan.</p>
      <div style="display:grid;gap:8px"><button class="b" data-a="cierraG">Conservar</button>
        <button class="b s" data-a="siG">Borrar</button></div>`, { donde: A.raiz });
    const cerrar = () => $('.velo', A.raiz)?.remove();
    A.E.acc.cierraG = cerrar;
    A.E.acc.siG = async () => {
      cerrar();
      await Gb.borrar(id);
      await pintarGrabaciones();
      avisar('Grabación borrada');
    };
  }

  /* ---------- copia de seguridad ---------- */

  const porCiento = que => p => avisar(`${que}, ${Math.round(p * 100)} %`);
  const seguido = (que, hacer) => { // un aviso por segundo basta: más, parpadea
    let ultimo = 0;
    return hacer(p => {
      if (performance.now() - ultimo < 900) return;
      ultimo = performance.now();
      porCiento(que)(p);
    });
  };

  async function copiar(cuales = null) {
    avisar('Preparando la copia');
    const c = await seguido('Preparando la copia', avance => Co.crear({ cuales, avance }));
    const dia = new Date().toISOString().slice(0, 10), varias = c.partes.length > 1;
    const ficheros = c.partes.map((blob, i) => (
      { blob, nombre: `opitascopio-copia-${dia}${varias ? `-parte-${i + 1}-de-${c.partes.length}` : ''}.zip` }
    ));
    const nota = c.sinImagen.length
      ? `Atención: a ${plural(c.sinImagen.length, 'lámina le falta', 'láminas les falta')} alguna foto en el teléfono`
      : `Copia con ${plural(c.laminas, 'lámina', 'láminas')}`;
    // cuenta como copiada cuando la persona la comparte o la descarga, no antes
    const alEntregar = i => {
      Co.anotar(c.copiadas[i]);
      pintarCopias();
    };
    await Opitascopio.entregar.varios(ficheros, nota, alEntregar);
  }

  const copiarUna = l => copiar([l]).catch(e => avisar(`No se pudo: ${e.message}`));

  async function recuperar(fichero) {
    avisar('Recuperando la copia');
    const r = await seguido('Recuperando la copia', avance => Co.recuperar(fichero, avance));
    A.ir('laminas');
    const L = [
      `<b>${plural(r.nuevas, 'lámina recuperada', 'láminas recuperadas')}.</b>`,
      r.anotadas ? `A ${plural(r.anotadas, 'lámina que ya estaba se le sumó', 'láminas que ya estaban se les sumó')} lo que
        anotaste después: etiquetas, medidas, apuntes o detalles.` : '',
      r.estaban ? `${plural(r.estaban, 'ya estaba', 'ya estaban')} en este teléfono y no se ${r.estaban === 1 ? 'tocó' : 'tocaron'}.` : '',
      r.incompletas ? `A ${plural(r.incompletas, 'lámina le faltaban', 'láminas les faltaban')} fotos dentro de la copia: verás el hueco.` : '',
      r.danadas.length ? `No se ${r.danadas.length === 1 ? 'pudo' : 'pudieron'} leer: ${r.danadas.map(esc).join(', ')}.` : '',
      r.sinEspacio ? 'Se acabó el espacio. Libera un poco y vuelve a recuperar la misma copia: seguirá donde quedó.' : '',
    ].filter(Boolean);
    if (L.length === 1) return avisar(L[0].replace(/<\/?b>/g, ''));
    return contar('Copia recuperada', L);
  }

  /** Dice si una copia sirve sin guardar nada. */
  async function comprobar(fichero) {
    const r = await seguido('Leyendo la copia', avance => Co.comprobar(fichero, avance));
    const dia = new Date(r.cuando).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' });
    contar(r.danados ? 'La copia tiene daños' : 'La copia está bien', [
      `Es del ${dia}. Trae ${plural(r.laminas.length, 'lámina', 'láminas')} y ${plural(r.fotos, 'foto', 'fotos')}.`,
      r.danados ? `<b>${plural(r.danados, 'fichero dañado', 'ficheros dañados')}.</b> Lo demás se puede recuperar.` : '',
      `<span class="dim pq">${r.laminas.slice(0, 12).map(esc).join(', ')}${r.laminas.length > 12 ? '…' : ''}</span>`,
    ].filter(Boolean));
  }

  function contar(titulo, L) {
    A.hoja(titulo, `${L.map(t => `<p style="margin-bottom:10px">${t}</p>`).join('')}
      <button class="b" data-a="cierraC" style="width:100%;margin-top:6px">Listo</button>`, { donde: A.raiz });
    A.E.acc.cierraC = () => $('.velo', A.raiz)?.remove();
  }

  const DIA = 864e5;
  /** Si hace tiempo que no hay copia y sí láminas nuevas, se recuerda en la pantalla principal. */
  function recordar() {
    const lugar = $('#novedad'), nuevas = Opitascopio.instalar.deBolsillo ? Co.pendientes().length : 0;
    const { ultimaCopia = 0, avisoCopia = 0 } = A.aj, ahora = Date.now();
    if (!lugar || nuevas < 3 || ahora - ultimaCopia < 14 * DIA || ahora - avisoCopia < 7 * DIA) return;
    lugar.insertAdjacentHTML('beforeend', `<div class="novedad" id="recuerdo"><span>
      <b>${plural(nuevas, 'lámina', 'láminas')} sin copia de seguridad</b><small>Solo están en este teléfono</small></span>
      <button data-a="copiarYa">Guardar</button><button data-a="luego" class="t">Luego</button></div>`);
    const quitar = () => {
      A.aj.avisoCopia = ahora;
      A.guardarAj();
      $('#recuerdo')?.remove();
    };
    A.E.acc.luego = quitar;
    A.E.acc.copiarYa = () => {
      quitar();
      copiar(Co.pendientes()).catch(e => avisar(`No se pudo: ${e.message}`));
    };
  }

  function pintarCopias() {
    const caja = $('#copias');
    if (!caja) return;
    const nuevas = Co.pendientes().length, { ultimaCopia } = A.aj;
    const boton = (a, icono, titulo, nota) => `<button class="enl" data-a="${a}">${ic(icono)}
      <span><b>${titulo}</b><small>${nota}</small></span>${ic('ir')}</button>`;
    caja.innerHTML = `<p class="dim pq" style="margin-bottom:6px">Tus láminas solo están en este teléfono.
        ${ultimaCopia ? `Preparaste la última copia el ${cuando(ultimaCopia)}.` : 'Todavía no has preparado ninguna copia.'}</p>
      ${ultimaCopia && nuevas ? boton('copiarNuevas', 'comp', 'Copiar solo lo nuevo',
    `${plural(nuevas, 'lámina nueva o cambiada', 'láminas nuevas o cambiadas')}`) : ''}
      ${boton('copiar', 'comp', 'Copiar todo', 'Todas tus láminas, con fotos, etiquetas y apuntes')}
      <label class="enl" for="copiaF" style="cursor:pointer">${ic('rep')}<span><b>Recuperar una copia</b>
        <small>No borra ni cambia las láminas que ya tienes</small></span>${ic('ir')}</label>
      <label class="enl" for="copiaC" style="cursor:pointer">${ic('si')}<span><b>Comprobar una copia</b>
        <small>Dice si sirve, sin guardar nada. Hazlo antes de borrar la app</small></span>${ic('ir')}</label>
      <input type="file" id="copiaF" accept=".zip,application/zip" class="oculto">
      <input type="file" id="copiaC" accept=".zip,application/zip" class="oculto">`;
    const alElegir = (id, hacer) => {
      $(id).onchange = e => {
        const [fichero] = e.target.files;
        e.target.value = '';
        if (fichero) hacer(fichero).catch(q => avisar(`No se pudo: ${q.message}`));
      };
    };
    alElegir('#copiaF', recuperar);
    alElegir('#copiaC', comprobar);
  }

  /* ---------- compartir la app ---------- */

  const direccion = () => location.origin + location.pathname.replace(/index\.html$/, '');

  function mostrarQR() {
    const url = direccion();
    const codigo = Opitascopio.qr.qrEnSvg(url, 'Código QR para abrir Opitascopio');
    A.hoja('Comparte la app', `
      <div style="width:min(260px,70vw);margin:0 auto 12px">${codigo}</div>
      <p style="margin-bottom:14px;text-align:center">Que lo escaneen con la cámara de su teléfono.<br>
        <span class="dim pq" style="word-break:break-all">${esc(url)}</span></p>
      <button class="b" data-a="cierraQ" style="width:100%">Listo</button>
      <a class="b t" href="hoja.html" target="_blank" rel="noopener">Hoja para imprimir</a>`, { donde: A.raiz });
    A.E.acc.cierraQ = () => $('.velo', A.raiz)?.remove();
  }

  /* ---------- en Ajustes ---------- */

  const NOTA_GRABAR = 'Guarda aquí lo que ve la cámara, para poder repetir un fallo. '
    + 'No graba sonido ni se envía solo. Se conservan las más recientes, hasta 400 MB';

  function html() {
    const boton = (a, icono, titulo, nota) => `<button class="enl" data-a="${a}">${ic(icono)}
      <span><b>${titulo}</b><small>${nota}</small></span>${ic('ir')}</button>`;
    return `<h2 class="t2" style="margin-top:28px">Copia de seguridad</h2><div id="copias"></div>
      <h2 class="t2" style="margin-top:28px">Compartir la app</h2>
      ${boton('qr', 'gente', 'Mostrar el código QR', 'Para que otra persona la abra en su teléfono')}
      <h2 class="t2" style="margin-top:28px">Si algo falla</h2>
      ${inter('grabar', 'Grabar mis escaneos', NOTA_GRABAR)}
      <p class="dim pq" style="margin:8px 0">Antes de compartir una grabación, revisa que no se vea ninguna
        etiqueta con datos de pacientes.</p>
      <div id="grabaciones"></div>`;
  }

  /** Lo llama la pantalla de Ajustes. Con un computador sirviendo la app no hay nada que mostrar. */
  function pintar() {
    const caja = $('#bolsillo');
    if (!caja || !Opitascopio.instalar.deBolsillo) return;
    caja.innerHTML = html();
    const conAviso = hacer => b => hacer(b.dataset.id).catch(e => avisar(`No se pudo: ${e.message}`));
    A.E.acc.copiar = conAviso(() => copiar());
    A.E.acc.copiarNuevas = conAviso(() => copiar(Co.pendientes()));
    A.E.acc.qr = mostrarQR;
    A.E.acc.mandarG = conAviso(mandar);
    A.E.acc.borrarG = b => borrar(b.dataset.id);
    pintarCopias();
    pintarGrabaciones();
  }

  return { pintar, copiarUna, recordar };
})();
