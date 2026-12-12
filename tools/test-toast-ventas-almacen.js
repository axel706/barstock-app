#!/usr/bin/env node
/*
 * ── Las ventas de los días cerrados se guardan en el teléfono ─────────
 *
 * src/toast-usage.js, ventasDesde (2026-12-11). Supabase avisó que el
 * plan Free pasó su cuota de tráfico de salida, y casi todo era releer
 * ~90 días de toast_sales cada vez que se abre la app. Lo que se protege:
 *   1. Sin almacén (jsdom, un navegador sin IndexedDB) la petición es
 *      EXACTAMENTE la de antes.
 *   2. Con almacén, la lista que sale es la misma que leer todo de la
 *      base: las mismas filas, en el mismo orden (por id), sin `id`.
 *   3. Sólo se guardan los días cerrados y completos; hoy y lo abierto
 *      se piden siempre.
 *   4. La segunda vez no se piden los días guardados (`not.in`).
 *   5. Un día resincronizado (fetched_at nuevo) se vuelve a pedir.
 *   6. Una venta de un día sin fila en toast_sales_days no se pierde.
 *   7. Si el almacén falla, se lee todo como antes.
 *   8. Dos lecturas a la vez con el almacén vacío no bajan dos veces.
 *
 *   node tools/test-toast-ventas-almacen.js
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

const COLS = ['business_date', 'toast_item_guid', 'toast_item_name', 'toast_group', 'mods', 'quantity', 'net', 'sales_category'];

// Una base de mentira que entiende lo que se le pide a toast_sales:
// location_id=eq, business_date=gt, business_date=not.in.(…), select,
// order=id.asc, limit y offset. Así lo que sale se compara con leer todo.
function base() {
  const b = { ventas: [], dias: [], sigId: 1 };
  b.dia = (fecha, n, o) => {
    o = o || {};
    b.ventas = b.ventas.filter(v => v.business_date !== fecha);
    for (let i = 0; i < n; i++) {
      b.ventas.push({ id: b.sigId++, location_id: 'loc', business_date: fecha, toast_item_guid: 'g' + (i % 3),
        toast_item_name: 'Item ' + (i % 3) + (o.nombre || ''), toast_group: 'DRINKS', mods: i % 2 ? 'Martini' : '',
        quantity: 1 + i, net: 10 * (i + 1), sales_category: 'Liquor' });
    }
    if (o.sinDia) { b.dias = b.dias.filter(d => d.business_date !== fecha); return; }
    b.dias = b.dias.filter(d => d.business_date !== fecha).concat([{ business_date: fecha,
      complete: o.complete !== false, closed: o.closed !== false, fetched_at: o.fetched_at || (fecha + 'T09:00:00Z'), hours: null }]);
    b.dias.sort((x, y) => x.business_date < y.business_date ? -1 : 1);
  };
  return b;
}

function responder(b, u) {
  const url = new URL(u);
  const ps = url.searchParams;
  if (url.pathname.endsWith('/toast_sales_days')) {
    const gt = (ps.getAll('business_date').find(x => x.startsWith('gt.')) || 'gt.0000').slice(3);
    return b.dias.filter(d => d.business_date > gt).map(d => Object.assign({}, d));
  }
  if (url.pathname.endsWith('/toast_sales')) {
    let filas = b.ventas.slice();
    for (const f of ps.getAll('business_date')) {
      if (f.startsWith('gt.')) filas = filas.filter(v => v.business_date > f.slice(3));
      else if (f.startsWith('not.in.(')) { const fuera = new Set(f.slice(8, -1).split(',')); filas = filas.filter(v => !fuera.has(v.business_date)); }
      else throw new Error('filtro desconocido ' + f);
    }
    if (ps.get('order') !== 'id.asc') throw new Error('sin order=id.asc');
    filas.sort((x, y) => x.id - y.id);
    const off = Number(ps.get('offset') || 0), lim = Number(ps.get('limit') || 1e9);
    const sel = ps.get('select').split(',');
    return filas.slice(off, off + lim).map(v => Object.fromEntries(sel.map(c => [c, v[c]])));
  }
  return [];
}

function ventana(b) {
  const w = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://app.barstockpro.com/', runScripts: 'outside-only' }).window;
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://sb.test', SUPABASE_KEY: 'k', LOCATION_NAME: 'The Crown Tavern' };
  w.__pet = [];
  w.fetch = async (url) => {
    const u = String(url);
    const cuerpo = responder(b, u);
    w.__pet.push({ url: u, filas: cuerpo.length });
    return { ok: true, status: 200, json: async () => cuerpo, text: async () => JSON.stringify(cuerpo) };
  };
  w.BarStockInventoryCloud = { fetchLocationId: async () => 'loc' };
  w.state = { master: [] };
  for (const f of ['src/toast-links.js', 'src/rest-paginado.js', 'src/toast-recipes.js', 'src/toast-usage.js']) w.eval(leer(f));
  return w;
}

// Un almacén de mentira: guarda copias, como IndexedDB.
function almacenMentira(o) {
  o = o || {};
  const m = new Map();
  const a = {
    m, guardados: 0, limite: null,
    leer: async (loc, fechas) => {
      if (o.falla) throw new Error('roto');
      const r = new Map();
      for (const f of fechas) if (m.has(loc + '|' + f)) r.set(f, JSON.parse(JSON.stringify(m.get(loc + '|' + f))));
      return r;
    },
    guardar: async (loc, entradas, limite) => {
      if (o.fallaGuardar) throw new Error('lleno');
      a.limite = limite;
      for (const e of entradas) { m.set(loc + '|' + e.fecha, JSON.parse(JSON.stringify({ fetched_at: e.fetched_at, filas: e.filas }))); a.guardados++; }
    }
  };
  return a;
}

const ventasDe = (w) => w.__pet.filter(p => /\/toast_sales\?/.test(p.url));
const filasPedidas = (w) => ventasDe(w).reduce((s, p) => s + p.filas, 0);
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Lo que da leer todo, sin almacén: la referencia.
async function referencia(b, desde) {
  const w = ventana(b);
  w.BarStockToastUsage._usarAlmacen(null);
  return (await w.BarStockToastUsage.ventasDesde(desde)).ventas;
}

(async () => {

grupo('sin almacén, como antes');
{
  const b = base();
  b.dia('2026-12-01', 5); b.dia('2026-12-02', 4);
  const w = ventana(b);
  prueba('jsdom no tiene IndexedDB: no hay almacén', !w.indexedDB);
  const r = await w.BarStockToastUsage.ventasDesde('2026-11-30');
  const p = ventasDe(w);
  prueba('una sola lectura de toast_sales', p.length === 1, p.length);
  prueba('la misma petición de antes (sin id, sin not.in)',
    p[0].url === 'https://sb.test/rest/v1/toast_sales?location_id=eq.loc&business_date=gt.2026-11-30&select=' + COLS.join(',') + '&order=id.asc&limit=1000&offset=0', p[0].url);
  prueba('todas las filas', r.ventas.length === 9, r.ventas.length);
}

grupo('con almacén: la misma lista, y la segunda vez sólo lo abierto');
{
  const b = base();
  b.dia('2026-12-01', 6); b.dia('2026-12-02', 5); b.dia('2026-12-03', 0);
  b.dia('2026-12-04', 7, { closed: false });          // hoy, abierto
  b.dia('2026-12-02', 5, { nombre: '*' });           // resincronizado: ids más altos que el 3 y el 4
  const A = almacenMentira();
  const w = ventana(b);
  w.BarStockToastUsage._usarAlmacen(A);
  const ref = await referencia(b, '2026-11-30');
  const r1 = await w.BarStockToastUsage.ventasDesde('2026-11-30');
  prueba('la primera vez, igual que leer todo (filas y orden)', igual(r1.ventas, ref), r1.ventas.length + ' vs ' + ref.length);
  prueba('sin la columna id', r1.ventas.every(v => !('id' in v)));
  prueba('guarda sólo los cerrados y completos (3 días, no hoy)', A.guardados === 3 && !A.m.has('loc|2026-12-04'), A.guardados);
  prueba('un día cerrado sin ventas se guarda vacío', A.m.has('loc|2026-12-03') && A.m.get('loc|2026-12-03').filas.length === 0);
  {
    // 92 días: lo que mira la tarjeta y la pantalla Sales, lo más que se
    // lee (Axel, 2026-12-11). Antes eran 120.
    const hoy = w.BarStockToastUsage.diaDeNegocio(Date.now());
    const esperado = new Date(Date.parse(hoy + 'T12:00:00Z') - 92 * 864e5).toISOString().slice(0, 10);
    prueba('poda lo de hace más de 92 días', A.limite === esperado && w.BarStockToastUsage.DIAS_ALMACEN === 92, A.limite + ' vs ' + esperado);
  }

  w.__pet = [];
  const r2 = await w.BarStockToastUsage.ventasDesde('2026-11-30');
  const p = ventasDe(w);
  prueba('la segunda vez, igual que leer todo', igual(r2.ventas, ref));
  prueba('no pide los días guardados', p.length === 1 && p[0].url.includes('business_date=not.in.(2026-12-01,2026-12-02,2026-12-03)'), p[0] && p[0].url);
  prueba('sólo baja las filas de hoy', filasPedidas(w) === 7, filasPedidas(w));

  // Hoy sigue cambiando (el Sync de la tarjeta Sold): se ve al momento.
  b.dia('2026-12-04', 9, { closed: false, fetched_at: '2026-12-04T15:00:00Z' });
  const r3 = await w.BarStockToastUsage.ventasDesde('2026-11-30');
  prueba('hoy, siempre de la base', igual(r3.ventas, await referencia(b, '2026-11-30')));

  // Un día cerrado que se vuelve a sincronizar: fetched_at nuevo.
  b.dia('2026-12-01', 3, { fetched_at: '2026-12-05T10:00:00Z', nombre: ' nuevo' });
  w.__pet = [];
  const r4 = await w.BarStockToastUsage.ventasDesde('2026-11-30');
  prueba('un día resincronizado se vuelve a pedir', !ventasDe(w)[0].url.includes('2026-12-01,') && ventasDe(w)[0].url.includes('not.in.(2026-12-02,2026-12-03)'), ventasDe(w)[0].url);
  prueba('y sale lo nuevo, igual que leer todo', igual(r4.ventas, await referencia(b, '2026-11-30')));
  prueba('y queda guardado con su fetched_at nuevo', A.m.get('loc|2026-12-01').fetched_at === '2026-12-05T10:00:00Z');

  // Pedir desde más tarde (el LIVE, desde el conteo) usa lo mismo.
  w.__pet = [];
  const r5 = await w.BarStockToastUsage.ventasDesde('2026-12-02');
  prueba('desde otro día, igual que leer todo', igual(r5.ventas, await referencia(b, '2026-12-02')));
  prueba('y no pide lo guardado de ese rango', ventasDe(w)[0].url.includes('not.in.(2026-12-03)'), ventasDe(w)[0].url);
}

grupo('nada de la base se queda fuera');
{
  const b = base();
  b.dia('2026-12-01', 4);
  b.dia('2026-12-02', 3, { sinDia: true });           // ventas sin fila en toast_sales_days
  b.dia('2026-12-03', 2, { complete: false });        // a medias: no se guarda
  const A = almacenMentira();
  const w = ventana(b);
  w.BarStockToastUsage._usarAlmacen(A);
  await w.BarStockToastUsage.ventasDesde('2026-11-30');
  const r = await w.BarStockToastUsage.ventasDesde('2026-11-30');
  prueba('las ventas de un día sin fila siguen saliendo', igual(r.ventas, await referencia(b, '2026-11-30')));
  prueba('un día incompleto no se guarda', !A.m.has('loc|2026-12-03') && !A.m.has('loc|2026-12-02'));
}

grupo('si el almacén falla, como antes');
{
  const b = base();
  b.dia('2026-12-01', 4); b.dia('2026-12-02', 3);
  const ref = await referencia(b, '2026-11-30');
  let w = ventana(b);
  w.BarStockToastUsage._usarAlmacen(almacenMentira({ falla: true }));
  w.console.warn = () => {};
  let r = await w.BarStockToastUsage.ventasDesde('2026-11-30');
  prueba('no se puede leer: se baja todo y sale igual', igual(r.ventas, ref) && filasPedidas(w) === 7);
  w = ventana(b);
  w.BarStockToastUsage._usarAlmacen(almacenMentira({ fallaGuardar: true }));
  w.console.warn = () => {};
  r = await w.BarStockToastUsage.ventasDesde('2026-11-30');
  prueba('no se puede guardar: sale igual', igual(r.ventas, ref));
}

grupo('dos lecturas a la vez no bajan dos veces');
{
  const b = base();
  for (let d = 1; d <= 9; d++) b.dia('2026-12-0' + d, 10);
  const A = almacenMentira();
  const w = ventana(b);
  w.BarStockToastUsage._usarAlmacen(A);
  const [x, y] = await Promise.all([w.BarStockToastUsage.ventasDesde('2026-11-30'), w.BarStockToastUsage.ventasDesde('2026-11-28')]);
  prueba('las dos salen bien', igual(x.ventas, await referencia(b, '2026-11-30')) && igual(y.ventas, await referencia(b, '2026-11-28')));
  prueba('las 90 filas se bajan una sola vez', filasPedidas(w) === 90, filasPedidas(w));
}

grupo('y no escribe en la base');
{
  const b = base();
  b.dia('2026-12-01', 4);
  const w = ventana(b);
  const metodos = [];
  const f0 = w.fetch;
  w.fetch = async (u, op) => { metodos.push((op && op.method) || 'GET'); return f0(u, op); };
  w.BarStockToastUsage._usarAlmacen(almacenMentira());
  await w.BarStockToastUsage.ventasDesde('2026-11-30');
  await w.BarStockToastUsage.ventasDesde('2026-11-30');
  prueba('sólo GET', metodos.length > 0 && metodos.every(m => m === 'GET'), metodos.join(','));
}

console.log('\n' + ok + ' ok, ' + mal + ' mal');
process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
