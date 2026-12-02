#!/usr/bin/env node
/*
 * ── El alta de una locación, paso 4: las zonas (opcional) ─────────────
 *
 * Lo que se protege (Axel, 2026-12-02):
 *   1. Es la lista de zones.js (locations.zones), la de Settings › Zones:
 *      se lee y se guarda entera con guardarLista a cada cambio.
 *   2. Las zonas de las otras locaciones se ofrecen para añadirlas, sin
 *      repetir las que ya están (sin distinguir mayúsculas).
 *   3. ★ elige con qué zona empieza cada conteo; quitar la zona ★ deja
 *      otra en su lugar (nunca un conteo sin zona).
 *   4. Es opcional: sin zonas, Next sigue y lo dice.
 *
 *   node tools/test-alta-zonas.js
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

const dom = new JSDOM(`<!doctype html><html><body class="dk"><nav id="dkLado"><div class="dk-lista"></div></nav></body></html>`,
  { url: 'https://x.test/', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window;
const D = w.document;
w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://sb', SUPABASE_KEY: 'k', ACCOUNT_ID: 'wjm', LOCATION_NAME: 'The Jockey Tavern' };
w.fetch = async (u) => {
  if (/count_sessions/.test(u)) return { ok: true, json: async () => [] };
  if (/select=name,zones/.test(u)) return { ok: true, json: async () => [
    { name: 'The Crown Tavern', zones: ['Bar', 'Back bar', 'Closet'] },
    { name: "Will's & Bill's", zones: ['bar', 'Cellar'] },
    { name: 'The Jockey Tavern', zones: [] }] };
  return { ok: true, json: async () => [] };
};
w.BarStockVendorMappingCloud = { listMappings: async () => [], replaceMappings: async r => r };
w.BarStockVendorDefaults = { getAllDefaults: async () => [], saveDelivery: async () => ({ ok: true }), saveEmail: async () => ({ ok: true }), removeVendor: async () => ({ ok: true }) };
// zones.js de mentira con su misma regla: sin vacíos ni repetidos, y la
// por defecto, la pedida si está o la primera.
let zonas = [], def = '';
const guardadas = [];
w.BarStockZones = {
  cargar: async () => zonas,
  porDefecto: () => def,
  guardarLista: async (z, d) => {
    guardadas.push({ z: z.slice(), d });
    const vistos = new Set();
    zonas = z.map(x => String(x).trim()).filter(x => x && !vistos.has(x.toLowerCase()) && vistos.add(x.toLowerCase()));
    def = zonas.includes(d) ? d : (zonas[0] || '');
    return zonas;
  }
};
w.localStorage.setItem('bs-alta-paso:The Jockey Tavern', '4');
w.eval(leer('src/alta-locacion.js'));
// La bienvenida, ya vista: aquí se prueban los pasos (test-alta-bienvenida la suya).
w.localStorage.setItem('bs-alta-bienvenida:' + w.BARSTOCK_CONFIG.LOCATION_NAME, '1');
w.eval(leer('src/desk-alta.js'));
const listo = async () => { await espera(40); await w.BarStockDeskAlta._cola(); await espera(5); };
const Z = () => D.getElementById('alWz');

(async () => {
  await listo();
  grupo('1. Vacío y opcional');
  prueba('paso 4 de 7: Zones, opcional', /STEP 4 OF 7 · ZONES · OPTIONAL/.test(txt(Z())), txt(Z()).slice(0, 80));
  prueba('sin zonas lo dice y Next sigue', /No zones yet/.test(txt(Z())) && /Optional · you can skip it/.test(txt(Z().querySelector('.alz-pie'))) && !!Z().querySelector('[data-ir="sig"]'));
  prueba('las de las otras locaciones, sin repetir (Bar y bar son una)', ['Bar', 'Back bar', 'Closet', 'Cellar'].every(n => Z().querySelector(`[data-zadd="${n}"]`)) && Z().querySelectorAll('[data-zadd]').length === 4);

  grupo('2. Añadir, ★ y quitar');
  Z().querySelector('[data-zadd="Bar"]').click();
  await listo();
  prueba('añadir una guarda la lista entera con guardarLista', JSON.stringify(guardadas[0]) === JSON.stringify({ z: ['Bar'], d: 'Bar' }), JSON.stringify(guardadas));
  prueba('la primera es la ★', Z().querySelector('.alz-zona.def b').textContent === 'Bar');
  prueba('y ya no se ofrece', !Z().querySelector('[data-zadd="Bar"]'));
  const inp = Z().querySelector('#alzZona');
  inp.value = '  Closet '; Z().querySelector('[data-zadd-nueva]').click();
  await listo();
  const inp2 = Z().querySelector('#alzZona');
  inp2.value = 'bar'; Z().querySelector('[data-zadd-nueva]').click();
  await listo();
  prueba('una nueva por su nombre; una repetida (bar) no', JSON.stringify(zonas) === '["Bar","Closet"]' && guardadas.length === 2, JSON.stringify(zonas));
  Z().querySelector('[data-zdef="1"]').click();
  await listo();
  prueba('★ en Closet: cada conteo empieza ahí', def === 'Closet' && Z().querySelector('.alz-zona.def b').textContent === 'Closet');
  Z().querySelector('[data-zx="1"]').click();
  await listo();
  prueba('quitar la ★ deja otra en su lugar, nunca ninguna', JSON.stringify(zonas) === '["Bar"]' && def === 'Bar', JSON.stringify({ zonas, def }));
  prueba('el pie cuenta las zonas', /1 zone/.test(txt(Z().querySelector('.alz-pie'))));

  grupo('3. Si falla, se dice');
  w.BarStockZones.guardarLista = async () => { throw new Error('400 · column "zones" does not exist'); };
  Z().querySelector('[data-zadd="Cellar"]').click();
  await listo();
  prueba('con lo que contestó el servidor', /400 · column "zones" does not exist/.test(txt(Z())), txt(Z()).slice(0, 200));

  console.log(`\n${ok} ok, ${mal} mal`);
  process.exit(mal ? 1 : 0);
})();
