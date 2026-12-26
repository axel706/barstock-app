// ── La cuenta de las órdenes ─────────────────────────────────────────
//
// Salió TAL CUAL del bloque grande de index.html (fase 2 de
// docs/plan-index.md, paso 5: la cuenta de órdenes a UN módulo). Es lo
// que decide cuánto pide cada producto y qué sale en una orden:
// roundOnHand, computeToOrder, supportsManualFinalOrder,
// getEffectiveOrder, autoOrder, placedKeyForRow, isRowPlaced,
// getOrderRowsForVendor, effectiveFinalOrder y computeOrderSubtotal.
//
// Siguen siendo globales con el mismo nombre: las usan el index y más de
// diez módulos de src/ por su nombre suelto. Carga justo ANTES del bloque
// grande, tras utiles.js (usan parseNum y normalizeName): dentro del
// bloque ya existían desde su primera línea, y sólo leen `state` (el del
// bloque) y BarStockCountSkip cuando se las llama, nunca al cargar.
//
// Las congela tools/test-index-cuentas.js (y la comparación con datos de
// verdad, fuera del repo): cualquier cambio aquí tiene que dar lo mismo.

function roundOnHand(v){
  const n = parseNum(v);
  const whole = Math.floor(n);
  const frac = n - whole;
  return frac >= 0.60 ? Math.ceil(n) : Math.floor(n);
}
function computeToOrder(onHand,suggested){ return Math.max(0, parseNum(suggested) - roundOnHand(onHand)); }
// Cualquier proveedor real admite cantidad a mano; UNKNOWN (lo que aún no
// tiene proveedor) y ALL (el filtro) no son proveedores. Estaba escrito
// con los cuatro de Crown, de cuando sólo existían ésos: en Will's & Bill's
// BOTANERY no dejaba ni poner 0 (Axel, 2026-11-20). Los proveedores de
// cada locación salen de vendor_mappings (getActiveVendors).
function supportsManualFinalOrder(vendor){ const v = String(vendor||'').trim().toUpperCase(); return !!v && v !== 'UNKNOWN' && v !== 'ALL'; }
function getEffectiveOrder(row){
  if(supportsManualFinalOrder(row.vendor) && row.orderOverride !== '' && row.orderOverride !== null && row.orderOverride !== undefined){
    return Math.max(0, parseNum(row.orderOverride));
  }
  return Math.max(0, parseNum(autoOrder(row)));
}
// Lo que el automático pide. En una semana saltada ("Skip this week")
// no es toOrder (par − el conteo de la semana pasada): es par − el LIVE,
// o el par entero, según el interruptor de Open (src/count-skip.js).
function autoOrder(row){
  const S = window.BarStockCountSkip;
  const v = S && S.aPedir ? S.aPedir(row) : null;
  return v === null || v === undefined ? row.toOrder : v;
}

function placedKeyForRow(row){ return `${String(row.vendor||'').toUpperCase()}||${normalizeName(row.code)}||${normalizeName(row.item)}`; }
function isRowPlaced(row){ return Array.isArray(state.placedOrders) && state.placedOrders.includes(placedKeyForRow(row)); }

// El proveedor se compara en mayúsculas, como placedKeyForRow: antes iba
// tal cual ('loop' no casaba con LOOP) mientras la llave de colocado sí
// las igualaba, y una fila con el proveedor en minúsculas se quedaba
// fuera de su orden (2026-12-05).
function getOrderRowsForVendor(vendor){
  const v = String(vendor || '').toUpperCase();
  // Con un solo número por producto (src/un-numero.js), en la orden está
  // lo que alguien aceptó. Aquí y no en cada pantalla: es lo que ven el
  // correo, el PDF, el CSV y las cuentas, y una sugerencia sin aceptar no
  // puede salir en ninguno. Sin ese módulo, lo de siempre.
  const uno = window.BarStockUnNumero;
  return state.master.filter(r => {
    if (uno && !uno.dentro(r)) return false;
    const effective = getEffectiveOrder(r);
    const shouldShow = parseNum(effective) > 0;
    return shouldShow && String(r.vendor || '').toUpperCase() === v && !isRowPlaced(r);
  });
}

function effectiveFinalOrder(row){
  return getEffectiveOrder(row);
}


function computeOrderSubtotal(rows){
  return (rows || []).reduce((sum, row) => {
    const qty = effectiveFinalOrder(row);
    const value = parseNum(row && row.value);
    if(qty <= 0 || value <= 0) return sum;
    return sum + (qty * value);
  }, 0);
}

// ── Copiar una fila para la orden, y la cantidad a mano ──────────────
//
// También del bloque grande, tal cual (paso 13): cloneOrderRow, la copia
// de una fila que guarda una orden (la usan place-order, mobile-orders y
// los exports), y cambiar o quitar la cantidad a mano (updateFinalOrder,
// resetFinalOrder, con su guardado en la nube, persistOrderOverride). Es
// la otra mitad de getEffectiveOrder: aquélla la lee, éstas la escriben.
// Las llaman el teléfono, el escritorio nuevo, add-to-order y la
// sugerencia. Las congelan los grupos 4 y 5 de test-index-cuentas.

function cloneOrderRow(row){
  return {
    code: String(row.code||''),
    item: String(row.item||''),
    vendor: String(row.vendor||''),
    onHand: parseNum(row.onHand),
    suggested: parseNum(row.suggested),
    value: parseNum(row.value),
    toOrder: parseNum(row.toOrder),
    orderOverride: (row.orderOverride!=='' && row.orderOverride!==null && row.orderOverride!==undefined) ? parseNum(row.orderOverride) : '',
    finalOrder: parseNum(getEffectiveOrder(row))
  };
}

// Guarda el override en la nube. Se hace en segundo plano para no frenar la
// UI, pero si falla hay que avisar: si solo queda en el navegador se pierde
// en la siguiente recarga, que es justo el bug que esto viene a arreglar.
function persistOrderOverride(row){
  if(!row || !window.BarStockInventoryCloud?.setOrderOverride) return;
  window.BarStockInventoryCloud.setOrderOverride({
    code: row.code,
    item: row.item,
    value: row.orderOverride
  }).catch(err => {
    console.error('No se pudo guardar el override en la nube', err);
    setStatus(`Warning: '${row.item}' final order saved locally only.`);
    // ── Y que se entere el telefono ──────────────────────────────────
    //
    // El aviso de arriba sale en la barra de estado del escritorio, que
    // en el movil no existe. Sin esto, ajustar una cantidad en la barra
    // con mala señal se ve exactamente igual que ajustarla bien: el
    // numero cambia, y el dia del pedido falta. La pantalla de ordenes
    // del telefono marca la linea.
    if (window.BarStockMobileOrders?.falloAlGuardar) {
      try { window.BarStockMobileOrders.falloAlGuardar(row); } catch(e) {}
    }
  });
}

function updateFinalOrder(index, value){
  const row = state.master[index];
  if(!row || !supportsManualFinalOrder(row.vendor)) return;
  if(value === '' || value === null || value === undefined){
    row.orderOverride = '';
  } else {
    row.orderOverride = Math.max(0, parseNum(value));
  }
  saveState();
  persistOrderOverride(row);
  render();
  // Y la pantalla de ordenes del telefono, que mira estas mismas filas.
  // Va aqui y no en cada sitio que llama: el dialogo de añadir, el
  // panel del escritorio y los botones de la propia pantalla pasan
  // todos por aqui.
  if (window.BarStockMobileOrders?.refresh) window.BarStockMobileOrders.refresh();
  setStatus(`Final order updated for '${row.item}'.`);
}
window.updateFinalOrder = updateFinalOrder;
function resetFinalOrder(index){
  const row = state.master[index];
  if(!row) return;
  row.orderOverride = '';
  saveState();
  persistOrderOverride(row);
  render();
  if (window.BarStockMobileOrders?.refresh) window.BarStockMobileOrders.refresh();
  setStatus(`Final order reset to automatic TO ORDER for '${row.item}'.`);
}
window.resetFinalOrder = resetFinalOrder;
