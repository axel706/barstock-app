#!/usr/bin/env node
/*
 * ── TripleSeat: api/integrations.js?provider=tripleseat → lib/tripleseat.js
 *
 * La función lleva la credencial de TripleSeat y devuelve eventos de los
 * restaurantes. Lo que se protege aquí:
 *
 *   1. Sin sesión de la app no se llega a TripleSeat. Ni una petición.
 *   2. El secret y el token NUNCA salen en la respuesta.
 *   3. El login va como lo pide TripleSeat: client_credentials, en un
 *      formulario.
 *   4. Prueba las rutas candidatas en orden y dice qué contestó cada
 *      una, en vez de fallar con un 404 sin explicación.
 *   5. Lo que llega del navegador no se pega a la URL sin mirarlo.
 *   6. Sólo lee: un POST para el token y lo demás son GET.
 *   7. Lo que viene alrededor de la lista (cuántas páginas hay) no se
 *      pierde: la primera página de eventos resultó ser de 2021, y sin
 *      saber cuántas hay no se llega a las de ahora.
 *   8. Lo anidado se enseña por sus NOMBRES, nunca por sus valores: ahí
 *      dentro van el contacto del cliente y, si existe, el menú.
 *   9. La búsqueda por fechas sólo deja pasar fechas, y el menú de un
 *      evento sólo un id de cifras: van dentro de la URL.
 *  10. El texto libre no sale en el resumen. `resumir` enseña cada valor
 *      si hay 40 o menos distintos, y con 50 eventos la descripción
 *      tenía ~35: salió entera, con nombres de clientes y lo que
 *      escribieron, en algo que se dijo que se podía mandar tal cual.
 *  11. El tipo de bar sale de la línea `Drinks:` que escribe el
 *      planificador online, y SÓLO de ésa: un cliente que escribe
 *      "Drinks:" en su mensaje no cuenta como paquete.
 *  12. Los campos personalizados (del evento y de su reserva) se ven
 *      por nombre, con sus valores sólo si son pocos y cortos, y nunca
 *      los de un campo que por su nombre es de una persona.
 *  13. El detalle de UN evento busca dentro las listas de productos
 *      cobrados (el "Silver Open Bar" de la hoja de cocina) y dice dónde
 *      están y cómo se llaman, sin sacar al cliente.
 *
 *   node tools/test-tripleseat-api.js
 */

const path = require('path');
const RAIZ = path.join(__dirname, '..');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

const rutaSb = require.resolve('@supabase/supabase-js', { paths: [RAIZ] });
require.cache[rutaSb] = {
  id: rutaSb, filename: rutaSb, loaded: true,
  exports: {
    createClient: () => ({
      // Dónde sólo tiene HouStock (077, tools/test-accesos.js): en nada.
      from: () => ({ select: () => ({ eq: async () => ({ data: [], error: null }) }) }),
      auth: {
        getUser: async (t) => (t === 'sesion-buena'
          ? { data: { user: { id: 'u1' } }, error: null }
          : { data: {}, error: { message: 'bad' } })
      }
    })
  }
};

const handler = require(path.join(RAIZ, 'api/integrations.js'));

const SECRETO = 'ts-secreto-no-se-dice-77aa';
const TOKEN_TS = 'ut5-token-de-prueba-xyz';

function entorno(cambios) {
  for (const k of Object.keys(process.env)) if (/^TRIPLESEAT_|^SUPABASE_/.test(k)) delete process.env[k];
  Object.assign(process.env, {
    SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'srv',
    TRIPLESEAT_CLIENT_ID: 'uid-1', TRIPLESEAT_CLIENT_SECRET: SECRETO
  }, cambios || {});
  for (const [k, v] of Object.entries(cambios || {})) if (v === undefined) delete process.env[k];
}

let peticiones = [];
let respuestas = {};
global.fetch = async (u, op) => {
  peticiones.push({ url: u, metodo: (op && op.method) || 'GET', cabeceras: (op && op.headers) || {}, cuerpo: op && op.body });
  const clave = Object.keys(respuestas).find(k => u.includes(k));
  // Una lista es una respuesta por vez (la última se repite): para un
  // servicio que primero dice "espera" y luego contesta.
  let r = clave ? respuestas[clave] : { status: 404, body: { error: 'not found' } };
  if (Array.isArray(r)) r = r.length > 1 ? r.shift() : r[0];
  const h = r.headers || {};
  return { ok: r.status < 400, status: r.status, text: async () => JSON.stringify(r.body),
    headers: { get: (k) => (Object.prototype.hasOwnProperty.call(h, k.toLowerCase()) ? h[k.toLowerCase()] : null) } };
};

const LOGIN_OK = { status: 200, body: { access_token: TOKEN_TS, token_type: 'Bearer', expires_in: 7200,
  scope: 'bookings:read events:read locations:read' } };

async function llamar(o) {
  o = o || {};
  peticiones = [];
  const res = {
    code: 200, body: null, headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.code = c; return this; },
    json(b) { this.body = b; return this; },
    end() { return this; }
  };
  await handler({
    query: { provider: 'tripleseat' },
    method: o.metodo || 'POST',
    headers: { authorization: o.token === undefined ? 'Bearer sesion-buena' : o.token },
    body: { action: o.accion, params: o.params }
  }, res);
  return res;
}

(async () => {

grupo('sin sesion de la app, no se llega a TripleSeat');
{
  entorno();
  respuestas = { '/oauth2/token': LOGIN_OK };
  let r = await llamar({ accion: 'ping', token: '' });
  prueba('sin token, 401', r.code === 401, String(r.code));
  prueba('y ninguna peticion', peticiones.length === 0, String(peticiones.length));
  r = await llamar({ accion: 'ping', token: 'Bearer sesion-mala' });
  prueba('con una sesion que no vale, 401', r.code === 401 && peticiones.length === 0);
  r = await llamar({ metodo: 'GET', accion: 'ping' });
  prueba('un GET no entra', r.code === 405, String(r.code));
}

grupo('si falta una variable, dice cual, y nunca un valor');
{
  entorno({ TRIPLESEAT_CLIENT_ID: undefined });
  const r = await llamar({ accion: 'ping' });
  const txt = JSON.stringify(r.body);
  prueba('no sigue', r.body.ok === false && /TRIPLESEAT_CLIENT_ID/.test(r.body.error), r.body.error);
  prueba('sin el secret', !txt.includes(SECRETO));
  prueba('y sin llamar a TripleSeat', peticiones.length === 0);
}

grupo('el login va como lo pide TripleSeat');
{
  entorno({ TRIPLESEAT_CLIENT_ID: ' uid-1\n' });
  respuestas = { '/oauth2/token': LOGIN_OK };
  const r = await llamar({ accion: 'ping' });
  const p = peticiones[0] || {};
  prueba('a la ruta del token', p.url === 'https://api.tripleseat.com/oauth2/token', p.url);
  prueba('por POST, en formulario', p.metodo === 'POST' &&
    /x-www-form-urlencoded/.test(p.cabeceras['Content-Type'] || ''));
  const f = new URLSearchParams(p.cuerpo || '');
  prueba('sin pagina: client_credentials', f.get('grant_type') === 'client_credentials');
  prueba('con el id limpio de espacios', f.get('client_id') === 'uid-1', JSON.stringify(f.get('client_id')));
  prueba('dice que funciono y con que permisos', r.body.ok === true && /events:read/.test(r.body.permisos));
  const txt = JSON.stringify(r.body);
  prueba('el token NO sale de la funcion', !txt.includes(TOKEN_TS));
  prueba('ni el secret', !txt.includes(SECRETO));
}
{
  entorno();
  respuestas = { '/oauth2/token': { status: 400, body: { error: 'invalid_scope', error_description: 'Your submitted scope(s) do not match' } } };
  const r = await llamar({ accion: 'ping' });
  const txt = JSON.stringify(r.body);
  prueba('si TripleSeat dice que no, se dice tal cual', r.body.ok === false && /invalid_scope/.test(txt));
  prueba('con como es la credencial, sin ensenarla', r.body.tripleseat.revision.TRIPLESEAT_CLIENT_SECRET.largo === SECRETO.length);
  prueba('sin el secret', !txt.includes(SECRETO));
}

grupo('prueba las rutas candidatas y dice cual contesto');
{
  entorno();
  respuestas = {
    '/oauth2/token': LOGIN_OK,
    '/v1/locations.json': { status: 404, body: { error: 'nope' } },
    '/v1/sites.json': { status: 200, body: [{ site: { id: 7, name: 'Crown' } }, { site: { id: 8, name: 'Jockey' } }] }
  };
  const r = await llamar({ accion: 'locations' });
  prueba('salta la que da 404', r.body.intentos[0].status === 404, JSON.stringify(r.body.intentos));
  prueba('y se queda con la que contesta', r.body.ok === true && r.body.ruta === '/v1/sites.json', r.body.ruta);
  prueba('desenvuelve cada registro', r.body.registros === 2 && /"name":"Crown"/.test(r.body.muestra), r.body.muestra);
  const p = peticiones[1] || { cabeceras: {} };
  prueba('con el token como Bearer', p.cabeceras.Authorization === 'Bearer ' + TOKEN_TS);
  prueba('sin devolver el token', !JSON.stringify(r.body).includes(TOKEN_TS));
}
{
  entorno();
  respuestas = { '/oauth2/token': LOGIN_OK };
  const r = await llamar({ accion: 'events' });
  prueba('si ninguna contesta, lo dice con lo que contesto cada una',
    r.body.ok === false && r.body.intentos.length === 1 && r.body.intentos[0].status === 404, JSON.stringify(r.body));
}
{
  entorno();
  respuestas = { '/oauth2/token': LOGIN_OK, '/v1/events.json': { status: 200, body: { events: [
    { event: { id: 1, name: 'Holiday party', guest_count: 33, status: 'DEFINITE' } },
    { event: { id: 2, name: 'Rehearsal', guest_count: 20, status: 'TENTATIVE' } }
  ] } } };
  const r = await llamar({ accion: 'events', params: { site_id: 7 } });
  prueba('saca la lista aunque venga envuelta', r.body.registros === 2, String(r.body.registros));
  prueba('y dice que valores toma cada campo', r.body.campos.status && r.body.campos.status.DEFINITE === 1,
    JSON.stringify(r.body.campos));
  prueba('pasa el sitio que se le pide', /site_id=7/.test((peticiones[1] || {}).url || ''));
}

grupo('lo que llega del navegador no se pega a la URL sin mirarlo');
{
  entorno();
  respuestas = { '/oauth2/token': LOGIN_OK, '/v1/events.json': { status: 200, body: [] } };
  await llamar({ accion: 'events', params: { site_id: '7&delete=1', otra: 'x', page: '2' } });
  const u = (peticiones[1] || {}).url || '';
  prueba('un parametro raro no entra', !/delete|otra/.test(u), u);
  prueba('pero uno bueno si', /page=2/.test(u), u);
}

grupo('solo lee');
{
  entorno();
  respuestas = { '/oauth2/token': LOGIN_OK, '/v1/': { status: 200, body: [] } };
  const metodos = [];
  for (const a of ['ping', 'locations', 'events', 'bookings', 'search', 'menu', 'detalle', 'catalogo']) {
    await llamar({ accion: a, params: { event_id: 5, event_start_date: '2026-11-05' } });
    for (const p of peticiones) metodos.push(p.metodo + ' ' + p.url.replace('https://api.tripleseat.com', ''));
  }
  const escribe = metodos.filter(m => !m.startsWith('GET ') && m !== 'POST /oauth2/token');
  prueba('nada que no sea leer o el token', escribe.length === 0, escribe.join(' | '));
  const r = await llamar({ accion: 'borrar' });
  prueba('una accion que no existe no hace nada', r.code === 400 && peticiones.length === 0);
}

grupo('buscar eventos por fecha');
{
  entorno();
  respuestas = { '/oauth2/token': LOGIN_OK, '/v1/events/search.json': { status: 200, body: { results: [{ event: { id: 9 } }] } } };
  const r = await llamar({ accion: 'search', params: {
    event_start_date: '2026-11-05', event_end_date: '11/19/2026', sort_direction: 'asc', order: 'event_start', location_id: 15361 } });
  const u = (peticiones[1] || {}).url || '';
  prueba('va a la ruta de busqueda', /\/v1\/events\/search\.json\?/.test(u), u);
  prueba('con las fechas', /event_start_date=2026-11-05/.test(u) && /event_end_date=11%2F19%2F2026/.test(u), u);
  prueba('con el orden', /sort_direction=asc/.test(u) && /order=event_start/.test(u), u);
  prueba('y el restaurante', /location_id=15361/.test(u), u);
  prueba('y saca la lista', r.body.ok === true && r.body.registros === 1, JSON.stringify(r.body));
}
{
  entorno();
  respuestas = { '/oauth2/token': LOGIN_OK, '/v1/events/search.json': { status: 200, body: [] } };
  await llamar({ accion: 'search', params: {
    event_start_date: '2026-11-05&delete=1', event_end_date: 'mañana', sort_direction: 'asc;drop', order: 'x&y=1' } });
  const u = (peticiones[1] || {}).url || '';
  prueba('una fecha que no es fecha no pasa', !/event_start_date|event_end_date|delete/.test(u), u);
  prueba('ni un orden raro', !/sort_direction|order=/.test(u), u);
}

grupo('lo elegido del menu de un evento');
{
  entorno();
  respuestas = { '/oauth2/token': LOGIN_OK };
  const r = await llamar({ accion: 'menu' });
  prueba('sin evento, lo dice y no llama a nadie', r.body.ok === false && /event_id/.test(r.body.error) && peticiones.length === 0,
    JSON.stringify(r.body));
  await llamar({ accion: 'menu', params: { event_id: '5/../../users' } });
  prueba('un id que no es de cifras tampoco pasa', peticiones.length === 0, String(peticiones.length));
}
{
  entorno();
  respuestas = { '/oauth2/token': LOGIN_OK,
    '/v1/events/77/menu_item_selections.json': { status: 404, body: { error: 'nope' } },
    '/v1/menu_item_selections.json': { status: 200, body: [{ menu_item_selection: { id: 1, name: 'Open Bar 3 hrs', quantity: 40 } }] } };
  const r = await llamar({ accion: 'menu', params: { event_id: 77 } });
  prueba('el id va dentro de la primera ruta', /\/v1\/events\/77\/menu_item_selections\.json/.test((peticiones[1] || {}).url || ''),
    (peticiones[1] || {}).url);
  prueba('y como parametro en la segunda', /menu_item_selections\.json\?event_id=77/.test((peticiones[2] || {}).url || ''),
    (peticiones[2] || {}).url);
  prueba('y se queda con la que contesta', r.body.ok === true && r.body.registros === 1 && /Open Bar/.test(r.body.muestra),
    JSON.stringify(r.body));
}

grupo('el texto libre no sale en el resumen');
{
  entorno();
  const largo = 'Date: 2026-11-07\r\nDrinks: Consumption bar\r\nGuest notes: Hi, thanks. Colleen, call me at 555-0101 please';
  respuestas = { '/oauth2/token': LOGIN_OK, '/v1/events/search.json': { status: 200, body: { results: [
    { event: { id: 1, name: 'Ortega Birthday Party', post_as: 'Ortega Birthday Party', description: 'Nut allergies',
               lost_reason_details: 'never got back to me', status: 'DEFINITE', event_type: 'Dinner', notas: largo } },
    { event: { id: 2, name: 'Bridal Shower', post_as: 'Bridal Shower', description: '', status: 'LOST', event_type: 'Dinner', notas: 'corto' } }
  ] } } };
  const r = await llamar({ accion: 'search', params: {} });
  const c = r.body.campos || {};
  const txt = JSON.stringify(c);
  prueba('ni el nombre del evento', !/Ortega|Bridal/.test(txt), txt);
  prueba('ni la descripcion', !/Nut allergies/.test(txt), txt);
  prueba('ni el motivo de perdida', !/never got back/.test(txt), txt);
  prueba('ni un texto largo de un campo cualquiera', !/Colleen|555-0101/.test(txt), txt);
  prueba('dice cuantos valores tiene, como el resto del texto libre',
    c.description === '2 valores distintos (texto libre)' && c.name === '2 valores distintos (texto libre)', JSON.stringify(c.description));
  prueba('lo demas sigue saliendo con sus valores', c.status && c.status.DEFINITE === 1 && c.event_type && c.event_type.Dinner === 2,
    JSON.stringify(c.status));
}
{
  entorno();
  respuestas = { '/oauth2/token': LOGIN_OK, '/v1/locations.json': { status: 200, body: [
    { location: { id: 15361, name: ' The Crown Tavern - Concord' } }] } };
  const r = await llamar({ accion: 'locations' });
  prueba('el nombre de un restaurante si sale: no es de un cliente',
    r.body.campos && r.body.campos.name && r.body.campos.name[' The Crown Tavern - Concord'] === 1, JSON.stringify(r.body.campos));
}

grupo('el tipo de bar, de la linea Drinks del planificador');
{
  entorno();
  const plan = (drinks) => 'Date: 2026-11-07, 12:00 to 14:00\r\nGuests: 30\r\nRoom: The Saratoga Room\r\n' +
    (drinks ? 'Drinks: ' + drinks + '\r\n' : '') + 'Guest\'s notes: Colleen here, call me\r\n\r\nOnline planner ref: abc-123';
  respuestas = { '/oauth2/token': LOGIN_OK, '/v1/events/search.json': { status: 200, body: { results: [
    { event: { id: 1, status: 'DEFINITE', description: plan('Consumption bar; Non-Alcoholic Beverage Package') } },
    { event: { id: 2, status: 'DEFINITE', description: plan('Open bar 3 hours') } },
    { event: { id: 3, status: 'LOST', description: plan('Consumption bar') } },
    { event: { id: 4, status: 'DEFINITE', description: plan(null) } },
    { event: { id: 5, status: 'DEFINITE', description: 'Hi! Drinks: we want an open bar for my sister Maria' } },
    { event: { id: 6, status: 'DEFINITE', description: '' } },
    { event: { id: 7, status: 'DEFINITE', description: plan('A package name that a person could have typed by hand and is way too long to be a package') } }
  ] } } };
  const r = await llamar({ accion: 'search' });
  const b = r.body.bebidas || {};
  prueba('cuenta cada paquete', b.paquetes && b.paquetes['Consumption bar'] === 2 &&
    b.paquetes['Non-Alcoholic Beverage Package'] === 1 && b.paquetes['Open bar 3 hours'] === 1, JSON.stringify(b));
  prueba('y tambien solo los confirmados', b.confirmados && b.confirmados['Consumption bar'] === 1 &&
    !('Consumption bar' in b) , JSON.stringify(b.confirmados));
  prueba('cuantos eventos traen la linea y cuantos no', b.conLinea === 4 && b.delPlanificadorSinLinea === 1 && b.sinPlanificador === 2,
    JSON.stringify(b));
  const txt = JSON.stringify(b);
  prueba('lo que escribe un cliente no cuenta', !/Maria|sister/.test(txt), txt);
  prueba('ni el resto de la descripcion', !/Colleen|Saratoga|abc-123/.test(txt), txt);
  prueba('un paquete demasiado largo no se enseña', !/typed by hand/.test(txt) && (b.paquetes || {})['(texto largo)'] === 1, txt);
}
{
  entorno();
  respuestas = { '/oauth2/token': LOGIN_OK, '/v1/locations.json': { status: 200, body: [{ location: { id: 1, name: 'X' } }] } };
  const r = await llamar({ accion: 'locations' });
  prueba('en locations no hay resumen de bar', r.body.bebidas === undefined, JSON.stringify(r.body.bebidas));
}

grupo('los campos personalizados, del evento y de la reserva');
{
  entorno();
  const cf = (n, v) => ({ custom_field_id: 1, custom_field_name: n, custom_field_slug: 'x', id: 9, value: v });
  respuestas = { '/oauth2/token': LOGIN_OK, '/v1/events/search.json': { status: 200, body: { results: [
    { event: { id: 1, custom_fields: [cf('Deposit Due Date', ''), cf('Bar Package', 'Open Bar 3 hrs')],
      booking: { custom_fields: [cf('Market', 'Corporate'), cf('On-site Contact Name', 'Maria Lopez')] },
      category_totals: [{ name: 'Food', total: '100.0' }, { name: 'Beverage', total: '50.0' }] } },
    { event: { id: 2, custom_fields: [cf('Deposit Due Date', ''), cf('Bar Package', 'Beer & Wine')],
      booking: { custom_fields: [cf('Market', 'Social'), cf('Notes for bar', 'Please call Jim at 555-0199 before the event, he will bring his own wine')] },
      category_totals: [{ name: 'Food', total: '80.0' }] } },
    { event: { id: 3, custom_fields: [], booking: {} } }
  ] } } };
  const r = await llamar({ accion: 'search' });
  const p = r.body.personalizados || {};
  const ev = p.evento || {}, re = p.reserva || {};
  prueba('los del evento, por nombre y cuantas veces', ev['Bar Package'] && ev['Bar Package'].veces === 2, JSON.stringify(ev));
  prueba('con sus valores si son pocos y cortos', ev['Bar Package'] && ev['Bar Package'].valores &&
    ev['Bar Package'].valores['Open Bar 3 hrs'] === 1 && ev['Bar Package'].valores['Beer & Wine'] === 1, JSON.stringify(ev['Bar Package']));
  prueba('un valor vacio se cuenta como vacio', ev['Deposit Due Date'] && ev['Deposit Due Date'].valores['(vacio)'] === 2,
    JSON.stringify(ev['Deposit Due Date']));
  prueba('los de la reserva, aparte', re.Market && re.Market.valores.Corporate === 1, JSON.stringify(re));
  const txt = JSON.stringify(p);
  prueba('un campo de una persona nunca dice sus valores', !/Maria Lopez/.test(txt) && re['On-site Contact Name'] &&
    /texto libre/.test(re['On-site Contact Name'].valores), txt);
  prueba('ni un valor largo', !/Jim|555-0199/.test(txt), txt);
  prueba('y las categorias de dinero, por nombre', p.categorias && p.categorias.Food === 2 && p.categorias.Beverage === 1,
    JSON.stringify(p.categorias));
}

grupo('los eventos con bebida, para probar su menu');
{
  entorno();
  const bev = (t) => [{ name: 'Food', total: '100.0' }, { name: 'Beverage', total: t }];
  respuestas = { '/oauth2/token': LOGIN_OK, '/v1/events/search.json': { status: 200, body: { results: [
    { event: { id: 11, status: 'DEFINITE', category_totals: [{ name: 'Food', total: '90.0' }] } },
    { event: { id: 12, status: 'LOST', category_totals: bev('300.0') } },
    { event: { id: 13, status: 'DEFINITE', category_totals: bev('0.0') } },
    { event: { id: 14, status: 'DEFINITE', category_totals: bev('450.0') } },
    { event: { id: 15, status: 'PROSPECT', category_totals: bev('120.0') } }
  ] } } };
  const r = await llamar({ accion: 'search' });
  const ids = r.body.eventosConBebida || [];
  prueba('solo los que tienen Beverage por encima de cero', ids.length === 3 && !ids.includes(11) && !ids.includes(13), JSON.stringify(ids));
  prueba('los confirmados primero', ids[0] === 14, JSON.stringify(ids));
}

grupo('el detalle de un evento, con sus productos cobrados');
{
  entorno();
  respuestas = { '/oauth2/token': LOGIN_OK };
  const r = await llamar({ accion: 'detalle' });
  prueba('sin evento, lo dice y no llama a nadie', r.body.ok === false && /event_id/.test(r.body.error) && peticiones.length === 0,
    JSON.stringify(r.body));
}
{
  entorno();
  respuestas = { '/oauth2/token': LOGIN_OK, '/v1/events/58038602.json': { status: 200, body: { event: {
    id: 58038602, status: 'DEFINITE', guest_count: 31, description: 'Call Janice at 484-000-0000',
    contact: { first_name: 'Janice', email_addresses: [{ address: 'jan@cliente.test' }] },
    financial: { categories: [
      { name: 'Food', items: [{ name: 'Passed Hors d Oeuvres', quantity: 31, price: '12.0' }] },
      { name: 'Beverage', items: [
        { name: 'Silver Open Bar', quantity: 31, price: '30.0', unit: 'per person' },
        { name: 'CONSUMPTION BAR ( after 8pm)', quantity: 1, price: '0.0' }] }
    ] },
    secondary_contacts: [{ first_name: 'Otro', last_name: 'Cliente', phone: '555' }]
  } } } };
  const r = await llamar({ accion: 'detalle', params: { event_id: 58038602 } });
  const u = (peticiones[1] || {}).url || '';
  prueba('pide el evento con su parte financiera', /\/v1\/events\/58038602\.json\?show_financial=true/.test(u), u);
  const l = r.body.lineas || [];
  const nombres = l.flatMap(x => x.nombres ? Object.keys(x.nombres) : []);
  prueba('encuentra los productos, en el sitio que esten', nombres.includes('Silver Open Bar') && nombres.includes('Passed Hors d Oeuvres'),
    JSON.stringify(l));
  prueba('y dice donde', l.some(x => /financial\.categories\[\]\.items/.test(x.ruta)), JSON.stringify(l.map(x => x.ruta)));
  prueba('con la categoria de encima', l.some(x => x.categoria === 'Beverage' && x.nombres && x.nombres['Silver Open Bar'] === 1),
    JSON.stringify(l));
  const txt = JSON.stringify(Object.assign({}, r.body, { crudo: undefined, muestra: undefined }));
  prueba('sin el cliente', !/Janice|jan@cliente|484-000|Otro|Cliente"/.test(txt), txt.slice(0, 400));
  prueba('y con la forma del evento entero', r.body.forma && r.body.forma.financial, JSON.stringify(r.body.forma));
}

grupo('las lineas de un documento, se llamen como se llamen sus campos');
{
  entorno();
  respuestas = { '/oauth2/token': LOGIN_OK, '/v1/events/58038602.json': { status: 200, body: { event: {
    id: 58038602, location_id: 15361, category_totals: [{ name: 'Food', total: '310.0' }],
    documents: [{ id: 37734321, title: 'Contract & Event Order', line_items: [
      { description: 'Silver Open Bar', category_name: 'Beverage', qty: 31, unit: 'per person' },
      { description: 'CONSUMPTION BAR ( after 8pm)', category_name: 'Beverage' },
      { item_name: 'Passed Hor D Oeuvres', category: 'Food', amount: '0.0' },
      { description: 'hand crafted brews | house wine | house liquor highballs & Up Drinks | soft drinks | coffee', category_name: 'Beverage' }
    ] }]
  } } } };
  const r = await llamar({ accion: 'detalle', params: { event_id: 58038602 } });
  const l = r.body.lineas || [];
  const de = l.filter(x => /documents\[\]\.line_items/.test(x.ruta));
  const bev = de.find(x => x.categoria === 'Beverage') || {};
  prueba('encuentra las lineas del documento', de.length > 0, JSON.stringify(l));
  // Desde el 2026-11-29 el nombre de un paquete es el de la lista de Crown.
  prueba('con su categoria, aunque se llame category_name', bev.nombres && bev.nombres['Silver Open Bar'] === 1 &&
    bev.nombres['Consumption Bar'] === 1, JSON.stringify(bev));
  prueba('o category a secas', de.some(x => x.categoria === 'Food' && x.nombres && x.nombres['Passed Hor D Oeuvres'] === 1),
    JSON.stringify(de));
  prueba('una descripcion se cuenta sin enseñarse', bev.nombres && bev.nombres['(texto libre)'] === 1 &&
    !/hand crafted/.test(JSON.stringify(l)), JSON.stringify(bev));
  prueba('y dice como se llaman los campos de las lineas', bev.claves && ['category_name', 'description', 'qty', 'unit'].every(k => bev.claves.includes(k)),
    JSON.stringify(bev.claves));
}

grupo('las lineas de verdad: display_name, y sus cifras');
{
  entorno();
  const li = (o) => Object.assign({ billing_ids: [], discount: null, grand_total: null, id: 1, long_description: 'x',
    menu_item_id: 9, position: 1, section: 'Beverage', section_position: 1 }, o);
  respuestas = { '/oauth2/token': LOGIN_OK, '/v1/events/58038602.json': { status: 200, body: { event: {
    id: 58038602, documents: [{ id: 37734321, title: 'Contract & Event Order', line_items: [
      li({ display_name: 'Silver Open Bar', description: 'Silver Open Barhand crafted brews | house wine | house liquor highballs & Up Drinks',
           category: 'Beverage', quantity: 31, price: '30.0', total_price: '930.0' }),
      li({ display_name: 'CONSUMPTION BAR ( after 8pm)', description: 'CONSUMPTION BAR ( after 8pm)Charges are based on precise guest consumption',
           category: 'Beverage', quantity: 1, price: '0.0', total_price: '0.0' })
    ] }]
  } } } };
  const r = await llamar({ accion: 'detalle', params: { event_id: 58038602 } });
  const bev = (r.body.lineas || []).find(x => x.categoria === 'Beverage') || {};
  prueba('el nombre sale de display_name', bev.nombres && bev.nombres['Silver Open Bar'] === 1 &&
    bev.nombres['CONSUMPTION BAR ( after 8pm)'] === 1, JSON.stringify(bev.nombres));
  prueba('   (sin la locacion no hay lista: no se reconoce y lo dice)', (bev.items || []).every(i => i.paquete && i.paquete.sinLista));
  const silver = (bev.items || []).find(x => x.nombre === 'Silver Open Bar') || {};
  prueba('con cuantos, a cuanto y el total', silver.cantidad === 31 && silver.precio === '30.0' && silver.total === '930.0',
    JSON.stringify(bev.items));
  prueba('y su seccion', silver.seccion === 'Beverage', JSON.stringify(silver));
  prueba('sin la descripcion larga', !/hand crafted|precise guest/.test(JSON.stringify(r.body.lineas)));
}

grupo('eventos: los de un periodo con dia, invitados y paquete, para medir lo que consume cada paquete (Axel, 2026-11-29)');
{
  entorno();
  const det = (id, items, extra) => ({ status: 200, body: { event: Object.assign({ id, location_id: 15361, documents: [{ id: 1, line_items: items }] }, extra || {}) } });
  respuestas = { '/oauth2/token': LOGIN_OK,
    '/v1/events/search.json': { status: 200, body: { total_pages: 1, results: [
      { event: { id: 101, name: 'Smith wedding', status: 'DEFINITE', guest_count: 120, event_start: '2026-10-17T18:00:00-04:00', location_id: 15361 } },
      { event: { id: 102, name: 'Lost one', status: 'LOST', guest_count: 50, event_start: '2026-10-18T18:00:00-04:00', location_id: 15361 } },
      { event: { id: 103, name: 'Deleted', status: 'DEFINITE', guest_count: 40, deleted_at: '2026-10-01', event_start: '2026-10-19T18:00:00-04:00', location_id: 15361 } },
      { event: { id: 104, name: 'Brunch for Colleen', status: 'TENTATIVE', guest_count: 30, event_start: '2026-10-25T00:30:00Z', location_id: 15361 } },
      // TripleSeat ignora location_id en la búsqueda y devuelve las tres
      // locaciones (Axel, 2026-11-29: 304 eventos, 14 un sábado).
      { event: { id: 105, name: 'Other place', status: 'DEFINITE', guest_count: 60, event_start: '2026-10-17T18:00:00-04:00', location_id: 22225 } }
    ] } },
    '/v1/events/101.json': det(101, [
      { display_name: 'Silver Open Bar · 3 hours', category: 'Beverage', quantity: 118, price: '39.0' },
      { display_name: 'Consumption bar (after 8pm)', category: 'Beverage', quantity: 1, price: '0.0' },
      { display_name: 'Tacos', category: 'Food', quantity: 120 }]),
    '/v1/events/104.json': det(104, [
      { display_name: '', category: 'Beverage', quantity: 30, description: 'Mimosa tower for Colleen' }])
  };
  const r = await llamar({ accion: 'eventos', params: { location_id: 15361, event_start_date: '2026-10-01', event_end_date: '2026-10-31' } });
  const ev = (r.body && r.body.eventos) || [];
  prueba('contesta la lista, sin los LOST ni los borrados', r.body && r.body.ok && ev.map(e => e.id).join(',') === '101,104', JSON.stringify(r.body).slice(0, 300));
  const a = ev[0] || {}, b = ev[1] || {};
  prueba('cada uno con su dia (de Nueva York), sus invitados y su estado', a.dia === '2026-10-17' && a.invitados === 120 && a.estado === 'DEFINITE' && b.dia === '2026-10-24', JSON.stringify(ev));
  prueba('   y sus paquetes reconocidos, con las horas y cuantos', a.paquetes && a.paquetes.map(p => p.clave).join(',') === 'silver,consumo' && a.paquetes[0].horas === 3 && a.paquetes[0].cantidad === 118, JSON.stringify(a.paquetes));
  prueba('   y cuantas lineas de bebida no se reconocieron', b.paquetes.length === 0 && b.sinReconocer === 1 && a.sinReconocer === 0, JSON.stringify(b));
  prueba('sin nombres ni textos de clientes', !/Smith|Colleen|wedding|Mimosa tower|Lost one/.test(JSON.stringify(r.body)), JSON.stringify(r.body).slice(0, 400));
  prueba('dice cuantas paginas hay', r.body.pagina === 1 && r.body.paginas === 1);
  prueba('sólo lee: un POST para el token, lo demas GET', peticiones.filter(x => x.metodo !== 'GET').every(x => /oauth2\/token/.test(x.url)));
  prueba('el detalle se pide sólo de los que cuentan', !peticiones.some(x => /events\/10[235]\.json/.test(x.url)));
  prueba('los de otra locación no salen (la búsqueda no filtra)', !ev.some(e => e.id === 105) && ev.every(e => e.locacion === 15361), JSON.stringify(ev.map(e => [e.id, e.locacion])));
  // Sin locación en la búsqueda: la del detalle decide.
  respuestas['/v1/events/search.json'] = { status: 200, body: { results: [
    { event: { id: 101, status: 'DEFINITE', guest_count: 120, event_start: '2026-10-17T18:00:00-04:00' } },
    { event: { id: 106, status: 'DEFINITE', guest_count: 60, event_start: '2026-10-17T18:00:00-04:00' } }] } };
  respuestas['/v1/events/106.json'] = det(106, [{ display_name: 'Silver Open Bar', category: 'Beverage', quantity: 60 }], { location_id: 15362 });
  const r2 = await llamar({ accion: 'eventos', params: { location_id: 15361, event_start_date: '2026-10-01', event_end_date: '2026-10-31' } });
  prueba('   sin locación en la búsqueda, la del detalle decide', (r2.body.eventos || []).map(e => e.id).join(',') === '101', JSON.stringify(r2.body.eventos));
  const sin = await llamar({ accion: 'eventos', params: { event_start_date: '2026-10-01', event_end_date: '2026-10-31' } });
  prueba('sin locacion ni fechas no se llama a TripleSeat', sin.body && sin.body.ok === false && /location_id/.test(sin.body.error) && peticiones.length === 0, JSON.stringify(sin.body));
}

grupo('eventos: un detalle que TripleSeat no da a la primera se reintenta, y si no, se dice su codigo');
{
  // Con seis meses (Axel, 2026-11-29) TripleSeat no dio el detalle de
  // NINGUNO de 203 eventos, y en la primera corrida faltaron todos los
  // Silver: la función pedía ~200 detalles casi de golpe, no reintentaba
  // y se callaba qué contestó.
  entorno({ TRIPLESEAT_REINTENTO_MS: '1' });
  const det = { status: 200, body: { event: { id: 101, location_id: 15361, documents: [{ id: 1, line_items: [
    { display_name: 'Silver Open Bar', category: 'Beverage', quantity: 80 }] }] } } };
  const espera = { status: 429, body: { error: 'Too many requests' } };
  respuestas = { '/oauth2/token': LOGIN_OK,
    '/v1/events/search.json': { status: 200, body: { total_pages: 1, results: [
      { event: { id: 101, status: 'DEFINITE', guest_count: 80, event_start: '2026-10-17T18:00:00-04:00', location_id: 15361 } },
      { event: { id: 102, status: 'DEFINITE', guest_count: 40, event_start: '2026-10-18T18:00:00-04:00', location_id: 15361 } }] } },
    '/v1/events/101.json': [espera, espera, det],
    '/v1/events/102.json': [espera] };
  const r = await llamar({ accion: 'eventos', params: { location_id: 15361, event_start_date: '2026-10-01', event_end_date: '2026-10-31' } });
  const ev = (r.body && r.body.eventos) || [];
  const a = ev.find(e => e.id === 101) || {}, b = ev.find(e => e.id === 102) || {};
  prueba('tras dos "espera", el detalle llega y trae su paquete', !a.error && (a.paquetes || []).map(p => p.clave).join(',') === 'silver', JSON.stringify(a));
  prueba('si nunca llega, el evento dice el codigo que contesto TripleSeat', b.error === true && b.estadoDetalle === 429, JSON.stringify(b));
  prueba('   y no se reintenta sin fin', peticiones.filter(x => /events\/102\.json/.test(x.url)).length <= 4,
    String(peticiones.filter(x => /events\/102\.json/.test(x.url)).length));
  // Un 404 no es "espera": la segunda ruta (sin show_financial) y listo.
  respuestas['/v1/events/102.json'] = { status: 404, body: { error: 'not found' } };
  const r2 = await llamar({ accion: 'eventos', params: { location_id: 15361, event_start_date: '2026-10-01', event_end_date: '2026-10-31' } });
  const b2 = ((r2.body && r2.body.eventos) || []).find(e => e.id === 102) || {};
  prueba('un 404 no se reintenta y dice 404', b2.estadoDetalle === 404 && peticiones.filter(x => /events\/102\.json/.test(x.url)).length === 2,
    JSON.stringify(b2) + ' ' + peticiones.filter(x => /events\/102\.json/.test(x.url)).length);
}

grupo('el paquete de bar de cada linea, reconocido con la lista de Crown (Axel, 2026-11-29)');
{
  entorno();
  const ev = (loc, items) => ({ status: 200, body: { event: { id: 58038602, location_id: loc, documents: [{ id: 1, line_items: items }] } } });
  respuestas = { '/oauth2/token': LOGIN_OK, '/v1/events/58038602.json': ev(15361, [
    // Con display_name vacio y el nombre pegado a su texto, como llega.
    { display_name: '', category: 'Beverage', section: 'Beverage', quantity: 31, price: '26.0', menu_item_id: 4455,
      description: 'Silver Open Barhand crafted brews | house wine | house liquor highballs & Up Drinks | soft drinks',
      long_description: '<p><strong><u>Silver Open Bar</u></strong></p><p>hand crafted brews | house wine</p>' },
    { display_name: 'CONSUMPTION BAR ( after 8pm)', category: 'Beverage', quantity: 1, price: '0.0',
      description: 'CONSUMPTION BAR ( after 8pm)Charges are based on precise guest consumption' },
    { display_name: 'Platinum Open Bar · 3 hours | per person', category: 'Beverage', quantity: 80, price: '45.0' },
    { display_name: 'Gold Open Bar', category: 'Beverage', quantity: 40, price: '32.0' },
    { display_name: '', category: 'Beverage', quantity: 1, price: '4.0', description: 'Champagne toast for the bride and her sister Colleen' }
  ]) };
  const r = await llamar({ accion: 'detalle', params: { event_id: 58038602 } });
  const items = (((r.body.lineas || []).find(x => x.categoria === 'Beverage') || {}).items || []);
  const silver = items[0] || {}, cons = items[1] || {}, plat = items[2] || {}, gold = items[3] || {}, raro = items[4] || {};
  prueba('Silver: reconocido aunque el nombre venga pegado a su texto', silver.paquete && silver.paquete.clave === 'silver' && silver.paquete.nombre === 'Silver Open Bar', JSON.stringify(silver));
  prueba('   con sus horas por el precio ($26 a $13 la hora = 2)', silver.paquete && silver.paquete.horas === 2 && silver.cantidad === 31, JSON.stringify(silver.paquete));
  prueba('   y lo que incluye, de la hoja', silver.paquete && JSON.stringify(silver.paquete.incluye) === '["draught","vinoCasa","licorCasa"]');
  prueba('Consumption Bar: reconocido, sin horas', cons.paquete && cons.paquete.clave === 'consumo' && cons.paquete.horas === null, JSON.stringify(cons.paquete));
  prueba('las horas escritas en el texto mandan (3 hours)', plat.paquete && plat.paquete.clave === 'platinum' && plat.paquete.horas === 3, JSON.stringify(plat.paquete));
  prueba('un precio que no es un multiplo de la tarifa: horas sin saber, no adivinadas', gold.paquete && gold.paquete.clave === 'gold' && gold.paquete.horas === null, JSON.stringify(gold.paquete));
  prueba('lo que no esta en la lista: no reconocido, sin inventarle nombre', raro.paquete && raro.paquete.reconocido === false && !raro.paquete.nombre, JSON.stringify(raro.paquete));
  prueba('   y su texto (con el nombre de un cliente) no sale', !/Colleen|bride|hand crafted|precise guest/.test(JSON.stringify(r.body.lineas)), JSON.stringify(r.body).match(/.{60}Colleen.{20}/));
  prueba('sin los campos de diagnostico de antes', !items.some(i => 'texto' in i || 'esqueleto' in i || 'primero' in i || 'menu_item_id' in i), JSON.stringify(silver));
}
{
  entorno();
  // Jockey (15362) tiene su hoja desde el 2026-12-12: una locación
  // inventada hace de "sin lista".
  respuestas = { '/oauth2/token': LOGIN_OK, '/v1/events/58038602.json': { status: 200, body: { event: { id: 58038602, location_id: 99999,
    documents: [{ id: 1, line_items: [{ display_name: 'Silver Open Bar', category: 'Beverage', quantity: 10, price: '26.0' }] }] } } } };
  const r = await llamar({ accion: 'detalle', params: { event_id: 58038602 } });
  const it = (((r.body.lineas || []).find(x => x.categoria === 'Beverage') || {}).items || [])[0] || {};
  prueba("una locacion sin su lista: lo dice, no adivina con la de Crown", it.paquete && it.paquete.sinLista === true && !it.paquete.clave, JSON.stringify(it.paquete));
}

grupo("los paquetes de Will's & Bill's, de su hoja \"Beverage Packages\" (Axel, 2026-12-01)");
{
  entorno();
  respuestas = { '/oauth2/token': LOGIN_OK, '/v1/events/7001.json': { status: 200, body: { event: { id: 7001, location_id: 22225,
    documents: [{ id: 1, line_items: [
      { display_name: '', category: 'Beverage', quantity: 40, price: '30.0', description: 'Main Line Open Barcraft draft beer, premium wines',
        long_description: '<p><strong>Main Line Open Bar</strong></p><p>craft draft beer</p>' },
      { display_name: 'Cosmopolitan Open Bar · 3 hours', category: 'Beverage', quantity: 60, price: '51.0' },
      { display_name: 'Seasonal Open Bar', category: 'Beverage', quantity: 20, price: '20.0' },
      { display_name: 'Uptown Open Bar', category: 'Beverage', quantity: 25, price: '39.0' },
      { display_name: 'Luxe Brunch Open Bar', category: 'Beverage', quantity: 30, price: '28.0' },
      { display_name: 'Consumption Bar', category: 'Beverage', quantity: 1, price: '0.0' },
      { display_name: 'Cash Bar', category: 'Beverage', quantity: 1, price: '0.0' },
      { display_name: 'Silver Open Bar', category: 'Beverage', quantity: 10, price: '26.0' }] }] } } } };
  const r = await llamar({ accion: 'detalle', params: { event_id: 7001 } });
  const its = (((r.body.lineas || []).find(x => x.categoria === 'Beverage') || {}).items || []).map(i => i.paquete || {});
  prueba('cada paquete de su hoja, reconocido aunque venga pegado a su texto', its.map(p => p.clave || '·').join(',') === 'mainline,cosmo,seasonal,uptown,brunch,consumo,cash,·',
    its.map(p => p.clave || JSON.stringify(p)).join(','));
  prueba('   con las horas por el precio o por el texto (Main Line $30 a $15 = 2; Cosmopolitan "3 hours")', its[0].horas === 2 && its[1].horas === 3 && its[2].horas === 2 && its[3].horas === 3 && its[4].horas === 2,
    its.map(p => p.horas).join(','));
  prueba('   un paquete de Crown (Silver) no es de aquí: no reconocido, sin lista no', its[7].reconocido === false && !its[7].sinLista, JSON.stringify(its[7]));
  const BP = require(path.join(__dirname, '..', 'src/bar-packages.js'));
  const wb = BP.POR_LOCACION[22225] || [];
  prueba('las tarifas de la hoja: Seasonal 10, Uptown 13, Luxe Brunch 14, Main Line 15, Cosmopolitan 17',
    ['seasonal', 'uptown', 'brunch', 'mainline', 'cosmo'].map(k => (wb.find(p => p.clave === k) || {}).porHora).join(',') === '10,13,14,15,17');
  prueba('lo que incluye cada uno', JSON.stringify((wb.find(p => p.clave === 'mainline') || {}).incluye) === '["draught","vinoPremium","licorSilver","upCocktails"]' &&
    JSON.stringify((wb.find(p => p.clave === 'cosmo') || {}).incluye) === '["draught","vinoPremium","licorGold","upCocktails"]');
  const nv = (BP.NIVELES_POR || {})[22225] || {};
  prueba('y las marcas de cada nivel (Gold y Silver de su hoja)', (nv.gold || []).includes('Woodford Reserve Bourbon') && (nv.silver || []).includes('Jose Cuervo Tequila') &&
    (nv.vinoPremium || []).includes('Riesling'));
  prueba('Crown no cambia', (BP.NIVELES_POR || {})[15361] === BP.NIVELES && (BP.POR_LOCACION[15361] || []).length === 8);
}
grupo('los paquetes de Jockey, de su hoja "Beverage Packages" (Axel, 2026-12-12)');
{
  entorno();
  respuestas = { '/oauth2/token': LOGIN_OK, '/v1/events/7101.json': { status: 200, body: { event: { id: 7101, location_id: 15362,
    documents: [{ id: 1, line_items: [
      { display_name: '', category: 'Beverage', quantity: 40, price: '26.0', description: 'Pimlico Open Barcraft draught & bottled beers, house wines' },
      { display_name: 'Jockey Tavern Open Bar', category: 'Beverage', quantity: 30, price: '30.0' },
      { display_name: 'Belmont Park Open Bar', category: 'Beverage', quantity: 50, price: '32.0' },
      { display_name: 'Churchill Downs Open Bar · 4 hours', category: 'Beverage', quantity: 80, price: '70.0' },
      { display_name: 'Luxe Brunch Open Bar', category: 'Beverage', quantity: 25, price: '30.0' },
      { display_name: 'Consumption Bar (after 9pm)', category: 'Beverage', quantity: 1, price: '0.0' },
      { display_name: 'Cash Bar', category: 'Beverage', quantity: 1, price: '0.0' },
      { display_name: 'Silver Open Bar', category: 'Beverage', quantity: 10, price: '26.0' },
      { display_name: 'Main Line Open Bar', category: 'Beverage', quantity: 10, price: '30.0' }] }] } } } };
  const r = await llamar({ accion: 'detalle', params: { event_id: 7101 } });
  const its = (((r.body.lineas || []).find(x => x.categoria === 'Beverage') || {}).items || []).map(i => i.paquete || {});
  prueba('cada paquete de su hoja, reconocido aunque venga pegado a su texto', its.map(p => p.clave || '·').join(',') === 'pimlico,jtavern,belmont,churchill,brunch,consumo,cash,·,·',
    its.map(p => p.clave || JSON.stringify(p)).join(','));
  prueba('   con las horas por el precio o por el texto (Pimlico $26 a $13 = 2; Churchill "4 hours")',
    [0, 1, 2, 3, 4].map(i => its[i].horas).join(',') === '2,3,2,4,2', its.map(p => p.horas).join(','));
  prueba('   los de Crown (Silver) y Will\'s & Bill\'s (Main Line) no son de aquí', its[7].reconocido === false && its[8].reconocido === false && !its[7].sinLista);
  const BP = require(path.join(__dirname, '..', 'src/bar-packages.js'));
  const jk = BP.POR_LOCACION[15362] || [];
  const de = (k) => jk.find(p => p.clave === k) || {};
  prueba('las tarifas de la hoja: Jockey Tavern 10, Pimlico 13, Luxe Brunch 15, Belmont Park 16, Churchill Downs 18',
    ['jtavern', 'pimlico', 'brunch', 'belmont', 'churchill'].map(k => de(k).porHora).join(',') === '10,13,15,16,18');
  prueba('lo que incluye cada uno: todos con draught y cerveza embotellada', ['jtavern', 'pimlico', 'belmont', 'churchill', 'brunch'].every(k => de(k).incluye.includes('draught') && de(k).incluye.includes('botella')));
  prueba('Churchill Downs: Grand Prix y el bar de Mint Julep; Brunch: los Espresso Martinis',
    de('churchill').incluye.includes('licorGrandPrix') && de('churchill').incluye.includes('mintJulep') && de('brunch').incluye.includes('espresso') &&
    de('pimlico').incluye.includes('licorCasa') && de('belmont').incluye.includes('licorPremium') && !de('jtavern').incluye.some(k => /^licor/.test(k)));
  const nv = (BP.NIVELES_POR || {})[15362] || {};
  prueba('las marcas: Grand Prix y Premium de su hoja (Premium con Jose Cuervo)', (nv.grandPrix || []).includes('Knob Creek Rye') && (nv.premium || []).includes('Jose Cuervo Tequila') &&
    !(BP.NIVELES.premium || []).includes('Jose Cuervo Tequila') && (nv.vinoPremium || []).includes('Malbec'));
  prueba('sin consumo medido todavía: no se inventa', !(BP.CONSUMO || {})[15362]);
}
grupo('Crown: Mimosa Open Bar (Axel, 2026-12-07: el Baby Shower del sábado 12 salía "Bar ?")');
{
  entorno();
  respuestas = { '/oauth2/token': LOGIN_OK, '/v1/events/7101.json': { status: 200, body: { event: { id: 7101, location_id: 15361,
    documents: [{ id: 1, line_items: [
      { display_name: '', category: 'Beverage', quantity: 30, price: '0.0',
        description: 'Mimosa Open BarProsecco| assorted juices|soft drinks | coffee | Tea |iced tea |Lemonade | water 3 hours| per person' }] }] } } } };
  const r = await llamar({ accion: 'detalle', params: { event_id: 7101 } });
  const p = ((((r.body.lineas || []).find(x => x.categoria === 'Beverage') || {}).items || [])[0] || {}).paquete || {};
  prueba('reconocido aunque venga pegado a su texto, con sus 3 horas del texto', p.clave === 'mimosa' && p.nombre === 'Mimosa Open Bar' && p.horas === 3, JSON.stringify(p));
  const BP = require(path.join(__dirname, '..', 'src/bar-packages.js'));
  const m = BP.POR_LOCACION[15361].find(x => x.clave === 'mimosa') || {};
  prueba('   sin tarifa inventada (la hoja de cocina no la dice) y con lo que incluye: prosecco y jugos', m.porHora === null && JSON.stringify(m.incluye) === '["mimosas"]', JSON.stringify(m));
  const cm = (((BP.CONSUMO[15361] || {}).paquetes || {}).mimosa) || {};
  prueba('   medido (bsEventos 183 días, 2026-12-07): 12 eventos, 464 invitados, 11.1 por cada 100, casi todo prosecco',
    cm.eventos === 12 && cm.invitados === 464 && cm.por100 === 11.1 && (cm.productos || {})['Nino Ardevi Prosecco Extra Dry Veneto Vintage'] === 8.04, JSON.stringify(cm));
  prueba('   no es de Will\'s & Bill\'s', !BP.POR_LOCACION[22225].some(x => x.clave === 'mimosa'));
}
{
  const BP = require(path.join(__dirname, '..', 'src/bar-packages.js'));
  prueba('el catalogo: los cinco open bar de Crown con su tarifa', ['silver', 'tavern', 'gold', 'platinum', 'brunch'].map(k => (BP.POR_LOCACION[15361].find(p => p.clave === k) || {}).porHora).join(',') === '13,10,15,17,12');
  prueba('y las marcas de cada nivel', BP.NIVELES.platino.includes('Grey Goose Vodka') && BP.NIVELES.premium.includes("Tito's Vodka") && BP.NIVELES.vinoPremium.includes('Prosecco'));
}

{
  entorno();
  respuestas = { '/oauth2/token': LOGIN_OK,
    '/v1/menu_items.json': { status: 404, body: { error: 'nope' } },
    '/v1/menus.json': { status: 200, body: { menus: [
      { menu: { id: 1, name: 'Bar Packages', menu_items: [
        { id: 4455, name: 'Silver Open Bar', category: 'Beverage', price: '26.0',
          description: 'hand crafted brews | house wine | house liquor highballs & Up Drinks | soft drinks | coffee | tea' },
        { id: 4456, name: 'Gold Open Bar', category_name: 'Beverage', price: '32.0' }] } },
      { menu: { id: 2, name: 'Dinner', menu_items: [{ id: 5001, name: 'Chicken Marsala', category: 'Food', price: '28.0' }] } }
    ] } } };
  const r = await llamar({ accion: 'catalogo' });
  const ps = r.body.productos || [];
  prueba('prueba las rutas del catalogo y se queda con la que contesta', r.body.ok === true && r.body.ruta === '/v1/menus.json', r.body.ruta);
  const silver = ps.find(x => x.id === 4455) || {};
  prueba('cada producto con su id, nombre, categoria y precio', silver.nombre === 'Silver Open Bar' &&
    silver.categoria === 'Beverage' && silver.precio === '26.0', JSON.stringify(silver));
  prueba('y el menu del que cuelga', silver.menu === 'Bar Packages', JSON.stringify(silver));
  prueba('los de todos los menus', ps.length === 3 && ps.some(x => x.id === 5001), JSON.stringify(ps));
  prueba('sin la descripcion larga', !/hand crafted/.test(JSON.stringify(ps)), JSON.stringify(ps));
}

grupo('lo que viene alrededor de la lista no se pierde');
{
  entorno();
  respuestas = { '/oauth2/token': LOGIN_OK, '/v1/events.json': { status: 200,
    headers: { 'x-total-pages': '12', 'link': '<https://api.tripleseat.com/v1/events.json?page=12>; rel="last"', 'set-cookie': 'sesion=ojo' },
    body: { events: [{ event: { id: 1 } }], total_pages: 12, current_page: 1, filtro: { desde: 'x' } } } };
  const r = await llamar({ accion: 'events' });
  prueba('los datos sueltos del envoltorio', r.body.envoltorio && r.body.envoltorio.total_pages === 12 &&
    r.body.envoltorio.current_page === 1, JSON.stringify(r.body.envoltorio));
  prueba('un objeto del envoltorio, sólo por sus nombres', r.body.envoltorio &&
    JSON.stringify(r.body.envoltorio.filtro) === '["desde"]', JSON.stringify(r.body.envoltorio));
  prueba('las cabeceras de paginacion', r.body.cabeceras && r.body.cabeceras['x-total-pages'] === '12' &&
    /rel="last"/.test(r.body.cabeceras.link || ''), JSON.stringify(r.body.cabeceras));
  prueba('y ninguna otra cabecera', !JSON.stringify(r.body).includes('sesion=ojo'));
}

grupo('lo anidado, por sus nombres y nunca por sus valores');
{
  entorno();
  respuestas = { '/oauth2/token': LOGIN_OK, '/v1/events.json': { status: 200, body: { events: [
    { event: { id: 1, contact: { first_name: 'Anabela', email: 'ana@cliente.test' },
               rooms: [{ id: 3, name: 'Wine Cellar' }], menu: { items: [{ name: 'Bud' }] } } },
    { event: { id: 2, contact: { first_name: 'Rober', phone: '555' }, rooms: [] } }
  ] } } };
  const r = await llamar({ accion: 'events' });
  const f = r.body.forma || {};
  prueba('cada campo anidado, con cuantas veces viene', f.contact && f.contact.veces === 2 && f.contact.tipo === 'objeto',
    JSON.stringify(f));
  prueba('con la union de sus nombres', f.contact && ['email', 'first_name', 'phone'].every(k => f.contact.claves.includes(k)),
    JSON.stringify(f.contact));
  prueba('una lista dice los nombres de lo que lleva dentro', f.rooms && f.rooms.tipo === 'lista' &&
    f.rooms.claves.includes('name'), JSON.stringify(f.rooms));
  prueba('y marca lo que vuelve a anidar', f.menu && f.menu.claves.includes('items[]'), JSON.stringify(f.menu));
  const txt = JSON.stringify(f);
  prueba('sin un solo valor', !/Anabela|ana@cliente|Rober|555|Wine Cellar|Bud/.test(txt), txt);
}

grupo('eventos: el tipo de evento, sin la kitchen sheet (Axel, 2026-12-01)');
{
  // T2: el tipo sale de las palabras del NOMBRE del evento, en el
  // servidor, y sólo viaja la categoría: el nombre (con el del cliente)
  // nunca sale. La kitchen sheet (K3) se quitó el mismo día ("no es muy
  // útil"): las líneas del contrato no viajan.
  entorno();
  const det = (id, items) => ({ status: 200, body: { event: { id, location_id: 15361, documents: [{ id: 1, title: 'Contract & Event Order', line_items: items }] } } });
  const ev = (id, name) => ({ event: { id, name, status: 'DEFINITE', guest_count: 54, event_start: '2026-12-05T18:00:00-05:00', location_id: 15361 } });
  respuestas = { '/oauth2/token': LOGIN_OK,
    '/v1/events/search.json': { status: 200, body: { total_pages: 1, results: [
      ev(201, 'Smith Rehearsal Dinner'), ev(202, "Jenna's Baby Shower"), ev(203, 'Kowalski 70th Birthday'),
      ev(204, 'Acme Corp holiday party'), ev(205, 'Party at the bar'), ev(206, null),
      // "dinner" (Axel, 2026-12-01: el del miércoles era un business dinner y
      // salía "Other").
      ev(207, 'Jones Business Dinner'), ev(208, 'Miller family dinner')] } },
    '/v1/events/201.json': det(201, [
      { display_name: '', category: 'Food', quantity: 54, price: '9.0', total_price: '486.0', description: 'Caesar saladromaine, parmesan',
        long_description: '<p><strong>Caesar salad</strong></p><p>romaine, parmesan</p>' },
      { display_name: 'Chicken piccata', category: 'Food', quantity: 30, price: '28.0', total_price: '840.0' },
      { display_name: '', category: 'Food', quantity: 1, price: '0.0', description: 'Allergy note for the Smith family' },
      { display_name: '', category: 'Beverage', section: 'Beverage', quantity: 54, price: '26.0', total_price: '1404.0',
        description: 'Silver Open Barhand crafted brews | house wine',
        long_description: '<p><strong><u>Silver Open Bar</u></strong></p><p>hand crafted brews | house wine</p>' }]),
    '/v1/events/202.json': det(202, [{ display_name: 'Consumption Bar', category: 'Beverage', quantity: 1, price: '0.0' }]),
    '/v1/events/207.json': det(207, []), '/v1/events/208.json': det(208, []),
    '/v1/events/203.json': det(203, []), '/v1/events/204.json': det(204, []), '/v1/events/205.json': det(205, []), '/v1/events/206.json': det(206, [])
  };
  const r = await llamar({ accion: 'eventos', params: { location_id: 15361, event_start_date: '2026-12-01', event_end_date: '2026-12-08' } });
  const es = (r.body && r.body.eventos) || [];
  const de = (id) => es.find(e => e.id === id) || {};
  prueba('el tipo, de las palabras del nombre', de(201).tipo === 'Rehearsal dinner' && de(202).tipo === 'Baby shower' && de(203).tipo === 'Birthday' &&
    de(204).tipo === 'Holiday party', JSON.stringify(es.map(e => [e.id, e.tipo])));
  prueba('   "dinner": un business dinner y cualquier otra cena; el rehearsal dinner sigue siendo el suyo', de(207).tipo === 'Business dinner' &&
    de(208).tipo === 'Dinner' && de(201).tipo === 'Rehearsal dinner', JSON.stringify([de(207).tipo, de(208).tipo]));
  prueba('   sin una palabra conocida, "Other"; sin nombre, nada', de(205).tipo === 'Other' && de(206).tipo === null, JSON.stringify([de(205).tipo, de(206).tipo]));
  prueba('   y el nombre no sale nunca', !/Smith|Jenna|Kowalski|Acme|Party at the bar|Jones|Miller/.test(JSON.stringify(r.body)), JSON.stringify(r.body).match(/.{40}(Smith|Jenna|Kowalski|Acme).{20}/));
  prueba('sin la kitchen sheet: ni la hoja ni el texto de sus líneas', es.every(e => !('hoja' in e)) &&
    !/Caesar|piccata|romaine|Allergy|hand crafted/.test(JSON.stringify(r.body)), JSON.stringify(de(201)));
}

grupo('eventos: el total del contrato, comida y bebida sin impuesto ni servicio (Axel, 2026-12-02)');
{
  // La caja Events de la pantalla de locaciones: sólo informa, no se suma
  // a Net sales. Axel eligió actual_amount (las líneas del contrato, sin
  // impuesto ni servicio), que se lee igual que el Net sales de Toast; no
  // grand_total. Medido en Crown: 866.15 de líneas + 221.12 de impuesto y
  // servicio = 1087.27 de grand_total.
  entorno();
  const det = (id, extra) => ({ status: 200, body: { event: Object.assign({ id, location_id: 15361, documents: [{ id: 1, line_items: [
    { display_name: 'Consumption Bar', category: 'Beverage', quantity: 1, price: '0.0' }] }] }, extra) } });
  const ev = (id) => ({ event: { id, name: 'Smith party', status: 'DEFINITE', guest_count: 22, event_start: '2026-11-27T18:00:00-05:00', location_id: 15361 } });
  respuestas = { '/oauth2/token': LOGIN_OK,
    '/v1/events/search.json': { status: 200, body: { total_pages: 1, results: [ev(301), ev(302), ev(303), ev(304), ev(305)] } },
    '/v1/events/301.json': det(301, { actual_amount: '866.15', grand_total: '1087.27', amount_due: '987.27', deposit_amount: '100.0' }),
    '/v1/events/302.json': det(302, { actual_amount: 1348.5, grand_total: 1699.11 }),
    '/v1/events/303.json': det(303, { grand_total: '500.0' }),
    '/v1/events/304.json': det(304, { actual_amount: 'n/a' }),
    '/v1/events/305.json': { status: 404, body: {} }
  };
  const r = await llamar({ accion: 'eventos', params: { location_id: 15361, event_start_date: '2026-11-27', event_end_date: '2026-11-28' } });
  const es = (r.body && r.body.eventos) || [];
  const de = (id) => es.find(e => e.id === id) || {};
  prueba('el contrato es actual_amount, como número', de(301).contrato === 866.15 && de(302).contrato === 1348.5, JSON.stringify(es.map(e => [e.id, e.contrato])));
  prueba('   no grand_total: sin actual_amount, null y no se adivina', de(303).contrato === null, JSON.stringify(de(303)));
  prueba('   un valor que no es número, null', de(304).contrato === null, JSON.stringify(de(304)));
  prueba('   sin detalle, null', de(305).error === true && de(305).contrato === null, JSON.stringify(de(305)));
  prueba('   ni el depósito ni lo que falta por pagar viajan', !/987\.27|1087\.27|amount_due|deposit/.test(JSON.stringify(r.body)), JSON.stringify(de(301)));
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') +
            '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);

})();
