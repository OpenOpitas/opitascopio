/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* La app en el propio teléfono: ponerla en la pantalla de inicio, abrirla sin internet y pasar a una versión
   nueva. Cuando la sirve un computador con el código QR no hace nada de esto. */
Opitascopio.instalar = (() => {
  const A = Opitascopio.app, { $, avisar } = A;
  const opciones = new URLSearchParams(location.search);
  const conCodigo = /^#[0-9a-f]{10}$/.test(location.hash);
  const deBolsillo = !conCodigo && (location.protocol === 'https:' || opciones.has('bolsillo'));
  const esApple = 'standalone' in navigator;

  let invitacion = null; // Android ofrece instalar con un botón propio
  let registro = null, lista = false, nueva = null, cambiando = false;

  const instalada = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

  addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    invitacion = e;
    pintar();
  });
  addEventListener('appinstalled', () => {
    invitacion = null;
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

  const PASOS_APPLE = 'En Safari toca <b>Compartir</b> y luego <b>Añadir a pantalla de inicio</b>. '
    + 'Hazlo antes de escanear: lo que guardes en Safari puede no aparecer en la app instalada.';
  const PASOS_OTROS = 'En Chrome toca el menú de tres puntos y luego <b>Añadir a pantalla principal</b>.';

  function estadoSinRed() {
    if (!deBolsillo) return 'La está sirviendo un computador: hace falta que siga encendido.';
    return lista ? 'Lista para usarse sin internet.' : 'Todavía no está guardada para usarse sin internet.';
  }

  const boton = (clase, accion, texto) => `<button class="${clase}" data-a="${accion}"
    style="width:100%;margin-top:10px">${texto}</button>`;

  function comoInstalar() {
    if (instalada()) return '';
    if (invitacion) return boton('b s', 'instalar', 'Instalar en este teléfono');
    return `<p>${esApple ? PASOS_APPLE : PASOS_OTROS}</p>`;
  }

  function html() {
    const cambio = boton('b', 'actualizar', 'Usar la versión nueva');
    return `<b>${instalada() ? 'Instalada en este teléfono' : 'Ponerla en la pantalla de inicio'}</b>
      <p style="margin:4px 0 10px">${estadoSinRed()}</p>${comoInstalar()}${nueva ? cambio : ''}`;
  }

  /** Solo escribe si la pantalla de Ajustes está abierta. */
  function pintar() {
    const caja = $('#instalacion');
    if (!caja) return;
    caja.innerHTML = html();
    A.E.acc.actualizar = actualizar;
    A.E.acc.instalar = async () => {
      const i = invitacion;
      invitacion = null;
      await i?.prompt();
      pintar();
    };
  }

  preparar();
  return {
    deBolsillo, instalada, pintar,
    get lista() { return lista; },
    get hayNueva() { return Boolean(nueva); },
  };
})();
