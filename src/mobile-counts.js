(() => {
  if (window.BarStockMobileCounts) return;

  // ── Counts en el teléfono (Axel, 2026-11-29, lámina "Counts · phone", B) ──
  //
  // Sustituye a Time Machine: el botón redondo de la izquierda de la banda
  // (#mTime) ahora se llama Counts, lleva el icono del escritorio
  // (ti-list-numbers, la lista numerada) y abre una PANTALLA, no una hoja: la lista de
  // conteos y, al tocar uno, su reporte. "Time Machine" se queda para lo
  // que ya nombraba en la app, los respaldos de antes de borrar.
  //
  // Las cuentas, las frases y los porqués son los del escritorio
  // (count-report.js, una sola cuenta). Lo propio del teléfono:
  //   · cada producto es una TARJETA (la tabla del escritorio no cabe):
  //     nombre y píldora, la semana en una línea con el dinero a la
  //     derecha, la verificación en la misma tarjeta y la franja del porqué;
  //   · el reporte va en CUATRO pestañas bajo el resumen (Products, Check,
  //     Short & more, Trend): una a la vez, para que no sea una lista sin
  //     fin. Una tabla con scroll propio no sirve en el iPhone (un scroll
  //     dentro de otro);
  //   · las pestañas, del cristal de las demás (#mcTabs en la MISMA regla
  //     de #mhTabs en mobile-app.css), la elegida en cristal azul.
  //   · el lápiz de lo contado (Axel, 2026-12-12, lámina "Fix the
  //     count"): junto a "counted N", abre el teclado de count-arreglo.js;
  //     guardado, la tarjeta dice "✎ Fixed …".
  //   · las recetas de lo que se repite y probar un pour (Axel,
  //     2026-12-21, lámina "Counts · recipes and pour tries", opción A):
  //     cada producto de Keeps happening lleva su línea y abre su
  //     PANTALLA (dentro de ésta, con su atrás en la banda); Trying now
  //     sigue cada prueba. Las cuentas, las escrituras y el dibujo son de
  //     pour-tries.js, los mismos del escritorio.

  const CR = () => window.BarStockCountReport;
  // Undo restart (Axel, 2026-12-21, lámina "Counts · undo a restart", A):
  // la regla y las palabras viven en deshacer-reinicio.js, las mismas que
  // el escritorio. Aquí sólo la tarjeta y su toque.
  const U = () => window.BarStockUndoRestart;
  const PT = () => window.BarStockPourTries;
  const A = () => window.BarStockCountArreglo;
  // El PDF de todas las pruebas de pour, en la misma hoja de Export.
  const TP = () => window.BarStockPourTestsPdf;
  const M = () => window.BarStockMobile;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n1 = (v) => { const x = Math.round((Number(v) || 0) * 10) / 10; return Number.isInteger(x) ? String(x) : x.toFixed(1); };
  const firma = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + n1(Math.abs(v));
  const usd = (v) => CR().usd(v);
  const usdF = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + usd(v);
  // Live vs count, sus cascadas y sus totales: en dólares con el permiso
  // "Money" y en botellas sin él (Axel, 2026-12-03, lámina A), con la regla
  // y las gemelas (campo + 'B') de count-report, como el escritorio. "On
  // the shelf" sigue en dólares: ése sí lo pueden ver.
  const din = () => CR().veDinero();
  const cant = (v) => CR().cant(v);
  const cantF = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + cant(v);
  const lv = (o, k) => CR().val(o, k);
  const cero = () => (din() ? '$0' : '0 btl');
  const dur = (ms) => { const S = window.BarStockCountSession; return S && S.fmtDur ? S.fmtDur(ms) : Math.round(ms / 60000) + ' min'; };
  const dia = (iso, largo) => {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const md = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' });
    return largo ? d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'America/New_York' }) + ' ' + md : md;
  };
  const hora = (iso) => { const d = new Date(iso); return isNaN(d.getTime()) ? '' : d.toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }); };

  let _el = null, _base = null, _rep = null, _sel = null, _tab = 'prod', _q = '', _tq = 0;
  let _error = '', _cargando = false, _gen = 0, _quitarIrse = null;
  // Las pruebas de pour: la lectura de Keeps happening del reporte abierto
  // (_ptT) y el producto abierto (_prod, sus datos _pd y su borrador _pst).
  let _ptT = null, _ptCargando = false, _prod = null, _pd = null, _pst = null, _pdError = '', _ptGen = 0, _ocupado = false;

  // ── Leer ──
  async function cargarLista() {
    const g = ++_gen;
    _cargando = true; _error = ''; pintar();
    // Cuántas pruebas hay, para la hoja de Export (sin ninguna, no sale).
    if (TP()) TP().mirar();
    try { const b = await CR().lista(); if (g !== _gen) return; _base = b; }
    catch (e) { if (g !== _gen) return; _error = (e && e.message) || String(e); }
    _cargando = false; pintar();
  }
  async function abrirConteo(semana) {
    const g = ++_gen;
    _sel = semana; _rep = null; _tab = 'prod'; _q = ''; _cargando = true; _error = ''; olvidarPruebas(); pintar();
    try { const r = await CR().reporte(semana, _base); if (g !== _gen) return; _rep = r; }
    catch (e) { if (g !== _gen) return; _error = (e && e.message) || String(e); }
    _cargando = false; pintar();
    if (_el) _el.scrollTop = 0;
  }
  // Tras arreglar un producto: el mismo conteo, leído otra vez (lo contado
  // vive en live_expected y en las fotos), sin perder la pestaña, el
  // filtro ni dónde estaba.
  async function recargar() {
    if (!_sel) return;
    const g = ++_gen, sem = _sel, top = _el ? _el.scrollTop : 0;
    try {
      const b = await CR().lista();
      const r = await CR().reporte(sem, b);
      if (g !== _gen) return;
      _base = b; _rep = r;
    } catch (e) {
      if (g !== _gen) return;
      if (window.BarStockToast) window.BarStockToast.show('Fixed, but could not reload the count: ' + ((e && e.message) || e));
      return;
    }
    pintar();
    if (_el) _el.scrollTop = top;
  }
  function aLista() { _gen++; _sel = null; _rep = null; _error = ''; _cargando = false; olvidarPruebas(); pintar(); if (_el) _el.scrollTop = 0; if (!_base) cargarLista(); }

  // ── Las pruebas de pour (pour-tries.js) ──
  function olvidarPruebas() { _ptGen++; _ptT = null; _ptCargando = false; _prod = null; _pd = null; _pst = null; _pdError = ''; }
  async function cargarTrend() {
    if (!PT() || !_rep || _ptCargando) return;
    const g = ++_ptGen, rep = _rep;
    _ptCargando = true;
    try { const t = await PT().trend(rep, _base); if (g !== _ptGen) return; _ptT = t; }
    catch (e) { if (g !== _ptGen) return; _ptT = { lineas: {}, pruebas: [], error: (e && e.message) || String(e) }; }
    _ptCargando = false;
    if (_tab === 'trend' && !_prod) pintarConservando();
  }
  async function abrirProducto(item) {
    if (!PT() || !_rep) return;
    const g = ++_ptGen, top = _el ? _el.scrollTop : 0;
    _prod = item; _pd = null; _pst = null; _pdError = ''; _prod_top = top;
    pintar(); if (_el) _el.scrollTop = 0;
    try { const d = await PT().producto(_rep, _base, item); if (g !== _ptGen) return; _pd = d; _pst = PT().inicial(d); }
    catch (e) { if (g !== _ptGen) return; _pdError = (e && e.message) || String(e); }
    pintar();
  }
  let _prod_top = 0;
  function cerrarProducto() {
    _ptGen++; _prod = null; _pd = null; _pst = null; _pdError = ''; _ptT = null;
    pintar(); if (_el) _el.scrollTop = _prod_top;
  }
  function pintarConservando() { const top = _el ? _el.scrollTop : 0; pintar(); if (_el) _el.scrollTop = top; }
  const aviso = (t) => { if (window.BarStockToast) window.BarStockToast.show(t); };
  async function ptHacer(fn, ok) {
    if (_ocupado) return;
    _ocupado = true; pintarConservando();
    try { await fn(); if (ok) aviso(ok); }
    catch (e) { aviso((e && e.message) || String(e)); }
    _ocupado = false;
    // Lo que cambió se lee otra vez: el producto abierto y las líneas.
    _ptT = null;
    if (_prod) { const item = _prod; const g = ++_ptGen;
      try { const d = await PT().producto(_rep, _base, item); if (g === _ptGen) { _pd = d; _pst = PT().inicial(d, _pst && _pst.modo); } }
      catch (e) { if (g === _ptGen) _pdError = (e && e.message) || String(e); } }
    pintarConservando();
  }

  // La banda dice dónde estás y su atrás sabe a dónde volver: del reporte
  // a la lista, de la lista fuera.
  function banda() {
    const m = M();
    if (!m || !m.enBanda) return;
    if (_sel && _rep && _prod) {
      const x = (_rep.reincidentes || []).find(r => r.item === _prod);
      m.enBanda(_prod, x ? (x.lado === 'corto' ? 'short' : 'over') + ' ' + x.difs.length + ' counts in a row' : dia(_rep.fecha, true));
      if (m.alVolverBanda) m.alVolverBanda(() => cerrarProducto());
      botonExportar(false);
      return;
    } else if (_sel && _rep) {
      const R = _rep.resumen;
      m.enBanda(dia(_rep.fecha, true), `${R.productos} products · ${dur(R.activo)}${R.vs ? ' · ' + R.vs.txt : ''}`);
    } else m.enBanda('Counts', 'Active time, pauses not counted');
    if (m.alVolverBanda) m.alVolverBanda(() => (_sel ? aLista() : cerrar()));
    botonExportar(!!(_sel && _rep));
  }

  // ── Exportar (Axel, 2026-12-07, lámina "Count export", T2 en azul) ──
  // Dentro de un conteo, el botón redondo de la derecha de la banda deja
  // de ser la campana y pasa a ser ⤓, en el cristal azul de Done
  // (mobile-app.css, #mBand #mcExp): la campana se esconde, no se quita,
  // y vuelve al salir del reporte. Abre la hoja con PDF, Excel o los dos;
  // los archivos los arma count-export.js, el mismo del escritorio.
  function botonExportar(on) {
    const b = document.getElementById('mBand');
    let x = document.getElementById('mcExp');
    if (!on) { if (x) x.remove(); if (b) b.classList.remove('m-con-exp'); return; }
    const g = b && b.querySelector('.m-band-ico');
    if (!g || !window.BarStockCountExport) return;
    if (!x) {
      x = document.createElement('button');
      x.type = 'button'; x.className = 'm-ico'; x.id = 'mcExp';
      x.setAttribute('aria-label', 'Export this count');
      x.innerHTML = '<i class="ti ti-download" aria-hidden="true"></i>';
      x.addEventListener('click', hojaExportar);
      g.appendChild(x);
    }
    b.classList.add('m-con-exp');
  }
  function hojaExportar() {
    const X = window.BarStockCountExport;
    if (!X || !_rep || document.getElementById('mSheet')) return;
    const rep = _rep;
    // Mientras se elige PDF o Excel, sus librerías ya vienen en camino
    // (src/librerias.js: no se cargan al abrir la app).
    if (X.preparar) X.preparar();
    // Las pruebas de pour, aparte y con su título: no son de este conteo,
    // son de todos (Axel, 2026-12-28, opción 1 de la lámina).
    const base = _base, n = TP() ? TP().cuantas() : 0, tp = n ? TP().opcion(n) : null;
    if (n) TP().preparar(base);
    const hoja = document.createElement('div');
    hoja.className = 'm-sheet';
    // El id: las reglas de la hoja se apoyan en él para ganarle al radio
    // de app.css (cabecera de mobile-app.css).
    hoja.id = 'mSheet';
    hoja.innerHTML = `<div class="m-sheet-bg"></div>
      <div class="m-sheet-box" role="dialog" aria-label="Export this count">
        <div class="m-sheet-grip"></div>
        <div class="m-sheet-t">Export ${esc(dia(rep.fecha, true))}</div>
        ${X.OPCIONES.map(o => `<button type="button" class="m-sheet-op" data-exp="${esc(o.k)}"><span><i class="ti ${esc(o.icon)}" aria-hidden="true"></i> ${esc(o.label)}</span></button>`).join('')}
        ${tp ? `<div class="m-sheet-t">${esc(TP().TITULO)}</div>
        <button type="button" class="m-sheet-op" data-exp="pruebas"><span><i class="ti ${esc(tp.icon)}" aria-hidden="true"></i> ${esc(tp.label)}</span></button>` : ''}
      </div>`;
    document.body.appendChild(hoja);
    const cerrarH = () => hoja.remove();
    if (window.BarStockSheet) window.BarStockSheet.enganchar(hoja, cerrarH);
    hoja.querySelector('.m-sheet-bg').onclick = cerrarH;
    hoja.querySelectorAll('[data-exp]').forEach(op => {
      // Dentro del mismo toque: la hoja de compartir del iPhone sólo se
      // abre desde un gesto del usuario.
      op.onclick = () => {
        cerrarH();
        (op.dataset.exp === 'pruebas' ? TP().exportar(base) : X.exportar(rep, op.dataset.exp)).catch(e => {
          if (window.BarStockToast) window.BarStockToast.show('Could not export: ' + ((e && e.message) || e));
        });
      };
    });
  }

  // ── La lista ──
  function htmlDeshacer() {
    const e = U() && U().estadoYa ? U().estadoYa() : null;
    if (!e) return '';
    const x = U().textos(e);
    return `<div class="m-cnt-car am m-cnt-undo">
        <div class="m-cnt-k am">${esc(x.k)}</div>
        <div class="m-cnt-undo-t">${esc(x.titulo)}</div>
        <p class="m-cnt-p">${esc(x.cuerpo)}</p>
        <div class="pt-btns"><button type="button" class="pt-btn az" data-undo-restart="1"${_deshaciendo ? ' disabled' : ''}>${_deshaciendo ? 'Undoing…' : esc(x.boton)}</button></div>
      </div>`;
  }
  let _deshaciendo = false, _undoVisto = null, _undoFresco = true;
  // Se lee al pintar la lista; si cambia lo que hay que decir, se repinta.
  function mirarDeshacer() {
    if (!U() || !U().estado || _sel) return;
    const fresco = _undoFresco; _undoFresco = false;
    U().estado(fresco).then(e => { if (_el && !_sel && e !== _undoVisto) pintarConservando(); }).catch(() => {});
  }
  async function deshacerReinicio() {
    const e = U() && U().estadoYa();
    if (!e || _deshaciendo) return;
    const D = window.BarStockDialog;
    const ok = D && D.confirmar ? await D.confirmar(U().pregunta(e)) : false;
    if (!ok) return;
    _deshaciendo = true; pintarConservando();
    let r;
    try { r = await U().deshacer(); } catch (err) { r = { ok: false, error: (err && err.message) || String(err) }; }
    _deshaciendo = false;
    if (r.ok) aviso('Restart undone. ' + r.productos + ' products are back on hand.' + (r.aviso ? ' ' + r.aviso : ''));
    else aviso(r.error || 'Could not undo the restart.');
    _undoVisto = null;
    cargarLista();
  }

  function htmlLista() {
    const L = (_base && _base.conteos) || [];
    if (!L.length) return htmlDeshacer() + '<div class="m-cnt-nada"><b>No counts saved yet</b>Close a count and it shows up here, with its time and how far it was from Live.</div>';
    const u = L[0];
    const tramo = L.slice(0, 6).reverse();
    const max = Math.max.apply(null, tramo.map(x => x.activo)) || 1;
    const live = (x) => x.live
      ? (x.live.lejos ? `<span class="${lv(x.live, 'corto') > 0 ? 'am' : 'ok'}">${lv(x.live, 'corto') > 0 ? '−' + cant(lv(x.live, 'corto')) : '+' + cant(lv(x.live, 'sobra'))} · ${x.live.lejos} far</span>` : '<span class="ok">✓ all close</span>')
      : '<span class="gr">not saved</span>';
    const vs = (x) => x.vs ? `<span class="${x.vs.rapido ? 'ok' : x.vs.lento ? 'ma' : ''}">${x.vs.rapido ? '↘ ' : x.vs.lento ? '↗ ' : ''}${esc(x.vs.txt)}</span>` : `<span class="gr">${x.primero ? 'first saved' : ''}</span>`;
    return htmlDeshacer() + `
      <div class="m-cnt-car">
        <div class="m-cnt-k">Last count · ${esc(dia(u.fecha, true))}</div>
        <div class="m-cnt-big">${esc(dur(u.activo))}</div>
        ${u.vs ? `<div class="m-cnt-vs ${u.vs.rapido ? 'ok' : u.vs.lento ? 'ma' : ''}">${esc(u.vs.txt)} than the one before</div>` : ''}
        <div class="m-cnt-mini">
          <div><b>${u.botellas != null ? esc(n1(u.botellas)) : '—'}</b><span>bottles</span></div>
          <div><b>${u.porProducto ? esc(dur(u.porProducto)) : '—'}</b><span>per product</span></div>
          <div><b class="${u.live && lv(u.live, 'corto') > 0 ? 'am' : ''}">${u.live ? (lv(u.live, 'corto') > 0 ? '−' + cant(lv(u.live, 'corto')) : lv(u.live, 'sobra') > 0 ? '+' + cant(lv(u.live, 'sobra')) : cero()) : '—'}</b><span>Live vs count</span></div>
        </div>
        ${tramo.length > 1 ? `<div class="m-cnt-ch" aria-hidden="true">${tramo.map((x, i) => `<div><i class="${i === tramo.length - 1 ? 'on' : ''}" style="height:${Math.max(6, Math.round(x.activo / max * 100))}%"></i><small>${esc(dia(x.fecha))}</small></div>`).join('')}</div>` : ''}
      </div>
      ${L.map(x => `<button type="button" class="m-cnt-lc" data-cnt="${esc(x.semana)}">
        <b>${esc(dia(x.fecha, true))}${x.reconteos ? ` <small>+${x.reconteos} recount${x.reconteos === 1 ? '' : 's'}</small>` : ''}</b><span class="r">${live(x)}</span>
        <small>${x.botellas != null ? esc(n1(x.botellas)) + ' bottles · ' : ''}${esc(dur(x.activo))}</small><small class="r">${vs(x)}</small>
      </button>`).join('')}`;
  }

  // ── El reporte ──
  function difHtml(x) {
    if (x.estado === 'sinContar') return '<span class="m-cnt-dif e">not counted</span>';
    if (x.estado === 'even') return '<span class="m-cnt-dif z">✓ even</span>';
    if (x.estado === 'sinLive') return '<span class="m-cnt-dif g">no Live</span>';
    return `<span class="m-cnt-dif ${x.msg && x.msg.tono === 'ro' ? 'e' : x.dif < 0 ? 'm' : 'p'}">${esc(firma(x.dif))}</span>`;
  }
  // La semana del producto en una línea: tenía · entró · vendió → esperado ·
  // contado. Lo que no se sabe no se pone (sin el ciclo, sin esperado).
  function semanaDe(x) {
    if (x.estado === 'sinContar') return `had ${n1(x.tenia)} · not counted this time`;
    const p = [];
    if (x.tenia != null) p.push('had ' + n1(x.tenia));
    if (x.entro) p.push('+' + n1(x.entro));
    if (x.vendido) p.push('−' + n1(x.vendido));
    const esp = x.esperado != null ? ' → ' + n1(x.esperado) : '';
    return p.join(' · ') + esp + (x.contado != null ? ' · counted ' + n1(x.contado) : '');
  }
  function tarjeta(x) {
    const ck = x.check ? `<span class="m-cnt-ck">✓ ${esc(n1(x.check.n))} · ${esc(hora(x.check.at))}${x.check.by ? ' · ' + esc(x.check.by) : ''}</span>` : '';
    const lapiz = A() && A().tieneLapiz(x);
    const lp = lapiz ? ` <button type="button" class="m-fic-lapiz m-cnt-fix" data-fix="${esc(x.item)}" aria-label="Fix this count"><i class="ti ti-pencil" aria-hidden="true"></i></button>` : '';
    const fx = A() ? A().texto(x) : '';
    return `<div class="m-cnt-pr${x.msg && x.msg.tono === 'ro' ? ' ro' : ''}">
      <div class="m-cnt-t1"><b>${esc(x.item)}</b>${difHtml(x)}</div>
      <div class="m-cnt-fl"><span>${esc(semanaDe(x))}${lp}</span>${x.dinero && din() ? `<span class="usd ${x.dinero < 0 ? 'am' : 'ok'}">${esc(usdF(x.dinero))}</span>` : ''}</div>
      ${ck}
      ${x.msg ? `<div class="m-cnt-wy ${esc(x.msg.tono)}">${esc(x.msg.txt)}</div>` : ''}
      ${fx ? `<div class="m-fic-chk m-cnt-fixed"><span>${esc(fx)}</span>${lapiz ? `<button type="button" class="m-fic-chk-x" data-fix="${esc(x.item)}">Change</button>` : ''}</div>` : ''}
    </div>`;
  }

  function cascada(c) {
    if (!c) return '';
    const antesT = c.antesTodo != null ? c.antesTodo : c.antes;
    const max = Math.max(antesT, c.contadoTodo, c.esperado, 1);
    const h = (v) => Math.max(0, Math.round(Math.abs(v) / max * 100));
    const b = (tramos, et, t) => `<div><b>${t}</b><span class="m-cnt-pila">${tramos.map(([v, k]) => v > 0 ? `<i class="${k}" style="height:${Math.max(2, h(v))}%"></i>` : '').join('')}</span><span>${et}</span></div>`;
    return `<div class="m-cnt-car">
      <div class="m-cnt-k">${din() ? 'Where the money went' : 'Where the bottles went'}</div>
      <div class="m-cnt-cas">${b([[c.antesResto || 0, 'g'], [c.antes, 't']], 'Last', cant(antesT))}${b([[c.entroResto, 'g'], [c.entro, 'p']], 'In', '+' + cant(c.entro + c.entroResto))}${b([[c.vendido, 'n']], 'Sold', '−' + cant(c.vendido))}${b([[c.esperado, 't']], 'Expected', cant(c.esperado))}${b([[c.contadoResto, 'g'], [c.contado, 'on']], 'Counted', cant(c.contadoTodo))}</div>
      <p class="m-cnt-p">${CR().fraseCascada(c)}</p></div>`;
  }

  function tabProductos(r) {
    const q = _q.trim().toLowerCase();
    const fs = q ? r.filas.filter(x => x.item.toLowerCase().includes(q)) : r.filas;
    return `<label class="m-cnt-q"><i class="ti ti-search" aria-hidden="true"></i><input id="mcQ" type="search" autocomplete="off" spellcheck="false" placeholder="Product" value="${esc(_q)}"></label>
      <div class="m-cnt-lista">${fs.length ? fs.map(tarjeta).join('') : '<div class="m-cnt-nada">No product matches.</div>'}</div>`;
  }
  function tabCheck(r) {
    return r.revisar.length ? `<p class="m-cnt-p">These usually mean a bottle or a shelf was skipped, not a real miss.</p>${r.revisar.map(tarjeta).join('')}`
      : '<div class="m-cnt-nada">Nothing looks like a counting mistake.</div>';
  }
  function tabMas(r) {
    if (r.sinCiclo) return '<div class="m-cnt-nada">Needs Live vs count, saved since Nov 15.</div>';
    if (!r.cortos.length && !r.mas.length) return '<div class="m-cnt-nada">Nothing came out far from Live.</div>';
    return (r.cortos.length ? `<div class="m-cnt-k am m-cnt-sk">${r.cortos.length} short · −${cant(din() ? r.dineroCorto : r.botCorto)}</div>${r.cortos.map(tarjeta).join('')}` : '')
      + (r.mas.length ? `<div class="m-cnt-k ok m-cnt-sk">${r.mas.length} more · +${cant(din() ? r.dineroMas : r.botMas)}</div>${r.mas.map(tarjeta).join('')}` : '');
  }
  function tabTrend(r) {
    const S = r.semanas || [];
    const smax = Math.max.apply(null, S.map(x => Math.abs(lv(x, 'corto') > 0 ? lv(x, 'corto') : lv(x, 'sobra'))).concat([1]));
    const ult = S.length ? S[S.length - 1] : null;
    // Con pour-tries, cada producto lleva su línea y abre su pantalla
    // (sólo con Live vs count: sin el ciclo no hay qué comparar).
    const pt = PT() && !r.sinCiclo;
    const lin = (x) => (pt && _ptT && _ptT.lineas ? PT().htmlLinea(_ptT.lineas[x.item]) : '');
    const reinc = r.reincidentes.length
      ? r.reincidentes.map(x => `<div class="m-cnt-li${pt ? ' pt-fila' : ''}"${pt ? ` data-pt-prod="${esc(x.item)}" role="button" tabindex="0"` : ''}><div><b>${esc(x.item)}</b><div class="m-cnt-px">${x.difs.map(d => `<span>${esc(firma(d))}</span>`).join('')}</div>${lin(x)}</div><span class="${x.lado === 'corto' ? 'am' : 'ok'}">${x.lado === 'corto' ? 'short' : 'more'} · ${x.difs.length}</span></div>`).join('')
      : `<p class="m-cnt-p">${r.sinCiclo ? 'Needs Live vs count, saved since Nov 15.' : 'Nothing off on the same side ' + CR().SEGUIDAS + ' counts in a row.'}</p>`;
    // Las pruebas abiertas, sólo en el último conteo: son de ahora.
    const trying = pt && !r.siguiente && _ptT ? PT().htmlTrying(_base) : '';
    return cascada(din() ? r.cascada : r.cascadaB)
      + trying
      + `<div class="m-cnt-car"><div class="m-cnt-k">Keeps happening · ${r.reincidentes.length}</div>${reinc}</div>`
      + (S.length ? `<div class="m-cnt-car"><div class="m-cnt-k">Week after week</div>
        <div class="m-cnt-bars">${S.map(x => { const v = lv(x, 'corto') > 0 ? -lv(x, 'corto') : lv(x, 'sobra'); return `<div><b>${v ? cantF(v) : cero()}</b><i class="${x.este ? 'on' : ''}${v > 0 ? ' p' : ''}" style="height:${Math.max(4, Math.round(Math.abs(v) / smax * 100))}%"></i><span>${esc(dia(x.fin))}</span></div>`; }).join('')}</div>
        ${ult && ult.sinReceta ? `<p class="m-cnt-p"><b class="am">${ult.sinReceta} drinks sold without a recipe</b> this week: their recipes are empty in Settings › Toast › Recipes.</p><div class="m-cnt-px">${(ult.sinRecetaLista || []).map(x => `<span>${esc(x.nombre)} · ${esc(x.unidades)}</span>`).join('')}</div>` : ''}</div>` : '');
  }

  const TABS = [['prod', 'Products'], ['check', 'Check'], ['mas', 'Short & more'], ['trend', 'Trend']];
  function htmlProducto() {
    if (_pdError) return `<div class="m-cnt-nada mal"><b>Could not load ${esc(_prod)}</b>${esc(_pdError)}</div>`;
    if (!_pd) return '<div class="m-cnt-nada">Loading…</div>';
    const o = PT().htmlProducto(_pd, _pst || {}, { base: _base, recetas: !!(window.BarStockMobileSettings && window.BarStockMobileSettings.abrirPanel) });
    // Try this week: fijo sobre el menú, en el cristal azul de Done (la
    // misma regla que #msSave en mobile-app.css), con su hueco delante.
    return `<div class="m-pt">${o.html}</div>`
      + (o.puedeProbar ? `<div class="m-tx-hueco"></div><button type="button" id="mcTry"${o.hayCambio && !_ocupado ? '' : ' disabled'}>${_ocupado ? 'Saving…' : 'Try this week'}</button>` : '');
  }
  function htmlReporte(r) {
    if (_prod) return htmlProducto();
    const R = r.resumen;
    const cuenta = { check: r.revisar.length };
    const cuerpo = { prod: tabProductos, check: tabCheck, mas: tabMas, trend: tabTrend }[_tab](r);
    return `
      <div class="m-cnt-car${R.live && lv(R.live, 'corto') > 0 ? ' am' : ''}">
        <div class="m-cnt-big ${R.live && lv(R.live, 'corto') > 0 ? 'am' : ''}">${R.live ? (lv(R.live, 'corto') > 0 ? '−' + cant(lv(R.live, 'corto')) : lv(R.live, 'sobra') > 0 ? '+' + cant(lv(R.live, 'sobra')) : cero()) : esc(n1(R.botellas)) + ' bottles'}</div>
        <p class="m-cnt-p">${CR().frase(r)}</p>
        <div class="m-cnt-mini">
          <div><b>${esc(n1(R.botellas))}</b><span>bottles${R.botellasAntes != null ? ' · ' + esc(firma(R.botellas - R.botellasAntes)) : ''}</span></div>
          <div><b>${usd(R.valor)}</b><span>on the shelf</span></div>
          <div><b class="${R.cortos ? 'am' : ''}">${R.cortos} · ${R.mas}</b><span>short · more</span></div>
        </div>
      </div>
      <div class="m-sx-tabs" id="mcTabs" role="tablist">${TABS.map(([k, t]) => `<button type="button" role="tab" data-tab="${k}" class="${_tab === k ? 'on' : ''}" aria-selected="${_tab === k}">${t}${cuenta[k] ? `<em>${cuenta[k]}</em>` : ''}</button>`).join('')}</div>
      <div class="m-cnt-cuerpo">${cuerpo}</div>`;
  }

  function pintar() {
    if (!_el) return;
    let html;
    if (_error) html = `<div class="m-cnt-nada mal"><b>Could not load the counts</b>${esc(_error)}</div>`;
    else if (_cargando || (!_sel && !_base) || (_sel && !_rep)) html = '<div class="m-cnt-nada">Loading…</div>';
    else html = _sel ? htmlReporte(_rep) : htmlLista();
    if (!_sel) _undoVisto = U() && U().estadoYa ? U().estadoYa() : null;
    _el.innerHTML = html;
    banda();
    if (!_sel && !_cargando && _base) mirarDeshacer();
    if (_sel && _rep && _tab === 'trend' && !_prod && !_ptT && !_ptCargando && PT() && !_rep.sinCiclo) cargarTrend();
  }
  // Al escribir en el filtro, sólo la lista: rehacer el campo le quitaría
  // el teclado.
  function pintarLista() {
    const l = _el && _el.querySelector('.m-cnt-lista');
    if (!l || !_rep) return pintar();
    const d = document.createElement('div');
    d.innerHTML = tabProductos(_rep);
    l.replaceWith(d.querySelector('.m-cnt-lista'));
  }

  function alTocar(ev) {
    if (PT() && _rep) {
      const pp = ev.target.closest('[data-pt-prod]');
      if (pp) return abrirProducto(pp.dataset.ptProd);
      const st = ev.target.closest('[data-pt-step]');
      if (st && _pd) { const i = st.dataset.ptStep.lastIndexOf(':'); _pst = PT().mover(_pd, _pst || {}, st.dataset.ptStep.slice(0, i), Number(st.dataset.ptStep.slice(i + 1))); return pintarConservando(); }
      const md = ev.target.closest('[data-pt-modo]');
      if (md && _pd) { _pst = PT().inicial(_pd, md.dataset.ptModo); return pintarConservando(); }
      if (ev.target.closest('#mcTry') && _pd && _pst) { const d = _pd, b = _pst.borrador; return ptHacer(() => PT().probar(d, b), 'Trying it this week. The next count will tell.'); }
      const dc = ev.target.closest('[data-pt-dec]');
      if (dc) { const [id, k] = dc.dataset.ptDec.split(':'); return ptHacer(() => PT().decidir(id, k, _base, _rep), k === 'next' ? 'Next step saved. The next count will tell.' : k === 'keep' ? 'Kept.' : 'Back to how it was.'); }
      if (ev.target.closest('[data-pt-recetas]')) { const S = window.BarStockMobileSettings; if (S && S.abrirPanel) S.abrirPanel('toastrecipes'); return; }
    }
    if (ev.target.closest('[data-undo-restart]')) return deshacerReinicio();
    const fx = ev.target.closest('[data-fix]');
    if (fx) { if (_rep && A()) A().abrir(_rep, fx.dataset.fix, recargar); return; }
    const f = ev.target.closest('[data-cnt]');
    if (f) return abrirConteo(f.dataset.cnt);
    const t = ev.target.closest('[data-tab]');
    if (t && t.dataset.tab !== _tab) { _tab = t.dataset.tab; pintar(); }
  }
  function alTecla(ev) {
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.closest && ev.target.closest('[data-pt-prod]')) { ev.preventDefault(); alTocar(ev); }
  }
  function alEscribir(ev) {
    if (ev.target.id !== 'mcQ') return;
    _q = ev.target.value;
    clearTimeout(_tq);
    _tq = setTimeout(() => { _tq = 0; pintarLista(); }, 120);
  }

  function cerrar() {
    _gen++;
    if (_el) _el.remove();
    _el = null; _sel = null; _rep = null; olvidarPruebas();
    if (_quitarIrse) { _quitarIrse(); _quitarIrse = null; }
    botonExportar(false);
    const m = M();
    if (m && m.salirBanda) m.salirBanda();
    if (m && m.sinPestana) m.sinPestana(false);
    pintarBoton();
  }

  function abrir() {
    if (_el) return;
    const donde = document.getElementById('mScreens') || document.body;
    _el = document.createElement('div');
    // No .m-cnt: es la clase del contador de Do we have (ver mobile-app.css).
    _el.className = 'm-conteos';
    _el.addEventListener('click', alTocar);
    _el.addEventListener('input', alEscribir);
    _el.addEventListener('keydown', alTecla);
    donde.appendChild(_el);
    // Cualquier pestaña la cierra y lleva a la suya, y ninguna se enciende
    // mientras esté abierta: no es de ninguna (como Running out).
    const m = M();
    if (m && m.alIrse) _quitarIrse = m.alIrse(cerrar);
    if (m && m.sinPestana) m.sinPestana(true);
    pintarBoton();
    // La lista se lee cada vez: un conteo recién cerrado tiene que salir.
    // Lo de Undo restart, también (una orden nueva cambia lo que dice).
    _sel = null; _rep = null; _undoFresco = true;
    cargarLista();
  }
  function alternar() { if (_el) cerrar(); else abrir(); }

  // El botón de la banda: encendido mientras la pantalla está abierta.
  function pintarBoton() {
    const b = document.getElementById('mTime');
    if (!b) return;
    b.classList.toggle('m-tm-on', !!_el);
    b.setAttribute('aria-expanded', _el ? 'true' : 'false');
  }

  window.BarStockMobileCounts = { abrir, cerrar, alternar, abierta: () => !!_el, abrirConteo, aLista,
    _estado: () => ({ sel: _sel, tab: _tab, rep: _rep, base: _base, prod: _prod, pd: _pd, pst: _pst, ptT: _ptT }), _recargar: recargar,
    abrirProducto, cerrarProducto };
})();
