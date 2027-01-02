#!/usr/bin/env node
/*
 * ── El alta de una locación, paso 2: la tabla de los productos (A) ────
 *
 * Lo que se protege (Axel, 2026-12-02, lámina "step 1 and step 2"):
 *   1. Sin productos, primero los nombres: pegados o de un archivo; sólo
 *      se añade lo que no está (un insert), y la tabla sale después.
 *   2. Lo propuesto de otras locaciones va en azul y sólo en lo vacío;
 *      aceptarlo guarda SÓLO esos campos, nunca el código ni el par.
 *   3. Cada campo se guarda solo (un PATCH de esa columna); el código va
 *      por la función de renombrar y su vendor sale de las reglas de aquí.
 *   4. Pegar una columna de Excel rellena hacia abajo; Enter baja.
 *   5. Vendor para las elegidas; "Teach …?" aprende un prefijo sólo si
 *      tres o más lo comparten con el mismo vendor.
 *   6. Las filas no se mueven mientras se edita; lo que ya estaba listo,
 *      abajo en "Ready".
 *   7. Un fallo se dice con lo que contestó el servidor.
 *
 *   node tools/test-alta-tabla.js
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

const ALTA = leer('src/alta-locacion.js');
const WZ = leer('src/desk-alta.js');

function montar(o) {
  o = o || {};
  const dom = new JSDOM(`<!doctype html><html><body class="dk"><nav id="dkLado"><div class="dk-lista"></div></nav></body></html>`,
    { url: 'https://x.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://sb', SUPABASE_KEY: 'k', ACCOUNT_ID: 'wjm', LOCATION_NAME: 'The Jockey Tavern' };
  w.normalizeName = (s) => String(s || '').trim().toUpperCase().replace(/\s+/g, ' ');
  // Las reglas de Jockey: STN Southern, números LOOP.
  const reglas = [{ vendor: 'SOUTHERN', search_term: 'STN' }, { vendor: 'LOOP', is_numeric: true }];
  w.inferVendor = (c) => { const x = String(c || '').toUpperCase(); if (!x) return 'UNKNOWN'; for (const r of reglas) if (r.search_term && x.startsWith(r.search_term)) return r.vendor; return /^\d+$/.test(x) ? 'LOOP' : 'UNKNOWN'; };
  w.state = { master: (o.master || []).map(r => Object.assign({ code: '', vendor: 'UNKNOWN', value: 0, category: null, bottleSizeMl: null, suggested: 0, onHand: 0 }, r)) };
  const ll = { patch: [], post: [], renombres: [], reglas: [], recargas: 0, render: 0 };
  const OTRAS = [
    { item_name: 'Jameson Irish Whiskey', vendor: 'SOUTHERN', value: 28.5, category: 'Whiskey & Bourbon', bottle_size_ml: 1000, bottle_shape: 'jameson' },
    { item_name: 'Fireball', vendor: 'BREAKTHRU', value: 15.99, category: 'Whiskey & Bourbon', bottle_size_ml: 750 },
    { item_name: "Tito's Handmade Vodka", vendor: 'LOOP', value: 21.99, category: 'Vodka', bottle_size_ml: 1000 },
    { item_name: 'Absolut Citron Vodka', code: '8000', vendor: 'LOOP', value: 24.99, category: 'Vodka', bottle_size_ml: 750 }
  ];
  w.fetch = async (u, op) => {
    op = op || {};
    if (/count_sessions/.test(u)) return { ok: true, json: async () => [] };
    if (/\/locations\?/.test(u)) return { ok: true, json: async () => [{ id: 1, name: 'The Crown Tavern' }, { id: 4, name: 'The Jockey Tavern' }] };
    if (/vendor_code_mappings\?location_id=in/.test(u)) return { ok: true, json: async () => [] };
    if (/inventory_items\?location_id=eq\.1&select/.test(u)) return { ok: true, headers: { get: () => '0-3/4' }, json: async () => OTRAS.map(x => Object.assign({}, x)) };
    if (op.method === 'PATCH') {
      if (o.patchFalla) return { ok: false, status: 400, text: async () => 'invalid input syntax' };
      ll.patch.push({ u: decodeURIComponent(u), b: JSON.parse(op.body) }); return { ok: true, text: async () => '' };
    }
    if (op.method === 'POST' && /inventory_items/.test(u)) { ll.post.push(JSON.parse(op.body)); return { ok: true, text: async () => '' }; }
    return { ok: true, json: async () => [] };
  };
  w.BarStockInventoryCloud = { fetchLocationId: async () => 4 };
  w.BarStockItemEdit = { renombrar: async (row, c) => { ll.renombres.push([row.item, c.codigo]); row.code = c.codigo; return {}; } };
  w.BarStockInventoryRealtime = { recargar: async () => {
    ll.recargas++;
    ll.post.flat().forEach(f => { if (!w.state.master.some(r => r.item === f.item_name)) w.state.master.push({ item: f.item_name, code: f.code, vendor: f.vendor, value: f.value, category: f.category, bottleSizeMl: f.bottle_size_ml, suggested: 0, onHand: 0 }); });
  } };
  w.BarStockVendorMappingCloud = { listMappings: async () => reglas.slice(), replaceMappings: async (r) => { ll.reglas.push(r); reglas.length = 0; r.forEach(x => reglas.push(x)); return r; } };
  w.BarStockVendorDefaults = { getAllDefaults: async () => [{ vendor: 'BREAKTHRU' }], saveDelivery: async () => ({ ok: true }), saveEmail: async () => ({ ok: true }), removeVendor: async () => ({ ok: true }) };
  w.hydrateVendorMappings = async () => {};
  w.render = () => { ll.render++; };
  w.localStorage.setItem('bs-alta-paso:The Jockey Tavern', '2');
  w.eval(leer('src/rest-paginado.js'));
  w.eval(ALTA);
  w.eval(WZ);
  // El alta ya empezado (hay productos o códigos): aquí se prueban los
  // pasos; la bienvenida, en test-alta-bienvenida.
  w.BarStockAlta.empezado = async () => true;
  return { w, D: w.document, ll };
}
const listo = async (w) => { await espera(30); await w.BarStockDeskAlta._cola(); await espera(5); };

(async () => {
  grupo('1. Sin productos, primero los nombres');
  {
    const { w, D, ll } = montar({ master: [] });
    await listo(w);
    const Z = () => D.getElementById('alWz');
    prueba('el paso 2 abre con la caja de los nombres', /STEP 2 OF 7 · PRODUCTS/.test(txt(Z())) && !!Z().querySelector('#altNombres') && !Z().querySelector('.alt-f[data-n]'));
    const ta = Z().querySelector('#altNombres');
    ta.value = "Tito's Handmade Vodka\nJameson Irish Whiskey\n10031\tKahlua\n\nCasamigos Blanco";
    ta.dispatchEvent(new w.Event('input'));
    const b = Z().querySelector('[data-alt="anadir"]');
    prueba('cuenta los nombres al escribir', /4 names · 4 new/.test(txt(Z().querySelector('.alt-add-pie'))) && /Add 4 products/.test(b.textContent), txt(Z().querySelector('.alt-add-pie')));
    b.click();
    await listo(w);
    prueba('UN insert con los nuevos, on_hand y par a 0', ll.post.length === 1 && ll.post[0].length === 4 && ll.post[0].every(x => x.on_hand === 0 && x.suggested === 0));
    const k = ll.post[0].find(x => x.item_name === 'Kahlua');
    prueba('el código pegado va al código y su vendor sale de las reglas de aquí (números → LOOP)', k && k.code === '10031' && k.vendor === 'LOOP', JSON.stringify(k));
    prueba('lo propuesto de otras locaciones NO se escribe al añadir (se propone en la tabla)', ll.post[0].find(x => x.item_name === 'Jameson Irish Whiskey').value === 0);
    prueba('y luego relee el inventario y enseña la tabla', ll.recargas === 1 && Z().querySelectorAll('.alt-f[data-n]').length === 4 && /Added 4 products/.test(txt(Z())), txt(Z()).slice(0, 200));
  }

  grupo('1b. El código también se propone (Axel, 2027-01-01)');
  {
    const { w, D, ll } = montar({ master: [{ item: 'Absolut Citron Vodka' }, { item: 'Otro' }] });
    await listo(w);
    const f = (n) => [...D.querySelectorAll('#alWz .alt-f[data-n]')].find(x => x.dataset.n === n), c = () => f('Absolut Citron Vodka').querySelector('[data-c="code"]');
    prueba('en azul en su casilla, sin ponerlo', c().classList.contains('sug') && c().placeholder === '8000' && c().value === '' && !c().classList.contains('alz-vac'));
    prueba('sin nada que proponer, "Code" en ámbar', f('Otro').querySelector('[data-c="code"]').placeholder === 'Code' && f('Otro').querySelector('[data-c="code"]').classList.contains('alz-vac'));
    f('Absolut Citron Vodka').querySelector('[data-usar]').click();
    await listo(w);
    prueba('"Use" lo guarda por la función de renombrar, con lo demás', JSON.stringify(ll.renombres) === '[["Absolut Citron Vodka","8000"]]' && ll.patch.some(p => p.b.value === 24.99) && c().value === '8000', JSON.stringify(ll));
  }

  grupo('2. Lo propuesto, en azul y sólo en lo vacío');
  const M = [
    { item: 'Jameson Irish Whiskey', code: 'STN4410', vendor: 'SOUTHERN', suggested: 3 },
    { item: 'Fireball', code: 'BTJ0091' },
    { item: 'Casamigos Blanco' },
    { item: "Tito's Handmade Vodka", code: '10031', vendor: 'LOOP', value: 22.5 },
    { item: 'Aperol', code: 'STN1', vendor: 'SOUTHERN', value: 21, category: 'Liqueur', bottleSizeMl: 750, suggested: 6 }
  ];
  const { w, D, ll } = montar({ master: M });
  await listo(w);
  const Z = () => D.getElementById('alWz');
  const fila = (n) => [...Z().querySelectorAll('.alt-f[data-n]')].find(f => f.dataset.n === n);
  prueba('una fila por producto que falta; lo ya listo, abajo en "Ready · 1"', !!fila('Fireball') && !fila('Aperol') && /Ready · 1/.test(txt(Z().querySelector('.alt-listos'))));
  prueba('dice cuántos faltan', /5 products · 4 to finish/.test(txt(Z().querySelector('.alt-top'))), txt(Z().querySelector('.alt-top')));
  const j = fila('Jameson Irish Whiskey');
  prueba('precio, categoría y botella propuestos en azul', j.querySelector('[data-c="value"]').classList.contains('sug') && /28\.50/.test(j.querySelector('[data-c="value"]').placeholder) &&
    j.querySelector('[data-c="category"]').classList.contains('sug') && j.querySelector('[data-c="category"] option').textContent === 'Whiskey & Bourbon' &&
    j.querySelector('[data-c="bottleSizeMl"]').classList.contains('sug') && j.querySelector('[data-c="bottleSizeMl"] option').textContent === '1 L');
  prueba('dice de dónde sale ("like Crown Tavern") o que es nuevo en la cuenta', /like Crown Tavern/.test(txt(j)) && /new to the account/.test(txt(fila('Casamigos Blanco'))));
  prueba('lo puesto no se propone (el precio de Tito\'s)', !fila("Tito's Handmade Vodka").querySelector('[data-c="value"]').classList.contains('sug') && fila("Tito's Handmade Vodka").querySelector('[data-c="value"]').value === '22.5');
  prueba('el vendor sí se propone sin código que lo diga (Fireball → BREAKTHRU)', fila('Fireball').querySelector('[data-c="vendor"]').classList.contains('sug') && fila('Fireball').querySelector('[data-c="vendor"] option').textContent === 'BREAKTHRU');
  // El par se escribe en la tabla (2026-12-12): es de cada restaurante,
  // falta en ámbar y nunca va en azul.
  const pf = fila('Fireball').querySelector('[data-c="suggested"]');
  prueba('el par es un campo: vacío y en ámbar si falta (Fireball)', !!pf && pf.value === '' && pf.classList.contains('alz-vac'));
  prueba('…con el suyo puesto (Jameson, 3) y nunca propuesto en azul', j.querySelector('[data-c="suggested"]').value === '3' && !Z().querySelector('[data-c="suggested"].sug'));

  Z().querySelector('[data-alt="aceptar"]').click();
  await listo(w);
  const pj = ll.patch.filter(p => /item_name=eq.Jameson/.test(p.u));
  prueba('Accept: un PATCH por fila, sólo con lo propuesto', pj.length === 1 && pj[0].b.value === 28.5 && pj[0].b.category === 'Whiskey & Bourbon' && pj[0].b.bottle_size_ml === 1000 && pj[0].b.bottle_shape === 'jameson', JSON.stringify(pj));
  prueba('nunca el código, el par ni el on hand', ll.patch.every(p => !('code' in p.b) && !('suggested' in p.b) && !('on_hand' in p.b)));
  prueba('ni pisa lo puesto (el precio de Tito\'s)', !ll.patch.some(p => /Tito/.test(p.u) && 'value' in p.b));
  prueba('sólo en ESTA locación', ll.patch.every(p => /location_id=eq\.4/.test(p.u)));
  prueba('la copia de la pantalla también (sin repintar Inventory en cada campo)', w.state.master[0].value === 28.5 && ll.render === 0);
  prueba('las filas no se mueven: Jameson ya está listo pero sigue en su sitio', !!fila('Jameson Irish Whiskey') && fila('Jameson Irish Whiskey').classList.contains('listo'));

  grupo('3. Cada campo, solo');
  ll.patch.length = 0;
  const c = fila('Casamigos Blanco');
  const cod = c.querySelector('[data-c="code"]');
  cod.value = 'STN88'; cod.dispatchEvent(new w.Event('change'));
  await listo(w);
  prueba('el código va por la función de renombrar', JSON.stringify(ll.renombres[0]) === JSON.stringify(['Casamigos Blanco', 'STN88']));
  prueba('y su vendor sale de las reglas de aquí (STN → SOUTHERN)', ll.patch.some(p => /Casamigos/.test(p.u) && p.b.vendor === 'SOUTHERN'), JSON.stringify(ll.patch));
  const pr = fila('Casamigos Blanco').querySelector('[data-c="value"]');
  pr.value = '$45.00'; pr.dispatchEvent(new w.Event('change'));
  await listo(w);
  prueba('el precio, con $ y todo, como número', ll.patch.some(p => /Casamigos/.test(p.u) && p.b.value === 45 && Object.keys(p.b).length === 1));
  const pr2 = fila('Casamigos Blanco').querySelector('[data-c="value"]');
  pr2.value = 'abc'; pr2.dispatchEvent(new w.Event('change'));
  await listo(w);
  prueba('un precio que no es número no se guarda y se dice', /"abc" is not a price/.test(txt(Z())));
  ll.patch.length = 0;
  const pa = fila('Casamigos Blanco').querySelector('[data-c="suggested"]');
  pa.value = '6.4'; pa.dispatchEvent(new w.Event('change'));
  await listo(w);
  prueba('el par: un PATCH sólo de suggested, en botellas enteras', ll.patch.some(p => /Casamigos/.test(p.u) && p.b.suggested === 6 && Object.keys(p.b).length === 1), JSON.stringify(ll.patch));
  const pa2 = fila('Casamigos Blanco').querySelector('[data-c="suggested"]');
  pa2.value = 'lots'; pa2.dispatchEvent(new w.Event('change'));
  await listo(w);
  prueba('un par que no es número no se guarda y se dice', /"lots" is not a par/.test(txt(Z())) && !ll.patch.some(p => p.b.suggested !== 6 && 'suggested' in p.b));

  grupo('4. Pegar una columna y Enter');
  ll.patch.length = 0;
  const vis = () => [...Z().querySelectorAll('.alt-f[data-n]')].map(f => f.dataset.n);
  const primero = fila(vis()[0]).querySelector('[data-c="value"]');
  const ev = new w.Event('paste', { bubbles: true, cancelable: true });
  ev.clipboardData = { getData: () => '10\n11\n12\n' };
  primero.dispatchEvent(ev);
  await listo(w);
  const vals = vis().slice(0, 3).map(n => (ll.patch.find(p => p.u.includes('item_name=eq.' + n)) || { b: {} }).b.value);
  prueba('pegar tres valores rellena esta fila y las dos de abajo', JSON.stringify(vals) === '[10,11,12]', JSON.stringify(vals) + ' ' + JSON.stringify(vis()));
  const a = fila(vis()[0]).querySelector('[data-c="code"]');
  a.focus();
  a.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter' }));
  prueba('Enter baja a la misma columna de la fila de abajo', D.activeElement === fila(vis()[1]).querySelector('[data-c="code"]'));

  grupo('5. Vendor para las elegidas y "Teach"');
  ll.patch.length = 0;
  const marca = (n) => { const ck = fila(n).querySelector('.alt-sel'); ck.checked = true; ck.dispatchEvent(new w.Event('change')); };
  marca('Fireball'); marca('Casamigos Blanco');
  const vs = Z().querySelector('#altVendorSel');
  prueba('con dos elegidas, "Vendor for 2 selected…"', !!vs && /2 selected/.test(vs.options[0].textContent));
  vs.value = 'BREAKTHRU'; vs.dispatchEvent(new w.Event('change'));
  await listo(w);
  prueba('pone el vendor a las dos', ['Fireball', 'Casamigos'].every(n => ll.patch.some(p => p.u.includes(n) && p.b.vendor === 'BREAKTHRU')));
  {
    const A = w.BarStockAlta;
    const m = [{ code: 'BTJ1', vendor: 'BREAKTHRU' }, { code: 'BTJ2', vendor: 'BREAKTHRU' }];
    prueba('con dos que lo comparten, todavía no se propone aprender', A.aprender(m).length === 0);
    m.push({ code: 'btj3', vendor: 'BREAKTHRU' });
    prueba('con tres, sí: BTJ → BREAKTHRU', JSON.stringify(A.aprender(m)[0]) === JSON.stringify({ prefijo: 'BTJ', vendor: 'BREAKTHRU', n: 3 }));
    m.push({ code: 'BTJ4', vendor: 'SOUTHERN' });
    prueba('uno con otro vendor lo impide (no se adivina)', A.aprender(m).length === 0);
    prueba('lo que las reglas ya reconocen no se aprende', A.aprender([{ code: 'STN1', vendor: 'X' }, { code: 'STN2', vendor: 'X' }, { code: 'STN3', vendor: 'X' }]).length === 0);
  }
  w.state.master.push({ item: 'B1', code: 'BTJ1', vendor: 'BREAKTHRU' }, { item: 'B2', code: 'BTJ2', vendor: 'BREAKTHRU' });
  w.state.master.find(r => r.item === 'Fireball').vendor = 'BREAKTHRU';
  Z().querySelector('[data-alt="listos"]').click();
  const ens = Z().querySelector('.alt-ensena');
  prueba('el aviso "Teach Jockey?" sale en la tabla', !!ens && /Teach Jockey\?/.test(txt(ens)) && /3 codes start with BTJ/.test(txt(ens)), txt(ens));
  ens.querySelector('[data-ensena="si"]').click();
  await listo(w);
  const ult = ll.reglas[ll.reglas.length - 1] || [];
  prueba('"Yes" añade la regla a las de la locación, sin perder las demás', ult.some(r => r.vendor === 'BREAKTHRU' && r.search_term === 'BTJ') && ult.some(r => r.vendor === 'SOUTHERN' && r.search_term === 'STN'), JSON.stringify(ult));
  prueba('y el aviso se va', !Z().querySelector('.alt-ensena'));

  grupo('6. Al cerrar, Inventory se repinta una vez');
  Z().querySelector('[data-ir="luego"]').click();
  prueba('Do it later repinta Inventory', ll.render === 1);

  grupo('7. Un fallo se dice');
  {
    const m = montar({ master: [{ item: 'Fireball', code: 'BTJ0091' }], patchFalla: true });
    await listo(m.w);
    const p = m.D.querySelector('#alWz .alt-f[data-n="Fireball"] [data-c="value"]');
    p.value = '15'; p.dispatchEvent(new m.w.Event('change'));
    await listo(m.w);
    prueba('con lo que contestó Supabase', /Could not save Fireball: Supabase answered 400: invalid input syntax/.test(txt(m.D.getElementById('alWz'))));
  }

  console.log(`\n${ok} ok, ${mal} mal`);
  process.exit(mal ? 1 : 0);
})();
