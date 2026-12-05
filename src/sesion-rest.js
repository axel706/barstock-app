(() => {
  if (window.BarStockSesionRest) return;
  // ── Que la base sepa quién pregunta (Fase 0, paso 1) ──────────────────
  //
  // ~40 módulos le hablan a PostgREST con fetch y mandan la llave pública
  // como `Authorization: Bearer <llave>`. Para la base, esas peticiones
  // son anónimas: auth.uid() es NULL. Mientras las políticas sean
  // `using (true)` (o no haya RLS) da igual, pero cualquier regla de
  // "sólo tus locaciones" las dejaría sin leer ni escribir nada. Ir módulo
  // por módulo dejaría siempre uno sin cambiar (ver el porqué del candado
  // en guest.js), así que se hace aquí, una vez, para todas: si la
  // petición va a /rest/v1/ de NUESTRO Supabase con la llave pública y hay
  // una sesión vigente, sale con la sesión. supabase-js ya manda la sesión
  // por su cuenta y no se toca. La llave pública (`apikey`) sigue yendo:
  // PostgREST la pide siempre.
  //
  // Hoy no cambia nada de lo que se ve ni de lo que la base deja hacer:
  // ninguna política del repo es sólo para `anon`. Por si alguna hecha a
  // mano en el panel lo fuera, la red: si la base NIEGA la petición con
  // la sesión (401 o 403), se repite una vez como antes, con la llave, y
  // se apunta (`stats().vuelta`). Negada no escribió nada: repetirla no
  // duplica. Una sesión caducada (o a 30 s de caducar) no se manda tal
  // cual: daría "JWT expired". Se espera a que supabase-js la renueve
  // (más abajo, `renovar`, y por qué no basta con la llave).
  //
  // Va justo después de guest.js: el candado del invitado mira la ruta y
  // el método, no la cabecera, y la vuelta pasa también por él.

  const MARGEN_S = 30;
  const _stats = { sesion: 0, llave: 0, vuelta: 0, renovada: 0, sinRenovar: 0 };

  function config() {
    const c = window.BARSTOCK_CONFIG || {};
    return { url: String(c.SUPABASE_URL || '').replace(/\/+$/, ''), key: String(c.SUPABASE_KEY || '') };
  }

  // La sesión que supabase-js guarda en localStorage (la misma clave que
  // lee guest.js), tal cual: con su token y su caducidad.
  function guardada() {
    let crudo = null;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (/^sb-.+-auth-token$/.test(k)) { crudo = localStorage.getItem(k); break; }
      }
    } catch (e) { return null; }
    if (!crudo) return null;
    try {
      const s0 = JSON.parse(crudo);
      const s = (s0 && s0.currentSession) || s0;
      return s && s.access_token ? s : null;
    } catch (e) { return null; }
  }
  function vigente(s, ahoraMs) {
    const exp = Number(s && s.expires_at) || 0;
    const ahora = (ahoraMs == null ? Date.now() : ahoraMs) / 1000;
    return !!exp && exp - MARGEN_S > ahora;
  }
  // Sólo el token, y sólo si no ha caducado.
  function token(ahoraMs) {
    const s = guardada();
    return s && vigente(s, ahoraMs) ? s.access_token : null;
  }
  // ── Una sesión caducada se renueva, no se cambia por la llave ───────
  //
  // Al volver a la app instalada tras horas cerrada, la sesión guardada
  // ya caducó y supabase-js todavía no la ha renovado (sus relojes se
  // paran con la app escondida), pero varios módulos piden datos en ese
  // mismo instante. Hasta aquí esas peticiones salían con la llave
  // pública, y con RLS la base no avisa: una lectura negada vuelve VACÍA
  // y una escritura negada dice "OK" sin escribir (el ciclo que no se
  // abre al cerrar el conteo, la orden "CT-null"). La vuelta del 401/403
  // de abajo no lo cubre: nada de eso es un 401 ni un 403. Así que, si hay
  // una sesión guardada con su `refresh_token`, se espera a que
  // supabase-js la renueve (`getSession` lo hace si caducó) y se usa la
  // nueva. Una sola renovación para todas las que lleguen a la vez, con
  // un tope de ESPERA_MS; si no sale, la petición se va con la llave como
  // antes, y durante PAUSA_MS no se vuelve a esperar (sin sesión válida,
  // cada petición esperaría el tope).
  const ESPERA_MS = 8000, PAUSA_MS = 30000;
  let _renovando = null, _fallo = 0;
  function renovable() {
    const s = guardada();
    return !!(s && s.refresh_token);
  }
  function renovar() {
    if (_renovando) return _renovando;
    if (_fallo && Date.now() - _fallo < PAUSA_MS) return Promise.resolve(null);
    const S = window.BarStockSupabase;
    if (!S || !S.getClient) return Promise.resolve(null);
    let cliente;
    try { cliente = S.getClient(); } catch (e) { return Promise.resolve(null); }
    if (!cliente || !cliente.auth || !cliente.auth.getSession) return Promise.resolve(null);
    const tope = new Promise(res => setTimeout(() => res(null), ESPERA_MS));
    const pide = Promise.resolve().then(() => cliente.auth.getSession()).then(r => {
      const s = r && r.data && r.data.session;
      return s && s.access_token && vigente(s) ? s.access_token : null;
    }, () => null);
    _renovando = Promise.race([pide, tope]).then(t => {
      _renovando = null;
      if (t) { _fallo = 0; _stats.renovada++; } else { _fallo = Date.now(); _stats.sinRenovar++; }
      return t;
    });
    return _renovando;
  }
  function leerCabecera(h, nombre) {
    if (!h) return null;
    if (typeof Headers !== 'undefined' && h instanceof Headers) return h.get(nombre);
    if (Array.isArray(h)) { const p = h.find(x => String(x[0]).toLowerCase() === nombre.toLowerCase()); return p ? p[1] : null; }
    for (const k of Object.keys(h)) if (k.toLowerCase() === nombre.toLowerCase()) return h[k];
    return null;
  }

  // Unas opciones nuevas con otra Authorization (las de quien llama no se
  // tocan: algunos módulos reutilizan su objeto de cabeceras).
  function conAuth(opciones, valor) {
    const h = new Headers(opciones.headers);
    h.set('Authorization', valor);
    return Object.assign({}, opciones, { headers: h });
  }

  // ¿Esta llamada va a /rest/v1/ de NUESTRO Supabase con la llave
  // pública? Es la regla entera de a qué peticiones se les pone la sesión.
  function esDeLlave(entrada, opciones) {
    if (typeof entrada !== 'string' && !(typeof URL !== 'undefined' && entrada instanceof URL)) return false;
    if (!opciones || !opciones.headers) return false;
    const c = config();
    if (!c.url || !c.key) return false;
    if (String(entrada).indexOf(c.url + '/rest/v1/') !== 0) return false;
    const auth = leerCabecera(opciones.headers, 'Authorization');
    return String(auth || '').trim() === 'Bearer ' + c.key;
  }
  // Exportada para la prueba: el token vigente que llevaría, o null.
  function aplica(entrada, opciones, ahoraMs) {
    return esDeLlave(entrada, opciones) ? token(ahoraMs) : null;
  }
  const anterior = window.fetch && window.fetch.bind(window);
  function conSesion(entrada, opciones, t) {
    _stats.sesion++;
    return anterior(entrada, conAuth(opciones, 'Bearer ' + t)).then(r => {
      if (r.status !== 401 && r.status !== 403) return r;
      // El 403 del candado del invitado es suyo, no de la base: repetirla
      // lo negaría igual.
      const G = window.BarStockGuest;
      if (G && G.activo && G.activo()) return r;
      _stats.vuelta++;
      try { console.warn('[sesion-rest] denied with the session (' + r.status + '), retried with the public key:', String(entrada).split('?')[0]); } catch (e) {}
      return anterior(entrada, opciones);
    });
  }
  function conLlave(entrada, opciones) {
    _stats.llave++;
    return anterior(entrada, opciones);
  }
  if (anterior) {
    window.fetch = function (entrada, opciones) {
      if (!esDeLlave(entrada, opciones)) return anterior(entrada, opciones);
      const t = token();
      if (t) return conSesion(entrada, opciones, t);
      if (!renovable()) return conLlave(entrada, opciones);
      return renovar().then(n => n ? conSesion(entrada, opciones, n) : conLlave(entrada, opciones));
    };
  }
  function stats() { return Object.assign({}, _stats); }

  window.BarStockSesionRest = { aplica, token, stats, renovar };
})();
