#!/usr/bin/env node
/*
 * ── El alta de una locación, paso 7: el primer conteo ─────────────────
 *
 * Lo que se protege (Axel, 2026-12-02):
 *   1. Dice cómo están los productos; lo que les falta NO bloquea el
 *      conteo (se cuenta igual y se rellena después).
 *   2. Sin productos no se puede empezar.
 *   3. Empieza por el camino del botón del ciclo: con el ciclo sin abrir,
 *      empezarDeNuevo() ANTES del escáner (Count solo avisaba de mezclar
 *      semanas, falso en una locación nueva); con un conteo abierto, lo
 *      retoma sin reiniciar nada.
 *   4. Lo que termina el alta es un conteo CERRADO: al cambiar el
 *      inventario, si ya lo hay, "Setup" se va sin recargar.
 *
 *   node tools/test-alta-conteo.js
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
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://sb', SUPABASE_KEY: 'k', ACCOUNT_ID: 'wjm', LOCATION_NAME: 'The Jockey Tavern' };
  const hecho = [];
  let cerrado = false;
  w.fetch = async (u) => {
    if (/count_sessions/.test(u)) return { ok: true, json: async () => cerrado ? [{ id: 1 }] : [] };
    return { ok: true, json: async () => [] };
  };
  w.state = { master: o.master || [] };
  let est = o.estado || 'step1';
  w.BarStockWeeklyCycle = { estado: () => est, empezarDeNuevo: async () => { hecho.push('ciclo'); est = 'step2'; } };
  w.BarStockScanCount = { open: () => hecho.push('escaner:' + est) };
  const oyentes = [];
  w.BarStockEvents = { on: (e, f) => oyentes.push([e, f]) };
  w.BarStockVendorMappingCloud = { listMappings: async () => [], replaceMappings: async r => r };
  w.BarStockVendorDefaults = { getAllDefaults: async () => [] };
  w.localStorage.setItem('bs-alta-paso:The Jockey Tavern', '7');
  w.eval(leer('src/alta-locacion.js'));
  // La bienvenida, ya vista: aquí se prueban los pasos (test-alta-bienvenida la suya).
  w.localStorage.setItem('bs-alta-bienvenida:' + w.BARSTOCK_CONFIG.LOCATION_NAME, '1');
  w.eval(leer('src/desk-alta.js'));
  return { w, D: w.document, hecho, oyentes, cerrar: () => { cerrado = true; } };
}
const listo = async () => { await espera(40); };
const P = (n, x) => Object.assign({ name: n, code: 'STN1', vendor: 'SOUTHERN', value: 20, category: 'Vodka', bottleSizeMl: 750 }, x || {});

(async () => {
  grupo('1. Los productos, sin bloquear');
  {
    const { w, D, hecho, oyentes, cerrar } = montar({ master: [P("Tito's"), P('Jameson', { value: 0 }), P('Aperol', { vendor: 'UNKNOWN' })] });
    await listo();
    const Z = () => D.getElementById('alWz');
    prueba('paso 7 de 7: First count, sin Next', /STEP 7 OF 7 · FIRST COUNT/.test(txt(Z())) && !Z().querySelector('[data-ir="sig"]'));
    prueba('cuántos están listos y cuántos no', /3 products · 1 ready · 2 missing something/.test(txt(Z())), txt(Z().querySelector('.alz-prod')));
    prueba('lo que falta no bloquea: el botón sigue activo', !Z().querySelector('[data-p7="contar"]').disabled && /does not stop the count/.test(txt(Z())));
    Z().querySelector('[data-ir="dos"]').click();
    prueba('"Fix in step 2" lleva al paso 2', /STEP 2 OF 7/.test(txt(Z())));
    for (let k = 0; k < 5; k++) Z().querySelector('[data-ir="sig"]').click();
    Z().querySelector('[data-p7="contar"]').click();
    await listo();
    prueba('con el ciclo sin abrir: primero el ciclo, luego el escáner', hecho.join(',') === 'ciclo,escaner:step2', hecho.join(','));
    prueba('el asistente se cierra, en el paso 7', !Z() && w.localStorage.getItem('bs-alta-paso:The Jockey Tavern') === '7');

    const fin = oyentes.find(o => o[0] === 'inventoryUpdated');
    prueba('escucha los cambios del inventario', !!fin);
    await fin[1]();
    prueba('sin conteo cerrado, "Setup" sigue', !!D.getElementById('dkAltaNav'));
    cerrar();
    await fin[1]();
    prueba('con el conteo cerrado, "Setup" se va sin recargar', !D.getElementById('dkAltaNav'));
  }

  grupo('2. Un conteo abierto, y sin productos');
  {
    const { D, hecho } = montar({ master: [P("Tito's")], estado: 'counting' });
    await listo();
    const Z = D.getElementById('alWz');
    prueba('con un conteo abierto: "Continue the count"', /A count is open/.test(txt(Z)) && /Continue the count/.test(txt(Z.querySelector('[data-p7="contar"]'))));
    Z.querySelector('[data-p7="contar"]').click();
    await listo();
    prueba('…lo retoma sin tocar el ciclo', hecho.join(',') === 'escaner:counting', hecho.join(','));
  }
  {
    const { D } = montar({ master: [] });
    await listo();
    const Z = D.getElementById('alWz');
    prueba('sin productos no se puede empezar, y dice por qué', Z.querySelector('[data-p7="contar"]').disabled && /Add the products in step 2 first/.test(txt(Z)));
  }

  console.log(`\n${ok} ok, ${mal} mal`);
  process.exit(mal ? 1 : 0);
})();
