// ── El tiempo real de No Match ────────────────────────────────────────
//
// Movido TAL CUAL desde un <script> escrito dentro de index.html (bloque 7
// del mapa de docs/plan-index.md, fase 2: mover sin cambiar). Hermano de
// inventory-realtime.js y orders-realtime.js: el canal de
// inventory_no_matches e inventory_aliases, que recarga No Match (con 500
// ms de espera ante una ráfaga) y al volver a la app. Se carga en el MISMO
// sitio donde estaba el bloque: su espera desde el 'load' (1800 ms) y su
// escucha de visibilitychange quedan en el mismo orden que antes (al final
// de no-match-cloud.js, que carga mucho antes, se habrían adelantado a las
// de weekly-cycle, version-check y count-resume).
//
// Lo congela tools/test-index-tiempo-real.js, que lo carga de aquí.

(() => {
  if (window.__barstockNoMatchRealtimeCleanBooted) return;
  window.__barstockNoMatchRealtimeCleanBooted = true;


  let noMatchRealtimeTimer = null;

  function debounceNoMatchReload() {
    clearTimeout(noMatchRealtimeTimer);
    noMatchRealtimeTimer = setTimeout(() => {
      if (typeof window.loadNoMatchesFromSupabase === 'function') {
        window.loadNoMatchesFromSupabase().catch(err => {
          console.error('No Match realtime reload failed', err);
        });
      }
    }, 500);
  }


  async function enableNoMatchRealtimeClean() {

    const client = window.BarStockSupabase.getClient();

    if (window.__barstockNoMatchRealtimeChannelClean) {
      try { await window.__barstockNoMatchRealtimeChannelClean.unsubscribe(); } catch (e) {}
    }

    window.__barstockNoMatchRealtimeChannelClean = client
      .channel('barstock-no-match-realtime-clean')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'inventory_no_matches' },
        () => debounceNoMatchReload()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'inventory_aliases' },
        () => debounceNoMatchReload()
      )
      .subscribe((status) => {
      });
  }

  window.enableNoMatchRealtimeClean = enableNoMatchRealtimeClean;

  window.addEventListener('load', () => {
    setTimeout(() => {
      enableNoMatchRealtimeClean().catch(err => {
        console.error('enableNoMatchRealtimeClean failed', err);
      });
    }, 1800);
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && typeof window.loadNoMatchesFromSupabase === 'function') {
      window.loadNoMatchesFromSupabase().catch(console.error);
    }
  });
})();
