@echo off
rem Opitascopio, (c) 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
chcp 65001 >nul
title Opitascopio
cd /d "%~dp0"

if not exist "src\servir.mjs" (
  echo.
  echo  Primero descomprime el archivo: clic derecho sobre el .zip y "Extraer todo".
  echo  Despues abre "Iniciar prueba" desde la carpeta extraida.
  echo.
  pause
  exit /b 1
)

set "NODO=node\node.exe"
if not exist "%NODO%" set "NODO=node"
"%NODO%" --version >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Falta Node.js. Instalalo gratis desde https://nodejs.org y vuelve a abrir la prueba.
  echo.
  pause
  exit /b 1
)

"%NODO%" src\servir.mjs --telefono --abrir %*
echo.
pause
