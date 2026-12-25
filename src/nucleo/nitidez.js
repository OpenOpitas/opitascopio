/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Nitidez en vivo, medida en 3 x 3 zonas y resistente al ruido de la cámara.
   Compara la energía del detalle medio con la del grueso. Al desenfocar cae primero el medio.
   El ruido también es «detalle»: sin restarlo, una imagen borrosa con ruido parece nítida.
   Por eso se estima comparando dos cuadros quietos y se descuenta en cada nivel. */
Opitascopio.nitidez = (() => {
  const T = 64, SUFICIENTE = .55, ZONA = .46; // .46 equivale a un desenfoque de ~0,9 px
  /** Cuánto cambia la imagen de un punto a sus vecinos. */
  function energia(g, n) {
    let s = 0;
    for (let y = 1; y < n - 1; y++) {
      for (let i = y * n + 1, fin = i + n - 2; i < fin; i++) {
        const v = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - n] - g[i + n];
        s += v * v;
      }
    }
    return s / ((n - 2) * (n - 2));
  }

  function mitad(g, n, r) {
    const m = n >> 1;
    for (let y = 0; y < m; y++) {
      for (let x = 0; x < m; x++) {
        const i = 2 * y * n + 2 * x;
        r[y * m + x] = (g[i] + g[i + 1] + g[i + n] + g[i + n + 1]) / 4;
      }
    }
    return r;
  }

  // borradores: se miden nueve zonas varias veces por segundo, sin gastar memoria nueva
  const A = new Float32Array(1024), B = new Float32Array(256), C = new Float32Array(64), RESTA = new Float32Array(T * T);
  function niveles(g) {
    mitad(g, T, A);
    mitad(A, T >> 1, B);
    mitad(B, T >> 2, C);
    return [energia(g, T), energia(A, T >> 1), energia(B, T >> 2), energia(C, T >> 3)];
  }

  /** Lo que cambió entre dos cuadros quietos es ruido de la cámara. Quita antes el cambio de brillo. */
  function ruidoEntre(g, p) {
    const d = RESTA;
    let m = 0;
    for (let i = 0; i < d.length; i++) {
      const v = g[i] - p[i];
      d[i] = v;
      m += v;
    }
    m /= d.length;
    for (let i = 0; i < d.length; i++) d[i] -= m;
    return niveles(d).map(e => e / 2);
  }

  class Medidor {
    constructor() { this.prev = null; this.R = null; this.ref = .75; this.piso = .27; this.picos = []; }
    /** parches: 9 arreglos de 64x64 en gris (0 a 255). quieto: la muestra no se movió desde la medida anterior.
        hay: fracción de tejido en cada zona, según el color. Devuelve por zona {v, crudo, conf, motivo}. */
    medir(parches, { quieto = false, hay = null } = {}) {
      if (quieto && this.prev) {
        const v = parches.map((g, k) => ruidoEntre(g, this.prev[k]));
        // la mediana entre zonas ignora las que sí cambiaron (algo se movió o cambió el foco)
        const med = [0, 1, 2, 3].map(l => v.map(q => q[l]).sort((a, b) => a - b)[3]);
        this.R = this.R ? this.R.map((r, l) => r + (med[l] - r) * (med[l] < r ? .5 : .12)) : med;
      }
      // se copian: quien lee la cámara vuelve a usar los suyos en el cuadro siguiente
      this.prev ||= parches.map(() => new Float32Array(T * T));
      parches.forEach((g, k) => this.prev[k].set(g));
      const E = parches.map(niveles);
      if (!this.R) { const f = Math.min(...E.map(e => e[0])); this.R0 = [f, f / 4, f / 16, f / 64]; } // sin cuadros quietos: la zona más lisa pone el tope
      const R = this.R || this.R0;
      const zonas = E.map((e, k) => {
        const medio = Math.max(0, e[1] - R[1] * 1.15), grueso = e[2] - R[2] * 1.15, mg = e[3] - R[3] * 1.15, conf = grueso / (R[2] + .4);
        if (hay && hay[k] < .3) return { v: null, crudo: 0, conf, motivo: 'vidrio' };
        if (conf < 4) return { v: hay ? 0 : null, crudo: 0, conf, motivo: 'sin_detalle', g: mg / (R[3] + .4) };
        // el segundo cociente (grueso / muy grueso) confirma: con mucho desenfoque el primero es puro azar
        const crudo = Math.sqrt(medio / grueso), seg = Math.max(0, Math.min(1, (Math.sqrt(grueso / Math.max(.1, mg)) - .33) / .2));
        return { v: Math.min(seg, Math.pow(Math.max(0, Math.min(1, (crudo - this.piso) / (this.ref - this.piso))), .6)), crudo, conf, motivo: 'ok', g: mg / (R[3] + .4) };
      });
      // si otras zonas están nítidas, una sin detalle es tejido liso: no se puede medir, y tampoco es borrosa
      const mx = Math.max(0, ...zonas.map(z => z.motivo === 'ok' ? z.v : 0)); if (mx > ZONA) zonas.forEach(z => { if (z.motivo === 'sin_detalle') z.v = null; });
      const con = zonas.filter(z => z.v != null), n = con.length ? con.reduce((a, z) => a + z.v, 0) / con.length : null;
      return { zonas, n, detalle: con.length ? Math.max(...con.map(z => z.g || 0)) : 0, ruido: Math.sqrt(R[0] / 20) };
    }
    /** Aprende qué es «nítido» aquí a partir de los mejores picos que la persona logró. */
    aprender(crudos) { this.picos.push(...crudos.filter(v => v > this.piso + .08)); if (this.picos.length > 90) this.picos.splice(0, this.picos.length - 90); if (this.picos.length >= 6) { const o = [...this.picos].sort((a, b) => a - b); this.ref = Math.max(.5, o[Math.floor(o.length * .5)]); } }
  }
  return { Medidor, T, SUFICIENTE, ZONA, niveles };
})();
