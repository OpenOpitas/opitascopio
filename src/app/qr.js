/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Código QR sin dependencias, para no tener que escribir la dirección en el teléfono.
   Alcanza para textos de hasta 106 bytes: versiones 1 a 6, corrección de errores media (M).
   Lo usan la app y el servidor (servidor/qr.mjs). */
Opitascopio.qr = (() => {
  // por versión: [datos por bloque, corrección por bloque, número de bloques]
  const BLOQUES = [null, [16, 10, 1], [28, 16, 1], [44, 26, 1], [32, 18, 2], [43, 24, 2], [27, 16, 4]];

  /* ---------- aritmética de Reed-Solomon en GF(256) ---------- */

  const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  for (let i = 0, x = 1; i < 255; i++) {
    EXP[i] = EXP[i + 255] = x;
    LOG[x] = i;
    x = (x << 1) ^ (x & 128 ? 0x11d : 0);
  }
  const mult = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

  function correccion(datos, n) {
    let generador = [1];
    for (let i = 0; i < n; i++) {
      const sig = new Array(generador.length + 1).fill(0);
      generador.forEach((g, j) => {
        sig[j] ^= g;
        sig[j + 1] ^= mult(g, EXP[i]);
      });
      generador = sig;
    }
    const resto = [...datos, ...new Array(n).fill(0)];
    for (let i = 0; i < datos.length; i++) {
      const f = resto[i];
      if (f) generador.forEach((g, j) => { resto[i + j] ^= mult(g, f); });
    }
    return resto.slice(datos.length);
  }

  /* ---------- del texto a los bytes del código ---------- */

  function codificar(texto) {
    const bytes = [...new TextEncoder().encode(texto)];
    const version = BLOQUES.findIndex(b => b && b[0] * b[2] - 2 >= bytes.length);
    if (version < 0) throw new Error('Texto demasiado largo para el código QR');
    const [porBloque, ec, n] = BLOQUES[version];
    const total = porBloque * n;
    // modo bytes (0100), longitud, contenido y cierre
    let bits = '0100' + bytes.length.toString(2).padStart(8, '0') + bytes.map(b => b.toString(2).padStart(8, '0')).join('');
    bits += '0'.repeat(Math.min(4, total * 8 - bits.length));
    bits += '0'.repeat((8 - (bits.length % 8)) % 8);
    const datos = bits.match(/.{8}/g).map(b => parseInt(b, 2));
    for (let i = 0; datos.length < total; i++) datos.push(i % 2 ? 17 : 236);
    const bloques = Array.from({ length: n }, (_, i) => datos.slice(i * porBloque, (i + 1) * porBloque));
    const correcciones = bloques.map(b => correccion(b, ec));
    const alternar = (lista, largo) => Array.from({ length: largo }, (_, i) => lista.map(b => b[i])).flat();
    return { version, bytes: [...alternar(bloques, porBloque), ...alternar(correcciones, ec)] };
  }

  /* ---------- dibujo de la cuadrícula ---------- */

  const MASCARAS = [
    (f, c) => (f + c) % 2 === 0,
    f => f % 2 === 0,
    (f, c) => c % 3 === 0,
    (f, c) => (f + c) % 3 === 0,
    (f, c) => (Math.floor(f / 2) + Math.floor(c / 3)) % 2 === 0,
    (f, c) => ((f * c) % 2) + ((f * c) % 3) === 0,
    (f, c) => (((f * c) % 2) + ((f * c) % 3)) % 2 === 0,
    (f, c) => (((f * c) % 3) + ((f + c) % 2)) % 2 === 0,
  ];

  /** Quince bits que dicen el nivel de corrección (M = 00) y la máscara usada. */
  function formato(mascara) {
    let resto = mascara << 10;
    for (let i = 14; i >= 10; i--) if ((resto >> i) & 1) resto ^= 0x537 << (i - 10);
    return ((mascara << 10) | resto) ^ 0x5412;
  }

  function fijos(version) {
    const n = version * 4 + 17;
    const m = Array.from({ length: n }, () => new Array(n).fill(null));
    const esquina = (f0, c0) => {
      for (let f = -1; f <= 7; f++) {
        for (let c = -1; c <= 7; c++) {
          if (m[f0 + f]?.[c0 + c] === undefined) continue;
          const borde = f === 0 || f === 6 || c === 0 || c === 6;
          const dentro = f >= 0 && f <= 6 && c >= 0 && c <= 6;
          const centro = f >= 2 && f <= 4 && c >= 2 && c <= 4;
          m[f0 + f][c0 + c] = dentro && (borde || centro);
        }
      }
    };
    esquina(0, 0);
    esquina(n - 7, 0);
    esquina(0, n - 7);
    if (version > 1) { // cuadro de alineación
      const p = n - 7;
      for (let f = -2; f <= 2; f++) for (let c = -2; c <= 2; c++) m[p + f][p + c] = Math.max(Math.abs(f), Math.abs(c)) !== 1;
    }
    for (let i = 8; i < n - 8; i++) m[6][i] = m[i][6] = i % 2 === 0;
    return m;
  }

  function ponerFormato(m, mascara) {
    const n = m.length, bits = formato(mascara);
    for (let i = 0; i < 15; i++) {
      const v = ((bits >> i) & 1) === 1;
      m[i < 6 ? i : i < 8 ? i + 1 : n - 15 + i][8] = v;
      m[8][i < 8 ? n - i - 1 : i < 9 ? 7 : 14 - i] = v;
    }
    m[n - 8][8] = true;
  }

  function ponerDatos(m, bytes, mascara) {
    const n = m.length;
    let k = 0, sube = true;
    for (let col = n - 1; col > 0; col -= 2) {
      if (col === 6) col--; // la columna de guía no lleva datos
      for (let i = 0; i < n; i++) {
        const f = sube ? n - 1 - i : i;
        for (const c of [col, col - 1]) {
          if (m[f][c] !== null) continue;
          const bit = k < bytes.length * 8 && (bytes[k >> 3] >> (7 - (k & 7))) & 1;
          k++;
          m[f][c] = Boolean(bit) !== MASCARAS[mascara](f, c);
        }
      }
      sube = !sube;
    }
  }

  /** Cuánto le costaría a una cámara leerlo: rachas largas, cuadros lisos y desbalance entre claro y oscuro. */
  function dificultad(m) {
    const n = m.length;
    let p = 0, oscuros = 0;
    const linea = v => {
      let racha = 1;
      for (let i = 1; i <= n; i++) {
        if (i < n && v[i] === v[i - 1]) { racha++; continue; }
        if (racha >= 5) p += racha - 2;
        racha = 1;
      }
      const t = v.map(Number).join('');
      p += 40 * ((t.match(/(?=10111010000)/g) ?? []).length + (t.match(/(?=00001011101)/g) ?? []).length);
    };
    for (let i = 0; i < n; i++) {
      linea(m[i]);
      linea(m.map(f => f[i]));
      for (let j = 0; j < n; j++) {
        oscuros += m[i][j];
        if (i && j && m[i][j] === m[i - 1][j] && m[i][j] === m[i][j - 1] && m[i][j] === m[i - 1][j - 1]) p += 3;
      }
    }
    return p + Math.floor(Math.abs(oscuros / (n * n) - 0.5) * 20) * 10;
  }

  /** Devuelve la cuadrícula: true es oscuro. */
  function crearQR(texto) {
    const { version, bytes } = codificar(texto);
    let mejor = null;
    for (let mascara = 0; mascara < 8; mascara++) {
      const m = fijos(version);
      ponerFormato(m, mascara);
      ponerDatos(m, bytes, mascara);
      const d = dificultad(m);
      if (!mejor || d < mejor.d) mejor = { m, d };
    }
    return mejor.m;
  }

  function qrEnSvg(texto, etiqueta = 'Código QR con la dirección de la prueba') {
    const m = crearQR(texto), n = m.length + 8; // margen blanco de cuatro módulos por lado
    const cuadros = m.flatMap((fila, f) => fila.map((v, c) => (v ? `M${c + 4} ${f + 4}h1v1h-1z` : ''))).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="${etiqueta}"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path fill="#000" d="${cuadros}"/></svg>`;
  }

  return { correccion, formato, crearQR, qrEnSvg };
})();
