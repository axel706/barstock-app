#!/usr/bin/env node
/**
 * BarStock, HouStock o los dos, por persona y locación (src/acceso.js,
 * user_location_sides, migración 077; Axel, 2027-01-01: "con acceso sólo a
 * HouStock no ven las ventas del bar al cambiar de locación, sólo
 * locaciones").
 *
 *   1. Sin nada elegido, o sin la tabla, todo es como antes.
 *   2. Donde alguien no tiene BarStock no se pide nada del bar, diga la
 *      petición de qué locación habla o no.
 *   3. El lado de la app: sólo HouStock no llega a una pantalla del bar.
 *   4. People: lo que se guarda, para gente de PIN y cuentas de correo.
 *   5. El servidor niega también, no sólo la app.
 *   6. La migración no cambia nada de lo que hay.
 *
 *   node tools/test-accesos.js        (sin paquetes: no los necesita)
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), Module = require('module');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

const SB = 'https://x.supabase.co/rest/v1/';
const almacen = (o) => { const M = new Map(Object.entries(o || {})); return { M, getItem: k => (M.has(k) ? M.get(k) : null), setItem: (k, v) => M.set(k, String(v)), removeItem: k => M.delete(k) }; };
function app(filas, o) {
  o = Object.assign({ aqui: 'WB', yo: 'u1', invitado: false, guardado: {}, encendido: true }, o);
  const red = [], clases = new Set();
  const LS = almacen(Object.assign({ 'barstock.activeLocationName': o.aqui }, filas ? { bs_acceso: JSON.stringify({ u: o.de || 'u1', l: filas }) } : {}, o.guardado));
  const w = { console, URL, Response, Headers, Request, Promise, localStorage: LS, sessionStorage: almacen(),
    location: { href: 'https://app.test/', recargas: 0, reload() { this.recargas++; } },
    document: { addEventListener() {}, querySelector: () => null, getElementById: () => null, querySelectorAll: () => [], readyState: 'loading', documentElement: { classList: { toggle: (c, s) => (s ? clases.add(c) : clases.delete(c)) } } },
    fetch: async (u, op) => { red.push((op && op.method) || 'GET', String(u)); return new Response('[{"id":1}]', { status: 200 }); } };
  w.window = w;
  w.BarStockGuest = { id: () => o.yo, activo: () => o.invitado };
  w.BarStockGroceries = { estado: () => ({ hay: true, encendido: o.encendido }), lugar: () => 'fondo' };
  vm.createContext(w);
  vm.runInContext(leer('src/acceso.js'), w);
  vm.runInContext(leer('src/lado.js'), w);
  return { w, A: w.BarStockAcceso, L: w.BarStockLado, red, LS, clases };
}
const WB = (b, h) => ({ id: 'l-wb', n: 'WB', b, h }), CR = (b, h) => ({ id: 'l-cr', n: 'Crown', b, h });
const PANT = new Map([['home', {}], ['orders', {}], ['pour-iq', {}], ['more', { lado: 'ambos' }], ['settings', { lado: 'ambos' }], ['hou-home', { lado: 'house' }], ['groceries', { lado: 'house' }]]);

(async () => {
  grupo('1 · sin nada elegido, como antes');
  for (const [n, f] of [['sin leer nada todavía', null], ['con las filas de siempre', [WB(true, null), CR(true, null)]]]) {
    const { A, L, w, red } = app(f);
    prueba(n + ': el bar sí, y HouStock donde está encendido', !A.solo() && !A.sinBar('WB') && A.casa() && L.hay() && L.dos() && L.actual() === 'bar');
    await w.fetch(SB + 'inventory_items?location_id=eq.l-wb');
    prueba(n + ': lo del bar se pide como siempre', red.length === 2);
    prueba(n + ': el bartender invitado, sólo el bar', !app(f, { invitado: true }).L.hay());
  }
  {
    const { A } = app([WB(false, true)], { de: 'otra' });
    prueba('lo de otra persona que usó este teléfono no cuenta', !A.solo() && A.permitido(SB + 'inventory_items', 'GET'));
    prueba('apagado para alguien: sólo el bar, y su tarjeta no sale', (() => { const { L } = app([WB(true, false)]); return !L.hay() && L.enElBar({ contado: true }) === false && L.destino('home', PANT) === 'home'; })());
    prueba('un bartender con HouStock encendido lo tiene', app([WB(true, true)], { invitado: true }).L.dos());
  }

  grupo('2 · donde no hay BarStock, nada del bar');
  {
    const { w, A, red, clases } = app([WB(false, true), CR(true, null)]);
    const lee = async (u, op) => { const n = red.length, r = await w.fetch(u, op); return { salio: red.length > n, estado: r.status, j: await r.json().catch(() => null), r }; };
    prueba('sólo HouStock aquí, y el documento lo dice', A.solo() && clases.has('bs-solo-casa'));
    for (const t of ['inventory_items', 'toast_sales_days', 'vendor_orders', 'live_expected', 'una_tabla_nueva_del_bar']) {
      const r = await lee(SB + t + '?select=*');
      prueba(t + ': vacía y sin salir del teléfono', !r.salio && r.estado === 200 && Array.isArray(r.j) && !r.j.length && r.r.headers.get('content-range') === '*/0');
    }
    prueba('un solo objeto contesta que no hay', (await lee(SB + 'inventory_items?id=eq.1', { headers: { Accept: 'application/vnd.pgrst.object+json' } })).j.code === 'PGRST116');
    const e = await lee(SB + 'vendor_orders', { method: 'POST', body: '{}' });
    prueba('escribir, no', !e.salio && e.estado === 403);
    prueba('una función del servidor con nombre de otra tabla, tampoco', !(await lee(SB + 'rpc/groceries_items', { method: 'POST', body: '{}' })).salio);
    for (const u of ['/api/integrations?provider=toast&action=sales', '/api/marginedge?x=1', '/api/backup', '/api/daily-report']) prueba(u.split('?')[0] + (/toast/.test(u) ? ' (Toast)' : '') + ': no', !(await lee(u, { method: 'POST', body: '{}' })).salio);
    for (const u of [SB + 'groceries_items?location_id=eq.l-wb', SB + 'house_counts', SB + 'locations', SB + 'user_location_access', SB + 'user_location_sides', SB + 'location_settings', SB + 'sender_profile', '/api/send-order', '/api/admin', '/api/integrations?provider=push', 'https://x.supabase.co/auth/v1/user']) {
      prueba('sí pasa: ' + u.replace(SB, '').replace(/\?.*(provider=\w+)?$/, ' $1'), (await lee(u)).salio);
    }
    prueba('las ventas de Crown, donde sí tiene el bar, pasan', (await lee(SB + 'toast_sales_days?location_id=eq.l-cr')).salio);
    prueba('las de las dos juntas, no', !(await lee(SB + 'toast_sales_days?location_id=in.(l-cr,l-wb)')).salio);
    prueba('por el nombre de la locación en el cuerpo, igual', !(await lee('/api/integrations', { method: 'POST', body: '{"provider":"toast","locationName":"WB"}' })).salio && (await lee('/api/integrations', { method: 'POST', body: '{"provider":"toast","locationName":"Crown"}' })).salio);
    const B = app([WB(false, true), CR(true, null)], { aqui: 'Crown' });
    prueba('desde Crown, las ventas de WB tampoco', !B.A.solo() && !B.A.permitido(SB + 'toast_sales_days?location_id=eq.l-wb', 'GET') && B.A.permitido(SB + 'toast_sales_days?select=*', 'GET'));
    const A2 = app([WB(false, true), Object.assign(CR(true, null), { t: 'aaaa-cr' })], { aqui: 'Crown' }).A, pide = (q) => A2.permitido('/api/integrations?provider=toast', 'POST', JSON.stringify(q));
    prueba('una locación que no está en su lista no es un sí', !A2.permitido(SB + 'toast_sales_days?location_id=eq.inventada', 'GET') && !pide({ action: 'sales', params: { locationId: 'inventada' } }));
    prueba('ni con el restaurante de WB y el id de Crown', !pide({ action: 'sales', params: { locationId: 'l-cr', restaurante: 'bbbb-wb' } }) && pide({ action: 'sales', params: { locationId: 'l-cr', restaurante: 'AAAA-CR' } }));
    prueba('"todas menos ésta" tampoco, ni dentro de un or', !A2.permitido(SB + 'toast_sales_days?location_id=neq.l-cr', 'GET') && !A2.permitido(SB + 'transfers?or=(from_location.eq.Crown,to_location.eq.WB)', 'GET') && A2.permitido(SB + 'transfers?or=(from_location.eq.Crown,to_location.eq.Crown)', 'GET'));
    prueba('el número de TripleSeat no se confunde con una locación', A2.permitido('/api/integrations', 'POST', JSON.stringify({ provider: 'tripleseat', action: 'eventos', params: { location_id: '15361' } })));
    const ch = A.sinCanales({ channel: () => 'de verdad' });
    prueba('ni avisos en vivo del bar', typeof ch.channel().on().subscribe === 'function' && B.A.sinCanales({ channel: () => 'de verdad' }).channel() === 'de verdad');
  }
  {
    const { A, w, LS } = app([WB(true, null)]);
    A.guardar('u1', [{ locationId: 'l-wb', name: 'WB', bar: true, house: null }]);
    prueba('leer lo mismo no recarga', w.location.recargas === 0);
    A.guardar('u1', [{ locationId: 'l-wb', name: 'WB', bar: false, house: true }]);
    prueba('si le quitan el bar, la app se recarga una vez', w.location.recargas === 1 && /"b":false/.test(LS.getItem('bs_acceso')));
    LS.removeItem('bs_acceso');
    A.guardar('u1', [{ locationId: 'l-wb', name: 'WB', bar: true, house: null }]); LS.removeItem('bs_acceso');
    const n = w.location.recargas; A.guardar('u1', [{ locationId: 'l-wb', name: 'WB', bar: false, house: true }]);
    prueba('y no en bucle si este teléfono no guarda', w.location.recargas - n <= 1);
  }

  grupo('3 · de qué lado está la app');
  {
    const { L } = app([WB(false, true)], { guardado: { bs_lado: 'bar' } });
    prueba('sólo HouStock: en HouStock desde que abre', L.solo() && !L.dos() && L.actual() === 'house');
    prueba('pedir una pantalla del bar se queda en su Home', ['home', 'orders', 'pour-iq', 'no-existe'].every(x => L.destino(x, PANT) === 'hou-home'));
    prueba('lo suyo, More y Settings, sí', ['groceries', 'more', 'settings', 'hou-home'].every(x => L.destino(x, PANT) === x));
    L.fijar('bar');
    prueba('y no se puede cambiar', L.actual() === 'house');
    prueba('apagado en la locación: sigue sin ver el bar', (() => { const x = app([WB(false, true)], { encendido: false }).L; return !x.hay() && x.actual() === 'house' && x.destino('home', PANT) === 'hou-home'; })());
  }
  {
    // La pantalla de entrada (index.html) contesta lo mismo que lado.js.
    const X = leer('index.html'), f = /window\.__bsHou = function\(loc\)\{[\s\S]*?\n  \};/.exec(X)[0];
    const hou = (filas, o) => { const { w } = app(filas, Object.assign({}, o, { guardado: Object.assign({ bs_lado: 'house', bs_groceries_WB: '{"encendido":true}' }, (o || {}).guardado) })); w.matchMedia = () => ({ matches: true }); vm.runInContext(f, w); return w.__bsHou('WB'); };
    prueba('“Opening…”: el último lado', hou(null) === true && hou(null, { guardado: { bs_lado: 'bar' } }) === false);
    prueba('un bartender invitado, BarStock', hou(null, { invitado: true }) === false);
    prueba('sólo HouStock, HouStock; apagado, BarStock', hou([WB(false, true)], { guardado: { bs_lado: 'bar' } }) === true && hou([WB(true, false)]) === false);
    const en = s => X.indexOf('src="src/' + s + '.js');
    prueba('el candado, antes que nada que pida datos', en('guest') < en('acceso') && en('acceso') < en('supabase-client') && en('acceso') < en('lado'));
  }

  grupo('4 · leer los lados');
  {
    const lee = async (resp, sin, antes) => {
      const { w, A, LS } = app(antes || null);
      const t = n => { const q = { select: () => q, eq: () => q, order: () => q, then: f => f(n === 'user_location_sides' ? resp : { data: [{ role: 'manager', account_id: 'a', location_id: 'l-wb', locations: { name: 'WB' } }, { role: 'manager', account_id: 'a', location_id: 'l-cr', locations: { name: 'Crown' } }], error: null }) }; return q; };
      w.BarStockSupabase = { getClient: async () => ({ from: t, auth: { getUser: async () => ({ data: { user: { id: 'u1', app_metadata: { sin_bar: sin } } } }) } }) };
      vm.runInContext(leer('src/location-access.js'), w);
      return { l: await w.BarStockLocationAccess.getAllowedLocations(), A, LS };
    };
    const a = (await lee({ data: null, error: { code: 'PGRST205', message: 'Could not find the table' } })).l;
    prueba('sin la tabla: las mismas locaciones, con el bar', a.length === 2 && a.every(x => x.bar === true && x.house === null));
    const b = (await lee({ data: [{ location_id: 'l-wb', bar: false, house: true }], error: null })).l;
    prueba('una lectura buena sí devuelve BarStock', (await lee({ data: [], error: null }, undefined, [WB(false, true)])).l[0].bar === true);
    prueba('con una fila: la suya, y la otra como siempre', b[0].bar === false && b[0].house === true && b[1].bar === true && b[1].house === null);
    for (const e of [{ code: '500', message: 'timeout' }, { code: 'PGRST002', message: 'Could not query the database for the schema cache. Retrying.' }]) {
      const { l: c, LS } = await lee({ data: null, error: e }, ['l-wb']);
      prueba('si falla (' + e.code + '): vale lo apuntado en su cuenta, y eso guarda el teléfono', c[0].bar === false && c[1].bar === true && /"id":"l-wb","n":"WB","b":false/.test(LS.getItem('bs_acceso')));
      const { l: sm, LS: s2 } = await lee({ data: null, error: e }, undefined, [WB(false, true)]);
      prueba('sin apuntar en la cuenta (' + e.code + '): se queda lo último que supo el teléfono', sm[0].bar === false && sm[0].house === true && sm[1].bar === true && /"id":"l-wb","n":"WB","b":false/.test(s2.getItem('bs_acceso')));
      prueba('y a quien no tiene límite no se le inventa', (await lee({ data: null, error: e }, undefined, [WB(true, null)])).l.every(x => x.bar));
    }
  }

  grupo('5 · People guarda');
  process.env.SUPABASE_URL = 'https://sb.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'srv';
  const P = require(path.join(RAIZ, 'src/permisos.js'));
  const AXEL = (/ADMIN_EMAIL\s*=[^'"]*['"]([^'"]+@[^'"]+)['"]/.exec(leer('api/admin.js')) || [])[1];
  const meta = r => ({ role: r, off: [], on: [], perms: P.efectivos(r, null, [], []) });
  const db = { tabla: true, orden: [] };
  const nueva = () => {
    db.tabla = true; db.roto = false; db.orden = [];
    db.users = [{ id: 'axel', email: AXEL, app_metadata: {}, user_metadata: {} }, { id: 'correo', email: 'c@example.com', app_metadata: {}, user_metadata: {} },
      { id: 'theo', email: 'theo@bartenders.barstockpro.com', app_metadata: meta('manager'), user_metadata: { first_name: 'Theo' } }, { id: 'own', email: 'own@bartenders.barstockpro.com', app_metadata: meta('owner'), user_metadata: { first_name: 'Own' } }];
    db.t = { locations: [{ id: 'cr', name: 'The Crown', account_id: 'wjm-hospitality', toast_restaurant_guid: 'AAAA-CR' }, { id: 'wb', name: "Will's & Bill's", account_id: 'wjm-hospitality', toast_restaurant_guid: 'bbbb-wb' }],
      location_settings: [{ location_id: 'cr', marginedge_unit_id: 111 }, { location_id: 'wb', marginedge_unit_id: '222' }], groceries_settings: [{ location_id: 'wb', enabled: true }, { location_id: 'cr', enabled: false }],
      user_location_access: [{ user_id: 'axel', location_id: 'cr', role: 'admin' }, { user_id: 'correo', location_id: 'cr', role: 'staff' }, { user_id: 'theo', location_id: 'cr', role: 'manager' }, { user_id: 'theo', location_id: 'wb', role: 'manager' }], user_location_sides: [] };
  };
  const from = n => {
    const fs_ = [], q = {};
    const falta = () => n === 'user_location_sides' && !db.tabla;
    const roto = () => n === 'user_location_sides' && db.roto;
    const pasa = r => fs_.every(f => f(r));
    const caida = () => (db.sinLeer || []).indexOf(n) >= 0;
    Object.assign(q, { select: () => q, order: () => q, limit: () => q, maybeSingle: async () => ({ data: (db.t[n] || []).find(pasa) || null, error: null }), single: async () => ({ data: (db.t[n] || []).find(pasa) || null, error: null }),
      eq: (c, v) => { fs_.push(r => r[c] === v); return q; }, in: (c, v) => { fs_.push(r => v.includes(r[c])); return q; },
      delete: () => { q._d = true; return q; }, update: o => { q._u = o; return q; },
      insert: async f => { db.orden.push('+' + n); (db.t[n] = db.t[n] || []).push(...[].concat(f)); return { error: null }; },
      upsert: async f => { if (roto()) return { error: { code: '57014', message: 'timeout' } }; if (falta()) return { error: { code: 'PGRST205', message: 'Could not find the table' } }; db.orden.push('^' + n); for (const x of [].concat(f)) { db.t[n] = (db.t[n] || []).filter(r => !(r.user_id === x.user_id && r.location_id === x.location_id)); db.t[n].push(x); } return { error: null }; },
      then: res => { if (caida() && !q._d && !q._u) return res({ data: null, error: { code: '57014', message: 'timeout' } }); if (roto()) return res({ data: null, error: db.roto === 2 ? { code: 'PGRST002', message: 'Could not query the database for the schema cache. Retrying.' } : { code: '57014', message: 'canceling statement due to statement timeout' } }); if (falta()) return res({ data: null, error: { code: 'PGRST205', message: 'Could not find the table' } });
        const T = db.t[n] || []; if (q._d) { db.orden.push('-' + n); db.t[n] = T.filter(r => !pasa(r)); return res({ error: null }); } if (q._u) { T.filter(pasa).forEach(r => Object.assign(r, q._u)); return res({ error: null }); } return res({ data: T.filter(pasa), error: null }); } });
    return q;
  };
  const cliente = { from, rpc: async () => ({ data: null, error: null }), auth: { getUser: async t => ({ data: { user: db.users.find(u => u.id === t) || null }, error: null }), admin: {
    listUsers: async () => ({ data: { users: db.users.slice() }, error: null }), getUserById: async id => { const u = db.users.find(x => x.id === id); return { data: { user: u ? structuredClone(u) : null }, error: null }; },
    createUser: async o => { const u = Object.assign({ id: 'n' + db.users.length, app_metadata: {}, user_metadata: {} }, o); db.users.push(u); return { data: { user: u }, error: null }; },
    updateUserById: async (id, o) => { const u = db.users.find(x => x.id === id);
      // Como Supabase: app_metadata se mezcla, y sólo null borra una clave.
      if (o.app_metadata) { o = Object.assign({}, o, { app_metadata: Object.assign({}, u.app_metadata, o.app_metadata) }); for (const k of Object.keys(o.app_metadata)) if (o.app_metadata[k] === null) delete o.app_metadata[k]; }
      Object.assign(u, o); return { data: { user: u }, error: null }; }, deleteUser: async id => { db.users = db.users.filter(u => u.id !== id); return { error: null }; } } } };
  const correos = [];   // lo que Resend habría mandado
  const cargar = Module._load;
  Module._load = function (q) { return q === '@supabase/supabase-js' ? { createClient: () => cliente } : q === 'resend' ? { Resend: class { constructor() { this.emails = { send: async m => { correos.push(m); return { data: { id: 'm' } }; } }; } } } : cargar.apply(this, arguments); };
  const admin = require(path.join(RAIZ, 'api/admin.js'));
  const llamar = async (t, action, c) => { let codigo = 0, s = null; const r = { setHeader() {}, status(x) { codigo = x; return this; }, json(j) { s = j; return this; }, end() { return this; } };
    await admin({ method: 'POST', headers: { authorization: 'Bearer ' + t, host: db.host }, body: Object.assign({ action }, c) }, r); return Object.assign({ codigo }, s); };
  const filas = (n, u) => db.t[n].filter(r => r.user_id === u).map(r => r.location_id + ':' + (n === 'user_location_sides' ? r.bar + '/' + r.house : r.role)).sort().join(' ');
  {
    nueva();
    let l = await llamar('axel', 'listPeople'), th = l.people.find(p => p.id === 'theo');
    prueba('con la tabla: lo dice, y sin filas cada una como siempre', l.lados === true && th.access.every(a => a.bar === true && a.house === null));
    prueba('las cuentas de correo traen sus locaciones igual', l.cuentas.find(c => c.id === 'correo').access[0].bar === true);
    l = await llamar('axel', 'listLocations');
    prueba('dónde está encendido HouStock', l.locations.find(x => x.id === 'wb').houstock === true && l.locations.find(x => x.id === 'cr').houstock === false);
    db.tabla = false; l = await llamar('axel', 'listPeople');
    prueba('sin la tabla: la misma lista, sin switches', l.ok && l.lados === false && l.people.length === 2);
    const r = await llamar('axel', 'setPerson', { userId: 'theo', locationIds: ['cr'] });
    prueba('y guardar locaciones como hoy sigue funcionando', r.ok && filas('user_location_access', 'theo') === 'cr:manager');
    const m = await llamar('axel', 'setPerson', { userId: 'theo', locationIds: ['cr', 'wb'], lados: { cr: { bar: true, house: null }, wb: { bar: false, house: true } } }).catch(e => ({ ok: false, error: String(e) }));
    prueba('pedir lados sin la tabla no da el acceso a medias', !m.ok && filas('user_location_access', 'theo') === 'cr:manager', JSON.stringify(m));
  }
  {
    nueva();
    const r = await llamar('axel', 'setPerson', { userId: 'theo', locationIds: ['cr', 'wb'], lados: { cr: { bar: true, house: null }, wb: { bar: false, house: true } } });
    prueba('dos switches a la vez', r.ok && filas('user_location_sides', 'theo') === 'cr:true/null wb:false/true' && filas('user_location_access', 'theo') === 'cr:manager wb:manager', filas('user_location_sides', 'theo'));
    prueba('primero qué abre, después el acceso: nunca el bar por un fallo a medias', db.orden[0] === '^user_location_sides');
    await llamar('axel', 'setPerson', { userId: 'theo', locationIds: ['cr', 'wb'] });
    prueba('guardar sin decir los lados (un People viejo) no los pierde', filas('user_location_sides', 'theo') === 'cr:true/null wb:false/true');
    await llamar('axel', 'setPerson', { userId: 'theo', role: 'bartender' });
    prueba('cambiar el rol tampoco', filas('user_location_sides', 'theo') === 'cr:true/null wb:false/true');
    await llamar('axel', 'setPerson', { userId: 'theo', locationIds: ['cr'], lados: { cr: { bar: true, house: false } } });
    prueba('quitar la locación limpia lo suyo', filas('user_location_sides', 'theo') === 'cr:true/false');
    for (const [n, la] of [['los dos apagados', { cr: { bar: false, house: false } }], ['bar apagado sin decir HouStock', { cr: { bar: false, house: null } }], ['sin decir nada de esa locación', {}], ['un valor raro', { cr: { bar: 'yes', house: true } }]]) {
      const x = await llamar('axel', 'setPerson', { userId: 'theo', locationIds: ['cr'], lados: la });
      prueba(n + ': no se guarda', !x.ok && x.codigo === 400 && filas('user_location_sides', 'theo') === 'cr:true/false');
    }
  }
  {
    nueva();
    const r = await llamar('axel', 'setAccountAccess', { userId: 'correo', locationIds: ['cr', 'wb'], lados: { cr: { bar: true, house: null }, wb: { bar: false, house: true } } });
    prueba('una cuenta de correo: gana WB sólo con HouStock y su rol queda', r.ok && filas('user_location_access', 'correo') === 'cr:staff wb:staff' && /wb:false\/true/.test(filas('user_location_sides', 'correo')));
    prueba('sin tocar a nadie más', filas('user_location_access', 'axel') === 'cr:admin');
    prueba('sin ninguna locación, no', !(await llamar('axel', 'setAccountAccess', { userId: 'correo', locationIds: [], lados: {} })).ok);
    prueba('a una persona de PIN no se llega por aquí', (await llamar('axel', 'setAccountAccess', { userId: 'theo', locationIds: ['cr'], lados: { cr: { bar: true, house: null } } })).codigo === 404);
    const o = await llamar('own', 'setAccountAccess', { userId: 'correo', locationIds: ['cr'], lados: { cr: { bar: true, house: null } } });
    prueba('sólo Axel', !o.ok && filas('user_location_access', 'correo') === 'cr:staff wb:staff');
  }
  {
    nueva();
    const r = await llamar('axel', 'createPerson', { name: 'Nadia', pin: '482913', role: 'manager', locationIds: ['wb'], lados: { wb: { bar: false, house: true } } });
    const n = db.users[db.users.length - 1];
    prueba('una persona nueva sólo de HouStock', r.ok && filas('user_location_sides', n.id) === 'wb:false/true' && filas('user_location_access', n.id) === 'wb:manager', JSON.stringify(r));
  }

  grupo('5b · el correo de bienvenida dice lo que abre');
  {
    const clave = process.env.RESEND_API_KEY; process.env.RESEND_API_KEY = 'k-test';
    const alta = async (nombre, role, lados) => { correos.length = 0; const r = await llamar('axel', 'createPerson', { name: nombre, role, locationIds: Object.keys(lados), lados, email: 'x@example.com', quien: 'Axel' }); return Object.assign({ r }, correos[0]); };
    nueva();
    db.host = 'app.barstockpro.com';
    const H = await alta('Hana', 'manager', { wb: { bar: false, house: true } });
    prueba('sólo HouStock: asunto, bienvenida, quién lo manda y su dirección', H.r.ok && H.subject === 'Your HouStock account is ready, Hana' && /^HouStock </.test(H.from) && /welcome to HouStock</.test(H.html) && H.html.includes('/houstock?alta=Hana') && !/BarStock/.test(H.html), H.subject + ' ' + H.from);
    db.host = 'barstock-app-git-develop-x.vercel.app';
    const Hd = await alta('Hedy', 'manager', { wb: { bar: false, house: true } });
    prueba('desde develop, lo mismo sin un enlace que main no tiene', /HouStock account/.test(Hd.subject) && Hd.html.includes('.com/?alta=Hedy') && !/\/houstock/.test(Hd.html));
    db.host = 'app.barstockpro.com';
    const D = await alta('Dora', 'manager', { wb: { bar: true, house: true } });
    prueba('los dos en la misma: los dos', /BarStock and HouStock account/.test(D.subject) && /^BarStock & HouStock </.test(D.from) && D.html.includes('.com/?alta=Dora'), D.subject);
    const M = await alta('Mila', 'manager', { cr: { bar: true, house: null }, wb: { bar: false, house: true } });
    prueba('BarStock en una y HouStock en otra: los dos, y dice dónde', /BarStock and HouStock account/.test(M.subject) && /The Crown: BarStock · Will's &amp; Bill's: HouStock/.test(M.html));
    const B = await alta('Beto', 'manager', { cr: { bar: true, house: null } });
    prueba('sólo BarStock: ni una palabra de HouStock', B.subject === 'Your BarStock account is ready, Beto' && /^BarStock </.test(B.from) && !/HouStock|houstock/.test(B.html));
    const ap = await alta('Anai', 'manager', { wb: { bar: true, house: false } });
    prueba('con HouStock apagado, tampoco', !/HouStock/.test(ap.html) && ap.r.ok);
    // Sin decirlo, lo mismo que enseña People.
    prueba('sin elegir, donde está encendido: los dos; a un bartender, no', /and HouStock/.test((await alta('Saul', 'manager', { wb: { bar: true, house: null } })).subject) && !/HouStock/.test((await alta('Sole', 'bartender', { wb: { bar: true, house: null } })).subject));
    const h = db.users.find(u => (u.user_metadata || {}).first_name === 'Hana');
    correos.length = 0;
    const r2 = await llamar('axel', 'nuevoCodigo', { userId: h.id, enviar: true });
    prueba('"Email a new code" también, a quien ya estaba', r2.ok && correos.length === 1 && /HouStock account/.test(correos[0].subject) && !/BarStock/.test(correos[0].html));
    await llamar('axel', 'setPerson', { userId: h.id, locationIds: ['wb'], lados: { wb: { bar: true, house: true } } });
    correos.length = 0; await llamar('axel', 'nuevoCodigo', { userId: h.id, enviar: true });
    prueba('y si después le dan BarStock, el siguiente dice los dos', /BarStock and HouStock/.test(correos[0].subject));
    // Una lectura que falla no puede darle la bienvenida al lado que no es:
    // el correo no sale, y People enseña el código y el porqué.
    nueva();
    const id = {};
    for (const [n, role, la] of [['Bert', 'bartender', { wb: { bar: false, house: true } }], ['Hugo', 'manager', { wb: { bar: false, house: true } }], ['Bria', 'manager', { wb: { bar: true, house: false } }]]) id[n] = (await alta(n, role, la)).r.userId;
    for (const [que, tablas, n] of [['los switches, a un bartender sólo de HouStock', ['user_location_sides'], 'Bert'], ['los switches y las locaciones, a quien sólo tiene HouStock', ['user_location_sides', 'user_location_access'], 'Hugo'],
      ['los switches, a quien tiene HouStock apagado', ['user_location_sides'], 'Bria'], ['sus locaciones', ['user_location_access'], 'Hugo'], ['los nombres de las locaciones', ['locations'], 'Hugo']]) {
      correos.length = 0; db.sinLeer = tablas;
      const r = await llamar('axel', 'nuevoCodigo', { userId: id[n], enviar: true });
      db.sinLeer = [];
      prueba('sin poder leer ' + que + ': no sale, y queda el código', r.ok && /^\d{6}$/.test(r.code) && !correos.length && !r.enviado && /couldn.t check whether they open/.test(r.envioError), JSON.stringify(r));
    }
    correos.length = 0; db.sinLeer = ['groceries_settings'];
    const g = await llamar('axel', 'createPerson', { name: 'Gina', role: 'manager', locationIds: ['wb'], lados: { wb: { bar: true, house: null } }, email: 'x@example.com' });
    prueba('sin saber dónde está encendido HouStock: se crea, sin correo y con su código', g.ok && /^\d{6}$/.test(g.code) && !correos.length && !!g.envioError);
    db.sinLeer = [];
    db.roto = true;
    const lp = await llamar('axel', 'listPeople'), de = x => lp.people.find(p => p.id === id[x]).access[0];
    prueba('People sin los switches: quien sólo tiene HouStock sigue diciéndolo', lp.ok && lp.lados === false && lp.ladosMal === true && de('Hugo').bar === false && de('Hugo').house === true && de('Bria').bar === true && de('Bria').house === null, JSON.stringify(de('Hugo')));
    db.roto = false;
    if (clave === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = clave;
  }

  grupo('6 · quién puede cambiar qué (revisión del 2027-01-02)');
  {
    // Gil es Manager con "People and roles": BarStock sólo en Crown, HouStock sólo en WB.
    const conGil = () => { nueva(); db.users.push({ id: 'gil', email: 'gil@bartenders.barstockpro.com', app_metadata: Object.assign(meta('manager'), { perms: meta('manager').perms.concat(['personas']), sin_bar: ['wb'] }), user_metadata: { first_name: 'Gil' } });
      db.t.locations.push({ id: 'jk', name: 'The Jockey', account_id: 'wjm-hospitality' });
      db.t.user_location_access.push({ user_id: 'gil', location_id: 'cr', role: 'manager' }, { user_id: 'gil', location_id: 'wb', role: 'manager' }, { user_id: 'own', location_id: 'cr', role: 'owner' });
      db.t.user_location_sides.push({ user_id: 'gil', location_id: 'cr', bar: true, house: false }, { user_id: 'gil', location_id: 'wb', bar: false, house: true }); };
    const foto = () => JSON.stringify([db.t.user_location_access, db.t.user_location_sides, db.users]);
    const S = (bar, house) => ({ bar, house });
    const niega = async (n, quien, accion, c) => { conGil(); const a = foto(), r = await llamar(quien, accion, c); prueba(n, !r.ok && (r.codigo === 403 || r.codigo === 400) && foto() === a, JSON.stringify(r)); };
    await niega('no se devuelve BarStock a sí mismo', 'gil', 'setPerson', { userId: 'gil', locationIds: ['cr', 'wb'], lados: { cr: S(true, false), wb: S(true, true) } });
    await niega('ni se da una locación que no tiene', 'gil', 'setPerson', { userId: 'gil', locationIds: ['cr', 'wb', 'jk'] });
    await niega('ni manda lados sueltos', 'gil', 'setPerson', { userId: 'gil', lados: { wb: S(true, true) } });
    await niega('no crea a nadie en una que no tiene', 'gil', 'createPerson', { name: 'Zed', pin: '482913', role: 'manager', locationIds: ['jk'] });
    await niega('ni con BarStock donde él no lo tiene', 'gil', 'createPerson', { name: 'Zed', pin: '482913', role: 'manager', locationIds: ['wb'], lados: { wb: S(true, true) } });
    await niega('ni sin decir los lados, que es con BarStock', 'gil', 'createPerson', { name: 'Zed', pin: '482913', role: 'manager', locationIds: ['wb'] });
    await niega('no le da a otro lo que no tiene', 'gil', 'setPerson', { userId: 'theo', locationIds: ['cr', 'wb', 'jk'] });
    await niega('ni HouStock donde lo tiene apagado', 'gil', 'createPerson', { name: 'Zed', pin: '482913', role: 'manager', locationIds: ['cr'], lados: { cr: S(true, true) } });
    await niega('ni le quita BarStock a otro donde él no lo tiene', 'gil', 'setPerson', { userId: 'theo', locationIds: ['cr', 'wb'], lados: { cr: S(true, null), wb: S(false, true) } });
    await niega('a un Owner no lo deja sin las suyas', 'gil', 'setPerson', { userId: 'own', locationIds: ['wb'], lados: { wb: S(false, true) } });
    conGil();
    let r = await llamar('gil', 'createPerson', { name: 'Ana', pin: '482913', role: 'manager', locationIds: ['wb'], lados: { wb: S(false, true) } });
    prueba('sí crea a alguien sólo de HouStock en WB', r.ok && filas('user_location_sides', db.users[db.users.length - 1].id) === 'wb:false/true', JSON.stringify(r));
    r = await llamar('gil', 'createPerson', { name: 'Bea', pin: '482913', role: 'manager', locationIds: ['cr'], lados: { cr: S(true, null) } });
    prueba('en Crown, con BarStock; HouStock, que él no tiene, queda apagado', r.ok && filas('user_location_sides', db.users[db.users.length - 1].id) === 'cr:true/false');
    r = await llamar('gil', 'setPerson', { userId: 'theo', locationIds: ['wb'] });
    prueba('le quita Crown a Theo, que es suya, y WB se queda como estaba', r.ok && filas('user_location_access', 'theo') === 'wb:manager');
    conGil(); db.t.user_location_access.push({ user_id: 'theo', location_id: 'jk', role: 'manager' });
    r = await llamar('gil', 'setPerson', { userId: 'theo', locationIds: ['wb', 'jk'] });
    prueba('una ajena que ya tenía no estorba si no cambia', r.ok && filas('user_location_access', 'theo') === 'jk:manager wb:manager', JSON.stringify(r));
    r = await llamar('gil', 'listLocations');
    const pu = id => JSON.stringify((r.locations.find(l => l.id === id) || {}).puedes);
    prueba('People sabe cuáles enseñar quietos', pu('cr') === '{"bar":true,"house":false}' && pu('wb') === '{"bar":false,"house":true}' && pu('jk') === '{"bar":false,"house":false}' && !('puedes' in (await llamar('axel', 'listLocations')).locations[0]));

    // El PIN de otro es entrar como él (revisión del 2027-01-02, segunda vuelta).
    const mandoDe = (acc, lad, perms, rol) => { conGil(); db.users.push({ id: 'lu', email: 'lu@bartenders.barstockpro.com', app_metadata: Object.assign(meta(rol || 'manager'), perms ? { perms } : {}, { alta: { h: 'x', exp: '2099-01-01T00:00:00Z' } }), user_metadata: { first_name: 'Lu' } });
      acc.forEach(id => db.t.user_location_access.push({ user_id: 'lu', location_id: id, role: 'manager' })); lad.forEach(([id, bar, house]) => db.t.user_location_sides.push({ user_id: 'lu', location_id: id, bar, house })); };
    const como = async (n, prep, quien, accion, si) => { prep(); const a = foto(), c = accion === 'setPerson' ? { userId: 'lu', pin: '999999' } : { userId: 'lu' }, x = await llamar(quien, accion, c); prueba(n, si ? x.ok : x.codigo === 403 && foto() === a, JSON.stringify(x)); };
    const suya = () => mandoDe(['cr'], [['cr', true, false]]);
    for (const ac of ['setPerson', 'nuevoCodigo']) {
      const q = ac === 'setPerson' ? 'PIN: ' : 'código nuevo: ';
      await como(q + 'de alguien con lo mismo o menos, sí', suya, 'gil', ac, true);
      await como(q + 'si trabaja donde él no, no', () => mandoDe(['cr', 'jk'], [['cr', true, false]]), 'gil', ac, false);
      await como(q + 'si tiene BarStock donde él no, no', () => mandoDe(['wb'], [['wb', true, true]]), 'gil', ac, false);
      await como(q + 'si tiene HouStock donde él no, no', () => mandoDe(['cr'], [['cr', true, true]]), 'gil', ac, false);
      await como(q + 'si puede algo que él no, no', () => mandoDe(['cr'], [['cr', true, false]], P.TODOS), 'gil', ac, false);
      await como(q + 'un Owner, a cualquiera', () => mandoDe(['cr', 'jk'], [], P.TODOS), 'own', ac, true);
    }
    await como('quitar a alguien de lo suyo, sí', suya, 'gil', 'removePerson', true);
    await como('quitar a quien también trabaja donde él no, no', () => mandoDe(['cr', 'jk'], [['cr', true, false]]), 'gil', 'removePerson', false);
    conGil();
    prueba('su propio PIN, siempre', (await llamar('gil', 'setPerson', { userId: 'gil', pin: '999999' })).ok);
    prueba('dar permisos sigue como Axel lo pidió', (await llamar('gil', 'setPerson', { userId: 'theo', on: ['time_machine'] })).ok);

    await niega('un Owner no se apaga su BarStock', 'own', 'setPerson', { userId: 'own', locationIds: ['cr'], lados: { cr: S(false, true) } });
    await niega('ni quitándose la locación', 'own', 'setPerson', { userId: 'own', locationIds: ['wb'] });
    await niega('Axel tampoco, en su cuenta', 'axel', 'setAccountAccess', { userId: 'axel', locationIds: ['cr', 'wb'], lados: { cr: S(false, true), wb: S(true, null) } });
    conGil();
    prueba('pero sí se añade una, y se cambia HouStock', (await llamar('axel', 'setAccountAccess', { userId: 'axel', locationIds: ['cr', 'wb'], lados: { cr: S(true, false), wb: S(true, true) } })).ok && filas('user_location_sides', 'axel') === 'cr:true/false wb:true/true');
    prueba('y a otro Owner se lo puede cambiar Axel', (await llamar('axel', 'setPerson', { userId: 'own', locationIds: ['cr'], lados: { cr: S(false, true) } })).ok);
  }

  grupo('7 · el servidor también');
  {
    const N = leer('lib/push.js');
    prueba('respaldos y MarginEdge preguntan antes de leer', /negarSinBar\(supabase, user, \{ de: 'backup'/.test(leer('api/backup.js')) && /negarSinBar\(supabase, userData\.user, \{ de: 'marginedge'/.test(leer('api/marginedge.js')));
    prueba('los avisos de ventas no le llegan', (N.match(/await sinBarMio\(/g) || []).length === 2 && /await sinBarEntre\(s, locId/.test(N));
    const { negarSinBar, sesion } = require(path.join(RAIZ, 'lib/integracion.js'));
    const limpia = () => { nueva(); db.t.user_location_sides = [{ user_id: 'theo', location_id: 'wb', bar: false, house: true }]; process.env.TOAST_RESTAURANT_GUID = 'aaaa-cr'; };
    limpia();
    const puede = async (quien, de, action, params) => (await negarSinBar(cliente, db.users.find(u => u.id === quien), { de, action, params })) === null;
    // Lo que encontró la revisión: un locationId inventado, y los datos por el otro campo.
    for (const [n, de, ac, malo, bueno] of [
      ['Toast', 'toast', 'sales', { locationId: 'inventado', restaurante: 'bbbb-wb' }, { locationId: 'cr', restaurante: 'AAAA-cr' }],
      ['MarginEdge', 'marginedge', 'purchases', { locationId: 'inventado', restaurantUnitId: '222' }, { locationId: 'cr', restaurantUnitId: '111' }],
      ['TripleSeat', 'tripleseat', 'eventos', { locationId: 'inventado', location_id: '22225' }, { location_id: '15361' }]]) {
      prueba(n + ': con un locationId inventado, no', !(await puede('theo', de, ac, malo)));
      prueba(n + ': con el id de la suya y los datos de la otra, no', !(await puede('theo', de, ac, Object.assign({}, malo, { locationId: 'cr' }))));
      prueba(n + ': los datos de la suya con el id de la otra, no', !(await puede('theo', de, ac, Object.assign({}, bueno, { locationId: 'wb' }))));
      prueba(n + ': la suya, sí', await puede('theo', de, ac, bueno));
      prueba(n + ': en una lista o con algo que no se reconoce, no', !(await puede('theo', de, ac, { restaurante: ['aaaa-cr'], restaurantUnitId: ['111'], location_id: ['15361'] })) && !(await puede('theo', de, ac, { restaurante: 'zz', restaurantUnitId: '9', location_id: '9' })));
      prueba(n + ': quien no tiene límite, todo igual', (await puede('axel', de, ac, malo)) && (await puede('own', de, ac, {})));
    }
    prueba('sin decir de cuál: no, salvo Toast si el de Vercel es el suyo', !(await puede('theo', 'marginedge', 'find', { q: 'gin' })) && (await puede('theo', 'toast', 'sales', {})) && (process.env.TOAST_RESTAURANT_GUID = 'bbbb-wb', !(await puede('theo', 'toast', 'sales', {}))));
    prueba('lo de TripleSeat que trae todas, no; Refresh, sí', !(await puede('theo', 'tripleseat', 'events', {})) && !(await puede('theo', 'tripleseat', 'detalle', { event_id: '5' })) && (await puede('theo', 'tripleseat', 'refrescar', {})));
    prueba('no enlaza el restaurante de otra a la suya', !(await puede('theo', 'toast', 'vincular', { locationId: 'cr', restaurante: 'bbbb-wb' })) && !(await puede('theo', 'marginedge', 'vincular', { locationId: 'cr', restaurantUnitId: '222' })));
    prueba('una integración nueva nace cerrada para él', !(await puede('theo', 'otra', 'x', { locationId: 'cr' })));
    db.t.user_location_access = db.t.user_location_access.filter(r => !(r.user_id === 'theo' && r.location_id === 'cr'));
    prueba('sin BarStock en ninguna: nada, ni con lo de Crown', !(await puede('theo', 'toast', 'sales', { restaurante: 'aaaa-cr' })) && !(await puede('theo', 'toast', 'ping', {})));
    limpia(); db.t.user_location_sides = [{ user_id: 'theo', location_id: 'jk', bar: false, house: true }];
    prueba('una fila de una locación que ya no tiene no es un límite', (await puede('theo', 'toast', 'sales', { locationId: 'x', restaurante: 'bbbb-wb' })) && (await puede('theo', 'marginedge', 'find', {})));
    db.t.user_location_sides.push({ user_id: 'theo', location_id: 'wb', bar: false, house: true });
    prueba('y no quita la de la que sí tiene', !(await puede('theo', 'toast', 'sales', { restaurante: 'bbbb-wb' })));
    limpia();
    db.t.user_location_access = [];
    prueba('con un límite y sin locaciones (People a medio guardar), nada del bar', !(await puede('theo', 'toast', 'sales', { restaurante: 'aaaa-cr' })) && !(await puede('theo', 'marginedge', 'find', {})) && !(await puede('theo', 'backup', undefined, { locationId: 'wb' })));
    prueba('quien no tiene límite, igual que antes en ese hueco', await puede('axel', 'toast', 'sales', {}));
    limpia();
    const entra = async (q, body) => sesion({ headers: { authorization: 'Bearer ' + q }, query: { provider: 'toast' }, body });
    prueba('por la puerta de verdad: 403', ((await entra('theo', { action: 'sales', params: { locationId: 'x', restaurante: 'bbbb-wb' } })) || {}).code === 403 && (await entra('axel', { action: 'sales', params: { locationId: 'x', restaurante: 'bbbb-wb' } })) === null);
    db.tabla = false;
    prueba('sin la tabla, a nadie', await puede('theo', 'toast', 'sales', { restaurante: 'bbbb-wb' }));

    // La tabla no contesta: nadie pierde el bar, y a Theo se le sigue negando.
    limpia(); db.t.user_location_sides = [];
    await llamar('axel', 'setPerson', { userId: 'theo', locationIds: ['cr', 'wb'], lados: { cr: { bar: true, house: null }, wb: { bar: false, house: true } } });
    const th = () => db.users.find(u => u.id === 'theo').app_metadata;
    prueba('al guardarlo se apunta en su cuenta, sin tocar su rol', JSON.stringify(th().sin_bar) === '["wb"]' && th().role === 'manager' && th().perms.length > 0);
    db.roto = true; const ce = console.error; console.error = () => {};
    prueba('con la tabla caída: los demás siguen con BarStock', (await entra('axel', { action: 'sales', params: {} })) === null && (await puede('own', 'marginedge', 'purchases', { restaurantUnitId: '222' })));
    prueba('Theo sigue con el de Crown y sin el de WB', (await puede('theo', 'toast', 'sales', { restaurante: 'aaaa-cr' })) && !(await puede('theo', 'toast', 'sales', { restaurante: 'bbbb-wb' })));
    db.roto = 2;
    prueba('con Supabase fallando un momento (PGRST002), igual: no es que falte la tabla', !(await puede('theo', 'toast', 'sales', { restaurante: 'bbbb-wb' })) && (await puede('axel', 'toast', 'sales', { restaurante: 'bbbb-wb' })) && (await llamar('axel', 'listPeople')).ladosMal === true);
    db.roto = 1;
    const l = await llamar('axel', 'listPeople');
    prueba('People abre, sin switches, y lo dice', l.ok && l.lados === false && l.ladosMal === true && l.people.length === 2);
    console.error = ce; db.roto = false;
    const dv = await llamar('axel', 'setPerson', { userId: 'theo', role: 'bartender', locationIds: ['cr', 'wb'], lados: { cr: { bar: true, house: null }, wb: { bar: true, house: true } } });
    prueba('al devolverle BarStock se borra lo apuntado, y el rol nuevo queda', !('sin_bar' in th()) && th().role === 'bartender', JSON.stringify([dv, th()]));

    // Los avisos, con la tabla caída.
    const fe = global.fetch, cuentas = { u1: { id: 'u1', app_metadata: {} }, u2: { id: 'u2', app_metadata: { sin_bar: ['L1'] } } };
    process.env.VAPID_PUBLIC_KEY = process.env.VAPID_PRIVATE_KEY = 'x';
    let lados = { status: 500, body: '{"code":"57014","message":"timeout"}' };
    global.fetch = async u => { u = String(u); const r = (b, s) => new Response(typeof b === 'string' ? b : JSON.stringify(b), { status: s || 200 });
      if (/push_subscriptions/.test(u)) return r(['u1', 'u2', 'u3'].map(x => ({ user_id: x, endpoint: x, kinds: ['A'], locations: ['L1'] })));
      if (/user_location_sides/.test(u)) return r(lados.body, lados.status);
      const m = /admin\/users\/(\w+)/.exec(u); return m && cuentas[m[1]] ? r(cuentas[m[1]]) : r({ msg: 'no' }, 500); };
    const PU = require(path.join(RAIZ, 'lib/push.js')); console.error = () => {};
    const q = async () => (await PU.suscritos('L1', ['A'], Date.now())).subs.map(x => x.user_id).join();
    prueba('caída: el aviso llega a quien tiene el bar, no a quien no, ni a quien no se sabe', (await q()) === 'u1');
    lados = { status: 503, body: '{"code":"PGRST002","message":"Could not query the database for the schema cache. Retrying."}' };
    prueba('Supabase fallando un momento: igual que caída', (await q()) === 'u1');
    lados = { status: 404, body: '{"code":"PGRST205","message":"Could not find the table"}' };
    prueba('sin la tabla, a todos', (await q()) === 'u1,u2,u3');
    lados = { status: 200, body: '[{"user_id":"u1"}]' };
    prueba('con la tabla, lo que ella diga', (await q()) === 'u2,u3');
    global.fetch = fe; console.error = ce;
  }

  grupo('8 · la migración');
  {
    const S = leer('database/migrations/077_user_location_sides.sql'), vivo = S.replace(/^\s*--.*$/gm, '');
    const creadas = f => leer('database/migrations/' + f);
    prueba('crea una tabla y ninguna fila', (vivo.match(/create table/g) || []).length === 1 && !/insert into|update public|delete from/i.test(vivo));
    prueba('no toca las de siempre', !/alter table public\.(?!user_location_sides)|user_location_access|drop table|alter publication/i.test(vivo));
    prueba('sus reglas sólo cierran', (vivo.match(/create policy/g) || []).length === 2 && /as restrictive/.test(vivo) && !/for all to anon/.test(vivo));
    const todas = [...new Set((['070_groceries.sql', '071_groceries_conteos.sql', '072_groceries_ordenes.sql', '073_groceries_eliminados.sql', '074_groceries_llegadas.sql', '076_house_categorias.sql'].map(creadas).join('\n').match(/create table if not exists public\.(\w+)/g) || []).map(x => x.split('.')[1]))].filter(t => t !== 'groceries_settings');
    prueba('todas las tablas de HouStock, sin olvidar ninguna', todas.length === 15 && todas.every(t => vivo.includes("'" + t + "'")), todas.filter(t => !vivo.includes("'" + t + "'")).join());
    prueba('se puede correr dos veces y deshacer', /create table if not exists/.test(vivo) && /drop policy if exists/.test(vivo) && /DESHACER/.test(S));
    prueba('nadie la escribe desde la app', /grant select on public\.user_location_sides to authenticated/.test(vivo) && !/user_location_sides'\)\.(insert|upsert|update|delete)/.test(leer('src/acceso.js') + leer('src/location-access.js') + leer('src/mobile-bartenders.js')));
  }

  console.log('\n' + ok + ' ok, ' + mal + ' mal');
  process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
