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
 *   10. Net sales dice contra qué año va ("vs 2025") y, sin ese año
 *      cargado, "2025 not loaded" (Axel, 2026-12-26).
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
  const dom = new JSDOM(op.cuerpo || '<!doctype html><body><div id="mScreens"></div></body>', { runScripts: 'outside-only', virtualConsole: vc });
  const w = dom.window;
  if (op.cuerpo) w.matchMedia = () => ({ matches: true });
  const s = { lecturas: [], llamadas: [], activa: null, eventos: [], banda: null };
  w.BARSTOCK_CONFIG = { LOCATION_NAME: 'The Crown Tavern' };
  w.BarStockToastUsage = { diaDeNegocio: () => HOY };
  w.BarStockBarPackages = { locacionDe: (n) => /crown/i.test(n) ? 15361 : null };
  // Los eventos salen de la tabla que llena el servidor (migración 050),
  // no de TripleSeat (2026-12-02).
  w.BarStockRest = { leerTodo: async (r) => {
    s.lecturas.push(r); if (op.lento) await new Promise(() => {});
    if (/^tripleseat_sync/.test(r)) return [{ fetched_at: '2026-12-01T11:00:00Z' }];
    if (/^tripleseat_events/.test(r)) return op.sinEventos || !/ts_location=eq\.15361/.test(r) ? [] : [{ dia: HOY, estado: 'DEFINITE', invitados: 40, contrato: 1950 }];
    // Las parejas del año pasado se piden aparte (business_date=in.(…)).
    if (/business_date=in\./.test(r)) return /eq\.a&/.test(r) ? op.anoPasado || [] : [];
    return /eq\.a&/.test(r) ? [fila] : [];
  } };
  w.BarStockDevPanel = { llamar: async (p, a, pa) => {
    s.llamadas.push({ p, a, pa });
    return pa.locationId === 'b' ? { ok: false, error: 'You don’t have access to that location.' } : { ok: true };
  } };
  w.BarStockEvents = { emit: (n, d) => s.eventos.push(n) };
  if (op.sinDinero) w.BarStockGuest = { activo: () => true, puede: (k) => k !== 'ver_dinero' };
  w.BarStockLocationAccess = {
    getActiveLocationName: () => 'The Crown Tavern',
    setActiveLocationName: (n) => { s.activa = n; },
    getAllowedLocations: async () => (s.pedidas = (s.pedidas || 0) + 1) && [
      { locationId: 'b', name: "Will's & Bill's", toastRestaurantGuid: 'g2' },
      { locationId: 'a', name: 'The Crown Tavern', toastRestaurantGuid: 'g1' },
      { locationId: 'h', name: 'Harvest Seasonal', toastRestaurantGuid: null }] };
  w.BarStockMobile = { enBanda: (t, sub) => { s.banda = t; s.sub = sub; }, alVolverBanda() {}, alIrse: () => () => {}, sinPestana() {}, salirBanda() { s.banda = null; } };
  if (op.home) w.BarStockMobileHome = { locaciones: () => [
    { locationId: 'a', name: 'The Crown Tavern', toastRestaurantGuid: 'g1' },
    { locationId: 'h', name: 'Harvest Seasonal', toastRestaurantGuid: null }] };
  for (const f of ['src/mobile-locations.js', 'src/locaciones-hoy.js', 'src/ventas-ano.js', 'src/mobile-cambiar-locacion.js']) w.eval(leer(f));
  return { w, s, C: w.BarStockMobileCambiar };
}
const tarjetas = (w) => [...w.document.querySelectorAll('.m-lh-car:not(.m-lh-sem)')];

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

grupo('3b. las tarjetas, dibujadas desde que se abre (Axel, 2026-12-02)');
{
  // "es raro entrar y que no haya nada y que después cargue solamente estas
  // tarjetitas y que después se agranden".
  const { w, s, C } = montar({ lento: true, home: true });
  C.abrir();
  const t = tarjetas(w);
  prueba('con la lista del Home: las tarjetas en el mismo pintado, sin pedirla otra vez', t.length === 2 && !s.pedidas && !/Loading…/.test(w.document.querySelector('.m-lhoy').textContent), (s.pedidas || 0) + ' lecturas · ' + t.length + ' tarjetas');
  prueba('mientras lee, la tarjeta ya lleva sus cajas, su barra y su leyenda', !!(t[0] && t[0].querySelector('.m-lh-cajas .m-lh-c.liq') && t[0].querySelector('.m-lh-barra')) && /Food & other/.test(t[0] ? t[0].textContent : ''));
  prueba('   con el brillo del Home donde irán las cifras', !!t[0] && t[0].querySelectorAll('.m-cf-esq').length >= 3 && /Reading…/.test(t[0].textContent));
  prueba('   y lo que no tiene Toast, su fila de siempre', !!t[1] && /No Toast here/.test(t[1].textContent) && !t[1].querySelector('.m-cf-esq'));
  C.cerrar();
  const m2 = montar({ lento: true });
  m2.C.abrir(); await espera(20);
  prueba('sin la del Home, la lee una vez', m2.s.pedidas === 1);
  m2.C.cerrar(); m2.C.abrir();
  prueba('   y al volver a abrir no la pide: las tarjetas salen al momento', m2.s.pedidas === 1 && tarjetas(m2.w).length === 3, m2.s.pedidas + ' lecturas');
  const css = leer('styles/mobile-app.css');
  prueba('las cajas, del alto de la de Events (no crece al llegar)', /\.m-lh-cajas > \.m-lh-c \{[^}]*min-height: calc\(var\(--m-meta\) \* 1\.3 \* 3/.test(css));
}

grupo('3c. la cifra entera, más chica sólo si no cabe (Axel, 2026-12-19)');
{
  // "Las cifras del principio no se muestran completas": $101,5… en Crown
  // y $160,3… en Jockey. Lámina "Net sales that fits", A.
  const { w, C } = montar();
  C.abrir();
  await espera(20);
  const t = tarjetas(w);
  const bs = t[0] ? Array.from(t[0].querySelectorAll('.m-lh-cajas .m-lh-c > b')) : [];
  const anchoDe = (b) => parseFloat(b.style.getPropertyValue('--ancho'));
  prueba('cada cifra lleva lo que mide (--ancho)', bs.length === 3 && bs.every(b => anchoDe(b) > 0), bs.map(b => b.getAttribute('style')).join(' | '));
  // "$4,100": $ .463 + cuatro cifras de .54 + la coma .233, con un 2 % más.
  const net = bs[0];
  prueba('   y es la suma de sus letras en em', !!net && net.textContent === '$4,100' && Math.abs(anchoDe(net) - (0.463 + 4 * 0.54 + 0.233) * 1.02) < 0.002, net ? anchoDe(net) : 'sin cifra');
  const css = leer('styles/mobile-app.css');
  prueba('la caja mide su ancho (container-type) y la cifra se queda con lo menor', /\.m-lh-c \{[^}]*container-type: inline-size;/.test(css) &&
    /\.m-lh-c b \{[^}]*font-size: min\(calc\(var\(--m-figure\) \* \.9\), calc\(100cqi \/ var\(--ancho, 1\)\)\);/.test(css));
  // La cuenta de la captura de Axel (iPhone de 440 pt, su letra grande:
  // la cifra a 28.9 px; la caja deja 101 px de texto). Seis cifras no
  // cabían; con la regla, entran justas, y cinco siguen a su tamaño.
  const em = (s) => (Array.from(s).reduce((a, ch) => a + ({ '$': 0.463, ',': 0.233 }[ch] || 0.54), 0)) * 1.02;
  prueba('   $101,523 a 28.9 px no cabía en 101 px; con la regla, sí', em('$101,523') * 28.9 > 101 && Math.min(28.9, 101 / em('$101,523')) * em('$101,523') <= 101.0001);
  prueba('   $26,542 se queda a su tamaño', Math.min(28.9, 101 / em('$26,542')) === 28.9);
  C.cerrar();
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

grupo('8. días y semanas de antes (lámina "Locations · past days", C)');
{
  // Miércoles 2 de diciembre: la semana va del lunes 30 al domingo 6.
  const { w, s, C } = montar();
  C.abrir();
  await espera(20);
  const sem = () => w.document.querySelector('.m-lh-sem');
  const barras = () => [...w.document.querySelectorAll('.m-lh-sem .m-ts-b')];
  const crown = () => tarjetas(w)[0];
  prueba('arriba, la semana con sus siete barras', sem() && barras().length === 7 && sem() === w.document.querySelector('.m-lhoy').firstElementChild);
  prueba('   hoy elegido (lo de siempre), lo que no llega apagado', barras()[2].classList.contains('on') && barras().slice(3).every(b => b.classList.contains('fut')) &&
    /Today/.test(sem().querySelector('.m-ts-d').textContent));
  prueba('   en medio, la semana y el total de todas', /This week · \$4,100/.test(sem().querySelector('[data-lsemt]').textContent), sem().querySelector('[data-lsemt]').textContent);
  prueba('   la semana siguiente no existe todavía: › apagada', sem().querySelector('[data-lsem="1"]').disabled && !sem().querySelector('[data-lsem="-1"]').disabled);
  prueba('de entrada, hoy como siempre', s.sub === 'Today, up to each sync' && /Today · synced/.test(crown().textContent));

  sem().querySelector('[data-lsemt]').click();
  prueba('tocar la semana: cada tarjeta, SU semana', /This week · synced/.test(crown().textContent) && /\$4,100/.test(crown().textContent) &&
    sem().querySelector('[data-lsemt]').classList.contains('on') && !barras().some(b => b.classList.contains('on')), crown().textContent);
  prueba('   y la banda lo dice', /This week/.test(s.sub), s.sub);

  barras()[1].click();
  prueba('tocar un día pasado: ese día en cada tarjeta', barras()[1].classList.contains('on') && /No Toast sales loaded for that day/.test(crown().textContent), crown().textContent);
  prueba('   sin ↻ (ya está cargado) y la banda con el día', !crown().querySelector('[data-sync]') && /Dec 1/.test(s.sub), s.sub);
  prueba('   y no abre la locación', s.activa === null);
  barras()[1].click();
  prueba('el mismo día otra vez: la semana', !barras().some(b => b.classList.contains('on')) && sem().querySelector('[data-lsemt]').classList.contains('on'));

  s.lecturas = [];
  sem().querySelector('[data-lsem="-1"]').click();
  await espera(20);
  prueba('‹: la semana de antes, leída hasta su domingo', s.lecturas.some(x => /location_id=eq\.a&business_date=gte\.2026-09-28&business_date=lte\.2026-11-29/.test(x)), s.lecturas.join(' | '));
  prueba('   con sus fechas y la semana entera en las tarjetas', /Nov 23 – 29/.test(sem().querySelector('[data-lsemt]').textContent) &&
    /No Toast sales loaded for that week/.test(crown().textContent) && !sem().querySelector('[data-lsem="1"]').disabled, crown().textContent);
  prueba('   sin ↻ en las tarjetas; Sync all sigue (hoy)', !crown().querySelector('[data-sync]') && !!w.document.getElementById('lhSync'));
  sem().querySelector('[data-lsem="1"]').click();
  await espera(20);
  prueba('›: de vuelta a la de hoy, con su ↻', /This week · \$4,100/.test(sem().querySelector('[data-lsemt]').textContent) && !!crown().querySelector('[data-sync]'));
  C.cerrar();
}

grupo('7. el escritorio: la píldora con el logo y la ventana en lista');
{
  const vc = new VirtualConsole();
  const dom = new JSDOM('<!doctype html><body class="dk"><div class="wrap"><div class="bs-header"><div class="bs-loc-wrap"><div class="bs-loc-chip" id="bsLocChip">' +
    '<span class="bs-loc-gdot"></span><span id="bsLocName">The Crown Tavern</span><i class="ti ti-chevron-down"></i></div>' +
    '<select id="headerLocationSelect" class="bs-loc-select"></select></div></div></div><div id="dkLado"></div></body>', { runScripts: 'outside-only', virtualConsole: vc });
  const w = dom.window;
  const s = { activa: null, llamadas: [], locs: 3 };
  w.matchMedia = () => ({ matches: true });
  w.BARSTOCK_CONFIG = { LOCATION_NAME: 'The Crown Tavern' };
  w.BarStockToastUsage = { diaDeNegocio: () => HOY };
  w.BarStockBarPackages = { locacionDe: (n) => /crown/i.test(n) ? 15361 : null };
  w.BarStockRest = { leerTodo: async (r) => { if (s.lento) await new Promise(() => {});
    if (/^tripleseat_sync/.test(r)) return [{ fetched_at: '2026-12-01T11:00:00Z' }];
    return /eq\.a&/.test(r) ? [fila] : []; } };
  w.BarStockDevPanel = { llamar: async (p, a, pa) => { s.llamadas.push({ p, a, pa }); return p === 'tripleseat' ? { ok: true, paginas: 1, eventos: [] } : { ok: true }; } };
  const todas = [{ locationId: 'a', name: 'The Crown Tavern', toastRestaurantGuid: 'g1' }, { locationId: 'b', name: "Will's & Bill's", toastRestaurantGuid: 'g2' },
    { locationId: 'h', name: 'Harvest Seasonal', toastRestaurantGuid: null }];
  w.BarStockLocationAccess = { getActiveLocationName: () => 'The Crown Tavern', setActiveLocationName: (n) => { s.activa = n; },
    getAllowedLocations: async () => { s.pedidas = (s.pedidas || 0) + 1; return todas.slice(0, s.locs); } };
  for (const f of ['src/mobile-locations.js', 'src/locaciones-hoy.js', 'src/ventas-ano.js', 'src/mobile-cambiar-locacion.js', 'src/desk-cambiar-locacion.js']) w.eval(leer(f));
  await espera(20); // jsdom aún está "loading": se monta con DOMContentLoaded
  const D = w.document, K = w.BarStockDeskCambiar;
  const chip = D.getElementById('bsLocChip');
  prueba('la píldora lleva el logo (y el nombre, escondido, sigue)', chip.classList.contains('con-logo') && /crown\.png/.test((chip.querySelector('.bs-loc-logo') || { style: {} }).style.backgroundImage) && D.getElementById('bsLocName'));
  prueba('el <select> de antes se quita (body.dkl-on)', D.body.classList.contains('dkl-on') && /body\.dk\.dkl-on \.bs-header \.bs-loc-select \{ display: none !important; \}/.test(leer('styles/desk-cambiar-locacion.css')));
  const clic = (el) => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
  let chipAbrio = false; chip.onclick = () => { chipAbrio = true; };
  clic(chip); await espera(30);
  prueba('tocar la píldora abre la ventana, y el clic no llega al chip (el select de antes)', K.abierta() && !chipAbrio && D.getElementById('dkCambia') && !D.getElementById('dkCambia').hidden);
  const filas = [...D.querySelectorAll('#dkCambia .dkl-fila')];
  prueba('una fila por locación, la de aquí primero y marcada', filas.length === 3 && filas[0].classList.contains('aqui') && /\$4,100/.test(filas[0].textContent), filas.map(f => f.textContent.slice(0, 30)).join(' | '));
  prueba('Harvest: "Open it", sin ↻', /Open it/.test(filas[2].textContent) && !filas[2].querySelector('[data-sync]'));
  prueba('sin nada hoy: lo dice', /Nothing from Toast yet today/.test(filas[1].textContent));
  s.llamadas = [];
  clic(D.getElementById('dklSync')); await espera(30);
  prueba('Sync all: las dos con Toast', s.llamadas.filter(x => x.a === 'sync').map(x => x.pa.locationId).sort().join() === 'a,b');
  D.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  prueba('Esc la cierra', !K.abierta());
  clic(chip); await espera(30);
  clic(D.body);
  prueba('un clic fuera la cierra', !K.abierta());
  clic(chip); await espera(30);
  clic(chip);
  prueba('la píldora otra vez la cierra', !K.abierta());
  clic(chip); await espera(30);
  clic(D.querySelectorAll('#dkCambia .dkl-fila')[1]);
  prueba('una fila abre esa locación', s.activa === "Will's & Bill's");
  prueba('la lista de la píldora sirve a la ventana: una sola lectura', s.pedidas === 1, s.pedidas + ' lecturas');
  // Las filas, dibujadas mientras lee (Axel, 2026-12-02).
  clic(chip); await espera(10);
  s.lento = true; clic(chip); await espera(10);
  const f0 = D.querySelector('#dkCambia .dkl-fila');
  prueba('mientras lee, la fila ya lleva sus celdas y el brillo, sin "Reading today…"', K.abierta() && f0 && f0.querySelectorAll('.m-cf-esq').length >= 3 && !/Reading today/.test(f0.textContent) && !!f0.querySelector('.dkl-barra'));
  prueba('   las filas, del alto de una con Events', /min-height: 90px/.test(leer('styles/desk-cambiar-locacion.css')) && /#dkCambia \.m-cf-esq \{/.test(leer('styles/desk-home.css')));
  clic(chip); s.lento = false;
  // La semana, también aquí (Axel, 2026-12-03: "ponlo en el escritorio
  // también"): el mismo controlador y el mismo HTML que el teléfono.
  clic(chip); await espera(30);
  const sem = () => D.querySelector('#dkCambia .dkl-sem');
  const barras = () => [...D.querySelectorAll('#dkCambia .dkl-sem .m-ts-b')];
  const f1 = () => D.querySelector('#dkCambia .dkl-fila');
  prueba('la semana arriba de las filas, con siete barras y hoy elegido', K.abierta() && sem() && barras().length === 7 && barras()[2].classList.contains('on') &&
    sem().nextElementSibling && sem().nextElementSibling.classList.contains('dkl-tit'));
  clic(sem().querySelector('[data-lsemt]'));
  prueba('tocar la semana: cada fila, su semana, y la ventana sigue abierta', K.abierta() && /This week · synced/.test(f1().textContent) &&
    /This week/.test(D.querySelector('#dkCambia .dkl-cab > span').textContent), f1().textContent);
  clic(barras()[1]);
  prueba('un día pasado: el suyo, sin ↻ y sin abrir la locación', K.abierta() && /No Toast sales loaded for that day/.test(f1().textContent) &&
    !f1().querySelector('[data-sync]') && !/tap/.test(f1().textContent) && s.activa === "Will's & Bill's", f1().textContent);
  clic(sem().querySelector('[data-lsem="-1"]')); await espera(30);
  prueba('‹: la semana de antes', K.abierta() && /Nov 23 – 29/.test(sem().querySelector('[data-lsemt]').textContent));
  prueba('   con sus estilos bajo #dkCambia (no los del teléfono)', /#dkCambia \.dkl-sem \.m-ts-b\.fut i/.test(leer('styles/desk-cambiar-locacion.css')));
  clic(chip);
  prueba('sin chocar con la sección Locations (#dkLoc)', !/id = 'dkLoc'/.test(leer('src/desk-cambiar-locacion.js')) && !/#dkLoc\b/.test(leer('styles/desk-cambiar-locacion.css')));
}

grupo('9. sin "Money": sólo las locaciones, sin tarjetas (Axel, 2026-12-03)');
{
  // "las locations que solo muestren la locacion, no tarjetas de ningun
  // tipo": ni ventas, ni la semana, ni Sync, ni eventos. Y no se leen.
  const { w, s, C } = montar({ sinDinero: true });
  C.abrir();
  await espera(20);
  const D = w.document;
  const t = tarjetas(w);
  prueba('una fila por locación, la de aquí primero y marcada', t.length === 3 && t[0].classList.contains('aqui') && /Crown/.test(t[0].textContent), t.map(x => x.textContent.slice(0, 20)).join(' | '));
  prueba('   sin cifras, sin cajas ni barra', !/\$/.test(D.querySelector('.m-lhoy').textContent) && !D.querySelector('.m-lhoy .m-lh-cajas, .m-lhoy .m-lh-barra, .m-lhoy .m-cf-esq'), D.querySelector('.m-lhoy').textContent);
  prueba('   sin la semana, sin Sync all ni ↻', !D.querySelector('.m-lh-sem, #lhSync, [data-sync]'));
  prueba('   sin "No Toast here" ni eventos', !/No Toast here|Events/.test(D.querySelector('.m-lhoy').textContent));
  prueba('no se lee Toast ni TripleSeat', !s.lecturas.some(r => /toast_sales|tripleseat/.test(r)), s.lecturas.join(' | '));
  prueba('la banda no habla de syncs', s.banda === 'Locations' && !/sync/i.test(s.sub || ''), s.sub);
  t[1].dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  prueba('tocar una la abre', !!s.activa && s.activa !== 'The Crown Tavern');
  C.cerrar();

  // El escritorio: la misma regla en su ventana.
  const m = montar({ sinDinero: true, cuerpo: '<!doctype html><body class="dk"><div class="wrap"><div class="bs-header"><div class="bs-loc-wrap">' +
    '<div class="bs-loc-chip" id="bsLocChip"><span id="bsLocName">The Crown Tavern</span></div></div></div></div><div id="dkLado"></div></body>' });
  const w2 = m.w;
  w2.eval(leer('src/desk-cambiar-locacion.js'));
  await espera(20);
  const D2 = w2.document;
  w2.BarStockDeskCambiar.abrir([
    { locationId: 'a', name: 'The Crown Tavern', toastRestaurantGuid: 'g1' },
    { locationId: 'b', name: "Will's & Bill's", toastRestaurantGuid: 'g2' }]);
  await espera(20);
  const filas = [...D2.querySelectorAll('#dkCambia .dkl-fila')];
  const txt = (D2.getElementById('dkCambia') || { textContent: '' }).textContent;
  prueba('escritorio: una fila por locación, sin cifras', filas.length === 2 && filas[0].classList.contains('aqui') && !/\$/.test(txt), txt);
  prueba('   sin la semana, sin títulos de columnas, sin Sync', !D2.querySelector('#dkCambia .dkl-sem, #dkCambia .dkl-tit, #dkCambia [data-sync]') && D2.getElementById('dklSync').hidden);
  prueba('   la cabeza no habla de syncs', !/sync/i.test(D2.querySelector('#dkCambia .dkl-cab > span').textContent));
  prueba('   y no se lee Toast', !m.s.lecturas.some(r => /toast_sales|tripleseat/.test(r)));
}

grupo('10. Net sales contra el año pasado, y contra qué año (Axel, 2026-12-26)');
{
  // "Contra qué periodo está comparando en ese dato?": la píldora no lo
  // decía. El miércoles 2 de diciembre va con el miércoles 3 de 2025.
  const antes = (food) => [{ business_date: '2025-12-03', closed: true, complete: true, fetched_at: 'x', totals: { cats: { Food: cat({ 12: food, 20: 9000 }) } } }];
  const caja = async (op) => { const m = montar(op); m.C.abrir(); await espera(20); const x = tarjetas(m.w)[0].querySelector('.m-lh-c'); m.C.cerrar(); return x; };
  const sube = await caja({ anoPasado: antes(3280) });
  prueba('arriba: la píldora verde y "vs 2025", a la hora del Sync', /↗25% vs 2025/.test(sube.textContent) && !!sube.querySelector('.m-lh-ano .m-lh-pil.up'), sube.textContent);
  const baja = await caja({ anoPasado: antes(8200) });
  prueba('abajo: la roja', /↘50% vs 2025/.test(baja.textContent) && !!baja.querySelector('.m-lh-pil.dn'), baja.textContent);
  const igual = await caja({ anoPasado: antes(4100) });
  prueba('igual: "= 2025"', /= 2025/.test(igual.textContent) && !!igual.querySelector('.m-lh-pil.eq'), igual.textContent);
  const falta = await caja({});
  prueba('sin ese día cargado: "2025 not loaded", sin píldora', /2025 not loaded/.test(falta.textContent) && !falta.querySelector('.m-lh-pil'), falta.textContent);
  prueba('nada dice ya "= usual"; el usual de licor y vino se queda', !/= usual/.test(leer('src/mobile-cambiar-locacion.js') + leer('src/desk-cambiar-locacion.js')) &&
    /<em>usual /.test(leer('src/mobile-cambiar-locacion.js')) && /<em>usual /.test(leer('src/desk-cambiar-locacion.js')));
  prueba('el escritorio pinta la misma línea, no otra cuenta', /M\.contraAno\(t\.ano, 'dkl'\)/.test(leer('src/desk-cambiar-locacion.js')) && /#dkCambia \.dkl-ano \{/.test(leer('styles/desk-cambiar-locacion.css')));
  prueba('en un renglón: se achica en vez de partir, y la caja no crece', /\.m-lh-ano \{[^}]*white-space: nowrap;[^}]*font-size: min\(var\(--m-meta\), calc\(\(100cqi - 12px\) \/ var\(--ancho, 7\.7\)\)\)/.test(leer('styles/mobile-app.css')));
}

grupo('6. orden de carga y CSS');
{
  const html = leer('index.html');
  const pos = (f) => html.indexOf('src="src/' + f);
  prueba('después de locaciones-hoy y mobile-locations', pos('mobile-cambiar-locacion.js') > pos('locaciones-hoy.js') && pos('mobile-cambiar-locacion.js') > pos('mobile-locations.js') && pos('locaciones-hoy.js') > 0);
  const css = leer('styles/mobile-app.css');
  prueba('.m-lhoy esconde lo de debajo, como Counts', /body:has\(#mScreens > :is\([^)]*\.m-lhoy[^)]*\)\) #mScreens > \.m-screen/.test(css));
  // Axel, 2026-12-02: "esa barra debería desaparecer y todo lo de
  // locaciones debería ser a pantalla completa". Sin las pestañas, Sync all
  // baja a donde estaban.
  prueba('con Locations abierta, las pestañas y su suelo se esconden', /body:has\(#mScreens > \.m-lhoy\) :is\(#mTabs, #mFloor\) \{ visibility: hidden; \}/.test(css));
  prueba('Sync all baja al borde sin las pestañas', /#mScreens > \.m-lhoy #lhSync \{ bottom: calc\(env\(safe-area-inset-bottom, 0px\) \+ 14px\); \}/.test(css));
  prueba('el escritorio, tras desk-search y con su hoja', pos('desk-cambiar-locacion.js') > pos('desk-search.js') && pos('desk-cambiar-locacion.js') > pos('mobile-cambiar-locacion.js') && /styles\/desk-cambiar-locacion\.css\?v=/.test(html));
  prueba('#lhSync en el cristal azul de Done y fijo en su sitio', /#mScreens :is\(#mRoDone[^)]*#lhSync\)/.test(css) && /#mScreens :is\(#mTxGo, #mqMain, #moAcc[^)]*#lhSync\) \{/.test(css));
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
})();
