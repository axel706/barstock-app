// ── No Match: crear, enlazar o ignorar lo que el conteo no reconoció ──
//
// Salió TAL CUAL del bloque grande de index.html (fase 2 de
// docs/plan-index.md, paso 7). Son las ventanas de No Match (Unmatched):
// crear un artículo con una línea (openNoMatchModal, saveNoMatchAsItem),
// enlazarla a uno que ya existe (openLinkModal, renderLinkOptions,
// saveNoMatchLink) o ignorarla (ignoreNoMatch). La nube es
// no-match-cloud.js y el tiempo real no-match-realtime.js; esto es lo de
// la pantalla.
//
// Globales con el mismo nombre (las llaman los onclick del index).
// Carga justo antes de lo que queda del bloque grande, tras state.js:
// sólo usa `state`, los alias, scoreMatch (src/name-match.js) y lo demás
// del bloque (render, fillVendorSelect…) cuando se la llama, nunca al
// cargar.

function openNoMatchModal(index){
  currentNoMatchIndex = index;
  const nm = state.noMatches[index];
  document.getElementById('nmName').value = nm.rawItem;
  document.getElementById('nmCode').value = '';
  fillVendorSelect('nmVendor', { valor: 'UNKNOWN' });
  document.getElementById('nmOnHand').value = nm.count;
  document.getElementById('nmSuggested').value = '';
  document.getElementById('modalBg').classList.remove('hidden');
}
window.openNoMatchModal = openNoMatchModal;
function openLinkModal(index, suggestedIndex=null){
  currentNoMatchIndex = index;
  const nm = state.noMatches[index];
  document.getElementById('linkRawLabel').textContent = `No match: ${nm.rawItem} | Imported count: ${fmt(nm.count)}`;
  document.getElementById('linkSearch').value = suggestedIndex!==null && state.master[suggestedIndex] ? state.master[suggestedIndex].item : nm.rawItem;
  currentLinkMasterIndex = suggestedIndex;
  renderLinkOptions();
  document.getElementById('linkModalBg').classList.remove('hidden');
}
window.openLinkModal = openLinkModal;
function renderLinkOptions(){
  const q = normalizeName(document.getElementById('linkSearch').value || '');
  const ranked = state.master.map((r, idx) => ({idx, item:r.item, vendor:r.vendor, score:q ? scoreMatch(q, r.item) : 0}));
  ranked.sort((a,b) => (b.score-a.score) || a.item.localeCompare(b.item));
  const filtered = q ? ranked.filter(r => r.score > 0 || normalizeName(r.item).includes(q)).slice(0,40) : ranked.slice(0,40);
  const html = filtered.map(r => `<option value="${r.idx}" ${currentLinkMasterIndex===r.idx?'selected':''}>${escapeHtml(r.item)} [${r.vendor}]</option>`).join('');
  const sel = document.getElementById('linkSelect');
  sel.innerHTML = html;
  if(currentLinkMasterIndex===null && filtered.length) currentLinkMasterIndex = filtered[0].idx;
  if(currentLinkMasterIndex!==null) sel.value = String(currentLinkMasterIndex);
}
function closeLinkModal(){ document.getElementById('linkModalBg').classList.add('hidden'); currentLinkMasterIndex = null; }
async function saveNoMatchLink(){
  if(currentNoMatchIndex===null) return;
  const sel = document.getElementById('linkSelect');
  const idx = Number(sel.value);
  if(!Number.isFinite(idx)) return alert('Choose an existing item first.');

  const nm = state.noMatches[currentNoMatchIndex];
  const target = state.master[idx];
  const rawNorm = normalizeName(nm.rawItem);
  const useCount = !!document.getElementById('linkUseCount')?.checked;

  try{
    if (!window.BarStockInventoryCloud || !window.BarStockNoMatchCloud) {
      throw new Error('Inventory / No Match cloud modules not available');
    }

    // 1. guardar alias en cloud
    await window.BarStockNoMatchCloud.saveAlias({
      rawItem: nm.rawItem || '',
      itemNorm: target.itemNorm
    });

    // 2. si se usa count, actualizar inventory en cloud
    if(useCount){
      target.onHand = nm.count;
      target.toOrder = computeToOrder(nm.count, target.suggested);

      await window.BarStockInventoryCloud.patchInventoryItem({
        oldCode: target.code || '',
        oldItem: target.item || '',
        code: target.code || '',
        item: target.item || '',
        vendor: target.vendor || '',
        onHand: target.onHand,
        suggested: target.suggested,
        value: target.value
      });
    }

    // 3. borrar el no match en cloud
    await window.BarStockNoMatchCloud.deleteNoMatch(nm.rawItem || '');

    // 4. actualizar local solo cuando cloud salió bien
    aliases[rawNorm] = target.itemNorm;
    saveAliases();
    state.noMatches.splice(currentNoMatchIndex,1);
    saveState();
    render();
    closeLinkModal();

    if(typeof loadNoMatchesFromSupabase === 'function'){
      await loadNoMatchesFromSupabase();
    }

    setStatus(`Linked '${nm.rawItem}' to '${target.item}' and synced to cloud.`);
  } catch(err){
    console.error(err);
    alert('Could not save the Unmatched link to the cloud.');
    setStatus('Error saving the Unmatched link.');
  }
}

async function ignoreNoMatch(index){
  const nm = state.noMatches[index];
  if(!nm) return;

  try {
    if (window.BarStockNoMatchCloud) {
      await window.BarStockNoMatchCloud.deleteNoMatch(nm.rawItem || '');
    } else {
      throw new Error('No Match cloud module not available');
    }

    state.noMatches.splice(index,1);
    saveState();
    render();

    if(typeof loadNoMatchesFromSupabase === 'function'){
      await loadNoMatchesFromSupabase();
    }

    setStatus('No match ignored.');
  } catch(err){
    console.error(err);
    alert('Could not ignore that Unmatched line in the cloud.');
    setStatus('Error ignoring No Match.');
  }
}
window.ignoreNoMatch = ignoreNoMatch;
function closeModal(){ document.getElementById('modalBg').classList.add('hidden'); currentNoMatchIndex = null; }

async function saveNoMatchAsItem(){
  if(currentNoMatchIndex===null) return;

  const raw = state.noMatches[currentNoMatchIndex];
  const item = document.getElementById('nmName').value.trim();
  const code = document.getElementById('nmCode').value.trim();
  let vendor = document.getElementById('nmVendor').value;
  const onHand = parseNum(document.getElementById('nmOnHand').value);
  const suggested = parseNum(document.getElementById('nmSuggested').value);

  if(!item) return alert('Item name is required.');
  if(vendor==='UNKNOWN' && code) vendor = inferVendor(code);

  const itemNorm = normalizeName(item);

  try {
    if (!window.BarStockInventoryCloud || !window.BarStockNoMatchCloud) {
      throw new Error('Inventory / No Match cloud modules not available');
    }

    // 1. crear item en cloud
    await window.BarStockInventoryCloud.createInventoryItem({
      code,
      item,
      vendor,
      onHand,
      suggested,
      value: 0
    });

    // 2. guardar alias en cloud
    await window.BarStockNoMatchCloud.saveAlias({
      rawItem: raw.rawItem || '',
      itemNorm
    });

    // 3. borrar no match en cloud
    await window.BarStockNoMatchCloud.deleteNoMatch(raw.rawItem || '');

    // 4. actualizar alias/local No Match solo si cloud salió bien
    aliases[normalizeName(raw.rawItem)] = itemNorm;
    saveAliases();
    state.noMatches.splice(currentNoMatchIndex,1);
    saveState();
    render();
    closeModal();

    if(typeof loadNoMatchesFromSupabase === 'function'){
      await loadNoMatchesFromSupabase();
    }

    setStatus(`Item '${item}' created from No Match and synced to cloud.`);
  } catch(err){
    console.error(err);
    alert('Could not create item from No Match in cloud.');
    setStatus('Error creating item from No Match.');
  }
}

// Los botones de sus ventanas, enganchados al cargar (paso 24 del plan):
// vivían en el bloque grande del index, que carga justo después. Lo que
// enganchan está arriba (currentLinkMasterIndex, en state.js). closeModal
// es la de aquí: las otras cuatro con ese nombre viven dentro de su IIFE.
document.getElementById('modalCancel').addEventListener('click', closeModal);
document.getElementById('modalSave').addEventListener('click', saveNoMatchAsItem);
document.getElementById('linkSearch').addEventListener('input', ()=>{ currentLinkMasterIndex = null; renderLinkOptions(); });
document.getElementById('linkSelect').addEventListener('change', e => { currentLinkMasterIndex = Number(e.target.value); });
document.getElementById('linkCancel').addEventListener('click', closeLinkModal);
document.getElementById('linkSave').addEventListener('click', saveNoMatchLink);
document.getElementById('modalBg').addEventListener('click', e=>{ if(e.target.id==='modalBg') closeModal(); });
