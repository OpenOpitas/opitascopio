/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Guardado en el teléfono con IndexedDB. Cada foto se guarda en su propia transacción:
   solo se dice «guardado» cuando de verdad terminó. Si no hay dónde guardar, se avisa y se sigue en memoria. */
Opitascopio.almacen = (() => {
  let db = null, modo = 'memoria', motivo = ''; const mem = { laminas: new Map(), fotos: new Map(), teselas: new Map() };
  const abrir = () => new Promise(ok => {
    try {
      const r = indexedDB.open('opitascopio', 1); const t = setTimeout(() => { motivo = 'tarda'; ok(modo); }, 2500);
      r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('laminas', { keyPath: 'id' }); d.createObjectStore('fotos'); d.createObjectStore('teselas'); };
      r.onsuccess = () => { clearTimeout(t); db = r.result; modo = 'disco'; navigator.storage?.persist?.().catch(() => { }); ok(modo); }; r.onerror = () => { clearTimeout(t); motivo = 'bloqueado'; ok(modo); };
    } catch { motivo = 'bloqueado'; ok(modo); }
  });
  const op = (tabla, tipo, f) => new Promise((ok, mal) => { const tx = db.transaction(tabla, tipo), r = f(tx.objectStore(tabla)); tx.oncomplete = () => ok(r?.result); tx.onabort = tx.onerror = () => mal(tx.error || r?.error); });
  async function poner(tabla, v, k) { if (Opitascopio.almacen.simularLleno) throw new DOMException('Sin espacio', 'QuotaExceededError'); if (!db) { mem[tabla].set(k ?? v.id, v); return; } return op(tabla, 'readwrite', s => k == null ? s.put(v) : s.put(v, k)); }
  const leer = (tabla, k) => db ? op(tabla, 'readonly', s => s.get(k)) : Promise.resolve(mem[tabla].get(k)), quitar = (tabla, k) => db ? op(tabla, 'readwrite', s => s.delete(k)) : Promise.resolve(mem[tabla].delete(k));
  const todas = () => db ? op('laminas', 'readonly', s => s.getAll()) : Promise.resolve([...mem.laminas.values()]);
  const rango = id => IDBKeyRange.bound([id], [id, []]);
  const borrarDe = async (tabla, id) => { if (db) return op(tabla, 'readwrite', s => s.delete(rango(id))); for (const k of mem[tabla].keys()) if (k[0] === id || String(k).startsWith(id + ',')) mem[tabla].delete(k); };
  const claveM = k => db ? k : k.join(',');

  /** Datos de la lámina sin lo que no se puede guardar. */
  const limpia = l => { const { S, vivo, mini, ...r } = l; if (r.detalles) r.detalles = r.detalles.map(({ cv, ...d }) => d); return r; };
  const guardarLamina = l => poner('laminas', limpia(l));
  const guardarFoto = async (id, n, blob) => poner('fotos', await blob.arrayBuffer(), claveM([id, n]));
  const leerFoto = async (id, n) => { const b = await leer('fotos', claveM([id, n])); return b ? new Blob([b], { type: 'image/jpeg' }) : null; };
  const guardarTesela = async (id, k, blob) => poner('teselas', await blob.arrayBuffer(), claveM([id, k])), leerTesela = async (id, k) => { const b = await leer('teselas', claveM([id, k])); return b ? new Blob([b], { type: 'image/png' }) : null; };
  const borrarFoto = (id, n) => quitar('fotos', claveM([id, n]));
  const borrarLamina = async id => { await quitar('laminas', id); await borrarDe('fotos', id); await borrarDe('teselas', id); };
  const espacio = async () => { try { const e = await navigator.storage.estimate(); return { usado: e.usage || 0, libre: (e.quota || 0) - (e.usage || 0) }; } catch { return null; } };
  return { abrir, limpia, guardarLamina, guardarFoto, leerFoto, borrarFoto, guardarTesela, leerTesela, borrarLamina, borrarTeselas: id => borrarDe('teselas', id), todas, espacio, get modo() { return modo; }, get motivo() { return motivo; }, simularLleno: false };
})();
