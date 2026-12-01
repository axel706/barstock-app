#!/usr/bin/env node
/*
 * ── TripleSeat en el escritorio: la sección (S1) ──────────────────────
 *
 * Axel, 2026-11-29, lámina "TripleSeat · on the desktop", S1: "como Sent":
 * la semana arriba (las cifras y los días en barras, tocar uno filtra), los
 * eventos por día a la izquierda y el elegido a la derecha (lo que incluye
 * su paquete, sus botellas, vino contra licor y todo lo que se lleva), la
 * vista Bottles (la semana por producto) y la barra de cristal de abajo con
 * lo de más y "Go to Orders". Lo que se protege:
 *
 *   1. Las cuentas son las del teléfono (eventos-pedido): cada evento con
 *      SUS invitados; lo de más, de la semana.
 *   2. La sección entra en la barra lateral con su número, y "See events"
 *      del Home la abre.
 *   3. Un bar sin reconocer se dice sin botellas; un fallo, con lo que
 *      contestó TripleSeat; sin TripleSeat (Harvest), lo dice.
 *   4. Ni nombres ni notas del cliente.
 *
 *   node tools/test-tripleseat-escritorio.js
 */
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const existe = f => fs.existsSync(path.join(RAIZ, f));

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);
const esperar = (ms) => new Promise(r => setTimeout(r, ms || 0));
const t = (x) => (x ? x.textContent.replace(/\s+/g, ' ').trim() : '');

const SHELL = leer('src/desk-shell.js');
const DT = existe('src/desk-tripleseat.js') ? leer('src/desk-tripleseat.js') : '';
const INDEX = leer('index.html');
const dia = (k) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' })
  .format(new Date(Date.now() + k * 864e5));
const ev = (k, clave, nombre, inv) => ({ id: k + String(nombre), dia: dia(k), invitados: inv, paquete: clave ? { clave, nombre, tipo: 'open' } : null, sinReconocer: !clave });
const HOJA = { grupos: [
  { cat: 'Food', total: 1326, lineas: [{ n: 54, nombre: 'Caesar salad', precio: 9 }, { n: 30, nombre: 'Chicken piccata', precio: 28 }, { n: 1, nombre: null, precio: 0 }] },
  { cat: 'Beverage', total: 1404, lineas: [{ n: 54, nombre: 'Silver Open Bar', precio: 26 }] }] };
const SEMANA = [Object.assign(ev(4, 'silver', 'Silver Open Bar', 88), { id: 58038602, tipo: 'Rehearsal dinner', hoja: HOJA }),
  Object.assign(ev(5, 'consumo', 'Consumption Bar', 60), { tipo: 'Baby shower', hoja: null }), ev(5, 'gold', 'Gold Open Bar', 45),
  ev(6, null, null, 30), ev(10, 'silver', 'Silver Open Bar', 200)];

function escenario(resp, nombre) {
  const w = new JSDOM('<!doctype html><body class="dk"><div class="wrap"></div></body>', { runScripts: 'outside-only' }).window;
  w.BARSTOCK_CONFIG = { LOCATION_NAME: nombre || 'The Crown Tavern' };
  w.eval(leer('src/bar-packages.js'));
  w.eval(leer('src/eventos-pedido.js'));
  w.__pedidas = 0;
  w.BarStockEventosPedido.proximos = async () => { w.__pedidas++; return resp; };
  w.__registro = null; w.__ir = [];
  w.BarStockDeskHeader = { registrar: (s, spec) => { w.__registro = { s, spec }; }, refrescar() {}, vacio: () => '<span class="vacio"></span>' };
  w.BarStockMobile = { ir: (x) => w.__ir.push(x) };
  if (DT) w.eval(DT);
  return w;
}
async function abrir(w) {
  const sec = w.document.getElementById('tripleseatSection');
  if (sec) { sec.classList.add('bs-active-section'); await esperar(20); }
  return sec;
}

(async () => {
  grupo('1. Una sección de la barra lateral, con su número; See events del Home la abre');
  prueba('TripleSeat en la barra lateral, tras Transfers, con su número', /id: 'transfers'[\s\S]{0,600}\{ id: 'tripleseat', label: 'TripleSeat', icon: 'ti-calendar-event', sec: 'tripleseat',\s*\n\s*cuenta:/.test(SHELL));
  prueba('el archivo existe', !!DT);
  if (!DT) { console.log('\n' + mal + ' MAL   ·   ' + (ok + mal) + ' comprobaciones'); process.exit(1); }

  grupo('2. La semana, los eventos y el elegido (S1)');
  let w = escenario({ estado: 'listo', locacion: 15361, eventos: SEMANA });
  const sec = w.document.getElementById('tripleseatSection');
  prueba('crea su sección con la forma estándar y registra su header', !!sec && sec.classList.contains('dk-pantalla') && w.__registro && w.__registro.s === 'tripleseat');
  await abrir(w);
  const el = () => w.document.getElementById('dkTrip');
  const cab = () => el().querySelector('.dktr-cab');
  prueba('arriba el logo de TripleSeat', !!cab().querySelector('img[src="assets/brands/tripleseat.png"]'));
  prueba('…las cifras de la semana: eventos, invitados, ≈ botellas (sin el de dentro de 10 días)', /4 events/.test(t(cab())) && /223 guests/.test(t(cab())) && /≈31 bottles/.test(t(cab())), t(cab()));
  const barras = () => [...cab().querySelectorAll('[data-dia]')];
  prueba('…y los siete días en barras, con sus invitados', barras().length === 7 && barras().map(b => t(b.querySelector('em'))).join(',') === ',,,,88,105,30',
    barras().map(b => t(b.querySelector('em'))).join(','));
  const filas = () => [...el().querySelectorAll('#dktrLista [data-ev]')];
  prueba('a la izquierda, un renglón por evento: día, paquete, invitados, ≈ botellas', filas().length === 4 && /Silver/.test(t(filas()[0])) &&
    /88/.test(t(filas()[0])) && /≈17 btl/.test(t(filas()[0])) && /—/.test(t(filas()[3])), filas().map(t).join(' | '));
  prueba('…por día, con su rótulo', [...el().querySelectorAll('#dktrLista .dktr-k')].length === 3);
  const det = () => el().querySelector('#dktrDet');
  prueba('a la derecha, el primero elegido: su paquete, el día y los invitados', /Silver Open Bar/.test(t(det())) && /88 guests/.test(t(det())) && filas()[0].classList.contains('sel'), t(det()).slice(0, 120));
  prueba('…lo que incluye, las botellas, el vino y el licor', /Draught, house wine, house liquor/.test(t(det())) && /≈17 bottles/.test(t(det())) &&
    /7 wine/.test(t(det())) && /9 liquor/.test(t(det())) && !!det().querySelector('.dktr-vl'), t(det()));
  prueba('…y TODO lo que se lleva, cada uno con su número', /Nino Ardevi Prosecco Extra Dry Veneto Vintage Wine 3\.9/.test(t(det())) && /Hendrick's Gin Liquor 0\.4/.test(t(det())), t(det()));
  filas()[3].click(); await esperar();
  prueba('el bar sin reconocer, sin botellas y dice por qué', /not recognized/i.test(t(det())) && /matches no package/.test(t(det())) && !/bottles/.test(t(det())), t(det()));
  filas()[1].click(); await esperar();
  prueba('elegir otro lo pone a la derecha', /Consumption Bar/.test(t(det())) && /The host pays for what is poured/.test(t(det())));

  grupo('3. Tocar un día filtra; otra vez, la semana');
  cab().querySelector(`[data-dia="${dia(5)}"]`).click(); await esperar();
  prueba('ese día: sus dos eventos, y su barra encendida', filas().length === 2 && !!cab().querySelector(`[data-dia="${dia(5)}"].on`), String(filas().length));
  cab().querySelector(`[data-dia="${dia(5)}"]`).click(); await esperar();
  prueba('otra vez: la semana entera', filas().length === 4 && !cab().querySelector('[data-dia].on'));

  grupo('4. Bottles: la semana por producto');
  const spec = w.__registro.spec;
  prueba('las vistas del header: Events · Bottles', /Events/.test(spec.vistas()) && /Bottles/.test(spec.vistas()));
  const tmp = w.document.createElement('div'); tmp.innerHTML = spec.vistas();
  spec.alClic({}, tmp.querySelector('[data-vista="bot"]')); await esperar();
  const bts = () => [...el().querySelectorAll('.dktr-bt')];
  const tri = bts().find(x => /^Triage Vodka/.test(t(x)));
  prueba('cada producto con lo que se llevan los eventos y lo de más', !!tri && /2\.5/.test(t(tri)) && /\+2/.test(t(tri)), tri && t(tri));
  prueba('vino y licor aparte', [...el().querySelectorAll('.dktr-gk')].map(t).join('|') === 'Wine|Liquor');
  spec.alClic({}, Object.assign(tmp.querySelector('[data-vista="ev"]'))); await esperar();
  prueba('de vuelta a Events', filas().length === 4);

  grupo('5. La barra de abajo: lo de más y a Orders');
  const pie = () => el().querySelector('.dktr-pie');
  prueba('lo de más de la semana entera', /On top of the usual/.test(t(pie())) && /\d+ products · \d+ bottles/.test(t(pie())), t(pie()));
  pie().querySelector('[data-orders]').click();
  prueba('"Go to Orders" va a Orders', w.__ir.join(',') === 'orders', w.__ir.join(','));
  prueba('es LA barra de cristal de todos los pies (desk-header.css)', /#dkTrip \.dktr-pie/.test(leer('styles/desk-header.css').match(/:is\(#dkOrd \.dko-pie[^{]*\{/)[0]));
  prueba('el número de la barra lateral: los eventos de los próximos 7 días', w.BarStockDeskTripleSeat.cuenta() === 4, String(w.BarStockDeskTripleSeat.cuenta()));
  prueba('ni nombres ni notas del cliente', !/Smith|wedding/i.test(el().innerHTML));

  grupo('5b. El tipo de evento y la kitchen sheet (Axel, 2026-12-01, lámina "where the kitchen sheet goes", M2)');
  spec.alClic({}, tmp.querySelector('[data-vista="ev"]')); await esperar();
  filas()[0].click(); await esperar();
  prueba('el tipo, una píldora junto al paquete, en la lista', /Rehearsal dinner/.test(t(filas()[0].querySelector('.m-trip-ty'))) &&
    /Baby shower/.test(t(filas()[1].querySelector('.m-trip-ty'))) && !filas()[2].querySelector('.m-trip-ty'), filas().map(f => t(f)).join(' | '));
  prueba('…y en el elegido', /Rehearsal dinner/.test(t(det().querySelector('.m-trip-ty'))));
  const pest = () => [...det().querySelectorAll('[data-hoja]')];
  prueba('debajo de las cifras, dos pestañas: What it takes | Kitchen sheet, la primera puesta', pest().map(t).join('|') === 'What it takes|Kitchen sheet' &&
    pest()[0].classList.contains('on') && /What it usually takes/.test(t(det())), pest().map(t).join('|'));
  pest()[1].click(); await esperar();
  prueba('Kitchen sheet: cada línea por categoría, con cantidad, nombre y precio', /Food/.test(t(det())) && /54 Caesar salad \$9/.test(t(det())) &&
    /30 Chicken piccata \$28/.test(t(det())) && /Beverage/.test(t(det())) && /54 Silver Open Bar \$26/.test(t(det())), t(det()));
  prueba('…el total de cada categoría', /Food \$1,326/.test(t(det().querySelector('.dktr-tot'))) && /Beverage \$1,404/.test(t(det().querySelector('.dktr-tot'))), t(det().querySelector('.dktr-tot')));
  prueba('…una línea sin nombre no se inventa uno', /1 — —/.test(t(det())) || /1 —/.test(t(det())), t(det()));
  const a = det().querySelector('a.dktr-ts');
  prueba('…y "Open in TripleSeat", al evento, en otra pestaña', !!a && a.getAttribute('href') === 'https://app.tripleseat.com/events/58038602' && a.target === '_blank' && /noopener/.test(a.rel), a && a.outerHTML);
  prueba('…sin lo de las botellas', !/What it usually takes/.test(t(det())) && pest()[1].classList.contains('on'));
  filas()[1].click(); await esperar();
  prueba('otro evento se abre en la misma pestaña; sin líneas lo dice, con el enlace', pest()[1].classList.contains('on') &&
    /TripleSeat sent no kitchen sheet lines for this event/.test(t(det())) && !!det().querySelector('a.dktr-ts'), t(det()));
  filas()[3].click(); await esperar();
  prueba('un bar sin reconocer también tiene las dos pestañas', pest().length === 2);
  pest()[0].click(); await esperar();
  prueba('…y vuelve a What it takes', /not recognized/i.test(t(det())) && pest()[0].classList.contains('on'));
  filas()[0].click(); await esperar();

  grupo('6. Sin eventos, un fallo, y sin TripleSeat');
  w = escenario({ estado: 'listo', locacion: 15361, eventos: [] });
  await abrir(w);
  prueba('sin eventos lo dice', /No events with a bar in the next 7 days/.test(t(w.document.getElementById('dkTrip'))));
  w = escenario({ estado: 'error', error: 'TripleSeat contestó 500 a la búsqueda.' });
  await abrir(w);
  prueba('un fallo, con lo que contestó', /Could not read TripleSeat/.test(t(w.document.getElementById('dkTrip'))) && /contestó 500/.test(t(w.document.getElementById('dkTrip'))));
  w = escenario({ estado: 'sinLocacion' }, 'Harvest Seasonal');
  await abrir(w);
  prueba('sin TripleSeat en la locación, lo dice', /not linked to TripleSeat/.test(t(w.document.getElementById('dkTrip'))));

  grupo('7. Cargado en su sitio');
  const i = (f) => INDEX.indexOf(f);
  prueba('desk-tripleseat.js después de eventos-pedido y antes de desk-shell.js', i('src/desk-tripleseat.js') > i('src/eventos-pedido.js') &&
    i('src/desk-tripleseat.js') < i('src/desk-shell.js') && i('src/desk-tripleseat.js') > i('src/desk-header.js'));
  prueba('con su hoja de estilos', i('styles/desk-tripleseat.css') > 0 && existe('styles/desk-tripleseat.css'));

  console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
  process.exit(mal ? 1 : 0);
})();
