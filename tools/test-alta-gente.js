#!/usr/bin/env node
/*
 * ── El alta de una locación, paso 6: la gente (opcional) ──────────────
 *
 * Lo que se protege (Axel, 2026-12-02):
 *   1. Son las personas de People (listPeople): las que ya entran aquí, y
 *      las de las otras locaciones para darles acceso.
 *   2. Dar acceso SUMA esta locación a las suyas: setPerson reemplaza la
 *      lista, y mandar sólo ésta le quitaría las demás.
 *   3. Añadir a alguien nuevo es sin PIN y SÓLO a esta locación; el código
 *      sale una vez, y si no vuelve se dice cómo sacarlo.
 *   4. Sin permiso, lo que contestó el servidor; Next sigue (opcional).
 *   5. No escribe en la base por su cuenta: todo pasa por api/admin.js.
 *
 *   node tools/test-alta-gente.js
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

const LOCS = [{ id: 'L-crown', name: 'The Crown Tavern' }, { id: 'L-wb', name: "Will's & Bill's" }, { id: 'L-jockey', name: 'The Jockey Tavern' }];
function montar(o) {
  o = o || {};
  const dom = new JSDOM(`<!doctype html><html><body class="dk"><nav id="dkLado"><div class="dk-lista"></div></nav></body></html>`,
    { url: 'https://x.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://sb', SUPABASE_KEY: 'k', ACCOUNT_ID: 'wjm', LOCATION_NAME: 'The Jockey Tavern' };
  const escrituras = [], llamadas = [];
  w.fetch = async (u, op) => {
    if (op && op.method && op.method !== 'GET') escrituras.push(u);
    return { ok: true, json: async () => [] };
  };
  const gente = [
    { id: 'u-ana', name: 'Ana', role: 'manager', access: [{ locationId: 'L-crown', name: 'The Crown Tavern' }, { locationId: 'L-wb', name: "Will's & Bill's" }] },
    { id: 'u-leo', name: 'Leo', role: 'bartender', access: [{ locationId: 'L-jockey', name: 'The Jockey Tavern' }], pendiente: { expira: 'x', vencido: false } }
  ];
  w.BarStockAdminApi = {
    llamar: async (a, b) => {
      llamadas.push({ a, b });
      if (a === 'listPeople') return o.sinPermiso ? { ok: false, error: 'Not authorized' } : { ok: true, people: gente, roles: [{ key: 'owner', name: 'Owner' }, { key: 'manager', name: 'Manager' }, { key: 'bartender', name: 'Bartender' }] };
      if (a === 'listLocations') return { ok: true, locations: LOCS };
      if (a === 'setPerson') { const p = gente.find(x => x.id === b.userId); p.access = b.locationIds.map(id => ({ locationId: id, name: LOCS.find(l => l.id === id).name })); return { ok: true }; }
      if (a === 'createPerson') {
        gente.push({ id: 'u-new', name: b.name, role: b.role, access: b.locationIds.map(id => ({ locationId: id, name: 'x' })), pendiente: { vencido: false } });
        return o.sinCodigo ? { ok: true, name: b.name } : { ok: true, name: b.name, code: '123456', enviado: b.email || '' };
      }
      return { ok: false, error: 'no' };
    }
  };
  w.BarStockVendorMappingCloud = { listMappings: async () => [], replaceMappings: async r => r };
  w.BarStockVendorDefaults = { getAllDefaults: async () => [] };
  w.localStorage.setItem('bs-alta-paso:The Jockey Tavern', '6');
  w.eval(leer('src/alta-locacion.js'));
  // La bienvenida, ya vista: aquí se prueban los pasos (test-alta-bienvenida la suya).
  w.localStorage.setItem('bs-alta-bienvenida:' + w.BARSTOCK_CONFIG.LOCATION_NAME, '1');
  w.eval(leer('src/desk-alta.js'));
  return { w, D: w.document, escrituras, llamadas };
}
const listo = async (w) => { await espera(40); await w.BarStockDeskAlta._cola(); await espera(40); };

(async () => {
  grupo('1. Quién entra aquí y quién no');
  {
    const { w, D, escrituras, llamadas } = montar();
    await listo(w);
    const Z = () => D.getElementById('alWz');
    prueba('paso 6 de 7: People, opcional', /STEP 6 OF 7 · PEOPLE · OPTIONAL/.test(txt(Z())), txt(Z()).slice(0, 60));
    const bloques = [...Z().querySelectorAll('.alz-bloque')].map(b => txt(b.querySelector('h3')) + ' ' + [...b.querySelectorAll('.alz-per')].map(f => [...f.children].map(txt).join(' ')).join(' | '));
    prueba('aquí, Leo esperando su PIN', /At Jockey · 1 Leo Bartender Waiting for PIN/.test(bloques[0]), bloques[0]);
    prueba('de las otras, Ana con sus locaciones y "+ Give access"', /Ana Manager Crown, Will's & Bill's \+ Give access/.test(bloques[1]), bloques[1]);
    prueba('Owner no se ofrece como rol (va en People del teléfono)', !Z().querySelector('[data-p6rol="owner"]') && !!Z().querySelector('[data-p6rol="bartender"].on'));

    Z().querySelector('[data-p6dar="u-ana"]').click();
    await listo(w);
    const set = llamadas.find(l => l.a === 'setPerson');
    prueba('dar acceso SUMA Jockey a sus locaciones, no las reemplaza', set && JSON.stringify(set.b.locationIds) === '["L-crown","L-wb","L-jockey"]', JSON.stringify(set && set.b));
    prueba('Ana ya está aquí', /At Jockey · 2/.test(txt(Z())));

    Z().querySelector('[data-p6="crear"]').click();
    await listo(w);
    prueba('sin nombre no crea', /Enter a name/.test(txt(Z())) && !llamadas.some(l => l.a === 'createPerson'));
    const nom = Z().querySelector('#alpNombre'); nom.value = 'Drew'; nom.dispatchEvent(new w.Event('input'));
    const cor = Z().querySelector('#alpCorreo'); cor.value = 'drew@x.test'; cor.dispatchEvent(new w.Event('input'));
    Z().querySelector('[data-p6rol="manager"]').click();
    Z().querySelector('[data-p6="crear"]').click();
    await listo(w);
    const cr = llamadas.find(l => l.a === 'createPerson');
    prueba('crea sin PIN, sólo en Jockey, con su rol y su correo', cr && !('pin' in cr.b) && JSON.stringify(cr.b.locationIds) === '["L-jockey"]' && cr.b.role === 'manager' && cr.b.email === 'drew@x.test', JSON.stringify(cr && cr.b));
    prueba('el código, una vez, y a dónde se mandó', /Drew's code 123 456/.test(txt(Z())) && /emailed to drew@x\.test/.test(txt(Z())), txt(Z().querySelector('.alz-codigo')));
    prueba('Drew ya está aquí, y el campo vacío', /At Jockey · 3/.test(txt(Z())) && Z().querySelector('#alpNombre').value === '');
    Z().querySelector('[data-p6="listo"]').click();
    prueba('Done quita el código de la pantalla', !Z().querySelector('.alz-codigo'));
    prueba('el pie cuenta la gente y Next sigue', /3 people at Jockey/.test(txt(Z().querySelector('.alz-pie'))) && !!Z().querySelector('[data-ir="sig"]'));
    prueba('nada se escribe en la base por su cuenta', escrituras.length === 0, escrituras.join(','));
  }

  grupo('2. Sin código de vuelta, y sin permiso');
  {
    const { w, D } = montar({ sinCodigo: true });
    await listo(w);
    const Z = () => D.getElementById('alWz');
    const nom = Z().querySelector('#alpNombre'); nom.value = 'Una'; nom.dispatchEvent(new w.Event('input'));
    Z().querySelector('[data-p6="crear"]').click();
    await listo(w);
    prueba('creada sin código: dice cómo sacarlo, sin recuadro vacío', /no code came back/.test(txt(Z())) && /Show code and QR again/.test(txt(Z())) && !Z().querySelector('.alz-codigo'), txt(Z()).slice(0, 300));
  }
  {
    const { w, D } = montar({ sinPermiso: true });
    await listo(w);
    const Z = D.getElementById('alWz');
    prueba('sin permiso, lo que contestó el servidor', /Could not read the people: Not authorized/.test(txt(Z)));
    prueba('…y es opcional: Next sigue', /Optional · you can skip it/.test(txt(Z.querySelector('.alz-pie'))) && !!Z.querySelector('[data-ir="sig"]'));
  }

  console.log(`\n${ok} ok, ${mal} mal`);
  process.exit(mal ? 1 : 0);
})();
