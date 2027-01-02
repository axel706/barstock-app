// ── Los avisos al teléfono que salen solos ───────────────────────────
//
// Las cuatro opciones que eligió Axel el 2026-12-13 (lib/push.js):
//
//   · A, B y C salen a las 8 AM, con el correo de la mañana
//     (lib/morning-cron.js llama a `manana` con los MISMOS números que
//     acaba de calcular para el correo: no hay una segunda cuenta).
//   · D sale de noche: `cronServicio`, que Vercel llama una vez por hora
//     durante el servicio (vercel.json, 6 a 11 PM de Nueva York). Antes de
//     mirar, carga las ventas de HOY de Toast (la acción sync de siempre,
//     la misma del botón Sync de la app), porque la carga diaria sólo trae
//     el día anterior.
//
// Sólo se calcula y se carga lo de las locaciones que tienen algún
// teléfono que quiere ese aviso. Sin teléfonos, nada: ni lecturas, ni la
// carga de Toast de la noche.
//
// Lo que escribe: push_sent (lo avisado) y push_subscriptions (el último
// envío bueno; borra un teléfono que el servicio da por muerto). D,
// además, la carga de Toast de hoy en toast_sales y toast_sales_days, que
// es lo mismo que hace el botón Sync: la carga de la madrugada lo vuelve a
// cargar entero al día siguiente porque queda sin cerrar.

const push = require('./push');
const { pedir, recortar, valor, cronAutorizado } = require('./integracion');
const widgetCron = require('./widget-cron');

// Las filas de `agotan` en el orden del correo: antes lo que antes se
// acaba; el mismo día, lo que más hay que pedir.
const ordenar = (xs) => xs.slice().sort((x, y) => (x.agota < y.agota ? -1 : x.agota > y.agota ? 1 : (y.pedir || 0) - (x.pedir || 0)));

// ¿Algún teléfono quiere A, B o C de esta locación? Lo pregunta el
// correo antes de calcular, para no calcular de más. Nunca lanza.
async function hayManana(locId, ahora) {
  try { return (await push.suscritos(locId, ['A', 'B', 'C'], ahora)).subs.length > 0; }
  catch (e) { return false; }
}

// ── C: lo que se acaba antes de la orden siguiente, por proveedor ────
//
// Para cada proveedor al que hoy toca pedir (push.tocaPedir, con lo que la
// app aprendió de ese restaurante): las filas de cuándo se acaba de la app
// (BarStockRunOut.ahora, ya calculada para el correo), de productos de ese
// proveedor con par, que se acaban ANTES de que llegue la orden siguiente a
// la de hoy. Esa es la orden que hay que hacer hoy para que no falten.
async function deC(loc, ctx, hoy, ahora) {
  if (!ctx || !ctx.BarStockRunOut || !ctx.BarStockVendorDelivery) return [];
  const s = push.sb();
  const [rp, rv, ra] = await Promise.all([
    s.leer('restaurant_profiles?location_id=eq.' + loc.id + '&select=profile'),
    s.leer('vendor_defaults?location_id=eq.' + loc.id + '&select=*'),
    s.leer('location_settings?location_id=eq.' + loc.id + '&select=orders_enabled')
  ]);
  // La locación que no pide desde la app (src/orders-switch.js, migración
  // 075) no recibe el aviso de día de orden. Sin la columna o sin poder
  // leerla, como siempre.
  if (ra && ra.ok && Array.isArray(ra.cuerpo) && ra.cuerpo[0] && ra.cuerpo[0].orders_enabled === false) return [];
  const perfil = rp.ok && Array.isArray(rp.cuerpo) && rp.cuerpo[0] ? rp.cuerpo[0].profile : null;
  const horarios = new Map(((rv.ok && Array.isArray(rv.cuerpo)) ? rv.cuerpo : []).map(h => [String(h.vendor || '').toUpperCase(), h]));
  const ro = await ctx.BarStockRunOut.ahora();
  if (!ro || ro.estado !== 'listo' || !ro.suficiente) return [];
  const master = new Map(((ctx.state && ctx.state.master) || []).filter(r => r && r.item).map(r => [r.item, r]));
  const VD = ctx.BarStockVendorDelivery;
  const nombres = new Set([...horarios.keys()].concat(((perfil && perfil.proveedores) || []).map(p => String(p.prov || '').toUpperCase())));
  const out = [];
  for (const v of nombres) {
    if (!v || v === 'UNKNOWN' || v === 'TRANSFER') continue;
    const h = horarios.get(v) || null;
    if (!push.tocaPedir(v, hoy, perfil, h)) continue;
    const llega = h ? VD.siguienteEntrega(h, ahora) : null;
    const sigue = llega && VD.entregaTrasCiclo ? VD.entregaTrasCiclo(h, llega) : null;
    const ciclo = VD.ciclo ? VD.ciclo(h || {}) : 1;
    const limite = sigue ? push.fechaNY(sigue) : push.sumarDias(hoy, 7 * ciclo);
    const productos = (ro.filas || []).filter(f => {
      const m = f && master.get(f.producto);
      return m && String(m.vendor || '').toUpperCase() === v && (Number(m.suggested) || 0) > 0 && f.agota && f.agota < limite;
    }).sort((a, b) => (a.agota < b.agota ? -1 : a.agota > b.agota ? 1 : 0)).map(f => f.producto);
    out.push({ vendor: v, llega, productos });
  }
  return out;
}

// ── Lo que empezó a subir, los lunes (Trends) ────────────────────────
//
// Axel, 2026-12-25: un renglón en el resumen de la mañana, no un aviso
// nuevo, y sólo cuando algo EMPIEZA a subir con la semana que acaba de
// cerrar. La regla es la de la app (src/tendencias.js, cargado en el
// mismo contexto). Sin la migración 064, o sin nada nuevo, ''.
async function subeHoy(ctx, hoy, ahora) {
  const T = ctx && ctx.BarStockTendencias;
  if (!T || new Date(hoy + 'T12:00:00Z').getUTCDay() !== 1) return '';
  const c = await T.cargar({ ahora });
  // Con la semana de antes (el domingo sin cargar todavía) ya se avisó.
  if (!c || c.hasta !== hoy) return '';
  const us = c.subiendo.filter(u => u.nueva);
  return us.length ? T.fraseAviso(us, push.nombreCorto) : '';
}

// ── A, B y C, a las 8 AM ─────────────────────────────────────────────
//
// `d`: lo que calculó el correo (morning-report.datos: agotan, hoy,
// prevision). `ctx`: el contexto de esos números, para C. Devuelve un
// resumen para los registros de Vercel. Un teléfono que falla no para a
// los demás.
async function mananaSola(loc, d, ctx, ahora) {
  const t = ahora == null ? Date.now() : ahora;
  const { subs, motivo } = await push.suscritos(loc.id, ['A', 'B', 'C'], t);
  if (!subs.length) return { telefonos: 0, motivo };
  const hoy = (d && d.hoy) || push.fechaNY(t);
  // Sin previsión (se está contando, no hay historia) no se avisa nada:
  // una lista vacía no es "nada se acaba".
  const sabe = d && d.prevision === 'ok';
  const ag = sabe ? ordenar(d.agotan || []) : [];
  let cs = [];
  if (sabe && subs.some(x => (x.kinds || []).indexOf('C') >= 0)) {
    try { cs = await deC(loc, ctx, hoy, t); }
    catch (e) { console.warn('[push] C', (e && e.message) || e); }
  }
  let sube = '';
  if (subs.some(x => (x.kinds || []).indexOf('B') >= 0)) {
    try { sube = await subeHoy(ctx, hoy, t); }
    catch (e) { console.warn('[push] trends', (e && e.message) || e); }
  }
  const s = push.sb();
  let enviados = 0, fallos = 0;
  for (const sub of subs) {
    const k = sub.kinds || [];
    const varias = (sub.locations || []).length > 1;
    const cola = [];
    if (k.indexOf('A') >= 0 && ag.length) {
      const prev = await push.ultimos(sub.endpoint, 'A');
      const nuevos = ag.filter(x => push.repetirA(prev.get(loc.id + '|' + x.producto), x.agota, hoy));
      for (const x of nuevos.slice(0, push.MAX_A)) {
        cola.push({ aviso: push.avisoA(x, hoy, loc, varias), envio: { loc: loc.id, kind: 'A', key: loc.id + '|' + x.producto, info: { agota: x.agota } } });
      }
      // Más de 3: el resto en uno solo, salvo que B ya los mande todos.
      const resto = nuevos.slice(push.MAX_A);
      if (resto.length) {
        const apunte = resto.map(x => ({ loc: loc.id, kind: 'A', key: loc.id + '|' + x.producto, info: { agota: x.agota } }));
        const mas = k.indexOf('B') >= 0 ? null : push.avisoMasA(resto, hoy, loc, varias);
        cola.push({ aviso: mas, envio: apunte });
      }
    }
    if (k.indexOf('B') >= 0 && (ag.length || sube)) {
      const prev = await push.ultimos(sub.endpoint, 'B');
      const key = loc.id + '|' + hoy;
      if (!prev.has(key)) cola.push({ aviso: push.avisoB(ag, hoy, loc, varias, sube, !!sabe), envio: { loc: loc.id, kind: 'B', key } });
    }
    if (k.indexOf('C') >= 0 && cs.length) {
      const prev = await push.ultimos(sub.endpoint, 'C');
      for (const c of cs) {
        const key = loc.id + '|' + c.vendor + '|' + hoy;
        if (prev.has(key)) continue;
        const aviso = push.avisoC(c.vendor, c.llega, c.productos, loc, varias);
        if (aviso) cola.push({ aviso, envio: { loc: loc.id, kind: 'C', key } });
      }
    }
    for (const x of cola) {
      // Con B encendido, lo que no cupo en A sólo se apunta: el aviso ya
      // lo lleva el resumen.
      if (!x.aviso) { await push.apuntar(s, sub, { ok: true }, x.envio); continue; }
      const r = await push.enviar(sub, x.aviso);
      await push.apuntar(s, sub, r, r.ok ? x.envio : null);
      if (r.ok) enviados++; else fallos++;
      if (r.muerto) break;
    }
  }
  return { telefonos: subs.length, enviados, fallos, agotan: ag.length, pedidos: cs.filter(c => c.productos.length).map(c => c.vendor), sabe };
}

// Lo que dice la pantalla de una corrida que no mandó nada.
function notaManana(r) {
  if (r.error) return 'Error: ' + String(r.error).slice(0, 120);
  if (r.enviados) return r.enviados + (r.enviados === 1 ? ' alert sent' : ' alerts sent') + (r.fallos ? ', ' + r.fallos + ' failed' : '');
  if (r.fallos) return r.fallos + (r.fallos === 1 ? ' alert failed' : ' alerts failed');
  if (!r.telefonos) return 'No phone wants these alerts' + (r.motivo ? ' (' + r.motivo + ')' : '');
  if (!r.sabe) return 'No forecast yet, so nothing was checked';
  if (!r.agotan && !(r.pedidos || []).length) return 'Nothing runs out and no order due today';
  return 'Already sent, nothing new';
}

// A, B y C con su fila en el registro (lib/push.js registrar). Lo que
// manda es exactamente lo de antes.
async function manana(loc, d, ctx, ahora) {
  let r;
  try { r = await mananaSola(loc, d, ctx, ahora); }
  catch (e) { await push.registrar(loc, { run: 'morning', nota: notaManana({ error: (e && e.message) || e }) }); throw e; }
  await push.registrar(loc, { run: 'morning', telefonos: r.telefonos, enviados: r.enviados || 0, fallos: r.fallos || 0,
    agotan: r.agotan || 0, pedidos: r.pedidos || [], nota: notaManana(r) });
  return r;
}

// ── D, durante el servicio ───────────────────────────────────────────
//
// Un producto avisa si (1) esta noche ya va muy por encima de lo de
// siempre: la misma regla que la frase "X sold today by H. A Saturday
// usually sells Y." de Running out (run-out.porQue, tipo 'hoy'), y (2) lo
// que queda no llega a lo que se suele vender el resto de la noche (el
// ritmo de hoy, run-out.ritmoHoy) O no llega a la siguiente entrega de su
// proveedor. Sólo productos con par, como el resto. Una vez por producto
// y noche.
//
// Lo de la entrega es de Axel, 2026-12-17: el Jameson de Crown iba muy
// por encima un jueves con 0.7, se acababa el viernes y la entrega era
// el martes, y no avisó porque esa noche sí llegaba al cierre ("ese
// Jameson yo creo que sí debió haber sido una alerta que me llegara").
// La regla es la misma para todas las locaciones y todos los teléfonos.
//
// La siguiente entrega: la de su proveedor en Settings › Delivery
// (vendor_defaults, `horarios`). Sin horario, lo primero que ya viene en
// camino. Sin ninguna de las dos no se sabe cuándo llega nada, y entonces
// cuenta si se acaba en los próximos 7 días (lo que mira el aviso A). La
// cuenta de si llega es la de "se acaba antes de que llegue esta orden"
// (run-out.antesDe, la de sugerencia.antes): el LIVE con su margen, el
// ritmo de hoy, el colchón y lo que ya viene.
//
// horarios: Map PROVEEDOR (mayúsculas) → fila de vendor_defaults.
// ahora: ms. Sin ellos, sólo cuenta la noche (como antes).
function proximaEntrega(ctx, f, m, horarios, t) {
  const VD = ctx.BarStockVendorDelivery;
  const h = horarios && horarios.get ? horarios.get(String((m && m.vendor) || '').trim().toUpperCase()) : null;
  const a = h && VD && VD.siguienteEntrega ? VD.siguienteEntrega(h, t) : null;
  if (a) return Date.parse(a);
  const v = (f.viene || []).map(x => Date.parse(x && x.cuando)).filter(x => x > t).sort((x, y) => x - y)[0];
  return v || null;
}

// → { cand: [{ producto, porque, queda, motivo: 'noche' | 'entrega' |
//     'semana', llega (YYYY-MM-DD de la entrega), agota }],
//     bien: [{ producto, porque, queda, llega }] }: bien son los que van
// muy por encima pero llegan a su entrega, para el registro.
function revisarD(ctx, ro, horarios, ahora) {
  const R = ctx.BarStockRunOut;
  const master = new Map(((ctx.state && ctx.state.master) || []).filter(r => r && r.item).map(r => [r.item, r]));
  const t = ahora == null ? Date.now() : ahora;
  const cand = [], bien = [];
  for (const f of (ro.filas || [])) {
    const m = f && master.get(f.producto);
    if (!m || !((Number(m.suggested) || 0) > 0) || !f.dem || !f.dem.porDia) continue;
    const pq = R.porQue(f);
    if (!pq || pq.tipo !== 'hoy') continue;
    const resto = R.ritmoHoy(f.dem.porDia, ro.hoy, f.hoyVendido, f.hoyFrac, f.dem.cv).resto;
    const queda = Math.max(0, Number(f.live) || 0);
    const base = { producto: f.producto, porque: pq.texto, queda };
    if (queda < resto) { cand.push(Object.assign({ motivo: 'noche' }, base)); continue; }
    if (horarios === undefined) continue;
    const sig = proximaEntrega(ctx, f, m, horarios, t);
    if (sig) {
      const llega = push.fechaNY(sig);
      const x = R.antesDe ? R.antesDe(f, sig) : null;
      if (x && x.fin && x.fin.en < sig) cand.push(Object.assign({ motivo: 'entrega', llega, agota: x.fin.dia || f.agota || null }, base));
      else bien.push(Object.assign({ llega }, base));
      continue;
    }
    if (f.agota && f.agota <= push.sumarDias(ro.hoy, 6)) cand.push(Object.assign({ motivo: 'semana', agota: f.agota }, base));
    else bien.push(Object.assign({ llega: null }, base));
  }
  return { cand, bien };
}
function candidatosD(ctx, ro, horarios, ahora) { return revisarD(ctx, ro, horarios, ahora).cand; }

// Los horarios de entrega de la locación (Settings › Delivery). Si no se
// pueden leer, un Map vacío: D sigue con lo que ya viene en camino.
async function horariosDe(loc) {
  try {
    const r = await push.sb().leer('vendor_defaults?location_id=eq.' + loc.id + '&select=*');
    return new Map(((r.ok && Array.isArray(r.cuerpo)) ? r.cuerpo : []).map(h => [String(h.vendor || '').trim().toUpperCase(), h]));
  } catch (e) { return new Map(); }
}

// La nota de cada noche, la que enseña AUTOMATIC CHECKS. Cuando algo va
// muy por encima y no avisó, dice cuál y por qué (Axel, 2026-12-17: la app
// enseñaba productos vendiéndose rápido y el registro sólo decía "nothing
// selling fast enough to run out").
function notaNoche(x) {
  if (x.ok === false) return 'Error' + (x.paso ? ' (' + x.paso + ')' : '') + ': ' + String(x.error || (x.resultado && x.resultado.error) || x.crudo || 'failed').slice(0, 120);
  if (x.enviados) return x.enviados + (x.enviados === 1 ? ' alert sent' : ' alerts sent') + (x.fallos ? ', ' + x.fallos + ' failed' : '');
  if (x.fallos) return x.fallos + (x.fallos === 1 ? ' alert failed' : ' alerts failed');
  if (x.omitido) return 'No forecast tonight (' + x.omitido + ')';
  if ((x.candidatos || []).length) return 'Already sent tonight, nothing new';
  const bien = x.bien || [];
  if (bien.length === 1) {
    const b = bien[0], v = push.vecesDe(b.porque);
    return push.nombreCorto(b.producto) + (v && v.veces ? ' selling ' + (v.veces >= 10 ? String(Math.round(v.veces)) : (Math.round(v.veces * 10) / 10).toFixed(1).replace(/\.0$/, '')) + '× usual' : ' selling fast') +
      ', but ' + push.quedaCorto(b.queda) + (b.llega ? ' lasts to its next delivery' : ' lasts all week');
  }
  if (bien.length > 1) {
    const nombres = bien.map(b => push.nombreCorto(b.producto)).join(', ');
    return (bien.length + ' selling fast, all last to their next delivery: ' + nombres).slice(0, 160);
  }
  return 'Toast synced; nothing selling fast enough to run out';
}

async function cronServicio(req, res, toastHandler, ahora) {
  const no = cronAutorizado(req, 'the evening alerts');
  if (no) return res.status(no.code).json({ ok: false, error: no.error });
  const t = ahora == null ? Date.now() : ahora;
  const sbUrl = valor('SUPABASE_URL').replace(/\/+$/, '');
  const llave = valor('SUPABASE_SERVICE_ROLE_KEY');
  // El widget del iPhone (Axel, 2026-12-14, lib/widget-cron.js) se pone
  // al día en esta misma vuelta, con el Sync de hoy, aunque la locación
  // no tenga teléfonos con los avisos (o no haya llaves VAPID).
  const W = await widgetCron.activas(sbUrl, llave);
  const vapid = push.listo();
  if (!vapid && !W.ids.size) return res.status(200).json({ ok: true, omitido: 'VAPID keys are not set, so no alerts.' });
  const rl = await pedir(sbUrl + '/rest/v1/locations?toast_restaurant_guid=not.is.null&select=*&order=name.asc',
    { headers: { apikey: llave, Authorization: 'Bearer ' + llave } }, 'Supabase');
  if (!rl.ok || !Array.isArray(rl.cuerpo)) { await push.registrar(null, { run: 'service', nota: 'Error (location): could not read the locations' }); return res.status(502).json({ ok: false, paso: 'location', status: rl.status, crudo: recortar(rl.cuerpo || rl.texto) }); }
  const locs = rl.cuerpo.filter(l => l && l.id && !l.archived_at && String(l.toast_restaurant_guid || '').trim());
  // El día de negocio, como lo cuenta la app (toast-usage.diaDeNegocio):
  // hasta las 4 AM sigue siendo la noche de antes.
  const dia = push.fechaNY(t - 4 * 3600e3);
  const { llamar } = require('./toast-cron');
  const { contexto } = require('./morning-cron');
  const locaciones = [];
  for (const loc of locs) {
    const { subs, motivo } = vapid ? await push.suscritos(loc.id, ['D'], t) : { subs: [], motivo: 'VAPID keys are not set' };
    const conWidget = W.ids.has(loc.id);
    if (!subs.length && !conWidget) { locaciones.push({ local: loc.name, telefonos: 0, motivo }); continue; }
    try {
      const r = await llamar(toastHandler, { action: 'sync', params: { businessDate: dia.replace(/-/g, ''), locationId: loc.id } });
      const b = r.body || {};
      if (!b.ok) { locaciones.push({ local: loc.name, ok: false, paso: 'toast', resultado: b }); continue; }
      const ctx = await contexto(loc, sbUrl, llave);
      const ro = await ctx.BarStockRunOut.ahora();
      // Lo del widget, con la lista del correo (morning-report.agotan) de
      // estas mismas filas. guardar() no lanza.
      let widget = null;
      if (conWidget) {
        const pv = widgetCron.deRo(ro);
        widget = await widgetCron.guardar(loc, ctx, Object.assign({ run: 'service', hoy: ro && ro.hoy,
          agotan: pv.prevision === 'ok' ? ctx.BarStockMorningReport.agotan(ro, ro.hoy) : [] }, pv), sbUrl, llave, t);
      }
      if (!subs.length) { locaciones.push({ local: loc.name, ok: true, telefonos: 0, motivo, widget }); continue; }
      if (!ro || ro.estado !== 'listo' || !ro.suficiente) { locaciones.push({ local: loc.name, ok: true, omitido: (ro && ro.estado) || 'no forecast', widget }); continue; }
      const { cand, bien } = revisarD(ctx, ro, await horariosDe(loc), t);
      const s = push.sb();
      let enviados = 0, fallos = 0;
      for (const sub of subs) {
        const prev = await push.ultimos(sub.endpoint, 'D');
        const varias = (sub.locations || []).length > 1;
        const nuevos = cand.filter(c => !prev.has(loc.id + '|' + c.producto + '|' + ro.hoy));
        const apunte = (c) => ({ loc: loc.id, kind: 'D', key: loc.id + '|' + c.producto + '|' + ro.hoy, info: { noche: ro.hoy } });
        // Hasta 3, uno por producto, como siempre. Más de 3, 1 o 2 avisos
        // que los dicen todos (Axel, 2026-12-14).
        const cola = nuevos.length > push.MAX_D
          ? push.avisosResumenD(nuevos, loc, varias, String(t), ro.hoy).map(r => ({ aviso: r.aviso, cs: nuevos.filter(c => r.productos.indexOf(c.producto) >= 0) }))
          : nuevos.map(c => ({ aviso: push.avisoD(c.producto, c.porque, c.queda, loc, varias, c, ro.hoy), cs: [c] }));
        for (const x of cola) {
          const e = await push.enviar(sub, x.aviso);
          await push.apuntar(s, sub, e, e.ok ? x.cs.map(apunte) : null);
          if (e.ok) enviados++; else fallos++;
          if (e.muerto) break;
        }
      }
      locaciones.push({ local: loc.name, ok: true, telefonos: subs.length, candidatos: cand.map(c => c.producto), bien, enviados, fallos, widget });
    } catch (e) {
      locaciones.push({ local: loc.name, ok: false, error: String((e && e.message) || e) });
    }
  }
  // Una fila por locación con teléfonos (o que falló): la noche queda a la
  // vista aunque no mande nada.
  for (const x of locaciones) {
    if (!x.telefonos && x.ok !== false) continue;
    const loc = locs.find(l => l.name === x.local) || { name: x.local };
    await push.registrar(loc, { run: 'service', dia, telefonos: x.telefonos || 0, enviados: x.enviados || 0, fallos: x.fallos || 0,
      candidatos: x.candidatos || [], sinAviso: (x.bien || []).map(b => b.producto), nota: notaNoche(x) });
  }
  const todo = locaciones.every(x => x.ok !== false);
  return res.status(todo ? 200 : 502).json({ ok: todo, dia, locaciones, widget: W.error || W.ids.size });
}

// ── Para la prueba de C y D (Alerts › TEST ALERT) ────────────────────
//
// C: el proveedor con el día de pedido más cercano, de hoy a 13 días (el
// primero con productos que se acaban, si hay varios ese día), con lo
// que habría que pedirle ese día. → { vendor, dia, llega, productos } o
// null. Con los números de hoy: es una prueba, no la previsión de ese día.
async function proximoC(loc, ctx, hoy, ahora) {
  for (let k = 0; k < 14; k++) {
    const dia = push.sumarDias(hoy, k);
    const cs = await deC(loc, ctx, dia, ahora + k * 864e5);
    if (!cs.length) continue;
    const c = cs.slice().sort((a, b) => b.productos.length - a.productos.length)[0];
    return Object.assign({ dia }, c);
  }
  return null;
}

// D: lo que hoy va más por encima de lo de siempre. Si algo cumple la
// regla de verdad, ése (real: true). Si no, el producto con par que más se
// acerca (lo vendido hoy entre lo de un día así; sin ventas hoy, el que
// más se vende un día así), para que se vea la forma. Sin previsión, null.
async function pruebaD(ctx, loc) {
  if (!ctx || !ctx.BarStockRunOut) return null;
  const ro = await ctx.BarStockRunOut.ahora();
  if (!ro || ro.estado !== 'listo' || !ro.suficiente) return null;
  const cand = candidatosD(ctx, ro, loc ? await horariosDe(loc) : undefined, Date.now());
  if (cand.length) return Object.assign({ real: true }, cand[0]);
  const master = new Map(((ctx.state && ctx.state.master) || []).filter(r => r && r.item).map(r => [r.item, r]));
  const dow = new Date(ro.hoy + 'T12:00:00Z').getUTCDay();
  let mejor = null, punt = -1;
  for (const f of (ro.filas || [])) {
    const m = f && master.get(f.producto);
    if (!m || !((Number(m.suggested) || 0) > 0) || !f.dem || !f.dem.porDia) continue;
    const usual = Number(f.dem.porDia[dow]) || 0;
    const v = Number(f.hoyVendido) || 0;
    const p = v > 0 ? 1000 + (usual > 0 ? v / usual : v) : usual;
    if (p > punt) { punt = p; mejor = f; }
  }
  return mejor ? { real: false, producto: mejor.producto, queda: Math.max(0, Number(mejor.live) || 0) } : null;
}

// Para la prueba de la lista de Selling fast: lo que de verdad se vende
// rápido esta noche y, si son menos de 5, se completa con lo que más se
// acerca (con lo que queda de verdad). real: cuántos son de verdad.
async function pruebaDLista(ctx, n, loc) {
  if (!ctx || !ctx.BarStockRunOut) return null;
  const ro = await ctx.BarStockRunOut.ahora();
  if (!ro || ro.estado !== 'listo' || !ro.suficiente) return null;
  const cand = candidatosD(ctx, ro, loc ? await horariosDe(loc) : undefined, Date.now());
  const quiero = Math.max(n || 5, cand.length);
  if (cand.length >= quiero) return { real: cand.length, cs: cand };
  const ya = new Set(cand.map(c => c.producto));
  const master = new Map(((ctx.state && ctx.state.master) || []).filter(r => r && r.item).map(r => [r.item, r]));
  const dow = new Date(ro.hoy + 'T12:00:00Z').getUTCDay();
  const extra = (ro.filas || []).filter(f => f && !ya.has(f.producto)).map(f => {
    const m = master.get(f.producto);
    if (!m || !((Number(m.suggested) || 0) > 0) || !f.dem || !f.dem.porDia) return null;
    const usual = Number(f.dem.porDia[dow]) || 0, v = Number(f.hoyVendido) || 0;
    return { f, p: v > 0 ? 1000 + (usual > 0 ? v / usual : v) : usual };
  }).filter(Boolean).sort((a, b) => b.p - a.p).slice(0, quiero - cand.length)
    .map(x => ({ producto: x.f.producto, queda: Math.max(0, Number(x.f.live) || 0), porque: '' }));
  return { real: cand.length, cs: cand.concat(extra) };
}

module.exports = { hayManana, manana, subeHoy, notaManana, notaNoche, deC, candidatosD, revisarD, proximaEntrega, horariosDe, cronServicio, ordenar, proximoC, pruebaD, pruebaDLista };
