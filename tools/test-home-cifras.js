#!/usr/bin/env node
/*
 * ── Home: las tres cifras ────────────────────────────────────────────
 *
 * Axel, 2026-11-12, sobre lámina. Sustituyen al par "Spent this cycle /
 * On the shelf". Lo que se protege:
 *
 *   1. Tres cifras, en este orden: On the shelf, Sold yesterday, Spent
 *      this cycle. Cada una con título, número, una línea y su botón.
 *   2. Sold yesterday es el Net sales de ayer (toast-sales), y vender
 *      más se pinta en VERDE (las clases .m-up/.m-down son del gasto y
 *      van al revés). Su botón es Sync: carga lo vendido HOY (ver
 *      "el Sync de Sold", abajo).
 *   3. Sin Toast, no hay Sold yesterday: quedan dos.
 *   4. Spent this cycle dice desde cuándo; su botón Sync sincroniza
 *      MarginEdge y abre la hoja con lo que decía la tarjeta.
 *   5. Con algo que arreglar se pone ámbar, dice cuántos y el botón es
 *      Review, que abre la hoja SIN sincronizar.
 *   6. Las cifras van fuera del bloque que acopla band-dock (el saludo
 *      y la búsqueda): el header no cambia.
 *
 *   node tools/test-home-cifras.js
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
const esperar = ms => new Promise(r => setTimeout(r, ms));

const HOY = '2026-11-11';
const sumar = (d, k) => new Date(new Date(d + 'T12:00:00Z').getTime() + k * 864e5).toISOString().slice(0, 10);

async function entorno(o) {
  o = o || {};
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/' });
  const w = dom.window;
  global.window = w; global.document = w.document;
  global.CustomEvent = w.CustomEvent;
  w.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  new Function(leer('src/events.js'))();
  new Function(leer('src/dialog.js'))();
  w.state = { master: [{ item: "Tito's", vendor: 'LOOP', onHand: 4, suggested: 8, value: 25 },
    { item: 'Kahlua', vendor: 'SOUTHERN', onHand: 1201.3, suggested: 2, value: 1 }] };
  global.state = w.state;
  w.parAdjustments = new Map();
  w.normalizeName = (s) => String(s || '').toLowerCase();
  new Function(leer('src/inventory-value.js'))();
  w.BarStockSpend = { compute: () => ({ now: { total: 3644 }, prev: { total: 4530 }, totalDelta: -886 }) };
  // `o.cicloTarda`: el ciclo semanal sigue en 'loading' esos ms (como al
  // abrir la app). `w.__resumenes` cuenta cuántas veces se pidieron las
  // facturas y en qué estado del ciclo.
  const t0 = Date.now();
  const cicloListo = () => !o.cicloTarda || Date.now() - t0 >= o.cicloTarda;
  w.BarStockWeeklyCycle = { estado: () => cicloListo() ? 'done' : 'loading',
    resetAt: () => cicloListo() ? '2026-11-08T05:00:00Z' : null, fmtDate: () => 'Nov 8',
    edadCiclo: () => 3 * 864e5, cicloViejo: () => false };
  w.__resumenes = [];
  w.BarStockMobileInvoices = { resumen: async () => {
    w.__resumenes.push(cicloListo() ? 'listo' : 'sin ciclo');
    if (o.lentoFacturas) await esperar(o.lentoFacturas);
    return { n: 6, unidades: 142, dinero: 3644, sueltas: o.sueltas || 0, ultima: '' };
  } };
  if (o.lentoVentas) w.__lento = o.lentoVentas;
  w.__syncs = 0;
  w.BarStockMarginEdgeConnect = { buscarFacturas: async () => { w.__syncs++; return { lineas: 0 }; } };
  // Toast: una semana con ayer (martes) a $3,500 y los martes de antes a $2,500.
  const dias = [], ventas = [];
  for (let k = 1; k <= 40; k++) {
    const f = sumar(HOY, -k);
    dias.push({ business_date: f, complete: true, closed: true });
    ventas.push({ business_date: f, toast_item_name: "Tito's", sales_category: 'Liquor', net: k === 1 ? 3500 : 2500, quantity: 10 });
  }
  // Lo que deja el Sync: la fila de hoy, abierta, y sus ventas.
  const ponerHoy = (net) => {
    dias.push({ business_date: HOY, complete: true, closed: false, fetched_at: '2026-11-11T23:12:00Z' });
    if (net) ventas.push({ business_date: HOY, toast_item_name: "Tito's", sales_category: 'Liquor', net, quantity: 3 });
  };
  if (o.hoy !== undefined) ponerHoy(o.hoy);
  w.__sync = [];
  w.__avisos = [];
  w.BarStockToast = { show: (m) => w.__avisos.push(m) };
  w.BarStockInventoryCloud = { fetchLocationId: async () => 'loc-1' };
  w.BarStockDevPanel = { llamar: async (p, a, par) => {
    w.__sync.push([p, a, par]);
    await esperar(30);
    if (o.syncFalla) return { ok: false, error: o.syncFalla };
    if (o.syncTrae !== undefined) ponerHoy(o.syncTrae);
    return { ok: true };
  } };
  w.BarStockToastUsage = { diaDeNegocio: () => HOY,
    ventasDesde: async () => (w.__lento && await esperar(w.__lento), o.sinToast ? { dias: [], ventas: [], productos: [] } : { dias, ventas, productos: [] }) };
  new Function(leer('src/pedido.js'))();
  new Function(leer('src/run-out.js'))();
  new Function(leer('src/toast-sales.js'))();
  // El LIVE: con `o.vivo`, Tito's (contado 4) se movió y vale 2.6.
  if (o.vivo) w.BarStockRunOut.ahora = async () => ({ estado: 'listo', conteo: '2026-11-09T02:00:00Z', desde: '2026-11-08',
    filas: [{ producto: "Tito's", contado: 4, llego: 0, vendido: 1.4, live: 2.6, movimiento: true, llegadas: [], viene: [] }] });
  new Function(leer('src/live-cache.js'))();
  if (o.vivo) await w.BarStockLiveCache.cargar();
  w.__abrir = null;
  w.BarStockMobileSales = { abrir: (x) => { w.__abrir = x; } };
  let def = null;
  w.BarStockMobile = { register(d) { def = d; }, ir() {} };
  // `o.ano`: los días pareja del año pasado (ventas-ano.leerSold). El de
  // ayer (martes 10 → martes 11 de nov. de 2025) y el de hoy (12 de nov.).
  // El open bar y la comida no son Sold: si se sumaran, el % cambiaría.
  if (o.ano) {
    w.__leidos = [];
    const cats = (lic, vin, horas) => ({ net: lic + vin + 9000, cats: {
      Liquor: { net: lic, hours: horas || Array(24).fill(0) }, Wine: { net: vin, hours: Array(24).fill(0) },
      'Banquet Beverage': { net: 4000, hours: Array(24).fill(0) }, Food: { net: 5000, hours: Array(24).fill(0) } } });
    const h = Array(24).fill(0); h[16] = 100; h[17] = 100; h[20] = 1000;
    const filas = [
      { business_date: '2025-11-11', closed: o.ano !== 'abierto', complete: true, totals: cats(2000, 800) },
      { business_date: '2025-11-12', closed: true, complete: true, totals: cats(1200, 0, h) }
    ];
    w.BarStockRest = { leerTodo: async (ruta) => { w.__leidos.push(ruta); return filas; } };
    if (o.sinDinero) w.BarStockGuest = { puede: (p) => p !== 'ver_dinero', activo: () => false };
    new Function(leer('src/locaciones-hoy.js'))();
    new Function(leer('src/ventas-ano.js'))();
  }
  new Function(leer('src/mobile-home.js'))();
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  const host = w.document.createElement('div');
  host.className = 'm-screen on'; host.dataset.screen = 'home';
  w.document.body.appendChild(host);
  def.mount(host);
  // `o.alAbrir`: se mira la pantalla tal como sale, sin esperar.
  if (!o.alAbrir) await esperar(60);
  return { w, host };
}
const cifras = (h) => [...h.querySelectorAll('#mhCifras .m-cf-c')];
const cifra = (h, t) => cifras(h).find(c => new RegExp(t, 'i').test(c.querySelector('.m-cf-k').textContent));
const txt = (el) => el ? el.textContent.replace(/\s+/g, ' ').trim() : '';

(async () => {

grupo('al abrir, las tres en su sitio (Axel, 2026-11-22: "da más página web cargando que app")');
{
  // En vídeo: al abrir había DOS tarjetas (On the shelf y MarginEdge, a
  // lo ancho) y Sold today aparecía después empujándolas; MarginEdge
  // pasaba de "since Nov 15 · Sync" a "17 to fix" y a "11 to fix".
  // Este grupo va PRIMERO: los Home de los entornos anteriores siguen
  // vivos y pintan con el `document` global, que sería el de éste.
  const { w, host } = await entorno({ alAbrir: true, lentoVentas: 200, lentoFacturas: 200 });
  await esperar(5);
  prueba('al abrir ya están las tres, en su orden', cifras(host).length === 3 && !host.querySelector('#mhCifras').classList.contains('dos') &&
    /On the shelf/.test(txt(cifras(host)[0])) && /Sold/.test(txt(cifras(host)[1])) && /Spent this cycle/.test(txt(cifras(host)[2])),
    cifras(host).map(txt).join(' | '));
  const sold = cifras(host)[1], spent = cifras(host)[2];
  prueba('Sold, sin ventas todavía: la barra que brilla y su botón apagado', !!(sold && sold.querySelector('.m-cf-v .m-cf-esq')) &&
    sold.querySelector('.m-cf-b').disabled && !/\$/.test(txt(sold.querySelector('.m-cf-v'))), txt(sold));
  prueba('Spent, sin facturas todavía: igual, sin "since" ni "to fix"', !!(spent && spent.querySelector('.m-cf-v .m-cf-esq')) &&
    spent.querySelector('.m-cf-b').disabled && !/since|to fix/.test(txt(spent)), txt(spent));
  await esperar(400);
  prueba('y al llegar, sus cifras, en el mismo sitio', /\$/.test(txt(cifras(host)[1].querySelector('.m-cf-v'))) &&
    /\$3,644/.test(txt(cifras(host)[2])) && cifras(host).length === 3, cifras(host).map(txt).join(' | '));
}
{
  // El "17 to fix → 11 to fix": las facturas se pedían con el ciclo aún
  // sin leer (otra ventana) y otra vez al leerlo.
  const { w } = await entorno({ cicloTarda: 150 });
  await esperar(500);
  prueba('las facturas no se piden antes de saber cuándo empezó el ciclo, y se piden una vez',
    w.__resumenes.length === 1 && w.__resumenes[0] === 'listo', JSON.stringify(w.__resumenes));
}

grupo('las tres cifras');
{
  const { w, host } = await entorno();
  const ks = cifras(host).map(c => txt(c.querySelector('.m-cf-k')));
  prueba('tres, en su orden', JSON.stringify(ks) === JSON.stringify(['On the shelf', 'Sold yesterday', 'Spent this cycle']), JSON.stringify(ks));
  prueba('ninguna sobra: el par viejo ya no está', !host.querySelector('.m-pair') && !host.querySelector('.m-stat'));
  prueba('cada una con su botón', cifras(host).every(c => !!c.querySelector('.m-cf-b')));

  const a = cifra(host, 'Sold yesterday');
  prueba('Sold yesterday: el Net sales de ayer', txt(a.querySelector('.m-cf-v')) === '$3,500', txt(a));
  const sube = a.querySelector('.m-cf-d span');
  prueba('vender más, en verde (+40% vs un martes normal)', !!sube && sube.classList.contains('m-cf-sube') && /↗ 40%/.test(sube.textContent),
    sube && sube.outerHTML);
  // Axel, 2026-11-13: Report pasa a ser Sync (el reporte sigue en el
  // Full report de la tarjeta grande).
  prueba('su botón es Sync, no Report', /^Sync$/.test(txt(a.querySelector('.m-cf-b'))), txt(a.querySelector('.m-cf-b')));
  prueba('sin Sync todavía, sin línea de estado', !a.querySelector('.m-cf-s'));

  const g = cifra(host, 'Spent this cycle');
  prueba('Spent this cycle: el gasto y desde cuándo', txt(g.querySelector('.m-cf-v')) === '$3,644' && /since Nov 8/.test(txt(g)), txt(g));
  prueba('su botón es Sync', /Sync/.test(txt(g.querySelector('.m-cf-b'))));
  g.querySelector('.m-cf-b').click();
  await esperar(1300);
  const hoja = w.document.querySelector('#mSheet .m-cfh');
  prueba('Sync sincroniza MarginEdge', w.__syncs === 1, String(w.__syncs));
  prueba('y abre la hoja con lo que decía la tarjeta', !!hoja && /6 invoices · 142 units/.test(txt(hoja)) && /\$3,644/.test(txt(hoja)),
    txt(hoja));
  prueba('con Sync now y See invoices', !!hoja && /Sync now/.test(txt(hoja)) && /See invoices/.test(txt(hoja)));
}

grupo('con algo que arreglar');
{
  const { w, host } = await entorno({ sueltas: 2 });
  const g = cifra(host, 'Spent this cycle');
  prueba('ámbar', g.classList.contains('m-cf-am'));
  prueba('dice cuántos', /2 to fix/.test(txt(g)), txt(g));
  prueba('y el botón es Review', /^Review$/.test(txt(g.querySelector('.m-cf-b'))));
  g.querySelector('.m-cf-b').click();
  await esperar(20);
  prueba('Review abre la hoja sin sincronizar', !!w.document.querySelector('#mSheet .m-cfh') && w.__syncs === 0, String(w.__syncs));
  prueba('y la hoja dice qué', /2 lines have no bottle/.test(txt(w.document.querySelector('#mSheet .m-cfh'))));
}

grupo('On the shelf: las botellas');
{
  // Axel, 2026-11-13: la segunda línea de On the shelf son las botellas,
  // y se mueven con el LIVE. Bajo el título, como el "synced" de Sold.
  const { host } = await entorno();
  const c = cifra(host, 'On the shelf');
  const st = c.querySelector('.m-cf-s');
  prueba('sin LIVE: lo contado, sin "≈"', !!st && txt(st) === '1,205 bottles', txt(st));
  prueba('bajo el título, antes de la cifra', !!st && st.previousElementSibling === c.querySelector('.m-cf-k') && st.parentElement.nextElementSibling === c.querySelector('.m-cf-v'));
}
{
  const { host } = await entorno({ vivo: true });
  const st = cifra(host, 'On the shelf').querySelector('.m-cf-s');
  // Tito's pasa de 4 a 2.6: 1201.3 + 2.6 = 1203.9 → 1,204.
  prueba('con LIVE: la suma del LIVE de cada producto, con "≈"', !!st && txt(st) === '≈1,204 bottles', txt(st));
}

grupo('el Sync de Sold');
{
  // Axel, 2026-11-13, sobre lámina: Sync carga lo vendido hoy. Con
  // ventas, "Sold today" y la hora bajo el TÍTULO (no bajo la cifra).
  const { w, host } = await entorno({ syncTrae: 1200 });
  cifra(host, 'Sold').querySelector('.m-cf-b').click();
  await esperar(5);
  const c0 = cifra(host, 'Sold');
  prueba('mientras, "Syncing…" y el botón apagado', /Syncing/.test(txt(c0.querySelector('.m-cf-b'))) && c0.querySelector('.m-cf-b').disabled);
  await esperar(120);
  prueba('llama a sync con hoy y la locación', w.__sync.length === 1 && w.__sync[0][1] === 'sync' &&
    w.__sync[0][2].businessDate === '20261111' && w.__sync[0][2].locationId === 'loc-1', JSON.stringify(w.__sync));
  const c = cifra(host, 'Sold');
  prueba('pasa a "Sold today"', txt(c.querySelector('.m-cf-k')) === 'Sold today', txt(c));
  prueba('con lo vendido hoy', txt(c.querySelector('.m-cf-v')) === '$1,200', txt(c.querySelector('.m-cf-v')));
  const st = c.querySelector('.m-cf-s');
  prueba('"synced" y la hora de Nueva York', !!st && txt(st) === 'synced 6:12 PM', txt(st));
  prueba('la hora va bajo el título, antes de la cifra', !!st && st.previousElementSibling === c.querySelector('.m-cf-k') &&
    st.parentElement.nextElementSibling === c.querySelector('.m-cf-v'));
  prueba('y abajo, "so far today"', txt(c.querySelector('.m-cf-d')) === 'so far today');
  prueba('el botón vuelve a Sync', /^Sync$/.test(txt(c.querySelector('.m-cf-b'))) && !c.querySelector('.m-cf-b').disabled);
  await esperar(300);
}
{
  // Axel, 2026-11-13: "al pulsar sync y este termina, la tarjeta
  // desaparece por unos segundos y luego reaparece". Lo vendido se
  // vaciaba al terminar el sync y la tarjeta se pintaba sin datos
  // mientras se releía. Ahora sigue en "Syncing…" hasta tener lo nuevo.
  const { w, host } = await entorno({ syncTrae: 1200 });
  w.__lento = 200;
  const vista = [];
  const mirar = () => { const c = cifra(host, 'Sold'); vista.push(c ? txt(c.querySelector('.m-cf-b')) + '/' + txt(c.querySelector('.m-cf-k')) : 'NADA');
    vista.push(host.querySelector('#mhVentas .m-ts') ? 'grande' : 'SIN GRANDE'); };
  cifra(host, 'Sold').querySelector('.m-cf-b').click();
  for (let k = 0; k < 12; k++) { await esperar(20); mirar(); }
  await esperar(150);
  prueba('mientras relee, la tarjeta no desaparece', !vista.includes('NADA'), vista.join(','));
  prueba('ni la grande de Toast', !vista.includes('SIN GRANDE'));
  prueba('y sigue en Syncing… hasta tener lo nuevo', !vista.includes('Sync/Sold yesterday'), vista.join(','));
  prueba('al final, "Sold today"', txt(cifra(host, 'Sold').querySelector('.m-cf-k')) === 'Sold today');
  await esperar(300);
}
{
  // Sin ventas todavía: sigue ayer, y lo dice.
  const { host } = await entorno({ syncTrae: 0 });
  cifra(host, 'Sold').querySelector('.m-cf-b').click();
  await esperar(150);
  const c = cifra(host, 'Sold');
  prueba('sin ventas hoy: sigue "Sold yesterday" con lo de ayer', txt(c.querySelector('.m-cf-k')) === 'Sold yesterday' &&
    txt(c.querySelector('.m-cf-v')) === '$3,500', txt(c));
  prueba('y dice que hoy no hay nada aún', /^no sales yet$/.test(txt(c.querySelector('.m-cf-s'))), txt(c.querySelector('.m-cf-s')));
  // Lo que queda pendiente de este Home (su relectura de ventas) pinta
  // sobre el `document` global, que el siguiente entorno sustituye: se
  // deja terminar antes de crear otro.
  await esperar(300);
}
{
  const { w, host } = await entorno({ syncFalla: 'Toast said 401' });
  cifra(host, 'Sold').querySelector('.m-cf-b').click();
  await esperar(150);
  const c = cifra(host, 'Sold');
  prueba('si falla: ámbar y "Sync failed"', c.classList.contains('m-cf-am') && txt(c.querySelector('.m-cf-s')) === 'Sync failed' &&
    c.querySelector('.m-cf-s').classList.contains('m-cf-err'), txt(c));
  prueba('los números no cambian', txt(c.querySelector('.m-cf-k')) === 'Sold yesterday' && txt(c.querySelector('.m-cf-v')) === '$3,500');
  prueba('el botón es Retry', /^Retry$/.test(txt(c.querySelector('.m-cf-b'))));
  prueba('y avisa con lo que dijo el servidor', w.__avisos.some(m => /Toast said 401/.test(m)), JSON.stringify(w.__avisos));
}
{
  // Al abrir la app con hoy ya sincronizado: sale de los datos.
  const { host } = await entorno({ hoy: 800 });
  const c = cifra(host, 'Sold');
  prueba('con hoy ya cargado, abre en "Sold today"', txt(c.querySelector('.m-cf-k')) === 'Sold today' && txt(c.querySelector('.m-cf-v')) === '$800', txt(c));
}

grupo('Sold contra el año pasado (Axel, 2026-12-16, lámina C: la línea cambia con un toque)');
{
  // Lo pendiente de los Home de antes pinta sobre el `document` global
  // (ver el Sync de Sold): se deja terminar antes de cada entorno.
  await esperar(300);
  const idx = leer('index.html');
  prueba('ventas-ano carga antes que mobile-home', idx.indexOf('src/ventas-ano.js') > 0 &&
    idx.indexOf('src/ventas-ano.js') < idx.indexOf('src/mobile-home.js'));
  const { w, host } = await entorno({ ano: true });
  await esperar(40);
  const vs = () => host.querySelector('#mhCifras [data-cf-vs]');
  prueba('lee sólo los dos días pareja del año pasado',
    w.__leidos.length === 1 && /business_date=in\.\(2025-11-11,2025-11-12\)/.test(w.__leidos[0]), w.__leidos.join(' | '));
  prueba('de entrada, lo de siempre: contra un día normal', vs() && vs().dataset.cfVs === 'usual' &&
    /Tue · ↗ 40%/.test(vs().textContent), vs() && vs().textContent);
  const pts = () => [...vs().querySelectorAll('.m-cf-pts b')].map(b => b.classList.contains('on') ? 1 : 0).join('');
  prueba('dos puntos, el primero encendido', pts() === '10', pts());
  prueba('se puede tocar y lo dice', vs().getAttribute('role') === 'button' && /Tap for 2025/.test(vs().getAttribute('aria-label')));
  vs().click();
  // 3,500 contra 2,800 (licor y vino del martes 11 de nov. de 2025; sin el
  // open bar ni la comida).
  prueba('al tocarla, contra el mismo martes de 2025: ↗ 25%', vs() && vs().dataset.cfVs === 'ano' &&
    /↗ 25% vs 2025/.test(vs().textContent), vs() && vs().textContent);
  prueba('el segundo punto encendido', pts() === '01', pts());
  prueba('se recuerda en este equipo', w.localStorage.getItem('bs-sold-vs') === 'ano');
  vs().click();
  prueba('otro toque, de vuelta a lo normal', vs().dataset.cfVs === 'usual' && w.localStorage.getItem('bs-sold-vs') === 'usual');
  prueba('el botón sigue siendo Sync', /Sync/.test(host.querySelector('[data-cf="ayer"]').textContent));
  await esperar(300);
}
{
  // Hoy tras el Sync (6:12 PM de Nueva York): 800 contra lo que llevaba
  // el miércoles 12 de nov. de 2025 a esa hora (100 a las 4 y 100 a las 5;
  // los 1,000 de las 8 PM todavía no).
  const { w, host } = await entorno({ ano: true, hoy: 800 });
  await esperar(40);
  w.localStorage.setItem('bs-sold-vs', 'ano');
  w.BarStockMobileHome.refresh && w.BarStockMobileHome.refresh();
  await esperar(40);
  const vs = host.querySelector('#mhCifras [data-cf-vs]');
  prueba('Sold today, contra 2025 a la misma hora: ↗ 300%', vs && /↗ 300% vs 2025/.test(vs.textContent), vs && vs.textContent);
  prueba('y lo dice al lector', vs && /2025 by the same hour/.test(vs.getAttribute('aria-label')));
  await esperar(300);
}
{
  const { host } = await entorno({ ano: 'abierto' });
  await esperar(40);
  prueba('sin el día del año pasado cargado entero, la línea de siempre y sin puntos',
    !host.querySelector('#mhCifras [data-cf-vs]') && /Tue · ↗ 40%/.test(host.querySelector('#mhCifras').textContent));
  await esperar(300);
}
{
  const { w, host } = await entorno({ ano: true, sinDinero: true });
  await esperar(40);
  prueba('sin Money (botellas), ni puntos ni lectura', !host.querySelector('#mhCifras [data-cf-vs]') && !w.__leidos.length);
}

grupo('sin Toast');
{
  const { host } = await entorno({ sinToast: true });
  prueba('dos cifras, sin Sold yesterday', cifras(host).length === 2 && !cifra(host, 'Sold yesterday') &&
    host.querySelector('#mhCifras').classList.contains('dos'));
}

grupo('el header no cambia');
{
  const { host } = await entorno();
  const bloque = host.querySelector('#mhSearch').closest('.m-body');
  prueba('las cifras van fuera del bloque del saludo y la búsqueda', !bloque.querySelector('#mhCifras'));
  prueba('y justo después de él', bloque.nextElementSibling && !!bloque.nextElementSibling.querySelector('#mhCifras'));
}

grupo('centradas');
{
  // Axel, 2026-11-12, opción B sobre lámina: título, número y su línea
  // centrados, sobre el mismo eje que el botón (que ya lo estaba). Se
  // pone en la tarjeta y lo heredan los tres; jsdom no maqueta, así que
  // se mira la regla.
  const css = leer('styles/mobile-app.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const c = (/\.m-cf-c\s*\{([^}]*)\}/.exec(css) || [])[1] || '';
  prueba('la tarjeta centra su texto', /text-align\s*:\s*center/.test(c), c.replace(/\s+/g, ' ').trim());
  const hijos = ['.m-cf-k', '.m-cf-v', '.m-cf-d'].filter(k =>
    new RegExp(k.replace('.', '\\.') + '\\s*\\{[^}]*text-align\\s*:\\s*(left|start)').test(css));
  prueba('y ninguno de los tres se vuelve a la izquierda', hijos.length === 0, hijos.join(', '));
}

grupo('la cifra manda (Axel, 2026-12-29, lámina "Home más pulido")');
{
  const { host } = await entorno();
  const css = leer('styles/mobile-app.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const v = (/\.m-cf-v \{([^}]*)\}/.exec(css) || [])[1] || '';
  prueba('25 px, la del título de pantalla, y con respaldo si no hay cqi', /font-size: var\(--m-screen\);\s*font-size: min\(var\(--m-screen\)/.test(v), v);
  prueba('se achica con el ancho de su tarjeta y sus letras', /100cqi/.test(v) && /var\(--letras, 6\)/.test(v) && /\.m-cf \{[^}]*container-type: inline-size/.test(css));
  prueba('con dos tarjetas, el ancho es de dos', /\.m-cf\.dos \{[^}]*--cols: 2/.test(css));
  prueba('cada cifra dice cuántas letras tiene ("$3,644", 6)', cifras(host).every(c => {
    const e = c.querySelector('.m-cf-v'); return /^--letras:\s*\d+;?$/.test(e.getAttribute('style') || ''); }) &&
    /--letras:\s*6/.test(cifra(host, 'Spent').querySelector('.m-cf-v').getAttribute('style')),
    cifras(host).map(c => c.querySelector('.m-cf-v').getAttribute('style')).join(' | '));
}

grupo('alineadas fila a fila (Axel, 2026-11-18: "no están bien alineados")');
{
  // Con el logo de MarginEdge encima de "Spent this cycle" las cabeceras
  // dejaron de medir lo mismo y las cifras no caían a la misma altura.
  // Las tres comparten filas con subgrid: cabecera, cifra, línea, botón.
  const { host } = await entorno();
  const cs = cifras(host);
  prueba('cada tarjeta: cabecera, cifra, línea y botón, en ese orden', cs.length >= 2 && cs.every(c =>
    [...c.children].map(x => x.className.split(' ')[0]).join(',') === 'm-cf-cab,m-cf-v,m-cf-d,m-cf-b'),
    cs.map(c => [...c.children].map(x => x.className.split(' ')[0]).join(',')).join(' | '));
  const css = leer('styles/mobile-app.css').replace(/\/\*[\s\S]*?\*\//g, '');
  prueba('la fila de tarjetas tiene cuatro filas y cada tarjeta las comparte (subgrid)',
    /\.m-cf \{[^}]*grid-template-rows: auto auto auto auto;[^}]*row-gap: 0/.test(css) &&
    /\.m-cf-c \{[^}]*display: grid; grid-row: span 4; grid-template-rows: subgrid;/.test(css));
  prueba('y ya no se reservan dos líneas de título', !/\.m-cf-k \{[^}]*min-height/.test(css) && !/\.m-cf-k:has/.test(css));
}

grupo('los botones, de cristal');
{
  // Axel, 2026-11-13, opción B: los botones de las tres cifras y "All
  // products" llevan el cristal de la banda; Review sigue amarillo sólido.
  const css = leer('styles/mobile-app.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const reg = /body\.m-shell #mBand \.m-ico:not\(\.m-ico-alert\),[^{]*\{([^}]*)\}/.exec(css);
  prueba('comparten la regla de cristal de la banda', !!reg && /#mScreens :is\(\.m-cf-b, \.m-ts-mas(?:, [^)]*)?\)\s*[,{]/.test(reg[0]) && /blur\(10px\)/.test(reg[1]));
  prueba('y su reflejo', /#mScreens :is\(\.m-cf-b, \.m-ts-mas(?:, [^)]*)?\)::before,/.test(css));
  // El texto va suelto: sin esto el reflejo lo lavaba.
  prueba('el reflejo, debajo del texto', /:is\(\.m-cf-b, \.m-ts-mas(?:, [^)]*)?\) \{ position: relative; isolation: isolate; \}/.test(css) &&
    /:is\(\.m-cf-b, \.m-ts-mas(?:, [^)]*)?\)::before \{ z-index: -1; \}/.test(css));
  // Con el id delante: sin él, el cristal (con id) le ganaba al amarillo.
  prueba('Review sigue amarillo sólido', /body\.m-shell #mScreens \.m-cf-am \.m-cf-b \{ background: #fcd34d;/.test(css));
  prueba('y no queda el amarillo viejo, que perdía', !/body\.m-shell \.m-cf-am \.m-cf-b \{/.test(css));
  // Axel, 2026-11-13: las pestañas del Home (B) y el Bottles / $ (A).
  // Desde el 2026-11-23 el interruptor Live / Empty shelf de Open
  // (#moBase) comparte las mismas reglas.
  prueba('las pestañas del Home y Bottles / $, del mismo cristal', !!reg && /#mScreens :is\(#mhTabs, (#mcTabs, )?(#mtTabs, )?(#mvTabs, )?#moBase, \.m-ts-seg\)\s*[,{]/.test(reg[0]) &&
    /#mScreens :is\(#mhTabs, (#mcTabs, )?(#mtTabs, )?(#mvTabs, )?#moBase, \.m-ts-seg\)::before,/.test(css));
  prueba('la elegida de las pestañas, cristal azul (B)', /#mScreens :is\(#mhTabs, (#mcTabs, )?(#mtTabs, )?(#mvTabs, )?#moBase\) button\.on \{[^}]*background: rgba\(125,211,252,\.32\)/.test(css));
  prueba('la de Bottles / $, sólida como siempre (A)', /body\.m-shell \.m-ts-seg button\.on \{ background: #7dd3fc;/.test(css) &&
    !/#mScreens \.m-ts-seg button\.on/.test(css));
  prueba('sus botones, sin el desenfoque de app.css (pastilla fantasma)',
    /#mScreens :is\(#mhTabs, (#mcTabs, )?(#mtTabs, )?(#mvTabs, )?#moBase, \.m-ts-seg\) button \{\s*-webkit-backdrop-filter: none; backdrop-filter: none; box-shadow: none;/.test(css));
  prueba('People no cambia: sólo #mhTabs, no .m-sx-tabs', !/:is\([^)]*\.m-sx-tabs[^)]*\)\s*(::before)?\s*[,{]/.test(css));
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
})();
