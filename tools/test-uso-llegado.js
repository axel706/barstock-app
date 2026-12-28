#!/usr/bin/env node
/*
 * ── Lo que nunca llegó no se usó ──────────────────────────────────────
 *
 * src/uso-llegado.js (Axel, 2026-12-28: "la aplicación no debería contarlo
 * como uso porque nunca llegaron"). Lo que se protege:
 *   1. Las 24 Triple Sec de Crown: 28.9 → 4.9.
 *   2. Sin prueba (factura enlazada que traiga la mitad) no se quita nada.
 *   3. Lo que llegó con otro nombre, o que Toast vendió, se queda.
 *   4. Lo que llega después del cierre.
 *   5. Pour·IQ de verdad: su meta baja de 39 a 22.
 *   6. Todos leen la misma función, sin escribir y sin leer dos veces.
 *   node tools/test-uso-llegado.js
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const RAIZ = path.join(__dirname, '..');
let ok = 0, mal = 0;
const prueba = (n, c, d) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + d : '')); } };
const grupo = (t) => console.log('\n' + t);
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const norm = (t) => String(t).trim().toLowerCase();

function app(mods, mas) {
  const w = Object.assign({ console: { warn() {}, log() {} }, Math, JSON, Intl, Promise, Map, Set, Date, String, Number, Array, encodeURIComponent, setTimeout, clearTimeout }, mas);
  w.window = w; w.BARSTOCK_CONFIG = { LOCATION_NAME: 'Bar', SUPABASE_URL: 'http://x', SUPABASE_KEY: 'k' };
  vm.createContext(w);
  for (const m of ['week', 'uso-llegado'].concat(mods || [])) vm.runInContext(leer('src/' + m + '.js'), w, { filename: m });
  return w;
}
const it = (item, pedido, recibido, mas) => Object.assign({ item, pedido, recibido, precio: 0 }, mas);
const fila = (item, ini, ped, fin, ws, mas) => Object.assign({ item_name: item, code: '', week_start: ws || '2026-12-21', on_hand_start: ini, ordered: ped, on_hand_end: fin, on_hand_end_adjusted: null, used: Math.round((ini + ped - fin) * 100) / 100 }, mas);
const orden = (id, dia, vendor) => ({ id, created_at: dia + 'T11:00:00', vendor: vendor || 'SOUTHERN' });
const R = (o) => Object.assign({ norm, enlazadas: new Set((o.ordenes || []).map(x => x.id)), sinNombre: new Map() }, o);

(async () => {
  const U = app().BarStockUsoLlegado;
  const de = (filas, r, v) => new Map(U.corregirCon(filas, r, v).map(f => [f.item_name + '|' + f.week_start, Math.round(U.usadoDe(f) * 100) / 100]));
  const sem = [fila('Triple Sec', 12.1, 24, 7.2), fila('Smirnoff', 5, 12, 6), fila('Mozart', 1.1, 3, 1.35), fila('Browne', 5.3, 4, 2), fila('Vino T', 3, 2, 1), fila('Salió', 55.5, -20, 30)];
  const so = [orden('a', '2026-12-21'), orden('t', '2026-12-22', 'TRANSFER')];
  const rep = new Map([['a', [it('TRIPLE SEC', 24, 0), it('Smirnoff', 12, 12), it('Mozart', 3, 0), it('Browne', 4, 0), it('Gin', 1, 1), it('Ron', 1, 1), it('Rye', 1, 1), it('Salió', 5, 0)]], ['t', [it('Vino T', 2, 0), it('Otro', 1, 1)]]]);
  const buena = R({ ordenes: so, repartido: rep });

  grupo('1. El caso de Axel');
  const a = de(sem, buena, (i) => ({ 'Triple Sec': 5.5, Browne: 7.4 })[i] || 0);
  prueba('24 pedidas que no vinieron: de 28.9 a 4.9', a.get('Triple Sec|2026-12-21') === 4.9, a.get('Triple Sec|2026-12-21'));
  prueba('lo que sí llegó no cambia', a.get('Smirnoff|2026-12-21') === 11);
  prueba('un transfer no es una orden, y lo que salió por traspaso no es lo que faltó', a.get('Vino T|2026-12-21') === 4 && a.get('Salió|2026-12-21') === 5.5, a.get('Salió|2026-12-21'));
  prueba('la fila leída no se toca', sem[0].used === 28.9 && sem[0].usado_llegado === undefined);
  const s2 = U.corregirCon([fila('Triple Sec', 12.1, 24, 7.2, null, { on_hand_end_adjusted: 8 })], buena)[0];
  prueba('un cierre corregido a mano manda, y sigue ahí', Math.abs(U.usadoDe(s2) - 4.1) < 1e-9 && s2.on_hand_end_adjusted === 8, U.usadoDe(s2));

  grupo('2. Sin prueba no se quita nada');
  prueba('sin facturas ni reparto', de(sem, null).get('Triple Sec|2026-12-21') === 28.9 && de(sem, R({ ordenes: so, repartido: new Map() })).get('Triple Sec|2026-12-21') === 28.9);
  prueba('con recibos sueltos y sin factura enlazada', de(sem, R({ ordenes: so, repartido: rep, enlazadas: new Set() })).get('Triple Sec|2026-12-21') === 28.9);
  const poca = R({ ordenes: so, repartido: new Map([['a', [it('Triple Sec', 24, 0), it('Smirnoff', 12, 12), it('Ron', 2, 0)]]]) });
  prueba('una factura con menos de la mitad de la orden', de(sem, poca).get('Triple Sec|2026-12-21') === 28.9);
  prueba('la orden de otra semana', de(sem, R({ ordenes: [orden('a', '2026-12-15')], repartido: rep })).get('Triple Sec|2026-12-21') === 28.9);

  grupo('3. Sí llegó, con otro nombre');
  prueba('si sin ellas da menos de cero', a.get('Mozart|2026-12-21') === 2.75, a.get('Mozart|2026-12-21'));
  prueba('si con ellas cuadra con Toast', a.get('Browne|2026-12-21') === 7.3);
  const otro = (l) => de(sem, R({ ordenes: so, repartido: new Map([['a', [it('Triple Sec', 24, 0, { precio: 4.49 }), it('Smirnoff', 12, 12)]]]), sinNombre: new Map([['a', [l]]]) })).get('Triple Sec|2026-12-21');
  prueba('la factura trae las mismas con un nombre que la app no conoce', otro({ n: 24, precio: 4.49 }) === 28.9);
  prueba('otra cantidad u otro precio no es la misma', otro({ n: 1, precio: 4.49 }) === 4.9 && otro({ n: 24, precio: 54.99 }) === 4.9);
  const w1 = app(['order-receipts']), RC = w1.BarStockOrderReceipts;
  const fs2 = [{ order_id: 'f1', product_id: 1, quantity: 6, unit_price: 10 }, { order_id: 'f1', product_id: 2, quantity: 4, unit_price: 19.99 }, { order_id: 'f2', product_id: 3, quantity: 4, unit_price: 19.99 }];
  const due = new Map([['f1', 'o1']]), sn = RC.sinNombre(fs2, RC.recibosDe(fs2, [{ product_id: 1, item_name: 'Gin' }], due, []), due);
  prueba('esas líneas salen de la factura de esa orden, no de otras', sn.size === 1 && JSON.stringify(sn.get('o1')) === '[{"n":4,"precio":19.99}]', JSON.stringify([...sn]));

  grupo('4. Lo que llega después del cierre');
  const tarde = (sig, otras) => de([fila('Triple Sec', 12.1, 24, 7.2, '2026-12-14')].concat(sig || []), R({ ordenes: [orden('a', '2026-12-14')].concat(otras ? [orden('b', '2026-12-22')] : []), repartido: new Map([['a', [it('Triple Sec', 24, 24, { ultimaFactura: Date.parse('2026-12-22T05:00:00Z') }), it('Gin', 1, 1)]], ['b', otras || []]]) }));
  const t1 = tarde(fila('Triple Sec', 7.2, 0, 25.2, '2026-12-21'));
  prueba('no es uso de la semana en que se pidió, y entra en la que llegó', t1.get('Triple Sec|2026-12-14') === 4.9 && t1.get('Triple Sec|2026-12-21') === 6, JSON.stringify([...t1]));
  prueba('si aquella semana no sale negativa, ya estaban contadas', tarde(fila('Triple Sec', 7.2, 0, 2, '2026-12-21')).get('Triple Sec|2026-12-14') === 28.9);
  const t2 = tarde(fila('Triple Sec', 7.2, 24, 25.2, '2026-12-21'));
  prueba('contestó "Yes, 24" en Counts: se quitan de la anterior y no se suman dos veces', t2.get('Triple Sec|2026-12-14') === 4.9 && t2.get('Triple Sec|2026-12-21') === 6, JSON.stringify([...t2]));
  prueba('pero lo que pidió esa semana no es eso', tarde(fila('Triple Sec', 7.2, 24, 25.2, '2026-12-21'), [it('Triple Sec', 24, 24)]).get('Triple Sec|2026-12-14') === 28.9);
  prueba('con esa semana abierta vale la fecha', tarde().get('Triple Sec|2026-12-14') === 4.9);

  grupo('5. Pour·IQ con la historia de Crown');
  const H = [['2026-07-13', 12], ['2026-07-20', 0], ['2026-07-27', 24], ['2026-08-03', 0], ['2026-08-10', -8], ['2026-08-17', 5.57], ['2026-08-25', 14.43], ['2026-08-31', 0.46], ['2026-09-07', -1.18], ['2026-09-21', 6.52],
    ['2026-09-28', 7.84], ['2026-10-05', 10.02], ['2026-10-12', 11.55], ['2026-10-19', 5.79], ['2026-10-26', 7], ['2026-11-02', 8.1], ['2026-11-09', 7.25], ['2026-11-16', 12.2], ['2026-11-23', 10.25], ['2026-11-30', 11.3], ['2026-12-07', 13.6], ['2026-12-14', 15.2]]
    .map(([ws, used], i) => ({ id: 'h' + i, item_name: 'Triple Sec', code: 'ST', week_start: ws, used, ordered: 12, on_hand_start: null, on_hand_end: [0, 1, 2, 3, 6].includes(i) ? 0 : 5, on_hand_end_adjusted: null }));
  const piq = async (mas) => {
    const pedidas = [];
    const w = app(['par-paso', 'par-intelligence'], Object.assign({
      BarStockInventoryCloud: { fetchLocationId: async () => 'loc' }, BarStockOrderReceipts: { norm },
      fetch: async (u, x) => { pedidas.push([(x && x.method) || 'GET', u]); const r = /\/locations/.test(u) ? [{ id: 'loc' }] : /inventory_snapshots/.test(u) && !/offset=[1-9]/.test(u) ? H.concat(Object.assign(fila('Triple Sec', 12.1, 24, 7.2), { id: 'z', code: 'ST' })) : []; return { ok: true, status: 200, json: async () => r }; } }, mas));
    const m = await w.BarStockParIntelligence.getPendingAdjustments([{ item: 'Triple Sec', code: 'ST', suggested: 21, onHand: 7.2 }]);
    return Object.assign({ pedidas }, m.get('Triple Sec||ST'));
  };
  const p0 = await piq({}), p1 = await piq({ BarStockLive: { leerReparto: async () => buena } });
  prueba('meta 39 contándolas, 22 sin ellas, y ya no pide subir el par', p0.suggestedOptimal === 39 && p0.adjustment === 3 && p1.suggestedOptimal === 22 && p1.adjustment === 0, JSON.stringify([p0.avgUsed, p0.suggestedOptimal, p1.avgUsed, p1.suggestedOptimal]));
  prueba('no escribe nada', p1.pedidas.every(p => p[0] === 'GET'));
  const p2 = await piq({ BarStockLive: { leerReparto: async () => { throw new Error('x'); } } });
  prueba('si las facturas fallan, lo de siempre', p2.suggestedOptimal === 39);

  grupo('6. Una función para todos, y sin leer dos veces');
  for (const f of ['par-intelligence', 'product-weeks', 'count-insight', 'item-info']) prueba(f + ' la usa', /BarStockUsoLlegado\.corregir\(|UL\.corregir\(/.test(leer('src/' + f + '.js')) && /usado_llegado/.test(leer('src/' + f + '.js')));
  prueba('semana-orden también', /UL\.corregirCon\(/.test(leer('src/semana-orden.js')));
  const html = leer('index.html'), i = (m) => html.indexOf('src/' + m + '.js');
  prueba('carga antes que quien pinta con ella', i('uso-llegado') > i('live-stock') && i('uso-llegado') < i('product-weeks') && i('uso-llegado') < i('semana-orden'));
  const M = (leer('lib/morning-cron.js').match(/const MODULOS = \[([\s\S]*?)\]/) || ['', ''])[1].split(/[',\s]+/);
  prueba('el correo y los avisos la cargan antes que Pour·IQ', M.indexOf('uso-llegado') > M.indexOf('week') && M.indexOf('uso-llegado') < M.indexOf('par-intelligence'));
  // Con live-stock y toast-usage de verdad: una lectura para los dos.
  let leidas = 0, ventas = 0;
  const oyen = {};
  const w2 = app(['live-stock'], { BarStockInventoryCloud: { fetchLocationId: async () => 'loc' }, state: { master: [] }, BarStockCycle: { isLoaded: () => true, startedAt: () => null },
    BarStockEvents: { on: (n, f) => { (oyen[n] = oyen[n] || []).push(f); } },
    BarStockToastUsage: { desdeElConteo: async () => ({ estado: 'listo', conteo: '2026-12-28T05:33:00Z', desde: '2026-12-28', dias: [], productos: [] }) },
    BarStockOrderReceipts: { norm, leer: async () => { leidas++; return { recortadas: [], lineas: [], facturas: [], enlaces: [], manuales: [{ order_id: 'f', vendor_order_id: 'o' }] }; }, recibosDe: () => [], repartir: () => new Map() } });
  const L = w2.BarStockLive;
  const r1 = await L.leerReparto();
  prueba('leerReparto dice qué órdenes tienen factura enlazada', r1.enlazadas.has('o') && leidas === 1);
  await L.ahora();
  prueba('el LIVE que viene detrás usa lo mismo', leidas === 1 && !!L.reparto());
  await L.ahora();
  prueba('el siguiente vuelve a leer', leidas === 2);
  await L.leerReparto();
  prueba('con el LIVE leído, Pour·IQ no lee nada', leidas === 2);
  oyen.invoicesUpdated.forEach(f => f());
  await L.ahora();
  prueba('una factura nueva se vuelve a leer', leidas === 3);
  const tu = leer('src/toast-usage.js');
  prueba('run-out se lleva las ventas que leyó Pour·IQ', /U\.tomarVentas && U\.tomarVentas\(de\)/.test(leer('src/run-out.js')) && /_compartida = null;\s+return x && x\.loc/.test(tu) && Number((leer('src/run-out.js').match(/DIAS_HISTORIA = (\d+)/) || [])[1]) === Number((leer('src/uso-llegado.js').match(/DIAS_TOAST = (\d+)/) || [])[1]));

  console.log('\n' + ok + ' bien, ' + mal + ' mal');
  process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
