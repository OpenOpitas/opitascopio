// Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
// Página que se abre en el computador: muestra el código QR, los pasos y avisa cuando llegan los resultados.
import { qrEnSvg } from './qr.mjs';

const ESTILO = `
  * { box-sizing: border-box; }
  body { margin: 0; background: #2a1c5e; color: #1b1433; font: 18px/1.5 system-ui, sans-serif; }
  main { max-width: 980px; margin: 32px auto; padding: 32px; border-radius: 28px; background: #fff; }
  h1 { margin: 0 0 6px; font-size: 30px; line-height: 1.2; }
  h2 { margin: 0 0 10px; font-size: 20px; }
  p { margin: 0 0 12px; }
  .dos { display: grid; grid-template-columns: 340px 1fr; gap: 36px; margin-top: 24px; }
  .qr svg { display: block; width: 100%; border: 2px solid #dcd8e6; border-radius: 16px; }
  .qr p { margin: 12px 0 6px; }
  code { display: block; padding: 10px 12px; border-radius: 10px; background: #f3f1f8; font-size: 15px; overflow-wrap: anywhere; }
  ol { margin: 0; padding-left: 24px; }
  li { margin-bottom: 12px; }
  select { width: 100%; min-height: 46px; margin-bottom: 12px; padding: 0 12px; border-radius: 12px; font: inherit; }
  .gris { color: #5f5875; font-size: 16px; }
  .pie { margin: 28px 0 0; padding-top: 16px; border-top: 1px solid #dcd8e6; color: #5f5875; font-size: 15px; }
  .pie a { color: #40308c; }
  .estado { margin-top: 28px; padding: 20px 22px; border-radius: 18px; background: #f3f1f8; }
  .estado.llego { background: #dff5ea; }
  .boton { display: inline-block; padding: 14px 24px; border-radius: 16px; background: #40308c; color: #fff; font-weight: 650; text-decoration: none; }
  .boton:focus-visible, select:focus-visible { outline: 3px solid #d92f6c; outline-offset: 2px; }
  [hidden] { display: none !important; }
  @media (max-width: 800px) { .dos { grid-template-columns: 1fr; } main { margin: 0; border-radius: 0; } }`;

const escapar = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const pagina = cuerpo => `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Opitascopio en tu teléfono</title>
<link rel="icon" href="/app/icono.svg" type="image/svg+xml">
<style>${ESTILO}</style>
</head>
<body>
<main>${cuerpo}
  <p class="pie">Opitascopio es un proyecto abierto de <a href="https://github.com/openopitas">OpenOpitas</a>. Licencia Apache 2.0. Para estudiar y enseñar, no para diagnosticar.</p>
</main>
</body>
</html>`;

const SIN_RED = `
  <h1>Este computador no está conectado a ninguna red</h1>
  <p>Conéctalo a la misma Wi-Fi que el teléfono, cierra la ventana negra y vuelve a abrir la prueba.</p>`;

const PASOS = `
  <h2>En el teléfono</h2>
  <ol>
    <li>Conéctalo a la <b>misma red Wi-Fi</b> que este computador.</li>
    <li>Abre la app <b>Cámara</b>, apunta a este código y toca el enlace.</li>
    <li>El navegador dirá que <b>la conexión no es privada</b>. Es normal: la página está en este computador, no en internet.
        En iPhone toca <b>Mostrar detalles</b> y luego <b>visitar este sitio web</b>.
        En Android toca <b>Configuración avanzada</b> y luego <b>Acceder</b>.</li>
    <li>Toca <b>Empezar</b>, luego <b>Escanear</b>, y permite el uso de la cámara.</li>
    <li>Pon la cámara en el ocular del microscopio y sigue lo que diga la pantalla.</li>
    <li>Si algo no sale como esperabas, toca <b>Esto salió mal</b>, arriba, y cuenta qué pasó.</li>
  </ol>
  <p class="gris">Funciona en iPhone (iOS 16.4 o posterior) y en Android con Chrome. Recomendamos iPhone: es donde más se ha probado.</p>
  <p class="gris"><b>¿El enlace no abre?</b> Revisa que no sea una red de invitados y que Windows haya permitido el acceso.</p>`;

/* Corre en el navegador: cambia de red y pregunta cada poco si llegó algo. */
function enLaPagina() {
  const $ = s => document.querySelector(s);
  $('#red')?.addEventListener('change', e => {
    document.querySelectorAll('[data-red]').forEach(q => { q.hidden = q.dataset.red !== e.target.value; });
  });
  const decir = (titulo, detalle, llego) => {
    $('#cuantas').textContent = titulo;
    $('#detalle').textContent = detalle;
    $('#estado').classList.toggle('llego', llego);
    $('#bajar').hidden = !llego;
  };
  async function revisar() {
    try {
      const lista = await (await fetch('/mediciones/')).json();
      const enVivo = lista.find(m => m.tipo === 'sesion' && m.segundosSinNovedad < 12);
      const guardadas = lista.length === 1 ? 'Hay 1 prueba guardada' : `Hay ${lista.length} pruebas guardadas`;
      if (enVivo) {
        decir('Grabando lo que pasa en el teléfono', `Van ${enVivo.imagenes.length} imágenes. Cuando terminen, guarda los resultados.`, true);
      } else if (lista.length) {
        decir(guardadas, 'Guárdalas si quieres revisar qué pasó. Compártelas solo si no muestran datos de pacientes.', true);
      } else decir('Esperando al teléfono…', 'Todo se graba solo. Aquí verás cuándo empieza a llegar.', false);
    } catch {
      decir('La ventana negra se cerró', 'Vuelve a abrir la prueba con doble clic. Lo que ya llegó no se pierde.', false);
    }
    setTimeout(revisar, 2500);
  }
  revisar();
}

/** redes: [{ nombre, direccion }]. La primera es la más probable. */
export function paginaInicio(redes) {
  if (!redes.length) return pagina(SIN_RED);
  const opciones = redes.map((r, i) => `<option value="${i}">${escapar(r.nombre)}</option>`).join('');
  const elegir = `<label class="gris">Red del computador<select id="red">${opciones}</select></label>`;
  const codigos = redes.map((r, i) => `
    <div class="qr" data-red="${i}" ${i ? 'hidden' : ''}>
      ${qrEnSvg(r.direccion)}
      <p class="gris">O escribe esta dirección en el navegador del teléfono:</p>
      <code>${escapar(r.direccion)}</code>
    </div>`).join('');
  return pagina(`
  <h1>Opitascopio en tu teléfono</h1>
  <p class="gris">Deja abierta la ventana negra mientras la usas.</p>
  <div class="dos">
    <div>${redes.length > 1 ? elegir : ''}${codigos}</div>
    <div>${PASOS}</div>
  </div>
  <section class="estado" id="estado" role="status">
    <h2 id="cuantas">Esperando al teléfono…</h2>
    <p id="detalle"></p>
    <a class="boton" id="bajar" href="/resultados.zip" download hidden>Guardar resultados</a>
  </section>
  <script>(${enLaPagina})()</script>`);
}
