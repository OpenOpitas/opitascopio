// Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
// El mismo código QR de la app (app/qr.js), para la página con las instrucciones.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const mundo = vm.createContext({ Opitascopio: {}, TextEncoder });
vm.runInContext(readFileSync(new URL('../app/qr.js', import.meta.url), 'utf8'), mundo);
export const { correccion, formato, crearQR, qrEnSvg } = mundo.Opitascopio.qr;
