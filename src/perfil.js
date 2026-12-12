(() => {
  if (window.BarStockPerfil) return;

  // ── El perfil del restaurante, leído una vez al día ─────────────────
  //
  // Fase 2 del plan de aprendizaje (Axel, 2026-12-12). El servidor calcula
  // cada noche el ritmo de cada proveedor y las compras fuera del ciclo
  // que fueron faltantes (migración 057, lib/perfil-cron.js) y lo deja en
  // `restaurant_profiles`, una fila por locación de pocos KB.
  //
  // Aquí el teléfono lo lee UNA vez al día (día de Nueva York) y lo guarda
  // en localStorage. Todo el día se usa lo guardado; si Supabase no
  // contesta, se queda lo de ayer. Sin la migración 057 (la tabla no
  // existe) no pasa nada: se recuerda que hoy ya se preguntó y no se
  // vuelve a pedir hasta mañana.
  //
  // NADIE lo usa todavía: la sugerencia de cuánto pedir sigue igual. Lo
  // usará la fase 3, después del pedido de Southern del lunes. Mientras,
  // se puede mirar en la consola con BarStockPerfil.guardado().
  //
  // No es Realtime: una lectura REST al día, nada más.

  const LS = 'barstock.perfil.v1';
  const RETRASO_MS = 15000;        // después de abrir, sin estorbar la carga

  const diaNY = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(ms == null ? Date.now() : ms));

  function leerLS() {
    try { const x = JSON.parse(window.localStorage.getItem(LS) || '{}'); return x && typeof x === 'object' ? x : {}; }
    catch (e) { return {}; }
  }
  function guardarLS(x) {
    try { window.localStorage.setItem(LS, JSON.stringify(x)); } catch (e) { /* sin almacén: se pregunta otra vez mañana */ }
  }

  async function locacion() {
    const C = window.BarStockInventoryCloud;
    if (!C || typeof C.fetchLocationId !== 'function') return null;
    try { return await C.fetchLocationId(); } catch (e) { return null; }
  }

  // Lo guardado de una locación (o de la primera que haya), sin pedir nada.
  function guardado(loc) {
    const x = leerLS();
    const e = loc ? x[loc] : x[Object.keys(x)[0]];
    return e && e.perfil ? Object.assign({ calculado: e.calculado || null, leido: e.dia || null }, e.perfil) : null;
  }

  let enVuelo = null;
  // Lee el perfil si hoy no se ha leído; si sí, da lo guardado.
  // opts.forzar: pedirlo aunque ya se haya leído hoy (consola).
  function cargar(opts) {
    if (enVuelo) return enVuelo;
    enVuelo = (async () => {
      const o = opts || {};
      const loc = o.loc || await locacion();
      if (!loc) return null;
      const hoy = diaNY(o.ahora);
      const todo = leerLS();
      const e = todo[loc];
      if (e && e.dia === hoy && !o.forzar) return guardado(loc);

      const c = window.BARSTOCK_CONFIG || {};
      if (!c.SUPABASE_URL || !c.SUPABASE_KEY) return guardado(loc);
      let r;
      try {
        r = await fetch(c.SUPABASE_URL + '/rest/v1/restaurant_profiles?location_id=eq.' + encodeURIComponent(loc) + '&select=profile,computed_at',
          { headers: { apikey: c.SUPABASE_KEY, Authorization: 'Bearer ' + c.SUPABASE_KEY } });
      } catch (err) { return guardado(loc); }          // sin red: lo de ayer
      if (!r.ok) {
        // Sin la migración 057 la tabla no existe: hoy ya no se pregunta más.
        if (r.status === 404) { todo[loc] = Object.assign({}, e || {}, { dia: hoy }); guardarLS(todo); }
        return guardado(loc);
      }
      let filas = null;
      try { filas = await r.json(); } catch (err) { return guardado(loc); }
      const f = Array.isArray(filas) ? filas[0] : null;
      todo[loc] = f && f.profile
        ? { dia: hoy, calculado: f.computed_at || null, perfil: f.profile }
        : Object.assign({}, e || {}, { dia: hoy });   // aún sin calcular: se queda lo que había
      guardarLS(todo);
      return guardado(loc);
    })().finally(() => { enVuelo = null; });
    return enVuelo;
  }

  function olvidar() {
    try { window.localStorage.removeItem(LS); } catch (e) { /* nada */ }
  }

  // Una vez, un rato después de abrir la app.
  function arrancar() {
    setTimeout(() => { cargar().catch(() => {}); }, RETRASO_MS);
  }
  if (document.readyState === 'complete') arrancar();
  else window.addEventListener('load', arrancar, { once: true });

  window.BarStockPerfil = { cargar, guardado, olvidar, diaNY, LS };
})();
