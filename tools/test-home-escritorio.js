#!/usr/bin/env node
/*
 * ── El Home del escritorio (Axel, 2026-11-25, lámina H1) ─────────────
 *
 * Lo que se protege:
 *
 *   1. Los datos son los del Home del teléfono: las cifras salen de UNA
 *      función (cifras() de mobile-home) que pintan los dos, y el
 *      escritorio no calcula nada por su lado.
 *   2. Las cuatro cifras son la PRIMERA fila, en su orden, y la cuarta
 *      es Live vs count; un fallo al leerla se dice con lo que pasó.
 *   3. La tarjeta de ahora es la que la semana pone primera; el
 *      transfer va a su lado.
 *   4. Nada lleva a una pantalla que el escritorio no tiene: Running out
 *      sin "See them" ni "To buy", el transfer sin "Choose yours" ni
 *      "Change", y sin el icono de Cycle detail.
 *   5. Los botones llaman a lo de siempre (go, go2, el proveedor).
 *   6. Los reportes de la portada se MUEVEN con su id y sobreviven a cada
 *      repintado (los escribe focus-stats.js).
 *   7. No se ve con una sección abierta.
 *   8. Una pantalla del teléfono pedida en el escritorio abre su sección.
 *   9. Los colores de los tonos son variables de :root compartidas,
 *      nunca copiadas, y el orden de carga.
 *
 *   node tools/test-home-escritorio.js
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
const espera = (ms) => new Promise(r => setTimeout(r, ms || 0));

const INDEX = leer('index.html');
const MH = leer('src/mobile-home.js');
const DH = leer('src/desk-home.js');
const CSS_DH = leer('styles/desk-home.css');
const CSS_M = leer('styles/mobile-app.css');

grupo('1. Las cifras se deciden en un solo sitio');
prueba('mobile-home tiene cifras()', /function cifras\(\)/.test(MH));
prueba('el teléfono las pinta desde cifras()', /function pintarCifras[\s\S]{0,200}cifras\(\)/.test(MH));
prueba('el escritorio las recibe de cifras() por datos()', /function datos\(\)[\s\S]{0,300}cifras\(\)\.partes/.test(MH));
prueba('desk-home no lee los módulos de dinero por su cuenta',
  !/BarStockInventoryValue|BarStockSpend|\.dinero\(\)/.test(DH));
// Los precios cambiados sí se piden, pero a la función COMPARTIDA (la de
// la campana del teléfono y What came in), nunca con una cuenta propia.
prueba('los precios, con calcularPrecios/aplicarPrecios de marginedge-purchases',
  /P\.calcularPrecios\(\)/.test(DH) && /P\.aplicarPrecios\(/.test(DH) && !/marginedge_invoice_lines|unit_price/.test(DH));

// ── El escenario ────────────────────────────────────────────────────
const dom = new JSDOM(`<!doctype html><body class="dk">
<div class="bs-header card"><div class="bs-header-line3"><div class="bs-toolbar-group"><button id="importMenuBtn">Import</button></div></div></div>
<div class="wrap">
  <div id="bsFocusGrid">
    <div id="fgSub-pourIq">6 adjustments ready</div><div id="fgStats-pourIq">PI</div>
    <div id="fgSub-costReport">No report for last week</div><div id="fgStats-costReport"><button id="cta">Report last week</button></div>
    <div id="fgSub-noMatch">y</div><div id="fgStats-noMatch">NM</div>
  </div>
  <div class="card section-card" id="vendorSection"></div>
</div></body>`, { url: 'https://x.test/', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window;
const D = w.document;
Object.defineProperty(w, 'innerWidth', { value: 1440, configurable: true });

const llamadas = [];
let cards = [];
// TripleSeat (2026-11-29): lo que da mobile-home.semanaEventos. null = una
// versión sin TripleSeat: el Home de siempre.
let ts = null;
let diag = null;
const cifras = [
  { id: 'estante', k: 'On the shelf', v: '$18,420', d: 'Live now', btn: 'Details' },
  { id: 'ayer', k: 'Sold today', v: '$1,640', d: 'so far today', btn: 'Sync' },
  { id: 'gasto', k: 'Spent this cycle', v: '$6,880', d: '3 to fix', btn: 'Review', tono: 'am' }
];
let oyente = null;
const ventasPintadas = [];
w.BarStockMobileHome = {
  datos: () => ({ saludo: 'Hello, Axel', tarjetas: cards, cifras, ventas: null, tripleseat: ts }),
  // La tarjeta de Toast es la del teléfono: aquí se ve en qué caja y con
  // qué se pidió.
  ventas: (caja, repintar, opts) => { ventasPintadas.push({ caja, repintar, opts }); caja.innerHTML = '<div class="m-ts"><img class="m-ts-logo" data-logo="toast"></div>'; },
  alCambiar: (fn) => { oyente = fn; },
  vigilar: () => {},
  detalleEstante: () => llamadas.push('detalle'),
  sincronizarHoy: () => llamadas.push('sync'),
  sincronizarGasto: () => llamadas.push('syncME'),
  estadoGasto: () => gEstado,
  filasGasto: () => ({ conectada: true, filas: [
    { t: '4 invoices · 134 units', v: '$4,876' },
    { t: '1 line has no bottle', v: 'fix', am: true, que: 'fix' },
    { t: '3 prices changed', v: 'review', am: true, que: 'precios' }] }),
  alSync: (fn) => { oyenteSync = fn; },
  releerPrecios: () => llamadas.push('releer')
};
let oyenteSync = null;
let gEstado = { sincronizando: false, avance: null, error: null, precios: 3, total: 4876, desde: 'Nov 22', hace: '12 minutes ago' };
const ajustes = [];
const aplicados = [];
let precioFalla = null;
w.BarStockMarginEdgePurchases = {
  calcularPrecios: async () => {
    if (precioFalla) throw new Error(precioFalla);
    return { cambios: [
      { item: "Tito's Vodka", antes: 29, precio: 31, vendor: 'LOOP', factura: '53975', fecha: '2026-11-24' },
      { item: 'Aperol', antes: 21, precio: 20, vendor: 'Southern' },
      { item: 'Campari', antes: 26, precio: 27.5, vendor: 'Southern' }] };
  },
  aplicarPrecios: async (cambios, avisar) => {
    cambios.forEach((c, i) => { aplicados.push(c.item); if (avisar) avisar(i + 1, cambios.length); });
    return { ok: cambios.length, problemas: [] };
  }
};
w.BarStockInventoryRealtime = { recargar: async () => { llamadas.push('recargar'); } };
w.openSettingsModal = () => ajustes.push('abrir');
w.showSettingsPanel = (p) => ajustes.push(p);
w.BarStockLiveDiag = { semana: () => diag instanceof Error ? Promise.reject(diag) : Promise.resolve(diag) };
w.BarStockRunningOut = { lista: () => [{ r: { item: 'Cointreau', suggested: 2 }, item: 'Cointreau', vivo: true, out: { txt: 'Out Thu', tono: 'r' } }] };
w.BarStockLiveCache = { cuanto: () => 0.8, pedir: () => 2 };
// Cuánto pedir sale de la lista de compras (shopping-list.sugerido), el
// mismo número de la pantalla Running out del teléfono.
w.BarStockShoppingList = { sugerido: () => 2 };
// La silueta es la de home-cartas (la del conteo); aquí se ve con quién y
// con qué se llamó.
const siluetas = [];
w.BarStockBottleProfiles = { formaDe: (r) => 'forma-de-' + r.item };
w.BarStockHomeCartas = { silueta: (forma, lleno, id) => { siluetas.push({ forma, lleno, id }); return `<svg class="sil-falsa" data-forma="${forma}"></svg>`; } };
w.bsOpenSection = (n) => { llamadas.push('open:' + n); D.querySelector('.wrap').classList.add('bs-focus-mode'); };

const C = (o) => Object.assign({ go: () => llamadas.push('go:' + o.k), go2: () => llamadas.push('go2:' + o.k) }, o);
cards = [
  C({ transfer: true, tono: 'blue', k: 'Transfer', tt: '12 Triage', btn: 'Choose yours', btn2: 'Not right', btn3: 'Change', goB3: () => llamadas.push('cambiar') }),
  C({ fase: 'agota', tono: 'red', k: 'Running out first', tt: '1 runs out', btn: 'See them', btn2: 'To buy · 2' }),
  C({ ciclo: true, tono: 'teal', k: 'Cycle open', tt: 'Count Sunday', btn: 'Restart', btn2: 'Skip week', ico: 'list-details', go3: () => llamadas.push('ciclo') }),
  C({ fase: 'ordenes', tono: 'blue', k: 'Orders waiting', tt: '2 vendors', btn: 'Review all',
      prov: [{ nombre: 'Southern', d: '9 lines', go: () => llamadas.push('prov:Southern') }] }),
  // La tarjeta de eventos del TELÉFONO no se pinta aquí: el escritorio
  // pinta la suya, con sitio fijo, de datos().tripleseat (grupo 3c).
  C({ fase: 'eventos', tono: 'violet', k: 'Events · next 7 days', tt: '4 events', btn: 'What to order extra · 8' })
];
diag = { hay: true, fin: '2026-11-22', total: 3, corto: 412, sobra: 96, provisional: false };

w.eval(DH);
const H = () => D.getElementById('dkHome');

(async () => {
  await espera(30);

  grupo('2. Las cuatro cifras, primera fila');
  prueba('el Home se monta', !!H());
  const primero = H() && H().firstElementChild;
  prueba('lo primero del Home son las cifras', !!primero && primero.classList.contains('dkh-cifras'));
  prueba('la tarjeta de eventos del teléfono no sale tal cual en el escritorio', !/Events · next 7 days|What to order extra/.test(H().textContent));
  prueba('el saludo no va en el Home (va en la barra de arriba)', !/saludo/.test(H().innerHTML));
  const ks = [...H().querySelectorAll('.dkh-cf-k > span')].map(e => e.textContent.trim());
  prueba('en su orden: shelf, sold, spent, Live vs count',
    JSON.stringify(ks) === JSON.stringify(['On the shelf', 'Sold today', 'Spent this cycle', 'Live vs count']), JSON.stringify(ks));
  const diagTxt = () => H().querySelectorAll('.dkh-cf')[3].textContent.replace(/\s+/g, ' ');
  prueba('Live vs count: lo que faltó, en dinero', /−\$412/.test(diagTxt()) && /3 far off/.test(diagTxt()), diagTxt());
  const gb = () => H().querySelector('[data-gasto]');
  const gt = () => H().querySelector('[data-cifra="gasto"]').textContent.replace(/\s+/g, ' ');
  H().querySelector('[data-cf="estante"]').click();
  H().querySelector('[data-cf="ayer"]').click();
  prueba('Details y Sync llaman a lo del teléfono', llamadas.includes('detalle') && llamadas.includes('sync'));

  // Un fallo se dice con lo que pasó.
  w.BarStockDeskHome._diag(undefined);
  diag = new Error('permission denied for table live_expected');
  w.BarStockDeskHome.pintar();
  await espera(10);
  prueba('un fallo de Live vs count dice el error', /permission denied/.test(diagTxt()), diagTxt());
  w.BarStockDeskHome._diag({ hay: false });
  w.BarStockDeskHome.pintar();
  prueba('sin ciclo cerrado lo dice', /No closed cycle yet/.test(diagTxt()), diagTxt());
  // Sin "Money": lo mismo en botellas (Axel, 2026-12-03, lámina A).
  w.BarStockGuest = { activo: () => true, puede: (k) => k !== 'ver_dinero' };
  w.BarStockDeskHome._diag({ hay: true, fin: '2026-11-22', total: 3, corto: 412, sobra: 96, cortoB: 6.4, sobraB: 2, provisional: false });
  w.BarStockDeskHome.pintar();
  prueba('sin Money: Live vs count en botellas, sin $', /−6\.4 btl/.test(diagTxt()) && /3 far off · \+2 btl more/.test(diagTxt()) && !/\$/.test(diagTxt()), diagTxt());
  delete w.BarStockGuest;
  w.BarStockDeskHome._diag(diag);
  w.BarStockDeskHome.pintar();

  grupo('2b. Spent this cycle: Sync, Review y sus estados (lámina A)');
  prueba('con algo que arreglar, Review', !!gb() && gb().textContent.trim() === 'Review' && gb().dataset.gasto === 'review');
  gb().click();
  const V = () => D.getElementById('dkGasto');
  prueba('Review abre la ventana', !!V());
  prueba('con los renglones de la hoja del teléfono', /4 invoices · 134 units/.test(V().textContent) && /1 line has no bottle/.test(V().textContent) && /3 prices changed/.test(V().textContent));
  prueba('y Review prices en ámbar (hay precios cambiados)', /Review prices/.test(V().querySelector('.dkg-b.dkg-am').textContent));
  ajustes.length = 0;
  V().querySelector('[data-ir="meMatch"]').click();
  prueba('"Fix ›" lleva a Settings › Match products', ajustes.join(',') === 'abrir,meMatch', ajustes.join(','));
  prueba('y cierra la ventana', !V());
  // Review prices: la lista DENTRO de la ventana, como la campana del
  // teléfono; nada de mandar a Settings (Axel: "me lleva a settings").
  gb().click(); ajustes.length = 0;
  V().querySelector('.dkg-b.dkg-am').click();
  await espera(10);
  prueba('"Review prices" no manda a Settings', ajustes.length === 0, ajustes.join(','));
  prueba('enseña la lista en la misma ventana', !!V() && /3 prices changed/.test(V().querySelector('h3').textContent) && V().querySelectorAll('.dkg-pr').length === 3);
  prueba('cada producto con su precio de antes y el nuevo', /Tito's Vodka/.test(V().textContent) && /\$29\.00 → \$31\.00/.test(V().textContent) && /\+7%/.test(V().textContent), V().textContent.replace(/\s+/g, ' ').slice(0, 200));
  V().querySelector('[data-accion="actualizar"]').click();
  await espera(5);
  prueba('"Update 3 prices" guarda con aplicarPrecios', aplicados.length === 3, String(aplicados.length));
  await espera(20);
  prueba('y dice cuántos', /3 prices updated/.test(V().textContent), V().textContent.replace(/\s+/g, ' '));
  prueba('relee el catálogo y vuelve a contar los precios', llamadas.includes('recargar') && llamadas.indexOf('recargar') < llamadas.indexOf('releer'), llamadas.join(','));
  V().querySelector('[data-accion="atras"]').click();
  prueba('atrás vuelve al resumen', /Spent this cycle/.test(V().querySelector('h3').textContent));
  w.BarStockDeskHome.cerrarVentana();
  // Un fallo al leer los precios se dice, con lo que pasó.
  precioFalla = 'permission denied for table marginedge_links';
  gb().click();
  V().querySelector('.dkg-b.dkg-am').click();
  await espera(10);
  prueba('si no puede leerlos, lo dice', /Could not read prices: permission denied/.test(V().textContent));
  precioFalla = null;
  w.BarStockDeskHome.cerrarVentana();
  gb().click(); llamadas.length = 0;
  V().querySelector('[data-accion="sync"]').click();
  prueba('Sync now es el Sync del teléfono', llamadas.includes('syncME'));
  // Sincronizando: el avance llega por alSync y sólo se repinta la cifra.
  const antesHome = H().querySelector('.dkh-libre');
  gEstado = Object.assign({}, gEstado, { sincronizando: true, avance: { pedidos: 12, hechos: 3 } });
  oyenteSync && oyenteSync();
  prueba('sincronizando dice por dónde va', /3 of 12 invoices…/.test(gt()), gt());
  prueba('con su barra de avance', !!H().querySelector('[data-cifra="gasto"] .dkh-gbar i'));
  prueba('y el botón girando y apagado', gb().disabled && /Syncing/.test(gb().textContent));
  prueba('la ventana dice lo mismo', /3 of 12 invoices…/.test(V().textContent) && V().querySelector('[data-accion="sync"]').disabled);
  prueba('el avance no rehace el Home entero', H().querySelector('.dkh-libre') === antesHome);
  w.BarStockDeskHome.cerrarVentana();
  // Falló: ámbar, lo que dijo y Retry.
  gEstado = Object.assign({}, gEstado, { sincronizando: false, avance: null, error: 'MarginEdge did not answer for 90 s · stopped waiting, try again' });
  oyenteSync && oyenteSync();
  prueba('si falla, "Sync failed" y lo que dijo', /Sync failed/.test(gt()) && /did not answer for 90 s/.test(gt()), gt());
  prueba('en ámbar', H().querySelector('[data-cifra="gasto"]').classList.contains('dkh-err'));
  llamadas.length = 0;
  gb().click();
  prueba('Retry vuelve a sincronizar', gb().textContent.trim() === 'Retry' || llamadas.includes('syncME'));
  prueba('…y llama al Sync', llamadas.includes('syncME'));
  // Nada que arreglar: Sync, con cuándo fue el último.
  gEstado = Object.assign({}, gEstado, { error: null });
  cifras[2] = { id: 'gasto', k: 'Spent this cycle', v: '$6,880', d: 'since Nov 22', btn: 'Sync' };
  w.BarStockDeskHome.pintar();
  prueba('sin nada que arreglar, Sync', gb().dataset.gasto === 'sync' && /Sync/.test(gb().textContent));
  prueba('y cuándo se sincronizó', /synced 12 minutes ago/.test(gt()), gt());
  // Sin conectar: lleva a la conexión.
  cifras[2] = { id: 'gasto', k: 'Spent this cycle', v: '…', d: 'since Nov 22', btn: 'MarginEdge' };
  w.BarStockDeskHome.pintar(); ajustes.length = 0;
  gb().click();
  prueba('sin MarginEdge, el botón lleva a conectarlo', ajustes.join(',') === 'abrir,integrations', ajustes.join(','));
  cifras[2] = { id: 'gasto', k: 'Spent this cycle', v: '$6,880', d: '3 to fix', btn: 'Review', tono: 'am' };
  w.BarStockDeskHome.pintar();
  prueba('la hoja del teléfono y la ventana leen los mismos renglones (filasGasto)',
    /function filasGasto\(E, precios\)/.test(MH) && /const fg = filasGasto\(E, _precios\)/.test(MH));

  // Cada tarjeta en SU sitio (Axel, 2026-11-25): el teléfono ordena por
  // urgencia, el escritorio no. Aquí el teléfono pone el transfer primero.
  grupo('3. Cada tarjeta en su sitio, sea cual sea el orden del teléfono');
  // Sin nada guardado (Edit home, grupo 3d), el orden de siempre.
  const hijosL = [...H().querySelectorAll('.dkh-libre > *')];
  prueba('Running out es la primera, de dos columnas', !!hijosL[0] && hijosL[0].matches('.dkh-agota.dkh-ancha'));
  prueba('el ciclo va a su lado', /Cycle open/.test((hijosL[1] || {}).textContent || ''));
  prueba('y lleva la marca de tamaño fijo', !!hijosL[1] && hijosL[1].classList.contains('dkh-fija'));
  const resto = hijosL.slice(2).map(e => e.textContent.replace(/\s+/g, ' '));
  // Lámina "the gap next to Toast", B (Axel, 2026-11-27): el sitio a la
  // derecha de Toast es SIEMPRE de Transfers; antes el transfer iba antes
  // de Toast y, sin transfer, quedaba un hueco a su derecha.
  const hijos = hijosL.slice(2);
  prueba('debajo: las órdenes, Toast, y el transfer a su derecha', /Orders waiting/.test(resto[0] || '') && hijos[1] && hijos[1].id === 'dkVentas'
    && /Transfer/.test(resto[2] || '') && hijos.slice(3).every(e => e.classList.contains('dkh-rep')), resto.map(x => x.slice(0, 20)).join(' | '));

  grupo('3b. Sin transfer por confirmar, la tarjeta Transfers en su sitio');
  {
    const antes = cards;
    const irA = [];
    w.BarStockDeskShell = { ir: (s) => irA.push('ir:' + s) };
    w.BarStockDeskTransfers = { nuevo: () => irA.push('nuevo') };
    let puede = true;
    w.BarStockMobileTransfers = { datos: () => ({ loc: 'crown', porConf: [], recientes: [[{}], [{}]], puede }) };
    cards = antes.filter(c => !c.transfer);
    w.BarStockDeskHome.pintar();
    const hs = [...H().querySelectorAll('.dkh-libre > *')];
    const it = hs.findIndex(x => x.id === 'dkVentas');
    const ul = hs[it + 1];
    prueba('a la derecha de Toast, la tarjeta Transfers', it > 0 && ul && ul.classList.contains('dkh-txs'), hs.map(x => x.id || x.className).join(' | '));
    prueba('dice que no hay nada que confirmar', /Nothing to confirm/.test(ul.textContent), ul.textContent.replace(/\s+/g, ' '));
    prueba('y cuántos van esta semana', /2 this week/.test(ul.textContent));
    prueba('el texto, en el centro con su icono (Axel, en el iPad)', !!ul.querySelector('.dkh-txs-vacio .dkh-txs-i .ti-arrows-exchange')
      && /\.dkh-txs-vacio \{[^}]*justify-content: center;[^}]*text-align: center/.test(CSS_DH));
    prueba('y los botones centrados debajo', /\.dkh-txs \.dkh-acts \{ justify-content: center;/.test(CSS_DH));
    const b = (t) => [...ul.querySelectorAll('button')].find(x => x.textContent.trim().includes(t));
    b('New transfer').click();
    prueba('New transfer abre la sección y su formulario', irA.join(',') === 'ir:transfers,nuevo', irA.join(','));
    irA.length = 0;
    b('See all').click();
    prueba('See all abre la sección', irA.join(',') === 'ir:transfers', irA.join(','));
    puede = false;
    w.BarStockDeskHome.pintar();
    prueba('sin permiso, sin New transfer', !/New transfer/.test(H().querySelector('.dkh-txs').textContent));
    w.BarStockMobileTransfers = { datos: () => ({ loc: null, porConf: [], recientes: [], puede: true }) };
    w.BarStockDeskHome.pintar();
    prueba('sin leer todavía, no inventa un "0 this week"', !/this week/.test(H().querySelector('.dkh-txs').textContent));
    delete w.BarStockMobileTransfers; delete w.BarStockDeskTransfers; delete w.BarStockDeskShell;
    cards = antes;
    w.BarStockDeskHome.pintar();
  }

  grupo('3c. TripleSeat: la fila de Running out como la de Toast (Axel, 2026-11-29, R1)');
  {
    const ev = (d, clave, nombre, inv) => ({ id: d + nombre, dia: d, invitados: inv, paquete: clave ? { clave, nombre } : null, sinReconocer: !clave });
    const EVS = [ev('2026-12-03', 'silver', 'Silver Open Bar', 88), ev('2026-12-04', 'consumo', 'Consumption Bar', 60),
      ev('2026-12-04', 'gold', 'Gold Open Bar', 45), ev('2026-12-05', null, null, 30)];
    const listaAntes = w.BarStockRunningOut.lista;
    const siete = Array.from({ length: 7 }, (_, k) => ({ r: { item: 'P' + k, suggested: 2 }, item: 'P' + k, vivo: true, out: { txt: 'Out Thu', tono: 'r' } }));
    w.BarStockRunningOut = { lista: () => siete };
    const irA = [];
    w.BarStockDeskShell = { ir: (x) => irA.push('ir:' + x) };
    const movAntes = w.BarStockMobile;
    w.BarStockMobile = { ir: (x) => irA.push('mov:' + x) };
    w.BarStockEventosPedido = { corto: (n) => String(n).replace(/\s+open bar$/i, '').replace(/\s+bar$/i, '') };

    ts = { estado: 'listo', eventos: EVS, invitados: 223, nExtra: 8, medido: true };
    w.BarStockDeskHome.pintar();
    const fila = H().querySelector('.dkh-libre');
    const hijos = [...fila.children];
    prueba('con TripleSeat, la fila lleva tres: Running out, el ciclo y TripleSeat',
      hijos[0].classList.contains('dkh-agota') && /Cycle open/.test(hijos[1].textContent) && hijos[2].classList.contains('dkh-ts'), hijos.map(x => x.className).join(' | '));
    // Las MISMAS cuatro columnas que las cifras y la fila de Toast (Axel,
    // 2026-12-02: "no están bien alineadas"): con 2fr/1fr/1fr en tres
    // pistas cada borde quedaba 7 px corrido de los de arriba y abajo.
    prueba('Running out de dos columnas y el ciclo y TripleSeat de una, en la rejilla de cuatro', /\.dkh-libre > \.dkh-ancha \{ grid-column: span 2; \}/.test(CSS_DH) &&
      !/minmax\(0, 2fr\)|minmax\(0, 3fr\)/.test(CSS_DH));
    prueba('Running out enseña CUATRO botellas del tamaño de siempre (R1)', fila.querySelectorAll('.dkh-ro').length === 4 && /#dkHome \.dkh-ros \{ display: grid; grid-template-columns: repeat\(4, minmax\(0, 1fr\)\);/.test(CSS_DH),
      String(fila.querySelectorAll('.dkh-ro').length));
    prueba('…y el pie cuenta las que no caben', /and 3 more/.test(fila.querySelector('.dkh-agota').textContent));
    const t = fila.querySelector('.dkh-ts');
    const txt = (x) => (x ? x.textContent.replace(/\s+/g, ' ').trim() : '');
    prueba('TripleSeat con su logo, del alto de las de al lado (dkh-fija)', !!t.querySelector('img[src="assets/brands/tripleseat.png"]') && t.classList.contains('dkh-fija'));
    prueba('…los eventos y los invitados', /4 events/.test(txt(t)) && /223 guests/.test(txt(t)), txt(t));
    const evs = [...t.querySelectorAll('.dkh-ts-ev')];
    prueba('…un renglón por evento: día, paquete, invitados', evs.length === 4 && /Thu 3/.test(txt(evs[0])) && /Silver/.test(txt(evs[0])) && /88/.test(txt(evs[0])) &&
      /not recognized/i.test(txt(evs[3])), evs.map(txt).join(' | '));
    const b = (x) => [...t.querySelectorAll('button')].find(y => y.textContent.trim() === x);
    prueba('…y sus dos botones', !!b('See events') && !!b('Order extra · 8'));
    b('See events').click();
    b('Order extra · 8').click();
    prueba('See events abre la sección TripleSeat; Order extra, Orders', irA.join(',') === 'ir:tripleseat,mov:orders', irA.join(','));

    ts = { estado: 'listo', eventos: EVS.concat([ev('2026-12-05', 'cash', 'Cash Bar', 40), ev('2026-12-06', 'cash', 'Cash Bar', 20)]), invitados: 283, nExtra: 0, medido: true };
    w.BarStockDeskHome.pintar();
    const t2 = H().querySelector('.dkh-ts');
    prueba('con más de cinco, cinco renglones y "and N more"', t2.querySelectorAll('.dkh-ts-ev').length === 5 && /and 1 more/.test(txt(t2)), txt(t2));
    prueba('sin nada de más, sin "Order extra" y lo dice', !/Order extra/.test(txt(t2)) && /Covered by the usual order/.test(txt(t2)), txt(t2));

    ts = { estado: 'listo', eventos: [], invitados: 0, nExtra: 0 };
    w.BarStockDeskHome.pintar();
    prueba('sin eventos, TripleSeat se queda en su sitio y lo dice', /No events with a bar this week/.test(txt(H().querySelector('.dkh-ts'))) &&
      !!H().querySelector('.dkh-libre > .dkh-ts'));
    ts = { estado: 'cargando' };
    w.BarStockDeskHome.pintar();
    prueba('leyendo, lo dice', /Loading/.test(txt(H().querySelector('.dkh-ts'))));
    ts = { estado: 'error', error: 'TripleSeat contestó 500 a la búsqueda.' };
    w.BarStockDeskHome.pintar();
    prueba('si TripleSeat falla, lo que contestó', /contestó 500/.test(txt(H().querySelector('.dkh-ts'))));

    ts = { estado: 'sinLocacion' };
    w.BarStockDeskHome.pintar();
    const f3 = H().querySelector('.dkh-libre');
    prueba('una locación sin TripleSeat (Harvest): sin tarjeta; Running out sigue de dos columnas y cuatro botellas (Edit home)', !H().querySelector('.dkh-ts') &&
      f3.firstElementChild.classList.contains('dkh-ancha') && f3.querySelectorAll('.dkh-ro').length === 4, f3.querySelectorAll('.dkh-ro').length);
    ts = null;
    w.BarStockRunningOut = { lista: listaAntes };
    w.BarStockMobile = movAntes;
    delete w.BarStockDeskShell; delete w.BarStockEventosPedido;
    w.BarStockDeskHome.pintar();
  }


  grupo('3d. Edit home (Axel, 2026-12-02, lámina "Edit home", B con Hide)');
  {
    const L = () => H().querySelector('.dkh-libre');
    const orden = () => [...L().children].map(e => e.dataset.dkh);
    const guardado = () => { try { return JSON.parse(w.localStorage.getItem('bs-dk-home-orden') || 'null'); } catch (e) { return 'roto'; } };
    w.localStorage.removeItem('bs-dk-home-orden');
    ts = { estado: 'listo', eventos: [], invitados: 0, nExtra: 0 };
    w.BarStockDeskHome.pintar();
    prueba('las cifras siguen arriba, fuera de lo que se mueve', H().firstElementChild.classList.contains('dkh-cifras') && !L().querySelector('.dkh-cf'));
    prueba('todas las demás tarjetas en UNA lista, en el orden de siempre',
      JSON.stringify(orden()) === JSON.stringify(['ro', 'ciclo', 'tripleseat', 'ordenes', 'toast', 'transfer', 'rep-pourIq', 'rep-costReport', 'rep-noMatch']), JSON.stringify(orden()));
    prueba('en una rejilla de cuatro columnas que rellena los huecos (dense)',
      /\.dkh-libre \{ display: grid; grid-template-columns: repeat\(4, minmax\(0, 1fr\)\); grid-auto-flow: row dense; gap: 14px; \}/.test(CSS_DH));
    prueba('Running out y Toast, de dos columnas', L().querySelector('[data-dkh="ro"]').classList.contains('dkh-ancha') &&
      L().querySelector('[data-dkh="toast"]').classList.contains('dkh-ancha') && /\.dkh-libre > \.dkh-ancha \{ grid-column: span 2; \}/.test(CSS_DH));
    prueba('en el iPad (dos columnas), las anchas a lo ancho', /@container dkhome \(max-width: 960px\) \{[\s\S]*\.dkh-libre > \.dkh-ancha \{ grid-column: 1 \/ -1; \}/.test(CSS_DH));
    prueba('una chica sin una grande al lado, su propio alto (dkh-sola)', /\.dkh-libre > \.dkh-fija\.dkh-sola \{ min-height: 330px; \}/.test(CSS_DH) && /function marcarSolas\(/.test(DH));

    const bEd = D.getElementById('dkEditHome');
    prueba('"Edit home" en la barra de arriba', !!bEd && !!bEd.closest('.bs-header') && /Edit home/.test(bEd.textContent));
    prueba('sólo en el Home', /body\.dk\.dk-en-seccion #dkEditHome \{ display: none; \}/.test(CSS_DH));
    bEd.click();
    prueba('lo pone en modo edición', H().classList.contains('dkh-editando') && bEd.getAttribute('aria-pressed') === 'true');
    const bar = H().querySelector('.dkh-edbar');
    prueba('con Reset y Done', !!bar && !!bar.querySelector('[data-dkh-ed="reset"]') && !!bar.querySelector('[data-dkh-ed="listo"]'));
    prueba('cada tarjeta con su asa y su Hide', [...L().children].every(e => e.querySelector(':scope > .dkh-ed .dkh-asa') && e.querySelector(':scope > .dkh-ed [data-dkh-esc]')));
    llamadas.length = 0;
    const btnTxt = (t) => [...H().querySelectorAll('button')].find(b => b.textContent.trim() === t);
    btnTxt('Restart').click();
    prueba('editando, los botones de las tarjetas no hacen nada', !llamadas.length, llamadas.join(','));

    // Mover: lo de quitar y poner del arrastre (_mover) y el arrastre de
    // verdad, con las cajas puestas a mano (jsdom no mide).
    w.BarStockDeskHome._mover('tripleseat', 'toast');
    prueba('mover TripleSeat antes de Toast', JSON.stringify(orden().slice(0, 5)) === JSON.stringify(['ro', 'ciclo', 'ordenes', 'tripleseat', 'toast']), JSON.stringify(orden()));
    prueba('…y se guarda en este ordenador', (guardado() || {}).orden && guardado().orden.indexOf('tripleseat') === 3, JSON.stringify(guardado()));
    const cajas = () => [...L().children].forEach((e, k) => { e.getBoundingClientRect = () => ({ left: (k % 4) * 100, right: (k % 4) * 100 + 90, top: Math.floor(k / 4) * 100, bottom: Math.floor(k / 4) * 100 + 90, width: 90, height: 90 }); });
    cajas();
    const ev = (el, tipo, x, y) => { const e = new w.MouseEvent(tipo, { bubbles: true, clientX: x, clientY: y, button: 0 }); el.dispatchEvent(e); };
    const tr = L().querySelector('[data-dkh="transfer"] .dkh-asa');
    const elFrom = D.elementFromPoint;
    ev(tr, 'pointerdown', 150, 150);
    ev(L(), 'pointermove', 20, 20);
    ev(L(), 'pointerup', 20, 20);
    prueba('arrastrar Transfers sobre Running out la pone delante', orden()[0] === 'transfer', JSON.stringify(orden()));
    prueba('…y se guarda', guardado().orden[0] === 'transfer');

    // Hide y la bandeja.
    L().querySelector('[data-dkh="tripleseat"] [data-dkh-esc]').click();
    prueba('Hide quita la tarjeta', !L().querySelector('[data-dkh="tripleseat"]'));
    const band = () => H().querySelector('.dkh-bandeja');
    prueba('y espera en la bandeja, para traerla de vuelta', !!band() && /\+ TripleSeat/.test(band().textContent), band() && band().textContent);
    prueba('escondida también al guardar', (guardado().ocultas || []).includes('tripleseat'));
    L().querySelector('[data-dkh="rep-noMatch"] [data-dkh-esc]').click();
    prueba('un reporte escondido no pierde sus cifras (las escribe focus-stats)', !!D.getElementById('fgStats-noMatch') && !!D.getElementById('fgSub-noMatch') &&
      H().contains(D.getElementById('fgStats-noMatch')));
    band().querySelector('[data-dkh-ver="tripleseat"]').click();
    prueba('de vuelta, en SU sitio (antes de Toast)', orden()[orden().indexOf('toast') - 1] === 'tripleseat', JSON.stringify(orden()));

    btnTxt('Done').click();
    prueba('Done sale del modo edición', !H().classList.contains('dkh-editando') && !H().querySelector('.dkh-ed') && !band());
    prueba('el orden se queda', orden()[0] === 'transfer' && !L().querySelector('[data-dkh="rep-noMatch"]'), JSON.stringify(orden()));
    llamadas.length = 0;
    btnTxt('Restart').click();
    prueba('y los botones vuelven a funcionar', llamadas.includes('go:Cycle open'), llamadas.join(','));

    // Una tarjeta que no estaba al guardar (TripleSeat en otra locación,
    // o una nueva) entra en su sitio de siempre.
    const g = guardado();
    g.orden = g.orden.filter(k => k !== 'tripleseat');
    w.localStorage.setItem('bs-dk-home-orden', JSON.stringify(g));
    w.BarStockDeskHome._releer();
    w.BarStockDeskHome.pintar();
    prueba('una tarjeta que no se guardó entra tras la que la precede de siempre (el ciclo)', orden()[orden().indexOf('ciclo') + 1] === 'tripleseat', JSON.stringify(orden()));

    bEd.click();
    H().querySelector('[data-dkh-ed="reset"]').click();
    prueba('Reset vuelve al orden de siempre, sin nada escondido',
      JSON.stringify(orden()) === JSON.stringify(['ro', 'ciclo', 'tripleseat', 'ordenes', 'toast', 'transfer', 'rep-pourIq', 'rep-costReport', 'rep-noMatch']), JSON.stringify(orden()));
    prueba('…y borra lo guardado', guardado() === null);
    D.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' }));
    prueba('Esc sale del modo edición', !H().classList.contains('dkh-editando'));
    prueba('el almacenamiento, con try/catch (sin él funciona y sólo se olvida)', /try \{[^}]*localStorage\.getItem/.test(DH) && /try \{[^}]*localStorage\.setItem/.test(DH));
    ts = null;
    w.BarStockDeskHome.pintar();
  }

  grupo('4. Nada lleva a lo que el escritorio no tiene');
  const agota = H().querySelector('.dkh-agota');
  prueba('Running out sin "See them"', !/See them/.test(agota.textContent));
  prueba('Running out sin "To buy"', !/To buy/.test(agota.textContent));
  prueba('pero con cuánto pedir', /Order 2/.test(agota.textContent), agota.textContent.replace(/\s+/g, ' '));
  // Lámina A (2026-11-25): las botellas del teléfono, con su número.
  prueba('cada producto con la silueta del conteo (home-cartas.silueta + formaDe)',
    !!agota.querySelector('.dkh-ro svg.sil-falsa[data-forma="forma-de-Cointreau"]'));
  prueba('llena contra su par (0.8 de 2)', siluetas.some(x => Math.abs(x.lleno - 0.4) < 1e-9));
  prueba('cada recorte con su id propio', siluetas.every(x => /^dkhRo\d+$/.test(x.id)));
  prueba('y el número debajo, con su par', /≈0\.8\s*\/2/.test(agota.querySelector('.dkh-ro-v').textContent));
  prueba('el día y el nombre', /Out Thu/.test(agota.textContent) && /Cointreau/.test(agota.querySelector('.dkh-ro-n').textContent));
  prueba('poca (menos de un tercio del par) lleva su tono', !agota.querySelector('.dkh-ro-bajo') && !!agota.querySelector('.dkh-ro-medio'));
  prueba('ya no hay barra', !agota.querySelector('.dkh-ro-bar'));
  prueba('desk-home no dibuja la botella por su cuenta', !/pathFor|clipPath/.test(DH));
  const tr = [...H().querySelectorAll('.dkh-libre > .dkh-card')].find(e => /Transfer/.test(e.textContent));
  prueba('el transfer sin "Choose yours"', !/>Choose yours</.test(tr.innerHTML));
  prueba('y lo dice', /Choose your product on your phone/.test(tr.textContent));
  prueba('el transfer sin "Change"', !/>Change</.test(tr.innerHTML));
  prueba('con "Not right"', /Not right/.test(tr.textContent));
  prueba('sin el icono de Cycle detail', !H().querySelector('[data-go3]'));

  grupo('5. Los botones llaman a lo de siempre');
  llamadas.length = 0;
  const btn = (t) => [...H().querySelectorAll('button')].find(b => b.textContent.trim() === t);
  btn('Restart').click();
  btn('Skip week').click();
  btn('Not right').click();
  const pv = H().querySelector('[data-pv]');
  pv && pv.click();
  prueba('Restart → go', llamadas.includes('go:Cycle open'), llamadas.join(','));
  prueba('Skip week → go2', llamadas.includes('go2:Cycle open'));
  prueba('Not right → go2 del transfer', llamadas.includes('go2:Transfer'));
  prueba('un proveedor → su orden', llamadas.includes('prov:Southern'));

  grupo('6. Los reportes de la portada, movidos con su id');
  // Variance se fue el 2026-12-12: ni tarjeta ni cifras.
  prueba('Variance ya no está en el Home', !H().querySelector('[data-sec="consumption"]') && !D.getElementById('fgStats-consumption'));
  const enHome = (id) => !!H().querySelector('#' + id);
  for (const s of ['pourIq', 'costReport', 'noMatch']) {
    prueba(s + ': su cifra vive en el Home', enHome('fgStats-' + s) && enHome('fgSub-' + s));
  }
  w.BarStockDeskHome.pintar();
  w.BarStockDeskHome.pintar();
  prueba('tras repintar siguen ahí, uno de cada', ['pourIq', 'costReport', 'noMatch']
    .every(s => D.querySelectorAll('#fgStats-' + s).length === 1 && enHome('fgStats-' + s)));
  llamadas.length = 0;
  D.getElementById('cta').click();
  prueba('"Report last week" no abre la tarjeta por encima', !llamadas.some(x => /^open:/.test(x)), llamadas.join(','));
  H().querySelector('.dkh-rep[data-sec="pourIq"]').click();
  prueba('tocar un reporte abre su sección', llamadas.includes('open:pourIq'), llamadas.join(','));

  grupo('7. No se pinta con una sección abierta');
  const antes = H().innerHTML;
  cards = cards.slice(0, 2);
  oyente && oyente();
  prueba('con .bs-focus-mode no se repinta', H().innerHTML === antes);
  D.querySelector('.wrap').classList.remove('bs-focus-mode');
  await espera(10);
  prueba('al volver al Home se repinta', H().innerHTML !== antes);
  prueba('la hoja lo esconde con una sección abierta', /body\.dk \.wrap:not\(\.bs-focus-mode\) > #dkHome \{ display: grid; \}/.test(CSS_DH));
  prueba('y a la portada de antes', /body\.dk \.wrap > #bsFocusGrid \{ display: none !important; \}/.test(CSS_DH));

  grupo('7b. Vidrio en los dos modos');
  prueba('cifras y tarjetas llevan desenfoque', /#dkHome \.dkh-cf, #dkHome \.dkh-card \{[^}]*backdrop-filter: blur\(\d+px\)/.test(CSS_DH));
  prueba('en el claro, lo de Tinta pasa a vidrio claro con texto oscuro',
    /body\.light #dkHome \.dkh-cf,[\s\S]{0,120}\{[^}]*background: rgba\(255, 255, 255, \.\d+\)[^}]*backdrop-filter: blur[^}]*color: #0f172a/.test(CSS_DH));

  grupo('7c. Las columnas miran el sitio del Home, no la ventana (iPad horizontal)');
  prueba('#dkHome es un contenedor', /#dkHome \{[^}]*container: dkhome \/ inline-size/.test(CSS_DH));
  prueba('las dos columnas, por el ancho del Home', /@container dkhome \(max-width: 960px\) \{[\s\S]{0,400}\.dkh-cifras/.test(CSS_DH));
  prueba('ninguna regla de columnas mira la ventana', !/@media[^{]*max-width: 1240px/.test(CSS_DH));

  grupo('7d. Las ventas de Toast: la tarjeta del teléfono (lámina A)');
  {
    const MH2 = leer('src/mobile-home.js');
    const CSSG = leer('styles/desk-ficha.css');
    const caja = H().querySelector('#dkVentas');
    prueba('el Home tiene su caja, ancha', !!caja && caja.classList.contains('dkh-ventas') && caja.classList.contains('dkh-ancha'));
    prueba('la pinta mobile-home.ventas, en esa caja', ventasPintadas.length > 0 && ventasPintadas[ventasPintadas.length - 1].caja === caja);
    prueba('con su repintado', typeof (ventasPintadas.slice(-1)[0] || {}).repintar === 'function');
    // Axel, 2026-11-25: "creció demasiado […] cortarle Most Sold y el botón
    // ponerlo arriba".
    prueba('compacta en el escritorio', ((ventasPintadas.slice(-1)[0] || {}).opts || {}).compacta === true);
    prueba('compacta: sin Most sold ni su pie', /\$\{top\.length && !compacta \? `\s*<div class="m-ts-top">/.test(MH2) && /\$\{!compacta \? `<div class="m-ts-pie">/.test(MH2));
    prueba('compacta: All products arriba, junto a Bottles / $', /<span class="m-ts-acc">\s*\$\{compacta && top\.length \? `<button type="button" class="m-ts-mas" data-mas>/.test(MH2));
    // Desde el 2026-12-01 también en el teléfono (su tarjeta es de alto fijo).
    prueba('la leyenda de licor y vino va en el renglón de la píldora, siempre', /<div class="m-ts-fila">\$\{pill\}\$\{din \? leyenda : ''\}<\/div>/.test(MH2)
      && !/\$\{din && !compacta \? leyenda : ''\}/.test(MH2));
    prueba('y ese renglón tiene alto fijo: la tarjeta no crece al pasar a $', /#dkVentas \.m-ts-fila \{[^}]*min-height: 32px/.test(CSS_DH));
    prueba('la tarjeta empieza a ras de su fila (le gana al margin-top generado)', /#dkHome #dkVentas > \.m-ts \{[^}]*margin: 0/.test(CSS_DH));
    prueba('desk-home no pinta ventas por su cuenta', !/semanaCal|masVendido|dkh-vts|dkh-vt-b/.test(DH));
    prueba('el teléfono pinta con la misma función', /function pintarVentas\(host\)[\s\S]{0,200}pintarVentasEn\(caja, \(\) => pintarVentas\(host\)\)/.test(MH2)
      && /ventas: \(caja, repintar, opts\) => pintarVentasEn\(/.test(MH2));
    prueba('sus estilos, generados del teléfono bajo #dkVentas', /#dkVentas \.m-ts \{/.test(CSSG) && /#dkVentas \.m-ts-sem \{/.test(CSSG) && /#dkVentas \.m-ts-seg/.test(CSSG));
    prueba('el logo de Toast, más grande que en el teléfono', /#dkVentas \.m-ts-logo \{ height: 30px/.test(CSS_DH));
    prueba('un solo marco: la caja sin fondo, la tarjeta con su vidrio', /\.dkh-ventas \{[^}]*background: none/.test(CSS_DH) && /#dkVentas > \.m-ts \{[^}]*backdrop-filter: blur\(16px\)/.test(CSS_DH));
    prueba('sin Toast, la caja vacía no se ve', /\.dkh-ventas:empty \{ display: none; \}/.test(CSS_DH));
    prueba('All products / Full report en la ventana del escritorio (m-vl en #mSheet)', /body\.dk #mSheet \.m-vl-/.test(CSSG));
  }

  grupo('7e. El ciclo, día por día (lámina "Cycle and Orders cards" 1A)');
  {
    const w2 = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only', url: 'https://x.test/' }).window;
    w2.console = { log() {}, warn() {}, error() {} };
    const hora = 3600e3, dia = 864e5, ahora = Date.now();
    w2.state = { master: [], orderHistory: [
      { vendor: 'SOUTHERN', createdAt: new Date(ahora - 60e3).toISOString(), arrivesAt: new Date(ahora + dia).toISOString() },
      { vendor: 'BREAKTHRU', createdAt: new Date(ahora - 2 * dia).toISOString(), arrivesAt: new Date(ahora - dia).toISOString() },
      { vendor: 'TRANSFER', createdAt: new Date(ahora - 60e3).toISOString() } ] };
    w2.eval(leer('src/mobile-home.js'));
    const kNY = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(ahora + d * dia));
    const D = w2.BarStockMobileHome._diasDelCiclo(new Date(ahora - 3 * dia).toISOString(), kNY(4),
      { contados: 153, salto: false, pend: 0, entregas: { [kNY(-1)]: 4 }, hora: '4 PM' });
    const de = (d) => (D || []).find(x => x.k === kNY(d)) || { ev: [] };
    const t = (x) => x.ev.join(' · ').replace(/<[^>]+>/g, '');
    prueba('un renglón por día, del que abrió el ciclo al domingo de contar', !!D && D.length === 8 && D[0].k === kNY(-3) && D[7].k === kNY(4), D && D.length);
    prueba('el primero: lo contado', /153 items counted/.test(t(de(-3))));
    prueba('las entregas en su día', /4 deliveries in/.test(t(de(-1))));
    prueba('las órdenes en el día en que se enviaron (sin transfers)', /Ordered Breakthru/.test(t(de(-2))) && /Ordered Southern/.test(t(de(0))) && !/Transfer/i.test(t(de(0))));
    prueba('lo que viene, en el día en que llega', /Southern arrives/.test(t(de(1))));
    prueba('lo que ya llegó no se anuncia', !D.some(x => /Breakthru arrives/.test(t(x))));
    prueba('hoy se llama Today y va marcado', de(0).u === 'Today' && de(0).hoy && !de(0).hecho);
    prueba('el último: el conteo, con su hora', de(4).cuenta && /Count · from 4 PM/.test(t(de(4))));
    prueba('un día sin nada no se rellena', de(2).ev.length === 0);
    prueba('con la semana saltada, lo dice', /Count skipped/.test(w2.BarStockMobileHome._diasDelCiclo(new Date(ahora - dia).toISOString(), kNY(2),
      { contados: 0, salto: true, pend: 3, hora: '4 PM' })[0].ev.join('').replace(/<[^>]+>/g, '')));
    prueba('las facturas dicen cuántas hubo cada día', /porDia\[k\] = \(porDia\[k\] \|\| 0\) \+ 1/.test(leer('src/mobile-invoices.js')) && /ultima, porDia,/.test(leer('src/mobile-invoices.js')));
    prueba('el teléfono sigue con su pista (la semana sólo la pinta el escritorio)', /libre: libreCiclo/.test(leer('src/mobile-home.js')) && !/dkh-semana|semana\.dias/.test(leer('src/mobile-home.js').replace(/semanaDias/g, '')));
    prueba('el escritorio la pinta a lo ancho, con "Count Sunday" de título', /function semanaHtml\(c\)/.test(DH) && /\$\{semanaHtml\(c\)\}/.test(DH) && /\(c\.semana && c\.semana\.titulo\) \|\|/.test(DH));
    prueba('y su estilo: hecho, hoy, el domingo de contar', /\.dkh-semana \.hoy i \{/.test(CSS_DH) && /\.dkh-semana \.cuenta i \{/.test(CSS_DH));
  }

  grupo('7e2. El conteo atrasado (lámina "Cycle card · count overdue", C)');
  {
    // Pasado el domingo sin contar, la semana iba del día en que se abrió
    // al domingo SIGUIENTE: quince renglones en el alto de siete.
    const w2 = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only', url: 'https://x.test/' }).window;
    w2.console = { log() {}, warn() {}, error() {} };
    w2.state = { master: [], orderHistory: [] };
    w2.eval(leer('src/mobile-home.js'));
    const A = w2.BarStockMobileHome._atrasoDe ? w2.BarStockMobileHome._atrasoDe({ debia: '2026-12-06', dias: 1 }, '2026-11-30T02:30:00Z', true, {}) : null;
    const t = (x) => x.ev.join(' ').replace(/<[^>]+>/g, '');
    prueba('cuándo tocaba y cuánto va', !!A && A.titulo === 'Was due Sun Dec 6' && A.amt === '1d late', A && A.titulo + ' / ' + A.amt);
    prueba('tres renglones: desde el conteo, el domingo que pasó, hoy', !!A && A.dias.length === 3 && /^Since Nov 29$/.test(A.dias[0].u)
      && A.dias[1].u === 'Sun 6' && A.dias[1].mal && /Count missed/.test(t(A.dias[1])) && A.dias[2].hoy && /Live keeps going from Nov 29/.test(t(A.dias[2])));
    prueba('Count now y Skip week con permiso; sin él, ninguno', !!A && typeof A.go === 'function' && typeof A.go2 === 'function'
      && (() => { const B = w2.BarStockMobileHome._atrasoDe({ debia: '2026-12-06', dias: 1 }, '2026-11-30T02:30:00Z', false, {}); return !B.go && !B.go2; })());
    prueba('Count now es el Restart de siempre y luego el escáner', /async function contarAhora\(\)[\s\S]{0,300}await reiniciar\(\);[\s\S]{0,200}BarStockScanCount\.open\(\)/.test(leer('src/mobile-home.js')));
    prueba('el escritorio la pinta en su lugar, sin la semana ni "Day N of 7"', /if \(c\.atraso\) return tarjetaAtraso\(c, i, clase\);/.test(DH)
      && /function tarjetaAtraso[\s\S]{0,400}dkh-atraso[\s\S]{0,1000}Count overdue/.test(DH) && !/Day ' \+/.test(DH.slice(DH.indexOf('function tarjetaAtraso'), DH.indexOf('// ── Transfers, sin nada que confirmar'))));
    prueba('sus renglones no se reparten el alto: cada uno en los suyos', /\.dkh-semana\.dkh-atraso \{ flex: 0 0 auto;/.test(CSS_DH) && /\.dkh-atraso p \{ white-space: normal; \}/.test(CSS_DH));
    prueba('el teléfono no la pinta', !/tarjetaAtraso|dkh-atraso/.test(leer('src/mobile-home.js')));
  }

  grupo('7f. Orders placed: las órdenes del ciclo (lámina 2A)');
  {
    const w3 = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only', url: 'https://x.test/' }).window;
    w3.console = { log() {}, warn() {}, error() {} };
    const h = 3600e3, d = 864e5, n = Date.now();
    w3.state = { master: [], orderHistory: [
      { vendor: 'SOUTHERN', createdAt: new Date(n - h).toISOString(), arrivesAt: new Date(n + d).toISOString(), totalUnits: 18, subtotal: 612 },
      { vendor: 'BREAKTHRU', createdAt: new Date(n - 2 * d).toISOString(), arrivesAt: new Date(n - d).toISOString(), totalUnits: 24, subtotal: 740 },
      { vendor: 'TRANSFER', createdAt: new Date(n - h).toISOString(), totalUnits: 3 },
      { vendor: 'LOOP', createdAt: new Date(n - 20 * d).toISOString(), arrivesAt: new Date(n - 19 * d).toISOString(), totalUnits: 5, subtotal: 90 } ] };
    w3.BarStockWeeklyCycle = { resetAt: () => new Date(n - 3 * d).toISOString() };
    w3.eval(leer('src/mobile-home.js'));
    const O = w3.BarStockMobileHome._ordenesDelCiclo();
    prueba('las órdenes del ciclo (no las de antes ni los transfers)', !!O && O.ordenes.map(x => x.vendor).join(',') === 'SOUTHERN,BREAKTHRU', O && O.ordenes.map(x => x.vendor).join(','));
    prueba('lo que viene primero, con su hora', O.ordenes[0].estado === 'viene' && !!O.ordenes[0].cuando && O.siguiente.indexOf('Southern') === 0);
    prueba('lo que ya pasó su hora: "Arrived" (la regla del LIVE)', O.ordenes[1].estado === 'llego' && /^Arrived /.test(O.ordenes[1].cuando));
    prueba('con sus botellas y su dinero, y el total', O.ordenes[0].unidades === 18 && O.ordenes[0].dinero === 612 && O.total === 1352);
    prueba('los siete días desde hoy, con quién llega cada uno', O.dias.length === 7 && O.dias[0].hoy && O.dias[1].provs.includes('SOUTHERN'));
    prueba('sin ciclo, nada (no se inventa)', (() => { w3.BarStockWeeklyCycle.resetAt = () => ''; return w3.BarStockMobileHome._ordenesDelCiclo() === null; })());
    prueba('"No invoice" no se decide aquí (la carga de Sent escribe enlaces)', !/BarStockMobileHistory|invoice_order_links/.test(leer('src/mobile-home.js').slice(leer('src/mobile-home.js').indexOf('function ordenesDelCiclo'), leer('src/mobile-home.js').indexOf('function colocados'))));
    prueba('el escritorio la pinta: la semana con logos y una fila por orden', /function ordenesHtml\(c\)/.test(DH) && /\$\{ordenesHtml\(c\)\}/.test(DH) && /BarStockVendorLogo/.test(DH));
    prueba('con "Next: …" de título y el total al pie', /'Next: ' \+ c\.ordenes\.siguiente/.test(DH) && /' orders'\) \+ \(veDinero\(\) \? \(O\.total \? ' · ' \+ money\(O\.total\)/.test(DH));
    // Sin "Money" (Axel, 2026-12-03, lámina A: "solo botellas en la orden").
    prueba('sin Money: cada orden sin su dinero y el pie en botellas', /o\.dinero && veDinero\(\) \? money\(o\.dinero\)/.test(DH)
      && /veDinero\(\) \? \(O\.total \? ' · ' \+ money\(O\.total\) : ''\) : ' · ' \+ btl\(O\.ordenes\.reduce/.test(DH));
    prueba('el teléfono no cambia (ordenes sólo la pinta el escritorio)', !/dkh-olist|ordenesHtml/.test(leer('src/mobile-home.js')));
  }

  grupo('7g. Tamaño fijo: el contenido se adapta a la tarjeta');
  prueba('el ciclo y Orders placed no estiran su fila (contain: size)', /\.dkh-card\.dkh-fija \{ contain: size; overflow: hidden; \}/.test(CSS_DH)
    && /c\.ciclo \|\| c\.fase === 'puestas' \? ' dkh-fija'/.test(DH));
  prueba('solas en su fila (sin una grande al lado, o en dos columnas), su propio alto', /\.dkh-libre > \.dkh-fija\.dkh-sola \{ min-height: 330px; \}/.test(CSS_DH)
    && /@container dkhome \(max-width: 960px\) \{[\s\S]{0,300}\.dkh-libre > \.dkh-fija \{ min-height: 330px; \}/.test(CSS_DH));
  prueba('los días se reparten el alto, un renglón cada uno', /\.dkh-semana li \{[^}]*flex: 1 1 0; min-height: 0/.test(CSS_DH) && /\.dkh-semana p \{[^}]*white-space: nowrap; overflow: hidden; text-overflow: ellipsis/.test(CSS_DH));
  prueba('de Orders placed, tres órdenes (el pie cuenta todas)', /O\.ordenes\.slice\(0, 3\)/.test(DH));
  prueba('su título, en un renglón', /\.dkh-fija h3 \{ white-space: nowrap;/.test(CSS_DH));

  grupo('8. Una pantalla del teléfono, en el escritorio');
  const SH = leer('src/mobile-shell.js');
  prueba('mobile-shell.ir sin montar se lo pasa al armazón', /if \(!_montado\) \{[\s\S]{0,200}desdeMovil\(id\)/.test(SH));
  const DS = leer('src/desk-shell.js');
  prueba('orders abre la sección de órdenes', /orders: 'vendor'/.test(DS));

  grupo('9. Los tonos, compartidos, y el orden de carga');
  const tonos = [...new Set([...leer('src/mobile-home.js').matchAll(/tono: '([a-z]+)'/g), ...leer('src/transfer-confirm.js').matchAll(/tono: '([a-z]+)'/g)].map(m => m[1]))];
  const raiz = CSS_M.slice(0, CSS_M.indexOf('@media'));
  for (const t of tonos) {
    prueba(`--hero-${t} vive en :root`, raiz.includes('--hero-' + t + ':') && raiz.includes('--hero-' + t + '-borde:'));
    prueba(`.dkh-${t} usa la variable`, new RegExp('\\.dkh-' + t + '\\s*\\{ background: var\\(--hero-' + t + '\\)').test(CSS_DH));
  }
  prueba('el teléfono también usa las variables', /\.m-hero-red\s*\{ background: var\(--hero-red\)/.test(CSS_M));
  // El saludo del teléfono, con el mismo degradado que el del escritorio
  // (Axel, 2026-11-28): la variable de la marca, no el color copiado.
  prueba('el saludo del teléfono lleva el degradado del logo (la variable)', /\.m-day \{[^}]*background: var\(--bs-stock-grad[^}]*background-clip: text/.test(CSS_M));
  prueba('y mide lo que su texto: estirado, el degradado se quedaba en verde', /\.m-day \{[^}]*flex: 0 1 auto/.test(CSS_M));
  prueba('ningún degradado copiado en desk-home.css', !/linear-gradient\(135deg, rgba/.test(CSS_DH));
  const i = (f) => INDEX.indexOf(f);
  prueba('desk-home.js después de mobile-home.js', i('src/desk-home.js') > i('src/mobile-home.js') && i('src/mobile-home.js') > 0);
  prueba('y después de desk-shell.js', i('src/desk-home.js') > i('src/desk-shell.js'));
  prueba('desk-home.css después de mobile-app.css (sus variables)', i('styles/desk-home.css') > i('styles/mobile-app.css'));

  // ── En el teléfono no obliga a maquetar (2026-12-10) ──────────────
  // El armazón del escritorio vive también en el teléfono, y su Home se
  // preguntaba "¿se me ve?" leyendo window.innerWidth en cada cambio: el
  // navegador calculaba la página entera para contestar que no.
  console.log('\n9. En el teléfono, el Home del escritorio no mide la ventana');
  {
    const d2 = new JSDOM('<!doctype html><body class="dk"><div class="bs-header card"><div class="bs-header-line3"><div class="bs-toolbar-group"><button id="importMenuBtn"></button></div></div></div><div class="wrap"><div id="bsFocusGrid"></div></div></body>',
      { url: 'https://x.test/', runScripts: 'outside-only', pretendToBeVisual: true });
    const w2 = d2.window;
    let lecturas = 0, consultas = [];
    Object.defineProperty(w2, 'innerWidth', { get() { lecturas++; return 390; }, configurable: true });
    w2.matchMedia = (q) => { consultas.push(q); return { matches: !/min-width: 641px/.test(q), addEventListener() {}, removeEventListener() {} }; };
    let alCambiar = null;
    w2.BarStockMobileHome = { datos: () => ({ tarjetas: [], cifras: [] }), alCambiar: (f) => { alCambiar = f; }, alSync() {}, saludo: () => '' };
    w2.eval(leer('src/desk-home.js'));
    w2.document.dispatchEvent(new w2.Event('DOMContentLoaded'));
    await new Promise(r => setTimeout(r, 30));
    const antes = w2.document.body.innerHTML.length;
    if (alCambiar) for (let i = 0; i < 5; i++) alCambiar();
    w2.document.querySelector('.wrap').classList.add('bs-focus-mode');
    await new Promise(r => setTimeout(r, 30));
    prueba('pregunta el ancho con una consulta de medios', consultas.some(q => /min-width: 641px/.test(q)), consultas.join(' | '));
    prueba('y no lee window.innerWidth ni una vez', lecturas === 0, lecturas + ' lecturas');
    prueba('en el teléfono no pinta nada', !w2.document.querySelector('.dkh-cifras, .dkh-libre') && w2.document.body.innerHTML.length <= antes + 400);
  }

  console.log(`\n${ok} ok, ${mal} mal`);
  process.exit(mal ? 1 : 0);
})();
