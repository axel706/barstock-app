#!/usr/bin/env node
/*
 * ── La suma de Toast espera a los tamaños de las botellas ─────────────
 *
 * src/toast-usage.js, conInventario (2026-12-26). En un teléfono recién
 * estrenado la suma corría con el inventario vacío: toda botella contaba
 * como 750 ml y una de 1.5 L salía doble. Lo que se protege:
 *   1. Con el inventario vacío no hay número hasta que llega, y sale bien.
 *   2. Las lecturas de Toast no esperan ni se repiten.
 *   3. Con inventario guardado no se espera a nada.
 *   4. Una locación sin productos también termina.
 *   5. Si el inventario no llega, error (y cerrarPendientes no escribe).
 *   6. En el servidor (sin avisos) todo sigue igual.
 *   7. Toast Sales olvida lo guardado sólo si cambió un tamaño.
 *
 * Sin jsdom: los módulos corren en un contexto de vm.
 *   node tools/test-toast-tamanos.js
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const RAIZ = path.join(__dirname, '..');
let ok = 0, mal = 0;
const prueba = (n, c, d) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + d : '')); } };
const grupo = (t) => console.log('\n' + t);
const vino = { item: 'Vino 1.5L', bottleSizeMl: 1500 };

function app(o) {
  o = o || {};
  const w = new EventTarget();
  const lecturas = [], escrito = [];
  Object.assign(w, { console: { warn() {}, log() {} }, clearTimeout, setTimeout: (f, ms) => { const t = setTimeout(f, o.rapido && ms === 20000 ? 30 : ms); if (t.unref && ms > 5000 && !(o.rapido && ms === 20000)) t.unref(); return t; },
    setInterval: () => 0, URL, Intl, Date, Math, JSON, Promise, CustomEvent,
    BARSTOCK_CONFIG: { LOCATION_NAME: 'X', SUPABASE_URL: 'http://x', SUPABASE_KEY: 'k' }, state: { master: o.master || [] },
    fetch: async (u, x) => { escrito.push([u, x && x.body]); return { ok: true, status: 200, json: async () => [], text: async () => '' }; } });
  w.window = w; w.globalThis = w;
  w.BarStockInventoryCloud = { fetchLocationId: async () => 'loc' };
  const dia = '2026-12-19';
  w.BarStockRest = { leerTodo: async (r) => {
    lecturas.push(r.split('?')[0]);
    if (r.startsWith('toast_sales?')) return [{ id: 1, business_date: dia, toast_item_guid: 'g', toast_item_name: 'Copa', toast_group: '', mods: '', quantity: 10, net: 90, sales_category: 'Wine' }];
    if (r.startsWith('toast_item_links')) return [{ toast_item_guid: 'g', item_name: vino.item, pour_oz: 6, status: 'confirmed', kind: 'wine', toast_group: '' }];
    if (r.startsWith('toast_sales_days')) return [{ business_date: dia, complete: true, closed: true, fetched_at: 'a', hours: null }];
    if (r.startsWith('live_expected_cycles')) return [{ id: 'c', start_day: '2026-12-18', end_day: dia, cycle_start: null, cycle_end: null }];
    if (r.startsWith('live_expected?')) return [{ id: 'f', cycle_id: 'c', location_id: 'loc', item_name: vino.item, start_count: 9, counted: 5 }];
    return [];
  } };
  vm.createContext(w);
  const cargar = (m) => vm.runInContext(fs.readFileSync(path.join(RAIZ, 'src', m + '.js'), 'utf8'), w, { filename: m });
  if (!o.servidor) cargar('events');
  ['toast-usage', 'toast-sales'].concat(o.esperado ? ['live-diagnostico', 'live-expected'] : []).forEach(cargar);
  const llega = (master) => { w.state.master = master; w.BarStockEvents.emit('inventoryUpdated', { source: 'inventory-realtime', itemCount: master.length }); };
  return { w, U: w.BarStockToastUsage, TS: w.BarStockToastSales, lecturas, escrito, llega };
}
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const BIEN = 10 * 6 * 29.5735 / 1500;
const casi = (a, b) => Math.abs(a - b) < 0.01;

(async () => {
  grupo('1 y 2 · teléfono recién estrenado');
  let a = app(), r = null;
  a.U.ventasDesde('2026-12-01').then(x => { r = x; });
  await espera(40);
  prueba('sin inventario no hay número todavía', r === null, r && r.productos[0].botellas);
  prueba('las ventas ya se leyeron', a.lecturas.filter(x => x === 'toast_sales').length === 1);
  a.llega([vino]); await espera(20);
  prueba('al llegar, la de 1.5 L cuenta como 1.5 L', !!r && casi(r.productos[0].botellas, BIEN), r && r.productos[0].botellas);
  prueba('sin leer las ventas otra vez', a.lecturas.filter(x => x === 'toast_sales').length === 1);

  grupo('3 · con inventario guardado');
  a = app({ master: [vino] }); r = await a.U.ventasDesde('2026-12-01');
  prueba('sale sin esperar ningún aviso', casi(r.productos[0].botellas, BIEN));

  grupo('4 · una locación sin productos');
  a = app(); r = null; a.U.ventasDesde('2026-12-01').then(x => { r = x; }); await espera(20);
  a.llega([]); await espera(20);
  prueba('el aviso con cero productos basta', r !== null);
  a = app(); a.w.BarStockEvents.emit('inventoryUpdated', { source: 'count-skip' }); r = null;
  a.U.ventasDesde('2026-12-01').then(x => { r = x; }); await espera(20);
  prueba('otro aviso, sin inventario, no basta', r === null);
  a.llega([vino]);

  grupo('5 · el inventario no llega');
  a = app({ rapido: true, esperado: true }); let error = null;
  await a.U.ventasDesde('2026-12-01').catch(e => { error = e; });
  prueba('error, no un número inflado', !!error);
  const c = await a.w.BarStockLiveExpected.cerrarPendientes();
  prueba('cerrarPendientes lo dice y no escribe nada', c.ok === false && a.escrito.length === 0, JSON.stringify([c, a.escrito.length]));
  a = app({ master: [vino], esperado: true });
  const c2 = await a.w.BarStockLiveExpected.cerrarPendientes();
  const filas = a.escrito.map(x => x[1]).find(b => /sold_by_day/.test(b || ''));
  prueba('con inventario, cierra con el tamaño bueno', c2.ok && c2.cerrados === 1 && casi(JSON.parse(filas)[0].sold, BIEN), filas);

  grupo('6 · en el servidor');
  a = app({ servidor: true, master: [vino] }); r = await a.U.ventasDesde('2026-12-01');
  prueba('sin avisos, igual que siempre', casi(r.productos[0].botellas, BIEN));
  a = app({ servidor: true }); r = await a.U.ventasDesde('2026-12-01');
  prueba('y sin productos no se queda esperando', !!r);

  grupo('7 · Toast Sales');
  a = app({ master: [{ item: vino.item, bottleSizeMl: null }] });
  const V1 = await a.TS.ahora();
  a.llega([{ item: vino.item, bottleSizeMl: null }]);
  prueba('un aviso sin tamaños nuevos no relee', (await a.TS.ahora()) === V1);
  a.llega([vino]);
  const V2 = await a.TS.ahora();
  prueba('un tamaño nuevo sí, y sale bien', V2 !== V1 && casi(V2.base.productos[0].botellas, BIEN));

  console.log('\n' + ok + ' bien, ' + mal + ' mal');
  process.exit(mal ? 1 : 0);
})();
