#!/usr/bin/env node
/*
 * ── Los precios salen por botella aunque la factura venga por caja ────
 *
 * Axel, 2026-12-28, Will's & Bill's: "el precio de las facturas es por
 * case no por producto… ahora no podemos aplicar ningún cambio de precios
 * porque esos vienen incluidos". Thistle Finch factura Triage por caja de
 * 12 y la pantalla de precios proponía $66 y $72 por botella. Las
 * cantidades ya pasaban por la regla de las cajas (test-factura-cajas);
 * los precios no.
 *
 * Lo que se protege, con las líneas de verdad de la factura 53975:
 *   1. Una caja no propone el precio de la caja.
 *   2. Un cambio de verdad dentro de una caja SÍ sale, por botella.
 *   3. El precio malo ya aplicado se corrige solo: con el inventario a
 *      $72, Blood Orange (que no dice "case") sigue siendo una caja.
 *   4. Lo mismo sin transfers ni nombre: vale lo que dijo otra factura
 *      del mismo empaque (nada de MarginEdge aparte de sus facturas).
 *   5. Una botella de 750 no es una caja de botellitas.
 *   6. Las cantidades del LIVE usan la misma lectura.
 *   7. La línea arreglada a mano (Fix) cambia el precio de SU botella.
 *
 *   node tools/test-precios-por-caja.js
 */
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + JSON.stringify(d) : '')); }
}
const grupo = t => console.log('\n' + t);

const TF = 'Thistle Finch Distilling', MK = 'McKenzie Brew House - GFS - Internal Transfers';
let num = 0;
const L = (o) => Object.assign({ order_id: 'f' + (++num), line_no: 1, packaging_id: 'e1', quantity: 1, invoice_number: 'n', vendor_name: TF }, o);
const casa = (o) => L(Object.assign({ product_id: 'casa', packaging_id: '20552932', vendor_item_name: 'Triage Vodka [case/12]' }, o));
const naranja = (o) => L(Object.assign({ product_id: 'naranja', packaging_id: '20606405', vendor_item_name: 'Triage Blood Orange Vodka' }, o));
const transfer = (o) => naranja(Object.assign({ packaging_id: '20710879', vendor_name: MK, quantity: -36 }, o));
const ENLACES = [
  { product_id: 'casa', item_name: 'Triage House Vodka' },
  { product_id: 'naranja', item_name: 'Triage Blood Orange Vodka' },
  { product_id: 'casamigos', item_name: 'Casamigos Tequila Reposado' },
  { product_id: 'fuego', item_name: 'Fireball' }
];

async function precios(lineas, inventario, porLinea) {
  const w = { console, BARSTOCK_CONFIG: { SUPABASE_URL: 'https://db.test', SUPABASE_KEY: 'k' },
    BarStockParIntelligence: { fetchLocationId: async () => 'loc' } };
  w.window = w;
  w.state = { master: Object.entries(inventario).map(([item, value]) => ({ item, value })) };
  global.state = w.state;
  global.document = { getElementById: () => null };
  const pedidas = [];
  global.fetch = async (u) => {
    pedidas.push(u);
    const filas = /offset=[1-9]/.test(u) ? [] :
      /marginedge_invoice_lines/.test(u) ? lineas.map(l => Object.assign({}, l)) :
      /marginedge_links/.test(u) ? ENLACES :
      /invoice_line_links/.test(u) ? (porLinea || []) : [];
    return { ok: true, text: async () => '', json: async () => filas };
  };
  for (const f of ['invoice-line-links', 'order-receipts', 'marginedge-purchases']) {
    new Function('window', fs.readFileSync(path.join(RAIZ, 'src/' + f + '.js'), 'utf8'))(w);
  }
  const r = await w.BarStockMarginEdgePurchases.calcularPrecios();
  const de = (item) => r.cambios.find(c => c.item === item);
  return { r, de, w, pedidas };
}

(async () => {
  const CASA = 'Triage House Vodka', NAR = 'Triage Blood Orange Vodka';
  const historia = [
    naranja({ invoice_date: '2026-10-05', quantity: 9, unit_price: 72 }),
    transfer({ invoice_date: '2026-10-10', unit_price: 6 }),
    casa({ invoice_date: '2026-11-18', quantity: 45, unit_price: 66 }),
    naranja({ invoice_date: '2026-11-18', quantity: 10, unit_price: 72 })
  ];

  grupo('la factura 53975 tal como vino');
  {
    const { r, pedidas } = await precios(historia, { [CASA]: 5.5, [NAR]: 6 });
    prueba('no propone ningún precio: $66 y $72 la caja son $5.50 y $6.00', r.cambios.length === 0, r.cambios);
    const u = pedidas.find(x => /marginedge_invoice_lines/.test(x));
    prueba('lee el nombre y el empaque de la línea', /vendor_item_name/.test(u) && /packaging_id/.test(u));
    prueba('y las facturas del mismo día, siempre en el mismo orden', /order=invoice_date\.asc,order_id\.asc,line_no\.asc/.test(u));
  }

  grupo('un cambio de verdad dentro de la caja');
  {
    const { de } = await precios(historia.concat(
      casa({ invoice_date: '2026-12-20', unit_price: 72 }),
      naranja({ invoice_date: '2026-12-20', unit_price: 84 })), { [CASA]: 5.5, [NAR]: 6 });
    prueba('la caja de House a $72: $6.00 la botella', de(CASA) && de(CASA).precio === 6, de(CASA));
    prueba('dice de qué caja sale', de(CASA) && de(CASA).caja === 12 && de(CASA).precioCaja === 72, de(CASA));
    // 84 / 6 = 14: el precio solo ya no la reconoce (a más del 10 %).
    prueba('Blood Orange a $84, sin "case" en el nombre: $7.00', de(NAR) && de(NAR).precio === 7, de(NAR));
  }

  grupo('el inventario ya tenía el precio de la caja');
  {
    const { de, w } = await precios(historia, { [CASA]: 66, [NAR]: 72 });
    prueba('House: $66 → $5.50', de(CASA) && de(CASA).antes === 66 && de(CASA).precio === 5.5, de(CASA));
    prueba('Blood Orange: $72 → $6.00', de(NAR) && de(NAR).precio === 6, de(NAR));
    const q = w.BarStockOrderReceipts.recibosDe(historia, ENLACES, null, w.state.master);
    prueba('y las 10 cajas siguen siendo 120 botellas en el LIVE', q[3].qty === 120, q[3] && q[3].qty);
  }

  grupo('sin transfers: la memoria es la factura anterior del mismo empaque');
  {
    const solas = [naranja({ invoice_date: '2026-10-05', unit_price: 72 }), naranja({ invoice_date: '2026-12-20', unit_price: 90 })];
    const { de } = await precios(solas, { [NAR]: 6 });
    prueba('$90 la caja: $7.50 la botella', de(NAR) && de(NAR).precio === 7.5, de(NAR));
    const otra = await precios([solas[0], naranja({ invoice_date: '2026-12-20', unit_price: 9 })], { [NAR]: 6 });
    prueba('el mismo empaque a $9 ya no es una caja: $9.00', otra.de(NAR) && otra.de(NAR).precio === 9 && !otra.de(NAR).caja, otra.de(NAR));
  }

  grupo('lo que no es una caja sale como siempre');
  {
    const F = (o) => L(Object.assign({ product_id: 'fuego' }, o));
    const { de } = await precios([
      F({ invoice_date: '2026-10-01', packaging_id: 'mini', vendor_item_name: 'Fireball 50ml', unit_price: 1.99 }),
      F({ invoice_date: '2026-10-02', packaging_id: 'setecientos', vendor_item_name: 'Fireball 750ml', unit_price: 23.99 })
    ], { Fireball: 22.99 });
    prueba('la de 750 no es una caja de doce botellitas', de('Fireball') && de('Fireball').precio === 23.99, de('Fireball'));
    const b = await precios([L({ product_id: 'casamigos', vendor_item_name: 'Casamigos Tequila Reposado', invoice_date: '2026-12-24', unit_price: 47.99 })],
      { 'Casamigos Tequila Reposado': 42.99 });
    const c = b.de('Casamigos Tequila Reposado');
    prueba('una botella sube como siempre: $42.99 → $47.99', c && c.precio === 47.99 && c.caja === 0, c);
    const n = await precios([L({ product_id: 'casamigos', vendor_item_name: 'x', invoice_date: '2026-12-24', unit_price: 0 }),
      L({ product_id: 'casamigos', vendor_item_name: 'x', invoice_date: '2026-12-25', unit_price: 30, quantity: -1 })], { 'Casamigos Tequila Reposado': 42.99 });
    prueba('ni un cero ni un abono cambian el precio', n.r.cambios.length === 0, n.r.cambios);
  }

  grupo('la botella dicha para una sola línea');
  {
    const f = L({ order_id: '23641290', product_id: 'casamigos', vendor_item_name: 'Casamigos Tequila Blanco', invoice_date: '2026-12-18', unit_price: 42.99 });
    const { r } = await precios([f], { 'Casamigos Tequila Reposado': 54.99, 'Casamigos Tequila Blanco': 49.99 },
      [{ order_id: '23641290', product_id: 'casamigos', item_name: 'Casamigos Tequila Blanco' }]);
    prueba('el precio es del Blanco, no del Reposado', r.cambios.length === 1 && r.cambios[0].item === 'Casamigos Tequila Blanco', r.cambios);
  }

  console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
  process.exit(mal ? 1 : 0);
})();
