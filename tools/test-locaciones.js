#!/usr/bin/env node
/*
 * ── Settings › Locations: crear, archivar, restaurar y borrar ─────────
 *
 * Axel, 2026-12-02 ("no tengo ninguna opción para crear o eliminar
 * locaciones"), lámina B. Lo que se protege:
 *
 *   1. Sólo Axel o un Owner. Un Manager, aunque tenga "People and roles",
 *      no toca las locaciones de la cuenta.
 *   2. Archivar no borra nada y no deja la cuenta sin ninguna activa.
 *   3. Borrar va por delete_location (048), con el nombre escrito: lo que
 *      diga Postgres se dice tal cual. Sólo si la función no existe se
 *      nombra la migración.
 *   4. Sin la 048 corrida, la lista sigue (nada archivado) y archivar dice
 *      que falta la columna.
 *   5. Quien crea una locación entra en ella (y Axel también).
 *   6. La 048 borra de las tablas que la guardan SIN llave foránea, no sólo
 *      de las de cascada (eso se probó contra Postgres 16; aquí, que el
 *      SQL lo diga).
 *
 *   node tools/test-locaciones.js
 */
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

// ── Una Supabase de mentira, lo justo ──
let db, sin048, rpcErr, llamadasRpc;
function reiniciar() {
  sin048 = false; rpcErr = null; llamadasRpc = [];
  db = {
    users: [
      { id: 'axel', email: 'axeltorressalgado@icloud.com', app_metadata: {}, user_metadata: { first_name: 'Axel' } },
      { id: 'ana', email: 'ana@pin.test', app_metadata: { role: 'owner', perms: [] }, user_metadata: { first_name: 'Ana' } },
      { id: 'mia', email: 'mia@pin.test', app_metadata: { role: 'manager', perms: ['personas'] }, user_metadata: { first_name: 'Mia' } }
    ],
    locations: [
      { id: 'crown', name: 'The Crown Tavern', account_id: 'wjm-hospitality', archived_at: null, toast_restaurant_guid: 'g1' },
      { id: 'dev', name: 'DEVELOP', account_id: 'wjm-hospitality', archived_at: null, toast_restaurant_guid: null }
    ],
    inventory_items: [{ location_id: 'crown' }, { location_id: 'crown' }, { location_id: 'dev' }],
    user_location_access: [{ location_id: 'crown', user_id: 'axel' }],
    count_sessions: [{ location_name: 'The Crown Tavern', finished_at: '2026-11-30T02:00:00Z' }],
    location_settings: [{ location_id: 'crown', marginedge_unit_id: '99' }],
    roles: []
  };
}
function tabla(nombre) {
  const filtros = []; const q = {};
  let cambio = null, nuevo = null, head = false, cols = '';
  q.select = (c, o) => { cols = c || ''; head = !!(o && o.head); return q; };
  q.eq = (k, v) => { filtros.push(r => r[k] === v); return q; };
  q.not = (k) => { filtros.push(r => r[k] != null); return q; };
  q.or = () => q; q.in = () => q; q.order = () => q; q.limit = () => q;
  q.update = (c) => { cambio = c; return q; };
  q.insert = (f) => { nuevo = f; return q; };
  q.single = () => q;
  q.then = (res, rej) => {
    try {
      if (nombre === 'locations' && sin048 && (/archived_/.test(cols) || (cambio && 'archived_at' in cambio))) {
        return res({ data: null, error: { code: sin048 === 'upd' || cambio ? 'PGRST204' : '42703', message: 'column locations.archived_at does not exist' } });
      }
      const filas = db[nombre] || [];
      if (nuevo) { const f = Object.assign({ id: 'nueva' + filas.length }, nuevo); filas.push(f); db[nombre] = filas; return res({ data: f, error: null }); }
      const sel = filas.filter(r => filtros.every(f => f(r)));
      if (cambio) { sel.forEach(r => Object.assign(r, cambio)); return res({ data: sel, error: null }); }
      if (head) return res({ count: sel.length, error: null });
      return res({ data: sel.map(r => Object.assign({}, r)), error: null });
    } catch (e) { return rej ? rej(e) : res({ error: e }); }
  };
  return q;
}
const rutaSb = require.resolve('@supabase/supabase-js', { paths: [RAIZ] });
require.cache[rutaSb] = { id: rutaSb, filename: rutaSb, loaded: true, exports: { createClient: () => ({
  from: tabla,
  rpc: async (fn, args) => { llamadasRpc.push({ fn, args }); if (rpcErr) return { data: null, error: rpcErr };
    db.locations = db.locations.filter(l => l.id !== args.p_location); return { data: { name: 'x', borrado: {} }, error: null }; },
  auth: {
    getUser: async (t) => ({ data: { user: db.users.find(u => u.id === t) || null }, error: null }),
    admin: { listUsers: async () => ({ data: { users: db.users.slice() }, error: null }) }
  }
}) } };
process.env.SUPABASE_URL = 'https://sb.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'srv';
const rutaRs = require.resolve('resend', { paths: [RAIZ] });
require.cache[rutaRs] = { id: rutaRs, filename: rutaRs, loaded: true, exports: { Resend: class { constructor() { this.emails = { send: async () => ({}) }; } } } };
const handler = require(path.join(RAIZ, 'api/admin.js'));
async function llamar(token, action, cuerpo) {
  let codigo = 0, salida = null;
  const res = { setHeader() {}, status(c) { codigo = c; return this; }, json(j) { salida = j; return this; }, end() { return this; } };
  await handler({ method: 'POST', headers: { authorization: 'Bearer ' + token }, body: Object.assign({ action }, cuerpo || {}) }, res);
  return Object.assign({ codigo }, salida);
}

(async () => {
  grupo('1 · quién');
  reiniciar();
  let r = await llamar('mia', 'locationsSummary');
  prueba('un Manager con "People and roles" no entra', r.codigo === 403 && !r.ok, JSON.stringify(r));
  r = await llamar('ana', 'locationsSummary');
  prueba('un Owner sí', r.ok === true, JSON.stringify(r));
  r = await llamar('axel', 'locationsSummary');
  prueba('Axel sí', r.ok === true);

  grupo('2 · la lista');
  const crown = r.locations.find(l => l.id === 'crown'), dev = r.locations.find(l => l.id === 'dev');
  prueba('productos, gente y conteos de cada una', crown.products === 2 && crown.people === 1 && crown.counts === 1 && dev.products === 1 && dev.counts === 0,
    JSON.stringify(r.locations));
  prueba('el último conteo y las conexiones', crown.lastCount === '2026-11-30T02:00:00Z' && crown.toast && crown.marginedge && !dev.toast && !dev.marginedge);

  grupo('3 · archivar y restaurar');
  r = await llamar('axel', 'archiveLocation', { locationId: 'dev' });
  prueba('archivar pone la fecha y quién, sin borrar nada', r.ok && !!db.locations.find(l => l.id === 'dev').archived_at &&
    db.locations.find(l => l.id === 'dev').archived_by === 'Axel' && db.inventory_items.length === 3, JSON.stringify(r));
  r = await llamar('axel', 'archiveLocation', { locationId: 'crown' });
  prueba('la última activa no se archiva', !r.ok && /only active/.test(r.error) && !db.locations.find(l => l.id === 'crown').archived_at, JSON.stringify(r));
  r = await llamar('axel', 'restoreLocation', { locationId: 'dev' });
  prueba('Restore la devuelve', r.ok && db.locations.find(l => l.id === 'dev').archived_at === null);

  grupo('4 · borrar');
  rpcErr = { code: 'P0001', message: 'Type "DEVELOP" exactly to delete it.' };
  r = await llamar('axel', 'deleteLocation', { locationId: 'dev', confirm: 'develop' });
  prueba('lo que dice Postgres, tal cual', !r.ok && r.error === 'Type "DEVELOP" exactly to delete it.', JSON.stringify(r));
  prueba('por la función, con el id y lo escrito', llamadasRpc[0].fn === 'delete_location' && llamadasRpc[0].args.p_location === 'dev' && llamadasRpc[0].args.p_confirm === 'develop');
  rpcErr = { code: 'PGRST202', message: 'Could not find the function public.delete_location' };
  r = await llamar('axel', 'deleteLocation', { locationId: 'dev', confirm: 'DEVELOP' });
  prueba('sin la función, nombra la 048', !r.ok && /048/.test(r.error), JSON.stringify(r));
  rpcErr = null;
  r = await llamar('axel', 'deleteLocation', { locationId: 'dev', confirm: 'DEVELOP' });
  prueba('bien escrito, se borra', r.ok && !db.locations.some(l => l.id === 'dev'), JSON.stringify(r));

  grupo('5 · sin la 048');
  reiniciar(); sin048 = true;
  r = await llamar('axel', 'locationsSummary');
  prueba('la lista sigue, sin nada archivado', r.ok && r.sin048 === true && r.locations.length === 2 && r.locations.every(l => !l.archivedAt), JSON.stringify(r));
  r = await llamar('axel', 'archiveLocation', { locationId: 'dev' });
  prueba('archivar dice que falta la 048', !r.ok && /048/.test(r.error), JSON.stringify(r));

  grupo('6 · crear');
  reiniciar();
  r = await llamar('ana', 'createLocation', { name: 'Jockey Tavern' });
  const acc = db.user_location_access.filter(a => a.location_id === r.location.id).map(a => a.user_id).sort().join();
  prueba('quien la crea entra, y Axel también', r.ok && acc === 'ana,axel', acc);
  r = await llamar('axel', 'createLocation', { name: 'the crown tavern' });
  prueba('no se repite un nombre', !r.ok && /already/.test(r.error));

  grupo('7 · la 048');
  const sql = fs.readFileSync(path.join(RAIZ, 'database/migrations/048_locations_archive.sql'), 'utf8');
  prueba('archived_at y archived_by', /add column if not exists archived_at timestamptz/.test(sql) && /add column if not exists archived_by text/.test(sql));
  prueba('borra por location_id Y por location_name, sacado de information_schema', /information_schema\.columns/.test(sql) && /'location_id', 'location_name'/.test(sql));
  prueba('no con conteos cerrados', /count_sessions where location_name = v_name and finished_at is not null/.test(sql));
  prueba('sólo el servidor puede llamarla', /revoke all on function public\.delete_location\(text, text\) from public, anon, authenticated/.test(sql));

  grupo('8 · lo archivado no sale');
  {
    // El selector: la lectura de verdad de location-access, con un cliente
    // de mentira que contesta como PostgREST (la locación anidada).
    const w = { BarStockSupabase: { getClient: async () => ({
      auth: { getUser: async () => ({ data: { user: { id: 'u1' } }, error: null }) },
      from: () => { const q = { select: (c) => { q.cols = c; return q; }, eq: () => q, order: () => q,
        then: (res) => res({ data: [
          { role: 'admin', location_id: 'a', locations: { id: 'a', name: 'Crown', weekly_reset_at: null, archived_at: null } },
          { role: 'admin', location_id: 'b', locations: { id: 'b', name: 'Old Pub', weekly_reset_at: null, archived_at: '2026-10-02T00:00:00Z' } }
        ], error: null }) }; return q; }
    }) }, localStorage: { getItem: () => null, setItem() {} }, sessionStorage: { setItem() {} } };
    new Function('window', 'localStorage', 'sessionStorage', 'document', fs.readFileSync(path.join(RAIZ, 'src/location-access.js'), 'utf8'))(w, w.localStorage, w.sessionStorage, { addEventListener() {}, querySelector: () => null, getElementById: () => null, readyState: 'complete' });
    const L = await w.BarStockLocationAccess.getAllowedLocations();
    prueba('el selector no enseña la archivada', L.map(l => l.name).join() === 'Crown', L.map(l => l.name).join());
    const la = fs.readFileSync(path.join(RAIZ, 'src/location-access.js'), 'utf8');
    prueba('…y no nombra la columna (sin la 048 la lectura fallaría)', /locations \( \* \)/.test(la) && !/archived_at\s*\n\s*\)/.test(la));
    for (const f of ['lib/toast-cron.js', 'lib/morning-cron.js']) {
      const s = fs.readFileSync(path.join(RAIZ, f), 'utf8');
      prueba(f + ': salta lo archivado, sin nombrar la columna en la lectura',
        /toast_restaurant_guid=not\.is\.null&select=\*/.test(s) && /!l\.archived_at/.test(s));
    }
  }

  grupo('9 · la pantalla (jsdom)');
  {
    const { JSDOM } = require(require.resolve('jsdom', { paths: [RAIZ] }));
    const w = new JSDOM('<!doctype html><body><div id="h"></div></body>', { runScripts: 'outside-only' }).window;
    const llamadas = [];
    w.BARSTOCK_CONFIG = { LOCATION_NAME: 'Crown' };
    w.BarStockAdminApi = { soyAdmin: () => false, llamar: async (a, p) => { llamadas.push([a, p]); return a === 'locationsSummary'
      ? { ok: true, locations: [
        { id: 'a', name: 'Crown', products: 174, people: 9, counts: 31, lastCount: '2026-11-30T02:00:00Z', toast: true, marginedge: true },
        { id: 'e', name: 'DEVELOP', products: 40, people: 1, counts: 0, lastCount: null },
        { id: 'f', name: 'Old Pub', products: 8, people: 0, counts: 3, archivedAt: '2026-10-02T15:00:00Z', archivedBy: 'Axel' }] }
      : { ok: true }; } };
    w.BarStockMobile = { alVolverBanda() {} };
    w.eval(fs.readFileSync(path.join(RAIZ, 'src/mobile-locations.js'), 'utf8'));
    const L = w.BarStockMobileLocations, h = w.document.getElementById('h');
    w.BarStockGuest = { rol: () => 'manager' };
    prueba('un Manager no la ve en Settings', !L.puedeVer());
    w.BarStockGuest = { rol: () => 'owner' };
    prueba('un Owner sí', L.puedeVer());
    await L.montar(h, () => '', () => {});
    const cards = [...h.querySelectorAll('.m-lc-card')];
    prueba('una tarjeta por locación, la archivada abajo con Restore', cards.length === 3 && cards[2].classList.contains('arch') && !!cards[2].querySelector('[data-res]'));
    prueba('la de aquí marcada, y la que nunca se contó dice "setting up"', /Here/.test(cards[0].textContent) && /setting up/.test(cards[1].textContent));
    cards[0].click();
    prueba('con conteos cerrados, Delete no se puede', !h.querySelector('#lcBorrar') && /not possible/.test(h.textContent) && !!h.querySelector('#lcArchivar'));
    h.querySelectorAll('[data-l]').length === 0 && (await L.montar(h, () => '', () => {}));
    h.querySelector('[data-l="e"]').click();
    h.querySelector('#lcBorrar').click();
    const conf = h.querySelector('#lcConf'), si = h.querySelector('#lcBorrarSi');
    conf.value = 'develop'; conf.oninput();
    prueba('el botón no se enciende sin el nombre exacto', si.disabled);
    conf.value = 'DEVELOP'; conf.oninput();
    prueba('…y con él, sí', !si.disabled);
    si.click(); await new Promise(r => setTimeout(r, 10));
    prueba('borra por el servidor con lo escrito', llamadas.some(([a, p]) => a === 'deleteLocation' && p.locationId === 'e' && p.confirm === 'DEVELOP'));
    // Los logos (lámina "with their logos", A): una regla para las dos
    // pantallas, por el nombre; sin logo, las iniciales.
    prueba('el logo de cada locación, también escrita de otra forma',
      /crown\.png/.test(L.logo('The Crown Tavern')) && /wills-bills\.png/.test(L.logo("Will's & Bill's")) &&
      /wills-bills\.png/.test(L.logo('Will’s + Bill’s')) && /jockey\.png/.test(L.logo('Jockey Tavern')) &&
      L.logo('Harvest Seasonal') === null && L.logo('DEVELOP') === null);
    prueba('   y los archivos existen', ['crown', 'wills-bills', 'jockey'].every(f => fs.existsSync(path.join(RAIZ, 'assets/locations/' + f + '.png'))));
    prueba('la tarjeta lleva el logo donde iban las iniciales; sin logo, las iniciales',
      !!cards[0].querySelector('.m-lc-logo') && !cards[0].querySelector('.m-lc-ini') && !!cards[1].querySelector('.m-lc-ini'));
    const ms = fs.readFileSync(path.join(RAIZ, 'src/mobile-settings.js'), 'utf8');
    prueba('Settings la ofrece sólo a quien puede verla', /id: 'locations', owner: true/.test(ms) && /it\.owner \|\| \(window\.BarStockMobileLocations && window\.BarStockMobileLocations\.puedeVer\(\)\)/.test(ms));
    const html = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
    prueba('mobile-locations antes de mobile-settings', html.indexOf('src/mobile-locations.js') > 0 && html.indexOf('src/mobile-locations.js') < html.indexOf('src/mobile-settings.js'));
  }

  grupo('10 · el escritorio (lámina A, jsdom)');
  {
    const { JSDOM } = require(require.resolve('jsdom', { paths: [RAIZ] }));
    const leerF = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
    const DL = fs.existsSync(path.join(RAIZ, 'src/desk-locations.js')) ? leerF('src/desk-locations.js') : '';
    const SHELL = leerF('src/desk-shell.js'), CAB = leerF('styles/desk-header.css'), html = leerF('index.html');
    prueba('Locations en la barra lateral, chica, sólo para quien puede verla',
      /id: 'locations', label: 'Locations', icon: 'ti-building-store', sec: 'locations', pie: true,\s*\n\s*ver:/.test(SHELL) &&
      /it\.admin \|\| it\.ver \? ' style="display:none"'/.test(SHELL) && /ITEMS\.filter\(x => x\.ver\)/.test(SHELL));
    prueba('la lectura y las acciones son las del teléfono (no tiene su copia)',
      /ML\(\)\.leer\(\)/.test(DL) && /ML\(\)\.llamar\(nombre, params\)/.test(DL) && !/BarStockAdminApi/.test(DL) && !/TONOS/.test(DL));
    prueba('su pie en LA barra de cristal, sus botones en el cristal de todos',
      /#dkTrip \.dktr-pie, #dkLoc \.dklc-pie(, #dkbFicha \.m-ed-acts)?\) \{/.test(CAB) && /:is\(#dkInv, #dkOrd, #dkTx, #dkTrip, #dkLoc(, #dkBuscar)?\) :is\(\.dki-cr/.test(CAB));
    const iL = html.indexOf('src/desk-locations.js');
    prueba('se carga tras mobile-locations y antes de desk-shell, con su hoja',
      iL > html.indexOf('src/mobile-locations.js') && iL < html.indexOf('src/desk-shell.js') && /styles\/desk-locations\.css\?v=/.test(html));

    const w = new JSDOM('<!doctype html><body class="dk"><div class="wrap"></div></body>', { runScripts: 'outside-only' }).window;
    const llamadas = [];
    w.BARSTOCK_CONFIG = { LOCATION_NAME: 'Crown' };
    w.BarStockAdminApi = { soyAdmin: () => true, llamar: async (a, p) => { llamadas.push([a, p]); return a === 'locationsSummary'
      ? { ok: true, locations: [
        { id: 'a', name: 'Crown', products: 174, people: 9, counts: 31, lastCount: '2026-11-30T02:00:00Z', toast: true, marginedge: true },
        { id: 'e', name: 'DEVELOP', products: 40, people: 1, counts: 0, lastCount: null },
        { id: 'f', name: 'Old Pub', products: 8, people: 0, counts: 3, archivedAt: '2026-10-02T15:00:00Z', archivedBy: 'Axel' }] }
      : a === 'createLocation' ? { ok: true, location: { name: p.name } } : a === 'archiveLocation' ? { ok: false, error: 'Run migration 048 first.' } : { ok: true }; } };
    let reg = null;
    w.BarStockDeskHeader = { registrar: (s0, spec) => { reg = { s: s0, spec }; }, refrescar() {}, vacio: () => '', boton: () => '' };
    w.eval(leerF('src/mobile-locations.js'));
    if (DL) w.eval(DL);
    const sec = w.document.getElementById('locationsSection');
    prueba('crea su sección con la forma estándar y registra su header, sin Do we have',
      !!sec && sec.classList.contains('dk-pantalla') && !!reg && reg.s === 'locations' && reg.spec.busca === false);
    prueba('quien no es Axel ni Owner no la ve', (() => { w.BarStockAdminApi.soyAdmin = () => false; w.BarStockGuest = { rol: () => 'manager' };
      const v = w.BarStockDeskLocations.puedeVer(); w.BarStockAdminApi.soyAdmin = () => true; return v === false; })());
    if (sec) {
      const espera = () => new Promise(r => setTimeout(r, 15));
      sec.classList.add('bs-active-section'); await espera(); await espera();
      const fil = () => [...sec.querySelectorAll('#dklcLista .dklc-c')];
      prueba('el escritorio pone el mismo logo (insignia del teléfono)',
        /m\.insignia\(l\.name, 'dklc-logo', 'dklc-ini'\)/.test(DL) && !!fil()[0].querySelector('.dklc-logo') && !!fil()[1].querySelector('.dklc-ini'));
      prueba('a la izquierda las activas, la primera elegida y la de aquí marcada',
        fil().length === 2 && fil()[0].classList.contains('sel') && /Here/.test(fil()[0].textContent) && /never counted/.test(fil()[1].textContent));
      const det = () => sec.querySelector('#dklcDet');
      prueba('con conteos cerrados: Archive, y Delete apagado con el porqué',
        !!det().querySelector('[data-lc="archivar"]') && !det().querySelector('[data-lc="borrar"]') && /Not possible: it has 31 closed counts/.test(det().textContent));
      det().querySelector('[data-lc="archivar"]').click(); await espera();
      prueba('un fallo al archivar dice lo que contestó el servidor', /Run migration 048 first\./.test(det().textContent));
      fil()[1].click();
      det().querySelector('[data-lc="borrar"]').click();
      const conf = sec.querySelector('#dklcConf'), si = () => sec.querySelector('[data-lc="borrarSi"]');
      conf.value = 'develop'; conf.dispatchEvent(new w.Event('input', { bubbles: true }));
      prueba('Delete no se enciende sin el nombre exacto', si().disabled);
      conf.value = 'DEVELOP'; conf.dispatchEvent(new w.Event('input', { bubbles: true }));
      prueba('…y con él, sí', !si().disabled);
      si().click(); await espera();
      prueba('borra por el servidor con lo escrito', llamadas.some(([a, p]) => a === 'deleteLocation' && p.locationId === 'e' && p.confirm === 'DEVELOP'));
      reg.spec.alClic({}, { dataset: { dkc: 'vista', vista: 'arch' } });
      prueba('Archived: la archivada, con Restore', fil().length === 1 && /Old Pub/.test(fil()[0].textContent) && !!det().querySelector('[data-lc="restaurar"]'));
      det().querySelector('[data-lc="restaurar"]').click(); await espera();
      prueba('Restore por el servidor', llamadas.some(([a, p]) => a === 'restoreLocation' && p.locationId === 'f'));
      reg.spec.alClic({}, { dataset: { dkc: 'nueva' } });
      const nom = sec.querySelector('#dklcNom'), crear = () => sec.querySelector('[data-lc="crear"]');
      prueba('New location en el panel, Create apagado sin nombre', !!nom && crear().disabled);
      nom.value = 'Jockey Tavern'; nom.dispatchEvent(new w.Event('input', { bubbles: true }));
      crear().click(); await espera(); await espera();
      prueba('crea por el servidor y ofrece abrirla para el Setup',
        llamadas.some(([a, p]) => a === 'createLocation' && p.name === 'Jockey Tavern') && !!det().querySelector('[data-lc="abrirNueva"]'));
    }
  }

  console.log('\n' + (mal ? mal + ' MAL   ·   ' : 'todo bien   ·   ') + (ok + mal) + ' comprobaciones');
  process.exit(mal ? 1 : 0);
})().catch(e => { console.log('  MAL  ' + (e.stack || e)); process.exit(1); });
