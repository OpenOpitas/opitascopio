// Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
// Cada cuenta optimizada contra su versión lenta y evidente: tienen que dar lo mismo, bit a bit. Si alguien acelera algo
// más, aquí se nota enseguida si cambió un resultado. Para comparar dos versiones completas: gemelos.mjs y comparar.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const cargar = f => vm.runInThisContext(readFileSync(new URL(`../${f}.js`, import.meta.url), 'utf8'), { filename: `${f}.js` });
for (const f of ['optica', 'nitidez', 'registro', 'lente', 'plan', 'ocular', 'union']) cargar(`nucleo/${f}`);
cargar('app/zip');
cargar('app/lugares');
cargar('pruebas/lamina-grande');
const { registro, lente, plan, union, ocular, zip, lugares } = globalThis.Opitascopio;

const crearAzar = semilla => {
  let s = semilla;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
};
const SEMILLAS = [7, 101, 411];
/** Algo parecido a un tejido: manchas suaves con ruido. */
const imagen = (n, azar) => {
  const a = azar() * 6, b = azar() * 6;
  return Float32Array.from({ length: n * n }, (_, k) => (
    128 + 50 * Math.sin((k % n) / 5 + a) * Math.cos(Math.floor(k / n) / 7 + b) + 30 * azar()));
};
const mismos = (a, b, que) => {
  assert.equal(a.length, b.length, que);
  for (let i = 0; i < a.length; i++) assert.ok(Object.is(a[i] + 0, b[i] + 0), `${que}: en ${i}, ${a[i]} no es ${b[i]}`);
};

test('la comparación de imágenes da lo mismo mirando solo lo necesario', () => {
  for (const s of SEMILLAS) {
    const azar = crearAzar(s), C = new registro.Correlador(64);
    const a = C.preparar(imagen(64, azar)), b = C.preparar(imagen(64, azar)), mn = 0.1 * 64 * 64;
    C.correlacion(a, b, -56, 56); // toda la correlación: con ella, valor() es la cuenta directa
    const directa = new Map();
    for (let dy = -56; dy <= 56; dy++) for (let dx = -56; dx <= 56; dx++) directa.set(`${dx},${dy}`, C.valor(a, b, dx, dy, mn));
    for (const [x, y, radio] of [[0, 0, 6], [-20, 9, 4], [30, -30, 12], [0, 0, 1e9]]) {
      const r = C.comparar(a, b, { x, y, radio, min: 0.1 });
      let mejor = -1;
      for (const [k, v] of directa) {
        const [dx, dy] = k.split(',').map(Number);
        if (Math.abs(dx - x) <= radio && Math.abs(dy - y) <= radio && v > mejor) mejor = v;
      }
      assert.equal(r.v, mejor, `semilla ${s}, radio ${radio}`);
    }
    assert.equal(C.pico(a, b, 0.1), Math.max(...directa.values()));
  }
});

test('preparar una imagen en un lugar usado no deja restos de la anterior', () => {
  const azar = crearAzar(7), C = new registro.Correlador(64), uno = imagen(64, azar), dos = imagen(64, azar);
  const nuevo = C.preparar(dos), usado = C.preparar(dos, null, false, C.preparar(uno));
  for (const k of ['f', 're', 'im', 'bt', 's', 'ss']) mismos(usado[k], nuevo[k], k);
  assert.equal(usado.textura, nuevo.textura);
});

test('repartir el error entre las uniones da lo mismo que recorrerlas todas', () => {
  /** Tal como se lee la idea: cada foto va al promedio de lo que piden sus uniones. */
  const lenta = (pos, uniones, vueltas, fijo) => {
    for (let k = 0; k < vueltas; k++) {
      for (let i = 0; i < pos.length; i++) {
        if (i === fijo) continue;
        let x = 0, y = 0, w = 0;
        for (const e of uniones) {
          if (e.i === i) [x, y, w] = [x + (pos[e.j][0] - e.dx) * e.w, y + (pos[e.j][1] - e.dy) * e.w, w + e.w];
          else if (e.j === i) [x, y, w] = [x + (pos[e.i][0] + e.dx) * e.w, y + (pos[e.i][1] + e.dy) * e.w, w + e.w];
        }
        if (w) pos[i] = [x / w, y / w];
      }
    }
    return pos;
  };
  for (const s of SEMILLAS) {
    const azar = crearAzar(s), pos = Array.from({ length: 40 }, (_, i) => [i * 420 + azar() * 9, azar() * 9]);
    const uniones = [];
    for (let i = 0; i < 40; i++) for (let j = i + 1; j < Math.min(40, i + 4); j++) {
      uniones.push({ i, j, dx: (j - i) * 420 + azar() * 4, dy: azar() * 4, w: azar() });
    }
    const copia = () => pos.map(p => [...p]);
    mismos(registro.relajar(copia(), uniones, 40, 0).flat(), lenta(copia(), uniones, 40, 0).flat(), `semilla ${s}`);
  }
});

test('el mapa que se pone al día es igual al hecho desde cero, tras miles de cambios al azar', () => {
  for (const s of SEMILLAS) {
    const r = crearAzar(s), fotos = [], islas = { 1: { ox: 0, oy: 0 }, 2: { ox: 3000, oy: 100 } };
    const vacias = new Set();
    const tejido = () => Uint8Array.from({ length: 256 }, () => (r() < 0.75 ? 1 : 0));
    const una = () => Math.floor(r() * fotos.length);
    let mapa = null, id = 0;
    for (let paso = 0; paso < 600; paso++) {
      const q = r();
      if (q < 0.45 || fotos.length < 3) {
        fotos.push({ id: ++id, isla: r() < 0.8 ? 1 : 2, gx: r() * 6000 - 2000, gy: r() * 4000 - 1500, tej: tejido() });
      } else if (q < 0.7) {
        const f = fotos[una()];
        f.gx += (r() - 0.5) * 90;
        f.gy += (r() - 0.5) * 90;
      } else if (q < 0.78) fotos.splice(una(), 1);
      else if (q < 0.84) fotos[una()].tej = tejido();
      else if (q < 0.88) fotos[una()].isla = r() < 0.5 ? 1 : 2;
      else if (q < 0.9) fotos.push(...fotos.splice(una(), 1));
      else vacias.add(plan.clave(Math.floor(r() * 100 - 40), Math.floor(r() * 80 - 30)));
      if (fotos.length > 50) fotos.shift();
      const op = { x: r() * 4000, y: r() * 2000, isla: 1, vacias };
      const seguido = plan.planear(fotos, islas, { ...op, antes: mapa });
      const nuevo = plan.planear(fotos, islas, op);
      mapa = seguido.mapa;
      const ver = p => JSON.stringify([p.bordes, p.abiertos, p.objetivo, p.tejido, p.estado, p.dejados]);
      assert.ok(ver(seguido) === ver(nuevo), `semilla ${s}, paso ${paso}`);
    }
  }
});

test('las ecuaciones de la unión dan lo mismo sin escribirlas completas', () => {
  const { Sistema, Puntos, Brillos } = union, { producto } = Sistema.prototype;
  for (const s of SEMILLAS) {
    const azar = crearAzar(s), fotos = 40, alguna = () => Math.floor(azar() * fotos), suelto = () => azar() * 2 - 1;
    const comparar = (E, n, que) => {
      const v = Float64Array.from({ length: n }, suelto), peso = Float64Array.from({ length: E.cuantas }, azar);
      const inicial = Float64Array.from({ length: n }, suelto), lento = inicial.slice(), rapido = inicial.slice();
      producto.call(E, lento, v, peso);
      E.producto(rapido, v, peso);
      mismos(rapido, lento, que);
    };
    const P = new Puntos(500, fotos);
    P.c.forEach((_, k) => { P.c[k] = suelto(); });
    for (let q = 0; q < 500; q++) {
      const i = alguna();
      P.ij.set([i * 4, ((i + 1 + Math.floor(azar() * (fotos - 1))) % fotos) * 4], q * 2);
    }
    comparar(P, fotos * 4 + 3, 'posición');
    const S = new Puntos(500, fotos, fotos * 2); // lo mismo, sabiendo algo del giro y el tamaño de cada foto
    S.c.set(P.c);
    S.ij.set(P.ij);
    S.cual.forEach((_, q) => {
      S.cual[q] = Math.floor(q / 2) * 4 + 2 + (q % 2);
      S.por[q] = suelto() * 9;
    });
    comparar(S, fotos * 4 + 3, 'posición con el giro común');
    const M = { i: Int32Array.from({ length: 700 }, alguna), j: Int32Array.from({ length: 700 }, alguna) };
    M.d = Float64Array.from({ length: 4900 }, suelto);
    const B = new Brillos(fotos, M, 900);
    for (let q = 0; q < 200; q++) B.vidrio(alguna(), Math.floor(azar() * 1600), suelto());
    for (let q = 0; q < 700; q++) if (azar() > 0.2) B.par(q, suelto());
    comparar(B, fotos + 8, 'brillo');
  }
});

/** La unión de siempre y la enderezada de una lámina que llegó curvada, y a cuánto queda la peor foto de su lugar.
    sinPuntos(i, j): parejas en las que no se encontró nada igual. */
async function unirDoblada(giro, { sinPuntos = () => false } = {}) {
  const n = 300, L = globalThis.crearLaminaDoblada({
    azar: crearAzar(7), n, columnas: 20, curva: 0.03 / 8000, giro: k => giro(k, n),
  });
  const medir = async pares => {
    const P = await L.medir(pares), quedan = [];
    for (let o = 0; o < P.length; o += 6) if (!sinPuntos(...pares[P[o]])) quedan.push(...P.subarray(o, o + 6));
    return Float64Array.from(quedan);
  };
  const geo = await union.geometria(L.fotos, { medir, afinar: union.afinar });
  const otra = await union.quitarCurva(geo, union.afinar);
  return { fotos: L.fotos, verdad: L.verdad, geo, otra, siempre: L.contra(geo.ms).peor, derecha: L.contra(otra.ms).peor };
}

test('una lámina enorme se endereza si el teléfono estuvo fijo o tembló un poco', async () => {
  const azar = crearAzar(3), temblor = Array.from({ length: 300 }, () => (azar() - 0.5) * 0.004);
  for (const [que, giro] of [['fijo', () => 0], ['con temblor', k => temblor[k]]]) {
    const { otra, siempre, derecha } = await unirDoblada(giro);
    assert.ok(siempre > 15, `${que}: tenía que llegar curvada, y la peor queda a ${siempre}`);
    assert.ok(otra.encaja, `${que}: tenía que encajar`);
    assert.ok(derecha < 3, `${que}: la peor pasó de ${siempre} a ${derecha}`);
  }
});

test('si el teléfono se volvió a montar a la mitad, la lámina enderezada no encaja', async () => {
  const { otra } = await unirDoblada((k, n) => (k > n / 2 ? 0.06 : 0));
  assert.ok(!otra.encaja, 'no debía ofrecerla');
});

test('lo que se anotó sigue señalando el mismo lugar cuando la lámina cambia de forma', async () => {
  const { fotos, geo, otra } = await unirDoblada(() => 0), azar = crearAzar(5);
  const lugares = ms => ms.map((m, k) => [fotos[k].id, m.x, m.y]);
  const ida = union.mudanza(lugares(geo.ms), lugares(otra.ms)), vuelta = union.mudanza(lugares(otra.ms), lugares(geo.ms));
  let corrida = 0;
  for (let q = 0; q < 200; q++) { // un punto cualquiera de una foto cualquiera, visto en las dos formas
    const k = Math.floor(azar() * fotos.length), [px, py] = [azar(), azar()].map(v => (v - 0.5) * 400);
    const en = m => [m.x + m.a * px + m.b * py, m.y + m.c * px + m.d * py], [x, y] = en(geo.ms[k]), [u, v] = en(otra.ms[k]);
    const [a, b] = ida(x, y), [c, d] = vuelta(a, b);
    assert.ok(Math.hypot(a - u, b - v) < 4, `en la foto ${k + 1} se apartó ${Math.hypot(a - u, b - v).toFixed(1)} píxeles`);
    assert.ok(Math.hypot(c - x, d - y) < 1, `ida y vuelta: ${Math.hypot(c - x, d - y).toFixed(2)}`);
    corrida = Math.max(corrida, Math.hypot(u - x, v - y));
  }
  assert.ok(corrida > 15, `la prueba no movió nada: ${corrida}`);
});

/** Cuánto se aparta cada foto de donde la pondrían las que tiene al lado, sin contar las que se están mirando. */
function costura(ms, { pares, verdad }, cuales) {
  return cuales.map(k => {
    const al = pares.filter(p => p.includes(k)).map(([i, j]) => (i === k ? j : i)).filter(j => !cuales.includes(j));
    if (al.length < 2) return null;
    const llevar = union.semejanza(al.map(j => ({ x: verdad[j].x, y: verdad[j].y, u: ms[j].x, v: ms[j].y, w: 1 })));
    const [x, y] = llevar(verdad[k].x, verdad[k].y);
    return [ms[k].x - x, ms[k].y - y];
  }).filter(Boolean);
}

test('al enderezar, una foto sin puntos iguales sigue junto a sus vecinas', async () => {
  const solas = [5, 22, 153, 292], { verdad, geo, otra } = await unirDoblada(() => 0, {
    sinPuntos: (i, j) => solas.includes(i) || solas.includes(j),
  });
  const de = { pares: geo.pares, verdad }, antes = costura(geo.ms, de, solas), ahora = costura(otra.ms, de, solas);
  solas.forEach((k, n) => {
    const cambio = Math.hypot(...ahora[n]) - Math.hypot(...antes[n]);
    assert.ok(cambio < 2, `la foto ${k + 1} se apartó ${cambio.toFixed(1)} píxeles más`);
  });
});

test('al enderezar, dos partes sin puntos iguales entre sí siguen una junto a la otra', async () => {
  const parte = k => k >= 160, dos = Array.from({ length: 140 }, (_, k) => 160 + k);
  const { verdad, geo, otra } = await unirDoblada(() => 0, { sinPuntos: (i, j) => parte(i) !== parte(j) });
  const medio = L => [0, 1].map(eje => L.reduce((s, q) => s + q[eje], 0) / L.length), de = { pares: geo.pares, verdad };
  const [antes, ahora] = [geo.ms, otra.ms].map(ms => medio(costura(ms, de, dos)));
  const cambio = Math.hypot(...ahora) - Math.hypot(...antes);
  assert.ok(Math.abs(cambio) < 2, `la costura cambió ${cambio.toFixed(1)} píxeles`);
});

test('si dos fragmentos se juntan, cada etiqueta se va con el suyo, aunque además gire todo', () => {
  const uno = [], dos = [], azar = crearAzar(5);
  for (let j = 0; j < 14; j++) for (let i = 0; i < 15; i++) uno.push([uno.length + 1, i * 420, j * 420]);
  for (let j = 4; j < 10; j++) for (let i = 0; i < 6; i++) dos.push([1000 + dos.length, 6900 + i * 420, j * 420]);
  const casos = [['lejos', 0, 1, -9000, 3000], ['girando', 0.4, 0.97, 300, -340], ['muy poco', 0, 1, -50, 30]];
  for (const [que, giro, tam, lejos, cerca] of casos) {
    const c = tam * Math.cos(giro), s = tam * Math.sin(giro);
    const llevar = (x, y, dx, dy) => [c * x - s * y + dx, s * x + c * y + dy];
    const mover = (L, dx, dy) => L.map(([id, x, y]) => [id, ...llevar(x, y, dx, dy)]);
    const a = union.mudanza([...uno, ...dos], [...mover(uno, 0, 0), ...mover(dos, lejos, cerca)]);
    for (const [L, dx, dy] of [[uno, 0, 0], [dos, lejos, cerca]]) {
      for (let n = 0; n < 1500; n++) { // un punto cualquiera de una foto cualquiera
        const [, cx, cy] = L[Math.floor(azar() * L.length)];
        const x = cx + (azar() - 0.5) * 630, y = cy + (azar() - 0.5) * 630, [u, v] = a(x, y), [p, q] = llevar(x, y, dx, dy);
        const e = Math.hypot(u - p, v - q);
        assert.ok(e < 0.01, `${que}, en ${x.toFixed(0)}, ${y.toFixed(0)} quedó a ${e.toFixed(1)} píxeles`);
      }
    }
  }
  const sola = union.mudanza([[1, 100, 100]], [[1, 150, 90]]); // con una sola foto en común, va con ella
  assert.deepEqual(sola(110, 120), [160, 110]);
  assert.deepEqual(union.mudanza([[1, 0, 0]], [[2, 5, 5]])(7, 8), [7, 8], 'sin ninguna en común no se mueve');
});

test('una lámina enderezada sabe dónde va cada foto, también las que se tomaron después', async () => {
  const { fotos, geo, otra } = await unirDoblada(() => 0), con = ms => fotos.map((f, n) => ({ id: f.id, ...ms[n] }));
  const sin = new Set([40, 41, 187, 299]), estan = con(otra.ms).filter(f => !sin.has(f.id - 1));
  const siempre = con(geo.ms).filter(f => !sin.has(f.id - 1));
  const l = { derecha: true, lugares: lugares.crear(estan, siempre) }, L = lugares.enSuLugar(l, fotos);
  L.forEach((f, n) => {
    const e = Math.hypot(f.gx - otra.ms[n].x, f.gy - otra.ms[n].y);
    assert.ok(e < (sin.has(n) ? 12 : 0.01), `la foto ${f.id} quedó a ${e.toFixed(1)} píxeles`);
    assert.deepEqual([f.ang, f.esc, f.forma], [0, 0, fotos[n].forma]);
  });
  const lejos = Math.max(...fotos.map((f, n) => Math.hypot(f.gx - otra.ms[n].x, f.gy - otra.ms[n].y)));
  assert.ok(lejos > 20, `la prueba no movió nada: ${lejos}`);
  assert.equal(lugares.enSuLugar({ lugares: l.lugares }, fotos), fotos, 'sin enderezar no se toca nada');
});

test('lo anotado pasa de una copia a la lámina, esté enderezada cualquiera de las dos', async () => {
  const { fotos, geo, otra } = await unirDoblada(() => 0), con = ms => fotos.map((f, n) => ({ id: f.id, ...ms[n] }));
  const derecha = { derecha: true, lugares: lugares.crear(con(otra.ms), con(geo.ms)) }, normal = { derecha: false };
  const en = (ms, k) => ({ x: ms[k].x + ms[k].a * 90 + ms[k].b * -40, y: ms[k].y + ms[k].c * 90 + ms[k].d * -40 });
  const poner = ms => ({
    notas: [{ ...en(ms, 280), n: 'Túbulo', d: 'x' }], medidas: [[en(ms, 281), en(ms, 299)]],
    detalles: [{ lam: 'h', x: en(ms, 290).x - 50, y: en(ms, 290).y - 30, w: 100, h: 60, conf: 0.9 }],
  });
  for (const [de, a, desde, hasta] of [[normal, derecha, geo.ms, otra.ms], [derecha, normal, otra.ms, geo.ms]]) {
    const q = lugares.mudarAnotado(poner(desde), lugares.entre(de, a)), debe = poner(hasta);
    const cerca = (p, o, que) => assert.ok(Math.hypot(p.x - o.x, p.y - o.y) < 1.5, `${que}: ${JSON.stringify([p, o])}`);
    cerca(q.notas[0], debe.notas[0], 'la etiqueta');
    q.medidas[0].forEach((p, i) => cerca(p, debe.medidas[0][i], 'la medida'));
    cerca(q.detalles[0], debe.detalles[0], 'el detalle');
    assert.deepEqual([q.notas[0].n, q.notas[0].d, q.detalles[0].w, q.detalles[0].conf], ['Túbulo', 'x', 100, 0.9]);
  }
  assert.equal(lugares.entre(normal, {}), null, 'dos normales no se tocan');
  assert.deepEqual(lugares.sanear({ derecha: true, lugares: { ids: [1], pos: [1, 2], antes: [1, 2] } }), {});
  assert.deepEqual(Object.keys(lugares.sanear(derecha)), ['derecha', 'lugares']);
});

test('un color quemado se deduce igual que comparando con todas las fotos cada vez', () => {
  for (const s of SEMILLAS) {
    const azar = crearAzar(s), n = 60;
    const crear = () => [0, 1, 2].map(() => ({ brillo: new Float64Array(n), datos: new Uint16Array(n) }));
    const a = crear(), b = crear();
    a.forEach((c, k) => {
      c.datos.forEach((_, i) => { c.datos[i] = b[k].datos[i] = azar() < 0.4 ? azar() * 30 : 100 + azar() * 60; });
      c.brillo.forEach((_, i) => { c.brillo[i] = b[k].brillo[i] = azar(); });
    });
    const firme = (c, k) => c.datos[k] >= 0.4 * Math.max(...a.map(q => q.datos[k]));
    for (const c of a) {
      for (let k = 0; k < n; k++) {
        if (firme(c, k)) continue;
        const guia = a.reduce((p, q) => (q.datos[k] > p.datos[k] ? q : p)), L = [];
        for (let q = 0; q < n; q++) if (firme(c, q) && firme(guia, q)) L.push(c.brillo[q] - guia.brillo[q]);
        L.sort((p, q) => p - q);
        c.brillo[k] = guia.brillo[k] + (L.length ? L[L.length >> 1] : 0);
      }
    }
    union.completar(b).forEach((c, k) => mismos(c.brillo, a[k].brillo, `color ${k}`));
  }
});

test('reducir una foto por cuadros da lo mismo que píxel por píxel', () => {
  const { F, G, C } = union;
  for (const s of SEMILLAS) {
    const azar = crearAzar(s), p = Uint8ClampedArray.from({ length: F * F * 4 }, () => azar() * 256);
    const gris = new Float32Array(G * G), chica = new Float32Array(C * C * 3);
    for (let y = 0; y < F; y++) {
      for (let x = 0; x < F; x++) {
        const k = (y * F + x) * 4, q = ((y >> 4) * C + (x >> 4)) * 3;
        gris[(y >> 1) * G + (x >> 1)] += (0.3 * p[k] + 0.59 * p[k + 1] + 0.11 * p[k + 2]) / 4;
        for (let c = 0; c < 3; c++) chica[q + c] += p[k + c] / 256;
      }
    }
    const r = union.reducir(p);
    mismos(r.gris, gris, 'gris');
    mismos(r.chica, chica, 'color');
  }
});

test('enderezar deja cada píxel donde dice la fórmula del lente', () => {
  const azar = crearAzar(7), g = imagen(64, azar), f = [-0.022, 0.052, -0.004], o = lente.enderezar(g, 64, f);
  for (const k of [0, 77, 2080, 4095, 1234]) {
    const u = ((k % 64) + 0.5 - 32) / 32, v = (Math.floor(k / 64) + 0.5 - 32) / 32;
    const e = lente.inverso(f, u, v);
    const dentro = q => Math.max(0, Math.min(64 - 1.001, q)), X = dentro(u * e * 32 + 31.5);
    const Y = dentro(v * e * 32 + 31.5);
    const a = Math.floor(Y) * 64 + Math.floor(X), p = Math.fround(X - Math.floor(X));
    const q = Math.fround(Y - Math.floor(Y));
    const v1 = g[a] * (1 - p) + g[a + 1] * p, v2 = g[a + 64] * (1 - p) + g[a + 65] * p;
    assert.equal(o[k], Math.fround(v1 * (1 - q) + v2 * q), `píxel ${k}`);
  }
});

test('unas fotos revueltas encuentran su lugar, y una ajena se queda fuera', () => {
  const n = 12, op = { forma: [0, 0, 0], ...globalThis.medidasPara(n) };
  const lamina = globalThis.crearLaminaGrande({ semilla: 7, ...op });
  const otra = globalThis.crearLaminaGrande({ semilla: 90, ...op });
  const L = lamina.recorrido(n, 380), azar = crearAzar(4);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [L[i], L[j]] = [L[j], L[i]];
  }
  const grises = [...L.map(q => lamina.lectura(q, 0.9 + azar() * 0.2).g128), otra.lectura(L[0]).g128];
  const S = new registro.Sueltas(grises), pares = [];
  for (let i = 0; i <= n; i++) for (let j = i + 1; j <= n; j++) pares.push([i, j]);
  const { pos, grupo } = S.juntar(S.comparar(pares));
  assert.equal(new Set(grupo.slice(0, n)).size, 1, 'las doce de la misma lámina van juntas');
  assert.notEqual(grupo[n], grupo[0], 'la de otra lámina no');
  const [a, b] = [0, 1].map(k => L.map((q, i) => pos[i][k] * 5 - (k ? q.y : q.x)).sort((x, y) => x - y)[n >> 1]);
  const peor = Math.max(...L.map((q, i) => Math.hypot(pos[i][0] * 5 - q.x - a, pos[i][1] * 5 - q.y - b)));
  assert.ok(peor < 5, `la peor se aparta ${peor.toFixed(1)} píxeles`);
});

test('la suma de comprobación de los .zip no cambió al leer de a ocho bytes', () => {
  const lenta = bytes => {
    let c = 0xffffffff;
    for (const b of bytes) {
      c ^= b;
      for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    return (c ^ 0xffffffff) >>> 0;
  };
  assert.equal(zip.crc32(new TextEncoder().encode('123456789')), 0xcbf43926); // el valor que publica la norma
  const azar = crearAzar(5);
  for (let n = 0; n < 40; n++) {
    const b = Uint8Array.from({ length: n }, () => azar() * 256);
    assert.equal(zip.crc32(b), lenta(b), `${n} bytes`);
  }
});

test('el ocular se encuentra sin ordenar toda la imagen', () => {
  const N = ocular.N, azar = crearAzar(3);
  const g = Float32Array.from({ length: N * N }, (_, k) => {
    const d = Math.hypot((k % N) - 60, Math.floor(k / N) - 66);
    return (d < 48 ? 170 : 8) + azar() * 9;
  });
  const antes = g.slice(), c = ocular.buscar(g);
  mismos(g, antes, 'la imagen no se toca');
  assert.ok(Math.abs(c.x * N - 60.5) < 1 && Math.abs(c.y * N - 66.5) < 1 && Math.abs(c.r * N - 48) < 1.5, JSON.stringify(c));
});
