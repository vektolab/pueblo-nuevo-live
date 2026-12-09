@echo off
chcp 65001 >nul
title Pueblo Nuevo Live - Crear instalador
cd /d "%~dp0"
echo.
echo  ==========================================
echo    Pueblo Nuevo Live - Crear el instalador
echo  ==========================================
echo.
where npm >nul 2>nul
if errorlevel 1 (
  echo  Falta Node.js. Instalalo desde https://nodejs.org ^(version LTS^)
  echo  y despues volve a abrir este archivo.
  echo.
  start "" "https://nodejs.org"
  pause
  exit /b
)
echo  Paso 1 de 2: descargando lo necesario ^(necesita internet, una sola vez^)...
call npm install
if errorlevel 1 ( echo. & echo  Hubo un error al descargar. Revisa la conexion. & pause & exit /b )
echo.
echo  Paso 2 de 2: armando el instalador...
call npm run dist
if errorlevel 1 ( echo. & echo  Hubo un error al armar el instalador. & pause & exit /b )
echo.
echo  LISTO. El instalador esta en la carpeta "dist".
echo  Copialo a un pendrive e instalalo en la notebook de la iglesia ^(no necesita internet^).
start "" "%~dp0dist"
pause
