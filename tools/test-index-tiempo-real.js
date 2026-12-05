#!/usr/bin/env node
/*
 * ── El tiempo real de órdenes y de No Match, CONGELADO ────────────────
 *
 * Paso de la red de docs/plan-index.md: los dos bloques de tiempo real
 * que siguen escritos dentro de index.html (el del inventario ya es
 * src/inventory-realtime.js). Se corren TAL CUAL, con un Supabase y un
 * reloj de mentira, y se fija lo que hacen hoy:
 *
 *   - a qué tablas escucha cada canal y con qué nombre;
 *   - cuánto espera tras cargar la página antes de suscribirse;
 *   - que una ráfaga de cambios recarga UNA vez (700 ms órdenes, 500 No
 *     Match), y lo que recarga;
 *   - que volver a la app (visibilitychange) recarga al momento;
 *   - que volver a suscribirse suelta el canal de antes;
 *   - que el mapeo de proveedores se pide a los 800 ms.
 *
 * Al mover estos bloques a src/, la misma prueba los carga de allí.
 *
 *   node tools/test-index-tiempo-real.js
 */

try { require.resolve('jsdom'); }
catch (e) {
  console.error('\nFalta jsdom. Una vez:\n\n  npm install\n\nY despues:  npm test\n');
  process.exit(2);
}
const vm = require('vm');
const { JSDOM } = require('jsdom');
const { bloqueCon } = require('./cargar-index');

let pasa = 0, falla = 0;
function ok(n, c, d) {
  if (c) { pasa++; console.log('  ok   ' + n); }
  else { falla++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const eq = (n, got, esp) =>
  ok(n, JSON.stringify(got) === JSON.stringify(esp),
     'dio ' + JSON.stringify(got) + ', esperaba ' + JSON.stringify(esp));
const grupo = (t) => console.log('\n' + t);

const ORDENES = '__barstockOrdersRealtimeCleanBooted';
const NOMATCH = '__barstockNoMatchRealtimeCleanBooted';

// Una página con un reloj que sólo avanza cuando la prueba lo dice.
async function pagina(bloques, cambiar) {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://app.test/', runScripts: 'outside-only' });
  const w = dom.window;
  // jsdom dispara su propio "load" al terminar de leer la página. Se
  // espera a que pase antes de cargar los bloques: si no, cada bloque
  // oye dos "load" (el suyo y el de la prueba) y se suscribe dos veces.
  if (w.document.readyState !== 'complete') await new Promise(r => w.addEventListener('load', r));
  const ctx = dom.getInternalVMContext();
  let ahora = 0, sig = 1; const cola = new Map();
  w.setTimeout = (f, ms) => { const id = sig++; cola.set(id, { f, t: ahora + (ms || 0) }); return id; };
  w.clearTimeout = (id) => { cola.delete(id); };
  w.avanzar = async (ms) => {
    const fin = ahora + ms;
    for (;;) {
      let pr = null;
      for (const [id, x] of cola) if (x.t <= fin && (!pr || x.t < pr[1].t)) pr = [id, x];
      if (!pr) break;
      cola.delete(pr[0]); ahora = pr[1].t; pr[1].f();
      await new Promise(r => setImmediate(r));
    }
    ahora = fin;
    await new Promise(r => setImmediate(r));
  };
  // Supabase de mentira: guarda los canales y deja disparar sus cambios.
  w.canales = [];
  w.BarStockSupabase = { getClient: () => ({ channel(nombre) {
    const c = { nombre, tablas: [], escuchas: [], suelto: false, suscrito: false,
      on(tipo, filtro, f) { c.tablas.push(tipo + ':' + filtro.schema + '.' + filtro.table + ':' + filtro.event); c.escuchas.push(f); return c; },
      subscribe() { c.suscrito = true; return c; },
      async unsubscribe() { c.suelto = true; },
      cambio() { c.escuchas.forEach(f => f({})); } };
    w.canales.push(c); return c;
  } }) };
  w.recargas = { ordenes: 0, nomatch: 0, mapeos: 0 };
  w.loadOrdersFromCloud = async () => { w.recargas.ordenes++; };
  w.loadNoMatchesFromSupabase = async () => { w.recargas.nomatch++; };
  w.hydrateVendorMappings = async () => { w.recargas.mapeos++; };
  for (const marca of bloques) {
    let src = bloqueCon(marca);
    if (cambiar) src = cambiar(src);
    new vm.Script(src, { filename: 'index.html' }).runInContext(ctx);
  }
  return w;
}
const cargada = (w) => w.dispatchEvent(new w.Event('load'));
function visible(w) {
  Object.defineProperty(w.document, 'hidden', { configurable: true, get: () => false });
  w.document.dispatchEvent(new w.Event('visibilitychange'));
}

(async () => {
  grupo('1. Órdenes: el canal y sus tablas');
  {
    const w = await pagina([ORDENES]);
    cargada(w);
    await w.avanzar(799);
    eq('a los 799 ms todavía nada', [w.canales.length, w.recargas.mapeos], [0, 0]);
    await w.avanzar(1);
    eq('a los 800 ms pide el mapeo de proveedores', w.recargas.mapeos, 1);
    await w.avanzar(899);
    eq('a los 1699 ms aún sin canal', w.canales.length, 0);
    await w.avanzar(1);
    eq('a los 1700 ms, un canal', w.canales.map(c => c.nombre), ['barstock-orders-realtime-clean']);
    eq('escucha las dos tablas de órdenes, todo evento', w.canales[0].tablas,
       ['postgres_changes:public.vendor_orders:*', 'postgres_changes:public.vendor_order_items:*']);
    ok('y está suscrito', w.canales[0].suscrito);

    grupo('2. Órdenes: una ráfaga recarga una vez');
    const c = w.canales[0];
    c.cambio(); await w.avanzar(300); c.cambio(); await w.avanzar(300); c.cambio();
    await w.avanzar(699);
    eq('a 699 ms del último cambio, nada', w.recargas.ordenes, 0);
    await w.avanzar(1);
    eq('a 700 ms, UNA recarga de las órdenes', w.recargas.ordenes, 1);
    await w.avanzar(5000);
    eq('y no más', w.recargas.ordenes, 1);

    grupo('3. Órdenes: volver a la app y volver a suscribirse');
    visible(w);
    await w.avanzar(0);
    eq('al volver a la app, recarga al momento', w.recargas.ordenes, 2);
    await w.enableOrdersRealtimeClean();
    eq('suscribirse otra vez suelta el canal de antes', [w.canales.length, w.canales[0].suelto, w.canales[1].suelto], [2, true, false]);
  }

  grupo('4. No Match: el canal, sus tablas y su espera');
  {
    const w = await pagina([NOMATCH]);
    cargada(w);
    await w.avanzar(1799);
    eq('a los 1799 ms aún sin canal', w.canales.length, 0);
    await w.avanzar(1);
    eq('a los 1800 ms, su canal', w.canales.map(c => c.nombre), ['barstock-no-match-realtime-clean']);
    eq('escucha No Match y los alias', w.canales[0].tablas,
       ['postgres_changes:public.inventory_no_matches:*', 'postgres_changes:public.inventory_aliases:*']);
    eq('no pide el mapeo (eso es del de órdenes)', w.recargas.mapeos, 0);
    const c = w.canales[0];
    c.cambio(); c.cambio();
    await w.avanzar(499);
    eq('a 499 ms, nada', w.recargas.nomatch, 0);
    await w.avanzar(1);
    eq('a 500 ms, UNA recarga de No Match', [w.recargas.nomatch, w.recargas.ordenes], [1, 0]);
    visible(w);
    await w.avanzar(0);
    eq('al volver a la app, recarga al momento', w.recargas.nomatch, 2);
  }

  grupo('5. Cada uno arranca una sola vez');
  {
    const w = await pagina([ORDENES, ORDENES, NOMATCH, NOMATCH]);
    cargada(w);
    await w.avanzar(3000);
    eq('dos canales, no cuatro', w.canales.map(c => c.nombre),
       ['barstock-orders-realtime-clean', 'barstock-no-match-realtime-clean']);
    eq('y un solo pedido de mapeo', w.recargas.mapeos, 1);
  }

  grupo('6. La red atrapa un cambio (código roto a propósito)');
  {
    const w = await pagina([ORDENES], s => s.replace("table: 'vendor_order_items'", "table: 'vendor_order_lines'"));
    cargada(w); await w.avanzar(2000);
    ok('escuchar otra tabla se nota', !w.canales[0].tablas.includes('postgres_changes:public.vendor_order_items:*'));
    const v = await pagina([ORDENES], s => s.replace('clearTimeout(ordersRealtimeTimer);', ''));
    cargada(v); await v.avanzar(2000);
    v.canales[0].cambio(); v.canales[0].cambio(); await v.avanzar(1000);
    ok('sin la espera, dos recargas por una ráfaga: se nota', v.recargas.ordenes !== 1);
  }

  grupo('7. Repintar al cambiar el inventario o las órdenes (bloques 4 y 5)');
  {
    // Lo que hace la app de antes al oír inventoryUpdated y ordersUpdated:
    // ESPERAR a rehacer lo colocado y después repintar (si repinta antes,
    // lo ya ordenado reaparece). Los dos bloques pueden vivir juntos en un
    // archivo: se corre cada texto una sola vez.
    const INV = '__barstockEventListenersBooted', ORD = '__barstockOrdersEventListenersBooted';
    const pegamento = async (cambiar) => {
      const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://app.test/', runScripts: 'outside-only' });
      const w = dom.window, ctx = dom.getInternalVMContext();
      const oye = {}, orden = [];
      w.BarStockEvents = { on: (n, f) => { (oye[n] = oye[n] || []).push(f); } };
      w.rebuildPlacedOrdersFromHistory = async () => { await new Promise(r => setTimeout(r, 5)); orden.push('rehacer'); };
      w.render = () => orden.push('pintar');
      w.renderOrderHistory = () => orden.push('historial');
      w.renderCompareToolbar = () => orden.push('comparar');
      w.BarStockSpend = { render: () => orden.push('gasto') };
      w.BarStockQuickOrder = { refreshProducts: () => orden.push('quick') };
      const a = bloqueCon(INV), b = bloqueCon(ORD);
      const textos = a === b ? [a] : [a, b];
      for (let i = 0; i < 2; i++) for (const t of textos) new vm.Script(cambiar ? cambiar(t) : t, { filename: 'index.html' }).runInContext(ctx);
      return { oye, orden };
    };
    const p = await pegamento();
    eq('una escucha de cada, aunque el código corra dos veces', [(p.oye.inventoryUpdated || []).length, (p.oye.ordersUpdated || []).length], [1, 1]);
    await p.oye.inventoryUpdated[0]();
    eq('inventario: rehace, Quick order y pinta, en ese orden', p.orden, ['rehacer', 'quick', 'pintar']);
    p.orden.length = 0;
    await p.oye.ordersUpdated[0]();
    eq('órdenes: rehace y pinta todo, en ese orden', p.orden, ['rehacer', 'pintar', 'historial', 'gasto', 'comparar']);
    const r = await pegamento(s => s.replace('        await rebuildPlacedOrdersFromHistory();\n      }\n\n      if (window.BarStockQuickOrder', '        rebuildPlacedOrdersFromHistory();\n      }\n\n      if (window.BarStockQuickOrder'));
    await r.oye.inventoryUpdated[0]();
    await new Promise(res => setTimeout(res, 20));
    ok('pintar sin esperar a rehacer se nota', r.orden[0] !== 'rehacer');
  }

  console.log('\n' + (falla ? falla + ' MAL' : 'todo bien') + '   ·   ' + pasa + ' comprobaciones\n');
  process.exit(falla ? 1 : 0);
})();
