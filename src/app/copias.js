/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Copia de seguridad de todas las láminas en un solo .zip, y cómo recuperarla en este teléfono o en otro.
   Importa porque el navegador puede borrar lo guardado si falta espacio o si se borra su historial. */
Opitascopio.copias = (() => {
  const Se = Opitascopio.sesion, Al = Opitascopio.almacen, Z = Opitascopio.zip;
  const FORMATO = 1, DATOS = 'opitascopio.json';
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

  const fotosDe = l => (l.motorD?.fotos ?? []).map(f => f.id);
  const rutaFoto = (l, n) => `fotos/${l.id}/${n}.jpg`;
  const rutaTesela = (l, k) => `lienzo/${l.id}/${k.replace(',', '_')}.png`;

  /* ---------- guardar ---------- */

  async function crear() {
    if (Se.S?.motor.fotos.length) await Se.guardar();
    const laminas = Se.L.filter(l => !l.demo).map(Al.limpia);
    if (!laminas.length) throw new Error('Todavía no tienes láminas propias');
    const datos = { formato: FORMATO, version: Opitascopio.creditos.version, cuando: Date.now(), laminas };
    async function* piezas() {
      yield { nombre: DATOS, cuerpo: JSON.stringify(datos, empacar) };
      for (const l of laminas) {
        for (const n of fotosDe(l)) {
          const cuerpo = await Al.leerFoto(l.id, n);
          if (cuerpo) yield { nombre: rutaFoto(l, n), cuerpo };
        }
        for (const k of l.teselas ?? []) {
          const cuerpo = await Al.leerTesela(l.id, k);
          if (cuerpo) yield { nombre: rutaTesela(l, k), cuerpo };
        }
      }
    }
    return { zip: await Z.crear(piezas()), laminas: laminas.length };
  }

  /* ---------- recuperar ---------- */

  const numero = (v, si = 0) => (Number.isFinite(v) ? v : si);

  /** El fichero pudo venir de cualquier parte: solo se acepta lo que tiene la forma esperada. */
  function sanear(l) {
    const bien = l && /^[\w-]{1,40}$/.test(l.id) && Number.isFinite(l.M) && Array.isArray(l.motorD?.fotos);
    if (!bien || !fotosDe(l).every(Number.isInteger)) throw new Error('La copia está dañada');
    const teselas = Array.isArray(l.teselas) ? l.teselas.filter(k => /^-?\d{1,5},-?\d{1,5}$/.test(k)) : null;
    const detalles = (Array.isArray(l.detalles) ? l.detalles : []).filter(d => /^[\w-]{1,40}$/.test(d?.lam)
      && [d.M, d.x, d.y, d.w, d.h].every(Number.isFinite));
    const notas = (Array.isArray(l.notas) ? l.notas : []).filter(q => typeof q?.n === 'string'
      && Number.isFinite(q.x) && Number.isFinite(q.y));
    return {
      ...l, teselas, detalles, notas,
      nombre: String(l.nombre ?? 'Lámina').slice(0, 60), tin: String(l.tin ?? 'Otra').slice(0, 30),
      n: numero(l.n), fecha: numero(l.fecha, Date.now()), toca: numero(l.toca, Date.now()), demo: false,
    };
  }

  async function traer(l, dentro) {
    const sacar = async (ruta, tipo) => {
      const leer = dentro.get(ruta);
      return leer ? new Blob([await leer()], { type: tipo }) : null;
    };
    let fotos = 0;
    for (const n of fotosDe(l)) {
      const b = await sacar(rutaFoto(l, n), 'image/jpeg');
      if (!b) continue;
      await Al.guardarFoto(l.id, n, b);
      fotos++;
    }
    for (const k of l.teselas ?? []) {
      const b = await sacar(rutaTesela(l, k), 'image/png');
      if (b) await Al.guardarTesela(l.id, k, b);
    }
    if (!fotos) throw new Error(`Faltan las fotos de «${l.nombre}»`);
    await Al.guardarLamina(l); // al final: solo existe si llegó completa
  }

  /** Nunca pisa lo que ya está en el teléfono: una lámina con el mismo origen se deja como está. */
  async function recuperar(fichero, avance = () => {}) {
    const dentro = await Z.abrir(fichero);
    if (!dentro.has(DATOS)) throw new Error('Este fichero no es una copia de Opitascopio');
    const datos = JSON.parse(new TextDecoder().decode(await dentro.get(DATOS)()), desempacar);
    if (datos.formato > FORMATO) throw new Error('La copia es de una versión más nueva: actualiza la app');
    if (!Array.isArray(datos.laminas)) throw new Error('La copia está dañada');
    const laminas = datos.laminas.map(sanear);
    let nuevas = 0, estaban = 0;
    for (const [i, l] of laminas.entries()) {
      avance(i / laminas.length);
      if (Se.L.some(q => q.id === l.id)) {
        estaban++;
        continue;
      }
      try {
        await traer(l, dentro);
      } catch (e) {
        await Al.borrarLamina(l.id).catch(() => {});
        throw e;
      }
      Se.L.push(l);
      nuevas++;
    }
    Se.L.sort((a, b) => (b.toca || 0) - (a.toca || 0));
    return { nuevas, estaban };
  }

  return { crear, recuperar, empacar, desempacar };
})();
