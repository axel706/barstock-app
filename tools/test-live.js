#!/usr/bin/env node
/*
 * ── El LIVE (src/live-stock.js) ──────────────────────────────────────
 *
 * Axel, 2026-11-11: LIVE = contado + lo que llegó − lo vendido en Toast
 * desde el conteo. Lo ordenado no cambia nunca; cambia cuánto llegó al
 * casar contra la factura. Lo que se protege:
 *   1. Su ejemplo, paso a paso: contó 3 Tito's el domingo, ordenó 5 →
 *      martes 7 AM, 8 → con las ventas del martes, 7 → la factura dice
 *      que no llegó, 2.
 *   2. Antes de la hora de llegada, el pedido no suma.
 *   3. Llegó corto o de más: manda la factura.
 *   4. Un pedido que llegó antes del conteo no suma (estaba en la
 *      estantería al contar).
 *   5. Sin horario (opción a): sólo lo de la factura, y sólo si se colocó
 *      después del conteo.
 *   6. Lo facturado sin pedido suma si es de después del día del conteo.
 *   7. "Live" sólo con movimiento detrás.
 *   8. Cuánto llegó lo decide el MISMO reparto que Sent.
 *
 *   node tools/test-live.js
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

const w = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only' }).window;
w.eval(leer('src/order-receipts.js'));
w.eval(leer('src/live-stock.js'));
const RC = w.BarStockOrderReceipts, L = w.BarStockLive;

const T = (s) => new Date(s).getTime();
// El conteo: domingo 15 a las 9 PM de Nueva York.
const CONTEO = T('2026-11-16T02:00:00Z');
const DIA = '2026-11-15';
const MASTER = [{ item: "Tito's Vodka 1L", onHand: 3 }, { item: 'Grey Goose 1L', onHand: 2 }, { item: 'Baileys 1L', onHand: 1 }];

// El pedido de LOOP: colocado el domingo después del conteo, llega el
// martes 17 a las 7 AM.
const ORD = { id: 'v1', po_number: 'CT-0230', vendor: 'LOOP', created_at: '2026-11-16T02:30:00Z', arrives_at: '2026-11-17T12:00:00Z' };
const LIN = [{ vendor_order_id: 'v1', item_name: "Tito's Vodka 1L", quantity: 5, unit_price: 20 }];

function live(o) {
  const recibos = RC.recibosDe(o.facturas || [], o.enlaces || [], new Map(o.manuales || []));
  const repartido = RC.repartir({ recortadas: o.ordenes || [ORD], lineas: o.lineas || LIN, recibos, inicioCiclo: CONTEO });
  const filas = L.calcular({ master: MASTER, ordenes: o.ordenes || [ORD], repartido, recibos,
    conteo: CONTEO, diaConteo: DIA, ahora: T(o.ahora), vendido: o.vendido || [] });
  const f = (p) => filas.find(x => x.producto === p) || { live: undefined };
  return { filas, f };
}
const titos = (r) => r.f("Tito's Vodka 1L");

(async () => {

grupo('el ejemplo de Axel, paso a paso');
{
  let r = live({ ahora: '2026-11-16T15:00:00Z' });
  prueba('lunes: 3, lo contado (el pedido aún no llega)', titos(r).live === 3 && !titos(r).movimiento, JSON.stringify(titos(r)));
  r = live({ ahora: '2026-11-17T12:30:00Z' });
  prueba('martes 7 AM: 8 (3 + los 5 ordenados)', titos(r).live === 8 && titos(r).movimiento);
  r = live({ ahora: '2026-11-18T12:00:00Z', vendido: [{ producto: "Tito's Vodka 1L", botellas: 1 }] });
  prueba('miércoles con las ventas del martes: 7', titos(r).live === 7);
  // La factura de LOOP entra y NO trae Tito's (trae otra cosa).
  const facturas = [{ order_id: 'F1', product_id: 'gg', quantity: 1, unit_price: 30, invoice_date: '2026-11-18', invoice_number: '9' }];
  const enlaces = [{ product_id: 'gg', item_name: 'Grey Goose 1L' }];
  const ord2 = Object.assign({}, ORD);
  const lin2 = LIN.concat([{ vendor_order_id: 'v1', item_name: 'Grey Goose 1L', quantity: 1, unit_price: 30 }]);
  r = live({ ahora: '2026-11-18T22:00:00Z', ordenes: [ord2], lineas: lin2, facturas, enlaces, vendido: [{ producto: "Tito's Vodka 1L", botellas: 1 }] });
  prueba('miércoles tarde, la factura dice que no llegó: 2', titos(r).live === 2, JSON.stringify(titos(r)));
  prueba('y lo que sí llegó, suma', r.f('Grey Goose 1L').live === 3);
}

grupo('corto o de más: manda la factura');
{
  const enlaces = [{ product_id: 't', item_name: "Tito's Vodka 1L" }];
  let r = live({ ahora: '2026-11-18T22:00:00Z', enlaces, facturas: [{ order_id: 'F1', product_id: 't', quantity: 3, unit_price: 20, invoice_date: '2026-11-17' }] });
  prueba('pidió 5, llegaron 3: 6', titos(r).live === 6, JSON.stringify(titos(r)));
  r = live({ ahora: '2026-11-18T22:00:00Z', enlaces, facturas: [{ order_id: 'F1', product_id: 't', quantity: 7, unit_price: 20, invoice_date: '2026-11-17' }] });
  prueba('pidió 5, llegaron 7: 10', titos(r).live === 10, JSON.stringify(titos(r)));
}

grupo('la factura llega antes que el pedido (Wine Merchant, 2026-11-19)');
{
  // Axel, jueves 3 PM: el Nino decía "Nothing on the way" y "Out today"
  // con la entrega de Wine Merchant a las 4 PM. Su factura ya estaba en
  // MarginEdge antes de la hora de entrega: con factura, el pedido no
  // entraba en "viene" (que exigía no tenerla) ni en "llegó" (que exige
  // que haya pasado su hora). Desaparecía.
  const enlaces = [{ product_id: 't', item_name: "Tito's Vodka 1L" }];
  const fac = (q) => [{ order_id: 'F1', product_id: 't', quantity: q, unit_price: 20, invoice_date: '2026-11-16' }];
  let r = live({ ahora: '2026-11-16T20:00:00Z', enlaces, facturas: fac(5) });
  prueba('antes de su hora, con factura: sigue en camino, a su hora', titos(r).live === 3 && titos(r).viene.length === 1 &&
    titos(r).viene[0].n === 5 && titos(r).viene[0].cuando === '2026-11-17T12:00:00.000Z', JSON.stringify(titos(r).viene));
  r = live({ ahora: '2026-11-16T20:00:00Z', enlaces, facturas: fac(3) });
  prueba('…con lo que dice la factura (pidió 5, factura 3: vienen 3)', titos(r).viene.length === 1 && titos(r).viene[0].n === 3, JSON.stringify(titos(r).viene));
  r = live({ ahora: '2026-11-17T13:00:00Z', enlaces, facturas: fac(3) });
  prueba('pasada su hora, llegó lo de la factura: 6', titos(r).live === 6 && !titos(r).viene.length, JSON.stringify(titos(r)));
}

grupo('lo que no suma');
{
  const antes = Object.assign({}, ORD, { created_at: '2026-11-12T20:00:00Z', arrives_at: '2026-11-13T21:00:00Z' });
  let r = live({ ahora: '2026-11-18T22:00:00Z', ordenes: [antes] });
  prueba('un pedido que llegó antes del conteo (ya estaba en la estantería)', titos(r).live === 3);
  const sinHorario = Object.assign({}, ORD, { arrives_at: null });
  r = live({ ahora: '2026-11-18T22:00:00Z', ordenes: [sinHorario] });
  prueba('sin horario y sin factura: no suma (opción a)', titos(r).live === 3);
  r = live({ ahora: '2026-11-18T22:00:00Z', ordenes: [sinHorario], enlaces: [{ product_id: 't', item_name: "Tito's Vodka 1L" }],
    facturas: [{ order_id: 'F1', product_id: 't', quantity: 5, unit_price: 20, invoice_date: '2026-11-18' }] });
  prueba('sin horario, con su factura: suma lo facturado', titos(r).live === 8);
  const viejoSin = Object.assign({}, sinHorario, { created_at: '2026-11-10T20:00:00Z' });
  r = live({ ahora: '2026-11-18T22:00:00Z', ordenes: [viejoSin], enlaces: [{ product_id: 't', item_name: "Tito's Vodka 1L" }],
    facturas: [{ order_id: 'F1', product_id: 't', quantity: 5, unit_price: 20, invoice_date: '2026-11-11' }] });
  prueba('sin horario y colocado antes del conteo: no suma', titos(r).live === 3);
}

grupo('lo facturado sin pedido');
{
  const enlaces = [{ product_id: 'b', item_name: 'Baileys 1L' }];
  let r = live({ ahora: '2026-11-18T22:00:00Z', enlaces, facturas: [{ order_id: 'F9', product_id: 'b', quantity: 2, unit_price: 25, invoice_date: '2026-11-17' }] });
  prueba('suma si la factura es de después del día del conteo', r.f('Baileys 1L').live === 3 && r.f('Baileys 1L').movimiento);
  r = live({ ahora: '2026-11-18T22:00:00Z', enlaces, facturas: [{ order_id: 'F9', product_id: 'b', quantity: 2, unit_price: 25, invoice_date: '2026-11-15' }] });
  prueba('del mismo día del conteo, no (ya estaba al contar)', r.f('Baileys 1L').live === 1 && !r.f('Baileys 1L').movimiento);
}

grupo('pedidos de antes de guardar la llegada (Axel: "loop ya llegó, sólo falta su factura")');
{
  // El pedido de LOOP del domingo, sin arrives_at (se colocó antes de la
  // 033). LOOP tiene horario (martes 7 AM): la llegada se calcula al leer.
  const w2 = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only' }).window;
  w2.BarStockCycle = { startedAt: () => new Date(CONTEO) };
  w2.BarStockVendorDefaults = { getAllDefaults: async () => [
    { vendor: 'LOOP', delivery_day: 2, delivery_time: '07:00:00' },
    { vendor: 'SOUTHERN', delivery_day: null, delivery_time: null }] };
  const viejo = [
    { id: 'a', vendor: 'LOOP', po_number: 'CT-1', created_at: '2026-11-16T02:30:00Z', arrives_at: null },
    { id: 'b', vendor: 'SOUTHERN', po_number: 'CT-2', created_at: '2026-11-16T02:40:00Z', arrives_at: null },
    { id: 'c', vendor: 'LOOP', po_number: 'CT-3', created_at: '2026-09-01T15:00:00Z', arrives_at: null },
    { id: 'd', vendor: 'LOOP', po_number: 'CT-4', created_at: '2026-11-16T03:00:00Z', arrives_at: '2026-11-20T12:00:00Z' },
    // El Baileys de mitad de la semana pasada: llegó y se contó.
    { id: 'e', vendor: 'LOOP', po_number: 'CT-5', created_at: '2026-11-11T17:00:00Z', arrives_at: null }];
  w2.fetch = async (u) => {
    u = String(u);
    const r = (b) => ({ ok: true, status: 200, json: async () => b, text: async () => JSON.stringify(b) });
    if (/vendor_orders/.test(u)) return r(viejo.map(x => Object.assign({}, x)));
    if (/vendor_order_items/.test(u)) return r([{ vendor_order_id: 'a', item_name: "Tito's Vodka 1L", quantity: 5, unit_price: 20 }]);
    return r([]);
  };
  for (const f of ['src/vendor-delivery.js', 'src/order-receipts.js', 'src/live-stock.js']) w2.eval(leer(f));
  const d = await w2.BarStockOrderReceipts.leer({ url: 'https://sb.test', key: 'k', locId: 'loc' });
  const de = (id) => d.recortadas.find(o => o.id === id);
  prueba('LOOP sin llegada guardada: se calcula al leer (martes 7 AM)', de('a').arrives_at === '2026-11-17T12:00:00.000Z' && de('a').llegadaCalculada === true, de('a').arrives_at);
  prueba('un proveedor sin horario se queda sin llegada (opción a)', de('b').arrives_at === null);
  prueba('a un pedido de hace meses no se le aplica el horario de hoy', de('c').arrives_at === null);
  prueba('ni a uno de la semana pasada (colocado antes del conteo)', de('e').arrives_at === null, de('e').arrives_at);
  prueba('la llegada guardada no se toca', de('d').arrives_at === '2026-11-20T12:00:00Z' && !de('d').llegadaCalculada);
  const recibos = w2.BarStockOrderReceipts.recibosDe([], [], new Map());
  const repartido = w2.BarStockOrderReceipts.repartir({ recortadas: d.recortadas, lineas: d.lineas, recibos, inicioCiclo: CONTEO });
  const filas = w2.BarStockLive.calcular({ master: MASTER, ordenes: d.recortadas, repartido, recibos,
    conteo: CONTEO, diaConteo: DIA, ahora: T('2026-11-18T15:00:00Z'), vendido: [] });
  const t = filas.find(f => f.producto === "Tito's Vodka 1L");
  prueba('y el LIVE lo suma aunque falte la factura: 3 + 5 = 8', t.live === 8 && t.llego === 5, JSON.stringify(t));
  prueba('no escribe nada al calcularla', !/method:\s*'(POST|PATCH|PUT|DELETE)'/.test(leer('src/order-receipts.js').replace(/\/\/.*$/gm, '')));
}

grupo('el Baileys de la semana pasada (Axel: "me muestra un llegó de 7")');
{
  // Pedido de la semana pasada, con su factura de ANTES del conteo, y con
  // una llegada que cae después (calculada o guardada, da igual): llegó
  // antes de contar. Más el pedido de ahora, 3, sin factura.
  const enlaces = [{ product_id: 'b', item_name: 'Baileys 1L' }];
  const pasada = { id: 'p', vendor: 'LOOP', po_number: 'CT-0220', created_at: '2026-11-11T17:00:00Z', arrives_at: '2026-11-17T12:00:00Z' };
  const actual = { id: 'q', vendor: 'LOOP', po_number: 'CT-0230', created_at: '2026-11-16T02:30:00Z', arrives_at: '2026-11-17T12:00:00Z' };
  const lineas = [{ vendor_order_id: 'p', item_name: 'Baileys 1L', quantity: 4, unit_price: 25 },
    { vendor_order_id: 'q', item_name: 'Baileys 1L', quantity: 3, unit_price: 25 }];
  const facturas = [{ order_id: 'F1', product_id: 'b', quantity: 4, unit_price: 25, invoice_date: '2026-11-12' }];
  const r = live({ ahora: '2026-11-18T15:00:00Z', ordenes: [actual, pasada], lineas, enlaces, facturas, manuales: [['F1', 'p']] });
  const b = r.f('Baileys 1L');
  prueba('sólo suma el de ahora: llegó 3, no 7', b.llego === 3 && b.live === 4, JSON.stringify(b));
}

grupo('la marca "Live" y el reparto');
{
  const r = live({ ahora: '2026-11-16T15:00:00Z' });
  prueba('sin nada sumado ni restado, no hay movimiento', r.filas.every(f => !f.movimiento));
  const src = leer('src/live-stock.js').replace(/\/\/.*$/gm, '');
  prueba('cuánto llegó sale del reparto de Sent, no de una copia', /RC\(\)\.repartir\(/.test(src) && !/const suelo|r\.usado = true/.test(src));
  prueba('no escribe nada', !/method:\s*'(POST|PATCH|DELETE|PUT)'/.test(src) && !/onHand\s*=[^=]/.test(src));
  const html = leer('index.html');
  const p = f => html.indexOf('src/' + f + '?v=');
  prueba('carga después de lo que usa', p('live-stock.js') > p('order-receipts.js') && p('live-stock.js') > p('toast-usage.js') && p('order-receipts.js') > 0);
  prueba('el horario carga antes que el reparto, que lo usa', p('vendor-defaults-cloud.js') > 0 && p('vendor-defaults-cloud.js') < p('vendor-delivery.js') && p('vendor-delivery.js') < p('order-receipts.js'));
}

// ── El inicio del ciclo, esperado (Axel, 2026-11-22, en vídeo) ──────
//
// Al entrar o cambiar de locación, "On the shelf" enseñaba hasta tres
// cifras (≈645 botellas, luego ≈693). ahora() tomaba
// BarStockCycle.startedAt() sin esperar a que se leyera: si el LIVE se
// pedía antes, el reparto de facturas corría con inicio 0 (otro
// reparto, otro "llegó"), y al volver a calcular con el ciclo ya leído
// salía otro número.
grupo('el LIVE espera al inicio del ciclo');
{
  const w2 = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only' }).window;
  w2.eval(leer('src/order-receipts.js'));
  w2.eval(leer('src/live-stock.js'));
  const INI = T('2026-11-16T02:00:00Z');
  let inicio = null, leido = false;
  w2.BarStockCycle = {
    startedAt: () => leido ? new Date(INI) : null,
    isLoaded: () => leido,
    load: () => new Promise(r => setTimeout(() => { leido = true; r(new Date(INI)); }, 20))
  };
  w2.BarStockToastUsage = { desdeElConteo: async () => ({ estado: 'listo', conteo: CONTEO, desde: DIA, dias: [], productos: [] }),
    diaDeNegocio: () => DIA, fraccionDia: () => null };
  w2.BarStockInventoryCloud = { fetchLocationId: async () => 'loc' };
  w2.BARSTOCK_CONFIG = {};
  const R2 = w2.BarStockOrderReceipts;
  R2.leer = async () => ({ manuales: [], facturas: [], enlaces: [], recortadas: [], lineas: [] });
  const rep = R2.repartir;
  R2.repartir = (o) => { inicio = o.inicioCiclo; return rep(o); };
  w2.state = { master: MASTER };
  const r = await w2.BarStockLive.ahora();
  prueba('pedido antes de leer el ciclo, reparte con el inicio de verdad (no con 0)', r.estado === 'listo' && inicio === INI,
    'inicioCiclo ' + inicio + ' vs ' + INI);
}

grupo('el LIVE no compara nombres uno por uno (2026-12-09)');
{
  // Cada línea buscaba su producto recorriendo el maestro y normalizando
  // los dos nombres otra vez: 250 productos × cada línea y cada venta, en
  // cada aviso de tiempo real (120–370 ms medidos con el procesador
  // frenado 4×). Ahora el maestro se indexa una vez. El resultado tiene
  // que ser IDÉNTICO al de antes.
  const master = [];
  for (let i = 0; i < 250; i++) master.push({ item: 'Producto Nº ' + i + " d'Été", onHand: i % 5 });
  // Dos filas del maestro que "son el mismo nombre": gana la primera.
  master.push({ item: 'Baileys Irish Cream', onHand: 4 }, { item: "Bailey's  Irish Cream", onHand: 9 });
  const vendido = [];
  for (let i = 0; i < 250; i += 2) vendido.push({ producto: 'PRODUCTO N° ' + i + ' D’ETE', botellas: 1 });   // otra caja, otro apóstrofe, sin acento
  vendido.push({ producto: 'baileys irish cream', botellas: 2 }, { producto: 'No Está En El Inventario', botellas: 1 });
  let llamadas = 0;
  const mismo = RC.mismoNombre, nrm = RC.norm;
  RC.mismoNombre = (a, b) => { llamadas++; return mismo(a, b); };
  RC.norm = (x) => { llamadas++; return nrm(x); };
  const filas = L.calcular({ master, ordenes: [], repartido: new Map(), recibos: [], conteo: CONTEO, diaConteo: DIA, ahora: T('2026-11-18T12:00:00Z'), vendido });
  RC.mismoNombre = mismo; RC.norm = nrm;
  const de = (p) => filas.find(x => x.producto === p);
  prueba('un nombre escrito de otra forma cae en SU producto', de("Producto Nº 4 d'Été") && de("Producto Nº 4 d'Été").vendido === 1 && de("Producto Nº 4 d'Été").live === 3, JSON.stringify(de("Producto Nº 4 d'Été")));
  prueba('el que no vendió, lo contado', de("Producto Nº 3 d'Été").live === 3 && de("Producto Nº 3 d'Été").vendido === 0);
  prueba('una fila por producto del maestro, más lo que no está en él', filas.length === 252 && filas.filter(f => !f.enInventario).length === 1, String(filas.length));
  prueba('dos del maestro que son "el mismo" son UNA fila, la del primero (como antes)',
    de('Baileys Irish Cream').vendido === 2 && de('Baileys Irish Cream').contado === 4 && !de("Bailey's  Irish Cream"));
  prueba('lo que no está en el inventario, con su nombre y sin contado',
    de('No Está En El Inventario') && de('No Está En El Inventario').enInventario === false && de('No Está En El Inventario').contado === 0);
  prueba('sin recorrer el maestro por cada nombre', llamadas < 2 * (master.length + vendido.length), llamadas + ' comparaciones');

  // La normalización recordada da lo mismo que sin recordar.
  const w3 = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only' }).window;
  w3.eval(leer('src/marginedge-match.js'));
  const N = w3.BarStockMarginEdgeMatch._norm;
  const casos = ["Bailey's Irish Cream", 'Bailey’s  Irish-Cream', 'Señor Río, Añejo', '', null, undefined, 42, '  x  '];
  const esperado = ['BAILEYS IRISH CREAM', 'BAILEYS IRISH CREAM', 'SENOR RIO ANEJO', '', '', '', '42', 'X'];
  prueba('norm: igual la primera vez y las siguientes', casos.every((c, i) => N(c) === esperado[i] && N(c) === esperado[i]),
    JSON.stringify(casos.map(N)));
  let n = 0; const orig = w3.String.prototype.normalize;
  w3.String.prototype.normalize = function () { n++; return orig.apply(this, arguments); };
  for (let i = 0; i < 50; i++) N('Tito’s Handmade Vodka');
  w3.String.prototype.normalize = orig;
  prueba('norm: un nombre repetido se calcula una vez', n <= 1, n + ' veces');
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
})();
