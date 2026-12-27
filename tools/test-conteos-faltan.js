#!/usr/bin/env node
/*
 * ── Faltan conteos: "Suggestions are less precise" ────────────────────
 *
 * src/conteos-faltan.js y su línea en Orders (Axel, 2026-12-27, lámina
 * "Aviso de conteos en la orden", opción 3 con el destello naranja). Lo que
 * se protege:
 *   1. Cuándo sale (faltan 2 de los últimos 4) y cuándo se quita (3 de 4).
 *   2. Que no regañe de más: una falta sola, la semana sin terminar, un
 *      restaurante nuevo o sin conteos.
 *   3. Los días y cuántos conteos faltan para quitarlo.
 *   4. Dos lecturas de lo de BarStock, sin integraciones ni escrituras, y
 *      sin red no avisa.
 *   5. Lo que pinta mobile-orders, y que el destello sólo mueva transform,
 *      pare con reducir movimiento y no empiece de nuevo en cada pintado.
 *
 *   node tools/test-conteos-faltan.js
 */
process.env.TZ = 'America/New_York';
const fs = require('fs'), path = require('path'), vm = require('vm');
const { JSDOM } = require('jsdom');
const RAIZ = path.join(__dirname, '..');
let ok = 0, mal = 0;
const prueba = (n, c, d) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + d : '')); } };
const grupo = (t) => console.log('\n' + t);
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const d = (x) => new Date(x);

function app(o) {
  o = o || {};
  const w = { console: { warn() {} }, Math, JSON, Promise, Map, Set, Array, String, Number, encodeURIComponent };
  const AHORA = d(o.ahora || '2026-12-27T12:00:00').getTime();
  w.Date = class extends Date { constructor(...a) { a.length ? super(...a) : super(AHORA + (w.pasa || 0)); } static now() { return AHORA + (w.pasa || 0); } };
  w.window = w;
  w.pedidas = [];
  w.BARSTOCK_CONFIG = { LOCATION_NAME: 'Bar', SUPABASE_URL: 'http://x', SUPABASE_KEY: 'k' };
  w.fetch = async (u, x) => {
    w.pedidas.push([(x && x.method) || 'GET', u]);
    if (o.sinRed) throw new Error('sin red');
    return { ok: true, json: async () => (/count_sessions/.test(u) ? (o.cierres || []).map(f => ({ finished_at: d(f).toISOString() })) : (o.archivo || []).map(f => ({ started_at: d(f).toISOString() }))) };
  };
  w.BarStockCycle = { startedAt: () => d(w.reset || '2026-12-20T19:55:00') };
  w.BarStockCountSkip = { leer: async () => o.saltos || [] };
  vm.createContext(w);
  for (const m of ['week', 'conteos-faltan']) vm.runInContext(leer('src/' + m + '.js'), w, { filename: m });
  return w;
}

// Los de Will's & Bill's y Crown de diciembre, tal como quedaron guardados.
const WB = ['2026-11-01T16:05:00', '2026-11-08T20:40:00', '2026-11-15T23:15:00', '2026-11-29T18:18:00', '2026-12-13T13:19:00', '2026-12-13T21:11:00'];
const WBS = ['2026-11-22T21:31:00', '2026-12-07T10:27:00', '2026-12-20T19:55:00'];
const CROWN = ['2026-11-22T23:00:00', '2026-11-29T23:31:00', '2026-12-06T22:26:00', '2026-12-13T22:56:00', '2026-12-21T00:47:00'];
const DOM = '2026-12-27T12:00:00';

(async () => {
  const M = app().BarStockConteosFaltan;
  const c = (cierres, hoy, saltos) => M.cuenta({ cierres: cierres.map(d), saltos: (saltos || []).map(d), hoy: d(hoy) });
  const dias = (x) => x && x.semanas.map(s => s.dia.slice(5) + (s.ok ? '+' : '-')).join(' ');

  grupo('1. Cuándo sale y cuándo se quita');
  const wb = c(WB, DOM, WBS);
  prueba('una semana sí y una no: sale', wb && wb.faltan === 2 && wb.de === 4, JSON.stringify(wb));
  prueba('contando todas, no', c(CROWN, DOM) === null);
  prueba('tras un conteo más, todavía', (x => x && x.faltan === 2 && x.cerrar === 1)(c(WB.concat('2026-12-27T20:00:00'), '2026-12-28T10:00:00', WBS)));
  prueba('tras dos seguidos se quita', c(WB.concat('2026-12-27T20:00:00', '2027-01-03T20:00:00'), '2027-01-04T10:00:00', WBS) === null);
  prueba('dejar de contar sin saltar también es faltar', (x => x && x.faltan === 2)(c(CROWN, '2027-01-10T12:00:00')));
  prueba('saltar esta semana cuenta desde que se salta', (x => x && x.faltan === 2)(c(WB, '2026-12-21T10:00:00', WBS)));
  prueba('un salto y luego el conteo de esa semana: contada', c(CROWN, DOM, ['2026-12-20T20:00:00']) === null);

  grupo('2. Que no regañe de más');
  const una = CROWN.filter(x => !/12-06/.test(x));
  prueba('una falta sola no avisa', c(una, DOM) === null);
  prueba('el domingo, antes de contar, la semana nueva no es falta', c(una, '2026-12-27T09:00:00') === null);
  prueba('ni entre semana, sin contar ni saltar', c(una, '2026-12-30T09:00:00') === null);
  prueba('sin ningún conteo, nada', c([], DOM, WBS) === null);
  prueba('un restaurante nuevo no debe las semanas de antes', c(['2026-12-20T20:00:00'], DOM) === null);
  prueba('con tres semanas de vida dice "de 3"', (x => x && x.de === 3 && x.faltan === 2)(c(['2026-12-06T20:00:00'], DOM)));

  grupo('3. Lo que dice');
  prueba('los días, el del conteo y el que tocaba', dias(wb) === '11-29+ 12-06- 12-13+ 12-20-', dias(wb));
  prueba('un cierre pasada la medianoche es el del domingo', /12-20\+/.test(dias(c(['2026-11-29T20:00:00', '2026-12-21T00:47:00'], DOM))));
  prueba('a quien cuenta los lunes le dice lunes', dias(c(['2026-11-30T10:00:00', '2026-12-14T10:00:00'], DOM)) === '11-30+ 12-07- 12-14+ 12-21-');
  prueba('faltan dos conteos para quitarlo', wb.cerrar === 2);
  prueba('sin contar en un mes hacen falta tres', c(['2026-11-01T20:00:00'], '2026-12-27T12:00:00').cerrar === 3);
  prueba('los textos', M.TEXTO.linea(wb) === 'Suggestions are less precise: 2 of 4 counts missing' && M.TEXTO.animo(wb) === 'Close the next 2 counts and this goes away.' && M.TEXTO.animo({ cerrar: 1 }) === 'Close the next count and this goes away.' && M.TEXTO.dia('2026-12-06') === 'Dec 6');

  grupo('4. Lo leído');
  const sal = WBS.map(x => ({ skipped_at: d(x).toISOString(), undone_at: null }));
  const w = app({ cierres: WB, saltos: sal }), F = w.BarStockConteosFaltan;
  prueba('antes de leer, nada', F.leido() === null);
  const [a, b] = await Promise.all([F.cargar(), F.cargar()]);
  prueba('leído, dice que hay que pintar', a && b && F.leido().faltan === 2);
  prueba('dos lecturas, ninguna escritura y nada de Toast, TripleSeat ni MarginEdge', w.pedidas.length === 2 && w.pedidas.every(p => p[0] === 'GET' && /count_sessions|cycle_periods/.test(p[1])), JSON.stringify(w.pedidas));
  prueba('volver a pintar no lee otra vez', (await F.cargar()) === false && w.pedidas.length === 2);
  w.pasa = 31 * 60 * 1000;
  prueba('a la media hora relee, y si no cambió no repinta', (await F.cargar()) === false && w.pedidas.length === 4 && F.leido().faltan === 2);
  w.reset = '2026-12-27T20:00:00';
  prueba('al moverse el ciclo se relee en el momento', F.leido() === null && (await F.cargar()) === true && w.pedidas.length === 6);
  const des = app({ cierres: CROWN.slice(0, 3), saltos: [{ skipped_at: d('2026-12-20T20:00:00').toISOString(), undone_at: 'x' }], ahora: '2026-12-22T10:00:00' });
  await des.BarStockConteosFaltan.cargar();
  prueba('un salto deshecho no cuenta', des.BarStockConteosFaltan.leido() === null);
  const ar = app({ cierres: ['2026-11-29T20:00:00'], archivo: ['2026-12-06T20:00:00', '2026-12-13T20:00:00', '2026-12-20T20:00:00'] });
  await ar.BarStockConteosFaltan.cargar();
  prueba('un conteo cargado de un archivo también es un conteo', ar.BarStockConteosFaltan.leido() === null);
  const red = app({ sinRed: true });
  prueba('sin red no avisa ni revienta', (await red.BarStockConteosFaltan.cargar()) === false && red.BarStockConteosFaltan.leido() === null);

  grupo('5. En la pantalla');
  const pantalla = (x, salto, vacia) => {
    const win = new JSDOM('<!doctype html><body><div id="h" class="m-screen on" data-screen="orders"></div></body>', { url: 'https://app.barstockpro.com/', runScripts: 'outside-only' }).window;
    win.console = { log() {}, warn() {}, error() {} };
    const fila = { item: 'Vodka', code: 'V', vendor: 'LOOP', onHand: 1, suggested: 6, value: 10, toOrder: 5, orderOverride: '' };
    win.state = { master: [fila], orderHistory: [] };
    win.getActiveVendors = () => ['LOOP'];
    win.getOrderRowsForVendor = () => (vacia ? [] : win.state.master);
    win.computeOrderSubtotal = () => 50;
    win.getEffectiveOrder = (r) => r.toOrder;
    win.autoOrder = (r) => r.toOrder;
    win.supportsManualFinalOrder = () => true;
    win.BarStockWeeklyCycle = { estado: () => 'done' };
    if (salto) win.BarStockCountSkip = { modo: () => 'live', fijarModo() {}, deDonde: () => '' };
    win.BarStockConteosFaltan = { TEXTO: M.TEXTO, cargar: async () => false, leido: () => x };
    win.eval(leer('src/mobile-orders.js'));
    const h = win.document.getElementById('h');
    if (vacia) win.BarStockMobileOrders.refresh(); // el teléfono, en el resumen
    else win.BarStockMobileOrders.abrirEscritorio(h, { sec: 'open', vendor: 'LOOP', alCambiar() {} });
    return { win, h };
  };
  const p = pantalla(wb, false), ct = p.h.querySelector('.m-ord-ct');
  prueba('en la orden, cerrada, en su propia caja', !!ct && !ct.open && !!p.h.querySelector('.m-ord-ct-solo') && /less precise: 2 of 4/.test(ct.querySelector('summary').textContent));
  prueba('arriba de los productos', !!ct && !!(ct.compareDocumentPosition(p.h.querySelector('#moList')) & 4));
  prueba('dentro, las cuatro semanas con su marca', [...p.h.querySelectorAll('.m-ord-ct-w > span')].map(e => e.className + e.textContent.trim()).join(' ') === 'siNov 29 noDec 6 siDec 13 noDec 20');
  prueba('y lo que falta para quitarlo', /Close the next 2 counts and this goes away\./.test(ct.textContent));
  prueba('sin emoji ni guion largo', !/[\u2013\u2014]/.test(ct.textContent));
  const s = pantalla(wb, true);
  prueba('con la semana saltada va dentro de "Count skipped", no en otra caja', s.h.querySelectorAll('.m-ord-salto-t').length === 1 && /Count skipped/.test(s.h.querySelector('.m-ord-salto-t').textContent) && !!s.h.querySelector('.m-ord-salto-t .m-ord-ct'));
  const n = pantalla(null, false);
  prueba('sin faltas, ni caja ni línea', !n.h.querySelector('.m-ord-salto, .m-ord-ct'));
  const v0 = pantalla(wb, false, true);
  prueba('con todo pedido ("Nothing to order") también sale arriba', /Nothing to order/.test(v0.h.textContent) && !!v0.h.querySelector('.m-ord-salto + .m-nada'));
  const v1 = pantalla(wb, true, true);
  prueba('y no trae el interruptor Live / Empty shelf, que ahí no iba', !v1.h.querySelector('#moBase') && !!v1.h.querySelector('.m-ord-ct'));
  const mo = leer('src/mobile-orders.js'), css = leer('styles/mobile-app.css'), des2 = leer('styles/desk-ficha.css'), html = leer('index.html');
  prueba('abierta se queda abierta al repintar', /_ctAbierto \? ' open' : ''/.test(mo) && /'toggle', \(\) => \{ _ctAbierto = d\.open; \}/.test(mo));
  prueba('el destello sigue por donde iba al repintar', /animation-delay:-[\d.]+s/.test(ct.querySelector('.m-ord-ct-luz').getAttribute('style')));
  const seg = +(/const LUZ_S = (\d+)/.exec(mo) || [])[1], cssSeg = +(/m-ord-ct-pasa (\d+)s/.exec(css) || [])[1];
  prueba('y con el mismo compás que su animación', seg > 0 && seg === cssSeg, seg + ' / ' + cssSeg);
  const kf = /@keyframes m-ord-ct-pasa \{([\s\S]*?)\n\}/.exec(css);
  prueba('sólo mueve transform', !!kf && !/(left|width|background|opacity|filter|box-shadow)\s*:/.test(kf[1]) && /transform/.test(kf[1]));
  prueba('sin desenfoque', !/m-ord-ct[^}]*backdrop-filter/.test(css));
  prueba('quieto con reducir movimiento', /@media \(prefers-reduced-motion: reduce\) \{ \.m-ord-ct-luz \{ animation: none !important; display: none; \} \}/.test(css));
  prueba('la animación vale también en el escritorio (fuera del @media)', /\n@keyframes m-ord-ct-pasa/.test(css) && /#dkoDet \.m-ord-ct-luz/.test(des2));
  prueba('no toca cantidades ni guarda', !/POST|PATCH|DELETE|updateFinalOrder|orderOverride/.test(leer('src/conteos-faltan.js')));
  prueba('carga antes que mobile-orders y después de count-skip', html.indexOf('src/conteos-faltan.js') > html.indexOf('src/count-skip.js') && html.indexOf('src/conteos-faltan.js') < html.indexOf('src/mobile-orders.js'));

  console.log('\n' + ok + ' bien, ' + mal + ' mal');
  process.exit(mal ? 1 : 0);
})();
