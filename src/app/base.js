/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Piezas comunes de la interfaz: utilidades, iconos, sonido, voz, ajustes y navegación. */
Opitascopio.app = (() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], raiz = $('#app');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const num = (n, d = 0) => n.toLocaleString('es', { minimumFractionDigits: d, maximumFractionDigits: d }), lim = (v, a, b) => Math.max(a, Math.min(b, v));
  const plural = (n, a, b) => `${num(n)} ${n === 1 ? a : b}`, espera = ms => new Promise(r => setTimeout(r, ms)), lz = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const quieto = matchMedia('(prefers-reduced-motion:reduce)').matches, movil = matchMedia('(max-width:759px)');

  const IC = {
    atras: 'M15 5l-7 7 7 7', x: 'M6 6l12 12M18 6L6 18', mas: 'M12 5v14M5 12h14', si: 'M5 12.5l4.5 4.5L19 7.5', ir: 'M9 5l7 7-7 7', puntos: 'M12 5v.1M12 12v.1M12 19v.1',
    flecha: 'M4 12h15M13 6l6 6-6 6', ojo: 'M12 8v5M12 16.5v.1M12 3l9.5 17h-19z', alto: 'M8 3h8l5 5v8l-5 5H8l-5-5V8zM12 8v5M12 16v.1', son: 'M4 9.500v5h3.500L12 19V5L7.500 9.500zM15.500 9a4 4 0 010 6M18 6.500a8 8 0 010 11',
    mudo: 'M4 9.500v5h3.500L12 19V5L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5', voz: 'M12 3a3 3 0 013 3v5a3 3 0 01-6 0V6a3 3 0 013-3zM6 11a6 6 0 0012 0M12 17v4', rep: 'M4 12a8 8 0 108-8H7M10 1L7 4l3 3',
    ayuda: 'M9 9a3 3 0 115 2.200c-1.200.9-2 1.500-2 2.800M12 17.500v.1', desh: 'M9 7L4 12l5 5M4 12h10a5 5 0 010 10h-2', todo: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', cerca: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5',
    cam: 'M4 8h3.500L9 5.500h6L16.500 8H20v11H4zM12 10.500a3 3 0 110 6 3 3 0 010-6z', regla: 'M3 16L16 3l5 5L8 21zM7 12l2 2M10 9l3 3M13 6l2 2', pin: 'M12 21s7-6.500 7-11.500a7 7 0 10-14 0C5 14.500 12 21 12 21zM12 7.500a2.200 2.200 0 110 4.400 2.200 2.200 0 010-4.400z',
    capas: 'M12 4l9 5-9 5-9-5zM3 14l9 5 9-5', est: 'M2 9l10-5 10 5-10 5zM6 11.500V16c3 3 9 3 12 0v-4.500M22 9v6', mano: 'M12 3v18M3 12h18M12 3L9.500 5.500M12 3l2.500 2.500M12 21l-2.500-2.500M12 21l2.500-2.500M3 12l2.500-2.500M3 12l2.500 2.500M21 12l-2.500-2.500M21 12l-2.500 2.500',
    comp: 'M12 15V3M8 6.500L12 3l4 3.500M5 11v10h14V11', foto: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4', gente: 'M9 5a3 3 0 110 6 3 3 0 010-6zM3 20c0-4 2.500-6 6-6s6 2 6 6M16 5.500a3 3 0 010 5.500M17.500 14.500c2.200.7 3.500 2.500 3.500 5.500', lam: 'M3 8h18v8H3zM9 8v8',
    eng: 'M12 9a3 3 0 110 6 3 3 0 010-6zM12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M5.300 18.700l2.100-2.100M16.600 7.400l2.100-2.100', busca: 'M11 4a7 7 0 110 14 7 7 0 010-14zM16 16l5 5', cod: 'M8 7l-5 5 5 5M16 7l5 5-5 5M13.500 5l-3 14', tel: 'M7 3h10v18H7zM11 18h2',
    foco: 'M12 8a4 4 0 110 8 4 4 0 010-8zM4 8V4h4M20 8V4h-4M4 16v4h4M20 16v4h-4', luz: 'M12 7.500a4.500 4.500 0 110 9 4.500 4.500 0 010-9zM12 2v2.500M12 19.500V22M2 12h2.500M19.500 12H22M5 5l1.700 1.700M17.300 17.300L19 19M5 19l1.700-1.700M17.300 6.700L19 5', lapiz: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4', basura: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
    micro: 'M9 3h4v7H9zM8 10h6M11 10v3M5 21h13M8 21c7 0 10-4 8-10M6 16h8', calor: 'M10 4a2 2 0 014 0v9a4 4 0 11-4 0zM12 9v7', cambio: 'M4 8h13l-3-3M20 16H7l3 3',
  };
  const ic = (n, st = '') => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true" style="${st}"><path d="${IC[n] || IC.ojo}"/></svg>`;

  /* ---------- ajustes que se recuerdan ---------- */
  const LL = 'opitascopio-ajustes', aj = { modo: null, sonido: true, voz: false, auto: true, planos: true, zurdo: false, grande: false, visto: false, grabar: false, fuente: null, perfil: 'clinico', sim: { muestra: 'colon', equipo: 'clinico', telefono: 'web' } };
  try { Object.assign(aj, JSON.parse(localStorage.getItem(LL)) || {}); } catch { /* sin memoria */ }
  const guardarAj = () => { try { localStorage.setItem(LL, JSON.stringify(aj)); } catch { /* sin memoria */ } };
  const experto = () => aj.modo === 'experto';

  /* ---------- sonido y voz ---------- */
  let ac; const despierta = () => { try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume(); } catch { /* sin audio */ } };
  addEventListener('pointerdown', despierta, { passive: true });
  function tono(...fs) { if (!aj.sonido || !ac || ac.state !== 'running') return; fs.forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * .09; o.frequency.value = f; g.gain.setValueAtTime(.08, t); g.gain.exponentialRampToValueAtTime(.001, t + .11); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + .12); }); }
  let tVoz = -9e9, pend = null, tPend = 0;
  function hablar(t, ya) {
    if (!aj.voz || !window.speechSynthesis) return; const falta = 2600 - (performance.now() - tVoz); clearTimeout(tPend);
    if (!ya && falta > 0) { pend = t; tPend = setTimeout(() => pend && hablar(pend, true), falta); return; } // no se pierde: espera su turno
    pend = null; tVoz = performance.now(); speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'es-MX'; u.rate = 1.08; speechSynthesis.speak(u);
  }
  const callar = () => { clearTimeout(tPend); pend = null; window.speechSynthesis?.cancel(); };

  /* ---------- pantalla ---------- */
  function lienzo(cv) { const d = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); cv.veces = (cv.veces || 0) + 1; } const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); return { c, w, h, nuevo: cv.veces }; }
  let bucle = null; function animar(fn) { const yo = bucle = {}; let p = performance.now(); const f = t => { if (bucle !== yo) return; fn(lim((t - p) / 1000, .001, .05), t / 1000); p = t; requestAnimationFrame(f); }; requestAnimationFrame(f); }
  let tAv; function avisar(t) { const a = $('#aviso'), z = raiz.getBoundingClientRect(), q = $$('.perilla,.aba,.pie,.tabs,.inf', raiz).map(e => e.getBoundingClientRect()).find(r => r.height); a.style.left = z.left + z.width / 2 + 'px'; a.style.maxWidth = Math.min(420, z.width - 32) + 'px'; a.style.bottom = Math.max(18, innerHeight - (q?.height ? q.top : innerHeight - 8) + 10) + 'px'; a.textContent = t; a.classList.add('on'); clearTimeout(tAv); tAv = setTimeout(() => a.classList.remove('on'), 3400); }
  const cargando = t => { raiz.innerHTML = `<div class="cu" style="display:grid;place-content:center;text-align:center"><b role="status">${esc(t)}…</b></div>`; };
  const cab = (t, volver, extra = '<span class="hueco"></span>') => `<header class="cab fina"><button class="ib" data-a="ir" data-ir="${volver}" aria-label="Volver">${ic('atras')}</button><h1>${t}</h1>${extra}</header>`;
  const inter = (k, b, s, v = aj[k], a = 'aj') => `<button class="sw" role="switch" aria-checked="${!!v}" data-a="${a}" data-k="${k}"><span><b>${b}</b>${s ? `<small>${s}</small>` : ''}</span><i></i></button>`;
  const seg = (g, ops, v) => `<div class="seg" role="group">${ops.map(o => { const [k, t] = Array.isArray(o) ? o : [o, o]; return `<button data-a="seg" data-g="${g}" data-v="${esc(k)}" aria-pressed="${k == v}">${t}</button>`; }).join('')}</div>`;

  function gestos(cv, { mover, zoom, toque }) {
    const p = new Map(); let mv = 0, d0 = 0; const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('pointerdown', e => { try { cv.setPointerCapture(e.pointerId); } catch { /* puntero sintético */ } p.set(e.pointerId, pos(e)); if (p.size === 1) mv = 0; if (p.size === 2) { const [a, b] = [...p.values()]; d0 = Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])); mv = 99; } });
    cv.addEventListener('pointermove', e => {
      if (!p.has(e.pointerId)) return; const a = p.get(e.pointerId), b = pos(e); p.set(e.pointerId, b);
      if (p.size === 1) { mv += Math.hypot(b[0] - a[0], b[1] - a[1]); mover?.(b[0] - a[0], b[1] - a[1]); }
      else if (p.size === 2 && zoom) { const [q, r] = [...p.values()], d = Math.max(1, Math.hypot(q[0] - r[0], q[1] - r[1])); zoom(d / d0, (q[0] + r[0]) / 2, (q[1] + r[1]) / 2); mover?.((b[0] - a[0]) / 2, (b[1] - a[1]) / 2); d0 = d; }
    });
    const fin = e => { if (p.delete(e.pointerId) && !p.size && mv < 8 && e.type === 'pointerup') toque?.(...pos(e)); }; cv.addEventListener('pointerup', fin); cv.addEventListener('pointercancel', fin);
    if (zoom) cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * .0015), ...pos(e)); }, { passive: false });
  }
  /** Hoja inferior con foco atrapado; Escape la cierra. */
  function hoja(t, html, { donde = raiz.firstElementChild, alCerrar, cerrable = true } = {}) {
    $('.velo', raiz)?.remove(); $('#aviso').classList.remove('on'); const previo = document.activeElement, v = document.createElement('div'); v.className = 'velo'; v.innerHTML = `<div class="hoja" role="dialog" aria-modal="true" aria-label="${esc(t)}"><h2>${t}</h2>${html}</div>`; donde.append(v);
    const cierra = () => { if (!v.isConnected) return; v.remove(); alCerrar?.(); previo?.isConnected && previo.focus?.(); }; v.addEventListener('keydown', e => { if (e.key === 'Escape' && cerrable) cierra(); if (e.key === 'Tab') { const f = $$('button:not(:disabled),input,select', v), a = f[0], z = f.at(-1); if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } } });
    $('.b', v)?.focus(); return cierra;
  }

  /* ---------- navegación ---------- */
  const P = {}, E = { actual: '', acc: {}, salir: null, turno: 0 };
  const globales = { ir: b => ir(b.dataset.ir), aj: b => { const k = b.dataset.k; aj[k] = !aj[k]; guardarAj(); b.setAttribute('aria-checked', aj[k]); if (k === 'voz' && aj.voz) hablar('Voz guía activada', true); if (k === 'sonido') tono(880); }, cierra: () => { } };
  function ir(id, ...a) { if (!Object.hasOwn(P, id)) id = 'laminas'; const s = E.salir; E.salir = null; s?.(); bucle = null; callar(); E.turno++; E.acc = { ...globales }; E.actual = id; Opitascopio.grabadora?.anotar('pantalla', id); Opitascopio.sesion?.soltarCamara(id); P[id].ver(...a); Opitascopio.concha?.(id); }
  /** Para código con esperas: ¿seguimos en la misma visita a la pantalla? */
  const vigente = () => { const t = E.turno; return () => t === E.turno; };
  raiz.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) E.acc[b.dataset.a]?.(b, e); });

  return { $, $$, raiz, esc, num, lim, plural, espera, lz, quieto, movil, ic, aj, guardarAj, experto, tono, hablar, callar, lienzo, animar, avisar, cargando, cab, inter, seg, gestos, hoja, P, E, ir, vigente };
})();
