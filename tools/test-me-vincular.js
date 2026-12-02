/*
 * ── Conectar MarginEdge desde Setup: lo guarda el SERVIDOR ─────────────
 *
 * Axel, 2026-12-02: "¿por qué no podemos conectar MarginEdge desde el
 * teléfono?". El restaurante se elegía sólo en el escritorio y el
 * navegador lo escribía directo en location_settings, sin mirar si otra
 * locación ya lo tenía. La acción `vincular` de api/marginedge.js lo
 * guarda con la llave de servicio, sólo con "Location settings", sólo si
 * la clave ve ese restaurante, ninguna otra locación lo tiene y ésta no
 * tiene ya otro; y escribe UNA columna, marginedge_unit_id.
 */
const path = require('path');
let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

const LOC = '11111111-1111-1111-1111-111111111111', CROWN = '22222222-2222-2222-2222-222222222222';
let escena = {};
const escrituras = [];
// Un supabase-js de mentira: lo justo para lo que usa `vincular`.
function cliente() {
  const consulta = (tabla) => {
    const q = { tabla, op: 'select', filtros: [] };
    const fin = () => {
      if (q.op === 'update' || q.op === 'insert') {
        escrituras.push({ tabla, op: q.op, cuerpo: q.cuerpo, filtros: q.filtros });
        return escena.guardarFalla ? { data: null, error: { message: 'permission denied' } } : { data: [{ location_id: LOC }], error: null };
      }
      if (tabla === 'location_settings') return { data: escena.ajustes || [], error: null };
      if (tabla === 'locations') return { data: [{ name: 'The Crown Tavern' }], error: null };
      return { data: [], error: null };
    };
    const api = {
      select() { return api; }, or(f) { q.filtros.push(f); return api; }, eq(k, v) { q.filtros.push(k + '=' + v); return api; },
      update(c) { q.op = 'update'; q.cuerpo = c; return api; }, insert(c) { q.op = 'insert'; q.cuerpo = c; return api; },
      then(res, rej) { return Promise.resolve(fin()).then(res, rej); }
    };
    return api;
  };
  return {
    auth: { getUser: async () => ({ data: { user: { id: 'u', app_metadata: escena.meta || {} } }, error: null }) },
    from: consulta
  };
}
const ruta = require.resolve('@supabase/supabase-js', { paths: [path.join(__dirname, '..')] });
require.cache[ruta] = { id: ruta, filename: ruta, loaded: true, exports: { createClient: () => cliente() } };
process.env.SUPABASE_URL = 'https://sb.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'srv';
process.env.MARGINEDGE_API_KEY = 'me-key';
global.fetch = async (u) => {
  if (/restaurantUnits/.test(u)) return { ok: true, status: 200, headers: { get: () => null },
    text: async () => JSON.stringify([{ id: 'u-jk', name: 'Jockey Tavern' }, { id: 'u-cr', name: 'The Crown Tavern' }]) };
  return { ok: false, status: 404, headers: { get: () => null }, text: async () => '' };
};
const handler = require('../api/marginedge.js');
async function llamar(params, meta) {
  escena.meta = meta;
  let codigo = 0, cuerpo = null;
  const res = { setHeader() {}, status(c) { codigo = c; return res; }, json(b) { cuerpo = b; return res; }, end() { return res; } };
  await handler({ method: 'POST', headers: { authorization: 'Bearer t' }, body: { action: 'vincular', params } }, res);
  return { codigo, cuerpo };
}

(async () => {
  grupo('1. Lo guarda con las tres comprobaciones');
  {
    escena = { ajustes: [{ location_id: CROWN, marginedge_unit_id: 'u-cr' }] };
    escrituras.length = 0;
    let r = await llamar({ locationId: LOC, restaurantUnitId: 'u-jk' });
    prueba('uno libre que la clave ve: ok, con su nombre', r.cuerpo.ok === true && r.cuerpo.nombre === 'Jockey Tavern', JSON.stringify(r.cuerpo));
    prueba('sin fila de ajustes, la crea con UNA columna', escrituras.length === 1 && escrituras[0].op === 'insert' &&
      JSON.stringify(escrituras[0].cuerpo) === JSON.stringify({ location_id: LOC, marginedge_unit_id: 'u-jk' }), JSON.stringify(escrituras));
    escena = { ajustes: [{ location_id: LOC, marginedge_unit_id: null, reply_to_email: 'a@b.co' }] };
    escrituras.length = 0;
    r = await llamar({ locationId: LOC, restaurantUnitId: 'u-jk' });
    prueba('con fila, sólo cambia marginedge_unit_id (el reply-to no se toca)', r.cuerpo.ok && escrituras.length === 1 && escrituras[0].op === 'update' &&
      JSON.stringify(escrituras[0].cuerpo) === JSON.stringify({ marginedge_unit_id: 'u-jk' }), JSON.stringify(escrituras));
  }
  grupo('2. Lo que niega');
  {
    escena = { ajustes: [{ location_id: CROWN, marginedge_unit_id: 'u-cr' }] };
    escrituras.length = 0;
    let r = await llamar({ locationId: LOC, restaurantUnitId: 'u-cr' });
    prueba('el de otra locación: lo dice con su nombre y no escribe', !r.cuerpo.ok && /already linked to The Crown Tavern/.test(r.cuerpo.error) && escrituras.length === 0, JSON.stringify(r.cuerpo));
    r = await llamar({ locationId: LOC, restaurantUnitId: 'u-otro' });
    prueba('uno que la clave no ve', !r.cuerpo.ok && /does not see that restaurant/.test(r.cuerpo.error) && escrituras.length === 0);
    escena = { ajustes: [{ location_id: LOC, marginedge_unit_id: 'u-viejo' }] };
    r = await llamar({ locationId: LOC, restaurantUnitId: 'u-jk' });
    prueba('esta locación ya tiene otro: no se cambia desde aquí', !r.cuerpo.ok && r.cuerpo.paso === 'ya' && escrituras.length === 0);
    escena = { ajustes: [{ location_id: LOC, marginedge_unit_id: 'u-viejo' }] };
    escrituras.length = 0;
    r = await llamar({ locationId: LOC, restaurantUnitId: 'u-jk', cambiar: true });
    prueba('con `cambiar` (Settings) sí lo cambia, sólo esa columna', r.cuerpo.ok && escrituras.length === 1 && escrituras[0].op === 'update' &&
      JSON.stringify(escrituras[0].cuerpo) === JSON.stringify({ marginedge_unit_id: 'u-jk' }), JSON.stringify(escrituras));
    escena = { ajustes: [{ location_id: LOC, marginedge_unit_id: 'u-viejo' }, { location_id: CROWN, marginedge_unit_id: 'u-cr' }] };
    escrituras.length = 0;
    r = await llamar({ locationId: LOC, restaurantUnitId: 'u-cr', cambiar: true });
    prueba('…pero ni con `cambiar` el de otra locación', !r.cuerpo.ok && r.cuerpo.paso === 'en-uso' && escrituras.length === 0);
    escena = { ajustes: [{ location_id: LOC, marginedge_unit_id: 'u-jk' }] };
    r = await llamar({ locationId: LOC, restaurantUnitId: 'u-jk' });
    prueba('el mismo que ya tiene: ok sin escribir', r.cuerpo.ok && escrituras.length === 0);
    escena = { ajustes: [] };
    r = await llamar({ locationId: LOC, restaurantUnitId: 'u-jk' }, { role: 'bartender' });
    prueba('sin "Location settings": 403 y nada escrito', r.codigo === 403 && escrituras.length === 0, r.codigo + ' ' + JSON.stringify(r.cuerpo));
    r = await llamar({ locationId: 'no-es-id', restaurantUnitId: 'u-jk' });
    prueba('una locación mal escrita no llega a la base', !r.cuerpo.ok && r.cuerpo.paso === 'location' && escrituras.length === 0);
    escena = { ajustes: [], guardarFalla: true };
    r = await llamar({ locationId: LOC, restaurantUnitId: 'u-jk' });
    prueba('si Supabase no guarda, lo dice tal cual', !r.cuerpo.ok && /permission denied/.test(r.cuerpo.error), JSON.stringify(r.cuerpo));
  }
  console.log(`\n${ok} ok, ${mal} mal`);
  process.exit(mal ? 1 : 0);
})();
