(() => {
  if (window.BarStockToastHouse) return;
  // ── Los licores de la casa de cada restaurante ───────────────────────
  //
  // Axel, 2026-12-08, lámina "Recipes · three changes", cambio 1, las dos
  // opciones juntas: "si Toast no dice qué licor llevó, es el de la casa".
  // Toast vende la Orange Crush, el Bloody Mary y la Margarita sin decir
  // qué licor va dentro, y la receta decía "Customer's choice" sin botella:
  // 216 tragos en 30 días en Crown que no restaban licor del LIVE.
  //
  //   · Settings › Toast › House spirits (mobile-toast-house.js): una
  //     botella de la casa por TIPO (vodka, tequila, gin…), una vez.
  //   · En la receta, la línea del licor del cliente dice su tipo
  //     ("Tequila") y resta la de la casa de ese tipo; si un trago lleva
  //     otra (la Orange Crush, Triage Blood Orange), se le pone a él solo.
  //
  // El tipo de la línea se guarda en su `label` (que en esa línea sólo
  // decía "Customer's choice"): así no hace falta otra columna en
  // toast_recipe_lines. La botella de la casa, en
  // location_settings.house_spirits (migración 052), como los pours.

  const TIPOS = ['vodka', 'tequila', 'gin', 'rum', 'bourbon', 'whiskey'];
  const NOMBRE = { vodka: 'Vodka', tequila: 'Tequila', gin: 'Gin', rum: 'Rum', bourbon: 'Bourbon', whiskey: 'Whiskey' };

  // El tipo que dice la etiqueta de una línea, o null ("Customer's choice"
  // a secas, de antes, no dice ninguno).
  function tipoDe(etiqueta) {
    const k = String(etiqueta == null ? '' : etiqueta).trim().toLowerCase();
    return TIPOS.includes(k) ? k : null;
  }
  const etiquetaDe = (tipo) => NOMBRE[tipo] || null;

  let _casa = {};             // tipo → producto
  let _cargado = null;
  let _error = '';

  const cfg = () => window.BARSTOCK_CONFIG || {};
  const H = () => ({ apikey: cfg().SUPABASE_KEY, Authorization: 'Bearer ' + cfg().SUPABASE_KEY });
  const locacion = () => window.BarStockInventoryCloud.fetchLocationId();

  // Sólo si Supabase dice que falta ESA columna se nombra la migración;
  // cualquier otro fallo, tal cual.
  function errorDe(status, t) {
    if (/PGRST204|42703/.test(t) && /house_spirits/.test(t)) {
      return new Error('The house_spirits column is not in the database yet: run migration 052. (' + t.slice(0, 160) + ')');
    }
    return new Error('Supabase answered ' + status + ': ' + t.slice(0, 200));
  }

  function cargar(forzar) {
    if (_cargado && !forzar) return _cargado;
    _cargado = (async () => {
      const loc = await locacion();
      const r = await fetch(cfg().SUPABASE_URL + '/rest/v1/location_settings?location_id=eq.' + loc + '&select=house_spirits', { headers: H() });
      const t = await r.text();
      if (!r.ok) { _cargado = null; const e = errorDe(r.status, t); _error = e.message; throw e; }
      let filas = [];
      try { filas = JSON.parse(t) || []; } catch (e) { filas = []; }
      const c = filas[0] && filas[0].house_spirits;
      _casa = {};
      if (c && typeof c === 'object') for (const k of TIPOS) if (c[k]) _casa[k] = String(c[k]);
      _error = '';
      avisar();
      return todas();
    })();
    return _cargado;
  }

  // Pone (o quita, con null) la botella de la casa de un tipo. Primero la
  // nube y luego la memoria. Sólo la columna house_spirits.
  async function guardar(tipo, producto) {
    if (!TIPOS.includes(tipo)) throw new Error('Unknown spirit: ' + tipo);
    const nuevas = Object.assign({}, _casa);
    if (producto) nuevas[tipo] = String(producto); else delete nuevas[tipo];
    const loc = await locacion();
    const r = await fetch(cfg().SUPABASE_URL + '/rest/v1/location_settings?on_conflict=location_id', {
      method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, H()),
      body: JSON.stringify([{ location_id: loc, house_spirits: nuevas, updated_at: new Date().toISOString() }])
    });
    if (!r.ok) throw errorDe(r.status, await r.text());
    _casa = nuevas;
    _cargado = Promise.resolve(todas());
    avisar();
    return true;
  }

  const botellaDe = (tipo) => (tipo && _casa[tipo]) || null;
  const todas = () => Object.assign({}, _casa);
  const error = () => _error;

  const escuchas = new Set();
  function alCambiar(fn) { escuchas.add(fn); return () => escuchas.delete(fn); }
  function avisar() { escuchas.forEach(fn => { try { fn(); } catch (e) {} }); }

  window.BarStockToastHouse = { TIPOS, NOMBRE, tipoDe, etiquetaDe, cargar, guardar, botellaDe, todas, error, alCambiar,
    _reset: () => { _casa = {}; _cargado = null; _error = ''; } };
})();
