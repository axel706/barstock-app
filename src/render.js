// ── render(): pintar el escritorio de antes ──────────────────────────
//
// Salió TAL CUAL del bloque grande de index.html (fase 2 de
// docs/plan-index.md, paso 16): render(), la función que casi todo llama
// después de cambiar un dato. Pinta las secciones del escritorio de antes
// (Inventory, la tabla de la orden, Unmatched y sus pestañas), que siguen
// en el DOM escondidas detrás del escritorio nuevo, y avisa al panel de
// órdenes, al historial y a Spent. Con ella, el color de "to order"
// (toOrderClass) y el filtro de proveedor de Inventory
// (setInventoryVendorFilter).
//
// Carga justo antes del bloque, tras los paneles que pinta
// (vendor-panel.js, inventory-panel.js): el bloque la llama al final,
// mientras carga. Lo congela el grupo 6n de tools/test-index-cuentas.js.

function toOrderClass(v, suggested, onHand){
  const sug = parseNum(suggested);
  const oh = parseNum(onHand);
  if (sug <= 0) return 'toorder-low';
  const ratio = oh / sug;
  if (ratio <= 0.25) return 'toorder-high';  // less than 25% of suggested → urgent
  if (ratio <= 0.60) return 'toorder-mid';   // 25-60% → medium
  return 'toorder-low';                       // above 60% → not urgent
}

function render(){
  const q = normalizeName(document.getElementById('searchInput')?.value || '');
  const vendorFilter = invVendorFilter || 'ALL';
  const inventoryVendors = getVendorsForFilter();
  // ── Lo quieto no se pinta ──────────────────────────────────────────
  //
  // Sin stock, sin par, sin movimiento en 8 semanas y ya no es nuevo.
  // Ver src/dormant-items.js. Si la vista item_activity no cargo, la
  // funcion devuelve false para todo y aqui no se esconde nada: el fallo
  // tiene que verse como "se ve todo", nunca como "desaparecio medio
  // inventario".
  // ── Aqui ya no se esconde nada ──────────────────────────────────
  //
  // Esta tabla escondia los "dormidos" —sin stock, sin par y quietos
  // ocho semanas— detras de un chip de "N hidden". El chip estaba a la
  // vista justo para que esconder no fuera silencioso, y aun asi
  // costo caro: contando de noche tres botellas no aparecian y parecia
  // que el inventario se estaba borrando.
  //
  // Y habia algo peor que no se veia venir: `estaQuieto` devuelve
  // false mientras sus datos no han cargado, asi que el mismo producto
  // estaba al entrar y desaparecia un segundo despues. Un filtro que
  // aparece solo al rato no es un filtro, es un fantasma.
  //
  // La lista enseña el inventario entero. La regla sigue viva donde si
  // tiene sentido: el total del conteo, en `src/count-session.js`.
  // ── La tabla de Inventory de antes, sólo sin el armazón ────────────
  //
  // Con body.dk (desk-shell lo pone al montar, también en el teléfono) la
  // tabla va en display: none (desk-inventory.css) y el Inventory que se
  // ve es el de desk-inventory o el del teléfono. Pintarla igual era
  // armar el HTML de todas las filas, sin que nadie lo viera, tras cada
  // guardado y cada cambio en tiempo real. Paso 1 de "Quitar la
  // estructura vieja de Inventory" (CLAUDE.md). Sin el armazón (mientras
  // carga, antes de que monte) se pinta como siempre.
  // Y si su HTML no está (se va: paso 3 del mismo plan), tampoco.
  const _invTabs = document.getElementById('inventoryVendorTabs');
  const _invBody = document.getElementById('inventoryBody');
  if (_invTabs && _invBody && !(document.body && document.body.classList.contains('dk'))) {
    _invTabs.innerHTML = inventoryVendors.map(v => `<div class="oh-filter-chip ${vendorFilter===v?'active':''}" onclick="setInventoryVendorFilter('${escapeJsAttr(v)}')">${v==='ALL'?'ALL':v}</div>`).join('');
    const base = state.master;
    const filtered = base.filter(r => (!q || r.itemNorm.includes(q) || normalizeName(r.code).includes(q)) && (vendorFilter==='ALL' || r.vendor===vendorFilter));
    const invVendorActive = vendorFilter !== 'ALL';
    // Toggle vendor column visibility
    const invTable = document.querySelector('#inventorySection table');
    if (invTable) {
      const invHeader = invTable.querySelector('thead tr');
      if (invHeader) {
        const vendorTh = invHeader.querySelectorAll('th')[2];
        if (vendorTh) vendorTh.style.display = invVendorActive ? 'none' : '';
      }
    }

    _invBody.innerHTML = filtered.map(r => {
      const idx = state.master.findIndex(m => m.itemNorm===r.itemNorm && String(m.code||'')===String(r.code||''));
      const catIcon = `<button class="tu-comment-btn${r.category ? ' has-comment' : ''}" onclick="openCategoryModal(${idx})" title="${r.category ? 'Category: ' + r.category : 'Assign category'}"><i class="ti ti-tag" aria-hidden="true"></i></button>`;
      const parKey = `${r.item}||${r.code || ''}`;
      const parData = window.parAdjustments ? window.parAdjustments.get(parKey) : null;
      const avgUsed = parData && parData.avgUsed !== null && parData.avgUsed !== undefined ? parData.avgUsed : null;
      const avgCell = _avgWkHidden ? '<i class="ti ti-eye-off" aria-hidden="true" style="font-size:14px;color:#f59e0b;opacity:.7"></i>' : (avgUsed !== null ? `<span style="font-weight:600">${avgUsed}</span>` : '<i class="ti ti-brain" aria-hidden="true" style="font-size:15px;color:var(--sub);opacity:.5"></i>');
      const vendorCell = invVendorActive ? '' : `<td class="col-vendor">${badge(r.vendor)}</td>`;
      // Las clases col-* existen para que el telefono pueda esconder
      // columnas por NOMBRE y no por posicion. La posicion aqui no es
      // fiable: con un filtro de proveedor activo, vendorCell queda vacio
      // y la fila pasa de ocho celdas a siete, asi que la cuarta celda es
      // ON HAND unas veces y VENDOR otras. Un nth-child escondería la
      // columna equivocada segun el filtro. Por nombre no hay ambiguedad.
      // Ninguna hoja de escritorio define estas clases: solo las usa
      // mobile.css dentro de su media query.
      return `<tr data-idx="${idx}" style="cursor:pointer" onclick="openInvPanel(${idx})"><td class="col-code">${escapeHtml(r.code)}</td><td class="col-item">${escapeHtml(r.item)}${getParChipHtml(r)}</td>${vendorCell}<td class="col-onhand">${fmt(r.onHand)}</td><td class="col-avg" style="text-align:center">${avgCell}</td><td class="col-sugg">${fmt(r.suggested)}</td><td class="col-toorder">${fmt(r.toOrder)}</td><td class="col-value">${fmtMoney(r.value)}</td></tr>`;
    }).join('') || (() => {
      if (!window.BarStockEmpty) return `<tr><td colspan="8" class="muted">No inventory loaded.</td></tr>`;
      // Dos situaciones que antes se veian identicas: no tener inventario
      // (usuario nuevo) o que el filtro no encontro nada (usuario buscando).
      const filtering = !!q || vendorFilter !== 'ALL';
      if (state.master.length && filtering) {
        return window.BarStockEmpty.row(8, {
          icon: 'ti-search-off',
          title: 'No matches',
          text: 'Nothing here matches your search or vendor filter.'
        });
      }
      return window.BarStockEmpty.row(8, {
        icon: 'ti-package',
        title: 'No inventory yet',
        text: 'Import a count to start tracking your items.'
      });
    })();
  }

  const vendors = getVendorsForFilter();
  document.getElementById('vendorTabs').innerHTML = vendors.map(v => `<div class="oh-filter-chip ${activeVendorTab===v?'active':''}" onclick="setVendorTab('${escapeJsAttr(v)}')">${v}</div>`).join('');
  let vendRows = getCurrentVendorRows();
  // Sort by urgency then by quantity to order descending
  vendRows = vendRows.slice().sort((a, b) => {
    const ratioA = parseNum(a.suggested) > 0 ? parseNum(a.onHand) / parseNum(a.suggested) : 1;
    const ratioB = parseNum(b.suggested) > 0 ? parseNum(b.onHand) / parseNum(b.suggested) : 1;
    const urgA = ratioA <= 0.25 ? 0 : ratioA <= 0.60 ? 1 : 2;
    const urgB = ratioB <= 0.25 ? 0 : ratioB <= 0.60 ? 1 : 2;
    if (urgA !== urgB) return urgA - urgB;
    return parseNum(b.toOrder) - parseNum(a.toOrder);
  });
  const vendorSectionBody = document.getElementById('vendorSectionBody');
  if(vendorSectionBody) vendorSectionBody.classList.toggle('compact-empty', vendRows.length === 0);
  const placeBar = document.getElementById('placeOrderBar');
  const placeableRows = canPlaceOrder() ? getOrderRowsForVendor(activeVendorTab) : [];
  const subtotalAmount = document.getElementById('vendorSubtotalAmount');
  if(subtotalAmount) subtotalAmount.textContent = fmtMoney(computeOrderSubtotal(placeableRows));
  if(placeBar) placeBar.classList.toggle('hidden', !(canPlaceOrder() && placeableRows.length));
  const placeBtn = document.getElementById('placeOrderBtn');
  if(placeBtn){ placeBtn.disabled = isPlacingOrder || !(canPlaceOrder() && placeableRows.length); }
  document.getElementById('vendorBody').innerHTML = vendRows.map((r) => {
    const masterIndex = state.master.findIndex(m => m.itemNorm===r.itemNorm && String(m.code||'')===String(r.code||''));
    const overrideActive = supportsManualFinalOrder(r.vendor) && r.orderOverride !== '' && r.orderOverride !== null && r.orderOverride !== undefined;
    const finalCell = supportsManualFinalOrder(r.vendor)
      ? `<div class="rowactions ${overrideActive ? 'final-override' : ''}"><input type="number" min="0" step="1" value="${overrideActive ? escapeHtml(String(r.orderOverride)) : ''}" placeholder="Auto ${fmt(r.toOrder)}" style="width:110px" onchange="updateFinalOrder(${masterIndex}, this.value)"><button onclick="resetFinalOrder(${masterIndex})">Auto</button></div>`
      : `<span class="muted">Auto only</span>`;
    const toClass = toOrderClass(r.toOrder, r.suggested, r.onHand);
    return `<tr data-idx="${masterIndex}" style="cursor:pointer" onclick="openVendorItemPanel(${masterIndex})"><td class="col-vendor">${badge(r.vendor)}</td><td class="badgecell">${orderingBadgeCell(r)}</td><td class="col-item">${escapeHtml(r.item)}${getParChipHtml(r)}</td><td class="col-onhand">${fmt(r.onHand)}</td><td class="col-sugg">${fmt(r.suggested)}</td><td class="toorder-col col-toorder" style="text-align:center"><span class="${toClass}" style="padding:3px 10px;border-radius:999px;display:inline-block">${fmt(r.toOrder)}</span></td><td class="col-final">${finalCell}</td></tr>`;
  }).join('') || (() => {
    const wasPlaced = placedOrderThisCycle(activeVendorTab);
    if (wasPlaced && activeVendorTab !== 'ALL') {
      // colspan 7, no 6: la tabla tiene siete columnas y con seis el
      // mensaje quedaba descentrado, empujado hacia la izquierda.
      return `<tr><td colspan="7" style="text-align:center;padding:48px 0"><i class="ti ti-circle-check" style="font-size:36px;display:block;margin:0 auto 12px;color:#22c55e"></i><strong style="font-size:15px;color:var(--text);display:block;margin-bottom:6px">All items ordered</strong><span style="font-size:13px;color:var(--sub)">No pending items for this vendor.</span></td></tr>`;
    }
    if (window.BarStockEmpty) {
      return window.BarStockEmpty.row(7, {
        icon: 'ti-shopping-cart-off',
        title: 'Nothing to order',
        text: 'Every item for this vendor is above its par level.'
      });
    }
    return `<tr><td colspan="6" style="text-align:center;padding:48px 0;color:var(--sub)">No items to order.</td></tr>`;
  })();
  const totalBottles = vendRows.reduce((sum, r) => sum + parseNum(getEffectiveOrder(r)), 0);
  const editedCount = vendRows.filter(r => supportsManualFinalOrder(r.vendor) && r.orderOverride !== '' && r.orderOverride !== null && r.orderOverride !== undefined).length;
  document.getElementById('vendorSummary').textContent = `Current list: ${vendRows.length} code${vendRows.length===1?'':'s'} | ${fmt(totalBottles)} bottle${Number(totalBottles)===1?'':'s'} | ${editedCount} edited`;
  window.renderOrderHistory && window.renderOrderHistory();
  window.BarStockSpend && window.BarStockSpend.render();
  if(typeof renderVendorPanel === 'function') renderVendorPanel();
  padVendorRows();
  // El resumen del anaquel se refresca con los datos, pero no pisa el
  // detalle de un articulo si hay uno abierto.
  if (window.BarStockInventoryValue && _invSelectedIdx === null) {
    window.BarStockInventoryValue.render();
  }

  document.getElementById('noMatchBody').innerHTML = state.noMatches.map((r,i)=>{
    const suggestion = bestMatch(r.rawItem);
    const suggestionHtml = suggestion ? `${escapeHtml(suggestion.row.item)} <span class="small muted">(${Math.round(suggestion.score*100)}% match)</span>` : `<span class="muted">No suggestion</span>`;
    const quick = suggestion ? `<button onclick="openLinkModal(${i}, ${suggestion.index})">Link Suggested</button>` : '';
    return `<tr><td>${escapeHtml(r.rawItem)}</td><td>${fmt(r.count)}</td><td>${suggestionHtml}</td><td><div class="rowactions"><button class="success" onclick="openNoMatchModal(${i})">Create Item</button><button onclick="openLinkModal(${i})">Link Existing</button>${quick}<button onclick="ignoreNoMatch(${i})">Ignore</button></div></td></tr>`;
  }).join('') || (window.BarStockEmpty
    // Cero no-matches es una BUENA noticia, no un vacio. Por eso va en
    // verde y con check, no en gris como si algo faltara.
    ? window.BarStockEmpty.row(4, {
        icon: 'ti-circle-check',
        tone: 'good',
        title: 'Everything matched',
        text: 'Every item in your last count was recognized.'
      })
    : `<tr><td colspan="4" class="muted">No no-matches right now. Nice.</td></tr>`);

  // Los contadores de la segunda linea del header se eliminaron: esa info
  // ahora vive en las mini-cards de la pantalla principal. Se escribe con
  // guarda por si algun dia vuelven; sin la guarda, render() reventaba.
  const _setMetric = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  _setMetric('itemsMetric', state.master.length);
  _setMetric('toOrderMetric', state.master.filter(r=>r.toOrder>0).length);
  _setMetric('noMatchMetric', state.noMatches.length);
  _setMetric('masterStatus', state.lastMasterName ? `Loaded: ${state.lastMasterName}` : 'No master loaded');
}

// El filtro vive en una variable, no en el value de un <select> oculto.
// Guardarlo ahi significaba que el filtro solo podia valer lo que
// alguien hubiera escrito a mano en el HTML, y fallaba sin ruido para
// cualquier otra cosa. El <select> se mantiene sincronizado porque hay
// un listener de 'change' colgado de el.
function setInventoryVendorFilter(v){
  invVendorFilter = String(v || 'ALL');
  const el = document.getElementById('vendorFilter');
  if (el) {
    if (!Array.from(el.options).some(o => o.value === invVendorFilter)) fillVendorSelect('vendorFilter', { conAll: true, valor: invVendorFilter });
    el.value = invVendorFilter;
  }
  render();
}
window.setInventoryVendorFilter = setInventoryVendorFilter;

// La búsqueda y el filtro de Inventory y la búsqueda de la orden, que
// repintan lo de aquí. Enganchados al cargar (paso 28 del plan): vivían en
// el bloque grande del index, que carga después. invVendorFilter, en state.js.
// Con bindIfExists: los dos primeros son de la tabla de Inventory de
// antes, que se va, y sin ellos la carga reventaba aquí.
bindIfExists('searchInput', 'input', render);
bindIfExists('vendorFilter', 'change', (e) => { invVendorFilter = e.target.value || 'ALL'; render(); });
bindIfExists('vendorSearchInput', 'input', render);
