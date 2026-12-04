// ── Comparar órdenes y retocar el historial ──────────────────────────
//
// Salió TAL CUAL del bloque grande de index.html (fase 2 de
// docs/plan-index.md, paso 7): elegir órdenes para compararlas y su
// ventana (Compare / Compare to previous, buildOrderComparison), la
// ventana de cambiar la fecha de una orden (Edit date) y las pestañas de
// proveedor del historial. Un tramo seguido del bloque.
//
// No va a order-history-ui.js, que sería su dueño, porque ése carga
// DESPUÉS del bloque grande, y el bloque llama a renderCompareToolbar y
// renderHistoryVendorTabs mientras carga. Va antes del bloque, como los
// demás pedazos; usa compareSelection y historyVendorTab (de state.js) y
// lo demás sólo cuando se le llama. Se puede juntar con order-history-ui
// cuando el bloque ya no las llame al cargar.

function clearCompareSelection(){
  compareSelection = [];
  renderCompareToolbar();
  window.renderOrderHistory && window.renderOrderHistory();
  window.BarStockSpend && window.BarStockSpend.render();
}
function toggleCompareSelection(id){
  if(compareSelection.includes(id)){
    compareSelection = compareSelection.filter(v => v !== id);
  }else{
    if(compareSelection.length >= 2){
      setStatus('Only 2 orders can be compared at a time.');
      return;
    }
    compareSelection = [...compareSelection, id];
  }
  renderCompareToolbar();
  window.renderOrderHistory && window.renderOrderHistory();
  window.BarStockSpend && window.BarStockSpend.render();
}
function renderCompareToolbar(){
  const toolbar = document.getElementById('compareToolbar');
  const status = document.getElementById('compareStatus');
  const compareBtn = document.getElementById('compareOrdersBtn');
  if(!toolbar || !status || !compareBtn) return;
  if(!Array.isArray(compareSelection)) compareSelection = [];
  compareSelection = compareSelection.filter(Boolean).slice(0,2);
  const count = compareSelection.length;
  toolbar.classList.toggle('hidden', count === 0);
  status.textContent = `${count} selected`;
  compareBtn.disabled = count !== 2;
  compareBtn.textContent = count === 2 ? 'Compare 2 Orders' : 'Compare Orders';
}

function openCompareModal(){
  if(compareSelection.length !== 2){
    setStatus('Select exactly 2 orders to compare.');
    return;
  }
  const [idA, idB] = compareSelection;
  const orderA = (state.orderHistory || []).find(order => order.id === idA);
  const orderB = (state.orderHistory || []).find(order => order.id === idB);
  if(!orderA || !orderB){
    setStatus('Could not find both selected orders.');
    return;
  }
  const note = document.getElementById('compareModalNote');
  const summary = document.getElementById('compareSummary');
  const sections = document.getElementById('compareSections');
  const differentVendors = String(orderA.vendor || '') !== String(orderB.vendor || '');
  if(note){
    note.className = differentVendors ? 'compare-note-warn' : 'small muted';
    note.textContent = differentVendors
      ? 'These orders are from different vendors. Comparison still works, but it is usually more useful within the same vendor.'
      : 'Comparing two orders from the same vendor.';
  }
  const comparison = buildOrderComparison(orderA, orderB);
  const bottleDiff = parseNum(orderB.totalUnits) - parseNum(orderA.totalUnits);
  const subtotalDiff = parseNum(orderB.subtotal) - parseNum(orderA.subtotal);
  if(summary){
    summary.innerHTML = `
      <div class="card">
        <div class="muted">Order A</div>
        <div style="margin-top:8px;font-weight:800">${escapeHtml(String(orderA.vendor || 'UNKNOWN'))}</div>
        <div class="small muted" style="margin-top:6px">${escapeHtml(formatHistoryDate(orderA.createdAt))}</div>
        <div class="small muted" style="margin-top:6px">${(orderA.items || []).length} codes | ${fmt(orderA.totalUnits || 0)} bottles | ${fmtMoney(orderA.subtotal || 0)}</div>
      </div>
      <div class="card">
        <div class="muted">Order B</div>
        <div style="margin-top:8px;font-weight:800">${escapeHtml(String(orderB.vendor || 'UNKNOWN'))}</div>
        <div class="small muted" style="margin-top:6px">${escapeHtml(formatHistoryDate(orderB.createdAt))}</div>
        <div class="small muted" style="margin-top:6px">${(orderB.items || []).length} codes | ${fmt(orderB.totalUnits || 0)} bottles | ${fmtMoney(orderB.subtotal || 0)}</div>
      </div>
      <div class="card">
        <div class="muted">Difference</div>
        <div style="margin-top:8px;font-weight:800" class="${diffClass(subtotalDiff)}">${fmtMoney(subtotalDiff)}</div>
        <div class="small muted" style="margin-top:6px">Bottle diff: <span class="${diffClass(bottleDiff)}">${fmtSigned(bottleDiff)}</span></div>
        <div class="small muted" style="margin-top:6px">Changed items: ${comparison.changed.length + comparison.added.length + comparison.removed.length}</div>
      </div>
    `;
  }
  if(sections){
    sections.innerHTML = [
      renderCompareSection('Changed', comparison.changed, {summaryLine: comparison.changed.length ? 'Sorted by largest quantity difference first.' : ''}),
      renderCompareSection('Added', comparison.added, {summaryLine: comparison.added.length ? 'Items that appear only in Order B.' : ''}),
      renderCompareSection('Removed', comparison.removed, {summaryLine: comparison.removed.length ? 'Items that appear only in Order A.' : ''}),
      renderCompareSection('Unchanged', comparison.unchanged, {collapsed: true}),
    ].join('');
  }
  const compareModal = document.getElementById('compareModalBg');
  if(compareModal) compareModal.classList.remove('hidden');
}
function toggleCompareUnchanged(){
  compareShowUnchanged = !compareShowUnchanged;
  openCompareModal();
}

function closeCompareModal(){
  const modal = document.getElementById('compareModalBg');
  if(modal) modal.classList.add('hidden');
}
function orderComparisonKey(item){
  const code = String(item?.code || '').trim();
  if(code) return `code:${code}`;
  return `item:${normalizeName(item?.item || '')}`;
}
function buildOrderComparison(orderA, orderB){
  const mapA = new Map();
  const mapB = new Map();
  (orderA?.items || []).forEach(item => mapA.set(orderComparisonKey(item), item));
  (orderB?.items || []).forEach(item => mapB.set(orderComparisonKey(item), item));
  const keys = Array.from(new Set([...mapA.keys(), ...mapB.keys()]));
  const result = {added:[], removed:[], changed:[], unchanged:[]};
  keys.forEach(key => {
    const a = mapA.get(key);
    const b = mapB.get(key);
    const qtyA = parseNum(a?.finalOrder);
    const qtyB = parseNum(b?.finalOrder);
    const row = {
      code: String(a?.code || b?.code || '').trim(),
      item: String(a?.item || b?.item || '').trim(),
      qtyA,
      qtyB,
      diff: qtyB - qtyA
    };
    if(qtyA <= 0 && qtyB > 0) result.added.push(row);
    else if(qtyA > 0 && qtyB <= 0) result.removed.push(row);
    else if(qtyA !== qtyB) result.changed.push(row);
    else result.unchanged.push(row);
  });
  const sorter = (a,b) => Math.abs(b.diff) - Math.abs(a.diff) || a.item.localeCompare(b.item);
  result.added.sort(sorter);
  result.removed.sort(sorter);
  result.changed.sort(sorter);
  result.unchanged.sort((a,b) => a.item.localeCompare(b.item));
  return result;
}
function diffClass(value){
  if(value > 0) return 'diff-pos';
  if(value < 0) return 'diff-neg';
  return 'diff-zero';
}
function fmtSigned(value){
  const n = parseNum(value);
  if(n > 0) return `+${fmt(n)}`;
  if(n < 0) return `${fmt(n)}`;
  return '0';
}
function renderCompareSection(title, rows, options = {}){
  const collapsed = !!options.collapsed;
  const summaryLine = options.summaryLine || '';
  if(!rows.length){
    return `<div class="compare-section"><h4>${escapeHtml(title)}</h4><div class="compare-empty">No items in this group.</div></div>`;
  }
  if(collapsed){
    return `<div class="compare-section">
      <button class="compare-group-toggle" onclick="toggleCompareUnchanged()">
        <span>${escapeHtml(title)} (${rows.length})</span>
        <span>${compareShowUnchanged ? 'Hide' : 'Show'}</span>
      </button>
      ${compareShowUnchanged ? `<div class="compare-table-wrap"><table><thead><tr><th>CODE</th><th>ITEM</th><th>ORDER A</th><th>ORDER B</th><th>DIFFERENCE</th></tr></thead><tbody>${rows.map(row => `<tr><td>${escapeHtml(row.code)}</td><td>${escapeHtml(row.item)}</td><td>${fmt(row.qtyA)}</td><td>${fmt(row.qtyB)}</td><td class="${diffClass(row.diff)}">${fmtSigned(row.diff)}</td></tr>`).join('')}</tbody></table></div>` : ''}
    </div>`;
  }
  return `<div class="compare-section">
    <h4>${escapeHtml(title)} (${rows.length})</h4>
    ${summaryLine ? `<div class="compare-summary-line">${escapeHtml(summaryLine)}</div>` : ''}
    <div class="compare-table-wrap">
      <table>
        <thead><tr><th>CODE</th><th>ITEM</th><th>ORDER A</th><th>ORDER B</th><th>DIFFERENCE</th></tr></thead>
        <tbody>
          ${rows.map(row => `<tr><td>${escapeHtml(row.code)}</td><td>${escapeHtml(row.item)}</td><td>${fmt(row.qtyA)}</td><td>${fmt(row.qtyB)}</td><td class="${diffClass(row.diff)}">${fmtSigned(row.diff)}</td></tr>`).join('')}
        </tbody>
      </table>
    </div>
  </div>`;
}

function findPreviousOrder(currentId){
  const list = (state.orderHistory || []).slice().sort((a,b)=> new Date(a.createdAt) - new Date(b.createdAt));
  const idx = list.findIndex(o => o.id === currentId);
  if(idx <= 0) return null;
  const curr = list[idx];
  for(let i=idx-1;i>=0;i--){
    if(String(list[i].vendor||'') === String(curr.vendor||'')) return list[i];
  }
  return null;
}
function compareWithPrevious(id){
  const curr = (state.orderHistory||[]).find(o=>o.id===id);
  if(!curr){ setStatus('Order not found'); return; }
  const prev = findPreviousOrder(id);
  if(!prev){ setStatus('No previous order for this vendor'); return; }
  compareSelection = [prev.id, curr.id];
  renderCompareToolbar();
  openCompareModal();
}

function openHistoryDateEdit(id){
  const order = (state.orderHistory || []).find(o => o.id === id);
  if(!order) return;
  currentHistoryDateEditId = id;
  const dt = new Date(order.createdAt || Date.now());
  const dateInput = document.getElementById('historyDateEditInput');
  const timeInput = document.getElementById('historyTimeEditInput');
  const label = document.getElementById('historyDateEditLabel');
  const modal = document.getElementById('historyDateEditModalBg');
  const y = dt.getFullYear();
  const m = String(dt.getMonth()+1).padStart(2,'0');
  const d = String(dt.getDate()).padStart(2,'0');
  const hh = String(dt.getHours()).padStart(2,'0');
  const mm = String(dt.getMinutes()).padStart(2,'0');
  if(dateInput) dateInput.value = `${y}-${m}-${d}`;
  if(timeInput) timeInput.value = `${hh}:${mm}`;
  if(label) label.textContent = `Update placed date for ${order.vendor || 'order'}.`;
  if(modal) modal.classList.remove('hidden');
}
function closeHistoryDateEdit(){
  const modal = document.getElementById('historyDateEditModalBg');
  currentHistoryDateEditId = null;
  if(modal) modal.classList.add('hidden');
}
function saveHistoryDateEdit(){
  if(!currentHistoryDateEditId){
    closeHistoryDateEdit();
    return;
  }
  const dateInput = document.getElementById('historyDateEditInput');
  const timeInput = document.getElementById('historyTimeEditInput');
  const dateValue = String(dateInput ? dateInput.value : '').trim();
  const timeValue = String(timeInput ? timeInput.value : '').trim() || '12:00';
  if(!dateValue){
    setStatus('Please choose a date.');
    return;
  }
  const nextIso = new Date(`${dateValue}T${timeValue}:00`);
  if(Number.isNaN(nextIso.getTime())){
    setStatus('Invalid date or time.');
    return;
  }
  state.orderHistory = (state.orderHistory || []).map(order => {
    if(order.id !== currentHistoryDateEditId) return order;
    return { ...order, createdAt: nextIso.toISOString() };
  });
  saveState();
  closeHistoryDateEdit();
  window.renderOrderHistory && window.renderOrderHistory();
  window.BarStockSpend && window.BarStockSpend.render();
  renderCompareToolbar();
  setStatus('Order date updated.');
}

function setHistoryVendorFilter(vendor){
  historyVendorTab = String(vendor || 'ALL').toUpperCase();
  renderHistoryVendorTabs();
  window.renderOrderHistory && window.renderOrderHistory();
  window.BarStockSpend && window.BarStockSpend.render();
}
function renderHistoryVendorTabs(){
  const wrap = safeEl('historyVendorTabs');
  if(!wrap) return;
  const vendors = getVendorsForFilter();
  wrap.innerHTML = vendors.map(v => `<button class="${historyVendorTab===v?'active':''}" onclick="setHistoryVendorFilter('${escapeJsAttr(v)}')">${v==='ALL' ? 'All Vendors' : v}</button>`).join('');
}

// Las fechas del historial de órdenes (el día de un grupo y la hora de una
// orden). Las usan la comparación de aquí y order-history-ui.js, que carga
// después del bloque del index: viven aquí, que carga antes.
function formatHistoryGroupDate(ts){
  try{return new Date(ts).toLocaleDateString(undefined,{year:'numeric',month:'long',day:'numeric'});}catch{return 'Unknown Date';}
}
function formatHistoryDate(ts){
  try{return new Date(ts).toLocaleString(undefined,{year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});}catch{return ts;}
}

// Los botones de comparar y su ventana, enganchados al cargar (paso 29 del
// plan): vivían en el bloque grande del index, que carga después. Hoy
// compareOrdersBtn y clearCompareBtn no existen en el HTML (apuntado en el
// plan): bindIfExists no engancha nada; Close y el fondo, sí.
bindIfExists('compareOrdersBtn', 'click', openCompareModal);
bindIfExists('clearCompareBtn', 'click', clearCompareSelection);

const compareModalCloseBtn = document.getElementById('compareModalClose');
const compareModalBgEl = document.getElementById('compareModalBg');
if(compareModalCloseBtn){
  compareModalCloseBtn.addEventListener('click', (e)=>{
    e.preventDefault();
    closeCompareModal();
  });
}
if(compareModalBgEl){
  compareModalBgEl.addEventListener('click', (e)=>{
    if(e.target === compareModalBgEl){
      closeCompareModal();
    }
  });
}

// Dos funciones del historial de órdenes que hoy NADIE llama (paso 32 del
// plan; apuntadas en §3, a quitar en la fase 3). Salieron del bloque grande
// del index sin cambiar, con el comentario viejo que iba tras ellas.
function rowOrderHistoryMatchesItem(orderItem, row){
  const codeA = String(orderItem?.code || '').trim();
  const codeB = String(row?.code || '').trim();
  if(codeA && codeB && codeA === codeB) return true;
  return normalizeName(orderItem?.item || '') === normalizeName(row?.item || '');
}
function getRecentVendorOrders(vendor, limit = 6){
  return (state.orderHistory || [])
    .filter(order => String(order.vendor || '').toUpperCase() === String(vendor || '').toUpperCase())
    .sort((a,b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
    .slice(0, limit);
}
// Order history UI functions moved to src/order-history-ui.js
