(() => {
  if (window.BarStockMobileGroceriesCount) return;

  // ── Groceries: la entrada, contar y cerrar ───────────────────────────
  //
  // Lámina "Inventario sin alcohol" (Axel, 2027-01-01), fase 2. El dato
  // y la nube, en groceries-count.js; la lista con su par, en
  // mobile-groceries.js.
  //
  // Contar usa el MARCO del escáner (.sc-overlay, con su id) y cerrar el
  // panel del bar (.cf-panel): las mismas piezas, sin una línea suya de
  // más. No son ellos: el conteo del bar tiene zonas, botellas y ciclo, y
  // no se entera de éste. Cada uno crea el suyo al abrir y lo QUITA al
  // cerrar; los del bar se quedan en la página, y como nunca están los
  // dos a la vista, cada módulo encuentra siempre el propio.

  // De qué categoría se habla: la elegida en HouStock, y en el bar siempre
  // Groceries (house-categorias.js). Lo que espera a la nube se queda con
  // la suya en una variable: mientras tanto se puede elegir otra.
  const B = () => window.BarStockCategorias;
  const MC = () => window.BarStockMobileCategorias;
  const de = (k, w) => () => (B() ? B().actual()[k]() : window[w]);
  const cat = () => (B() ? B().actual() : { k: 'groceries', n: 'Groceries' });
  const C = de('c', 'BarStockGroceriesCount');
  const G = de('g', 'BarStockGroceries');
  const O = de('o', 'BarStockGroceriesOrder');
  const MO = () => window.BarStockMobileGroceriesOrder;
  const U = de('u', 'BarStockGroceriesUse');
  const MU = () => window.BarStockMobileGroceriesUse;
  const M = () => window.BarStockMobile;
  // En HouStock esta pantalla es Counts, lo que abre el botón de arriba a la
  // izquierda: la lista está en Inventory y las órdenes en Orders. Quien
  // sigue en el bar (lado.js) tiene aquí la entrada de siempre.
  const casa = () => { const L = window.BarStockLado; return !!L && L.actual() === 'house'; };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const n2 = (n) => String(Math.round(Number(n) * 100) / 100);
  const aviso = (t) => { const T = window.BarStockToast; if (T && T.show) try { T.show(t); } catch (e) {} };
  const puede = (k) => { const P = window.BarStockGuest; return !P || !P.puede || (P.dePersona || P.puede)(k); };
  const NY = { timeZone: 'America/New_York' };
  const dia = (t) => new Intl.DateTimeFormat('en-US', Object.assign({ weekday: 'short', month: 'short', day: 'numeric' }, NY)).format(new Date(t));
  const diaCorto = (t) => new Intl.DateTimeFormat('en-US', Object.assign({ month: 'short', day: 'numeric' }, NY)).format(new Date(t));
  const hora = (t) => new Intl.DateTimeFormat('en-US', Object.assign({ hour: 'numeric', minute: '2-digit' }, NY)).format(new Date(t));
  const cuando = (t) => (dia(t) === dia(Date.now()) ? 'today' : dia(t)) + ' at ' + hora(t);
  const plural = (n, uno, varios) => n + ' ' + (n === 1 ? uno : varios);
  const nombre = (i) => G().nombreDe(i);
  const unidad = (i, n) => G().unidadDe(i.unit, n);

  // Lo que hay que pedir de este conteo: { n, ya }, o null si no toca
  // enseñarlo (sin la tabla de órdenes, o sin permiso).
  const pedir = () => (O() && MO() && O().estado().hay && puede('ordenes') && C().estado().cerrados.length ? { n: O().lineas().length, ya: O().yaPedida() } : null);
  const botonPedir = (p) => '<button type="button" class="m-ro-b m-ro-go" id="gcPedir">' + (p.n ? 'Order ' + plural(p.n, 'product', 'products') : 'Make an order') + '</button>';

  let _host = null, _vista = '', _tab = 'all', _cat = '';
  const alaVista = () => !!(_host && _host.classList.contains('on'));

  // ── La entrada ───────────────────────────────────────────────────────

  // Lo que no se deshace aquí pide dos toques. true: éste es el segundo.
  function dosToques(b, t) {
    const antes = b.textContent;
    if (b.dataset.armado === '1') { b.dataset.armado = ''; return true; }
    b.dataset.armado = '1'; b.textContent = t;
    setTimeout(() => { if (b.isConnected && b.dataset.armado === '1') { b.dataset.armado = ''; b.textContent = antes; } }, 4000);
    return false;
  }
  const borrarTxt = (pd) => (pd && !pd.ya ? 'Delete' : 'Delete this count');

  // Al Home y no volver(): entre esta pantalla y la de la lista, que
  // tampoco es pestaña, volver() rebotaba de una a otra.
  const alHome = () => M().ir('home');
  const banda = (t, s, atras) => { const m = M(); if (!m || !m.enBanda) return; m.enBanda(t, s); if (m.alVolverBanda) m.alVolverBanda(atras); };
  const fila = (id, ico, t, n) => '<button type="button" class="m-item" id="' + id + '"><i class="ti ti-' + ico + '" aria-hidden="true"></i><span class="m-item-t">' + t + '</span>' +
    '<span class="m-gc-n">' + n + '</span><i class="ti ti-chevron-right m-chev" aria-hidden="true"></i></button>';

  function entrada() {
    const hou = casa();
    if (hou) banda('Counts', B() && B().visibles().length > 1 ? '' : cat().n, () => M().volver());
    else banda('Groceries', G().estado().loc, alHome);
    const g = G().estado(), e = C().estado(), n = g.items.length, u = e.cerrados[0], cuenta = e.cuenta && C().resumen();
    const cuentan = puede('contar') && (e.hay || !e.listo);
    // La fila, cuando hay algo que enseñar detrás.
    const verOrdenes = !hou && O() && MO() && O().estado().hay && puede('ver_ordenes') && (e.cerrados.length || O().estado().pedidas.length);
    const usos = U() && MU() ? U().usados() : [], suben = usos.filter(x => x.r.sube).length;
    let k, big, p, am = false, bot = '';
    if (cuenta) {
      am = true; k = 'Count in progress'; big = cuenta.contados + ' of ' + cuenta.total;
      const pen = C().pendientes();
      p = 'Last number ' + cuando(C().ultimoNumero()) + '. ' + (pen ? plural(pen, 'number is', 'numbers are') + ' on this phone only, until there is signal.' : 'Everything is saved.');
      if (cuentan) bot = '<button type="button" class="m-ro-b m-ro-go" id="gcIr">Resume count</button><button type="button" class="m-ro-b m-ro-gh" id="gcTirar">Discard</button>';
    } else {
      const ya = C().alDia();
      k = ya ? (hou ? 'Last count · ' : 'Counted ') + dia(u.closedAt) : 'This week';
      big = ya ? u.counted + ' of ' + u.products : 'Not counted yet';
      p = !n ? 'Add the products first, in Inventory.' : ya ? (u.outs ? plural(u.outs, 'product is', 'products are') + ' out.' : 'Nothing is out.') : plural(n, 'product', 'products') + '.' + (u ? ' Last count was ' + dia(u.closedAt) + '.' : ' This will be the first count.');
      const pd = ya && !hou && pedir();
      if (pd && pd.ya) p += ' Ordered ' + dia(pd.ya.createdAt) + '.';
      if (pd && !pd.ya) bot = botonPedir(pd);
      if (cuentan && n) bot += '<button type="button" class="m-ro-b ' + (ya ? 'm-ro-gh' : 'm-ro-go') + '" id="gcIr">' + (ya ? 'Count again' : 'Start count') + '</button>';
    }
    const html = (hou && MC() ? MC().pestanas() : '') + (g.fallo ? '<div class="m-set-err">' + esc(g.fallo) + '</div>' : '') +
      '<div class="m-cnt-car' + (am ? ' am' : '') + '" style="margin-top:0"><div class="m-cnt-k">' + esc(k) + '</div><div class="m-cnt-big' + (am ? ' am' : '') + '">' + big + '</div><p class="m-cnt-p">' + esc(p) + '</p>' +
        (bot ? '<div class="m-gc-b">' + bot + '</div>' : '') + '<div class="m-nerr" id="gcErr"></div></div>' +
      (hou ? '' : '<div class="m-gc-filas">' + fila('gcInv', 'package', 'Inventory', n) +
      (verOrdenes ? fila('gcOrd', 'shopping-cart', 'Orders', e.cerrados.length && pedir() && !pedir().ya && pedir().n ? pedir().n + ' to order' : '') : '') +
        (usos.length ? fila('gcUso', 'trending-up', 'Usage', suben ? suben + ' rising' : '') : '') + '</div>') +
      (e.cerrados.length ? '<div class="m-gc-sec"><span>Past counts</span></div>' + e.cerrados.map(c =>
        '<button type="button" class="m-cnt-lc" data-c="' + esc(c.id) + '"><b>' + esc(dia(c.closedAt)) + '</b><span class="r">' + c.counted + ' of ' + c.products + '</span>' +
        '<small>' + (c.by ? 'by ' + esc(c.by) : 'closed at ' + esc(hora(c.closedAt))) + '</small><small class="r">' + c.outs + ' out</small></button>').join('') : '');
    if (_host._html === html) return;
    _host._html = html;
    _host.innerHTML = html;
    const q = (s) => _host.querySelector(s);
    if (hou && MC()) MC().atar(_host);
    if (q('#gcIr')) q('#gcIr').onclick = contar;
    if (q('#gcInv')) q('#gcInv').onclick = () => M().ir('groceries-list');
    if (q('#gcOrd')) q('#gcOrd').onclick = () => MO().verLista();
    if (q('#gcPedir')) q('#gcPedir').onclick = () => MO().abrir();
    if (q('#gcUso')) q('#gcUso').onclick = () => MU().abrir();
    _host.querySelectorAll('[data-c]').forEach(b => { b.onclick = () => abrirReporte(b.dataset.c); });
    const t = q('#gcTirar');
    if (t) t.onclick = async () => {
      if (t.dataset.armado !== '1') {
        t.dataset.armado = '1'; t.textContent = 'Tap again';
        setTimeout(() => { if (t.isConnected && t.dataset.armado === '1') { t.dataset.armado = ''; t.textContent = 'Discard'; } }, 4000);
        return;
      }
      t.dataset.armado = ''; t.disabled = true;
      const c = C();
      try { await c.descartar(); aviso('Count discarded'); }
      catch (x) { t.disabled = false; t.textContent = 'Discard'; q('#gcErr').textContent = 'Not discarded: ' + ((x && x.message) || x); }
    };
  }

  // ── Un conteo cerrado ────────────────────────────────────────────────

  function abrirReporte(id, tab) { _cat = cat().k; _vista = id; _tab = tab || 'all'; if (_host) { _host._html = ''; const s = _host.closest('.m-screens'); if (s) s.scrollTop = 0; window.scrollTo && window.scrollTo(0, 0); } pintar(); }
  function cerrarReporte() { _vista = ''; _host._html = ''; pintar(); }

  function reporte() {
    const e = C().estado(), c = e.cerrados.find(x => x.id === _vista);
    if (!c) return cerrarReporte();
    banda(dia(c.closedAt), cat().n + ' count', cerrarReporte);
    const num = e.nums[c.id] || {}, it = G().estado().items;
    // Lo que había en la lista ESE día. Lo que se quitó después ya no
    // tiene nombre aquí, y se dice cuántos son en vez de callarlo.
    const filas = it.filter(i => i.id in num).map(i => ({ i, q: num[i.id], u: C().ultimo(i.id, c.id), p: U() && U().periodo(i.id, c.id) }));
    const idos = Object.keys(num).filter(id => !it.some(i => i.id === id)).length;
    const no = filas.filter(f => f.q == null), out = filas.filter(f => f.q === 0), ver = { all: filas, out, no }[_tab];
    const antes = filas.some(f => f.u);
    // Se ordena del último conteo: uno viejo ya no dice lo que hay.
    const pd = e.cerrados[0] === c ? pedir() : null;
    // Con un conteo antes, las cuatro cifras: lo que había, lo que entró,
    // lo que hay y lo que se usó (fase 4).
    const uso = antes && MU(), cols = uso ? ' cuatro' : antes ? '' : ' uno';
    const cifras = (f) => uso && f.p ? MU().celdas(f.p) :
      (antes ? '<span>' + (f.u ? n2(f.u.q) : '–') + '</span>' : '') + (uso ? '<span>·</span>' : '') +
      '<span class="' + (f.q === 0 ? 'o' : f.q == null ? '' : 'v') + '">' + (f.q == null ? '–' : n2(f.q)) + '</span>' + (uso ? '<span class="u">–</span>' : '');
    const tab = (k, t) => '<button type="button" class="' + (_tab === k ? 'on' : '') + '" data-t="' + k + '">' + t + '</button>';
    const html = '<div class="m-cnt-car" style="margin-top:0"><div class="m-cnt-mini" style="margin-top:0"><div><b>' + c.counted + '</b><span>counted</span></div>' +
        '<div><b' + (c.outs ? ' class="am"' : '') + '>' + c.outs + '</b><span>out</span></div><div><b>' + (c.products - c.counted) + '</b><span>not counted</span></div></div>' +
        (pd && pd.ya ? '<p class="m-cnt-p">Ordered ' + esc(dia(pd.ya.createdAt)) + '.</p>' : '') +
        (puede('contar') || pd ? '<div class="m-gc-b">' + (pd && !pd.ya ? botonPedir(pd) : '') + (puede('contar') ? '<button type="button" class="m-ro-b m-ro-gh" id="gcBorrar">' + borrarTxt(pd) + '</button>' : '') + '</div><div class="m-nerr" id="gcErr"></div>' : '') + '</div>' +
      '<div class="m-sx-tabs m-gc-tabs">' + tab('all', 'All ' + filas.length) + tab('out', 'Out ' + out.length) + tab('no', 'Not counted ' + no.length) + '</div>' +
      G().grupos().map(s => {
        const L = ver.filter(f => f.i.section === s);
        return L.length ? '<div class="m-cnt-car"><div class="m-gc-f h' + cols + '"><b>' + esc(s) + '</b>' + (uso ? '<span>Had</span><span>In</span>' : antes ? '<span>Last</span>' : '') + '<span>Now</span>' + (uso ? '<span>Used</span>' : '') + '</div>' +
          L.map(f => '<div class="m-gc-f' + cols + '"><b>' + esc(f.i.name) + '</b>' + cifras(f) + '</div>').join('') + '</div>' : '';
      }).join('') +
      (!ver.length ? '<div class="m-cnt-nada"><b>' + (_tab === 'out' ? 'Nothing was out' : 'Everything was counted') + '</b></div>' : '') +
      (uso && ver.some(f => f.p && f.p.sobra) ? '<div class="m-gc-nt">' + MU().RARO + '</div>' : '') +
      (idos && _tab === 'all' ? '<div class="m-cnt-nada">' + plural(idos, 'product', 'products') + ' from that day ' + (idos === 1 ? 'is' : 'are') + ' no longer on the list.</div>' : '');
    if (_host._html === html) return;
    _host._html = html;
    _host.innerHTML = html;
    const bo = _host.querySelector('#gcBorrar');
    if (bo) bo.onclick = async () => {
      if (!dosToques(bo, 'Tap again')) return;
      bo.disabled = true;
      try { 
        const suya = O() && O().estado().pedidas.some(o => o.countId === c.id);
        await C().borrar(c.id);
        // La orden es otra cosa: pudo salir ya. Se queda, y se dice.
        aviso(suya ? 'Count deleted. Its order is still in Orders.' : 'Count deleted');
        if (_vista === c.id) cerrarReporte(); }
      catch (x) { bo.disabled = false; bo.textContent = borrarTxt(pd); _host.querySelector('#gcErr').textContent = 'Not deleted: ' + ((x && x.message) || x); }
    };
    const gp = _host.querySelector('#gcPedir');
    if (gp) gp.onclick = () => MO().abrir();
    _host.querySelectorAll('[data-t]').forEach(b => { b.onclick = () => { _tab = b.dataset.t; reporte(); }; });
  }

  const pintar = () => { if (_host) { if (_cat !== cat().k) { _cat = cat().k; _vista = ''; } if (_vista) reporte(); else entrada(); } };

  // ── Contar ───────────────────────────────────────────────────────────

  let _ov = null, _q = '', _av = null, _avT = null;
  const $o = (s) => _ov && _ov.querySelector(s);

  function contar() {
    if (_ov) return;
    // Hasta salir, ésta: un aviso u otro teléfono no pueden cambiar a qué
    // categoría va cada número.
    if (B()) B().fijar(B().actual());
    C().empezar();
    _q = ''; _av = null;
    _ov = document.createElement('div');
    _ov.id = 'scOverlay';
    _ov.className = 'sc-overlay sc-por-nombre on m-gc-ov';
    _ov.innerHTML = '<div class="sc-top"><button class="sc-x" id="gcX" type="button" aria-label="Close"><i class="ti ti-x" aria-hidden="true"></i></button>' +
        '<span class="sc-lab">' + esc(cat().n) + '</span><span class="sc-n" id="gcN"></span></div><div class="sc-bar"><i id="gcBar"></i></div>' +
      '<div class="sc-stage"><div class="sc-nombre"><div class="sc-bn-fila"><label class="sc-bn-busca"><i class="ti ti-search" aria-hidden="true"></i>' +
        '<input class="sc-bn-q" type="search" placeholder="Search a product…" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-label="Search a product"></label>' +
        (puede('editar_productos') ? '<button type="button" class="m-gc-mas" id="gcMas" aria-label="Add a product"><i class="ti ti-plus" aria-hidden="true"></i></button>' : '') + '</div>' +
        '<div class="sc-bn-aviso" role="status"></div><div class="sc-bn-lista"></div></div></div>' +
      '<div class="sc-sheet"><div class="sc-sheet-head m-gc-cab"><div class="sc-prog"><b id="gcHechos"></b><span id="gcQuedan"></span></div>' +
        '<button class="sc-pause" id="gcPausa" type="button"><i class="ti ti-player-pause" aria-hidden="true"></i> Pause</button></div>' +
        '<div class="m-gc-red" id="gcRed"></div><button class="sc-finish" id="gcFin" type="button">Finish count</button></div>';
    document.body.appendChild(_ov);
    document.body.classList.add('sc-locked');
    $o('.sc-bn-q').oninput = (ev) => { _q = ev.target.value; pintarContar(); };
    $o('.sc-bn-lista').onclick = (ev) => { const b = ev.target.closest && ev.target.closest('.sc-bn-it'); if (b) teclear(b.dataset.id); };
    $o('#gcX').onclick = salir;
    $o('#gcPausa').onclick = () => { const habia = C().resumen().contados; salir(); if (habia) aviso('Count paused. Your numbers are saved.'); };
    $o('#gcFin').onclick = terminar;
    if ($o('#gcMas')) $o('#gcMas').onclick = () => window.BarStockMobileGroceries.agregar('', encima);
    pintarContar();
    C().cargar(true);
  }

  function salir() {
    if (!_ov) return;
    clearTimeout(_avT); _av = null;
    _ov.remove(); _ov = null;
    document.body.classList.remove('sc-locked');
    C().salir();
    if (B()) B().fijar(null);
    if (alaVista()) pintar();
  }
  // Las hojas de la app van por debajo del marco del escáner: las que se
  // abren desde aquí, por encima.
  const encima = (h) => { if (h) h.classList.add('m-gc-encima'); };

  const filaContar = (i, conGrupo) => {
    const n = C().numero(i.id), u = C().ultimo(i.id);
    const sub = [u ? 'last ' + n2(u.q) + (unidad(i, u.q) ? ' ' + unidad(i, u.q) : '') : (i.unit !== 'each' ? 'by the ' + i.unit : ''), conGrupo ? i.section : ''].filter(Boolean).join(' · ');
    return '<button type="button" class="sc-bn-it' + (n == null ? '' : ' hecho') + '" data-id="' + esc(i.id) + '"><span class="sc-bn-l"><b class="sc-bn-nm">' + esc(i.name) + '</b>' +
      (sub ? '<span class="sc-bn-m">' + esc(sub) + '</span>' : '') + '</span>' + (n == null ? '' : '<b class="sc-bn-n">✓ ' + n2(n) + '</b>') + '</button>';
  };
  const rotulo = (t, u) => '<div class="sc-bn-k"><span>' + esc(t) + '</span>' + (u ? '<u>' + u + '</u>' : '') + '</div>';

  function pintarContar() {
    if (!_ov) return;
    const it = G().estado().items, r = C().resumen(), busca = _q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let html = '';
    if (busca.length) {
      const L = it.filter(i => { const t = (i.name + ' ' + i.section).toLowerCase(); return busca.every(w => t.includes(w)); });
      html = rotulo(plural(L.length, 'match', 'matches')) + (L.length ? L.map(i => filaContar(i, true)).join('') : '<div class="sc-bn-vacio">No products match</div>');
    } else {
      // En el orden de la hoja de papel: así está puesto en el closet.
      html = G().grupos().map(s => { const L = r.faltan.filter(i => i.section === s); return L.length ? rotulo(s, L.length + ' left') + L.map(i => filaContar(i)).join('') : ''; }).join('') +
        (it.length && !r.faltan.length ? '<div class="sc-bn-vacio">Everything counted.</div>' : '') +
        (r.contados ? rotulo('Counted', String(r.contados)) + it.filter(i => C().numero(i.id) != null).map(i => filaContar(i, true)).join('') : '');
    }
    const caja = $o('.sc-bn-lista');
    if (caja._html !== html) { caja._html = html; caja.innerHTML = html; }
    $o('#gcN').textContent = r.contados + ' / ' + r.total;
    $o('#gcBar').style.width = (r.total ? r.contados / r.total * 100 : 0) + '%';
    $o('#gcHechos').textContent = r.contados;
    $o('#gcQuedan').textContent = 'of ' + r.total + ' · ' + r.faltan.length + ' left';
    $o('#gcFin').disabled = !r.contados;
    const s = C().estado().sube;
    $o('#gcRed').textContent = !s ? '' : s === 'red' ? 'No signal. Your numbers are saved on this phone.' : 'Saved on this phone, not in the cloud: ' + s;
    pintarAviso();
  }

  function pintarAviso() {
    const el = $o('.sc-bn-aviso');
    if (!el) return;
    el.classList.toggle('on', !!_av);
    el.innerHTML = _av ? '<span>✓ ' + esc(_av.t) + '</span>' + (_av.undo ? '<button type="button" class="sc-bn-undo">Undo</button>' : '') : '';
    const u = el.querySelector('.sc-bn-undo');
    if (u) u.onclick = () => { const a = _av; _av = null; C().poner(a.id, a.antes, a.entAntes); pintarContar(); };
  }

  // El siguiente sin contar, en el orden de la hoja y dando la vuelta.
  function siguiente(id) {
    const it = G().estado().items, k = it.findIndex(i => i.id === id);
    return it.slice(k + 1).concat(it.slice(0, Math.max(0, k))).find(i => C().numero(i.id) == null) || null;
  }

  function teclear(id) {
    const i = G().estado().items.find(x => x.id === id), P = window.BarStockNumPad;
    if (!i || !P) return;
    const ya = C().numero(id), u = C().ultimo(id), buscaba = !!_q.trim(), sig = ya == null && !buscaba ? siguiente(id) : null;
    // Lo que entró desde su último número: viene puesto con lo pedido y se
    // cambia si llegó otra cosa o si alguien compró por fuera. Debajo, lo
    // usado, que es lo que se está diciendo sin querer.
    const conEnt = !!(u && U() && C().estado().hayEnt), entAntes = conEnt ? C().entrado(id) : undefined;
    let ent = conEnt ? (entAntes != null ? entAntes : U().porLlegar(id)) : undefined, tecleado = null, hoja = null;
    const cuenta = () => {
      const c = hoja && hoja.querySelector('.m-gc-in');
      if (!c) return;
      c.querySelector('.m-gc-st b').textContent = n2(ent);
      c.querySelector('[data-e="-1"]').disabled = !ent;
      const t = c.querySelector('small'), n = tecleado == null ? null : Math.round((u.q + ent - tecleado - (ya || 0)) * 100) / 100;
      t.className = n < 0 ? 'mal' : '';
      t.textContent = n == null ? 'Change it if something else arrived' : n < 0 ? n2(-n) + ' more than expected. Did something come in?' : 'So ' + n2(n) + (n === 1 ? ' was used' : ' were used');
    };
    const guardar = (n) => {
      const cupo = C().poner(id, n, ent);
      if (!cupo && C().estado().sube) return { ok: false, error: 'this phone has no room left and there is no signal.' };
      _av = { id, t: nombre(i) + ' · ' + n2(n), undo: true, antes: ya, entAntes };
      clearTimeout(_avT);
      _avT = setTimeout(() => { _av = null; pintarAviso(); }, 5000);
      if (buscaba) { _q = ''; const q = $o('.sc-bn-q'); q.value = ''; pintarContar(); try { q.focus({ preventScroll: true }); } catch (e) { q.focus(); } }
      else pintarContar();
      // Al cerrarse ésta: el teclado quita la anterior al abrir la suya.
      if (sig) setTimeout(() => { if (_ov) teclear(sig.id); }, 0);
      return { ok: true };
    };
    const r = P.abrir({
      titulo: i.name,
      sub: esc(i.section) + (ya != null ? ' · <b class="m-gc-ya">' + n2(ya) + ' counted already</b>' : u ? ' · last ' + n2(u.q) + ' on ' + esc(diaCorto(u.conteo.closedAt)) : ''),
      unidad: i.unit === 'each' ? 'on hand' : unidad(i, 2), decimales: 2,
      boton: ya != null ? (v) => 'Add · ' + n2(Number(v) + ya) + ' total' : () => 'Save' + (sig ? ' · next: ' + nombre(sig) : ''),
      extra: conEnt ? '<div class="m-gc-in"><span>Came in since ' + esc(diaCorto(u.conteo.closedAt)) + '<small></small></span><span class="m-gc-st"><button type="button" data-e="-1" aria-label="One less came in">−</button><b></b><button type="button" data-e="1" aria-label="One more came in">+</button></span></div>' : '',
      alCambiar: conEnt ? (n, h) => { tecleado = n; hoja = h; cuenta(); } : null,
      guardar: ya != null ? (n) => guardar(n + ya) : guardar,
      otro: ya != null ? { boton: (v) => 'Change to ' + v, guardar } : null
    });
    encima(r.hoja);
    r.hoja.querySelectorAll('[data-e]').forEach(b => { b.onclick = () => { ent = Math.max(0, Math.round((ent + Number(b.dataset.e)) * 100) / 100); cuenta(); }; });
  }

  // ── Cerrar: el panel del bar ─────────────────────────────────────────
  //
  // "importante que avise que faltó contar como ya lo hace la versión de
  // bar al cerrar el conteo" (Axel, 2027-01-01). Lo que se usa mucho y no
  // se contó va aparte y primero, como en el bar ("fast movers").
  let _cf = null, _modo = 'keep', _verFaltan = false;
  const deRitmo = (i) => { const r = U() && U().ritmo(i.id); return r && r.porSemana > 0 ? U().num(r.porSemana) + '/wk' : ''; };

  function terminar() {
    if (_cf || !C().resumen().contados) return;
    _modo = 'keep'; _verFaltan = false;
    _cf = document.createElement('div');
    _cf.id = 'cfPanel';
    _cf.className = 'cf-panel on';
    _cf.innerHTML = '<div class="cf-head"><button class="sc-x" type="button" id="gcfX" aria-label="Back"><i class="ti ti-arrow-left" aria-hidden="true"></i></button><span class="cf-title">Finish count</span></div><div class="cf-body"></div>';
    document.body.appendChild(_cf);
    _cf.querySelector('#gcfX').onclick = () => { if (_verFaltan) { _verFaltan = false; pintarCierre(); } else quitarCierre(); };
    pintarCierre();
    C().subir(true);          // lo que haya contado otro teléfono
  }
  function quitarCierre() { if (_cf) { _cf.remove(); _cf = null; } pintarContar(); }

  function pintarCierre(err) {
    if (!_cf || _cf.dataset.ocupado) return;
    const r = C().resumen(), f = r.faltan, b = _cf.querySelector('.cf-body'), q = (s) => b.querySelector(s);
    const pct = r.total ? r.contados / r.total : 0, todo = !f.length;
    if (_verFaltan && !todo) {
      _cf.querySelector('.cf-title').innerHTML = 'Not counted<small class="cf-title-s">' + f.length + ' of ' + r.total + '</small>';
      b.innerHTML = G().grupos().map(s => { const L = f.filter(i => i.section === s); return L.length ? '<div class="cf-cat">' + esc(s) + ' &middot; ' + L.length + '</div>' + L.map(i => { const u = C().ultimo(i.id);
          return '<button class="cf-row cf-row-b" type="button" data-id="' + esc(i.id) + '"><span class="cf-row-n">' + esc(i.name) + '</span><span class="cf-row-v cf-row-q">' + [u ? 'last ' + n2(u.q) : '', deRitmo(i)].filter(Boolean).join(' · ') + '</span><i class="ti ti-chevron-right cf-card-go" aria-hidden="true"></i></button>'; }).join('') : ''; }).join('') +
        '<div class="cf-pie"><button class="cf-b cf-b-ok" id="gcfIr" type="button">Go count them</button><button class="cf-b cf-b-gh" id="gcfV" type="button">Back</button></div>';
      q('#gcfIr').onclick = () => quitarCierre();
      q('#gcfV').onclick = () => { _verFaltan = false; pintarCierre(); };
      b.querySelectorAll('[data-id]').forEach(x => { x.onclick = () => { quitarCierre(); teclear(x.dataset.id); }; });
      return;
    }
    _verFaltan = false;
    _cf.querySelector('.cf-title').textContent = 'Finish count';
    const rap = U() ? U().rapidosSinContar() : [];
    const R = 28, L = 2 * Math.PI * R, n = f.length, col = todo ? '#34d399' : pct < 0.5 ? '#f87171' : '#fbbf24';
    const op = (k, t, s) => '<button class="cf-opt' + (_modo === k ? ' on' : '') + '" type="button" data-modo="' + k + '"><b>' + t + '</b><small>' + s + '</small></button>';
    b.innerHTML = (err ? '<div class="cf-warn">Could not close the count. ' + esc(err) + '</div>' : '') +
      '<div class="cf-vd ' + (todo ? 'ok' : '') + '"><div class="cf-vd-top"><svg class="cf-ring" viewBox="0 0 68 68" width="68" height="68" aria-hidden="true"><circle cx="34" cy="34" r="28" fill="none" stroke="rgba(255,255,255,.13)" stroke-width="7"/>' +
        '<circle cx="34" cy="34" r="28" fill="none" stroke="' + col + '" stroke-width="7" stroke-dasharray="' + L.toFixed(1) + '" stroke-dashoffset="' + (L * (1 - pct)).toFixed(1) + '" stroke-linecap="round" transform="rotate(-90 34 34)"/></svg>' +
        '<div class="cf-vd-t"><b>' + r.contados + ' of ' + r.total + '</b><span>products counted &middot; ' + Math.floor(pct * 100) + '%</span></div></div>' +
        '<div class="cf-vd-c">' + (todo ? 'Every product was counted.' : '<b>' + plural(n, 'product', 'products') + '</b> ' + (n === 1 ? 'has' : 'have') + ' no number. Pick below what happens to ' + (n === 1 ? 'it' : 'them') + '.') + '</div></div>' +
      (rap.length ? '<button class="cf-card urge" type="button" id="gcfRap"><i class="ti ti-trending-up cf-card-i" aria-hidden="true"></i><span class="cf-card-t"><b>' + plural(rap.length, 'fast mover', 'fast movers') + ' not counted</b><span>' + rap.slice(0, 3).map(x => esc(nombre(x.i)) + ' ' + deRitmo(x.i)).join(' &middot; ') + '</span></span><i class="ti ti-chevron-right cf-card-go" aria-hidden="true"></i></button>' : '') +
      (todo ? '' : '<button class="cf-card' + (rap.length ? '' : ' urge') + '" type="button" id="gcfVer"><i class="ti ti-list-search cf-card-i" aria-hidden="true"></i><span class="cf-card-t"><b>See the ' + n + ' missing</b><span>' + f.slice(0, 3).map(i => esc(nombre(i))).join(' &middot; ') + '</span></span><i class="ti ti-chevron-right cf-card-go" aria-hidden="true"></i></button>' +
        '<div class="cf-dec"><div class="cf-dec-k">' + (n === 1 ? 'That one' : 'Those ' + n) + '</div>' + op('keep', 'Leave ' + (n === 1 ? 'it' : 'them') + ' as not counted', U() && U().usados().length ? 'Their use waits for the next count' : 'The last number stays until the next count') + op('zero', 'Set ' + (n === 1 ? 'it' : 'them') + ' to zero', 'Only if there is none left') + '</div>') +
      '<div class="cf-pie"><button class="cf-b cf-b-go" id="gcfGo" type="button">Close the count</button><button class="cf-b cf-b-gh" id="gcfMas" type="button">Keep counting</button>' +
      '<div class="cf-nota">A closed count can’t be changed</div></div>';
    b.querySelectorAll('[data-modo]').forEach(x => { x.onclick = () => { _modo = x.dataset.modo; b.querySelectorAll('[data-modo]').forEach(y => y.classList.toggle('on', y === x)); }; });
    if (q('#gcfRap')) q('#gcfRap').onclick = () => { const id = rap[0].i.id; quitarCierre(); teclear(id); };
    if (q('#gcfVer')) q('#gcfVer').onclick = () => { _verFaltan = true; b.scrollTop = 0; pintarCierre(); };
    q('#gcfMas').onclick = () => quitarCierre();
    q('#gcfGo').onclick = cerrarConteo;
  }

  async function cerrarConteo() {
    if (!_cf || _cf.dataset.ocupado) return;
    _cf.dataset.ocupado = '1';
    _cf.querySelector('#gcfX').disabled = true;
    _cf.querySelector('.cf-body').innerHTML = '<div class="cf-status">Closing the count…</div>';
    try {
      const id = await C().cerrar(_modo);
      if (_cf) { _cf.remove(); _cf = null; }
      salir();
      if (!alaVista()) M().ir('groceries');
      abrirReporte(id);
      aviso('Count closed');
    } catch (e) {
      if (!_cf) return;
      delete _cf.dataset.ocupado;
      _cf.querySelector('#gcfX').disabled = false;
      if (e && e.codigo === 'cerrado') { _cf.remove(); _cf = null; salir(); }
      else pintarCierre(String((e && e.message) || e));
    }
  }

  // ── La tarjeta del Home ──────────────────────────────────────────────
  //
  // null mientras no haya tabla de conteos o productos: entonces va la de
  // la lista (mobile-groceries.js). `contado` la manda al fondo.
  function tarjeta() {
    const e = C().estado(), n = G().estado().items.length;
    C().cargar();
    if (O()) O().cargar();
    if (!e.hay || !n) return null;
    const u = e.cerrados[0], r = e.cuenta && C().resumen(), contado = !r && C().alDia(), cuentan = puede('contar');
    const pv = (b, s) => '<div class="m-hc-pv"><b>' + b + '</b><small>' + s + '</small></div>';
    const tot = (b, s) => '<div class="m-hc-tot"><b>' + b + '</b><span>' + s + '</span></div>';
    const it = G().estado().items, sinPar = it.filter(i => i.par == null).length;
    const bajo = it.filter(i => { const x = i.par != null && C().ultimo(i.id); return x && x.q < i.par; }).length;
    const abrir = () => { if (M()) M().ir('groceries'); };
    const contarYa = () => { abrir(); contar(); };
    const pd = contado ? pedir() : null;
    const X = r ? { kr: 'In progress', t: tot(r.contados, 'of ' + r.total + ' counted'), m: pv(r.faltan.length, 'left') + pv(r.ceros, 'out') + pv(diaCorto(e.cuenta.startedAt), 'started'), b: 'Resume count' }
      : contado ? { kr: 'Counted ' + dia(u.closedAt), t: tot(u.counted, 'of ' + u.products + ' counted'), m: pv(u.outs, 'out') + (pd && !pd.ya && pd.n ? pv(pd.n, 'to order') : pv(bajo, 'under par')) + (pd && pd.ya ? pv(diaCorto(pd.ya.createdAt), 'ordered') : pv(sinPar, 'no par yet')), b: pd && !pd.ya && pd.n ? 'Order' : 'See the count' }
      : { kr: 'Not counted yet', t: tot(n, n === 1 ? 'product to count' : 'products to count'), m: u ? pv(u.counted, 'counted') + pv(u.outs, 'were out') + pv(diaCorto(u.closedAt), 'last count') : pv(G().grupos().length, 'groups') + pv(n - sinPar, 'with a par') + pv(sinPar, 'no par yet'), b: 'Start count' };
    const va = !contado && cuentan;
    return { contado, abierto: !!r, kr: X.kr, libre: X.t + '<div class="m-hc-provs" style="grid-template-columns:repeat(3,1fr)">' + X.m + '</div>',
      btn: contado ? X.b : va ? X.b : 'Open', go: X.b === 'Order' ? () => { if (M()) MO().abrir(); } : contado ? () => { abrir(); abrirReporte(u.id); } : va ? contarYa : abrir };
  }

  // ── La pantalla ──────────────────────────────────────────────────────

  function alCambiar() {
    const a = C().tomarAviso();
    if (a) {
      // El conteo que se estaba haciendo ya no existe: seguir tecleando
      // empezaría otro sin querer.
      const s = document.querySelector('.m-gc-encima');
      if (s) s.remove();
      if (_cf && !_cf.dataset.ocupado) { _cf.remove(); _cf = null; }
      if (_ov) salir();
      aviso(a);
    }
    if (_ov) pintarContar();
    if (_cf) pintarCierre();
    if (alaVista()) pintar();
  }

  function registrar() {
    if (!M() || !G() || !C()) return;
    window.BarStockGroceriesCount.alCambiar(alCambiar);
    window.BarStockGroceries.alCambiar(() => { if (_ov) pintarContar(); if (alaVista()) pintar(); });
    if (O()) window.BarStockGroceriesOrder.alCambiar(() => { if (alaVista()) pintar(); });
    if (B()) B().alCambiar(alCambiar);
    M().register({
      id: 'groceries', icon: 'ti-basket', label: 'Groceries', tab: false,
      // En HouStock es Counts, y como en el bar no enciende ninguna pestaña.
      lado: 'house',
      mount(h) { _host = h; h.classList.add('m-gc'); },
      show(h) { _host = h; _vista = ''; h._html = ''; pintar(); G().cargar(true); C().cargar(true); if (O()) O().cargar(true); if (casa() && B()) B().cargar(); },
      // Dentro de un conteo cerrado, el gesto del borde vuelve a la entrada.
      atras(h, hacerlo) { if (_vista) { if (hacerlo) cerrarReporte(); return true; } if (hacerlo) { if (casa()) M().volver(); else alHome(); } return true; }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', registrar);
  else registrar();

  window.BarStockMobileGroceriesCount = { tarjeta, contar, abrirReporte, pedir, puede };
})();
