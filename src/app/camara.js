/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Cámara real del teléfono.
   Ofrece lo mismo que el microscopio simulado: cuadro(), capacidades, enfocar() y reiniciarEnfoque().
   Por eso el motor no nota la diferencia. */
Opitascopio.camara = (() => {
  const F = 640; // lado de la imagen que recibe el motor

  const ERRORES = {
    NotAllowedError: 'No diste permiso para usar la cámara. Actívalo en los ajustes del sitio y vuelve a intentar.',
    NotFoundError: 'No encontré ninguna cámara en este equipo.',
    NotReadableError: 'Otra app está usando la cámara. Ciérrala y vuelve a intentar.',
    OverconstrainedError: 'Esa cámara no está disponible. Elige otra.',
  };

  /** Por qué no se puede usar la cámara aquí, o null si se puede. */
  function impedimento() {
    if (!globalThis.isSecureContext) return 'La página no llegó por una conexión segura (https).';
    if (!navigator.mediaDevices?.getUserMedia) return 'Este navegador no da acceso a la cámara.';
    return null;
  }

  const lienzo = lado => {
    const c = document.createElement('canvas');
    c.width = c.height = lado;
    return c;
  };

  /** Traduce lo que declara el navegador a lo que entiende el motor. */
  function leerCapacidades(pista) {
    const c = pista.getCapabilities?.() ?? {};
    const modos = c.focusMode ?? [];
    const manual = modos.includes('manual') && c.focusDistance?.max > c.focusDistance?.min;
    return {
      enfoque: manual ? 'controlable' : 'sistema',
      exposicion: (c.exposureMode ?? []).includes('manual'),
      balance: (c.whiteBalanceMode ?? []).includes('manual'),
      zoom: c.zoom ? { min: c.zoom.min, max: c.zoom.max } : null,
      vibra: 'vibrate' in navigator,
      camara: pista.label || 'Cámara',
      crudas: c,
    };
  }

  class Camara {
    /** M: aumento del objetivo. fn: número de campo grabado en el ocular. */
    constructor({ M = 10, fn = 18 } = {}) {
      this.M = M;
      this.fn = fn;
      this.sal = lienzo(F);
      this.amplio = lienzo(F);
      this.recorte = { x: 0.5, y: 0.5, lado: 0.6 }; // centro y lado, como fracción del lado corto del video
      this.circulo = null;
      this.cuadros = 0;
      this.capacidades = { enfoque: 'sistema', exposicion: false, balance: false, zoom: null, camara: '' };
    }

    /** Abre la cámara. id: una de listar(); sin id, la trasera que elija el teléfono. */
    async abrir({ id = null, ancho = 1920, alto = 1080 } = {}) {
      const no = impedimento();
      if (no) throw new Error(no);
      this.cerrar();
      const video = { width: { ideal: ancho }, height: { ideal: alto }, frameRate: { ideal: 30 } };
      if (id) video.deviceId = { exact: id };
      else video.facingMode = { ideal: 'environment' };
      try {
        this.flujo = await navigator.mediaDevices.getUserMedia({ video, audio: false });
      } catch (e) {
        throw new Error(ERRORES[e.name] ?? `La cámara no abrió (${e.name}).`);
      }
      this.pista = this.flujo.getVideoTracks()[0];
      this.pista.addEventListener('ended', () => this.alCortarse?.());
      this.capacidades = leerCapacidades(this.pista);
      await this.conectarVideo();
      return this.ajustes();
    }

    async conectarVideo() {
      const v = (this.video ??= document.createElement('video'));
      v.playsInline = v.muted = v.autoplay = true; // sin esto Safari abre el video a pantalla completa
      v.setAttribute('aria-hidden', 'true');
      v.style.cssText = 'position:fixed;width:2px;height:2px;opacity:.01;pointer-events:none;left:0;top:0';
      if (!v.isConnected) document.body.append(v);
      v.srcObject = this.flujo;
      await v.play();
      if (!v.videoWidth) await new Promise(ok => v.addEventListener('loadeddata', ok, { once: true }));
      const contar = () => {
        this.cuadros++;
        if (this.video?.srcObject === this.flujo) v.requestVideoFrameCallback?.(contar);
      };
      v.requestVideoFrameCallback?.(contar);
    }

    static async listar() {
      const todas = (await navigator.mediaDevices?.enumerateDevices?.()) ?? [];
      return todas.filter(d => d.kind === 'videoinput').map(d => ({ id: d.deviceId, nombre: d.label }));
    }

    ajustes() {
      const s = this.pista?.getSettings?.() ?? {};
      return { ancho: this.video?.videoWidth ?? 0, alto: this.video?.videoHeight ?? 0, cps: s.frameRate, id: s.deviceId, zoom: s.zoom };
    }

    /* ---------- imagen ---------- */

    get corto() {
      return Math.min(this.video.videoWidth, this.video.videoHeight);
    }

    /** Lo que ve el motor: el cuadrado que cabe dentro del círculo del ocular. */
    cuadro() {
      const { x, y, lado } = this.recorte;
      this.copiar(this.sal, x, y, lado);
      return (this.ult = this.sal);
    }

    /** Toda la vista, para encuadrar el teléfono. */
    cuadroAmplio() {
      this.copiar(this.amplio, 0.5, 0.5, 1);
      return this.amplio;
    }

    copiar(destino, x, y, lado) {
      const v = this.video, c = this.corto, l = lado * c;
      const cx = v.videoWidth / 2 + (x - 0.5) * c, cy = v.videoHeight / 2 + (y - 0.5) * c;
      const k = destino.getContext('2d');
      k.imageSmoothingQuality = 'high';
      k.drawImage(v, cx - l / 2, cy - l / 2, l, l, 0, 0, F, F);
    }

    /** Busca el círculo del ocular y ajusta el recorte y la escala. Devuelve el círculo o null. */
    encuadrar(gris128) {
      const c = Opitascopio.ocular.buscar(gris128);
      if (!c) return (this.circulo = null);
      this.circulo = c;
      // cuadrado inscrito, con un margen para no rozar el borde oscuro
      const lado = Math.min(1, c.r * Math.SQRT2 * 0.95);
      const tope = lado / 2;
      this.recorte = {
        lado,
        x: Math.max(tope, Math.min(1 - tope, c.x)),
        y: Math.max(tope, Math.min(1 - tope, c.y)),
      };
      return c;
    }

    /** Micras por píxel de la imagen del motor. Aproximada: sale del campo del ocular. */
    get upp() {
      const campo = (this.fn / this.M) * 1000; // diámetro visible, en µm
      if (!this.circulo) return campo / F / 1.4;
      return (campo * this.recorte.lado) / (this.circulo.r * 2) / F;
    }

    /** Píxeles reales del sensor que cubre el recorte. Por debajo de 640 se está inventando detalle. */
    get pixelesReales() {
      return Math.round(this.recorte.lado * this.corto);
    }

    /* ---------- control ---------- */

    aplicar(ajuste) {
      return this.pista.applyConstraints({ advanced: [ajuste] }).then(() => true, () => false);
    }

    /** v de 0 a 1. Solo tiene efecto si el navegador permite mover el lente. */
    enfocar(v) {
      const d = this.capacidades.crudas?.focusDistance;
      if (this.capacidades.enfoque !== 'controlable') return Promise.resolve(false);
      return this.aplicar({ focusMode: 'manual', focusDistance: d.min + (d.max - d.min) * v });
    }

    /** Pide al teléfono que vuelva a buscar foco. En Safari no hay forma directa: devuelve false. */
    reiniciarEnfoque() {
      const modos = this.capacidades.crudas?.focusMode ?? [];
      const modo = ['single-shot', 'continuous'].find(m => modos.includes(m));
      return modo ? this.aplicar({ focusMode: modo }) : Promise.resolve(false);
    }

    zoom(z) {
      return this.capacidades.zoom ? this.aplicar({ zoom: z }) : Promise.resolve(false);
    }

    /** Evita que el teléfono cambie los colores entre una foto y otra. */
    fijarBlanco() {
      return this.capacidades.balance ? this.aplicar({ whiteBalanceMode: 'manual' }) : Promise.resolve(false);
    }

    paso() {} // la cámara avanza sola; el simulador necesita que se lo pidan

    cerrar() {
      this.flujo?.getTracks().forEach(p => p.stop());
      if (this.video) this.video.srcObject = null;
      this.flujo = this.pista = null;
    }

    liberar() {
      this.cerrar();
      this.video?.remove();
      this.video = null;
    }
  }

  return { Camara, impedimento, F };
})();
