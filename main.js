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

// ---------------- Leer texto de imágenes (para escribir letras desde fotos o videos) ----------------
// Usa el reconocimiento de texto que trae Windows 10/11 (Windows.Media.Ocr): funciona sin internet.
const OCR_PS1 = String.raw`param([string]$Lista)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation` + '`' + String.raw`1' })[0]
function Esperar($op, [Type]$tipo) { $t = $asTask.MakeGenericMethod($tipo).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }
$motor = $null
foreach ($l in @('es-AR', 'es-ES', 'es-MX', 'es-US', 'es')) {
  try { $lang = New-Object Windows.Globalization.Language $l; if ([Windows.Media.Ocr.OcrEngine]::IsLanguageSupported($lang)) { $motor = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang); break } } catch { }
}
if (-not $motor) { $motor = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }
if (-not $motor) { Write-Output '{"error":"Windows no tiene instalado el reconocimiento de texto en español"}'; exit }
$salida = New-Object System.Collections.ArrayList
foreach ($ruta in (Get-Content -LiteralPath $Lista -Encoding UTF8)) {
  if (-not $ruta) { continue }
  try {
    $f = Esperar ([Windows.Storage.StorageFile]::GetFileFromPathAsync($ruta)) ([Windows.Storage.StorageFile])
    $s = Esperar ($f.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
    $d = Esperar ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($s)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $b = Esperar ($d.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $r = Esperar ($motor.RecognizeAsync($b)) ([Windows.Media.Ocr.OcrResult])
    $lineas = New-Object System.Collections.ArrayList
    foreach ($ln in $r.Lines) {
      $x1 = 1e9; $y1 = 1e9; $x2 = 0; $y2 = 0
      foreach ($w in $ln.Words) { $q = $w.BoundingRect; if ($q.X -lt $x1) { $x1 = $q.X }; if ($q.Y -lt $y1) { $y1 = $q.Y }; if ($q.X + $q.Width -gt $x2) { $x2 = $q.X + $q.Width }; if ($q.Y + $q.Height -gt $y2) { $y2 = $q.Y + $q.Height } }
      [void]$lineas.Add([ordered]@{ t = $ln.Text; x = [int]$x1; y = [int]$y1; w = [int]($x2 - $x1); h = [int]($y2 - $y1) })
    }
    [void]$salida.Add([ordered]@{ ancho = [int]$d.PixelWidth; alto = [int]$d.PixelHeight; lineas = @($lineas) })
    $s.Dispose()
  } catch { [void]$salida.Add([ordered]@{ error = $_.Exception.Message; lineas = @() }) }
}
ConvertTo-Json -InputObject @($salida) -Depth 6 -Compress
`;
ipcMain.handle('pn-leer-texto', async (e, imagenes) => {
  if (process.platform !== 'win32') return { error: 'El reconocimiento de texto necesita Windows 10 u 11' };
  const os = require('os'); const { execFile } = require('child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-ocr-'));
  try {
    const rutas = (imagenes || []).map((u, i) => {
      const p = path.join(dir, 'img' + String(i).padStart(3, '0') + '.png');
      fs.writeFileSync(p, Buffer.from(String(u).replace(/^data:[^,]*,/, ''), 'base64'));
      return p;
    });
    const lista = path.join(dir, 'lista.txt'); fs.writeFileSync(lista, '\ufeff' + rutas.join('\r\n'), 'utf8');
    const ps1 = path.join(dir, 'ocr.ps1'); fs.writeFileSync(ps1, '\ufeff' + OCR_PS1, 'utf8');
    const ps = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const out = await new Promise((ok, mal) => execFile(ps, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', ps1, '-Lista', lista],
      { windowsHide: true, maxBuffer: 64 * 1024 * 1024, timeout: 10 * 60 * 1000, encoding: 'utf8' }, (err, so, se) => err && !so ? mal(new Error(String(se || err.message).slice(0, 300))) : ok(so)));
    const txt = String(out).replace(/^\ufeff/, '').trim();
    const d = JSON.parse(txt.slice(txt.search(/[[{]/)));
    if (d && d.error) return { error: d.error };
    return Array.isArray(d) ? d : [d];
  } catch (err) {
    return { error: 'No se pudo leer el texto (' + err.message + ')' };
  } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e2) { /* nada */ } }
});

let mainWin = null;

function createMain() {
  mainWin = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 400,   // la ventana se puede achicar casi sin límite
    minHeight: 300,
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
