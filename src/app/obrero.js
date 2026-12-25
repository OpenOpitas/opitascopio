/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Un obrero: trabaja en otro núcleo del teléfono para que la pantalla no se trabe. Recibe trabajos de
   obreros.js y pide las fotos que necesita: nunca toca el almacenamiento ni la página. */
if (!globalThis.Opitascopio?.taller) {
  importScripts('../nucleo/optica.js', '../nucleo/registro.js', '../nucleo/lente.js', '../nucleo/union.js');
  importScripts('taller.js');
}

(() => {
  const esperando = new Map();
  let pedidas = 0;

  const leer = (lam, id) => new Promise(ok => {
    esperando.set(++pedidas, ok);
    postMessage({ pide: pedidas, lam, id });
  });
  const taller = new Opitascopio.taller.Taller(leer, { abiertas: 12, grises: 36 });

  addEventListener('message', async ({ data }) => {
    if (data.trae) {
      esperando.get(data.trae)(data.foto);
      esperando.delete(data.trae);
      return;
    }
    try {
      const { salida, pasar = [] } = await taller.hacer(data.tarea, data.datos);
      postMessage({ fin: data.n, salida }, pasar);
    } catch (e) {
      postMessage({ fin: data.n, error: String(e?.message ?? e) });
    }
  });
  /** Antes de aceptar trabajo se prueba todo lo que hace falta, con una imagen de dos píxeles. */
  async function probar() {
    const c = new OffscreenCanvas(2, 2), k = c.getContext('2d', { willReadFrequently: true });
    k.putImageData(new ImageData(new Uint8ClampedArray(16).fill(255), 2, 2), 0, 0);
    const im = await createImageBitmap(await c.convertToBlob({ type: 'image/png' }));
    k.globalCompositeOperation = 'copy';
    k.drawImage(im, 0, 0);
    if (k.getImageData(1, 1, 1, 1).data[0] !== 255) throw new Error('Los lienzos no funcionan aquí');
  }
  probar().then(() => postMessage({ listo: true }), e => postMessage({ noSirvo: String(e?.message ?? e) }));
})();
