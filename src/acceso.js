(() => {
  if (window.BarStockAcceso) return;

  // ── Quién abre BarStock, HouStock o los dos, en cada locación ────────
  //
  // Axel, 2027-01-01: "si más adelante le quiero dar acceso a BarStock
  // debería poder, o darle acceso a HouStock a alguien que actualmente ya
  // tiene acceso a BarStock"; eligió la lámina 1 de "Cuentas de HouStock"
  // (una fila por locación, dos switches en People) y añadió: "con acceso
  // sólo a HouStock no ven las ventas del bar al cambiar de locación, sólo
  // locaciones, como en bartender mode más o menos".
  //
  // Se guarda en `user_location_sides` (migración 077), una fila por
  // persona y locación, aparte de user_location_access: así ni el People
  // de una versión vieja, que borra y vuelve a poner las filas de acceso
  // de una persona, se lleva lo elegido. Sin fila, o sin la tabla, todo es
  // como antes: BarStock sí, y HouStock para quien no sea el bartender
  // invitado (lado.js). Escribirla, sólo el servidor (api/admin.js).
  //
  // ── Por qué un candado en fetch ─────────────────────────────────────
  //
  // Lo mismo que guest.js: ochenta módulos del bar arrancan solos y piden
  // inventario, ventas y órdenes. Esconder sus pantallas dejaría los
  // números en el teléfono. Aquí, donde la persona no tiene BarStock, lo
  // del bar ni se pide: una lectura contesta vacía y una escritura, que no.
  // Se mira de QUÉ locación habla cada petición, no sólo en cuál se está:
  // desde The Crown con BarStock, la pantalla de locaciones pide también
  // las ventas de las demás.
  //
  // Y lo que esto NO es: un candado de verdad para el bar. Las tablas del
  // bar todavía no miran quién lee (Fase 0). Sí lo son las de HouStock
  // (077) y lo que pasa por lib/integracion.js y api/backup.js.

  const CLAVE = 'bs_acceso';
  const G = () => window.BarStockGuest;
  const yo = () => (G() && G().id ? G().id() : null);
  const activa = () => {
    try { return localStorage.getItem('barstock.activeLocationName') || (window.BARSTOCK_CONFIG || {}).LOCATION_NAME || ''; }
    catch (e) { return (window.BARSTOCK_CONFIG || {}).LOCATION_NAME || ''; }
  };

  // Lo último que dijo la base, guardado con el id de la persona: se sabe
  // antes de pintar nada, y otra que entre en este teléfono no lo hereda.
  let _crudo, _leido = null;
  function copia() {
    let c = null;
    try { c = localStorage.getItem(CLAVE); } catch (e) {}
    if (c !== _crudo) {
      _crudo = c;
      try { _leido = JSON.parse(c || 'null'); } catch (e) { _leido = null; }
      if (!_leido || !Array.isArray(_leido.l)) _leido = null;
    }
    return _leido && _leido.u && _leido.u === yo() ? _leido : null;
  }
  const TODO = { bar: true, house: null };
  const filaDe = (loc) => { const c = copia(); return (c && c.l.find(x => x.n === loc || x.id === loc)) || null; };
  // { bar, house } de una locación, por nombre o por id. `house` en null:
  // nadie lo ha dicho, como antes.
  function de(loc) {
    const f = filaDe(loc || activa());
    return f ? { bar: f.b !== false, house: f.h == null ? null : f.h === true } : TODO;
  }
  const sinBar = (loc) => de(loc).bar === false;
  // Aquí sólo tiene HouStock.
  const solo = () => sinBar(activa());
  // ¿Sólo HouStock en todas las que tiene? null: no se sabe (nadie ha
  // entrado, o no tiene ninguna). Es lo que decide el icono.
  const soloEnTodas = () => { const c = copia(); return c && c.l.length ? c.l.every(x => x.b === false) : null; };
  // ¿Tiene HouStock en esa locación, si está encendido allí?
  function casa(loc) {
    const h = de(loc).house;
    return h == null ? !(G() && G().activo && G().activo()) : h;
  }
  // Para la pantalla de entrada (index.html): ¿se va a abrir en HouStock?
  // null: lo dicen el último lado y el switch de la locación.
  const abreCasa = (loc) => (sinBar(loc) ? true : casa(loc) ? null : false);

  // ── Guardar lo que dice la base ──────────────────────────────────────
  //
  // Lo llama location-access.js cada vez que lee las locaciones: al entrar
  // y en cada arranque. Si cambió con qué se abrió la app, se recarga una
  // vez: las pantallas y lo ya leído son de lo de antes.
  const _oyentes = new Set();
  // Con sesión al cargar la página, lo que hay en pantalla ya es de alguien.
  const _arranco = !!yo();
  const alCambiar = (fn) => { _oyentes.add(fn); return () => _oyentes.delete(fn); };
  function guardar(userId, locs) {
    const eraSolo = solo();
    const nueva = JSON.stringify({ u: userId, l: locs.map(l => ({ id: l.locationId, n: l.name, b: l.bar !== false, h: l.house == null ? null : !!l.house, t: l.toastRestaurantGuid ? String(l.toastRestaurantGuid).trim().toLowerCase() : undefined })) });
    if (nueva === _crudo) return;
    try { localStorage.setItem(CLAVE, nueva); } catch (e) { return; }
    // Al entrar no: el login recarga él mismo.
    if (_arranco && solo() !== eraSolo) {
      // Una vez por cambio: si este teléfono no guarda nada, no en bucle.
      let ya = false;
      try { ya = sessionStorage.getItem(CLAVE) === nueva; sessionStorage.setItem(CLAVE, nueva); } catch (e) { ya = true; }
      if (!ya) { try { window.location.reload(); } catch (e) {} return; }
    }
    _oyentes.forEach(f => { try { f(); } catch (e) { console.warn('[acceso]', e); } });
  }

  // ── El candado ───────────────────────────────────────────────────────

  // Lo que no es del bar: HouStock, la cuenta, la locación y los avisos de
  // la app. Lo que no esté aquí es del bar: un módulo nuevo nace cerrado.
  const LIBRES = /^(groceries_\w+|house_\w+|user_location_access|user_location_sides|locations|location_settings|sender_profile|app_config|app_logs|roles|signup_requests|push_subscriptions)$/;
  const API_LIBRE = /^(admin|log|notify|send-order)$/;

  function json(c) {
    if (typeof c !== 'string') return null;
    try { return JSON.parse(c); } catch (e) { return null; }
  }
  // De qué locaciones habla una petición, si lo dice. `raro`: lo dice de un
  // modo que no es "ésta" o "una de éstas" (un neq, por ejemplo, son todas
  // las demás).
  const CLAVES = /^(location_id|location_name|from_location|to_location)$/;
  function locacionesDe(u, cuerpo, api) {
    const out = [];
    let raro = false;
    const mirar = (v) => {
      const m = /^(eq|in)\.(.*)$/.exec(v);
      if (!m) { raro = true; return; }
      (m[1] === 'eq' ? [m[2]] : m[2].replace(/^\(|\)$/g, '').split(',')).forEach(x => out.push(x.replace(/^"|"$/g, '')));
    };
    for (const [k, v] of u.searchParams) {
      if (CLAVES.test(k)) mirar(v);
      else if (/^(or|and|not\.or|not\.and)$/.test(k)) {
        for (const m of v.matchAll(/(?:^|[(,])(?:location_id|location_name|from_location|to_location)\.((?:eq\.(?:"[^"]*"|[^,()]*))|in\.\([^)]*\)|[a-z]+)/g)) mirar(m[1]);
      }
    }
    const b = json(cuerpo);
    (Array.isArray(b) ? b : b ? [b, b.params] : []).forEach(x => {
      if (!x || typeof x !== 'object') return;
      // `location_id` en lo que va a /api/ es el número de TripleSeat: ése lo
      // resuelve el servidor (lib/integracion.js).
      ['location_id', 'locationId', 'p_location_id', 'locationName', 'location_name', 'p_location', 'p_location_name'].forEach(k => {
        if (api && k === 'location_id') return;
        if (typeof x[k] === 'string' && x[k]) out.push(x[k]);
      });
    });
    return { ls: out, raro };
  }
  // ¿Tiene el bar en ésa? Sólo lo que se sabe que sí: una que no está en su
  // lista no es un sí.
  const conBar = (c, loc) => c.l.some(x => x.b !== false && (x.id === loc || x.n === loc));
  function permitido(url, metodo, cuerpo) {
    const c = copia();
    if (!c || !c.l.some(x => x.b === false)) return true;
    let u;
    try { u = new URL(url, location.href); } catch (e) { return true; }
    const r = /^\/rest\/v1\/(?:(rpc)\/)?([a-z0-9_]+)/i.exec(u.pathname), a = /^\/api\/([a-z-]+)/.exec(u.pathname);
    if (!r && !a) return true;                                   // la sesión, los archivos, otros sitios
    if (r && !r[1] && LIBRES.test(r[2])) return true;
    if (a && API_LIBRE.test(a[1])) return true;
    // Los avisos al teléfono: el servidor sólo enseña las que tienen bar.
    const b = json(cuerpo) || {};
    if (a && a[1] === 'integrations' && (u.searchParams.get('provider') === 'push' || b.provider === 'push')) return true;
    const { ls, raro } = locacionesDe(u, cuerpo, !!a);
    if (raro) return false;
    // El restaurante de Toast es lo que escoge los datos: si es el de una
    // suya se sabe aquí; si no está en su lista, no.
    const g = b.params && b.params.restaurante;
    if (g && b.action !== 'vincular' && !c.l.some(x => x.b !== false && x.t && x.t === String(g).trim().toLowerCase())) return false;
    return ls.length ? ls.every(x => conBar(c, x)) : !solo();
  }
  function negar(url, metodo, cabeceras) {
    const m = String(metodo || 'GET').toUpperCase(), rest = /\/rest\/v1\//.test(url), rpc = /\/rest\/v1\/rpc\//.test(url);
    const res = (c, estado, h) => new Response(m === 'HEAD' ? null : JSON.stringify(c), { status: estado, headers: Object.assign({ 'Content-Type': 'application/json' }, h) });
    if (rest && (m === 'GET' || m === 'HEAD' || rpc)) {
      let acepta = '';
      try { acepta = String(new Headers(cabeceras || {}).get('accept') || ''); } catch (e) {}
      if (/pgrst\.object/.test(acepta)) return res({ code: 'PGRST116', message: 'The result contains 0 rows', details: null, hint: null }, 406);
      return res([], 200, { 'Content-Range': '*/0' });
    }
    return res({ ok: false, code: 'house', message: 'Your account opens HouStock here, not BarStock.', error: 'Your account opens HouStock here, not BarStock.' }, rest ? 403 : 200);
  }
  const original = window.fetch && window.fetch.bind(window);
  if (original) {
    window.fetch = function (entrada, op) {
      const esReq = typeof Request !== 'undefined' && entrada instanceof Request;
      const url = esReq ? entrada.url : String(entrada);
      const metodo = (op && op.method) || (esReq ? entrada.method : 'GET');
      if (permitido(url, metodo, op && op.body)) return original(entrada, op);
      return Promise.resolve(negar(url, metodo, (op && op.headers) || (esReq ? entrada.headers : null)));
    };
  }

  // Los avisos en vivo del bar van por otro camino (un websocket, no
  // fetch). Donde sólo hay HouStock, el cliente da un canal que no conecta.
  function sinCanales(cliente) {
    if (!cliente || !solo()) return cliente;
    cliente.channel = () => {
      const c = { on: () => c, subscribe: () => c, unsubscribe: () => Promise.resolve('ok'), track: () => Promise.resolve('ok'), untrack: () => Promise.resolve('ok'), send: () => Promise.resolve('ok') };
      return c;
    };
    return cliente;
  }

  const marcar = () => { try { document.documentElement.classList.toggle('bs-solo-casa', solo()); } catch (e) {} };
  marcar();
  alCambiar(marcar);

  window.BarStockAcceso = { de, sinBar, solo, soloEnTodas, casa, abreCasa, guardar, alCambiar, permitido, sinCanales };
})();
