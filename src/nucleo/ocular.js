/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Reconoce el círculo de luz del ocular. Sirve para tres cosas:
   saber que de verdad se mira por un microscopio, recortar la parte útil
   y seguir el pulso de la mano: si el teléfono se mueve, el círculo se mueve igual. */
Opitascopio.ocular = (() => {
  const N = 128; // lado de la imagen gris que recibe
  const RAYOS = 120;

  /** El valor que quedaría en el lugar k si se ordenara la lista. Mucho más rápido que ordenarla. o se
      desordena. */
  function enLugar(o, k, desde, hasta) {
    let a = desde, b = hasta;
    while (b > a) {
      const v = o[(a + b) >> 1];
      let i = a, j = b;
      while (i <= j) {
        while (o[i] < v) i++;
        while (o[j] > v) j--;
        if (i > j) break;
        const t = o[i];
        o[i++] = o[j];
        o[j--] = t;
      }
      if (k <= j) b = j;
      else if (k >= i) a = i;
      else return o[k];
    }
    return o[k];
  }

  const copia = new Float32Array(N * N);

  /** Brillo que separa la luz del ocular de la oscuridad que lo rodea, o null si no hay contraste. */
  function umbral(gris) {
    copia.set(gris);
    const n = copia.length, alto = Math.floor(n * 0.85), bajo = Math.floor(n * 0.01);
    const claro = enLugar(copia, alto, 0, n - 1), oscuro = enLugar(copia, bajo, 0, alto);
    if (oscuro > 75 || claro - oscuro < 45) return null;
    return oscuro + (claro - oscuro) * 0.38;
  }

  function centroDeLuz(gris, u) {
    let x = 0, y = 0, n = 0;
    for (let i = 0; i < gris.length; i++) {
      if (gris[i] < u) continue;
      x += i % N;
      y += (i / N) | 0;
      n++;
    }
    return n ? { x: x / n, y: y / n } : null;
  }

  function leer(gris, x, y) {
    const a = Math.max(0, Math.min(N - 1.001, x)), b = Math.max(0, Math.min(N - 1.001, y));
    const i = a | 0, j = b | 0, p = a - i, q = b - j, k = j * N + i;
    const arriba = gris[k] * (1 - p) + gris[k + 1] * p;
    const abajo = gris[k + N] * (1 - p) + gris[k + N + 1] * p;
    return arriba * (1 - q) + abajo * q;
  }

  /** Entra desde el marco hacia el centro y anota dónde empieza la luz. Si el marco ya está claro, ahí no
      hay borde. */
  function buscarBordes(gris, c, u) {
    const puntos = [];
    for (let i = 0; i < RAYOS; i++) {
      const a = (i / RAYOS) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a);
      const hastaX = dx > 0 ? (N - 1 - c.x) / dx : dx < 0 ? -c.x / dx : Infinity;
      const hastaY = dy > 0 ? (N - 1 - c.y) / dy : dy < 0 ? -c.y / dy : Infinity;
      const largo = Math.min(hastaX, hastaY);
      const en = d => leer(gris, c.x + dx * d, c.y + dy * d);
      if (en(largo) > u || en(largo - 1) > u) continue;
      for (let d = largo; d > 2; d -= 0.5) {
        const v = en(d);
        if (v < u || en(d - 1.5) < u) continue;
        const antes = en(d + 0.5);
        const fino = d + 0.5 * ((v - u) / Math.max(1, v - antes));
        puntos.push({ x: c.x + dx * fino, y: c.y + dy * fino, a });
        break;
      }
    }
    return puntos;
  }

  /** Círculo que mejor pasa por los puntos (mínimos cuadrados). */
  function ajustar(p) {
    let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, sxz = 0, syz = 0, sz = 0;
    for (const { x, y } of p) {
      const z = x * x + y * y;
      sx += x; sy += y; sz += z;
      sxx += x * x; syy += y * y; sxy += x * y;
      sxz += x * z; syz += y * z;
    }
    const n = p.length;
    const a = sxx - (sx * sx) / n, b = sxy - (sx * sy) / n, c = syy - (sy * sy) / n;
    const d = (sxz - (sx * sz) / n) / 2, e = (syz - (sy * sz) / n) / 2;
    const det = a * c - b * b;
    if (Math.abs(det) < 1e-6) return null;
    const x = (d * c - b * e) / det, y = (a * e - b * d) / det;
    const r = Math.sqrt(Math.max(0, (sz - 2 * x * sx - 2 * y * sy) / n + x * x + y * y));
    return { x, y, r };
  }

  /** Repite el ajuste sin los puntos que se salen: tejido oscuro pegado al borde, reflejos. */
  function ajustarSinRaros(puntos) {
    let buenos = puntos, c = null;
    for (let vuelta = 0; vuelta < 4; vuelta++) {
      if (buenos.length < 12) return null;
      c = ajustar(buenos);
      if (!c) return null;
      const error = q => Math.abs(Math.hypot(q.x - c.x, q.y - c.y) - c.r);
      const orden = buenos.map(error).sort((a, b) => a - b);
      const limite = Math.max(1, orden[orden.length >> 1] * 3);
      const quedan = puntos.filter(q => error(q) < limite);
      if (quedan.length === buenos.length) break;
      buenos = quedan;
    }
    const error = Math.sqrt(buenos.reduce((s, q) => s + (Math.hypot(q.x - c.x, q.y - c.y) - c.r) ** 2, 0) / buenos.length);
    return { ...c, buenos, error };
  }

  /** El mayor tramo sin puntos de borde, en radianes. Con un solo costado no se puede asegurar un círculo. */
  function mayorHueco(puntos) {
    const a = puntos.map(q => q.a).sort((p, q) => p - q);
    let m = a[0] + Math.PI * 2 - a.at(-1);
    for (let i = 1; i < a.length; i++) m = Math.max(m, a[i] - a[i - 1]);
    return m;
  }

  /** Afuera debe estar oscuro casi todo; adentro, claro en buena parte. */
  function parejo(gris, c, u) {
    let fuera = 0, negro = 0, dentro = 0, luz = 0;
    for (let y = 0; y < N; y += 2) {
      for (let x = 0; x < N; x += 2) {
        const d = Math.hypot(x - c.x, y - c.y), v = gris[y * N + x];
        if (d > c.r * 1.08) { fuera++; negro += v < u; }
        if (d < c.r * 0.92) { dentro++; luz += v > u; }
      }
    }
    return (fuera < 20 || negro / fuera > 0.85) && dentro > 0 && luz / dentro > 0.45;
  }

  /** gris: 128 x 128. Devuelve {x, y, r, entero} como fracción del lado, o null si no hay un ocular a la
      vista. */
  function buscar(gris) {
    const u = umbral(gris);
    if (u == null) return null;
    const centro = centroDeLuz(gris, u);
    if (!centro) return null;
    const puntos = buscarBordes(gris, centro, u);
    const c = puntos.length >= 12 ? ajustarSinRaros(puntos) : null;
    if (!c) return null;
    const redondo = c.buenos.length >= puntos.length * 0.65 && c.error < 0.5 + c.r * 0.02;
    const posible = c.r > N * 0.12 && c.r < N * 0.95 && mayorHueco(c.buenos) < 3.5;
    if (!redondo || !posible || !parejo(gris, c, u)) return null;
    const entero = c.x - c.r > 0 && c.y - c.r > 0 && c.x + c.r < N - 1 && c.y + c.r < N - 1;
    return { x: (c.x + 0.5) / N, y: (c.y + 0.5) / N, r: c.r / N, entero };
  }

  return { buscar, N };
})();
