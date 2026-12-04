// ── Las reglas de proveedor: de qué proveedor es un código ───────────
//
// Salió TAL CUAL del bloque grande de index.html (fase 2 de
// docs/plan-index.md). inferVendor (el proveedor de un código por las
// reglas de Settings › Vendor codes, o los de Crown si aún no se
// cargaron), hydrateVendorMappings (las lee de la nube) y la lista de
// proveedores activos (getActiveVendors, getVendorsWithUnknown,
// getVendorsForFilter). Globales con el mismo nombre.
//
// Carga ANTES del bloque grande y no al final de vendor-mapping-cloud.js
// (que carga mucho después): el bloque, en su primera línea, ya llama a
// loadState(), que llama a inferVendor. Allí `window.__vendorMappings`
// valía `[]` sólo un poco más abajo; inferVendor lo leía con `|| []`, así
// que ponerlo antes da lo mismo.

// Mapeo de vendors cargado desde Supabase (se llena en hydrateVendorMappings).
// Si está vacío, inferVendor usa el hardcode de respaldo.
window.__vendorMappings = window.__vendorMappings || [];

function inferVendor(code){
  const c = String(code||'').trim().toUpperCase();
  if(!c) return 'UNKNOWN';

  const maps = window.__vendorMappings || [];
  if (maps.length) {
    // Primero: reglas de prefijo (search_term no vacío)
    for (const m of maps) {
      const term = String(m.search_term || '').trim().toUpperCase();
      if (term && c.startsWith(term)) return String(m.vendor).trim().toUpperCase();
    }
    // Luego: regla numérica (is_numeric)
    if (/^\d+$/.test(c)) {
      const numRule = maps.find(m => m.is_numeric);
      if (numRule) return String(numRule.vendor).trim().toUpperCase();
    }
    return 'UNKNOWN';
  }

  // Fallback hardcode (si no hay mapeo cargado)
  if(/^\d+$/.test(c)) return 'LOOP';
  if(c.startsWith('ST')) return 'SOUTHERN';
  if(c.startsWith('BT')) return 'BREAKTHRU';
  if(c.startsWith('NVO') || c.startsWith('NVA')) return 'WINE MERCHANT';
  return 'UNKNOWN';
}

// Carga el mapeo desde Supabase a memoria. Llamar al iniciar y al cambiar de locación.
async function hydrateVendorMappings(){
  try {
    if (window.BarStockVendorMappingCloud) {
      const rows = await window.BarStockVendorMappingCloud.listMappings();
      window.__vendorMappings = Array.isArray(rows) ? rows : [];
    }
  } catch (e) {
    console.warn('Could not load vendor mappings, using hardcode fallback', e);
    window.__vendorMappings = [];
  }
  // Redibujar tabs que dependen del mapeo (pueden haberse dibujado antes de cargar)
  try {
    // Los <select> tambien: hasta ahora solo se redibujaban los chips, y
    // de ahi venia que un proveedor nuevo saliera en las pestañas pero no
    // en ningun desplegable.
    if (typeof fillAllVendorSelects === 'function') fillAllVendorSelects();
    if (typeof render === 'function') render();
    if (typeof renderHistoryVendorTabs === 'function') renderHistoryVendorTabs();
  } catch (e) { console.warn('Re-render after mapping load failed', e); }
}
window.hydrateVendorMappings = hydrateVendorMappings;

// Devuelve la lista de vendors activos (nombres únicos) desde el mapeo de Supabase.
// Fallback a los 4 default si no hay mapeo cargado. NO incluye ALL ni UNKNOWN.
function getActiveVendors(){
  const maps = window.__vendorMappings || [];
  if (maps.length) {
    const seen = [];
    for (const m of maps) {
      const v = String(m.vendor || '').trim().toUpperCase();
      if (v && !seen.includes(v)) seen.push(v);
    }
    return seen;
  }
  // Fallback hardcode
  return ['LOOP','SOUTHERN','BREAKTHRU','WINE MERCHANT'];
}
// Vendors + UNKNOWN (para tabs de inventory/ordering que muestran no-asignados)
function getVendorsWithUnknown(){
  const list = getActiveVendors().slice();
  if (!list.includes('UNKNOWN')) list.push('UNKNOWN');
  return list;
}
// Con ALL al inicio (para filtros)
function getVendorsForFilter(){
  return ['ALL', ...getVendorsWithUnknown()];
}

// Estaba suelta en el bloque grande, entre el guardado de un producto y
// el borrado; es de aquí.
window.getVendorsWithUnknown = window.getVendorsWithUnknown || getVendorsWithUnknown;
