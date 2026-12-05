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
  // duplica. Una sesión caducada (o a 30 s de caducar) no se usa: daría
  // "JWT expired" donde hoy funciona; supabase-js la renueva sola.
  //
  // Va justo después de guest.js: el candado del invitado mira la ruta y
  // el método, no la cabecera, y la vuelta pasa también por él.

  const MARGEN_S = 30;
  const _stats = { sesion: 0, llave: 0, vuelta: 0 };

  function config() {
    const c = window.BARSTOCK_CONFIG || {};
    return { url: String(c.SUPABASE_URL || '').replace(/\/+$/, ''), key: String(c.SUPABASE_KEY || '') };
  }

  // La sesión que supabase-js guarda en localStorage (la misma clave que
  // lee guest.js). Sólo el token, y sólo si no ha caducado.
  function token(ahoraMs) {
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
      if (!s || !s.access_token) return null;
      const exp = Number(s.expires_at) || 0;
      const ahora = (ahoraMs == null ? Date.now() : ahoraMs) / 1000;
      if (!exp || exp - MARGEN_S <= ahora) return null;
      return s.access_token;
    } catch (e) { return null; }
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

  // ¿Esta llamada se pasa a la sesión? Devuelve el token o null.
  // Exportada para la prueba: es la regla entera.
  function aplica(entrada, opciones, ahoraMs) {
    if (typeof entrada !== 'string' && !(typeof URL !== 'undefined' && entrada instanceof URL)) return null;
    if (!opciones || !opciones.headers) return null;
    const c = config();
    if (!c.url || !c.key) return null;
    const url = String(entrada);
    if (url.indexOf(c.url + '/rest/v1/') !== 0) return null;
    const auth = leerCabecera(opciones.headers, 'Authorization');
    if (String(auth || '').trim() !== 'Bearer ' + c.key) return null;
    return token(ahoraMs);
  }

  const anterior = window.fetch && window.fetch.bind(window);
  if (anterior) {
    window.fetch = function (entrada, opciones) {
      const t = aplica(entrada, opciones);
      if (!t) {
        if (opciones && opciones.headers && String(entrada).indexOf(config().url + '/rest/v1/') === 0) _stats.llave++;
        return anterior(entrada, opciones);
      }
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
    };
  }

  function stats() { return Object.assign({}, _stats); }

  window.BarStockSesionRest = { aplica, token, stats };
})();
