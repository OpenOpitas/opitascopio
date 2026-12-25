/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* La cámara real con la misma forma que el microscopio simulado, para que las pantallas sirvan con los dos.
   Lo que en el simulador mueve la lámina o gira perillas, aquí no hace nada: eso lo hace la persona. */
Opitascopio.microscopioReal = (() => {
  const { Camara, impedimento } = Opitascopio.camara;
  const nada = () => {};
  const N = Opitascopio.ocular.N;

  /** Cámaras traseras, la principal primero: es la de nombre más simple, en cualquier idioma. */
  function elegibles(lista) {
    const frontal = /front|frontal|delantera|user|facetime/i;
    const especial = /ultra|tele|dual|doble|triple|desk|escritorio|macro|gran angular/i;
    return lista
      .filter(c => !frontal.test(c.nombre))
      .sort((a, b) => especial.test(a.nombre) - especial.test(b.nombre) || a.nombre.length - b.nombre.length);
  }

  class MicroscopioReal extends Camara {
    constructor(opciones) {
      super(opciones);
      this.real = true;
      // no se conoce la posición verdadera de nada: nadie la puede saber
      this.x = this.y = null;
      this.z = this.V = this.rango = 0;
      this.signo = 1;
      this.ev = {};
      this.vistos = -1;
      this.sinBorde = false; // la persona asegura que la imagen llena toda la vista
      this.perdidoDesde = null; // desde cuándo no se ve el ocular
    }

    /** Abre la cámara trasera principal. Las «dobles» y «triples» cambian de lente solas al acercarse a algo,
        y pegadas al ocular la imagen saltaría de tamaño en cualquier momento. */
    async abrir(opciones = {}) {
      let ajustes = null;
      try {
        ajustes = await super.abrir(opciones);
      } catch (e) {
        if (!opciones.id) throw e;
        opciones = {}; // la cámara recordada ya no existe con ese nombre: Safari los cambia de vez en cuando
        ajustes = await super.abrir(opciones);
      }
      this.traseras = elegibles(await Camara.listar()); // los nombres solo se conocen después del permiso
      const principal = this.traseras[0];
      if (!opciones.id && principal && principal.id !== ajustes.id) {
        opciones = { ...opciones, id: principal.id };
        ajustes = await super.abrir(opciones);
      }
      this.ultimaApertura = { ...opciones, id: opciones.id ?? ajustes.id };
      return ajustes;
    }

    /** Pasa a la siguiente cámara trasera, por si la elegida no sirve en este teléfono. */
    async otraCamara() {
      const actual = this.traseras.findIndex(c => c.id === this.ultimaApertura.id);
      const c = this.traseras[(actual + 1) % this.traseras.length];
      this.agarre = this.circulo = null;
      await this.abrir({ id: c.id });
      return c;
    }

    /** Tras una llamada o al volver a la app, el teléfono corta la cámara: se abre de nuevo con el mismo encuadre. */
    async reanudar() {
      const viva = this.pista?.readyState === 'live' && !this.pista.muted;
      if (viva) await this.video.play().catch(nada);
      else await this.abrir(this.ultimaApertura);
    }

    /** ¿Llegó una imagen nueva desde la última vez? Evita analizar dos veces la misma. */
    nuevo() {
      if (!this.video?.videoWidth) return false;
      if (!this.video.requestVideoFrameCallback) return true;
      if (this.cuadros === this.vistos) return false;
      this.vistos = this.cuadros;
      return true;
    }

    /* ---------- seguir el ocular ---------- */

    /** Toda la vista en gris y pequeña. Cuesta mucho menos que la lectura completa. */
    grisAmplio() {
      this.mini ??= Object.assign(document.createElement('canvas'), { width: N, height: N });
      this.medio ??= Object.assign(document.createElement('canvas'), { width: 384, height: 384 });
      const c = this.corto, v = this.video;
      const k = this.medio.getContext('2d');
      this.dibujarVista(k, v, (v.videoWidth - c) / 2, (v.videoHeight - c) / 2, c, 384);
      const m = this.mini.getContext('2d', { willReadFrequently: true });
      m.imageSmoothingQuality = 'medium';
      m.drawImage(this.medio, 0, 0, N, N);
      const d = m.getImageData(0, 0, N, N).data;
      const g = (this.gris ??= new Float32Array(N * N));
      for (let i = 0; i < g.length; i++) g[i] = 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2];
      return g;
    }

    dibujarVista(k, video, x, y, lado, salida) {
      k.drawImage(video, x, y, lado, lado, 0, 0, salida, salida);
    }

    /** Mueve el recorte junto con el círculo: cancela el pulso de la mano y los cambios de distancia. */
    estabilizar() {
      if (this.sinBorde || !this.agarre) return;
      const gris = this.grisAmplio();
      const c = Opitascopio.ocular.buscar(gris);
      const ahora = performance.now() / 1000;
      if (!c) {
        if (this.sigueLleno(gris)) this.perdidoDesde = null;
        else this.perdidoDesde ??= ahora;
        return;
      }
      this.perdidoDesde = null;
      const previo = this.circulo;
      const salto = Math.hypot(c.x - previo.x, c.y - previo.y);
      const crece = Math.abs(c.r / previo.r - 1);
      if (salto < 0.0018 && crece < 0.004) return; // ruido de la medida: mover el recorte solo haría temblar la imagen
      this.circulo = c;
      this.recortar(c);
    }

    /** Con el teléfono muy cerca el borde casi no se ve. Si todo sigue iluminado, no se ha movido del ocular. */
    sigueLleno(gris) {
      if (this.circulo.r < 0.58) return false;
      let claros = 0;
      for (const v of gris) claros += v > 60;
      return claros > gris.length * 0.88;
    }

    recortar(c) {
      const { dx, dy, k } = this.agarre;
      const lado = Math.min(1, c.r * k), tope = lado / 2;
      const dentro = v => Math.max(tope, Math.min(1 - tope, v));
      this.recorte = { lado, x: dentro(c.x + dx * c.r), y: dentro(c.y + dy * c.r) };
    }

    /** Segundos que lleva sin verse el ocular. */
    get sinOcular() {
      return this.perdidoDesde == null ? 0 : performance.now() / 1000 - this.perdidoDesde;
    }

    cuadro() {
      this.estabilizar();
      return super.cuadro();
    }

    /** Busca el ocular y fija el recorte. Si el lienzo ya tiene fotos, un píxel sigue midiendo lo mismo. */
    encuadrar(gris128) {
      const c = super.encuadrar(gris128);
      if (!c) return null;
      if (this.escalaFija && c.entero) {
        const lado = Math.min(1, this.recorte.lado * (this.escalaFija / this.upp)), tope = lado / 2;
        const dentro = v => Math.max(tope, Math.min(1 - tope, v));
        this.recorte = { lado, x: dentro(c.x), y: dentro(c.y) };
      }
      const r = this.recorte;
      this.agarre = { dx: (r.x - c.x) / c.r, dy: (r.y - c.y) / c.r, k: r.lado / c.r };
      this.perdidoDesde = null;
      this.sinBorde = false;
      return c;
    }

    /** La persona confirma que mira por el microscopio aunque no se vea el borde redondo. */
    usarTodo() {
      this.sinBorde = true;
      this.agarre = null;
      this.perdidoDesde = null;
      this.recorte = { x: 0.5, y: 0.5, lado: 1 };
    }

    /* ---------- guardar y volver ---------- */

    guardar() {
      return { real: true, recorte: this.recorte, circulo: this.circulo, agarre: this.agarre, sinBorde: this.sinBorde };
    }

    recuperar(d) {
      if (!d?.recorte) return;
      this.recorte = d.recorte;
      this.circulo = d.circulo;
      this.agarre = d.agarre ?? null;
      this.sinBorde = Boolean(d.sinBorde);
    }

    plano() { return 0; }
    alReves() { return 0; }
  }
  for (const n of ['ir', 'mover', 'moverLamina', 'girar', 'girarMacro', 'subir', 'resolver', 'inyectar']) {
    MicroscopioReal.prototype[n] = nada;
  }

  return { MicroscopioReal, impedimento, elegibles };
})();
