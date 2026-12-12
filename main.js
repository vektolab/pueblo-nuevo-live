// Pueblo Nuevo Live — programa de escritorio
const { app, BrowserWindow, screen, shell, dialog, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

// ---------------- Monitor del proyector (se elige en Configuración) ----------------
const pantallaFile = () => path.join(app.getPath('userData'), 'pantalla.json');
function pantallaGuardada() { try { return JSON.parse(fs.readFileSync(pantallaFile(), 'utf8')).id ?? null; } catch (e) { return null; } }
function pantallasLista() {
  const primary = screen.getPrimaryDisplay();
  return screen.getAllDisplays().map((d, i) => ({ id: d.id, n: i + 1, principal: d.id === primary.id, interna: !!d.internal,
    ancho: d.size.width, alto: d.size.height, nombre: d.label || '' }));
}
// El monitor del proyector: el elegido (si está conectado); si no, el primero que no sea el principal
function pantallaProyector() {
  const all = screen.getAllDisplays(), primary = screen.getPrimaryDisplay();
  const elegida = pantallaGuardada();
  const d = (elegida != null && all.find(x => x.id === elegida)) || all.find(x => x.id !== primary.id) || null;
  return d;
}
ipcMain.handle('pn-pantallas', () => ({ lista: pantallasLista(), elegida: pantallaGuardada(), actual: (pantallaProyector() || {}).id ?? null }));
ipcMain.handle('pn-elegir-pantalla', (e, id) => {
  try { fs.writeFileSync(pantallaFile(), JSON.stringify({ id: id == null ? null : Number(id) })); } catch (err) { /* nada */ }
  placeProjector(true);
  return true;
});
// Muestra un número grande en cada monitor durante 2,5 segundos
ipcMain.handle('pn-identificar', () => {
  pantallasLista().forEach((p, i) => {
    const d = screen.getAllDisplays()[i]; const b = d.bounds;
    const w = new BrowserWindow({ x: b.x + Math.round(b.width / 2) - 160, y: b.y + Math.round(b.height / 2) - 160, width: 320, height: 320,
      frame: false, alwaysOnTop: true, skipTaskbar: true, focusable: false, resizable: false, backgroundColor: '#15181c', show: false });
    const html = '<body style="margin:0;height:100vh;display:grid;place-items:center;background:#15181c;color:#fff;font:700 170px Segoe UI,Arial">' + p.n +
      '<div style="position:fixed;bottom:18px;width:100%;text-align:center;font:600 20px Segoe UI,Arial;color:#9aa3ad">' + (p.principal ? 'Principal' : 'Monitor ' + p.n) + '</div></body>';
    w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    w.once('ready-to-show', () => w.showInactive());
    setTimeout(() => { if (!w.isDestroyed()) w.close(); }, 2500);
  });
  return true;
});

let mainWin = null;

function createMain() {
  mainWin = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 680,
    title: 'Pueblo Nuevo Live',
    backgroundColor: '#111317',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { spellcheck: true, autoplayPolicy: 'no-user-gesture-required', preload: path.join(__dirname, 'preload.js') }
  });
  mainWin.removeMenu();
  mainWin.maximize();
  mainWin.loadFile(path.join(__dirname, 'app', 'index.html'));
  // diccionario español para el corrector (en Windows usa el del sistema)
  try {
    const ses = mainWin.webContents.session;
    const disp = ses.availableSpellCheckerLanguages || [];
    const es = disp.filter(l => /^es/i.test(l));
    ses.setSpellCheckerLanguages(es.length ? es : ['es']);
  } catch (e) { /* si no hay diccionario, el programa usa el suyo */ }

  // La ventana del proyector se abre sola, a pantalla completa, en el segundo monitor
  mainWin.webContents.setWindowOpenHandler(({ frameName, url }) => {
    if (frameName === 'pnlive-proyector') {
      const ext = pantallaProyector();
      const b = (ext || screen.getPrimaryDisplay()).bounds;
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          x: b.x, y: b.y, width: ext ? b.width : 960, height: ext ? b.height : 540,
          fullscreen: !!ext, frame: !ext, autoHideMenuBar: true,
          backgroundColor: '#000000', title: 'Pueblo Nuevo Live — Proyector',
          webPreferences: { autoplayPolicy: 'no-user-gesture-required' },
          icon: path.join(__dirname, 'build', 'icon.png')
        }
      };
    }
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWin.on('closed', () => { mainWin = null; app.quit(); });
}

// Si se conecta o desconecta el proyector con el programa abierto, reubica la ventana
function placeProjector() {
  const proj = BrowserWindow.getAllWindows().find(w => w !== mainWin && w.getTitle().includes('Proyector'));
  if (!proj) return;
  const ext = pantallaProyector();
  if (ext) { proj.setFullScreen(false); proj.setBounds(ext.bounds); proj.setFullScreen(true); }
  else { proj.setFullScreen(false); proj.setBounds({ ...screen.getPrimaryDisplay().workArea, width: 960, height: 540 }); }
}

// ---------------- Actualizaciones automáticas del programa ----------------
// Busca versiones nuevas publicadas en GitHub (Releases), las baja en segundo plano
// y se instalan al reiniciar o al cerrar el programa. Nunca reinicia solo.
function avisar(msg) {
  if (!mainWin) return;
  mainWin.webContents.executeJavaScript('typeof toast === "function" && toast(' + JSON.stringify(msg) + ', "ok")').catch(() => {});
}
function iniciarActualizaciones() {
  if (!app.isPackaged) return; // solo en el programa instalado
  let autoUpdater;
  try { ({ autoUpdater } = require('electron-updater')); } catch (e) { return; }
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('update-available', info => avisar('Hay una versión nueva del programa (' + info.version + '). Se está descargando…'));
  autoUpdater.on('update-downloaded', info => {
    const proyectando = BrowserWindow.getAllWindows().length > 1;
    if (proyectando || !mainWin) { avisar('La versión ' + info.version + ' está lista: se instala sola cuando cierres el programa.'); return; }
    dialog.showMessageBox(mainWin, {
      type: 'info', title: 'Pueblo Nuevo Live',
      message: 'Hay una versión nueva lista (' + info.version + ').',
      detail: 'Podés reiniciar ahora para usarla, o se instala sola la próxima vez que cierres el programa.',
      buttons: ['Reiniciar ahora', 'Al cerrar el programa'], defaultId: 1, cancelId: 1
    }).then(r => { if (r.response === 0) autoUpdater.quitAndInstall(); }).catch(() => {});
  });
  autoUpdater.on('error', () => { /* sin internet o sin versión nueva: sigue funcionando igual */ });
  const buscar = () => autoUpdater.checkForUpdates().catch(() => {});
  setTimeout(buscar, 15000);                 // al abrir
  setInterval(buscar, 3 * 60 * 60 * 1000);   // y cada 3 horas
}

app.whenReady().then(() => {
  createMain();
  iniciarActualizaciones();
  screen.on('display-added', () => setTimeout(placeProjector, 800));
  screen.on('display-removed', () => setTimeout(placeProjector, 800));
});
app.on('window-all-closed', () => app.quit());
