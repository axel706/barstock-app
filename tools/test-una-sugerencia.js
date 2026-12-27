#!/usr/bin/env node
/**
 * ── Una sola sugerencia por producto (paso 1, Axel, 2026-12-26) ──────
 *
 * "El mismo producto te diga el mismo número." La línea de la orden, los
 * Add de sus bloques, lo que está en su par y no llega, Trends y "Add to
 * order" preguntan todos a sugerido.de. Aquí, esa cuenta: con los módulos
 * de verdad, sin red y sin jsdom.
 *
 *   node tools/test-una-sugerencia.js
 */
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
let ok = 0, mal = 0;
const prueba = (q, c, x) => { c ? ok++ : mal++; console.log('  ' + (c ? '✓' : '✗') + ' ' + q + (c || x === undefined ? '' : '\n      → ' + (typeof x === 'string' ? x : JSON.stringify(x)))); };

// Un mundo con las partes a mano: base, sobrante, eventos, lo que faltó…
function mundo(o) {
  const w = { state: { master: [{ item: 'Vino', vendor: 'V', onHand: 5, suggested: 6 }] }, setTimeout, clearTimeout };
  w.window = w;
  const sg = o.sg === null ? null : Object.assign({ pedir: 0, sobra: 0, semanal: 4, texto: 'to last until next Tue' }, o.sg);
  w.BarStockSugerencia = { preparar: async () => { w.leidos = (w.leidos || 0) + 1; }, para: () => sg, ventana: () => ({ desde: '2026-12-29', hasta: '2027-01-05' }) };
  if (o.eventos != null) w.BarStockEventosPedido = {
    proximos: async () => { w.viajes = (w.viajes || 0) + 1; return { estado: 'listo' }; },
    paraProveedor: () => ({ lineas: o.eventos ? [{ producto: 'Vino', n: o.eventos }] : [], enVentana: [] }) };
  if (o.colchon != null || o.semanas) w.BarStockRitmo = { norm: (s) => String(s).toLowerCase(), perfil: () => ({}), preparar: async () => {}, semanas: async () => {},
    leidas: () => o.semanas || [], enVentana: (x) => x, extraFiesta: (s, fs2) => fs2.reduce((t, f) => t + s * f.pct / 100, 0),
    colchonExtra: () => new Map(o.colchon ? [['vino', { n: o.colchon, veces: 2, ultima: { d: '2026-12-15' } }]] : []) };
  if (o.sube != null) w.BarStockTendencias = { cargar: async () => {}, guardado: () => ({}), extraDe: () => ({ tipo: 'sube', n: o.sube }) };
  new Function('window', leer('src/sugerido.js'))(w);
  return w;
}
const de = async (o) => { const w = mundo(o); await w.BarStockSugerido.preparar('V'); return w.BarStockSugerido.de(w.state.master[0]); };
const p = (d) => [d.total, d.base, d.eventos, d.fiestas, d.colchon, d.sube].join(' ');

(async () => {
  console.log('la cuenta');
  let d = await de({ sg: { pedir: 4 }, eventos: 2, colchon: 2, sube: 3 });
  prueba('base 4 + eventos 2 + reserva 2 + lo que sube 1 (3 menos la reserva) = 9', p(d) === '9 4 2 0 2 1', p(d));
  d = await de({ sg: { pedir: 4 }, semanas: [{ pct: 50 }] });
  prueba('una Busy week del 50 % a 4 por semana: + 2', p(d) === '6 4 0 2 0 0', p(d));
  d = await de({ sg: { pedir: 4 } });
  prueba('sin TripleSeat, sin perfil y sin Trends: la base sola', p(d) === '4 4 0 0 0 0', p(d));
  prueba('sin horario de entrega o sin uso conocido, no hay número', (await de({ sg: null, eventos: 2 })) === null);

  console.log('lo que sobra en la estantería cubre primero lo de más');
  d = await de({ sg: { sobra: 7.6 }, eventos: 0, colchon: 4 });
  prueba('sobran 7.6 y faltó 4 una vez: nada que pedir', p(d) === '0 0 0 0 0 0', p(d));
  d = await de({ sg: { sobra: 1.9 }, eventos: 2, colchon: 3 });
  prueba('sobra 1 entera: se descuenta de la reserva, no de los eventos', p(d) === '4 0 2 0 2 0', p(d));
  d = await de({ sg: { sobra: 0.9 }, colchon: 3 });
  prueba('menos de una botella no descuenta nada', p(d) === '3 0 0 0 3 0', p(d));
  d = await de({ sg: { sobra: 2 }, colchon: 1, sube: 3 });
  prueba('lo que sube ya traía descontado el sobrante: no se descuenta dos veces', d.total === 3, p(d));
  d = await de({ sg: { pedir: 1, sobra: 0 }, colchon: 2 });
  prueba('si ya hay que pedir, no hay sobrante que descontar', p(d) === '3 1 0 0 2 0', p(d));

  console.log('lo que casi no se usa');
  d = await de({ sg: { pedir: 0, semanal: 0.3 }, colchon: 3 });
  prueba('menos de 1 a la semana: sin reserva de más, lo sostiene su par', p(d) === '0 0 0 0 0 0', p(d));
  d = await de({ sg: { pedir: 0, semanal: 0.3 }, eventos: 2, colchon: 3 });
  prueba('…pero lo de sus eventos sí', p(d) === '2 0 2 0 0 0', p(d));
  d = await de({ sg: { pedir: 0, semanal: 1 }, colchon: 3 });
  prueba('con 1 a la semana, la lleva', d.total === 3, p(d));

  console.log('una lectura para todos');
  const w = mundo({ sg: { pedir: 1 }, eventos: 1 });
  await Promise.all([w.BarStockSugerido.preparar('V'), w.BarStockSugerido.eventos()]);
  await w.BarStockSugerido.eventos();
  prueba('los eventos se piden una vez, aunque pregunten la orden y Trends', w.viajes === 1, w.viajes);
  const f = mundo({ sg: { pedir: 3 }, eventos: 1 });
  f.BarStockEventosPedido.proximos = async () => { throw new Error('sin red'); };
  await f.BarStockSugerido.preparar('V');
  prueba('si TripleSeat falla, el número sale con lo demás', f.BarStockSugerido.de(f.state.master[0]).total === 3);

  console.log('pedido.cuantoPedir dice cuánto sobra');
  const v = { window: {} }; v.window = v;
  new Function('window', leer('src/pedido.js'))(v);
  const dem = { porDia: Array(7).fill(1), semanal: 7, sigma: 0 };
  const H = 3600e3, D = 24 * H, t0 = Date.parse('2026-12-28T15:00:00Z');
  const c = (stock) => v.BarStockPedido.cuantoPedir({ dem, stock, viene: [], ahora: t0, llegada: t0 + D, siguiente: t0 + 8 * D });
  prueba('con 20: usa 8 hasta la siguiente, sobran 12 y no pide', c(20).pedir === 0 && Math.abs(c(20).sobra - 12) < 0.01, c(20));
  prueba('con 3: pide y no sobra nada', c(3).pedir === 5 && c(3).sobra === 0, c(3));

  console.log('todos preguntan aquí');
  const sin = (s) => s.replace(/\/\/.*$/gm, '');
  const ord = sin(leer('src/mobile-orders.js')), tr = sin(leer('src/mobile-trends.js')), ato = sin(leer('src/add-to-order.js'));
  prueba('la orden no suma partes por su cuenta', !/colchonExtra|sg\.pedir\) \+|proximos\(/.test(ord) && /SU\(\)\.de\(/.test(ord));
  prueba('lo que está en su par entra con el número entero', /data-n="\$\{d\.total\}">Add/.test(ord));
  prueba('Trends pone el número de la orden', /meta = d\.total/.test(tr) && !/pedir \+ x\.n/.test(tr));
  prueba('"Add to order" llama par al par, y suggested a lo sugerido', /· par \$\{fmt\(r\.suggested\)\}/.test(ato) && /· suggested \$\{fmt\(d\.total\)\}/.test(ato) && !/suggested ` \+/.test(ato));
  prueba('la cantidad con la que abre la línea sigue siendo el relleno del par', /getEffectiveOrder/.test(ord) && !/BarStockSugerid/.test(leer('src/order-math.js')));
  prueba('sugerido.js no escribe nada', !/fetch\(|updateFinalOrder|saveState|persist/.test(sin(leer('src/sugerido.js'))));
  const html = leer('index.html'), pos = (x) => html.indexOf('src/' + x);
  prueba('carga antes que quien pregunta', pos('sugerido.js') > 0 && ['mobile-orders.js', 'mobile-trends.js'].every(x => pos(x) > pos('sugerido.js')));

  console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
  process.exit(mal ? 1 : 0);
})();
