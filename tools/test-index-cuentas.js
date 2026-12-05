#!/usr/bin/env node
/*
 * ── La cuenta de órdenes de index.html, CONGELADA ─────────────────────
 *
 * Primer paso de la red de docs/plan-index.md. Corre el bloque grande de
 * index.html de verdad (tools/cargar-index.js) y fija lo que da HOY:
 * cuánto pedir de cada fila, qué entra en la orden de un proveedor, su
 * subtotal, cómo se lee el estado guardado y qué hace cambiar una
 * cantidad a mano. No dice si está bien: dice que al mover el código a
 * src/ nada de esto cambió. Si algún número de aquí está mal, se arregla
 * DESPUÉS de mover, en su propio cambio, y se cambia aquí con él.
 *
 * El último grupo rompe el código a propósito y comprueba que la prueba
 * lo nota: una red que no puede fallar no sirve.
 *
 *   node tools/test-index-cuentas.js
 */

try { require.resolve('jsdom'); }
catch (e) {
  console.error('\nFalta jsdom. Una vez:\n\n  npm install\n\nY despues:  npm test\n');
  process.exit(2);
}
const { cargar, leer, correr } = require('./cargar-index');
const fs = require('fs');
const path = require('path');

let pasa = 0, falla = 0;
function ok(n, c, d) {
  if (c) { pasa++; console.log('  ok   ' + n); }
  else { falla++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const eq = (n, got, esp) =>
  ok(n, JSON.stringify(got) === JSON.stringify(esp),
     'dio ' + JSON.stringify(got) + ', esperaba ' + JSON.stringify(esp));
const grupo = (t) => console.log('\n' + t);

// Inventado: el repo es público.
const ESTADO = {
  master: [
    { item: "Tito's Vodka", code: '100200', onHand: 2.6, suggested: 18, value: 26.99, orderOverride: '' },
    { item: 'Bulleit Bourbon', code: 'ST0042', onHand: 2.59, suggested: 6, value: 22.40, orderOverride: 9 },
    { item: 'Jameson Irish', code: '100300', onHand: 1, suggested: 4, value: 0, orderOverride: '' },
    { item: 'Prosecco Nino', code: 'NVO77', onHand: 5, suggested: 3, value: 14, orderOverride: '' },
    { item: 'Mystery Amaro', code: '', onHand: 0, suggested: 2, value: 10, orderOverride: 5 },
    { item: 'Ceroed Gin', code: 'BT9', onHand: 0, suggested: 4, value: 20, orderOverride: 0 },
    { item: '   ', code: 'ST1', onHand: 1, suggested: 1 },
    { item: 'Negativo', code: '100400', onHand: -3, suggested: '1,200', value: -5, orderOverride: -2 }
  ],
  placedOrders: ['LOOP||100300||JAMESON IRISH', 'LOOP||100300||JAMESON IRISH', ''],
  orderHistory: [{ vendor: 'loop', items: [{ item: 'X', finalOrder: -1 }] }]
};

function nuevo(extra) {
  return cargar(Object.assign({
    estado: ESTADO,
    antes(w) {
      w.__render = 0; w.__refresh = 0; w.__nube = [];
      w.BarStockMobileOrders = { refresh() { w.__refresh++; } };
      w.BarStockInventoryCloud = { setOrderOverride(x) { w.__nube.push(x); return Promise.resolve(); } };
    }
  }, extra || {}));
}
// render() es una declaración de función: se cuenta reemplazándola
// después de cargar (el arranque del bloque ya la llamó).
function contarRender(w) { w.render = () => { w.__render++; }; return w; }

// ── 1 ───────────────────────────────────────────────────────────────
grupo('1. Redondear lo contado y cuánto falta (computeToOrder)');
{
  const w = nuevo();
  eq('2.59 baja a 2', w.roundOnHand(2.59), 2);
  eq('2.60 sube a 3', w.roundOnHand(2.6), 3);
  eq('par 6 con 2.6 → 3', w.computeToOrder(2.6, 6), 3);
  eq('par 6 con 2.59 → 4', w.computeToOrder(2.59, 6), 4);
  eq('de más no pide negativo', w.computeToOrder(9, 6), 0);
  eq('"1,200" se lee 1200', w.parseNum('1,200'), 1200);
  eq('basura es 0', [w.parseNum('x'), w.parseNum(''), w.parseNum(null)], [0, 0, 0]);
}

// ── 2 ───────────────────────────────────────────────────────────────
grupo('2. Leer el estado guardado (reconcileImportedState)');
{
  const w = nuevo();
  const m = w.state.master;
  eq('la fila sin nombre se va', m.length, 7);
  eq('el proveedor sale del código (sin mapeos)', m.map(r => r.vendor),
     ['LOOP', 'SOUTHERN', 'LOOP', 'WINE MERCHANT', 'UNKNOWN', 'BREAKTHRU', 'LOOP']);
  eq('toOrder se recalcula al arrancar (par − lo contado redondeado)', m.map(r => r.toOrder),
     [15, 4, 3, 0, 2, 4, 1200]);
  const n = m[6];
  eq('lo negativo queda en 0', [n.onHand, n.value, n.orderOverride], [0, 0, 0]);
  eq('placedOrders sin repetidos ni vacíos', w.state.placedOrders, ['LOOP||100300||JAMESON IRISH']);
  eq('una orden vieja: proveedor en mayúsculas y finalOrder ≥ 0',
     [w.state.orderHistory[0].vendor, w.state.orderHistory[0].items[0].finalOrder, w.state.orderHistory[0].items[0].vendor],
     ['LOOP', 0, 'LOOP']);
  ok('window.state es el mismo objeto que state', leer(w, 'window.state === state'));
}

// ── 3 ───────────────────────────────────────────────────────────────
grupo('3. Cuánto se pide de cada fila (getEffectiveOrder / autoOrder)');
{
  const w = nuevo();
  const m = w.state.master;
  eq('lo efectivo de cada fila', m.map(r => w.getEffectiveOrder(r)), [15, 9, 3, 0, 2, 0, 0]);
  eq('UNKNOWN no admite cantidad a mano', [w.supportsManualFinalOrder('UNKNOWN'), w.supportsManualFinalOrder('ALL'), w.supportsManualFinalOrder(''), w.supportsManualFinalOrder('botanery')], [false, false, false, true]);
  eq('un 0 a mano es 0, no el automático', w.getEffectiveOrder(m[5]), 0);
  eq('UNKNOWN ignora su cantidad a mano (5) y pide su toOrder', w.getEffectiveOrder(m[4]), 2);
  eq('"3.5" a mano', w.getEffectiveOrder({ vendor: 'LOOP', orderOverride: '3.5', toOrder: 1 }), 3.5);
}
{
  // La semana saltada: autoOrder pregunta a count-skip.
  const w = nuevo({ antes(w) { w.BarStockCountSkip = { aPedir: (r) => (r.item === "Tito's Vodka" ? 7 : null) }; } });
  const m = w.state.master;
  eq('semana saltada: lo de count-skip, o toOrder si dice null', [w.autoOrder(m[0]), w.autoOrder(m[2])], [7, 3]);
  eq('lo que se pide sale de count-skip', w.getEffectiveOrder(m[0]), 7);
  eq('y la cantidad a mano sigue mandando', w.getEffectiveOrder(m[1]), 9);
}

// ── 4 ───────────────────────────────────────────────────────────────
grupo('4. La orden de un proveedor y su subtotal');
{
  const w = nuevo();
  const items = (v) => w.getOrderRowsForVendor(v).map(r => r.item);
  eq('LOOP: sin lo colocado (Jameson) ni lo que pide 0', items('LOOP'), ["Tito's Vodka"]);
  eq('SOUTHERN', items('SOUTHERN'), ['Bulleit Bourbon']);
  eq('WINE MERCHANT no pide nada', items('WINE MERCHANT'), []);
  eq('el proveedor se compara tal cual (minúsculas no casan)', items('loop'), []);
  eq('la llave de colocado', w.placedKeyForRow({ vendor: 'loop', code: ' 1  2 ', item: 'a  b' }), 'LOOP||1 2||A B');
  const sub = w.computeOrderSubtotal(w.state.master);
  eq('subtotal de todo: 15×26.99 + 9×22.40 + 2×10 (sin precio no suma)', Math.round(sub * 100) / 100, 626.45);
  eq('copia de una fila para la orden', w.cloneOrderRow(w.state.master[1]),
     { code: 'ST0042', item: 'Bulleit Bourbon', vendor: 'SOUTHERN', onHand: 2.59, suggested: 6, value: 22.4, toOrder: 4, orderOverride: 9, finalOrder: 9 });
}

// ── 5 ───────────────────────────────────────────────────────────────
grupo('5. Cambiar una cantidad a mano (updateFinalOrder / resetFinalOrder)');
{
  const w = contarRender(nuevo());
  w.updateFinalOrder(0, '4');
  const r = w.state.master[0];
  eq('queda el número', r.orderOverride, 4);
  eq('va a la nube con su código y nombre', w.__nube, [{ code: '100200', item: "Tito's Vodka", value: 4 }]);
  eq('repinta y avisa al teléfono', [w.__render, w.__refresh], [1, 1]);
  const guardado = JSON.parse(w.localStorage.getItem('crown_inventory_v14_develop'));
  eq('se guarda en el navegador con la llave de la locación', guardado.master[0].orderOverride, 4);
  w.updateFinalOrder(0, -3);
  eq('negativo es 0', r.orderOverride, 0);
  w.updateFinalOrder(0, '');
  eq('vacío vuelve al automático', [r.orderOverride, w.getEffectiveOrder(r)], ['', 15]);
  w.updateFinalOrder(4, 8);
  eq('UNKNOWN no se toca ni va a la nube', [w.state.master[4].orderOverride, w.__nube.length], [5, 3]);
  w.resetFinalOrder(1);
  eq('reset deja el automático', [w.state.master[1].orderOverride, w.getEffectiveOrder(w.state.master[1])], ['', 4]);
  eq('y nada salió a la red por su cuenta', w.__llamadas.length, 0);
}

{
  // Había una migración de una sola vez (crown_inventory_value_reset_v241)
  // que, en un navegador sin su marca, ponía TODOS los precios guardados a
  // 0 al arrancar. Se quitó (fase 3 de docs/plan-index.md): un navegador
  // nuevo conserva los precios que tenga.
  const w = nuevo({ sinMarcaVieja: true });
  ok('sin la marca vieja, los precios guardados se quedan', w.state.master.some(r => r.value > 0));
}

// ── 6 ───────────────────────────────────────────────────────────────
grupo('6. Los proveedores y la llave de cada locación');
{
  const w = nuevo();
  eq('sin mapeos, los cuatro de siempre', w.getActiveVendors(), ['LOOP', 'SOUTHERN', 'BREAKTHRU', 'WINE MERCHANT']);
  eq('con UNKNOWN al final', w.getVendorsWithUnknown().slice(-1), ['UNKNOWN']);
  const mapeos = [{ vendor: 'southern', search_term: 'stn' }, { vendor: 'Loop', is_numeric: true }, { vendor: 'SOUTHERN', search_term: 'ST' }];
  const v = nuevo({ mapeos });
  eq('con mapeos: únicos, en mayúsculas, en su orden', v.getActiveVendors(), ['SOUTHERN', 'LOOP']);
  eq('inferVendor con mapeos', ['STN1', '123', 'BT9', ''].map(c => v.inferVendor(c)), ['SOUTHERN', 'LOOP', 'UNKNOWN', 'UNKNOWN']);
  const wb = cargar({ locacion: "Will's & Bill's", estado: { master: [{ item: 'A', code: '1', suggested: 1 }] } });
  eq("la llave de Will's & Bill's", leer(wb, 'STORAGE_KEY'), 'crown_inventory_v14_will_s_bill_s');
  eq('y lee SU estado', wb.state.master.map(r => r.item), ['A']);
}

// ── 6b ──────────────────────────────────────────────────────────────
// No Match (Unmatched): las ventanas de crear, enlazar e ignorar. Se
// congelaron al sacarlas del bloque a src/no-match.js (fase 2 de
// docs/plan-index.md): antes ninguna prueba las corría.
const CON_NM = Object.assign({}, ESTADO, { noMatches: [{ rawItem: 'Titos 1L', count: 3 }, { rawItem: 'Raro', count: 1 }] });
function conNoMatch(extra) {
  return cargar(Object.assign({
    estado: CON_NM,
    antes(w) {
      w.__borrados = [];
      w.BarStockNoMatchCloud = { deleteNoMatch(r) { w.__borrados.push(r); return Promise.resolve(); } };
      w.alert = () => {};
    }
  }, extra || {}));
}
grupo('6b. No Match: crear, enlazar, ignorar');
(async () => {
  const w = conNoMatch();
  const D = w.document, $ = (id) => D.getElementById(id);
  eq('se leen las dos líneas', w.state.noMatches.map(r => r.rawItem), ['Titos 1L', 'Raro']);
  w.openNoMatchModal(0);
  eq('crear: el nombre y lo contado de la línea', [$('nmName').value, $('nmOnHand').value], ['Titos 1L', '3']);
  ok('crear: la ventana se abre', !$('modalBg').classList.contains('hidden'));
  eq('y recuerda cuál', leer(w, 'currentNoMatchIndex'), 0);
  w.closeModal();
  ok('cerrar la esconde y olvida cuál', $('modalBg').classList.contains('hidden') && leer(w, 'currentNoMatchIndex') === null);
  w.openLinkModal(1);
  eq('enlazar: lo que dice arriba', $('linkRawLabel').textContent, 'No match: Raro | Imported count: 1');
  ok('enlazar: la ventana se abre', !$('linkModalBg').classList.contains('hidden'));
  eq('"Raro" no se parece a nada: lista vacía', $('linkSelect').options.length, 0);
  w.closeLinkModal();
  w.openLinkModal(1, 0);
  eq('con una sugerencia: la busca y la deja elegida', [$('linkSearch').value, $('linkSelect').value], ["Tito's Vodka", '0']);
  w.closeLinkModal();
  await w.ignoreNoMatch(0);
  eq('ignorar: se borra en la nube', w.__borrados, ['Titos 1L']);
  eq('y queda la otra', w.state.noMatches.map(r => r.rawItem), ['Raro']);
  const guardado = JSON.parse(w.localStorage.getItem(leer(w, 'STORAGE_KEY')));
  eq('y se guarda', guardado.noMatches.map(r => r.rawItem), ['Raro']);
  // ── 6c ────────────────────────────────────────────────────────────
  // Escanear una factura (Scan Price Invoice) se quitó en la fase 3 de
  // docs/plan-index.md: los precios llegan de MarginEdge y el escritorio
  // nuevo ya no lo ofrecía. Con él se fueron sus dos ventanas y la
  // librería de OCR que se descargaba en cada carga de la app.
  grupo('6c. Escanear una factura ya no está');
  {
    const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
    ok('ni el botón ni sus ventanas', !/id="(scanInvoiceBtn|invoiceScanModalBg|invoiceLinkModalBg)"/.test(html));
    ok('ni el módulo ni la librería de OCR', !/invoice-scan\.js|tesseract/i.test(html));
  }
  // ── 6d ────────────────────────────────────────────────────────────
  // Comparar dos órdenes. Congelado al sacarlo a src/order-compare.js.
  grupo('6d. Comparar dos órdenes');
  {
    const c = nuevo();
    const A = { items: [{ code: '1', item: 'Uno', finalOrder: 2 }, { code: '2', item: 'Dos', finalOrder: 3 }, { code: '', item: 'sin código', finalOrder: 1 }, { code: '4', item: 'Cuatro', finalOrder: 5 }] };
    const B = { items: [{ code: '1', item: 'Uno', finalOrder: 2 }, { code: '2', item: 'Dos', finalOrder: 6 }, { code: '', item: 'SIN  CÓDIGO', finalOrder: 0 }, { code: '3', item: 'Tres', finalOrder: 4 }] };
    const r = c.buildOrderComparison(A, B);
    eq('nuevo, quitado, cambiado e igual', ['added', 'removed', 'changed', 'unchanged'].map(k => r[k].map(x => x.item + ':' + x.diff)),
       [['Tres:4'], ['Cuatro:-5', 'sin código:-1'], ['Dos:3'], ['Uno:0']]);
    eq('la diferencia con signo', [c.fmtSigned(3), c.fmtSigned(-1.5), c.fmtSigned(0)], ['+3', '-1.50', '0']);
    c.toggleCompareSelection('a'); c.toggleCompareSelection('b'); c.toggleCompareSelection('c');
    eq('se eligen dos como mucho', leer(c, 'compareSelection'), ['a', 'b']);
    c.toggleCompareSelection('a');
    eq('tocar otra vez la suelta', leer(c, 'compareSelection'), ['b']);
  }
  // ── 6e ────────────────────────────────────────────────────────────
  // Exportar: lo que va en la orden de la semana y en el CSV de LOOP.
  // Congelado al sacarlo a src/order-export.js.
  grupo('6e. Exportar: la orden de la semana y el CSV de LOOP');
  {
    const x = cargar({ estado: ESTADO, antes(w) {
      w.__hoja = null; w.__alertas = [];
      w.XLSX = { utils: { json_to_sheet: (filas) => { w.__hoja = filas; return {}; }, sheet_to_csv: () => 'csv' } };
      w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
      w.alert = (m) => w.__alertas.push(m);
    } });
    x.HTMLAnchorElement.prototype.click = () => {};
    // Tal como sale hoy: lo colocado (Jameson) también va en la de la
    // semana, y un proveedor sin nada que pedir no sale.
    eq('la semana: cada proveedor con lo suyo y su total', x.getWeeklyOrderSections().map(sec => [sec.vendor, sec.items.map(i => i.item + ':' + i.quantity), sec.total]),
       [['LOOP', ["Tito's Vodka:15", 'Jameson Irish:3'], 18], ['SOUTHERN', ['Bulleit Bourbon:9'], 9], ['UNKNOWN', ['Mystery Amaro:2'], 2]]);
    ok('el CSV de LOOP sale', x.exportLoopCsvFromRows(x.state.master) === true);
    eq('sólo LOOP con código de números, y su cantidad', x.__hoja, [{ catRefId: '100200', Quantity: 15 }, { catRefId: '100300', Quantity: 3 }]);
    ok('sin nada de LOOP, avisa y no sale', x.exportLoopCsvFromRows([]) === false && x.__alertas.length === 1);
  }
  // ── 6f ────────────────────────────────────────────────────────────
  // Respaldos: sacar y meter. Congelado al sacarlo a src/data-tools.js.
  // importBackup y resetMaster REASIGNAN `state` (un let de state.js)
  // desde otro archivo: aquí se comprueba que el estado nuevo es el que
  // ven los demás.
  grupo('6f. Respaldos: sacar, meter y borrar el maestro');
  return (async () => {
    const r = cargar({ estado: ESTADO, antes(w) {
      w.__blobs = []; w.__nube = [];
      w.Blob = class { constructor(p) { w.__blobs.push(p.join('')); } };
      w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
      w.confirm = () => true; w.alert = () => {};
      w.BarStockInventoryCloud = {
        replaceInventoryMaster: (m, o) => { w.__nube.push('inventario:' + m.length + ':' + !!(o && o.force)); return Promise.resolve(); },
        deleteAllInventoryItems: () => { w.__nube.push('borrar-inventario'); return Promise.resolve(); },
        touchWeeklyReset: () => Promise.resolve()
      };
      w.BarStockNoMatchCloud = { replaceNoMatches: (l) => { w.__nube.push('nomatch:' + l.length); return Promise.resolve(); } };
      w.BarStockOrdersCloud = { replaceOrders: (l) => { w.__nube.push('ordenes:' + l.length); return Promise.resolve(); }, deleteAllOrders: () => { w.__nube.push('borrar-ordenes'); return Promise.resolve(); } };
    } });
    r.HTMLAnchorElement.prototype.click = () => {};
    r.exportBackup();
    const resp = JSON.parse(r.__blobs[0]);
    eq('el respaldo lleva el estado, los alias y su versión', [resp.version, resp.state.master.length, typeof resp.aliases, Object.keys(resp.priceAliases)], ['2.6.3', 7, 'object', ['byCode', 'byDesc']]);
    const nuevoEstado = { master: [{ item: 'Solo Uno', code: '9', onHand: 1, suggested: 2 }], noMatches: [], orderHistory: [] };
    await r.importBackup({ text: async () => JSON.stringify({ state: nuevoEstado, aliases: { X: 'SOLO UNO' } }) });
    eq('meter un respaldo cambia el estado que ven todos', leer(r, 'state.master.map(x => x.item)'), ['Solo Uno']);
    eq('y lo manda a la nube, con force', r.__nube, ['inventario:1:true', 'nomatch:0', 'ordenes:0']);
    eq('los alias, también', leer(r, 'aliases'), { X: 'SOLO UNO' });
    r.__nube.length = 0;
    await r.resetMaster();
    eq('borrar el maestro: la nube primero', r.__nube, ['borrar-inventario', 'nomatch:0', 'borrar-ordenes']);
    eq('y el estado queda vacío', leer(r, 'state.master.length'), 0);
  })().then(async () => {
  // ── 6g ────────────────────────────────────────────────────────────
  // Leer un archivo: el maestro y el conteo de la semana, con el
  // parecido de nombres que usan también No Match y las facturas.
  // Congelado al sacarlo a src/name-match.js y src/file-import.js. El
  // archivo no se lee de verdad: `parseFile` se cambia por lo que daría.
  grupo('6g. Importar: el maestro, el conteo y el parecido de nombres');
  const M = { master: [
    { item: "Tito's Vodka", code: '100200', onHand: 2.6, suggested: 18, value: 26.99, orderOverride: '' },
    { item: 'Bulleit Bourbon', code: 'ST0042', onHand: 2.59, suggested: 6, value: 22.40, orderOverride: 9 },
    { item: 'Jameson Irish', code: '100300', onHand: 1, suggested: 4, value: 0, orderOverride: '' },
    { item: 'Prosecco Nino', code: 'NVO77', onHand: 5, suggested: 3, value: 14, orderOverride: '' },
    { item: 'Bulleit Rye', code: 'ST0043', onHand: 1, suggested: 2, value: 20, orderOverride: '' }
  ] };
  const r = cargar({ estado: M, antes(w) {
    w.__nube = []; w.alert = () => {};
    w.BarStockInventoryCloud = { replaceInventoryMaster: (m) => { w.__nube.push('inventario:' + m.length); return Promise.resolve(); } };
    w.BarStockNoMatchCloud = { replaceNoMatches: (l) => { w.__nube.push('nomatch:' + l.length); return Promise.resolve(); } };
  } });
  eq('el parecido de nombres', [r.scoreMatch('TITOS VODKA', "Tito's Vodka"), r.scoreMatch('Bulleit', 'Bulleit Bourbon'), Math.round(r.scoreMatch('Irish Jameson Whiskey', 'Jameson Irish') * 1000), r.scoreMatch('', 'x')], [1, 0.92, 667, 0]);
  // El apóstrofo no parte una palabra: "TITO'S" es TITOS, no TITO y S. Con
  // él partido, "TITOS VODKA" contra "Tito's Vodka" daba 0.25 y un nombre
  // con apóstrofo y otra palabra no casaba (2026-12-04). También el
  // apóstrofo curvo del teléfono.
  eq('el apóstrofo, recto o curvo', [r.scoreMatch('TITOS HANDMADE', "Tito's Vodka"), r.scoreMatch("Maker’s Mark 46", "Maker's Mark"), r.bestMatch('TITOS HANDMADE VODKA 1L') && r.bestMatch('TITOS HANDMADE VODKA 1L').index],
     [1 / 3, 0.92, 0]);
  eq('el mejor parecido, y sin ninguno de 0.34', [r.bestMatch('Irish Jameson Whiskey').index, r.bestMatch('jameson whiskey')], [2, null]);
  eq('las columnas de un archivo', r.detectColumns({ 'Item Code': 1, 'Product': 2, 'Prev Count': 3, 'Current Count': 4, 'PAR': 5, 'Supplier': 6 }),
     { code: 'Item Code', item: 'Product', prevcount: 'Prev Count', onhand: 'Current Count', suggested: 'PAR', vendor: 'Supplier' });
  // "Item Code" lleva ITEM dentro pero es el código, no el nombre: con él
  // primero, el nombre de cada producto salía siendo su código (2026-12-04).
  eq('Item Code no es el nombre, en cualquier orden', [r.detectColumns({ 'Product Code': 1, 'Item Name': 2 }).item, r.detectColumns({ 'Item': 1, 'Item Code': 2 }).item, r.detectColumns({ 'Item Code': 1 }).item],
     ['Item Name', 'Item', undefined]);
  eq('un maestro leído: sin renglones vacíos, el proveedor del código', r.materializeMaster([{ Code: '', Item: '' }, { Code: 'ST9', Item: ' Aperol ', 'On Hand': '2.5', Suggested: '4', Vendor: '' }, { Code: '1', Item: '', 'On Hand': 1 }]),
     [{ code: 'ST9', item: 'Aperol', itemNorm: 'APEROL', onHand: 2.5, suggested: 4, vendor: 'SOUTHERN', value: 0, toOrder: 2, orderOverride: '' }]);
  eq('a qué fila va cada nombre del conteo', ['Bulleit', "TITO'S VODKA", 'Irish', 'nada de nada', 'Prosecco Nino'].map(x => r.resolveCountMatch(x)),
     [{ status: 'ambiguous', indices: [1, 4] }, { status: 'unique', index: 0 }, { status: 'unique', index: 2 }, { status: 'none' }, { status: 'unique', index: 3 }]);
  r.parseFile = async () => ({ rows: [{ Item: "TITO'S VODKA", Count: 5 }, { Item: 'Bulleit', Count: 3 }, { Item: 'Jameson', Count: '1' }, { Item: 'Nada', Count: 2 }, { Item: '', Count: 9 }], sheetName: 'S' });
  await r.importCountFile({ name: 'conteo.xlsx' });
  const p = leer(r, 'pendingImport');
  eq('el conteo, antes de aplicarlo', [p.matches, p.ambiguousMatches, p.noMatches, p.changes],
     [2, 1, [{ rawItem: 'Bulleit', count: 3, reason: 'Duplicate match in master' }, { rawItem: 'Nada', count: 2, reason: 'No match found' }],
      [{ item: "Tito's Vodka", oldOnHand: 2.6, newOnHand: 5, newToOrder: 13, vendor: 'LOOP' }]]);
  eq('la vista previa se abre con sus cifras', [r.document.getElementById('previewMatchesMetric').textContent, r.document.getElementById('previewModalBg').classList.contains('hidden')], ['2', false]);
  eq('y nada cambió todavía', leer(r, 'state.master[0].onHand'), 2.6);
  await r.applyPendingImport();
  eq('aplicado: el on hand y lo que pedir', leer(r, 'state.master.map(x => [x.item, x.onHand, x.toOrder])'),
     [["Tito's Vodka", 5, 13], ['Bulleit Bourbon', 2.59, 4], ['Jameson Irish', 1, 3], ['Prosecco Nino', 5, 0], ['Bulleit Rye', 1, 1]]);
  eq('lo que no casó va a Unmatched, y a la nube', [leer(r, 'state.noMatches.length'), leer(r, 'state.lastCountName'), r.__nube], [2, 'conteo.xlsx', ['inventario:5', 'nomatch:2']]);
  r.parseFile = async () => ({ rows: [{ Code: '100200', Item: "Tito's Vodka", 'On Hand': 7, Suggested: 10 }, { Code: 'ST50', Item: 'Nuevo', 'On Hand': 1, Suggested: 2 }], sheetName: 'IN' });
  r.__nube.length = 0;
  await r.loadMasterFile({ name: 'm.xlsx' });
  eq('un maestro nuevo conserva el precio de lo que ya estaba', leer(r, 'state.master.map(x => [x.item, x.value, x.onHand, x.vendor])'), [["Tito's Vodka", 26.99, 7, 'LOOP'], ['Nuevo', 0, 1, 'SOUTHERN']]);
  eq('su nombre y la nube', [leer(r, 'state.lastMasterName'), r.__nube], ['m.xlsx [IN]', ['inventario:2', 'nomatch:0']]);
  }).then(async () => {
  // ── 6h ────────────────────────────────────────────────────────────
  // Crear, editar, guardar y borrar un producto (los modales del
  // escritorio y bsSaveItemFields, que usan también el teléfono y el
  // alta). Congelado al sacarlo a src/item-save.js. Renombrar y borrar
  // van por BarStockItemEdit: aquí se apunta lo que se le pide.
  grupo('6h. Un producto: crearlo, editarlo, guardarlo y borrarlo');
  const P = { master: [
    { item: "Tito's Vodka", code: '100200', vendor: 'LOOP', onHand: 2.6, suggested: 18, value: 26.99, orderOverride: '' },
    { item: 'Bulleit Bourbon', code: 'ST0042', vendor: 'SOUTHERN', onHand: 2.59, suggested: 6, value: 22.40, orderOverride: 9 }
  ] };
  const r = cargar({ estado: P, antes(w) {
    w.__nube = []; w.__alertas = []; w.alert = (m) => w.__alertas.push(m); w.confirm = () => true;
    w.BarStockInventoryCloud = {
      createInventoryItem: (x) => { w.__nube.push(['crear', x]); return Promise.resolve(); },
      patchInventoryItem: (x) => { w.__nube.push(['patch', x]); return Promise.resolve(); },
      replaceInventoryMaster: (m) => { w.__nube.push(['todo', m.length]); return Promise.resolve(); }
    };
    w.BarStockItemEdit = {
      renombrar: async (row, o) => { w.__nube.push(['renombrar', row.item, o]); row.item = o.nombre; row.code = o.codigo; row.itemNorm = w.normalizeName(o.nombre); return { renamed: false }; },
      borrar: async (row) => { w.__nube.push(['borrar', row.item]); }
    };
  } });
  const $ = (id) => r.document.getElementById(id);
  r.openNewItemModal();
  eq('el modal nuevo se abre vacío, en UNKNOWN', [$('newItemModalBg').classList.contains('hidden'), $('newItemVendor').value, $('newItemName').value], [false, 'UNKNOWN', '']);
  $('newItemCode').value = 'ST77'; $('newItemName').value = 'Aperol'; $('newItemOnHand').value = '2'; $('newItemSuggested').value = '5'; $('newItemValue').value = '-3';
  await r.saveNewInventoryItem();
  eq('crear: el proveedor del código, ordenado por nombre, sin precio negativo', leer(r, 'state.master.map(x => [x.item, x.vendor, x.toOrder, x.value])'),
     [['Aperol', 'SOUTHERN', 3, 0], ['Bulleit Bourbon', 'SOUTHERN', 4, 22.4], ["Tito's Vodka", 'LOOP', 15, 26.99]]);
  eq('y a la nube, con lo que se escribió', r.__nube, [['crear', { code: 'ST77', item: 'Aperol', vendor: 'SOUTHERN', onHand: 2, suggested: 5, value: 0 }]]);
  $('newItemCode').value = ''; $('newItemName').value = 'aperol';
  await r.saveNewInventoryItem();
  eq('un nombre repetido no se crea', [r.__alertas, leer(r, 'state.master.length')], [['An item with the same code or item name already exists in Inventory.'], 3]);
  r.__nube.length = 0;
  r.openEditModal(2);
  eq('editar: el modal con lo de la fila', [$('editCode').value, $('editName').value, $('editVendor').value, $('editFinalOrder').value, leer(r, 'currentEditIndex')], ['100200', "Tito's Vodka", 'LOOP', '', 2]);
  $('editSuggested').value = '7'; $('editValue').value = '30'; $('editFinalOrder').value = '4';
  await r.saveEditedItem();
  eq('guardar sin renombrar: par, precio y la cantidad a mano', leer(r, 'state.master[2]'),
     { code: '100200', item: "Tito's Vodka", itemNorm: "TITO'S VODKA", onHand: 2.6, suggested: 7, vendor: 'LOOP', value: 30, toOrder: 4, orderOverride: 4 });
  eq('sólo un patch, y el modal se cierra', [r.__nube, leer(r, 'currentEditIndex')],
     [[['patch', { oldCode: '100200', oldItem: "Tito's Vodka", code: '100200', item: "Tito's Vodka", vendor: 'LOOP', onHand: 2.6, suggested: 7, value: 30 }]], null]);
  r.__nube.length = 0;
  r.openEditModal(0); $('editName').value = 'Aperol Aperitivo';
  await r.saveEditedItem();
  eq('renombrar va por BarStockItemEdit, y el patch con el nombre nuevo', r.__nube,
     [['renombrar', 'Aperol', { nombre: 'Aperol Aperitivo', codigo: 'ST77' }], ['patch', { oldCode: 'ST77', oldItem: 'Aperol Aperitivo', code: 'ST77', item: 'Aperol Aperitivo', vendor: 'SOUTHERN', onHand: 2, suggested: 5, value: 0 }]]);
  r.__nube.length = 0;
  eq('bsSaveItemFields: sólo par y precio, nunca el on hand', [await r.bsSaveItemFields(1, { suggested: '10', value: '-1' }), leer(r, 'state.master[1]')],
     [true, { code: 'ST0042', item: 'Bulleit Bourbon', itemNorm: 'BULLEIT BOURBON', onHand: 2.59, suggested: 10, vendor: 'SOUTHERN', value: 0, toOrder: 8, orderOverride: 9 }]);
  r.__nube.length = 0;
  await r.quickZeroSuggested(1);
  eq('par a 0: quita la cantidad a mano y reescribe la tabla', [leer(r, 'state.master[1].suggested'), leer(r, 'state.master[1].orderOverride'), r.__nube], [0, '', [['todo', 3]]]);
  r.__nube.length = 0;
  r.openEditModal(1); await r.deleteEditedItem();
  eq('borrar va por BarStockItemEdit y cierra el modal', [r.__nube, leer(r, 'currentEditIndex')], [[['borrar', 'Bulleit Bourbon']], null]);
  }).then(async () => {
  // ── 6i ────────────────────────────────────────────────────────────
  // Las categorías: el modal de una fila y la lista de Settings. Salieron
  // al final de src/auto-category.js, que carga DESPUÉS del bloque: aquí
  // se corre tras él, como en el index, y también sobre el código de
  // antes (donde auto-category no las define y no estorba).
  grupo('6i. Categorías: el modal, la lista de Settings y guardarlas');
  const C = { master: [
    { item: "Tito's Vodka", code: '100200', vendor: 'LOOP', onHand: 2.6, suggested: 18, value: 26.99, orderOverride: '', category: 'Vodka' },
    { item: 'Bulleit Bourbon', code: 'ST0042', vendor: 'SOUTHERN', onHand: 2.59, suggested: 6, value: 22.40, orderOverride: 9 }
  ] };
  const r = cargar({ estado: C, antes(w) {
    w.BARSTOCK_CONFIG = { LOCATION_NAME: 'DEVELOP', SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'k' };
    w.__pide = [];
    w.fetch = async (u, o) => { w.__pide.push([(o && o.method) || 'GET', String(u).replace('https://x.supabase.co', ''), o && o.body]); return { ok: true, json: async () => [{ id: 'L1' }] }; };
  } });
  correr(r, fs.readFileSync(path.join(__dirname, '..', 'src/auto-category.js'), 'utf8'), 'auto-category.js');
  const $ = (id) => r.document.getElementById(id);
  r.openCategoryModal(1);
  eq('el modal: el producto, su proveedor y su categoría', [$('categoryModalItem').textContent, $('categoryModalSelect').value, $('categoryModalBg').classList.contains('hidden')], ['Bulleit Bourbon · SOUTHERN', '', false]);
  $('categoryModalSelect').value = 'Whiskey & Bourbon';
  await r.saveCategoryFromModal();
  eq('guardar: la locación y un PATCH sólo de la categoría', r.__pide,
     [['GET', '/rest/v1/locations?name=eq.DEVELOP&select=id', undefined], ['PATCH', '/rest/v1/inventory_items?location_id=eq.L1&item_name=eq.Bulleit%20Bourbon', '{"category":"Whiskey & Bourbon"}']]);
  eq('y la fila de memoria, con el modal cerrado', [leer(r, 'state.master[1].category'), $('categoryModalBg').classList.contains('hidden')], ['Whiskey & Bourbon', true]);
  r.__pide.length = 0;
  r.renderCategorySettings();
  // Elegida, sólo la de Bulleit: la categoría no se guarda en el
  // navegador (loadState no la lee), la trae la nube.
  eq('la lista de Settings: una fila por producto, once categorías cada una', [$('catSettingsList').children.length, $('catSettingsList').querySelectorAll('option').length, $('catSettingsList').querySelectorAll('option[selected]').length], [2, 22, 1]);
  await r.saveCategoryInline("Tito's Vodka", '');
  eq('quitarla desde la lista la deja en null', [leer(r, 'state.master[0].category'), r.__pide[1]], [null, ['PATCH', "/rest/v1/inventory_items?location_id=eq.L1&item_name=eq.Tito's%20Vodka", '{"category":null}']]);  }).then(async () => {
  // ── 6j ────────────────────────────────────────────────────────────
  // El modo focus de una sección. Salió al final de src/sections.js
  // (que lo usa al cambiar de sección), que carga DESPUÉS del bloque:
  // aquí se corre tras él, como en el index.
  grupo('6j. El modo focus: entrar, el seguro de 300 ms y salir');
  const r = cargar({ estado: { master: [] } });
  correr(r, fs.readFileSync(path.join(__dirname, '..', 'src/sections.js'), 'utf8'), 'sections.js');
  const d = r.document, sec = d.getElementById('inventorySection');
  r.toggleFocusMode('inventorySection', 'Inventory');
  eq('entrar: la sección a pantalla completa, lo demás escondido',
     [sec.style.position, d.body.style.overflow, d.querySelector('.bs-header').style.display, d.querySelectorAll('.wrap > [data-fh]').length, leer(r, '_focusSectionId'), d.getElementById('focusModeLabel').textContent, sec.querySelector('.focus-max-btn').title],
     ['fixed', 'hidden', 'none', 10, 'inventorySection', 'Inventory', 'Exit focus mode']);
  r.toggleFocusMode('inventorySection', 'Inventory');
  eq('otro toque antes de 300 ms no hace nada', leer(r, '_focusSectionId'), 'inventorySection');
  r.exitFocusMode();
  eq('salir lo deja todo como estaba', [sec.style.position, d.body.style.overflow, d.querySelectorAll('[data-fh]').length, leer(r, '_focusSectionId'), sec.querySelector('.focus-max-btn').title], ['', '', 0, null, 'Focus mode']);  }).then(async () => {
  // ── 6k ────────────────────────────────────────────────────────────
  // Cómo se ve un proveedor (su pastilla, su punto, sus selects) y
  // volver a deducirlo de su código. Congelado al sacarlo a
  // src/vendor-rules.js.
  grupo('6k. Proveedores: los selects, la pastilla, el color y reasignarlos');
  const r = cargar({ estado: { master: [
    { item: 'A', code: 'ST1', vendor: 'LOOP', onHand: 1, suggested: 2 },
    { item: 'B', code: '1002', vendor: 'LOOP', onHand: 1, suggested: 2 } ] },
    antes(w) { w.__nube = []; w.BarStockInventoryCloud = { replaceInventoryMaster: (m) => { w.__nube.push(m.length); return Promise.resolve(); } }; } });
  const d = r.document;
  r.fillVendorSelect('editVendor', { valor: 'ACME' });
  eq('un proveedor que no está en la lista se añade y se elige', [[...d.getElementById('editVendor').options].map(o => [o.value, o.textContent]), d.getElementById('editVendor').value],
     [[['LOOP', 'LOOP'], ['SOUTHERN', 'SOUTHERN'], ['BREAKTHRU', 'BREAKTHRU'], ['WINE MERCHANT', 'WINE MERCHANT'], ['UNKNOWN', 'UNKNOWN'], ['ACME', 'ACME (not in vendor list)']], 'ACME']);
  r.fillVendorSelect('vendorFilter', { conAll: true });
  eq('el filtro lleva ALL primero', [...d.getElementById('vendorFilter').options].map(o => o.value), ['ALL', 'LOOP', 'SOUTHERN', 'BREAKTHRU', 'WINE MERCHANT', 'UNKNOWN']);
  eq('la pastilla: los conocidos por clase, los demás con su color', [r.badge('LOOP'), r.badge('Acme Wines')],
     ['<span class="pill loop">LOOP</span>', '<span class="pill" style="background:hsla(300, 70%, 50%, 0.18);color:hsl(300, 75%, 75%);border-color:hsla(300, 70%, 50%, 0.35)">Acme Wines</span>']);
  eq('el punto de color', [r.vendorDotColor('wine'), r.vendorDotColor('Acme')], ['#e879f9', 'hsl(218, 75%, 75%)']);
  await r.reapplyVendorMapping();
  eq('reasignar por el código, y a la nube', [leer(r, 'state.master.map(x => x.vendor)'), r.__nube], [['SOUTHERN', 'LOOP'], [2]]);
  r.fillAllVendorSelects();
  // editVendor conserva ACME, que tenía elegido: se rellena con lo de antes.
  eq('todos los selects de proveedor', ['vendorFilter', 'newItemVendor', 'editVendor', 'nmVendor'].map(id => d.getElementById(id).options.length), [6, 5, 6, 5]);  }).then(async () => {
  // ── 6l ────────────────────────────────────────────────────────────
  // El panel de órdenes del escritorio de antes (vspPanel): el resumen,
  // un proveedor, "colocada" comprobada contra el historial, lo excluido
  // y el panel de un producto. Congelado al sacarlo a
  // src/vendor-panel.js. Se compara el texto, no el HTML.
  grupo('6l. El panel de órdenes de antes: resumen, proveedor, colocada y excluidos');
  const T = (el) => el.textContent.replace(/\s+/g, ' ').trim();
  const r = cargar({ estado: { master: [
    { item: "Tito's Vodka", code: '100200', onHand: 2.6, suggested: 18, value: 26.99, orderOverride: '' },
    { item: 'Bulleit Bourbon', code: 'ST0042', onHand: 2.59, suggested: 6, value: 22.40, orderOverride: 9 },
    { item: 'Jameson Irish', code: '100300', onHand: 1, suggested: 4, value: 0, orderOverride: 0 },
    { item: 'Prosecco Nino', code: 'NVO77', onHand: 5, suggested: 3, value: 14, orderOverride: '' } ],
    orderHistory: [{ id: 'o1', vendor: 'LOOP', createdAt: '2026-11-20T12:00:00Z', subtotal: 300, totalUnits: 12, items: [{ item: 'X', finalOrder: 12 }] }] } });
  const $ = (id) => r.document.getElementById(id);
  r.setVendorTab('ALL');
  eq('ALL: el subtotal de cada proveedor y el total', T($('vspPanelBody')), 'LOOP$404.85SOUTHERN$201.60Total$606.45');
  r.setVendorTab('LOOP');
  eq('un proveedor: líneas, botellas, excluidos y contra la última orden',
     [T($('vspPanelBody')), T($('vspPanelHeader')), !!$('vspPlaceBtn')],
     ['Items1 Bottles15 Excluded 1 Last order $300.00 12 btl · Nov 20 +$104.85 vs last order Subtotal $404.85 Place & send', 'LOOP', true]);
  eq('las filas de la orden, su nombre y si se puede colocar', [r.getCurrentVendorRows().map(x => x.item), r.vendorLabel(), r.getActiveVendorTab(), r.canPlaceOrder()], [["Tito's Vodka"], 'LOOP', 'LOOP', true]);
  r.setVendorTab('UNKNOWN');
  eq('UNKNOWN no se coloca', r.canPlaceOrder(), false);
  r.setVendorTab('LOOP');
  r.sessionStorage.setItem('vsp_placed_LOOP', '__pending__'); r.renderVendorPanel();
  eq('colocando', [T($('vspPanelBody')), r.placedOrderThisCycle('LOOP')], ['Placing order...', '__pending__']);
  r.sessionStorage.setItem('vsp_placed_LOOP', 'nada');
  eq('una marca sin orden se tira', [r.placedOrderThisCycle('LOOP'), r.sessionStorage.getItem('vsp_placed_LOOP')], [null, null]);
  r.sessionStorage.setItem('vsp_placed_LOOP', 'o1'); r.renderVendorPanel();
  eq('colocada', T($('vspPanelBody')), 'Order placed 1 items · 12 btl · $300.00');
  r.sessionStorage.removeItem('vsp_placed_LOOP');
  eq('la marca de precio registrado', [r.orderingBadgeCell(leer(r, 'state.master[0]')), r.orderingBadgeCell({ item: 'Jameson Irish', value: 0 }), r.hasRegisteredValueForOrdering({ code: '100200' })],
     ['<span class="verified-badge" title="Price registered">✓</span>', '<span class="verified-placeholder" aria-hidden="true"></span>', true]);
  r.openExcludedModal('LOOP');
  eq('los excluidos: cantidad a mano 0 con algo que pedir', [T($('excludedItemsList')), $('excludedItemsModalBg').classList.contains('hidden')], ['Jameson Irish TO ORDER: 3 Restore', false]);
  await r.openVendorItemPanel(0);
  eq('el panel de un producto', [T($('vspPanelHeader')), T($('vspPanelBody'))],
     ["Tito's Vodka", '14% IN STOCK ON HAND2.60 SUGGESTED18 AVG/WK— Optimal par— StatusObserving Trend— UNIT PRICE$26.99 ORDER COST$404.85 Final order qty Auto']);
  await r.openVendorItemPanel(0);
  eq('otro toque vuelve al resumen', T($('vspPanelBody')).slice(0, 16), 'Items1 Bottles15');  }).then(async () => {
  // ── 6m ────────────────────────────────────────────────────────────
  // El panel de un producto en el Inventory de antes, "Received", aplicar
  // el par de Pour·IQ y esconder AVG/WK. Congelado al sacarlo a
  // src/inventory-panel.js (render() lee sus dos variables).
  grupo('6m. El panel de Inventory de antes: abrir, cerrar, Received, el par y AVG/WK');
  const T = (el) => el.textContent.replace(/\s+/g, ' ').trim();
  const r = cargar({ estado: { master: [
    { item: "Tito's Vodka", code: '100200', onHand: 2.6, suggested: 18, value: 26.99, orderOverride: '' },
    { item: 'Bulleit Bourbon', code: 'ST0042', onHand: 2.59, suggested: 6, value: 22.40, orderOverride: 9 } ] },
    antes(w) {
      w.__iv = 0; w.BarStockInventoryValue = { render() { w.__iv++; } };
      w.__si = []; w.BarStockStockIn = { open(r, cb) { w.__si.push(r.item); cb(true); } };
      w.BarStockProductWeeks = { semanas: async () => [], aplicarPar: async (r, t) => { r.suggested = t; } };
    } });
  const $ = (id) => r.document.getElementById(id);
  await r.openInvPanel(1);
  eq('abrir: la fila marcada y el panel con su producto',
     [leer(r, '_invSelectedIdx'), r.document.querySelectorAll('#inventoryBody tr.inv-row-selected').length, T($('invPanelBody')).slice(0, 120)],
     [1, 1, 'Bulleit Bourbon ST0042 No category ON HAND2.59 SUGGESTED6 AVG/WK— Optimal par— StatusObserving Trend— Data— LAST WEEKS N']);
  const iv = r.__iv; await r.openInvPanel(1);
  eq('otro toque vuelve al resumen del anaquel', [leer(r, '_invSelectedIdx'), r.__iv - iv], [null, 1]);
  r.openStockIn(0);
  eq('Received abre lo suyo con el producto', r.__si, ["Tito's Vodka"]);
  r.toggleAvgWkColumn();
  eq('esconder AVG/WK', [leer(r, '_avgWkHidden'), $('avgWkHeader').style.color, r.document.querySelectorAll('#inventoryBody .ti-eye-off').length], [true, 'rgb(245, 158, 11)', 2]);
  r.toggleAvgWkColumn();
  eq('y volverlo a enseñar', leer(r, '_avgWkHidden'), false);
  await r.applyInvPourIq(0, 12); await new Promise((x) => setTimeout(x, 80));
  eq('aplicar el par de Pour·IQ y volver a abrir el panel', [leer(r, 'state.master[0].suggested'), leer(r, '_invSelectedIdx')], [12, 0]);  }).then(async () => {
  // ── 6n ────────────────────────────────────────────────────────────
  // render(): lo que pinta en el escritorio de antes (Inventory, la tabla
  // de la orden, Unmatched), el color de "to order" y el filtro de
  // proveedor de Inventory. Congelado al sacarlo a src/render.js. Se
  // compara el texto de cada fila.
  grupo('6n. render(): Inventory, la orden, Unmatched y el filtro');
  const T = (el) => el.textContent.replace(/\s+/g, ' ').trim();
  const filas = (el) => [...el.children].map(T);
  const r = cargar({ estado: { master: [
    { item: "Tito's Vodka", code: '100200', onHand: 2.6, suggested: 18, value: 26.99, orderOverride: '' },
    { item: 'Bulleit Bourbon', code: 'ST0042', onHand: 2.59, suggested: 6, value: 22.40, orderOverride: 9 },
    { item: 'Prosecco Nino', code: 'NVO77', onHand: 5, suggested: 3, value: 14, orderOverride: '' } ],
    noMatches: [{ rawItem: 'TITOS VODKA 1L', count: 2 }, { rawItem: 'zzz', count: 1 }], lastMasterName: 'm.xlsx' } });
  const $ = (id) => r.document.getElementById(id);
  r.render();
  eq('las pestañas de proveedor', [T($('inventoryVendorTabs')), T($('vendorTabs'))], ['ALLLOOPSOUTHERNBREAKTHRUWINE MERCHANTUNKNOWN', 'ALLLOOPSOUTHERNBREAKTHRUWINE MERCHANTUNKNOWN']);
  eq('Inventory: una fila por producto', filas($('inventoryBody')),
     ["100200Tito's VodkaLOOP2.601815$26.99", 'ST0042Bulleit BourbonSOUTHERN2.5964$22.40', 'NVO77Prosecco NinoWINE MERCHANT530$14.00']);
  eq('la orden: lo que hay que pedir, con su resumen', [filas($('vendorBody')), T($('vendorSummary'))],
     [["LOOP✓Tito's Vodka2.601815Auto", 'SOUTHERN✓Bulleit Bourbon2.5964Auto'], 'Current list: 2 codes | 24 bottles | 1 edited']);
  // "TITOS VODKA 1L" ya sugiere Tito's Vodka: con el apóstrofo partiendo
  // la palabra salía sin sugerencia (2026-12-04).
  eq('Unmatched', filas($('noMatchBody')), ["TITOS VODKA 1L2Tito's Vodka (92% match)Create ItemLink ExistingLink SuggestedIgnore", 'zzz1No suggestionCreate ItemLink ExistingIgnore']);
  eq('el color de "to order"', [r.toOrderClass(1, 10, 1), r.toOrderClass(5, 10, 5), r.toOrderClass(0, 10, 9), r.toOrderClass(1, 0, 0)], ['toorder-high', 'toorder-mid', 'toorder-low', 'toorder-low']);
  r.setInventoryVendorFilter('SOUTHERN');
  eq('el filtro de proveedor', [filas($('inventoryBody')), $('vendorFilter').value, leer(r, 'invVendorFilter')], [['ST0042Bulleit Bourbon2.5964$22.40'], 'SOUTHERN', 'SOUTHERN']);
  $('searchInput').value = 'tito'; r.setInventoryVendorFilter('ALL');
  eq('y la búsqueda', $('inventoryBody').children.length, 1);
  $('searchInput').value = 'nada'; r.render();
  eq('sin nada que enseñar', T($('inventoryBody')), 'No inventory loaded.');
  // Con el armazón del escritorio (body.dk, que desk-shell pone también en
  // el teléfono) la tabla de Inventory de antes va en display: none
  // (desk-inventory.css): render() no la pinta. Paso 1 de "Quitar la
  // estructura vieja de Inventory" (CLAUDE.md, 2026-12-05). La orden de
  // antes y Unmatched sí: el escritorio aún le hace clic a sus botones.
  $('searchInput').value = ''; $('inventoryBody').innerHTML = ''; $('inventoryVendorTabs').innerHTML = '';
  $('vendorBody').innerHTML = ''; $('noMatchBody').innerHTML = '';
  r.document.body.classList.add('dk'); r.render();
  eq('con .dk, Inventory de antes no se pinta', [$('inventoryBody').innerHTML, $('inventoryVendorTabs').innerHTML], ['', '']);
  eq('con .dk, la orden y Unmatched sí', [filas($('vendorBody')).length, filas($('noMatchBody')).length], [2, 2]);
  r.document.body.classList.remove('dk'); r.render();
  eq('sin .dk, vuelve a pintarse', filas($('inventoryBody')).length, 3);

  // Sin la tabla de Inventory de antes en el HTML (paso 3 de "Quitar la
  // estructura vieja de Inventory", 2026-12-05): render.js enganchaba sus
  // campos al cargar sin mirar si existían, y sin ellos la carga reventaba
  // y render() también. La orden de antes y Unmatched siguen pintándose.
  grupo('6n2. render() sin la tabla de Inventory de antes');
  let r2 = null, err2 = null;
  try {
    r2 = cargar({ estado: { master: [
      { item: "Tito's Vodka", code: '100200', onHand: 2.6, suggested: 18, value: 26.99, orderOverride: '' } ], noMatches: [{ rawItem: 'zzz', count: 1 }] },
      antes(w) { ['inventoryVendorTabs', 'searchInput', 'vendorFilter', 'inventoryBody', 'invItemPanel'].forEach(id => { const el = w.document.getElementById(id); if (el) el.remove(); }); } });
  } catch (e) { err2 = e; }
  eq('la carga no revienta', err2 ? String(err2.message || err2) : '', '');
  let err3 = null;
  if (r2) { try { r2.render(); r2.setInventoryVendorFilter('LOOP'); } catch (e) { err3 = e; } }
  eq('render() y el filtro tampoco', err3 ? String(err3.message || err3) : (r2 ? '' : 'sin cargar'), '');
  eq('la orden y Unmatched se pintan igual', r2 ? [filas(r2.document.getElementById('vendorBody')).length, filas(r2.document.getElementById('noMatchBody')).length] : null, [1, 1]);
  }).then(async () => {
  // ── 6o ────────────────────────────────────────────────────────────
  // Settings › Copy prices: elegir otra locación, cuántos cambian y
  // copiarlos. Congelado al sacarlo a src/copy-prices.js. La red es de
  // mentira: se apunta lo que se pide.
  grupo('6o. Copy prices: la lista de locaciones, la vista previa y copiar');
  const r = cargar({ estado: { master: [
    { item: "Tito's Vodka", code: '100200', onHand: 2.6, suggested: 18, value: 26.99, orderOverride: '' },
    { item: 'Bulleit Bourbon', code: 'ST0042', onHand: 2.59, suggested: 6, value: 0, orderOverride: 9 },
    { item: 'Nuevo', code: 'X', onHand: 1, suggested: 1, value: 3, orderOverride: '' } ] },
    antes(w) {
      w.BARSTOCK_CONFIG = { LOCATION_NAME: 'DEVELOP', SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'k' };
      w.__pide = [];
      w.fetch = async (u, o) => {
        u = String(u).replace('https://x.supabase.co', ''); w.__pide.push([(o && o.method) || 'GET', u, o && o.body]);
        let d = [];
        if (u.startsWith('/rest/v1/locations?select=id,name')) d = [{ id: 'L1', name: 'DEVELOP' }, { id: 'L2', name: 'Crown Tavern' }];
        else if (u.startsWith('/rest/v1/inventory_items?location_id=eq.L2')) {
          // Más de 1000 productos en la de origen: PostgREST da 1000 por
          // página y Tito's y Bulleit están en la segunda. Sin paginar no
          // se copiaban (docs/plan-index.md, sección 3).
          const todo = Array.from({ length: 1000 }, (_, i) => ({ item_name: 'Relleno ' + i, value: 1 }))
            .concat([{ item_name: "TITO'S VODKA", value: 24 }, { item_name: 'Bulleit Bourbon ', value: '31.5' }, { item_name: 'Otra', value: 9 }, { item_name: 'Nuevo', value: 0 }]);
          const lim = /limit=(\d+)/.exec(u), off = /offset=(\d+)/.exec(u);
          d = lim ? todo.slice(+(off ? off[1] : 0), +(off ? off[1] : 0) + Math.min(1000, +lim[1])) : todo.slice(0, 1000);
        }
        else if (u.startsWith('/rest/v1/locations?name=eq.DEVELOP')) d = [{ id: 'L1' }];
        return { ok: true, json: async () => d };
      };
    } });
  const $ = (id) => r.document.getElementById(id);
  await r.initCopyPricesPanel();
  eq('las demás locaciones', [...$('copyPricesSource').options].map(o => [o.value, o.textContent]), [['', 'Select a location...'], ['L2', 'Crown Tavern']]);
  $('copyPricesSource').value = 'L2'; await $('copyPricesSource').onchange();
  eq('la vista previa: por nombre sin mayúsculas, sólo precios de más de 0', [$('copyPricesPreview').textContent, $('copyPricesBtn').disabled], ['2 items will be updated out of 3 in this location.', false]);
  r.__pide.length = 0;
  await r.executeCopyPrices();
  eq('copiar: los precios en memoria', leer(r, 'state.master.map(x => [x.item, x.value])'), [["Tito's Vodka", 24], ['Bulleit Bourbon', 31.5], ['Nuevo', 3]]);
  eq('y un PATCH por producto, sólo del precio', r.__pide.filter(x => x[0] === 'PATCH'),
     [['PATCH', "/rest/v1/inventory_items?location_id=eq.L1&item_name=eq.Tito's%20Vodka", '{"value":24}'], ['PATCH', '/rest/v1/inventory_items?location_id=eq.L1&item_name=eq.Bulleit%20Bourbon', '{"value":31.5}']]);
  eq('lo dice', [$('copyPricesBtn').textContent, $('copyPricesPreview').textContent], ['✓ 2 prices copied', 'Done — 2 item prices updated successfully.']);
  // Si la lectura de la de origen falla, no se copia nada y se dice.
  r.__pide.length = 0;
  const f0 = r.fetch;
  r.fetch = async (u, o) => String(u).includes('inventory_items?location_id=eq.L2') ? { ok: false, text: async () => 'boom', json: async () => ({}) } : f0(u, o);
  $('copyPricesBtn').dataset.srcLocationId = 'L2';
  await r.executeCopyPrices();
  eq('si no se puede leer la de origen: ningún PATCH y lo dice', [r.__pide.filter(x => x[0] === 'PATCH').length, $('copyPricesPreview').textContent, $('copyPricesBtn').textContent], [0, 'Could not read that location: boom', 'Copy prices']);
  });
})().then(() => {
// ── 7 ───────────────────────────────────────────────────────────────
grupo('7. La red atrapa un cambio (código roto a propósito)');
return (async () => {
  const roto = (de, a) => nuevo({ cambiar: (s) => { if (!s.includes(de)) throw new Error('no está: ' + de); return s.replace(de, a); } });
  const a = roto('return frac >= 0.60 ?', 'return frac >= 0.50 ?');
  ok('redondear en 0.50 en vez de 0.60 se nota', a.roundOnHand(2.55) !== 2);
  const b = roto('return shouldShow && r.vendor === vendor && !isRowPlaced(r);', 'return shouldShow && r.vendor === vendor;');
  ok('olvidar lo colocado se nota', b.getOrderRowsForVendor('LOOP').length !== 1);
  const c = roto('const qty = effectiveFinalOrder(row);', 'const qty = parseNum(row.toOrder);');
  ok('un subtotal que ignora la cantidad a mano se nota',
     Math.round(c.computeOrderSubtotal(c.state.master) * 100) / 100 !== 626.45);
  const d = roto("return !!v && v !== 'UNKNOWN' && v !== 'ALL';", "return !!v && v !== 'ALL';");
  ok('dejar cantidad a mano en UNKNOWN se nota', d.getEffectiveOrder(d.state.master[4]) !== 2);
  const e = conNoMatch({ cambiar: (s) => { const de = 'state.noMatches.splice(index,1);'; if (!s.includes(de)) throw new Error('no está: ' + de); return s.replace(de, ''); } });
  await e.ignoreNoMatch(0);
  ok('ignorar sin quitar la línea se nota', e.state.noMatches.length !== 1);
  const h = roto('if(compareSelection.length >= 2){', 'if(compareSelection.length >= 3){');
  h.toggleCompareSelection('a'); h.toggleCompareSelection('b'); h.toggleCompareSelection('c');
  ok('dejar elegir tres órdenes se nota', leer(h, 'compareSelection').length !== 2);
  const k = cargar({ estado: ESTADO, antes(w) { w.XLSX = { utils: { json_to_sheet: (f) => { w.__hoja = f; return {}; }, sheet_to_csv: () => '' } }; w.URL.createObjectURL = () => ''; w.URL.revokeObjectURL = () => {}; },
    cambiar: (s) => { const de = "String(r.vendor||'').toUpperCase() === 'LOOP' && /^\\d+$/"; if (!s.includes(de)) throw new Error('no está: ' + de); return s.replace(de, "/^\\d+$/"); } });
  k.HTMLAnchorElement.prototype.click = () => {};
  k.exportLoopCsvFromRows(k.state.master.concat([{ vendor: 'SOUTHERN', code: '555', item: 'Z', finalOrder: 4 }]));
  ok('mandar a LOOP lo de otro proveedor se nota', k.__hoja.length !== 2);
  const m = cargar({ estado: ESTADO, cambiar: (s) => { const de = 'return bestScore >= 0.34 ?'; if (!s.includes(de)) throw new Error('no está: ' + de); return s.replace(de, 'return bestScore >= 0.3 ?'); } });
  ok('un umbral de parecido más bajo se nota', m.bestMatch('jameson whiskey') !== null);
  const empate = { master: [{ item: 'Old Forester Bourbon', code: '1', onHand: 1, suggested: 1 }, { item: 'Old Forester Rye', code: '2', onHand: 1, suggested: 1 }] };
  ok('dos igual de parecidos, hoy dudosos', cargar({ estado: empate }).resolveCountMatch('Old Forester 86').status === 'ambiguous');
  const n = cargar({ estado: empate, cambiar: (s) => { const de = "if(top.length === 1) return {status:'unique', index: top[0].idx, score: topScore};"; if (!s.includes(de)) throw new Error('no está: ' + de); return s.replace(de, "return {status:'unique', index: top[0].idx, score: topScore};"); } });
  ok('elegir uno entre dos igual de parecidos se nota', n.resolveCountMatch('Old Forester 86').status !== 'ambiguous');
  const q = cargar({ estado: ESTADO, antes(w) { w.alert = () => {}; w.BarStockInventoryCloud = { patchInventoryItem: (x) => { w.__patch = x; return Promise.resolve(); } }; },
    cambiar: (s) => { const de = 'const onHand    = parseNum(row.onHand);'; if (!s.includes(de)) throw new Error('no está: ' + de); return s.replace(de, 'const onHand    = campos.onHand !== undefined ? parseNum(campos.onHand) : parseNum(row.onHand);'); } });
  await q.bsSaveItemFields(0, { onHand: 9 });
  ok('dejar que bsSaveItemFields escriba el on hand se nota', q.__patch.onHand !== 2.6);
  const u = cargar({ estado: ESTADO, antes(w) { w.alert = () => {}; }, cambiar: (s) => { const de = '  if(duplicate){'; if (!s.includes(de)) throw new Error('no está: ' + de); return s.replace(de, '  if(false){'); } });
  u.document.getElementById('newItemName').value = "Tito's Vodka";
  await u.saveNewInventoryItem();
  ok('crear un repetido se nota', u.state.master.filter(x => x.item === "Tito's Vodka").length !== 1);
  {
    const de = 'state.master[idx].category = category;';
    const ac = fs.readFileSync(path.join(__dirname, '..', 'src/auto-category.js'), 'utf8');
    const c = cargar({ estado: ESTADO, antes(w) { w.BARSTOCK_CONFIG = { LOCATION_NAME: 'DEVELOP', SUPABASE_URL: 'u', SUPABASE_KEY: 'k' }; w.fetch = async () => ({ json: async () => [{ id: 'L1' }] }); },
      cambiar: (s) => s.includes(de) ? s.replace(de, '') : s });
    // Donde esté (el bloque antes de moverlo, auto-category después).
    correr(c, ac.includes(de) ? ac.replace(de, '') : ac, 'auto-category.js');
    if (!(ac.includes(de) || require('./cargar-index').delIndex().includes(de))) throw new Error('no está: ' + de);
    c.openCategoryModal(0); c.document.getElementById('categoryModalSelect').value = 'Gin';
    await c.saveCategoryFromModal();
    ok('guardar la categoría sin ponerla en memoria se nota', c.state.master[0].category !== 'Gin');
  }
  {
    const de = "document.querySelectorAll('[data-fh]').forEach(el => { el.style.display = ''; delete el.dataset.fh; });";
    const se = fs.readFileSync(path.join(__dirname, '..', 'src/sections.js'), 'utf8');
    if (!(se.includes(de) || require('./cargar-index').delIndex().includes(de))) throw new Error('no está: ' + de);
    const f = cargar({ estado: { master: [] }, cambiar: (s) => s.includes(de) ? s.replace(de, '') : s });
    correr(f, se.includes(de) ? se.replace(de, '') : se, 'sections.js');
    f.enterFocusMode('inventorySection', 'Inventory'); f.exitFocusMode();
    ok('salir sin devolver lo escondido se nota', f.document.querySelectorAll('[data-fh]').length !== 0);
  }
  const vd = roto("'WINE MERCHANT':'#e879f9','WINE':'#e879f9'", "'WINE MERCHANT':'#e879f9'");
  ok('olvidar el color de WINE se nota', vd.vendorDotColor('wine') === '#e879f9' ? false : true);
  const fo = roto('row.orderOverride = Math.max(0, parseNum(value));', 'row.orderOverride = parseNum(value);');
  fo.updateFinalOrder(0, -3);
  ok('una cantidad a mano negativa se nota', fo.state.master[0].orderOverride !== 0);
  const cp = roto('if (!o || fuera) { sessionStorage.removeItem(k); return null; }', 'if (!o || fuera) { return null; }');
  cp.sessionStorage.setItem('vsp_placed_LOOP', 'nada'); cp.placedOrderThisCycle('LOOP');
  ok('dejar la marca de una orden que no existe se nota', cp.sessionStorage.getItem('vsp_placed_LOOP') !== null);
  const av = roto('  _avgWkHidden = !_avgWkHidden;', '');
  av.toggleAvgWkColumn();
  ok('un AVG/WK que no se esconde se nota', av.document.querySelectorAll('#inventoryBody .ti-eye-off').length === 0);
  {
    // Lo urgente (0 de 2) va antes que lo que pide más (5 de 10).
    const U = { master: [{ item: 'Grande', code: '100200', onHand: 5, suggested: 10, value: 1, orderOverride: '' }, { item: 'Urgente', code: '100300', onHand: 0, suggested: 2, value: 1, orderOverride: '' }] };
    const orden = (w) => { w.render(); return [...w.document.getElementById('vendorBody').children].map(t => t.dataset.idx).join(); };
    const de = 'if (urgA !== urgB) return urgA - urgB;';
    ok('lo urgente primero, hoy', orden(cargar({ estado: U })) === '1,0');
    ok('ordenar la orden sin la urgencia se nota', orden(cargar({ estado: U, cambiar: (s) => { if (!s.includes(de)) throw new Error('no está: ' + de); return s.replace(de, ''); } })) !== '1,0');
  }
  {
    const de = 'const price = srcMap.get(row.item.toLowerCase().trim());';
    const cp2 = cargar({ estado: { master: [{ item: "Tito's Vodka", code: '1', onHand: 1, suggested: 2, value: 26.99 }] },
      antes(w) { w.BARSTOCK_CONFIG = { LOCATION_NAME: 'DEVELOP', SUPABASE_URL: 'u', SUPABASE_KEY: 'k' };
        w.fetch = async (u) => ({ json: async () => (String(u).includes('select=item_name,value') ? [{ item_name: "TITO'S VODKA", value: 24 }] : [{ id: 'L1' }]) }); },
      cambiar: (s) => { if (!s.includes(de)) throw new Error('no está: ' + de); return s.replace(de, 'const price = srcMap.get(row.item);'); } });
    cp2.document.getElementById('copyPricesBtn').dataset.srcLocationId = 'L2';
    await cp2.executeCopyPrices();
    ok('copiar sin igualar mayúsculas se nota', cp2.state.master[0].value !== 24);
  }
  {
    // Al cargar, reconcileLoadedMaster rehace toOrder con computeToOrder: un
    // toOrder viejo guardado en el navegador no puede sobrevivir a la carga.
    const de = '      vendor,\n      toOrder: computeToOrder(onHand, suggested),';
    const r = cargar({ estado: { master: [{ item: 'A', code: '1', onHand: 1, suggested: 3, toOrder: 99 }] },
      cambiar: (s) => { if (!s.includes(de)) throw new Error('no está: ' + de); return s.replace(de, '      vendor,'); } });
    ok('cargar sin rehacer toOrder se nota', leer(r, 'state.master[0].toOrder') === 99);
    const b = cargar({ estado: { master: [{ item: 'A', code: '1', onHand: 1, suggested: 3, toOrder: 99 }] } });
    ok('al cargar, toOrder se rehace', leer(b, 'state.master[0].toOrder') === 2);
  }
  {
    // Las fechas del historial de órdenes: el grupo de un día y la hora de
    // una orden, como las enseña Sent de antes y la comparación.
    const h = cargar({ estado: { master: [] } });
    const g = h.formatHistoryGroupDate('2026-11-30T15:00:00Z');
    const d = h.formatHistoryDate('2026-11-30T15:00:00Z');
    ok('el día del historial va con el mes entero', /November/.test(g) && /2026/.test(g));
    ok('la hora del historial va con el mes corto y la hora', /Nov/.test(d) && !/November/.test(d) && /\d:\d\d/.test(d));
    const de = "{year:'numeric',month:'long',day:'numeric'}";
    const hr = cargar({ estado: { master: [] }, cambiar: (s) => { if (!s.includes(de)) throw new Error('no está: ' + de); return s.replace(de, "{year:'numeric',month:'short',day:'numeric'}"); } });
    ok('el día con el mes corto se nota', !/November/.test(hr.formatHistoryGroupDate('2026-11-30T15:00:00Z')));
  }
  {
    // Pour·IQ en las tablas de antes: refreshParAdjustments llena los
    // ajustes (y avisa, para que el LIVE los use) y getParChipHtml pinta su
    // chip. El apóstrofo va escapado: el valor vive dentro de comillas
    // simples en el onclick.
    const PAR = new Map([
      ["Angel's Envy||A1", { status: 'normal', adjustment: 1, avgUsed: 3, suggestedOptimal: 4, currentSuggested: 3 }],
      ['Gin||G1', { status: 'normal', adjustment: -1, avgUsed: 1, suggestedOptimal: 2, currentSuggested: 3 }],
      ['Ron||R1', { status: 'never_ordered', currentSuggested: 2, normalWeeks: 6 }],
      ['Vodka||V1', { status: 'observing' }],
      ['Mezcal||M1', { status: 'normal', adjustment: 0 }]
    ]);
    const avisos = [];
    const q = cargar({ estado: { master: [{ item: 'Gin', code: 'G1', onHand: 1, suggested: 3 }] },
      antes(w) { w.BarStockParIntelligence = { getPendingAdjustments: async () => PAR }; } });
    ok('sin ajustes, sin chip', q.getParChipHtml({ item: 'Gin', code: 'G1' }) === '');
    q.BarStockEvents = { emit: (n) => avisos.push(n) };
    await q.refreshParAdjustments();
    ok('refreshParAdjustments deja los ajustes a la vista', q.parAdjustments === PAR && leer(q, 'parAdjustments') === PAR);
    ok('y avisa parAdjustmentsUpdated', avisos.join() === 'parAdjustmentsUpdated');
    const chip = (item, code) => q.getParChipHtml({ item, code });
    ok('el chip +1', /par-chip-up/.test(chip("Angel's Envy", 'A1')) && /Pour·IQ™ \+1/.test(chip("Angel's Envy", 'A1')));
    ok('el apóstrofo va escapado en el onclick', chip("Angel's Envy", 'A1').includes("'Angel%27s%20Envy%7C%7CA1'"));
    ok('el chip −1', /par-chip-down/.test(chip('Gin', 'G1')));
    ok('nunca pedido: Review', /par-chip-review/.test(chip('Ron', 'R1')) && /6 normal weeks/.test(chip('Ron', 'R1')));
    ok('observando: sin chip', chip('Vodka', 'V1') === '');
    ok('sin cambio: ✓', /par-chip-ok/.test(chip('Mezcal', 'M1')));
    ok('lo que no está: sin chip', chip('Otro', 'X') === '');
    const de = ".replace(/'/g, '%27');";
    const qr = cargar({ estado: { master: [] }, cambiar: (s) => { if (!s.includes(de)) throw new Error('no está: ' + de); return s.replace(de, ';'); } });
    correr(qr, 'parAdjustments = new Map([["Angel\'s Envy||A1", { status: "normal", adjustment: 1 }]]);');
    ok('sin escapar el apóstrofo se nota', !qr.getParChipHtml({ item: "Angel's Envy", code: 'A1' }).includes('%27'));
  }
  {
    // Las tres ayudas de la página: safeEl, bindIfExists (un id que no
    // existe no revienta) y setStatus (escribe en #statusBar; toast.js la
    // envuelve después, en la app).
    const a = cargar({ estado: { master: [] } });
    ok('safeEl encuentra y no inventa', a.safeEl('statusBar') === a.document.getElementById('statusBar') && a.safeEl('noExiste') === null);
    let tocado = 0;
    let revienta = false;
    try { a.bindIfExists('noExiste', 'click', () => {}); } catch (e) { revienta = true; }
    a.bindIfExists('statusBar', 'click', () => { tocado++; });
    a.document.getElementById('statusBar').click();
    ok('bindIfExists engancha lo que hay y calla lo que no', !revienta && tocado === 1);
    a.setStatus('Orders loaded');
    ok('setStatus escribe en la barra de estado', a.document.getElementById('statusBar').textContent === 'Orders loaded');
    const de = '  if(el) el.addEventListener(eventName, handler);';
    // Roto, ya revienta al cargar: el bloque engancha ids que no siempre
    // existen. Eso también cuenta como notarse.
    let r2 = false;
    try {
      const ar = cargar({ estado: { master: [] }, cambiar: (s) => { if (!s.includes(de)) throw new Error('no está: ' + de); return s.replace(de, '  el.addEventListener(eventName, handler);'); } });
      ar.bindIfExists('noExiste', 'click', () => {});
    } catch (e) { r2 = !/no está/.test(e.message); }
    ok('bindIfExists sin mirar si existe se nota', r2);
  }
  {
    // El tema y las secciones plegadas del escritorio de antes: los dos se
    // recuerdan en el navegador y se aplican al cargar el bloque.
    const t = cargar({ estado: { master: [] }, antes(w) { w.localStorage.setItem('crown_inventory_theme', 'light'); } });
    ok('el tema guardado se aplica al cargar', t.document.body.classList.contains('light'));
    t.toggleTheme();
    ok('cambiar de tema lo pone y lo guarda', !t.document.body.classList.contains('light') && t.localStorage.getItem('crown_inventory_theme') === 'dark');
    // Hoy ninguna de esas secciones tiene su botón …Toggle en el HTML (está
    // apuntado en el plan): plegar no hace nada. La prueba pone el botón
    // para congelar la cuenta tal como está.
    ok('sin su botón, plegar no hace nada', (t.setSectionCollapsed('inventory', true), !t.document.getElementById('inventorySectionBody').classList.contains('collapsed')));
    const k = leer(t, 'SECTION_STATE_KEY');
    const conBoton = (w) => { for (const n of ['inventory', 'vendor']) { const b = w.document.createElement('button'); b.id = n + 'Toggle'; w.document.body.appendChild(b); } };
    const p2 = cargar({ estado: { master: [] }, antes(w) { conBoton(w); w.localStorage.setItem(k, JSON.stringify({ vendor: true })); } });
    ok('lo plegado se recuerda al cargar', p2.document.getElementById('vendorSectionBody').classList.contains('collapsed') && p2.document.getElementById('vendorToggle').textContent === '+');
    p2.setSectionCollapsed('inventory', true);
    ok('plegar una sección la pliega y lo guarda', p2.document.getElementById('inventorySectionBody').classList.contains('collapsed')
      && p2.document.getElementById('inventoryToggle').textContent === '+' && JSON.parse(p2.localStorage.getItem(k)).inventory === true);
    p2.document.getElementById('inventoryToggle').click();
    ok('su botón la vuelve a abrir', !p2.document.getElementById('inventorySectionBody').classList.contains('collapsed'));
    const de = "  document.body.classList.toggle('light', next === 'light');";
    const tr = cargar({ estado: { master: [] }, antes(w) { w.localStorage.setItem('crown_inventory_theme', 'light'); },
      cambiar: (s) => { if (!s.includes(de)) throw new Error('no está: ' + de); return s.replace(de, "  document.body.classList.toggle('light', false);"); } });
    ok('un tema que no se aplica se nota', !tr.document.body.classList.contains('light'));
  }
  {
    // Los botones de las ventanas de No Match: Cancel, el fondo, buscar y
    // elegir en la de enlazar, y su Cancel.
    const n = cargar({ estado: { master: [{ item: "Tito's Vodka", code: '1', onHand: 1, suggested: 2 }, { item: 'Bombay Gin', code: '2', onHand: 1, suggested: 2 }] } });
    const $ = (id) => n.document.getElementById(id);
    const oculto = (id) => $(id).classList.contains('hidden');
    $('modalBg').classList.remove('hidden');
    $('modalCancel').click();
    ok('Cancel cierra la ventana de No Match', oculto('modalBg'));
    $('modalBg').classList.remove('hidden');
    $('modalBg').click();
    ok('tocar su fondo la cierra', oculto('modalBg'));
    correr(n, 'currentLinkMasterIndex = 0;');
    $('linkSearch').value = 'Gin';
    $('linkSearch').dispatchEvent(new n.Event('input'));
    ok('escribir en buscar suelta lo elegido y elige lo que casa', leer(n, 'currentLinkMasterIndex') === 1 && $('linkSelect').options.length === 1);
    $('linkSelect').innerHTML = '<option value="0">x</option>';
    $('linkSelect').value = '0';
    $('linkSelect').dispatchEvent(new n.Event('change'));
    ok('elegir en la lista lo guarda', leer(n, 'currentLinkMasterIndex') === 0);
    $('linkModalBg').classList.remove('hidden');
    $('linkCancel').click();
    ok('Cancel de enlazar la cierra', oculto('linkModalBg'));
    const de = "document.getElementById('modalCancel').addEventListener('click', closeModal);";
    const nr = cargar({ estado: { master: [] }, cambiar: (s) => { if (!s.includes(de)) throw new Error('no está: ' + de); return s.replace(de, ''); } });
    nr.document.getElementById('modalBg').classList.remove('hidden');
    nr.document.getElementById('modalCancel').click();
    ok('sin enganchar Cancel se nota', !nr.document.getElementById('modalBg').classList.contains('hidden'));
  }
  {
    // Importar: el maestro y el conteo (su <input> de archivo) y la
    // vista previa. Los lectores se cambian por unos de mentira para ver
    // que el enganche les pasa el archivo, cierra el menú y deja el campo
    // listo para elegir otra vez.
    const f = cargar({ estado: { master: [] } });
    const $ = (id) => f.document.getElementById(id);
    correr(f, 'loadMasterFile = async (x) => { window.__maestro = x.name; }; importCountFile = async (x) => { window.__conteo = x.name; };');
    const elegir = async (id, nombre) => {
      Object.defineProperty($(id), 'files', { value: [{ name: nombre }], configurable: true });
      $(id).dispatchEvent(new f.Event('change'));
      await new Promise(r => setTimeout(r, 0));
    };
    $('importMenu').classList.remove('hidden');
    await elegir('masterFile', 'm.xlsx');
    ok('elegir el maestro lo lee y cierra el menú', f.__maestro === 'm.xlsx' && $('importMenu').classList.contains('hidden'));
    $('importMenu').classList.remove('hidden');
    await elegir('countFile', 'c.xlsx');
    ok('elegir el conteo lo lee y cierra el menú', f.__conteo === 'c.xlsx' && $('importMenu').classList.contains('hidden'));
    $('previewModalBg').classList.remove('hidden');
    $('previewCancel').click();
    ok('Cancel cierra la vista previa', $('previewModalBg').classList.contains('hidden'));
    const de = "document.getElementById('previewCancel').addEventListener('click', closePreviewModal);";
    const fr = cargar({ estado: { master: [] }, cambiar: (s) => { if (!s.includes(de)) throw new Error('no está: ' + de); return s.replace(de, ''); } });
    fr.document.getElementById('previewModalBg').classList.remove('hidden');
    fr.document.getElementById('previewCancel').click();
    ok('sin enganchar Cancel de la vista previa se nota', !fr.document.getElementById('previewModalBg').classList.contains('hidden'));
  }
  {
    // Crear y editar un producto: el botón de añadir, Cancel y el fondo de
    // las dos ventanas.
    const e = cargar({ estado: { master: [{ item: "Tito's Vodka", code: '1', onHand: 1, suggested: 2, vendor: 'LOOP' }] } });
    const $ = (id) => e.document.getElementById(id);
    const oculto = (id) => $(id).classList.contains('hidden');
    $('addInventoryItemBtn').click();
    ok('el botón de añadir abre la ventana', !oculto('newItemModalBg'));
    $('newItemCancel').click();
    ok('su Cancel la cierra', oculto('newItemModalBg'));
    $('addInventoryItemBtn').click();
    $('newItemModalBg').click();
    ok('su fondo la cierra', oculto('newItemModalBg'));
    $('editModalBg').classList.remove('hidden');
    correr(e, 'currentEditIndex = 0;');
    $('editCancel').click();
    ok('Cancel de editar la cierra y suelta el producto', oculto('editModalBg') && leer(e, 'currentEditIndex') === null);
    $('editModalBg').classList.remove('hidden');
    $('editModalBg').click();
    ok('el fondo de editar la cierra', oculto('editModalBg'));
    const de = "bindIfExists('addInventoryItemBtn', 'click', openNewItemModal);";
    const er = cargar({ estado: { master: [] }, cambiar: (s) => { if (!s.includes(de)) throw new Error('no está: ' + de); return s.replace(de, ''); } });
    er.document.getElementById('addInventoryItemBtn').click();
    ok('sin enganchar añadir se nota', er.document.getElementById('newItemModalBg').classList.contains('hidden'));
  }
  {
    // Reiniciar y respaldar: Restore, borrar el maestro (pregunta antes),
    // el historial de órdenes (Import abre su archivo) y el respaldo.
    let pregunta = '';
    const d = cargar({ estado: { master: [] }, antes(w) { w.confirm = (m) => { pregunta = m; return false; }; } });
    const $ = (id) => d.document.getElementById(id);
    let restaurar = 0;
    d.BarStockBackup = { openRestore: () => { restaurar++; } };
    $('bsMoreMenu').classList.remove('hidden');
    $('restoreBackupBtn').click();
    ok('Restore abre los respaldos y cierra el menú', restaurar === 1 && $('bsMoreMenu').classList.contains('hidden'));
    $('resetBtn').click();
    ok('borrar el maestro pregunta antes', /erase the persistent master/.test(pregunta));
    let abreArchivo = 0;
    $('ohImportFile').addEventListener('click', () => { abreArchivo++; });
    $('ohImportBtn').click();
    ok('Import del historial abre su archivo', abreArchivo === 1);
    correr(d, 'importOrderHistory = async (x) => { window.__hist = x.name; }; importBackup = async (x) => { window.__resp = x.name; };');
    const elegir = async (id, nombre) => {
      Object.defineProperty($(id), 'files', { value: [{ name: nombre }], configurable: true });
      $(id).dispatchEvent(new d.Event('change'));
      await new Promise(r => setTimeout(r, 0));
    };
    await elegir('ohImportFile', 'h.json');
    $('importMenu').classList.remove('hidden');
    await elegir('backupFile', 'b.json');
    ok('el historial y el respaldo llegan a su lector', d.__hist === 'h.json' && d.__resp === 'b.json' && $('importMenu').classList.contains('hidden'));
    const de = "document.getElementById('resetBtn').addEventListener('click', resetMaster);";
    let p2 = '';
    const dr = cargar({ estado: { master: [] }, antes(w) { w.confirm = (m) => { p2 = m; return false; }; }, cambiar: (s) => { if (!s.includes(de)) throw new Error('no está: ' + de); return s.replace(de, ''); } });
    dr.document.getElementById('resetBtn').click();
    ok('sin enganchar borrar el maestro se nota', p2 === '');
  }
  {
    // La búsqueda y el filtro de Inventory, y la búsqueda de la orden:
    // escribir o elegir repinta la tabla.
    const M = [{ item: "Tito's Vodka", code: '1', onHand: 1, suggested: 2, vendor: 'LOOP' }, { item: 'Bombay Gin', code: '2', onHand: 1, suggested: 2, vendor: 'SOUTHERN' }];
    const b = cargar({ estado: { master: M } });
    const $ = (id) => b.document.getElementById(id);
    const filas = () => $('inventoryBody').querySelectorAll('tr[data-idx]').length;
    const todas = filas();
    $('searchInput').value = 'Gin';
    $('searchInput').dispatchEvent(new b.Event('input'));
    ok('escribir en la búsqueda repinta Inventory', todas === 2 && filas() === 1);
    $('searchInput').value = '';
    $('searchInput').dispatchEvent(new b.Event('input'));
    const op = b.document.createElement('option'); op.value = 'LOOP'; $('vendorFilter').appendChild(op);
    $('vendorFilter').value = 'LOOP';
    $('vendorFilter').dispatchEvent(new b.Event('change'));
    ok('elegir proveedor lo guarda y repinta', leer(b, 'invVendorFilter') === 'LOOP' && filas() === 1);
    const de = "bindIfExists('searchInput', 'input', render);";
    const br = cargar({ estado: { master: M }, cambiar: (s) => { if (!s.includes(de)) throw new Error('no está: ' + de); return s.replace(de, ''); } });
    br.document.getElementById('searchInput').value = 'Gin';
    br.document.getElementById('searchInput').dispatchEvent(new br.Event('input'));
    ok('sin enganchar la búsqueda se nota', br.document.getElementById('inventoryBody').querySelectorAll('tr[data-idx]').length === 2);
  }
  {
    // La ventana de comparar dos órdenes: Close y su fondo la cierran;
    // tocar dentro, no.
    const c = cargar({ estado: { master: [] } });
    const $ = (id) => c.document.getElementById(id);
    const oculto = () => $('compareModalBg').classList.contains('hidden');
    $('compareModalBg').classList.remove('hidden');
    $('compareModalClose').click();
    ok('Close cierra la comparación', oculto());
    $('compareModalBg').classList.remove('hidden');
    $('compareModalBg').firstElementChild.click();
    const dentro = !oculto();
    $('compareModalBg').click();
    ok('su fondo la cierra y tocar dentro no', dentro && oculto());
    const de = '    e.preventDefault();\n    closeCompareModal();';
    const cr = cargar({ estado: { master: [] }, cambiar: (s) => { if (!s.includes(de)) throw new Error('no está: ' + de); return s.replace(de, '    e.preventDefault();'); } });
    cr.document.getElementById('compareModalBg').classList.remove('hidden');
    cr.document.getElementById('compareModalClose').click();
    ok('sin cerrar con Close se nota', !cr.document.getElementById('compareModalBg').classList.contains('hidden'));
  }
  {
    // El botón del tema cambia de tema.
    const t = cargar({ estado: { master: [] } });
    const claro = () => t.document.body.classList.contains('light');
    const a = claro();
    t.document.getElementById('themeToggle').click();
    ok('el botón del tema lo cambia', claro() === !a);
    const de = "document.getElementById('themeToggle').addEventListener('click', toggleTheme);";
    const tr = cargar({ estado: { master: [] }, cambiar: (s) => { if (!s.includes(de)) throw new Error('no está: ' + de); return s.replace(de, ''); } });
    const b = tr.document.body.classList.contains('light');
    tr.document.getElementById('themeToggle').click();
    ok('sin enganchar el botón del tema se nota', tr.document.body.classList.contains('light') === b);
  }
  {
    // Los menús de Import, Export y More del header y el Export de la
    // orden: abrir uno cierra los demás, tocar fuera los cierra, y elegir
    // un renglón de Export lo cierra.
    const m = cargar({ estado: { master: [] } });
    const $ = (id) => m.document.getElementById(id);
    const abierto = (id) => !$(id).classList.contains('hidden');
    $('importMenuBtn').click();
    ok('Import abre su menú con la píldora abierta', abierto('importMenu') && $('importMenuBtn').classList.contains('tb-open'));
    $('exportMenuBtn').click();
    ok('abrir Export cierra Import', abierto('exportMenu') && !abierto('importMenu') && !$('importMenuBtn').classList.contains('tb-open'));
    $('exportMenu').click();
    ok('tocar dentro del menú no lo cierra', abierto('exportMenu'));
    m.document.body.click();
    ok('tocar fuera cierra todos', !abierto('exportMenu') && !abierto('importMenu') && !abierto('bsMoreMenu'));
    $('bsMoreBtn').click();
    ok('More abre el suyo', abierto('bsMoreMenu'));
    m.document.body.click();
    $('vendorExportMenuBtn').click();
    ok('Export de la orden abre el suyo', abierto('vendorExportMenu'));
    m.document.body.click();
    ok('y tocar fuera lo cierra', !abierto('vendorExportMenu'));
    const de = "document.addEventListener('click',()=>bsCloseAllMenus());";
    const mr = cargar({ estado: { master: [] }, cambiar: (s) => { if (!s.includes(de)) throw new Error('no está: ' + de); return s.replace(de, ''); } });
    mr.document.getElementById('importMenuBtn').click();
    mr.document.body.click();
    ok('sin cerrar al tocar fuera se nota', !mr.document.getElementById('importMenu').classList.contains('hidden'));
  }
  {
    // El fondo de la ventana de Quick order (arranque.js): tocar el fondo
    // la cierra, tocar dentro no. closeQuickOrderModal la pone quick-order.js,
    // que carga después: el enganche la busca al tocar, no al cargar.
    const cerrarCon = (r) => { let n = 0; r.closeQuickOrderModal = () => { n++; }; return () => n; };
    const q = cargar({ estado: { master: [] } });
    const veces = cerrarCon(q);
    const bg = q.document.getElementById('quickOrderModalBg');
    bg.firstElementChild.click();
    ok('Quick order: tocar dentro no la cierra', veces() === 0);
    bg.click();
    ok('Quick order: tocar el fondo la cierra', veces() === 1);
    const de = 'if(e.target === quickOrderModalEl && ';
    const qr = cargar({ estado: { master: [] }, cambiar: (s) => { if (!s.includes(de)) throw new Error('no está: ' + de); return s.replace(de, 'if('); } });
    const vr = cerrarCon(qr);
    qr.document.getElementById('quickOrderModalBg').firstElementChild.click();
    ok('sin mirar dónde se tocó se nota', vr() === 1);
  }
})();

}).then(() => {
  console.log('\n' + (falla ? falla + ' MAL' : 'todo bien') + '   ·   ' + pasa + ' comprobaciones\n');
  process.exit(falla ? 1 : 0);
}).catch((e) => { console.error(e); process.exit(1); });
