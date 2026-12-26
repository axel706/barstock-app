#!/usr/bin/env node
/*
 * ── "Did some arrive without an order?" (src/conteo-sube.js) ─────────
 *
 * Axel, 2026-12-26: cuando un conteo sube sin entrega "contarlo como cero
 * uso tampoco es la solución, porque sí hubo uso". Al cerrar se pregunta.
 *
 *   1. Sale desde una botella de más, y sólo si este conteo cierra semana.
 *   2. Yes: tenía 54, llegaron 12, contó 60, usó 6 (su ejemplo).
 *   3. No: las dos semanas juntas; si no cuadran, nada cambia.
 *   4. Sin contestar no se escribe nada y queda como se contó.
 *   5. Más de 10: una sola pregunta por todos.
 *   6. Lo escrito, con los módulos de verdad: la semana se cierra con el
 *      uso bueno, y el inventario de hoy no se toca.
 *
 * Datos inventados.  node tools/test-conteo-sube.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const RAIZ = path.join(__dirname, '..');
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
let ok = 0, mal = 0;
function prueba(n, c, d) { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + JSON.stringify(d) : '')); } }
const grupo = t => console.log('\n' + t);

const HOY = '2026-12-21', ABIERTA = '2026-12-14', ANTES = '2026-12-07';
// Una base de mentira que sí guarda: eq, neq, lt, gt, gte, is.null.
function montar(filas, op = {}) {
  const T = { inventory_snapshots: filas.map((r, i) => Object.assign({ id: 'f' + (i + 1), location_id: 'L', code: '1', ordered: null, on_hand_end: null, on_hand_end_adjusted: null, used: null, is_event_week: false }, r)),
    locations: [{ id: 'L' }], count_corrections: [], count_skips: [] };
  const escritas = [];
  const pasa = (r, k, v) => {
    const x = r[k];
    if (v === 'is.null') return x == null;
    if (v === 'not.is.null') return x != null;
    const m = /^(eq|neq|lt|gt|gte|lte)\.(.*)$/.exec(v); if (!m) return true;
    const a = String(x), b = m[2];
    return { eq: a === b, neq: a !== b, lt: a < b, gt: a > b, gte: a >= b, lte: a <= b }[m[1]];
  };
  const w = { console: { log() {}, warn() {}, error() {} }, setTimeout, clearTimeout, Promise, Map, Set, JSON, Math, URL, URLSearchParams, Intl, Date };
  w.window = w; w.globalThis = w;
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'http://x', SUPABASE_KEY: 'k', LOCATION_NAME: 'Bar Nuevo' };
  w.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  w.addEventListener = () => {};
  w.document = { readyState: 'complete', addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
  w.state = { master: [] };
  w.BarStockWeek = { cycleWeekKey: () => HOY, weekKey: () => HOY };
  w.fetch = async (u, o) => {
    const url = new URL(u), t = url.pathname.split('/').pop(), met = (o && o.method) || 'GET';
    let r = (T[t] || []).filter(x => Array.from(url.searchParams).every(([k, v]) => ['select', 'order', 'limit', 'offset', 'on_conflict'].includes(k) || t === 'locations' || pasa(x, k, v)));
    if (met === 'PATCH' && op.falla) return { ok: false, status: 500, headers: { get: () => null }, json: async () => ({}), text: async () => 'no' };
    if (met === 'PATCH') { const b = JSON.parse(o.body); r.forEach(x => Object.assign(x, b)); escritas.push([t, r.map(x => x.item_name + ' ' + x.week_start).join(), b]); }
    if (met === 'POST') { const b = [].concat(JSON.parse(o.body)); b.forEach(x => (T[t] = T[t] || []).push(Object.assign({ id: 'n' + Math.random() }, x))); escritas.push([t, 'POST', b]); r = b; }
    if (/week_start\.desc/.test(url.search)) r = r.slice().sort((a, b) => (a.week_start < b.week_start ? 1 : -1));
    if (/week_start\.asc/.test(url.search)) r = r.slice().sort((a, b) => (a.week_start > b.week_start ? 1 : -1));
    const off = +(url.searchParams.get('offset') || 0), lim = +(url.searchParams.get('limit') || 1000);
    r = r.slice(off, off + lim);
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => r.map(x => Object.assign({}, x)), text: async () => '' };
  };
  vm.createContext(w);
  for (const f of ['rest-paginado', 'par-paso', 'par-intelligence', 'theoretical-usage', 'conteo-sube']) vm.runInContext(leer('src/' + f + '.js'), w, { filename: f });
  w.BarStockParIntelligence.setWeekStartOverride(HOY);
  return Object.assign(w, { T, escritas, C: w.BarStockConteoSube });
}
const triage = [
  { item_name: 'Triage', week_start: ANTES, on_hand_start: 70, ordered: 0, on_hand_end: 54, used: 16 },
  { item_name: 'Triage', week_start: ABIERTA, on_hand_start: 54 }];
const boton = (d) => ({ dataset: d });

(async () => {
  grupo('1 · Cuándo sale');
  let w = montar(triage);
  prueba('Lee la semana que se cierra', await w.C.preparar());
  const una = (c) => w.C.lista(() => c, () => 6.5);
  prueba('Sube 6: pregunta', una(60).length === 1 && una(60)[0].sube === 6);
  prueba('Una botella justa: pregunta', una(55).length === 1);
  prueba('Menos de una botella: no', una(54.95).length === 0);
  prueba('Baja, o igual: no', una(50).length === 0 && una(54).length === 0);
  prueba('Sin contar: no', una(null).length === 0);
  let y = montar([triage[0], Object.assign({}, triage[1], { ordered: 12 })]);
  await y.C.preparar();
  prueba('Con una entrega que lo explica: no', y.C.lista(() => 60, () => 6.5).length === 0);
  y = montar(triage.concat({ item_name: 'Triage', week_start: HOY, on_hand_start: 60 }));
  prueba('Un reconteo de la misma semana no pregunta', !(await y.C.preparar()));
  y = montar([triage[0], Object.assign({}, triage[1], { is_event_week: true })]);
  prueba('Una semana de evento tampoco', !(await y.C.preparar()));

  grupo('2 · Yes: llegaron 12');
  let xs = una(60);
  prueba('Abre con lo que cuadra con una semana normal', xs[0].sugiere === 13 || xs[0].sugiere === 12, xs[0].sugiere);
  let h = w.C.html(xs);
  prueba('La pregunta y sus tres salidas', /Did some arrive without an order\?/.test(h) && /Yes, some arrived/.test(h) && /No, I miscounted last week/.test(h) && /Not sure/.test(h));
  w.C.tocar(boton({ csM: 'si' }), xs); w.C.escribir('12'); h = w.C.html(xs);
  prueba('Dice que usó 6', /Had 54, 12 arrived, counted 60/.test(h) && /Used 6 this week/.test(h));
  w.C.escribir('4'); h = w.C.html(xs);
  prueba('Con 4 no puede ser: no deja guardar', /More must have arrived/.test(h) && /data-cs-ok="si" disabled/.test(h));
  w.C.escribir('12'); w.C.tocar(boton({ csOk: 'si' }), xs);
  prueba('Contestar no escribe nada', w.escritas.length === 0 && w.C.faltan(xs) === 0);
  prueba('Si se vuelve a contar y cambia, pregunta otra vez', w.C.faltan(una(61)) === 1);
  prueba('Al cerrar se guarda', (await w.C.guardar(xs)).length === 0);
  prueba('Suma 12 a lo que llegó', w.T.inventory_snapshots[1].ordered === 12);
  await w.C.guardar(xs);
  prueba('Reintentar no suma dos veces', w.T.inventory_snapshots[1].ordered === 12);
  await w.BarStockParIntelligence.completeSnapshot([{ item: 'Triage', code: '1', onHand: 60 }]);
  prueba('La semana se cierra con 6 usadas', w.T.inventory_snapshots[1].used === 6, w.T.inventory_snapshots[1]);

  grupo('3 · No, conté mal la semana pasada');
  w = montar(triage); await w.C.preparar(); xs = w.C.lista(() => 60, () => 6.5);
  w.state.master = [{ item: 'Triage', code: '1', onHand: 60 }];
  prueba('Junta las dos: 10 en dos semanas, 5 y 5', xs[0].par.total === 10 && xs[0].par.antes === 5 && xs[0].par.ahora === 5);
  prueba('El conteo pasado pasa de 54 a 65', xs[0].par.corregido === 65 && xs[0].par.decia === 16);
  w.C.html(xs); w.C.tocar(boton({ csM: 'no' }), xs); h = w.C.html(xs);
  prueba('Lo enseña antes de guardar', /Share the use between both weeks/.test(h) && /Last count changes from 54 to 65/.test(h));
  w.C.tocar(boton({ csOk: 'no' }), xs);
  prueba('Se guarda', (await w.C.guardar(xs)).length === 0);
  const [a, b] = w.T.inventory_snapshots;
  prueba('La pasada: 65 corregido, 5 usadas, y lo contado se queda', a.on_hand_end_adjusted === 65 && a.used === 5 && a.on_hand_end === 54);
  prueba('La que se cierra empieza en 65', b.on_hand_start === 65);
  prueba('El inventario de hoy no se toca', w.state.master[0].onHand === 60);
  prueba('Queda apuntado', w.T.count_corrections.length === 1 && w.T.count_corrections[0].reason === 'Miscounted');
  await w.BarStockParIntelligence.completeSnapshot(w.state.master);
  prueba('Y se cierra con 5 usadas', b.used === 5, b);
  w = montar([Object.assign({}, triage[0], { on_hand_start: 55, used: 1 }), triage[1]]); await w.C.preparar(); xs = w.C.lista(() => 60, () => 6.5);
  prueba('Si ni juntas cuadran, no hay reparto', xs[0].par === null);
  w.C.html(xs); w.C.tocar(boton({ csM: 'no' }), xs);
  prueba('Lo dice, y que nada cambia', /do not add up/.test(w.C.html(xs)) && /Nothing changes/.test(w.C.html(xs)));
  w.C.tocar(boton({ csOk: 'no' }), xs); await w.C.guardar(xs);
  prueba('Y no escribe nada', w.escritas.length === 0);

  grupo('4 · Not sure, o sin contestar');
  w = montar(triage); await w.C.preparar(); xs = w.C.lista(() => 60, () => 6.5); w.C.html(xs);
  await w.C.guardar(xs);
  prueba('Sin contestar no escribe', w.escritas.length === 0);
  w.C.tocar(boton({ csOk: 'nose' }), xs); await w.C.guardar(xs);
  prueba('Not sure tampoco, y se ve contestado', w.escritas.length === 0 && w.C.faltan(xs) === 0 && /Not sure\. Stays as you counted it/.test(w.C.html(xs)));
  w = montar(triage, { falla: true }); await w.C.preparar(); xs = w.C.lista(() => 60, () => 6.5); w.C.html(xs);
  w.C.tocar(boton({ csM: 'si' }), xs); w.C.tocar(boton({ csOk: 'si' }), xs);
  prueba('Si no se guarda, lo devuelve para decirlo', (await w.C.guardar(xs)).length === 1);

  grupo('5 · Más de 10');
  const varios = (n) => [].concat(...Array.from({ length: n }, (_, i) => triage.map(r => Object.assign({}, r, { item_name: 'P' + i }))));
  w = montar(varios(10)); await w.C.preparar();
  prueba('Con 10, de uno en uno', !/Was a delivery never entered/.test(w.C.html(w.C.lista(() => 60, () => 6.5))));
  w = montar(varios(11)); await w.C.preparar(); xs = w.C.lista(() => 60, () => 6.5);
  prueba('Con 11, una sola pregunta', /11 products went up\. Was a delivery never entered\?/.test(w.C.html(xs)) && w.C.faltan(xs) === 11);
  w.C.tocar(boton({ csG: 'si' }), xs);
  prueba('Not sure: sin escribir', w.C.faltan(xs) === 0 && w.C.porEscribir(xs).length === 0);
  w.C.tocar(boton({ csG: 'no' }), xs);
  prueba('Last count was off: corrige los 11', w.C.porEscribir(xs).length === 11 && (await w.C.guardar(xs)).length === 0 && w.T.count_corrections.length === 11);
  w.C.tocar(boton({ csG: 'uno' }), xs);
  prueba('O de uno en uno', /Did some arrive without an order\?/.test(w.C.html(xs)));

  grupo('6 · Pour·IQ no cambia por esto');
  prueba('Nada en el promedio lee la pregunta: sin contestar, todo como se contó', !/ConteoSube/.test(leer('src/par-intelligence.js') + leer('src/count-insight.js')));

  console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones\n');
  process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
