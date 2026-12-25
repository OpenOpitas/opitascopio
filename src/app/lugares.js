/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Una lámina enderezada tiene dos formas: la de siempre, que sale de la unión, y la derecha. Lo que la persona puso
   encima (etiquetas, medidas y detalles) está siempre en la forma que dice la ficha de la lámina:
   - sin «derecha», en la de siempre;
   - con «derecha», en la de lugares.pos. En lugares.antes queda dónde estaba cada foto en la de siempre.
   Por eso la forma, el lienzo y lo anotado se guardan en un solo paso, y todo lo que lleva algo de una forma a la otra
   pasa por aquí. */
Opitascopio.lugares = (() => {
  const U = Opitascopio.union;

  const seguidos = L => Float32Array.from(L.flatMap(q => [q.x, q.y]));
  /** derechas: [{ id, x, y }], el centro de cada foto en el lienzo derecho. siempre: las mismas, en el mismo orden,
      en el de siempre. */
  const crear = (derechas, siempre) => ({
    ids: Int32Array.from(derechas, f => f.id), pos: seguidos(derechas), antes: seguidos(siempre),
  });

  const esDerecha = l => Boolean(l?.derecha && l.lugares);
  const lista = (ids, pos) => Array.from(ids, (id, i) => [id, pos[i * 2], pos[i * 2 + 1]]);
  /** Dónde está cada foto de una lámina enderezada, en cada forma: [id, x, y]. */
  const enDerecha = l => lista(l.lugares.ids, l.lugares.pos);
  const enSiempre = l => lista(l.lugares.ids, l.lugares.antes);

  /** Las fotos donde quedaron en el lienzo, que puede ser lejos de donde se colocaron al escanear. Las que se tomaron
      después de enderezarla todavía no están en él: van junto a sus vecinas. */
  function enSuLugar(l, fotos) {
    if (!esDerecha(l)) return fotos;
    const { ids, pos } = l.lugares, cual = new Map(Array.from(ids, (id, i) => [id, i * 2]));
    const alEscanear = fotos.map(f => [f.id, f.gx, f.gy]);
    const a = fotos.every(f => cual.has(f.id)) ? null : U.mudanza(alEscanear, enDerecha(l));
    return fotos.map(f => {
      const k = cual.get(f.id), [gx, gy] = k == null ? a(f.gx, f.gy) : [pos[k], pos[k + 1]];
      return { ...f, gx, gy, ang: 0, esc: 0 };
    });
  }

  /** Lo que la persona puso sobre el lienzo, llevado con a(x, y) a su nuevo lugar. */
  function mudarAnotado(r, a) {
    const punto = q => {
      const [x, y] = a(q.x, q.y);
      return { ...q, x, y };
    };
    return {
      notas: (r.notas ?? []).map(punto), medidas: (r.medidas ?? []).map(m => m.map(punto)),
      detalles: (r.detalles ?? []).map(d => { // un detalle es un rectángulo: se mueve por su centro
        const [x, y] = a(d.x + d.w / 2, d.y + d.h / 2);
        return { ...d, x: x - d.w / 2, y: y - d.h / 2 };
      }),
    };
  }

  /** Al unir otra vez: cómo llevar lo anotado de la forma que tiene la lámina a la del lienzo nuevo. union: lo que dejó
      Mosaico.unir. Devuelve null si nunca se ha enderezado: en esas láminas no se toca nada. */
  function alUnir(l, union) {
    if (!union.derecha && !esDerecha(l)) return null;
    const ahora = union.fotos.map(f => [f.id, f.x, f.y]);
    const antes = esDerecha(l) ? enDerecha(l) : union.fotos.map((f, n) => [f.id, union.siempre[n].x, union.siempre[n].y]);
    return U.mudanza(antes, ahora);
  }

  /** Dos fichas de la misma lámina, con las mismas fotos: cómo llevar lo anotado en «de» a la forma de «a». Devuelve
      null si las dos están como siempre. */
  function entre(de, a) {
    if (!esDerecha(de) && !esDerecha(a)) return null;
    const desde = esDerecha(de) ? enDerecha(de) : enSiempre(a);
    return U.mudanza(desde, esDerecha(a) ? enDerecha(a) : enSiempre(de));
  }

  /** Lo que trae una copia, si se entiende. Sin saber dónde está cada foto en las dos formas no se podría volver. */
  function sanear(l) {
    const { ids, pos, antes } = l.lugares ?? {}, n = ids instanceof Int32Array ? ids.length : 0;
    const bien = v => v instanceof Float32Array && v.length === n * 2 && v.every(Number.isFinite);
    return l.derecha === true && n > 0 && bien(pos) && bien(antes) ? { derecha: true, lugares: { ids, pos, antes } } : {};
  }

  return { crear, esDerecha, enSuLugar, mudarAnotado, alUnir, entre, sanear };
})();
