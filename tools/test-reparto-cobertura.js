#!/usr/bin/env node
/*
 * ── Una factura suelta sólo va a una orden que de verdad cubre ──────
 *
 * Axel, 2026-12-18: la PLCB 2753505 (UNA línea, 12 Prosecco), sin
 * enlace, se la quedó CT-0250 de LOOP (6 productos) por ser la orden
 * más nueva que pedía Prosecco. La orden entera contó por factura y
 * sus otros 5 productos quedaron en 0: On the shelf y Running out
 * mal en Crown. "Tenía más de 5 códigos y la emparejó con una factura
 * que tenía 1 solo código, ¿qué clase de lógica es esa?".
 *
 * La regla, la misma del enlace automático (MINIMO_COBERTURA): una
 * factura sin enlace sólo le da recibos a una orden si trae al menos
 * la mitad de sus productos. Si ninguna cumple, queda suelta.
 *
 *   1. El caso de Axel: la factura de 1 producto no va a la de 6; va a
 *      la de 2 que pidió ese Prosecco.
 *   2. Si ninguna cumple, queda suelta (el recibo de Casa Noble de
 *      CT-0244, 1 de 39).
 *   3. Una factura que sí cubre reparte como siempre.
 *   4. Los enlaces (a mano, auto, Unlink) ganan como siempre.
 *   5. Facturas de ciclos cerrados: el reparto de siempre (el pasado no
 *      se mueve).
 *
 *   node tools/test-reparto-cobertura.js
 */

const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');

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

const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/' });
global.window = dom.window; global.document = dom.window.document;
new Function(fs.readFileSync(path.join(RAIZ, 'src/order-receipts.js'), 'utf8'))();
const RC = window.BarStockOrderReceipts;

// El conteo de Crown, domingo 13 por la noche.
const CICLO = Date.parse('2026-12-14T03:56:41Z');

const PROSECCO = 'Nino Ardevi Prosecco Extra Dry Veneto Vintage';
const BROWNE = 'Browne Family Vineyards Pinot Noir Heritage Willamette 2015';

// De la más NUEVA a la más vieja, como llegan de leer().
const ORDENES = [
  { id: 'ct250', vendor: 'LOOP', po_number: 'CT-0250', created_at: '2026-12-16T05:51:28Z' },
  { id: 'ct248', vendor: 'LOOP', po_number: 'CT-0248', created_at: '2026-12-16T01:09:12Z' }
];
const LINEAS = [
  { vendor_order_id: 'ct250', item_name: PROSECCO, quantity: 6, unit_price: 12 },
  { vendor_order_id: 'ct250', item_name: 'Aperol Aperitivo', quantity: 3, unit_price: 25 },
  { vendor_order_id: 'ct250', item_name: 'Grey Goose Vodka', quantity: 2, unit_price: 30 },
  { vendor_order_id: 'ct250', item_name: BROWNE, quantity: 2, unit_price: 20 },
  { vendor_order_id: 'ct250', item_name: '1800 Reposado Tequila', quantity: 1, unit_price: 28 },
  { vendor_order_id: 'ct250', item_name: 'Ketel One Vodka', quantity: 1, unit_price: 27 },
  { vendor_order_id: 'ct248', item_name: PROSECCO, quantity: 12, unit_price: 12 },
  { vendor_order_id: 'ct248', item_name: BROWNE, quantity: 4, unit_price: 20 }
];
const ENLACES = [
  { product_id: 'p-pro', item_name: PROSECCO },
  { product_id: 'p-bro', item_name: BROWNE },
  { product_id: 'p-ape', item_name: 'Aperol Aperitivo' },
  { product_id: 'p-gg', item_name: 'Grey Goose Vodka' },
  { product_id: 'p-18', item_name: '1800 Reposado Tequila' },
  { product_id: 'p-k1', item_name: 'Ketel One Vodka' }
];
const PLCB = { order_id: '23637296', product_id: 'p-pro', quantity: 12, unit_price: 9.59,
  invoice_date: '2026-12-17', invoice_number: '2753505', vendor_name: 'PLCB' };

function repartir({ facturas, dueno, ordenes, lineas, inicio }) {
  const recibos = RC.recibosDe(facturas, ENLACES, dueno || new Map(), []);
  const r = RC.repartir({ recortadas: ordenes || ORDENES, lineas: lineas || LINEAS, recibos,
    inicioCiclo: inicio == null ? CICLO : inicio });
  const de = (id, item) => (((r.get(id) || []).find(i => i.item === item)) || {}).recibido || 0;
  return { de, sueltos: recibos.filter(x => !x.usado), recibos };
}

grupo('el caso de Axel: 1 producto no se pega a una orden de 6');
{
  const x = repartir({ facturas: [PLCB] });
  prueba('CT-0250 no se lleva el Prosecco', x.de('ct250', PROSECCO) === 0, String(x.de('ct250', PROSECCO)));
  prueba('va a CT-0248 (1 de sus 2 productos)', x.de('ct248', PROSECCO) === 12, String(x.de('ct248', PROSECCO)));
  prueba('no queda suelto', x.sueltos.length === 0, String(x.sueltos.length));
}

grupo('si ninguna orden cumple, queda suelta');
{
  // Sin CT-0248: sólo queda la de 6, que no llega a la mitad.
  const x = repartir({ facturas: [PLCB], ordenes: [ORDENES[0]] });
  prueba('CT-0250 sigue sin llevárselo', x.de('ct250', PROSECCO) === 0, String(x.de('ct250', PROSECCO)));
  prueba('y cuenta como lo comprado sin pedido', x.sueltos.length === 1, String(x.sueltos.length));
}

grupo('una factura que sí cubre reparte como siempre');
{
  // 3 de los 6 productos de CT-0250: justo la mitad.
  const f = (id, q) => Object.assign({}, PLCB, { order_id: 'FW-1', invoice_number: 'FW-1', product_id: id, quantity: q });
  const x = repartir({ facturas: [f('p-ape', 3), f('p-gg', 2), f('p-k1', 1)] });
  prueba('Aperol llega a CT-0250', x.de('ct250', 'Aperol Aperitivo') === 3);
  prueba('Grey Goose también', x.de('ct250', 'Grey Goose Vodka') === 2);
  prueba('y Ketel One', x.de('ct250', 'Ketel One Vodka') === 1);
  // Una factura de los dos productos de CT-0248, de la tienda: 2 de 2.
  const y = repartir({ facturas: [Object.assign({}, PLCB, { order_id: 'T-1' }),
    Object.assign({}, PLCB, { order_id: 'T-1', product_id: 'p-bro', quantity: 4 })] });
  // De CT-0250 trae 2 de 6 (un tercio): pasa a CT-0248, que cubre entera.
  prueba('la de 2 productos va a la orden que cubre entera', y.de('ct248', PROSECCO) === 12 && y.de('ct248', BROWNE) === 4,
    y.de('ct248', PROSECCO) + '/' + y.de('ct248', BROWNE));
}

grupo('los enlaces ganan como siempre');
{
  const aMano = repartir({ facturas: [PLCB], dueno: new Map([['23637296', 'ct250']]) });
  prueba('enlazada a mano a CT-0250, CT-0250 la cuenta', aMano.de('ct250', PROSECCO) === 12, String(aMano.de('ct250', PROSECCO)));
  const unlink = repartir({ facturas: [PLCB], dueno: new Map([['23637296', RC.SIN_ORDEN]]) });
  prueba('con Unlink nadie la reclama', unlink.de('ct248', PROSECCO) === 0 && unlink.de('ct250', PROSECCO) === 0);
  prueba('y queda suelta', unlink.sueltos.length === 1);
}

grupo('las facturas de ciclos cerrados reparten como siempre');
{
  // Ciclo abierto desde el 18: la factura del 17 es del ciclo cerrado.
  const x = repartir({ facturas: [PLCB], inicio: Date.parse('2026-12-18T04:00:00Z') });
  prueba('la más nueva que la pidió se la queda, como antes', x.de('ct250', PROSECCO) === 12, String(x.de('ct250', PROSECCO)));
  // Sin ciclo (inicioCiclo 0), también.
  const y = repartir({ facturas: [PLCB], inicio: 0 });
  prueba('sin ciclo, el reparto de siempre', y.de('ct250', PROSECCO) === 12, String(y.de('ct250', PROSECCO)));
}

grupo('la mitad es la misma que la del enlace automático');
{
  const auto = fs.readFileSync(path.join(RAIZ, 'src/invoice-order-auto.js'), 'utf8');
  const m = /const MINIMO_COBERTURA = ([0-9.]+);/.exec(auto);
  prueba('order-receipts usa la misma mitad', m && Number(m[1]) === RC.COBERTURA_MINIMA, (m && m[1]) + ' vs ' + RC.COBERTURA_MINIMA);
}

console.log('\n' + ok + ' ok, ' + mal + ' MAL\n');
process.exit(mal ? 1 : 0);
