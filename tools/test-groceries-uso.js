/*
 * ── Lo que se usa de Groceries ───────────────────────────────────────
 *
 * Axel, 2027-01-01: "conté 1, pedí 4, siguiente conteo encontré 2
 * entonces sabe que usé 3" (fase 4; migración 074). Lo que no puede pasar:
 *
 *   1. Que esa cuenta salga mal, o que se invente cuando no se sabe.
 *   2. Que una semana alta infle lo que se pide.
 *   3. Que lo que nunca llegó cuente como uso.
 *   4. Que un conteo o una orden eliminados sigan contando.
 *   5. Perder lo que entró: sin señal, con otro teléfono o sin la tabla.
 *
 *   node tools/test-groceries-uso.js        (sin jsdom: no lo necesita)
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + JSON.stringify(d) : '')); }
}
const grupo = t => console.log('\n' + t);
const calma = () => new Promise(r => setTimeout(r, 30));

// La cuenta sola, con los conteos y las órdenes puestos a mano.
// `W`: un renglón por semana, del más viejo al más nuevo: [hay, entró].
const SEM = 7 * 864e5, T0 = Date.parse('2026-10-04T21:00:00Z');
function cuenta(W, ordenes, cada) {
  const cs = W.map((x, k) => ({ id: 'c' + k, closedAt: new Date(T0 + k * (cada || SEM)).toISOString() })).reverse();
  const e = { cerrados: cs, nums: {}, ent: {} };
  W.forEach(([q, en], k) => { e.nums['c' + k] = { a: q }; e.ent['c' + k] = en == null ? {} : { a: en }; });
  const w = { BarStockGroceries: { estado: () => ({ items: [{ id: 'a', sort: 1 }] }) },
    BarStockGroceriesCount: { estado: () => e, resumen: () => ({ faltan: [{ id: 'a' }] }),
      ultimo: (id) => { const c = cs.find(x => e.nums[x.id][id] != null); return c ? { q: e.nums[c.id][id], conteo: c } : null; } },
    BarStockGroceriesOrder: { estado: () => ({ pedidas: (ordenes || []).map(([k, qty]) => ({ createdAt: new Date(T0 + k * SEM + 36e5).toISOString(), lines: [{ id: 'a', qty }] })) }) } };
  w.window = w;
  vm.createContext(w);
  vm.runInContext(leer('src/groceries-use.js'), w);
  return w.BarStockGroceriesUse;
}

(async () => {

grupo('1 · la cuenta');
{
  const P = (W, o) => cuenta(W, o).periodos('a')[0];
  prueba('su ejemplo: había 1, pidió 4, encontró 2: usó 3', P([[1], [2]], [[0, 4]]).uso === 3);
  prueba('lo que se dice que entró manda sobre lo pedido', P([[1], [2, 6]], [[0, 4]]).uso === 5);
  prueba('lo que nunca llegó no es uso', P([[1], [1, 0]], [[0, 4]]).uso === 0);
  const s = P([[1], [5]]);
  prueba('encontrar más de lo que podía haber: no se sabe', s.uso === null && s.sobra === 4);
  const v = P([[0], [0]]);
  prueba('vacío toda la semana: no se sabe, no es cero', v.uso === null && v.vacio);
  prueba('medias cajas sin decimales raros', P([[1.1], [0.2, 2.2]]).uso === 3.1);
  const U = cuenta([[10], [null], [4]]);
  prueba('uno sin contar espera y se reparte en dos semanas', U.periodos('a').length === 1 && U.ritmo('a').porSemana === 3);
  prueba('un solo conteo no dice nada', cuenta([[3]]).ritmo('a') === null && cuenta([[3]]).sugerido('a') === null);
}

grupo('2 · cuánto a la semana, y lo que se sugiere');
{
  // Cada semana queda en 2 y entra lo que se usó.
  const de = (...u) => cuenta([[2], ...u.map(x => [2, x])]);
  prueba('parejo: la media', de(4, 5, 3, 4).ritmo('a').porSemana === 4);
  const una = de(4, 4, 4, 12).ritmo('a');
  prueba('UNA semana alta no cambia nada', una.porSemana === 4 && !una.sube, una);
  const dos = de(4, 4, 8, 8).ritmo('a');
  prueba('con dos seguidas va subiendo, y dice de cuánto', dos.sube && dos.porSemana === 8 && dos.antes === 4, dos);
  prueba('de 1 a 2 cajas no es subir', !de(1, 1, 1.9, 1.9).ritmo('a').sube);
  prueba('sugiere lo de una semana menos lo que hay', de(4, 4, 4).sugerido('a').n === 2);
  prueba('y menos lo que ya viene', cuenta([[2], [2, 9], [2, 9]], [[2, 5]]).sugerido('a').n === 2);
  prueba('nunca negativo', cuenta([[20], [18, 0], [16, 0]]).sugerido('a').n === 0);
  const rato = cuenta([[20], [17, 0], [13, 0]], [], 864e5).ritmo('a');
  prueba('dos conteos en dos días: sin semana, no se inventa un número', rato === null, rato);
}

// UNA nube para varios teléfonos, con las reglas de 071, 073 y 074.
function nube(con) {
  const T = { locations: [{ id: 'l-dev', name: 'DEVELOP', account_id: 'a' }], groceries_settings: [{ location_id: 'l-dev', enabled: true }],
    groceries_items: ['a', 'b'].map((id, i) => ({ id, location_id: 'l-dev', name: 'P' + id, section: 'Cans', unit: 'each', par: 4, sort: i, active: true })),
    groceries_counts: [], groceries_numbers: [], groceries_deleted_counts: [], groceries_orders: [], groceries_order_lines: [], groceries_arrivals: [] };
  if (con && con.sinTabla) delete T.groceries_arrivals;
  const casa = (r, P) => [...P].every(([k, v]) => {
    const m = /^(eq|in|neq)\.(.*)$/.exec(v); if (!m || k === 'select' || k === 'order') return true;
    return m[1] === 'eq' ? String(r[k]) === m[2] : m[1] === 'neq' ? String(r[k]) !== m[2] : m[2].slice(1, -1).split(',').includes(String(r[k]));
  });
  return { T, pide(metodo, tabla, P, cuerpo) {
    if (!T[tabla]) return [404, { code: 'PGRST205', message: "Could not find the table 'public." + tabla + "' in the schema cache" }];
    if (metodo === 'GET') return [200, T[tabla].filter(r => casa(r, P)).map(r => Object.assign({}, r))];
    if (metodo === 'PATCH') { const f = T[tabla].filter(r => casa(r, P)); f.forEach(r => Object.assign(r, cuerpo)); return [200, f.map(r => Object.assign({}, r))]; }
    if (/numbers|arrivals/.test(tabla)) {
      if (!cuerpo.every(x => T.groceries_counts.some(c => c.id === x.count_id && c.status === 'open'))) return [403, { code: '42501', message: 'row-level security' }];
      cuerpo.forEach(x => { const y = T[tabla].find(z => z.count_id === x.count_id && z.item_id === x.item_id); if (y) Object.assign(y, x); else T[tabla].push(Object.assign({}, x)); });
    } else cuerpo.forEach(x => T[tabla].push(Object.assign({ groceries_counts: { status: 'open', closed_at: null }, groceries_orders: { status: 'draft' } }[tabla] || {}, x)));
    return [201, cuerpo];
  } };
}
let _n = 0;
function telefono(N, iso) {
  const disco = new Map(), red = { ok: true }, R = Date; let t = Date.parse(iso || '2027-01-03T22:00:00Z');
  class D extends R { constructor(...a) { if (a.length) super(...a); else super(t); } static now() { return t; } }
  const w = { console: { log() {}, warn() {} }, setTimeout, clearTimeout, Date: D, JSON, Intl, URLSearchParams, TypeError,
    crypto: { randomUUID: () => 'c' + (++_n) },
    localStorage: { getItem: k => (disco.has(k) ? disco.get(k) : null), setItem: (k, v) => disco.set(k, String(v)), removeItem: k => disco.delete(k) },
    document: { readyState: 'complete', addEventListener() {} }, BarStockGuest: { puede: () => true, nombre: () => 'Axel' } };
  w.window = w;
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://x', SUPABASE_KEY: 'k', ACCOUNT_ID: 'a', LOCATION_NAME: 'DEVELOP' };
  w.fetch = async (url, op) => {
    if (!red.ok) throw new TypeError('Failed to fetch');
    const u = new URL(url), [st, b] = N.pide((op && op.method) || 'GET', u.pathname.split('/').pop(), u.searchParams, op && op.body ? JSON.parse(op.body) : null);
    return { ok: st < 300, status: st, text: async () => JSON.stringify(b), json: async () => b };
  };
  vm.createContext(w);
  for (const f of ['src/rest-paginado.js', 'src/home-orden.js', 'src/groceries.js', 'src/groceries-count.js', 'src/groceries-order.js', 'src/groceries-use.js']) vm.runInContext(leer(f), w);
  return { G: w.BarStockGroceries, C: w.BarStockGroceriesCount, O: w.BarStockGroceriesOrder, U: w.BarStockGroceriesUse, red, hora: (x) => { t = Date.parse(x); } };
}
async function listo(t) { await t.G.cargar(true); await t.C.cargar(true); await t.O.cargar(true); await calma(); return t; }
const entro = (N, item) => { const x = N.T.groceries_arrivals.filter(r => r.item_id === item).pop(); return x ? x.qty : undefined; };

grupo('3 · de punta a punta: contar, pedir, contar');
{
  const N = nube(), A = await listo(telefono(N));
  A.C.poner('a', 1); await calma(); await A.C.cerrar('zero');
  prueba('el primer conteo no apunta qué entró', !N.T.groceries_arrivals.length);
  A.hora('2027-01-03T23:00:00Z');
  await A.O.cargar(true); A.O.cambiar('a', 4); A.O.cambiar('b', null); await A.O.colocar();
  A.hora('2027-01-10T22:00:00Z');
  prueba('al contar otra vez, viene puesto lo pedido', A.U.porLlegar('a') === 4);
  A.red.ok = false;
  A.C.poner('a', 2, 4); await calma();
  prueba('sin señal se queda en el teléfono', A.C.entrado('a') === 4 && !N.T.groceries_arrivals.length);
  A.red.ok = true; await A.C.subir(true); await calma();
  prueba('y sube al volver', entro(N, 'a') === 4);
  const B = await listo(telefono(N, '2027-01-10T22:05:00Z')); await B.C.subir(true); await calma();
  prueba('otro teléfono lo ve', B.C.entrado('a') === 4 && B.C.numero('a') === 2);
  const c2 = await A.C.cerrar('keep');
  prueba('usó 3', A.U.periodo('a', c2).uso === 3 && A.U.ritmo('a').porSemana === 3, A.U.periodo('a', c2));
  await B.C.cargar(true);
  prueba('y en el otro teléfono también', B.U.ritmo('a') && B.U.ritmo('a').porSemana === 3);
  prueba('lo que no se contó no tiene uso', A.U.ritmo('b') === null);

  await A.C.borrar(c2);
  prueba('eliminar el conteo quita su uso', A.U.ritmo('a') === null && !(c2 in A.C.estado().ent));
  await B.C.cargar(true);
  prueba('en los dos teléfonos', B.U.ritmo('a') === null);
  const o = A.O.estado().pedidas[0];
  await A.O.quitar(o.id);
  prueba('eliminar la orden: ya no viene nada en camino', A.U.porLlegar('a') === 0);
}

grupo('4 · sin la 074');
{
  const N = nube({ sinTabla: true }), A = await listo(telefono(N));
  A.C.poner('a', 5); await calma(); await A.C.cerrar('zero');
  A.hora('2027-01-10T22:00:00Z');
  A.C.poner('a', 2, 0); await calma();
  prueba('contar y cerrar siguen igual', A.C.pendientes() === 0 && !!(await A.C.cerrar('keep')));
  prueba('y no se pregunta lo que no se puede guardar', A.C.estado().hayEnt === false);
}

console.log('\n' + ok + ' bien, ' + mal + ' mal');
process.exit(mal ? 1 : 0);
})();
