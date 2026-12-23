/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Qué se mide en la prueba de cámara y cómo se califica.
   No toca la página: recibe lecturas y devuelve números. */
Opitascopio.medidasCamara = (() => {
  const { ZONA } = Opitascopio.nitidez;
  const media = a => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
  const orden = a => [...a].sort((x, y) => x - y);
  const percentil = (a, p) => (a.length ? orden(a)[Math.min(a.length - 1, Math.floor(a.length * p))] : null);
  const redondo = (v, d = 2) => (v == null ? null : +v.toFixed(d));

  /** Sin tocar nada: ruido, estabilidad de la luz y cambios de lente que haga el teléfono solo. */
  class Quieto {
    constructor() {
      this.medidor = new Opitascopio.nitidez.Medidor();
      this.brillos = [];
      this.nitidez = [];
      this.radios = [];
      this.lentes = new Set();
    }

    cuadro({ lec, circulo, camara }) {
      const m = this.medidor.medir(lec.parches, { quieto: this.brillos.length > 0 });
      this.brillos.push(media(Array.from(lec.g64)));
      if (m.n != null) this.nitidez.push(m.n);
      if (circulo) this.radios.push(circulo.r);
      this.ruido = m.ruido;
      this.lentes.add(camara.pista?.label ?? '');
      return m;
    }

    resultado() {
      const b = media(this.brillos);
      const desvio = Math.sqrt(media(this.brillos.map(v => (v - b) ** 2)));
      const r = this.radios.length ? percentil(this.radios, 0.95) / percentil(this.radios, 0.05) - 1 : null;
      return {
        brillo: redondo(b, 0),
        cambio_de_luz: redondo(desvio / Math.max(1, b), 4),
        ruido: redondo(this.ruido, 2),
        nitidez: redondo(percentil(this.nitidez, 0.5)),
        cambio_de_tamano: redondo(r, 4),
        lentes: [...this.lentes],
      };
    }
  }

  /** La persona gira la perilla pequeña: ¿la nitidez sube y baja como debe? */
  class Foco {
    constructor(medidor) {
      this.medidor = medidor; // el mismo de «Quieto», que ya conoce el ruido
      this.serie = [];
    }

    cuadro({ lec, t }) {
      const m = this.medidor.medir(lec.parches, { quieto: true });
      this.serie.push([redondo(t), redondo(m.n), m.zonas.map(z => redondo(z.v))]);
      return m;
    }

    resultado() {
      const v = this.serie.map(q => q[1]).filter(q => q != null);
      const alto = percentil(v, 0.985), bajo = percentil(v, 0.05); // por el foco se pasa muy rápido
      // cuántas veces pasó por foco: cruces claros entre lo borroso y lo nítido
      let pasos = 0, arriba = false;
      for (const n of v) {
        if (!arriba && n > bajo + (alto - bajo) * 0.75) { arriba = true; pasos++; }
        if (arriba && n < bajo + (alto - bajo) * 0.35) arriba = false;
      }
      return { mejor: alto, peor: bajo, contraste: v.length ? redondo(alto - bajo) : null, pasos, serie: this.serie };
    }
  }

  /** La persona mueve la lámina: el motor de verdad la sigue y toma fotos. */
  class Movimiento {
    constructor(camara) {
      this.camara = camara;
      this.motor = new Opitascopio.motor.Motor({
        M: camara.M,
        upp: camara.upp,
        capacidades: camara.capacidades,
        ajustes: { auto: true, planos: camara.M >= 40, seriados: false },
      });
      this.estados = {};
      this.avisos = {};
      this.camino = 0;
      this.total = 0;
      this.serie = [];
    }

    cuadro({ lec, t }) {
      const m = this.motor, antes = { ...m.pos };
      const s = m.procesar(lec, t);
      this.total++;
      this.estados[s.estado] = (this.estados[s.estado] ?? 0) + 1;
      if (s.bloqueo) this.avisos[s.bloqueo] = (this.avisos[s.bloqueo] ?? 0) + 1;
      for (const e of s.eventos) this.avisos[e] = (this.avisos[e] ?? 0) + 1;
      if (s.estado === 'siguiendo') this.camino += Math.hypot(m.pos.x - antes.x, m.pos.y - antes.y);
      this.serie.push([redondo(t), s.estado[0], Math.round(m.pos.x), Math.round(m.pos.y), redondo(s.medida?.n)]);
      if (s.orden?.tipo === 'enfocar') this.camara.enfocar(s.orden.v);
      if (s.orden?.tipo === 'reiniciar') this.camara.reiniciarEnfoque();
      return s;
    }

    resultado() {
      const { fotos } = this.motor;
      const uniones = fotos.flatMap(f => f.uniones.map(u => u.v));
      return {
        // sobre vidrio no hay con qué orientarse: ese rato no cuenta a favor ni en contra
        seguimiento: redondo((this.estados.siguiendo ?? 0) / Math.max(1, this.total - (this.estados.vidrio ?? 0))),
        estados: this.estados,
        avisos: this.avisos,
        recorrido: Math.round(this.camino),
        fotos: fotos.map(f => ({
          id: f.id, x: redondo(f.gx, 1), y: redondo(f.gy, 1), nitidez: f.nz.map(v => redondo(v)),
          borrosa: f.mala, uniones: f.uniones.map(u => ({ con: u.con, parecido: redondo(u.v, 3) })),
        })),
        parecido: redondo(percentil(uniones, 0.5), 3),
        serie: this.serie,
      };
    }
  }

  /* ---------- calificación ---------- */

  /** Compara con dos límites. mayor: true si más es mejor. */
  function nota(v, bien, justo, mayor = true) {
    if (v == null || Number.isNaN(v)) return 'sin dato';
    const pasa = limite => (mayor ? v >= limite : v <= limite);
    return pasa(bien) ? 'bien' : pasa(justo) ? 'justo' : 'mal';
  }

  const pct = v => `${Math.round(v * 100)} %`;
  const num = (v, d = 1) => v.toLocaleString('es', { maximumFractionDigits: d });

  /** Lista en lenguaje claro para la persona. Los límites son una primera propuesta: se ajustan con datos reales. */
  function calificar(d) {
    const L = [];
    const pon = (v, titulo, detalle) => L.push({ v, titulo, detalle });
    const { camara: c, ritmo: r, quieto: q, foco: f, movimiento: m } = d;
    pon(nota(c.pixeles_reales, 900, 600), 'Detalle', `${c.pixeles_reales} píxeles reales de lado; el motor usa 640`);
    pon(nota(r.ms, 25, 45, false), 'Velocidad del teléfono', `${r.ms} ms por imagen, ${r.cps} imágenes por segundo`);
    if (q) {
      pon(nota(q.cambio_de_luz, 0.015, 0.04, false), 'Luz estable', `Varía ${num(q.cambio_de_luz * 100)} % sin tocar nada`);
      pon(nota(q.ruido, 3, 6, false), 'Grano de la imagen', `Ruido de ${num(q.ruido)} sobre 255`);
      if (q.cambio_de_tamano != null) {
        const detalle = q.cambio_de_tamano > 0.03 ? 'La imagen cambió de tamaño sola' : 'El teléfono no cambió de lente';
        pon(nota(q.cambio_de_tamano, 0.015, 0.03, false), 'Lente fijo', detalle);
      }
    }
    if (f) pon(nota(f.contraste, 0.35, 0.18), 'Medida del enfoque', `La nitidez fue de ${pct(f.peor ?? 0)} a ${pct(f.mejor ?? 0)} al girar`);
    if (f) pon(nota(f.mejor, 0.6, ZONA), 'Mejor nitidez', `${pct(f.mejor ?? 0)} en el mejor momento`);
    if (m) {
      pon(nota(m.seguimiento, 0.9, 0.7), 'Seguimiento', `Supo dónde estaba el ${pct(m.seguimiento)} del tiempo con tejido a la vista`);
      pon(nota(m.fotos.length, 4, 2), 'Fotos unidas', `${m.fotos.length} en su lugar${m.parecido ? `, parecido de ${num(m.parecido, 2)}` : ''}`);
    }
    return L;
  }

  return { Quieto, Foco, Movimiento, calificar, media, percentil };
})();
