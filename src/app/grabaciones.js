/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Las grabaciones de escaneos, guardadas en el propio teléfono. Sirven para repetir un fallo sin el
   microscopio. Nada se envía solo: la persona las comparte o las borra desde Ajustes. */
Opitascopio.grabaciones = (() => {
  const TOPE = 120e6; // más que esto cuesta mandarlo por un chat
  const TODAS = 400e6; // entre todas: al empezar otra se quitan las más viejas, para no dejar sin sitio a las láminas
  const DE_CAMARA = /^[ac]-\d+\.jpg$/; // lo único que se descarta: ocupa casi todo
  let base = null;
  const pesos = new Map(); // de la sesión en curso: nombre de cada pieza y cuánto ocupa

  function abrir() {
    base ??= new Promise((ok, mal) => {
      const r = indexedDB.open('opitascopio-grabaciones', 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore('piezas');
        r.result.createObjectStore('sesiones', { keyPath: 'id' });
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => mal(r.error);
    });
    return base;
  }

  async function operar(tabla, tipo, hacer) {
    const db = await abrir();
    return new Promise((ok, mal) => {
      const t = db.transaction(tabla, tipo);
      const r = hacer(t.objectStore(tabla));
      t.oncomplete = () => ok(r?.result);
      t.onabort = t.onerror = () => mal(t.error ?? r?.error);
    });
  }

  const deSesion = id => IDBKeyRange.bound([id], [id, []]);

  /** Guarda una pieza. Si la sesión crece demasiado, suelta las imágenes más viejas: el fallo suele estar
      al final. */
  async function guardar(id, nombre, cuerpo) {
    const datos = typeof cuerpo === 'string' ? cuerpo : await cuerpo.arrayBuffer();
    await operar('piezas', 'readwrite', s => s.put(datos, [id, nombre]));
    pesos.set(nombre, datos.byteLength ?? datos.length);
    let total = 0;
    for (const p of pesos.values()) total += p;
    for (const [n, p] of pesos) {
      if (total <= TOPE) break;
      if (!DE_CAMARA.test(n)) continue;
      await operar('piezas', 'readwrite', s => s.delete([id, n]));
      pesos.delete(n);
      total -= p;
    }
    const ficha = { id, cuando: Date.now(), bytes: total, piezas: pesos.size };
    await operar('sesiones', 'readwrite', s => s.put(ficha));
  }

  async function lista() {
    const todas = await operar('sesiones', 'readonly', s => s.getAll()).catch(() => []);
    return todas.sort((a, b) => b.cuando - a.cuando);
  }

  /** La misma forma que la carpeta «mediciones» del computador: allí se descomprime y se revisa igual. */
  async function empaquetar(id) {
    const nombres = await operar('piezas', 'readonly', s => s.getAllKeys(deSesion(id)));
    async function* piezas() {
      for (const clave of nombres) {
        const cuerpo = await operar('piezas', 'readonly', s => s.get(clave));
        yield { nombre: `mediciones/${id}/${clave[1]}`, cuerpo };
      }
    }
    return Opitascopio.zip.crear(piezas());
  }

  async function borrar(id) {
    await operar('piezas', 'readwrite', s => s.delete(deSesion(id)));
    await operar('sesiones', 'readwrite', s => s.delete(id));
  }

  /** Hace sitio para una grabación nueva. */
  async function hacerSitio() {
    let suma = 0;
    for (const g of await lista()) { // de la más nueva a la más vieja
      suma += g.bytes;
      if (suma > TODAS) await borrar(g.id);
    }
  }

  return { guardar, lista, empaquetar, borrar, hacerSitio };
})();
