#!/usr/bin/env node
/*
 * ── Counts en el teléfono (mobile-counts.js; Axel 2026-11-29, lámina B) ──
 *
 * Lo que no puede volver a pasar:
 *
 *   1. El botón de la banda que era Time Machine abre Counts: la lista de
 *      conteos y, al tocar uno, su reporte, con las cuentas de
 *      count-report.js (las del escritorio, no otras).
 *   2. El reporte va en CUATRO pestañas bajo el resumen: una a la vez,
 *      para que no sea una lista sin fin.
 *   3. Cada producto es una tarjeta: la verificación en la MISMA tarjeta,
 *      y el porqué bajo él.
 *   4. Las pestañas, del cristal de las demás: la MISMA regla de #mhTabs.
 *   5. El atrás de la banda vuelve del reporte a la lista y de la lista
 *      fuera. Sólo lee.
 *
 *   node tools/test-counts-telefono.js
 */
const { JSDOM } = require('jsdom');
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
const esperar = (ms) => new Promise(r => setTimeout(r, ms || 0));

const CSS = leer('styles/mobile-app.css');
const INDEX = leer('index.html');
const MC = fs.existsSync(path.join(RAIZ, 'src/mobile-counts.js')) ? leer('src/mobile-counts.js') : '';

(async () => {
  grupo('1. Time Machine pasa a ser Counts');
  prueba('mobile-counts.js existe', !!MC);
  prueba('y Time Machine (la hoja) ya no se carga', !/src\/mobile-time-machine\.js/.test(INDEX));
  const i = (f) => INDEX.indexOf(f);
  prueba('después de count-report (sus cuentas)', i('src/count-report.js') > 0 && i('src/count-report.js') < i('src/mobile-counts.js'));
  prueba('el botón de la banda la abre', /BarStockMobileCounts\.alternar\(\)/.test(leer('src/mobile-shell.js')));

  const dom = new JSDOM('<!doctype html><body class="m-shell"><div id="mBand"><button id="mTime"></button></div><div id="mScreens"></div></body>', { url: 'https://x.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, D = w.document;
  w.BARSTOCK_CONFIG = { LOCATION_NAME: 'Crown' };
  w.BarStockCountFinish = { MINIMO_PARA_COMPARAR: 300000, comparar: (a, b) => (a < b ? Math.round((b - a) / 60000) + ' min faster' : Math.round((a - b) / 60000) + ' min slower') };
  w.BarStockCountSession = { fmtDur: (ms) => Math.round(ms / 60000) + ' min' };
  const banda = { titulo: null, sub: null, atras: null, sinPestana: null, salio: 0 };
  w.BarStockMobile = {
    enBanda: (t, s) => { banda.titulo = t; banda.sub = s; return true; }, alVolverBanda: (f) => { banda.atras = f; },
    alIrse: () => () => {}, sinPestana: (v) => { banda.sinPestana = v; }, salirBanda: () => { banda.salio++; }
  };
  const fin = (d) => new Date(Date.parse(d + 'T02:30:00Z')).toISOString();
  const SES = [{ id: 1, week_key: '2026-11-16', finished_at: fin('2026-11-17'), active_ms: 78 * 60000, items: 188 },
    { id: 2, week_key: '2026-11-23', finished_at: fin('2026-11-24'), active_ms: 72 * 60000, items: 190 }];
  const CIC = [{ id: 'c1', cycle_start: fin('2026-11-17'), cycle_end: fin('2026-11-24'), end_day: '2026-11-23', status: 'final',
    unconverted: [{ nombre: 'Margarita', motivo: 'Recipe missing', unidades: 31 }] }];
  const F = [{ cycle_id: 'c1', item_name: "Tito's", start_count: 8, arrived: 12, sold: 9.4, counted: 8, expected: 10.6, difference: -2.6, unit_price: 24, in_toast: true,
    checked: { n: 9, at: '2026-11-20T18:00:00Z', by: 'Mia' } },
  { cycle_id: 'c1', item_name: 'Aperol', start_count: 3, arrived: 6, sold: 4.1, counted: 4.9, expected: 4.9, difference: 0, unit_price: 20, in_toast: true, checked: null },
  { cycle_id: 'c1', item_name: 'Pedro Morales', start_count: 5, arrived: 0, sold: 2.1, counted: 0, expected: 2.9, difference: -2.9, unit_price: 14, in_toast: true, checked: null }];
  const FO = [["Tito's", 8, 8], ['Aperol', 3, 4.9], ['Pedro Morales', 5, 0]].flatMap(([n, a, b]) => [{ week_start: '2026-11-16', item_name: n, on_hand_start: a }, { week_start: '2026-11-23', item_name: n, on_hand_start: b }]);
  const rutas = [];
  w.BarStockRest = { leerTodo: async (r) => { rutas.push(r); return r.startsWith('count_sessions') ? SES.slice().reverse() : r.startsWith('live_expected_cycles') ? CIC : r.startsWith('live_expected?') ? F : r.startsWith('inventory_snapshots') ? FO : []; } };
  w.BarStockInventoryCloud = { fetchLocationId: async () => 'L1' };
  w.state = { master: [{ item: "Tito's", value: 24 }, { item: 'Aperol', value: 20 }, { item: 'Pedro Morales', value: 14 }] };
  const fetches = [];
  w.fetch = (...a) => { fetches.push(a); return Promise.resolve({ ok: true, text: async () => '[]' }); };
  for (const f of ['src/live-diagnostico.js', 'src/count-report.js', 'src/mobile-counts.js']) w.eval(leer(f));
  const MCo = w.BarStockMobileCounts;

  grupo('2. La lista');
  MCo.abrir();
  await esperar(30);
  const el = D.querySelector('#mScreens > .m-conteos');
  prueba('una pantalla encima, en #mScreens', !!el);
  prueba('"Counts" en la banda, y ninguna pestaña encendida', banda.titulo === 'Counts' && banda.sinPestana === true);
  prueba('el botón de la banda, encendido', D.getElementById('mTime').classList.contains('m-tm-on'));
  const filas = [...el.querySelectorAll('[data-cnt]')];
  prueba('un conteo por semana, el más nuevo primero', filas.length === 2 && filas[0].dataset.cnt === '2026-11-23');
  prueba('con sus botellas, su tiempo y su Live vs count', /12\.9 bottles/.test(filas[0].textContent) && /72 min/.test(filas[0].textContent) && /\$/.test(filas[0].textContent), filas[0].textContent.replace(/\s+/g, ' '));

  grupo('3. El reporte, en cuatro pestañas');
  filas[0].click();
  await esperar(30);
  const tabs = [...el.querySelectorAll('#mcTabs [data-tab]')];
  prueba('cuatro pestañas: Products, Check, Short & more, Trend', tabs.map(t => t.textContent.replace(/\d+$/, '')).join('|') === 'Products|Check|Short & more|Trend', tabs.map(t => t.textContent).join('|'));
  prueba('el resumen arriba, con la frase de count-report (la del escritorio)', !!el.querySelector('.m-cnt-car') && /look like counting mistakes|short/.test(el.querySelector('.m-cnt-p').textContent));
  prueba('la banda dice el conteo', /Nov 23/.test(banda.titulo || ''), banda.titulo);
  const tito = [...el.querySelectorAll('.m-cnt-pr')].find(e => /Tito/.test(e.textContent));
  prueba('Products: cada producto, una tarjeta', el.querySelectorAll('.m-cnt-pr').length === 3);
  prueba('la semana en una línea con el dinero', /had 8 · \+12 · −9\.4 → 10\.6 · counted 8/.test(tito.textContent) && /−\$62/.test(tito.textContent), tito.textContent.replace(/\s+/g, ' '));
  prueba('la verificación en la MISMA tarjeta', !!tito.querySelector('.m-cnt-ck') && /Mia/.test(tito.querySelector('.m-cnt-ck').textContent));
  prueba('y el porqué debajo', !!tito.querySelector('.m-cnt-wy'));
  el.querySelector('[data-tab="check"]').click();
  prueba('Check: sólo lo que parece un error al contar', el.querySelectorAll('.m-cnt-pr').length === 1 && /Pedro/.test(el.querySelector('.m-cnt-pr').textContent));
  el.querySelector('[data-tab="trend"]').click();
  prueba('Trend: a dónde se fue el dinero, con el conteo entero', !!el.querySelector('.m-cnt-cas') && /The whole count/.test(el.textContent));
  prueba('y los tragos sin receta con su nombre', /Margarita · 31/.test(el.textContent));

  grupo('4. Volver, el cristal y sólo leer');
  banda.atras();
  prueba('el atrás del reporte vuelve a la lista', !!el.querySelector('[data-cnt]'));
  banda.atras();
  prueba('el de la lista cierra', !D.querySelector('.m-conteos') && banda.salio > 0 && banda.sinPestana === false);
  prueba('las pestañas, en la MISMA regla del cristal de #mhTabs', /:is\(#mhTabs, #mcTabs, (#mtTabs, )?(#mvTabs, )?#moBase, \.m-ts-seg\),[^{]{0,200}\{\s*-webkit-backdrop-filter: blur\(10px\)/.test(CSS) && /:is\(#mhTabs, #mcTabs, (#mtTabs, )?(#mvTabs, )?#moBase\) button\.on/.test(CSS));
  prueba('lo de debajo se esconde (la regla de :has, junto a Running out)', /body:has\(#mScreens > :is\(\.m-ro, \.m-conteos(, \.m-trip)?(, \.m-tsc)?(, \.m-alta)?(, \.m-lhoy)?\)\) #mScreens > \.m-screen/.test(CSS));
  prueba('el filtro, a 16 px en el dedo (iOS no hace zoom)', /\.m-cnt-q #mcQ \{ font-size: max\(16px/.test(CSS));
  // Axel, 2026-11-29, en el iPhone: el "1 match" de Do we have salía
  // encima del texto de la barra. `.m-cnt` era la clase de ese contador
  // (mobile-search, desk-search) y la pantalla de Counts la reusó con
  // `position: fixed`: un nombre de clase, dos cosas.
  const reglasCnt = CSS.replace(/\/\*[\s\S]*?\*\//g, '').match(/(^|[\s,{}])\.m-cnt(?![-\w])[^{]*\{[^}]*\}/g) || [];
  prueba('.m-cnt es SÓLO el contador de resultados: ninguna regla de la pantalla de Counts lo toca', reglasCnt.length === 1 && !/position/.test(reglasCnt[0]), reglasCnt.join(' ¦ ').slice(0, 300));
  prueba('la pantalla de Counts tiene su propia clase', /class(Name)? = 'm-conteos'/.test(MC) || /className = 'm-conteos'/.test(MC));
  prueba('sólo lee', fetches.length === 0);

  // Axel, 2026-12-03, lámina "Money · when it's off", A.
  grupo('5. Sin el permiso "Money": botellas');
  w.BarStockGuest = { puede: (k) => k !== 'ver_dinero' };
  MCo.abrir();
  await esperar(30);
  const elB = D.querySelector('#mScreens > .m-conteos');
  const filasB = [...elB.querySelectorAll('[data-cnt]')];
  prueba('la lista sin un $, en botellas', !/\$/.test(elB.textContent) && /btl/.test(filasB[0].textContent), filasB[0].textContent.replace(/\s+/g, ' '));
  filasB[0].click();
  await esperar(30);
  const sinShelf = elB.textContent.replace(/\$[\d,]+\s*on the shelf( · [+−]\$[\d,]+)?/, '');
  prueba('el reporte: ningún $ salvo "on the shelf"', !/\$/.test(sinShelf), (sinShelf.match(/.{30}\$.{20}/) || [''])[0]);
  prueba('la cifra grande en botellas', /btl/.test(elB.querySelector('.m-cnt-big').textContent), elB.querySelector('.m-cnt-big').textContent);
  for (const t of ['mas', 'trend']) {
    elB.querySelector(`[data-tab="${t}"]`).click();
    const txt = elB.textContent.replace(/\$[\d,]+\s*on the shelf( · [+−]\$[\d,]+)?/, '');
    prueba(`la pestaña ${t}, sin un $`, !/\$/.test(txt) && /btl/.test(elB.querySelector('.m-cnt-cuerpo').textContent), (txt.match(/.{30}\$.{20}/) || [''])[0]);
  }
  prueba('la cascada: a dónde se fueron las botellas', /Where the bottles went/.test(elB.textContent));
  delete w.BarStockGuest;

  // Las ~190 tarjetas de productos de un reporte: fuera de la pantalla no
  // se maquetan (2026-12-16), con un alto de reserva para que el scroll
  // no salte.
  const hoja = fs.readFileSync(path.join(RAIZ, 'styles/mobile-app.css'), 'utf8');
  prueba('las tarjetas de producto del reporte llevan content-visibility', /\.m-conteos \.m-cnt-pr \{ content-visibility: auto; contain-intrinsic-size: auto [^;]+; \}/.test(hoja));

  console.log(mal ? `\n${mal} MAL de ${ok + mal}` : `\ntodo bien   ·   ${ok} comprobaciones`);
  process.exit(mal ? 1 : 0);
})();
