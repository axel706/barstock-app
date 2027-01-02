(() => {
  if (window.BarStockMobileGroceries) return;

  // ── Groceries en el teléfono ─────────────────────────────────────────
  //
  // Lámina "Inventario sin alcohol" (Axel, 2027-01-01): la lista con su
  // par, la página de cada producto, agregar a mano, el switch y la
  // tarjeta del Home. El dato y quien lo guarda, en groceries.js. La
  // entrada de la sección, contar y cerrar, en mobile-groceries-count.js.
  //
  // Son las pantallas de Inventory con otra lista, así que llevan SUS
  // clases y sus ids (#miSeg, #miNuevo, #miSave…): el cristal, los
  // colores y lo que se esconde a quien no puede editar cuelgan de esos
  // ids en mobile-app.css, y con otros nombres habría que repetir ocho
  // listas de reglas. Aquí todo se busca dentro de `host`, igual que en
  // mobile-inventory.js, y las dos pantallas no se ven nunca a la vez.
  //
  // Lo que aún no existe no se enseña: sin conteos no hay caja de "On
  // hand" ni columna de lo usado (regla de Axel: nada vacío en pantalla).

  // De qué categoría se habla: la elegida en HouStock, y en el bar siempre
  // Groceries (house-categorias.js). Lo que espera a la nube se queda con
  // la suya en una variable: mientras tanto se puede elegir otra.
  const B = () => window.BarStockCategorias;
  const MC = () => window.BarStockMobileCategorias;
  const de = (k, w) => () => (B() ? B().actual()[k]() : window[w]);
  const cat = () => (B() ? B().actual() : { k: 'groceries', n: 'Groceries' });
  const G = de('g', 'BarStockGroceries');
  const C = de('c', 'BarStockGroceriesCount');
  const P = () => window.BarStockMobileGroceriesCount;
  const U = de('u', 'BarStockGroceriesUse');
  // Lo que había en el último conteo que lo contó, o null.
  const hay = (id) => (C() ? C().ultimo(id) : null);
  // Rojo sin nada, verde si llega al par, ámbar si no (la lámina).
  const tono = (q, par) => (q === 0 ? '#f87171' : par == null ? '' : q >= par ? '#4ade80' : '#fbbf24');
  const dia = (t) => new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' }).format(new Date(t));
  const M = () => window.BarStockMobile;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const n2 = (n) => String(Math.round(Number(n) * 100) / 100);
  const aviso = (t) => { const T = window.BarStockToast; if (T && T.show) try { T.show(t); } catch (e) {} };
  const casa = () => { const L = window.BarStockLado; return !!L && L.actual() === 'house'; };
  const puede = (k) => { const P = window.BarStockGuest; return !P || !P.puede || P.puede(k); };
  const puedeEditar = () => puede('editar_productos');

  // _abre: el producto que se reabre al volver de su uso.
  let _abre = '', _host = null, _q = '', _solo = 'todo', _grupo = '';
  const alaVista = () => !!(_host && _host.classList.contains('on'));

  // ── Inventory de HouStock (Axel, 2027-01-01, con su captura) ─────────
  //
  // "Inventory debe ser asi, la diferencia donde ahora ponemos everything y
  // needs fixing irian las categorias, ejemplo groceries, supplies, food
  // depende que categorias y productos agreguemos". Es pestaña, sin atrás, y
  // en las pestañas de arriba van las categorías (mobile-categorias.js). Lo
  // que no tiene par pasa al botón de filtros. Desde el bar, todo como
  // estaba. Al cambiar de categoría, el filtro de la otra no vale.
  let _cat = '';
  function alDia() { const k = cat().k; if (_cat !== k) { _cat = k; _grupo = ''; _solo = 'todo'; return true; } return false; }

  // ── La lista ─────────────────────────────────────────────────────────

  function visibles() {
    const q = _q.trim().toLowerCase();
    return G().estado().items.filter(i =>
      (_solo !== 'nopar' || i.par == null) && (!_grupo || i.section === _grupo) &&
      (!q || (i.name + ' ' + i.section).toLowerCase().includes(q)));
  }

  const nada = (ico, t, s, boton) => '<div class="m-nada"><span class="m-nada-i"><i class="ti ti-' + ico + '" aria-hidden="true"></i></span>' +
    '<b>' + t + '</b><small>' + s + '</small></div>' + (boton || '');

  function pintarLista(host) {
    const caja = host.querySelector('#miList');
    if (!caja) return;
    const e = G().estado(), filas = visibles(), ot = otras();
    let html = e.fallo ? '<div class="m-set-err">' + esc(e.fallo) + (e.items.length ? ' This is the last copy on this phone.' : '') + '</div>' : '';
    if (filas.length) {
      html += filas.map(i => { const h = hay(i.id), c = h ? tono(h.q, i.par) : ''; return '<button type="button" class="m-inv" data-id="' + esc(i.id) + '">' +
        '<span class="m-inv-l"><span class="m-inv-n">' + esc(i.name) + '</span>' +
        '<span class="m-inv-meta">' + (i.par == null ? '<em class="m-flag m-flag-gris">no par</em>' : '') +
          '<span>' + esc(i.section) + '</span></span></span>' +
        // Sin contarlo todavía, lo que hay es un guion y no un cero: cero
        // sería decir que se acabó.
        '<span class="m-inv-v"><b' + (c ? ' style="color:' + c + '"' : '') + '>' + (h ? n2(h.q) : '–') + '</b><i>/' + (i.par == null ? '—' : n2(i.par)) + '</i></span></button>'; }).join('');
    } else if (!e.listo && !e.fallo) html += nada('basket', 'Loading the list', 'One moment.');
    else if (!e.items.length) { if (!e.fallo) html += nada('basket', 'No products yet', 'Add the first one with the green button.'); }
    else if (ot.length) html += '<div class="m-gc-nt">Not in ' + esc(cat().n) + '.</div>';
    else if (_solo === 'nopar' && !_q && !_grupo) html += nada('circle-check', 'Every product has a par', casa() ? 'Clear the filter to see the whole list.' : 'Switch to Everything to see the whole list.');
    else html += nada('search-off', 'Nothing matches', 'No product fits the filter and the search together.');
    // Lo que se busca puede estar en otra categoría: sale debajo, con su
    // nombre, y al tocarlo se pasa a ella.
    html += ot.map(o => '<div class="m-gc-sec"><span>In ' + esc(o.j.n) + '</span></div>' + o.L.map(i => '<button type="button" class="m-inv" data-id="' + esc(i.id) + '" data-de="' + esc(o.j.k) + '"><span class="m-inv-l"><span class="m-inv-n">' + esc(i.name) + '</span>' +
      '<span class="m-inv-meta"><span>' + esc(i.section) + '</span></span></span></button>').join('')).join('');
    if (caja._html === html) return;
    caja._html = html;
    caja.innerHTML = html;
  }
  function otras() {
    const q = _q.trim().toLowerCase();
    if (!q || !casa() || !B()) return [];
    return B().visibles().filter(j => j !== cat()).map(j => ({ j, L: j.g().estado().items.filter(i => (i.name + ' ' + i.section).toLowerCase().includes(q)) })).filter(o => o.L.length);
  }

  function pintarCabecera(host) {
    const it = G().estado().items, sin = it.filter(i => i.par == null).length;
    const seg = host.querySelector('#miSeg');
    const b = (k, t, n) => '<button type="button" class="' + (_solo === k ? 'on' : '') + '" data-s="' + k + '">' + t + ' <b>' + n + '</b></button>';
    const hou = casa() && !!MC();
    // Sin un solo producto en ninguna no hay nada que rotular.
    seg.hidden = hou && B().visibles().length < 2 && !it.length;
    seg.innerHTML = hou ? MC().botones(j => j.g().estado().items.length) : b('todo', 'Everything', it.length) + b('nopar', 'No par', sin);
    if (hou) MC().atar(host);
    else seg.querySelectorAll('button').forEach(x => { x.onclick = () => { _solo = x.dataset.s; pintarCabecera(host); pintarLista(host); }; });
    const inp = host.querySelector('#miInput');
    if (inp) inp.placeholder = 'Filter ' + it.length + (it.length === 1 ? ' item' : ' items');
    const aj = host.querySelector('#miAdj');
    if (aj) aj.classList.toggle('on', !!_grupo || (hou && _solo === 'nopar'));
  }

  function repintar(host) { if (alDia()) { const s = host.querySelector('#miScroll'); if (s) s.scrollTop = 0; } pintarCabecera(host); pintarLista(host); }

  // Una hoja de la app: se cierra con el fondo, con el asa o eligiendo.
  function abrirHoja(rotulo, dentro, clase) {
    const h = document.createElement('div');
    h.className = 'm-sheet'; h.id = 'mSheet';
    h.innerHTML = '<div class="m-sheet-bg"></div><div class="m-sheet-box ' + (clase || '') + '" role="dialog" aria-label="' + esc(rotulo) + '">' +
      '<div class="m-sheet-grip"></div>' + dentro + '</div>';
    document.body.appendChild(h);
    const cerrar = () => h.remove();
    if (window.BarStockSheet) window.BarStockSheet.enganchar(h, cerrar);
    h.querySelector('.m-sheet-bg').onclick = cerrar;
    return { h, cerrar };
  }

  function filtros(host) {
    const gs = G().grupos(), sin = G().estado().items.filter(i => i.par == null).length;
    // Sin nada a falta de par no hay qué filtrar.
    const par = casa() && (sin || _solo === 'nopar') ? '<div class="m-sheet-t">Par</div><div class="m-chips">' + [['todo', 'All'], ['nopar', 'No par ' + sin]].map(([k, t]) =>
      '<button type="button" class="m-chip' + (_solo === k ? ' on' : '') + '" data-p="' + k + '">' + t + '</button>').join('') + '</div>' : '';
    const { h, cerrar } = abrirHoja('Filters', par + '<div class="m-sheet-t">Group</div><div class="m-chips">' +
      ['', ...gs].map(g => '<button type="button" class="m-chip' + (_grupo === g ? ' on' : '') + '" data-g="' + esc(g) + '">' + esc(g || 'All') + '</button>').join('') + '</div>');
    h.querySelectorAll('[data-g]').forEach(b => { b.onclick = () => { _grupo = b.dataset.g; cerrar(); repintar(host); }; });
    h.querySelectorAll('[data-p]').forEach(b => { b.onclick = () => { _solo = b.dataset.p; cerrar(); repintar(host); }; });
  }

  // ── Elegir de una lista corta (el grupo, cómo se cuenta) ─────────────
  function elegir(titulo, ops, act, alElegir, nuevo) {
    const { h, cerrar } = abrirHoja(titulo, '<div class="m-edit-n">' + esc(titulo) + '</div>' +
      ops.map(o => '<button type="button" class="m-vend-op' + (o.k === act ? ' on' : '') + '" data-k="' + esc(o.k) + '"><span class="m-vend-n">' + esc(o.n) + '</span>' +
        (o.k === act ? '<i class="ti ti-check" aria-hidden="true"></i>' : '') + '</button>').join('') +
      (nuevo ? '<div class="m-sheet-t">New group</div><div class="m-money m-money-txt"><input id="mgNuevo" type="text" autocomplete="off" autocapitalize="words" aria-label="New group"></div>' +
        '<div class="m-acts"><button type="button" class="m-act m-act-ok" id="mgUsar">Use it</button></div>' : ''), 'm-vend-hoja');
    h.querySelectorAll('[data-k]').forEach(b => { b.onclick = () => { cerrar(); alElegir(b.dataset.k); }; });
    const u = h.querySelector('#mgUsar');
    if (u) u.onclick = () => { const v = h.querySelector('#mgNuevo').value.trim(); if (v) { cerrar(); alElegir(v); } };
  }

  // ── La página de un producto ─────────────────────────────────────────
  //
  // La de Inventory, sin botella: nombre, par, grupo y cómo se cuenta.
  // Guardar no saca de la página (la regla de Inventory, 2026-11-13).
  function cerrarFicha(host) {
    const ed = host && host.querySelector('.m-ed');
    if (ed) ed.remove();
    titulo();
  }

  function ficha(host, id) {
    const lista = G(), x = lista.estado().items.find(i => i.id === id);
    if (!x) return;
    cerrarFicha(host);
    let seccion = x.section, unidad = x.unit, nombrando = false;
    const edita = puedeEditar();
    const caja = (l, h) => '<fieldset class="m-ed-caja"><legend class="m-ed-lab">' + l + '</legend>' + h + '</fieldset>';
    const fila = (idb, idt, t) => '<button type="button" class="m-ed-fila m-ed-vend" id="' + idb + '"' + (edita ? '' : ' disabled') + '><span class="m-ed-k" id="' + idt + '">' + esc(t) + '</span>' +
      (edita ? '<span class="m-ed-chev"><i class="ti ti-chevron-down" aria-hidden="true"></i></span>' : '') + '</button>';
    // Lo usado desde el conteo anterior, lo que entró y lo de cada semana
    // (groceries-use.js). Sin dos conteos no hay nada que decir.
    function uso() {
      const p = U() && U().periodos(x.id)[0], r = p && U().ritmo(x.id), c = (b, s) => '<div><b>' + b + '</b><span>' + s + '</span></div>';
      if (!p) return '';
      return '<div class="m-cnt-mini m-gc-mini">' + c(p.uso != null ? n2(p.uso) : p.sobra ? '?' : '–', 'used since ' + dia(p.desde.closedAt)) + c(p.entro ? '+' + n2(p.entro) : '0', 'came in') + c(r ? U().num(r.porSemana) : '–', r && r.sube ? 'a week, rising' : 'a week') + '</div>' +
        '<button type="button" class="m-ed-fila m-ed-vend m-gc-verus" id="mgUso"><span class="m-ed-k">See count by count</span><span class="m-ed-chev"><i class="ti ti-chevron-right" aria-hidden="true"></i></span></button>';
    }
    const ed = document.createElement('div');
    ed.className = 'm-ed';
    ed.setAttribute('role', 'dialog');
    ed.setAttribute('aria-label', 'Edit product');
    ed.innerHTML = '<div class="m-ed-in"><div class="m-ed-hero" id="miHero"></div>' +
      caja('Par', edita
        ? '<div class="m-ed-paso"><button type="button" id="miLess" aria-label="Lower the par"><i class="ti ti-minus" aria-hidden="true"></i></button>' +
          '<input id="miPar" type="number" inputmode="decimal" step="any" min="0" placeholder="No par" aria-label="Par" value="' + (x.par == null ? '' : n2(x.par)) + '">' +
          '<button type="button" id="miMore" aria-label="Raise the par"><i class="ti ti-plus" aria-hidden="true"></i></button></div>'
        : '<div class="m-ed-in1"><span>' + (x.par == null ? 'No par' : n2(x.par)) + '</span></div>') +
      caja('Group', fila('mgGrupo', 'mgGrupoN', seccion)) +
      caja('Counted by', fila('mgUni', 'mgUniN', G().nombreUnidad(unidad))) +
      uso() + '<div class="m-nerr" id="miErr"></div>' +
      (edita ? '<div class="m-ed-acts"><button type="button" class="m-ed-del" id="miDel">Remove</button><button type="button" class="m-ed-save" id="miSave">Save</button></div>' : '') +
      '</div>';
    host.appendChild(ed);
    const q = (s) => ed.querySelector(s);
    const err = (t) => { q('#miErr').textContent = t || ''; };

    // Lo que hay, del último conteo que lo contó, y de qué día es.
    function enMano() {
      const h = hay(x.id);
      if (!h) return '';
      const c = tono(h.q, x.par);
      return '<fieldset class="m-fic-caja"><legend class="m-fic-rot">On hand</legend><div class="m-fic-big"><b' + (c ? ' style="color:' + c + '"' : '') + '>' + n2(h.q) + '</b><span>' +
        (x.par == null ? '' : 'of ' + n2(x.par) + ' par · ') + 'counted ' + dia(h.conteo.closedAt) + '</span></div></fieldset>';
    }

    function pintarNombre() {
      const sub = seccion + ' · counted ' + (unidad === 'each' ? 'each' : 'by the ' + unidad);
      q('#miHero').innerHTML = nombrando
        ? caja('Name', '<div class="m-ed-in1"><input id="mgName" type="text" autocomplete="off" autocapitalize="words" aria-label="Name" value="' + esc(nombrando === true ? x.name : nombrando) + '"></div>')
        : '<div class="m-fic m-fic-grande m-fic-bien"><div class="m-fic-n">' + esc(x.name) + '</div><div class="m-fic-s">' + esc(sub) +
          (edita ? '<button type="button" class="m-fic-ren" id="miRen"><i class="ti ti-pencil" aria-hidden="true"></i>Rename</button>' : '') + '</div>' + enMano() + '</div>';
      const r = q('#miRen');
      if (r) r.onclick = () => { nombrando = true; pintarNombre(); const i = q('#mgName'); i.focus(); i.oninput = () => { nombrando = i.value || ' '; }; };
      const i = q('#mgName');
      if (i) i.oninput = () => { nombrando = i.value || ' '; };
    }
    pintarNombre();

    const m = M();
    if (m && m.enBanda) m.enBanda('');
    if (m && m.alVolverBanda) m.alVolverBanda(() => cerrarFicha(host));
    if (q('#mgUso')) q('#mgUso').onclick = () => window.BarStockMobileGroceriesUse.abrir(x.id, () => { _abre = x.id; M().ir('groceries-list'); });
    if (!edita) return;

    const par = q('#miPar');
    const mover = (d) => { par.value = n2(Math.max(0, (Number(par.value) || 0) + d)); if (Number(par.value) === 0) par.value = ''; };
    q('#miLess').onclick = () => mover(-1);
    q('#miMore').onclick = () => mover(1);
    q('#mgGrupo').onclick = () => elegir('Group', G().grupos().map(g => ({ k: g, n: g })), seccion, (v) => { seccion = v; q('#mgGrupoN').textContent = v; pintarNombre(); }, true);
    q('#mgUni').onclick = () => elegir('Counted by', G().UNIDADES, unidad, (v) => { unidad = v; q('#mgUniN').textContent = G().nombreUnidad(v); pintarNombre(); });

    const save = q('#miSave');
    save.onclick = async () => {
      save.disabled = true; err('');
      try {
        const c = { par: par.value, section: seccion, unit: unidad };
        if (nombrando) c.name = q('#mgName').value;
        await lista.guardar(x.id, c);
        nombrando = false;
        const y = lista.estado().items.find(i => i.id === x.id) || x;
        par.value = y.par == null ? '' : n2(y.par);
        pintarNombre();
        aviso('Saved');
      } catch (e) { err('Not saved: ' + ((e && e.message) || e)); }
      save.disabled = false;
    };

    const del = q('#miDel');
    let armado = false;
    del.onclick = async () => {
      if (!armado) {
        armado = true; del.textContent = 'Tap again';
        setTimeout(() => { if (armado && del.isConnected) { armado = false; del.textContent = 'Remove'; } }, 4000);
        return;
      }
      armado = false; del.disabled = true; del.textContent = 'Removing…';
      try {
        await lista.quitar(x.id);
        cerrarFicha(host);
        aviso(x.name + ' is off the list');
      } catch (e) { del.disabled = false; del.textContent = 'Remove'; err('Not removed: ' + ((e && e.message) || e)); }
    };
  }

  // ── Agregar uno a mano ───────────────────────────────────────────────
  // También desde el conteo (mobile-groceries-count.js), que recibe la
  // hoja en `alAbrir` para ponerla por encima de la suya.
  function agregar(grupo, alAbrir, nombre) {
    const gs = G().grupos(), yo = cat(), lista = G();
    let seccion = grupo || gs[0] || '', unidad = 'each';
    // En HouStock, a qué categoría va, y de paso crear una. Contando no: va
    // a la que se está contando.
    const elige = !alAbrir && MC() && MC().puedeEditar();
    const { h, cerrar } = abrirHoja('Add a product',
      '<div class="m-edit-n">Add a product</div><div class="m-edit-s">It goes on the ' + esc(yo.n.toLowerCase()) + ' list only. The bar never sees it.</div>' +
      (elige ? '<div class="m-sheet-t">Category</div><div class="m-chips">' + B().visibles().map(j => '<button type="button" class="m-chip' + (j === yo ? ' on' : '') + '" data-cat="' + esc(j.k) + '">' + esc(j.n) + '</button>').join('') + '<button type="button" class="m-chip" data-cat="">+ New category</button></div>' : '') +
      '<div class="m-sheet-t">Name</div><div class="m-money m-money-txt"><input id="mnName" type="text" autocomplete="off" autocapitalize="words" placeholder="' + (yo.k === 'groceries' ? 'Oat milk' : 'Product name') + '" aria-label="Product name" value="' + esc(nombre || '') + '"></div>' +
      '<div class="m-sheet-t">Group</div><div class="m-chips">' + gs.map(g => '<button type="button" class="m-chip' + (g === seccion ? ' on' : '') + '" data-g="' + esc(g) + '">' + esc(g) + '</button>').join('') +
        '<button type="button" class="m-chip' + (gs.length ? '' : ' on') + '" data-g="">+ New group</button></div>' +
      '<div class="m-money m-money-txt" id="mgOtro" style="margin-top:10px' + (gs.length ? ';display:none' : '') + '"><input id="mgNuevo" type="text" autocomplete="off" autocapitalize="words" placeholder="Group name" aria-label="New group"' + (gs.length || yo.k === 'groceries' ? '' : ' value="' + esc(yo.n) + '"') + '></div>' +
      '<div class="m-sheet-t">Counted by</div><div class="m-chips">' + G().UNIDADES.map(u => '<button type="button" class="m-chip' + (u.k === unidad ? ' on' : '') + '" data-u="' + u.k + '">' + u.n + '</button>').join('') + '</div>' +
      '<div class="m-sheet-t">Par <span class="m-opt">optional</span></div><div class="m-step"><button type="button" id="mnLess" aria-label="Lower the par">&minus;</button>' +
        '<input id="mnPar" type="number" inputmode="decimal" step="any" min="0" value="0" aria-label="Par"><button type="button" id="mnMore" aria-label="Raise the par">+</button></div>' +
      '<div class="m-nerr" id="mnErr"></div>' +
      '<div class="m-acts"><button type="button" class="m-act" id="mnCancel">Cancel</button><button type="button" class="m-act m-act-ok" id="mnSave">Add it</button></div>', 'm-edit');
    if (alAbrir) alAbrir(h);
    const q = (s) => h.querySelector(s);
    const marcar = (sel, b) => h.querySelectorAll(sel).forEach(x => x.classList.toggle('on', x === b));
    h.querySelectorAll('[data-g]').forEach(b => { b.onclick = () => { seccion = b.dataset.g; marcar('[data-g]', b); q('#mgOtro').style.display = seccion ? 'none' : ''; if (!seccion) q('#mgNuevo').focus(); }; });
    h.querySelectorAll('[data-u]').forEach(b => { b.onclick = () => { unidad = b.dataset.u; marcar('[data-u]', b); }; });
    h.querySelectorAll('[data-cat]').forEach(b => { b.onclick = () => {
      const n = q('#mnName').value;
      if (b.dataset.cat === yo.k) return;
      cerrar();
      if (b.dataset.cat) { B().poner(b.dataset.cat); agregar('', null, n); }
      else MC().nombrar(null, () => agregar('', null, n));
    }; });
    const par = q('#mnPar');
    q('#mnLess').onclick = () => { par.value = n2(Math.max(0, (Number(par.value) || 0) - 1)); };
    q('#mnMore').onclick = () => { par.value = n2((Number(par.value) || 0) + 1); };
    q('#mnCancel').onclick = cerrar;
    q('#mnSave').onclick = async () => {
      const b = q('#mnSave');
      b.disabled = true; q('#mnErr').textContent = '';
      try {
        const x = await lista.agregar({ name: q('#mnName').value, section: seccion || q('#mgNuevo').value, unit: unidad, par: par.value });
        cerrar();
        aviso(x.name + ' added');
      } catch (e) { b.disabled = false; q('#mnErr').textContent = String((e && e.message) || e); }
    };
  }

  // ── La pantalla ──────────────────────────────────────────────────────

  function titulo() {
    const m = M();
    if (!m || !m.enBanda) return;
    // Como Inventory del bar: el nombre lo pone el bloque pegado
    // (band-dock.js) y el botón de la izquierda es Counts.
    if (casa()) { if (m.salirBanda) m.salirBanda(); return; }
    m.enBanda('Inventory', 'Groceries');
    if (m.alVolverBanda) m.alVolverBanda(() => m.ir('groceries'));
  }

  function mount(host) {
    _host = host;
    host.innerHTML = '<div id="miScroll"><div id="miPegado"><div class="m-seg" id="miSeg"></div>' +
      '<div class="m-inv-bar2"><div class="m-searchbar on m-vidrio"><i class="ti ti-search" aria-hidden="true"></i>' +
        '<input id="miInput" type="search" inputmode="search" autocomplete="off" placeholder="Filter items" aria-label="Filter items">' +
        '<button type="button" id="miClear" aria-label="Clear"><i class="ti ti-x" aria-hidden="true"></i></button></div>' +
        '<button type="button" class="m-adj" id="miAdj" aria-label="Filter by group"><i class="ti ti-adjustments-horizontal" aria-hidden="true"></i></button>' +
        '<button type="button" class="m-nuevo" id="miNuevo" aria-label="Add a product"><i class="ti ti-plus" aria-hidden="true"></i></button></div></div>' +
      '<div id="miList"></div></div>';
    const inp = host.querySelector('#miInput');
    inp.oninput = () => { _q = inp.value; pintarLista(host); };
    host.querySelector('#miClear').onclick = () => { _q = ''; inp.value = ''; pintarLista(host); inp.focus(); };
    host.querySelector('#miAdj').onclick = () => filtros(host);
    host.querySelector('#miNuevo').onclick = () => agregar(_grupo);
    host.querySelector('#miList').addEventListener('click', (e) => {
      const b = e.target && e.target.closest ? e.target.closest('.m-inv') : null;
      if (!b) return;
      if (b.dataset.de) { _q = ''; inp.value = ''; B().poner(b.dataset.de); }
      ficha(host, b.dataset.id);
    });
  }

  function show(host) {
    _host = host;
    cerrarFicha(host);
    repintar(host);
    G().cargar(true);
    if (C()) C().cargar(true);
    if (casa() && B()) B().cargar();
    const D = window.BarStockBandDock;
    if (D) D.enganchar({ pantalla: host, scroll: host.querySelector('#miScroll'), pegado: host.querySelector('#miPegado'), nombre: 'Inventory', siempre: true });
    if (_abre) { const id = _abre; _abre = ''; ficha(host, id); }
  }

  // ── La tarjeta del Home ──────────────────────────────────────────────
  // null con el switch apagado. El sitio lo decide groceries.js (colocar).
  // La del Home del bar es siempre la de Groceries, también si un aviso lo
  // abre por debajo de un conteo de otra categoría.
  const tarjeta = () => (B() && !casa() ? B().con(B().juegos()[0], armar) : armar());
  function armar() {
    const g = G();
    if (!g) return null;
    g.cargar();
    const e = g.estado();
    if (!e.hay || !e.encendido) return null;
    // Con conteos, su tarjeta; sin ellos, la de la lista.
    // "Desde la tarjeta groceries podamos llegar a la pantalla donde se
    // administra todo" (Axel, 2027-01-01): tocándola, o con Manage al lado
    // del botón del momento. En todos sus estados.
    const abre = () => { if (M()) M().ir('groceries'); };
    const marco = (o) => Object.assign({ fase: cat().k, abre }, o.btn === 'Open' ? {} : { btn2: 'Manage', go2: abre }, { soloTelefono: true, tono: 'violet', k: cat().n, btnTono: 'suave' }, o);
    const cta = P() && P().tarjeta();
    if (cta) return marco(cta);
    const n = e.items.length, sin = e.items.filter(i => i.par == null).length;
    const pv = (b, s) => '<div class="m-hc-pv"><b>' + b + '</b><small>' + s + '</small></div>';
    return marco({
      kr: (window.BARSTOCK_CONFIG || {}).LOCATION_NAME || '',
      libre: '<div class="m-hc-tot"><b>' + n + '</b><span>' + (n === 1 ? 'product' : 'products') + ' on the list</span></div>' +
        (n ? '<div class="m-hc-provs" style="grid-template-columns:repeat(3,1fr)">' + pv(g.grupos().length, 'groups') + pv(n - sin, 'with a par') + pv(sin, 'no par yet') + '</div>' : ''),
      btn: n ? 'Open the list' : 'Add products',
      go: () => { if (M()) M().ir('groceries-list'); }
    });
  }

  // ── El switch, en Settings › Counting ────────────────────────────────
  // La fila y la pieza de "Own background" (mobile-settings.js).
  let _err = '';
  function filaAjustes() {
    const g = window.BarStockGroceries;
    if (!g || !g.estado().hay) return '';
    const on = g.estado().encendido, LA = window.BarStockLado, AC = window.BarStockAcceso;
    // Quien no tiene HouStock no lo apaga para los demás.
    if (AC && AC.de().house === false) return '';
    // Dónde está HOY para quien lo lee (lado.js): en el Home hasta que
    // estrena HouStock; después, allá.
    const donde = !on ? 'A list apart from the bar.' : !(LA && LA.hay() && LA.estrenado()) ? 'Its card is on Home, on every phone here.'
      : LA.actual() === 'house' ? (B() && B().juegos().length > 1 ? 'Off hides HouStock, with every category, on every phone here.' : 'Here in HouStock. Off removes it on every phone here.') : 'In HouStock. Hold the logo to switch.';
    return '<div class="m-item m-set-ps-fila" id="mgFila"><i class="ti ti-basket" aria-hidden="true"></i>' +
      '<span class="m-item-t">Groceries<small>' + esc(_err || donde) + '</small></span>' +
      '<button type="button" class="m-pp-sw' + (on ? ' on' : '') + '" id="mgSw" role="switch" aria-checked="' + on + '" aria-label="Groceries"><i></i></button></div>';
  }
  function atarAjustes(host, pintar) {
    const b = host.querySelector('#mgSw');
    if (!b) return;
    b.onclick = async () => {
      b.disabled = true; _err = '';
      try { await window.BarStockGroceries.encender(!window.BarStockGroceries.estado().encendido); }
      catch (e) { _err = 'Could not save it. ' + ((e && e.message) || e); }
      pintar();
    };
  }

  function registrar() {
    if (!M() || !G()) return;
    const otra = () => { if (alaVista()) repintar(_host); };
    window.BarStockGroceries.alCambiar(otra);
    if (window.BarStockGroceriesCount) window.BarStockGroceriesCount.alCambiar(otra);
    if (B()) B().alCambiar(otra);
    M().register({
      id: 'groceries-list', icon: 'ti-package', label: 'Groceries inventory', tab: false, lado: 'house',
      hou: { label: 'Inventory', dibujo: 'caja', orden: 20 },
      mount, show,
      // Con un producto abierto, el gesto del borde vuelve a la lista.
      atras(host, hacerlo) {
        if (host && host.querySelector('.m-ed')) { if (hacerlo) cerrarFicha(host); return true; }
        if (casa()) return false;
        if (hacerlo) M().ir('groceries');
        return true;
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', registrar);
  else registrar();

  window.BarStockMobileGroceries = { tarjeta, agregar, filaAjustes, atarAjustes };
})();
