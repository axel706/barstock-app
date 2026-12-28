#!/usr/bin/env node
/*
 * ── El PDF de todas las pruebas de pour (src/pour-tests-pdf.js) ───────
 *
 * Axel, 2026-12-28: un PDF con todas las pruebas, "incluso las que no
 * tienen resultado aún": la receta original, con cuánto se estaba corto,
 * a qué se cambió, el resultado y las fechas. Lo que se protege:
 *
 *   1. El papel dice lo MISMO que la tarjeta de Counts: el resultado de
 *      una prueba abierta sale de cicloQueJuzga y veredicto (en la base
 *      está vacío), y el de una decidida, de lo guardado.
 *   2. Las fechas, en hora de Nueva York (los ciclos cierran de madrugada
 *      en UTC).
 *   3. Entran todas: abiertas, decididas y deshechas antes del conteo.
 *   4. Un producto no se parte entre hojas, nada se sale de la página y
 *      nada va con letras que la del PDF no dibuja.
 *   5. Está en los dos menús de Export, y sin pruebas no sale.
 *   6. Sólo lee.
 *
 *   node tools/test-pour-tests-pdf.js
 */
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

global.window = global;
window.state = { master: [] };
window.BARSTOCK_CONFIG = { LOCATION_NAME: 'The Crown Tavern' };
for (const f of ['src/live-diagnostico.js', 'src/toast-usage.js', 'src/pour-tries.js', 'src/pdf-cabecera.js', 'src/count-export.js', 'src/pour-tests-pdf.js']) new Function(leer(f))();
const X = window.BarStockPourTestsPdf, PT = window.BarStockPourTries;

new Function(leer('src/toast-recipes.js'))();

// ── Crown, Dec 28: los ciclos, las diferencias y las cinco pruebas ──
const C21 = 'c21', C28 = 'c28', C04 = 'c04';
const CICLOS = [
  { id: C28, cycle_start: '2026-12-21T05:47:51.057Z', cycle_end: '2026-12-28T05:33:24.094Z', status: 'final' },
  { id: C21, cycle_start: '2026-12-14T03:56:41.744Z', cycle_end: '2026-12-21T05:47:45.337Z', status: 'final' }
];
const fila = (c, item, sold, difference) => ({ cycle_id: c, item_name: item, sold, difference });
const FILAS = [fila(C28, 'Smirnoff Vanilla Vodka', 11.1, -0.28), fila(C28, 'Triage Vanilla Vodka', 13.4, 6.107),
  fila(C28, 'Pedro Morales White Tequila', 3, -2.5), fila(C28, 'Bombay Saphire Gin', 1.5, -1.5), fila(C28, "Hendrick's Gin", 2.7, -1.1)];
const BASE = { ciclos: CICLOS, filas: FILAS };
const l = (id, producto, oz) => ({ id, producto, etiqueta: producto, oz });
const RECETAS = [
  { id: 17, titulo: 'Espresso Martini', lineas: [l(34, 'Smirnoff Vanilla Vodka', 2), l(35, 'KAMORA COFFEE LIQUEUR', 1), Object.assign(l(36, 'Bailey’s Irish Cream', .75), { soloCon: 'Creamy' })] },
  { id: 15, titulo: "S'mores Martini", lineas: [l(28, 'Smirnoff Vanilla Vodka', 2), l(29, 'Mozart Chocolate Cream Liqueur', 1.5), l(30, 'Bailey’s Irish Cream', 1)] },
  { id: 16, titulo: 'Seasonal Espresso Martini', lineas: [l(31, 'Smirnoff Vanilla Vodka', 2), l(32, 'KAMORA COFFEE LIQUEUR', 1), l(33, 'Bailey’s Irish Cream', .75)] },
  { id: 32, titulo: 'HH Espresso Martini', lineas: [l(57, 'Triage Vanilla Vodka', 2), l(58, 'KAMORA COFFEE LIQUEUR', 1), l(59, 'Bailey’s Irish Cream', .75)] },
  { id: 6, titulo: 'Seasonal Martini', lineas: [l(177, 'Triage Vanilla Vodka', 2), l(178, 'Mozart White Chocolate Cream Liqueur', 1), l(179, 'KAMORA COFFEE LIQUEUR', 1)] },
  { id: 11, titulo: 'Mustique Margarita', lineas: [l(22, 'Pedro Morales White Tequila', 2.25), l(23, 'Phillips Triple Sec', .5)] },
  { id: 22, titulo: 'Margarita', lineas: [l(152, 'Phillips Triple Sec', 1), l(153, 'Pedro Morales White Tequila', 2.25)] },
  { id: 25, titulo: 'LIT - House', lineas: [l(181, 'Triage Vodka', .75), l(182, 'Calypso Silver Rum', .75), l(183, 'Pedro Morales White Tequila', 1), l(184, 'Mr Boston English Market Gin', .75), l(185, 'Phillips Triple Sec', .75)] },
  { id: 5, titulo: 'Rosemary Negroni', lineas: [l(12, 'Bombay Saphire Gin', 1.25), l(13, 'Cinzano Sweet Vermouth', .75), l(14, 'Campari', .75)] },
  { id: 1, titulo: 'Thai Basil Gimlet', lineas: [l(1, "Hendrick's Gin", 2.25), l(2, 'St  Elder  Natural  Elderflower  Liqueur', 1)] }
];
const ch = (id, recipe, before, after) => ({ kind: 'line', id, recipe, before, after });
const t = (id, item_name, cycle_id, gap_before, effect, started_at, changes, o) => Object.assign({ id, item_name, cycle_id, gap_before, effect, started_at, changes, status: 'trying', parent_id: null, verdict: null, judged_cycle_id: null, gap_after: null }, o || {});
const PRUEBAS = [
  t(5, "Hendrick's Gin", C28, -1.1, 1.06, '2026-12-28T16:54:07.623Z', [ch(1, 'Thai Basil Gimlet', 1.5, 2.25)]),
  t(4, 'Bombay Saphire Gin', C28, -1.5, .53, '2026-12-28T16:52:53.254Z', [ch(12, 'Rosemary Negroni', .75, 1.25)]),
  t(3, 'Pedro Morales White Tequila', C28, -2.5, .98, '2026-12-28T16:50:11.775Z', [ch(22, 'Mustique Margarita', 1.5, 2.25), ch(153, 'Margarita', 2, 2.25), ch(183, 'LIT - House', .75, 1)]),
  t(2, 'Smirnoff Vanilla Vodka', C21, -7.2, 5.86, '2026-12-22T00:44:40.928Z', [ch(34, 'Espresso Martini', 1, 2), ch(28, "S'mores Martini", 1.5, 2), ch(31, 'Seasonal Espresso Martini', 1, 2)]),
  t(1, 'Triage Vanilla Vodka', C21, -4.9, 4.73, '2026-12-22T00:41:28.186Z', [ch(57, 'HH Espresso Martini', 1, 2), ch(177, 'Seasonal Martini', 1.5, 2)])
];
const armar = (ps, base, rec) => X.agrupar(ps.map(p => X.leerPrueba(p, base || BASE, rec || RECETAS)));

// ── Un jsPDF de mentira: apunta cada cosa con su hoja ────────────────
function falso() {
  const d = { ops: [], hoja: 1, hojas: 1, tam: 10, est: 'normal', internal: { pageSize: { getWidth: () => 612, getHeight: () => 792 } } };
  const op = (k, o) => d.ops.push(Object.assign({ k, hoja: d.hoja }, o));
  for (const m of ['setTextColor', 'setFillColor', 'setDrawColor', 'setLineWidth', 'line', 'triangle']) d[m] = () => {};
  d.setFont = (f, e) => { d.est = e; }; d.setFontSize = (s) => { d.tam = s; };
  d.raya = []; d.setLineDashPattern = (a) => { d.raya = a; };
  d.getTextWidth = (s) => String(s).length * d.tam * (d.est === 'bold' ? .56 : .5);
  d.text = (s, x, y, o) => { const w = d.getTextWidth(s), al = (o && o.align) || 'left'; op('t', { s, y, x: al === 'right' ? x - w : al === 'center' ? x - w / 2 : x, w, tam: d.tam }); };
  d.rect = (x, y, w, h) => op('r', { x, y, w, h }); d.circle = () => {};
  d.roundedRect = (x, y, w, h, a, b, m) => op(m === 'S' ? 'orilla' : 'r', { x, y, w, h, punteada: m === 'S' && d.raya.length > 0 });
  d.addPage = () => { d.hojas++; d.hoja = d.hojas; }; d.setPage = (n) => { d.hoja = n; }; d.getNumberOfPages = () => d.hojas;
  d.output = () => ({ type: 'application/pdf' });
  return d;
}
let ult = null;
const HOY = '2026-12-28T17:40:00Z';
const pinta = (g) => { window.jspdf = { jsPDF: function () { ult = falso(); return ult; } }; const r = X.pdf(g, HOY); return { r, d: ult, dice: (s) => ult.ops.some(o => o.k === 't' && o.s === s), t: ult.ops.filter(o => o.k === 't') }; };

(async () => {
  grupo('1 · El mismo resultado que la tarjeta, aunque en la base esté vacío');
  const G = armar(PRUEBAS);
  const de = (n) => G.find(g => g.item === n).pruebas[0];
  const S = de('Smirnoff Vanilla Vodka'), T = de('Triage Vanilla Vodka'), P = de('Pedro Morales White Tequila');
  prueba('Smirnoff Vanilla: worked, short 7.2 → short 0.3', S.res === 'worked' && S.antes.dif === -7.2 && Math.abs(S.despues.dif + .28) < 1e-9);
  prueba('Triage Vanilla: past, short 4.9 → over 6.1', T.res === 'past' && T.antes.dif === -4.9 && T.despues.dif === 6.107);
  prueba('y es lo que dice pour-tries', PT.veredicto(PRUEBAS[3], FILAS[0]) === S.res && PT.veredicto(PRUEBAS[4], FILAS[1]) === T.res);
  prueba('las de hoy no se juzgan con el conteo que las sugirió', ['Pedro Morales White Tequila', 'Bombay Saphire Gin', "Hendrick's Gin"].every(n => de(n).res === null && de(n).despues === null));
  prueba('con resultado y sin decidir, lo dice', S.decision === 'Not decided yet' && P.decision === '');

  grupo('2 · Las fechas, en Nueva York');
  prueba('el conteo que la mostró: Mon Dec 21, la semana Dec 14–20', S.antes.fecha === 'Mon Dec 21' && S.antes.semana === 'Dec 14–20', S.antes.fecha + ' ' + S.antes.semana);
  prueba('el que la juzgó: Mon Dec 28, la semana Dec 21–27', S.despues.fecha === 'Mon Dec 28' && S.despues.semana === 'Dec 21–27');
  prueba('empezada Mon Dec 21, 7:44 PM (en UTC ya era 22)', /^Mon Dec 21, 7:44\sPM$/.test(S.inicio), S.inicio);

  grupo('3 · Las onzas y el resto de la receta');
  prueba('la original y la de prueba, de la prueba y no de la receta de hoy', JSON.stringify(P.cambios.map(c => [c.receta, c.antes, c.despues])) === JSON.stringify([['Mustique Margarita', 1.5, 2.25], ['Margarita', 2, 2.25], ['LIT - House', .75, 1]]));
  prueba('los demás ingredientes, sin la botella que se prueba', JSON.stringify(P.cambios[2].resto) === JSON.stringify(['Triage Vodka 0.75 oz', 'Calypso Silver Rum 0.75 oz', 'Mr Boston English Market Gin 0.75 oz', 'Phillips Triple Sec 0.75 oz']), JSON.stringify(P.cambios[2].resto));
  prueba('los nombres en mayúsculas o con espacios de más, legibles', S.cambios[0].resto[0] === 'Kamora Coffee Liqueur 1 oz' && de("Hendrick's Gin").cambios[0].resto[0] === 'St Elder Natural Elderflower Liqueur 1 oz');
  prueba('un ingrediente que va según lo que pidan lo dice', S.cambios[0].resto[1] === 'Bailey’s Irish Cream 0.75 oz (only with Creamy)', S.cambios[0].resto[1]);
  const borrada = X.leerPrueba(PRUEBAS[0], BASE, []);
  prueba('una receta que ya no existe: la prueba sale igual, sin el resto', borrada.cambios[0].receta === 'Thai Basil Gimlet' && borrada.cambios[0].resto.length === 0);

  grupo('4 · Entran todas, en su orden');
  prueba('primero las que tienen resultado; las que esperan, la más vieja antes', G.map(g => g.item).join('|') === "Smirnoff Vanilla Vodka|Triage Vanilla Vodka|Pedro Morales White Tequila|Bombay Saphire Gin|Hendrick's Gin", G.map(g => g.item).join('|'));
  const c04 = { id: C04, cycle_start: CICLOS[0].cycle_end, cycle_end: '2027-01-04T05:30:00Z', status: 'final' };
  const base2 = { ciclos: [c04].concat(CICLOS), filas: FILAS.concat([fila(C04, 'Triage Vanilla Vodka', 9, .2)]) };
  const varias = [
    t(9, 'Triage Vanilla Vodka', C28, 6.1, -4, '2026-12-28T18:10:00Z', [ch(57, 'HH Espresso Martini', 2, 1.5)], { parent_id: 1 }),
    t(1, 'Triage Vanilla Vodka', C21, -4.9, 4.73, '2026-12-22T00:41:28Z', PRUEBAS[4].changes, { status: 'kept', verdict: 'past', judged_cycle_id: C28, gap_after: 6.11 }),
    t(8, 'Aperol', C21, -2, 1, '2026-12-22T01:00:00Z', [ch(900, 'Spritz', 2, 2.25)], { status: 'undone' }),
    t(7, 'Campari', C21, -2, 2, '2026-12-22T01:00:00Z', [ch(901, 'Negroni', 1, 1.25)], { status: 'overpour', verdict: 'same', judged_cycle_id: C28, gap_after: -1.9 }),
    t(6, 'Mirabeau Rose', C21, 1.6, -1, '2026-12-22T01:00:00Z', [{ kind: 'glass', id: 'g', recipe: 'Rose - Mirabeau', before: 6, after: 5.5 }], { status: 'stepped', verdict: 'better', judged_cycle_id: C28, gap_after: 1 })];
  const V = armar(varias, base2);
  const tri = V.find(g => g.item === 'Triage Vanilla Vodka').pruebas;
  prueba('dos pruebas de un producto, juntas y la más nueva primero', tri.length === 2 && tri[0].id === 9 && tri[0].res === 'worked' && tri[1].res === 'past');
  prueba('la decidida usa lo GUARDADO al decidir', tri[1].despues.dif === 6.11 && tri[1].decision === 'Kept');
  const ape = V.find(g => g.item === 'Aperol').pruebas[0];
  prueba('deshecha antes del conteo: ni resultado ni "waiting"', ape.cortada === true && ape.res === null && ape.decision === 'Went back');
  prueba('overpour y el paso siguiente dicen qué se decidió', V.find(g => g.item === 'Campari').pruebas[0].decision === 'Overpour or waste' && V.find(g => g.item === 'Mirabeau Rose').pruebas[0].decision === 'Took a next step');

  grupo('5 · El PDF');
  const A = pinta(G);
  prueba('nombre con la locación y el día', A.r.nombre === 'pour-tests_the-crown-tavern_2026-12-28.pdf', A.r.nombre);
  prueba('la cabecera de los demás PDF', A.dice('BarStock') && A.dice('POUR TESTS') && A.dice('THE CROWN TAVERN') && A.dice('Mon Dec 28, 2026'));
  prueba('la cuenta de arriba', A.dice('1 worked') && A.dice('1 went past') && A.dice('3 waiting'));
  prueba('las cifras y las onzas', ['7.2', '0.3', '4.9', '6.1', '2.5', '1.5', '1.1', '0.75 oz', '2.25 oz'].every(A.dice) && A.dice('bottles short') && A.dice('bottles over'));
  prueba('las tres sin resultado lo dicen', A.t.filter(o => o.s === 'No result yet').length === 3 && A.t.filter(o => o.s === 'not yet').length === 3);
  prueba('y su bloque va punteado; el de las demás, no', A.d.ops.filter(o => o.k === 'orilla').map(o => o.punteada).join() === 'false,false,true,true,true');
  prueba('el pie dice que los demás ingredientes son los de hoy', A.t.some(o => /Other ingredients as they are today/.test(o.s)) && A.dice('Page 1 of ' + A.r.paginas));
  const B = pinta(V);
  prueba('varias pruebas: la barra dice cuántas', B.dice('2 tests, newest first'));
  prueba('una copa y una deshecha, con sus palabras', B.dice('by the glass') && B.dice('Undone') && B.dice('1 undone') && B.dice('not reached'));
  prueba('la fecha y la semana de un conteo de otro año', B.dice('Mon Jan 4') && B.dice('week of Dec 28-Jan 3'));
  // Una lista larga, con nombres largos.
  const muchos = [];
  for (let i = 0; i < 24; i++) muchos.push(t(100 + i, 'Browne Family Vineyards Pinot Noir Heritage Willamette Valley Reserve 2015 number ' + i, i % 2 ? C21 : C28, -12.4, 3, '2026-12-2' + (i % 2 ? 2 : 8) + 'T18:00:00Z',
    Array.from({ length: 1 + i % 5 }, (_, k) => ch(183, 'A Cocktail With A Very Long Name That Does Not Fit ' + k, .75, 1.25))));
  for (let i = 0; i < 9; i++) muchos.push(t(200 + i, "Tito's Vodka", C21, -3, 2, '2026-12-22T1' + i + ':00:00Z', PRUEBAS[2].changes, { status: 'kept', verdict: 'better', judged_cycle_id: C28, gap_after: -1 }));
  const L = pinta(armar(muchos));
  const texto = L.t;
  prueba('una lista larga ocupa varias hojas y salen todas', L.r.paginas > 5 && texto.filter(o => o.s === 'The change').length === 33, L.r.paginas + ' hojas');
  for (const [n, q] of [['las 5', A], ['varias', B], ['larga', L]]) {
    const fuera = q.d.ops.filter(o => (o.k === 'orilla' ? o.y + o.h > 792 - 40 : o.k === 't' && (o.x < 39 || o.x + o.w > 573 || o.y > 775)));
    prueba(n + ': nada se sale de la hoja', !fuera.length, JSON.stringify(fuera[0]));
    const orillas = q.d.ops.filter(o => o.k === 'orilla');
    prueba(n + ': los bloques no se montan', orillas.every((o, i) => !i || orillas[i - 1].hoja !== o.hoja || o.y >= orillas[i - 1].y + orillas[i - 1].h));
    prueba(n + ': sólo letras que el PDF dibuja', q.t.every(o => /^[\x20-\xff›‹•€]*$/.test(o.s)), (q.t.find(o => !/^[\x20-\xff›‹•€]*$/.test(o.s)) || {}).s);
  }
  prueba('un nombre largo se corta, no se monta en las onzas', texto.some(o => /^A Cocktail.*\.\.\.$/.test(o.s)) && texto.some(o => /^Browne.*\.\.\.$/.test(o.s)));
  prueba('sólo el producto con más pruebas que una hoja sigue en otra, con su nombre', texto.some(o => /Tito's Vodka, continued/.test(o.s)) && !texto.some(o => /Browne.*continued/.test(o.s)));
  // Un producto que cabe en una hoja no se parte: su barra y sus pruebas, en la misma.
  const tres = pinta(armar(PRUEBAS.concat([0, 1, 2].map(i => t(50 + i, 'Zeta', C21, -3, 2, '2026-12-22T1' + i + ':00:00Z', PRUEBAS[2].changes)))));
  const hz = tres.t.filter(o => o.s === 'Zeta').map(o => o.hoja), hCam = tres.t.filter(o => o.hoja === hz[0] && o.s === 'The change').length;
  prueba('un producto que cabe en una hoja no se parte', hz.length === 1 && hCam >= 3 && !tres.t.some(o => /continued/.test(o.s)));
  // Una sola prueba con más recetas de las que caben en una hoja.
  const cuarenta = pinta(armar([t(70, 'Tito', C21, -9, 5, '2026-12-22T10:00:00Z', Array.from({ length: 40 }, (_, k) => ch(183, 'Drink ' + k, 1, 1.25)))].concat(PRUEBAS)));
  prueba('una prueba con 40 recetas: salen las 40, en trozos, sin salirse', Array.from({ length: 40 }, (_, k) => cuarenta.dice('Drink ' + k)).every(Boolean)
    && cuarenta.dice('The change, continued') && !cuarenta.d.ops.some(o => o.k === 'orilla' && o.y + o.h > 752));
  prueba('y la cuenta de arriba la cuenta una vez', cuarenta.dice('4 waiting') && !cuarenta.dice('2 tests, newest first'));
  let e = '';
  try { X.pdf([], HOY); } catch (x) { e = x.message; }
  prueba('sin pruebas lo dice, no saca una hoja vacía', /no pour tests/i.test(e), e);
  delete window.jspdf; e = '';
  try { X.pdf(G, HOY); } catch (x) { e = x.message; }
  prueba('sin la librería lo dice', /PDF library did not load/.test(e), e);

  grupo('6 · Leer y entregar');
  let leidas = 0, sinTabla = false, estado = 'listo', cargas = 0;
  window.BarStockPourTries = Object.assign({}, PT, { leerPruebas: async () => { leidas++; return sinTabla ? [] : PRUEBAS; }, sinTabla: () => sinTabla, pruebas: () => PRUEBAS });
  window.BarStockCountReport = { lista: async () => BASE };
  window.BarStockToastRecipes = { condicion: window.BarStockToastRecipes.condicion, datos: () => ({ estado }), recetas: () => RECETAS, cargar: async () => { cargas++; } };
  const libs = []; window.BarStockLibs = { preparar: (n) => libs.push('preparar ' + n), cargar: async (n) => { libs.push('cargar ' + n); } };
  let dado = null; window.BarStockCountExport = Object.assign({}, window.BarStockCountExport, { entregar: async (a) => { dado = a; return 'descargado'; } });
  window.jspdf = { jsPDF: function () { ult = falso(); return ult; } };
  await X.preparar(BASE);
  prueba('al abrir el menú ya se piden la librería y los datos', libs[0] === 'preparar pdf' && leidas === 1);
  await X.exportar(BASE);
  prueba('al tocar no se vuelve a leer (el toque sigue fresco) y se entrega un PDF', leidas === 1 && dado && dado.length === 1 && /\.pdf$/.test(dado[0].nombre));
  prueba('las recetas ya leídas no se vuelven a pedir', cargas === 0);
  estado = 'error'; e = '';
  try { await X.leer(BASE); } catch (x) { e = x.message; }
  prueba('sin las recetas no sale un PDF a medias: lo dice', /Could not read the recipes/.test(e) && cargas === 1, e);
  estado = 'listo'; sinTabla = true; e = '';
  try { await X.leer(BASE); } catch (x) { e = x.message; }
  prueba('sin poder leer las pruebas, lo dice', /Could not read the pour tests/.test(e), e);
  prueba('el renglón del menú', X.cuantas() === 5 && X.opcion(5).label === 'Pour tests · all 5' && X.opcion(1).label === 'Pour tests');

  grupo('7 · En los dos menús, y sólo lee');
  const D = leer('src/desk-counts.js'), M = leer('src/mobile-counts.js'), I = leer('index.html');
  prueba('escritorio: sin pruebas no sale, y va con su título aparte', /n = TP\(\) \? TP\(\)\.cuantas\(\) : 0/.test(D) && /const pruebas = n \? \[\{ h: TP\(\)\.TITULO \}/.test(D));
  prueba('teléfono: lo mismo, en la hoja de Export', /tp \? `<div class="m-sheet-t">/.test(M) && /data-exp="pruebas"/.test(M));
  prueba('los dos preparan al abrir, antes de elegir', /if \(n\) TP\(\)\.preparar\(base\)/.test(D) && /if \(n\) TP\(\)\.preparar\(base\)/.test(M));
  const en = (f) => I.indexOf(f);
  prueba('en el index, después de lo que usa y antes de quien lo abre', en('src/pour-tests-pdf.js') > Math.max(en('src/pour-tries.js'), en('src/pdf-cabecera.js'), en('src/count-export.js')) && en('src/pour-tests-pdf.js') < Math.min(en('src/mobile-counts.js'), en('src/desk-counts.js')));
  prueba('sólo lee', !/fetch\(|method:|ponerOz|probar\(|decidir\(/.test(leer('src/pour-tests-pdf.js')));

  console.log('\n' + ok + ' ok, ' + mal + ' mal');
  process.exit(mal ? 1 : 0);
})();
