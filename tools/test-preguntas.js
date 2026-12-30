#!/usr/bin/env node
/*
 * ── El buscador que contesta: no inventar un número ───────────────────
 *
 * Axel, 2026-12-30: "¿podamos hacer preguntas sobre la aplicación como,
 * cuánto he vendido de esto? Y me lo diga". Reglas sin IA (preguntas.js)
 * y respuestas con los números de las pantallas (mobile-preguntas.js).
 *
 * Lo que se protege, por orden de lo que dolería:
 *
 *   1. Con duda no contesta: una palabra que no conoce, un nombre mal
 *      escrito o varias botellas nunca dan un número.
 *   2. Lo que aún no se contesta no contesta OTRA cosa ("how much
 *      tequila" no es lo que vendió la casa entera).
 *   3. Los números son los de toast-sales, live-cache, running-out y el
 *      reparto de Sent, no una cuenta propia.
 *   4. Sin permiso de Money no sale ni un $; sin "Orders and invoices",
 *      nada de lo ya pedido.
 *   5. Más atrás de lo que guarda el teléfono, dice hasta dónde llega.
 *   6. Preguntar no escribe ni pide nada por su cuenta.
 *   7. Cada sugerencia que se puede tocar, se contesta.
 *
 * Sin jsdom: responder() devuelve HTML como texto. Datos inventados.
 *
 *   node tools/test-preguntas.js
 */
const path = require('path');
const fs = require('fs');
const vm = require('vm');
const RAIZ = path.join(__dirname, '..');
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

const Q = require('../src/preguntas.js');
const NOMBRES = ["Tito's Vodka", 'Aperol Aperitivo', 'Woodford Reserve Bourbon', 'Bulleit Bourbon', 'Bulleit Rye', 'Casamigos Tequila Blanco',
  'Casamigos Tequila Reposado', 'Don Julio Reposado', 'Campari', 'Triage Vodka', 'Crown Royal Whiskey', '1800 Reposado Tequila', "Seagram's 7 Crown Whiskey",
  "Seagram's VO Canadian Whisky", 'Martini Rossi Sweet Vermouth', 'Southern Comfort Whiskey', 'Nino Prosecco', 'Grey Goose Vodka',
  'Patron Silver Tequila', 'Milagro Silver Tequila', 'Clase Azul Tequila', 'Jose Cuervo Gold Tequila', 'St Germain Elderflower Liqueur'];
const TRAGOS = ['Espresso Martini', 'Chocolate Martini', 'Hugo Spritz', 'Hugo 75', 'Margarita', 'Orange Crush'];
const C = { productos: NOMBRES, tragos: TRAGOS, proveedores: ['LOOP', 'SOUTHERN', 'WINE MERCHANT', 'TRIAGE'], aqui: 'The Crown Tavern' };
const e = (q, o) => Q.entender(q, Object.assign({}, C, o));

grupo('1. entiende, en inglés y en español');
for (const [q, tipo, que] of [
  ['how much titos did we sell yesterday', 'vendido', "Tito's Vodka"], ['cuanto aperol vendi la semana pasada', 'vendido', 'Aperol Aperitivo'],
  ['aperol vendido ayer', 'vendido', 'Aperol Aperitivo'], ['1800 sold last week', 'vendido', '1800 Reposado Tequila'],
  ["seagram's 7 sold", 'vendido', "Seagram's 7 Crown Whiskey"], ['titos last 7 days', 'vendido', "Tito's Vodka"],
  ['did we sell more titos than last week', 'comparar', "Tito's Vodka"], ['when does woodford run out', 'acaba', 'Woodford Reserve Bourbon'],
  ['how long will titos last', 'acaba', "Tito's Vodka"], ['why is don julio running out', 'porque', 'Don Julio Reposado'],
  ['que se me va a acabar esta semana', 'porAcabar', null], ['what are we out of', 'porAcabar', null],
  ['when did we last order campari', 'ultima', 'Campari'], ['last order from southern', 'ultima', null], ['cuando pedi campari', 'ultima', 'Campari'],
  ["what's arriving tomorrow", 'llegada', null], ['que llega el jueves', 'llegada', null], ['did the loop order come complete', 'llegada', null],
  ['cuando llega southern', 'llegada', null], ['espresso martinis last week', 'trago', null], ['how much did we sell yesterday', 'casa', null],
  ['ventas de ayer', 'casa', null], ['do we have any campari', 'hay', 'Campari'], ['donde esta el campari', 'hay', 'Campari']
]) { const r = e(q); prueba(q, r.tipo === tipo && (r.producto || null) === que, JSON.stringify(r)); }
prueba('"last order from southern" es del proveedor, no del Southern Comfort', e('last order from southern').vendor === 'SOUTHERN');
prueba('"triage sold" es la botella; "the triage order", el proveedor', e('triage sold last week').producto === 'Triage Vodka' && e('did the triage order arrive').vendor === 'TRIAGE');
const dd = e('se vende mas bulleit bourbon o woodford');
prueba('compara dos botellas', dd.tipo === 'dos' && dd.productos.join() === 'Bulleit Bourbon,Woodford Reserve Bourbon', JSON.stringify(dd));

grupo('2. con duda, no contesta');
{
  const r = e('how much titos did ana sell');
  prueba('una palabra que no conoce: la dice', r.tipo === 'no' && r.raras.join() === 'ana' && r.pregunta, JSON.stringify(r));
  prueba('mal escrito: propone, no contesta', e('how much woodfrod did we sell').tipo === 'quisiste' && e('how much woodfrod did we sell').opciones[0] === 'Woodford Reserve Bourbon');
  prueba('varias: pregunta cuál', e('how much casamigos did we sell').tipo === 'cual' && e('how much casamigos did we sell').opciones.length === 2);
  prueba('tocada una, ya no pregunta', e('how much casamigos did we sell', { fijo: ['Casamigos Tequila Blanco'] }).producto === 'Casamigos Tequila Blanco');
  const m = e('how many martinis did we sell last weekend');
  prueba('"martinis" son los tragos, no la Martini & Rossi', m.tipo === 'cual' && m.bebidas && m.opciones.length === 2, JSON.stringify(m));
  prueba('quién lo vendió no se guarda', e('which bartender sells the most').tipo === 'imposible');
  prueba('lo que se venderá, tampoco', e('how much will we sell saturday').tipo === 'imposible');
  prueba('un número suelto no se ignora', e('titos from dec 1 to dec 15').tipo === 'no');
  prueba('una palabra sola que no es nada no es una pregunta', !e('zzz').pregunta);
}

grupo('3. lo que aún no contesta no contesta otra cosa');
for (const [q, de] of [['how much tequila did we sell yesterday', 'clase'], ['how much loop did we sell', 'proveedor'], ['how many cocktails did we sell', 'cocteles'],
  ['what didnt sell this week', 'quieto'], ['this month vs last month', 'comparar'], ['saturday vs last year', 'comparar']]) {
  const r = e(q); prueba(q, r.tipo === 'luego' && r.de === de, JSON.stringify(r));
}
for (const q of ['price of titos', 'how much did we spend with loop', 'what sold the most yesterday', 'add 3 aperol to the order', 'what parties do we have this week',
  'does wb have campari', 'how much campari did wb sell', "what's in an espresso martini"]) {
  const t = e(q).tipo;
  prueba(q + ' → no es de las cinco', !['vendido', 'casa', 'trago', 'comparar', 'dos', 'acaba', 'porque', 'porAcabar', 'ultima', 'llegada'].includes(t), t);
}

grupo('4. los días');
{
  const h = '2026-12-30', f = (q, fut) => { const r = Q.fechas(e(q).per, h, fut); return r && r.de + '/' + r.a; };   // miércoles
  prueba('esta semana empieza el lunes', f('titos this week') === '2026-12-28/2026-12-30', f('titos this week'));
  prueba('la pasada, entera', f('titos last week') === '2026-12-21/2026-12-27');
  prueba('el sábado es el que pasó', f('titos sold saturday') === '2026-12-26/2026-12-26');
  prueba('y para lo que llega, el que viene', f('what arrives saturday', true) === '2027-01-02/2027-01-02');
  prueba('el fin pasado, de viernes a domingo', f('titos last weekend') === '2026-12-25/2026-12-27');
  prueba('"the 24th" y "12/24"', f('titos sold the 24th') === '2026-12-24/2026-12-24' && f('titos sold 12/24') === '2026-12-24/2026-12-24');
  prueba('diciembre, hasta hoy', f('titos in december') === '2026-12-01/2026-12-30');
  prueba('julio es el que pasó', f('titos in july') === '2026-07-01/2026-07-31');
  prueba('Thanksgiving, el cuarto jueves', f('titos sold on thanksgiving') === '2026-11-26/2026-11-26', f('titos sold on thanksgiving'));
  prueba('Don Julio no es julio', !e('don julio sold').per);
}

// ── Las respuestas, con una app de mentira ───────────────────────────
const HOY = '2026-12-30';
const AHORA = Date.parse('2026-12-30T21:00:00Z');          // miércoles, 4 PM en Nueva York
const mas = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);
const redes = [];
class Reloj extends Date { constructor(...a) { if (a.length) super(...a); else super(AHORA); } static now() { return AHORA; } }
const permisos = { no: [] };
const w = {
  state: { master: NOMBRES.map(item => ({ item, vendor: 'LOOP', suggested: 4, onHand: 5, value: 20 })), orderHistory: [
    { id: 'o1', vendor: 'LOOP', createdAt: '2026-12-28T15:00:00Z', arrivesAt: '2026-12-29T12:00:00Z', poNumber: 'ZZ-0101', totalUnits: 8, subtotal: 200,
      items: [{ item: "Tito's Vodka", finalOrder: 6 }, { item: 'Campari', finalOrder: 2 }] },
    { id: 'o2', vendor: 'SOUTHERN', createdAt: '2026-12-29T15:00:00Z', arrivesAt: '2026-12-31T21:00:00Z', poNumber: 'ZZ-0102', totalUnits: 3, subtotal: 90,
      items: [{ item: 'Woodford Reserve Bourbon', finalOrder: 3 }] },
    { id: 'o3', vendor: 'TRANSFER', createdAt: '2026-12-30T15:00:00Z', arrivesAt: '2026-12-30T15:00:00Z', poNumber: '', totalUnits: 1, items: [{ item: 'Campari', finalOrder: 1 }] } ] },
  parAdjustments: new Map(), BARSTOCK_CONFIG: { LOCATION_NAME: 'The Crown Tavern' },
  BarStockGuest: { puede: (k) => !permisos.no.includes(k) },
  BarStockVendorDelivery: { fecha: (iso) => new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(iso)).replace(',', '') + ' · 7:00 AM' },
  BarStockOrderReceipts: { mismoNombre: (a, b) => a.toLowerCase() === b.toLowerCase() }
};
w.window = w;
const ctxVm = vm.createContext({ window: w, Date: Reloj, Intl, Math, JSON, Map, Set, Number, String, Object, Array, Promise, isFinite, isNaN, parseInt, parseFloat, RegExp,
  console: { warn() {}, log() {} }, fetch: (u) => { redes.push(u); return Promise.reject(new Error('no')); }, setTimeout, clearTimeout });
const carga = (f) => vm.runInContext(leer('src/' + f + '.js'), ctxVm);

// Toast: cada día 1 Tito's y medio Campari; los sábados, el doble.
const dias = [], porT = {}, porC = {}, venta = [];
for (let k = 91; k >= 1; k--) {
  const d = mas(HOY, -k), x = new Date(d + 'T12:00:00Z').getUTCDay() === 6 ? 2 : 1;
  dias.push({ business_date: d, complete: true, closed: true, fetched_at: '2026-12-30T10:00:00Z' });
  porT[d] = x; porC[d] = x / 2;
  venta.push({ business_date: d, toast_item_name: 'Hugo Spritz', quantity: 3 * x, net: 30 * x, sales_category: 'Liquor' }, { business_date: d, toast_item_name: 'Bogle', quantity: 1, net: 10, sales_category: 'Wine' });
}
w.BarStockToastUsage = { diaDeNegocio: () => HOY, ventasDesde: async () => ({ productos: [{ producto: "Tito's Vodka", porDia: porT }, { producto: 'Campari', porDia: porC }, { producto: 'Bulleit Bourbon', porDia: porC }, { producto: 'Woodford Reserve Bourbon', porDia: porT }], ventas: venta, dias }) };
w.BarStockToastRecipes = { recetas: () => [{ tipo: 'cocktail', nombre: 'Hugo Spritz', titulo: 'Hugo Spritz', tambien: [] }] };
const fila = { "Tito's Vodka": { txt: 'Out Sat', tono: 'a', enDias: 3, dia: '2027-01-02' } };
w.BarStockLiveCache = { listo: () => true, cargar() {}, cuanto: (r) => r.item === 'Campari' ? 0 : 5, texto: (r) => r.item === 'Campari' ? '0' : '≈5.0', vivo: () => null,
  toastLoVende: (r) => ["Tito's Vodka", 'Woodford Reserve Bourbon'].includes(r.item), agota: (r) => fila[r.item] || null, medianas: (r) => r.item === "Tito's Vodka" ? [1, 1, 1, 1, 1, 1, 2] : null, fila: () => null };
w.BarStockRunningOut = { SEMANAS_MIN: 4, lista: () => [{ r: w.state.master[0], item: "Tito's Vodka", dias: 3, out: fila["Tito's Vodka"], fuera: false }] };
let llego = null;
w.BarStockLive = { reparto: () => llego, leerReparto: async () => llego };
carga('toast-sales'); carga('preguntas'); carga('mobile-preguntas');
const P = w.BarStockMobilePreguntas;
const texto = (h) => String(h || '').replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const pedidas = [];
const cx = { preguntar: (t, o) => pedidas.push([t, o]), abrirItem() {}, repintar() {} };
const di = (q, o) => { const r = P.responder(q, o || null, cx); return r ? (r.tarjetas ? '[' + r.tarjetas.map(x => x.item).join() + ']' : texto(r.html)) : null; };

(async () => {
  P.vacio(cx);
  await new Promise(r => setTimeout(r, 20));

  grupo('5. los números son los de las pantallas');
  const V = await w.BarStockToastSales.ahora();
  const deSales = (n, f) => (w.BarStockToastSales.masVendido(V.base, f, 'botellas').find(x => x.nombre === n) || {}).botellas;
  const sem = w.BarStockToastSales.semanaCal(V, 1);
  prueba('la semana pasada: lo de Sales', di('how much titos did we sell last week').includes(' ' + deSales("Tito's Vodka", sem.fechas) + ' bottles') && deSales("Tito's Vodka", sem.fechas) === 8, di('how much titos did we sell last week'));
  {
    // 0.9496 en la semana: Sales lo pasa a 0.95 y enseña 1.
    const antes = {}; for (const d of sem.fechas) { antes[d] = porC[d]; porC[d] = 0.9496 / 7; }
    prueba('redondea igual que Sales (0.9496 → 1)', / 1 bottle /.test(di('campari sold last week')), di('campari sold last week'));
    Object.assign(porC, antes);
  }
  prueba('el sábado: 2, contra un sábado normal', /Sat Dec 26 Tito's Vodka 2 bottles Same as a usual Saturday \(2 bottles\)/.test(di('titos sold saturday')), di('titos sold saturday'));
  prueba('la casa, en dinero: el total de la tarjeta del Home', di('how much did we sell last week').includes('$' + Math.round(sem.total.dinero)), di('how much did we sell last week'));
  prueba('un cóctel, en tragos', /Hugo Spritz 24 drinks/.test(di('hugo spritz last week')), di('hugo spritz last week'));
  prueba('dos botellas: cuál vendió más', /Woodford Reserve sold more/.test(di('se vende mas bulleit bourbon o woodford')), di('se vende mas bulleit bourbon o woodford'));
  prueba('cuándo se acaba: lo de la ficha', /Tito's Vodka Out Sat ≈5.0 left/.test(di('when does titos run out')), di('when does titos run out'));
  prueba('en cero: "Out now"', /Campari Out now/.test(di('when does campari run out')), di('when does campari run out'));
  prueba('qué se acaba: la lista de Running out', /1 product Tito's Vodka .* Out Sat/.test(di("what's running out this week")), di("what's running out this week"));
  prueba('la última orden, sin contar el transfer', /Last order ZZ-0101 Campari Mon Dec 28 2 bottles from LOOP/.test(di('when did we last order campari')), di('when did we last order campari'));
  prueba('qué viene', /On the way ZZ-0102 SOUTHERN order Tomorrow/.test(di("what's on the way")), di("what's on the way"));

  grupo('6. si llegó completa: el reparto de Sent');
  prueba('sin haberlo leído, no lo dice', !/complete\.|short/.test(di('did the loop order come complete')), di('did the loop order come complete'));
  const rep = (a, b) => ({ ordenes: [{ id: 'f1', app_order_id: 'o1' }], enlazadas: new Set(['f1']), repartido: new Map([['f1', [{ item: "Tito's Vodka", pedido: 6, recibido: a }, { item: 'Campari', pedido: 2, recibido: b }]]]) });
  llego = rep(6, 2); prueba('todo: completa', /8 of 8 bottles .*It came complete/.test(di('did the loop order come complete')), di('did the loop order come complete'));
  llego = rep(6, 1); prueba('una de menos: cuál', /7 of 8 .*1 product came short\. Campari Ordered 2, the invoice has 1 1 short/.test(di('did the loop order come complete')), di('did the loop order come complete'));
  llego = rep(0, 0); prueba('sin factura: lo dice y no adivina', /there is no invoice yet/.test(di('did the loop order come complete')), di('did the loop order come complete'));
  llego = rep(1, 0); prueba('casi nada en la factura: falta una, no 2 productos', /One is probably missing/.test(di('did the loop order come complete')), di('did the loop order come complete'));
  llego = rep(6, 2);

  grupo('7. permisos');
  permisos.no = ['ver_dinero'];
  const todas = ['how much did we sell last week', 'how much wine did we sell saturday', 'titos last week', 'hugo spritz last week', 'when did we last order titos', 'price of titos', 'how much did we spend with loop', "what's on the way", 'did the loop order come complete'];
  prueba('sin Money, ni un $', todas.every(q => !/\$/.test(di(q))), todas.find(q => /\$/.test(di(q))));
  prueba('y contesta en botellas', /12 bottles|bottles/.test(di('how much did we sell last week')));
  permisos.no = ['ver_ordenes'];
  prueba('sin "Orders and invoices": nada de lo pedido', ['when did we last order titos', 'did the loop order come complete', 'last order'].every(q => /does not include sent orders/.test(di(q))));
  prueba('ni en la tarjeta de cuándo se acaba, ni en las sugerencias', !/Last order|last order/.test(di('when does titos run out')) && !/last order|come complete/.test(texto(P.vacio(cx))), texto(P.vacio(cx)));
  permisos.no = [];

  grupo('8. hasta dónde llega');
  prueba('julio: dice desde cuándo guarda, sin número', /since Sep 30/.test(di('titos in july')) && !/\d bottles/.test(di('titos in july')), di('titos in july'));
  prueba('mañana no ha pasado', !/\d bottles/.test(di('titos sold tomorrow')), di('titos sold tomorrow'));
  prueba('hoy sin Sync: lo dice, no "0"', /has not synced today/.test(di('how much titos did we sell today')), di('how much titos did we sell today'));
  prueba('lo que Toast nunca vendió no son 0 botellas', !/ 0 bottles/.test(di('aperol sold last week')), di('aperol sold last week'));
  prueba('lo que no está, se dice', /can’t answer that yet/.test(di('price of titos')) && /can’t answer that yet/.test(di('how much tequila did we sell yesterday')));

  grupo('9. las sugerencias');
  for (const [q, o] of [['', 0], ['how', 1], ['cuanto', 1], ['when', 1], ['que', 1], ['did', 1]]) {
    pedidas.length = 0;
    const r = o ? P.responder(q, null, cx) : { html: P.vacio(cx) };
    const n = (String(r && r.html).match(/data-pq=/g) || []).length;
    // Se tocan todas, como en el teléfono.
    const caja = { querySelectorAll: () => Array.from({ length: n }, (_, i) => ({ dataset: { pq: String(i) }, set onclick(f) { f({ preventDefault() {}, stopPropagation() {} }); } })) };
    P.enganchar(caja);
    const malas = pedidas.filter(([t, op]) => { const s = di(t, op); return !s || /can’t answer|Not sure|don’t know/.test(s); });
    prueba((q ? '"' + q + '"' : 'vacío') + ': ' + pedidas.length + ', y todas se contestan', pedidas.length > 0 && !malas.length, JSON.stringify(malas));
  }
  prueba('"ti" a medias propone Tito’s', /How much Tito's did we sell this week\?/.test(di('how much ti')), di('how much ti'));
  prueba('"zzz" no es una pregunta: Buscar dice lo de siempre', P.responder('zzz', null, cx) === null);
  prueba('una botella escrita de otra forma sale en su tarjeta', di('do we have any campari') === '[Campari]');

  grupo('10. sin Toast');
  {
    const tp = w.BarStockToastUsage.ventasDesde;
    w.BarStockToastUsage.ventasDesde = async () => ({ productos: [], ventas: [], dias: [] });
    w.BarStockToastSales._reset(); w.BARSTOCK_CONFIG.LOCATION_NAME = 'Otro Bar';
    w.BarStockProductWeeks = { semanas: async () => [{ semana: '2026-12-13', usado: 4 }, { semana: '2026-12-20', usado: 6 }] };
    P.vacio(cx); await new Promise(r => setTimeout(r, 20));
    prueba('ninguna sugerencia de ventas', !/did we sell/.test(texto(P.vacio(cx))), texto(P.vacio(cx)));
    di('titos last week'); await new Promise(r => setTimeout(r, 20));
    prueba('contesta con los conteos, y lo dice', /Used by count Week of Dec 20 Tito's Vodka 6 bottles/.test(di('titos last week')), di('titos last week'));
    prueba('la casa no: dice por qué', /No Toast sales here/.test(di('how much did we sell yesterday')));
    w.BarStockToastUsage.ventasDesde = tp;
  }

  grupo('11. no toca nada');
  prueba('ni una petición propia', redes.length === 0, redes.join());
  const src = leer('src/mobile-preguntas.js');
  prueba('ni fetch ni escrituras en el archivo', !/fetch\(|method:|\.escribir\(|supabase/i.test(src.replace(/\/\/.*/g, '')));
  prueba('lee el reparto sin la carga de Sent, que escribe enlaces', !/BarStockMobileHistory/.test(src) && /leerReparto/.test(src));
  const bus = leer('src/mobile-search.js');
  prueba('Buscar mira primero las botellas', /let res = buscar\(_q\);[\s\S]{0,300}!res\.length && PQ \? PQ\.responder/.test(bus));
  prueba('y el escritorio sigue igual', !/Preguntas/.test(leer('src/desk-search.js')));
  const idx = leer('index.html'), en = (f) => idx.indexOf('src/' + f + '.js');
  prueba('se cargan antes que Buscar', en('preguntas') > 0 && en('preguntas') < en('mobile-preguntas') && en('mobile-preguntas') < en('mobile-search'));

  console.log('\n' + ok + ' ok, ' + mal + ' mal');
  process.exit(mal ? 1 : 0);
})();
