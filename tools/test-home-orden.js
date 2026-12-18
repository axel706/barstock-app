#!/usr/bin/env node
/*
 * ── El carrusel del Home sigue la semana ─────────────────────────────
 *
 * Axel, 2026-11-13: "domingo por la tarde, después de las 4 pm, tarjeta
 * de ciclo; se cierra el ciclo y tarjeta de órdenes se muestra primero;
 * órdenes colocadas y se muestra running out primero por el resto de la
 * semana". Y la de update, primero siempre. Lo que se protege:
 *
 *   1. El corte es el último domingo a las 4:00 PM de NUEVA YORK, con
 *      horario de verano o sin él.
 *   2. Antes de cerrar un conteo después del corte: el ciclo. Cerrado:
 *      las órdenes; sin órdenes: Running out; sin nada que se acabe: el
 *      ciclo.
 *   3. Un conteo hecho el lunes cuenta igual (el ciclo sigue primero
 *      hasta cerrarlo).
 *   4. En el Home de verdad: la primera tarjeta es la que dice la regla,
 *      y la de update va delante de todo.
 *
 *   node tools/test-home-orden.js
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

const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/' });
global.window = dom.window; global.document = dom.window.document;
new Function(leer('src/home-orden.js'))();
const HO = window.BarStockHomeOrden;
const T = (iso) => Date.parse(iso);

grupo('el corte: el domingo a las 4 PM de Nueva York');
{
  // Nov 2026 (sin horario de verano): 4 PM NY = 21:00 UTC.
  prueba('viernes 13 → domingo 8 a las 4 PM', HO.corte(T('2026-11-13T17:00:00Z')) === T('2026-11-08T21:00:00Z'),
    new Date(HO.corte(T('2026-11-13T17:00:00Z'))).toISOString());
  prueba('domingo 15 a las 3:59 PM → todavía el domingo 8', HO.corte(T('2026-11-15T20:59:00Z')) === T('2026-11-08T21:00:00Z'));
  prueba('domingo 15 a las 4:00 PM → el domingo 15', HO.corte(T('2026-11-15T21:00:00Z')) === T('2026-11-15T21:00:00Z'));
  // Un sábado a las 10 PM de NY ya es domingo en UTC: no puede saltar.
  prueba('sábado 14 a las 10 PM de NY (domingo en UTC) → el domingo 8', HO.corte(T('2026-11-15T03:00:00Z')) === T('2026-11-08T21:00:00Z'));
  // Julio (horario de verano): 4 PM NY = 20:00 UTC.
  prueba('en verano, a las 20:00 UTC', HO.corte(T('2026-07-15T12:00:00Z')) === T('2026-07-12T20:00:00Z'),
    new Date(HO.corte(T('2026-07-15T12:00:00Z'))).toISOString());
}

grupo('qué va primera');
{
  const AHORA = T('2026-11-15T23:00:00Z');       // domingo 15, 6 PM NY
  const viejo = '2026-11-09T03:00:00Z';           // cerrado el domingo 8
  const nuevo = '2026-11-16T00:30:00Z';           // cerrado el domingo 15, 7:30 PM
  const p = (o) => HO.primera(Object.assign({ ahora: AHORA, hayOrdenes: true, hayAgota: true }, o));
  prueba('domingo 6 PM, sin cerrar el conteo: el ciclo', p({ resetAt: viejo }) === 'ciclo');
  prueba('el domingo a las 3 PM, la semana sigue: Running out',
    HO.primera({ ahora: T('2026-11-15T20:00:00Z'), resetAt: viejo, hayOrdenes: false, hayAgota: true }) === 'agota');
  prueba('cerrado, con órdenes: las órdenes', HO.primera({ ahora: T('2026-11-16T15:00:00Z'), resetAt: nuevo, hayOrdenes: true, hayAgota: true }) === 'ordenes');
  prueba('colocadas: Running out', HO.primera({ ahora: T('2026-11-18T15:00:00Z'), resetAt: nuevo, hayOrdenes: false, hayAgota: true }) === 'agota');
  prueba('el conteo no dejó órdenes: Running out directo', HO.primera({ ahora: T('2026-11-16T01:00:00Z'), resetAt: nuevo, hayOrdenes: false, hayAgota: true }) === 'agota');
  prueba('sin nada que se acabe: el ciclo', HO.primera({ ahora: T('2026-11-18T15:00:00Z'), resetAt: nuevo, hayOrdenes: false, hayAgota: false }) === 'ciclo');
  prueba('el domingo no se contó: el lunes sigue el ciclo', HO.primera({ ahora: T('2026-11-16T18:00:00Z'), resetAt: viejo, hayOrdenes: true, hayAgota: true }) === 'ciclo');
  prueba('contado el lunes: las órdenes', HO.primera({ ahora: T('2026-11-16T22:00:00Z'), resetAt: '2026-11-16T21:00:00Z', hayOrdenes: true, hayAgota: true }) === 'ordenes');
  prueba('sin ciclo abierto nunca: el ciclo', HO.primera({ ahora: AHORA, resetAt: null, hayOrdenes: true, hayAgota: true }) === 'ciclo');
}

grupo('un conteo cerrado es un conteo cerrado, a cualquier hora (Axel, 2026-12-17)');
{
  // Will's & Bill's cerró el conteo del domingo 13 a la 1:20 PM y el ciclo
  // se quedó primero toda la semana: sólo contaba cerrarlo después de las 4.
  const q = (ahora, resetAt, o) => HO.primera(Object.assign({ ahora: T(ahora), resetAt, hayOrdenes: false, hayAgota: true }, o || {}));
  const wb = '2026-12-13T18:20:09Z';                 // domingo 13, 1:20 PM NY
  prueba('W&B: cerrado el domingo a la 1:20 PM, el jueves 17 → Running out', q('2026-12-18T02:32:00Z', wb) === 'agota');
  prueba('el mismo domingo a las 6 PM, ya contado → Running out, no el ciclo', q('2026-12-13T23:00:00Z', wb) === 'agota');
  prueba('...con órdenes sin colocar → las órdenes', q('2026-12-13T23:00:00Z', wb, { hayOrdenes: true }) === 'ordenes');
  prueba('empezado el domingo y cerrado el miércoles 16 → al día', q('2026-12-17T15:00:00Z', '2026-12-16T20:00:00Z') === 'agota');
  prueba('hecho entero un martes → al día', q('2026-12-16T15:00:00Z', '2026-12-15T17:00:00Z') === 'agota');
  // Una locación que cuenta los martes: el domingo no le pone el ciclo delante.
  const mar = '2026-12-15T17:00:00Z';                // martes 15, 12 PM NY
  prueba('cuenta los martes: el domingo 20 a las 6 PM sigue Running out', q('2026-12-20T23:00:00Z', mar) === 'agota');
  prueba('cuenta los martes: el martes 22 a las 3:59 PM, todavía Running out', q('2026-12-22T20:59:00Z', mar) === 'agota');
  prueba('cuenta los martes: el martes 22 a las 4 PM sin contar → el ciclo', q('2026-12-22T21:00:00Z', mar) === 'ciclo');
  prueba('el domingo siguiente (20) a las 4 PM sin contar → el ciclo otra vez', q('2026-12-20T21:00:00Z', wb) === 'ciclo');
  prueba('el domingo 20 a las 3:59 PM → todavía Running out', q('2026-12-20T20:59:00Z', wb) === 'agota');
  prueba('"esta semana" de W&B el jueves 17 → domingo 20', HO.finCiclo({ ahora: T('2026-12-18T02:32:00Z'), resetAt: wb }) === '2026-12-20');
  prueba('"esta semana" el domingo 13 a las 6 PM, ya contado a la 1:20 → domingo 20', HO.finCiclo({ ahora: T('2026-12-13T23:00:00Z'), resetAt: wb }) === '2026-12-20');
}

// ── En el Home de verdad ──────────────────────────────────────────────
function home(o) {
  const d = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/' });
  const w = d.window;
  global.window = w; global.document = w.document;
  w.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  w.state = { master: [{ item: 'A', vendor: 'ACME', onHand: 1, suggested: 4, bottleSizeMl: 750, toOrder: 3, value: 10 }] };
  w.BarStockWeeklyCycle = {
    estado: () => (o.contando ? 'counting' : 'done'), resetAt: () => o.resetAt, fmtDate: () => 'Nov 8',
    edadCiclo: () => 2 * 864e5, cicloViejo: () => false, diasDeCalendario: () => 2,
    pausado: () => true, abandonado: () => false, hace: () => '5 min'
  };
  w.BarStockCountSession = {
    progress: () => ({ counted: 1, total: 1 }), size: () => 1, activeMs: () => 3e5,
    fmtDur: () => '5 min', updatedAt: () => new Date().toISOString(),
    cronoDesde: () => new Date().toISOString(), zonesUsed: () => [], missingRows: () => [],
    bottleProgress: () => ({ contadas: 3, faltan: 1, antes: 4 })
  };
  w.BarStockZones = { lista: () => [], activas: () => false, paraPasada: () => '' };
  const filas = o.ordenes ? [w.state.master[0]] : [];
  w.getActiveVendors = () => ['ACME']; w.getOrderRowsForVendor = () => filas;
  w.computeOrderSubtotal = () => 30; w.isRowPlaced = () => false;
  w.BARSTOCK_CONFIG = {}; w.BarStockToast = { show() {} };
  w.BarStockVersion = { nueva: () => o.nueva || null, pendiente: () => o.nueva || null, actual: () => '20261109-100000' };
  w.BarStockVersionCenter = { fecha: () => '', visto: () => null, notasDe: async () => [] };
  new Function(leer('src/home-orden.js'))();
  new Function(leer('src/mobile-home.js'))();
  const host = w.document.createElement('div');
  host.className = 'm-screen on'; host.setAttribute('data-screen', 'home');
  w.document.body.appendChild(host);
  const real = Date.now;
  Date.now = () => o.ahora;
  try { w.BarStockMobileHome.render(host); } finally { Date.now = real; }
  return [...host.querySelectorAll('.m-hero')];
}
const ciclo = (c) => c && c.getAttribute('data-kind') === 'cycle';

grupo('en el Home');
{
  const t = home({ ahora: T('2026-11-15T23:00:00Z'), resetAt: '2026-11-09T03:00:00Z', ordenes: true });
  prueba('domingo 6 PM sin cerrar: el ciclo primero', ciclo(t[0]), t.map(x => x.className).join(' | '));
}
{
  const t = home({ ahora: T('2026-11-16T15:00:00Z'), resetAt: '2026-11-16T00:30:00Z', ordenes: true });
  prueba('cerrado el conteo: las órdenes primero, el ciclo detrás', !ciclo(t[0]) && /order/i.test(t[0].textContent) && ciclo(t[1]),
    t.map(x => x.textContent.replace(/\s+/g, ' ').slice(0, 30)).join(' | '));
}
{
  const t = home({ ahora: T('2026-11-16T15:00:00Z'), resetAt: '2026-11-16T00:30:00Z', ordenes: true, nueva: '20261116-100000' });
  // Axel, 2026-11-17: la tarjeta de update sale del carrusel; la versión
  // vive en More. Con una nueva, el orden es el de siempre.
  prueba('con una versión nueva, no hay tarjeta de update y el orden no cambia', !t.some(x => x.classList.contains('m-hero-app')) &&
    /order/i.test(t[0].textContent), t.map(x => x.className).join(' | '));
}
{
  const t = home({ ahora: T('2026-11-16T15:00:00Z'), resetAt: '2026-11-16T00:30:00Z', ordenes: true, contando: true, nueva: '20261116-100000' });
  prueba('con un conteo a medias, el conteo primero', /Count/.test(t[0].textContent) && !t.some(x => x.classList.contains('m-hero-app')),
    t.map(x => x.className).join(' | '));
}
{
  const html = leer('index.html');
  prueba('home-orden carga antes que el Home', html.indexOf('src/home-orden.js?v=') > 0 && html.indexOf('src/home-orden.js?v=') < html.indexOf('src/mobile-home.js?v='));
}

grupo('hasta cuándo es "esta semana": el domingo del ciclo (Axel, 2026-11-19)');
{
  // Running out decía "10 run out this week" un jueves y todos se
  // acababan el martes o miércoles SIGUIENTE: contaba 7 días desde hoy.
  const f = (ahora, resetAt) => HO.finCiclo ? HO.finCiclo({ ahora: T(ahora), resetAt }) : null;
  const cerradoDom15 = '2026-11-16T03:00:00Z';     // domingo 15, 10 PM NY
  prueba('jueves 19 con el conteo del 15 cerrado → domingo 22', f('2026-11-19T13:15:00Z', cerradoDom15) === '2026-11-22', f('2026-11-19T13:15:00Z', cerradoDom15));
  prueba('sábado 21 a las 10 PM → domingo 22', f('2026-11-22T03:00:00Z', cerradoDom15) === '2026-11-22');
  prueba('domingo 22 a las 6 PM, sin contar → ese domingo', f('2026-11-22T23:00:00Z', cerradoDom15) === '2026-11-22');
  prueba('domingo 22, contado a las 9 PM → el domingo siguiente (29)', f('2026-11-23T02:30:00Z', '2026-11-23T02:00:00Z') === '2026-11-29');
  prueba('lunes 23 sin contar todavía → el domingo 29, no una lista vacía', f('2026-11-23T15:00:00Z', cerradoDom15) === '2026-11-29');
  prueba('el domingo por la mañana, antes del corte → ese domingo', f('2026-11-22T15:00:00Z', cerradoDom15) === '2026-11-22');
}
grupo('el conteo atrasado: el domingo que pasó sin contar (Axel, 2026-12-07)');
{
  // Will's & Bill's: abierto el domingo 29 de noviembre (el conteo de ese
  // día) y sin cerrar el del domingo 6. El lunes 7 la tarjeta pintaba del
  // 29 al 13 ("Day 1 of 7").
  const a = (ahora, resetAt) => HO.atraso ? HO.atraso({ ahora: T(ahora), resetAt }) : 'sin atraso()';
  const abierto29 = '2026-11-30T02:30:00Z';         // domingo 29, 9:30 PM NY
  const lunes7 = a('2026-12-07T15:00:00Z', abierto29);
  prueba('lunes 7 sin contar el 6 → tocaba el domingo 6, 1 día tarde', lunes7 && lunes7.debia === '2026-12-06' && lunes7.dias === 1, JSON.stringify(lunes7));
  prueba('el domingo 6 mismo, por la noche, no es atraso: es el día de contar', a('2026-12-07T03:00:00Z', abierto29) === null);
  prueba('el sábado 5, a tiempo', a('2026-12-05T20:00:00Z', abierto29) === null);
  const mier9 = a('2026-12-09T15:00:00Z', abierto29);
  prueba('miércoles 9 → 3 días tarde, del mismo domingo 6', mier9 && mier9.debia === '2026-12-06' && mier9.dias === 3);
  prueba('abierto el domingo 6 (contado ese día) → el lunes 7 va a tiempo', a('2026-12-07T15:00:00Z', '2026-12-06T19:00:00Z') === null);
  prueba('contado tarde, el lunes 7 → lo siguiente es el domingo 13', a('2026-12-10T15:00:00Z', '2026-12-07T23:00:00Z') === null
    && a('2026-12-14T15:00:00Z', '2026-12-07T23:00:00Z').debia === '2026-12-13');
  prueba('sin ciclo, nada', a('2026-12-07T15:00:00Z', null) === null);
}
{
  const html = leer('index.html');
  const i = (f) => html.indexOf('src/' + f + '?v=');
  prueba('home-orden carga antes que running-out y live-cache, que la usan', i('home-orden.js') > 0 &&
    i('home-orden.js') < i('running-out.js') && i('home-orden.js') < i('live-cache.js'));
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
