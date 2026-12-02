#!/usr/bin/env node
/*
 * ── La bienvenida de Setup (Axel, 2026-12-02, lámina "the welcome (W2)",
 * A: "el logo de BarStock en lugar del emoji y una descripción breve de
 * todo lo que hace por ti"; el master "en esta pantalla") ──────────────
 *
 * Lo que se protege, en el teléfono y en el escritorio:
 *   1. Sale cada vez que Setup se abre SOLO mientras el alta no se ha
 *      empezado, y eso lo dicen los DATOS (Axel, el mismo día: "aparece
 *      siempre mientras el wizard no ha sido iniciado"; iniciado = "master
 *      o vendors configurados"): la locación no tiene productos ni reglas
 *      de códigos. "Start without it" no la apaga; si no se puede leer, no
 *      sale. Abierto a mano (More, la barra), tampoco. "What is Setup?" la
 *      vuelve a enseñar.
 *   2. Dice lo mismo en los dos: el texto vive una vez (alta-locacion).
 *   3. "Upload the master file" lee el archivo con la lectura del paso 2
 *      (deFilas, separar) y CUENTA antes de añadir: productos, con código,
 *      vendor sacado del código y lo que ya está. Añadir es otro toque y
 *      sólo añade lo nuevo; después, al paso 2.
 *   4. "Start without it" lleva al paso 1.
 *   5. Un archivo sin nombres o un fallo al añadir lo dice y no avanza.
 */
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const leer = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);
const espera = (ms) => new Promise(r => setTimeout(r, ms || 0));
const txt = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');

// Lo común: el archivo, la lectura de columnas, las reglas de vendor y el
// inventario. Lo de la base, simulado: aquí no se escribe nada de verdad.
function comun(w, o, hecho) {
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://sb', SUPABASE_KEY: 'k', ACCOUNT_ID: 'wjm', LOCATION_NAME: 'The Jockey Tavern' };
  w.state = { master: o.master || [{ item: 'Aperol', code: 'STN9', vendor: 'SOUTHERN' }] };
  w.parseFile = async () => ({ rows: o.filas || [
    { Item: "Tito's Handmade", Code: 'STN123' }, { Item: 'Aperol', Code: 'STN9' }, { Item: 'House Red', Code: '' }, { Item: 'Mystery Gin', Code: 'ZZ1' }] });
  w.detectColumns = (r) => ({ item: 'Item', code: 'Code' in r ? 'Code' : null });
  w.inferVendor = (c) => /^STN/.test(c) ? 'SOUTHERN' : 'UNKNOWN';
  // El insert de verdad de alta.anadir: se mira qué sale.
  w.BarStockInventoryCloud = { fetchLocationId: async () => 'loc-j' };
  w.fetch = async (u, op) => {
    if (op && op.method === 'POST' && /inventory_items/.test(u)) {
      if (o.anadirFalla) return { ok: false, status: 401, text: async () => 'JWT expired' };
      hecho.push('anadir:' + JSON.parse(op.body).map(f => f.item_name + '/' + f.vendor + '/' + f.on_hand + '/' + f.suggested).join(','));
      return { ok: true, status: 201, text: async () => '' };
    }
    // Sin conteo cerrado (o.conto, no): Setup se abre solo al cargar.
    if (/count_sessions/.test(u)) return { ok: true, json: async () => o.conto ? [{ id: 1 }] : [], text: async () => '' };
    // ¿Empezado? Un producto o una regla de código de ESTA locación.
    if (/inventory_items\?location_id=eq\.loc-j&select=item_name&limit=1/.test(u)) {
      if (o.leerFalla) return { ok: false, status: 500, text: async () => 'boom' };
      return { ok: true, json: async () => o.productos ? [{ item_name: 'Aperol' }] : [], text: async () => '' };
    }
    if (/vendor_code_mappings\?location_id=eq\.loc-j&select=vendor&limit=1/.test(u)) return { ok: true, json: async () => o.reglas ? [{ vendor: 'SOUTHERN' }] : [], text: async () => '' };
    return { ok: true, json: async () => [], text: async () => '' };
  };
  w.BarStockVendorMappingCloud = { listMappings: async () => [], replaceMappings: async r => r };
  w.BarStockVendorDefaults = { getAllDefaults: async () => [], saveDelivery: async () => ({ ok: true }), saveEmail: async () => ({ ok: true }), removeVendor: async () => ({ ok: true }) };
  w.BarStockInventoryRealtime = { recargar: async () => { hecho.push('recargar'); } };
  w.eval(leer('src/vendor-delivery.js'));
  w.eval(leer('src/bar-packages.js'));
  w.eval(leer('src/alta-locacion.js'));
  w.BarStockAlta.resumen = async () => ({ vendores: { total: 0, listos: 0 }, productos: { total: 1, listos: 0 }, correos: { listo: false }, zonas: { total: 0 }, conexiones: { toast: 'no', me: 'no' }, gente: { total: 0 }, conteo: {} });
}
function elegirArchivo(w, input) {
  Object.defineProperty(input, 'files', { value: [{ name: 'Jockey master.xlsx' }], configurable: true });
  input.dispatchEvent(new w.Event('change', { bubbles: true }));
}

function telefono(o) {
  o = o || {};
  const dom = new JSDOM(`<!doctype html><html><body class="m-shell"><div id="mScreens"></div><button id="mMoreAlta" hidden></button></body></html>`,
    { url: 'https://x.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  const hecho = [], banda = [];
  w.matchMedia = () => ({ matches: false });
  w.BarStockMobile = { enBanda: (t, s) => banda.push(t + ' | ' + s), alVolverBanda: () => {}, salirBanda: () => {}, sinPestana: () => {}, alIrse: () => () => {} };
  comun(w, o, hecho);
  w.eval(leer('src/mobile-alta.js'));
  return { w, D: w.document, hecho, banda };
}
function escritorio(o) {
  o = o || {};
  const dom = new JSDOM(`<!doctype html><html><body class="dk"><div id="headerLogo">Bar<span class="bs-stock">Stock</span><span class="brand-logo-pro">PRO</span></div><nav id="dkLado"><div class="dk-lista"></div></nav></body></html>`,
    { url: 'https://x.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  const hecho = [];
  w.matchMedia = () => ({ matches: true });
  comun(w, o, hecho);
  w.eval(leer('src/desk-alta.js'));
  return { w, D: w.document, hecho };
}
const listo = () => espera(120);

(async () => {
  grupo('1. Teléfono: una locación sin productos ni códigos');
  {
    const { w, D, hecho, banda } = telefono();
    await listo();
    const Z = () => D.querySelector('.m-alta');
    prueba('se abre sola con la bienvenida, con el logo de la banda', /Let's set up Jockey/.test(txt(Z())) && !!Z().querySelector('.m-logo .m-logo-st'), txt(Z()).slice(0, 80));
    prueba('lo que hace BarStock: sus seis cosas', w.BarStockAlta.QUE_HACE.length === 6 && w.BarStockAlta.QUE_HACE.every(x => txt(Z()).includes(x.t)));
    prueba('los tres bloques y lo que conviene tener a mano', /1 · Your stock/.test(txt(Z())) && /3 · First count/.test(txt(Z())) && /HAVE AT HAND/.test(txt(Z())));
    prueba('el botón es subir el master; "Start without it" debajo', /Upload the master file/.test(txt(D.getElementById('maGo'))) && /Start without it/.test(txt(Z())));
    prueba('la banda: Setup Jockey · Welcome', banda.at(-1) === 'Setup Jockey | Welcome', banda.at(-1));
    elegirArchivo(w, D.getElementById('maArchivo'));
    await listo();
    const t = txt(Z());
    prueba('al elegir el archivo, cuenta antes de añadir', /Jockey master\.xlsx/.test(t) && /Products\s*4/.test(t) && /With a code\s*2/.test(t) && /Vendor from the code\s*1/.test(t) && /Already here\s*1/.test(t), t);
    prueba('…y no ha añadido nada todavía', !hecho.some(h => h.startsWith('anadir')));
    prueba('"Add 3 products": sólo lo nuevo', txt(D.getElementById('maGo')) === 'Add 3 products', txt(D.getElementById('maGo')));
    D.getElementById('maGo').click();
    await listo();
    prueba('añade lo nuevo, el vendor del código de ESTA locación, on hand y par a 0', hecho.includes("anadir:Tito's Handmade/SOUTHERN/0/0,House Red/UNKNOWN/0/0,Mystery Gin/UNKNOWN/0/0"), hecho.join(' | '));
    prueba('relee el inventario', hecho.includes('recargar'));
    prueba('y lleva al paso 2 (Products)', /^Products \|/.test(banda.at(-1)) || /Step 2 of 7/.test(banda.at(-1)), banda.at(-1));
    prueba('no apunta nada en el navegador: lo dicen los datos', w.localStorage.length === 0);
  }
  {
    const { D, banda } = telefono();
    await listo();
    D.querySelector('[data-w="sin"]').click();
    await listo();
    prueba('"Start without it": al paso 1 (Vendors)', /^Vendors/.test(banda.at(-1)), banda.at(-1));
  }
  {
    const { D } = telefono();
    await listo();
    prueba('sin empezar, vuelve a salir la próxima vez ("Start without it" no la apaga)', /Let's set up Jockey/.test(txt(D.querySelector('.m-alta'))));
  }
  for (const [n, o] of [['con productos', { productos: true }], ['con reglas de códigos', { reglas: true }], ['si no se puede leer (no se enseña a ciegas)', { leerFalla: true }]]) {
    const { D } = telefono(o);
    await listo();
    prueba('empezado ' + n + ': Setup abre en sus pasos', !!D.querySelector('.m-alta') && !/Let's set up/.test(txt(D.querySelector('.m-alta'))) && !!D.querySelector('[data-ir="vendores"]'));
  }
  {
    const { D } = telefono({ productos: true });
    await listo();
    D.querySelector('[data-ir="bienvenida"]').click();
    await listo();
    prueba('"What is Setup?" la vuelve a enseñar, con "Back to Setup"', /Let's set up Jockey/.test(txt(D.querySelector('.m-alta'))) && /Back to Setup/.test(txt(D.querySelector('.m-alta'))));
    D.querySelector('[data-w="sin"]').click();
    await listo();
    prueba('…que vuelve a la lista', !!D.querySelector('[data-ir="vendores"]'));
  }
  {
    const { w, D } = telefono({ conto: true });
    await listo();
    w.BarStockMobileAlta.abrir();
    await listo();
    prueba('abierta a mano (More): sin la bienvenida', !!D.querySelector('.m-alta') && !/Let's set up/.test(txt(D.querySelector('.m-alta'))));
  }
  {
    const { w, D } = telefono({ filas: [{ Nada: '' }] });
    await listo();
    elegirArchivo(w, D.getElementById('maArchivo'));
    await listo();
    prueba('un archivo sin nombres: lo dice y sigue en la bienvenida', /No product names found in Jockey master\.xlsx/.test(txt(D.querySelector('.m-alta'))) && /Upload the master file/.test(txt(D.getElementById('maGo'))), txt(D.querySelector('.m-alta')).slice(-200));
  }
  {
    const { w, D } = telefono({ anadirFalla: true });
    await listo();
    elegirArchivo(w, D.getElementById('maArchivo'));
    await listo();
    D.getElementById('maGo').click();
    await listo();
    prueba('si añadir falla: lo que contestó, y sigue ahí', /JWT expired/.test(txt(D.querySelector('.m-alta'))) && /Add 3 products/.test(txt(D.getElementById('maGo'))));
  }

  grupo('2. Escritorio: la misma bienvenida en la ventana del asistente');
  {
    const { w, D, hecho } = escritorio();
    await listo();
    const Z = () => D.getElementById('alWz');
    prueba('se abre sola con ella, con el logo de la cabecera', /Let's set up Jockey/.test(txt(Z())) && !!Z().querySelector('.alb-logo .bs-stock'));
    prueba('dice lo mismo que el teléfono', w.BarStockAlta.QUE_HACE.every(x => txt(Z()).includes(x.t)) && w.BarStockAlta.BLOQUES.every(x => txt(Z()).includes(x.t)));
    elegirArchivo(w, D.getElementById('albArchivo'));
    await listo();
    prueba('cuenta lo del archivo', /Products\s*4/.test(txt(Z())) && /Vendor from the code\s*1/.test(txt(Z())), txt(Z()));
    Z().querySelector('[data-alb="anadir"]').click();
    await listo();
    prueba('añade lo nuevo y va al paso 2', hecho.some(h => h.startsWith('anadir:')) && /STEP 2 OF 7/.test(txt(Z())), txt(Z()).slice(0, 80));
    prueba('"What is Setup?" en cada paso', !!Z().querySelector('[data-ir="bienvenida"]'));
    Z().querySelector('[data-ir="bienvenida"]').click();
    await listo();
    prueba('…la vuelve a abrir, con "Back to Setup"', /Let's set up/.test(txt(Z())) && /Back to Setup/.test(txt(Z())));
    Z().querySelector('[data-alb="sin"]').click();
    await listo();
    prueba('…que vuelve al paso donde estaba', /STEP 2 OF 7/.test(txt(Z())));
  }
  {
    const { D } = escritorio({ reglas: true });
    await listo();
    prueba('empezado (reglas de códigos): directo a los pasos', /STEP 1 OF 7/.test(txt(D.getElementById('alWz'))));
  }
  {
    const { D } = escritorio({ leerFalla: true });
    await listo();
    prueba('si no se puede leer: directo a los pasos', /STEP 1 OF 7/.test(txt(D.getElementById('alWz'))));
  }
  {
    const { w, D } = escritorio({ conto: true });
    await listo();
    w.BarStockDeskAlta.abrir();
    await listo();
    prueba('abierta desde "Setup" de la barra: los pasos', /STEP 1 OF 7/.test(txt(D.getElementById('alWz'))), txt(D.getElementById('alWz')).slice(0, 120));
  }
  {
    const { D } = escritorio();
    await listo();
    D.querySelector('[data-alb="sin"]').click();
    await listo();
    prueba('"Start without it": al paso 1', /STEP 1 OF 7/.test(txt(D.getElementById('alWz'))));
  }

  console.log(`\n${ok} ok, ${mal} mal`);
  process.exit(mal ? 1 : 0);
})();
