// ── Avisos al teléfono: lo que se va a acabar ────────────────────────
//
// Axel, 2026-12-13: "algo tipo N PRODUCTO SE VA A AGOTAR, por qué y
// cuántos quedan". Vio cuatro maneras en una lámina y eligió las cuatro
// ("TODAS! LO AMEEEEE"):
//   A  uno por producto, a las 8 AM: qué se acaba, por qué y cuánto queda.
//      Como mucho 3 por mañana; si hay más, el resto en un resumen.
//   B  el resumen de la mañana, uno por locación.
//   C  el día de pedido de cada proveedor: lo que se acaba antes de la
//      orden siguiente.
//   D  durante el servicio, cuando algo se vende muy por encima de lo de
//      esa noche y no llega al cierre.
//
// Este archivo tiene todo lo del servidor que no es un cron:
//   · la API de la pantalla More › Notifications › Alerts (provider=push,
//     acciones estado / guardar / apagar / prueba / quien), que pasa por la
//     sesión de api/integrations.js como todas;
//   · el envío (web-push, con las llaves VAPID de Vercel);
//   · las frases de cada aviso, en funciones puras para poder probarlas;
//   · la memoria de lo ya avisado (push_sent), para no repetir.
// Los envíos de la mañana (A, B, C) los hace lib/morning-cron.js con los
// números que ya calcula para el correo, y los de la noche (D),
// lib/push-cron.js.
//
// ── Los números no se calculan aquí ──────────────────────────────────
//
// Cuándo se acaba, cuánto queda y el por qué son los de la app: la fila
// de BarStockRunOut (src/run-out.js) y su porQue, la misma frase que la
// tarjeta de Running out y el correo de la mañana. Aquí sólo se escribe
// el aviso con ellos.
//
// ── Las llaves ───────────────────────────────────────────────────────
//
// VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY viven en Vercel, como las de
// Toast (el repo es público). La pública no es secreta: el teléfono la
// necesita para suscribirse y se la da la acción `estado`. Sin ellas no se
// manda nada y la pantalla dice que los avisos aún no están listos.
// VAPID_SUBJECT (un mailto:) es opcional.

const { pedir, recortar, valor, marcados } = require('./integracion');
const P = require('../src/permisos.js');

const TIPOS = ['A', 'B', 'C', 'D'];
const QUIEN = ['admins', 'orders', 'everyone'];
const MAX_A = 3;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HORA = /^([01]\d|2[0-3]):([0-5]\d)$/;

// ── Supabase, con la llave del servidor ─────────────────────────────
function sb() {
  const url = valor('SUPABASE_URL').replace(/\/+$/, '') + '/rest/v1/';
  const llave = valor('SUPABASE_SERVICE_ROLE_KEY');
  const h = (extra) => Object.assign({ apikey: llave, Authorization: 'Bearer ' + llave, 'Content-Type': 'application/json' }, extra || {});
  return { url, h, leer: (ruta) => pedir(url + ruta, { headers: h() }, 'Supabase') };
}

// ── El envío ────────────────────────────────────────────────────────
let _wp = null;
function webpush() {
  if (_wp) return _wp;
  if (!valor('VAPID_PUBLIC_KEY') || !valor('VAPID_PRIVATE_KEY')) return null;
  const w = require('web-push');
  w.setVapidDetails(valor('VAPID_SUBJECT') || 'mailto:reports@barstockpro.com', valor('VAPID_PUBLIC_KEY'), valor('VAPID_PRIVATE_KEY'));
  _wp = w;
  return w;
}
const listo = () => !!(valor('VAPID_PUBLIC_KEY') && valor('VAPID_PRIVATE_KEY'));

// Un aviso a un teléfono. Nunca lanza: devuelve lo que pasó. `muerto`:
// el servicio dice que ese teléfono ya no existe (se desinstaló la app o
// se quitó el permiso), y hay que borrarlo para no insistir cada día.
async function enviar(sub, aviso) {
  const w = webpush();
  if (!w) return { ok: false, error: 'VAPID keys are not set in this deployment.' };
  try {
    await w.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(aviso), { TTL: 6 * 3600, urgency: aviso.urgente ? 'high' : 'normal', timeout: 6000 });
    return { ok: true };
  } catch (e) {
    const status = e && e.statusCode;
    return { ok: false, status, muerto: status === 404 || status === 410, error: String((e && (e.body || e.message)) || e).slice(0, 200) };
  }
}

// Después de enviar: lo apuntado, el teléfono vivo o borrado. Un fallo
// al apuntar no se cuenta como fallo del aviso: el aviso ya salió.
async function apuntar(s, sub, r, envio) {
  try {
    if (r.ok) {
      // Uno o varios: el resumen de lo que no cupo en A apunta también
      // cada producto, para no volver a avisar de él uno por uno.
      const filas = (Array.isArray(envio) ? envio : envio ? [envio] : [])
        .map(x => ({ endpoint: sub.endpoint, location_id: x.loc || null, kind: x.kind, key: x.key, info: x.info || null }));
      if (filas.length) {
        await pedir(s.url + 'push_sent', { method: 'POST', headers: s.h({ Prefer: 'return=minimal' }),
          body: JSON.stringify(filas) }, 'Supabase');
      }
      await pedir(s.url + 'push_subscriptions?endpoint=eq.' + encodeURIComponent(sub.endpoint), { method: 'PATCH',
        headers: s.h({ Prefer: 'return=minimal' }), body: JSON.stringify({ last_ok_at: new Date().toISOString(), failures: 0 }) }, 'Supabase');
    } else if (r.muerto) {
      await pedir(s.url + 'push_subscriptions?endpoint=eq.' + encodeURIComponent(sub.endpoint), { method: 'DELETE', headers: s.h() }, 'Supabase');
    } else {
      await pedir(s.url + 'push_subscriptions?endpoint=eq.' + encodeURIComponent(sub.endpoint), { method: 'PATCH',
        headers: s.h({ Prefer: 'return=minimal' }), body: JSON.stringify({ failures: (Number(sub.failures) || 0) + 1 }) }, 'Supabase');
    }
  } catch (e) { console.warn('[push] apuntar', (e && e.message) || e); }
}

// ── Las horas de silencio (hora de Nueva York) ──────────────────────
const horaNY = (t) => new Intl.DateTimeFormat('en-GB', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  .format(new Date(t));
const fechaNY = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' })
  .format(new Date(t));
const corta = (h) => String(h || '').slice(0, 5);
// ¿`ahora` (ms) cae en el silencio de esta suscripción? El silencio puede
// cruzar la medianoche (1:00 → 7:30, o 23:00 → 7:00).
function enSilencio(sub, ahora) {
  const a = corta(sub.quiet_start), b = corta(sub.quiet_end);
  if (!HORA.test(a) || !HORA.test(b) || a === b) return false;
  const h = horaNY(ahora == null ? Date.now() : ahora);
  return a < b ? (h >= a && h < b) : (h >= a || h < b);
}

// ── El registro de cada corrida automática ───────────────────────────
//
// Axel, 2026-12-13, después de una tarde sin avisos: "Sí, agrégalo". Cada
// vez que la mañana (A, B, C) o la noche (D) mira una locación, queda una
// fila en app_logs (event_name 'push_run'), mande algo o no: la hora, qué
// miró, cuántos mandó y, si no mandó nada, por qué. Así una corrida que no
// pasó se nota porque falta su fila. Sólo escribe el registro: no cambia
// qué se manda ni cuándo. Nunca lanza.
async function registrar(loc, datos) {
  try {
    const s = sb();
    await pedir(s.url + 'app_logs', { method: 'POST', headers: s.h({ Prefer: 'return=minimal' }),
      body: JSON.stringify({ event_name: 'push_run', source: 'push', location_name: (loc && loc.name) || null,
        payload: Object.assign({ loc: (loc && loc.id) || null }, datos || {}) }) }, 'Supabase');
  } catch (e) { console.warn('[push] registrar', (e && e.message) || e); }
}

// Las últimas corridas de estas locaciones, para la pantalla.
async function corridas(s, ids, n) {
  const ok = (ids || []).filter(x => UUID.test(String(x)));
  if (!ok.length) return [];
  const r = await s.leer('app_logs?event_name=eq.push_run&payload->>loc=in.(' + ok.join(',') + ')' +
    '&select=created_at,location_name,payload&order=created_at.desc&limit=' + (n || 8));
  return r.ok && Array.isArray(r.cuerpo) ? r.cuerpo.map(x => ({ at: x.created_at, loc: (x.payload && x.payload.loc) || null,
    local: x.location_name || '', run: (x.payload && x.payload.run) || '', enviados: Number(x.payload && x.payload.enviados) || 0,
    fallos: Number(x.payload && x.payload.fallos) || 0, nota: String((x.payload && x.payload.nota) || '') })) : [];
}

// ── Las frases ──────────────────────────────────────────────────────
const D3 = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const uno = (n) => (Math.round((Number(n) || 0) * 10) / 10).toFixed(1).replace(/\.0$/, '');
const dow = (f) => new Date(f + 'T12:00:00Z').getUTCDay();
const sumarDias = (f, n) => new Date(Date.parse(f + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);

// "today", "tomorrow", "Tuesday". Más allá de 6 días, con la fecha.
function cuando(agota, hoy) {
  if (!agota || !hoy || agota <= hoy) return 'today';
  if (agota === sumarDias(hoy, 1)) return 'tomorrow';
  if (agota <= sumarDias(hoy, 6)) return DL[dow(agota)];
  const d = new Date(agota + 'T12:00:00Z');
  return D3[d.getUTCDay()] + ', ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()] + ' ' + d.getUTCDate();
}
// "Tue" (o "tomorrow"), para las listas cortas del resumen.
function cuandoCorto(agota, hoy) {
  const c = cuando(agota, hoy);
  return DL.indexOf(c) >= 0 ? c.slice(0, 3) : c;
}

// Cuánto queda, en botellas: "About 0.2 bottle left", "1 bottle left",
// "2.5 bottles left". Menos de una es "About": el LIVE no pesa botellas.
function quedaTexto(q) {
  const n = Math.max(0, Number(q) || 0);
  if (n < 0.05) return 'None left';
  if (n < 1) return 'About ' + uno(n) + ' bottle left';
  return uno(n) + (uno(n) === '1' ? ' bottle left' : ' bottles left');
}

// "LOOP", "Breakthru", "Wine Merchant": así los escribe la app en las
// pantallas (los nombres cortos van en mayúsculas, como en Orders).
function nombreProv(v) {
  return String(v || '').trim().split(/\s+/).map(w => (w.length <= 4 ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())).join(' ');
}

// "A, B and C"; más de `max`, "A, B, C and 2 more".
// Todos los nombres, sin "and N more": Axel, 2026-12-14, "que pueda ver
// en la notificación TODOS sin necesidad de abrir la app". (`max` queda
// por compatibilidad y ya no corta.)
function lista(xs, max) {
  const v = xs.slice();
  if (v.length <= 1) return v.join('');
  return v.slice(0, -1).join(', ') + ' and ' + v[v.length - 1];
}

const enlace = (q) => '/?' + Object.keys(q).filter(k => q[k] != null && q[k] !== '')
  .map(k => k + '=' + encodeURIComponent(q[k])).join('&');
const prefijo = (loc, varias) => (varias && loc && loc.name ? loc.name + ' · ' : '');

// ── El nombre corto del título ───────────────────────────────────────
//
// Axel, 2026-12-13, con la prueba A en la mano: iOS muestra el título en
// una sola línea y lo corta con "…"; con "Browne Family Vineyards Pinot
// Noir Heritage Willamette 2015" delante, lo que decía el aviso no se
// veía. El título lleva un nombre corto: sin la añada, el tamaño, las
// palabras de bodega (Family, Vineyards, Winery…) y "Single Malt", y con
// tope de CORTO letras, cortado entre palabras. Sólo para los avisos:
// el nombre de verdad no cambia en ningún lado y el toque abre el
// producto por su nombre completo.
const CORTO = 22;
const RELLENO = /\b(family|vineyards?|winery|wines|cellars?|estates?|heritage|organic|single malt|blended malt|non vintage|vintage)\b/gi;
const COLA = /^(&|and|de|des|du|di|del|la|le|les|the|of|y|e)$/i;
function nombreCorto(n) {
  let t = String(n || '').replace(/\s+/g, ' ').trim();
  const entero = t;
  t = t.replace(/\b(19|20)\d{2}\b/g, ' ')
    .replace(/\b\d+(\.\d+)?\s?(ml|l|lt|oz)\b/gi, ' ')
    .replace(RELLENO, ' ').replace(/\s+/g, ' ').trim();
  if (!t) t = entero;
  if (t.length <= CORTO) return t;
  const ps = t.split(' ');
  let out = '';
  for (const w of ps) { if ((out ? out + ' ' + w : w).length > CORTO) break; out = out ? out + ' ' + w : w; }
  if (!out) return ps[0].slice(0, CORTO);
  const q = out.split(' ');
  while (q.length > 1 && COLA.test(q[q.length - 1])) q.pop();
  return q.join(' ');
}

// "1.8 left", "0.4 left", "none left": lo que va en el título.
function quedaCorto(q) {
  const n = Math.max(0, Number(q) || 0);
  return n < 0.05 ? 'none left' : uno(n) + ' left';
}

// A: un producto. x es una fila de `agotan` del correo de la mañana
// (producto, agota, queda, llega, porque). La redacción que eligió Axel
// el 2026-12-13 (lámina "Clearer alerts"): en el título el nombre y lo
// que queda; abajo cuándo se acaba, si viene algo y qué hacer.
//   "Browne Pinot Noir: 1.8 left"
//   "Runs out Tuesday. Nothing on the way. Add it to today's order."
function avisoA(x, hoy, loc, varias) {
  const c = cuando(x.agota, hoy);
  const llega = Number(x.llega) || 0;
  return {
    title: nombreCorto(x.producto) + ': ' + quedaCorto(x.queda),
    body: prefijo(loc, varias) + (c === 'today' ? 'Runs out today. ' : 'Runs out ' + c + '. ') +
      (llega > 0 ? uno(llega) + ' on the way, not enough. ' : 'Nothing on the way. ') + 'Add it to today’s order.',
    url: enlace({ alert: 'runout', loc: loc && loc.id, item: x.producto }),
    tag: 'A|' + (loc && loc.id) + '|' + x.producto
  };
}

// B: el resumen de una locación. Sin nada que se acabe no hay aviso.
//   "Morning Stock Check"
//   "3 run out this week: Browne Pinot Noir Tue, Don Julio Añejo Wed and
//    J Lohr Riesling Thu. Tap to review."
//
// `sube` (Trends, Axel 2026-12-25): los lunes, la frase de lo que empezó a
// subir (tendencias.fraseAviso), con todos los nombres. No es un aviso
// nuevo: es un renglón más de éste, y con él sale aunque no se acabe nada.
// `sabe` false: no hay previsión, así que no se dice que nada se acabe.
//   "Nothing runs out this week.
//    Rising: Bulleit 3.7× its usual and Woodford 2.3×. Tap to review."
function avisoB(ag, hoy, loc, varias, sube, sabe) {
  const n = ag ? ag.length : 0;
  if (!n && !sube) return null;
  if (sube) {
    const partes = (ag || []).map(x => nombreCorto(x.producto) + ' ' + cuandoCorto(x.agota, hoy));
    return {
      title: 'Morning Stock Check' + (varias && loc && loc.name ? ' · ' + loc.name : ''),
      body: (n ? n + (n === 1 ? ' runs' : ' run') + ' out this week: ' + lista(partes, 4) + '.\n' : sabe === false ? '' : 'Nothing runs out this week.\n') +
        'Rising: ' + sube + '. Tap to review.',
      url: enlace({ alert: 'trends', loc: loc && loc.id }),
      tag: 'B|' + (loc && loc.id)
    };
  }
  const partes = ag.map(x => nombreCorto(x.producto) + ' ' + cuandoCorto(x.agota, hoy));
  return {
    title: 'Morning Stock Check' + (varias && loc && loc.name ? ' · ' + loc.name : ''),
    body: n + (n === 1 ? ' runs' : ' run') + ' out this week: ' + lista(partes, 4) + '. Tap to review.',
    url: enlace({ alert: 'runout', loc: loc && loc.id }),
    tag: 'B|' + (loc && loc.id)
  };
}

// Lo que no cupo en los 3 de A, en uno solo (sólo si B no está encendido:
// con B, el resumen ya llega).
function avisoMasA(resto, hoy, loc, varias) {
  if (!resto || !resto.length) return null;
  const n = resto.length;
  return {
    title: 'Also running out this week · ' + n,
    body: prefijo(loc, varias) + lista(resto.map(x => nombreCorto(x.producto) + ' ' + cuandoCorto(x.agota, hoy)), 4) + '. Tap to review.',
    url: enlace({ alert: 'runout', loc: loc && loc.id }),
    tag: 'A+|' + (loc && loc.id)
  };
}

// C: el día de pedido de un proveedor. `productos`: los nombres que se
// acaban antes de la orden siguiente. (`llega` ya no va en el texto:
// Axel eligió el aviso sin la entrega.)
//   "Breakthru order day · 2 needed"
//   "Add J Lohr Riesling and Luccio Moscato. Tap to open the order."
function avisoC(vendor, llega, productos, loc, varias) {
  if (!productos || !productos.length) return null;
  return {
    title: nombreProv(vendor) + ' order day · ' + productos.length + ' needed',
    body: prefijo(loc, varias) + 'Add ' + lista(productos.map(nombreCorto), 3) + '. Tap to open the order.',
    url: enlace({ alert: 'order', loc: loc && loc.id, vendor }),
    tag: 'C|' + (loc && loc.id) + '|' + vendor
  };
}

// Cuántas veces lo de siempre, de la frase de run-out.porQue (tipo
// 'hoy'): "1.4 sold today by 8:40 PM. A Saturday usually sells 0.5." →
// { veces: 2.8, dia: 'Saturday' }. Sin los dos números, null.
function vecesDe(porque) {
  const m = /(\d+(?:\.\d+)?) sold today by [^.]*\.\s*A (\w+) usually sells (\d+(?:\.\d+)?)/.exec(String(porque || ''));
  if (!m) return null;
  const v = Number(m[1]), u = Number(m[3]);
  return { vendido: v, dia: m[2], usual: u, veces: u > 0 ? v / u : null };
}
const veces = (x) => (x >= 10 ? String(Math.round(x)) : uno(x));

// D: se vende muy por encima esta noche y no llega al cierre. `porque`:
// la frase de run-out.porQue (tipo 'hoy'). La redacción que eligió Axel
// (la 3, sin "86 it"):
//   "Casa Noble Blanco: 0.6 left"
//   "Selling 2.8× its usual tonight, so it may not last to close."
//
// Desde el 2026-12-17 (Axel) también avisa lo que va muy por encima y no
// llega a la siguiente entrega aunque esa noche sí llegue al cierre (el
// Jameson de Crown). `c` es el candidato (push-cron.revisarD: motivo,
// llega, agota) y `hoy` el día de negocio; sin ellos, la frase de la noche.
//   "Jameson Irish Whiskey: 0.7 left"
//   "Selling 2.4× its usual tonight, so it may run out before Tuesday's delivery."
function finD(c, hoy) {
  if (c && c.motivo === 'entrega' && c.llega) {
    const d = cuando(c.llega, hoy);
    return 'run out before ' + (d === 'today' || d === 'tomorrow' || DL.indexOf(d) >= 0 ? d + "'s delivery" : 'the ' + d + ' delivery');
  }
  if (c && c.motivo === 'semana' && c.agota) return 'run out by ' + cuando(c.agota, hoy);
  return 'not last to close';
}
function avisoD(producto, porque, queda, loc, varias, c, hoy) {
  const v = vecesDe(porque);
  const ritmo = v && v.veces ? 'Selling ' + veces(v.veces) + '× its usual tonight'
    : v ? uno(v.vendido) + ' sold tonight, more than a usual ' + v.dia : 'Selling far above usual tonight';
  return {
    title: nombreCorto(producto) + ': ' + quedaCorto(queda),
    body: prefijo(loc, varias) + ritmo + ', so it may ' + finD(c, hoy) + '.',
    url: enlace({ alert: 'runout', loc: loc && loc.id, item: producto }),
    tag: 'D|' + (loc && loc.id) + '|' + producto,
    urgente: true
  };
}

// D con más de 3 productos en la misma corrida: en vez de uno por
// producto (anoche llegaron 8 de golpe en pleno servicio), 1 o 2 avisos
// que los dicen TODOS, un producto por línea, sin "N more" ni "tap to see
// all" (Axel, 2026-12-14). Hasta 4 líneas caben sin abrirlo en el iPhone;
// de 5 en adelante, en dos (8 = 4 + 4; más de 8, se abre para verlo todo).
//   "4 selling fast tonight"
//   "Casa Noble Blanco: 0.6 left, 2.8× usual
//    Tito's Vodka: 1.2 left, 3× usual …"
const MAX_D = 3, MAX_D_LINEAS = 4;
// Lo que no llega al cierre va como siempre; lo que no llega a la
// entrega dice cuál ("out before Tue delivery").
function lineaD(c, hoy) {
  const v = vecesDe(c.porque);
  const fin = c.motivo === 'entrega' && c.llega ? ', out before ' + cuandoCorto(c.llega, hoy) + ' delivery'
    : c.motivo === 'semana' && c.agota ? ', out ' + cuandoCorto(c.agota, hoy) : '';
  return nombreCorto(c.producto) + ': ' + quedaCorto(c.queda) + (v && v.veces ? ', ' + veces(v.veces) + '× usual' : '') + fin;
}
function avisosResumenD(cs, loc, varias, marca, hoy) {
  if (!cs || cs.length <= MAX_D) return [];
  const n = cs.length;
  const partes = n > MAX_D_LINEAS ? 2 : 1;
  const tam = Math.ceil(n / partes);
  const out = [];
  for (let i = 0; i < partes; i++) {
    const trozo = cs.slice(i * tam, (i + 1) * tam);
    if (!trozo.length) continue;
    out.push({
      productos: trozo.map(c => c.producto),
      aviso: {
        title: n + ' selling fast tonight' + (partes > 1 ? ' (' + (i + 1) + '/' + partes + ')' : '') +
          (varias && loc && loc.name ? ' · ' + loc.name : ''),
        body: trozo.map(c => lineaD(c, hoy)).join('\n'),
        url: enlace({ alert: 'runout', loc: loc && loc.id }),
        tag: 'D+|' + (loc && loc.id) + '|' + (marca || '') + '|' + (i + 1),
        urgente: true
      }
    });
  }
  return out;
}

// ── C: ¿hoy es día de pedido de este proveedor? ─────────────────────
//
// Lo que la app aprendió de cada restaurante (restaurant_profiles, fase 2
// del plan de aprendizaje, 057): el día de la semana en que se le pide a
// cada proveedor (dia_orden), la última orden (ultima) y cada cuántas
// semanas se le pide (ciclo_puesto, el de Settings › Delivery). En Crown,
// lunes para todos, y Southern cada dos semanas. Sin perfil de ese
// proveedor, el día antes de su entrega (vendor_defaults.delivery_day).
//
// Con un ciclo de más de una semana, toca si desde la última orden pasó
// el ciclo (con 3 días de holgura: una orden un día tarde no corre la
// siguiente a la otra semana).
const ISO_DIA = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 0 };
function tocaPedir(vendor, hoy, perfil, horario) {
  const v = String(vendor || '').toUpperCase();
  const pv = ((perfil && perfil.proveedores) || []).find(x => x && String(x.prov || '').toUpperCase() === v);
  const ciclo = Math.max(1, Math.min(6, Math.round(Number((horario && horario.order_cycle_weeks) || (pv && pv.ciclo_puesto) || 1)) || 1));
  let dia = null;
  if (pv && pv.dia_orden && ISO_DIA[pv.dia_orden] != null) dia = ISO_DIA[pv.dia_orden];
  else if (horario && horario.delivery_day != null && horario.delivery_day !== '') dia = (Number(horario.delivery_day) + 6) % 7;
  if (dia == null || dow(hoy) !== dia) return false;
  if (ciclo > 1 && pv && /^\d{4}-\d{2}-\d{2}$/.test(String(pv.ultima || ''))) {
    const desde = Math.round((Date.parse(hoy + 'T12:00:00Z') - Date.parse(pv.ultima + 'T12:00:00Z')) / 864e5);
    if (desde < ciclo * 7 - 3) return false;
  }
  // Ya se pidió hoy: el aviso llega tarde y no sirve.
  if (pv && pv.ultima === hoy) return false;
  return true;
}

// ── A: ¿se avisa otra vez de este producto? ─────────────────────────
// La primera vez, sí. Después, sólo si su día se adelantó, o si el día
// que se avisó ya pasó (se repuso y vuelve a acabarse: es otra vez).
function repetirA(previo, agota, hoy) {
  if (!previo) return true;
  const antes = previo.info && previo.info.agota;
  if (!antes) return true;
  if (antes < hoy) return true;
  return agota < antes;
}

// ── Quién puede encender los avisos ─────────────────────────────────
function puede(usuario, quien) {
  const perms = P.deUsuario(usuario);
  if (quien === 'everyone') return true;
  if (quien === 'admins') return perms.indexOf('personas') >= 0;
  return perms.indexOf('ordenes') >= 0;
}
const esAdmin = (usuario) => P.deUsuario(usuario).indexOf('personas') >= 0;

// Quién, o dónde, no tiene BarStock (user_location_sides, 077). Sin la
// tabla, nadie. Otro fallo no se calla: saldría un aviso a quien no toca.
// Si la tabla no contesta, lo apuntado en su cuenta (ver lib/integracion.js).
async function sinBarDe(s, filtro, campo) {
  const r = await s.leer('user_location_sides?' + filtro + '&bar=eq.false&select=' + campo);
  if (r.ok && Array.isArray(r.cuerpo)) return r.cuerpo.map(x => x[campo]);
  const t = String(recortar(r.cuerpo || r.texto) || '');
  if (/42P01|PGRST205|does not exist|schema cache|Could not find/i.test(t)) return [];
  console.error('[push] no se pudo leer user_location_sides, vale lo apuntado en la cuenta:', t);
  return null;
}
const sinBarMio = async (s, usuario) => (await sinBarDe(s, 'user_id=eq.' + usuario.id, 'location_id')) || marcados(usuario);
// De quienes recibirían un aviso, quién no tiene el bar en esa locación. Sin
// la tabla se mira la cuenta de cada uno; a quien tampoco se le puede leer,
// este aviso no: es el único caso en que no se sabe.
async function sinBarEntre(s, locId, ids) {
  const f = await sinBarDe(s, 'location_id=eq.' + locId, 'user_id');
  if (f) return f;
  const cada = await Promise.all([...new Set(ids)].map(async (id) => {
    const r = await pedir(valor('SUPABASE_URL').replace(/\/+$/, '') + '/auth/v1/admin/users/' + id, { headers: s.h() }, 'Supabase');
    return r.ok && r.cuerpo && r.cuerpo.id && marcados(r.cuerpo).indexOf(String(locId)) < 0 ? null : id;
  }));
  return cada.filter(Boolean);
}

// Las locaciones de quien llama (user_location_access), con su nombre y
// quién puede encender los avisos en cada una.
async function susLocaciones(s, usuario) {
  const ra = await s.leer('user_location_access?user_id=eq.' + usuario.id + '&select=location_id');
  if (!ra.ok || !Array.isArray(ra.cuerpo)) throw new Error('Could not read your locations: ' + recortar(ra.cuerpo || ra.texto));
  // Los avisos son del bar: donde sólo tiene HouStock (077), ninguno.
  const fuera = await sinBarMio(s, usuario);
  const ids = [...new Set(ra.cuerpo.map(x => x.location_id).filter(x => UUID.test(String(x)) && fuera.indexOf(x) < 0))];
  if (!ids.length) return [];
  const rl = await s.leer('locations?id=in.(' + ids.join(',') + ')&select=*&order=name.asc');
  if (!rl.ok || !Array.isArray(rl.cuerpo)) throw new Error('Could not read your locations: ' + recortar(rl.cuerpo || rl.texto));
  // select=*: sin la 058 corrida, nombrar push_who haría fallar la lectura.
  const rs = await s.leer('location_settings?location_id=in.(' + ids.join(',') + ')&select=*');
  const quien = new Map(((rs.ok && Array.isArray(rs.cuerpo)) ? rs.cuerpo : []).map(x => [x.location_id, x.push_who]));
  return rl.cuerpo.filter(l => l && !l.archived_at).map(l => {
    const q = QUIEN.indexOf(quien.get(l.id)) >= 0 ? quien.get(l.id) : 'orders';
    return { id: l.id, name: l.name, who: q, puede: puede(usuario, q) };
  });
}

function limpiarSub(x) {
  if (!x || typeof x !== 'object') return null;
  const endpoint = String(x.endpoint || '');
  const k = x.keys || {};
  if (!/^https:\/\/[^\s]+$/.test(endpoint) || endpoint.length > 1000) return null;
  const p256dh = String(k.p256dh || ''), auth = String(k.auth || '');
  if (!/^[A-Za-z0-9_-]{20,200}={0,2}$/.test(p256dh) || !/^[A-Za-z0-9_-]{8,100}={0,2}$/.test(auth)) return null;
  return { endpoint, p256dh, auth };
}

// ── La API de la pantalla (provider=push) ───────────────────────────
//
// La sesión ya la comprobó api/integrations.js (req.usuario). Cada
// acción sólo toca el teléfono de quien llama: un endpoint ajeno no se
// lee, ni se borra, ni se le manda la prueba.
async function handler(req, res) {
  const usuario = req.usuario;
  if (!usuario || !usuario.id) return res.status(401).json({ ok: false, error: 'Invalid session' });
  const b = req.body || {};
  const p = b.params || {};
  const s = sb();
  const migracion = (r) => /push_|does not exist|schema cache/i.test(String(recortar(r.cuerpo || r.texto) || ''));
  try {
    if (b.action === 'estado') {
      const locs = await susLocaciones(s, usuario);
      let mia = null, falta058 = false;
      const ep = String(p.endpoint || '');
      if (ep) {
        const r = await s.leer('push_subscriptions?endpoint=eq.' + encodeURIComponent(ep) + '&user_id=eq.' + usuario.id +
          '&select=locations,kinds,quiet_start,quiet_end,last_ok_at');
        if (r.ok && Array.isArray(r.cuerpo)) mia = r.cuerpo[0] || null;
        else if (migracion(r)) falta058 = true;
      } else {
        const r = await s.leer('push_subscriptions?limit=0&select=endpoint');
        if (!r.ok && migracion(r)) falta058 = true;
      }
      return res.status(200).json({ ok: true, listo: listo() && !falta058, falta: !listo() ? 'keys' : (falta058 ? 'table' : null),
        publicKey: valor('VAPID_PUBLIC_KEY') || null, locaciones: locs, mia, admin: esAdmin(usuario),
        corridas: await corridas(s, locs.map(l => l.id)).catch(() => []) });
    }

    if (b.action === 'guardar') {
      if (!listo()) return res.status(200).json({ ok: false, error: 'Alerts are not set up on the server yet.' });
      const sub = limpiarSub(p.subscription);
      if (!sub) return res.status(400).json({ ok: false, error: 'This phone did not give a valid alerts address.' });
      const locs = await susLocaciones(s, usuario);
      const pedidas = (Array.isArray(p.locations) ? p.locations : []).map(String);
      const fuera = pedidas.filter(id => !locs.some(l => l.id === id && l.puede));
      if (fuera.length) return res.status(403).json({ ok: false, error: 'You can’t turn on alerts for one of those locations.' });
      const kinds = TIPOS.filter(k => (Array.isArray(p.kinds) ? p.kinds : []).indexOf(k) >= 0);
      const q = p.quiet || {};
      const fila = Object.assign({}, sub, {
        user_id: usuario.id, user_email: usuario.email || null,
        locations: [...new Set(pedidas)], kinds,
        quiet_start: HORA.test(String(q.start || '')) ? q.start : '01:00',
        quiet_end: HORA.test(String(q.end || '')) ? q.end : '07:30',
        user_agent: String((req.headers && req.headers['user-agent']) || '').slice(0, 200) || null,
        updated_at: new Date().toISOString(), failures: 0
      });
      // Un endpoint que ya era de otra persona (el mismo teléfono, otra
      // cuenta) pasa a ser de quien lo enciende ahora: es su teléfono.
      const r = await pedir(s.url + 'push_subscriptions?on_conflict=endpoint', { method: 'POST',
        headers: s.h({ Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify(fila) }, 'Supabase');
      if (!r.ok) return res.status(200).json({ ok: false, error: migracion(r) ? 'The alerts table is not in Supabase yet (migration 058).' : 'Could not save: ' + recortar(r.cuerpo || r.texto) });
      return res.status(200).json({ ok: true });
    }

    if (b.action === 'apagar') {
      const ep = String(p.endpoint || '');
      if (!ep) return res.status(400).json({ ok: false, error: 'Missing endpoint.' });
      const r = await pedir(s.url + 'push_subscriptions?endpoint=eq.' + encodeURIComponent(ep) + '&user_id=eq.' + usuario.id,
        { method: 'DELETE', headers: s.h() }, 'Supabase');
      if (!r.ok) return res.status(200).json({ ok: false, error: 'Could not turn alerts off: ' + recortar(r.cuerpo || r.texto) });
      return res.status(200).json({ ok: true });
    }

    if (b.action === 'prueba') {
      const ep = String(p.endpoint || '');
      const r = await s.leer('push_subscriptions?endpoint=eq.' + encodeURIComponent(ep) + '&user_id=eq.' + usuario.id + '&select=*');
      const sub = r.ok && Array.isArray(r.cuerpo) ? r.cuerpo[0] : null;
      if (!sub) return res.status(200).json({ ok: false, error: 'Alerts are not on for this phone.' });
      // Qué prueba (Axel, 2026-12-13: "dame opciones para mandarme un test
      // de cada categoría"): 'A' (el primer producto que se acaba, como a
      // las 8 AM), 'B' (el resumen de la mañana), 'C' (el próximo día de
      // pedido de un proveedor), 'D' (lo que más se vende por encima de lo
      // de siempre ahora mismo) o la simple. Se calculan AHORA con los
      // mismos números del correo (morning-cron.datosDe) y van sólo a ESTE
      // teléfono. Se apuntan como prueba (T) y no como A, B, C o D, para
      // que el aviso real no se dé por ya mandado. C y D, cuando hoy no
      // hay nada que avisar, mandan igual su forma, diciendo que es una
      // prueba, en vez de inventar números.
      const tipo = ['A', 'B', 'C', 'D', 'L'].indexOf(p.kind) >= 0 ? p.kind : 'T';
      let aviso = null, nota = '';
      if (tipo === 'T') {
        aviso = { title: 'Alerts are on', body: 'This is how BarStock tells you something is about to run out.', url: enlace({ alert: 'test' }), tag: 'T' };
      } else {
        const sinBar = await sinBarMio(s, usuario);
        const suyas = (sub.locations || []).filter(id => sinBar.indexOf(id) < 0);
        const varias = suyas.length > 1;
        const locId = suyas.indexOf(String(p.locationId || '')) >= 0 ? String(p.locationId) : suyas[0];
        if (!locId) return res.status(200).json({ ok: false, error: 'Pick a location for this phone first.' });
        const rl = await s.leer('locations?id=eq.' + locId + '&select=*');
        const loc = rl.ok && Array.isArray(rl.cuerpo) ? rl.cuerpo[0] : null;
        if (!loc) return res.status(200).json({ ok: false, error: 'Could not read that location.' });
        const { datosDe } = require('./morning-cron');
        const pc = require('./push-cron');
        const fuera = {};
        const d = await datosDe(loc, valor('SUPABASE_URL').replace(/\/+$/, ''), valor('SUPABASE_SERVICE_ROLE_KEY'), fuera);
        const hoy = (d && d.hoy) || fechaNY(Date.now());
        if (!d || d.prevision !== 'ok') {
          return res.status(200).json({ ok: false, error: 'BarStock has no forecast for ' + loc.name + ' yet, so there is no real alert to send.' });
        }
        const ag = pc.ordenar(d.agotan || []);
        if (tipo === 'A' || tipo === 'B') {
          if (!ag.length) return res.status(200).json({ ok: false, error: 'Nothing at ' + loc.name + ' runs out before its next order right now, so there is no real alert to send.' });
          aviso = tipo === 'A' ? avisoA(ag[0], hoy, loc, varias) : avisoB(ag, hoy, loc, varias);
        } else if (tipo === 'C') {
          const c = await pc.proximoC(loc, fuera.ctx, hoy, Date.now());
          if (!c) return res.status(200).json({ ok: false, error: 'No vendor at ' + loc.name + ' has an order day in the next two weeks.' });
          aviso = avisoC(c.vendor, c.llega, c.productos, loc, varias) || {
            title: nombreProv(c.vendor) + ' order day · 0 needed',
            body: prefijo(loc, varias) + 'Nothing needs adding right now. This test shows how the alert looks.',
            url: enlace({ alert: 'order', loc: loc.id, vendor: c.vendor }), tag: 'C|' + loc.id + '|' + c.vendor
          };
          if (c.dia !== hoy) nota = 'next order day ' + cuando(c.dia, hoy);
        } else if (tipo === 'L') {
          // La lista de Selling fast (más de 3 a la vez): 1 o 2 avisos con
          // todos. Si esta noche no hay tantos, se completa con lo que más
          // se acerca y el título dice que es prueba.
          const x = await pc.pruebaDLista(fuera.ctx, 5, loc);
          if (!x || x.cs.length <= MAX_D) return res.status(200).json({ ok: false, error: 'BarStock has no sales forecast for tonight at ' + loc.name + ' yet.' });
          const rs = avisosResumenD(x.cs, loc, varias, 'test', hoy);
          let ok = 0, malo = null;
          for (const r of rs) {
            if (x.real < x.cs.length) r.aviso.title = 'Test · ' + r.aviso.title.replace(/^\d+ selling fast tonight/, 'how ' + x.cs.length + ' selling fast look');
            const e = await enviar(sub, r.aviso);
            if (e.ok) ok++; else { malo = e; break; }
          }
          await apuntar(s, sub, malo || { ok: true }, ok ? { kind: 'T', key: 'test-L' } : null);
          if (!ok) return res.status(200).json({ ok: false, error: malo && malo.muerto ? 'This phone no longer accepts alerts. Turn them on again.' : 'The alert service said no: ' + ((malo && (malo.error || malo.status)) || '') });
          return res.status(200).json({ ok: true, title: rs[0].aviso.title, nota: ok + (ok === 1 ? ' alert' : ' alerts') + (x.real ? ', ' + x.real + ' selling fast for real' : ', nothing selling fast right now') });
        } else {
          const x = await pc.pruebaD(fuera.ctx, loc);
          if (!x) return res.status(200).json({ ok: false, error: 'BarStock has no sales forecast for tonight at ' + loc.name + ' yet.' });
          aviso = x.real ? avisoD(x.producto, x.porque, x.queda, loc, varias, x, hoy) : {
            title: nombreCorto(x.producto) + ': ' + quedaCorto(x.queda),
            body: prefijo(loc, varias) + 'Nothing is selling fast right now. This test shows how the alert looks.',
            url: enlace({ alert: 'runout', loc: loc.id, item: x.producto }), tag: 'D|' + loc.id + '|' + x.producto
          };
        }
      }
      const e = await enviar(sub, aviso);
      await apuntar(s, sub, e, e.ok ? { kind: 'T', key: 'test' + (tipo === 'T' ? '' : '-' + tipo) } : null);
      return res.status(200).json(e.ok ? { ok: true, title: aviso.title, nota } : { ok: false, error: e.muerto ? 'This phone no longer accepts alerts. Turn them on again.' : 'The alert service said no: ' + (e.error || e.status) });
    }

    if (b.action === 'quien') {
      const loc = String(p.locationId || '');
      const q = String(p.who || '');
      if (!UUID.test(loc) || QUIEN.indexOf(q) < 0) return res.status(400).json({ ok: false, error: 'Location or choice missing.' });
      if (!esAdmin(usuario)) return res.status(403).json({ ok: false, error: 'Only admins can choose who turns alerts on.' });
      const locs = await susLocaciones(s, usuario);
      if (!locs.some(l => l.id === loc)) return res.status(403).json({ ok: false, error: 'You don’t have access to that location.' });
      const r = await pedir(s.url + 'location_settings?on_conflict=location_id', { method: 'POST',
        headers: s.h({ Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify({ location_id: loc, push_who: q }) }, 'Supabase');
      if (!r.ok) return res.status(200).json({ ok: false, error: migracion(r) ? 'The alerts column is not in Supabase yet (migration 058).' : 'Could not save: ' + recortar(r.cuerpo || r.texto) });
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ ok: false, error: 'Unknown action.' });
  } catch (e) {
    return res.status(500).json({ ok: false, error: String((e && e.message) || e) });
  }
}

// ── Para los crons: quién quiere qué en una locación ─────────────────
// Las suscripciones que siguen la locación y quieren alguno de `kinds`,
// fuera de su silencio a esta hora. Sin las llaves o sin la 058, ninguna
// (y se dice por qué): el correo de la mañana sale igual.
async function suscritos(locId, kinds, ahora) {
  if (!listo()) return { subs: [], motivo: 'no VAPID keys' };
  const s = sb();
  const r = await s.leer('push_subscriptions?locations=cs.%7B' + locId + '%7D&select=*');
  if (!r.ok || !Array.isArray(r.cuerpo)) return { subs: [], motivo: 'could not read push_subscriptions: ' + recortar(r.cuerpo || r.texto) };
  // A quien se le quitó BarStock aquí después de encender sus avisos, no.
  const quieren = r.cuerpo.filter(x => (x.kinds || []).some(k => kinds.indexOf(k) >= 0) && !enSilencio(x, ahora));
  const fuera = quieren.length ? await sinBarEntre(s, locId, quieren.map(x => x.user_id)) : [];
  const subs = quieren.filter(x => fuera.indexOf(x.user_id) < 0);
  return { subs, motivo: null };
}

// Lo último que se mandó a un teléfono de `kind` para cada `key`.
async function ultimos(endpoint, kind, desde) {
  const s = sb();
  const r = await s.leer('push_sent?endpoint=eq.' + encodeURIComponent(endpoint) + '&kind=eq.' + kind +
    (desde ? '&sent_at=gte.' + encodeURIComponent(desde) : '') + '&select=key,info,sent_at&order=sent_at.desc&limit=500');
  const m = new Map();
  if (r.ok && Array.isArray(r.cuerpo)) for (const x of r.cuerpo) if (!m.has(x.key)) m.set(x.key, x);
  return m;
}

module.exports = {
  handler, registrar, corridas, enviar, apuntar, sb, listo, suscritos, ultimos, enSilencio, fechaNY, horaNY, sumarDias,
  avisoA, avisoB, avisoMasA, avisoC, avisoD, avisosResumenD, lineaD, cuando, quedaTexto, nombreCorto, quedaCorto, vecesDe, nombreProv, lista, tocaPedir, repetirA, puede, limpiarSub,
  TIPOS, QUIEN, MAX_A, MAX_D, MAX_D_LINEAS
};
