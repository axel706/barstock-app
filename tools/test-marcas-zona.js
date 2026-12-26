#!/usr/bin/env node
/*
 * ── La línea punteada, por zona (src/marcas-zona.js) ─────────────────
 *
 * Axel, 2026-12-26: "No distingue de zonas y creo que debería ser por
 * zonas". Lo que se protege: que cada abierta salga en SU zona, que salgan
 * todas las que hubo, y que sin saberlo no salga ninguna.
 *
 * Datos inventados.  node tools/test-marcas-zona.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
let ok = 0, mal = 0;
function prueba(n, c, d) { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + JSON.stringify(d) : '')); } }
const grupo = t => console.log('\n' + t);

function montar({ zonas = ['Main Bar', 'Closet', 'Wine Cellar'], filas = [], sesion = null, disco = {} } = {}) {
  const w = { console: { warn() {}, log() {} }, Promise, Map, Set, JSON, Math, Date, isFinite, Object, Array, Number, String, parseInt };
  w.window = w;
  w.localStorage = { getItem: k => (k in disco ? disco[k] : null), setItem: (k, v) => { disco[k] = String(v); }, removeItem: k => { delete disco[k]; } };
  w.BARSTOCK_CONFIG = { ACCOUNT_ID: 'a', LOCATION_NAME: 'Bar' };
  w.BarStockZones = { cargar: async () => zonas, activas: () => zonas.length > 0 };
  w.BarStockParIntelligence = { fetchLocationId: async () => 'L' };
  w.BarStockRest = { leerTodo: async () => { w.leidas = (w.leidas || 0) + 1; return filas; } };
  w.sesion = sesion;
  w.BarStockCountSession = { exists: () => !!w.sesion, startedAt: () => w.sesion && w.sesion.desde, passesOf: (i) => (w.sesion && w.sesion.items[i]) || [] };
  vm.createContext(w);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src/marcas-zona.js'), 'utf8'), w);
  return Object.assign(w, { M: w.BarStockMarcasZona, disco });
}
const LUN = '2026-12-14T03:00:00Z', HOY = '2026-12-21T01:00:00Z', LUEGO = '2026-12-21T01:20:00Z';
const f = (item_name, zone, bottles, counted_at) => ({ item_name, zone, bottles, counted_at: counted_at || LUN });
const j = (x) => JSON.stringify(x);

(async () => {
  grupo('1 · El reparto');
  const R = montar().M.repartir;
  prueba('Cada una a su zona', j(R([0.35, 0.2], { Closet: 6, 'Main Bar': 1.35, 'Wine Cellar': 2.2 })) === '{"Closet":[],"Main Bar":[0.35],"Wine Cellar":[0.2]}');
  prueba('Tres en la misma', j(R([0.4, 0.7, 0.6], { 'Main Bar': 1.7 })) === '{"Main Bar":[0.4,0.7,0.6]}');
  prueba('Dos en el mismo nivel, una en cada zona', j(R([0.4, 0.4], { 'Main Bar': 0.4, Closet: 1.4 })) === '{"Main Bar":[0.4],"Closet":[0.4]}');
  prueba('Si caben dos repartos, ninguno', R([0.4, 0.7, 0.6], { 'Main Bar': 1.7, Closet: 2 }) === null);
  prueba('Si no cuadra, ninguno', R([0.6], { Closet: 1 }) === null && R([0.75], { 'Main Bar': 0.4 }) === null);
  prueba('Sin zonas guardadas, ninguno', R([0.6], undefined) === null && R([], { A: 1 }) === null);

  grupo('2 · Contando');
  let w = montar({ filas: [f("Tito's", 'Main Bar', 1.4), f("Tito's", 'Closet', 3), f('Gin', 'Closet', 2.5)] });
  await w.M.preparar();
  prueba('En Main Bar sale la suya', j(w.M.de("Tito's", 'Main Bar', [0.4])) === '[0.4]');
  prueba('En el Closet, no', w.M.de("Tito's", 'Closet', [0.4]).length === 0);
  prueba('En una zona nueva, no', w.M.de("Tito's", 'Outside Bar', [0.4]).length === 0);
  prueba('Un producto que cambió de zona: sólo en la de antes', w.M.de('Gin', 'Main Bar', [0.5]).length === 0 && w.M.de('Gin', 'Closet', [0.5]).length === 1);
  prueba('Contado sin zona: ninguna', w.M.de('Ron', 'Main Bar', [0.5]).length === 0);
  prueba('El nombre de la zona, sin mirar mayúsculas', w.M.de("Tito's", 'main bar', [0.4]).length === 1);
  await w.M.preparar();
  w = montar({ zonas: [], filas: [] });
  prueba('Sin zonas configuradas no lee nada', (await w.M.preparar()) === false && !w.leidas);

  grupo('3 · A mitad del conteo, con lo de hoy ya escrito encima');
  const disco = {};
  w = montar({ filas: [f("Tito's", 'Main Bar', 1.4)], disco }); await w.M.preparar();
  const ses = { desde: HOY, items: {} };
  w = montar({ filas: [f("Tito's", 'Main Bar', 0.2, LUEGO)], disco, sesion: ses }); await w.M.preparar();
  prueba('Se recarga la app: sigue lo de la semana pasada', j(w.M.de("Tito's", 'Main Bar', [0.4])) === '[0.4]');
  w = montar({ filas: [f("Tito's", 'Main Bar', 1.4, LUEGO)], sesion: ses }); await w.M.preparar();
  prueba('Otro teléfono, sin lo guardado: ninguna, no la de hoy', w.M.de("Tito's", 'Main Bar', [0.4]).length === 0);
  w = montar({ filas: [f("Tito's", 'Main Bar', 1.4, LUEGO)], sesion: ses, disco: { bs_zonas_previas_a__Bar: j({ conteo: '2026-11-01T00:00:00Z', zonas: { "Tito's": { 'Main Bar': 5.4 } } }) } }); await w.M.preparar();
  prueba('Lo guardado de otro conteo no vale', w.M.de("Tito's", 'Main Bar', [0.4]).length === 0);

  grupo('4 · Al cerrar');
  const d2 = {};
  w = montar({ disco: d2, sesion: { desde: HOY, items: { "Tito's": [{ opens: [0.4, 0.7, 0.6], zona: 'Main Bar' }, { sealed: 2, opens: [], zona: 'Closet' }], Gin: [{ opens: [0.5] }] } } });
  w.M.guardar(["Tito's", 'Gin']);
  w = montar({ disco: d2, filas: [f("Tito's", 'Main Bar', 1.7, HOY), f("Tito's", 'Closet', 2, HOY)] }); await w.M.preparar();
  prueba('Guarda de qué zona es cada una: su ejemplo, las tres', j(w.M.de("Tito's", 'Main Bar', [0.4, 0.7, 0.6])) === '[0.4,0.7,0.6]' && w.M.de("Tito's", 'Closet', [0.4, 0.7, 0.6]).length === 0);
  prueba('Sin zona no se guarda', w.M.de('Gin', 'Main Bar', [0.5]).length === 0);
  prueba('Si otro teléfono contó después, lo guardado no vale', w.M.de("Tito's", 'Main Bar', [0.9]).length === 0);

  console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones\n');
  process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
