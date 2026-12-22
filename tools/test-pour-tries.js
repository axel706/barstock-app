#!/usr/bin/env node
/*
 * ── Las recetas de lo que se repite y probar un pour (src/pour-tries.js) ──
 *
 * Axel, 2026-12-21, lámina "Counts · recipes and pour tries", opción A:
 * en Counts, lo que sale corto o de más varios conteos seguidos enseña
 * las recetas que lo usan, sugiere un paso de pour "para probar esta
 * semana", lo recuerda y el siguiente conteo dice si funcionó; si no
 * funcionó, overpour o merma. Lo que se protege:
 *
 *   1. En qué va una botella sale de la MISMA cuenta del LIVE
 *      (toast-usage.calcular con `detalle`), y `detalle` no cambia el
 *      resultado.
 *   2. Lo que Toast vendió sin restar de ninguna botella y se parece a una
 *      receta de ésta va PRIMERO, y entonces no se ofrece probar
 *      (Kentucky Tavern, Dec 21). El open bar se dice aparte.
 *   3. Un paso es ±0.25 oz (la copa, ±0.5), nunca por debajo de un paso;
 *      lo que no se vendió no se toca; los pours de la barra no se tocan.
 *   4. El veredicto: worked / better / same (→ overpour o merma) / past.
 *   5. Sólo escribe recetas, copas y recipe_tries: nada de conteos.
 *
 *   node tools/test-pour-tries.js
 */
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);
const cerca = (a, b, t) => Math.abs(a - b) <= (t || 0.05);

global.window = global;
window.state = { master: [
  { item: 'Kentucky Tavern Bourbon', bottleSizeMl: 1000 },
  { item: 'Smirnoff Vanilla Vodka', bottleSizeMl: 1000 },
  { item: 'Mirabeau Rose', bottleSizeMl: 750 }
] };
for (const f of ['src/live-diagnostico.js', 'src/toast-usage.js', 'src/pour-tries.js']) new Function(fs.readFileSync(path.join(RAIZ, f), 'utf8'))();
const U = window.BarStockToastUsage, PT = window.BarStockPourTries;
const SRC = fs.readFileSync(path.join(RAIZ, 'src/pour-tries.js'), 'utf8');

// ── Recetas, enlaces y ventas de una semana de mentira (de Crown, Dec 14–20) ──
const lin = (id, producto, oz, o) => Object.assign({ id, etiqueta: producto, oz, producto, eleccion: false, soloCon: null, sinCon: [] }, o || {});
const RECETAS = [
  { id: 1, tipo: 'cocktail', nombre: 'Espresso Martini', titulo: 'Espresso Martini', tambien: [], hh: false, pendiente: '', lineas: [lin(11, 'Smirnoff Vanilla Vodka', 1)] },
  { id: 2, tipo: 'cocktail', nombre: 'Seasonal Espresso Martini', titulo: 'Seasonal Espresso Martini', tambien: [], hh: false, pendiente: '', lineas: [lin(12, 'Smirnoff Vanilla Vodka', 1)] },
  { id: 3, tipo: 'cocktail', nombre: "S'mores Martini", titulo: "S'mores Martini", tambien: [], hh: false, pendiente: '', lineas: [lin(13, 'Smirnoff Vanilla Vodka', 1.5)] },
  { id: 4, tipo: 'cocktail', nombre: 'HH Old Fashioned', titulo: 'HH Old Fashioned', tambien: [], hh: true, pendiente: '', lineas: [lin(21, 'Kentucky Tavern Bourbon', 3)] },
  { id: 5, tipo: 'cocktail', nombre: 'HH House Manhattan', titulo: 'HH House Manhattan', tambien: [], hh: true, pendiente: '', lineas: [lin(22, 'Kentucky Tavern Bourbon', 2.5)] },
  { id: 6, tipo: 'cocktail', nombre: 'Old Fashioned Well', titulo: 'Old Fashioned Well', tambien: [], hh: false, pendiente: 'Not on the sheet.', lineas: [] },
  // Una receta que la usa y no se vendió esa semana.
  { id: 7, tipo: 'cocktail', nombre: 'Vanilla Sour', titulo: 'Vanilla Sour', tambien: [], hh: false, pendiente: '', lineas: [lin(17, 'Smirnoff Vanilla Vodka', 1.5)] }
];
const ENLACES = [
  { toast_item_guid: 'g-whiskey', item_name: 'Kentucky Tavern Bourbon', pour_oz: 1.5, status: 'confirmed', kind: 'liquor', toast_group: 'DRINKS › Liquor › Whiskey › Single' },
  { toast_item_guid: 'g-stoli', item_name: 'Smirnoff Vanilla Vodka', pour_oz: 3, status: 'confirmed', kind: 'liquor', toast_group: 'DRINKS › Liquor › Vodka › Up/Rx' },
  { toast_item_guid: 'g-rose', item_name: 'Mirabeau Rose', pour_oz: 6, status: 'confirmed', kind: 'wine', toast_group: 'DRINKS › Wine › Rose By The Glass' }
];
const v = (dia, nombre, q, o) => Object.assign({ business_date: dia, toast_item_guid: 'n-' + nombre, toast_item_name: nombre, toast_group: null, mods: '', quantity: q }, o || {});
const VENTAS = [
  v('2026-12-15', 'Espresso Martini', 126), v('2026-12-16', 'Seasonal Espresso Martini', 51), v('2026-12-17', "S'mores Martini", 42),
  v('2026-12-15', 'HH Old Fashioned', 8), v('2026-12-16', 'HH House Manhattan', 5), v('2026-12-18', 'Old Fashioned Well', 28),
  v('2026-12-18', 'House Manhattan', 68, { toast_group: 'HAPPY HOUR › HH Liquor' }),
  v('2026-12-17', 'Whiskey', 25, { toast_item_guid: 'g-whiskey' }),
  v('2026-12-18', 'Stoli Vanil', 1, { toast_item_guid: 'g-stoli' }),
  v('2026-12-19', 'Rose - Mirabeau', 14, { toast_item_guid: 'g-rose' })
];
const TAM = { 'Kentucky Tavern Bourbon': 1000, 'Smirnoff Vanilla Vodka': 1000, 'Mirabeau Rose': 750 };
const pourDe = () => undefined;

grupo('1 · En qué va: la misma cuenta del LIVE, y `detalle` no la cambia');
const sin = U.calcular(VENTAS, ENLACES, RECETAS, TAM, pourDe, null);
const reg = [];
const con = U.calcular(VENTAS, ENLACES, RECETAS, TAM, pourDe, null, (p, de, b) => reg.push([p, de, b]));
prueba('el resultado es el mismo con y sin detalle', JSON.stringify(sin) === JSON.stringify(con));
const sv = PT.juntarUsos(reg, 'Smirnoff Vanilla Vodka');
const em = sv.find(u => u.receta === 'Espresso Martini');
prueba('Espresso Martini: línea 11, 126 tragos a 1 oz', em && em.kind === 'line' && em.id === 11 && em.q === 126 && em.oz === 1, JSON.stringify(em));
const st = sv.find(u => u.receta === 'Stoli Vanil');
prueba('Stoli Vanil: un pour de la barra (no editable)', st && st.kind === 'pour' && st.oz === 3 && st.q === 1, JSON.stringify(st));
const tot = sv.reduce((t, u) => t + u.botellas, 0);
const P = sin.productos.find(p => p.producto === 'Smirnoff Vanilla Vodka');
prueba('lo de cada uso suma lo que restó el LIVE', cerca(tot, P.botellas, 0.02), tot + ' vs ' + P.botellas);
const conSin = PT.sumarSinVentas(sv, RECETAS, 'Smirnoff Vanilla Vodka');
prueba('la receta sin ventas esa semana también sale, con 0', conSin.some(u => u.id === 17 && u.q === 0));
const rose = PT.juntarUsos(reg, 'Mirabeau Rose');
prueba('la copa de vino es una copa (editable), con su guid', rose.length === 1 && rose[0].kind === 'glass' && rose[0].id === 'g-rose' && rose[0].oz === 6);

grupo('2 · Lo que no resta de ninguna botella, primero (Kentucky Tavern, Dec 21)');
const UNCONV = [
  { nombre: '2 HOUR Silver Bar', motivo: 'Not matched (PARTY › Beverages)', unidades: 164 },
  { nombre: 'House Manhattan', motivo: 'Not matched (HAPPY HOUR › HH Liquor)', unidades: 68 },
  { nombre: 'Old Fashioned Well', motivo: 'Recipe missing', unidades: 28 },
  { nombre: '20oz Guiness', motivo: 'Not matched (DRINKS › Beer › Beer › 20oz)', unidades: 229 },
  { nombre: 'Sex On The Beach', motivo: 'Not matched (DRINKS › Cocktails › Classic Cocktails)', unidades: 1 }
];
const kt = PT.juntarUsos(reg, 'Kentucky Tavern Bourbon');
const mir = PT.mirarPrimero(UNCONV, kt, 'Kentucky Tavern Bourbon');
prueba('House Manhattan y Old Fashioned Well, y nada más', mir.length === 2 && mir.map(x => x.nombre).sort().join('|') === 'House Manhattan|Old Fashioned Well', JSON.stringify(mir.map(x => x.nombre)));
const est = mir.reduce((t, x) => t + x.botellas, 0);
prueba('juntos, unas 7.5 botellas (68 × 2.5 + 28 × 3 oz, de 1 L)', cerca(est, 7.5, 0.15), String(est));
prueba('la de receta vacía se dice así', mir.find(x => x.nombre === 'Old Fashioned Well').vacia === true);
prueba('el open bar no se le cuelga a una botella: se cuenta aparte', PT.openBar(UNCONV) === 164);
prueba('lo que no se parece a ninguna receta suya, no', PT.mirarPrimero(UNCONV, sv, 'Smirnoff Vanilla Vodka').length === 0);
prueba('"HH" y "Well" no cuentan al comparar nombres', PT.seParece('House Manhattan', 'HH House Manhattan') && PT.seParece('Old Fashioned Well', 'HH Old Fashioned') && !PT.seParece('Margarita', 'Manhattan'));

grupo('3 · Sugerir: un paso, lo vendido, y nunca bajo un paso');
const b1 = PT.sugerir(conSin, -7.2, 'paso');
prueba('corto: cada receta vendida +0.25', b1['line:11'] === 1.25 && b1['line:12'] === 1.25 && b1['line:13'] === 1.75, JSON.stringify(b1));
prueba('la que no se vendió no se toca', !('line:17' in b1));
prueba('el pour de la barra no se toca', !Object.keys(b1).some(k => k.startsWith('pour')));
const ef = PT.efecto(conSin, b1, 'Smirnoff Vanilla Vodka');
prueba('el paso mueve unas 1.6 botellas a la semana', cerca(ef, 1.62, 0.05), String(ef));
const b2 = PT.sugerir(rose, 1.6, 'paso');
prueba('de más: la copa baja medio, 6 → 5.5', b2['glass:g-rose'] === 5.5, JSON.stringify(b2));
const b3 = PT.sugerir([{ kind: 'line', id: 9, oz: 0.25, q: 10, botellas: 0.1 }], 2, 'paso');
prueba('nunca por debajo de un paso', Object.keys(b3).length === 0);
const b4 = PT.sugerir(conSin, -7.2, 'conteo');
prueba('"What the count says": casi el doble, en pasos de 0.25', b4['line:11'] === 2 && b4['line:13'] === 3, JSON.stringify(b4));
prueba('mover un paso y volver deja el borrador limpio', (() => {
  const d = { usos: conSin };
  let s = PT.mover(d, { borrador: {} }, 'line:11', 1);
  const subio = s.borrador['line:11'] === 1.25;
  s = PT.mover(d, s, 'line:11', -1);
  return subio && !('line:11' in s.borrador);
})());

grupo('4 · El siguiente conteo: worked, better, same (overpour o merma) y past');
const pr = { gap_before: -7.2, effect: 1.6, started_at: '2026-12-21T15:00:00Z', cycle_id: 'c21' };
prueba('dentro de la regla → worked', PT.veredicto(pr, { difference: -0.3, sold: 8 }) === 'worked');
prueba('más cerca, mismo lado → better', PT.veredicto(pr, { difference: -5.0, sold: 8 }) === 'better');
prueba('no acercó ni la mitad de lo que debía → same', PT.veredicto(pr, { difference: -6.8, sold: 8 }) === 'same');
prueba('peor → same', PT.veredicto(pr, { difference: -8, sold: 8 }) === 'same');
prueba('al otro lado, lejos → past', PT.veredicto(pr, { difference: 4, sold: 8 }) === 'past');
prueba('sin el conteo, nada', PT.veredicto(pr, null) === null);
prueba('"same" sugiere overpour o merma', /overpour or waste/i.test(PT.VEREDICTO.same.txt) && PT.DECISIONES.same[0][0] === 'overpour');
prueba('"worked" pregunta si es la receta o overpour', PT.DECISIONES.worked.map(x => x[0]).join(',') === 'keep,overpour');
const CIC = [
  { id: 'c28', cycle_start: '2026-12-21T05:47:00Z', cycle_end: '2026-12-28T05:30:00Z', status: 'final' },
  { id: 'c21', cycle_start: '2026-12-14T03:56:00Z', cycle_end: '2026-12-21T05:47:00Z', status: 'final' },
  { id: 'c35', cycle_start: '2026-12-28T05:30:00Z', cycle_end: '2027-01-04T05:30:00Z', status: 'final' },
  { id: 'cp', cycle_start: '2027-01-04T05:30:00Z', cycle_end: '2027-01-05T05:30:00Z', status: 'provisional' }
];
prueba('lo juzga el primer ciclo cerrado después de empezarla', (PT.cicloQueJuzga(pr, CIC) || {}).id === 'c28');
prueba('el que la sugirió nunca', (PT.cicloQueJuzga(Object.assign({}, pr, { cycle_id: 'c28' }), CIC) || {}).id === 'c35');
prueba('uno sin cerrar no juzga', PT.cicloQueJuzga({ started_at: '2027-01-04T06:00:00Z' }, CIC) === null);

grupo('5 · La línea de Keeps happening');
const fK = { sold: 3.8, difference: -7.3 };
const lk = PT.linea({ item: 'Kentucky Tavern Bourbon', lado: 'corto' }, fK, kt, mir, []);
prueba('Kentucky: "2 drinks take nothing" y lo usado contra lo que dice el LIVE', lk.tag.tono === 'a' && /2 drinks take nothing/.test(lk.tag.t) && lk.txt === 'used 11.1 · Live says 3.8', JSON.stringify(lk));
const ls = PT.linea({ item: 'Smirnoff Vanilla Vodka', lado: 'corto' }, { sold: 7.2, difference: -7.2 }, PT.juntarUsos(reg, 'Smirnoff Vanilla Vodka').filter(u => u.kind === 'line'), [], []);
prueba('sólo recetas: "Try a pour" y "recipes say"', ls.tag.t === 'Try a pour' && /recipes say 7\.2/.test(ls.txt));
const lr = PT.linea({ item: 'Mirabeau Rose', lado: 'mas' }, { sold: 3.3, difference: 1.6 }, rose, [], []);
prueba('vino de más: "Smaller pour?" y "glasses say"', lr.tag.t === 'Smaller pour?' && /glasses say 3\.3/.test(lr.txt));
const lt = PT.linea({ item: 'Smirnoff Vanilla Vodka', lado: 'corto' }, { sold: 7.2, difference: -7.2 }, sv, [], [{ status: 'trying', started_at: '2026-12-21T15:00:00Z' }]);
prueba('con una prueba abierta: "Trying since Dec 21"', lt.tag.t === 'Trying since Dec 21');
const lo = PT.linea({ item: 'Smirnoff Vanilla Vodka', lado: 'corto' }, { sold: 7.2, difference: -7.2 }, sv, [], [{ status: 'overpour', started_at: '2026-12-21T15:00:00Z' }]);
prueba('si no funcionó: "Overpour or waste?"', lo.tag.t === 'Overpour or waste?' && lo.tag.tono === 'r');

grupo('6 · La pantalla del producto');
window.BarStockGuest = { puede: () => true, nombre: () => 'Axel' };
const baseD = { item: 'Smirnoff Vanilla Vodka', ciclo: { id: 'c21' }, vendido: 7.2, dif: -7.2, usado: 14.4, difs: [-5.2, -3.9, -4.9, -7.2], lado: 'corto',
  usos: conSin, mirar: [], openBar: 284, pruebas: [], sinTabla: false };
const h1 = PT.htmlProducto(baseD, PT.inicial(baseD), { base: { ciclos: CIC, filas: [] } });
prueba('sin nada primero: pasos, el efecto y Try this week', h1.puedeProbar && h1.hayCambio && /data-pt-step="line:11:1"/.test(h1.html) && /1\.6 more bottles/.test(h1.html), '');
prueba('dice que Toast no cambia', /Toast doesn't keep recipes/.test(h1.html));
prueba('el open bar se dice', /284 open-bar packages/.test(h1.html));
prueba('el pour de la barra va sin pasos', /Stoli Vanil[\s\S]*?bar pour/.test(h1.html) && !/data-pt-step="pour/.test(h1.html));
const dK = Object.assign({}, baseD, { item: 'Kentucky Tavern Bourbon', usos: kt, mirar: mir, dif: -7.3, vendido: 3.8, usado: 11.1 });
const h2 = PT.htmlProducto(dK, PT.inicial(dK), { base: { ciclos: CIC, filas: [] }, recetas: true });
prueba('con tragos que no restan: Look here first, sin pasos ni Try', !h2.puedeProbar && /Look here first · 2 drinks/.test(h2.html) && !/data-pt-step/.test(h2.html));
prueba('…y lleva a Recipes en el teléfono', /data-pt-recetas/.test(h2.html));
window.BarStockGuest = { puede: (k) => k !== 'recetas', nombre: () => 'Bar' };
const h3 = PT.htmlProducto(baseD, PT.inicial(baseD), { base: { ciclos: CIC, filas: [] } });
prueba('sin el permiso Recipes: se mira, no se prueba', !h3.puedeProbar && /Only someone who can edit recipes/.test(h3.html));
window.BarStockGuest = { puede: () => true, nombre: () => 'Axel' };
const h4 = PT.htmlProducto(Object.assign({}, baseD, { sinTabla: true }), PT.inicial(baseD), { base: { ciclos: CIC, filas: [] } });
prueba('sin la migración 063: se mira, no se prueba, y se dice', !h4.puedeProbar && /migration 063/.test(h4.html));

// La semana con fechas (Axel, 2026-12-22: "AT THAT WEEK… es confuso").
const r21 = PT.rangoDe(CIC.find(c => c.id === 'c21')), r35 = PT.rangoDe(CIC.find(c => c.id === 'c35'));
prueba('la semana del conteo: Dec 14–20 (los días de negocio, corte 4 AM)', r21 && r21.corto === 'Dec 14–20' && r21.largo === 'from Dec 14 to 20', JSON.stringify(r21));
prueba('entre dos meses: Dec 28–Jan 3', r35 && r35.corto === 'Dec 28–Jan 3' && r35.largo === 'from Dec 28 to Jan 3', JSON.stringify(r35));
const dR = Object.assign({}, baseD, { rango: r21 });
const h5 = PT.htmlProducto(dR, PT.inicial(dR), { base: { ciclos: CIC, filas: [] } });
prueba('la pantalla dice las fechas y ya no "that week"', !/that week/.test(h5.html) && /What uses it · Dec 14–20/.test(h5.html)
  && /used <b>14\.4 bottles<\/b> from Dec 14 to 20\./.test(h5.html) && /284 open-bar packages sold Dec 14–20/.test(h5.html) && /Selling like Dec 14–20, this takes about/.test(h5.html), h5.html.replace(/\s+/g, ' ').slice(0, 400));
const enc = (h) => (h.match(/class="on" data-pt-modo="(\w+)"/g) || []).map(x => x.replace(/.*="(\w+)"$/, '$1'));
prueba('One step encendido con el paso sugerido', enc(h5.html).join() === 'paso', enc(h5.html).join());
const stC = Object.assign({}, PT.inicial(dR, 'conteo'));
prueba('What the count says encendido con lo que dice el conteo', enc(PT.htmlProducto(dR, stC, { base: { ciclos: CIC, filas: [] } }).html).join() === 'conteo');
const stM = PT.mover(dR, PT.inicial(dR), 'line:11', 1);
prueba('movidas las onzas a mano: ningún chip encendido', enc(PT.htmlProducto(dR, stM, { base: { ciclos: CIC, filas: [] } }).html).length === 0);
const stV = PT.mover(dR, stM, 'line:11', -1);
prueba('de vuelta al paso sugerido: One step otra vez', enc(PT.htmlProducto(dR, stV, { base: { ciclos: CIC, filas: [] } }).html).join() === 'paso');

grupo('7 · Lo que escribe');
prueba('sólo toast_recipe_lines, toast_item_links y recipe_tries', !/live_expected\?[^'"]*PATCH|inventory_snapshots|count_corrections|on_hand/.test(SRC)
  && /toast_recipe_lines\?id=eq/.test(SRC) && /toast_item_links\?location_id=eq/.test(SRC) && /'recipe_tries'/.test(SRC));
prueba('lee de vuelta lo guardado', /did not save/.test(SRC));
prueba('deshacer no pisa un cambio hecho a mano después', /Sólo vuelve lo que sigue como lo dejó la prueba/.test(SRC));
const MIG = fs.readFileSync(path.join(RAIZ, 'database/migrations/063_recipe_tries.sql'), 'utf8');
prueba('la migración 063 crea recipe_tries con sus estados', /create table if not exists public\.recipe_tries/.test(MIG) && /'trying', 'kept', 'stepped', 'undone', 'overpour'/.test(MIG));
const MC = fs.readFileSync(path.join(RAIZ, 'src/mobile-counts.js'), 'utf8'), DK = fs.readFileSync(path.join(RAIZ, 'src/desk-counts.js'), 'utf8');
prueba('teléfono y escritorio usan el mismo dibujo', /PT\(\)\.htmlProducto/.test(MC) && /PT\(\)\.htmlProducto/.test(DK));
const CSS = fs.readFileSync(path.join(RAIZ, 'styles/mobile-app.css'), 'utf8');
prueba('Try this week (#mcTry) va en el cristal azul fijo de Done', (CSS.match(/#msSave, #mcTry, #alGo/g) || []).length >= 6);
const IDX = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
prueba('pour-tries carga antes que mobile-counts y desk-counts', IDX.indexOf('src/pour-tries.js') > IDX.indexOf('src/count-report.js')
  && IDX.indexOf('src/pour-tries.js') < IDX.indexOf('src/mobile-counts.js') && IDX.indexOf('src/pour-tries.js') < IDX.indexOf('src/desk-counts.js'));

// ── 8 · Las dos pantallas, de punta a punta (jsdom) ──
const { JSDOM } = require('jsdom');
const esperar = (ms) => new Promise(r => setTimeout(r, ms));
function montarDom(cuerpo, modulos) {
  const dom = new JSDOM('<!doctype html><body ' + cuerpo + '</body>', { url: 'https://x.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.BARSTOCK_CONFIG = { LOCATION_NAME: 'Crown', SUPABASE_URL: 'https://sb.test', SUPABASE_KEY: 'k' };
  w.scrollTo = () => {};
  w.BarStockCountFinish = { MINIMO_PARA_COMPARAR: 300000, comparar: () => '1 min faster' };
  w.BarStockCountSession = { fmtDur: (ms) => Math.round(ms / 60000) + ' min' };
  w.BarStockGuest = { puede: () => true, nombre: () => 'Axel' };
  w.__avisos = [];
  w.BarStockToast = { show: (t) => w.__avisos.push(t) };
  const fin = (d) => new Date(Date.parse(d + 'T02:30:00Z')).toISOString();
  const SES = ['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21'].map((k, i) => ({ id: i + 1, week_key: k, finished_at: fin(['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22'][i]), active_ms: 60 * 60000, items: 180 }));
  const CIC = [['c22', '2026-12-15', '2026-12-22'], ['c15', '2026-12-08', '2026-12-15'], ['c8', '2026-12-01', '2026-12-08']]
    .map(([id, a, b]) => ({ id, cycle_start: fin(a), cycle_end: new Date(Date.parse(fin(b)) + 20000).toISOString(), end_day: b, status: 'final', unconverted: [] }));
  const fila = (cy, so, dif) => ({ cycle_id: cy, item_name: 'Smirnoff Vanilla Vodka', start_count: 10, arrived: 6, sold: so, counted: 16 - so + dif, expected: 16 - so, difference: dif, unit_price: 15, in_toast: true, checked: null });
  const F = [fila('c22', 7.2, -7.2), fila('c15', 5.4, -4.9), fila('c8', 4.8, -3.9)];
  const FO = SES.map(x => ({ week_start: x.week_key, item_name: 'Smirnoff Vanilla Vodka', on_hand_start: 9 }));
  const est = { tries: [], fetches: [] };
  w.BarStockRest = { leerTodo: async (r) => r.startsWith('count_sessions') ? SES.slice().reverse() : r.startsWith('live_expected_cycles') ? CIC
    : r.startsWith('live_expected?') ? F : r.startsWith('inventory_snapshots') ? FO : r.startsWith('recipe_tries') ? est.tries : [] };
  w.BarStockInventoryCloud = { fetchLocationId: async () => 'L1' };
  w.state = { master: [{ item: 'Smirnoff Vanilla Vodka', value: 15, bottleSizeMl: 1000 }] };
  w.BarStockToastRecipes = { cargar: async () => {}, recetas: () => RECETAS };
  const resp = (status, cuerpo) => ({ ok: status < 300, status, json: async () => cuerpo, text: async () => JSON.stringify(cuerpo || '') });
  w.fetch = async (url, op) => {
    est.fetches.push([url, op]);
    const m = (op && op.method) || 'GET';
    if (m === 'POST' && /recipe_tries/.test(url)) {
      const row = Object.assign({ id: 99, started_at: '2026-12-22T15:00:00Z' }, JSON.parse(op.body));
      est.tries = [row]; return resp(201, [row]);
    }
    if (m === 'GET' && /toast_recipe_lines\?id=in/.test(url)) return resp(200, [{ id: 11, oz: 1.25 }, { id: 12, oz: 1.25 }, { id: 13, oz: 1.75 }]);
    return resp(204, null);
  };
  for (const f of ['src/live-diagnostico.js', 'src/toast-usage.js']) w.eval(fs.readFileSync(path.join(RAIZ, f), 'utf8'));
  w.BarStockToastUsage.ventasDesde = async () => ({ ventas: VENTAS, entrada: { enlaces: ENLACES, recetas: RECETAS, tamanos: TAM, pourDe, casaDe: null } });
  for (const f of ['src/count-report.js', 'src/pour-tries.js'].concat(modulos)) w.eval(fs.readFileSync(path.join(RAIZ, f), 'utf8'));
  return { w, D: w.document, est };
}

(async () => {
  grupo('8 · El teléfono: Trend → el producto → Try this week');
  {
    const banda = { titulo: null, atras: null };
    const { w, D, est } = montarDom('class="m-shell"><div id="mBand"><button id="mTime"></button></div><div id="mScreens"></div>', ['src/mobile-counts.js']);
    w.BarStockMobile = { enBanda: (t) => { banda.titulo = t; return true; }, alVolverBanda: (f) => { banda.atras = f; }, alIrse: () => () => {}, sinPestana: () => {}, salirBanda: () => {} };
    const MCo = w.BarStockMobileCounts;
    MCo.abrir(); await esperar(30);
    D.querySelector('[data-cnt="2026-12-21"]').click(); await esperar(30);
    D.querySelector('[data-tab="trend"]').click(); await esperar(60);
    const fila = D.querySelector('[data-pt-prod="Smirnoff Vanilla Vodka"]');
    prueba('Keeps happening: la fila se toca y lleva su línea', !!fila && /Try a pour/.test(fila.textContent) && /used 14\.4 · Live says 7\.2/.test(fila.textContent), fila && fila.textContent.replace(/\s+/g, ' '));
    fila.click(); await esperar(60);
    prueba('abre su pantalla, con el nombre en la banda', banda.titulo === 'Smirnoff Vanilla Vodka' && !!D.querySelector('.m-pt'));
    prueba('nombra la semana con sus fechas', /What uses it · Dec 15–21/.test(D.querySelector('.m-pt').textContent) && !/that week/.test(D.querySelector('.m-pt').textContent));
    const btn = D.getElementById('mcTry');
    prueba('Try this week, listo con el paso sugerido', !!btn && !btn.disabled && /1\.25 oz/.test(D.querySelector('.m-pt').textContent));
    D.querySelector('[data-pt-step="line:11:1"]').click();
    prueba('un paso más en Espresso Martini: 1.5', /1\.5 oz/.test(D.querySelector('[data-pt-step="line:11:1"]').parentNode.textContent));
    D.querySelector('[data-pt-step="line:11:-1"]').click();
    D.getElementById('mcTry').click(); await esperar(80);
    prueba('lo dice al terminar', w.__avisos.some(t => /next count will tell/.test(t)), JSON.stringify(w.__avisos));
    const post = est.fetches.find(([u, o]) => o && o.method === 'POST' && /recipe_tries/.test(u));
    const cuerpo = post ? JSON.parse(post[1].body) : {};
    prueba('apunta la prueba: qué era, qué se puso, el hueco y el efecto', post && cuerpo.item_name === 'Smirnoff Vanilla Vodka' && cuerpo.gap_before === -7.2 && cuerpo.changes.length === 3
      && cuerpo.changes.find(c => c.id === 11).before === 1 && cuerpo.changes.find(c => c.id === 11).after === 1.25 && cuerpo.cycle_id === 'c22', JSON.stringify(cuerpo).slice(0, 300));
    const patches = est.fetches.filter(([u, o]) => o && o.method === 'PATCH' && /toast_recipe_lines\?id=eq\./.test(u));
    prueba('cambia las onzas de las tres recetas', patches.length === 3 && patches.some(([u, o]) => /id=eq\.13/.test(u) && JSON.parse(o.body).oz === 1.75));
    prueba('y las lee de vuelta', est.fetches.some(([u, o]) => (!o || !o.method || o.method === 'GET') && /toast_recipe_lines\?id=in/.test(u)));
    prueba('no toca conteos ni Live vs count', !est.fetches.some(([u]) => /live_expected|inventory_snapshots|count_corrections/.test(u)));
    prueba('ya probando: sin pasos ni botón, con "Trying now"', !D.getElementById('mcTry') && /Trying now/.test(D.querySelector('.m-pt').textContent) && !D.querySelector('[data-pt-step]'));
    banda.atras(); await esperar(60);
    prueba('atrás vuelve a Trend, con la prueba en "Trying now" y su etiqueta', /Trying now · 1/.test(D.body.textContent) && /Trying since/.test(D.querySelector('[data-pt-prod]').textContent));
  }

  grupo('9 · El escritorio: el panel a la derecha');
  {
    const { w, D, est } = montarDom('class="dk"><div class="wrap"></div>', ['src/desk-counts.js']);
    w.BarStockDeskHeader = { registrar: () => {}, refrescar: () => {}, menu: () => {}, campo: () => '<span></span>', boton: () => '<span></span>', vacio: () => '<span></span>' };
    w.BarStockDeskCounts.montar();
    const sec = D.getElementById('countsSection');
    sec.classList.add('bs-active-section'); await esperar(40);
    D.querySelector('#dkCnt [data-cnt="2026-12-21"]').click(); await esperar(80);
    const fila = D.querySelector('#dkCnt [data-pt-prod="Smirnoff Vanilla Vodka"]');
    prueba('Keeps happening: la fila con su línea', !!fila && /Try a pour/.test(fila.textContent));
    fila.click(); await esperar(60);
    const panel = D.querySelector('#dkCnt .pt-panel');
    prueba('abre el panel, con las recetas y Try this week', !!panel && /Espresso Martini/.test(panel.textContent) && !!D.getElementById('dknTry'));
    D.getElementById('dknTry').click(); await esperar(80);
    prueba('prueba igual que el teléfono', est.fetches.some(([u, o]) => o && o.method === 'POST' && /recipe_tries/.test(u)));
    D.querySelector('#dkCnt [data-pt-cerrar]').click(); await esperar(30);
    prueba('se cierra', !D.querySelector('#dkCnt .pt-panel'));
  }

  grupo('10 · El siguiente conteo decide: overpour o merma deshace, sin pisar lo hecho a mano');
  {
    const { w, est } = montarDom('class="dk"><div class="wrap"></div>', []);
    const P2 = w.BarStockPourTries;
    est.tries = [{ id: 99, item_name: 'Smirnoff Vanilla Vodka', status: 'trying', started_at: '2026-12-22T15:00:00Z', cycle_id: 'c22', gap_before: -7.2, effect: 1.6,
      changes: [{ kind: 'line', id: 11, recipe: 'Espresso Martini', before: 1, after: 1.25 }, { kind: 'line', id: 12, recipe: 'Seasonal Espresso Martini', before: 1, after: 1.25 }] }];
    // La 12 la cambió alguien a mano a 1.5 después de la prueba: se queda.
    const ahora = JSON.parse(JSON.stringify(RECETAS));
    ahora[0].lineas[0].oz = 1.25; ahora[1].lineas[0].oz = 1.5;
    w.BarStockToastRecipes.recetas = () => ahora;
    w.fetch = async (url, op) => { est.fetches.push([url, op]);
      if (/toast_recipe_lines\?id=in/.test(url)) return { ok: true, status: 200, json: async () => [{ id: 11, oz: 1 }], text: async () => '' };
      return { ok: true, status: 204, json: async () => null, text: async () => '' }; };
    const base = { ciclos: [{ id: 'c29', cycle_start: '2026-12-22T02:30:00Z', cycle_end: '2026-12-29T02:30:00Z', status: 'final', unconverted: [] },
      { id: 'c22', cycle_start: '2026-12-15T02:30:00Z', cycle_end: '2026-12-22T02:30:00Z', status: 'final', unconverted: [] }],
      filas: [{ cycle_id: 'c29', item_name: 'Smirnoff Vanilla Vodka', sold: 7.5, difference: -6.9 }] };
    await P2.leerPruebas();
    const ab = P2.abiertas(base)[0];
    prueba('lo juzga el conteo del 29: "same" (casi no se acercó)', ab && ab.veredicto === 'same', ab && ab.veredicto);
    await P2.decidir(99, 'overpour', base, {});
    const pl = est.fetches.filter(([u, o]) => o && o.method === 'PATCH' && /toast_recipe_lines\?id=eq\./.test(u));
    prueba('vuelve sólo la que sigue como la dejó la prueba (11 → 1)', pl.length === 1 && /id=eq\.11/.test(pl[0][0]) && JSON.parse(pl[0][1].body).oz === 1, pl.map(x => x[0]).join(' '));
    const pr2 = est.fetches.find(([u, o]) => o && o.method === 'PATCH' && /recipe_tries\?id=eq\.99/.test(u));
    const c2 = pr2 ? JSON.parse(pr2[1].body) : {};
    prueba('y la apunta como overpour o merma, con lo que dijo el conteo', c2.status === 'overpour' && c2.verdict === 'same' && c2.gap_after === -6.9 && c2.judged_cycle_id === 'c29', JSON.stringify(c2));
  }

  console.log(`\n${mal ? mal + ' MAL' : 'todo bien'}   ·   ${ok + mal} comprobaciones`);
  process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
