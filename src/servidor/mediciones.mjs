// Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
// Recibe las mediciones que manda el teléfono y las guarda en este computador.
// También las entrega de vuelta, pero solo a este mismo equipo, para repetirlas sin el microscopio.
// Solo acepta a quien tenga el código que aparece en la terminal, y nunca reemplaza un archivo existente.
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes, timingSafeEqual } from 'node:crypto';

const MAX_ARCHIVO = 25e6;
const MAX_TOTAL = 1.5e9;
const RUTA = /^\/mediciones\/([a-z0-9-]{4,40})\/([a-z0-9-]{1,40}\.(?:json|jpg))$/;

/** Siempre el mismo en este equipo: si se cierra el programa y se vuelve a abrir, el teléfono sigue enviando. */
export function obtenerCodigo(carpeta) {
  const ruta = join(carpeta, 'codigo.txt');
  const guardado = existsSync(ruta) ? readFileSync(ruta, 'utf8').trim() : '';
  if (/^[0-9a-f]{10}$/.test(guardado)) return guardado;
  const nuevo = randomBytes(5).toString('hex');
  mkdirSync(carpeta, { recursive: true });
  writeFileSync(ruta, nuevo);
  return nuevo;
}

function coincide(recibido, esperado) {
  const a = Buffer.from(String(recibido ?? '')), b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function leerCuerpo(pedido, maximo) {
  const partes = [];
  let total = 0;
  for await (const p of pedido) {
    total += p.length;
    if (total > maximo) throw Object.assign(new Error('Archivo demasiado grande'), { estado: 413 });
    partes.push(p);
  }
  return Buffer.concat(partes);
}

/** ¿El pedido lo hizo una página de este mismo equipo? No basta la dirección de origen:
    un intermediario también se conecta desde aquí, pero lo delata su cabecera, y una página ajena
    podría apuntar su propio nombre a este equipo, pero entonces «host» trae ese nombre. */
export function esteEquipo(pedido) {
  const local = /^(::1|(::ffff:)?127\.)/.test(pedido.socket.remoteAddress ?? '');
  const nombrePropio = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(pedido.headers.host ?? '');
  return local && nombrePropio && !pedido.headers['x-forwarded-for'];
}

/** Una prueba de cámara terminada, o una sesión grabada de la app (aunque haya quedado a medias). */
export async function describir(carpeta, sesion) {
  const ruta = join(carpeta, sesion);
  const nombres = (await readdir(ruta).catch(() => [])).sort();
  const tipo = nombres.includes('sesion.json') ? 'sesion' : nombres.includes('resultado.json') ? 'medicion' : null;
  if (!tipo) return null;
  const { mtimeMs } = await stat(ruta);
  return {
    sesion,
    tipo,
    segundosSinNovedad: Math.round((Date.now() - mtimeMs) / 1000),
    imagenes: nombres.filter(n => n.endsWith('.jpg')),
    datos: nombres.filter(n => n.endsWith('.json')),
  };
}

/** GET /mediciones/ da la lista; GET /mediciones/<sesión>/<archivo> da un archivo. */
export function crearLector({ carpeta }) {
  return async function leer(pedido, respuesta, ruta) {
    if (pedido.method !== 'GET' || !ruta.startsWith('/mediciones/') || !esteEquipo(pedido)) return false;
    const partes = RUTA.exec(ruta);
    if (partes) {
      const [, sesion, archivo] = partes;
      const datos = await readFile(join(carpeta, sesion, archivo));
      respuesta.writeHead(200, { 'content-type': archivo.endsWith('.json') ? 'application/json' : 'image/jpeg' });
      respuesta.end(datos);
      return true;
    }
    if (ruta !== '/mediciones/') return false;
    const sesiones = await readdir(carpeta).catch(() => []);
    const lista = [];
    for (const sesion of sesiones.sort().reverse()) {
      const datos = await describir(carpeta, sesion);
      if (datos) lista.push(datos);
    }
    respuesta.writeHead(200, { 'content-type': 'application/json' });
    respuesta.end(JSON.stringify(lista));
    return true;
  };
}

export function crearReceptor({ carpeta, codigo, avisar = () => {} }) {
  let recibido = 0;
  /** Devuelve true si el pedido era una medición, aunque la haya rechazado. */
  return async function recibir(pedido, respuesta, ruta) {
    if (!ruta.startsWith('/mediciones/')) return false;
    const fin = (estado, texto) => {
      respuesta.writeHead(estado, { 'content-type': 'text/plain; charset=utf-8' });
      respuesta.end(texto);
      return true;
    };
    if (pedido.method !== 'POST') return fin(405, 'Solo se puede enviar');
    if (!coincide(pedido.headers['x-codigo'], codigo)) return fin(403, 'Código incorrecto');
    const partes = RUTA.exec(ruta);
    if (!partes) return fin(400, 'Nombre no válido');
    if (recibido > MAX_TOTAL) return fin(507, 'Se alcanzó el límite de esta sesión');
    const [, sesion, archivo] = partes;
    try {
      const datos = await leerCuerpo(pedido, MAX_ARCHIVO);
      const destino = join(carpeta, sesion);
      await mkdir(destino, { recursive: true });
      await writeFile(join(destino, archivo), datos, { flag: 'wx' });
      recibido += datos.length;
      avisar({ sesion, archivo, bytes: datos.length });
      return fin(201, 'Guardado');
    } catch (e) {
      if (e.code === 'EEXIST') return fin(200, 'Ya estaba'); // reintento tras un corte de Wi-Fi
      return fin(e.estado ?? 500, e.estado ? e.message : 'No se pudo guardar');
    }
  };
}
