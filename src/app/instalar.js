/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* La app en el propio teléfono: ponerla en la pantalla de inicio, abrirla sin internet y pasar a una versión
   nueva. Cuando la sirve un computador con el código QR no hace nada de esto. */
Opitascopio.instalar = (() => {
  const A = Opitascopio.app, { $, avisar } = A;
  const opciones = new URLSearchParams(location.search);
  const conCodigo = /^#[0-9a-f]{10}$/.test(location.hash);
  const deBolsillo = !conCodigo && (location.protocol === 'https:' || opciones.has('bolsillo'));

  let invitacion = null; // Android ofrece instalar con un botón propio
  const CADA_CUANTO = 10 * 60e3;
  let revisada = Date.now();
  let registro = null, lista = false, nueva = null, cambiando = false, recien = false;
  const api = { alCambiar: null }; // la guía de instalación se dibuja otra vez cuando algo cambia

  const instalada = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

  addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    invitacion = e;
    pintar();
  });
  addEventListener('appinstalled', () => {
    invitacion = null;
    recien = true;
    avisar('Ya está en tu pantalla de inicio');
    pintar();
  });

  /* ---------- sin internet ---------- */

  async function preparar() {
    if (!deBolsillo || !navigator.serviceWorker || !isSecureContext) return;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (cambiando) location.reload();
    });
    try {
      registro = await navigator.serviceWorker.register('sw.js');
    } catch (e) {
      console.warn('La app no quedó disponible sin internet', e?.message);
      return;
    }
    if (registro.waiting) ofrecer(registro.waiting);
    registro.addEventListener('updatefound', () => seguir(registro.installing));
    await navigator.serviceWorker.ready;
    lista = true;
    pintar();
    // la app instalada puede pasar días abierta sin recargarse: se pregunta al volver a ella
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && Date.now() - revisada > CADA_CUANTO) buscar().catch(() => {});
    });
  }

  /** Pregunta si hay versión nueva. Devuelve lo que se le puede decir a la persona. */
  async function buscar() {
    if (nueva) return 'Hay una versión nueva';
    if (!registro) return 'La app todavía no está guardada en este teléfono';
    try {
      await registro.update();
    } catch {
      return 'No pude revisar. Comprueba que tengas internet';
    }
    revisada = Date.now();
    const llega = registro.waiting ?? registro.installing;
    return llega || nueva ? 'Hay una versión nueva' : 'Ya tienes la última versión';
  }

  function seguir(trabajador) {
    trabajador?.addEventListener('statechange', () => {
      if (trabajador.state === 'installed' && navigator.serviceWorker.controller) ofrecer(trabajador);
    });
  }

  function ofrecer(trabajador) {
    nueva = trabajador;
    pintar();
  }

  function actualizar() {
    cambiando = true;
    (registro?.waiting ?? nueva)?.postMessage('usar la nueva'); // la última que llegó, por si hubo varias
  }

  /* ---------- pantalla de Ajustes ---------- */

  function estadoSinRed() {
    if (!deBolsillo) return 'La está sirviendo un computador: hace falta que siga encendido.';
    return lista ? 'Lista para usarse sin internet.' : 'Todavía no está guardada para usarse sin internet.';
  }

  const boton = (clase, accion, texto) => `<button class="${clase}" data-a="${accion}"
    style="width:100%;margin-top:10px">${texto}</button>`;

  /** En la pantalla principal, para que nadie tenga que ir a buscarlo. */
  const novedad = () => (nueva ? `<div class="novedad" role="status"><span><b>Hay una versión nueva</b>
    <small>Tus láminas se conservan</small></span><button data-a="actualizar">Actualizar</button></div>` : '');

  function html() {
    const cambio = boton('b', 'actualizar', 'Usar la versión nueva');
    const guia = boton('b s', 'guia', 'Cómo instalarla');
    const revisar = deBolsillo ? boton('b s', 'buscarNueva', 'Buscar versión nueva') : '';
    const version = `Versión ${Opitascopio.creditos.versionExacta}. `;
    return `<b>${instalada() ? 'Instalada en este teléfono' : 'Ponerla en la pantalla de inicio'}</b>
      <p style="margin-top:4px">${version}${estadoSinRed()}</p>${instalada() ? '' : guia}${nueva ? cambio : revisar}`;
  }

  /** Escribe en la pantalla principal y en Ajustes, si están abiertas. */
  function pintar() {
    api.alCambiar?.();
    A.E.acc.actualizar = actualizar;
    const aviso = $('#novedad');
    if (aviso) aviso.innerHTML = novedad();
    const caja = $('#instalacion');
    if (!caja) return;
    caja.innerHTML = html();
    A.E.acc.buscarNueva = async b => {
      b.disabled = true;
      b.textContent = 'Buscando…';
      avisar(await buscar());
      pintar();
    };
    A.E.acc.guia = () => A.ir('instalar');
  }

  /** Android muestra su propia ventana para confirmar. Solo se puede pedir una vez por invitación. */
  async function pedir() {
    const i = invitacion;
    invitacion = null;
    await i?.prompt();
    pintar();
  }

  preparar();
  return Object.defineProperties(Object.assign(api, { deBolsillo, instalada, pintar, pedir, buscar }), {
    lista: { get: () => lista },
    hayNueva: { get: () => Boolean(nueva) },
    conBoton: { get: () => Boolean(invitacion) },
    recienInstalada: { get: () => recien },
  });
})();
