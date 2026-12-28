#!/usr/bin/env node
/*
 * ── El widget del iPhone: Running out ya calculado ───────────────────
 *
 * Axel, 2026-12-14 (lámina "B1 ajustada"). El widget no lleva llave: lee
 * lo que el servidor deja en `widget_running_out` (migración 060). Lo que
 * se protege:
 *
 *   1. Cada botella con SU silueta (la del conteo, formaDe) y su nivel
 *      contra el par, con la integral del volumen del conteo (heightFor):
 *      el dibujo del widget y el número no pueden discrepar. La silueta
 *      simplificada no se aleja de la de verdad.
 *   2. La lista es la del correo (morning-report.agotan), ordenada por el
 *      día en que se acaba; como mucho MAX.
 *   3. Sin previsión no se guardan botellas vacías como "nada se acaba":
 *      se apunta la previsión y lo de antes se queda.
 *   4. Un fallo al guardar no lanza y no borra lo de antes.
 *   5. El correo de las 8 AM lo guarda SÓLO para las locaciones con fila
 *      activa, aunque no tengan reply-to; sin fila, el correo sigue sin
 *      escribir nada.
 *   6. La noche (cronServicio) también, aunque no haya teléfonos ni llaves
 *      VAPID, con el Sync de hoy antes; sin widget ni VAPID, no hace nada.
 *   6b. Las horas de más (3, 4, 5 y 11 PM, Axel 2026-12-14) van por su
 *      propia puerta (provider=widget), con CRON_SECRET, sin los avisos.
 *   7. La migración: RLS encendido, ninguna política, la fila de Crown.
 *
 *   node tools/test-widget-running-out.js
 */
const path = require('path');
const fs = require('fs');
const vm = require('vm');
const RAIZ = path.join(__dirname, '..');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

// Resend de mentira, como test-correo-manana.
const enviados = [];
const rutaRs = require.resolve('resend', { paths: [RAIZ] });
require.cache[rutaRs] = { id: rutaRs, filename: rutaRs, loaded: true, exports: {
  Resend: class { constructor() { this.emails = { send: async (p) => { enviados.push(p); return { data: { id: 'm1' } }; } }; } }
} };

const W = require(path.join(RAIZ, 'lib/widget-cron.js'));

function ctxConFormas(master) {
  const ctx = { console, Math, JSON, Date };
  ctx.window = ctx; ctx.state = { master: master || [] };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(RAIZ, 'src/bottle-profiles.js'), 'utf8'), ctx);
  return ctx;
}

// Un reloj fijo. Los lunes el correo hace una cosa más (refresca Trends con la
// semana recién cerrada): con la fecha del día, esta prueba fallaba los lunes.
const FechaReal = Date;
const ponerHora = (iso) => {
  const dif = FechaReal.parse(iso) - FechaReal.now();
  global.Date = class extends FechaReal { constructor(...a) { if (a.length) super(...a); else super(FechaReal.now() + dif); } static now() { return FechaReal.now() + dif; } };
};
const MARTES = '2026-12-29T13:05:00Z', LUNES = '2026-12-28T13:05:00Z';

(async () => {

grupo('1. la silueta de cada botella, sin bottle-profiles en el widget');
{
  const ctx = ctxConFormas();
  const BP = ctx.BarStockBottleProfiles;
  for (const k of ['titos', 'crown_royal', 'bordeaux', 'casamigos', 'generic']) {
    const s = W.silueta(BP, k, 0.4);
    // La simplificada contra la de verdad, en la escala del dibujo (un
    // radio de 1 es 1/(2·asp) del alto): la distancia de 400 puntos de la
    // de verdad a la quebrada, en partes del alto.
    const e = 2 * BP.get(k).asp;
    const seg = (q, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
      const t = L ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L)) : 0;
      return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy); };
    const Q = s.p.map(([y, r]) => [y, r / e]);
    let peor = 0;
    for (let i = 0; i <= 400; i++) {
      const q = [i / 400, BP.radiusAt(k, i / 400) / e];
      let d = Infinity;
      for (let j = 1; j < Q.length; j++) d = Math.min(d, seg(q, Q[j - 1], Q[j]));
      peor = Math.max(peor, d);
    }
    prueba(k + ': su forma, de la base (0) a la boca (1), con pocos puntos', s.forma === k && s.p[0][0] === 0 && s.p[s.p.length - 1][0] === 1 &&
      s.p.every((q, i) => !i || q[0] > s.p[i - 1][0]) && s.p.length <= 40, JSON.stringify(s.p));
    prueba(k + ': no se aleja de la de verdad (menos de 0.6 % del alto)', peor < 0.006, peor.toFixed(4));
    prueba(k + ': el nivel es el del conteo (heightFor)', Math.abs(s.nivel - BP.heightFor(k, 0.4)) < 0.001 && s.asp === Math.round(BP.get(k).asp * 1000) / 1000, s.nivel + ' / ' + s.asp);
  }
  prueba('vacía: nivel 0', W.silueta(BP, 'titos', 0).nivel === 0);
  prueba('una forma que no existe: la genérica', W.silueta(BP, 'no-existe', 0.5).forma === 'generic');
}

grupo('2. la lista: la del correo, por el día en que se acaba');
{
  const ctx = ctxConFormas([
    { item: "Tito's", suggested: 6, bottleShape: 'titos', bottleSizeMl: 1000 },
    { item: 'Crown Royal', suggested: 4, bottleShape: 'crown_royal' },
    { item: 'Sin forma', suggested: 0 }]);
  const items = W.armar(ctx, [
    { producto: "Tito's", queda: 1.44, agota: '2026-12-17', pedir: 5 },
    { producto: 'Crown Royal', queda: 3, agota: '2026-12-15', pedir: 2 },
    { producto: 'Sin forma', queda: 1, agota: null, pedir: 1 }]);
  prueba('primero lo que antes se acaba; sin día, al final', items.map(x => x.producto).join(',') === "Crown Royal,Tito's,Sin forma", items.map(x => x.producto).join(','));
  const t = items[1];
  prueba('lleno contra el PAR, no contra una botella (1.44 de 6)', t.lleno === 0.24 && t.par === 6 && t.queda === 1.4 && t.pedir === 5, JSON.stringify(t).slice(0, 160));
  prueba('con SU silueta (la del conteo: formaDe)', t.forma === 'titos' && items[0].forma === 'crown_royal' && items[2].forma === 'generic');
  prueba('sin par: vacía (no se inventa un nivel)', items[2].lleno === 0 && items[2].nivel === 0);
  const muchas = W.armar(ctx, Array.from({ length: 30 }, (_, i) => ({ producto: "Tito's", queda: 1, agota: '2026-12-' + (10 + i) })));
  prueba('como mucho MAX', muchas.length === W.MAX);
  // La tabla guarda hasta MAX para que la cuenta sea la de verdad; al
  // widget (data.json, 16 KB) la tarea le pasa 12. Las 30 caben igual.
  prueba('hasta MAX caben en los 16 KB del widget', W.MAX >= 12 && JSON.stringify(muchas).length < 16000, JSON.stringify(muchas).length);
}

// Supabase de mentira: apunta lo que se le pide y contesta por tabla.
const SB = 'https://sb.test';
Object.assign(process.env, { SUPABASE_URL: SB, SUPABASE_SERVICE_ROLE_KEY: 'srv', RESEND_API_KEY: 'k', CRON_SECRET: 'cron-ok' });
delete process.env.VAPID_PUBLIC_KEY; delete process.env.VAPID_PRIVATE_KEY;
let pedidas = [], widgetFilas = [], patchFalla = false, reply = 'axel@crown.test';
const fetchViejo = global.fetch;
global.fetch = async (u, o) => {
  u = String(u);
  const metodo = (o && o.method) || 'GET';
  pedidas.push({ u, metodo, cuerpo: o && o.body ? JSON.parse(o.body) : null });
  if (metodo === 'PATCH' && patchFalla) return { ok: false, status: 500, headers: { get: () => null }, text: async () => '{"message":"boom"}' };
  const filas = /\/widget_running_out\?/.test(u) ? widgetFilas
    : /\/locations\?/.test(u) ? [{ id: 'loc-1', name: 'The Crown Tavern', account_id: 'wjm', toast_restaurant_guid: 'guid-crown' }]
    : /\/location_settings\?/.test(u) ? [{ reply_to_email: reply }]
    : /\/inventory_items\?/.test(u) ? [{ code: 'T1', item_name: "Tito's", vendor: 'LOOP', on_hand: 2, suggested: 4, value: 20, bottle_size_ml: 1000 }]
    : [];
  return { ok: true, status: 200, headers: { get: (k) => /content-range/i.test(k) ? '0-' + (filas.length - 1) + '/' + filas.length : null },
    json: async () => filas, text: async () => JSON.stringify(filas) };
};
const parches = () => pedidas.filter(p => p.metodo === 'PATCH' && /widget_running_out/.test(p.u));
const escrituras = () => pedidas.filter(p => p.metodo !== 'GET' && !/app_logs/.test(p.u));
const res0 = () => ({ code: 200, body: null, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, end() { return this; } });

grupo('3 y 4. guardar: la previsión, y un fallo no tumba nada');
{
  const ctx = ctxConFormas([{ item: "Tito's", suggested: 6, bottleShape: 'titos' }]);
  pedidas = [];
  let r = await W.guardar({ id: 'loc-1' }, ctx, { run: 'morning', prevision: 'ok', hoy: '2026-12-14',
    agotan: [{ producto: "Tito's", queda: 2, agota: '2026-12-16', pedir: 4 }] }, SB, 'srv', Date.parse('2026-12-14T13:05:00Z'));
  const p = parches()[0] || {};
  prueba('un PATCH a SU fila, con la llave del servidor', p.u === SB + '/rest/v1/widget_running_out?location_id=eq.loc-1' && r.ok && r.items === 1, JSON.stringify(r));
  prueba('con las botellas, su hora y su corrida', p.cuerpo && p.cuerpo.items.length === 1 && p.cuerpo.items[0].forma === 'titos' && p.cuerpo.computed_at === '2026-12-14T13:05:00.000Z' &&
    p.cuerpo.run === 'morning' && p.cuerpo.prevision === 'ok' && p.cuerpo.ok === true && p.cuerpo.hoy === '2026-12-14', JSON.stringify(p.cuerpo).slice(0, 200));
  pedidas = [];
  r = await W.guardar({ id: 'loc-1' }, ctx, { run: 'service', prevision: 'counting', agotan: [] }, SB, 'srv');
  const q = parches()[0] || {};
  prueba('contando: se apunta, sin tocar las botellas ni su hora', q.cuerpo && q.cuerpo.prevision === 'counting' && !('items' in q.cuerpo) && !('computed_at' in q.cuerpo) && r.ok, JSON.stringify(q.cuerpo));
  pedidas = []; patchFalla = true;
  r = await W.guardar({ id: 'loc-1' }, ctx, { run: 'service', prevision: 'ok', agotan: [] }, SB, 'srv');
  patchFalla = false;
  prueba('si Supabase falla: no lanza, dice lo que contestó', r.ok === false && /500/.test(r.error) && /boom/.test(r.error), JSON.stringify(r));
}

grupo('5. el correo de las 8 AM');
{
  const C = require(path.join(RAIZ, 'lib/morning-cron.js'));
  const llamar = async () => { const res = res0(); await C.cronManana({ method: 'GET', headers: { authorization: 'Bearer cron-ok' }, query: {} }, res); return res; };
  ponerHora(MARTES);
  widgetFilas = []; pedidas = []; enviados.length = 0;
  let r = await llamar();
  prueba('sin fila de widget: el correo sale y no escribe nada', enviados.length === 1 && !escrituras().length, escrituras().map(p => p.metodo + ' ' + p.u).join(' | '));
  widgetFilas = [{ location_id: 'loc-1' }]; pedidas = []; enviados.length = 0;
  r = await llamar();
  const p = parches()[0] || {};
  prueba('con fila: guarda en la suya, en la corrida "morning"', enviados.length === 1 && parches().length === 1 && /location_id=eq\.loc-1/.test(p.u) && p.cuerpo && p.cuerpo.run === 'morning',
    JSON.stringify(p.cuerpo || null).slice(0, 200));
  prueba('y no escribe nada más', escrituras().length === 1, escrituras().map(p => p.metodo + ' ' + p.u).join(' | '));
  // El lunes, una llamada más: Trends con la semana que cerró.
  ponerHora(LUNES); pedidas = []; enviados.length = 0;
  await llamar();
  prueba('el lunes, además, refresca Trends una vez; y nada más', enviados.length === 1 && parches().length === 1 && escrituras().length === 2 &&
    escrituras().filter(p => p.metodo === 'POST' && /\/rpc\/refresh_product_trends$/.test(p.u)).length === 1, escrituras().map(p => p.metodo + ' ' + p.u).join(' | '));
  ponerHora(MARTES);
  prueba('la respuesta lo dice', r.body && r.body.locaciones[0].widget && r.body.widget === 1, JSON.stringify(r.body).slice(0, 300));
  reply = ''; pedidas = []; enviados.length = 0;
  r = await llamar();
  prueba('sin reply-to: no hay correo, pero el widget sí', enviados.length === 0 && parches().length === 1, JSON.stringify(r.body).slice(0, 300));
  reply = 'axel@crown.test';
  pedidas = []; enviados.length = 0; patchFalla = true;
  r = await llamar();
  patchFalla = false;
  prueba('si guardar el widget falla, el correo sale igual', enviados.length === 1 && r.body.locaciones[0].widget && r.body.locaciones[0].widget.ok === false, JSON.stringify(r.body).slice(0, 300));
  global.Date = FechaReal;
}

grupo('6. cada hora de la noche');
{
  const P = require(path.join(RAIZ, 'lib/push-cron.js'));
  const syncs = [];
  const toast = async (req, res) => { syncs.push(req.body); return res.status(200).json({ ok: true }); };
  const llamar = async () => { const res = res0(); await P.cronServicio({ method: 'GET', headers: { authorization: 'Bearer cron-ok' }, query: {} }, res, toast, Date.parse('2026-12-15T00:10:00Z')); return res; };
  widgetFilas = []; pedidas = [];
  let r = await llamar();
  prueba('sin widget ni llaves VAPID: nada', r.body && /VAPID/.test(r.body.omitido || '') && !syncs.length && !escrituras().length, JSON.stringify(r.body));
  widgetFilas = [{ location_id: 'loc-1' }]; pedidas = [];
  r = await llamar();
  const p = parches()[0] || {};
  prueba('con widget y sin teléfonos: Sync de hoy y guarda (corrida "service")', syncs.length === 1 && syncs[0].params.locationId === 'loc-1' &&
    syncs[0].params.businessDate === '20261214' && p.cuerpo && p.cuerpo.run === 'service', JSON.stringify({ syncs, c: p.cuerpo }).slice(0, 300));
  prueba('no manda avisos ni escribe nada más', escrituras().length === 1 && r.body.ok, escrituras().map(p => p.metodo + ' ' + p.u).join(' | '));
}
grupo('6b. las horas de más (3, 4, 5 y 11 PM), sin los avisos');
{
  // Axel, 2026-12-14: "que empiecen desde las 3, 4 de la tarde". Una
  // puerta aparte: llamar más a menudo a cronServicio mandaría el aviso D
  // a media tarde.
  const handler = require(path.join(RAIZ, 'api/integrations.js'));
  const llamarH = async (auth) => { const res = res0(); await handler({ method: 'GET', headers: { authorization: auth }, query: { provider: 'widget', cron: 'sync' } }, res); return res; };
  widgetFilas = [{ location_id: 'loc-1' }]; pedidas = [];
  let r = await llamarH('Bearer otro');
  prueba('sin el CRON_SECRET: 401 y nada', r.code === 401 && !escrituras().length, JSON.stringify(r.body));
  const W2 = require(path.join(RAIZ, 'lib/widget-cron.js'));
  const syncs = [];
  const toast = async (req, res) => { syncs.push(req.body); return res.status(200).json({ ok: true }); };
  pedidas = [];
  const res = res0();
  await W2.cronWidget({ method: 'GET', headers: { authorization: 'Bearer cron-ok' }, query: {} }, res, toast, Date.parse('2026-12-14T20:05:00Z'));
  const p = parches()[0] || {};
  prueba('Sync de hoy y guarda en la fila de Crown (corrida "widget")', syncs.length === 1 && syncs[0].params.businessDate === '20261214' &&
    /location_id=eq\.loc-1/.test(p.u) && p.cuerpo && p.cuerpo.run === 'widget', JSON.stringify({ syncs, c: p.cuerpo, b: res.body }).slice(0, 300));
  prueba('sólo esa escritura: ni avisos ni nada más', escrituras().length === 1 && !pedidas.some(x => /push_/.test(x.u)), escrituras().map(x => x.metodo + ' ' + x.u).join(' | '));
  widgetFilas = []; pedidas = []; syncs.length = 0;
  const res2 = res0();
  await W2.cronWidget({ method: 'GET', headers: { authorization: 'Bearer cron-ok' }, query: {} }, res2, toast);
  prueba('sin ninguna locación con widget: nada', res2.body && res2.body.omitido && !syncs.length && !escrituras().length, JSON.stringify(res2.body));
  const v = JSON.parse(fs.readFileSync(path.join(RAIZ, 'vercel.json'), 'utf8'));
  const hs = (v.crons || []).filter(c => /provider=widget&cron=sync/.test(c.path)).map(c => c.schedule).sort();
  prueba('vercel.json: 3, 4, 5 y 11 PM (20, 21, 22 y 4 UTC)', JSON.stringify(hs) === JSON.stringify(['0 20 * * *', '0 21 * * *', '0 22 * * *', '0 4 * * *']), JSON.stringify(hs));
  const ps = (v.crons || []).filter(c => /provider=push&cron=service/.test(c.path)).map(c => c.schedule);
  prueba('y los avisos de la noche siguen en sus cinco horas', JSON.stringify(ps) === JSON.stringify(['0 23 * * *', '0 0 * * *', '0 1 * * *', '0 2 * * *', '0 3 * * *']), JSON.stringify(ps));
}
global.fetch = fetchViejo;

grupo('7. la migración 060');
{
  const sql = fs.readFileSync(path.join(RAIZ, 'database/migrations/060_widget_running_out.sql'), 'utf8').replace(/--.*$/gm, '');
  prueba('la tabla, con su llave por locación', /create table if not exists public\.widget_running_out/.test(sql) && /location_id\s+uuid\s+primary key references public\.locations/.test(sql));
  prueba('RLS encendido y ninguna política (sólo service_role)', /enable row level security/.test(sql) && !/create policy/i.test(sql));
  prueba('la fila de Crown, por su nombre de verdad', /where name = 'The Crown Tavern'/.test(sql) && /on conflict \(location_id\) do nothing/.test(sql));
}

console.log('\n' + ok + ' bien, ' + mal + ' mal');
if (mal) process.exit(1);
console.log('todo bien');
})().catch(e => { console.error(e); process.exit(1); });
