/**
 * Pueblo Nuevo Live — servidor de canciones compartidas
 * Va pegado en Apps Script de una planilla de Google (Extensiones > Apps Script).
 *
 * 1) No hace falta tocar nada de este código.
 * 2) Implementar > Nueva implementación > Aplicación web
 *    Ejecutar como: Yo   ·   Quién tiene acceso: Cualquier persona
 * 3) Copiá la dirección que termina en /exec y pegala en el programa:
 *    Configuración > Canciones compartidas.
 * 4) En tu programa poné la clave que quieras en "Clave de administrador" y tocá "Probar".
 *    La primera clave que llega queda guardada como la del encargado (hacelo vos antes de
 *    repartir la dirección). Para cambiarla después: acá en Apps Script, engranaje
 *    "Configuración del proyecto" > Propiedades de la secuencia de comandos > CLAVE.
 *
 * Versión 1.9: guarda en Google Drive (carpeta "Pueblo Nuevo Live - Recursos") los fondos, avisos y
 * Biblias que sube el encargado. La primera vez Google pide permiso para usar Drive: aceptalo.
 *
 * Versión 2.0: cada canción guarda su "extra" (categoría Enganches, versión de otra canción y zona).
 * Las correcciones de una canción publicada llegan a Recibidas aunque la letra se parezca.
 * Las iglesias también mandan sus fondos, avisos y Biblias (hoja "RecursosRecibidos"): el encargado los aprueba.
 * Lo que el encargado rechaza se borra también de la computadora de quien lo mandó (manda la central).
 *
 * Si ya lo tenías instalado: pegá este código nuevo encima, guardá, y en
 * Implementar > Gestionar implementaciones > lápiz > Versión: "Nueva versión" > Implementar.
 * (Así la dirección /exec no cambia.)
 */
// Opcional: si preferís dejar la clave escrita acá, cambiá el texto. Si no, se guarda sola (ver paso 4).
const CLAVE = 'CAMBIAR-ESTA-CLAVE';

// Si el script está creado aparte (no desde la planilla), poné acá el código de la planilla
// (la parte de la dirección entre /d/ y /edit). Si lo creaste desde Extensiones > Apps Script, dejalo vacío.
const PLANILLA_ID = '';

const HOJA_PUB = 'Publicadas';
const HOJA_REC = 'Recibidas';
const CAB_PUB = ['id', 'titulo', 'cantante', 'letra', 'actualizada', 'borrada', 'extra'];
const CAB_REC = ['pid', 'id', 'titulo', 'cantante', 'letra', 'enviadaPor', 'fecha', 'estado', 'extra'];
const HOJA_AVI = 'Avisos';
const CAB_AVI = ['id', 'titulo', 'texto', 'fecha', 'importante', 'borrado'];
const HOJA_AJU = 'Ajustes';
const CAB_AJU = ['clave', 'valor'];
// Fondos, avisos y Biblias que el encargado sube desde el programa (los archivos quedan en Google Drive)
const HOJA_RCS = 'Recursos';
const CAB_RCS = ['id', 'tipo', 'nombre', 'categoria', 'archivo', 'mime', 'tamano', 'fecha', 'borrado', 'extra'];
// fondos, avisos y Biblias que mandan las iglesias: esperan que el encargado los apruebe
const HOJA_RRC = 'RecursosRecibidos';
const CAB_RRC = ['id', 'tipo', 'nombre', 'categoria', 'archivo', 'mime', 'tamano', 'fecha', 'enviadoPor', 'estado', 'extra'];

function hoja_(nombre, cab) {
  const ss = PLANILLA_ID ? SpreadsheetApp.openById(PLANILLA_ID) : SpreadsheetApp.getActiveSpreadsheet();
  let h = ss.getSheetByName(nombre);
  if (!h) { h = ss.insertSheet(nombre); h.appendRow(cab); h.setFrozenRows(1); }
  else if (h.getLastColumn() < cab.length && h.getLastRow() >= 1) h.getRange(1, 1, 1, cab.length).setValues([cab]); // columnas nuevas
  return h;
}
function filas_(h) { const v = h.getDataRange().getValues(); v.shift(); return v; }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function claveGuardada_() {
  if (CLAVE && CLAVE !== 'CAMBIAR-ESTA-CLAVE') return CLAVE;
  return PropertiesService.getScriptProperties().getProperty('CLAVE') || '';
}
function esAdmin_(c) { const k = claveGuardada_(); return !!k && String(c || '') === k; }
// la primera clave que llega (desde "Probar" en el programa del encargado) queda guardada
function reclamar_(c) {
  c = String(c || '').trim();
  if (c.length < 4 || claveGuardada_()) return false;
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    if (claveGuardada_()) return false;
    PropertiesService.getScriptProperties().setProperty('CLAVE', c);
    return true;
  } finally { lock.releaseLock(); }
}
function txt_(x, n) {
  let s = String(x == null ? '' : x).slice(0, n);
  if (/^[=+\-@]/.test(s)) s = "'" + s; // que la planilla no lo tome como fórmula
  return s;
}
function buscar_(h, col, valor) {
  if (!valor) return -1;
  const v = h.getRange(1, col, h.getLastRow(), 1).getValues();
  for (let i = 1; i < v.length; i++) if (String(v[i][0]) === String(valor)) return i + 1;
  return -1;
}
// "huella" de una letra: sin [Coro], tildes ni signos. Misma huella = copia idéntica.
function huella_(t) {
  return String(t || '').replace(/^\s*\[[^\]\n]*\]\s*$/gm, ' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}
// huellas de lo que ya está en la central (publicadas, recibidas y guardadas)
function huellasCentral_() {
  const set = new Set();
  leerPublicadas_().forEach(p => { if (!p.deleted) set.add(huella_(p.text)); });
  leerRecibidas_().forEach(r => { if (r.state === 'pendiente' || r.state === 'guardada' || r.state === 'publicada') set.add(huella_(r.text)); });
  set.delete('');
  return set;
}
// datos de más de una canción: categoría (Enganches), de qué canción es versión y de qué zona
function extraDe_(c) {
  const e = {}; if (c && c.cat) e.cat = String(c.cat).slice(0, 60); if (c && c.versionDe) e.versionDe = String(c.versionDe).slice(0, 80); if (c && c.zona) e.zona = String(c.zona).slice(0, 80); if (c && c.vtipo) e.vtipo = String(c.vtipo).slice(0, 20);
  return Object.keys(e).length ? JSON.stringify(e) : '';
}
function leerExtra_(v) { try { const e = JSON.parse(v || '{}'); return e && typeof e === 'object' ? e : {}; } catch (x) { return {}; } }
function conExtra_(o, v) { const e = leerExtra_(v); if (e.cat) o.cat = e.cat; if (e.versionDe) o.versionDe = e.versionDe; if (e.zona) o.zona = e.zona; if (e.vtipo) o.vtipo = e.vtipo; if (e.reemplazo) o.reemplazo = e.reemplazo; if (e.decidida) o.decidida = e.decidida; return o; }
function filaPub_(c, ahora) { return [txt_(c.id, 80), txt_(c.title, 200), txt_(c.artist, 200), txt_(c.text, 20000), ahora, false, extraDe_(c)]; }
// ---------- ajustes guardados en la hoja "Ajustes" ----------
function ajuste_(k) { const h = hoja_(HOJA_AJU, CAB_AJU); const f = buscar_(h, 1, k); return f > 0 ? h.getRange(f, 2).getValue() : ''; }
function ponerAjuste_(k, v) { const h = hoja_(HOJA_AJU, CAB_AJU); const f = buscar_(h, 1, k); if (f > 0) h.getRange(f, 2).setValue(v); else h.appendRow([k, v]); }
function autoPublicar_() { const v = ajuste_('autoPublicar'); return v === true || v === 'si' || v === 'true'; }
function leerDict_() { try { const v = JSON.parse(ajuste_('diccionario') || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
// publica directo (cuando el encargado activó "Publicar solas las canciones que llegan")
function publicarDirecto_(c) {
  const h = hoja_(HOJA_PUB, CAB_PUB); const id = String(c.id || Utilities.getUuid());
  const fila = filaPub_(Object.assign({}, c, { id: id }), Date.now());
  const f = buscar_(h, 1, id);
  if (f > 0) h.getRange(f, 1, 1, fila.length).setValues([fila]); else h.appendRow(fila);
}
// ---------- archivos en Google Drive ----------
function carpeta_(sub) {
  const pr = PropertiesService.getScriptProperties();
  let f = null; const id = pr.getProperty('CARPETA');
  if (id) { try { f = DriveApp.getFolderById(id); } catch (e) { f = null; } }
  if (!f) { f = DriveApp.createFolder('Pueblo Nuevo Live - Recursos'); pr.setProperty('CARPETA', f.getId()); }
  if (!sub) return f;
  const it = f.getFoldersByName(sub); return it.hasNext() ? it.next() : f.createFolder(sub);
}
function leerRecursos_() {
  return filas_(hoja_(HOJA_RCS, CAB_RCS)).filter(r => r[0] !== '').map(r => {
    let ex = {}; try { ex = JSON.parse(r[9] || '{}'); } catch (e) { ex = {}; }
    return { id: String(r[0]), tipo: String(r[1]), nombre: String(r[2]), cat: String(r[3]), partes: r[4] ? String(r[4]).split(',').length : 0,
      mime: String(r[5]), tam: +r[6] || 0, fecha: +r[7] || 0, borrado: r[8] === true || r[8] === 'si', extra: ex };
  });
}
function leerRecursosRecibidos_() {
  return filas_(hoja_(HOJA_RRC, CAB_RRC)).filter(r => r[0] !== '' && String(r[9]) === 'pendiente').map(r => {
    const ex = leerExtra_(r[10]);
    return { id: String(r[0]), tipo: String(r[1]), nombre: String(r[2]), cat: String(r[3]), partes: r[4] ? String(r[4]).split(',').length : 0,
      mime: String(r[5]), tam: +r[6] || 0, fecha: +r[7] || 0, sender: String(r[8]), extra: ex };
  });
}
function estado_(pid, est, reemplazo) {
  const h = hoja_(HOJA_REC, CAB_REC); const f = buscar_(h, 1, pid);
  if (f < 0) return;
  h.getRange(f, 8).setValue(est);
  if (est === 'rechazada' || est === 'eliminada') { // se anota cuándo se decidió y qué canción la reemplaza (para las computadoras de los hermanos)
    const e = leerExtra_(h.getRange(f, 9).getValue()); e.decidida = Date.now(); if (reemplazo) e.reemplazo = String(reemplazo).slice(0, 80); else delete e.reemplazo;
    h.getRange(f, 9).setValue(JSON.stringify(e));
  }
}
// decisiones del encargado que tienen que cumplir todos los programas: canciones rechazadas (y por cuál se reemplazan)
function decisiones_() {
  const ult = new Map();
  filas_(hoja_(HOJA_REC, CAB_REC)).forEach(r => {
    if (r[0] === '' || !r[1]) return; const id = String(r[1]), e = leerExtra_(r[8]);
    const cuando = Math.max(+r[6] || 0, +e.decidida || 0); const prev = ult.get(id);
    if (!prev || cuando >= prev.cuando) ult.set(id, { cuando, estado: String(r[7]), e });
  });
  const out = [];
  ult.forEach((v, id) => { if ((v.estado === 'rechazada' || v.estado === 'eliminada') && v.e.decidida) out.push({ id: id, reemplazo: v.e.reemplazo || '', f: +v.e.decidida }); });
  return out;
}
// huella de la letra -> canción publicada (para avisar al que manda una copia exacta)
function huellasPublicadas_() { const m = new Map(); leerPublicadas_().forEach(p => { if (!p.deleted) { const h = huella_(p.text); if (h.length >= 12 && !m.has(h)) m.set(h, p.id); } }); return m; }

function leerAvisos_(todos) {
  return filas_(hoja_(HOJA_AVI, CAB_AVI)).filter(r => r[0] !== '' && (todos || !(r[5] === true || r[5] === 'si')))
    .map(r => ({ id: String(r[0]), title: String(r[1]), text: String(r[2]), date: +r[3] || 0, important: r[4] === true || r[4] === 'si', deleted: r[5] === true || r[5] === 'si' }));
}
function leerEstilo_() {
  const h = hoja_(HOJA_AJU, CAB_AJU); const f = buscar_(h, 1, 'estilo');
  if (f < 0) return null;
  try { return JSON.parse(h.getRange(f, 2).getValue()); } catch (e) { return null; }
}
function leerRecibidas_() {
  return filas_(hoja_(HOJA_REC, CAB_REC)).filter(r => r[0] !== '' && r[7] !== 'eliminada')
    .map(r => conExtra_({ pid: String(r[0]), id: String(r[1]), title: String(r[2]), artist: String(r[3]), text: String(r[4]), sender: String(r[5]), date: +r[6], state: String(r[7]) }, r[8]));
}
function leerPublicadas_() {
  return filas_(hoja_(HOJA_PUB, CAB_PUB)).filter(r => r[0] !== '')
    .map(r => conExtra_({ id: String(r[0]), title: String(r[1]), artist: String(r[2]), text: String(r[3]), updated: +r[4] || 0, deleted: r[5] === true || r[5] === 'si' }, r[6]));
}
function guardarRecibida_(pid, s, estado, sender) {
  const h = hoja_(HOJA_REC, CAB_REC); const f = buscar_(h, 1, pid);
  if (f > 0) {
    h.getRange(f, 2, 1, 4).setValues([[txt_(s.id, 80), txt_(s.title, 200), txt_(s.artist, 200), txt_(s.text, 20000)]]);
    h.getRange(f, 8, 1, 2).setValues([[estado, extraDe_(s)]]);
  } else h.appendRow([txt_(pid, 80), txt_(s.id, 80), txt_(s.title, 200), txt_(s.artist, 200), txt_(s.text, 20000), txt_(sender || 'Encargado', 100), Date.now(), estado, extraDe_(s)]);
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  const accion = p.accion || 'canciones';
  if (accion === 'ping') { const nueva = reclamar_(p.clave); return json_({ ok: true, admin: esAdmin_(p.clave), nueva: nueva }); }
  if (accion === 'recibidas') {
    if (!esAdmin_(p.clave)) return json_({ error: 'Clave incorrecta' });
    return json_({ recibidas: leerRecibidas_().filter(r => r.state === 'pendiente') });
  }
  if (accion === 'admin') {
    if (!esAdmin_(p.clave)) return json_({ error: 'Clave incorrecta' });
    return json_({ recibidas: leerRecibidas_(), publicadas: leerPublicadas_(), avisos: leerAvisos_(false), estilo: leerEstilo_(), autoPublicar: autoPublicar_(), dict: leerDict_() });
  }
  if (accion === 'recursos') return json_({ recursos: leerRecursos_() });
  if (accion === 'recursosRecibidos') { if (!esAdmin_(p.clave)) return json_({ error: 'Clave incorrecta' }); return json_({ recibidos: leerRecursosRecibidos_() }); }
  if (accion === 'archivoRecibido') { // para que el encargado vea lo que mandaron antes de aprobarlo
    if (!esAdmin_(p.clave)) return json_({ error: 'Clave incorrecta' });
    const h = hoja_(HOJA_RRC, CAB_RRC); const f = buscar_(h, 1, p.id); if (f < 0) return json_({ error: 'No existe' });
    const ids = String(h.getRange(f, 5).getValue() || '').split(',').filter(String); const n = +p.n || 0;
    if (n < 0 || n >= ids.length) return json_({ error: 'Parte inexistente' });
    return json_({ datos: DriveApp.getFileById(ids[n]).getBlob().getDataAsString(), partes: ids.length, mime: String(h.getRange(f, 6).getValue()) });
  }
  if (accion === 'archivo') { // un pedazo del archivo, en texto base64 (los programas lo bajan de a partes)
    const h = hoja_(HOJA_RCS, CAB_RCS); const f = buscar_(h, 1, p.id);
    if (f < 0) return json_({ error: 'No existe' });
    const ids = String(h.getRange(f, 5).getValue() || '').split(',').filter(String);
    const n = +p.n || 0; if (n < 0 || n >= ids.length) return json_({ error: 'Parte inexistente' });
    return json_({ datos: DriveApp.getFileById(ids[n]).getBlob().getDataAsString(), partes: ids.length, mime: String(h.getRange(f, 6).getValue()) });
  }
  return json_({ app: 'Pueblo Nuevo Live', songs: leerPublicadas_(), avisos: leerAvisos_(false), estilo: leerEstilo_(), dict: leerDict_(), decisiones: decisiones_() });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const d = JSON.parse(e.postData.contents || '{}');
    const s = d.song || {};

    if (d.accion === 'enviar') {
      if (!String(s.title || '').trim() || !String(s.text || '').trim()) return json_({ error: 'Falta el título o la letra' });
      const h = hoja_(HOJA_REC, CAB_REC);
      if (d.pid && buscar_(h, 1, d.pid) > 0) return json_({ ok: true, repetida: true });
      const corrige = buscar_(hoja_(HOJA_PUB, CAB_PUB), 1, s.id) > 0; // corrección de una publicada: siempre la revisa el encargado
      const hu = huella_(s.text);
      if (!corrige && hu.length >= 12) {
        const igual = huellasPublicadas_().get(hu);
        if (igual && igual !== String(s.id)) return json_({ ok: true, repetidas: 1, iguales: [{ id: String(s.id), igualA: igual }] }); // copia exacta de una publicada: el programa usa la de la central
        if (huellasCentral_().has(hu)) return json_({ ok: true, repetidas: 1 }); // ya está con la misma letra
      }
      const auto = autoPublicar_() && !corrige && !s.versionDe;
      h.appendRow([txt_(d.pid || Utilities.getUuid(), 80), txt_(s.id, 80), txt_(s.title, 200), txt_(s.artist, 200),
        txt_(s.text, 20000), txt_(d.sender || 'Sin nombre', 100), Date.now(), auto ? 'publicada' : 'pendiente', extraDe_(s)]);
      if (auto) publicarDirecto_(s);
      return json_({ ok: true, publicada: auto });
    }

    if (d.accion === 'enviarLote') { // muchas canciones juntas (por ejemplo, traídas de EasyWorship)
      const h = hoja_(HOJA_REC, CAB_REC);
      const ya = new Set(h.getRange(1, 1, Math.max(1, h.getLastRow()), 1).getValues().map(r => String(r[0])));
      const huellas = huellasCentral_(), auto = autoPublicar_();
      const hpub = huellasPublicadas_(), iguales = [];
      const hp = hoja_(HOJA_PUB, CAB_PUB); const pubIds = new Set(hp.getRange(1, 1, Math.max(1, hp.getLastRow()), 1).getValues().map(r => String(r[0])));
      const nuevas = []; let repetidas = 0;
      for (const it of (d.items || []).slice(0, 200)) {
        const c = it.song || {};
        if (!String(c.title || '').trim() || !String(c.text || '').trim() || ya.has(String(it.pid))) continue;
        const corrige = pubIds.has(String(c.id));
        const hu = huella_(c.text);
        if (!corrige && hu.length >= 12 && huellas.has(hu)) { repetidas++; const ig = hpub.get(hu); if (ig && ig !== String(c.id)) iguales.push({ id: String(c.id), igualA: ig }); continue; } // copia idéntica: no se repite
        huellas.add(hu);
        ya.add(String(it.pid));
        const pub = auto && !corrige && !c.versionDe;
        nuevas.push([txt_(it.pid, 80), txt_(c.id, 80), txt_(c.title, 200), txt_(c.artist, 200), txt_(c.text, 20000), txt_(it.sender || d.sender || 'Sin nombre', 100), Date.now(), pub ? 'publicada' : 'pendiente', extraDe_(c)]);
        if (pub) publicarDirecto_(c);
      }
      if (nuevas.length) h.getRange(h.getLastRow() + 1, 1, nuevas.length, 9).setValues(nuevas);
      return json_({ ok: true, n: nuevas.length, repetidas: repetidas, iguales: iguales });
    }

    if (d.accion === 'sugerirParte') { // un pedazo de un fondo, aviso o Biblia que manda una iglesia
      const datos = String(d.datos || ''); if (datos.length > 4300000) return json_({ error: 'Parte muy grande' });
      const f = carpeta_('recibidos').createFile(String(d.upId || 'x').slice(0, 40) + '.' + (+d.n || 0) + '.b64', datos, MimeType.PLAIN_TEXT);
      return json_({ ok: true, id: f.getId() });
    }
    if (d.accion === 'sugerirRecurso') {
      const r = d.recurso || {}; const tipos = ['fondo', 'aviso', 'biblia'];
      if (tipos.indexOf(String(r.tipo)) < 0) return json_({ error: 'Tipo desconocido' });
      if ((+r.tam || 0) > 60 * 1024 * 1024 || (r.partes || []).length > 25) return json_({ error: 'Archivo muy grande' });
      const h = hoja_(HOJA_RRC, CAB_RRC); const origen = String((r.extra || {}).origenId || '');
      if (origen) { const ya = filas_(h).some(x => leerExtra_(x[10]).origenId === origen); if (ya) return json_({ ok: true, repetido: true }); }
      const id = Utilities.getUuid();
      h.appendRow([id, txt_(r.tipo, 20), txt_(r.nombre, 200), txt_(r.cat || '', 100), (r.partes || []).join(','), txt_(r.mime || '', 100), +r.tam || 0, Date.now(), txt_(d.sender || 'Sin nombre', 100), 'pendiente', JSON.stringify(r.extra || {}).slice(0, 40000)]);
      return json_({ ok: true, id: id });
    }

    if (!esAdmin_(d.clave)) return json_({ error: 'Clave incorrecta' });

    if (d.accion === 'aprobarRecurso' || d.accion === 'rechazarRecurso') {
      const h = hoja_(HOJA_RRC, CAB_RRC); const f = buscar_(h, 1, d.id); if (f < 0) return json_({ error: 'No existe' });
      const r = h.getRange(f, 1, 1, CAB_RRC.length).getValues()[0];
      if (d.accion === 'rechazarRecurso') {
        String(r[4] || '').split(',').filter(String).forEach(fid => { try { DriveApp.getFileById(fid).setTrashed(true); } catch (e) { } });
        h.getRange(f, 10).setValue('rechazada'); return json_({ ok: true });
      }
      const ex = leerExtra_(r[10]); delete ex.thumb;
      hoja_(HOJA_RCS, CAB_RCS).appendRow([String(r[0]), r[1], txt_(d.nombre || r[2], 200), txt_(d.cat != null ? d.cat : r[3], 100), r[4], r[5], r[6], Date.now(), false, JSON.stringify(ex).slice(0, 20000)]);
      h.getRange(f, 10).setValue('publicada'); return json_({ ok: true, id: String(r[0]) });
    }

    if (d.accion === 'subirParte') { // un pedazo de un archivo (texto base64) que sube el encargado
      const f = carpeta_('partes').createFile(String(d.upId || 'x') + '.' + (+d.n || 0) + '.b64', String(d.datos || ''), MimeType.PLAIN_TEXT);
      return json_({ ok: true, id: f.getId() });
    }
    if (d.accion === 'recurso') { // agrega o cambia un fondo, aviso o Biblia
      const r = d.recurso || {}; const h = hoja_(HOJA_RCS, CAB_RCS);
      const id = String(r.id || Utilities.getUuid()); const f = buscar_(h, 1, id);
      const archivo = r.partes ? r.partes.join(',') : (f > 0 ? h.getRange(f, 5).getValue() : '');
      const fila = [txt_(id, 80), txt_(r.tipo, 20), txt_(r.nombre, 200), txt_(r.cat || '', 100), archivo, txt_(r.mime || '', 100), +r.tam || 0, Date.now(), false, JSON.stringify(r.extra || {}).slice(0, 20000)];
      if (f > 0) h.getRange(f, 1, 1, fila.length).setValues([fila]); else h.appendRow(fila);
      return json_({ ok: true, id: id });
    }
    if (d.accion === 'borrarRecurso') {
      const h = hoja_(HOJA_RCS, CAB_RCS); const f = buscar_(h, 1, d.id);
      if (f > 0) {
        String(h.getRange(f, 5).getValue() || '').split(',').filter(String).forEach(fid => { try { DriveApp.getFileById(fid).setTrashed(true); } catch (e) { } });
        h.getRange(f, 5).setValue(''); h.getRange(f, 8).setValue(Date.now()); h.getRange(f, 9).setValue(true);
      }
      return json_({ ok: true });
    }
    if (d.accion === 'ajuste') { if (d.k === 'autoPublicar') ponerAjuste_('autoPublicar', d.v ? 'si' : 'no'); return json_({ ok: true }); }
    if (d.accion === 'diccionario') { ponerAjuste_('diccionario', JSON.stringify((d.lista || []).slice(0, 20000))); return json_({ ok: true }); }

    if (d.accion === 'publicarLote') {
      const hp = hoja_(HOJA_PUB, CAB_PUB), hr = hoja_(HOJA_REC, CAB_REC);
      const idsP = hp.getRange(1, 1, Math.max(1, hp.getLastRow()), 1).getValues().map(r => String(r[0]));
      const idsR = hr.getRange(1, 1, Math.max(1, hr.getLastRow()), 1).getValues().map(r => String(r[0]));
      const ahora = Date.now(), nuevas = [], hechas = [];
      for (const it of (d.items || []).slice(0, 200)) {
        const c = it.song || {}; if (!c.id || !String(c.title || '').trim()) continue;
        const fila = filaPub_(c, ahora);
        const f = idsP.indexOf(String(c.id));
        if (f > 0) hp.getRange(f + 1, 1, 1, 7).setValues([fila]); else { nuevas.push(fila); idsP.push(String(c.id)); }
        if (it.pid) { const fr = idsR.indexOf(String(it.pid)); if (fr > 0) hr.getRange(fr + 1, 8).setValue('publicada'); }
        hechas.push(conExtra_({ id: String(c.id), title: String(c.title), artist: String(c.artist || ''), text: String(c.text || ''), updated: ahora }, extraDe_(c)));
      }
      if (nuevas.length) hp.getRange(hp.getLastRow() + 1, 1, nuevas.length, 7).setValues(nuevas);
      return json_({ ok: true, songs: hechas });
    }

    if (d.accion === 'publicar') {
      if (!s.id || !String(s.title || '').trim()) return json_({ error: 'Canción incompleta' });
      const h = hoja_(HOJA_PUB, CAB_PUB);
      const ahora = Date.now();
      const fila = filaPub_(s, ahora);
      const f = buscar_(h, 1, s.id);
      if (f > 0) h.getRange(f, 1, 1, fila.length).setValues([fila]); else h.appendRow(fila);
      if (d.pid) estado_(d.pid, 'publicada');
      return json_({ ok: true, song: conExtra_({ id: String(s.id), title: String(s.title), artist: String(s.artist || ''), text: String(s.text || ''), updated: ahora }, extraDe_(s)) });
    }
    if (d.accion === 'rechazar' || d.accion === 'archivar' || d.accion === 'eliminar') {
      estado_(d.pid, d.accion === 'rechazar' ? 'rechazada' : d.accion === 'eliminar' ? 'eliminada' : 'guardada', d.reemplazo);
      return json_({ ok: true });
    }
    if (d.accion === 'guardar') { // guardar para publicar otro día (con los cambios de nombre o letra)
      if (!String(s.title || '').trim()) return json_({ error: 'Falta el título' });
      guardarRecibida_(d.pid || ('g-' + s.id), s, 'guardada');
      return json_({ ok: true });
    }
    if (d.accion === 'despublicar') { // la quita para todos y la deja en "Guardadas"
      const h = hoja_(HOJA_PUB, CAB_PUB); const f = buscar_(h, 1, s.id);
      if (f > 0) {
        const r = h.getRange(f, 1, 1, 7).getValues()[0];
        guardarRecibida_('pub-' + s.id, conExtra_({ id: s.id, title: r[1], artist: r[2], text: r[3] }, r[6]), 'guardada');
        h.getRange(f, 4, 1, 3).setValues([['', Date.now(), true]]);
      }
      return json_({ ok: true });
    }
    if (d.accion === 'aviso') {
      const a = d.aviso || {}; if (!String(a.title || '').trim() && !String(a.text || '').trim()) return json_({ error: 'El aviso está vacío' });
      const h = hoja_(HOJA_AVI, CAB_AVI); const id = a.id || Utilities.getUuid();
      const fila = [txt_(id, 80), txt_(a.title, 200), txt_(a.text, 5000), Date.now(), !!a.important, false];
      const f = buscar_(h, 1, id);
      if (f > 0) h.getRange(f, 1, 1, 6).setValues([fila]); else h.appendRow(fila);
      return json_({ ok: true, id: id });
    }
    if (d.accion === 'borrarAviso') {
      const h = hoja_(HOJA_AVI, CAB_AVI); const f = buscar_(h, 1, d.id);
      if (f > 0) h.getRange(f, 6).setValue(true);
      return json_({ ok: true });
    }
    if (d.accion === 'estilo') {
      const est = Object.assign({}, d.estilo || {}, { ver: Date.now() });
      const h = hoja_(HOJA_AJU, CAB_AJU); const f = buscar_(h, 1, 'estilo');
      if (f > 0) h.getRange(f, 2).setValue(JSON.stringify(est)); else h.appendRow(['estilo', JSON.stringify(est)]);
      return json_({ ok: true, estilo: est });
    }
    if (d.accion === 'borrar') {
      const h = hoja_(HOJA_PUB, CAB_PUB); const f = buscar_(h, 1, s.id);
      if (f > 0) { h.getRange(f, 4, 1, 3).setValues([['', Date.now(), true]]); }
      return json_({ ok: true });
    }
    return json_({ error: 'Acción desconocida' });
  } catch (err) {
    return json_({ error: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}
