/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Visor: se usa como un mapa, con varios aumentos en el mismo lienzo. */
Opitascopio.visor = (() => {
  const A = Opitascopio.app, { $, $$, raiz, esc, num, lim, plural, ic, aj, tono, lienzo, animar, avisar, cargando, gestos, P, E, ir, vigente, espera, quieto, lz } = A, Se = Opitascopio.sesion, Al = Opitascopio.almacen, Mu = Opitascopio.muestras, { Teselas } = Opitascopio.mosaico, F = 640;

  /** Un ejemplo dibujado: todo está en un solo lienzo. */
  function fuenteDemo(l) {
    const m = Mu.mundo(l.sim.muestra, l.M), { W, H } = Mu;
    const dibujar = (c, X, Y, z, w, h) => {
      const x0 = lim(inv(X, 0, z), 0, W), y0 = lim(inv(Y, 0, z), 0, H);
      const x1 = lim(inv(X, w, z), 0, W), y1 = lim(inv(Y, h, z), 0, H);
      if (x1 <= x0 || y1 <= y0) return;
      c.drawImage(m.cv, x0, y0, x1 - x0, y1 - y0, X(x0), Y(y0), (x1 - x0) * z, (y1 - y0) * z);
    };
    return {
      marco: l.sim.muestra === 'frotis' ? [0, 0, W, H] : [340, 200, 3260, 2340], upp: m.upp, marcas: m.marcas,
      dibujar, pintar: async (...a) => dibujar(...a), soltar() { m.cv.width = 0; }, rec: m.rec, cambios: () => 0,
    };
  }

  /** Una lámina enderezada recuerda dónde quedó cada foto: puede ser lejos de donde se colocó al escanear. */
  function enSuLugar(l, fotos) {
    if (!l.derecha || !l.lugares) return fotos;
    const { ids, pos } = l.lugares, cual = new Map(Array.from(ids, (id, i) => [id, i * 2]));
    return fotos.map(f => {
      const k = cual.get(f.id);
      return k == null ? f : { ...f, gx: pos[k], gy: pos[k + 1], ang: 0, esc: 0 };
    });
  }

  /** De dónde salen los píxeles de una lámina: ejemplo dibujado, lienzo unido o escaneo a medias.
      dibujar() pinta al instante lo que hay a la mano, para la pantalla; pintar() espera y pinta todo a tamaño real,
      para exportar. detalles() trae lo que se sabe de cada foto. */
  async function fuente(l, avance) {
    if (l.demo) return fuenteDemo(l);
    const S = Se.S?.l === l ? Se.S : null, fotos = S ? S.motor.fotos : l.motorD?.fotos ?? [];
    const base = {
      marco: l.marco || Opitascopio.plan.marco(fotos), upp: l.upp || S?.motor.upp || l.motorD?.upp, marcas: [], fotos,
      detalles: async () => enSuLugar(l, S ? S.motor.fotos : await Al.resumen(l)),
    };
    const de = (T, soltar) => ({
      ...base, lienzo: T.hay ? T : null, // unida: se puede exportar a tamaño real
      dibujar: (...a) => T.dibujar(...a), pintar: (...a) => T.pintar(...a), soltar, cambios: () => T.cambios,
    });
    if (S?.mos.final) return de(S.mos.final, () => {});
    if (l.lista && l.teselas?.length) {
      await Se.conNiveles(l, avance);
      const T = await Se.lienzoDe(l).preparar();
      return de(T, () => T.vaciar());
    }
    if (S) return de(S.mos.vivo, () => {});
    await Al.completar(l); // sin unir: se arma con las fotos, y para eso hace falta la forma del lente de cada una
    const M = new Opitascopio.mosaico.Mosaico(n => Al.leerFoto(l.id, n));
    M.repintar(l.motorD.fotos);
    return de(M.vivo, () => {
      M.vaciar();
      if (Se.S?.l !== l) Al.aligerar(l);
    });
  }
  const inv = (f, p, z) => (p - f(0)) / z;

  P.visor = {
    n: 'Visor', notas: [['Varios aumentos en un solo lienzo', 'Con «Detalle» eliges un punto y lo escaneas a 40× o 100×. La app compara las imágenes para incrustarlo en su lugar y, si no está segura, lo dice.'], ['Se usa como un mapa', 'Arrastrar, pellizcar, rueda del ratón o teclado: flechas, más y menos.'], ['Tus etiquetas también se estudian', 'Lo que anotas se convierte en preguntas.'], ['Avisa cuando no hay más detalle', 'Acercar más allá de lo capturado solo agranda píxeles.']],
    async ver(l, irA) {
      const viva = vigente(); l = l || Se.L.find(q => q.lista) || Se.DEMOS[0]; cargando('Abriendo la lámina'); await espera(30); const f = await fuente(l, p => { if (viva()) cargando(`Preparando la lámina, ${Math.round(p * 100)} %`); }), dets = []; for (const d of l.detalles || []) { const h = Se.L.find(q => q.id === d.lam); if (h && !h.borrada && (h.teselas || Se.S?.l === h)) dets.push({ ...d, l: h, f: await fuente(h) }); } if (!viva()) { f.soltar?.(); dets.forEach(d => d.f.soltar?.()); return; }
      dets.sort((a, b) => a.M - b.M); const b = f.marco, upp = f.upp, med = !l.demo && Se.escalaMedida(l), pend = Se.visibles().filter(q => q.padre === l.id && !q.lista), cuadro = upp < .3 ? 50 : 500; l.notas ||= [];
      const aum = [...new Set([...[4, 10, 20, 40, 100].filter(o => o <= l.M).slice(-2), ...dets.map(d => d.M)])], fino = (x, y) => dets.reduce((o, d) => x > d.x && y > d.y && x < d.x + d.w && y < d.y + d.h ? Math.max(o, d.M) : o, l.M), zMax = Math.max(4, ...dets.map(d => d.M / l.M * 1.8));
      const V = { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, z: 0, h: 'mover', med: [...(l.medidas ?? [])], p0: null, un: false, cu: false, et: true, se: false, q: null, dt: null, bien: 0, hechas: new Set(), meta: null }, marcas = () => [...f.marcas, ...l.notas];
      E.salir = () => { f.soltar?.(); dets.forEach(d => d.f.soltar?.()); };
      raiz.innerHTML = `<section class="vis"><canvas id="vc" tabindex="0" aria-label="Lámina ${esc(l.nombre)}. Flechas para mover, más y menos para acercar."></canvas><div class="sup"><button class="ib" data-a="ir" data-ir="laminas" aria-label="Volver">${ic('atras')}</button><b>${esc(l.nombre)}</b><button class="ib" data-a="comp" aria-label="Compartir">${ic('comp')}</button></div><canvas class="mini" id="mn" width="180" height="130" aria-hidden="true"></canvas>
        <div class="inf"><div class="escala"><span id="et"></span><i id="el"></i></div><div class="zoom" role="group" aria-label="Aumento"><button data-a="z" data-z="0">Todo</button>${aum.map(o => `<button data-a="z" data-o="${o}" data-z="${o / l.M}">${o}×</button>`).join('')}</div></div><div class="panel" id="pn" hidden></div>
        <div class="herr" role="group" aria-label="Herramientas">${[['mover', 'mano', 'Mover'], ['medir', 'regla', 'Medir'], ['anotar', 'pin', 'Anotar'], ['detalle', 'busca', 'Detalle'], ['capas', 'capas', 'Capas'], ['estudiar', 'est', 'Estudiar']].map(h => `<button data-a="h" data-h="${h[0]}" aria-pressed="${h[0] === 'mover'}">${ic(h[1])}${h[2]}</button>`).join('')}</div></section>`;
      const cv = $('#vc'), pn = $('#pn'), mn = $('#mn'); let w = 0, h = 0; const zt = () => Math.min(w * .94 / (b[2] - b[0]), h * .6 / (b[3] - b[1])), zoomA = (z, x = w / 2, y = h * .45) => { z = lim(z, zt() * .8, zMax); const wx = V.x + (x - w / 2) / V.z, wy = V.y + (y - h * .45) / V.z; V.z = z; V.x = lim(wx - (x - w / 2) / z, b[0], b[2]); V.y = lim(wy - (y - h * .45) / z, b[1], b[3]); };
      const am = lz(180, 130), ea = Math.min(180 / (b[2] - b[0]), 130 / (b[3] - b[1])), ax = x => (x - (b[0] + b[2]) / 2) * ea + 90, ay = y => (y - (b[1] + b[3]) / 2) * ea + 65; { const c = am.getContext('2d'); c.fillStyle = '#d9d8dc'; c.fillRect(0, 0, 180, 130); c.imageSmoothingQuality = 'high'; await f.pintar(c, ax, ay, ea, 180, 130, { ligero: true }); if (!viva()) return; }
      const panel = (t = '') => { pn.hidden = !t; pn.innerHTML = t; }, vuela = k => V.meta = { x: k.x, y: k.y, z: Math.max(V.z, upp < .3 ? .3 : .62) }, guardaL = bien => { if (l.demo) return avisar('En los ejemplos las etiquetas no se guardan'); Al.cambiar(l, { notas: l.notas }).then(() => bien && avisar(bien), () => avisar('No pude guardar la etiqueta. Libera espacio y vuelve a intentar')); };
      /** Las medidas quedan con la lámina: al volver a abrirla siguen ahí. */
      const guardaM = () => { if (!l.demo) Al.cambiar(l, { medidas: V.med }).catch(() => avisar('No pude guardar la medida')); };
      const pregunta = () => {
        const q = marcas().filter(k => !V.hechas.has(k.n)); V.q = null; if (!q.length) return panel(`<h3>${V.hechas.size ? `Acertaste ${V.bien} de ${V.hechas.size} a la primera` : 'Esta lámina no tiene etiquetas todavía'}</h3><p class="dim pq">${V.hechas.size ? 'Puedes repetir cuando quieras.' : 'Agrega algunas con «Anotar» y luego practica con ellas.'}</p><button class="b s" data-a="otra" style="width:100%;margin:12px 0 8px">${V.hechas.size ? 'Volver a empezar' : 'Ir a anotar'}</button>`);
        const k = q[0], r = Tejido.azar(k.n.length * 7 + V.hechas.size), todas = [...new Set([...marcas().map(o => o.n).filter(n => n !== k.n), 'Ganglio linfático', 'Cartílago hialino', 'Conducto excretor'])].slice(0, 3); todas.splice(Math.floor(r() * 4), 0, k.n); V.q = k; k.err = false; vuela(k); panel(`<h3>¿Qué señala el marcador?</h3><p class="dim pq">Pregunta ${V.hechas.size + 1} de ${V.hechas.size + q.length}</p><div class="quiz">${todas.map(n => `<button data-a="resp" data-n="${esc(n)}">${esc(n)}</button>`).join('')}</div><p id="exp" class="pq" role="status" style="margin:10px 0 6px;min-height:44px"></p>`);
      };
      const usa = t => {
        V.h = t; V.p0 = V.q = V.dt = V.np = null; $$('.herr button', raiz).forEach(x => x.setAttribute('aria-pressed', x.dataset.h === t)); panel();
        if (t === 'medir') panel(`<h3>Toca dos puntos para medir</h3><p class="dim pq">${med ? 'Escala medida con regla.' : 'Medida aproximada: la escala sale del aumento y del número de campo del ocular.'} No la uses para diagnóstico.</p><button class="b t" data-a="borra">Borrar medidas</button>`); if (t === 'anotar') panel('<h3>Toca el lugar que quieres nombrar</h3><p class="dim pq" style="margin-bottom:12px">La etiqueta se guarda con la lámina y sirve para estudiar.</p>');
        if (t === 'detalle') panel(l.M >= 100 ? '<h3>Ya usaste el objetivo mayor</h3><p class="dim pq" style="margin-bottom:12px">Con un objetivo 100× y ocular 10× son 1000 aumentos: cerca del límite de la luz visible.</p>' : l.sinFuente ? '<h3>Este lienzo viene de fotos sueltas</h3><p class="dim pq" style="margin-bottom:12px">Para agregar detalles hace falta escanear con la cámara.</p>' : `<h3>Toca el lugar que quieres ver más de cerca</h3><p class="dim pq" style="margin-bottom:12px">Se escanea aparte y queda incrustado aquí.${dets.length ? ` Ya hay ${plural(dets.length, 'detalle', 'detalles')}.` : ''}</p>${pend.length ? `<button class="b s" data-a="sigueD" style="width:100%;margin-bottom:10px">Continuar el detalle a medias</button>` : ''}`);
        if (t === 'capas') panel([['et', 'Etiquetas', 'Nombres de las estructuras'], ...(f.fotos ? [['un', 'Uniones', 'Dónde empieza y termina cada foto'], ['se', '¿Qué tan seguro es esto?', 'Marca fotos borrosas, fusionadas o con una sola vecina']] : []), ['cu', 'Cuadrícula', `Cada cuadro mide ${cuadro} µm`]].map(o => `<button class="sw" role="switch" aria-checked="${V[o[0]]}" data-a="capa" data-k="${o[0]}"><span><b>${o[1]}</b><small>${o[2]}</small></span><i></i></button>`).join('')); if (t === 'estudiar') { V.hechas.clear(); V.bien = 0; pregunta(); }
      };
      Object.assign(E.acc, {
        h: n => usa(n.dataset.h), capa: async n => { const k = n.dataset.k; V[k] = !V[k]; n.setAttribute('aria-checked', V[k]); if (k === 'se' && V.se) await conocer(); }, borra: () => { V.med = []; V.p0 = null; guardaM(); }, comp: () => ir('compartir', l), otra: () => V.hechas.size ? (V.hechas.clear(), V.bien = 0, pregunta()) : usa('anotar'), sigq: () => pregunta(), sigueD: () => ir('escanear', pend[0]),
        z: n => { const o = +n.dataset.o, d = o > l.M && dets.filter(q => q.M === o).sort((p, q) => Math.hypot(p.x + p.w / 2 - V.x, p.y + p.h / 2 - V.y) - Math.hypot(q.x + q.w / 2 - V.x, q.y + q.h / 2 - V.y))[0]; V.meta = d ? { x: d.x + d.w / 2, y: d.y + d.h / 2, z: +n.dataset.z } : +n.dataset.z ? { x: V.x, y: V.y, z: +n.dataset.z } : { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, z: zt() }; },
        resp: n => { const k = V.q; if (!k || n.disabled) return; if (n.dataset.n === k.n) { n.className = 'si'; tono(880, 1320); V.hechas.add(k.n); if (!k.err) V.bien++; V.q = null; $$('.quiz button', pn).forEach(x => x.disabled = true); $('#exp').textContent = k.d; pn.insertAdjacentHTML('beforeend', '<button class="b" data-a="sigq" style="width:100%;margin-bottom:8px">Siguiente</button>'); } else { n.className = 'no'; n.disabled = true; k.err = true; $('#exp').textContent = 'No es esa. Prueba otra vez.'; } },
        guarda: () => { const t = $('#nn').value.trim(); if (!t) return $('#nn').focus(); l.notas.push({ x: V.np.x, y: V.np.y, n: t, d: $('#nd').value.trim() || 'Etiqueta tuya.', mia: true }); V.et = true; usa('mover'); guardaL('Etiqueta guardada'); }, quita: n => { const [q] = l.notas.splice(+n.dataset.i, 1); (l.notasBorradas ||= []).push(q); panel('<h3>Etiqueta borrada</h3><button class="b s" data-a="devuelve" style="margin:10px 0">Deshacer</button>'); guardaL(); }, devuelve: () => { const q = l.notasBorradas?.pop(); if (q) l.notas.push(q); panel(); guardaL('La etiqueta volvió'); },
        det: async n => { const M = +n.dataset.o, p = V.dt; let c; if (l.real) c = null; else if (l.demo) c = { x: f.rec.x + p.x * upp, y: f.rec.y + p.y * upp }; else { const q = (await f.detalles()).filter(k => k.x0 != null).sort((a, e) => Math.hypot(a.gx - p.x, a.gy - p.y) - Math.hypot(e.gx - p.x, e.gy - p.y))[0], r = Mu.region(Mu.MUESTRAS[l.sim.muestra], l.M, l.centro); c = { x: r.x + ((q?.x0 ?? 1800) + p.x - (q?.gx ?? 0)) * upp, y: r.y + ((q?.y0 ?? 1300) + p.y - (q?.gy ?? 0)) * upp }; } const d = Se.nueva({ nombre: `${l.nombre}, detalle ${M}×`, tin: l.tin, M, guiado: true, padre: l.id, punto: { x: p.x, y: p.y }, centro: c, dedo: l.dedo, ejes: l.ejes, real: l.real, sinCubre: l.sinCubre, sim: { equipo: 'investigacion', telefono: aj.sim.telefono, ...l.sim } }); ir('preparar', d); },
      });
      const toca = (x, y) => {
        const p = { x: V.x + (x - w / 2) / V.z, y: V.y + (y - h * .45) / V.z }; if (V.h === 'medir') { if (V.p0) { V.med.push([V.p0, p]); V.p0 = null; guardaM(); } else V.p0 = p; } else if (V.h === 'detalle' && l.M < 100 && !l.sinFuente) { if (p.x < b[0] || p.y < b[1] || p.x > b[2] || p.y > b[3]) return avisar('Toca dentro de la lámina'); V.dt = p; const ob = Se.perfil().objetivos.filter(o => o > l.M), L = ob.length ? ob.slice(-2) : [40, 100]; panel(`<h3>¿Con qué objetivo?</h3><p class="dim pq">La app te guiará de vuelta a este punto en el microscopio.</p><div class="fila" style="margin:12px 0">${L.map((o, i) => `<button class="b ${i < L.length - 1 ? 's' : ''}" data-a="det" data-o="${o}">${o}×${o >= 100 ? ' con aceite' : ''}</button>`).join('')}</div>`); }
        else if (V.h === 'anotar') { V.np = p; panel('<h3>Nombre de la estructura</h3><div class="fila" style="margin:12px 0"><input type="text" id="nn" aria-label="Nombre de la estructura" maxlength="40"><button class="b" data-a="guarda" style="flex:none">Guardar</button></div><textarea id="nd" rows="2" maxlength="400" aria-label="Cómo se reconoce" placeholder="Cómo se reconoce (si quieres). Sale al estudiar"></textarea>'); $('#nn').focus(); $('#nn').onkeydown = e => { if (e.key === 'Enter') E.acc.guarda(); }; } else if (V.h === 'mover' && V.et) { const k = marcas().find(k => Math.hypot((k.x - p.x) * V.z, (k.y - p.y) * V.z) < 26), i = l.notas.indexOf(k); panel(k ? `<h3>${esc(k.n)}</h3><p class="pq" style="margin-bottom:12px">${esc(k.d)}</p>${i >= 0 ? `<button class="b t" data-a="quita" data-i="${i}">Borrar etiqueta</button>` : ''}` : ''); }
      };
      gestos(cv, { mover(dx, dy) { V.meta = null; V.x = lim(V.x - dx / V.z, b[0], b[2]); V.y = lim(V.y - dy / V.z, b[1], b[3]); }, zoom(k, x, y) { V.meta = null; zoomA(V.z * k, x, y); }, toque: toca });
      cv.onkeydown = e => { const m = { ArrowLeft: [-60, 0], ArrowRight: [60, 0], ArrowUp: [0, -60], ArrowDown: [0, 60] }[e.key]; if (m) { V.x = lim(V.x + m[0] / V.z, b[0], b[2]); V.y = lim(V.y + m[1] / V.z, b[1], b[3]); e.preventDefault(); } else if ('+='.includes(e.key)) zoomA(V.z * 1.3); else if (e.key === '-') zoomA(V.z / 1.3); else if (e.key === 'Enter') toca(w / 2, h * .45); };
      const sueltas = l.lista && l.conf && !l.demo ? l.n - l.conf.fotos : 0;
      if (sueltas > 0) avisar(`Hay ${plural(sueltas, 'foto nueva', 'fotos nuevas')} sin unir. Está en el menú de la lámina`);
      if (irA) { const d = dets.find(q => q.lam === irA); if (d) setTimeout(() => { if (viva()) V.meta = { x: d.x + d.w / 2, y: d.y + d.h / 2, z: Math.min(d.M / l.M, 340 / d.w) }; }, 500); if (d && !d.conf) avisar('Lo puse donde lo pediste, pero no pude confirmar el lugar exacto'); }
      const nU = new Map();
      /** Lo que se sabe de cada foto pesa: solo se trae si se pide ver qué tan seguro es el lienzo. */
      const conocer = async () => {
        if (nU.size || !f.fotos) return;
        f.fotos = await f.detalles();
        for (const q of f.fotos) for (const u of q.uniones) for (const id of [q.id, u.con]) nU.set(id, (nU.get(id) || 0) + 1);
        V.sabe = true;
      };
      animar(dt => {
        const q = lienzo(cv), c = q.c; w = q.w; h = q.h; if (!w) return; if (!V.z) V.z = zt(); if (V.meta) { const k = quieto ? 1 : 1 - Math.exp(-dt * 7); V.x += (V.meta.x - V.x) * k; V.y += (V.meta.y - V.y) * k; V.z *= (V.meta.z / V.z) ** k; if (Math.abs(V.meta.z / V.z - 1) < .003 && Math.hypot(V.meta.x - V.x, V.meta.y - V.y) < 1) V.meta = null; }
        // si nada cambió desde el cuadro anterior, no se vuelve a dibujar: ahorra batería
        const ahora = [V.x, V.y, V.z, V.h, V.med.length, V.p0?.x, V.un, V.cu, V.et, V.se, V.sabe, V.dt?.x, V.np?.x, w, h, q.nuevo, l.notas.length, f.cambios(), ...dets.map(d => d.f.cambios())].join(); if (!V.q && ahora === V.antes) return; V.antes = V.q ? '' : ahora;
        const X = x => (x - V.x) * V.z + w / 2, Y = y => (y - V.y) * V.z + h * .45; c.fillStyle = '#e4e3e7'; c.fillRect(0, 0, w, h); c.imageSmoothingQuality = 'high'; f.dibujar(c, X, Y, V.z, w, h);
        dets.forEach(d => { const m = d.l.marco || d.f.marco, r = d.w / (m[2] - m[0]), dx = d.x - m[0] * r, dy = d.y - m[1] * r, a = X(d.x), e = Y(d.y), u = d.w * V.z, v = d.h * V.z; if (a > w || e > h || a + u < 0 || e + v < 0) return; c.save(); c.beginPath(); c.rect(a, e, u, v); c.clip(); d.f.dibujar(c, x => X(dx + x * r), y => Y(dy + y * r), V.z * r, w, h); c.restore(); if (u < w * 1.4) { c.strokeStyle = '#fff'; c.lineWidth = 4; c.strokeRect(a, e, u, v); c.strokeStyle = '#40308c'; c.lineWidth = 2; if (!d.conf) c.setLineDash([8, 6]); c.strokeRect(a, e, u, v); c.setLineDash([]); } });
        if (V.cu) { c.strokeStyle = 'rgba(27,20,51,.4)'; c.lineWidth = 1; c.beginPath(); const p = cuadro / upp; for (let x = Math.ceil(b[0] / p) * p; x <= b[2]; x += p) { c.moveTo(X(x), Y(b[1])); c.lineTo(X(x), Y(b[3])); } for (let y = Math.ceil(b[1] / p) * p; y <= b[3]; y += p) { c.moveTo(X(b[0]), Y(y)); c.lineTo(X(b[2]), Y(y)); } c.stroke(); }
        if ((V.un || V.se) && f.fotos) f.fotos.forEach(k => { const mal = k.mala ? 'Borrosa' : k.nd?.length ? 'Zona sin medir' : k.planos ? 'Planos fusionados' : (nU.get(k.id) || 0) < 2 && f.fotos.length > 1 ? 'Una vecina' : ''; if (X(k.gx + F / 2) < 0 || Y(k.gy + F / 2) < 0 || X(k.gx - F / 2) > w || Y(k.gy - F / 2) > h) return; c.lineWidth = V.se && mal ? 3 : 1.5; c.strokeStyle = V.se && mal ? (k.mala ? '#d92f6c' : '#b46a00') : '#2a1c5e'; if (V.un || mal) c.strokeRect(X(k.gx - F / 2), Y(k.gy - F / 2), F * V.z, F * V.z); if (V.se && mal && F * V.z > 90) rot(mal, X(k.gx), Y(k.gy)); });
        const pt = (x, y, r, col) => { c.beginPath(); c.arc(X(x), Y(y), r, 0, 7); c.fillStyle = col; c.fill(); c.lineWidth = 3; c.strokeStyle = '#fff'; c.stroke(); }; function rot(t, x, y) { c.font = '650 14px system-ui,sans-serif'; const a = c.measureText(t).width + 16; c.fillStyle = 'rgba(27,20,51,.9)'; c.beginPath(); c.roundRect(x - a / 2, y - 13, a, 26, 8); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x, y + .5); }
        if (V.q) { const p = 26 + (quieto ? 0 : Math.sin(performance.now() / 260) * 4); c.beginPath(); c.arc(X(V.q.x), Y(V.q.y), p, 0, 7); c.lineWidth = 8; c.strokeStyle = '#fff'; c.stroke(); c.lineWidth = 4; c.strokeStyle = '#d92f6c'; c.stroke(); } else if (V.et && V.h !== 'estudiar') marcas().forEach(k => { pt(k.x, k.y, 9, k.mia ? '#40308c' : '#d92f6c'); if (V.z > (upp < .3 ? .18 : .3)) rot(k.n, X(k.x), Y(k.y) - 27); });
        dets.forEach(d => { if (d.w * V.z < w * 1.4 && d.w * V.z > 24) rot(d.M + '×' + (d.conf ? '' : ', lugar aproximado'), X(d.x + d.w / 2), Y(d.y + d.h) + 16); }); if (V.np) pt(V.np.x, V.np.y, 9, '#40308c'); if (V.dt) { c.beginPath(); c.arc(X(V.dt.x), Y(V.dt.y), 24, 0, 7); c.lineWidth = 7; c.strokeStyle = '#fff'; c.stroke(); c.lineWidth = 4; c.strokeStyle = '#40308c'; c.stroke(); }
        V.med.forEach(([a, z]) => { for (const [s, n] of [['#fff', 6], ['#1b1433', 3]]) { c.strokeStyle = s; c.lineWidth = n; c.beginPath(); c.moveTo(X(a.x), Y(a.y)); c.lineTo(X(z.x), Y(z.y)); c.stroke(); } pt(a.x, a.y, 6, '#1b1433'); pt(z.x, z.y, 6, '#1b1433'); const d = Math.hypot(a.x - z.x, a.y - z.y) * upp; rot((med ? '' : '≈ ') + (d >= 1000 ? num(d / 1000, 2) + ' mm' : num(d, d < 20 ? 1 : 0) + ' µm'), X((a.x + z.x) / 2), Y((a.y + z.y) / 2) - 20); }); if (V.p0) pt(V.p0.x, V.p0.y, 7, '#1b1433');
        const u = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].filter(q => q / upp * V.z < 130).pop() || 1; $('#el').style.width = u / upp * V.z + 'px'; $('#et').textContent = (V.z > fino(V.x, V.y) / l.M * 1.15 ? 'Sin más detalle, ' : '') + (u >= 1000 ? u / 1000 + ' mm' : u + ' µm') + (med ? '' : ' aprox.'); $$('.zoom button', raiz).forEach(n => { const z = +n.dataset.z || zt(); n.setAttribute('aria-pressed', Math.abs(V.z / z - 1) < .04); });
        const g = mn.getContext('2d'); g.drawImage(am, 0, 0); g.strokeStyle = '#d92f6c'; g.lineWidth = 5; g.strokeRect(ax(V.x - w / 2 / V.z), ay(V.y - h * .45 / V.z), w / V.z * ea, h / V.z * ea);
      });
    },
  };
  return { fuente };
})();
