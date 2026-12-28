#!/usr/bin/env node
/**
 * ── El margen que aprende, escondido, y lo sugerido guardado ─────────
 *
 * Axel, 2026-12-28, opción 2 del plan (docs/plan-margen.md). Lo que tiene
 * que ser verdad:
 *   1. margen.js: aprende con sólo conteos, Toast afina, una semana loca no
 *      lo dispara, y de una semana sin conteo no se aprende.
 *   2. juzgar y decidir: corto, justo o de más con lo que se usó de verdad;
 *      gana sólo con las mismas faltas o menos Y menos botellas, tras 4
 *      lunes con conteo.
 *   3. sugerido-guardado.js: la foto se toma ANTES de mandar, se guarda
 *      después, y sin la migración 067 (404) no pasa nada.
 *   4. No sale en ninguna pantalla ni cambia una cantidad.
 *   5. La migración 067: por restaurante, dos veces sin daño, sin Realtime.
 * Con los módulos de verdad, sin red y sin jsdom.
 *
 *   node tools/test-margen.js
 */
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const sin = (s) => s.replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
let ok = 0, mal = 0;
const prueba = (q, c, x) => { c ? ok++ : mal++; console.log('  ' + (c ? '✓' : '✗') + ' ' + q + (c || x === undefined ? '' : '\n      → ' + (typeof x === 'string' ? x : JSON.stringify(x)))); };
const cerca = (a, b, e) => Math.abs(a - b) <= (e || 1e-6);

const m = {}; m.window = m;
for (const f of ['pedido', 'margen']) new Function('window', leer('src/' + f + '.js'))(m);
const M = m.BarStockMargen;
const H = 3600e3, D = 24 * H, T = Date.parse('2026-12-28T15:00:00Z');
const vuelta = (o) => Object.assign({ stock: 0, viene: [], ahora: T, llegada: T + D, siguiente: T + 8 * D, multiplo: 1, holgura: Infinity }, o);

(async () => {
console.log('1 · la cuenta');
{
  prueba('con menos de 4 semanas y sin Toast, nada de qué aprender', M.demanda({ usos: [5, 5, 5] }) === null);
  const p = M.demanda({ usos: Array(20).fill(6) }), l = M.demanda({ usos: [3, 11, 5, 2, 10, 6, 3, 11, 5, 2, 10, 6, 3, 11, 5, 2] });
  prueba('sólo con conteos: 6 por semana', cerca(p.semanal, 6) && p.fuente === 'conteos', p);
  prueba('el que varía lleva más margen que el parejo', l.sigma > 2 * p.sigma, [p.sigma, l.sigma]);
  const t = M.demanda({ usos: Array(20).fill(6), totales: Array(13).fill(4) });
  prueba('Toast afina: la mitad de cada uno, no el mayor', cerca(t.semanal, 5) && t.fuente === 'conteos+toast', t);
  prueba('Toast sin ventas de ese producto no lo baja', cerca(M.demanda({ usos: Array(8).fill(6), totales: Array(13).fill(0) }).semanal, 6));
  prueba('sin conteos todavía, Toast solo', M.demanda({ usos: [], totales: [4, 4, 4, 4] }).fuente === 'toast');
  const base = [24, 34, 16, 26, 27, 35, 34, 19, 28, 34, 25, 30, 29], loca = base.slice(); loca[3] = 151;
  const a = M.demanda({ usos: base }), b = M.demanda({ usos: loca });
  prueba('una semana de 151 entre semanas de 27 no le pone 30 de margen', b.sigma < 12, [a.sigma, b.sigma]);
  const con = M.pedir(p, vuelta(), {}, true), sinT = M.pedir(p, vuelta(), {}, false);
  prueba('pide lo de la semana más el margen', con.total >= 7 && con.total <= 9 && con.margen > sinT.margen, [con, sinT]);
  prueba('lo que hay se resta', M.pedir(p, vuelta({ stock: 20 }), {}, true).total === 0);
  prueba('los eventos se suman', M.pedir(p, vuelta(), { eventos: 3 }, true).total === con.total + 3);
  prueba('…y lo que sobra en la estantería los cubre primero', M.pedir(p, vuelta({ stock: 30 }), { eventos: 3 }, true).total === 0);
}

console.log('1 · de qué semanas se aprende');
{
  // Will's & Bill's, de verdad: sin conteo el 26 de octubre y sin marcar;
  // la del 2 de noviembre suma menos de cero.
  const s = [['2026-10-12', 241], ['2026-10-19', 317], ['2026-11-02', -326], ['2026-11-09', 277], ['2026-11-16', -61], ['2026-11-30', 702], ['2026-12-14', 228]].map(([ws, used]) => ({ ws, used }));
  prueba('sólo las de siete días justos y con la resta buena', [...M.limpias(s, '2026-12-28')].join() === '2026-10-12,2026-11-09', [...M.limpias(s, '2026-12-28')]);
  prueba('la última cerrada vale si la abierta es la siguiente', M.limpias([{ ws: '2026-12-21', used: 300 }], '2026-12-28').has('2026-12-21'));
  prueba('…y no si el conteo llegó una semana tarde', !M.limpias([{ ws: '2026-12-14', used: 300 }], '2026-12-28').size);
}

console.log('2 · corto, justo o de más');
{
  const l = { h: 4, v1: 0, v2: 0, a0: 0, a1: 0, z: 0 };
  const x = M.juzgar(l, 8, [13.3]);
  prueba("Tito's: 4 + 8 y se usaron 13.3 → corto por 1.3", x.v === 'corto' && cerca(x.sobra, -1.3), x);
  prueba('con 10, justo', M.juzgar(l, 10, [13.3]).v === 'justo');
  prueba('con 23, sobra para otra vuelta: de más', M.juzgar(l, 23, [13.3]).v === 'mas');
  prueba('si no se pidió nada, lo que sobra no es culpa de la sugerencia', M.juzgar({ ...l, h: 40 }, 0, [13.3]).v === 'justo');
  prueba('una décima no es quedarse corto (es el ojo del conteo)', M.juzgar(l, 9.2, [13.3]).v === 'justo');
  prueba('lo que se acaba antes de que llegue no lo tapa la orden, ni se le carga', cerca(M.juzgar({ ...l, h: 1, a0: 0.5, a1: 0.5, z: 0 }, 8, [14]).sobra, 1));
  prueba('dos semanas para quien se pide cada dos', M.juzgar(l, 20, [13, 13]).v === 'corto');
  prueba('los días de después del último conteo también se gastan', M.juzgar({ ...l, z: 0.2 }, 10, [13.3]).v === 'corto');
}

console.log('2 · la decisión');
{
  const o = (ws, hoy, nueva, mas) => Object.assign({ vendor: 'LOOP', ordered_at: ws + 'T15:00:00Z', arrives_at: ws + 'T20:00:00Z', week_start: ws,
    result: { estado: 'ok', hoy: { corto: hoy[0], justo: 5, mas: 1, botellas: hoy[1] }, nueva: { corto: nueva[0], justo: 5, mas: 1, botellas: nueva[1] } } }, mas);
  const L = ['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25'];
  const d = (a, b, n) => M.decidir(L.slice(0, n || 4).map(w => o(w, a, b)));
  prueba('con 3 lunes todavía no se decide', d([2, 50], [1, 40], 3).gana === null && d([2, 50], [1, 40], 3).faltanLunes === 1);
  prueba('mismas faltas y menos botellas: gana', d([2, 50], [2, 49]).gana === true);
  prueba('menos faltas pero más botellas: no', d([2, 50], [1, 51]).gana === false);
  prueba('menos botellas pero más faltas: no', d([2, 50], [3, 40]).gana === false);
  const conHueco = L.map(w => o(w, [2, 50], [2, 40])); conHueco[1].result = { estado: 'sin_conteo' };
  prueba('un lunes sin conteo no cuenta', M.decidir(conHueco).lunes === 3 && M.decidir(conHueco).gana === null);
  const doble = L.map(w => o(w, [2, 50], [2, 40])).concat(o(L[0], [0, 0], [9, 900], { ordered_at: L[0] + 'T18:00:00Z' }));
  prueba('una orden reabierta y mandada otra vez cuenta una vez, la primera', M.decidir(doble).gana === true && M.decidir(doble).hoy.botellas === 200, M.decidir(doble));
}

// ── 3 · Guardar y mirar, con una base de mentira ──────────────────────
function mundo(o) {
  const w = { BARSTOCK_CONFIG: { SUPABASE_URL: 'http://b', SUPABASE_KEY: 'k', LOCATION_NAME: 'Crown' }, avisos: [], viajes: [] };
  w.window = w;
  w.console = { log() {}, warn: (...a) => w.avisos.push(a.join(' ')) };
  w.fetch = async (u, op) => {
    const url = decodeURIComponent(String(u)), met = (op && op.method) || 'GET', tabla = (/rest\/v1\/(\w+)/.exec(url) || [])[1];
    w.viajes.push({ met, tabla, url, cuerpo: op && op.body ? JSON.parse(op.body) : null });
    const r = o.base(tabla, met, url);
    return { ok: (r.status || 200) < 300, status: r.status || 200, json: async () => r.filas || [], text: async () => '' };
  };
  const usa = (f) => new Function('window', 'fetch', 'console', leer('src/' + f + '.js'))(w, w.fetch, w.console);
  ['week', 'pedido', 'margen', 'rest-paginado', 'uso-llegado', 'sugerido', 'sugerido-guardado'].forEach(usa);
  w.BarStockParIntelligence = { fetchLocationId: async () => 'L' };
  const dem = w.BarStockPedido.demanda({ pouriq: { avg: 6, sd: 1, semanas: 20 }, toast: null, hoy: '2026-12-28' });
  w.state = { master: [{ item: 'Tito', code: 'A', vendor: 'LOOP', onHand: 4, suggested: 12 }, { item: 'Gin', code: 'B', vendor: 'LOOP', onHand: 30, suggested: 5 }, { item: 'Vino', code: 'C', vendor: 'WINE MERCHANT', onHand: 1, suggested: 5 }] };
  w.parAdjustments = new Map([['Tito||A', { semanas: Array.from({ length: 6 }, (_, i) => [M.mas('2026-11-16', 7 * i), 6]) }], ['Gin||B', { semanas: [] }]]);
  w.BarStockSugerencia = {
    ventana: () => null,
    entrada: (r) => ({ dem, vuelta: vuelta({ stock: r.onHand, viene: o.viene || [] }) }),
    para: (r) => { const c = w.BarStockPedido.cuantoPedir(Object.assign({ dem }, vuelta({ stock: r.onHand, viene: o.viene || [] }))); return Object.assign(c, { semanal: 6, texto: '' }); } };
  return w;
}
const orden = { id: 'ord_1', vendor: 'LOOP', createdAt: '2026-12-28T15:00:00.000Z', items: [{ item: 'Tito', finalOrder: 8 }] };
const cal = (cerradas, abierta) => (tabla, met, url) => tabla === 'weekly_usage' ? { filas: cerradas.map(ws => ({ week_start: ws, used: 300 })) }
  : tabla === 'inventory_snapshots' && /used=is\.null/.test(url) ? { filas: [{ week_start: abierta }] } : null;

console.log('3 · guardar lo sugerido');
{
  const semanas = Array.from({ length: 6 }, (_, i) => M.mas('2026-11-16', 7 * i));
  const w = mundo({ base: (t, met, u) => cal(semanas, '2026-12-28')(t, met, u) || { status: 201 } });
  const f = w.BarStockSugeridoGuardado.foto(orden);
  prueba('la foto no lee nada: usa lo que ya estaba en pantalla', !!f && w.viajes.length === 0, w.viajes.length);
  prueba('todo lo de ese proveedor, también lo que no se pidió; nada de otro', f.lineas.map(l => l.item).join() === 'Tito,Gin' && f.lineas[0].pidio === 8 && f.lineas[1].pidio === 0);
  prueba('se guarda', (await w.BarStockSugeridoGuardado.guardar(f)) === true, w.avisos);
  const p = w.viajes.find(v => v.met === 'POST'), t = p && p.cuerpo.lines[0];
  prueba('una fila por orden, y repetirla no duplica', p.tabla === 'order_suggestions' && p.cuerpo.order_id === 'ord_1' && /on_conflict=location_id,order_id/.test(p.url));
  prueba('con el número de la pantalla y el del margen', t.hoy.t === w.BarStockSugerido.de(w.state.master[0]).total && t.nueva && t.nueva.t > 0 && t.nueva.de === 'conteos', t);
  const pend = w.viajes.find(v => v.tabla === 'order_suggestions' && v.met === 'GET');
  prueba('de paso mira las que quedaron sin mirar, y sólo ésas', !!pend && /evaluated_at=is\.null&week_start=lt\./.test(pend.url), pend && pend.url);
  prueba('sin lo de trabajo (la vuelta, las semanas)', !('_' in t));
  prueba('lo que no tiene semanas de qué aprender se guarda sin el nuevo', p.cuerpo.lines[1].nueva === null);
  prueba('una compra en la tienda no es una orden: sin foto', w.BarStockSugeridoGuardado.foto(Object.assign({}, orden, { quickOrder: true })) === null);

  const s = mundo({ base: (t2, met, u) => t2 === 'order_suggestions' ? { status: 404 } : cal(semanas, '2026-12-28')(t2, met, u) });
  prueba('sin la migración 067: no guarda, no se queja y no truena', (await s.BarStockSugeridoGuardado.guardar(s.BarStockSugeridoGuardado.foto(orden))) === false && s.avisos.length === 0, s.avisos);
  prueba('…y al cerrar un conteo tampoco', (await s.BarStockSugeridoGuardado.evaluar()) === 0 && s.avisos.length === 0, s.avisos);
  await s.BarStockSugeridoGuardado.guardar(s.BarStockSugeridoGuardado.foto(orden));
  prueba('no recuerda el 404: empieza solo en cuanto exista la tabla', s.viajes.filter(v => v.met === 'POST').length === 2);
  const roto = mundo({ base: () => { throw new Error('sin red'); } });
  prueba('sin red: ni la orden ni el conteo se enteran', (await roto.BarStockSugeridoGuardado.guardar(roto.BarStockSugeridoGuardado.foto(orden))) === false && (await roto.BarStockSugeridoGuardado.evaluar()) === 0);
  roto.BarStockSugerido.contexto = () => { throw new Error('x'); };
  prueba('una foto que falla no para la orden', roto.BarStockSugeridoGuardado.foto(orden) === null);
}

console.log('3 · mirar si acertó, al cerrar el conteo');
{
  const fila = (o) => Object.assign({ id: 7, week_start: '2026-12-28', weeks: 1, result: null, lines: [
    { item: 'Tito', h: 4, v1: 0, v2: 0, a0: 0, a1: 0, z: 0, hoy: { t: 8 }, nueva: { t: 10 } },
    { item: 'Gin', h: 30, v1: 0, v2: 0, a0: 0, a1: 0, z: 0, hoy: { t: 0 }, nueva: null }] }, o);
  const snaps = [{ id: 1, item_name: 'Tito', week_start: '2026-12-28', used: 13.3 }, { id: 2, item_name: 'Gin', week_start: '2026-12-28', used: 2 }];
  const con = (f, cerradas, abierta) => { const c = cal(cerradas, abierta); return mundo({ base: (t, met, u) => t === 'order_suggestions' ? { filas: met === 'GET' ? [f] : [] } : c(t, met, u) || { filas: snaps } }); };
  let w = con(fila(), ['2026-12-28'], '2027-01-04');
  prueba('una orden cambió de resultado', (await w.BarStockSugeridoGuardado.evaluar()) === 1, w.avisos);
  const r = w.viajes.find(v => v.met === 'PATCH').cuerpo.result;
  prueba('8 se quedaba corto y 10 llegaba justo', r.estado === 'ok' && r.hoy.corto === 1 && r.nueva.corto === 0 && r.nueva.justo === 1 && r.hoy.botellas === 8 && r.nueva.botellas === 10, r);
  prueba('lo que sólo tiene una de las dos cuentas no se compara', r.items.length === 1);
  // La base devuelve las llaves en otro orden.
  const alReves = (x) => Array.isArray(x) ? x.map(alReves) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).reverse().map(([k, v]) => [k, alReves(v)])) : x;
  w = con(fila({ result: alReves(r) }), ['2026-12-28'], '2027-01-04');
  prueba('si no cambia, no escribe otra vez', (await w.BarStockSugeridoGuardado.evaluar()) === 0 && !w.viajes.some(v => v.met === 'PATCH'));
  w = con(fila({ weeks: 2 }), ['2026-12-28'], '2027-01-04');
  prueba('la de dos semanas espera al segundo conteo', (await w.BarStockSugeridoGuardado.evaluar()) === 0);
  w = con(fila(), [], '2026-12-28');
  prueba('con la semana todavía abierta, espera', (await w.BarStockSugeridoGuardado.evaluar()) === 0);
  w = con(fila(), ['2026-12-28'], '2027-01-11');
  await w.BarStockSugeridoGuardado.evaluar();
  prueba('sin el conteo del domingo siguiente: sin_conteo, no cuenta', w.viajes.find(v => v.met === 'PATCH').cuerpo.result.estado === 'sin_conteo');
}

console.log('4 · escondido');
{
  const src = fs.readdirSync(path.join(RAIZ, 'src')).filter(f => f.endsWith('.js'));
  const usan = (re) => src.filter(f => re.test(sin(leer('src/' + f)))).sort().join();
  prueba('nadie más mira el margen', usan(/BarStockMargen/) === 'margen.js,sugerido-guardado.js', usan(/BarStockMargen/));
  prueba('sólo lo llaman la orden (teléfono y escritorio) y el cierre del conteo', usan(/BarStockSugeridoGuardado/) === 'mobile-orders.js,par-intelligence.js,place-order.js,sugerido-guardado.js', usan(/BarStockSugeridoGuardado/));
  prueba('ni pinta ni toca cantidades', !/innerHTML|createElement|updateFinalOrder|saveState|finalOrder\s*=/.test(sin(leer('src/margen.js')) + sin(leer('src/sugerido-guardado.js'))));
  prueba('margen.js no lee ni escribe', !/fetch\(|localStorage/.test(sin(leer('src/margen.js'))));
  for (const [f, guarda] of [['src/mobile-orders.js', /persistOrderToSupabase\(orden\)/], ['src/place-order.js', /await window\.persistOrderToSupabase\(order\)/]]) {
    const s = sin(leer(f)), a = s.search(/G\.foto\(/), b = s.search(guarda), c = s.search(/G\.guardar\(sugeria\)/);
    prueba(f + ': la foto antes de guardar la orden, y guardarla después, sin esperar', a > 0 && a < b && b < c && !/await G\./.test(s), [a, b, c]);
  }
  prueba('el conteo no espera a saber si acertó', /if \(G\) G\.trasConteo\(\);/.test(leer('src/par-intelligence.js')));
  const html = leer('index.html'), pos = (x) => html.indexOf('src/' + x);
  prueba('cargan después de lo que usan', pos('margen.js') > pos('pedido.js') && pos('sugerido-guardado.js') > pos('margen.js') && pos('sugerido-guardado.js') > pos('sugerido.js') && pos('mobile-orders.js') > pos('sugerido-guardado.js'));
  prueba('nada de Realtime', !/channel\(|supabase_realtime/.test(sin(leer('src/sugerido-guardado.js'))));
}

console.log('5 · la migración 067');
{
  const sql = leer('database/migrations/067_order_suggestions.sql').replace(/--.*$/gm, '');
  prueba('crea una tabla, y dos veces no hace daño', /create table if not exists public\.order_suggestions/.test(sql) && /create index if not exists/.test(sql) && (sql.match(/create policy/g) || []).length === (sql.match(/drop policy if exists/g) || []).length);
  prueba('no borra ni cambia otras tablas', !/\b(drop table|truncate|delete from|insert into)\b/i.test(sql) && (sql.match(/alter table public\.(\w+)/g) || []).every(x => /order_suggestions/.test(x)));
  prueba('RLS encendido, y nada para quien no entró', /enable row level security/.test(sql) && /revoke all on public\.order_suggestions from anon/.test(sql) && !/using \(true\)|to anon/.test(sql));
  prueba('cada regla mira el restaurante de quien pregunta', (sql.match(/a\.user_id = auth\.uid\(\) and a\.location_id = order_suggestions\.location_id/g) || []).length === 4);
  prueba('un bartender lee y no escribe', (sql.match(/a\.role <> 'bartender'/g) || []).length === 3);
  prueba('nadie borra desde la app', !/for delete/.test(sql) && /grant select, insert, update on/.test(sql));
  prueba('no entra en Realtime', !/publication|supabase_realtime/i.test(sql));
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
})();
