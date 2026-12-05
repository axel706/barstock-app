// ── El tiempo real de las órdenes ─────────────────────────────────────
//
// Movido TAL CUAL desde un <script> escrito dentro de index.html (bloque 6
// del mapa de docs/plan-index.md, fase 2: mover sin cambiar). Es el
// hermano de inventory-realtime.js: el canal de vendor_orders y
// vendor_order_items, que recarga las órdenes (con 700 ms de espera ante
// una ráfaga) y al volver a la app. Se carga en el MISMO sitio donde
// estaba el bloque, así que sus esperas desde el 'load' (800 y 1700 ms) y
// su escucha de visibilitychange quedan en el mismo orden que antes.
//
// Lleva dentro, tal como estaba, algo que no es tiempo real: pedir el
// mapeo de códigos de proveedor (hydrateVendorMappings) a los 800 ms. Se
// apunta en el plan y se lleva a su sitio en otro cambio.
//
// Lo congela tools/test-index-tiempo-real.js, que lo carga de aquí.

(() => {
  if (window.__barstockOrdersRealtimeCleanBooted) return;
  window.__barstockOrdersRealtimeCleanBooted = true;


  let ordersRealtimeTimer = null;

  function debounceOrdersCloudReload() {
    clearTimeout(ordersRealtimeTimer);
    ordersRealtimeTimer = setTimeout(() => {
      if (typeof window.loadOrdersFromCloud === 'function') {
        window.loadOrdersFromCloud().catch(err => {
          console.error('Orders realtime reload failed', err);
        });
      }
    }, 700);
  }


  async function enableOrdersRealtimeClean() {

    const client = window.BarStockSupabase.getClient();

    if (window.__barstockOrdersRealtimeChannelClean) {
      try { await window.__barstockOrdersRealtimeChannelClean.unsubscribe(); } catch (e) {}
    }

    window.__barstockOrdersRealtimeChannelClean = client
      .channel('barstock-orders-realtime-clean')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'vendor_orders' },
        () => debounceOrdersCloudReload()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'vendor_order_items' },
        () => debounceOrdersCloudReload()
      )
      .subscribe((status) => {
      });
  }

  window.enableOrdersRealtimeClean = enableOrdersRealtimeClean;

  // Cargar mapeo de vendors desde Supabase al iniciar (antes de cargar masters)
  window.addEventListener('load', () => {
    setTimeout(() => {
      if (typeof hydrateVendorMappings === 'function') {
        hydrateVendorMappings().catch(err => console.error('hydrateVendorMappings failed', err));
      }
    }, 800);
  });

  window.addEventListener('load', () => {
    setTimeout(() => {
      enableOrdersRealtimeClean().catch(err => {
        console.error('enableOrdersRealtimeClean failed', err);
      });
    }, 1700);
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && typeof window.loadOrdersFromCloud === 'function') {
      window.loadOrdersFromCloud().catch(console.error);
    }
  });
})();
