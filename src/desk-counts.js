(() => {
  if (window.BarStockDeskCounts) return;

  // ── Reports › Counts en el escritorio (Axel, 2026-11-27) ──
  //
  // La lista es la opción B de la lámina "Counts · desktop" (velocidad y
  // exactitud: cada conteo con su tiempo y su Live vs count); tocar uno
  // abre su REPORTE, el de las láminas que siguieron ("en modo reporte,
  // fácil de entender pero mostrando información útil"; "sin que esto se
  // convierta en una lista infinita"):
  //   1. el resumen junto a "a dónde se fue el dinero" (la cascada);
  //   2. la tabla de todos los productos con SU scroll (la página no
  //      crece), la diferencia en una píldora, el dinero aparte, la
  //      verificación de la semana en su columna, en la misma línea, y
  //      bajo el producto la franja de lo que podría ser;
  //   3. lo que parece un error al contar, lo corto y lo de más, lo que se
  //      repite, lado a lado;
  //   4. semana tras semana.
  // Las cuentas y la lectura son de count-report.js (las usará también el
  // teléfono). Sólo escribe el lápiz de lo
  // contado (Axel, 2026-12-12, lámina "Fix the count"): en COUNTED, abre
  // el teclado de count-arreglo.js, el mismo del teléfono.
  //
  // Las recetas de lo que se repite y probar un pour (Axel, 2026-12-21,
  // lámina "Counts · recipes and pour tries", opción A): cada producto de
  // Keeps happening lleva su línea y abre su PANEL a la derecha, con las
  // recetas, Try this week y su historial; "Trying now" sigue cada prueba.
  // Todo de pour-tries.js, lo mismo del teléfono.
  //
  // Sin "Recount": no hay forma de abrir el panel de una botella fuera de
  // un conteo activo (CLAUDE.md, pendientes); un botón que no lo hace
  // sería una afordancia que miente.

  const CR = () => window.BarStockCountReport;
  const PT = () => window.BarStockPourTries;
  const A = () => window.BarStockCountArreglo;
  // El PDF de todas las pruebas de pour, en el mismo menú de Export.
  const TP = () => window.BarStockPourTestsPdf;
  const DH = () => window.BarStockDeskHeader;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n1 = (v) => { const x = Math.round((Number(v) || 0) * 10) / 10; return Number.isInteger(x) ? String(x) : x.toFixed(1); };
  const firma = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + n1(Math.abs(v));
  const fmtUsd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  const usd = (v) => fmtUsd.format(Math.abs(Number(v) || 0));
  const usdF = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + usd(v);
  // Live vs count, sus cascadas y sus totales: en dólares con el permiso
  // "Money" y en botellas sin él (Axel, 2026-12-03, lámina A). La regla y
  // las gemelas en botellas (campo + 'B') son de count-report. "On the
  // shelf" sigue en dólares: ése sí lo pueden ver.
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
    // "Sun Nov 23", sin la coma que pone toLocaleDateString con el día.
    return largo ? d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'America/New_York' }) + ' ' + md : md;
  };
  const avisar = (t) => { if (window.BarStockToast) window.BarStockToast.show(t); else alert(t); };
  const hora = (iso) => { const d = new Date(iso); return isNaN(d.getTime()) ? '' : d.toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }); };

  let _sec = null, _base = null, _rep = null, _sel = null, _error = '', _cargando = false;
  let _q = '', _tq = 0, _orden = 'pide', _solo = false, _gen = 0;
  let _ptT = null, _ptCargando = false, _prod = null, _pd = null, _pst = null, _pdError = '', _ptGen = 0, _ocupado = false;

  const abierta = () => !!(_sec && _sec.classList.contains('bs-active-section'));

  // ── Undo restart (Axel, 2026-12-21, lámina "Counts · undo a restart",
  // A): la tarjeta de arriba de la lista. La regla, la cuenta y las
  // palabras son de deshacer-reinicio.js, las mismas del teléfono.
  const U = () => window.BarStockUndoRestart;
  let _deshaciendo = false, _undoVisto = null, _undoFresco = true;
  function htmlDeshacer() {
    const e = U() && U().estadoYa ? U().estadoYa() : null;
    if (!e) return '';
    const x = U().textos(e);
    return `<div class="dkn-car am2 dkn-undo">
        <div class="dkn-undo-tx"><div class="dkn-k am">${esc(x.k)}</div>
          <b class="dkn-undo-t">${esc(x.titulo)}</b>
          <p class="dkn-p">${esc(x.cuerpo)}</p></div>
        <div class="pt-btns"><button type="button" class="pt-btn az" data-undo-restart="1"${_deshaciendo ? ' disabled' : ''}>${_deshaciendo ? 'Undoing…' : esc(x.boton)}</button></div>
      </div>`;
  }
  function mirarDeshacer() {
    if (!U() || !U().estado || _sel) return;
    const fresco = _undoFresco; _undoFresco = false;
    U().estado(fresco).then(e => { if (abierta() && !_sel && e !== _undoVisto) pintar(); }).catch(() => {});
  }
  async function deshacerReinicio() {
    const e = U() && U().estadoYa();
    if (!e || _deshaciendo) return;
    const D = window.BarStockDialog;
    const ok = D && D.confirmar ? await D.confirmar(U().pregunta(e)) : false;
    if (!ok) return;
    _deshaciendo = true; pintar();
    let r;
    try { r = await U().deshacer(); } catch (err) { r = { ok: false, error: (err && err.message) || String(err) }; }
    _deshaciendo = false;
    avisar(r.ok ? 'Restart undone. ' + r.productos + ' products are back on hand.' + (r.aviso ? ' ' + r.aviso : '')
      : (r.error || 'Could not undo the restart.'));
    _undoVisto = null;
    cargarLista();
  }
  const caja = () => _sec && _sec.querySelector('#dkCnt');

  // ── Leer ──
  async function cargarLista() {
    const g = ++_gen;
    _cargando = true; _error = ''; pintar();
    // Cuántas pruebas hay, para el menú de Export (sin ninguna, no sale).
    if (TP()) TP().mirar();
    try { const b = await CR().lista(); if (g !== _gen) return; _base = b; }
    catch (e) { if (g !== _gen) return; _error = (e && e.message) || String(e); }
    _cargando = false; pintar();
  }
  async function abrirConteo(semana) {
    const g = ++_gen;
    _sel = semana; _rep = null; _q = ''; _solo = false; _orden = 'pide'; _cargando = true; _error = ''; olvidarPruebas(); pintar();
    try { const r = await CR().reporte(semana, _base); if (g !== _gen) return; _rep = r; }
    catch (e) { if (g !== _gen) return; _error = (e && e.message) || String(e); }
    _cargando = false; pintar();
    const c = caja(); if (c && window.scrollTo) window.scrollTo(0, 0);
  }
  // Tras arreglar un producto: el mismo conteo, leído otra vez, sin
  // perder el filtro, el orden ni dónde estaba.
  async function recargar() {
    if (!_sel) return;
    const g = ++_gen, sem = _sel, top = window.scrollY || 0;
    const t0 = caja() && caja().querySelector('.dkn-sc'), tTop = t0 ? t0.scrollTop : 0;
    try {
      const b = await CR().lista();
      const r = await CR().reporte(sem, b);
      if (g !== _gen) return;
      _base = b; _rep = r;
    } catch (e) {
      if (g !== _gen) return;
      avisar('Fixed, but could not reload the count: ' + ((e && e.message) || e));
      return;
    }
    pintar();
    const t1 = caja() && caja().querySelector('.dkn-sc');
    if (t1) t1.scrollTop = tTop;
    if (window.scrollTo) window.scrollTo(0, top);
  }
  function aLista() { _gen++; _sel = null; _rep = null; _error = ''; _cargando = false; olvidarPruebas(); pintar(); if (!_base) cargarLista(); }

  // ── Las pruebas de pour (pour-tries.js) ──
  function olvidarPruebas() { _ptGen++; _ptT = null; _ptCargando = false; _prod = null; _pd = null; _pst = null; _pdError = ''; }
  async function cargarTrend() {
    if (!PT() || !_rep || _ptCargando) return;
    const g = ++_ptGen, rep = _rep;
    _ptCargando = true;
    try { const t = await PT().trend(rep, _base); if (g !== _ptGen) return; _ptT = t; }
    catch (e) { if (g !== _ptGen) return; _ptT = { lineas: {}, pruebas: [], error: (e && e.message) || String(e) }; }
    _ptCargando = false;
    pintarQuieto();
  }
  async function abrirProducto(item) {
    if (!PT() || !_rep) return;
    const g = ++_ptGen;
    _prod = item; _pd = null; _pst = null; _pdError = '';
    pintarQuieto();
    try { const d = await PT().producto(_rep, _base, item); if (g !== _ptGen) return; _pd = d; _pst = PT().inicial(d); }
    catch (e) { if (g !== _ptGen) return; _pdError = (e && e.message) || String(e); }
    pintarQuieto();
  }
  function cerrarProducto() { _ptGen++; _prod = null; _pd = null; _pst = null; _pdError = ''; _ptT = null; pintarQuieto(); }
  // Repintar sin perder dónde estaba la página, la tabla ni el panel.
  function pintarQuieto() {
    const c = caja(), top = window.scrollY || 0;
    const t0 = c && c.querySelector('.dkn-sc'), tTop = t0 ? t0.scrollTop : 0;
    const p0 = c && c.querySelector('.pt-panel-cuerpo'), pTop = p0 ? p0.scrollTop : 0;
    pintar();
    const c1 = caja();
    const t1 = c1 && c1.querySelector('.dkn-sc'); if (t1) t1.scrollTop = tTop;
    const p1 = c1 && c1.querySelector('.pt-panel-cuerpo'); if (p1) p1.scrollTop = pTop;
    if (window.scrollTo) window.scrollTo(0, top);
  }
  async function ptHacer(fn, ok) {
    if (_ocupado) return;
    _ocupado = true; pintarQuieto();
    try { await fn(); if (ok) avisar(ok); }
    catch (e) { avisar((e && e.message) || String(e)); }
    _ocupado = false; _ptT = null;
    if (_prod) { const item = _prod; const g = ++_ptGen;
      try { const d = await PT().producto(_rep, _base, item); if (g === _ptGen) { _pd = d; _pst = PT().inicial(d, _pst && _pst.modo); } }
      catch (e) { if (g === _ptGen) _pdError = (e && e.message) || String(e); } }
    pintarQuieto();
  }
  function htmlPanel() {
    if (!_prod) return '';
    const x = (_rep.reincidentes || []).find(r => r.item === _prod);
    let cuerpo, pie = '';
    if (_pdError) cuerpo = `<p class="dkn-nd ma">${esc(_pdError)}</p>`;
    else if (!_pd) cuerpo = '<p class="dkn-nd">Loading…</p>';
    else {
      const o = PT().htmlProducto(_pd, _pst || {}, { base: _base, recetas: false });
      cuerpo = o.html;
      if (o.puedeProbar) pie = `<div class="pt-panel-pie"><button type="button" class="pt-btn az" id="dknTry"${o.hayCambio && !_ocupado ? '' : ' disabled'}>${_ocupado ? 'Saving…' : 'Try this week'}</button><button type="button" class="pt-btn" data-pt-cerrar="1">Cancel</button></div>`;
    }
    return `<aside class="pt-panel" aria-label="${esc(_prod)}">
      <div class="pt-panel-cab"><div><b>${esc(_prod)}</b><span>${x ? (x.lado === 'corto' ? 'short' : 'over') + ' ' + x.difs.length + ' counts in a row' : ''}</span></div>
        <button type="button" class="pt-x" data-pt-cerrar="1" aria-label="Close"><i class="ti ti-x" aria-hidden="true"></i></button></div>
      <div class="pt-panel-cuerpo">${cuerpo}</div>${pie}</aside>`;
  }

  // ── La lista (opción B) ──
  function htmlLista() {
    const L = (_base && _base.conteos) || [];
    if (!L.length) return htmlDeshacer() + '<div class="dkn-nada"><i class="ti ti-list-numbers" aria-hidden="true"></i><b>No counts saved yet</b><small>Close a count and it shows up here, with its time and how far it was from Live.</small></div>';
    const u = L[0];
    const tramo = L.slice(0, 12).reverse();
    const max = Math.max.apply(null, tramo.map(x => x.activo)) || 1;
    const live = (x) => x.live
      ? (x.live.lejos ? `<span class="${lv(x.live, 'corto') > 0 ? 'am' : 'ok'}">${lv(x.live, 'corto') > 0 ? '−' + cant(lv(x.live, 'corto')) : '+' + cant(lv(x.live, 'sobra'))} · ${x.live.lejos} far</span>` : '<span class="ok">✓ all close</span>')
      : '<span class="gr">not saved</span>';
    const vs = (x) => x.vs ? `<span class="${x.vs.rapido ? 'ok' : x.vs.lento ? 'ma' : ''}">${x.vs.rapido ? '↘ ' : x.vs.lento ? '↗ ' : ''}${esc(x.vs.txt)}</span>` : `<span class="gr">${x.primero ? 'first saved' : '—'}</span>`;
    return htmlDeshacer() + `
      <div class="dkn-cab">
        <div><div class="dkn-k">Last count · ${esc(dia(u.fecha, true))}</div><div class="dkn-big">${esc(dur(u.activo))}</div>
          ${u.vs ? `<div class="dkn-vs ${u.vs.rapido ? 'ok' : u.vs.lento ? 'ma' : ''}">${esc(u.vs.txt)} than the one before</div>` : ''}</div>
        <div class="dkn-m"><b>${u.botellas != null ? esc(n1(u.botellas)) : '—'}</b><span>bottles</span></div>
        <div class="dkn-m"><b>${u.porProducto ? esc(dur(u.porProducto)) : '—'}</b><span>per product</span></div>
        <div class="dkn-m"><b class="${u.live && lv(u.live, 'corto') > 0 ? 'am' : ''}">${u.live ? (lv(u.live, 'corto') > 0 ? '−' + cant(lv(u.live, 'corto')) : lv(u.live, 'sobra') > 0 ? '+' + cant(lv(u.live, 'sobra')) : cero()) : '—'}</b><span>Live vs count</span></div>
        <div class="dkn-ch" aria-hidden="true">${tramo.map((x, i) => `<div><i class="${i === tramo.length - 1 ? 'on' : ''}" style="height:${Math.max(6, Math.round(x.activo / max * 100))}%"></i><small>${esc(dia(x.fecha))}</small></div>`).join('')}</div>
      </div>
      <div class="dkn-cols dkn-lc"><span>COUNT</span><span>ACTIVE</span><span>BOTTLES</span><span>PER PRODUCT</span><span>VS THE ONE BEFORE</span><span>LIVE VS COUNT</span></div>
      ${L.map(x => `<button type="button" class="dkn-fila dkn-lc" data-cnt="${esc(x.semana)}">
        <span><b>${esc(dia(x.fecha, true))}</b>${x.reconteos ? `<small>+${x.reconteos} recount${x.reconteos === 1 ? '' : 's'}</small>` : ''}</span>
        <span class="n">${esc(dur(x.activo))}</span><span class="n">${x.botellas != null ? esc(n1(x.botellas)) : '<span class="gr">—</span>'}</span><span class="n">${x.porProducto ? esc(dur(x.porProducto)) : '—'}</span>
        <span class="n">${vs(x)}</span><span class="n">${live(x)}</span></button>`).join('')}`;
  }

  // ── El reporte de un conteo ──
  // La frase del resumen y la de la cascada viven en count-report.js:
  // las dice igual el teléfono.
  const frase = (r) => CR().frase(r);

  // A dónde se fue el dinero, con el conteo ENTERO (Axel, 2026-11-29,
  // lámina A: "counted 5873? nunca he tenido un conteo de 5 mil"). Cada
  // barra apila lo que Toast vende (de color: lo que tiene esperado) y el
  // resto (gris, sin Live); vendido y esperado son sólo de lo de Toast.
  // Arriba de cada barra, su total: Last count y Counted son los del
  // conteo entero, los mismos de "on the shelf".
  function cascada(c) {
    if (!c) return '';
    const antesT = c.antesTodo != null ? c.antesTodo : c.antes;
    const entroT = c.entro + c.entroResto;
    const max = Math.max(antesT, c.contadoTodo, c.esperado, 1);
    const h = (v) => Math.max(0, Math.round(Math.abs(v) / max * 100));
    const b = (tramos, et, t, cl) => `<div><b>${t}</b><span class="dkn-pila${cl ? ' ' + cl : ''}">${tramos.map(([v, k]) => v > 0 ? `<i class="${k}" style="height:${Math.max(2, h(v))}%"></i>` : '').join('')}</span><span>${et}</span></div>`;
    const resto = (c.contadoResto || 0) > 0 || (c.antesResto || 0) > 0;
    return `<div class="dkn-car dkn-wf">
      <div class="dkn-k dkn-kr"><span>${din() ? 'Where the money went' : 'Where the bottles went'}</span>${resto ? '<span class="dkn-ley"><i class="t"></i>Toast sells it <i class="g"></i>no Live</span>' : ''}</div>
      <div class="dkn-cas">${b([[c.antesResto || 0, 'g'], [c.antes, 't']], 'Last count', cant(antesT))}${b([[c.entroResto, 'g'], [c.entro, 'p']], 'Came in', '+' + cant(entroT))}${b([[c.vendido, 'n']], 'Sold in Toast', '−' + cant(c.vendido))}${b([[c.esperado, 't']], 'Expected', cant(c.esperado), 'sol')}${b([[c.contadoResto, 'g'], [c.contado, 'on']], 'Counted', cant(c.contadoTodo))}</div>
      <p class="dkn-p">${CR().fraseCascada(c)}</p></div>`;
  }

  function difHtml(x) {
    if (x.estado === 'sinContar') return '<span class="dkn-dif e">not counted</span>';
    if (x.estado === 'even') return '<span class="dkn-dif z"><i class="ti ti-check" aria-hidden="true"></i> even</span>';
    if (x.estado === 'sinLive') return '<span class="gr">no Live</span>';
    return `<span class="dkn-dif ${x.msg && x.msg.tono === 'ro' ? 'e' : x.dif < 0 ? 'm' : 'p'}">${esc(firma(x.dif))}</span>`;
  }
  const filaHtml = (x) => {
    const d = (v) => (v == null ? '<span class="gr">—</span>' : esc(n1(v)));
    const lapiz = A() && A().tieneLapiz(x);
    const fx = A() ? A().texto(x) : '';
    const ck = x.check ? `<span class="dkn-ck"><i class="ti ti-check" aria-hidden="true"></i> ${esc(n1(x.check.n))} · ${esc(hora(x.check.at).split(' ')[0])}<span class="ckx"> ${esc(hora(x.check.at).split(' ').slice(1).join(' '))}${x.check.by ? ' · ' + esc(x.check.by) : ''}</span></span>` : '<span class="gr">—</span>';
    return `<div class="dkn-tr${x.msg || fx ? ' cw' : ''}" role="row">
      <span class="nm"><b>${esc(x.item)}</b></span><span>${d(x.tenia)}</span><span>${x.entro == null ? '<span class="gr">—</span>' : (x.entro > 0 ? '+' : '') + esc(n1(x.entro))}</span>
      <span>${x.vendido == null ? '<span class="gr">—</span>' : (x.vendido > 0 ? '−' : '') + esc(n1(x.vendido))}</span><span>${d(x.esperado)}</span><span class="c">${d(x.contado)}${lapiz ? `<button type="button" class="dkn-fix" data-fix="${esc(x.item)}" aria-label="Fix this count" title="Fix this count"><i class="ti ti-pencil" aria-hidden="true"></i></button>` : ''}</span>
      <span>${difHtml(x)}</span>${din() ? `<span class="usd ${x.dinero < 0 ? 'am' : x.dinero > 0 ? 'ok' : ''}">${x.dinero ? esc(usdF(x.dinero)) : '<span class="gr">—</span>'}</span>` : ''}<span>${ck}</span>
      ${x.msg ? `<span class="dkn-wy ${esc(x.msg.tono)}">${esc(x.msg.txt)}</span>` : ''}
      ${fx ? `<span class="dkn-fx"><span>${esc(fx)}</span>${lapiz ? `<button type="button" class="dkn-lk" data-fix="${esc(x.item)}">Change</button>` : ''}</span>` : ''}</div>`;
  };

  function filasVistas(r) {
    let fs = r.filas.slice();
    if (_solo) fs = fs.filter(x => x.estado === 'corto' || x.estado === 'mas');
    const q = _q.trim().toLowerCase();
    if (q) fs = fs.filter(x => x.item.toLowerCase().includes(q));
    const by = {
      pide: null,
      dinero: (a, b) => (a.dinero || 0) - (b.dinero || 0),
      dif: (a, b) => (a.dif == null ? 1e9 : a.dif) - (b.dif == null ? 1e9 : b.dif),
      nombre: (a, b) => a.item.localeCompare(b.item),
      contado: (a, b) => (b.contado || 0) - (a.contado || 0)
    }[_orden === 'dinero' && !din() ? 'dif' : _orden];
    if (by) fs.sort(by);
    return fs;
  }

  function htmlReporte(r) {
    const R = r.resumen;
    const fs = filasVistas(r);
    // Sin Money, sin la columna del dinero (la diferencia ya va en botellas).
    const tabla = `<div class="dkn-tb${din() ? '' : ' sin-din'}" role="table" aria-label="Every product">
      <div class="dkn-sc"><div class="dkn-tr dkn-th" role="row"><span>PRODUCT</span><span>HAD</span><span>IN</span><span>SOLD</span><span>EXPECTED</span><span>COUNTED</span><span>DIFFERENCE</span>${din() ? '<span>$</span>' : ''}<span>CHECKED</span></div>
      ${fs.length ? fs.map(filaHtml).join('') : '<p class="dkn-vacio">No product matches.</p>'}</div>
      <div class="dkn-pie"><span>${fs.length} of ${r.filas.length} products${_solo ? ' · short and more only · <button type="button" class="dkn-lk" data-cnt-acc="todos">Show all</button>' : ''}</span>
        <span class="lg"><span class="dkn-dif z"><i class="ti ti-check" aria-hidden="true"></i> even</span> within the rule</span><span class="lg"><span class="dkn-dif m">−</span> short</span><span class="lg"><span class="dkn-dif p">+</span> more</span><span class="lg"><span class="dkn-dif e">?</span> likely a counting mistake</span></div></div>`;
    const lin = (x, txt, n, cl) => `<div class="dkn-li"><div><b>${esc(x.item)}</b><small>${txt}</small></div><span class="${cl}">${n}</span></div>`;
    const revisar = r.revisar.length
      ? r.revisar.slice(0, 4).map(x => lin(x, esc(x.msg.txt.split(':')[0]), x.estado === 'sinContar' ? 'not counted' : firma(x.dif || 0), 'ma')).join('') + (r.revisar.length > 4 ? `<p class="dkn-mas">+ ${r.revisar.length - 4} more in the table</p>` : '')
      : '<p class="dkn-nd">Nothing looks like a counting mistake.</p>';
    const top = (xs) => xs.slice(0, 3).map(x => lin(x, esc(x.msg ? x.msg.txt.split(':')[0] : ''), firma(x.dif), x.dif < 0 ? 'am' : 'ok')).join('');
    const cym = (r.cortos.length || r.mas.length) ? `<div class="dkn-dos">
        <div><div class="dkn-k am">${r.cortos.length} short · −${cant(din() ? r.dineroCorto : r.botCorto)}</div>${top(r.cortos) || '<p class="dkn-nd">None.</p>'}</div>
        <div><div class="dkn-k ok">${r.mas.length} more · +${cant(din() ? r.dineroMas : r.botMas)}</div>${top(r.mas) || '<p class="dkn-nd">None.</p>'}</div></div>
        ${r.cortos.length + r.mas.length > 0 ? `<button type="button" class="dkn-lk" data-cnt-acc="solo">See all ${r.cortos.length + r.mas.length} in the table ›</button>` : ''}`
      : `<p class="dkn-nd">${r.sinCiclo ? 'Needs Live vs count, saved since Nov 15.' : 'Nothing came out far from Live.'}</p>`;
    // Con pour-tries, todos (cada uno abre su panel) y con su línea; sin
    // él, los cuatro primeros como antes.
    const pt = PT() && !r.sinCiclo;
    const lineaPt = (x) => (pt && _ptT && _ptT.lineas ? PT().htmlLinea(_ptT.lineas[x.item]) : '');
    const reinc = r.reincidentes.length
      ? (pt ? r.reincidentes : r.reincidentes.slice(0, 4)).map(x => `<div class="dkn-li${pt ? ' pt-fila' : ''}${_prod === x.item ? ' sel' : ''}"${pt ? ` data-pt-prod="${esc(x.item)}" role="button" tabindex="0"` : ''}><div><b>${esc(x.item)}</b><div class="dkn-px">${x.difs.map(d => `<span>${esc(firma(d))}</span>`).join('')}</div>${lineaPt(x)}</div><span class="${x.lado === 'corto' ? 'am' : 'ok'}">${x.lado === 'corto' ? 'short' : 'more'} · ${x.difs.length} counts</span></div>`).join('')
      : `<p class="dkn-nd">${r.sinCiclo ? 'Needs Live vs count, saved since Nov 15.' : `Nothing off on the same side ${CR().SEGUIDAS} counts in a row.`}</p>`;
    const S = r.semanas || [];
    const smax = Math.max.apply(null, S.map(x => Math.abs(lv(x, 'corto') > 0 ? lv(x, 'corto') : lv(x, 'sobra'))).concat([1]));
    // Los tragos sin receta de ESTE conteo, con sus nombres: "82 drinks"
    // sin decir cuáles se leía como 82 recetas por escribir (Axel: "ahí
    // sólo hay como 4 items sin receta"). Son tragos vendidos de cócteles
    // cuya receta está vacía en Settings › Toast › Recipes.
    const ult = S.length ? S[S.length - 1] : null;
    const sinR = ult && ult.sinReceta ? `<p class="dkn-p dkn-sr"><b class="am">${ult.sinReceta} drinks sold without a recipe</b> this week: their recipes are empty in Settings › Toast › Recipes, so Live couldn't take them from any bottle.
        <span class="dkn-px">${(ult.sinRecetaLista || []).map(x => `<span>${esc(x.nombre)} · ${esc(x.unidades)}</span>`).join('')}</span></p>` : '';
    const semanas = S.length ? `<div class="dkn-car"><div class="dkn-k">Week after week · Live vs count</div>
      <div class="dkn-bars">${S.map(x => { const v = lv(x, 'corto') > 0 ? -lv(x, 'corto') : lv(x, 'sobra'); return `<div><b>${v ? cantF(v) : cero()}</b><i class="${x.este ? 'on' : ''}${v > 0 ? ' p' : ''}" style="height:${Math.max(4, Math.round(Math.abs(v) / smax * 100))}%"></i><span>${esc(dia(x.fin))}${x.dentro != null ? ' · ' + x.dentro + ' %' : ''}</span></div>`; }).join('')}</div>${sinR}</div>` : '';
    return `
      <div class="dkn-top">
        <div class="dkn-car dkn-verd${R.live && lv(R.live, 'corto') > 0 ? ' am' : ''}">
          <div class="dkn-k">${esc(dia(r.fecha, true))} · ${esc(R.productos)} products · ${esc(dur(R.activo))}${R.vs ? ' · ' + esc(R.vs.txt) : ''}${r.reconteos ? ' · +' + r.reconteos + ' recount' + (r.reconteos === 1 ? '' : 's') : ''}</div>
          <div class="dkn-big ${R.live && lv(R.live, 'corto') > 0 ? 'am' : ''}">${R.live ? (lv(R.live, 'corto') > 0 ? '−' + cant(lv(R.live, 'corto')) : lv(R.live, 'sobra') > 0 ? '+' + cant(lv(R.live, 'sobra')) : cero()) : esc(n1(R.botellas)) + ' bottles'}</div>
          <p class="dkn-p">${frase(r)}</p>
          <div class="dkn-mini">
            <div><b>${esc(n1(R.botellas))}</b><span>bottles${R.botellasAntes != null ? ' · ' + firma(R.botellas - R.botellasAntes) + ' vs the count before' : ''}</span></div>
            <div><b>${usd(R.valor)}</b><span>on the shelf${R.valorAntes != null ? ' · ' + usdF(R.valor - R.valorAntes) : ''}</span></div>
            <div><b class="${R.cortos ? 'am' : ''}">${R.cortos} · ${R.mas}</b><span>short · more${R.nuevos ? ' · ' + R.nuevos + ' new' : ''}</span></div>
          </div>
        </div>
        ${cascada(din() ? r.cascada : r.cascadaB) || `<div class="dkn-car"><div class="dkn-k">Against the count before</div><p class="dkn-p">${R.botellasAntes != null ? `${n1(R.botellasAntes)} bottles then, ${n1(R.botellas)} now (${firma(R.botellas - R.botellasAntes)}); ${usd(R.valorAntes)} then, ${usd(R.valor)} now.` : 'This is the first count saved: nothing to compare with.'}</p></div>`}
      </div>
      <div class="dkn-sk">Every product</div>
      ${tabla}
      ${pt && !r.siguiente && _ptT ? PT().htmlTrying(_base) : ''}
      <div class="dkn-tres">
        <div class="dkn-car ro"><div class="dkn-k">Check these first · ${r.revisar.length}</div>${revisar}</div>
        <div class="dkn-car am2"><div class="dkn-k">Short and more · ${r.cortos.length + r.mas.length}</div>${cym}</div>
        <div class="dkn-car"><div class="dkn-k">Keeps happening · ${r.reincidentes.length}</div>${reinc}</div>
      </div>
      ${semanas}
      ${pt ? htmlPanel() : ''}`;
  }

  function pintar() {
    const c = caja();
    if (!c || !abierta()) return;
    let html;
    if (_error) html = `<div class="dkn-nada mal"><i class="ti ti-alert-triangle" aria-hidden="true"></i><b>Could not load the counts</b><small>${esc(_error)}</small></div>`;
    else if (_cargando || (!_sel && !_base) || (_sel && !_rep)) html = '<div class="dkn-nada"><b>Loading…</b></div>';
    else html = _sel ? htmlReporte(_rep) : htmlLista();
    c.dataset.vista = _sel ? 'rep' : 'lista';
    if (!_sel) _undoVisto = U() && U().estadoYa ? U().estadoYa() : null;
    c.innerHTML = html;
    if (!_sel && !_cargando && _base && !_error) mirarDeshacer();
    if (_sel && _rep && !_ptT && !_ptCargando && PT() && !_rep.sinCiclo) cargarTrend();
    const D = DH();
    if (D && D.refrescar) D.refrescar('counts');
  }
  // Sólo la tabla, al escribir en el filtro (el resto no cambia).
  function pintarTabla() {
    const c = caja();
    if (!c || !_rep) return pintar();
    const nuevo = document.createElement('div');
    nuevo.innerHTML = htmlReporte(_rep);
    const v = c.querySelector('.dkn-tb'), n = nuevo.querySelector('.dkn-tb');
    if (v && n) v.replaceWith(n); else pintar();
  }

  function alClic(ev) {
    if (PT() && _rep) {
      const pp = ev.target.closest('[data-pt-prod]');
      if (pp) return abrirProducto(pp.dataset.ptProd);
      if (ev.target.closest('[data-pt-cerrar]')) return cerrarProducto();
      const st = ev.target.closest('[data-pt-step]');
      if (st && _pd) { const i = st.dataset.ptStep.lastIndexOf(':'); _pst = PT().mover(_pd, _pst || {}, st.dataset.ptStep.slice(0, i), Number(st.dataset.ptStep.slice(i + 1))); return pintarQuieto(); }
      const md = ev.target.closest('[data-pt-modo]');
      if (md && _pd) { _pst = PT().inicial(_pd, md.dataset.ptModo); return pintarQuieto(); }
      if (ev.target.closest('#dknTry') && _pd && _pst) { const d = _pd, b = _pst.borrador; return ptHacer(() => PT().probar(d, b), 'Trying it this week. The next count will tell.'); }
      const dc = ev.target.closest('[data-pt-dec]');
      if (dc) { const [id, k] = dc.dataset.ptDec.split(':'); return ptHacer(() => PT().decidir(id, k, _base, _rep), k === 'next' ? 'Next step saved. The next count will tell.' : k === 'keep' ? 'Kept.' : 'Back to how it was.'); }
    }
    if (ev.target.closest('[data-undo-restart]')) return deshacerReinicio();
    const fx = ev.target.closest('[data-fix]');
    if (fx) { if (_rep && A()) A().abrir(_rep, fx.dataset.fix, recargar); return; }
    const f = ev.target.closest('[data-cnt]');
    if (f) return abrirConteo(f.dataset.cnt);
    const a = ev.target.closest('[data-cnt-acc]');
    if (!a) return;
    if (a.dataset.cntAcc === 'solo') { _solo = true; _orden = din() ? 'dinero' : 'dif'; pintar(); const t = caja().querySelector('.dkn-tb'); if (t && t.scrollIntoView) t.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
    if (a.dataset.cntAcc === 'todos') { _solo = false; pintarTabla(); }
  }

  // ── El header de sitios fijos ──
  const ORDENES = [['pide', 'What to look at first'], ['dinero', 'Money'], ['dif', 'Difference'], ['contado', 'Counted'], ['nombre', 'Name']];
  // Sin "Money", ordenar por dinero tampoco: no se ve.
  const ordenes = () => (din() ? ORDENES : ORDENES.filter(x => x[0] !== 'dinero'));
  const CAB = {
    busca: false,
    titulo: () => (_sel && _rep ? [{ t: 'Counts', miga: 'lista' }, dia(_rep.fecha, true)] : _sel ? [{ t: 'Counts', miga: 'lista' }, '…'] : 'Counts'),
    alTitulo() { if (_sel) aLista(); else if (window.scrollTo) window.scrollTo(0, 0); },
    vistas() { return ''; },
    // Export, la acción azul de la sección (Axel, 2026-12-07, lámina
    // "Count export", D2: "como Export de Orders"). Para dejarle su sitio,
    // Count before / after pasan a afinar, junto al filtro, y Sort se va a
    // ⋯ con sus órdenes a la vista (la marca en el que está puesto).
    afinar() {
      const D = DH();
      if (!_sel || !_rep) return [D.vacio(), D.vacio(), D.vacio()];
      return [D.campo({ id: 'dknQ', icon: 'ti-search', placeholder: 'Product', value: _q }),
        D.boton({ acc: 'antes', icon: 'ti-chevron-left', label: 'Count before', apagado: !_rep.anterior }),
        D.boton({ acc: 'despues', icon: 'ti-chevron-right', label: 'Count after', apagado: !_rep.siguiente })];
    },
    acciones() {
      const D = DH();
      if (!_sel || !_rep) return [D.vacio(), D.vacio()];
      return [D.boton({ acc: 'exportar', icon: 'ti-download', label: 'Export', tono: 'azul' }), D.vacio()];
    },
    extras() {
      if (!_sel || !_rep) return [];
      return [{ h: 'Sort' }].concat(ordenes().map(([v, l]) => ({ icon: 'ti-arrows-sort', label: l, on: _orden === v,
        fn: () => { _orden = v; pintarTabla(); } })));
    },
    alClic(ev, t) {
      const k = t.dataset.dkc;
      if (k === 'miga') return aLista();
      if (k === 'antes' && _rep && _rep.anterior) return abrirConteo(_rep.anterior);
      if (k === 'despues' && _rep && _rep.siguiente) return abrirConteo(_rep.siguiente);
      if (k === 'exportar' && _rep) {
        const D = DH();
        if (D.abiertoMenu()) { D.cerrarMenu(); return; }
        const X = window.BarStockCountExport;
        if (!X) return avisar('Export did not load. Reload the app.');
        // El reporte que se exporta es el que está a la vista: si el
        // usuario pasa a otro conteo mientras se arma, no cambia.
        const rep = _rep;
        // Sus librerías, en camino mientras se elige (src/librerias.js).
        if (X.preparar) X.preparar();
        const mal = (e) => avisar('Could not export: ' + ((e && e.message) || e));
        // Las pruebas de pour van aparte, con su título: no son de este
        // conteo, son de todos (Axel, 2026-12-28, opción 1 de la lámina).
        const base = _base, n = TP() ? TP().cuantas() : 0;
        if (n) TP().preparar(base);
        const pruebas = n ? [{ h: TP().TITULO }, Object.assign(TP().opcion(n), { fn: () => TP().exportar(base).catch(mal) })] : [];
        D.menu(t, [{ h: 'Export ' + dia(rep.fecha, true) }].concat(X.OPCIONES.map(o => ({ icon: o.icon, label: o.label,
          fn: () => X.exportar(rep, o.k).catch(mal) })), pruebas));
      }
    },
    alEscribir(ev) {
      if (ev.target.id !== 'dknQ') return;
      _q = ev.target.value;
      clearTimeout(_tq);
      _tq = setTimeout(() => { _tq = 0; pintarTabla(); }, 120);
    }
  };

  // Al abrir: la lista, leída otra vez (un conteo recién cerrado tiene
  // que salir). Lo abierto se queda abierto si se vuelve a la sección.
  function alAbrirCerrar() {
    if (!abierta()) return;
    if (_sel) return pintar();
    _undoFresco = true;
    cargarLista();
  }

  function montar() {
    if (_sec) return;
    const wrap = document.querySelector('.wrap');
    if (!wrap) return;
    _sec = document.createElement('section');
    _sec.className = 'card section-card dk-pantalla dk-cnt-sec';
    _sec.id = 'countsSection';
    _sec.innerHTML = '<div id="dkCnt"></div>';
    wrap.appendChild(_sec);
    _sec.querySelector('#dkCnt').addEventListener('click', alClic);
    _sec.querySelector('#dkCnt').addEventListener('keydown', (ev) => {
      if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.closest && ev.target.closest('[data-pt-prod]')) { ev.preventDefault(); alClic(ev); }
      if (ev.key === 'Escape' && _prod) cerrarProducto();
    });
    new MutationObserver(alAbrirCerrar).observe(_sec, { attributes: true, attributeFilter: ['class'] });
    const D = DH();
    if (D && D.registrar) D.registrar('counts', CAB);
  }

  if (document.querySelector('.wrap')) montar();
  else document.addEventListener('DOMContentLoaded', montar);

  window.BarStockDeskCounts = { montar, abierta, abrirConteo, aLista, abrirProducto, cerrarProducto,
    _estado: () => ({ sel: _sel, rep: _rep, base: _base, error: _error, prod: _prod, pd: _pd, pst: _pst, ptT: _ptT }), _recargar: recargar };
})();
