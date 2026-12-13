/* Pueblo Nuevo Live 1.8 — tutorial interactivo
   Primero se elige qué se quiere aprender; después el programa muestra, paso a paso,
   dónde tocar (resalta el botón en la pantalla con un borde amarillo).
   Pensado para hermanos grandes: letra grande, pocas palabras, siempre "Siguiente". */
'use strict';

const Tour = (() => {
  // cierra las ventanas (también el editor y la de enganchar, si no hay cambios sin guardar)
  const cerrarTodo = () => { closeModals(); if (typeof cerrarFlot === 'function') { if (!edSucio()) cerrarFlot($('#mEditor'), true); cerrarFlot($('#mEng'), true); } };
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const primeraCancion = () => { if (!live.selSong || songById(live.selSong)?.virtual) { const r = lastResults[0]; if (r) selectSong(r.song.id, { cued: 0, scrollTo: 0 }); } };
  const abrirConfig = () => { if (!$('#mSettings.open')) { cerrarTodo(); loadSettingsUI(); renderBibleManager(); renderMonitores(); openModal('#mSettings'); } };
  const k = a => keyName(state.settings.keys[a]) || '—';

  const TEMAS = [
    { id: 'proyectar', icono: '▶', titulo: 'Pasar una canción al proyector', desc: 'Buscar una canción, verla y mostrarla a la iglesia.', pasos: () => [
      { el: '#search', titulo: 'Buscá la canción', texto: 'Escribí acá el <b>nombre</b> de la canción o <b>una frase</b> de la letra.', antes: () => { cerrarTodo(); setTab('songs'); } },
      { el: '#results .result', titulo: 'Elegí la canción', texto: 'Hacé <b>un clic</b> en la canción. Aparece arriba, en <b>Vista previa</b>.', hace: 'Probá: hacé clic en una canción.', clic: true },
      { el: '#center', titulo: 'Vista previa', texto: 'Acá ves todas las pantallas de la canción. Lo que está acá <b>todavía no lo ve la iglesia</b>.<br>Con las <b>flechas</b> te movés entre las pantallas (arriba, abajo y a los costados): <b>nunca</b> se proyecta sin querer.', antes: primeraCancion },
      { el: '#pvGo', titulo: 'Pasala al proyector', texto: 'Hacé <b>doble clic</b> en una pantalla (o tocá <b>Al aire</b>). Ahora <b>sí</b> la ve la iglesia. La que está en vivo se marca en <b style="color:#2563eb">azul</b> y la que elegiste, con borde punteado.', hace: 'Tocá Al aire.', clic: true },
      { el: '#rightCol', titulo: 'En vivo', texto: 'Lo que está pasando en el proyector se marca en <b style="color:#2563eb">AZUL</b>. Abajo ves exactamente lo que ve la iglesia.' },
      { el: '#lvNext', titulo: 'Pasar de pantalla', texto: 'Para la siguiente: flecha <kbd>→</kbd> o la <b>barra espaciadora</b>. Para volver: <kbd>←</kbd>. El control remoto también funciona.' }
    ] },
    { id: 'lista', icono: '📋', titulo: 'Armar la lista del culto', desc: 'Dejar preparado el orden de las canciones antes del culto.', pasos: () => [
      { el: '#results .result .add', titulo: 'Agregar a la lista', texto: 'Tocá el <b>+</b> al lado de una canción (o arrastrala hasta la Lista del culto).', antes: () => { cerrarTodo(); setTab('songs'); } },
      { el: '#schedCol', titulo: 'La lista del culto', texto: 'Acá queda el orden. <b>Arrastrá</b> para cambiarlo. <b>Un clic</b> la muestra en Vista previa, <b>doble clic</b> la proyecta.' },
      { el: '#setlist .link button', alt: '#schedCol', titulo: 'Enganchar canciones', texto: 'Entre dos canciones aparece <b>⛓ Enganchar</b>: al terminar una, pasa directo a la siguiente sin cortar.' },
      { el: '#btnSave', titulo: 'Guardar', texto: 'Tocá <b>Guardar</b>: la lista queda armada para la próxima vez que abras el programa.' }
    ] },
    { id: 'biblia', icono: '✝', titulo: 'La Biblia (y varios versículos juntos)', desc: 'Buscar una cita, proyectarla y pasar varios versículos en una sola pantalla.', pasos: () => [
      { el: '[data-tab="bible"]', titulo: 'Escrituras', texto: 'Tocá <b>Escrituras</b> para abrir la Biblia (la Reina-Valera 1960 ya viene incluida).', antes: () => { cerrarTodo(); setTab('bible'); } },
      { el: '#bSearch', titulo: 'Escribí la cita', texto: 'Por ejemplo <b>sal 23 1</b> y apretá <kbd>Enter</kbd>. También podés tocar el libro, el capítulo y el versículo.' },
      { el: '#center', titulo: 'Los versículos', texto: 'Aparecen en Vista previa. <b>Doble clic</b> en uno y se proyecta. Con las flechas pasás al siguiente.', antes: () => openBible(19, 23, 1, false) },
      { el: '#btnMulti', titulo: 'Varios versículos juntos', texto: 'Tocá <b>Elegir varios</b> y marcá los versículos que quieras (quedan con un ✓ verde). Se pasan <b>todos juntos en una sola pantalla</b>.', antes: () => { if (!songById(live.selSong)?.book) return openBible(19, 23, 1, false); } },
      { el: '#btnBibBg', titulo: 'El fondo de la Biblia', texto: 'Tocá <b>🖼 Fondo</b> para elegir la imagen o el video que se ve detrás de los versículos, igual que en las canciones.' },
      { el: '#btnAddSet', titulo: 'Agregarlos a la lista', texto: 'Con los versículos marcados, tocá <b>Agregar a la lista</b>: quedan juntos en la Lista del culto. O tocá <b>Proyectar juntos</b> para pasarlos ya.' }
    ] },
    { id: 'tapar', icono: '⬛', titulo: 'Negro, logo y avisos', desc: 'Tapar la letra y mostrar avisos en el proyector.', pasos: () => [
      { el: '#btnBlack', titulo: 'Pantalla negra', texto: 'Tapa todo con negro (tecla <kbd>' + k('negro') + '</kbd>). Tocalo <b>otra vez</b> y vuelve la letra.', antes: cerrarTodo },
      { el: '#btnLogo', titulo: 'Logo de la iglesia', texto: 'Muestra el logo (tecla <kbd>' + k('logo') + '</kbd>). Otra vez y vuelve la letra.' },
      { el: '#btnAvisoMas', titulo: 'Galería de avisos', texto: 'Acá <b>elegís</b> un aviso, <b>escribís</b> uno nuevo con su fondo o <b>subís</b> una imagen como aviso.' },
      { el: '#btnAviso', titulo: 'Mostrar el aviso', texto: 'Tocá <b>Aviso</b> o la tecla <kbd>' + k('aviso') + '</kbd>: el aviso elegido sale en el proyector. Otra vez, lo saca. (La tecla se cambia en Configuración.)' },
      { el: '#btnLetra', titulo: 'Volver a la letra', texto: 'Si no sabés qué está tapando la letra, tocá <b>Letra</b> o <kbd>Esc</kbd>: vuelve siempre a la canción.' }
    ] },
    { id: 'escribir', icono: '✎', titulo: 'Escribir una canción nueva', desc: 'Pegarla, escribirla a mano o sacarla de fotos o de un video.', pasos: () => [
      { el: '#btnNew', titulo: 'Nueva canción', texto: 'Tocá <b>Nueva</b>.', antes: cerrarTodo },
      { el: '#edTitle', titulo: 'El nombre', texto: 'Escribí el nombre de la canción y, si sabés, quién la canta.', antes: () => { if (!$('#mEditor.open')) openEditor(null); } },
      { el: '#edText', titulo: 'La letra', texto: '<b>Pegá</b> o escribí la letra. Queda <b>tal cual la pegaste</b>, en el mismo orden.<br>Dejá <b>una línea en blanco</b> para pasar a otra pantalla.' },
      { el: '#edSplit', titulo: 'Dividir (es opcional)', texto: 'Si una parte quedó muy larga, tocá <b>Dividir cada 4 líneas</b>. Si no, no hace falta tocarlo.' },
      { el: '#edFile', titulo: 'Desde fotos o un video', texto: '¿Tenés la letra en <b>fotos</b> (una o varias) o en un <b>video con la letra</b>? Tocá acá y el programa la escribe sola, en orden.' },
      { el: '#edBgMore', titulo: 'El fondo', texto: 'Elegí una imagen o un video para que se vea <b>detrás de la letra</b>. Hay fondos de fábrica y de la iglesia.' },
      { el: '#edEscMas', titulo: 'Tamaño y lugar de la letra', texto: '<b>A+</b> y <b>A−</b> agrandan o achican la letra de esta canción. Las flechas la ponen a la izquierda, al centro o a la derecha. (Para todas las canciones juntas: Configuración.)' },
      { el: '#mEditor header', alt: '#edTitle', titulo: 'Podés seguir proyectando', texto: 'El editor <b>no frena la proyección</b>: con el editor abierto seguís eligiendo y pasando canciones. Movelo arrastrando el título, o achicalo con <b>▁</b>.' },
      { el: '#edSave', titulo: 'Guardar', texto: 'Tocá <b>Guardar</b>. Las palabras en <span class="sp">rojo</span> pueden estar mal escritas: hacé clic en ellas para corregirlas o agregarlas al diccionario. Las pantallas con errores tienen un <b>recuadro rojo</b> hasta que se arreglen.', despues: cerrarTodo }
    ] },
    { id: 'enganche', icono: '⛓', titulo: 'Enganchar una parte de otra canción', desc: 'Meter el coro (o cualquier parte) de una canción en el medio de otra, sin cortar la proyección.', pasos: () => [
      { el: '#schedCol', titulo: 'Primero, la lista del culto', texto: 'La canción que <b>recibe</b> el enganche tiene que estar en la <b>Lista del culto</b>. Agregala con el <b>+</b> si todavía no está.', antes: () => { cerrarTodo(); setTab('songs'); } },
      { el: '#setlist .item', alt: '#results .result', titulo: 'Clic derecho en la otra canción', texto: 'Hacé <b>clic derecho</b> en la canción que tiene la parte que querés usar (en la lista, en la biblioteca o en una pantalla de Vista previa) y elegí <b>⛓ Enganchar una parte en otra canción</b>.' },
      { el: '#mEng .dialog', alt: '#center', titulo: '1. Elegí la parte', texto: 'Marcá la parte entera (por ejemplo el <b>Coro</b>) o solo algunas pantallas, y tocá <b>Listo →</b>.',
        antes: () => { const it = state.setlist.find(x => esCancion(songById(x.songId))); const s = it ? songById(it.songId) : (lastResults[0] || {}).song; if (s) abrirEnganche(s.id, 0); } },
      { el: '#mEng .dialog', alt: '#center', titulo: '2. ¿En qué canción va?', texto: 'Después aparece la Lista del culto: tocá la canción donde se canta esa parte.' },
      { el: '#mEng .dialog', alt: '#center', titulo: '3. ¿Dónde va?', texto: 'Tocá <b>⬇ Poner acá</b> en el lugar justo. El enganche queda marcado en <b style="color:#6b35c9">violeta</b>. ¿Te equivocaste? Tocá otro <b>Poner acá</b> y se mueve.' },
      { el: '#rightCol', titulo: 'La proyección no se corta', texto: 'Mientras hacés todo esto podés seguir pasando las pantallas con las flechas o el mouse. La ventana se puede <b>mover</b> (arrastrando el título) o <b>achicar</b> con <b>▁</b>.' },
      { el: '#mEng .dialog', alt: '#schedCol', titulo: 'Guardarlo para otro día', texto: 'El enganche <b>se borra al cerrar el programa</b> y la canción original no cambia. Si lo querés guardar, tocá <b>💾 Guardar como canción de enganche</b>: queda en la biblioteca, en <b>⛓ Enganches</b>. Para sacarlo: clic derecho en la pantalla violeta › <b>Quitar este enganche</b>.', despues: () => { if (eng.paso === 1) cerrarFlot($('#mEng'), true); } }
    ] },
    { id: 'versiones', icono: '⑂', titulo: 'Versiones de una canción', desc: 'Cantar una canción de otra forma sin cambiar la original de la central.', pasos: () => [
      { el: '#results', titulo: 'Las canciones de la central', texto: 'Las canciones que vienen de la central son <b>las mismas en todas las iglesias</b> y no se cambian. Si una tiene <b>▸ versiones</b>, tocalo y se despliegan abajo las de cada congregación.', antes: () => { cerrarTodo(); setTab('songs'); } },
      { el: '#btnEdit', alt: '#center', titulo: 'Abrí el editor', texto: 'Podés cambiar el <b>fondo</b>, el <b>tamaño</b> y la <b>alineación</b>, y <b>corregir faltas de ortografía</b> (la corrección le llega al encargado).', antes: primeraCancion },
      { el: '#edText', alt: '#mEditor .dialog', titulo: 'Si la cantan distinto', texto: 'Si cambiás <b>la letra</b> (otras palabras, otro orden), al guardar se crea una <b>versión nueva</b>. Abajo escribís el nombre de tu <b>congregación</b> y tocás <b>⑂ Guardar como versión nueva</b>.', antes: () => { const s = (lastResults[0] || {}).song; if (s && !$('#mEditor.open')) openEditor(s.id); } },
      { el: '#results', titulo: 'Queda debajo de la original', texto: 'La versión la usás enseguida. Cuando hay internet le llega al encargado: si la aprueba, la ven todas las iglesias debajo de la original, con el nombre de tu congregación.', antes: () => cerrarFlot($('#mEditor'), true) }
    ] },
    { id: 'media', icono: '🖼', titulo: 'Imágenes, videos y fondos', desc: 'Subir fotos o videos y pasarlos en el proyector.', pasos: () => [
      { el: '[data-tab="media"]', titulo: 'Media', texto: 'Tocá <b>Media</b> para ver las imágenes y los videos.', antes: () => { cerrarTodo(); setTab('media'); } },
      { el: '#btnAddMedia', titulo: 'Subir', texto: 'Tocá <b>+ Subir</b> (o arrastrá los archivos). Los videos mejor en <b>MP4</b>.' },
      { el: '#mList', titulo: 'Pasarlos', texto: '<b>Un clic</b> para verlo, <b>doble clic</b> para pasarlo al proyector. Los fondos de la iglesia llegan solos cuando hay internet.' }
    ] },
    { id: 'paneles', icono: '↔', titulo: 'Agrandar o achicar los paneles', desc: 'Cambiar el tamaño de cada parte y usar las flechas.', pasos: () => [
      { el: '[data-split="L"]', titulo: 'Las barras', texto: 'Poné el mouse sobre una barra, <b>apretá y arrastrá</b>. Se agarra en <b>cualquier parte</b> de la barra y no tiene límite.', antes: cerrarTodo },
      { el: '#ewMain > .hsplit', titulo: 'Arriba y abajo', texto: 'Esta barra agranda o achica la parte de abajo (canciones, Biblia y media).' },
      { el: '[data-split="PV"]', titulo: 'Tamaño de la salida', texto: 'Esta agranda o achica la <b>Salida de vista previa</b>. En En vivo hay otra igual.' },
      { el: '#center', titulo: 'Las flechas', texto: 'Las flechas funcionan en el panel donde hiciste <b>clic</b> (tiene un borde azul y dice <b>“↑↓ acá”</b>).<br>En <b>Vista previa</b> las cuatro flechas solo mueven la selección: se proyecta con <b>doble clic</b>. En los demás paneles, <kbd>←</kbd> <kbd>→</kbd> y la barra espaciadora pasan las pantallas del proyector.' },
      { el: '[data-split="R"]', titulo: 'Volver al tamaño original', texto: '<b>Doble clic</b> en una barra y ese panel vuelve a su tamaño original.' }
    ] },
    { id: 'proyector', icono: '🖥', titulo: 'Conectar el proyector', desc: 'Que la letra salga en el proyector y no en la computadora.', pasos: () => [
      { el: null, titulo: 'Conectá el cable', texto: 'Enchufá el cable del proyector (<b>VGA</b> o HDMI) a la computadora.<br>Si el proyector muestra lo mismo que la computadora, apretá las teclas <kbd>Windows</kbd> + <kbd>P</kbd> y elegí <b>Extender</b>.', antes: cerrarTodo },
      { el: '#btnProj', titulo: 'Abrir proyector', texto: 'Tocá <b>Abrir proyector</b>. Se abre solo, a pantalla completa, en la <b>segunda pantalla</b> (el proyector).' },
      { el: '#btnSettings', titulo: '¿Salió en la pantalla equivocada?', texto: 'Entrá en <b>Configuración</b>.' },
      { el: '#sMonitor', titulo: 'Elegí el monitor', texto: 'Elegí acá el monitor del proyector. <b>Identificar pantallas</b> muestra un número grande en cada una. El programa lo recuerda.', antes: abrirConfig, despues: cerrarTodo }
    ] },
    { id: 'guardar', icono: '💾', titulo: 'Guardar y restablecer', desc: 'Que el programa quede como lo dejaste, o volverlo a como venía.', pasos: () => [
      { el: '#btnSave', titulo: 'Guardar', texto: 'Tocá <b>Guardar</b> (o <kbd>Ctrl</kbd>+<kbd>S</kbd>). Al volver a abrir el programa, queda <b>igual</b>: la lista, los paneles y lo que estabas viendo.', antes: cerrarTodo },
      { el: '#sReset', titulo: 'Restablecer', texto: 'Si algo quedó raro, en Configuración está <b>Restablecer el programa</b>: lo deja como recién instalado.', antes: abrirConfig },
      { el: null, titulo: 'Tranquilo', texto: 'Siempre <b>pregunta antes</b> de restablecer. Las <b>canciones nunca se borran</b>.', despues: cerrarTodo }
    ] },
    { id: 'pantalla', icono: '⬜', titulo: 'Forma de la pantalla, tamaño y diccionario', desc: 'Cuadrada o ancha, letra más grande y palabras del diccionario.', pasos: () => [
      { el: '#sFormato', titulo: 'Forma de la pantalla', texto: 'Elegí <b>Cuadrada</b> (como venía), 4:3, 16:9 o una <b>medida personalizada</b>. Todas las pantallas del programa se ven igual que el proyector.', antes: abrirConfig },
      { el: '#sEscMas', titulo: 'Tamaño de la letra', texto: '<b>A+</b> agranda la letra de <b>todas</b> las canciones; <b>A−</b> la achica. Si una canción tiene mucho texto, la letra se ajusta sola para que entre.' },
      { el: '#sAlin', titulo: 'Dónde va la letra', texto: 'A la izquierda, al centro o a la derecha; y arriba, en el medio o abajo.' },
      { el: '#sDicc', titulo: 'El diccionario', texto: 'Acá ves las palabras que agregaste. Podés <b>agregar</b> las que están bien escritas y <b>quitar</b> las que agregaste por error.', despues: cerrarTodo }
    ] },
    { id: 'ew', icono: '⇪', titulo: 'Traer canciones de EasyWorship', desc: 'Pasar las canciones de EasyWorship 2009 (o anteriores, 6 o 7).', pasos: () => [
      { el: '#btnEW', titulo: 'EasyWorship', texto: 'Cerrá EasyWorship y tocá <b>⇪ EasyWorship</b>.', antes: () => { cerrarTodo(); setTab('songs'); } },
      { el: '#ewPickDir', titulo: 'Elegí la carpeta', texto: 'Tocá acá y elegí la carpeta <b>Softouch</b> (normalmente en Documentos públicos). EasyWorship no se toca.', antes: () => { if (!$('#mEW.open')) abrirEW(); } },
      { el: null, titulo: 'Agregar', texto: 'Revisás la lista (las <b>nuevas</b> vienen marcadas) y tocás <b>Agregar</b>. Se envían solas a la central; las que ya están <b>no se repiten</b>.', despues: cerrarTodo }
    ] }
  ];
  const ADMIN = { id: 'admin', icono: '🛡', titulo: 'Para el encargado', desc: 'Publicar canciones y evitar copias repetidas.', pasos: () => [
    { el: '#btnAdmin', titulo: 'Administrador', texto: 'Acá ves las canciones que mandan las iglesias: <b>Recibidas</b>, Guardadas, Publicadas y Rechazadas.', antes: cerrarTodo },
    { el: null, titulo: 'Copias idénticas', texto: 'En <b>Copias idénticas</b> están las que llegaron con la misma letra que otra: <b>Descartar las copias</b> las saca de un toque. <b>Comparar</b> muestra dos canciones lado a lado.' },
    { el: null, titulo: 'Fondos, avisos y Biblias para todos', texto: 'En el Administrador, pestaña <b>Fondos, avisos y Biblias</b>: subí imágenes, videos, avisos o Biblias y les llegan solos a todas las iglesias cuando tienen internet, igual que las canciones. Ahí también podés escribir canciones nuevas para todos.' }
  ] };

  // ---------------- motor del recorrido ----------------
  let t = null; // { tema, pasos, i }
  const capa = { top: null, bot: null, izq: null, der: null, ring: null, bub: null };
  function armarCapa() {
    if (capa.bub) return;
    ['top', 'bot', 'izq', 'der'].forEach(k2 => { const d = document.createElement('div'); d.className = 'tour-block'; document.body.appendChild(d); capa[k2] = d; d.addEventListener('mousedown', e => { e.preventDefault(); e.stopPropagation(); }); });
    capa.ring = document.createElement('div'); capa.ring.className = 'tour-ring'; document.body.appendChild(capa.ring);
    capa.bub = document.createElement('div'); capa.bub.className = 'tour-bub'; document.body.appendChild(capa.bub);
    capa.bub.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.t === 'sig') siguiente(); else if (b.dataset.t === 'ant') mostrar(t.i - 1); else if (b.dataset.t === 'fin') terminar(); else if (b.dataset.t === 'otro') { terminar(); elegir(); }
    });
  }
  function quitarCapa() { Object.keys(capa).forEach(k2 => { if (capa[k2]) capa[k2].remove(); capa[k2] = null; }); }
  const visible = el => !!(el && el.getClientRects().length && el.offsetParent !== null);
  function buscar(p) {
    for (const sel of [p.el, p.alt]) { if (!sel) continue; const el = [...document.querySelectorAll(sel)].find(visible); if (el) return el; }
    return null;
  }
  let clicEl = null, clicFn = null;
  function soltarClic() { if (clicEl && clicFn) clicEl.removeEventListener('click', clicFn, true); clicEl = clicFn = null; }
  async function mostrar(i) {
    if (!t) return;
    if (i < 0) i = 0;
    soltarClic();
    if (i >= t.pasos.length) { final(); return; }
    t.i = i; const p = t.pasos[i];
    try { if (p.antes) await p.antes(); } catch (e) { console.warn(e); }
    await espera(160);
    if (!t) return;
    const el = buscar(p);
    if (el) { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); await espera(60); }
    t.el = el;
    capa.bub.innerHTML = `<div class="paso"><span>${esc(t.tema.titulo)} · paso ${i + 1} de ${t.pasos.length}</span><button class="x" data-t="fin" title="Salir del tutorial">Salir ✕</button></div>
      <h4>${p.titulo}</h4><p>${p.texto}</p>${p.hace ? `<div class="hace">👉 ${p.hace}</div>` : ''}
      <div class="tour-dots">${t.pasos.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</div>
      <div class="btns">${i ? '<button data-t="ant">◀ Atrás</button>' : ''}<span class="spacer"></span><button class="primary" data-t="sig">${i === t.pasos.length - 1 ? 'Terminar ✓' : 'Siguiente ▶'}</button></div>`;
    ubicar();
    if (p.clic && el) { clicEl = el; clicFn = () => setTimeout(() => { if (t && t.i === i) siguiente(); }, 350); el.addEventListener('click', clicFn, true); }
    setTimeout(() => capa.bub && capa.bub.querySelector('[data-t="sig"]')?.focus(), 30);
  }
  function siguiente() { if (!t) return; const p = t.pasos[t.i]; try { if (p && p.despues && t.i === t.pasos.length - 1) p.despues(); } catch (e) { console.warn(e); } mostrar(t.i + 1); }
  function ubicar() {
    if (!t || !capa.bub) return;
    const W = innerWidth, H = innerHeight, el = t.el && visible(t.el) ? t.el : null;
    const r = el ? el.getBoundingClientRect() : null, pad = 6;
    const R = r ? { x: Math.max(0, r.left - pad), y: Math.max(0, r.top - pad), w: Math.min(W, r.width + pad * 2), h: Math.min(H, r.height + pad * 2) } : { x: W / 2, y: H / 2, w: 0, h: 0 };
    const set = (d, x, y, w, h) => Object.assign(d.style, { left: x + 'px', top: y + 'px', width: Math.max(0, w) + 'px', height: Math.max(0, h) + 'px' });
    if (el) {
      set(capa.top, 0, 0, W, R.y); set(capa.bot, 0, R.y + R.h, W, H - R.y - R.h);
      set(capa.izq, 0, R.y, R.x, R.h); set(capa.der, R.x + R.w, R.y, W - R.x - R.w, R.h);
      set(capa.ring, R.x, R.y, R.w, R.h); capa.ring.style.display = '';
    } else {
      set(capa.top, 0, 0, W, H); set(capa.bot, 0, 0, 0, 0); set(capa.izq, 0, 0, 0, 0); set(capa.der, 0, 0, 0, 0); capa.ring.style.display = 'none';
    }
    const b = capa.bub, bw = b.offsetWidth, bh = b.offsetHeight, m = 14;
    let x, y;
    if (!el) { x = (W - bw) / 2; y = (H - bh) / 2; }
    else if (R.y + R.h + m + bh < H) { y = R.y + R.h + m; x = R.x + R.w / 2 - bw / 2; }
    else if (R.y - m - bh > 0) { y = R.y - m - bh; x = R.x + R.w / 2 - bw / 2; }
    else if (R.x + R.w + m + bw < W) { x = R.x + R.w + m; y = R.y + R.h / 2 - bh / 2; }
    else if (R.x - m - bw > 0) { x = R.x - m - bw; y = R.y + R.h / 2 - bh / 2; }
    else { x = W - bw - m; y = H - bh - m; }
    b.style.left = Math.max(m, Math.min(W - bw - m, x)) + 'px';
    b.style.top = Math.max(m, Math.min(H - bh - m, y)) + 'px';
  }
  function final() {
    soltarClic(); t.el = null;
    capa.bub.innerHTML = `<div class="paso"><span>${esc(t.tema.titulo)}</span></div><h4>¡Listo! 🎉</h4><p>Ya sabés: <b>${esc(t.tema.titulo.toLowerCase())}</b>.</p>
      <p class="muted" style="font-size:14px">Podés repetirlo cuando quieras desde <b>Tutoriales</b>.</p>
      <div class="btns"><button data-t="otro">Aprender otra cosa</button><span class="spacer"></span><button class="primary" data-t="fin">Cerrar</button></div>`;
    ubicar();
  }
  function terminar() {
    soltarClic();
    if (t) { const last = t.pasos[t.pasos.length - 1]; try { if (last && last.despues) last.despues(); } catch (e) { /* nada */ } }
    t = null; quitarCapa();
  }
  function iniciar(id) {
    const tema = temas().find(x => x.id === id); if (!tema) return;
    cerrarTodo(); armarCapa();
    t = { tema, pasos: tema.pasos(), i: 0, el: null };
    mostrar(0);
  }
  const temas = () => isAdmin() ? TEMAS.concat([ADMIN]) : TEMAS;

  // ---------------- "¿Qué querés aprender?" ----------------
  function elegir() {
    $('#mTut .dialog header h3').textContent = '📖 ¿Qué querés aprender?';
    $('#mTut .body').innerHTML = `<div style="overflow:auto;padding:2px 4px 8px">
      <p style="margin:0 0 16px;font-size:16px">Tocá un tema y el programa te muestra <b>paso a paso</b> dónde tocar. Podés salir cuando quieras.</p>
      <div class="tutpick">${temas().map(x => `<button class="tutcard" data-tour="${x.id}"><b>${x.icono} ${esc(x.titulo)}</b><span class="muted">${esc(x.desc)}</span><span class="st">${x.pasos().length} pasos · ▶ Empezar</span></button>`).join('')}</div>
      <p style="margin:18px 0 0"><button class="ghost" id="tutTexto">📄 Prefiero leer las explicaciones escritas</button></p></div>`;
    openModal('#mTut');
  }
  $('#mTut').addEventListener('click', e => {
    const c = e.target.closest('[data-tour]'); if (c) { iniciar(c.dataset.tour); return; }
    const tx = e.target.closest('[data-tut]'); if (tx) { tutSel = tx.dataset.tut; renderTut(); return; }
    if (e.target.id === 'tutTexto') {
      $('#mTut .dialog header h3').textContent = '📖 Explicaciones escritas';
      $('#mTut .body').innerHTML = '<div class="tutgrid"><div class="tutnav" id="tutNav"></div><div class="tutbody" id="tutBody"></div></div>';
      renderTut();
    }
  });
  // teclado: Enter o → siguiente, ← atrás, Esc sale (sin molestar si se está escribiendo)
  window.addEventListener('keydown', e => {
    if (!t) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); terminar(); return; }
    const escr = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT');
    if (escr) return;
    if (e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); e.stopImmediatePropagation(); siguiente(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopImmediatePropagation(); mostrar(t.i - 1); }
  }, true);
  window.addEventListener('resize', () => ubicar());
  setInterval(() => { if (t) ubicar(); }, 400); // si algo se mueve (una ventana que se abre), el resaltado lo sigue
  return { elegir, iniciar, terminar, temas, activo: () => !!t };
})();

// el botón Tutoriales y el de Inicio abren el selector de temas
$('#btnTut').onclick = () => Tour.elegir();
window.abrirTutorial = id => { if (id) Tour.iniciar(id); else Tour.elegir(); };
