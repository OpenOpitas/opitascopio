// Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
// Pasa por el motor lo que vio una cámara real, sacado de un video con herramientas/cinta.py.
//   node src/pruebas/cinta.mjs mediciones/mi-cinta --empieza 40
// Antes de --empieza solo aprende la forma del lente, como en la pantalla «Preparar».
// El enfoque no se puede medir en un video de pantalla: se da siempre por bueno.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const NUCLEO = join(dirname(fileURLToPath(import.meta.url)), '..', 'nucleo');
for (const n of ['optica', 'nitidez', 'registro', 'lente', 'plan', 'detectores', 'foco', 'motor']) {
  vm.runInThisContext(readFileSync(join(NUCLEO, n + '.js'), 'utf8'), n + '.js');
}

const [carpeta, ...resto] = process.argv.slice(2);
if (!carpeta) throw new Error('Falta la carpeta de la cinta');
const empieza = +(resto[resto.indexOf('--empieza') + 1] ?? 0) || 0;
const { t: tiempos } = JSON.parse(readFileSync(join(carpeta, 'cinta.json'), 'utf8'));
const cinta = readFileSync(join(carpeta, 'cinta.bin'));
const N = 128, PESO = N * N * 3;

function leer(i) {
  const d = cinta.subarray(i * PESO, (i + 1) * PESO), g128 = new Float32Array(N * N), g64 = new Float32Array(4096);
  for (let k = 0; k < N * N; k++) g128[k] = 0.3 * d[k * 3] + 0.59 * d[k * 3 + 1] + 0.11 * d[k * 3 + 2];
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const q = y * 256 + x * 2;
      g64[y * 64 + x] = (g128[q] + g128[q + 1] + g128[q + N] + g128[q + N + 1]) / 4;
    }
  }
  return { g128, g64, rgb: Float32Array.from(d), parches: null };
}

const ajustes = { calmado: true, sinTemblor: true, seriados: null };
const motor = new Opitascopio.motor.Motor({ M: 40, upp: 0.5, capacidades: { enfoque: 'sistema' }, ajustes });
const enfocado = { listo: true, copiar: [], orden: null, fase: 'ok' };
motor.foco.evaluar = () => enfocado;
motor.f = enfocado;

let anterior = '', perdidos = 0, preguntas = 0, total = 0;
for (const [i, t] of tiempos.entries()) {
  const lec = leer(i);
  if (t < empieza) {
    motor.det.tejido(lec.rgb, 2);
    if (motor.lente.mirar(motor.det.aplanar(lec.g128, N), t)) motor.cambiarForma();
    continue;
  }
  const s = motor.procesar(lec, t), donde = `${Math.round(motor.pos.x)},${Math.round(motor.pos.y)}`;
  total++;
  if (motor.estado !== 'siguiendo') perdidos++;
  if (motor.pregunta) preguntas++;
  if (s.tomar) console.log(`${t.toFixed(1)}  foto ${s.tomar.id} en ${donde}, parecido ${s.tomar.conf.toFixed(2)}`);
  const estado = motor.estado + (motor.pregunta ? ', preguntando' : '');
  if (estado !== anterior) console.log(`${t.toFixed(1)}  ${estado} en ${donde}`);
  anterior = estado;
}
const parte = n => `${Math.round((n / total) * 100)} %`;
console.log(`\nPerdido ${parte(perdidos)} del tiempo, preguntando ${parte(preguntas)}, ${motor.fotos.length} fotos`);
console.log(`Forma del lente: ${motor.forma.map(v => v.toFixed(3)).join(', ')}`);
