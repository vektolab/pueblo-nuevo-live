# Pueblo Nuevo Live

Programa para proyectar canciones, la Biblia, imágenes y videos en la iglesia.
Funciona sin internet; con internet comparte las canciones entre todas las iglesias y se actualiza solo.

## Descargar

Andá a **Releases** (a la derecha) y bajá `Instalar-Pueblo-Nuevo-Live-X.X.X.exe`. Una vez instalado, se actualiza solo.

## Sacar una versión nueva

**Solo subí los archivos que cambiaste** (por ejemplo `app/index.html`) con *Add file › Upload files* o editándolos acá, y tocá **Commit changes**.

En unos minutos GitHub arma solo la versión siguiente (1.7.2, 1.7.3…), la publica en **Releases** y **todos los programas instalados se actualizan solos** la próxima vez que tengan internet (preguntan si reiniciar ahora o al cerrar).

- Se arma versión nueva cuando cambia algo en `app/`, `main.js`, `preload.js`, `build/` o `package.json`. Cambiar este README, los .txt o la carpeta `recursos/` no publica nada.

## Fondos, avisos y Biblias para todos

Subilos a la carpeta `recursos/` (Add file › Upload files › Commit). Los programas los bajan solos cuando tienen internet. Detalles en `recursos/_LEEME.md`.
- Para saltar a un número más grande (por ejemplo `2.0.0`), cambiá `"version"` en `package.json`.
- El avance se ve en la pestaña **Actions** (tilde verde = publicada).

## Estructura

- `app/` — el programa (`index.html`, `extras.js` con avisos/fondos/lectura de letras, `tutorial.js` con el tutorial interactivo, la Biblia RVR1960, `iglesia.js` con la dirección de la central y del repositorio)
- `recursos/` — **fondos, avisos, Biblias y canciones** que les llegan solos a todos los programas (ver `recursos/_LEEME.md`). Subir archivos acá **no** arma una versión nueva.
- `main.js`, `preload.js` — la parte de escritorio (Electron)
- `SERVIDOR - servidor-canciones.gs` — código de la central (planilla de Google). **No subas tu clave real**: en GitHub dejá `CAMBIAR-ESTA-CLAVE`.
- `.github/workflows/instalador.yml` — arma el instalador y publica la versión en la nube.
