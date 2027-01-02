#!/usr/bin/env node
/*
 * ── Setup en el teléfono (lámina B: "el teléfono revisa, la computadora
 *    escribe") ─────────────────────────────────────────────────────────
 *
 * Lo que se protege (Axel, 2026-12-02):
 *   1. Se abre sola en una locación sin conteo cerrado, sólo en el
 *      teléfono y con permiso; si no se puede saber, no se abre.
 *   2. Cómo va cada paso sale de BarStockAlta.resumen(): las mismas
 *      reglas del escritorio. Lo de la computadora NO es un botón (no
 *      lleva a ningún sitio); Zones y People abren su panel de Settings.
 *   8. Emails, en el teléfono: quién firma y los correos, con la función
 *      del escritorio (el remitente entero, los ajustes con lo que ya había).
 *   7. Vendors, en el teléfono: la lista con lo que le falta a cada uno y
 *      su ficha (códigos de AQUÍ, entrega, correo); cada cambio por las
 *      funciones del escritorio (alta.cambiarVendor y las demás).
 *   6. Products, en el teléfono (Axel, "permitir set up desde el móvil",
 *      lámina "every step, right there", A): directo al primero al que le
 *      falta algo, uno a la vez; cada toque se guarda con las funciones
 *      del escritorio; lo propuesto, con "Use"; sin productos, primero
 *      los nombres pegados.
 *   3. El primer conteo, por el camino del escritorio (ciclo y escáner);
 *      sin productos, no.
 *   4. "Setup" en More sólo mientras la locación es nueva, y se va al
 *      cerrar el conteo.
 *   5. Un paso que no se puede leer dice lo que contestó, sin tapar a
 *      los demás.
 *
 *   node tools/test-alta-telefono.js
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
const txt = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');

const P = (n, x) => Object.assign({ item: n, name: n, code: 'STN1', vendor: 'SOUTHERN', value: 20, category: 'Vodka', bottleSizeMl: 750, suggested: 4 }, x || {});
function montar(o) {
  o = o || {};
  const dom = new JSDOM(`<!doctype html><html><body class="m-shell"><div id="mScreens"></div><button id="mMoreAlta" hidden></button></body></html>`,
    { url: 'https://x.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.matchMedia = (q) => ({ matches: /min-width: 641px/.test(q) ? !!o.escritorio : false });
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://sb', SUPABASE_KEY: 'k', ACCOUNT_ID: 'wjm', LOCATION_NAME: 'The Jockey Tavern' };
  if (o.sinPermiso) w.document.documentElement.classList.add('bs-sin-ajustes_locacion');
  let cerrado = false;
  const hecho = [], banda = [], llamadas = [];
  w.fetch = async (u) => {
    if (/count_sessions/.test(u)) {
      if (o.conteoFalla) return { ok: false, status: 500, text: async () => 'boom' };
      return { ok: true, json: async () => (o.yaConto || cerrado) ? [{ id: 1 }] : [] };
    }
    if (/select=name,toast_restaurant_guid/.test(u)) return { ok: true, json: async () => [
      { name: 'The Crown Tavern', toast_restaurant_guid: CR }, { name: 'The Jockey Tavern', toast_restaurant_guid: null }] };
    if (/toast_sales_days/.test(u)) return { ok: true, json: async () => [] };
    if (/location_settings\?location_id=in/.test(u)) return { ok: true, json: async () => [{ location_id: 'c', marginedge_unit_id: 'u-cr' }] };
    if (/select=toast_restaurant_guid/.test(u)) return { ok: true, json: async () => [{ toast_restaurant_guid: o.sinToast ? null : 'g' }] };
    if (/locations\?account_id=eq\.[^&]+&select=id,name/.test(u)) return { ok: true, json: async () => [{ id: 'c', name: 'The Crown Tavern' }, { id: 'j', name: 'The Jockey Tavern' }] };
    if (/vendor_code_mappings\?location_id=in/.test(u)) return { ok: true, json: async () => [{ vendor: 'SOUTHERN' }, { vendor: 'RNDC' }] };
    return { ok: true, json: async () => [] };
  };
  w.state = { master: o.master || [P("Tito's"), P('Aperol', { value: 0 })] };
  w.BarStockVendorMappingCloud = { listMappings: async () => [{ vendor: 'SOUTHERN', search_term: 'STN' }],
    replaceMappings: async (r) => { hecho.push('reglas:' + r.map(x => x.vendor + '=' + (x.search_term || (x.is_numeric ? '#' : ''))).join(',')); return r; } };
  w.BarStockVendorDefaults = { getAllDefaults: async () => o.fichas || [{ vendor: 'SOUTHERN', delivery_day: 3, delivery_time: '16:00:00' }],
    saveDelivery: async (v, d, h) => { hecho.push(`entrega:${v}:${d}:${h}`); return { ok: true }; },
    saveEmail: async (v, e) => { hecho.push(`correo:${v}:${e}`); return { ok: true }; },
    removeVendor: async (v) => { hecho.push('quitar:' + v); return { ok: true }; } };
  w.BarStockLocationSettings = { getSettings: async () => { if (o.correosFalla) throw new Error('401 JWT expired'); return { reply_to_email: 'a@b.co', report_recipients: 'r@x.co', morning_recipients: '' }; },
    saveSettings: async (x) => { hecho.push('ajustes:' + JSON.stringify(x)); return true; } };
  w.BarStockSenderProfile = { getProfile: async () => ({ name: 'Axel', title: '', email: 'axel@x.co', phone: '' }),
    saveProfile: async (x) => { hecho.push('firma:' + JSON.stringify(x)); return true; } };
  w.BarStockZones = { cargar: async () => [] };
  w.BarStockIntegrations = { cargarUnidad: async () => '',
    llamar: async (a, p) => { llamadas.push('me-' + a + ':' + p.restaurantUnitId);
      return o.meFalla ? { ok: false, error: 'That MarginEdge restaurant is already linked to The Crown Tavern.' } : { ok: true, nombre: 'Jockey Tavern' }; } };
  w.BarStockMarginEdgeConnect = {
    restaurantes: async () => [{ id: 'u-jk', nombre: 'Jockey Tavern' }, { id: 'u-cr', nombre: 'The Crown Tavern' }, { id: 'u-hv', nombre: 'Harvest Seasonal' }],
    conectar: async (u, n, op) => {
      llamadas.push('conectar:' + u + ':' + !!op.guardado);
      const pasos = ['Restaurant found', 'Copying the catalog', 'Invoices of this cycle', 'Matching what is obvious'];
      op.alCambiar({ fase: 1, detalle: { unit: n, cat: '1,200 products so far' }, pasos, corriendo: true });
      await new Promise(r => setTimeout(r, 30));
      op.alCambiar({ fase: 3, detalle: { unit: n, cat: '2,400 products', inv: '6 invoices · 40 lines', match: '180 matched automatically' }, pasos,
        hecho: { productos: 2400, facturas: 6, emparejados: 180, dudosos: 12 }, corriendo: false });
    } };
  w.BarStockAdminApi = { llamar: async (a) => a === 'listLocations' ? { ok: true, locations: [{ id: 'j', name: 'The Jockey Tavern' }] }
    : { ok: true, people: [{ id: 1, access: [{ locationId: 'j' }] }], roles: [] } };
  let est = 'step1';
  w.BarStockWeeklyCycle = { estado: () => est, empezarDeNuevo: async () => { hecho.push('ciclo'); est = 'step2'; } };
  w.BarStockScanCount = { open: () => hecho.push('escaner') };
  w.BarStockMobile = { enBanda: (t, s) => banda.push(t + ' | ' + s), alVolverBanda: () => {}, salirBanda: () => {}, sinPestana: () => {}, alIrse: () => () => {} };
  w.BarStockDevPanel = { llamar: async (prov, accion, params) => {
    llamadas.push(accion + (params && params.restaurante ? ':' + params.restaurante : '') + (params && params.fecha ? ':' + params.fecha : ''));
    if (accion === 'restaurants') return { ok: true, restaurantes: [
      { guid: CR, nombre: 'The Crown Tavern', acceso: true }, { guid: JK, nombre: 'Jockey Tavern', acceso: true },
      { guid: HV, nombre: 'Harvest Seasonal', acceso: false, status: 403 }] };
    if (accion === 'vincular') return o.vincularFalla ? { ok: false, error: 'That Toast restaurant is already linked to The Crown Tavern.' } : { ok: true, guid: params.restaurante, nombre: 'Jockey Tavern' };
    if (accion === 'sync') return { ok: true };
    return { ok: false };
  } };
  w.BarStockMobileSettings = { abrirPanel: (p) => hecho.push('panel:' + p) };
  const oyentes = [];
  w.BarStockEvents = { on: (e, f) => oyentes.push([e, f]) };
  w.eval(leer('src/vendor-delivery.js'));
  w.eval(leer('src/bar-packages.js'));
  // Jockey tiene su hoja desde el 2026-12-12: el caso "sin hoja" se
  // prueba quitándosela.
  if (o && o.sinHoja) delete w.BarStockBarPackages.POR_LOCACION[15362];
  w.eval(leer('src/alta-locacion.js'));
  w.eval(leer('src/mobile-alta.js'));
  // El alta ya empezado (hay productos o códigos): aquí se prueban los
  // pasos; la bienvenida, en test-alta-bienvenida.
  w.BarStockAlta.empezado = async () => true;
  const guardados = [];
  w.BarStockAlta.leerOtras = async () => o.otrasFalla ? Promise.reject(new Error('locations answered 500')) : [
    { item_name: 'Aperol', vendor: 'SOUTHERN', value: 24, category: 'Liqueur', bottle_size_ml: 750, _loc: 'The Crown Tavern' }].concat(o.otras || []);
  w.BarStockAlta.leerFacturas = async () => o.facFalla ? Promise.reject(new Error('marginedge answered 500')) : new Map(o.fac || []);
  // El guardado de verdad (alta.guardarUno → guardarCampos, un PATCH por
  // producto; el código, por BarStockItemEdit.renombrar): se mira qué sale.
  w.BarStockInventoryCloud = { fetchLocationId: async () => 'loc-1' };
  w.BarStockItemEdit = { renombrar: async (r, o) => { guardados.push(['codigo', r.item, o.codigo]); r.code = o.codigo; } };
  const fetch0 = w.fetch;
  w.fetch = async (u, op) => {
    if (op && op.method === 'PATCH' && /inventory_items/.test(u)) {
      guardados.push(['campos', decodeURIComponent((/item_name=eq\.([^&]+)/.exec(u) || [])[1] || ''), op.body]);
      return { ok: true, status: 204, text: async () => '' };
    }
    return fetch0(u, op);
  };
  w.BarStockAlta.anadir = async (filas) => { guardados.push(['anadir', filas.map(f => f.item).join(',')]);
    filas.forEach(f => w.state.master.push({ item: f.item, code: '', vendor: 'UNKNOWN', value: 0, category: '', bottleSizeMl: null })); return { anadidos: filas.length }; };
  return { w, D: w.document, hecho, banda, oyentes, guardados, llamadas, cerrar: () => { cerrado = true; } };
}
const CR = 'aaaaaaaa-0000-0000-0000-000000000001', JK = 'aaaaaaaa-0000-0000-0000-000000000003', HV = 'aaaaaaaa-0000-0000-0000-000000000004';
const listo = () => espera(80);
const fila = (D, n) => [...D.querySelectorAll('.m-alta .m-alta-f')].find(f => txt(f.querySelector('b')).startsWith(n + ' '));

(async () => {
  grupo('1. Se abre sola, con cómo va cada paso');
  {
    const { w, D, hecho, banda, oyentes, cerrar } = montar();
    await listo();
    prueba('una locación sin conteo cerrado abre Setup', !!D.querySelector('.m-alta'));
    prueba('decidido: se encarga (la bienvenida de antes no sale)', await w.BarStockMobileAlta.decidido === true);
    prueba('"Setup" aparece en More', D.getElementById('mMoreAlta').hidden === false);
    prueba('la banda: "Setup Jockey" y cuántos pasos están listos', banda.some(b => /^Setup Jockey \| 2 of 4 steps ready$/.test(b)), banda.join(' / '));
    prueba('1 Vendors: 1 of 1 ready', /1 of 1 ready/.test(txt(fila(D, 1))));
    prueba('2 Products: lo que falta, en ámbar', /2 · 1 missing something/.test(txt(fila(D, 2))) && !!fila(D, 2).querySelector('.am'));
    prueba('3 Emails: Ready (la regla del escritorio)', /Ready/.test(txt(fila(D, 3))));
    prueba('5 Connections: 1 of 2, TripleSeat listo (Jockey ya tiene su hoja)', /1 of 2 connected · TripleSeat ready/.test(txt(fila(D, 5))), txt(fila(D, 5)));
    prueba('6 People: 1 at Jockey', /1 at Jockey/.test(txt(fila(D, 6))));
    prueba('nada queda en "Computer": los siete pasos son botones con ›', [1, 2, 3, 4, 5, 6, 7].every(n => !/Computer/.test(txt(fila(D, n)))) && [1, 2, 3, 4, 5, 6, 7].every(n => fila(D, n).tagName === 'BUTTON' && fila(D, n).querySelector('.ti-chevron-right')));
    fila(D, 4).click();
    prueba('Zones abre su panel de Settings, el de siempre', hecho.join(',') === 'panel:zones' && !D.querySelector('.m-alta'), hecho.join(','));
    w.BarStockMobileAlta.abrir(); await listo();
    fila(D, 6).click();
    prueba('People abre el suyo', hecho.join(',') === 'panel:zones,panel:bartenders');
    w.BarStockMobileAlta.abrir(); await listo();
    D.getElementById('maGo').click(); await listo();
    prueba('"Start the first count": el ciclo y luego el escáner', hecho.slice(2).join(',') === 'ciclo,escaner', hecho.join(','));
    const fin = oyentes.find(x => x[0] === 'inventoryUpdated');
    await fin[1]();
    prueba('sin conteo cerrado, "Setup" sigue en More', D.getElementById('mMoreAlta').hidden === false);
    cerrar(); await fin[1]();
    prueba('con el conteo cerrado, "Setup" se va de More', D.getElementById('mMoreAlta').hidden === true);
  }

  grupo('3. Products en el teléfono, uno a la vez (A)');
  {
    const { w, D, banda, guardados } = montar({ master: [P("Tito's"), P('Aperol', { value: 0, category: '', bottleSizeMl: null }), P('Jameson', { code: '' })] });
    await listo();
    fila(D, 2).click();
    await listo();
    const Z = () => D.querySelector('.m-alta');
    prueba('la banda: Products, el paso y cuántos listos', banda.some(b => /^Products \| Step 2 of 7 · 1 of 3 ready$/.test(b)), banda.slice(-2).join(' / '));
    prueba('directo al primero al que le falta algo, sin lista', /Product 1 of 2 to finish/.test(txt(Z())) && txt(Z().querySelector('.m-altp-nm')) === 'Aperol' && !Z().querySelector('.m-alta-f'));
    prueba('lo que le falta, en ámbar; lo que tiene, no', [...Z().querySelectorAll('.m-altp-lb.am')].map(txt).join(',') === 'PRICE,CATEGORY,BOTTLE', [...Z().querySelectorAll('.m-altp-lb.am')].map(txt).join(','));
    prueba('lo propuesto, con su "Use" y de dónde sale', /like Crown/.test(txt(Z())) && !!Z().querySelector('[data-pusa="value"]') && /Use \$24\.00/.test(txt(Z())) && !Z().querySelector('[data-pusa="vendor"]'));
    Z().querySelector('[data-pusa="value"]').click();
    await listo();
    prueba('"Use" guarda sólo ese campo', JSON.stringify(guardados.at(-1)) === JSON.stringify(['campos', 'Aperol', '{"value":24}']), JSON.stringify(guardados));
    Z().querySelector('[data-pb="750"]').click();
    await listo();
    prueba('un toque en una botella la guarda', JSON.stringify(guardados.at(-1)) === JSON.stringify(['campos', 'Aperol', '{"bottle_size_ml":750}']), JSON.stringify(guardados.at(-1)));
    prueba('…y queda elegida', !!Z().querySelector('[data-pb="750"].on'));
    Z().querySelector('[data-pc="Liqueur"]').click();
    await listo();
    prueba('sin nada que le falte, sigue en su sitio (no salta)', txt(Z().querySelector('.m-altp-nm')) === 'Aperol' && !Z().querySelector('.m-altp-lb.am'));
    D.getElementById('maGo').click();
    await listo();
    prueba('Next › lleva al siguiente que faltaba', txt(Z().querySelector('.m-altp-nm')) === 'Jameson' && /Product 2 of 2 to finish/.test(txt(Z())) && txt(D.getElementById('maGo')) === 'Done');
    const c = D.getElementById('mapCode'); c.value = 'STN 10442'; c.dispatchEvent(new w.Event('change'));
    await listo();
    prueba('el código, por la función de renombrar', JSON.stringify(guardados.at(-1)) === JSON.stringify(['codigo', 'Jameson', 'STN 10442']));
    const pr = D.getElementById('mapPrecio'); pr.value = 'abc'; pr.dispatchEvent(new w.Event('change'));
    await listo();
    prueba('un precio que no es un número no se guarda y se dice', /"abc" is not a price/.test(txt(Z())) && guardados.at(-1)[0] === 'codigo');
    D.getElementById('maGo').click();
    await listo();
    prueba('al final, cuántos quedan listos y vuelta a Setup', /3 of 3|All 3 products are ready/.test(txt(Z())) && txt(D.getElementById('maGo')) === 'Back to Setup', txt(Z()));
    D.getElementById('maGo').click();
    await listo();
    prueba('Back to Setup vuelve a la lista de pasos', !!fila(D, 1) && banda.at(-1).startsWith('Setup Jockey'));
  }
 grupo('3a. El código también se propone (Axel, 2027-01-01: "No sugiere los codigos. Y deberia")');
  {
    const V = (n) => P(n, { code: '', vendor: 'UNKNOWN', value: 0, category: '', bottleSizeMl: null });
    const { w, D, guardados } = montar({ master: [V('Absolut Citron Vodka'), V('Eagle Rare Bourbon'), P('Nada', { code: '' })],
      otras: [{ item_name: 'Absolut Citron Vodka', code: '8000', vendor: 'LOOP', value: 24.99, category: 'Vodka', bottle_size_ml: 750, _loc: 'The Crown Tavern' }],
      fac: [['EAGLE RARE BOURBON', [{ c: '6017', mia: true, plcb: true, n: 2, ult: '2026-12-01' }]]] });
    w.normalizeName = (s) => String(s || '').trim().toUpperCase().replace(/\s+/g, ' ');
    w.inferVendor = (c) => /^\d+$/.test(c) ? 'LOOP' : 'UNKNOWN';
    await listo(); fila(D, 2).click(); await listo();
    const Z = () => D.querySelector('.m-alta'), cod = () => Z().querySelector('[data-pusa="code"]');
    prueba('sale "Use 8000" bajo Code', !!cod() && txt(cod()) === 'Use 8000' && cod().classList.contains('sug'), txt(Z()));
    prueba('tocarlo guarda el código, por su función', (cod().click(), await listo(), JSON.stringify(guardados[0]) === '["codigo","Absolut Citron Vodka","8000"]'), JSON.stringify(guardados));
    prueba('…y ya no se propone', !cod() && D.getElementById('mapCode').value === '8000');
    D.getElementById('maGo').click(); await listo();
    prueba('el de la factura dice de dónde sale, y propone LOOP', txt(cod()) === 'Use 6017' && /from your invoices/.test(txt(Z())) && /Use LOOP/.test(txt(Z())), txt(Z()));
    guardados.length = 0;
    Z().querySelector('[data-p="usar"]').click(); await listo();
    prueba('"Use the suggestions" se lleva también el código', guardados[0] && guardados[0][0] === 'codigo' && guardados[0][2] === '6017' && guardados.slice(1).some(g => /"vendor":"LOOP"/.test(g[2])), JSON.stringify(guardados));
    D.getElementById('maGo').click(); await listo();
    prueba('sin nada que proponer, no sale', !cod());
    const f = montar({ facFalla: true, master: [V('X')] });
    await listo(); fila(f.D, 2).click(); await listo();
    prueba('si las facturas no se leen, lo dice', /Could not read the invoices for the codes/.test(txt(f.D.querySelector('.m-alta'))));
  }
  grupo('3b. Previous y quitar el vendor (Axel, 2026-12-12: "botón previous por si cometimos un error en el anterior" y dejar un producto sin proveedor)');
  {
    const { w, D, guardados } = montar({ master: [P("Tito's"), P('Aperol', { value: 0, category: '', bottleSizeMl: null }), P('Jameson', { code: '' })] });
    await listo();
    fila(D, 2).click();
    await listo();
    const Z = () => D.querySelector('.m-alta');
    const ant = () => D.getElementById('maAnt');
    prueba('en el primero no hay Previous: Next sigue solo', !ant() && !!D.getElementById('maGo') && !D.getElementById('maAcc'));
    D.getElementById('maGo').click();
    await listo();
    prueba('en el segundo, Previous junto a Next, en el mismo bloque de abajo', !!ant() && !!D.getElementById('maAcc') && ant().parentNode === D.getElementById('maGo').parentNode
      && /Previous/.test(ant().getAttribute('aria-label') || '') && !!ant().querySelector('.ti-chevron-left'));
    ant().click();
    await listo();
    prueba('Previous vuelve al anterior, aunque ya esté listo', txt(Z().querySelector('.m-altp-nm')) === 'Aperol' && /Product 1 of 2 to finish/.test(txt(Z())) && !ant());
    prueba('el vendor puesto se ve elegido', !!Z().querySelector('[data-pv="SOUTHERN"].on'));
    Z().querySelector('[data-pv="SOUTHERN"]').click();
    await listo();
    prueba('tocar otra vez el vendor elegido lo quita (se guarda sin vendor)', JSON.stringify(guardados.at(-1)) === JSON.stringify(['campos', 'Aperol', '{"vendor":"UNKNOWN"}']), JSON.stringify(guardados.at(-1)));
    prueba('…ningún vendor queda elegido y VENDOR sale como lo que falta', !Z().querySelector('[data-pv].on') && [...Z().querySelectorAll('.m-altp-lb.am')].map(txt).includes('VENDOR'));
    prueba('…y SOUTHERN sigue en la lista para volver a elegirlo', !!Z().querySelector('[data-pv="SOUTHERN"]'));
    Z().querySelector('[data-pv="SOUTHERN"]').click();
    await listo();
    prueba('elegirlo otra vez lo guarda', JSON.stringify(guardados.at(-1)) === JSON.stringify(['campos', 'Aperol', '{"vendor":"SOUTHERN"}']) && !!Z().querySelector('[data-pv="SOUTHERN"].on'));
    D.getElementById('maGo').click(); await listo();
    D.getElementById('maGo').click(); await listo();
    prueba('al final también hay Previous, para volver al último', /ready/.test(txt(Z())) && !!ant() && txt(D.getElementById('maGo')) === 'Back to Setup');
    ant().click();
    await listo();
    prueba('…y vuelve al último producto', txt(Z().querySelector('.m-altp-nm')) === 'Jameson');
  }
  grupo('3p. El par, grande y el primero (Axel, 2026-12-12, lámina "Setup · the Par", A)');
  {
    const { w, D, guardados } = montar({ master: [P('Aperol', { suggested: 0 })] });
    await listo();
    fila(D, 2).click();
    await listo();
    const Z = () => D.querySelector('.m-alta');
    const lbs = [...Z().querySelectorAll('.m-altp-lb')].map(txt);
    prueba('PAR es el primer campo, antes del código', lbs[0] === 'PAR' && lbs[1] === 'CODE', lbs.join(','));
    prueba('sin par, en ámbar y "Set the par"', [...Z().querySelectorAll('.m-altp-lb.am')].map(txt).join(',') === 'PAR' && /Set the par/.test(txt(Z().querySelector('.m-altp-par'))));
    prueba('el − no baja de 0', Z().querySelector('[data-ppar="-1"]').disabled);
    prueba('el par nunca se propone (ni su "Use")', !Z().querySelector('[data-pusa="suggested"]'));
    Z().querySelector('[data-ppar="1"]').click();
    await listo();
    prueba('+ guarda el par: un PATCH sólo de suggested', JSON.stringify(guardados.at(-1)) === JSON.stringify(['campos', 'Aperol', '{"suggested":1}']), JSON.stringify(guardados.at(-1)));
    prueba('…y se ve: 1 bottle, sin ámbar', /^1\s*bottle$/.test(txt(Z().querySelector('.m-altp-parn'))) && !Z().querySelector('.m-altp-lb.am'));
    let pad = null;
    w.BarStockNumPad = { abrir: (o) => { pad = o; } };
    Z().querySelector('[data-p="parnum"]').click();
    prueba('tocar el número abre el teclado, sin medias', !!pad && pad.medias === false && pad.inicial === '1');
    const res = await pad.guardar(12);
    await listo();
    prueba('el teclado guarda el par escrito', res.ok === true && JSON.stringify(guardados.at(-1)) === JSON.stringify(['campos', 'Aperol', '{"suggested":12}']) && /^12\s*bottles$/.test(txt(Z().querySelector('.m-altp-parn'))), JSON.stringify(guardados.at(-1)));
  }
  {
    const { w, D, guardados } = montar({ master: [] });
    await listo();
    fila(D, 2).click();
    await listo();
    const Z = () => D.querySelector('.m-alta');
    prueba('sin productos: primero los nombres, con Add apagado', !!D.getElementById('mapNombres') && D.getElementById('maGo').disabled);
    const t = D.getElementById('mapNombres'); t.value = "Tito's\nAperol\n\nTito's"; t.dispatchEvent(new w.Event('input', { bubbles: true }));
    prueba('cuenta los nombres sin repetir y enciende Add', /2 names · 2 new/.test(txt(Z())) && txt(D.getElementById('maGo')) === 'Add 2 products' && !D.getElementById('maGo').disabled, txt(Z()));
    D.getElementById('maGo').click();
    await listo();
    prueba('los añade (sólo añade) y va al primero', JSON.stringify(guardados.at(-1)) === JSON.stringify(['anadir', "Tito's,Aperol"]) && txt(Z().querySelector('.m-altp-nm')) === "Tito's", JSON.stringify(guardados));
  }
  {
    const { D } = montar({ otrasFalla: true, master: [P('Aperol', { value: 0 })] });
    await listo();
    fila(D, 2).click();
    await listo();
    prueba('si no se leen las otras locaciones, lo dice y sigue sin propuestas', /Could not read your other locations: locations answered 500/.test(txt(D.querySelector('.m-alta'))) && !D.querySelector('[data-pusa]'));
  }

  grupo('4. Vendors en el teléfono');
  {
    const { w, D, banda, hecho } = montar({ fichas: [{ vendor: 'SOUTHERN', delivery_day: 3, delivery_time: '16:00:00' }, { vendor: 'BREAKTHRU' }] });
    await listo();
    fila(D, 1).click();
    await listo();
    const Z = () => D.querySelector('.m-alta');
    const fv = (n) => [...Z().querySelectorAll('[data-vabrir]')].find(b => b.dataset.vabrir === n);
    prueba('la banda: Vendors, el paso y cuántos listos', banda.some(b => /^Vendors \| Step 1 of 7 · 1 of 2 ready$/.test(b)), banda.slice(-2).join(' / '));
    prueba('SOUTHERN listo, con sus códigos y su entrega', /✓ Codes STN · Wed/.test(txt(fv('SOUTHERN'))), txt(fv('SOUTHERN')));
    prueba('BREAKTHRU: lo que le falta, en ámbar (el correo no cuenta)', /Codes and delivery missing/.test(txt(fv('BREAKTHRU'))) && !!fv('BREAKTHRU').querySelector('.am'), txt(fv('BREAKTHRU')));
    prueba('añadir: los de las otras locaciones, sin los que ya están', !!Z().querySelector('[data-vadd="RNDC"]') && !Z().querySelector('[data-vadd="SOUTHERN"]'));
    fv('BREAKTHRU').click();
    await listo();
    prueba('su ficha, con su nombre en la banda', banda.at(-1) === 'BREAKTHRU | Vendor' && !!D.getElementById('mavPref'));
    const pf = D.getElementById('mavPref'); pf.value = 'btj'; pf.dispatchEvent(new w.Event('change'));
    await listo();
    prueba('los códigos guardan TODAS las reglas de la locación, con la nueva', hecho.at(-1) === 'reglas:SOUTHERN=STN,BREAKTHRU=BTJ', hecho.at(-1));
    const antes = hecho.length;
    Z().querySelector('[data-vdia="2"]').click();
    await listo();
    prueba('el día solo no guarda medio horario', hecho.length === antes && !!Z().querySelector('[data-vdia="2"].on'));
    const hr = D.getElementById('mavHora'); hr.value = hr.options[hr.options.length - 3].value; hr.dispatchEvent(new w.Event('change'));
    await listo();
    prueba('con la hora, la entrega se guarda', /^entrega:BREAKTHRU:2:/.test(hecho.at(-1)), hecho.at(-1));
    const ml = D.getElementById('mavMail'); ml.value = ' orders@bt.test '; ml.dispatchEvent(new w.Event('change'));
    await listo();
    prueba('el correo, limpio', hecho.at(-1) === 'correo:BREAKTHRU:orders@bt.test');
    D.getElementById('maGo').click();
    await listo();
    prueba('Done vuelve a la lista, ya con los dos listos', banda.at(-1) === 'Vendors | Step 1 of 7 · 2 of 2 ready', banda.at(-1));
    Z().querySelector('[data-vadd="RNDC"]').click();
    await listo();
    prueba('+ RNDC crea su ficha', hecho.at(-1) === 'correo:RNDC:' && !!fv('RNDC'));
    const nv = D.getElementById('mavNuevo'); nv.value = 'triage'; nv.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter' }));
    await listo();
    prueba('uno nuevo por su nombre, en mayúsculas', hecho.at(-1) === 'correo:TRIAGE:' && !!fv('TRIAGE'));
    fv('TRIAGE').click(); await listo();
    Z().querySelector('[data-v="quitar"]').click(); await listo();
    prueba('quitar pide un segundo toque', /Tap again to remove TRIAGE/.test(txt(Z())) && !hecho.includes('quitar:TRIAGE'));
    Z().querySelector('[data-v="quitar"]').click(); await listo();
    prueba('…y al segundo se va, con sus reglas', hecho.includes('quitar:TRIAGE') && !fv('TRIAGE'));
    D.getElementById('maGo').click();
    await listo();
    prueba('Next: Products › lleva al paso 2', /^Products \| Step 2 of 7/.test(banda.at(-1)), banda.at(-1));
  }

  grupo('5. Emails en el teléfono');
  {
    const { w, D, banda, hecho } = montar();
    await listo();
    fila(D, 3).click();
    await listo();
    const Z = () => D.querySelector('.m-alta');
    const inp = (k) => Z().querySelector(`input[data-ck="${k}"]`);
    prueba('la banda: Emails, el paso y si está listo', banda.at(-1) === 'Emails | Step 3 of 7 · Ready', banda.at(-1));
    prueba('lo que ya tenía la locación, puesto', inp('name').value === 'Axel' && inp('reply_to_email').value === 'a@b.co');
    inp('title').value = 'Bar manager'; inp('title').dispatchEvent(new w.Event('change'));
    await listo();
    prueba('quien firma se guarda con sus cuatro campos', hecho.at(-1) === 'firma:' + JSON.stringify({ name: 'Axel', title: 'Bar manager', email: 'axel@x.co', phone: '' }), hecho.at(-1));
    const n = hecho.length;
    inp('reply_to_email').value = 'no-es-correo'; inp('reply_to_email').dispatchEvent(new w.Event('change'));
    await listo();
    prueba('un correo mal escrito no se guarda y se dice', hecho.length === n && /"no-es-correo" is not an email/.test(txt(Z())));
    inp('morning_recipients').value = 'gm@x.co, bar@x.co'; inp('morning_recipients').dispatchEvent(new w.Event('change'));
    await listo();
    prueba('los ajustes, con TODO lo que ya tenía la locación', hecho.at(-1) === 'ajustes:' + JSON.stringify({ reply_to_email: 'a@b.co', report_recipients: 'r@x.co', morning_recipients: 'gm@x.co, bar@x.co' }), hecho.at(-1));
    D.getElementById('maGo').click();
    await listo();
    prueba('Next: Zones › abre su panel de Settings', hecho.at(-1) === 'panel:zones' && !D.querySelector('.m-alta'));
  }

  grupo('6. Connections en el teléfono: Toast se conecta aquí');
  {
    const { w, D, banda, hecho, llamadas } = montar({ sinToast: true });
    await listo();
    fila(D, 5).click();
    await listo();
    const Z = () => D.querySelector('.m-alta');
    const car = (n) => [...Z().querySelectorAll('.m-alta-car')].find(c => txt(c.querySelector('.m-altx-t b')) === n);
    prueba('la banda: Connections, el paso y cuántas conectadas', banda.at(-1) === 'Connections | Step 5 of 7 · 0 of 2 connected', banda.at(-1));
    prueba('Toast sin conectar pide su restaurante, sin Supabase', /Not connected/.test(txt(car('Toast'))) && /Pick Jockey's restaurant/.test(txt(car('Toast'))) && !/Supabase/.test(txt(Z())));
    const r = (g) => car('Toast').querySelector(`[data-xg="${g}"]`);
    prueba('el que se llama como la locación, propuesto con Connect', !!r(JK) && txt(r(JK)) === 'Connect' && r(JK).closest('.m-altx-r').classList.contains('sug'));
    prueba('lo de otra locación, sin botón: "In use · Crown"', !r(CR) && /In use · Crown/.test(txt(car('Toast'))));
    prueba('lo que el login no abre, sin botón y con su código', !r(HV) && /Can't open it \(403\)/.test(txt(car('Toast'))));
    prueba('MarginEdge también se elige aquí, con su lista', /Pick Jockey's restaurant/.test(txt(car('MarginEdge'))) && !!car('MarginEdge').querySelector('[data-xm]'));
    prueba('TripleSeat: 15362, con su hoja y sin medir', /Location 15362/.test(txt(car('TripleSeat'))) && /bar packages are known; what each package uses is not measured yet/.test(txt(car('TripleSeat'))), txt(car('TripleSeat')));
    r(JK).click();
    await espera(300);
    prueba('Connect va al servidor con ese restaurante', llamadas.includes('vincular:' + JK), llamadas.join(','));
    prueba('…y después carga la historia de ventas, día por día', llamadas.filter(l => l.startsWith('sync')).length === 90, String(llamadas.filter(l => l.startsWith('sync')).length));
    prueba('Toast conectado, con su nombre y la historia cargada', /● Connected/.test(txt(car('Toast'))) && /Linked to Jockey Tavern/.test(txt(car('Toast'))) && /Sales history loaded · 90 days/.test(txt(car('Toast'))), txt(car('Toast')));
    D.getElementById('maGo').click();
    await listo();
    prueba('Next: People › abre su panel de Settings', hecho.at(-1) === 'panel:bartenders' && !D.querySelector('.m-alta'));
  }
  {
    const { D, llamadas } = montar({ sinToast: true, vincularFalla: true });
    await listo();
    fila(D, 5).click();
    await listo();
    D.querySelector(`[data-xg="${JK}"]`).click();
    await listo();
    const Z = D.querySelector('.m-alta');
    prueba('si el servidor dice que no, lo dice y Toast sigue sin conectar', /already linked to The Crown Tavern/.test(txt(Z)) && /Not connected/.test(txt(Z)) && !llamadas.some(l => l.startsWith('sync')));
    D.querySelector('[data-x="verpegar"]').click();
    const g = D.getElementById('maxGuid');
    g.value = 'no-es-un-guid';
    D.querySelector('[data-x="pegar"]').click();
    await listo();
    prueba('pegar un GUID mal escrito: lo dice y no llama', llamadas.filter(l => l.startsWith('vincular')).length === 1 && /look right/.test(txt(D.querySelector('.m-alta'))), txt(D.querySelector('.m-alta')).slice(0, 200));
  }

  grupo('7. MarginEdge en el paso 5, como Toast');
  {
    const { D, banda, llamadas } = montar();
    await listo();
    fila(D, 5).click();
    await listo();
    const Z = () => D.querySelector('.m-alta');
    const car = (n) => [...Z().querySelectorAll('.m-alta-car')].find(c => txt(c.querySelector('.m-altx-t b')) === n);
    const m = (id) => car('MarginEdge').querySelector(`[data-xm="${id}"]`);
    prueba('MarginEdge sin conectar pide su restaurante', /Not connected/.test(txt(car('MarginEdge'))) && /Pick Jockey's restaurant/.test(txt(car('MarginEdge'))), txt(car('MarginEdge')));
    prueba('el que se llama como la locación, propuesto con Connect', !!m('u-jk') && txt(m('u-jk')) === 'Connect' && m('u-jk').closest('.m-altx-r').classList.contains('sug'));
    prueba('el de otra locación, sin botón: "In use · Crown"', !m('u-cr') && /In use · Crown/.test(txt(car('MarginEdge'))));
    prueba('los demás, con Use', !!m('u-hv') && txt(m('u-hv')) === 'Use');
    m('u-jk').click();
    await espera(10);
    prueba('Connect va al servidor (vincular) y después conecta sin volver a guardar', llamadas.includes('me-vincular:u-jk') && llamadas.includes('conectar:u-jk:true'), llamadas.join(','));
    prueba('mientras, el avance paso a paso', /Copying the catalog · 1,200 products so far/.test(txt(car('MarginEdge'))) && !!car('MarginEdge').querySelector('.m-altx-p.run'), txt(car('MarginEdge')));
    await listo();
    prueba('al terminar: conectado, lo hecho y lo que queda para la computadora', /● Connected/.test(txt(car('MarginEdge'))) && /180 matched automatically/.test(txt(car('MarginEdge'))) &&
      /12 products need your eye/.test(txt(car('MarginEdge'))) && /Match products/.test(txt(car('MarginEdge'))), txt(car('MarginEdge')));
    prueba('la banda cuenta las dos conectadas', banda.at(-1) === 'Connections | Step 5 of 7 · 2 of 2 connected', banda.at(-1));
  }
  {
    const { D, llamadas } = montar({ meFalla: true });
    await listo();
    fila(D, 5).click();
    await listo();
    D.querySelector('[data-xm="u-jk"]').click();
    await listo();
    const t = txt(D.querySelector('.m-alta'));
    prueba('si el servidor dice que no, lo dice, sigue sin conectar y no conecta', /already linked to The Crown Tavern/.test(t) && !llamadas.some(l => l.startsWith('conectar')) &&
      /Not connected/.test(txt([...D.querySelectorAll('.m-alta-car')].find(c => /MarginEdge/.test(txt(c.querySelector('.m-altx-t')))))), t.slice(0, 300));
  }

  grupo('2. Sin productos, un fallo, y cuándo no se abre');
  {
    const { D } = montar({ master: [], correosFalla: true });
    await listo();
    prueba('sin productos, el botón apagado y dice por qué', D.getElementById('maGo').disabled && /add the products in step 2 first/.test(txt(D.querySelector('.m-alta'))));
    prueba('un paso que no se lee dice lo que contestó', /Could not read: 401 JWT expired/.test(txt(fila(D, 3))) && /1 of 1 ready/.test(txt(fila(D, 1))));
  }
  for (const [n, o] of [['ya contó', { yaConto: true }], ['en el escritorio', { escritorio: true }], ['sin permiso', { sinPermiso: true }], ['si no se puede saber', { conteoFalla: true }]]) {
    const { w, D } = montar(o);
    await listo();
    prueba('no se abre ' + n, !D.querySelector('.m-alta') && await w.BarStockMobileAlta.decidido === false && D.getElementById('mMoreAlta').hidden);
  }

  console.log(`\n${ok} ok, ${mal} mal`);
  process.exit(mal ? 1 : 0);
})();
