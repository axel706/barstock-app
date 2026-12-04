// ── Repintar la app de antes cuando cambian el inventario o las órdenes ──
//
// Salió TAL CUAL de los bloques 4 y 5 de index.html (fase 2 de
// docs/plan-index.md, paso 34), que iban uno detrás del otro. Su
// <script src> ocupa su sitio exacto: no se llevan a inventory-realtime.js
// ni a orders-cloud.js porque ahí escucharían ANTES que weekly-cycle y
// mobile-shell, que hoy oyen inventoryUpdated primero, y el orden de las
// escuchas cambiaría.
//
// Los dos ESPERAN a rehacer lo colocado (rebuildPlacedOrdersFromHistory)
// antes de repintar: lo dicen sus comentarios.

(() => {
  if (window.__barstockEventListenersBooted) return;
  window.__barstockEventListenersBooted = true;

  if (!window.BarStockEvents) return;

  BarStockEvents.on('inventoryUpdated', async () => {
    try {
      // Hay que ESPERAR la reconstruccion antes de redibujar. Si se redibuja
      // primero, la tabla se pinta con la lista de ordenados vieja y los
      // articulos ya ordenados reaparecen como si nunca se hubiera colocado
      // la orden (y no hay un segundo redibujado que lo corrija).
      if (typeof rebuildPlacedOrdersFromHistory === 'function') {
        await rebuildPlacedOrdersFromHistory();
      }

      if (window.BarStockQuickOrder && typeof window.BarStockQuickOrder.refreshProducts === 'function') {
        window.BarStockQuickOrder.refreshProducts();
      }

      if (typeof render === 'function') {
        render();
      }
    } catch (e) {
      console.warn('inventoryUpdated listener failed', e);
    }
  });
})();

(() => {
  if (window.__barstockOrdersEventListenersBooted) return;
  window.__barstockOrdersEventListenersBooted = true;

  if (!window.BarStockEvents) return;

  BarStockEvents.on('ordersUpdated', async () => {
    try {
      // Mismo motivo que en inventoryUpdated: esperar antes de redibujar.
      if (typeof rebuildPlacedOrdersFromHistory === 'function') {
        await rebuildPlacedOrdersFromHistory();
      }

      if (typeof render === 'function') render();
      if (typeof renderOrderHistory === 'function') window.renderOrderHistory && window.renderOrderHistory();
  window.BarStockSpend && window.BarStockSpend.render();
      if (typeof renderCompareToolbar === 'function') renderCompareToolbar();
    } catch (e) {
      console.warn('ordersUpdated listener failed', e);
    }
  });
})();
