/*
 * ── Costs se llena solo (Axel, 2026-12-12) ────────────────────────────
 *
 * src/cost-autofill.js arma la semana con las facturas de MarginEdge y
 * las ventas de Toast; src/mobile-costs.js la enseña para revisarla y la
 * guarda al aprobarla. Lo que no puede volver a pasar:
 *
 *   1. Que el proveedor sea el nombre de MarginEdge: LOOP se factura
 *      como Fine Wine & Good Spirits, Southern como PLCB. Manda la orden
 *      de BarStock con la que casa la factura.
 *   2. Que entre lo que no es vino ni licor de un proveedor de bebida
 *      (las fresas de Whole Foods marcadas LIQUOR, Dec 5, $32.97).
 *   3. Que el transfer de McKenzie se cuente sin su signo: compra para
 *      quien recibe, se resta a quien manda.
 *   4. Que Banquet Beverage entre en las ventas.
 *   5. Que unas ventas después del descuento pasen por las de antes sin
 *      decirlo, o que un día sin Toast cuente como $0 sin decirlo.
 *   6. Que se guarde algo antes de que él apruebe, o dos veces la misma
 *      semana.
 *   7. Que el teclado de botellas deje de ser el de botellas (3 cifras y
 *      un decimal) por el de dinero.
 *
 *   node tools/test-costs-automatico.js
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);
const esperar = (ms) => new Promise(r => setTimeout(r, ms || 0));

const LOC = '11111111-1111-1111-1111-111111111111';

// El botón Approve & save week, fijo encima del menú y en Liquid Glass
// como los Save de Settings (Axel, 2026-12-12, captura: "El boton deberia
// estar fijo encima del menu, ya sabes como, liquid glass"). Salió con un
// id propio (#msSave) que no estaba en las listas de mobile-app.css,
// así que rodaba con la página y sin vidrio. Se mira en el CSS de verdad:
// el id del botón tiene que estar en la regla fixed, en la del vidrio y
// en la del relleno azul.
function botonFijo() {
  grupo('el botón Approve & save week, fijo y en Liquid Glass');
  const js = leer('src/mobile-costs.js'), css = leer('styles/mobile-app.css');
  const m = js.match(/<button type="button" class="m-set-save" id="(\w+)">Approve &amp; save week<\/button>/);
  const id = m && m[1];
  prueba('el botón tiene id y va después del hueco', !!id && /m-tx-hueco"><\/div><button type="button" class="m-set-save" id="/.test(js), id);
  const listas = (re) => [...css.matchAll(re)].map(x => x[1].split(',').map(t => t.trim()));
  const fijo = listas(/#mScreens :is\(([^)]*)\) \{\s*position: fixed;/g);
  const vidrio = listas(/body\.m-shell #mScreens :is\(\.m-cf-b, ([^)]*)\),/g);
  const azul = listas(/body\.m-shell #mScreens :is\(([^)]*)\),\s*body\.m-shell #mTabs \.m-tab\.on \{\s*color: #f0f9ff;/g);
  prueba('fijo encima del menú (position: fixed)', !!id && fijo.some(l => l.includes('#' + id)), id);
  prueba('con el vidrio de los botones de abajo', !!id && vidrio.some(l => l.includes('#' + id)), id);
  prueba('y el relleno azul del botón principal', !!id && azul.some(l => l.includes('#' + id)), id);
}

// ── Una semana de Crown en pequeño: Nov 30 – Dec 6 ──────────────────────
const TIPOS = { P1: 'LIQUOR', P2: 'WINE', P3: 'LIQUOR', P4: 'LIQUOR' };   // P5 es comida: no viene
const ENLACES = [{ product_id: 'P1', item_name: "Tito's Vodka" }, { product_id: 'P2', item_name: 'Cab Sauv' }, { product_id: 'P3', item_name: 'Jameson' }];
const ORDENES = [
  { id: 'o1', vendor: 'LOOP', status: 'sent', created_at: '2026-11-29T15:00:00Z' },
  { id: 'o2', vendor: 'SOUTHERN', status: 'sent', created_at: '2026-11-30T15:00:00Z' },
  // Jameson se pidió a Breakthru en noviembre: fuera de la ventana de 10 días.
  { id: 'o3', vendor: 'BREAKTHRU', status: 'sent', created_at: '2026-11-10T15:00:00Z' },
  // Una cancelada con Jameson dentro de la ventana: no compró nada.
  { id: 'o4', vendor: 'BREAKTHRU', status: 'cancelled', created_at: '2026-12-02T15:00:00Z' }
];
const ITEMS = [
  { vendor_order_id: 'o1', item_name: "TITO'S VODKA" }, { vendor_order_id: 'o2', item_name: 'Cab Sauv' },
  { vendor_order_id: 'o3', item_name: 'Jameson' }, { vendor_order_id: 'o4', item_name: 'Jameson' }
];
const FACTURA_ORDEN = [{ order_id: 'inv-A', vendor_order_id: 'o1' }];
const L = (order_id, line_no, invoice_date, vendor_name, product_id, line_price, vendor_item_name) =>
  ({ order_id, line_no, invoice_date, vendor_name, product_id, line_price, vendor_item_name: vendor_item_name || product_id });
const LINEAS = [
  L('inv-A', 1, '2026-12-01', 'Fine Wine & Good Spirits', 'P1', 100),
  L('inv-A', 2, '2026-12-01', 'Fine Wine & Good Spirits', 'P5', 20),              // comida: no cuenta
  L('inv-B', 1, '2026-12-02', 'PLCB', 'P2', 80),                                   // casa con Southern por el producto
  L('inv-B', 2, '2026-12-02', 'PLCB', 'P3', 30),                                   // sin orden: hereda Southern
  L('inv-C', 1, '2026-12-03', 'PLCB', 'P3', 50),                                   // sin orden, proveedor de bebida
  L('inv-D', 1, '2026-12-05', 'Whole Foods', 'P4', 32.97, 'Strawberries, Fresh'),  // LIQUOR mal puesto
  L('inv-E', 1, '2026-12-04', 'McKenzie Brew House - GFS - Internal Transfers', 'P1', -60)   // mandado
];
const HISTORIA = [
  { vendor_name: 'PLCB', product_id: 'P2', line_price: 500 }, { vendor_name: 'PLCB', product_id: 'P3', line_price: 500 },
  { vendor_name: 'PLCB', product_id: 'P5', line_price: 10 },
  { vendor_name: 'Whole Foods', product_id: 'P4', line_price: 33 }, { vendor_name: 'Whole Foods', product_id: 'P5', line_price: 900 },
  { vendor_name: 'Fine Wine & Good Spirits', product_id: 'P1', line_price: 900 }
];
const dia = (net, gross, extra) => ({ cats: Object.assign({
  Wine: gross == null ? { net: net[0] } : { net: net[0], gross: gross[0] },
  Liquor: gross == null ? { net: net[1] } : { net: net[1], gross: gross[1] },
  'Banquet Beverage': { net: 500, gross: 500 }, Food: { net: 900, gross: 950 } }, extra || {}) });
const DIAS = [
  { business_date: '2026-11-30', totals: dia([90, 180], [100, 200]) },
  { business_date: '2026-12-01', totals: dia([50, 70]) },                          // guardado antes de `gross`
  { business_date: '2026-12-02', totals: dia([9, 18], [10, 20]) },
  { business_date: '2026-12-03', totals: dia([9, 18], [10, 20]) },
  { business_date: '2026-12-04', totals: dia([9, 18], [10, 20]) },
  { business_date: '2026-12-05', totals: dia([9, 18], [10, 20]) }
  // Dec 6: Toast no cargó
];

function soloAutofill() {
  const w = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only' }).window;
  w.console = { log() {}, warn() {}, error() {} };
  w.eval(leer('src/cost-autofill.js'));
  return w.BarStockCostAutofill;
}

grupo('calcular: el proveedor es el de la orden');
{
  const A = soloAutofill();
  const r = A.calcular({ desde: '2026-11-30', hasta: '2026-12-06', lineas: LINEAS, historia: HISTORIA,
    tipos: TIPOS, enlaces: ENLACES, facturaOrden: FACTURA_ORDEN, ordenes: ORDENES.filter(o => o.status !== 'cancelled'), itemsOrden: ITEMS, dias: DIAS });
  const v = (n) => r.vendors.find(x => x.name === n);
  prueba('LOOP facturado como FW&GS: la orden enlazada manda, con el nombre del Cost Report',
    v('LOOP / PLCB') && v('LOOP / PLCB').liquor === 100 && v('LOOP / PLCB').wine === 0, JSON.stringify(r.vendors));
  prueba('y la comida de esa factura no entra', v('LOOP / PLCB') && v('LOOP / PLCB').lineas === 1);
  prueba('PLCB que casa con una orden de Southern por el producto es Southern', v('SOUTHERN') && v('SOUTHERN').wine === 80, JSON.stringify(v('SOUTHERN')));
  prueba('la línea sin orden de esa misma factura se queda con Southern', v('SOUTHERN') && v('SOUTHERN').liquor === 30);
  prueba('la orden de hace un mes no casa (fuera de los 10 días)', !v('BREAKTHRU'));
  prueba('PLCB sin orden cuenta: es proveedor de bebida, y se dice que no casó',
    v('PLCB') && v('PLCB').liquor === 50 && v('PLCB').sinOrden === 1 && v('PLCB').casadas === 0, JSON.stringify(v('PLCB')));
  prueba('dice con qué nombre facturó MarginEdge', v('SOUTHERN') && v('SOUTHERN').facturadoComo.join() === 'PLCB');
  prueba('las fresas de Whole Foods marcadas LIQUOR no cuentan', !r.vendors.some(x => /WHOLE/.test(x.name)), JSON.stringify(r.vendors));
  prueba('y se dicen, para que él lo vea', r.fuera.length === 1 && r.fuera[0].vendor === 'Whole Foods' && r.fuera[0].importe === 32.97, JSON.stringify(r.fuera));
  prueba('el transfer mandado se resta, en su propia fila', v('TRANSFERS') && v('TRANSFERS').liquor === -60 && v('TRANSFERS').transfer === true, JSON.stringify(v('TRANSFERS')));
  prueba('los transfers van al final', r.vendors[r.vendors.length - 1].name === 'TRANSFERS');
  prueba('total de vino y de licor (con el transfer restado)', r.totalWine === 80 && r.totalLiquor === 120, r.totalWine + ' / ' + r.totalLiquor);

  // Con la orden cancelada en la lista, la línea de inv-C NO se le pega.
  const r2 = A.calcular({ desde: '2026-11-30', hasta: '2026-12-06', lineas: LINEAS, historia: HISTORIA,
    tipos: TIPOS, enlaces: ENLACES, facturaOrden: FACTURA_ORDEN, ordenes: ORDENES, itemsOrden: ITEMS, dias: DIAS });
  prueba('(calcular no filtra canceladas: eso lo hace leer)', r2.vendors.some(x => x.name === 'BREAKTHRU'));
}

grupo('calcular: las ventas, antes del descuento y sin Banquet Beverage');
{
  const A = soloAutofill();
  const r = A.calcular({ desde: '2026-11-30', hasta: '2026-12-06', lineas: [], historia: [], tipos: TIPOS, dias: DIAS });
  prueba('vino: bruto donde lo hay, neto el día viejo', r.wineSales === 100 + 50 + 40, String(r.wineSales));
  prueba('licor: lo mismo, sin Banquet Beverage', r.liquorSales === 200 + 70 + 80, String(r.liquorSales));
  prueba('dice qué día va después del descuento', r.netos.join() === '2026-12-01', r.netos.join());
  prueba('dice qué día no tiene Toast', r.sinVentas.join() === '2026-12-06', r.sinVentas.join());
  prueba('sin facturas no hay compras', r.totalWine === 0 && r.totalLiquor === 0 && r.vendors.length === 0);
  const vd = A.ventasDia({ cats: { ' wine ': { net: 5, gross: 6 }, LIQUOR: { net: 7 } } });
  prueba('las categorías se leen sin importar mayúsculas', vd.wine === 6 && vd.liquor === 7 && vd.bruto === false, JSON.stringify(vd));
}

grupo('semanas de lunes a domingo, en Nueva York');
{
  const A = soloAutofill();
  const s = A.semanas('2026-12-12');   // sábado
  prueba('la semana que cerró: Nov 30 – Dec 6', s.pasada.desde === '2026-11-30' && s.pasada.hasta === '2026-12-06', JSON.stringify(s));
  prueba('esta va de lunes a hoy', s.esta.desde === '2026-12-07' && s.esta.hasta === '2026-12-12');
  const l = A.semanas('2026-12-07');   // lunes
  prueba('un lunes, la que cerró ayer', l.pasada.desde === '2026-11-30' && l.esta.desde === '2026-12-07' && l.esta.hasta === '2026-12-07');
  prueba('un domingo es el último día de su semana', A.semanas('2026-12-13').esta.desde === '2026-12-07');
  prueba('semanal = 7 días; los de 4 semanas no', A.esSemanal({ period_from: '2026-08-31', period_to: '2026-09-06' }) &&
    !A.esSemanal({ period_from: '2026-08-10', period_to: '2026-09-06' }));
}

// ── La pantalla ─────────────────────────────────────────────────────────
const GUARDADAS = [
  { id: 'r1', period_from: '2026-08-17', period_to: '2026-08-23', total_wine: 1872.32, total_liquor: 3703.25, wine_sales: 5673.87, liquor_sales: 16489.14, wine_target: '24', liquor_target: '15', vendors: [{ name: 'SOUTHERN', wine: 100, liquor: 200 }], created_at: '2026-08-24T14:00:00Z' },
  { id: 'r2', period_from: '2026-08-24', period_to: '2026-08-30', total_wine: 1288.55, total_liquor: 1681.31, wine_sales: 5101.94, liquor_sales: 12211.01, wine_target: '24', liquor_target: '15', vendors: [], created_at: '2026-08-31T14:00:00Z' },
  { id: 'r3', period_from: '2026-08-31', period_to: '2026-09-06', total_wine: 1390.11, total_liquor: 2806.89, wine_sales: 4121.26, liquor_sales: 13892.99, wine_target: '24', liquor_target: '15', vendors: [{ name: 'LOOP / PLCB', wine: 0, liquor: 1931.58 }], created_at: '2026-09-07T14:00:00Z' },
  // Un periodo de 4 semanas: no va en las barras semanales.
  { id: 'r4', period_from: '2026-08-10', period_to: '2026-09-06', total_wine: 1, total_liquor: 1, wine_sales: 1, liquor_sales: 1, wine_target: '24', liquor_target: '15', vendors: [], created_at: '2026-09-07T14:00:00Z' }
];

async function pantalla(o) {
  o = o || {};
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: 'https://x.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.console = { log() {}, warn() {}, error() {} };
  w.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  w.scrollTo = () => {}; w.CSS = { escape: s => String(s) };
  w.BarStockEvents = { on() {}, emit() {} };
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://sb.test', SUPABASE_KEY: 'k', ACCOUNT_ID: 'wjm', LOCATION_NAME: 'The Crown Tavern' };
  w.BarStockGuest = { puede: (k) => !(o.sin || []).includes(k), activo: () => false, nombre: () => 'Axel' };
  w.BarStockInventoryCloud = { fetchLocationId: async () => LOC };
  w.__toasts = [];
  w.BarStockToast = { show: (t) => w.__toasts.push(t) };
  w.__pet = [];
  w.__reportes = (o.reportes || GUARDADAS).map(r => Object.assign({}, r));
  w.fetch = async (url, op) => {
    const u = String(url), m = (op && op.method) || 'GET';
    const cuerpo = op && op.body ? JSON.parse(op.body) : null;
    w.__pet.push({ url: u, metodo: m, cuerpo });
    const json = (b, st) => ({ ok: true, status: st || 200, json: async () => b, text: async () => JSON.stringify(b) });
    if (/\/locations\?/.test(u)) return json([{ id: LOC }]);
    if (/\/cost_reports/.test(u) && m === 'GET') return json(w.__reportes.slice().sort((a, b) => a.period_to < b.period_to ? 1 : -1));
    if (/\/cost_reports/.test(u) && m === 'POST') {
      const f = Object.assign({ id: 'nuevo-' + (w.__reportes.length + 1), created_at: '2026-12-12T15:00:00Z' }, cuerpo);
      w.__reportes.push(f);
      return json([f], 201);
    }
    return json([]);
  };
  // PostgREST, por tabla y por fechas.
  const entre = (ruta, campo) => {
    const a = (ruta.match(new RegExp(campo + '=gte\\.([0-9-]+)')) || [])[1] || '0000';
    const b = (ruta.match(new RegExp(campo + '=lte\\.([0-9-]+)')) || [])[1] || '9999';
    return (d) => d >= a && d <= b;
  };
  const conDatos = o.sinDatos ? false : true;
  w.BarStockRest = { leerTodo: async (ruta) => {
    w.__pet.push({ url: ruta, metodo: 'GET' });
    if (!conDatos) return [];
    if (/^marginedge_invoice_lines/.test(ruta)) {
      if (/select=vendor_name,product_id,line_price/.test(ruta)) return HISTORIA.slice();
      const f = entre(ruta, 'invoice_date');
      return LINEAS.filter(l => f(l.invoice_date));
    }
    if (/^toast_sales_days/.test(ruta)) { const f = entre(ruta, 'business_date'); return DIAS.filter(d => f(d.business_date)); }
    if (/^marginedge_products/.test(ruta)) return Object.entries(TIPOS).map(([product_id, type]) => ({ product_id, type }));
    if (/^invoice_order_links/.test(ruta)) return FACTURA_ORDEN.slice();
    if (/^marginedge_links/.test(ruta)) return ENLACES.slice();
    if (/^vendor_orders/.test(ruta)) return ORDENES.slice();
    if (/^vendor_order_items/.test(ruta)) return ITEMS.slice();
    return [];
  } };
  for (const f of ['src/dialog.js', 'src/sheet.js', 'src/vendor-logo.js', 'src/mobile-shell.js']) w.eval(leer(f));
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  for (const f of ['src/num-pad.js', 'src/cost-autofill.js', 'src/cost-report-cloud.js', 'src/mobile-costs.js', 'src/mobile-tabs.js']) w.eval(leer(f));
  w.BarStockCostAutofill._fijarHoy(o.hoy || '2026-12-12');
  const M = w.BarStockMobile;
  for (const [id, orden] of [['home', 10], ['orders', 40]]) M.register({ id, icon: 'ti-home', label: id, tab: true, orden, mount(h) { h.innerHTML = ''; } });
  return w;
}
const pantallaDe = (w, id) => w.document.querySelector('.m-screen[data-screen="' + id + '"]');
async function abrirCosts(w) {
  w.BarStockMobile.ir('more'); await esperar(5);
  const b = pantallaDe(w, 'more').querySelector('#mMoreCost');
  if (b) b.click();
  for (let i = 0; i < 30; i++) { await esperar(5); const h = pantallaDe(w, 'costs'); if (h && /Approved weeks|No weeks yet|Could not/.test(h.textContent)) break; }
  return pantallaDe(w, 'costs');
}

(async () => {
  botonFijo();
  grupo('More › Costs: la semana que espera, las barras y las aprobadas');
  {
    const w = await pantalla();
    const h = await abrirCosts(w);
    prueba('Costs está en More', !!pantallaDe(w, 'more').querySelector('#mMoreCost'));
    prueba('abre su pantalla', !!h && h.classList.contains('on'));
    const t = h ? h.textContent.replace(/\s+/g, ' ') : '';
    prueba('la semana que cerró espera revisión', /Nov 30 – Dec 6/.test(t) && /Ready to review/.test(t), t.slice(0, 300));
    prueba('las barras de 4 semanas, con la palomita en las aprobadas', !!h.querySelector('.mk-chart') && (h.querySelector('.mk-chart').innerHTML.match(/<circle/g) || []).length === 3 && /TO REVIEW/.test(h.querySelector('.mk-chart').innerHTML));
    prueba('las aprobadas, la más nueva arriba, con su palomita', h.querySelectorAll('[data-rep] .mk-ok').length === 3 && /Aug 31 – Sep 6/.test(h.querySelector('[data-rep]').textContent));
    prueba('el periodo de 4 semanas no sale como semana', !h.querySelector('[data-rep="r4"]'));
    prueba('nada se guardó al abrir', !w.__pet.some(p => p.metodo === 'POST'));
    prueba('las metas de la leyenda salen del último reporte', /target 24%/.test(t) && /target 15%/.test(t));

    // La revisión.
    h.querySelector('[data-rev]').click(); await esperar(5);
    const r = pantallaDe(w, 'costs');
    const tr = r.textContent.replace(/\s+/g, ' ');
    prueba('la revisión: Wine cost y Liquor cost, partidos por la raya', !!r.querySelector('.mk-duo') && r.querySelectorAll('.mk-duo > div').length === 2);
    // vino 80 / 190 = 42.1 %, licor 120 / 350 = 34.3 %
    prueba('los porcentajes de la semana', /42\.1%/.test(tr) && /34\.3%/.test(tr), tr.slice(0, 400));
    prueba('los proveedores con su nombre de orden', /LOOP \/ PLCB/.test(tr) && /SOUTHERN/.test(tr) && /Billed as Fine Wine & Good Spirits/.test(tr), tr);
    prueba('PLCB sin orden, en ámbar', [...r.querySelectorAll('.m-ordv.aviso')].some(b => /PLCB/.test(b.textContent) && /no order to match/.test(b.textContent)));
    prueba('Transfers con su signo', [...r.querySelectorAll('.m-ordv')].some(b => /Transfers/.test(b.textContent) && /−\$60/.test(b.textContent)));
    prueba('Banquet Beverage no se enseña', !/Banquet/i.test(tr));
    prueba('dice el día sin Toast y el día después del descuento', /No Toast sales for Sun Dec 6/.test(tr) && /1 day is after discounts/.test(tr), tr.slice(-700));
    prueba('dice lo que quedó fuera', /Left out: Whole Foods · Strawberries, Fresh \$32\.97/.test(tr));
    const save = r.querySelector('#msSave');
    prueba('el botón Approve & save week, encima del menú', !!save && /Approve & save week/.test(save.textContent) && !!r.querySelector('.m-tx-hueco'));

    // Teclear el licor del año pasado con el teclado de dinero.
    r.querySelector('[data-ly="liquorSalesLY"]').click(); await esperar(1);
    const hoja = w.document.getElementById('mSheet');
    for (const k of ['1', '2', '3', '4', '5', '6', '7', '.', '5', '5', '9']) hoja.querySelector('[data-k="' + k + '"]').click();
    prueba('el teclado de dinero: 6 cifras y 2 decimales', hoja.querySelector('.m-kp-n').textContent === '123456.55', hoja.querySelector('.m-kp-n').textContent);
    hoja.querySelector('#mKpSave').click(); await esperar(5);
    prueba('lo tecleado sale en la revisión', /\$123,456\.55/.test(pantallaDe(w, 'costs').textContent));

    // Aprobar.
    pantallaDe(w, 'costs').querySelector('#msSave').click();
    for (let i = 0; i < 40; i++) { await esperar(5); if (w.__pet.some(p => p.metodo === 'POST')) break; }
    await esperar(20);
    const posts = w.__pet.filter(p => p.metodo === 'POST' && /cost_reports/.test(p.url));
    const c = posts[0] && posts[0].cuerpo;
    prueba('aprobar guarda UNA vez en cost_reports', posts.length === 1, String(posts.length));
    prueba('la semana de lunes a domingo', c && c.period_from === '2026-11-30' && c.period_to === '2026-12-06', JSON.stringify(c).slice(0, 200));
    prueba('compras y ventas, las que se revisaron', c && c.total_wine === 80 && c.total_liquor === 120 && c.wine_sales === 190 && c.liquor_sales === 350, JSON.stringify(c).slice(0, 300));
    prueba('las metas, en texto como siempre', c && c.wine_target === '24' && c.liquor_target === '15');
    prueba('el año pasado tecleado', c && c.liquor_sales_ly === 123456.55 && c.wine_sales_ly === 0);
    prueba('los proveedores con { name, wine, liquor } para el escritorio',
      c && c.vendors.some(v => v.name === 'LOOP / PLCB' && v.liquor === 100 && v.wine === 0) && c.vendors.some(v => v.name === 'TRANSFERS' && v.liquor === -60), JSON.stringify(c && c.vendors));
    prueba('y una nota de dónde salió', c && /MarginEdge/.test(c.notes) && /approved on the phone/.test(c.notes), c && c.notes);
    const tras = pantallaDe(w, 'costs').textContent.replace(/\s+/g, ' ');
    prueba('después, la semana aprobada con su palomita', /Approved/.test(tras) && !!pantallaDe(w, 'costs').querySelector('.mk-ok') && !pantallaDe(w, 'costs').querySelector('#msSave'), tras.slice(0, 300));
    prueba('y ya no espera revisión', !(w.BarStockMobileCosts._estado().datos || {}).pend);
  }

  grupo('una semana sin aprobar no desaparece (Axel, 2026-12-14)');
  {
    // Lunes Dec 14: la semana que cerró es Dec 7–13, pero Nov 30 – Dec 6
    // nunca se aprobó. Antes desaparecía; tiene que seguir para aprobarla.
    const w = await pantalla({ hoy: '2026-12-14' });
    const h = await abrirCosts(w);
    const t = h.textContent.replace(/\s+/g, ' ');
    const filas = [...h.querySelectorAll('[data-rev]')];
    prueba('la semana sin aprobar sigue en la lista', filas.length === 1 && /Nov 30 – Dec 6/.test(filas[0].textContent), t.slice(0, 300));
    prueba('marcada como no aprobada', /Not approved/.test(filas[0].textContent) && !h.querySelector('[data-rep] .mk-pend'), filas[0] && filas[0].textContent);
    prueba('y en las barras, punteada', /TO REVIEW/.test(h.querySelector('.mk-chart').innerHTML));
    filas[0].click(); await esperar(5);
    const r = pantallaDe(w, 'costs');
    prueba('se abre su revisión, con sus números', w.BarStockMobileCosts._estado().vista === 'revision' && w.BarStockMobileCosts.datos().pend.desde === '2026-11-30' && /42\.1%/.test(r.textContent) && !!r.querySelector('#msSave'), r.textContent.replace(/\s+/g, ' ').slice(0, 200));
    r.querySelector('#msSave').click();
    for (let i = 0; i < 40; i++) { await esperar(5); if (w.__pet.some(p => p.metodo === 'POST')) break; }
    await esperar(20);
    const c = (w.__pet.find(p => p.metodo === 'POST' && /cost_reports/.test(p.url)) || {}).cuerpo;
    prueba('y se aprueba esa semana', c && c.period_from === '2026-11-30' && c.period_to === '2026-12-06', JSON.stringify(c || {}).slice(0, 200));
    prueba('después ya no espera', !(w.BarStockMobileCosts._estado().datos.pendientes || []).length);
  }
  {
    // Dos sin aprobar: la que cerró (Dec 7–13) y la de antes.
    LINEAS.push(L('inv-F', 1, '2026-12-08', 'Fine Wine & Good Spirits', 'P1', 70));
    DIAS.push({ business_date: '2026-12-08', totals: dia([0, 300], [0, 300]) });
    try {
      const w = await pantalla({ hoy: '2026-12-14' });
      const h = await abrirCosts(w);
      const filas = [...h.querySelectorAll('[data-rev]')];
      prueba('las dos esperan, la más nueva arriba', filas.length === 2 && /Dec 7 – 13/.test(filas[0].textContent) && /Nov 30 – Dec 6/.test(filas[1].textContent), filas.map(f => f.textContent).join(' | '));
      prueba('la que cerró dice Ready to review; la de antes, Not approved', /Ready to review/.test(filas[0].textContent) && /Not approved/.test(filas[1].textContent));
      prueba('las dos en las barras', (h.querySelector('.mk-chart').innerHTML.match(/TO REVIEW/g) || []).length === 2);
      filas[1].click(); await esperar(5);
      prueba('abrir la de antes revisa ésa, no la última', w.BarStockMobileCosts._estado().vista === 'revision' && /42\.1%/.test(pantallaDe(w, 'costs').textContent) && w.BarStockMobileCosts.datos().pend.desde === '2026-11-30');
      const caja = w.document.createElement('div'); w.document.body.appendChild(caja);
      w.BarStockMobileCosts.pintarHome(caja, { activa: true });
      for (let i = 0; i < 20; i++) { await esperar(5); if (caja.querySelector('.mk-duo')) break; }
      prueba('el Home dice cuántas esperan', /2 to review/.test(caja.textContent), caja.textContent.replace(/\s+/g, ' ').slice(0, 200));
    } finally { LINEAS.pop(); DIAS.pop(); }
  }

  grupo('aprobar dos veces la misma semana no la guarda dos veces');
  {
    const w = await pantalla();
    const h = await abrirCosts(w);
    h.querySelector('[data-rev]').click(); await esperar(5);
    // Mientras tanto, el escritorio la guardó.
    w.__reportes.push({ id: 'escritorio', period_from: '2026-11-30', period_to: '2026-12-06', total_wine: 1, total_liquor: 1, wine_sales: 1, liquor_sales: 1, wine_target: '24', liquor_target: '15', vendors: [], created_at: '2026-12-12T14:00:00Z' });
    pantallaDe(w, 'costs').querySelector('#msSave').click();
    for (let i = 0; i < 40; i++) { await esperar(5); if (w.__toasts.length) break; }
    prueba('no hay POST', !w.__pet.some(p => p.metodo === 'POST'));
    prueba('lo dice y abre la guardada', /already saved/.test(w.__toasts.join()) && w.BarStockMobileCosts._estado().sel === 'escritorio', w.__toasts.join());
  }

  grupo('sin "Money" no hay Costs');
  {
    const w = await pantalla({ sin: ['ver_dinero'] });
    w.BarStockMobile.ir('more'); await esperar(5);
    prueba('no sale en More', !pantallaDe(w, 'more').querySelector('#mMoreCost'));
    const caja = w.document.createElement('div'); w.document.body.appendChild(caja);
    w.BarStockMobileCosts.pintarHome(caja, { activa: true, tapa: 'Not in your access' });
    prueba('el Home la tapa con el candado, sin una cifra', !!caja.querySelector('.m-tj-tapa') && !/\$/.test(caja.textContent));
    await esperar(10);
    prueba('y no lee nada', !w.__pet.some(p => /cost_reports|marginedge|toast/.test(p.url)));
  }

  grupo('el Home: la pestaña Costs');
  {
    const w = await pantalla();
    const caja = w.document.createElement('div'); w.document.body.appendChild(caja);
    w.BarStockMobileCosts.pintarHome(caja, { activa: false });
    await esperar(10);
    prueba('sin abrir la pestaña no lee nada', !w.__pet.some(p => /cost_reports/.test(p.url)));
    w.BarStockMobileCosts.pintarHome(caja, { activa: true });
    for (let i = 0; i < 30; i++) { await esperar(5); if (caja.querySelector('.mk-duo')) break; }
    const t = caja.textContent.replace(/\s+/g, ' ');
    prueba('la semana pasada con sus dos porcentajes', !!caja.querySelector('.mk-duo') && /Nov 30 – Dec 6/.test(t) && /42\.1%/.test(t), t.slice(0, 300));
    prueba('las barras chicas', !!caja.querySelector('.mk-chart'));
    prueba('esta semana sólo en dinero', /This week so far · Mon – Sat/.test(t) && /bought of/.test(t) && /cost settles Sunday/.test(t), t);
    prueba('Ready to review y Open Costs', /Ready to review/.test(t) && !!caja.querySelector('[data-hcopen]'));
    caja.querySelector('[data-hcv="esta"]').click();
    const t2 = caja.textContent.replace(/\s+/g, ' ');
    prueba('This week: sin porcentajes', /Dec 7 – 12/.test(t2) && /so far/.test(t2) && !caja.querySelector('.mk-duo'), t2);
  }

  grupo('una locación sin MarginEdge ni Toast');
  {
    const w = await pantalla({ sinDatos: true, reportes: [] });
    const h = await abrirCosts(w);
    const t = h.textContent.replace(/\s+/g, ' ');
    prueba('no inventa una semana para revisar', !h.querySelector('[data-rev]') && /No weeks yet/.test(t), t);
    prueba('y dice que el Cost Report a mano sigue', /Cost Report on a computer/.test(t));
  }

  grupo('el teclado de botellas no cambia');
  {
    const w = await pantalla();
    w.BarStockNumPad.abrir({ titulo: 'Tito', guardar: async () => ({ ok: true }) });
    const hoja = w.document.getElementById('mSheet');
    for (const k of ['1', '2', '3', '4', '.', '5', '5']) hoja.querySelector('[data-k="' + k + '"]').click();
    prueba('tres cifras y un decimal, como siempre', hoja.querySelector('.m-kp-n').textContent === '123.5', hoja.querySelector('.m-kp-n').textContent);
  }

  grupo('el Home tiene su sitio y los archivos cargan');
  {
    const home = leer('src/mobile-home.js'), idx = leer('index.html');
    prueba('Costs junto a Toast, TripleSeat y MarginEdge', /costs: \['Costs', '#mhCosts'\]/.test(home) && /<div id="mhCosts" hidden><\/div>/.test(home));
    prueba('su tarjeta se conserva entre repintados', /'mhMe', 'mhCosts'\]/.test(home));
    const pos = (f) => idx.indexOf('src/' + f);
    prueba('index carga cost-autofill y mobile-costs antes de mobile-home y mobile-tabs',
      pos('cost-autofill.js') > 0 && pos('mobile-costs.js') > pos('cost-autofill.js') && pos('mobile-costs.js') < pos('mobile-home.js') && pos('mobile-costs.js') < pos('mobile-tabs.js'));
    const caf = leer('src/cost-autofill.js');
    prueba('cost-autofill no escribe nada', !/method:\s*'(POST|PATCH|DELETE)'/.test(caf) && !/saveReport\(/.test(caf));
    prueba('Realtime no se toca', !/realtime|channel\(/i.test(caf + leer('src/mobile-costs.js')));
  }

  console.log('\n' + (mal ? mal + ' MAL de ' + (ok + mal) : 'todo bien   ·   ' + ok + ' comprobaciones'));
  process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
