#!/usr/bin/env node
/*
 * ── Pour·IQ lee el uso contado, entero ───────────────────────────────
 *
 * Axel, 2026-12-26, con un vodka que se mueve cada semana delante: la ficha
 * decía que se usaban 2 y pedía BAJAR el par. La #111 le restaba las
 * fiestas y dejaba fuera las semanas altas. Se quitó; esto vigila que no
 * vuelva por otra puerta: el promedio sale de lo contado, la meta nunca
 * queda por debajo de lo que se usa, y la gráfica enseña las mismas cifras.
 *
 * Números inventados, con la forma del caso real (sube en diciembre, con
 * fiestas esas semanas).
 *
 *   node tools/test-uso-real.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const RAIZ = path.join(__dirname, '..');
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
let ok = 0, mal = 0;
const prueba = (n, c, d) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + d : '')); } };
const cerca = (a, b) => Math.abs(a - b) < 0.06;

const SEM = ['2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14'];
const CASOS = {
  'House Vodka': { par: 20, u: [11, 14, 10, 11.5, 12, 12.5, 20, 19] },        // el caso: fiestas en las tres últimas
  'Steady Gin': { par: 7, u: [5, 5, 5, 5, 5, 5, 5, 5] },
  'One Big Week': { par: 8, u: [5, 5, 5, 5, 5, 5, 5, 15] }                    // la última, muy alta: cuenta
};
const filas = [];
let id = 1;
for (const [n, c] of Object.entries(CASOS)) c.u.forEach((u, i) => filas.push({
  id: id++, item_name: n, code: '', used: u, week_start: SEM[i], is_event_week: false,
  on_hand_start: 10, ordered: u, on_hand_end: 10, on_hand_end_adjusted: null }));
const FIESTAS = ['2026-12-04', '2026-12-11', '2026-12-12', '2026-12-18', '2026-12-19'].map((dia, i) =>
  ({ id: i + 1, dia, status: 'DEFINITE', guest_count: 120, guests: 120, name: 'Party ' + i }));

const pedidas = [];
const w = { console, Map, Set, Date, Number, JSON, Math, URL, URLSearchParams, Intl, Promise, setTimeout, clearTimeout };
w.window = w; w.addEventListener = () => {};
w.document = { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], readyState: 'complete' };
w.BARSTOCK_CONFIG = { SUPABASE_URL: 'http://x', SUPABASE_KEY: 'k', LOCATION_NAME: 'Bar' };
w.fetch = async (u, o) => {
  pedidas.push(u);
  const d = decodeURIComponent(u);
  let r = /locations\?/.test(d) ? [{ id: 'L' }] : /tripleseat/.test(d) ? FIESTAS : /inventory_snapshots/.test(d) ? filas.slice() : [];
  const nom = /item_name=eq\.([^&]+)/.exec(d); if (nom) r = r.filter(x => x.item_name === nom[1]);
  if (/order=week_start\.desc/.test(d)) r.sort((a, b) => b.week_start.localeCompare(a.week_start));
  const total = r.length, rg = /^(\d+)-(\d+)/.exec((o && o.headers && (o.headers.Range || o.headers.range)) || '');
  const of = Number((/offset=(\d+)/.exec(d) || [0, rg ? rg[1] : 0])[1]), li = Number((/limit=(\d+)/.exec(d) || [0, 1000])[1]);
  r = r.slice(of, of + li);
  return { ok: true, status: 200, headers: { get: () => of + '-' + (of + r.length - 1) + '/' + total }, json: async () => r, text: async () => JSON.stringify(r) };
};
vm.createContext(w);
// En el orden de index.html, con lo de las fiestas cargado: aunque esté, no
// se le resta al uso.
const html = leer('index.html');
const orden = [...html.matchAll(/src="(src\/[^"?]+\.js)/g)].map(m => m[1]);
const quiero = ['src/rest-paginado.js', 'src/eventos-pedido.js', 'src/uso-limpio.js', 'src/par-paso.js', 'src/par-intelligence.js', 'src/product-weeks.js'];
const van = quiero.filter(f => fs.existsSync(path.join(RAIZ, f)));
van.sort((a, b) => orden.indexOf(a) - orden.indexOf(b)).forEach(f => vm.runInContext(leer(f), w, { filename: f }));


(async () => {
  const r = await w.BarStockParIntelligence.getPendingAdjustments(
    Object.entries(CASOS).map(([item, c]) => ({ item, code: '', suggested: c.par })));
  for (const [n, c] of Object.entries(CASOS)) {
    const x = r.get(n + '||');
    const min = Math.min(...c.u), max = Math.max(...c.u), med = c.u.reduce((a, b) => a + b, 0) / c.u.length;
    console.log('\n' + n + ' · usa ' + c.u.join(', ') + ' → ' + (x && x.avgUsed) + ' por semana, meta ' + (x && x.suggestedOptimal));
    prueba('sale con las 8 semanas', x && x.status === 'active' && x.normalWeeks === 8);
    prueba('el promedio histórico es el de lo contado', cerca(x.avgHistorical, med), x.avgHistorical + ' y no ' + med);
    prueba('el uso por semana cae entre lo menos y lo más que se contó', x.avgUsed >= min - 0.06 && x.avgUsed <= max + 0.06, x.avgUsed);
    prueba('y no se aleja más de un 25 % de lo contado', Math.abs(x.avgUsed - med) <= med * 0.25 + (n === 'One Big Week' ? 1 : 0), x.avgUsed + ' contra ' + med);
    prueba('la meta no queda por debajo del uso', x.suggestedOptimal >= x.avgUsed, x.suggestedOptimal);
    const g = await w.BarStockProductWeeks.semanas(n, 8);
    prueba('la gráfica: las 8 semanas contadas, con sus números', g.map(s => s.semana + s.usado).join() === SEM.map((s, i) => s + c.u[i]).join(), JSON.stringify(g));
  }
  const v = r.get('House Vodka||');
  prueba('el vodka que sube no pide BAJAR el par', v.adjustment >= 0, v.adjustment);
  prueba('subiendo, su uso pesa más lo reciente que lo viejo', v.avgUsed > v.avgHistorical);
  prueba('una semana muy alta cuenta desde el primer día', r.get('One Big Week||').avgUsed > 5.5, r.get('One Big Week||').avgUsed);
  prueba('Pour·IQ no lee las fiestas para el uso', !pedidas.some(u => /tripleseat/.test(u)));
  console.log('\n' + (mal ? mal + ' mal, ' : '') + ok + ' bien');
  process.exit(mal ? 1 : 0);
})();
