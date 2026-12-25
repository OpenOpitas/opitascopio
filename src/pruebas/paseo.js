/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Recorre lo que no necesita microscopio, tocando los mismos botones que una persona: organizar fotos, unir,
   etiquetar, nombre y apuntes, buscar, papelera, liberar espacio, copias y volver a unir. Deja el resultado
   en window.RES. Se usa con /?bolsillo abierta: cargar este fichero y llamar pasear(). */
window.pasear = async ({ alPaso = async () => {} } = {}) => {
  const R = (window.RES = { pasos: [], errores: [] });
  addEventListener('error', e => R.errores.push(`${e.message} ${e.filename?.split('/').pop()}:${e.lineno}`));
  addEventListener('unhandledrejection', e => R.errores.push(String(e.reason?.stack ?? e.reason)));
  const { app: A, sesion: Se, almacen: Al } = Opitascopio;
  const $ = s => document.querySelector(s), d = ms => new Promise(ok => { setTimeout(ok, ms); });
  const tx = s => $(s)?.innerText.replace(/\s+/g, ' ').trim() ?? '';
  const hasta = async (f, que, tope = 30000) => {
    for (const t = performance.now(); performance.now() - t < tope; await d(60)) {
      const v = await f();
      if (v) return v;
    }
    throw new Error(`No apareció: ${que}. Se ve: ${tx('#app').slice(0, 160)}`);
  };
  const toca = async (s, que = s) => {
    (await hasta(() => $(s) && !$(s).disabled && $(s), que)).click();
    await d(120);
  };
  const cierto = (v, que) => { if (!v) throw new Error(que); };
  const paso = async nombre => {
    R.pasos.push(nombre);
    R.ahora = nombre;
    await alPaso(nombre);
  };
  // lo que se entregaría a la persona, sin bajarlo de verdad
  let entregado = null;
  const crear = URL.createObjectURL;
  URL.createObjectURL = b => {
    if (/zip|png|tiff|json|html/.test(b.type)) entregado = b;
    return crear.call(URL, b);
  };
  addEventListener('click', e => { if (e.target.closest?.('a[download]')) e.preventDefault(); }, true);
  const elegir = async (campo, blob) => {
    const datos = new DataTransfer();
    datos.items.add(new File([blob], 'copia.zip', { type: 'application/zip' }));
    $(campo).files = datos.files;
    $(campo).dispatchEvent(new Event('change'));
    await d(100);
  };
  const colores = cv => {
    if (!cv.width || !cv.height) return 0;
    const c = document.createElement('canvas');
    c.width = c.height = 48;
    const k = c.getContext('2d', { willReadFrequently: true });
    k.drawImage(cv, 0, 0, 48, 48);
    const p = k.getImageData(0, 0, 48, 48).data, v = new Set();
    for (let i = 0; i < p.length; i += 4) v.add((p[i] >> 4) * 256 + (p[i + 1] >> 4) * 16 + (p[i + 2] >> 4));
    return v.size;
  };
  const menu = async id => {
    await toca(`[data-a=menu][data-id="${id}"]`, 'el menú de la lámina');
    await hasta(() => $('.men'), 'el menú abierto');
  };

  try {
    await hasta(() => A.E.actual, 'la primera pantalla');
    $('[data-a=sinInstalar]')?.click(); // en un computador lo primero que sale es cómo instalarla
    Object.assign(A.aj, { modo: 'experto', sinInstalar: true, copiadas: {} });
    A.ir('importar');
    await toca('[data-a=ej]');
    await hasta(() => /Toca «Organizar»/.test(tx('#tx')), 'las fotos de ejemplo');
    await toca('#org');
    await hasta(() => /Abrir este lienzo/.test(tx('#org')), 'el resultado', 60000);
    await toca('#org');
    await hasta(() => $('#rv'), 'revisar');
    await hasta(() => colores($('#rv')) > 8, 'el lienzo en revisar');
    await paso('revisar');

    await toca('[data-ir=unir]');
    await hasta(() => $('#ab') && !$('#ab').disabled, 'el fin de la unión', 60000);
    await paso('unida');
    await toca('#ab');
    await hasta(() => $('#vc') && colores($('#vc')) > 8, 'la lámina en el visor');
    const l = Se.L[0], fotos = l.n;
    cierto(l.lista && l.gen === 1 && l.teselas.length > 3 && l.niveles > 0, 'la lámina no quedó unida');
    await paso('visor');

    await toca('[data-a=h][data-h=anotar]');
    const cv = $('#vc'), q = cv.getBoundingClientRect();
    const donde = { clientX: q.x + q.width / 2, clientY: q.y + q.height * 0.4 };
    for (const t of ['pointerdown', 'pointerup']) {
      cv.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 1, isPrimary: true, ...donde }));
    }
    await hasta(() => $('#nn'), 'el nombre de la etiqueta');
    $('#nn').value = 'Glándula';
    await toca('[data-a=guarda]');
    await hasta(async () => (await Al.todas()).find(o => o.id === l.id)?.notas?.[0]?.n === 'Glándula', 'la etiqueta en el disco');
    for (const h of ['capas', 'medir', 'detalle', 'estudiar', 'mover']) await toca(`[data-a=h][data-h=${h}]`);
    await toca('[data-a=h][data-h=capas]');
    await toca('[data-a=capa][data-k=se]');
    await d(400);
    await paso('etiquetada');

    A.ir('laminas');
    await hasta(() => $(`canvas[data-mini="${l.id}"]`)?.width > 100, 'la miniatura');
    await menu(l.id);
    await paso('menú');
    await toca('[data-a=datos]');
    $('#nn').value = 'Colon de la clase';
    $('#na').value = 'Mirar las criptas';
    await toca('[data-a=datosOk]');
    await hasta(() => /Colon de la clase/.test(tx('#lista')), 'el nombre nuevo');

    A.P.laminas.ver('glandula');
    cierto(/Colon de la clase/.test(tx('#lista')), 'buscar por etiqueta, sin tilde');
    A.P.laminas.ver('criptas');
    cierto(/Colon de la clase/.test(tx('#lista')), 'buscar por apuntes');
    A.P.laminas.ver('riñonera');
    cierto(/Ninguna lámina coincide/.test(tx('#lista')), 'buscar algo que no está');
    await paso('búsqueda');

    A.ir('laminas');
    await menu(l.id);
    entregado = null;
    await toca('[data-a=copiaUna]');
    await hasta(() => entregado?.type === 'application/zip', 'la copia');
    const copia = entregado, sinCopiar = () => Opitascopio.copias.pendientes().includes(l);
    if ($('[data-a=cierraE]')) { // en un teléfono, cerrar la hoja sin guardar nada no es tener una copia
      await toca('[data-a=cierraE]');
      cierto(sinCopiar(), 'se dio por copiada sin entregarla');
      await menu(l.id);
      await toca('[data-a=copiaUna]');
      await toca('[data-a=bajado]');
      cierto(!sinCopiar(), 'ya descargada, tenía que contar como copiada');
      await toca('[data-a=cierraE]');
    }
    await paso('copia');

    A.ir('laminas');
    await menu(l.id);
    await toca('[data-a=borra]');
    await toca('[data-a=borraOk]');
    await hasta(() => !$(`[data-a=menu][data-id="${l.id}"]`) && $('[data-ir=papelera]'), 'la papelera en la lista');
    await toca('[data-ir=papelera]');
    await hasta(() => /Colon de la clase/.test(tx('.cu')), 'la lámina en la papelera');
    await paso('papelera');
    await toca('[data-a=vuelve]');
    await hasta(() => $(`[data-a=menu][data-id="${l.id}"]`), 'la lámina de vuelta');

    if (!Opitascopio.instalar.deBolsillo) { // abierta con doble clic, las copias no están en Ajustes
      R.bien = true;
      return R;
    }
    A.ir('ajustes');
    await hasta(() => /lámina/.test(tx('#esp')) && $('#copiaC'), 'los ajustes');
    await paso('ajustes');
    await elegir('#copiaC', copia);
    await hasta(() => /La copia está bien/.test(tx('.velo')), 'comprobar la copia');
    cierto(tx('.velo').includes(`${fotos} fotos`), `la copia debía traer ${fotos} fotos: ${tx('.velo')}`);
    await paso('copia comprobada');
    await toca('[data-a=cierraC]');

    await toca('[data-a=liberar]');
    await toca('[data-a=marca][data-k=lienzos]');
    await paso('liberar');
    await toca('[data-a=liberaYa]');
    await hasta(async () => !(await Al.clavesTeselas(l.id)).length, 'el lienzo borrado');
    A.ir('laminas');
    await hasta(() => /sin unir/.test(tx('#lista')), 'la lámina sin unir');
    await toca(`[data-a=unirla][data-id="${l.id}"]`);
    await hasta(() => $('#rv') && colores($('#rv')) > 8, 'revisar sin microscopio');
    await toca('[data-ir=unir]');
    await hasta(() => $('#ab') && !$('#ab').disabled, 'la segunda unión', 60000);
    cierto((await Al.clavesTeselas(l.id)).every(k => k.startsWith(`${l.gen}/`)), 'quedaron cuadros de la unión anterior');
    cierto(sinCopiar(), 'con un lienzo nuevo, la copia anterior ya no está al día');
    await paso('unida otra vez');

    await Se.cerrar();
    await Se.quitarDelTodo(l);
    A.ir('laminas');
    cierto(!/Colon de la clase/.test(tx('#lista')), 'tenía que haberse ido');
    A.ir('ajustes');
    await hasta(() => $('#copiaF'), 'recuperar');
    await elegir('#copiaF', copia);
    await hasta(() => /Colon de la clase/.test(tx('#lista')), 'la lámina recuperada');
    await paso('recuperada');
    const otra = Se.L.find(o => o.nombre === 'Colon de la clase');
    await toca(`[data-a=ver][data-id="${otra.id}"]`);
    await hasta(() => $('#vc') && colores($('#vc')) > 8, 'la lámina recuperada en el visor');
    cierto(otra.notas[0].n === 'Glándula' && otra.apuntes === 'Mirar las criptas' && otra.n === fotos, 'llegó incompleta');
    await paso('visor de la recuperada');
    await Se.quitarDelTodo(otra);
    R.bien = true;
  } catch (e) {
    R.fallo = `${R.ahora ?? 'al empezar'} → ${e.message}`;
  } finally {
    URL.createObjectURL = crear;
    R.fin = true;
  }
  return R;
};
