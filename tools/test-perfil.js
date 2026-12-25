#!/usr/bin/env node
// El perfil de cada restaurante (fase 2 del plan de aprendizaje, Axel
// 2026-12-12: "hagamos la fase 2 y esperamos después del lunes para la 3").
// Lo que tiene que ser verdad:
//   1. La migración 057 sólo crea su tabla y sus dos funciones: no toca
//      otras tablas, no entra en Realtime, la llave pública sólo lee.
//   2. El cálculo cuenta las órdenes regulares (ni quick ni transferencias)
//      y marca como faltante sólo lo comprado fuera del ciclo.
//   3. El cron de la noche exige CRON_SECRET, sólo llama a la función de
//      Supabase, y sin la migración no sale como fallo.
//   4. El teléfono lo lee UNA vez al día y guarda lo leído.
//   5. Nadie lo usa todavía: la sugerencia de cuánto pedir no cambia.

const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const RAIZ = path.join(__dirname, '..');
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

(async () => {

grupo('la migración 057');
{
  const sql = leer('database/migrations/057_restaurant_profile.sql');
  const sinComentarios = sql.replace(/--.*$/gm, '');
  prueba('crea restaurant_profiles, una fila por locación',
    /create table if not exists public\.restaurant_profiles\s*\(\s*location_id\s+uuid\s+primary key/.test(sinComentarios));
  prueba('RLS encendido y la llave pública sólo puede leer',
    /alter table public\.restaurant_profiles enable row level security/.test(sinComentarios) &&
    /create policy \w+ on public\.restaurant_profiles for select using \(true\)/.test(sinComentarios) &&
    !/for (insert|update|delete|all)/.test(sinComentarios));
  prueba('no entra en la publicación de Realtime', !/publication|supabase_realtime/i.test(sinComentarios));
  const escribe = (sinComentarios.match(/\b(insert\s+into|update|delete\s+from|alter\s+table|drop\s+table|truncate)\s+(public\.)?(\w+)/gi) || [])
    .filter(x => !/restaurant_profiles/i.test(x) && !/^update\s+set/i.test(x));
  prueba('no escribe ni cambia ninguna otra tabla', escribe.length === 0, escribe.join(' | '));
  prueba('las dos funciones: el cálculo (sólo lee) y el refresco de todas las locaciones',
    /create or replace function public\.restaurant_profile\(loc uuid, hasta timestamptz default now\(\)\)\s*returns jsonb\s*language sql\s*stable/.test(sinComentarios) &&
    /create or replace function public\.refresh_restaurant_profiles\(\)\s*returns integer\s*language plpgsql\s*security definer/.test(sinComentarios));
  prueba('la llave pública no puede correrlas, el servidor sí',
    /revoke all on function public\.restaurant_profile\(uuid, timestamptz\) from public, anon, authenticated/.test(sinComentarios) &&
    /revoke all on function public\.refresh_restaurant_profiles\(\) from public, anon, authenticated/.test(sinComentarios) &&
    /grant execute on function public\.refresh_restaurant_profiles\(\) to service_role/.test(sinComentarios));
  prueba('8 semanas de órdenes', /hasta - interval '56 days'/.test(sinComentarios));
  prueba('las regulares: ni quick ni transferencias',
    /reg as \(select \* from ord where not rapida and prov <> 'TRANSFER'\)/.test(sinComentarios));
  prueba('las transferencias tampoco son compras fuera del ciclo',
    /where o\.prov <> 'TRANSFER'/.test(sinComentarios) && /where it\.rapida/.test(sinComentarios));
  prueba('varias órdenes el mismo día cuentan una', /group by prov, dia/.test(sinComentarios));
  prueba('cada cuánto: la mediana entre órdenes, de 1 a 6 semanas, con 3 órdenes o más',
    /percentile_disc\(0\.5\) within group \(order by g\.gap\)/.test(sinComentarios) &&
    /r\.ordenes >= 3/.test(sinComentarios) && /greatest\(1, least\(6, round\(r\.gap_dias \/ 7\.0\)\)\)/.test(sinComentarios));
  prueba('lo compara con el ciclo puesto en Settings › Delivery', /order_cycle_weeks/.test(sinComentarios) && /'coincide'/.test(sinComentarios));
  prueba('faltante: al llegar el camión quedaba menos de una botella',
    /when q\.quedaria < 1 then 'no_alcanzaba'/.test(sinComentarios));
  prueba('los cuatro motivos', ['no_alcanzaba', 'alcanzaba', 'sin_proveedor', 'sin_conteo'].every(m => sinComentarios.includes("'" + m + "'")));
  prueba('un tope de compras guardadas para que quede chico', /limit 300/.test(sinComentarios) && /limit 25/.test(sinComentarios));
  prueba('días y horas de Nueva York', (sinComentarios.match(/America\/New_York/g) || []).length >= 4);
}

grupo('el cron de la noche');
{
  Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'srv', CRON_SECRET: 'cs' });
  let pedidos = [], contesta = { status: 200, body: 3 };
  global.fetch = async (u, op) => {
    pedidos.push({ u, op });
    return { ok: contesta.status < 400, status: contesta.status, text: async () => JSON.stringify(contesta.body), headers: { get: () => null } };
  };
  const handler = require(path.join(RAIZ, 'api/integrations.js'));
  const llamar = async (auth) => {
    pedidos = [];
    const res = { code: 0, body: null, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, end() { return this; } };
    await handler({ method: 'GET', query: { provider: 'profile', cron: 'nightly' }, headers: { authorization: auth }, body: {} }, res);
    return res;
  };

  let r = await llamar('Bearer nada');
  prueba('sin el CRON_SECRET correcto no corre', r.code === 401 && !pedidos.length, r.code + ' ' + pedidos.length);
  delete process.env.CRON_SECRET;
  r = await llamar('Bearer cs');
  prueba('sin CRON_SECRET en Vercel no corre, y lo dice', r.code === 500 && /CRON_SECRET/.test(r.body.error) && !pedidos.length);
  process.env.CRON_SECRET = 'cs';

  r = await llamar('Bearer cs');
  const p = pedidos[0] || { op: {} };
  // Desde el 2026-12-25 la misma vuelta calcula también Trends (064).
  prueba('dos peticiones y nada más: las funciones de Supabase, el perfil y Trends', pedidos.length === 2 && p.u === 'https://sb.test/rest/v1/rpc/refresh_restaurant_profiles' &&
    pedidos[1].u === 'https://sb.test/rest/v1/rpc/refresh_product_trends' && pedidos.every(x => x.op.method === 'POST'),
    JSON.stringify(pedidos.map(x => x.u)));
  prueba('con la llave del servidor', p.op.headers && p.op.headers.apikey === 'srv' && p.op.headers.Authorization === 'Bearer srv');
  prueba('y dice cuántas locaciones calculó', r.code === 200 && r.body.ok === true && r.body.locaciones === 3, JSON.stringify(r.body));

  contesta = { status: 404, body: { code: 'PGRST202', message: 'Could not find the function' } };
  r = await llamar('Bearer cs');
  prueba('sin la migración 057 no sale como fallo', r.code === 200 && r.body.ok === true && /057/.test(r.body.skipped), JSON.stringify(r.body));

  contesta = { status: 500, body: { message: 'statement timeout' } };
  r = await llamar('Bearer cs');
  prueba('un fallo de verdad sí sale como fallo', r.code === 502 && r.body.ok === false && /timeout/.test(r.body.error), JSON.stringify(r.body));

  const v = JSON.parse(leer('vercel.json'));
  const c = (v.crons || []).filter(x => x.path === '/api/integrations?provider=profile&cron=nightly');
  prueba('vercel.json lo corre una vez, de madrugada en Nueva York (07:00 UTC)', c.length === 1 && c[0].schedule === '0 7 * * *',
    JSON.stringify(c));
  prueba('sin una función nueva en api/ (el plan admite 12)', !fs.existsSync(path.join(RAIZ, 'api/profile.js')) && !fs.existsSync(path.join(RAIZ, 'api/perfil.js')));
}

grupo('el teléfono lo lee una vez al día');
{
  const LOC = 'loc-1';
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/', runScripts: 'outside-only' });
  const w = dom.window;
  let pedidos = [], contesta = { status: 200, body: [{ profile: { v: 1, proveedores: [{ prov: 'SOUTHERN', cada_semanas: 2 }] }, computed_at: '2026-12-12T07:00:05Z' }] };
  let sinRed = false;
  w.fetch = async (u) => {
    pedidos.push(u);
    if (sinRed) throw new Error('offline');
    return { ok: contesta.status < 400, status: contesta.status, json: async () => contesta.body };
  };
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://sb.test', SUPABASE_KEY: 'anon' };
  w.BarStockInventoryCloud = { fetchLocationId: async () => LOC };
  w.eval(leer('src/perfil.js'));
  const P = w.BarStockPerfil;
  prueba('BarStockPerfil existe', !!P && typeof P.cargar === 'function');

  const HOY = Date.parse('2026-12-12T15:00:00Z'), MANANA = Date.parse('2026-12-13T15:00:00Z');
  let x = await P.cargar({ ahora: HOY });
  prueba('la primera vez lo pide, sólo su fila y sólo esas columnas',
    pedidos.length === 1 && pedidos[0] === 'https://sb.test/rest/v1/restaurant_profiles?location_id=eq.loc-1&select=profile,computed_at', pedidos.join(' | '));
  prueba('y lo da', x && x.v === 1 && x.proveedores[0].cada_semanas === 2 && x.calculado === '2026-12-12T07:00:05Z' && x.leido === '2026-12-12', JSON.stringify(x));

  x = await P.cargar({ ahora: HOY + 3600e3 });
  prueba('el mismo día no lo vuelve a pedir', pedidos.length === 1 && x && x.v === 1);
  prueba('lo guardado se lee sin pedir', P.guardado(LOC) && P.guardado(LOC).v === 1 && pedidos.length === 1);

  const [a, b] = await Promise.all([P.cargar({ ahora: MANANA }), P.cargar({ ahora: MANANA })]);
  prueba('al día siguiente lo pide otra vez, una sola vez aunque lo pidan dos', pedidos.length === 2 && a && b);

  sinRed = true;
  x = await P.cargar({ ahora: MANANA + 864e5 });
  prueba('sin red se queda lo de ayer', x && x.v === 1 && pedidos.length === 3);
  sinRed = false;

  P.olvidar(); pedidos = [];
  contesta = { status: 404, body: { code: 'PGRST205' } };
  x = await P.cargar({ ahora: HOY });
  prueba('sin la migración 057 no pasa nada', x === null && pedidos.length === 1);
  await P.cargar({ ahora: HOY + 60e3 });
  prueba('…y ese día no vuelve a preguntar', pedidos.length === 1);

  P.olvidar(); pedidos = [];
  contesta = { status: 200, body: [] };
  x = await P.cargar({ ahora: HOY });
  prueba('si aún no se ha calculado, da null sin romper nada', x === null && pedidos.length === 1);
  w.close();
}

grupo('solo ritmo.js (fase 3) lo lee');
{
  const src = fs.readdirSync(path.join(RAIZ, 'src')).filter(f => f.endsWith('.js') && f !== 'perfil.js');
  const usan = src.filter(f => /BarStockPerfil|restaurant_profiles/.test(leer('src/' + f)));
  prueba('solo ritmo.js lo lee', usan.length === 1 && usan[0] === 'ritmo.js', usan.join(', '));
  const sug = leer('src/sugerencia.js');
  prueba('la sugerencia no lee el perfil (su pedir base no cambia)', !/BarStockPerfil|BarStockRitmo/.test(sug));
  const html = leer('index.html');
  const i = (f) => html.indexOf('src/' + f + '?v=');
  prueba('index.html lo carga, después de inventory-cloud', i('perfil.js') > i('inventory-cloud.js') && i('inventory-cloud.js') > 0);
  const perfil = leer('src/perfil.js').replace(/\/\/.*$/gm, '');
  prueba('sin Realtime', !/realtime|channel\(|\.subscribe\(/i.test(perfil));
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
})();
