/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Reemplaza la cámara del navegador por el microscopio simulado, visto por el ocular.
   Permite probar la página de cámara completa en un computador, sin iPhone.
   Uso: /?simulada o camara.html?simulada    Opciones: &muestra=rinon&objetivo=40&semilla=3
   &pulso       teléfono en la mano: tiembla, se acerca, se aleja y gira un poco
   &sinmicro    apunta a una habitación cualquiera, sin microscopio
   &inclinado   el teléfono queda torcido sobre el ocular, como en la primera grabación real
   &lente=0.03  defectos de un teléfono: imagen curvada, sombra descentrada, brillo y color que cambian solos
   Con &fondo sigue funcionando aunque la ventana esté tapada (los navegadores congelan sus relojes). */
Opitascopio.camaraSimulada = (() => {
  const p = new URLSearchParams(location.search);
  const sim = new Opitascopio.microscopio.Microscopio({
    muestra: p.get('muestra') || 'colon',
    objetivo: +p.get('objetivo') || 10,
    semilla: +p.get('semilla') || 7,
    telefono: 'web',
  });
  sim.ir(1500, 1100);
  sim.z = sim.plano(sim.x, sim.y);

  // el ocular se ve como un círculo iluminado, algo descentrado, sobre fondo negro
  const cv = document.createElement('canvas');
  cv.width = 1920;
  cv.height = 1080;
  const k = cv.getContext('2d');
  const CX = 1000, CY = 520, R = 470;

  const pulso = p.has('pulso') ? 1 : 0;
  const inclinado = p.has('inclinado');
  const conDefectos = p.has('lente') || inclinado;

  /* La curva y la sombra se calculan una sola vez: qué píxel mirar y cuánta luz llega. */
  const N = 640, H = N / 2, CURVA = +(p.get('lente') || 0.03);
  const mapa = conDefectos ? new Int32Array(N * N) : null, sombra = conDefectos ? new Float32Array(N * N) : null;
  for (let i = 0; conDefectos && i < N * N; i++) {
    const x = (i % N) + 0.5 - H, y = Math.floor(i / N) + 0.5 - H, r2 = (x * x + y * y) / (H * H);
    // el motor ve el cuadrado que cabe en el círculo, 1,49 veces menor: ahí esto da -0,022 y 0,052, lo medido
    const f = inclinado ? (1 - 0.033 * x / H + 0.077 * y / H) / 1.12 : (1 + CURVA * r2) / (1 + CURVA * 1.2);
    mapa[i] = (Math.round(y * f + H - 0.5) * N + Math.round(x * f + H - 0.5)) * 4;
    sombra[i] = 1 - 0.3 * ((x / H - 0.12) ** 2 + (y / H + 0.08) ** 2) * 0.6;
  }
  const defectuosa = document.createElement('canvas');
  defectuosa.width = defectuosa.height = N;
  const kd = defectuosa.getContext('2d', { willReadFrequently: true });
  let exposicion = 1;

  function comoTelefono(im) {
    kd.drawImage(im, 0, 0);
    const d = kd.getImageData(0, 0, N, N), o = kd.createImageData(N, N), s = d.data, v = o.data;
    let suma = 0;
    for (let i = 0; i < s.length; i += 1604) suma += s[i + 1];
    const media = suma / Math.ceil(s.length / 1604);
    // el teléfono busca siempre el mismo brillo medio: aclara el tejido oscuro y oscurece el vidrio
    exposicion += (Math.min(1.35, Math.max(0.75, (175 / Math.max(40, media)) ** 0.6)) - exposicion) * 0.06;
    const rojo = exposicion * (1 + 0.05 * Math.sin(t * 0.31)), azul = exposicion * (1 - 0.05 * Math.sin(t * 0.23));
    for (let i = 0; i < N * N; i++) {
      const a = mapa[i], b = i * 4;
      v[b] = s[a] * sombra[i] * rojo;
      v[b + 1] = s[a + 1] * sombra[i] * exposicion;
      v[b + 2] = s[a + 2] * sombra[i] * azul;
      v[b + 3] = 255;
    }
    kd.putImageData(o, 0, 0);
    return defectuosa;
  }

  let fuera = p.has('sinmicro'); // true: el teléfono no está en el ocular
  let habitacion = null;

  /** Formas y textos de colores: lo que vería la cámara sobre un escritorio. */
  function dibujarHabitacion() {
    const c = document.createElement('canvas');
    c.width = 3600;
    c.height = 2400;
    const g = c.getContext('2d'), r = Tejido.azar(5);
    g.fillStyle = '#b9b2a6';
    g.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < 700; i++) {
      g.fillStyle = `hsl(${r() * 360} ${20 + r() * 45}% ${15 + r() * 65}%)`;
      const x = r() * c.width, y = r() * c.height;
      g.fillRect(x, y, 30 + r() * 380, 30 + r() * 300);
      if (r() < 0.4) {
        g.fillStyle = '#222';
        g.font = '34px sans-serif';
        g.fillText(`Texto ${i}`, x + 8, y + 40);
      }
    }
    return c;
  }

  /** Qué hace la «persona» en cada momento. Se cambia desde la consola o desde una prueba. */
  const mano = { mover: null, girar: null };
  let t = 0;

  function pintar(dt) {
    t += dt;
    sim.paso(dt);
    mano.mover?.(sim, dt, t);
    mano.girar?.(sim, dt, t);
    if (fuera) {
      habitacion ??= dibujarHabitacion();
      const x = 840 + Math.sin(t * 0.5) * 700, y = 660 + Math.sin(t * 0.37) * 500;
      k.drawImage(habitacion, x, y, 1920, 1080, 0, 0, 1920, 1080);
      return;
    }
    const im = conDefectos ? comoTelefono(sim.cuadro()) : sim.cuadro();
    // pulso: vaivén lento, temblor rápido, distancia y giro
    const px = pulso * (22 * Math.sin(t * 2.3) + 14 * Math.sin(t * 5.1) + 3 * Math.sin(t * 49));
    const py = pulso * (18 * Math.cos(t * 1.9) + 12 * Math.sin(t * 4.3) + 3 * Math.cos(t * 53));
    const e = 1 + pulso * 0.035 * Math.sin(t * 0.9), giro = pulso * 0.045 * Math.sin(t * 0.6);
    k.fillStyle = '#060507';
    k.fillRect(0, 0, cv.width, cv.height);
    k.save();
    k.translate(CX + px, CY + py);
    k.rotate(giro);
    k.scale(e, e);
    k.beginPath();
    k.arc(0, 0, R, 0, 7);
    k.clip();
    k.drawImage(im, -R, -R, R * 2, R * 2);
    k.restore();
  }

  const flujo = () => {
    pintar(0.033);
    const f = cv.captureStream(30);
    return f;
  };

  let previo = performance.now();
  function latido() {
    const ahora = performance.now();
    pintar(Math.min(0.1, (ahora - previo) / 1000));
    previo = ahora;
  }
  if (p.has('fondo')) relojPropio();
  else setInterval(latido, 33);

  /** Reloj a 30 por segundo que no depende de que la ventana se vea. La imagen se toma sin pasar por el video. */
  function relojPropio() {
    let pendientes = [], ultimo = 0;
    const canal = new MessageChannel();
    canal.port1.onmessage = () => {
      const ahora = performance.now();
      if (ahora - ultimo >= 33) {
        ultimo = ahora;
        latido();
        const lista = pendientes;
        pendientes = [];
        lista.forEach(f => f(ahora));
      }
      canal.port2.postMessage(0);
    };
    canal.port2.postMessage(0);
    globalThis.requestAnimationFrame = f => pendientes.push(f);
    HTMLVideoElement.prototype.requestVideoFrameCallback = undefined;
    // la compresión normal también se frena con la ventana tapada
    HTMLCanvasElement.prototype.toBlob = function (listo, tipo, calidad) {
      const [, base64] = this.toDataURL(tipo, calidad).split(',');
      listo(new Blob([Uint8Array.from(atob(base64), c => c.charCodeAt(0))], { type: tipo ?? 'image/png' }));
    };
    if (Opitascopio.microscopioReal) {
      Opitascopio.microscopioReal.MicroscopioReal.prototype.dibujarVista = (c, video, x, y, lado, salida) => {
        c.drawImage(cv, x, y, lado, lado, 0, 0, salida, salida);
      };
    }
    Opitascopio.camara.Camara.prototype.copiar = function (destino, x, y, lado) {
      const l = lado * cv.height;
      const cx = cv.width / 2 + (x - 0.5) * cv.height, cy = cv.height / 2 + (y - 0.5) * cv.height;
      const c = destino.getContext('2d');
      c.imageSmoothingQuality = 'high';
      c.drawImage(cv, cx - l / 2, cy - l / 2, l, l, 0, 0, destino.width, destino.height);
    };
  }

  const falso = {
    getUserMedia: async ({ video }) => {
      falso.pedidas.push(video.deviceId?.exact ?? 'la que elija el teléfono');
      return flujo();
    },
    pedidas: [],
    // como un iPhone con tres lentes: la app debe elegir la principal
    enumerateDevices: async () => ['Cámara trasera triple', 'Cámara trasera ultra gran angular', 'Cámara frontal', 'Cámara trasera']
      .map(label => ({ kind: 'videoinput', deviceId: label.replace(/ /g, '-'), label })),
  };
  Object.defineProperty(navigator, 'mediaDevices', { value: falso, configurable: true });
  return { sim, mano, falso, apartar(si) { fuera = si; } };
})();
