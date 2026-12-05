// ── Reiniciar y respaldar los datos ──────────────────────────────────
//
// Salió TAL CUAL del bloque grande de index.html (fase 2 de
// docs/plan-index.md, paso 7): poner el on hand a 0 al empezar un ciclo
// (resetOnHand), borrar el maestro (resetMaster), y sacar y meter
// respaldos (del inventario, del historial de órdenes y de los reportes
// de costo). Un tramo seguido del bloque; lo llaman los menús Import,
// Export y More, el botón del ciclo (weekly-cycle) y el escritorio.
//
// Carga antes del bloque, como los demás pedazos: sus botones se
// enganchan al final del bloque, mientras carga. resetOnHand lo congela
// tools/test-reinicio.js, que lo lee de aquí.

// `opc.yaConfirmado`: quien llama ya preguntó con el diálogo de la app.
//
// En el teléfono, "Restart cycle" preguntaba con su diálogo y luego esta
// función volvía a preguntar con un `confirm()` del navegador, que salía
// ENCIMA del diálogo: dos preguntas apiladas, la de arriba blanca y con
// otra tipografía. Ahora el diálogo de la app hace los dos pasos en la
// misma caja (ver `luego` en src/dialog.js) y avisa aquí de que ya está.
//
// Sin ese aviso, en el teléfono se pregunta con el diálogo de la app (el
// "Start new cycle" del paso 1 llega aquí sin haber preguntado nada). En
// el escritorio, la alerta de siempre: ahí no hay diálogo encima y no se
// cambió.
async function resetOnHand(opc){
  if(!state.master.length) return;
  if(!(opc && opc.yaConfirmado)){
    const M = window.BarStockMobile, D = window.BarStockDialog;
    if (M && M.montado && M.montado() && D && D.confirmar) {
      const n = state.master.length;
      const ok = await D.confirmar({
        titulo: 'Reset all on hand to 0?',
        cuerpo: 'Starts the cycle so the count starts clean.',
        aviso: 'All ' + n + ' items go to 0 on hand, here and in the cloud. A backup is saved first.',
        ok: 'Reset to 0', cancelar: 'Cancel', peligro: true
      });
      if (!ok) return;
    } else if(!confirm('Reset all ON HAND values to 0?')) return;
  }

  // El respaldo va despues de confirmar y antes de tocar la nube: no
  // tiene sentido guardar una copia si el usuario cancela.
  if (window.BarStockBackup) await window.BarStockBackup.snapshot('reset-on-hand');

  try{
    if (!window.BarStockInventoryCloud) {
      throw new Error('Inventory cloud module not available');
    }

    await window.BarStockInventoryCloud.resetOnHandForItems(state.master);
    // Los overrides tambien viven en la nube, hay que limpiarlos ahi.
    await window.BarStockInventoryCloud.clearAllOrderOverrides();
    await window.BarStockInventoryCloud.touchWeeklyReset();

    // 4. limpiar local solo si cloud salió bien
    state.master = state.master.map(r => ({
      ...r,
      onHand: 0,
      toOrder: computeToOrder(0, r.suggested),
      orderOverride: ''
    }));
    state.noMatches = [];
    compareSelection = [];
    // Camino 1 de 3 para abrir ciclo. La limpieza vive en un solo sitio
    // para que los tres caminos hagan lo mismo; ver src/cycle-open.js.
    window.BarStockCycleOpen?.prepare?.();

    saveState();
    // touchWeeklyReset acaba de mover la frontera del ciclo. `settle()`
    // la relee, deja constancia de la apertura y repinta el boton y la
    // tarjeta del movil.
    //
    // Antes aqui habia un `BarStockCycle.load()` suelto: releia la
    // frontera pero no repintaba nada del telefono, asi que la tarjeta
    // del ciclo se quedaba en el paso de hace un rato. Y cuando llego
    // el historial de ciclos, este camino se habria quedado sin
    // registrar por no pasar por el sitio comun.
    await window.BarStockCycleOpen?.settle?.('reset');
    render();
    setStatus('All ON HAND values reset to 0 locally and in cloud.');
  } catch(err){
    console.error(err);
    alert('Could not reset ON HAND in cloud.');
    setStatus('Error resetting ON HAND in cloud.');
  }
}

async function exportCostReportsBackup() {
  let reports = [];
  if (window.BarStockCostReportCloud) {
    try {
      const rows = await window.BarStockCostReportCloud.listReports();
      reports = rows;
    } catch(e) { console.error(e); }
  }
  if (!reports.length) { alert('No cost reports found to export.'); return; }
  const blob = new Blob([JSON.stringify({ version: '1.0', exportedAt: new Date().toISOString(), reports }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'cost_reports_backup_' + new Date().toISOString().slice(0,10) + '.json';
  a.click();
}

async function importCostReportsBackup(input) {
  const file = input.files[0];
  if (!file) return;
  const text = await file.text();
  let data;
  try { data = JSON.parse(text); } catch(e) { alert('Invalid JSON file.'); return; }
  const reports = data.reports || data;
  if (!Array.isArray(reports) || !reports.length) { alert('No reports found in file.'); return; }
  if (!confirm(`Import ${reports.length} cost reports? Existing reports will not be deleted.`)) return;
  if (!window.BarStockCostReportCloud) { alert('Cloud not available.'); return; }
  let count = 0;
  for (const r of reports) {
    try {
      await window.BarStockCostReportCloud.saveReport({
        periodFrom: r.period_from || r.periodFrom,
        periodTo: r.period_to || r.periodTo,
        vendors: r.vendors || [],
        totalWine: r.total_wine || r.totalWine || 0,
        totalLiquor: r.total_liquor || r.totalLiquor || 0,
        wineSales: r.wine_sales || r.wineSales || 0,
        liquorSales: r.liquor_sales || r.liquorSales || 0,
        wineTarget: r.wine_target || r.wineTarget || 22,
        liquorTarget: r.liquor_target || r.liquorTarget || 15,
        wineSalesLY: r.wine_sales_ly || r.wineSalesLY || 0,
        liquorSalesLY: r.liquor_sales_ly || r.liquorSalesLY || 0,
        notes: r.notes || ''
      });
      count++;
    } catch(e) { console.error('Failed to import report:', e); }
  }
  alert(`Imported ${count} of ${reports.length} cost reports successfully.`);
  input.value = '';
  if (window.BarStockCostReport) window.BarStockCostReport.init();
}

function exportBackup(){
  const payload = {
    version: '2.6.3',
    exportedAt: new Date().toISOString(),
    state: reconcileImportedState(state),
    aliases,
    priceAliases,
    theme: document.body.classList.contains('light') ? 'light' : 'dark',
    sectionStates: loadSectionStates()
  };
  const blob = new Blob([JSON.stringify(payload,null,2)], {type:'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'crown_inventory_backup.json';
  a.click();
  URL.revokeObjectURL(a.href);
  setStatus('Backup exported.');
}
async function resetMaster(){
  if(!confirm('This will erase the persistent master stored in the app. Continue?')) return;

  // El mas destructivo de todos: borra el inventario entero sin reemplazo.
  if (window.BarStockBackup) await window.BarStockBackup.snapshot('reset-master');

  try{
    if (!window.BarStockInventoryCloud) {
      throw new Error('Inventory cloud module not available');
    }

    await window.BarStockInventoryCloud.deleteAllInventoryItems();

    if (window.BarStockNoMatchCloud) {
      await window.BarStockNoMatchCloud.replaceNoMatches([]);
    }

    if (window.BarStockOrdersCloud) {
      await window.BarStockOrdersCloud.deleteAllOrders();
    }

    // 3. limpiar local solo si cloud salió bien
    state = defaultState();
    aliases = {};
    saveState();
    saveAliases();
    render();
    setStatus('Persistent master reset locally and in cloud.');
  } catch(err){
    console.error(err);
    alert('Could not reset master in cloud.');
    setStatus('Error resetting master in cloud.');
  }
}
async function importBackup(file){
  const text = await file.text();
  const data = JSON.parse(text);
  if(!data || typeof data !== 'object') throw new Error('Invalid backup payload.');

  state = reconcileImportedState(data.state || data);
  aliases = (data.aliases && typeof data.aliases === 'object') ? data.aliases : {};
  priceAliases = (data.priceAliases && typeof data.priceAliases === 'object') ? data.priceAliases : loadPriceAliases();

  saveState();
  saveAliases();
  savePriceAliases();

  if(data.theme){ applyTheme(data.theme); }
  if(data.sectionStates && typeof data.sectionStates === 'object'){ saveSectionStates(data.sectionStates); }

  render();
  initSectionToggles();

  // Importar un respaldo tambien reemplaza todo: si el archivo es el
  // equivocado, esta copia es la vuelta atras.
  if (window.BarStockBackup) await window.BarStockBackup.snapshot('import-backup');

  // Sync inventory master to Supabase after backup import
  try{
    if (!window.BarStockInventoryCloud) {
      throw new Error('Inventory cloud module not available');
    }

    // `force`: restaurar un respaldo SI puede traer menos articulos que
    // los que hay, y es legitimo — es la vuelta atras. El seguro de
    // merma esta para los otros cuatro caminos, que nunca deberian
    // encoger el catalogo.
    await window.BarStockInventoryCloud.replaceInventoryMaster(state.master || [], { force: true });

    if (window.BarStockNoMatchCloud) {
      await window.BarStockNoMatchCloud.replaceNoMatches(state.noMatches || []);
    }

    if (window.BarStockOrdersCloud) {
      await window.BarStockOrdersCloud.replaceOrders(state.orderHistory || []);
    }

    // Ajustar weekly_reset_at al inicio del dia (00:00:01) de la orden mas reciente
    // Asi solo las ordenes de ese dia (ciclo actual) cuentan como placedOrders
    if (window.BarStockInventoryCloud && (state.orderHistory || []).length) {
      const dates = state.orderHistory
        .map(o => new Date(o.createdAt || o.date || 0).getTime())
        .filter(n => Number.isFinite(n) && n > 0);
      if (dates.length) {
        const mostRecent = new Date(Math.max(...dates));
        const startOfDay = new Date(mostRecent.getFullYear(), mostRecent.getMonth(), mostRecent.getDate(), 0, 0, 1);
        await window.BarStockInventoryCloud.touchWeeklyReset(startOfDay.toISOString());
      }
    }

    if (window.rebuildPlacedOrdersFromHistory) {
      await window.rebuildPlacedOrdersFromHistory();
      if (typeof render === 'function') render();
    }

    setStatus('Backup imported and synced to cloud.');
  } catch(err){
    console.error(err);
    setStatus('Backup imported locally, but cloud sync failed.');
    alert('Backup imported locally, but cloud sync failed.');
  }
}

// ── Order History — export / import / reset (history only) ─────────────────
function exportOrderHistory(){
  const orderHistory = state.orderHistory || [];
  if(!orderHistory.length){ alert('No order history to export.'); return; }
  const payload = {
    version: '1.0',
    exportedAt: new Date().toISOString(),
    location: window.BARSTOCK_CONFIG?.LOCATION_NAME || 'Unknown',
    orderHistory
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  const dateStr = new Date().toISOString().slice(0,10);
  const locSlug = (payload.location || 'orders').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'');
  a.download = `${locSlug}-orders-${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(a.href);
  setStatus(`Exported ${orderHistory.length} orders.`);
}

async function importOrderHistory(file){
  const text = await file.text();
  const data = JSON.parse(text);
  if(!data || typeof data !== 'object') throw new Error('Invalid order history file.');
  const orderHistory = Array.isArray(data.orderHistory) ? data.orderHistory : null;
  if(!orderHistory) throw new Error('File does not contain an orderHistory array.');
  if(!confirm(`Import ${orderHistory.length} orders? This will REPLACE existing order history.`)) return;

  state.orderHistory = orderHistory;
  saveState();

  try{
    if(!window.BarStockOrdersCloud) throw new Error('Orders cloud module not available');
    await window.BarStockOrdersCloud.replaceOrders(state.orderHistory || []);

    // Ajustar weekly_reset_at al inicio del dia de la orden mas reciente
    if(window.BarStockInventoryCloud && state.orderHistory.length){
      const dates = state.orderHistory
        .map(o => new Date(o.createdAt || o.date || 0).getTime())
        .filter(n => Number.isFinite(n) && n > 0);
      if(dates.length){
        const mostRecent = new Date(Math.max(...dates));
        const startOfDay = new Date(mostRecent.getFullYear(), mostRecent.getMonth(), mostRecent.getDate(), 0, 0, 1);
        await window.BarStockInventoryCloud.touchWeeklyReset(startOfDay.toISOString());
      }
    }

    if(window.rebuildPlacedOrdersFromHistory){
      await window.rebuildPlacedOrdersFromHistory();
    }
    render();
    setStatus(`Imported ${orderHistory.length} orders and synced to cloud.`);
  } catch(err){
    console.error(err);
    render();
    setStatus('Orders imported locally, but cloud sync failed.');
    alert('Orders imported locally, but cloud sync failed.');
  }
}

async function resetOrderHistory(){
  const count = (state.orderHistory || []).length;
  if(!count){ alert('Order history is already empty.'); return; }
  if(!confirm(`This will permanently delete all ${count} orders. This cannot be undone. Continue?`)) return;

  state.orderHistory = [];
  state.placedOrders = [];
  // Borrar el historial no abre ciclo, pero deja las mismas banderas
  // apuntando a ordenes que ya no existen. Se reusa la misma rutina para
  // no tener dos definiciones de "limpiar el panel".
  window.BarStockCycleOpen?.limpiarPanelOrdenes?.();
  saveState();

  try{
    if(!window.BarStockOrdersCloud) throw new Error('Orders cloud module not available');
    await window.BarStockOrdersCloud.deleteAllOrders();
    render();
    setStatus('Order history reset locally and in cloud.');
  } catch(err){
    console.error(err);
    render();
    setStatus('Order history reset locally, but cloud sync failed.');
    alert('Order history reset locally, but cloud sync failed.');
  }
}

// Sus botones, enganchados al cargar (paso 27 del plan): vivían en el
// bloque grande del index, que carga justo después. Restore llama a
// bsCloseAllMenus, que sigue en el bloque con los menús del header: sólo al
// tocarlo, ya cargado todo. backupBtn (exportBackup) se queda con los
// menús: el menú le engancha primero su cierre, y el orden se conserva.
// Reset on hand salio del menu de los tres puntitos: ahora es el paso 1
// del boton de ciclo. La guarda evita que el bloque entero reviente si
// el boton no existe — sin ella, un getElementById en null tumba todo el
// script que viene despues.
const _resetOnHandBtn = document.getElementById('resetOnHandBtn');
if (_resetOnHandBtn) _resetOnHandBtn.addEventListener('click', resetOnHand);

const _restoreBtn = document.getElementById('restoreBackupBtn');
if (_restoreBtn) _restoreBtn.addEventListener('click', () => {
  bsCloseAllMenus();
  if (window.BarStockBackup) window.BarStockBackup.openRestore();
});
document.getElementById('resetBtn').addEventListener('click', resetMaster);

// Reiniciar e importar el historial con lo que va alrededor (el aviso si
// falla, abrir el archivo): los llaman los botones de History de antes y
// el ⋯ de Sent del escritorio (desk-sent.js), que antes les hacía clic.
function reiniciarHistorial(){
  return resetOrderHistory().catch(err => { console.error(err); alert(err.message || String(err)); });
}
function importarHistorial(){
  const f = document.getElementById('ohImportFile');
  if (f) f.click();
}
// Los botones de History de antes se fueron con su sección (2026-12-05):
// si alguna vez vuelven, se enganchan; si no, el ⋯ de Sent llama a las
// funciones de arriba. El <input> del archivo vivía ahí también: ahora lo
// crea esto, escondido, si no está.
bindIfExists('ohExportBtn', 'click', exportOrderHistory);
bindIfExists('ohResetBtn', 'click', reiniciarHistorial);
bindIfExists('ohImportBtn', 'click', importarHistorial);
if (!document.getElementById('ohImportFile')) {
  const f = document.createElement('input');
  f.type = 'file'; f.id = 'ohImportFile'; f.accept = 'application/json'; f.style.display = 'none';
  document.body.appendChild(f);
}
document.getElementById('ohImportFile').addEventListener('change', async e => {
  const f = e.target.files[0];
  if(!f) return;
  try { await importOrderHistory(f); }
  catch(err){ alert(err.message || String(err)); setStatus('Error importing order history.'); }
  e.target.value = '';
});
document.getElementById('backupFile').addEventListener('change', async e=>{ const f=e.target.files[0]; if(!f) return; try{ await importBackup(f);} catch(err){ alert('Invalid backup file.'); } e.target.value=''; const m=document.getElementById('importMenu'); if(m) m.classList.add('hidden');});
