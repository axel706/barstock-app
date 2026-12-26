#!/usr/bin/env node
// Trends (Axel, 2026-12-25: "Constrúyela", sobre lámina). Lo que tiene
// que ser verdad:
//   1. La migración 064 sólo crea su tabla y sus dos funciones: no toca
//      otras tablas, no entra en Realtime, la llave pública sólo lee.
//   2. Rising: dos semanas seguidas por encima de las 8 de antes, más que
//      la casa. Un día suelto de evento NO lo levanta.
//   3. Seasons: los meses en que algo sube contra el resto de SU año (1 a
//      6 seguidos), aunque la casa también subiera; si sigue arriba, lo
//      dice. Con casi un año de datos; sin él, que todavía no lo sabe.
//   4. Sin Toast anda con los conteos, y sin datos la fila de More no sale.
//   5. Nada cambia una cantidad solo: Add y Use, y nada más.
//   6. El teléfono lee una fila al día; el lunes, un renglón en el resumen
//      de la mañana y no un aviso nuevo.
// Los números son inventados: las ventas de verdad no van al repo.

const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const RAIZ = path.join(__dirname, '..');
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);
const esperar = (ms) => new Promise(r => setTimeout(r, ms));
const txt = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');

// ── Datos de mentira: 57 semanas que acaban el domingo 20 de diciembre ──
const N = 57, LUNES = '2026-12-21';
const DIEZ = (xs) => xs.map(x => (x == null ? null : Math.round(x * 10)));
const serie = (base, fin) => Array.from({ length: N }, (_, i) => (i >= N - fin.length ? fin[i - (N - fin.length)] : typeof base === 'function' ? base(i) : base));
// El mes (0 a 11) del jueves de la semana i.
const mesDe = (i) => new Date(Date.parse(LUNES + 'T12:00:00Z') + ((i - N) * 7 + 3) * 864e5).getUTCMonth();
const venta = (p, w, mejores, t) => Object.assign({ p, w: DIEZ(w), m: DIEZ(Array(12 - mejores.length).fill(0.3).concat(mejores)) }, t ? { t } : {});
const casa = venta('House Vodka', serie(100, []), [20, 20]);
const datos = (ventas, extra) => Object.assign({ v: 1, toast: { lunes: LUNES, dias: Array(N).fill(7) }, ventas: [casa].concat(ventas), conteo: null, usos: [] }, extra || {});

const BULLEIT = venta('Bulleit Bourbon', serie(0.8, [0.9, 0.7, 0.8, 1, 0.6, 0.9, 0.8, 0.7, 2.2, 3.7]), [0.6, 0.9], [['r', 'Old Fashioned', 7.1, 26], ['s', '', 1, 2]]);
const EVENTO = venta('Woodford One Night', serie(1.5, [1.5, 1.4, 1.6, 1.5, 1.5, 1.4, 1.6, 1.5, 1.7, 6]), [0.5, 5.2]);
const APEROL = venta('Aperol Aperitivo', serie(i => ([3, 4, 5, 6].includes(mesDe(i)) ? 1.6 + (i % 2) * 0.2 : 0.5 + (i % 2) * 0.2), []), [0.2, 0.2]);

function motor(d) {
  const w = {};
  new Function('window', leer('src/tendencias.js'))(w);
  return { T: w.BarStockTendencias, c: w.BarStockTendencias.calcular(d) };
}

(async () => {

grupo('la migración 064');
{
  const sql = leer('database/migrations/064_product_trends.sql').replace(/--.*$/gm, '');
  prueba('crea product_trends_cache, una fila por locación', /create table if not exists public\.product_trends_cache\s*\(\s*location_id\s+uuid\s+primary key/.test(sql));
  prueba('RLS encendido y la llave pública sólo puede leer', /alter table public\.product_trends_cache enable row level security/.test(sql) &&
    /create policy \w+ on public\.product_trends_cache for select using \(true\)/.test(sql) && !/for (insert|update|delete|all)/.test(sql));
  prueba('no entra en la publicación de Realtime', !/publication|supabase_realtime/i.test(sql));
  const escribe = (sql.match(/\b(insert\s+into|update|delete\s+from|alter\s+table|drop\s+table|truncate)\s+(public\.)?(\w+)/gi) || [])
    .filter(x => !/product_trends_cache/i.test(x) && !/^update\s+set/i.test(x));
  prueba('no escribe ni cambia ninguna otra tabla', escribe.length === 0, escribe.join(' | '));
  prueba('sólo el servidor corre las dos funciones',
    /revoke all on function public\.product_trends\(uuid, timestamptz\) from public, anon, authenticated/.test(sql) &&
    /revoke all on function public\.refresh_product_trends\(\) from public, anon, authenticated/.test(sql) &&
    /grant execute on function public\.refresh_product_trends\(\) to service_role/.test(sql));
  prueba('sólo semanas cerradas: con el domingo sin cargar, hasta la de antes', /d\.business_date = p0\.lun - 1 and d\.complete/.test(sql) && /else p0\.lun - 7 end/.test(sql));
}

grupo('Rising: la regla');
{
  const { T, c } = motor(datos([BULLEIT, EVENTO, APEROL]));
  prueba('sale lo que sube dos semanas seguidas', c.subiendo.map(u => u.producto).join() === 'Bulleit Bourbon', c.subiendo.map(u => u.producto).join());
  const u = c.subiendo[0];
  prueba('lo de siempre, lo de ahora y desde cuándo', T.uno(u.siempre) === '0.8' && T.uno(u.ahora) === '3' && u.desde === '2026-12-07' && u.nueva === true, JSON.stringify(u));
  prueba('por qué, como en la lámina', T.porque(u) === 'Old Fashioneds went from 7 to 26 a week.' && T.dosSemanas(u) === 'It sold 2.2 and 3.7 bottles in the last two weeks.', T.porque(u) + ' ' + T.dosSemanas(u));
  prueba('un solo día de evento no lo levanta', !c.subiendo.some(x => x.producto === 'Woodford One Night'));
  // Aunque la otra semana también fuera la más alta, sin ese día no llega.
  const dos = motor(datos([venta('Big Night', serie(1.5, [1.5, 1.4, 1.6, 1.5, 1.5, 1.4, 1.6, 1.5, 1.8, 6]), [0.5, 4.8])])).c;
  prueba('…ni con la otra semana apenas por encima', !dos.subiendo.length);
  // Si la casa entera sube lo mismo, no es noticia.
  const fiesta = datos([venta('Tequila', serie(4, [6.5, 6.6]), [1, 1])]);
  fiesta.ventas[0] = venta('House Vodka', serie(100, [160, 165]), [30, 30]);
  prueba('subir lo mismo que toda la barra no cuenta', !motor(fiesta).c.subiendo.length);
  // Una semana después, más floja pero alta: sigue, ya sin ser nueva.
  const sigue = motor(datos([venta('Bulleit Bourbon', serie(0.8, [0.7, 2.2, 3.7, 2.4]), [0.6, 0.9, 0.7])])).c.subiendo[0];
  prueba('sigue dentro mientras siga alta, y ya no es nueva', !!sigue && sigue.nueva === false && T.uno(sigue.siempre) === '0.8', JSON.stringify(sigue));
  prueba('si vuelve a lo suyo, sale', !motor(datos([venta('Jasci', serie(2.5, [2.6, 7.2, 5.2, 2.4, 2.2]), [1, 1, 1, 1])])).c.subiendo.length);
  const nav = motor(datos([venta('Meiomi', serie(i => (i < 8 ? 5 : 3), [9, 8]), [2, 2])]));
  prueba('dice si también subió hace un año', nav.T.textoAno(nav.c.subiendo[0]) === 'It was also up in late December last year, so it may be the holidays.', nav.T.textoAno(nav.c.subiendo[0]));
  prueba('con menos de 10 semanas no opina', motor(datos([BULLEIT], { toast: { lunes: LUNES, dias: Array(N).fill(0).map((x, i) => (i > 48 ? 7 : 0)) } })).c.sabeSubir === false);
}

grupo('Seasons');
{
  const { T, c } = motor(datos([BULLEIT, EVENTO, APEROL]));
  const t = c.temporadas[0];
  prueba('Aperol, de abril a julio', c.temporadas.length === 1 && t.producto === 'Aperol Aperitivo' && T.mesesTxt(t) === 'April to July', JSON.stringify(c.temporadas));
  prueba('dice los meses y qué orden llevará más', T.textoTemporada(t).b === 'Up in April to July.' && T.textoTemporada(t).p === 'The last order in March will suggest about 1 extra.', JSON.stringify(T.textoTemporada(t)));
  prueba('empieza el año que viene', T.empieza(t, '2026-12-25') === '2027-04-01' && T.empieza(t, '2027-03-29') === '2027-04-01' && T.empieza(t, '2027-04-02') === '2028-04-01');
  const jun = motor(datos([APEROL], { toast: { lunes: LUNES, dias: Array(N).fill(0).map((x, i) => (i >= 30 ? 7 : 0)) } })).c;
  prueba('sin un año de ventas no hay temporadas, y lo sabe', jun.sabeTemporadas === false && !jun.temporadas.length);
  const nuevo = motor(datos([venta('New Spritz', serie(i => ([3, 4, 5, 6].includes(mesDe(i)) && i > 10 ? 2 : 0), []), [0, 0])])).c;
  prueba('algo que baja y ya no vuelve, tampoco', !motor(datos([venta('Fading Vodka', serie(i => (mesDe(i) <= 5 || i < 5 ? 3.2 : 1.5) + (i % 2) * 0.2, []), [0.3, 0.3])])).c.temporadas.length);
  prueba('algo que entró en abril y se quitó en agosto no es una temporada', !nuevo.temporadas.length);

  // Axel, 2026-12-25: "si algo se eleva en ciertos meses comparado con el
  // resto de su año debería mostrarlo".
  const uno = (p, base, extra) => { const m = motor(datos([venta(p, serie(base, []), [0.3, 0.3])], extra)); return { T: m.T, t: m.c.temporadas[0], n: m.c.temporadas.length }; };
  const alt = (i, v) => v + (i % 2) * 0.2;
  const dic = uno('Rye', i => alt(i, i > 30 && mesDe(i) === 11 ? 4 : 1));
  prueba('un mes solo, y que sigue arriba: se dice, y sin extra', dic.t && dic.T.mesesTxt(dic.t) === 'December' && dic.t.sigue && dic.t.extra === 0 &&
    dic.T.textoTemporada(dic.t).p === 'Still up, so it’s too soon to know if it comes back down.', JSON.stringify(dic.t));
  const mar = uno('Irish Cream', i => alt(i, [2, 3].includes(mesDe(i)) ? 3 : 1.5));
  prueba('dos meses que no son una estación del año', mar.t && mar.T.mesesTxt(mar.t) === 'March and April' && mar.t.extra === 2, JSON.stringify(mar.t));
  const inv = uno('Port', i => alt(i, [9, 10, 11, 0, 1].includes(mesDe(i)) ? 4 : 2));
  prueba('de octubre a febrero, aunque el dato empiece en medio', inv.t && inv.T.mesesTxt(inv.t) === 'October to February' && !inv.t.sigue && !inv.t.yaEstaba && inv.t.extra === 2, JSON.stringify(inv.t));
  // La casa entera sube en diciembre: no se esconde, se dice.
  const d2 = datos([venta('Prosecco', serie(i => alt(i, i > 30 && mesDe(i) === 11 ? 32 : 20), []), [5, 5])]);
  d2.ventas[0] = venta('House Vodka', serie(i => (i > 30 && mesDe(i) === 11 ? 150 : 100), []), [30, 30]);
  const m2 = motor(d2), t2 = m2.c.temporadas.find(x => x.producto === 'Prosecco');
  prueba('si toda la barra también subió, sale y lo dice', t2 && / The whole bar was up about 50% then too\.$/.test(m2.T.textoTemporada(t2).p), JSON.stringify(t2 && m2.T.textoTemporada(t2)));
  prueba('…y las tarjetas van en el orden del año', motor(datos([APEROL, venta('Rye', serie(i => alt(i, i > 30 && mesDe(i) === 11 ? 4 : 1), []), [0.3, 0.3]), venta('Irish', serie(i => alt(i, [2, 3].includes(mesDe(i)) ? 3 : 1.5), []), [0.3, 0.3])])).c.temporadas.map(x => x.producto).join() === 'Irish,Aperol Aperitivo,Rye');
  prueba('una sola semana enorme no hace un mes alto', !uno('One Party', i => alt(i, i === 30 ? 9 : 1)).n);
  prueba('un poco más no cuenta: 1.2× ni sale', !uno('Flat', i => alt(i, [3, 4, 5].includes(mesDe(i)) ? 6 : 5)).n);
  prueba('casi nada tampoco: 0.3 botellas más', !uno('Tiny', i => ([3, 4, 5].includes(mesDe(i)) ? 0.4 : 0.1)).n);
  prueba('algo que entró a la carta en septiembre es nuevo, no de temporada', !uno('New Malbec', i => (i > 40 ? alt(i, 3) : 0)).n);
  // El dato empieza ya arriba (como W&B, a finales de enero).
  const ya = uno('Early', i => (i < 11 ? 0 : alt(i, [1, 2, 3].includes(mesDe(i)) ? 4 : 2)), { toast: { lunes: LUNES, dias: Array(N).fill(0).map((x, i) => (i >= 11 ? 7 : 0)) } });
  prueba('si ya estaba arriba al empezar el dato, lo dice y no lleva extra', ya.t && ya.t.yaEstaba && ya.t.extra === 0 && /^It was already up when the data starts/.test(ya.T.textoTemporada(ya.t).p), JSON.stringify(ya.t));

  // El mismo producto en Toast y en los conteos, con otro apóstrofo.
  const bay = datos([venta('Bailey’s Irish Cream', serie(i => alt(i, i > 30 && mesDe(i) >= 9 ? 4 : 2), []), [1, 1])], { conteo: { lunes: LUNES, hay: Array(N).fill(1) }, usos: [{ p: "Bailey's Irish Cream", w: DIEZ(serie(2, [])) }] });
  const mb = motor(bay);
  prueba('vendido y contado con otro nombre: va el que se vende', mb.c.porNombre.get(mb.T.norm("Bailey's Irish Cream")).serie.toast === true && mb.c.temporadas.length === 1 && mb.T.mesesTxt(mb.c.temporadas[0]) === 'October to December', JSON.stringify(mb.c.temporadas));
  bay.ventas[1].w = DIEZ(serie(i => (i < 20 ? 2 : 0), []));
  prueba('…y si Toast dejó de venderlo, el contado', motor(bay).c.porNombre.get(mb.T.norm("Bailey's Irish Cream")).serie.toast === false);
}

grupo('sin Toast, con los conteos');
{
  const d = { v: 1, toast: null, ventas: [], conteo: { lunes: LUNES, hay: Array(N).fill(1) },
    usos: [{ p: 'House Vodka', w: DIEZ(serie(100, [])) }, { p: 'Bulleit Bourbon', w: DIEZ(serie(0.8, [2.4, 3])) }] };
  const { T, c } = motor(d);
  prueba('la misma regla', c.subiendo.length === 1 && c.toast === false && c.sabeSubir);
  prueba('y habla de uso, no de ventas', T.porque(c.subiendo[0]) === 'Use went from 0.8 to 2.7 bottles a week.' && /^You used 2\.4 and 3 bottles/.test(T.dosSemanas(c.subiendo[0])), T.porque(c.subiendo[0]));
  d.usos[1].w[N - 2] = null; d.conteo.hay[N - 2] = 0;
  prueba('con una de las dos semanas sin contar, no opina', !motor(JSON.parse(JSON.stringify(d))).c.subiendo.length);
  prueba('sin nada de nada, vacío y sin fallar', motor({ v: 1, toast: null, ventas: [], conteo: null, usos: [] }).c.semanas === 0 && motor(null).c.semanas === 0);
}

// ── El teléfono: la lectura, More, la pantalla y la orden ─────────────
const AHORA = Date.parse('2026-12-25T15:00:00Z');
function telefono(trends, o) {
  o = o || {};
  const dom = new JSDOM('<!doctype html><body class="m-shell"></body>', { url: 'https://x.test/', runScripts: 'outside-only' });
  const v = dom.window;
  v.pedidos = [];
  v.fetch = async (u) => { v.pedidos.push(u); return trends === 404 ? { ok: false, status: 404 } : { ok: true, status: 200, json: async () => (trends ? [{ trends }] : []) }; };
  v.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://sb.test', SUPABASE_KEY: 'k', LOCATION_NAME: 'Test Tavern' };
  v.BarStockInventoryCloud = { fetchLocationId: async () => 'loc-1' };
  v.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  v.state = { master: [['Bulleit Bourbon', 'LOOP', 1], ['Woodford One Night', 'LOOP', 3], ['Aperol Aperitivo', 'LOOP', 1]].map(([item, vendor, toOrder]) =>
    ({ item, vendor, onHand: 2, suggested: 2, toOrder, value: 30, orderOverride: '', code: '' })) };
  v.supportsManualFinalOrder = () => true;
  v.getEffectiveOrder = (r) => (r.orderOverride !== '' ? Number(r.orderOverride) : r.toOrder);
  v.getActiveVendors = () => ['LOOP'];
  v.isRowPlaced = () => !!o.colocada;
  v.getOrderRowsForVendor = (x) => v.state.master.filter(r => v.getEffectiveOrder(r) > 0 && r.vendor === x && !v.isRowPlaced(r));
  v.computeOrderSubtotal = () => 0;
  v.guardados = [];
  v.updateFinalOrder = (i, n) => { v.guardados.push([i, n]); v.state.master[i].orderOverride = n; };
  v.BarStockVendorDefaults = { getDefaults: async () => ({}) };
  v.BarStockSugerencia = { preparar: async () => {}, antes: () => null,
    ventana: () => o.ventana || { desde: '2026-12-29', hasta: '2027-01-05' },
    para: (r, a, sem) => ({ pedir: 1, uso: 1, semanal: 1, texto: 'to last until next Tue', pedirCon: sem == null ? undefined : (o.con || 3) }) };
  const pant = {};
  v.idas = [];
  v.BarStockMobile = Object.assign({ register(d) { pant[d.id] = d; }, refrescarBadges() {}, ir(x) { v.idas.push(x); }, volver() { v.idas.push('<'); } }, require('./lib-cabecera'));
  v.BarStockMobileSearch = { abrirItem: (x) => v.idas.push('item ' + x) };
  for (const f of ['tendencias', 'mobile-trends', 'sugerido', 'mobile-orders', 'mobile-tabs']) v.eval(leer('src/' + f + '.js'));
  v.document.dispatchEvent(new v.Event('DOMContentLoaded'));
  const host = (id) => { const h = v.document.createElement('div'); h.className = 'm-screen on'; h.dataset.screen = id; v.document.body.appendChild(h); return h; };
  return { v, pant, host, T: v.BarStockTendencias };
}
const D = datos([BULLEIT, EVENTO, APEROL]);

grupo('el teléfono lee una fila, una vez al día');
{
  const { v, T } = telefono(D);
  await T.cargar({ ahora: AHORA }); await T.cargar({ ahora: AHORA + 3600e3 });
  prueba('una sola lectura, de su locación y sólo su fila', v.pedidos.length === 1 && /product_trends_cache\?location_id=eq\.loc-1&select=trends,computed_at$/.test(v.pedidos[0]), v.pedidos.join(' '));
  await T.cargar({ ahora: AHORA + 864e5 });
  prueba('mañana, otra', v.pedidos.length === 2);
  // El lunes 28 todavía con la semana de antes: se mira otra vez, no a cada rato.
  const lun = Date.parse('2026-12-28T12:00:00Z');
  await T.cargar({ ahora: lun }); await T.cargar({ ahora: lun + 3600e3 });
  prueba('el lunes, sin la semana nueva, no insiste antes de 3 horas', v.pedidos.length === 3, String(v.pedidos.length));
  await T.cargar({ ahora: lun + 4 * 3600e3 });
  prueba('…y a las 3 horas vuelve a mirar', v.pedidos.length === 4, String(v.pedidos.length));
  const s = telefono(404);
  await s.T.cargar({ ahora: AHORA }); await s.T.cargar({ ahora: AHORA + 3600e3 });
  prueba('sin la migración 064: se pregunta una vez y no falla', s.v.pedidos.length === 1 && s.T.sinTabla() && s.T.guardado() === null);
}

grupo('More: la fila, debajo de Pour·IQ');
{
  const tabs = leer('src/mobile-tabs.js');
  prueba('va entre Pour·IQ y Settings', tabs.indexOf('id="mMorePiq"') < tabs.indexOf('id="mMoreTrd"') && tabs.indexOf('id="mMoreTrd"') < tabs.indexOf('id="mMoreSet"'));
  const { v, pant, host, T } = telefono(D);
  const mas = Object.values(pant).find(d => d.id === 'more');
  const h = host('more');
  mas.mount(h);
  const fila = h.querySelector('#mMoreTrd'), n = h.querySelector('#mMoreTrdN');
  prueba('sin datos todavía, no sale', fila && fila.hidden === true);
  await T.cargar({ ahora: AHORA }); await esperar(5);
  prueba('con datos sale, con lo que empezó a subir', !fila.hidden && !n.hidden && n.textContent === '1', fila.hidden + ' ' + n.textContent);
  fila.click();
  prueba('abre Trends', v.idas.join() === 'trends');
  pant.trends.mount(host('trends'));
  prueba('y al abrirla el número se va', n.hidden === true && n.textContent === '');
  const s = telefono(404), h2 = s.host('more');
  Object.values(s.pant).find(d => d.id === 'more').mount(h2);
  await s.T.cargar({ ahora: AHORA }); await esperar(5);
  prueba('sin la 064, la fila no sale nunca', h2.querySelector('#mMoreTrd').hidden === true);
}

grupo('la pantalla Trends');
{
  const { v, pant, host, T } = telefono(D);
  await T.cargar({ ahora: AHORA });
  const h = host('trends');
  pant.trends.mount(h); await esperar(5);
  const t = txt(h);
  prueba('la frase de arriba', /1 product sold more than in any of the 8 weeks before, two weeks in a row, and grew faster than the whole bar\./.test(t), t.slice(0, 200));
  prueba('el producto con su porqué y sus tres cifras', /Bulleit Bourbon Old Fashioneds went from 7 to 26 a week\. It sold 2\.2 and 3\.7 bottles in the last two weeks\.\s*0\.8bottles a week, its usual3bottles a week now\+2extra bottles to order/.test(t.replace('Bourbon', 'Bourbon ').replace(/\s+/g, ' ')), t);
  prueba('nada cambió solo', v.guardados.length === 0);
  const b = h.querySelector('.m-tr-add');
  prueba('el botón dice cuánto y a qué orden', txt(b) === 'Add 2 to the LOOP order', txt(b));
  b.click();
  prueba('Add pone la sugerencia más lo de más, una vez', JSON.stringify(v.guardados) === '[[0,3]]', JSON.stringify(v.guardados));
  prueba('y lo dice, sin botón', /✓ 2 added to the LOOP order/.test(txt(h)) && !h.querySelector('.m-tr-add'));
  h.querySelector('[data-abrir]').click();
  prueba('tocar el nombre abre el producto', v.idas.includes('item Bulleit Bourbon'));
  h.querySelector('[data-tab="temp"]').click();
  prueba('Seasons: cada número con su unidad y las veces junto a lo que comparan',
    /Aperol Aperitivo\s*Up in April to July\. The last order in March will suggest about 1 extra\.\s*0\.6bottles a week, rest of its year1\.7bottles a week, April to July2\.8×the rest of its yearBottles a week/.test(txt(h)), txt(h));
  prueba('Aperol con sus 12 meses y 4 en verde',
    h.querySelectorAll('.m-tr-ano > div').length === 12 && h.querySelectorAll('.m-tr-ano > .on').length === 4, txt(h));
  const cub = telefono(D, { con: 1 }), hc = cub.host('trends');
  await cub.T.cargar({ ahora: AHORA }); cub.pant.trends.mount(hc); await esperar(5);
  prueba('si la sugerencia ya lo cubre: 0 y sin botón', /0extra/.test(txt(hc)) && /✓ The LOOP order already covers it/.test(txt(hc)) && !hc.querySelector('.m-tr-add'), txt(hc));
  const ya = telefono(D, { colocada: true }), hy = ya.host('trends');
  await ya.T.cargar({ ahora: AHORA }); ya.pant.trends.mount(hy); await esperar(5);
  prueba('con la orden ya puesta, no deja añadir', /already placed/.test(txt(hy)) && !hy.querySelector('.m-tr-add'));
  const corto = telefono(datos([BULLEIT], { toast: { lunes: LUNES, dias: Array(N).fill(0).map((x, i) => (i >= 30 ? 7 : 0)) } })), hj = corto.host('trends');
  await corto.T.cargar({ ahora: AHORA }); corto.pant.trends.mount(hj); hj.querySelector('[data-tab="temp"]').click();
  prueba('sin un año: dice desde cuándo hay ventas y cuándo podrá', /Seasons need about a year of sales\. BarStock has them since Jun 15, so the first seasons can show around May 2027\./.test(txt(hj)), txt(hj));
}

grupo('la ficha del producto: su año');
{
  const { v, T } = telefono(D);
  prueba('sin datos, sin caja', v.BarStockMobileTrends.cajaAno('Bulleit Bourbon') === null);
  await T.cargar({ ahora: AHORA });
  const caja = v.BarStockMobileTrends.cajaAno('Bulleit Bourbon'), d = v.document.createElement('div');
  d.innerHTML = caja.html;
  prueba('sube: en verde, con el último mes marcado y el porqué', caja.verde && d.querySelectorAll('.on').length === 1 && txt(d.querySelector('.on')).endsWith('D') &&
    /Rising since Dec 7\. Old Fashioneds went from 7 to 26 a week\. It went from 0\.8 to 3 bottles a week\./.test(txt(d)), txt(d));
  prueba('lo que no sube ni tiene temporada: las barras y nada más', !v.BarStockMobileTrends.cajaAno('House Vodka').verde);
  // Sube ahora y es de diciembre: el "sigue arriba" ya lo dice Rising.
  const rye = telefono(datos([venta('Bulleit Bourbon', serie(i => (i > 30 && mesDe(i) === 11 ? 4 : 0.8) + (i % 2) * 0.2, []), [1, 1])]));
  await rye.T.cargar({ ahora: AHORA });
  const cr = rye.v.BarStockMobileTrends.cajaAno('Bulleit Bourbon');
  rye.v.BarStockTendencias.guardado().porNombre.get('bulleit bourbon').subida = null;
  rye.v.BarStockSugerencia.ventana = () => ({ desde: '2027-11-30', hasta: '2027-12-07' });
  prueba('lo que sigue arriba no lleva extra por temporada en la orden', rye.T.extraDe(rye.v.state.master[0], { pedir: 1 }, '2027-11-29') === null);
  prueba('sube y sigue: una sola explicación', /Rising since/.test(cr.html) && !/Up in/.test(cr.html), cr.html);
  const ca = v.BarStockMobileTrends.cajaAno('Aperol Aperitivo');
  d.innerHTML = ca.html;
  prueba('sus meses en verde y dichos', ca.verde && d.querySelectorAll('.on').length === 4 && /0\.6bottles a week, rest of its year1\.7bottles a week, April to July2\.8×the rest of its year\s*Up in April to July\. The last order in March/.test(txt(d)), txt(d));
  // Sin Toast, "Use went from…" ya son las botellas: no se dice dos veces.
  const con = telefono({ v: 1, toast: null, ventas: [], conteo: { lunes: LUNES, hay: Array(N).fill(1) },
    usos: [{ p: 'House Vodka', w: DIEZ(serie(100, [])) }, { p: 'Bulleit Bourbon', w: DIEZ(serie(0.8, [2.4, 3])) }] });
  await con.T.cargar({ ahora: AHORA });
  d.innerHTML = con.v.BarStockMobileTrends.cajaAno('Bulleit Bourbon').html;
  prueba('por conteos, las botellas una sola vez', (txt(d).match(/went from/g) || []).length === 1 && /Use went from 0\.8 to 2\.7 bottles a week\./.test(txt(d)), txt(d));
  prueba('un producto sin ventas, sin caja', v.BarStockMobileTrends.cajaAno('Nothing') === null);
  prueba('la ficha la pone antes de "This product"', /\$\{cajaAno\(r\.item, b\)\}\s*\$\{b\('This product'/.test(leer('src/mobile-search.js')));
}

grupo('la orden: el bloque verde');
{
  const { v, pant, host, T } = telefono(D);
  await T.cargar({ ahora: AHORA });
  const h = host('orders');
  pant.orders.mount(h);
  h.querySelector('.m-ordv').click(); await esperar(20);
  const bl = h.querySelector('.m-ord-tr-b');
  prueba('un bloque, con lo de ese proveedor', !!bl && h.querySelectorAll('.m-ord-tr-b').length === 1 && /Rising now\s*since Dec 7 1 product from LOOP sells far above its usual/.test(txt(bl)), txt(bl));
  prueba('Usual, Now y Extra', /Bulleit Bourbon 0\.8 3 \+2 Add/.test(txt(bl)), txt(bl));
  const l = Array.from(h.querySelectorAll('#moList .m-ord-l')).find(x => /Bulleit/.test(txt(x)));
  prueba('la línea: "Suggested 3 bottles", 1 y "+ 2 because it’s rising", y Use 3', /Suggested 3 bottles ?1 to last.*\+ 2 because it’s rising/.test(txt(l)) && /Use 3/.test(txt(l)), txt(l));
  prueba('las demás líneas, como siempre', !/rising/.test(txt(Array.from(h.querySelectorAll('#moList .m-ord-l')).find(x => /Woodford/.test(txt(x))))));
  prueba('nada cambió solo', v.guardados.length === 0);
  bl.querySelector('[data-use]').click(); await esperar(5);
  prueba('Add: 3, y el bloque dice que ya está', JSON.stringify(v.guardados) === '[[0,3]]' && /✓ in order/.test(txt(h.querySelector('.m-ord-tr-b'))), JSON.stringify(v.guardados));
  const ver = h.querySelector('[data-trver]');
  ver.click();
  prueba('"in Trends ›" abre Trends', /Trends ›$/.test(txt(ver)) && v.idas.includes('trends'));
  // La última orden de marzo tiene que durar hasta abril.
  const m = telefono(D);
  await m.T.cargar({ ahora: AHORA });
  const r = m.v.state.master[2], sg = { pedir: 1 };
  m.v.BarStockSugerencia.ventana = () => ({ desde: '2027-03-30', hasta: '2027-04-06' });
  const x = m.T.extraDe(r, sg, '2027-03-29');
  prueba('la última orden antes de la temporada lleva lo de más', x && x.tipo === 'temporada' && x.n === 2, JSON.stringify(x));
  m.v.BarStockSugerencia.ventana = () => ({ desde: '2027-04-06', hasta: '2027-04-13' });
  prueba('la siguiente ya no', m.T.extraDe(r, sg, '2027-04-05') === null);
  m.v.BarStockSugerencia.ventana = () => ({ desde: '2027-03-23', hasta: '2027-03-30' });
  prueba('ni la de antes', m.T.extraDe(r, sg, '2027-03-22') === null);
}

grupo('sugerencia.para: lo de más sin tocar lo de siempre');
{
  const w = {};
  const con = (f) => new Function('window', leer('src/' + f + '.js'))(w);
  con('pedido'); con('sugerencia');
  w.BarStockVendorDelivery = { siguienteEntrega: (h, t) => '2026-12-29T12:00:00Z', entregaTrasCiclo: () => '2027-01-05T12:00:00Z', ciclo: () => 1 };
  w.BarStockVendorDefaults = { getDefaults: async () => ({ delivery_day: 2 }) };
  w.BarStockLiveCache = { cuanto: () => 2, fila: () => ({ dem: { porDia: Array(7).fill(1 / 7), semanal: 1, sigma: 0.3 }, viene: [] }) };
  await w.BarStockSugerencia.preparar('LOOP');
  const r = { item: 'X', vendor: 'LOOP', onHand: 2 }, S = w.BarStockSugerencia;
  const a = S.para(r, AHORA), b = S.para(r, AHORA, 4), c = S.para(r, AHORA, 0.2);
  prueba('sin pedirlo, nada nuevo', a.pedirCon === undefined);
  prueba('con más por semana, pide más; lo sugerido no se mueve', b.pedir === a.pedir && b.texto === a.texto && b.pedirCon > a.pedir, JSON.stringify([a.pedir, b.pedirCon]));
  prueba('con menos, nunca baja', c.pedirCon === a.pedir);
}

grupo('el aviso del lunes: un renglón, no un aviso más');
{
  const push = require(path.join(RAIZ, 'lib/push.js')), pc = require(path.join(RAIZ, 'lib/push-cron.js'));
  const loc = { id: 'L1', name: 'Crown' };
  const { T, c } = motor(datos([BULLEIT, venta('Jasci Montepulciano 2017', serie(2.5, [7.2, 5.2]), [1, 1])]));
  const f = T.fraseAviso(c.subiendo, push.nombreCorto);
  prueba('todos los nombres, sin "more"', f === 'Bulleit Bourbon 3.7× its usual and Jasci Montepulciano 2.5×', f);
  const a = push.avisoB([{ producto: 'Grey Goose', agota: '2026-12-23' }], '2026-12-21', loc, false, f, true);
  prueba('con algo que se acaba: las dos cosas', /^1 runs out this week: Grey Goose Wed\.\nRising: Bulleit Bourbon 3\.7× its usual and .*\. Tap to review\.$/.test(a.body), a.body);
  prueba('abre Trends y sigue siendo el resumen', /alert=trends/.test(a.url) && a.title === 'Morning Stock Check' && a.tag === 'B|L1');
  prueba('sin nada que se acabe, sale igual', /^Nothing runs out this week\.\nRising: /.test(push.avisoB([], '2026-12-21', loc, false, f, true).body));
  prueba('sin previsión, no dice que no se acabe nada', /^Rising: /.test(push.avisoB([], '2026-12-21', loc, false, f, false).body));
  prueba('sin nada que suba, el de siempre', push.avisoB([], '2026-12-21', loc, false, '', true) === null &&
    /alert=runout/.test(push.avisoB([{ producto: 'X', agota: '2026-12-23' }], '2026-12-21', loc, false).url));
  const ctx = (d) => { const m = motor(d); return { BarStockTendencias: Object.assign({}, m.T, { cargar: async () => m.c }) }; };
  prueba('sólo los lunes', (await pc.subeHoy(ctx(D), '2026-12-22')) === '' && /Bulleit/.test(await pc.subeHoy(ctx(D), '2026-12-21')));
  const vieja = datos([BULLEIT]); vieja.toast.lunes = '2026-12-14';
  prueba('con el domingo sin cargar no repite la semana de antes', (await pc.subeHoy(ctx(vieja), '2026-12-21')) === '');
  prueba('lo que ya venía subiendo no se avisa otra vez', (await pc.subeHoy(ctx(datos([venta('Bulleit Bourbon', serie(0.8, [2.2, 3.7, 2.4]), [0.6, 0.9, 0.7])])), '2026-12-21')) === '');
  prueba('sin el módulo o sin datos, nada', (await pc.subeHoy({}, '2026-12-21')) === '');
  const mc = leer('lib/morning-cron.js');
  prueba('el correo carga tendencias.js en su contexto', /'tendencias'/.test(mc));
  prueba('el lunes recalcula antes, sin poder tumbar el correo', /=== 'Mon'\) \{\s*try \{ trends = await require\('\.\/perfil-cron'\)\.refrescarTendencias\(\); \}\s*catch/.test(mc));
}

grupo('sin Realtime y en su sitio');
{
  for (const f of ['src/tendencias.js', 'src/mobile-trends.js']) {
    prueba(f + ': sin Realtime', !/realtime|channel\(|\.subscribe\(/i.test(leer(f).replace(/\/\/.*$/gm, '')));
  }
  prueba('sólo lee: ningún POST, PATCH ni DELETE', !/method:/.test(leer('src/tendencias.js')) && !/fetch\(/.test(leer('src/mobile-trends.js')));
  const html = leer('index.html');
  prueba('tendencias.js carga antes que quien la usa', html.indexOf('src/tendencias.js') > 0 && ['src/mobile-trends.js', 'src/mobile-orders.js', 'src/mobile-search.js', 'src/mobile-tabs.js']
    .every(f => html.indexOf('src/tendencias.js') < html.indexOf(f)));
  prueba('sin una función nueva en api/ (el plan admite 12)', !fs.existsSync(path.join(RAIZ, 'api/trends.js')));
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
})();
