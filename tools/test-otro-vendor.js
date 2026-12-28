#!/usr/bin/env node
/**
 * ── Productos de otro proveedor en una orden normal ──────────────────
 *
 * Axel, 2026-12-28: "estoy haciendo una de loop y necesito poder agregar
 * productos de wine merchant, pero aplica para cualquier mezcla". Lámina
 * "Otro vendor en la orden", opción 1. Lo que tiene que ser verdad:
 *   1. Un producto va en UNA orden: no se pide dos veces, ni antes ni
 *      después de mandarla, ni al reabrirla.
 *   2. Se devuelve a la suya, y queda con lo que falta para su par.
 *   3. La orden: el buscador, la línea con su proveedor y el bloque de la
 *      suya, en teléfono y en el recuadro del escritorio.
 *   4. El CSV de LOOP: sólo lo de LOOP con número, y lo demás se dice.
 *   5. order_suggestions sigue limpia.
 *   6. Sin la columna (068), la app hace lo de siempre.
 *   7. La migración: una columna vacía, dos veces sin daño.
 * Con los módulos de verdad, sin red y sin jsdom.
 *
 *   node tools/test-otro-vendor.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const RAIZ = path.join(__dirname, '..');
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const sin = (s) => s.replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
let ok = 0, mal = 0;
const prueba = (q, c, x) => { c ? ok++ : mal++; console.log('  ' + (c ? '✓' : '✗') + ' ' + q + (c || x === undefined ? '' : '\n      → ' + (typeof x === 'string' ? x : JSON.stringify(x)))); };
const igual = (q, a, b) => prueba(q, JSON.stringify(a) === JSON.stringify(b), JSON.stringify(a) + ' ≠ ' + JSON.stringify(b));

// Un index de mentira: las funciones globales de la app, y nada más.
const fila = (item, vendor, code, onHand, suggested, o) => Object.assign({ item, itemNorm: item.toUpperCase(), vendor, code, onHand, suggested, value: 10, toOrder: Math.max(0, suggested - onHand), orderOverride: '', orderVendor: '' }, o);
function app(o) {
  const w = { nube: [], pintados: 0, estados: [], console: { log() {}, warn() {}, error() {} }, setTimeout, clearTimeout, Promise, URLSearchParams };
  w.window = w;
  w.parseNum = (v) => { const n = Number(v); return isFinite(n) ? n : 0; };
  w.normalizeName = (s) => String(s || '').trim().replace(/\s+/g, ' ').toUpperCase();
  w.saveState = () => {}; w.render = () => { w.pintados++; }; w.setStatus = (t) => w.estados.push(t); w.fmt = String; w.escapeHtml = String;
  w.alert = (t) => { w.alerta = t; };
  w.getActiveVendors = () => ['LOOP', 'SOUTHERN', 'BREAKTHRU', 'WINE MERCHANT'];
  w.getVendorsWithUnknown = () => w.getActiveVendors().concat('UNKNOWN');
  w.XLSX = { utils: { json_to_sheet: (f) => { w.hoja = f; return {}; }, sheet_to_csv: () => '' } };
  w.Blob = class {}; w.URL = { createObjectURL: () => '', revokeObjectURL() {} };
  w.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, createElement: () => ({ click() {}, style: {}, classList: { add() {}, remove() {} } }), body: { classList: { contains: () => false, add() {}, remove() {} } }, documentElement: { classList: { contains: () => false } } };
  w.addEventListener = () => {}; w.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; w.sessionStorage = w.localStorage;
  w.matchMedia = () => ({ matches: false, addEventListener() {} });
  w.BarStockInventoryCloud = { setOrderOverride: async (x) => { w.nube.push(x); } };
  w.BarStockInventoryRow = { mezcla: !(o && o.sinColumna) };
  w.state = { placedOrders: [], orderHistory: [], master: [
    fila("Tito's", 'LOOP', '1001', 3, 8), fila('Campari', 'LOOP', '1014', 2, 2), fila('Triple Sec', 'LOOP', 'LPX', 0, 4),
    fila('Pinot Noir', 'WINE MERCHANT', 'WM4003', 4, 12), fila('Prosecco', 'WINE MERCHANT', 'WM4001', 18, 18),
    fila('Bulleit', 'SOUTHERN', '555123', 0, 2), fila('Bitters', 'UNKNOWN', '', 0, 1)] };
  vm.createContext(w);
  for (const f of ['order-math', 'order-export'].concat((o && o.mas) || [])) vm.runInContext(leer('src/' + f + '.js'), w, { filename: f + '.js' });
  w.i = (n) => w.state.master.findIndex(r => r.item === n);
  w.de = (n) => w.state.master[w.i(n)];
  w.orden = (v) => w.getOrderRowsForVendor(v).map(r => r.item + ':' + w.getEffectiveOrder(r)).join();
  w.todas = () => w.getActiveVendors().map(w.orden).join().split(',').filter(Boolean);
  // Lo que orders-cloud reconstruye al leer el historial: cada línea con el
  // proveedor de SU ORDEN.
  w.mandar = (v) => { const filas = w.getOrderRowsForVendor(v).map(w.cloneOrderRow); w.state.placedOrders.push(...filas.map(r => w.placedKeyForRow({ code: r.code, item: r.item, vendor: v }))); return filas; };
  return w;
}

(async () => {
console.log('1 · en una sola orden');
{
  const w = app();
  igual('antes, cada uno en la suya', [w.orden('LOOP'), w.orden('WINE MERCHANT')], ["Tito's:5,Triple Sec:4", 'Pinot Noir:8']);
  w.moverALaOrden(w.i('Pinot Noir'), 'LOOP');
  igual('pasa a LOOP con lo que llevaba y sale de WINE MERCHANT', [w.orden('LOOP'), w.orden('WINE MERCHANT')], ["Tito's:5,Triple Sec:4,Pinot Noir:8", '']);
  prueba('sigue siendo de WINE MERCHANT', w.de('Pinot Noir').vendor === 'WINE MERCHANT' && w.vaConOtro(w.de('Pinot Noir')));
  prueba('ningún producto sale en dos órdenes', new Set(w.todas().map(x => x.split(':')[0])).size === w.todas().length, w.todas());
  igual('a la nube, la cantidad y la orden en un solo envío', w.nube, [{ code: 'WM4003', item: 'Pinot Noir', value: '', orderVendor: 'LOOP' }]);
  w.nube.length = 0; w.updateFinalOrder(w.i('Pinot Noir'), 6);
  igual('cambiar la cantidad no toca en qué orden va (un equipo atrasado no la devuelve)', w.nube, [{ code: 'WM4003', item: 'Pinot Noir', value: 6 }]);
  const mandado = w.mandar('LOOP');
  igual('va en la orden de LOOP con 6', mandado.map(r => r.item + ':' + r.finalOrder), ["Tito's:5", 'Triple Sec:4', 'Pinot Noir:6']);
  prueba('mandada, nadie la vuelve a pedir', w.isRowPlaced(w.de('Pinot Noir')) && w.orden('LOOP') === '' && w.orden('WINE MERCHANT') === '', w.todas());
  w.state.placedOrders = [];
  igual('al reabrir la orden, vuelve a la de LOOP y no a dos', [w.orden('LOOP'), w.orden('WINE MERCHANT')], ["Tito's:5,Triple Sec:4,Pinot Noir:6", '']);
  w.moverALaOrden(w.i('Bulleit'), 'WINE MERCHANT'); w.moverALaOrden(w.i("Tito's"), 'southern');
  igual('cualquier mezcla: SOUTHERN en WINE MERCHANT, LOOP en SOUTHERN', [w.orden('WINE MERCHANT'), w.orden('SOUTHERN')], ['Bulleit:2', "Tito's:5"]);
  w.moverALaOrden(w.i('Bitters'), 'LOOP', 3);
  prueba('lo que no tiene proveedor también se puede pedir, y ajustar', /Bitters:3/.test(w.orden('LOOP')) && (w.updateFinalOrder(w.i('Bitters'), 4), /Bitters:4/.test(w.orden('LOOP'))));
  prueba('a UNKNOWN o ALL no se manda nada', w.moverALaOrden(0, 'UNKNOWN') === false && w.moverALaOrden(0, 'ALL') === false);
}
console.log('1 · con cuánto entra');
{
  const w = app();
  w.moverALaOrden(w.i('Prosecco'), 'LOOP');
  prueba('en su par: con 1', /Prosecco:1$/.test(w.orden('LOOP')), w.orden('LOOP'));
  w.updateFinalOrder(w.i('Pinot Noir'), 5); w.moverALaOrden(w.i('Pinot Noir'), 'LOOP');
  prueba('puesta a mano en la suya: con esa', w.getEffectiveOrder(w.de('Pinot Noir')) === 5);
  const x = app(); x.updateFinalOrder(x.i('Pinot Noir'), 0); x.moverALaOrden(x.i('Pinot Noir'), 'LOOP');
  prueba('dejada fuera de la suya: con lo que falta para su par', x.getEffectiveOrder(x.de('Pinot Noir')) === 8);
  x.moverALaOrden(x.i('Prosecco'), 'LOOP', 12);
  prueba('con la cantidad que se le diga (el recuadro del escritorio)', x.getEffectiveOrder(x.de('Prosecco')) === 12);
}

console.log('2 · de vuelta a la suya');
{
  const w = app();
  w.moverALaOrden(w.i('Pinot Noir'), 'LOOP', 3); w.nube.length = 0; w.devolverASuOrden(w.i('Pinot Noir'));
  igual('con lo que falta para su par', [w.orden('LOOP'), w.orden('WINE MERCHANT')], ["Tito's:5,Triple Sec:4", 'Pinot Noir:8']);
  igual('y así queda en la nube', w.nube, [{ code: 'WM4003', item: 'Pinot Noir', value: '', orderVendor: '' }]);
  w.moverALaOrden(w.i('Prosecco'), 'LOOP'); w.devolverASuOrden(w.i('Prosecco'));
  prueba('la que entró con 1 no deja 1 en la suya', w.orden('WINE MERCHANT') === 'Pinot Noir:8', w.orden('WINE MERCHANT'));
  w.moverALaOrden(w.i('Prosecco'), 'LOOP'); w.nube.length = 0; w.resetFinalOrder(w.i('Prosecco'));
  prueba('"undo" que la deja en cero la suelta: no se queda perdida en LOOP', w.de('Prosecco').orderVendor === '' && w.nube[0].orderVendor === '');
  w.moverALaOrden(w.i('Pinot Noir'), 'LOOP'); w.moverALaOrden(w.i('Pinot Noir'), 'WINE MERCHANT');
  prueba('elegida en su propia orden, vuelve', w.de('Pinot Noir').orderVendor === '' && /Pinot Noir:8/.test(w.orden('WINE MERCHANT')));
}

console.log('2 · al abrir la app, antes de que cargue la nube');
{
  // Lo guardado en el teléfono, leído por el state.js de verdad.
  const abrir = (guardado) => {
    const w = app(); delete w.state;
    w.clampNonNegative = (v) => Math.max(0, w.parseNum(v)); w.inferVendor = () => 'UNKNOWN'; w.navigator = { userAgent: 'iPhone' };
    w.localStorage = { getItem: (k) => (/^crown_inventory_v14_/.test(k) ? guardado : null), setItem() {}, removeItem() {} };
    vm.runInContext(leer('src/state.js'), w);
    return w;
  };
  const w = app();
  w.moverALaOrden(w.i('Pinot Noir'), 'LOOP', 6);
  let a = abrir(JSON.stringify(w.state));
  igual('lo movido sigue en la orden de LOOP, con su cantidad', [a.orden('LOOP'), a.orden('WINE MERCHANT')], ["Tito's:5,Triple Sec:4,Pinot Noir:6", '']);
  w.mandar('LOOP'); a = abrir(JSON.stringify(w.state));
  igual('y ya mandado, no sale por pedir en ninguna', [a.orden('LOOP'), a.orden('WINE MERCHANT')], ['', '']);
  prueba('lo que no se movió se guarda como siempre', !('orderVendor' in a.de('Campari')));
}

console.log('3 · la orden, en teléfono y escritorio');
{
  const w = app({ mas: ['mobile-orders'] });
  const O = w.BarStockMobileOrders;
  // Un contenedor que sólo guarda lo que le pintan y los toques.
  const caja = () => { const c = { innerHTML: '', dataset: {}, style: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, tocado: {}, querySelectorAll: (q) => {
    const m = /^\[data-([a-z]+)\]$/.exec(q); if (!m) return [];
    return [...c.innerHTML.matchAll(new RegExp('data-' + m[1] + '="(\\d+)"', 'g'))].map(x => c.tocado[m[1] + x[1]] || (c.tocado[m[1] + x[1]] = { dataset: { [m[1]]: x[1] } })); },
    querySelector: (q) => (q === '#moAdd' ? (c.add = c.add || { closest: () => ({}), getBoundingClientRect: () => ({ left: 0, top: 0, width: 1, height: 1 }) }) : null) }; return c; };
  let b = null; w.BarStockBottleSearch = { abrir: (x) => { b = x; }, cerrar() {} };
  const pinta = (v) => { const c = caja(); O.abrirEscritorio(c, { vendor: v }); return c; };
  let c = pinta('LOOP');
  if (c.add) c.add.onclick();
  prueba('el + ofrece lo de LOOP y luego lo de los demás', !!b && b.productos.join() === "Campari,Tito's,Triple Sec,Bitters,Bulleit,Pinot Noir,Prosecco", b && b.productos);
  igual('con sus dos títulos', b && [b.grupo("Tito's"), b.grupo('Pinot Noir')], ['LOOP', 'Other vendors']);
  prueba('y en cada uno de quién es', b && /^WINE MERCHANT · 4 on hand · par 12$/.test(b.detalle('Pinot Noir')) && /^No vendor/.test(b.detalle('Bitters')), b && b.detalle('Pinot Noir'));
  b.alElegir('Pinot Noir'); c = pinta('LOOP');
  prueba('la línea va mezclada, con su proveedor delante', /m-ord-aj"[^>]*>WINE MERCHANT<\/b>/.test(c.innerHTML) && c.innerHTML.indexOf('Pinot Noir') > c.innerHTML.indexOf('Triple Sec'));
  prueba('la X dice que vuelve a la suya', /Back to the WINE MERCHANT order/.test(c.innerHTML));
  w.updateFinalOrder(w.i('Prosecco'), 2); c = pinta('WINE MERCHANT');
  prueba('su orden dice dónde está, y no la pide', /On another vendor’s order · 1/.test(c.innerHTML) && /8 on LOOP/.test(c.innerHTML) && !/data-i="3"/.test(c.innerHTML));
  c.tocado['regresa' + w.i('Pinot Noir')].onclick();
  prueba('"Bring back" la devuelve', w.orden('WINE MERCHANT') === 'Pinot Noir:8,Prosecco:2', w.orden('WINE MERCHANT'));
  w.moverALaOrden(w.i('Pinot Noir'), 'LOOP'); w.mandar('LOOP'); c = pinta('WINE MERCHANT');
  prueba('ya mandada: dice con quién se pidió, sin "Bring back"', /8 ordered with LOOP/.test(c.innerHTML) && !/data-regresa/.test(c.innerHTML));
  b = null; c = pinta('WINE MERCHANT'); c.add.onclick();
  prueba('lo ya mandado, con quien sea, no se ofrece', b && !b.productos.includes('Pinot Noir') && !b.productos.includes("Tito's"), b && b.productos);
  const s = sin(leer('src/add-to-order.js'));
  prueba('el recuadro del escritorio: los mismos dos grupos, y mueve en vez de copiar', /'Other vendors'/.test(s) && /if \(llevar\) window\.moverALaOrden\(_sel, v, qty\)/.test(s));
  prueba('sin la columna, el recuadro nunca mueve: ni si el proveedor cambia con él abierto', /lleva = r && mezcla\(\) &&/.test(s) && /llevar = mezcla\(\) &&/.test(s));
  prueba('Export y la orden de la semana miran en qué orden va', /ordenaA\(r\)===activeVendorTab/.test(leer('src/vendor-panel.js')) && w.getWeeklyOrderSections().find(x => x.vendor === 'LOOP').items.some(x => x.item === 'Pinot Noir'));
}

console.log('4 · el CSV de LOOP');
{
  const w = app();
  w.moverALaOrden(w.i('Pinot Noir'), 'LOOP'); w.moverALaOrden(w.i('Bulleit'), 'LOOP');
  const filas = w.getOrderRowsForVendor('LOOP').map(w.cloneOrderRow);
  w.exportLoopCsvFromRows(filas);
  igual('sólo lo de LOOP con número', w.hoja, [{ catRefId: '1001', Quantity: 5 }]);
  igual('lo que falta es justo lo que se avisa', filas.filter(r => !w.vaEnCsvDeLoop(r)).map(r => r.item), ['Triple Sec', 'Pinot Noir', 'Bulleit']);
  // Una orden guardada lleva en cada línea el proveedor de la orden.
  const guardadas = filas.map(r => Object.assign({}, r, { vendor: 'LOOP' }));
  w.exportLoopCsvFromRows(guardadas);
  igual('al bajarlo otra vez desde Sent, el número de SOUTHERN no se cuela como uno de LOOP', w.hoja, [{ catRefId: '1001', Quantity: 5 }]);
  prueba('el código es de su proveedor: a otro no se le manda', w.esDeOtro(guardadas.find(r => r.item === 'Bulleit'), 'LOOP') && !w.esDeOtro(guardadas[0], 'LOOP'));
  const m = sin(leer('src/mobile-orders.js'));
  prueba('se avisa antes de colocar y después', (m.match(/sinCsvHtml\(/g) || []).length === 3 && /not in the CSV/.test(m));
  prueba('el correo va sin los códigos de otro; la orden guardada no cambia', /esDeOtro\(it, orden\.vendor\) \? Object\.assign\(\{\}, it, \{ code: '' \}\)/.test(m) && !/persistOrderToSupabase\(items/.test(m));
}

console.log('5 · order_suggestions limpia');
{
  const w = app({ mas: ['week', 'pedido', 'margen'] });
  w.moverALaOrden(w.i('Pinot Noir'), 'LOOP'); w.moverALaOrden(w.i("Tito's"), 'SOUTHERN');
  const dem = w.BarStockPedido.demanda({ pouriq: { avg: 6, sd: 1, semanas: 20 }, toast: null, hoy: '2026-12-28' }), T = Date.parse('2026-12-28T15:00:00Z'), D = 864e5;
  w.BarStockSugerido = { contexto: () => ({}), de: () => ({ total: 4, base: 4, eventos: 0, fiestas: 0, colchon: 0, sube: 0 }) };
  w.BarStockSugerencia = { entrada: (r) => ({ dem, vuelta: { stock: r.onHand, viene: [], ahora: T, llegada: T + D, siguiente: T + 8 * D } }) };
  vm.runInContext(leer('src/sugerido-guardado.js'), w);
  const orden = (v) => w.BarStockSugeridoGuardado.foto({ id: 'o', vendor: v, createdAt: '2026-12-28T15:00:00Z', items: w.getOrderRowsForVendor(v).map(w.cloneOrderRow) });
  igual('la de LOOP: lo suyo, sin el vino que va con ella ni lo que se fue a otra', orden('LOOP').lineas.map(l => l.item), ['Campari', 'Triple Sec']);
  igual('la de WINE MERCHANT, sin el que va con LOOP', orden('WINE MERCHANT').lineas.map(l => l.item), ['Prosecco']);
}

console.log('6 · sin la columna, lo de siempre');
{
  // La carga del inventario, contra una base que no tiene order_vendor.
  const carga = async (tiene) => {
    const viajes = [], w = app(); delete w.BarStockInventoryRow;
    w.BARSTOCK_CONFIG = { SUPABASE_URL: 'http://b', SUPABASE_KEY: 'k', LOCATION_NAME: 'Crown' };
    w.computeToOrder = undefined; w.supabase = {};
    w.fetch = async (u, op) => {
      const url = decodeURIComponent(String(u)), cuerpo = op && op.body ? JSON.parse(op.body) : null;
      viajes.push({ met: (op && op.method) || 'GET', url, cuerpo });
      if (/\/locations\?/.test(url)) return { ok: true, status: 200, json: async () => [{ id: 'L' }] };
      const pide = /order_vendor/.test(url) || (cuerpo && 'order_vendor' in cuerpo);
      if (pide && !tiene) return { ok: false, status: 400, headers: { get: () => null }, text: async () => '{"code":"42703","message":"column inventory_items.order_vendor does not exist"}' };
      const filas = [{ code: 'WM1', item_name: 'Pinot', vendor: 'Wine Merchant', on_hand: 1, suggested: 5, order_vendor: tiene ? 'LOOP' : undefined }];
      return { ok: true, status: 200, headers: { get: () => '0-0/1' }, json: async () => filas, text: async () => '' };
    };
    delete w.BarStockInventoryCloud;
    for (const f of ['inventory-row', 'inventory-cloud']) vm.runInContext(leer('src/' + f + '.js'), w);
    // Sólo su lectura: sin suscribirse a nada.
    const rt = leer('src/inventory-realtime.js');
    vm.runInContext('const __ini = 1;' + rt.slice(0, rt.indexOf('  // ── Freno para rafagas de realtime')) + '  window.__leer = loadInventoryFromSupabase;\n})();', w);
    await w.__leer();
    return { w, viajes, leidas: viajes.filter(v => v.met === 'GET' && /inventory_items/.test(v.url)) };
  };
  const no = await carga(false);
  prueba('lee el inventario entero igual, a la segunda', no.w.state.master.length === 1 && no.leidas.length === 2 && !/order_vendor/.test(no.leidas[1].url), no.leidas.map(v => v.url));
  prueba('y no ofrece mezclar', no.w.BarStockInventoryRow.mezcla === false && no.w.state.master[0].orderVendor === '');
  await no.w.__leer();
  prueba('no vuelve a tropezar en cada recarga', no.viajes.filter(v => /order_vendor/.test(v.url)).length === 1);
  no.viajes.length = 0; await no.w.BarStockInventoryCloud.clearAllOrderOverrides();
  igual('abrir la semana limpia las cantidades igual', no.viajes.filter(v => v.met === 'PATCH').map(v => v.cuerpo), [{ order_override: null, order_vendor: null }, { order_override: null }]);
  const si = await carga(true);
  prueba('con ella: la lee a la primera', si.leidas.length === 1 && si.w.BarStockInventoryRow.mezcla === true && si.w.state.master[0].orderVendor === 'LOOP' && si.w.orden('LOOP') !== null);
  si.viajes.length = 0; await si.w.BarStockInventoryCloud.clearAllOrderOverrides();
  igual('y abrir la semana devuelve todo a su orden', si.viajes.filter(v => v.met === 'PATCH').map(v => v.cuerpo), [{ order_override: null, order_vendor: null }]);
  si.viajes.length = 0;
  await si.w.BarStockInventoryCloud.setOrderOverride({ code: '1', item: 'x', value: 3 });
  await si.w.BarStockInventoryCloud.setOrderOverride({ code: '1', item: 'x', value: '', orderVendor: 'loop' });
  await si.w.BarStockInventoryCloud.setOrderOverride({ code: '1', item: 'x', value: '', orderVendor: '' });
  igual('guardar: la orden sólo cuando viene', si.viajes.filter(v => v.met === 'PATCH').map(v => v.cuerpo), [{ order_override: 3 }, { order_override: null, order_vendor: 'LOOP' }, { order_override: null, order_vendor: null }]);
  prueba('otro error de la base sigue parando la carga', /throw new Error\('inventory_items respondio '/.test(leer('src/inventory-realtime.js')) && !si.w.BarStockInventoryRow.faltaOrden('{"code":"42501","message":"permission denied"}'));
  prueba('un cambio de orden en otro equipo repinta', /r\.order_vendor\s*\]\.join/.test(sin(leer('src/inventory-realtime.js'))));

  const w = app({ sinColumna: true, mas: ['mobile-orders'] });
  let b = null; w.BarStockBottleSearch = { abrir: (x) => { b = x; }, cerrar() {} };
  const add = { closest: () => ({}), getBoundingClientRect: () => ({ left: 0, top: 0, width: 1, height: 1 }) };
  w.BarStockMobileOrders.abrirEscritorio({ innerHTML: '', dataset: {}, style: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, querySelectorAll: () => [], querySelector: (q) => (q === '#moAdd' ? add : null) }, { vendor: 'LOOP' });
  add.onclick();
  prueba('el + sólo enseña lo de LOOP, sin títulos', b && b.productos.join() === "Campari,Tito's,Triple Sec" && !b.grupo, b && b.productos);
  b.alElegir('Campari');
  igual('y lo suyo entra con 1, como siempre', w.nube, [{ code: '1014', item: 'Campari', value: 1 }]);
}

console.log('7 · la migración 068');
{
  const sql = leer('database/migrations/068_order_vendor.sql').replace(/--.*$/gm, '');
  prueba('añade una columna vacía, y dos veces no hace daño', /alter table public\.inventory_items\s+add column if not exists order_vendor text;/.test(sql));
  prueba('no cambia ni una fila', !/\b(update|delete|insert|drop|truncate|default|not null)\b/i.test(sql));
  prueba('la app la ve sin esperar', /notify pgrst, 'reload schema'/.test(sql));
  prueba('no toca permisos ni Realtime', !/publication|policy|grant|revoke/i.test(sql));
  prueba('dice cómo deshacerla', /drop column if exists order_vendor/.test(leer('database/migrations/068_order_vendor.sql')));
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
