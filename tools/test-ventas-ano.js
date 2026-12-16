#!/usr/bin/env node
/*
 * ── Toast · Year: este año contra el pasado y la semana que viene ──────
 *
 * Axel, 2026-12-16, lámina "Sales · vs last year" ("year with one week on
 * top"). Lo que no puede volver a pasar:
 *   1. Comparar contra días del año pasado que NO están cargados (el año
 *      pasado sólo está desde el 16 de diciembre de 2025): un rango sin
 *      todas sus parejas no tiene "vs", se dice.
 *   2. Que hoy, a medias, entre en las sumas.
 *   3. Que "(no sales category)" cuente como venta (la regla de
 *      locaciones-hoy.partir, la misma de la pantalla de locaciones).
 *   4. Un ritmo de este año sacado de menos de 4 semanas comparables.
 *   5. Una semana que viene sin su semana del año pasado entera.
 *   6. Sold del Home (lámina C del mismo día): un festivo comparado con
 *      un día normal, o un día normal con un festivo (Axel: "deberían
 *      compararse con el holiday del año pasado").
 *
 *   node tools/test-ventas-ano.js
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
const sumar = (d, k) => new Date(new Date(d + 'T12:00:00Z').getTime() + k * 864e5).toISOString().slice(0, 10);

const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/' });
global.window = dom.window;
new Function(leer('src/locaciones-hoy.js'))();
new Function(leer('src/ventas-ano.js'))();
const VA = window.BarStockVentasAno;

const HOY = '2026-12-16';   // miércoles
// Un día de Toast: comida, licor y lo sin categoría (que NO es venta).
const fila = (f, comida, licor, o) => Object.assign({ business_date: f, closed: true, complete: true,
  totals: { net: comida + licor + 50, cats: { Food: { net: comida }, Liquor: { net: licor }, '(no sales category)': { net: 50 } } } }, o || {});
function filas(desde, hasta, por) {
  const out = [];
  for (let f = desde; f <= hasta; f = sumar(f, 1)) { const x = por(f); if (x) out.push(x); }
  return out;
}

grupo('el año pasado sólo desde el 16 de diciembre (como Crown hoy)');
{
  const fs = filas('2025-12-16', '2026-12-15', f => fila(f, 1000, 300));
  fs.push(fila(HOY, 9000, 900, { closed: false }));
  const R = VA.calcular(fs, HOY);
  prueba('sabe desde cuándo está el año pasado', R.anoPasadoDesde === '2025-12-16', R.anoPasadoDesde);
  prueba('el año hasta AYER, sin hoy y sin "(no sales category)"', R.ytd.net === 1300 * 349 && R.ytd.licor === 300 * 349, R.ytd.net);
  prueba('sin "vs" del año: enero de 2025 no está', R.ytd.prev === null && R.ytd.faltan > 0);
  prueba('diciembre hasta ayer, sin "vs" (1–15 de 2025 no están)', R.mes.net === 1300 * 15 && R.mes.prev === null && R.mes.mes === 11);
  prueba('doce meses; diciembre es el de ahora', R.meses.length === 12 && R.meses[11].actual && !R.meses[11].futuro);
  prueba('ningún mes con raya del año pasado', R.meses.every(m => m.prev === null));
  const S = R.siguiente;
  prueba('la semana que viene es de lunes a domingo', S.estado === 'listo' && S.desde === '2026-12-21' && S.hasta === '2026-12-27', JSON.stringify(S).slice(0, 120));
  prueba('contra la misma semana del año pasado, 364 días antes', S.prevDesde === '2025-12-22' && S.prevHasta === '2025-12-28');
  prueba('sin semanas comparables, sin ritmo: la del año pasado tal cual', S.factor === null && S.semanasTend === 0 && S.esperado.net === 9100 && S.esperado.licor === 2100, JSON.stringify(S.esperado));
  prueba('licor y vino contra una semana normal de este año', S.usualLicor === 2100 && S.difLicor === 0);
}

grupo('dos años enteros: este año un 10 % arriba');
{
  const fs = filas('2025-01-01', '2026-12-15', f => f < '2026' ? fila(f, 1000, 300) : fila(f, 1100, 330));
  const R = VA.calcular(fs, HOY);
  prueba('el año, con su "vs"', R.ytd.prev && Math.abs(R.ytd.net / R.ytd.prev.net - 1.1) < 1e-9, JSON.stringify(R.ytd.prev));
  prueba('el mes, con su "vs" de los mismos días', R.mes.prev && R.mes.prev.net === 1300 * 15);
  prueba('cada mes con la raya del año pasado (el mes entero)', R.meses[0].prev === 1300 * 31 && R.meses[1].prev === 1300 * 28 && R.meses[11].prev === 1300 * 15, R.meses[11].prev);
  const S = R.siguiente;
  prueba('el ritmo de las 8 semanas: 1.1', S.semanasTend === 8 && Math.abs(S.factor.net - 1.1) < 1e-9 && Math.abs(S.factor.licor - 1.1) < 1e-9);
  prueba('la semana que viene = la del año pasado × 1.1', S.esperado.net === 10010 && S.esperado.licor === 2310, JSON.stringify(S.esperado));
}

grupo('el ritmo pide 4 semanas comparables');
{
  // Semanas de antes: Dec 7–13 ↔ Dec 8–14 de 2025, … la 4ª, Nov 16–22 ↔ Nov 17–23.
  const conDesde = (d) => VA.calcular(filas(d, '2026-12-15', f => f < '2026' ? fila(f, 1000, 300) : fila(f, 1200, 300)), HOY).siguiente;
  const tres = conDesde('2025-11-24'), cuatro = conDesde('2025-11-17');
  prueba('con 3, sin ritmo', tres.semanasTend === 3 && tres.factor === null, tres.semanasTend);
  prueba('con 4, con ritmo', cuatro.semanasTend === 4 && cuatro.factor && Math.abs(cuatro.factor.net - 1500 / 1300) < 1e-9);
}

grupo('la semana del año pasado tiene que estar entera');
{
  const fs = filas('2025-12-16', '2026-12-15', f => f === '2025-12-24' ? null : fila(f, 1000, 300));
  const S = VA.calcular(fs, HOY).siguiente;
  prueba('le falta un día: no hay número, se dice cuántos', S.estado === 'sinAnoPasado' && S.faltan === 1 && !S.esperado, JSON.stringify(S));
  const abierto = filas('2025-12-16', '2026-12-15', f => fila(f, 1000, 300, f === '2025-12-24' ? { closed: false } : null));
  prueba('un día sin cerrar tampoco cuenta', VA.calcular(abierto, HOY).siguiente.estado === 'sinAnoPasado');
}

grupo('una locación que empezó a mitad de año (Jockey)');
{
  const R = VA.calcular(filas('2026-06-12', '2026-12-15', f => fila(f, 1000, 300)), HOY);
  prueba('su año empieza donde empiezan sus datos', R.ytd.desde === '2026-06-12' && R.ytd.net === 1300 * 187, R.ytd.desde);
  prueba('los meses sin datos, vacíos (no en 0)', R.meses[0].net === null && R.meses[6].net === 1300 * 31);
  prueba('sin año pasado: lo dice', R.anoPasadoDesde === null && R.siguiente.estado === 'sinAnoPasado' && R.siguiente.faltan === 7);
}

grupo('el 29 de febrero no tiene pareja');
{
  prueba('no se compara', VA.fechaAnterior('2028-02-29') === null && VA.fechaAnterior('2026-03-01') === '2025-03-01');
}

grupo('Sold: con qué día del año pasado se compara cada uno');
{
  const p = (f) => VA.pareja(f).fecha;
  prueba('un día normal, el mismo día de la semana 52 semanas antes', p('2026-12-15') === '2025-12-16' && p('2026-12-16') === '2025-12-17');
  prueba('Navidad con Navidad (viernes contra jueves)', p('2026-12-25') === '2025-12-25' && VA.pareja('2026-12-25').festivo === 'Christmas');
  prueba('Nochebuena y Nochevieja, por su fecha', p('2026-12-24') === '2025-12-24' && p('2026-12-31') === '2025-12-31');
  prueba('Año Nuevo, por su fecha', p('2027-01-01') === '2026-01-01');
  prueba('Thanksgiving y su víspera, por el cuarto jueves', p('2026-11-26') === '2025-11-27' && p('2026-11-25') === '2025-11-26');
  prueba('Pascua, por su domingo', p('2026-04-05') === '2025-04-20' && p('2027-03-28') === '2026-04-05');
  prueba("Mother's Day, el segundo domingo de mayo", p('2026-05-10') === '2025-05-11');
  prueba('el 4 de julio, por su fecha', p('2026-07-04') === '2025-07-04');
  prueba('un día normal cuya pareja fue un festivo va contra la semana de antes', p('2026-07-03') === '2025-06-27' &&
    VA.pareja('2026-07-03').festivo === null);
}

grupo('Sold: lo del año pasado es licor y vino, sin el open bar');
{
  const h = Array(24).fill(0); h[16] = 100; h[17] = 100; h[20] = 1000;
  const T = { cats: { Liquor: { net: 1200, hours: h }, Wine: { net: 300, hours: Array(24).fill(0) },
    'Banquet Beverage': { net: 4000, hours: h }, Food: { net: 9000, hours: h } } };
  prueba('el día entero', VA.soldDe(T) === 1500);
  prueba('hasta las 6:12 PM de Nueva York', VA.soldDe(T, { h: 18, m: 12 }) === 200, VA.soldDe(T, { h: 18, m: 12 }));
  const filas = [{ business_date: '2025-12-16', closed: true, complete: true, totals: T },
    { business_date: '2025-12-17', closed: false, complete: true, totals: T }];
  const R = VA.vsSold(filas, '2026-12-15', '2026-12-16', { h: 18, m: 12 });
  prueba('ayer contra su pareja', R.ayer && R.ayer.fecha === '2025-12-16' && R.ayer.sold === 1500);
  prueba('un día del año pasado sin cerrar no se compara', R.hoy === null);
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
