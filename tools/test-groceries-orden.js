/*
 * ── La orden de Groceries ────────────────────────────────────────────
 *
 * Axel, 2027-01-01 ("Construye la fase 3"; migración 072). Lo que no
 * puede pasar:
 *
 *   1. Pedir dos veces: al reintentar, con la respuesta perdida, o
 *      ofreciendo otra vez lo que ya viene en camino.
 *   2. Decir que se mandó y que no, o al revés.
 *   3. Que lo que lee quien compra (correo y PDF) no sea lo que se dejó en
 *      la pantalla, o que no se sepa cuál Coca Cola es.
 *   4. Que un producto sin par, o sin contar, entre solo.
 *
 *   node tools/test-groceries-orden.js        (con jsdom, para la pantalla)
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);
const falla = async (f) => { try { await f(); return ''; } catch (e) { return String(e.message || e); } };

// La nube con las reglas de la 072: las líneas sólo en un borrador, y
// nada vuelve de 'removed' ni a 'draft'.
function nube(items, nums) {
  const T = { locations: [{ id: 'l-dev', name: 'DEVELOP', account_id: 'a' }], groceries_settings: [{ location_id: 'l-dev', enabled: true }], groceries_items: items,
    groceries_counts: nums ? [{ id: 'c1', location_id: 'l-dev', status: 'closed', started_at: '2027-01-03T21:10:00+00:00', closed_at: '2027-01-03T21:55:00+00:00', closed_by: 'Axel', products: 6, counted: 5, outs: 1 }] : [],
    groceries_numbers: Object.entries(nums || {}).map(([item_id, qty]) => ({ count_id: 'c1', item_id, location_id: 'l-dev', qty })), groceries_orders: [], groceries_order_lines: [], groceries_deleted_counts: [], groceries_arrivals: [] };
  const casa = (r, P) => [...P].every(([k, v]) => {
    const m = ['select', 'order', 'limit', 'offset'].includes(k) ? null : /^(eq|in)\.(.*)$/.exec(v);
    return !m || (m[1] === 'eq' ? String(r[k]) === m[2] : m[2].slice(1, -1).split(',').includes(String(r[k])));
  });
  const copia = (f) => f.map(r => Object.assign({}, r));
  return { T, pide(metodo, tabla, P, c) {
    if (metodo === 'GET') { const f = T[tabla].filter(r => casa(r, P)); if (/created_at\.desc/.test(P.get('order'))) f.sort((a, b) => (a.created_at < b.created_at ? 1 : -1)); return [200, copia(f)]; }
    if (metodo === 'PATCH') {
      const f = T[tabla].filter(r => casa(r, P) && (tabla !== 'groceries_orders' || r.status !== 'removed'));
      f.forEach(r => Object.assign(r, c)); return [200, copia(f)];
    }
    if (tabla === 'groceries_orders') {
      if (T[tabla].some(o => o.id === c[0].id)) return [409, { code: '23505', message: 'duplicate key' }];
      T[tabla].push(Object.assign({ status: 'draft', sent_to: null, sent_at: null, remember: false }, c[0]));
    } else {
      if (c.some(x => T[tabla].some(y => y.order_id === x.order_id && y.item_id === x.item_id))) return [409, { code: '23505', message: 'duplicate key' }];
      if (!c.every(x => T.groceries_orders.some(o => o.id === x.order_id && o.status === 'draft'))) return [403, { code: '42501', message: 'row-level security' }];
      c.forEach(x => T[tabla].push(Object.assign({ arrived: null }, x)));
    }
    return [201, c];
  } };
}
let _n = 0;
// Un jsPDF que sólo apunta lo que se escribe en cada hoja.
function jsPDF() {
  const p = { hojas: [[]], tam: 10 };
  Object.assign(p, { internal: { pageSize: { getWidth: () => 612, getHeight: () => 792 } }, getTextWidth: t => t.length * p.tam * .5, setFontSize: n => { p.tam = n; },
    text: t => p.hojas[p.hojas.length - 1].push(t), addPage: () => p.hojas.push([]), output: k => (k === 'blob' ? { type: 'application/pdf' } : 'data:application/pdf;base64,' + Buffer.from(JSON.stringify(p.hojas)).toString('base64')) });
  for (const k of ['setFont', 'setTextColor', 'setFillColor', 'setDrawColor', 'setLineWidth', 'rect', 'roundedRect', 'circle', 'line']) p[k] = () => {};
  return p;
}
function telefono(N, o) {
  o = o || {};
  const disco = o.disco || new Map(), red = { ok: true, pierde: null, correo: null }, correos = [];
  let t = Date.parse(o.ahora || '2027-01-03T22:30:00Z');
  class D extends Date { constructor(...a) { if (a.length) super(...a); else super(t); } static now() { return t; } }
  const w = { console: { log() {}, warn() {}, error() {} }, setTimeout, clearTimeout, Date: D, JSON, Intl, URLSearchParams, TypeError, jspdf: { jsPDF },
    crypto: { randomUUID: () => 'o' + (++_n) },
    localStorage: { getItem: k => (disco.has(k) ? disco.get(k) : null), setItem: (k, v) => disco.set(k, String(v)), removeItem: k => disco.delete(k) },
    document: { readyState: 'complete', addEventListener() {} }, BarStockGuest: { puede: k => !(o.sin || []).includes(k), nombre: () => 'Axel' },
    BarStockEmailOrder: { ENDPOINT: 'https://correo/api/send-order' }, BarStockSenderProfile: { getProfile: async () => ({ name: 'Axel' }) } };
  w.window = w;
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://x', SUPABASE_KEY: 'k', ACCOUNT_ID: 'a', LOCATION_NAME: 'DEVELOP' };
  const resp = (st, b) => ({ ok: st < 300, status: st, text: async () => JSON.stringify(b), json: async () => { if (b === undefined) throw new Error('no json'); return b; } });
  w.fetch = async (url, op) => {
    if (!red.ok) throw new TypeError('Failed to fetch');
    if (url === w.BarStockEmailOrder.ENDPOINT) { correos.push(JSON.parse(op.body)); return red.correo ? red.correo() : resp(200, { ok: true }); }
    const u = new URL(url), tabla = u.pathname.split('/').pop(), metodo = (op && op.method) || 'GET';
    const [st, b] = N.pide(metodo, tabla, u.searchParams, op && op.body ? JSON.parse(op.body) : null);
    if (red.pierde && red.pierde(metodo, tabla)) { red.pierde = null; throw new TypeError('Failed to fetch'); }
    return resp(st, b);
  };
  vm.createContext(w);
  for (const f of ['src/rest-paginado.js', 'src/home-orden.js', 'src/pdf-cabecera.js', 'src/count-export.js', 'src/groceries.js', 'src/groceries-count.js', 'src/groceries-order.js', 'src/groceries-pdf.js',
    'src/mobile-groceries-count.js', 'src/mobile-groceries-order.js', 'src/mobile-groceries.js']) vm.runInContext(leer(f), w);
  return { w, G: w.BarStockGroceries, C: w.BarStockGroceriesCount, O: w.BarStockGroceriesOrder, P: w.BarStockGroceriesPdf, MG: w.BarStockMobileGroceries, red, correos, disco, resp, pasa: (ms) => { t += ms; } };
}
const LISTA = () => [['a', 'Coffee beans', 'Bar groceries', 'each', 3], ['b', 'Coca Cola', 'Bottles', 'case', 4], ['c', 'Coca Cola', 'Cans', 'case', 4], ['d', 'Tajin', 'Bar groceries', 'each', null],
  ['e', 'Oat milk', 'Bar groceries', 'case', 6], ['f', 'Sprite', 'Cans', 'case', 2]].map(([id, name, section, unit, par], i) => ({ id, location_id: 'l-dev', name, section, unit, par, sort: i, active: true }));
// Café 0 de 3, cola en botella 2.5 de 4, en lata 4 de 4, Tajin 0 sin par,
// leche sin contar nunca, Sprite 1 de 2.
const NUMS = { a: 0, b: 2.5, c: 4, d: 0, e: null, f: 1 };
async function listo(t) { await t.G.cargar(true); await t.C.cargar(true); await t.O.cargar(true); return t; }
const ver = (t) => t.O.lineas().map(l => l.i.id + l.q).join();

(async () => {

grupo('1 · lo que se pide');
{
  const A = await listo(telefono(nube(LISTA(), NUMS)));
  prueba('lo que falta para el par, hacia arriba, y lo más corto primero', ver(A) === 'a3,f1,b2', ver(A));
  prueba('sin par, o sin contar nunca, no entra solo', !/[de]\d/.test(ver(A)));
  A.O.cambiar('d', 1);
  prueba('se agrega a mano', ver(A) === 'a3,d1,f1,b2', ver(A));
  A.O.cambiar('b', 5); A.O.cambiar('f', 0);
  prueba('la cantidad se cambia, y lo quitado queda a la vista', ver(A) === 'a3,d1,b5' && A.O.fuera().map(x => x.i.id + x.sug).join() === 'f1');
  A.O.cambiar('b', 2.2);
  prueba('enteros: nadie compra 2.2 cajas', /b3/.test(ver(A)));
  const B = await listo(telefono(nube(LISTA(), NUMS), { disco: A.disco }));
  prueba('al cerrar la app no se pierde lo cambiado', ver(B) === 'a3,d1,b3', ver(B));
  B.O.cambiar('f', null); B.O.cambiar('b', null);
  prueba('undo y Bring back vuelven a lo que falta', ver(B) === 'a3,d1,f1,b2');
  const it = LISTA(); it[0].par = 1;
  const Z = await listo(telefono(nube(it, { a: 0.7 })));
  prueba('con 0.7 de 1 se pide 1', ver(Z) === 'a1');
  prueba('sin ningún conteo no se ofrece nada', ver(await listo(telefono(nube(LISTA())))) === '');
}

grupo('2 · colocar, una sola vez');
{
  const N = nube(LISTA(), NUMS), A = await listo(telefono(N));
  const o = await A.O.colocar();
  prueba('queda colocada, con quién y de qué conteo', N.T.groceries_orders.length === 1 && N.T.groceries_orders[0].status === 'placed' && N.T.groceries_orders[0].count_id === 'c1' && N.T.groceries_orders[0].created_by === 'Axel');
  prueba('sus líneas, en el orden de la hoja y con nombre y unidad', N.T.groceries_order_lines.map(l => l.item_id + l.qty + l.name + l.unit).join('|') === 'a3Coffee beanseach|b2Coca Cola, bottlescase|f1Spritecase', N.T.groceries_order_lines.map(l => l.item_id + l.qty + l.name + l.unit).join('|'));
  prueba('lo que viene en camino no se ofrece otra vez', ver(A) === '' && !A.O.fuera().length && A.O.yaPedida().id === o.id);
  A.O.cambiar('f', 2);
  prueba('pero se puede agregar lo que se olvidó', ver(A) === 'f2');
  prueba('sin nada que pedir no nace una orden', /Nothing to order/.test(await falla(async () => { A.O.cambiar('f', null); await A.O.colocar(); })) && N.T.groceries_orders.length === 1);
  const B = await listo(telefono(N));
  prueba('otro teléfono la ve entera y tampoco la ofrece', ver(B) === '' && B.O.estado().pedidas[0].lines.length === 3);
  await A.O.quitar(o.id);
  prueba('quitarla la deja de contar y vuelve lo que faltaba', ver(A) === 'a3,f1,b2' && (await B.O.cargar(true)).pedidas.length === 0);
}
for (const [que, tabla, metodo] of [['al crearla', 'groceries_orders', 'POST'], ['en las líneas', 'groceries_order_lines', 'POST'], ['al colocarla', 'groceries_orders', 'PATCH']]) {
  const N = nube(LISTA(), NUMS), A = await listo(telefono(N));
  A.red.pierde = (m, t) => m === metodo && t === tabla;
  await falla(() => A.O.colocar());
  await falla(async () => { if (!A.O.yaPedida()) await A.O.colocar(); });
  prueba('respuesta perdida ' + que + ': al final hay una, entera', N.T.groceries_orders.filter(o => o.status === 'placed').length === 1 && N.T.groceries_orders.length === 1 && N.T.groceries_order_lines.length === 3);
}
{
  const N = nube(LISTA(), NUMS), A = await listo(telefono(N));
  A.red.ok = false;
  prueba('sin señal lo dice y no se pierde nada', /No signal/.test(await falla(() => A.O.colocar())) && ver(A) === 'a3,f1,b2');
  A.red.ok = true;
  // Se escribió el borrador y se cortó ahí; luego se cambia una cantidad.
  A.red.pierde = (m, t) => m === 'POST' && t === 'groceries_orders';
  const g = A.w.fetch; let corta = false;
  A.w.fetch = async (u, op) => { if (corta) throw new TypeError('Failed to fetch'); try { return await g(u, op); } catch (e) { corta = true; throw e; } };
  await falla(() => A.O.colocar());
  corta = false; A.O.cambiar('a', 9);
  const [x, y] = await Promise.all([A.O.colocar(), A.O.colocar()]);
  const pl = N.T.groceries_orders.filter(o => o.status === 'placed');
  prueba('con otra cantidad va una nueva con lo que se ve, y dos toques son uno', x === y && pl.length === 1 && N.T.groceries_order_lines.find(l => l.order_id === pl[0].id && l.item_id === 'a').qty === 9);
}

grupo('3 · el correo');
{
  const N = nube(LISTA(), NUMS), A = await listo(telefono(N));
  const o = await A.O.colocar();
  prueba('colocar no manda ningún correo', !A.correos.length);
  const fue = await A.O.enviar(o, ['compras@ejemplo.test'], ' traer el lunes ');
  const c = A.correos[0];
  prueba('va a quien se escribió, con la nota y el PDF', c.to.join() === 'compras@ejemplo.test' && c.vendor === 'Groceries' && c.vendorNote === 'traer el lunes' && c.filename === 'groceries_order_2027-01-03.pdf' && c.pdfBase64.length > 10);
  prueba('con lo mismo que quedó guardado', c.items.map(i => i.item + i.finalOrder).join() === 'Coffee beans3,Coca Cola, bottles2,Sprite1' && c.totalUnits === 6);
  await A.O.salio(o, fue, true);
  const f = N.T.groceries_orders[0];
  prueba('se apunta a quién y cuándo', f.sent_to.join() === 'compras@ejemplo.test' && !!f.sent_at && f.remember === true);
  const B = await listo(telefono(N));
  prueba('el siguiente teléfono ya sabe a quién se le manda', B.O.estado().para.join() === 'compras@ejemplo.test');
  A.red.correo = () => A.resp(500, { ok: false, error: 'nope' });
  prueba('un rechazo es un fallo', /nope/.test(await falla(() => A.O.enviar(o, ['a@b.test'], ''))));
  const duda = async () => { try { await A.O.enviar(o, ['a@b.test'], ''); } catch (e) { return e.incierto; } };
  A.red.correo = () => A.resp(504, undefined);
  const d1 = await duda();
  A.red.correo = () => { throw new TypeError('Load failed'); };
  prueba('lo que no se entiende, o se corta, es una duda', d1 === true && await duda() === true);
  const n = A.correos.length;
  prueba('sin una dirección buena no sale nada', /No address/.test(await falla(() => A.O.enviar(o, ['hola'], ''))) && A.correos.length === n);
}
{
  const N = nube(LISTA(), NUMS), A = await listo(telefono(N)), o = await A.O.colocar();
  A.red.ok = false;
  await A.O.salio(o, ['a@b.test'], false);
  prueba('si salió y no se pudo apuntar, aquí ya dice que salió', !!A.O.estado().pedidas[0].sentAt && !N.T.groceries_orders[0].sent_at);
  A.red.ok = true; await A.O.cargar(true);
  prueba('y se apunta al volver la señal', !!N.T.groceries_orders[0].sent_at && !!A.O.estado().pedidas[0].sentAt);
  prueba('sin Remember no se guarda a quién', !A.O.estado().para.length);
}

grupo('4 · el PDF');
{
  const A = await listo(telefono(nube(LISTA(), NUMS)));
  const o = { createdAt: '2027-01-04T01:00:00Z', lines: A.O.copiar() };
  const abre = async (x) => JSON.parse(Buffer.from(await A.P.base64(x), 'base64').toString());
  const hojas = await abre(o);
  const dice = hojas[0].join('|');
  prueba('sólo nombre y cantidad, con "cases" donde va por caja', /\|3\|Coffee beans\|2 cases\|Coca Cola, bottles\|1 case\|Sprite$/.test(dice), dice);
  prueba('arriba, la locación y el día de Nueva York', /DEVELOP/.test(dice) && /Jan 3, 2027/.test(dice));
  prueba('nada de lo que hay, ni de pares', !/hand|par\b/i.test(dice));
  const largo = { createdAt: o.createdAt, lines: Array.from({ length: 150 }, (_, i) => ({ id: 'x' + i, name: 'Producto ' + i, unit: 'each', qty: 1 })) };
  const h = await abre(largo), n = h.flat().filter(t => /^Producto/.test(t)).length;
  prueba('con más de una hoja no se pierde ninguno', h.length > 1 && n === 150, h.length + ' hojas, ' + n);
  prueba('la lista entera (67) cabe en una', (await abre({ createdAt: o.createdAt, lines: largo.lines.slice(0, 67) })).length === 1);
}

grupo('5 · el Home');
{
  const N = nube(LISTA(), NUMS), A = await listo(telefono(N)), t = () => A.MG.tarjeta();
  prueba('contado: cuántos hay que pedir y Order', /<b>3<\/b><small>to order/.test(t().libre) && t().btn === 'Order' && t().contado === true, t().libre);
  const ido = []; A.w.BarStockMobile = { ir: x => ido.push(x) };
  t().abre(); t().go2();
  prueba('tocarla, o Manage, abre la entrada de Groceries', ido.join() === 'groceries,groceries' && t().btn2 === 'Manage');
  delete A.w.BarStockMobile;
  await A.O.colocar();
  prueba('pedido: lo dice y ya no ofrece ordenar', /<small>ordered/.test(t().libre) && t().btn === 'See the count');
  const S = await listo(telefono(nube(LISTA(), NUMS), { sin: ['ordenes'] }));
  prueba('quien no puede ordenar no ve Order', S.MG.tarjeta().btn === 'See the count');
}

grupo('6 · la pantalla: revisar y mandar');
{
  const { JSDOM } = require('jsdom');
  const abre = async (o) => {
    const d = new JSDOM('<div class="m-screens"><div id="h" class="on"></div></div>').window.document, h = d.getElementById('h');
    const A = await listo(telefono(nube(LISTA(), NUMS), o));
    let p = null;
    A.w.document = d;
    A.w.BarStockMobile = { register: x => { p = x; }, ir: () => p.show(h), enBanda() {}, alVolverBanda() {} };
    vm.runInContext('delete window.BarStockMobileGroceriesOrder', A.w);
    vm.runInContext(leer('src/mobile-groceries-order.js').replace("document.readyState === 'loading'", 'false'), A.w);
    p.mount(h); A.w.BarStockMobileGroceriesOrder.abrir();
    const $ = s => h.querySelector(s), calma = () => new Promise(r => setTimeout(r, 40));
    await calma();
    $('#moSend').onclick();
    return { A, h, $, calma };
  };
  const meter = ($, v) => { $('#mrMail').value = v; $('#mrMail').oninput(); $('#mrOk').onclick(); };
  const X = await abre();
  prueba('sin a quién, Place & send está apagado', X.$('#mrGo').disabled === true && X.h.querySelectorAll('.m-rev-l').length === 3);
  meter(X.$, 'no es un correo');
  prueba('una dirección mala no entra', X.$('#mrGo').disabled === true);
  meter(X.$, 'compras@ejemplo.test');
  X.$('#mrGo').onclick(); X.$('#mrGo').onclick && X.$('#mrGo').onclick();
  prueba('mientras guarda se queda en la revisión, con su lista', /Working/.test(X.$('#mrGo').textContent) && X.h.querySelectorAll('.m-rev-l').length === 3);
  await X.calma();
  prueba('y termina diciendo que salió, con UN correo', /Order sent/.test(X.h.textContent) && X.A.correos.length === 1, X.h.textContent.slice(0, 120));
  const Y = await abre();
  Y.A.red.correo = () => Y.A.resp(500, { ok: false, error: 'nope' });
  meter(Y.$, 'a@b.test'); Y.$('#mrGo').onclick(); await Y.calma();
  prueba('si el correo falla, dice que la orden sí quedó', /The order is placed/.test(Y.h.textContent) && /Try sending again/.test(Y.$('#mrGo').textContent));
  Y.A.red.correo = null; Y.$('#mrGo').onclick(); await Y.calma();
  prueba('y reintentar manda el correo sin otra orden', /Order sent/.test(Y.h.textContent) && Y.A.O.estado().pedidas.length === 1);
  const Z = await abre();
  Z.$('#goMarcar').onclick(); await Z.calma();
  prueba('Mark as ordered la coloca sin correo', /Marked as ordered/.test(Z.h.textContent) && !Z.A.correos.length && Z.A.O.estado().pedidas.length === 1);
}

console.log('\n' + ok + ' bien, ' + mal + ' mal');
process.exit(mal ? 1 : 0);
})();
