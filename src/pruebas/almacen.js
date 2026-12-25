/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Pruebas del guardado en un navegador de verdad. Se abren con almacen.html y dejan el resultado en
   RESULTADO. */
(async () => {
  const Al = Opitascopio.almacen, Se = Opitascopio.sesion, Co = Opitascopio.copias, { aj } = Opitascopio.app;
  const hechas = [];
  const decir = t => { document.getElementById('salida').textContent += `${t}\n`; };
  const cierto = (v, que) => { if (!v) throw new Error(que); };
  const igual = (a, b, que) => cierto(iguales(a, b), `${que}: ${corto(a)} no es ${corto(b)}`);
  const corto = v => (JSON.stringify(v) ?? String(v)).slice(0, 120);

  /** Compara cualquier dato, también listas de números, valor por valor. */
  function iguales(a, b) {
    if (Object.is(a, b)) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
    if (a.constructor !== b.constructor) return false;
    const ka = Object.keys(a).filter(k => a[k] !== undefined);
    const kb = Object.keys(b).filter(k => b[k] !== undefined);
    return ka.length === kb.length && ka.every(k => iguales(a[k], b[k]));
  }
  const falla = async (hacer, como, que) => {
    try {
      await hacer();
    } catch (e) {
      cierto(como.test(`${e.name} ${e.message}`), `${que}: falló por otra cosa, ${e.name} ${e.message}`);
      return;
    }
    throw new Error(`${que}: tenía que fallar`);
  };

  /* ---------- con qué se prueba ---------- */

  let s = 5;
  const azar = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  const lista = (Tipo, n, tope = 255) => Tipo.from({ length: n }, () => azar() * tope);
  const crearFoto = (id, mas = {}) => ({
    id, isla: 1, gx: 420 * id + azar(), gy: azar() * 90, ang: azar() / 90, esc: azar() / 90, conf: azar(), mala: false,
    nz: [0.7, null, 0.8, 0.9, 0.6, null, 0.8, 0.7, 0.9], nd: [], planos: false, aceptada: false, gan: 1, t: 1700000000000 + id,
    tej: lista(Uint8Array, 256, 2), blq: { m: lista(Float32Array, 768), t: lista(Float32Array, 256, 1) },
    g128: lista(Uint8Array, 16384), gc: lista(Uint8Array, 16384), forma: [-0.02, 0.05, -0.003], fija: null, brillo: 120,
    uniones: id > 1 ? [{ con: id - 1, dx: 420.123456789, dy: -1.5, w: 0.8, v: 0.91 }] : [], movidas: [], ...mas,
  });
  const motorDe = fotos => ({
    v: 1, M: 10, forma: [-0.02, 0.05, -0.003], upp: 2, guiado: true, islas: { 1: { ox: 420, oy: 40 } }, omitidos: [],
    limites: {}, sig: fotos.length + 1, vs: [0.9], ref: 0.75, fondo: null, fotos,
  });
  const jpeg = n => new Blob([lista(Uint8Array, 900 + n)], { type: 'image/jpeg' });

  let cuantas = 0;
  async function crearLamina(n = 3, mas = {}) {
    const l = {
      id: `prueba${++cuantas}`, nombre: `Lámina ${cuantas}`, tin: 'H&E', M: 10, fecha: 1, toca: Date.now(), lista: false,
      notas: [], detalles: [], real: true, simD: { real: true }, n, ...mas,
    };
    const fotos = Array.from({ length: n }, (_, i) => crearFoto(i + 1));
    l.motorD = motorDe([]);
    for (const f of fotos) {
      l.motorD = { ...l.motorD, fotos: [...l.motorD.fotos, f] };
      await Al.guardarLamina(l, { foto: { n: f.id, bytes: await jpeg(f.id).arrayBuffer() } });
    }
    Se.L.push(l);
    return l;
  }
  const deDisco = async id => (await Al.todas()).find(l => l.id === id);
  const directo = (tabla, tipo, hacer) => new Promise((ok, mal) => {
    const r = indexedDB.open(Opitascopio.baseDePrueba, 1);
    r.onerror = () => mal(r.error);
    r.onsuccess = () => {
      const tx = r.result.transaction(tabla, tipo), q = hacer(tx.objectStore(tabla));
      tx.oncomplete = () => {
        r.result.close();
        ok(q?.result);
      };
      tx.onabort = () => mal(tx.error);
    };
  });
  const quieta = l => Se.fuenteQuieta(l);

  /* ---------- las pruebas ---------- */

  const PRUEBAS = {
    'cada foto vuelve del disco exactamente igual': async () => {
      const l = await crearLamina(5), antes = structuredClone(l.motorD.fotos), otra = await deDisco(l.id);
      cierto(otra.motorD.ligera, 'la lista solo debe traer lo ligero');
      cierto(!otra.motorD.fotos[0].g128, 'la lista no debe traer las imágenes del motor');
      await Al.completar(otra);
      igual(otra.motorD.fotos.map(f => Object.fromEntries(Object.entries(f).sort())),
        antes.map(f => Object.fromEntries(Object.entries(f).sort())), 'fotos');
    },

    'por cada foto se escribe lo mismo con cien que con dos': async () => {
      const pesar = v => (ArrayBuffer.isView(v) || v instanceof ArrayBuffer ? v.byteLength
        : v && typeof v === 'object' ? Object.values(v).reduce((t, q) => t + pesar(q), 0) : 8);
      const poner = IDBObjectStore.prototype.put, pesos = [];
      let suma = 0;
      IDBObjectStore.prototype.put = function (v, k) {
        suma += pesar(v);
        return k === undefined ? poner.call(this, v) : poner.call(this, v, k);
      };
      try {
        const l = await crearLamina(1);
        for (let i = 2; i <= 100; i++) {
          l.motorD = { ...l.motorD, fotos: [...l.motorD.fotos, crearFoto(i)] };
          suma = 0;
          await Al.guardarLamina(l, { foto: { n: i, bytes: new ArrayBuffer(1000) } });
          pesos.push(suma);
        }
      } finally {
        IDBObjectStore.prototype.put = poner;
      }
      cierto(pesos.at(-1) < pesos[0] * 1.1, `la foto 100 escribió ${pesos.at(-1)} y la segunda ${pesos[0]}`);
    },

    'si el guardado se corta, no queda nada a medias': async () => {
      const l = await crearLamina(2), nueva = crearFoto(3);
      l.motorD = { ...l.motorD, fotos: [...l.motorD.fotos, nueva], malo: () => {} }; // una función no se puede guardar
      await falla(() => Al.guardarLamina(l, { foto: { n: 3, bytes: new ArrayBuffer(10) } }), /DataCloneError/, 'guardar');
      const hay = await Al.fotosGuardadas(l.id), d = await deDisco(l.id);
      igual([...hay], [1, 2], 'imágenes en el disco');
      igual(d.motorD.fotos.map(f => f.id), [1, 2], 'fotos en la ficha');
      delete l.motorD.malo;
      await Al.guardarLamina(l, { foto: { n: 3, bytes: new ArrayBuffer(10) } });
      igual((await deDisco(l.id)).motorD.fotos.map(f => f.id), [1, 2, 3], 'al repetir');
    },

    'una lámina de una versión anterior se abre completa y se moderniza sola': async () => {
      const fotos = [1, 2, 3].map(i => crearFoto(i)), id = 'antigua';
      const l = { id, nombre: 'De antes', tin: 'PAS', M: 20, n: 3, lista: true, toca: 5, motorD: motorDe(fotos), notas: [] };
      await directo('laminas', 'readwrite', t => t.put(l));
      for (const f of fotos) await directo('fotos', 'readwrite', t => t.put(new ArrayBuffer(50 + f.id), [id, f.id]));
      const d = await deDisco(id), cruda = await directo('laminas', 'readonly', t => t.get(id));
      cierto(cruda.motorD.fotos.pos instanceof Float64Array, 'tenía que quedar en la forma nueva');
      igual([d.nombre, d.tin, d.lista, d.n], ['De antes', 'PAS', true, 3], 'datos');
      await Al.completar(d);
      for (const [i, f] of fotos.entries()) for (const k of Object.keys(f)) igual(d.motorD.fotos[i][k], f[k], `foto ${f.id}, ${k}`);
      const S = await Se.abrir(d, quieta(d));
      igual(S.motor.fotos.map(f => f.id), [1, 2, 3], 'en el motor');
      await Se.cerrar();
    },

    'dos ventanas no se pisan': async () => {
      const a = await crearLamina(2), b = await deDisco(a.id); // la segunda ventana la abrió cuando tenía dos fotos
      a.motorD = { ...a.motorD, fotos: [...a.motorD.fotos, crearFoto(3), crearFoto(4)] };
      await Al.guardarLamina(a);
      await Al.completar(b);
      await falla(() => Al.guardarLamina(b), /OtraVentana/, 'escribir encima de algo más nuevo');
      igual((await deDisco(a.id)).motorD.fotos.length, 4, 'fotos que quedan');
      await Al.cambiar(b, { nombre: 'Con otro nombre', notas: [{ x: 1, y: 2, n: 'Glomérulo' }] });
      await Al.guardarLamina(a); // la primera sigue escaneando
      const d = await deDisco(a.id);
      igual([d.nombre, d.notas[0].n, d.motorD.fotos.length], ['Con otro nombre', 'Glomérulo', 4], 'las dos cosas');
      igual(a.nombre, 'Con otro nombre', 'la primera ventana se entera');
    },

    'si otra ventana la borró, no revive a medias': async () => {
      const a = await crearLamina(2);
      await Al.borrarLamina(a.id);
      await falla(() => Al.guardarLamina(a), /OtraVentana.*borró/, 'guardar una borrada');
      cierto(!await deDisco(a.id), 'no debía volver');
    },

    'sin espacio, la foto no se pierde y se guarda después': async () => {
      const l = await crearLamina(2), S = await Se.abrir(l, quieta(l)), cv = document.createElement('canvas');
      cv.width = cv.height = 640;
      cv.getContext('2d').fillRect(0, 0, 640, 640);
      const f = crearFoto(3);
      S.motor.fotos.push(f);
      Al.simularLleno = true;
      const r = await Se.guardarFoto(f, cv, S);
      igual([r.ok, r.motivo], [false, 'lleno'], 'el motivo');
      cierto(S.sinGuardar.has(3) && S.motor.fotos.includes(f), 'la foto tenía que seguir en la memoria');
      Al.simularLleno = false;
      await Se.guardar(S); // guardar otra cosa no debe nombrar una foto cuya imagen no está
      igual((await deDisco(l.id)).motorD.fotos.map(q => q.id), [1, 2], 'en el disco, antes de reintentar');
      igual(await Se.reintentar(S), { ok: true }, 'reintentar');
      igual((await deDisco(l.id)).motorD.fotos.map(q => q.id), [1, 2, 3], 'en el disco, después');
      cierto((await Al.leerFoto(l.id, 3)).size > 500, 'la imagen tenía que estar');
      await Se.cerrar();
    },

    'si falta la imagen de una foto, se nota al abrir': async () => {
      const l = await crearLamina(4);
      await directo('fotos', 'readwrite', t => t.delete([l.id, 3]));
      const S = await Se.abrir(l, quieta(l));
      igual([S.perdidas, S.motor.fotos.map(f => f.id)], [1, [1, 2, 4]], 'el hueco');
      await Se.cerrar();
    },

    'si se cae la conexión con la base, se vuelve a abrir': async () => {
      const l = await crearLamina(1), abrir = IDBDatabase.prototype.transaction;
      let caidas = 0;
      IDBDatabase.prototype.transaction = function (...a) {
        if (!caidas++) throw new DOMException('The database connection is closing.', 'InvalidStateError');
        return abrir.apply(this, a);
      };
      try {
        await Al.cambiar(l, { nombre: 'Tras la caída' });
      } finally {
        IDBDatabase.prototype.transaction = abrir;
      }
      igual((await deDisco(l.id)).nombre, 'Tras la caída', 'nombre');
    },

    'la papelera guarda y devuelve': async () => {
      const madre = await crearLamina(2), hija = await crearLamina(1, { padre: madre.id });
      await Se.borrar(madre);
      cierto(!Se.visibles().some(l => [madre.id, hija.id].includes(l.id)), 'no debían verse');
      igual(Se.papelera().filter(l => l === madre).length, 1, 'en la papelera');
      cierto(await Al.leerFoto(madre.id, 2), 'las fotos siguen');
      await Se.recuperar(madre);
      cierto(Se.visibles().includes(madre) && Se.visibles().includes(hija), 'vuelven las dos');
      await Se.quitarDelTodo(madre);
      cierto(!await deDisco(madre.id) && !await deDisco(hija.id), 'ya no están');
      igual([...await Al.fotosGuardadas(madre.id)], [], 'ni sus fotos');
    },

    'una copia vuelve igual, con todo': async () => {
      const l = await crearLamina(3, { notas: [{ x: 5, y: 6, n: 'Túbulo', d: 'Etiqueta tuya.', mia: true }], apuntes: 'De clase' });
      const antes = structuredClone(l.motorD.fotos), fotos = [];
      for (const n of [1, 2, 3]) fotos.push(new Uint8Array(await (await Al.leerFoto(l.id, n)).arrayBuffer()));
      const { partes, laminas } = await Co.crear({ cuales: [l] });
      igual([partes.length, laminas], [1, 1], 'partes y láminas');
      igual((await Co.comprobar(partes[0])).fotos, 3, 'al comprobarla');
      igual((await Co.recuperar(partes[0])).estaban, 1, 'si ya está, no la toca');
      await Se.quitarDelTodo(l);
      igual((await Co.recuperar(partes[0])).nuevas, 1, 'recuperadas');
      const d = await deDisco(l.id);
      igual([d.notas[0].n, d.apuntes, d.nombre], ['Túbulo', 'De clase', l.nombre], 'datos');
      await Al.completar(d);
      for (const [i, f] of antes.entries()) for (const k of Object.keys(f)) igual(d.motorD.fotos[i][k], f[k], `foto ${f.id}, ${k}`);
      for (const n of [1, 2, 3]) igual(new Uint8Array(await (await Al.leerFoto(l.id, n)).arrayBuffer()), fotos[n - 1], `imagen ${n}`);
    },

    'una lámina vacía o dañada no impide recuperar las demás': async () => {
      const L = [await crearLamina(2), await crearLamina(2), await crearLamina(2)], ids = L.map(l => l.id);
      const laminas = [];
      for (const l of L) laminas.push({ ...Al.limpia(l) });
      const z = new Opitascopio.zip.Escritor(); // una copia de las de antes, con lo que las dañaba
      for (const l of L) {
        for (const n of [1, 2]) if (!(l === L[2] && n === 2)) await z.agregar(`fotos/${l.id}/${n}.jpg`, await Al.leerFoto(l.id, n));
      }
      const rotas = [
        { id: 'sinmotor', nombre: 'Sin empezar', M: 10, n: 0 },
        { id: 'sinfotos', nombre: 'Deshecha', M: 10, n: 0, motorD: motorDe([]) },
        { id: 'sinimagenes', nombre: 'Perdida', M: 10, n: 1, motorD: motorDe([crearFoto(1)]) },
      ];
      const datos = { formato: 1, version: '1.1.2', cuando: 1, laminas: [rotas[0], laminas[0], rotas[1], rotas[2], laminas[1], laminas[2]] };
      await z.agregar('opitascopio.json', JSON.stringify(datos, Co.empacar));
      const copia = z.terminar();
      for (const l of L) await Se.quitarDelTodo(l);
      const r = await Co.recuperar(copia);
      igual([r.nuevas, r.incompletas, r.danadas], [3, 1, ['Perdida']], 'resultado');
      const vuelven = (await Al.todas()).map(l => l.id);
      cierto(ids.every(id => vuelven.includes(id)), 'las tres buenas tenían que volver');
      cierto(!vuelven.some(id => rotas.some(q => q.id === id)), 'las vacías no');
    },

    'recuperar no pisa una lámina más nueva ni pierde una más vieja': async () => {
      const l = await crearLamina(2), vieja = (await Co.crear({ cuales: [l] })).partes[0];
      l.motorD = { ...l.motorD, fotos: [...l.motorD.fotos, crearFoto(3)] };
      l.toca = Date.now() + 1000;
      l.n = 3;
      await Al.guardarLamina(l, { foto: { n: 3, bytes: new ArrayBuffer(20) } });
      const nueva = (await Co.crear({ cuales: [l] })).partes[0];
      igual((await Co.recuperar(vieja)).estaban, 1, 'la copia vieja no entra');
      igual((await deDisco(l.id)).motorD.fotos.length, 3, 'fotos de la del teléfono');
      await Se.quitarDelTodo(l);
      await Co.recuperar(vieja);
      const r = await Co.recuperar(nueva), dos = (await Al.todas()).filter(q => q.id.startsWith(l.id));
      igual([r.nuevas, dos.map(q => q.motorD.fotos.length).sort()], [1, [2, 3]], 'se conservan las dos');
    },

    'con la lista ilegible no se puede recuperar encima': async () => {
      const l = await crearLamina(1), { partes } = await Co.crear({ cuales: [l] });
      const leer = IDBObjectStore.prototype.getAllKeys;
      IDBObjectStore.prototype.getAllKeys = () => { throw new DOMException('x', 'DataError'); };
      try {
        await Se.cargar();
        cierto(Se.falla, 'tenía que decir que no pudo leer');
        await falla(() => Co.recuperar(partes[0]), /leer las láminas/, 'recuperar a ciegas');
      } finally {
        IDBObjectStore.prototype.getAllKeys = leer;
      }
      await Se.cargar();
      cierto(!Se.falla && Se.L.some(q => q.id === l.id), 'al volver a intentar aparece');
    },

    'el lienzo anterior no se toca hasta que el nuevo está completo': async () => {
      const l = await crearLamina(2), b = new Blob([new Uint8Array(40)]);
      await Al.guardarTesela(l.id, '0,0', b);
      await Al.cambiarLienzo(l, { teselas: ['0,0'], lista: true });
      await Al.guardarTesela(l.id, Se.claveCuadro(1, 0, '0,0'), b); // se cortó aquí
      const d = await deDisco(l.id);
      igual([d.teselas, d.gen], [['0,0'], undefined], 'sigue mostrando el anterior');
      cierto(await Al.leerTesela(l.id, Se.claveCuadro(d.gen, 0, '0,0')), 'y se puede leer');
      await Al.cambiarLienzo(l, { gen: 1, niveles: 1 });
      await Al.borrarTeselas(l.id, k => !k.startsWith('1/'));
      igual(await Al.clavesTeselas(l.id), ['1/0/0,0'], 'queda solo el nuevo');
    },
  };

  await Al.abrir();
  cierto(Al.modo === 'disco', 'el navegador no dejó usar el almacenamiento');
  aj.copiadas = {};
  let fallas = 0;
  for (const [nombre, hacer] of Object.entries(PRUEBAS)) {
    const t = performance.now();
    try {
      await hacer();
      decir(`✔ ${nombre} (${Math.round(performance.now() - t)} ms)`);
    } catch (e) {
      fallas++;
      decir(`✖ ${nombre}: ${e.message}`);
      hechas.push({ nombre, error: String(e.stack).slice(0, 600) });
      Al.simularLleno = false;
      await Se.cerrar().catch(() => {});
    }
  }
  indexedDB.deleteDatabase(Opitascopio.baseDePrueba);
  decir(`\n${Object.keys(PRUEBAS).length - fallas} bien, ${fallas} mal`);
  globalThis.RESULTADO = { texto: document.getElementById('salida').textContent, fallas, detalles: hechas };
})().catch(e => { globalThis.RESULTADO = { error: String(e.stack), fallas: 1 }; });
