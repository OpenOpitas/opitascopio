/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Organizar fotos que la persona ya tenía, tomadas por el ocular y en cualquier orden: la app encuentra
   dónde va cada una comparando su contenido. Las fotos no se suben ni se guardan hasta que se abre el
   lienzo. */
(() => {
  const A = Opitascopio.app;
  const { $, raiz, num, plural, tono, avisar, cargando, cab, P, E, ir, vigente, espera, quieto, lz } = A;
  const Se = Opitascopio.sesion, Ob = Opitascopio.obreros, { mascaraFija } = Opitascopio.registro, F = 640;
  const TOPE = 400; // más fotos de una vez no caben en la pantalla ni en la paciencia de nadie
  const TODAS = 60; // hasta aquí se comparan todas con todas
  const CADA_UNA = 14; // con más, cada una solo con las que más se le parecen en muy pequeño
  const BLOQUE = 8;

  /* ================= encontrar el lugar ================= */

  /** Un trabajo de los obreros. Si uno se cayó, al que lo reemplaza hay que darle otra vez las fotos. */
  async function pedir(tarea, datos, monton) {
    try {
      return await Ob.hacer(tarea, datos);
    } catch (e) {
      if (!/sin empezar/.test(e.message)) throw e;
      await Ob.todos('sueltas', monton);
      return Ob.hacer(tarea, datos);
    }
  }

  /** Reparte una lista en grupos, los hace a la vez y junta los resultados en orden. */
  async function repartir(grupos, hacer, avance) {
    let hechos = 0;
    return Promise.all(grupos.map(async g => {
      const r = await hacer(g);
      avance(++hechos / grupos.length);
      return r;
    }));
  }

  const enGrupos = (L, n) => (
    Array.from({ length: Math.ceil(L.length / n) }, (_, k) => L.slice(k * n, k * n + n)));

  /** Todas las parejas, por cuadros de 8 x 8 fotos: así cada obrero vuelve a usar las que ya preparó. */
  function todasLasParejas(n) {
    const grupos = [];
    for (let a = 0; a < n; a += BLOQUE) {
      for (let b = a; b < n; b += BLOQUE) {
        const g = [];
        for (let i = a; i < Math.min(n, a + BLOQUE); i++) {
          for (let j = Math.max(i + 1, b); j < Math.min(n, b + BLOQUE); j++) g.push([i, j]);
        }
        if (g.length) grupos.push(g);
      }
    }
    return grupos;
  }

  /** Con muchas fotos: una mirada rápida a todas las parejas y, de cada foto, las que más se le parecen. */
  async function prometedoras(n, monton, avance) {
    const filas = enGrupos(Array.from({ length: n - 1 }, (_, i) => i), BLOQUE);
    const notas = Array.from({ length: n }, () => []);
    const partes = await repartir(filas, g => pedir('cribar', { filas: g }, monton), avance);
    partes.forEach((parte, k) => parte.forEach((v, q) => {
      const i = filas[k][q];
      v.forEach((nota, d) => {
        notas[i].push([nota, i + 1 + d]);
        notas[i + 1 + d].push([nota, i]);
      });
    }));
    const vale = new Set();
    notas.forEach((L, i) => {
      L.sort((a, b) => b[0] - a[0]);
      for (const [, j] of L.slice(0, CADA_UNA)) vale.add(Math.min(i, j) * n + Math.max(i, j));
    });
    return [...vale].sort((a, b) => a - b).map(k => [Math.floor(k / n), k % n]);
  }

  /** Dónde va cada foto. avance(qué, fracción, uniones). Devuelve null si se dejó de querer. */
  async function buscarLugares(grises, { avance, sigue }) {
    const n = grises.length, monton = { grises, tapa: mascaraFija(grises) };
    let uniones = [];
    const comparar = async grupos => {
      const cuantas = grupos.reduce((s, g) => s + g.length, 0);
      const una = g => (sigue() ? pedir('parejas', { pares: g }, monton) : []);
      const partes = await repartir(grupos, una, p => {
        avance(`Comparando ${num(Math.round(p * cuantas))} de ${num(cuantas)} parejas`, p, uniones.length);
      });
      uniones = [...uniones, ...partes.flat()].sort((a, b) => a.i - b.i || a.j - b.j);
    };
    const juntar = () => pedir('juntar', { uniones }, monton);
    try {
      await Ob.todos('sueltas', monton);
      if (n <= TODAS) {
        await comparar(todasLasParejas(n));
        return sigue() ? await juntar() : null;
      }
      const lista = await prometedoras(n, monton, p => avance(`Mirando ${num(n)} fotos`, p, 0));
      if (!sigue()) return null;
      await comparar(enGrupos(lista, 48));
      const r = await juntar(), fuera = sueltasDe(r.grupo);
      if (!sigue()) return null;
      if (!fuera.length || fuera.length > 40) return r;
      // a las que quedaron fuera se les da otra oportunidad, ahora sí con todas
      const ya = new Set(lista.map(([i, j]) => i * n + j)), resto = [];
      for (const a of fuera) {
        for (let b = 0; b < n; b++) {
          const k = Math.min(a, b) * n + Math.max(a, b);
          if (a === b || ya.has(k)) continue;
          ya.add(k);
          resto.push([Math.min(a, b), Math.max(a, b)]);
        }
      }
      await comparar(enGrupos(resto, 48));
      return sigue() ? await juntar() : null;
    } finally {
      Ob.todos('acabar', null).catch(() => {});
    }
  }

  function grupoMayor(grupo) {
    const cuantas = new Map();
    for (const g of grupo) cuantas.set(g, (cuantas.get(g) ?? 0) + 1);
    return [...cuantas].sort((a, b) => b[1] - a[1])[0];
  }
  const sueltasDe = grupo => {
    const [mayor] = grupoMayor(grupo);
    return grupo.map((g, i) => (g === mayor ? -1 : i)).filter(i => i >= 0);
  };

  /* ================= las fotos ================= */

  /** El cuadrado del centro, a 640. */
  async function abrirFichero(fichero) {
    const im = await createImageBitmap(fichero), s = Math.min(im.width, im.height), c = lz(F);
    c.getContext('2d').drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, F, F);
    im.close();
    return c;
  }

  /** Lo que se conserva de cada foto mientras se organiza: una miniatura y la imagen pequeña con que se
      compara. Entera pesa 1,6 MB, así que se vuelve a abrir cuando haga falta. */
  function anotar(cv, datos) {
    const el = lz(160);
    el.getContext('2d').drawImage(cv, 0, 0, 160, 160);
    return { ...datos, el, g: Opitascopio.lector.leer(cv, { parches: false }).g128 };
  }

  /** Veinte fotos simuladas en desorden, con dos trampas: una borrosa y otra de un tejido distinto. */
  async function tomarEjemplos(r, viva) {
    const { Microscopio } = Opitascopio.microscopio, op = { objetivo: 20, telefono: 'fijo' }, L = [];
    const s = new Microscopio({ ...op, muestra: 'colon', semilla: Date.now() % 900 + 2 });
    const o = new Microscopio({ ...op, muestra: 'rinon' });
    const toma = (m, x, y, dz) => {
      m.ir(x, y);
      m.z = m.plano(x, y) + dz;
      m.vib = 0;
      for (let i = 0; i < 2; i++) {
        m.paso(.03);
        m.cuadro();
      }
      const c = lz(F);
      c.getContext('2d').drawImage(m.cuadro(), 0, 0);
      return c;
    };
    const agregar = (cv, datos) => L.push(anotar(cv, { ...datos, abrir: async () => cv }));
    for (let j = 0; j < 4 && viva(); j++) {
      for (let i = 0; i < 5; i++) {
        const x = 860 + i * 440 + (r() - .5) * 80, y = 480 + j * 430 + (r() - .5) * 80;
        agregar(toma(s, x, y, j * 5 + i === 7 ? 16 : 0), { x, y });
      }
    }
    if (viva()) agregar(toma(o, 1500, 1200, 0), { ajena: true });
    s.liberar();
    o.liberar();
    for (let i = L.length - 1; i > 0; i--) {
      const j = r() * (i + 1) | 0;
      [L[i], L[j]] = [L[j], L[i]];
    }
    return L;
  }

  /** Crea la lámina con las que encontraron lugar. */
  async function armar(ok, uniones, viva) {
    cargando('Armando el lienzo');
    if (!await Opitascopio.espacio.dejarLibre(() => armar(ok, uniones, viva))) return;
    const sim = { muestra: 'colon', equipo: 'investigacion', telefono: 'fijo' };
    const datos = { nombre: 'Fotos organizadas', tin: 'Otra', M: 20, guiado: true, sinFuente: true, sim };
    const l = Se.nueva(datos);
    // no se sabe con qué aumento se tomaron: la escala es la que daría la cámara, y siempre se muestra como aproximada
    const upp = (Se.perfil().fn / l.M) * 1000 / F / 1.4;
    const S = await Se.abrir(l, { ...Se.fuenteQuieta(l), upp });
    const m = S.motor, medidor = new Opitascopio.nitidez.Medidor();
    const numero = new Map(ok.map((q, i) => [q.i, i + 1]));
    for (const [n, q] of ok.entries()) {
      if (Se.S !== S) return; // se abrió otra; si solo se cambió de pantalla, se termina igual
      const cv = await q.f.abrir(), lec = Opitascopio.lector.leer(cv);
      const nz = medidor.medir(lec.parches, {}).zonas.map(v => v.v);
      const suyas = uniones.filter(u => u.j === q.i && numero.has(u.i));
      const f = {
        id: n + 1, isla: 1, gx: q.x, gy: q.y, ang: 0, esc: 0, forma: [0, 0, 0], nz, gan: 1, t: Date.now(),
        mala: nz.filter(v => v != null && v < .3).length >= 3,
        tej: Uint8Array.from(m.det.tejido(lec.rgb, 2)), g128: Uint8Array.from(lec.g128),
        uniones: suyas.map(u => ({ con: numero.get(u.i), dx: u.dx * 5, dy: u.dy * 5, w: u.w, v: u.v })),
      };
      m.fotos.push(f);
      m.sig = n + 2;
      await Se.guardarFoto(f, cv, S);
      cv.width = 0;
      if (n % 10 === 9 && viva()) cargando(`Armando el lienzo, ${n + 1} de ${ok.length} fotos`);
    }
    m.replan();
    await Se.guardar().catch(() => {});
    if (!viva()) return;
    ir('revisar');
    if (S.sinGuardar.size) {
      const cuantas = plural(S.sinGuardar.size, 'foto', 'fotos');
      avisar(`No se pudieron guardar ${cuantas}. No cierres la app: libera espacio y une`);
    }
  }

  /* ================= la pantalla ================= */

  P.importar = {
    n: 'Organizar fotos',
    notas: [
      ['Prueba con tus propias fotos',
        'Elige varias tomadas por el ocular, encimadas entre sí. Todo se calcula aquí, nada se sube.'],
      ['Con trampas a propósito', 'El ejemplo trae una foto de otro tejido y otra borrosa.'],
      ['Prefiere dejar fuera a adivinar',
        'Si una foto no tiene detalle suficiente o encaja en dos sitios, no la coloca.'],
      ['Límite conocido',
        'No corrige todavía la deformación del lente: con muchas fotos reales el lienzo puede curvarse.']],
    ver() {
      const viva = vigente();
      let fotos = [], abrirLienzo = null;
      raiz.innerHTML = `${cab('Organizar fotos', 'laminas')}<div class="cu"><div class="monton" id="mo"></div>
        <div id="tx" role="status"><p class="dim">Elige fotos tomadas por el ocular, que se encimen un poco
          entre sí. Hasta ${TOPE} de una vez.</p></div>
        <div class="fila" style="margin-top:14px">
          <label class="b s" for="fi" style="cursor:pointer">Usar mis fotos</label>
          <input type="file" id="fi" accept="image/*" multiple>
          <button class="b s" data-a="ej">Fotos de ejemplo</button></div></div>
        <div class="pie"><button class="b" id="org" data-a="org" disabled>Organizar</button></div>`;
      const mo = $('#mo'), tx = $('#tx'), bt = $('#org'), r = Tejido.azar(Date.now() % 1e6 | 0);

      /** Todas a la vista, en desorden. */
      const mostrar = (nota = '') => {
        const lado = mo.clientWidth, cols = Math.max(4, Math.ceil(Math.sqrt(fotos.length)));
        const paso = lado / cols;
        mo.textContent = '';
        fotos.forEach((f, i) => {
          const x = (i % cols + .5) * paso - paso * .46;
          const y = (Math.floor(i / cols) + .5) * paso * .86 - paso * .42;
          const escala = paso * .84 / 160, giro = (r() - .5) * 5;
          f.el.style.transform = `translate(${x}px,${y}px) scale(${escala}) rotate(${giro}deg)`;
          mo.append(f.el);
        });
        tx.innerHTML = `<b>${plural(fotos.length, 'foto', 'fotos')}, en cualquier orden</b>
          <p class="dim pq">${nota}Toca «Organizar» y mira cómo encuentra el lugar de cada una.</p>`;
        bt.disabled = fotos.length < 2;
        bt.textContent = 'Organizar';
        abrirLienzo = null;
      };

      $('#fi').onchange = async e => {
        const elegidas = [...e.target.files], L = elegidas.slice(0, TOPE);
        fotos = [];
        for (const [n, fichero] of L.entries()) {
          if (n % 5 === 0) tx.innerHTML = `<b>Leyendo fotos, ${n} de ${L.length}</b>`;
          const cv = await abrirFichero(fichero).catch(() => null); // si no es una imagen, se salta
          if (!viva()) return;
          if (!cv) continue;
          fotos.push(anotar(cv, { propia: true, abrir: () => abrirFichero(fichero) }));
          cv.width = 0;
        }
        if (!fotos.length) {
          tx.innerHTML = '<b>No pude leer esas fotos</b><p class="dim pq">Prueba con JPG o PNG.</p>';
          return;
        }
        mostrar(elegidas.length > TOPE ? `Tomé las primeras ${TOPE}. ` : '');
      };
      E.acc.ej = async () => {
        tx.innerHTML = '<b>Tomando fotos de ejemplo…</b>';
        await espera(40);
        fotos = await tomarEjemplos(r, viva);
        if (viva()) mostrar();
      };

      E.acc.org = async () => {
        if (abrirLienzo) return abrirLienzo();
        bt.disabled = true;
        bt.textContent = 'Organizando…';
        tx.innerHTML = `<b id="pt"></b><div class="barrap"><i id="pb" style="width:0"></i></div>
          <p class="dim pq" id="pu"></p>`;
        const t0 = performance.now(), avance = (que, p, uniones) => {
          if (!viva()) return;
          $('#pt').textContent = que;
          $('#pb').style.width = `${p * 100}%`;
          $('#pu').textContent = plural(uniones, 'posible unión', 'posibles uniones');
        };
        const op = { avance, sigue: viva };
        const res = await buscarLugares(fotos.map(f => f.g), op).catch(e => ({ mal: e }));
        if (!res || !viva()) return undefined;
        if (res.mal) {
          tx.innerHTML = `<p class="caja ojo"><b>No pude terminar de compararlas.</b>
            Prueba con menos fotos a la vez.</p>`;
          bt.disabled = false;
          bt.textContent = 'Organizar';
          console.warn('Organizar', res.mal?.message);
          return undefined;
        }
        return contar(res, (performance.now() - t0) / 1000);
      };

      /** Pone cada foto en su lugar, a la vista, y dice qué pasó. */
      const contar = (res, seg) => {
        const [mayor, cuantas] = grupoMayor(res.grupo), vale = i => cuantas > 1 && res.grupo[i] === mayor;
        const puestas = fotos.map((f, i) => ({ f, i, x: res.pos[i][0] * 5, y: res.pos[i][1] * 5 }));
        const ok = puestas.filter(q => vale(q.i));
        const fuera = fotos.filter((_, i) => !vale(i)), una = fuera.length === 1;
        const cuales = una ? 'va la foto marcada' : 'van las fotos marcadas';
        const nota = t => `<p class="dim pq" style="margin-top:8px">${t}</p>`;
        if (!ok.length) {
          tx.innerHTML = `<p class="caja ojo"><b>No encontré cómo unirlas.</b> Pueden tener poco solape, estar
            giradas entre sí o ser de tejidos muy lisos. Deja que cada foto repita una cuarta parte de la
            anterior.</p>`;
          bt.textContent = 'Organizar';
          return;
        }
        acomodar(ok, fuera);
        tono(784, 988, 1318);
        const dudas = res.dudas.filter(i => res.grupo[i] === mayor).length, error = errorDe(ok);
        tx.innerHTML = `<div class="res"><span><b>${ok.length}</b>en su lugar</span>
          <span><b>${fuera.length}</b>sin ubicar</span>
          <span><b>${num(seg, 1)} s</b>en este equipo</span></div>
          ${fuera.length ? `<p class="caja ojo">No encontré con seguridad dónde ${cuales}.
            ${una ? 'Puede' : 'Pueden'} ser de otra muestra o tener poco solape.</p>` : ''}
          ${dudas ? nota(`${plural(dudas, 'foto encaja', 'fotos encajan')} con una sola vecina: míralas en
            Revisar.`) : ''}
          ${error == null ? '' : nota(`Ejemplo simulado: diferencia mayor con la posición real,
            ${num(error, 1)} de 640 píxeles.`)}`;
        bt.disabled = false;
        bt.textContent = 'Abrir este lienzo';
        $('.cu', raiz).scrollTop = 1e4;
        abrirLienzo = () => armar(ok, res.uniones, viva);
      };

      function acomodar(ok, fuera) {
        const lado = mo.clientWidth, b = Opitascopio.plan.marco(ok.map(q => ({ gx: q.x, gy: q.y })));
        const z = Math.min(lado * .94 / (b[2] - b[0]), lado * .84 / (b[3] - b[1]));
        const ox = (lado - (b[2] - b[0]) * z) / 2, oy = lado * .03, demora = Math.min(.05, 2 / ok.length);
        ok.forEach((q, i) => {
          const s = q.f.el.style, x = (q.x - 320 - b[0]) * z + ox, y = (q.y - 320 - b[1]) * z + oy;
          s.transitionDelay = quieto ? '0s' : `${i * demora}s`;
          s.boxShadow = 'none';
          s.transform = `translate(${x}px,${y}px) scale(${640 * z / 160})`;
        });
        fuera.forEach((f, i) => {
          const s = f.el.style;
          s.zIndex = 2;
          s.boxShadow = '0 0 0 6px #ffb545';
          s.transform = `translate(${lado - 62 - i % 5 * 60}px,${lado * 1.06 - 62}px) scale(.34)`;
        });
      }

      /** En el ejemplo se conoce la respuesta: cuánto se aparta la peor. */
      function errorDe(ok) {
        const co = ok.filter(q => q.f.x != null);
        if (!co.length) return null;
        const mx = co.reduce((a, q) => a + q.f.x - q.x, 0) / co.length;
        const my = co.reduce((a, q) => a + q.f.y - q.y, 0) / co.length;
        return Math.max(...co.map(q => Math.hypot(q.x + mx - q.f.x, q.y + my - q.f.y)));
      }
    },
  };

  Opitascopio.organizar = { buscarLugares };
})();
