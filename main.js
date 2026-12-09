// Pueblo Nuevo Live — programa de escritorio
const { app, BrowserWindow, screen, shell } = require('electron');
const path = require('path');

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
      const primary = screen.getPrimaryDisplay();
      const ext = screen.getAllDisplays().find(d => d.id !== primary.id);
      const b = (ext || primary).bounds;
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
  const proj = BrowserWindow.getAllWindows().find(w => w !== mainWin);
  if (!proj) return;
  const primary = screen.getPrimaryDisplay();
  const ext = screen.getAllDisplays().find(d => d.id !== primary.id);
  if (ext) { proj.setFullScreen(false); proj.setBounds(ext.bounds); proj.setFullScreen(true); }
}

app.whenReady().then(() => {
  createMain();
  screen.on('display-added', () => setTimeout(placeProjector, 800));
  screen.on('display-removed', () => setTimeout(placeProjector, 800));
});
app.on('window-all-closed', () => app.quit());
