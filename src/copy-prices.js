// ── Settings › Copy prices ───────────────────────────────────────────
//
// Salió TAL CUAL del bloque grande de index.html (fase 2 de
// docs/plan-index.md, paso 17): copiar a esta locación el precio de cada
// producto que se llama igual en otra (initCopyPricesPanel lo prepara al
// abrir el panel, desde showSettingsPanel; executeCopyPrices lo hace, desde
// el botón). Ningún módulo de Settings era su dueño; es un tema en sí.
//
// Carga antes del bloque, como los demás pedazos, aunque nadie lo llame
// mientras carga. Lo congela el grupo 6o de tools/test-index-cuentas.js.
// Ojo: lee inventory_items sin paginar (docs/plan-index.md, sección 3).

// ── Copy Prices ──────────────────────────────────────────────────────────────
async function initCopyPricesPanel() {
  const { url, key } = window.BARSTOCK_CONFIG ? { url: window.BARSTOCK_CONFIG.SUPABASE_URL, key: window.BARSTOCK_CONFIG.SUPABASE_KEY } : {};
  if (!url || !key) return;
  const currentLocation = window.BARSTOCK_CONFIG.LOCATION_NAME;

  // Load all locations
  const res = await fetch(`${url}/rest/v1/locations?select=id,name`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` }
  });
  const locations = await res.json();

  const select = document.getElementById('copyPricesSource');
  if (!select) return;
  select.innerHTML = '<option value="">Select a location...</option>' +
    locations
      .filter(l => l.name !== currentLocation)
      .map(l => `<option value="${l.id}">${l.name}</option>`)
      .join('');

  select.onchange = async function() {
    const preview = document.getElementById('copyPricesPreview');
    const btn = document.getElementById('copyPricesBtn');
    btn.disabled = true;
    preview.textContent = '';
    if (!this.value) return;

    preview.textContent = 'Loading preview...';
    const srcRes = await fetch(`${url}/rest/v1/inventory_items?location_id=eq.${this.value}&select=item_name,value`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` }
    });
    const srcItems = await srcRes.json();
    const srcMap = new Map(srcItems.filter(r => Number(r.value) > 0).map(r => [r.item_name.toLowerCase().trim(), Number(r.value)]));

    const currentItems = state.master || [];
    const matches = currentItems.filter(r => srcMap.has(r.item.toLowerCase().trim()));
    preview.innerHTML = `<strong style="color:var(--text)">${matches.length}</strong> items will be updated out of ${currentItems.length} in this location.`;
    btn.disabled = matches.length === 0;
    btn.dataset.srcLocationId = this.value;
  };
}
window.initCopyPricesPanel = initCopyPricesPanel;

async function executeCopyPrices() {
  const { url, key } = window.BARSTOCK_CONFIG ? { url: window.BARSTOCK_CONFIG.SUPABASE_URL, key: window.BARSTOCK_CONFIG.SUPABASE_KEY } : {};
  const btn = document.getElementById('copyPricesBtn');
  const srcLocationId = btn.dataset.srcLocationId;
  if (!srcLocationId) return;

  btn.disabled = true;
  btn.textContent = 'Copying...';

  const srcRes = await fetch(`${url}/rest/v1/inventory_items?location_id=eq.${srcLocationId}&select=item_name,value`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` }
  });
  const srcItems = await srcRes.json();
  const srcMap = new Map(srcItems.filter(r => Number(r.value) > 0).map(r => [r.item_name.toLowerCase().trim(), Number(r.value)]));

  const locationId = await (async () => {
    const res = await fetch(`${url}/rest/v1/locations?name=eq.${encodeURIComponent(window.BARSTOCK_CONFIG.LOCATION_NAME)}&select=id`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` }
    });
    const data = await res.json();
    return data[0]?.id;
  })();

  if (!locationId) { btn.textContent = 'Copy prices'; btn.disabled = false; return; }

  let updated = 0;
  for (const row of (state.master || [])) {
    const price = srcMap.get(row.item.toLowerCase().trim());
    if (!price) continue;
    await fetch(`${url}/rest/v1/inventory_items?location_id=eq.${locationId}&item_name=eq.${encodeURIComponent(row.item)}`, {
      method: 'PATCH',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ value: price })
    });
    row.value = price;
    updated++;
  }

  saveState();
  render();
  btn.textContent = `✓ ${updated} prices copied`;
  document.getElementById('copyPricesPreview').innerHTML = `<span style="color:#22c55e">Done — ${updated} item prices updated successfully.</span>`;
}
window.executeCopyPrices = executeCopyPrices;
