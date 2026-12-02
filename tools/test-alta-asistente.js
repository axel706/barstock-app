#!/usr/bin/env node
/*
 * ── El asistente del alta de una locación (desk-alta.js, paso 1) ──────
 *
 * Lo que se protege (Axel, 2026-12-02, O2 y la lámina de los pasos 1 y 2):
 *   1. La lista de vendors son las reglas de código MÁS las fichas de
 *      vendor_defaults; un vendor está listo con códigos y entrega.
 *   2. Se abre SOLO en una locación sin un conteo cerrado, y no se abre si
 *      no se puede saber, ni a un invitado o a quien no tiene "Location
 *      settings".
 *   3. Cada cambio se guarda donde lo guarda Settings (reglas, entrega,
 *      correo), con medio horario sin guardar, y un fallo se dice.
 *   4. "Do it later" cierra y se queda en su paso; "Setup" lo reabre ahí.
 *   5. No llama a reapplyVendorMapping (pondría UNKNOWN a lo que no tiene
 *      código y reescribe el inventario entero).
 *   6. replaceMappings vuelve a poner las reglas de antes si el insert
 *      falla (antes la locación se quedaba sin códigos).
 *
 *   node tools/test-alta-asistente.js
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

const ALTA = leer('src/alta-locacion.js');
const WZ = leer('src/desk-alta.js');
const MAP = leer('src/vendor-mapping-cloud.js');

function montar(o) {
  o = o || {};
  const dom = new JSDOM(`<!doctype html><html class="${o.html || ''}"><body class="dk"><nav id="dkLado"><div class="dk-lista"><button class="dk-nav">Home</button></div></nav></body></html>`,
    { url: 'https://x.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://sb', SUPABASE_KEY: 'k', ACCOUNT_ID: 'wjm', LOCATION_NAME: 'The Jockey Tavern' };
  const llam = { reglas: [], entregas: [], correos: [], quitados: [], hidr: 0, reapply: 0 };
  w.fetch = async (u) => {
    if (/count_sessions/.test(u)) {
      if (o.conteoFalla) return { ok: false, status: 500, text: async () => 'boom' };
      return { ok: true, json: async () => o.conConteo ? [{ id: 1 }] : [] };
    }
    if (/\/locations\?/.test(u)) return { ok: true, json: async () => [{ id: 1, name: 'The Crown Tavern' }, { id: 4, name: 'The Jockey Tavern' }] };
    if (/vendor_code_mappings\?location_id=in/.test(u)) return { ok: true, json: async () => [{ vendor: 'SOUTHERN' }, { vendor: 'TRIAGE' }, { vendor: 'LOOP' }] };
    return { ok: true, json: async () => [] };
  };
  let reglasNube = (o.reglas || []).slice();
  w.BarStockVendorMappingCloud = {
    listMappings: async () => reglasNube.slice(),
    replaceMappings: async (r) => { if (o.reglasFalla) throw new Error('Supabase answered 409: duplicate'); llam.reglas.push(r); reglasNube = r.slice(); return r; }
  };
  w.BarStockVendorDefaults = {
    getAllDefaults: async () => (o.fichas || []).slice(),
    saveDelivery: async (v, d, h) => { llam.entregas.push([v, d, h]); return { ok: true }; },
    saveEmail: async (v, e) => { llam.correos.push([v, e]); return o.correoFalla ? { ok: false, error: 'Supabase answered 400: bad' } : { ok: true }; },
    removeVendor: async (v) => { llam.quitados.push(v); return { ok: true }; }
  };
  w.BarStockVendorDelivery = { DIAS: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], HORAS: ['07:00', '16:00'], hora: (h) => h === '07:00' ? '7:00 AM' : '4:00 PM' };
  w.hydrateVendorMappings = async () => { llam.hidr++; };
  w.reapplyVendorMapping = async () => { llam.reapply++; };
  if (o.paso) w.localStorage.setItem('bs-alta-paso:The Jockey Tavern', String(o.paso));
  w.eval(ALTA);
  // La bienvenida, ya vista: aquí se prueban los pasos (test-alta-bienvenida la suya).
  w.localStorage.setItem('bs-alta-bienvenida:' + w.BARSTOCK_CONFIG.LOCATION_NAME, '1');
  w.eval(WZ);
  return { w, D: w.document, llam };
}
const txt = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');

(async () => {
  grupo('1. Los vendors: reglas + fichas');
  {
    const { w } = montar({ conConteo: true });
    const A = w.BarStockAlta;
    const v = A.vendores(
      [{ vendor: 'southern', search_term: 'stn' }, { vendor: 'LOOP', is_numeric: true }, { vendor: 'WINE MERCHANT', search_term: 'NVO' }, { vendor: 'WINE MERCHANT', search_term: 'NVA' }],
      [{ vendor: 'SOUTHERN', delivery_day: 3, delivery_time: '16:00:00', vendor_email: 'o@s.com' }, { vendor: 'BREAKTHRU', vendor_email: '' }]);
    const de = (n) => v.find(x => x.vendor === n);
    prueba('de las reglas: los prefijos en mayúsculas, varios por vendor, y "Numbers"', de('SOUTHERN').prefijos.join() === 'STN' && de('WINE MERCHANT').prefijos.join() === 'NVO,NVA' && de('LOOP').numeros);
    prueba('de las fichas: día, hora (sin segundos) y correo', de('SOUTHERN').dia === 3 && de('SOUTHERN').hora === '16:00' && de('SOUTHERN').email === 'o@s.com');
    prueba('un vendor con ficha y sin código también está (si no, desaparecía al recargar)', !!de('BREAKTHRU'));
    prueba('listo = códigos y entrega (el correo no: LOOP sale por CSV)', A.vendorListo(de('SOUTHERN')) && !A.vendorListo(de('LOOP')) && !A.vendorListo(de('BREAKTHRU')));
    prueba('lo que falta, dicho', A.faltaVendor(de('BREAKTHRU')).join() === 'codes,delivery,email');
    const r = A.reglas(v);
    prueba('las reglas que se escriben: una por prefijo, una con is_numeric', r.filter(x => x.vendor === 'WINE MERCHANT').length === 2 && r.some(x => x.vendor === 'LOOP' && x.is_numeric && !x.search_term));
    prueba('los prefijos se leen con comas, espacios y repetidos', A.prefijos('stn, nva  STN/x').join() === 'STN,NVA,X');
    prueba('dos vendors con el mismo prefijo se avisan', A.choques([{ vendor: 'A', prefijos: ['ST'] }, { vendor: 'B', prefijos: ['ST'] }]).length === 1);
  }

  grupo('2. Cuándo se abre');
  {
    const { w, D } = montar({ conConteo: true });
    await espera(30);
    prueba('una locación con un conteo cerrado: no se abre', !D.getElementById('alWz') && !D.getElementById('dkAltaNav'));
  }
  {
    const { D } = montar({ conteoFalla: true });
    await espera(30);
    prueba('si no se puede leer count_sessions: no se abre a ciegas', !D.getElementById('alWz'));
  }
  {
    const { D } = montar({ html: 'bs-guest' });
    await espera(30);
    prueba('al invitado: no', !D.getElementById('alWz'));
  }
  {
    const { D } = montar({ html: 'bs-sin-ajustes_locacion' });
    await espera(30);
    prueba('sin "Location settings": no', !D.getElementById('alWz'));
  }

  grupo('3. El paso 1, en una locación nueva');
  const { w, D, llam } = montar({ reglas: [{ vendor: 'LOOP', is_numeric: true }], fichas: [{ vendor: 'LOOP', delivery_day: 2, delivery_time: '07:00:00' }, { vendor: 'SOUTHERN' }] });
  await espera(40);
  const Z = () => D.getElementById('alWz');
  prueba('sin conteo cerrado, se abre solo', !!Z());
  prueba('y "Setup" en la barra lateral, primero', !!D.getElementById('dkAltaNav') && D.querySelector('#dkLado .dk-lista').firstElementChild.id === 'dkAltaNav');
  prueba('paso 1 de 7, con el nombre corto de la locación', /STEP 1 OF 7/.test(txt(Z())) && /Who sells to Jockey/.test(txt(Z())), txt(Z()).slice(0, 120));
  const fila = (n) => [...Z().querySelectorAll('.alz-v[data-i]')].find(f => txt(f.querySelector('.alz-nm')) === n);
  prueba('una fila por vendor (reglas + fichas)', !!fila('LOOP') && !!fila('SOUTHERN'));
  prueba('LOOP en "Numbers", con su entrega', fila('LOOP').querySelector('[data-num="1"]').classList.contains('on') && fila('LOOP').querySelector('select[data-c="dia"]').value === '2');
  prueba('lo que falta en ámbar', fila('SOUTHERN').querySelector('input[data-c="prefijos"]').classList.contains('alz-vac'));
  prueba('el pie dice cuántos están listos y qué le falta al primero', /1 of 2 vendors ready/.test(txt(Z().querySelector('.alz-pie'))) && /SOUTHERN: codes and delivery missing/.test(txt(Z().querySelector('.alz-pie'))), txt(Z().querySelector('.alz-pie')));
  prueba('añadir de las otras locaciones: sólo los que no están', !!Z().querySelector('[data-add="TRIAGE"]') && !Z().querySelector('[data-add="SOUTHERN"]'));

  const inp = fila('SOUTHERN').querySelector('input[data-c="prefijos"]');
  inp.value = 'stn';
  inp.dispatchEvent(new w.Event('change'));
  await w.BarStockDeskAlta._cola(); await espera(5);
  const ult = llam.reglas[llam.reglas.length - 1] || [];
  prueba('los códigos se guardan al momento: STN → SOUTHERN, sin perder LOOP', ult.some(r => r.vendor === 'SOUTHERN' && r.search_term === 'STN') && ult.some(r => r.vendor === 'LOOP' && r.is_numeric), JSON.stringify(ult));
  prueba('y el mapeo en memoria se recarga (inferVendor los usa ya)', llam.hidr >= 1);
  prueba('no llama a reapplyVendorMapping', llam.reapply === 0 && !/reapplyVendorMapping\(/.test(WZ.replace(/\/\/.*$/gm, '')));

  const dia = fila('SOUTHERN').querySelector('select[data-c="dia"]');
  dia.value = '3'; dia.dispatchEvent(new w.Event('change'));
  await w.BarStockDeskAlta._cola();
  prueba('medio horario (sólo el día) no se guarda', llam.entregas.length === 0);
  const hora = fila('SOUTHERN').querySelector('select[data-c="hora"]');
  hora.value = '16:00'; hora.dispatchEvent(new w.Event('change'));
  await w.BarStockDeskAlta._cola();
  prueba('con día y hora, la entrega se guarda', JSON.stringify(llam.entregas[0]) === JSON.stringify(['SOUTHERN', 3, '16:00']), JSON.stringify(llam.entregas));
  const mail = fila('SOUTHERN').querySelector('input[data-c="email"]');
  mail.value = ' orders@southern.com '; mail.dispatchEvent(new w.Event('change'));
  await w.BarStockDeskAlta._cola(); await espera(5);
  prueba('el correo, sólo el correo (saveEmail, no la ficha entera)', JSON.stringify(llam.correos[llam.correos.length - 1]) === JSON.stringify(['SOUTHERN', 'orders@southern.com']));
  prueba('ya listos los dos', /2 of 2 vendors ready/.test(txt(Z().querySelector('.alz-pie'))), txt(Z().querySelector('.alz-pie')));
  prueba('y dice que se guardó', /Saved/.test(txt(Z())));

  Z().querySelector('[data-add="TRIAGE"]').click();
  await w.BarStockDeskAlta._cola(); await espera(5);
  prueba('añadir un vendor crea su ficha (vive aunque aún no tenga código)', !!fila('TRIAGE') && llam.correos.some(c => c[0] === 'TRIAGE' && c[1] === ''));
  const nuevo = Z().querySelector('#alzNuevo');
  nuevo.value = 'empire'; Z().querySelector('[data-add-nuevo]').click();
  await w.BarStockDeskAlta._cola(); await espera(5);
  prueba('o uno nuevo por su nombre, en mayúsculas', !!fila('EMPIRE'));
  fila('EMPIRE').querySelector('[data-x]').click();
  prueba('quitar pide un segundo toque', !!fila('EMPIRE') && /Remove\?/.test(txt(fila('EMPIRE').querySelector('[data-x]'))));
  fila('EMPIRE').querySelector('[data-x]').click();
  await w.BarStockDeskAlta._cola(); await espera(5);
  prueba('y al segundo, se va con su ficha', !fila('EMPIRE') && llam.quitados.includes('EMPIRE'));

  grupo('4. Do it later, Setup y los pasos');
  Z().querySelector('[data-ir="sig"]').click();
  prueba('Next lleva al paso 2', /STEP 2 OF 7 · PRODUCTS/.test(txt(Z())));
  prueba('el paso 2 (sin productos) empieza por los nombres, con Next', !!Z().querySelector('#altNombres') && !!Z().querySelector('[data-ir="sig"]'));
  for (let k = 0; k < 5; k++) { Z().querySelector('[data-ir="sig"]').click(); await espera(5); }
  prueba('el último paso, el primer conteo: sin Next, con Back', /STEP 7 OF 7/.test(txt(Z())) && /FIRST COUNT/.test(txt(Z())) && !Z().querySelector('[data-ir="sig"]') && !!Z().querySelector('[data-ir="atras"]'), txt(Z()).slice(0, 80));
  for (let k = 0; k < 5; k++) { Z().querySelector('[data-ir="atras"]').click(); await espera(5); }
  Z().querySelector('[data-ir="luego"]').click();
  prueba('Do it later cierra', !Z());
  prueba('y se queda en su paso', w.localStorage.getItem('bs-alta-paso:The Jockey Tavern') === '2');
  D.getElementById('dkAltaNav').click();
  await espera(5);
  prueba('Setup lo reabre en ese paso', !!Z() && /STEP 2 OF 7/.test(txt(Z())));
  Z().querySelector('[data-ir="atras"]').click();
  prueba('Back vuelve al 1', /STEP 1 OF 7/.test(txt(Z())));
  {
    const m = montar({ paso: 2 });
    await espera(40);
    prueba('al abrir la app otra vez, se abre solo en el paso donde se dejó', /STEP 2 OF 7/.test(txt(m.D.getElementById('alWz'))));
  }

  grupo('5. Un fallo se dice con lo que pasó');
  {
    const m = montar({ reglasFalla: true, fichas: [{ vendor: 'SOUTHERN' }] });
    await espera(40);
    const z = m.D.getElementById('alWz');
    const i = z.querySelector('.alz-v[data-i] input[data-c="prefijos"]');
    i.value = 'STN'; i.dispatchEvent(new m.w.Event('change'));
    await m.w.BarStockDeskAlta._cola(); await espera(5);
    prueba('si las reglas no se guardan, lo que contestó el servidor', /409: duplicate/.test(txt(m.D.getElementById('alWz'))), txt(m.D.getElementById('alWz')).slice(0, 200));
  }
  {
    const m = montar({ correoFalla: true, fichas: [{ vendor: 'SOUTHERN' }] });
    await espera(40);
    const i = m.D.querySelector('#alWz .alz-v[data-i] input[data-c="email"]');
    i.value = 'x@y.com'; i.dispatchEvent(new m.w.Event('change'));
    await m.w.BarStockDeskAlta._cola(); await espera(5);
    prueba('si el correo no se guarda, también', /Could not save the email: Supabase answered 400/.test(txt(m.D.getElementById('alWz'))));
  }

  grupo('6. replaceMappings no deja la locación sin códigos');
  {
    const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/', runScripts: 'outside-only' });
    const w2 = dom.window;
    w2.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://sb', SUPABASE_KEY: 'k', ACCOUNT_ID: 'wjm', LOCATION_NAME: 'Crown' };
    const posts = [];
    let falla = true;
    w2.fetch = async (u, o) => {
      if (/\/locations\?/.test(u)) return { ok: true, json: async () => [{ id: 7 }] };
      if (!o || !o.method) return { ok: true, json: async () => [{ vendor: 'SOUTHERN', search_term: 'ST', is_numeric: false }] };
      if (o.method === 'DELETE') return { ok: true, text: async () => '' };
      posts.push(JSON.parse(o.body));
      if (falla) { falla = false; return { ok: false, status: 409, text: async () => 'duplicate key' }; }
      return { ok: true, json: async () => [] };
    };
    w2.eval(MAP);
    let err = null;
    try { await w2.BarStockVendorMappingCloud.replaceMappings([{ vendor: 'BREAKTHRU', search_term: 'BT' }]); } catch (e) { err = e; }
    prueba('si el insert falla, lo dice con lo que contestó', !!err && /409: duplicate key/.test(err.message), err && err.message);
    prueba('y vuelve a poner las de antes', posts.length === 2 && posts[1][0].vendor === 'SOUTHERN' && posts[1][0].search_term === 'ST', JSON.stringify(posts));
  }

  grupo('7. El orden de carga');
  {
    const I = leer('index.html');
    const pos = (s) => I.indexOf(s);
    prueba('alta-locacion.js tras inventory-cloud, vendor-mapping-cloud y vendor-defaults-cloud', pos('src/alta-locacion.js') > pos('src/inventory-cloud.js') && pos('src/alta-locacion.js') > pos('src/vendor-mapping-cloud.js') && pos('src/alta-locacion.js') > pos('src/vendor-defaults-cloud.js'));
    prueba('desk-alta.js tras alta-locacion.js y desk-shell.js', pos('src/desk-alta.js') > pos('src/alta-locacion.js') && pos('src/desk-alta.js') > pos('src/desk-shell.js'));
    prueba('su hoja, cargada', pos('styles/desk-alta.css') > 0);
  }

  console.log(`\n${ok} ok, ${mal} mal`);
  process.exit(mal ? 1 : 0);
})();
