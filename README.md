# Pueblo Nuevo Live

Programa para proyectar canciones, la Biblia, imágenes y videos en la iglesia.
Funciona sin internet; con internet comparte las canciones entre todas las iglesias.

## Descargar

Andá a **Releases** (a la derecha) y bajá `Instalar Pueblo Nuevo Live X.X.X.exe`.

## Sacar una versión nueva (para el encargado)

1. Cambiá el número en `package.json` → `"version": "1.8.0"`.
2. Subí los cambios.
3. **Releases › Draft a new release** › etiqueta `v1.8.0` (tiene que coincidir) › **Publish release**.
4. En unos 5–10 minutos el instalador aparece solo en esa versión (lo arma GitHub en la pestaña **Actions**).

## Estructura

- `app/` — el programa (`index.html`, la Biblia RVR1960, `iglesia.js` con la dirección de la central)
- `main.js`, `preload.js` — la parte de escritorio (Electron)
- `SERVIDOR - servidor-canciones.gs` — código de la central (planilla de Google). **No subas tu clave real**: en GitHub dejá `CAMBIAR-ESTA-CLAVE`.
- `.github/workflows/instalador.yml` — arma el instalador en la nube.
