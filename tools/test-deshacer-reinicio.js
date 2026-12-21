#!/usr/bin/env node
/*
 * ── Undo restart: deshacer un reinicio del ciclo hecho por error ─────
 *    (src/deshacer-reinicio.js, api/backup.js `reinicio`, Counts)
 *
 * Axel, 2026-12-21: reinició el ciclo de Will's & Bill's por error y ya
 * había colocado órdenes. Lámina "Counts · undo a restart", opción A. Lo
 * que se protege:
 *
 *   1. Sólo se ofrece cuando hace falta: el ciclo lo abrió un reinicio,
 *      nada contado ni cerrado desde entonces, no es ya un salto, no hay
 *      un conteo en curso (uno en pausa sí) y está el respaldo.
 *   2. Deshacer vuelve a poner lo contado SÓLO donde el on hand sigue en
 *      0, y después apunta la semana como saltada con la MISMA hora del
 *      ciclo y el inicio de antes (sin contar un salto deshecho). El
 *      ciclo no se mueve: las órdenes colocadas siguen en esta semana.
 *   3. Si el on hand falla, no se apunta el salto (se puede repetir).
 *   4. El LIVE sigue desde el ciclo de antes (count-skip.ancla), y el
 *      Undo del salto no sale con órdenes en la semana.
 *   5. El servidor sólo da nombre y on hand del respaldo de ESE reinicio
 *      (dos minutos antes del inicio), a quien tiene la locación.
 *   6. Las dos pantallas pintan la tarjeta desde el mismo módulo, que
 *      carga antes que ellas.
 *
 *   node tools/test-deshacer-reinicio.js
 */
const fs = require('fs');
const path = require('path');
const Module = require('module');
const { JSDOM } = require('jsdom');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

// Las horas de Will's & Bill's (2026-12-13/21, UTC).
const ANTES = '2026-12-13T18:20:09.876Z';      // el ciclo de antes
const CONTEO = '2026-12-14T02:11:41.506Z';     // el conteo del domingo 13, 9:11 PM
const REINICIO = '2026-12-21T00:55:08.886Z';   // el reinicio por error, domingo 20, 7:55 PM
const ORDEN = '2026-12-21T14:33:25.682Z';      // Wine Merchant, lunes

function entorno(o = {}) {
  const {
    origen = 'reset', sesionesDespues = [], saltos = [], master, contando = false, pausado = true,
    respaldo = [{ item_name: "Tito's", on_hand: 28.05 }, { item_name: 'Bulleit', on_hand: 4 }, { item_name: 'Hendrick', on_hand: 0 }],
    falla = null, ordenes = [{ vendor: 'WINE MERCHANT', poNumber: 'WB-0066', createdAt: ORDEN }],
    periodos
  } = o;
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/' });
  const w = dom.window;
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://sb.test', SUPABASE_KEY: 'k', LOCATION_NAME: "Will's & Bill's", ACCOUNT_ID: 'wjm' };
  w.console = { log() {}, warn() {}, error() {} };
  const llamadas = [];
  const res = (b, st = 200) => ({ ok: st < 300, status: st, json: async () => b, text: async () => (typeof b === 'string' ? b : JSON.stringify(b)) });
  const filasPeriodos = periodos || [
    { started_at: REINICIO, origen },
    { started_at: '2026-12-13T18:20:09.876Z', origen: 'reset' },
    { started_at: '2026-12-13T18:19:38.374Z', origen: 'count' }
  ];
  w.fetch = async (url, opt = {}) => {
    url = String(url);
    const metodo = opt.method || 'GET';
    llamadas.push({ url, metodo, cuerpo: opt.body ? JSON.parse(opt.body) : null });
    if (/cycle_periods/.test(url)) return res(filasPeriodos);
    if (/count_sessions/.test(url)) {
      if (/finished_at=gte/.test(url)) return res(sesionesDespues);
      return res([{ finished_at: CONTEO }]);
    }
    if (/count_skips/.test(url)) {
      if (metodo === 'POST') { const b = JSON.parse(opt.body); saltos.unshift(Object.assign({ id: saltos.length + 1, undone_at: null }, b)); return res(null, 201); }
      return res(saltos.map(f => Object.assign({}, f)));
    }
    if (/inventory_items/.test(url) && metodo === 'PATCH') {
      if (falla && url.includes(encodeURIComponent(falla))) return res('boom', 500);
      return res(null, 204);
    }
    return res([]);
  };
  w.state = {
    master: master || [
      { item: "Tito's", onHand: 0, suggested: 18, orderOverride: '12' },
      { item: 'Bulleit', onHand: 0, suggested: 5 },
      { item: 'Hendrick', onHand: 0, suggested: 2 }
    ],
    orderHistory: ordenes
  };
  w.saveState = () => { llamadas.push({ url: 'saveState' }); };
  w.computeToOrder = (oh, par) => Math.max(0, Number(par) - Math.round(oh));
  const inicio = new Date(REINICIO);
  w.BarStockCycle = { load: async () => inicio, startedAt: () => inicio, isLoaded: () => true, invalidate() {} };
  w.BarStockInventoryCloud = { fetchLocationId: async () => 'loc-wb', touchWeeklyReset: async () => { llamadas.push({ url: 'touchWeeklyReset' }); } };
  w.BarStockCycleOpen = { prepare() {}, settle: async () => {} };
  w.BarStockRest = { leerTodo: async () => [] };
  w.BarStockBackup = {
    snapshot: async (r) => { llamadas.push({ url: 'snapshot', cuerpo: r }); return { ok: true }; },
    reinicio: async (ini) => { llamadas.push({ url: 'reinicio', cuerpo: ini }); return { ok: true, backup: respaldo ? { id: 'bk-1', created_at: '2026-12-21T00:55:06.936Z', items: respaldo } : null }; }
  };
  w.BarStockWeeklyCycle = {
    estado: () => (contando ? 'counting' : 'step2'), pausado: () => pausado,
    descartarConteo: async () => { llamadas.push({ url: 'descartarConteo' }); }, refresh: async () => {}
  };
  const eventos = [];
  w.BarStockEvents = { emit: (n) => eventos.push(n) };
  for (const f of ['count-skip', 'deshacer-reinicio']) {
    new Function('window', 'fetch', 'console', 'document', 'state', leer('src/' + f + '.js'))(w, w.fetch, w.console, w.document, w.state);
  }
  return { w, llamadas, saltos, eventos, U: w.BarStockUndoRestart };
}

(async () => {
  grupo('1. Cuándo se ofrece');
  {
    const { U } = entorno();
    const e = await U.estado();
    prueba('con un reinicio sin conteo después, hay estado', !!e);
    prueba('vuelve al ciclo de antes', e && e.antes === ANTES, e && e.antes);
    prueba('con el conteo del domingo 13 y lo contado del respaldo (sólo > 0)', e && e.conteo === CONTEO && e.productos === 2, e && JSON.stringify([e.conteo, e.productos]));
    prueba('cuenta las órdenes colocadas desde el reinicio', e && e.ordenes.length === 1 && e.ordenes[0].vendor === 'WINE MERCHANT');
    prueba('estadoYa da lo mismo sin esperar', U.estadoYa() === e);
    const T = U.textos(e);
    prueba('la tarjeta dice la hora del reinicio en Nueva York', /Restarted Sun Dec 20, 7:55 PM/.test(T.titulo), T.titulo);
    prueba('y que salió Wine Merchant', /1 order went out since: WINE MERCHANT/.test(T.cuerpo), T.cuerpo);
    const P = U.pregunta(e);
    prueba('la pregunta dice a qué conteo vuelve', P.filas[0].v === 'back to Sun Dec 13 · 2 products', P.filas[0].v);
    prueba('sin conteo en pausa, no lo menciona', !P.filas.some(f => f.k === 'Paused count'));
  }
  for (const [n, o] of [
    ['un ciclo abierto por un conteo', { origen: 'count' }],
    ['un ciclo abierto por un salto', { origen: 'skip' }],
    ['un conteo cerrado después del reinicio', { sesionesDespues: [{ id: 9 }] }],
    ['algo ya contado', { master: [{ item: "Tito's", onHand: 2, suggested: 18 }] }],
    ['un conteo en curso (sin pausa)', { contando: true, pausado: false }],
    ['ningún respaldo del reinicio', { respaldo: null }],
    ['un respaldo sin nada contado', { respaldo: [{ item_name: "Tito's", on_hand: 0 }] }],
    ['sin un ciclo de antes', { periodos: [{ started_at: REINICIO, origen: 'reset' }] }],
    ['una semana ya saltada', { saltos: [{ id: 1, skipped_at: REINICIO, prev_reset_at: ANTES, undone_at: null }] }]
  ]) {
    const { U, w } = entorno(o);
    if (o.saltos) await w.BarStockCountSkip.leer(true);
    prueba('no se ofrece con ' + n, (await U.estado()) === null);
  }
  {
    const { U, w } = entorno();
    w.BarStockGuest = { puede: (p) => p !== 'contar' };
    prueba('ni a quien no tiene "Count inventory"', (await U.estado()) === null);
  }
  {
    const { U } = entorno({ contando: true, pausado: true });
    const e = await U.estado();
    prueba('con un conteo en pausa sí se ofrece, y la pregunta lo dice', e && e.contando && U.pregunta(e).filas.some(f => f.k === 'Paused count'));
  }
  {
    // Un salto deshecho no es un ciclo: el de antes es el de antes de él.
    const { U } = entorno({
      periodos: [{ started_at: REINICIO, origen: 'reset' }, { started_at: '2026-12-20T10:00:00.000Z', origen: 'skip' }, { started_at: ANTES, origen: 'reset' }],
      saltos: [{ id: 1, skipped_at: '2026-12-20T10:00:00.000Z', prev_reset_at: ANTES, undone_at: '2026-12-20T10:05:00.000Z' }]
    });
    const e = await U.estado();
    prueba('un salto deshecho se brinca al buscar el ciclo de antes', e && e.antes === ANTES, e && e.antes);
  }

  grupo('2. Deshacer');
  {
    const { U, llamadas, saltos, eventos, w } = entorno({ contando: true, pausado: true });
    await U.estado();
    const r = await U.deshacer();
    prueba('sale bien y dice cuántos volvieron', r.ok && r.productos === 2, JSON.stringify(r));
    prueba('respalda antes de tocar nada', llamadas.findIndex(l => l.url === 'snapshot') < llamadas.findIndex(l => l.metodo === 'PATCH'));
    const patches = llamadas.filter(l => l.metodo === 'PATCH' && /inventory_items/.test(l.url));
    prueba('escribe sólo lo contado (> 0)', patches.length === 2);
    prueba('sólo donde el on hand sigue en 0', patches.every(p => /on_hand=eq\.0/.test(p.url) && /location_id=eq\.loc-wb/.test(p.url)));
    prueba('con lo del respaldo', patches.some(p => /Tito/.test(decodeURIComponent(p.url)) && p.cuerpo.on_hand === 28.05));
    const post = llamadas.find(l => l.metodo === 'POST' && /count_skips/.test(l.url));
    prueba('apunta el salto con la MISMA hora del ciclo', post && post.cuerpo.skipped_at === REINICIO, post && post.cuerpo.skipped_at);
    prueba('y el inicio de antes', post && post.cuerpo.prev_reset_at === ANTES);
    prueba('el salto va DESPUÉS del on hand', llamadas.indexOf(post) > llamadas.lastIndexOf(patches[1]));
    prueba('no mueve el ciclo', !llamadas.some(l => l.url === 'touchWeeklyReset'));
    prueba('tira el conteo en pausa', llamadas.some(l => l.url === 'descartarConteo'));
    const tito = w.state.master.find(x => x.item === "Tito's");
    prueba('lo local también: on hand y lo que falta para el par', tito.onHand === 28.05 && tito.toOrder === 0);
    prueba('y conserva lo puesto a mano', tito.orderOverride === '12');
    prueba('avisa a las pantallas', eventos.includes('inventoryUpdated') && eventos.includes('ordersUpdated'));

    grupo('4. El LIVE y las órdenes después');
    const SK = w.BarStockCountSkip;
    const ancla = await SK.ancla(new Date(REINICIO));
    prueba('el LIVE sigue desde el ciclo de antes', ancla && ancla.toISOString() === ANTES, ancla && ancla.toISOString());
    prueba('el Undo del salto no sale con órdenes en la semana', !SK.puedeDeshacer(saltos[0]));
    prueba('ya no se ofrece deshacer otra vez', (await U.estado(true)) === null);
  }

  grupo('3. Si el on hand falla');
  {
    const { U, llamadas } = entorno({ falla: 'Bulleit' });
    await U.estado();
    const r = await U.deshacer();
    prueba('no sale bien y lo dice', !r.ok && /1 of 2/.test(r.error), r.error);
    prueba('no apunta el salto', !llamadas.some(l => l.metodo === 'POST' && /count_skips/.test(l.url)));
  }

  grupo('5. El servidor: sólo nombre y on hand, del respaldo de ese reinicio');
  {
    const consultas = [];
    const supa = {
      auth: { getUser: async () => ({ data: { user: { id: 'u-1', email: 'gm@x.test' } } }) },
      from(tabla) {
        const q = { tabla, f: [] };
        const cadena = {
          select(c) { q.select = c; return cadena; },
          eq(k, v) { q.f.push(['eq', k, v]); return cadena; },
          gte(k, v) { q.f.push(['gte', k, v]); return cadena; },
          lte(k, v) { q.f.push(['lte', k, v]); return cadena; },
          order() { return cadena; },
          limit() {
            consultas.push(q);
            if (tabla === 'locations') return Promise.resolve({ data: [{ id: 'loc-wb', name: "Will's & Bill's" }] });
            if (tabla === 'user_location_access') return Promise.resolve({ data: [{ location_id: 'loc-wb' }] });
            if (tabla === 'inventory_backups') return Promise.resolve({ data: [{ id: 'bk-1', created_at: '2026-12-21T00:55:06.936Z',
              payload: [{ item_name: "Tito's", on_hand: 28.05, value: 22.5, code: '123', order_override: '3' }] }] });
            return Promise.resolve({ data: [] });
          }
        };
        return cadena;
      }
    };
    const origResolve = Module._resolveFilename;
    const real = require.resolve('@supabase/supabase-js');
    require.cache[real] = { id: real, filename: real, loaded: true, exports: { createClient: () => supa } };
    delete require.cache[require.resolve('../api/backup.js')];
    const handler = require('../api/backup.js');
    let salida = null, codigo = 0;
    const resp = { setHeader() {}, status(c) { codigo = c; return { json: (b) => { salida = b; }, end() {} }; } };
    await handler({ method: 'POST', headers: { authorization: 'Bearer t' }, body: { action: 'reinicio', locationName: "Will's & Bill's", inicio: REINICIO } }, resp);
    Module._resolveFilename = origResolve;
    const it = salida && salida.backup && salida.backup.items;
    prueba('contesta el respaldo', codigo === 200 && it && it.length === 1, JSON.stringify(salida));
    prueba('sólo con nombre y on hand', it && Object.keys(it[0]).sort().join(',') === 'item_name,on_hand');
    const qb = consultas.find(c => c.tabla === 'inventory_backups');
    const f = (op, k) => (qb.f.find(x => x[0] === op && x[1] === k) || [])[2];
    prueba('sólo el de un reinicio', f('eq', 'reason') === 'reset-on-hand');
    prueba('de los dos minutos de antes del inicio', f('lte', 'created_at') === REINICIO &&
      Date.parse(REINICIO) - Date.parse(f('gte', 'created_at')) === 120000);
    prueba('mira el acceso de quien pide', consultas.some(c => c.tabla === 'user_location_access'));
  }

  grupo('6. Las pantallas');
  {
    const idx = leer('index.html');
    const pos = (f) => idx.indexOf('src/' + f + '.js');
    prueba('carga después de lo que usa', ['count-skip', 'inventory-backup', 'weekly-cycle', 'dialog'].every(f => pos(f) > 0 && pos(f) < pos('deshacer-reinicio')));
    prueba('y antes de las dos pantallas', pos('deshacer-reinicio') < pos('mobile-counts') && pos('deshacer-reinicio') < pos('desk-counts'));
    for (const f of ['mobile-counts', 'desk-counts']) {
      const s = leer('src/' + f + '.js');
      prueba(f + ': la tarjeta sale del mismo módulo', /BarStockUndoRestart/.test(s) && /textos\(e\)/.test(s) && /data-undo-restart/.test(s));
      prueba(f + ': pregunta antes de deshacer', /confirmar\(U\(\)\.pregunta\(e\)\)/.test(s) && /U\(\)\.deshacer\(\)/.test(s));
    }
  }

  console.log('\n' + ok + ' ok, ' + mal + ' mal');
  process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
