/* Pueblo Nuevo Live 1.9 — la central de la iglesia
   - Diccionario: ver, agregar y quitar palabras (y el encargado lo manda a todos)
   - Avisos: clic derecho para editarlos o cambiarles la imagen
   - Canciones: cada programa manda a la central las canciones que tiene y recibe las nuevas
   - Fondos (imagen o video), avisos y Biblias que el encargado sube desde el programa:
     quedan en la central y les llegan solos a todos cuando tienen internet.
   Usa las funciones del programa principal (index.html) y de extras.js. */
'use strict';

document.body.insertAdjacentHTML('beforeend', `
<div class="modal" id="mDicc">
  <div class="dialog" style="width:min(760px,100%)">
    <header><h3>📖 Diccionario de palabras</h3><button class="ghost" data-cerrar>✕</button></header>
    <div class="body" style="display:block">
      <p style="margin-top:0;font-size:14.5px">El programa marca en <span class="sp ortografia">rojo</span> las palabras que no conoce. Si una palabra está <b>bien escrita</b>, agregala acá y deja de marcarse. Si agregaste una por error, quitala con ✕.</p>
      <div class="inline" style="margin-bottom:10px"><input id="dcNueva" placeholder="Escribí una palabra para agregar" style="flex:1;min-width:200px;font-size:15px"><button class="primary" id="dcAdd">+ Agregar</button></div>
      <div class="inline" style="margin-bottom:10px"><input id="dcBuscar" type="search" placeholder="Buscar en mis palabras…" style="flex:1;min-width:200px"><span class="muted" id="dcInfo"></span></div>
      <div class="dicgrid" id="dcLista"></div>
      <div class="muted" style="font-size:12.5px;margin-top:10px">El diccionario ya trae miles de palabras en español y las palabras de la iglesia (libros de la Biblia, nombres bíblicos, "aleluya", "hosanna", "Yahweh", "Elohim"…). Acá solo aparecen las que se agregaron en esta computadora o las que mandó el encargado.</div>
    </div>
    <footer><button id="dcEnviar" style="display:none" title="Las demás iglesias reciben estas palabras la próxima vez que tengan internet">📢 Enviar mis palabras a todas las iglesias</button><span class="spacer"></span><button class="primary" data-cerrar>Listo</button></footer>
  </div>
</div>`);
$('#mDicc').style.zIndex = 58;
$$('#mDicc [data-cerrar]').forEach(b => b.onclick = () => $('#mDicc').classList.remove('open'));
$('#mDicc').addEventListener('mousedown', e => { if (e.target === $('#mDicc')) $('#mDicc').classList.remove('open'); });

/* ======================================================================
   Diccionario
   ====================================================================== */
function despuesDeCambiarDiccionario() {
  Ortografia.setCustom(state.settings.dict); spellCache.clear(); liveKey = '';
  save(); renderResults(); renderCenter(); renderSetlist(); renderLive();
  if ($('#mEditor.open')) edPreview();
}
function abrirDiccionario() {
  $('#mDicc').classList.add('open'); $('#dcBuscar').value = ''; pintarDiccionario();
  $('#dcEnviar').style.display = isAdmin() ? '' : 'none';
  setTimeout(() => $('#dcNueva').focus(), 40);
}
function pintarDiccionario() {
  const d = (state.settings.dict || []).slice().sort((a, b) => a.localeCompare(b, 'es'));
  const q = $('#dcBuscar').value.trim().toLocaleLowerCase('es');
  const vis = q ? d.filter(w => w.includes(q)) : d;
  $('#dcInfo').textContent = d.length + (d.length === 1 ? ' palabra agregada' : ' palabras agregadas');
  $('#dcLista').innerHTML = vis.length ? vis.map(w => `<span class="dicw">${esc(w)}<button data-quitar="${esc(w)}" title="Quitar del diccionario">✕</button></span>`).join('')
    : `<div class="empty" style="width:100%">${d.length ? 'Ninguna palabra coincide.' : 'Todavía no agregaste palabras. Cuando una palabra salga en rojo y esté bien, tocala y elegí "Está bien así".'}</div>`;
}
$('#dcBuscar').addEventListener('input', pintarDiccionario);
function agregarPalabras() {
  const ws = $('#dcNueva').value.split(/[\s,;]+/).map(w => w.trim().replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '')).filter(Boolean);
  if (!ws.length) { $('#dcNueva').focus(); return; }
  const d = state.settings.dict || (state.settings.dict = []); let n = 0, ya = 0;
  for (const w0 of ws) {
    const w = w0.toLocaleLowerCase('es');
    if (d.includes(w)) { ya++; continue; }
    if (Ortografia.esDeFabrica(w)) { ya++; continue; }
    d.push(w); n++;
  }
  $('#dcNueva').value = '';
  despuesDeCambiarDiccionario(); pintarDiccionario();
  toast(n ? (n === 1 ? '“' + ws[0] + '” agregada: ya no se marca en rojo' : n + ' palabras agregadas') : 'Esa palabra ya estaba en el diccionario', n ? 'ok' : '');
}
$('#dcAdd').onclick = agregarPalabras;
$('#dcNueva').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); agregarPalabras(); } });
$('#dcLista').addEventListener('click', e => {
  const b = e.target.closest('[data-quitar]'); if (!b) return;
  const w = b.dataset.quitar;
  state.settings.dict = (state.settings.dict || []).filter(x => x !== w);
  Ortografia.forget(w); despuesDeCambiarDiccionario(); pintarDiccionario();
  toast('“' + w + '” quitada del diccionario');
});
$('#dcEnviar').onclick = async () => {
  try { await srvPost({ accion: 'diccionario', clave: state.settings.adminKey, lista: state.settings.dict || [] }); toast('Diccionario enviado: las iglesias lo reciben al conectarse', 'ok'); }
  catch (e) { toast('No se pudo enviar: ' + e.message, 'err'); }
};
$('#sDicc').onclick = abrirDiccionario;
// en el cartel de una palabra marcada, un acceso al diccionario
$('#spPop').addEventListener('click', e => { if (e.target.closest('[data-dicc]')) { closeSpellPop(); abrirDiccionario(); } });
new MutationObserver(() => {
  const acts = $('#spPop .acts'); if (acts && !acts.querySelector('[data-dicc]')) acts.insertAdjacentHTML('beforeend', '<button class="ghost" data-dicc>📖 Ver el diccionario</button>');
}).observe($('#spPop'), { childList: true });

/* ======================================================================
   Avisos: clic derecho para editar y elegir imagen
   ====================================================================== */
function elegirImagenAviso(c, comoFondo) {
  abrirFondos('aviso', comoFondo ? c.fondo || '' : c.imagen || '', id => {
    const m = id && mediaMeta(id);
    if (comoFondo) c.fondo = id || null;
    else if (m && m.type === 'video') { toast('Para un aviso de imagen elegí una imagen (los videos van como fondo)', 'err'); return; }
    else { c.imagen = id || null; }
    if (c.origen === 'fabrica') delete c.origen;
    save(); refreshOutput(false); if ($('#mAvisos.open')) pintarAvisos();
    toast(comoFondo ? 'Fondo del aviso cambiado' : (id ? 'Ahora el aviso es esa imagen' : 'El aviso vuelve a ser de texto'), 'ok');
  });
}
function menuAviso(e, c) {
  const items = [];
  const mostrando = !!currentView().aviso && state.settings.carteActivo === c.id;
  items.push({ label: mostrando ? '■ Sacar del proyector' : '▶ Mostrar ahora', fn: () => { if (mostrando) toggleAviso(); else mostrarAviso(c.id); if ($('#mAvisos.open')) pintarAvisos(); } });
  if (state.settings.carteActivo !== c.id) items.push({ label: '✓ Elegir este aviso', fn: () => { state.settings.carteActivo = c.id; save(); if ($('#mAvisos.open')) pintarAvisos(); } });
  items.push('-');
  if (c.origen === 'iglesia') items.push({ label: '✎ Copiar para editar', fn: () => { const cp = Object.assign({}, c, { id: 'av' + newId(), nombre: (c.nombre || 'Aviso') + ' (copia)' }); delete cp.origen; delete cp.central; state.carteles.push(cp); save(); editarAviso(cp.id); } });
  else {
    items.push({ label: '✎ Editar el aviso…', fn: () => editarAviso(c.id) });
    items.push({ label: '🖼 Poner una imagen como aviso…', fn: () => elegirImagenAviso(c, false) });
    items.push({ label: '🖼 Cambiar el fondo…', fn: () => elegirImagenAviso(c, true) });
    if (c.imagen) items.push({ label: 'Quitar la imagen (volver a texto)', fn: () => { c.imagen = null; save(); refreshOutput(false); if ($('#mAvisos.open')) pintarAvisos(); } });
  }
  items.push({ label: '▦ Abrir la galería de avisos', fn: () => abrirAvisos() });
  if (isAdmin()) { items.push('-'); items.push({ label: '📢 Enviar a todas las iglesias', fn: () => enviarAvisoATodos(c) }); }
  if (c.origen !== 'iglesia') { items.push('-'); items.push({ label: 'Borrar el aviso…', danger: true, fn: () => {
    if (!confirmBox('¿Borrar el aviso “' + (c.nombre || 'Aviso') + '”?')) return;
    if (c.origen === 'fabrica') (state.settings.avisosFabBorrados ||= []).push(c.id);
    state.carteles = state.carteles.filter(x => x.id !== c.id);
    if (state.settings.carteActivo === c.id) { state.settings.carteActivo = null; if (live.overlay === 'aviso') live.overlay = null; live.franja = false; }
    save(); refreshOutput(false); if ($('#mAvisos.open')) pintarAvisos();
  } }); }
  ctxMenu(e, items);
}
$('#btnAviso').addEventListener('contextmenu', e => { const c = cartelActivo(); if (c) menuAviso(e, c); else { e.preventDefault(); abrirAvisos(); } });
$('#btnAvisoMas').addEventListener('contextmenu', e => { const c = cartelActivo(); if (c) menuAviso(e, c); else { e.preventDefault(); abrirAvisos(); } });
$('#avBody').addEventListener('contextmenu', e => { const card = e.target.closest('[data-cid]'); if (!card) return; const c = state.carteles.find(x => x.id === card.dataset.cid); if (c) menuAviso(e, c); });
// en el editor de avisos: usar una imagen como aviso
$('#aeSinFondo').insertAdjacentHTML('afterend', '<button id="aeImagen" title="El aviso es una imagen (una foto, un flyer)">🖼 Usar una imagen como aviso…</button><button class="ghost" id="aeSinImagen" style="display:none">Quitar imagen</button>');
function pintarBotonImagen() { $('#aeSinImagen').style.display = av.edImagen ? '' : 'none'; $('#aeTexto').placeholder = av.edImagen ? 'Con imagen: si escribís texto, se usa el texto en lugar de la imagen' : 'Ej.: ¡FELIZ CUMPLEAÑOS, HERMANA MARTA!'; }
$('#aeImagen').onclick = () => abrirFondos('aviso', av.edImagen || '', id => {
  const m = id && mediaMeta(id); if (m && m.type === 'video') { toast('Elegí una imagen (los videos van como fondo)', 'err'); return; }
  av.edImagen = id || null; if (id) $('#aeTexto').value = ''; pintarBotonImagen(); previaAviso();
});
$('#aeSinImagen').onclick = () => { av.edImagen = null; pintarBotonImagen(); previaAviso(); };
new MutationObserver(() => { if ($('#mAvisoEd.open')) pintarBotonImagen(); }).observe($('#mAvisoEd'), { attributes: true, attributeFilter: ['class'] });
// el encargado puede mandar el aviso a todas las iglesias al guardarlo
$('#aeGuardar').insertAdjacentHTML('beforebegin', '<label class="check" id="aeTodosLbl" style="margin:0 10px 0 0;display:none"><input type="checkbox" id="aeTodos"> 📢 Enviar a todas las iglesias</label>');
new MutationObserver(() => { if ($('#mAvisoEd.open')) { $('#aeTodosLbl').style.display = isAdmin() ? '' : 'none'; $('#aeTodos').checked = false; } }).observe($('#mAvisoEd'), { attributes: true, attributeFilter: ['class'] });
$('#aeGuardar').addEventListener('click', () => { const todos = $('#aeTodos').checked; if (!todos) return; setTimeout(() => { const c = cartelActivo(); if (c) enviarAvisoATodos(c); }, 50); });

/* ======================================================================
   Canciones: cada programa manda a la central lo que tiene (así no se pierde nada)
   y recibe las nuevas. La central no guarda copias con la misma letra.
   ====================================================================== */
function respaldoCanciones(publicadas) {
  if (!isServer() || isAdmin() || !navigator.onLine) return;
  const pubH = new Set((publicadas || []).filter(p => !p.deleted).map(p => huellaLetra(p.text)));
  const enviadas = new Set(state.settings.respaldoH || []);
  const enCola = new Set((state.outbox || []).map(x => huellaLetra(x.song.text)));
  const nuevas = activeSongs().filter(s => !s.virtual && !/^demo/.test(s.id)).filter(s => {
    const h = huellaLetra(s.text); return h.length >= 12 && !pubH.has(h) && !enCola.has(h) && !enviadas.has(hashId(h));
  });
  if (!nuevas.length) return;
  state.settings.respaldoH = [...enviadas, ...nuevas.map(s => hashId(huellaLetra(s.text)))].slice(-20000);
  queueSongs(nuevas);
}

/* ======================================================================
   Recursos de la central: fondos (imagen o video), avisos y Biblias
   ====================================================================== */
const b64aBytes = b64 => { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
const blobABase64 = blob => new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, '')); r.onerror = () => mal(new Error('No se pudo leer el archivo')); r.readAsDataURL(blob); });
async function bajarDeCentral(r) {
  const partes = [];
  for (let i = 0; i < r.partes; i++) { const x = await srvGet({ accion: 'archivo', id: r.id, n: i }); partes.push(b64aBytes(x.datos || '')); }
  return new Blob(partes, { type: r.mime || 'application/octet-stream' });
}
async function guardarMediaCentral(mid, blob, nombre, cat) {
  const type = /^video\//.test(blob.type) ? 'video' : 'image';
  await idbDo('readwrite', st => st.put({ id: mid, blob }), 'media');
  const old = mediaUrls.get(mid); if (old) URL.revokeObjectURL(old);
  const url = URL.createObjectURL(blob); mediaUrls.set(mid, url);
  const t = await makeThumb(url, type);
  const meta = { id: mid, name: nombre, type, thumb: t.thumb, dur: t.dur, loop: type === 'video', volume: 1, added: Date.now(), origen: 'iglesia', central: true, cat: cat || 'De la iglesia' };
  const ex = mediaMeta(mid); if (ex) Object.assign(ex, meta); else state.media.push(meta);
}
function existeLocal(r) {
  if (r.tipo === 'fondo') return !!mediaMeta('c-' + r.id);
  if (r.tipo === 'aviso') return state.carteles.some(c => c.id === 'c-av-' + r.id);
  if (r.tipo === 'biblia') return !!bibleMeta('c-b-' + r.id);
  return true;
}
async function quitarLocal(r) {
  const mid = 'c-' + r.id;
  if (mediaMeta(mid)) { state.media = state.media.filter(m => m.id !== mid); state.songs.forEach(s => { if (s.bg === mid) delete s.bg; }); try { await idbDo('readwrite', st => st.delete(mid), 'media'); } catch (e) { /* nada */ } }
  state.carteles = state.carteles.filter(c => c.id !== 'c-av-' + r.id);
  if (bibleMeta('c-b-' + r.id)) { state.bibles = state.bibles.filter(b => b.id !== 'c-b-' + r.id); try { await idbDel('c-b-' + r.id); } catch (e) { /* nada */ } }
}
async function instalarRecurso(r) {
  const ex = r.extra || {};
  if (r.tipo === 'fondo') { await guardarMediaCentral('c-' + r.id, await bajarDeCentral(r), r.nombre, r.cat); return 'fondos'; }
  if (r.tipo === 'aviso') {
    let mid = null;
    if (r.partes) { mid = 'c-' + r.id; if (!mediaMeta(mid)) await guardarMediaCentral(mid, await bajarDeCentral(r), r.nombre, 'Avisos'); }
    const c = { id: 'c-av-' + r.id, nombre: r.nombre, texto: ex.texto || '', modo: ex.modo || 'completo', color: ex.color || '#ffffff', origen: 'iglesia', central: true,
      fondo: ex.uso === 'fondo' ? mid : (ex.fondoFab || (ex.fondoCentral ? 'c-' + ex.fondoCentral : null)), imagen: ex.uso === 'imagen' ? mid : null };
    const old = state.carteles.find(x => x.id === c.id); if (old) Object.assign(old, c); else state.carteles.push(c);
    return 'avisos';
  }
  if (r.tipo === 'biblia') {
    const blob = await bajarDeCentral(r);
    const p = parseBibleFile(r.nombre, await readTextSmart(new File([blob], r.nombre)));
    const id = 'c-b-' + r.id;
    await idbPut({ id, books: p.books }); bibleData.delete(id); virtualSongs.clear();
    const meta = { id, name: p.name || r.nombre, abbr: p.abbr, verses: p.count, ch: Array.from({ length: 67 }, (_, i) => p.books[i]?.chapters.length || 0), origen: 'iglesia', central: true };
    const old = bibleMeta(id); if (old) Object.assign(old, meta); else state.bibles.push(meta);
    return 'biblias';
  }
  return null;
}
// el encargado cambió el nombre o la categoría: no hace falta bajar el archivo otra vez
function actualizarDatosLocal(r) {
  const m = mediaMeta('c-' + r.id); if (m) { m.name = r.nombre; if (r.tipo === 'fondo') m.cat = r.cat || 'De la iglesia'; }
  const b = bibleMeta('c-b-' + r.id); if (b && r.extra && r.extra.renombrada) b.name = r.nombre;
}
let sincCentral = false;
async function sincronizarCentral(manual) {
  if (sincCentral || !isServer() || !navigator.onLine) return;
  sincCentral = true;
  const cuenta = { fondos: 0, avisos: 0, biblias: 0 };
  try {
    const d = await srvGet({ accion: 'recursos' });
    const ver = state.settings.centralRec || (state.settings.centralRec = {});
    for (const r of d.recursos || []) {
      if (r.borrado) { if (ver[r.id]) { await quitarLocal(r); delete ver[r.id]; save(); } continue; }
      if (ver[r.id] === r.fecha && existeLocal(r)) continue;
      if (existeLocal(r) && r.tipo !== 'aviso') { actualizarDatosLocal(r); ver[r.id] = r.fecha; save(); continue; } // solo cambió el nombre o la categoría
      try { const k = await instalarRecurso(r); if (k) cuenta[k]++; ver[r.id] = r.fecha; if (r.extra && r.extra.origenId && typeof reemplazarLocalPorCentral === 'function') await reemplazarLocalPorCentral(r); save(); }
      catch (e) { console.warn('recurso', r.nombre, e); }
    }
    if (cuenta.biblias) { renderBibleSelectors?.(); }
    if (state.settings.tab === 'media') renderMediaList();
    if ($('#mAvisos.open')) pintarAvisos();
    if ($('#mFondos.open')) pintarFondos();
    const partes = [];
    if (cuenta.fondos) partes.push(cuenta.fondos + (cuenta.fondos === 1 ? ' fondo nuevo' : ' fondos nuevos'));
    if (cuenta.avisos) partes.push(cuenta.avisos + (cuenta.avisos === 1 ? ' aviso' : ' avisos'));
    if (cuenta.biblias) partes.push(cuenta.biblias + (cuenta.biblias === 1 ? ' Biblia' : ' Biblias'));
    if (partes.length) toast('Llegó de la central: ' + partes.join(', '), 'ok');
  } catch (e) {
    console.warn(e);
    if (manual && !/desconocida|No existe/i.test(e.message)) toast('No se pudieron traer los fondos y avisos de la central (' + e.message + ')', 'err');
  } finally { sincCentral = false; }
}

/* ---------- subir a la central (solo el encargado) ---------- */
async function achicarImagen(file, max) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = url; });
    const r = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * r); c.height = Math.round(img.naturalHeight * r);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const png = file.type === 'image/png';
    return await new Promise(ok => c.toBlob(ok, png ? 'image/png' : 'image/jpeg', 0.88));
  } finally { URL.revokeObjectURL(url); }
}
const PARTE_BYTES = 3 * 1024 * 1024;
async function subirACentral(blob, recurso, onProg) {
  if (blob && blob.size > 60 * 1024 * 1024) throw new Error('es muy grande (más de 60 MB). Usá un video más corto o más liviano.');
  const clave = state.settings.adminKey, ids = [];
  if (blob) {
    const upId = 'u' + newId(), n = Math.max(1, Math.ceil(blob.size / PARTE_BYTES));
    for (let i = 0; i < n; i++) {
      const datos = await blobABase64(blob.slice(i * PARTE_BYTES, (i + 1) * PARTE_BYTES));
      const d = await srvPost({ accion: 'subirParte', clave, upId, n: i, datos });
      ids.push(d.id); if (onProg) onProg((i + 1) / n);
    }
  }
  return await srvPost({ accion: 'recurso', clave, recurso: Object.assign({}, recurso, blob ? { partes: ids, mime: blob.type, tam: blob.size } : {}) });
}
async function blobDeMedia(mid) { const rec = await idbDo('readonly', st => st.get(mid), 'media'); return rec && rec.blob; }
async function enviarAvisoATodos(c) {
  if (!isAdmin()) return;
  try {
    toast('Enviando el aviso “' + (c.nombre || 'Aviso') + '” a todas las iglesias…');
    const extra = { texto: c.texto || '', modo: c.modo || 'completo', color: c.color || '#ffffff' };
    let blob = null;
    if (c.imagen && !c.texto) { blob = await blobDeMedia(c.imagen); extra.uso = 'imagen'; }
    else if (c.fondo && /^fab-/.test(c.fondo)) extra.fondoFab = c.fondo;
    else if (c.fondo && /^c-/.test(c.fondo)) extra.fondoCentral = c.fondo.slice(2);
    else if (c.fondo) { blob = await blobDeMedia(c.fondo); extra.uso = 'fondo'; }
    if (blob && /^image\//.test(blob.type) && blob.size > 1.5e6) blob = await achicarImagen(blob, 1920);
    await subirACentral(blob, { tipo: 'aviso', nombre: c.nombre || 'Aviso', extra });
    toast('Aviso enviado: las iglesias lo reciben cuando tengan internet', 'ok');
    adm.rcs = null; if ($('#mAdmin.open') && adm.tab === 'recursos') renderAdmRecursos();
    sincronizarCentral(false);
  } catch (e) { toast('No se pudo enviar el aviso: ' + e.message, 'err'); }
}

/* ---------- pestaña "Fondos, avisos y Biblias" del Administrador ---------- */
adm.rcsFiltro = 'todos';
async function cargarRecursosAdm() {
  try { const d = await srvGet({ accion: 'recursos' }); adm.rcs = (d.recursos || []).filter(r => !r.borrado).sort((a, b) => b.fecha - a.fecha); }
  catch (e) { adm.rcs = []; adm.rcsError = e.message; }
  if (adm.tab === 'recursos') renderAdmRecursos();
}
function renderAdmRecursos() {
  if (adm.rcs == null) { $('#admBody').innerHTML = '<div class="empty">Cargando lo que hay en la central…</div>'; cargarRecursosAdm(); return; }
  const tipos = { todos: 'Todo', fondo: 'Fondos', aviso: 'Avisos', biblia: 'Biblias' };
  const lista = adm.rcs.filter(r => adm.rcsFiltro === 'todos' || r.tipo === adm.rcsFiltro);
  const kb = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  const th = r => { const m = mediaMeta('c-' + r.id); return m && m.thumb ? `style="background-image:url('${m.thumb}')"` : ''; };
  $('#admBody').innerHTML = `<div style="overflow:auto;max-width:1100px">
    <div class="card"><h4>Subir para todas las iglesias</h4>
      <div class="muted" style="font-size:13px">Lo que subas acá <b>les llega solo a todos los programas</b> cuando tengan internet, igual que las canciones. No hace falta GitHub.</div>
      <div class="upbtns">
        <button data-up="fondo">🖼 Fondos<small>Imágenes o videos para poner detrás de la letra</small></button>
        <button data-up="aviso-img">📢 Avisos de imagen<small>Una imagen o flyer que se muestra como aviso</small></button>
        <button data-up="aviso-txt">✎ Escribir un aviso<small>Texto con fondo; tildá "Enviar a todas las iglesias"</small></button>
        <button data-up="biblia">📖 Biblia<small>Archivo XML, JSON o texto</small></button>
        <button data-up="cancion">🎵 Escribir una canción<small>Al guardar se publica para todos</small></button>
        <button data-up="canciones">🎵 Varias canciones de archivos<small>.txt (una por archivo) o .json exportado</small></button>
      </div>
      <div class="inline"><label class="muted" for="rcCat">Categoría de los fondos (opcional)</label><input id="rcCat" placeholder="Ej.: Navidad, Santa Cena, Jóvenes" style="min-width:240px" value="${esc(adm.rcsCat || '')}"></div>
      <div id="rcProg" style="margin-top:10px"></div>
    </div>
    <div class="card"><h4>Canciones que mandan las iglesias</h4>
      <label class="check"><input type="checkbox" id="rcAuto" ${adm.data && adm.data.autoPublicar ? 'checked' : ''}> Publicarlas solas para todos, sin que yo las revise</label>
      <div class="muted" style="font-size:12.5px">Cada programa manda a la central las canciones que tiene (las repetidas con la misma letra no se guardan). Si esto está apagado, llegan a <b>Recibidas</b> y las publicás vos.</div>
    </div>
    <div class="card"><h4>Lo que ya está en la central</h4>
      <div class="chips" style="margin-bottom:10px">${Object.entries(tipos).map(([k, v]) => `<button data-rf="${k}" class="${adm.rcsFiltro === k ? 'on' : ''}">${v}<span class="n">${k === 'todos' ? adm.rcs.length : adm.rcs.filter(r => r.tipo === k).length}</span></button>`).join('')}</div>
      ${adm.rcsError ? `<div class="ibnote" style="border-left:4px solid #d63a40">La central todavía no tiene esta función (${esc(adm.rcsError)}). Hay que actualizar el código de la central en Apps Script.</div>` : ''}
      ${lista.length ? `<div class="rcsgrid">${lista.map(r => `<div class="rcs"><div class="th" ${th(r)}>${th(r) ? '' : (r.tipo === 'biblia' ? '📖 ' : r.tipo === 'aviso' ? '📢 ' : '🖼 ') + esc(r.extra && r.extra.texto ? r.extra.texto.slice(0, 60) : r.nombre)}</div>
        <div class="nm" title="${esc(r.nombre)}">${esc(r.nombre)}</div><div class="sub">${esc(tipos[r.tipo] ? tipos[r.tipo].replace(/s$/, '') : r.tipo)}${r.cat ? ' · ' + esc(r.cat) : ''}${r.tam ? ' · ' + kb(r.tam) : ''} · ${esc(fmtFecha(r.fecha))}</div>
        <button class="del" data-rdel="${esc(r.id)}" title="Quitar para todas las iglesias">✕</button><button class="del" style="right:40px" data-redit="${esc(r.id)}" title="Cambiar el nombre o la categoría">✎</button></div>`).join('')}</div>` : '<div class="empty">Todavía no subiste nada.</div>'}
    </div></div>`;
}
function progresoRc(txt, frac) {
  const el = $('#rcProg'); if (!el) return;
  el.innerHTML = txt ? `<div class="muted" style="font-size:13.5px">${esc(txt)}</div><div class="ocrprog" style="margin:6px 0 0"><i style="width:${Math.round((frac || 0) * 100)}%"></i></div>` : '';
}
function elegirArchivos(accept, multiple) {
  return new Promise(ok => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = accept; inp.multiple = !!multiple; inp.onchange = () => ok([...inp.files]); inp.click(); });
}
async function subirArchivosRc(files, tipo) {
  const cat = ($('#rcCat') && $('#rcCat').value.trim()) || ''; adm.rcsCat = cat;
  let ok = 0;
  for (let i = 0; i < files.length; i++) {
    const f = files[i], nombre = f.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
    try {
      let blob = f;
      if (/^image\//.test(f.type) && f.type !== 'image/gif' && f.size > 1.5e6) blob = await achicarImagen(f, 1920);
      const recurso = tipo === 'aviso-img' ? { tipo: 'aviso', nombre, extra: { uso: 'imagen', modo: 'completo' } } : tipo === 'biblia' ? { tipo: 'biblia', nombre: f.name } : { tipo: 'fondo', nombre, cat };
      if (tipo === 'biblia') { const p = parseBibleFile(f.name, await readTextSmart(f)); if (!p || !p.count) throw new Error('no parece una Biblia'); }
      await subirACentral(blob, recurso, frac => progresoRc('Subiendo ' + (i + 1) + ' de ' + files.length + ': ' + f.name, (i + frac) / files.length));
      ok++;
    } catch (e) { toast('No se pudo subir “' + f.name + '”: ' + e.message, 'err'); }
  }
  progresoRc('');
  if (ok) toast(ok + (ok === 1 ? ' archivo subido' : ' archivos subidos') + ' a la central. Les llega a todos cuando tengan internet.', 'ok');
  adm.rcs = null; renderAdmRecursos(); sincronizarCentral(false);
}
async function subirCancionesDeArchivos(files) {
  const lista = [], now = Date.now();
  for (const f of files) {
    const t = await readTextSmart(f);
    if (/\.json$/i.test(f.name)) { try { const d = JSON.parse(t); for (const s of (Array.isArray(d) ? d : d.songs || [])) if (s.title && s.text) lista.push({ id: s.id || newId(), title: s.title, artist: s.artist || '', text: s.text }); } catch (e) { toast('“' + f.name + '” no es un archivo de canciones válido', 'err'); } }
    else lista.push({ id: newId(), title: f.name.replace(/\.[^.]+$/, ''), artist: '', text: t.replace(/\r/g, '').trim(), created: now, updated: now });
  }
  if (!lista.length) return;
  const nuevas = lista.filter(s => !copiaDe(s.text));
  const rep = lista.length - nuevas.length;
  if (!nuevas.length) { toast('Esas canciones ya están (misma letra)', 'ok'); return; }
  if (!confirmBox('¿Publicar ' + nuevas.length + ' canciones para todas las iglesias?' + (rep ? '\n(' + rep + ' ya estaban y no se repiten)' : ''))) return;
  try {
    await publishSongs(nuevas, (n, t) => progresoRc('Publicando ' + n + ' de ' + t + '…', n / t));
    toast(nuevas.length + ' canciones publicadas para todos', 'ok');
  } catch (e) { toast('No se pudieron publicar: ' + e.message, 'err'); }
  progresoRc(''); loadAdmin();
}
$('#admBody').addEventListener('click', async e => {
  if (adm.tab !== 'recursos') return;
  const rf = e.target.closest('[data-rf]'); if (rf) { adm.rcsFiltro = rf.dataset.rf; renderAdmRecursos(); return; }
  const del = e.target.closest('[data-rdel]');
  if (del) {
    const r = adm.rcs.find(x => x.id === del.dataset.rdel); if (!r) return;
    if (!confirmBox('¿Quitar “' + r.nombre + '” para todas las iglesias?')) return;
    try { await srvPost({ accion: 'borrarRecurso', clave: state.settings.adminKey, id: r.id }); toast('Quitado. Desaparece de los programas cuando se conecten.', 'ok'); }
    catch (err) { toast('No se pudo quitar: ' + err.message, 'err'); }
    adm.rcs = null; renderAdmRecursos(); sincronizarCentral(false); return;
  }
  const up = e.target.closest('[data-up]'); if (!up) return;
  const k = up.dataset.up;
  if (k === 'fondo') { const fs = await elegirArchivos('image/*,video/*', true); if (fs.length) subirArchivosRc(fs, 'fondo'); }
  else if (k === 'aviso-img') { const fs = await elegirArchivos('image/*', true); if (fs.length) subirArchivosRc(fs, 'aviso-img'); }
  else if (k === 'biblia') { const fs = await elegirArchivos('.xml,.json,.txt,.osis', false); if (fs.length) subirArchivosRc(fs, 'biblia'); }
  else if (k === 'aviso-txt') { $('#mAdmin').classList.remove('open'); editarAviso(null); setTimeout(() => { $('#aeTodos').checked = true; }, 60); }
  else if (k === 'cancion') { $('#mAdmin').classList.remove('open'); openEditor(null); }
  else if (k === 'canciones') { const fs = await elegirArchivos('.txt,.json,text/plain,application/json', true); if (fs.length) subirCancionesDeArchivos(fs); }
});
$('#admBody').addEventListener('change', async e => {
  if (e.target.id === 'rcAuto') {
    const v = e.target.checked;
    try { await srvPost({ accion: 'ajuste', clave: state.settings.adminKey, k: 'autoPublicar', v }); if (adm.data) adm.data.autoPublicar = v; toast(v ? 'Las canciones que llegan se publican solas' : 'Las canciones que llegan esperan tu revisión', 'ok'); }
    catch (err) { e.target.checked = !v; toast('No se pudo cambiar: ' + err.message, 'err'); }
  }
});

// se trae de la central al abrir (después de las canciones) y cada 30 minutos
setTimeout(() => sincronizarCentral(false), 6000);
setInterval(() => sincronizarCentral(false), 30 * 60 * 1000);
