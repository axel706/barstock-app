#!/usr/bin/env node
/*
 * ── Qué factura va con qué orden, a la vista (Axel, 2026-12-18) ─────
 *
 * Lámina "Sent & Invoices · links at a glance", aprobada tal cual
 * ("Ok constrúyelo"): en cada fila de Sent y de Invoices, sin abrir
 * nada, a qué factura u orden está ligada; y una orden puede tener
 * varias facturas.
 *
 * Lo que no puede volver a pasar:
 *
 *   1. Una orden con dos facturas enseña las dos, cada una con lo que
 *      es: la enlazada (a mano o por el automático), la del reparto por
 *      producto (punteada) y la orden sin ninguna ("No invoice yet").
 *   2. El bloque "Invoices on this order" dice quién la enlazó, y su
 *      Unlink guarda "ninguna" (SIN_ORDEN), no borra la fila.
 *   3. "Add invoices" liga VARIAS de una vez, una fila por factura, con
 *      el unique de la 022 (on_conflict) y como 'manual'; no ofrece las
 *      que ya son de esa orden.
 *   4. Invoices dice lo mismo que Sent: enlazada, "Kept off orders",
 *      por producto y "No order".
 *   5. "Link to an order" dice cuántas facturas tiene cada orden.
 *
 *   node tools/test-enlaces-a-la-vista.js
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

const ORDENES = [
  { id: 'o3', app_order_id: 'a3', vendor: 'LOOP', po_number: 'CT-0252', created_at: '2026-12-18T15:00:00.000Z', subtotal: 60, status: 'sent' },
  { id: 'o2', app_order_id: 'a2', vendor: 'WINE MERCHANT', po_number: 'CT-0245', created_at: '2026-12-15T15:00:00.000Z', subtotal: 120, status: 'sent' },
  { id: 'o1', app_order_id: 'a1', vendor: 'LOOP', po_number: 'CT-0244', created_at: '2026-12-15T14:00:00.000Z', subtotal: 180, status: 'sent' }
];
const LINEAS = [
  { vendor_order_id: 'o1', item_name: 'Tito’s Vodka', quantity: 6, unit_price: 20 },
  { vendor_order_id: 'o1', item_name: 'Casa Noble Blanco', quantity: 2, unit_price: 30 },
  { vendor_order_id: 'o2', item_name: 'Nino Ardevi Prosecco', quantity: 12, unit_price: 10 },
  { vendor_order_id: 'o3', item_name: 'Jameson', quantity: 2, unit_price: 30 }
];
const FW = 'Fine Wine & Good Spirits', PL = 'Pennsylvania Liquor Control Board (PLCB)';
const F = (o) => Object.assign({ line_no: 1, status: 'CLOSED', quantity: 1, unit_price: 10 }, o, { line_price: (o.quantity || 1) * (o.unit_price || 10) });
const FACTURAS = [
  F({ order_id: 'F1', invoice_number: '111', invoice_date: '2026-12-15', vendor_name: FW, product_id: 'p-tito', vendor_item_name: 'Titos', quantity: 6, unit_price: 20 }),
  F({ order_id: 'F1', line_no: 2, invoice_number: '111', invoice_date: '2026-12-15', vendor_name: FW, product_id: 'p-casa', vendor_item_name: 'Casa Noble', quantity: 2, unit_price: 30 }),
  F({ order_id: 'F2', invoice_number: '222', invoice_date: '2026-12-16', vendor_name: FW, product_id: 'p-casa', vendor_item_name: 'Casa Noble', quantity: 1, unit_price: 30 }),
  F({ order_id: 'F3', invoice_number: '333', invoice_date: '2026-12-16', vendor_name: PL, product_id: 'p-pros', vendor_item_name: 'Prosecco', quantity: 12, unit_price: 10 }),
  F({ order_id: 'F4', invoice_number: '444', invoice_date: '2026-12-17', vendor_name: PL, product_id: 'p-pros', vendor_item_name: 'Prosecco', quantity: 12, unit_price: 10 }),
  F({ order_id: 'F5', invoice_number: '555', invoice_date: '2026-12-17', vendor_name: PL, product_id: 'p-kap', vendor_item_name: 'Kapali', quantity: 4, unit_price: 9 })
];
const ENLACES = [
  { product_id: 'p-tito', item_name: 'Tito’s Vodka' },
  { product_id: 'p-casa', item_name: 'Casa Noble Blanco' },
  { product_id: 'p-pros', item_name: 'Nino Ardevi Prosecco' },
  { product_id: 'p-kap', item_name: 'Kapali Coffee' }
];
// F1 a mano a CT-0244, F2 por el automático a CT-0244, F4 con Unlink.
// F3 sin enlace: el reparto se la da a CT-0245 por producto. F5, nada.
const LINKS0 = [
  { order_id: 'F1', vendor_order_id: 'o1', origen: 'manual' },
  { order_id: 'F2', vendor_order_id: 'o1', origen: 'auto' },
  { order_id: 'F4', vendor_order_id: 'none', origen: 'manual' }
];

function entorno() {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/' });
  const w = dom.window;
  global.window = w; global.document = w.document;
  w.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://db.test', SUPABASE_KEY: 'k' };
  w.state = { master: [], orderHistory: [] };
  w.scrollTo = () => {};
  w.__toast = [];
  w.BarStockToast = { show(t) { w.__toast.push(t); } };
  w.BarStockParIntelligence = { fetchLocationId: async () => 'loc-1' };
  w.BarStockCycle = { startedAt: () => new Date(CICLO), load: async () => {} };
  w.BarStockWeeklyCycle = { fechaInicioLocal: () => '2026-12-14' };
  w.BarStockMobile = Object.assign({ register() {}, ir() {}, refrescarBadges() {}, alVolver: () => false }, require('./lib-cabecera'));
  w.BarStockVendorLogo = { html: () => '<span class="m-vlogo"></span>' };

  // La tabla de enlaces de mentira: lo que se escribe se lee después.
  const links = LINKS0.map(l => Object.assign({}, l));
  w.__links = links;
  w.__posts = [];
  const pag = (filas, u) => ({ ok: true, headers: { get: () => '0-0/' + filas.length },
    json: async () => (/offset=([1-9]\d*)/.test(String(u)) ? [] : filas), text: async () => '' });
  const f = async (url, init) => {
    const u = String(url);
    if (init && init.method === 'POST') {
      const cuerpo = JSON.parse(init.body);
      w.__posts.push({ u, cuerpo, prefer: (init.headers || {}).Prefer });
      if (/invoice_order_links/.test(u)) {
        for (const r of [].concat(cuerpo)) {
          const i = links.findIndex(l => l.order_id === r.order_id);
          if (i >= 0) links[i] = Object.assign({}, links[i], r); else links.push(Object.assign({}, r));
        }
      }
      return { ok: true, json: async () => [], text: async () => '' };
    }
    if (/invoice_order_links/.test(u)) return pag(links.map(l => Object.assign({}, l)), u);
    if (/vendor_order_items/.test(u)) return pag(LINEAS, u);
    if (/vendor_orders/.test(u)) return pag(ORDENES, u);
    if (/marginedge_invoice_lines/.test(u)) return pag(/invoice_date=lt\./.test(u) ? [] : FACTURAS, u);
    if (/marginedge_links/.test(u)) return pag(ENLACES, u);
    return pag([], u);
  };
  w.fetch = f; global.fetch = f;

  new Function(leer('src/order-receipts.js'))();
  new Function(leer('src/invoice-order-auto.js'))();
  // El automático no escribe en esta prueba: lo que se mira es lo que se
  // ENSEÑA de los enlaces que hay (sus reglas tienen test-enlace-auto).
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
const chips = (c, clase) => [...(c ? c.querySelectorAll('.m-enl' + (clase ? '.m-enl-' + clase : '')) : [])].map(txt);

(async () => {

grupo('0. El cálculo, en un solo sitio (order-receipts.facturasPorOrden)');
{
  const w = entorno();
  const RC = w.BarStockOrderReceipts;
  prueba('existe', typeof RC.facturasPorOrden === 'function');
  prueba('y order-receipts sigue sin escribir (lo usa el LIVE): los enlaces a mano, junto al automático',
    typeof w.BarStockInvoiceOrderAuto.guardarAMano === 'function' && !/method:\s*'POST'/.test(leer('src/order-receipts.js')));
  prueba('el proveedor corto: PLCB y Fine Wine', RC.proveedorCorto(PL) === 'PLCB' && RC.proveedorCorto(FW) === 'Fine Wine',
    RC.proveedorCorto(PL) + ' / ' + RC.proveedorCorto(FW));
}

grupo('1. Sent: una etiqueta por factura en cada fila');
{
  const w = entorno();
  const h = host(w);
  await w.BarStockMobileHistory.montar(h);
  const a = fila(h, 'CT-0244'), b = fila(h, 'CT-0245'), c = fila(h, 'CT-0252');
  prueba('las tres órdenes se pintan', !!a && !!b && !!c);
  // Desde el 2026-12-19 (lámina "Sent · does the invoice match the
  // order", B): en el teléfono la etiqueta va a la derecha, bajo el total
  // de la factura, con su número; varias, "N invoices".
  prueba('CT-0244 dice que tiene DOS facturas', chips(a, 'gris')[0] === '2 invoices', JSON.stringify(chips(a)));
  prueba('con el total del papel arriba', txt(a.querySelector('.m-hcard-a')) === '$210', txt(a.querySelector('.m-hcard-a')));
  prueba('la del reparto por producto lleva su número', chips(b, 'gris')[0] === 'PLCB #333', JSON.stringify(chips(b)));
  prueba('la orden sin ninguna dice "No invoice yet"', chips(c, 'gris')[0] === 'No invoice yet', JSON.stringify(chips(c)));
  // Todas las tarjetas con las mismas piezas: el mismo alto (Axel,
  // 2026-12-19: "el tamaño de las listas debe ser uniforme").
  const piezas = (x) => ['.m-hcard-v', '.m-hcard-m', '.m-hcard-a', '.m-hcard-q', '.m-enl', '.m-hfr'].every(q => x && x.querySelectorAll(q).length === 1);
  prueba('las tres tarjetas llevan las mismas piezas, una de cada', [a, b, c].every(piezas));
  prueba('la franja dice lo que de sus facturas no es de la orden', /\$30 not on this order/.test(txt(a.querySelector('.m-hfr'))) && a.querySelector('.m-hfr').classList.contains('m-hfr-corto'), txt(a.querySelector('.m-hfr')));
  prueba('sin factura: "ordered" con lo pedido', txt(c.querySelector('.m-hcard-q')) === 'ordered', txt(c.querySelector('.m-hcard-q')));
  prueba('la línea de la fecha no cambia (la leen otras pruebas)', !/Fine Wine/.test(txt(a.querySelector('.m-hcard-m'))), txt(a.querySelector('.m-hcard-m')));
}

grupo('2. "Invoices on this order", Unlink y "Add invoices"');
{
  const w = entorno();
  const h = host(w);
  await w.BarStockMobileHistory.montar(h);
  fila(h, 'CT-0244').click();
  const blk = h.querySelector('.m-enl-blk');
  prueba('el bloque está, en verde', !!blk && blk.classList.contains('on'));
  const filas_ = blk ? [...blk.querySelectorAll('.m-enl-inv')].map(txt) : [];
  prueba('una fila por factura', filas_.length === 2, JSON.stringify(filas_));
  prueba('dice quién la enlazó', filas_.some(t => /#111.*linked by you/.test(t)) && filas_.some(t => /#222.*linked by the app/.test(t)), JSON.stringify(filas_));
  // Lo de la factura que no es de la orden, línea por línea (2026-12-19).
  prueba('y lo que de las facturas no es de la orden', /Invoices \$210 · on this order \$180/.test(txt(blk)) && /On the invoice, not on this order/.test(txt(blk)) && /Casa Noble ×1.*\$30/.test(txt(blk)), txt(blk));

  // Unlink de F2: guarda "ninguna", como el Unlink de Invoices.
  blk.querySelector('[data-unl="F2"]').click();
  await esperar(30);
  const p = w.__posts.pop();
  prueba('Unlink escribe en invoice_order_links con el unique de la 022', !!p && /invoice_order_links\?on_conflict=location_id,order_id/.test(p.u), p && p.u);
  prueba('guarda "ninguna" (SIN_ORDEN), no borra la fila', !!p && p.cuerpo.length === 1 && p.cuerpo[0].order_id === 'F2' && p.cuerpo[0].vendor_order_id === 'none', JSON.stringify(p && p.cuerpo));
  prueba('como decisión de una persona', !!p && p.cuerpo[0].origen === 'manual' && /merge-duplicates/.test(p.prefer));
  prueba('relee y la orden se queda abierta con una', h.querySelectorAll('.m-enl-blk .m-enl-inv').length === 1, txt(h.querySelector('.m-enl-blk')));

  h.querySelector('#mhAddInv').click();
  const picks = [...h.querySelectorAll('[data-pick]')].map(b => b.dataset.pick);
  prueba('"Add invoices" no ofrece la que ya es de la orden', !picks.includes('F1'), picks.join(','));
  prueba('y sí las demás con botella', ['F2', 'F3', 'F4', 'F5'].every(x => picks.includes(x)), picks.join(','));
  const labs = [...h.querySelectorAll('.m-lab')].map(txt);
  prueba('arriba las que no son de ninguna, abajo las de otra orden', labs[0] === 'Not on an order' && /On another order/.test(labs[1] || ''), JSON.stringify(labs));
  const f3 = h.querySelector('[data-pick="F3"]');
  prueba('la de otra orden dice cuál', /By product · CT-0245/.test(txt(f3)), txt(f3));
  const ir = h.querySelector('#mhLink');
  prueba('sin marcar, el botón no hace nada', ir && ir.disabled, ir && ir.textContent);
  h.querySelector('[data-pick="F4"]').click();
  h.querySelector('[data-pick="F5"]').click();
  prueba('marcar dos lo dice en el botón', ir.textContent === 'Link 2 invoices to CT-0244' && !ir.disabled, ir.textContent);
  ir.click();
  await esperar(30);
  const q = w.__posts.pop();
  prueba('una sola escritura con las dos', !!q && q.cuerpo.length === 2, JSON.stringify(q && q.cuerpo));
  prueba('las dos a CT-0244, como texto', !!q && q.cuerpo.every(r => r.vendor_order_id === 'o1' && typeof r.vendor_order_id === 'string'), JSON.stringify(q && q.cuerpo));
  prueba('con el unique de la 022 y como manual', !!q && /on_conflict=location_id,order_id/.test(q.u) && q.cuerpo.every(r => r.origen === 'manual'));
  prueba('vuelve a la orden, ahora con tres', !h.querySelector('#mhLink') && h.querySelectorAll('.m-enl-blk .m-enl-inv').length === 3, txt(h.querySelector('.m-enl-blk')));
  prueba('y lo dice', /Linked 2 invoices to CT-0244/.test(w.__toast.join('|')), w.__toast.join('|'));
  prueba('atrás desde "Add invoices" vuelve a la orden, no a la lista',
    /if \(_anadir\) \{ _anadir = null; pintar\(host\); return; \}/.test(leer('src/mobile-history.js')));
}

grupo('2b. "Add invoices" en el escritorio: cabecera y pie fijo (lámina B)');
{
  const w = entorno();
  const lista = w.document.createElement('div'), detalle = w.document.createElement('div');
  w.document.body.append(lista, detalle);
  const MH = w.BarStockMobileHistory;
  await MH.abrirEscritorio({ lista, detalle });
  await esperar(40);
  const c = fila(lista, 'CT-0244');
  if (c) { c.click(); await esperar(20); }
  detalle.querySelector('#mhAddInv').click();
  const cab_ = detalle.querySelector('.m-hdk-cab.m-anad-cab');
  prueba('arriba, como la cabecera de una orden', !!cab_ && txt(cab_.querySelector('.m-hdk-t b')) === 'Add invoices', txt(cab_));
  prueba('atrás redondo en cristal, sin "Back to the order" suelto', !!(cab_ && cab_.querySelector('#mhAnX.dki-cr')) && !detalle.querySelector('.m-atras'));
  prueba('la búsqueda en cristal, dentro de la cabecera', !!(cab_ && cab_.querySelector('label.dki-cr #mhInvQ')));
  prueba('la nota va en la cabecera', /PO CT-0244 · LOOP · tick every invoice that came with it\. The 2 already on it stay\./.test(txt(cab_.querySelector('.m-hdk-t span'))), txt(cab_.querySelector('.m-hdk-t span')));
  prueba('sin la nota suelta del teléfono', !detalle.querySelector('.m-enl-nota'));
  const cards = [...detalle.querySelectorAll('[data-pick]')];
  prueba('tarjetas como las de Sent, todas con las mismas piezas', cards.length > 0 && cards.every(b => b.classList.contains('m-hcard-u') &&
    ['.m-enl-ck', '.m-hcard-v', '.m-hcard-m', '.m-hcard-a', '.m-hcard-q', '.m-enl'].every(q => b.querySelectorAll(q).length === 1)));
  const pie = detalle.querySelector(':scope > .dks-pie.m-anad-pie');
  prueba('el botón va en el pie fijo, no al final de la lista', !!pie && !!pie.querySelector('.m-hacc #mhLink') && !detalle.querySelector('.m-set-save'));
  const ir = pie.querySelector('#mhLink'), clr = pie.querySelector('#mhClr');
  prueba('sin marcar: el pie lo dice y no hace nada', ir.disabled && clr.disabled && /Nothing ticked yet/.test(txt(pie.querySelector('.m-anad-sum'))), txt(pie));
  detalle.querySelector('[data-pick="F4"]').click();
  detalle.querySelector('[data-pick="F5"]').click();
  prueba('marcar dos: cuántas, cuánto y cuáles', /2 ticked/.test(txt(pie)) && /\$156 · PLCB #444, PLCB #555/.test(txt(pie.querySelector('.m-anad-sum span'))), txt(pie.querySelector('.m-anad-sum')));
  prueba('y el botón dice a qué orden', txt(ir) === 'Link to CT-0244' && !ir.disabled && !clr.disabled, txt(ir));
  clr.click();
  prueba('Clear desmarca todo', !detalle.querySelector('[data-pick].sel') && detalle.querySelector('#mhLink').disabled);
  detalle.querySelector('[data-pick="F5"]').click();
  detalle.querySelector('#mhLink').click();
  await esperar(30);
  const q = w.__posts.pop();
  prueba('liga como en el teléfono (manual, unique de la 022)', !!q && q.cuerpo.length === 1 && q.cuerpo[0].order_id === 'F5' && q.cuerpo[0].vendor_order_id === 'o1' && q.cuerpo[0].origen === 'manual', JSON.stringify(q && q.cuerpo));
  prueba('y vuelve a la orden', !detalle.querySelector('.m-anad-pie') && !!detalle.querySelector('.m-enl-blk'));
  const css = leer('styles/desk-orders.css');
  prueba('el pie de Add invoices tiene su estilo', /\.dks-pie\.m-anad-pie \.m-hacc button#mhLink \{/.test(css) && /\.m-anad-busca \{/.test(css));
}

grupo('3. Invoices dice lo mismo que Sent');
{
  const w = entorno();
  const h = host(w);
  await w.BarStockMobileInvoices.montar(h);
  await esperar(60);
  // Desde el 2026-12-19 (lámina B, pantalla 2) la tarjeta del teléfono
  // es como la de Sent: "#número" en la línea de abajo, la orden a la
  // derecha (sin "On") y una franja en palabras.
  const fi = (n) => [...h.querySelectorAll('.m-hcard[data-inv]')].find(c => txt(c.querySelector('.m-hcard-m')).replace(/^#/, '').startsWith(n));
  const fr = (c) => c ? txt(c.querySelector('.m-hfr')) : '';
  prueba('enlazada: a qué orden', chips(fi('111'), 'si')[0] === 'CT-0244 · LOOP', JSON.stringify(chips(fi('111'))));
  prueba('con Unlink: "Kept off orders"', chips(fi('444'), 'fuera')[0] === 'Kept off orders', JSON.stringify(chips(fi('444'))));
  prueba('sin enlace, la del reparto de Sent', chips(fi('333'), 'prod')[0] === 'By product · CT-0245', JSON.stringify(chips(fi('333'))));
  prueba('y sin nada, "No order"', chips(fi('555'), 'nada')[0] === 'No order', JSON.stringify(chips(fi('555'))));
  prueba('la franja: desligada cuenta sola', /Counts on its own/.test(fr(fi('444'))), fr(fi('444')));
  prueba('la franja: sin orden todavía', /Not on an order yet/.test(fr(fi('555'))), fr(fi('555')));
  prueba('la franja de la enlazada dice si cuadra con su orden', /Matches the order|not on this order|without a bottle/.test(fr(fi('111'))), fr(fi('111')));
  prueba('todas las tarjetas de Invoices con las mismas piezas',
    [...h.querySelectorAll('.m-hcard[data-inv]')].every(c => ['.m-hcard-v', '.m-hcard-m', '.m-hcard-a', '.m-hcard-q', '.m-enl', '.m-hfr'].every(q => c.querySelectorAll(q).length === 1)));
}

grupo('4. "Link to an order" dice cuántas tiene cada orden, y que se suma');
{
  const w = entorno();
  const h = host(w);
  await w.BarStockMobileInvoices.montar(h);
  await esperar(60);
  [...h.querySelectorAll('.m-hcard[data-inv]')].find(c => txt(c.querySelector('.m-hcard-m')).replace(/^#/, '').startsWith('555')).click();
  const on = h.querySelector('#miOrdOn');
  prueba('la factura sin orden ofrece "Link to an order"', !!on);
  on.click();
  const ords = [...h.querySelectorAll('[data-ord]')];
  const de = (id) => txt(ords.find(b => b.dataset.ord === id));
  prueba('CT-0244 tiene 2', /CT-0244.*2 invoices/.test(de('o1')), de('o1'));
  prueba('CT-0245, la del reparto', /CT-0245.*1 invoice/.test(de('o2')), de('o2'));
  prueba('CT-0252 ninguna', /CT-0252.*no invoice yet/.test(de('o3')), de('o3'));
  prueba('y avisa que se suma, no que reemplaza', /It joins the invoices the order already has/.test(txt(h)));
  h.querySelector('[data-ord="o1"]').click();
  await esperar(30);
  const p = w.__posts.pop();
  prueba('enlazar desde aquí usa la misma escritura (manual, con el unique)', !!p && /on_conflict=location_id,order_id/.test(p.u) && p.cuerpo[0].order_id === 'F5' && p.cuerpo[0].vendor_order_id === 'o1' && p.cuerpo[0].origen === 'manual', JSON.stringify(p && p.cuerpo));
}

grupo('5. Estilos y carga');
{
  const css = leer('styles/mobile-app.css');
  prueba('las cuatro etiquetas tienen su estilo', ['si', 'prod', 'nada', 'fuera'].every(k => new RegExp('\\.m-enl-' + k + '\\s+\\{').test(css)));
  prueba('"Link N invoices" va fijo donde Done, en cristal', /#mhAcc, #mhLink, #msSave[^)]*\) \{\s*position: fixed/.test(css));
  prueba('sin el permiso de facturas no se liga ni se suelta', /html\.bs-sin-facturas #mScreens :is\(#mhAddInv, \.m-enl-x\)/.test(css));
  const idx = leer('index.html');
  prueba('order-receipts carga antes que Sent e Invoices', idx.indexOf('src/order-receipts.js') < idx.indexOf('src/mobile-history.js') && idx.indexOf('src/mobile-history.js') < idx.indexOf('src/mobile-invoices.js'));
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);

})();
