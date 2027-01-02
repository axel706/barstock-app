#!/usr/bin/env node
/*
 * ── El alta de una locación nueva: las cuentas (alta-locacion.js) ─────
 *
 * Lo que se protege (Axel, 2026-12-02, Jockey Tavern):
 *   1. Los nombres llegan pegados (uno por renglón, o columnas de Excel)
 *      o de un archivo, y lo que ya está en el inventario no entra.
 *   2. El código NUNCA se copia de otra locación (cada una tiene los
 *      suyos: STN y no ST); el vendor sale del código con las reglas de
 *      ESTA locación, y de las otras sólo se propone vendor (sin código),
 *      precio, categoría y botella. Nunca el par.
 *   3. Aceptar lo propuesto sólo rellena lo vacío.
 *   4. Lo de las otras locaciones se lee paginado y una lectura corta no
 *      se toma por completa.
 *   5. Añadir es UN insert de lo nuevo, con on_hand y par a 0: nunca
 *      borra ni reemplaza.
 *
 *   node tools/test-alta-locacion.js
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

const SRC = leer('src/alta-locacion.js');
const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/', runScripts: 'outside-only' });
const w = dom.window;
w.normalizeName = (s) => String(s || '').trim().toUpperCase().replace(/\s+/g, ' ');
// Las reglas de Jockey: STN es Southern, los números son LOOP.
w.inferVendor = (c) => /^STN/i.test(c) ? 'SOUTHERN' : /^\d+$/.test(c) ? 'LOOP' : 'UNKNOWN';
w.detectColumns = (row) => {
  const m = {};
  Object.keys(row).forEach(k => { const n = k.toUpperCase(); if (n.includes('CODE')) m.code = k; if (n.includes('ITEM') || n.includes('PRODUCT')) m.item = k; if (n.includes('VENDOR')) m.vendor = k; });
  return m;
};
w.eval(SRC);
const A = w.BarStockAlta;

(async () => {
  grupo('1. Los nombres');
  const p = A.dePegado("Tito's Handmade Vodka\n\n  Jameson Irish Whiskey  \nSTN4410\tAperol\n");
  prueba('uno por renglón, sin los vacíos ni los espacios de los lados', p.length === 3 && p[0].item === "Tito's Handmade Vodka" && p[1].item === 'Jameson Irish Whiskey', JSON.stringify(p));
  prueba('pegado de Excel con dos columnas: el código va al código', p[2].item === 'Aperol' && p[2].code === 'STN4410', JSON.stringify(p[2]));
  const f = A.deFilas([{ 'Item Name': 'Aperol', Code: 'STN1', Vendor: 'southern' }, { 'Item Name': '', Code: '' }, { 'Item Name': 'Campari', Code: '' }]);
  prueba('de un archivo: nombre, código y vendor por sus columnas', f.length === 2 && f[0].code === 'STN1' && f[0].vendor === 'SOUTHERN' && f[1].item === 'Campari', JSON.stringify(f));
  const s = A.separar([{ item: 'Aperol' }, { item: 'aperol ' }, { item: 'Campari' }, { item: 'Kahlua' }], [{ item: 'CAMPARI' }]);
  prueba('lo que ya está (por nombre) no entra, ni un repetido de la lista', s.nuevos.map(x => x.item).join(',') === 'Aperol,Kahlua' && s.yaEstan.map(x => x.item).join(',') === 'Campari', JSON.stringify(s));

  grupo('2. Lo que se propone de las otras locaciones');
  const idx = A.indice([
    { _loc: 'Crown', item_name: 'Jameson Irish Whiskey', vendor: 'SOUTHERN', value: 28.5, category: 'Whiskey', bottle_size_ml: 1000, bottle_shape: 'jameson', code: 'ST4410', suggested: 6 },
    { _loc: "Will's", item_name: 'JAMESON IRISH WHISKEY', vendor: 'SOUTHERN', value: 28.5, category: 'Whiskey', bottle_size_ml: 1000 },
    { _loc: 'Crown', item_name: 'Aperol', vendor: 'BREAKTHRU', value: 21, category: 'Aperitif', bottle_size_ml: 750 }
  ]);
  const j = A.fila({ item: 'Jameson Irish Whiskey', code: '' }, idx);
  prueba('sin código, el vendor se propone de las otras', j.sug.vendor === 'SOUTHERN' && !j.vendor);
  prueba('precio, categoría y botella, propuestos', j.sug.value === 28.5 && j.sug.category === 'Whiskey' && j.sug.bottleSizeMl === 1000 && j.sug.bottleShape === 'jameson', JSON.stringify(j.sug));
  prueba('el código nunca se pone solo al añadir un nombre', j.code === '' && !('code' in j.sug));
  prueba('el par NUNCA se propone (Jockey empieza sin pares)', j.suggested === 0 && !('suggested' in j.sug));
  prueba('dice de dónde salió', j.de.includes('Crown') && j.de.includes("Will's"));
  const a = A.fila({ item: 'Aperol', code: 'STN77' }, idx);
  prueba('con código, el vendor sale de las reglas de ESTA locación (STN → Southern), no de las otras', a.vendor === 'SOUTHERN' && !a.sug.vendor, JSON.stringify(a));
  const n = A.fila({ item: 'Kahlua', code: '10031' }, idx);
  prueba('un código numérico va a LOOP con las reglas de aquí', n.vendor === 'LOOP');
  prueba('un producto nuevo en la cuenta, sin nada propuesto', Object.keys(n.sug).length === 0 && n.de.length === 0);

  grupo('2b. El código que se propone (Axel, 2027-01-01: "No sugiere los codigos. Y deberia")');
  {
    const O = (item_name, code, vendor, _loc) => ({ item_name, code, vendor, _loc: _loc || 'Crown' });
    const ix = A.indice([O('Absolut Citron Vodka', '8000', 'LOOP'), O('Absolut Citron Vodka', '8000', 'LOOP', "Will's"), O('Suntory Toki', 'ST', 'SOUTHERN'), O('Triage Vodka', 'TRG', 'TRIAGE'),
      O('Doble', '11', 'LOOP'), O('Doble', '22', 'LOOP', "Will's"), O('Sin dueno', '6552', 'UNKNOWN'), O('La Marca', '', 'LOOP'), O('Knob Creek Rye', '4924', 'LOOP'), O('Rye raro', '6075', 'SOUTHERN')]);
    const L = (c, x) => Object.assign({ c, mia: true, plcb: true, n: 1, ult: '2026-12-01' }, x);
    const fac = new Map([['OLD TOM', [L('9740')]], ['ESPECIAL', [L('584362', { n: 4 }), L('7543', { mia: false })]], ['CINCO', [L('40654')]], ['TIENDA', [L('7693', { plcb: false })]],
      ['LA MARCA', [L('3636', { plcb: false, mia: false })]], ['AJENA', [L('6017', { mia: false })]], ['SUNTORY TOKI', [L('1330')]], ['KNOB CREEK RYE', [L('567343', { n: 2 })]],
      ['VARIOS', [L('111111'), L('96418', { n: 3 }), L('5068')]], ['TUYA', [L('2222', { mia: false, n: 9 }), L('3333')]]]);
    const de = (item, x) => A.sugerencias(Object.assign({ item, code: '', vendor: 'UNKNOWN' }, x), ix, fac);
    prueba('el de otra locación, con su vendor', de('absolut citron vodka').sug.code === '8000' && de('Absolut Citron Vodka').sug.vendor === 'LOOP' && de('Absolut Citron Vodka').deCodigo === '');
    prueba('sin leer las facturas también', A.sugerencias({ item: 'Absolut Citron Vodka', code: '', vendor: '' }, ix).sug.code === '8000');
    prueba('con código puesto no se propone', !('code' in de('Absolut Citron Vodka', { code: '7' }).sug));
    prueba('con OTRO vendor elegido, no: el código es del vendor', !('code' in de('Absolut Citron Vodka', { vendor: 'SOUTHERN' }).sug));
    prueba('…tampoco uno que aquí no se reconoce', !('code' in de('Triage Vodka', { vendor: 'SOUTHERN' }).sug));
    w.__vendorMappings = [{ vendor: 'SOUTHERN', search_term: 'STN' }, { vendor: 'LOOP', is_numeric: true }];
    prueba('uno de letras, como se escribe aquí (ST → STN)', de('Suntory Toki').sug.code === 'STN', JSON.stringify(de('Suntory Toki')));
    prueba('…y si aquí no hay regla para ese vendor, tal cual', de('Triage Vodka').sug.code === 'TRG');
    prueba('un número que aquí sería de LOOP no se propone para Southern', !('code' in de('Rye raro').sug));
    w.__vendorMappings = [];
    prueba('dos locaciones con códigos distintos: ninguno', !('code' in de('Doble').sug));
    prueba('uno de un producto sin vendor, tampoco', !('code' in de('Sin dueno').sug));
    const t = de('Old Tom');
    prueba('de la factura de PLCB: el número, LOOP y de dónde sale', t.sug.code === '9740' && t.sug.vendor === 'LOOP' && t.deCodigo === 'from your invoices', JSON.stringify(t));
    prueba('de la de otra locación, dicho', de('Ajena').sug.code === '6017' && /another location/.test(de('Ajena').deCodigo));
    prueba('aquí manda la de aquí', de('Tuya').sug.code === '3333');
    prueba('un pedido especial (seis cifras) no se propone, ni el normal de otra locación', !('code' in de('Especial').sug) && !('vendor' in de('Especial').sug));
    prueba('sin vendor, ni cinco cifras ni una compra en la tienda', !('code' in de('Cinco').sug) && !('code' in de('Tienda').sug));
    prueba('sabiendo que es de LOOP, la de la tienda sí', de('La Marca').sug.code === '3636' && de('Tienda', { vendor: 'LOOP' }).sug.code === '7693');
    prueba('si el vendor es otro, la factura no cuenta', de('Suntory Toki', { vendor: 'SOUTHERN' }).sug.code !== '1330');
    prueba('el de otra locación gana a un especial de la factura', de('Knob Creek Rye').sug.code === '4924');
    prueba('de varios, uno normal que se repita, antes que un especial', de('Varios', { vendor: 'LOOP' }).sug.code === '96418');
  }
  {
    // Las facturas, leídas: ceros fuera, nombre igual, con su locación.
    const pd = [];
    w.BarStockRest = { leerTodo: async (r) => { pd.push(r);
      if (/^locations/.test(r)) return [{ id: 1, name: 'Crown' }, { id: 4, name: 'Jockey Tavern' }];
      if (/_lines\?location_id=eq\.4/.test(r)) return [{ product_id: '7', vendor_item_code: '000009740', vendor_name: 'Pennsylvania Liquor Control Board (PLCB)', invoice_date: '2026-12-01' },
        { product_id: '7', vendor_item_code: '000009740', vendor_name: 'Fine Wine & Good Spirits', invoice_date: '2026-12-09' }, { product_id: '8', vendor_item_code: '8165_750ML', vendor_name: 'PLCB Control' }, { product_id: null, vendor_item_code: '1' }];
      if (/_lines\?location_id=eq\.1/.test(r)) return [];
      if (/_products/.test(r)) return [{ product_id: '7', name: '1792  Small Batch' }];
      return []; } };
    w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://sb', SUPABASE_KEY: 'k', ACCOUNT_ID: 'wjm', LOCATION_NAME: 'Jockey Tavern' };
    const m = await A.leerFacturas(), x = (m.get('1792 SMALL BATCH') || [])[0];
    prueba('leerFacturas: sin los ceros, sumado y con su última fecha', m.size === 1 && x.c === '9740' && x.n === 2 && x.ult === '2026-12-09' && x.plcb && x.mia, JSON.stringify([...m]));
    prueba('no pide el catálogo de quien no tiene líneas', pd.filter(r => /_products/.test(r)).length === 1);
    // Aceptar: el código primero, y el vendor enseñado queda.
    const orden = [], f0 = w.fetch, ic = w.BarStockInventoryCloud;
    w.BarStockItemEdit = { renombrar: async (r, c) => { orden.push('code ' + c.codigo); r.code = c.codigo; } };
    w.BarStockInventoryCloud = { fetchLocationId: async () => 4 };
    w.fetch = async (u, op) => { orden.push(op.body); return { ok: true, text: async () => '' }; };
    const r = { item: 'A', code: '', vendor: 'UNKNOWN' };
    await A.usar(r, { code: '8000', vendor: 'LOOP', value: 24.99 });
    prueba('usar(): el código por su función y luego lo demás', orden[0] === 'code 8000' && /"value":24.99/.test(orden.at(-1)) && r.vendor === 'LOOP' && r.code === '8000', orden.join(' '));
    orden.length = 0; await A.usar({ item: 'A', code: 'x', vendor: 'LOOP' }, { value: 3 });
    prueba('sin código propuesto, no lo toca', orden.length === 1 && orden[0] === '{"value":3}', orden.join(' '));
    w.fetch = f0; w.BarStockInventoryCloud = ic; delete w.BarStockItemEdit;
  }

  grupo('3. Aceptar y lo que falta');
  const x = A.fila({ item: 'Jameson Irish Whiskey', code: '' }, idx);
  x.value = 30;
  A.aceptar(x);
  prueba('aceptar rellena lo vacío', x.vendor === 'SOUTHERN' && x.category === 'Whiskey' && x.bottleSizeMl === 1000);
  prueba('…y no pisa lo puesto a mano', x.value === 30);
  // El par cuenta como lo que falta (Axel, 2026-12-12): es de cada
  // restaurante, se pide en Setup y nunca se propone de otra locación.
  prueba('lo que falta: el código y el par', JSON.stringify(A.faltan(x)) === '["code","suggested"]', JSON.stringify(A.faltan(x)));
  prueba('el par nunca se propone de otra locación', !('suggested' in x.sug) && !('suggested' in A.fila({ item: 'Jameson Irish Whiskey', code: '' }, idx).sug));
  x.suggested = 4;
  prueba('con el par puesto, sólo el código', JSON.stringify(A.faltan(x)) === '["code"]', JSON.stringify(A.faltan(x)));
  prueba('UNKNOWN cuenta como sin vendor', A.faltan(A.fila({ item: 'Nuevo' }, idx)).includes('vendor'));

  grupo('4. Las otras locaciones, paginadas y completas');
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://sb', SUPABASE_KEY: 'k', ACCOUNT_ID: 'wjm', LOCATION_NAME: 'Jockey Tavern' };
  const pedidos = [];
  let total = 1500, darMenos = false;
  w.fetch = async (u, o) => {
    pedidos.push({ u, o });
    if (/\/locations\?/.test(u)) return { ok: true, json: async () => [{ id: 1, name: 'Crown' }, { id: 4, name: 'Jockey Tavern' }] };
    const off = Number((u.match(/offset=(\d+)/) || [])[1] || 0);
    const n = Math.max(0, Math.min(1000, total - off - (darMenos && off ? 1 : 0)));
    return { ok: true, headers: { get: () => `0-999/${total}` }, json: async () => Array.from({ length: n }, (_, i) => ({ item_name: 'P' + (off + i) })) };
  };
  const otras = await A.leerOtras();
  prueba('lee sólo las OTRAS locaciones de la cuenta', !pedidos.some(p => /location_id=eq\.4/.test(p.u)) && pedidos.some(p => /location_id=eq\.1/.test(p.u)));
  prueba('pagina de 1000 en 1000 hasta el total', otras.length === 1500 && pedidos.filter(p => /inventory_items/.test(p.u)).length === 2, String(otras.length));
  prueba('no lee el par ni el on hand de las otras', pedidos.filter(p => /inventory_items/.test(p.u)).every(p => !/select=[^&]*\b(suggested|on_hand)\b/.test(p.u)));
  darMenos = true;
  let err = null;
  try { await A.leerOtras(); } catch (e) { err = e; }
  prueba('una lectura corta no se toma por completa: lo dice', !!err && /Read 1499 of 1500/.test(err.message), err && err.message);

  grupo('5. Añadir: sólo lo nuevo, nunca borra');
  pedidos.length = 0;
  w.state = { master: [{ item: 'Campari' }] };
  w.BarStockInventoryCloud = { fetchLocationId: async () => 4 };
  w.fetch = async (u, o) => { pedidos.push({ u, o }); return { ok: true, text: async () => '' }; };
  const r = await A.anadir([A.aceptar(A.fila({ item: 'Jameson Irish Whiskey', code: '' }, idx)), A.fila({ item: 'Campari', code: 'X' }, idx)]);
  prueba('un solo POST', pedidos.length === 1 && pedidos[0].o.method === 'POST', pedidos.map(p => (p.o || {}).method).join(','));
  const cuerpo = JSON.parse(pedidos[0].o.body);
  prueba('sólo lo que no está (Campari ya estaba)', r.anadidos === 1 && cuerpo.length === 1 && cuerpo[0].item_name === 'Jameson Irish Whiskey', JSON.stringify(cuerpo));
  prueba('on_hand y par en 0', cuerpo[0].on_hand === 0 && cuerpo[0].suggested === 0);
  prueba('con lo aceptado: vendor, precio, categoría y botella', cuerpo[0].vendor === 'SOUTHERN' && cuerpo[0].value === 28.5 && cuerpo[0].category === 'Whiskey' && cuerpo[0].bottle_size_ml === 1000);
  prueba('en ESTA locación', cuerpo[0].location_id === 4);
  prueba('nada de DELETE ni de reemplazar el maestro', !/method:\s*'DELETE'|replaceInventoryMaster|deleteAllInventoryItems/.test(SRC));
  prueba('si el servidor falla, dice lo que contestó', await (async () => {
    w.fetch = async () => ({ ok: false, status: 409, text: async () => 'duplicate key' });
    try { await A.anadir([A.fila({ item: 'Nuevo' }, idx)]); return false; } catch (e) { return /409: duplicate key/.test(e.message); }
  })());

  console.log(`\n${ok} ok, ${mal} mal`);
  process.exit(mal ? 1 : 0);
})();
