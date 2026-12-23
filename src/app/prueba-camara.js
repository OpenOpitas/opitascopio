/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Prueba de cámara: guía a la persona, mide con el motor real y manda los datos a su computador.
   Con ?simulada en la dirección usa el microscopio simulado como si fuera una cámara. */
(async () => {
  const $ = s => document.querySelector(s);
  const M = Opitascopio.medidasCamara;
  const { Camara, impedimento } = Opitascopio.camara;
  let codigo = location.hash.slice(1); // llega en la dirección; si falta, se puede escribir al final
  const ahoraLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4);
  const simulada = new URLSearchParams(location.search).has('simulada');
  const sesion = ahoraLocal.toISOString().slice(0, 19).replace(/[:T]/g, '-') + (simulada ? '-simulada' : '');

  const CALIDADES = [{ ancho: 3840, alto: 2160 }, { ancho: 1920, alto: 1080 }];
  const CADA = 0.16; // segundos entre imágenes guardadas
  const TOPE = 130; // imágenes por paso

  const datos = { version: 1, sesion, cuando: new Date().toISOString() };
  const imagenes = []; // [{ nombre, blob }]
  let camara = null, activo = null, comprimiendo = 0;

  /* ---------- pantalla ---------- */

  function mostrar({ avance = '', titulo, cuerpo = '', botones = [] }) {
    $('#avance').textContent = avance;
    $('#titulo').textContent = titulo;
    $('#cuerpo').innerHTML = cuerpo;
    $('#barra').hidden = true;
    $('#error').hidden = true;
    $('#botones').replaceChildren(...botones.map(({ texto, hacer, segundo }) => {
      const b = document.createElement('button');
      b.textContent = texto;
      if (segundo) b.className = 'segundo';
      b.onclick = async () => {
        b.disabled = true; // evita el doble toque
        try { await hacer(b); } catch (e) { fallo(e); }
        b.disabled = false;
      };
      return b;
    }));
    $('#titulo').focus({ preventScroll: true });
    scrollTo(0, 0);
  }

  function fallo(e) {
    console.warn(e);
    $('#error').textContent = e?.message || 'Algo falló. Vuelve a intentar.';
    $('#error').hidden = false;
  }

  const progreso = p => {
    $('#barra').hidden = false;
    $('#relleno').style.width = `${Math.min(1, p) * 100}%`;
  };

  const escapar = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  /* ---------- ciclo de imagen ---------- */

  let previo = null, visto = -1;
  function ciclo() {
    requestAnimationFrame(ciclo);
    if (!camara?.video?.videoWidth || !activo) return;
    const sinAviso = !camara.video.requestVideoFrameCallback;
    if (!sinAviso && camara.cuadros === visto) return; // la cámara aún no entrega una imagen nueva
    visto = camara.cuadros;
    const ahora = performance.now() / 1000;
    const dt = previo == null ? 0.033 : ahora - previo;
    previo = ahora;
    activo.cuadro(ahora, dt);
  }

  const pinta = im => $('#lienzo').getContext('2d').drawImage(im, 0, 0, 640, 640);

  /** Guarda una imagen del motor para poder repetir la prueba después, sin el microscopio. */
  function grabar(im, paso, t) {
    if (comprimiendo > 2) return; // el teléfono va atrasado: mejor saltarse una que frenar la medida
    comprimiendo++;
    im.toBlob(blob => {
      comprimiendo--;
      if (blob) imagenes.push({ nombre: `${paso}-${String(Math.round(t * 1000)).padStart(6, '0')}`, blob });
    }, 'image/jpeg', 0.88);
  }

  /** Corre una medida durante unos segundos. Devuelve su resultado. */
  function medir({ paso, segundos, medida, enVivo, alMedir }) {
    return new Promise(listo => {
      let t = 0, ultima = -1, hechas = 0;
      const ms = [];
      activo = {
        cuadro(_, dt) {
          t += Math.min(dt, 0.5);
          const amplio = paso === 'quieto' ? Opitascopio.lector.leer(camara.cuadroAmplio(), { parches: false }) : null;
          const circulo = amplio && Opitascopio.ocular.buscar(amplio.g128);
          const b = performance.now();
          const im = camara.cuadro();
          const lec = Opitascopio.lector.leer(im, { parches: true, desv: medida.motor?.desv });
          const r = medida.cuadro({ lec, t, dt, circulo, camara });
          ms.push(performance.now() - b);
          pinta(im);
          alMedir?.(r, im);
          $('#vivo').textContent = enVivo(r);
          if (paso !== 'velocidad' && t - ultima > CADA && hechas < TOPE) { ultima = t; hechas++; grabar(im, paso, t); }
          progreso(t / segundos);
          if (t < segundos) return;
          activo = null;
          $('#vivo').textContent = '';
          listo({ ...medida.resultado(), ms: Math.round(M.percentil(ms, 0.5)), ms_peor: Math.round(M.percentil(ms, 0.95)), cuadros: ms.length, segundos });
        },
      };
      previo = null;
    });
  }

  /* ---------- pasos ---------- */

  function inicio() {
    const no = impedimento();
    if (no) {
      return mostrar({
        titulo: 'Aquí no puedo usar la cámara',
        cuerpo: `<p>${no}</p><p>En el computador ejecuta <b>node src/servir.mjs --telefono</b> y abre en el navegador del teléfono la dirección que aparece, que empieza con https.</p>`,
      });
    }
    mostrar({
      titulo: 'Prueba de cámara',
      cuerpo: `
        <p>En unos tres minutos sabremos si la cámara de este teléfono sirve para escanear. Antes de empezar:</p>
        <ul>
          <li>Pon una lámina y enfócala mirando por el ocular.</li>
          <li>Sujeta el teléfono al ocular con el adaptador, o apóyalo bien firme.</li>
          <li>Que no se vea ninguna etiqueta con datos.</li>
        </ul>
        <label class="campo">Objetivo que tienes puesto
          <select id="aumento">${[4, 10, 20, 40, 100].map(o => `<option value="${o}" ${o === 10 ? 'selected' : ''}>${o}×</option>`).join('')}</select>
        </label>
        <p class="gris">Empieza con 10×. Si sale bien, repite la prueba con 40×.</p>`,
      botones: [{ texto: 'Abrir la cámara', hacer: abrir }],
    });
  }

  async function abrir() {
    const aumento = +$('#aumento').value;
    camara = new Camara({ M: aumento });
    camara.alCortarse = () => fallo(new Error('La cámara se cortó. Recarga la página para volver a empezar.'));
    await camara.abrir(CALIDADES[1]);
    datos.objetivo = aumento;
    navigator.wakeLock?.request('screen').catch(() => {});
    $('#vista').hidden = false;
    await elegirCamara();
  }

  async function elegirCamara() {
    const lista = await Camara.listar();
    datos.camaras = lista.map(c => c.nombre);
    const actual = camara.ajustes().id;
    const z = camara.capacidades.zoom;
    mostrar({
      avance: 'Paso 1 de 4',
      titulo: 'Que el círculo se vea grande y completo',
      cuerpo: `
        <p id="guia" role="status">Buscando el círculo del ocular…</p>
        ${lista.length > 1 ? `<label class="campo">Cámara
          <select id="cual">${lista.map((c, i) => `<option value="${escapar(c.id)}" ${c.id === actual ? 'selected' : ''}>${escapar(c.nombre || `Cámara ${i + 1}`)}</option>`).join('')}</select>
        </label><p class="gris">Prueba las traseras y quédate con la que se vea mejor.</p>` : ''}
        ${z && z.max > z.min ? `<label class="campo">Acercar
          <input type="range" id="zoom" min="${z.min}" max="${Math.min(z.max, z.min * 5)}" step="0.05" value="${camara.ajustes().zoom ?? z.min}">
        </label>` : ''}`,
      botones: [{ texto: 'Se ve bien, medir', hacer: medirRitmo }],
    });
    $('#cual')?.addEventListener('change', async e => {
      try { await camara.abrir({ ...CALIDADES[1], id: e.target.value }); await elegirCamara(); } catch (x) { fallo(x); }
    });
    $('#zoom')?.addEventListener('input', e => camara.zoom(+e.target.value));
    encuadreEnVivo();
  }

  function encuadreEnVivo() {
    let dicho = '';
    activo = {
      cuadro() {
        const im = camara.cuadroAmplio();
        const c = camara.encuadrar(Opitascopio.lector.leer(im, { parches: false }).g128);
        pinta(im);
        if (c) dibujarGuia(c);
        const texto = !c ? 'No veo el círculo de luz. Alinea la cámara con el ocular y enciende la lámpara.'
          : c.r < 0.3 ? 'Se ve pequeño. Acerca el teléfono al ocular o usa «Acercar».'
          : 'Bien. El cuadro verde es lo que voy a usar.';
        if (texto !== dicho && $('#guia')) $('#guia').textContent = dicho = texto;
      },
    };
  }

  function dibujarGuia(c) {
    const k = $('#lienzo').getContext('2d'), r = camara.recorte;
    k.lineWidth = 4;
    k.strokeStyle = 'rgba(255,255,255,.8)';
    k.beginPath();
    k.arc(c.x * 640, c.y * 640, c.r * 640, 0, 7);
    k.stroke();
    k.strokeStyle = '#58e0a5';
    k.strokeRect((r.x - r.lado / 2) * 640, (r.y - r.lado / 2) * 640, r.lado * 640, r.lado * 640);
  }

  /** Prueba la mejor resolución y se queda con ella solo si el teléfono la aguanta. */
  async function medirRitmo() {
    const id = camara.ajustes().id;
    const zoom = camara.ajustes().zoom;
    mostrar({ avance: 'Paso 1 de 4', titulo: 'Probando la velocidad', cuerpo: '<p>No toques nada, son unos segundos.</p>' });
    const pruebas = [];
    for (const calidad of CALIDADES) {
      await camara.abrir({ ...calidad, id });
      if (zoom) await camara.zoom(zoom);
      const vel = { cuadro: () => ({}), resultado: () => ({}) };
      const r = await medir({ paso: 'velocidad', segundos: 2, medida: vel, enVivo: () => '' });
      const a = camara.ajustes();
      pruebas.push({ ancho: a.ancho, alto: a.alto, ms: r.ms, ms_peor: r.ms_peor, cps: Math.round(r.cuadros / 2) });
      const ultima = pruebas.at(-1);
      if (ultima.ms <= 20 && ultima.cps >= 20) break;
    }
    camara.encuadrar(Opitascopio.lector.leer(camara.cuadroAmplio(), { parches: false }).g128);
    datos.velocidades = pruebas;
    datos.ritmo = pruebas.at(-1);
    describirCamara();
    pasoQuieto();
  }

  function describirCamara() {
    const { crudas, ...declaradas } = camara.capacidades;
    datos.camara = {
      ...camara.ajustes(),
      id: undefined, // identifica al aparato: no hace falta
      declaradas,
      crudas: { ...crudas, deviceId: undefined, groupId: undefined },
      recorte: camara.recorte,
      circulo: camara.circulo,
      pixeles_reales: camara.pixelesReales,
      um_por_pixel: camara.upp,
      navegador: navigator.userAgent,
      foto_fija: 'ImageCapture' in globalThis,
      pantalla_encendida: 'wakeLock' in navigator,
    };
  }

  function pasoQuieto() {
    mostrar({
      avance: 'Paso 2 de 4',
      titulo: 'No toques nada',
      cuerpo: '<p>Aparta las manos de la mesa seis segundos. Mido el grano y si la luz es estable.</p>',
      botones: [{
        texto: 'Empezar',
        async hacer() {
          $('#botones').replaceChildren();
          const medida = new M.Quieto();
          datos.quieto = await medir({ paso: 'quieto', segundos: 6, medida, enVivo: r => textoNitidez(r) });
          pasoFoco(medida.medidor);
        },
      }],
    });
  }

  const textoNitidez = r => (r.n == null ? 'Sin detalle' : `Nitidez ${Math.round(r.n * 100)} %`);

  function pasoFoco(medidor) {
    const grande = camara.M >= 40 ? ' No uses la grande: con este objetivo podrías romper la lámina.' : '';
    mostrar({
      avance: 'Paso 3 de 4',
      titulo: 'Gira la perilla pequeña',
      cuerpo: `<p>Durante 15 segundos, muy despacio: desenfoca, vuelve a enfocar y pásate al otro lado. No muevas la lámina.${grande}</p>`,
      botones: [
        {
          texto: 'Empezar',
          async hacer() {
            $('#botones').replaceChildren();
            const medida = new M.Foco(medidor);
            datos.foco = await medir({ paso: 'foco', segundos: 15, medida, enVivo: textoNitidez });
            pasoMover();
          },
        },
        { texto: 'Saltar este paso', segundo: true, hacer: pasoMover },
      ],
    });
  }

  function pasoMover() {
    mostrar({
      avance: 'Paso 4 de 4',
      titulo: 'Enfoca y mueve la lámina',
      cuerpo: `
        <p>Deja la imagen nítida. Luego, durante 30 segundos, mueve la lámina despacio: hacia un lado, un poco hacia abajo y de regreso.</p>
        <p>Detente un segundo de vez en cuando: ahí tomo cada foto.</p>`,
      botones: [
        {
          texto: 'Empezar',
          async hacer() {
            $('#botones').replaceChildren();
            const medida = new M.Movimiento(camara);
            const alMedir = (s, im) => s.tomar && fotos.push({ f: s.tomar, im: copia(im) });
            const enVivo = s => `${ESTADOS[s.estado] ?? s.estado}. Fotos: ${medida.motor.fotos.length}`;
            const fotos = [];
            datos.movimiento = await medir({ paso: 'mover', segundos: 30, medida, enVivo, alMedir });
            resultados(fotos);
          },
        },
        { texto: 'Saltar este paso', segundo: true, hacer: () => resultados([]) },
      ],
    });
  }

  const ESTADOS = { inicio: 'Empezando', siguiendo: 'Te sigo', vidrio: 'Solo veo vidrio', perdido: 'Perdí el lugar' };

  function copia(im) {
    const c = document.createElement('canvas');
    c.width = c.height = 320;
    c.getContext('2d').drawImage(im, 0, 0, 320, 320);
    return c;
  }

  /* ---------- resultados ---------- */

  function resultados(fotos) {
    camara.liberar();
    $('#vista').hidden = true;
    datos.calificacion = M.calificar(datos);
    const mal = datos.calificacion.filter(c => c.v === 'mal').length;
    mostrar({
      titulo: mal ? 'Hay cosas por resolver' : 'La cámara promete',
      cuerpo: `
        <ul class="lista">${datos.calificacion.map(c => `
          <li><span class="nota" data-v="${c.v}">${c.v === 'sin dato' ? 'Sin dato' : c.v[0].toUpperCase() + c.v.slice(1)}</span>
          <span><b>${c.titulo}</b><small>${c.detalle}</small></span></li>`).join('')}</ul>
        ${fotos.length > 1 ? '<h2>Lo que unió</h2><canvas id="mosaico"></canvas>' : ''}
        <h2>Cuéntame un poco</h2>
        <label class="campo">Modelo del teléfono, por ejemplo iPhone 13 o Galaxy S22<input id="telefono" autocomplete="off" maxlength="80"></label>
        <label class="campo">Modelo del microscopio<input id="microscopio" autocomplete="off" maxlength="80"></label>
        <label class="campo">Cómo sujetaste el teléfono<input id="adaptador" autocomplete="off" maxlength="80"></label>
        ${codigo ? '' : '<label class="campo">Código que aparece en la terminal, después de «#»<input id="codigo" autocomplete="off" autocapitalize="none" maxlength="20"></label>'}
        <p class="gris">Se enviarán estas medidas y ${imagenes.length} imágenes pequeñas a tu computador, por tu Wi-Fi. No salen a internet.</p>`,
      botones: [
        { texto: 'Enviar a mi computador', hacer: enviar },
        { texto: 'Repetir la prueba', segundo: true, hacer: () => location.reload() },
      ],
    });
    if (fotos.length > 1) dibujarMosaico(fotos);
  }

  function dibujarMosaico(fotos) {
    const cv = $('#mosaico'), xs = fotos.map(q => q.f.gx), ys = fotos.map(q => q.f.gy);
    const x0 = Math.min(...xs) - 320, y0 = Math.min(...ys) - 320;
    const ancho = Math.max(...xs) + 320 - x0, alto = Math.max(...ys) + 320 - y0;
    const e = Math.min(1, 1000 / Math.max(ancho, alto));
    cv.width = ancho * e;
    cv.height = alto * e;
    const k = cv.getContext('2d');
    for (const { f, im } of fotos) k.drawImage(im, (f.gx - 320 - x0) * e, (f.gy - 320 - y0) * e, 640 * e, 640 * e);
  }

  async function subir(nombre, cuerpo) {
    for (let intento = 0; ; intento++) {
      try {
        const r = await fetch(`/mediciones/${sesion}/${nombre}`, { method: 'POST', headers: { 'x-codigo': codigo }, body: cuerpo });
        if (r.ok) return;
        if (r.status < 500) throw Object.assign(new Error(await r.text()), { definitivo: true });
        throw new Error('El computador no pudo guardar.');
      } catch (e) {
        if (e.definitivo) throw e;
        if (intento >= 3) throw new Error('Se cortó la conexión con tu computador. Revisa el Wi-Fi y vuelve a tocar «Enviar».');
        await new Promise(ok => setTimeout(ok, 700 * (intento + 1)));
      }
    }
  }

  async function enviar(boton) {
    codigo = $('#codigo')?.value.trim().replace(/^#/, '') || codigo;
    if (!codigo) throw new Error('Falta el código. Está en la terminal, después de «#».');
    datos.telefono = $('#telefono').value.trim();
    datos.microscopio = $('#microscopio').value.trim();
    datos.adaptador = $('#adaptador').value.trim();
    $('#error').hidden = true;
    boton.textContent = 'Enviando…';
    try {
      for (const [i, { nombre, blob }] of imagenes.entries()) {
        await subir(`${nombre}.jpg`, blob);
        progreso((i + 1) / (imagenes.length + 1));
      }
      await subir('resultado.json', JSON.stringify(datos, null, 1)); // al final: si está, llegó todo
      mostrar({
        titulo: 'Listo, ya está en tu computador',
        cuerpo: `<p>Quedó en la carpeta <b>mediciones/${sesion}</b>.</p><p>Si usaste 10× y salió bien, repite con 40×.</p>`,
        botones: [{ texto: 'Hacer otra prueba', hacer: () => location.reload() }],
      });
    } finally {
      boton.textContent = 'Enviar a mi computador';
    }
  }

  /* ---------- arranque ---------- */

  const cargar = src => new Promise((ok, mal) => {
    const s = Object.assign(document.createElement('script'), { src, onload: ok, onerror: mal });
    document.head.append(s);
  });

  if (simulada) {
    for (const s of ['simulador/tejido.js', 'simulador/muestras.js', 'simulador/microscopio.js', 'pruebas/camara-simulada.js']) await cargar(s);
    datos.simulada = true;
  }
  requestAnimationFrame(ciclo);
  inicio();
})();
