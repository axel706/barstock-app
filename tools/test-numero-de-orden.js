#!/usr/bin/env node
/**
 * ── La orden sale con su número ──────────────────────────────────────
 *
 * Axel, 2026-12-28: "Las ordenes estan saliendo sin el numero de orden",
 * "Antes si estaba". El número se pedía y se guardaba en la nube, pero no
 * volvía a la orden que Review and send tenía en la mano, y el PDF se hace
 * con ésa. Desde el 30 de octubre todas salían con "PURCHASE ORDER" y
 * debajo nada. Lo que tiene que ser verdad:
 *   1. Guardar una orden le deja puesto el MISMO número que quedó en la
 *      nube, pedido una sola vez; si no se guardó, ninguno.
 *   2. El PDF lo lleva en su pastilla y en el pie, desde el teléfono y el
 *      escritorio, recién colocada o reenviada. Sin número, ni pastilla
 *      vacía ni hueco en el pie.
 *   3. El correo lo lleva en el asunto, y sin número queda como antes.
 *   4. El JPG de una orden mandada lo lleva; el de una sin mandar, no.
 * Con los módulos de verdad, sin red y sin jsdom. Que colocar() mande la
 * misma orden que guardó se prueba en test-orders-screen.js.
 *
 *   node tools/test-numero-de-orden.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const Module = require('module');
const RAIZ = path.join(__dirname, '..');
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
let ok = 0, mal = 0;
const prueba = (q, c, x) => { c ? ok++ : mal++; console.log('  ' + (c ? '✓' : '✗') + ' ' + q + (c || x === undefined ? '' : '\n      → ' + (typeof x === 'string' ? x : JSON.stringify(x)))); };

// Lo justo del navegador para los módulos que guardan, dibujan y mandan.
function app(o) {
  o = o || {};
  const w = { pet: [], escrito: [], pastillas: 0, correos: [], html: '', console: { log() {}, warn() {}, error() {} }, setTimeout, clearTimeout, Promise, URLSearchParams, navigator: { userAgent: 'Mac' } };
  w.window = w;
  const nodo = () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false, toggle() {} }, click() {}, remove() {}, addEventListener() {}, set innerHTML(h) { w.html = h; }, get innerHTML() { return w.html; }, scrollHeight: 10 });
  w.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, createElement: nodo, head: { appendChild() {} }, body: { appendChild() {}, classList: nodo().classList }, documentElement: { classList: nodo().classList } };
  w.addEventListener = () => {};
  w.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; w.sessionStorage = w.localStorage;
  w.matchMedia = () => ({ matches: false, addEventListener() {} });
  w.parseNum = (v) => { const n = Number(v); return isFinite(n) ? n : 0; };
  w.normalizeName = (s) => String(s || '').trim().toUpperCase();
  w.getEffectiveOrder = (r) => r.finalOrder; w.supportsManualFinalOrder = () => true; w.fmt = String;
  w.escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); w.setStatus = () => {}; w.alert = () => {}; w.confirm = () => true;
  w.html2canvas = async () => ({ toDataURL: () => 'data:image/jpeg;base64,AAA' });
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://sb.test', SUPABASE_KEY: 'k', ACCOUNT_ID: 'wjm', LOCATION_NAME: 'The Crown Tavern' };
  w.state = { orderHistory: [], master: [] };
  w.BarStockBrandLogo = { enPdf() {} };
  // Un jsPDF que apunta lo que se escribe.
  const pdf = new Proxy({}, { get: (_, k) => k === 'internal' ? { pageSize: { getWidth: () => 612, getHeight: () => 792 } }
    : k === 'text' ? (t) => { w.escrito.push(String(t)); }
    : k === 'getTextWidth' ? (t) => String(t).length * 5 : k === 'splitTextToSize' ? (t) => [t] : k === 'getNumberOfPages' ? () => 1
    : k === 'roundedRect' ? (x, y, a, h) => { if (h === 14) w.pastillas++; }
    : k === 'output' ? () => 'data:application/pdf;base64,UERG' : () => {} });
  w.jspdf = { jsPDF: function () { return pdf; } };
  w.fetch = async (url, op) => {
    const u = String(url), m = (op && op.method) || 'GET', cuerpo = op && op.body ? JSON.parse(op.body) : null;
    w.pet.push({ u, m, cuerpo });
    const r = (status, b) => ({ ok: status < 400, status, json: async () => b, text: async () => JSON.stringify(b) });
    if (u.includes('/api/send-order')) { w.correos.push(cuerpo); return r(200, { ok: true }); }
    if (u.includes('/locations?')) return r(200, [{ id: 'loc-1', weekly_reset_at: null }]);
    if (u.includes('/rpc/increment_po_counter')) return r(200, 257);
    if (u.includes('/vendor_orders') && m === 'POST') return o.noGuarda ? r(500, { message: 'caida' }) : r(201, [Object.assign({ id: 'uuid-1' }, cuerpo)]);
    return r(m === 'DELETE' ? 204 : 200, []);
  };
  vm.createContext(w);
  for (const f of ['order-math', 'order-export', 'orders-cloud', 'order-history-ui', 'email-order', 'mobile-orders']) vm.runInContext(leer('src/' + f + '.js'), w, { filename: f + '.js' });
  return w;
}
const orden = (vendor) => ({ id: 'ord_1', vendor, items: [{ item: 'Pinot Noir', code: '1', vendor, finalOrder: 6, value: 10 }], totalUnits: 6, subtotal: 60, createdAt: '2026-12-28T16:26:49Z', arrivesAt: null, exportType: 'vendor_jpg', filename: 'x.jpg' });

(async () => {
console.log('1 · guardar deja el número puesto');
{
  const w = app(), o = orden('WINE MERCHANT');
  await w.persistOrderToSupabase(o);
  const g = w.pet.filter(p => p.m === 'POST' && /\/vendor_orders$/.test(p.u));
  prueba('el mismo que quedó en la nube', o.poNumber === 'CT-0257' && g.length === 1 && g[0].cuerpo.po_number === 'CT-0257', { orden: o.poNumber, nube: g.map(x => x.cuerpo.po_number) });
  prueba('se pide uno, no dos', w.pet.filter(p => /increment_po_counter/.test(p.u)).length === 1);
  const x = app({ noGuarda: true }), p = orden('LOOP'); let falla = null;
  try { await x.persistOrderToSupabase(p); } catch (e) { falla = e; }
  prueba('si la orden no se guardó, no lleva ninguno', !!falla && p.poNumber === undefined, p.poNumber);
}

console.log('2 · el PDF, y lo que viaja en el correo');
for (const v of ['WINE MERCHANT', 'LOOP']) {
  const w = app(), o = orden(v);
  await w.persistOrderToSupabase(o);
  w.pet.length = 0;
  await w.BarStockMobileOrders.enviarCorreo(o, ['rep@x.test']);
  prueba(v + ', recién colocada: la pastilla con su número', w.escrito.includes('CT-0257') && w.pastillas === 2, w.escrito);
  prueba('   y el pie, con su número y la página', w.escrito.some(t => /^CT-0257 · .* · Page 1 of 1$/.test(t)));
  prueba('   el correo lo lleva para el asunto', w.correos.length === 1 && w.correos[0].poNumber === 'CT-0257', w.correos[0] && w.correos[0].poNumber);
  prueba('   mandarla no guarda otra ni gasta otro número', !w.pet.some(p => /vendor_orders|increment_po/.test(p.u)));
}
{
  const w = app();
  await w.BarStockMobileOrders.enviarCorreo(Object.assign(orden('SOUTHERN'), { poNumber: 'CT-0254' }), ['rep@x.test']);
  prueba('reenviada desde Sent: el suyo', w.escrito.includes('CT-0254'));
  const x = app();
  await x.BarStockMobileOrders.enviarCorreo(orden('SOUTHERN'), ['rep@x.test']);
  prueba('una orden vieja sin número: ni pastilla vacía ni nada en el pie', x.pastillas === 1 && !x.escrito.some(t => /Page 1 of/.test(t) || t === ''), x.escrito);
}

console.log('3 · el asunto del correo');
{
  // Resend de mentira, sin el paquete puesto: se sirve al pedirlo.
  const enviados = [], cargar = Module._load;
  Module._load = function (q) {
    if (q === 'resend') return { Resend: class { constructor() { this.emails = { send: async (p) => { enviados.push(p); return { data: { id: 'm1' } }; } }; } } };
    return cargar.apply(this, arguments);
  };
  const manda = require(path.join(RAIZ, 'api/send-order.js'));
  Module._load = cargar;
  const asunto = async (extra) => {
    const res = { setHeader() {}, status() { return this; }, json() { return this; }, end() { return this; } };
    await manda({ method: 'POST', body: Object.assign({ to: 'a@x.test', vendor: 'WINE MERCHANT', items: [{ item: 'x', finalOrder: 1 }], pdfBase64: 'UERG' }, extra) }, res);
    return enviados.pop().subject;
  };
  const antes = 'Order for WINE MERCHANT - ' + new Date().toLocaleDateString();
  const con = await asunto({ poNumber: 'CT-0257' }), sin = await asunto({}), vacio = await asunto({ poNumber: '  ' }), raro = await asunto({ poNumber: 'CT-1\r\nBcc: z@z' });
  prueba('con su número al final', con === antes + ' - CT-0257', con);
  prueba('sin número, el de siempre', sin === antes && vacio === antes, [sin, vacio]);
  prueba('en una sola línea, venga lo que venga', !/[\r\n]/.test(raro), raro);
}

console.log('4 · el JPG');
{
  const w = app();
  w.state.orderHistory = [Object.assign(orden('SOUTHERN'), { poNumber: 'CT-0254' })];
  await w.reExportHistoryOrder('ord_1');
  prueba('el de una orden mandada (Sent › JPG) lleva su número', />CT-0254</.test(w.html));
  await w.exportVendorJpgFromRows('SOUTHERN', orden('SOUTHERN').items, 'x.jpg');
  prueba('el de una sin mandar no lleva número ni hueco', !/CT-|undefined|font-size:16px/.test(w.html));
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
})();
