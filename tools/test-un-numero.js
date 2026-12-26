#!/usr/bin/env node
/*
 * ── Un solo número por producto en la orden (Axel, 2026-12-26) ───────
 *
 * Lámina "Suggestions in the order", opción 1, a prueba en develop. Lo
 * que se protege (src/un-numero.js y su filtro en order-math.js):
 *   1. La cuenta: la sugerencia más los eventos, las Busy weeks, el
 *      colchón de más y lo que sube, sin contar dos veces lo mismo; lo de
 *      muy poco movimiento y lo que no tiene cuenta, hasta su par.
 *   2. Nada está en la orden hasta aceptarlo: lo que se manda, el PDF y
 *      el CSV salen de getOrderRowsForVendor, y ahí no entra una
 *      sugerencia sin aceptar.
 *   3. Use all y su Undo: un guardado por línea, un solo pintado, y Undo
 *      no toca lo que se cambió después a mano.
 *   4. Hasta leer lo necesario no hay número; con algo que no contesta,
 *      se sigue sin él.
 *   5. Un proveedor ya pedido este ciclo no vuelve a salir por lo que no
 *      se aceptó; un Quick order no lo cierra.
 *   6. Sin el módulo, la orden de siempre.
 *
 * Sin jsdom: los módulos no tocan la página.
 *
 *   node tools/test-un-numero.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d === undefined ? '' : '   → ' + JSON.stringify(d))); }
}
const grupo = t => console.log('\n' + t);
const esperar = (ms) => new Promise(r => setTimeout(r, ms));

// Productos inventados: el repo es público.
const PRODUCTOS = [
  // item, par, on hand, precio, [sugerido, por semana] o null
  ['Bourbon A', 3, 1.4, 40, [4, 3.5]],
  ['Gin Lento', 2, 0.4, 20, [0, 0.4]],
  ['Vodka B', 9, 9, 30, [5, 8]],            // en su par y no llega
  ['Vino C', 6, 5, 10, [0, 2]],             // bajo su par y le alcanza
  ['Licor Sin Datos', 4, 1, 15, null],
  ['Ron Lleno', 4, 6, 18, [0, 1.5]]
];
function mundo(op) {
  op = op || {};
  const w = { console: { log() {}, warn() {}, error() {} }, setTimeout, clearTimeout, Promise, Map, Set, Math, JSON, Date, Number, String, Array, Object };
  w.window = w;
  w.__nube = []; w.__pintados = 0; w.__leidos = [];
  w.parseNum = (x) => { const n = Number(String(x == null ? '' : x).replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
  w.normalizeName = (x) => String(x || '').trim().toUpperCase();
  w.saveState = () => {}; w.setStatus = () => {}; w.render = () => { w.__pintados++; };
  w.BarStockInventoryCloud = { setOrderOverride(x) { w.__nube.push(x); return Promise.resolve(); } };
  vm.createContext(w);
  vm.runInContext(leer('src/order-math.js'), w);
  w.state = { placedOrders: [], orderHistory: op.historial || [], master: PRODUCTOS.map((p, i) => ({ item: p[0], code: 'C' + i, vendor: 'SOUTHERN',
    suggested: p[1], onHand: p[2], value: p[3], toOrder: w.computeToOrder(p[2], p[1]), orderOverride: '' })) };
  const sug = new Map(PRODUCTOS.map(p => [p[0], p[4]]));
  w.BarStockSugerencia = {
    preparar: (v) => { w.__leidos.push(v); return op.colgado ? new Promise(() => {}) : Promise.resolve(); },
    para: (r) => { const s = sug.get(r.item); return s ? { pedir: s[0], semanal: s[1], texto: 'to last' } : null; },
    ventana: () => ({ desde: '2026-12-22', hasta: '2026-12-29' })
  };
  w.BarStockWeeklyCycle = { resetAt: () => '2026-12-20T20:00:00Z' };
  if (op.extras) {
    const norm = (x) => String(x).toLowerCase();
    w.BarStockRitmo = { norm, preparar: () => Promise.resolve(), semanas: () => Promise.resolve(), perfil: () => ({}), leidas: () => [],
      colchonExtra: () => new Map([[norm('Bourbon A'), { n: 2, veces: 4 }], [norm('Vodka B'), { n: 1, veces: 1 }], [norm('Gin Lento'), { n: 3, veces: 1 }]]),
      enVentana: () => (op.fiesta ? [{ nombre: 'Busy', pct: 30, dias: 7 }] : []), extraFiesta: (s, fs) => s * fs[0].pct / 100 };
    w.BarStockTendencias = { cargar: () => Promise.resolve(), guardado: () => ({}), extraDe: (r) => (r.item === 'Bourbon A' ? { tipo: 'sube', n: 3 } : null) };
    w.BarStockEventosPedido = { proximos: () => Promise.resolve({ estado: 'listo' }), paraProveedor: () => ({ lineas: [{ producto: 'Vodka B', n: 2 }], enVentana: [{}] }) };
  }
  if (!op.sinModulo) vm.runInContext(leer('src/un-numero.js'), w);
  return w;
}
const fila = (w, n) => w.state.master.find(r => r.item === n);
const items = (xs) => xs.map(x => (x.r || x).item + ' ' + (x.n === undefined ? '' : x.n)).map(s => s.trim());

(async () => {
  grupo('1. La cuenta');
  {
    const w = mundo({ extras: true });
    const U = w.BarStockUnNumero;
    U.preparar(); await esperar(20);
    const b = U.numero(fila(w, 'Bourbon A'));
    prueba('sugerencia + colchón de más + lo que sube', b.n === 7 && b.base === 4 && b.cu.n === 2 && b.tr.n === 1, b);
    prueba('lo que sube no cuenta otra vez el colchón (3 − 2)', b.tr.n === 1);
    prueba('el colchón y los eventos valen también para lo que está en su par', U.numero(fila(w, 'Vodka B')).n === 5 + 1 + 2, U.numero(fila(w, 'Vodka B')));
    const g = U.numero(fila(w, 'Gin Lento'));
    prueba('menos de una a la semana: hasta su par, sin colchón de más', g.n === 2 && g.lento === true && !g.cu, g);
    const s = U.numero(fila(w, 'Licor Sin Datos'));
    prueba('sin cuenta: hasta su par', s.n === 3 && s.par === true, s);
    prueba('por encima de su par y le alcanza: nada', U.numero(fila(w, 'Ron Lleno')).n === 0);
    const f = mundo({ extras: true, fiesta: true });
    f.BarStockUnNumero.preparar(); await esperar(20);
    prueba('una Busy week suma lo suyo (30 % de 3.5 = 1)', f.BarStockUnNumero.numero(fila(f, 'Bourbon A')).n === 8);
  }
  {
    const w = mundo({ extras: true });
    w.BarStockCountSkip = { modo: () => 'vacio', aPedir: (r) => r.suggested };
    w.BarStockUnNumero.preparar(); await esperar(20);
    prueba('Empty shelf: el par entero', w.BarStockUnNumero.numero(fila(w, 'Bourbon A')).n === 3);
  }

  grupo('2. Nada está en la orden hasta aceptarlo');
  {
    const w = mundo({ extras: true });
    const U = w.BarStockUnNumero;
    U.preparar(); await esperar(20);
    prueba('la orden abre vacía', w.getOrderRowsForVendor('SOUTHERN').length === 0);
    prueba('y mirar no guarda nada', w.__nube.length === 0);
    prueba('lo que espera, con su número', JSON.stringify(items(U.esperan('SOUTHERN'))) === JSON.stringify(['Bourbon A 7', 'Gin Lento 2', 'Vodka B 8', 'Licor Sin Datos 3']), items(U.esperan('SOUTHERN')));
    const x = U.resumen('SOUTHERN');
    prueba('botellas y dinero de lo que espera', x.botellas === 20 && x.total === 7 * 40 + 2 * 20 + 8 * 30 + 3 * 15 && x.dentro === 0 && x.faltan.length === 4, [x.botellas, x.total]);
    prueba('bajo su par pero le alcanza: aparte', JSON.stringify(items(U.alcanza('SOUTHERN'))) === '["Vino C"]', items(U.alcanza('SOUTHERN')));
    w.updateFinalOrder(0, 7);
    prueba('aceptada, entra con su cantidad', w.getOrderRowsForVendor('SOUTHERN').length === 1 && w.getEffectiveOrder(fila(w, 'Bourbon A')) === 7);
    prueba('sin mayúsculas también', w.getOrderRowsForVendor('southern').length === 1);
    w.updateFinalOrder(0, 0);
    prueba('dejada fuera: ni en la orden ni esperando', w.getOrderRowsForVendor('SOUTHERN').length === 0 && !items(U.esperan('SOUTHERN')).some(t => /^Bourbon/.test(t)));
    w.state.placedOrders = [w.placedKeyForRow(fila(w, 'Vodka B'))];
    prueba('lo ya colocado no espera', !items(U.esperan('SOUTHERN')).some(t => /^Vodka/.test(t)));
  }

  grupo('3. Use all y Undo');
  {
    const w = mundo({ extras: true });
    const U = w.BarStockUnNumero;
    U.preparar(); await esperar(20);
    w.updateFinalOrder(1, 5);                       // una ya puesta a mano
    w.__nube.length = 0; w.__pintados = 0;
    prueba('pone las que faltan', U.usarTodo('SOUTHERN') === 3);
    prueba('un guardado por línea y un solo pintado', w.__nube.length === 3 && w.__pintados === 1, [w.__nube.length, w.__pintados]);
    prueba('no pisa la que ya estaba', w.getEffectiveOrder(fila(w, 'Gin Lento')) === 5);
    prueba('todas en la orden', w.getOrderRowsForVendor('SOUTHERN').length === 4 && U.resumen('SOUTHERN').faltan.length === 0);
    w.updateFinalOrder(0, 6);                       // cambiada después
    prueba('Undo quita lo que puso y sigue igual', U.deshacer('SOUTHERN') === 2);
    prueba('y deja lo cambiado a mano', JSON.stringify(w.getOrderRowsForVendor('SOUTHERN').map(r => r.item)) === '["Bourbon A","Gin Lento"]');
    prueba('Undo vuelve a la nube vacío', w.__nube.slice(-2).every(x => x.value === ''));
    prueba('sin nada que deshacer, nada', U.deshacer('SOUTHERN') === 0);
  }

  grupo('4. Hasta leerlo todo, sin número');
  {
    const w = mundo({ extras: true });
    const U = w.BarStockUnNumero;
    prueba('antes de leer: nada esperando', !U.listo() && U.esperan('SOUTHERN').length === 0 && U.alcanza('SOUTHERN').length === 0);
    U.preparar(); U.preparar();
    prueba('cada horario se pide una vez', w.__leidos.length === 1, w.__leidos);
    await esperar(20);
    prueba('leído: listo', U.listo());
    const c = mundo({ colgado: true });
    let tope = null;
    c.setTimeout = (f, ms) => { if (ms > 1000) tope = f; return 1; };
    c.BarStockUnNumero.preparar(); await esperar(20);
    prueba('algo que no contesta: aún no', !c.BarStockUnNumero.listo());
    if (tope) tope();
    prueba('al tope, se sigue con lo que hay', c.BarStockUnNumero.listo());
    const v = mundo(); v.state.master = [];
    v.BarStockUnNumero.preparar();
    prueba('sin inventario todavía, ni listo ni pedido', !v.BarStockUnNumero.listo() && v.__leidos.length === 0);
  }

  grupo('5. Un proveedor ya pedido');
  {
    const orden = (o) => [Object.assign({ vendor: 'Southern', createdAt: '2026-12-21T16:00:00Z', items: [] }, o)];
    const con = async (h) => { const w = mundo({ extras: true, historial: h }); w.BarStockUnNumero.preparar(); await esperar(20); return w; };
    let w = await con(orden({}));
    prueba('lo que no se aceptó deja de esperar', w.BarStockUnNumero.cerrado('SOUTHERN') && w.BarStockUnNumero.esperan('SOUTHERN').length === 0);
    w.updateFinalOrder(0, 2);
    prueba('lo que se añada después sí sale', w.getOrderRowsForVendor('SOUTHERN').length === 1 && w.BarStockUnNumero.esperan('SOUTHERN').length === 1);
    w = await con(orden({ quickOrder: true }));
    prueba('un Quick order no lo cierra', !w.BarStockUnNumero.cerrado('SOUTHERN'));
    w = await con(orden({ createdAt: '2026-12-14T16:00:00Z' }));
    prueba('ni la orden de otro ciclo', !w.BarStockUnNumero.cerrado('SOUTHERN'));
  }

  grupo('6. Quitarlo');
  {
    const w = mundo({ sinModulo: true });
    prueba('sin el módulo, la orden de siempre (el par menos lo que hay)',
      JSON.stringify(w.getOrderRowsForVendor('SOUTHERN').map(r => [r.item, w.getEffectiveOrder(r)])) ===
      JSON.stringify([['Bourbon A', 2], ['Gin Lento', 2], ['Vino C', 1], ['Licor Sin Datos', 3]]), w.getOrderRowsForVendor('SOUTHERN').map(r => r.item));
    const idx = leer('index.html');
    const pos = (f) => idx.indexOf('src="' + f);
    prueba('carga tras lo que usa y antes de quien lo usa', ['src/sugerencia.js', 'src/ritmo.js', 'src/tendencias.js', 'src/eventos-pedido.js'].every(f => pos(f) > 0 && pos(f) < pos('src/un-numero.js')) &&
      ['src/mobile-orders.js', 'src/mobile-home.js', 'src/mobile-trends.js', 'src/mobile-pouriq.js'].every(f => pos('src/un-numero.js') < pos(f)));
    prueba('quien manda la orden usa getOrderRowsForVendor', /getOrderRowsForVendor/.test(leer('src/place-order.js')) && /const filas = window\.getOrderRowsForVendor\(nombre\)/.test(leer('src/mobile-orders.js')) &&
      /filas: v\.filas\.slice\(\)/.test(leer('src/mobile-orders.js')));
    prueba('Realtime no lo conoce', !/UnNumero/.test(leer('src/inventory-realtime.js')));
  }

  console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
  process.exit(mal ? 1 : 0);
})();
