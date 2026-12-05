// ── Order analysis (el cerebro ámbar de Orders) ──────────────────────
//
// Movido TAL CUAL desde un <script> escrito dentro de index.html (bloque 14
// del mapa de docs/plan-index.md, fase 2: mover sin cambiar). Ningún módulo
// era dueño de esto (desk-orders sólo le hace clic a su botón), así que va
// en el suyo, cargado en el MISMO sitio, tras el HTML de su ventana
// (#orderAnalysisModalBg). Las funciones siguen siendo globales: las llaman
// los onclick del index por su nombre. Si algo de dentro está raro, se
// apunta en el plan y se arregla aparte.

async function openOrderAnalysisModal() {
  var modal = document.getElementById('orderAnalysisModalBg');
  var body = document.getElementById('orderAnalysisBody');
  if (!modal || !body) return;
  modal.classList.remove('hidden');
  body.innerHTML = '<div style="text-align:center;padding:30px;color:var(--sub)"><i class="ti ti-brain" style="font-size:32px;color:#f59e0b;display:block;margin-bottom:12px;animation:spin .8s linear infinite"></i>Analyzing your order...</div>';

  var rows = typeof getOrderRowsForVendor === 'function' ? getOrderRowsForVendor(activeVendorTab === 'ALL' ? null : activeVendorTab) : [];
  if (!rows || !rows.length) {
    body.innerHTML = '<div style="text-align:center;padding:30px;color:var(--sub)">No items in current order.</div>';
    return;
  }

  var items = rows.map(function(r) {
    var parKey = r.item + '||' + (r.code || '');
    var par = window.parAdjustments ? window.parAdjustments.get(parKey) : null;
    var avgUsed = par && par.avgUsed != null ? par.avgUsed : null;
    var optimal = par && par.suggestedOptimal != null ? par.suggestedOptimal : null;
    var adj = par ? (par.adjustment || 0) : 0;
    var rawStatus = par ? par.status : null;
    var status = rawStatus === 'active' ? (adj < 0 ? 'over' : adj > 0 ? 'under' : 'on par') : (rawStatus || 'observing');
    var trend = par && par.trendDelta != null ? par.trendDelta : null;
    var qty = r.orderOverride !== '' && r.orderOverride !== null && r.orderOverride !== undefined ? parseNum(r.orderOverride) : r.toOrder;
    var unitPrice = parseNum(r.value) || 0;
    var onHand = parseNum(r.onHand) || 0;
    var daysAfterOrder = avgUsed > 0 ? Math.round((onHand + qty) / avgUsed * 7) : null;
    return { item: r.item, vendor: r.vendor, qty: qty, unitPrice: unitPrice,
      lineTotal: qty * unitPrice, onHand: onHand, avgUsed: avgUsed,
      optimal: optimal, status: status, trend: trend, daysAfterOrder: daysAfterOrder };
  });

  var totalCost = items.reduce(function(s,i){ return s + i.lineTotal; }, 0);
  var vendorLabel = activeVendorTab === 'ALL' ? 'all vendors' : activeVendorTab;

  var prompt = 'You are a purchasing advisor for a bar with weekly order cycles. The optimal stock window is 7-10 days post-delivery.\n\n' +
    'Analyze this order for ' + vendorLabel + ' (total: $' + totalCost.toFixed(2) + ', ' + items.length + ' items) and suggest quantity adjustments that reduce cost while keeping all products above 7 days of stock.\n\n' +
    'Rules:\n' +
    '- Identify ALL items worth adjusting, not just 2-3\n' +
    '- Prioritize by trend: declining trend = reduce more aggressively\n' +
    '- Rising trend = do not reduce even if overstocked\n' +
    '- Only suggest reductions that keep days-of-stock >= 7 post-delivery\n' +
    '- For each adjustment: state new quantity, dollar impact, and reason in one line\n' +
    '- End with total net savings across all adjustments\n' +
    '- Skip items that are already well-balanced\n' +
    '- Direct professional tone, no fluff, max 200 words\n\n' +
    'ORDER ITEMS:\n' +
    items.map(function(i) {
      return '- ' + i.item +
        ' | Ordering: ' + i.qty + ' @ $' + i.unitPrice.toFixed(2) + ' = $' + i.lineTotal.toFixed(2) +
        ' | On hand: ' + i.onHand +
        ' | Avg/wk: ' + (i.avgUsed !== null ? i.avgUsed : 'N/A') +
        ' | Optimal: ' + (i.optimal !== null ? i.optimal : 'N/A') +
        ' | Status: ' + i.status +
        ' | Trend: ' + (i.trend !== null ? (i.trend >= 0 ? '+' : '') + i.trend : 'N/A') +
        ' | Days after delivery: ' + (i.daysAfterOrder !== null ? i.daysAfterOrder : 'N/A');
    }).join('\n');

  try {
    var res = await fetch('/api/weekly-briefing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'order-analysis', orderPrompt: prompt })
    });
    var data = await res.json();
    if (data.ok && data.text) {
      body.innerHTML =
        '<div style="background:rgba(245,158,11,.06);border:1px solid rgba(245,158,11,.2);border-radius:12px;padding:16px;margin-bottom:16px">' +
          '<div style="display:flex;align-items:center;gap:8px;margin-bottom:12px">' +
            '<i class="ti ti-brain" style="font-size:15px;color:#f59e0b"></i>' +
            '<span style="font-size:11px;font-weight:700;color:#f59e0b;letter-spacing:.4px">ORDER ANALYSIS - ' + vendorLabel.toUpperCase() + '</span>' +
          '</div>' +
          '<div style="font-size:13px;color:var(--sub);line-height:1.75;white-space:pre-line">' + data.text + '</div>' +
        '</div>' +
        '<div style="font-size:12px;color:var(--sub);text-align:center">Current total: <strong style="color:var(--text)">$' + totalCost.toFixed(2) + '</strong> - ' + items.length + ' items</div>';
    } else {
      body.innerHTML = '<div style="text-align:center;padding:20px;color:var(--sub)">Analysis unavailable.</div>';
    }
  } catch(e) {
    body.innerHTML = '<div style="text-align:center;padding:20px;color:var(--sub)">Analysis unavailable.</div>';
  }
}
window.openOrderAnalysisModal = openOrderAnalysisModal;
