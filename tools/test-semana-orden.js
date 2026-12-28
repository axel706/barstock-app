#!/usr/bin/env node
/*
 * ── La semana pasada contra esta orden ────────────────────────────────
 *
 * src/semana-orden.js y su tarjeta en Orders › Open (Axel, 2026-12-27,
 * lámina "Lo usado contra lo pedido", opción 1). Lo que se protege:
 *   1. Qué semana vale, y que sin una de fiar no hay número (conteo
 *      saltado, semana sin contar, salto, conteo que no cuadra).
 *   2. Mandar una orden no cambia el total.
 *   3. El aviso mira producto por producto, no el total.
 *   4. Dos semanas en la barra de quien se pide cada dos.
 *   5. Los tres números son de toda la barra, y lo que hay es On the shelf.
 *   6. Funciona sin Toast y sin TripleSeat, con dos lecturas y ninguna
 *      escritura, y no se repiten.
 *   7. Lo que queda es lo de Inventory (el LIVE), y lo llegado no se suma
 *      dos veces: "Error, no tengo 4.4 woodford".
 *   8. Lo vendido en Toast, al lado, es el número de su pantalla; sin
 *      Toast no sale.
 *      Con el domingo leído pero sin cerrar (contar esa noche) sí sale.
 *   9. Lo pedido que su factura no trae no se usó.
 *  10. Lo que pinta mobile-orders.
 *
 * Sin jsdom: los módulos corren en un contexto de vm.
 *   node tools/test-semana-orden.js
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const RAIZ = path.join(__dirname, '..');
let ok = 0, mal = 0;
const prueba = (n, c, d) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + d : '')); } };
const grupo = (t) => console.log('\n' + t);
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');

function app(o) {
  o = o || {};
  const w = { console: { warn() {} }, Math, JSON, Intl, Promise, Map, Set, String, Number, encodeURIComponent };
  const AHORA = new Date(o.ahora || '2026-12-21T10:30:00').getTime();
  w.Date = class extends Date { constructor(...a) { a.length ? super(...a) : super(AHORA); } static now() { return AHORA; } };
  w.window = w;
  w.pedidas = [];
  w.BARSTOCK_CONFIG = { LOCATION_NAME: 'Bar', SUPABASE_URL: 'http://x', SUPABASE_KEY: 'k' };
  w.state = { master: o.master || [], orderHistory: o.ordenes || [] };
  w.fetch = async (u, x) => { w.pedidas.push([(x && x.method) || 'GET', u]); return { ok: true, json: async () => (o.abierta ? [{ week_start: o.abierta }] : []) }; };
  w.BarStockRest = { leerTodo: async (r) => { w.pedidas.push(['GET', r]); return r.startsWith('tripleseat') ? o.eventos || [] : o.filas || []; } };
  w.BarStockInventoryCloud = { fetchLocationId: async () => 'loc' };
  w.BarStockCycle = { startedAt: () => (o.reset === null ? null : new Date(o.reset || '2026-12-21T00:47:00')) };
  w.BarStockWeeklyCycle = { estado: () => o.estado || 'done' };
  if (o.ts) w.BarStockBarPackages = { locacionDe: () => 15361 };
  if (o.salto) w.BarStockCountSkip = { modo: () => 'live' };
  if (o.ciclos) w.BarStockSugerencia = { ciclo: (v) => o.ciclos[v] || 1 };
  vm.createContext(w);
  for (const m of ['week', 'semana-orden']) vm.runInContext(leer('src/' + m + '.js'), w, { filename: m });
  return w;
}
const fila = (item, used, ws, mas) => Object.assign({ item_name: item, used, week_start: ws || '2026-12-14' }, mas);
const d = (x) => new Date(x);

(async () => {
  const M = app().BarStockSemanaOrden;
  grupo('1. Qué semana vale');
  const base = { abierta: '2026-12-21', filas: [fila('A', 5)], hoy: d('2026-12-21T10:00:00'), reset: d('2026-12-21T00:47:00') };
  const s1 = M.semanaDe(base);
  prueba('la de justo antes del conteo, con sus fechas', s1 && s1.ws === '2026-12-14' && s1.fin === '2026-12-20' && s1.usado.get('A') === 5);
  prueba('contado el domingo por la noche también', !!M.semanaDe(Object.assign({}, base, { hoy: d('2026-12-20T22:00:00'), reset: d('2026-12-20T19:00:00') })));
  prueba('el domingo siguiente todavía vale', !!M.semanaDe(Object.assign({}, base, { hoy: d('2026-12-27T12:00:00') })));
  prueba('el lunes siguiente sin contar, no', !M.semanaDe(Object.assign({}, base, { hoy: d('2026-12-28T09:00:00') })));
  prueba('conteo saltado (dos semanas en una fila), no', !M.semanaDe(Object.assign({}, base, { filas: [fila('A', 9, '2026-12-07')] })));
  prueba('el ciclo es más nuevo que lo contado, no', !M.semanaDe(Object.assign({}, base, { abierta: '2026-12-14', filas: [fila('A', 5, '2026-12-07')], hoy: d('2026-12-20T20:00:00'), reset: d('2026-12-20T19:00:00') })));
  prueba('sin conteos, no', !M.semanaDe(Object.assign({}, base, { filas: [] })) && !M.semanaDe(Object.assign({}, base, { abierta: null })));
  prueba('lo que subió sin entregas pasa del 25 %, no', !M.semanaDe(Object.assign({}, base, { filas: [fila('A', 10), fila('B', -3)] })));
  const s2 = M.semanaDe(Object.assign({}, base, { filas: [fila('A', 10), fila('B', -1)] }));
  prueba('si es poco, sí, y lo negativo no resta', s2 && s2.usado.get('A') === 10 && !s2.usado.has('B'));
  prueba('un cierre corregido a mano manda', M.semanaDe(Object.assign({}, base, { filas: [fila('A', 9, null, { on_hand_start: 10, ordered: 2, on_hand_end_adjusted: 5 })] })).usado.get('A') === 7);

  grupo('2. Mandar una orden no cambia el total');
  const master = [{ item: 'Vodka', vendor: 'LOOP', onHand: 3 }, { item: 'Gin', vendor: 'LOOP', onHand: 40 }, { item: 'Vino', vendor: 'Wine Merchant', onHand: 20 },
    { item: 'Ron', vendor: 'TRIAGE', onHand: 4 }, { item: 'Suelto', vendor: 'UNKNOWN', onHand: 1 }];
  const sem = { ws: '2026-12-14', fin: '2026-12-20', abierta: '2026-12-21', usado: new Map([['Vodka', 4], ['Gin', 30], ['Vino', 25], ['Ron', 2], ['Suelto', 1], ['Borrado', 3]]), usado2: new Map([['Gin', 20]]) };
  const P = [{ item: 'Vodka', vendor: 'LOOP', n: 6 }, { item: 'Vino', vendor: 'WINE MERCHANT', n: 10 }];
  const antes = M.cuenta({ sem, master, pendiente: P });
  const luego = M.cuenta({ sem, master, pendiente: [P[1]], mandado: [P[0]] });
  prueba('usado, pide y hay son los mismos', antes.usado === 65 && antes.pide === 16 && antes.hay === 68 && ['usado', 'pide', 'hay'].every(k => antes[k] === luego[k]), JSON.stringify([antes.usado, antes.pide, antes.hay]));
  prueba('y dice lo mandado y lo que falta', luego.mandado === 6 && luego.porMandar === 10 && luego.mandados.join() === 'LOOP' && antes.mandado === 0);
  prueba('sin nada pedido no hay tarjeta', M.cuenta({ sem, master }) === null);

  grupo('3. El aviso, producto por producto');
  prueba('alcanza: "Enough…"', antes.bien && !antes.faltan.length && antes.cerca === null);
  const usado = new Map([['Vodka', 16], ['Gin', 75]]);
  const corto = M.cuenta({ sem: Object.assign({}, sem, { usado }), master: [master[0], { item: 'Gin', vendor: 'LOOP', onHand: 202 }], pendiente: [{ item: 'Gin', vendor: 'LOOP', n: 78 }] });
  prueba('un total holgado no tapa la botella que falta', !corto.bien && corto.hay === 205 && corto.faltan[0].item === 'Vodka' && corto.faltan[0].tendra === 3, JSON.stringify(corto.faltan));
  prueba('y sale en su proveedor', corto.porVendor.get('LOOP').falta.item === 'Vodka');
  const cerca = M.cuenta({ sem: Object.assign({}, sem, { usado: new Map([['Vodka', 6.8], ['Gin', 75]]) }), master, pendiente: [{ item: 'Vodka', vendor: 'LOOP', n: 1 }, { item: 'Gin', vendor: 'LOOP', n: 40 }] });
  prueba('uno solo justo se nombra sin cambiar el veredicto', cerca.bien && cerca.cerca.item === 'Vodka' && cerca.cerca.tendra === 4);
  const casi = M.cuenta({ sem: Object.assign({}, sem, { usado: new Map([['Gin', 36]]) }), master: [{ item: 'Gin', vendor: 'LOOP', onHand: 0 }], pendiente: [{ item: 'Gin', vendor: 'LOOP', n: 35 }] });
  prueba('35 para 36 no se nombra', casi.bien && !casi.cerca);
  const tr = M.cuenta({ sem: Object.assign({}, sem, { usado }), master: [master[0], master[1]], pendiente: [{ item: 'Gin', vendor: 'LOOP', n: 78 }], entro: [{ item: 'Vodka', vendor: 'TRANSFER', n: 13 }] });
  prueba('lo recibido por transfer cubre, pero no es pedido', tr.bien && tr.pide === 78);

  grupo('4. Cada dos semanas');
  const dos = M.cuenta({ sem, master, pendiente: P, ciclo: (v) => (v === 'LOOP' ? 2 : 1) });
  prueba('su barra lleva las dos', dos.porVendor.get('LOOP').usado === 54 && dos.porVendor.get('LOOP').semanas === 2);
  prueba('el total sigue siendo de una', dos.usado === 65 && dos.porVendor.get('WINE MERCHANT').semanas === 1);

  grupo('5. Toda la barra ("on the shelf marca 802", 2026-12-27)');
  const Vs = (x, k) => [...x.porVendor.values()].reduce((n, b) => n + b[k], 0);
  prueba('cuenta también a quien no se le pide, lo sin proveedor y lo ya borrado', antes.usado === 65 && antes.hay === 68 && antes.porVendor.get('TRIAGE').hay === 4 && antes.porVendor.get('').usado === 4, JSON.stringify([...antes.porVendor]));
  prueba('el total es la suma de sus partes', Vs(antes, 'hay') === antes.hay && Vs(antes, 'usado') === antes.usado && Vs(antes, 'pide') === antes.pide);
  const suelto = M.cuenta({ sem, master, pendiente: P.concat({ item: 'Suelto', vendor: 'LOOP', n: 2 }) });
  prueba('lo pedido sin proveedor también cuenta', suelto.pide === 18 && suelto.usado === 65);
  const sinT5 = M.cuenta({ sem: Object.assign({}, sem, { usado: new Map([['Ron', 9], ['Gin', 5]]) }), master, pendiente: P });
  prueba('el aviso sólo juzga a quien se le pidió', sinT5.bien && !sinT5.cerca);
  const otro = M.cuenta({ sem, master, mandado: [{ item: 'Vino', vendor: 'LOOP', n: 3 }] });
  prueba('un vino pedido a LOOP cuenta en su proveedor', otro.porVendor.get('WINE MERCHANT').pide === 3 && otro.porVendor.get('LOOP').pide === 0);
  // La misma suma que live-cache.botellas (On the shelf): fila a fila.
  const rep = [{ item: 'Fireball', vendor: 'LOOP', onHand: 3 }, { item: 'Fireball', vendor: 'LOOP', onHand: 3 }, { item: 'Effen', vendor: 'LOOP', onHand: 1 }, { item: 'Triage', vendor: 'TRIAGE', onHand: 20 }, { item: 'Nada', vendor: '', onHand: 2 }];
  const lr = { Fireball: { live: 3, vendido: 0, llego: 0 }, Effen: { live: -0.2, vendido: 1.2, llego: 0 }, Triage: { live: 15, vendido: 5, llego: 0 } };
  const estante = M.cuenta({ sem, master: rep, pendiente: [{ item: 'Effen', vendor: 'LOOP', n: 1 }], vivo: (r) => lr[r.item] || null });
  prueba('lo que hay es On the shelf, con el repetido y el negativo', Math.abs(estante.hay - (3 + 3 - 0.2 + 15 + 2)) < 1e-9, estante.hay);

  grupo('6. Lo leído');
  const ordenes = [{ vendor: 'LOOP', createdAt: '2026-12-21T09:00:00', items: [{ item: 'Vodka', finalOrder: 6 }] },
    { vendor: 'LOOP', createdAt: '2026-12-14T09:00:00', items: [{ item: 'Vodka', finalOrder: 99 }] }];
  const filas = [fila('Vodka', 4), fila('Gin', 30), fila('Vino', 25)];
  const w = app({ abierta: '2026-12-21', filas, master, ordenes });
  prueba('antes de leer, nada', w.BarStockSemanaOrden.resumen([P[1]]) === null);
  const [a, b] = await Promise.all([w.BarStockSemanaOrden.cargar(), w.BarStockSemanaOrden.cargar()]);
  const x = w.BarStockSemanaOrden.resumen([P[1]]);
  prueba('sin Toast ni TripleSeat sale igual, sin fiestas', a && b && x && x.pide === 16 && x.usado === 59 && x.fiestas === null, x && x.pide);
  prueba('sólo cuenta las órdenes de este ciclo', x.mandado === 6);
  prueba('dos lecturas, ninguna escritura, y nada de Toast ni TripleSeat', w.pedidas.length === 2 && w.pedidas.every(p => p[0] === 'GET' && /inventory_snapshots/.test(p[1])), JSON.stringify(w.pedidas));
  prueba('volver a pintar no lee otra vez', (await w.BarStockSemanaOrden.cargar()) === false && w.pedidas.length === 2);
  const t = app({ abierta: '2026-12-21', filas, master, ordenes, ts: true, eventos: [{ dia: '2026-12-18', invitados: 90 }, { dia: '2026-12-23', invitados: 40 }] });
  await t.BarStockSemanaOrden.cargar();
  const xt = t.BarStockSemanaOrden.resumen([]);
  prueba('con TripleSeat, los invitados de cada semana', xt.fiestas.pasada === 90 && xt.fiestas.esta === 40);
  const t0 = app({ abierta: '2026-12-21', filas, master, ordenes, ts: true });
  await t0.BarStockSemanaOrden.cargar();
  prueba('con TripleSeat y sin eventos, sin la línea', t0.BarStockSemanaOrden.resumen([]).fiestas === null);
  for (const [n, o] of [['contando', { estado: 'counting' }], ['sin conteo', { estado: 'step2' }], ['semana saltada', { salto: true }]]) {
    const q = app(Object.assign({ abierta: '2026-12-21', filas, master, ordenes }, o));
    await q.BarStockSemanaOrden.cargar();
    prueba(n + ': sin tarjeta', q.BarStockSemanaOrden.resumen(P) === null);
  }
  const v = app({ abierta: '2026-12-14', filas, master, ordenes, reset: '2026-12-14T00:10:00' });
  await v.BarStockSemanaOrden.cargar();
  prueba('si lo contado ya no vale, ni se pide lo usado', v.pedidas.length === 1 && v.BarStockSemanaOrden.resumen(P) === null);

  grupo('7. Lo que queda ahora ("no tengo 4.4 woodford", 2026-12-27)');
  // Lo de Crown aquel domingo: 1.4 contadas, 3 pedidas y llegadas, 3.17 vendidas.
  const bar = [{ item: 'Woodford', vendor: 'LOOP', onHand: 1.4 }, { item: 'Gin', vendor: 'LOOP', onHand: 40 }];
  const LW = { live: 1.23, llego: 3, vendido: 3.17, de: ['CT-1 (invoice) +3'] }, LG = { live: 30, llego: 0, vendido: 10, de: [] };
  const vivo = (f) => (r) => f[r.item] || null;
  const semW = Object.assign({}, sem, { usado: new Map([['Woodford', 6.8], ['Gin', 30]]) });
  const pidio = [{ item: 'Woodford', vendor: 'LOOP', n: 3 }];
  const ya = M.cuenta({ sem: semW, master: bar, mandado: pidio, vivo: vivo({ Woodford: LW, Gin: LG }) });
  prueba('dice lo que queda, no lo contado más lo pedido', ya.cerca.item === 'Woodford' && ya.cerca.queda === 1.23 && ya.cerca.viene === 0, JSON.stringify(ya.cerca));
  prueba('el total es lo de Inventory, no lo del conteo', ya.ahora === true && Math.abs(ya.hay - 31.23) < 1e-9 && Math.abs(ya.porVendor.get('LOOP').hay - 31.23) < 1e-9, ya.hay);
  prueba('lo llegado no se suma otra vez en la barra', ya.porVendor.get('LOOP').viene === 0 && ya.pide === 3);
  prueba('el veredicto es el del día de la orden', ya.bien === M.cuenta({ sem: semW, master: bar, mandado: pidio }).bien && Math.abs(ya.cerca.tendra - 4.4) < 1e-9);
  const camino = M.cuenta({ sem: semW, master: bar, mandado: pidio, camino: pidio, pendiente: [{ item: 'Woodford', vendor: 'LOOP', n: 1 }],
    vivo: vivo({ Woodford: { live: 0.4, llego: 0, vendido: 1, de: [] }, Gin: LG }) });
  prueba('lo que viene y lo pendiente, aparte', camino.cerca.queda === 0.4 && camino.cerca.viene === 4 && camino.porVendor.get('LOOP').viene === 4 && camino.pide === 4, JSON.stringify(camino.cerca));
  const neg = M.cuenta({ sem: semW, master: bar, mandado: pidio, vivo: vivo({ Woodford: { live: -2, llego: 0, vendido: 3.4, de: [] }, Gin: LG }) });
  prueba('un LIVE en negativo suma como en On the shelf, y de él quedan cero', neg.hay === 28 && neg.cerca.queda === 0);
  const sinT = M.cuenta({ sem: semW, master: bar, mandado: pidio, vivo: vivo({ Woodford: { live: 4.4, llego: 3, vendido: 0, de: [] }, Gin: { live: 40, llego: 0, vendido: 0, de: [] } }) });
  prueba('sin ventas de Toast, lo contado y con su fecha', sinT.ahora === false && sinT.hay === 41.4 && sinT.cerca.queda === undefined && sinT.cerca.contado === 1.4 && sinT.porVendor.get('LOOP').viene === 3, JSON.stringify(sinT.cerca));
  const noVino = M.cuenta({ sem: semW, master: bar, mandado: pidio, vivo: vivo({ Woodford: { live: 1.4, llego: 0, vendido: 0, de: [] }, Gin: LG }) });
  prueba('pedido y facturado sin ello: se sabe que no entró', noVino.faltan[0].pedido === 3 && noVino.faltan[0].entro === 0 && noVino.faltan[0].tendra === 1.4 && /but the invoice has/.test(leer('src/mobile-orders.js')));
  const martes = M.cuenta({ sem: semW, master: bar, mandado: pidio, vivo: vivo({ Woodford: { live: 4.4, llego: 3, vendido: 0, de: [], med: [0, 0, 1, 1, 1, 2, 2] }, Gin: { live: 40, llego: 0, vendido: 0, de: [], med: [0, 0, 1, 1, 1, 2, 2] } }) });
  prueba('con Toast, lo llegado antes de la primera venta ya cuenta, como en Inventory', martes.ahora === true && martes.hay === 44.4 && martes.cerca.queda === 4.4);
  const visto = M.cuenta({ sem: semW, master: bar, mandado: pidio, vivo: vivo({ Woodford: { live: 0.5, llego: 3, vendido: 0, verificado: { n: 0.5 }, de: [] } }) });
  prueba('y si alguien miró la estantería, lo que vio', visto.cerca.queda === 0.5);
  // Con la app entera: qué está en el LIVE y qué no.
  const enApp = async (ords, f, listo) => {
    const q = app({ ahora: '2026-12-23T12:00:00', abierta: '2026-12-21', filas: [fila('Woodford', 6.8), fila('Gin', 30)], master: bar, ordenes: ords });
    q.BarStockLiveCache = { listo: () => listo !== false, fila: vivo(f) };
    await q.BarStockSemanaOrden.cargar();
    return q.BarStockSemanaOrden.resumen([]);
  };
  const ord = (arrivesAt, po) => ({ vendor: 'LOOP', createdAt: '2026-12-21T11:00:00', arrivesAt, poNumber: po || 'CT-1', items: [{ item: 'Woodford', finalOrder: 3 }] });
  const F0 = { Woodford: { live: 0.4, llego: 0, vendido: 1, de: [] }, Gin: LG };
  prueba('mientras se lee el LIVE, ninguna cifra', (await enApp([ord('2026-12-22T07:00:00')], F0, false)) === null);
  prueba('lo que ya llegó no viene', (await enApp([ord('2026-12-22T07:00:00')], { Woodford: LW, Gin: LG })).cerca.viene === 0);
  prueba('lo que llega después, sí', (await enApp([ord('2026-12-23T16:00:00')], F0)).cerca.viene === 3);
  prueba('lo recién llegado que el LIVE no sabe, también', (await enApp([ord('2026-12-23T11:50:00')], F0)).cerca.viene === 3);
  prueba('sin hora de llegada, hasta su factura', (await enApp([ord(null)], F0)).cerca.viene === 3 && (await enApp([ord(null)], { Woodford: LW, Gin: LG })).cerca.viene === 0);
  prueba('CT-1 no es CT-10', (await enApp([ord(null)], { Woodford: Object.assign({}, F0.Woodford, { de: ['CT-10 (invoice) +3'] }), Gin: LG })).cerca.viene === 3);

  grupo('8. Lo que vendió Toast, al lado ("los dos", 2026-12-27)');
  // Con el toast-sales de verdad: el número es el de su pantalla.
  const conToast = async (o) => {
    const q = app({ ahora: o.ahora || '2026-12-23T12:00:00', abierta: '2026-12-21', filas: [fila('Woodford', 6.8), fila('Gin', 30)], master: bar, ordenes: [ord('2026-12-22T07:00:00')] });
    const D7 = ['14', '15', '16', '17', '18', '19', '20', '21', '22'].map(x => '2026-12-' + x).filter(x => !o.hoy || x <= o.hoy);
    q.veces = 0; q.vendio = o.vendio || 4.55;
    q.BarStockToastUsage = { diaDeNegocio: () => o.hoy || '2026-12-23', ventasDesde: async () => { q.veces++; if (o.falla) throw new Error('x'); return {
      productos: o.nada ? [] : [{ producto: 'Woodford', porDia: Object.fromEntries(D7.map(x => [x, q.vendio])) }], ventas: [],
      dias: D7.filter(x => x !== o.falta).map(x => ({ business_date: x, complete: x !== o.aMedias, closed: x !== o.abierto && x !== o.aMedias, fetched_at: '2026-12-23T10:00:00Z' })) }; } };
    vm.runInContext(leer('src/toast-sales.js'), q, { filename: 'toast-sales' });
    await q.BarStockSemanaOrden.cargar();
    return q;
  };
  const q1 = await conToast({}), r1 = q1.BarStockSemanaOrden.resumen([]);
  const TSq = q1.BarStockToastSales, pantallaToast = TSq.semanaCal(await TSq.ahora(), 1);
  prueba('es el total de la pantalla de Toast, de los mismos siete días', pantallaToast.lunes === '2026-12-14' && r1.toast === pantallaToast.total.botellas && Math.abs(r1.toast - 31.85) < 1e-9, r1.toast);
  prueba('y lo usado sigue saliendo del conteo', r1.usado === 36.8);
  prueba('no pide Toast otra vez al volver a pintar', (await q1.BarStockSemanaOrden.cargar()) === false && q1.veces === 1);
  const V1 = await TSq.ahora(), dia1 = V1.dia;
  V1.dia = (f) => Object.assign(dia1(f), { botellas: 5 });
  prueba('si allí cambia, aquí también', (await q1.BarStockSemanaOrden.cargar()) === true && q1.BarStockSemanaOrden.resumen([]).toast === 35);
  prueba('sin ventas, sin cargar un día o si falla, no sale', (await conToast({ nada: true })).BarStockSemanaOrden.resumen([]).toast === null &&
    (await conToast({ falta: '2026-12-16' })).BarStockSemanaOrden.resumen([]).toast === null && (await conToast({ falla: true })).BarStockSemanaOrden.resumen([]).toast === null);
  prueba('sin Toast tampoco', x.toast === null);
  // El caso de Axel: contó el domingo por la noche, y ese día Toast lo cierra
  // de madrugada. Salía sólo lo del conteo.
  const noche = { ahora: '2026-12-21T01:00:00', hoy: '2026-12-20', abierto: '2026-12-20' };
  const qn = await conToast(noche), rn = qn.BarStockSemanaOrden.resumen([]), Tn = qn.BarStockToastSales;
  prueba('contando el domingo por la noche ya sale, y es el de su pantalla', rn.ws === '2026-12-14' && rn.toast !== null && rn.toast === Tn.semanaCal(await Tn.ahora(), 0).total.botellas && Math.abs(rn.toast - 31.85) < 1e-9, rn.toast);
  prueba('y el lunes temprano, antes de cerrar ese día, también', Math.abs((await conToast({ ahora: '2026-12-21T09:00:00', hoy: '2026-12-21', abierto: '2026-12-20' })).BarStockSemanaOrden.resumen([]).toast - 31.85) < 1e-9);
  prueba('con un día leído a medias, no', (await conToast({ ahora: noche.ahora, hoy: noche.hoy, aMedias: '2026-12-20' })).BarStockSemanaOrden.resumen([]).toast === null);

  grupo('9. Lo pedido que no llegó no se usó (Crown, Dec 21 – 27)');
  const norm = (t) => String(t).trim().toLowerCase();
  const orden = (id, created_at, vendor) => ({ id, created_at, vendor: vendor || 'SOUTHERN' });
  const it = (item, pedido, recibido) => ({ item, pedido, recibido });
  const L = (item, ini, ped, fin) => fila(item, ini + ped - fin, '2026-12-14', { on_hand_start: ini, ordered: ped, on_hand_end_adjusted: null });
  const semana = [L('Triple Sec', 12.1, 24, 7.2), L('Smirnoff', 5, 12, 6), L('Mozart', 1.1, 3, 1.35), L('Browne', 5.3, 4, 2), L('Sin Factura', 1, 6, 2), L('Pasado', 9, 2, 1), L('Vino T', 3, 2, 1)];
  const reparto = { norm, ordenes: [orden('a', '2026-12-14T11:00:00'), orden('b', '2026-12-15T11:00:00', 'LOOP'), orden('c', '2026-12-08T11:00:00'), orden('t', '2026-12-16T11:00:00', 'TRANSFER')],
    repartido: new Map([['a', [it('TRIPLE SEC', 24, 0), it('Smirnoff', 12, 12), it('Mozart', 3, 0), it('Browne', 4, 0)]], ['b', [it('Sin Factura', 6, 0)]],
      ['c', [it('Pasado', 2, 0), it('Otro', 1, 1)]], ['t', [it('Vino T', 2, 0), it('Otro', 1, 1)]]]) };
  const toastDe = (o) => (i) => o[i] || 0;
  const quita = (R, v) => new Map(M.sinLoQueFalto(semana, R, v).map(f => [f.item_name, Math.round(f.used * 100) / 100]));
  const u9 = quita(reparto, toastDe({ 'Triple Sec': 5.5, Smirnoff: 11, Browne: 7.4 }));
  prueba('24 pedidas que no vinieron: de 28.9 a 4.9', u9.get('Triple Sec') === 4.9, u9.get('Triple Sec'));
  prueba('lo que sí llegó no cambia', u9.get('Smirnoff') === 11);
  prueba('si sin ellas da menos de cero, es que llegaron con otro nombre', u9.get('Mozart') === 2.75, u9.get('Mozart'));
  prueba('si con ellas cuadra con Toast, también', u9.get('Browne') === 7.3, u9.get('Browne'));
  prueba('sin factura todavía, la orden cuenta entera', u9.get('Sin Factura') === 5);
  prueba('una orden de otra semana, o un transfer, no quita nada', u9.get('Pasado') === 10 && u9.get('Vino T') === 4);
  const conPrecio = (precio, l) => quita(Object.assign({}, reparto, { repartido: new Map([['a', [Object.assign(it('Triple Sec', 24, 0), { precio }), it('Smirnoff', 12, 12)]]]), sinNombre: new Map([['a', [l]]]) }), null).get('Triple Sec');
  prueba('si la factura trae las mismas botellas con un nombre que la app no conoce, tampoco se quita', conPrecio(4.49, { n: 24, precio: 4.49 }) === 28.9);
  prueba('pero otra cantidad u otro precio no es la misma', conPrecio(4.49, { n: 1, precio: 4.49 }) === 4.9 && conPrecio(4.49, { n: 24, precio: 54.99 }) === 4.9);
  const RCw = app(); vm.runInContext(leer('src/order-receipts.js'), RCw, { filename: 'order-receipts' });
  const fs2 = [{ order_id: 'f1', product_id: 1, quantity: 6, unit_price: 10 }, { order_id: 'f1', product_id: 2, quantity: 4, unit_price: 19.99 }, { order_id: 'f2', product_id: 3, quantity: 4, unit_price: 19.99 }];
  const rs2 = RCw.BarStockOrderReceipts.recibosDe(fs2, [{ product_id: 1, item_name: 'Gin' }], new Map([['f1', 'o1']]), []);
  const sn = RCw.BarStockOrderReceipts.sinNombre(fs2, rs2, new Map([['f1', 'o1']]));
  prueba('esas líneas salen de la factura de esa orden, no de otras', sn.size === 1 && JSON.stringify(sn.get('o1')) === '[{"n":4,"precio":19.99}]', JSON.stringify([...sn]));
  const u0 = quita(reparto, null);
  prueba('funciona sin Toast', u0.get('Triple Sec') === 4.9 && u0.get('Smirnoff') === 11 && u0.get('Mozart') === 2.75);
  prueba('sin facturas, todo como siempre', quita({ norm, ordenes: reparto.ordenes, repartido: new Map() }, null).get('Triple Sec') === 28.9 && quita(null, null).get('Triple Sec') === 28.9);
  prueba('lo guardado no se toca', Math.abs(semana[0].used - 28.9) < 1e-9);
  const conR = async (R) => {
    const q = app({ abierta: '2026-12-21', filas: semana, master: [{ item: 'Triple Sec', vendor: 'SOUTHERN', onHand: 7.2 }] });
    if (R) { q.BarStockOrderReceipts = { norm }; q.BarStockLive = { reparto: () => R }; }
    await q.BarStockSemanaOrden.cargar();
    return q.BarStockSemanaOrden.resumen([{ item: 'Triple Sec', vendor: 'SOUTHERN', n: 2 }]);
  };
  const c0 = await conR(null), c1 = await conR(reparto);
  prueba('la tarjeta y la barra lo usan, y el aviso deja de ser falso', Math.abs(c0.usado - c1.usado - 24 - 4) < 1e-9 && !c0.bien && c0.faltan[0].item === 'Triple Sec' && c1.bien, JSON.stringify([c0.usado, c1.usado, c1.faltan]));
  const live = leer('src/live-stock.js');
  prueba('el reparto es el que ya leyó el LIVE, y de esta locación', /alRepartir\(\{ ordenes: datos\.recortadas, repartido, sinNombre/.test(live) && /_reparto\.loc === locAbierta\(\)/.test(live) && !/order-receipts|invoice/.test(leer('src/semana-orden.js').replace(/\/\/.*/g, '')));

  grupo('10. En la pantalla');
  const mo = leer('src/mobile-orders.js'), css = leer('styles/mobile-app.css'), html = leer('index.html');
  prueba('el texto que escogió Axel, en un solo sitio', M.TEXTO.bien === 'Enough for another week like last week' && M.TEXTO.mal === 'Not enough for another week like last week' && !/another week like/.test(mo));
  prueba('a media semana, de lo que falta de ella', M.TEXTO.bienResta === 'Enough to finish a week like last week' && /x\.ahora && semVieja\(x\)/.test(mo));
  prueba('ya no hay nada "Not in this total"', !/Not in this total/.test(mo));
  prueba('nunca "you’d have" con una suma', !/you’d have/.test(mo));
  prueba('cada número con su nombre, y sin Toast las tres de siempre', /sold in Toast/.test(mo) && /used by count/.test(mo) && /x\.toast == null \? `<div><b>\$\{ent\(x\.usado\)\}<\/b>used \$\{esc\(cuando\)\}/.test(mo) && /sold in Toast \$\{esc\(cuando\)\}/.test(mo) && css.includes('.m-sv-4'));
  prueba('nada de "Covers N%"', !/covers \$|Covers \d/i.test(mo.slice(mo.indexOf('function semanaHtml'), mo.indexOf('function pintarResumen'))));
  prueba('la tarjeta sale con lista y con todo mandado', (mo.match(/\$\{semanaHtml\(sem\)\}/g) || []).length === 2);
  prueba('se abre y se cierra, y se recuerda en el teléfono', /<details class="m-trip-car m-sv" id="moSemana"\$\{svAbierta\(\) \? ' open' : ''\}>/.test(mo) && /localStorage\.getItem\(SV_LLAVE\) === '1'/.test(mo) &&
    /localStorage\.setItem\(SV_LLAVE, d\.open/.test(mo) && (mo.match(/^ +engancharSemana\(host\);/gm) || []).length === 2);
  prueba('cerrada dice si alcanza y nombra lo que falta', /const corta = x\.bien \?[^;]*x\.cerca[^;]*T\.mal[^;]*x\.faltan\.map/.test(mo) && css.includes('.m-sv[open] .m-sv-corta { display: none; }'));
  prueba('no toca cantidades ni guarda', !/updateFinalOrder|setOrderOverride|PATCH|POST/.test(leer('src/semana-orden.js')));
  prueba('carga antes que mobile-orders y después de sugerencia', html.indexOf('src/semana-orden.js') > html.indexOf('src/sugerencia.js') && html.indexOf('src/semana-orden.js') < html.indexOf('src/mobile-orders.js'));
  prueba('sus estilos existen', ['m-sv-cab', 'm-sv-b', 'm-sv-t', 'm-sv-av'].every(c => css.includes('.' + c)));

  console.log('\n' + ok + ' bien, ' + mal + ' mal');
  process.exit(mal ? 1 : 0);
})();
