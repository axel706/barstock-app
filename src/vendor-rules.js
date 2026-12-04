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

// ── Cómo se ve un proveedor, y volver a deducirlo ────────────────────
//
// Salió TAL CUAL del bloque grande de index.html (fase 2 de
// docs/plan-index.md): los <select> de proveedor (fillVendorSelect,
// fillAllVendorSelects), su pastilla (badge), su color estable por nombre
// y el punto de color del teléfono (vendorDotColor), y reasignar el
// proveedor de todo el maestro por su código (reapplyVendorMapping). Es
// el mismo tema que las reglas de arriba y carga a tiempo: antes del
// bloque, que los usa al pintar. Lo congela el grupo 6k de
// tools/test-index-cuentas.js.

// ── Los <select> de proveedor se llenan solos ────────────────────────
//
// Habia CINCO listas de proveedores escritas a mano en el HTML —el
// filtro de inventario, nuevo articulo, editar articulo, el de "no
// match" y el del escaner de facturas— con los cuatro de siempre. La
// lista de verdad vive en `vendor_mappings` desde hace tiempo, y los
// chips de las pestañas ya salian de ahi. Los <select> no.
//
// Por eso un proveedor nuevo se veia en las pestañas y no existia en
// ningun desplegable.
//
// Y el fallo no avisaba de ninguna forma: asignar `select.value` a algo
// que no esta entre sus <option> no lanza error, simplemente no hace
// nada. El filtro se quedaba donde estaba y el chip se pintaba activo
// igual.
//
// ── Por que se conserva el valor actual aunque ya no este en la lista ─
//
// Si un articulo es de un proveedor que se quito del mapeo y su <option>
// no existe, el navegador deja el select en la PRIMERA opcion. Abrir
// "editar" y guardar sin tocar nada le cambiaria el proveedor al
// articulo en silencio. Ese valor se añade al final marcado, para que se
// vea que esta fuera de la lista en vez de desaparecer.
function fillVendorSelect(id, opts) {
  const el = document.getElementById(id);
  if (!el) return;
  const o = opts || {};
  const previo = el.value;
  const lista = o.conAll ? getVendorsForFilter() : getVendorsWithUnknown();
  const quiero = o.valor !== undefined && o.valor !== null && o.valor !== ''
    ? String(o.valor).toUpperCase() : previo;

  const html = lista.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v === 'ALL' ? 'All Vendors' : v)}</option>`);
  if (quiero && !lista.includes(quiero)) {
    html.push(`<option value="${escapeHtml(quiero)}">${escapeHtml(quiero)} (not in vendor list)</option>`);
  }
  el.innerHTML = html.join('');
  if (quiero && Array.from(el.options).some(x => x.value === quiero)) el.value = quiero;
}
window.fillVendorSelect = fillVendorSelect;

function fillAllVendorSelects() {
  fillVendorSelect('vendorFilter', { conAll: true, valor: invVendorFilter });
  fillVendorSelect('newItemVendor');
  fillVendorSelect('editVendor');
  fillVendorSelect('nmVendor');
  fillVendorSelect('invoiceVendorSelect');
}
window.fillAllVendorSelects = fillAllVendorSelects;

window.getActiveVendors = getActiveVendors;
window.getVendorsWithUnknown = getVendorsWithUnknown;
window.getVendorsForFilter = getVendorsForFilter;

// Re-evalúa el vendor de cada item del master usando el mapeo actual.
// Se llama al guardar vendor codes en Settings, para reclasificar sin recargar el master.
async function reapplyVendorMapping(){
  if (!state.master || !state.master.length) {
    render();
    return;
  }
  let changed = 0;
  state.master = state.master.map(r => {
    const newVendor = inferVendor(r.code);
    if (newVendor !== r.vendor) { changed++; return { ...r, vendor: newVendor }; }
    return r;
  });
  saveState();
  render();
  if (typeof renderHistoryVendorTabs === 'function') renderHistoryVendorTabs();
  // Sincronizar al cloud si hubo cambios
  if (changed > 0 && window.BarStockInventoryCloud) {
    try {
      // Reasignar proveedores borra y reinserta la tabla completa. La
      // intencion no es destructiva, el efecto si.
      if (window.BarStockBackup) await window.BarStockBackup.snapshot('vendor-remap');
      await window.BarStockInventoryCloud.replaceInventoryMaster(state.master || []);
    } catch (e) {
      console.error('Could not sync re-applied vendors to cloud', e);
    }
  }
}
window.reapplyVendorMapping = reapplyVendorMapping;
function badge(v){
  const known = {'LOOP':'loop','SOUTHERN':'southern','BREAKTHRU':'breakthru','WINE MERCHANT':'wine','UNKNOWN':'unknown'};
  const upper = String(v||'').trim().toUpperCase();
  if (known[upper]) {
    return `<span class="pill ${known[upper]}">${v}</span>`;
  }
  // Vendor nuevo: color generado a partir del nombre (consistente)
  const color = vendorColorFromName(upper);
  return `<span class="pill" style="background:${color.bg};color:${color.fg};border-color:${color.border}">${v}</span>`;
}

// Genera un color HSL estable basado en el nombre (mismo nombre = mismo color siempre)
function vendorColorFromName(name){
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  const hue = Math.abs(hash) % 360;
  return {
    bg: `hsla(${hue}, 70%, 50%, 0.18)`,
    fg: `hsl(${hue}, 75%, 75%)`,
    border: `hsla(${hue}, 70%, 50%, 0.35)`
  };
}
window.vendorColorFromName = vendorColorFromName;
// El punto de color de un proveedor en el teléfono (la pantalla de editar
// un producto, 2026-11-13). Los conocidos, en el tono de su .pill de
// app.css (LOOP azul, Breakthru ámbar, Wine morado, Southern gris); los
// demás, con el mismo color estable que badge() les da por su nombre.
function vendorDotColor(v){
  const upper = String(v||'').trim().toUpperCase();
  const known = {'LOOP':'#38bdf8','SOUTHERN':'#94a3b8','BREAKTHRU':'#f59e0b','WINE MERCHANT':'#e879f9','WINE':'#e879f9','UNKNOWN':'#71717a'};
  return known[upper] || vendorColorFromName(upper).fg;
}
window.vendorDotColor = vendorDotColor;
