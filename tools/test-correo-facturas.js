#!/usr/bin/env node
/*
 * ── Las facturas desde ayer, en el correo de la mañana ──────────────────
 *    (Axel, 2026-11-29, bloque 4 de la lámina "more messages for the body")
 *
 * Lo que no puede volver a pasar:
 *
 *   1. Cuánto llegó de cada orden lo dice el MISMO reparto del LIVE y de
 *      Sent (order-receipts.repartir): el correo no cuenta por su lado.
 *   2. Sólo lo de la barra: una línea sin botella enlazada (la comida, el
 *      papel) no hace aparecer una factura.
 *   3. "Desde ayer" es el día en que MarginEdge la registró (created_date)
 *      y, si el correo de ayer no salió (anteayer cerrado), también ése.
 *   4. Sólo lee: armar el bloque no escribe nada (ni el enlace automático).
 *   5. El correo dice lo que pasó: corta con qué y cuánto, sin orden, toda.
 *
 *   node tools/test-correo-facturas.js
 */
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);
const texto = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' ').replace(/ ([,.:;])/g, '$1');

(async () => {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/', runScripts: 'outside-only' });
  const w = dom.window;
  w.eval(leer('src/order-receipts.js'));
  const RC = w.BarStockOrderReceipts;

  // Dos órdenes de este ciclo; tres facturas registradas ayer (sáb 28) y
  // una de antes. La de Southern no tiene orden; la de comida no cuenta.
  const ORD = [
    { id: 'o2', app_order_id: 'CT-0222', vendor: 'BREAKTHRU', po_number: 'CT-0222', created_at: '2026-11-26T15:00:00Z' },
    { id: 'o1', app_order_id: 'CT-0221', vendor: 'LOOP', po_number: 'CT-0221', created_at: '2026-11-25T15:00:00Z' }];
  const LIN = [
    { vendor_order_id: 'o1', item_name: "Tito's", quantity: 8, unit_price: 20 },
    { vendor_order_id: 'o1', item_name: 'Aperol', quantity: 2, unit_price: 22 },
    { vendor_order_id: 'o2', item_name: 'Campari', quantity: 3, unit_price: 30 }];
  const F = [
    { order_id: 'inv1', invoice_number: '2716029', vendor_name: 'PLCB', invoice_date: '2026-11-28', created_date: '2026-11-28T15:20:00Z', product_id: 'p1', vendor_item_name: "Tito's 1L", quantity: 6, unit_price: 20, line_price: 120 },
    { order_id: 'inv2', invoice_number: '88412', vendor_name: 'Southern', invoice_date: '2026-11-28', created_date: '2026-11-28T18:00:00Z', product_id: 'p4', vendor_item_name: 'Casamigos', quantity: 2, unit_price: 45, line_price: 90 },
    { order_id: 'inv3', invoice_number: 'B-551', vendor_name: 'Breakthru', invoice_date: '2026-11-27', created_date: '2026-11-28T13:00:00Z', product_id: 'p3', vendor_item_name: 'Campari', quantity: 3, unit_price: 30, line_price: 90 },
    { order_id: 'inv4', invoice_number: 'F-9', vendor_name: 'Sysco', invoice_date: '2026-11-28', created_date: '2026-11-28T14:00:00Z', product_id: 'food', vendor_item_name: 'Lettuce', quantity: 4, unit_price: 3, line_price: 12 },
    { order_id: 'inv0', invoice_number: 'OLD', vendor_name: 'PLCB', invoice_date: '2026-11-20', created_date: '2026-11-21T15:00:00Z', product_id: 'p1', vendor_item_name: "Tito's 1L", quantity: 1, unit_price: 20, line_price: 20 }];
  const ENL = [{ product_id: 'p1', item_name: "Tito's" }, { product_id: 'p3', item_name: 'Campari' }, { product_id: 'p4', item_name: 'Casamigos' }];
  const reparte = () => {
    const recibos = RC.recibosDe(F, ENL, new Map(), []);
    const repartido = RC.repartir({ recortadas: ORD, lineas: LIN, recibos, inicioCiclo: Date.parse('2026-11-23T03:00:00Z') });
    return { recibos, repartido };
  };

  grupo('1. El reparto dice qué orden se llevó cada recibo');
  {
    const { recibos } = reparte();
    const tito = recibos.find(r => r.factId === 'inv1');
    prueba('el recibo usado lleva su orden', tito && tito.usado && tito.orden === 'o1', JSON.stringify(tito));
    prueba('el que nadie pidió, sin orden', !recibos.find(r => r.factId === 'inv2').orden);
  }

  grupo('2. resumenFacturas: lo registrado en esos días, con su orden');
  {
    const { recibos, repartido } = reparte();
    prueba('existe', typeof RC.resumenFacturas === 'function');
    const xs = RC.resumenFacturas ? RC.resumenFacturas({ facturas: F, recibos, recortadas: ORD, repartido, dias: ['2026-11-28'] }) : [];
    const de = (n) => xs.find(x => x.numero === n) || null;
    prueba('las tres de la barra registradas ayer, ninguna más', xs.length === 3 && !!de('2716029') && !!de('88412') && !!de('B-551'), JSON.stringify(xs.map(x => x.numero)));
    prueba('la de comida no entra (ninguna línea con botella)', !de('F-9'));
    prueba('por el día en que MarginEdge la registró, no por su fecha (B-551 es del 27)', !!de('B-551') && !de('OLD'));
    const p = de('2716029') || {};
    prueba('PLCB: su orden, corta, con qué y cuánto', p.ordenes && p.ordenes.length === 1 && p.ordenes[0].po === 'CT-0221' && p.ordenes[0].estado === 'short' &&
      JSON.stringify(p.ordenes[0].cortos) === JSON.stringify([{ item: "Tito's", recibido: 6, pedido: 8 }, { item: 'Aperol', recibido: 0, pedido: 2 }]), JSON.stringify(p));
    prueba('   con su dinero y sus botellas', p.total === 120 && p.botellas === 6 && p.vendor === 'PLCB');
    prueba('Southern: sin orden', (de('88412') || {}).sinOrden === true && !(de('88412') || {}).ordenes.length);
    prueba('Breakthru: toda', (de('B-551') || {}).ordenes[0].estado === 'ok');
    const dos = RC.resumenFacturas({ facturas: F, recibos, recortadas: ORD, repartido, dias: ['2026-11-21', '2026-11-28'] });
    prueba('con dos días, también la del otro', dos.length === 4 && dos.some(x => x.numero === 'OLD'));
    const sinCreada = F.map(x => Object.assign({}, x, { created_date: null }));
    const r2 = (() => { const recibos = RC.recibosDe(sinCreada, ENL, new Map(), []); const repartido = RC.repartir({ recortadas: ORD, lineas: LIN, recibos, inicioCiclo: 0 }); return RC.resumenFacturas({ facturas: sinCreada, recibos, recortadas: ORD, repartido, dias: ['2026-11-27'] }); })();
    prueba('sin created_date, la fecha de la factura', r2.length === 1 && r2[0].numero === 'B-551', JSON.stringify(r2.map(x => x.numero)));
  }

  grupo('3. El bloque del correo');
  {
    const M = require(path.join(RAIZ, 'lib/morning-report.js'));
    const AYER = { fecha: '2026-11-28', cargado: true, dinero: 4812, normalDinero: 4300 };
    const FAC = { dias: ['2026-11-28'], sync: '2026-11-28T20:12:00Z', lista: [
      { vendor: 'PLCB', numero: '2716029', total: 1230, botellas: 48, sinOrden: false,
        ordenes: [{ po: 'CT-0221', estado: 'short', cortos: [{ item: "Tito's", recibido: 6, pedido: 8 }, { item: 'Aperol', recibido: 0, pedido: 2 }], sobras: 0 }] },
      { vendor: 'Southern', numero: '88412', total: 310, botellas: 6, sinOrden: true, ordenes: [] },
      { vendor: 'Breakthru', numero: 'B-551', total: 820, botellas: 30, sinOrden: false, ordenes: [{ po: 'CT-0222', estado: 'ok', cortos: [], sobras: 0 }] }] };
    const base = { local: 'The Crown Tavern', hoy: '2026-11-29', ayer: AYER, agotan: [] };
    const t = texto(M.armar(Object.assign({}, base, { facturas: FAC })).html);
    const blo = t.slice(t.indexOf('Invoices'), t.indexOf('Invoices') + 700);
    prueba('"Invoices since yesterday" con cuántas y cuánto', /Invoices since yesterday/i.test(t) && /Three invoices came in yesterday, \$2,360\. One came in short\./.test(blo), blo);
    prueba('PLCB: su número, su orden, "2 short" y con qué', /PLCB #2716029 · CT-0221/.test(blo) && /2 short/.test(blo) && /Tito's 6 of 8, Aperol 0 of 2/.test(blo), blo);
    prueba('Southern: "No order"', /Southern #88412/.test(blo) && /No order/.test(blo));
    prueba('Breakthru: "All in"', /Breakthru #B-551 · CT-0222/.test(blo) && /All in/.test(blo));
    prueba('y cuándo se sincronizó MarginEdge por última vez', /MarginEdge last synced Sat 3:12 PM/.test(blo), blo);
    const dos = texto(M.armar(Object.assign({}, base, { facturas: Object.assign({}, FAC, { dias: ['2026-11-27', '2026-11-28'] }) })).html);
    prueba('dos días: "since Friday"', /came in since Friday/.test(dos), dos.slice(dos.indexOf('Invoices'), dos.indexOf('Invoices') + 200));
    prueba('sin facturas, no hay bloque', !/Invoices since/i.test(texto(M.armar(Object.assign({}, base, { facturas: { dias: ['2026-11-28'], lista: [] } })).html)));
    // Axel, 2026-11-29: "manda al final del correo la parte de las
    // invoices" (y quitó el trago que destacaba).
    const fin = texto(M.armar(Object.assign({}, base, { facturas: FAC, destacado: { nombre: 'Espresso Martini', vendido: 23, normal: 11 },
      agotan: [{ producto: "Tito's", queda: 1, agota: '2026-11-30', vende: 3, llega: 0, pedir: 2 }] })).html);
    prueba('las facturas, al final: después de lo que se acaba y antes de la despedida', fin.indexOf("Won't make it") > 0 &&
      fin.indexOf('Invoices since') > fin.indexOf("Won't make it") && fin.indexOf('Open BarStock') > fin.indexOf('Invoices since'), fin.slice(0, 200));
    prueba('sin el trago que destacaba', !/standout|Espresso Martini/i.test(fin));
    prueba('nombres escapados', !/<b>x/.test(M.armar(Object.assign({}, base, { facturas: { dias: ['2026-11-28'], lista: [{ vendor: '<b>x', numero: '1', total: 1, botellas: 1, sinOrden: true, ordenes: [] }] } })).html));
  }

  grupo('4. datos(): lee con order-receipts, reparte y no escribe');
  {
    const d2 = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/', runScripts: 'outside-only' });
    const v = d2.window;
    v.BARSTOCK_CONFIG = { LOCATION_NAME: 'Crown', SUPABASE_URL: 'https://sb.test', SUPABASE_KEY: 'k' };
    v.state = { master: [] };
    const metodos = [];
    v.fetch = async (u, o) => { metodos.push((o && o.method) || 'GET'); return { ok: true, json: async () => [{ marginedge_invoices_synced_at: '2026-11-28T20:12:00Z' }] }; };
    v.eval(leer('src/order-receipts.js'));
    v.BarStockOrderReceipts.leer = async () => ({ recortadas: ORD, lineas: LIN, facturas: F, enlaces: ENL, manuales: [] });
    v.BarStockInventoryCloud = { fetchLocationId: async () => 'L1' };
    v.BarStockRest = { leerTodo: async () => [{ marginedge_invoices_synced_at: '2026-11-28T20:12:00Z' }] };
    // Ayer sábado con ventas; el viernes también: un solo día.
    const AY = { fecha: '2026-11-28', cargado: true, dinero: 4812 };
    v.BarStockToastSales = { ahora: async () => ({ hoy: '2026-11-29', base: { dias: [] }, semana: [{ fecha: '2026-11-27', cargado: true, dinero: 3000 }, AY] }) };
    v.BarStockRunOut = { ahora: async () => ({ estado: 'listo', hoy: '2026-11-29', suficiente: true, filas: [] }), cuantoPedir: () => ({}) };
    v.eval(leer('src/morning-report.js'));
    let d = await v.BarStockMorningReport.datos();
    const fx = d.facturas || {};
    prueba('trae las de ayer, repartidas', JSON.stringify(fx.dias) === '["2026-11-28"]' && (fx.lista || []).length === 3 && fx.sync === '2026-11-28T20:12:00Z', JSON.stringify(fx).slice(0, 300));
    prueba('sólo lee: ninguna escritura', metodos.every(m => m === 'GET'));
    // Anteayer cerrado (el viernes sin ventas): el correo de ayer no salió.
    v.BarStockToastSales.ahora = async () => ({ hoy: '2026-11-29', base: { dias: [] }, semana: [{ fecha: '2026-11-27', cargado: true, dinero: 0 }, AY] });
    d = await v.BarStockMorningReport.datos();
    prueba('si el correo de ayer no salió, también anteayer', JSON.stringify((d.facturas || {}).dias) === '["2026-11-27","2026-11-28"]', JSON.stringify((d.facturas || {}).dias));
    v.BarStockOrderReceipts.leer = async () => { throw new Error('MarginEdge down'); };
    d = await v.BarStockMorningReport.datos();
    prueba('si no se puede leer, el correo sale sin el bloque', d.facturas === null && d.prevision === 'ok');
  }

  console.log(mal ? `\n${mal} MAL de ${ok + mal}` : `\ntodo bien   ·   ${ok} comprobaciones`);
  process.exit(mal ? 1 : 0);
})();
