#!/bin/bash
# Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
cd "$(dirname "$0")" || exit 1

NODO="$(command -v node)"
for ruta in /opt/homebrew/bin/node /usr/local/bin/node; do
  [ -z "$NODO" ] && [ -x "$ruta" ] && NODO="$ruta"
done

if [ -z "$NODO" ]; then
  echo
  echo "Falta Node.js. Instálalo gratis desde https://nodejs.org y vuelve a abrir la prueba."
  echo
  read -r -p "Pulsa Enter para cerrar."
  exit 1
fi

"$NODO" src/servir.mjs --telefono --abrir
read -r -p "Pulsa Enter para cerrar."
