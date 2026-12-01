#!/usr/bin/env node
/*
 * ── TripleSeat en el teléfono: la semana de eventos en una pantalla ──
 *
 * Axel, 2026-11-29, lámina "Events · the week on one screen": una mezcla
 * de B (la semana en barras, tocar un día) y C (pestañas Events | Bottles),
 * llamada TripleSeat y con su logo, en la pantalla y en la tarjeta del
 * Home. Lo que se protege:
 *
 *   1. Cada evento con SUS invitados: lo que se lleva un Silver de 88 es
 *      lo de 88 (eventos-pedido.delEvento), y lo de más es de la semana.
 *   2. Tocar un día filtra los eventos; tocarlo otra vez, la semana.
 *   3. Un bar sin reconocer sale con sus invitados y sin botellas.
 *   4. Ni nombres ni notas del cliente: sólo día, paquete e invitados.
 *   5. Un fallo de TripleSeat se dice con lo que contestó.
 *
 *   node tools/test-tripleseat-telefono.js
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const RAIZ = path.join(__dirname, '..');
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);
const esperar = (ms) => new Promise(r => setTimeout(r, ms || 0));
const t = (x) => (x ? x.textContent.replace(/\s+/g, ' ').trim() : '');

const dia = (k) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' })
  .format(new Date(Date.now() + k * 864e5));
const ev = (k, clave, nombre, inv) => ({ id: k + String(nombre), dia: dia(k), invitados: inv, paquete: clave ? { clave, nombre, tipo: 'open', horas: null } : null, sinReconocer: !clave });
const HOJA = { grupos: [
  { cat: 'Food', total: 1326, lineas: [{ n: 54, nombre: 'Caesar salad', precio: 9 }, { n: 30, nombre: 'Chicken piccata', precio: 28 }] },
  { cat: 'Beverage', total: 1404, lineas: [{ n: 54, nombre: 'Silver Open Bar', precio: 26 }] }] };
const SEMANA = [Object.assign(ev(4, 'silver', 'Silver Open Bar', 88), { id: 58038602, tipo: 'Rehearsal dinner', hoja: HOJA }),
  Object.assign(ev(5, 'consumo', 'Consumption Bar', 60), { tipo: 'Baby shower', hoja: null }), ev(5, 'gold', 'Gold Open Bar', 45),
  ev(6, null, null, 30), ev(10, 'silver', 'Silver Open Bar', 200)];

function entorno(resp) {
  const dom = new JSDOM('<!doctype html><body><div id="mScreens"></div></body>', { url: 'https://x.test/', runScripts: 'outside-only' });
  const w = dom.window;
  w.BARSTOCK_CONFIG = { LOCATION_NAME: 'The Crown Tavern' };
  w.__banda = { titulo: null, sub: null, atras: null, salidas: 0, fui: null };
  w.BarStockMobile = {
    enBanda: (ti, sub) => { w.__banda.titulo = ti; w.__banda.sub = sub; return true; },
    alVolverBanda: (fn) => { w.__banda.atras = fn; },
    salirBanda: () => { w.__banda.salidas++; },
    alIrse: () => () => {}, sinPestana() {}, ir: (x) => { w.__banda.fui = x; }
  };
  w.eval(leer('src/bar-packages.js').replace(/typeof module !== 'undefined' && module\.exports/, 'false'));
  w.eval(leer('src/eventos-pedido.js'));
  w.__pedidas = 0;
  w.BarStockEventosPedido.proximos = async () => { w.__pedidas++; return resp; };
  const f = path.join(RAIZ, 'src/mobile-tripleseat.js');
  if (fs.existsSync(f)) w.eval(fs.readFileSync(f, 'utf8'));
  return w;
}

(async () => {
  grupo('1 · abrir: la banda, el logo y la semana');
  let w = entorno({ estado: 'listo', locacion: 15361, eventos: SEMANA });
  const T = w.BarStockMobileTripleSeat;
  prueba('el módulo existe', !!T && typeof T.abrir === 'function');
  if (!T) { console.log('\n' + mal + ' MAL   ·   ' + (ok + mal) + ' comprobaciones'); process.exit(1); }
  T.abrir();
  await esperar(10);
  const el = () => w.document.querySelector('.m-trip');
  prueba('una pantalla fija (.m-trip) en #mScreens', !!el() && el().parentNode.id === 'mScreens');
  prueba('la banda dice TripleSeat, los 7 días, los eventos y los invitados (sin el de dentro de 10 días)',
    w.__banda.titulo === 'TripleSeat' && w.__banda.sub === 'Next 7 days · 4 events · 223 guests', w.__banda.titulo + ' / ' + w.__banda.sub);
  const logo = el().querySelector('img.m-trip-logo');
  prueba('con el logo de TripleSeat (el de fondo oscuro)', !!logo && /assets\/brands\/tripleseat\.png$/.test(logo.getAttribute('src')), logo && logo.outerHTML);
  const barras = Array.from(el().querySelectorAll('[data-dia]'));
  prueba('siete días en barras, cada uno con sus invitados', barras.length === 7 &&
    barras.map(b => (b.querySelector('em') || {}).textContent || '').join(',') === ',,,,88,105,30', barras.map(b => (b.querySelector('em') || {}).textContent || '').join(','));
  prueba('las pestañas Events | Bottles, en el cristal de las demás (#mtTabs)', Array.from(el().querySelectorAll('#mtTabs [data-tab]')).map(t).join('|') === 'Events|Bottles');

  grupo('2 · Events: un renglón por evento, que se abre');
  const filas = () => Array.from(el().querySelectorAll('.m-trip-ev'));
  prueba('cuatro renglones: día, paquete, invitados y botellas', filas().length === 4 &&
    /Silver/i.test(t(filas()[0])) && /88/.test(t(filas()[0])) && /≈17 btl/.test(t(filas()[0])), filas().map(t).join(' | '));
  prueba('el bar sin reconocer, sin botellas', /not recognized/i.test(t(filas()[3])) && /30/.test(t(filas()[3])) && !/btl/.test(t(filas()[3])), t(filas()[3]));
  filas()[0].querySelector('[data-ev]').click();
  await esperar();
  const ab = filas()[0];
  prueba('al tocarlo: lo que incluye el paquete', /Draught, house wine, house liquor/.test(t(ab)), t(ab));
  prueba('…el vino y el licor', /Wine 7/.test(t(ab)) && /Liquor 9/.test(t(ab)) && !!ab.querySelector('.m-trip-vl'), t(ab));
  prueba('…y lo que más se lleva, con su número', /Nino Ardevi Prosecco Extra Dry Veneto Vintage 3\.9/.test(t(ab)) && /Triage Vodka 2\.5/.test(t(ab)), t(ab));

  grupo('2b · el tipo de evento y la kitchen sheet (Axel, 2026-12-01, lámina "where the kitchen sheet goes", M2)');
  prueba('el tipo, una píldora junto al paquete', /Rehearsal dinner/.test(t(filas()[0].querySelector('.m-trip-ty'))) &&
    /Baby shower/.test(t(filas()[1].querySelector('.m-trip-ty'))) && !filas()[2].querySelector('.m-trip-ty'), filas().map(t).join(' | '));
  const pest = () => Array.from(filas()[0].querySelectorAll('[data-hoja]'));
  prueba('abierto, dos pestañas bajo lo que incluye: What it takes | Kitchen sheet, la primera puesta', pest().map(t).join('|') === 'What it takes|Kitchen sheet' &&
    pest()[0].classList.contains('on'), pest().map(t).join('|'));
  pest()[1].click();
  await esperar();
  const h = () => t(filas()[0]);
  prueba('Kitchen sheet: cada línea por categoría, con cantidad, nombre y precio', /Food/.test(h()) && /54 Caesar salad \$9/.test(h()) && /Beverage/.test(h()) &&
    /54 Silver Open Bar \$26/.test(h()), h());
  prueba('…los totales', /Food \$1,326/.test(t(filas()[0].querySelector('.m-trip-tot'))) && /Beverage \$1,404/.test(t(filas()[0].querySelector('.m-trip-tot'))));
  const a = filas()[0].querySelector('a.m-trip-ts');
  prueba('…y "Open in TripleSeat" al evento, fuera de la app', !!a && a.getAttribute('href') === 'https://app.tripleseat.com/events/58038602' && a.target === '_blank', a && a.outerHTML);
  prueba('…sin las botellas', !/Nino Ardevi/.test(h()) && !filas()[0].querySelector('.m-trip-vl'));
  filas()[1].querySelector('[data-ev]').click();
  await esperar();
  prueba('otro evento abre en la misma pestaña; sin líneas lo dice, con el enlace', /TripleSeat sent no kitchen sheet lines for this event/.test(t(filas()[1])) &&
    !!filas()[1].querySelector('a.m-trip-ts'), t(filas()[1]));
  filas()[1].querySelector('[data-hoja="lleva"]').click();
  await esperar();
  prueba('What it takes vuelve a las botellas', /Nino Ardevi/.test(t(filas()[0])) && /Consumption|host pays/i.test(t(filas()[1])), t(filas()[1]));
  filas()[1].querySelector('[data-ev]').click();
  await esperar();

  filas()[3].querySelector('[data-ev]').click();
  await esperar();
  prueba('el sin reconocer, abierto, dice por qué no hay estimado', /matches no package/i.test(t(filas()[3])), t(filas()[3]));

  grupo('3 · tocar un día filtra; otra vez, la semana');
  el().querySelector(`[data-dia="${dia(5)}"]`).click();
  await esperar();
  prueba('el sábado: sus dos eventos', filas().length === 2 && /2 events · 105 guests/.test(t(el().querySelector('.m-trip-dh'))), t(el().querySelector('.m-trip-dh')) + ' / ' + filas().length);
  prueba('…y su barra encendida', el().querySelectorAll('[data-dia].on').length === 1 && el().querySelector('[data-dia].on').dataset.dia === dia(5));
  el().querySelector(`[data-dia="${dia(5)}"]`).click();
  await esperar();
  prueba('otra vez: la semana entera', filas().length === 4 && !el().querySelector('[data-dia].on'));
  el().querySelector(`[data-dia="${dia(1)}"]`).click();
  await esperar();
  prueba('un día sin eventos lo dice', filas().length === 0 && /No events/.test(t(el())));
  el().querySelector(`[data-dia="${dia(1)}"]`).click();
  await esperar();

  grupo('4 · Bottles: la semana por producto');
  el().querySelector('#mtTabs [data-tab="bot"]').click();
  await esperar();
  const tri = Array.from(el().querySelectorAll('.m-trip-bt')).find(x => /^Triage Vodka/.test(t(x)));
  prueba('cada producto con lo que se llevan los eventos y lo de más', !!tri && /2\.5/.test(t(tri)) && /\+2/.test(t(tri)), tri && t(tri));
  const grupos = Array.from(el().querySelectorAll('.m-trip-gk')).map(t);
  prueba('vino y licor aparte', grupos.join('|') === 'Wine|Liquor', grupos.join('|'));
  const wh = Array.from(el().querySelectorAll('.m-trip-bt')).find(x => /^White Haven/.test(t(x)));
  prueba('lo que no pide de más, con "—"', !!wh && /—/.test(t(wh)), wh && t(wh));

  grupo('5 · lo de más y a Orders');
  const pie = el().querySelector('.m-trip-pie');
  prueba('al final, lo de más de la semana entera', !!pie && /On top of the usual order/i.test(t(pie)) && /\d+ products · \d+ bottles/.test(t(pie)), pie && t(pie));
  pie.querySelector('[data-orders]').click();
  prueba('"Go to Orders" cierra y va a Orders', w.__banda.fui === 'orders' && !el(), String(w.__banda.fui));

  grupo('6 · ni nombres ni notas; atrás cierra; se pide una vez');
  T.abrir();
  await esperar(10);
  prueba('sin nombres de clientes (sólo lo que trae eventos-pedido)', !/Smith|wedding/i.test(el().innerHTML));
  w.__banda.atras();
  prueba('atrás cierra la pantalla y suelta la banda', !el() && w.__banda.salidas >= 1);
  prueba('lo de TripleSeat se pide al abrir (eventos-pedido lo guarda 15 min)', w.__pedidas === 2, String(w.__pedidas));

  grupo('7 · sin eventos, y si TripleSeat falla');
  w = entorno({ estado: 'listo', locacion: 15361, eventos: [] });
  w.BarStockMobileTripleSeat.abrir();
  await esperar(10);
  prueba('sin eventos en 7 días lo dice', /No events with a bar in the next 7 days/.test(t(w.document.querySelector('.m-trip'))), t(w.document.querySelector('.m-trip')));
  w = entorno({ estado: 'error', error: 'TripleSeat contestó 500 a la búsqueda.' });
  w.BarStockMobileTripleSeat.abrir();
  await esperar(10);
  prueba('si TripleSeat falla, lo que contestó', /Could not read TripleSeat/.test(t(w.document.querySelector('.m-trip'))) && /contestó 500/.test(t(w.document.querySelector('.m-trip'))));

  grupo('8 · cargado en su sitio');
  const idx = leer('index.html');
  const pos = (f) => idx.indexOf('src/' + f + '?v=');
  prueba('después de eventos-pedido y antes de mobile-home', pos('mobile-tripleseat.js') > pos('eventos-pedido.js') && pos('mobile-tripleseat.js') < pos('mobile-home.js') && pos('eventos-pedido.js') > 0);
  const css = leer('styles/mobile-app.css');
  prueba('las pestañas en la MISMA regla de cristal que #mhTabs', /:is\(#mhTabs, #mcTabs, #mtTabs/.test(css));
  prueba('lo de debajo se esconde con la regla de :has de Counts y Running out', /body:has\(#mScreens > :is\(\.m-ro, \.m-conteos, \.m-trip\)\) #mScreens > \.m-screen/.test(css));

  console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
  process.exit(mal ? 1 : 0);
})();
