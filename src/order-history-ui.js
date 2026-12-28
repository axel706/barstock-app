(() => {
  if (window.__barstockOrderHistoryUiBooted) return;
  window.__barstockOrderHistoryUiBooted = true;

  // El historial de antes (renderOrderHistory, sus tarjetas, filas,
  // popovers y la ventana de "View items") pintaba en #historyList, la
  // sección History que se quitó (3ec7191): salía sin hacer nada. Se
  // quitó el 2026-12-05. Lo que queda lo usan Sent (el teléfono y el
  // escritorio) y el panel de proveedor: borrar, reabrir y re-exportar.

  async function deleteHistoryOrder(id, triggerBtn) {
    await refreshOrdersFromCloud();
    try {
      if (typeof setButtonBusy === 'function') setButtonBusy(triggerBtn, 'DELETING');
      if (typeof window.deleteOrderFromSupabase === 'function') {
        await window.deleteOrderFromSupabase(id);
      } else {
        throw new Error('Orders cloud delete helper not available');
      }
      const deletedOrder = (state.orderHistory || []).find(o => o.id === id);
      if (deletedOrder && window.BarStockParIntelligence) {
        window.BarStockParIntelligence.reverseSnapshotOrdered(deletedOrder).catch(err => console.warn('[ParIntelligence] reverse failed:', err));
      }
      state.orderHistory = (state.orderHistory || []).filter(order => order.id !== id);
      compareSelection = compareSelection.filter(entryId => entryId !== id);
      if (typeof rebuildPlacedOrdersFromHistory === 'function') rebuildPlacedOrdersFromHistory();
      saveState();
      if (typeof render === 'function') render();
      setStatus('Order removed from history and cloud.');
    } catch (err) {
      console.error(err);
      alert('Could not delete order from cloud.');
      setStatus('Error deleting order from cloud.');
    } finally {
      if (typeof clearButtonBusy === 'function') clearButtonBusy(triggerBtn);
    }
  }

  async function refreshOrdersFromCloud() {
    try {
      if (typeof window.loadOrdersFromCloud === 'function') {
        await window.loadOrdersFromCloud();
      } else {
        throw new Error('Orders cloud loader not available');
      }
    } catch (err) {
      console.error(err);
      setStatus('Could not refresh orders from cloud.');
    }
  }

  async function reopenHistoryOrder(id, triggerBtn) {
    const order = (state.orderHistory || []).find(entry => entry.id === id);
    if (!order) return;
    try {
      if (typeof setButtonBusy === 'function') setButtonBusy(triggerBtn, 'REOPENING');
      if (typeof window.deleteOrderFromSupabase === 'function') {
        await window.deleteOrderFromSupabase(id);
      } else {
        throw new Error('Orders cloud delete helper not available');
      }
      if (order && window.BarStockParIntelligence) {
        window.BarStockParIntelligence.reverseSnapshotOrdered(order).catch(err => console.warn('[ParIntelligence] reverse failed:', err));
      }
      if (typeof window.loadOrdersFromCloud === 'function') await window.loadOrdersFromCloud();
      if (typeof setStatus === 'function') setStatus(`${order.vendor} order re-opened and synced from cloud.`);
    } catch (err) {
      console.error(err);
      alert('Could not re-open order from cloud.\n\n' + (err.message || String(err)));
      if (typeof setStatus === 'function') setStatus('Error re-opening order from cloud.');
    } finally {
      if (typeof clearButtonBusy === 'function') clearButtonBusy(triggerBtn);
    }
  }

  async function reExportHistoryOrder(id) {
    const order = (state.orderHistory || []).find(entry => entry.id === id);
    if (!order) return;
    if (order.exportType === 'loop_csv') {
      exportLoopCsvFromRows(order.items, order.filename || 'loop_upload.csv');
      setStatus(`LOOP upload-ready CSV re-exported from History.`);
      // Lo que no entra en el CSV se dice: es lo que hay que poner a mano.
      const fuera = (order.items || []).filter(i => Number(i.finalOrder) > 0 && !vaEnCsvDeLoop(i));
      if (fuera.length && window.BarStockToast) {
        window.BarStockToast.show('Not in the CSV, no LOOP number: ' + fuera.map(i => i.item + ' (' + i.finalOrder + ')').join(', '));
      }
    } else {
      await exportVendorJpgFromRows(order.vendor, order.items, order.filename || `vendor_order_${String(order.vendor||'').toLowerCase().replace(/\s+/g,'_')}.jpg`, order.poNumber);
      setStatus(`Vendor JPG re-exported for ${order.vendor}.`);
    }
  }

  window.deleteHistoryOrder     = deleteHistoryOrder;
  window.refreshOrdersFromCloud = refreshOrdersFromCloud;
  window.reopenHistoryOrder     = reopenHistoryOrder;
  window.reExportHistoryOrder   = reExportHistoryOrder;

})();
