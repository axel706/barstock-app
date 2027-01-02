const { createClient } = require('@supabase/supabase-js');
// El nombre → correo de un bartender: el MISMO archivo que usa el login
// del teléfono. Si los dos lo calcularan aparte, Billie no entraría.
const BID = require('../src/bartender-id.js');
// Los roles y sus permisos: el mismo catálogo que usa la app.
const P = require('../src/permisos.js');

const crypto = require('crypto');
// Dónde no tiene BarStock alguien, apuntado en su cuenta (ver allí).
const { marcados, faltaLados } = require('../lib/integracion');

const ADMIN_EMAIL = 'axeltorressalgado@icloud.com';
const ACCOUNT_ID = 'wjm-hospitality';

// ── Alta sin PIN (Axel, 2026-11-16, opción C sobre lámina) ────────────
//
// Quien crea a una persona puede dejar que ella ponga su PIN. La cuenta
// nace con una contraseña al azar que nadie conoce, y en
// app_metadata.alta un código de 6 dígitos de un solo uso: sólo su
// huella (sha256 con el id de la persona), hasta cuándo vale (24 h) y
// los intentos fallidos (con 5, se anula). Lo ve sólo quien la crea, en
// su teléfono, con el QR que lo lleva dentro.
//
// Reclamarlo es lo ÚNICO de este archivo que va sin sesión: la persona
// aún no puede entrar. Por eso contesta lo mismo a un código malo, a un
// nombre que no existe y a alguien que ya tiene PIN: el login es
// público, y una respuesta distinta diría qué nombres existen.
const ALTA_HORAS = 24;
const ALTA_INTENTOS = 5;
const huellaAlta = (id, code) => crypto.createHash('sha256').update(String(id) + ':' + String(code)).digest('hex');
function nuevoAlta(id) {
  const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
  const exp = new Date(Date.now() + ALTA_HORAS * 3600e3).toISOString();
  return { code, alta: { h: huellaAlta(id, code), exp, n: 0 } };
}
const contrasenaAlAzar = () => crypto.randomBytes(24).toString('base64url');

async function altaSinSesion(supabase, body, res) {
  const NO = { ok: false, error: 'That name and code don\u2019t match.' };
  const nombre = String(body.name || '').trim();
  const code = String(body.code || '');
  if (!BID.nombreValido(nombre) || !/^\d{6}$/.test(code)) return res.status(200).json(NO);
  const email = BID.correo(nombre);
  let u = null;
  for (let page = 1; page <= 40 && !u; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 50 });
    if (error) throw error;
    const users = (data && data.users) || [];
    u = users.find(x => (x.email || '').toLowerCase() === email) || null;
    if (users.length < 50) break;
  }
  const m = (u && u.app_metadata) || {};
  const a = m.alta;
  if (!u || !P.dePin(u) || !a || a.anulado || !(new Date(a.exp).getTime() > Date.now())) return res.status(200).json(NO);
  const bien = a.h.length === 64 && crypto.timingSafeEqual(Buffer.from(a.h), Buffer.from(huellaAlta(u.id, code)));
  if (!bien) {
    const n = (Number(a.n) || 0) + 1;
    await supabase.auth.admin.updateUserById(u.id, { app_metadata: Object.assign({}, m, { alta: Object.assign({}, a, { n, anulado: n >= ALTA_INTENTOS }) }) });
    return res.status(200).json(NO);
  }
  if (body.action === 'altaVerificar') return res.status(200).json({ ok: true, name: (u.user_metadata || {}).first_name || nombre });
  if (!BID.pinValido(body.pin)) return res.status(400).json({ ok: false, error: 'The PIN has to be 6 digits.' });
  // El código no vale como PIN (Drew, 2026-11-17: al pedirle el PIN
  // escribió el código otra vez y su PIN quedó igual al código, que ya
  // había viajado por correo). Se dice antes de gastarlo.
  if (String(body.pin) === code) return res.status(400).json({ ok: false, error: 'That’s your code. Choose a different PIN.' });
  // `alta: null` y no borrar la clave: Supabase MEZCLA app_metadata con
  // lo que había, y una clave que no se manda se queda. Con `delete` el
  // PIN se guardaba pero el alta seguía, y People decía "Waiting for PIN"
  // a quien ya lo había puesto (Una, 2026-11-17).
  const sin = Object.assign({}, m, { alta: null });
  const { error } = await supabase.auth.admin.updateUserById(u.id, { password: String(body.pin), app_metadata: sin });
  if (error) throw error;
  return res.status(200).json({ ok: true });
}

// ── Settings › Locations (Axel, 2026-12-02, lámina B) ─────────────────
//
// Crear, archivar, restaurar y borrar. Archivar NO borra nada (048:
// archived_at): la locación sale del selector, de los correos y de las
// cargas de Toast, y Restore la devuelve. Borrar es delete_location (048),
// en una transacción, sólo sin ningún conteo cerrado y con el nombre
// escrito: borrar sólo la fila de `locations` dejaba huérfanas las ~20
// tablas que la guardan sin llave foránea.
//
// Sin la 048 corrida, archived_at no existe: la lectura sigue sin ella
// (nada está archivado) y archivar dice que falta, sólo si el error
// nombra esa columna.
const faltaColumna = (e, col) => !!e && /42703|PGRST204/.test(String(e.code || '')) && String(e.message || '').indexOf(col) >= 0;

// ── BarStock, HouStock o los dos, por persona y locación ──────────────
//
// Axel, 2027-01-01, lámina 1 de "Cuentas de HouStock": dos switches por
// locación. Van en user_location_sides (migración 077), aparte de
// user_location_access, que de aquí se borra y se vuelve a poner entera al
// guardar a alguien. Sin fila, como siempre: el bar sí, y HouStock para
// quien no sea bartender (`house` en null).
//
// Sin la 077 corrida, `null`: People no enseña los switches y todo sigue
// con las píldoras de locación de antes.
async function leerLados(supabase, ids) {
  if (!ids.length) return [];
  const { data, error } = await supabase.from('user_location_sides').select('user_id, location_id, bar, house').in('user_id', ids);
  if (error) { if (faltaLados(error)) return null; throw error; }
  return (data || []).filter(f => 'bar' in f);
}
// Lo que manda la app: { <locationId>: { bar, house } }, una por locación de
// la lista; `house` en null la deja como estaba sin decir (donde HouStock
// está apagado no hay nada que elegir). Devuelve { filas } o { error }.
function ladosPedidos(lados, locationIds) {
  const filas = [];
  for (const id of locationIds) {
    const l = (lados || {})[id];
    if (!l || typeof l.bar !== 'boolean' || !(l.house === null || typeof l.house === 'boolean')) return { error: 'Choose BarStock, HouStock or both for each location.' };
    if (!l.bar && !l.house) return { error: 'A location needs BarStock, HouStock or both.' };
    filas.push({ location_id: id, bar: l.bar, house: l.house });
  }
  return { filas };
}
// Dónde no tiene el bar, apuntado también en su cuenta (app_metadata, que
// sólo escribe el servidor): es lo que vale si la tabla no contesta
// (lib/integracion.js), para no cerrarle el bar a todos ni abrírselo a él.
async function apuntarSinBar(supabase, u, ids) {
  const antes = marcados(u).slice().sort(), ya = ids.map(String).sort();
  if (antes.join() === ya.join()) return;
  // Sólo esta clave: Supabase mezcla app_metadata, y así no se pisa un rol
  // recién guardado. `null` y no vacío, que es lo único que la borra.
  const sin = { sin_bar: ya.length ? ya : null };
  const { error } = await supabase.auth.admin.updateUserById(u.id, { app_metadata: sin });
  if (error) throw error;
  u.app_metadata = Object.assign({}, u.app_metadata, sin);
}
// Primero los lados y después el acceso: si el segundo falla, nadie se
// queda con el bar abierto por no haber llegado a decir que no. `filas` son
// las de todas sus locaciones.
async function guardarLados(supabase, u, filas) {
  const ahora = new Date().toISOString(), antes = marcados(u);
  await apuntarSinBar(supabase, u, filas.filter(f => !f.bar).map(f => f.location_id));
  const { error } = await supabase.from('user_location_sides')
    .upsert(filas.map(f => Object.assign({ user_id: u.id, updated_at: ahora }, f)), { onConflict: 'user_id,location_id' });
  if (error) {
    await apuntarSinBar(supabase, u, antes).catch(() => {});
    throw faltaLados(error) ? new Error('Migration 077 is not in Supabase yet.') : error;
  }
}
// Las de locaciones que ya no tiene: si se la vuelven a dar, se elige otra vez.
async function limpiarLados(supabase, userId, locationIds) {
  const { data } = await supabase.from('user_location_sides').select('location_id').eq('user_id', userId);
  for (const f of data || []) {
    if (locationIds.indexOf(f.location_id) < 0) await supabase.from('user_location_sides').delete().eq('user_id', userId).eq('location_id', f.location_id);
  }
}

async function locaciones(supabase, action, body, quien, res) {
  const ok = (j) => res.status(200).json(Object.assign({ ok: true }, j));
  const mal = (error, codigo) => res.status(codigo || 200).json({ ok: false, error });

  async function leer() {
    let r = await supabase.from('locations').select('id, name, created_at, toast_restaurant_guid, archived_at, archived_by')
      .eq('account_id', ACCOUNT_ID).order('name', { ascending: true });
    let sin048 = false;
    if (r.error && faltaColumna(r.error, 'archived_')) {
      sin048 = true;
      r = await supabase.from('locations').select('id, name, created_at, toast_restaurant_guid')
        .eq('account_id', ACCOUNT_ID).order('name', { ascending: true });
    }
    if (r.error) throw r.error;
    return { filas: r.data || [], sin048 };
  }
  const una = async (id) => (await leer()).filas.find(l => l.id === id) || null;

  if (action === 'locationsSummary') {
    const { filas, sin048 } = await leer();
    // Contar con head (count exact), no leyendo filas: PostgREST corta en
    // 1000 sin decirlo y Crown pasa de ahí en varias tablas.
    const cuenta = async (tabla, col, val) => {
      const { count, error } = await supabase.from(tabla).select('*', { count: 'exact', head: true }).eq(col, val);
      if (error) throw error;
      return count || 0;
    };
    const ME = {};
    const me = await supabase.from('location_settings').select('location_id, marginedge_unit_id');
    if (!me.error) (me.data || []).forEach(f => { if (f.marginedge_unit_id) ME[f.location_id] = true; });
    const locations = await Promise.all(filas.map(async (l) => {
      const [productos, gente, ultimo, conteos] = await Promise.all([
        cuenta('inventory_items', 'location_id', l.id),
        cuenta('user_location_access', 'location_id', l.id),
        supabase.from('count_sessions').select('finished_at').eq('location_name', l.name)
          .not('finished_at', 'is', null).order('finished_at', { ascending: false }).limit(1),
        supabase.from('count_sessions').select('*', { count: 'exact', head: true }).eq('location_name', l.name).not('finished_at', 'is', null)
      ]);
      if (ultimo.error) throw ultimo.error;
      if (conteos.error) throw conteos.error;
      return { id: l.id, name: l.name, createdAt: l.created_at, archivedAt: l.archived_at || null, archivedBy: l.archived_by || null,
        products: productos, people: gente, counts: conteos.count || 0,
        lastCount: (ultimo.data && ultimo.data[0] && ultimo.data[0].finished_at) || null,
        toast: !!l.toast_restaurant_guid, marginedge: !!ME[l.id] };
    }));
    return ok({ locations, sin048 });
  }

  if (action === 'createLocation') {
    const name = String(body.name || '').trim();
    if (!name) return mal('Type a name for the location.', 400);
    const { filas } = await leer();
    if (filas.some(l => l.name.toLowerCase() === name.toLowerCase())) return mal('There is already a location called ' + name + '.');
    const { data, error } = await supabase.from('locations').insert({ name, account_id: ACCOUNT_ID }).select('id, name').single();
    if (error) throw error;

    // ── Y quien la crea entra ───────────────────────────────────
    //
    // El selector de locaciones lee de `user_location_access` SIN
    // excepción para el admin: creabas una locación y no aparecía en tu
    // propia lista. Entran Axel y, si la crea un Owner de PIN, él también.
    // Si esto falla, la locación ya existe y se dice: callarlo dejaría una
    // locación invisible sin pista de por qué.
    let aviso = null;
    try {
      const ids = new Set([quien.yo.id]);
      if (!quien.esAxel) {
        const { data: us } = await supabase.auth.admin.listUsers({ page: 1, perPage: 200 });
        const ax = ((us && us.users) || []).find(u => (u.email || '').toLowerCase() === ADMIN_EMAIL.toLowerCase());
        if (ax) ids.add(ax.id);
      }
      for (const uid of ids) {
        const { error: e2 } = await supabase.from('user_location_access').insert({
          user_id: uid, location_id: data.id, account_id: ACCOUNT_ID, role: 'admin' });
        if (e2) throw e2;
      }
    } catch (e) {
      aviso = 'Location created, but access could not be granted: ' + (e.message || String(e));
    }
    return ok({ location: data, aviso });
  }

  if (action === 'archiveLocation' || action === 'restoreLocation') {
    const l = await una(String(body.locationId || ''));
    if (!l) return mal('That location was not found.');
    const archivar = action === 'archiveLocation';
    if (archivar) {
      const { filas } = await leer();
      // Sin ninguna activa, nadie podría entrar a nada.
      if (!filas.some(x => x.id !== l.id && !x.archived_at)) return mal('It is the only active location: it cannot be archived.');
    }
    const quienNombre = (quien.yo.user_metadata || {}).first_name || quien.yo.email || '';
    const { error } = await supabase.from('locations')
      .update(archivar ? { archived_at: new Date().toISOString(), archived_by: quienNombre } : { archived_at: null, archived_by: null })
      .eq('id', l.id).eq('account_id', ACCOUNT_ID);
    if (faltaColumna(error, 'archived_')) return mal('The archived_at column is not there yet: run migration 048 in Supabase.');
    if (error) throw error;
    return ok({});
  }

  if (action === 'deleteLocation') {
    const l = await una(String(body.locationId || ''));
    if (!l) return mal('That location was not found.');
    const { data, error } = await supabase.rpc('delete_location', { p_location: l.id, p_confirm: String(body.confirm || '') });
    // Lo que dijo Postgres, tal cual (nombre mal escrito, conteos cerrados).
    // Sólo si dice que la función no existe se nombra la 048.
    if (error && /PGRST202|42883/.test(String(error.code || ''))) return mal('The delete_location function is not there yet: run migration 048 in Supabase.');
    if (error) return mal(error.message || String(error));
    return ok({ deleted: data });
  }

  return mal('Unknown action.', 400);
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Method not allowed" });

  try {
    const libre = (req.body || {}).action;
    if (libre === 'altaVerificar' || libre === 'altaReclamar') {
      return await altaSinSesion(createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY), req.body || {}, res);
    }
    const token = (req.headers.authorization || '').replace('Bearer ', '');
    if (!token) return res.status(401).json({ ok: false, error: "Missing token" });

    const supabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY
    );

    const { data: userData, error: userError } = await supabase.auth.getUser(token);
    if (userError || !userData?.user) {
      return res.status(401).json({ ok: false, error: "Invalid session" });
    }
    const { action } = req.body || {};

    // ── Quién puede qué aquí ────────────────────────────────────────────
    //
    // Todo lo de este archivo era sólo para Axel (ADMIN_EMAIL). Desde los
    // roles (2026-11-13), lo de Settings › People lo puede usar también
    // una persona de PIN con "People and roles"; cambiar roles, dar o
    // quitar Owner, sólo un Owner. Lo demás (solicitudes de alta,
    // usuarios de correo, configuración global) sigue siendo sólo Axel.
    //
    // Un usuario de correo SIN rol no entra por aquí aunque la app le
    // deje verlo todo: sus permisos "de siempre" son para no quitarle
    // nada, no para darle la gente.
    const yo = userData.user;
    const esAxel = yo.email === ADMIN_EMAIL;
    const miRol = P.dePin(yo) ? yo.app_metadata.role : null;
    const misPerms = miRol ? P.deUsuario(yo) : [];
    const esOwner = esAxel || miRol === 'owner';
    const DE_PERSONAS = ['listPeople', 'createPerson', 'setPerson', 'removePerson', 'saveRole', 'removeRole', 'nuevoCodigo',
      'listBartenders', 'createBartender', 'setBartender', 'removeBartender', 'listLocations'];
    const puedePersonas = esAxel || misPerms.indexOf('personas') >= 0;
    // Settings › Locations (Axel, 2026-12-02, lámina B): crear, archivar,
    // restaurar y borrar una locación. Lo de toda la cuenta: Axel o un
    // Owner, como los roles.
    const DE_LOCACIONES = ['locationsSummary', 'createLocation', 'archiveLocation', 'restoreLocation', 'deleteLocation'];
    if (DE_LOCACIONES.indexOf(action) >= 0) {
      if (!esOwner) return res.status(403).json({ ok: false, error: 'Only an Owner can manage locations.' });
      return locaciones(supabase, action, req.body || {}, { yo, esAxel }, res);
    }
    if (DE_PERSONAS.indexOf(action) >= 0 ? !puedePersonas : !esAxel) {
      return res.status(403).json({ ok: false, error: "Not authorized" });
    }

    if (action === 'list') {
      const { data, error } = await supabase
        .from('signup_requests')
        .select('id, email, status, created_at, first_name, last_name, business_name, address, phone, message')
        .eq('status', 'pending')
        .order('created_at', { ascending: true });
      if (error) throw error;
      return res.status(200).json({ ok: true, requests: data });
    }

    if (action === 'listLocations') {
      const { data, error } = await supabase
        .from('locations')
        .select('id, name')
        .eq('account_id', ACCOUNT_ID)
        .order('name', { ascending: true });
      if (error) throw error;
      // Dónde está encendido HouStock: lo mismo que el switch de Settings.
      // Sin sus tablas, en ninguna.
      const g = await supabase.from('groceries_settings').select('location_id, enabled');
      const con = new Set(((!g.error && g.data) || []).filter(x => x.enabled === true).map(x => x.location_id));
      // Qué puede dar aquí quien no es Owner: los switches que no, quietos.
      const mias = esOwner ? null : await tieneDe(yo);
      const puedes = (id) => (mias ? { puedes: { bar: !!(mias[id] && mias[id].bar), house: !!(mias[id] && mias[id].house !== false) } } : {});
      return res.status(200).json({ ok: true, locations: (data || []).map(l => Object.assign({}, l, { houstock: con.has(l.id) }, puedes(l.id))) });
    }

    if (action === 'approve') {
      const { requestId, locationId, role } = req.body || {};
      if (!requestId || !locationId) {
        return res.status(400).json({ ok: false, error: "Missing requestId or locationId" });
      }

      const { data: reqRow, error: reqError } = await supabase
        .from('signup_requests')
        .select('id, user_id, status')
        .eq('id', requestId)
        .single();
      if (reqError || !reqRow) throw reqError || new Error('Request not found');
      if (reqRow.status !== 'pending') {
        return res.status(400).json({ ok: false, error: "Request already processed" });
      }

      const { error: accessError } = await supabase
        .from('user_location_access')
        .insert({
          user_id: reqRow.user_id,
          account_id: ACCOUNT_ID,
          location_id: locationId,
          role: role || 'staff'
        });
      if (accessError) throw accessError;

      const { error: updateError } = await supabase
        .from('signup_requests')
        .update({ status: 'approved' })
        .eq('id', requestId);
      if (updateError) throw updateError;

      return res.status(200).json({ ok: true });
    }

    if (action === 'deny') {
      const { requestId } = req.body || {};
      if (!requestId) return res.status(400).json({ ok: false, error: "Missing requestId" });

      const { error } = await supabase
        .from('signup_requests')
        .update({ status: 'denied' })
        .eq('id', requestId);
      if (error) throw error;

      return res.status(200).json({ ok: true });
    }

    // ── Gestion de usuarios ────────────────────────────────────────────
    //
    // Todo esto vivia en un HTML suelto con la llave service_role escrita
    // a mano. Aqui la llave viene de una variable de entorno y nunca sale
    // del servidor: el navegador solo manda un correo y una lista de
    // ubicaciones, y ya paso por la verificacion de ADMIN_EMAIL de arriba.

    // Supabase no ofrece buscar por correo, solo listar paginado.
    async function findUserByEmail(email) {
      const target = String(email || '').toLowerCase().trim();
      if (!target) return null;
      let page = 1;
      // Tope de seguridad: sin el, un correo inexistente pagina para
      // siempre si la API deja de respetar el corte por pagina corta.
      while (page <= 40) {
        const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 50 });
        if (error) throw error;
        const users = (data && data.users) || [];
        if (!users.length) return null;
        const found = users.find(u => (u.email || '').toLowerCase() === target);
        if (found) return found;
        if (users.length < 50) return null;
        page++;
      }
      return null;
    }

    function publicUser(user, access, locs, lados) {
      const meta = user.user_metadata || {};
      const ladoDe = (id) => (lados || []).find(f => f.user_id === user.id && f.location_id === id) || { bar: true, house: null };
      const byId = new Map((locs || []).map(l => [l.id, l.name]));
      return {
        id: user.id,
        email: user.email,
        name: [meta.first_name, meta.last_name].filter(Boolean).join(' ') || '',
        firstName: String(meta.first_name || '').trim(),
        createdAt: user.created_at,
        lastSignIn: user.last_sign_in_at || null,
        access: (access || []).map(a => ({
          locationId: a.location_id,
          name: byId.get(a.location_id) || '—',
          role: a.role,
          bar: ladoDe(a.location_id).bar !== false,
          house: ladoDe(a.location_id).house == null ? null : ladoDe(a.location_id).house
        }))
      };
    }

    if (action === 'findUser') {
      const { email } = req.body || {};
      const user = await findUserByEmail(email);
      if (!user) return res.status(200).json({ ok: true, user: null });

      const [{ data: access }, { data: locs }] = await Promise.all([
        supabase.from('user_location_access').select('location_id, role').eq('user_id', user.id),
        supabase.from('locations').select('id, name').eq('account_id', ACCOUNT_ID)
      ]);

      return res.status(200).json({ ok: true, user: publicUser(user, access, locs) });
    }

    if (action === 'createUser') {
      const { email, password, firstName, lastName, locationIds, role } = req.body || {};

      if (!email || !String(email).includes('@')) {
        return res.status(400).json({ ok: false, error: "Invalid email" });
      }
      if (!password || String(password).length < 8) {
        return res.status(400).json({ ok: false, error: "Password must be at least 8 characters" });
      }
      if (!Array.isArray(locationIds) || !locationIds.length) {
        return res.status(400).json({ ok: false, error: "Select at least one location" });
      }

      const existing = await findUserByEmail(email);
      if (existing) {
        return res.status(400).json({ ok: false, error: "That email already has an account" });
      }

      const { data: authData, error: authError } = await supabase.auth.admin.createUser({
        email: String(email).trim(),
        password,
        email_confirm: true,
        user_metadata: {
          first_name: String(firstName || '').trim(),
          last_name: String(lastName || '').trim()
        }
      });
      if (authError) throw authError;

      const userId = authData.user.id;
      const rows = locationIds.map(locationId => ({
        user_id: userId,
        account_id: ACCOUNT_ID,
        location_id: locationId,
        role: role || 'staff'
      }));

      const { error: accessError } = await supabase.from('user_location_access').insert(rows);
      if (accessError) {
        // El usuario quedaria creado pero sin acceso a nada, y el correo
        // ocupado. Se deshace para que se pueda reintentar limpio.
        await supabase.auth.admin.deleteUser(userId, true).catch(() => {});
        throw accessError;
      }

      return res.status(200).json({ ok: true, userId });
    }

    if (action === 'setAccess') {
      const { userId, locationIds, role } = req.body || {};
      if (!userId) return res.status(400).json({ ok: false, error: "Missing userId" });
      if (!Array.isArray(locationIds)) {
        return res.status(400).json({ ok: false, error: "Missing locationIds" });
      }

      const { error: delError } = await supabase
        .from('user_location_access')
        .delete()
        .eq('user_id', userId);
      if (delError) throw delError;

      if (locationIds.length) {
        const rows = locationIds.map(locationId => ({
          user_id: userId,
          account_id: ACCOUNT_ID,
          location_id: locationId,
          role: role || 'staff'
        }));
        const { error: insError } = await supabase.from('user_location_access').insert(rows);
        if (insError) throw insError;
      }

      return res.status(200).json({ ok: true, count: locationIds.length });
    }

    if (action === 'deleteUser') {
      const { userId, email } = req.body || {};
      if (!userId || !email) {
        return res.status(400).json({ ok: false, error: "Missing userId or email" });
      }

      // El correo se vuelve a verificar contra el usuario real. Si la
      // pantalla mandara un id equivocado, aqui no coincide y no se borra.
      const { data: target, error: getError } = await supabase.auth.admin.getUserById(userId);
      if (getError || !target || !target.user) {
        return res.status(404).json({ ok: false, error: "User not found" });
      }
      if ((target.user.email || '').toLowerCase() !== String(email).toLowerCase().trim()) {
        return res.status(400).json({ ok: false, error: "Email does not match that user" });
      }
      // Borrarte a ti mismo te deja fuera de tu propia cuenta sin forma de
      // volver a entrar. No se permite desde aqui.
      if ((target.user.email || '').toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
        return res.status(400).json({ ok: false, error: "You cannot delete the admin account" });
      }

      const { error: accessError } = await supabase
        .from('user_location_access')
        .delete()
        .eq('user_id', userId);
      if (accessError) throw accessError;

      const { error: delError } = await supabase.auth.admin.deleteUser(userId, true);
      if (delError) throw delError;

      return res.status(200).json({ ok: true });
    }

    // ── Personas con nombre y PIN, y sus roles (Settings › People) ─────
    //
    // Empezó con los bartenders (Axel, 2026-11-12: "quiero que sean
    // usuarios y un PIN que yo les doy") y desde el 2026-11-13 es para
    // todos: Owner, Manager, Bartender y los roles que Axel cree, todos
    // con nombre y PIN ("PIN es bastante bueno").
    //
    // Cada persona es un usuario de Supabase con un correo sacado de su
    // nombre (src/bartender-id.js) y el PIN de contraseña. Lo que la hace
    // persona de PIN, y lo que puede, va en su app_metadata, que sólo se
    // escribe desde aquí (ella no puede tocarlo):
    //   role   la clave de su rol ('manager', 'bartender', …)
    //   off    los permisos que se le quitaron a ELLA (excepciones, 3A)
    //   on     los que se le añadieron a ELLA aunque su rol no los dé
    //          (Axel, 2026-11-22: "a quien yo quiera aunque su rol sea
    //          barrendero")
    //   perms  lo que puede, ya calculado (src/permisos.js efectivos):
    //          la app y lib/integracion.js lo leen de la sesión.
    // En user_location_access va también la clave del rol, para que se
    // vea en la tabla; no es lo que se lee.
    //
    // Estas acciones sólo tocan personas de PIN (con role): con un id
    // equivocado no se le cambia la contraseña ni se borra a un usuario de
    // correo. Los de antes de los roles (role = 'bartender' sin perms)
    // son personas de PIN igual.
    const esPersona = (u) => P.dePin(u);
    async function persona(userId) {
      if (!userId) return null;
      const { data, error } = await supabase.auth.admin.getUserById(userId);
      if (error || !data || !data.user || !esPersona(data.user)) return null;
      return data.user;
    }
    // ── Qué locaciones y qué lados puede tocar quien llama ─────────────
    //
    // (Revisión del 2027-01-02.) Con "People and roles" alguien podía
    // volverse a dar BarStock, darse una locación que no tiene o crear a
    // alguien en ella.
    //   · Uno mismo: nada. Un Owner o Axel sí añaden, pero no se apagan su
    //     propio BarStock: se quedarían fuera de donde se arregla.
    //   · Quien no es Owner sólo cambia sus locaciones, y en ellas, sólo el
    //     lado que tiene.
    // Se mira lo que CAMBIA: una locación ajena que ya estaba se queda.
    // `u` en null es una persona nueva. Devuelve { error, codigo } o
    // { filas }, lo que hay que guardar (null: no se dijo nada de lados).
    async function locsDe(id) {
      const { data, error } = await supabase.from('user_location_access').select('location_id').eq('user_id', id);
      if (error) throw error;
      return [...new Set((data || []).map(a => a.location_id))];
    }
    // { <id>: { bar, house } } de sus locaciones. Si los lados no se pueden
    // leer, lo apuntado en su cuenta.
    async function tieneDe(x) {
      const [ids, filas] = await Promise.all([locsDe(x.id), leerLados(supabase, [x.id]).catch(() => undefined)]);
      const sin = filas === undefined ? marcados(x) : [];
      return Object.fromEntries(ids.map(id => {
        const f = (filas || []).find(y => y.location_id === id);
        return [id, f ? { bar: f.bar !== false, house: f.house == null ? null : !!f.house } : { bar: sin.indexOf(String(id)) < 0, house: null }];
      }));
    }
    async function revisarLocs(u, locationIds, lados) {
      const no = (error, codigo) => ({ error, codigo: codigo || 403 });
      const pedido = lados ? ladosPedidos(lados, locationIds) : { filas: null };
      if (pedido.error) return no(pedido.error, 400);
      const mio = !!u && u.id === yo.id;
      if (mio && !esOwner) return no('You can’t change your own locations.', 400);
      if (esOwner && !mio) return pedido;
      const antes = u ? await tieneDe(u) : {};
      const luego = Object.fromEntries(locationIds.map(id => {
        const f = (pedido.filas || []).find(x => x.location_id === id);
        return [id, f ? { bar: f.bar, house: f.house } : antes[id] || { bar: true, house: null }];
      }));
      if (mio) {
        return Object.keys(antes).some(id => antes[id].bar && !(luego[id] && luego[id].bar))
          ? no('You can’t turn off your own BarStock.', 400) : pedido;
      }
      const yoTengo = await tieneDe(yo);
      const nada = { bar: false, house: false };
      let filas = pedido.filas;
      for (const id of new Set(Object.keys(antes).concat(Object.keys(luego)))) {
        const a = antes[id] || nada, b = luego[id] || nada, t = yoTengo[id];
        if (a === b || (a.bar === b.bar && a.house === b.house)) continue;
        if (!t) return no('You can only change the locations you have.');
        if (a.bar !== b.bar && !t.bar) return no('You can only give or take BarStock where you have it.');
        // Lo que nadie ha dicho (`null`) no cuenta como quitar HouStock: sin
        // esto no podría ni sacar a alguien de una locación suya.
        const da = (b.house === true && a.house !== true) || (b.house === null && a.house === false);
        if ((da || (a.house === true && b.house === false)) && t.house === false) {
          // `null` es "como siempre", que al encender HouStock allí lo abre:
          // no es suyo para darlo, así que se guarda apagado.
          if (b.house !== null) return no('You can only give or take HouStock where you have it.');
          filas = (filas || locationIds.map(x => Object.assign({ location_id: x }, luego[x])))
            .map(f => (f.location_id === id ? Object.assign({}, f, { house: false }) : f));
        }
      }
      return { filas };
    }
    // Con el PIN de alguien se entra como él, y quitarlo lo quita de todas
    // sus locaciones. Quien no es Owner, sólo si todo lo de esa persona (sus
    // locaciones, sus lados y, para el PIN, sus permisos) lo tiene él
    // también. Devuelve el porqué, o null.
    async function pasaDeLoMio(u, conPermisos) {
      if (esOwner || u.id === yo.id) return null;
      const [suyo, mio] = [await tieneDe(u), await tieneDe(yo)];
      const perms = P.deUsuario(u), casa = (f) => (f.house === null ? !P.bajoCandado(perms) : f.house);
      if (Object.keys(suyo).some(id => !mio[id])) return 'They also work in a location you don’t have. Ask an owner.';
      if (!conPermisos) return null;
      if (Object.keys(suyo).some(id => (suyo[id].bar && !mio[id].bar) || (casa(suyo[id]) && mio[id].house === false)) ||
          perms.some(k => misPerms.indexOf(k) < 0)) return 'They can do or see more than you. Ask an owner.';
      return null;
    }
    async function darAcceso(userId, locationIds, rolKey) {
      const { error: delError } = await supabase.from('user_location_access').delete().eq('user_id', userId);
      if (delError) throw delError;
      if (!locationIds.length) return;
      const { error } = await supabase.from('user_location_access').insert(locationIds.map(locationId => ({
        user_id: userId, account_id: ACCOUNT_ID, location_id: locationId, role: rolKey
      })));
      if (error) throw error;
    }
    // ── El código por correo (Axel, 2026-11-17, sobre lámina) ──────────
    //
    // Quien crea a alguien con "They set it" puede darle un correo: la
    // app le manda su código (lib/alta-email.js) en vez de copiarlo a
    // mano. El código sólo existe al crearlo (se guarda su huella), así
    // que el correo sale aquí o con un código nuevo, nunca después. El
    // correo queda en app_metadata.contacto, sólo para reenviar códigos.
    // Si el envío falla, la persona se crea igual y se dice lo que pasó:
    // el código sigue en la pantalla para dárselo en persona.
    const CORREO = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
    // Lo que abre en cada una, para que el correo diga HouStock, BarStock o
    // los dos (Axel, 2027-01-02). Lo que nadie eligió (`house` en null) se
    // resuelve como en People: HouStock, donde está encendido y a quien no
    // va bajo el candado.
    //
    // Aquí un fallo de lectura NO se suple: con "como siempre" el correo le
    // daba la bienvenida a BarStock a quien sólo tiene HouStock. Lanza, el
    // correo no sale, y People enseña el código y el porqué.
    const NO_SE_LEE = 'couldn’t check whether they open BarStock or HouStock';
    async function loQueAbre(locationIds, tiene, perms) {
      // Sin BarStock sólo puede ser HouStock: una locación no va sin nada.
      const l = locationIds.map(id => (!tiene[id] ? { bar: true, house: null } : tiene[id].bar === false ? { bar: false, house: true } : tiene[id]));
      if (!l.some(x => x.house === null) || P.bajoCandado(perms)) return l;
      const { data, error } = await supabase.from('groceries_settings').select('location_id, enabled');
      if (error && !faltaLados(error)) throw error;
      const con = new Set((data || []).filter(g => g.enabled).map(g => g.location_id));
      return l.map((x, i) => (x.house === null ? { bar: x.bar, house: con.has(locationIds[i]) } : x));
    }
    // Las locaciones y los lados de alguien que ya existe, sin el respaldo de
    // tieneDe: o se leen, o falla.
    async function suyoDe(u) {
      const [ids, filas] = await Promise.all([locsDe(u.id), leerLados(supabase, [u.id])]);
      // Con límite y sin locaciones: People está a medio guardar.
      if (!ids.length && marcados(u).length) throw new Error('no locations');
      return { ids, tiene: Object.fromEntries((filas || []).map(f => [f.location_id, { bar: f.bar !== false, house: f.house == null ? null : !!f.house }])) };
    }
    // suyo: cómo saber lo que tiene, { ids, tiene }.
    async function mandarAlta(dest, nombre, code, expira, rolKey, roles, suyo, perms) {
      if (!String(process.env.RESEND_API_KEY || '').trim()) return { envioError: 'RESEND_API_KEY is not set in this deployment.' };
      try {
        const rol = (listaRoles(roles).find(r => r.key === rolKey) || {}).name || rolKey;
        let locs = [], lados = [];
        const lee = async () => {
          const { ids: locationIds, tiene } = await suyo();
          if (!locationIds.length) return;
          const { data, error } = await supabase.from('locations').select('id, name').in('id', locationIds);
          if (error) throw error;
          const abre = await loQueAbre(locationIds, tiene, perms || []);
          // Cada lado, con el nombre de su locación: una que ya no existe se
          // va con el suyo.
          const pares = locationIds.map((id, i) => [((data || []).find(l => l.id === id) || {}).name, abre[i]]).filter(x => x[0]);
          locs = pares.map(x => x[0]); lados = pares.map(x => x[1]);
        };
        try { await lee(); }
        catch (e) { console.error('[admin] el correo de alta no salió:', (e && e.message) || e); return { envioError: NO_SE_LEE }; }
        // Quién la crea: el nombre de su sesión (las personas de PIN lo
        // tienen); si no (Axel entra con correo y su sesión no trae
        // nombre), el que manda la app, el mismo del saludo del Home. Sin
        // ninguno, el correo no inventa uno.
        const um = yo.user_metadata || {};
        const quien = String(um.first_name || um.full_name || um.name || (req.body || {}).quien || '').trim().split(/\s+/)[0].slice(0, 40);
        const M = require('../lib/alta-email');
        const { asunto, html } = M.armar({ nombre, quien, rol, locaciones: locs, lados, code, expira, host: (req.headers || {}).host });
        const { Resend } = require('resend');
        const r = await new Resend(process.env.RESEND_API_KEY).emails.send({
          from: M.remitente(M.ladoDe(lados)), to: [dest], subject: asunto, html });
        if (r && r.error) return { envioError: r.error.message || 'it did not send' };
        return { enviado: dest };
      } catch (e) {
        return { envioError: String((e && e.message) || e) };
      }
    }
    async function leerRoles() {
      const { data, error } = await supabase.from('roles').select('key, name, perms').eq('account_id', ACCOUNT_ID);
      if (error) throw error;
      return data || [];
    }
    // Los roles para la pantalla: Owner (fijo), los guardados, y los de
    // fábrica que no estén guardados (la migración 039 sin correr).
    function listaRoles(guardados) {
      const out = [Object.assign({ fijo: true }, P.FABRICA.owner)];
      for (const k of ['manager', 'bartender']) {
        if (!guardados.some(r => r.key === k)) out.push({ key: k, name: P.FABRICA[k].name, perms: P.FABRICA[k].perms.slice() });
      }
      for (const r of guardados) out.push({ key: r.key, name: r.name, perms: P.limpia(r.perms) });
      return out;
    }
    function metadata(rolKey, roles, off, on) {
      const quitados = P.limpia(off), mas = P.limpia(on);
      return { role: rolKey, off: quitados, on: mas, perms: P.efectivos(rolKey, roles, quitados, mas) };
    }
    async function todosLosUsuarios() {
      const todos = [];
      // Supabase no filtra por app_metadata: se pagina la lista entera,
      // con el mismo tope que findUserByEmail.
      for (let page = 1; page <= 40; page++) {
        const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 50 });
        if (error) throw error;
        const users = (data && data.users) || [];
        todos.push(...users);
        if (users.length < 50) break;
      }
      return todos;
    }
    async function todasLasPersonas() {
      return (await todosLosUsuarios()).filter(esPersona);
    }
    // ── Las cuentas de correo, en People (Axel, 2026-12-12) ────────────
    //
    // "no puedo ver los perfiles originales que se crearon con correo
    // electrónico… y tener la opción de agregarles un nombre… para no
    // perder el perfil original". El saludo del Home sale del nombre de
    // la cuenta (user_metadata.first_name), y las cuentas de antes de
    // los roles no lo tienen: la de Axel, la de iCloud, tampoco.
    //
    // Sólo se enseñan las que son de correo de verdad (con @): Supabase
    // guarda también usuarios sin correo que no son de nadie de aquí. Y
    // sólo a Axel, como el resto de los usuarios de correo (el panel de
    // Admin): quien tiene "People and roles" ve a la gente de PIN.
    const CON_ARROBA = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const esCuentaDeCorreo = (u) => !!u && !esPersona(u) && CON_ARROBA.test(String(u.email || ''));
    function publicaCuenta(u, access, locs, lados) {
      const um = u.user_metadata || {};
      const byId = new Map((locs || []).map(l => [l.id, l.name]));
      return {
        id: u.id,
        email: u.email,
        name: String(um.first_name || '').trim(),
        lastSignIn: u.last_sign_in_at || null,
        locations: (access || []).map(a => byId.get(a.location_id)).filter(Boolean).sort(),
        access: publicUser(u, access, locs, lados).access,
        admin: String(u.email || '').toLowerCase() === String(ADMIN_EMAIL).toLowerCase(),
        tu: u.id === yo.id
      };
    }
    function publicaPersona(u, access, locs, lados) {
      const m = u.app_metadata || {};
      // Pausado: lo dice Supabase (banned_until en el futuro); quién y
      // cuándo, lo que se guardó al pausar.
      const bloqueado = !!u.banned_until && new Date(u.banned_until).getTime() > Date.now();
      return Object.assign(publicUser(u, access, locs, lados), {
        role: m.role, off: P.limpia(m.off), on: P.limpia(m.on), perms: P.deUsuario(u),
        pausado: bloqueado ? { at: (m.pausa && m.pausa.at) || null, by: (m.pausa && m.pausa.by) || '' } : null,
        // Esperando a que ponga su PIN: hasta cuándo vale el código, y si
        // ya no sirve (caducado o con 5 intentos malos). Nunca el código.
        // Con un alta pendiente la contraseña es al azar: si entró DESPUÉS
        // de que se le dio el código (exp − ALTA_HORAS), ya puso su PIN.
        // Así se arreglan solas las altas que el `delete` de antes dejó
        // puestas (Una, 2026-11-17), sin tocar la base.
        pendiente: m.alta && !(u.last_sign_in_at && new Date(u.last_sign_in_at).getTime() > new Date(m.alta.exp).getTime() - ALTA_HORAS * 3600e3)
          ? { expira: m.alta.exp, vencido: !!m.alta.anulado || !(new Date(m.alta.exp).getTime() > Date.now()) } : null,
        contacto: m.contacto || null
      });
    }

    // Los nombres de antes (la pantalla de Bartenders) son las mismas
    // acciones con el rol fijo en 'bartender'.
    const ALIAS = { listBartenders: 'listPeople', createBartender: 'createPerson',
                    setBartender: 'setPerson', removeBartender: 'removePerson' };
    const accion = ALIAS[action] || action;
    const soloBartenders = !!ALIAS[action];

    if (accion === 'listPeople') {
      const usuarios = await todosLosUsuarios();
      const todos = usuarios.filter(esPersona);
      // Las de correo, sólo para Axel (ver publicaCuenta).
      const deCorreo = esAxel ? usuarios.filter(esCuentaDeCorreo) : [];
      const ids = todos.concat(deCorreo).map(u => u.id);
      let rolesLeidos = true, ladosMal = false;
      const [{ data: access, error: aErr }, { data: locs, error: lErr }, roles, lados] = await Promise.all([
        ids.length ? supabase.from('user_location_access').select('user_id, location_id, role').in('user_id', ids) : Promise.resolve({ data: [] }),
        supabase.from('locations').select('id, name').eq('account_id', ACCOUNT_ID),
        leerRoles().catch(() => { rolesLeidos = false; return []; }),
        // Si falla por otra cosa que no tenerla, People sigue como siempre.
        leerLados(supabase, ids).catch(e => { console.error('[admin] user_location_sides:', (e && e.message) || e); ladosMal = true; return null; })
      ]);
      if (aErr) throw aErr;
      if (lErr) throw lErr;
      // Sin los switches, lo apuntado en cada cuenta: dónde no tiene
      // BarStock. Con eso People no le da un QR de BarStock a quien sólo
      // tiene HouStock. `lados` sigue diciendo que no se leyeron.
      const ladosVer = !ladosMal ? lados : todos.concat(deCorreo).flatMap(u => marcados(u).map(id => ({ user_id: u.id, location_id: id, bar: false, house: true })));
      // ── Permisos guardados que se quedaron atrás ─────────────────────
      //
      // Los permisos de cada persona se calculan al guardarla o al
      // guardar su rol, y viajan en su sesión. Un permiso NUEVO en el
      // catálogo que su rol ya da (de fábrica: "Report running low",
      // 2026-11-15) no les llegaba: People enseñaba el rol con él
      // encendido y la persona no lo tenía. Axel: "no le puedo activar el
      // permiso", porque ya salía activado. Al abrir People se rehacen
      // los que no cuadran con su rol; llegan con su próxima sesión.
      //
      // Sólo con los roles leídos de verdad y un rol que existe: con la
      // lista vacía de un fallo, un rol creado por Axel daría "ningún
      // permiso" y se le quitaría todo a quien lo tiene.
      if (rolesLeidos) {
        const igual = (a, b) => JSON.stringify(P.limpia(a).slice().sort()) === JSON.stringify(P.limpia(b).slice().sort());
        for (const u of todos) {
          const m = u.app_metadata || {};
          if (!m.role || !Array.isArray(m.perms) || !P.rol(m.role, roles)) continue;
          const debe = metadata(m.role, roles, m.off, m.on);
          if (igual(debe.perms, m.perms)) continue;
          const { error: eU } = await supabase.auth.admin.updateUserById(u.id, { app_metadata: Object.assign({}, m, debe) });
          if (eU) { console.warn('[admin] no se pudieron rehacer los permisos de ' + u.id + ':', eU.message || eU); continue; }
          u.app_metadata = Object.assign({}, m, debe);
        }
      }
      const people = todos
        .filter(u => !soloBartenders || u.app_metadata.role === BID.ROL)
        .map(u => publicaPersona(u, (access || []).filter(a => a.user_id === u.id), locs, ladosVer))
        .sort((a, b) => a.name.localeCompare(b.name));
      const salida = { ok: true, people, bartenders: people, roles: listaRoles(roles), lados: lados !== null };
      if (ladosMal) salida.ladosMal = true;
      if (esAxel) {
        salida.cuentas = deCorreo
          .map(u => publicaCuenta(u, (access || []).filter(a => a.user_id === u.id), locs, ladosVer))
          .sort((a, b) => (b.tu - a.tu) || (a.name || a.email).localeCompare(b.name || b.email));
      }
      return res.status(200).json(salida);
    }

    // Ponerle nombre a una cuenta de correo. Sólo el nombre: la
    // contraseña, el Admin (que va por el correo) y sus locaciones se
    // quedan como están; app_metadata ni se toca. Fuera de DE_PERSONAS:
    // arriba ya se exige que sea Axel.
    if (accion === 'setAccountName') {
      const userId = String((req.body || {}).userId || '');
      const nombre = String((req.body || {}).name || '').trim().replace(/\s+/g, ' ');
      if (!nombre) return res.status(400).json({ ok: false, error: 'Enter a name.' });
      if (nombre.length > 40) return res.status(400).json({ ok: false, error: 'Keep the name under 40 characters.' });
      if (!userId) return res.status(400).json({ ok: false, error: 'Which account?' });
      const { data, error } = await supabase.auth.admin.getUserById(userId);
      const u = !error && data && data.user;
      if (!u) return res.status(404).json({ ok: false, error: 'That account was not found.' });
      // Una persona de PIN no: su nombre es con lo que entra.
      if (!esCuentaDeCorreo(u)) return res.status(400).json({ ok: false, error: 'That is not an email account.' });
      const um = Object.assign({}, u.user_metadata || {}, { first_name: nombre });
      const { error: eU } = await supabase.auth.admin.updateUserById(u.id, { user_metadata: um });
      if (eU) throw eU;
      return res.status(200).json({ ok: true, account: { id: u.id, email: u.email, name: nombre } });
    }

    // ── Las locaciones de una cuenta de correo (Axel, 2027-01-01) ───────
    //
    // Los mismos dos switches que la gente de PIN. Aquí no se borra y se
    // vuelve a poner: cada fila lleva un rol que People no enseña ('admin',
    // 'staff'), y se queda como está. Sólo Axel, como setAccountName.
    if (accion === 'setAccountAccess') {
      const { userId, locationIds, lados } = req.body || {};
      const { data, error } = await supabase.auth.admin.getUserById(String(userId || ''));
      const u = !error && data && data.user;
      if (!u || !esCuentaDeCorreo(u)) return res.status(404).json({ ok: false, error: 'That account was not found.' });
      if (!Array.isArray(locationIds) || !locationIds.length) return res.status(400).json({ ok: false, error: 'Choose at least one location.' });
      const pedido = await revisarLocs(u, locationIds, lados || {});
      if (pedido.error) return res.status(pedido.codigo).json({ ok: false, error: pedido.error });
      const { data: hay, error: e1 } = await supabase.from('user_location_access').select('location_id, role').eq('user_id', u.id);
      if (e1) throw e1;
      await guardarLados(supabase, u, pedido.filas);
      const tiene = (hay || []).map(a => a.location_id);
      const rol = ((hay || []).find(a => a.role) || {}).role || 'staff';
      const nuevas = locationIds.filter(id => tiene.indexOf(id) < 0);
      if (nuevas.length) {
        const { error: e2 } = await supabase.from('user_location_access').insert(nuevas.map(id => ({ user_id: u.id, account_id: ACCOUNT_ID, location_id: id, role: rol })));
        if (e2) throw e2;
      }
      for (const id of tiene.filter(x => locationIds.indexOf(x) < 0)) {
        const { error: e3 } = await supabase.from('user_location_access').delete().eq('user_id', u.id).eq('location_id', id);
        if (e3) throw e3;
      }
      await limpiarLados(supabase, u.id, locationIds);
      return res.status(200).json({ ok: true });
    }

    if (accion === 'createPerson') {
      const { name, pin, locationIds, lados } = req.body || {};
      const rolKey = soloBartenders ? BID.ROL : String((req.body || {}).role || '');
      const contacto = String((req.body || {}).email || '').trim();
      if (contacto && !CORREO.test(contacto)) return res.status(400).json({ ok: false, error: 'That email doesn’t look right. Check it and try again.' });
      const nombre = String(name || '').trim();
      if (!BID.nombreValido(nombre)) return res.status(400).json({ ok: false, error: 'Enter a name.' });
      // Sin PIN: la persona pone el suyo con un código (alta sin PIN).
      const sinPin = pin === undefined || pin === null || pin === '';
      if (!sinPin && !BID.pinValido(pin)) return res.status(400).json({ ok: false, error: 'The PIN has to be 6 digits.' });
      if (!Array.isArray(locationIds) || !locationIds.length) {
        return res.status(400).json({ ok: false, error: 'Choose at least one location.' });
      }
      const pedido = await revisarLocs(null, locationIds, lados);
      if (pedido.error) return res.status(pedido.codigo).json({ ok: false, error: pedido.error });
      const roles = await leerRoles().catch(() => []);
      if (!P.rol(rolKey, roles)) return res.status(400).json({ ok: false, error: 'Choose a role.' });
      if (rolKey === 'owner' && !esOwner) return res.status(403).json({ ok: false, error: 'Only an owner can add another owner.' });
      const email = BID.correo(nombre);
      // Dos "Billie" darían el mismo correo, y el login no sabría cuál.
      if (await findUserByEmail(email)) {
        return res.status(400).json({ ok: false, error: 'There is already someone called ' + nombre + '. Use another name.' });
      }
      const { data: authData, error: authError } = await supabase.auth.admin.createUser({
        email, password: sinPin ? contrasenaAlAzar() : String(pin), email_confirm: true,
        user_metadata: { first_name: nombre },
        app_metadata: metadata(rolKey, roles, [])
      });
      if (authError) throw authError;
      const userId = authData.user.id;
      const nueva = Object.assign({ app_metadata: metadata(rolKey, roles, []) }, authData.user);
      try { if (pedido.filas) await guardarLados(supabase, nueva, pedido.filas); await darAcceso(userId, locationIds, rolKey); }
      catch (e) {
        // Sin acceso no sirve, y el nombre quedaría ocupado: se deshace.
        await supabase.auth.admin.deleteUser(userId).catch(() => {});
        throw e;
      }
      if (sinPin) {
        // El id hace falta para la huella: el código se pone después.
        const nv = nuevoAlta(userId);
        const extra = contacto ? { alta: nv.alta, contacto } : { alta: nv.alta };
        const { error: eA } = await supabase.auth.admin.updateUserById(userId, {
          app_metadata: Object.assign({}, nueva.app_metadata, metadata(rolKey, roles, []), extra) });
        if (eA) { await supabase.auth.admin.deleteUser(userId).catch(() => {}); throw eA; }
        const envio = contacto ? await mandarAlta(contacto, nombre, nv.code, nv.alta.exp, rolKey, roles,
          async () => ({ ids: locationIds, tiene: Object.fromEntries((pedido.filas || []).map(f => [f.location_id, f])) }), P.deUsuario(nueva)) : {};
        return res.status(200).json(Object.assign({ ok: true, userId, name: nombre, code: nv.code, expira: nv.alta.exp }, envio));
      }
      return res.status(200).json({ ok: true, userId, name: nombre });
    }

    // "Show code and QR again": uno nuevo; el de antes deja de servir.
    if (accion === 'nuevoCodigo') {
      const u = await persona((req.body || {}).userId);
      if (!u) return res.status(404).json({ ok: false, error: 'That person was not found.' });
      if (u.app_metadata.role === 'owner' && !esOwner) return res.status(403).json({ ok: false, error: 'Only an owner can change an owner.' });
      if (!u.app_metadata.alta) return res.status(400).json({ ok: false, error: 'They already have a PIN. Use Change PIN.' });
      // El código pone su PIN: lo mismo que cambiárselo.
      const no = await pasaDeLoMio(u, true);
      if (no) return res.status(403).json({ ok: false, error: no });
      // "Email a new code": al correo que se dé, o al guardado. Sin
      // ninguno no se gasta un código: se dice antes.
      const enviar = !!(req.body || {}).enviar;
      const otro = String((req.body || {}).email || '').trim();
      if (otro && !CORREO.test(otro)) return res.status(400).json({ ok: false, error: 'That email doesn’t look right. Check it and try again.' });
      const dest = otro || u.app_metadata.contacto || '';
      if (enviar && !dest) return res.status(400).json({ ok: false, error: 'There is no email saved for this person. Add one, or show the code instead.' });
      const nv = nuevoAlta(u.id);
      const meta = Object.assign({}, u.app_metadata, { alta: nv.alta }, otro ? { contacto: otro } : {});
      const { error } = await supabase.auth.admin.updateUserById(u.id, { app_metadata: meta });
      if (error) throw error;
      const nombre = (u.user_metadata || {}).first_name || '';
      let envio = {};
      if (enviar) {
        const roles = await leerRoles().catch(() => []);
        envio = await mandarAlta(dest, nombre, nv.code, nv.alta.exp, u.app_metadata.role, roles, () => suyoDe(u), P.deUsuario(u));
      }
      return res.status(200).json(Object.assign({ ok: true, code: nv.code, expira: nv.alta.exp, name: nombre }, envio));
    }

    if (accion === 'setPerson') {
      const { userId, pin, locationIds, role, off, on, pausar, lados } = req.body || {};
      const u = await persona(userId);
      if (!u || (soloBartenders && u.app_metadata.role !== BID.ROL)) {
        return res.status(404).json({ ok: false, error: 'That person was not found.' });
      }
      // A un Owner sólo lo toca otro Owner: tampoco su PIN ni sus
      // locaciones. Con el PIN cambiado, quien lo cambió entraría como él.
      if (u.app_metadata.role === 'owner' && !esOwner) {
        return res.status(403).json({ ok: false, error: 'Only an owner can change an owner.' });
      }
      // Nadie se quita a sí mismo People and roles ni se cambia el rol:
      // se quedaría fuera de la pantalla desde la que se arregla. Ni se
      // enciende permisos: con "People and roles" se los daba todos.
      if (u.id === yo.id && (role !== undefined || off !== undefined || on !== undefined)) {
        return res.status(400).json({ ok: false, error: 'You can’t change your own role or permissions.' });
      }
      if (pin !== undefined) {
        const no = await pasaDeLoMio(u, true);
        if (no) return res.status(403).json({ ok: false, error: no });
      }
      // Las locaciones, antes de guardar nada: o todo lo que pide, o nada.
      if (lados !== undefined && locationIds === undefined) return res.status(400).json({ ok: false, error: 'Choose at least one location.' });
      let pedido = null;
      if (locationIds !== undefined) {
        if (!Array.isArray(locationIds) || !locationIds.length) {
          return res.status(400).json({ ok: false, error: 'Choose at least one location.' });
        }
        pedido = await revisarLocs(u, locationIds, lados);
        if (pedido.error) return res.status(pedido.codigo).json({ ok: false, error: pedido.error });
      }
      // ── Pausar el acceso, sin borrar (Axel, 2026-11-15) ──────────────
      //
      // "No eliminarlo, solamente quitarle el acceso". Lo hace Supabase:
      // un usuario bloqueado (ban) no puede entrar ni renovar la sesión,
      // así que una app abierta lo pierde en una hora como mucho. No se
      // toca nada más: el PIN, el rol, los permisos y las locaciones
      // siguen igual, y al devolverlo el mismo PIN vuelve a funcionar.
      // Quién y cuándo, en app_metadata.pausa, para que People lo diga.
      if (pausar !== undefined) {
        if (u.id === yo.id) return res.status(400).json({ ok: false, error: 'You can’t pause your own access.' });
        if (u.app_metadata.role === 'owner' && !esOwner) return res.status(403).json({ ok: false, error: 'Only an owner can pause an owner.' });
        const m0 = Object.assign({}, u.app_metadata || {});
        const quien = ((yo.user_metadata || {}).first_name || String(yo.email || '').split('@')[0] || '').trim();
        if (pausar) m0.pausa = { at: new Date().toISOString(), by: quien };
        else m0.pausa = null;   // null: Supabase mezcla app_metadata, y sin él la clave se quedaba
        // 100 años: Supabase no tiene "para siempre"; 'none' lo quita.
        const { error } = await supabase.auth.admin.updateUserById(u.id, { ban_duration: pausar ? '876000h' : 'none', app_metadata: m0 });
        if (error) throw error;
        u.app_metadata = m0;
      }
      if (pin !== undefined) {
        if (!BID.pinValido(pin)) return res.status(400).json({ ok: false, error: 'The PIN has to be 6 digits.' });
        // Ponerle el PIN cierra un alta pendiente: el código ya no sirve.
        const cambio = { password: String(pin) };
        // `alta: null`: Supabase mezcla app_metadata; sin el null la clave se queda.
        if (u.app_metadata.alta) cambio.app_metadata = Object.assign({}, u.app_metadata, { alta: null });
        const { error } = await supabase.auth.admin.updateUserById(u.id, cambio);
        if (error) throw error;
        if (cambio.app_metadata) u.app_metadata = cambio.app_metadata;
      }
      const m = u.app_metadata || {};
      let rolKey = m.role;
      if (role !== undefined || off !== undefined || on !== undefined) {
        const roles = await leerRoles().catch(() => []);
        rolKey = role !== undefined ? String(role) : m.role;
        if (!P.rol(rolKey, roles)) return res.status(400).json({ ok: false, error: 'Choose a role.' });
        // Dar o quitar Owner sólo lo hace un Owner.
        if ((rolKey === 'owner' || m.role === 'owner') && !esOwner) {
          return res.status(403).json({ ok: false, error: 'Only an owner can change an owner.' });
        }
        // Al cambiar de rol, las excepciones del rol de antes no valen: ni
        // lo quitado ni lo añadido.
        const nuevoRol = role !== undefined && rolKey !== m.role;
        const quitados = off !== undefined ? off : (nuevoRol ? [] : m.off);
        const mas = on !== undefined ? on : (nuevoRol ? [] : m.on);
        const { error } = await supabase.auth.admin.updateUserById(u.id, {
          app_metadata: Object.assign({}, m, metadata(rolKey, roles, quitados, mas))
        });
        if (error) throw error;
      }
      if (locationIds !== undefined) {
        if (pedido.filas) await guardarLados(supabase, u, pedido.filas);
        await darAcceso(u.id, locationIds, rolKey);
        if (pedido.filas) await limpiarLados(supabase, u.id, locationIds);
      } else if (role !== undefined && rolKey !== m.role) {
        // El rol también va en user_location_access, para que se vea.
        const { error } = await supabase.from('user_location_access').update({ role: rolKey }).eq('user_id', u.id);
        if (error) throw error;
      }
      return res.status(200).json({ ok: true });
    }

    if (accion === 'removePerson') {
      const { userId } = req.body || {};
      const u = await persona(userId);
      if (!u || (soloBartenders && u.app_metadata.role !== BID.ROL)) {
        return res.status(404).json({ ok: false, error: 'That person was not found.' });
      }
      if (u.id === yo.id) return res.status(400).json({ ok: false, error: 'You can’t remove yourself.' });
      if (u.app_metadata.role === 'owner' && !esOwner) return res.status(403).json({ ok: false, error: 'Only an owner can remove an owner.' });
      const no = await pasaDeLoMio(u, false);
      if (no) return res.status(403).json({ ok: false, error: no });
      const { error: accessError } = await supabase.from('user_location_access').delete().eq('user_id', u.id);
      if (accessError) throw accessError;
      // Borrado de verdad, no "suave" como deleteUser de arriba: así el
      // nombre queda libre y se puede volver a crear otro Billie.
      const { error } = await supabase.auth.admin.deleteUser(u.id);
      if (error) throw error;
      return res.status(200).json({ ok: true });
    }

    // ── Los roles: crearlos y cambiar sus permisos (sólo Owner) ─────────
    if (accion === 'saveRole') {
      if (!esOwner) return res.status(403).json({ ok: false, error: 'Only an owner can change roles.' });
      const { key, name, perms } = req.body || {};
      const nombre = String(name || '').trim();
      if (!nombre || nombre.length > 30) return res.status(400).json({ ok: false, error: 'Enter a name for the role.' });
      const clave = key ? String(key) : P.claveDe(nombre);
      if (!clave) return res.status(400).json({ ok: false, error: 'Enter a name for the role.' });
      if (clave === 'owner') return res.status(400).json({ ok: false, error: 'Owner can’t be changed.' });
      const roles = await leerRoles();
      // Un rol nuevo con el nombre de uno que ya existe pisaría al otro.
      if (!key && (roles.some(r => r.key === clave) || P.FABRICA[clave])) {
        return res.status(400).json({ ok: false, error: 'There is already a role called ' + nombre + '.' });
      }
      const lista = P.limpia(perms);
      const { error } = await supabase.from('roles').upsert(
        { account_id: ACCOUNT_ID, key: clave, name: nombre, perms: lista, updated_at: new Date().toISOString() },
        { onConflict: 'account_id,key' });
      if (error) throw error;
      // Quien ya tiene este rol recibe los permisos nuevos (menos sus
      // excepciones). Llegan con su próxima sesión: la de ahora dura una
      // hora como mucho.
      const nuevos = roles.filter(r => r.key !== clave).concat([{ key: clave, name: nombre, perms: lista }]);
      let cambiados = 0;
      for (const u of await todasLasPersonas()) {
        const m = u.app_metadata || {};
        if (m.role !== clave) continue;
        const { error: e2 } = await supabase.auth.admin.updateUserById(u.id, {
          app_metadata: Object.assign({}, m, metadata(clave, nuevos, m.off, m.on))
        });
        if (e2) throw e2;
        cambiados++;
      }
      return res.status(200).json({ ok: true, key: clave, people: cambiados });
    }

    if (accion === 'removeRole') {
      if (!esOwner) return res.status(403).json({ ok: false, error: 'Only an owner can change roles.' });
      const { key } = req.body || {};
      if (!key || P.FABRICA[key]) return res.status(400).json({ ok: false, error: 'Owner, Manager and Bartender can’t be removed.' });
      const usan = (await todasLasPersonas()).filter(u => u.app_metadata.role === key).length;
      if (usan) return res.status(400).json({ ok: false, error: usan + (usan === 1 ? ' person has' : ' people have') + ' this role. Give them another one first.' });
      const { error } = await supabase.from('roles').delete().eq('account_id', ACCOUNT_ID).eq('key', key);
      if (error) throw error;
      return res.status(200).json({ ok: true });
    }

    // ── Configuración global ───────────────────────────────────────────
    //
    // Va aquí y no en un endpoint nuevo por una razón práctica: Vercel
    // Hobby permite 12 funciones y estamos en 11. Un archivo más y el
    // despliegue vuelve a fallar, como paso el 20 de agosto.
    //
    // La escritura queda cubierta por la verificación de ADMIN_EMAIL de
    // arriba. La LECTURA no pasa por aquí: el navegador lee la tabla
    // directamente con la llave publica, porque la pantalla de entrada
    // necesita el fondo antes de que exista una sesion.
    if (action === 'setConfig') {
      // No hace falta comprobar el admin aqui: el endpoint entero ya
      // rechazo a cualquiera que no sea ADMIN_EMAIL al principio.
      const { key, value } = req.body || {};
      if (!key) return res.status(400).json({ ok: false, error: 'Missing key' });

      const ALLOWED = ['login_bg'];
      if (!ALLOWED.includes(key)) {
        return res.status(400).json({ ok: false, error: 'That key is not configurable' });
      }
      // La tabla es de lectura publica. Un limite de tamano evita que se
      // convierta en almacen de imagenes por accidente.
      if (value && String(value).length > 900000) {
        return res.status(400).json({ ok: false, error: 'That image is too large' });
      }

      if (value === null || value === '' || value === undefined) {
        const { error } = await supabase.from('app_config').delete().eq('key', key);
        if (error) throw error;
        return res.status(200).json({ ok: true, cleared: true });
      }

      const { error } = await supabase
        .from('app_config')
        .upsert({ key, value: String(value), updated_at: new Date().toISOString() }, { onConflict: 'key' });
      if (error) throw error;

      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ ok: false, error: "Unknown action" });
  } catch (err) {
    console.error('admin endpoint error:', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
};
