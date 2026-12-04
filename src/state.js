// ── El estado de la app y su guardado ────────────────────────────────
//
// Salió TAL CUAL de la primera parte del bloque grande de index.html (fase
// 2 de docs/plan-index.md, paso 6): las llaves de localStorage de cada
// locación, `let state = loadState()` (lo que todos leen por su nombre:
// inventario, No Match, historial de órdenes, órdenes colocadas),
// loadState / saveState, los alias y los alias de precio,
// reconcileImportedState, y los `let` de la pantalla que se declaraban
// junto a él (activeVendorTab, currentEditIndex, parAdjustments…).
//
// Siguen siendo variables y funciones globales con el mismo nombre: un
// `let` de un <script> clásico se ve desde los demás scripts de la página.
// Carga justo ANTES de lo que queda del bloque grande, tras utiles.js y
// vendor-rules.js, que loadState ya necesita al cargar (normalizeName,
// clampNonNegative, inferVendor). Es el mismo momento: era la primera
// línea del bloque.
//
// saveState llama a setStatus si no puede guardar: lo define el index (y
// lo envuelven toast.js), pero sólo se busca al llamarla, nunca al cargar.

const BASE_STORAGE_KEY = 'crown_inventory_v14';
function getActiveStorageSuffix(){
  try {
    return (window.BarStockLocationAccess?.getActiveLocationName?.() || window.BARSTOCK_CONFIG?.LOCATION_NAME || 'The Crown Tavern')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  } catch {
    return 'the_crown_tavern';
  }
}
const STORAGE_KEY = `${BASE_STORAGE_KEY}_${getActiveStorageSuffix()}`;
const ALIAS_KEY = `crown_inventory_aliases_v14_${getActiveStorageSuffix()}`;
const LEGACY_STORAGE_KEYS = ['crown_inventory_v13','crown_inventory_v15'];
const LEGACY_ALIAS_KEYS = ['crown_inventory_aliases_v13','crown_inventory_aliases_v15'];
const THEME_KEY = 'crown_inventory_theme';
const VALUE_RESET_MIGRATION_KEY = 'crown_inventory_value_reset_v241';
const PRICE_ALIAS_KEY = `crown_inventory_price_aliases_v1_${getActiveStorageSuffix()}`;
const SECTION_STATE_KEY = `crown_inventory_section_visibility_${getActiveStorageSuffix()}`;
let state = loadState();
window.state = state;
state.orderHistory = Array.isArray(state.orderHistory) ? state.orderHistory : [];
state.placedOrders = Array.isArray(state.placedOrders) ? state.placedOrders : [];
let aliases = loadAliases();
let activeVendorTab = 'ALL';
let invVendorFilter = 'ALL';   // el filtro de la pantalla de inventario
let currentNoMatchIndex = null;
let currentLinkMasterIndex = null;
let currentEditIndex = null;
let pendingImport = null;
let pendingInvoiceScan = null;
let currentInvoiceImageFile = null;
let currentInvoiceLinkIndex = null;
let priceAliases = loadPriceAliases();
let isPlacingOrder = false;
let compareSelection = [];
let parAdjustments = new Map();
let currentHistoryDateEditId = null;
let compareShowUnchanged = false;
let lastFocusedElement = null;
let historyVendorTab = 'ALL';

function defaultState(){ return {master:[], noMatches:[], orderHistory:[], placedOrders:[], lastMasterName:null, lastCountName:null, lastUpdated:null}; }
function migrateLegacy(primaryKey, legacyKeys, fallback){
  try {

      const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

    const current = localStorage.getItem(primaryKey);
    if (current) return JSON.parse(current) || fallback;
    for (const key of legacyKeys){
      const raw = localStorage.getItem(key);
      if (raw){
        localStorage.setItem(primaryKey, raw);
        return JSON.parse(raw) || fallback;
      }
    }
    return fallback;
  } catch {
    return fallback;
  }
}
function loadState(){
  return reconcileImportedState(migrateLegacy(STORAGE_KEY, LEGACY_STORAGE_KEYS, defaultState()));
}
function saveState(){
  try{
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }catch(e){
    console.error('Failed to save state', e);
    setStatus('Could not save current state.');
  }
}
function loadAliases(){ return migrateLegacy(ALIAS_KEY, LEGACY_ALIAS_KEYS, {}); }
// Los alias que apuntaban a un nombre, al nombre nuevo. La usan el modal
// del escritorio y el renombrar del teléfono (src/item-edit.js):
// `aliases` es un `let` de aquí y se reasigna al cargar, así que desde
// fuera no se puede tocar directamente.
function bsRenombrarAliases(viejoNorm, nuevoNorm){
  Object.keys(aliases).forEach(k => { if(aliases[k] === viejoNorm) aliases[k] = nuevoNorm; });
  saveAliases();
}
function saveAliases(){
  try{
    localStorage.setItem(ALIAS_KEY, JSON.stringify(aliases));
  }catch(e){
    console.error('Failed to save aliases', e);
    setStatus('Could not save aliases.');
  }
}
function loadPriceAliases(){
  try{
    const raw = localStorage.getItem(PRICE_ALIAS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {byCode: parsed.byCode || {}, byDesc: parsed.byDesc || {}};
  }catch(e){
    return {byCode:{}, byDesc:{}};
  }
}
function savePriceAliases(){
  try{ localStorage.setItem(PRICE_ALIAS_KEY, JSON.stringify(priceAliases)); }catch(e){}
}
function uniqueOrderId(){
  const entropy = Math.random().toString(36).slice(2,8);
  return `ord_${Date.now()}_${entropy}`;
}
function reconcileImportedState(raw){
  const next = (raw && typeof raw === 'object') ? raw : {};
  const base = defaultState();
  const master = Array.isArray(next.master) ? next.master : [];
  const noMatches = Array.isArray(next.noMatches) ? next.noMatches : [];
  const orderHistory = Array.isArray(next.orderHistory) ? next.orderHistory : [];
  const placedOrders = Array.isArray(next.placedOrders) ? next.placedOrders : [];
  return {
    ...base,
    ...next,
    master: master.map(r => ({
      code: String(r?.code || '').trim(),
      item: String(r?.item || '').trim(),
      itemNorm: normalizeName(r?.item || ''),
      onHand: clampNonNegative(r?.onHand),
      suggested: clampNonNegative(r?.suggested),
      vendor: String(r?.vendor || inferVendor(r?.code) || 'UNKNOWN').trim().toUpperCase(),
      value: clampNonNegative(r?.value),
      toOrder: clampNonNegative(r?.toOrder),
      orderOverride: (r?.orderOverride === '' || r?.orderOverride === null || r?.orderOverride === undefined) ? '' : clampNonNegative(r?.orderOverride)
    })).filter(r => r.itemNorm),
    noMatches: noMatches.map(r => ({ rawItem: String(r?.rawItem || r?.item || '').trim(), count: clampNonNegative(r?.count) })).filter(r => r.rawItem),
    orderHistory: orderHistory.map(order => ({
      ...order,
      id: String(order?.id || uniqueOrderId()),
      vendor: String(order?.vendor || 'UNKNOWN').trim().toUpperCase(),
      createdAt: order?.createdAt || new Date().toISOString(),
      exportType: order?.exportType || 'vendor_jpg',
      filename: String(order?.filename || ''),
      totalUnits: clampNonNegative(order?.totalUnits),
      subtotal: clampNonNegative(order?.subtotal),
      items: Array.isArray(order?.items) ? order.items.map(item => ({
        code: String(item?.code || '').trim(),
        item: String(item?.item || '').trim(),
        vendor: String(item?.vendor || order?.vendor || 'UNKNOWN').trim().toUpperCase(),
        onHand: clampNonNegative(item?.onHand),
        suggested: clampNonNegative(item?.suggested),
        value: clampNonNegative(item?.value),
        toOrder: clampNonNegative(item?.toOrder),
        orderOverride: (item?.orderOverride === '' || item?.orderOverride === null || item?.orderOverride === undefined) ? '' : clampNonNegative(item?.orderOverride),
        finalOrder: clampNonNegative(item?.finalOrder)
      })) : []
    })),
    placedOrders: Array.from(new Set(placedOrders.map(v => String(v || '')).filter(Boolean)))
  };
}

// Lo que la carga hace con el maestro guardado: limpiarlo (rehacer toOrder,
// el vendor y el nombre normalizado) y la migración vieja de valores. Viven
// aquí, con el estado que tocan; el bloque del index las sigue llamando al
// cargar.
function reconcileLoadedMaster(){
  if(!Array.isArray(state.master)) return;
  state.master = state.master.map(r => {
    const code = String(r.code||'').trim();
    const item = String(r.item||'').trim();
    const onHand = parseNum(r.onHand);
    const suggested = parseNum(r.suggested);
    const value = Math.max(0, parseNum(r.value));
    const vendor = String(r.vendor||inferVendor(code)||'UNKNOWN').trim().toUpperCase();
    return {
      ...r,
      code,
      item,
      itemNorm: normalizeName(item),
      onHand,
      suggested,
      value,
      vendor,
      toOrder: computeToOrder(onHand, suggested),
      orderOverride: (r.orderOverride!==undefined && r.orderOverride!==null && r.orderOverride!=='') ? parseNum(r.orderOverride) : ''
    };
  });
}
function resetLegacyValuesIfNeeded(){
  try{
    if(localStorage.getItem(VALUE_RESET_MIGRATION_KEY)) return;
    if(!Array.isArray(state.master) || !state.master.length){
      localStorage.setItem(VALUE_RESET_MIGRATION_KEY, 'done');
      return;
    }
    state.master = state.master.map(r => ({...r, value: 0}));
    saveState();
    localStorage.setItem(VALUE_RESET_MIGRATION_KEY, 'done');
  }catch(e){}
}
