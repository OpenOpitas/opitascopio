/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* El almacenamiento, explicado: cuánto ocupa todo, si el teléfono puede borrarlo y qué se puede liberar sin
   perder ninguna foto. */
Opitascopio.espacio = (() => {
  const A = Opitascopio.app, { $, esc, num, plural, ic, avisar, hoja, E, raiz } = A;
  const Al = Opitascopio.almacen, Se = Opitascopio.sesion, Gb = Opitascopio.grabaciones;
  const POR_FOTO = 0.45e6; // lo que suele ocupar una foto con su parte del lienzo unido
  const POCO = 300e6;

  const peso = b => (b < 1e9 ? `${num(b / 1e6, b < 1e7 ? 1 : 0)} MB` : `${num(b / 1e9, 1)} GB`);
  const enSafariSinInstalar = () => (
    /iPhone|iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1
      && Opitascopio.instalar.deBolsillo && !Opitascopio.instalar.instalada()
  );

  /** Si el teléfono puede borrar las láminas por su cuenta, y qué hacer. */
  async function proteccion() {
    if (enSafariSinInstalar()) {
      return { bien: false, texto: 'Sin instalar la app, Safari borra todo si pasas una semana sin abrirla. '
        + 'Instálala, o guarda una copia.' };
    }
    const si = await Al.protegido() || await Al.pedirProteccion();
    return si
      ? { bien: true, texto: 'Protegidas: el teléfono no las borra por su cuenta.' }
      : { bien: false, texto: 'El teléfono podría borrarlas si se queda sin espacio. Guarda una copia.' };
  }

  async function pintar(caja, viva) {
    const propias = Se.visibles().length, [e, p] = await Promise.all([Al.espacio(), proteccion()]);
    if (!viva() || !caja) return;
    const caben = e && num(Math.floor(e.libre / POR_FOTO / 100) * 100);
    const libre = e ? `Quedan unos ${peso(e.libre)}, para ${caben} fotos más o menos.`
      : 'Este teléfono no dice cuánto espacio queda.';
    const cuantas = plural(propias, 'lámina guardada', 'láminas guardadas');
    caja.innerHTML = `<b>${cuantas}${e ? ` en ${peso(e.usado)}` : ''}</b>
      <p style="margin-top:4px">${libre}</p>
      <p class="pq ${p.bien ? 'dim' : ''}" style="margin-top:8px">${ic(p.bien ? 'si' : 'ojo')} ${p.texto}</p>
      <button class="b s" data-a="liberar" style="width:100%;margin-top:12px">Liberar espacio</button>`;
    E.acc.liberar = liberar;
  }

  /* ---------- liberar ---------- */

  /** Solo lo que se puede volver a hacer o ya se descartó. Las fotos de una lámina no aparecen nunca aquí. */
  async function opciones() {
    const papelera = Se.papelera(), grabaciones = await Gb.lista();
    const ocupan = grabaciones.reduce((s, g) => s + g.bytes, 0);
    const unidas = Se.visibles().filter(l => l.lista && l.teselas?.length && !l.padre);
    return [
      papelera.length && {
        id: 'papelera', titulo: 'Vaciar la papelera',
        nota: plural(papelera.length, 'lámina borrada', 'láminas borradas'),
        hacer: async () => { for (const l of papelera) await Se.quitarDelTodo(l); },
      },
      grabaciones.length && {
        id: 'grabaciones', titulo: 'Borrar las grabaciones de prueba',
        nota: `${plural(grabaciones.length, 'grabación', 'grabaciones')}, ${peso(ocupan)}`,
        hacer: async () => { for (const g of grabaciones) await Gb.borrar(g.id); },
      },
      unidas.length && {
        id: 'lienzos', titulo: 'Quitar los lienzos unidos',
        nota: `De ${plural(unidas.length, 'lámina', 'láminas')}. Las fotos quedan: se pueden volver a unir`,
        hacer: async () => { for (const l of unidas) await quitarLienzo(l); },
      },
    ].filter(Boolean);
  }

  async function quitarLienzo(l) {
    await Al.cambiarLienzo(l, { teselas: null, niveles: null, lista: false });
    await Al.borrarTeselas(l.id);
  }

  async function liberar() {
    const L = await opciones(), cerrar = () => $('.velo', raiz)?.remove();
    const fila = o => `<button class="sw" role="switch" aria-checked="false" data-a="marca" data-k="${o.id}">
      <span><b>${o.titulo}</b><small>${esc(o.nota)}</small></span><i></i></button>`;
    const conQue = `<p class="pq" style="margin-bottom:10px">Ninguna foto de tus láminas se borra aquí.</p>
      ${L.map(fila).join('')}<button class="b" data-a="liberaYa" style="width:100%;margin-top:14px">Liberar lo
      marcado</button>`;
    const sinNada = `<p style="margin-bottom:14px">No hay nada que sobre: todo lo guardado son tus láminas. Para
      hacer espacio, guarda una copia y borra las que ya no uses.</p>
      <button class="b" data-a="cierraL" style="width:100%">Entendido</button>`;
    hoja('Liberar espacio', L.length ? conQue : sinNada, { donde: raiz });
    const marcadas = new Set();
    E.acc.cierraL = cerrar;
    E.acc.marca = b => {
      const k = b.dataset.k, si = !marcadas.has(k);
      if (si) marcadas.add(k);
      else marcadas.delete(k);
      b.setAttribute('aria-checked', si);
    };
    E.acc.liberaYa = async b => {
      if (!marcadas.size) return avisar('Marca primero qué quieres quitar');
      b.disabled = true;
      const antes = await Al.espacio();
      try {
        for (const o of L) if (marcadas.has(o.id)) await o.hacer();
      } catch (e) {
        avisar(`No se pudo todo: ${e.message}`);
      }
      const ahora = await Al.espacio(), ganado = antes && ahora ? antes.usado - ahora.usado : 0;
      cerrar();
      A.ir('ajustes');
      return avisar(ganado > 1e5 ? `Liberaste ${peso(ganado)}` : 'Listo. El espacio vuelve en un momento');
    };
  }

  /* ---------- fotos que no cupieron ---------- */

  /** Hay fotos que solo están en la memoria y se iba a cerrar su lámina: decide la persona. seguir: lo que quería
      hacer. */
  function preguntarSinGuardar({ l, cuantas, motivo }, seguir) {
    const fotos = plural(cuantas, 'foto', 'fotos'), una = cuantas === 1, ventana = motivo === 'ventana';
    const porque = ventana ? 'Esta lámina se cambió en otra ventana, así que aquí ya no se pueden guardar.'
      : `No ${una ? 'cupo' : 'cupieron'} en el teléfono y solo ${una ? 'está' : 'están'} en la memoria de la app.`;
    raiz.innerHTML = `${A.cab('Faltan fotos por guardar', 'revisar')}<div class="cu"><p class="caja ojo" role="alert">
      <b>${fotos} de «${esc(l.nombre)}» sin guardar.</b><br>${porque} Si cierras esa lámina,
      ${una ? 'se pierde' : 'se pierden'}.</p></div><div class="pie">
      ${ventana ? '' : '<button class="b" data-a="guardarYa">Ya liberé espacio</button>'}
      <button class="b s" data-a="ir" data-ir="revisar">Volver a esa lámina</button>
      ${ventana ? '' : '<button class="b s" data-a="ir" data-ir="ajustes">Ver qué puedo liberar</button>'}
      <button class="b t" data-a="perderlas">Seguir sin ${una ? 'esa foto' : `esas ${fotos}`}</button></div>`;
    E.acc.guardarYa = seguir;
    E.acc.perderlas = async () => {
      await Se.cerrar({ perder: true });
      seguir();
    };
  }

  /** Cierra la lámina abierta antes de empezar otra cosa. Devuelve false si primero tiene que decidir la persona. */
  async function dejarLibre(seguir) {
    try {
      await Se.cerrar();
      return true;
    } catch (e) {
      if (!(e instanceof Se.FaltaGuardar)) throw e;
      preguntarSinGuardar(e, seguir);
      return false;
    }
  }

  /** ¿Cabe lo que se va a hacer? Devuelve el aviso, o null si no hay problema o no se sabe. */
  async function aviso(fotos = 0) {
    const e = await Al.espacio();
    if (!e || e.libre > Math.max(POCO, fotos * POR_FOTO)) return null;
    const caben = num(Math.floor(e.libre / POR_FOTO));
    return `Quedan ${peso(e.libre)} en el teléfono: alcanzan para unas ${caben} fotos`;
  }

  return { pintar, aviso, peso, enSafariSinInstalar, preguntarSinGuardar, dejarLibre };
})();
