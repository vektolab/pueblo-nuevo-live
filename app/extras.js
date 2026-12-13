/* Pueblo Nuevo Live 1.8 — extras
   - Leer la letra desde una o varias imágenes, o desde un video (reconocimiento de texto)
   - Galería de fondos (de fábrica, de la iglesia y los propios)
   - Recursos que llegan desde GitHub: fondos, avisos, Biblias y canciones
   - Avisos para el proyector (botón Aviso / tecla S)
   Usa las funciones del programa principal (index.html). */
'use strict';

/* ======================================================================
   Ventanas que arma este archivo
   ====================================================================== */
document.body.insertAdjacentHTML('beforeend', `
<div class="modal" id="mLeer">
  <div class="dialog" style="width:min(760px,100%)">
    <header><h3 id="lrTitulo">Escribir la letra desde imágenes</h3><button class="ghost" data-close>✕</button></header>
    <div class="body" id="lrBody"></div>
    <footer id="lrFoot"></footer>
  </div>
</div>
<div class="modal" id="mFondos">
  <div class="dialog wide">
    <header><h3 id="fgTitulo">🖼 Fondos</h3><span class="spacer" style="flex:1"></span><button class="ghost" data-close>✕</button></header>
    <div class="body" style="display:block"><div id="fgBody"></div></div>
  </div>
</div>
<div class="modal" id="mAvisos">
  <div class="dialog wide">
    <header><h3>📢 Avisos para el proyector</h3><span class="spacer" style="flex:1"></span><button class="ghost" data-close>✕</button></header>
    <div class="body" style="display:block"><div id="avBody"></div></div>
  </div>
</div>
<div class="modal" id="mAvisoEd">
  <div class="dialog" style="width:min(980px,100%)">
    <header><h3 id="aeTitulo">Escribir un aviso</h3><button class="ghost" data-close>✕</button></header>
    <div class="body">
      <div class="edgrid" style="grid-template-columns:1fr 1fr">
        <div>
          <div class="field"><label>Nombre del aviso (para encontrarlo en la galería)</label><input id="aeNombre" placeholder="Ej.: Cumpleaños del mes"></div>
          <div class="field"><label>Texto que se ve en el proyector</label><textarea id="aeTexto" style="min-height:150px;resize:vertical;font-size:16px" placeholder="Ej.: ¡FELIZ CUMPLEAÑOS, HERMANA MARTA!"></textarea></div>
          <div class="field"><label>Forma</label>
            <div class="segs" id="aeModo"><button data-modo="completo" class="on">Pantalla completa</button><button data-modo="franja">Franja abajo (sobre la letra)</button></div></div>
          <div class="field"><label>Fondo</label>
            <div class="inline"><span class="bgthumb" id="aeFondoTh"></span><button id="aeFondo" class="primary">🖼 Elegir fondo…</button><button id="aeSinFondo" class="ghost">Sin fondo</button>
              <label class="inline" style="gap:6px">Letra <input type="color" id="aeColor" value="#ffffff" style="width:46px;height:32px"></label></div></div>
        </div>
        <div>
          <div class="field"><label>Así se ve en el proyector</label><div class="avprev" id="aePrev"></div></div>
          <div class="muted" style="font-size:12.5px">La <b>franja</b> aparece abajo y la letra de la canción sigue viéndose arriba (sirve para "se solicita al dueño del auto…"). <b>Pantalla completa</b> tapa todo, como el negro.</div>
        </div>
      </div>
    </div>
    <footer><button class="danger" id="aeBorrar">Borrar aviso</button><span class="spacer"></span><button data-close>Cancelar</button><button class="primary" id="aeGuardar">Guardar aviso</button></footer>
  </div>
</div>`);
$('#mLeer').style.zIndex = 55; $('#mAvisoEd').style.zIndex = 56; $('#mFondos').style.zIndex = 60; // la galería de fondos siempre arriba
$$('#mLeer [data-close], #mFondos [data-close], #mAvisos [data-close], #mAvisoEd [data-close]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); cerrarModal(b.closest('.modal')); }));
['#mLeer', '#mFondos', '#mAvisos', '#mAvisoEd'].forEach(id => $(id).addEventListener('mousedown', e => { if (e.target === $(id)) cerrarModal($(id)); }));
// cierra solo esa ventana (si estaba encima de otra, la de abajo sigue abierta)
function cerrarModal(m) { if (m) m.classList.remove('open'); if (m && m.id === 'mLeer') LeerLetra.cancelar(); }

const naturalSort = (a, b) => a.localeCompare(b, 'es', { numeric: true, sensitivity: 'base' });

/* ======================================================================
   Leer la letra desde imágenes o video
   En el programa instalado usa el reconocimiento de texto de Windows (funciona sin internet).
   ====================================================================== */
const LeerLetra = (() => {
  let cancelado = false, archivosImg = [];

  // ---------- motor de reconocimiento ----------
  function hayMotor() { return !!((window.pnSistema && window.pnSistema.leerTexto) || ('TextDetector' in window)); }
  async function reconocer(dataUrls) {
    if (window.pnSistema && window.pnSistema.leerTexto) {
      const r = await window.pnSistema.leerTexto(dataUrls);
      if (r && r.error) throw new Error(r.error);
      return r;
    }
    if ('TextDetector' in window) { // Chrome con la función experimental activada
      const td = new window.TextDetector(), out = [];
      for (const u of dataUrls) {
        const img = await cargarImagen(u); const found = await td.detect(img);
        out.push({ ancho: img.naturalWidth, alto: img.naturalHeight, lineas: found.map(f => ({ t: f.rawValue, x: f.boundingBox.x, y: f.boundingBox.y, w: f.boundingBox.width, h: f.boundingBox.height })) });
      }
      return out;
    }
    throw new Error('sin-motor');
  }
  function cargarImagen(src) { return new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => mal(new Error('No se pudo abrir la imagen')); i.src = src; }); }

  // prepara la imagen: tamaño cómodo, gris y, si es letra clara sobre fondo oscuro, la invierte (se lee mejor)
  function prepararCanvas(src, w, h) {
    const max = 2400, min = 1100;
    let r = Math.min(1, max / Math.max(w, h)); if (w * r < min) r = Math.min(2.5, min / w);
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * r)); c.height = Math.max(1, Math.round(h * r));
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
    let suma = 0; for (let i = 0; i < p.length; i += 16) suma += (p[i] * 299 + p[i + 1] * 587 + p[i + 2] * 114) / 1000;
    const oscuro = suma / (p.length / 16) < 110;
    for (let i = 0; i < p.length; i += 4) {
      let y = (p[i] * 299 + p[i + 1] * 587 + p[i + 2] * 114) / 1000;
      if (oscuro) y = 255 - y;
      y = Math.max(0, Math.min(255, (y - 128) * 1.35 + 140)); // un poco más de contraste
      p[i] = p[i + 1] = p[i + 2] = y;
    }
    g.putImageData(d, 0, 0);
    return c;
  }
  async function archivoADataUrl(file) {
    const url = URL.createObjectURL(file);
    try { const img = await cargarImagen(url); return prepararCanvas(img, img.naturalWidth, img.naturalHeight).toDataURL('image/png'); }
    finally { URL.revokeObjectURL(url); }
  }

  // ---------- de renglones con posición a texto con estrofas ----------
  const basura = l => !/[\p{L}]/u.test(l) || /^[\p{P}\p{S}\s\d]{0,3}$/u.test(l);
  function limpiarLinea(t) { return String(t || '').replace(/[|_~^`´¨]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function aBloques(res) {
    const ls = (res && res.lineas || []).map(l => Object.assign({}, l, { t: limpiarLinea(l.t) })).filter(l => l.t && !basura(l.t));
    if (!ls.length) return [];
    ls.sort((a, b) => a.y - b.y || a.x - b.x);
    // renglones que están a la misma altura (el motor a veces los parte) se juntan
    const filas = [];
    for (const l of ls) {
      const f = filas[filas.length - 1];
      if (f && Math.abs((l.y + l.h / 2) - (f.y + f.h / 2)) < Math.min(l.h, f.h) * 0.5) { f.partes.push(l); f.h = Math.max(f.h, l.h); }
      else filas.push({ y: l.y, h: l.h, partes: [l] });
    }
    filas.forEach(f => { f.partes.sort((a, b) => a.x - b.x); f.t = f.partes.map(p => p.t).join(' '); f.bottom = Math.max(...f.partes.map(p => p.y + p.h)); });
    const hs = filas.map(f => f.h).sort((a, b) => a - b), med = hs[Math.floor(hs.length / 2)] || 20;
    // letra mucho más chica que el resto = marca de agua, nombre del canal o créditos: se saca
    const usar = filas.length >= 3 ? filas.filter(f => f.h >= med * 0.58) : filas;
    const bloques = []; let cur = [];
    usar.forEach((f, i) => {
      if (i && f.y - usar[i - 1].bottom > Math.max(med * 0.85, 6)) { if (cur.length) bloques.push(cur); cur = []; }
      cur.push(f.t);
    });
    if (cur.length) bloques.push(cur);
    return bloques;
  }
  const normT = t => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ\s]/g, ' ').replace(/\s+/g, ' ').trim();
  function parecido(a, b) {
    const na = normT(a), nb = normT(b); if (!na || !nb) return 0;
    if (na === nb) return 1;
    if (na.includes(nb) || nb.includes(na)) return 0.9;
    const A = new Set(na.split(' ')), B = new Set(nb.split(' ')); let inter = 0; for (const w of A) if (B.has(w)) inter++;
    return inter / Math.max(A.size, B.size);
  }

  // ---------- poner el resultado en el editor ----------
  function ponerEnEditor(pantallas, tituloSugerido) {
    const texto = pantallas.map(p => p.trim()).filter(Boolean).join('\n\n');
    if (!texto) { toast('No encontré letra para escribir. Probá con una imagen más clara.', 'err'); return false; }
    const ta = $('#edText'); const previo = ta.value.trim();
    setEditorText(previo ? previo + '\n\n' + texto : texto);
    if (!$('#edTitle').value.trim() && tituloSugerido) $('#edTitle').value = tituloSugerido;
    const n = pantallas.filter(p => p.trim()).length;
    toast('Listo: se escribieron ' + n + (n === 1 ? ' pantalla' : ' pantallas') + '. Revisá la letra antes de guardar.', 'ok');
    return true;
  }
  function sinMotor() {
    $('#lrBody').innerHTML = `<div class="ibnote" style="border-left:4px solid #d63a40;font-size:15px">Para leer la letra de imágenes o videos hace falta el <b>programa instalado en Windows</b> (usa el reconocimiento de texto que trae Windows y funciona sin internet).<br><br>
      Si ya lo tenés instalado y aparece este cartel: en Windows andá a <b>Configuración › Hora e idioma › Idioma</b> y asegurate de tener <b>Español</b> instalado.</div>`;
    $('#lrFoot').innerHTML = '<span class="spacer"></span><button class="primary" data-cerrar>Entendido</button>';
    $('#lrFoot [data-cerrar]').onclick = () => cerrarModal($('#mLeer'));
  }

  // ---------- desde imágenes ----------
  function desdeImagenes(files) {
    archivosImg = files.slice().sort((a, b) => naturalSort(a.name, b.name)).map(f => ({ f, url: URL.createObjectURL(f) }));
    $('#lrTitulo').textContent = archivosImg.length === 1 ? 'Escribir la letra desde una imagen' : 'Escribir la letra desde ' + archivosImg.length + ' imágenes';
    $('#mLeer').classList.add('open');
    if (!hayMotor()) { sinMotor(); return; }
    pintarLista();
  }
  function pintarLista() {
    const n = archivosImg.length;
    $('#lrBody').innerHTML = `<p style="margin-top:0;font-size:15px">${n > 1 ? 'Las imágenes se leen <b>en este orden</b> (de arriba hacia abajo). Si hace falta, cambiá el orden con las flechas.' : 'Se va a leer la letra de esta imagen.'}</p>
      <div class="ocrlist">${archivosImg.map((a, i) => `<div class="ocrrow"><span class="n">${i + 1}</span><img src="${a.url}" alt=""><div class="info"><div class="t">${esc(a.f.name)}</div><div class="muted" style="font-size:12px">${Math.round(a.f.size / 1024)} KB</div></div>
        ${n > 1 ? `<button data-up="${i}" ${i ? '' : 'disabled'} title="Subir">↑</button><button data-down="${i}" ${i < n - 1 ? '' : 'disabled'} title="Bajar">↓</button>` : ''}<button class="ghost" data-del="${i}" title="Quitar">✕</button></div>`).join('')}</div>
      <div class="ocrprog" style="display:none"><i></i></div><div class="muted" id="lrEstado"></div>`;
    $('#lrFoot').innerHTML = '<button id="lrMas">+ Agregar más imágenes</button><span class="spacer"></span><button data-cerrar>Cancelar</button><button class="primary" id="lrGo">✍ Escribir la letra</button>';
    $('#lrFoot [data-cerrar]').onclick = () => cerrarModal($('#mLeer'));
    $('#lrGo').onclick = leerImagenes;
    $('#lrMas').onclick = () => {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = true;
      inp.onchange = () => { [...inp.files].sort((a, b) => naturalSort(a.name, b.name)).forEach(f => archivosImg.push({ f, url: URL.createObjectURL(f) })); pintarLista(); };
      inp.click();
    };
  }
  $('#lrBody').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const sw = (i, j) => { [archivosImg[i], archivosImg[j]] = [archivosImg[j], archivosImg[i]]; pintarLista(); };
    if (b.dataset.up) sw(+b.dataset.up, +b.dataset.up - 1);
    else if (b.dataset.down) sw(+b.dataset.down, +b.dataset.down + 1);
    else if (b.dataset.del) { archivosImg.splice(+b.dataset.del, 1); if (!archivosImg.length) cerrarModal($('#mLeer')); else pintarLista(); }
  });
  function progreso(frac, txt) {
    const p = $('#lrBody .ocrprog'); if (p) { p.style.display = ''; p.firstElementChild.style.width = Math.round(frac * 100) + '%'; }
    const e = $('#lrEstado'); if (e) e.textContent = txt;
  }
  async function leerImagenes() {
    cancelado = false; $('#lrGo').disabled = true; $('#lrMas').disabled = true;
    const pantallas = []; const total = archivosImg.length;
    try {
      for (let i = 0; i < total; i += 3) {
        if (cancelado) return;
        progreso(i / total, 'Leyendo la imagen ' + (i + 1) + ' de ' + total + '…');
        const grupo = archivosImg.slice(i, i + 3);
        const datos = []; for (const a of grupo) datos.push(await archivoADataUrl(a.f));
        const res = await reconocer(datos);
        res.forEach(r => aBloques(r).forEach(b => pantallas.push(b.join('\n'))));
      }
      progreso(1, 'Listo');
      if (cancelado) return;
      if (ponerEnEditor(pantallas, '')) { archivosImg.forEach(a => URL.revokeObjectURL(a.url)); cerrarModal($('#mLeer')); }
      else { $('#lrGo').disabled = false; $('#lrMas').disabled = false; }
    } catch (err) {
      console.warn(err);
      if (err.message === 'sin-motor') { sinMotor(); return; }
      progreso(0, ''); toast('No se pudo leer: ' + err.message, 'err'); $('#lrGo').disabled = false; $('#lrMas').disabled = false;
    }
  }

  // ---------- desde un video ----------
  async function desdeVideo(file) {
    $('#lrTitulo').textContent = 'Escribir la letra desde un video';
    $('#mLeer').classList.add('open');
    if (!hayMotor()) { sinMotor(); return; }
    const url = URL.createObjectURL(file);
    $('#lrBody').innerHTML = `<div class="inline" style="align-items:flex-start;flex-wrap:nowrap;gap:16px">
        <video id="lrVid" src="${url}" muted playsinline style="width:300px;aspect-ratio:16/9;background:#000;border-radius:12px;flex:none"></video>
        <div style="flex:1;font-size:15px"><b>${esc(file.name)}</b><p class="muted" style="margin:6px 0 0">El programa mira el video de principio a fin y escribe la letra <b>en el mismo orden</b> en que aparece en pantalla. Tarda más o menos lo que dura la canción dividido 4.</p>
        <p class="muted" style="font-size:13px">Sirve para videos que <b>muestran la letra</b> (videos con letra o "lyric videos"). Si el video no muestra la letra, no la puede escribir.</p></div></div>
      <div class="ocrprog"><i></i></div><div id="lrEstado" class="muted" style="font-size:14px">Preparando…</div>`;
    $('#lrFoot').innerHTML = '<span class="spacer"></span><button data-cerrar>Cancelar</button>';
    $('#lrFoot [data-cerrar]').onclick = () => cerrarModal($('#mLeer'));
    cancelado = false;
    try {
      const pantallas = await leerVideo($('#lrVid'));
      if (cancelado) return;
      if (ponerEnEditor(pantallas, file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\b(letra|lyrics?|video oficial|official video|en vivo|live)\b/gi, '').replace(/[()[\]]/g, ' ').replace(/\s+/g, ' ').trim())) cerrarModal($('#mLeer'));
    } catch (err) {
      console.warn(err);
      if (err.message === 'sin-motor') { sinMotor(); return; }
      if (!cancelado) { progreso(0, ''); toast('No se pudo leer el video: ' + err.message, 'err'); }
    } finally { URL.revokeObjectURL(url); }
  }
  function esperar(el, ev, ms = 8000) { return new Promise((ok, mal) => { const t = setTimeout(() => mal(new Error('el video no responde (probá con un MP4)')), ms); el.addEventListener(ev, () => { clearTimeout(t); ok(); }, { once: true }); }); }
  async function leerVideo(v) {
    if (!(v.readyState >= 1)) await esperar(v, 'loadedmetadata');
    const dur = v.duration; if (!dur || !isFinite(dur)) throw new Error('no pude leer cuánto dura el video');
    const paso = dur > 480 ? 1.5 : 1;
    const sw = 192, sh = 108, sc = document.createElement('canvas'); sc.width = sw; sc.height = sh;
    const sg = sc.getContext('2d', { willReadFrequently: true });
    const firma = () => { sg.drawImage(v, 0, 0, sw, sh); const d = sg.getImageData(0, 0, sw, sh).data; const f = new Uint8Array(sw * sh); for (let i = 0; i < f.length; i++) f[i] = (d[i * 4] * 299 + d[i * 4 + 1] * 587 + d[i * 4 + 2] * 114) / 1000; return f; };
    // porcentaje de la imagen que cambió (la letra ocupa poco lugar, por eso se cuentan los puntos que cambian mucho)
    const dif = (a, b) => { if (!a || !b) return 100; let n = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 40) n++; return n / a.length * 100; };
    const cuadros = []; let prev = null, ultima = null, inquieta = 0;
    const fmt = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
    const pendientes = [];
    const resultados = [];
    const vaciar = async () => {
      if (!pendientes.length) return;
      const lote = pendientes.splice(0);
      const res = await reconocer(lote.map(x => x.data));
      res.forEach((r, i) => resultados.push({ t: lote[i].t, bloques: aBloques(r) }));
    };
    for (let t = Math.min(0.4, dur / 2); t < dur; t += paso) {
      if (cancelado) return [];
      v.currentTime = t; await esperar(v, 'seeked');
      const f = firma();
      // se lee cuando la imagen cambió y ya quedó quieta (la letra terminó de aparecer);
      // si el fondo se mueve todo el tiempo, se lee igual cada 3 segundos
      const quieta = dif(f, prev) < 0.6; inquieta = quieta ? 0 : inquieta + 1;
      if (dif(f, ultima) > 1.2 && (quieta || inquieta * paso >= 3)) {
        inquieta = 0;
        const c = prepararCanvas(v, v.videoWidth, v.videoHeight);
        pendientes.push({ t, data: c.toDataURL('image/png') }); ultima = f; cuadros.push(t);
        if (pendientes.length >= 6) await vaciar();
      }
      prev = f;
      progreso(t / dur, 'Mirando el video: ' + fmt(t) + ' de ' + fmt(dur) + ' · ' + cuadros.length + ' cambios de letra');
    }
    await vaciar();
    progreso(1, 'Ordenando la letra…');
    return unirCuadros(resultados);
  }
  // junta lo leído en cada cuadro: saca marcas de agua, une repeticiones seguidas y respeta el orden
  function unirCuadros(resultados) {
    const frames = resultados.map(r => r.bloques.map(b => b.join('\n')).join('\n')).map(t => t.split('\n').map(limpiarLinea).filter(l => l && !basura(l)));
    const conTexto = frames.filter(f => f.length);
    if (conTexto.length >= 6) { // un renglón que está en casi todos los cuadros es un logo o marca de agua
      const cuenta = new Map(); conTexto.forEach(f => new Set(f.map(normT)).forEach(k => cuenta.set(k, (cuenta.get(k) || 0) + 1)));
      const fijas = new Set([...cuenta].filter(([, n]) => n >= conTexto.length * 0.5).map(([k]) => k));
      frames.forEach((f, i) => { frames[i] = f.filter(l => !fijas.has(normT(l))); });
    }
    const out = [];
    for (const f of frames) {
      const t = f.join('\n').trim(); if (!t || t.replace(/\s/g, '').length < 3) continue;
      const last = out[out.length - 1];
      if (last && parecido(last, t) >= 0.6) { if (t.length > last.length) out[out.length - 1] = t; continue; }
      out.push(t);
    }
    return out;
  }
  function cancelar() { cancelado = true; }
  return { desdeImagenes, desdeVideo, cancelar, aBloques, unirCuadros, hayMotor };
})();

/* ======================================================================
   Fondos de fábrica (se dibujan una sola vez y quedan guardados)
   ====================================================================== */
const FONDOS_FABRICA = [
  ['amanecer', 'Amanecer'], ['cielo', 'Cielo azul'], ['noche', 'Noche estrellada'], ['bokeh', 'Luces doradas'],
  ['bosque', 'Verde esperanza'], ['cruz', 'Cruz de luz'], ['purpura', 'Púrpura real'], ['agua', 'Agua viva'],
  ['gris', 'Gris suave'], ['fuego', 'Fuego'], ['trigo', 'Campo de trigo'], ['azul', 'Azul profundo']
];
function dibujarFondo(id, W = 1920, H = 1080) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  let seed = [...id].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) >>> 0;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const lin = (stops, x0 = 0, y0 = 0, x1 = 0, y1 = H) => { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([p, col]) => gr.addColorStop(p, col)); g.fillStyle = gr; g.fillRect(0, 0, W, H); };
  const rad = (x, y, r, stops) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([p, col]) => gr.addColorStop(p, col)); g.fillStyle = gr; g.fillRect(0, 0, W, H); };
  const bokeh = (n, colors, rmin, rmax, a) => { for (let i = 0; i < n; i++) { const x = rnd() * W, y = rnd() * H, r = rmin + rnd() * (rmax - rmin); const col = colors[Math.floor(rnd() * colors.length)];
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col.replace('A', a)); gr.addColorStop(.7, col.replace('A', a * .6)); gr.addColorStop(1, col.replace('A', 0)); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } };
  switch (id) {
    case 'amanecer': lin([[0, '#2b1a4f'], [.45, '#b5446e'], [.75, '#f08a4b'], [1, '#ffd59a']]); rad(W * .5, H * .92, H * .7, [[0, 'rgba(255,240,200,.9)'], [.3, 'rgba(255,190,120,.35)'], [1, 'rgba(255,160,90,0)']]); break;
    case 'cielo': lin([[0, '#1d4e89'], [.6, '#4f8fd6'], [1, '#a9d2f3']]); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 9; i++) { g.save(); g.translate(W * .78, -H * .1); g.rotate(.35 + i * .09); const gr = g.createLinearGradient(0, 0, 0, H * 1.5); gr.addColorStop(0, 'rgba(255,255,255,.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(-18 - rnd() * 30, 0, 36 + rnd() * 60, H * 1.6); g.restore(); }
      g.globalCompositeOperation = 'source-over'; break;
    case 'noche': lin([[0, '#03060f'], [.7, '#0c1838'], [1, '#1b2b5a']]); for (let i = 0; i < 900; i++) { const r = rnd() * 1.6 + .2; g.fillStyle = `rgba(255,255,255,${.25 + rnd() * .75})`; g.beginPath(); g.arc(rnd() * W, rnd() * H * .9, r, 0, 7); g.fill(); }
      rad(W * .2, H * .2, H * .6, [[0, 'rgba(80,110,200,.18)'], [1, 'rgba(0,0,0,0)']]); break;
    case 'bokeh': lin([[0, '#120a02'], [1, '#2d1a05']]); bokeh(70, ['rgba(255,196,90,A)', 'rgba(255,160,60,A)', 'rgba(255,230,160,A)'], 20, 120, .35); break;
    case 'bosque': lin([[0, '#0b2b1c'], [.6, '#1f6b45'], [1, '#86c98f']]); rad(W * .7, H * .25, H * .8, [[0, 'rgba(240,255,200,.35)'], [1, 'rgba(0,0,0,0)']]); break;
    case 'cruz': lin([[0, '#05070c'], [1, '#141b29']]); rad(W / 2, H * .45, H * .75, [[0, 'rgba(255,236,190,.55)'], [.35, 'rgba(255,200,120,.14)'], [1, 'rgba(0,0,0,0)']]);
      g.fillStyle = 'rgba(255,248,230,.92)'; g.shadowColor = 'rgba(255,220,150,.9)'; g.shadowBlur = 60; g.fillRect(W / 2 - 22, H * .16, 44, H * .62); g.fillRect(W / 2 - 170, H * .3, 340, 40); g.shadowBlur = 0; break;
    case 'purpura': lin([[0, '#1d0b33'], [1, '#4b1a6e']], 0, 0, W, H); rad(W * .3, H * .35, H * .9, [[0, 'rgba(200,140,255,.35)'], [1, 'rgba(0,0,0,0)']]); bokeh(25, ['rgba(220,170,255,A)'], 30, 90, .18); break;
    case 'agua': lin([[0, '#03343f'], [1, '#0b7285']]); g.lineWidth = 3;
      for (let k = 0; k < 22; k++) { g.strokeStyle = `rgba(160,240,255,${.05 + rnd() * .12})`; g.beginPath(); const y0 = H * (k / 22) + rnd() * 30, a = 15 + rnd() * 35, f = .003 + rnd() * .004, ph = rnd() * 6; for (let x = 0; x <= W; x += 12) g.lineTo(x, y0 + Math.sin(x * f + ph) * a); g.stroke(); } break;
    case 'gris': lin([[0, '#1e2227'], [1, '#3b424b']], 0, 0, W, H); for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(255,255,255,${rnd() * .04})`; g.fillRect(rnd() * W, rnd() * H, 2, 2); } break;
    case 'fuego': lin([[0, '#1a0300'], [1, '#3a0800']]); rad(W / 2, H * 1.05, H * .95, [[0, 'rgba(255,200,80,.85)'], [.3, 'rgba(255,90,20,.55)'], [.7, 'rgba(150,20,0,.25)'], [1, 'rgba(0,0,0,0)']]); bokeh(40, ['rgba(255,140,40,A)'], 4, 14, .7); break;
    case 'trigo': lin([[0, '#f6d9a2'], [.55, '#d9a45a'], [1, '#7a4f1d']]); g.strokeStyle = 'rgba(90,55,15,.25)'; g.lineWidth = 2;
      for (let i = 0; i < 260; i++) { const x = rnd() * W, y = H * .55 + rnd() * H * .45, h = 60 + rnd() * 140; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 10, y - h / 2, x + (rnd() - .5) * 40, y - h); g.stroke(); } break;
    case 'azul': lin([[0, '#020b24'], [1, '#0a2a6b']], 0, 0, W, H); rad(W * .8, H * .15, H, [[0, 'rgba(90,150,255,.3)'], [1, 'rgba(0,0,0,0)']]); break;
  }
  // un velo suave para que la letra siempre se lea
  g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 0, W, H);
  return c;
}
async function asegurarFondosFabrica() {
  let nuevos = 0;
  for (const [id, nombre] of FONDOS_FABRICA) {
    const mid = 'fab-' + id; if (mediaMeta(mid)) continue;
    try {
      const c = dibujarFondo(id);
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.86));
      await idbDo('readwrite', st => st.put({ id: mid, blob }), 'media');
      mediaUrls.set(mid, URL.createObjectURL(blob));
      const th = document.createElement('canvas'); th.width = 320; th.height = 180; th.getContext('2d').drawImage(c, 0, 0, 320, 180);
      state.media.push({ id: mid, name: nombre, type: 'image', thumb: th.toDataURL('image/jpeg', .75), dur: 0, loop: false, volume: 1, added: Date.now(), origen: 'fabrica', cat: 'De fábrica' });
      nuevos++;
      await new Promise(r => setTimeout(r, 0));
    } catch (e) { console.warn(e); }
  }
  if (nuevos) { save(); if (state.settings.tab === 'media') renderMediaList(); }
}

/* ======================================================================
   Galería de fondos
   ====================================================================== */
const fg = { modo: 'cancion', filtro: 'todos', alElegir: null, actual: '' };
function abrirFondos(modo, actual, alElegir) {
  fg.modo = modo; fg.alElegir = alElegir || null; fg.actual = actual || '';
  $('#fgTitulo').textContent = modo === 'biblia' ? '🖼 Elegí el fondo para la Biblia' : modo === 'cancion' ? '🖼 Elegí el fondo de esta canción' : modo === 'general' ? '🖼 Elegí el fondo general' : '🖼 Elegí el fondo del aviso';
  $('#mFondos').classList.add('open');
  pintarFondos();
  asegurarFondosFabrica().then(() => { if ($('#mFondos.open')) pintarFondos(); });
}
function pintarFondos() {
  const ms = state.media;
  const cats = new Map([['todos', 'Todos'], ['fabrica', 'De fábrica'], ['iglesia', 'De la iglesia'], ['mios', 'Míos']]);
  ms.filter(m => m.cat && m.cat !== 'De la iglesia' && m.origen !== 'fabrica').forEach(m => cats.set('c:' + m.cat, m.cat));
  const vis = ms.filter(m => fg.filtro === 'todos' || (fg.filtro === 'fabrica' && m.origen === 'fabrica') || (fg.filtro === 'iglesia' && m.origen === 'iglesia') || (fg.filtro === 'mios' && !m.origen) || (fg.filtro === 'c:' + m.cat))
    .sort((a, b) => (a.origen === 'fabrica') - (b.origen === 'fabrica') || (b.added || 0) - (a.added || 0));
  const n = k => k === 'todos' ? ms.length : k === 'fabrica' ? ms.filter(m => m.origen === 'fabrica').length : k === 'iglesia' ? ms.filter(m => m.origen === 'iglesia').length : k === 'mios' ? ms.filter(m => !m.origen).length : ms.filter(m => 'c:' + m.cat === k).length;
  $('#fgBody').innerHTML = `<div class="fhead"><div class="chips">${[...cats].map(([k, v]) => `<button data-fgf="${esc(k)}" class="${fg.filtro === k ? 'on' : ''}">${esc(v)}<span class="n">${n(k)}</span></button>`).join('')}</div>
      <span class="spacer"></span><button id="fgSync" title="Busca en internet los fondos nuevos que subió la iglesia">⟳ Buscar fondos nuevos</button><button class="primary" id="fgUp">+ Subir imagen o video</button></div>
    <div class="muted" style="margin:-4px 0 12px;font-size:13px">Tocá un fondo para usarlo. Los fondos <b>de la iglesia</b> llegan solos cuando hay internet, igual que las canciones.</div>
    <div class="fgrid">
      <div class="fcard ninguno${!fg.actual ? ' sel' : ''}" data-fid=""><div class="th" style="background:${esc(state.settings.bg || '#000')}">${fg.modo === 'cancion' ? 'Fondo general' : 'Sin fondo'}</div><div class="nm">${fg.modo === 'cancion' ? 'El de Configuración' : 'Solo color'}</div></div>
      ${vis.map(m => `<div class="fcard${m.id === fg.actual ? ' sel' : ''}" data-fid="${m.id}" title="${esc(m.name)}"><div class="th" style="background-image:url('${m.thumb || ''}')"></div>
        <span class="bd">${m.type === 'video' ? 'VIDEO' : m.origen === 'fabrica' ? 'DE FÁBRICA' : m.origen === 'iglesia' ? 'IGLESIA' : 'MÍO'}</span><div class="nm">${esc(m.name)}</div></div>`).join('')}
    </div>`;
}
$('#fgBody').addEventListener('click', async e => {
  const f = e.target.closest('[data-fgf]'); if (f) { fg.filtro = f.dataset.fgf; pintarFondos(); return; }
  if (e.target.id === 'fgSync') { e.target.disabled = true; await sincronizarRecursos(true); pintarFondos(); return; }
  if (e.target.id === 'fgUp') {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*,video/*'; inp.multiple = true;
    inp.onchange = async () => { const ids = await importMedia([...inp.files]); if (ids.length) { fg.filtro = 'mios'; pintarFondos(); if (ids.length === 1) elegirFondo(ids[0]); } };
    inp.click(); return;
  }
  const c = e.target.closest('[data-fid]'); if (c) elegirFondo(c.dataset.fid);
});
async function elegirFondo(id) {
  const m = id && mediaMeta(id);
  if (fg.modo === 'cancion') { fillBgSelect(id); toast(m ? 'Fondo elegido: ' + m.name + '. Tocá Guardar en la canción.' : 'La canción usa el fondo general', 'ok'); }
  else if (fg.modo === 'general') {
    if (!m) { state.settings.bgImage = null; }
    else if (m.type === 'video') { toast('El fondo general tiene que ser una imagen. Los videos se usan como fondo de una canción.', 'err'); return; }
    else { const rec = await idbDo('readonly', st => st.get(id), 'media'); if (rec && rec.blob) await new Promise(ok => readImage(rec.blob, 1920, d => { state.settings.bgImage = d; ok(); })); }
    save(); loadSettingsUI(); refreshOutput(false); renderCenter(); toast(m ? 'Fondo general: ' + m.name : 'Sin imagen de fondo', 'ok');
  }
  if (fg.alElegir) fg.alElegir(id);
  cerrarModal($('#mFondos'));
}
$('#edBgMore').onclick = () => abrirFondos('cancion', $('#edBg').value);
$('#sBgGal').onclick = () => abrirFondos('general', '');

/* ======================================================================
   Recursos de la iglesia desde GitHub: fondos, avisos, Biblias y canciones
   El encargado sube los archivos a la carpeta "recursos" del repositorio:
     recursos/fondos/<Categoría opcional>/<nombre>.jpg|png|mp4
     recursos/avisos/<nombre>.jpg|png  (aviso de imagen)  ·  <nombre>.txt (aviso de texto; si hay una imagen con el mismo nombre, va de fondo)
     recursos/biblias/<nombre>.xml|json|txt
     recursos/canciones/<nombre>.json  (exportado desde el programa)
   Los programas los bajan solos cuando hay internet, como las canciones.
   ====================================================================== */
const RECURSOS = () => {
  const ig = window.PN_IGLESIA || {};
  return { repo: state.settings.recursosRepo || ig.repo || 'vektolab/pueblo-nuevo-live', rama: ig.rama || 'main' };
};
let sincronizando = false;
const hashId = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const nombreDe = p => p.split('/').pop().replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
async function sincronizarRecursos(manual) {
  if (sincronizando) return; if (!navigator.onLine) { if (manual) toast('No hay internet. Los fondos y avisos que ya tenés siguen funcionando.'); return; }
  sincronizando = true;
  const { repo, rama } = RECURSOS();
  const raw = p => 'https://raw.githubusercontent.com/' + repo + '/' + rama + '/' + p.split('/').map(encodeURIComponent).join('/');
  const cuenta = { fondos: 0, avisos: 0, biblias: 0, canciones: 0 };
  try {
    const r = await fetch('https://api.github.com/repos/' + repo + '/git/trees/' + rama + '?recursive=1', { cache: 'no-store' });
    if (!r.ok) throw new Error('GitHub respondió ' + r.status);
    const tree = (await r.json()).tree || [];
    const files = tree.filter(t => t.type === 'blob' && /^recursos\//.test(t.path) && !/\/[_.][^/]*$/.test(t.path));
    const sha = state.settings.recursosSha || (state.settings.recursosSha = {});
    const vistos = new Set(files.map(f => f.path));
    const bajar = async (f, tipo) => { const x = await fetch(raw(f.path), { cache: 'no-store' }); if (!x.ok) throw new Error('No se pudo bajar ' + f.path); return tipo === 'texto' ? await x.text() : await x.blob(); };
    // fondos
    for (const f of files) {
      const m = f.path.match(/^recursos\/fondos\/(?:([^/]+)\/)?([^/]+)\.(jpe?g|png|webp|gif|mp4|webm|m4v)$/i); if (!m) continue;
      const id = 'gh-' + hashId(f.path); if (sha[f.path] === f.sha && mediaMeta(id)) continue;
      try {
        const blob = await bajar(f); const type = /mp4|webm|m4v/i.test(m[3]) ? 'video' : 'image';
        await idbDo('readwrite', st => st.put({ id, blob }), 'media');
        const old = mediaUrls.get(id); if (old) URL.revokeObjectURL(old);
        const url = URL.createObjectURL(blob); mediaUrls.set(id, url);
        const t = await makeThumb(url, type);
        const meta = { id, name: nombreDe(f.path), type, thumb: t.thumb, dur: t.dur, loop: type === 'video', volume: 1, added: Date.now(), origen: 'iglesia', cat: m[1] || 'De la iglesia', ruta: f.path };
        const ex = mediaMeta(id); if (ex) Object.assign(ex, meta); else state.media.push(meta);
        sha[f.path] = f.sha; cuenta.fondos++;
      } catch (e) { console.warn(e); }
    }
    // avisos
    const avisoFiles = files.filter(f => /^recursos\/avisos\/[^/]+\.(txt|jpe?g|png|webp)$/i.test(f.path));
    const porNombre = new Map(); avisoFiles.forEach(f => { const k = nombreDe(f.path).toLowerCase(); if (!porNombre.has(k)) porNombre.set(k, {}); porNombre.get(k)[/\.txt$/i.test(f.path) ? 'txt' : 'img'] = f; });
    for (const [k, par] of porNombre) {
      const id = 'gh-av-' + hashId(k), cambio = [par.txt, par.img].some(f => f && sha[f.path] !== f.sha);
      if (!cambio && state.carteles.some(c => c.id === id)) continue;
      try {
        let imgId = null;
        if (par.img) {
          imgId = 'gh-' + hashId(par.img.path);
          if (sha[par.img.path] !== par.img.sha || !mediaMeta(imgId)) {
            const blob = await bajar(par.img); await idbDo('readwrite', st => st.put({ id: imgId, blob }), 'media');
            const url = URL.createObjectURL(blob); mediaUrls.set(imgId, url); const t = await makeThumb(url, 'image');
            const meta = { id: imgId, name: nombreDe(par.img.path), type: 'image', thumb: t.thumb, dur: 0, added: Date.now(), origen: 'iglesia', cat: 'Avisos', ruta: par.img.path };
            const ex = mediaMeta(imgId); if (ex) Object.assign(ex, meta); else state.media.push(meta);
            sha[par.img.path] = par.img.sha;
          }
        }
        let texto = '';
        if (par.txt) { texto = (await bajar(par.txt, 'texto')).replace(/\r/g, '').trim(); sha[par.txt.path] = par.txt.sha; }
        let modo = 'completo';
        if (/^\s*franja\s*:/i.test(texto)) { modo = 'franja'; texto = texto.replace(/^\s*franja\s*:\s*/i, ''); }
        const c = { id, nombre: nombreDe((par.txt || par.img).path), texto, modo, origen: 'iglesia', color: '#ffffff' };
        if (texto) { c.fondo = imgId; c.imagen = null; } else { c.imagen = imgId; c.fondo = null; }
        const ex = state.carteles.find(x => x.id === id); if (ex) Object.assign(ex, c); else state.carteles.push(c);
        cuenta.avisos++;
      } catch (e) { console.warn(e); }
    }
    // Biblias
    for (const f of files.filter(f => /^recursos\/biblias\/[^/]+\.(xml|json|txt)$/i.test(f.path))) {
      const id = 'gh-b-' + hashId(f.path); if (sha[f.path] === f.sha && bibleMeta(id)) continue;
      try {
        const p = parseBibleFile(f.path.split('/').pop(), await bajar(f, 'texto'));
        await idbPut({ id, books: p.books }); bibleData.delete(id); virtualSongs.clear();
        const meta = { id, name: p.name, abbr: p.abbr, verses: p.count, ch: Array.from({ length: 67 }, (_, i) => p.books[i]?.chapters.length || 0), origen: 'iglesia' };
        const ex = bibleMeta(id); if (ex) Object.assign(ex, meta, { abbr: ex.abbr, name: ex.name }); else state.bibles.push(meta);
        sha[f.path] = f.sha; cuenta.biblias++;
      } catch (e) { console.warn(e); }
    }
    // canciones (opcional: además de la central)
    for (const f of files.filter(f => /^recursos\/canciones\/[^/]+\.json$/i.test(f.path))) {
      if (sha[f.path] === f.sha) continue;
      try { const d = JSON.parse(await bajar(f, 'texto')); if (d && d.dict) mergeDict(d.dict); const r = mergeSongs(Array.isArray(d) ? d : d.songs); cuenta.canciones += r.added + r.changed; sha[f.path] = f.sha; }
      catch (e) { console.warn(e); }
    }
    // lo que la iglesia quitó del repositorio se quita también acá (si no se está usando)
    for (const m of state.media.filter(m => m.origen === 'iglesia' && m.ruta && !vistos.has(m.ruta))) {
      const usado = state.songs.some(s => s.bg === m.id && !s.deleted) || state.carteles.some(c => c.fondo === m.id || c.imagen === m.id);
      if (!usado) { state.media = state.media.filter(x => x.id !== m.id); try { await idbDo('readwrite', st => st.delete(m.id), 'media'); } catch (e) { /* nada */ } delete sha[m.ruta]; }
    }
    const idsAv = new Set([...porNombre.keys()].map(k => 'gh-av-' + hashId(k)));
    state.carteles = state.carteles.filter(c => c.origen !== 'iglesia' || c.central || idsAv.has(c.id));
    save(); renderBibleSelectors?.(); if (state.settings.tab === 'media') renderMediaList();
    if ($('#mAvisos.open')) pintarAvisos();
    const partes = [];
    if (cuenta.fondos) partes.push(cuenta.fondos + (cuenta.fondos === 1 ? ' fondo nuevo' : ' fondos nuevos'));
    if (cuenta.avisos) partes.push(cuenta.avisos + (cuenta.avisos === 1 ? ' aviso' : ' avisos'));
    if (cuenta.biblias) partes.push(cuenta.biblias + (cuenta.biblias === 1 ? ' Biblia' : ' Biblias'));
    if (cuenta.canciones) partes.push(cuenta.canciones + ' canciones');
    if (partes.length) toast('Llegó de la iglesia: ' + partes.join(', '), 'ok');
    else if (manual) toast('Ya tenés todos los fondos y avisos de la iglesia', 'ok');
  } catch (e) {
    console.warn(e);
    if (manual) toast('No se pudieron buscar fondos nuevos (' + e.message + ')', 'err');
  } finally { sincronizando = false; }
}
// se buscan al abrir, con el botón Actualizar y cada 30 minutos
$('#btnUpdate').addEventListener('click', () => sincronizarRecursos(false));
setTimeout(() => sincronizarRecursos(false), 4000);
setInterval(() => sincronizarRecursos(false), 30 * 60 * 1000);
window.addEventListener('online', () => setTimeout(() => sincronizarRecursos(false), 2000));

/* ======================================================================
   Avisos para el proyector: galería, escribir, subir imagen
   ====================================================================== */
const AVISOS_FABRICA = [
  { id: 'fab-av-bienvenidos', nombre: 'Bienvenidos', texto: '¡BIENVENIDOS!\nEstamos felices de que estés acá', fondo: 'fab-amanecer' },
  { id: 'fab-av-celular', nombre: 'Silenciar el celular', texto: 'POR FAVOR,\nSILENCIÁ TU CELULAR', fondo: 'fab-azul' },
  { id: 'fab-av-ofrenda', nombre: 'Ofrendas', texto: 'TIEMPO DE OFRENDAS\n«Dios ama al dador alegre»\n2 Corintios 9:7', fondo: 'fab-bokeh' },
  { id: 'fab-av-oremos', nombre: 'Oremos', texto: 'OREMOS', fondo: 'fab-noche' },
  { id: 'fab-av-ninos', nombre: 'Niños a la escuelita', texto: 'Los niños pasan a la escuelita bíblica', fondo: null, modo: 'franja' },
  { id: 'fab-av-auto', nombre: 'Auto mal estacionado', texto: 'Se solicita al dueño del auto ________ acercarse a la entrada', fondo: null, modo: 'franja' }
];
function asegurarAvisosFabrica() {
  state.carteles ||= [];
  const borrados = new Set(state.settings.avisosFabBorrados || []);
  let n = 0;
  for (const a of AVISOS_FABRICA) if (!borrados.has(a.id) && !state.carteles.some(c => c.id === a.id)) { state.carteles.push(Object.assign({ modo: 'completo', color: '#ffffff', origen: 'fabrica' }, a)); n++; }
  if (n) save();
}
const av = { sel: null, ed: null, edModo: 'completo', edFondo: null, prev: null };
function abrirAvisos() { asegurarAvisosFabrica(); av.sel = state.settings.carteActivo; $('#mAvisos').classList.add('open'); pintarAvisos(); asegurarFondosFabrica().then(() => { if ($('#mAvisos.open')) pintarAvisos(); }); }
function miniAviso(c) {
  const fm = c.fondo && mediaMeta(c.fondo), im = c.imagen && mediaMeta(c.imagen);
  if (im) return `<div class="mini img" style="background-image:url('${im.thumb || ''}')"></div>`;
  return `<div class="mini${c.modo === 'franja' ? ' franja' : ''}" style="${fm ? `background-image:url('${fm.thumb || ''}');` : ''}color:${esc(c.color || '#fff')}"><span>${esc(c.texto || c.nombre || '')}</span></div>`;
}
function pintarAvisos() {
  const lista = (state.carteles || []).filter(c => !c.deleted);
  const activo = state.settings.carteActivo, mostrando = !!currentView().aviso;
  const grupo = (tit, arr) => arr.length ? `<h4 style="margin:18px 0 10px">${tit}</h4><div class="cartgrid">${arr.map(c => `<div class="cart${c.id === activo ? ' sel' : ''}" data-cid="${c.id}" title="Clic: elegir · Doble clic: mostrar ya">
      <span class="on">ELEGIDO</span>${miniAviso(c)}
      <div class="ops">${c.origen === 'iglesia' ? '<button data-cdup title="Hacer una copia para cambiarla">Copiar</button>' : '<button data-ced title="Cambiar">✎</button><button data-cdel title="Borrar">✕</button>'}</div>
      <div class="nm">${esc(c.nombre || 'Aviso')}${c.modo === 'franja' ? '<span class="tagp">franja</span>' : ''}</div></div>`).join('')}</div>` : '';
  $('#avBody').innerHTML = `<div class="ibnote" style="font-size:14.5px"><b>1.</b> Tocá el aviso que querés usar (queda marcado). <b>2.</b> Mostralo con el botón <b>Aviso</b> de arriba o la tecla ${K('aviso')}. Otra vez lo saca.</div>
    <div class="bigbtns"><button class="primary" id="avNuevo">✎ Escribir un aviso</button><button id="avImg">🖼 Subir una imagen como aviso</button>
      <button id="avSync" title="Busca los avisos nuevos que subió la iglesia">⟳ Buscar avisos de la iglesia</button><span style="flex:1"></span>
      ${activo && cartelActivo() ? `<button id="avShow" class="${mostrando ? '' : 'primary'}" style="${mostrando ? '' : 'background:#f59e0b;border-color:#f59e0b;color:#111'}">${mostrando ? '■ Sacar del proyector' : '▶ Mostrar ahora'}</button>` : ''}</div>
    ${grupo('Mis avisos', lista.filter(c => !c.origen))}${grupo('De la iglesia', lista.filter(c => c.origen === 'iglesia'))}${grupo('Ejemplos que vienen con el programa', lista.filter(c => c.origen === 'fabrica'))}
    ${lista.length ? '' : '<div class="empty">Todavía no hay avisos. Tocá “Escribir un aviso”.</div>'}`;
}
$('#avBody').addEventListener('click', async e => {
  const t = e.target;
  if (t.id === 'avNuevo') { editarAviso(null); return; }
  if (t.id === 'avSync') { t.disabled = true; await sincronizarRecursos(true); pintarAvisos(); return; }
  if (t.id === 'avShow') { toggleAviso(); pintarAvisos(); return; }
  if (t.id === 'avImg') {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = true;
    inp.onchange = async () => {
      const ids = await importMedia([...inp.files]); let last = null;
      for (const mid of ids) { const c = { id: 'av' + newId(), nombre: mediaMeta(mid).name, texto: '', imagen: mid, fondo: null, modo: 'completo', color: '#ffffff' }; state.carteles.push(c); last = c.id; }
      if (last) { state.settings.carteActivo = last; save(); pintarAvisos(); toast('Aviso agregado y elegido. Mostralo con la tecla ' + keyName(state.settings.keys.aviso) + '.', 'ok'); }
    };
    inp.click(); return;
  }
  const card = t.closest('[data-cid]'); if (!card) return;
  const c = state.carteles.find(x => x.id === card.dataset.cid); if (!c) return;
  if (t.closest('[data-ced]')) { editarAviso(c.id); return; }
  if (t.closest('[data-cdup]')) { const cp = Object.assign({}, c, { id: 'av' + newId(), nombre: (c.nombre || 'Aviso') + ' (copia)', origen: undefined }); state.carteles.push(cp); save(); editarAviso(cp.id); return; }
  if (t.closest('[data-cdel]')) {
    if (!confirmBox('¿Borrar el aviso “' + (c.nombre || 'Aviso') + '”?')) return;
    if (c.origen === 'fabrica') { (state.settings.avisosFabBorrados ||= []).push(c.id); }
    state.carteles = state.carteles.filter(x => x.id !== c.id);
    if (state.settings.carteActivo === c.id) { state.settings.carteActivo = null; if (live.overlay === 'aviso') live.overlay = null; live.franja = false; }
    save(); refreshOutput(false); pintarAvisos(); return;
  }
  state.settings.carteActivo = c.id; save();
  if (currentView().aviso) refreshOutput(); // si ya se estaba mostrando, cambia al nuevo
  pintarAvisos();
  toast('Elegiste “' + (c.nombre || 'Aviso') + '”. Mostralo con el botón Aviso o la tecla ' + keyName(state.settings.keys.aviso) + '.', 'ok');
});
$('#avBody').addEventListener('dblclick', e => { const card = e.target.closest('[data-cid]'); if (!card || e.target.closest('button')) return; mostrarAviso(card.dataset.cid); pintarAvisos(); });

/* editor de avisos */
function editarAviso(id) {
  const c = id ? state.carteles.find(x => x.id === id) : null;
  av.ed = id; av.edModo = c ? c.modo || 'completo' : 'completo'; av.edFondo = c ? (c.fondo || null) : 'fab-azul'; av.edImagen = c ? c.imagen || null : null;
  $('#aeTitulo').textContent = c ? 'Cambiar aviso' : 'Escribir un aviso';
  $('#aeNombre').value = c ? c.nombre || '' : ''; $('#aeTexto').value = c ? c.texto || '' : ''; $('#aeColor').value = c ? c.color || '#ffffff' : '#ffffff';
  $('#aeBorrar').style.display = c ? '' : 'none';
  $$('#aeModo button').forEach(b => b.classList.toggle('on', b.dataset.modo === av.edModo));
  $('#mAvisoEd').classList.add('open');
  if (!av.prev) av.prev = createStage(document, $('#aePrev'));
  previaAviso();
  setTimeout(() => $('#aeTexto').focus(), 40);
}
function avisoEnEdicion() {
  return { id: '__prev', nombre: $('#aeNombre').value, texto: $('#aeTexto').value, modo: av.edModo, fondo: av.edFondo, imagen: av.edImagen && !$('#aeTexto').value.trim() ? av.edImagen : null, color: $('#aeColor').value };
}
function previaAviso() {
  const c = avisoEnEdicion(), fm = c.fondo && mediaMeta(c.fondo);
  $('#aeFondoTh').style.backgroundImage = fm && fm.thumb ? `url('${fm.thumb}')` : 'none';
  const view = { mode: c.modo === 'franja' ? 'letra' : 'aviso', text: c.modo === 'franja' ? 'ASÍ SE VE LA LETRA\nDE LA CANCIÓN' : '', ref: '', s: state.settings, media: null, bgMedia: null, aviso: c, franja: c.modo === 'franja' };
  av.prev.sig = ''; av.prev.asig = '';
  renderStage(av.prev, view, false);
}
['#aeTexto', '#aeNombre', '#aeColor'].forEach(s => $(s).addEventListener('input', previaAviso));
$('#aeModo').addEventListener('click', e => { const b = e.target.closest('[data-modo]'); if (!b) return; av.edModo = b.dataset.modo; $$('#aeModo button').forEach(x => x.classList.toggle('on', x === b)); previaAviso(); });
$('#aeFondo').onclick = () => abrirFondos('aviso', av.edFondo || '', id => { av.edFondo = id || null; previaAviso(); });
$('#aeSinFondo').onclick = () => { av.edFondo = null; previaAviso(); };
new ResizeObserver(() => { if (av.prev && $('#mAvisoEd.open')) previaAviso(); }).observe($('#aePrev'));
$('#aeGuardar').onclick = () => {
  const d = avisoEnEdicion();
  if (!d.texto.trim() && !d.imagen) { toast('Escribí el texto del aviso', 'err'); $('#aeTexto').focus(); return; }
  const nombre = d.nombre.trim() || d.texto.trim().split('\n')[0].slice(0, 40) || 'Aviso';
  let c = av.ed && state.carteles.find(x => x.id === av.ed);
  if (c) Object.assign(c, { nombre, texto: d.texto.trim(), modo: d.modo, fondo: d.fondo, imagen: d.imagen, color: d.color });
  else { c = { id: 'av' + newId(), nombre, texto: d.texto.trim(), modo: d.modo, fondo: d.fondo, imagen: d.imagen, color: d.color }; state.carteles.push(c); }
  if (c.origen === 'fabrica') delete c.origen; // al cambiarlo pasa a ser tuyo
  state.settings.carteActivo = c.id; save();
  if (currentView().aviso) refreshOutput();
  cerrarModal($('#mAvisoEd'));
  if ($('#mAvisos.open')) pintarAvisos(); else abrirAvisos();
  toast('Aviso guardado y elegido. Mostralo con la tecla ' + keyName(state.settings.keys.aviso) + '.', 'ok');
};
$('#aeBorrar').onclick = () => {
  const c = av.ed && state.carteles.find(x => x.id === av.ed); if (!c) return;
  if (!confirmBox('¿Borrar el aviso “' + (c.nombre || 'Aviso') + '”?')) return;
  state.carteles = state.carteles.filter(x => x.id !== c.id);
  if (state.settings.carteActivo === c.id) { state.settings.carteActivo = null; if (live.overlay === 'aviso') live.overlay = null; live.franja = false; }
  save(); refreshOutput(false); cerrarModal($('#mAvisoEd')); pintarAvisos();
};

/* al arrancar */
asegurarAvisosFabrica();
(window.requestIdleCallback || (f => setTimeout(f, 1500)))(() => asegurarFondosFabrica().then(() => { refreshOutput(false); }));
refreshOutput(false);
