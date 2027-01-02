(() => {
  if (window.BarStockDeskInventory) return;

  // ── Inventory en el escritorio (Axel, 2026-11-25) ────────────────────
  //
  // Con el estándar de las secciones (la sección es la pantalla), la barra
  // C ("un control segmentado suave y dos menús") y el producto en un
  // panel a la derecha (A). Lámina "Inventory · desktop" y "the bar that
  // sticks".
  //
  // TODAS las funciones del Inventory de antes se quedan, más las del
  // teléfono (el mapa está en la lámina y en CLAUDE.md), salvo lo que
  // Axel quitó a propósito:
  //   · el On Hand a mano (sólo lo escribe un conteo; para corregir el
  //     LIVE está ✎ Check the shelf),
  //   · Scan Price Invoice (los precios llegan de MarginEdge),
  //   · el modo foco (la sección ya es la pantalla entera).
  //
  // Este archivo no calcula nada propio: las filas y su orden son los del
  // teléfono (BarStockMobileInventory.filtrar / faltas), el número es el
  // LIVE (live-cache), el color el de product-hero, la ficha la de "Do we
  // have" (mobile-search.llenarFicha), y guardar pasa por lo de siempre
  // (BarStockItemEdit.renombrar / borrar, bsSaveItemFields,
  // updateFinalOrder, openCategoryModal, quickZeroSuggested).
  //
  // ── EL TIEMPO REAL (Axel: "debes estar seguro de que no se va a dañar")
  // No se toca: inventory-realtime.js sigue escuchando inventory_items,
  // recarga state.master, llama al render() de siempre y avisa
  // 'inventoryUpdated'. Aquí sólo se ESCUCHA ese aviso (y el del LIVE)
  // para repintar. Dos cuidados, porque cada recarga REEMPLAZA la lista:
  //   · el producto abierto se recuerda por su NOMBRE, no por su índice;
  //   · lo que estás editando en el panel (el borrador) no se pisa: con un
  //     borrador, el panel no se repinta; sólo la lista.

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v) => { const n = Number(v); return isFinite(n) ? n : 0; };
  const r1 = (v) => String(Math.round(num(v) * 10) / 10);
  const dinero = (v) => '$' + num(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const dinero0 = (v) => '$' + Math.round(num(v)).toLocaleString('en-US');
  const master = () => (window.state && window.state.master) || [];
  const MI = () => window.BarStockMobileInventory;
  const LC = () => window.BarStockLiveCache;
  const puede = (k) => { const g = window.BarStockGuest; return !g || !g.puede || g.puede(k); };

  let _sec = null, _caja = null;
  // Lo elegido. `_orden`: los tres del teléfono (valor, falta, nombre) o
  // una columna ('onhand', 'avg', 'par', 'pedir', 'precio', 'vendor').
  // La pestaña del panel: Overview ('ver') o Edit ('ed'). Cada producto
  // abre en Overview; repintar el mismo la conserva.
  let _tab = 'ver';
  let _tq = 0;
  let _vista = 'todo', _vendor = 'ALL', _orden = 'valor', _dir = 1, _q = '';
  let _sel = null;           // el NOMBRE del producto abierto
  let _borrador = null;      // { item, nombre, codigo, vendor, par, precio, override, renombrar }
  let _borrarArmado = false, _borrarT = null;

  function abierta() { return !!(_sec && _sec.classList.contains('bs-active-section')); }
  const idxDe = (nombre) => master().findIndex(r => r && r.item === nombre);

  const cuanto = (r) => LC() && LC().cuanto ? LC().cuanto(r) : num(r.onHand);
  const vivo = (r) => !!(LC() && LC().vivo && LC().vivo(r));
  const parAdj = (r) => { const m = window.parAdjustments; return m && m.get ? m.get(r.item + '||' + (r.code || '')) : null; };
  const color = (r) => { const H = window.BarStockProductHero; return H && H.tono ? H.tono(Object.assign({}, r, { onHand: cuanto(r) })).c : '#94a3b8'; };

  // ── Las filas ──
  function filas() {
    const M = MI();
    if (!M || !M.filtrar) return master().slice();
    const base = M.filtrar({ q: _q, filtro: _vista === 'agota' ? 'agota' : null, vendor: _vendor,
      solo: _vista === 'fix' ? 'fix' : 'todo', orden: ['valor', 'falta', 'nombre'].includes(_orden) ? _orden : 'valor' });
    if (['valor', 'falta', 'nombre'].includes(_orden) || _vista === 'agota') return base;
    const val = {
      onhand: (r) => cuanto(r), avg: (r) => { const p = parAdj(r); return p ? num(p.avgUsed) : -1; },
      par: (r) => num(r.suggested), pedir: (r) => num(r.toOrder), precio: (r) => num(r.value),
      vendor: (r) => String(r.vendor || 'UNKNOWN')
    }[_orden];
    return base.slice().sort((a, b) => {
      const x = val(a), y = val(b);
      return (typeof x === 'string' ? x.localeCompare(y) : x - y) * _dir || String(a.item).localeCompare(String(b.item));
    });
  }

  let _nSil = 0;
  function silueta(r) {
    const HC = window.BarStockHomeCartas, BP = window.BarStockBottleProfiles;
    if (!HC || !HC.silueta || !BP || !BP.formaDe) return '<span class="dki-sil0"></span>';
    const par = num(r.suggested);
    const lleno = par > 0 ? Math.max(0, Math.min(1, cuanto(r) / par)) : (cuanto(r) > 0 ? 1 : 0);
    return HC.silueta(BP.formaDe(r), lleno, 'dkiS' + (_nSil++));
  }

  // Price donde estaba On hand y On hand al final, donde termina la mirada
  // (Axel, 2026-11-26, lámina "Inventory rows", B). Los títulos de barra()
  // van en el mismo orden: comparten la rejilla.
  function fila(r) {
    const M = MI();
    const falt = M && M.faltas ? M.faltas(r) : [];
    const ag = LC() && LC().agota ? LC().agota(r) : null;
    const chip = typeof window.getParChipHtml === 'function' ? window.getParChipHtml(r) : '';
    const p = parAdj(r);
    const tam = num(r.bottleSizeMl) ? (num(r.bottleSizeMl) >= 1000 ? r1(num(r.bottleSizeMl) / 1000) + ' L' : num(r.bottleSizeMl) + ' ml') : '';
    const extra = [tam, r.category || ''].filter(Boolean).join(' · ');
    const par = num(r.suggested);
    const v = vivo(r);
    return `<div class="dki-fila${r.item === _sel ? ' sel' : ''}" data-item="${esc(r.item)}" role="button" tabindex="0">
      <span class="dki-silc" style="--liq:${color(r)}">${silueta(r)}</span>
      <span class="dki-n"><b>${esc(r.item)}</b><small>${v ? '<span class="dki-live">● Live</span>' : ''}${ag ? `<span class="dki-out ${ag.tono}">${esc(ag.txt)}</span>` : ''}${chip}${
        falt.map(f => `<span class="dki-falta ${f === 'no price' ? 'r' : f === 'no par' ? 'g' : 'a'}">${esc(f)}</span>`).join('')}${extra ? `<span>${esc(extra)}</span>` : ''}</small></span>
      <span class="dki-v">${typeof window.badge === 'function' ? window.badge(r.vendor || 'UNKNOWN') : esc(r.vendor || '')}</span>
      <span class="num dki-pr${num(r.value) > 0 ? '' : ' r'}">${num(r.value) > 0 ? dinero(r.value) : '—'}</span>
      <span class="num">${p && num(p.avgUsed) > 0 ? r1(p.avgUsed) : '—'}</span>
      <span class="num">${par > 0 ? r1(par) : '—'}</span>
      <span class="num">${num(r.toOrder) > 0 ? r1(r.toOrder) : '—'}</span>
      <span class="num dki-hay" style="color:${color(r)}">${v ? '≈' + r1(cuanto(r)) : r1(cuanto(r))}<small>/${par > 0 ? r1(par) : '—'}</small></span>
    </div>`;
  }

  // ── Debajo del header: las cifras ──
  //
  // Lámina "Section header · fixed places": la cabeza de la página y la
  // barra pegada se fueron (los controles están en el header, desk-
  // header.js), y aquí queda sólo lo que el header no dice. El número es
  // el MISMO del Home (BarStockMobileHome.estante): con el mismo nombre,
  // aquí se enseñaba lo contado y en el Home el LIVE (Axel, 2026-11-26).
  // El reparto por categoría sale de la misma cuenta, fila por fila
  // (contado + llegó − vendido, al precio de cada una: live-cache.dinero),
  // para que sus partes sumen el total que se ve.
  const COL = ['#38bdf8', '#c084fc', '#f59e0b', '#22c55e', '#f472b6', '#2dd4bf', '#fb7185', '#a3e635', '#818cf8', '#facc15'];
  function repartoVivo() {
    const precio = (r) => typeof window.parseNum === 'function' ? window.parseNum(r.value) : num(r.value);
    const mano = (r) => typeof window.parseNum === 'function' ? window.parseNum(r.onHand) : num(r.onHand);
    const L = LC();
    const por = new Map();
    for (const r of master()) {
      if (!r || !r.item) continue;
      const p = precio(r);
      if (p <= 0) continue;
      const v = L && L.vivo ? L.vivo(r) : null;
      const val = (mano(r) + (v ? num(v.llego) - num(v.vendido) : 0)) * p;
      const k = r.category || '';
      por.set(k, (por.get(k) || 0) + val);
    }
    return [...por.entries()].map(([name, value]) => ({ name, value })).filter(x => Math.abs(x.value) >= 0.5)
      .sort((a, b) => b.value - a.value);
  }
  // Las cuatro cifras de arriba (Axel, 2026-11-26, sobre el iPad: "me gusta
  // más este encabezado partido en 4 secciones […] en lugar de este que
  // sólo es Money on the shelf"). Money on the shelf sigue siendo el del
  // Home; Items, Needs fixing y Running out cuentan sobre TODO el
  // inventario (las vistas del header cuentan lo filtrado).
  const sinOrders = () => { const S = window.BarStockOrdersSwitch; return !!(S && S.apagado()); };
  // La hoja para pedir a mano (order-sheet.js), bajo las cifras: sólo con
  // Orders apagado en la locación y un conteo cerrado.
  const hoja = () => (window.BarStockOrderSheet && window.BarStockOrderSheet.disponible()
    ? '<div class="dki-hoja"><button type="button" class="dki-cr azul" id="dkiHoja"><i class="ti ti-printer" aria-hidden="true"></i><span data-osh>Order sheet</span></button>' +
      '<small>The last count by vendor, with a blank box for each order.</small></div>' : '');
  function cifras() {
    const MH = window.BarStockMobileHome;
    const e = MH && MH.estante ? MH.estante() : null;
    const L = LC();
    const bt = L && L.botellas ? L.botellas() : null;
    const V = window.BarStockInventoryValue;
    const c = V && V.compute ? V.compute() : null;
    const M = MI();
    const fix = M && M.faltas ? master().filter(r => M.faltas(r).length).length : 0;
    const RO = window.BarStockRunningOut;
    const agotan = RO && RO.lista ? RO.lista().length : 0;
    const sin = sinOrders();
    const otras = `
        <div class="dki-k"><u>Items</u><b>${master().length}</b><small>${c && c.uncategorized ? c.uncategorized + ' with no category' : 'all with a category'}</small></div>
        <div class="dki-k"><u>Needs fixing</u><b class="${fix ? 'a' : ''}">${fix}</b><small>${sin ? 'no vendor or price' : 'no vendor, price or par'}</small></div>
        <div class="dki-k"><u>Running out</u><b class="${agotan ? 'r' : ''}">${agotan}</b><small>before Sunday</small></div>`;
    if (!e) {
      const espera = L && L.listo && !L.listo();
      return `<div class="dki-cifras"><div class="dki-k dki-k1"><u>Money on the shelf</u><b>${espera ? '…' : '—'}</b><small>${espera ? 'Counting' : 'No prices yet'}</small></div>${otras}</div>
    <div class="dki-conteo" id="dkiConteo"></div>`;
    }
    // Sin LIVE (conteo activo, nada movido) el Home dice contado +
    // facturado: las categorías son las de lo contado y lo llegado va
    // aparte, sin repartir, para que todo sume lo mismo.
    let cats;
    if (e.live) cats = repartoVivo();
    else {
      cats = (c ? c.cats : []).map(x => ({ name: /uncategorized/.test(x.name) ? '' : x.name, value: x.value }));
      if (num(e.llego) > 0) cats.push({ name: '\u0000llego', value: num(e.llego) });
    }
    const suma = cats.reduce((a, x) => a + Math.max(0, x.value), 0) || 1;
    const nombre = (x) => x.name === '\u0000llego' ? 'Arrived since the count' : x.name || 'No category';
    const col = (x, k) => x.name === '\u0000llego' ? '#94a3b8' : !x.name ? '#64748b' : COL[k % COL.length];
    const ver = cats.slice(0, 6);
    const sobra = cats.slice(6).reduce((a, x) => a + x.value, 0);
    const linea = [bt ? (bt.live ? '≈' : '') + Math.round(bt.total).toLocaleString('en-US') + ' bottles' : '', e.live ? 'Live' : 'as counted',
      e.sin ? e.sin + ' in stock with no price' : ''].filter(Boolean).join(' · ');
    return `<div class="dki-cifras">
      <div class="dki-k dki-k1"><u>Money on the shelf</u><b>${e.live ? '≈' : ''}${dinero0(e.total)}</b><small>${esc(linea)}</small>
      ${ver.length ? `<span class="dki-cats">${ver.map((x, k) => `<i style="width:${(Math.max(0, x.value) / suma * 100).toFixed(2)}%;background:${col(x, k)}" title="${esc(nombre(x))} ${dinero0(x.value)}"></i>`).join('')}${sobra > 0 ? `<i style="width:${(sobra / suma * 100).toFixed(2)}%;background:#475569"></i>` : ''}</span>
        <span class="dki-ley">${ver.map((x, k) => `<span style="--c:${col(x, k)}">${esc(nombre(x))} ${dinero0(x.value)}</span>`).join('')}${sobra > 0 ? `<span style="--c:#475569">Other ${dinero0(sobra)}</span>` : ''}</span>` : ''}</div>${otras}
    </div>
    <div class="dki-conteo" id="dkiConteo"></div>`;
  }

  // ── Lo que va en el header (desk-header.js, sitios fijos) ──
  const cuentas = () => {
    const M = MI();
    if (!M || !M.filtrar) return { todo: master().length, fix: 0, agota: 0 };
    // Cuentan con lo que acota la lista (buscador y proveedor): "All 9"
    // dice que la lista está filtrada. Running out es la lista de la
    // tarjeta: sólo el buscador la acota (la regla del teléfono).
    return {
      todo: M.filtrar({ q: _q, vendor: _vendor, solo: 'todo' }).length,
      fix: M.filtrar({ q: _q, vendor: _vendor, solo: 'fix' }).length,
      agota: M.filtrar({ q: _q, filtro: 'agota' }).length
    };
  };
  const cap = (v) => String(v).toLowerCase().replace(/(^|\s)\S/g, m => m.toUpperCase());
  const ORDENES = [['valor', 'Money on the shelf', 'ti-currency-dollar', 'Value'], ['falta', 'Closest to empty', 'ti-battery-1', 'Lowest first'], ['nombre', 'Name', 'ti-sort-a-z', 'Name']];
  const COLS = { nombre: 'Product', vendor: 'Vendor', onhand: 'On hand', avg: 'Avg/wk', par: 'Par', pedir: 'To order', precio: 'Price' };
  const CABECERA = {
    titulo: 'Inventory',
    // La palabra es Inventory, a su principio: cierra el producto abierto y
    // sube. Sólo el ‹ lleva al Home (Axel, 2026-11-26).
    alTitulo() { if (_sel) elegir(_sel); if (window.scrollTo) window.scrollTo(0, 0); },
    // Sin Do we have (Axel, 2026-11-26): aquí se busca en el inventario,
    // con la lupa de afinar. Su hueco queda vacío.
    busca: false,
    vistas() {
      const n = cuentas();
      // Dos nombres: el largo y el corto, que el header usa sin sitio.
      const b = (k, t, corto, c, cls) => `<button type="button" data-dkc="vista" data-vista="${k}" class="${_vista === k ? 'on' : ''}"><span class="l">${t}</span><span class="c">${corto}</span><em class="${cls}">${c}</em></button>`;
      return `<div class="dkc-seg" role="group" aria-label="View">${b('todo', 'All', 'All', n.todo, '')}${b('fix', 'Needs fixing', 'Fix', n.fix, 'a')}${b('agota', 'Running out', 'Out', n.agota, 'r')}</div>`;
    },
    afinar() {
      const DH = window.BarStockDeskHeader;
      const agota = _vista === 'agota';
      const ord = ORDENES.find(o => o[0] === _orden);
      return [
        // La lupa: en Inventory se busca en el inventario (Do we have no
        // va aquí: CABECERA.busca = false).
        DH.campo({ id: 'dkiQ', icon: 'ti-search', placeholder: 'Search ' + master().length + ' items', value: _q }),
        DH.boton({ acc: 'vendor', icon: 'ti-truck', label: agota ? 'Not here' : 'All vendors', en: !agota && _vendor !== 'ALL', valor: 'Vendor: ' + cap(_vendor), apagado: agota }),
        // Un nombre corto: abierto, el botón aparta a sus vecinos hasta donde
        // hay sitio, y "Sort: Money on the shelf" no cabía (salía cortado).
        DH.boton({ acc: 'orden', icon: 'ti-arrows-sort', label: agota ? 'By date' : 'Sort: ' + (ord ? ord[3] : COLS[_orden] + (_dir < 0 ? ' ↓' : ' ↑')), apagado: agota })
      ];
    },
    acciones() {
      const DH = window.BarStockDeskHeader;
      return [
        DH.boton({ acc: 'contar', icon: 'ti-scan', label: 'Count', tono: 'azul' }),
        puede('editar_productos') ? DH.boton({ acc: 'nuevo', icon: 'ti-plus', label: 'Add item', tono: 'verde' }) : ''
      ];
    },
    extras() {
      if (!puede('editar_productos')) return [];
      return [
        window.BarStockAutoCategory ? { icon: 'ti-tags', label: 'Assign categories automatically', fn: () => accion('categorias') } : null,
        window.BarStockBottleAssign ? { icon: 'ti-bottle', label: 'Assign bottle shapes and sizes', fn: () => accion('botellas') } : null
      ].filter(Boolean);
    },
    alClic(ev, t) {
      if (!t) return;
      const a = t.dataset.dkc;
      const DH = window.BarStockDeskHeader;
      if (a === 'vista') { _vista = t.dataset.vista; pintar(); }
      else if (a === 'contar' || a === 'nuevo') accion(a);
      else if (a === 'vendor') {
        if (DH.abiertoMenu()) { DH.cerrarMenu(); return; }
        const vs = typeof window.getVendorsForFilter === 'function' ? window.getVendorsForFilter() : ['ALL'];
        DH.menu(t, vs.map(v => ({ icon: v === 'ALL' ? 'ti-list' : 'ti-truck', label: v === 'ALL' ? 'All vendors' : cap(v), on: v === _vendor, fn: () => { _vendor = v; pintar(); } })));
      } else if (a === 'orden') {
        if (DH.abiertoMenu()) { DH.cerrarMenu(); return; }
        const items = ORDENES.map(([k, txt, icon]) => ({ icon, label: txt, on: _orden === k, fn: () => { _orden = k; _dir = 1; pintar(); } }));
        if (!ORDENES.some(o => o[0] === _orden)) items.push({ sep: true }, { icon: 'ti-columns', label: 'By ' + COLS[_orden] + ' (column)', on: true, fn: () => {} });
        DH.menu(t, items);
      }
    },
    // La lista espera a que dejes de escribir (120 ms): repintarla en cada
    // letra la hacía ir a saltos ("super laggy", Axel), y la letra ya sale
    // al momento en el campo, que es del navegador.
    alEscribir(ev) {
      if (ev.target.id !== 'dkiQ') return;
      _q = ev.target.value;
      clearTimeout(_tq);
      _tq = setTimeout(() => { _tq = 0; pintar(); }, 120);
    }
  };

  function accion(a) {
    // La comprobación del ciclo es la del escáner, no el clic al botón
    // escondido de la tabla de antes (2026-12-05).
    if (a === 'contar') { const S = window.BarStockScanCount; if (S && typeof S.contar === 'function') S.contar(); }
    else if (a === 'nuevo' && typeof window.openNewItemModal === 'function') window.openNewItemModal();
    else if (a === 'categorias' && window.BarStockAutoCategory) window.BarStockAutoCategory.run();
    else if (a === 'botellas' && window.BarStockBottleAssign) window.BarStockBottleAssign.run();
  }

  // ── Los títulos de las columnas, pegados bajo el header ──
  function barra() {
    const col = (k, t, cls) => `<button type="button" class="dki-th${cls ? ' ' + cls : ''}${_orden === k ? ' on' : ''}" data-col="${k}">${t}${_orden === k ? (_dir < 0 ? ' ▾' : ' ▴') : ''}</button>`;
    return `
      <div class="dki-cols">
        <span></span>${col('nombre', 'Product')}${col('vendor', 'Vendor')}${col('precio', 'Price', 'num')}${col('avg', 'Avg/wk', 'num')}${col('par', 'Par', 'num')}${col('pedir', 'To order', 'num')}${col('onhand', 'On hand', 'num')}
      </div>`;
  }

  // ── El panel del producto (A) ──
  function panel(r, idx) {
    const edita = puede('editar_productos');
    const b = _borrador && _borrador.item === r.item ? _borrador : null;
    const vendors = typeof window.getVendorsWithUnknown === 'function' ? window.getVendorsWithUnknown() : [r.vendor || 'UNKNOWN'];
    const cap = (v) => String(v).toLowerCase().replace(/(^|\s)\S/g, m => m.toUpperCase());
    const vend = b ? b.vendor : (r.vendor || 'UNKNOWN');
    const par = b ? b.par : num(r.suggested);
    const precio = b ? b.precio : num(r.value);
    const ov = b ? b.override : (r.orderOverride === '' || r.orderOverride == null ? '' : r.orderOverride);
    const BP = window.BarStockBottleProfiles;
    // El nombre de la forma, con la regla de la fila "Bottle" del teléfono.
    const clave = BP && BP.resolveKey ? BP.resolveKey(r.bottleShape) : (r.bottleShape || 'generic');
    const prof = r.bottleShape && clave !== 'generic' && BP && BP.get ? BP.get(clave) : null;
    const forma = !r.bottleShape || clave === 'generic' ? 'Not set · generic bottle' : (prof && prof.name) || String(r.bottleShape);
    const manual = typeof window.supportsManualFinalOrder === 'function' && window.supportsManualFinalOrder(vend);
    // D1 (Axel, 2026-12-09, lámina "Product · on the desktop"): el panel
    // es la pantalla de producto del teléfono, en el mismo sitio y ancho.
    // Arriba la botella con su etiqueta y la luz del nivel, el nombre, su
    // renglón con "✎ Rename" y On hand en su caja (product-hero, `grande`,
    // con el lápiz de Check the shelf); en Edit los campos con el rótulo
    // en el borde y el par − n +. Sus estilos son los del teléfono,
    // generados bajo #dkiPanel (compartir-ficha.js). Ya no cabe sin
    // rodar: el panel rueda y Delete / Save se quedan abajo (sticky).
    const ren = !!(b && b.renombrar);
    const H = window.BarStockProductHero;
    const sub = [r.code, r.vendor, r.category, num(r.bottleSizeMl) ? num(r.bottleSizeMl) + ' ml' : ''].filter(Boolean).join(' · ');
    const campos = ren ? `
      <fieldset class="m-ed-caja"><legend class="m-ed-lab">Name</legend>
        <div class="m-ed-in1"><input id="dkiNombre" type="text" autocomplete="off" value="${esc(b.nombre)}" aria-label="Product name"></div></fieldset>
      <fieldset class="m-ed-caja"><legend class="m-ed-lab">Code</legend>
        <div class="m-ed-in1"><input id="dkiCodigo" type="text" autocomplete="off" value="${esc(b.codigo)}" placeholder="—" aria-label="Vendor code"></div></fieldset>
      <div class="m-ed-ren-n">Renames it everywhere at this location: counts, orders, invoices, Toast and recipes. Save to apply.</div>` : '';
    const renBtn = edita ? '<button type="button" class="m-fic-ren" data-acc="renombrar"><i class="ti ti-pencil" aria-hidden="true"></i>Rename</button>' : '';
    const heroH = H && H.html
      ? H.html(r, { par: parAdj(r), sub, grande: true, lapiz: idx, alSub: renBtn, bajoSub: `<div class="m-ed-rencaja">${campos}</div>` })
      : `<div class="m-fic-n">${esc(r.item)}</div><div class="m-fic-s">${esc(sub)}${renBtn}</div><div class="m-ed-rencaja">${campos}</div>`;
    const colorV = typeof window.vendorDotColor === 'function' ? window.vendorDotColor(vend) : '#94a3b8';
    const fila = (acc, txt) => `<button type="button" class="m-ed-fila" data-acc="${acc}"><span class="m-ed-k">${txt}</span>` +
      '<span class="m-ed-chev"><i class="ti ti-chevron-right" aria-hidden="true"></i></span></button>';
    const caja = (rot, html, cls) => `<fieldset class="m-ed-caja${cls ? ' ' + cls : ''}"><legend class="m-ed-lab">${rot}</legend>${html}</fieldset>`;
    const editar = !edita ? '' : `
      <div class="dki-ed">
        <u>Details <span>${b ? 'Not saved yet' : 'Changes save with Save'}</span></u>
        ${sinOrders() ? '' : caja('Par', `<div class="m-ed-paso">
            <button type="button" data-par="-1" aria-label="Lower the par"><i class="ti ti-minus" aria-hidden="true"></i></button>
            <input id="dkiPar" type="number" min="0" step="1" value="${esc(String(par))}" aria-label="Par">
            <button type="button" data-par="1" aria-label="Raise the par"><i class="ti ti-plus" aria-hidden="true"></i></button></div>`, 'dki-par')}
        ${caja('Vendor', `<div class="m-ed-fila dki-vend"><span class="m-ed-dot" style="background:${esc(colorV)}"></span>
            <select id="dkiVend" aria-label="Vendor">${vendors.map(v =>
              `<option value="${esc(v)}"${String(v).toUpperCase() === String(vend).toUpperCase() ? ' selected' : ''}>${esc(cap(v))}</option>`).join('')}</select>
            <span class="m-ed-chev"><i class="ti ti-chevron-down" aria-hidden="true"></i></span></div>`)}
        ${caja('Unit price', `<div class="m-ed-in1"><span>$</span><input id="dkiPrecio" type="number" min="0" step="0.01" value="${esc(String(precio))}" aria-label="Unit price"></div>`)}
        ${caja('Category', fila('categoria', esc(r.category || 'No category')))}
        ${caja('Bottle', fila('botella', esc(forma) + (num(r.bottleSizeMl) ? ' · ' + num(r.bottleSizeMl) + ' ml' : '')))}
        ${sinOrders() ? '' : caja('Order override', manual
          ? `<div class="m-ed-in1"><input id="dkiOv" type="number" min="0" step="1" placeholder="auto ${esc(r1(r.toOrder))}" value="${esc(String(ov))}" aria-label="Order override"></div>`
          : '<div class="m-ed-fila"><span class="m-ed-k dki-mut">Not for this vendor</span></div>')}
        <p class="dki-err" id="dkiErr"></p>
      </div>`;
    const tab = edita ? _tab : 'ver';
    return `
      <div class="dki-pn">
      <button type="button" class="dki-x dki-cr" data-acc="cerrar" aria-label="Close (Esc)"><i class="ti ti-x" aria-hidden="true"></i></button>
      <div class="m-ed-hero dki-hero${ren ? ' m-ed-ren-on' : ''}">${heroH}</div>
      <div class="dki-ficha m-ficha" id="dkiFicha"></div>
      <div class="dki-acts">
        ${puede('ordenes') ? '<button type="button" class="dki-cr azul" data-acc="pedir"><i class="ti ti-plus" aria-hidden="true"></i>Add to order</button>' : ''}
        ${edita && !sinOrders() && typeof window.openStockIn === 'function' ? '<button type="button" class="dki-cr" data-acc="recibido"><i class="ti ti-truck-delivery" aria-hidden="true"></i>Received</button>' : ''}
        <span class="dki-esp"></span>
        ${sinOrders() ? '' : '<button type="button" class="dki-cr dki-redondo" data-acc="mas" aria-label="More"><i class="ti ti-dots" aria-hidden="true"></i></button>'}
      </div>
      ${edita ? `<div class="dki-tabs" role="tablist">
        <button type="button" role="tab" data-tab="ver" class="${tab === 'ver' ? 'on' : ''}" aria-selected="${tab === 'ver'}">Overview</button>
        <button type="button" role="tab" data-tab="ed" class="${tab === 'ed' ? 'on' : ''}${b ? ' sucio' : ''}" aria-selected="${tab === 'ed'}">Edit</button>
      </div>` : ''}
      ${editar}
      ${edita ? `<div class="dki-pie">
        <button type="button" class="dki-cr rojo" data-acc="borrar">${_borrarArmado ? 'Click again to delete' : 'Delete'}</button>
        <span class="dki-esp"></span>
        <button type="button" class="dki-cr azul dki-guardar" data-acc="guardar"${b ? '' : ' disabled'}>Save</button>
      </div>` : ''}
      </div>`;
  }

  // ── Pintar ──
  let _pintando = false;
  function pintar(opts) {
    // Sólo en el escritorio: en el teléfono Inventory es su pantalla.
    if (!_caja || !abierta() || !document.body.classList.contains('dk')) return;
    _nSil = 0;
    const lista = filas();
    const idx = _sel ? idxDe(_sel) : -1;
    if (_sel && idx < 0) { _sel = null; _borrador = null; }      // lo borraron (aquí o en otro dispositivo)
    const conservarPanel = !!(_borrador && _sel && _caja.querySelector('#dkiPanel .dki-pn') && !(opts && opts.panel));

    _caja.querySelector('#dkiCabeza').innerHTML = cifras() + hoja();
    if (window.BarStockOrderSheet) window.BarStockOrderSheet.atar(_caja.querySelector('#dkiHoja'));
    // La barra del conteo a medias nacía en la tabla de Inventory de antes
    // y aquí se movía. Si no está (esa tabla se va), nace en su hueco y
    // count-resume la pinta al momento: si no, salía vacía hasta su
    // siguiente refresco (volver a la pestaña, cerrar el escáner).
    let conteo = document.getElementById('countResumeHost');
    const hueco = _caja.querySelector('#dkiConteo');
    if (!conteo && hueco) {
      conteo = document.createElement('div');
      conteo.id = 'countResumeHost';
      hueco.appendChild(conteo);
      const CR = window.BarStockCountResume;
      if (CR && typeof CR.refresh === 'function') CR.refresh();
    } else if (conteo && hueco && conteo.parentNode !== hueco) hueco.appendChild(conteo);
    _caja.querySelector('#dkiPega').innerHTML = barra();
    _caja.querySelector('#dkiLista').innerHTML = lista.length ? lista.map(fila).join('')
      : `<p class="dki-vacio">${_q.trim().length >= 2 ? 'Nothing matches.' : _vista === 'fix' ? 'Nothing left to fix.' : _vista === 'agota' ? 'Nothing runs out this week.' : master().length ? 'Nothing here with this vendor.' : 'No inventory yet.'}</p>`;
    const pan = _caja.querySelector('#dkiPanel');
    _caja.classList.toggle('con-panel', !!_sel);
    pan.dataset.tab = _sel && puede('editar_productos') ? _tab : 'ver';
    if (!_sel) { pan.innerHTML = ''; }
    else if (!conservarPanel) {
      pan.innerHTML = panel(master()[idx], idx);
      const ficha = pan.querySelector('#dkiFicha');
      const MS = window.BarStockMobileSearch;
      if (ficha && MS && MS.llenarFicha) MS.llenarFicha(ficha, idx, () => pintar({ panel: true }), false);
      // "Pour·IQ says the par should be…" va en Edit, justo debajo de Par
      // y Price (Axel, 2026-11-26): es una propuesta de cambiar el par, no
      // algo que mirar. Se MUEVE el bloque de la ficha (con su Apply ya
      // enganchado); sin Edit (sin permiso de editar), se queda en Overview.
      const iq = ficha && ficha.querySelector('.m-iqb');
      const duo = pan.querySelector('.dki-ed .dki-par');
      if (iq && duo) duo.after(iq);
    }
    // El header (vistas con sus cuentas, el filtro, lo que está en uso);
    // el campo del filtro conserva el foco y el cursor (desk-header).
    const DH = window.BarStockDeskHeader;
    if (DH && DH.refrescar) DH.refrescar('inventory');
  }
  let _raf = 0;
  const repintar = () => { if (_raf) return; _raf = requestAnimationFrame(() => { _raf = 0; pintar(); }); };

  // ── El borrador ──
  function leerBorrador(r) {
    const val = (id) => { const e = _caja.querySelector('#' + id); return e ? e.value : null; };
    const b = _borrador && _borrador.item === r.item ? _borrador : {
      item: r.item, nombre: r.item, codigo: r.code || '', vendor: r.vendor || 'UNKNOWN',
      par: num(r.suggested), precio: num(r.value), override: r.orderOverride === '' || r.orderOverride == null ? '' : r.orderOverride, renombrar: false
    };
    if (val('dkiNombre') !== null) b.nombre = val('dkiNombre');
    if (val('dkiCodigo') !== null) b.codigo = val('dkiCodigo');
    if (val('dkiVend') !== null) b.vendor = val('dkiVend');
    if (val('dkiPar') !== null) b.par = Math.max(0, num(val('dkiPar')));
    if (val('dkiPrecio') !== null) b.precio = Math.max(0, num(val('dkiPrecio')));
    if (val('dkiOv') !== null) b.override = val('dkiOv') === '' ? '' : Math.max(0, num(val('dkiOv')));
    return b;
  }
  function marcarSucio() {
    const g = _caja.querySelector('.dki-guardar');
    if (g) g.disabled = false;
    const t = _caja.querySelector('.dki-tabs [data-tab="ed"]');
    if (t) t.classList.add('sucio');
    const u = _caja.querySelector('.dki-ed > u span');
    if (u) u.textContent = 'Not saved yet';
  }

  async function guardar() {
    const idx = idxDe(_sel);
    const r = master()[idx];
    if (!r) return;
    const b = leerBorrador(r);
    const err = _caja.querySelector('#dkiErr');
    const g = _caja.querySelector('.dki-guardar');
    if (g) { g.disabled = true; g.textContent = 'Saving…'; }
    const fallo = (m) => { if (err) err.textContent = m; if (g) { g.disabled = false; g.textContent = 'Save'; } };
    try {
      // Primero el nombre: renombra en todas las tablas en una transacción
      // (item-edit.js, migración 038). Si falla, no se guarda nada más.
      const cambiaNombre = b.renombrar && (b.nombre.trim() !== r.item || b.codigo.trim() !== String(r.code || ''));
      if (cambiaNombre) {
        if (!b.nombre.trim()) return fallo('Give it a name.');
        const E = window.BarStockItemEdit;
        if (!E || !E.renombrar) return fallo('Not saved: the rename module is not loaded.');
        // renombrar() LANZA si la base no pudo (lo recoge el catch de
        // abajo, con lo que dijo) y devuelve lo que contestó la función:
        // cuántas filas de cada tabla, `renamed` y `compartidas`; no hay
        // ningún `ok`. Hasta el 2026-12-10 aquí se miraba `res.ok`, que no
        // existe: un renombre que SÍ se había hecho en la base salía como
        // "Not saved: unknown error" y no se recargaba. La prueba no lo
        // veía porque su doble contestaba { ok: true }.
        const res = await E.renombrar(r, { nombre: b.nombre.trim(), codigo: b.codigo.trim() });
        if (res && res.compartidas) alert('Renamed at this location. Another location still has an item with the old name, so the shared barcode and bottle shape stay with it.');
      }
      const i2 = idxDe(cambiaNombre ? b.nombre.trim() : r.item);
      const ok = typeof window.bsSaveItemFields === 'function'
        ? await window.bsSaveItemFields(i2, { vendor: String(b.vendor || 'UNKNOWN').toUpperCase(), suggested: b.par, value: b.precio }) : false;
      if (!ok) return fallo('Not saved. Check the connection and try again.');
      // El override, por su camino de siempre (lo leen Orders y el teléfono).
      const r2 = master()[i2];
      const antes = r.orderOverride === '' || r.orderOverride == null ? '' : num(r.orderOverride);
      if (r2 && b.override !== antes && typeof window.updateFinalOrder === 'function') window.updateFinalOrder(i2, b.override === '' ? '' : String(b.override));
      _borrador = null;
      // Un renombre ya no recarga la app (Axel, 2026-12-10): se tira lo
      // que guardaba el nombre viejo y se relee (item-edit.ponerAlDia), y
      // el panel se queda en el producto, que se sigue por su NOMBRE
      // (la relectura cambia los objetos y su orden).
      const nombreYa = r2 ? r2.item : null;
      if (cambiaNombre && window.BarStockItemEdit.ponerAlDia) await window.BarStockItemEdit.ponerAlDia();
      _sel = nombreYa;
      pintar({ panel: true });
    } catch (e) {
      fallo('Not saved: ' + (e && e.message || e));
    }
  }

  async function borrar() {
    const idx = idxDe(_sel);
    const r = master()[idx];
    if (!r) return;
    if (!_borrarArmado) {
      _borrarArmado = true;
      clearTimeout(_borrarT);
      _borrarT = setTimeout(() => { _borrarArmado = false; pintar({ panel: !_borrador }); }, 4000);
      const btn = _caja.querySelector('[data-acc="borrar"]');
      if (btn) btn.textContent = 'Click again to delete';
      return;
    }
    _borrarArmado = false;
    clearTimeout(_borrarT);
    const E = window.BarStockItemEdit;
    const err = _caja.querySelector('#dkiErr');
    // Respaldo de Time Machine antes; sin respaldo no se borra (item-edit.js).
    const res = E && E.borrar ? await E.borrar(r) : { ok: false, error: 'Not loaded.' };
    if (!res || !res.ok) { if (err) err.textContent = 'Not deleted: ' + ((res && res.error) || 'unknown error'); return; }
    if (typeof window.setStatus === 'function') window.setStatus(`Deleted ${r.item}. A backup is in Time Machine.`);
    _sel = null; _borrador = null;
    if (typeof window.render === 'function') window.render();
    pintar();
  }

  function elegir(nombre) {
    if (_borrador && _borrador.item !== nombre && !confirm('Discard the changes you have not saved?')) return;
    if (_borrador && _borrador.item !== nombre) _borrador = null;
    _sel = _sel === nombre ? null : nombre;
    _tab = 'ver';
    _borrarArmado = false;
    // Abrir o cerrar el panel quita o pone las cuatro cifras de arriba, y
    // la lista sube o baja ~300 px: la fila tocada saltaba bajo el dedo.
    // Se mide antes y después y la página compensa la diferencia.
    const fila = (n) => [..._caja.querySelectorAll('.dki-fila')].find(f => f.dataset.item === n);
    const f0 = fila(nombre);
    const y0 = f0 ? f0.getBoundingClientRect().top : null;
    pintar({ panel: true });
    const f1 = y0 === null ? null : fila(nombre);
    if (f1) { const d = f1.getBoundingClientRect().top - y0; if (Math.abs(d) > 1 && window.scrollBy) window.scrollBy(0, d); }
  }

  // ── Los toques ──
  function alClic(ev) {
    const t = ev.target;
    if (t.closest('.par-chip')) return;          // el chip de Pour·IQ abre lo suyo
    // El lápiz de Check the shelf (y su "Change") en la cabecera grande:
    // la ficha lo engancha en su propia caja y la cabecera va fuera de ella.
    const ck = t.closest('.dki-hero [data-check]');
    if (ck) { const rr = master()[Number(ck.dataset.check)]; if (rr && window.BarStockCheckShelf) window.BarStockCheckShelf.abrir(rr); return; }
    const acc = t.closest('[data-acc]');
    if (acc) {
      const a = acc.dataset.acc;
      const r = _sel ? master()[idxDe(_sel)] : null;
      const idx = _sel ? idxDe(_sel) : -1;
      if (a === 'cerrar') elegir(_sel);
      else if (a === 'renombrar' && r) { _borrador = leerBorrador(r); _borrador.renombrar = true; pintar({ panel: true }); const n = _caja.querySelector('#dkiNombre'); if (n) n.focus(); }
      else if (a === 'categoria' && idx >= 0 && typeof window.openCategoryModal === 'function') window.openCategoryModal(idx);
      else if (a === 'botella' && r && window.BarStockBottlePicker) window.BarStockBottlePicker.open(r, () => pintar({ panel: !_borrador }));
      else if (a === 'pedir') { const m = _caja.querySelector('#msAdd'); if (m) m.click(); }
      else if (a === 'mas' && idx >= 0) {
        const DH = window.BarStockDeskHeader;
        const items = [];
        if (typeof window.openItemInfoModal === 'function') items.push({ icon: 'ti-chart-dots', label: 'Pour·IQ history', fn: () => window.openItemInfoModal(idx) });
        if (puede('editar_productos') && typeof window.quickZeroSuggested === 'function') items.push({ icon: 'ti-circle-off', label: 'Zero par', fn: () => window.quickZeroSuggested(idx) });
        if (DH && DH.menu && items.length) DH.menu(acc, items);
      }
      else if (a === 'info' && idx >= 0) window.openItemInfoModal(idx);
      // Lo comprado fuera de una orden (la tienda) entra a Pour·IQ como
      // "ordered", no al on hand: openStockIn de index.html, el de siempre.
      else if (a === 'recibido' && idx >= 0) window.openStockIn(idx);
      else if (a === 'cero' && idx >= 0 && typeof window.quickZeroSuggested === 'function') window.quickZeroSuggested(idx);
      else if (a === 'borrar') borrar();
      else if (a === 'guardar') guardar();
      return;
    }
    // Cambiar de pestaña no repinta: la ficha (y lo que carga sola) se queda.
    const tb = t.closest('.dki-tabs [data-tab]');
    if (tb) {
      _tab = tb.dataset.tab;
      const pan = _caja.querySelector('#dkiPanel');
      pan.dataset.tab = _tab;
      pan.querySelectorAll('.dki-tabs [data-tab]').forEach(x => { x.classList.toggle('on', x === tb); x.setAttribute('aria-selected', String(x === tb)); });
      return;
    }
    const pb = t.closest('[data-par]');
    if (pb) {
      const r = master()[idxDe(_sel)];
      const inp = _caja.querySelector('#dkiPar');
      if (r && inp) { inp.value = Math.max(0, num(inp.value) + Number(pb.dataset.par)); _borrador = leerBorrador(r); marcarSucio(); }
      return;
    }
    const c = t.closest('[data-col]');
    if (c) { const k = c.dataset.col; if (_orden === k) _dir = -_dir; else { _orden = k; _dir = /nombre|vendor/.test(k) ? 1 : -1; } pintar(); return; }
    const f = t.closest('.dki-fila');
    if (f) elegir(f.dataset.item);
  }
  function alCambiar(ev) {
    const id = ev.target.id;
    if (/^dki(Vend|Par|Precio|Ov|Nombre|Codigo)$/.test(id)) { const r = master()[idxDe(_sel)]; if (r) { _borrador = leerBorrador(r); marcarSucio(); } }
  }
  function alEscribir(ev) {
    if (/^dki(Par|Precio|Ov|Nombre|Codigo)$/.test(ev.target.id)) { const r = master()[idxDe(_sel)]; if (r) { _borrador = leerBorrador(r); marcarSucio(); } }
  }
  // Esc cierra el panel (antes que "volver al Home" de desk-shell), y ↑ ↓
  // pasan de producto con el panel abierto. Escribiendo en un campo, no.
  function alTeclado(ev) {
    if (!abierta() || !_sel) return;
    const t = ev.target;
    if (t && /^(input|textarea|select)$/i.test(t.tagName || '')) return;
    if (document.getElementById('mSheet') || document.querySelector('.modalbg:not(.hidden)')) return;
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); elegir(_sel); }
    else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      const l = filas();
      const i = l.findIndex(r => r.item === _sel);
      const j = i + (ev.key === 'ArrowDown' ? 1 : -1);
      if (l[j]) { ev.preventDefault(); elegir(l[j].item); const f = _caja.querySelector('.dki-fila.sel'); if (f && f.scrollIntoView) f.scrollIntoView({ block: 'nearest' }); }
    }
  }

  function montar() {
    if (_caja) return;
    _sec = document.getElementById('inventorySection');
    if (!_sec) return;
    // dk-pantalla: la forma de las secciones (desk-shell.css). En el
    // teléfono no hace nada: sus reglas son de body.dk.
    _sec.classList.add('dk-pantalla', 'dk-inv-sec');
    _caja = document.createElement('div');
    _caja.id = 'dkInv';
    // El panel va FUERA de #dkiMain: #dkiMain es el contenedor de las
    // reglas de ancho (container), y un contenedor hace de caja a lo fijo
    // de dentro; con el panel dentro, su `position: fixed` rodaba con la
    // página (el cajón del iPad).
    _caja.innerHTML = `<div class="dki-main" id="dkiMain"><header class="dki-cabeza" id="dkiCabeza"></header>
      <div class="dki-pega" id="dkiPega"></div>
      <div class="dki-cuerpo"><div class="dki-lista" id="dkiLista"></div></div></div>
      <aside class="dki-panel" id="dkiPanel" aria-label="Product"></aside>`;
    _sec.insertBefore(_caja, _sec.firstChild);
    _caja.addEventListener('click', alClic);
    _caja.addEventListener('change', alCambiar);
    _caja.addEventListener('input', alEscribir);
    _caja.addEventListener('keydown', (ev) => { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.classList && ev.target.classList.contains('dki-fila')) { ev.preventDefault(); elegir(ev.target.dataset.item); } });
    window.addEventListener('keydown', alTeclado, true);
    // Al abrirse la sección se pinta.
    new MutationObserver(() => { if (abierta()) pintar({ panel: true }); }).observe(_sec, { attributes: true, attributeFilter: ['class'] });
    // El tiempo real y lo que mueve los números: se repinta lo que se ve.
    const E = window.BarStockEvents;
    if (E && E.on) ['inventoryUpdated', 'ordersUpdated', 'parAdjustmentsUpdated'].forEach(n => E.on(n, repintar));
    if (LC() && LC().alCambiar) LC().alCambiar(repintar);
    if (window.BarStockOrdersSwitch) window.BarStockOrdersSwitch.alCambiar(repintar);
    // Al cerrar un conteo sale la hoja, sin esperar a entrar otra vez.
    // El panel ya no se aprieta para caber (Sold in Toast sin sus barras):
    // con la botella grande (D1, 2026-12-09) no cabe nunca y Axel eligió
    // que ruede.
    const DH = window.BarStockDeskHeader;
    if (DH && DH.registrar) DH.registrar('inventory', CABECERA);
  }

  if (document.getElementById('inventorySection')) montar();
  else document.addEventListener('DOMContentLoaded', montar);

  window.BarStockDeskInventory = { montar, pintar, abierta, elegir: (n) => elegir(n), _estado: () => ({ sel: _sel, borrador: _borrador, vista: _vista, vendor: _vendor, orden: _orden, q: _q }) };
})();
