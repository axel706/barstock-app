#!/usr/bin/env node
/*
 * ── Home: Sales · Movement · Changes ─────────────────────────────────
 *
 * Desde el 2026-12-01 (Axel, lámina "one card, three connections"): las
 * pestañas son Toast · TripleSeat · MarginEdge, siempre las tres, con
 * tarjetas de un mismo alto fijo. Movement y Changes se esconden, pero
 * su código sigue: con window.BarStockHomeViejas vuelven detrás de las
 * tres, y los grupos de Movement y Changes las prueban así.
 *
 * Axel, 2026-11-12, sobre lámina. Debajo del carrusel, tres pestañas;
 * Movement y Changes con el molde de la tarjeta de Toast Sales.
 *
 *   1. Abren en Sales; tocar otra pestaña enseña su tarjeta y esconde
 *      las demás; la elegida se recuerda al volver al Home.
 *   2. Sólo salen las pestañas que tienen algo: sin Toast no hay Sales y
 *      se abre la primera que haya; con una sola, no hay pestañas.
 *   3. Movement: los cinco que más se mueven por botellas a la semana,
 *      con su tendencia y la raya de lo de siempre; en $ el orden es por
 *      dinero a la semana a tu precio. See all lleva a Inventory y tocar
 *      un producto abre su ficha.
 *   4. Changes: Took off / Went quiet con el mismo criterio de siempre
 *      (1.5× arriba, 0.4× abajo), "N /wk · was X"; un lado vacío lo dice.
 *
 *   node tools/test-home-secciones.js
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

// [producto, consumo reciente, histórico, precio]
const PAR = [
  ['Prosecco', 29.6, 33, 12],
  ['White Haven', 17.5, 14.6, 14],
  ['Canyon Oaks', 14.5, 11.9, 9],
  ['Villa Brici', 14, 15.9, 8],
  ["Tito's", 13, 13, 44],
  ['Kendall Jackson', 5, 2.4, 13],   // took off (2.1×)
  ['Baileys', 1, 3.4, 30],           // went quiet (0.29×)
  ['Chambord', 0.4, 0.4, 20]
];

async function entorno(o) {
  o = o || {};
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/' });
  const w = dom.window;
  if (o.viejas) w.BarStockHomeViejas = true;
  global.window = w; global.document = w.document;
  w.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  const par = o.par || PAR;
  w.state = { master: par.map(([item, , , value]) => ({ item, vendor: 'LOOP', code: '', onHand: 2, suggested: 4, value })) };
  global.state = w.state;
  w.parAdjustments = new Map(par.map(([item, hoy, antes]) => [item + '||', { status: 'active', avgUsed: hoy, avgHistorical: antes, normalWeeks: 8 }]));
  const dias = [], ventas = [];
  for (let k = 1; k <= 20; k++) {
    const f = sumar(HOY, -k);
    dias.push({ business_date: f, complete: true, closed: true });
    ventas.push({ business_date: f, toast_item_name: "Tito's", sales_category: 'Liquor', net: 100, quantity: 5 });
  }
  w.BarStockToastUsage = { diaDeNegocio: () => HOY,
    ventasDesde: async () => (o.sinToast ? { dias: [], ventas: [], productos: [] } : { dias, ventas, productos: [] }) };
  new Function(leer('src/pedido.js'))();
  new Function(leer('src/run-out.js'))();
  new Function(leer('src/toast-sales.js'))();
  w.__ir = []; w.__ficha = null;
  w.BarStockMobileSearch = { abrirItem: (n) => { w.__ficha = n; } };
  let def = null;
  w.BarStockMobile = { register(d) { def = d; }, ir: (x) => w.__ir.push(x) };
  if (o.eventos !== undefined) {
    w.BARSTOCK_CONFIG = { LOCATION_NAME: o.locNombre || 'The Crown Tavern' };
    new Function(leer('src/bar-packages.js'))();
    new Function(leer('src/eventos-pedido.js'))();
    // La semana de eventos acaba el domingo del ciclo (eventos-pedido.semana);
    // estos datos están armados de hoy a seis días: el ciclo acaba ahí.
    w.BarStockHomeOrden = { finCicloAhora: () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + 6 * 864e5)) };
    w.__lecturasEv = [];
    w.BarStockEventosPedido.proximos = async (op) => {
      w.__lecturasEv.push(op);
      if (o.eventos === 'error') return { estado: 'error', locacion: 15361, error: 'HTTP 503' };
      if (o.eventos === 'sinLocacion') return { estado: 'sinLocacion', locacion: null };
      const desde = op.hoy || o.hoyEv, hasta = sumar(desde, op.dias || 8);
      return { estado: 'listo', locacion: 15361, desde, hasta, eventos: o.eventos.filter(e => e.dia >= desde && e.dia < hasta) };
    };
    w.__tsAbierta = 0;
    w.BarStockMobileTripleSeat = { abrir: () => { w.__tsAbierta++; } };
  }
  if (o.me !== undefined) {
    w.__me = { sync: 0, inv: 0 };
    w.BarStockWeeklyCycle = { estado: () => 'done', resetAt: () => o.meDesde + 'T17:00:00Z', fmtDate: () => o.meDesde };
    w.BarStockMobileInvoices = { resumen: async () => {
      if (o.me === 'error') throw new Error('HTTP 500 reading invoices');
      return o.me; } };
    w.BarStockIntegrations = { ultimoSync: async () => '2026-11-11T13:00:00Z' };
    w.BarStockMorningReport = { facturas: async () => ({ lista: o.meEstados || [] }) };
    w.BarStockMobileOrders = { abrirSeccion: (x) => { w.__me.inv++; w.__me.sec = x; } };
  }
  if (o.sin) w.BarStockGuest = { puede: (k) => o.sin.indexOf(k) < 0, activo: () => !!o.modoBartender, nombre: () => 'Leo' };
  new Function(leer('src/mobile-home.js'))();
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  const host = w.document.createElement('div');
  host.className = 'm-screen on'; host.dataset.screen = 'home';
  w.document.body.appendChild(host);
  def.mount(host);
  await esperar(40);
  return { w, host, def };
}
const tabs = (h) => [...h.querySelectorAll('#mhTabs [data-tab]')];
const visible = (h, id) => !h.querySelector(id).hidden;
const filas = (h, id) => [...h.querySelectorAll(id + ' .m-hb-r')].map(r => r.querySelector('.n').textContent);
const txt = (el) => el ? el.textContent.replace(/\s+/g, ' ').trim() : '';

(async () => {

grupo('las pestañas: Toast · TripleSeat · MarginEdge (2026-12-01)');
{
  const { host, def } = await entorno();
  prueba('tres, en su orden', JSON.stringify(tabs(host).map(t => t.textContent.trim())) === JSON.stringify(['Toast', 'TripleSeat', 'MarginEdge']),
    tabs(host).map(t => t.textContent.trim()).join(','));
  const sx = host.querySelector('#mhSecciones');
  prueba('el bloque no lleva una clase de otra pantalla', sx.classList.contains('m-sx') && !sx.classList.contains('m-hs'), sx.className);
  prueba('abren en Toast', tabs(host)[0].classList.contains('on') && visible(host, '#mhVentas') && !visible(host, '#mhTrip') && !visible(host, '#mhMe'));
  prueba('Movement y Changes, escondidas', host.querySelector('#mhMov').hidden && host.querySelector('#mhCamb').hidden &&
    !tabs(host).some(t => /Movement|Changes/.test(t.textContent)));
  tabs(host)[1].click();
  prueba('TripleSeat enseña su tarjeta y esconde las demás', visible(host, '#mhTrip') && !visible(host, '#mhVentas') && !visible(host, '#mhMe'));
  def.show(host);
  await esperar(20);
  prueba('al volver al Home sigue en TripleSeat', tabs(host)[1].classList.contains('on') && visible(host, '#mhTrip'));
}
{
  const { host } = await entorno({ sinToast: true });
  prueba('sin Toast, las tres siguen ahí', tabs(host).length === 3 && !host.querySelector('#mhTabs').hidden);
  const c = host.querySelector('#mhVentas .m-ts.m-tj');
  prueba('y la tarjeta de Toast dice por qué, del mismo alto', !!c && /No sales from Toast/.test(txt(c)), txt(host.querySelector('#mhVentas')));
}

grupo('Toast: la tarjeta estándar, de alto fijo');
{
  const { host } = await entorno();
  const c = host.querySelector('#mhVentas .m-ts');
  prueba('lleva la marca del alto fijo', c.classList.contains('m-tj'));
  prueba('dos botones al pie: Full report y All products', !!c.querySelector('.m-ts-pie [data-mas="dinero"]') && !!c.querySelector('.m-ts-pie [data-mas="botellas"]') &&
    /Full report/.test(txt(c.querySelector('[data-mas="dinero"]'))) && /All products/.test(txt(c.querySelector('[data-mas="botellas"]'))));
  const css = leer('styles/mobile-app.css');
  const r = (/\.m-tj\s*\{([^}]*)\}/.exec(css) || [])[1] || '';
  prueba('logo, "Synced" y selector en un renglón, y cede el de en medio', /\.m-tj \.m-ts-marca \{[^}]*grid-template-columns: auto minmax\(0, 1fr\) auto/.test(css) && /\.m-tj-ok \{[^}]*grid-column: 2; grid-row: 1/.test(css));
  prueba('en un iPhone angosto se va la palabra, no la hora', /@container \(max-width: 358px\) \{[\s\S]*?\.m-tj-ok em \{ display: none; \}/.test(css));
  prueba('el logo de MarginEdge, todo blanco', /\.m-tj-melogo \{[^}]*filter: brightness\(0\) invert\(1\)/.test(css));
  prueba('el alto es fijo, de la escala (40.4 × --m-base), y no crece', /height:\s*calc\(var\(--m-base\) \* 40\.4\)/.test(r) && /overflow:\s*hidden/.test(r) && !/min-height/.test(r), r.trim());
}
{
  const { host } = await entorno({ par: [['A', 9, 9, 1], ['B', 8, 8, 1], ['C', 7, 7, 1], ['D', 6, 6, 1], ['E', 5, 5, 1]] });
  prueba('cuatro renglones en lo más vendido como mucho', host.querySelectorAll('#mhVentas .m-ts-r').length <= 4);
}

grupo('TripleSeat: la tarjeta estándar');
{
  // Las fechas, de hoy en Nueva York (la tarjeta cuenta desde hoy).
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const ev = (k, inv, clave, nombre, tipo) => ({ id: k * 10 + inv, dia: sumar(hoy, k), invitados: inv, paquete: clave ? { clave, nombre } : null, sinReconocer: !clave, tipo });
  const EVS = [ev(0, 60, 'consumo', 'Consumption Bar', 'Holiday party'), ev(1, 19, 'consumo', 'Consumption Bar', 'Business dinner'),
    ev(2, 72, 'silver', 'Silver Open Bar', 'Holiday party'), ev(3, 37, 'cash', 'Cash Bar', 'Corporate'), ev(4, 16, null, null, 'Other'),
    ev(9, 50, 'gold', 'Gold Open Bar', 'Wedding')];
  const { w, host } = await entorno({ eventos: EVS, hoyEv: hoy });
  tabs(host)[1].click();
  await esperar(30);
  const c = host.querySelector('#mhTrip .m-ts');
  prueba('la tarjeta, de alto fijo, con el logo de TripleSeat', !!c && c.classList.contains('m-tj') && !!c.querySelector('img[src="assets/brands/tripleseat.png"]'));
  prueba('Events | Bottles', !!c.querySelector('[data-tv="eventos"].on') && !!c.querySelector('[data-tv="botellas"]'));
  prueba('sólo los DEFINITE, dicho en el título de la lista', /Only DEFINITE/.test(txt(c.querySelector('.m-tj-h small'))), txt(c.querySelector('.m-tj-h')));
  prueba('y sin lectura guardada, "Never synced" en ámbar', /^Never synced$/.test(txt(c.querySelector('.m-tj-ok'))) && c.querySelector('.m-tj-ok').classList.contains('vieja'), txt(c.querySelector('.m-tj-ok')));
  prueba('‹ la semana ›: 5 eventos', /5 events/.test(txt(c.querySelector('[data-tsemt]'))) && !!c.querySelector('[data-tsem="-1"]') && !!c.querySelector('[data-tsem="1"]'),
    txt(c.querySelector('.m-ts-sem')));
  prueba('la cifra: los invitados de la semana', /^204\s*guests/.test(txt(c.querySelector('.m-ts-hero'))), txt(c.querySelector('.m-ts-hero')));
  prueba('la píldora: ≈ botellas', /≈\d+ bottles/.test(txt(c.querySelector('.m-ts-pill'))), txt(c.querySelector('.m-ts-pill')));
  const barras = [...c.querySelectorAll('.m-ts-g [data-td]')];
  prueba('siete barras con los invitados de cada día', barras.length === 7 && barras.map(b => txt(b.querySelector('em'))).join(',') === '60,19,72,37,16,,',
    barras.map(b => txt(b.querySelector('em'))).join(','));
  const filas = () => [...host.querySelectorAll('#mhTrip .m-tj-r')];
  prueba('cuatro renglones: día, paquete, tipo, invitados', filas().length === 4 && /Consumption/.test(txt(filas()[0])) && /Holiday party/.test(txt(filas()[0])) && /60/.test(txt(filas()[0])),
    filas().map(txt).join(' | '));
  prueba('…y lo demás al pie, "+1 more"', /\+1 more/.test(txt(host.querySelector('#mhTrip .m-ts-pie'))), txt(host.querySelector('#mhTrip .m-ts-pie')));
  host.querySelector('#mhTrip [data-td="2"]').click();
  prueba('tocar un día filtra la lista y la cifra', filas().length === 1 && /72/.test(txt(filas()[0])) && /^72\s*guests/.test(txt(host.querySelector('#mhTrip .m-ts-hero'))),
    filas().map(txt).join(' | '));
  host.querySelector('#mhTrip [data-td="2"]').click();
  prueba('otra vez, la semana', filas().length === 4);
  host.querySelector('#mhTrip [data-tv="botellas"]').click();
  prueba('Bottles: la lista son productos', filas().length > 0 && filas().every(f => !f.querySelector('.m-hc-pk')), filas().map(txt).join(' | '));
  host.querySelector('#mhTrip [data-tall]').click();
  prueba('All events abre la pantalla TripleSeat', w.__tsAbierta === 1);
  host.querySelector('#mhTrip [data-tsem="1"]').click();
  await esperar(30);
  prueba('› la semana siguiente: se lee desde ese día', w.__lecturasEv.some(op => op.hoy === sumar(hoy, 7)) &&
    /1 event\b/.test(txt(host.querySelector('#mhTrip [data-tsemt]'))), txt(host.querySelector('#mhTrip .m-ts-sem')));
  // Refresh (Axel, 2026-12-12: la hoja de Jockey llegó a las 11:28 y los
  // eventos se habían leído a las 8:11; sin botón había que esperar a la
  // carga de la mañana siguiente). Al pie, como Sync en MarginEdge.
  host.querySelector('#mhTrip [data-tsem="-1"]').click();
  await esperar(10);
  const rb = () => host.querySelector('#mhTrip .m-ts-pie [data-tsync]');
  prueba('Refresh al pie, con el icono de refrescar', !!rb() && !!rb().querySelector('.ti-refresh') && /TripleSeat/.test(rb().getAttribute('aria-label') || ''), txt(host.querySelector('#mhTrip .m-ts-pie')));
  // Con "Order N extra" el pie no cabe con la palabra: sólo el ícono.
  const conExtra = !!host.querySelector('#mhTrip .m-ts-pie [data-textra]');
  prueba('con "Order N extra", Refresh es sólo el ícono; sin él, dice Refresh', conExtra ? !/Refresh/.test(txt(rb())) : /Refresh/.test(txt(rb())), txt(host.querySelector('#mhTrip .m-ts-pie')));
  w.__toasts = []; w.BarStockToast = { show: (m) => w.__toasts.push(m) };
  let soltar, respuesta = { ok: true, eventos: 205, detalles: 40, pendientes: 0 };
  w.__refrescos = 0;
  w.BarStockEventosPedido.refrescar = () => { w.__refrescos++; return new Promise(res => { soltar = () => res(respuesta); }); };
  const antes = w.__lecturasEv.length;
  if (rb()) rb().click();
  await esperar(5);
  prueba('tocarlo le pide al servidor que relea TripleSeat, y gira mientras', w.__refrescos === 1 && !!rb() && rb().classList.contains('girando') && rb().disabled,
    JSON.stringify({ n: w.__refrescos, c: rb() && rb().className }));
  if (rb()) rb().click();
  prueba('   otro toque mientras gira no pide otra vez', w.__refrescos === 1, String(w.__refrescos));
  if (soltar) soltar();
  await esperar(30);
  prueba('   al acabar deja de girar, lo dice y vuelve a leer los eventos', !!rb() && !rb().classList.contains('girando') && !rb().disabled &&
    /TripleSeat/.test(w.__toasts.join(' ')) && w.__lecturasEv.length > antes, JSON.stringify({ t: w.__toasts, n: w.__lecturasEv.length - antes }));
  respuesta = { ok: true, eventos: 205, detalles: 40, pendientes: 120 };
  w.__toasts = [];
  if (rb()) rb().click();
  await esperar(5); if (soltar) soltar(); await esperar(30);
  prueba('si quedan eventos por leer, dice cuántos y que se toque otra vez', /120/.test(w.__toasts.join(' ')) && /again/i.test(w.__toasts.join(' ')), JSON.stringify(w.__toasts));
  respuesta = { ok: false, error: 'TripleSeat did not accept the login (401).' };
  w.__toasts = [];
  if (rb()) rb().click();
  await esperar(5); if (soltar) soltar(); await esperar(30);
  prueba('si falla, lo que contestó', /401/.test(w.__toasts.join(' ')) && !!rb() && !rb().classList.contains('girando'), JSON.stringify(w.__toasts));
}
{
  const { host } = await entorno({ eventos: 'sinLocacion' });
  tabs(host)[1].click(); await esperar(30);
  prueba('sin TripleSeat en la locación, lo dice', /not connected/i.test(txt(host.querySelector('#mhTrip'))), txt(host.querySelector('#mhTrip')));
}
{
  const { host } = await entorno({ eventos: 'error' });
  tabs(host)[1].click(); await esperar(30);
  prueba('si TripleSeat falla, lo que contestó', /HTTP 503/.test(txt(host.querySelector('#mhTrip'))), txt(host.querySelector('#mhTrip')));
}
{
  const { host } = await entorno({ eventos: [], hoyEv: '2026-11-11' });
  tabs(host)[1].click(); await esperar(30);
  prueba('sin eventos, la tarjeta entera y lo dice', !!host.querySelector('#mhTrip .m-ts-g') && /No events with a bar/.test(txt(host.querySelector('#mhTrip'))), txt(host.querySelector('#mhTrip')));
}

grupo('MarginEdge: la tarjeta estándar');
const hoyNY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const D1 = sumar(hoyNY, -2), D2 = sumar(hoyNY, -1);
{
  const F = (id, vendor, fecha, total, sueltas) => ({ id, vendor, fecha, total, sueltas: sueltas || 0 });
  const me = { n: 5, unidades: 80, dinero: 6400, sueltas: 3, ultima: D2, conectado: true,
    porDia: {},
    facturas: [F('a', 'SOUTHERN GLAZER', D2, 2100), F('b', 'BREAKTHRU', D2, 1600, 3), F('c', 'WINE MERCHANT', D2, 1200),
      F('d', 'LOOP', D1, 200), F('e', 'SOUTHERN GLAZER', D1, 1300)] };
  const estados = [{ id: 'a', sinOrden: false, ordenes: [{ estado: 'ok' }] }, { id: 'b', sinOrden: false, ordenes: [{ estado: 'short', cortos: [{}, {}] }] },
    { id: 'e', sinOrden: true, ordenes: [] }];
  const { w, host } = await entorno({ me, meEstados: estados, meDesde: D1 });
  tabs(host)[2].click();
  await esperar(40);
  const c = host.querySelector('#mhMe .m-ts');
  prueba('la tarjeta, de alto fijo, con el logo de MarginEdge', !!c && c.classList.contains('m-tj') && !!c.querySelector('img[src^="assets/brands/marginedge.png"]'));
  prueba('Invoices | Vendors', !!c.querySelector('[data-mv="facturas"].on') && !!c.querySelector('[data-mv="proveedores"]'));
  prueba('cuándo se sincronizó', /synced/i.test(txt(c.querySelector('.m-tj-ok'))), txt(c.querySelector('.m-tj-ok')));
  prueba('la cifra: lo facturado del ciclo y cuántas facturas', /\$6,400/.test(txt(c.querySelector('.m-ts-hero'))) && /5 invoices/.test(txt(c.querySelector('.m-ts-hero'))),
    txt(c.querySelector('.m-ts-hero')));
  const barras = [...c.querySelectorAll('.m-ts-g [data-md]')];
  prueba('siete barras (lo que aún no llega, quieto), el dinero de cada día', c.querySelectorAll('.m-ts-g .m-ts-b').length === 7 && barras.some(b => /\$4\.9k/.test(txt(b))) && barras.some(b => /\$1\.5k/.test(txt(b))),
    barras.map(b => txt(b)).join(','));
  const filas = () => [...host.querySelectorAll('#mhMe .m-tj-r')];
  prueba('cuatro facturas, la más nueva primero, con su estado', filas().length === 4 && /SOUTHERN/.test(txt(filas()[0])) && /All in/.test(txt(filas()[0])) &&
    /2 short/.test(txt(filas()[1])) && /No order/.test(txt(filas()[3])), filas().map(txt).join(' | '));
  prueba('…y "+1 more" al pie', /\+1 more/.test(txt(host.querySelector('#mhMe .m-ts-pie'))));
  prueba('lo que arreglar, en ámbar: "3 to fix"', /3 to fix/.test(txt(host.querySelector('#mhMe [data-mfix]'))));
  host.querySelector('#mhMe [data-mv="proveedores"]').click();
  prueba('Vendors: el dinero por proveedor', /SOUTHERN GLAZER/.test(txt(filas()[0])) && /\$3,400/.test(txt(filas()[0])), filas().map(txt).join(' | '));
  host.querySelector('#mhMe [data-minv]').click();
  prueba('Invoices › lleva a Orders › Invoices', w.__me.inv === 1 && w.__me.sec === 'inv');
}
{
  const { host } = await entorno({ meDesde: D1, me: { n: 0, unidades: 0, dinero: 0, sueltas: 0, ultima: '', conectado: false, porDia: {}, facturas: [] } });
  tabs(host)[2].click(); await esperar(40);
  prueba('sin MarginEdge en la locación, lo dice', /not connected/i.test(txt(host.querySelector('#mhMe'))), txt(host.querySelector('#mhMe')));
}
{
  const { host } = await entorno({ me: 'error', meDesde: D1 });
  tabs(host)[2].click(); await esperar(40);
  prueba('si falla la lectura, lo que pasó', /HTTP 500/.test(txt(host.querySelector('#mhMe'))), txt(host.querySelector('#mhMe')));
}

grupo('Movement y Changes siguen, escondidas (BarStockHomeViejas)');
{
  const { host } = await entorno({ viejas: true });
  prueba('vuelven detrás de las tres', JSON.stringify(tabs(host).map(t => t.textContent.trim())) === JSON.stringify(['Toast', 'TripleSeat', 'MarginEdge', 'Movement', 'Changes']),
    tabs(host).map(t => t.textContent.trim()).join(','));
}

const pest = (h, n) => tabs(h).find(t => t.textContent.trim() === n);

grupo('Movement');
{
  const { w, host } = await entorno({ viejas: true });
  pest(host, 'Movement').click();
  prueba('los cinco que más se mueven, de mayor a menor',
    JSON.stringify(filas(host, '#mhMov')) === JSON.stringify(['Prosecco', 'White Haven', 'Canyon Oaks', 'Villa Brici', "Tito's"]),
    filas(host, '#mhMov').join(' | '));
  const t = txt(host.querySelector('#mhMov .m-ts-t'));
  prueba('el primero es el número grande', /29\.6\s*btl\/wk · Prosecco/.test(t) && /↘ 10% vs usual/.test(t), t);
  const r1 = host.querySelectorAll('#mhMov .m-hb-r')[1];
  prueba('cada uno con su tendencia', /↗ 20%/.test(txt(r1.querySelector('.v small'))) && r1.querySelector('.v small').classList.contains('up'), txt(r1));
  prueba('y la raya de lo de siempre', !!r1.querySelector('.m-hb-bar u'));
  prueba("lo que no cambió dice steady", /— steady/.test(txt(host.querySelectorAll('#mhMov .m-hb-r')[4])));

  host.querySelector('#mhMov [data-vm="dinero"]').click();
  // A la semana a tu precio: Tito's 13×44 = 572 sube; Prosecco 355, WH 245…
  prueba('en $, el orden es por dinero a la semana',
    filas(host, '#mhMov')[0] === "Tito's" && /\$572/.test(txt(host.querySelector('#mhMov .m-ts-t'))),
    filas(host, '#mhMov').join(' | ') + ' / ' + txt(host.querySelector('#mhMov .m-ts-t')));

  host.querySelector('#mhMov [data-allmov]').click();
  prueba('See all lleva a Inventory', w.__ir.includes('inventory'), w.__ir.join(','));
  host.querySelector('#mhMov .m-hb-r').click();
  prueba('tocar un producto abre su ficha', w.__ficha === "Tito's", String(w.__ficha));
}

grupo('Changes');
{
  const { host } = await entorno({ viejas: true });
  pest(host, 'Changes').click();
  const t = txt(host.querySelector('#mhCamb .m-ts-t'));
  prueba('Took off: cuántos', /^1\s*product using more than usual/.test(t), t);
  const r = host.querySelector('#mhCamb .m-hb-r');
  prueba('con lo de ahora y lo de antes', /Kendall Jackson/.test(txt(r)) && /5 \/wk/.test(txt(r)) && /was 2\.4/.test(txt(r)), txt(r));
  host.querySelector('#mhCamb [data-vc="abajo"]').click();
  const r2 = host.querySelector('#mhCamb .m-hb-r');
  prueba('Went quiet: el que bajó', /Baileys/.test(txt(r2)) && /was 3\.4/.test(txt(r2)) && r2.querySelector('.v small').classList.contains('dn'), txt(r2));
  prueba('Chambord (sin cambio) no entra en ninguno', !/Chambord/.test(txt(host.querySelector('#mhCamb'))));
}
{
  const { host } = await entorno({ viejas: true, par: [['Kendall Jackson', 5, 2.4, 13]] });
  tabs(host).find(t => /Changes/.test(t.textContent)).click();
  host.querySelector('#mhCamb [data-vc="abajo"]').click();
  prueba('un lado vacío lo dice', /Nothing went quiet/.test(txt(host.querySelector('#mhCamb'))));
}

grupo('nada se sale de la tarjeta');
{
  // En el teléfono, "Nino Ardevi Prosecco Extra Dry Veneto Vintage"
  // empujó "↘ 10% vs usual" fuera de la tarjeta (2026-11-12): nada en la
  // fila del número grande podía encogerse. jsdom no mide; se mira la
  // regla que lo impide.
  const css = leer('styles/mobile-app.css');
  const span = (/\.m-ts-t span\s*\{([^}]*)\}/.exec(css) || [])[1] || '';
  const em = (/\.m-ts-t em\s*\{([^}]*)\}/.exec(css) || [])[1] || '';
  prueba('el nombre se corta con "…"', /min-width:\s*0/.test(span) && /text-overflow:\s*ellipsis/.test(span) && /overflow:\s*hidden/.test(span), span.trim());
  prueba('y la comparación no cede', /flex:\s*0 0 auto/.test(em) && /white-space:\s*nowrap/.test(em), em.trim());
}

grupo('sin "Orders and invoices" (2026-12-03, lámina B)');
{
  const base = await entorno({ me: { conectado: true, total: 4310, facturas: [], porDia: {} }, meDesde: '2026-11-09' });
  const cf = (h, id) => h.querySelector('#mhCifras [data-cf="' + id + '"]');
  prueba('con el permiso: Sold y Spent con su botón', !!cf(base.host, 'ayer') && !!cf(base.host, 'gasto'));
  const { host } = await entorno({ sin: ['ver_ordenes'], modoBartender: true, me: { conectado: true, total: 4310, facturas: [], porDia: {} }, meDesde: '2026-11-09' });
  prueba('sin MarginEdge en las pestañas', JSON.stringify(tabs(host).map(t => t.textContent.trim())) === JSON.stringify(['Toast', 'TripleSeat']),
    tabs(host).map(t => t.textContent.trim()).join(','));
  prueba('y su tarjeta escondida', !visible(host, '#mhMe'));
  const tapas = [...host.querySelectorAll('#mhCifras [data-cf-tapa]')].map(t => t.dataset.cfTapa);
  prueba('Sold y Spent, tapadas en su sitio', JSON.stringify(tapas) === '["ayer","gasto"]', JSON.stringify(tapas));
  prueba('sin sus botones', !cf(host, 'ayer') && !cf(host, 'gasto'));
  const c = txt(host.querySelector('#mHCifras, #mhCifras'));
  prueba('ni su número llega a la página', !/\$4,310|\$100/.test(c) && /Not in bartender mode/i.test(c), c);
  prueba('con su candado', host.querySelectorAll('#mhCifras .m-cf-tapa .ti-lock').length === 2);
  prueba('On the shelf, igual', !!cf(host, 'estante'));
  const m = await entorno({ sin: ['ver_ordenes'], modoBartender: false });
  prueba('fuera del modo bartender no dice "bartender"', /Not in your access/.test(txt(m.host.querySelector('#mhCifras'))) &&
    !/bartender/i.test(txt(m.host.querySelector('#mhCifras'))), txt(m.host.querySelector('#mhCifras')));
}

grupo('sin "Money" (2026-12-03, lámina A: botellas en vez de dólares)');
{
  const me = { conectado: true, total: 4310, facturas: [], porDia: {} };
  const cf = (h, id) => h.querySelector('#mhCifras [data-cf="' + id + '"]');
  const { host } = await entorno({ sin: ['ver_dinero'], modoBartender: true, me, meDesde: '2026-11-09' });
  const cifras = txt(host.querySelector('#mhCifras'));
  prueba('On the shelf sigue, sin tapar (su dinero sí: Axel)', !!cf(host, 'estante'), cifras);
  const sold = cf(host, 'ayer') && cf(host, 'ayer').closest('.m-cf-c');
  prueba('Sold sigue, con su Sync', !!sold);
  prueba('Sold en botellas, sin dólares', sold && !/\$/.test(txt(sold)) && /\d btl/.test(txt(sold)), sold && txt(sold));
  const tapas = [...host.querySelectorAll('#mhCifras [data-cf-tapa]')].map(t => t.dataset.cfTapa);
  prueba('Spent, tapada en su sitio', JSON.stringify(tapas) === '["gasto"]', JSON.stringify(tapas));
  prueba('ni el gasto llega a la página', !/4,310/.test(cifras), cifras);
  const ts = host.querySelector('#mhVentas');
  prueba('Toast: sin el botón $', !ts.querySelector('[data-v="dinero"]'));
  prueba('Toast: sin Full report (es el de dinero)', !ts.querySelector('[data-mas="dinero"]') && !!ts.querySelector('[data-mas="botellas"]'));
  prueba('Toast: ningún dólar en la tarjeta', !/\$/.test(txt(ts)), txt(ts));
  prueba('MarginEdge sigue en las pestañas (es de Orders and invoices)', tabs(host).some(t => /MarginEdge/.test(t.textContent)));
  const ambos = await entorno({ sin: ['ver_dinero', 'ver_ordenes'], modoBartender: true, me, meDesde: '2026-11-09' });
  const t2 = [...ambos.host.querySelectorAll('#mhCifras [data-cf-tapa]')].map(t => t.dataset.cfTapa);
  prueba('sin los dos, Sold y Spent tapadas como sin Orders', JSON.stringify(t2) === '["ayer","gasto"]', JSON.stringify(t2));
  // La pestaña MarginEdge es toda dinero (Axel, 2026-12-04: "tapada con el
  // candado"): la tarjeta se queda con su logo y su alto, el resto tapado.
  const F = (id, vendor, fecha, total) => ({ id, vendor, fecha, total, sueltas: 0 });
  const meD = { n: 2, unidades: 30, dinero: 6400, sueltas: 1, ultima: D2, conectado: true, porDia: {},
    facturas: [F('a', 'SOUTHERN GLAZER', D2, 4100), F('b', 'BREAKTHRU', D1, 2300)] };
  const conMe = await entorno({ sin: ['ver_dinero'], modoBartender: true, me: meD, meDesde: D1 });
  tabs(conMe.host)[2].click(); await esperar(40);
  const caja = conMe.host.querySelector('#mhMe');
  const tj = caja && caja.querySelector('.m-ts.m-tj');
  prueba('MarginEdge: la misma tarjeta, con su logo', !!tj && !!tj.querySelector('img[src^="assets/brands/marginedge.png"]'));
  prueba('MarginEdge: tapada con el candado y "Not in bartender mode"', !!caja.querySelector('.m-tj-tapa .ti-lock') && /Not in bartender mode/i.test(txt(caja)), txt(caja));
  prueba('MarginEdge: ni un dólar ni una factura llegan a la página', !/\$|6,400|4,100|SOUTHERN/.test(caja.innerHTML), txt(caja));
  const fuera = await entorno({ sin: ['ver_dinero'], me: meD, meDesde: D1 });
  tabs(fuera.host)[2].click(); await esperar(40);
  prueba('MarginEdge: fuera del modo bartender, "Not in your access"', /Not in your access/i.test(txt(fuera.host.querySelector('#mhMe'))), txt(fuera.host.querySelector('#mhMe')));
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
})();
