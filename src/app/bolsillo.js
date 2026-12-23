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

  async function copiar() {
    avisar('Preparando la copia');
    const { zip, laminas } = await Co.crear();
    const dia = new Date().toISOString().slice(0, 10);
    await A.entrega(zip, `opitascopio-copia-${dia}.zip`, `Copia con ${plural(laminas, 'lámina', 'láminas')}`);
  }

  async function recuperar(fichero) {
    avisar('Recuperando la copia');
    const { nuevas, estaban } = await Co.recuperar(fichero);
    const ya = estaban ? ` ${plural(estaban, 'ya estaba', 'ya estaban')}` : '';
    A.ir('laminas');
    avisar(`${plural(nuevas, 'lámina recuperada', 'láminas recuperadas')}.${ya}`);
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
    + 'No graba sonido ni se envía solo';

  function html() {
    const boton = (a, icono, titulo, nota) => `<button class="enl" data-a="${a}">${ic(icono)}
      <span><b>${titulo}</b><small>${nota}</small></span>${ic('ir')}</button>`;
    return `<h2 class="t2" style="margin-top:28px">Copia de seguridad</h2>
      <p class="dim pq" style="margin-bottom:6px">Tus láminas solo están en este teléfono, y el navegador
        puede borrarlas si falta espacio. Guarda una copia de vez en cuando.</p>
      ${boton('copiar', 'comp', 'Guardar una copia', 'Todas tus láminas en un solo fichero')}
      <label class="enl" for="copiaF" style="cursor:pointer">${ic('rep')}<span><b>Recuperar una copia</b>
        <small>No borra ni cambia las láminas que ya tienes</small></span>${ic('ir')}</label>
      <input type="file" id="copiaF" accept=".zip,application/zip" class="oculto">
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
    A.E.acc.copiar = conAviso(copiar);
    A.E.acc.qr = mostrarQR;
    $('#copiaF').onchange = e => {
      const fichero = e.target.files[0];
      if (fichero) recuperar(fichero).catch(q => avisar(`No se pudo: ${q.message}`));
    };
    A.E.acc.mandarG = conAviso(mandar);
    A.E.acc.borrarG = b => borrar(b.dataset.id);
    pintarGrabaciones();
  }

  return { pintar };
})();
