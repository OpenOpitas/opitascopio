/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Catálogo de muestras, microscopios y teléfonos simulados.
   Nada de esto llega al motor: él solo ve la imagen y lo que la persona declara. */
Opitascopio.muestras = (() => {
  const { W, H, azar, dibujar, VIDRIO } = Tejido, lim = (v, a, b) => Math.max(a, Math.min(b, v));

  const MUESTRAS = {
    colon: { n: 'Colon, pared completa', tin: 'H&E', tipo: 'colon', centro: [1950, 760] },
    rinon: { n: 'Riñón, corteza', tin: 'H&E', tipo: 'rinon', centro: [1750, 1250] },
    piel: { n: 'Piel gruesa', tin: 'H&E', tipo: 'piel', centro: [1750, 620] },
    frotis: { n: 'Frotis de sangre', tin: 'Giemsa', tipo: 'frotis', centro: [1800, 1300], cubre: 'sin' },
    biopsias: { n: 'Biopsias, tres cortes seriados', tin: 'H&E', comp: 'biopsias', centro: [2500, 760] },
    tma: { n: 'Micromatriz de tejidos', tin: 'H&E', comp: 'tma', centro: [1390, 890] },
    palida: { n: 'Colon desteñido', tin: 'H&E', tipo: 'colon', efecto: 'palida', centro: [1950, 760] },
    sintenir: { n: 'Riñón sin teñir', tin: 'Sin teñir', tipo: 'rinon', efecto: 'sintenir', centro: [1750, 1250] },
    plata: { n: 'Riñón, plata', tin: 'Plata', tipo: 'rinon', efecto: 'plata', centro: [1750, 1250] },
    ihq: { n: 'Colon, inmunohistoquímica', tin: 'IHQ', tipo: 'colon', efecto: 'ihq', centro: [1950, 760] },
    gruesa: { n: 'Corte grueso de piel', tin: 'H&E', tipo: 'piel', centro: [1750, 1100], capas: 9 },
  };
  /* holgura: cuánto gira la perilla sin mover nada, en profundidades de campo. */
  const EQUIPOS = {
    clinico: { n: 'Clínico binocular', objetivos: [4, 10, 40, 100], platina: 'carro', luz: 'led', holgura: .4, fn: 20 },
    escolar: { n: 'Escolar', objetivos: [4, 10, 40], platina: 'dedo', luz: 'espejo', holgura: 1, fn: 18 },
    investigacion: { n: 'Investigación', objetivos: [4, 10, 20, 40, 100], platina: 'carro', luz: 'led', holgura: .2, fn: 22 },
    antiguo: { n: 'Antiguo con lámpara amarilla', objetivos: [10, 40, 100], platina: 'carro', luz: 'halogena', holgura: 2.2, fn: 18 },
  };
  /* enfoque: 'sistema' = lo maneja el teléfono y la app solo observa (web); 'controlable' = la app lo ordena (nativa). */
  const TELEFONOS = {
    web: { n: 'Teléfono, app web', enfoque: 'sistema', exposicion: false, balance: true, vibra: false, dMin: .2 },
    nativo: { n: 'Teléfono, app nativa', enfoque: 'controlable', exposicion: true, balance: true, vibra: true, dMin: .2 },
    fijo: { n: 'Teléfono sin autoenfoque', enfoque: 'fijo', exposicion: false, balance: false, vibra: false, dMin: Infinity },
  };
  const LAMINAS = { comun: { n: '76 × 26 mm', mm: [76, 26] }, grande: { n: '76 × 52 mm', mm: [76, 52] }, petro: { n: '46 × 27 mm', mm: [46, 27] }, otra: { n: 'Otro tamaño', mm: null } };

  function region(m, M, centro) {
    const e = M / 20, w = W / e, h = H / e, c = e > 1 ? centro || { x: m.centro[0], y: m.centro[1] } : { x: W / 2, y: H / 2 };
    return { e, w, h, x: e > 1 ? lim(c.x - w / 2, 0, W - w) : c.x - w / 2, y: e > 1 ? lim(c.y - h / 2, 0, H - h) : c.y - h / 2 };
  }
  function parche(c, r, tipo, f, forma) {
    const x0 = Math.max(f.x, r.x), y0 = Math.max(f.y, r.y), x1 = Math.min(f.x + f.w, r.x + r.w), y1 = Math.min(f.y + f.h, r.y + r.h);
    if (x1 - x0 < 2 || y1 - y0 < 2) return;
    const im = dibujar(tipo, r.e, { x: f.sx + x0 - f.x, y: f.sy + y0 - f.y, w: x1 - x0, h: y1 - y0 }).cv;
    c.save(); c.beginPath(); forma(c, (f.x - r.x) * r.e, (f.y - r.y) * r.e, f.w * r.e, f.h * r.e); c.clip();
    c.drawImage(im, (x0 - r.x) * r.e, (y0 - r.y) * r.e); c.restore(); im.width = 0;
  }
  const irregular = (c, x, y, w, h) => {
    for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, q = 1 - .07 * Math.sin(a * 3 + 1) - .05 * Math.sin(a * 7); c.lineTo(x + w / 2 + Math.cos(a) * w / 2 * q, y + h / 2 + Math.sin(a) * h / 2 * q); }
  };
  const COMP = {
    /* Tres cortes de la misma biopsia: misma arquitectura, distintos linfocitos. Difícil a propósito. */
    biopsias(c, r) {
      [[380, 320], [1980, 420], [1180, 1540]].forEach(([x, y], k) => {
        parche(c, r, 'colon', { x, y, w: 1180, h: 800, sx: 1880, sy: 330 }, irregular);
        const q = azar(60 + k); c.fillStyle = '#4b2f8a';
        for (let i = 0; i < 420; i++) {
          const a = q() * 6.3, d = Math.sqrt(q()) * .44, px = (x + 590 + Math.cos(a) * d * 1180 - r.x) * r.e, py = (y + 400 + Math.sin(a) * d * 800 - r.y) * r.e;
          if (px > -9 && py > -9 && px < W + 9 && py < H + 9) { c.beginPath(); c.arc(px, py, 3.4 * r.e, 0, 7); c.fill(); }
        }
      });
    },
    tma(c, r) {
      const T = [['rinon', 700, 900], ['colon', 1900, 420], ['piel', 1500, 420], ['rinon', 1900, 1300], ['colon', 700, 900], ['rinon', 2400, 800], ['piel', 900, 1300], ['colon', 2500, 460], ['rinon', 1200, 1500], ['colon', 1300, 380], ['rinon', 2300, 1500], ['piel', 2100, 900]];
      T.forEach(([t, sx, sy], i) => {
        if (i === 6) return; // un núcleo perdido, como pasa en la realidad
        parche(c, r, t, { x: 260 + (i % 4) * 850, y: 200 + (i / 4 | 0) * 830, w: 590, h: 590, sx, sy }, (c, x, y, w) => c.arc(x + w / 2, y + w / 2, w / 2, 0, 7));
      });
    },
  };
  /** Cambia la tinción píxel por píxel, por franjas para no duplicar la memoria. */
  function efecto(cv, k) {
    const c = cv.getContext('2d'), F = {
      palida: (r, g, b) => [247 + (r - 247) * .24, 244 + (g - 244) * .24, 246 + (b - 246) * .24],
      sintenir: (r, g, b) => { const l = .3 * r + .59 * g + .11 * b, v = 246 + (l - 246) * .13; return [v, v, v - 1]; },
      plata: (r, g, b) => { const t = 1 - Math.pow(Math.min(1, (.3 * r + .59 * g + .11 * b) / 245), 1.5); return [240 - t * 205, 234 - t * 210, 222 - t * 205]; },
      ihq: (r, g, b, x, y) => {
        const mor = (b - g) / 120, zona = Math.sin(x / 210) + Math.sin(y / 170 + x / 400) > .5, l = (r + g + b) / 3;
        if (mor > .42) return zona ? [132, 84, 48] : [92, 112, 168];
        return zona && mor > .22 ? [214 - (245 - l) * .5, 184 - (245 - l) * .6, 150 - (245 - l) * .6] : [l + 6, l + 8, l + 14];
      },
    }[k];
    for (let y = 0; y < cv.height; y += 200) {
      const h = Math.min(200, cv.height - y), d = c.getImageData(0, y, cv.width, h), p = d.data;
      for (let i = 0, n = 0; i < p.length; i += 4, n++) { const q = F(p[i], p[i + 1], p[i + 2], n % cv.width, y + (n / cv.width | 0)); p[i] = q[0]; p[i + 1] = q[1]; p[i + 2] = q[2]; }
      c.putImageData(d, 0, y);
    }
  }
  /** Dibuja la región que se ve con un objetivo. A más aumento, región más pequeña y con más detalle. */
  function mundo(id, M, centro) {
    const m = MUESTRAS[id], r = region(m, M, centro); let q;
    if (m.comp) {
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
      c.fillStyle = VIDRIO; c.fillRect(0, 0, W, H); COMP[m.comp](c, r); q = { cv, marcas: [] };
    } else q = dibujar(m.tipo, r.e, r);
    if (m.efecto) efecto(q.cv, m.efecto);
    return { cv: q.cv, rec: r, upp: 1 / r.e, marcas: q.marcas.map(k => ({ ...k, x: (k.x - r.x) * r.e, y: (k.y - r.y) * r.e })).filter(k => k.x > 0 && k.y > 0 && k.x < W && k.y < H) };
  }
  /** Miniatura de la región que se vería con ese objetivo. */
  function miniatura(id, M, ancho = 720) {
    const m = MUESTRAS[id], r = region(m, M);
    if (!m.comp && !m.efecto) return dibujar(m.tipo, r.e * ancho / W, r).cv;
    const g = mundo(id, M), cv = document.createElement('canvas'); cv.width = ancho; cv.height = ancho * H / W;
    const c = cv.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(g.cv, 0, 0, cv.width, cv.height); g.cv.width = 0; return cv;
  }
  return { MUESTRAS, EQUIPOS, TELEFONOS, LAMINAS, region, mundo, miniatura, W, H };
})();
