(() => {
  if (window.BarStockVendorMappingCloud) return;

  function getConfig() {
    const config = window.BARSTOCK_CONFIG || {};
    return {
      url: config.SUPABASE_URL,
      key: config.SUPABASE_KEY,
      accountId: config.ACCOUNT_ID || 'wjm-hospitality',
      locationName: config.LOCATION_NAME || 'The Crown Tavern'
    };
  }

  async function fetchLocationId() {
    const { url, key, accountId, locationName } = getConfig();
    const res = await fetch(
      `${url}/rest/v1/locations?account_id=eq.${encodeURIComponent(accountId)}&name=eq.${encodeURIComponent(locationName)}&select=id`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` } }
    );
    const data = await res.json();
    const locationId = data?.[0]?.id;
    if (!locationId) throw new Error(`Could not find ${locationName} location`);
    return locationId;
  }

  // Cargar las reglas de mapeo de la locación actual
  async function listMappings() {
    const { url, key } = getConfig();
    const locationId = await fetchLocationId();
    const res = await fetch(
      `${url}/rest/v1/vendor_code_mappings?location_id=eq.${locationId}&order=vendor.asc&select=*`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` } }
    );
    if (!res.ok) throw new Error('Failed to list vendor mappings');
    return await res.json();
  }

  // Reemplazar TODO el mapeo de la locación (borra y reinserta).
  // Borrar y después insertar deja la locación SIN reglas si el insert
  // falla (y sin reglas, cada código cae en UNKNOWN). Antes ni se miraba
  // si el borrado había funcionado. Ahora: se guardan las de antes, se
  // comprueba el borrado, y si el insert falla se vuelven a poner las de
  // antes y se dice lo que contestó el servidor (2026-12-02, al guardarlas
  // también desde el alta de una locación, que las cambia a cada rato).
  async function replaceMappings(rules) {
    const { url, key } = getConfig();
    const locationId = await fetchLocationId();
    const H = { apikey: key, Authorization: `Bearer ${key}` };
    const fila = (r) => ({
      location_id: locationId,
      vendor: String(r.vendor || '').trim().toUpperCase(),
      search_term: String(r.search_term || '').trim().toUpperCase(),
      is_numeric: !!r.is_numeric
    });
    const insertar = (filas) => fetch(`${url}/rest/v1/vendor_code_mappings`, {
      method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json', Prefer: 'return=representation' }, H),
      body: JSON.stringify(filas)
    });
    const antes = await listMappings();
    const del = await fetch(`${url}/rest/v1/vendor_code_mappings?location_id=eq.${locationId}`, { method: 'DELETE', headers: H });
    if (!del.ok) throw new Error('Could not replace the vendor codes: Supabase answered ' + del.status + ': ' + (await del.text()).slice(0, 200));
    if (!rules.length) return [];
    const res = await insertar(rules.map(fila));
    if (!res.ok) {
      const dijo = res.status + ': ' + (await res.text()).slice(0, 200);
      if (antes.length) await insertar(antes.map(fila)).catch(() => null);
      throw new Error('Could not save the vendor codes (the previous ones were put back): Supabase answered ' + dijo);
    }
    return await res.json();
  }

  window.BarStockVendorMappingCloud = {
    listMappings,
    replaceMappings
  };
})();
