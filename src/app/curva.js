/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Láminas enormes: ver si quedaron curvadas y, si la persona quiere, enderezarlas.
   La app no lo decide sola. Si el teléfono se movió durante el escaneo, a veces la lámina curvada y la derecha
   encajan igual de bien y las imágenes no alcanzan para saber cuál es la buena. Quien escaneó sí lo sabe: se le
   pregunta. */
Opitascopio.curva = (() => {
  const { $, raiz, num, lim, lz, lienzo, hoja, avisar, E, quieto } = Opitascopio.app, U = Opitascopio.union;
  const POCO = 12; // píxeles: una curva menor no vale la pena
  const VECES = [1, 2, 5, 10, 15, 20, 30, 50, 75, 100];
  const LADO = 8; // cada foto se dibuja con 8 x 8 puntos de su color

  /* ---------- cuánto se corre cada foto ---------- */

  /** Compara las dos formas sin contar lo que se corre, gira o crece la lámina entera. Devuelve dónde queda cada foto
      ya derecha (x, y), cuánto se aparta ahora (dx, dy), lo que más se aparta una y lo que mide la lámina. */
  function comparar(antes, ahora) {
    const L = ahora.map((q, n) => ({ x: q.x, y: q.y, u: antes[n].x, v: antes[n].y, w: 1 }));
    const llevar = U.semejanza(L.map(q => ({ ...q, x: q.u, y: q.v, u: q.x, v: q.y })));
    const fotos = L.map(q => {
      const [x, y] = llevar(q.u, q.v);
      return { x: q.x, y: q.y, dx: x - q.x, dy: y - q.y };
    });
    const lado = eje => {
      const v = fotos.map(q => q[eje]);
      return v.reduce((a, b) => Math.max(a, b)) - v.reduce((a, b) => Math.min(a, b)) + U.F;
    };
    const mayor = fotos.reduce((m, q) => Math.max(m, Math.hypot(q.dx, q.dy)), 0);
    return { fotos, mayor, mide: Math.max(lado('x'), lado('y')) };
  }

  /* ---------- el dibujo ---------- */

  /** Cada foto en muy pequeño, todas en un solo lienzo: así dibujar mil es inmediato. */
  function miniaturas({ fotos, colores }) {
    const { C } = U, por = C / LADO, cols = Math.ceil(Math.sqrt(fotos.length));
    const cv = lz(cols * LADO, Math.ceil(fotos.length / cols) * LADO), c = cv.getContext('2d');
    const im = c.createImageData(cv.width, cv.height);
    for (let n = 0; n < fotos.length; n++) {
      const ox = (n % cols) * LADO, oy = Math.floor(n / cols) * LADO;
      for (let k = 0; k < LADO * LADO; k++) {
        const x = k % LADO, y = Math.floor(k / LADO), o = ((oy + y) * cv.width + ox + x) * 4;
        const de = n * C * C + Math.floor((y + 0.5) * por) * C + Math.floor((x + 0.5) * por);
        for (let q = 0; q < 3; q++) im.data[o + q] = colores[q][de] / 256;
        im.data[o + 3] = 255;
      }
    }
    c.putImageData(im, 0, 0);
    return { cv, cols };
  }

  /** v: 0 como está, 1 derecha. veces: cuánto se exagera la curva para que se vea. */
  function dibujar(cual, { fotos, mide, mini, veces }, v) {
    const { c, w, h } = lienzo(cual), F = U.F, aparte = (1 - v) * veces;
    const xs = fotos.map(q => q.x), ys = fotos.map(q => q.y), medio = L => (Math.min(...L) + Math.max(...L)) / 2;
    const alto = Math.max(...ys) - Math.min(...ys) + F, ancho = Math.max(...xs) - Math.min(...xs) + F;
    const z = Math.min(w / (ancho + mide * 0.18), h / (alto + mide * 0.18)), mx = medio(xs), my = medio(ys);
    c.fillStyle = '#ebeaee';
    c.fillRect(0, 0, w, h);
    c.imageSmoothingQuality = 'low';
    fotos.forEach((q, n) => {
      const x = (q.x + q.dx * aparte - mx - F / 2) * z + w / 2, y = (q.y + q.dy * aparte - my - F / 2) * z + h / 2;
      const sx = (n % mini.cols) * LADO, sy = Math.floor(n / mini.cols) * LADO;
      c.drawImage(mini.cv, sx, sy, LADO, LADO, x, y, F * z + 0.6, F * z + 0.6);
    });
  }

  /* ---------- la pregunta ---------- */

  function preguntar(d, si) {
    const cerrar = () => $('.velo', raiz)?.remove();
    const pixeles = num(Math.round(d.mayor)), total = num(Math.round(d.mide / 100) * 100);
    const exagerada = `La curva está exagerada ${d.veces} veces para que se vea. De verdad, lo`;
    hoja('Enderezar la lámina', `<div class="curva"><canvas id="cvC" role="img"
        aria-label="La lámina en pequeño, pasando de curvada a derecha"></canvas></div>
      <div class="extremos"><span>Como está</span><span>Derecha</span></div>
      <input type="range" id="crC" min="0" max="100" value="0" aria-label="De como está a derecha">
      <p class="dim pq">${d.veces > 1 ? exagerada : 'Lo'} que más se corre son ${pixeles} píxeles, en una lámina de ${total}.</p>
      <p style="margin:14px 0"><b>¿El teléfono estuvo fijo en el ocular todo el tiempo?</b> Si lo sostuviste con la
        mano, se movió o seguiste otro día, es mejor dejarla así.</p>
      <div style="display:grid;gap:8px"><button class="b" data-a="curvaSi">Sí, enderezarla</button>
        <button class="b s" data-a="curvaNo">No, o no estoy seguro: dejarla así</button></div>
      <p class="dim pq" style="margin-top:10px">Las fotos no se tocan, y puedes volver a como estaba.</p>`,
    { donde: raiz });
    const cv = $('#cvC'), cr = $('#crC'), poner = v => {
      cr.value = v * 100;
      dibujar(cv, d, v);
    };
    let tocada = false;
    cr.oninput = () => {
      tocada = true;
      dibujar(cv, d, cr.value / 100);
    };
    poner(0);
    mostrar(v => {
      if (tocada || !cv.isConnected) return false;
      poner(v);
      return true;
    });
    E.acc.curvaNo = cerrar;
    E.acc.curvaSi = () => {
      cerrar();
      si();
    };
  }

  /** La primera vez se endereza sola, despacio, para que se entienda qué cambia. */
  function mostrar(paso) {
    if (quieto) return;
    const t0 = performance.now();
    const seguir = () => {
      const t = (performance.now() - t0) / 1000, v = lim((t - 0.9) / 1.6, 0, 1);
      if (paso(v * v * (3 - 2 * v)) && v < 1) requestAnimationFrame(seguir);
    };
    requestAnimationFrame(seguir);
  }

  /* ---------- en la pantalla de unir ---------- */

  /** correr({ derecha, medido }, texto): vuelve a armar y guardar el lienzo con esa forma. Devuelve null si se dejó,
      y { mal } si no se pudo. nuevas: tiene fotos tomadas después de enderezarla. noPudo: ya se había elegido derecha,
      y con las fotos de ahora no encaja. */
  function ofrecer({ l, mos, viva, correr, nuevas = false, noPudo = false }) {
    const caja = document.createElement('div');
    caja.id = 'curva';
    caja.setAttribute('role', 'status');
    const cuerpo = $('.cu', raiz);
    cuerpo.append(caja);
    const decir = (texto, boton = '') => {
      caja.innerHTML = `<div class="caja">${texto}${boton}</div>`;
      cuerpo.scrollTo({ top: cuerpo.scrollHeight, behavior: quieto ? 'auto' : 'smooth' }); // en un teléfono queda abajo
    };
    const hacer = (a, t) => `<button class="b s" data-a="${a}" style="width:100%;margin-top:12px">${t}</button>`;

    const loAnotado = () => {
      const algo = l.notas?.length || l.medidas?.length || l.detalles?.length;
      return algo ? ' Lo que anotaste se movió con ella.' : '';
    };
    const derecha = (conNuevas = false) => {
      const duda = ' Tiene fotos nuevas: si volviste a poner el teléfono para tomarlas, es mejor volver a como estaba.';
      decir(`<b>Lámina derecha.</b>${loAnotado()}${conNuevas ? duda : ''}`, hacer('curvaVolver', 'Volver a como estaba'));
    };
    const comoEstaba = () => {
      const enorme = mos.medido?.fotos.length > U.MUCHAS; // pudo perder fotos desde que se enderezó
      if (!enorme) return decir('<b>Quedó como estaba.</b>');
      return decir(`<b>Es una lámina muy grande.</b> Las fotos encajan bien entre sí, pero de punta a punta pudo quedar
        un poco curvada.`, hacer('curvaVer', 'Ver si se puede enderezar'));
    };

    const cambiar = async si => {
      const haciendo = si ? 'Enderezando' : 'Volviendo a como estaba';
      decir(`<b>${haciendo}…</b> Las fotos no se tocan.`); // sin botón: una cosa a la vez
      const r = await correr({ derecha: si, medido: mos.medido }, `${haciendo}…`);
      if (!r || !viva()) return;
      if (r.mal) {
        if (si) comoEstaba();
        else derecha();
        avisar(r.mal.sinEspacio ? 'No cabe otro lienzo en el teléfono: libera espacio. La lámina quedó como estaba'
          : `No se pudo: ${r.mal.message}. La lámina quedó como estaba`);
      } else if (l.derecha) derecha();
      else comoEstaba();
    };

    E.acc.curvaVolver = () => cambiar(false);
    E.acc.curvaVer = async b => {
      b.disabled = true;
      b.textContent = 'Comprobando…';
      const otra = await mos.sinCurva(viva).catch(e => (e.cancelada ? null : { mal: e }));
      if (!otra || !viva()) return;
      if (otra.mal) {
        comoEstaba();
        return avisar(`No se pudo comprobar: ${otra.mal.message}`);
      }
      const { fotos, geo, colores } = mos.medido, d = comparar(geo.ms, otra.ms);
      if (!otra.encaja) {
        return decir(`<b>No la puedo enderezar.</b> De la otra forma las fotos encajan peor: el teléfono se movió en
          algún momento. Queda como estaba.`);
      }
      if (d.mayor < POCO) return decir('<b>No hace falta enderezarla.</b> Quedó prácticamente derecha.');
      d.veces = VECES.filter(v => v * d.mayor <= d.mide * 0.08).at(-1) ?? 1;
      d.mini = miniaturas({ fotos, colores });
      comoEstaba();
      return preguntar(d, () => cambiar(true));
    };

    if (l.derecha) derecha(nuevas);
    else if (noPudo) decir(`<b>Esta vez no la pude enderezar.</b> Con las fotos de ahora no encaja así.${loAnotado()}`);
    else comoEstaba();
  }

  return { ofrecer, comparar, POCO };
})();
