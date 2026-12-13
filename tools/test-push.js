#!/usr/bin/env node
// Los avisos al teléfono (Axel, 2026-12-13: "TODAS! LO AMEEEEE", las
// cuatro opciones de la lámina). Lo que tiene que ser verdad:
//   1. La migración 058 crea sus dos tablas sin abrirlas a la llave
//      pública, no entra en Realtime y sólo añade una columna con valor
//      por defecto a location_settings.
//   2. Las frases son las de la lámina, y C sólo avisa si algo se acaba.
//   3. A no repite un producto que ya avisó (salvo que se adelante), y
//      cada teléfono recibe a lo sumo 3 de A por mañana.
//   4. C: el día de pedido sale de lo aprendido (restaurant_profiles) o,
//      sin perfil, del día antes de la entrega; con ciclo de 2 semanas,
//      sólo cada dos.
//   5. Silencio de 1:00 a 7:30 AM, de Nueva York, cruzando la medianoche.
//   6. Quién puede encenderlos, por permiso.
//   7. Sin llaves VAPID no se manda nada, y el correo sale igual.
//   8. El service worker sólo recibe: sin `fetch`, sin caché.
//   9. El cron de la noche exige CRON_SECRET y está en vercel.json.
//  10. La pantalla: registrada, enganchada al panel de Notifications, con
//      el botón de cristal fijo, y lee el ?alert= del aviso.

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const RAIZ = path.join(__dirname, '..');
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

delete process.env.VAPID_PUBLIC_KEY;
delete process.env.VAPID_PRIVATE_KEY;
const push = require(path.join(RAIZ, 'lib/push.js'));
const pc = require(path.join(RAIZ, 'lib/push-cron.js'));

(async () => {

grupo('1. la migración 058');
{
  const sql = leer('database/migrations/058_push_alerts.sql').replace(/--.*$/gm, '');
  prueba('crea push_subscriptions y push_sent', /create table if not exists public\.push_subscriptions/.test(sql) && /create table if not exists public\.push_sent/.test(sql));
  prueba('RLS encendido en las dos y ninguna política (sólo el servidor)',
    /alter table public\.push_subscriptions enable row level security/.test(sql) &&
    /alter table public\.push_sent enable row level security/.test(sql) && !/create policy/i.test(sql));
  prueba('no entra en Realtime', !/publication|supabase_realtime/i.test(sql));
  prueba('location_settings sólo gana push_who, con su valor por defecto',
    /alter table public\.location_settings\s+add column if not exists push_who text not null default 'orders'/.test(sql) &&
    (sql.match(/alter table public\.location_settings/g) || []).length === 1);
  prueba('no borra ni cambia datos', !/\b(delete\s+from|update\s+public|truncate|drop\s+table)\b/i.test(sql));
}

grupo('2. las frases de la lámina');
{
  const hoy = '2026-12-14';
  const loc = { id: 'L1', name: 'The Crown Tavern' };
  const a = push.avisoA({ producto: 'Casa Noble Blanco', agota: '2026-12-15', queda: 0.6, porque: 'Selling 1.5× its usual.' }, hoy, loc, false);
  prueba('A: "X runs out tomorrow" y cuánto queda', a.title === 'Casa Noble Blanco runs out tomorrow' && /0\.6 bottle left/.test(a.body), a.title + ' / ' + a.body);
  prueba('A: con una sola locación no la nombra', a.body.indexOf('The Crown Tavern') < 0);
  prueba('A: con varias, la nombra', push.avisoA({ producto: 'X', agota: hoy, queda: 1 }, hoy, loc, true).body.indexOf('The Crown Tavern · ') === 0);
  prueba('A: el toque abre Running out en ese producto', /alert=runout/.test(a.url) && /item=Casa%20Noble%20Blanco/.test(a.url), a.url);
  const b = push.avisoB([{ producto: 'A1', agota: '2026-12-15' }, { producto: 'B2', agota: '2026-12-16' }], hoy, loc);
  prueba('B: "N run out this week"', /2 run out this week/.test(b.title) && /Tap to review/.test(b.body), b.title + ' / ' + b.body);
  prueba('B: sin nada que se acabe, no hay aviso', push.avisoB([], hoy, loc) === null);
  const c = push.avisoC('BREAKTHRU', '2026-12-15T21:00:00Z', ['J Lohr Riesling', 'Luccio Moscato'], loc, false);
  prueba('C: "Breakthru order goes out today" y la llegada', c.title === 'Breakthru order goes out today' && /Arrives Tue after 4 PM/.test(c.body) && /run out before the next one/.test(c.body), c.title + ' / ' + c.body);
  prueba('C: el toque abre Orders de ese proveedor', /alert=order/.test(c.url) && /vendor=BREAKTHRU/.test(c.url));
  prueba('C: sin productos que se acaben, no hay aviso', push.avisoC('LOOP', null, [], loc, false) === null);
  const d = push.avisoD('Casa Noble Blanco', '1.4 sold today by 8:40 PM. A Saturday usually sells 0.5.', 0.6, loc, false);
  prueba('D: "is selling fast tonight", botellas y que no llega al cierre',
    d.title === 'Casa Noble Blanco is selling fast tonight' && /^1\.4 bottles sold by 8:40 PM\. A Saturday usually sells 0\.5\./.test(d.body) && /may not last to close/.test(d.body) && d.urgente === true, d.body);
}

grupo('3. A no repite');
{
  const hoy = '2026-12-14';
  prueba('nunca avisado → avisa', push.repetirA(undefined, '2026-12-16', hoy));
  prueba('avisado, misma fecha y aún por venir → no repite', !push.repetirA({ info: { agota: '2026-12-16' } }, '2026-12-16', hoy));
  prueba('se adelanta → avisa otra vez', push.repetirA({ info: { agota: '2026-12-16' } }, '2026-12-15', hoy));
  prueba('el aviso anterior ya pasó → avisa otra vez', push.repetirA({ info: { agota: '2026-12-10' } }, '2026-12-17', hoy));
  prueba('a lo sumo 3 por mañana', push.MAX_A === 3);
}

grupo('4. C: ¿hoy toca pedir?');
{
  const perfil = { proveedores: [
    { prov: 'BREAKTHRU', dia_orden: 'Mon', ultima: '2026-12-07' },
    { prov: 'SOUTHERN', dia_orden: 'Mon', ultima: '2026-11-30', ciclo_puesto: 2 }
  ] };
  prueba('lunes y lo pide los lunes → toca', push.tocaPedir('BREAKTHRU', '2026-12-14', perfil, null));
  prueba('martes → no toca', !push.tocaPedir('BREAKTHRU', '2026-12-15', perfil, null));
  prueba('Southern cada 2 semanas: dos semanas después de la última → toca', push.tocaPedir('SOUTHERN', '2026-12-14', perfil, { order_cycle_weeks: 2 }));
  prueba('Southern cada 2 semanas: una semana después → no toca', !push.tocaPedir('SOUTHERN', '2026-12-07', perfil, { order_cycle_weeks: 2 }));
  prueba('sin perfil: el día antes de la entrega (entrega martes → lunes)', push.tocaPedir('LOOP', '2026-12-14', null, { delivery_day: 2 }));
  prueba('ya pidió hoy → no toca', !push.tocaPedir('BREAKTHRU', '2026-12-14', { proveedores: [{ prov: 'BREAKTHRU', dia_orden: 'Mon', ultima: '2026-12-14' }] }, null));
}

grupo('5. las horas de silencio');
{
  const sub = { quiet_start: '01:00', quiet_end: '07:30' };
  const ny = (hhmm) => Date.parse('2026-12-14T' + hhmm + ':00-05:00');
  prueba('8:00 AM suena', !push.enSilencio(sub, ny('08:00')));
  prueba('3:00 AM no suena', push.enSilencio(sub, ny('03:00')));
  prueba('9:00 PM suena', !push.enSilencio(sub, ny('21:00')));
  prueba('cruzando la medianoche (23:00–06:00): a las 23:30 no suena', push.enSilencio({ quiet_start: '23:00', quiet_end: '06:00' }, ny('23:30')));
}

grupo('6. quién puede encenderlos');
{
  const P = require(path.join(RAIZ, 'src/permisos.js'));
  const conPermisos = (lista) => ({ user_metadata: {}, app_metadata: {}, _perms: lista });
  const viejo = P.deUsuario;
  P.deUsuario = (u) => u._perms;
  prueba('everyone → cualquiera', push.puede(conPermisos([]), 'everyone'));
  prueba('orders → quien hace órdenes', push.puede(conPermisos(['ordenes']), 'orders') && !push.puede(conPermisos(['contar']), 'orders'));
  prueba('admins → sólo People and roles', push.puede(conPermisos(['personas']), 'admins') && !push.puede(conPermisos(['ordenes']), 'admins'));
  P.deUsuario = viejo;
}

grupo('7. sin llaves no se manda nada');
{
  prueba('listo() es falso sin VAPID', push.listo() === false);
  const r = await push.suscritos('L1', ['A'], Date.now());
  prueba('suscritos: ninguno y dice por qué', r.subs.length === 0 && /VAPID/.test(r.motivo), JSON.stringify(r));
  prueba('hayManana: falso, sin lanzar', (await pc.hayManana('L1')) === false);
  const m = await pc.manana({ id: 'L1', name: 'X' }, { prevision: 'ok', agotan: [] }, null);
  prueba('manana: cero teléfonos, sin lanzar', m.telefonos === 0, JSON.stringify(m));
  const mc = leer('lib/morning-cron.js');
  prueba('el correo de la mañana llama a los avisos dentro de un try (un fallo no lo para)', /try\s*{[^}]*pushCron\.manana\(/.test(mc));
  prueba('morning-cron carga push-cron tarde (sin ciclo de require)', /require\('\.\/push-cron'\)/.test(mc) && !/^const \w+ = require\('\.\/push-cron'\)/m.test(mc));
}

grupo('8. el service worker sólo recibe');
{
  const sw = leer('sw.js').replace(/\/\/.*$/gm, '');
  prueba('escucha push y notificationclick', /addEventListener\('push'/.test(sw) && /addEventListener\('notificationclick'/.test(sw));
  prueba('no tiene fetch (la actualización por BUILD sigue igual)', !/addEventListener\(\s*'fetch'/.test(sw));
  prueba('no guarda nada en caché', !/caches\./.test(sw));
}

grupo('9. el cron de la noche');
{
  const v = JSON.parse(leer('vercel.json'));
  const d = (v.crons || []).filter(c => /provider=push&cron=service/.test(c.path));
  prueba('programado por la noche (UTC 23 a 3 → 6 a 10 PM de Nueva York)', d.length === 5 &&
    d.map(c => Number(c.schedule.split(' ')[1])).join(',') === '23,0,1,2,3', JSON.stringify(d));
  prueba('cada entrada es una sola vez al día (el plan de Vercel no deja más)', d.every(c => /^0 \d+ \* \* \*$/.test(c.schedule)));
  const handler = require(path.join(RAIZ, 'api/integrations.js'));
  process.env.CRON_SECRET = 'secreto';
  const res = () => { const r = { code: 0, body: null }; r.status = (c) => { r.code = c; return r; }; r.json = (b) => { r.body = b; return r; }; r.setHeader = () => {}; r.end = () => r; return r; };
  const r1 = res();
  await handler({ method: 'GET', query: { provider: 'push', cron: 'service' }, headers: {} }, r1);
  prueba('sin CRON_SECRET → 401', r1.code === 401, r1.code + ' ' + JSON.stringify(r1.body));
  const r2 = res();
  await handler({ method: 'GET', query: { provider: 'push', cron: 'service' }, headers: { authorization: 'Bearer secreto' } }, r2);
  prueba('con CRON_SECRET y sin llaves → no hace nada y no falla', r2.code === 200 && r2.body && r2.body.omitido, r2.code + ' ' + JSON.stringify(r2.body));
  const r3 = res();
  await handler({ method: 'POST', query: { provider: 'push' }, headers: {}, body: { action: 'estado' } }, r3);
  prueba('la pantalla pide sesión (POST sin token → 401)', r3.code === 401, r3.code + ' ' + JSON.stringify(r3.body));
}

grupo('10. la pantalla');
{
  const html = leer('index.html');
  const n = html.indexOf('src/mobile-notif.js?v='), a = html.indexOf('src/mobile-alerts.js?v=');
  prueba('cargada, con versión, después de mobile-notif', a > 0 && n > 0 && n < a);
  const js = leer('src/mobile-alerts.js');
  prueba('registra la pantalla alerts', /id: 'alerts'/.test(js));
  prueba('registra /sw.js sólo al encender (no al cargar)', (js.match(/serviceWorker\.register\(/g) || []).length === 1 && /async function encender[\s\S]*serviceWorker\.register\(/.test(js));
  prueba('pide el permiso antes de cualquier otra espera', /async function encender\(\) {\s*if \(_ocupado\) return;[\s\S]{0,200}Notification\.requestPermission\(\)/.test(js));
  prueba('los de fábrica: A y C', /DE_FABRICA = \['A', 'C'\]/.test(js));
  const css = leer('styles/mobile-app.css');
  prueba('#alGo es el botón de cristal fijo, en todas las listas', (css.match(/#alGo/g) || []).length >= 7);
  prueba('el panel de Notifications lleva a Alerts', /mnfAl/.test(leer('src/mobile-notif.js')) && /BarStockMobileAlerts\.abrir\(\)/.test(leer('src/mobile-notif.js')));
  // leerAviso, en un navegador de mentira.
  const ctx = { window: {}, document: { readyState: 'complete', getElementById: () => null, addEventListener() {} }, navigator: { userAgent: '' },
    location: { origin: 'https://x.test', href: 'https://x.test/' }, URL, history: { replaceState() {} }, sessionStorage: { getItem: () => null, removeItem() {} },
    setTimeout, console };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(js, ctx);
  const A = ctx.BarStockMobileAlerts;
  const l = A.leerAviso('/?alert=order&loc=L1&vendor=BREAKTHRU');
  prueba('lee el ?alert= del aviso', l && l.tipo === 'order' && l.vendor === 'BREAKTHRU' && l.loc === 'L1', JSON.stringify(l));
  prueba('sin ?alert= no hace nada', A.leerAviso('/') === null);
}

// ── La prueba real (Axel, 2026-12-13: "necesito una notificación real") ──
{
  const src = fs.readFileSync(path.join(RAIZ, 'lib/push.js'), 'utf8');
  const bloque = src.slice(src.indexOf("b.action === 'prueba'"), src.indexOf("b.action === 'quien'"));
  prueba('prueba: A o B con los números del correo (datosDe)', /datosDe\(/.test(bloque) && /avisoA\(ag\[0\]/.test(bloque) && /avisoB\(ag, hoy, loc\)/.test(bloque));
  prueba('prueba: sólo a ESTE teléfono (su endpoint y su usuario)', /endpoint=eq\.' \+ encodeURIComponent\(ep\) \+ '&user_id=eq\.'/.test(bloque) && !/suscritos\(/.test(bloque));
  prueba('prueba: se apunta como T, no como A o B', /kind: 'T'/.test(bloque) && !/kind: tipo/.test(bloque));
  prueba('prueba: sólo una locación de ese teléfono', /suyas\.indexOf\(/.test(bloque));
  const ui = fs.readFileSync(path.join(RAIZ, 'src/mobile-alerts.js'), 'utf8');
  prueba('pantalla: elige A product / Summary / Simple y lo manda', /\['A', 'A product'\]/.test(ui) && /kind: _prueba/.test(ui));
}

console.log('\n' + ok + ' ok, ' + mal + ' mal');
process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
