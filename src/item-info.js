// ── La ficha de un artículo del escritorio de antes (Pour·IQ) ─────────
//
// Movido TAL CUAL desde un <script> escrito dentro de index.html (bloque 13
// del mapa de docs/plan-index.md, fase 2: mover sin cambiar). Ningún módulo
// era dueño de esta ventana (desk-inventory sólo la abre), así que va en el
// suyo, cargado en el MISMO sitio, tras su HTML (#itemInfoModalBg). Las
// funciones siguen siendo globales: las llaman las pastillas de Pour·IQ del
// index por su nombre. Si algo de dentro está raro, se apunta en el plan y
// se arregla aparte.

function openItemInfoModalByKey(event, itemKey) {
  event.stopPropagation();
  const decoded = decodeURIComponent(itemKey);
  const parts = decoded.split('||');
  const itemName = parts[0];
  const idx = (state.master || []).findIndex(function(r) { return r.item === itemName; });
  if (idx >= 0) openItemInfoModal(idx);
}
window.openItemInfoModalByKey = openItemInfoModalByKey;

async function openItemInfoModal(idx) {
  var r = state.master[idx];
  if (!r) return;
  var modal = document.getElementById('itemInfoModalBg');
  var title = document.getElementById('itemInfoModalTitle');
  var body = document.getElementById('itemInfoModalBody');
  if (!modal || !title || !body) return;
  title.textContent = r.item;
  if (window.BarStockSkeleton) {
    window.BarStockSkeleton.block('itemInfoModalBody', 5);
  } else {
    body.innerHTML = '<div style="text-align:center;padding:20px;color:var(--sub)">Loading...</div>';
  }
  modal.classList.remove('hidden');

  var parKey = r.item + '||' + (r.code || '');
  var parData = window.parAdjustments ? window.parAdjustments.get(parKey) : null;
  var avgUsed = parData && parData.avgUsed != null ? parData.avgUsed : null;
  var optimal = parData && parData.suggestedOptimal != null ? parData.suggestedOptimal : null;
  var adjustment = parData ? (parData.adjustment || 0) : 0;
  var rawStatus = parData ? parData.status : null;
  var status = rawStatus === 'active' ? (adjustment < 0 ? 'over' : adjustment > 0 ? 'under' : 'on') : (rawStatus || 'observing');
  var trendDelta = parData && parData.trendDelta != null ? parData.trendDelta : null;
  var normalWeeks = parData ? (parData.normalWeeks || 0) : 0;
  var statusColor = status === 'over' ? '#ef4444' : status === 'under' ? '#f59e0b' : status === 'on' ? '#22c55e' : 'var(--sub)';
  var statusLabel = status === 'over' ? 'Over par' : status === 'under' ? 'Under par' : status === 'on' ? 'On par' : 'Observing';
  var ratio = parseNum(r.suggested) > 0 ? parseNum(r.onHand) / parseNum(r.suggested) : null;
  var stockPct = ratio !== null ? Math.round(ratio * 100) : null;
  var stockColor = ratio !== null ? (ratio <= 0.25 ? '#ef4444' : ratio <= 0.60 ? '#f59e0b' : '#22c55e') : 'var(--sub)';
  var stockBg = ratio !== null ? (ratio <= 0.25 ? 'rgba(239,68,68,.15)' : ratio <= 0.60 ? 'rgba(245,158,11,.15)' : 'rgba(34,197,94,.15)') : 'rgba(255,255,255,.08)';
  var daysRemaining = avgUsed > 0 ? Math.round(parseNum(r.onHand) / avgUsed * 7) : null;
  var breakDate = daysRemaining !== null ? new Date(Date.now() + daysRemaining * 86400000).toLocaleDateString('en-US', {month:'short', day:'numeric'}) : null;

  var snapshots = [], orderHistory = [];
  try {
    var cfg = window.BARSTOCK_CONFIG || {};
    var url = cfg.SUPABASE_URL, key = cfg.SUPABASE_KEY;
    var locRes = await fetch(url + '/rest/v1/locations?name=eq.' + encodeURIComponent(cfg.LOCATION_NAME) + '&select=id', { headers: { apikey: key, Authorization: 'Bearer ' + key } });
    var locData = await locRes.json();
    var locationId = locData[0] && locData[0].id;
    if (locationId) {
      var snapRes = await fetch(url + '/rest/v1/inventory_snapshots?location_id=eq.' + locationId + '&item_name=eq.' + encodeURIComponent(r.item) + '&order=week_start.desc&select=week_start,used,ordered,on_hand_start,on_hand_end_adjusted,is_event_week', { headers: { apikey: key, Authorization: 'Bearer ' + key } });
      snapshots = await snapRes.json();
      var ordRes = await fetch(url + '/rest/v1/vendor_order_items?item_name=eq.' + encodeURIComponent(r.item) + '&order=created_at.desc&limit=10&select=quantity,unit_price,line_total', { headers: { apikey: key, Authorization: 'Bearer ' + key } });
      orderHistory = await ordRes.json();
    }
  } catch(e) {
    console.warn('panel del articulo: no se pudieron leer snapshots u ordenes', e);
  }

  var totalOrdered = orderHistory.reduce(function(s,o){ return s + (Number(o.quantity)||0); }, 0);
  var avgOrdered = orderHistory.length ? (totalOrdered / orderHistory.length).toFixed(1) : null;
  var totalSpent = orderHistory.reduce(function(s,o){ return s + (Number(o.line_total)||0); }, 0);
  var avgWeeklySpend = normalWeeks > 0 && totalSpent > 0 ? (totalSpent / normalWeeks).toFixed(2) : null;
  // OVER/UNDER compara contra las ultimas 10 ORDENES, asi que el consumo
  // tiene que mirar una ventana parecida. Ahora que snapshots trae todas
  // las semanas, sin este recorte el numero se iria creciendo solo.
  var usedValues = snapshots.filter(function(s){ return s.used != null; }).slice(0, 12).map(function(s){ return Number(s.used); });
  var totalUsed = usedValues.reduce(function(a,b){ return a+b; }, 0);
  var overUnder = totalOrdered - totalUsed;
  var trendStr = trendDelta !== null ? ((trendDelta >= 0 ? '\u2191 +' : '\u2193 ') + trendDelta) : '\u2014';
  var adjStr = adjustment !== 0 ? (adjustment > 0 ? '+' + adjustment : String(adjustment)) : '\u2014';
  var trendCol = trendDelta !== null ? (trendDelta >= 0 ? '#22c55e' : '#ef4444') : 'var(--sub)';
  var adjCol = adjustment !== 0 ? '#f59e0b' : 'var(--sub)';

  // ── La tabla de semanas ────────────────────────────────────────────
  //
  // Tres cosas que esta tabla hacia mal:
  //
  //   1. limit=12. Decia "WEEKLY HISTORY" y enseñaba doce semanas. Si
  //      llevas 30 contando, las otras 18 tambien pesan en el par y no
  //      habia forma de verlas.
  //   2. Imprimia el float crudo: 4.636591192628965. El redondeo nuevo
  //      solo afecta lo que se GUARDA de hoy en adelante; lo que ya
  //      esta en la base sigue con sus quince decimales, asi que hay
  //      que redondear tambien al pintar.
  //   3. Mostraba `used` tal cual, pero el par usa el consumo CORREGIDO
  //      cuando alguien arreglo el conteo de esa semana. Dos numeros
  //      distintos para el mismo producto en dos pantallas.
  //
  // La columna WEIGHT es la respuesta a "¿cuantas semanas alimentan el
  // promedio?": todas, pero no por igual.

  function d2(n) {
    if (n === null || n === undefined || n === '') return '\u2014';
    var x = Number(n);
    if (!isFinite(x)) return '\u2014';
    return (Math.round(x * 100) / 100).toFixed(2).replace(/\.00$/, '').replace(/(\.[1-9])0$/, '$1');
  }

  function usedReal(s) {
    var adj = s.on_hand_end_adjusted;
    if (adj !== null && adj !== undefined && s.on_hand_start !== null && s.on_hand_start !== undefined) {
      return Number(s.on_hand_start || 0) + Number(s.ordered || 0) - Number(adj);
    }
    return s.used != null ? Number(s.used) : null;
  }

  // Los mismos pesos que usa ewmaStats: la semana mas vieja arranca la
  // serie y las siguientes la corrigen con alpha. Solo cuentan las
  // semanas que el par mira: con consumo y sin marca de evento.
  var ALPHA_UI = 0.3;
  // Una semana muy alta que aún no se repite espera fuera del promedio
  // (uso-limpio.js, 2026-12-26): aquí tampoco lleva peso.
  var esperan = ((parData && parData.limpio) || []).filter(function(n) { return n.por === 'espera'; }).map(function(n) { return n.semana; });
  var cuentan = snapshots.filter(function(s) {
    return !s.is_event_week && usedReal(s) !== null && esperan.indexOf(s.week_start) < 0;
  }).slice().reverse();
  var vistas = {}, serie = [];
  for (var ci = 0; ci < cuentan.length; ci++) {
    if (!vistas[cuentan[ci].week_start]) { vistas[cuentan[ci].week_start] = true; serie.push(cuentan[ci].week_start); }
  }
  var pesoDe = {};
  for (var pi = 0; pi < serie.length; pi++) {
    pesoDe[serie[pi]] = pi === 0
      ? Math.pow(1 - ALPHA_UI, serie.length - 1)
      : ALPHA_UI * Math.pow(1 - ALPHA_UI, serie.length - 1 - pi);
  }

  var snapshotRows = snapshots.length ? snapshots.map(function(s) {
    var u = usedReal(s);
    var neg = u !== null && u < 0;
    var w = pesoDe[s.week_start];
    var wTxt = w ? (w * 100).toFixed(1) + '%' : '\u2014';
    var wCol = w && w >= 0.10 ? '#38bdf8' : 'var(--sub)';
    return '<tr><td style="padding:6px 8px;font-size:12px">' + s.week_start + '</td>' +
      '<td style="padding:6px 8px;font-size:12px;text-align:center">' + d2(s.on_hand_start) + '</td>' +
      '<td style="padding:6px 8px;font-size:12px;text-align:center">' + (s.ordered != null ? d2(s.ordered) : '\u2014') + '</td>' +
      '<td style="padding:6px 8px;font-size:12px;text-align:center' + (neg ? ';color:#ef4444' : '') + '">' + d2(u) + '</td>' +
      '<td style="padding:6px 8px;font-size:12px;text-align:center;color:' + wCol + '">' + wTxt + '</td>' +
      '<td style="padding:6px 8px;font-size:12px;text-align:center">' + (s.is_event_week ? '\u26a1' : '') + '</td></tr>';
  }).join('') : '<tr><td colspan="6" style="padding:12px;text-align:center;color:var(--sub);font-size:12px">No history</td></tr>';

  var pesoUlt5 = serie.slice(-5).reduce(function(a, w) { return a + (pesoDe[w] || 0); }, 0);
  var notaPeso = serie.length
    ? serie.length + ' week' + (serie.length === 1 ? '' : 's') + ' feed the average' +
      (serie.length > 5 ? ' \u00b7 the last 5 are ' + Math.round(pesoUlt5 * 100) + '% of it' : '')
    : '';

  var zonaHostModal = 'zwm-' + Math.random().toString(36).slice(2, 9);
  var ms = 'background:var(--muted);border-radius:10px;padding:10px';
  var ls = 'font-size:10px;color:var(--sub);margin-bottom:4px';
  var vs = 'font-size:13px;font-weight:700';
  var bs = 'font-size:18px;font-weight:800';

  body.innerHTML =
    '<div id="itemAICard" style="background:rgba(56,189,248,.08);border:1px solid rgba(56,189,248,.2);border-radius:12px;padding:14px;margin-bottom:16px">' +
      '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><i class="ti ti-brain" style="font-size:16px;color:#38bdf8"></i><span style="font-size:12px;font-weight:700;color:#38bdf8;letter-spacing:.4px">AI ANALYSIS</span></div>' +
      '<div id="itemAnalysisText" style="font-size:13px;color:var(--sub);line-height:1.6">Analyzing...</div>' +
    '</div>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:16px">' +
      '<div style="' + ms + '"><div style="' + ls + '">VENDOR</div><div style="' + vs + '">' + escapeHtml(r.vendor) + '</div></div>' +
      '<div style="' + ms + '"><div style="' + ls + '">CODE</div><div style="' + vs + '">' + escapeHtml(r.code || '\u2014') + '</div></div>' +
      '<div style="' + ms + '"><div style="' + ls + '">CATEGORY</div><div style="' + vs + '">' + escapeHtml(r.category || 'No category') + '</div></div>' +
      '<div style="' + ms + '"><div style="' + ls + '">UNIT PRICE</div><div style="' + vs + '">' + fmtMoney(r.value) + '</div></div>' +
    '</div>' +
    '<div style="font-size:11px;font-weight:700;color:var(--sub);letter-spacing:.5px;margin-bottom:8px">STOCK</div>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:8px;margin-bottom:' + (daysRemaining !== null ? '8' : '16') + 'px">' +
      '<div style="' + ms + ';text-align:center"><div style="' + ls + '">ON HAND</div><div style="' + bs + '">' + fmt(r.onHand) + '</div></div>' +
      '<div style="' + ms + ';text-align:center"><div style="' + ls + '">SUGGESTED</div><div style="' + bs + '">' + fmt(r.suggested) + '</div></div>' +
      '<div style="' + ms + ';text-align:center"><div style="' + ls + '">TO ORDER</div><div style="' + bs + '">' + fmt(r.toOrder) + '</div></div>' +
      '<div style="background:' + stockBg + ';border-radius:10px;padding:10px;text-align:center;border:1px solid ' + stockColor + '"><div style="' + ls + '">IN STOCK</div><div style="' + bs + ';color:' + stockColor + '">' + (stockPct !== null ? stockPct + '%' : '\u2014') + '</div></div>' +
    '</div>' +
    (daysRemaining !== null ? '<div style="' + ms + ';margin-bottom:16px;display:flex;justify-content:space-between;align-items:center"><span style="font-size:13px;color:var(--sub)">Estimated stockout</span><span style="font-size:13px;font-weight:700;color:' + (daysRemaining <= 7 ? '#ef4444' : daysRemaining <= 14 ? '#f59e0b' : '#22c55e') + '">' + daysRemaining + ' days (~' + breakDate + ')</span></div>' : '') +
    '<div style="font-size:11px;font-weight:700;color:var(--sub);letter-spacing:.5px;margin-bottom:8px">POUR-IQ</div>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:8px">' +
      '<div style="' + ms + ';text-align:center"><div style="' + ls + '">AVG/WK</div><div style="' + bs + ';color:#38bdf8">' + (avgUsed !== null ? avgUsed : '\u2014') + '</div></div>' +
      '<div style="' + ms + ';text-align:center"><div style="' + ls + '">OPTIMAL PAR</div><div style="' + bs + ';color:#22c55e">' + (optimal !== null ? optimal : '\u2014') + '</div></div>' +
      '<div style="' + ms + ';text-align:center"><div style="' + ls + '">DATA</div><div style="' + bs + '">' + (normalWeeks || '\u2014') + '</div></div>' +
    '</div>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:16px">' +
      '<div style="' + ms + ';text-align:center"><div style="' + ls + '">STATUS</div><div style="font-size:14px;font-weight:800;color:' + statusColor + '">' + statusLabel + '</div></div>' +
      '<div style="' + ms + ';text-align:center"><div style="' + ls + '">TREND</div><div style="font-size:14px;font-weight:800;color:' + trendCol + '">' + trendStr + '</div></div>' +
      '<div style="' + ms + ';text-align:center"><div style="' + ls + '">ADJUSTMENT</div><div style="font-size:14px;font-weight:800;color:' + adjCol + '">' + adjStr + '</div></div>' +
    '</div>' +
    // Donde estan las botellas. Vacio si no hay zonas configuradas. Va
    // ARRIBA del historial de ordenes a proposito: es la pregunta que se
    // hace con el telefono en la mano y alguien esperando respuesta.
    '<div id="' + zonaHostModal + '"></div>' +
    '<div style="font-size:11px;font-weight:700;color:var(--sub);letter-spacing:.5px;margin-bottom:8px">ORDER HISTORY</div>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:' + (avgWeeklySpend ? '8' : '16') + 'px">' +
      '<div style="' + ms + ';text-align:center"><div style="' + ls + '">TOTAL ORDERED</div><div style="' + bs + '">' + totalOrdered + ' btl</div></div>' +
      '<div style="' + ms + ';text-align:center"><div style="' + ls + '">AVG PER ORDER</div><div style="' + bs + '">' + (avgOrdered || '\u2014') + '</div></div>' +
      '<div style="' + ms + ';text-align:center"><div style="' + ls + '">OVER/UNDER</div><div style="font-size:14px;font-weight:800;color:' + (overUnder > 0 ? '#f59e0b' : overUnder < 0 ? '#ef4444' : '#22c55e') + '">' + (overUnder > 0 ? '+' : '') + overUnder.toFixed(1) + ' btl</div></div>' +
    '</div>' +
    (avgWeeklySpend ? '<div style="' + ms + ';margin-bottom:16px;display:flex;justify-content:space-between;align-items:center"><span style="font-size:13px;color:var(--sub)">Avg weekly spend</span><span style="font-size:13px;font-weight:700">$' + avgWeeklySpend + '</span></div>' : '') +
    '<div style="font-size:11px;font-weight:700;color:var(--sub);letter-spacing:.5px;margin-bottom:2px">WEEKLY HISTORY</div>' +
    (notaPeso ? '<div style="font-size:11px;color:var(--sub);margin-bottom:8px;opacity:.8">' + notaPeso + '</div>' : '<div style="margin-bottom:8px"></div>') +
    '<div style="border-radius:10px;overflow:hidden;border:1px solid rgba(255,255,255,.08)">' +
      '<table style="width:100%;border-collapse:collapse">' +
        '<thead><tr style="background:rgba(255,255,255,.04)">' +
          '<th style="padding:6px 8px;font-size:11px;font-weight:700;color:var(--sub);text-align:left">WEEK</th>' +
          '<th style="padding:6px 8px;font-size:11px;font-weight:700;color:var(--sub);text-align:center">ON HAND</th>' +
          '<th style="padding:6px 8px;font-size:11px;font-weight:700;color:var(--sub);text-align:center">ORDERED</th>' +
          '<th style="padding:6px 8px;font-size:11px;font-weight:700;color:var(--sub);text-align:center">USED</th>' +
          '<th style="padding:6px 8px;font-size:11px;font-weight:700;color:var(--sub);text-align:center">WEIGHT</th>' +
          '<th style="padding:6px 8px;font-size:11px;font-weight:700;color:var(--sub);text-align:center">EVENT</th>' +
        '</tr></thead>' +
        '<tbody>' + snapshotRows + '</tbody>' +
      '</table>' +
    '</div>';

  if (window.BarStockZones) window.BarStockZones.pintarEn(zonaHostModal, r.item, true);

  var days = daysRemaining;
  var stockWindow = '';
  if (days != null) {
    if (days < 7) stockWindow = 'CRITICAL: less than 7 days of stock remaining.';
    else if (days <= 10) stockWindow = 'OPTIMAL: 7-10 days of stock (ideal range).';
    else if (days <= 14) stockWindow = 'EXCESS: 10-14 days of stock (slightly over).';
    else stockWindow = 'OVERSTOCK: more than 14 days of stock remaining.';
  }

  fetch('/api/weekly-briefing', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'item', item: r.item, vendor: r.vendor, unitPrice: r.value,
      onHand: r.onHand, suggested: r.suggested, toOrder: r.toOrder,
      stockPct: stockPct, daysRemaining: daysRemaining, avgUsed: avgUsed,
      optimal: optimal, statusLabel: statusLabel, trendStr: trendStr,
      normalWeeks: normalWeeks, orderCount: orderHistory.length,
      totalOrdered: totalOrdered, avgOrdered: avgOrdered, overUnder: overUnder
    })
  }).then(function(res){ return res.json(); }).then(function(data) {
    var el = document.getElementById('itemAnalysisText');
    if (el && data.ok && data.text) el.textContent = data.text;
    else if (el) el.textContent = 'Analysis unavailable.';
  }).catch(function() {
    var el = document.getElementById('itemAnalysisText');
    if (el) el.textContent = 'Analysis unavailable.';
  });
}
window.openItemInfoModal = openItemInfoModal;
