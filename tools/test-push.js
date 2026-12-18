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
  // La redacción que eligió Axel el 2026-12-13 (lámina "Clearer alerts").
  const a = push.avisoA({ producto: 'Browne Family Vineyards Pinot Noir Heritage Willamette 2015', agota: '2026-12-15', queda: 1.8, llega: 0 }, hoy, loc, false);
  prueba('A: título "Browne Pinot Noir: 1.8 left"', a.title === 'Browne Pinot Noir: 1.8 left', a.title);
  prueba('A: cuándo, nada en camino y qué hacer', a.body === 'Runs out tomorrow. Nothing on the way. Add it to today’s order.', a.body);
  prueba('A: con algo en camino lo dice', /2 on the way, not enough\./.test(push.avisoA({ producto: 'X', agota: '2026-12-17', queda: 1, llega: 2 }, hoy, loc, false).body));
  prueba('A: con una sola locación no la nombra', a.body.indexOf('The Crown Tavern') < 0);
  prueba('A: con varias, la nombra', push.avisoA({ producto: 'X', agota: hoy, queda: 1 }, hoy, loc, true).body.indexOf('The Crown Tavern · ') === 0);
  prueba('A: el toque abre Running out en ese producto (nombre completo)', /alert=runout/.test(a.url) && /item=Browne%20Family%20Vineyards/.test(a.url), a.url);
  prueba('A: sin nada, "none left"', push.avisoA({ producto: 'X', agota: hoy, queda: 0 }, hoy, loc, false).title === 'X: none left');
  const b = push.avisoB([{ producto: 'Browne Family Vineyards Pinot Noir Heritage Willamette 2015', agota: '2026-12-15' }, { producto: 'J Lohr Riesling', agota: '2026-12-16' }], hoy, loc, false);
  prueba('B: título "Morning Stock Check"', b.title === 'Morning Stock Check', b.title);
  prueba('B: cuántos, los nombres cortos y Tap to review', b.body === '2 run out this week: Browne Pinot Noir tomorrow and J Lohr Riesling Wed. Tap to review.', b.body);
  prueba('B: con varias locaciones, la nombra', push.avisoB([{ producto: 'X', agota: hoy }], hoy, loc, true).title === 'Morning Stock Check · The Crown Tavern');
  prueba('B: sin nada que se acabe, no hay aviso', push.avisoB([], hoy, loc) === null);
  const c = push.avisoC('BREAKTHRU', '2026-12-15T21:00:00Z', ['J Lohr Riesling', 'Luccio Moscato'], loc, false);
  prueba('C: "Breakthru order day · 2 needed"', c.title === 'Breakthru order day · 2 needed', c.title);
  prueba('C: "Add … Tap to open the order."', c.body === 'Add J Lohr Riesling and Luccio Moscato. Tap to open the order.', c.body);
  prueba('C: el toque abre Orders de ese proveedor', /alert=order/.test(c.url) && /vendor=BREAKTHRU/.test(c.url));
  prueba('C: sin productos que se acaben, no hay aviso', push.avisoC('LOOP', null, [], loc, false) === null);
  const d = push.avisoD('Casa Noble Crystal Organic Tequila Blanco', '1.4 sold today by 8:40 PM. A Saturday usually sells 0.5.', 0.6, loc, false);
  prueba('D: título con el nombre corto y lo que queda', d.title === 'Casa Noble Crystal: 0.6 left', d.title);
  prueba('D: cuántas veces lo de siempre y que no llega al cierre, sin "86"',
    d.body === 'Selling 2.8× its usual tonight, so it may not last to close.' && d.urgente === true && !/86/.test(d.body), d.body);
  prueba('D: sin lo de siempre, lo vendido', /^1\.4 sold tonight, more than a usual Saturday/.test(push.avisoD('X', '1.4 sold today by 8:40 PM. A Saturday usually sells 0.', 1, loc, false).body));
  prueba('nombre corto: tope de 22 y sin palabra suelta al final', push.nombreCorto('Belle Glos Clark & Telephone Vineyard Pinot Noir 2023') === 'Belle Glos Clark' && push.nombreCorto('Macallan 12yr Single Malt Scotch') === 'Macallan 12yr Scotch' && push.nombreCorto('Tito') === 'Tito');
  prueba('nombre corto: nunca vacío', push.nombreCorto('Vineyards 2020') === 'Vineyards 2020');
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
  prueba('prueba: A o B con los números del correo (datosDe)', /datosDe\(/.test(bloque) && /avisoA\(ag\[0\]/.test(bloque) && /avisoB\(ag, hoy, loc, varias\)/.test(bloque));
  prueba('prueba: C con el próximo día de pedido y D con lo de hoy', /proximoC\(/.test(bloque) && /pruebaD\(/.test(bloque) && /This test shows how the alert looks/.test(bloque));
  prueba('prueba: sólo a ESTE teléfono (su endpoint y su usuario)', /endpoint=eq\.' \+ encodeURIComponent\(ep\) \+ '&user_id=eq\.'/.test(bloque) && !/suscritos\(/.test(bloque));
  prueba('prueba: se apunta como T, no como A o B', /kind: 'T'/.test(bloque) && !/kind: tipo/.test(bloque));
  prueba('prueba: sólo una locación de ese teléfono', /suyas\.indexOf\(/.test(bloque));
  const ui = fs.readFileSync(path.join(RAIZ, 'src/mobile-alerts.js'), 'utf8');
  prueba('pantalla: elige A product / Summary / Order day / Selling fast / Simple y lo manda', /\['C', 'Order day'\]/.test(ui) && /\['D', 'Selling fast'\]/.test(ui) && /kind: _prueba/.test(ui));
}

// ── El registro de cada corrida (Axel, 2026-12-13: "Sí, agrégalo") ──
{
  const pc = require(path.join(RAIZ, 'lib/push-cron.js'));
  prueba('notaManana: mandó', pc.notaManana({ ok: true, telefonos: 1, enviados: 2, fallos: 0, sabe: true }) === '2 alerts sent');
  prueba('notaManana: sin teléfonos', pc.notaManana({ ok: true, telefonos: 0, enviados: 0 }) === 'No phone wants these alerts');
  prueba('notaManana: error', /^Error/.test(pc.notaManana({ ok: false, error: 'x' })));
  prueba('notaNoche: nada que avisar', pc.notaNoche({ ok: true, enviados: 0, candidatos: [] }) === 'Toast synced; nothing selling fast enough to run out');
  prueba('notaNoche: mandó una', pc.notaNoche({ ok: true, enviados: 1 }) === '1 alert sent');
  const src = fs.readFileSync(path.join(RAIZ, 'lib/push-cron.js'), 'utf8');
  prueba('la mañana y la noche se apuntan (push_run)', /run: 'morning'/.test(src) && /run: 'service'/.test(src) && /push\.registrar\(/.test(src));
  const ps = fs.readFileSync(path.join(RAIZ, 'lib/push.js'), 'utf8');
  prueba('registrar escribe en app_logs y no rompe si falla', /event_name: ?'push_run'/.test(ps) && /catch \(e\) \{ console\.warn\('\[push\] registrar'/.test(ps));
  prueba("'estado' devuelve las corridas", /corridas: await corridas\(/.test(ps));
  const ui = fs.readFileSync(path.join(RAIZ, 'src/mobile-alerts.js'), 'utf8');
  prueba('pantalla: AUTOMATIC CHECKS con la hora de Nueva York', /AUTOMATIC CHECKS/.test(ui) && /America\/New_York/.test(ui));
}

// ── Selling fast en lista y sin "N more" (Axel, 2026-12-14) ──
{
  const push = require(path.join(RAIZ, 'lib/push.js'));
  const loc = { id: 'L1', name: 'The Crown' };
  const mk = (n) => Array.from({ length: n }, (_, i) => ({ producto: 'Product number ' + (i + 1), queda: 0.5 + i, porque: (2 + i) + ' sold today by 7:40 PM. A Sunday usually sells 1.' }));
  prueba('D: hasta 3 no hay resumen (van sueltos)', push.avisosResumenD(mk(3), loc, false, 'x').length === 0);
  const r4 = push.avisosResumenD(mk(4), loc, false, 'x');
  prueba('D: 4 van en un aviso, un producto por línea', r4.length === 1 && r4[0].aviso.body.split('\n').length === 4 && r4[0].aviso.title === '4 selling fast tonight', JSON.stringify(r4[0] && r4[0].aviso));
  const r8 = push.avisosResumenD(mk(8), loc, false, 'x');
  prueba('D: 8 van en dos de 4', r8.length === 2 && r8.every(r => r.aviso.body.split('\n').length === 4) && /\(2\/2\)/.test(r8[1].aviso.title));
  const r13 = push.avisosResumenD(mk(13), loc, false, 'x');
  prueba('D: 13 siguen siendo dos y nombran los 13', r13.length === 2 && r13.reduce((a, r) => a + r.productos.length, 0) === 13);
  prueba('D: la línea dice nombre, lo que queda y cuántas veces', push.lineaD(mk(1)[0]) === 'Product number 1: 0.5 left, 2× usual', push.lineaD(mk(1)[0]));
  prueba('D: ningún resumen dice "more" ni "tap"', r13.every(r => !/more|tap/i.test(r.aviso.title + ' ' + r.aviso.body)));
  prueba('D: el resumen abre Running out', /alert=runout/.test(r4[0].aviso.url));
  const ag = Array.from({ length: 9 }, (_, i) => ({ producto: 'Item ' + i, agota: '2026-12-16' }));
  const b = push.avisoB(ag, '2026-12-14', loc, false);
  prueba('B: nombra todos, sin "and N more"', !/ more/.test(b.body) && ag.every(x => b.body.indexOf(x.producto) >= 0), b.body);
  const c = push.avisoC('BREAKTHRU', null, ['A one', 'B two', 'C three', 'D four', 'E five'], loc, false);
  prueba('C: nombra todos, sin "and N more"', !/ more/.test(c.body) && /E five/.test(c.body), c.body);
  const m = push.avisoMasA(ag.slice(0, 5), '2026-12-14', loc, false);
  prueba('A: lo que no cupo, sin "N more"', !/more/.test(m.title + m.body), m.title);
  const src = fs.readFileSync(path.join(RAIZ, 'lib/push-cron.js'), 'utf8');
  prueba('la noche usa el resumen con más de 3 y apunta cada producto', /nuevos\.length > push\.MAX_D/.test(src) && /x\.cs\.map\(apunte\)/.test(src));
  const ui = fs.readFileSync(path.join(RAIZ, 'src/mobile-alerts.js'), 'utf8');
  prueba('pantalla: prueba de la lista', /\['L', 'Selling fast list'\]/.test(ui));
}

// ── Selling fast también antes de la entrega (Axel, 2026-12-17: el
// Jameson de Crown a 0.7, muy por encima un jueves, se acababa el viernes
// y la entrega era el martes; no avisó porque esa noche llegaba al cierre).
{
  const pc = require(path.join(RAIZ, 'lib/push-cron.js'));
  const push = require(path.join(RAIZ, 'lib/push.js'));
  const loc = { id: 'L1', name: 'The Crown' };
  const AHORA = Date.parse('2026-12-18T01:39:00Z');          // jueves 8:39 PM en Nueva York
  const MARTES = Date.parse('2026-12-22T21:00:00Z');         // la entrega de BREAKTHRU
  const dem = { porDia: [1, 1, 1, 1, 1, 1, 1], cv: 1 };
  const fila = (producto, live, finEn) => ({ producto, live, dem, hoyVendido: 3, hoyFrac: 0.8, _fin: finEn });
  // Un run-out de mentira: todo va muy por encima ('hoy'); el resto de la
  // noche son 0.5 botellas; antesDe dice cuándo se acaba (_fin).
  const ctx = {
    state: { master: [{ item: 'Jameson Irish Whiskey', vendor: 'Breakthru', suggested: 2 }, { item: 'Tito\u2019s Vodka', vendor: 'Breakthru', suggested: 4 },
      { item: 'Casamigos Tequila Blanco', vendor: 'Breakthru', suggested: 3 }, { item: 'Sin horario', vendor: 'NADIE', suggested: 1 }, { item: 'Sin par', vendor: 'Breakthru', suggested: 0 }] },
    BarStockRunOut: {
      porQue: (f) => ({ tipo: 'hoy', texto: '3 sold today by 8:39 PM. A Thursday usually sells 1.25.' }),
      ritmoHoy: () => ({ resto: 0.5 }),
      antesDe: (f, hasta) => ({ fin: f._fin ? { en: f._fin, dia: push.fechaNY(f._fin) } : null, falta: 1 })
    },
    BarStockVendorDelivery: { siguienteEntrega: (h, t) => (h && h.vendor === 'BREAKTHRU' ? new Date(MARTES).toISOString() : null) }
  };
  const horarios = new Map([['BREAKTHRU', { vendor: 'BREAKTHRU' }]]);
  const ro = { hoy: '2026-12-17', filas: [
    fila('Jameson Irish Whiskey', 0.7, Date.parse('2026-12-18T22:00:00Z')),     // se acaba el viernes, antes del martes
    fila('Tito\u2019s Vodka', 6, null),                                          // aguanta hasta la entrega
    fila('Casamigos Tequila Blanco', 0.4, Date.parse('2026-12-18T05:00:00Z')),   // no llega al cierre
    Object.assign(fila('Sin horario', 0.8, null), { agota: '2026-12-19' }),
    fila('Sin par', 0.1, Date.parse('2026-12-18T05:00:00Z'))
  ] };
  const r = pc.revisarD(ctx, ro, horarios, AHORA);
  const de = (p) => r.cand.find(c => c.producto === p);
  prueba('D: no llega al cierre → avisa como antes (noche)', de('Casamigos Tequila Blanco') && de('Casamigos Tequila Blanco').motivo === 'noche');
  prueba('D: llega al cierre pero no a la entrega → avisa (el Jameson)', de('Jameson Irish Whiskey') && de('Jameson Irish Whiskey').motivo === 'entrega' && de('Jameson Irish Whiskey').llega === '2026-12-22', JSON.stringify(r.cand));
  prueba('D: aguanta hasta la entrega → no avisa, va al registro', !de('Tito\u2019s Vodka') && r.bien.some(b => b.producto === 'Tito\u2019s Vodka'));
  prueba('D: sin horario ni nada en camino, se acaba esta semana → avisa', de('Sin horario') && de('Sin horario').motivo === 'semana');
  prueba('D: sin par no avisa', !de('Sin par'));
  prueba('D: sin horarios (la llamada de antes) sólo cuenta la noche', pc.candidatosD(ctx, ro).map(c => c.producto).join() === 'Casamigos Tequila Blanco');
  const a = push.avisoD('Jameson Irish Whiskey', de('Jameson Irish Whiskey').porque, 0.7, loc, false, de('Jameson Irish Whiskey'), '2026-12-17');
  prueba('D: el aviso dice la entrega', a.body === "Selling 2.4× its usual tonight, so it may run out before Tuesday's delivery.", a.body);
  const n = push.avisoD('Casamigos Tequila Blanco', de('Casamigos Tequila Blanco').porque, 0.4, loc, false, de('Casamigos Tequila Blanco'), '2026-12-17');
  prueba('D: el de la noche dice lo de siempre', /so it may not last to close\.$/.test(n.body), n.body);
  prueba('D: la línea del resumen dice la entrega', push.lineaD(de('Jameson Irish Whiskey'), '2026-12-17') === 'Jameson Irish Whiskey: 0.7 left, 2.4× usual, out before Tue delivery', push.lineaD(de('Jameson Irish Whiskey'), '2026-12-17'));
  const n1 = pc.notaNoche({ ok: true, enviados: 0, candidatos: [], bien: [r.bien[0]] });
  prueba('registro: dice cuál iba rápido y por qué no avisó', /selling 2\.4× usual, but 6 left lasts to its next delivery/.test(n1), n1);
  const n2 = pc.notaNoche({ ok: true, enviados: 0, candidatos: [], bien: [r.bien[0], { producto: 'Meiomi Pinot Noir', queda: 4.7, llega: '2026-12-22' }] });
  prueba('registro: varios, con sus nombres', /^2 selling fast, all last to their next delivery: /.test(n2) && /Meiomi/.test(n2), n2);
  const src = fs.readFileSync(path.join(RAIZ, 'lib/push-cron.js'), 'utf8');
  prueba('la noche lee los horarios y apunta los que no avisaron', /revisarD\(ctx, ro, await horariosDe\(loc\), t\)/.test(src) && /sinAviso:/.test(src));
  prueba('la regla no mira de qué locación es (vale para todas)', !/Crown|cb2ff3a7/.test(src.slice(src.indexOf('function revisarD'), src.indexOf('function candidatosD'))));
}

console.log('\n' + ok + ' ok, ' + mal + ' mal');
process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
