(() => {
  if (window.BarStockVendorDefaults?.active) return;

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
    if (!locationId) throw new Error(`Could not find location: ${locationName}`);
    return locationId;
  }

  async function getDefaults(vendor) {
    const { url, key } = getConfig();
    try {
      const locationId = await fetchLocationId();
      const res = await fetch(
        `${url}/rest/v1/vendor_defaults?location_id=eq.${locationId}&vendor=eq.${encodeURIComponent(vendor)}&select=*`,
        { headers: { apikey: key, Authorization: `Bearer ${key}` } }
      );
      if (!res.ok) throw new Error('Failed to get vendor defaults: ' + await res.text());
      const data = await res.json();
      return data?.[0] || null;
    } catch (err) {
      console.warn('vendor_defaults getDefaults error:', err);
      return null;
    }
  }

  async function getAllDefaults() {
    const { url, key } = getConfig();
    try {
      const locationId = await fetchLocationId();
      const res = await fetch(
        `${url}/rest/v1/vendor_defaults?location_id=eq.${locationId}&order=vendor.asc&select=*`,
        { headers: { apikey: key, Authorization: `Bearer ${key}` } }
      );
      if (!res.ok) throw new Error('Failed to get all vendor defaults: ' + await res.text());
      return await res.json() || [];
    } catch (err) {
      console.warn('vendor_defaults getAllDefaults error:', err);
      return [];
    }
  }

  async function saveDefaults(vendor, fields) {
    const { url, key } = getConfig();
    try {
      const locationId = await fetchLocationId();
      const payload = {
        location_id:          locationId,
        vendor,
        vendor_email:          fields.vendor_email          || '',
        account_number:        fields.account_number        || '',
        rep_name:              fields.rep_name              || '',
        rep_phone:             fields.rep_phone             || '',
        delivery_window:       fields.delivery_window       || '',
        delivery_address:      fields.delivery_address      || '',
        special_instructions:  fields.special_instructions  || '',
        updated_at: new Date().toISOString()
      };
      const res = await fetch(
        `${url}/rest/v1/vendor_defaults?on_conflict=location_id,vendor`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: key,
            Authorization: `Bearer ${key}`,
            Prefer: 'resolution=merge-duplicates,return=representation'
          },
          body: JSON.stringify(payload)
        }
      );
      if (!res.ok) throw new Error('Failed to save vendor defaults: ' + await res.text());
      return true;
    } catch (err) {
      console.error('❌ vendor_defaults saveDefaults error:', err);
      return false;
    }
  }

  // El día y la hora en que llega el pedido de este proveedor (migración
  // 032). Va aparte de saveDefaults: la ficha manda sus campos con
  // merge-duplicates, que sólo toca las columnas que se le pasan, así
  // que guardar la ficha no borra el horario ni al revés.
  //
  // Devuelve { ok, error } con lo que dijo Supabase tal cual: si la 032
  // no está corrida, el error lo dice ("column ... does not exist"), y
  // adivinarlo aquí ya mandó una vez a correr una migración ya corrida.
  //
  // `ciclo` (opcional): cada cuántas semanas se le pide, 1 a 6 (migración
  // 056, order_cycle_weeks). Sin pasarlo no se toca. Si la 056 no está
  // corrida y el ciclo es 1 (lo de siempre), se guarda sin él: el día y
  // la hora no tienen por qué esperar a la migración. Con un ciclo de 2
  // o más, el error de Supabase se dice tal cual.
  async function saveDelivery(vendor, day, time, ciclo) {
    const { url, key } = getConfig();
    const manda = async (conCiclo) => {
      const locationId = await fetchLocationId();
      const fila = {
        location_id: locationId, vendor,
        delivery_day: day == null ? null : Number(day),
        delivery_time: time || null,
        updated_at: new Date().toISOString()
      };
      if (conCiclo) fila.order_cycle_weeks = Number(ciclo) > 1 ? Number(ciclo) : null;
      const res = await fetch(
        `${url}/rest/v1/vendor_defaults?on_conflict=location_id,vendor`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: key,
            Authorization: `Bearer ${key}`,
            Prefer: 'resolution=merge-duplicates,return=minimal'
          },
          body: JSON.stringify(fila)
        }
      );
      if (!res.ok) return { ok: false, error: 'Supabase answered ' + res.status + ': ' + (await res.text()).slice(0, 200) };
      return { ok: true };
    };
    try {
      const conCiclo = ciclo != null;
      const r = await manda(conCiclo);
      if (!r.ok && conCiclo && !(Number(ciclo) > 1) && /order_cycle_weeks/.test(r.error)) return await manda(false);
      return r;
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err) };
    }
  }

  // Sólo el correo de las órdenes (el paso 1 del alta de una locación,
  // desk-alta.js). saveDefaults manda TODOS los campos de la ficha y
  // pondría a vacío el representante, la cuenta y lo demás; con
  // merge-duplicates esto sólo toca vendor_email. Con '' crea la fila: es
  // lo que guarda a un vendor recién añadido que aún no tiene código.
  async function saveEmail(vendor, email) {
    const { url, key } = getConfig();
    try {
      const locationId = await fetchLocationId();
      const res = await fetch(
        `${url}/rest/v1/vendor_defaults?on_conflict=location_id,vendor`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: key,
            Authorization: `Bearer ${key}`,
            Prefer: 'resolution=merge-duplicates,return=minimal'
          },
          body: JSON.stringify({ location_id: locationId, vendor, vendor_email: String(email || '').trim(), updated_at: new Date().toISOString() })
        }
      );
      if (!res.ok) return { ok: false, error: 'Supabase answered ' + res.status + ': ' + (await res.text()).slice(0, 200) };
      return { ok: true };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err) };
    }
  }

  // Quitar la ficha de un vendor (el ✕ del paso 1 del alta): sin ella, un
  // vendor sin reglas de código desaparece de la lista de la locación.
  async function removeVendor(vendor) {
    const { url, key } = getConfig();
    try {
      const locationId = await fetchLocationId();
      const res = await fetch(
        `${url}/rest/v1/vendor_defaults?location_id=eq.${locationId}&vendor=eq.${encodeURIComponent(vendor)}`,
        { method: 'DELETE', headers: { apikey: key, Authorization: `Bearer ${key}` } }
      );
      if (!res.ok) return { ok: false, error: 'Supabase answered ' + res.status + ': ' + (await res.text()).slice(0, 200) };
      return { ok: true };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err) };
    }
  }

  window.BarStockVendorDefaults = {
    active: true,
    saveEmail,
    removeVendor,
    getDefaults,
    getAllDefaults,
    saveDefaults,
    saveDelivery
  };
})();
