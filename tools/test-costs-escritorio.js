/*
 * ── Reports › Costs en el escritorio, con el diseño nuevo (Axel,
 *    2026-12-12: "primero deberías empezar por el cost de escritorio con
 *    el diseño nuevo") ────────────────────────────────────────────────
 *
 * src/desk-costs.js enseña en el escritorio lo mismo que Costs del
 * teléfono (mobile-costs.js), con la forma de los reportes del escritorio.
 * Lo que no puede pasar:
 *
 *   1. Que el escritorio calcule o guarde por su cuenta: los datos, la
 *      semana en revisión y el aprobar son los de mobile-costs.
 *   2. Que se guarde antes de aprobar, o dos veces la misma semana.
 *   3. Que lo que él escriba en la revisión del escritorio no sea lo que
 *      ve el teléfono (y al revés).
 *   4. Que se pierda algo del Cost Report de siempre: sigue en la misma
 *      sección (⋯ › Classic report), con PDF y Email para una semana.
 *   5. Que los periodos de 4 semanas guardados a mano desaparezcan.
 *   6. Que se toque Realtime.
 *
 *   node tools/test-costs-escritorio.js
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
const esperar = (ms) => new Promise(r => setTimeout(r, ms || 0));

const LOC = '11111111-1111-1111-1111-111111111111';
// ── Una semana de Crown en pequeño: Nov 30 – Dec 6 ──────────────────────
const TIPOS = { P1: 'LIQUOR', P2: 'WINE', P3: 'LIQUOR', P4: 'LIQUOR' };   // P5 es comida: no viene
const ENLACES = [{ product_id: 'P1', item_name: "Tito's Vodka" }, { product_id: 'P2', item_name: 'Cab Sauv' }, { product_id: 'P3', item_name: 'Jameson' }];
const ORDENES = [
  { id: 'o1', vendor: 'LOOP', status: 'sent', created_at: '2026-11-29T15:00:00Z' },
  { id: 'o2', vendor: 'SOUTHERN', status: 'sent', created_at: '2026-11-30T15:00:00Z' },
  // Jameson se pidió a Breakthru en noviembre: fuera de la ventana de 10 días.
  { id: 'o3', vendor: 'BREAKTHRU', status: 'sent', created_at: '2026-11-10T15:00:00Z' },
  // Una cancelada con Jameson dentro de la ventana: no compró nada.
  { id: 'o4', vendor: 'BREAKTHRU', status: 'cancelled', created_at: '2026-12-02T15:00:00Z' }
];
const ITEMS = [
  { vendor_order_id: 'o1', item_name: "TITO'S VODKA" }, { vendor_order_id: 'o2', item_name: 'Cab Sauv' },
  { vendor_order_id: 'o3', item_name: 'Jameson' }, { vendor_order_id: 'o4', item_name: 'Jameson' }
];
const FACTURA_ORDEN = [{ order_id: 'inv-A', vendor_order_id: 'o1' }];
const L = (order_id, line_no, invoice_date, vendor_name, product_id, line_price, vendor_item_name) =>
  ({ order_id, line_no, invoice_date, vendor_name, product_id, line_price, vendor_item_name: vendor_item_name || product_id });
const LINEAS = [
  L('inv-A', 1, '2026-12-01', 'Fine Wine & Good Spirits', 'P1', 100),
  L('inv-A', 2, '2026-12-01', 'Fine Wine & Good Spirits', 'P5', 20),              // comida: no cuenta
  L('inv-B', 1, '2026-12-02', 'PLCB', 'P2', 80),                                   // casa con Southern por el producto
  L('inv-B', 2, '2026-12-02', 'PLCB', 'P3', 30),                                   // sin orden: hereda Southern
  L('inv-C', 1, '2026-12-03', 'PLCB', 'P3', 50),                                   // sin orden, proveedor de bebida
  L('inv-D', 1, '2026-12-05', 'Whole Foods', 'P4', 32.97, 'Strawberries, Fresh'),  // LIQUOR mal puesto
  L('inv-E', 1, '2026-12-04', 'McKenzie Brew House - GFS - Internal Transfers', 'P1', -60)   // mandado
];
const HISTORIA = [
  { vendor_name: 'PLCB', product_id: 'P2', line_price: 500 }, { vendor_name: 'PLCB', product_id: 'P3', line_price: 500 },
  { vendor_name: 'PLCB', product_id: 'P5', line_price: 10 },
  { vendor_name: 'Whole Foods', product_id: 'P4', line_price: 33 }, { vendor_name: 'Whole Foods', product_id: 'P5', line_price: 900 },
  { vendor_name: 'Fine Wine & Good Spirits', product_id: 'P1', line_price: 900 }
];
const dia = (net, gross, extra) => ({ cats: Object.assign({
  Wine: gross == null ? { net: net[0] } : { net: net[0], gross: gross[0] },
  Liquor: gross == null ? { net: net[1] } : { net: net[1], gross: gross[1] },
  'Banquet Beverage': { net: 500, gross: 500 }, Food: { net: 900, gross: 950 } }, extra || {}) });
const DIAS = [
  { business_date: '2026-11-30', totals: dia([90, 180], [100, 200]) },
  { business_date: '2026-12-01', totals: dia([50, 70]) },                          // guardado antes de `gross`
  { business_date: '2026-12-02', totals: dia([9, 18], [10, 20]) },
  { business_date: '2026-12-03', totals: dia([9, 18], [10, 20]) },
  { business_date: '2026-12-04', totals: dia([9, 18], [10, 20]) },
  { business_date: '2026-12-05', totals: dia([9, 18], [10, 20]) }
  // Dec 6: Toast no cargó
];

const GUARDADAS = [
  { id: 'r1', period_from: '2026-08-17', period_to: '2026-08-23', total_wine: 1872.32, total_liquor: 3703.25, wine_sales: 5673.87, liquor_sales: 16489.14, wine_target: '24', liquor_target: '15', vendors: [{ name: 'SOUTHERN', wine: 100, liquor: 200 }], created_at: '2026-08-24T14:00:00Z' },
  { id: 'r2', period_from: '2026-08-24', period_to: '2026-08-30', total_wine: 1288.55, total_liquor: 1681.31, wine_sales: 5101.94, liquor_sales: 12211.01, wine_target: '24', liquor_target: '15', vendors: [], created_at: '2026-08-31T14:00:00Z' },
  { id: 'r3', period_from: '2026-08-31', period_to: '2026-09-06', total_wine: 1390.11, total_liquor: 2806.89, wine_sales: 4121.26, liquor_sales: 13892.99, wine_target: '24', liquor_target: '15', vendors: [{ name: 'LOOP / PLCB', wine: 0, liquor: 1931.58 }], created_at: '2026-09-07T14:00:00Z' },
  // Un periodo de 4 semanas: no va en las barras semanales.
  { id: 'r4', period_from: '2026-08-10', period_to: '2026-09-06', total_wine: 1, total_liquor: 1, wine_sales: 1, liquor_sales: 1, wine_target: '24', liquor_target: '15', vendors: [], created_at: '2026-09-07T14:00:00Z' }
];


// El escritorio en pequeño: la sección del Cost Report con su formulario
// de siempre, un header que guarda lo que la sección registra, y body.dk.
async function escritorio(o) {
  o = o || {};
  const dom = new JSDOM('<!doctype html><html><head></head><body class="dk"><div class="wrap">' +
    '<div class="card section-card cr-section" id="costReportSection"><div class="cr-viejo"><input id="crPeriodFrom" value=""><button id="crSave">Save</button></div></div>' +
    '</div></body></html>', { url: 'https://x.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.console = { log() {}, warn() {}, error() {} };
  w.scrollTo = () => {};
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://sb.test', SUPABASE_KEY: 'k', ACCOUNT_ID: 'wjm', LOCATION_NAME: 'The Crown Tavern' };
  w.BarStockGuest = { puede: (k) => !(o.sin || []).includes(k) };
  w.BarStockInventoryCloud = { fetchLocationId: async () => LOC };
  w.__toasts = [];
  w.BarStockToast = { show: (t) => w.__toasts.push(t) };
  w.__pet = [];
  w.__reportes = (o.reportes || GUARDADAS).map(r => Object.assign({}, r));
  w.fetch = async (url, op) => {
    const u = String(url), m = (op && op.method) || 'GET';
    const cuerpo = op && op.body ? JSON.parse(op.body) : null;
    w.__pet.push({ url: u, metodo: m, cuerpo });
    const json = (b, st) => ({ ok: true, status: st || 200, json: async () => b, text: async () => JSON.stringify(b) });
    if (/\/locations\?/.test(u)) return json([{ id: LOC }]);
    if (/\/cost_reports/.test(u) && m === 'GET') return json(w.__reportes.slice().sort((a, b) => a.period_to < b.period_to ? 1 : -1));
    if (/\/cost_reports/.test(u) && m === 'POST') {
      const f = Object.assign({ id: 'nuevo-' + (w.__reportes.length + 1), created_at: '2026-12-12T15:00:00Z' }, cuerpo);
      w.__reportes.push(f);
      return json([f], 201);
    }
    if (/\/cost_reports/.test(u) && m === 'DELETE') {
      const id = decodeURIComponent((u.match(/id=eq\.([^&]+)/) || [])[1] || '');
      w.__reportes = w.__reportes.filter(r => String(r.id) !== id);
      return json(null, 204);
    }
    return json([]);
  };
  const entre = (ruta, campo) => {
    const a = (ruta.match(new RegExp(campo + '=gte\\.([0-9-]+)')) || [])[1] || '0000';
    const b = (ruta.match(new RegExp(campo + '=lte\\.([0-9-]+)')) || [])[1] || '9999';
    return (d) => d >= a && d <= b;
  };
  w.BarStockRest = { leerTodo: async (ruta) => {
    w.__pet.push({ url: ruta, metodo: 'GET' });
    if (o.sinDatos) return [];
    if (/^marginedge_invoice_lines/.test(ruta)) {
      if (/select=vendor_name,product_id,line_price/.test(ruta)) return HISTORIA.slice();
      const f = entre(ruta, 'invoice_date');
      return LINEAS.filter(l => f(l.invoice_date));
    }
    if (/^toast_sales_days/.test(ruta)) { const f = entre(ruta, 'business_date'); return DIAS.filter(d => f(d.business_date)); }
    if (/^marginedge_products/.test(ruta)) return Object.entries(TIPOS).map(([product_id, type]) => ({ product_id, type }));
    if (/^invoice_order_links/.test(ruta)) return FACTURA_ORDEN.slice();
    if (/^marginedge_links/.test(ruta)) return ENLACES.slice();
    if (/^vendor_orders/.test(ruta)) return ORDENES.slice();
    if (/^vendor_order_items/.test(ruta)) return ITEMS.slice();
    return [];
  } };
  // El header: lo que se registra y lo que enseña.
  w.__menu = null;
  w.BarStockDeskHeader = {
    _specs: {},
    registrar(sec, spec) { this._specs[sec] = spec; },
    refrescar() {}, abiertoMenu: () => false, cerrarMenu() {},
    vacio: () => '<span class="vacio"></span>',
    boton: (b) => '<span data-dkc="' + b.acc + '"' + (b.apagado ? ' aria-disabled="true"' : '') + '>' + b.label + '</span>',
    menu(ancla, items) { w.__menu = items; }
  };
  w.BarStockDialog = { confirmar: async (op) => { w.__confirmo = op; return o.noBorrar ? false : true; } };
  // El Cost Report de siempre: lo que usa Export.
  w.__clasico = [];
  w.BarStockCostReport = {
    _loadReport(id) { const r = w.__reportes.find(x => String(x.id) === String(id)); if (r && !o.listaVieja) w.document.getElementById('crPeriodFrom').value = r.period_from; w.__clasico.push('load:' + id); },
    _renderHistory: async () => { o.listaVieja = false; w.__clasico.push('render'); },
    generatePdf: async () => { w.__clasico.push('pdf'); }
  };
  w.openEmailCostReportModal = () => w.__clasico.push('email');
  w.bsOpenSection = (n) => { w.document.getElementById(n + 'Section').classList.add('bs-active-section'); };
  for (const f of ['src/cost-autofill.js', 'src/cost-report-cloud.js', 'src/mobile-costs.js']) w.eval(leer(f));
  w.BarStockCostAutofill._fijarHoy(o.hoy || '2026-12-12');
  w.eval(leer('src/desk-costs.js'));
  return w;
}
const sec = (w) => w.document.getElementById('costReportSection');
const caja = (w) => w.document.getElementById('dkCost');
const texto = (w) => caja(w).textContent.replace(/\s+/g, ' ');
const CAB = (w) => w.BarStockDeskHeader._specs.costReport;
async function abrir(w) {
  sec(w).classList.add('bs-active-section');
  for (let i = 0; i < 40; i++) { await esperar(5); if (/WEEK|No weeks yet|Could not/.test(texto(w))) break; }
}
const clicHeader = (w, acc, extra) => {
  const t = w.document.createElement('span'); t.dataset.dkc = acc; Object.assign(t.dataset, extra || {});
  CAB(w).alClic({ target: t }, t);
};

(async () => {
  grupo('la lista: la semana que espera, las barras y las aprobadas');
  {
    const w = await escritorio();
    prueba('se monta dentro de la sección de siempre, sin quitar nada', caja(w) && caja(w).parentNode === sec(w) && !!w.document.getElementById('crSave'));
    prueba('se registra en el header de sitios fijos', !!CAB(w));
    await abrir(w);
    const t = texto(w);
    prueba('la sección toma la forma de las pantallas', sec(w).classList.contains('dk-pantalla'));
    prueba('la semana que cerró espera revisión, en su fila ámbar', !!caja(w).querySelector('.dkx-pend[data-rev]') && /Nov 30 – Dec 6/.test(t) && /Ready to review/.test(t), t.slice(0, 300));
    prueba('arriba, Wine cost y Liquor cost de la semana que espera', /Last week · ready to review/.test(t) && /42\.1%/.test(t) && /34\.3%/.test(t), t.slice(0, 400));
    prueba('las barras (las del teléfono) con la leyenda de metas', !!caja(w).querySelector('.mk-chart') && /target 24%/.test(t) && /target 15%/.test(t));
    const filas = [...caja(w).querySelectorAll('[data-rep]')];
    prueba('las tres aprobadas, la más nueva arriba, con su palomita', filas.length === 3 && filas[0].dataset.rep === 'r3' && filas.every(f => f.querySelector('.dkx-ok')), filas.map(f => f.dataset.rep).join());
    prueba('agrupadas por mes', /September · 1 week/.test(t) && /August · 2 weeks/.test(t), t);
    prueba('el periodo de 4 semanas no sale como semana', !caja(w).querySelector('[data-rep="r4"]'));
    prueba('nada se guardó al abrir', !w.__pet.some(p => p.metodo !== 'GET'));
    prueba('las vistas Weeks · Months, con 1 en Weeks', /data-vista="semanas" class="on"/.test(CAB(w).vistas()) && /<em class="a">1<\/em>/.test(CAB(w).vistas()));
    prueba('el título es Costs', CAB(w).titulo() === 'Costs');

    clicHeader(w, 'vista', { vista: 'meses' });
    const m = texto(w);
    prueba('Months: cada mes con sus semanas sumadas', /MONTH/.test(m) && /August/.test(m) && /2 approved weeks added up/.test(m), m.slice(0, 300));
    // Agosto: vino 3160.87 / 10775.81 = 29.3 %
    prueba('el costo del mes sale de las sumas', /29\.3%/.test(m), m);
    prueba('Months: los periodos guardados a mano siguen ahí', !!caja(w).querySelector('[data-rep="r4"]') && /Longer periods saved by hand/.test(m));
    caja(w).querySelector('[data-rep="r4"]').click();
    prueba('y se abren', w.BarStockDeskCosts._estado().sel === 'r4' && /Approved/.test(texto(w)) && CAB(w).titulo()[1] === 'Aug 10 – Sep 6', JSON.stringify(CAB(w).titulo()));
  }

  grupo('una semana guardada');
  {
    const w = await escritorio();
    await abrir(w);
    caja(w).querySelector('[data-rep="r1"]').click();
    const t = texto(w);
    prueba('el título lleva a la lista', JSON.stringify(CAB(w).titulo()) === JSON.stringify([{ t: 'Costs', miga: 'lista' }, 'Aug 17 – 23']), JSON.stringify(CAB(w).titulo()));
    // vino 1872.32 / 5673.87 = 33.0 %, licor 3703.25 / 16489.14 = 22.5 %
    prueba('Approved, con Wine cost y Liquor cost', /Approved/.test(t) && /33\.0%/.test(t) && /22\.5%/.test(t), t.slice(0, 300));
    prueba('contra la meta', /9\.0 pts over your 24%/.test(t) && /7\.5 pts over your 15%/.test(t), t.slice(0, 500));
    prueba('Wine & liquor: vendido, comprado, costo, meta', !!caja(w).querySelector('.dkx-cat') && /\$5,673\.87/.test(t) && /\$1,872\.32/.test(t));
    prueba('las compras por proveedor', /Purchases/.test(t) && /SOUTHERN/.test(t) && /\$300\.00/.test(t), t);
    prueba('Week before apagado (es la primera), Week after encendido',
      /data-dkc="antes" aria-disabled/.test(CAB(w).afinar().join('')) && !/data-dkc="despues" aria-disabled/.test(CAB(w).afinar().join('')));
    clicHeader(w, 'despues');
    prueba('Week after abre la siguiente', w.BarStockDeskCosts._estado().sel === 'r2');
    clicHeader(w, 'despues'); clicHeader(w, 'despues');
    prueba('después de la última, la que espera revisión', w.BarStockDeskCosts._estado().vista === 'revision');
    clicHeader(w, 'antes');
    prueba('y de vuelta, la última aprobada', w.BarStockDeskCosts._estado().sel === 'r3');

    // Export: el PDF y el correo de siempre.
    prueba('Export, en azul', /exportar/.test(CAB(w).acciones().join('')));
    clicHeader(w, 'exportar');
    const it = (w.__menu || []).filter(x => !x.h);
    prueba('Export ofrece PDF y Email', it.map(x => x.label).join() === 'PDF,Email');
    await it[0].fn(); await esperar(5);
    prueba('el PDF carga la semana en el Cost Report y lo hace', w.__clasico.join() === 'load:r3,pdf', w.__clasico.join());
    await it[1].fn(); await esperar(5);
    prueba('el correo, igual', w.__clasico.slice(-2).join() === 'load:r3,email', w.__clasico.join());

    // ⋯
    const ex = CAB(w).extras().filter(x => !x.h).map(x => x.label);
    prueba('⋯: editar en el clásico, borrar, el clásico y leer otra vez', ex.join() === 'Edit in the classic report,Delete this week,Classic report,Read again', ex.join());
  }

  grupo('una semana aprobada después: el clásico relee su lista');
  {
    const w = await escritorio({ listaVieja: true });
    await abrir(w);
    caja(w).querySelector('[data-rep="r2"]').click();
    clicHeader(w, 'exportar');
    await w.__menu.filter(x => !x.h)[0].fn(); await esperar(5);
    prueba('lee otra vez la lista y entonces la carga', w.__clasico.join() === 'load:r2,render,load:r2,pdf', w.__clasico.join());
  }

  grupo('borrar una semana');
  {
    const w = await escritorio({ noBorrar: true });
    await abrir(w);
    caja(w).querySelector('[data-rep="r2"]').click();
    const borrar = CAB(w).extras().find(x => x.label === 'Delete this week');
    prueba('es la acción peligrosa', borrar && borrar.peligro === true);
    await borrar.fn(); await esperar(10);
    prueba('pregunta antes, en rojo', w.__confirmo && w.__confirmo.peligro === true && /Aug 24 – 30/.test(w.__confirmo.titulo));
    prueba('con Cancel no borra nada', !w.__pet.some(p => p.metodo === 'DELETE'));
  }
  {
    const w = await escritorio();
    await abrir(w);
    caja(w).querySelector('[data-rep="r2"]').click();
    await CAB(w).extras().find(x => x.label === 'Delete this week').fn();
    for (let i = 0; i < 30; i++) { await esperar(5); if (w.__toasts.length) break; }
    const d = w.__pet.filter(p => p.metodo === 'DELETE');
    prueba('con Delete, borra esa y sólo esa', d.length === 1 && /id=eq\.r2/.test(d[0].url), d.map(x => x.url).join());
    prueba('y vuelve a la lista sin ella', w.BarStockDeskCosts._estado().vista === 'semanas' && !caja(w).querySelector('[data-rep="r2"]'));
  }

  grupo('una semana sin aprobar no desaparece (Axel, 2026-12-14)');
  {
    // Lunes Dec 14: cerró Dec 7–13 y Nov 30 – Dec 6 nunca se aprobó.
    LINEAS.push(L('inv-F', 1, '2026-12-08', 'Fine Wine & Good Spirits', 'P1', 70));
    DIAS.push({ business_date: '2026-12-08', totals: dia([0, 300], [0, 300]) });
    try {
      const w = await escritorio({ hoy: '2026-12-14' });
      await abrir(w);
      const filas = [...caja(w).querySelectorAll('.dkx-pend[data-rev]')];
      prueba('las dos sin aprobar, en sus filas ámbar, la más nueva arriba', filas.length === 2 && /Dec 7 – 13/.test(filas[0].textContent) && /Nov 30 – Dec 6/.test(filas[1].textContent), filas.map(f => f.textContent.replace(/\s+/g, ' ')).join(' | '));
      prueba('la de antes marcada Not approved', /Ready to review/.test(filas[0].textContent) && /Not approved/.test(filas[1].textContent));
      prueba('Weeks dice 2', /<em class="a">2<\/em>/.test(CAB(w).vistas()));
      filas[1].click();
      prueba('abrir la de antes revisa ésa', w.BarStockDeskCosts._estado().vista === 'revision' && CAB(w).titulo()[1] === 'Nov 30 – Dec 6' && /42\.1%/.test(texto(w)), JSON.stringify(CAB(w).titulo()));
      clicHeader(w, 'despues');
      prueba('Week after: la que cerró', CAB(w).titulo()[1] === 'Dec 7 – 13', JSON.stringify(CAB(w).titulo()));
      clicHeader(w, 'antes'); clicHeader(w, 'antes');
      prueba('Week before: la última aprobada', w.BarStockDeskCosts._estado().vista === 'semana' && w.BarStockDeskCosts._estado().sel === 'r3');
      clicHeader(w, 'despues');
      caja(w).querySelector('[data-aprobar]').click();
      for (let i = 0; i < 60; i++) { await esperar(5); if (w.__toasts.length) break; }
      const c = (w.__pet.find(p => p.metodo === 'POST' && /cost_reports/.test(p.url)) || {}).cuerpo;
      prueba('aprobar guarda esa semana', c && c.period_from === '2026-11-30' && c.period_to === '2026-12-06', JSON.stringify(c || {}).slice(0, 200));
      w.BarStockDeskCosts.ir('semanas');
      const quedan = [...caja(w).querySelectorAll('.dkx-pend[data-rev]')];
      prueba('y la otra sigue esperando', quedan.length === 1 && /Dec 7 – 13/.test(quedan[0].textContent));
    } finally { LINEAS.pop(); DIAS.pop(); }
  }

  grupo('la revisión: la misma semana del teléfono');
  {
    const w = await escritorio();
    await abrir(w);
    caja(w).querySelector('[data-rev]').click();
    const t = texto(w);
    prueba('Wine cost y Liquor cost de la semana', /42\.1%/.test(t) && /34\.3%/.test(t), t.slice(0, 300));
    prueba('los proveedores con su nombre de orden y cómo facturó', /LOOP \/ PLCB/.test(t) && /SOUTHERN/.test(t) && /Billed as Fine Wine & Good Spirits/.test(t), t);
    prueba('PLCB sin orden, en ámbar', [...caja(w).querySelectorAll('.dkx-tv.am')].some(f => /PLCB/.test(f.textContent) && /no order to match/.test(f.textContent)));
    prueba('Transfers con su signo', /Transfers/.test(t) && /−\$60\.00/.test(t));
    prueba('Banquet Beverage no se enseña', !/Banquet/i.test(t));
    prueba('dice el día sin Toast, el día después del descuento y lo que quedó fuera',
      /No Toast sales for Dec 6/.test(t) && /1 day is after discounts/.test(t) && /Left out: Whole Foods · Strawberries, Fresh \$32\.97/.test(t), t.slice(-800));
    prueba('las ventas de Toast en sus campos', caja(w).querySelector('[data-campo="wineSales"]').value === '190.00' && caja(w).querySelector('[data-campo="liquorSales"]').value === '350.00');
    prueba('las metas, las del último reporte', caja(w).querySelector('[data-campo="wineTarget"]').value === '24' && caja(w).querySelector('[data-campo="liquorTarget"]').value === '15');
    const go = caja(w).querySelector('[data-aprobar]');
    prueba('Approve & save week en la barra de cristal del pie', !!go && /Approve & save week/.test(go.textContent) && !!go.closest('.dkx-pie') && go.classList.contains('dki-cr') && go.classList.contains('azul'));
    prueba('nada se guardó todavía', !w.__pet.some(p => p.metodo !== 'GET'));

    // Lo que él escribe es la semana del teléfono.
    const ly = caja(w).querySelector('[data-campo="liquorSalesLY"]');
    ly.value = '123456.55'; ly.dispatchEvent(new w.Event('change', { bubbles: true }));
    prueba('el año pasado escrito en el escritorio es el del teléfono', w.BarStockMobileCosts.revision().liquorSalesLY === 123456.55);
    const ws = caja(w).querySelector('[data-campo="wineSales"]');
    ws.value = '200'; ws.dispatchEvent(new w.Event('change', { bubbles: true }));
    prueba('las ventas escritas cambian el costo (80 / 200 = 40.0 %)', /40\.0%/.test(texto(w)) && /typed by you · Toast says \$190\.00/.test(texto(w)), texto(w).slice(0, 300));
    w.BarStockMobileCosts.fijar('wineTarget', 45);
    prueba('y lo que se cambia en el teléfono se ve aquí', caja(w).querySelector('[data-campo="wineTarget"]').value === '45' && /Under your 45% target/.test(texto(w)));
    const nt = caja(w).querySelector('[data-campo="notas"]');
    nt.value = 'Holiday party Friday'; nt.dispatchEvent(new w.Event('input', { bubbles: true }));

    caja(w).querySelector('[data-aprobar]').click();
    for (let i = 0; i < 60; i++) { await esperar(5); if (w.__toasts.length) break; }
    const posts = w.__pet.filter(p => p.metodo === 'POST' && /cost_reports/.test(p.url));
    const c = posts[0] && posts[0].cuerpo;
    prueba('aprobar guarda UNA vez, con la función del teléfono', posts.length === 1, String(posts.length));
    prueba('la semana de lunes a domingo', c && c.period_from === '2026-11-30' && c.period_to === '2026-12-06');
    prueba('compras y ventas, las revisadas', c && c.total_wine === 80 && c.total_liquor === 120 && c.wine_sales === 200 && c.liquor_sales === 350, JSON.stringify(c).slice(0, 300));
    prueba('metas en texto y el año pasado', c && c.wine_target === '45' && c.liquor_target === '15' && c.liquor_sales_ly === 123456.55);
    prueba('sus notas primero, y de dónde salió, aprobada en el escritorio',
      c && /^Holiday party Friday\n/.test(c.notes) && /sales typed on the desktop/.test(c.notes) && /approved on the desktop\./.test(c.notes), c && c.notes);
    prueba('después, la semana guardada abierta, con Approved', w.BarStockDeskCosts._estado().vista === 'semana' && /Approved/.test(texto(w)) && !caja(w).querySelector('[data-aprobar]'), texto(w).slice(0, 200));
    prueba('y ya no espera revisión', !w.BarStockMobileCosts.datos().pend);
  }

  grupo('aprobar una semana que el teléfono ya guardó');
  {
    const w = await escritorio();
    await abrir(w);
    caja(w).querySelector('[data-rev]').click();
    w.__reportes.push({ id: 'telefono', period_from: '2026-11-30', period_to: '2026-12-06', total_wine: 1, total_liquor: 1, wine_sales: 1, liquor_sales: 1, wine_target: '24', liquor_target: '15', vendors: [], created_at: '2026-12-12T14:00:00Z' });
    caja(w).querySelector('[data-aprobar]').click();
    for (let i = 0; i < 60; i++) { await esperar(5); if (w.__toasts.length) break; }
    prueba('no hay POST', !w.__pet.some(p => p.metodo === 'POST'));
    prueba('lo dice y abre la guardada', /already saved/.test(w.__toasts.join()) && w.BarStockDeskCosts._estado().sel === 'telefono', w.__toasts.join());
  }

  grupo('el Cost Report de siempre sigue en la sección');
  {
    const w = await escritorio();
    await abrir(w);
    CAB(w).extras().find(x => x.label === 'Classic report').fn();
    prueba('⋯ › Classic report lo enseña (y esconde lo nuevo)', sec(w).classList.contains('dkx-clasico') && !sec(w).classList.contains('dk-pantalla') && caja(w).innerHTML === '');
    prueba('su título dice dónde está', JSON.stringify(CAB(w).titulo()) === JSON.stringify([{ t: 'Costs', miga: 'lista' }, 'Classic report']));
    CAB(w).extras().find(x => x.label === 'Back to Costs').fn();
    prueba('y se vuelve a Costs', !sec(w).classList.contains('dkx-clasico') && !!caja(w).querySelector('[data-rev]'));
    const css = leer('styles/desk-costs.css');
    prueba('el CSS esconde el viejo sólo con lo nuevo a la vista', /#costReportSection\.bs-active-section:not\(\.dkx-clasico\) > :not\(#dkCost\) \{ display: none !important; \}/.test(css));
    prueba('y nada de esto fuera del escritorio nuevo', /^#dkCost \{ display: none; \}/m.test(css) && /body\.dk #costReportSection\.bs-active-section:not\(\.dkx-clasico\) > #dkCost \{ display: block; \}/.test(css));
  }

  grupo('Report last week del Home');
  {
    const w = await escritorio();
    w.eval('window.BarStockCostSteps = { pickPeriod: (a, b) => window.__clasico.push("pick:" + a + ":" + b), go: (n) => window.__clasico.push("go:" + n) };');
    await w.BarStockDeskCosts.abrirRevision('2026-11-30', '2026-12-06');
    prueba('abre la revisión de esa semana', sec(w).classList.contains('bs-active-section') && w.BarStockDeskCosts._estado().vista === 'revision');
  }
  {
    const w = await escritorio({ sinDatos: true, reportes: [] });
    w.eval('window.BarStockCostSteps = { pickPeriod: (a, b) => window.__clasico.push("pick:" + a + ":" + b), go: (n) => window.__clasico.push("go:" + n) };');
    await w.BarStockDeskCosts.abrirRevision('2026-11-30', '2026-12-06');
    await esperar(150);
    prueba('sin MarginEdge ni Toast, el Cost Report con la semana elegida (como antes)',
      w.BarStockDeskCosts._estado().vista === 'clasico' && w.__clasico.join() === 'pick:2026-11-30:2026-12-06,go:2', w.__clasico.join());
  }

  grupo('sin "Money" no hay Costs');
  {
    const w = await escritorio({ sin: ['ver_dinero'] });
    sec(w).classList.add('bs-active-section'); await esperar(20);
    prueba('lo dice, sin una cifra', /Costs is not in your access/.test(texto(w)) && !/\$/.test(texto(w)));
    prueba('y no lee nada', !w.__pet.some(p => /cost_reports|marginedge|toast/.test(p.url)));
  }

  grupo('una locación sin semanas');
  {
    const w = await escritorio({ sinDatos: true, reportes: [] });
    await abrir(w);
    prueba('no inventa una semana y dice dónde se escribe a mano', /No weeks yet/.test(texto(w)) && /Classic report/.test(texto(w)) && !caja(w).querySelector('[data-rev]'));
  }

  grupo('abrir otra sección no congela la app (Axel, 2026-12-12: Sales se congelaba)');
  {
    const w = await escritorio({});
    await abrir(w);
    // Lo que hace bsOpenSection: quita la marca de TODAS las secciones y
    // la pone en la nueva. Costs se cierra; luego se vuelve a "cerrar"
    // estando ya cerrada, que es lo que pasa al ir de Sales a Inventory.
    let cambios = 0;
    new w.MutationObserver((rs) => { cambios += rs.length; }).observe(sec(w), { attributes: true, attributeFilter: ['class'] });
    sec(w).classList.remove('bs-active-section');
    await esperar(30);
    sec(w).classList.remove('bs-active-section');
    await esperar(30);
    prueba('cerrada, su clase deja de cambiar (sin bucle)', cambios <= 4, cambios + ' cambios');
    prueba('y sin la forma nueva', !sec(w).classList.contains('dk-pantalla') && !sec(w).classList.contains('dkx-clasico'));
    await abrir(w);
    prueba('al volver, se pinta igual', sec(w).classList.contains('dk-pantalla') && /WEEK/.test(texto(w)));
  }

  grupo('los archivos');
  {
    const js = leer('src/desk-costs.js'), idx = leer('index.html'), hdr = leer('styles/desk-header.css'), fs2 = leer('src/focus-stats.js');
    prueba('desk-costs no escribe por su cuenta (sólo aprobarSemana y deleteReport)', !/fetch\(|method:\s*'(POST|PATCH|DELETE)'|saveReport\(/.test(js));
    prueba('Realtime no se toca', !/realtime|channel\(/i.test(js + leer('src/mobile-costs.js')));
    const pos = (f) => idx.indexOf('src/' + f);
    prueba('index carga desk-costs después de mobile-costs y cost-report, antes de desk-shell',
      pos('desk-costs.js') > pos('mobile-costs.js') && pos('desk-costs.js') > pos('cost-report.js') && pos('desk-costs.js') < pos('desk-shell.js') && pos('mobile-costs.js') > 0);
    prueba('y su CSS', /styles\/desk-costs\.css\?v=/.test(idx));
    prueba('el botón y el pie, en el cristal de todos', /#dkLoc, #dkBuscar, #dkCost\) \.dki-cr\.azul/.test(hdr) && /#dkCost \.dkx-pie,/.test(hdr));
    prueba('Report last week del Home abre la revisión en el escritorio nuevo', /BarStockDeskCosts/.test(fs2) && /abrirRevision\(from, to\)/.test(fs2));
    prueba('textos de la pantalla en inglés (sin acentos del español)', !/>[^<]*[áéíóúñ¿¡][^<]*</.test(js.replace(/\/\/.*$/gm, '')));
  }

  console.log('\n' + (mal ? mal + ' MAL de ' + (ok + mal) : 'todo bien   ·   ' + ok + ' comprobaciones'));
  process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
