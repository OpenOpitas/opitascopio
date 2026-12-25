/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Graba un video con el microscopio simulado y arma la lámina con él, como haría una persona con su teléfono.
   Uso, con /?simulada&inclinado&pulso abierto y la ventana a la vista:
     await probarVideo({ columnas: 4, filas: 3 })
     await salirDelVideo({ columnas: 3, filas: 2 })
   Devuelve cuántas fotos colocó y cuánto se aparta cada una de su lugar verdadero. */

/** Recorre una cuadrícula ida y vuelta. pausa y viaje: segundos quieto y en movimiento en cada paso. La mano avanza
    con cada cuadro que se dibuja: en un equipo ocupado el video sale más largo, no a saltos. */
window.grabarVideo = async ({ columnas = 4, filas = 3, paso = 250, pausa = 0.6, viaje = 1.2 } = {}) => {
  const { sim, mano, falso } = Opitascopio.camaraSimulada;
  const lugares = [];
  for (let j = 0; j < filas; j++) {
    for (let i = 0; i < columnas; i++) lugares.push([j % 2 ? columnas - 1 - i : i, j].map(v => v * paso));
  }
  const x0 = sim.x, y0 = sim.y, verdad = [];
  const flujo = await falso.getUserMedia({ video: {} });
  const tipos = ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm'];
  const tipo = tipos.find(t => MediaRecorder.isTypeSupported(t));
  const grabador = new MediaRecorder(flujo, { mimeType: tipo, videoBitsPerSecond: 16e6 });
  const trozos = [];
  grabador.ondataavailable = e => trozos.push(e.data);
  const inicio = performance.now(), ahora = () => (performance.now() - inicio) / 1000;
  const total = 2 + lugares.length * (pausa + viaje);
  let reloj = 0;
  mano.mover = (_, dt) => {
    reloj += Math.min(dt, 0.045);
    const u = Math.max(0, reloj - 2) / (pausa + viaje);
    const n = Math.min(lugares.length - 1, Math.floor(u)), sig = Math.min(lugares.length - 1, n + 1);
    const parte = Math.max(0, Math.min(1, ((u - n) * (pausa + viaje) - pausa) / viaje));
    const x = x0 + lugares[n][0] + (lugares[sig][0] - lugares[n][0]) * parte;
    const y = y0 + lugares[n][1] + (lugares[sig][1] - lugares[n][1]) * parte;
    sim.mover(x - sim.x, y - sim.y);
    sim.z = sim.plano(sim.x, sim.y);
    verdad.push([ahora(), sim.x, sim.y]);
  };
  grabador.start(1000);
  while (reloj < total && ahora() < total * 8) await new Promise(r => setTimeout(r, 100));
  const dura = ahora();
  const fin = new Promise(r => { grabador.onstop = r; });
  grabador.stop();
  await fin;
  mano.mover = null;
  flujo.getTracks().forEach(p => p.stop());
  const nombre = `simulado.${tipo.includes('mp4') ? 'mp4' : 'webm'}`;
  const fichero = new File(trozos, nombre, { type: tipo.split(';')[0] });
  return { fichero, verdad, total: dura };
};

/** Empieza a armar la lámina, sale de la pantalla a la mitad y el video deja de responder: lo que ya estaba no se
    puede perder. */
window.salirDelVideo = async opciones => {
  const { app: A, sesion: Se, almacen: Al } = Opitascopio, { fichero } = await grabarVideo(opciones);
  const antes = new Set(Se.L), nueva = () => Se.L.find(l => !antes.has(l)), cuantas = () => nueva()?.n ?? 0;
  const V = Opitascopio.video.MicroscopioVideo.prototype, { irA } = V;
  let salir;
  const alSalir = new Promise(ok => { salir = ok; });
  V.irA = async function (t) { // el cuadro que se estaba buscando al salir no llega nunca
    await irA.call(this, t);
    if (cuantas() < 2) return;
    A.ir('laminas');
    await Se.cerrar(); // como al abrir otra lámina
    salir(cuantas());
    throw new Error('El video dejó de responder');
  };
  const armando = Opitascopio.video.armar(fichero, 10);
  const habia = await Promise.race([alSalir, armando.then(() => 0)]), l = nueva();
  await armando;
  V.irA = irA;
  const disco = (await Al.todas()).find(q => q.id === l?.id);
  const R = { habia, quedan: disco?.n ?? 0, fotos: disco ? (await Al.fotosGuardadas(l.id)).size : 0 };
  R.bien = habia >= 2 && Se.L.includes(l) && R.quedan === habia && R.fotos === habia;
  return R;
};

window.probarVideo = async opciones => {
  const Se = Opitascopio.sesion, guardar = Se.guardarFoto, tomas = new Map();
  const { fichero, verdad, total } = await grabarVideo(opciones);
  Se.guardarFoto = (f, c, S) => {
    tomas.set(f.id, S.sim.video.currentTime);
    return guardar(f, c, S);
  };
  const t0 = performance.now();
  try {
    await Opitascopio.video.armar(fichero, opciones?.objetivo ?? 10);
  } finally {
    Se.guardarFoto = guardar;
  }
  const S = Se.S, R = { mb: +(fichero.size / 1e6).toFixed(1), tipo: fichero.type, dura: Math.round(total) };
  R.tardo = Math.round((performance.now() - t0) / 1000);
  R.pantalla = Opitascopio.app.E.actual;
  if (!S) return R;
  const en = t => verdad.reduce((a, b) => (Math.abs(b[0] - t) < Math.abs(a[0] - t) ? b : a));
  const por = {};
  for (const f of S.motor.fotos) (por[f.isla] ||= []).push([f.gx, f.gy, ...en(tomas.get(f.id)).slice(1)]);
  R.fotos = S.motor.fotos.length;
  R.fragmentos = Object.values(por).map(p => p.length);
  R.lugar = Object.values(por).filter(p => p.length > 2).map(p => apartadas(p));
  R.forma = S.motor.forma.map(v => +v.toFixed(3));
  return R;
};
