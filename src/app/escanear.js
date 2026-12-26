/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Pantallas con cámara: preparar y escanear. Toda decisión viene del motor; aquí se dibuja y se escucha a la persona. */
(() => {
  const Gr = Opitascopio.grabadora, A = Opitascopio.app, { $, $$, raiz, esc, num, lim, plural, ic, aj, tono, hablar, lienzo, animar, avisar, cargando, gestos, hoja, P, E, ir, vigente, movil, quieto, lz } = A, Se = Opitascopio.sesion, Ay = Opitascopio.ayudas, F = 640;
  const O = Opitascopio.optica;

  /* ---------- controles simulados: lo que en la vida real son las perillas ---------- */
  const PERILLAS = { micro: 'Micrométrico', macro: 'Macrométrico', lado: 'Lado', fondo: 'Fondo' };
  const htmlPerilla = '<div class="simin perilla"><div class="modos" role="group" aria-label="Perilla simulada">' + Object.entries(PERILLAS).map(([k, n]) => `<button data-per="${k}" aria-pressed="${k === 'micro'}">${n}</button>`).join('') + '</div><div id="rueda" role="slider" tabindex="0" aria-label="Perilla simulada: desliza para girar" aria-valuemin="-99" aria-valuemax="99" aria-valuenow="0"></div></div>';
  function perilla(sim, alTocar) {
    const r = $('#rueda'); let modo = 'micro', x0 = null, g = 0;
    const gira = d => { alTocar?.(modo); g += d; r.style.backgroundPositionX = '0,' + g + 'px'; r.setAttribute('aria-valuenow', Math.round(g / 10) % 99); if (modo === 'micro') sim.girar(d * O.campo(sim.M) / 13); else if (modo === 'macro') sim.girarMacro(d * 5); else sim.moverLamina(modo === 'lado' ? d * 2.2 : 0, modo === 'fondo' ? d * 2.2 : 0); };
    $$('[data-per]').forEach(b => b.onclick = () => { modo = b.dataset.per; $$('[data-per]').forEach(q => q.setAttribute('aria-pressed', q === b)); r.classList.toggle('gorda', modo === 'macro'); });
    r.onpointerdown = e => { try { r.setPointerCapture(e.pointerId); } catch { /* sintético */ } x0 = e.clientX; }; r.onpointermove = e => { if (x0 != null) { gira(e.clientX - x0); x0 = e.clientX; } }; r.onpointerup = r.onpointercancel = () => x0 = null;
    r.onkeydown = e => { const d = { ArrowRight: 6, ArrowUp: 6, ArrowLeft: -6, ArrowDown: -6 }[e.key]; if (d) { gira(d); e.preventDefault(); e.stopPropagation(); } }; return gira;
  }
  const guiaHTML = a => `<span class="ic">${ic(a.ic, a.giro != null ? `transform:rotate(${a.giro}deg)` : '')}</span><div><b>${a.b}</b><small>${a.m || ''}</small>${a.acc?.length ? `<div class="gacc">${a.acc.map(q => `<button data-a="${q[0]}">${q[1]}</button>`).join('')}</div>` : ''}</div>`;

  /** Abre la sesión. Si la cámara no abre, explica por qué y deja reintentar o usar el simulador. */
  async function abrirSesion(l, pantalla, op) {
    try {
      return await Se.abrir(l);
    } catch (e) {
      if (e instanceof Se.FaltaGuardar) {
        Opitascopio.espacio.preguntarSinGuardar(e, () => ir(pantalla, l, op));
        return null;
      }
      raiz.innerHTML = `${A.cab('Sin cámara', 'laminas')}<div class="cu"><p class="caja ojo" role="alert"><b>No pude abrir la cámara.</b><br>${esc(e.message)}</p></div><div class="pie"><button class="b" data-a="otraVez">Volver a intentar</button><button class="b t" data-a="ir" data-ir="nuevo">Volver</button></div>`;
      E.acc.otraVez = () => ir(pantalla, l, op);
      return null;
    }
  }

  /** Cómo poner el 40× o el 100× sin romper la lámina. */
  function pasosObjetivo(M, padre) {
    const zona = [['Lleva la zona elegida al centro', 'Con el objetivo anterior. La app reconoce el lugar']];
    const pasos = M >= 100 ? [
      ['Enfoca con 10× y después con 40×', 'Y no toques más el macrométrico'],
      ['Gira el revólver a medio camino', 'Pon una sola gota de aceite sobre la lámina'],
      ['Encaja el 100×', 'La punta debe tocar el aceite, sin burbujas'],
      ['Sube el condensador y abre el diafragma', 'El 100× necesita mucha más luz'],
    ] : [
      ['Enfoca con 10×', 'Así el 40× entra casi enfocado'],
      ['Gira el revólver, mirando de lado', 'El 40× queda a medio milímetro de la lámina'],
      ['Abre un poco el diafragma', 'Desde aquí, solo la perilla pequeña'],
    ];
    const lista = [...(padre ? zona : []), ...pasos].map(p => `<li><b>${p[0]}</b>${p[1]}</li>`).join('');
    const aceite = '<p class="caja ojo" style="margin-bottom:16px">Con aceite puesto no regreses al 40× seco. Si pasó, '
      + 'límpialo con papel para lentes antes de usarlo.</p>';
    return {
      titulo: M >= 100 ? 'Antes de usar el objetivo 100×' : 'Cambia al objetivo 40×',
      html: `<ol class="lista">${lista}</ol>${M >= 100 ? aceite : ''}<button class="b" data-a="cierraH" style="width:100%">`
        + `${M >= 100 ? 'Listo, toca el aceite' : 'Listo'}</button>`,
    };
  }
  /** Pasado este tiempo, lo más probable es que el microscopio se haya usado para otra cosa. */
  const OTRO_RATO = 3 * 36e5;

  /* ================= PREPARAR ================= */
  P.preparar = {
    n: 'Preparar', notas: [
      ['La app mira y decide', 'Cada paso se mide en la imagen: el círculo, la nitidez, el vidrio vacío y hacia dónde se mueve tu lámina.'],
      ['Autoenfoque antes que nada', 'Primero lo intenta el teléfono. Si se queda corto pide la perilla pequeña, y solo a 4× o 10× la grande.'],
      ['Nada es obligatorio', 'Todo paso tiene salida: usar lo mejor logrado, seguir sin fondo o saltarse la dirección.'],
      ['Aprende tu microscopio', 'Con dos movimientos sabe si tu imagen está invertida o girada, y las indicaciones coinciden con tu mano.']],
    async ver(l) {
      const viva = vigente(); if (!l && !Se.S) return ir('nuevo'); cargando('Encendiendo la cámara'); await A.espera(40); const S = await abrirSesion(l || Se.S.l, 'preparar'); if (!S || !viva()) return; l = S.l; const { sim, motor } = S, M = l.M, D = Opitascopio.detectores.Detectores;
      const R = { i: 0, ox: 62, oy: -48, t: 0, hecho: false, m: null, best: 0, foco: new Opitascopio.foco.Foco({ M, capacidades: sim.capacidades }), med: motor.med, sig: 0, k: null, mov: { x: 0, y: 0 }, dir: {}, quieto: 0, tp: 0 }, R0 = { x: sim.x, y: sim.y };
      if (!l.padre && !S.retoma) sim.z += O.campo(M) * (M >= 40 ? -3 : 2.4) * (sim.signo);
      const yaTiene = motor.fotos.length > 0; // es la misma lámina de antes: solo se vuelve a acomodar el teléfono
      const T = {
        enc: { b: sim.real ? 'Pon la cámara en el ocular' : 'Centra el círculo', m: sim.real ? 'Hasta ver el círculo de luz' : 'Mueve el teléfono en el adaptador hasta llenar la guía', ic: 'foco', ok: 'Encuadre fijado', sim: 'Arrastra la imagen para mover el teléfono.' },
        foco: { b: 'Enfoca el tejido', m: '', ic: 'busca', ok: 'Nítido. Esta será la referencia', sim: 'Desliza la perilla para enfocar.' },
        fondo: { b: 'Busca vidrio vacío', m: 'Sirve para quitar la sombra de la lámpara de todas las fotos', ic: 'luz', ok: 'Luz medida', sim: 'Arrastra la imagen hasta que no quede tejido.' },
        lado: { b: l.dedo ? 'Empuja la lámina a la derecha' : 'Gira la perilla que va de lado', m: 'Que la lámina vaya hacia tu derecha', ic: 'flecha', ok: 'Entendido', sim: 'Usa la perilla «Lado», hacia la derecha.' },
        fon: { b: l.dedo ? 'Ahora empújala lejos de ti' : 'Ahora la otra perilla', m: 'Que la lámina se aleje de ti', ic: 'flecha', giro: -90, ok: 'Listo: las indicaciones coincidirán con tu mano', sim: 'Usa la perilla «Fondo», hacia la izquierda.' } };
      const ids = sim.real && (l.padre || yaTiene) ? ['enc', 'foco'] : l.padre ? ['foco'] : sim.real ? ['enc', 'foco', 'lado', 'fon'] : ['enc', 'foco', 'fondo', 'lado', 'fon'], en = k => ids[R.i] === k, atras = () => l.padre ? ir('visor', Se.L.find(q => q.id === l.padre)) : ir(yaTiene ? 'laminas' : 'nuevo');
      raiz.innerHTML = `<section class="esc ${aj.grande ? 'grande' : ''}"><canvas id="pv" aria-label="Vista de la cámara"></canvas><div class="arr"><div class="barra"><button class="ib" data-a="atras" aria-label="Volver">${ic('atras')}</button><b>${yaTiene ? 'Seguir el escaneo' : 'Preparar'}</b><button class="ib" data-a="omitir" style="width:auto;border-radius:22px;padding:0 14px">Omitir este paso</button></div>
        <div class="prog">${ids.map(() => '<i></i>').join('')}</div><div class="guia" id="guia" role="status"></div></div><div class="aba"><div id="ctl"></div>${htmlPerilla}</div></section>`;
      const cv = $('#pv'), g = $('#guia'), ctl = $('#ctl'), gira = perilla(sim); let ult = '';
      const dice = (b, m, i, t = '', acc, giro) => { const q = b + m + (acc || ''); if (q === ult) return; ult = q; g.dataset.t = t; g.innerHTML = guiaHTML({ b, m, ic: i, acc, giro }); hablar(b); };
      const fija = () => { const p = T[ids[R.i]]; R.hecho = false; R.t = 0; R.tp = 0; R.mov = { x: 0, y: 0 }; R.k = null; ult = ''; Gr.anotar('paso', ids[R.i]); $('.perilla', raiz).hidden = en('enc') || en('fondo'); $(`[data-per=${en('lado') ? 'lado' : en('fon') ? 'fondo' : 'micro'}]`, raiz).click(); dice(p.b, p.m, p.ic, '', null, p.giro); $$('.prog i', raiz).forEach((e, k) => e.className = k < R.i ? 'ya' : k === R.i ? 'on' : ''); if (en('lado')) { sim.ir(R0.x, R0.y); sim.z = sim.plano(sim.x, sim.y); }
        ctl.innerHTML = `${en('foco') ? '<div class="pq">Nitidez medida en la imagen</div><div class="medidor"><i id="mi"></i><u id="mu"></u></div>' : ''}<div class="simin"><b>Simulador.</b> ${p.sim}<button data-a="hacer">Hacer este paso por mí</button></div>${sim.real && en('enc') && sim.traseras?.length > 1 ? '<button class="b ap" data-a="otraCamara" style="width:100%">Cambiar de cámara</button>' : ''}`; };
      const sigue = () => { if (R.i < ids.length - 1) { R.i++; fija(); } else { if (!l.padre) { sim.ir(R0.x, R0.y); sim.z = sim.plano(sim.x, sim.y); } ctl.innerHTML = `<button class="b" data-a="empezar">Empezar a escanear</button>`; $('.b', ctl).focus(); $('.perilla', raiz).hidden = true; } };
      const listo = (msg) => { if (R.hecho) return; R.hecho = true; const p = T[ids[R.i]]; tono(880, 1320); dice(msg || p.ok, '', 'si', 'bien'); $$('.prog i', raiz)[R.i].className = 'ya'; const v = viva; setTimeout(() => v() && sigue(), quieto ? 400 : 900); };
      if (M >= 40 && !yaTiene) {
        const q = pasosObjetivo(M, l.padre);
        hoja(q.titulo, q.html);
      }
      Object.assign(E.acc, {
        cierraH: () => $('.velo', raiz)?.remove(), atras, empezar: () => ir('escanear', l), hacer: () => { R.auto = true; },
        omitir: () => { if (R.hecho) return; if (sim.real && en('enc')) return E.acc.sinBorde(); R.i < ids.length - 1 ? sigue() : ir('escanear', l); }, mejor: () => listo('Uso lo mejor que lograste'), otraCamara: async () => { try { const c = await sim.otraCamara(); aj.camara = c.id; A.guardarAj(); avisar(c.nombre || 'Otra cámara'); } catch (e) { avisar(e.message); } }, sinBorde: () => hoja('¿Estás viendo el tejido por el microscopio?', '<p style="margin-bottom:14px">No encuentro el borde redondo del ocular. Si no hay microscopio delante, no puedo escanear.</p><div style="display:grid;gap:8px"><button class="b" data-a="cierraH">No, voy a acomodarlo</button><button class="b s" data-a="usarTodo">Sí, el tejido llena la imagen</button></div>'), usarTodo: () => { $('.velo', raiz)?.remove(); sim.usarTodo(); listo('Uso toda la imagen'); }, sinFondo: () => { l.sinFondo = true; listo('Sigo sin corregir la sombra'); }, volvi: () => { sim.z = sim.plano(sim.x, sim.y) + O.campo(M); R.foco.nuevoSitio(R.T || 0); R.foco.fase = null; }, muestra: () => hoja('Cómo enfocar', Ay.HTML_MUESTRA()), revisa: () => hoja('Qué revisar', Ay.HTML_REVISAR(M)), arreglado: () => { E.acc.cierraH(); for (const e of ['alreves', 'aceite40']) sim.resolver(e); E.acc.volvi(); },
      });
      gestos(cv, { mover(dx, dy) { if (R.hecho) return; if (en('enc')) { R.ox += dx * 1.6; R.oy += dy * 1.6; } else sim.mover(-dx * 2.4, -dy * 2.4); } }); cv.addEventListener('wheel', e => { e.preventDefault(); gira(lim(-e.deltaY, -60, 60) * .3); }, { passive: false });
      if (l.padre) R.ox = R.oy = 0; fija(); let k = 0;
      animar((dt, t) => {
        sim.paso(dt); R.T = t; const a = 1 - Math.exp(-dt * 4);
        if (R.auto && !R.hecho) { if (en('enc')) { R.ox -= R.ox * a; R.oy -= R.oy * a; } if (en('foco')) sim.z += (sim.plano(sim.x, sim.y) + sim.rango * sim.V + sim.alReves() + Math.sin(t * 2.2) * O.campo(M) * (M >= 40 ? 1.6 : 0) - sim.z) * a; if (en('fondo')) { sim.mover((F / 2 - sim.x) * a, (F / 2 - sim.y) * a); } if (en('lado')) sim.moverLamina(190 * dt, 0); if (en('fon')) sim.moverLamina(0, -190 * dt); }
        const im = en('enc') ? sim.cuadroAmplio(R.ox, R.oy) : sim.cuadro(), lec = Opitascopio.lector.leer(im, { parches: en('foco'), reusar: true });
        if (sim.real) { Gr.camara(im, false, en('enc') ? 'a' : 'c'); Gr.pantalla(cv); }
        if (!R.hecho && k++ % 2 === 0) {
          let ok = false;
          if (en('enc') && sim.real) { // el recorte sigue al círculo: no hace falta centrarlo
            const c = sim.encuadrar(lec.g128); R.circ = c; ok = !!c && c.r > .28; if (!motor.fotos.length) motor.upp = sim.upp; R.tp += dt * 2;
            if (!ok) dice(c ? 'Acerca el teléfono al ocular' : 'Pon la cámara en el ocular', c ? 'El círculo se ve pequeño y se perdería detalle' : 'Busca el círculo de luz. Si está oscuro, enciende la lámpara', 'foco', '', !c && R.tp > 8 ? [['sinBorde', 'La imagen llena toda la vista']] : null);
          } else if (en('enc')) { const c = D.circulo(lec.g128); if (c) { R.circ = c; ok = Math.hypot(c.x - .5, c.y - .5) < .022; if (!ok && !R.auto) { const x = c.x - .5, y = c.y - .5; dice('Centra el círculo', `Córrelo ${[Math.abs(x) > .02 ? (x > 0 ? 'a la izquierda' : 'a la derecha') : '', Math.abs(y) > .02 ? (y > 0 ? 'hacia arriba' : 'hacia abajo') : ''].filter(Boolean).join(' y ')}`, 'foco'); } } }
          if (en('foco')) {
            const g64 = Opitascopio.registro.c64.preparar(lec.g64), pa = R.k ? Opitascopio.registro.c64.comparar(R.k, g64, { radio: 4, min: .3 }) : null; R.k = g64; const q = !pa || Math.hypot(pa.dx, pa.dy) < .4; R.cq = q ? (R.cq || 0) + 1 : 0; const m = R.med.medir(lec.parches, { quieto: R.cq > 1 && !R.foco.barrido }); R.m = m; const f = R.foco.evaluar(m, { t, dt: dt * 2, quieto: R.cq > 1, exigir: true, textura: g64.textura, refTextura: 9 }); if (f.orden?.tipo === 'enfocar') sim.enfocar(f.orden.v); if (f.orden?.tipo === 'reiniciar') sim.reiniciarEnfoque();
            R.best = Math.max(R.best, m.n || 0); const mi = $('#mi'); if (mi) { mi.style.width = (m.n || 0) * 100 + '%'; mi.className = m.n > .55 ? 'ok' : m.n < .3 ? 'mal' : ''; $('#mu').style.left = R.best * 100 + '%'; } R.tp += dt * 2; const val = m.zonas.filter(q => q.v != null).length, bien = m.zonas.filter((q, i) => q.v != null && Math.max(q.v, R.foco.best[i]) >= Opitascopio.nitidez.ZONA).length; ok = !f.vidrio && (f.listo || val > 3 && bien >= val * .66); // a 40× y 100× el campo entero no cabe en un solo plano
            if (!ok) { if (f.vidrio) dice('Aquí no hay tejido', 'Mueve la lámina hasta encontrarlo', 'busca'); else { const s = { foco: { ...f, faltan: [] } }, av = Ay.elegir({ ...s, estado: 'siguiendo', lugar: true, plan: { estado: 'abierto' }, senales: {}, medida: m }, { M, cap: sim.capacidades, vel: 0, fotos: 1, guiado: true, sospecha: R.foco.sospecha }); const acc = [...(av.acc || []).filter(q => ['volvi', 'revisa', 'muestra'].includes(q[0])), ...(R.tp > 14 ? [['mejor', 'Usar lo mejor que logré']] : [])]; dice(av.b, av.m, av.ic, av.tipo, acc); } }
            else R.med.aprender(m.zonas.filter(z => z.motivo === 'ok').map(z => z.crudo));
          }
          if (en('fondo')) { ok = motor.det.esVidrio(lec.rgb) === 1; R.tp += dt * 2; if (ok && R.t > .3) motor.det.fijarFondo(lec.rgb); if (R.auto && R.tp > 4 && !ok) E.acc.sinFondo(); else if (R.tp > 9 && !ok) dice('Busca vidrio vacío', '¿No hay? En un frotis o un corte grande es normal', 'luz', '', [['sinFondo', 'No tengo vidrio vacío']]); }
          // con la cámara real hace falta tejido a la vista: sobre vidrio no se nota hacia dónde se mueve
          const sinTejido = sim.real && (en('lado') || en('fon')) && motor.det.tejido(lec.rgb, 2).reduce((p, q) => p + q, 0) / 256 < .1;
          if (sinTejido) { R.kp = null; R.sinT = true; dice('Trae tejido a la vista', 'Solo veo vidrio. Mueve la lámina hasta encontrarlo', 'busca'); }
          else if (R.sinT) { const p = T[ids[R.i]]; R.sinT = false; dice(p.b, p.m, p.ic, '', null, p.giro); }
          // mientras se mueve la lámina se aprende cómo deforma la imagen este teléfono en este ocular
          if (sim.real && !sinTejido && (en('lado') || en('fon')) && motor.lente?.mirar(motor.det.aplanar(lec.g128, 128), t)) motor.cambiarForma();
          if (sinTejido) R.t = 0; else if (en('lado') || en('fon')) { const q = Opitascopio.registro.c64.preparar(motor.det.aplanar(lec.g64, 64)); if (R.k?.N !== undefined || !R.kp) { R.kp = q; } else { const r = Opitascopio.registro.c64.comparar(R.kp, q, { radio: 9, min: .25 }); if (r.v > .4) { R.mov.x -= r.dx * 10; R.mov.y -= r.dy * 10; } R.kp = q; } const d = Math.hypot(R.mov.x, R.mov.y); if (d > 230) { R.dir[ids[R.i]] = { x: R.mov.x / d, y: R.mov.y / d }; ok = true; if (en('fon')) { const { lado: u, fon: v } = R.dir; if (u && Math.abs(u.x * v.y - u.y * v.x) > .45) l.ejes = [u.x, u.y, v.x, v.y]; else if (u) { ok = false; R.mov = { x: 0, y: 0 }; dice('Esa es la misma perilla', 'Usa la otra: la que acerca y aleja la lámina', 'mano', 'ojo'); } } } }
          else R.kp = null;
          R.t = ok ? R.t + dt * 2 : 0; if (R.t > (en('lado') || en('fon') ? 0 : .35)) { R.auto = false; if (en('enc')) R.ox = R.oy = 0; listo(); }
        }
        const { c, w, h } = lienzo(cv), cy = ($('.arr', raiz).offsetHeight + h - $('.aba', raiz).offsetHeight) / 2, la = Math.min(w * .94, (h - $('.arr', raiz).offsetHeight - $('.aba', raiz).offsetHeight) * .94); c.fillStyle = '#17161a'; c.fillRect(0, 0, w, h); c.drawImage(im, w / 2 - la / 2, cy - la / 2, la, la);
        c.strokeStyle = R.hecho ? '#58e0a5' : '#fff'; c.lineWidth = 3; if (en('enc') && sim.real) { const q = sim.recorte; if (R.circ) c.strokeRect(w / 2 + (q.x - .5 - q.lado / 2) * la, cy + (q.y - .5 - q.lado / 2) * la, q.lado * la, q.lado * la); } else if (en('enc')) { c.setLineDash([10, 8]); c.beginPath(); c.arc(w / 2, cy, la * .405, 0, 7); c.stroke(); c.setLineDash([]); } else c.strokeRect(w / 2 - la / 2, cy - la / 2, la, la);
      });
    },
  };

  /* ================= ESCANEAR ================= */
  const D = {
    encaja: '<svg class="d" viewBox="0 0 64 64" aria-hidden="true"><rect x="4" y="16" width="30" height="30" rx="3" fill="#d98ab0"/><rect x="28" y="16" width="32" height="30" rx="3" fill="none" stroke="#40308c" stroke-width="3" stroke-dasharray="6 5"/><rect x="21" y="21" width="30" height="30" rx="3" fill="#f6c5d6" fill-opacity=".85" stroke="#1b1433" stroke-width="3"/></svg>',
    enfoca: '<svg class="d" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="23" fill="#40308c"/><circle cx="32" cy="32" r="24" fill="none" stroke="#1b1433" stroke-width="6" stroke-dasharray="3 4.5"/><circle cx="32" cy="32" r="12" fill="#d92f6c"/></svg>',
    completa: '<svg class="d" viewBox="0 0 64 64" aria-hidden="true"><path d="M6 10h34v18h18v26H6z" fill="#d98ab0"/><path d="M40 10v18h18" fill="none" stroke="#ffb545" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };
  P.escanear = {
    n: 'Escanear', notas: [
      ['El motor solo ve la imagen', 'Seguimiento, colocación, foco y problemas salen de los píxeles, como con una cámara real. El simulador nunca le dice la verdad.'],
      ['Primero enfoca el teléfono', 'Si se queda corto pide la perilla pequeña. La grande, solo a 4× y 10×. A 40× y 100× manda volver al 10×, porque podría romper la lámina.'],
      ['Guía por donde hay tejido', 'Sobre vidrio vacío no hay con qué orientarse, así que las flechas rodean los huecos de vidrio.'],
      ['Pregunta en vez de adivinar', 'Dos cortes seguidos de la misma biopsia casi no se distinguen. Ahí la decisión es tuya.'],
      ['Siempre hay una salida', 'Perdido, borroso o sin espacio: todos los avisos traen qué hacer.']],
    async ver(l, op = {}) {
      const viva = vigente(); if (!l && !Se.S) return ir('nuevo'); cargando('Abriendo el lienzo'); await A.espera(30); const S = await abrirSesion(l || Se.S.l, 'escanear', op); if (!S || !viva()) return; l = S.l; if (l.real && !S.sim.agarre && !S.sim.sinBorde) return ir('preparar', l); const { sim, motor, mos } = S, M = l.M, alto = M >= 40 || A.experto(); if (op.repetir) motor.repetir(op.repetir);
      motor.aj.auto = aj.auto; motor.aj.planos = motor.foco.planos = aj.planos; const pila = lz(F), kp = pila.getContext('2d'), maskZ = mascaraZona(), foto = lz(F), kf = foto.getContext('2d');
      let ver = false, pausa = false, flash = 0, visto = '', cambios = 0, enc = { plan: null, n: -1, m: null }, s = null, cola = new Ay.Cola(), mano = null, tPerd = 0, tQ = 0, sinEspacio = S.fallidas.size ? S.motivo : false, luzT = -9, ocup = 0, T = 0, k = 0, tT = 0, cam = { x: motor.pos.x, y: motor.pos.y, v: 0 }, vis = { ...motor.pos }, ha = 0, hb = 0, situ = op.situacion || null, sitT = null, hist = null;
      raiz.innerHTML = `<section class="esc ${aj.zurdo ? 'zurdo' : ''} ${aj.grande ? 'grande' : ''}"><canvas id="lz" tabindex="0" aria-label="Lienzo en construcción. Las flechas del teclado mueven la lámina."></canvas>
        <div class="arr"><div class="barra"><button class="ib" data-a="salir" aria-label="Guardar y salir">${ic('x')}</button><b class="titulo"><span>${esc(l.nombre)}</span><small id="guardado" class="guardado" role="status"></small></b><button class="ib" data-a="son" aria-pressed="${aj.sonido}" aria-label="Sonidos">${ic(aj.sonido ? 'son' : 'mudo')}</button><button class="ib" data-a="voz" aria-pressed="${aj.voz}" aria-label="Voz guía">${ic('voz')}</button><button class="ib" data-a="ayuda" aria-label="Ayuda">${ic('ayuda')}</button></div>
          <div class="guia" id="guia" role="status"></div><div class="nit"><span>Nitidez</span><div class="medidor"><i id="nb"></i><em></em><u id="np"></u></div><b id="nt"></b></div></div>
        <div class="dentro"><div id="dentro" hidden></div>${htmlPerilla}</div>
        <div class="aba"><div class="mandos"><button data-a="desh" id="desh">${ic('desh')}Deshacer</button><button class="disp" id="disp" data-a="foto" aria-label="Tomar foto ahora">${ic('cam')}</button><button data-a="todo">${ic('todo')}Ver todo</button></div><button class="b ap" id="fin" data-a="revisar">Terminar aquí</button></div></section>`;
      const cv = $('#lz'), g = $('#guia'), gira = perilla(sim, () => mano = null);

      /* fusión de planos: cada zona se copia del cuadro en que estuvo más nítida */
      const copiar = (im, zs) => { if (zs.length >= 8) { kp.globalCompositeOperation = 'copy'; kp.drawImage(im, 0, 0); kp.globalCompositeOperation = 'source-over'; return; } const m = maskZ, c = m.k; for (const z of zs) { const x = (z % 3) * F / 3 - 30, y = (z / 3 | 0) * F / 3 - 30, L = F / 3 + 60; c.globalCompositeOperation = 'copy'; c.drawImage(im, x, y, L, L, 0, 0, L, L); c.globalCompositeOperation = 'destination-in'; c.drawImage(m.m, 0, 0); kp.drawImage(m.cv, x, y); } };
      const guardaFoto = async (f, im) => { kf.globalCompositeOperation = 'copy'; kf.drawImage(f.planos ? pila : im, 0, 0); if (f.planos) { kf.globalCompositeOperation = 'destination-over'; kf.drawImage(im, 0, 0); } const c = lz(F); c.getContext('2d').drawImage(foto, 0, 0); f.x0 = sim.x; f.y0 = sim.y; mano?.recordar(); hist = [sim.x, sim.y]; ocup++; const g = await Se.guardarFoto(f, c, S); ocup--; c.width = 0; if (!g.ok) noGuardo(f, g.motivo); };
      /** La foto no se bota: sigue en el lienzo y se puede volver a guardar. Mientras tanto no se toman más. */
      const noGuardo = (f, motivo) => { sinEspacio = motivo; if (motivo === 'memoria') { motor.quitar(f.id); mos.repintar(motor.fotos); } };
      const alGuardar = t => { if (t !== S || !viva()) return; const { estado, cuando, faltan } = t.estado, e = $('#guardado'); if (!e) return; e.dataset.t = estado; e.textContent = estado === 'guardando' ? 'Guardando' : estado === 'bien' ? 'Guardado ' + new Date(cuando).toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit' }) : faltan ? `Sin guardar: ${faltan}` : 'Sin guardar'; };
      Se.alGuardar.add(alGuardar); mos.vivo.alCambiar = () => { cambios++; };
      if (S.estado) alGuardar(S);
      else if (motor.fotos.length) $('#guardado').textContent = 'Guardado';
      // las que no cupieron la última vez se vuelven a intentar: quizá ya se liberó espacio
      if (S.fallidas.size) Se.reintentar(S).then(g => { if (viva()) sinEspacio = g.ok ? false : g.motivo; });
      if (S.perdidas) avisar(`Faltaba la imagen de ${plural(S.perdidas, 'foto', 'fotos')}: quedó el hueco para repetirla`);
      Opitascopio.espacio.aviso().then(t => { if (t && viva()) avisar(t); }, () => {});
      const captura = (im, forzar) => { const f = motor.capturar(motor.lec, { forzar }); if (f) { flash = 1; tono(1046); guardaFoto(f, im); Gr.foto(f, 'pedida'); } return f; };

      /* acciones de los avisos y botones */
      const cierraH = () => { $('.velo', raiz)?.remove(); pausa = false; }, H = (t, h, o) => { pausa = true; return hoja(t, h, { ...o, alCerrar: () => { pausa = false; } }); };
      const reubica = f => { const q = f || motor.fotos.at(-1); if (q?.x0 != null) { sim.ir(q.x0, q.y0); sim.z = sim.plano(sim.x, sim.y); } };
      Object.assign(E.acc, {
        salir: () => l.padre ? ir('visor', Se.L.find(q => q.id === l.padre)) : ir('laminas'), cierraH, son: b => { aj.sonido = !aj.sonido; A.guardarAj(); b.setAttribute('aria-pressed', aj.sonido); b.innerHTML = ic(aj.sonido ? 'son' : 'mudo'); tono(880); }, voz: b => { aj.voz = !aj.voz; A.guardarAj(); b.setAttribute('aria-pressed', aj.voz); if (aj.voz) hablar(cola.a ? cola.a.b : 'Voz guía activada', true); },
        ayuda: () => { const a = cola.a; H(a && a.nivel < 7 ? 'Sobre este aviso' : 'Tú mueves y enfocas. Yo tomo las fotos.', a && a.nivel < 7 ? `<p style="margin-bottom:12px"><b>${a.b}.</b> ${a.m}</p>${a.nivel === 5 ? `<div class="demo">${Ay.DEMO.micro}</div>` : ''}<p class="dim pq" style="margin:12px 0 16px">${EXPLICA[a.id.replace(/\d+$/, '')] || 'Si no se resuelve, siempre puedes guardar así o dejar el hueco y seguir.'}</p><button class="b" data-a="cierraH" style="width:100%">Entendido</button>` : `<ol class="pasos"><li>${D.encaja}<span><b>Lleva el marco al hueco</b>La línea punteada indica dónde va la siguiente foto</span></li><li>${D.enfoca}<span><b>Si hace falta, gira la perilla pequeña</b>Antes lo intento yo con el lente del teléfono</span></li><li>${D.completa}<span><b>Sigue las líneas amarillas</b>Por ahí continúa el tejido</span></li></ol><button class="b" data-a="cierraH" style="width:100%">Entendido</button>`); },
        encuadrar: () => ir('preparar', l),
        muestra: () => H('Cómo enfocar', Ay.HTML_MUESTRA()), revisa: () => H('Qué revisar', Ay.HTML_REVISAR(M)),
        arreglado: () => { cierraH(); for (const e of ['alreves', 'aceite40']) if (sim.ev[e]) { sim.resolver(e); sim.z = sim.plano(sim.x, sim.y) + O.campo(M); } motor.foco.nuevoSitio(T); motor.foco.fase = null; motor.foco.fallidos = []; }, volvi: () => { if (!sim.alReves()) sim.z = sim.plano(sim.x, sim.y) + O.campo(M) * 1.5; sim.contacto = false; motor.foco.nuevoSitio(T); motor.foco.fase = null; },
        acepta: () => { const f = captura(sim.ult, true); avisar(f ? 'Guardada y marcada para revisar' : 'No encaja con las vecinas: no la guardé'); }, salta: () => { motor.omitir(); avisar('Se dejó el hueco. Puedes recuperarlo en Revisar'); }, tope: () => { motor.tope(); avisar('Anotado: por ahí no se puede seguir'); }, alreves: () => { if (l.ejes) l.ejes = l.ejes.map(v => -v); avisar('Corregido: di la vuelta a las indicaciones'); motor.obT = T; },
        mismo: () => { const u = motor.pregunta?.fusion; motor.responderCorte(true); if (u) mos.repintar(motor.fotos); }, soloUno: () => { l.seriados = false; motor.aj.seriados = false; E.acc.mismo(); }, otroCorte: () => { motor.responderCorte(false); avisar('Empecé un fragmento aparte'); }, fragmento: () => { motor.empezarFragmento(); avisar('Fragmento nuevo. Lo uniré si algún día se tocan'); }, dondeEstaba: () => { ver = true; H('Lo último que capturaste', '<div class="prev"><canvas id="ue" width="640" height="640"></canvas></div><button class="b" data-a="cierraH" style="width:100%">Seguir buscando</button>'); const f = motor.fotos.at(-1); mos.imagen(f).then(im => im && $('#ue')?.getContext('2d').drawImage(im, 0, 0)); },
        otroFrag: () => { const a = motor.plan.abiertos[0], f = a && motor.fotos.filter(q => q.isla === a.isla).sort((p, q) => Math.hypot(p.gx - a.x, p.gy - a.y) - Math.hypot(q.gx - a.x, q.gy - a.y))[0]; if (!f) return; H('Vuelve a este lugar', '<div class="prev"><canvas id="ue" width="640" height="640"></canvas></div><p style="margin-bottom:14px">Aquí sigue el otro fragmento. Al llegar te confirmo si lo reconozco.</p><button class="b" data-a="cierraH" style="width:100%">Entendido</button>'); mos.imagen(f).then(im => im && $('#ue')?.getContext('2d').drawImage(im, 0, 0)); },
        cambioObj: () => H('¿Qué objetivo tienes puesto?', `<p style="margin-bottom:14px">Este lienzo es de <b>${M}×</b>. Mezclar aumentos daría medidas falsas.</p><div style="display:grid;gap:8px"><button class="b" data-a="regresaObj">Vuelvo al ${M}×</button><button class="b s" data-a="salir">Guardar y hacer un detalle aparte</button></div>`), regresaObj: () => { cierraH(); sim.resolver('objetivo'); reubica(); }, otraLam: () => H('¿Es otra lámina?', `<p style="margin-bottom:14px">Este lienzo queda guardado con ${plural(motor.fotos.length, 'foto', 'fotos')}. Para la otra, empieza uno nuevo.</p><div style="display:grid;gap:8px"><button class="b" data-a="ir" data-ir="nuevo">Empezar otra lámina</button><button class="b s" data-a="mismaLam">No, es la misma</button></div>`), mismaLam: () => { cierraH(); sim.resolver('otra'); reubica(); },
        limpie: () => { if (sim.ev.mota || sim.ev.burbuja) { sim.resolver('mota'); sim.resolver('burbuja'); } motor.det.olvidarFija(); avisar('Lo compruebo mientras mueves la lámina'); }, sigueAsi: () => { (motor.aceptada ||= {}).mota = motor.aceptada.burbuja = true; avisar('La taparé con las fotos vecinas'); }, sigueParp: () => { (motor.aceptada ||= {}).parpadeo = true; }, hayTejido: () => { motor.det.masSensible(); avisar('Bajé la exigencia para tejido pálido'); }, nadaMas: () => ir('revisar'), revisar: () => { if (!motor.fotos.length) return avisar('Toma al menos una foto'); ir('revisar'); },
        pausa: () => H('En pausa', `<p style="margin-bottom:14px">${Opitascopio.almacen.modo === 'disco' ? 'Tu lienzo está guardado en este teléfono.' : 'Este navegador no deja guardar: no cierres la página.'}</p><button class="b" data-a="cierraH" style="width:100%">Seguir</button>`), reintenta: async () => { Opitascopio.almacen.simularLleno = false; const g = await Se.reintentar(S); if (!viva()) return; sinEspacio = g.ok ? false : g.motivo; avisar(g.ok ? 'Guardado. Seguimos' : 'Todavía no se pudo guardar'); }, recarga: async () => { await Se.cerrar({ perder: true }); await Se.cargar(); ir('laminas'); }, todo: b => { ver = !ver; b.innerHTML = ic(ver ? 'cerca' : 'todo') + (ver ? 'Acercar' : 'Ver todo'); },
        desh: async () => { const o = motor.deshacer(); if (!o) return avisar('No hay nada que deshacer'); if (o.tipo === 'foto') mos.repintar(motor.fotos); avisar(o.tipo === 'omitir' ? 'El hueco vuelve a la lista' : o.quitada ? 'Volvió la foto anterior' : 'Foto quitada'); try { await Se.guardar(S); if (o.tipo === 'foto') await Opitascopio.almacen.borrarFoto(l.id, o.id); } catch { /* si no se pudo, sigue en el lienzo guardado y se quita al cerrar */ } },
        foto: () => { if (sinEspacio) return avisar('Primero hay que guardar lo que falta'); if (performance.now() - (this.tf || 0) < 600) return; this.tf = performance.now(); if (motor.estado !== 'siguiendo') return avisar('Primero vuelve a una zona conocida'); if (s?.bloqueo) return avisar('Resuelve antes el aviso de arriba'); motor.esperaMov = null; const f = captura(sim.ult, true); if (!f) avisar(motor.eventos.at(-1) === 'repetida' ? 'Aquí ya hay una foto nítida' : 'No encaja con las vecinas. Acércate un poco al lienzo'); else if (f.mala) avisar('Guardada con zonas borrosas. Te la recordaré al revisar'); },
      });

      /* movimiento de la lámina */
      gestos(cv, { mover(dx, dy) { mano = null; const e = (ver || motor.estado !== 'siguiendo') ? 2.6 : 1 / Math.max(.1, cam.v); sim.mover(-dx * e, -dy * e); } }); cv.addEventListener('wheel', e => { e.preventDefault(); mano = null; gira(lim(-e.deltaY, -60, 60) * .3); }, { passive: false });
      const tec = new Set(), kd = e => { if (/^Arrow/.test(e.key) && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { tec.add(e.key); e.preventDefault(); } }, ku = e => tec.delete(e.key), bl = () => tec.clear(); addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('blur', bl);
      let wl = null; const encendida = () => navigator.wakeLock?.request('screen').then(w => { wl = w; if (!viva()) w.release(); }).catch(() => { }); encendida(); // el teléfono la apaga al salir de la app: se pide otra vez al volver
      const ocul = () => { if (document.hidden && motor.fotos.length) Se.guardar(S).catch(() => { }); else if (!document.hidden) { encendida(); if (motor.fotos.length) motor.retomar(); if (sim.real) sim.reanudar().catch(e => avisar(e.message)); } }; document.addEventListener('visibilitychange', ocul);
      E.salir = () => { removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('blur', bl); document.removeEventListener('visibilitychange', ocul); wl?.release?.().catch(() => { }); Se.alGuardar.delete(alGuardar); motor.repetir(null); Opitascopio.lab?.quitar(); if (motor.fotos.length) Se.guardar(S).catch(() => { }); };

      if (!sim.real) Opitascopio.lab?.poner({ sim, motor, S, get mano() { return mano; }, solo(v) { mano = v ? new Opitascopio.mano.Mano(sim, motor) : null; if (mano) mano.sitios = motor.fotos.filter(f => f.x0 != null).map(f => [f.x0, f.y0, f.id]); cierraH(); }, situacion: q => { situ = q; sitT = null; }, acc: E.acc, get salida() { return s; } });

      const brujula = l.ejes ? (dx, dy) => { const [a, b, c, d] = l.ejes, det = a * d - b * c, u = -(dx * d - dy * c) / det, v = -(a * dy - b * dx) / det, x = Math.abs(u) > Math.abs(v); return x ? `${l.dedo ? 'Empuja la lámina' : 'Perilla de lado'}: lámina a tu ${u > 0 ? 'derecha' : 'izquierda'}` : `${l.dedo ? 'Empuja la lámina' : 'Perilla de fondo'}: lámina ${v > 0 ? 'lejos de ti' : 'hacia ti'}`; } : null;
      const auto = a => { const x = E.acc; if (a === 'aceptar') { if (!captura(sim.ult, true)) motor.omitir(); } else if (a === 'tope') motor.tope(); else if (a === 'fragmento') x.fragmento(); else if (a === 'pregunta') { const p = motor.pregunta, q = motor.fotos.filter(f => f.x0 != null).sort((m, n) => Math.hypot(m.gx - p.x, m.gy - p.y) - Math.hypot(n.gx - p.x, n.gy - p.y))[0]; const si = (!!q && Math.hypot(sim.x - q.x0 - (p.x - q.gx), sim.y - q.y0 - (p.y - q.gy)) < 90); si ? x.mismo() : x.otroCorte(); } else if (a === 'resolver') { if (s.bloqueo === 'telefono') sim.resolver('telefono'); else if (s.bloqueo === 'parpadeo') sim.resolver('parpadeo'); else if (s.bloqueo) x.limpie(); } };
      if (!aj.visto) { aj.visto = true; A.guardarAj(); E.acc.ayuda(); }
      else if (l.real && M >= 40 && S.retoma && Date.now() - (l.toca || 0) > OTRO_RATO && !S.recordado) {
        const q = pasosObjetivo(M, l.padre);
        S.recordado = true;
        H(q.titulo, q.html);
      }

      /** Sin ocular a la vista no se sigue ni se dispara: lo que ve la cámara no es la lámina. */
      function sinOcular(t, im) {
        const a = cola.poner({ id: 'ocular', nivel: 1, tipo: 'mal', ic: 'tel', b: 'No veo el ocular', m: 'Vuelve a poner la cámara sobre el ocular, hasta ver el círculo de luz', acc: [['encuadrar', 'Volver a encuadrar']] }, t);
        if (a) { g.dataset.t = a.tipo; g.innerHTML = guiaHTML(a); if (!a.mismo) { hablar(a.b, true); tono(330, 262); } }
        Gr.camara(im, false);
      }
      let tGrab = -9;
      function grabar(im) {
        Gr.camara(im, motor.quieto);
        Gr.pantalla(cv);
        if (T - tGrab < .25) return;
        tGrab = T;
        const p = motor.pos, o = motor.plan.objetivo, c = sim.circulo;
        Gr.anotar('motor', { e: motor.estado, x: Math.round(p.x), y: Math.round(p.y), v: Math.round(motor.rapidez || 0), q: motor.cq, n: s.medida?.n == null ? null : +s.medida.n.toFixed(2), a: +(motor.ajuste ?? 0).toFixed(2), hay: +motor.hay.toFixed(2), foco: s.foco?.fase ?? '', bloqueo: s.bloqueo ?? '', lugar: s.lugar, plan: motor.plan.estado, obj: o && [Math.round(o.x), Math.round(o.y)], fotos: motor.fotos.length, oc: c && [+c.x.toFixed(4), +c.y.toFixed(4), +c.r.toFixed(4)] });
      }
      const t0 = performance.now(); let previa = 0;
      const tic = dt => {
        if (sim.real) { // tiempo verdadero, y solo cuando la cámara entregó una imagen nueva
          if (!sim.nuevo()) return;
          T = (performance.now() - t0) / 1000; dt = lim(T - previa, .001, 1); previa = T;
        } else T += dt;
        const t = T; if (tec.size) { mano = null; const v = 520 * dt; sim.mover((tec.has('ArrowRight') - tec.has('ArrowLeft')) * v, (tec.has('ArrowDown') - tec.has('ArrowUp')) * v); }
        sim.paso(dt); const im = sim.cuadro(); if (sim.real && sim.sinOcular > .5) return sinOcular(t, im); const lec = Opitascopio.lector.leer(im, { parches: k++ % 3 === 0, desv: motor.desv, reusar: true }); motor.aj.auto = (aj.auto || !!mano) && !sinEspacio && ocup < 2;
        s = motor.procesar(lec, t); if (sim.real) grabar(im); if (s.orden?.tipo === 'enfocar') sim.enfocar(s.orden.v); if (s.orden?.tipo === 'reiniciar') sim.reiniciarEnfoque(); if (s.foco?.copiar?.length) copiar(im, s.foco.copiar);
        if (s.tomar) { flash = 1; tono(s.plan.estado === 'abierto' ? 1046 : 1318); guardaFoto(s.tomar, im); Gr.foto(s.tomar, 'sola'); }
        for (const e of s.eventos) { if (e === 'luz') luzT = t; if (e === 'reencontrado') { tono(660, 880); S.retoma = false; avisar('Te encontré. Seguimos'); } if (e === 'acercar') avisar('Ahí no encaja. Acércate un poco a lo ya capturado'); if (e === 'fundidas') { mos.repintar(motor.fotos); avisar('Dos fragmentos se tocan: ya son uno'); } if (e === 'hueco_dificil') avisar('Dejé un hueco difícil para revisar'); if (e === 'completo') tono(784, 988, 1318); }
        if (mano && !sinEspacio) { const a = mano.paso(dt, s); if (a) auto(a); }
        if (situ && sitT == null && (situ.tras === 'completo' ? ['completo', 'con_huecos'].includes(s.plan.estado) : motor.fotos.length >= (situ.tras ?? 0)) && motor.estado === 'siguiendo') { sitT = t; const c = { sim, motor }; situ.provoca?.(c); if (c.otra) { sim.ir(...c.otra); motor.estado = 'vidrio'; motor.desdeVidrio = true; motor.tVid = t - 9; } if (situ.provoca) avisar('Situación: ' + situ.n); }
        const lost = s.estado === 'perdido' || s.estado === 'vidrio'; tPerd = lost ? tPerd + dt : 0; tQ = motor.quieto ? tQ + dt : 0;
        const f = s.foco, girando = f?.girando && ['micro', 'macro'].includes(f.fase); if (girando && t - tT > .2) { tT = t; tono(240 + 560 * Math.min(1, (f.guia || 0) / 1.8)); }
        const a = cola.poner(Ay.elegir(s, { M, seriados: motor.aj.seriados, cap: sim.capacidades, guiado: l.guiado, vel: motor.rapidez || 0, fotos: motor.fotos.length, enIsla: motor.fotos.some(q => q.isla === motor.isla), perdido: tPerd, retoma: S.retoma, confirma: motor.confirma, sinEspacio, real: sim.real, luzCambio: t - luzT < 2.6, auto: aj.auto || !!mano, esperaMov: !!motor.esperaMov, forzado: !!motor.forzado, brujula, sospecha: motor.foco.sospecha, hay: motor.hay, quieto: tQ }), t);
        if (a) { const foc = g.contains(document.activeElement); g.dataset.t = a.tipo; g.innerHTML = guiaHTML(a); if (foc) $('button', g)?.focus(); if (!a.mismo) { hablar(a.voz || a.b, a.nivel <= 3); if (a.nivel === 1) tono(220, 220); else if (a.nivel === 3) tono(330, 262); } }
        const n = s.medida?.n, b = $('#nb'), U = Opitascopio.nitidez.SUFICIENTE; b.style.width = (n || 0) * 100 + '%'; b.className = n >= U ? 'ok' : n < .3 ? 'mal' : ''; $('#np').style.left = Math.min(1, motor.foco.pico) * 100 + '%'; $('#nt').textContent = n == null ? 'Sin tejido' : n >= U ? 'Nítido' : n < .3 ? 'Borroso' : 'Regular';
        const fin = ['completo', 'con_huecos'].includes(s.plan.estado), bt = $('#fin'); bt.className = fin ? 'b' : 'b ap'; const tx = fin ? 'Revisar el lienzo' : 'Terminar aquí'; if (bt.textContent !== tx) bt.textContent = tx; $('#desh').disabled = !motor.ops.length; $('#disp').classList.toggle('flash', flash > 0); Opitascopio.lab?.pintar?.();
      };
      animar(dt => { if (!pausa && !Gr.ocupada) { const n = (!sim.real && Opitascopio.lab?.vel) || 1; for (let i = 0; i < n && !pausa && viva(); i++) tic(n > 1 ? .033 : dt); } if (viva()) dibuja(dt); });
      if (op.solo) { const lb = $('[data-s=solo]'); lb?.click(); }

      function dibuja(dt) {
        const { c, w, h, nuevo } = lienzo(cv), a1 = $('.arr', raiz).offsetHeight, b1 = h - ($('.aba', raiz).offsetHeight + $('.perilla', raiz).offsetHeight + 10), q0 = ha ? .12 : 1; ha += (a1 - ha) * q0; hb += (b1 - hb) * q0; flash = Math.max(0, flash - dt * 4);
        const libre = Math.max(120, hb - ha), cy = ha + libre / 2, L = motor.fotos, perd = motor.estado !== 'siguiendo' && L.length, todo = (ver || perd) && L.length; if (enc.plan !== motor.plan || enc.n !== L.length) enc = { plan: motor.plan, n: L.length, m: L.length ? Opitascopio.plan.marco(L) : [-F, -F, F, F] }; const m = enc.m; const sm = quieto ? 1 : 1 - Math.exp(-dt * 22); vis.x += (motor.pos.x - vis.x) * sm; vis.y += (motor.pos.y - vis.y) * sm; if (Math.hypot(motor.pos.x - vis.x, motor.pos.y - vis.y) > 700) vis = { ...motor.pos };
        const zc = Math.min(w * .6, libre * .8, 300) / F, zt = perd ? Math.min(w * .86 / (m[2] - m[0]), libre * .34 / (m[3] - m[1]), zc * .7) : Math.min(w * .9 / (m[2] - m[0] + 300), libre * .92 / (m[3] - m[1] + 300), zc), to = todo ? [(m[0] + m[2]) / 2, (m[1] + m[3]) / 2 + (perd ? libre * .29 / zt : 0), zt] : [vis.x, vis.y, zc]; if (!cam.v) cam.v = zc;
        const e = quieto ? 1 : todo || Math.abs(cam.v - zc) > .01 ? .14 : 1; cam.x += (to[0] - cam.x) * e; cam.y += (to[1] - cam.y) * e; cam.v += (to[2] - cam.v) * e; const X = x => (x - cam.x) * cam.v + w / 2, Y = y => (y - cam.y) * cam.v + cy, z = cam.v;
        // en una pantalla rápida, varios cuadros seguidos son iguales: dibujarlos otra vez solo gasta batería
        const ahora = [cam.x, cam.y, cam.v, vis.x, vis.y].map(v => v.toFixed(3)).join() + [w, h, ha.toFixed(1), hb.toFixed(1), flash, k, nuevo, cambios, ver, motor.estado, sim.cuadros ?? T].join(); if (ahora === visto) return; visto = ahora;
        c.fillStyle = '#2c2b30'; c.fillRect(0, 0, w, h); c.fillStyle = '#4a4850'; const pg = z < .2 ? 400 : 160, x0 = Math.floor((cam.x - w / 2 / z) / pg) * pg, y0 = Math.floor((cam.y - cy / z) / pg) * pg; for (let y = y0; Y(y) < h; y += pg) for (let x = x0; X(x) < w; x += pg) c.fillRect(X(x) - 1, Y(y) - 1, 2.5, 2.5);
        c.globalAlpha = perd ? .8 : 1; c.imageSmoothingQuality = 'high'; mos.vivo.dibujar(c, X, Y, z, w, h); c.globalAlpha = 1;
        if (!perd && L.length) { enc.orilla ??= trazarOrilla(motor.plan.bordes); c.save(); c.translate(X(0), Y(0)); c.scale(z, z); c.lineCap = 'round'; for (const [col, an] of [['rgba(30,20,10,.75)', 6.5], ['#ffd046', 3.5]]) { c.strokeStyle = col; c.lineWidth = an / z; c.stroke(enc.orilla); } c.restore(); }
        if (Object.keys(motor.islas).length > 1 && todo) { c.font = '600 13px system-ui,sans-serif'; c.textAlign = 'center'; for (const id in motor.islas) { const q = L.filter(f => f.isla == id); if (!q.length) continue; const b = Opitascopio.plan.marco(q), t = `Fragmento ${id}${motor.islas[id].aprox ? ', posición aproximada' : ''}`; c.fillStyle = 'rgba(20,19,23,.8)'; const an = c.measureText(t).width + 14, px = lim(X((b[0] + b[2]) / 2), an / 2 + 4, w - an / 2 - 4); c.fillRect(px - an / 2, Y(b[3]) + 3, an, 20); c.fillStyle = '#fff'; c.fillText(t, px, Y(b[3]) + 17); } }
        const o = motor.plan.objetivo, mf = F * z, guiar = o && !perd && (l.guiado || motor.forzado); if (guiar) { c.fillStyle = 'rgba(255,255,255,.13)'; c.fillRect(X(o.x) - mf / 2, Y(o.y) - mf / 2, mf, mf); c.setLineDash([9, 8]); c.lineWidth = 3; c.strokeStyle = '#fff'; c.strokeRect(X(o.x) - mf / 2, Y(o.y) - mf / 2, mf, mf); c.setLineDash([]); }
        const lm = perd ? Math.min(w * .42, libre * .46) : mf, fx = perd ? w / 2 : X(vis.x), fy = perd ? cy + libre * .25 : Y(vis.y), im = sim.ult; if (im) { sombra(c, fx - lm / 2, fy - lm / 2, lm); c.drawImage(im, fx - lm / 2, fy - lm / 2, lm, lm); }
        if (perd) { c.font = '600 14px system-ui,sans-serif'; c.textAlign = 'center'; c.fillStyle = '#fff'; c.fillText('Lo que ve la cámara ahora', w / 2, fy - lm / 2 - 11); }
        const f = s?.foco, falta = s?.lugar && f && !f.listo && f.fase && f.fase !== 'ok' && !perd; if (falta && !ver && alto) f.faltan.forEach(i => { const u = lm / 3, a = fx - lm / 2 + (i % 3) * u, d = fy - lm / 2 + (i / 3 | 0) * u; c.fillStyle = 'rgba(255,181,69,.14)'; c.fillRect(a + 3, d + 3, u - 6, u - 6); c.strokeStyle = 'rgba(60,30,0,.55)'; c.lineWidth = 4; c.strokeRect(a + 5, d + 5, u - 10, u - 10); c.strokeStyle = '#ffb545'; c.lineWidth = 2; c.strokeRect(a + 5, d + 5, u - 10, u - 10); });
        const fj = s?.senales?.fija; if (fj && s.bloqueo) { c.strokeStyle = '#ff5a93'; c.lineWidth = 3; c.beginPath(); c.arc(fx + (fj.x - .5) * lm, fy + (fj.y - .5) * lm, Math.max(14, fj.r * lm * 1.4), 0, 7); c.stroke(); }
        if (flash > 0 && !quieto) { c.fillStyle = `rgba(255,255,255,${flash * .6})`; c.fillRect(fx - lm / 2, fy - lm / 2, lm, lm); }
        const mal = perd || s?.bloqueo, col = mal ? '#ff5a93' : flash > 0 ? '#58e0a5' : falta ? '#ffb545' : '#fff'; c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 7; c.strokeRect(fx - lm / 2, fy - lm / 2, lm, lm); c.strokeStyle = col; c.lineWidth = 4; if (mal) c.setLineDash([14, 9]); c.strokeRect(fx - lm / 2, fy - lm / 2, lm, lm); c.setLineDash([]);
        const d = s?.ir; if (guiar && d && !ver && !mal) { const a = Math.atan2(d.y - vis.y, d.x - vis.x), q = Math.hypot(o.x - vis.x, o.y - vis.y); if (q > 70) { const r = lm / 2 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) - 24; c.save(); c.translate(fx + Math.cos(a) * r, fy + Math.sin(a) * r); c.beginPath(); c.arc(0, 0, 19, 0, 7); c.fillStyle = '#d92f6c'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = '#fff'; c.stroke(); c.rotate(a); c.lineWidth = 4; c.lineJoin = 'round'; c.beginPath(); c.moveTo(-3, -8); c.lineTo(6, 0); c.lineTo(-3, 8); c.stroke(); c.restore(); } }
      }
    },
  };
  /** Las líneas amarillas por donde sigue el tejido, en píxeles del lienzo. Se trazan una vez por cada cambio del plan:
      en una lámina grande son miles, y hacerlo en cada cuadro trababa la pantalla. */
  function trazarOrilla(bordes) {
    const p = new Path2D();
    for (const [x, y, dx, dy] of bordes) {
      const ax = (x + (dx > 0)) * 40, ay = (y + (dy > 0)) * 40;
      p.moveTo(ax, ay);
      p.lineTo(ax + (dy ? 40 : 0), ay + (dx ? 40 : 0));
    }
    return p;
  }

  /** La sombra bajo la imagen de la cámara. Difuminar cuesta mucho: se hace una vez por tamaño y se reutiliza. */
  const AIRE = 28;
  let hecha = null;
  function sombra(c, x, y, lado) {
    const d = c.getTransform().a, L = Math.round(lado * d);
    if (hecha?.L !== L || hecha.d !== d) {
      const cv = lz(Math.ceil((lado + AIRE * 2) * d)), k = cv.getContext('2d');
      k.scale(d, d);
      k.shadowColor = 'rgba(0,0,0,.55)';
      k.shadowBlur = 18 * d;
      k.fillRect(AIRE, AIRE, lado, lado);
      if (hecha) hecha.cv.width = 0;
      hecha = { L, d, cv };
    }
    c.drawImage(hecha.cv, x - AIRE, y - AIRE, lado + AIRE * 2, lado + AIRE * 2);
  }
  function mascaraZona() { const L = Math.ceil(F / 3 + 60), m = lz(L), c = m.getContext('2d'); c.fillRect(0, 0, L, L); c.globalCompositeOperation = 'destination-out'; [[0, 0, 1, 0], [L, 0, -1, 0], [0, 0, 0, 1], [0, L, 0, -1]].forEach(([x, y, u, v]) => { const g = c.createLinearGradient(x, y, x + u * 56, y + v * 56); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, L, L); }); const cv = lz(L); return { m, cv, k: cv.getContext('2d') }; }
  const EXPLICA = {
    macro: 'La perilla grande mueve mucho. Hazlo mirando la lámina de lado y alejándola del objetivo primero.', volver: 'El 40× trabaja a medio milímetro de la lámina y el 100× a menos de dos décimas. Buscar foco ahí con la perilla grande es la forma más común de romper láminas.',
    perdido: 'Comparo lo que ves con todas las fotos. Necesito una zona que ya esté en el lienzo y, si se parece a varias, que muevas un poco.', mota: 'Lo que está en un lente no se mueve con la lámina. Si gira al girar el ocular, está en el ocular.', pregunta: 'Los cortes seriados tienen la misma forma y casi las mismas células. Si adivinara, podría mezclar dos cortes sin que nadie lo note.',
    telefono: 'Con el borde negro perdería parte de cada foto.', parpadeo: 'Algunas lámparas LED se apagan y encienden muy rápido. El ojo no lo nota, la cámara sí.', micro: 'El lente del teléfono corrige solo hasta cierto punto: unas 30 micras con 10×, 2 con 40× y media con 100×. Lo demás lo hace la perilla.',
  };
})();
