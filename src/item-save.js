// ── Crear, editar, guardar y borrar un producto ──────────────────────
//
// Salió TAL CUAL del bloque grande de index.html (fase 2 de
// docs/plan-index.md): los modales del escritorio de antes, "+ New item"
// (openNewItemModal → saveNewInventoryItem) y el de editar
// (openEditModal → saveEditedItem, deleteEditedItem, con su silueta),
// "par a 0" (quickZeroSuggested) y bsSaveItemFields, el guardado de
// proveedor, par y precio que usan también el teléfono, el Inventory
// nuevo del escritorio y el alta de una locación. Eran dos tramos del
// bloque; van juntos porque son lo mismo.
//
// Renombrar y borrar no viven aquí: los dos van por BarStockItemEdit
// (src/item-edit.js), que es la regla de los dos lados. Esto los llama.
//
// Carga antes del bloque, como los demás pedazos: los botones de los
// modales se enganchan al final del bloque, mientras carga, y el botón de
// la silueta (editShapeBtn) se engancha aquí mismo. Lo congela el grupo
// 6h de tools/test-index-cuentas.js.

function openNewItemModal(){
  fillVendorSelect('newItemVendor', { valor: 'UNKNOWN' });
  const codeEl = document.getElementById('newItemCode');
  const vendorEl = document.getElementById('newItemVendor');
  const nameEl = document.getElementById('newItemName');
  const onHandEl = document.getElementById('newItemOnHand');
  const suggestedEl = document.getElementById('newItemSuggested');
  const valueEl = document.getElementById('newItemValue');
  const finalOrderEl = document.getElementById('newItemFinalOrder');
  if(codeEl) codeEl.value = '';
  if(vendorEl) vendorEl.value = 'UNKNOWN';
  if(nameEl) nameEl.value = '';
  if(onHandEl) onHandEl.value = '';
  if(suggestedEl) suggestedEl.value = '';
  if(valueEl) valueEl.value = '';
  if(finalOrderEl) finalOrderEl.value = '';
  document.getElementById('newItemModalBg').classList.remove('hidden');
}
window.openNewItemModal = openNewItemModal;

function closeNewItemModal(){
  document.getElementById('newItemModalBg').classList.add('hidden');
}
window.closeNewItemModal = closeNewItemModal;

async function saveNewInventoryItem(){
  const code = document.getElementById('newItemCode').value.trim();
  const item = document.getElementById('newItemName').value.trim();
  let vendor = document.getElementById('newItemVendor').value;
  const onHand = parseNum(document.getElementById('newItemOnHand').value);
  const suggested = parseNum(document.getElementById('newItemSuggested').value);
  const value = Math.max(0, parseNum(document.getElementById('newItemValue').value));
  const finalOrderRaw = document.getElementById('newItemFinalOrder').value;
  const itemNorm = normalizeName(item);
  if(!item) return alert('Item name is required.');
  if(vendor === 'UNKNOWN' && code) vendor = inferVendor(code);
  const duplicate = (state.master || []).some(r =>
    (code && String(r.code || '').trim() === code) ||
    (itemNorm && normalizeName(r.item || '') === itemNorm)
  );
  if(duplicate){
    return alert('An item with the same code or item name already exists in Inventory.');
  }
  const orderOverride = (finalOrderRaw === '' || finalOrderRaw === null || finalOrderRaw === undefined)
    ? ''
    : Math.max(0, parseNum(finalOrderRaw));
  state.master.push({
    code,
    item,
    itemNorm,
    vendor: String(vendor || 'UNKNOWN').trim().toUpperCase(),
    onHand,
    suggested,
    value,
    toOrder: computeToOrder(onHand, suggested),
    orderOverride
  });
  state.master.sort((a,b) => String(a.item || '').localeCompare(String(b.item || '')));
  saveState();
  render();
  closeNewItemModal();

  try {
    if (window.BarStockInventoryCloud) {
      await window.BarStockInventoryCloud.createInventoryItem({
        code,
        item,
        vendor,
        onHand,
        suggested,
        value
      });
    } else {
      throw new Error('Inventory cloud module not available');
    }

    setStatus(`New inventory item '${item}' created and synced to cloud.`);
  } catch(err) {
    console.error(err);
    setStatus(`Item created locally, but cloud sync failed.`);
    alert('Item created locally, but cloud sync failed.');
  }
}
window.saveNewInventoryItem = saveNewInventoryItem;

async function quickZeroSuggested(index){
  const row = state.master[index];
  if(!row) return;
  if(!confirm(`Set SUGGESTED to 0 for '${row.item}'? This will remove it from vendor orders until you change it again.`)) return;
  // Cambia un solo articulo, pero para guardarlo reemplaza la tabla
  // entera. Es el mismo camino destructivo con otro disparador.
  if (window.BarStockBackup) await window.BarStockBackup.snapshot('zero-suggested');
  row.suggested = 0;
  row.toOrder = computeToOrder(row.onHand, 0);
  if(row.orderOverride !== '' && row.orderOverride !== null && row.orderOverride !== undefined) row.orderOverride = '';
  state.lastUpdated = new Date().toISOString();
  saveState();
  render();

  // Sincronizar a Supabase
  if (window.BarStockInventoryCloud) {
    window.BarStockInventoryCloud.replaceInventoryMaster(state.master || [])
      .then(() => setStatus(`Suggested set to 0 for '${row.item}'. Synced to cloud.`))
      .catch(err => { console.error('Cloud sync failed', err); setStatus(`Suggested set to 0 locally, but cloud sync failed.`); });
  } else {
    setStatus(`Suggested set to 0 for '${row.item}'.`);
  }
}
window.quickZeroSuggested = quickZeroSuggested;

function openEditModal(index){
  const row = state.master[index];
  if(!row) return;
  currentEditIndex = index;
  document.getElementById('editCode').value = row.code || '';
  document.getElementById('editName').value = row.item || '';
  // Llenar antes de asignar: si la <option> no existe, el value no prende
  // y el select se queda en la primera opcion. Guardar sin tocar nada le
  // cambiaria el proveedor al articulo sin que nadie lo pidiera.
  fillVendorSelect('editVendor', { valor: row.vendor || 'UNKNOWN' });
  document.getElementById('editOnHand').value = row.onHand ?? 0;
  document.getElementById('editSuggested').value = row.suggested ?? 0;
  document.getElementById('editValue').value = row.value ?? 0;
  document.getElementById('editFinalOrder').value = (row.orderOverride!=='' && row.orderOverride!==undefined && row.orderOverride!==null) ? row.orderOverride : '';
  paintEditShape(row);
  document.getElementById('editModalBg').classList.remove('hidden');
}
window.openEditModal = openEditModal;

// La fila de silueta del modal de edición. Se dibuja la forma que de
// verdad se va a usar al contar —incluida la sustitución por tamaño, que
// convierte un vino de 1.5 L en una magnum— para que lo que se ve aquí y
// lo que sale en el conteo no puedan discrepar.
function paintEditShape(row){
  const V = window.BarStockBottleProfiles;
  const sil  = document.getElementById('editShapeSil');
  const name = document.getElementById('editShapeName');
  const sub  = document.getElementById('editShapeSub');
  if(!V || !sil) return;

  const puesta = row && row.bottleShape;
  const key = puesta ? V.forSize(row.bottleShape, row.bottleSizeMl) : 'generic';
  const prof = V.get(key);

  sil.innerHTML = `<svg viewBox="0 0 40 56" aria-hidden="true"><path d="${V.pathFor(key,40,56,3)}"/></svg>`;
  name.textContent = puesta ? prof.name : 'Not set';
  sub.textContent = puesta
    ? `${row.bottleSizeMl || 750} ml · ${prof.asp} : 1`
    : 'Counting will use a generic bottle';
}
window.paintEditShape = paintEditShape;

document.getElementById('editShapeBtn').addEventListener('click', () => {
  if(currentEditIndex===null || currentEditIndex===undefined) return;
  const row = state.master[currentEditIndex];
  if(!row || !window.BarStockBottlePicker) return;
  // El selector guarda por su cuenta y muta la fila. Al volver solo hay
  // que repintar: si aquí se recogiera el valor para guardarlo con el
  // resto del formulario, cancelar el modal desharía un cambio que ya
  // está en la base de datos.
  window.BarStockBottlePicker.open(row, () => paintEditShape(row));
});
function closeEditModal(){
  document.getElementById('editModalBg').classList.add('hidden');
  currentEditIndex = null;
}
async function saveEditedItem(){
  if(currentEditIndex===null) return;
  const row = state.master[currentEditIndex];
  if(!row) return;

  const oldCode = row.code || '';
  const oldItem = row.item || '';

  const code = document.getElementById('editCode').value.trim();
  const item = document.getElementById('editName').value.trim();
  let vendor = document.getElementById('editVendor').value;
  const onHand = parseNum(document.getElementById('editOnHand').value);
  const suggested = parseNum(document.getElementById('editSuggested').value);
  const value = Math.max(0, parseNum(document.getElementById('editValue').value));
  const finalOrderRaw = document.getElementById('editFinalOrder').value;

  if(!item) return alert('Item name is required.');
  if(vendor==='UNKNOWN' && code) vendor = inferVendor(code);

  const itemNorm = normalizeName(item);
  // Se parte de la fila ANTERIOR y se pisan solo los campos del
  // formulario. Antes se construía un objeto desde cero, y eso borraba de
  // memoria todo lo que el formulario no toca: la categoría, la silueta y
  // el tamaño de botella. No daba error —la base de datos los conservaba—
  // pero hasta recargar la página el conteo de ese artículo volvía a
  // dibujar la botella genérica.
  const updatedRow = {
    ...row,
    code,
    item,
    itemNorm,
    onHand,
    suggested,
    value,
    vendor,
    toOrder: computeToOrder(onHand, suggested),
    orderOverride: (supportsManualFinalOrder(vendor) && finalOrderRaw !== '') ? Math.max(0, parseNum(finalOrderRaw)) : ''
  };

  try{
    setStatus(`Saving '${item}' to cloud...`);
    if (!window.BarStockInventoryCloud) throw new Error('Inventory cloud module not available');

    // ── El nombre y el código, por la función de la base ─────────────
    //
    // Este modal renombraba sólo inventory_items: el artículo perdía en
    // silencio su emparejamiento con Toast, sus recetas, su código de
    // barras, su zona y el historial de Pour·IQ. Ahora va por
    // rename_inventory_item (migración 038, src/item-edit.js), la misma
    // del teléfono: todas las tablas a la vez, o ninguna. Si falla, no se
    // guarda nada más y se dice por qué. renombrar() ya pone al día la
    // fila de memoria y los alias.
    let renombrado = null;
    if (item !== oldItem || code !== oldCode) {
      if (!window.BarStockItemEdit) throw new Error('The rename module is not loaded.');
      renombrado = await window.BarStockItemEdit.renombrar(row, { nombre: item, codigo: code });
    }

    // Lo demás, contra el nombre y el código que ya tiene en la base.
    await window.BarStockInventoryCloud.patchInventoryItem({
      oldCode: row.code || '',
      oldItem: row.item || '',
      code: row.code || '',
      item: row.item || '',
      vendor,
      onHand,
      suggested,
      value
    });

    state.master[currentEditIndex] = Object.assign(updatedRow, { item: row.item, itemNorm: row.itemNorm, code: row.code || '' });
    saveState();
    render();
    closeEditModal();
    setStatus(`Item '${row.item}' updated in cloud.`);

    // Par Intelligence — update snapshot on_hand_start if onHand changed.
    // Con el nombre que ya tiene en la base, y ANTES de recargar: si se
    // renombró, la recarga cortaría esta escritura a medias.
    if (window.BarStockParIntelligence && onHand !== row.onHand) {
      await window.BarStockParIntelligence.updateSnapshotOnHand(row.item, row.code || '', onHand).catch(err =>
        console.warn('[ParIntelligence] updateSnapshotOnHand failed:', err)
      );
    }

    // El nombre vive también en lo que esta pantalla tiene guardado
    // (Toast, recetas, el LIVE): se tira y se relee, sin recargar la app
    // (item-edit.ponerAlDia; hasta el 2026-12-10 se recargaba entera).
    if (renombrado && renombrado.renamed) {
      if (renombrado.compartidas) {
        alert('Renamed at this location. Another location still has an item with the old name, so the barcode and bottle shape they share stay with that one.');
      }
      if (window.BarStockItemEdit.ponerAlDia) await window.BarStockItemEdit.ponerAlDia();
      setStatus(`Renamed everywhere.`);
    }

  } catch(err){
    console.error(err);
    alert('Could not save item changes to cloud.\n\n' + (err.message || String(err)));
    setStatus('Error saving item changes to cloud.');
  }
}

// ── Guardar sólo proveedor, par y precio ─────────────────────────────
//
// La hoja de producto del teléfono. Es una función aparte de
// saveEditedItem a propósito, y la diferencia importa: aquél RENOMBRA
// —toca code, item, itemNorm y los alias— y eso arrastra consigo medio
// sistema. Éste no cambia la identidad del artículo ni el on hand, así
// que no hay alias que arreglar ni snapshot que actualizar.
//
// Lo que sí comparten es el único camino que escribe en la nube,
// patchInventoryItem, que es lo que no puede haber por duplicado.
//
// El on hand se pasa tal cual está: en el teléfono es de sólo lectura y
// sale del escáner o de recibir mercancía. Un inventario donde cualquier
// pantalla puede escribir la existencia es un inventario del que no te
// puedes fiar.
async function bsSaveItemFields(idx, campos){
  const row = state.master[idx];
  if(!row) return false;

  const vendor    = campos.vendor !== undefined ? campos.vendor : (row.vendor || 'UNKNOWN');
  const suggested = campos.suggested !== undefined ? parseNum(campos.suggested) : parseNum(row.suggested);
  const value     = campos.value !== undefined ? Math.max(0, parseNum(campos.value)) : parseNum(row.value);
  const onHand    = parseNum(row.onHand);
  // El paso de Pour·IQ de esta semana, gastado desde la ficha: se marca
  // como lo marca Pour·IQ (par-paso.js). Un par puesto a mano, no.
  const semana    = campos.pasoPourIq ? new Date().toISOString().slice(0, 10) : null;

  try{
    setStatus(`Saving '${row.item}' to cloud...`);
    if(!window.BarStockInventoryCloud) throw new Error('Inventory cloud module not available');

    await window.BarStockInventoryCloud.patchInventoryItem({
      oldCode: row.code || '',
      oldItem: row.item || '',
      code: row.code || '',
      item: row.item || '',
      vendor, onHand, suggested, value,
      ...(semana ? { parAdjustedWeek: semana } : {})
    });

    state.master[idx] = {
      ...row,
      vendor, suggested, value,
      ...(semana ? { parAdjustedWeek: semana } : {}),
      toOrder: computeToOrder(onHand, suggested)
    };
    // Pour·IQ se entera del par nuevo (si no, seguiría pidiendo mover el viejo).
    if (window.BarStockParPaso) window.BarStockParPaso.anotar(state.master[idx], suggested);
    saveState();
    render();
    setStatus(`Item '${row.item}' updated in cloud.`);
    return true;
  } catch(err){
    console.error(err);
    alert('Could not save item changes to cloud.\n\n' + (err.message || String(err)));
    setStatus('Error saving item changes to cloud.');
    return false;
  }
}
window.bsSaveItemFields = bsSaveItemFields;
async function deleteEditedItem(){
  if(currentEditIndex===null || currentEditIndex===undefined) return;

  const row = state.master[currentEditIndex];
  if(!row) return;
  if(!confirm(`Delete '${row.item}' from Inventory?`)) return;

  try{
    const item = String(row.item || '').trim();

    // ── Con respaldo, como en el teléfono ───────────────────────────
    //
    // Borraba directo: era el único camino que quitaba un producto sin
    // rastro (estaba en los pendientes de CLAUDE.md). Ahora va por
    // BarStockItemEdit.borrar() (src/item-edit.js), el mismo del
    // teléfono: primero un respaldo de Time Machine y, si no se puede
    // tomar, no borra. Ella misma lo quita de state.master y guarda.
    if (!window.BarStockItemEdit) throw new Error('The delete module is not loaded.');
    setStatus(`Backing up, then deleting '${item}'...`);
    await window.BarStockItemEdit.borrar(row);

    render();
    closeEditModal();

    // opcional: recargar desde cloud si el loader existe
    if(typeof loadInventoryFromSupabase === 'function'){
      // Si esto falla, la pantalla se queda enseñando el inventario de
      // antes del borrado y nadie se entera: el mensaje de exito sale
      // igual. Se avisa aunque no se bloquee.
      try { await loadInventoryFromSupabase(); }
      catch(e) { console.warn('no se pudo recargar el inventario tras borrar', e); }
    }

    setStatus(`Item '${item}' deleted. A backup from just before is in Time Machine.`);
  } catch(err){
    console.error(err);
    // Lo que pasó, no un "no se pudo" genérico: puede ser el respaldo
    // (y entonces no se borró nada) o la nube.
    alert('Could not delete the item.\n\n' + (err.message || String(err)));
    setStatus('Error deleting the item: ' + (err.message || String(err)));
  }
}

// Los botones de sus dos ventanas, enganchados al cargar (paso 26 del
// plan): vivían en el bloque grande del index, que carga justo después.
// Lo que enganchan está arriba; bindIfExists, en utiles.js.
document.getElementById('newItemCancel').addEventListener('click', closeNewItemModal);
document.getElementById('newItemSave').addEventListener('click', saveNewInventoryItem);
document.getElementById('newItemModalBg').addEventListener('click', e=>{ if(e.target.id==='newItemModalBg') closeNewItemModal(); });
// "Add New Item" de la tabla de Inventory de antes se fue con ella
// (2026-12-05): el "Add item" de desk-inventory llama a openNewItemModal.
document.getElementById('editCancel').addEventListener('click', closeEditModal);
document.getElementById('editSave').addEventListener('click', saveEditedItem);
document.getElementById('editDelete').addEventListener('click', deleteEditedItem);
document.getElementById('editModalBg').addEventListener('click', e=>{ if(e.target.id==='editModalBg') closeEditModal(); });
