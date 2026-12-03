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
 *   3. "vs usual" compara con los mismos días de la semana A LA HORA del
 *      último Sync, no con el día entero; la madrugada es el final del
 *      día. Sin tres días de antes, no hay usual: no se inventa.
 *   4. Sin nada de Toast hoy, lo dice ("sinHoy"), no enseña $0.
 *   5. Events: sólo DEFINITE de HOY, la suma de sus contratos; uno sin
 *      contrato se cuenta aparte, no se rellena.
 *   6. Una locación que falla no tumba a las demás.
 *   7. Sync all sólo pide las locaciones con Toast, y dice lo que contestó
 *      el servidor de cada una.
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
    return eventosTabla.filter(e => e.ts_location === loc && e.dia === dia);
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
w.eval(fs.readFileSync(path.join(RAIZ, 'src/locaciones-hoy.js'), 'utf8'));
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

grupo('3. "vs usual" a la hora del último Sync');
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
  prueba('vs usual = hoy contra eso', Math.abs(r.vsUsual - (1650 / 1350 - 1)) < 1e-9, r.vsUsual);
  prueba('la parte de licor y vino, la de hoy y la normal', Math.abs(r.parteLicor - 400 / 1650) < 1e-9 && Math.abs(r.usual.parteLicor - 300 / 1350) < 1e-9, JSON.stringify([r.parteLicor, r.usual.parteLicor]));
  prueba('dice cuándo se sincronizó', r.sincronizado === '2026-12-01T21:00:00Z' && r.cerrado === false);

  const pocos = L.calcular([dias[0], dias[1], hoyFila], HOY);
  prueba('con menos de tres martes, sin usual: no se inventa', pocos.usual === null && pocos.vsUsual === null && pocos.net === 1650, JSON.stringify(pocos));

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

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
})();
