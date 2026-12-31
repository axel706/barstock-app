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
  ['ventas de ayer', 'casa', null], ['do we have any campari', 'hay', 'Campari'], ['donde esta el campari', 'donde', 'Campari']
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

grupo('3. las demás de la lámina, cada una en lo suyo');
for (const [q, tipo, x] of [
  ['what sells the most', 'top', (r) => !r.menos], ['lo menos vendido de la semana', 'top', (r) => r.menos && r.per], ['which cocktail sells the most', 'top', (r) => r.cocteles], ['best selling tequila', 'top', (r) => r.cat === 'tequila'],
  ['which day did we sell the most', 'topDia'], ['how much tequila did we sell yesterday', 'suma', (r) => r.cat === 'tequila'], ['how much loop did we sell', 'suma', (r) => r.vendor === 'LOOP'],
  ['how many cocktails did we sell', 'tragos'], ['what didnt sell this week', 'quieto', (r) => r.per], ['what hasnt moved', 'quieto', (r) => !r.per], ['que lleva semanas sin moverse', 'quieto', (r) => !r.per],
  ['this month vs last month', 'periodos', (r) => r.pers.length === 2], ['vendimos mas el viernes o el sabado', 'periodos'], ['saturday vs last year', 'ano', (r) => r.per.k === 'dia' && !(r.per.ano < 0)], ['cuanto vendimos el sabado contra el ano pasado', 'ano'],
  ['how much titos should i order', 'pedir', (r) => r.producto === "Tito's Vodka"], ['que me falta por mandar', 'pedirTodo'], ['what do i need to order from loop', 'pedirTodo', (r) => r.vendor === 'LOOP'],
  ['price of titos', 'precio', (r) => r.producto === "Tito's Vodka"], ['how much is campari', 'precio'], ['que subio de precio', 'precio', (r) => !r.producto && r.sube], ['who sells campari cheaper', 'barato'],
  ['how much did we spend with loop this month', 'gasto', (r) => r.vendor === 'LOOP'], ['liquor cost', 'costo', (r) => r.clase === 'licor'], ['how much does an espresso martini cost', 'costoTrago'], ['whats the shelf worth', 'estante'],
  ['cuando fue el ultimo conteo', 'conteo'], ['who counted', 'conteo', (r) => r.quien], ['que salio corto', 'corto'], ['what keeps coming up short', 'corto', (r) => r.repite], ['como va la prueba del pour', 'prueba'],
  ["what's in an espresso martini", 'receta', (r) => r.bebida === 'Espresso Martini'], ['which drinks use campari', 'receta', (r) => r.producto === 'Campari'],
  ['what parties do we have this week', 'eventos'], ['cuantos invitados el sabado', 'eventos'], ['whats rising', 'tendencia'], ['cuando sube el campari', 'tendencia', (r) => r.producto === 'Campari'],
  ['what did we send to w&b', 'transfers', (r) => !r.entran && r.loc], ['what did we get from w&b', 'transfers', (r) => r.entran], ['does wb have campari', 'otra'], ['how much campari did wb sell', 'otra'], ['what hour do we sell the most', 'hora'],
  ['add 3 campari to the order', 'accion', (r) => r.hace === 'anadir' && r.n === 3 && r.suma], ['order 2 campari', 'accion', (r) => r.n === 2 && !r.suma], ['set titos par to 12', 'accion', (r) => r.hace === 'par' && r.n === 12],
  ['transfer 3 campari to wb', 'accion', (r) => r.hace === 'transferir'], ['open costs', 'accion', (r) => r.pantalla === 'costs'], ['abre las pruebas', 'accion', (r) => r.pantalla === 'prueba']
]) { const r = e(q); prueba(q + ' → ' + tipo, r.tipo === tipo && (!x || !!x(r)), JSON.stringify(r)); }
prueba('"when did we last order" sigue siendo la orden', e('when did we last order campari').tipo === 'ultima');
prueba('tequila del viernes y el sábado: los dos días', e('how much tequila did we sell friday and saturday').pers.length === 2 && e('how much tequila did we sell friday and saturday').cat === 'tequila');
prueba('tres días a la vez: no contesta por el primero', e('how much did we sell monday tuesday and friday').tipo === 'luego', JSON.stringify(e('how much did we sell monday tuesday and friday')));
prueba('"the best saturday" busca entre los sábados', e('what was our best saturday').tipo === 'topDia' && e('what was our best saturday').dia === 6 && !e('what was our best saturday').per);
prueba('una clase que no se suma lo dice', e('when does the gin arrive').tipo === 'luego' || e('when does the gin arrive').tipo === 'cual', JSON.stringify(e('when does the gin arrive')));

// Axel, 2026-12-31: "What's in season" enseñó los 28 de todo el año.
grupo('3b. la temporada: qué meses pregunta');
for (const [q, k] of [
  ["what's in season", 'ahora'], ['que esta en temporada', 'ahora'], ['que se elevo en esta temporada', 'ahora'], ['what is in season this month', 'ahora'], ['que sube en esta epoca', 'ahora'],
  ['whats in season in may', '4'], ['que sube en mayo', '4'], ['what goes up in summer', '5,6,7'], ['que sube en invierno', '11,0,1'], ['que se eleva en navidad', '11'],
  ["what's seasonal in march and april", '2,3'], ['in season from november to january', '10,11,0'],
  ['what will be in season next month', 'mas1'], ['que sube el proximo mes', 'mas1'], ['what was in season last month', 'mas-1'],
  ['all seasonal products', 'todo'], ['seasons', 'todo'], ['when do products go up', 'todo'], ['que productos tienen temporada', 'todo']
]) { const r = e(q), c = r.cuando || {}; prueba(q + ' → ' + k, r.tipo === 'tendencia' && r.temporada && !r.producto && (c.k === 'meses' ? c.m.join() : c.k === 'mas' ? 'mas' + c.n : c.k) === k, JSON.stringify(r)); }
prueba('"what\'s rising" y "this month" siguen siendo lo de ahora', ["what's rising", "what's trending this month", 'que esta subiendo'].every(q => e(q).tipo === 'tendencia' && !e(q).temporada));
prueba('"sube el par" sigue siendo cambiar el par, y "subió de precio", el precio', e('sube el par de campari a 12').hace === 'par' && e('que subio de precio en mayo').tipo === 'precio');
prueba('los vinos o el tequila de temporada: sólo ésos', e('what wines are in season').clase === 'vino' && e('what tequila is in season').cat === 'tequila');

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

grupo('4b. un nombre es un nombre');
{
  // Axel, 2026-12-30: "How much is Jasci Montepulciano 2017?" contestó las
  // ventas contra el año pasado. Cada nombre difícil tiene que contestar lo
  // mismo que uno que no se parece a nada, en las mismas frases.
  const NEU = 'Zorvex Brillan', NEUB = 'Quimblo Fizz';
  const DIF = ['Valdoro Montepulciano 2017', 'Marchetti VS Cognac', 'Orlan Cognac VS', 'Ridgeline Forever Summer Rose', 'Lochmar Single Malt 10 Year Scotch', 'Harlan Anejo 1942',
    '2 Foxes Irish Whiskey', 'K&L Apple Brandy', 'J Verlan Riesling', 'Major T.R. Holt', 'Southern Comfort Whiskey', 'Triage Vodka', 'Casa Linda Tequila Anejo', 'Test Transfer', 'Sunday Order Cabernet 2021', '1800 Reposado Tequila', 'Martini Rossi Sweet Vermouth'];
  const DIFB = ['Seasonal Berry Martini', 'Last Count Sour', 'Fresa + Berries', 'Paris 75'];
  const C2 = { productos: NOMBRES.concat(NEU, DIF.filter(x => !NOMBRES.includes(x))), tragos: TRAGOS.concat(NEUB, DIFB), proveedores: C.proveedores, aqui: C.aqui };
  const lee = (q) => { const x = Object.assign({}, Q.entender(q, C2)), p = x.per && Object.assign({}, x.per, { usa: 0 }); const n = x.producto || x.bebida; for (const k of ['producto', 'productos', 'bebida', 'per', 'opciones']) delete x[k]; return { n, r: JSON.stringify([x, p]) }; };
  const FR = ['how much {p} did we sell this week?', 'when does {p} run out?', 'when did we last order {p}?', 'is any {p} on the way?', 'how much {p} should I order?', 'how much is {p}?', 'where is the {p}?', 'which drinks use {p}?',
    'do we have {p}', '{p} sold last month', 'did we sell more {p} than last week', 'how much {p} did we sell last year', 'how much {p} did we sell in november', 'what does {p} cost', 'is {p} trending', 'add 3 {p} to the order', 'was {p} short in the last count',
    'cuanto {p} vendimos esta semana', 'cuanto cuesta {p}', 'cuanto vale {p}', 'a como esta el {p}', 'cuando se acaba el {p}', 'cuando pedimos {p}', 'cuanto {p} pido', 'cuanto {p} queda', 'viene {p} en camino', 'cuanto {p} vendimos el sabado', 'cuanto {p} vendimos el año pasado'];
  const FRB = ['how many {p} did we sell last week', 'how much does a {p} cost', 'whats in a {p}', 'receta de {p}', 'cuantos {p} vendimos ayer'];
  const mira = (noms, frs, neu) => noms.forEach((x) => {
    const malas = frs.filter(q => { const a = lee(q.replace('{p}', x)), b = lee(q.replace('{p}', neu)); return a.n !== x || a.r !== b.r || b.n !== neu; });
    prueba(x + ': ' + frs.length + ' preguntas', !malas.length, malas.slice(0, 3).map(q => q.replace('{p}', x) + ' ' + lee(q.replace('{p}', x)).r).join(' ; '));
  });
  mira(DIF, FR, NEU); mira(DIFB, FRB, NEUB);
  const e2 = (q) => Q.entender(q, C2);
  prueba('el precio de su pantalla: es precio, y sin fecha', e2('How much is Valdoro Montepulciano 2017?').tipo === 'precio' && !e2('How much is Valdoro Montepulciano 2017?').per);
  for (const q of ['how much valdoro 2017 did we sell last week', 'how much of the 2017 valdoro did we sell last week', 'cuanto valdoro del 2017 vendimos la semana pasada']) {
    const r = e2(q); prueba('a medias: "' + q + '"', r.tipo === 'vendido' && r.producto === 'Valdoro Montepulciano 2017' && r.per.k === 'semana' && r.per.atras === 1, JSON.stringify(r));
  }
  const y = e2('how much valdoro montepulciano did we sell in 2025');
  prueba('un año que no es de la botella sigue siendo un año', y.tipo === 'ano' && y.producto === 'Valdoro Montepulciano 2017', JSON.stringify(y));
  prueba('y "vs" entre dos botellas las compara', e2('marchetti vs orlan sold last week').tipo === 'dos' && e2('how much marchetti vs did we sell last week').tipo === 'vendido', JSON.stringify(e2('marchetti vs orlan sold last week')));
  prueba('"how much casa did we sell" no es la casa entera', e2('how much casa did we sell last week').producto === 'Casa Linda Tequila Anejo' && e2('cuanto vendio la casa ayer').tipo === 'casa', JSON.stringify(e2('how much casa did we sell last week')));
  prueba('"how much is" es el precio también con fecha; lo vendido hay que decirlo', e2('how much is titos this week').tipo === 'precio' && e2('how much titos this week').tipo === 'vendido' && e2('how much is titos selling this week').tipo === 'vendido', e2('how much is titos selling this week').tipo);
  prueba('y en español', ['cuanto vale el titos', 'cuanto es el titos', 'cuanto sale el titos'].every(q => e2(q).tipo === 'precio') && e2('cuanto titos sale por semana').tipo !== 'precio');
  prueba('un número suelto no pasa por parte de una añada', e2('sold 2 valdoro montepulciano 2017 last week').tipo === 'no', JSON.stringify(e2('sold 2 valdoro montepulciano 2017 last week')));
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
w.BarStockToastRecipes = { recetas: () => [{ tipo: 'cocktail', nombre: 'Hugo Spritz', titulo: 'Hugo Spritz', tambien: [], lineas: [{ id: 1, producto: 'Campari', etiqueta: 'Campari', oz: 1, sinCon: [] }] }], casaDe: (l) => l.producto, datos: () => ({ estado: 'listo' }), condicion: () => '' };
const fila = { "Tito's Vodka": { txt: 'Out Sat', tono: 'a', enDias: 3, dia: '2027-01-02' } };
w.BarStockLiveCache = { listo: () => true, cargar() {}, cuanto: (r) => r.item === 'Campari' ? 0 : 5, texto: (r) => r.item === 'Campari' ? '0' : '≈5.0', vivo: () => null,
  toastLoVende: (r) => ["Tito's Vodka", 'Woodford Reserve Bourbon'].includes(r.item), agota: (r) => fila[r.item] || null, medianas: (r) => r.item === "Tito's Vodka" ? [1, 1, 1, 1, 1, 1, 2] : null, fila: () => null };
w.BarStockRunningOut = { SEMANAS_MIN: 4, lista: () => [{ r: w.state.master[0], item: "Tito's Vodka", dias: 3, out: fila["Tito's Vodka"], fuera: false }] };
let llego = null;
w.BarStockLive = { reparto: () => llego, leerReparto: async () => llego };
carga('toast-sales'); carga('ventas-ano'); carga('preguntas'); carga('mobile-preguntas'); carga('mobile-preguntas-mas');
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

  grupo('10. las demás, con sus lecturas de mentira');
  {
    const espera = async (q, op) => { for (let i = 0; i < 6; i++) { const t = di(q, op); if (!/^One moment/.test(t || '')) return t; await new Promise(r => setTimeout(r, 5)); } return di(q, op); };
    const leidas = [];
    w.BarStockInventoryCloud = { fetchLocationId: async () => 'L1' };
    w.BarStockRest = { leerTodo: async (u) => { leidas.push(u);
      if (/^toast_sales_days/.test(u)) return ['2026-12-26', '2025-12-27'].map((d, i) => ({ business_date: d, closed: true, complete: true, totals: { cats: { Liquor: { net: i ? 400 : 500 }, Food: { net: 900 } } } }));
      if (/^inventory_items/.test(u)) return [{ item_name: 'Campari', on_hand: 2.5 }];
      if (/^count_sessions/.test(u)) return [{ finished_at: '2026-12-28T04:00:00Z' }];
      return []; } };
    // Lo más vendido y una clase, contra masVendido.
    for (const r of w.state.master) r.category = /Vodka/.test(r.item) ? 'Vodka' : 'Liqueur';
    prueba('lo más vendido: el primero de Sales', /Sold the most Last 4 weeks Tito's Vodka 32 bottles .*Campari 16/.test(di('what sells the most')), di('what sells the most'));
    prueba('lo menos, al revés', /Sold the least .* Campari|Sold the least .* Bulleit/.test(di('what sells the least')), di('what sells the least'));
    prueba('una categoría entera, con su nombre', /Sold Last week, .* Vodka 8 bottles/.test(di('how much vodka did we sell last week')), di('how much vodka did we sell last week'));
    prueba('el coctel que más', /Hugo Spritz 96 drinks/.test(di('which cocktail sells the most')), di('which cocktail sells the most'));
    prueba('el mejor día es un sábado', /Best day .* Sat /.test(di('which day did we sell the most')), di('which day did we sell the most'));
    prueba('viernes contra sábado', /Fri Dec 25 .*Sat Dec 26/.test(di('friday vs saturday')), di('friday vs saturday'));
    const a = await espera('saturday vs last year');
    prueba('el año pasado: sábado con sábado, y sin la comida', /\$500 ↗ 25% vs Sat Dec 27, 2025 \(\$400\)/.test(a), a);
    const a2 = await espera('monday vs last year');
    prueba('si falta el día del año pasado, no compara', /I can’t compare that day/.test(a2) && !/%/.test(a2), a2);
    // Precio, con y sin factura.
    w.BarStockMarginEdgePurchases = { leerHistorial: async () => [{ item_name: 'Campari', price_before: 16, price_after: 20, invoice_number: 'ZZ9', invoice_date: '2026-12-20', vendor_name: 'LOOP' },
      { item_name: "Tito's Vodka", price_before: 5, price_after: 20, invoice_number: 'ZZ8', invoice_date: '2026-12-21', vendor_name: 'LOOP' }], _pct: (x, y) => Math.round((y - x) / x * 1000) / 10 };
    const p1 = await espera('how much is campari');
    prueba('el precio y su factura', /\$20\.00 a bottle From invoice ZZ9 , Sun Dec 20, LOOP\. \+25%/.test(p1), p1);
    prueba('"how much is" con fecha: precio, no ventas', /^Price now Campari .*\$20\.00/.test(await espera('how much was campari last week')), await espera('how much was campari last week'));
    const p2 = await espera('what went up in price');
    prueba('qué subió, sin lo que parece una corrección', /1 product .*Campari .*\+25%/.test(p2) && /Tito's Vodka went from \$5\.00 to \$20\.00, which looks like a correction/.test(p2), p2);
    // Cuánto pedir: lo de la orden.
    w.BarStockSugerido = { preparar: async () => {}, de: (r) => ({ total: 7, colchon: 1, sube: 0, fiestas: 0, eventos: 0, sg: { semanal: 3 } }) };
    const p3 = await espera('how much titos should i order');
    prueba('cuánto pedir: el total de la orden', /7 bottles suggested .*3 bottles a week.*Includes 1 extra cushion/.test(p3), p3);
    // La acción: sólo al tocar, y pone el número que dijo.
    const puestas = [];
    w.ordenaA = () => 'LOOP'; w.getEffectiveOrder = (r) => (r.item === 'Campari' && puestas.length ? puestas[puestas.length - 1][1] : 0); w.supportsManualFinalOrder = () => true; w.updateFinalOrder = (i, n) => puestas.push([w.state.master[i].item, n]);
    const o1 = di('add 3 campari to the order');
    prueba('"add 3" no hace nada al preguntar', /0 in the LOOP order now .*Nothing changes until you tap.*Put 3 in the order/.test(o1) && !puestas.length, o1);
    const rz = P.responder('add 3 campari to the order', null, cx), nb = (rz.html.match(/data-pq=/g) || []).length;
    const bs = Array.from({ length: nb }, (_, i) => ({ dataset: { pq: String(i) } })); P.enganchar({ querySelectorAll: () => bs }); bs[0].onclick({ preventDefault() {}, stopPropagation() {} });
    prueba('al tocar: 3, en su orden', JSON.stringify(puestas) === '[["Campari",3]]' && /3 in the LOOP order Done\./.test(di('add 3 campari to the order')), JSON.stringify(puestas) + di('add 3 campari to the order'));
    permisos.no = ['ordenes'];
    prueba('sin permiso de hacer órdenes, no hay botón', /not in your access/.test(di('order 5 campari')), di('order 5 campari'));
    permisos.no = [];
    // Otro restaurante: sólo si la cuenta entra en él.
    w.BarStockLocationAccess = { getAllowedLocations: async () => [{ id: 'L1', name: 'The Crown Tavern' }, { id: 'L2', name: "Will's & Bill's" }] };
    const o2 = await espera('does wb have campari');
    prueba('otro restaurante: lo de su último conteo', /Will's & Bill's Counted .* Campari 2\.5 bottles counted/.test(o2), o2);
    prueba('lo que se vendió allá no lo dice', /I answer for The Crown Tavern/.test(di('how much did wb sell')) || !/\d bottles/.test(di('how much did wb sell') || ''), di('how much did wb sell'));
    // Recetas y su costo.
    const rec = w.BarStockToastRecipes.recetas;
    w.BarStockToastRecipes.recetas = () => [{ tipo: 'cocktail', nombre: 'Hugo Spritz', titulo: 'Hugo Spritz', tambien: [], precio: 12, lineas: [{ id: 1, producto: 'Campari', etiqueta: 'Campari', oz: 1, sinCon: [] }, { id: 2, producto: "Tito's Vodka", etiqueta: 'x', oz: 2, soloCon: 'Extra', sinCon: [] }] }];
    w.BarStockToastRecipes.datos = () => ({ estado: 'listo' }); w.BarStockToastRecipes.condicion = () => 'only with Extra';
    prueba('qué lleva', /Hugo Spritz 1 oz from bottles Campari 1 oz Tito's Vodka only with Extra 2 oz/.test(di('whats in a hugo spritz')), di('whats in a hugo spritz'));
    prueba('qué tragos la usan', /1 drink uses it Hugo Spritz 1 oz/.test(di('which drinks use campari')), di('which drinks use campari'));
    prueba('lo que cuesta: onza por botella, y lo condicional aparte', /\$0\.79 in alcohol Plus \$1\.58 only with Extra\. It sells for \$12\.00/.test(di('how much does a hugo spritz cost')), di('how much does a hugo spritz cost'));
    permisos.no = ['ver_dinero'];
    const conD = ['price of titos', 'what went up in price', 'how much did we spend with loop', 'liquor cost', 'how much does a hugo spritz cost', 'saturday vs last year', 'who sells campari cheaper', 'which day did we sell the most', 'friday vs saturday', 'what sells the most', 'what hasnt moved'];
    const malD = []; for (const q of conD) if (/\$/.test(await espera(q) || '')) malD.push(q);
    prueba('sin Money, ni un $ en ninguna de las nuevas', !malD.length, malD.join());
    permisos.no = [];
    w.BarStockToastRecipes.recetas = rec;
    prueba('sólo lee', leidas.length > 0 && !/method|insert|patch/i.test(leidas.join()));
  }

  grupo('10b. las que rotan en la barra del Home');
  {
    // "Todas las posibles deben rotar ahora en ese campo". Lo que se ve
    // escrito, copiado tal cual, tiene que contestar.
    carga('mobile-preguntas-muestras');
    const X = w.BarStockMobilePreguntasMuestras, F = w.BarStockMobilePreguntasMas.F;
    const pon = (t) => t.replace('{p}', 'Campari').replace('{c}', 'Hugo Spritz').replace('{v}', 'LOOP').replace('{k}', 'vodka').replace('{d}', 'Saturday').replace('{l}', 'W&B');
    const malas = X.LISTA.filter(L => e(pon(L.t)).tipo !== L.e).map(L => pon(L.t) + ' → ' + e(pon(L.t)).tipo);
    prueba('cada frase se entiende como lo que es', !malas.length, malas.join(' ; '));
    // Al añadir una respuesta nueva, que también salga en la barra.
    const estan = new Set(X.LISTA.map(L => L.e)), faltan = Object.keys(F).concat('vendido', 'comparar', 'trago', 'casa', 'acaba', 'porque', 'porAcabar', 'ultima', 'llegada').filter(k => !estan.has(k));
    prueba('están todas las clases de respuesta', !faltan.length, faltan.join());
    prueba('"Do we have" no: la escribe la propia barra', !X.LISTA.some(L => /do we have/i.test(L.t)));

    const salen = () => new Set(X.LISTA.filter(L => X.frases(L, () => true).length).map(L => L.e));
    const si = salen();
    prueba('con Toast y permisos, salen ventas, precios y órdenes', ['vendido', 'top', 'precio', 'ultima', 'casa'].every(k => si.has(k)), [...si].join());
    permisos.no = ['ver_dinero'];
    const sd = salen();
    prueba('sin Money, ninguna de dinero', !['precio', 'barato', 'gasto', 'costo', 'costoTrago', 'estante', 'ano'].some(k => sd.has(k)), [...sd].join());
    permisos.no = ['ver_ordenes', 'ordenes'];
    const so = salen(), comp = X.LISTA.filter(L => /complete|last order/.test(L.t) && X.frases(L, () => true).length);
    prueba('sin ver órdenes, nada de lo pedido', !['ultima', 'pedir', 'pedirTodo', 'accion'].some(k => so.has(k)) && !comp.length, [...so].join());
    permisos.no = [];

    await new Promise(r => setTimeout(r, 20));
    const vistas = [], corta = (s) => s.length <= 28;
    for (let i = 0; i < 120; i++) { const o = X.ejemplo(corta); if (o) vistas.push(o.pre + ' ' + o.resto); }
    prueba('ninguna más larga que la barra', vistas.length > 100 && vistas.every(corta), vistas.filter(x => !corta(x)).join());
    prueba('dos seguidas nunca iguales', vistas.every((x, i) => !i || x !== vistas[i - 1]));
    const sin = [];
    for (const q of new Set(vistas)) { const t = await (async () => { for (let i = 0; i < 8; i++) { const r = di(q); if (!/^One moment/.test(r || '')) return r; await new Promise(z => setTimeout(z, 5)); } return di(q); })(); if (!t || /can’t answer|Not sure|don’t know|No Toast|not in your access|does not include/.test(t)) sin.push(q + ' → ' + t); }
    prueba('todas las que salieron, contestan', !sin.length, sin.slice(0, 4).join(' ; '));
    const mu = leer('src/mobile-preguntas-muestras.js').replace(/\/\/.*/g, '');
    prueba('sin peticiones propias ni escrituras', !/fetch\(|leerTodo|method:|supabase|updateFinalOrder\(/i.test(mu));
  }

  grupo('10c. la temporada: sólo la del mes');
  {
    const antes = w.BarStockTendencias;
    new Function('window', 'document', leer('src/tendencias.js'))(w, { readyState: 'loading', addEventListener() {} });
    const T = w.BarStockTendencias, t = (producto, meses, alto, bajo) => ({ producto, meses, desde: meses[0], hasta: meses[meses.length - 1], alto, bajo });
    const X = w.BarStockMobilePreguntasMuestras, L = X.LISTA.find(y => /in season/.test(y.t));
    const c = { semanas: 50, toast: true, sabeSubir: true, sabeTemporadas: true, subiendo: [], porNombre: new Map(),
      temporadas: [t('Campari', [3, 4, 5, 6], 3, 1), t("Tito's Vodka", [10, 11, 0], 4, 2), t('Woodford Reserve Bourbon', [11], 9, 3), t('Aperol', [4, 5], 2, 0)] };
    T.guardado = () => c;
    const h = P._p.hoy();
    prueba('la prueba corre en diciembre', h.slice(5, 7) === '12', h);
    const r = di("what's in season");
    prueba('sin decir mes: los de diciembre, el que más se vende primero', /^Seasons This month 2 products rise in December Woodford Reserve Bourbon Up in December\. Usually 3 9 a week Tito's Vodka Up in November to January\. Usually 2 4 a week/.test(r), r);
    prueba('los de otros meses no salen, y se dice cuántos hay', !/Campari|Aperol/.test(r) && /2 products rise only in other months\./.test(r), r);
    prueba('noviembre a enero también está en enero', /1 product rises in January Tito's/.test(di('what goes up in january')) && !/Tito's/.test(di('what goes up in february')), di('what goes up in january'));
    prueba('y el mes que viene, desde diciembre, es enero', di('what will be in season next month').includes('January Tito'), di('what will be in season next month'));
    prueba('mayo: los de mayo; "casi nada antes" si no se vendía', /2 products rise in May Campari .* Aperol Up in May and June\. Almost none before/.test(di("what's in season in may")), di("what's in season in may"));
    prueba('el verano dice verano', /2 products rise in the summer/.test(di('what goes up in summer')), di('what goes up in summer'));
    prueba('toda la lista, si la pide', /4 products rise in certain months/.test(di('all seasonal products')), di('all seasonal products'));
    prueba('sólo los de esa clase', !/Campari/.test(di('what vodka is in season')) && !/Woodford/.test(di('what vodka is in season')), di('what vodka is in season'));
    prueba('la barra la ofrece', X.frases(L, () => true).length === 1);
    c.temporadas = c.temporadas.filter(y => !y.meses.includes(11));
    const v = di("what's in season");
    prueba('si nada sube en diciembre lo dice, y no enseña los demás', /^Seasons December No product rises clearly in December 2 products rise in other months\.$/.test(v.replace(/ Open Trends$/, '')) && !/Campari|Aperol/.test(v), v);
    prueba('y entonces la barra no la ofrece', !X.frases(L, () => true).length);
    // W&B tiene ventas desde el 20 de enero: de enero no se sabe nada.
    c.temporadas = c.temporadas.filter(y => !y.meses.includes(0));
    c.porNombre.set('x', { ano: { meses: Array.from({ length: 12 }, (_, m) => ({ m, n: m ? 4 : 1 })) } });
    prueba('un mes sin datos: lo dice, no "nada sube"', /No sales from January yet/.test(di('what goes up in january')) && /No product rises clearly in February/.test(di('what goes up in february')), di('what goes up in january'));
    w.BarStockTendencias = antes;
  }

  grupo('11. sin Toast');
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
    const X = w.BarStockMobilePreguntasMuestras, tv = X.LISTA.filter(L => ['vendido', 'comparar', 'trago', 'tragos', 'casa', 'top', 'topDia', 'suma', 'periodos', 'ano', 'hora', 'corto', 'costo'].includes(L.e) && X.frases(L, () => true).length).map(L => L.t);
    prueba('y en la barra no rota ninguna de ventas', !tv.length, tv.join(' ; '));
    w.BarStockToastUsage.ventasDesde = tp;
  }

  grupo('12. no toca nada');
  prueba('ni una petición propia', redes.length === 0, redes.join());
  const src = leer('src/mobile-preguntas.js');
  prueba('ni fetch ni escrituras en el archivo', !/fetch\(|method:|\.escribir\(|supabase/i.test(src.replace(/\/\/.*/g, '')));
  const mas2 = leer('src/mobile-preguntas-mas.js').replace(/\/\/.*/g, '');
  prueba('ni en el de las demás: lo único que cambia algo es el botón de la orden', !/fetch\(|method:|\.escribir\(|supabase|\.crear\(|\.guardar\(/i.test(mas2) && (mas2.match(/updateFinalOrder\(/g) || []).length === 1);
  prueba('lee el reparto sin la carga de Sent, que escribe enlaces', !/BarStockMobileHistory/.test(src) && /leerReparto/.test(src));
  const bus = leer('src/mobile-search.js');
  prueba('Buscar mira primero las botellas', /let res = buscar\(_q\);[\s\S]{0,300}!res\.length && PQ \? PQ\.responder/.test(bus));
  prueba('y el escritorio sigue igual', !/Preguntas/.test(leer('src/desk-search.js')));
  const idx = leer('index.html'), en = (f) => idx.indexOf('src/' + f + '.js');
  prueba('se cargan antes que Buscar', en('preguntas') > 0 && en('preguntas') < en('mobile-preguntas') && en('mobile-preguntas') < en('mobile-preguntas-mas') && en('mobile-preguntas-mas') < en('mobile-preguntas-muestras') && en('mobile-preguntas-muestras') < en('mobile-search'));

  console.log('\n' + ok + ' ok, ' + mal + ' mal');
  process.exit(mal ? 1 : 0);
})();
