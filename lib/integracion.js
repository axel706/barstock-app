const { createClient } = require('@supabase/supabase-js');
// Los permisos de cada persona: el mismo archivo que usa la app.
const P = require('../src/permisos.js');
// Qué locación de TripleSeat es cada una: la misma lista que la app.
const Paquetes = require('../src/bar-packages.js');

// ── Lo que comparten las integraciones ───────────────────────────────
//
// Toast fue la primera y llevaba estas piezas dentro (lib/toast.js).
// TripleSeat necesita exactamente las mismas, y copiarlas era empezar
// dos versiones que un día dicen cosas distintas: una que sigue
// comprobando la sesión y otra que no, un límite de tiempo en una y no
// en otra.
//
// La SESIÓN no se comprueba aquí dentro de cada integración: la
// comprueba api/integrations.js una sola vez, antes de repartir. Así una
// integración nueva no puede olvidarse de hacerlo.

// Hobby corta las funciones a los 10 s. Cada petición lleva su propio
// tope para que una que se cuelga no se lleve la respuesta entera.
const TIMEOUT_MS = 7000;
const LIMITE_CRUDO = 20000;     // caracteres de una muestra en crudo

// Muchas APIs dicen cuántas páginas hay en las cabeceras y no en el
// cuerpo. Sólo éstas salen de la función: una lista blanca, porque las
// demás pueden llevar cookies o identificadores de sesión del servicio.
const CABECERAS_PAGINACION = ['link', 'x-total', 'x-total-count', 'x-total-pages',
  'x-page', 'x-per-page', 'x-next-page'];

// ── Dónde esta persona no tiene BarStock (migración 077) ─────────────
//
// Quien sólo tiene HouStock en una locación no recibe de aquí nada del bar
// de esa locación: ni Toast, ni TripleSeat, ni MarginEdge, ni respaldos. La
// app ya no lo pide (src/acceso.js); esto lo niega aunque se pida.
//
// SI LA TABLA NO CONTESTA (un corte, no que falte): a quien no tiene límite
// no se le cierra nada por eso. El límite va también en su app_metadata
// (`sin_bar`, los ids), que escribe api/admin.js al guardarlo y que sólo el
// servidor puede escribir; llega con la sesión que ya se comprobó. Así un
// fallo de la tabla no deja a nadie sin BarStock ni se lo abre a quien no lo
// tiene, sin adivinar en ninguno de los dos casos.
const SIN_BAR = 'Your account opens HouStock there, not BarStock.';
const NO_SE_SABE = 'Your account opens BarStock only in some locations, and this request does not say which one. Ask the owner if you need it.';
// Que NO EXISTE la tabla, y nada más. "schema cache" a secas no: PGRST002
// ("could not query the database for the schema cache") es Supabase fallando
// un momento, y a quien tiene un límite se lo quitaba.
const faltaLados = (e) => /^(42P01|PGRST205)$/.test(String((e && e.code) || '')) || /Could not find the table/.test(String((e && e.message) || ''));
const marcados = (user) => { const l = ((user && user.app_metadata) || {}).sin_bar; return Array.isArray(l) ? l.map(String) : []; };
async function sinBar(supabase, user) {
  let r;
  try { r = await supabase.from('user_location_sides').select('location_id, bar').eq('user_id', user.id); }
  catch (e) { r = { error: e }; }
  if (r.error) {
    if (faltaLados(r.error)) return [];
    console.error('[lados] no se pudo leer user_location_sides, vale lo apuntado en la cuenta:', r.error.message || r.error);
    return marcados(user);
  }
  return (r.data || []).filter(f => f && f.bar === false).map(f => String(f.location_id));
}

// ── De qué locación son los datos que se piden ───────────────────────
//
// A quien tiene algún límite no le basta decir un locationId: los datos los
// escoge OTRO campo (el restaurante de Toast, la unidad de MarginEdge, la
// locación de TripleSeat), y con un locationId inventado salían los de una
// locación en la que no tiene el bar (revisión del 2027-01-02). Cada campo
// que viene tiene que ser el de una locación en la que SÍ lo tiene, y el que
// escoge los datos tiene que venir. Lo que no se puede resolver, no.
//
// que: { de: 'toast' | 'tripleseat' | 'marginedge' | 'report' | 'backup',
//        action, params }. Devuelve el porqué, o null si puede.
async function negarSinBar(supabase, user, que) {
  const filas = await sinBar(supabase, user);
  if (!filas.length) return null;
  const { data, error } = await supabase.from('user_location_access').select('location_id').eq('user_id', user.id);
  if (error) throw new Error('Could not check your access: ' + (error.message || error));
  // Una fila de una locación que ya no tiene (se la quitó un People que no
  // conoce la tabla) no es un límite: no le quita nada de las que tiene.
  const suyas = (data || []).map(f => String(f.location_id)), fuera = filas.filter(id => suyas.indexOf(id) >= 0);
  // Con límites y sin ninguna locación, no: People borra sus filas y pone las
  // nuevas, y en ese hueco (o si lo segundo falla) parecía no tener ninguno.
  if (!suyas.length) return SIN_BAR;
  if (!fuera.length) return null;
  const con = suyas.filter(id => fuera.indexOf(id) < 0);
  if (!con.length) return SIN_BAR;

  const { de, action } = que, p = (que.params && typeof que.params === 'object') ? que.params : {};
  const hay = (v) => v !== undefined && v !== null && v !== '';
  // Un texto o un número, nunca una lista: cada servicio la leería a su modo.
  const suyo = (v, lista) => /^(string|number)$/.test(typeof v) && lista.indexOf(String(v).trim().toLowerCase()) >= 0;
  const enlazar = action === 'vincular' ? 'Only someone with BarStock in every location can link one. Ask the owner.' : SIN_BAR;
  const bajo = (l) => l.filter(hay).map(x => String(x).trim().toLowerCase());
  const leer = async (tabla, cols, campo) => {
    const r = await supabase.from(tabla).select(cols).in(campo, con);
    if (r.error) throw new Error('Could not check your access: ' + (r.error.message || r.error));
    return r.data || [];
  };
  if (hay(p.locationId) && !suyo(p.locationId, bajo(con))) return SIN_BAR;
  if (de === 'backup') return hay(p.locationId) ? null : NO_SE_SABE;
  if (action === 'ping') return null;

  if (de === 'toast') {
    // sync sólo mira el locationId. Lo demás, `restaurante`, y sin él el de
    // Vercel. vincular lleva los dos.
    if (action === 'sync') return hay(p.locationId) ? null : NO_SE_SABE;
    const guids = bajo((await leer('locations', 'id, toast_restaurant_guid', 'id')).map(l => l.toast_restaurant_guid));
    const g = hay(p.restaurante) ? p.restaurante : String(process.env.TOAST_RESTAURANT_GUID || '');
    return suyo(g, guids) ? null : hay(p.restaurante) ? enlazar : NO_SE_SABE;
  }
  if (de === 'marginedge') {
    // La lista de restaurantes de la clave: nombres, ningún dato de uno.
    if (action === 'units' && !hay(p.restaurantUnitId)) return null;
    if (!hay(p.restaurantUnitId)) return NO_SE_SABE;
    const u = bajo((await leer('location_settings', 'location_id, marginedge_unit_id', 'location_id')).map(l => l.marginedge_unit_id));
    return suyo(p.restaurantUnitId, u) ? null : enlazar;
  }
  if (de === 'tripleseat') {
    // Refresh: la carga de todas, que contesta cuántos leyó y no cuáles.
    if (action === 'refrescar') return null;
    // Lo demás de TripleSeat trae los eventos de todas: sólo `eventos`
    // filtra por su locación.
    if (action !== 'eventos') return NO_SE_SABE;
    const ts = bajo((await leer('locations', 'id, name', 'id')).map(l => Paquetes.locacionDe(l.name)));
    return suyo(p.location_id, ts) ? null : SIN_BAR;
  }
  if (de === 'report') {
    // El correo se arma con los números que manda la app; la locación dice
    // a qué lista va.
    const d = (p.datos && typeof p.datos === 'object') ? p.datos : {};
    return suyo(d.local, bajo((await leer('locations', 'id, name', 'id')).map(l => l.name))) ? null : NO_SE_SABE;
  }
  // Una integración nueva nace cerrada para quien tiene un límite.
  return NO_SE_SABE;
}

// ¿Viene de una sesión válida de la app? Devuelve null si sí, o el
// código y el mensaje con que hay que contestar si no.
async function sesion(req) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  if (!token) return { code: 401, error: 'Missing token' };
  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  const { data: userData, error: userError } = await supabase.auth.getUser(token);
  if (userError || !userData?.user) return { code: 401, error: 'Invalid session' };
  // Quién es, para lo que sólo puede hacerse a nombre de quien llama: el
  // correo de la mañana se manda a SU correo y a ningún otro.
  req.usuario = userData.user;
  // Lo que escribe en la base (sync de Toast) o manda un correo (send) se
  // niega AQUÍ, en el servidor, no sólo en el navegador, según los
  // permisos de quien llama (src/permisos.js, roles 2026-11-13). Vienen
  // de app_metadata, que sólo puede poner el servidor (api/admin.js).
  //   · sync: hace falta "Sync Toast and MarginEdge".
  //   · send: se niega a quien va bajo el candado (sólo recetas y avisar
  //     de lo que se acaba: el bartender), que es lo que se negaba antes
  //     de los roles.
  // Un usuario de correo sin rol lo puede todo, como hasta hoy.
  const perms = P.deUsuario(userData.user);
  const accion = req.body && req.body.action;
  if (accion === 'sync' && perms.indexOf('sincronizar') < 0) {
    return { code: 403, error: 'Your role can’t sync Toast.' };
  }
  // Enlazar el restaurante de Toast cambia la locación: sólo con
  // "Location settings", como el asistente que lo ofrece.
  if (accion === 'vincular' && perms.indexOf('ajustes_locacion') < 0) {
    return { code: 403, error: 'Your role can’t change the location’s connections.' };
  }
  if (accion === 'send' && P.bajoCandado(perms)) {
    return { code: 403, error: 'Your role can only edit recipes.' };
  }
  // Lo que escribe para UNA locación (sync y vincular) sólo en una a la
  // que quien llama tiene acceso (user_location_access, donde está
  // también Axel). Sync all de la pantalla de locaciones (2026-12-02)
  // manda varias a la vez, y el navegador puede mandar cualquier id:
  // hasta hoy bastaba el permiso del rol, y con él se cargaban las
  // ventas de una locación ajena. Un id mal escrito sigue hasta la
  // acción, que contesta "Location id missing or malformed" como antes.
  // La carga de la madrugada no pasa por aquí (CRON_SECRET).
  // Los avisos al teléfono (provider=push) filtran ellos las suyas.
  const proveedor = String((req.query && req.query.provider) || (req.body && req.body.provider) || '').toLowerCase();
  if (proveedor !== 'push') {
    try {
      const no = await negarSinBar(supabase, userData.user, { de: proveedor, action: accion, params: req.body && req.body.params });
      if (no) return { code: 403, error: no };
    } catch (e) { return { code: 500, error: e.message }; }
  }
  if (accion === 'sync' || accion === 'vincular') {
    const loc = String(((req.body && req.body.params) || {}).locationId || '');
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(loc)) {
      const { data, error } = await supabase.from('user_location_access')
        .select('location_id').eq('user_id', userData.user.id).eq('location_id', loc).limit(1);
      // Si no se puede leer, no se adivina que sí: se dice lo que pasó.
      if (error) return { code: 500, error: 'Could not check your access to that location: ' + (error.message || error) };
      if (!data || !data.length) return { code: 403, error: 'You don’t have access to that location.' };
    }
  }
  return null;
}

// fetch con tope de tiempo. Nunca lanza: devuelve lo que pasó, para que
// quien llama lo cuente tal cual. `quien` es el nombre del servicio para
// el mensaje de "no contestó".
// `opciones.limiteMs`: otro tope para una que se sabe lenta (el cálculo de
// Trends en Supabase, unos segundos por locación). No llega a fetch.
async function pedir(url, opciones, quien) {
  const { limiteMs, ...resto } = opciones || {};
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), limiteMs || TIMEOUT_MS);
  try {
    const r = await fetch(url, Object.assign({}, resto, { signal: ctl.signal }));
    const texto = await r.text();
    let cuerpo = null;
    try { cuerpo = JSON.parse(texto); } catch (e) { /* se devuelve el texto */ }
    const cabeceras = {};
    if (r.headers && typeof r.headers.get === 'function') {
      for (const k of CABECERAS_PAGINACION) {
        const v = r.headers.get(k);
        if (v !== null && v !== undefined) cabeceras[k] = v;
      }
    }
    return { ok: r.ok, status: r.status, cuerpo, texto, cabeceras };
  } catch (e) {
    const msg = e && e.name === 'AbortError'
      ? (quien || 'El servicio') + ' no contestó en ' + (TIMEOUT_MS / 1000) + ' s.'
      : String((e && e.message) || e);
    return { ok: false, status: 0, cuerpo: null, texto: msg, cabeceras: {} };
  } finally {
    clearTimeout(t);
  }
}

const recortar = (x) => {
  const s = typeof x === 'string' ? x : JSON.stringify(x);
  return s && s.length > LIMITE_CRUDO ? s.slice(0, LIMITE_CRUDO) + '… (recortado)' : s;
};

// ── Lo que se puede decir de una credencial sin enseñarla ────────────
//
// Un servicio contesta lo mismo, "Unauthorized", a un id mal copiado, a
// un secreto viejo o a los dos cruzados. Aquí se dice cuánto mide cada
// valor y si llevaba espacios o saltos de línea: así se ve un pegado
// roto o un cruce (el secreto suele ser más largo que el id) sin que el
// valor salga nunca de la función.
function revisar(nombre) {
  const crudo = String(process.env[nombre] || '');
  return {
    largo: crudo.trim().length,
    espaciosAlrededor: crudo !== crudo.trim(),
    espaciosDentro: /\s/.test(crudo.trim())
  };
}

// Las credenciales se copian de páginas web y un espacio de más basta
// para un 401. Se limpian siempre; `revisar` sigue diciendo si los había.
const valor = (nombre) => String(process.env[nombre] || '').trim();

// "Falta la credencial" tiene varias causas: el nombre no coincide, se
// guardó en otro entorno, o después del último despliegue. Se dice cuál
// falta y qué hay parecido. Nombres, nunca valores.
function faltan(nombres, parecido) {
  const f = nombres.filter(k => !valor(k));
  if (!f.length) return null;
  return {
    ok: false,
    error: 'Esta función no ve ' + f.join(', ') + ' en este despliegue.',
    diagnostico: {
      variablesParecidas: Object.keys(process.env).filter(k => parecido.test(k)),
      entorno: process.env.VERCEL_ENV || 'desconocido'
    }
  };
}

// ── ¿Lo llama Vercel? ────────────────────────────────────────────────
// Las tareas diarias (la carga de Toast, el correo de la mañana) no
// tienen sesión de la app: las llama Vercel con `Authorization: Bearer
// <CRON_SECRET>`. Sin la variable NO se abre: se dice que falta, que es
// lo que pasó. Devuelve null si pasa, o el código y el mensaje.
function cronAutorizado(req, que) {
  const secreto = valor('CRON_SECRET');
  if (!secreto) return { code: 500, error: 'CRON_SECRET is not set in this deployment, so ' + que + ' does not run.' };
  if (String((req.headers && req.headers.authorization) || '') !== 'Bearer ' + secreto) return { code: 401, error: 'Unauthorized' };
  return null;
}

module.exports = { sesion, negarSinBar, marcados, faltaLados, pedir, recortar, revisar, valor, faltan, cronAutorizado, TIMEOUT_MS, LIMITE_CRUDO };
