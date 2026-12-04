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

function getOrderRowsForVendor(vendor){
  return state.master.filter(r => {
    const effective = getEffectiveOrder(r);
    const shouldShow = parseNum(effective) > 0;
    return shouldShow && r.vendor === vendor && !isRowPlaced(r);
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
