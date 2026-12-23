/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Tejido simulado. Las coordenadas están en µm; la escala 1 equivale a 20×.
   A más escala se dibuja más detalle (cromatina, gránulos) sobre las mismas células.
   Dibuja cortes esquemáticos: sirven para validar la app, no para enseñar histología. */
const Tejido = (() => {
  const W = 3600, H = 2600, TAU = Math.PI * 2;
  const VIDRIO = '#f7f4f6';

  function azar(seed) {
    return () => {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const NUC = ['#4b2f8a', '#56399a', '#432a7c', '#6245a3'];

  let esc = 1, vis = [0, 0, W, H]; // escala y recorte en curso
  const fuera = (x, y, q) => x < vis[0] - q || y < vis[1] - q || x > vis[2] + q || y > vis[3] + q;
  function nucleo(c, r, x, y, a, b, ang) {
    const col = NUC[(r() * 4) | 0]; if (fuera(x, y, 14)) return;
    c.fillStyle = col; c.beginPath(); c.ellipse(x, y, a, b, ang, 0, TAU); c.fill();
    if (esc > 1.4) cromatina(c, x, y, a, b, ang, .62);
  }
  /** Detalle interno del núcleo. Usa su propio azar para no alterar el resto del dibujo. */
  function cromatina(c, x, y, a, b, ang, claro) {
    const h = azar((x * 131 + y * 9781) | 0), co = Math.cos(ang), se = Math.sin(ang);
    c.fillStyle = `rgba(158,134,208,${claro})`; c.beginPath(); c.ellipse(x, y, a * .8, b * .78, ang, 0, TAU); c.fill();
    const n = 5 + Math.min(12, a * b * .35);
    for (let i = 0; i < n; i++) {
      const t = h() * TAU, d = Math.sqrt(h()) * .74, u = Math.cos(t) * d * a, v = Math.sin(t) * d * b;
      c.fillStyle = i ? 'rgba(62,36,122,.72)' : 'rgba(48,22,100,.95)';
      c.beginPath(); c.arc(x + u * co - v * se, y + u * se + v * co, b * (i ? .1 + h() * .13 : .24), 0, TAU); c.fill();
    }
  }
  /** Textura fina del tejido, en píxeles de la imagen: es lo que se pierde primero al desenfocar. */
  let gr = null;
  function grano(c, fuerza) {
    if (!gr) {
      gr = document.createElement('canvas'); gr.width = gr.height = 256; const k = gr.getContext('2d'), d = k.createImageData(256, 256), h = azar(77);
      const g2 = Array.from({ length: 128 * 128 }, () => h() - .5);
      for (let i = 0; i < 65536; i++) { const v = (h() - .5) * .8 + g2[((i >> 9) << 7) + ((i & 255) >> 1)] * 1.2; d.data[i * 4] = v > 0 ? 255 : 90; d.data[i * 4 + 1] = v > 0 ? 246 : 30; d.data[i * 4 + 2] = v > 0 ? 252 : 90; d.data[i * 4 + 3] = Math.min(255, Math.abs(v) * 255); }
      k.putImageData(d, 0, 0);
    }
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = fuerza; c.fillStyle = c.createPattern(gr, 'repeat'); c.fillRect(0, 0, c.canvas.width, c.canvas.height); c.restore();
  }
  function banda(c, f, g, x0, x1) {
    c.beginPath();
    for (let x = x0; x <= x1; x += 16) c.lineTo(x, f(x));
    for (let x = x1; x >= x0; x -= 16) c.lineTo(x, g(x));
    c.closePath();
  }
  function fibra(c, x, y, largo, ang, onda, r) {
    const dx = Math.cos(ang), dy = Math.sin(ang), n = (r() - .5) * onda;
    c.beginPath(); c.moveTo(x, y);
    c.bezierCurveTo(x + dx * largo * .3 - dy * n, y + dy * largo * .3 + dx * n,
      x + dx * largo * .7 + dy * n, y + dy * largo * .7 - dx * n, x + dx * largo, y + dy * largo);
    c.stroke();
  }
  function anillo(c, x, y, rad, irreg, r) {
    c.beginPath();
    const f = r() * 6, k = 18;
    for (let i = 0; i <= k; i++) {
      const a = i / k * TAU, q = rad * (1 + irreg * Math.sin(a * 3 + f) + irreg * .6 * Math.sin(a * 5 + f * 2));
      c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    c.closePath();
  }
  function vaso(c, r, x, y, rad, pared) {
    anillo(c, x, y, rad, .05, r); c.fillStyle = '#d9789f'; c.fill();
    for (let i = 0; i < rad * .9; i++) {
      const a = r() * TAU, q = rad - pared * (.15 + r() * .7);
      nucleo(c, r, x + Math.cos(a) * q, y + Math.sin(a) * q, 6, 2.2, a + Math.PI / 2);
    }
    anillo(c, x, y, rad - pared, .07, r); c.fillStyle = '#fbf3f5'; c.fill();
    const n = (rad - pared) ** 2 / 60;
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, q = Math.sqrt(r()) * (rad - pared - 6);
      c.fillStyle = r() < .5 ? '#d9564f' : '#e06c62';
      c.beginPath(); c.arc(x + Math.cos(a) * q, y + Math.sin(a) * q, 3.6, 0, TAU); c.fill();
    }
  }
  function manchas(c, r) {
    for (let i = 0; i < 26; i++) {
      const x = r() * W, y = r() * H, q = 200 + r() * 420, g = c.createRadialGradient(x, y, 0, x, y, q);
      const col = r() < .5 ? '214,120,170' : '255,240,248';
      g.addColorStop(0, `rgba(${col},.13)`); g.addColorStop(1, `rgba(${col},0)`);
      c.fillStyle = g; c.fillRect(x - q, y - q, q * 2, q * 2);
    }
    if (esc > .3) grano(c, esc > 1.4 ? .18 : .12);
  }
  function contorno(c, r, arriba, abajo, x0, x1) {
    c.beginPath();
    for (let x = x0; x <= x1; x += 14) c.lineTo(x, arriba(x));
    const ya = arriba(x1), yb = abajo(x1);
    for (let i = 0; i <= 40; i++) c.lineTo(x1 + 26 * Math.sin(i * .5) + r() * 16, ya + (yb - ya) * i / 40);
    for (let x = x1; x >= x0; x -= 14) c.lineTo(x, abajo(x) + r() * 8);
    const yc = abajo(x0), yd = arriba(x0);
    for (let i = 0; i <= 40; i++) c.lineTo(x0 + 24 * Math.sin(i * .6) - r() * 16, yc + (yd - yc) * i / 40);
    c.closePath();
  }

  function colon(c, r) {
    const X0 = 380, X1 = 3220;
    const s = x => 330 + 55 * Math.sin(x / 420 + .5) + 16 * Math.sin(x / 120) + 130 * ((x - 1800) / 1420) ** 2;
    const mm = x => s(x) + 540, sm = x => mm(x) + 52;
    const me = x => sm(x) + 400 + 60 * Math.sin(x / 310 + 1), mi = x => me(x) + 330, fin = x => me(x) + 640 + 12 * Math.sin(x / 90);
    c.save(); contorno(c, r, s, fin, X0, X1); c.clip();
    c.fillStyle = '#eab9d2'; c.fillRect(0, 0, W, H);

    // submucosa: colágeno laxo
    banda(c, sm, me, 300, 3300); c.fillStyle = '#f8e3ec'; c.fill();
    for (let i = 0; i < 5200; i++) {
      const x = 340 + r() * 2920, y = sm(x) + r() * (me(x) - sm(x));
      c.strokeStyle = ['rgba(233,160,190,.55)', 'rgba(240,186,208,.6)', 'rgba(222,140,175,.45)'][(r() * 3) | 0];
      c.lineWidth = 2 + r() * 5; fibra(c, x, y, 50 + r() * 110, (r() - .5) * 1.1, 40, r);
    }
    for (let i = 0; i < 1500; i++) {
      const x = 340 + r() * 2920, y = sm(x) + r() * (me(x) - sm(x));
      nucleo(c, r, x, y, 6.5, 2, (r() - .5) * 1.2);
    }
    // lobulillo de grasa
    for (let i = 0; i < 46; i++) {
      const a = r() * TAU, q = Math.sqrt(r()), x = 2660 + Math.cos(a) * q * 190, y = sm(2660) + 215 + Math.sin(a) * q * 100;
      anillo(c, x, y, 26 + r() * 9, .05, r); c.fillStyle = '#fdf9fb'; c.fill(); c.strokeStyle = '#e3a3bf'; c.lineWidth = 2.2; c.stroke();
    }
    const vasos = [[840, 190, 74, 30], [1010, 260, 58, 11], [1690, 230, 62, 24], [1830, 170, 46, 9], [2240, 250, 52, 20], [3010, 200, 50, 18]];
    vasos.forEach(([x, dy, q, p]) => vaso(c, r, x, sm(x) + dy, q, p));

    // muscular externa: capa interna (corte transversal) y externa (longitudinal)
    banda(c, me, mi, 300, 3300); c.fillStyle = '#e08fb6'; c.fill();
    for (let i = 0; i < 15000; i++) {
      const x = 340 + r() * 2920, y = me(x) + r() * (mi(x) - me(x));
      c.fillStyle = r() < .5 ? 'rgba(243,190,212,.5)' : 'rgba(203,104,152,.32)';
      c.beginPath(); c.arc(x, y, 3 + r() * 4, 0, TAU); c.fill();
    }
    for (let i = 0; i < 3300; i++) { const x = 340 + r() * 2920; nucleo(c, r, x, me(x) + r() * 330, 3.1, 2.7, 0); }
    for (let k = 0; k < 17; k++) {
      const x = 420 + k * 170 + r() * 60; c.strokeStyle = 'rgba(250,228,238,.9)'; c.lineWidth = 5 + r() * 5;
      fibra(c, x, me(x), 330, 1.45 + r() * .25, 70, r);
    }
    banda(c, mi, x => fin(x) + 30, 300, 3300); c.fillStyle = '#dc86b0'; c.fill();
    for (let i = 0; i < 4200; i++) {
      const x = 300 + r() * 2900, y = mi(x) + r() * 330;
      c.strokeStyle = r() < .5 ? 'rgba(245,195,215,.45)' : 'rgba(196,98,148,.35)';
      c.lineWidth = 2 + r() * 3; fibra(c, x, y, 90 + r() * 130, Math.atan2(mi(x + 50) - mi(x), 50) + (r() - .5) * .08, 16, r);
    }
    for (let i = 0; i < 2600; i++) { const x = 340 + r() * 2920; nucleo(c, r, x, mi(x) + 8 + r() * 300, 9.5, 2.1, Math.atan2(mi(x + 50) - mi(x), 50) + (r() - .5) * .15); }
    // plexo mientérico
    const plexos = [760, 1420, 1980, 2600, 3060];
    plexos.forEach(x => {
      const y = mi(x); c.fillStyle = '#f3d3e2'; c.beginPath(); c.ellipse(x, y, 82, 26, Math.atan2(mi(x + 50) - mi(x), 50), 0, TAU); c.fill();
      for (let i = 0; i < 5; i++) {
        const gx = x - 56 + i * 28, gy = y + (r() - .5) * 18;
        c.fillStyle = '#c795c4'; c.beginPath(); c.ellipse(gx, gy, 12, 9, r(), 0, TAU); c.fill();
        c.fillStyle = '#eee0f1'; c.beginPath(); c.arc(gx + 2, gy, 4.6, 0, TAU); c.fill();
        c.fillStyle = '#3f2676'; c.beginPath(); c.arc(gx + 2, gy, 1.8, 0, TAU); c.fill();
      }
      for (let i = 0; i < 26; i++) nucleo(c, r, x + (r() - .5) * 140, y + (r() - .5) * 34, 4.5, 1.8, r() * 3);
    });

    // muscular de la mucosa
    banda(c, mm, sm, 300, 3300); c.fillStyle = '#d97fa9'; c.fill();
    for (let i = 0; i < 1300; i++) {
      const x = 320 + r() * 2900, an = Math.atan2(mm(x + 40) - mm(x), 40);
      c.strokeStyle = r() < .5 ? 'rgba(244,190,212,.5)' : 'rgba(190,90,140,.4)'; c.lineWidth = 2.4;
      fibra(c, x, mm(x) + r() * 50, 70 + r() * 60, an, 8, r);
      if (i % 2) nucleo(c, r, x, mm(x) + 4 + r() * 44, 8.5, 1.9, an);
    }
    // lámina propia
    const criptas = [];
    for (let x = 400; x < 3230; x += 88 + r() * 14) if (Math.abs(x - 1395) > 190) criptas.push(x);
    for (let i = 0; i < 9500; i++) {
      const x = 340 + r() * 2920, y = s(x) + 20 + r() * 515, q = r();
      if (q < .62) nucleo(c, r, x, y, 3.4, 3.1, 0);
      else if (q < .9) nucleo(c, r, x, y, 5.6, 1.8, 1.2 + r() * .8);
      else { c.fillStyle = '#e4677f'; c.beginPath(); c.arc(x, y, 4, 0, TAU); c.fill(); nucleo(c, r, x + 1, y, 2.2, 1.8, 0); }
    }
    // folículo linfoide
    const fx = 1395, fy = mm(1395) - 120;
    for (let i = 0; i < 6200; i++) {
      const a = r() * TAU, q = Math.sqrt(r()), x = fx + Math.cos(a) * q * 178, y = fy + Math.sin(a) * q * 215;
      if (q < .5 && r() < .62) { c.fillStyle = 'rgba(226,190,222,.8)'; c.beginPath(); c.arc(x, y, 5, 0, TAU); c.fill(); }
      else nucleo(c, r, x, y, 3.3, 3.1, 0);
    }
    // criptas
    criptas.forEach(x0 => {
      const y0 = s(x0) - 4, y1 = mm(x0) - 38 - r() * 26, incl = (r() - .5) * 34, pan = (r() - .5) * 26;
      const P = t => [x0 + incl * t + pan * Math.sin(t * Math.PI), y0 + (y1 - y0) * t];
      const traza = () => { c.beginPath(); for (let t = 0; t <= 1.001; t += .1) c.lineTo(...P(t)); };
      c.lineCap = 'round';
      c.strokeStyle = '#f3cfe0'; c.lineWidth = 80; traza(); c.stroke();
      c.strokeStyle = '#d3a2cd'; c.lineWidth = 73; traza(); c.stroke();
      const n = Math.round((y1 - y0) / 7.6);
      for (let i = 0; i <= n; i++) for (const l of [-1, 1]) {
        const [x, y] = P(i / n); nucleo(c, r, x + l * (30 + r() * 3), y + r() * 2, 5.6, 3, 0);
      }
      for (let i = 1; i < 11; i++) { const a = i / 11 * Math.PI, [x, y] = P(1); nucleo(c, r, x + Math.cos(a) * 31, y + Math.sin(a) * 31, 5.6, 3, a); }
      const g = Math.round((y1 - y0) / 16.5);
      for (let i = 1; i <= g; i++) for (const l of [-1, 1]) {
        if (r() < .1) continue;
        const [x, y] = P(i / g); c.fillStyle = r() < .5 ? '#efe7f6' : '#e6dcf1';
        c.beginPath(); c.ellipse(x + l * 16, y + l * 3, 11.5, 7.4, l * .2, 0, TAU); c.fill();
        c.strokeStyle = 'rgba(178,130,190,.75)'; c.lineWidth = 1.2; c.stroke();
      }
      c.strokeStyle = '#fcf6f9'; c.lineWidth = 6 + r() * 5; traza(); c.stroke();
    });
    // epitelio superficial
    const ent = x => criptas.some(q => Math.abs(q - x) < 9);
    c.strokeStyle = '#d59dc6'; c.lineWidth = 62; c.lineCap = 'butt'; c.beginPath();
    for (let x = 340; x < 3270; x += 8) ent(x) ? c.stroke() || c.beginPath() : c.lineTo(x, s(x)); c.stroke();
    for (let x = 380; x < 3230; x += 6.6) if (!ent(x)) nucleo(c, r, x, s(x) + 21 + r() * 4, 6.4, 2.6, Math.PI / 2);
    for (let x = 390; x < 3220; x += 34 + r() * 30) if (!ent(x)) { c.fillStyle = '#efe7f6'; c.beginPath(); c.ellipse(x, s(x) + 9, 5.5, 8, 0, 0, TAU); c.fill(); }
    manchas(c, r); c.restore();

    const cr = criptas[14], cr2 = criptas[20];
    return [
      { x: cr, y: s(cr) + 330, n: 'Cripta de Lieberkühn', d: 'Glándula tubular recta que baja hasta la muscular de la mucosa.' },
      { x: cr2 + 16, y: s(cr2) + 240, n: 'Célula caliciforme', d: 'Produce moco; se ve clara porque el moco casi no toma H&E.' },
      { x: 2350, y: mm(2350) + 26, n: 'Muscular de la mucosa', d: 'Banda fina de músculo liso que separa mucosa y submucosa.' },
      { x: 840, y: sm(840) + 190, n: 'Arteria de la submucosa', d: 'Pared muscular gruesa y luz con glóbulos rojos.' },
      { x: 1980, y: mi(1980), n: 'Plexo mientérico', d: 'Neuronas ganglionares entre las dos capas de la muscular externa.' },
      { x: fx, y: fy, n: 'Folículo linfoide', d: 'Acúmulo de linfocitos con centro más claro.' },
    ];
  }

  function rinon(c, r) {
    const arr = x => 380 + 330 * ((x - 1800) / 1450) ** 2 + 18 * Math.sin(x / 150), ab = x => 2260 - 150 * ((x - 1700) / 1450) ** 2 + 24 * Math.sin(x / 210);
    c.save(); contorno(c, r, arr, ab, 400, 3200); c.clip();
    c.fillStyle = '#f2cfdd'; c.fillRect(0, 0, W, H);
    const G = [];
    for (let k = 0; k < 900 && G.length < 21; k++) {
      const x = 560 + r() * 2480, y = 640 + r() * 1440, q = 88 + r() * 18;
      if (y > arr(x) + 140 && y < ab(x) - 130 && G.every(g => Math.hypot(g[0] - x, g[1] - y) > 370)) G.push([x, y, q]);
    }
    const V = [[1130, 1960, 88, 34], [2370, 1990, 72, 26], [2760, 1180, 54, 20]].filter(v => G.every(g => Math.hypot(g[0] - v[0], g[1] - v[1]) > 190));
    for (let y = 340, f = 0; y < 2300; y += 55, f++) for (let x = 400 + (f % 2) * 32; x < 3220; x += 64) {
      const px = x + (r() - .5) * 18, py = y + (r() - .5) * 14, q = 26 + r() * 7;
      if (G.some(g => Math.hypot(g[0] - px, g[1] - py) < g[2] + 26) || V.some(v => Math.hypot(v[0] - px, v[1] - py) < v[2] + 26)) continue;
      const prox = r() < .68;
      anillo(c, px, py, q + 1, .06, r); c.fillStyle = prox ? '#dd82a6' : '#ecb6cc'; c.fill(); c.strokeStyle = 'rgba(180,90,135,.55)'; c.lineWidth = 1.4; c.stroke();
      const n = prox ? 5 + r() * 3 : 7 + r() * 4, a0 = r() * 6;
      for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU; nucleo(c, r, px + Math.cos(a) * q * .66, py + Math.sin(a) * q * .66, 4, 3.8, 0); }
      anillo(c, px, py, q * (prox ? .24 : .42), prox ? .2 : .08, r); c.fillStyle = prox ? '#f7dfe8' : '#fdf7f9'; c.fill();
    }
    for (let i = 0; i < 2600; i++) nucleo(c, r, 420 + r() * 2760, 400 + r() * 1850, 3.4, 1.7, r() * 3);
    G.forEach(([x, y, q]) => {
      anillo(c, x, y, q + 7, .03, r); c.fillStyle = '#e2a0bd'; c.fill();
      anillo(c, x, y, q + 2, .03, r); c.fillStyle = '#fdf8fa'; c.fill();
      for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; nucleo(c, r, x + Math.cos(a) * (q + 4), y + Math.sin(a) * (q + 4), 6, 1.9, a + Math.PI / 2); }
      const u = q - 14;
      for (let i = 0; i < 120; i++) {
        const a = r() * TAU, d = Math.sqrt(r()) * (u - 12); c.fillStyle = r() < .5 ? '#e39dbd' : '#d784ab';
        c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 10 + r() * 6, 0, TAU); c.fill();
      }
      for (let i = 0; i < 70; i++) { const a = r() * TAU, d = Math.sqrt(r()) * u; c.fillStyle = 'rgba(253,240,246,.9)'; c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 3 + r() * 2.4, 0, TAU); c.fill(); }
      for (let i = 0; i < 175; i++) { const a = r() * TAU, d = Math.sqrt(r()) * u; nucleo(c, r, x + Math.cos(a) * d, y + Math.sin(a) * d, 3.7, 3, r() * 3); }
    });
    V.forEach(v => vaso(c, r, ...v));
    manchas(c, r); c.restore();
    const g = G[2], g2 = G[5];
    return [
      { x: g[0], y: g[1], n: 'Glomérulo', d: 'Ovillo de capilares donde se filtra la sangre.' },
      { x: g2[0] + g2[2] - 6, y: g2[1], n: 'Espacio de Bowman', d: 'Hendidura clara que recoge el filtrado.' },
      { x: V[0] ? V[0][0] : 1130, y: V[0] ? V[0][1] : 1960, n: 'Vaso cortical', d: 'Corte transversal con glóbulos rojos en la luz.' },
    ];
  }

  function piel(c, r) {
    const s = x => 360 + 40 * Math.sin(x / 260) + 12 * Math.sin(x / 70), q = x => s(x) + 190 + 14 * Math.sin(x / 90);
    const b = x => q(x) + 150 + 105 * Math.abs(Math.sin(x / 74)) + 20 * Math.sin(x / 31), h = x => 1780 + 70 * Math.sin(x / 340), f = x => 2230 + 25 * Math.sin(x / 200);
    c.save(); contorno(c, r, s, f, 400, 3200); c.clip();
    c.fillStyle = '#f6cfdd'; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 7600; i++) {
      const x = 340 + r() * 2900, y = b(x) - 20 + r() * (h(x) - b(x) + 40), prof = (y - b(x)) / 1100;
      c.strokeStyle = ['rgba(236,132,168,.6)', 'rgba(243,166,192,.65)', 'rgba(226,112,155,.45)'][(r() * 3) | 0];
      c.lineWidth = 3 + r() * 5 + prof * 10; fibra(c, x, y, 40 + prof * 110 + r() * 50, (r() - .5) * 1.9, 40, r);
    }
    for (let i = 0; i < 2300; i++) { const x = 380 + r() * 2840; nucleo(c, r, x, b(x) + r() * 1050, 6, 1.9, r() * 3); }
    banda(c, h, x => f(x) + 40, 340, 3260); c.fillStyle = '#f4d5e0'; c.fill();
    for (let y = 1740; y < 2290; y += 52) for (let x = 390; x < 3230; x += 60) {
      const px = x + (r() - .5) * 22, py = y + (r() - .5) * 18; if (py < h(px) + 24) continue;
      anillo(c, px, py, 29 + r() * 5, .06, r); c.fillStyle = '#fdfafb'; c.fill(); c.strokeStyle = '#e4a6c0'; c.lineWidth = 2; c.stroke();
    }
    banda(c, q, b, 340, 3260); c.fillStyle = '#c793c3'; c.fill();
    for (let x = 390; x < 3220; x += 10.5) for (let y = q(x) + 14; y < b(x) - 9; y += 13) {
      const t = (y - q(x)) / (b(x) - q(x)); nucleo(c, r, x + (r() - .5) * 6, y + (r() - .5) * 6, 4.4, 2.6 + t * 1.6, t * 1.5);
    }
    for (let x = 390; x < 3220; x += 5) nucleo(c, r, x, b(x) - 6, 5.4, 2.6, Math.PI / 2);
    c.strokeStyle = '#6a3f8f'; c.lineWidth = 15; c.beginPath(); for (let x = 340; x < 3260; x += 12) c.lineTo(x, q(x) + 2); c.stroke();
    banda(c, s, q, 340, 3260); c.fillStyle = '#ee9db7'; c.fill();
    for (let i = 0; i < 1500; i++) {
      const x = 340 + r() * 2860, y = s(x) + r() * 185; c.strokeStyle = r() < .4 ? 'rgba(255,238,244,.75)' : 'rgba(218,98,140,.35)';
      c.lineWidth = 1.5 + r() * 2.5; fibra(c, x, y, 60 + r() * 120, Math.atan2(s(x + 40) - s(x), 40), 12, r);
    }
    const gl = [[900, 1520], [1750, 1600], [2620, 1500]];
    gl.forEach(([gx, gy]) => {
      for (let i = 0; i < 26; i++) {
        const a = r() * TAU, d = Math.sqrt(r()) * 130, x = gx + Math.cos(a) * d * 1.2, y = gy + Math.sin(a) * d, k = 21 + r() * 5;
        anillo(c, x, y, k, .05, r); c.fillStyle = i % 3 ? '#e3b3cf' : '#b27fb8'; c.fill();
        for (let j = 0; j < 10; j++) { const t = j / 10 * TAU; nucleo(c, r, x + Math.cos(t) * k * .7, y + Math.sin(t) * k * .7, 3.6, 3.2, 0); }
        c.fillStyle = '#fdf6f9'; c.beginPath(); c.arc(x, y, k * .26, 0, TAU); c.fill();
      }
      c.strokeStyle = '#b27fb8'; c.lineWidth = 24; fibra(c, gx, gy - 110, gy - 110 - b(gx), -Math.PI / 2, 60, r);
      c.strokeStyle = '#fdf6f9'; c.lineWidth = 5; c.stroke();
    });
    [[1300, 1290, 46, 17], [2200, 1330, 52, 19]].forEach(v => vaso(c, r, ...v));
    manchas(c, r); c.restore();
    return [
      { x: 1500, y: s(1500) + 95, n: 'Estrato córneo', d: 'Capa gruesa de queratina sin núcleos, propia de la piel gruesa.' },
      { x: 2090, y: b(2090) - 40, n: 'Epidermis', d: 'Epitelio plano estratificado con crestas hacia la dermis.' },
      { x: 1750, y: 1600, n: 'Glándula sudorípara', d: 'Ovillo secretor ecrino en la dermis profunda.' },
    ];
  }

  /** Frotis de sangre: glóbulos rojos de unos 7 µm, leucocitos y plaquetas. */
  function frotis(c, r) {
    c.fillStyle = '#f5f1ee'; c.fillRect(0, 0, W, H);
    const L = [], G = 78;
    for (let y = 30; y < H; y += G) for (let x = 30; x < W; x += G) { const q = r(); L.push([x + r() * 50, y + r() * 50, q < .6 ? 'n' : q < .87 ? 'l' : q < .94 ? 'm' : 'e', r()]); }
    const rad = { n: 6.6, l: 4.7, m: 8.4, e: 6.9 }, cerca = (x, y) => { const i = Math.floor((x - 30) / G), j = Math.floor((y - 30) / G), nx = Math.ceil((W - 30) / G); for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) { const l = a >= 0 && a < nx && L[b * nx + a]; if (l && Math.hypot(l[0] - x, l[1] - y) < rad[l[2]] + 3.2) return true; } return false; };
    for (let y = 0, f = 0; y < H; y += 7.4, f++) for (let x = (f % 2) * 4.2; x < W; x += 8.5) {
      const q = r(), px = x + (r() - .5) * 3.4, py = y + (r() - .5) * 3, k = 3.35 + r() * .6;
      if (q < .2 || fuera(px, py, 6) || cerca(px, py)) { if (q < .035 && !fuera(px, py, 6) && !cerca(px, py)) { c.fillStyle = '#9a76b8'; c.beginPath(); c.ellipse(px, py, 1.3, 1, q * 90, 0, TAU); c.fill(); if (esc > 1.4) { c.fillStyle = '#6d4796'; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(px + Math.cos(i * 1.7) * .6, py + Math.sin(i * 1.7) * .5, .25, 0, TAU); c.fill(); } } } continue; }
      if (esc > 1.4) { const g = c.createRadialGradient(px, py, k * .1, px, py, k); g.addColorStop(0, '#f6ddd4'); g.addColorStop(.38, '#eebfb3'); g.addColorStop(.72, '#d98c80'); g.addColorStop(1, '#d28376'); c.fillStyle = g; } else c.fillStyle = '#e2a498';
      c.beginPath(); c.ellipse(px, py, k, k * (.9 + q * .1), q * 9, 0, TAU); c.fill();
      if (esc > 1.4) { c.strokeStyle = 'rgba(170,86,78,.6)'; c.lineWidth = .22; c.stroke(); }
    }
    const M = {};
    L.forEach(([x, y, t, u]) => {
      const d = Math.hypot(x - W / 2, y - H / 2); if (!M[t] || d < M[t][2]) M[t] = [x, y, d];
      if (fuera(x, y, 12)) return; const R = rad[t], h = azar((u * 1e9) | 0), nuc = '#5a3390';
      c.fillStyle = { n: '#f3dcdf', l: '#a9bbea', m: '#c5cbe2', e: '#f6dccb' }[t]; c.beginPath(); c.arc(x, y, R, 0, TAU); c.fill(); c.strokeStyle = 'rgba(120,90,140,.5)'; c.lineWidth = .25; c.stroke();
      if (t === 'e' || t === 'n') { const n = t === 'e' ? 120 : 90; for (let i = 0; i < n; i++) { const a = h() * TAU, q = Math.sqrt(h()) * (R - .6); c.fillStyle = t === 'e' ? '#e2683a' : 'rgba(178,120,160,.75)'; c.beginPath(); c.arc(x + Math.cos(a) * q, y + Math.sin(a) * q, t === 'e' ? .55 : .2, 0, TAU); c.fill(); } }
      const lob = (a, q, p, s) => { const lx = x + Math.cos(a) * q, ly = y + Math.sin(a) * q; c.fillStyle = nuc; c.beginPath(); c.ellipse(lx, ly, p, s, a + 1.2, 0, TAU); c.fill(); if (esc > 1.4) cromatina(c, lx, ly, p, s, a + 1.2, .3); return [lx, ly]; };
      if (t === 'l') lob(u * 6, .5, 3.9, 3.7);
      else if (t === 'm') { lob(u * 6, 2.2, 5, 3); lob(u * 6 + 1.1, 2.9, 3.6, 2.6); }
      else { const n = t === 'e' ? 2 : 3 + Math.floor(u * 2.9); c.strokeStyle = nuc; c.lineWidth = .8; const P = []; for (let i = 0; i < n; i++) P.push([u * 6 + i * (t === 'e' ? 2 : 1.25), 3]); c.beginPath(); P.forEach(([a, q]) => c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q)); c.stroke(); P.forEach(([a, q], i) => lob(a, q, t === 'e' ? 2.7 : 2.1, t === 'e' ? 2 : 1.6)); }
    });
    if (esc > .3) grano(c, .09);
    const m = (t, n, d) => ({ x: M[t][0], y: M[t][1], n, d });
    return [m('n', 'Neutrófilo', 'Núcleo en 3 a 5 lóbulos y gránulos finos.'), m('l', 'Linfocito', 'Núcleo redondo y denso, con poco citoplasma.'), m('e', 'Eosinófilo', 'Núcleo de dos lóbulos y gránulos anaranjados.'), m('m', 'Monocito', 'El más grande, con núcleo en forma de riñón.')];
  }

  const GEN = { colon: [colon, 11], rinon: [rinon, 27], piel: [piel, 5], frotis: [frotis, 41] };

  /** Dibuja el tejido completo a la escala dada, opcionalmente solo un recorte. */
  function dibujar(tipo, e = 1, rec) {
    const cv = document.createElement('canvas'), z = rec || { x: 0, y: 0, w: W, h: H };
    cv.width = Math.round(z.w * e); cv.height = Math.round(z.h * e); esc = e; vis = [z.x, z.y, z.x + z.w, z.y + z.h];
    const c = cv.getContext('2d');
    c.fillStyle = VIDRIO; c.fillRect(0, 0, cv.width, cv.height);
    c.scale(e, e); c.translate(-z.x, -z.y);
    const [fn, sem] = GEN[tipo];
    return { cv, marcas: fn(c, azar(sem)) };
  }
  return { W, H, VIDRIO, azar, dibujar };
})();
