/*
 * ── El switch de Orders, por locación ────────────────────────────────
 *
 * Axel, 2027-01-01: The Jockey pide a mano y usa la app "para inventario
 * nada mas" (src/orders-switch.js, migración 075). Lo que no puede pasar:
 *
 *   1. Que Crown o W&B pierdan sus órdenes por una lectura que falló, una
 *      columna que falta o una locación sin fila: eso es ENCENDIDO.
 *   2. Que se enseñe guardado algo que la base no guardó.
 *   3. Que apagarlo quite algo que no es una orden del bar: Transfers y
 *      Groceries siguen; y un bartender no gana ni pierde su candado.
 *   4. Que quede una puerta a Orders con el switch apagado.
 *   5. Que el aviso de día de orden siga sonando.
 *
 *   node tools/test-orders-switch.js        (sin jsdom: no lo necesita)
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);
const falla = async (f) => { try { await f(); return ''; } catch (e) { return String(e.message || e); } };

const LOCS = { 'The Crown Tavern': 'l-cr', 'The Jockey Tavern': 'l-jo' };
// filas: { location_id: orders_enabled }. modo: 'sinColumna' | 'sinRed' | 'niega'.
function entorno(o) {
  o = Object.assign({ loc: 'The Jockey Tavern', filas: { 'l-cr': true, 'l-jo': true } }, o);
  const clases = new Set(), guardado = new Map(Object.entries(o.guardado || {})), escrito = [], red = { modo: o.modo || '' };
  const claves = () => [...guardado.keys()];
  const ls = { getItem: k => (guardado.has(k) ? guardado.get(k) : null), setItem: (k, v) => guardado.set(k, String(v)),
    removeItem: k => guardado.delete(k), key: i => claves()[i] || null, get length() { return guardado.size; } };
  const w = { console: { log() {}, warn() {} }, setTimeout, Date, JSON, URL, localStorage: ls, sessionStorage: ls,
    document: { readyState: 'complete', addEventListener() {}, documentElement: { classList: { toggle: (c, s) => (s ? clases.add(c) : clases.delete(c)) } } } };
  w.window = w; w.location = { origin: 'https://app' };
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://x', SUPABASE_KEY: 'k', ACCOUNT_ID: 'a', LOCATION_NAME: o.loc };
  w.fetch = async (url, op) => {
    const u = new URL(url), tabla = u.pathname.split('/').pop(), P = u.searchParams;
    const resp = (st, b) => ({ ok: st < 300, status: st, text: async () => JSON.stringify(b), json: async () => b });
    if (red.modo === 'sinRed') throw new Error('Failed to fetch');
    if (tabla === 'locations') { const id = LOCS[P.get('name').slice(3)]; return resp(200, id ? [{ id }] : []); }
    if (red.modo === 'sinColumna') return resp(400, { code: '42703', message: 'column location_settings.orders_enabled does not exist' });
    if (!op || !op.method || op.method === 'GET') {
      const id = P.get('location_id').slice(3);
      return resp(200, id in o.filas ? [{ orders_enabled: o.filas[id] }] : []);
    }
    const [c] = JSON.parse(op.body);
    escrito.push({ q: u.search, c });
    if (red.modo === 'niega') return resp(200, []);
    o.filas[c.location_id] = c.orders_enabled;
    return resp(201, [c]);
  };
  const sesion = (m) => guardado.set('sb-x-auth-token', JSON.stringify({ user: { id: 'u', app_metadata: m } }));
  if (o.persona) sesion(o.persona);
  vm.createContext(w);
  for (const f of ['src/permisos.js', 'src/guest.js', 'src/orders-switch.js', 'src/rest-paginado.js', 'src/transfers.js']) vm.runInContext(leer(f), w);
  return { w, S: w.BarStockOrdersSwitch, G: w.BarStockGuest, T: w.BarStockTransfers, clases, guardado, escrito, red, filas: o.filas };
}

(async () => {

grupo('1 · ante la duda, encendido');
{
  for (const [n, o] of [['sin la columna (migración sin correr)', { modo: 'sinColumna' }], ['sin señal', { modo: 'sinRed' }],
    ['una locación sin fila', { filas: {} }], ['encendida', {}]]) {
    const E = entorno(o);
    await E.S.cargar(true);
    prueba(n + ': se pide como siempre', !E.S.apagado() && E.G.puede('ordenes') && !E.clases.has('bs-orders-off'));
  }
  const A = entorno({ filas: { 'l-jo': false, 'l-cr': true } });
  prueba('antes de leer, encendido', !A.S.apagado());
  await A.S.cargar(true);
  prueba('apagada en la base: apagado aquí', A.S.apagado() && A.clases.has('bs-orders-off'));
  const B = entorno({ loc: 'The Crown Tavern', filas: A.filas, guardado: Object.fromEntries(A.guardado) });
  prueba('en otra locación no, aunque este teléfono sepa la de Jockey', !B.S.apagado());
  const C = entorno({ modo: 'sinRed', guardado: Object.fromEntries(A.guardado) });
  prueba('al volver a abrir, sin señal, sigue como estaba', C.S.apagado() && C.clases.has('bs-orders-off'));
  await C.S.cargar(true);
  prueba('y una lectura que falla no lo enciende', C.S.apagado());
  C.red.modo = ''; await C.S.cargar(true);
  prueba('encendida desde otro teléfono: se entera al leer', !C.S.apagado() && !C.clases.has('bs-orders-off'));
}

grupo('2 · el switch guarda de verdad');
{
  const E = entorno();
  prueba('sin saber si hay columna, no sale su fila', E.S.filaAjustes() === '');
  await E.S.cargar(true);
  prueba('sale encendido', /aria-checked="true"/.test(E.S.filaAjustes()));
  let avisos = 0; E.S.alCambiar(() => avisos++);
  await E.S.encender(false);
  const x = E.escrito[0];
  prueba('escribe SÓLO esa columna, en su locación', x.c.location_id === 'l-jo' && x.c.orders_enabled === false &&
    Object.keys(x.c).sort().join() === 'location_id,orders_enabled,updated_at' && /on_conflict=location_id/.test(x.q), JSON.stringify(x));
  prueba('Crown sigue encendida', E.filas['l-cr'] === true);
  prueba('avisa a las pantallas una vez', avisos === 1 && E.S.apagado());
  await E.S.encender(true);
  prueba('y vuelve todo al encenderlo', !E.S.apagado() && E.G.puede('ordenes') && !E.clases.has('bs-orders-off'));
  E.red.modo = 'niega';
  prueba('si la base no guardó ninguna fila, lo dice y no cambia', /did not save/.test(await falla(() => E.S.encender(false))) && !E.S.apagado());
  const M = entorno({ persona: { role: 'manager' } });
  await M.S.cargar(true);
  prueba('sin "Location settings" no hay switch', M.S.filaAjustes() === '');
}

grupo('3 · no toca lo que no es una orden del bar');
{
  const E = entorno({ filas: { 'l-jo': false }, persona: { role: 'manager' } });
  await E.S.cargar(true);
  prueba('nadie pide ni avisa de lo que se acaba', !E.G.puede('ordenes') && !E.G.puede('avisar_bajo'));
  prueba('los demás permisos, iguales', ['contar', 'facturas', 'ver_ordenes', 'editar_productos', 'toast'].every(k => E.G.puede(k)));
  prueba('Transfers sigue', E.T.puede() === true);
  prueba('no se convierte en bartender (su candado bloquearía el conteo)', E.G.activo() === false);
  for (const f of ['mobile-groceries-count', 'mobile-groceries-order']) prueba(f + ' pregunta por la persona', /P\.dePersona \|\| P\.puede/.test(leer('src/' + f + '.js')));
  const b = entorno({ filas: { 'l-jo': false }, persona: { role: 'bartender' } });
  await b.S.cargar(true);
  prueba('el bartender conserva su candado', b.G.activo() === true);
  const css = leer('styles/orders-off.css').replace(/\/\*[\s\S]*?\*\//g, '');
  prueba('la hoja no toca las clases .m-ord- (las usa la orden de Groceries)', !/\.m-ord-/.test(css));
  // Los selectores, partidos por las comas de fuera de un paréntesis.
  const partir = (t) => { let n = 0, x = '', o = []; for (const c of t) { if (c === '(') n++; if (c === ')') n--; if (c === ',' && !n) { o.push(x); x = ''; } else x += c; } return o.concat(x); };
  const malas = css.replace(/@[^{]+\{/g, '').split('}').map(r => r.split('{')[0].trim()).filter(Boolean).flatMap(partir)
    .map(s => s.trim()).filter(s => !/^html\.bs-orders-off /.test(s) && !/dki-hoja|#miHoja/.test(s));
  prueba('nada se esconde sin la marca del switch', !malas.length, malas.join(' | '));
}

grupo('4 · sin puertas a Orders');
{
  const mo = leer('src/mobile-orders.js'), dor = leer('src/desk-orders.js'), ds = leer('src/desk-shell.js');
  prueba('teléfono: sólo Invoices, y a ella se cae', /sinOrders\(\) \? id === 'inv'/.test(mo) && !/_sec = _secPedida \|\| 'open'/.test(mo) && !/if \(!permitida\(_sec\)\) _sec = 'open'/.test(mo));
  prueba('con Orders encendido las pestañas salen siempre, aunque sea una', /peg\.innerHTML = sinOrders\(\) \? '' :/.test(mo));
  prueba('un borrador de Quick order no entra', /if \(!b \|\| sinOrders\(\)\) return false/.test(mo));
  prueba('la pestaña se llama Invoices', /label: 'Invoices', tab: veOrdenes\(\)/.test(mo));
  prueba('escritorio: sólo Invoices', /sinOrders\(\) \? v === 'inv'/.test(dor) && /if \(sinOrders\(\)\) _vista = 'inv'/.test(dor) && /function abrirQuick\(\) \{\n    if \(sinOrders\(\)\) return;/.test(dor));
  prueba('la barra lateral lleva a Invoices', /S\.apagado\(\) && \/\^\(vendor\|ordBuy\|ordOpen\|ordSent\)\$\/\.test\(id\)\) id = 'ordInv'/.test(ds));
  const h = leer('src/mobile-home.js');
  prueba('Home: sin tarjeta de órdenes, To buy ni extra', /if \(!sinOrders\(\) && typeof window\.getActiveVendors/.test(h) && /nBuy > 0 && !sinOrders\(\)/.test(h) && (h.match(/=== 'listo' && !sinOrders\(\) \? x\.productos/g) || []).length === 2);
  prueba('al cerrar el conteo, la hoja y no la orden', /\$\{conHoja \? `[\s\S]{0,500}id="cfHoja"[\s\S]{0,80}: pedir\.n \?/.test(leer('src/count-finish.js')));
  const ix = leer('index.html');
  prueba('carga tras location-access y guest', ix.indexOf('src/guest.js') < ix.indexOf('src/orders-switch.js') && ix.indexOf('src/location-access.js') < ix.indexOf('src/orders-switch.js') && ix.indexOf('src/orders-switch.js') < ix.indexOf('src/mobile-shell.js'));
}

grupo('5 · el servidor y la migración');
{
  const pc = leer('lib/push-cron.js');
  const c = pc.slice(pc.indexOf('async function deC('), pc.indexOf('async function subeHoy('));
  prueba('sin aviso de día de orden con el switch apagado', /orders_enabled === false\) return \[\]/.test(c) && c.indexOf('orders_enabled === false') < c.indexOf('BarStockRunOut.ahora'));
  const sql = leer('database/migrations/075_orders_enabled.sql').replace(/^--.*$/gm, '');
  prueba('la 075 añade UNA columna, encendida', (sql.match(/add column/g) || []).length === 1 && /orders_enabled boolean not null default true/.test(sql) && !/update public|delete from|insert into|drop /i.test(sql));
}

console.log('\n' + ok + ' ok, ' + mal + ' mal');
process.exit(mal ? 1 : 0);
})();
