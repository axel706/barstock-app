#!/usr/bin/env node
/*
 * ── Atrás desde la ficha de un producto: a donde se estaba ───────────
 *
 * Axel, 2026-12-25: "Si entro al detallado desde un artículo en la
 * pantalla Trends, el botón atrás debería regresarme a ese artículo en
 * Trends, y en su lugar me regresa a la pantalla Do we have con una
 * búsqueda en blanco". La ficha vive en Buscar: quien la abre desde fuera
 * (abrirItem) pasaba por allí y nadie recordaba de dónde venía.
 *
 * Con el armazón, Buscar, Trends, Orders y More DE VERDAD:
 *   1. De Trends (las dos pestañas): la misma pestaña, el mismo sitio, y
 *      el atrás de Trends sigue siendo el suyo. Con la banda y con el
 *      gesto del borde.
 *   2. De cualquier otra pantalla, igual: lo rodado, dentro también.
 *   3. De la búsqueda, a la búsqueda, con lo escrito.
 *   4. Una pestaña lleva a la suya, y no deja nada pendiente.
 *   5. Trends desde la orden de un proveedor vuelve a esa orden; desde un
 *      aviso, a lo que hubiera, nunca a una búsqueda en blanco.
 * Los números son inventados.
 *
 *   node tools/test-volver-ficha.js
 */
const path = require('path');
const fs = require('fs');
const { JSDOM } = require('jsdom');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);
const esperar = (ms) => new Promise(r => setTimeout(r, ms));

const N = 57, LUNES = '2026-12-21';
const mesDe = (i) => new Date(Date.parse(LUNES + 'T12:00:00Z') + ((i - N) * 7 + 3) * 864e5).getUTCMonth();
const D10 = (xs) => xs.map(x => Math.round(x * 10));
const serie = (f) => D10(Array.from({ length: N }, (_, i) => f(i)));
const TRENDS = { v: 1, toast: { lunes: LUNES, dias: Array(N).fill(7) }, conteo: null, usos: [], ventas: [
  { p: 'House Vodka', w: serie(() => 100), m: D10(Array(12).fill(20)) },
  { p: 'Bulleit Bourbon', w: serie(i => (i === N - 1 ? 3.7 : i === N - 2 ? 2.2 : 0.7 + (i % 2) * 0.2)), m: D10(Array(12).fill(0.6)) },
  { p: 'Aperol Aperitivo', w: serie(i => ([3, 4, 5, 6].includes(mesDe(i)) ? 1.6 : 0.5) + (i % 2) * 0.2), m: D10(Array(12).fill(0.2)) }] };

async function telefono() {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/', runScripts: 'outside-only' });
  const w = dom.window;
  w.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  w.y = 0;
  Object.defineProperty(w, 'scrollY', { get: () => w.y });
  w.scrollTo = (o) => { w.y = o && typeof o === 'object' ? o.top || 0 : 0; };
  w.CSS = { escape: (s) => String(s) };
  w.BarStockEvents = { on() {}, emit() {} };
  w.fetch = async () => ({ ok: true, status: 200, json: async () => [{ trends: TRENDS }] });
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://sb.test', SUPABASE_KEY: 'k', LOCATION_NAME: 'Test Tavern' };
  w.BarStockInventoryCloud = { fetchLocationId: async () => 'loc-1' };
  w.state = { master: ['Bulleit Bourbon', 'Aperol Aperitivo', 'House Vodka'].map(item =>
    ({ item, vendor: 'LOOP', category: 'Liquor', onHand: 2, suggested: 2, toOrder: 1, value: 30, orderOverride: '', code: '', bottleSizeMl: 750 })) };
  w.normalizeName = (s) => String(s || '').toLowerCase();
  w.parAdjustments = new Map();
  w.BarStockZones = { lista: () => [], cargar: async () => {}, activas: () => false, donde: async () => null };
  w.supportsManualFinalOrder = () => true;
  w.getEffectiveOrder = (r) => (r.orderOverride !== '' ? Number(r.orderOverride) : r.toOrder);
  w.getActiveVendors = () => ['LOOP'];
  w.isRowPlaced = () => false;
  w.getOrderRowsForVendor = (x) => w.state.master.filter(r => r.vendor === x);
  w.computeOrderSubtotal = () => 0;
  w.updateFinalOrder = () => {};
  w.BarStockVendorDefaults = { getDefaults: async () => ({}) };
  w.BarStockSugerencia = { preparar: async () => {}, antes: () => null, ventana: () => ({ desde: '2026-12-29', hasta: '2027-01-05' }),
    para: (r, a, sem) => ({ pedir: 1, uso: 1, semanal: 1, texto: 'to last', pedirCon: sem == null ? undefined : 3 }) };
  for (const f of ['dialog', 'bottle-profiles', 'product-hero', 'mobile-shell', 'tendencias', 'mobile-search', 'mobile-trends', 'sugerido', 'mobile-orders', 'mobile-tabs']) w.eval(leer('src/' + f + '.js'));
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  const M = w.BarStockMobile;
  // Una pantalla cualquiera, con una lista que rueda por dentro y que se
  // repinta entera, como Home e Inventory.
  w.vistas = 0;
  const lista = (h) => { h.innerHTML = '<div><p>Home</p><div class="rueda">lista</div></div>'; };
  M.register({ id: 'home', icon: 'ti-home', label: 'Home', tab: true, orden: 1, mount: lista, show(h) { w.vistas++; lista(h); }, refrescar: lista });
  await w.BarStockTendencias.cargar({ ahora: Date.parse('2026-12-25T15:00:00Z') });
  M.ir('home');
  const x = { w, M,
    S: w.BarStockMobileSearch,
    caja: (id) => w.document.querySelector('.m-screen[data-screen="' + id + '"]'),
    ficha: () => w.document.querySelector('.m-screen[data-screen="search"] > .m-ed'),
    activa: () => [...w.document.querySelectorAll('.m-screen.on')].map(c => c.dataset.screen).join(),
    banda: () => (w.document.getElementById('mBand').classList.contains('m-en-seccion') ? w.document.querySelector('#mBand .m-band-seccion').textContent : null),
    atras: () => w.document.getElementById('mBandAtras').click(),
    // El dedo desde el borde izquierdo, con los eventos de verdad.
    gesto() {
      const t = (tipo, cx) => { const e = new w.Event(tipo, { bubbles: true, cancelable: true }); const p = [{ clientX: cx, clientY: 300 }];
        e.touches = tipo === 'touchend' ? [] : p; e.changedTouches = p; return e; };
      const el = x.caja(x.M.activa());
      el.dispatchEvent(t('touchstart', 5)); el.dispatchEvent(t('touchmove', 60)); el.dispatchEvent(t('touchmove', 200)); el.dispatchEvent(t('touchend', 200));
    } };
  return x;
}
const pestana = (x) => x.caja('trends').querySelector('[data-tab].on').dataset.tab;

(async () => {

for (const [tab, item, nombre] of [['sube', 'Bulleit Bourbon', 'Rising now'], ['temp', 'Aperol Aperitivo', 'Seasons']]) {
  grupo('de Trends, ' + nombre);
  for (const como of ['atras', 'gesto']) {
    const x = await telefono();
    x.M.ir('more'); x.w.y = 90;
    x.w.BarStockMobileTrends.abrir();
    x.caja('trends').querySelector('[data-tab="' + tab + '"]').click();
    x.w.y = 640;
    x.caja('trends').querySelector('[data-abrir="' + item + '"]').click();
    const abierta = !!x.ficha() && x.activa() === 'search' && x.w.y === 0;
    x[como]();
    prueba((como === 'atras' ? 'con el botón' : 'con el gesto del borde') + ': a Trends, en ' + nombre + ' y en el mismo artículo',
      abierta && x.activa() === 'trends' && !x.ficha() && pestana(x) === tab && x.w.y === 640 && x.banda() === 'Trends',
      JSON.stringify([abierta, x.activa(), pestana(x), x.w.y, x.banda()]));
    x.atras();
    prueba('…y el atrás de Trends sigue yendo a More, donde estaba', x.activa() === 'more' && x.w.y === 90 && x.banda() === null, x.activa() + ' ' + x.w.y);
  }
}

grupo('de otra pantalla');
{
  const x = await telefono();
  x.w.y = 300; x.caja('home').querySelector('.rueda').scrollTop = 120; x.caja('home').querySelector('.rueda').scrollLeft = 45;
  const vistas = x.w.vistas;
  x.S.abrirItem('Aperol Aperitivo');
  x.atras();
  const r = x.caja('home').querySelector('.rueda');
  prueba('vuelve a ella, con lo rodado fuera y dentro', x.activa() === 'home' && x.w.y === 300 && r.scrollTop === 120 && r.scrollLeft === 45, JSON.stringify([x.activa(), x.w.y, r.scrollTop, r.scrollLeft]));
  prueba('repintada, sin empezarla de cero (show)', x.w.vistas === vistas);
  prueba('la pestaña, encendida', x.w.document.querySelector('#mTabs .m-tab.on').dataset.m === 'home');
  let alVolver = 0;
  x.S.abrirItem('Aperol Aperitivo', { alVolver: () => { alVolver++; } });
  x.atras();
  prueba('quien estaba encima (Toast) se vuelve a poner, una vez', alVolver === 1 && x.activa() === 'home');
}

grupo('de la búsqueda, a la búsqueda');
{
  const x = await telefono();
  // Antes, una ficha desde fuera: no puede dejar nada pendiente.
  x.S.abrirItem('Aperol Aperitivo'); x.M.ir('home');
  x.M.ir('search');
  prueba('sin ficha, el gesto no tiene a dónde ir', x.caja('search') && !x.ficha() && (x.gesto(), x.activa() === 'search'));
  const inp = x.caja('search').querySelector('#msInput');
  inp.value = 'bulleit'; inp.dispatchEvent(new x.w.Event('input'));
  const fila = x.caja('search').querySelector('#msList [data-i], #msList .m-fic, #msList .m-res');
  fila.click();
  const abierta = !!x.ficha();
  x.atras();
  prueba('la lista, con lo escrito', abierta && !x.ficha() && x.activa() === 'search' && inp.value === 'bulleit' && /Bulleit/.test(x.caja('search').querySelector('#msList').textContent), JSON.stringify([abierta, x.activa(), inp.value]));
}

grupo('una pestaña lleva a la suya');
{
  const x = await telefono();
  x.w.BarStockMobileTrends.abrir();
  x.caja('trends').querySelector('[data-abrir="Bulleit Bourbon"]').click();
  x.w.document.querySelector('#mTabs .m-tab[data-m="orders"]').click();
  prueba('Orders, no Trends', x.activa() === 'orders');
}

grupo('Trends desde la orden, y desde un aviso');
{
  const x = await telefono();
  x.M.ir('orders');
  x.caja('orders').querySelector('.m-ordv').click(); await esperar(20);
  const banda = x.banda();
  x.w.y = 220;
  x.caja('orders').querySelector('[data-trver]').click();
  prueba('"in Trends ›" abre Trends', x.activa() === 'trends');
  x.caja('trends').querySelector('[data-abrir="Bulleit Bourbon"]').click();
  x.atras();
  x.atras();
  prueba('ficha, Trends y la misma orden, con su nombre y su atrás', x.activa() === 'orders' && x.w.y === 220 && x.banda() === banda && !!banda && !!x.caja('orders').querySelector('.m-ord-tr-b'), JSON.stringify([x.activa(), x.w.y, x.banda(), banda]));
}
{
  const x = await telefono();
  x.S.abrirItem('Aperol Aperitivo');          // desde el Home
  x.w.BarStockMobileTrends.abrir();           // y llega el aviso del lunes
  x.atras();
  prueba('un aviso con una ficha abierta: atrás no cae en la búsqueda en blanco', x.activa() === 'home', x.activa());
}
{
  const x = await telefono();
  x.M.ir('more');
  x.w.BarStockMobileTrends.abrir();
  x.caja('trends').querySelector('[data-abrir="Bulleit Bourbon"]').click();
  x.w.BarStockMobileTrends.abrir();
  x.atras();
  prueba('…y si la ficha era de Trends, atrás sale a More', x.activa() === 'more', x.activa());
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
})();
