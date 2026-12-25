/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Guardado en el teléfono con IndexedDB. Tres reglas:
   1. Cada foto se escribe una sola vez, junto con la ficha de su lámina: queda completa o no queda.
   2. Lo que se escribe por cada foto pesa lo mismo con diez que con mil.
   3. Si otra ventana guardó algo más nuevo, no se pisa.

   Cómo queda guardado, en la misma base de siempre:
   - laminas: una ficha ligera por lámina, con la posición de sus fotos.
   - fotos: [lámina, número] la imagen; [lámina, 'f', número] lo que el motor sabe de ella;
     [lámina, 'mini'] la miniatura.
   - teselas: [lámina, clave] los cuadros del lienzo unido. */
Opitascopio.almacen = (() => {
  const TABLAS = ['laminas', 'fotos', 'teselas'];
  /** Lo que se puede cambiar desde la lista o el visor. Quien escanea en otra ventana lo respeta. */
  const PROPIOS = ['nombre', 'tin', 'notas', 'detalles', 'borrada', 'favorita', 'apuntes', 'medidas'];
  /** Los que están en un lugar del lienzo: si cambia de forma, dejan de señalar lo mismo. */
  const EN_EL_LIENZO = ['notas', 'medidas', 'detalles'];
  const ESPERA = 2500, TOPE = 12000;
  const BASE = Opitascopio.baseDePrueba ?? 'opitascopio'; // las pruebas usan otra: no tocan las láminas

  let db = null, modo = 'memoria', motivo = '';
  const mem = { laminas: new Map(), fotos: new Map(), teselas: new Map() };
  const escritas = new WeakMap(); // por lámina: qué se guardó de cada foto, para no repetirlo

  class OtraVentana extends Error {
    constructor(texto = 'Esta lámina se está usando en otra ventana') {
      super(texto);
      this.name = 'OtraVentana';
    }
  }

  /* ---------- abrir ---------- */

  function conectar() {
    return new Promise((ok, mal) => {
      const r = indexedDB.open(BASE, 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore('laminas', { keyPath: 'id' });
        r.result.createObjectStore('fotos');
        r.result.createObjectStore('teselas');
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => mal(r.error);
    });
  }

  function usar(base) {
    db = base;
    modo = 'disco';
    motivo = '';
    base.onclose = () => { if (db === base) db = null; }; // el teléfono la cerró: se vuelve a abrir al usarla
    base.onversionchange = () => {
      base.close();
      if (db === base) db = null;
    };
  }

  /** Safari a veces deja la primera petición sin contestar: si tarda, se hace otra y vale la que llegue
      antes. */
  function primeraQueAbra() {
    return new Promise((ok, mal) => {
      let decidido = false, pedidas = 0, fallidas = 0;
      const recibir = base => {
        if (decidido) return base.close();
        decidido = true;
        return ok(base);
      };
      const fallar = e => {
        if (++fallidas < pedidas || decidido) return;
        decidido = true;
        mal(e);
      };
      const pedir = () => {
        if (decidido) return;
        pedidas++;
        conectar().then(recibir, fallar);
      };
      pedir();
      setTimeout(pedir, ESPERA);
      setTimeout(() => {
        if (!decidido) mal(new Error('tarda'));
        decidido = true;
      }, TOPE);
    });
  }

  /** alTardar: se llama si pasan unos segundos sin respuesta. Solo se trabaja en memoria si de verdad no
      abre: empezar en memoria y pasar después al disco haría perder fotos. */
  async function abrir({ alTardar } = {}) {
    const reloj = setTimeout(() => alTardar?.(), ESPERA);
    try {
      usar(await primeraQueAbra());
      pedirProteccion();
    } catch (e) {
      motivo = e?.message === 'tarda' ? 'tarda' : 'bloqueado';
    }
    clearTimeout(reloj);
    return modo;
  }

  /* ---------- transacciones ---------- */

  function promesa(r) {
    const p = new Promise((ok, mal) => {
      r.onsuccess = () => ok(r.result);
      r.onerror = () => mal(r.error);
    });
    p.catch(() => {}); // si otra parte falla, se deshacen todas: el aviso es uno solo, el de la transacción
    return p;
  }
  /** Todas las claves que empiezan igual. */
  const rango = inicio => IDBKeyRange.bound(inicio, [...inicio, []]);

  class EnDisco {
    constructor(tabla) { this.t = tabla; }
    leer(k) { return promesa(this.t.get(k)); }
    poner(v, k) { return promesa(k === undefined ? this.t.put(v) : this.t.put(v, k)); }
    agregar(v) { return promesa(this.t.add(v)); }
    quitar(k) { return promesa(this.t.delete(k)); }
    quitarDe(inicio) { return promesa(this.t.delete(rango(inicio))); }
    todos(inicio) { return promesa(this.t.getAll(inicio && rango(inicio))); }
    claves(inicio) { return promesa(this.t.getAllKeys(inicio && rango(inicio))); }
  }

  /** Lo mismo en memoria, para navegadores que no dejan guardar. */
  class EnMemoria {
    constructor(tabla) { this.t = tabla; }
    nombre(k) { return typeof k === 'string' ? k : JSON.stringify(k); }
    empiezan(inicio) {
      const p = inicio ? JSON.stringify(inicio).slice(0, -1) + ',' : '';
      return [...this.t.keys()].filter(k => k.startsWith(p));
    }
    async leer(k) { return this.t.get(this.nombre(k)); }
    async poner(v, k = v.id) { this.t.set(this.nombre(k), v); }
    async agregar(v) {
      if (this.t.has(v.id)) throw new DOMException('Ya existe', 'ConstraintError');
      this.t.set(v.id, v);
    }
    async quitar(k) { this.t.delete(this.nombre(k)); }
    async quitarDe(inicio) { for (const k of this.empiezan(inicio)) this.t.delete(k); }
    async todos(inicio) { return this.empiezan(inicio).map(k => this.t.get(k)); }
    async claves(inicio) { return this.empiezan(inicio).map(k => (inicio ? JSON.parse(k) : k)); }
  }

  const seCorto = e => (
    ['InvalidStateError', 'UnknownError'].includes(e?.name) || /connection|lost/i.test(e?.message ?? '')
  );

  /** hacer recibe las tablas y puede esperar lo que lea de ellas. Si algo falla, no queda nada a medias. */
  async function transaccion(tablas, tipo, hacer, { firme = false } = {}) {
    if (modo === 'memoria') return hacer(Object.fromEntries(tablas.map(t => [t, new EnMemoria(mem[t])])));
    for (let intento = 0; ; intento++) {
      try {
        if (!db) usar(await conectar());
        return await enDisco(tablas, tipo, hacer, firme);
      } catch (e) {
        if (intento || !seCorto(e)) throw e;
        db = null; // en iPhone la conexión a veces se cae: se abre otra y se repite
      }
    }
  }

  function enDisco(tablas, tipo, hacer, firme) {
    return new Promise((ok, mal) => {
      const tx = db.transaction(tablas, tipo, firme ? { durability: 'strict' } : undefined);
      let salida, fallo = null;
      tx.oncomplete = () => ok(salida);
      tx.onabort = () => mal(fallo ?? tx.error ?? new Error('No se pudo guardar'));
      const caja = Object.fromEntries(tablas.map(t => [t, new EnDisco(tx.objectStore(t))]));
      Promise.resolve(hacer(caja)).then(v => { salida = v; }, e => {
        fallo = e;
        try {
          tx.abort();
        } catch { /* ya se había deshecho sola */ }
      });
    });
  }

  function comprobarLleno() {
    if (Opitascopio.almacen.simularLleno) throw new DOMException('Sin espacio', 'QuotaExceededError');
  }

  /** Las escrituras de una misma lámina van de una en una: así la revisión siempre cuadra. */
  const filas = new Map();
  function enFila(id, hacer) {
    const turno = (filas.get(id) ?? Promise.resolve()).catch(() => {}).then(hacer);
    const limpio = turno.catch(() => {}).then(() => { if (filas.get(id) === limpio) filas.delete(id); });
    filas.set(id, limpio);
    return turno;
  }

  /* ---------- la ficha de una lámina ---------- */

  /** Datos de la lámina sin lo que no se puede guardar, ni lo que la persona borró. */
  function limpia(l) {
    const { S, vivo, mini, incompletas, notasBorradas, ...r } = l;
    if (r.detalles) r.detalles = r.detalles.map(({ cv, ...d }) => d);
    return r;
  }

  /** Las posiciones de todas las fotos en listas compactas: 24 bytes por foto en vez de 36 000. */
  function compactar(fotos) {
    const n = fotos.length, ids = new Int32Array(n), islas = new Int32Array(n), pos = new Float64Array(n * 2);
    for (let i = 0; i < n; i++) {
      const f = fotos[i];
      ids[i] = f.id;
      islas[i] = f.isla;
      pos[i * 2] = f.gx;
      pos[i * 2 + 1] = f.gy;
    }
    return { ids, islas, pos };
  }

  const expandir = ({ ids, islas, pos }) => (
    Array.from(ids, (id, i) => ({ id, isla: islas[i], gx: pos[i * 2], gy: pos[i * 2 + 1] }))
  );

  function ficha(l) {
    const r = limpia(l);
    if (!r.motorD?.fotos) return r;
    const { ligera, ...m } = r.motorD;
    r.motorD = { ...m, v: 2, fotos: compactar(m.fotos) };
    return r;
  }

  function aMemoria(r) {
    if (!r?.motorD || Array.isArray(r.motorD.fotos)) return r;
    return { ...r, motorD: { ...r.motorD, fotos: expandir(r.motorD.fotos), ligera: true } };
  }

  const LO_QUE_CAMBIA = ['tej', 'g128', 'gc', 'x0', 'mini'];
  /** ¿Cambió algo de lo que se guarda con la foto? La posición va aparte, en la ficha de la lámina. */
  function cambiaron(l) {
    if (!l.motorD?.fotos || l.motorD.ligera) return [];
    let suyas = escritas.get(l);
    if (!suyas) escritas.set(l, suyas = new Map());
    return l.motorD.fotos.filter(f => {
      const a = suyas.get(f.id);
      return !a || a.n !== f.uniones.length || LO_QUE_CAMBIA.some(k => a[k] !== f[k]);
    });
  }
  const marcaDe = f => ({ n: f.uniones.length, ...Object.fromEntries(LO_QUE_CAMBIA.map(k => [k, f[k]])) });
  function anotarEscritas(l, fotos, marcas = fotos.map(marcaDe)) {
    const suyas = escritas.get(l);
    fotos.forEach((f, i) => suyas?.set(f.id, marcas[i]));
  }

  const sinLugar = ({ gx, gy, isla, ...f }) => f;

  /** Lo que se va a escribir, después de comprobar que nadie más la cambió. */
  async function revisar(t, l, r) {
    const antes = await t.laminas.leer(l.id), rev = (l.rev ?? 0) + 1;
    if ((antes?.rev ?? 0) >= rev) throw new OtraVentana();
    if (!antes && l.rev) throw new OtraVentana('Esta lámina se borró en otra ventana');
    for (const k of PROPIOS) if (antes && k in antes) r[k] = antes[k];
    return { ...r, rev };
  }
  function adoptar(l, r) {
    l.rev = r.rev;
    for (const k of PROPIOS) if (k in r) l[k] = r[k];
  }

  /** Guarda la lámina y, si se da, una foto recién tomada: todo junto. foto: { n, bytes }.
      preparar: se llama justo antes, cuando ya le toca el turno, para escribir lo más reciente. */
  function guardarLamina(l, { foto = null, preparar = null } = {}) {
    return enFila(l.id, async () => {
      preparar?.();
      comprobarLleno();
      const r = ficha(l), fotos = cambiaron(l);
      const marcas = fotos.map(marcaDe); // lo que cambie mientras se escribe irá en la próxima vez
      const escrita = await transaccion(['laminas', 'fotos'], 'readwrite', async t => {
        const nueva = await revisar(t, l, r);
        const tareas = fotos.map(f => t.fotos.poner(sinLugar(f), [l.id, 'f', f.id]));
        if (foto) tareas.push(t.fotos.poner(foto.bytes, [l.id, foto.n]));
        tareas.push(t.laminas.poner(nueva));
        await Promise.all(tareas);
        return nueva;
      });
      adoptar(l, escrita);
      if (fotos.length) anotarEscritas(l, fotos, marcas);
    });
  }

  /** Cambia solo unos campos (nombre, etiquetas…) sin tocar lo demás, aunque otra ventana esté escaneando. Lo que
      cambia la persona cuenta como nuevo para la copia de seguridad. */
  function cambiar(l, cuales) {
    const campos = PROPIOS.some(k => k in cuales) ? { toca: Date.now(), ...cuales } : cuales, { gen } = l;
    const conLugar = EN_EL_LIENZO.some(k => k in cuales);
    Object.assign(l, campos);
    return enFila(l.id, async () => {
      comprobarLleno();
      const nuevos = limpia({ ...campos });
      await transaccion(['laminas'], 'readwrite', async t => {
        const r = await t.laminas.leer(l.id);
        if (!r) return; // si todavía no tiene fotos no está en el disco: se guardará con la primera
        if (conLugar && (r.derecha || l.derecha) && r.gen !== gen) { // estos lugares son del lienzo anterior
          throw new OtraVentana('Esta lámina cambió en otra ventana: cierra esta y sigue en la otra');
        }
        await t.laminas.poner({ ...r, ...nuevos });
      });
    });
  }

  /** Guarda una lámina que llega de fuera. Falla si ya había una con el mismo origen: nunca la pisa. */
  async function agregarLamina(l) {
    comprobarLleno();
    await transaccion(['laminas', 'fotos'], 'readwrite', async t => {
      await t.laminas.agregar({ ...ficha(l), rev: l.rev ?? 1 });
      if (l.motorD.ligera) return;
      await Promise.all(l.motorD.fotos.map(f => t.fotos.poner(sinLugar(f), [l.id, 'f', f.id])));
    });
    l.rev ??= 1; // la misma que quedó escrita: si no, la primera foto nueva parecería venir de otra ventana
  }

  const existe = id => transaccion(['laminas'], 'readonly', async t => Boolean(await t.laminas.leer(id)));

  /** Lo que se muestra de cada foto (nitidez, uniones, avisos), sin las imágenes que solo usa el motor. */
  async function resumen(l) {
    if (!l.motorD?.ligera) return l.motorD?.fotos ?? [];
    const suyas = await transaccion(['fotos'], 'readonly', async t => {
      const por = new Map();
      for (const f of await t.fotos.todos([l.id, 'f'])) {
        const { g128, gc, blq, tej, mini, ...resto } = f;
        por.set(f.id, resto);
      }
      return por;
    });
    return l.motorD.fotos.map(f => ({ uniones: [], nz: [], ...suyas.get(f.id), ...f }));
  }

  /** Trae lo que el motor sabe de cada foto. Las láminas en la lista solo tienen la posición. */
  async function completar(l) {
    if (!l.motorD?.ligera) return l;
    const suyas = await transaccion(['fotos'], 'readonly', t => t.fotos.todos([l.id, 'f']));
    const por = new Map(suyas.map(f => [f.id, f]));
    // si falta la ficha de alguna, no se puede colocar con seguridad: se deja fuera y se avisa
    const fotos = l.motorD.fotos.filter(f => por.has(f.id)).map(f => ({ ...por.get(f.id), ...f }));
    l.incompletas = l.motorD.fotos.length - fotos.length;
    const { ligera, ...m } = l.motorD;
    l.motorD = { ...m, fotos };
    escritas.set(l, new Map());
    anotarEscritas(l, fotos);
    return l;
  }

  /** Suelta lo pesado de la memoria cuando la lámina se cierra. En el disco sigue todo. */
  function aligerar(l) {
    if (modo !== 'disco' || !l.motorD?.fotos || l.motorD.ligera) return;
    l.motorD = { ...l.motorD, fotos: expandir(compactar(l.motorD.fotos)), ligera: true };
    escritas.delete(l);
  }

  /** Todas las fichas. Las guardadas por versiones anteriores se pasan a la forma nueva, una por una. */
  async function todas() {
    const claves = await transaccion(['laminas'], 'readonly', t => t.laminas.claves()), L = [];
    for (const id of claves) {
      const r = await transaccion(['laminas'], 'readonly', t => t.laminas.leer(id));
      if (!r) continue;
      if (modo === 'disco' && Array.isArray(r.motorD?.fotos)) L.push(await modernizar(r));
      else L.push(aMemoria(r));
    }
    return L;
  }

  async function modernizar(r) {
    const nueva = { ...ficha(r), rev: r.rev ?? 0 };
    try {
      await transaccion(['laminas', 'fotos'], 'readwrite', async t => {
        await Promise.all(r.motorD.fotos.map(f => t.fotos.poner(sinLugar(f), [r.id, 'f', f.id])));
        await t.laminas.poner(nueva);
      });
      return aMemoria(nueva);
    } catch {
      return r; // sin espacio para el cambio: sigue sirviendo como estaba
    }
  }

  /* ---------- fotos, miniatura y lienzo unido ---------- */

  const blob = (b, type) => (b ? new Blob([b], { type }) : null);
  const leerDe = (tabla, k) => transaccion([tabla], 'readonly', t => t[tabla].leer(k));
  const ponerEn = (tabla, v, k) => {
    comprobarLleno();
    return transaccion([tabla], 'readwrite', t => t[tabla].poner(v, k));
  };

  const guardarFoto = async (id, n, b) => ponerEn('fotos', await b.arrayBuffer(), [id, n]);
  const leerFoto = async (id, n) => blob(await leerDe('fotos', [id, n]), 'image/jpeg');
  const borrarFoto = (id, n) => transaccion(['fotos'], 'readwrite', async t => {
    await t.fotos.quitar([id, n]);
    await t.fotos.quitar([id, 'f', n]);
  });

  const guardarMini = async (id, b) => ponerEn('fotos', await b.arrayBuffer(), [id, 'mini']);
  const leerMini = async id => blob(await leerDe('fotos', [id, 'mini']), 'image/jpeg');

  /** Números de las fotos cuya imagen está de verdad en el disco. No lee ninguna imagen. */
  const fotosGuardadas = async id => {
    const claves = await transaccion(['fotos'], 'readonly', t => t.fotos.claves([id]));
    return new Set(claves.filter(k => k.length === 2 && typeof k[1] === 'number').map(k => k[1]));
  };

  /** Quita del disco las fotos que ya no están en la lámina: las que se repitieron o se deshicieron. */
  async function soltarFotos(id, vivas) {
    const sobran = [...await fotosGuardadas(id)].filter(n => !vivas.has(n));
    for (const n of sobran) await borrarFoto(id, n);
    return sobran.length;
  }

  const guardarTesela = async (id, k, b) => ponerEn('teselas', await b.arrayBuffer(), [id, k]);
  const leerTesela = async (id, k) => blob(await leerDe('teselas', [id, k]), 'image/png');
  const clavesTeselas = async id => (
    (await transaccion(['teselas'], 'readonly', t => t.teselas.claves([id]))).map(k => k[1])
  );
  /** Borra los cuadros del lienzo que cumplan la condición. */
  async function borrarTeselas(id, cuales = () => true) {
    const claves = (await clavesTeselas(id)).filter(cuales);
    await transaccion(['teselas'], 'readwrite', t => Promise.all(claves.map(k => t.teselas.quitar([id, k]))));
  }

  /** La lámina pasa a mostrar un lienzo nuevo. Es el momento delicado: se pide que quede escrito de
      verdad. */
  function cambiarLienzo(l, campos, mudar = null) {
    return enFila(l.id, async () => {
      comprobarLleno();
      const r = ficha({ ...l, ...campos });
      const escrita = await transaccion(['laminas'], 'readwrite', async t => {
        const nueva = await revisar(t, l, r);
        if (mudar) Object.assign(nueva, mudar(nueva)); // sobre lo que hay escrito: pudo anotarse en otra ventana
        await t.laminas.poner(nueva);
        return nueva;
      }, { firme: true });
      Object.assign(l, campos);
      adoptar(l, escrita);
    });
  }

  const borrarLamina = id => enFila(id, () => transaccion(TABLAS, 'readwrite', async t => {
    await t.laminas.quitar(id);
    await t.fotos.quitarDe([id]);
    await t.teselas.quitarDe([id]);
  }));

  /* ---------- el espacio del teléfono ---------- */

  /** null si el navegador no sabe decirlo (iPhone con iOS 16). */
  async function espacio() {
    try {
      const e = await navigator.storage.estimate();
      return { usado: e.usage || 0, libre: Math.max(0, (e.quota || 0) - (e.usage || 0)) };
    } catch {
      return null;
    }
  }

  /** ¿Prometió el navegador no borrar las láminas por su cuenta? null si no se sabe. */
  const protegido = async () => navigator.storage?.persisted?.().catch(() => null) ?? null;
  const pedirProteccion = async () => navigator.storage?.persist?.().catch(() => false) ?? false;

  return {
    abrir, limpia, guardarLamina, cambiar, agregarLamina, existe, completar, resumen, aligerar, todas,
    borrarLamina,
    guardarFoto, leerFoto, borrarFoto, fotosGuardadas, soltarFotos, guardarMini, leerMini,
    guardarTesela, leerTesela, clavesTeselas, borrarTeselas, cambiarLienzo,
    espacio, protegido, pedirProteccion, OtraVentana,
    get modo() { return modo; }, get motivo() { return motivo; }, simularLleno: false,
  };
})();
