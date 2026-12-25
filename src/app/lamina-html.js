/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Una lámina entera en un solo HTML: se manda por un chat y se abre sin internet y sin instalar nada.
   Adentro van la imagen en cuadros, las etiquetas y un visor pequeño. No pide nada a ningún servidor. */
Opitascopio.laminaHtml = (() => {
  const { esc, lz } = Opitascopio.app, Cr = Opitascopio.creditos;
  const LADO = 1024, MAXIMO = 6144; // más grande que esto cuesta abrirlo en un teléfono

  const ESTILO = `
    * { box-sizing: border-box; margin: 0; }
    html, body { height: 100%; }
    body { font: 16px/1.4 system-ui, sans-serif; background: #2c2b30; color: #fff; display: flex;
      flex-direction: column; }
    header, footer { padding: 10px 16px; background: #2a1c5e; }
    h1 { font-size: 18px; }
    footer { font-size: 13px; }
    a { color: #ffb3cf; }
    #v { flex: 1; position: relative; overflow: hidden; touch-action: none; cursor: grab;
      outline-offset: -3px; }
    #v > img { width: 100%; height: 100%; object-fit: contain; }
    #l { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
    #l img { position: absolute; display: block; }
    .e { position: absolute; padding: 3px 9px; border-radius: 12px; background: #fff; color: #1b1433;
      font-size: 13px; font-weight: 600; white-space: nowrap;
      transform: translate(-50%, -140%); pointer-events: none; }
    .p { position: absolute; width: 10px; height: 10px; border-radius: 5px; background: #d92f6c;
      border: 2px solid #fff;
      transform: translate(-50%, -50%); pointer-events: none; }
    #r { position: absolute; left: 14px; bottom: 14px; padding: 6px 10px; border-radius: 8px;
      background: rgba(20, 19, 23, .8);
      font-size: 13px; }
    #r i { display: block; height: 3px; margin-top: 4px; background: #fff; }
    nav { position: absolute; right: 14px; bottom: 14px; display: flex; gap: 8px; }
    button { min-width: 44px; height: 44px; border: 0; border-radius: 22px; background: #fff;
      color: #2a1c5e; font: 700 18px system-ui; }`;

  /** El visor que viaja dentro del fichero. Es una función para poder leerlo como código normal. */
  function visor() {
    const d = JSON.parse(document.getElementById('d').textContent);
    const [v, l, regla] = ['v', 'l', 'r'].map(n => document.getElementById(n));
    v.querySelector('img').remove(); // la imagen fija es para quien abre esto sin visor
    l.hidden = false;
    for (const q of d.cuadros) {
      const im = new Image();
      im.src = q.src;
      im.alt = '';
      im.draggable = false;
      im.style.cssText = `left:${q.x}px;top:${q.y}px;width:${q.w + 0.5}px;height:${q.h + 0.5}px`;
      l.append(im);
    }
    const notas = d.notas.map(n => {
      const e = document.createElement('div'), p = document.createElement('div');
      e.className = 'e';
      p.className = 'p';
      e.textContent = n.n;
      v.append(p, e);
      return { ...n, e, p };
    });
    let x = 0, y = 0, z = 1;
    const cabe = () => Math.min(v.clientWidth / d.w, v.clientHeight / d.h);
    function pintar() {
      z = Math.max(cabe() * 0.8, Math.min(6, z));
      x = Math.max(v.clientWidth / 2 - d.w * z, Math.min(v.clientWidth / 2, x));
      y = Math.max(v.clientHeight / 2 - d.h * z, Math.min(v.clientHeight / 2, y));
      l.style.transform = `translate(${x}px,${y}px) scale(${z})`;
      for (const n of notas) {
        n.e.style.left = n.p.style.left = `${x + n.x * z}px`;
        n.e.style.top = n.p.style.top = `${y + n.y * z}px`;
      }
      const um = d.um / z, pasos = [5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
      const largo = pasos.filter(p => p / um < v.clientWidth * 0.3).pop() || 5;
      regla.firstChild.textContent = `≈ ${largo >= 1000 ? `${largo / 1000} mm` : `${largo} µm`}`;
      regla.lastChild.style.width = `${largo / um}px`;
    }
    function acercar(k, px = v.clientWidth / 2, py = v.clientHeight / 2) {
      const antes = z;
      z = Math.max(cabe() * 0.8, Math.min(6, z * k));
      x = px - ((px - x) * z) / antes;
      y = py - ((py - y) * z) / antes;
      pintar();
    }
    function entera() {
      z = cabe();
      x = (v.clientWidth - d.w * z) / 2;
      y = (v.clientHeight - d.h * z) / 2;
      pintar();
    }
    const dedos = new Map();
    const lugar = e => {
      const r = v.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    const abertura = () => {
      const [a, b] = [...dedos.values()];
      return Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1]));
    };
    v.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      v.setPointerCapture(e.pointerId);
      dedos.set(e.pointerId, lugar(e));
    });
    v.addEventListener('pointermove', e => {
      const a = dedos.get(e.pointerId);
      if (!a) return;
      const b = lugar(e), antes = dedos.size === 2 ? abertura() : 0;
      dedos.set(e.pointerId, b);
      x += (b[0] - a[0]) / dedos.size;
      y += (b[1] - a[1]) / dedos.size;
      if (antes) {
        const [p, q] = [...dedos.values()];
        acercar(abertura() / antes, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
      } else pintar();
    });
    for (const s of ['pointerup', 'pointercancel']) v.addEventListener(s, e => dedos.delete(e.pointerId));
    v.addEventListener('wheel', e => {
      e.preventDefault();
      acercar(Math.exp(-e.deltaY * 0.0015), ...lugar(e));
    }, { passive: false });
    v.addEventListener('keydown', e => {
      const m = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
      if (m) {
        x += m[0];
        y += m[1];
        pintar();
      } else if (e.key === '+') acercar(1.3);
      else if (e.key === '-') acercar(1 / 1.3);
      else return;
      e.preventDefault();
    });
    document.getElementById('mas').onclick = () => acercar(1.5);
    document.getElementById('menos').onclick = () => acercar(1 / 1.5);
    document.getElementById('todo').onclick = entera;
    addEventListener('resize', entera);
    entera();
  }

  /** Texto que puede ir dentro de una etiqueta script sin cerrarla antes de tiempo. */
  const seguro = t => t.replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

  /** f: la fuente de píxeles del visor, con marco, um por píxel y cómo dibujarse. */
  async function crear(l, f, notas) {
    const [x0, y0, x1, y1] = f.marco, W = x1 - x0, H = y1 - y0;
    const e = Math.min(1, MAXIMO / Math.max(W, H)), w = Math.round(W * e), h = Math.round(H * e);
    const cuadros = [];
    const sacar = async (x, y, an, al, escala) => {
      const cv = lz(an, al), c = cv.getContext('2d');
      c.fillStyle = '#fff';
      c.fillRect(0, 0, an, al);
      c.imageSmoothingQuality = 'high';
      await f.pintar(c, p => (p - x0) * escala - x, p => (p - y0) * escala - y, escala, an, al);
      const src = cv.toDataURL('image/jpeg', 0.86);
      cv.width = 0;
      return src;
    };
    for (let y = 0; y < h; y += LADO) {
      for (let x = 0; x < w; x += LADO) {
        const an = Math.min(LADO, w - x), al = Math.min(LADO, h - y);
        cuadros.push({ x, y, w: an, h: al, src: await sacar(x, y, an, al, e) });
        await new Promise(r => setTimeout(r, 0));
      }
    }
    const chica = Math.min(1, 1200 / Math.max(W, H));
    const fija = await sacar(0, 0, Math.round(W * chica), Math.round(H * chica), chica);
    const datos = {
      w, h, um: f.upp / e, cuadros,
      notas: notas.map(n => ({ n: n.n, x: (n.x - x0) * e, y: (n.y - y0) * e })),
    };
    const pie = `${esc(l.tin)}, ${Number(l.M)}×. Escala aproximada. `
      + 'Para estudiar y enseñar, no para diagnóstico.';
    const politica = "default-src 'none'; img-src data:; "
      + "style-src 'unsafe-inline'; script-src 'unsafe-inline'";
    return new Blob([`<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${politica}">
<title>${esc(l.nombre)}, ${esc(Cr.nombre)}</title><style>${ESTILO}</style></head><body>
<header><h1>${esc(l.nombre)}</h1></header>
<main id="v" tabindex="0" aria-label="Lámina. Flechas para mover, más y menos para acercar">
<img src="${fija}" alt="${esc(l.nombre)}"><div id="l" hidden></div><div id="r"><span></span><i></i></div>
<nav><button id="menos" aria-label="Alejar">−</button><button id="todo">Todo</button>
<button id="mas" aria-label="Acercar">+</button></nav></main>
<footer>${pie}<br>${esc(Cr.firma)}: <a href="${esc(Cr.enlace)}">${esc(Cr.enlace)}</a></footer>
<script type="application/json" id="d">${seguro(JSON.stringify(datos))}<\/script>
<script>(${visor})();<\/script></body></html>`], { type: 'text/html' });
  }

  return { crear };
})();
