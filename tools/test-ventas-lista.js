#!/usr/bin/env node
/*
 * ── Toast Sales · "All products" y "Full report" ──────────────────────
 *
 * Axel, 2026-11-12, sobre lámina:
 *   1. "All products" en la vista botellas de la tarjeta; "Full report"
 *      en la de $.
 *   2. Abre una hoja en el día que estaba elegido en la tarjeta.
 *   3. TODO lo vendido ese día en botellas, del que más al que menos,
 *      con el total y el número de productos.
 *   4. La diferencia contra lo normal sale de las medianas de run-out
 *      (live-cache.medianas), no de otro cálculo.
 *   5. Las pastillas cambian de día; el filtro acota por nombre.
 *   6. Tocar un producto cierra la hoja y abre su ficha.
 *   7. Full report: Net sales del día en licor y vino, cada artículo de
 *      Toast con cuántos, cuánto y qué parte del día; los cócteles como
 *      cócteles; al pie, la cerveza y el open bar que quedan fuera, y
 *      las líneas sin precio, dichas.
 *
 *
 * Desde el 2026-12-01 (lámina "Toast on the phone · a screen of its own",
 * B) no son hojas: es UNA pantalla, como la de TripleSeat, con la semana
 * ‹ ›, tres cifras, los siete días en barras (tocar uno filtra; otra
 * vez, la semana) y las pestañas Products | Money | Week.
 *
 *   node tools/test-ventas-lista.js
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
const AYER = sumar(HOY, -1), SAB = sumar(HOY, -4);
// Medianas de Tito's por día de la semana: los martes 1.6.
const MED_TITO = [1, 0, 1.6, 1, 1, 1.5, 2];

async function entorno(o) {
  o = o || {};
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/' });
  const w = dom.window;
  global.window = w; global.document = w.document;
  w.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  w.BarStockRunOut = { mediana: (xs) => xs.slice().sort((a, b) => a - b)[Math.floor(xs.length / 2)],
    ahora: async () => ({ estado: 'listo', hoy: HOY, filas: [
      { producto: "Tito's Vodka 1L", contado: 5, llego: 0, vendido: 1, live: 4, movimiento: true, de: [], llegadas: [], viene: [], med: MED_TITO } ] }) };
  new Function(leer('src/live-cache.js'))();
  const dias = [];
  for (let k = 1; k <= 30; k++) dias.push({ business_date: sumar(HOY, -k), complete: true, closed: true });
  const productos = [
    { producto: "Tito's Vodka 1L", porDia: { [AYER]: 2.1, [SAB]: 3 } },
    { producto: 'Nino Ardevi Prosecco', porDia: { [AYER]: 3.6, [SAB]: 5 } },
    { producto: 'Kahlua', porDia: { [AYER]: 0.6 } }
  ];
  // Lo que deja el Sync de "Sold": hoy, abierto y a medias.
  const deHoy = o.conHoy ? [{ business_date: HOY, toast_item_name: "Tito's", sales_category: 'Liquor', net: 120, quantity: 10 }] : [];
  if (o.conHoy) { dias.push({ business_date: HOY, complete: true, closed: false }); productos[0].porDia[HOY] = 0.8; }
  w.BarStockToastUsage = { diaDeNegocio: () => HOY,
    ventasDesde: async () => ({ dias, productos, ventas: [...deHoy,
      { business_date: AYER, toast_item_name: 'Espresso Martini', sales_category: 'Liquor', net: 392, quantity: 28 },
      { business_date: AYER, toast_item_name: "Tito's", sales_category: 'Liquor', net: 300, quantity: 28 },
      { business_date: AYER, toast_item_name: "Tito's", sales_category: 'Liquor', net: 41, quantity: 3 },
      { business_date: AYER, toast_item_name: 'Nino Ardevi Prosecco', sales_category: 'Wine', net: 480, quantity: 13 },
      { business_date: AYER, toast_item_name: 'Rosé', sales_category: 'Wine', net: null, quantity: 1 },
      { business_date: AYER, toast_item_name: 'IPA', sales_category: 'Beer', net: 438, quantity: 70 },
      { business_date: AYER, toast_item_name: 'Silver Bar', sales_category: 'Banquet Beverage', net: 0, quantity: 31 } ] }) };
  if (o.sin) w.BarStockGuest = { puede: (k) => o.sin.indexOf(k) < 0, activo: () => true, nombre: () => 'Leo' };
  new Function(leer('src/toast-sales.js'))();
  if (o.ano) {
    // Year (ventas-ano.js): el año pasado desde el 16 de octubre, así que
    // la semana que viene tiene su pareja y no hay ritmo todavía.
    w.BarStockInventoryCloud = { fetchLocationId: async () => 'loc-1' };
    // Los dos días pareja de Sold del Home (business_date=in.) no son el
    // año: se apuntan aparte.
    w.BarStockRest = { leerTodo: async (ruta) => {
      if (/business_date=in\./.test(ruta)) w.__rutaSold = ruta; else w.__rutaAno = ruta;
      if (o.ano === 'falla') throw new Error('HTTP 500 boom');
      const out = [];
      for (let f = '2025-10-16'; f < HOY; f = sumar(f, 1))
        out.push({ business_date: f, closed: true, complete: true, totals: { cats: { Food: { net: 1000 }, Liquor: { net: 300 } } } });
      return out;
    } };
    new Function(leer('src/locaciones-hoy.js'))();
    new Function(leer('src/ventas-ano.js'))();
  }
  new Function(leer('src/mobile-sales.js'))();
  w.state = { master: [
    { item: "Tito's Vodka 1L", vendor: 'LOOP', onHand: 5, suggested: 8 },
    { item: 'Nino Ardevi Prosecco', vendor: 'WINE MERCHANT', onHand: 6, suggested: 12 },
    { item: 'Kahlua', vendor: 'SOUTHERN', onHand: 2, suggested: 3 } ] };
  global.state = w.state;
  w.parAdjustments = new Map();
  w.normalizeName = (s) => String(s || '').toLowerCase();
  await w.BarStockLiveCache.cargar();
  w.__abierto = null;
  w.BarStockMobileSearch = { abrirItem: (n, o) => { w.__abierto = n; w.__alVolver = o && o.alVolver; } };
  let def = null;
  w.__banda = null; w.__sinPestana = null;
  w.BarStockMobile = { register(d) { def = d; }, ir() {}, enBanda(t, sub) { w.__banda = t + '|' + sub; return true; },
    alVolverBanda(fn) { w.__volver = fn; }, salirBanda() { w.__banda = null; }, alIrse() { return () => {}; }, sinPestana(x) { w.__sinPestana = x; } };
  new Function(leer('src/mobile-home.js'))();
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  const screens = w.document.createElement('div'); screens.id = 'mScreens'; w.document.body.appendChild(screens);
  w.document.body.classList.add('m-shell');
  const host = w.document.createElement('div');
  host.className = 'm-screen on'; host.dataset.screen = 'home';
  screens.appendChild(host);
  def.mount(host);
  await esperar(30);
  return { w, host };
}
const hoja = (w) => w.document.querySelector('#mScreens > .m-tsc');
const barras = (w) => [...hoja(w).querySelectorAll('.m-tsc-g .m-ts-b')];
const nombres = (w) => [...hoja(w).querySelectorAll('.m-vl-r')].map(r => r.dataset.item);

(async () => {

grupo('el botón');
{
  const { host } = await entorno();
  // Desde el 2026-12-01 los dos al pie, siempre (la tarjeta estándar).
  const ap = host.querySelector('#mhVentas [data-mas="botellas"]'), fr = host.querySelector('#mhVentas [data-mas="dinero"]');
  prueba('All products y Full report, los dos', !!ap && /All products/.test(ap.textContent) && !!fr && /Full report/.test(fr.textContent));
}

grupo('la pantalla');
{
  const { w, host } = await entorno();
  host.querySelector('#mhVentas [data-mas="botellas"]').click();
  await esperar(20);
  const h = hoja(w);
  prueba('se abre una PANTALLA, no una hoja', !!h && !w.document.querySelector('#mSheet'));
  prueba('con "Toast" en la banda y sin la barra de pestañas', /^Toast\|/.test(w.__banda || '') && w.__sinPestana === true, w.__banda);
  prueba('el logo de Toast arriba', !!h.querySelector('img[src="assets/brands/toast.png"]'));
  prueba('las pestañas Products | Money | Week, en Products', JSON.stringify([...h.querySelectorAll('#mvTabs [data-vt]')].map(b => b.textContent.trim())) === JSON.stringify(['Products', 'Money', 'Week']) &&
    h.querySelector('#mvTabs [data-vt="botellas"]').classList.contains('on'));
  prueba('sin Bottles | $: lo deciden las pestañas', !h.querySelector('.m-ts-seg'));
  // HOY es el miércoles 11: ayer, martes, es el segundo; lo que aún no
  // llega, quieto.
  prueba('en el día elegido (ayer)', barras(w)[1].classList.contains('on'));
  prueba('lunes a domingo; lo que aún no llega, quieto', barras(w).length === 7 && barras(w).slice(3).every(b => b.classList.contains('fut')));
  const cifs = h.querySelector('.m-tsc-cifs').textContent.replace(/\s+/g, ' ');
  prueba('tres cifras: botellas, dinero y cuántos productos', /6\.3\s*bottles/.test(cifs) && /\$1,213\s*net/.test(cifs) && /3\s*products/.test(cifs), cifs);
  prueba('todo lo vendido, del que más al que menos', JSON.stringify(nombres(w)) === JSON.stringify(['Nino Ardevi Prosecco', "Tito's Vodka 1L", 'Kahlua']), nombres(w).join(' | '));
  const tot = h.querySelector('.m-vl-tot').textContent.replace(/\s+/g, ' ');
  prueba('con el total y cuántos productos', /6\.3\s*bottles · 3 products · Tue/.test(tot), tot);
  const tito = h.querySelector('.m-vl-r[data-item="Tito\'s Vodka 1L"]');
  prueba('contra lo normal: la mediana de run-out (2.1 − 1.6)', /↗ 0\.5/.test(tito.querySelector('.v small').textContent), tito.textContent.replace(/\s+/g, ' '));
  prueba('con su proveedor', /LOOP/.test(tito.querySelector('.n small').textContent));

  barras(w)[0].click();
  prueba('tocar otro día lo filtra (el lunes, sin ventas)', barras(w)[0].classList.contains('on') &&
    /Nothing sold this day/.test(hoja(w).querySelector('#mvLista').textContent));
  barras(w)[0].click();
  const tw = hoja(w).querySelector('.m-vl-tot').textContent.replace(/\s+/g, ' ');
  prueba('tocarlo otra vez: la semana, sin % (está en curso)', !barras(w).some(b => b.classList.contains('on')) && /6\.3\s*bottles · 3 products · Nov 9 – 15/.test(tw) && /So far this week/.test(tw), tw);

  const q = hoja(w).querySelector('#mvQ');
  q.value = 'tito'; q.oninput();
  prueba('el filtro acota', JSON.stringify(nombres(w)) === JSON.stringify(["Tito's Vodka 1L"]), nombres(w).join(' | '));
  prueba('y el campo es el mismo (no se rehace en cada letra)', hoja(w).querySelector('#mvQ') === q);

  hoja(w).scrollTop = 77;
  hoja(w).querySelector('.m-vl-r').click();
  prueba('tocar un producto abre su ficha', w.__abierto === "Tito's Vodka 1L", String(w.__abierto));
  prueba('y cierra la pantalla, con la banda y las pestañas', !hoja(w) && w.__banda === null && w.__sinPestana === false);
  // Atrás desde la ficha (Axel, 2026-12-25): la lista como estaba.
  await w.__alVolver();
  prueba('y al volver sale otra vez, donde estaba', !!hoja(w) && hoja(w).scrollTop === 77 && hoja(w).querySelector('#mvQ').value === 'tito' && nombres(w).join() === "Tito's Vodka 1L", hoja(w) ? hoja(w).scrollTop + ' ' + nombres(w).join() : 'no salió');
}
{
  // Abre en el día que estaba elegido en la tarjeta, no siempre en ayer.
  const { w, host } = await entorno();
  host.querySelector('#mhVentas [data-semt]').click();
  host.querySelector('#mhVentas [data-mas="botellas"]').click();
  await esperar(20);
  prueba('abre en la semana entera, si es lo elegido', !barras(w).some(b => b.classList.contains('on')));
  w.__volver();
  prueba('el atrás de la banda la cierra', !hoja(w));
  host.querySelectorAll('#mhVentas .m-ts-b')[1].click();
  host.querySelector('#mhVentas [data-mas="botellas"]').click();
  await esperar(20);
  prueba('abre en el día elegido en la tarjeta', barras(w)[1].classList.contains('on'));
}

grupo('lo de debajo se esconde, y las pestañas son de cristal');
{
  const css = leer('styles/mobile-app.css');
  prueba('la regla de :has de Counts, TripleSeat y Running out', /body:has\(#mScreens > :is\([^)]*\.m-tsc(, \.m-alta)?(, \.m-lhoy)?\)\) #mScreens > \.m-screen/.test(css));
  prueba('la misma pantalla fija de TripleSeat, no una copia', /:is\(\.m-trip, \.m-tsc\) \{\s*position: fixed/.test(css));
  prueba('#mvTabs en la regla de cristal de #mhTabs', /:is\(#mhTabs, #mcTabs, #mtTabs, #mvTabs, #moBase, \.m-ts-seg\)/.test(css));
}

grupo('Week');
{
  const { w, host } = await entorno();
  host.querySelector('#mhVentas [data-mas="botellas"]').click();
  await esperar(20);
  hoja(w).querySelector('#mvTabs [data-vt="semana"]').click();
  const h = hoja(w);
  const filas = [...h.querySelectorAll('.m-tsc-w')];
  prueba('lo normal de cada día de la semana: siete renglones', filas.filter(f => !f.dataset.vsk).length === 7, filas.length);
  prueba('y cada semana, la de hoy primero', filas.filter(f => f.dataset.vsk).length >= 2 && /Nov 9 – 15/.test(filas.find(f => f.dataset.vsk === '0').textContent));
  h.querySelector('[data-vsk="1"]').click();
  prueba('tocar una semana la pone arriba', /Nov 2 – 8/.test(hoja(w).querySelector('[data-vsemt]').textContent), hoja(w).querySelector('[data-vsemt]').textContent);
}

grupo('Full report');
{
  const { w, host } = await entorno();
  host.querySelector('#mhVentas [data-mas="dinero"]').click();
  await esperar(20);
  const h = hoja(w);
  prueba('"Full report" abre la pantalla en Money', !!h && h.querySelector('#mvTabs [data-vt="dinero"]').classList.contains('on'));
  prueba('en el día elegido (ayer)', barras(w)[1].classList.contains('on'));
  prueba('las barras, en dinero: licor y vino', barras(w)[1].querySelectorAll('i').length === 2);
  prueba('sin filtro: es un reporte', !h.querySelector('#mvQ'));
  const tot = h.querySelector('.m-vl-tot').textContent.replace(/\s+/g, ' ');
  prueba('Net sales del día: licor + vino', /\$1,213\s*net · Tue/.test(tot), tot);
  const ley = h.querySelector('#mvLey').textContent.replace(/\s+/g, ' ');
  prueba('partido en licor y vino', /Liquor & cocktails \$733/.test(ley) && /Wine \$480/.test(ley), ley);
  const secs = [...h.querySelectorAll('.m-vl-sec')].map(x => x.textContent.replace(/\s+/g, ' ').trim());
  prueba('dos secciones con su total', JSON.stringify(secs) === JSON.stringify(['Liquor & cocktails$733', 'Wine$480']), JSON.stringify(secs));
  const filas = [...h.querySelectorAll('.m-vl-r-din')].map(r => r.textContent.replace(/\s+/g, ' ').trim());
  prueba('los cócteles como cócteles, el que más dinero primero', /^Espresso Martini\s*28 sold \$392\s*32\.3%/.test(filas[0] || ''), filas[0]);
  prueba("un artículo suma sus filas (Tito's 300 + 41, 31 vendidos)", filas.some(f => /^Tito's\s*31 sold \$341/.test(f)), filas.join(' | '));
  const pie = [...h.querySelectorAll('.m-vl-pie')].map(x => x.textContent).join(' | ');
  prueba('al pie, lo que queda fuera', /Not in this report: Beer \$438 · Banquet Beverage \$0/.test(pie), pie);
  prueba('y la línea sin precio, dicha', /1 line came without a price and is not counted/.test(pie), pie);
  prueba('sin cerveza en la lista', !filas.some(f => /IPA|Silver Bar/.test(f)));
  h.querySelector('.m-vl-r-din').click();
  prueba('un artículo de Toast no abre ficha', w.__abierto === null && !!hoja(w));
}

grupo('hoy, a medias');
{
  // Tras el Sync de "Sold": la hoja abre en hoy, llamado "Today", y no
  // lo compara en % contra un día entero.
  const { w, host } = await entorno({ conHoy: true });
  host.querySelector('#mhVentas [data-mas="dinero"]').click();
  await esperar(20);
  const h = hoja(w);
  const dias = [...h.querySelectorAll('.m-tsc-car .m-ts-d span')];
  prueba('hoy, en su día de la semana y elegido', /^Today/.test(dias[2].textContent.trim()) && barras(w)[2].classList.contains('on'),
    dias.map(c => c.textContent.trim()).join(','));
  const tot = h.querySelector('.m-vl-tot').textContent.replace(/\s+/g, ' ');
  prueba('$120 · Today, "So far today"', /\$120\s*net · Today/.test(tot) && /So far today/.test(tot), tot);
  hoja(w).querySelector('#mvTabs [data-vt="botellas"]').click();
  const tb = hoja(w).querySelector('.m-vl-tot').textContent.replace(/\s+/g, ' ');
  prueba('en botellas, igual', /0\.8\s*bottles · 1 product · Today/.test(tb) && /So far today/.test(tb), tb);
}

grupo('Year (2026-12-16, lámina "Sales · vs last year": la semana que viene arriba)');
{
  const { w, host } = await entorno({ ano: true });
  host.querySelector('#mhVentas [data-mas="dinero"]').click();
  await esperar(20);
  prueba('la pestaña Year, la última', JSON.stringify([...hoja(w).querySelectorAll('#mvTabs [data-vt]')].map(b => b.textContent.trim())) === JSON.stringify(['Products', 'Money', 'Week', 'Year']));
  prueba('no se lee el año al abrir Toast', !w.__rutaAno);
  hoja(w).querySelector('#mvTabs [data-vt="ano"]').click();
  prueba('al entrar, "Reading the year…"', /Reading the year/.test(hoja(w).textContent));
  await esperar(20);
  const h = hoja(w);
  prueba('lee desde el 1 de enero del año pasado, sólo lo que usa', /business_date=gte\.2025-01-01/.test(w.__rutaAno) && /select=business_date,closed,complete,totals/.test(w.__rutaAno), w.__rutaAno);
  const sig = h.querySelector('.m-va-sig').textContent.replace(/\s+/g, ' ');
  prueba('arriba la semana que viene, con su número', /Next week · Nov 16 – 22/.test(sig) && /≈ \$9,100/.test(sig), sig);
  prueba('sin ritmo todavía, y lo dice', /No trend yet/.test(sig) && /2025, the same week \(Nov 17 – 23\), as it was/.test(sig), sig);
  prueba('licor y vino de la semana', /Liquor & wine ≈ \$2,100/.test(sig), sig);
  const cifs = h.querySelector('.m-va-sig + .m-trip-car .m-tsc-cifs').textContent.replace(/\s+/g, ' ');
  // Hasta ayer (Nov 10): 314 días × $1,300; noviembre, 10 días.
  prueba('el año, licor y vino y el mes, hasta ayer', /\$408K\s*2026 so far/.test(cifs) && /\$94K\s*liquor & wine/.test(cifs) && /\$13K\s*Nov so far/.test(cifs), cifs);
  prueba('el año sin "vs" (enero de 2025 no está); el mes, con el suyo', /so far\s*\$94K/.test(cifs) && /Nov so far ↗ 0%/.test(cifs), cifs);
  const b = [...h.querySelectorAll('.m-va-g .m-ts-b')];
  prueba('doce meses; diciembre, aún no', b.length === 12 && b[11].classList.contains('fut') && b[10].classList.contains('on'));
  prueba('la raya del año pasado sólo en noviembre (octubre de 2025 empieza el 16)', b.map(x => !!x.querySelector('u')).join() === b.map((x, k) => k === 10).join());
  prueba('dice desde cuándo está el año pasado', /2025 is loaded from Oct 16, 2025/.test(h.textContent));
  hoja(w).querySelector('#mvTabs [data-vt="botellas"]').click();
  hoja(w).querySelector('#mvTabs [data-vt="ano"]').click();
  prueba('volver a la pestaña no lo vuelve a esperar', !/Reading the year/.test(hoja(w).textContent));
}
{
  const { w } = await entorno({ ano: 'falla' });
  w.BarStockMobileSales.abrir({ vista: 'ano', atras: 0, dia: 1 });
  await esperar(30);
  prueba('si no se puede leer, lo que pasó y Try again', /Couldn't read the year: HTTP 500 boom/.test(hoja(w).textContent) && !!hoja(w).querySelector('[data-varetry]'), hoja(w).textContent.replace(/\s+/g, ' ').slice(0, 300));
}
{
  const { w } = await entorno({ ano: true, sin: ['ver_dinero'] });
  w.BarStockMobileSales.abrir({ vista: 'ano', atras: 0, dia: 1 });
  await esperar(20);
  prueba('sin "Money", sin Year (es todo dinero)', !hoja(w).querySelector('#mvTabs [data-vt="ano"]') && hoja(w).querySelector('#mvTabs [data-vt="botellas"]').classList.contains('on'));
}

grupo('sin "Money" (2026-12-03, lámina A: sólo botellas)');
{
  const { w, host } = await entorno({ sin: ['ver_dinero'] });
  w.BarStockMobileSales.abrir({ vista: 'dinero', atras: 0, dia: 1 });
  await esperar(20);
  const h = hoja(w);
  prueba('pedida en dinero, abre en Products', !!h && h.querySelector('#mvTabs [data-vt="botellas"]').classList.contains('on'));
  prueba('sin la pestaña Money', JSON.stringify([...h.querySelectorAll('#mvTabs [data-vt]')].map(b => b.textContent.trim())) === JSON.stringify(['Products', 'Week']));
  const cifs = h.querySelector('.m-tsc-cifs').textContent.replace(/\s+/g, ' ');
  prueba('tres cifras, ninguna en dólares', h.querySelectorAll('.m-tsc-cifs > div').length === 3 && !/\$/.test(cifs) && /6\.3\s*bottles/.test(cifs), cifs);
  prueba('ningún dólar en la pantalla', !/\$/.test(h.textContent), h.textContent.replace(/\s+/g, ' ').slice(0, 200));
  h.querySelector('#mvTabs [data-vt="semana"]').click();
  const wk = hoja(w).textContent.replace(/\s+/g, ' ');
  prueba('Week, sin el neto', !/\$|net/.test(wk), wk.slice(0, 300));
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
})();
