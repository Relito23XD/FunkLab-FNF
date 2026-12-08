@echo off
setlocal
cd /d "%~dp0"
title Construir FunkLab para Windows
where node >nul 2>&1
if errorlevel 1 (
  echo Instala Node.js 22 LTS de 64 bits y vuelve a abrir este archivo.
  pause
  exit /b 1
)
echo Instalando herramientas de construccion...
call npm ci
if errorlevel 1 goto :error
echo Creando FunkLab.exe y ZIP portable...
set CSC_IDENTITY_AUTO_DISCOVERY=false
call npm run desktop:build
if errorlevel 1 goto :error
echo Listo. Extrae el ZIP de la carpeta release para ejecutar FunkLab.exe.
explorer "%cd%\release"
pause
exit /b 0
:error
echo No se pudo completar la construccion. Revisa el error de arriba y la conexion.
pause
exit /b 1
