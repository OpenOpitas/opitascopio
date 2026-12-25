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
  const aCasi = (a, b, que) => cierto(Math.hypot(a.x - b.x, a.y - b.y) < 0.5, `${que}: ${corto(a)} no es ${corto(b)}`);
  /** Una lámina de n fotos en sus dos formas: la derecha está corrida y algo girada. llevar: de la de siempre a ella. */
  function dosFormas(n) {
    const llevar = ({ x, y, ...q }) => ({ ...q, x: x + 30 + y * 0.02, y: y - 12 - x * 0.02 });
    const siempre = Array.from({ length: n }, (_, k) => ({ x: 420 * (k % 4), y: 420 * Math.floor(k / 4) }));
    const derechas = siempre.map((q, k) => ({ id: k + 1, ...llevar(q) }));
    return { lugares: Opitascopio.lugares.crear(derechas, siempre), llevar };
  }
  const quieta = l => Se.fuenteQuieta(l);
  const espera = ms => new Promise(r => setTimeout(r, ms));

  /** Un lienzo cualquiera, como el que llega de la cámara. */
  function lienzoDeFoto() {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 640;
    cv.getContext('2d').fillRect(0, 0, 640, 640);
    return cv;
  }
  /** Toma una foto más con la lámina abierta. */
  function tomar(S, id, mas) {
    const f = crearFoto(id, mas);
    S.motor.fotos.push(f);
    return Se.guardarFoto(f, lienzoDeFoto(), S);
  }
  const enDisco = async l => (await deDisco(l.id)).motorD.fotos.map(f => f.id);

  /** Fotos de verdad, que se enciman, para poder unirlas. */
  async function crearParaUnir(n) {
    const lamina = crearLaminaGrande({ semilla: 7, forma: [0, 0, 0], ...medidasPara(n) }), cv = lienzoDeFoto();
    const l = await crearLamina(0), fotos = [];
    for (const [i, q] of lamina.recorrido(n, 400).entries()) {
      cv.getContext('2d').putImageData(new ImageData(lamina.foto(q), 640, 640), 0, 0);
      const b = await new Promise(ok => cv.toBlob(ok, 'image/jpeg', 0.92));
      await Al.guardarFoto(l.id, i + 1, b);
      const lec = lamina.lectura(q), tej = new Uint8Array(256).fill(1);
      fotos.push(crearFoto(i + 1, {
        gx: q.x, gy: q.y, ang: 0, esc: 0, forma: [0, 0, 0], tej, blq: null, g128: Uint8Array.from(lec.g128), uniones: [],
      }));
    }
    return { l, fotos, mos: new Opitascopio.mosaico.Mosaico(k => Al.leerFoto(l.id, k)) };
  }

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

    'una foto que no cupo se guarda en cuanto cabe la siguiente': async () => {
      const l = await crearLamina(2), S = await Se.abrir(l, quieta(l));
      Al.simularLleno = true;
      igual((await tomar(S, 3)).motivo, 'lleno', 'la tercera no cabe');
      igual([S.estado.estado, S.estado.faltan], ['mal', 1], 'no dice «Guardado»');
      Al.simularLleno = false;
      igual(await tomar(S, 4), { ok: true }, 'la cuarta sí');
      igual(await enDisco(l), [1, 2, 3, 4], 'entraron las dos');
      igual([S.estado.estado, S.estado.faltan], ['bien', 0], 'ahora sí');
      await Se.cerrar();
    },

    'una lámina con fotos sin guardar no se cierra sin preguntar': async () => {
      const l = await crearLamina(2), otra = await crearLamina(1), S = await Se.abrir(l, quieta(l));
      Al.simularLleno = true;
      await tomar(S, 3);
      await falla(() => Se.abrir(otra, quieta(otra)), /FaltaGuardar/, 'abrir otra');
      cierto(Se.S === S && S.sinGuardar.has(3), 'la foto tenía que seguir en la memoria');
      Al.simularLleno = false;
      await Se.abrir(otra, quieta(otra));
      igual(await enDisco(l), [1, 2, 3], 'al haber espacio, se guarda sola');
      await Se.cerrar();
    },

    'repetir una foto que no cabe no borra la anterior': async () => {
      const l = await crearLamina(2), S = await Se.abrir(l, quieta(l)), { motor } = S, vieja = motor.fotos[1];
      motor.fotos = [motor.fotos[0]];
      motor.ops.push({ tipo: 'foto', id: 3, quitada: vieja });
      const poner = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (v, k) { // cabe la ficha, que pesa poco, pero no la imagen
        if (k?.length === 2 && k[1] === 3) throw new DOMException('Sin espacio', 'QuotaExceededError');
        return k === undefined ? poner.call(this, v) : poner.call(this, v, k);
      };
      try {
        igual((await tomar(S, 3)).motivo, 'lleno', 'la nueva no cabe');
        await Se.cerrar({ perder: true });
      } finally {
        IDBObjectStore.prototype.put = poner;
      }
      igual(await enDisco(l), [1, 2], 'la lámina sigue como antes');
      cierto(await Al.leerFoto(l.id, 2), 'y la imagen anterior también');
    },

    'cerrar espera a la foto que se está guardando': async () => {
      const l = await crearLamina(1), S = await Se.abrir(l, quieta(l)), tarea = tomar(S, 2);
      await Se.cerrar();
      igual(await enDisco(l), [1, 2], 'en el disco');
      igual(await tarea, { ok: true }, 'la foto');
      cierto(await Al.leerFoto(l.id, 2), 'su imagen');
    },

    'lo que cambia mientras se escribe no se pierde': async () => {
      const l = await crearLamina(2), f = l.motorD.fotos[0], leer = IDBObjectStore.prototype.get;
      f.tej = lista(Uint8Array, 256, 2);
      let tejido = null;
      IDBObjectStore.prototype.get = function (k) { // justo cuando ya se decidió qué escribir
        const r = leer.call(this, k);
        if (!tejido) r.addEventListener('success', () => setTimeout(() => { f.tej = tejido; }));
        tejido ??= lista(Uint8Array, 256, 2);
        return r;
      };
      try {
        await Al.guardarLamina(l);
        await espera(20);
      } finally {
        IDBObjectStore.prototype.get = leer;
      }
      await Al.guardarLamina(l);
      const d = await Al.completar(await deDisco(l.id));
      igual(d.motorD.fotos[0].tej, tejido, 'lo último que se supo de la foto');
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

    'una lámina recuperada se puede seguir escaneando': async () => {
      const l = await crearLamina(2), { partes } = await Co.crear({ cuales: [l] });
      await Se.quitarDelTodo(l);
      await Co.recuperar(partes[0]);
      const vuelta = Se.L.find(q => q.id === l.id), S = await Se.abrir(vuelta, quieta(vuelta));
      igual(await tomar(S, 3), { ok: true }, 'una foto más');
      igual(await enDisco(l), [1, 2, 3], 'en el disco');
      await Se.cerrar();
    },

    'lo que se anota cuenta como nuevo y llega al otro teléfono': async () => {
      const l = await crearLamina(2, { notas: [{ x: 1, y: 1, n: 'Túbulo', d: 'Redondo' }] }), { id } = l;
      const una = await Co.crear({ cuales: [l] });
      Co.anotar(una.copiadas[0]);
      cierto(!Co.pendientes().includes(l), 'recién copiada no es nueva');
      await espera(3);
      const medida = [{ x: 1, y: 2 }, { x: 3, y: 4 }], hija = await crearLamina(1, { padre: id });
      const detalles = [{ lam: hija.id, M: 40, x: 1, y: 1, w: 9, h: 9 }];
      const notas = [{ x: 1, y: 1, n: 'Túbulo', d: 'Redondo, con luz' }, { x: 9, y: 9, n: 'Glomérulo' }];
      await Al.cambiar(l, { nombre: 'Riñón', apuntes: 'De clase', medidas: [medida], notas, detalles });
      cierto(Co.pendientes().includes(l), 'con etiquetas nuevas, sí');
      const dos = await Co.crear({ cuales: [l] });
      await Se.quitarDelTodo(l); // el otro teléfono: solo tenía la primera copia, y allí también anotaron
      await Co.recuperar(una.partes[0]);
      await Al.cambiar(Se.L.find(q => q.id === id), { notas: [{ x: 5, y: 5, n: 'Vaso' }], apuntes: 'Mirar el borde', toca: 2 });
      const r = await Co.recuperar(dos.partes[0]), d = await deDisco(id);
      igual([r.anotadas, r.nuevas, r.estaban], [1, 1, 0], 'se suma, y llega el detalle');
      igual(d.notas.map(q => q.n), ['Vaso', 'Túbulo', 'Glomérulo'], 'las etiquetas de los dos lados');
      igual([d.nombre, d.apuntes], ['Riñón', 'Mirar el borde\n\nDe clase'], 'nombre y apuntes');
      igual([d.medidas, d.detalles.map(q => q.lam)], [[medida], [hija.id]], 'medidas y detalles');
      igual((await Al.todas()).filter(q => q.id.startsWith(id)).length, 1, 'sin repetir la lámina');
      igual((await Co.recuperar(dos.partes[0])).estaban, 2, 'la segunda vez ya no hay nada que sumar');
    },

    'una lámina enderezada vuelve igual de la copia': async () => {
      const lugares = {
        ids: Int32Array.from([1, 2]), pos: Float32Array.from([10, 20, 430.5, 25]),
        antes: Float32Array.from([0, 0, 420, 0]),
      };
      const l = await crearLamina(2, { derecha: true, lugares, notas: [{ x: 1, y: 1, n: 'Túbulo' }] }), { id } = l;
      const { partes } = await Co.crear({ cuales: [l] });
      const trae = async b => JSON.parse(new TextDecoder().decode(await (await Opitascopio.zip.abrir(b)).get('opitascopio.json')()));
      igual((await trae(partes[0])).formato, 3, 'una versión que no las conoce tiene que pedir actualizarse');
      const { partes: [normal] } = await Co.crear({ cuales: [await crearLamina(1)] });
      igual((await trae(normal)).formato, 2, 'las demás se abren igual que siempre');
      await Se.quitarDelTodo(l);
      igual((await Co.recuperar(partes[0])).nuevas, 1, 'recuperadas');
      const d = await deDisco(id), vuelta = Se.L.find(q => q.id === id);
      igual([d.derecha, d.lugares], [true, lugares], 'cómo quedó');
      igual([vuelta.derecha, vuelta.lugares], [true, lugares], 'cómo quedó en la memoria');
      // una copia con datos raros se recupera como una lámina normal
      const rara = await crearLamina(1, { derecha: true, lugares: { ...lugares, pos: Float32Array.from([NaN, 2, 3, 4]) } });
      const otra = await Co.crear({ cuales: [rara] });
      await Se.quitarDelTodo(rara);
      await Co.recuperar(otra.partes[0]);
      const e = await deDisco(rara.id);
      igual([e.derecha, e.lugares], [undefined, undefined], 'sin lo que no se entiende');
    },

    'la copia de antes de enderezar devuelve lo que falta, en su sitio, y no repite nada': async () => {
      const n = 12, { lugares, llevar } = dosFormas(n);
      const tubulo = { x: 500, y: 300, n: 'Túbulo', d: 'Redondo' }, vaso = { x: 1200, y: 800, n: 'Vaso', d: '' };
      const medida = [{ x: 10, y: 20 }, { x: 900, y: 640 }];
      const l = await crearLamina(n, { notas: [tubulo, vaso], medidas: [medida] });
      const vieja = (await Co.crear({ cuales: [l] })).partes[0];

      // se borra una etiqueta y se endereza
      await espera(5);
      await Al.cambiar(l, { notas: [tubulo] });
      const mover = r => ({ notas: r.notas.map(llevar), medidas: r.medidas.map(m => m.map(llevar)) });
      await Al.cambiarLienzo(l, { derecha: true, lugares, gen: 1 }, mover);
      const r = await Co.recuperar(vieja), d = await deDisco(l.id);
      igual([r.anotadas, r.estaban, d.notas.map(q => q.n), d.medidas.length], [1, 0, ['Túbulo', 'Vaso'], 1], 'lo que sumó');
      aCasi(d.notas[1], llevar(vaso), 'la etiqueta que faltaba, donde va en la derecha');
      igual((await Co.recuperar(vieja)).anotadas, 0, 'la segunda vez no hay nada que sumar');

      // y al revés: la copia es de la enderezada y aquí ya se volvió a como estaba
      const deDerecha = (await Co.crear({ cuales: [l] })).partes[0];
      await espera(5);
      await Al.cambiarLienzo(l, { derecha: false, lugares: null, gen: 2 }, () => ({ notas: [tubulo], medidas: [medida] }));
      igual((await Co.recuperar(deDerecha)).anotadas, 1, 'lo que sumó al revés');
      const e = await deDisco(l.id);
      igual([e.derecha, e.notas.map(q => q.n), e.medidas.length], [false, ['Túbulo', 'Vaso'], 1], 'sin repetir');
      aCasi(e.notas[1], vaso, 'la etiqueta que faltaba, donde va en la de siempre');
    },

    'un detalle a medias que vuelve de una copia de antes señala el mismo sitio en la enderezada': async () => {
      const { lugares, llevar } = dosFormas(6), punto = { x: 700, y: 300 };
      const l = await crearLamina(6), h = await crearLamina(1, { padre: l.id, M: 40, punto });
      const vieja = (await Co.crear({ cuales: [l] })).partes[0];
      await Se.quitarDelTodo(h);
      await Al.cambiarLienzo(l, { derecha: true, lugares, gen: 1 }, () => ({}));
      igual((await Co.recuperar(vieja)).nuevas, 1, 'vuelve el detalle');
      for (const q of [Se.L.find(o => o.id === h.id), await deDisco(h.id)]) aCasi(q.punto, llevar(punto), 'su punto');
    },

    'una ventana que se quedó atrás no pisa lo que se movió al enderezar': async () => {
      const lugares = { ids: Int32Array.from([1]), pos: Float32Array.from([50, 0]), antes: Float32Array.from([0, 0]) };
      const a = await crearLamina(1, { notas: [{ x: 1, y: 1, n: 'Uno' }] }), b = await deDisco(a.id), c = await deDisco(a.id);
      const mover = r => ({ notas: r.notas.map(q => ({ ...q, x: q.x + 50 })) });
      await Al.cambiarLienzo(a, { derecha: true, lugares, gen: 1 }, mover);
      const suya = [{ x: 1, y: 1, n: 'Uno' }, { x: 5, y: 5, n: 'Dos' }];
      await falla(() => Al.cambiar(b, { notas: suya }), /OtraVentana.*sigue en la otra/, 'la etiqueta de la otra ventana');
      igual((await deDisco(a.id)).notas, [{ x: 51, y: 1, n: 'Uno' }], 'lo escrito');
      await Al.cambiar(c, { nombre: 'Riñón' }); // lo que no está en un lugar del lienzo sí se puede
      igual([(await deDisco(a.id)).nombre, (await deDisco(a.id)).notas.length], ['Riñón', 1], 'el nombre');
      await Al.cambiar(a, { notas: [...a.notas, { x: 9, y: 9, n: 'Tres' }] }); // y la ventana que enderezó sigue anotando
      igual((await deDisco(a.id)).notas.map(q => q.n), ['Uno', 'Tres'], 'en su ventana');
    },

    'mover lo anotado parte de lo que hay escrito, no de lo que recuerda la ventana': async () => {
      const a = await crearLamina(1, { notas: [{ x: 1, y: 1, n: 'Uno' }] }), b = await deDisco(a.id);
      await Al.cambiar(b, { notas: [{ x: 1, y: 1, n: 'Uno' }, { x: 5, y: 5, n: 'Dos' }] }); // desde otra ventana
      await Al.cambiarLienzo(a, { derecha: true }, r => ({ notas: r.notas.map(q => ({ ...q, x: q.x + 100 })) }));
      const debe = [{ x: 101, y: 1, n: 'Uno' }, { x: 105, y: 5, n: 'Dos' }];
      igual([(await deDisco(a.id)).notas, a.notas], [debe, debe], 'las dos etiquetas, movidas');
    },

    'una etiqueta borrada no viaja en la copia': async () => {
      const l = await crearLamina(1);
      l.notasBorradas = [{ x: 1, y: 1, n: 'Nombre del paciente' }];
      await Al.guardarLamina(l);
      const { partes } = await Co.crear({ cuales: [l] }), texto = await partes[0].text();
      cierto(!texto.includes('paciente'), 'estaba en la copia');
      cierto(!JSON.stringify(await directo('laminas', 'readonly', t => t.get(l.id))).includes('paciente'), 'y en el disco');
    },

    'abrir y cerrar sin cambiar nada no la vuelve nueva para la copia': async () => {
      const l = await crearLamina(2), S = await Se.abrir(l, quieta(l));
      Co.anotar((await Co.crear({ cuales: [l] })).copiadas[0]);
      await espera(3);
      await Se.guardar(S);
      await Se.cerrar();
      cierto(!Co.pendientes().includes(l), 'nada cambió');
      await tomar(await Se.abrir(l, quieta(l)), 3);
      cierto(Co.pendientes().includes(l), 'con una foto más, sí');
      await Se.cerrar();
    },

    'recuperar una lámina que estaba en la papelera la trae de vuelta': async () => {
      const l = await crearLamina(2), { partes } = await Co.crear({ cuales: [l] });
      await Se.borrar(l);
      igual((await Co.recuperar(partes[0])).nuevas, 1, 'recuperadas');
      cierto(Se.visibles().some(q => q.id === l.id), 'tenía que verse otra vez');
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

    'si un cuadro no cabe, nadie sigue escribiendo por detrás': async () => {
      const { l, fotos, mos } = await crearParaUnir(12);
      let escritos = 0;
      const guardar = async (nivel, k, b) => {
        if (++escritos === 4) throw new DOMException('Sin espacio', 'QuotaExceededError');
        await espera(30);
        await Al.guardarTesela(l.id, `1/${nivel}/${k}`, b);
      };
      const leerCuadro = (nivel, k) => Al.leerTesela(l.id, `1/${nivel}/${k}`);
      await falla(() => mos.unir(fotos, { guardar, leerCuadro }), /QuotaExceededError/, 'unir');
      const al = escritos;
      await Al.borrarTeselas(l.id);
      await espera(400);
      igual([escritos, await Al.clavesTeselas(l.id)], [al, []], 'después de limpiar');
      mos.vaciar();
    },

    'una foto que no se puede leer se deja fuera y se cuenta': async () => {
      const { l, fotos, mos } = await crearParaUnir(6);
      await Al.guardarFoto(l.id, 4, new Blob([new Uint8Array(500)]));
      await Al.borrarFoto(l.id, 6);
      cierto(await mos.unir(fotos, { hay: await Al.fotosGuardadas(l.id) }), 'tenía que unirse con las demás');
      igual([mos.union.fotos.map(f => f.id), mos.union.faltan], [[1, 2, 3, 5], 2], 'las que entraron y las que faltan');
      mos.vaciar();
    },

    'si un obrero se cae a mitad de la unión, el resultado es el mismo': async () => { // la última: después no hay obreros
      const { fotos, mos } = await crearParaUnir(6), Ob = Opitascopio.obreros, { hacer } = Ob;
      const unir = async () => {
        const L = new Map(), guardar = async (nivel, k, b) => { L.set(`${nivel}/${k}`, new Uint8Array(await b.arrayBuffer())); };
        await mos.unir(fotos, { guardar, leerCuadro: async (nivel, k) => new Blob([L.get(`${nivel}/${k}`)]) });
        return new Map([...L].sort(([a], [b]) => (a < b ? -1 : 1)));
      };
      const bien = await unir();
      let caidas = 0;
      Ob.hacer = (tarea, ...a) => {
        const p = hacer(tarea, ...a);
        if (tarea === 'comprimir' && !caidas++) Ob.tumbar();
        return p;
      };
      try {
        const otra = await unir();
        cierto(caidas && !Ob.aparte, 'el obrero tenía que caerse');
        igual([...otra.keys()], [...bien.keys()], 'los cuadros');
        for (const [k, b] of bien) igual(otra.get(k), b, `el cuadro ${k}`);
      } finally {
        Ob.hacer = hacer;
        mos.vaciar();
      }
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
