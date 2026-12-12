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
const CAB_PUB = ['id', 'titulo', 'cantante', 'letra', 'actualizada', 'borrada'];
const CAB_REC = ['pid', 'id', 'titulo', 'cantante', 'letra', 'enviadaPor', 'fecha', 'estado'];
const HOJA_AVI = 'Avisos';
const CAB_AVI = ['id', 'titulo', 'texto', 'fecha', 'importante', 'borrado'];
const HOJA_AJU = 'Ajustes';
const CAB_AJU = ['clave', 'valor'];

function hoja_(nombre, cab) {
  const ss = PLANILLA_ID ? SpreadsheetApp.openById(PLANILLA_ID) : SpreadsheetApp.getActiveSpreadsheet();
  let h = ss.getSheetByName(nombre);
  if (!h) { h = ss.insertSheet(nombre); h.appendRow(cab); h.setFrozenRows(1); }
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
function estado_(pid, est) {
  const h = hoja_(HOJA_REC, CAB_REC); const f = buscar_(h, 1, pid);
  if (f > 0) h.getRange(f, 8).setValue(est);
}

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
    .map(r => ({ pid: String(r[0]), id: String(r[1]), title: String(r[2]), artist: String(r[3]), text: String(r[4]), sender: String(r[5]), date: +r[6], state: String(r[7]) }));
}
function leerPublicadas_() {
  return filas_(hoja_(HOJA_PUB, CAB_PUB)).filter(r => r[0] !== '')
    .map(r => ({ id: String(r[0]), title: String(r[1]), artist: String(r[2]), text: String(r[3]), updated: +r[4] || 0, deleted: r[5] === true || r[5] === 'si' }));
}
function guardarRecibida_(pid, s, estado, sender) {
  const h = hoja_(HOJA_REC, CAB_REC); const f = buscar_(h, 1, pid);
  if (f > 0) {
    h.getRange(f, 2, 1, 4).setValues([[txt_(s.id, 80), txt_(s.title, 200), txt_(s.artist, 200), txt_(s.text, 20000)]]);
    h.getRange(f, 8).setValue(estado);
  } else h.appendRow([txt_(pid, 80), txt_(s.id, 80), txt_(s.title, 200), txt_(s.artist, 200), txt_(s.text, 20000), txt_(sender || 'Encargado', 100), Date.now(), estado]);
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
    return json_({ recibidas: leerRecibidas_(), publicadas: leerPublicadas_(), avisos: leerAvisos_(false), estilo: leerEstilo_() });
  }
  return json_({ app: 'Pueblo Nuevo Live', songs: leerPublicadas_(), avisos: leerAvisos_(false), estilo: leerEstilo_() });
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
      const hu = huella_(s.text);
      if (hu.length >= 12 && huellasCentral_().has(hu)) return json_({ ok: true, repetidas: 1 }); // ya está con la misma letra
      h.appendRow([txt_(d.pid || Utilities.getUuid(), 80), txt_(s.id, 80), txt_(s.title, 200), txt_(s.artist, 200),
        txt_(s.text, 20000), txt_(d.sender || 'Sin nombre', 100), Date.now(), 'pendiente']);
      return json_({ ok: true });
    }

    if (d.accion === 'enviarLote') { // muchas canciones juntas (por ejemplo, traídas de EasyWorship)
      const h = hoja_(HOJA_REC, CAB_REC);
      const ya = new Set(h.getRange(1, 1, Math.max(1, h.getLastRow()), 1).getValues().map(r => String(r[0])));
      const huellas = huellasCentral_();
      const nuevas = []; let repetidas = 0;
      for (const it of (d.items || []).slice(0, 200)) {
        const c = it.song || {};
        if (!String(c.title || '').trim() || !String(c.text || '').trim() || ya.has(String(it.pid))) continue;
        const hu = huella_(c.text);
        if (hu.length >= 12 && huellas.has(hu)) { repetidas++; continue; } // copia idéntica: no se repite
        huellas.add(hu);
        ya.add(String(it.pid));
        nuevas.push([txt_(it.pid, 80), txt_(c.id, 80), txt_(c.title, 200), txt_(c.artist, 200), txt_(c.text, 20000), txt_(it.sender || d.sender || 'Sin nombre', 100), Date.now(), 'pendiente']);
      }
      if (nuevas.length) h.getRange(h.getLastRow() + 1, 1, nuevas.length, 8).setValues(nuevas);
      return json_({ ok: true, n: nuevas.length, repetidas: repetidas });
    }

    if (!esAdmin_(d.clave)) return json_({ error: 'Clave incorrecta' });

    if (d.accion === 'publicarLote') {
      const hp = hoja_(HOJA_PUB, CAB_PUB), hr = hoja_(HOJA_REC, CAB_REC);
      const idsP = hp.getRange(1, 1, Math.max(1, hp.getLastRow()), 1).getValues().map(r => String(r[0]));
      const idsR = hr.getRange(1, 1, Math.max(1, hr.getLastRow()), 1).getValues().map(r => String(r[0]));
      const ahora = Date.now(), nuevas = [], hechas = [];
      for (const it of (d.items || []).slice(0, 200)) {
        const c = it.song || {}; if (!c.id || !String(c.title || '').trim()) continue;
        const fila = [txt_(c.id, 80), txt_(c.title, 200), txt_(c.artist, 200), txt_(c.text, 20000), ahora, false];
        const f = idsP.indexOf(String(c.id));
        if (f > 0) hp.getRange(f + 1, 1, 1, 6).setValues([fila]); else { nuevas.push(fila); idsP.push(String(c.id)); }
        if (it.pid) { const fr = idsR.indexOf(String(it.pid)); if (fr > 0) hr.getRange(fr + 1, 8).setValue('publicada'); }
        hechas.push({ id: String(c.id), title: String(c.title), artist: String(c.artist || ''), text: String(c.text || ''), updated: ahora });
      }
      if (nuevas.length) hp.getRange(hp.getLastRow() + 1, 1, nuevas.length, 6).setValues(nuevas);
      return json_({ ok: true, songs: hechas });
    }

    if (d.accion === 'publicar') {
      if (!s.id || !String(s.title || '').trim()) return json_({ error: 'Canción incompleta' });
      const h = hoja_(HOJA_PUB, CAB_PUB);
      const ahora = Date.now();
      const fila = [txt_(s.id, 80), txt_(s.title, 200), txt_(s.artist, 200), txt_(s.text, 20000), ahora, false];
      const f = buscar_(h, 1, s.id);
      if (f > 0) h.getRange(f, 1, 1, fila.length).setValues([fila]); else h.appendRow(fila);
      if (d.pid) estado_(d.pid, 'publicada');
      return json_({ ok: true, song: { id: String(s.id), title: String(s.title), artist: String(s.artist || ''), text: String(s.text || ''), updated: ahora } });
    }
    if (d.accion === 'rechazar' || d.accion === 'archivar' || d.accion === 'eliminar') {
      estado_(d.pid, d.accion === 'rechazar' ? 'rechazada' : d.accion === 'eliminar' ? 'eliminada' : 'guardada');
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
        const r = h.getRange(f, 1, 1, 6).getValues()[0];
        guardarRecibida_('pub-' + s.id, { id: s.id, title: r[1], artist: r[2], text: r[3] }, 'guardada');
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
