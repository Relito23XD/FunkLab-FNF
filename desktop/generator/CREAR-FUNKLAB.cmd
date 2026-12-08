@echo off
setlocal
cd /d "%~dp0"
title Crear FunkLab para Windows
set NODE_OPTIONS=
if not exist "herramientas\node.exe" (
  echo Extrae TODO el ZIP antes de abrir este archivo.
  pause
  exit /b 1
)
echo FunkLab - Crear aplicacion independiente Windows x64
echo La primera vez se descarga el motor oficial. Necesitas Internet.
echo No requiere instalar Node ni permisos de administrador.
echo.
"herramientas\node.exe" "herramientas\crear-funklab.cjs"
set RESULT=%ERRORLEVEL%
echo.
pause
exit /b %RESULT%
