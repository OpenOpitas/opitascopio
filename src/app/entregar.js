/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Entrega a la persona lo que creó la app: imágenes, láminas, copias y grabaciones.
   Un teléfono solo deja compartir en el mismo instante de un toque. Preparar el fichero tarda más que eso,
   así que primero se prepara y después se ofrece un botón: ese toque comparte algo que ya está listo. */
Opitascopio.entregar = (() => {
  const A = Opitascopio.app, { $, raiz, esc, num, ic, avisar, hoja, E } = A;
  const MAX_PIXELES = 16e6; // un iPhone deja en blanco los lienzos de más de 16,7 millones de píxeles

  const enTelefono = () => matchMedia('(pointer: coarse)').matches;
  const peso = b => (b.size < 1e6 ? `${num(Math.max(1, b.size / 1e3))} KB` : `${num(b.size / 1e6, 1)} MB`);

  /** Cuánto hay que reducir para que la imagen quepa en el lado pedido y en lo que admite el teléfono. */
  function escala(ancho, alto, lado) {
    const pie = 1.05; // la franja con los créditos va aparte de la imagen
    return Math.min(1, lado / Math.max(ancho, alto), Math.sqrt(MAX_PIXELES / (ancho * alto * pie)));
  }

  function bajar(url, nombre) {
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    a.click();
  }

  function sePuedeCompartir(fichero) {
    try {
      return Boolean(navigator.canShare?.({ files: [fichero] }));
    } catch {
      return false;
    }
  }

  const SIN_COMPARTIR = {
    NotAllowedError: 'El teléfono no dejó compartir. Toca otra vez, o usa «Descargar».',
    AbortError: '',
  };

  /** Se llama directamente desde el toque, sin ninguna espera antes de compartir. alEntregar: si se compartió. */
  function compartir(fichero, alEntregar) {
    const decir = texto => {
      const lugar = $('#entregado'); // la persona pudo cerrar esto mientras tanto
      if (lugar) lugar.textContent = texto;
    };
    navigator.share({ files: [fichero] }).then(
      () => {
        decir('Listo.');
        alEntregar?.();
      },
      e => {
        const texto = SIN_COMPARTIR[e.name] ?? `No se pudo compartir (${e.name}). Usa «Descargar».`;
        Opitascopio.grabadora?.anotar('compartir', `${e.name} ${fichero.type}`);
        decir(texto);
      },
    );
  }

  function ofrecer(blob, nombre, alEntregar) {
    const fichero = new File([blob], nombre, { type: blob.type });
    const url = URL.createObjectURL(blob), imagen = blob.type === 'image/png';
    const puede = sePuedeCompartir(fichero);
    const vista = `<img src="${url}" alt="" class="listaImagen">
      <p class="dim pq">También puedes dejar el dedo sobre la imagen y elegir «Guardar en Fotos».</p>`;
    const boton = `<button class="b" data-a="compartirYa">${ic('comp')}Compartir o guardar</button>`;
    hoja('Ya está listo', `${imagen ? vista : ''}
      <p style="margin:10px 0 14px;word-break:break-word"><b>${esc(nombre)}</b>, ${peso(blob)}</p>
      <div style="display:grid;gap:8px">${puede ? boton : ''}
        <a class="b s" href="${url}" download="${esc(nombre)}" data-a="bajado">Descargar</a>
        <button class="b t" data-a="cierraE">Cerrar</button></div>
      <p id="entregado" role="status" style="margin-top:10px"></p>`, { donde: raiz });
    const soltar = () => setTimeout(() => URL.revokeObjectURL(url), 60000); // la descarga puede seguir en curso
    E.acc.compartirYa = () => compartir(fichero, alEntregar);
    E.acc.bajado = () => alEntregar?.();
    E.acc.cierraE = () => {
      $('.velo', raiz)?.remove();
      soltar();
    };
  }

  function entregar(blob, nombre, aviso, alEntregar) {
    if (enTelefono()) return ofrecer(blob, nombre, alEntregar);
    const url = URL.createObjectURL(blob);
    bajar(url, nombre);
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    alEntregar?.();
    avisar(aviso);
  }

  /** Entrega uno o varios ficheros. ficheros: [{ blob, nombre }]. Con varios, cada parte tiene su propio botón.
      alEntregar(i): la persona compartió o descargó la parte i. */
  async function varios(ficheros, aviso, alEntregar = () => {}) {
    if (ficheros.length === 1) return entregar(ficheros[0].blob, ficheros[0].nombre, aviso, () => alEntregar(0));
    const L = ficheros.map(f => (
      { ...f, url: URL.createObjectURL(f.blob), fichero: new File([f.blob], f.nombre, { type: f.blob.type }) }
    ));
    const puede = sePuedeCompartir(L[0].fichero);
    const fila = (f, i) => `<div class="enl"><span><b>Parte ${i + 1} de ${L.length}</b><small>${peso(f.blob)}</small></span>
      ${puede ? `<button class="ib" data-a="parte" data-i="${i}" aria-label="Compartir la parte ${i + 1}">${ic('comp')}</button>` : ''}
      <a class="b s" href="${f.url}" download="${esc(f.nombre)}" data-a="bajada" data-i="${i}"
        style="flex:none">Descargar</a></div>`;
    hoja('Ya está lista, en varias partes', `<p class="pq" style="margin-bottom:8px">Es grande. Guarda todas: cada una se
      recupera por separado.</p>${L.map(fila).join('')}<p id="entregado" role="status" style="margin:10px 0"></p>
      <button class="b t" data-a="cierraE" style="width:100%">Cerrar</button>`, { donde: raiz });
    E.acc.parte = b => compartir(L[+b.dataset.i].fichero, () => alEntregar(+b.dataset.i));
    E.acc.bajada = b => alEntregar(+b.dataset.i);
    E.acc.cierraE = () => {
      $('.velo', raiz)?.remove();
      setTimeout(() => L.forEach(f => URL.revokeObjectURL(f.url)), 60000);
    };
    return undefined;
  }

  A.entrega = async (...datos) => entregar(...datos);
  return { entregar, varios, escala };
})();
