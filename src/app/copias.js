/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Copias de seguridad en .zip, y cómo recuperarlas en este teléfono o en otro.
   Importa porque el navegador puede borrar lo guardado si falta espacio o si se borra su historial.

   Dos promesas:
   - Recuperar nunca borra lo que ya está en el teléfono, ni pone una foto encima de otra.
   - Una lámina dañada o incompleta no impide recuperar las demás, y siempre se dice qué pasó con cada una. */
Opitascopio.copias = (() => {
  const Se = Opitascopio.sesion, Al = Opitascopio.almacen, Z = Opitascopio.zip, Lu = Opitascopio.lugares;
  const { aj, guardarAj } = Opitascopio.app;
  // El 1 traía todas las fichas en un solo texto: se sigue pudiendo abrir. El 3 trae alguna lámina enderezada: una
  // versión que no las conoce movería el lienzo al unirla otra vez, y no lo anotado. Que diga que hay que actualizar
  const FORMATO = 2, CON_DERECHAS = 3;
  const DATOS = 'opitascopio.json';
  const FICHAS = 40; // fotos por cada texto: así una lámina de mil fotos no llena la memoria
  const PARTE = 1.5e9; // cuánto pesa como mucho cada .zip; más que esto no lo maneja un teléfono
  const POR_FOTO = 5e5; // más o menos, con su parte del lienzo unido
  const LISTAS = {
    Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array,
    Float32Array, Float64Array,
  };

  /* ---------- de datos a texto y al revés ---------- */

  function aBase64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(s);
  }

  /** El texto JSON no sabe guardar listas de números compactas ni infinitos: se marcan para rehacerlos. */
  function empacar(_, v) {
    if (ArrayBuffer.isView(v)) {
      const bytes = new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
      return { $lista: v.constructor.name, b64: aBase64(bytes) };
    }
    if (typeof v === 'number' && !Number.isFinite(v)) return { $numero: String(v) };
    return v;
  }

  function desempacar(_, v) {
    if (v && typeof v === 'object' && Object.hasOwn(v, '$numero')) return Number(v.$numero);
    if (!v || typeof v !== 'object' || !Object.hasOwn(v, '$lista')) return v;
    const Tipo = Object.hasOwn(LISTAS, v.$lista) ? LISTAS[v.$lista] : null;
    if (!Tipo) throw new Error('La copia tiene datos que no reconozco');
    return new Tipo(Uint8Array.from(atob(v.b64), c => c.charCodeAt(0)).buffer);
  }

  const rutaFoto = (l, n) => `fotos/${l.id}/${n}.jpg`;
  const rutaTesela = (l, k) => `lienzo/${l.id}/${k.replace(',', '_')}.png`;
  const rutaFichas = (l, n) => `fichas/${l.id}/${n}.json`;

  /* ---------- guardar ---------- */

  const tieneFotos = l => !l.demo && l.n > 0;
  /** Ya está en una copia anterior y no ha cambiado desde entonces. */
  const copiada = l => aj.copiadas?.[l.id] === l.toca;
  const conDetalles = L => {
    const ids = new Set(L.map(l => l.id));
    return Se.visibles().filter(l => tieneFotos(l) && (ids.has(l.id) || ids.has(l.padre)));
  };
  const pendientes = () => Se.visibles().filter(l => tieneFotos(l) && !copiada(l));

  /** cuales: láminas que se quieren copiar, con sus detalles; sin decirlo, todas. Devuelve una o varias
      partes, y cada parte se puede recuperar por separado. copiadas: qué láminas van en cada una. */
  async function crear({ cuales = null, avance = () => {} } = {}) {
    if (Se.S?.motor.fotos.length) await Se.guardar();
    const L = conDetalles(cuales ?? Se.visibles());
    if (!L.length) throw new Error('Todavía no tienes láminas propias');
    const partes = [], sinImagen = [], copiadas = [];
    let z = null, dentro = [], suyas = [], hechas = 0;
    const cerrar = async () => {
      if (!z) return;
      const datos = {
        formato: dentro.some(Lu.esDerecha) ? CON_DERECHAS : FORMATO,
        version: Opitascopio.creditos.version, cuando: Date.now(), laminas: dentro,
        ajustes: { perfil: aj.perfil, perfiles: aj.perfiles ?? null },
      };
      await z.agregar(DATOS, JSON.stringify(datos, empacar));
      partes.push(z.terminar());
      copiadas.push(suyas);
      z = null;
      dentro = [];
      suyas = [];
    };
    for (const l of L) {
      if (z && z.bytes + (l.n || 0) * POR_FOTO > PARTE) await cerrar();
      z ??= new Z.Escritor();
      const { ficha, faltan } = await meter(z, l);
      dentro.push(ficha);
      suyas.push([l.id, ficha.toca]);
      if (faltan) sinImagen.push({ nombre: l.nombre, faltan });
      avance(++hechas / L.length);
    }
    await cerrar();
    return { partes, laminas: L.length, sinImagen, copiadas };
  }

  /** Mete una lámina: sus fotos, lo que se sabe de cada una y su lienzo unido. */
  async function meter(z, l) {
    const abierta = Se.S?.l === l, copia = { ...Al.limpia(l) };
    await Al.completar(copia);
    const fotos = copia.motorD.fotos, ids = fotos.map(f => f.id);
    let faltan = 0;
    for (const n of ids) {
      const cuerpo = await Al.leerFoto(l.id, n);
      if (cuerpo) await z.agregar(rutaFoto(l, n), cuerpo);
      else faltan++;
    }
    for (let i = 0; i * FICHAS < fotos.length; i++) {
      await z.agregar(rutaFichas(l, i), JSON.stringify(fotos.slice(i * FICHAS, (i + 1) * FICHAS), empacar));
    }
    const teselas = [];
    for (const k of l.teselas ?? []) {
      const cuerpo = await Al.leerTesela(l.id, Se.claveCuadro(l.gen, 0, k));
      if (!cuerpo) continue;
      await z.agregar(rutaTesela(l, k), cuerpo);
      teselas.push(k);
    }
    const { gen, niveles, rev, ...resto } = copia; // cómo se guarda aquí dentro no le sirve a otro teléfono
    const ficha = {
      ...resto, teselas: teselas.length ? teselas : null,
      motorD: { ...copia.motorD, fotos: ids, grupos: Math.ceil(fotos.length / FICHAS) },
    };
    if (!abierta) Al.aligerar(copia);
    return { ficha, faltan };
  }

  /** Se llama cuando la copia ya se entregó. La app sabe que la preparó, no dónde quedó guardada. */
  function anotar(copiadas) {
    aj.copiadas = { ...aj.copiadas, ...Object.fromEntries(copiadas) };
    aj.ultimaCopia = Date.now();
    guardarAj();
  }

  /* ---------- abrir una copia ---------- */

  const numero = (v, si = 0) => (Number.isFinite(v) ? v : si);
  const ID = /^[\w-]{1,40}$/;

  /** El fichero pudo venir de cualquier parte: solo se acepta lo que tiene la forma esperada. */
  function sanear(l) {
    const ids = l?.motorD?.fotos;
    const bien = l && ID.test(l.id) && Number.isFinite(l.M) && Array.isArray(ids);
    if (!bien || !ids.every(f => Number.isInteger(f?.id ?? f))) throw new Error('Trae datos que no reconozco');
    if (!ids.length) throw new Error('No tiene fotos');
    const teselas = Array.isArray(l.teselas) ? l.teselas.filter(k => /^-?\d{1,5},-?\d{1,5}$/.test(k)) : null;
    const detalles = (Array.isArray(l.detalles) ? l.detalles : []).filter(d => ID.test(d?.lam)
      && [d.M, d.x, d.y, d.w, d.h].every(Number.isFinite));
    const punto = q => Number.isFinite(q?.x) && Number.isFinite(q.y);
    const notas = (Array.isArray(l.notas) ? l.notas : []).filter(q => typeof q?.n === 'string' && punto(q));
    const medidas = (Array.isArray(l.medidas) ? l.medidas : []).filter(m => punto(m?.[0]) && punto(m[1]));
    const { rev, gen, niveles, borrada, notasBorradas, derecha, lugares, ...resto } = l;
    return {
      ...resto, ...Lu.sanear(l), teselas, detalles, notas, medidas,
      padre: ID.test(l.padre ?? '') ? l.padre : undefined, demo: false,
      nombre: String(l.nombre ?? 'Lámina').slice(0, 60), tin: String(l.tin ?? 'Otra').slice(0, 30),
      apuntes: String(l.apuntes ?? '').slice(0, 2000),
      n: numero(l.n), fecha: numero(l.fecha, Date.now()), toca: numero(l.toca, Date.now()),
    };
  }

  async function abrir(fichero) {
    const dentro = await Z.abrir(fichero);
    if (!dentro.has(DATOS)) throw new Error('Este fichero no es una copia de Opitascopio');
    const datos = await texto(dentro, DATOS);
    if (datos.formato > CON_DERECHAS) throw new Error('La copia es de una versión más nueva: actualiza la app');
    if (!Array.isArray(datos.laminas)) throw new Error('La copia está dañada');
    return { dentro, datos };
  }
  const texto = async (dentro, ruta) => (
    JSON.parse(new TextDecoder().decode(await dentro.get(ruta)()), desempacar)
  );

  /** Lo que el motor sabe de cada foto: venía junto en las copias antiguas y por grupos en las nuevas. */
  async function fichasDe(l, dentro) {
    if (typeof l.motorD.fotos[0] === 'object') return l.motorD.fotos;
    const L = [];
    for (let i = 0; i < numero(l.motorD.grupos); i++) {
      if (dentro.has(rutaFichas(l, i))) L.push(...await texto(dentro, rutaFichas(l, i)));
    }
    return L.filter(f => Number.isInteger(f?.id) && Number.isFinite(f.gx) && Number.isFinite(f.gy));
  }

  /** Lee toda la copia sin guardar nada: para saber si sirve antes de borrar la app o cambiar de teléfono. */
  async function comprobar(fichero, avance = () => {}) {
    const { dentro, datos } = await abrir(fichero), malas = [];
    let hechos = 0, fotos = 0;
    for (const [nombre, leer] of dentro) {
      try {
        await leer();
        if (nombre.endsWith('.jpg')) fotos++;
      } catch {
        malas.push(nombre);
      }
      avance(++hechos / dentro.size);
    }
    const conFotos = datos.laminas.filter(l => l?.motorD?.fotos?.length);
    const nombres = conFotos.map(l => String(l.nombre).slice(0, 60));
    return { laminas: nombres, fotos, danados: malas.length, cuando: datos.cuando };
  }

  /* ---------- recuperar ---------- */

  /** Trae una lámina. destino: con qué nombre interno se guarda. Devuelve cuántas fotos faltaban. */
  async function traer(l, destino, dentro) {
    const sacar = async (ruta, type) => {
      const leer = dentro.get(ruta);
      return leer ? new Blob([await leer().catch(() => new Uint8Array())], { type }) : null;
    };
    const fichas = await fichasDe(l, dentro), buenas = [];
    for (const f of fichas) {
      const b = await sacar(rutaFoto(l, f.id), 'image/jpeg');
      if (!b?.size) continue;
      await Al.guardarFoto(destino, f.id, b);
      buenas.push(f);
    }
    if (!buenas.length) throw new Error('Faltan todas sus fotos');
    const teselas = [];
    for (const k of l.teselas ?? []) {
      const b = await sacar(rutaTesela(l, k), 'image/png');
      if (!b?.size) continue;
      await Al.guardarTesela(destino, k, b);
      teselas.push(k);
    }
    const { grupos, ligera, ...motorD } = l.motorD, completa = teselas.length === (l.teselas?.length ?? 0);
    const nueva = {
      ...l, id: destino, n: buenas.length, motorD: { ...motorD, fotos: buenas },
      teselas: completa && teselas.length ? teselas : null, lista: Boolean(l.lista && completa),
    };
    await Al.agregarLamina(nueva); // al final: solo existe si llegó, y nunca encima de otra
    if (!nueva.teselas && teselas.length) await Al.borrarTeselas(destino);
    Al.aligerar(nueva);
    Se.L.push(nueva);
    return l.motorD.fotos.length - buenas.length;
  }

  /** ¿Dónde se guarda? null si ya está aquí igual o más reciente. Si la de la copia trae otras fotos, se
      conservan las dos: mezclarlas podría poner mal una foto. */
  async function destinoDe(l) {
    if (!await Al.existe(l.id)) return l.id;
    const mia = Se.L.find(q => q.id === l.id);
    if (mia && (mia.toca || 0) >= l.toca) return null;
    const otro = `${l.id.slice(0, 30)}-${l.toca.toString(36)}`;
    return await Al.existe(otro) ? null : otro;
  }

  /** ¿Son las mismas fotos en el mismo lugar? Entonces solo pudo cambiar lo que escribió la persona. */
  async function mismasFotos(mia, l, dentro) {
    const mias = new Map((mia?.motorD?.fotos ?? []).map(f => [f.id, f]));
    if (!mia || mias.size !== l.motorD.fotos.length) return false;
    if (l.lista && !mia.lista && l.toca > (mia.toca || 0)) return false; // la copia trae además el lienzo unido
    const fotos = await fichasDe(l, dentro);
    return fotos.length === mias.size && fotos.every(f => {
      const m = mias.get(f.id);
      return m && Math.hypot(m.gx - f.gx, m.gy - f.gy) < 0.01;
    });
  }

  const juntarTexto = (a, b, entre) => {
    if (!a || b?.includes(a)) return b ?? '';
    return !b || a.includes(b) ? a : `${a}${entre}${b}`;
  };
  const nada = v => v == null || v === false || v.length === 0;
  const distinto = (a, b) => !(nada(a) && nada(b)) && JSON.stringify(a) !== JSON.stringify(b);

  const cerca = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < 1;
  const mismaMedida = (m, o) => cerca(m[0], o[0]) && cerca(m[1], o[1]);

  /** Suma lo que trae la copia a lo que hay aquí, sin quitar nada: etiquetas, medidas, apuntes y detalles. Del
      nombre, la tinción y si es favorita vale lo último que se puso. Devuelve si había algo que sumar. */
  async function sumarAnotado(mia, copia, cambios) {
    const a = Lu.entre(copia, mia); // si una está enderezada y la otra no, cada cosa va a su lugar en la de aquí
    const l = a ? { ...copia, ...Lu.mudarAnotado(copia, a) } : copia;
    const notas = [...(mia.notas ?? [])], medidas = [...(mia.medidas ?? [])], detalles = [...(mia.detalles ?? [])];
    for (const q of l.notas) {
      const i = notas.findIndex(o => o.n === q.n && cerca(o, q));
      if (i < 0) notas.push(q);
      else if (q.d) notas[i] = { ...notas[i], d: juntarTexto(notas[i].d, q.d, ' / ') };
    }
    for (const m of l.medidas) if (!medidas.some(o => mismaMedida(m, o))) medidas.push(m);
    for (const d of l.detalles.map(q => ({ ...q, lam: cambios.get(q.lam) ?? q.lam }))) {
      if (!detalles.some(q => q.lam === d.lam) && Se.L.some(q => q.id === d.lam)) detalles.push(d);
    }
    const ultimo = l.toca > (mia.toca || 0) ? { nombre: l.nombre, tin: l.tin, favorita: l.favorita } : {};
    const campos = { notas, medidas, detalles, apuntes: juntarTexto(mia.apuntes, l.apuntes, '\n\n'), ...ultimo };
    if (!Object.keys(campos).some(k => distinto(campos[k], mia[k]))) return false;
    await Al.cambiar(mia, campos);
    return true;
  }

  async function recuperar(fichero, avance = () => {}) {
    if (Se.falla) throw new Error('Primero hay que poder leer las láminas de este teléfono');
    const { dentro, datos } = await abrir(fichero);
    const r = { nuevas: 0, anotadas: 0, estaban: 0, incompletas: 0, danadas: [], sinEspacio: false };
    const cambios = new Map(), porSumar = [], enLaCopia = new Map(), llegaron = [];
    for (const [i, cruda] of datos.laminas.entries()) {
      avance(i / datos.laminas.length);
      let destino = null;
      try {
        const l = sanear(cruda), mia = Se.L.find(q => q.id === l.id);
        enLaCopia.set(l.id, l);
        if (await mismasFotos(mia, l, dentro)) {
          porSumar.push([mia, l]);
          continue;
        }
        destino = await destinoDe(l);
        if (!destino && mia?.borrada) {
          await Se.recuperar(mia);
          r.nuevas++;
          continue;
        }
        if (!destino) {
          r.estaban++;
          continue;
        }
        if (destino !== l.id) {
          cambios.set(l.id, destino);
          l.nombre = `${l.nombre.slice(0, 46)} (de la copia)`;
        }
        if (await traer(l, destino, dentro)) r.incompletas++;
        llegaron.push(destino);
        r.nuevas++;
      } catch (e) {
        const quedo = !destino || await Al.existe(destino).catch(() => true);
        if (!quedo) await Al.borrarLamina(destino).catch(() => {}); // solo lo que se alcanzó a traer de esta
        if (e?.name === 'QuotaExceededError') {
          r.sinEspacio = true;
          break;
        }
        // una lámina que se empezó y quedó sin ninguna foto no es una pérdida: no hay nada que avisar
        if (cruda?.motorD?.fotos?.length) r.danadas.push(String(cruda.nombre ?? 'Sin nombre').slice(0, 60));
      }
    }
    await reenlazar(cambios);
    await ubicarHijas(llegaron, enLaCopia);
    for (const [mia, l] of porSumar) { // al final, cuando ya llegaron sus detalles
      const vuelve = Boolean(mia.borrada); // quien recupera una copia la quiere de vuelta
      if (vuelve) await Se.recuperar(mia);
      const algo = await sumarAnotado(mia, l, cambios);
      r[vuelve ? 'nuevas' : algo ? 'anotadas' : 'estaban']++;
    }
    if (datos.ajustes?.perfiles && !aj.perfiles) {
      aj.perfiles = datos.ajustes.perfiles;
      aj.perfil = datos.ajustes.perfil ?? aj.perfil;
      guardarAj();
    }
    Se.L.sort((a, b) => (b.toca || 0) - (a.toca || 0));
    return r;
  }

  /** Un detalle recuerda en qué punto de su lámina se pidió. Si llegó en la copia y su lámina ya estaba aquí, puede
      que una de las dos esté enderezada y la otra no: el punto se lleva a la forma de la de aquí. */
  async function ubicarHijas(llegaron, enLaCopia) {
    for (const h of Se.L.filter(q => llegaron.includes(q.id) && q.punto && enLaCopia.has(q.padre))) {
      const aqui = Se.L.find(q => q.id === h.padre), a = aqui && Lu.entre(enLaCopia.get(h.padre), aqui);
      if (!a) continue;
      const [x, y] = a(h.punto.x, h.punto.y);
      await Al.cambiar(h, { punto: { ...h.punto, x, y } });
    }
  }

  /** Las que entraron con otro nombre interno siguen unidas a sus detalles. */
  async function reenlazar(cambios) {
    if (!cambios.size) return;
    for (const l of Se.L.filter(q => [...cambios.values()].includes(q.id))) {
      const detalles = (l.detalles ?? []).map(d => ({ ...d, lam: cambios.get(d.lam) ?? d.lam }));
      await Al.cambiar(l, { detalles, padre: cambios.get(l.padre) ?? l.padre });
    }
  }

  return { crear, anotar, pendientes, comprobar, recuperar, empacar, desempacar };
})();
