#!/usr/bin/env node
/*
 * ── Cada cuántas semanas se pide, y lo comprado en la tienda ─────────
 *
 * Axel, 2026-12-11 (fase 1 del plan "que BarStock aprenda el ritmo de
 * cada restaurante"). En Crown el Kamora se acabó: Southern se pide cada
 * dos semanas y la sugerencia cubría una, y lo comprado en LOOP no
 * contaba como consumo en Pour·IQ. Lo que se protege:
 *   1. Cada proveedor tiene su ciclo, 1 a 6 semanas; sin ponerlo (o sin
 *      la migración 056), cada semana, como siempre.
 *   2. La sugerencia cubre hasta la orden SIGUIENTE: con ciclo 2, dos
 *      semanas, y lo dice. Con ciclo 1, el texto de siempre.
 *   3. Settings › Delivery deja elegirlo y lo guarda; sin la 056, un
 *      ciclo semanal se guarda igual.
 *   4. Una orden rápida (tienda) suma a lo pedido de la semana en que
 *      se compró; en una semana ya cerrada, también a su used.
 *   5. Un traspaso no (él ajusta su semana), y borrar una compra de
 *      tienda resta lo mismo, pero no la de antes de este cambio, que
 *      nunca sumó.
 *   6. La migración sólo añade una columna y pone Southern de Crown a 2.
 *
 *   node tools/test-ciclo-tienda.js
 */
const path = require('path');
const fs = require('fs');
const { JSDOM } = require('jsdom');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);
const esperar = (ms) => new Promise(r => setTimeout(r, ms || 0));
// Una hora de Nueva York (invierno, UTC−5) a milisegundos.
const NY = (s) => { const [d, h] = s.split(' '); return Date.parse(d + 'T' + h + ':00Z') + 5 * 3600e3; };

// Un PostgREST de mentira: sólo lo que usa par-intelligence para leer y
// cambiar inventory_snapshots (eq, lt, neq, is.null, order, limit).
function tabla(filas) {
  const pasa = (f, campo, cond) => {
    const v = f[campo];
    if (cond === 'is.null') return v === null || v === undefined;
    const [op, ...resto] = cond.split('.');
    const x = decodeURIComponent(resto.join('.'));
    if (op === 'eq') return String(v ?? '') === x;
    if (op === 'neq') return String(v ?? '') !== x;
    if (op === 'lt') return String(v) < x;
    if (op === 'lte') return String(v) <= x;
    return true;
  };
  async function fetch(url, opt = {}) {
    const u = new URL(url);
    const json = (b) => ({ ok: true, status: 200, json: async () => b, text: async () => JSON.stringify(b) });
    if (u.pathname.endsWith('/locations')) return json([{ id: 'loc-1' }]);
    const conds = [];
    let orden = null, limite = Infinity;
    for (const [k, v] of u.searchParams) {
      if (k === 'select' || k === 'offset' || k === 'on_conflict') continue;
      if (k === 'order') { orden = v; continue; }
      if (k === 'limit') { limite = Number(v); continue; }
      conds.push([k, v]);
    }
    let sel = filas.filter(f => conds.every(([k, v]) => pasa(f, k, v)));
    if (orden) {
      const [c, dir] = orden.split('.');
      sel = sel.slice().sort((a, b) => (String(a[c]) < String(b[c]) ? -1 : 1) * (dir === 'desc' ? -1 : 1));
    }
    sel = sel.slice(0, limite);
    if ((opt.method || 'GET') === 'PATCH') {
      const cambio = JSON.parse(opt.body);
      sel.forEach(f => Object.assign(f, cambio));
      return json(null);
    }
    return json(sel.map(f => ({ ...f })));
  }
  return fetch;
}


function pour(filas, semana) {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/' });
  const w = dom.window;
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://sb.test', SUPABASE_KEY: 'k', LOCATION_NAME: 'The Crown Tavern' };
  w.console = { log() {}, warn() {}, error() {} };
  w.fetch = tabla(filas);
  for (const f of ['week', 'par-intelligence']) {
    new Function('window', 'fetch', 'console', 'document', leer('src/' + f + '.js'))(w, w.fetch, w.console, w.document);
  }
  w.BarStockParIntelligence.setWeekStartOverride(semana);
  return w;
}
const snap = (id, semana, item, o = {}) => ({
  id, location_id: 'loc-1', week_start: semana, item_name: item, code: '',
  on_hand_start: 3, ordered: null, on_hand_end: null, used: null, ...o
});

function montar(o) {
  o = o || {};
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/', runScripts: 'outside-only' });
  const w = dom.window;
  w.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  w.scrollTo = () => {};
  w.CSS = { escape: (s) => String(s) };
  w.BarStockEvents = { on() {}, emit() {} };
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://sb.test', SUPABASE_KEY: 'k', ACCOUNT_ID: 'wjm', LOCATION_NAME: 'The Crown Tavern' };
  w.getActiveVendors = () => ['LOOP', 'WINE MERCHANT'];
  w.__peticiones = [];
  w.fetch = async (url, op) => {
    const u = String(url);
    w.__peticiones.push({ url: u, metodo: (op && op.method) || 'GET', cuerpo: op && op.body ? JSON.parse(op.body) : null });
    const r = (status, b) => ({ ok: status < 400, status, json: async () => b, text: async () => JSON.stringify(b) });
    if (u.includes('/locations?')) return r(200, [{ id: 'loc-1' }]);
    if (u.includes('/vendor_defaults') && (!op || !op.method)) return r(200, o.filas || [{ vendor: 'LOOP', vendor_email: 'o@loop.com', delivery_day: 2, delivery_time: '07:00:00' }]);
    if (u.includes('/vendor_defaults')) {
      const c = op && op.body ? JSON.parse(op.body) : {};
      if (o.sin056 && 'order_cycle_weeks' in c) return r(400, { message: 'Could not find the \'order_cycle_weeks\' column of \'vendor_defaults\'' });
      return r(201, {});
    }
    return r(404, {});
  };
  w.eval(leer('src/dialog.js'));
  w.eval(leer('src/mobile-shell.js'));
  w.eval(leer('src/vendor-defaults-cloud.js'));
  w.eval(leer('src/vendor-delivery.js'));
  w.eval(leer('src/mobile-settings.js'));
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  w.BarStockMobile.register({ id: 'home', icon: 'ti-home', label: 'Home', tab: true, orden: 1, mount(h) { h.innerHTML = 'Home'; } });
  return w;
}
async function aDelivery(w) {
  w.BarStockMobile.ir('home'); w.BarStockMobile.ir('settings'); await esperar(10);
  w.document.querySelector('[data-p="delivery"]').click(); await esperar(40);
  return w.document.querySelector('.m-screen[data-screen="settings"]');
}
const fila = (caja, v) => caja.querySelector('[data-v="' + v + '"]');

(async () => {

grupo('1 · el ciclo (src/vendor-delivery.js)');
const w = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only' }).window;
w.console = { log() {}, warn() {}, error() {} };
w.eval(leer('src/pedido.js'));
w.eval(leer('src/vendor-delivery.js'));
w.eval(leer('src/sugerencia.js'));
const D = w.BarStockVendorDelivery, S = w.BarStockSugerencia, P = w.BarStockPedido;
prueba('de 1 a 6 semanas', JSON.stringify(Array.from(D.CICLOS)) === '[1,2,3,4,5,6]');
prueba('sin ciclo, o fuera de rango: cada semana', D.ciclo({}) === 1 && D.ciclo({ order_cycle_weeks: null }) === 1 && D.ciclo({ order_cycle_weeks: 9 }) === 1 && D.ciclo(null) === 1);
prueba('el que se guardó', D.ciclo({ order_cycle_weeks: 2 }) === 2 && D.ciclo({ order_cycle_weeks: '6' }) === 6);
prueba('los textos', D.cicloTexto(1) === 'Every week' && D.cicloTexto(2) === 'Every 2 weeks');
const SOUTH = { delivery_day: 3, delivery_time: '16:00:00' };
const llega = new Date(NY('2026-12-16 16:00')).toISOString();
prueba('ciclo 1: la entrega de la semana siguiente', Date.parse(D.entregaTrasCiclo(SOUTH, llega)) === NY('2026-12-23 16:00'), D.entregaTrasCiclo(SOUTH, llega));
prueba('ciclo 2: la de dos semanas después', Date.parse(D.entregaTrasCiclo(Object.assign({ order_cycle_weeks: 2 }, SOUTH), llega)) === NY('2026-12-30 16:00'));
prueba('ciclo 6: seis semanas', Date.parse(D.entregaTrasCiclo(Object.assign({ order_cycle_weeks: 6 }, SOUTH), llega)) === NY('2027-01-27 16:00'));
prueba('la llegada de la orden no cambia (siguienteEntrega igual)', Date.parse(D.siguienteEntrega(Object.assign({ order_cycle_weeks: 2 }, SOUTH), NY('2026-12-14 10:00'))) === NY('2026-12-16 16:00'));

grupo('2 · la sugerencia cubre hasta la orden siguiente');
{
  const LUNES = NY('2026-12-14 10:00');
  const dem = { porDia: [1, 1, 1, 1, 1, 1.5, 1.5], semanal: 8, sigma: 1.5, tendencia: 1, reciente: 8 };
  const filas = { Kamora: { dem, viene: [] } };
  w.BarStockLiveCache = { cargar: () => null, fila: (r) => filas[r.item] || null, cuanto: () => 10 };
  w.parAdjustments = new Map();
  let ciclo = null;
  w.BarStockVendorDefaults = { getDefaults: async () => Object.assign({ order_cycle_weeks: ciclo }, SOUTH) };
  await S.preparar('SOUTHERN');
  const uno = S.para({ item: 'Kamora', vendor: 'SOUTHERN', code: '' }, LUNES);
  const e1 = P.cuantoPedir(Object.assign({ dem, stock: 10, viene: [], ahora: LUNES, llegada: NY('2026-12-16 16:00'), siguiente: NY('2026-12-23 16:00') }, P.redondeoPara({ vendor: 'SOUTHERN' })));
  prueba('ciclo 1: como siempre, una semana', uno && uno.pedir === e1.pedir && uno.semanas === 1, JSON.stringify([uno && uno.pedir, e1.pedir]));
  prueba('…y el texto de siempre', uno && /^to last until next Wed 4 PM: uses /.test(uno.texto), uno && uno.texto);
  ciclo = 2;
  S.olvidar();
  await S.preparar('SOUTHERN');
  const dos = S.para({ item: 'Kamora', vendor: 'SOUTHERN', code: '' }, LUNES);
  const e2 = P.cuantoPedir(Object.assign({ dem, stock: 10, viene: [], ahora: LUNES, llegada: NY('2026-12-16 16:00'), siguiente: NY('2026-12-30 16:00') }, P.redondeoPara({ vendor: 'SOUTHERN' })));
  prueba('ciclo 2: lo de dos semanas', dos && dos.pedir === e2.pedir && Math.abs(dos.uso - e2.uso) < 1e-9 && dos.siguiente && Date.parse(dos.siguiente) === NY('2026-12-30 16:00'),
    JSON.stringify([dos && dos.pedir, e2.pedir]));
  prueba('…que es más que lo de una', dos && uno && dos.pedir > uno.pedir, JSON.stringify([uno && uno.pedir, dos && dos.pedir]));
  prueba('…y lo dice con la fecha', dos && /^to last 2 weeks, until Wed Dec 30 4 PM: uses /.test(dos.texto), dos && dos.texto);
  const v = S.ventana && S.ventana('SOUTHERN', LUNES);
  prueba('la ventana de eventos también llega a la orden siguiente', !!v && v.hasta === '2026-12-30' && Date.parse(v.siguiente) === NY('2026-12-30 16:00'), JSON.stringify(v));
}

grupo('3 · Settings › Delivery');
{
  const v = montar({ filas: [{ vendor: 'LOOP', delivery_day: 2, delivery_time: '07:00:00' }, { vendor: 'WINE MERCHANT', delivery_day: 3, delivery_time: '16:00:00', order_cycle_weeks: 2 }] });
  v.__olvidado = 0;
  v.BarStockSugerencia = { olvidar: () => { v.__olvidado++; } };
  let caja = await aDelivery(v);
  prueba('la lista dice el ciclo cuando no es semanal', /Arrives Wed · 4:00 PM · every 2 weeks/.test(fila(caja, 'WINE MERCHANT').textContent), fila(caja, 'WINE MERCHANT').textContent);
  prueba('…y no lo dice si es semanal', !/every/.test(fila(caja, 'LOOP').textContent));
  fila(caja, 'WINE MERCHANT').click(); await esperar(10);
  const h = v.document.getElementById('mSheet');
  const sel = h && h.querySelector('#msEntCiclo');
  prueba('la hoja tiene la rueda del ciclo, con lo guardado', !!sel && sel.value === '2' && sel.options.length === 6 && sel.options[5].textContent === 'Every 6 weeks');
  sel.value = '3';
  h.querySelector('#msEntOk').click(); await esperar(40);
  const e = v.__peticiones.filter(p => p.metodo === 'POST');
  prueba('lo guarda con el día y la hora', e.length === 1 && e[0].cuerpo.order_cycle_weeks === 3 && e[0].cuerpo.delivery_day === 3, JSON.stringify(e[0] && e[0].cuerpo));
  caja = v.document.querySelector('.m-screen[data-screen="settings"]');
  prueba('y la lista lo dice', /every 3 weeks/.test(fila(caja, 'WINE MERCHANT').textContent));
  prueba('y la sugerencia lo toma ya, sin recargar', v.__olvidado === 1, v.__olvidado);
  fila(caja, 'WINE MERCHANT').click(); await esperar(10);
  v.document.querySelector('#msEntCiclo').value = '1';
  v.document.querySelector('#msEntOk').click(); await esperar(40);
  const b = v.__peticiones.filter(p => p.metodo === 'POST')[1];
  prueba('volver a semanal lo deja vacío', !!b && b.cuerpo.order_cycle_weeks === null, JSON.stringify(b && b.cuerpo));
}
{
  const v = montar({ sin056: true });
  const caja = await aDelivery(v);
  fila(caja, 'LOOP').click(); await esperar(10);
  v.document.querySelector('#msEntDia').value = '4';
  v.document.querySelector('#msEntOk').click(); await esperar(40);
  const e = v.__peticiones.filter(p => p.metodo === 'POST');
  prueba('sin la 056, semanal: se guarda sin la columna', e.length === 2 && !('order_cycle_weeks' in e[1].cuerpo) && !v.document.getElementById('mSheet'), JSON.stringify(e.map(x => x.cuerpo)));
  fila(v.document.querySelector('.m-screen[data-screen="settings"]'), 'LOOP').click(); await esperar(10);
  v.document.querySelector('#msEntCiclo').value = '2';
  v.document.querySelector('#msEntOk').click(); await esperar(40);
  const err = v.document.querySelector('#mSheet .m-ent-err');
  prueba('…pero un ciclo de 2 dice lo que contestó Supabase', !!err && !err.hidden && /order_cycle_weeks/.test(err.textContent), err && err.textContent);
}

grupo('4 · lo comprado en la tienda cuenta como consumo');
{
  const filas = [snap('a', '2026-12-07', 'Kamora', { ordered: 12 })];
  const p = pour(filas, '2026-12-07');
  await p.BarStockParIntelligence.updateSnapshotOrdered([{ item: 'Kamora', code: '', finalOrder: 2 }], { tienda: true, cuando: '2026-12-09T15:00:00Z' });
  prueba('suma a lo pedido de su semana', filas[0].ordered === 14, 'ordered ' + filas[0].ordered);
}
{
  // Comprado el sábado 6 (semana del 30), registrado el martes 9, ya con
  // la semana del 30 cerrada por el conteo del domingo 7.
  const filas = [snap('v', '2026-11-30', 'Kamora', { ordered: 12, on_hand_end: 1, used: 14 }), snap('a', '2026-12-07', 'Kamora')];
  const p = pour(filas, '2026-12-07');
  await p.BarStockParIntelligence.updateSnapshotOrdered([{ item: 'Kamora', code: '', finalOrder: 2 }], { tienda: true, cuando: '2026-12-05T20:00:00Z' });
  prueba('a la semana en que se compró, no a la de hoy', filas[0].ordered === 14 && filas[1].ordered === null, JSON.stringify(filas.map(f => f.ordered)));
  prueba('ya cerrada: su used sube lo mismo', filas[0].used === 16, 'used ' + filas[0].used);
  await p.BarStockParIntelligence.reverseSnapshotOrdered({ id: 'q1', quickOrder: true, vendor: 'LOOP', createdAt: '2026-12-12T20:00:00Z',
    items: [{ item: 'Kamora', code: '', finalOrder: 2 }] });
}
{
  const filas = [snap('a', '2026-12-07', 'Kamora', { ordered: 14 })];
  const p = pour(filas, '2026-12-07');
  await p.BarStockParIntelligence.reverseSnapshotOrdered({ id: 'q1', quickOrder: true, vendor: 'LOOP', createdAt: '2026-12-12T20:00:00Z',
    items: [{ item: 'Kamora', code: '', finalOrder: 2 }] });
  prueba('borrar la compra resta lo mismo', filas[0].ordered === 12, 'ordered ' + filas[0].ordered);
  await p.BarStockParIntelligence.reverseSnapshotOrdered({ id: 'q0', quickOrder: true, vendor: 'LOOP', createdAt: '2026-12-09T15:00:00Z',
    items: [{ item: 'Kamora', code: '', finalOrder: 2 }] });
  prueba('una de antes de este cambio nunca sumó: no resta', filas[0].ordered === 12, 'ordered ' + filas[0].ordered);
}
{
  const filas = [snap('v', '2026-11-30', 'Kamora', { ordered: 14, on_hand_end: 1, used: 16 })];
  const p = pour(filas, '2026-12-07');
  await p.BarStockParIntelligence.reverseSnapshotOrdered({ id: 'q2', quickOrder: true, vendor: 'LOOP', createdAt: '2026-12-13T20:00:00Z',
    items: [{ item: 'Kamora', code: '', finalOrder: 2 }] });
  // 13 de dic. es la semana del 14; esa fila no existe y la del 30 está
  // cerrada: nada que restar, igual que al sumar.
  prueba('sin fila a la que sumó, no toca una cerrada', filas[0].ordered === 14 && filas[0].used === 16);
}
{
  // Una orden normal (de proveedor) sigue sin tocar el used.
  const filas = [snap('a', '2026-12-07', 'Kamora', { ordered: 2, on_hand_end: 1, used: 4 })];
  const p = pour(filas, '2026-12-07');
  await p.BarStockParIntelligence.updateSnapshotOrdered([{ item: 'Kamora', code: '', finalOrder: 12 }]);
  prueba('una orden de proveedor: lo de siempre', filas[0].ordered === 14 && filas[0].used === 4, JSON.stringify(filas[0]));
}

grupo('5 · por dónde entra');
{
  const q = leer('src/quick-order.js'), m = leer('src/mobile-orders.js');
  prueba('el escritorio (BarStockQuickOrder.save) suma la compra, salvo un traspaso',
    /updateSnapshotOrdered\(entry\.items, \{ tienda: true/.test(q) && /!== 'TRANSFER'/.test(q));
  prueba('el teléfono también, y la orden de proveedor como siempre',
    /updateSnapshotOrdered\(orden\.items, \{ tienda: true/.test(m) && /updateSnapshotOrdered\(orden\.items\)\n/.test(m) && /!== 'TRANSFER'/.test(m));
  const t = leer('src/transfers.js');
  prueba('el traspaso sigue ajustando su semana él', /ajustarSemana/.test(t) && !/tienda: true/.test(t));
}

grupo('6 · la migración 056');
{
  const sql = leer('database/migrations/056_vendor_order_cycle.sql');
  const sinComentarios = sql.split('\n').filter(l => !/^\s*--/.test(l)).join('\n');
  prueba('sólo añade una columna, de 1 a 6', /add column if not exists order_cycle_weeks smallint/.test(sinComentarios) && /between 1 and 6/.test(sinComentarios) &&
    !/\bdrop\b|\bdelete\b|\btruncate\b/i.test(sinComentarios));
  prueba('y pone Southern de Crown a 2, sin pisar uno ya puesto', /set order_cycle_weeks = 2/.test(sinComentarios) && /cb2ff3a7-ea10-4473-baba-8550257d7af3/.test(sinComentarios) &&
    /upper\(vendor\) = 'SOUTHERN'/.test(sinComentarios) && /order_cycle_weeks is null/.test(sinComentarios));
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
})();
