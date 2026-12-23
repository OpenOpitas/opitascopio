/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* La parte de Ajustes que solo existe cuando la app vive en el teléfono, sin computador. */
Opitascopio.bolsillo = (() => {
  const A = Opitascopio.app, { $, esc, num, ic, avisar, inter } = A;
  const Gb = Opitascopio.grabaciones;

  const mb = bytes => `${num(bytes / 1e6, bytes < 1e7 ? 1 : 0)} MB`;
  const cuando = t => new Date(t).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  /* ---------- grabaciones ---------- */

  const fila = g => `
    <div class="enl"><span><b>${esc(cuando(g.cuando))}</b><small>${mb(g.bytes)}</small></span>
      <button class="ib" data-a="mandarG" data-id="${esc(g.id)}" aria-label="Compartir esta grabación">${ic('comp')}</button>
      <button class="ib" data-a="borrarG" data-id="${esc(g.id)}" aria-label="Borrar esta grabación">${ic('basura')}</button>
    </div>`;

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
      <p style="margin-bottom:14px">Se borra de este teléfono. No se puede deshacer. Tus láminas no se tocan.</p>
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

  /* ---------- en Ajustes ---------- */

  function html() {
    return `<h2 class="t2" style="margin-top:28px">Si algo falla</h2>
      ${inter('grabar', 'Grabar mis escaneos', 'Guarda aquí lo que ve la cámara, para poder repetir un fallo. No graba sonido ni se envía solo')}
      <p class="dim pq" style="margin:8px 0">Antes de compartir una grabación, revisa que no se vea ninguna etiqueta con datos de pacientes.</p>
      <div id="grabaciones"></div>`;
  }

  /** Lo llama la pantalla de Ajustes. Con un computador sirviendo la app no hay nada que mostrar. */
  function pintar() {
    const caja = $('#bolsillo');
    if (!caja || !Opitascopio.instalar.deBolsillo) return;
    caja.innerHTML = html();
    const conAviso = hacer => b => hacer(b.dataset.id).catch(e => avisar(`No se pudo: ${e.message}`));
    A.E.acc.mandarG = conAviso(mandar);
    A.E.acc.borrarG = b => borrar(b.dataset.id);
    pintarGrabaciones();
  }

  return { pintar };
})();
