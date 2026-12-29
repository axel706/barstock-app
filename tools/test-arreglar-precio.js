#!/usr/bin/env node
/*
 * ── Un precio de factura que está mal se arregla UNA vez ─────────────
 *
 * Axel, 2026-12-28: "me estás dando la opción de ignorarlo pero eso no lo
 * arregla ni hace que desaparezca, ahí va a estar por siempre y lo voy a
 * tener que desmarcar cada que actualice precios". Lámina "Arreglar un
 * precio una sola vez", opción 1.
 *
 * Con las líneas de verdad de Crown y Will's & Bill's, contra una base de
 * mentira que guarda lo que se le escribe:
 *   1. Los buenos se separan de los que no cuadran, y la app dice qué pasó.
 *   2. Cada respuesta se guarda una vez y ese precio no vuelve, ni con la
 *      factura siguiente ni en otro dispositivo.
 *   3. "Esta vez" no se convierte en "siempre": Mr Boston a $5.99 sigue
 *      siendo una botella.
 *   4. Las botellas que llegaron también se corrigen (LIVE y Sent).
 *   5. "The invoice is wrong" calla ESA factura; la siguiente con el mismo
 *      precio se pregunta, porque puede ser un aumento.
 *   6. Undo quita sólo lo dicho en ese momento.
 *   7. Sin la tabla (069), la lista es la de antes: todo en un botón.
 *   8. Si lo guardado no se puede leer, no se propone ningún precio.
 *
 *   node tools/test-arreglar-precio.js
 */
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
const fuente = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + JSON.stringify(d) : '')); }
}
const grupo = t => console.log('\n' + t);

const BOS = 'Mr Boston English Market Gin', REP = 'Casamigos Tequila Reposado', BLA = 'Casamigos Tequila Blanco', TOM = 'Tomatin 12';
const ENLACES = [
  { product_id: 'boston', item_name: BOS }, { product_id: '112331372', item_name: REP },
  { product_id: 'state', item_name: 'Stateside Urban Craft Vodka' }, { product_id: 'amare', item_name: 'Disaronno' },
  { product_id: 'caja', item_name: TOM }
];
const INV = { [BOS]: 5.99, [REP]: 54.99, [BLA]: 47.99, 'Stateside Urban Craft Vodka': 17.99, Disaronno: 38.99, [TOM]: 10 };
let num = 0;
const L = (o) => Object.assign({ line_no: ++num, quantity: 1, invoice_number: 'n' + o.order_id, vendor_name: 'PLCB' }, o);
const boston = (o) => L(Object.assign({ product_id: 'boston', packaging_id: '594259', vendor_item_name: 'Mr Boston English Market Gin 80 Proof' }, o));
const FACTURAS = () => [
  boston({ order_id: '100', invoice_date: '2026-10-06', quantity: 6, unit_price: 5.99 }),
  boston({ order_id: '2698185', invoice_date: '2026-11-03', quantity: 1, unit_price: 23.96 }),
  L({ order_id: '190335494', product_id: 'state', packaging_id: 's', vendor_item_name: 'Stateside Vodka', invoice_date: '2026-12-07', unit_price: 19.99 }),
  L({ order_id: '2749229', product_id: '112331372', packaging_id: 'rep', vendor_item_name: 'Casamigos Reposado', invoice_date: '2026-12-10', unit_price: 54.99 }),
  L({ order_id: '190458221', product_id: '112331372', packaging_id: 'bla', vendor_item_name: 'Casamigos Tequila Blanco', invoice_date: '2026-12-18', quantity: 2, unit_price: 42.99 }),
  L({ order_id: '190335494', product_id: 'amare', packaging_id: 'a', vendor_item_name: 'Di Amore Amaretto', invoice_date: '2026-12-07', unit_price: 9.49 })
];

// Un dispositivo: su app recién abierta, contra la base `db`.
function app(db, o) {
  o = o || {};
  const w = { console, BARSTOCK_CONFIG: { SUPABASE_URL: 'https://db.test', SUPABASE_KEY: 'k', LOCATION_NAME: 'Crown' },
    BarStockParIntelligence: { fetchLocationId: async () => 'loc' }, avisos: [],
    BarStockEvents: { emit: (e) => w.avisos.push(e), on() {} } };
  w.window = w;
  w.state = { get master() { return Object.entries(db.inv).map(([item, value]) => ({ item, value })); } };
  global.state = w.state;
  global.document = { getElementById: () => null };
  const R = (cuerpo, status) => ({ ok: !status, status: status || 200, text: async () => (typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo)), json: async () => cuerpo });
  const val = (u, k) => { const m = new RegExp('[?&]' + k + '=eq\\.([^&]*)').exec(u); return m ? decodeURIComponent(m[1]) : null; };
  global.fetch = async (u, op) => {
    const met = (op && op.method) || 'GET', t = /rest\/v1\/([a-z_]+)/.exec(u)[1];
    db.pedidas.push(met + ' ' + u);
    if (met === 'GET' && /offset=[1-9]/.test(u)) return R([]);
    if (t === 'invoice_fixes') {
      if (db.sinTabla) return R('{"code":"PGRST205","message":"Could not find the table \'public.invoice_fixes\' in the schema cache"}', 404);
      if (db.caida) return R('upstream timeout', 504);
      const igual = (f, g) => ['product_id', 'packaging_id', 'order_id'].every(k => String(f[k] || '') === String(g[k] || ''));
      if (met === 'GET') return R(db.fixes.map(f => Object.assign({}, f)));
      if (met === 'POST') {
        for (const n of JSON.parse(op.body)) {
          const y = db.fixes.find(f => igual(f, n));
          if (y) Object.assign(y, n); else db.fixes.push(Object.assign({ bottles: null, item_name: null, keep_price: false }, n));
        }
        return R([]);
      }
      if (met === 'DELETE') { const g = { product_id: val(u, 'product_id'), packaging_id: val(u, 'packaging_id'), order_id: val(u, 'order_id') }; db.fixes = db.fixes.filter(f => !igual(f, g)); return R([]); }
      if (met === 'PATCH') { db.fixes.filter(f => String(f.product_id) === val(u, 'product_id') && f.item_name !== null).forEach(f => Object.assign(f, JSON.parse(op.body))); return R([]); }
    }
    if (t === 'inventory_items' && met === 'PATCH') { db.inv[val(u, 'item_name')] = JSON.parse(op.body).value; return R([]); }
    if (t === 'marginedge_invoice_lines') return R(db.lineas.map(l => Object.assign({}, l)));
    if (t === 'marginedge_links') return R(ENLACES);
    if (t === 'invoice_line_links') { if (met === 'DELETE') db.porLinea = []; else if (met === 'POST') db.porLinea = JSON.parse(op.body); return R(db.porLinea || []); }
    if (t === 'invoice_order_links') return R(db.ligas || []);
    if (t === 'vendor_order_items') return R(db.pedidos || []);
    return R([]);
  };
  for (const f of ['invoice-line-links', 'price-fix', 'order-receipts', 'marginedge-purchases']) new Function('window', fuente('src/' + f + '.js'))(w);
  const PF = w.BarStockPriceFix, P = w.BarStockMarginEdgePurchases;
  const lista = async (op) => { const r = await P.calcularPrecios(op); return Object.assign({ r, de: (i) => r.cambios.find(c => c.item === i) }, PF.separar(r.cambios)); };
  return { w, PF, P, lista };
}
const base = (o) => Object.assign({ inv: Object.assign({}, INV), lineas: FACTURAS(), fixes: [], pedidas: [],
  ligas: [{ order_id: '2698185', vendor_order_id: 'o-209' }], pedidos: [{ vendor_order_id: 'o-209', item_name: BOS, quantity: 4 }] }, o || {});
const items = (cs) => cs.map(c => c.item).sort();

(async () => {
  grupo('la lista: los buenos por un lado, los que no cuadran por otro');
  {
    const { lista } = app(base());
    const x = await lista();
    prueba('el botón lleva sólo el que está bien', items(x.buenos).join() === 'Stateside Urban Craft Vodka', items(x.buenos));
    prueba('y aparte, los tres que hay que arreglar', items(x.malos).join() === [REP, 'Disaronno', BOS].sort().join(), items(x.malos));
    const b = x.de(BOS), c = x.de(REP), d = x.de('Disaronno');
    prueba('Mr Boston: con lo que pidió la orden', b.pista === 'You ordered 4 and the invoice says 1. Four at $5.99 is $23.96.' && b.si === 'Yes, 4 bottles', b.pista + ' / ' + b.si);
    prueba('…y propone que valga sólo para esa factura', b.propuesta.tipo === 'varias' && b.propuesta.n === 4 && b.propuesta.siempre === false, b.propuesta);
    prueba('Casamigos: el nombre es el del Blanco, aunque el precio no asuste', c.pista === 'The invoice says ' + BLA + '.' && c.si === 'Yes, it’s Blanco' && c.propuesta.item === BLA, c);
    prueba('Di Amore por Disaronno: dice el nombre, aunque no esté en su inventario', d.malo && d.pista === 'The invoice says Di Amore Amaretto.' && d.si === 'Not Disaronno', d.pista + ' / ' + d.si);
  }

  grupo('sin orden enlazada');
  {
    const x = await app(base({ ligas: [] })).lista();
    prueba('lo dicen las otras facturas del mismo empaque, y sigue siendo sólo esta vez', x.de(BOS).propuesta.n === 4 && !x.de(BOS).propuesta.siempre && /^Other invoices/.test(x.de(BOS).pista), x.de(BOS).pista);
    const y = await app(base({ ligas: [{ order_id: '2698185', vendor_order_id: 'none' }] })).lista();
    prueba('una factura con Unlink no se busca como orden', y.de(BOS).malo && !/ordered/.test(y.de(BOS).pista));
    const una = base({ lineas: [L({ order_id: '7', product_id: 'caja', packaging_id: 'c8', vendor_item_name: 'Tomatin 12', invoice_date: '2026-12-20', unit_price: 80 })] });
    const z = await app(una).lista();
    prueba('una caja de 8 que nunca se vio: propone "always"', z.de(TOM).propuesta && z.de(TOM).propuesta.n === 8 && z.de(TOM).propuesta.siempre && z.de(TOM).si === 'Yes, a case of 8', z.de(TOM));
  }

  grupo('Mr Boston: "Yes, 4 bottles"');
  {
    const db = base(), a = app(db);
    const c = (await a.lista()).de(BOS);
    const h = await a.PF.resolver(c, c.propuesta);
    prueba('se guarda una fila, de esa factura', db.fixes.length === 1 && db.fixes[0].order_id === '2698185' && db.fixes[0].bottles === 4, db.fixes);
    prueba('no tocó ningún precio', JSON.stringify(db.inv) === JSON.stringify(INV));
    prueba('dice lo que hizo', h.texto === '4 bottles at $5.99 on this invoice', h.texto);
    prueba('y avisa: lo que llegó cambió', a.w.avisos.includes('invoicesUpdated'));
    const x = await a.lista({ guardadas: true });
    prueba('ya no está en la lista', !x.de(BOS));
    const otro = app(db), y = await otro.lista();
    prueba('ni en otro dispositivo', !y.de(BOS));
    const rec = otro.w.BarStockOrderReceipts.recibosDe(db.lineas.map(l => otro.w.BarStockInvoiceLineLinks.marcar([Object.assign({}, l)], (() => { const m = new Map(); m.arreglos = { de: new Map(db.fixes.map(f => [otro.w.BarStockInvoiceLineLinks.claveArreglo(f.product_id, f.packaging_id, f.order_id), f])) }; return m; })())[0]), ENLACES, null, otro.w.state.master);
    prueba('llegaron 4, no 1 (LIVE y Sent leen esto)', rec[1].qty === 4 && rec[1].precio === 5.99, rec[1]);
    prueba('y las 6 de octubre siguen siendo 6 a $5.99', rec[0].qty === 6 && rec[0].precio === 5.99, rec[0]);
    db.lineas.push(boston({ order_id: '300', invoice_date: '2026-12-22', quantity: 6, unit_price: 6.49 }));
    const z = (await app(db).lista()).de(BOS);
    prueba('la factura siguiente a $6.49 es un cambio normal, no $1.62', z && z.precio === 6.49 && !z.malo, z);
    await h.deshacer();
    prueba('Undo la deja como estaba', db.fixes.length === 0 && a.PF.hechos().length === 0);
  }

  grupo('Casamigos: "Yes, it’s Blanco"');
  {
    const db = base(), a = app(db);
    const c = (await a.lista()).de(REP);
    await a.PF.resolver(c, c.propuesta);
    const x = await a.lista({ guardadas: true });
    prueba('el Reposado sale de la lista', !x.de(REP));
    prueba('y el precio es del Blanco, listo para actualizar', x.de(BLA) && x.de(BLA).precio === 42.99 && !x.de(BLA).malo, x.de(BLA));
    db.lineas.push(L({ order_id: '500', product_id: '112331372', packaging_id: 'bla', vendor_item_name: 'Casamigos Tequila Blanco', invoice_date: '2026-12-27', unit_price: 43.99 }),
      L({ order_id: '501', product_id: '112331372', packaging_id: 'rep', vendor_item_name: 'Casamigos Reposado', invoice_date: '2026-12-27', unit_price: 56.99 }));
    const y = await app(db).lista();
    prueba('la factura siguiente ya no pregunta: cada nombre a su botella', y.de(BLA).precio === 43.99 && y.de(REP).precio === 56.99 && !y.de(BLA).malo && !y.de(REP).malo, items(y.malos));
    await a.w.BarStockInvoiceLineLinks.soltarBotella({ url: 'https://db.test', key: 'k', locId: 'loc', productId: '112331372' });
    prueba('elegir a mano la botella del producto manda sobre esto', db.fixes[0].item_name === null, db.fixes);
  }

  grupo('una caja: "Always"');
  {
    const caja = (o) => L(Object.assign({ product_id: 'caja', packaging_id: 'c8', vendor_item_name: 'Tomatin 12' }, o));
    const db = base({ lineas: [caja({ order_id: '7', invoice_date: '2026-12-20', quantity: 2, unit_price: 80 })] }), a = app(db);
    const c = (await a.lista()).de(TOM);
    await a.PF.resolver(c, c.propuesta);
    prueba('vale para todas las de ese empaque', db.fixes[0].order_id === '' && db.fixes[0].bottles === 8, db.fixes);
    db.lineas.push(caja({ order_id: '8', invoice_date: '2026-12-27', unit_price: 96 }));
    const x = (await app(db).lista()).de(TOM);
    prueba('la caja sube a $96: $12.00 la botella, sin preguntar', x && x.precio === 12 && !x.malo && x.caja === 8, x);
    db.lineas.push(caja({ order_id: '9', invoice_date: '2026-12-28', packaging_id: 'suelta', unit_price: 11 }));
    const y = (await app(db).lista()).de(TOM);
    prueba('el mismo producto por botella no se divide', y && y.precio === 11 && !y.caja, y);
  }

  grupo('"The invoice is wrong"');
  {
    const db = base(), a = app(db);
    const c = (await a.lista()).de('Disaronno');
    await a.PF.resolver(c, { tipo: 'mala' });
    prueba('su precio se queda y esa factura no vuelve', db.inv.Disaronno === 38.99 && !(await app(db).lista()).de('Disaronno'));
    db.lineas.push(L({ order_id: '600', product_id: 'amare', packaging_id: 'a', vendor_item_name: 'Di Amore Amaretto', invoice_date: '2026-12-26', unit_price: 9.49 }));
    prueba('la siguiente con el mismo precio sí pregunta', ((await app(db).lista()).de('Disaronno') || {}).malo === true);
    const v = base({ lineas: [L({ order_id: '1', product_id: 'amare', packaging_id: 'a', vendor_item_name: 'Disaronno', invoice_date: '2026-09-01', unit_price: 35.99 }),
      L({ order_id: '2', product_id: 'amare', packaging_id: 'a', vendor_item_name: 'Disaronno', invoice_date: '2026-12-01', unit_price: 3.9 })] }), b = app(v);
    await b.PF.resolver((await b.lista()).de('Disaronno'), { tipo: 'mala' });
    prueba('y no propone en su lugar el de una factura vieja', !(await app(v).lista()).de('Disaronno'));
  }

  grupo('"It’s another bottle", y no la tiene');
  {
    const db = base(), a = app(db);
    const c0 = (await a.lista()).de('Disaronno');
    const h0 = await a.PF.resolver(c0, c0.propuesta);
    db.lineas.push(L({ order_id: '601', product_id: 'amare', packaging_id: 'a', vendor_item_name: 'Di Amore Amaretto', invoice_date: '2026-12-27', unit_price: 12.49 }));
    prueba('un toque basta, y dice lo que hizo', db.fixes.length === 1 && db.fixes[0].item_name === '' && db.fixes[0].order_id === '' && h0.texto === 'Not one of your bottles from now on', db.fixes);
    const x = app(db), LL = x.w.BarStockInvoiceLineLinks, m = await LL.leer({ url: 'https://db.test', key: 'k', locId: 'loc' });
    const l = LL.marcar(db.lineas.map(y => Object.assign({}, y)), m);
    prueba('no cuenta como ninguna botella suya', !x.w.BarStockOrderReceipts.recibosDe(l, ENLACES, null, x.w.state.master).some(r => r.item === 'Disaronno'));
    prueba('ni propone precio, tampoco con la factura siguiente a otro', !(await x.lista()).de('Disaronno'));
    await h0.deshacer();
    prueba('Undo la vuelve a preguntar', db.fixes.length === 0 && (await app(db).lista()).de('Disaronno').malo);
  }

  grupo('"The price is right"');
  {
    const db = base(), a = app(db);
    const h = await a.PF.resolver((await a.lista()).de(REP), { tipo: 'bien' });
    prueba('se aplica ese precio', db.inv[REP] === 42.99, db.inv[REP]);
    db.lineas.push(L({ order_id: '700', product_id: '112331372', packaging_id: 'bla', vendor_item_name: 'Casamigos Tequila Blanco', invoice_date: '2026-12-28', unit_price: 44.99 }));
    prueba('y no vuelve a dudar de ese nombre', (await app(db).lista()).de(REP).malo === false);
    await h.deshacer();
    prueba('Undo devuelve el precio de antes', db.inv[REP] === 54.99 && db.fixes.length === 0, db.inv[REP]);
  }

  grupo('dos cosas dichas del mismo empaque');
  {
    const caja = L({ order_id: '7', product_id: 'caja', packaging_id: 'c8', vendor_item_name: 'Tomatin 12', invoice_date: '2026-12-20', unit_price: 80 });
    const db = base({ lineas: [caja] }), a = app(db), c = (await a.lista()).de(TOM);
    const h1 = await a.PF.resolver(c, { tipo: 'varias', n: 8, siempre: true });
    await a.PF.resolver(c, { tipo: 'otra', item: 'Disaronno' });
    prueba('una no borra la otra', db.fixes.length === 1 && db.fixes[0].bottles === 8 && db.fixes[0].item_name === 'Disaronno', db.fixes);
    await h1.deshacer();
    prueba('y Undo quita sólo la suya', db.fixes.length === 1 && db.fixes[0].bottles === null && db.fixes[0].item_name === 'Disaronno', db.fixes);
    const g = await a.PF.guardados();
    prueba('Settings la enseña en palabras', a.PF.describir(g[0]) === 'counts as Disaronno · always', a.PF.describir(g[0]));
    await a.PF.quitar(g[0]);
    prueba('y desde ahí también se deshace', db.fixes.length === 0);
  }

  grupo('la línea arreglada antes en Sent (062) sigue mandando');
  {
    const db = base({ porLinea: [{ order_id: '190458221', product_id: '112331372', item_name: BLA }] });
    const x = await app(db).lista();
    prueba('no se vuelve a preguntar', !x.de(REP) && x.de(BLA) && !x.de(BLA).malo, items(x.r.cambios));
  }

  grupo('sin la tabla, la app de antes');
  {
    const db = base({ sinTabla: true }), a = app(db), x = await a.lista();
    prueba('todos en un botón, sin nada que arreglar', !x.r.conArreglos && x.malos.length === 0 && x.buenos.length === 4, items(x.buenos));
    prueba('y no busca órdenes ni nada más', !db.pedidas.some(u => /invoice_order_links|vendor_order_items/.test(u)));
    db.sinTabla = false; db.caida = true;
    let e = ''; try { await app(db).lista(); } catch (x2) { e = x2.message; }
    prueba('si no se pudo LEER lo guardado, no se propone ningún precio', /Could not read the price fixes/.test(e), e);
  }

  grupo('lo que no es raro no se para');
  {
    const { PF } = app(base());
    prueba('una subida del 60 % entra con las buenas', !PF.raro(20, 32) && !PF.raro(32, 20));
    prueba('al doble, no', PF.raro(10, 20) && PF.raro(20, 10));
    prueba('un producto sin precio todavía, tampoco', !PF.raro(0, 30));
    const E = (item, nombre, antes, precio) => PF.explicar({ item, nombre, antes, precio, unidad: precio, cantidad: 1 }, { productos: [item] });
    prueba('otro nombre con un precio normal no se para', !E('Disaronno Amaretto', 'Di Amore Amaretto', 33.99, 30.99).malo);
    const dao = E('Daou Paso Robles Cabernet Sauvignon', 'Daou Vineyards Reserve Cabernet', 11.99, 27.99);
    prueba('si la línea dice su marca, sigue sin inventar', dao.malo && !dao.propuesta && dao.pista === 'That’s 2.3 times your price.', dao);
    prueba('una caja sigue siendo una caja aunque el nombre no cuadre', E('Tomatin 12', 'Highland Single Malt', 10, 80).propuesta.n === 8);
    prueba('una marca cortada en la factura es la misma', PF.marcaAusente('Dekuyp Peach Schnapps', 'DeKuyper Peachtree') === '' && PF.marcaAusente('Bailey Irish Cream', "Bailey's Irish Cream") === '');
    const inv = ['Absolut Vodka', 'Absolut Citron Vodka', "Bailey's Irish Cream", "Bailey's Chocolate Liqueur", 'Bulleit Bourbon', 'Bulleit Rye', 'Revivalist Gin'];
    prueba('Absolut Citron en la Absolut', PF.otraBotella('Absolut Citron Vodka', 'Absolut Vodka', inv) === 'Absolut Citron Vodka');
    prueba('Bulleit Rye en el Bourbon', PF.otraBotella('Bulleit Straight Rye Whiskey', 'Bulleit Bourbon', inv) === 'Bulleit Rye');
    prueba('el Baileys de chocolate está bien donde está', PF.otraBotella('Baileys Chocolate Irish Cream', "Bailey's Chocolate Liqueur", inv) === '');
    prueba('otro tamaño no es otra botella', PF.otraBotella('Revivalist Gin 1L', 'Revivalist Gin', inv) === '');
    const dos = PF.explicar({ item: 'Casamigos Reposado', nombre: 'Casamigos Tequila Blanco', antes: 54.99, precio: 42.99, unidad: 42.99 }, { productos: ['Casamigos Reposado', 'Casamigos Blanco', 'Casamigos Tequila Blanco'] });
    prueba('con el Blanco dos veces en el inventario, lo dice y deja elegir', dos.malo && !dos.propuesta && dos.pista === 'The invoice says Casamigos Tequila Blanco.', dos);
    const x = PF.explicar({ item: 'Triage House Vodka', nombre: 'Triage Vodka [case/12]', antes: 66, precio: 5.5, unidad: 66, caja: 12, cantidad: 1 }, { productos: [] });
    prueba('tu precio era el de la caja: el de la botella es bueno', !x.malo, x);
  }

  grupo('en su sitio');
  {
    const html = fuente('index.html'), i = (f) => html.indexOf('src/' + f + '.js?v=');
    prueba('price-fix se carga', i('price-fix') > i('invoice-line-links') && i('invoice-line-links') > 0);
    const M = (/const MODULOS = \[([\s\S]*?)\]/.exec(fuente('lib/morning-cron.js')) || ['', ''])[1].split(/[',\s]+/);
    prueba('el correo de la mañana cuenta las mismas botellas que la app', M.indexOf('invoice-line-links') >= 0 && M.indexOf('invoice-line-links') < M.indexOf('order-receipts'));
    const sql = fuente('database/migrations/069_invoice_fixes.sql');
    prueba('la 069 no toca Realtime ni otra tabla', !/publication/i.test(sql.replace(/^--.*$/gm, '')) && !/(update|delete from|insert into|alter table) (?!public\.invoice_fixes|on public\.invoice_fixes|to authenticated)public/i.test(sql.replace(/^--.*$/gm, '')));
    prueba('y cada quien sólo sus locaciones', (sql.match(/user_location_access/g) || []).length >= 5 && /enable row level security/.test(sql));
    prueba('el correo la puede leer desde el servidor', /grant select on public\.invoice_fixes to service_role;/.test(sql));
    prueba('el teléfono y el escritorio usan la misma pantalla', ['src/mobile-notif.js', 'src/desk-home.js'].every(f => /pantalla\(/.test(fuente(f)) && /PF\(?\)?\.separar|\.separar\(/.test(fuente(f))));
  }

  console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
  process.exit(mal ? 1 : 0);
})();
