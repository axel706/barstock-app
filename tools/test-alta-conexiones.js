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
 *   3. "Set up MarginEdge" cierra el asistente (quedándose en el paso 5)
 *      y abre el asistente de MarginEdge de Settings.
 *   4. Si algo no se puede leer, lo dice con lo que contestó.
 *   5. No bloquea Next.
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
  const escrituras = [], ajustes = [];
  w.fetch = async (u, op) => {
    if (op && op.method && op.method !== 'GET') escrituras.push(u);
    if (/count_sessions/.test(u)) return { ok: true, json: async () => [] };
    if (/select=toast_restaurant_guid/.test(u)) {
      if (o.toastFalla) return { ok: false, status: 401, text: async () => 'JWT expired' };
      return { ok: true, json: async () => [{ toast_restaurant_guid: o.guid || null }] };
    }
    return { ok: true, json: async () => [] };
  };
  w.BarStockVendorMappingCloud = { listMappings: async () => [], replaceMappings: async r => r };
  w.BarStockVendorDefaults = { getAllDefaults: async () => [], saveDelivery: async () => ({ ok: true }), saveEmail: async () => ({ ok: true }), removeVendor: async () => ({ ok: true }) };
  w.BarStockIntegrations = { cargarUnidad: async () => o.unidad || '', nombreUnidad: () => o.unidadNombre || '' };
  w.openSettingsModal = () => ajustes.push('abrir');
  w.showSettingsPanel = (p) => ajustes.push(p);
  w.localStorage.setItem('bs-alta-paso:' + w.BARSTOCK_CONFIG.LOCATION_NAME, '5');
  w.eval(leer('src/bar-packages.js'));
  w.eval(leer('src/alta-locacion.js'));
  w.eval(leer('src/desk-alta.js'));
  return { w, D: w.document, escrituras, ajustes };
}
const listo = async (w) => { await espera(40); await w.BarStockDeskAlta._cola(); await espera(5); };
const con = (D, n) => [...D.querySelectorAll('#alWz .alz-con')].find(c => txt(c.querySelector('b')) === n);

(async () => {
  grupo('1. Jockey, nueva: nada conectado');
  {
    const { w, D, escrituras, ajustes } = montar();
    await listo(w);
    const Z = D.getElementById('alWz');
    prueba('paso 5 de 7: Connections', /STEP 5 OF 7 · CONNECTIONS/.test(txt(Z)), txt(Z).slice(0, 60));
    prueba('Toast: sin conectar, dice dónde se pone (toast_restaurant_guid)', /Not connected/.test(txt(con(D, 'Toast'))) && /locations\.toast_restaurant_guid/.test(txt(con(D, 'Toast'))));
    prueba('MarginEdge: sin conectar, con "Set up MarginEdge"', /Not connected/.test(txt(con(D, 'MarginEdge'))) && !!con(D, 'MarginEdge').querySelector('[data-ajustes="integrations"]'));
    prueba('TripleSeat: Jockey es la 15362, sin hoja de paquetes todavía', /Location 15362/.test(txt(con(D, 'TripleSeat'))) && /No bar packages sheet yet/.test(txt(con(D, 'TripleSeat'))), txt(con(D, 'TripleSeat')));
    prueba('…y sin hoja no dice "Connected" (no reconoce ningún paquete)', /Needs its sheet/.test(txt(con(D, 'TripleSeat'))) && !/● Connected/.test(txt(con(D, 'TripleSeat'))));
    prueba('el pie: 0 of 2 y TripleSeat esperando su hoja; Next sigue', /0 of 2 connected · TripleSeat waiting for its sheet/.test(txt(Z.querySelector('.alz-pie'))) && !!Z.querySelector('[data-ir="sig"]'), txt(Z.querySelector('.alz-pie')));
    prueba('no escribe nada en la base', escrituras.length === 0, escrituras.join(','));
    con(D, 'MarginEdge').querySelector('[data-ajustes]').click();
    prueba('"Set up MarginEdge" cierra el asistente y abre su asistente de Settings', !D.getElementById('alWz') && ajustes.join(',') === 'abrir,integrations', ajustes.join(','));
    prueba('…quedándose en el paso 5 para volver', w.localStorage.getItem('bs-alta-paso:The Jockey Tavern') === '5');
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

  console.log(`\n${ok} ok, ${mal} mal`);
  process.exit(mal ? 1 : 0);
})();
