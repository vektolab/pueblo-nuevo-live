/* Pueblo Nuevo Live 2.0
   - Ventanas que no frenan la proyección (el editor y la de enganchar): se puede seguir eligiendo y
     pasando canciones con el mouse y el teclado mientras están abiertas.
   - Fondo para la Biblia.
   - Enganchar una parte de una canción dentro de otra de la lista del culto (no se guarda al cerrar,
     salvo que se guarde como "canción de enganche"). */
'use strict';

/* ---------------- Ventanas flotantes ---------------- */
let flotZ = 46;
// la ventana queda donde el usuario la dejó (también la próxima vez que abra el programa)
function recordarFlot(d, id) { try { localStorage.setItem('pn.flot.' + id, JSON.stringify({ l: d.style.left, t: d.style.top, w: d.offsetWidth, h: d.offsetHeight })); } catch (e) { /* nada */ } }
function ubicarFlot(d, id) {
  try {
    const g = JSON.parse(localStorage.getItem('pn.flot.' + id) || 'null');
    if (g && parseFloat(g.l) < innerWidth - 120 && parseFloat(g.t) < innerHeight - 60) {
      Object.assign(d.style, { left: g.l, top: g.t, width: Math.min(g.w, innerWidth - 8) + 'px', height: Math.min(g.h, innerHeight - 70) + 'px' }); d.dataset.pos = '1'; return;
    }
  } catch (e) { /* nada */ }
  const W = innerWidth, H = innerHeight, chica = id === 'mEng';
  const w = chica ? Math.min(560, W - 28) : Math.min(980, W - 28);
  const c = $('#center') ? $('#center').getBoundingClientRect() : { left: 14 };
  const left = Math.max(14, Math.min(c.left, W - w - 14)); // encima de Vista previa: En vivo queda a la vista
  Object.assign(d.style, { left: left + 'px', top: '64px', width: w + 'px', height: Math.max(260, Math.min(H - 90, chica ? 720 : 900)) + 'px' });
  d.dataset.pos = '1';
}
function abrirFlot(sel) {
  const m = typeof sel === 'string' ? $(sel) : sel, d = m.querySelector('.dialog');
  if (!d.dataset.pos) ubicarFlot(d, m.id);
  d.classList.remove('min');
  m.classList.add('open');
  m.style.zIndex = ++flotZ;
  angostoFlot(d);
}
function cerrarFlot(m, sinPreguntar) {
  if (!m) return;
  if (!sinPreguntar && m.id === 'mEditor' && edSucio() && !confirmBox('¿Cerrar el editor sin guardar los cambios?')) return;
  m.classList.remove('open');
  if (m.id === 'mEditor') closeSpellPop();
  if (m.id === 'mEng') eng.paso = 0;
}
function angostoFlot(d) { d.classList.toggle('angosto', d.offsetWidth < 820); }
$$('.modal.flot').forEach(m => {
  const d = m.querySelector('.dialog'), h = d.querySelector('header');
  let tg; new ResizeObserver(() => { angostoFlot(d); clearTimeout(tg); if (m.classList.contains('open') && !d.classList.contains('min')) tg = setTimeout(() => recordarFlot(d, m.id), 400); }).observe(d);
  m.addEventListener('mousedown', () => { m.style.zIndex = ++flotZ; }, true);
  h.addEventListener('mousedown', e => {
    if (e.target.closest('button,input,select')) return;
    e.preventDefault();
    const r = d.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    const mover = ev => {
      d.style.left = Math.max(-r.width + 120, Math.min(innerWidth - 120, ev.clientX - dx)) + 'px';
      d.style.top = Math.max(0, Math.min(innerHeight - 40, ev.clientY - dy)) + 'px';
    };
    const soltar = () => { removeEventListener('mousemove', mover); removeEventListener('mouseup', soltar); recordarFlot(d, m.id); };
    addEventListener('mousemove', mover); addEventListener('mouseup', soltar);
  });
  h.addEventListener('dblclick', e => { if (!e.target.closest('button')) d.classList.toggle('min'); });
  const bm = d.querySelector('[data-flotmin]'); if (bm) bm.onclick = () => d.classList.toggle('min');
});
addEventListener('resize', () => $$('.modal.flot .dialog').forEach(d => {
  const r = d.getBoundingClientRect();
  if (r.left > innerWidth - 120) d.style.left = Math.max(14, innerWidth - r.width - 14) + 'px';
  if (r.top > innerHeight - 40) d.style.top = '64px';
}));

/* ---------------- Fondo para la Biblia ---------------- */
$('#btnBibBg').onclick = () => abrirFondos('biblia', state.settings.bibliaBg || '', id => {
  state.settings.bibliaBg = id || null; save();
  renderCenter(); refreshPreview(); refreshOutput(false); renderSetlist(); if (typeof renderLive === 'function') { liveKey = null; renderLive(); }
  const m = id && mediaMeta(id);
  toast(m ? 'La Biblia se ve con el fondo “' + m.name + '”' : 'La Biblia usa el fondo general', 'ok');
});

/* ======================================================================
   Enganchar una parte de una canción dentro de otra
   ====================================================================== */
const eng = { paso: 0, src: null, sel: new Set(), destUid: null, bloque: null, mover: null, hecho: null };
let engBlk = 1;
const textoCorto = (t, n = 2) => String(t || '').split('\n').slice(0, n).join('\n');
const esCancion = s => s && !s.media && !s.book && !s.joined && (!s.virtual || s.temp);

// arma una canción temporal (copia de la original) a la que se le pueden poner partes de otras
function crearTemp(base) {
  const t = {
    id: 'eng|' + newId(), temp: true, virtual: true, baseId: base.id, title: base.title, artist: base.artist || '',
    bg: base.bg, escala: base.escala, alinear: base.alinear, valign: base.valign, cat: base.cat,
    slides: parseSong(base).map(x => Object.assign({}, x))
  };
  engTemp.set(t.id, t);
  return t;
}
// cambia una canción por otra en la lista, en Vista previa y en vivo, sin cortar lo que se está proyectando
function reemplazarCancion(oldId, newId_, item, mapa) {
  if (item) item.songId = newId_;
  if (live.song === oldId && (live.item == null || state.setlist[live.item] === item || !item)) { live.song = newId_; live.slide = mapa(live.slide); }
  if (live.selSong === oldId && (live.selItem == null || state.setlist[live.selItem] === item || !item)) { live.selSong = newId_; live.cued = mapa(live.cued); }
}
function despuesDeEnganchar(scroll) {
  save(); renderSetlist(); renderCenter(scroll); markSlides(false);
  if (typeof renderLive === 'function') { liveKey = null; renderLive(); }
  refreshPreview(); refreshOutput(false);
}
function insertarBloque(item, pos, slides, de) {
  let t = songById(item.songId); if (!t) return null;
  if (!t.temp) {
    const base = t; t = crearTemp(base); item.baseId = base.id;
    reemplazarCancion(base.id, t.id, item, x => x);
  }
  const blk = engBlk++;
  const nuevos = slides.map(x => Object.assign({}, x, { de: x.de || de, eng: blk, section: 1e5 + blk * 100 + (x.section || 0) % 100 }));
  pos = Math.max(0, Math.min(pos, t.slides.length));
  t.slides.splice(pos, 0, ...nuevos);
  const corre = i => i >= pos ? i + nuevos.length : i;
  if (live.song === t.id && live.slide >= 0) live.slide = corre(live.slide);
  if (live.selSong === t.id) live.cued = corre(live.cued);
  despuesDeEnganchar(pos);
  return { t, blk, pos, n: nuevos.length };
}
function quitarBloque(t, blk) {
  const antes = t.slides.map(x => x);
  t.slides = t.slides.filter(x => x.eng !== blk);
  const mapa = i => {
    if (i < 0) return i;
    const sl = antes[i]; if (!sl) return Math.min(i, t.slides.length - 1);
    if (sl.eng === blk) { const k = antes.slice(0, i).filter(x => x.eng !== blk).length; return Math.min(k, t.slides.length - 1); }
    return t.slides.indexOf(sl);
  };
  if (live.song === t.id) live.slide = mapa(live.slide);
  if (live.selSong === t.id) live.cued = Math.max(0, mapa(live.cued));
  return antes.filter(x => x.eng === blk);
}
// vuelve a la canción original (quita todos los enganches)
function volverOriginal(item) {
  const t = songById(item.songId); if (!t || !t.temp) return;
  const base = songById(t.baseId); if (!base) { toast('La canción original ya no está'); return; }
  const n = parseSong(base).length;
  const mapa = i => { if (i < 0) return i; const sl = t.slides[i]; if (sl && !sl.eng) { const k = t.slides.slice(0, i).filter(x => !x.eng).length; return Math.min(k, n - 1); } return Math.min(t.slides.slice(0, i).filter(x => !x.eng).length, n - 1); };
  reemplazarCancion(t.id, base.id, item, mapa); delete item.baseId;
  despuesDeEnganchar(); toast('Volvió a la canción original, sin enganches', 'ok');
}

// menú de clic derecho en una pantalla (Vista previa) o en una canción de la biblioteca
function menuEnganche(items, song, i) {
  if (!esCancion(song)) return items;
  items.push('-', { label: '⛓ Enganchar una parte en otra canción…', fn: () => abrirEnganche(song.id, i) });
  const sl = i != null && song.temp ? song.slides[i] : null;
  if (sl && sl.eng) {
    const item = state.setlist.find(x => x.songId === song.id);
    items.push({ label: '↕ Cambiar el lugar de este enganche', fn: () => moverEnganche(song, sl.eng, item) },
      { label: '✕ Quitar este enganche', danger: true, fn: () => { quitarBloque(song, sl.eng); despuesDeEnganchar(); toast('Enganche quitado', 'ok'); } });
  }
  return items;
}
// menú de clic derecho en la lista del culto
function menuEngancheLista(items, it, i, s) {
  if (!esCancion(s)) return;
  items.push({ label: '⛓ Enganchar una parte de esta canción en otra…', fn: () => abrirEnganche(s.id, null) });
  if (s.temp) items.push({ label: '💾 Guardar como canción de enganche…', fn: () => guardarEnganche(it) }, { label: '↺ Quitar los enganches (volver a la original)', fn: () => volverOriginal(it) });
}

function abrirEnganche(srcId, slideIdx) {
  const s = songById(srcId); if (!esCancion(s)) return;
  eng.paso = 1; eng.src = srcId; eng.sel = new Set(); eng.destUid = null; eng.bloque = null; eng.mover = null; eng.hecho = null;
  if (slideIdx != null) { const sls = parseSong(s), sec = sls[slideIdx] && sls[slideIdx].section; sls.forEach((x, k) => { if (x.section === sec) eng.sel.add(k); }); }
  abrirFlot('#mEng'); pintarEng();
}
function moverEnganche(t, blk, item) {
  if (!item) { toast('Esa canción no está en la lista del culto'); return; }
  const slides = t.slides.filter(x => x.eng === blk); if (!slides.length) return;
  eng.paso = 3; eng.src = null; eng.destUid = item.uid; eng.bloque = slides.map(x => Object.assign({}, x)); eng.mover = { t, blk }; eng.hecho = null;
  abrirFlot('#mEng'); pintarEng();
}
function engDestinos() { return state.setlist.map((it, i) => ({ it, i, s: songById(it.songId) })).filter(x => esCancion(x.s)); }
function engSlidesElegidas() {
  if (eng.bloque) return eng.bloque;
  const s = songById(eng.src); if (!s) return [];
  return parseSong(s).filter((x, k) => eng.sel.has(k)).map(x => Object.assign({}, x));
}
function pintarEng() {
  const body = $('#engBody'), foot = $('#engFoot');
  const src = eng.src && songById(eng.src);
  if (eng.paso === 1) {
    if (!src) { cerrarFlot($('#mEng')); return; }
    const sls = parseSong(src), secs = [];
    sls.forEach((x, k) => { let g = secs.find(g => g.section === x.section); if (!g) secs.push(g = { section: x.section, label: x.label || 'Letra', ks: [] }); g.ks.push(k); });
    body.innerHTML = `<div class="paso">Paso 1 de 3</div><h4>¿Qué partes de “${esc(src.title)}” querés enganchar?</h4>
      <div class="muted" style="font-size:13px">Marcá una parte entera (por ejemplo el Coro) o solo algunas pantallas. Podés elegir varias.</div>
      <div class="englist">${secs.map(g => {
        const todas = g.ks.every(k => eng.sel.has(k)), alguna = g.ks.some(k => eng.sel.has(k));
        return `<div class="engsec"><label><input type="checkbox" data-sec="${g.section}" ${todas ? 'checked' : ''} ${!todas && alguna ? 'data-medio="1"' : ''}> ${esc(g.label)} <span class="muted" style="font-weight:500">(${g.ks.length} ${g.ks.length === 1 ? 'pantalla' : 'pantallas'})</span></label>
          ${g.ks.map(k => `<label class="engsl${eng.sel.has(k) ? ' on' : ''}"><input type="checkbox" data-k="${k}" ${eng.sel.has(k) ? 'checked' : ''}><span class="tx">${esc(textoCorto(sls[k].text, 3))}</span></label>`).join('')}</div>`;
      }).join('')}</div>`;
    body.querySelectorAll('[data-medio]').forEach(c => { c.indeterminate = true; });
    foot.innerHTML = `<span class="muted" style="font-size:13px">${eng.sel.size} ${eng.sel.size === 1 ? 'pantalla elegida' : 'pantallas elegidas'}</span><span class="spacer"></span>
      <button data-eng="cancelar">Cancelar</button><button class="primary" data-eng="paso2" ${eng.sel.size ? '' : 'disabled'}>Listo →</button>`;
    return;
  }
  if (eng.paso === 2) {
    const ds = engDestinos();
    body.innerHTML = `<div class="paso">Paso 2 de 3</div><h4>¿En qué canción de la lista del culto va el enganche?</h4>
      <div class="muted" style="font-size:13px">Elegí la canción donde se tiene que cantar esta parte.</div>
      <div class="englist">${ds.length ? ds.map(x => `<button class="engdest" data-dest="${esc(x.it.uid)}"><span class="n">${x.i + 1}</span><span style="flex:1"><b>${esc(x.s.title)}</b>${x.s.temp ? ' <span class="tagc eng">⛓ con enganche</span>' : ''}<br><span class="muted" style="font-size:12px">${parseSong(x.s).length} pantallas${live.item === x.i ? ' · ahora en vivo' : ''}</span></span>›</button>`).join('')
        : '<div class="empty">La lista del culto está vacía. Agregá la canción donde va el enganche (con el <b>+</b>) y volvé a este paso.</div>'}</div>`;
    foot.innerHTML = `<button data-eng="paso1" class="ghost">← Atrás</button><span class="spacer"></span><button data-eng="cancelar">Cancelar</button><button data-eng="refrescar" title="Si agregaste una canción a la lista">↻ Actualizar</button>`;
    return;
  }
  if (eng.paso === 3) {
    const it = state.setlist.find(x => x.uid === eng.destUid), t = it && songById(it.songId);
    if (!t) { eng.paso = 2; pintarEng(); return; }
    const sls = parseSong(t), n = engSlidesElegidas().length;
    const fila = (x, k) => `<div class="ps${x.eng ? ' eng' : ''}"><b>${k + 1}</b><span class="tx">${esc(textoCorto(x.text))}</span><span class="lb">${esc(slideLabel(x))}${live.song === t.id && live.slide === k ? ' · 🔵 en vivo' : ''}</span></div>`;
    const slot = (k, txt) => `<button class="slot" data-pos="${k}">⬇ ${txt}</button>`;
    body.innerHTML = `<div class="paso">Paso 3 de 3</div><h4>¿Dónde va el enganche dentro de “${esc(t.title)}”?</h4>
      <div class="muted" style="font-size:13px">Tocá <b>Poner acá</b> en el lugar donde se canta (${n} ${n === 1 ? 'pantalla' : 'pantallas'}). Podés seguir proyectando mientras tanto.</div>
      ${eng.hecho ? `<div class="engok">✓ Listo: el enganche quedó ${eng.hecho.pos === 0 ? 'al principio' : 'después de la pantalla ' + eng.hecho.pos}. Está marcado en violeta. Si querés, tocá otro <b>Poner acá</b> para moverlo.</div>` : ''}
      <div class="engpos">${slot(0, sls.length ? 'Poner acá (al principio)' : 'Poner acá')}${sls.map((x, k) => fila(x, k) + slot(k + 1, k === sls.length - 1 ? 'Poner acá (al final)' : 'Poner acá')).join('')}</div>`;
    foot.innerHTML = eng.hecho
      ? `<button data-eng="guardar" title="Lo guarda como una canción nueva en la categoría Enganches, para usarla otro día">💾 Guardar como canción de enganche</button><span class="spacer"></span><button data-eng="otro">⛓ Enganchar otra parte</button><button class="primary" data-eng="cerrar">Listo</button>`
      : `${eng.mover ? '' : '<button data-eng="paso2" class="ghost">← Atrás</button>'}<span class="spacer"></span><button data-eng="cancelar">Cancelar</button>`;
    const sel = body.querySelector('.ps.eng'); if (sel && eng.hecho) sel.scrollIntoView({ block: 'center' });
  }
}
$('#engBody').addEventListener('change', e => {
  const c = e.target; if (eng.paso !== 1) return;
  const src = songById(eng.src); if (!src) return;
  if (c.dataset.sec != null) { parseSong(src).forEach((x, k) => { if (String(x.section) === c.dataset.sec) { if (c.checked) eng.sel.add(k); else eng.sel.delete(k); } }); }
  else if (c.dataset.k != null) { const k = +c.dataset.k; if (c.checked) eng.sel.add(k); else eng.sel.delete(k); }
  pintarEng();
});
$('#engBody').addEventListener('click', e => {
  const d = e.target.closest('[data-dest]');
  if (d) { eng.destUid = d.dataset.dest; eng.paso = 3; eng.hecho = null; pintarEng(); return; }
  const p = e.target.closest('[data-pos]');
  if (p) {
    const it = state.setlist.find(x => x.uid === eng.destUid); if (!it) return;
    let pos = +p.dataset.pos;
    let slides = engSlidesElegidas(), de = eng.src ? (songById(eng.src) || {}).title : null;
    const t0 = songById(it.songId);
    // si ya estaba puesto (o se está moviendo), primero se saca de donde estaba
    const previo = eng.hecho ? { t: songById(eng.hecho.tid), blk: eng.hecho.blk } : eng.mover;
    if (previo && previo.t && previo.t === t0) {
      const idx = previo.t.slides.findIndex(x => x.eng === previo.blk);
      const cuantos = previo.t.slides.filter(x => x.eng === previo.blk).length;
      if (idx >= 0 && pos > idx) pos = Math.max(idx, pos - cuantos);
      slides = quitarBloque(previo.t, previo.blk);
      de = null;
    }
    const r = insertarBloque(it, pos, slides, de); if (!r) return;
    eng.hecho = { tid: r.t.id, blk: r.blk, pos: r.pos }; eng.mover = null; eng.bloque = slides.map(x => Object.assign({}, x));
    pintarEng(); toast('⛓ Enganche puesto en “' + r.t.title + '”', 'ok');
  }
});
$('#engFoot').addEventListener('click', e => {
  const b = e.target.closest('[data-eng]'); if (!b) return;
  const a = b.dataset.eng;
  if (a === 'cancelar' || a === 'cerrar') { cerrarFlot($('#mEng')); return; }
  if (a === 'paso1') { eng.paso = 1; pintarEng(); }
  if (a === 'paso2' || a === 'refrescar') { eng.paso = 2; pintarEng(); }
  if (a === 'otro') { const it = state.setlist.find(x => x.uid === eng.destUid); eng.paso = 1; eng.sel = new Set(); eng.hecho = null; eng.bloque = null; if (!eng.src || !songById(eng.src)) { cerrarFlot($('#mEng')); toast('Clic derecho en otra canción › Enganchar una parte'); return; } pintarEng(); void it; }
  if (a === 'guardar') { const it = state.setlist.find(x => x.uid === eng.destUid); if (it) guardarEnganche(it); }
});

// guarda la canción con sus enganches como una canción nueva (categoría Enganches)
function guardarEnganche(it) {
  const t = songById(it.songId); if (!t || !t.temp) return;
  const des = [...new Set(t.slides.filter(x => x.de).map(x => x.de))];
  eng.paso = 9; abrirFlot('#mEng');
  $('#engBody').innerHTML = `<div class="paso">Guardar el enganche</div><h4>Guardar como canción de enganche</h4>
    <div class="muted" style="font-size:13px;margin-bottom:12px">Queda como una canción nueva en la categoría <b>⛓ Enganches</b> (la original no cambia). ${isServer() && !isAdmin() ? 'También le llega al encargado para que la revise y la publique para todas las iglesias.' : isAdmin() ? 'Se publica para todas las iglesias.' : ''}</div>
    <div class="field"><label>Nombre</label><input id="engNombre" value="${esc(t.title + (des.length ? ' + ' + des.join(' + ') : '') + ' (enganche)')}"></div>`;
  $('#engFoot').innerHTML = `<span class="spacer"></span><button data-eng2="cancelar">Cancelar</button><button class="primary" data-eng2="ok">💾 Guardar</button>`;
  $('#engFoot').querySelector('[data-eng2="cancelar"]').onclick = () => cerrarFlot($('#mEng'));
  $('#engFoot').querySelector('[data-eng2="ok"]').onclick = () => {
    const title = $('#engNombre').value.trim(); if (!title) { $('#engNombre').focus(); return; }
    const sl = t.slides.map(x => Object.assign({}, x, { label: x.de ? (x.label || 'Letra') + ' (' + x.de + ')' : x.label }));
    const now = Date.now();
    const s = { id: newId(), title, artist: t.artist || '', text: upperLyrics(slidesToText(sl)), created: now, updated: now, cat: 'Enganches' };
    for (const k of ['bg', 'escala', 'alinear', 'valign']) if (t[k] != null) s[k] = t[k];
    state.songs.push(s);
    reemplazarCancion(t.id, s.id, it, x => x); delete it.baseId;
    if (isServer()) { if (isAdmin()) publishSong(s); else queueSong(s); }
    despuesDeEnganchar(); renderResults(); cerrarFlot($('#mEng'));
    toast('💾 “' + title + '” guardada en Enganches', 'ok');
  };
  setTimeout(() => $('#engNombre').select(), 30);
}

/* ---------------- Panel del encargado: cambiar nombre o categoría de fondos, avisos y Biblias ---------------- */
$('#admBody').addEventListener('click', async e => {
  const b = e.target.closest('[data-redit]'); if (!b) return;
  e.stopPropagation();
  const r = (adm.rcs || []).find(x => x.id === b.dataset.redit); if (!r) return;
  const card = b.closest('.rcs');
  card.querySelector('.nm').outerHTML = `<div class="nm" style="white-space:normal;display:flex;flex-direction:column;gap:6px">
    <input data-rn value="${esc(r.nombre)}" placeholder="Nombre">${r.tipo === 'biblia' ? '' : `<input data-rc value="${esc(r.cat || '')}" placeholder="Categoría (opcional)">`}
    <div class="inline" style="gap:6px"><button class="primary" data-rok>Guardar</button><button data-rno>Cancelar</button></div></div>`;
  card.querySelector('[data-rn]').focus();
  card.querySelector('[data-rno]').onclick = ev => { ev.stopPropagation(); renderAdmRecursos(); };
  card.querySelector('[data-rok]').onclick = async ev => {
    ev.stopPropagation();
    const nombre = card.querySelector('[data-rn]').value.trim() || r.nombre, cat = card.querySelector('[data-rc]') ? card.querySelector('[data-rc]').value.trim() : r.cat;
    const extra = Object.assign({}, r.extra || {}); if (r.tipo === 'biblia' && nombre !== r.nombre) extra.renombrada = true;
    try {
      await srvPost({ accion: 'recurso', clave: state.settings.adminKey, recurso: { id: r.id, tipo: r.tipo, nombre, cat, mime: r.mime, tam: r.tam, extra } });
      Object.assign(r, { nombre, cat, extra }); actualizarDatosLocal(r); save();
      toast('Cambiado para todas las iglesias', 'ok'); renderAdmRecursos();
    } catch (err) { toast('No se pudo cambiar: ' + err.message, 'err'); }
  };
}, true);

/* ======================================================================
   Fondos, avisos y Biblias de cada iglesia: se mandan a la central y el encargado decide
   (si los aprueba, los reciben todas las iglesias; así todos tienen lo mismo)
   ====================================================================== */
const SUG_MAX = 60 * 1024 * 1024;
let enviandoRc = false;
async function subirSugerencia(blob, recurso) {
  const ids = [];
  if (blob) {
    if (blob.size > SUG_MAX) throw new Error('grande');
    const upId = 's' + newId(), n = Math.max(1, Math.ceil(blob.size / PARTE_BYTES));
    for (let i = 0; i < n; i++) {
      const datos = await blobABase64(blob.slice(i * PARTE_BYTES, (i + 1) * PARTE_BYTES));
      const d = await srvPost({ accion: 'sugerirParte', upId, n: i, datos }); ids.push(d.id);
    }
  }
  return await srvPost({ accion: 'sugerirRecurso', sender: state.settings.senderName || state.settings.zona || '', recurso: Object.assign({}, recurso, blob ? { partes: ids, mime: blob.type, tam: blob.size } : {}) });
}
function propiosSinEnviar() {
  const usadosEnAvisos = new Set((state.carteles || []).map(c => c.imagen).filter(Boolean));
  const out = [];
  for (const m of state.media || []) if (!m.origen && !m.central && !m.enviado && !/^(fab|c)-/.test(m.id) && !usadosEnAvisos.has(m.id)) out.push({ tipo: 'fondo', x: m });
  for (const c of state.carteles || []) if (!c.origen && !c.central && !c.enviado && !c.deleted && !/^c-av-/.test(c.id)) out.push({ tipo: 'aviso', x: c });
  for (const b of state.bibles || []) if (!b.builtin && !b.origen && !b.central && !b.enviado) out.push({ tipo: 'biblia', x: b });
  return out;
}
async function enviarUnoPropio(it) {
  const x = it.x;
  if (it.tipo === 'fondo') {
    let blob = await blobDeMedia(x.id); if (!blob) return;
    if (/^image\//.test(blob.type) && blob.size > 2.5e6) blob = await achicarImagen(blob, 1920);
    await subirSugerencia(blob, { tipo: 'fondo', nombre: x.name || 'Fondo', cat: x.cat && x.cat !== 'De la iglesia' ? x.cat : '', extra: { origenId: x.id, thumb: x.thumb && x.thumb.length < 60000 ? x.thumb : '' } });
  } else if (it.tipo === 'aviso') {
    const extra = { origenId: x.id, texto: x.texto || '', modo: x.modo || 'completo', color: x.color || '#ffffff' };
    let blob = null;
    if (x.imagen && !x.texto) { blob = await blobDeMedia(x.imagen); extra.uso = 'imagen'; }
    else if (x.fondo && /^fab-/.test(x.fondo)) extra.fondoFab = x.fondo;
    else if (x.fondo && /^c-/.test(x.fondo)) extra.fondoCentral = x.fondo.slice(2);
    else if (x.fondo) { blob = await blobDeMedia(x.fondo); extra.uso = 'fondo'; }
    if (blob && /^image\//.test(blob.type) && blob.size > 1.5e6) blob = await achicarImagen(blob, 1920);
    const m = (x.imagen || x.fondo) && mediaMeta(x.imagen || x.fondo); if (m && m.thumb && m.thumb.length < 60000) extra.thumb = m.thumb;
    await subirSugerencia(blob, { tipo: 'aviso', nombre: x.nombre || 'Aviso', extra });
  } else if (it.tipo === 'biblia') {
    const rec = await idbGet(x.id); if (!rec || !rec.books) return;
    const json = JSON.stringify({ name: x.name, books: rec.books.map((bk, i) => bk ? { number: i, chapters: bk.chapters } : null).filter(Boolean) });
    await subirSugerencia(new Blob([json], { type: 'application/json' }), { tipo: 'biblia', nombre: (x.name || 'Biblia') + '.json', extra: { origenId: x.id, abbr: x.abbr || '' } });
  }
}
async function enviarRecursosPropios() {
  if (enviandoRc || !isServer() || isAdmin() || !navigator.onLine) return;
  enviandoRc = true; let n = 0;
  try {
    for (const it of propiosSinEnviar()) {
      try { await enviarUnoPropio(it); it.x.enviado = Date.now(); n++; save(); }
      catch (e) { if (e.message === 'grande') { it.x.enviado = 'grande'; save(); continue; } console.warn('no se pudo enviar', e); break; }
    }
  } finally { enviandoRc = false; }
  if (n) toast(n === 1 ? 'Se mandó 1 fondo, aviso o Biblia al encargado para que lo comparta con todas las iglesias' : 'Se mandaron ' + n + ' fondos, avisos o Biblias al encargado para que los comparta con todas las iglesias', 'ok');
}
// el encargado aprobó algo que mandó esta computadora: se usa el de la central y se quita la copia local
async function reemplazarLocalPorCentral(r) {
  const o = r.extra && r.extra.origenId; if (!o || isAdmin()) return;
  if (r.tipo === 'fondo' && mediaMeta(o) && mediaMeta('c-' + r.id)) {
    const nuevo = 'c-' + r.id;
    state.songs.forEach(s => { if (s.bg === o) s.bg = nuevo; });
    (state.carteles || []).forEach(c => { if (c.fondo === o) c.fondo = nuevo; if (c.imagen === o) c.imagen = nuevo; });
    if (state.settings.bibliaBg === o) state.settings.bibliaBg = nuevo;
    state.media = state.media.filter(m => m.id !== o);
    try { await idbDo('readwrite', st => st.delete(o), 'media'); } catch (e) { /* nada */ }
  }
  if (r.tipo === 'aviso' && (state.carteles || []).some(c => c.id === o)) {
    if (state.settings.carteActivo === o) state.settings.carteActivo = 'c-av-' + r.id;
    state.carteles = state.carteles.filter(c => c.id !== o);
  }
  if (r.tipo === 'biblia' && bibleMeta(o) && bibleMeta('c-b-' + r.id)) {
    if (state.settings.bibleVer === o) state.settings.bibleVer = 'c-b-' + r.id;
    if (state.settings.bibleCmp === o) state.settings.bibleCmp = 'c-b-' + r.id;
    state.bibles = state.bibles.filter(b => b.id !== o);
    try { await idbDel(o); } catch (e) { /* nada */ }
  }
  renderCenter(); refreshOutput(false);
}

/* ---------- Panel del encargado: lo que mandaron las iglesias ---------- */
adm.rrc = null;
async function cargarRecibidosRc() {
  try { const d = await srvGet({ accion: 'recursosRecibidos', clave: state.settings.adminKey }); adm.rrc = d.recibidos || []; }
  catch (e) { adm.rrc = []; adm.rrcError = e.message; }
  if ($('#mAdmin.open') && adm.tab === 'recursos') renderAdmRecursos();
}
const renderAdmRecursosBase = renderAdmRecursos;
renderAdmRecursos = function () {
  renderAdmRecursosBase();
  if (adm.rcs == null) return;
  if (adm.rrc == null) { cargarRecibidosRc(); return; }
  const kb = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  const tipos = { fondo: '🖼 Fondo', aviso: '📢 Aviso', biblia: '📖 Biblia' };
  const card = document.createElement('div'); card.className = 'card'; card.id = 'rrcCard';
  card.innerHTML = `<h4>Enviados por las iglesias ${adm.rrc.length ? `<span class="tagp copia">${adm.rrc.length} para revisar</span>` : ''}</h4>
    <div class="muted" style="font-size:13px;margin-bottom:10px">Los fondos, avisos y Biblias que agregan las iglesias llegan acá. Si los publicás, <b>les llegan a todas</b> (y en la iglesia que lo mandó se cambia su copia por la de la central).</div>
    ${adm.rrc.length ? `<div class="rcsgrid">${adm.rrc.map(r => `<div class="rcs" data-rrid="${esc(r.id)}">
      <div class="th" ${r.extra && r.extra.thumb ? `style="background-image:url('${r.extra.thumb}')"` : ''}>${r.extra && r.extra.thumb ? '' : esc(r.tipo === 'aviso' ? (r.extra && r.extra.texto || r.nombre).slice(0, 70) : (tipos[r.tipo] || '') + ' ' + r.nombre)}</div>
      <div class="nm" title="${esc(r.nombre)}">${esc(r.nombre)}</div>
      <div class="sub">${esc(tipos[r.tipo] || r.tipo)} · de ${esc(r.sender || 'sin nombre')}${r.tam ? ' · ' + kb(r.tam) : ''}</div>
      <div class="inline" style="gap:6px;padding:0 9px 9px"><button class="primary" data-rrok="${esc(r.id)}">✓ Publicar para todas</button><button class="danger" data-rrno="${esc(r.id)}">Rechazar</button></div></div>`).join('')}</div>`
      : '<div class="empty">No hay nada para revisar.</div>'}`;
  const cont = $('#admBody > div'); if (cont) cont.insertBefore(card, cont.children[1] || null);
  const tb = $('#mAdmin [data-atab="recursos"]'); if (tb) tb.textContent = 'Fondos, avisos y Biblias' + (adm.rrc.length ? ' (' + adm.rrc.length + ')' : '');
};
$('#admBody').addEventListener('click', async e => {
  const ok = e.target.closest('[data-rrok]'), no = e.target.closest('[data-rrno]'); if (!ok && !no) return;
  e.stopPropagation();
  const b = ok || no; b.disabled = true;
  try {
    if (ok) { await srvPost({ accion: 'aprobarRecurso', clave: state.settings.adminKey, id: ok.dataset.rrok }); toast('Publicado: les llega a todas las iglesias', 'ok'); }
    else { if (!confirmBox('¿Rechazar esto? No se comparte con las otras iglesias.')) { b.disabled = false; return; } await srvPost({ accion: 'rechazarRecurso', clave: state.settings.adminKey, id: no.dataset.rrno }); toast('Rechazado'); }
  } catch (err) { toast('No se pudo: ' + err.message, 'err'); b.disabled = false; return; }
  adm.rrc = null; adm.rcs = null; renderAdmRecursos(); if (ok) sincronizarCentral(false);
}, true);
