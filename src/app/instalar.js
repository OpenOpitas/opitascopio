/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* La app en el propio teléfono: ponerla en la pantalla de inicio, abrirla sin internet y pasar a una versión
   nueva. Cuando la sirve un computador con el código QR no hace nada de esto. */
Opitascopio.instalar = (() => {
  const A = Opitascopio.app, { $, avisar } = A;
  const opciones = new URLSearchParams(location.search);
  const conCodigo = /^#[0-9a-f]{10}$/.test(location.hash);
  const deBolsillo = !conCodigo && (location.protocol === 'https:' || opciones.has('bolsillo'));

  let invitacion = null; // Android ofrece instalar con un botón propio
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
    const habia = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (habia && cambiando) location.reload();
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
    nueva?.postMessage('usar la nueva');
  }

  /* ---------- pantalla de Ajustes ---------- */

  function estadoSinRed() {
    if (!deBolsillo) return 'La está sirviendo un computador: hace falta que siga encendido.';
    return lista ? 'Lista para usarse sin internet.' : 'Todavía no está guardada para usarse sin internet.';
  }

  const boton = (clase, accion, texto) => `<button class="${clase}" data-a="${accion}"
    style="width:100%;margin-top:10px">${texto}</button>`;

  function html() {
    const cambio = boton('b', 'actualizar', 'Usar la versión nueva');
    const guia = boton('b s', 'guia', 'Cómo instalarla');
    return `<b>${instalada() ? 'Instalada en este teléfono' : 'Ponerla en la pantalla de inicio'}</b>
      <p style="margin-top:4px">${estadoSinRed()}</p>${instalada() ? '' : guia}${nueva ? cambio : ''}`;
  }

  /** Solo escribe si la pantalla de Ajustes está abierta. */
  function pintar() {
    api.alCambiar?.();
    const caja = $('#instalacion');
    if (!caja) return;
    caja.innerHTML = html();
    A.E.acc.actualizar = actualizar;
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
  return Object.defineProperties(Object.assign(api, { deBolsillo, instalada, pintar, pedir }), {
    lista: { get: () => lista },
    hayNueva: { get: () => Boolean(nueva) },
    conBoton: { get: () => Boolean(invitacion) },
    recienInstalada: { get: () => recien },
  });
})();
