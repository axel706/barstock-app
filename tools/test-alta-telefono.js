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

const P = (n, x) => Object.assign({ item: n, name: n, code: 'STN1', vendor: 'SOUTHERN', value: 20, category: 'Vodka', bottleSizeMl: 750 }, x || {});
function montar(o) {
  o = o || {};
  const dom = new JSDOM(`<!doctype html><html><body class="m-shell"><div id="mScreens"></div><button id="mMoreAlta" hidden></button></body></html>`,
    { url: 'https://x.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.matchMedia = (q) => ({ matches: /min-width: 641px/.test(q) ? !!o.escritorio : false });
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://sb', SUPABASE_KEY: 'k', ACCOUNT_ID: 'wjm', LOCATION_NAME: 'The Jockey Tavern' };
  if (o.sinPermiso) w.document.documentElement.classList.add('bs-sin-ajustes_locacion');
  let cerrado = false;
  const hecho = [], banda = [];
  w.fetch = async (u) => {
    if (/count_sessions/.test(u)) {
      if (o.conteoFalla) return { ok: false, status: 500, text: async () => 'boom' };
      return { ok: true, json: async () => (o.yaConto || cerrado) ? [{ id: 1 }] : [] };
    }
    if (/select=toast_restaurant_guid/.test(u)) return { ok: true, json: async () => [{ toast_restaurant_guid: 'g' }] };
    return { ok: true, json: async () => [] };
  };
  w.state = { master: o.master || [P("Tito's"), P('Aperol', { value: 0 })] };
  w.BarStockVendorMappingCloud = { listMappings: async () => [{ vendor: 'SOUTHERN', search_term: 'STN' }] };
  w.BarStockVendorDefaults = { getAllDefaults: async () => [{ vendor: 'SOUTHERN', delivery_day: 3, delivery_time: '16:00:00' }] };
  w.BarStockLocationSettings = { getSettings: async () => { if (o.correosFalla) throw new Error('401 JWT expired'); return { reply_to_email: 'a@b.co' }; } };
  w.BarStockSenderProfile = { getProfile: async () => ({ name: 'Axel' }) };
  w.BarStockZones = { cargar: async () => [] };
  w.BarStockIntegrations = { cargarUnidad: async () => '' };
  w.BarStockAdminApi = { llamar: async (a) => a === 'listLocations' ? { ok: true, locations: [{ id: 'j', name: 'The Jockey Tavern' }] }
    : { ok: true, people: [{ id: 1, access: [{ locationId: 'j' }] }], roles: [] } };
  let est = 'step1';
  w.BarStockWeeklyCycle = { estado: () => est, empezarDeNuevo: async () => { hecho.push('ciclo'); est = 'step2'; } };
  w.BarStockScanCount = { open: () => hecho.push('escaner') };
  w.BarStockMobile = { enBanda: (t, s) => banda.push(t + ' | ' + s), alVolverBanda: () => {}, salirBanda: () => {}, sinPestana: () => {}, alIrse: () => () => {} };
  w.BarStockMobileSettings = { abrirPanel: (p) => hecho.push('panel:' + p) };
  const oyentes = [];
  w.BarStockEvents = { on: (e, f) => oyentes.push([e, f]) };
  w.eval(leer('src/bar-packages.js'));
  w.eval(leer('src/alta-locacion.js'));
  w.eval(leer('src/mobile-alta.js'));
  const guardados = [];
  w.BarStockAlta.leerOtras = async () => o.otrasFalla ? Promise.reject(new Error('locations answered 500')) : [
    { item_name: 'Aperol', vendor: 'SOUTHERN', value: 24, category: 'Liqueur', bottle_size_ml: 750, _loc: 'The Crown Tavern' }];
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
  return { w, D: w.document, hecho, banda, oyentes, guardados, cerrar: () => { cerrado = true; } };
}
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
    prueba('la banda: "Setup Jockey" y lo de la computadora', banda.some(b => /^Setup Jockey \| On the computer: 2 of 3 ready$/.test(b)), banda.join(' / '));
    prueba('1 Vendors: 1 of 1 ready', /1 of 1 ready/.test(txt(fila(D, 1))));
    prueba('2 Products: lo que falta, en ámbar', /2 · 1 missing something/.test(txt(fila(D, 2))) && !!fila(D, 2).querySelector('.am'));
    prueba('3 Emails: Ready (la regla del escritorio)', /Ready/.test(txt(fila(D, 3))));
    prueba('5 Connections: 1 of 2, TripleSeat sin hoja', /1 of 2 connected · TripleSeat needs its sheet/.test(txt(fila(D, 5))), txt(fila(D, 5)));
    prueba('6 People: 1 at Jockey', /1 at Jockey/.test(txt(fila(D, 6))));
    prueba('lo de la computadora no es botón ni lleva ›', [1, 3, 5].every(n => fila(D, n).tagName === 'DIV' && /Computer/.test(txt(fila(D, n))) && !fila(D, n).querySelector('.ti-chevron-right')));
    prueba('Products, Zones, People y First count sí: botones con ›', [2, 4, 6, 7].every(n => fila(D, n).tagName === 'BUTTON' && fila(D, n).querySelector('.ti-chevron-right')));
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
    prueba('directo al primero al que le falta algo, sin lista', /1 of 2 missing something/.test(txt(Z())) && txt(Z().querySelector('.m-altp-nm')) === 'Aperol' && !Z().querySelector('.m-alta-f'));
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
    prueba('Next › lleva al siguiente que faltaba', txt(Z().querySelector('.m-altp-nm')) === 'Jameson' && /2 of 2 missing something/.test(txt(Z())) && txt(D.getElementById('maGo')) === 'Done');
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
