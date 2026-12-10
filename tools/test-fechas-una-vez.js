#!/usr/bin/env node
/*
 * ── Los formateadores de fecha se construyen una vez ────────────────
 *
 * 2026-12-10. Construir un Intl.DateTimeFormat con zona horaria es caro,
 * y el Home, home-orden, weekly-cycle y toast-usage construían uno en
 * cada llamada: 429 al arrancar la app y 188 por cada aviso del
 * inventario (154 y 62 ms con la CPU del teléfono).
 *
 * Lo que se protege:
 *   1. Repetir la misma pregunta no construye formateadores nuevos.
 *   2. Y contesta lo mismo que antes (la fecha, no la del primer uso).
 *
 *   node tools/test-fechas-una-vez.js
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const RAIZ = path.join(__dirname, '..');
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

// Cuenta las construcciones sin cambiar lo que devuelven. También las
// que hace toLocaleDateString por dentro: es el mismo gasto.
let hechos = 0;
const Real = Intl.DateTimeFormat;
function Contado(...a) { hechos++; return new Real(...a); }
Contado.prototype = Real.prototype; Contado.supportedLocalesOf = Real.supportedLocalesOf;
Intl.DateTimeFormat = Contado;
const tlds = Date.prototype.toLocaleDateString;
Date.prototype.toLocaleDateString = function (...a) { hechos++; return tlds.apply(this, a); };
const cuenta = (f) => { const a = hechos; f(); return hechos - a; };

function ventana() {
  const w = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/' }).window;
  global.window = w; global.document = w.document;
  w.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  return w;
}

grupo('1 · home-orden: las piezas de una fecha en Nueva York');
{
  const w = ventana();
  new Function(leer('src/home-orden.js'))();
  const HO = w.BarStockHomeOrden;
  const jue = Date.parse('2026-12-10T15:00:00Z'), dom = Date.parse('2026-12-13T23:30:00Z');
  const a = HO.finCiclo({ ahora: jue, resetAt: '2026-12-07T02:30:00Z' });
  const n = cuenta(() => { for (let i = 0; i < 50; i++) HO.finCiclo({ ahora: jue + i * 60000, resetAt: '2026-12-07T02:30:00Z' }); });
  prueba('50 preguntas más no construyen ninguno', n === 0, n + ' construidos');
  prueba('y la respuesta sigue a la fecha que se le pasa', /^\d{4}-\d{2}-\d{2}$/.test(a) && a === '2026-12-13'
    && HO.finCiclo({ ahora: dom + 8 * 86400000, resetAt: '2026-12-07T02:30:00Z' }) !== a, a);
}

grupo('2 · toast-usage: el día de negocio');
{
  const w = ventana();
  w.BARSTOCK_CONFIG = {};
  new Function(leer('src/toast-usage.js'))();
  const U = w.BarStockToastUsage;
  const d1 = U.diaDeNegocio('2026-12-10T20:00:00Z');
  const n = cuenta(() => { for (let i = 0; i < 50; i++) U.diaDeNegocio(Date.parse('2026-12-01T20:00:00Z') + i * 3600e3); });
  prueba('50 días más no construyen ninguno', n === 0, n + ' construidos');
  prueba('cada instante da SU día, y la madrugada es del día anterior', d1 === '2026-12-10'
    && U.diaDeNegocio('2026-12-11T06:30:00Z') === '2026-12-10' && U.diaDeNegocio('2026-12-11T20:00:00Z') === '2026-12-11',
    d1 + ' ' + U.diaDeNegocio('2026-12-11T06:30:00Z'));
}

grupo('3 · weekly-cycle: la fecha corta del ciclo');
{
  const src = leer('src/weekly-cycle.js');
  const m = src.match(/let _fmtDia = null;\s*function fmtDate\(iso\) \{[\s\S]*?\n  \}/);
  prueba('fmtDate está donde se espera', !!m);
  if (m) {
    const fmtDate = new Function(m[0] + '\nreturn fmtDate;')();
    const esperado = tlds.call(new Date('2026-12-07T02:30:00Z'), undefined, { month: 'short', day: 'numeric' });
    const r = fmtDate('2026-12-07T02:30:00Z');
    const n = cuenta(() => { for (let i = 0; i < 50; i++) fmtDate('2026-11-0' + (1 + i % 9) + 'T12:00:00Z'); });
    prueba('50 fechas más no construyen ninguno', n === 0, n + ' construidos');
    prueba('da el mismo texto que toLocaleDateString', r === esperado, r + ' / ' + esperado);
    prueba('y una fecha que no se entiende, lo de antes', fmtDate('nada') === 'Invalid Date', fmtDate('nada'));
  }
}

grupo('4 · el Home del teléfono: repintar no construye formateadores');
{
  const w = ventana();
  const MIN = 60000;
  w.state = { master: [{ item: 'A', vendor: 'ACME', onHand: 4, bottleSizeMl: 750, toOrder: 1 }],
    orderHistory: [{ vendor: 'ACME', createdAt: '2026-12-08T15:00:00Z', arrivesAt: '2099-01-01T21:00:00Z', rows: [] }] };
  new Function(leer('src/home-orden.js'))();
  w.BarStockWeeklyCycle = {
    estado: () => 'done', resetAt: () => new Date(Date.now() - 2 * 86400000).toISOString(), fmtDate: () => 'Dec 7',
    edadCiclo: () => 2 * 86400000, cicloViejo: () => false, diasDeCalendario: () => 2,
    pausado: () => true, abandonado: () => false, hace: (ms) => Math.round(ms / MIN) + ' min'
  };
  w.BarStockZones = { lista: () => [], activas: () => false, paraPasada: () => '' };
  w.getActiveVendors = () => ['ACME']; w.getOrderRowsForVendor = () => [{ item: 'A', finalOrder: 2, price: 10 }];
  w.computeOrderSubtotal = () => 20; w.isRowPlaced = () => false;
  w.BARSTOCK_CONFIG = {}; w.BarStockToast = { show() {} };
  new Function(leer('src/home-cartas.js'))();
  new Function(leer('src/mobile-home.js'))();
  const host = w.document.createElement('div');
  host.className = 'm-screen on'; host.setAttribute('data-screen', 'home');
  w.document.body.appendChild(host);
  const H = w.BarStockMobileHome;
  const primera = cuenta(() => H.render(host));
  H.datos();
  const despues = cuenta(() => { for (let i = 0; i < 5; i++) { H.refresh(); H.datos(); } });
  prueba('el primer pintado construye pocos (uno por forma)', primera > 0 && primera <= 14, primera + ' construidos');
  // El saludo ("Thursday") sigue con toLocaleDateString: una por vuelta
  // y sin zona horaria, no es lo que pesaba.
  prueba('cinco repintados y cinco lecturas del escritorio, casi ninguno', despues <= 12, despues + ' construidos');
  prueba('en mobile-home no queda ningún "new Intl.DateTimeFormat" suelto',
    (leer('src/mobile-home.js').match(/new Intl\.DateTimeFormat\(/g) || []).length === 1);
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
