/*
 * ── Groceries: lo que no es alcohol, aparte del bar ──────────────────
 *
 * Axel, 2027-01-01 (lámina "Inventario sin alcohol"; migración 070). Lo
 * que no puede pasar:
 *
 *   1. Que el café entre en el bar, o el bar en el café: dos listas que
 *      no se leen nunca.
 *   2. Que su tarjeta mueva las del bar. Va al fondo, y segunda sólo los
 *      domingos desde las 4 PM sin contar.
 *   3. Que un cambio que la base no guardó se enseñe como guardado.
 *   4. Que al cambiar de locación salga la lista de la otra.
 *
 *   node tools/test-groceries.js        (sin jsdom: no lo necesita)
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const sinComentarios = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/([^:'"])\/\/ .*$/gm, '$1');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);
const falla = async (f) => { try { await f(); return ''; } catch (e) { return String(e.message || e); } };

// Una nube de mentira: dos locaciones y las dos tablas. `niega` contesta
// como la base con una fila que no te toca: 200 y cero filas.
const LOCS = { DEVELOP: 'l-dev', "Will's & Bill's": 'l-wb' };
function entorno(o) {
  o = o || {};
  const T = { groceries_settings: o.settings || [], groceries_items: (o.items || []).map(x => Object.assign({ active: true, unit: 'each', par: null }, x)) };
  const pedidos = [], guardado = new Map();
  const w = { console, setTimeout, Date, JSON, Intl, URLSearchParams,
    localStorage: { getItem: k => (guardado.has(k) ? guardado.get(k) : null), setItem: (k, v) => guardado.set(k, String(v)) },
    document: { readyState: 'complete', addEventListener() {} } };
  w.window = w;
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://x', SUPABASE_KEY: 'k', ACCOUNT_ID: 'a', LOCATION_NAME: 'DEVELOP' };
  w.fetch = async (url, op) => {
    const u = new URL(url), tabla = u.pathname.split('/').pop(), P = u.searchParams, metodo = (op && op.method) || 'GET';
    const resp = (st, b) => ({ ok: st < 300, status: st, text: async () => JSON.stringify(b), json: async () => b });
    if (metodo !== 'GET') pedidos.push({ metodo, tabla, q: u.search, cuerpo: JSON.parse(op.body) });
    if (tabla === 'locations') return resp(200, LOCS[P.get('name').slice(3)] ? [{ id: LOCS[P.get('name').slice(3)] }] : []);
    if (o.sinTablas) return resp(404, { message: "Could not find the table 'public." + tabla + "' in the schema cache" });
    const es = (r) => ['id', 'location_id', 'active'].every(k => !P.has(k) || String(r[k]) === P.get(k).slice(3));
    if (metodo === 'GET') return resp(200, T[tabla].filter(es).map(r => Object.assign({}, r)));
    if (o.niega) return resp(200, []);
    const c = JSON.parse(op.body);
    if (metodo === 'PATCH') { const f = T[tabla].filter(es); f.forEach(r => Object.assign(r, c)); return resp(200, f); }
    const nuevas = c.map(r => Object.assign({ id: 'n' + (T[tabla].length + 1), active: true }, r));
    if (tabla === 'groceries_settings') T[tabla] = T[tabla].filter(r => r.location_id !== nuevas[0].location_id);
    T[tabla].push(...nuevas);
    return resp(201, nuevas);
  };
  vm.createContext(w);
  for (const f of ['src/rest-paginado.js', 'src/home-orden.js', 'src/groceries.js', 'src/mobile-groceries.js']) vm.runInContext(leer(f), w);
  return { w, G: w.BarStockGroceries, MG: w.BarStockMobileGroceries, T, pedidos };
}
const LISTA = [
  { id: 'a', location_id: 'l-dev', name: 'Coca Cola', section: 'Bottles', unit: 'case', sort: 10 },
  { id: 'b', location_id: 'l-dev', name: 'Coca Cola', section: 'Cans', unit: 'case', sort: 20, par: 4 },
  { id: 'c', location_id: 'l-dev', name: 'Honey syrup', section: 'Bar groceries', sort: 30, active: false },
  { id: 'd', location_id: 'l-wb', name: 'Tajin', section: 'Bar groceries', sort: 10 }
];

(async () => {

grupo('1 · el bar y Groceries no se leen');
{
  const mias = ['groceries', 'groceries-count', 'groceries-order', 'groceries-pdf', 'groceries-use', 'mobile-groceries', 'mobile-groceries-count', 'mobile-groceries-order', 'mobile-groceries-use'].map(f => 'src/' + f + '.js');
  for (const f of mias) {
    const c = sinComentarios(leer(f));
    prueba(f + ' no toca nada del bar', !/inventory_items|state\.master|vendor_orders|count_sessions|getMaster|BarStockLive|BarStockInventoryCloud/.test(c));
  }
  const otros = ['src', 'api', 'lib'].flatMap(d => fs.readdirSync(path.join(RAIZ, d)).filter(f => f.endsWith('.js')).map(f => d + '/' + f)).filter(f => !mias.includes(f));
  const leen = otros.filter(f => /groceries_(items|settings|counts|numbers|order|deleted|arrivals)/.test(sinComentarios(leer(f))));
  // People necesita saber dónde está encendido HouStock (api/admin.js, 077).
  const fuera = leen.filter(f => !(f === 'api/admin.js' && !/groceries_(items|counts|numbers|order|deleted|arrivals)/.test(sinComentarios(leer(f)))));
  prueba('ningún otro archivo lee sus tablas', !fuera.length, fuera.join(', '));
  prueba('no está en Realtime', !/groceries/i.test(['src/inventory-realtime.js', 'src/orders-realtime.js'].filter(f => fs.existsSync(path.join(RAIZ, f))).map(leer).join('')));
  for (const m of ['070_groceries', '071_groceries_conteos', '072_groceries_ordenes', '073_groceries_eliminados', '074_groceries_llegadas']) {
  const sql = leer('database/migrations/' + m + '.sql').replace(/^--.*$/gm, '');
  prueba('la ' + m.slice(0, 3) + ' sólo crea lo suyo', !/alter table (?!public\.groceries_)|drop table|delete from|insert into|(^|\s)update public\./i.test(sql));
  prueba('con RLS en cada tabla', (sql.match(/enable row level security/g) || []).length === (sql.match(/create table/g) || []).length && !/using \(true\)/.test(sql));
  }
}

grupo('2 · el sitio de la tarjeta');
{
  const { G } = entorno();
  const en = (iso, contado) => G.lugar({ ahora: Date.parse(iso), contado });
  // Invierno (UTC-5) y verano (UTC-4).
  prueba('domingo 3:59 PM: al fondo', en('2027-01-03T20:59:59Z') === 'fondo');
  prueba('domingo 4:00 PM: segunda', en('2027-01-03T21:00:00Z') === 'segunda');
  prueba('domingo 11:59 PM: segunda', en('2027-01-04T04:59:59Z') === 'segunda');
  prueba('lunes a las 12: al fondo, aunque no se contara', en('2027-01-04T05:00:00Z') === 'fondo');
  prueba('miércoles: al fondo', en('2027-01-06T22:00:00Z') === 'fondo');
  prueba('en verano, las 4 PM de Nueva York', en('2027-07-04T19:59:59Z') === 'fondo' && en('2027-07-04T20:00:00Z') === 'segunda');
  prueba('ya contada, al fondo también ese domingo', en('2027-01-03T22:00:00Z', true) === 'fondo');
  const dom = { ahora: Date.parse('2027-01-03T22:00:00Z') }, mar = { ahora: Date.parse('2027-01-05T22:00:00Z') };
  prueba('segunda sin mover las del bar', G.colocar(['ciclo', 'ordenes', 'agota'], 'G', dom).join() === 'ciclo,G,ordenes,agota');
  prueba('al fondo sin mover las del bar', G.colocar(['ciclo', 'ordenes', 'agota'], 'G', mar).join() === 'ciclo,ordenes,agota,G');
  prueba('apagada, el Home queda igual', G.colocar(['ciclo', 'ordenes'], null, dom).join() === 'ciclo,ordenes');
  const h = leer('src/mobile-home.js');
  const foco = h.indexOf('t.unshift(t.splice(iFoco'), yo = h.indexOf('BarStockGroceries.colocar('), tr = h.indexOf('const ct = TC.tarjeta()');
  prueba('se coloca con las del bar ya ordenadas', foco > 0 && foco < yo && yo < tr);
}

grupo('3 · el switch');
{
  const { G, MG, pedidos } = entorno({ items: LISTA });
  prueba('antes de saber si hay tablas, ni tarjeta ni switch', MG.tarjeta() === null && MG.filaAjustes() === '');
  await G.cargar(true);
  prueba('apagado: sin tarjeta, con su fila', MG.tarjeta() === null && /aria-checked="false"/.test(MG.filaAjustes()));
  await G.encender(true);
  const p = pedidos[0];
  prueba('se guarda en la locación', p.tabla === 'groceries_settings' && /on_conflict=location_id/.test(p.q) && p.cuerpo[0].location_id === 'l-dev' && p.cuerpo[0].enabled === true);
  const t = MG.tarjeta();
  prueba('encendido: la tarjeta, sólo del teléfono', !!t && t.soloTelefono === true && t.k === 'Groceries');
  prueba('con sus números', /<b>2<\/b><span>products/.test(t.libre) && /<b>1<\/b><small>no par yet/.test(t.libre), t && t.libre);
  await G.encender(false);
  prueba('apagarlo no borra la lista', MG.tarjeta() === null && G.estado().items.length === 2);
  const n = entorno({ niega: true });
  await n.G.cargar(true);
  prueba('si la base no lo guardó, lo dice y sigue apagado', /Nothing was saved/.test(await falla(() => n.G.encender(true))) && n.G.estado().encendido === false);
  const s = entorno({ sinTablas: true });
  await s.G.cargar(true);
  prueba('sin la migración, como si no existiera', s.MG.tarjeta() === null && s.MG.filaAjustes() === '' && !s.G.estado().fallo);
}

grupo('4 · la lista y el par');
{
  const { G, T, pedidos } = entorno({ items: LISTA });
  await G.cargar(true);
  prueba('lo quitado no sale', G.estado().items.map(i => i.id).join() === 'a,b');
  await G.guardar('a', { par: '3' });
  prueba('el par se guarda', T.groceries_items[0].par === 3 && G.estado().items[0].par === 3);
  await G.guardar('a', { par: '0' });
  prueba('cero es "no tiene"', T.groceries_items[0].par === null);
  await G.guardar('a', { par: '1.5' });
  prueba('medios, sí', G.estado().items[0].par === 1.5);
  prueba('sin nombre no', /Give it a name/.test(await falla(() => G.guardar('a', { name: '  ' }))));
  const antes = pedidos.length;
  prueba('repetido en su grupo no', /already in Cans/.test(await falla(() => G.agregar({ name: 'coca  cola', section: 'Cans' }))) && pedidos.length === antes);
  const x = await G.agregar({ name: 'Sprite', section: 'Bottles', unit: 'case', par: '' });
  prueba('el mismo nombre en otro grupo sí, y va con los suyos', x.par === null && G.estado().items.map(i => i.name + '/' + i.section).join() === 'Coca Cola/Bottles,Sprite/Bottles,Coca Cola/Cans', G.estado().items.map(i => i.name + i.sort).join());
  await G.agregar({ name: 'Honey syrup', section: 'Bar groceries' });
  prueba('uno quitado vuelve, no nace otra vez', T.groceries_items.filter(i => i.name === 'Honey syrup').length === 1 && T.groceries_items.find(i => i.id === 'c').active === true);
  await G.quitar('b');
  prueba('quitar no borra la fila', T.groceries_items.some(i => i.id === 'b' && i.active === false) && !pedidos.some(p => p.metodo === 'DELETE') && !G.estado().items.some(i => i.id === 'b'));
  const n = entorno({ items: LISTA, niega: true });
  await n.G.cargar(true);
  prueba('si la base no lo guardó, el número de antes', /Nothing was saved/.test(await falla(() => n.G.guardar('b', { par: 9 }))) && n.G.estado().items[1].par === 4);
}

grupo('5 · cada locación, la suya');
{
  const { w, G } = entorno({ items: LISTA });
  await G.cargar(true);
  w.BARSTOCK_CONFIG.LOCATION_NAME = "Will's & Bill's";
  prueba('al cambiar, no sale la de antes', G.estado().items.length === 0 && G.estado().encendido === false);
  await G.cargar();
  prueba('y llega la suya', G.estado().items.map(i => i.name).join() === 'Tajin');
  w.BARSTOCK_CONFIG.LOCATION_NAME = 'DEVELOP';
  prueba('de vuelta, la copia del teléfono', G.estado().items.map(i => i.id).join() === 'a,b' && !G.estado().listo);
  const tarda = G.cargar(true);
  w.BARSTOCK_CONFIG.LOCATION_NAME = "Will's & Bill's";
  G.estado(); await tarda;
  prueba('una respuesta tardía de la otra no la pisa', !G.estado().items.some(i => i.id === 'a'));
}

console.log('\n' + ok + ' bien, ' + mal + ' mal');
process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
