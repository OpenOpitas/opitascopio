/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Arma una lámina con un video grabado antes con la cámara normal del teléfono, mirando por el ocular.
   Pasa por el mismo motor que la cámara en vivo, cuadro a cuadro y sin prisa. */
Opitascopio.video = (() => {
  const A = Opitascopio.app, { $, raiz, esc, plural, ic, lienzo, avisar, cab, P, E, ir, vigente, lz } = A;
  const Se = Opitascopio.sesion, F = 640;
  const PASO = 1 / 15; // segundos entre cuadros analizados
  const PASO_LENTE = 0.2;
  const BUSCA_OCULAR = 12; // segundos del comienzo donde se busca el círculo

  const suceso = (nodo, nombre, tope) => new Promise((ok, mal) => {
    const reloj = setTimeout(() => mal(new Error('El video no responde')), tope);
    const fin = hacer => () => {
      clearTimeout(reloj);
      hacer();
    };
    nodo.addEventListener(nombre, fin(ok), { once: true });
    const roto = new Error('Este navegador no puede abrir ese video');
    nodo.addEventListener('error', fin(() => mal(roto)), { once: true });
  });

  /** El video con la misma forma que la cámara: el encuadre y la estabilización son los mismos. */
  class MicroscopioVideo extends Opitascopio.microscopioReal.MicroscopioReal {
    constructor({ fichero, ...opciones }) {
      super(opciones);
      this.fichero = fichero;
      this.capacidades = { ...this.capacidades, camara: 'Video' };
    }

    async abrir() {
      const v = this.video = document.createElement('video');
      v.muted = v.playsInline = true;
      v.preload = 'auto';
      v.setAttribute('aria-hidden', 'true');
      v.style.cssText = 'position:fixed;width:2px;height:2px;opacity:.01;pointer-events:none;left:0;top:0';
      document.body.append(v);
      this.direccion = URL.createObjectURL(this.fichero);
      const listo = suceso(v, 'loadeddata', 20000);
      v.src = this.direccion;
      v.load();
      await listo;
      // algunos no traen la duración: se averigua yendo al final
      if (!Number.isFinite(v.duration)) await this.irA(1e7);
      this.duracion = Number.isFinite(v.duration) ? v.duration : v.currentTime;
      if (!v.videoWidth || !(this.duracion > 1)) throw new Error('El video está vacío o dura muy poco');
    }

    async irA(t) {
      const v = this.video;
      if (Math.abs(v.currentTime - t) < 0.001) return;
      const llego = suceso(v, 'seeked', 15000);
      v.currentTime = t;
      await llego;
    }

    nuevo() { return true; }
    async reanudar() {}

    cerrar() {
      if (this.direccion) URL.revokeObjectURL(this.direccion);
      this.direccion = null;
      this.video?.removeAttribute('src');
    }
  }

  /* ---------- recorrer el video ---------- */

  async function buscarOcular(sim) {
    for (let t = 0; t < Math.min(BUSCA_OCULAR, sim.duracion); t += 0.4) {
      await sim.irA(t);
      const { g128 } = Opitascopio.lector.leer(sim.cuadroAmplio(), { parches: false, reusar: true });
      const c = sim.encuadrar(g128);
      if (c && c.r > 0.28) return t;
    }
    return null;
  }

  /** Antes de colocar nada se aprende cómo deforma la imagen este teléfono en este ocular. */
  async function aprenderLente({ sim, motor }, desde, sigue) {
    for (let t = desde; t < sim.duracion && !motor.lente.maduro && sigue(); t += PASO_LENTE) {
      await sim.irA(t);
      const im = sim.cuadro();
      if (sim.perdidoDesde != null) continue;
      const lec = Opitascopio.lector.leer(im, { parches: false, reusar: true });
      motor.det.tejido(lec.rgb, 2);
      if (motor.lente.mirar(motor.det.aplanar(lec.g128, 128), t)) motor.cambiarForma();
    }
  }

  /** ¿Es buen cuadro para una foto? Cuanto menos solape queda, menos se puede esperar por uno mejor. */
  function buenCuadro(s, motor) {
    if (!s.lugar || s.medida?.n == null) return false;
    const primera = !motor.fotos.length, apuro = !primera && s.vista.cub < 0.4;
    return motor.rapidez < (apuro ? 420 : 200) && s.medida.n >= (primera ? 0.5 : apuro ? 0.3 : 0.45);
  }

  async function tomar(S, im) {
    const f = S.motor.capturar(S.motor.lec, { forzar: true });
    if (!f) return;
    const c = lz(F);
    c.getContext('2d').drawImage(im, 0, 0);
    const guardada = await Se.guardarFoto(f, c, S);
    c.width = 0;
    if (!guardada.ok) throw new Error('No pude guardar más fotos: revisa el espacio del teléfono');
  }

  /** Devuelve cuánto del video se pudo seguir, o null si se canceló. */
  async function recorrer(S, { desde, sigue, avance }) {
    const { sim, motor } = S;
    let cuadros = 0, seguidos = 0;
    for (let t = desde; t < sim.duracion; t += PASO) {
      if (!sigue()) return null;
      await sim.irA(t);
      const im = sim.cuadro();
      avance(t / sim.duracion, im);
      cuadros++;
      if (sim.perdidoDesde != null) continue;
      const s = motor.procesar(Opitascopio.lector.leer(im, { desv: motor.desv, reusar: true }), t);
      if (motor.estado === 'siguiendo') seguidos++;
      // nadie puede responder si es el mismo corte: se deja como fragmento aparte antes que mezclarlos
      if (motor.pregunta) motor.responderCorte(false);
      else if (buenCuadro(s, motor)) await tomar(S, im);
    }
    return cuadros ? seguidos / cuadros : 0;
  }

  /* ---------- pantalla ---------- */

  const CONSEJOS = [
    'Graba mirando por el ocular, hasta ver el círculo de luz completo.',
    'Mueve la lámina despacio y detente un instante en cada lugar.',
    'Deja que cada zona repita una parte de la anterior y pasa por lo que quieras incluir.',
    'Mejor de menos de tres minutos y sin acercar la imagen con los dedos.',
  ];

  P.video = {
    n: 'Desde un video',
    notas: [
      ['Para cuando la cámara en vivo no alcanza',
        'Graba con la cámara normal del teléfono y arma la lámina después.'],
      ['El mismo motor',
        'Sigue, coloca y une igual que en vivo, pero no puede pedirte que enfoques: revisa bien el video.'],
      ['Todo en el teléfono', 'El video no se sube ni se copia: solo se leen sus imágenes.']],
    ver() {
      const objetivos = Se.perfil().objetivos;
      let M = objetivos.includes(10) ? 10 : objetivos[0];
      const boton = o => `<button data-a="ob" data-v="${o}" aria-pressed="${o === M}">${o}×</button>`;
      const botones = () => objetivos.map(boton).join('');
      raiz.innerHTML = `${cab('Desde un video', 'laminas')}<div class="cu">
        <ul class="permiso" style="margin-bottom:20px">${CONSEJOS.map(q => `<li>${q}</li>`).join('')}</ul>
        <div class="campo"><h3>Objetivo con que lo grabaste</h3>
          <div class="chips" role="group" id="obs">${botones()}</div></div></div>
        <div class="pie">
        <label class="b" for="fv" style="cursor:pointer;text-align:center">Elegir el video</label>
        <input type="file" id="fv" accept="video/*" class="oculto"></div>`;
      E.acc.ob = b => {
        M = +b.dataset.v;
        $('#obs').innerHTML = botones();
      };
      $('#fv').onchange = e => e.target.files[0] && armar(e.target.files[0], M);
    },
  };

  const nombreDe = fichero => fichero.name.replace(/\.[^.]+$/, '').slice(0, 50) || 'Video';

  function pintarAvance(parte, S, im, texto) {
    const barra = $('#pb');
    if (!barra) return;
    barra.style.width = `${Math.round(parte * 100)}%`;
    $('#que').textContent = texto;
    const { c, w, h } = lienzo($('#cv')), L = S.motor.fotos;
    c.fillStyle = '#2c2b30';
    c.fillRect(0, 0, w, h);
    const m = L.length ? Opitascopio.plan.marco(L) : [-F, -F, F, F];
    const z = Math.min(w / (m[2] - m[0]), h / (m[3] - m[1])) * 0.9;
    const X = x => (x - (m[0] + m[2]) / 2) * z + w / 2, Y = y => (y - (m[1] + m[3]) / 2) * z + h / 2;
    S.mos.vivo.dibujar(c, X, Y, z, w, h);
    if (im) c.drawImage(im, w - 96, h - 96, 88, 88);
  }

  function fallar(mensaje, extra = '') {
    raiz.innerHTML = `${cab('Desde un video', 'video')}<div class="cu"><p class="caja ojo" role="alert">
      <b>No pude armar la lámina.</b><br>${esc(mensaje)}</p></div><div class="pie">${extra}
      <button class="b" data-a="ir" data-ir="video">Elegir otro video</button></div>`;
  }

  async function armar(fichero, M, { sinBorde = false } = {}) {
    const viva = vigente();
    if (!await Opitascopio.espacio.dejarLibre(() => armar(fichero, M, { sinBorde }))) return;
    raiz.innerHTML = `${cab('Armando la lámina', 'laminas')}<div class="cu">
      <canvas id="cv" class="deVideo"></canvas>
      <div class="barrap"><i id="pb" style="width:0"></i></div><p id="que" role="status">Abriendo el video</p>
      <p class="dim pq" style="margin-top:8px">Deja la app abierta hasta que termine.</p></div>`;
    let pantallaViva = null;
    navigator.wakeLock?.request('screen').then(w => { pantallaViva = w; }, () => {});
    const sim = new MicroscopioVideo({ M, fn: Se.perfil().fn, fichero });
    let l = null;
    try {
      await sim.abrir();
      if (sinBorde) sim.usarTodo();
      const desde = sinBorde ? 0 : await buscarOcular(sim);
      if (!viva()) return sim.liberar();
      if (desde == null) {
        sim.liberar();
        fallar('No encontré el círculo de luz del ocular al comienzo del video.',
          `<button class="b s" data-a="todo">${ic('foto')} La imagen llena todo el video</button>`);
        E.acc.todo = () => armar(fichero, M, { sinBorde: true });
        return;
      }
      l = Se.nueva({
        nombre: nombreDe(fichero), tin: 'Otra', M,
        guiado: false, seriados: false, real: true, sinFuente: true,
      });
      const S = await Se.abrir(l, sim);
      S.motor.aj.auto = false;
      pintarAvance(0, S, null, 'Aprendiendo cómo ve tu teléfono');
      await aprenderLente(S, desde, viva);
      const texto = () => `${plural(S.motor.fotos.length, 'foto colocada', 'fotos colocadas')}`;
      const avance = (parte, im) => pintarAvance(parte, S, im, texto());
      const seguido = await recorrer(S, { desde, sigue: viva, avance });
      if (seguido == null) return;
      Opitascopio.grabadora.anotar('video', { seguido, fotos: S.motor.fotos.length, segundos: sim.duracion });
      if (S.motor.fotos.length < 2) {
        await Se.quitarDelTodo(l);
        return fallar('No pude colocar más de una foto. '
          + 'Prueba con un video más lento, enfocado y con más tejido a la vista.');
      }
      if (seguido < 0.6) avisar('Hubo partes del video que no pude seguir. Mira si falta algo');
      ir('revisar');
    } catch (e) {
      console.warn('Video', e?.message);
      // la persona pudo salir mientras tanto: lo que ya está puesto vale, y no se borra nunca
      const abiertas = Se.S && Se.S.l === l ? Se.S.motor.fotos.length : 0, fotos = Math.max(abiertas, l?.n ?? 0);
      if (fotos > 1) {
        if (!viva()) return;
        ir('revisar'); // se puede unir y mirar
        avisar(`${e.message}. Quedaron ${plural(fotos, 'foto', 'fotos')}`);
        return;
      }
      if (l) await Se.quitarDelTodo(l).catch(() => {});
      else sim.liberar();
      if (viva()) fallar(e.message);
    } finally {
      pantallaViva?.release?.().catch(() => {});
    }
  }

  return { armar, MicroscopioVideo };
})();
