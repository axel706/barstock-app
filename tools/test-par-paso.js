#!/usr/bin/env node
/*
 * ── De cuánto en cuánto se mueve un par (src/par-paso.js) ────────────
 *
 * Axel, 2026-12-26: "si mi par está en 10 y me está sugiriendo 22, subir de
 * 2 en 2 o de 3 en 3, dependiendo qué tan lejos está la meta […] si me está
 * sugiriendo 12, uno en uno". Faltan 1 a 4, de 1 en 1; 5 a 9, de 2 en 2; 10
 * o más, de 3 en 3; subir y bajar, sin pasarse, un paso por semana. Y la
 * misma respuesta en todas las pantallas: la regla está en un solo sitio.
 *
 *   node tools/test-par-paso.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const RAIZ = path.join(__dirname, '..');
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
let ok = 0, mal = 0;
const prueba = (n, c, d) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + d : '')); } };
const grupo = t => console.log('\n' + t);

const w = { console, Map, Date, Number, JSON, URL, setTimeout, clearTimeout, Promise };
w.window = w; vm.createContext(w);
vm.runInContext(leer('src/par-paso.js'), w);
const P = w.BarStockParPaso;

grupo('1 · la regla');
const camino = (a, m) => { const xs = [a]; let p; while ((p = P.paso(xs[xs.length - 1], m)) !== null) xs.push(p); return xs.join(' '); };
prueba('10 con meta 22 (faltan 12): de 3 en 3', P.paso(10, 22) === 13);
prueba('12 con meta 19 (faltan 7): de 2 en 2', P.paso(12, 19) === 14);
prueba('10 con meta 12: de 1 en 1', P.paso(10, 12) === 11);
prueba('los bordes: 4 → 1, 5 → 2, 9 → 2, 10 → 3', [4, 5, 9, 10].map(P.de).join() === '1,2,2,3');
prueba('para bajar, igual', P.paso(22, 10) === 19 && P.paso(19, 12) === 17 && P.paso(12, 10) === 11);
prueba('el paso se acorta al acercarse, sin pasarse', camino(10, 22) === '10 13 15 17 19 20 21', camino(10, 22));
prueba('bajando también', camino(22, 10) === '22 19 17 15 13 12 11', camino(22, 10));
prueba('a una botella de la meta ya está en su par', P.paso(18, 19) === null && P.paso(19, 18) === null && P.paso(4, 4) === null);
prueba('sin meta no hay paso, y meta 0 sí es una meta', P.paso(4, null) === null && P.paso(null, 4) === null && P.paso(4, 0) === 3);
prueba('ajuste, con signo', P.ajuste(12, 19) === 2 && P.ajuste(22, 10) === -3 && P.ajuste(4, 5) === 0);
prueba('cuántas semanas faltan, contando la de hoy', P.semanas(12, 19) === 4 && P.semanas(10, 12) === 1 && P.semanas(5, 5) === 0, P.semanas(12, 19));

grupo('2 · un paso por semana');
w.BarStockParIntelligence = { getEffectiveWeekStart: () => '2026-12-21' };
const par = { status: 'active', suggestedOptimal: 19 };
const x = P.propuesta({ item: 'A', suggested: 12 }, par);
prueba('la propuesta: de 12 a 14, meta 19, de 2 en 2', x.de === 12 && x.a === 14 && x.meta === 19 && x.cada === 2, JSON.stringify(x));
prueba('ya movido esta semana: nada', P.propuesta({ item: 'A', suggested: 14, parAdjustedWeek: '2026-12-23' }, par) === null);
prueba('movido la pasada: el siguiente paso', P.propuesta({ item: 'A', suggested: 14, parAdjustedWeek: '2026-12-16' }, par).a === 16);
prueba('sin opinión de Pour·IQ: nada', P.propuesta({ suggested: 3 }, { status: 'observing' }) === null && P.propuesta({ suggested: 3 }, null) === null);
w.parAdjustments = new w.Map([['A||', { status: 'active', suggestedOptimal: 19, currentSuggested: 12, adjustment: 2 }]]);
P.anotar({ item: 'A' }, 14);
prueba('guardar el par pone al día lo que Pour·IQ tiene en memoria', (p => p.currentSuggested === 14 && p.delta === -5 && p.adjustment === 2)(w.parAdjustments.get('A||')));

grupo('3 · un solo sitio');
const codigo = (f) => leer(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
prueba('Pour·IQ', /PP\.ajuste\(current, suggestedOptimal\)/.test(codigo('src/par-intelligence.js')) && !/adjustment = -?1;/.test(codigo('src/par-intelligence.js')));
prueba('aplicar desde Pour·IQ', /PASO\(\)\.ajuste\(/.test(codigo('src/par-intelligence-section.js')) && !/\? -1 :/.test(codigo('src/par-intelligence-section.js')));
prueba('la ficha de Inventory (teléfono)', /PP\.propuesta\(r, p\)/.test(codigo('src/mobile-inventory.js')) && !/suggestedOptimal/.test(codigo('src/mobile-inventory.js')));
prueba('"Do we have" y el Edit del escritorio (la misma ficha)', /BarStockParPaso\.propuesta\(r, par\)/.test(codigo('src/mobile-search.js')));
prueba('el correo', /PP\.propuesta\(row, par\)/.test(codigo('src/morning-report.js')));
prueba('nadie más escribe el tope', !/TOPE/.test(codigo('src/product-weeks.js')));
const html = leer('index.html'), M = (leer('lib/morning-cron.js').match(/const MODULOS = \[([\s\S]*?)\]/) || ['', ''])[1].split(/[',\s]+/);
prueba('se carga antes que Pour·IQ, en la app y en el servidor', html.indexOf('src/par-paso.js') > 0 && html.indexOf('src/par-paso.js') < html.indexOf('src/par-intelligence.js') &&
  M.indexOf('par-paso') >= 0 && M.indexOf('par-paso') < M.indexOf('par-intelligence'));

grupo('4 · lo que se guarda');
(async () => {
  const enviado = [];
  const v = { console: { log() {}, warn() {}, error() {} }, Map, Date, JSON, Promise, URL, setTimeout, clearTimeout };
  v.window = v; v.globalThis = v;
  v.BARSTOCK_CONFIG = { SUPABASE_URL: 'http://x', SUPABASE_KEY: 'k', LOCATION_NAME: 'Bar Nuevo' };
  v.fetch = async (u, o) => { if (o && o.method === 'PATCH') enviado.push(JSON.parse(o.body)); return { ok: true, status: 200, json: async () => [{ id: 'L' }], text: async () => '' }; };
  vm.createContext(v);
  for (const f of ['par-paso', 'product-weeks']) vm.runInContext(leer('src/' + f + '.js'), v);
  v.BarStockParIntelligence = { getEffectiveWeekStart: () => '2000-01-01' };
  const r = { item: 'A', suggested: 12, onHand: 1 };
  await v.BarStockProductWeeks.aplicarPar(r, 14);
  prueba('aplicar: par y semana, y no ofrece otro paso enseguida', enviado[0].suggested === 14 && !!enviado[0].par_adjusted_week && r.suggested === 14 && v.BarStockParPaso.propuesta(r, par) === null, JSON.stringify(enviado));
  prueba('la ficha marca la semana sólo si el par se movió con la tarjeta', /pasoPourIq: true/.test(leer('src/mobile-inventory.js')) &&
    /campos\.pasoPourIq \?/.test(leer('src/item-save.js')) && /parAdjustedWeek \? \{ par_adjusted_week: parAdjustedWeek \} : \{\}/.test(leer('src/inventory-cloud.js')));

  console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
  process.exit(mal ? 1 : 0);
})();
