// ── render(): pintar el escritorio de antes ──────────────────────────
//
// Salió TAL CUAL del bloque grande de index.html (fase 2 de
// docs/plan-index.md, paso 16): render(), la función que casi todo llama
// después de cambiar un dato. Pinta las secciones del escritorio de antes
// (la tabla de la orden, Unmatched y sus pestañas; Inventory hasta el
// 2026-12-05), que siguen en el DOM escondidas detrás del escritorio
// nuevo, y avisa al panel de órdenes, al historial y a Spent. Con ella,
// el color de "to order" (toOrderClass).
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
  // La tabla de Inventory de antes (su búsqueda, sus pestañas de
  // proveedor y sus filas) se pintaba aquí. Se quitó con su HTML el
  // 2026-12-05 (paso 4 de "Quitar la estructura vieja de Inventory",
  // CLAUDE.md): nadie la veía, el Inventory de hoy es el de
  // desk-inventory.js en el escritorio y el de mobile-inventory.js en el
  // teléfono. Lo que pinta render() desde entonces es la orden de antes
  // (sólo sin el armazón, abajo) y Unmatched.

  // ── La orden de antes, sólo sin el armazón ─────────────────────────
  //
  // Con body.dk (desk-shell lo pone al montar, también en el teléfono)
  // Orders es desk-orders.js en el escritorio y mobile-orders.js en el
  // teléfono, y la tabla de antes va escondida detrás. Pintarla igual era
  // armar todas sus filas, sin que nadie las viera, tras cada guardado y
  // cada cambio en tiempo real. Export, Quick order y Order analysis del
  // escritorio ya no le hacen clic a sus botones (2026-12-05), y las
  // exportaciones salen de los datos (getCurrentVendorRows), no de esta
  // tabla. Sin el armazón (mientras carga) se pinta como siempre.
  const _conArmazon = !!(document.body && document.body.classList.contains('dk'));
  if (!_conArmazon) {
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
  }
  window.renderOrderHistory && window.renderOrderHistory();
  window.BarStockSpend && window.BarStockSpend.render();
  // El panel de la orden de antes (vspPanel) y el relleno de su tabla,
  // también sólo sin el armazón.
  if (!_conArmazon) {
    if(typeof renderVendorPanel === 'function') renderVendorPanel();
    padVendorRows();
  }
  // Aquí se repintaba el resumen del anaquel del panel de Inventory de
  // antes (BarStockInventoryValue.render, en #invItemPanel): se fue con
  // su HTML. Su cuenta (compute) la siguen usando el Home y desk-inventory.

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

// La búsqueda de la orden de antes repinta lo de aquí. Enganchada al
// cargar (paso 28 del plan): vivía en el bloque grande del index, que
// carga después. La búsqueda y el filtro de proveedor de Inventory, con
// setInventoryVendorFilter, se fueron con su tabla (2026-12-05).
bindIfExists('vendorSearchInput', 'input', render);
