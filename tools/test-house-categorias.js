#!/usr/bin/env node
/**
 * Las categorías de HouStock (src/house-categorias.js, migración 076; Axel,
 * 2027-01-01: "depende que categorias y productos agreguemos"). Lo que no
 * puede pasar:
 *
 *   1. Que Groceries, lo que ya se cuenta, cambie de sitio o de tablas.
 *   2. Que lo de una categoría acabe en otra: un producto, un número o una
 *      orden.
 *   3. Que el bar note algo, o gaste una consulta de más.
 *   4. Perder algo al quitar una categoría.
 *
 *   node tools/test-house-categorias.js        (sin jsdom: no lo necesita)
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + JSON.stringify(d) : '')); }
}
const grupo = t => console.log('\n' + t);
const falla = async (f) => { try { await f(); return ''; } catch (e) { return String(e.message || e); } };
const calma = () => new Promise(r => setTimeout(r, 30));

const TABLAS = ['groceries_settings', 'groceries_items', 'groceries_counts', 'groceries_numbers', 'groceries_orders', 'groceries_order_lines', 'groceries_deleted_counts', 'groceries_arrivals',
  'house_categories', 'house_items', 'house_counts', 'house_numbers', 'house_orders', 'house_order_lines', 'house_deleted_counts', 'house_arrivals'];
// Una nube de mentira con las reglas que importan de la 076: un nombre
// vivo por locación, un conteo abierto por categoría.
function entorno(o) {
  o = Object.assign({ lado: 'house', sin: [] }, o);
  const T = Object.fromEntries(TABLAS.map(t => [t, []]));
  T.groceries_settings = [{ location_id: 'l', enabled: true }];
  T.groceries_items = [{ id: 'g1', location_id: 'l', name: 'Oat milk', section: 'Dairy', unit: 'case', par: 4, sort: 10, active: true }];
  Object.assign(T, o.T || {});
  const pedidos = [], disco = o.disco || new Map(), red = { ok: true };
  let n = 0;
  const w = { console: { log() {}, warn() {}, error() {} }, setTimeout, clearTimeout, Date, JSON, Intl, URLSearchParams, TypeError,
    crypto: { randomUUID: () => 'u' + (++n) },
    localStorage: { getItem: k => (disco.has(k) ? disco.get(k) : null), setItem: (k, v) => disco.set(k, String(v)), removeItem: k => disco.delete(k) },
    document: { readyState: 'complete', addEventListener() {} } };
  w.window = w;
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://x', SUPABASE_KEY: 'k', ACCOUNT_ID: 'a', LOCATION_NAME: 'DEVELOP' };
  w.BarStockLado = { actual: () => o.lado };
  w.BarStockGuest = { puede: k => !o.sin.includes(k), nombre: () => 'Maya' };
  w.fetch = async (url, op) => {
    if (!red.ok) throw new TypeError('Failed to fetch');
    const u = new URL(url), t = u.pathname.split('/').pop(), P = u.searchParams, metodo = (op && op.method) || 'GET', c = op && op.body ? JSON.parse(op.body) : null;
    const resp = (st, b) => ({ ok: st < 300, status: st, text: async () => JSON.stringify(b), json: async () => b });
    pedidos.push({ metodo, t, c });
    if (t === 'locations') return resp(200, [{ id: 'l' }]);
    if (o.sinTablas && /^house_/.test(t)) return resp(404, { code: 'PGRST205', message: "Could not find the table 'public." + t + "' in the schema cache" });
    const es = (r) => [...P].every(([k, v]) => { const m = /^eq\.(.*)$/.exec(v); return !m || k === 'on_conflict' || String(r[k]) === m[1]; });
    const sale = (L) => JSON.parse(JSON.stringify(L));
    if (metodo === 'GET') return resp(200, sale(T[t].filter(es)));
    if (o.niega) return resp(200, []);
    const repetida = (x) => t === 'house_categories' && x.active && T[t].some(y => y !== x && y.id !== x.id && y.active && y.name.toLowerCase() === x.name.toLowerCase());
    if (metodo === 'PATCH') {
      const f = T[t].filter(es);
      if (f.some(x => repetida(Object.assign({}, x, c)))) return resp(409, { code: '23505', message: 'duplicate key' });
      f.forEach(r => Object.assign(r, c)); return resp(200, sale(f));
    }
    const nuevas = c.map(x => Object.assign({ id: 'n' + (++n), active: true }, /counts$/.test(t) ? { status: 'open' } : {}, x));
    if (nuevas.some(repetida)) return resp(409, { code: '23505', message: 'duplicate key' });
    nuevas.forEach(x => { const y = x.count_id && T[t].find(z => z.count_id === x.count_id && z.item_id === x.item_id); if (y) Object.assign(y, x); else T[t].push(x); });
    return resp(201, sale(nuevas));
  };
  vm.createContext(w);
  for (const f of ['rest-paginado', 'home-orden', 'groceries', 'groceries-count', 'groceries-order', 'groceries-use', 'house-categorias', 'mobile-groceries-count', 'mobile-groceries']) vm.runInContext(leer('src/' + f + '.js'), w);
  return { w, T, B: w.BarStockCategorias, pedidos, disco, red, o };
}
const CATS = () => ({ house_categories: [{ id: 'sup', location_id: 'l', name: 'Supplies', sort: 10, active: true }, { id: 'food', location_id: 'l', name: 'Food', sort: 20, active: true }, { id: 'viejo', location_id: 'l', name: 'Office', sort: 5, active: false }],
  house_items: [['s1', 'sup', 'Roll towels', true], ['s2', 'sup', 'Bleach', true], ['f1', 'food', 'Flour', true], ['o1', 'viejo', 'Pens', true]].map(([id, category_id, name, active], i) => ({ id, category_id, location_id: 'l', name, section: 'General', unit: 'case', par: 3, sort: i, active })) });
const listo = async (e) => { await e.w.BarStockGroceries.cargar(true); await e.B.cargar(true); await calma(); return e; };
const nombres = (B) => B.visibles().map(j => j.n).join();

(async () => {

grupo('1 · Groceries sigue donde estaba');
{
  const e = await listo(entorno({ T: CATS() })), [g] = e.B.juegos();
  prueba('es la primera, y con las máquinas de siempre', g.n === 'Groceries' && g.g() === e.w.BarStockGroceries && g.c() === e.w.BarStockGroceriesCount && g.o() === e.w.BarStockGroceriesOrder && g.u() === e.w.BarStockGroceriesUse);
  e.pedidos.length = 0;
  await g.g().agregar({ name: 'Honey', section: 'Dairy', unit: 'each' });
  prueba('un producto suyo va a su tabla', e.pedidos.filter(p => p.metodo !== 'GET').every(p => p.t === 'groceries_items') && e.T.house_items.length === 4);
  const sql = leer('database/migrations/076_house_categorias.sql').replace(/^\s*--.*$/gm, '');
  prueba('la 076 sólo crea lo suyo', !/(alter|drop) table [^;]*groceries_|drop table|delete from|insert into|(^|\s)update public\./i.test(sql));
  prueba('con RLS en cada tabla', (sql.match(/enable row level security/g) || []).length === 8 && !/using \(true\)/.test(sql));
}

grupo('2 · cada cosa, en su categoría');
{
  const e = await listo(entorno({ T: CATS() })), { B, T } = e, [, sup, food] = B.juegos();
  prueba('se leen en su orden, y la quitada no', nombres(B) === 'Groceries,Supplies,Food');
  prueba('cada una ve sus productos', sup.g().estado().items.map(i => i.name).join() === 'Roll towels,Bleach' && food.g().estado().items.map(i => i.name).join() === 'Flour');
  await food.g().agregar({ name: 'Penne', section: 'Dry', unit: 'case', par: 2 });
  prueba('lo que se agrega nace en la suya', T.house_items.find(i => i.name === 'Penne').category_id === 'food' && !sup.g().estado().items.some(i => i.name === 'Penne'));
  prueba('el mismo nombre cabe en dos categorías', !(await falla(() => sup.g().agregar({ name: 'Penne', section: 'Dry', unit: 'case' }))));
  sup.c().empezar(); sup.c().poner('s1', 2); await calma();
  food.c().empezar(); food.c().poner('f1', 1); await calma();
  const de = (id) => { const x = T.house_numbers.find(y => y.item_id === id); return x && T.house_counts.find(c => c.id === x.count_id).category_id; };
  prueba('dos conteos a la vez, cada número en el suyo', T.house_counts.length === 2 && de('s1') === 'sup' && de('f1') === 'food');
  prueba('y Groceries no se entera', !T.groceries_counts.length && !e.w.BarStockGroceriesCount.estado().cuenta);
  prueba('las copias del teléfono tampoco se mezclan', [...e.disco.keys()].some(k => k.startsWith('bs_house_sup_')) && [...e.disco.keys()].some(k => k.startsWith('bs_house_food_')));
  B.poner('sup'); B.fijar(B.actual()); B.poner('food');
  prueba('mientras se cuenta, no se cambia de categoría', B.actual() === sup);
  e.o.lado = 'bar';
  prueba('ni porque un aviso abra el bar', B.actual() === sup);
  const t = e.w.BarStockMobileGroceries.tarjeta;
  prueba('y la tarjeta del bar sigue siendo la de Groceries', t().k === 'Groceries' && t().fase === 'groceries' && !t().abierto && B.actual() === sup);
  e.o.lado = 'house';
  prueba('en HouStock, la de cada una', B.con(sup, t).k === 'Supplies' && B.con(sup, t).abierto && B.con(B.juegos()[0], t).k === 'Groceries');
  e.o.lado = 'bar';
  B.fijar(null);
  prueba('fuera del conteo, el bar es siempre Groceries', B.actual().k === 'groceries');
  e.o.lado = 'house';
  prueba('pintar otra no mueve la elegida', B.con(food, () => B.actual()) === food && B.actual().k === 'food');
}

grupo('3 · lo que no hay, no sale');
{
  const a = await listo(entorno({ sinTablas: true }));
  prueba('sin la 076, sólo Groceries y sin error', nombres(a.B) === 'Groceries' && !a.B.estado().hay && !a.B.estado().fallo);
  const T = CATS(); T.house_items = T.house_items.filter(i => i.category_id !== 'food');
  prueba('una vacía la ve quien puede llenarla', nombres((await listo(entorno({ T }))).B) === 'Groceries,Supplies,Food');
  prueba('y quien sólo cuenta, no', nombres((await listo(entorno({ T, sin: ['editar_productos'] }))).B) === 'Groceries,Supplies');
  const c = await listo(entorno({ T: Object.assign(CATS(), { groceries_items: [] }), sin: ['editar_productos'] }));
  prueba('Groceries sin lista se quita de en medio', nombres(c.B) === 'Supplies,Food' && c.B.actual().n === 'Supplies');
  const b = entorno({ lado: 'bar', T: CATS() });
  await b.w.BarStockGroceries.cargar(true); await calma();
  prueba('en el bar no se pide nada de esto', !b.pedidos.some(p => /^house_/.test(p.t)));
  const d = await listo(entorno({ T: CATS() })), otra = entorno({ disco: d.disco });
  prueba('sin señal salen las de la última vez', nombres(otra.B) === 'Groceries,Supplies,Food');
}

grupo('4 · crear, renombrar, ordenar y quitar');
{
  const e = await listo(entorno({ T: CATS() })), { B, T } = e;
  const j = await B.agregar('  Linens ');
  prueba('se crea, al final y elegida', T.house_categories.some(c => c.name === 'Linens' && c.active) && nombres(B).endsWith('Linens') && B.actual() === j);
  prueba('sin nombre no', /name/.test(await falla(() => B.agregar('  '))));
  prueba('dos iguales no, ni con otras mayúsculas', /already/.test(await falla(() => B.agregar('SUPPLIES'))) && /already/.test(await falla(() => B.agregar('groceries'))));
  await B.renombrar('food', 'Kitchen');
  prueba('renombrar cambia el nombre en todas partes', T.house_categories.find(c => c.id === 'food').name === 'Kitchen' && B.juegos().some(x => x.k === 'food' && x.n === 'Kitchen'));
  await B.mover('food', -1);
  prueba('subirla la pone delante, también en la nube', nombres(B) === 'Groceries,Kitchen,Supplies,Linens' && T.house_categories.find(c => c.id === 'food').sort < T.house_categories.find(c => c.id === 'sup').sort);
  await B.mover('food', -1);
  prueba('y de la primera no pasa: Groceries va antes', nombres(B) === 'Groceries,Kitchen,Supplies,Linens');
  const o = await B.agregar('office');
  await calma();
  prueba('una quitada vuelve con lo suyo, no nace otra', T.house_categories.filter(c => c.name.toLowerCase() === 'office').length === 1 && o.k === 'viejo' && o.g().estado().items.length === 1);
  const sup = B.juegos().find(x => x.k === 'sup');
  sup.c().empezar(); sup.c().poner('s1', 2); await calma();
  prueba('con un conteo a medias no se quita', /count in progress/.test(await falla(() => B.quitar('sup'))) && nombres(B).includes('Supplies'));
  await B.quitar('food');
  prueba('quitar la esconde y no borra nada', !nombres(B).includes('Kitchen') && T.house_categories.some(c => c.id === 'food' && !c.active) && T.house_items.some(i => i.id === 'f1' && i.active) && !e.pedidos.some(p => p.metodo === 'DELETE'));
  e.o.niega = true;
  prueba('si la base dice que no, se dice y no cambia nada', /can’t change/.test(await falla(() => B.renombrar('sup', 'X'))) && nombres(B).includes('Supplies'));
  e.o.niega = false; e.red.ok = false;
  prueba('sin señal tampoco', !!(await falla(() => B.agregar('Glass'))) && !nombres(B).includes('Glass'));
}

grupo('5 · las pantallas');
{
  const M = leer('src/mobile-categorias.js'), H = leer('src/mobile-houstock.js'), S = leer('src/mobile-settings.js'), X = leer('index.html');
  for (const f of ['mobile-groceries', 'mobile-groceries-count', 'mobile-groceries-order', 'mobile-groceries-use']) {
    const c = leer('src/' + f + '.js');
    prueba(f + ' habla de la elegida', /const de = \(k, w\) => \(\) => \(B\(\) \? B\(\)\.actual\(\)\[k\]\(\) : window\[w\]\)/.test(c) && /if \(B\(\)\) B\(\)\.alCambiar\(/.test(c));
  }
  const C = leer('src/mobile-groceries-count.js'), O = leer('src/mobile-groceries-order.js');
  prueba('contar fija la categoría antes de empezar y la suelta al salir', C.indexOf('B().fijar(B().actual())') < C.indexOf('C().empezar()') && /C\(\)\.salir\(\);\n    if \(B\(\)\) B\(\)\.fijar\(null\)/.test(C));
  prueba('una orden que se está mandando no cambia de categoría', /const r = R, orden = O\(\);/.test(O) && /await orden\.colocar\(\)/.test(O) && /await orden\.enviar\(/.test(O) && /await orden\.salio\(/.test(O));
  prueba('con una sola no hay pestañas', /visibles\(\)\.length > 1 \? '<div class="m-seg"/.test(M));
  prueba('con varias, el botón del centro pregunta cuál', /MC\(\)\.elegir\('What are you counting\?'/.test(H) && /if \(js\.length === 1\) return alElegir\(js\[0\]\)/.test(M));
  prueba('Categories, en Settings y sólo en HouStock', /id: 'houcats', hou: true/.test(S) && /!it\.hou \|\| \(window\.BarStockMobileCategorias && window\.BarStockMobileCategorias\.puedeEditar\(\)\)/.test(S) && /enCasa\(\) && !!B\(\) && B\(\)\.estado\(\)\.hay && puede\('editar_productos'\)/.test(M));
  prueba('quitar pide dos toques', /dataset\.armado !== '1'/.test(M));
  const en = f => X.indexOf('src="src/' + f + '.js');
  prueba('se carga tras las máquinas y antes que las pantallas', en('groceries-use') < en('house-categorias') && en('house-categorias') < en('mobile-categorias') && en('mobile-categorias') < en('mobile-groceries'));
}

console.log('\n' + ok + ' bien, ' + mal + ' mal');
process.exit(mal ? 1 : 0);
})();
