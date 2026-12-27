#!/usr/bin/env node
/*
 * ── Lo de hoy de cada locación (src/locaciones-hoy.js) ───────────────
 *
 * La pantalla para cambiar de locación (Axel, 2026-12-02, tarjeta C2).
 * Lo que se protege:
 *
 *   1. Net sales es todo menos "(no sales category)"; los Deposits
 *      cuentan (medido contra el Sales Summary de Toast).
 *   2. Liquor & wine = licor, cócteles, vino y Banquet Beverage (el open
 *      bar); la cerveza, aparte.
 *   3. "usual" (la parte de licor y vino) compara con los mismos días de la semana A LA HORA del
 *      último Sync, no con el día entero; la madrugada es el final del
 *      día. Sin tres días de antes, no hay usual: no se inventa.
 *   4. Sin nada de Toast hoy, lo dice ("sinHoy"), no enseña $0.
 *   5. Events: sólo DEFINITE de HOY, la suma de sus contratos; uno sin
 *      contrato se cuenta aparte, no se rellena.
 *   6. Una locación que falla no tumba a las demás.
 *   7. Sync all sólo pide las locaciones con Toast, y dice lo que contestó
 *      el servidor de cada una.
 *   9. Net sales va contra el AÑO PASADO (Axel, 2026-12-26), con la pareja
 *      de Sold en el Home y a la misma hora; sin ese día cargado lo dice,
 *      nunca vuelve a "usual" ni a un porcentaje a medias.
 *
 *   node tools/test-locaciones-hoy.js
 */
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

const dom = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only' });
const w = dom.window;
let lecturas = [], llamadas = [], filasDe = {}, respuestaLlamar = null, falla = {};
let eventosTabla = [], sync = { fetched_at: '2026-12-01T11:00:00Z' }, fallaTabla = null;
w.BarStockRest = { leerTodo: async (ruta) => {
  lecturas.push(ruta);
  // La tabla que llena el servidor (migración 050).
  if (/^tripleseat_sync/.test(ruta)) return sync ? [sync] : [];
  if (/^tripleseat_events/.test(ruta)) {
    if (fallaTabla) throw new Error(fallaTabla);
    const loc = Number((/ts_location=eq\.(\d+)/.exec(ruta) || [])[1]), dia = (/dia=eq\.([\d-]+)/.exec(ruta) || [])[1];
    // De lunes a domingo (la semana de la pantalla, 2026-12-03).
    const de = (/dia=gte\.([\d-]+)/.exec(ruta) || [])[1], a = (/dia=lte\.([\d-]+)/.exec(ruta) || [])[1];
    return eventosTabla.filter(e => e.ts_location === loc && (dia ? e.dia === dia : e.dia >= de && e.dia <= a));
  }
  const id = (/location_id=eq\.([^&]+)/.exec(ruta) || [])[1];
  if (falla[id]) throw new Error(falla[id]);
  return filasDe[id] || [];
} };
w.BarStockBarPackages = { locacionDe: (n) => /crown/i.test(n) ? 15361 : /will/i.test(n) ? 22225 : null };
w.BarStockDevPanel = { llamar: async (prov, accion, params) => {
  llamadas.push({ prov, accion, params });
  return respuestaLlamar(prov, accion, params);
} };
for (const f of ['src/locaciones-hoy.js', 'src/ventas-ano.js']) w.eval(fs.readFileSync(path.join(RAIZ, f), 'utf8'));
const L = w.BarStockLocacionesHoy;

const horas = (m) => { const a = new Array(24).fill(0); for (const [h, v] of Object.entries(m)) a[h] = v; return a; };
const cat = (m) => ({ net: Object.values(m).reduce((s, v) => s + v, 0), hours: horas(m) });

(async () => {

grupo('1–2. el día partido: Net sales sin "(no sales category)", licor y vino con el open bar');
{
  const p = L.partir({ cats: {
    Food: { net: 1000 }, Liquor: { net: 300 }, Wine: { net: 200 }, 'Banquet Beverage': { net: 150 },
    Beer: { net: 80 }, Deposits: { net: 500 }, 'NA Beverage': { net: 20 }, '(no sales category)': { net: 525 } } });
  prueba('Net sales: todo menos lo sin categoría, con los Deposits', p.net === 2250, JSON.stringify(p));
  prueba('Liquor & wine: licor, vino y Banquet Beverage', p.licor === 650, JSON.stringify(p));
  prueba('la cerveza aparte', p.cerveza === 80);
  prueba('comida, depósitos y sin alcohol, en lo demás', p.otro === 1520);
  prueba('un día sin totales (antes de la 049) no es $0: null', L.partir(null) === null && L.partir({}) === null);
  prueba('"Draught" es cerveza y un cóctel es licor', L.tipoDe('Draught') === 'cerveza' && L.tipoDe('Cocktails') === 'licor');
}

// Martes 1 de diciembre de 2026; el Sync de hoy a las 4:00 PM de Nueva York.
const HOY = '2026-12-01';
const pasado = (food12, extra) => ({ closed: true, complete: true, fetched_at: 'x', totals: { cats: Object.assign({
  Food: cat({ 12: food12, 18: 1000 }), Liquor: cat({ 15: 300 }), Wine: cat({ 16: 100 }), Beer: cat({ 13: 50 }),
  // La madrugada (1 AM) es el FINAL del día de negocio: no va antes de las 4 PM.
  'Banquet Beverage': cat({ 1: 999 }) }, extra || {}) } });
const hoyFila = { business_date: HOY, closed: false, complete: true, fetched_at: '2026-12-01T21:00:00Z', totals: { cats: {
  Liquor: cat({ 14: 400 }), Food: cat({ 12: 1100 }), Beer: cat({ 13: 50 }), Deposits: cat({ 11: 100 }),
  '(no sales category)': cat({ 12: 500 }) } } };

grupo('3. lo normal, a la hora del último Sync');
{
  const dias = [
    Object.assign({ business_date: '2026-11-03' }, pasado(1000)),
    Object.assign({ business_date: '2026-11-10' }, pasado(1000)),
    Object.assign({ business_date: '2026-11-17' }, pasado(2000)),
    Object.assign({ business_date: '2026-11-24' }, pasado(1000)),
    // Otro día de la semana, abierto o incompleto: no cuentan.
    Object.assign({ business_date: '2026-11-25' }, pasado(9000)),
    Object.assign({ business_date: '2026-10-27' }, pasado(9000), { closed: false }),
    Object.assign({ business_date: '2026-10-20' }, pasado(9000), { complete: false }),
    hoyFila];
  const r = L.calcular(dias, HOY);
  prueba('hoy: Net sales y Liquor & wine', r.estado === 'listo' && r.net === 1650 && r.licor === 400, JSON.stringify(r));
  prueba('lo normal a las 4 PM: la mediana de los martes, sin lo de después ni la madrugada', r.usual && r.usual.net === 1350 && r.usual.dias === 4, JSON.stringify(r.usual));
  prueba('la parte de licor y vino, la de hoy y la normal', Math.abs(r.parteLicor - 400 / 1650) < 1e-9 && Math.abs(r.usual.parteLicor - 300 / 1350) < 1e-9, JSON.stringify([r.parteLicor, r.usual.parteLicor]));
  prueba('dice cuándo se sincronizó', r.sincronizado === '2026-12-01T21:00:00Z' && r.cerrado === false);

  const pocos = L.calcular([dias[0], dias[1], hoyFila], HOY);
  prueba('con menos de tres martes, sin usual: no se inventa', pocos.usual === null && pocos.net === 1650, JSON.stringify(pocos));

  // La hora en curso entra a prorrata: a las 4:30, la mitad de lo de las 4.
  const media = L.calcular(dias.map(d => d.business_date === HOY ? Object.assign({}, d, { fetched_at: '2026-12-01T21:30:00Z' }) : d), HOY);
  prueba('a las 4:30 cuenta la mitad de la hora de las 4', media.usual.net === 1400, JSON.stringify(media.usual));

  const cerrado = L.calcular(dias.map(d => d.business_date === HOY ? Object.assign({}, d, { closed: true }) : d), HOY);
  prueba('con el día cerrado, contra el día ENTERO (madrugada incluida)', cerrado.usual.net === 1000 + 1000 + 300 + 100 + 50 + 999, JSON.stringify(cerrado.usual));
}

grupo('4. sin nada de Toast hoy, lo dice');
{
  prueba('sin fila de hoy', L.calcular([], HOY).estado === 'sinHoy');
  prueba('con la fila pero sin totales', L.calcular([{ business_date: HOY, totals: null }], HOY).estado === 'sinHoy');
}

grupo('5. Events: sólo DEFINITE, la suma de sus contratos');
{
  const e = L.eventosDe([
    { estado: 'DEFINITE', invitados: 22, contrato: 866.15 },
    { estado: 'DEFINITE', invitados: 50, contrato: 1348.5 },
    { estado: 'TENTATIVE', invitados: 80, contrato: 5000 },
    { estado: 'DEFINITE', invitados: 10, contrato: null }]);
  prueba('tres DEFINITE, sus invitados y sus contratos', e.n === 3 && e.invitados === 82 && e.contrato === 2214.65, JSON.stringify(e));
  prueba('uno sin contrato se cuenta aparte, no se rellena', e.sinContrato === 1);
}

grupo('6. cada locación por su cuenta: una que falla no tumba a las demás');
{
  filasDe = { c1: [Object.assign({ business_date: HOY }, hoyFila)] };
  falla = { w1: 'boom' };
  eventosTabla = [{ ts_location: 15361, dia: HOY, estado: 'DEFINITE', invitados: 22, contrato: '866.15' },
    { ts_location: 15361, dia: '2026-11-30', estado: 'DEFINITE', invitados: 40, contrato: 3000 },
    { ts_location: 22225, dia: HOY, estado: 'TENTATIVE', invitados: 10, contrato: 50 }];
  respuestaLlamar = () => ({ ok: true });
  lecturas = []; llamadas = [];
  const r = await L.deTodas([
    { id: 'c1', name: 'The Crown Tavern', toast_restaurant_guid: 'g1' },
    { id: 'w1', name: "Will's & Bill's", toast_restaurant_guid: 'g2' },
    { id: 'h1', name: 'Harvest Seasonal', toast_restaurant_guid: null }], { hoy: HOY });
  const de = (id) => r.find(x => x.id === id);
  prueba('Crown: lo de hoy', de('c1').toast.estado === 'listo' && de('c1').toast.net === 1650);
  prueba('   y sólo los eventos de HOY', de('c1').eventos.estado === 'listo' && de('c1').eventos.n === 1 && de('c1').eventos.contrato === 866.15, JSON.stringify(de('c1').eventos));
  prueba("Will's & Bill's falla al leer y lo dice, sin tumbar a Crown", de('w1').toast.estado === 'error' && /boom/.test(de('w1').toast.error), JSON.stringify(de('w1').toast));
  prueba('Harvest sin Toast: no se lee nada de Toast', de('h1').toast.estado === 'sinToast' && !lecturas.some(x => /eq\.h1/.test(x)));
  prueba('   y sin TripleSeat: no se lee su tabla', de('h1').eventos.estado === 'sinTripleseat' && lecturas.filter(x => /^tripleseat_events/.test(x)).length === 2);
  prueba('   el contrato llega como texto (numeric) y se suma como número; lo TENTATIVE no cuenta', de('c1').eventos.contrato === 866.15 && de('w1').eventos.n === 0, JSON.stringify(de('w1').eventos));
  prueba('la lectura pide las ocho semanas de su locación, con su orden', lecturas.some(x => /location_id=eq\.c1&business_date=gte\.2026-10-06&.*order=business_date\.asc/.test(x)), lecturas.join(' | '));

  // Axel, 2026-12-02: abrir esta pantalla pedía los eventos de cada
  // locación a TripleSeat cada vez, y TripleSeat contestó 429 a todos los
  // detalles; el Home se quedó sin eventos. Ahora se lee la tabla.
  prueba('NUNCA le pregunta a TripleSeat', !llamadas.some(x => x.prov === 'tripleseat'), JSON.stringify(llamadas));
  fallaTabla = 'permission denied';
  const r2 = await L.deLocacion({ id: 'c1', name: 'The Crown Tavern', toast_restaurant_guid: 'g1' }, { hoy: HOY });
  prueba('si la tabla no se puede leer, lo que contestó; Toast sigue', r2.eventos.estado === 'error' && /permission/.test(r2.eventos.error) && r2.toast.estado === 'listo', JSON.stringify(r2.eventos));
  fallaTabla = null; sync = null;
  const r3 = await L.deLocacion({ id: 'c1', name: 'The Crown Tavern', toast_restaurant_guid: 'g1' }, { hoy: HOY });
  prueba('sin ninguna carga del servidor, lo dice: no "0 events"', r3.eventos.estado === 'error' && /not been loaded/.test(r3.eventos.error), JSON.stringify(r3.eventos));
  sync = { fetched_at: '2026-12-01T11:00:00Z' };
}

grupo('7. Sync all: sólo las locaciones con Toast, cada una con su respuesta');
{
  llamadas = [];
  respuestaLlamar = (prov, accion, params) => params.locationId === 'w1' ? { ok: false, error: 'You don’t have access to that location.' } : { ok: true };
  const r = await L.sincronizarTodas([
    { id: 'c1', toast_restaurant_guid: 'g1' }, { id: 'w1', toast_restaurant_guid: 'g2' }, { id: 'h1', toast_restaurant_guid: '' }], { hoy: HOY });
  prueba('dos llamadas a sync, con el día de hoy', llamadas.length === 2 && llamadas.every(x => x.accion === 'sync' && x.params.businessDate === '20261201'), JSON.stringify(llamadas));
  prueba('cada una dice cómo le fue, con lo que dijo el servidor', r.length === 2 && r[0].ok === true && r[1].ok === false && /access/.test(r[1].error), JSON.stringify(r));
}

grupo('8. días y semanas de antes (lámina "Locations · past days", C)');
{
  // Martes 1 de diciembre: la semana va del lunes 30 de noviembre al
  // domingo 6. Comida a las 12 y licor a las 8 PM: a las 4 PM sólo hay
  // comida.
  const d = (f, net, op) => Object.assign({ business_date: f, closed: true, complete: true, fetched_at: 'x',
    totals: { cats: { Food: cat({ 12: net * .8 }), Liquor: cat({ 20: net * .2 }) } } }, op || {});
  const mas = (f, n) => { const x = new Date(f + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  prueba('el lunes de cada día (el domingo es del lunes de antes)', L.lunesDe('2026-12-01') === '2026-11-30' &&
    L.lunesDe('2026-11-30') === '2026-11-30' && L.lunesDe('2026-12-06') === '2026-11-30');

  const sem = (lunes, net, k) => [0, 1, 2, 3, 4, 5, 6].map(i => d(mas(lunes, i - 7 * (k || 0)), net));
  let dias = sem('2026-11-23', 1000);
  for (let k = 1; k <= 8; k++) dias = dias.concat(sem('2026-11-23', 900, k));
  const r = L.calcularSemana(dias, '2026-11-23', HOY);
  prueba('una semana pasada: la suma de sus siete días', r.estado === 'listo' && r.semana && r.net === 7000 && r.licor === 1400 && r.completa && r.abiertos === 7, JSON.stringify(r));
  prueba('   contra la mediana de sus ocho semanas de antes', r.usual && r.usual.net === 6300 && r.usual.dias === 8, JSON.stringify(r.usual));
  // Tres semanas de antes con un día sin cargar: no cuentan (un día sin
  // fila no es un día sin ventas).
  const huecos = dias.filter(x => !['2026-11-17', '2026-11-03', '2026-10-27'].includes(x.business_date));
  prueba('una semana de antes sin todos sus días no cuenta', L.calcularSemana(huecos, '2026-11-23', HOY).usual.dias === 5);

  // La de hoy, a medias: el lunes entero y el martes hasta el Sync de las 4 PM.
  let hoyDias = [d('2026-11-30', 1000), d(HOY, 1000, { closed: false, fetched_at: '2026-12-01T21:00:00Z',
    totals: { cats: { Food: cat({ 12: 800 }) } } })];
  for (let k = 1; k <= 8; k++) hoyDias = hoyDias.concat([d(mas('2026-11-30', -7 * k), 900), d(mas(HOY, -7 * k), 900)]);
  const h = L.calcularSemana(hoyDias, '2026-11-30', HOY);
  prueba('la semana de hoy: hasta hoy, con su hora de Sync', h.net === 1800 && h.hasta === HOY && !h.completa && h.sincronizado === '2026-12-01T21:00:00Z', JSON.stringify(h));
  prueba('   y lo normal, el martes de antes también hasta las 4 PM', h.usual.net === 1620, JSON.stringify(h.usual));
  prueba('una semana sin nada cargado no es $0', L.calcularSemana([], '2026-11-23', HOY).estado === 'sinHoy');

  // Lo leído y lo que enseña cada tarjeta.
  lecturas = []; falla = {};
  filasDe = { c1: dias, w1: dias.map(x => Object.assign({}, x)) };
  eventosTabla = [{ ts_location: 15361, dia: '2026-11-24', estado: 'DEFINITE', invitados: 30, contrato: 900 },
    { ts_location: 15361, dia: '2026-11-28', estado: 'DEFINITE', invitados: 50, contrato: 2100 }];
  const cr = await L.leerSemana({ id: 'c1', name: 'The Crown Tavern', toast_restaurant_guid: 'g1' }, '2026-11-23', { hoy: HOY });
  prueba('una semana pasada se lee de ocho semanas antes a su domingo', lecturas.some(x => /location_id=eq\.c1&business_date=gte\.2026-09-28&business_date=lte\.2026-11-29&/.test(x)), lecturas.join(' | '));
  prueba('   y sus eventos de lunes a domingo, de la tabla', lecturas.some(x => /tripleseat_events\?ts_location=eq\.15361&dia=gte\.2026-11-23&dia=lte\.2026-11-29/.test(x)), lecturas.join(' | '));
  const vs = L.vistaDe(cr, null), vd = L.vistaDe(cr, '2026-11-28');
  prueba('la semana: sus ventas y TODOS sus eventos', vs.toast.net === 7000 && vs.eventos.n === 2 && vs.eventos.contrato === 3000, JSON.stringify(vs.eventos));
  prueba('un día: el suyo, cerrado, contra el día entero', vd.toast.net === 1000 && vd.toast.cerrado && vd.eventos.n === 1 && vd.eventos.invitados === 50, JSON.stringify(vd));
  lecturas = [];
  await L.leerSemana({ id: 'c1', name: 'The Crown Tavern', toast_restaurant_guid: 'g1' }, '2026-11-30', { hoy: HOY });
  prueba('la de hoy, sin tope: nada después de hoy', lecturas.some(x => /location_id=eq\.c1&business_date=gte\.2026-10-05&select=/.test(x)), lecturas.join(' | '));

  // La tira: todas las locaciones sumadas; lo que no llega, a lo normal.
  const cr2 = await L.leerSemana({ id: 'w1', name: "Will's & Bill's", toast_restaurant_guid: 'g2' }, '2026-11-23', { hoy: HOY });
  const t = L.tira([cr, cr2], '2026-11-23', HOY);
  prueba('siete días, cada uno la suma de las dos', t.length === 7 && t.every(x => !x.futuro && x.net === 2000), JSON.stringify(t));
  const t2 = L.tira([{ dias: hoyDias }], '2026-11-30', HOY);
  prueba('en la de hoy, mañana va apagado a su altura normal', t2[1].net === 800 && t2[2].futuro && t2[2].usual === 0 && t2[0].net === 1000, JSON.stringify(t2));
  const conMiercoles = hoyDias.concat([1, 2, 3, 4].map(k => d(mas('2026-12-02', -7 * k), 1200)));
  const t3 = L.tira([{ dias: conMiercoles }], '2026-11-30', HOY);
  prueba('   con lo normal de ese día de la semana', t3[2].futuro && t3[2].usual === 1200 && t3[2].net === null, JSON.stringify(t3[2]));
  eventosTabla = [];
}

grupo('9. Net sales contra el año pasado (Axel, 2026-12-26)');
{
  const d = (f, food12, licor20, op) => Object.assign({ business_date: f, closed: true, complete: true, fetched_at: 'x',
    totals: { cats: { Food: cat({ 12: food12 }), Liquor: cat({ 20: licor20 }), '(no sales category)': cat({ 12: 777 }) } } }, op || {});
  const abierto = { closed: false, fetched_at: '2026-12-27T00:30:00Z' };   // 7:30 PM en Nueva York
  const S = '2026-12-26', P = '2025-12-27';   // sábado con sábado
  const casi = (a, b) => Math.abs(a - b) < 1e-9;

  const r = L.calcular([d(S, 1500, 0, abierto), d(P, 1000, 600)], S);
  prueba('un sábado, contra el sábado del año pasado A LA HORA del Sync', r.ano && r.ano.estado === 'listo' && r.ano.anio === '2025' && r.ano.net === 1000 && casi(r.ano.dif, .5), JSON.stringify(r.ano));
  const c = L.calcular([d(S, 1500, 500), d(P, 1000, 600)], S);
  prueba('   con el día cerrado, contra el día entero', c.ano.net === 1600 && casi(c.ano.dif, .25), JSON.stringify(c.ano));
  const V = w.BarStockVentasAno;
  prueba('   la pareja es la de Sold en el Home', V.pareja(S).fecha === P);

  // Navidad 2026 (viernes) va con Navidad 2025 (jueves), no con el 26.
  const nav = L.calcular([d('2026-12-25', 900, 0), d('2025-12-25', 600, 0), d('2025-12-26', 9000, 0)], '2026-12-25');
  prueba('un festivo, contra el mismo festivo', nav.ano.net === 600 && nav.ano.festivo === 'Christmas', JSON.stringify(nav.ano));

  // Con ocho sábados normales y sin el año pasado: "usual" para el licor,
  // y de Net sales, que falta. Nunca un porcentaje contra otra cosa.
  const usuales = [1, 2, 3, 4].map(k => { const x = new Date(S + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() - 7 * k); return d(x.toISOString().slice(0, 10), 2000, 0); });
  const sin = L.calcular(usuales.concat(d(S, 1500, 0, abierto)), S);
  prueba('sin ese día cargado: lo dice, y no vuelve a "usual"', sin.usual && sin.ano.estado === 'falta' && sin.ano.anio === '2025' && sin.ano.dif === undefined, JSON.stringify(sin.ano));
  prueba('   un día incompleto, abierto o sin totales tampoco cuenta', [{ complete: false }, { closed: false }, { totals: null }]
    .every(op => L.calcular([d(S, 1500, 0), d(P, 1000, 600, op)], S).ano.estado === 'falta'));
  prueba('ese día no abrió el año pasado: "cerrado", no un infinito', L.calcular([d(S, 1500, 0), d(P, 0, 0)], S).ano.estado === 'cerrado');
  prueba('sin ventas este año no hay "↘100%"', L.calcular([d(S, 0, 0), d(P, 1000, 0)], S).ano === null);
  prueba('a una hora en la que el año pasado aún no vendía: nada', L.calcular([d(S, 50, 0, abierto), d(P, 0, 600)], S).ano === null);

  // La semana del 21: la suma de las parejas de sus días. El miércoles 23
  // va con el 17 (su pareja sería Nochebuena).
  const sem = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25'].map(f => d(f, 200, 0)).concat(d(S, 200, 0, abierto));
  const ps = ['2025-12-22', '2025-12-23', '2025-12-17', '2025-12-24', '2025-12-25'].map(f => d(f, 100, 0)).concat(d(P, 100, 900));
  const wk = L.calcularSemana(sem.concat(ps), '2026-12-21', S);
  prueba('la semana: las parejas de sus días, y hoy a la hora de su Sync', wk.ano.estado === 'listo' && wk.ano.net === 600 && casi(wk.ano.dif, 1), JSON.stringify(wk.ano));
  const hueco = L.calcularSemana(sem.concat(ps.slice(1)), '2026-12-21', S);
  prueba('   con un solo día sin cargar, no se compara: dice cuántos faltan', hueco.ano.estado === 'falta' && hueco.ano.faltan === 1 && hueco.ano.de === 6, JSON.stringify(hueco.ano));
  const manana = L.calcularSemana(sem.slice(0, 5).concat(ps), '2026-12-21', S);
  prueba('   sin el primer Sync de hoy, los días que ya hay', manana.ano.estado === 'listo' && manana.ano.net === 500, JSON.stringify(manana.ano));

  // Lo que se lee: las parejas de los días de esa semana, no el año.
  lecturas = []; falla = {}; filasDe = {};
  await L.leerSemana({ id: 'c1', name: 'The Crown Tavern', toast_restaurant_guid: 'g1' }, '2026-12-21', { hoy: S });
  const suyas = lecturas.filter(x => /business_date=in\./.test(x));
  prueba('lee sólo los días pareja, y ninguno de un día que no llega', suyas.length === 1 &&
    /business_date=in\.\(2025-12-22,2025-12-23,2025-12-17,2025-12-24,2025-12-25,2025-12-27\)/.test(suyas[0]), lecturas.join(' | '));
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
})();
