/*
 * ── Contar Groceries ─────────────────────────────────────────────────
 *
 * Axel, 2027-01-01 ("Sí, construye la fase 2"; migración 071). Lo que no
 * puede pasar:
 *
 *   1. Perder un número: sin señal, al cerrar la app, o con otro
 *      teléfono contando lo mismo.
 *   2. Confundir "no se contó" con cero.
 *   3. Decir que cerró y que no cerrara, o al revés.
 *   4. Que la tarjeta siga segunda con el conteo ya cerrado.
 *
 *   node tools/test-groceries-conteo.js        (sin jsdom: no lo necesita)
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);
const falla = async (f) => { try { await f(); return ''; } catch (e) { return String(e.message || e); } };
const calma = () => new Promise(r => setTimeout(r, 30));

// UNA nube para varios teléfonos, con las reglas de la 071: un abierto
// por locación y nada se escribe en uno que no esté abierto.
function nube(items) {
  const T = { locations: [{ id: 'l-dev', name: 'DEVELOP', account_id: 'a' }], groceries_settings: [{ location_id: 'l-dev', enabled: true }],
    groceries_items: items, groceries_counts: [], groceries_numbers: [], groceries_deleted_counts: [], groceries_arrivals: [] };
  const abierto = (id) => T.groceries_counts.some(c => c.id === id && c.status === 'open');
  const casa = (r, P) => [...P].every(([k, v]) => {
    if (['select', 'order', 'limit', 'offset', 'on_conflict'].includes(k)) return true;
    const m = /^(eq|in)\.(.*)$/.exec(v); if (!m) return true;
    return m[1] === 'eq' ? String(r[k]) === m[2] : m[2].slice(1, -1).split(',').includes(String(r[k]));
  });
  return { T, pide(metodo, tabla, P, cuerpo) {
    if (metodo === 'GET') return [200, T[tabla].filter(r => casa(r, P)).map(r => Object.assign({}, r))];
    if (tabla === 'groceries_deleted_counts') {
      const x = cuerpo[0];
      if (!T.groceries_counts.some(c => c.id === x.count_id && c.location_id === x.location_id && c.status === 'closed')) return [403, { code: '42501', message: 'row-level security' }];
      if (!T[tabla].some(y => y.count_id === x.count_id)) T[tabla].push(x);
      return [201, cuerpo];
    }
    if (metodo === 'PATCH') { const f = T[tabla].filter(r => casa(r, P) && (tabla !== 'groceries_counts' || r.status === 'open')); f.forEach(r => Object.assign(r, cuerpo)); return [200, f.map(r => Object.assign({}, r))]; }
    if (tabla === 'groceries_counts') {
      if (T[tabla].some(c => c.id === cuerpo[0].id || (c.status === 'open' && c.location_id === cuerpo[0].location_id))) return [409, { code: '23505', message: 'duplicate key' }];
      T[tabla].push(Object.assign({ status: 'open', closed_at: null }, cuerpo[0]));
    } else if (tabla === 'groceries_numbers' || tabla === 'groceries_arrivals') {
      if (!cuerpo.every(x => abierto(x.count_id))) return [403, { code: '42501', message: 'new row violates row-level security policy' }];
      cuerpo.forEach(x => { const y = T[tabla].find(z => z.count_id === x.count_id && z.item_id === x.item_id); if (y) Object.assign(y, x); else T[tabla].push(Object.assign({}, x)); });
    }
    return [201, cuerpo];
  } };
}
let _n = 0;
function telefono(N, o) {
  o = o || {};
  const disco = o.disco || new Map(), red = { ok: true, pierde: null }, pedidos = [];
  const R = Date; let t = Date.parse(o.ahora || '2027-01-03T22:00:00Z');
  class D extends R { constructor(...a) { if (a.length) super(...a); else super(t); } static now() { return t; } }
  const w = { console: { log() {}, warn() {} }, setTimeout, clearTimeout, Date: D, JSON, Intl, URLSearchParams, TypeError,
    crypto: { randomUUID: () => 'c' + (++_n) },
    localStorage: { getItem: k => (disco.has(k) ? disco.get(k) : null), setItem: (k, v) => disco.set(k, String(v)), removeItem: k => disco.delete(k) },
    document: { readyState: 'complete', addEventListener() {} }, BarStockGuest: { puede: k => !(o.sin || []).includes(k), nombre: () => o.nombre || '' } };
  w.window = w;
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://x', SUPABASE_KEY: 'k', ACCOUNT_ID: 'a', LOCATION_NAME: 'DEVELOP' };
  w.fetch = async (url, op) => {
    if (!red.ok) throw new TypeError('Failed to fetch');
    const u = new URL(url), tabla = u.pathname.split('/').pop(), metodo = (op && op.method) || 'GET';
    if (metodo !== 'GET') pedidos.push({ metodo, tabla, cuerpo: JSON.parse(op.body) });
    const [st, b] = N.pide(metodo, tabla, u.searchParams, op && op.body ? JSON.parse(op.body) : null);
    // La nube lo hizo, pero la respuesta no llegó.
    if (red.pierde && red.pierde(metodo, tabla)) { red.pierde = null; throw new TypeError('Failed to fetch'); }
    return { ok: st < 300, status: st, text: async () => JSON.stringify(b), json: async () => b };
  };
  vm.createContext(w);
  for (const f of ['src/rest-paginado.js', 'src/home-orden.js', 'src/groceries.js', 'src/groceries-count.js', 'src/mobile-groceries-count.js', 'src/mobile-groceries.js']) vm.runInContext(leer(f), w);
  return { w, G: w.BarStockGroceries, C: w.BarStockGroceriesCount, MG: w.BarStockMobileGroceries, red, pedidos, disco, hora: (iso) => { t = Date.parse(iso); }, pasa: (ms) => { t += ms; } };
}
const LISTA = () => ['a', 'b', 'c', 'd'].map((id, i) => ({ id, location_id: 'l-dev', name: 'P' + id, section: i < 2 ? 'Cans' : 'Bottles', unit: 'each', par: i ? 4 : null, sort: i, active: true }));
async function listo(t) { await t.G.cargar(true); await t.C.cargar(true); await calma(); return t; }
const num = (N, item) => { const x = N.T.groceries_numbers.find(r => r.item_id === item); return x ? x.qty : undefined; };

(async () => {

grupo('1 · contar y guardar');
{
  const N = nube(LISTA()), A = await listo(telefono(N));
  A.C.empezar(); await calma();
  prueba('abrir la pantalla no crea nada en la nube', !N.T.groceries_counts.length);
  A.C.salir();
  prueba('salir sin contar no deja un conteo a medias', A.C.estado().cuenta === null);
  A.C.empezar(); A.C.poner('a', 0.75); A.pasa(1000); A.C.poner('b', 0); await calma();
  prueba('el primer número crea el conteo y sube', N.T.groceries_counts.length === 1 && num(N, 'a') === 0.75);
  prueba('cero es cero, no "sin contar"', num(N, 'b') === 0 && A.C.resumen().contados === 2 && A.C.resumen().ceros === 1);
  prueba('y no queda nada pendiente', A.C.pendientes() === 0);
  A.C.poner('b', null); await calma();
  prueba('Undo lo deja sin contar, también en la nube', A.C.numero('b') === null && num(N, 'b') === null && A.C.resumen().contados === 1);
  const B = telefono(N, { disco: A.disco });
  prueba('cerrar la app no pierde nada', B.G.estado() && B.C.numero('a') === 0.75);
}

grupo('2 · sin señal');
{
  const N = nube(LISTA()), A = await listo(telefono(N));
  A.red.ok = false;
  A.C.poner('a', 3); A.C.poner('c', 2); await calma();
  prueba('se guarda en el teléfono y lo dice', A.C.numero('a') === 3 && A.C.pendientes() === 2 && A.C.estado().sube === 'red' && !N.T.groceries_counts.length);
  prueba('cerrar sin señal no cierra', /No signal/.test(await falla(() => A.C.cerrar('keep'))) && A.C.numero('a') === 3 && !!A.C.estado().cuenta);
  A.red.ok = true;
  await A.C.subir(true);
  prueba('al volver la señal sube todo', num(N, 'a') === 3 && num(N, 'c') === 2 && A.C.pendientes() === 0 && A.C.estado().sube === '');
}

grupo('3 · dos teléfonos');
{
  const N = nube(LISTA()), A = await listo(telefono(N)), B = await listo(telefono(N));
  B.red.ok = false; B.C.poner('c', 7); await calma();
  A.C.poner('a', 1); await calma();
  B.red.ok = true; await B.C.subir(true);
  prueba('el segundo se junta con el conteo abierto', N.T.groceries_counts.length === 1 && num(N, 'c') === 7 && B.C.numero('a') === 1);
  await A.C.subir(true);
  prueba('y el primero ve lo suyo', A.C.numero('c') === 7);
  const D = await listo(telefono(N)); await calma();
  prueba('un tercero puede continuarlo', D.C.resumen().contados === 2);
  A.pasa(5000); A.C.poner('c', 8); await calma(); await B.C.subir(true);
  prueba('vale el último que se guardó', B.C.numero('c') === 8);
  B.red.ok = false; B.C.poner('d', 4); await calma(); B.red.ok = true;
  await A.C.cerrar('keep');
  await B.C.subir(true); await calma();
  const av = B.C.tomarAviso();
  prueba('si el otro cerró, lo dice y cuenta lo que no entró', /was closed/.test(av) && /1 number from this phone did not get in/.test(av) && B.C.estado().cuenta === null, av);
  prueba('y no toca el conteo cerrado', num(N, 'd') === null);
  prueba('ni empieza otro', N.T.groceries_counts.length === 1);
}

grupo('4 · cerrar');
{
  const N = nube(LISTA()), A = await listo(telefono(N, { nombre: 'Ana' }));
  prueba('sin contar nada no se cierra', /no open count|Nothing counted/.test(await falla(() => A.C.cerrar('keep'))));
  A.C.poner('a', 5); A.C.poner('b', 0); A.C.poner('c', 2);
  const id = await A.C.cerrar('keep'), c = N.T.groceries_counts[0];
  prueba('cerrado, con quién y sus tres cifras', c.status === 'closed' && c.closed_by === 'Ana' && c.products === 4 && c.counted === 3 && c.outs === 1, JSON.stringify(c));
  prueba('lo que faltó queda sin número, no en cero', num(N, 'd') === null);
  prueba('y se ve aquí sin volver a leer', A.C.estado().cerrados[0].id === id && A.C.estado().nums[id].d === null && A.C.estado().cuenta === null);
  A.hora('2027-01-10T22:00:00Z');
  A.C.poner('a', 1); await A.C.cerrar('zero');
  const c2 = N.T.groceries_counts[1], de = (i) => N.T.groceries_numbers.find(r => r.count_id === c2.id && r.item_id === i).qty;
  prueba('"Set them to zero" los pone en cero', de('b') === 0 && de('c') === 0 && de('d') === 0 && de('a') === 1 && c2.counted === 4 && c2.outs === 3);
  prueba('lo de la semana pasada sigue igual', N.T.groceries_numbers.find(r => r.count_id === c.id && r.item_id === 'a').qty === 5);
  prueba('"last" es lo último que se contó', A.C.ultimo('a').q === 1 && A.C.ultimo('a', c2.id).q === 5 && A.C.ultimo('d', c2.id) === null);

  const B = await listo(telefono(N, { ahora: '2027-01-17T22:00:00Z' }));
  prueba('otro teléfono baja los conteos cerrados', B.C.estado().cerrados.map(x => x.id).join() === c2.id + ',' + c.id && B.C.ultimo('a', c2.id).q === 5);
  // Se cerró, pero la respuesta se perdió.
  B.C.poner('a', 9);
  B.red.pierde = (m, t) => m === 'PATCH' && t === 'groceries_counts';
  const r = await falla(() => B.C.cerrar('keep'));
  prueba('si cerró y se perdió la respuesta, está cerrado', r === '' && B.C.estado().cuenta === null && B.C.estado().cerrados[0].counted === 1, r);
  // La creación llegó y la respuesta no: no nace otro.
  const E = await listo(telefono(N));
  E.red.pierde = (m, t) => m === 'POST' && t === 'groceries_counts';
  E.C.poner('a', 2); await calma(); await E.C.subir();
  prueba('si se perdió la respuesta al crear, no nace otro', N.T.groceries_counts.filter(x => x.status === 'open').length === 1 && E.C.pendientes() === 0);
  await E.C.descartar();
  prueba('Discard lo tira y deja empezar otro', N.T.groceries_counts.every(x => x.status !== 'open') && E.C.estado().cuenta === null);
  E.G.estado().items.pop(); await E.C.cargar(true);
  prueba('un conteo tirado no sale en la lista', E.C.estado().cerrados.length === 3);
}

grupo('4b · eliminar un conteo cerrado');
{
  const N = nube(LISTA()), A = await listo(telefono(N));
  A.C.poner('a', 3); await calma(); const c1 = await A.C.cerrar('keep');
  A.hora('2027-01-10T22:00:00Z');
  A.C.poner('a', 8); await calma(); const c2 = await A.C.cerrar('keep');
  const B = await listo(telefono(N, { ahora: '2027-01-10T23:00:00Z' }));
  const lenta = A.C.cargar(true);                       // una lectura ya en camino
  await A.C.borrar(c2); await lenta; await calma();
  prueba('deja de contar: vale el anterior', A.C.estado().cerrados.map(c => c.id).join() === c1 && A.C.ultimo('a').q === 3);
  prueba('y no vuelve del teléfono al abrir otra vez', (await listo(telefono(N, { disco: A.disco, ahora: '2027-01-10T23:00:00Z' }))).C.estado().cerrados.length === 1);
  await B.C.cargar(true);
  prueba('el otro teléfono también lo suelta', B.C.estado().cerrados.map(c => c.id).join() === c1 && !(c2 in B.C.estado().nums));
  prueba('el conteo no se toca en la base, por si fue un error', N.T.groceries_counts.find(c => c.id === c2).status === 'closed' && N.T.groceries_numbers.some(x => x.count_id === c2));
  A.red.pierde = (m, t) => m === 'POST' && t === 'groceries_deleted_counts';
  const r = await falla(() => A.C.borrar(c1));
  prueba('si se eliminó y se perdió la respuesta, está eliminado', r === '' && !A.C.estado().cerrados.length, r);
  prueba('sin conteos, la tarjeta vuelve a pedir contar', A.MG.tarjeta().btn === 'Start count');
  prueba('uno que no existe no se da por eliminado', /can’t delete/.test(await falla(() => A.C.borrar('nada'))));
}

grupo('5 · la tarjeta');
{
  const N = nube(LISTA()), A = await listo(telefono(N, { ahora: '2027-01-03T22:00:00Z' }));
  const t = () => A.MG.tarjeta(), sitio = () => A.G.colocar(['ciclo', 'ordenes'], 'G', { ahora: A.w.Date.now(), contado: t().contado }).join();
  prueba('domingo 5 PM sin contar: segunda, con Start count', sitio() === 'ciclo,G,ordenes' && t().btn === 'Start count' && /4<\/b><span>products to count/.test(t().libre));
  A.C.poner('a', 3); await calma();
  prueba('a medias: sigue segunda y dice cuántos', sitio() === 'ciclo,G,ordenes' && t().btn === 'Resume count' && /<b>1<\/b><span>of 4 counted/.test(t().libre));
  await A.C.cerrar('keep');
  prueba('cerrado: al fondo', sitio() === 'ciclo,ordenes,G' && t().kr === 'Counted Sun, Jan 3', t().kr);
  A.hora('2027-01-10T20:59:00Z');
  prueba('el domingo siguiente a las 3:59 PM sigue contado', t().contado === true);
  A.hora('2027-01-10T21:00:00Z');
  prueba('a las 4:00 PM vuelve a tocar', sitio() === 'ciclo,G,ordenes' && t().btn === 'Start count');
  const S = await listo(telefono(nube(LISTA()), { sin: ['contar'] }));
  prueba('quien no puede contar no ve Start count', S.MG.tarjeta().btn === 'Open');
  const V = await listo(telefono(nube([])));
  prueba('sin productos, la de siempre: Add products', V.MG.tarjeta().btn === 'Add products');
}

console.log('\n' + ok + ' bien, ' + mal + ' mal');
process.exit(mal ? 1 : 0);
})();
