#!/usr/bin/env node
/*
 * ── Arreglar una línea de factura desde la orden (Axel, 2026-12-20) ──
 *
 * Lámina "Fix an invoice line from the order", A, en teléfono y
 * escritorio ("A, en los dos"). En CT-0252 la factura de Fine Wine trae
 * 2 Casamigos Blanco, pero MarginEdge usa el mismo producto para el
 * Reposado de una factura PLCB, enlazado al Reposado: no cuadraba, y
 * arreglarlo pedía irse a Invoices a buscar la factura.
 *
 * Lo que no puede volver a pasar:
 *
 *   1. La botella de UNA línea (invoice_line_links, 062) gana sobre la
 *      del producto sólo en esa línea, en el reparto de order-receipts y
 *      en el automático; sin la tabla, todo como antes.
 *   2. En Sent, cada línea del bloque ámbar trae Fix: sugiere la botella
 *      que le falta a la orden, "Only this line" va por defecto y Save
 *      guarda esa línea sola (on_conflict de la 062). Releído, la línea
 *      ya cuenta para la orden y el bloque deja de estar en ámbar.
 *   3. "Every invoice with this MarginEdge product" dice qué otras
 *      facturas cambiarían y enlaza el producto como el lápiz de Invoices.
 *   4. En el escritorio, Fix va en su columna de la tabla.
 *   5. Invoices dice que esa línea es "only on this invoice", y su Unlink
 *      suelta sólo esa línea, sin tocar el producto.
 *   6. La 062 existe, con RLS, y no entra en Realtime.
 *
 *   node tools/test-arreglar-linea.js
 */

const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

try { require.resolve('jsdom'); }
catch (e) {
  console.error('\nFalta jsdom. Una vez:\n\n  npm install\n\nY despues:  npm test\n');
  process.exit(2);
}
const { JSDOM } = require('jsdom');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);
const esperar = ms => new Promise(r => setTimeout(r, ms));

const CICLO = '2026-12-14T23:00:00.000Z';
const FW = 'Fine Wine & Good Spirits', PL = 'Pennsylvania Liquor Control Board (PLCB)';

const ORDENES = [
  { id: 'o3', app_order_id: 'a3', vendor: 'LOOP', po_number: 'CT-0252', created_at: '2026-12-18T15:00:00.000Z', subtotal: 146, status: 'sent' },
  { id: 'o2', app_order_id: 'a2', vendor: 'SOUTHERN', po_number: 'CT-0247', created_at: '2026-12-15T15:00:00.000Z', subtotal: 55, status: 'sent' }
];
const LINEAS = [
  { vendor_order_id: 'o3', item_name: 'Jameson', quantity: 2, unit_price: 30 },
  { vendor_order_id: 'o3', item_name: 'Casamigos Tequila Blanco', quantity: 2, unit_price: 43 },
  { vendor_order_id: 'o2', item_name: 'Casamigos Tequila Reposado', quantity: 1, unit_price: 55 }
];
const F = (o) => Object.assign({ line_no: 1, status: 'CLOSED', quantity: 1, unit_price: 10 }, o, { line_price: (o.quantity || 1) * (o.unit_price || 10) });
const FACTURAS = [
  F({ order_id: 'F6', invoice_number: '190458221', invoice_date: '2026-12-18', vendor_name: FW, product_id: 'p-jam', vendor_item_name: 'Jameson Irish Whiskey', quantity: 2, unit_price: 30 }),
  F({ order_id: 'F6', line_no: 2, invoice_number: '190458221', invoice_date: '2026-12-18', vendor_name: FW, product_id: 'p-casa', vendor_item_name: 'Casamigos Tequila Blanco', quantity: 2, unit_price: 43 }),
  F({ order_id: 'F7', invoice_number: '2749229', invoice_date: '2026-12-15', vendor_name: PL, product_id: 'p-casa', vendor_item_name: 'Casamigos Reposado Tequila 80 Proof', quantity: 1, unit_price: 55 })
];
const ENLACES = [
  { product_id: 'p-jam', item_name: 'Jameson' },
  { product_id: 'p-casa', item_name: 'Casamigos Tequila Reposado' }
];
const LINKS = [
  { order_id: 'F6', vendor_order_id: 'o3', origen: 'manual' },
  { order_id: 'F7', vendor_order_id: 'o2', origen: 'manual' }
];
const MASTER = ['Jameson', 'Casamigos Tequila Blanco', 'Casamigos Tequila Reposado']
  .map(item => ({ item, category: 'Tequila', vendor: 'LOOP', onHand: 2, value: 40 }));

function entorno(o) {
  o = o || {};
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/' });
  const w = dom.window;
  global.window = w; global.document = w.document;
  w.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://db.test', SUPABASE_KEY: 'k' };
  w.state = { master: MASTER.map(r => Object.assign({}, r)), orderHistory: [] };
  w.scrollTo = () => {};
  w.__toast = [];
  w.BarStockToast = { show(t) { w.__toast.push(t); } };
  w.BarStockParIntelligence = { fetchLocationId: async () => 'loc-1' };
  w.BarStockCycle = { startedAt: () => new Date(CICLO), load: async () => {} };
  w.BarStockWeeklyCycle = { fechaInicioLocal: () => '2026-12-14' };
  w.BarStockMobile = Object.assign({ register() {}, ir() {}, refrescarBadges() {}, alVolver: () => false }, require('./lib-cabecera'));
  w.BarStockVendorLogo = { html: () => '<span class="m-vlogo"></span>' };
  w.__asignados = [];
  w.BarStockMarginEdgeUnclaimed = {
    asignar: async (pid, r) => { w.__asignados.push({ pid, item: r.item }); },
    desenlazar: async (pid) => { w.__asignados.push({ pid, item: '' }); }
  };

  // La tabla 062 de mentira: lo que se escribe se lee después. Sin
  // `o.sinTabla`, existe.
  const porLinea = (o.lineas || []).map(x => Object.assign({}, x));
  w.__porLinea = porLinea;
  w.__posts = []; w.__deletes = [];
  const pag = (filas, u) => ({ ok: true, headers: { get: () => '0-0/' + filas.length },
    json: async () => (/offset=([1-9]\d*)/.test(String(u)) ? [] : filas), text: async () => '' });
  const f = async (url, init) => {
    const u = decodeURIComponent(String(url));
    const m = init && init.method;
    if (/invoice_line_links/.test(u) && o.sinTabla) {
      return { ok: false, status: 404, json: async () => ({}), text: async () => 'relation "invoice_line_links" does not exist' };
    }
    if (m === 'POST') {
      const cuerpo = JSON.parse(init.body);
      w.__posts.push({ u, cuerpo, prefer: (init.headers || {}).Prefer });
      if (/invoice_line_links/.test(u)) {
        for (const r of [].concat(cuerpo)) {
          const i = porLinea.findIndex(x => x.order_id === r.order_id && x.product_id === r.product_id);
          if (i >= 0) porLinea[i] = Object.assign({}, r); else porLinea.push(Object.assign({}, r));
        }
      }
      return { ok: true, json: async () => [], text: async () => '' };
    }
    if (m === 'DELETE') {
      w.__deletes.push(u);
      const oid = (u.match(/order_id=eq\.([^&]+)/) || [])[1], pid = (u.match(/product_id=eq\.([^&]+)/) || [])[1];
      const i = porLinea.findIndex(x => x.order_id === oid && x.product_id === pid);
      if (i >= 0) porLinea.splice(i, 1);
      return { ok: true, json: async () => [], text: async () => '' };
    }
    if (/invoice_line_links/.test(u)) return { ok: true, json: async () => porLinea.map(x => Object.assign({}, x)), text: async () => '' };
    if (/invoice_order_links/.test(u)) return pag(LINKS, u);
    if (/vendor_order_items/.test(u)) return pag(LINEAS, u);
    if (/vendor_orders/.test(u)) return pag(ORDENES, u);
    if (/marginedge_invoice_lines/.test(u)) return pag(/invoice_date=lt\./.test(u) ? [] : FACTURAS.map(x => Object.assign({}, x)), u);
    if (/marginedge_links/.test(u)) return pag(ENLACES, u);
    return pag([], u);
  };
  w.fetch = f; global.fetch = f;

  if (!o.sinModulo) new Function(leer('src/invoice-line-links.js'))();
  new Function(leer('src/order-receipts.js'))();
  new Function(leer('src/invoice-order-auto.js'))();
  w.BarStockInvoiceOrderAuto.escribir = async () => [];
  new Function(leer('src/mobile-history.js'))();
  new Function(leer('src/mobile-invoices.js'))();
  return w;
}

function host(w) {
  const h = w.document.createElement('div');
  h.className = 'm-screen on';
  w.document.body.appendChild(h);
  return h;
}
const txt = (el) => (el ? el.textContent : '').replace(/\s+/g, ' ').trim();
function fila(h, po) {
  return [...h.querySelectorAll('.m-hcard')].find(c => (txt(c.querySelector('.m-hcard-m')) || '').includes(po));
}

(async () => {

grupo('1. La botella de una línea gana sólo en esa línea');
{
  const w = entorno({ lineas: [{ order_id: 'F6', product_id: 'p-casa', item_name: 'Casamigos Tequila Blanco' }] });
  const LL = w.BarStockInvoiceLineLinks;
  prueba('el módulo existe', !!LL && typeof LL.leer === 'function' && typeof LL.guardar === 'function' && typeof LL.borrar === 'function');
  const m = await LL.leer({ url: 'https://db.test', key: 'k', locId: 'loc-1' });
  prueba('lee la tabla como clave factura|producto', m.get(LL.clave('F6', 'p-casa')) === 'Casamigos Tequila Blanco', JSON.stringify([...m]));
  const RC = w.BarStockOrderReceipts;
  const d = await RC.leer({ url: 'https://db.test', key: 'k', locId: 'loc-1' });
  const rec = RC.recibosDe(d.facturas, d.enlaces, new Map(), []);
  const deF6 = rec.find(r => r.factId === 'F6' && r.fila.product_id === 'p-casa');
  const deF7 = rec.find(r => r.factId === 'F7');
  prueba('la de Fine Wine cuenta como Blanco', deF6 && deF6.item === 'Casamigos Tequila Blanco', deF6 && deF6.item);
  prueba('la de PLCB, con el mismo producto, sigue como Reposado', deF7 && deF7.item === 'Casamigos Tequila Reposado', deF7 && deF7.item);
  const A = w.BarStockInvoiceOrderAuto;
  const g = A.agruparFacturas(d.facturas, d.enlaces);
  prueba('el automático también la ve como Blanco', [...g.get('F6').items].some(x => /blanco/i.test(x)), JSON.stringify([...g.get('F6').items]));

  const w2 = entorno({ sinTabla: true });
  const d2 = await w2.BarStockOrderReceipts.leer({ url: 'https://db.test', key: 'k', locId: 'loc-1' });
  const r2 = w2.BarStockOrderReceipts.recibosDe(d2.facturas, d2.enlaces, new Map(), []);
  prueba('sin la tabla, todo como antes (Reposado)', r2.filter(r => r.fila.product_id === 'p-casa').every(r => r.item === 'Casamigos Tequila Reposado'));
  prueba('y order-receipts sigue sin escribir', !/method:\s*'(POST|DELETE)'/.test(leer('src/order-receipts.js')));
}

grupo('2. Sent en el teléfono: Fix, la sugerida y "Only this line"');
{
  const w = entorno();
  const h = host(w);
  await w.BarStockMobileHistory.montar(h);
  fila(h, 'CT-0252').click();
  await esperar(20);
  let blk = h.querySelector('.m-enl-blk');
  prueba('el bloque está en ámbar', !!blk && blk.classList.contains('m-enl-mal'), blk && blk.className);
  const fix = h.querySelector('[data-fix]');
  prueba('la línea trae Fix', !!fix && /Fix/.test(txt(fix)));
  fix.click();
  await esperar(10);
  const ed = h.querySelector('.m-enl-ed');
  prueba('abre el editor debajo', !!ed);
  const sug = h.querySelector('[data-fixsug]');
  prueba('sugiere la botella que le falta a la orden', sug && /Casamigos Tequila Blanco/.test(txt(sug)) && /2 ordered, 0 received/.test(txt(sug)), txt(sug));
  const ops = [...h.querySelectorAll('[data-fixscope]')];
  prueba('"Only this line" va marcado por defecto', ops.length === 2 && ops[0].classList.contains('on') && !ops[1].classList.contains('on') && /Only this line on Fine Wine #190458221/.test(txt(ops[0])), ops.map(txt).join(' | '));
  prueba('"Every invoice" dice qué otra factura cambiaría', /Also changes PLCB #2749229 · Casamigos Reposado Tequila 80 Proof ×1/.test(txt(ops[1])), txt(ops[1]));
  const okb = h.querySelector('[data-fixok]');
  prueba('Save no se puede sin elegir botella', okb && okb.disabled);
  sug.click();
  await esperar(10);
  prueba('elegida, se marca', h.querySelector('[data-fixsug]').classList.contains('on'));
  h.querySelector('[data-fixok]').click();
  await esperar(80);
  const post = w.__posts.find(p => /invoice_line_links/.test(p.u));
  prueba('guarda esa línea sola, con el unique de la 062', !!post && /on_conflict=location_id,order_id,product_id/.test(post.u) &&
    JSON.stringify(post.cuerpo) === JSON.stringify([{ location_id: 'loc-1', order_id: 'F6', product_id: 'p-casa', item_name: 'Casamigos Tequila Blanco' }]),
    post && JSON.stringify(post));
  prueba('no toca el producto', w.__asignados.length === 0, JSON.stringify(w.__asignados));
  blk = h.querySelector('.m-enl-blk');
  prueba('releída, la orden cuadra: el bloque deja el ámbar', !!blk && !blk.classList.contains('m-enl-mal'), blk && txt(blk));
  prueba('y lo dice', w.__toast.some(t => /This line counts as Casamigos Tequila Blanco/.test(t)), JSON.stringify(w.__toast));
  const c = fila(h, 'CT-0247');
  prueba('la orden de la PLCB no cambia', !c || !/not on this order/.test(txt(c.querySelector('.m-hfr'))), c && txt(c));
}

grupo('3. "Every invoice with this MarginEdge product"');
{
  const w = entorno();
  const h = host(w);
  await w.BarStockMobileHistory.montar(h);
  fila(h, 'CT-0252').click();
  await esperar(20);
  h.querySelector('[data-fix]').click(); await esperar(10);
  h.querySelector('[data-fixsug]').click(); await esperar(10);
  h.querySelector('[data-fixscope="1"]').click(); await esperar(10);
  prueba('se marca la segunda', h.querySelector('[data-fixscope="1"]').classList.contains('on'));
  h.querySelector('[data-fixok]').click();
  await esperar(80);
  prueba('enlaza el producto entero, como el lápiz de Invoices', JSON.stringify(w.__asignados) === JSON.stringify([{ pid: 'p-casa', item: 'Casamigos Tequila Blanco' }]), JSON.stringify(w.__asignados));
  prueba('y no escribe la línea sola', !w.__posts.some(p => /invoice_line_links/.test(p.u)));
}

grupo('4. Sin la tabla: lo dice, no se rompe');
{
  const w = entorno({ sinTabla: true });
  const h = host(w);
  await w.BarStockMobileHistory.montar(h);
  fila(h, 'CT-0252').click();
  await esperar(20);
  h.querySelector('[data-fix]').click(); await esperar(10);
  h.querySelector('[data-fixsug]').click(); await esperar(10);
  h.querySelector('[data-fixok]').click();
  await esperar(60);
  const err = h.querySelector('.m-enl-ed-err');
  prueba('dice que falta la tabla (062)', err && /not set up yet \(migration 062\)/.test(txt(err)), txt(err));
  prueba('el editor sigue abierto con lo elegido', !!h.querySelector('.m-enl-ed') && h.querySelector('[data-fixsug]').classList.contains('on'));
}

grupo('5. En el escritorio: Fix en su columna');
{
  const w = entorno();
  const lista = w.document.createElement('div'), detalle = w.document.createElement('div');
  w.document.body.append(lista, detalle);
  const MH = w.BarStockMobileHistory;
  prueba('hay modo escritorio', typeof MH.abrirEscritorio === 'function');
  await MH.abrirEscritorio({ lista, detalle });
  await esperar(40);
  const c = fila(lista, 'CT-0252');
  if (c) { c.click(); await esperar(20); }
  const tab = detalle.querySelector('.m-enl-tab');
  prueba('la tabla de la opción A', !!tab, txt(detalle).slice(0, 200));
  const r = tab && tab.querySelector('.m-enl-tab-r');
  prueba('Fix en la última columna', !!(r && r.querySelector('.f [data-fix]')));
  prueba('la cabecera tiene su columna vacía', tab && tab.querySelectorAll('.m-enl-tab-c span').length === 4);
  r.querySelector('[data-fix]').click(); await esperar(10);
  prueba('el editor va dentro de la tabla, bajo la fila', !!detalle.querySelector('.m-enl-tab > .m-enl-ed'));
}

grupo('6. Invoices: "only on this invoice", y Unlink suelta sólo esa línea');
{
  const w = entorno({ lineas: [{ order_id: 'F6', product_id: 'p-casa', item_name: 'Casamigos Tequila Blanco' }] });
  const h = host(w);
  const MI = w.BarStockMobileInvoices;
  await MI.montar(h);
  await esperar(30);
  const card = [...h.querySelectorAll('[data-f], .m-hcard')].find(x => /190458221/.test(txt(x)));
  if (card) { card.click(); await esperar(20); }
  const linea = [...h.querySelectorAll('.m-iln')].find(x => /Casamigos Tequila Blanco/.test(txt(x.querySelector('.n'))));
  prueba('la línea dice su botella y que es sólo de esta factura', linea && /→ Casamigos Tequila Blanco · only on this invoice/.test(txt(linea)), linea && txt(linea));
  const chg = linea && linea.querySelector('[data-chg]');
  if (chg) { chg.click(); await esperar(10); }
  const un = h.querySelector('[data-unlink]');
  prueba('Unlink está', !!un);
  if (un) { un.click(); await esperar(60); }
  prueba('borra sólo la fila de esa línea', w.__deletes.length === 1 && /invoice_line_links/.test(w.__deletes[0]) && /order_id=eq\.F6/.test(w.__deletes[0]) && /product_id=eq\.p-casa/.test(w.__deletes[0]), JSON.stringify(w.__deletes));
  prueba('sin tocar el producto', w.__asignados.length === 0, JSON.stringify(w.__asignados));
  const l2 = [...h.querySelectorAll('.m-iln')].find(x => /Casamigos Tequila Blanco/.test(txt(x.querySelector('.n'))));
  prueba('y vuelve a contar como diga el producto', l2 && /→ Casamigos Tequila Reposado/.test(txt(l2)) && !/only on this invoice/.test(txt(l2)), l2 && txt(l2));
}

grupo('7. La 062');
{
  const sql = leer('database/migrations/062_invoice_line_links.sql');
  prueba('crea la tabla con su clave', /create table if not exists public\.invoice_line_links/.test(sql) && /primary key \(location_id, order_id, product_id\)/.test(sql));
  prueba('con RLS', /enable row level security/.test(sql));
  prueba('fuera de Realtime', !/supabase_realtime/.test(sql));
  prueba('el index carga el módulo', /src\/invoice-line-links\.js\?v=/.test(leer('index.html')));
}

console.log('\n' + ok + ' ok, ' + mal + ' mal');
process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
