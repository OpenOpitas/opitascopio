/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Enderezar una lámina, tocando los botones como una persona. Con doce fotos y no con doscientas, y con una curva
   puesta a propósito: aquí se prueba la pantalla y que nada de lo anotado se corra. Las cuentas se prueban en
   piezas.test.mjs y con «comparar --derecha». Se usa con /?bolsillo: cargar lamina-grande.js y este fichero, y llamar
   probarCurva(). Deja el resultado en window.RES. */
window.probarCurva = async () => {
  const R = (window.RES = { pasos: [], errores: [] });
  addEventListener('error', e => R.errores.push(`${e.message} ${e.filename?.split('/').pop()}:${e.lineno}`));
  addEventListener('unhandledrejection', e => R.errores.push(String(e.reason?.stack ?? e.reason)));
  const { app: A, sesion: Se, almacen: Al, union: U } = Opitascopio, { Mosaico } = Opitascopio.mosaico;
  const $ = s => document.querySelector(s), d = ms => new Promise(ok => { setTimeout(ok, ms); });
  const tx = s => $(s)?.innerText.replace(/\s+/g, ' ').trim() ?? '';
  const hasta = async (f, que, tope = 60000) => {
    for (const t = performance.now(); performance.now() - t < tope; await d(60)) {
      const v = await f();
      if (v) return v;
    }
    throw new Error(`No apareció: ${que}. Se ve: ${tx('#app').slice(0, 200)}`);
  };
  const toca = async s => (await hasta(() => $(s) && !$(s).disabled && $(s), s)).click();
  const cierto = (v, que) => { if (!v) throw new Error(que); };
  const cerca = (a, b, tope, que) => {
    const e = Math.hypot(a.x - b.x, a.y - b.y);
    cierto(e < tope, `${que}: a ${e.toFixed(1)} píxeles`);
  };
  const paso = nombre => { R.pasos.push(R.ahora = nombre); };
  const enDisco = async id => (await Al.todas()).find(q => q.id === id);
  const cuadros = async l => {
    const L = new Map();
    for (const k of (await Al.clavesTeselas(l.id)).sort()) {
      const b = new Uint8Array(await (await Al.leerTesela(l.id, k)).arrayBuffer());
      L.set(k.slice(k.indexOf('/')), b.reduce((h, v) => Math.imul(h ^ v, 16777619), 2166136261) >>> 0);
    }
    return JSON.stringify([...L]);
  };

  /** Escanea una lámina inventada con el motor de verdad y la deja abierta. */
  async function escanear(n) {
    const lam = crearLaminaGrande({ semilla: 7, ...medidasPara(n) }), L = lam.recorrido(n), cv = A.lz(640);
    const l = Se.nueva({
      nombre: 'Enorme', tin: 'H&E', M: 10, guiado: false, seriados: false, real: true, sinFuente: true,
    });
    const S = await Se.abrir(l, { ...Se.fuenteQuieta(l), upp: 2 }), { motor } = S;
    const nitido = { listo: true, copiar: [], orden: null, fase: 'ok' };
    motor.foco.evaluar = () => nitido;
    motor.f = nitido;
    motor.aj.auto = false;
    let t = 0, lugar = L[0];
    for (const [k, q] of L.entries()) {
      const de = { ...lugar };
      for (const c of k ? [0.06, 0.22, 0.45, 0.7, 0.9, 1, 1, 1] : [1, 1, 1]) {
        lugar = { x: de.x + (q.x - de.x) * c, y: de.y + (q.y - de.y) * c };
        motor.procesar(lam.lectura(lugar), t += 1 / 15);
      }
      const f = motor.capturar(motor.lec, { forzar: true });
      cierto(f, `no se tomó la foto ${k + 1}`);
      cv.getContext('2d').putImageData(new ImageData(lam.foto(lugar), 640, 640), 0, 0);
      await Se.guardarFoto(f, cv, S);
    }
    return S;
  }

  // la curva de esta prueba es unas veinte veces más fuerte que una real, donde lo anotado se aparta 1 píxel como mucho
  const HOLGURA = 6;
  const { MUCHAS } = U, { sinCurva } = Mosaico.prototype;
  U.MUCHAS = 5;
  Mosaico.prototype.sinCurva = async function (_, m = this.medido) { // una curva conocida, de unos 60 píxeles
    const de = m.geo.ms[0], c = 0.03 / 1500;
    return (m.otra ??= {
      ...m.geo, encaja: true, ms: m.geo.ms.map(q => {
        const x = q.x - de.x, y = q.y - de.y, g = c * x, [co, se] = [Math.cos(g), Math.sin(g)];
        return {
          ...q, x: q.x - c * x * y * 2, y: q.y + c * x * x, a: co * q.a - se * q.c, b: co * q.b - se * q.d,
          c: se * q.a + co * q.c, d: se * q.b + co * q.d,
        };
      }),
    });
  };
  try {
    await hasta(() => A.E.actual, 'la primera pantalla');
    $('[data-a=sinInstalar]')?.click();
    Object.assign(A.aj, { modo: 'experto', sinInstalar: true });
    const S = await escanear(12), { l, mos } = S;
    A.ir('unir');
    await hasta(() => $('[data-a=curvaVer]'), 'la oferta de enderezar');
    cierto(!l.derecha && !l.lugares, 'sin pedirlo, no debía cambiar nada');
    const borde = (s, lado) => $(s).getBoundingClientRect()[lado];
    await hasta(() => borde('[data-a=curvaVer]', 'bottom') <= borde('.pie', 'top'), 'el botón, sin tener que buscarlo', 5000);
    const primera = await cuadros(l), sinTocar = structuredClone(await enDisco(l.id));
    cierto(!('derecha' in sinTocar) && !('lugares' in sinTocar), 'la ficha debía quedar como en las demás láminas');
    paso('unida como siempre');

    // lo que una persona pudo poner encima, cada cosa sobre una foto distinta
    const { ms } = mos.medido.geo, sobre = (m, px, py) => ({ x: m.x + m.a * px + m.b * py, y: m.y + m.c * px + m.d * py });
    const antes = {
      nota: sobre(ms[3], 90, -60), a: sobre(ms[7], -100, 40), b: sobre(ms[7], 80, 90), detalle: sobre(ms[6], 20, 30),
      punto: sobre(ms[5], 50, -20),
    };
    await Al.cambiar(l, {
      notas: [{ ...antes.nota, n: 'Túbulo', d: 'Redondo', mia: true }], medidas: [[antes.a, antes.b]],
      detalles: [{ lam: 'otra', M: 40, x: antes.detalle.x - 40, y: antes.detalle.y - 30, w: 80, h: 60, conf: 0.9 }],
    });
    const hija = Se.nueva({ nombre: 'Detalle', tin: 'H&E', M: 40, padre: l.id, punto: antes.punto });

    await toca('[data-a=curvaVer]');
    await hasta(() => $('#cvC')?.width > 100, 'el dibujo');
    const foto = () => $('#cvC').toDataURL().length, regla = $('#crC');
    const mover = v => {
      regla.value = v;
      regla.dispatchEvent(new Event('input'));
      return $('#cvC').toDataURL();
    };
    cierto(foto() > 5000 && mover(0) !== mover(100), 'el dibujo tenía que cambiar al mover la regla');
    cierto(/exagerada \d+ veces/.test(tx('.velo')) && /estuvo fijo/.test(tx('.velo')), 'falta la explicación');
    await toca('[data-a=curvaNo]');
    await d(200);
    cierto(!$('.velo') && !l.derecha && await cuadros(l) === primera, 'al decir que no, nada debía cambiar');
    paso('decir que no');

    Al.simularLleno = true; // no cabe otro lienzo
    await toca('[data-a=curvaVer]');
    await toca('[data-a=curvaSi]');
    await hasta(() => /quedó como estaba/.test(tx('#aviso')), 'el aviso de que no cabe');
    Al.simularLleno = false;
    cierto(!l.derecha && await cuadros(l) === primera, 'sin espacio, tenía que quedar como estaba');
    paso('sin espacio');

    await toca('[data-a=curvaVer]');
    await toca('[data-a=curvaSi]');
    await d(30);
    cierto(!$('[data-a=curvaVer]') && $('#ab').disabled, 'mientras trabaja, no se debía poder pedir otra vez');
    await hasta(() => $('[data-a=curvaVolver]') && !$('#ab').disabled, 'la lámina derecha');
    const otra = mos.medido.otra.ms, guardada = await enDisco(l.id);
    const debe = {
      nota: sobre(otra[3], 90, -60), a: sobre(otra[7], -100, 40), b: sobre(otra[7], 80, 90),
      detalle: sobre(otra[6], 20, 30), punto: sobre(otra[5], 50, -20),
    };
    cierto(Math.hypot(debe.detalle.x - antes.detalle.x, debe.detalle.y - antes.detalle.y) > 10, 'la prueba no movió nada');
    for (const [donde, q] of [['en la memoria', l], ['en el disco', guardada]]) {
      cierto(q.derecha === true && q.lugares.ids.length === 12, `${donde} no quedó anotada como derecha`);
      cerca(q.notas[0], debe.nota, HOLGURA, `la etiqueta, ${donde}`);
      cerca(q.medidas[0][0], debe.a, HOLGURA, `la medida, ${donde}`);
      cerca(q.medidas[0][1], debe.b, HOLGURA, `la otra punta de la medida, ${donde}`);
      const c = q.detalles[0];
      cerca({ x: c.x + c.w / 2, y: c.y + c.h / 2 }, debe.detalle, HOLGURA, `el detalle, ${donde}`);
      cierto(q.notas[0].n === 'Túbulo' && q.notas[0].d === 'Redondo' && c.conf === 0.9, `${donde} se perdió algo`);
    }
    cerca(hija.punto, debe.punto, HOLGURA, 'el detalle que falta por escanear');
    cierto(await cuadros(l) !== primera, 'el lienzo tenía que cambiar');
    cierto((await Al.clavesTeselas(l.id)).every(k => k.startsWith(`${l.gen}/`)), 'quedaron cuadros del lienzo anterior');
    const f = await Opitascopio.visor.fuente(l);
    for (const [n, q] of (await f.detalles()).entries()) cerca({ x: q.gx, y: q.gy }, otra[n], 0.1, `el marco de la foto ${q.id}`);
    paso('enderezada, con lo anotado en su sitio');

    await toca('[data-a=curvaVolver]');
    await hasta(() => $('[data-a=curvaVer]') && !$('#ab').disabled, 'como estaba');
    cierto(await cuadros(l) === primera, 'al volver, el lienzo no quedó idéntico al primero');
    cierto(!l.derecha && !l.lugares, 'seguía anotada como derecha');
    cerca(l.notas[0], antes.nota, 1, 'la etiqueta, al volver');
    cerca(l.medidas[0][1], antes.b, 1, 'la medida, al volver');
    paso('de vuelta, idéntica');

    await toca('[data-a=curvaVer]');
    await toca('[data-a=curvaSi]');
    await d(30);
    A.ir('laminas'); // se arrepiente y sale a la mitad
    await d(1500);
    await hasta(async () => (await Al.clavesTeselas(l.id)).every(k => k.startsWith(`${l.gen}/`)), 'que se limpie lo empezado');
    const mitad = await enDisco(l.id);
    cierto(Boolean(mitad.derecha) === Boolean(l.derecha), 'la memoria y el disco no dicen lo mismo');
    cerca(mitad.notas[0], l.derecha ? debe.nota : antes.nota, HOLGURA, 'la etiqueta, al salir a la mitad');
    paso('salir a la mitad');

    // otro día: se vuelve a unir desde el menú y se respeta lo que se eligió
    await Se.cerrar();
    if (!l.derecha) await Al.cambiar(l, { derecha: true, lugares: guardada.lugares, notas: guardada.notas });
    A.ir('laminas');
    await toca(`[data-a=menu][data-id="${l.id}"]`);
    cierto(/Volver a unir o enderezar/.test(tx('.men')), 'falta en el menú');
    await toca('[data-a=unirla2]');
    await hasta(() => $('#rv'), 'revisar');
    await toca('[data-ir=unir]');
    await hasta(() => $('[data-a=curvaVolver]') && !$('#ab').disabled, 'que recuerde la elección');
    cierto(l.derecha === true, 'tenía que seguir derecha');
    cerca(l.notas[0], debe.nota, HOLGURA, 'la etiqueta, otro día');
    await toca('#ab');
    await hasta(() => $('#vc')?.width > 100, 'el visor');
    paso('otro día la recuerda');
    R.bien = true;
  } catch (e) {
    R.fallo = e.message;
  }
  U.MUCHAS = MUCHAS;
  Mosaico.prototype.sinCurva = sinCurva;
  R.fin = true;
  return R;
};
