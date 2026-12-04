// ── El arranque de la app de antes ────────────────────────────────────
//
// Es lo que quedó del bloque grande de index.html (fase 2 de
// docs/plan-index.md, paso 33), tal cual: todo lo demás salió antes a sus
// dueños. Corre en el MISMO sitio en que corría el bloque (su <script src>
// ocupa su lugar en el index), así que el orden no cambia: limpiar el
// maestro guardado, el tema, Pour·IQ a los 2.5 s, los filtros del
// historial de antes, el fondo de Quick order, la primera pintada y el
// mensaje de la barra de estado.
//
// Lo que se apunta en el plan (§3), sin tocar: los cuatro enganches de
// Quick order de aquí nunca corren (quick-order.js carga después y engancha
// los suyos), y lo mismo renderQuickOrderVendorTabs. El botón de colocar
// la orden y los filtros del historial podrían ir con sus dueños
// (place-order.js, order-history-ui.js), que cargan DESPUÉS: llevarlos allí
// los enganchaba más tarde, y eso es otro paso, con su prueba.

document.getElementById('placeOrderBtn').addEventListener('click', ()=>placeCurrentOrder().catch(err=>{console.error(err); alert('Could not place vendor order.'); setStatus('Error placing vendor order.');}));






reconcileLoadedMaster();
resetLegacyValuesIfNeeded();
saveState();
applyTheme(loadTheme());

// Pour·IQ — load adjustments on startup if master available
if (state.master && state.master.length > 0) {
  // Los ajustes de par llegan 2.5s despues del primer dibujado, y nadie
  // volvia a dibujar. La tabla de Ordering se quedaba con la version que
  // se pinto cuando parAdjustments todavia estaba vacio, asi que los
  // chips de Pour-IQ no salian nunca — parecia falta de datos cuando en
  // realidad eran 258 ajustes cargados y una pantalla vieja.
  setTimeout(() => {
    refreshParAdjustments()
      .then(() => { if (typeof render === 'function') render(); })
      .catch(console.warn);
  }, 2500);
  setTimeout(() => { if (typeof PourIqSection !== 'undefined') PourIqSection.refresh(); }, 3200);
}

const historySearchInput = document.getElementById('historySearchInput');
const historyVendorFilter = document.getElementById('historyVendorFilter');
const historyDateFilter = document.getElementById('historyDateFilter');
if(historySearchInput) historySearchInput.addEventListener('input', () => window.renderOrderHistory && window.renderOrderHistory());
if(historyVendorFilter) historyVendorFilter.addEventListener('change', () => window.renderOrderHistory && window.renderOrderHistory());
if(historyDateFilter) historyDateFilter.addEventListener('change', () => window.renderOrderHistory && window.renderOrderHistory());

if (typeof openQuickOrderModal === 'function') {
  bindIfExists('quickOrderBtn', 'click', openQuickOrderModal);
}

if (typeof closeQuickOrderModal === 'function') {
  bindIfExists('quickOrderCancelBtn', 'click', closeQuickOrderModal);
}
if (typeof addQuickOrderItem === 'function') {
  bindIfExists('quickOrderAddItemBtn', 'click', addQuickOrderItem);
}
if (typeof saveQuickOrder === 'function') {
  bindIfExists('quickOrderSaveBtn', 'click', saveQuickOrder);
}
const quickOrderModalEl = document.getElementById('quickOrderModalBg');
if(quickOrderModalEl){
  quickOrderModalEl.addEventListener('click', (e)=>{
    if(e.target === quickOrderModalEl && typeof closeQuickOrderModal === 'function') {
      closeQuickOrderModal();
    }
  });
}

render();
renderCompareToolbar();
renderHistoryVendorTabs();
if (typeof renderQuickOrderVendorTabs === 'function') {
  renderQuickOrderVendorTabs();
}
initSectionToggles();
if(state.master.length){ setStatus(`Persistent master ready. ${state.master.length} items loaded from local storage. Excel-style TO ORDER rounding refreshed, and Final Order overrides are available for Southern, Breakthru, and Wine Merchant.`); }
