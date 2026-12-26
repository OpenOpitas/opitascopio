/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Recorre la app completa por el camino de la cámara real: permiso, preparar, escanear, revisar, unir, ver,
   medir y compartir. Deja el resultado en window.RES. Opciones: { mano, objetivo, tope } */

/** Cuánto se aparta cada foto de su lugar verdadero, sin contar corrimiento, giro ni tamaño generales. */
window.apartadas = parejas => { // [[x, y, xVerdad, yVerdad], …]
  const n = parejas.length;
  const m = [0, 1, 2, 3].map(k => parejas.reduce((s, p) => s + p[k], 0) / n);
  let a = 0, b = 0, t = 0;
  const P = parejas.map(p => p.map((v, k) => v - m[k]));
  for (const [x, y, u, v] of P) {
    a += u * x + v * y;
    b += u * y - v * x;
    t += u * u + v * v;
  }
  const e = P.map(([x, y, u, v]) => Math.hypot(x - (a * u - b * v) / t, y - (b * u + a * v) / t));
  e.sort((p, q) => p - q);
  return { mitad: +e[n >> 1].toFixed(1), peor: +e[n - 1].toFixed(1) };
};

/** Cuántos colores distintos hay en un lienzo: si son muy pocos, está vacío. */
window.colores = cv => {
  if (!cv.width || !cv.height) return 0;
  const c = document.createElement('canvas');
  c.width = c.height = 48;
  const k = c.getContext('2d', { willReadFrequently: true });
  k.drawImage(cv, 0, 0, 48, 48);
  const p = k.getImageData(0, 0, 48, 48).data, v = new Set();
  for (let i = 0; i < p.length; i += 4) v.add((p[i] >> 4) * 256 + (p[i + 1] >> 4) * 16 + (p[i + 2] >> 4));
  return v.size;
};

/** Lo que viene después de escanear. verdad: Map de número de foto a su lugar verdadero. */
window.terminar = async (R, verdad) => {
  const d = ms => new Promise(r => setTimeout(r, ms));
  const $ = s => document.querySelector(s);
  const hasta = async (f, que, tope = 60000) => {
    const t = performance.now();
    while (!f()) {
      if (performance.now() - t > tope) throw new Error('No apareció: ' + que);
      await d(60);
    }
    return Math.round(performance.now() - t);
  };
  // se anota qué se bajaría, sin bajarlo
  const bajadas = (R.bajadas = []), clic = HTMLAnchorElement.prototype.click, crear = URL.createObjectURL;
  let ultimo = null;
  URL.createObjectURL = b => {
    ultimo = b;
    return crear.call(URL, b);
  };
  HTMLAnchorElement.prototype.click = function () {
    bajadas.push([this.download, ultimo?.type, ultimo?.size]);
  };
  try {
    $('[data-a=revisar]').click();
    await hasta(() => $('#rv'), 'revisar');
    for (const v of ['nitidez', 'seguridad', 'lienzo']) {
      $(`[data-a=vm][data-v=${v}]`).click();
      await d(120);
    }
    R.revisar = colores($('#rv'));

    $('[data-ir=unir]').click();
    await hasta(() => $('#ab'), 'unir');
    R.msUnir = await hasta(() => !$('#ab').disabled, 'fin de la unión');
    const { mos, motor, l } = Opitascopio.sesion.S, u = mos.union;
    const isla = motor.fotos[0].isla, mias = motor.fotos.filter(f => f.isla === isla && verdad.has(f.id));
    if (mias.length > 2) {
      const unidas = mias.map(f => u.fotos.find(q => q.id === f.id));
      R.lugarAntes = apartadas(mias.map(f => [f.gx, f.gy, ...verdad.get(f.id)]));
      R.lugarDespues = apartadas(unidas.map(f => [f.x, f.y, ...verdad.get(f.id)]));
    }
    R.union = { forma: u.forma.map(v => +v.toFixed(4)), antes: u.antes, despues: u.despues, teselas: mos.final.claves.length };

    $('#ab').click();
    await hasta(() => $('#vc'), 'visor');
    await d(700);
    R.visor = colores($('#vc'));
    const cv = $('#vc'), q = cv.getBoundingClientRect();
    const toca = (x, y) => {
      for (const t of ['pointerdown', 'pointerup']) {
        const donde = { clientX: q.x + x, clientY: q.y + y };
        cv.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 1, isPrimary: true, ...donde }));
      }
    };
    $('[data-a=h][data-h=medir]').click();
    toca(q.width * 0.35, q.height * 0.4);
    await d(80);
    toca(q.width * 0.65, q.height * 0.4);
    await d(150);
    for (const h of ['anotar', 'detalle', 'capas', 'estudiar', 'mover']) {
      $(`[data-a=h][data-h=${h}]`).click();
      await d(80);
    }

    $('[data-a=comp]').click();
    await hasta(() => $('#pr') && colores($('#pr')) > 3, 'compartir');
    R.compartir = colores($('#pr'));
    $('[data-a=v]').click();
    for (const a of ['png', 'tif', 'dat', 'entera][data-t=tiff', 'entera][data-t=png', 'unHtml']) {
      const antes = bajadas.length;
      $(`[data-a=${a}]`).click();
      // en un computador se baja solo; en un teléfono aparece un botón para compartirlo
      await hasta(() => bajadas.length > antes || $('[data-a=cierraE]'), 'descarga ' + a, 20000);
      if (!$('[data-a=cierraE]')) continue;
      bajadas.push([$('.velo a[download]').download, ultimo?.type, ultimo?.size]);
      $('[data-a=cierraE]').click();
    }

    // cerrar y volver a abrir desde lo guardado, como al día siguiente
    await Opitascopio.sesion.cerrar();
    const f = await Opitascopio.visor.fuente(l), m = f.marco, e = 400 / Math.max(m[2] - m[0], m[3] - m[1]);
    const c = document.createElement('canvas');
    c.width = c.height = 400;
    await f.pintar(c.getContext('2d'), x => (x - m[0]) * e, y => (y - m[1]) * e, e, 400, 400);
    R.reabierto = colores(c);
    f.soltar?.();
  } finally {
    HTMLAnchorElement.prototype.click = clic;
    URL.createObjectURL = crear;
  }
};

/** Permiso, preparar y empezar, como lo haría una persona con la cámara. */
window.empezarEscaneo = async (R, { mano = false, objetivo = 10 } = {}) => {
  const d = ms => new Promise(r => setTimeout(r, ms));
  const $ = s => document.querySelector(s);
  const tx = s => $(s)?.innerText.replace(/\s+/g, ' ') ?? '';
  const { sim } = Opitascopio.camaraSimulada, campo = Opitascopio.optica.campo(objetivo);
  Opitascopio.app.aj.fuente = 'camara'; // un computador ofrecería el simulador; un teléfono, la cámara
  $('[data-a=grabar]')?.click(); // solo sale si se abrió con el código de la grabadora
  await d(400);
  if ($('[data-a=salta]')) { // la primera vez sale la bienvenida
    $('[data-a=salta]').click();
    await d(200);
    $('[data-a=modo][data-v=experto]').click();
    await d(400);
  }
  $('[data-ir=nuevo]').click();
  await d(250);
  if (mano) document.querySelector('[data-g=agarre][data-v=mano]').click();
  if (objetivo !== 10) $(`[data-a=o][data-v="${objetivo}"]`).click();
  await d(100);
  $('[data-a=prep]').click();
  await d(900);
  $('[data-a=cierraH]')?.click();
  const t0 = performance.now();
  while (!$('[data-a=empezar]')) {
    if (performance.now() - t0 > 30000) throw new Error('No terminó de preparar: ' + tx('#guia'));
    const g = tx('#guia b');
    if (g !== R.pasos.at(-1)) R.pasos.push(g);
    const foco = objetivo >= 40 ? Math.sin(performance.now() / 500) * campo * 1.2 : 0;
    sim.z = sim.plano(sim.x, sim.y) + foco;
    if (/de lado/.test(g)) sim.moverLamina(14, 0);
    if (/otra perilla/.test(g)) sim.moverLamina(0, -14);
    if (/Trae tejido/.test(g)) sim.ir(1500, 1100);
    await d(50);
  }
  $('[data-a=empezar]').click();
  await d(600);
  $('[data-a=cierraH]')?.click();
};

window.recorrer = async ({ mano = false, objetivo = 10, tope = 60000 } = {}) => {
  const R = (window.RES = { pasos: [], errores: [] });
  addEventListener('error', e => R.errores.push(`${e.message} ${e.filename?.split('/').pop()}:${e.lineno}`));
  addEventListener('unhandledrejection', e => R.errores.push(String(e.reason?.stack ?? e.reason)));
  const d = ms => new Promise(r => setTimeout(r, ms));
  const $ = s => document.querySelector(s);
  const S = () => Opitascopio.sesion.S;
  const C = Opitascopio.camaraSimulada, sim = C.sim, campo = Opitascopio.optica.campo(objetivo);
  try {
    await empezarEscaneo(R, { mano, objetivo });

    const K = (940 / 640) * (640 / 631.4); // píxeles del motor por píxel del simulador
    const tomas = [];
    let n = 0, primera = null;
    C.mano.mover = (s, dt, t) => {
      const m = S()?.motor;
      if (!m?.sal) return;
      const ayuda = objetivo >= 40 && m.sal.lugar && m.sal.foco && !m.sal.foco.listo;
      s.z = s.plano(s.x, s.y) + (ayuda ? Math.sin(t * 2) * campo * 1.3 : 0);
      if (m.fotos.length > n) {
        tomas.push([m.fotos.at(-1).id, s.x, s.y, m.t]);
        primera ??= [s.x, s.y];
      }
      n = m.fotos.length;
      const o = m.sal.ir;
      const lost = m.estado !== 'siguiendo';
      if (lost ? !primera : !o || m.sal.lugar) return;
      const dx = lost ? primera[0] - s.x : (o.x - m.pos.x) / K;
      const dy = lost ? primera[1] - s.y : (o.y - m.pos.y) / K;
      const q = Math.hypot(dx, dy);
      if (q < 12) return;
      const v = Math.min(q, Math.min(260, q * 2 + 30) * dt);
      s.mover((dx / q) * v, (dy / q) * v);
    };
    const t1 = performance.now();
    while (performance.now() - t1 < tope && !['completo', 'con_huecos'].includes(S().motor.plan.estado)) {
      if (S().motor.pregunta) $('[data-a=mismo]')?.click();
      await d(150);
    }
    const m = S().motor;
    const mediana = a => [...a].sort((p, q) => p - q)[a.length >> 1];
    const g = tomas.map(([id, x, y]) => [m.fotos.find(f => f.id === id), x, y]).filter(q => q[0]).map(([f, x, y]) => [f.gx - x * K, f.gy - y * K]);
    const mx = mediana(g.map(q => q[0])), my = mediana(g.map(q => q[1]));
    const pausas = tomas.map((q, i) => (i ? q[3] - tomas[i - 1][3] : 99));
    Object.assign(R, {
      segundos: Math.round((performance.now() - t1) / 1000),
      plan: m.plan.estado, fotos: m.fotos.length, fragmentos: Object.keys(m.islas).length,
      borrosas: m.fotos.filter(f => f.mala).length,
      errorMaximo: Math.round(Math.max(...g.map(q => Math.hypot(q[0] - mx, q[1] - my)))),
      pausaMinima: +Math.min(...pausas).toFixed(1),
      grabadora: Opitascopio.grabadora.estado,
    });
    C.mano.mover = () => {};
    await terminar(R, new Map(tomas.map(([id, x, y]) => [id, [x * K, y * K]])));
  } catch (e) {
    R.fallo = e.message;
  }
  R.fin = true;
};
