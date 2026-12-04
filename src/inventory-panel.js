// ── El panel de un producto en el Inventory de antes ─────────────────
//
// Salió TAL CUAL del bloque grande de index.html (fase 2 de
// docs/plan-index.md, paso 15): la sección Inventory del escritorio de
// antes, escondida detrás de desk-inventory.js pero viva (render() la
// sigue pintando). El panel de un producto (openInvPanel), "Received"
// (openStockIn, que usa el Inventory nuevo), aplicar el par de Pour·IQ
// (applyInvPourIq, que usa la sección de Pour·IQ) y esconder AVG/WK.
//
// Carga antes del bloque y antes que render(): render() lee
// `_invSelectedIdx` y `_avgWkHidden`, que viven aquí. Lo congela el grupo
// 6m de tools/test-index-cuentas.js.

// ── Inventory Item Panel ─────────────────────────────────────────────────────
let _invSelectedIdx = null;

async function openInvPanel(idx) {
  const panel = document.getElementById('invItemPanel');
  const body = document.getElementById('invPanelBody');
  if (!panel || !body) return;

  // Toggle off if same item clicked
  // Al deseleccionar se vuelve al resumen del anaquel, no se esconde el
  // panel. Antes desaparecia y la tabla saltaba de ancho a cada click.
  if (_invSelectedIdx === idx) {
    _invSelectedIdx = null;
    document.querySelectorAll('#inventoryBody tr').forEach(tr => tr.classList.remove('inv-row-selected'));
    if (window.BarStockInventoryValue) window.BarStockInventoryValue.render();
    return;
  }

  // Highlight row
  document.querySelectorAll('#inventoryBody tr').forEach(tr => tr.classList.remove('inv-row-selected'));
  const rows = document.querySelectorAll('#inventoryBody tr');
  if (rows[idx - (state.master.length - document.querySelectorAll('#inventoryBody tr').length)]) {
    // highlight by data attribute instead
  }
  document.querySelectorAll('#inventoryBody tr').forEach((tr, i) => {
    if (Number(tr.dataset.idx) === idx) tr.classList.add('inv-row-selected');
  });

  _invSelectedIdx = idx;
  const r = state.master[idx];
  if (!r) return;

  panel.style.display = 'flex';
  panel.style.flexDirection = 'column';
  panel.style.gap = '12px';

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
  const normalWeeks = parData?.normalWeeks ?? 0;

  // Pour-IQ status
  const statusColor = status === 'over' ? '#ef4444' : status === 'under' ? '#f59e0b' : status === 'on' ? '#22c55e' : 'var(--sub)';
  const statusLabel = status === 'over' ? 'Over par' : status === 'under' ? 'Under par' : status === 'on' ? 'On par' : 'Observing';

  // El tope de ±2 por paso vive en product-weeks.js, con la ficha del
  // telefono. Escrito en los dos sitios, el dia que cambie el tope una
  // pantalla ofreceria un salto y la otra otro sobre el mismo producto.
  const applyTarget = optimal !== null
    ? window.BarStockProductWeeks.paso(r.suggested, optimal) : null;
  const canApply = applyTarget !== null;
  const applyHint = canApply ? `Suggested: ${r.suggested} → ${applyTarget} (${applyTarget < r.suggested ? '-' : '+'}${Math.abs(applyTarget - r.suggested)} this step)` : '';

  // El consumo de las ultimas semanas, con su correccion si alguien
  // arreglo el conteo de cierre. La consulta y esa regla viven en
  // src/product-weeks.js porque el telefono pinta la misma grafica:
  // escrita aqui y alla, un dia se toca una y las dos dejan de decir lo
  // mismo del mismo producto.
  //
  // Devuelve [] tanto si no hay historia como si la consulta fallo, y
  // en los dos casos aqui se dice "no hay", nunca una grafica plana:
  // un fallo con pinta de dato es el disfraz de siempre.
  let sparkData = [];
  try {
    const s = await window.BarStockProductWeeks.semanas(r.item, 4);
    sparkData = s.map(x => ({ week_start: x.semana, used: x.usado }));
  } catch (e) {
    console.warn('panel del articulo: no se pudo leer el consumo semanal', e);
  }

  const maxUsed = Math.max(...sparkData.map(s => Number(s.used || 0)), 1);

  body.innerHTML = `
    <div class="inv-panel-header">
      <!-- Sin la pastilla del proveedor: el titulo de este panel es el
           PRODUCTO. El proveedor ya esta en su columna de la tabla y
           aqui solo competia con el nombre por el poco ancho que hay. -->
      <div class="inv-panel-name-wrap"><span class="inv-panel-name">${escapeHtml(r.item)}</span></div>
      <div class="inv-panel-meta" style="margin-top:4px;display:flex;align-items:center;gap:6px">${r.code ? '<span>' + escapeHtml(r.code) + '</span>' : ''}<button class="tu-comment-btn${r.category ? ' has-comment' : ''}" onclick="openCategoryModal(${idx});event.stopPropagation()" title="${r.category ? 'Category: ' + r.category : 'Assign category'}" style="font-size:11px;padding:2px 6px"><i class="ti ti-tag" aria-hidden="true"></i> ${r.category || 'No category'}</button></div>
    </div>
    <div class="inv-panel-section ip-stats">
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px">
        <div class="inv-panel-stat"><div class="inv-panel-stat-label">ON HAND</div><div class="inv-panel-stat-value">${fmt(r.onHand)}</div></div>
        <div class="inv-panel-stat"><div class="inv-panel-stat-label">SUGGESTED</div><div class="inv-panel-stat-value">${fmt(r.suggested)}</div></div>
        <div class="inv-panel-stat"><div class="inv-panel-stat-label">AVG/WK</div><div class="inv-panel-stat-value" style="color:#38bdf8">${avgUsed !== null ? avgUsed : '—'}</div></div>
      </div>
    </div>
    <!-- Donde esta. Seccion PROPIA y SIEMPRE presente, aunque no haya
         zonas o este producto no se haya contado por zona: su espacio en
         la rejilla no depende de si hay algo que poner. Si desapareciera,
         todo lo de abajo subiria y el panel cambiaria de forma segun el
         producto que selecciones. -->
    <div class="inv-panel-section ip-zones" id="${zonaHost}"></div>
    <div class="inv-panel-section ip-rows">
      <div class="inv-panel-row"><span class="inv-panel-row-label">Optimal par</span><span class="inv-panel-row-value" style="color:${optimal !== null ? '#22c55e' : 'var(--sub)'}">${optimal !== null ? optimal : '—'}</span></div>
      <div class="inv-panel-row"><span class="inv-panel-row-label">Status</span><span class="inv-panel-row-value" style="color:${statusColor}">${statusLabel}</span></div>
      <div class="inv-panel-row"><span class="inv-panel-row-label">Trend</span><span class="inv-panel-row-value" style="color:${trendDelta !== null ? (trendDelta >= 0 ? '#22c55e' : '#ef4444') : 'var(--sub)'}">${trendDelta !== null ? (trendDelta >= 0 ? '↑' : '↓') + ' ' + Math.abs(trendDelta) : '—'}</span></div>
      <div class="inv-panel-row"><span class="inv-panel-row-label">Data</span><span class="inv-panel-row-value">${normalWeeks ? normalWeeks + ' wks' : '—'}</span></div>
    </div>
    <!-- La grafica tambien va siempre, con o sin datos, por el mismo
         motivo: una fila de la rejilla que a veces existe y a veces no
         es una fila que mueve todo lo de abajo. -->
    <div class="inv-panel-section ip-spark">
      ${sparkData.length ? `
        <div class="inv-panel-section-label">LAST ${sparkData.length} WEEKS</div>
        <div class="inv-sparkline" style="height:22px">
          ${sparkData.map(s => `<div class="inv-sparkbar" style="height:${Math.max(10, Math.round((Number(s.used||0)/maxUsed)*100))}%"></div>`).join('')}
        </div>
        <div class="inv-sparklabels">${sparkData.map(s => `<span>${Number(s.used||0).toFixed(1)}</span>`).join('')}</div>`
      : `<div class="inv-panel-section-label">LAST WEEKS</div>
         <div class="ip-none">No weekly history yet.</div>`}
    </div>
    <div class="inv-panel-actions-section">
      <!-- Si no hay nada que aplicar, el hueco DICE POR QUE. Un espacio
           en blanco en el sitio donde a veces hay un boton se lee como
           algo que no cargo, y manda a buscar un fallo que no existe. -->
      <div class="inv-panel-apply-slot">
        ${canApply
          ? `<div class="inv-panel-apply-hint" style="margin-bottom:6px">${applyHint}</div><button class="inv-panel-apply-btn" onclick="applyInvPourIq(${idx},${applyTarget})">Apply Pour-IQ → ${applyTarget}</button>`
          : `<div class="ip-noapply">${
              optimal === null
                ? 'Pour·IQ is still watching this item · ' + normalWeeks + ' of 4 weeks'
                : 'Suggested already matches the optimal par of ' + optimal + '.'
            }</div>`}
      </div>
      <div class="inv-panel-actions">
        <button onclick="openEditModal(${idx})">Edit</button>
        <!-- El consumo sale de "lo que habia + lo que entro - lo que
             queda", y lo que entro solo se llenaba colocando la orden
             desde la app. Una compra en la tienda salia como consumo que
             nunca ocurrio, y ese numero entra en el promedio del par. -->
        <button onclick="openStockIn(${idx})">Received</button>
        <button style="color:#ef4444" onclick="quickZeroSuggested(${idx})">Zero suggested</button>
      </div>
    </div>`;

  // Despues de pintar: el reparto por zona llega cuando llegue. No se
  // espera porque el panel ya tiene todo lo demas listo.
  if (window.BarStockZones) window.BarStockZones.pintarEn(zonaHost, r.item);
}
window.openInvPanel = openInvPanel;


// Registrar mercancia que entro sin pasar por una orden de la app: una
// compra en la tienda, un traslado desde otra barra. Ver src/stock-in.js.
function openStockIn(idx) {
  const r = (state.master || [])[idx];
  if (!r || !window.BarStockStockIn) return;
  window.BarStockStockIn.open(r, (guardado) => {
    // El par y el consumo cambian con esto, asi que se repinta. El on
    // hand NO: ese sale de contar.
    if (guardado && typeof render === 'function') render();
  });
}


async function applyInvPourIq(idx, target) {
  const r = state.master[idx];
  if (!r) return;
  // La escritura vive en src/product-weeks.js, que es tambien de donde
  // la llama la ficha del telefono. Aqui queda SOLO lo que es de esta
  // pantalla: reabrir el panel. Antes la misma funcion hacia las dos
  // cosas, y por eso no se podia reusar.
  //
  // Si el PATCH falla, se para aqui: repintar como si hubiera guardado
  // deja el numero nuevo en pantalla y el viejo en la base, y la
  // siguiente orden sale con el viejo.
  try {
    await window.BarStockProductWeeks.aplicarPar(r, target);
  } catch (e) {
    console.warn('no se pudo aplicar el par', e);
    if (window.BarStockToast) window.BarStockToast.show('Could not save the par');
    return;
  }
  // Store selected idx before render clears it
  const _keepIdx = idx;
  _invSelectedIdx = null; // reset so toggle doesn't close panel
  render();
  // Reopen panel after render
  setTimeout(() => openInvPanel(_keepIdx), 50);
}
window.applyInvPourIq = applyInvPourIq;

let _avgWkHidden = false;
function toggleAvgWkColumn() {
  _avgWkHidden = !_avgWkHidden;
  const header = document.getElementById('avgWkHeader');
  if (header) {
    header.textContent = 'AVG/WK';
    header.style.color = _avgWkHidden ? '#f59e0b' : '';
  }
  render();
}
window.toggleAvgWkColumn = toggleAvgWkColumn;
