#!/usr/bin/env node
/*
 * ── La pantalla de cambiar de locación del teléfono
 *    (src/mobile-cambiar-locacion.js, lámina C2) ──
 *
 * Lo que se protege:
 *   1. La píldora del Home abre ESTA pantalla, no la hoja de nombres.
 *   2. La de aquí va primero y marcada; una sin Toast (Harvest) es una
 *      fila sin cifras ni ↻, y no se le lee nada de Toast.
 *   3. Lo que enseña sale de locaciones-hoy: Net sales sin lo sin
 *      categoría, Events sólo con eventos, "Nothing from Toast yet
 *      today" sin nada hoy (no $0).
 *   4. Tocar otra locación la abre; tocar la de aquí sólo cierra.
 *   5. ↻ sincroniza ESA locación; la de aquí avisa a la app
 *      (toastSalesUpdated). Sync all, sólo las que tienen Toast, y un
 *      fallo dice lo que contestó el servidor.
 *   6. El orden de carga y el CSS: después de lo que usa; .m-lhoy en la
 *      regla que esconde lo de debajo, #lhSync en el cristal de Done.
 *
 *   node tools/test-cambiar-locacion.js
 */
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);
const espera = (ms) => new Promise(r => setTimeout(r, ms || 0));

const HOY = '2026-12-02';
const horas = (m) => { const a = new Array(24).fill(0); for (const [h, v] of Object.entries(m)) a[h] = v; return a; };
const cat = (m) => ({ net: Object.values(m).reduce((s, v) => s + v, 0), hours: horas(m) });
const fila = { business_date: HOY, closed: false, complete: true, fetched_at: '2026-12-02T21:12:00Z', totals: { cats: {
  Food: cat({ 12: 3000 }), Liquor: cat({ 14: 800 }), Wine: cat({ 15: 200 }), Beer: cat({ 13: 100 }), '(no sales category)': cat({ 12: 500 }) } } };

function montar(op) {
  op = op || {};
  const vc = new VirtualConsole(); // location.reload no existe en jsdom: lo que diga, fuera
  const dom = new JSDOM('<!doctype html><body><div id="mScreens"></div></body>', { runScripts: 'outside-only', virtualConsole: vc });
  const w = dom.window;
  const s = { lecturas: [], llamadas: [], activa: null, eventos: [], banda: null };
  w.BARSTOCK_CONFIG = { LOCATION_NAME: 'The Crown Tavern' };
  w.BarStockToastUsage = { diaDeNegocio: () => HOY };
  w.BarStockBarPackages = { locacionDe: (n) => /crown/i.test(n) ? 15361 : null };
  w.BarStockRest = { leerTodo: async (r) => { s.lecturas.push(r); return /eq\.a&/.test(r) ? [fila] : []; } };
  w.BarStockDevPanel = { llamar: async (p, a, pa) => {
    s.llamadas.push({ p, a, pa });
    if (p === 'tripleseat') return { ok: true, paginas: 1, eventos: op.sinEventos ? [] : [{ dia: HOY, estado: 'DEFINITE', invitados: 40, contrato: 1950 }] };
    return pa.locationId === 'b' ? { ok: false, error: 'You don’t have access to that location.' } : { ok: true };
  } };
  w.BarStockEvents = { emit: (n, d) => s.eventos.push(n) };
  w.BarStockLocationAccess = {
    getActiveLocationName: () => 'The Crown Tavern',
    setActiveLocationName: (n) => { s.activa = n; },
    getAllowedLocations: async () => [
      { locationId: 'b', name: "Will's & Bill's", toastRestaurantGuid: 'g2' },
      { locationId: 'a', name: 'The Crown Tavern', toastRestaurantGuid: 'g1' },
      { locationId: 'h', name: 'Harvest Seasonal', toastRestaurantGuid: null }] };
  w.BarStockMobile = { enBanda: (t) => { s.banda = t; }, alVolverBanda() {}, alIrse: () => () => {}, sinPestana() {}, salirBanda() { s.banda = null; } };
  for (const f of ['src/mobile-locations.js', 'src/locaciones-hoy.js', 'src/mobile-cambiar-locacion.js']) w.eval(leer(f));
  return { w, s, C: w.BarStockMobileCambiar };
}
const tarjetas = (w) => [...w.document.querySelectorAll('.m-lh-car')];

(async () => {

grupo('1. la píldora del Home abre la pantalla');
{
  const mh = leer('src/mobile-home.js');
  const f = mh.slice(mh.indexOf('function abrirLocs()'), mh.indexOf('function enganchar('));
  prueba('abrirLocs llama a BarStockMobileCambiar.abrir antes de la hoja', /BarStockMobileCambiar\.abrir\(\)/.test(f) && f.indexOf('BarStockMobileCambiar') < f.indexOf("'m-sheet'"));
  prueba('location-access da el restaurante de Toast de cada locación', /toastRestaurantGuid:\s*row\.locations\?\.toast_restaurant_guid/.test(leer('src/location-access.js')));
}

grupo('1b. la píldora, sólo con el logo (lámina "round 2", P2)');
{
  // Se ejecuta la píldora de verdad: el trozo de mobile-home, con la regla
  // del logo de mobile-locations.
  const mh = leer('src/mobile-home.js');
  const cuerpo = mh.slice(mh.indexOf('function pildora()'), mh.indexOf('function abrirLocs()'));
  const dom = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only' });
  const w = dom.window;
  w.eval(leer('src/mobile-locations.js'));
  const hacer = (nombre, n) => w.eval('(function(){ let _locs = ' + JSON.stringify(new Array(n).fill({ name: 'x' })) +
    '; const esc = s => String(s).replace(/[&<>"\']/g, c => "&#" + c.charCodeAt(0) + ";"); const cfgNombre = () => ' + JSON.stringify(nombre) +
    '; const cargarLocs = () => {}; ' + cuerpo + ' return pildora(); })()');
  const crown = hacer('The Crown Tavern', 3);
  prueba('con logo: el logo y el ⌄, sin el nombre escrito', /m-pill-logo/.test(crown) && /chevron-down/.test(crown) && !/m-pill-t/.test(crown) && /id="mhLoc"/.test(crown), crown);
  prueba('   y se lee el nombre (aria-label)', /aria-label="Location: The Crown Tavern"/.test(crown));
  const hv = hacer('Harvest Seasonal', 3);
  prueba('sin logo: el punto y el nombre, como siempre', /m-dot/.test(hv) && /Harvest Seasonal/.test(hv) && !/m-pill-logo/.test(hv));
  const sola = hacer('The Crown Tavern', 1);
  prueba('con una sola locación: el logo, sin botón ni ⌄', /m-pill-solo/.test(sola) && /m-pill-logo/.test(sola) && !/mhLoc|chevron/.test(sola));
  const html = leer('index.html');
  prueba('mobile-locations (la regla del logo) carga antes que mobile-home', html.indexOf('src/mobile-locations.js') > 0 && html.indexOf('src/mobile-locations.js') < html.indexOf('src/mobile-home.js'));
}

grupo('2–3. las tarjetas');
{
  const { w, s, C } = montar();
  C.abrir();
  await espera(20);
  const t = tarjetas(w);
  prueba('una por locación, la de aquí primero', t.length === 3 && /Crown/.test(t[0].textContent) && t[0].classList.contains('aqui'), t.map(x => x.textContent.slice(0, 20)).join(' | '));
  prueba('"Locations" en la banda', s.banda === 'Locations');
  prueba('Crown: Net sales sin lo sin categoría y Liquor & wine', /\$4,100/.test(t[0].textContent) && /\$1,000/.test(t[0].textContent), t[0].textContent);
  prueba('   con sus eventos de hoy y la parte de licor y vino', /Events · 1/.test(t[0].textContent) && /\$1,950/.test(t[0].textContent) && /24%/.test(t[0].textContent));
  prueba("Will's & Bill's sin nada hoy: lo dice, sin $0", /Nothing from Toast yet today/.test(t[1].textContent) && !/\$0/.test(t[1].textContent));
  const hv = t[2];
  prueba('Harvest: una fila sin cifras ni ↻', /No Toast here/.test(hv.textContent) && !hv.querySelector('[data-sync]') && !hv.querySelector('.m-lh-cajas'));
  prueba('   y no se le lee Toast', !s.lecturas.some(r => /eq\.h&/.test(r)));
  prueba('Sync all cuenta sólo las de Toast', /Sync all · 2 locations/.test(w.document.getElementById('lhSync').textContent));
  C.cerrar();

  const m2 = montar({ sinEventos: true });
  m2.C.abrir(); await espera(20);
  prueba('sin eventos hoy, no hay caja Events', !tarjetas(m2.w)[0].querySelector('.m-lh-c.ev') && tarjetas(m2.w)[0].querySelector('.m-lh-cajas.dos'));
}

grupo('4. tocar una tarjeta');
{
  const { w, s, C } = montar();
  C.abrir(); await espera(20);
  tarjetas(w)[1].click();
  prueba('otra locación: se abre', s.activa === "Will's & Bill's");
  const m2 = montar(); m2.C.abrir(); await espera(20);
  tarjetas(m2.w)[0].click();
  prueba('la de aquí: sólo cierra', m2.s.activa === null && !m2.C.abierta());
}

grupo('5. ↻ y Sync all');
{
  const { w, s, C } = montar();
  C.abrir(); await espera(20);
  s.llamadas = []; s.activa = null;
  tarjetas(w)[0].querySelector('[data-sync]').click();
  prueba('↻ no abre la locación', s.activa === null && C.abierta());
  await espera(20);
  const sy = s.llamadas.filter(x => x.a === 'sync');
  prueba('↻ sincroniza ESA locación, con el día de hoy', sy.length === 1 && sy[0].pa.locationId === 'a' && sy[0].pa.businessDate === '20261202', JSON.stringify(sy));
  prueba('   y, siendo la de aquí, avisa a la app', s.eventos.includes('toastSalesUpdated'));

  s.llamadas = []; s.eventos = [];
  w.document.getElementById('lhSync').click();
  await espera(30);
  const ids = s.llamadas.filter(x => x.a === 'sync').map(x => x.pa.locationId).sort();
  prueba('Sync all: las dos con Toast, Harvest no', ids.join() === 'a,b', ids.join());
  prueba('   un fallo dice lo que contestó el servidor', /Sync failed · You don’t have access/.test(tarjetas(w)[1].textContent), tarjetas(w)[1].textContent);
  prueba('   y el botón vuelve', /Sync all · 2/.test(w.document.getElementById('lhSync').textContent) && !w.document.getElementById('lhSync').disabled);
}

grupo('6. orden de carga y CSS');
{
  const html = leer('index.html');
  const pos = (f) => html.indexOf('src="src/' + f);
  prueba('después de locaciones-hoy y mobile-locations', pos('mobile-cambiar-locacion.js') > pos('locaciones-hoy.js') && pos('mobile-cambiar-locacion.js') > pos('mobile-locations.js') && pos('locaciones-hoy.js') > 0);
  const css = leer('styles/mobile-app.css');
  prueba('.m-lhoy esconde lo de debajo, como Counts', /body:has\(#mScreens > :is\([^)]*\.m-lhoy[^)]*\)\) #mScreens > \.m-screen/.test(css));
  prueba('#lhSync en el cristal azul de Done y fijo en su sitio', /#mScreens :is\(#mRoDone[^)]*#lhSync\)/.test(css) && /#mScreens :is\(#mTxGo, #mqMain, #moAcc[^)]*#lhSync\) \{/.test(css));
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
})();
