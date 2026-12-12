#!/usr/bin/env node
/*
 * ── El alta de una locación, paso 5: las conexiones ───────────────────
 *
 * Lo que se protege (Axel, 2026-12-02):
 *   1. Dice cómo está cada conexión con lo que hay de verdad: Toast por
 *      locations.toast_restaurant_guid, MarginEdge por el restaurante
 *      elegido (cargarUnidad), TripleSeat por bar-packages (su id, su hoja
 *      y su consumo medido).
 *   2. No conecta nada por su cuenta: no escribe en la base.
 *   3. MarginEdge se conecta aquí como Toast (Axel, 2026-12-02: "¿por qué
 *      no podemos conectar MarginEdge desde el teléfono?"): la lista que ve
 *      la clave, el propuesto, lo de otra locación sin botón; lo guarda el
 *      SERVIDOR (`vincular`) y luego el catálogo, las facturas y lo obvio,
 *      con su avance. "Open" (conectado) lleva a su panel de Settings.
 *   4. Si algo no se puede leer, lo dice con lo que contestó.
 *   5. No bloquea Next.
 *   6. Toast se conecta desde aquí (Axel, 2026-12-02, lámina A: "¿no
 *      debe ser más fácil?"): los restaurantes que abre el login, el que
 *      se llama como la locación propuesto, lo que usa otra locación sin
 *      botón; conectar lo guarda el SERVIDOR (`vincular`) y después carga
 *      la historia de ventas día por día, con su avance; un fallo se dice.
 *
 *   node tools/test-alta-conexiones.js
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

function montar(o) {
  o = o || {};
  const dom = new JSDOM(`<!doctype html><html><body class="dk"><nav id="dkLado"><div class="dk-lista"></div></nav></body></html>`,
    { url: 'https://x.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://sb', SUPABASE_KEY: 'k', ACCOUNT_ID: 'wjm', LOCATION_NAME: o.loc || 'The Jockey Tavern' };
  const escrituras = [], ajustes = [], llamadas = [];
  w.fetch = async (u, op) => {
    if (op && op.method && op.method !== 'GET') escrituras.push(u);
    if (/count_sessions/.test(u)) return { ok: true, json: async () => [] };
    if (/select=name,toast_restaurant_guid/.test(u)) return { ok: true, json: async () => [
      { name: 'The Crown Tavern', toast_restaurant_guid: CR }, { name: "Will's & Bill's", toast_restaurant_guid: WB }, { name: 'The Jockey Tavern', toast_restaurant_guid: null }] };
    if (/toast_sales_days/.test(u)) return { ok: true, json: async () => o.dias || [] };
    if (/locations\?account_id=eq\.[^&]+&select=id,name$/.test(u)) return { ok: true, json: async () => [{ id: 'c', name: 'The Crown Tavern' }, { id: 'j', name: 'The Jockey Tavern' }] };
    if (/location_settings\?location_id=in/.test(u)) return { ok: true, json: async () => [{ location_id: 'c', marginedge_unit_id: 'u-cr' }] };
    if (/select=toast_restaurant_guid/.test(u)) {
      if (o.toastFalla) return { ok: false, status: 401, text: async () => 'JWT expired' };
      return { ok: true, json: async () => [{ toast_restaurant_guid: o.guid || null }] };
    }
    return { ok: true, json: async () => [] };
  };
  w.BarStockVendorMappingCloud = { listMappings: async () => [], replaceMappings: async r => r };
  w.BarStockVendorDefaults = { getAllDefaults: async () => [], saveDelivery: async () => ({ ok: true }), saveEmail: async () => ({ ok: true }), removeVendor: async () => ({ ok: true }) };
  w.BarStockIntegrations = { cargarUnidad: async () => o.unidad || '', nombreUnidad: () => o.unidadNombre || '',
    llamar: async (a, p) => { llamadas.push({ accion: 'me-' + a, params: p });
      return o.meFalla ? { ok: false, error: 'That MarginEdge restaurant is already linked to The Crown Tavern.' } : { ok: true, nombre: 'Jockey Tavern' }; } };
  w.BarStockMarginEdgeConnect = {
    restaurantes: async () => [{ id: 'u-cr', nombre: 'The Crown Tavern' }, { id: 'u-jk', nombre: 'Jockey Tavern' }],
    conectar: async (u, n, op) => {
      llamadas.push({ accion: 'me-conectar', params: { u, guardado: !!op.guardado } });
      op.alCambiar({ fase: 2, detalle: { unit: n, cat: '2,400 products', inv: '3 of 6 invoices' }, pasos: ['Restaurant found', 'Copying the catalog', 'Invoices of this cycle', 'Matching what is obvious'], corriendo: true });
      await new Promise(r => setTimeout(r, 30));
      op.alCambiar({ fase: 3, detalle: { unit: n, cat: '2,400 products', inv: '6 invoices · 40 lines', match: '180 matched automatically' }, pasos: ['Restaurant found', 'Copying the catalog', 'Invoices of this cycle', 'Matching what is obvious'], hecho: { productos: 2400, facturas: 6, emparejados: 180, dudosos: 0 }, corriendo: false });
    } };
  w.BarStockInventoryCloud = { fetchLocationId: async () => 'loc-jockey' };
  w.BarStockDevPanel = { llamar: async (prov, accion, params) => {
    llamadas.push({ accion, params });
    if (accion === 'restaurants') return o.restFalla ? { ok: false, paso: 'grupo', status: 401 } : { ok: true, restaurantes: [
      { guid: CR, nombre: ' The Crown Tavern', acceso: true }, { guid: WB, nombre: "Will's + Bill's", acceso: true },
      { guid: JK, nombre: 'Jockey Tavern', acceso: true }, { guid: HV, nombre: 'Harvest Seasonal', acceso: false, status: 403 }] };
    if (accion === 'vincular') return o.vincularFalla ? { ok: false, error: 'That Toast restaurant is already linked to The Crown Tavern.' } : { ok: true, guid: params.restaurante, nombre: 'Jockey Tavern' };
    if (accion === 'sync') {
      if (o.syncFallaEn && llamadas.filter(l => l.accion === 'sync').length === o.syncFallaEn) return { ok: false, paso: 'categorias', status: 500 };
      return { ok: true };
    }
    return { ok: false };
  } };
  w.openSettingsModal = () => ajustes.push('abrir');
  w.showSettingsPanel = (p) => ajustes.push(p);
  w.localStorage.setItem('bs-alta-paso:' + w.BARSTOCK_CONFIG.LOCATION_NAME, '5');
  w.eval(leer('src/bar-packages.js'));
  // Jockey tiene su hoja desde el 2026-12-12: el caso "sin hoja" se
  // prueba quitándosela.
  if (o && o.sinHoja) delete w.BarStockBarPackages.POR_LOCACION[15362];
  w.eval(leer('src/alta-locacion.js'));
  w.eval(leer('src/desk-alta.js'));
  // El alta ya empezado (hay productos o códigos): aquí se prueban los
  // pasos; la bienvenida, en test-alta-bienvenida.
  w.BarStockAlta.empezado = async () => true;
  return { w, D: w.document, escrituras, ajustes, llamadas };
}
const CR = 'aaaaaaaa-0000-0000-0000-000000000001', WB = 'aaaaaaaa-0000-0000-0000-000000000002',
  JK = 'aaaaaaaa-0000-0000-0000-000000000003', HV = 'aaaaaaaa-0000-0000-0000-000000000004';
const listo = async (w) => { await espera(40); await w.BarStockDeskAlta._cola(); await espera(5); };
const con = (D, n) => [...D.querySelectorAll('#alWz .alz-con')].find(c => txt(c.querySelector('b')) === n);

(async () => {
  grupo('1. Jockey, nueva: nada conectado');
  {
    const { w, D, escrituras, ajustes } = montar();
    await listo(w);
    const Z = D.getElementById('alWz');
    prueba('paso 5 de 7: Connections', /STEP 5 OF 7 · CONNECTIONS/.test(txt(Z)), txt(Z).slice(0, 60));
    prueba('Toast: sin conectar, pide elegir su restaurante (no manda a Supabase)', /Not connected/.test(txt(con(D, 'Toast'))) && /Pick Jockey's restaurant/.test(txt(con(D, 'Toast'))) && !/Supabase/.test(txt(con(D, 'Toast'))));
    const m = (id) => con(D, 'MarginEdge').querySelector(`[data-t5m="${id}"]`);
    prueba('MarginEdge: sin conectar, pide su restaurante aquí', /Not connected/.test(txt(con(D, 'MarginEdge'))) && /Pick Jockey's restaurant/.test(txt(con(D, 'MarginEdge'))), txt(con(D, 'MarginEdge')));
    prueba('…el que se llama como la locación, propuesto; el de Crown, "In use" sin botón', !!m('u-jk') && txt(m('u-jk')) === 'Connect' && !m('u-cr') && /In use · Crown/.test(txt(con(D, 'MarginEdge'))));
    prueba('TripleSeat: Jockey es la 15362, con su hoja (2026-12-12) y sin medir', /Location 15362/.test(txt(con(D, 'TripleSeat'))) && /● Connected/.test(txt(con(D, 'TripleSeat'))) &&
      /bar packages are known; what each package uses is not measured yet/.test(txt(con(D, 'TripleSeat'))), txt(con(D, 'TripleSeat')));
    prueba('el pie: 0 of 2 y TripleSeat listo; Next sigue', /0 of 2 connected · TripleSeat ready/.test(txt(Z.querySelector('.alz-pie'))) && !!Z.querySelector('[data-ir="sig"]'), txt(Z.querySelector('.alz-pie')));
    prueba('no escribe nada en la base', escrituras.length === 0, escrituras.join(','));
  }
  {
    const { w, D } = montar({ sinHoja: true });
    await listo(w);
    const Z = D.getElementById('alWz');
    prueba('sin hoja de paquetes: lo dice', /Location 15362/.test(txt(con(D, 'TripleSeat'))) && /No bar packages sheet yet/.test(txt(con(D, 'TripleSeat'))), txt(con(D, 'TripleSeat')));
    prueba('…y sin hoja no dice "Connected" (no reconoce ningún paquete)', /Needs its sheet/.test(txt(con(D, 'TripleSeat'))) && !/● Connected/.test(txt(con(D, 'TripleSeat'))));
    prueba('el pie: TripleSeat esperando su hoja', /0 of 2 connected · TripleSeat waiting for its sheet/.test(txt(Z.querySelector('.alz-pie'))), txt(Z.querySelector('.alz-pie')));
  }

  grupo('1b. Conectar MarginEdge desde el paso 5');
  {
    const { w, D, llamadas, ajustes } = montar();
    await listo(w);
    con(D, 'MarginEdge').querySelector('[data-t5m="u-jk"]').click();
    await espera(10);
    prueba('va al servidor (vincular) y conecta sin que el navegador guarde', llamadas.some(l => l.accion === 'me-vincular' && l.params.restaurantUnitId === 'u-jk' && l.params.locationId === 'loc-jockey') &&
      llamadas.some(l => l.accion === 'me-conectar' && l.params.guardado));
    prueba('mientras, el avance de cada paso', /Invoices of this cycle · 3 of 6 invoices/.test(txt(con(D, 'MarginEdge'))) && !!con(D, 'MarginEdge').querySelector('.alz-mep.run'), txt(con(D, 'MarginEdge')));
    await listo(w); await espera(40);
    prueba('al terminar: conectado, con lo emparejado y "Open"', /● Connected/.test(txt(con(D, 'MarginEdge'))) && /180 matched automatically/.test(txt(con(D, 'MarginEdge'))) &&
      !!con(D, 'MarginEdge').querySelector('[data-ajustes="integrations"]'), txt(con(D, 'MarginEdge')));
    prueba('el pie cuenta MarginEdge', /1 of 2 connected/.test(txt(D.querySelector('#alWz .alz-pie'))), txt(D.querySelector('#alWz .alz-pie')));
    con(D, 'MarginEdge').querySelector('[data-ajustes]').click();
    prueba('"Open" cierra el asistente y abre su panel de Settings', !D.getElementById('alWz') && ajustes.join(',') === 'abrir,integrations', ajustes.join(','));
    prueba('…quedándose en el paso 5 para volver', w.localStorage.getItem('bs-alta-paso:The Jockey Tavern') === '5');
  }
  {
    const { w, D, llamadas } = montar({ meFalla: true });
    await listo(w);
    con(D, 'MarginEdge').querySelector('[data-t5m="u-jk"]').click();
    await listo(w); await espera(20);
    prueba('si el servidor dice que no: lo que dijo, sin conectar y sin catálogo', /already linked to The Crown Tavern/.test(txt(con(D, 'MarginEdge'))) && /Not connected/.test(txt(con(D, 'MarginEdge'))) &&
      !llamadas.some(l => l.accion === 'me-conectar'), txt(con(D, 'MarginEdge')));
  }

  grupo('2. Crown: todo conectado');
  {
    const { w, D } = montar({ loc: 'The Crown Tavern', guid: 'abc-123', unidad: '639', unidadNombre: 'The Crown Tavern (ME)' });
    await listo(w);
    prueba('Toast conectado', /● Connected/.test(txt(con(D, 'Toast'))));
    prueba('MarginEdge con el nombre de su restaurante', /Paired with The Crown Tavern \(ME\)/.test(txt(con(D, 'MarginEdge'))));
    prueba('TripleSeat con su hoja y su consumo medido', /bar packages are known, and what each package uses is measured/.test(txt(con(D, 'TripleSeat'))), txt(con(D, 'TripleSeat')));
    prueba('2 of 2', /2 of 2 connected · TripleSeat ready/.test(txt(D.querySelector('#alWz .alz-pie'))));
  }

  grupo('3. Sin TripleSeat, y un fallo');
  {
    const { w, D } = montar({ loc: 'Harvest Seasonal', toastFalla: true });
    await listo(w);
    prueba('Harvest no usa TripleSeat: lo dice', /Not used here/.test(txt(con(D, 'TripleSeat'))));
    prueba('si no se puede leer Toast, lo que contestó', /Could not read/.test(txt(con(D, 'Toast'))) && /401: JWT expired/.test(txt(con(D, 'Toast'))), txt(con(D, 'Toast')));
  }


  grupo('4. Conectar Toast (lámina A)');
  {
    const { w, D, llamadas, escrituras } = montar();
    await listo(w);
    const T = () => con(D, 'Toast');
    const fila = (n) => [...T().querySelectorAll('.alz-tl')].find(f => txt(f).includes(n));
    prueba('Jockey propuesto, primero y con Connect', T().querySelector('.alz-tl.sug') === fila('Jockey Tavern') && /Connect/.test(txt(fila('Jockey Tavern'))) && /looks like this location/.test(txt(fila('Jockey Tavern'))));
    prueba('Crown y W&B: en uso por su locación, sin botón', /In use · Crown/.test(txt(fila('Crown'))) && !fila('Crown').querySelector('button') && /In use · Will's & Bill's/.test(txt(fila('Will'))));
    prueba('Harvest: el login no lo abre, dice qué contestó Toast', /can't open it \(403\)/.test(txt(fila('Harvest'))) && !fila('Harvest').querySelector('button'));
    fila('Jockey Tavern').querySelector('button').click();
    await listo(w); await espera(60);
    const v = llamadas.find(l => l.accion === 'vincular');
    prueba('Connect lo guarda por el servidor, con su GUID y la locación', v && v.params.restaurante === JK && v.params.locationId === 'loc-jockey', JSON.stringify(v));
    prueba('…sin escribir nada la app por su cuenta', escrituras.length === 0, escrituras.join(','));
    prueba('Connected · Linked to Jockey Tavern', /● Connected/.test(txt(T())) && /Linked to Jockey Tavern/.test(txt(T())), txt(T()));
    const syncs = llamadas.filter(l => l.accion === 'sync');
    prueba('y carga 90 días de ventas, uno por llamada, de ayer hacia atrás', syncs.length === 90 && syncs.every(x => x.params.locationId === 'loc-jockey' && /^\d{8}$/.test(x.params.businessDate)) && syncs[0].params.businessDate > syncs[89].params.businessDate, String(syncs.length));
    prueba('al terminar lo dice', /Sales history loaded · 90 days/.test(txt(T())), txt(T()));
    prueba('el pie cuenta Toast', /1 of 2 connected/.test(txt(D.querySelector('#alWz .alz-pie'))));
  }
  {
    const { w, D, llamadas } = montar({ syncFallaEn: 3 });
    await listo(w);
    [...con(D, 'Toast').querySelectorAll('.alz-tl')].find(f => /Jockey/.test(txt(f))).querySelector('button').click();
    await listo(w); await espera(60);
    prueba('si la historia falla, se para, dice dónde y ofrece reintentar', llamadas.filter(l => l.accion === 'sync').length === 3 &&
      /Stopped at \d{4}-\d{2}-\d{2} \(2 of 90 days loaded\): step "categorias" failed \(500\)/.test(txt(con(D, 'Toast'))) && !!con(D, 'Toast').querySelector('[data-t5="historia"]'), txt(con(D, 'Toast')));
  }
  {
    const { w, D } = montar({ vincularFalla: true });
    await listo(w);
    [...con(D, 'Toast').querySelectorAll('.alz-tl')].find(f => /Jockey/.test(txt(f))).querySelector('button').click();
    await listo(w);
    prueba('si el servidor no lo enlaza, lo que dijo, y sigue sin conectar', /already linked to The Crown Tavern/.test(txt(D.getElementById('alWz'))) && /Not connected/.test(txt(con(D, 'Toast'))));
  }
  {
    const { w, D, llamadas } = montar();
    await listo(w);
    con(D, 'Toast').querySelector('[data-t5="verpegar"]').click();
    const i = D.getElementById('altGuid');
    i.value = 'no-es-un-guid'; con(D, 'Toast').querySelector('[data-t5="pegar"]').click();
    await listo(w);
    prueba('pegar un GUID mal escrito: lo dice y no llama', /doesn’t look right/.test(txt(D.getElementById('alWz'))) && !llamadas.some(l => l.accion === 'vincular'));
    D.getElementById('altGuid').value = JK; con(D, 'Toast').querySelector('[data-t5="pegar"]').click();
    await listo(w);
    prueba('uno bueno va al servidor como los de la lista', llamadas.some(l => l.accion === 'vincular' && l.params.restaurante === JK));
  }
  {
    const { w, D } = montar({ restFalla: true });
    await listo(w);
    prueba('si Toast no da la lista, lo dice y deja pegar el GUID', /Could not ask Toast: step "grupo" failed \(401\)/.test(txt(con(D, 'Toast'))) && !!con(D, 'Toast').querySelector('[data-t5="verpegar"]'));
  }
  {
    const { w, D } = montar({ loc: 'The Crown Tavern', guid: 'abc', dias: [] });
    await listo(w);
    prueba('conectado sin ventas cargadas: ofrece cargarlas', !!con(D, 'Toast').querySelector('[data-t5="historia"]') && /Load 90 days of sales/.test(txt(con(D, 'Toast'))));
  }

  console.log(`\n${ok} ok, ${mal} mal`);
  process.exit(mal ? 1 : 0);
})();
