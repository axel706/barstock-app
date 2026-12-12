#!/usr/bin/env node
// La carga diaria de eventos de TripleSeat (lib/tripleseat-cron.js, Axel
// 2026-12-02: "los eventos no cambian, una petición al día debería ser más
// que suficiente"). TripleSeat contestó 429 al detalle de todos los eventos
// porque cada aparato le preguntaba al abrir. Lo que no puede volver a
// pasar:
//   1. La primera carga guarda cada evento con su paquete y su contrato, y
//      ningún texto del cliente.
//   2. Lo que no cambió NO se vuelve a pedir: una carga sin cambios es sólo
//      las búsquedas.
//   3. Un evento que cambió se relee; si TripleSeat no da su detalle, se
//      queda el de antes.
//   4. Uno nuevo sin detalle se guarda diciendo por qué (429), y uno que
//      no cupo en el tiempo, con 0.
//   5. Lo que desapareció de la búsqueda se quita; si la búsqueda falló, no.
//   6. Refresh no pregunta si la última carga es reciente.
//   7. El cron exige CRON_SECRET.

const path = require('path');
const RAIZ = path.join(__dirname, '..');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'srv',
  TRIPLESEAT_CLIENT_ID: 'uid-1', TRIPLESEAT_CLIENT_SECRET: 'sec-1', TRIPLESEAT_REINTENTO_MS: '1' });

// ── TripleSeat y Supabase de mentira ──
const tabla = new Map();
let estado = null;
let busqueda = [];          // lo que contesta la búsqueda (todas las locaciones: TripleSeat ignora location_id)
let busquedaFalla = false, TOKEN_MALO = false;
const detalles = {};        // id → { status, body }
let pedidos = [];           // los detalles pedidos
let buscadas = 0;
const linea = (n) => ({ display_name: n, category: 'Beverage', quantity: 1, price: '0.0' });
const det = (id, loc, nombreBar, contrato) => ({ status: 200, body: { event: { id, location_id: loc, actual_amount: contrato,
  documents: [{ id: 1, line_items: [linea(nombreBar)] }] } } });
const ev = (id, loc, dia, inv, extra) => ({ event: Object.assign({ id, name: 'Smith Birthday party', status: 'DEFINITE', guest_count: inv,
  event_start: dia + 'T18:00:00-05:00', location_id: loc }, extra || {}) });

const resp = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body), headers: { get: () => null } });
global.fetch = async (u, op) => {
  const m = (op && op.method) || 'GET';
  if (u.includes('/oauth2/token')) return TOKEN_MALO ? resp(401, { error: 'invalid_client' }) : resp(200, { access_token: 'tok', expires_in: 7200 });
  if (u.includes('/v1/events/search.json')) { buscadas++; return busquedaFalla ? resp(500, {}) : resp(200, { total_pages: 1, results: busqueda }); }
  const d = /\/v1\/events\/(\d+)\.json/.exec(u);
  if (d) { pedidos.push(Number(d[1])); const r = detalles[d[1]] || { status: 404, body: {} }; return resp(r.status, r.body); }
  if (u.startsWith('https://sb.test/rest/v1/tripleseat_sync')) {
    if (m === 'GET') return resp(200, estado ? [estado] : []);
    // merge-duplicates: lo que no se manda se queda, como en PostgREST.
    estado = Object.assign({}, estado || {}, JSON.parse(op.body)[0]); return resp(201, null);
  }
  if (u.startsWith('https://sb.test/rest/v1/tripleseat_events')) {
    const q = new URL(u).searchParams;
    if (m === 'GET') {
      const de = (q.get('dia') || '').replace('gte.', '');
      const filas = [...tabla.values()].filter(f => f.dia >= new URL(u).search.match(/dia=gte\.([\d-]+)/)[1] && f.dia < new URL(u).search.match(/dia=lt\.([\d-]+)/)[1]);
      void de; return resp(200, filas);
    }
    if (m === 'POST') { for (const f of JSON.parse(op.body)) tabla.set(f.event_id, f); return resp(201, null); }
    if (m === 'DELETE') {
      const s = decodeURIComponent(new URL(u).search);
      const loc = Number(/ts_location=eq\.(\d+)/.exec(s)[1]);
      const desde = /dia=gte\.([\d-]+)/.exec(s)[1], hasta = /dia=lt\.([\d-]+)/.exec(s)[1];
      const fuera = /event_id=not\.in\.\(([\d,]+)\)/.exec(s);
      const quedan = fuera ? fuera[1].split(',').map(Number) : [];
      for (const [id, f] of [...tabla]) if (f.ts_location === loc && f.dia >= desde && f.dia < hasta && !quedan.includes(id)) tabla.delete(id);
      return resp(204, null);
    }
  }
  return resp(404, {});
};

const C = require(path.join(RAIZ, 'lib/tripleseat-cron.js'));
const HOY = '2026-12-02', AHORA = Date.parse('2026-12-02T15:00:00Z');
const cargar = (o) => { pedidos = []; buscadas = 0; return C.cargar(Object.assign({ hoy: HOY, ahora: AHORA, origen: 'cron' }, o || {})); };

(async () => {

grupo('1. la primera carga');
busqueda = [ev(1, 15361, '2026-12-03', 40), ev(2, 15361, '2026-12-05', 80), ev(3, 22225, '2026-12-04', 30)];
detalles[1] = det(1, 15361, 'Silver Open Bar', '866.15');
detalles[2] = det(2, 15361, 'Consumption Bar', 1200);
detalles[3] = det(3, 22225, 'Main Line Open Bar', '500');
let r = await cargar();
prueba('carga bien y lo dice', r.ok && r.eventos === 3 && r.detalles === 3, JSON.stringify(r));
prueba('cada detalle se pide UNA vez aunque la búsqueda traiga todo en cada locación', [1, 2, 3].every(id => pedidos.filter(x => x === id).length === 1), JSON.stringify(pedidos));
prueba('una búsqueda por locación con TripleSeat', buscadas === 3, String(buscadas));
const f1 = tabla.get(1) || {};
prueba('cada evento con su locación, día, invitados, tipo, paquete y contrato', f1.ts_location === 15361 && f1.dia === '2026-12-03' && f1.invitados === 40 &&
  f1.tipo === 'Birthday' && f1.paquetes[0] && f1.paquetes[0].clave === 'silver' && f1.contrato === 866.15 && !f1.error, JSON.stringify(f1));
prueba('ningún texto del cliente en lo guardado', !/Smith/.test(JSON.stringify([...tabla.values()])));
prueba('el estado de la carga queda guardado', estado && estado.ok === true && estado.eventos === 3 && estado.desde === '2026-11-25' && estado.hasta === '2027-01-06', JSON.stringify(estado));

grupo('2. sin cambios no se pide ningún detalle');
r = await cargar();
prueba('sólo las búsquedas', r.ok && pedidos.length === 0 && r.reusados === 3 && buscadas === 3, JSON.stringify({ pedidos, r }));
prueba('   y lo guardado sigue igual', (tabla.get(1) || {}).paquetes[0].clave === 'silver' && (tabla.get(3) || {}).contrato === 500);

grupo('3. lo que cambia se relee; si TripleSeat no lo da, se queda lo de antes');
busqueda[1] = ev(2, 15361, '2026-12-05', 95);
detalles[2] = { status: 429, body: {} };
r = await cargar();
prueba('sólo se pide el que cambió', pedidos.length && pedidos.every(x => x === 2), JSON.stringify(pedidos));
const f2 = tabla.get(2) || {};
prueba('con 429, los invitados nuevos y el paquete de antes, sin error', f2.invitados === 95 && f2.paquetes[0] && f2.paquetes[0].clave === 'consumo' && !f2.error, JSON.stringify(f2));
prueba('   guardado con su firma de antes, para que la próxima carga lo vuelva a pedir', /,80,/.test(f2.firma || ''), f2.firma);
pedidos = [];
detalles[2] = det(2, 15361, 'Gold Open Bar', 1500);
r = await cargar();
prueba('   y al contestar, lo nuevo', pedidos.includes(2) && (tabla.get(2) || {}).paquetes[0].clave === 'gold' && (tabla.get(2) || {}).contrato === 1500, JSON.stringify(tabla.get(2)));

grupo('4. uno nuevo sin detalle se guarda diciendo por qué');
busqueda.push(ev(4, 15361, '2026-12-06', 50));
detalles[4] = { status: 429, body: {} };
r = await cargar();
prueba('error con 429, y la carga lo cuenta', (tabla.get(4) || {}).error === true && (tabla.get(4) || {}).estado_detalle === 429 && r.sinDetalle === 1, JSON.stringify(tabla.get(4)));
busqueda.push(ev(5, 15361, '2026-12-07', 20));
detalles[5] = det(5, 15361, 'Silver Open Bar', 100);
r = await cargar({ presupuestoMs: -1 });
prueba('sin tiempo, no se pide y queda con 0 ("aún no se leyó")', !pedidos.includes(5) && (tabla.get(5) || {}).error === true && (tabla.get(5) || {}).estado_detalle === 0, JSON.stringify({ pedidos, f: tabla.get(5) }));
r = await cargar();
prueba('   la siguiente carga lo lee', pedidos.includes(5) && (tabla.get(5) || {}).error === false, JSON.stringify(tabla.get(5)));

grupo('5. lo que ya no está se quita; con la búsqueda caída, no');
busqueda = busqueda.filter(x => x.event.id !== 1);
r = await cargar();
prueba('el evento 1 desapareció de TripleSeat y de la tabla', !tabla.has(1) && tabla.has(2) && tabla.has(3), JSON.stringify([...tabla.keys()]));
const antesFallo = estado.fetched_at;
busquedaFalla = true;
r = await cargar({ ahora: AHORA + 3600000 });  // otra hora: si la escribiera, se notaría
prueba('la búsqueda falla: no se borra nada y el estado lo dice', !r.ok && tabla.has(2) && tabla.has(3) && estado.ok === false && /TripleSeat|500/.test(estado.error || ''), JSON.stringify({ r, estado }));
prueba('   y "Read" sigue siendo la de la última carga que guardó', estado.fetched_at === antesFallo && !!estado.intento_at, JSON.stringify(estado));
busquedaFalla = false;

grupo('6. Refresh');
TOKEN_MALO = true;
await cargar();
TOKEN_MALO = false;
pedidos = []; buscadas = 0;
r = await C.refrescar({ ahora: Date.parse(estado.intento_at) + 60000, hoy: HOY });
prueba('al minuto de un fallo, Refresh no le insiste a TripleSeat', !r.ok && r.reciente && buscadas === 0, JSON.stringify(r));
r = await C.refrescar({ ahora: Date.parse(estado.intento_at) + 3 * 60000, hoy: HOY });
prueba('   a los 3, sí', r.ok && buscadas === 3, JSON.stringify({ r, buscadas }));
await cargar();
pedidos = []; buscadas = 0;
r = await C.refrescar({ ahora: Date.parse(estado.fetched_at) + 4 * 60000, hoy: HOY });
prueba('a los 4 minutos de una carga buena no pregunta a TripleSeat', r.ok && r.reciente && buscadas === 0, JSON.stringify(r));
r = await C.refrescar({ ahora: Date.parse(estado.fetched_at) + 11 * 60000, hoy: HOY });
prueba('a los 11, sí', r.ok && !r.reciente && buscadas === 3, JSON.stringify({ r, buscadas }));
const handler = require(path.join(RAIZ, 'lib/tripleseat.js'));
const res = { code: 0, body: null, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
await handler({ method: 'POST', headers: {}, query: {}, body: { action: 'refrescar' } }, res);
prueba('la acción `refrescar` de TripleSeat lo hace', res.code === 200 && res.body && res.body.ok, JSON.stringify(res.body));

grupo('6b. Refresh sigue si la última carga dejó eventos sin leer con la hoja de hoy');
// Axel, 2026-12-12: la hoja de Jockey llegó después de la carga de la
// mañana. Todos los eventos quedan con la versión vieja de las hojas, y
// una carga sólo lee los que caben en PRESUPUESTO_MS: Refresh tiene que
// poder seguir aunque la última carga sea de hace un minuto.
detalles[4] = det(4, 15361, 'Silver Open Bar', 300);
const T6 = AHORA + 5 * 3600000;
r = await cargar({ ahora: T6 });
prueba('una carga completa dice que no queda ninguno', r.ok && r.pendientes === 0, JSON.stringify(r));
const f3 = tabla.get(3);
tabla.set(3, Object.assign({}, f3, { paquetes_v: 'hojavieja' }));
pedidos = []; buscadas = 0;
r = await C.refrescar({ ahora: T6 + 60000, hoy: HOY });
prueba('con un evento leído con otra hoja, al minuto Refresh sí lo relee', r.ok && !r.reciente && pedidos.includes(3) && (tabla.get(3) || {}).paquetes_v === C.VERSION,
  JSON.stringify({ r, pedidos, f: tabla.get(3) }));
busqueda.push(ev(7, 15361, '2026-12-09', 70));
detalles[7] = det(7, 15361, 'Gold Open Bar', 900);
r = await cargar({ ahora: T6 + 2 * 60000, presupuestoMs: -1 });
prueba('sin tiempo para todos, la carga dice cuántos quedan', r.ok && r.pendientes === 1, JSON.stringify(r));
pedidos = []; buscadas = 0;
r = await C.refrescar({ ahora: T6 + 3 * 60000, hoy: HOY });
prueba('   y Refresh sigue con ellos aunque la carga sea de hace un minuto', r.ok && !r.reciente && pedidos.includes(7) && r.pendientes === 0, JSON.stringify({ r, pedidos }));
pedidos = []; buscadas = 0;
r = await C.refrescar({ ahora: T6 + 4 * 60000, hoy: HOY });
prueba('   con todo leído, a los pocos minutos no le pregunta a TripleSeat', r.ok && r.reciente && buscadas === 0, JSON.stringify({ r, buscadas }));

grupo('7. el cron');
const fs = require('fs');
const { cronTripleseat } = C;
const res2 = { code: 0, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
delete process.env.CRON_SECRET;
await cronTripleseat({ headers: {} }, res2);
prueba('sin CRON_SECRET no corre', res2.code === 500 && /CRON_SECRET/.test(res2.body.error));
process.env.CRON_SECRET = 'cs';
await cronTripleseat({ headers: { authorization: 'Bearer otro' } }, res2);
prueba('con otra llave, 401', res2.code === 401);
await cronTripleseat({ headers: { authorization: 'Bearer cs' } }, res2);
prueba('con la suya, carga', res2.code === 200 && res2.body.ok, JSON.stringify(res2.body));
const vj = JSON.parse(fs.readFileSync(path.join(RAIZ, 'vercel.json'), 'utf8'));
const crons = vj.crons.filter(c => /provider=tripleseat&cron=sync/.test(c.path));
prueba('vercel.json la programa dos veces, antes del correo de la mañana', crons.length === 2 && crons.every(c => /^\d+ (11|12) \* \* \*$/.test(c.schedule)), JSON.stringify(crons));
const api = fs.readFileSync(path.join(RAIZ, 'api/integrations.js'), 'utf8');
prueba('api/integrations.js la reparte (GET con cron=sync)', /p === 'tripleseat' && req\.query && req\.query\.cron === 'sync'/.test(api) && /cronTripleseat\(req, res\)/.test(api));
const mig = fs.readFileSync(path.join(RAIZ, 'database/migrations/050_tripleseat_events.sql'), 'utf8');
prueba('la migración 050: las dos tablas, sólo lectura con la llave pública', /create table if not exists public\.tripleseat_events/.test(mig) &&
  /create table if not exists public\.tripleseat_sync/.test(mig) && !/for (insert|update|delete)/.test(mig) && (mig.match(/for select using \(true\)/g) || []).length === 2);

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
})();
