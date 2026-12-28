// ── El panel de órdenes del escritorio de antes ──────────────────────
//
// Salió TAL CUAL del bloque grande de index.html (fase 2 de
// docs/plan-index.md, paso 14): la sección Orders del escritorio de antes,
// que sigue en el DOM escondida detrás de desk-orders.js y a la que aún le
// hacen clic Export, Quick order y Order analysis. Las filas de la orden
// del proveedor elegido (getCurrentVendorRows, que usan los exports), si
// ya se colocó en este ciclo (placedOrderThisCycle, que usa cycle-open),
// la marca de precio registrado, el panel lateral (renderVendorPanel), el
// alto de la tabla (padVendorRows), cambiar de proveedor (setVendorTab,
// que usa desk-orders), el panel de un producto y lo excluido.
//
// Eran seis tramos del bloque; van juntos porque son la misma pantalla.
// Carga justo antes del bloque: render() la pinta al final del bloque,
// mientras carga. Usa `state` y `activeVendorTab` (src/state.js) y la
// cuenta de src/order-math.js. Lo congela el grupo 6l de
// tools/test-index-cuentas.js.

function getCurrentVendorRows(){
  const q = vendorQuery();
  return state.master.filter(r => {
    const effective = getEffectiveOrder(r);
    const shouldShow = parseNum(effective) > 0;
    const matchesVendor = (activeVendorTab==='ALL' || ordenaA(r)===activeVendorTab);
    const matchesSearch = !q || r.itemNorm.includes(q) || normalizeName(r.code).includes(q) || normalizeName(r.vendor).includes(q);
    return shouldShow && matchesVendor && matchesSearch && !isRowPlaced(r);
  });
}
function vendorLabel(){ return activeVendorTab==='ALL' ? 'All Vendors' : activeVendorTab; }
window.getActiveVendorTab = function(){ return activeVendorTab; };

// ── "Orden colocada" en el panel lateral: comprobarlo, no creerlo ──────
//
// `vsp_placed_<proveedor>` es una bandera en el sessionStorage del
// navegador que se escribe al colocar una orden. El problema es de quien
// la borra: lo hacen el import de un conteo por archivo, el reset de on
// hand y el vaciado del historial — pero NO el cierre de un conteo desde
// el telefono, que se anadio despues y no heredo esa limpieza.
//
// Y aunque la heredara no bastaria: sessionStorage es de un navegador.
// Contar en el telefono jamas podria limpiar la bandera de la laptop.
//
// El resultado era que el panel se quedaba clavado en la orden de la
// semana pasada mientras la tabla pedia productos del ciclo nuevo. Sin
// salida limpia: el unico boton a mano era "reabrir", que carga esa orden
// vieja sobre la actual.
//
// Asi que la bandera deja de ser la verdad y pasa a ser una pista que hay
// que verificar: se busca la orden y se pregunta si cae dentro del ciclo
// abierto. `BarStockCycle.contains()` ya responde eso y es lo mismo que
// usan el historial y rebuildPlacedOrdersFromHistory, asi que las tres
// vistas no pueden discrepar. Si la orden es de antes, la bandera es
// basura y se tira.
function placedOrderThisCycle(vendor){
  const k = 'vsp_placed_' + vendor;
  const id = sessionStorage.getItem(k);
  if (!id) return null;
  if (id === '__pending__') return '__pending__';
  const o = (state.orderHistory || []).find(x => x.id === id);
  // Sin BarStockCycle cargado, contains() no se puede preguntar y se
  // deja pasar: es como se comportaba antes, y equivocarse aqui solo
  // ensena un panel de mas, no borra nada.
  const fuera = o && window.BarStockCycle &&
                !window.BarStockCycle.contains(o.createdAt || o.date);
  if (!o || fuera) { sessionStorage.removeItem(k); return null; }
  return o;
}
function canPlaceOrder(){ return getActiveVendors().includes(activeVendorTab) && activeVendorTab !== 'UNKNOWN'; }

function hasRegisteredValueForOrdering(row){
  if(parseNum(row && row.value) > 0) return true;
  const code = String((row && row.code) || '').trim();
  const itemNorm = normalizeName((row && row.item) || '');
  const match = (state.master || []).find(m =>
    (code && String(m.code || '').trim() === code) ||
    (itemNorm && normalizeName(m.item || '') === itemNorm)
  );
  return parseNum(match && match.value) > 0;
}
function orderingBadgeCell(row){
  return hasRegisteredValueForOrdering(row)
    ? '<span class="verified-badge" title="Price registered">✓</span>'
    : '<span class="verified-placeholder" aria-hidden="true"></span>';
}

// ── Altura constante de la tabla de Ordering ─────────────────────────
//
// La tabla y el panel lateral deben medir siempre lo mismo, sin importar
// cuantas filas haya. El contenedor ya tiene altura fija; esto rellena lo
// que sobre con filas vacias del MISMO alto que las reales, para que el
// rayado siga hasta abajo en vez de dejar un bloque liso.
//
// El alto de fila se MIDE en pantalla en lugar de fijarlo: depende del
// input y el boton que van dentro, y cambia con el zoom del navegador.
// Un numero fijo se desalinea en cuanto algo de eso se mueve.
function padVendorRows() {
  const wrap  = document.getElementById('vendorExportArea');
  const tbody = document.getElementById('vendorBody');
  if (!wrap || !tbody) return;
  const table = wrap.querySelector('table');
  if (!table) return;

  // Se mide despues de que el navegador acomode la tabla; antes, las
  // alturas todavia son cero.
  requestAnimationFrame(() => {
    tbody.querySelectorAll('tr.vendor-pad').forEach(tr => tr.remove());

    const cols = table.querySelectorAll('thead th').length || 7;
    const real = Array.from(tbody.children).filter(tr => !tr.classList.contains('vendor-pad'));
    if (!real.length) return;

    // Una sola fila significa el estado vacio ("nada que ordenar"): en vez
    // de rellenar debajo, esa fila se estira y el mensaje queda centrado.
    const isEmptyState = real.length === 1 && real[0].querySelector('td[colspan]');
    if (isEmptyState) {
      const cell = real[0].querySelector('td[colspan]');
      if (cell) cell.style.height = Math.max(0, wrap.clientHeight - table.tHead.offsetHeight) + 'px';
      return;
    }

    const rowH = real[0].offsetHeight;
    if (!rowH) return;

    const free = wrap.clientHeight - table.offsetHeight;
    const n = Math.floor(free / rowH);
    if (n < 1) return;

    const frag = document.createDocumentFragment();
    for (let i = 0; i < n; i++) {
      const tr = document.createElement('tr');
      tr.className = 'vendor-pad';
      tr.setAttribute('aria-hidden', 'true');
      tr.style.height = rowH + 'px';
      const td = document.createElement('td');
      td.colSpan = cols;
      tr.appendChild(td);
      frag.appendChild(tr);
    }
    tbody.appendChild(frag);
  });
}
window.padVendorRows = padVendorRows;

function renderVendorPanel() {
  const hdr = document.getElementById('vspPanelHeader');
  if (hdr) hdr.classList.remove('item-selected');
  const panel = document.getElementById('vspPanel');
  const title = document.getElementById('vspPanelTitle');
  const body = document.getElementById('vspPanelBody');
  if (!panel || !body) return;

  const placed = placedOrderThisCycle(activeVendorTab);
  const isPending = placed === '__pending__';
  const placedOrder = isPending ? null : placed;

  if (activeVendorTab === 'ALL') {
    if (title) title.textContent = 'Order summary';
    const activeVendors = getActiveVendors().filter(v => v !== 'ALL' && v !== 'UNKNOWN');
    const rows = activeVendors.map(v => {
      const vRows = getOrderRowsForVendor(v);
      const subtotal = computeOrderSubtotal(vRows);
      if (!vRows.length) return '';
      return `<div class="vsp-row"><span class="vsp-row-label">${v}</span><span class="vsp-row-value">${fmtMoney(subtotal)}</span></div>`;
    }).filter(Boolean).join('');
    const total = activeVendors.reduce((sum, v) => sum + computeOrderSubtotal(getOrderRowsForVendor(v)), 0);
    body.innerHTML = rows + `<hr class="vsp-divider"><div class="vsp-total-label">Total</div><div class="vsp-total">${fmtMoney(total)}</div>`;
    return;
  }

  const header = document.getElementById('vspPanelHeader');
  if (activeVendorTab === 'ALL') {
    if (header) header.innerHTML = '<i class="ti ti-shopping-cart" style="font-size:22px;color:#38bdf8" aria-hidden="true"></i><span class="vsp-panel-title">Order summary</span>' + '<button id="orderAnalysisBtn" onclick="openOrderAnalysisModal()" title="AI order analysis" style="background:none;border:1px solid rgba(255,255,255,.12);border-radius:50%;width:28px;height:28px;display:flex;align-items:center;justify-content:center;cursor:pointer;margin-left:auto;flex-shrink:0"><i class=\"ti ti-brain\" style=\"font-size:14px;color:#f59e0b\" aria-hidden=\"true\"></i></button>';
  } else {
    if (header) header.innerHTML = '<i class="ti ti-shopping-cart" style="font-size:18px;color:#38bdf8" aria-hidden="true"></i>' + badge(activeVendorTab) + '<button id="orderAnalysisBtn" onclick="openOrderAnalysisModal()" title="AI order analysis" style="background:none;border:1px solid rgba(255,255,255,.12);border-radius:50%;width:28px;height:28px;display:flex;align-items:center;justify-content:center;cursor:pointer;margin-left:auto;flex-shrink:0"><i class=\"ti ti-brain\" style=\"font-size:14px;color:#f59e0b\" aria-hidden=\"true\"></i></button>';
  }

  if (isPending || placedOrder) {
    if (isPending && !placedOrder) {
      body.innerHTML = `<div class='vsp-placed-state'><i class='ti ti-loader' style='font-size:28px;color:#38bdf8' aria-hidden='true'></i><div style='font-size:12px;color:var(--sub)'>Placing order...</div></div>`;
      return;
    }
    const bottles = (placedOrder.items || []).reduce((s, r) => s + parseNum(r.finalOrder || 0), 0);
    body.innerHTML = `
      <div class="vsp-placed-state">
        <i class="ti ti-circle-check" style="font-size:28px;color:#22c55e" aria-hidden="true"></i>
        <div class="vsp-placed-label">Order placed</div>
        <div style="font-size:12px;color:var(--sub)">${placedOrder.items?.length || 0} items · ${fmt(bottles)} btl · ${fmtMoney(placedOrder.subtotal)}</div>
        <div class="vsp-placed-btns">
          <button class="oh-card-btn primary" onclick="openEmailOrderModal('${placedOrder.id}')" title="Email order"><i class="ti ti-mail" style="font-size:14px"></i></button>
          <button class="oh-card-btn" onclick="reopenHistoryOrder('${placedOrder.id}', this)" title="Re-open order"><i class="ti ti-refresh" style="font-size:14px"></i></button>
          <button class="oh-card-btn danger" onclick="deleteHistoryOrder('${placedOrder.id}', this)" title="Delete order"><i class="ti ti-trash" style="font-size:14px"></i></button>
        </div>
      </div>`;
    return;
  }

  const placeableRows = canPlaceOrder() ? getOrderRowsForVendor(activeVendorTab) : [];
  const subtotal = computeOrderSubtotal(placeableRows);
  const bottles = placeableRows.reduce((s, r) => s + parseNum(getEffectiveOrder(r)), 0);
  const canPlace = canPlaceOrder() && placeableRows.length > 0;

  // Last order for this vendor
  const vendorOrders = (state.orderHistory || [])
    .filter(o => o.vendor === activeVendorTab)
    .sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt));
  const lastOrder = vendorOrders[0] || null;
  const costDiff = lastOrder ? subtotal - (lastOrder.subtotal || 0) : null;
  const diffSign = costDiff > 0 ? '+' : '';
  const diffColor = costDiff > 0 ? '#ef4444' : costDiff < 0 ? '#22c55e' : 'var(--sub)';
  const diffIcon = costDiff > 0 ? 'ti-trending-up' : costDiff < 0 ? 'ti-trending-down' : 'ti-minus';
  const lastOrderHtml = lastOrder ? `
    <div class="vsp-last-order">
      <div class="vsp-row-label" style="margin-bottom:6px">Last order</div>
      <div style="font-size:13px;font-weight:700;color:var(--text)">${fmtMoney(lastOrder.subtotal || 0)}</div>
      <div style="font-size:11px;color:var(--sub);margin-top:2px">${fmt(lastOrder.totalUnits || 0)} btl · ${new Date(lastOrder.createdAt).toLocaleDateString(undefined,{month:'short',day:'numeric'})}</div>
      ${costDiff !== null ? `<div style="font-size:12px;font-weight:700;color:${diffColor};margin-top:6px;display:flex;align-items:center;gap:4px"><i class="ti ${diffIcon}" style="font-size:13px"></i>${diffSign}${fmtMoney(Math.abs(costDiff))} vs last order</div>` : ''}
    </div>` : '';

  // Excluded items (override === 0 but toOrder > 0)
  const excludedItems = (state.master || []).filter(r =>
    r.vendor === activeVendorTab &&
    supportsManualFinalOrder(r.vendor) &&
    r.orderOverride === 0 &&
    r.toOrder > 0
  );
  const excludedHtml = excludedItems.length > 0 ? `
    <div class="vsp-row" style="cursor:pointer" onclick="openExcludedModal('${activeVendorTab}')">
      <span class="vsp-row-label" style="display:flex;align-items:center;gap:5px">
        <i class="ti ti-eye-off" style="font-size:13px;color:#f59e0b"></i> Excluded
      </span>
      <span style="display:flex;align-items:center;gap:6px">
        <span class="vsp-row-value" style="color:#f59e0b">${excludedItems.length}</span>
        <i class="ti ti-chevron-right" style="font-size:12px;color:var(--sub)"></i>
      </span>
    </div>` : '';

  body.innerHTML = `
    <div class="vsp-center-content">
      <div class="vsp-row"><span class="vsp-row-label">Items</span><span class="vsp-row-value">${placeableRows.length}</span></div>
      <div class="vsp-row"><span class="vsp-row-label">Bottles</span><span class="vsp-row-value">${fmt(bottles)}</span></div>
      ${excludedHtml}
      ${lastOrderHtml}
    </div>
    <div class="vsp-bottom">
      <div class="vsp-subtotal-row">
        <span class="vsp-total-label">Subtotal</span>
        <span class="vsp-total">${fmtMoney(subtotal)}</span>
      </div>
      ${canPlace ? `<button class="vsp-place-btn" id="vspPlaceBtn"><i class="ti ti-send" style="font-size:14px" aria-hidden="true"></i> Place &amp; send</button>` : ''}
    </div>
  `;

  if (canPlace) {
    const btn = document.getElementById('vspPlaceBtn');
    if (btn) {
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        btn.innerHTML = '<i class="ti ti-loader" style="font-size:14px" aria-hidden="true"></i> Placing...';
        // Set pending state BEFORE placeCurrentOrder so render() sees it
        sessionStorage.setItem('vsp_placed_' + activeVendorTab, '__pending__');
        try {
          const placed = await window.placeCurrentOrder();
          if (!placed || !placed.id) {
            throw new Error('placeCurrentOrder did not return a placed order');
          }
          sessionStorage.setItem('vsp_placed_' + activeVendorTab, placed.id);
          // render() y no renderVendorPanel(): hay que redibujar la TABLA,
          // no solo el panel. Sin esto las filas recien ordenadas se
          // quedaban en pantalla y el mensaje de "All items ordered" no
          // aparecia nunca — el codigo estaba, pero nada lo ejecutaba.
          // El render() de place-order.js no cubre este caso: vive dentro
          // de la rama que corrige una orden incompleta.
          // render() termina llamando a renderVendorPanel() y padVendorRows().
          render();
          setTimeout(() => {
            if (typeof window.BarStockEmailOrder?.openModal === 'function') {
              window.BarStockEmailOrder.openModal(placed.id);
            }
          }, 400);
        } catch(err) {
          console.error(err);
          sessionStorage.removeItem('vsp_placed_' + activeVendorTab);
          btn.disabled = false;
          btn.innerHTML = '<i class="ti ti-send" style="font-size:14px"></i> Place & send';
        }
      });
    }
  }
}
window.renderVendorPanel = renderVendorPanel;

function setVendorTab(v){
  activeVendorTab=v;
  render();
  renderVendorPanel();
  if (window.BarStockAddToOrder) window.BarStockAddToOrder.sync();
  const area = document.getElementById('vendorExportArea');
  if(area) area.classList.toggle('vendor-hidden', v !== 'ALL');
}
window.setVendorTab = setVendorTab;

// ── Ordering Item Panel ──────────────────────────────────────────────────────
let _vendorSelectedIdx = null;

async function openVendorItemPanel(idx) {
  // Toggle off if same item clicked → back to vendor summary
  if (_vendorSelectedIdx === idx) {
    _vendorSelectedIdx = null;
    document.querySelectorAll('#vendorBody tr').forEach(tr => tr.classList.remove('inv-row-selected'));
    renderVendorPanel();
    return;
  }
  _vendorSelectedIdx = idx;
  document.querySelectorAll('#vendorBody tr').forEach(tr => tr.classList.remove('inv-row-selected'));
  document.querySelectorAll('#vendorBody tr').forEach(tr => { if (Number(tr.dataset.idx) === idx) tr.classList.add('inv-row-selected'); });

  const r = state.master[idx];
  if (!r) return;

  const panel = document.getElementById('vspPanel');
  const header = document.getElementById('vspPanelHeader');
  const body = document.getElementById('vspPanelBody');
  if (!panel || !body) return;

  // Header — just the item name centered
  if (header) {
    const itemName = escapeHtml(r.item);
    header.classList.add('item-selected');
    header.innerHTML = '<div style="overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:13px;font-weight:700;color:var(--text);text-align:center">' + itemName + '</div>';
  }

  // Pour-IQ data
  const parKey = `${r.item}||${r.code || ''}`;
  const parData = window.parAdjustments ? window.parAdjustments.get(parKey) : null;
  const avgUsed = parData?.avgUsed ?? null;
  // Un id distinto por panel: los dos pueden existir en el DOM a la vez
  // y con el mismo id getElementById llenaria siempre el primero.
  const zonaHost = 'zw-' + Math.random().toString(36).slice(2, 9);
  const optimal = parData?.suggestedOptimal ?? null;
  const adjustment = parData?.adjustment ?? 0;
  const status = parData && parData.status === 'active' ? (adjustment < 0 ? 'over' : adjustment > 0 ? 'under' : 'on') : (parData?.status ?? null);
  const trendDelta = parData?.trendDelta ?? null;
  const statusColor = status === 'over' ? '#ef4444' : status === 'under' ? '#f59e0b' : status === 'on' ? '#22c55e' : 'var(--sub)';
  const statusLabel = status === 'over' ? 'Over par' : status === 'under' ? 'Under par' : status === 'on' ? 'On par' : 'Observing';

  // Stock % pill
  const ratio = parseNum(r.suggested) > 0 ? parseNum(r.onHand) / parseNum(r.suggested) : null;
  const stockPct = ratio !== null ? Math.round(ratio * 100) : null;
  const stockColor = ratio !== null ? (ratio <= 0.25 ? '#ef4444' : ratio <= 0.60 ? '#f59e0b' : '#22c55e') : 'var(--sub)';
  const stockBg = ratio !== null ? (ratio <= 0.25 ? 'rgba(239,68,68,.15)' : ratio <= 0.60 ? 'rgba(245,158,11,.15)' : 'rgba(34,197,94,.15)') : 'rgba(255,255,255,.08)';
  const stockPill = stockPct !== null ? `<span style="background:${stockBg};color:${stockColor};border:1px solid ${stockColor};border-radius:999px;padding:3px 10px;font-size:11px;font-weight:700">${stockPct}% IN STOCK</span>` : '';

  // Price calc
  const unitPrice = parseNum(r.value) || 0;
  const effectiveQty = r.orderOverride !== '' && r.orderOverride !== null && r.orderOverride !== undefined ? parseNum(r.orderOverride) : r.toOrder;
  const orderCost = unitPrice * effectiveQty;

  // Override controls
  const masterIndex = idx;
  const overrideActive = r.orderOverride !== '' && r.orderOverride !== null && r.orderOverride !== undefined;

  body.innerHTML = `
    <div class="inv-panel-section" style="border-top:none;padding-top:0">
      ${stockPill ? `<div style="text-align:center;margin-bottom:8px">${stockPill}</div>` : ''}
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px">
        <div class="inv-panel-stat"><div class="inv-panel-stat-label">ON HAND</div><div class="inv-panel-stat-value">${fmt(r.onHand)}</div></div>
        <div class="inv-panel-stat"><div class="inv-panel-stat-label">SUGGESTED</div><div class="inv-panel-stat-value">${fmt(r.suggested)}</div></div>
        <div class="inv-panel-stat"><div class="inv-panel-stat-label">AVG/WK</div><div class="inv-panel-stat-value" style="color:#38bdf8">${avgUsed !== null ? avgUsed : '—'}</div></div>
      </div>
      <!-- Donde esta. Vacio si no hay zonas configuradas. Se rellena
           despues, sin bloquear el panel: es una consulta mas. -->
      <div id="${zonaHost}"></div>
    </div>
    <div class="inv-panel-section" style="flex:1">
      <div class="inv-panel-row"><span class="inv-panel-row-label">Optimal par</span><span class="inv-panel-row-value" style="color:${optimal !== null ? '#22c55e' : 'var(--sub)'}">${optimal !== null ? optimal : '—'}</span></div>
      <div class="inv-panel-row"><span class="inv-panel-row-label">Status</span><span class="inv-panel-row-value" style="color:${statusColor}">${statusLabel}</span></div>
      <div class="inv-panel-row"><span class="inv-panel-row-label">Trend</span><span class="inv-panel-row-value" style="color:${trendDelta !== null ? (trendDelta >= 0 ? '#22c55e' : '#ef4444') : 'var(--sub)'}">${trendDelta !== null ? (trendDelta >= 0 ? '↑' : '↓') + ' ' + Math.abs(trendDelta) : '—'}</span></div>
      <hr class="inv-panel-divider" style="margin:8px 0">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
        <div class="inv-panel-stat" style="padding:12px 8px"><div class="inv-panel-stat-label">UNIT PRICE</div><div class="inv-panel-stat-value" style="font-size:18px">${fmtMoney(unitPrice)}</div></div>
        <div class="inv-panel-stat" style="padding:12px 8px"><div class="inv-panel-stat-label">ORDER COST</div><div class="inv-panel-stat-value" style="font-size:18px;color:#38bdf8">${fmtMoney(orderCost)}</div></div>
      </div>
    </div>
    <div class="inv-panel-actions-section">
      <div style="font-size:11px;color:var(--sub);margin-bottom:6px">Final order qty</div>
      <div style="display:flex;gap:6px;margin-bottom:10px">
        <input type="number" min="0" step="1" value="${overrideActive ? escapeHtml(String(r.orderOverride)) : ''}" placeholder="Auto ${fmt(r.toOrder)}" style="flex:1;min-width:0;border-radius:8px;padding:6px 10px;font-size:13px;background:var(--muted);border:1px solid rgba(255,255,255,.1);color:var(--text)" onchange="updateFinalOrder(${masterIndex}, this.value);openVendorItemPanel(${masterIndex})">
        <button onclick="resetFinalOrder(${masterIndex});_vendorSelectedIdx=null;openVendorItemPanel(${masterIndex})" style="padding:6px 12px;border-radius:8px;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;flex-shrink:0">Auto</button>
      </div>
    </div>`;

  if (window.BarStockZones) window.BarStockZones.pintarEn(zonaHost, r.item);
}
window.openVendorItemPanel = openVendorItemPanel;

function openExcludedModal(vendor) {
  const excluded = (state.master || []).filter(r =>
    r.vendor === vendor &&
    supportsManualFinalOrder(r.vendor) &&
    r.orderOverride === 0 &&
    r.toOrder > 0
  );
  const list = document.getElementById('excludedItemsList');
  if (!list) return;
  if (!excluded.length) {
    list.innerHTML = '<div style="text-align:center;padding:24px;color:var(--sub)">No excluded items.</div>';
  } else {
    list.innerHTML = excluded.map(r => {
      const idx = state.master.findIndex(m => m.itemNorm === r.itemNorm && String(m.code||'') === String(r.code||''));
      return `<div style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px;background:var(--surface-1,rgba(255,255,255,.04));border-radius:10px;border:0.5px solid rgba(255,255,255,.08)">
        <div>
          <div style="font-size:13px;font-weight:600;color:var(--text)">${escapeHtml(r.item)}</div>
          <div style="font-size:11px;color:var(--sub);margin-top:2px">TO ORDER: ${fmt(r.toOrder)}</div>
        </div>
        <button onclick="restoreExcludedItem(${idx})" style="font-size:12px;font-weight:700;padding:6px 12px;border-radius:8px;background:#38bdf8;color:#0b1220;border:none;cursor:pointer">Restore</button>
      </div>`;
    }).join('');
  }
  document.getElementById('excludedItemsModalBg').classList.remove('hidden');
}
window.openExcludedModal = openExcludedModal;

function closeExcludedModal() {
  document.getElementById('excludedItemsModalBg').classList.add('hidden');
}
window.closeExcludedModal = closeExcludedModal;

function restoreExcludedItem(index) {
  resetFinalOrder(index);
  const vendor = state.master[index]?.vendor;
  if (vendor) openExcludedModal(vendor);
}
window.restoreExcludedItem = restoreExcludedItem;

// Lo escrito en el buscador de la tabla de la orden (getCurrentVendorRows).
function vendorQuery(){
  return normalizeName(document.getElementById('vendorSearchInput')?.value || '');
}
