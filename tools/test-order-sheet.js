/*
 * ── La hoja para pedir a mano (Order sheet) ──────────────────────────
 *
 * Axel, 2027-01-01: "se exportan separados por vendor, orden alfabetico,
 * con su codigo, nombre, cantidad contada y un espacio en blanco para
 * “ordenar”" (src/order-sheet.js). Lo que no puede pasar:
 *
 *   1. Que falte un producto: se pide mirando esta hoja, y lo que no está
 *      no se pide. Lo contado en cero sale.
 *   2. Que salga el LIVE, o una fecha en que no se contó.
 *   3. Que un nombre salga cortado o pise el número.
 *   4. Que aparezca con Orders encendido, contando o con todo en cero.
 *
 *   node tools/test-order-sheet.js        (sin jsdom ni jsPDF)
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);
const falla = async (f) => { try { await f(); return ''; } catch (e) { return String(e.message || e); } };

// Un jsPDF de mentira que apunta lo que se dibuja. El ancho de una letra,
// por lo alto: 0.56 del cuerpo (Helvetica anda por 0.5).
function PDF() {
  const op = []; let s = 10, pag = 1, neg = false;
  const p = { internal: { pageSize: { getWidth: () => 612, getHeight: () => 792 } }, op, hojas: () => pag,
    setFont: (f, e) => { neg = e === 'bold'; }, setFontSize: (x) => { s = x; }, getTextWidth: (t) => String(t).length * s * 0.56,
    text: (t, x, y, o) => op.push({ k: 't', t: String(t), x, y, s, neg, pag, al: (o && o.align) || 'left' }),
    rect: (x, y, w, h, e) => op.push({ k: 'r', x, y, w, h, e, pag }), addPage: () => { pag++; }, output: () => ({ pdf: true }) };
  for (const f of ['setTextColor', 'setFillColor', 'setDrawColor', 'setLineWidth', 'line', 'circle', 'roundedRect']) p[f] = () => {};
  return p;
}
function entorno(o) {
  o = Object.assign({ apagado: true, estado: 'done', periodos: [{ started_at: '2027-01-04T05:47:00Z' }] }, o);
  const pedidos = [], salio = []; let pdf = null;
  const w = { console: { log() {}, warn() {} }, Date, JSON, Intl, document: { addEventListener() {} } };
  w.window = w;
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://x', SUPABASE_KEY: 'k', LOCATION_NAME: 'The Jockey Tavern' };
  w.state = { master: o.master };
  w.BarStockOrdersSwitch = { apagado: () => o.apagado };
  w.BarStockWeeklyCycle = { estado: () => o.estado };
  w.jspdf = { jsPDF: function () { pdf = PDF(); return pdf; } };
  w.fetch = async (u) => { pedidos.push(u); return { ok: !o.rota, text: async () => 'boom', json: async () => o.periodos }; };
  vm.createContext(w);
  for (const f of ['src/pdf-cabecera.js', 'src/count-export.js', 'src/order-sheet.js']) vm.runInContext(leer(f), w);
  w.BarStockCountExport.entregar = async (a) => { salio.push(...a); return 'descargado'; };
  return { w, O: w.BarStockOrderSheet, pedidos, salio, pdf: () => pdf };
}
const p = (item, vendor, onHand, code) => ({ item, vendor, onHand, code });
const CORTA = [p('Zacapa 23', 'SOUTHERN', 1.25, 'ST'), p('aperol', 'LOOP', 0, '5011'), p('Campari', 'LOOP', 2, '4007'), p('Baileys', 'LOOP', 3.5, '4010'),
  p('Chablis', 'WINE MERCHANT', 6, 'NVO'), p('Sin dueño', 'UNKNOWN', 4, ''), p('Otro', '', 1, undefined), p('Basil Hayden', 'BREAKTHRU', 1, 'BT')];

(async () => {

grupo('1 · está todo, en su sitio');
{
  const { O } = entorno({ master: CORTA });
  const g = O.grupos(CORTA);
  prueba('LOOP, los demás por nombre y sin vendor al final', g.map(x => x.vendor).join() === 'LOOP,BREAKTHRU,SOUTHERN,WINE MERCHANT,NO VENDOR', g.map(x => x.vendor).join());
  prueba('alfabético sin mirar mayúsculas', g[0].filas.map(x => x.item).join() === 'aperol,Baileys,Campari');
  prueba('lo contado en cero sale, y dice 0', g[0].filas[0].contado === '0');
  prueba('los decimales del conteo, tal cual', g[2].filas[0].contado === '1.25');
  prueba('sin cambiar la lista de la app', CORTA[0].item === 'Zacapa 23');
}
{
  // Un inventario del tamaño de The Jockey, con nombres largos.
  const LARGO = 'Santa Margherita Pinot Grigio Valdadige Trentino Alto Adige';
  const master = [];
  for (let i = 0; i < 216; i++) master.push(p((i % 9 ? 'Producto ' : LARGO + ' ') + String(i).padStart(3, '0'), ['LOOP', 'SOUTHERN', 'BREAKTHRU', 'UNKNOWN'][i % 4], (i * 7 % 50) / 4, 'C' + i));
  const E = entorno({ master });
  await E.O.bajar();
  const op = E.pdf().op, T = op.filter(x => x.k === 't');
  const cajas = op.filter(x => x.k === 'r' && x.w === 44);
  prueba('216 productos, 216 cuadros en blanco', cajas.length === 216, cajas.length);
  const todo = T.map(x => x.t).join(' ');
  prueba('cada código, una vez', master.every(r => T.filter(x => x.t === r.code).length === 1));
  prueba('ningún nombre cortado', master.every(r => r.item.split(' ').every(q => todo.includes(q))) && !/…|\.\.\./.test(todo));
  prueba('nada se sale de la hoja', cajas.every(c => c.y > 60 && c.y + c.h <= 792 - 30 && c.x + c.w <= 612 - 35.9) && T.every(x => x.y <= 780));
  // El nombre no llega al número contado de su fila.
  const pisa = cajas.filter(c => {
    const fila = T.filter(x => x.pag === c.pag && x.y > c.y && x.y < c.y + 19 && x.x < c.x && x.x > c.x - 230);
    const n = fila.find(x => x.al === 'right'), noms = fila.filter(x => x.al === 'left' && x.x > c.x - 200);
    return noms.some(m => m.x + m.t.length * m.s * 0.56 > n.x - n.t.length * n.s * 0.56);
  });
  prueba('ningún nombre pisa su número', !pisa.length, pisa.length);
  prueba('un vendor que sigue repite su nombre', T.some(x => /LOOP, continued/.test(x.t)));
  const titulos = T.filter(x => x.t === 'PRODUCT');
  prueba('ningún título solo al pie de la columna', titulos.every(t => cajas.some(c => c.pag === t.pag && c.y > t.y && c.y - t.y < 12 && c.x > t.x && c.x - t.x < 260)));
  prueba('numera sus hojas', T.some(x => x.t === E.pdf().hojas() + ' of ' + E.pdf().hojas()));
  prueba('216 productos en 4 o 5 hojas', E.pdf().hojas() <= 5, E.pdf().hojas());
}

grupo('2 · lo contado, y cuándo');
{
  const E = entorno({ master: CORTA });
  E.w.BarStockLiveCache = { vivo: () => ({ live: 99 }), cuanto: () => 99 };
  await E.O.bajar();
  const t = E.pdf().op.filter(x => x.k === 't').map(x => x.t);
  prueba('el conteo, no el LIVE', !t.includes('99') && t.includes('3.5'));
  prueba('sin par ni sugerencia', !t.some(x => /par\b|suggest|live/i.test(x)));
  prueba('cerrado el lunes a las 12:47 AM es el conteo del domingo', t.some(x => x === 'COUNTED SUN, JAN 3, 2027') && E.salio[0].nombre === 'order_sheet_the_jockey_tavern_2027-01-03.pdf', E.salio[0].nombre);
  prueba('la fecha sale de un conteo, no de una semana saltada', /origen=in\.\(count,file\)/.test(E.pedidos[0]) && /order=started_at\.desc/.test(E.pedidos[0]));
  const s = entorno({ master: CORTA, periodos: [] });
  prueba('sin ningún conteo cerrado no hay hoja', /no closed count/.test(await falla(() => s.O.bajar())) && !s.salio.length);
  const r = entorno({ master: CORTA, rota: true });
  prueba('si no se pudo leer la fecha, falla y lo dice', !!(await falla(() => r.O.bajar())) && !r.salio.length);
  prueba('no escribe en la base', !/method\s*:|PATCH|POST|DELETE/.test(leer('src/order-sheet.js')));
}

grupo('3 · cuándo sale el botón');
{
  const si = (o) => entorno(Object.assign({ master: CORTA }, o)).O.disponible();
  prueba('con Orders apagado y el conteo cerrado', si({}) === true);
  prueba('con Orders encendido, no', si({ apagado: false }) === false);
  prueba('contando, no', si({ estado: 'counting' }) === false);
  prueba('con el on hand recién a cero, no', si({ estado: 'step2' }) === false);
  prueba('sin inventario, no', si({ master: [] }) === false);
  const E = entorno({ master: CORTA, rota: true });
  const b = { textContent: 'Order sheet', disabled: false, querySelector: () => null };
  E.O.atar(b); await b.onclick();
  prueba('un fallo se lee en el botón, y se puede volver a tocar', /Could not make it/.test(b.textContent) && !b.disabled, b.textContent);
}

console.log('\n' + ok + ' ok, ' + mal + ' mal');
process.exit(mal ? 1 : 0);
})();
