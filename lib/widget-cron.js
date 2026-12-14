// ── El widget del iPhone: Running out ya calculado ───────────────────
//
// Axel, 2026-12-14 (lámina "B1 ajustada"): un widget de la pantalla de
// inicio con Running out y TripleSeat de Crown. El widget no puede llevar
// llave (repo público; la llave pública se cierra con la Fase 0), así que
// no calcula: una tarea programada de Claude lee con el conector de
// Supabase lo que este archivo deja en `widget_running_out` (migración
// 060) y lo publica. TripleSeat ya está en `tripleseat_events`.
//
// Se escribe a las 8 AM, con el correo (lib/morning-cron.js, de los
// MISMOS números: `d.agotan`), y cada hora del servicio, con los avisos
// de la noche (lib/push-cron.js, tras el Sync de hoy). Sólo para las
// locaciones con fila `activo` en la tabla: ni el correo ni la noche
// calculan de más para una que nadie mira.
//
// Cada botella lleva SU silueta, la del conteo (bottle-profiles.formaDe),
// y su nivel contra el par, como las botellas del carrusel del Home
// (home-cartas.botellas): lleno contra el par y no contra una botella,
// para que 1.4 botellas de un par de 6 se vean casi vacías. El widget no
// tiene bottle-profiles (438 KB), así que va el perfil ya hecho: la mitad
// de la silueta en puntos [y, r] (y de 0 en la base a 1 arriba; r como
// parte del radio máximo, 1 lo más ancho), simplificada, con `asp` (alto
// ÷ ancho) y `nivel`, la ALTURA del líquido en la misma escala que y. El
// nivel sale de heightFor, la integral del volumen del conteo: el dibujo
// y el número no pueden discrepar. Las marcas (etiquetas) no van en v1.
//
// Un fallo nunca tumba el correo ni los avisos, y no borra lo de antes:
// se apunta `ok: false` con lo que pasó y el widget sigue con lo último
// bueno y su hora.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { pedir, recortar, valor, cronAutorizado } = require('./integracion');

const MAX = 30;           // botellas que se guardan: el widget pinta 12 como mucho, pero la
                          // cuenta ("14 won't last to Sunday") tiene que ser la de verdad
const PUNTOS = 120;       // muestras de la silueta antes de simplificar (las de pathFor)
const TOL = 0.003;        // Douglas-Peucker, en partes del ALTO del dibujo

const hdr = (llave) => ({ apikey: llave, Authorization: 'Bearer ' + llave, 'Content-Type': 'application/json' });
const r3 = (n) => Math.round(Number(n) * 1000) / 1000;

// Qué locaciones llevan widget. Sin la 060 corrida (o si no se puede
// leer), ninguna, y se dice por qué: el correo y la noche siguen igual.
async function activas(sbUrl, llave) {
  const r = await pedir(sbUrl + '/rest/v1/widget_running_out?activo=eq.true&select=location_id', { headers: hdr(llave) }, 'Supabase');
  if (!r.ok || !Array.isArray(r.cuerpo)) return { ids: new Set(), error: 'widget_running_out: ' + (r.status || '') + ' ' + recortar(r.cuerpo || r.texto) };
  return { ids: new Set(r.cuerpo.map(x => x.location_id)) };
}

// bottle-profiles no va en MODULOS (el correo no lo usa): se carga en el
// mismo contexto sólo cuando hay un widget que pintar.
function formas(ctx) {
  if (!ctx.BarStockBottleProfiles) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'bottle-profiles.js'), 'utf8'), ctx, { filename: 'src/bottle-profiles.js' });
  }
  return ctx.BarStockBottleProfiles;
}

// Douglas-Peucker sobre [y, r]: quita los puntos que caen a menos de
// `tol` de la recta entre sus vecinos. Conserva la base y la boca.
function simplificar(pts, tol) {
  if (pts.length < 3) return pts.slice();
  const [a, b] = [pts[0], pts[pts.length - 1]];
  const dy = b[0] - a[0], dr = b[1] - a[1], L = Math.hypot(dy, dr) || 1;
  let max = -1, k = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs(dr * (pts[i][0] - a[0]) - dy * (pts[i][1] - a[1])) / L;
    if (d > max) { max = d; k = i; }
  }
  if (max <= tol) return [a, b];
  const izq = simplificar(pts.slice(0, k + 1), tol);
  return izq.slice(0, -1).concat(simplificar(pts.slice(k), tol));
}

// La silueta de una forma, lista para dibujar sin bottle-profiles.
function silueta(BP, forma, lleno) {
  const k = BP.resolveKey(forma || 'generic');
  const prof = BP.get(k) || {};
  const asp = Number(prof.asp) || 3.4;
  // Se simplifica en la escala del DIBUJO: un radio de 1 mide 1/(2·asp)
  // del alto. Con y y r tal cual, un hombro casi horizontal (Bordeaux)
  // perdía sus puntos y salía 0.29 del radio corrido.
  const e = 2 * asp;
  const pts = [];
  for (let i = 0; i <= PUNTOS; i++) { const y = i / PUNTOS; pts.push([y, Math.max(0, BP.radiusAt(k, y)) / e]); }
  const p = simplificar(pts, TOL).map(([y, r]) => [r3(y), r3(r * e)]);
  const f = Math.max(0, Math.min(1, Number(lleno) || 0));
  return { forma: k, asp: r3(asp), p, nivel: r3(f > 0 ? BP.heightFor(k, f) : 0) };
}

// Las filas del widget, de `agotan` (la lista del correo): las que antes
// se acaban primero, con su número, su par, su silueta y su nivel.
function armar(ctx, agotan) {
  const BP = formas(ctx);
  const master = (ctx.state && ctx.state.master) || [];
  const lista = (agotan || []).slice().sort((a, b) =>
    String(a.agota || '9').localeCompare(String(b.agota || '9')) || (Number(a.queda) || 0) - (Number(b.queda) || 0));
  return lista.slice(0, MAX).map(x => {
    const row = master.find(r => r && r.item === x.producto) || null;
    const par = Number(row && row.suggested) || 0;
    const queda = Math.max(0, Number(x.queda) || 0);
    const lleno = par > 0 ? Math.min(1, queda / par) : 0;
    return Object.assign({ producto: x.producto, queda: Math.round(queda * 10) / 10, par, agota: x.agota || null, pedir: x.pedir || null,
      lleno: r3(lleno) }, silueta(BP, BP.formaDe(row || {}), lleno));
  });
}

async function patch(locId, sbUrl, llave, cuerpo) {
  const r = await pedir(sbUrl + '/rest/v1/widget_running_out?location_id=eq.' + locId,
    { method: 'PATCH', headers: Object.assign(hdr(llave), { Prefer: 'return=minimal' }), body: JSON.stringify(cuerpo) }, 'Supabase');
  if (!r.ok) throw new Error('widget_running_out: ' + r.status + ' ' + recortar(r.cuerpo || r.texto));
}

// Guarda lo de una locación. `prevision`: 'ok', 'counting', 'history' o
// 'error' (la de morning-report.datos). Sin previsión no se guardan
// botellas vacías como si nada se acabara: se apunta la previsión y lo de
// antes se queda en `items` hasta la siguiente buena.
async function guardar(loc, ctx, { run, prevision, detalle, hoy, agotan }, sbUrl, llave, ahora) {
  const t = new Date(ahora == null ? Date.now() : ahora).toISOString();
  try {
    if (prevision !== 'ok') {
      await patch(loc.id, sbUrl, llave, { intento_at: t, run, ok: prevision !== 'error', prevision, error: detalle || null });
      return { ok: prevision !== 'error', prevision };
    }
    const items = armar(ctx, agotan);
    await patch(loc.id, sbUrl, llave, { computed_at: t, intento_at: t, run, ok: true, error: null, prevision, hoy: hoy || null, items });
    return { ok: true, items: items.length, bytes: JSON.stringify(items).length };
  } catch (e) {
    const error = String((e && e.message) || e);
    try { await patch(loc.id, sbUrl, llave, { intento_at: t, run, ok: false, error: error.slice(0, 500) }); } catch (e2) { /* lo de arriba ya lo dice */ }
    return { ok: false, error };
  }
}

// Desde la noche: la previsión de run-out.ahora() ya calculada.
function deRo(ro) {
  if (!ro) return { prevision: 'error', detalle: 'The run-out module is not loaded.' };
  if (ro.estado === 'contando') return { prevision: 'counting' };
  if (ro.estado === 'sinConteo') return { prevision: 'error', detalle: 'there is no closed count to start from yet' };
  if (ro.estado !== 'listo') return { prevision: 'error', detalle: ro.error || ro.estado || '' };
  if (!ro.suficiente) return { prevision: 'history' };
  return { prevision: 'ok' };
}

// ── Las horas de más (Axel, 2026-12-14: "que empiecen desde las 3, 4 de
// la tarde") ──────────────────────────────────────────────────────────
//
// El correo (8 AM) y los avisos de la noche (6–10 PM en invierno) ya lo
// escriben. Las demás horas (3, 4, 5 y 11 PM) las llama Vercel aquí, sin
// tocar los avisos: llamar más a menudo a cronServicio habría mandado el
// aviso D a las 3 de la tarde. Por cada locación con widget: el Sync de
// hoy (lo vendido desde el mediodía), el LIVE y guardar. Si el Sync
// falla, se calcula igual con lo que ya está cargado y se dice.
async function cronWidget(req, res, toastHandler, ahora) {
  const no = cronAutorizado(req, 'the iPhone widget');
  if (no) return res.status(no.code).json({ ok: false, error: no.error });
  const t = ahora == null ? Date.now() : ahora;
  const sbUrl = valor('SUPABASE_URL').replace(/\/+$/, '');
  const llave = valor('SUPABASE_SERVICE_ROLE_KEY');
  const W = await activas(sbUrl, llave);
  if (W.error) return res.status(502).json({ ok: false, error: W.error });
  if (!W.ids.size) return res.status(200).json({ ok: true, omitido: 'no location has the widget' });
  const rl = await pedir(sbUrl + '/rest/v1/locations?id=in.(' + [...W.ids].join(',') + ')&select=*', { headers: hdr(llave) }, 'Supabase');
  if (!rl.ok || !Array.isArray(rl.cuerpo)) return res.status(502).json({ ok: false, paso: 'location', status: rl.status, crudo: recortar(rl.cuerpo || rl.texto) });
  // Pedidos tarde: los dos necesitan cosas de aquí (un círculo arriba).
  const { llamar, fechaNY } = require('./toast-cron');
  const { contexto } = require('./morning-cron');
  // El día de negocio, como la app: hasta las 4 AM sigue la noche de antes.
  const dia = fechaNY(new Date(t - 4 * 3600e3));
  const locaciones = [];
  for (const loc of rl.cuerpo.filter(l => l && l.id && !l.archived_at)) {
    let sync = null;
    if (String(loc.toast_restaurant_guid || '').trim()) {
      try {
        const r = await llamar(toastHandler, { action: 'sync', params: { businessDate: dia.replace(/-/g, ''), locationId: loc.id } });
        sync = (r.body && r.body.ok) ? true : ((r.body && r.body.error) || 'Toast did not answer');
      } catch (e) { sync = String((e && e.message) || e); }
    }
    try {
      const ctx = await contexto(loc, sbUrl, llave);
      const ro = await ctx.BarStockRunOut.ahora();
      const pv = deRo(ro);
      const g = await guardar(loc, ctx, Object.assign({ run: 'widget', hoy: ro && ro.hoy,
        agotan: pv.prevision === 'ok' ? ctx.BarStockMorningReport.agotan(ro, ro.hoy) : [] }, pv), sbUrl, llave, t);
      locaciones.push(Object.assign({ local: loc.name, sync }, g));
    } catch (e) {
      const error = String((e && e.message) || e);
      try { await patch(loc.id, sbUrl, llave, { intento_at: new Date(t).toISOString(), run: 'widget', ok: false, error: error.slice(0, 500) }); } catch (e2) { /* ya se dice abajo */ }
      locaciones.push({ local: loc.name, sync, ok: false, error });
    }
  }
  const todo = locaciones.every(x => x.ok !== false);
  return res.status(todo ? 200 : 502).json({ ok: todo, dia, locaciones });
}

module.exports = { activas, armar, silueta, simplificar, guardar, deRo, cronWidget, MAX };
