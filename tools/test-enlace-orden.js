#!/usr/bin/env node
/*
 * ── Enlazar una factura con su orden, a mano ────────────────────────
 *
 * Las órdenes y las facturas casan solas por PRODUCTO dentro del
 * ciclo. Funciona casi siempre, y eso no se toca.
 *
 * Casi: en Crown se pide en el portal de LOOP, se va a la tienda, y la
 * factura llega a nombre de Fine Wine & Good Spirits. Son el mismo
 * pedido y la app no tiene cómo saberlo — la orden decía "waiting" con
 * la factura delante.
 *
 * Él lo pidió así hace días —"una opción de linkear un invoice con una
 * orden, para no alterar cómo hacen match ahora"— y lo dejé para
 * después. Van dos veces que le muerde.
 *
 * Lo que se protege:
 *
 *   1. Un enlace a mano GANA sobre todas las reglas: ni el suelo de
 *      fecha ni otra orden más nueva se lo pueden quitar.
 *   2. Reservado no es de nadie más. Sin esto el enlace serviría de
 *      poco: la orden más nueva pasa primero y se lo lleva.
 *   3. Lo que NO está enlazado sigue casando exactamente igual.
 *   4. Sin la tabla —su SQL se corre a mano— nada se rompe.
 *
 *   node tools/test-enlace-orden.js
 */

const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');

try { require.resolve('jsdom'); }
catch (e) {
  console.error('\nFalta jsdom. Una vez:\n\n  npm install\n\nY despues:  npm test\n');
  process.exit(2);
}
const { JSDOM } = require('jsdom');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

const CICLO = '2026-10-26T04:00:00.000Z';

// Dos órdenes de LOOP en la misma semana, la pequeña más nueva.
const ORDENES = [
  { id: 7, app_order_id: 'a7', vendor: 'LOOP', po_number: 'CT-0207',
    created_at: '2026-10-26T18:00:00.000Z', subtotal: 47.97, status: 'sent' },
  { id: 4, app_order_id: 'a4', vendor: 'LOOP', po_number: 'CT-0204',
    created_at: '2026-10-26T15:00:00.000Z', subtotal: 1981.49, status: 'sent' }
];
const LINEAS = [
  { vendor_order_id: 7, item_name: 'Tito’s Vodka', quantity: 1, unit_price: 47.97 },
  { vendor_order_id: 4, item_name: 'Tito’s Vodka', quantity: 6, unit_price: 29.99 }
];
// La factura es de Fine Wine, no de LOOP, y es del 25 — ANTES del
// ciclo: los dos motivos por los que el automático la deja fuera.
const FACTURAS = [
  { order_id: 'F-1', product_id: 'p1', quantity: 6, unit_price: 27.5,
    invoice_date: '2026-10-25', invoice_number: '189652844',
    vendor_name: 'FINE WINE & GOOD SPIRITS' }
];
const ENLACES = [{ product_id: 'p1', item_name: 'Tito’s Vodka' }];

// o: { link: 'F-1'->4, sinTabla }
function entorno(o) {
  o = o || {};
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/' });
  const w = dom.window;
  global.window = w; global.document = w.document;
  w.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://db.test', SUPABASE_KEY: 'k' };
  w.state = { master: [], orderHistory: [] };
  w.normalizeName = (s) => String(s || '').trim().toLowerCase()
    .replace(/[‘’']/g, '');
  w.scrollTo = () => {};
  w.BarStockToast = { show() {} };
  w.BarStockParIntelligence = { fetchLocationId: async () => 'loc-1' };
  w.BarStockCycle = { startedAt: () => new Date(CICLO), load: async () => {} };
  w.BarStockMobile = { register() {}, ir() {}, refrescarBadges() {},
    cabecera: () => '', alVolver: () => {} };

  global.fetch = w.fetch = async (url) => {
    const u = String(url);
    const ok = (filas) => ({ ok: true, headers: { get: () => '0-0/' + filas.length },
      json: async () => filas });
    if (/invoice_order_links/.test(u)) {
      if (o.sinTabla) return { ok: false, json: async () => ({ message: 'relation does not exist' }) };
      return ok(o.link ? [{ order_id: 'F-1', vendor_order_id: o.link }] : []);
    }
    if (/vendor_orders/.test(u)) return ok(ORDENES);
    if (/vendor_order_items/.test(u)) return ok(LINEAS);
    if (/marginedge_invoice_lines/.test(u)) return ok(FACTURAS);
    if (/marginedge_links/.test(u)) return ok(ENLACES);
    return ok([]);
  };

  new Function(fs.readFileSync(path.join(RAIZ, 'src/order-receipts.js'), 'utf8'))();
  new Function(fs.readFileSync(path.join(RAIZ, 'src/mobile-history.js'), 'utf8'))();
  return w;
}

// Devuelve { 'CT-0207': 'waiting' | 'all in' | ... } leido del DOM,
// que es lo que de verdad ve él en la tarjeta.
async function estados(o) {
  const w = entorno(o);
  const host = w.document.createElement('div');
  host.className = 'm-screen on'; host.dataset.screen = 'history';
  w.document.body.appendChild(host);
  await w.BarStockMobileHistory.montar(host);

  const m = {};
  for (const c of host.querySelectorAll('.m-hcard')) {
    const po = (c.querySelector('.m-hcard-m') || {}).textContent || '';
    const et = c.querySelector('[class*="m-hs-"]');
    const k = (po.match(/CT-\d+/) || [po])[0];
    // Desde el 2026-12-19 el estado en el teléfono va en la franja de
    // abajo (lámina B): gris mientras espera, verde si cuadra.
    const fr = c.querySelector('.m-hfr');
    m[k] = fr
      ? (fr.classList.contains('m-hfr-espera') ? 'waiting'
        : fr.classList.contains('m-hfr-bien') ? 'all in'
        : fr.classList.contains('m-hfr-viene') ? 'coming'
        : fr.textContent.trim())
      : et ? et.textContent.trim() : '';
  }
  return m;
}

(async () => {

grupo('sin enlace, la factura de Fine Wine no cuenta para nadie');
{
  // Es de otro proveedor Y de antes del ciclo. El automático la deja
  // fuera, que es exactamente lo que él veía.
  const e = await estados();
  prueba('la grande dice waiting', e['CT-0204'] === 'waiting', JSON.stringify(e));
  prueba('y la pequeña también', e['CT-0207'] === 'waiting', JSON.stringify(e));
}

grupo('enlazada a mano, la grande la cuenta');
{
  const e = await estados({ link: 4 });
  prueba('CT-0204 ya no está esperando', e['CT-0204'] !== 'waiting', JSON.stringify(e));
  // Seis pedidas, seis llegadas.
  prueba('y cuadra', e['CT-0204'] === 'all in', JSON.stringify(e));
}

grupo('reservado es de esa orden y de nadie más');
{
  // CT-0207 es MÁS NUEVA y pasa primero. Sin la reserva se llevaría el
  // recibo y la grande seguiría esperando — el enlace no serviría.
  const e = await estados({ link: 4 });
  prueba('la más nueva no se lo lleva', e['CT-0207'] === 'waiting', JSON.stringify(e));
}

grupo('y al revés, enlazada a la pequeña');
{
  const e = await estados({ link: 7 });
  prueba('CT-0207 la cuenta', e['CT-0207'] !== 'waiting', JSON.stringify(e));
  prueba('y la grande se queda esperando', e['CT-0204'] === 'waiting', JSON.stringify(e));
}

grupo('Unlink: la factura no es de ninguna orden, y se queda así (Axel, 2026-12-16)');
{
  // Un recibo de tienda de un producto que pidieron las dos órdenes,
  // DENTRO del ciclo: por producto se lo llevaría la más nueva. Con
  // Unlink (SIN_ORDEN) ninguna lo reclama y queda suelto.
  const w = entorno();
  const RC = w.BarStockOrderReceipts;
  prueba('order-receipts dice cuál es la orden "ninguna"', RC.SIN_ORDEN === 'none', String(RC.SIN_ORDEN));
  const fact = [Object.assign({}, FACTURAS[0], { invoice_date: '2026-10-27' })];
  const rep = (dueno) => {
    const recibos = RC.recibosDe(fact, ENLACES, dueno);
    const r = RC.repartir({ recortadas: ORDENES, lineas: LINEAS, recibos, inicioCiclo: Date.parse(CICLO) });
    const rec = (id) => ((r.get(String(id)) || [])[0] || {}).recibido || 0;
    return { a7: rec(7), a4: rec(4), suelto: recibos.filter(x => !x.usado).length };
  };
  const sin = rep(new Map());
  prueba('sin nada, la más nueva se la queda (lo que pasó con CT-0244)', sin.a7 > 0, JSON.stringify(sin));
  const un = rep(new Map([['F-1', RC.SIN_ORDEN]]));
  prueba('con Unlink, ninguna la reclama', un.a7 === 0 && un.a4 === 0, JSON.stringify(un));
  prueba('y queda suelta (cuenta como lo comprado sin pedido)', un.suelto === 1, JSON.stringify(un));
  const src = fs.readFileSync(path.join(RAIZ, 'src/mobile-invoices.js'), 'utf8');
  prueba('Unlink guarda "ninguna", no borra la fila (borrarla la devolvía al reparto)',
    /guardarEnlaceOrden\(_abierta, SIN_ORDEN\)/.test(src) && !/method: 'DELETE'[^\n]*\n[^\n]*porFactura\.delete/.test(src) && !/quitarEnlaceOrden/.test(src));
  prueba('y se ofrece también sin enlace (la que pegó el reparto)', /id="miOrdNone"/.test(src));
}

grupo('sin la tabla no se rompe nada');
{
  const e = await estados({ sinTabla: true });
  prueba('las dos siguen contestando', !!e['CT-0204'] && !!e['CT-0207'], JSON.stringify(e));
  prueba('con el automático de siempre', e['CT-0204'] === 'waiting', JSON.stringify(e));
}

grupo('el enlace gana sobre el suelo de fecha, no lo borra');
{
  // El reparto vive en order-receipts.js (lo comparten Sent y el LIVE).
  const src = fs.readFileSync(path.join(RAIZ, 'src/order-receipts.js'), 'utf8');
  // La forma importa: si el suelo se comprueba IGUAL para los
  // reservados, el enlace no sirve para una factura anterior al
  // ciclo — que es justo el caso.
  prueba('reservado salta el suelo',
    /if \(r\.reservado\) \{[\s\S]{0,200}\} else if \(r\.fecha && r\.fecha < suelo\)/.test(src));
  prueba('y un reservado ajeno se descarta',
    /r\.reservado !== String\(o\.id\)/.test(src));
  // Lo que NO puede pasar: que se haya tocado el criterio de los que
  // no llevan enlace.
  prueba('sin enlace, el criterio de siempre',
    /continue;\s*\/\/ sin enlace, el criterio de siempre/.test(src));
}

grupo('y reenlazar una factura funciona');
{
  // El upsert resolvia contra la LLAVE PRIMARIA, que aqui es `id`, el
  // autonumerico, y nunca choca. La restriccion de verdad es
  // `unique (location_id, order_id)` de la migracion 022.
  //
  // El primer enlace entraba; el segundo —reenlazar, que es justo para
  // lo que existe esta pantalla— chocaba con el unique y devolvia 409.
  const src = fs.readFileSync(path.join(RAIZ, 'src/mobile-invoices.js'), 'utf8');
  const g = src.match(/async function guardarEnlaceOrden[\s\S]*?\n  \}/);
  prueba('guardarEnlaceOrden existe', !!g);
  // Desde el 2026-12-18 la escritura vive en invoice-order-auto.guardarAMano,
  // la misma de "Add invoices" de Sent (varias facturas a una orden): un
  // solo sitio que escribe enlaces a mano. Lo de abajo se comprueba allí.
  prueba('y escribe con el de invoice-order-auto', !!g && /A\.guardarAMano\(/.test(g[0]));
  const rc = fs.readFileSync(path.join(RAIZ, 'src/invoice-order-auto.js'), 'utf8');
  const g2 = rc.match(/async function guardarAMano[\s\S]*?\n  \}/);
  prueba('guardarAMano existe', !!g2);
  const cuerpo = g2 ? g2[0] : '';
  prueba('el upsert dice contra que resuelve',
    /on_conflict=location_id,order_id/.test(cuerpo), cuerpo.slice(0, 120));
  // Y que sean las columnas del unique de la 022, no otras.
  const sql = fs.readFileSync(
    path.join(RAIZ, 'database/migrations/022_invoice_order_links.sql'), 'utf8');
  prueba('y son las del unique de la migracion',
    /unique \(location_id, order_id\)/.test(sql));

  // El id de la orden NO se convierte a numero. vendor_orders.id no es
  // numerico, asi que Number() daba NaN, JSON.stringify lo manda como
  // null, y Postgres se quejaba de un campo vacio: un error de tipo
  // disfrazado de dato que falta.
  prueba('el id de la orden va como texto',
    /vendor_order_id: String\(p\.orden\)/.test(cuerpo), cuerpo.slice(-200));
  prueba('y no convertido a numero', !/Number\(p\.orden\)/.test(cuerpo));

  const m24 = path.join(RAIZ, 'database/migrations/024_invoice_order_links_id_texto.sql');
  prueba('con su migracion', fs.existsSync(m24));
  prueba('que cambia la columna a texto',
    fs.existsSync(m24) &&
    /alter column vendor_order_id type text/.test(fs.readFileSync(m24, 'utf8')));
}

grupo('el error dice lo que paso, no lo que uno supone');
{
  const src = fs.readFileSync(path.join(RAIZ, 'src/mobile-invoices.js'), 'utf8');
  // Decia "falta la tabla, corre la 022" ante CUALQUIER error que
  // mencionara la tabla, y PostgREST la menciona en todos. La
  // migracion estaba corrida y el mensaje mandaba a correrla otra vez.
  prueba('ya no se adivina por el nombre de la tabla',
    !/\/invoice_order_links\/\.test\(String\(e/.test(src));
  prueba('se mira el estado de la respuesta',
    /e\.status = res\.status/.test(fs.readFileSync(path.join(RAIZ, 'src/invoice-order-auto.js'), 'utf8')));
  prueba('y solo se culpa a la migracion si falta la relacion',
    /e\.status === 404 \|\| \/42P01\|does not exist\/i\.test\(txt\)/.test(src));

  // Desenlazar fallaba en silencio: el boton volvia, el enlace seguia.
  const off = src.match(/if \(off\) off\.onclick[\s\S]*?\n    \};/);
  prueba('desenlazar avisa si falla',
    !!off && /Could not unlink/.test(off[0]));
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') +
            '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);

})();
