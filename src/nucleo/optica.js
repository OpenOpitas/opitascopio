/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Óptica del microscopio y del teléfono. Sin interfaz: se usa igual con cámara real.
   Distancias en µm salvo que se diga otra cosa. */
var Opitascopio = globalThis.Opitascopio ||= {};
Opitascopio.optica = (() => {
  const LUZ = .55; // longitud de onda media, µm
  /* Aperturas y distancias de trabajo típicas de objetivos acromáticos (fuentes en README). dt en mm. */
  const TABLA = {
    2: { na: .06, dt: 6 }, 4: { na: .10, dt: 22 }, 5: { na: .12, dt: 14 }, 10: { na: .25, dt: 7 }, 20: { na: .40, dt: 2 }, 25: { na: .45, dt: 1.2 },
    40: { na: .65, dt: .55 }, 50: { na: .75, dt: .4 }, 60: { na: .80, dt: .26 }, 63: { na: .80, dt: .26 }, 100: { na: 1.25, dt: .15, n: 1.515, aceite: true },
  };
  const ANILLO = { 2: 'gris', 4: 'rojo', 5: 'rojo', 10: 'amarillo', 20: 'verde', 25: 'turquesa', 40: 'celeste', 50: 'celeste', 60: 'azul', 63: 'azul', 100: 'blanco' };
  function objetivo(m) {
    if (TABLA[m]) return { m, n: 1, ...TABLA[m], anillo: ANILLO[m] };
    const k = Object.keys(TABLA).map(Number).reduce((a, b) => Math.abs(b - m) < Math.abs(a - m) ? b : a);
    return { m, n: 1, ...TABLA[k], anillo: ANILLO[k] };
  }
  /** Profundidad de campo por difracción. */
  const campo = m => { const o = objetivo(m); return LUZ * o.n / o.na ** 2; };
  /** Cuánto desenfoque corrige el lente del teléfono moviéndose solo, con acople al ocular.
      dMin: distancia mínima de enfoque del teléfono, en metros. */
  const rangoTelefono = (m, dMin = .2, ocular = 10) => { const f = 250 / (m * ocular); return objetivo(m).n / dMin / 1000 * f * f * 1000; };
  /** Radio de desenfoque en píxeles para un error d. upp: µm por píxel. */
  const borroso = (m, d, upp) => { const o = objetivo(m), s = Math.min(.95, o.na / o.n); return Math.abs(d) * s / Math.sqrt(1 - s * s) / (2 * upp); };
  /** Riesgo de tocar la lámina con el macrométrico. */
  const riesgoMacro = m => m >= 40 ? 'prohibido' : m >= 20 ? 'cuidado' : 'seguro';
  return { TABLA, ANILLO, objetivo, campo, rangoTelefono, borroso, riesgoMacro };
})();
