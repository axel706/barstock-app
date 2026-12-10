#!/usr/bin/env node
/*
 * ── El Home del teléfono no se rehace si no cambió nada ─────────────
 *
 * 2026-12-10. refresh() llega por muchos caminos (el LIVE, Toast, las
 * entregas, los eventos, la firma de vigilar…) y cada uno rehacía el
 * Home entero. Medido al arrancar: 16 veces en dos segundos, 10 con el
 * mismo HTML. Cada una tiraba el carrusel a la primera tarjeta y hacía
 * medir la pantalla a band-dock.
 *
 * Lo que se protege:
 *   1. Un refresh sin cambios no toca el armazón (mismos elementos) ni
 *      vuelve a enganchar la banda.
 *   2. Los botones de las tarjetas llaman a las funciones de la vuelta
 *      NUEVA, no a las de cuando se pintó.
 *   3. Si algo cambió, se rehace. Y si alguien vació la pantalla,
 *      también, aunque el HTML saliera igual.
 *
 *   node tools/test-home-sin-repintar.js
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
const MIN = 60000;

function entorno() {
  const w = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/' }).window;
  global.window = w; global.document = w.document;
  w.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  w.state = { master: [{ item: 'A', vendor: 'ACME', onHand: 4, bottleSizeMl: 750, toOrder: 1 }] };
  w.BarStockWeeklyCycle = {
    estado: () => 'done', resetAt: () => '2026-11-02T08:00:00Z', fmtDate: () => 'Nov 2',
    edadCiclo: () => 2 * 86400000, cicloViejo: () => false, diasDeCalendario: () => 2,
    pausado: () => true, abandonado: () => false, hace: (ms) => Math.round(ms / MIN) + ' min'
  };
  w.BarStockZones = { lista: () => [], activas: () => false, paraPasada: () => '' };
  w.vendedores = ['ACME'];
  w.getActiveVendors = () => w.vendedores;
  w.getOrderRowsForVendor = () => [{ item: 'A', finalOrder: 2, price: 10 }];
  w.computeOrderSubtotal = () => 20; w.isRowPlaced = () => false;
  w.BARSTOCK_CONFIG = {}; w.BarStockToast = { show() {} };
  w.idas = [];
  w.BarStockMobile = { ir: (a, b) => w.idas.push([a, b]) };
  w.enganches = 0;
  w.BarStockBandDock = { enganchar: () => { w.enganches++; }, fijar() {}, actualizar() {}, medir() {} };
  new Function(leer('src/mobile-home.js'))();
  const host = w.document.createElement('div');
  host.className = 'm-screen on'; host.setAttribute('data-screen', 'home');
  w.document.body.appendChild(host);
  return { w, host, H: w.BarStockMobileHome };
}

grupo('1 · un refresh sin cambios no toca la página');
{
  const { w, host, H } = entorno();
  H.render(host);
  const rail = host.querySelector('#mhRail'), bus = host.querySelector('#mhSearch');
  const tarjeta = host.querySelector('.m-hero');
  prueba('hay Home pintado', !!rail && !!bus && !!tarjeta);
  const e0 = w.enganches;
  H.refresh(); H.refresh(); H.refresh();
  prueba('el carrusel es el MISMO elemento (no vuelve a la primera tarjeta)', host.querySelector('#mhRail') === rail);
  prueba('y su tarjeta también', host.querySelector('.m-hero') === tarjeta);
  prueba('la barra de búsqueda, la misma', host.querySelector('#mhSearch') === bus);
  prueba('band-dock no se vuelve a enganchar', w.enganches === e0, (w.enganches - e0) + ' enganches de más');
  prueba('las cifras y las pestañas siguen ahí', !!host.querySelector('#mhCifras') && host.querySelectorAll('#mhTabs [data-tab]').length >= 2);
}

grupo('2 · los botones usan las tarjetas de la vuelta nueva');
{
  const { w, host, H } = entorno();
  H.render(host);
  const rail = host.querySelector('#mhRail');
  const boton = () => Array.from(host.querySelectorAll('[data-go], [data-go2], [data-go3], [data-gob3], [data-pv]'));
  const antes = boton().map(b => b.onclick);
  prueba('hay botones atados', antes.length > 0 && antes.every(f => typeof f === 'function'), antes.length + ' botones');
  H.refresh();
  const despues = boton().map(b => b.onclick);
  prueba('el armazón no cambió', host.querySelector('#mhRail') === rail);
  prueba('pero cada botón lleva una función nueva', despues.length === antes.length && despues.every((f, i) => f !== antes[i]));
}

grupo('3 · si algo cambió, se rehace');
{
  const { w, host, H } = entorno();
  H.render(host);
  const rail = host.querySelector('#mhRail');
  const e0 = w.enganches;
  const html0 = rail.innerHTML;
  w.vendedores = ['ACME', 'BRAVO', 'CHARLIE'];
  H.refresh();
  prueba('con otro contenido, el carrusel es nuevo', host.querySelector('#mhRail') !== rail && host.querySelector('#mhRail').innerHTML !== html0);
  prueba('y band-dock se engancha a lo nuevo', w.enganches === e0 + 1);

  const rail2 = host.querySelector('#mhRail');
  host.innerHTML = '';
  H.refresh();
  prueba('una pantalla vaciada por otro se vuelve a pintar aunque el HTML salga igual', !!host.querySelector('#mhRail') && host.querySelector('#mhRail') !== rail2);

  const cif = host.querySelector('#mhCifras');
  w.vendedores = ['ACME'];
  H.refresh();
  prueba('al rehacer, las cifras se conservan (no parpadean)', host.querySelector('#mhCifras') === cif);
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
