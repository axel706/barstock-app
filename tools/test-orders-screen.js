#!/usr/bin/env node
/*
 * ── Órdenes en el teléfono ───────────────────────────────────────────
 *
 * Esta pantalla cambia cantidades que acaban en un pedido real, así que
 * lo que se protege no es el aspecto:
 *
 *   1. Ajustar usa updateFinalOrder con el índice del MAESTRO. Ése es
 *      el camino que guarda en la nube; cualquier otro deja el cambio
 *      sólo en el teléfono y el escritorio pide lo de antes.
 *   2. Escribir a mano guarda al TERMINAR, no en cada tecla. Tecleando
 *      "12" se pasa por "1", y guardar ese 1 es pedir una botella.
 *   3. Una línea que no llegó a la nube se marca. Sin eso, ajustar con
 *      mala señal se ve igual que ajustar bien.
 *   4. Un proveedor sin ajuste manual no enseña botones que no hacen
 *      nada: enseña la cantidad y dice por qué.
 *
 *   node tools/test-orders-screen.js
 */

const path = require('path');
const fs = require('fs');
const RAIZ = path.join(__dirname, '..');

try { require.resolve('jsdom'); }
catch (e) {
  console.error('\nFalta jsdom. Una vez:\n\n  npm install\n\nY despues:  npm test\n');
  process.exit(2);
}
const { JSDOM } = require('jsdom');

let pasa = 0, falla = 0;
function ok(n, c, d) {
  if (c) { pasa++; console.log('  ok   ' + n); }
  else { falla++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const eq = (n, got, esp) =>
  ok(n, JSON.stringify(got) === JSON.stringify(esp),
     'dio ' + JSON.stringify(got) + ', esperaba ' + JSON.stringify(esp));

// item, vendor, onHand, par, toOrder, precio, override
const FILAS = [
  ["Tito's Vodka",      'LOOP',      0,  18, 18, 26.99, ''],
  ['Bulleit Bourbon',   'LOOP',      2,  6,  4,  22.40, 6],
  ['Jameson Irish',     'LOOP',      1,  4,  3,  0,     ''],
  ['Prosecco Nino',     'SOUTHERN',  1,  3,  2,  14.00, ''],
  ['Mystery Amaro',     'PEQUENO',   0,  2,  2,  10.00, ''],
  ['Sin clasificar',    'UNKNOWN',   0,  5,  5,  9.00,  '']
];

function pantalla(extra) {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/' });
  const w = dom.window;
  global.window = w; global.document = w.document;
  w.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });

  w.state = { master: FILAS.map(([item, vendor, onHand, suggested, toOrder, value, ov]) => ({
    item, vendor, onHand, suggested, toOrder, value, orderOverride: ov,
    code: '', itemNorm: item.toLowerCase()
  })) };

  // Las mismas funciones del escritorio, con su misma forma.
  w.supportsManualFinalOrder = (v) =>
    ['SOUTHERN', 'BREAKTHRU', 'WINE MERCHANT', 'LOOP'].includes(String(v || '').toUpperCase());
  w.getEffectiveOrder = (r) =>
    (w.supportsManualFinalOrder(r.vendor) && r.orderOverride !== '' && r.orderOverride != null)
      ? Math.max(0, Number(r.orderOverride)) : Math.max(0, Number(r.toOrder) || 0);
  w.getActiveVendors = () => ['LOOP', 'SOUTHERN', 'PEQUENO', 'UNKNOWN'];
  // Copiado del de verdad, y el detalle importa: filtra por cantidad
  // EFECTIVA, no por toOrder. De ahi que poner un cero saque la linea
  // de la lista — que es sobre lo que se apoya todo lo de excluir.
  w.getOrderRowsForVendor = (v) => w.state.master.filter(r =>
    w.getEffectiveOrder(r) > 0 && r.vendor === v && !w.isRowPlaced(r));
  w.computeOrderSubtotal = (rows) => (rows || []).reduce(
    (s, r) => s + w.getEffectiveOrder(r) * (Number(r.value) || 0), 0);

  w.isRowPlaced = () => false;
  // Los colores de index.html, los conocidos tal cual.
  w.vendorDotColor = (v) => ({ LOOP: '#38bdf8', SOUTHERN: '#94a3b8' })[String(v).toUpperCase()] || '#a78bfa';

  w.__abierto = [];
  w.BarStockAddToOrder = { open(v) {
    // El de verdad: sin proveedor mira la pestaña del escritorio, y
    // devuelve false si no sirve.
    const quien = v || (w.getActiveVendorTab ? w.getActiveVendorTab() : '');
    if (!quien || !w.supportsManualFinalOrder(quien)) return false;
    w.__abierto.push(String(quien).toUpperCase());
    return true;
  } };

  w.__guardados = [];
  w.updateFinalOrder = (i, v) => {
    w.__guardados.push({ i, v });
    w.state.master[i].orderOverride = Math.max(0, Number(v) || 0);
  };
  w.__reset = [];
  w.resetFinalOrder = (i) => { w.__reset.push(i); w.state.master[i].orderOverride = ''; };

  // ── Lo que hace falta para colocar ────────────────────────────────
  // Las mismas piezas del escritorio. Si la pantalla del telefono se
  // inventara su propia forma de guardar una orden, habria dos, y
  // cualquier arreglo habria que hacerlo dos veces.
  w.uniqueOrderId = () => 'ord_test_1';
  w.cloneOrderRow = (r) => Object.assign({}, r);
  w.__guardadas = [];
  w.persistOrderToSupabase = async (o) => {
    if (w.__fallarGuardado) throw new Error('cloud down');
    w.__guardadas.push(o);
    // Como orders-cloud.js: el número que dio la nube, en la misma orden.
    o.poNumber = 'CT-0257';
  };
  w.__recargado = 0;
  // ── Fiel a lo que pasa de verdad, y esto importa ─────────────────
  //
  // Releer de la nube marca las lineas como colocadas Y dispara un
  // repintado. Las dos cosas juntas son las que destaparon el fallo:
  // el proveedor desaparece de `proveedores()` a mitad del envio, y
  // una pantalla de revision que consulte datos vivos se desmonta
  // sola — los pasos 2 y 3 no se ven y acabas en la lista sin
  // confirmacion, con el correo ya enviado.
  //
  // Con el stub mudo de antes, todo pasaba y en el telefono fallaba.
  w.loadOrdersFromCloud = async () => {
    w.__recargado++;
    const puestas = new Set();
    w.__guardadas.forEach(o => (o.items || []).forEach(i => puestas.add(i.item)));
    w.isRowPlaced = (r) => puestas.has(r && r.item);
    if (w.BarStockMobileOrders) w.BarStockMobileOrders.refresh();
  };

  w.__defaults = { SOUTHERN: {
    vendor_email: 'orders@southern.com, pedro@southern.com',
    account_number: '44821', rep_name: 'Pedro Morales'
  } };
  w.__guardadosDef = [];
  w.BarStockVendorDefaults = {
    getDefaults: async (v) => w.__defaults[v] || {},
    saveDefaults: async (v, f) => { w.__guardadosDef.push({ v, f }); }
  };

  w.__toasts = [];
  w.BarStockToast = { show: (t) => w.__toasts.push(String(t)) };

  // El historico de pares. Se apunta lo que se le manda porque una
  // orden rapida NO debe entrar ahi: predice con lo que se pide cada
  // semana, y una carrera a la tienda es justo lo que no se repite.
  w.__snapshot = [];
  w.BarStockParIntelligence = {
    updateSnapshotOrdered: async (items, opts) => { w.__snapshot.push((items || []).length); (w.__snapOpts = w.__snapOpts || []).push(opts); }
  };

  // ── El correo ─────────────────────────────────────────────────────
  // El PDF lo genera el modulo del escritorio: si hubiera dos
  // generadores, el pedido se veria distinto segun desde donde se
  // mando.
  w.__pdfPedidos = [];
  w.BarStockEmailOrder = {
    generarPdf: async (vendor, items, resumen) => {
      w.__pdfPedidos.push({ vendor, items: items.length, resumen });
      return 'JVBERi0xLjQK';   // un PDF de mentira en base64
    }
  };
  w.BarStockSenderProfile = {
    getProfile: async () => ({ name: 'Axel Torres', email: 'axel@wjm.com' })
  };
  w.__enviados = [];
  // `global.fetch` TAMBIEN, no solo `w.fetch`: el modulo llama a
  // `fetch` a secas y dentro del `new Function` eso resuelve al global
  // de Node, no al del navegador falso. Es la misma trampa que el
  // proyecto ya tiene anotada con `state`, y aqui se traduce en una
  // peticion de verdad saliendo a internet desde una prueba.
  const red = async (url, opts) => {
    const cuerpo = JSON.parse((opts && opts.body) || '{}');
    w.__enviados.push({ url: String(url), cuerpo });
    if (w.__fallarCorreo) return { json: async () => ({ ok: false, error: 'mailbox full' }) };
    return { json: async () => ({ ok: true, id: 'msg_1' }) };
  };
  w.fetch = red; global.fetch = red;

  // ── Las otras dos secciones ───────────────────────────────────────
  // Pintan sobre el `host` que les den, igual que las de verdad: eso
  // es justo lo que hace que la mudanza funcione sin reescribirlas.
  const seccion = (nombre) => {
    const o = {
      _dentro: false, _pintadas: 0, _hosts: [],
      _aviso: null,
      montar(h, aviso) {
        if (typeof aviso === 'function') o._aviso = aviso;
        o._pintadas++; o._hosts.push(h);
        h.innerHTML = '<div class="' + nombre + '">' + nombre + '</div>';
      },
      // Lo que hace la de verdad al abrir un detalle: pinta su cuerpo
      // y AVISA al marco. Sin el aviso, el segmentado se queda encima.
      abrirDetalle() { o._dentro = true; if (o._aviso) o._aviso(); },
      enDetalle: () => o._dentro,
      cerrarDetalle(h) { o._dentro = false; o.montar(h); },
      reiniciar() { o._dentro = false; }
    };
    return o;
  };
  w.__quick = 0;
  w.BarStockQuickOrder = { openModal: () => { w.__quick++; } };

  w.BarStockMobileHistory = seccion('sent');
  w.BarStockMobileInvoices = Object.assign(seccion('inv'),
    { resumen: () => ({ sueltas: 3 }) });

  let def = null;
  // `cabecera` y `alVolver` son las DE VERDAD, copiadas del armazon
  // por referencia: se carga `mobile-shell.js` solo para tomarlas.
  //
  // Un stub propio aqui seria una segunda implementacion de la
  // cabecera, y el dia que cambie el markup el test seguiria pasando
  // mientras la app se rompe. Es justo lo que paso con
  // `loadOrdersFromCloud`.
  // `cabecera` y `alVolver` son las DE VERDAD, tomadas del armazon.
  // Un stub propio seria una segunda implementacion, y el dia que
  // cambie el markup los tests pasarian mientras la app se rompe.
  w.__ido = [];
  w.BarStockMobile = Object.assign(
    { register(d) { def = d; }, refrescarBadges() {},
      ir(id) { w.__ido.push(String(id)); } },
    require('./lib-cabecera'));

  // El modulo de los logos, el de verdad, antes que quien lo usa.
  new Function(fs.readFileSync(path.join(RAIZ, 'src/vendor-logo.js'), 'utf8'))();
  new Function(fs.readFileSync(path.join(RAIZ, 'src/mobile-orders.js'), 'utf8'))();
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));

  const host = w.document.createElement('div');
  host.className = 'm-screen on';
  host.dataset.screen = 'orders';
  w.document.body.appendChild(host);
  def.mount(host);
  _defs.set(host, def);
  return { w, host, def };
}

// Para poder llamar a `atras()` sin arrastrar `def` por todas partes.
const _defs = new WeakMap();
const def_de = (host) => _defs.get(host);

const nombres = (host, sel) =>
  Array.from(host.querySelectorAll(sel)).map(e => e.textContent.trim());
const abrir = (host, nombre) => {
  const b = Array.from(host.querySelectorAll('.m-ordv'))
    .find(x => x.querySelector('.m-ordv-n').textContent.trim() === nombre);
  b.click();
};

console.log('\nel resumen');
{
  const { host } = pantalla();
  // UNKNOWN no es un proveedor, es lo que todavia no tiene uno: un
  // pedido a UNKNOWN no se puede colocar en ningun sitio.
  ok('UNKNOWN no sale', nombres(host, '.m-ordv-n').indexOf('UNKNOWN') === -1);
  eq('salen los tres de verdad', nombres(host, '.m-ordv-n'), ['LOOP', 'SOUTHERN', 'PEQUENO']);

  // 18*26.99 + 6*22.40 + 3*0 = 620.22
  ok('el total del proveedor usa la cantidad efectiva', /\$620/.test(host.textContent));
  // El total de la semana ($668 = 620.22 + 28 + 20) iba en la cabecera,
  // que se fue con el header acoplado (2026-11-12). Si vuelve a algun
  // sitio, vuelve su prueba.

  // Un pedido sin precios no es barato, es uno que no sabes lo que
  // cuesta. Tiene que cantar desde el resumen.
  const loop = host.querySelector('.m-ordv');
  ok('LOOP avisa de la linea sin precio', loop.classList.contains('aviso'));
  ok('y dice cuantas son', /1 without price/.test(loop.textContent));

  // ── Cada proveedor con su color (Axel, 2026-11-20, "combina A y C") ──
  // La insignia con sus iniciales (A) y la tarjeta tenida (C) salen del
  // MISMO color, el de vendorDotColor() del escritorio: si cada pieza
  // eligiera el suyo, LOOP seria azul en Inventory y otro aqui.
  // Desde el mismo dia, con su LOGO donde lo hay (Axel: "el logo solo",
  // sin recuadro): LOOP y Southern lo llevan; uno sin logo (PEQUENO)
  // sigue con sus iniciales.
  const avs = Array.from(host.querySelectorAll('.m-ordv .m-vlogo'));
  eq('cada proveedor lleva su logo o su insignia', avs.length, 3);
  eq('el logo de LOOP y el de Southern', avs.slice(0, 2).map(e => e.tagName + ' ' + (e.getAttribute('src') || '').split('?')[0]),
     ['IMG assets/vendors/loop.png', 'IMG assets/vendors/southern.png']);
  eq('y el que no tiene, sus iniciales', avs[2].tagName + ' ' + avs[2].textContent.trim(), 'SPAN PE');
  const cards = Array.from(host.querySelectorAll('.m-ordv'));
  ok('la tarjeta lleva el color del proveedor',
     cards.every(c => /--vc:\s*#/.test(c.getAttribute('style') || '')),
     cards.map(c => c.getAttribute('style')).join(' | '));
  ok('y es el de vendorDotColor', /--vc:\s*#38bdf8/.test(cards[0].getAttribute('style') || ''),
     cards[0].getAttribute('style'));
}

console.log('\nlos logos de los proveedores');
{
  // Una sola regla para todas las pantallas (Open, Sent, Invoices): el
  // nombre de una factura de MarginEdge no es el de la orden ("PLCB",
  // "Southern Glazer's Wine & Spirits of PA"), y tiene que dar el mismo.
  const { w } = pantalla();
  const L = w.BarStockVendorLogo;
  const de = (v) => (L.de(v) || '').split('?')[0].replace('assets/vendors/', '');
  eq('LOOP, PLCB y el Liquor Control Board son el mismo',
     ['LOOP', 'PLCB', 'Pennsylvania Liquor Control Board'].map(de), ['loop.png', 'loop.png', 'loop.png']);
  eq('Breakthru', [de('BREAKTHRU'), de('Breakthru Beverage Pennsylvania')], ['breakthru.png', 'breakthru.png']);
  eq('Southern', [de('SOUTHERN'), de("Southern Glazer's Wine & Spirits")], ['southern.png', 'southern.png']);
  eq('Wine Merchant es Masciarelli', [de('WINE MERCHANT'), de('Masciarelli Wine Co.'), de('WINE')],
     ['wine-merchant.png', 'wine-merchant.png', 'wine-merchant.png']);
  // Fine Wine & Good Spirits (Axel, 2026-11-21): con "Wine" en el nombre,
  // y no es Wine Merchant.
  eq('Fine Wine & Good Spirits', [de('Fine Wine & Good Spirits'), de('FINE WINE AND GOOD SPIRITS'), de('FWGS')],
     ['fine-wine.png', 'fine-wine.png', 'fine-wine.png']);
  eq('uno cualquiera no tiene', [de('BOTANERY'), de('Wine Spectator'), de('')], ['', '', '']);
  for (const f of ['loop', 'breakthru', 'southern', 'wine-merchant', 'fine-wine']) {
    ok('el archivo ' + f + '.png existe', fs.existsSync(path.join(RAIZ, 'assets/vendors', f + '.png')));
  }
  // Sent e Invoices pintan la misma pieza, no una copia.
  for (const f of ['mobile-history.js', 'mobile-invoices.js']) {
    const t = fs.readFileSync(path.join(RAIZ, 'src', f), 'utf8');
    ok(f + ' pinta el logo con el modulo', /BarStockVendorLogo/.test(t) && /logo\(/.test(t));
  }
  // Y se carga antes que quien lo usa.
  const idx = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
  const pos = (f) => idx.indexOf('src/' + f);
  ok('vendor-logo.js se carga antes que Orders, Sent e Invoices',
     pos('vendor-logo.js') > 0 && ['mobile-orders.js', 'mobile-history.js', 'mobile-invoices.js'].every(f => pos('vendor-logo.js') < pos(f)));
}

console.log('\nel detalle');
{
  const { host } = pantalla();
  abrir(host, 'LOOP');
  eq('tres lineas', host.querySelectorAll('.m-ord-l').length, 3);
  // El volver ya no es un renglon propio con etiqueta: es el chevron
  // de la cabecera, a la izquierda del titulo.
  ok('se puede volver', !!host.querySelector('#mAtras'));

  const sin = Array.from(host.querySelectorAll('.m-ord-l'))
    .find(x => /Jameson/.test(x.textContent));
  ok('la de sin precio se marca', sin.classList.contains('sinprecio'));
  // La diferencia entre "cuesta cero" y "no se lo que cuesta".
  ok('y su total de linea es una raya, no $0', /—/.test(sin.querySelector('.m-ord-l-t').textContent));

  const ed = Array.from(host.querySelectorAll('.m-ord-l'))
    .find(x => /Bulleit/.test(x.textContent));
  ok('la ajustada a mano se marca', ed.classList.contains('editada'));
  ok('y dice a que vuelve', /Auto was 4/.test(ed.textContent));
}

console.log('\najustar guarda por el camino de siempre');
{
  const { w, host } = pantalla();
  abrir(host, 'LOOP');
  const l = host.querySelector('.m-ord-l');            // Tito's, indice 0
  l.querySelector('[data-q="1"]').click();
  eq('suma uno', w.__guardados, [{ i: 0, v: 19 }]);
  // El indice es el del MAESTRO: es lo que updateFinalOrder espera, y
  // con el de la lista filtrada se pisaria otro articulo.
  eq('y el indice es el del maestro', w.state.master[0].orderOverride, 19);

  const { w: w2, host: h2 } = pantalla();
  abrir(h2, 'LOOP');
  const inp = h2.querySelector('.m-ord-l input');
  inp.value = '1';
  inp.dispatchEvent(new w2.Event('input'));
  eq('tecleando no se guarda nada', w2.__guardados, []);
  inp.value = '12';
  inp.dispatchEvent(new w2.Event('change'));
  eq('al terminar, si', w2.__guardados, [{ i: 0, v: 12 }]);
}

console.log('\ndeshacer un ajuste');
{
  const { w, host } = pantalla();
  abrir(host, 'LOOP');
  const ed = Array.from(host.querySelectorAll('.m-ord-l'))
    .find(x => /Bulleit/.test(x.textContent));
  ed.querySelector('.m-ord-undo').click();
  eq('usa resetFinalOrder, no un camino propio', w.__reset, [1]);
}

console.log('\nlo que no llego a la nube se ve');
{
  const { w, host } = pantalla();
  abrir(host, 'LOOP');
  // Lo llama persistOrderOverride (src/order-math.js, antes en index.html) cuando Supabase
  // rechaza el cambio. Sin esto, ajustar con mala señal se ve
  // exactamente igual que ajustar bien.
  w.BarStockMobileOrders.falloAlGuardar(w.state.master[0]);
  const l = host.querySelector('.m-ord-l');
  ok('la linea se marca', l.classList.contains('mal'));
  ok('y lo dice', /not saved/.test(l.textContent));

  // Y al reintentar se limpia.
  l.querySelector('[data-q="1"]').click();
  ok('reintentar quita la marca',
     !host.querySelector('.m-ord-l').classList.contains('mal'));
}

console.log('\nun proveedor sin ajuste manual');
{
  const { host } = pantalla();
  abrir(host, 'PEQUENO');
  const l = host.querySelector('.m-ord-l');
  // Boton que no responde es peor que no tener boton.
  ok('no hay botones de cantidad', !l.querySelector('[data-q]'));
  ok('se enseña la cantidad igual', /\b2\b/.test(l.textContent));
  ok('y se dice por que', /no manual override/.test(l.textContent));
}

console.log('\ndesde aqui SI se coloca');
{
  // Durante mucho tiempo esta pantalla decia "Place the order from
  // desktop or iPad" y no tenia boton. Ya no: se repasa y se coloca
  // desde el telefono.
  const { host } = pantalla();
  abrir(host, 'LOOP');
  const botones = Array.from(host.querySelectorAll('button')).map(b => b.textContent).join(' ');
  ok('hay un boton que lleva a revisar', /review and send/i.test(botones), botones.slice(0, 80));
  ok('y ya no manda al escritorio', !/from desktop or iPad/i.test(host.textContent));

  // ARRIBA, no al final. Con noventa lineas, lo que esta abajo no se
  // encuentra: por eso ocupa el sitio donde estaba el aviso.
  const b = host.querySelector('.m-ord-enviar');
  const lista = host.querySelector('#moList');
  ok('y esta antes que las lineas',
     !!b && !!lista && (b.compareDocumentPosition(lista) & 4) !== 0);
}

console.log('\ndejar una linea fuera, y traerla de vuelta');
{
  const { w, host } = pantalla();
  abrir(host, 'LOOP');
  const l = host.querySelector('.m-ord-l');            // Tito's, indice 0
  l.querySelector('[data-fuera]').click();
  // Excluir ES poner la cantidad a cero. No hay columna nueva: eso ya
  // era lo que hacia bajar con el boton, solo que la linea se borraba
  // de la lista sin decirlo y sin vuelta atras.
  eq('excluir guarda un cero', w.__guardados, [{ i: 0, v: 0 }]);
  ok('y sale de la lista', !/Tito/.test(host.querySelector('#moList').textContent));
  // Y aparece donde se puede recuperar.
  ok('aparece en los dejados fuera', /Tito/.test(host.querySelector('.m-ord-fuera').textContent));
  ok('diciendo lo que el automatico queria', /auto wanted 18/.test(host.textContent));

  host.querySelector('[data-volver]').click();
  // Vuelve a automatico, no a la cantidad de antes: el automatico se
  // recalcula con lo que hay hoy en el estante.
  eq('volver usa resetFinalOrder', w.__reset, [0]);
  ok('y regresa a la lista', /Tito/.test(host.querySelector('#moList').textContent));
}

console.log('\nlo que nunca se iba a pedir no cuenta como excluido');
{
  const { w, host } = pantalla();
  // Un articulo con el automatico en cero y override cero nunca se
  // "dejo fuera": no hacia falta. Sin este filtro, la lista tendria
  // los doscientos que no tocaba pedir.
  w.state.master.push({ item: 'Nunca', vendor: 'LOOP', onHand: 9, suggested: 2,
    toOrder: 0, value: 5, orderOverride: 0, code: '', itemNorm: 'nunca' });
  abrir(host, 'LOOP');
  ok('no sale en los dejados fuera',
     !host.querySelector('.m-ord-fuera') ||
     !/Nunca/.test(host.querySelector('.m-ord-fuera').textContent));
}

console.log('\nel aviso viejo ya no esta en ningun sitio');
{
  // Estaba en las DOS pantallas, para que nadie mirara los totales, se
  // fuera y no se enterara de que aquello no colocaba nada. Ahora
  // coloca, asi que esa frase seria mentira.
  const { host } = pantalla();
  ok('ni en el resumen', !/from desktop or iPad/i.test(host.textContent));
  abrir(host, 'LOOP');
  ok('ni en el detalle', !/from desktop or iPad/i.test(host.textContent));
}

console.log('\nañadir un producto');
{
  const { w, host } = pantalla();
  abrir(host, 'LOOP');
  host.querySelector('#moAdd').click();
  // Se le pasa el proveedor en el que estas. Sin el, el dialogo mira
  // la pestaña del escritorio —que aqui no significa nada— y se
  // cerraba solo: eso era "el boton no sirve".
  eq('abre para el proveedor en el que estas', w.__abierto, ['LOOP']);

  const { host: h2 } = pantalla();
  abrir(h2, 'PEQUENO');
  // Añadir una linea ES poner una cantidad a mano. En un proveedor sin
  // ajuste manual el dialogo no podria guardar nada, asi que no hay
  // boton en vez de un boton que no abre.
  ok('sin ajuste manual no hay boton', !h2.querySelector('#moAdd'));
}

console.log('\nla pantalla vacia dice CUAL de los dos vacios es');
{
  // "Todavia no has contado" es una tarea pendiente y "no hace falta
  // pedir nada" es una buena noticia. El mensaje de antes servia para
  // los dos y no decia ninguno.
  const sinContar = pantalla();
  sinContar.w.state.master.forEach(r => { r.toOrder = 0; r.orderOverride = ''; });
  sinContar.w.BarStockWeeklyCycle = { estado: () => 'step2' };
  sinContar.def.show(sinContar.host);
  ok('sin conteo lo dice', /No count yet/i.test(sinContar.host.textContent));
  ok('y no celebra nada', !sinContar.host.querySelector('.m-nada-i.bien'));

  const contado = pantalla();
  contado.w.state.master.forEach(r => { r.toOrder = 0; r.orderOverride = ''; });
  contado.w.BarStockWeeklyCycle = { estado: () => 'done' };
  contado.def.show(contado.host);
  ok('contado y sin nada que pedir, lo dice', /Nothing to order/i.test(contado.host.textContent));
  ok('y ahi si se celebra', !!contado.host.querySelector('.m-nada-i.bien'));

  // Quick order sale también sin nada que pedir (Axel, 2026-12-21,
  // lámina "Quick order · always there, any vendor"): un store run no
  // espera a que algo baje del par. En su sitio de siempre, tras el hueco.
  const run = contado.host.querySelector('#moRun');
  ok('sin nada que pedir, Quick order sigue ahi', !!run && !!contado.host.querySelector('.m-nada + .m-tx-hueco + #moRun'));
  if (run) run.click();
  ok('   y abre la pantalla del movil', (contado.w.__ido || []).includes('quick'), (contado.w.__ido || []).join(','));
  ok('sin conteo, tambien', !!sinContar.host.querySelector('#moRun'));
}


console.log('\nal volver se entra por el resumen');
{
  const { host, def } = pantalla();
  abrir(host, 'LOOP');
  ok('estabas dentro', !!host.querySelector('#mAtras'));
  def.show(host);
  // Entrar a Ordenes y caer dentro del proveedor que miraste ayer es
  // desorientador.
  ok('al volver, el resumen', !host.querySelector('#mAtras'));
}

// ── Revisar y colocar ───────────────────────────────────────────────

const esperar = (ms) => new Promise(r => setTimeout(r, ms || 0));

// Colocar y enviar son TRES pasos y cada uno dura un minimo en
// pantalla (PASO_MS = 420ms en mobile-orders.js). Sin ese minimo
// pasaban en un parpadeo y no se leia ninguno. Si lo cambias ahi,
// sube esto con el.
const TODO_EL_PROCESO = 1800;
async function revisar(host, vendor) {
  abrir(host, vendor);
  host.querySelector('.m-ord-enviar').click();
  await esperar(10);   // los destinatarios se leen de la nube
  return host;
}

(async () => {

console.log('\nlas tres secciones viven en Orders');
{
  const { w, host } = pantalla();
  const seg = host.querySelector('#moSeg');
  ok('hay un segmentado', !!seg);
  const botones = Array.from(seg.querySelectorAll('button')).map(b => b.textContent.trim());
  ok('con las tres', /Open/.test(botones[0]) && /Sent/.test(botones[1]) && /Invoices/.test(botones[2]),
     botones.join(' | '));
  ok('Open arranca encendida', seg.querySelector('button').classList.contains('on'));

  // El contador solo donde pide algo: proveedores esperando y lineas
  // de factura sin enlazar. Un contador en Sent seria el total del
  // historial, que no pide nada.
  ok('Open cuenta los proveedores', /Open\s*3/.test(botones[0]), botones[0]);
  ok('Invoices cuenta las sueltas', /Invoices\s*3/.test(botones[2]), botones[2]);
  ok('Sent no cuenta nada', !/\d/.test(botones[1]), botones[1]);
}

console.log('\nel titulo se escribe UNA vez');
{
  // Las tres eran pantallas y cada una pintaba su propio titulo. Al
  // mudarse dentro de Orders, el contenedor pone el suyo y el de la
  // seccion sale justo debajo: "Orders" dos veces seguidas.
  //
  // Desde 2026-11-12 ni el contenedor lo pinta en la pagina: Orders
  // entra acoplada, con su nombre en el header (como Inventory). Un
  // titulo grande en la pagina seria "Orders" dos veces otra vez.
  const { host } = pantalla();
  const titulos = host.querySelectorAll('.m-inv-t');
  ok('ningun titulo en la pagina: va en el header', titulos.length === 0,
     Array.from(titulos).map(t => t.textContent).join(' | '));

  // Ninguna de las tres puede escribirlo por su cuenta. Se mira el
  // codigo porque el stub de las otras dos no las representa aqui.
  //
  // Hay DOS usos legitimos de `m-inv-t` y el test tiene que dejarlos
  // pasar:
  //   1. El titulo del contenedor, dentro de `marco()`.
  //   2. El respaldo de `cab()`, que es el encabezado de un DETALLE
  //      —otro nivel— y ahi el titulo si es suyo.
  const malos = [];
  for (const f of ['mobile-orders.js', 'mobile-history.js', 'mobile-invoices.js']) {
    let txt = fs.readFileSync(path.join(RAIZ, 'src', f), 'utf8');
    // Fuera el cuerpo de `marco()`, que es el contenedor.
    const i = txt.indexOf('function marco(host) {');
    if (i >= 0) {
      const j = txt.indexOf('\n  }', i);
      txt = txt.slice(0, i) + txt.slice(j);
    }
    // Fuera el respaldo de `cab`, que lleva el titulo por variable.
    const sueltos = (txt.match(/m-inv-t">[^<]*</g) || [])
      .filter(x => !/'\s*\+\s*esc\(/.test(x) && !/^m-inv-t">'?\s*\+/.test(x));
    if (sueltos.length) malos.push(f + ': ' + sueltos.join(' '));
  }
  ok('ninguna seccion se escribe un titulo suelto', malos.length === 0, malos.join(' | '));

  // Y el SUBTITULO igual. Al mudarlas quite los titulos y me deje los
  // subtitulos: en Sent salian dos frases casi identicas seguidas,
  // una del contenedor y otra de la seccion.
  //
  // Los subtitulos de un DETALLE si son suyos —ahi el contenedor no
  // pinta nada—, asi que solo se miran los de las LISTAS.
  const subs = [];
  for (const [f, fn] of [['mobile-history.js', 'function pintarLista(host) {'],
                         ['mobile-invoices.js', 'function pintarLista(host) {']]) {
    const txt = fs.readFileSync(path.join(RAIZ, 'src', f), 'utf8');
    const i = txt.indexOf(fn);
    if (i < 0) continue;
    const cuerpo = txt.slice(i, txt.indexOf('\n  }', i));
    // Un subtitulo que describe la SECCION, no un estado vacio ni un
    // "cargando". Se reconoce porque es una frase fija.
    if (/m-[hi]sub">(What you sent|What MarginEdge)/.test(cuerpo)) subs.push(f);
  }
  ok('ni un subtitulo que ya pone el contenedor', subs.length === 0, subs.join(', '));
}

console.log('\nQuick order, sin cabecera encima');
{
  const { w, host } = pantalla();

  // La cabecera (titulo, subtitulo y la cifra "$X · N vendors") se fue
  // con el header acoplado desde el principio (Axel, 2026-11-12, sobre
  // su captura): debajo de las pestanas va Quick order y la lista.
  ok('sin cabecera en la pagina', !host.querySelector('#moCab') && !host.querySelector('.m-ord-cif'));
  ok('y la cifra tampoco esta debajo', !host.querySelector('.m-ord-gran'));

  // ── Se llama "Quick order", y no "Log a store run" ───────────────
  //
  // Se llamo asi mientras creiamos que solo apuntaba una compra ya
  // hecha. No es eso: salvo LOOP, de ahi sale un correo al proveedor
  // con su PDF. Eso es una orden, y "log" hacia esperar un registro.
  const run = host.querySelector('#moRun');
  ok('hay boton de orden rapida', !!run);
  ok('y se llama Quick order', /quick order/i.test((run || {}).textContent || ''),
     (run || {}).textContent);
  run.click();
  // Lleva a la PANTALLA del telefono, no al dialogo del escritorio:
  // ese es una rejilla de cinco columnas con un `datalist`.
  ok('abre la pantalla del movil', w.__ido.includes('quick'), w.__ido.join(','));
  ok('y no el dialogo del escritorio', w.__quick === 0);

  // Abajo, fijo donde va Done, y en cristal verde (Axel, 2026-11-20):
  // ya no sube con la lista desde #moTras. Detras de el, el hueco para
  // que la ultima tarjeta no quede tapada.
  ok('ya no va arriba de la lista', !host.querySelector('#moTras #moRun'));
  ok('va al final del cuerpo, tras el hueco',
     !!host.querySelector('#moCuerpo .m-tx-hueco + #moRun'));
  const css = fs.readFileSync(path.join(RAIZ, 'styles/mobile-app.css'), 'utf8');
  ok('fijo como Done', /#mScreens :is\([^)]*#moRun[^)]*\) \{\s*position: fixed;/.test(css));
  ok('en cristal verde', /#mScreens :is\(#moRun, #moAdd(?:, #tbAdd)?\) \{\s*color: #[0-9a-f]+; background: rgba\(52, 211, 153/.test(css));
  ok('sin el estilo viejo de borde discontinuo', !/\.m-ord-run/.test(css));

  // Dentro de un proveedor, no: ahi el boton de abajo es "Add a product".
  abrir(host, 'LOOP');
  ok('dentro de un proveedor no sale', !host.querySelector('#moRun'));
  def_de(host).atras(host, true);

  // Solo en Open: en Sent y en Invoices no pinta nada.
  host.querySelectorAll('#moSeg button')[1].click();
  ok('en Sent no sale', !host.querySelector('#moRun'));
  host.querySelectorAll('#moSeg button')[2].click();
  ok('en Invoices tampoco', !host.querySelector('#moRun'));
}

console.log('\ncambiar de seccion cede el cuerpo a su modulo');
{
  const { w, host } = pantalla();
  const ir = (i) => host.querySelectorAll('#moSeg button')[i].click();

  ir(1);
  ok('Sent la pinta el historial', w.BarStockMobileHistory._pintadas === 1);
  ok('y se ve', !!host.querySelector('.sent'));

  ir(2);
  ok('Invoices la pinta su modulo', w.BarStockMobileInvoices._pintadas === 1);
  ok('y se ve', !!host.querySelector('.inv') && !host.querySelector('.sent'));

  ir(0);
  ok('y Open vuelve a las ordenes', !!host.querySelector('.m-ordv'));

  // ── EL detalle que importa ──────────────────────────────────────
  //
  // El cuerpo NO se puede recrear en cada repintado. El historial
  // pinta de forma asincrona: si al volver encuentra un elemento que
  // ya no esta en el documento, escribe en el vacio y la seccion se
  // queda en blanco.
  const cuerpos = w.BarStockMobileHistory._hosts;
  ir(1); ir(0); ir(1);
  ok('el cuerpo es SIEMPRE el mismo elemento',
     cuerpos.every(h => h === cuerpos[0]), cuerpos.length + ' pintadas');
  ok('y sigue dentro del documento', host.contains(cuerpos[0]));
}

console.log('\nun detalle esconde el segmentado');
{
  const { w, host } = pantalla();
  host.querySelectorAll('#moSeg button')[2].click();
  ok('con la lista, el segmentado esta', !!host.querySelector('#moSeg'));

  // La seccion abre el detalle y avisa, igual que la de verdad.
  // Esto es lo que fallaba: pintaba dentro y nadie repintaba el marco.
  w.BarStockMobileInvoices.abrirDetalle();
  ok('dentro de una factura, no', !host.querySelector('#moSeg'));
  ok('y sin montar la seccion otra vez',
     w.BarStockMobileInvoices._pintadas === 1,
     w.BarStockMobileInvoices._pintadas + ' montajes');

  // Y el gesto del borde cierra el detalle, no salta de seccion.
  const r = def_de(host).atras(host, true);
  ok('el gesto cierra el detalle', r === true && !w.BarStockMobileInvoices._dentro);
  ok('y el segmentado vuelve', !!host.querySelector('#moSeg'));
  ok('sin cambiar de seccion',
     host.querySelectorAll('#moSeg button')[2].classList.contains('on'));
}

console.log('\nel header al hacer scroll, como en Inventory');
{
  // Axel, 2026-11-09: "el mismo concepto de inventory para orders". Al
  // bajar, "Orders" pasa al header y las pestanas se quedan pegadas
  // debajo, con el desenfoque progresivo. Lo hace band-dock.js; aqui se
  // comprueba que la pantalla esta armada para eso y que se lo pide.
  const { w, host } = pantalla();
  const pedidos = [];
  w.BarStockBandDock = { enganchar: (o) => pedidos.push(o) };
  host.querySelectorAll('#moSeg button')[2].click();        // repinta el marco
  const sc = host.querySelector('#moScroll'), peg = host.querySelector('#moPeg');
  ok('todo va dentro de una lista con su propio scroll', !!sc && sc.contains(host.querySelector('#moCuerpo')));
  // Un sticky solo se pega mientras dura su PADRE. Si las pestanas
  // colgaran de la cabecera, se irian con ella en cuanto pasara.
  ok('las pestanas cuelgan directamente de esa lista', !!peg && peg.parentElement === sc && !!peg.querySelector('#moSeg'));
  // Y son lo PRIMERO de la lista: sin nada encima que se vaya, entran
  // ya pegadas bajo el header (Axel, 2026-11-12: "la misma historia
  // para orders", la de Inventory).
  ok('las pestanas son lo primero de la lista', sc.firstElementChild === peg);
  const u = pedidos[pedidos.length - 1];
  ok('se lo pide a band-dock: lista, bloque y nombre, acoplada desde el principio',
     !!u && u.pantalla === host && u.scroll === sc && u.pegado === peg && u.nombre === 'Orders' && u.siempre === true && !u.titulo,
     u && JSON.stringify({ nombre: u.nombre, siempre: u.siempre, titulo: !!u.titulo }));

  // En Sent, la fila del buscador y los filtros la pinta la seccion
  // dentro del cuerpo. Tambien se queda pegada (Axel, 2026-11-09): se
  // le pasa a band-dock como funcion, porque la seccion se pinta
  // despues y por su cuenta.
  ok('le pasa como encontrar la fila de la seccion', !!u && typeof u.tambien === 'function');
  const cuerpo = host.querySelector('#moCuerpo');
  ok('sin fila en la seccion, nada', u.tambien() === null);
  const fila = w.document.createElement('div'); fila.className = 'm-inv-bar2';
  cuerpo.insertBefore(fila, cuerpo.firstChild);
  ok('con la fila de buscador y filtros arriba del cuerpo, esa', u.tambien() === fila);
  fila.remove();

  // Dentro de un detalle no hay pestanas ni titulo: el header se queda
  // con el logo. Se dice con el nombre vacio.
  w.BarStockMobileInvoices.abrirDetalle();
  const d = pedidos[pedidos.length - 1];
  ok('dentro de un detalle, sin nombre: el header conserva el logo', !!d && d.nombre === '' && d.scroll === sc);
  // Con `siempre` en un detalle, el logo se apagaria aunque no haya
  // nombre que poner en su sitio.
  ok('y sin acoplar a la fuerza', !d.siempre);
  ok('y el cuerpo sigue siendo el mismo elemento', sc.contains(host.querySelector('#moCuerpo')));
}

console.log('\nentrar por la pestana arranca en Open');
{
  const { w, host, def } = pantalla();
  host.querySelectorAll('#moSeg button')[1].click();
  ok('estabas en Sent', host.querySelectorAll('#moSeg button')[1].classList.contains('on'));
  def.show(host);
  ok('al reentrar, Open', host.querySelector('#moSeg button').classList.contains('on'));

  // Salvo que alguien pida una seccion concreta — la tarjeta del Home
  // lleva a las facturas.
  w.BarStockMobile.ir = () => def.show(host);
  w.BarStockMobileOrders.abrirSeccion('inv');
  ok('abrirSeccion manda a Invoices',
     host.querySelectorAll('#moSeg button')[2].classList.contains('on'));
}

console.log('\nla revision ensena que sale y a quien');
{
  const { w, host } = pantalla();
  await revisar(host, 'SOUTHERN');

  ok('es otra pantalla', /Review the order/i.test(host.textContent));
  // El chevron ya no lleva etiqueta visible; el destino vive en el
  // `aria-label`, que es lo que oye un lector de pantalla.
  ok('con el proveedor en el camino de vuelta',
     /SOUTHERN/.test(host.querySelector('#mAtras').getAttribute('aria-label')),
     host.querySelector('#mAtras').getAttribute('aria-label'));
  ok('ensena las lineas', host.querySelectorAll('.m-rev-l').length === 1);
  ok('con el importe de la linea', /\$28/.test(host.querySelector('.m-rev-l').textContent));

  // AQUI NO SE EDITA. Una pantalla que muestra y a la vez deja cambiar
  // no es una revision: es la anterior otra vez.
  ok('y sin nada que tocar',
     !host.querySelector('.m-rev-list input') &&
     !host.querySelector('.m-rev-list button'));

  // Los destinatarios salen de vendor_defaults, partidos por comas
  // igual que los parte el escritorio.
  const chips = Array.from(host.querySelectorAll('.m-rev-chip:not(.m-rev-add)'))
    .map(c => c.textContent.trim());
  eq('trae los correos guardados', chips, ['orders@southern.com', 'pedro@southern.com']);
}

console.log('\nlos destinatarios se tocan sin ir a Ajustes');
{
  const { host } = pantalla();
  await revisar(host, 'SOUTHERN');

  host.querySelector('[data-quitar="1"]').click();
  ok('quitar uno lo quita',
     host.querySelectorAll('.m-rev-chip:not(.m-rev-add)').length === 1);

  // En el teléfono, UN solo Add (Axel, 2026-12-21, lámina "Review the
  // order · without repeats"): sin la ficha "+ Add", el campo siempre a
  // la vista, y su Add apagado mientras está vacío.
  ok('sin la ficha + Add en el telefono', !host.querySelector('#mrAdd'));
  ok('el campo de correo, a la vista', !host.querySelector('#mrNuevo').hidden);
  ok('su Add nace apagado', host.querySelector('#mrOk').disabled);
  const escribe = (t) => {
    const inp = host.querySelector('#mrMail');
    inp.value = t;
    inp.dispatchEvent(new inp.ownerDocument.defaultView.Event('input'));
  };
  escribe('no-es-un-correo');
  ok('   y se enciende al escribir', !host.querySelector('#mrOk').disabled);
  host.querySelector('#mrOk').click();
  ok('una direccion mala no entra',
     host.querySelectorAll('.m-rev-chip:not(.m-rev-add)').length === 1);

  escribe('nuevo@southern.com');
  host.querySelector('#mrOk').click();
  const chips = Array.from(host.querySelectorAll('.m-rev-chip:not(.m-rev-add)'))
    .map(c => c.textContent.trim());
  eq('una buena si', chips, ['orders@southern.com', 'nuevo@southern.com']);
}

console.log('\nla revision en el telefono, sin nada repetido');
{
  const { w, host } = pantalla();
  const banda = {};
  w.BarStockMobile.enBanda = (t, sub, aviso) => { banda.t = t; banda.sub = sub; banda.aviso = aviso; return true; };
  w.BarStockMobile.alVolverBanda = (fn) => { banda.atras = fn; };
  // Con banda, el detalle lleva "Review and send" fijo (#moSend), no el
  // botón de la página.
  abrir(host, 'SOUTHERN');
  host.querySelector('#moSend').click();
  await esperar(10);
  ok('el proveedor en la banda', banda.t === 'SOUTHERN', banda.t);
  ok('   con el total, las lineas y las botellas', /\$/.test(banda.sub) && /1 line\b/.test(banda.sub) && /bottles/.test(banda.sub), banda.sub);
  ok('la pagina no repite el titulo ni el total', !/Review the order/.test(host.textContent) && !host.querySelector('.m-cab, #mAtras, .m-ord-tot'));
  ok('un solo atras: el de la banda', typeof banda.atras === 'function');
  const go = host.querySelectorAll('.m-rev-go');
  ok('Place & send, uno solo', go.length === 1 && /Place & send/.test(go[0].textContent));
  ok('   fuera de la tarjeta, fijo abajo', go[0].classList.contains('m-rev-fijo') && !go[0].closest('.m-rev-enviar'));
  ok('   con su hueco para que la lista pase por debajo', !!host.querySelector('.m-tx-hueco'));
  banda.atras();
  ok('el atras de la banda vuelve al proveedor', !/You are ordering/i.test(host.textContent) && !!host.querySelector('#moList'));
}

console.log('\nla nota para el proveedor');
{
  // Va en el correo, arriba, en ambar. NO en el PDF ni en la orden
  // guardada (History): Axel lo pidio asi. Se llama vendorNote porque
  // `note` ya es la etiqueta de una orden rapida, que si se guarda.
  const { w, host } = pantalla();
  await revisar(host, 'SOUTHERN');
  ok('hay un boton para anadirla', !!host.querySelector('#mrNotaAdd'));
  ok('y el campo nace cerrado: casi siempre va vacia', !host.querySelector('#mrNota'));
  host.querySelector('#mrNotaAdd').click();
  const t = host.querySelector('#mrNota');
  ok('al pulsarlo se abre el campo', !!t);
  ok('y el boton se va', !host.querySelector('#mrNotaAdd'));
  t.value = 'Deliver before Thursday.';
  t.dispatchEvent(new w.Event('input'));
  // Quitar un destinatario repinta la tarjeta entera: la nota no se
  // puede perder en el camino.
  host.querySelector('[data-quitar="1"]').click();
  ok('sobrevive a un repintado', host.querySelector('#mrNota') && host.querySelector('#mrNota').value === 'Deliver before Thursday.',
     host.querySelector('#mrNota') && host.querySelector('#mrNota').value);
  ok('a 16px o mas en el telefono (o Safari hace zoom)', /m-rev-nota/.test(host.querySelector('#mrNota').className));
  host.querySelector('.m-rev-go').click();
  await esperar(TODO_EL_PROCESO);
  const c = (w.__enviados[0] || {}).cuerpo || {};
  ok('va en el correo', c.vendorNote === 'Deliver before Thursday.', JSON.stringify(c.vendorNote));
  ok('no en la orden guardada (History)', w.__guardadas[0] && !JSON.stringify(w.__guardadas[0]).includes('Thursday'));
  ok('ni en el PDF', !JSON.stringify(w.__pdfPedidos).includes('Thursday'));

  host.querySelector('#mrDone').click();
  await revisar(host, 'PEQUENO');
  ok('la siguiente orden empieza sin nota', !host.querySelector('#mrNota') && !!host.querySelector('#mrNotaAdd'));

  // History reenvia por el mismo camino, con sus destinatarios: ahi no
  // hay nota que mandar, y no puede colarse la de la pantalla.
  host.querySelector('#mrNotaAdd').click();
  host.querySelector('#mrNota').value = 'Esta no.';
  host.querySelector('#mrNota').dispatchEvent(new w.Event('input'));
  w.__enviados = [];
  await w.BarStockMobileOrders.enviarCorreo({ vendor: 'SOUTHERN', items: [{ item: "Tito's", finalOrder: 2 }], totalUnits: 2 }, ['a@southern.com']);
  ok('el reenvio de History no lleva nota', w.__enviados[0] && !w.__enviados[0].cuerpo.vendorNote,
     JSON.stringify(w.__enviados[0] && w.__enviados[0].cuerpo.vendorNote));
}

{
  // Vacia o de puros espacios no se manda.
  const { w, host } = pantalla();
  await revisar(host, 'SOUTHERN');
  host.querySelector('#mrNotaAdd').click();
  host.querySelector('#mrNota').value = '   ';
  host.querySelector('#mrNota').dispatchEvent(new w.Event('input'));
  host.querySelector('.m-rev-go').click();
  await esperar(TODO_EL_PROCESO);
  ok('una nota en blanco no viaja', w.__enviados[0] && !('vendorNote' in w.__enviados[0].cuerpo));
}

console.log('\nsin destinatario no se puede colocar');
{
  const { host } = pantalla();
  await revisar(host, 'PEQUENO');   // este no tiene correo guardado
  ok('el boton nace apagado', host.querySelector('.m-rev-go').disabled);
  ok('y dice por que', /add at least one address/i.test(host.textContent));
}

console.log('\ncolocar guarda por el mismo camino que el escritorio');
{
  const { w, host } = pantalla();
  await revisar(host, 'SOUTHERN');
  host.querySelector('.m-rev-go').click();
  await esperar(TODO_EL_PROCESO);

  ok('se guardo una orden', w.__guardadas.length === 1, String(w.__guardadas.length));
  const o = w.__guardadas[0];
  ok('con su proveedor', o && o.vendor === 'SOUTHERN');
  ok('y sus lineas', o && o.items.length === 1);
  ok('con las unidades contadas', o && o.totalUnits === 2, String(o && o.totalUnits));
  // LOOP sale por CSV y el resto por imagen, como en el escritorio.
  ok('y el tipo de exportacion del escritorio', o && o.exportType === 'vendor_jpg');

  // Releer de la nube es lo que hace que las lineas desaparezcan de
  // Ordering. Sin esto la orden esta puesta y la pantalla no se entera.
  ok('se relee la verdad desde la nube', w.__recargado === 1);

  // Una orden del ciclo SI entrena la prediccion de pares. Va junto a
  // la prueba de que la rapida no lo hace: separar los dos casos es
  // como se nota si un dia se apaga de mas.
  ok('y entrena la prediccion de pares', w.__snapshot.length === 1,
     JSON.stringify(w.__snapshot));
}

console.log('\ny despues manda el correo con el PDF adjunto');
{
  const { w, host } = pantalla();
  await revisar(host, 'SOUTHERN');
  host.querySelector('.m-rev-go').click();
  await esperar(TODO_EL_PROCESO);

  ok('se pidio UN pdf', w.__pdfPedidos.length === 1);
  // El del escritorio. Dos generadores = dos pedidos distintos segun
  // desde donde se mando.
  ok('al generador del escritorio', w.__pdfPedidos[0].vendor === 'SOUTHERN');
  // La orden que se manda es la que se guardó, con su número (Axel,
  // 2026-12-28: salían sin él). El resto, en test-numero-de-orden.js.
  ok('con el numero que dio la nube', w.__pdfPedidos[0].resumen.poNumber === 'CT-0257',
     w.__pdfPedidos[0].resumen.poNumber);

  ok('se llamo al endpoint de siempre', w.__enviados.length === 1 &&
     /\/api\/send-order$/.test(w.__enviados[0].url), (w.__enviados[0] || {}).url);
  const c = w.__enviados[0].cuerpo;
  eq('a los destinatarios de la pantalla', c.to,
     ['orders@southern.com', 'pedro@southern.com']);
  ok('con el PDF adjunto', !!c.pdfBase64, String(c.pdfBase64).slice(0, 10));
  ok('y nombre de archivo con fecha', /southern_order_\d{4}-\d{2}-\d{2}\.pdf/.test(c.filename),
     c.filename);
  ok('con el perfil de quien lo manda', c.senderEmail === 'axel@wjm.com');

  // ── Y LO DICE, y se queda dicho ──────────────────────────────────
  //
  // Antes salia un aviso efimero y la pantalla se cerraba sola hacia
  // la lista. Con el correo ya en la bandeja del proveedor, eso se lee
  // igual que un fallo: hiciste todo bien y nadie te lo confirmo.
  ok('se queda una confirmacion en pantalla',
     /sent to/i.test(host.textContent), host.textContent.slice(0, 90));
  ok('con a quien fue', /orders@southern\.com/.test(host.textContent));
  ok('y con lo que iba dentro', /\$28|2 bottles/i.test(host.textContent));
  ok('sin volver solo a la lista', !host.querySelector('.m-ordv'));

  // Salir lo decide el usuario.
  host.querySelector('#mrDone').click();
  ok('y al pulsar Done si vuelve al resumen', !!host.querySelector('.m-ordv'));
}

console.log('\nno saber NO es lo mismo que fallar');
{
  // El caso real: el PDF sube lento, la peticion llega, el correo SALE
  // y la respuesta se pierde o vuelve como una pagina de error del
  // gateway. Decir "no salio" cuando el proveedor ya lo tiene hace que
  // lo mandes dos veces.
  const { w, host } = pantalla();
  const err = console.error; console.error = () => {};
  w.fetch = global.fetch = async (url, opts) => {
    w.__enviados.push({ url: String(url), cuerpo: JSON.parse((opts && opts.body) || '{}') });
    return { status: 504, json: async () => { throw new Error('not json'); } };
  };
  await revisar(host, 'SOUTHERN');
  host.querySelector('.m-rev-go').click();
  await esperar(TODO_EL_PROCESO);

  ok('la orden se guardo', w.__guardadas.length === 1);
  ok('no afirma que no salio', !/did not go out/i.test(host.textContent));
  ok('dice que no pudo confirmarlo',
     /could not confirm/i.test(host.textContent), host.textContent.slice(0, 140));
  ok('y sugiere mirar antes de reenviar', /check your inbox/i.test(host.textContent));
  ok('el boton avisa de lo que hace',
     /again anyway/i.test(host.querySelector('.m-rev-go').textContent));
  console.error = err;
}

console.log('\nsi el servidor dice que NO, eso si es un fallo');
{
  const { w, host } = pantalla();
  w.__fallarCorreo = true;
  const err = console.error; console.error = () => {};
  await revisar(host, 'SOUTHERN');
  host.querySelector('.m-rev-go').click();
  await esperar(TODO_EL_PROCESO);

  // Lo que NO puede pasar: que parezca que no se hizo nada.
  ok('la orden se guardo igual', w.__guardadas.length === 1);
  ok('y la pantalla lo dice con todas las letras',
     /the order is placed/i.test(host.textContent), host.textContent.slice(0, 120));
  ok('sin volver al resumen', !host.querySelector('.m-ordv'));
  ok('el boton pasa a reintentar el envio',
     /try sending again/i.test(host.querySelector('.m-rev-go').textContent));

  // Y reintentar manda el correo SIN volver a guardar: si guardara,
  // quedarian dos ordenes al mismo proveedor.
  w.__fallarCorreo = false;
  host.querySelector('.m-rev-go').click();
  await esperar(TODO_EL_PROCESO);
  ok('reintentar no crea una segunda orden', w.__guardadas.length === 1,
     String(w.__guardadas.length));
  ok('pero si vuelve a mandar', w.__enviados.length === 2, String(w.__enviados.length));
  console.error = err;
}

console.log('\nguardar la libreta NO borra el resto de la ficha');
{
  const { w, host } = pantalla();
  await revisar(host, 'SOUTHERN');
  host.querySelector('.m-rev-go').click();
  await esperar(TODO_EL_PROCESO);

  const g = w.__guardadosDef[0];
  ok('se guardaron los destinatarios', !!g && g.v === 'SOUTHERN');
  // `saveDefaults` escribe el registro ENTERO. Mandar solo el correo
  // borraria el numero de cuenta y el rep.
  ok('y el numero de cuenta sigue ahi', !!g && g.f.account_number === '44821',
     JSON.stringify(g && g.f));
  ok('y el rep tambien', !!g && g.f.rep_name === 'Pedro Morales');
  ok('con el correo actualizado',
     !!g && g.f.vendor_email === 'orders@southern.com, pedro@southern.com');
}

console.log('\nsi la nube falla, la orden NO esta colocada');
{
  const { w, host } = pantalla();
  w.__fallarGuardado = true;
  // El modulo escribe el error en consola, y aqui ESE error es lo que
  // se esta probando: se calla para que el informe se lea.
  const err = console.error; console.error = () => {};
  await revisar(host, 'SOUTHERN');
  host.querySelector('.m-rev-go').click();
  await esperar(TODO_EL_PROCESO);

  ok('no se guardo nada', w.__guardadas.length === 0);
  ok('no se releyo nada', w.__recargado === 0);
  // Decirlo con todas las letras. Creer que si acaba en dos ordenes al
  // mismo proveedor.
  ok('lo dice', w.__toasts.some(t => /could not place/i.test(t)), w.__toasts.join(' | '));
  ok('y te deja donde estabas, para reintentar',
     /Review the order/i.test(host.textContent));
  ok('con el boton otra vez vivo', !host.querySelector('.m-rev-go').disabled);
  console.error = err;
}

console.log('\nla revision no se queda pegada');
{
  const { host, def } = pantalla();
  await revisar(host, 'SOUTHERN');
  ok('estabas revisando', /Review the order/i.test(host.textContent));

  // Atras va un escalon, no dos: de la revision a las lineas.
  def.atras(host, true);
  ok('atras lleva a las lineas, no al resumen',
     !/Review the order/i.test(host.textContent) && !!host.querySelector('.m-ord-enviar'));

  // Y volver a entrar a Ordenes nunca cae en una confirmacion.
  // `atras` nos dejo en el detalle, asi que primero al resumen.
  def.atras(host, true);
  await revisar(host, 'SOUTHERN');
  def.show(host);
  ok('y al reentrar se empieza por el resumen',
     !/Review the order/i.test(host.textContent) && !!host.querySelector('.m-ordv'));
}

console.log('\nun borrador de Quick order usa ESTA revision, no otra');
{
  // ── Por que esto se prueba aqui ──────────────────────────────────
  //
  // Quick order no tiene pantalla de enviar: manda su borrador a esta
  // y se reusa todo —los destinatarios, el PDF, los tres pasos, la
  // diferencia entre rechazo y duda—. Si en vez de reusarla se hubiera
  // escrito una segunda, todo eso habria que volver a aprenderlo, y la
  // lista de lo que ya nos fallo es larga.
  const { w, host, def } = pantalla();
  w.BarStockMobile.ir = () => def.show(host);

  // Una botella de un proveedor que NO tiene nada pendiente: una
  // orden rapida no sale del ciclo, y la revision tenia que dejar de
  // consultar `proveedores()` justo por esto.
  const linea = {
    code: '', item: 'Fernet Branca', vendor: 'SOUTHERN',
    onHand: 0, suggested: 0, value: 31.5,
    qty: 4, toOrder: 4, orderOverride: 4, finalOrder: 4, quickOrder: true
  };
  ok('acepta el borrador',
     w.BarStockMobileOrders.revisarBorrador(
       { nombre: 'SOUTHERN', filas: [linea], nota: 'Quick Order' }) === true);

  ok('y entra directo a la revision', /Review the order/i.test(host.textContent));
  ok('con la botella del borrador', /Fernet Branca/.test(host.textContent));
  ok('y su importe', /\$126/.test(host.textContent), '4 × 31.50');

  // Atras vuelve a Quick order, NO a las lineas pendientes de
  // SOUTHERN: esas son otra orden, y ahi se perderia lo teclado.
  w.__ido = [];
  // Se devuelve el `ir` que apunta: el de arriba se cambio para poder
  // simular la navegacion a Orders, y aqui lo que interesa es a donde
  // se pide ir.
  w.BarStockMobile.ir = (id) => { w.__ido.push(String(id)); };
  def.atras(host, true);
  ok('atras lleva a Quick order', w.__ido.join(',') === 'quick', w.__ido.join(','));

  // Y la orden que se guarda lleva las marcas de rapida.
  const b = pantalla();
  b.w.BarStockMobile.ir = () => b.def.show(b.host);
  b.w.BarStockMobileOrders.revisarBorrador(
    { nombre: 'SOUTHERN', filas: [linea], nota: 'Store run' });
  await esperar(0);
  b.host.querySelector('.m-rev-go').click();
  await esperar(TODO_EL_PROCESO);

  const o = b.w.__guardadas[0];
  ok('se guardo', !!o);
  ok('marcada como rapida', !!o && o.quickOrder === true);
  ok('con su nota', !!o && o.note === 'Store run', o && o.note);
  ok('y el correo salio igual que en cualquier otra',
     b.w.__enviados.length === 1 && b.w.__pdfPedidos.length === 1);
  // Lo comprado en la tienda suma a lo pedido de su semana (Axel,
  // 2026-12-11): lo que entra se consume, y sin sumarlo Pour·IQ contaba
  // de menos justo eso. Antes no se apuntaba; ahora sí, aquí y en el
  // escritorio, marcado como compra de tienda y con su fecha.
  const op = (b.w.__snapOpts || [])[0];
  ok('cuenta como consumo, a la semana en que se compro',
     (b.w.__snapshot || []).length === 1 && !!op && op.tienda === true && !!op.cuando,
     JSON.stringify([b.w.__snapshot, b.w.__snapOpts]));
}

// Sin el permiso "Money" (Axel, 2026-12-03, lámina A: "solo botellas en la
// orden"; el precio de cada botella se queda).
console.log('\nsin Money: la orden en botellas');
{
  const { w, host, def } = pantalla();
  w.BarStockGuest = { puede: (k) => k !== 'ver_dinero' };
  def.show(host);
  await esperar(5);
  const sur = Array.from(host.querySelectorAll('.m-ordv')).find(x => /SOUTHERN/.test(x.textContent));
  ok('el total del proveedor, en botellas', /2 btl/.test(sur.textContent) && !/\$/.test(sur.textContent), sur.textContent.replace(/\s+/g, ' '));
  abrir(host, 'SOUTHERN');
  await esperar(5);
  const linea = host.querySelector('.m-ord-l');
  ok('cada línea conserva su precio por botella', /\$\d+ each/.test(linea.textContent), linea.textContent.replace(/\s+/g, ' '));
  ok('   pero no el total de la línea', Array.from(host.querySelectorAll('.m-ord-l-t')).every(e => !/\$/.test(e.textContent)));
  host.querySelector('.m-ord-enviar').click();
  await esperar(10);
  const d = host.querySelector('.m-cab-d');
  ok('la revisión: el total en botellas', !!d && /btl/.test(d.textContent) && !/\$/.test(d.textContent), d && d.textContent.replace(/\s+/g, ' '));
  ok('   y cada línea con su precio por botella, no su total', Array.from(host.querySelectorAll('.m-rev-l .v')).every(e => /each|no price/.test(e.textContent)), Array.from(host.querySelectorAll('.m-rev-l .v')).map(e => e.textContent).join('|'));
  delete w.BarStockGuest;
}

console.log('\n' + (falla ? falla + ' fallos' : 'todo bien') +
  '   ·   ' + (pasa + falla) + ' comprobaciones');
process.exit(falla ? 1 : 0);

})();
