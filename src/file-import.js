// ── Leer un archivo: el maestro y el conteo de la semana ──────────────
//
// Salió TAL CUAL del bloque grande de index.html (fase 2 de
// docs/plan-index.md): leer un .xlsx o .csv (parseFile, que usan también
// el alta de una locación y su paso 2), reconocer sus columnas, cargar el
// maestro (loadMasterFile) y el conteo de la semana con su vista previa
// (importCountFile → showPreviewModal → applyPendingImport). Eran dos
// tramos del bloque; van juntos porque son lo mismo.
//
// Carga antes del bloque, como los demás pedazos: los menús de Import se
// enganchan al final del bloque, mientras carga. Usa `state`,
// `pendingImport` y los alias (src/state.js), el parecido de nombres
// (src/name-match.js) y render(), sólo cuando se le llama. Lo congela el
// grupo 6g de tools/test-index-cuentas.js.

function detectColumns(row){
  const keys = Object.keys(row||{});
  const map = {};
  for(const k of keys){
    const n = normalizeName(k);
    if(!map.code && (n==='CODE' || n.includes('CODE'))) map.code = k;
    // El nombre NO es una columna de código: "Item Code" y "Product Code"
    // llevan ITEM o PRODUCT dentro, y con ellas delante el nombre de cada
    // producto salía siendo su código (2026-12-04).
    if(!map.item && !n.includes('CODE') && (n==='ITEM' || n.includes('ITEM') || n.includes('PRODUCT'))) map.item = k;

    // CURRENT count only. Never let PREV COUNT win this slot.
    if(!map.onhand && (n==='COUNT' || n==='CURRENT COUNT' || n==='ON HAND' || n==='ONHAND' || n.includes('CURRENT COUNT') || n.includes('ON HAND'))) map.onhand = k;

    if(!map.prevcount && (n==='PREV COUNT' || n==='PREVIOUS COUNT' || n.includes('PREV COUNT') || n.includes('PREVIOUS COUNT'))) map.prevcount = k;
    if(!map.suggested && (n==='SUGGESTED' || n.includes('SUGGESTED') || n==='PAR')) map.suggested = k;
    if(!map.toorder && (n==='TO ORDER' || n==='TOORDER')) map.toorder = k;
    if(!map.vendor && (n==='VENDOR' || n.includes('VENDOR') || n.includes('SUPPLIER'))) map.vendor = k;
  }
  return map;
}
function rowsFromWorkbook(data, preferIN=true){
  const wb = XLSX.read(data, {type:'array'});
  let sheetName = wb.SheetNames[0];
  if(preferIN){
    const found = wb.SheetNames.find(n => normalizeName(n)==='IN');
    if(found) sheetName = found;
  }
  const ws = wb.Sheets[sheetName];
  return {rows:XLSX.utils.sheet_to_json(ws, {defval:''}), sheetName};
}
// XLSX ya no viene cargada de entrada (src/librerias.js, 2026-12-16): se
// pide aquí, antes de leer. parseFile ya era una promesa, así que quien
// la llama no cambia. Sin librerias.js (una prueba con su XLSX de
// mentira), como antes.
function parseFile(file, preferIN=true){
  const lib = window.BarStockLibs ? window.BarStockLibs.cargar('xlsx') : Promise.resolve();
  return lib.then(() => leerArchivo(file, preferIN));
}
function leerArchivo(file, preferIN){
  return new Promise((resolve,reject)=>{
    const reader = new FileReader();
    reader.onload = e => {
      try{
        const data = e.target.result;
        if(file.name.toLowerCase().endsWith('.csv')){
          const wb = XLSX.read(data, {type:'array'});
          const ws = wb.Sheets[wb.SheetNames[0]];
          resolve({rows:XLSX.utils.sheet_to_json(ws,{defval:''}), sheetName: wb.SheetNames[0]});
        }else{
          resolve(rowsFromWorkbook(data, preferIN));
        }
      }catch(err){reject(err);}
    };
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
}
function materializeMaster(rows){
  const first = rows.find(r => Object.values(r).some(v => String(v).trim()!==''));
  if(!first) return [];
  const cols = detectColumns(first);
  return rows
    .map(r => {
      const code = r[cols.code] ?? '';
      const item = r[cols.item] ?? '';
      const onHand = parseNum(r[cols.onhand]);
      const suggested = parseNum(r[cols.suggested]);
      const vendor = (r[cols.vendor] && String(r[cols.vendor]).trim()) || inferVendor(code);
      return {
        code:String(code||'').trim(),
        item:String(item||'').trim(),
        itemNorm: normalizeName(item),
        onHand,
        suggested,
        vendor,
        value: 0,
        toOrder: computeToOrder(onHand,suggested),
        orderOverride:''
      };
    })
    .filter(r => r.itemNorm);
}

async function loadMasterFile(file){
  // Respaldo ANTES de leer el archivo siquiera. replaceInventoryMaster
  // borra todo el inventario de la locacion y lo reinserta; si algo sale
  // mal a partir de aqui, esta copia es la unica vuelta atras.
  if (window.BarStockBackup) await window.BarStockBackup.snapshot('load-master');
  const {rows,sheetName} = await parseFile(file, true);
  const master = materializeMaster(rows);
  if(!master.length) throw new Error('Could not read items from the master file.');
  const existingByKey = new Map((state.master || []).map(r => [`${normalizeName(r.code)}||${normalizeName(r.item)}`, r]));
  state.master = master.map(row => {
    const key = `${normalizeName(row.code)}||${normalizeName(row.item)}`;
    const prev = existingByKey.get(key);
    if(!prev) return row;
    const preservedValue = clampNonNegative(prev.value);
    const preservedOverride = (prev.orderOverride === '' || prev.orderOverride === null || prev.orderOverride === undefined) ? '' : clampNonNegative(prev.orderOverride);
    return { ...row, value: preservedValue, orderOverride: preservedOverride };
  });
  state.noMatches = [];
  state.lastMasterName = `${file.name} [${sheetName}]`;
  state.lastUpdated = new Date().toISOString();
  saveState();
  render();

  // Sincronizar master a Supabase
  try {
    if (window.BarStockInventoryCloud) {
      await window.BarStockInventoryCloud.replaceInventoryMaster(state.master || []);
    }
    if (window.BarStockNoMatchCloud) {
      await window.BarStockNoMatchCloud.replaceNoMatches(state.noMatches || []);
    }
    setStatus(`Master loaded from ${file.name}. ${master.length} items saved and synced to cloud.`);
  } catch(err) {
    console.error('Cloud sync failed', err);
    setStatus(`Master loaded locally, but cloud sync failed.`);
  }
  if (typeof PourIqSection !== 'undefined') setTimeout(() => PourIqSection.refresh(), 500);
}


function resolveCountMatch(rawName){
  const rawNorm = normalizeName(rawName);
  const aliased = aliases[rawNorm] || rawNorm;

  const exact = [];
  state.master.forEach((r, idx) => {
    if(r.itemNorm === aliased) exact.push(idx);
  });
  if(exact.length === 1) return {status:'unique', index: exact[0]};
  if(exact.length > 1) return {status:'ambiguous', indices: exact};

  const contains = [];
  state.master.forEach((r, idx) => {
    if(r.itemNorm.includes(aliased) || aliased.includes(r.itemNorm)) contains.push(idx);
  });
  if(contains.length === 1) return {status:'unique', index: contains[0]};
  if(contains.length > 1) return {status:'ambiguous', indices: contains};

  const scored = state.master.map((r, idx) => ({idx, score: scoreMatch(rawName, r.item)})).filter(x => x.score >= 0.34).sort((a,b) => b.score - a.score);
  if(!scored.length) return {status:'none'};
  const topScore = scored[0].score;
  const top = scored.filter(x => Math.abs(x.score - topScore) < 1e-9);
  if(top.length === 1) return {status:'unique', index: top[0].idx, score: topScore};
  return {status:'ambiguous', indices: top.map(x => x.idx), score: topScore};
}

async function importCountFile(file){
  if(!state.master.length) throw new Error('Load a master first.');
  const {rows} = await parseFile(file, false);
  const first = rows.find(r => Object.values(r).some(v => String(v).trim()!==''));
  if(!first) throw new Error('The weekly count file is empty.');
  const cols = detectColumns(first);
  const itemCol = cols.item || Object.keys(first)[0];
  const countCol = cols.onhand;
  if(!countCol){
    throw new Error('Could not find the current Count column. The app will not use Prev Count as weekly inventory.');
  }
  // Snapshot del master en el momento exacto del import — inmune a cambios del realtime
  const masterSnapshot = state.master.map(r => ({...r}));
  const previewMaster = masterSnapshot;
  const masterIndexByNorm = new Map(masterSnapshot.map((r, i) => [r.itemNorm, i]));
  const newNoMatches = [];
  const changes = [];
  let matches = 0;
  let ambiguousMatches = 0;

  // Indices ya reclamados por un match exacto — protegidos contra colisiones difusas
  const claimedIndices = new Set();

  // Pre-parsear todas las filas y resolverlas para poder hacer dos pasadas
  const parsedRows = [];
  for(const row of rows){
    const rawItem = String(row[itemCol] ?? '').trim();
    if(!rawItem) continue;
    const count = parseNum(row[countCol]);
    const resolved = resolveCountMatch(rawItem);
    parsedRows.push({rawItem, count, resolved});
  }

  // Helper que aplica el match a previewMaster
  function applyMatch(rawItem, count, idx){
    const oldOnHand = previewMaster[idx].onHand;
    previewMaster[idx].onHand = count;
    previewMaster[idx].toOrder = computeToOrder(count, previewMaster[idx].suggested);
    matches++;
    if(parseNum(oldOnHand) !== parseNum(count)){
      changes.push({item: previewMaster[idx].item, oldOnHand, newOnHand: count, newToOrder: previewMaster[idx].toOrder, vendor: previewMaster[idx].vendor});
    }
  }

  // Pasada 1 — solo matches exactos (status unique con how='exact')
  // Nota: resolveCountMatch actual no expone 'how'. Detectamos exacto comparando itemNorm directo.
  for(const p of parsedRows){
    if(p.resolved.status !== 'unique') continue;
    const resolvedItem = state.master[p.resolved.index];
    const rawNorm = normalizeName(p.rawItem);
    const aliased = aliases[rawNorm] || rawNorm;
    const isExact = resolvedItem && resolvedItem.itemNorm === aliased;
    if(!isExact) continue;
    const idx = masterIndexByNorm.get(resolvedItem.itemNorm);
    if(idx === undefined){ newNoMatches.push({rawItem: p.rawItem, count: p.count, reason: 'Snapshot index mismatch'}); continue; }
    claimedIndices.add(idx);
    applyMatch(p.rawItem, p.count, idx);
    p._applied = true;
  }

  // Pasada 2 — includes y difuso, respetando indices ya reclamados
  for(const p of parsedRows){
    if(p._applied) continue;
    if(p.resolved.status === 'unique'){
      const resolvedItem = state.master[p.resolved.index];
      const idx = masterIndexByNorm.get(resolvedItem?.itemNorm);
      if(idx === undefined){ newNoMatches.push({rawItem: p.rawItem, count: p.count, reason: 'Snapshot index mismatch'}); continue; }
      if(claimedIndices.has(idx)){
        // El índice ya fue reclamado por un match exacto — no pisar
        newNoMatches.push({rawItem: p.rawItem, count: p.count, reason: 'Fuzzy match collided with exact match'});
        continue;
      }
      claimedIndices.add(idx);
      applyMatch(p.rawItem, p.count, idx);
    } else if(p.resolved.status === 'ambiguous'){
      ambiguousMatches++;
      newNoMatches.push({rawItem: p.rawItem, count: p.count, reason: 'Duplicate match in master'});
    } else {
      newNoMatches.push({rawItem: p.rawItem, count: p.count, reason: 'No match found'});
    }
  }
  pendingImport = {fileName:file.name, previewMaster, noMatches:newNoMatches, changes, matches, ambiguousMatches};
  showPreviewModal();
}

function showPreviewModal(){
  if(!pendingImport) return;
  const ambiguityNote = pendingImport.ambiguousMatches ? ` | Duplicate lines sent to Unmatched: ${pendingImport.ambiguousMatches}` : '';
  document.getElementById('previewLabel').textContent = `File: ${pendingImport.fileName}${ambiguityNote}`;
  document.getElementById('previewMatchesMetric').textContent = pendingImport.matches;
  document.getElementById('previewNoMatchesMetric').textContent = pendingImport.noMatches.length;
  document.getElementById('previewChangesMetric').textContent = pendingImport.changes.length;
  document.getElementById('previewToOrderMetric').textContent = pendingImport.previewMaster.filter(r => r.toOrder > 0).length;
  document.getElementById('previewBody').innerHTML = pendingImport.changes.slice(0,20).map(r => `<tr><td>${escapeHtml(r.item)}</td><td>${fmt(r.oldOnHand)}</td><td>${fmt(r.newOnHand)}</td><td>${fmt(r.newToOrder)}</td><td>${badge(r.vendor)}</td></tr>`).join('') || `<tr><td colspan="5" class="muted">No ON HAND values would change.</td></tr>`;
  const vendors = getVendorsWithUnknown();
  const vendorRows = vendors.map(v => {
    const rows = pendingImport.previewMaster.filter(r => r.vendor===v && r.toOrder>0);
    return {vendor:v, codes:rows.length, bottles:rows.reduce((sum, r) => sum + parseNum(r.toOrder), 0)};
  }).filter(r => r.codes>0 || r.bottles>0);
  document.getElementById('previewVendorBody').innerHTML = vendorRows.map(r => `<tr><td>${badge(r.vendor)}</td><td>${r.codes}</td><td>${fmt(r.bottles)}</td></tr>`).join('') || `<tr><td colspan="3" class="muted">No vendor orders would be created.</td></tr>`;
  // Set default week start in selector
  const weekInput = document.getElementById('previewWeekStart');
  const weekHint = document.getElementById('previewWeekStartHint');
  if (weekInput && window.BarStockParIntelligence) {
    const defaultWeek = window.BarStockParIntelligence.getEffectiveWeekStart();
    weekInput.value = defaultWeek;
    const day = new Date().getDay();
    if (weekHint) weekHint.textContent = day === 0 ? 'Sunday detected — defaulting to next Monday' : 'Defaulting to current Monday';
    weekInput.addEventListener('change', () => {
      window.BarStockParIntelligence.setWeekStartOverride(weekInput.value || null);
    }, { once: false });
  }
  document.getElementById('previewModalBg').classList.remove('hidden');
}
function closePreviewModal(){ document.getElementById('previewModalBg').classList.add('hidden'); pendingImport = null; }
async function applyPendingImport(){
  if(!pendingImport) return;
  document.getElementById('previewModalBg').classList.add('hidden');
  if(typeof showCountLoadingOverlay === 'function') showCountLoadingOverlay();
  // Camino 2 de 3 para abrir ciclo: cargar el conteo desde un archivo.
  // Misma rutina que el botón y que el cierre de conteo; ver
  // src/cycle-open.js.
  window.BarStockCycleOpen?.prepare?.();

  // Aplicar state localmente primero
  const importMatches = pendingImport.matches || 0;
  state.master = pendingImport.previewMaster.map(r => ({...r}));
  // Cargar el conteo equivocado es un error facil y sin sintoma: los
  // numeros quedan mal pero la app se ve normal. Con esto se deshace.
  if (window.BarStockBackup) await window.BarStockBackup.snapshot('import-count');

  state.noMatches = pendingImport.noMatches || [];
  state.lastCountName = pendingImport.fileName;
  state.lastUpdated = new Date().toISOString();
  saveState();
  render();

  try{
    if (!window.BarStockInventoryCloud || !window.BarStockNoMatchCloud) {
      throw new Error('Inventory / No Match cloud modules not available');
    }

    // Run all cloud operations in parallel
    const cloudOps = [
      window.BarStockInventoryCloud.replaceInventoryMaster(state.master || []),
      window.BarStockNoMatchCloud.replaceNoMatches(state.noMatches || []),
    ];

    // Par Intelligence cycle in parallel
    if (window.BarStockParIntelligence) {
      const weekInput = document.getElementById('previewWeekStart');
      if (weekInput?.value) window.BarStockParIntelligence.setWeekStartOverride(weekInput.value);
      cloudOps.push(
        window.BarStockParIntelligence.runCycle(pendingImport.previewMaster).then(() => {
          window.BarStockParIntelligence.setWeekStartOverride(null);
        })
      );
    }

    await Promise.all(cloudOps);

    setStatus(`Count imported: ${state.lastCountName}. Matches: ${importMatches}. No matches: ${state.noMatches.length}. Synced to cloud for the new weekly cycle.`);
    refreshParAdjustments().then(() => { if (typeof PourIqSection !== 'undefined') PourIqSection.refresh(); });

    // ── Avisar al ciclo ──────────────────────────────────────────────
    //
    // Importar un conteo ES lo que cierra el paso 2: a partir de aquí
    // hay artículos con on hand y el estado pasa a "ciclo abierto".
    // Pero el botón del ciclo deduce su paso leyendo ese estado, y
    // nadie le decía que mirara otra vez — así que se quedaba
    // ofreciendo "Load the count" con el conteo ya cargado, hasta que
    // alguien recargaba la página.
    //
    // Es el mismo fallo que ya estaba documentado en scan-count.js
    // para el escáner. Aquí faltaba.
    //
    // Va por `settle()` y no por `refresh()` a secas: es el sitio
    // comun por el que pasan los tres caminos de abrir ciclo, el que
    // relee la frontera y el que deja constancia de la apertura. Con
    // el refresh suelto, este camino se quedaba sin registrar.
    await window.BarStockCycleOpen?.settle?.('file');
  } catch(err){
    console.error(err);
    setStatus(`Count imported locally, but cloud sync failed.`);
    alert('Count imported locally, but cloud sync failed.');
  }
}

// Los enganches de importar, al cargar (paso 25 del plan): el <input> del
// maestro y el del conteo, y la vista previa. Vivían en el bloque grande del
// index, que carga justo después. bsCloseAllMenus (los menús del header)
// sigue en el bloque: sólo se llama al elegir un archivo, ya cargado todo.
document.getElementById('masterFile').addEventListener('change', async e=>{ const f=e.target.files[0]; if(!f) return; bsCloseAllMenus(); try{ await loadMasterFile(f);} catch(err){ alert(err.message||String(err)); setStatus('Error loading master.'); } e.target.value='';});
document.getElementById('countFile').addEventListener('change', async e=>{ const f=e.target.files[0]; if(!f) return; try{ await importCountFile(f);} catch(err){ alert(err.message||String(err)); setStatus('Error importing count.'); } e.target.value=''; const m=document.getElementById('importMenu'); if(m) m.classList.add('hidden');});
document.getElementById('previewCancel').addEventListener('click', closePreviewModal);
document.getElementById('previewApply').addEventListener('click', applyPendingImport);
