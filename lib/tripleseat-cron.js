// ── TripleSeat · los eventos, leídos una vez al día ──────────────────
//
// Axel, 2026-12-02: "los eventos no cambian, una petición al día debería
// ser más que suficiente" (opción B). Ese día TripleSeat contestó 429
// (demasiadas peticiones) al detalle de todos los eventos: cada teléfono y
// cada computadora le preguntaba al abrir el Home, la pantalla TripleSeat,
// Orders y la de locaciones, y cada evento costaba una petición más.
//
// Ahora el servidor lee los eventos de todas las locaciones con TripleSeat
// y los guarda en `tripleseat_events` (migración 050); la app lee de ahí.
// Lo llaman:
//   · Vercel cada mañana (vercel.json, con CRON_SECRET, como Toast).
//   · Refresh desde la app (la acción `refrescar`, con sesión), que no
//     vuelve a leer si la última carga fue hace menos de REFRESCO_MIN.
//
// ── Pedir lo menos posible ───────────────────────────────────────────
//
// La búsqueda de una locación es UNA petición por página. Lo caro es el
// detalle de cada evento (el paquete de bar y el contrato). Un evento cuya
// búsqueda dice lo mismo que ayer (fecha, invitados, estado, locación y su
// última edición: `firma`) no se vuelve a pedir, salvo que su detalle
// tenga más de VIGENCIA_DET o que las hojas de paquetes hayan cambiado
// (`paquetes_v`). Si TripleSeat no da un detalle y ya se tenía uno bueno,
// se queda el bueno.
//
// ── Sin pasarse de los 60 s de Vercel ────────────────────────────────
//
// La primera carga pide el detalle de todo (~decenas de eventos, dos a la
// vez). Pasado PRESUPUESTO_MS no se pide ninguno más: esos eventos quedan
// con `error` y estado_detalle 0 ("aún no se leyó"), y la siguiente carga
// (vercel.json programa dos) sigue por ahí.
//
// Lo que se escribe es lo que ya viajaba a la app: día, invitados,
// estado, el tipo por palabras, los paquetes y el contrato. Nunca el
// nombre del evento ni texto del cliente.

const crypto = require('crypto');
const TS = require('./tripleseat');
const Paquetes = require('../src/bar-packages.js');
const { pedir, recortar, valor, faltan, cronAutorizado } = require('./integracion');

const ANTES = 7;          // días hacia atrás (la semana en curso empieza el lunes)
const DESPUES = 35;       // y hacia adelante: las cuatro semanas de la tarjeta y algo más
const VIGENCIA_DET = 7 * 864e5;
const PRESUPUESTO_MS = 40000;
const REFRESCO_MIN = 10;
const REINTENTO_MIN = 2;  // tras un intento fallido, Refresh espera esto
const PAGINAS = 10;

// La versión de las hojas de paquetes: si alguien añade la de Jockey,
// todo se reconoce otra vez.
const VERSION = crypto.createHash('sha1').update(JSON.stringify(Paquetes.POR_LOCACION)).digest('hex').slice(0, 10);

const diaNY = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York',
  year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
const masDias = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);

function supabase() {
  const url = valor('SUPABASE_URL').replace(/\/+$/, '') + '/rest/v1/';
  const llave = valor('SUPABASE_SERVICE_ROLE_KEY');
  const h = (extra) => Object.assign({ apikey: llave, Authorization: 'Bearer ' + llave, 'Content-Type': 'application/json' }, extra || {});
  return { url, h, listo: !!(url.length > 10 && llave) };
}

// Lo guardado de la ventana, paginado: PostgREST corta en 1000 en silencio.
async function leerGuardado(sb, desde, hasta) {
  const filas = [];
  for (let de = 0; de < 20000; de += 1000) {
    const r = await pedir(sb.url + 'tripleseat_events?dia=gte.' + desde + '&dia=lt.' + hasta + '&select=*&order=event_id.asc',
      { headers: sb.h({ Range: de + '-' + (de + 999), 'Range-Unit': 'items' }) }, 'Supabase');
    if (!r.ok || !Array.isArray(r.cuerpo)) return { ok: false, status: r.status, error: recortar(r.cuerpo || r.texto) };
    filas.push(...r.cuerpo);
    if (r.cuerpo.length < 1000) break;
  }
  return { ok: true, filas };
}

// Un evento al que le falta su detalle con las hojas de HOY: no cupo en
// el tiempo (error con estado_detalle 0, "aún no se leyó") o se leyó con
// otra versión de las hojas de paquetes. Es lo que todavía puede salir
// "Bar ?" aunque su hoja ya esté (Jockey, 2026-12-12: la hoja llegó
// después de la carga de la mañana). Uno que TripleSeat se negó a dar
// (429, 404) NO cuenta: Refresh no le insiste por él.
const pendiente = (f) => f.error ? Number(f.estado_detalle) === 0 : f.paquetes_v !== VERSION;

async function leerEstado(sb) {
  const r = await pedir(sb.url + 'tripleseat_sync?id=eq.1&select=*', { headers: sb.h() }, 'Supabase');
  return r.ok && Array.isArray(r.cuerpo) ? (r.cuerpo[0] || null) : null;
}

// La carga. op: { hoy, ahora (ms), origen: 'cron' | 'refresh' }.
// Devuelve lo que pasó, nunca lanza.
async function cargar(op) {
  op = op || {};
  const ahora = op.ahora || Date.now();
  const inicio = Date.now();
  const hoy = op.hoy || diaNY(ahora);
  const desde = masDias(hoy, -ANTES), hasta = masDias(hoy, DESPUES);
  const sb = supabase();
  if (!sb.listo) return { ok: false, error: 'Supabase is not configured in this deployment.' };
  const falta = faltan(['TRIPLESEAT_CLIENT_ID', 'TRIPLESEAT_CLIENT_SECRET'], /triple/i);
  if (falta) return { ok: false, error: falta.error || 'TripleSeat is not configured in this deployment.' };

  const g = await leerGuardado(sb, desde, hasta);
  if (!g.ok) return { ok: false, paso: 'leer', error: 'Could not read tripleseat_events (' + g.status + '): ' + g.error };
  const guardado = new Map(g.filas.map(f => [Number(f.event_id), f]));
  const vale = (f, firma) => f && !f.error && f.firma === firma && f.paquetes_v === VERSION && f.detalle_at &&
    ahora - Date.parse(f.detalle_at) < VIGENCIA_DET;
  const comoViejo = (f) => ({ contrato: f.contrato, paquetes: f.paquetes, sinReconocer: f.sin_reconocer, sinLista: f.sin_lista,
    tipo: f.tipo, locacion: f.ts_location });
  const reusar = (e, firma) => { const f = guardado.get(Number(e.id)); return vale(f, firma) ? comoViejo(f) : null; };

  const l = await TS.login();
  if (!l.ok) return guardarEstado(sb, { desde, hasta, ok: false, error: 'TripleSeat did not accept the login (' + (l.status || 0) + ').', origen: op.origen }, { ok: false });

  const hastaMs = inicio + (op.presupuestoMs || PRESUPUESTO_MS);
  const porId = new Map();
  const locOk = [], fallos = [];
  for (const loc of Paquetes.tsLocaciones()) {
    let bien = true;
    for (let pag = 1, total = 1; pag <= total && pag <= PAGINAS; pag++) {
      const r = await TS.eventosConPaquete(l.accessToken, { location_id: loc, event_start_date: desde, event_end_date: hasta, page: pag }, { reusar, hastaMs });
      if (!r || !r.ok) { bien = false; fallos.push({ locacion: loc, error: (r && r.error) || 'TripleSeat did not answer.' }); break; }
      for (const e of r.eventos || []) {
        const ya = porId.get(Number(e.id));
        // El mismo evento puede venir en la búsqueda de otra locación
        // (TripleSeat ignora location_id): se queda el que trae detalle.
        if (!ya || (ya.error && !e.error)) porId.set(Number(e.id), e);
      }
      total = r.paginas || 1;
    }
    if (bien) locOk.push(loc);
  }

  const cuando = new Date(ahora).toISOString();
  let detalles = 0, reusados = 0, sinDetalle = 0, pendientes = 0;
  const filas = [];
  for (const e of porId.values()) {
    const viejo = guardado.get(Number(e.id));
    const fila = { event_id: Number(e.id), ts_location: e.locacion == null ? null : Number(e.locacion), dia: e.dia || null,
      invitados: e.invitados == null ? null : Number(e.invitados), estado: e.estado || null, tipo: e.tipo || null,
      contrato: e.contrato == null ? null : Number(e.contrato), paquetes: e.paquetes || [], sin_reconocer: Number(e.sinReconocer) || 0,
      sin_lista: !!e.sinLista, error: !!e.error, estado_detalle: e.error ? Number(e.estadoDetalle) || 0 : null,
      firma: e.firma || null, detalle_at: null, paquetes_v: null, fetched_at: cuando };
    if (e.detalleLeido) { detalles++; fila.detalle_at = cuando; fila.paquetes_v = VERSION; }
    else if (e.reusado) { reusados++; fila.detalle_at = viejo.detalle_at; fila.paquetes_v = viejo.paquetes_v; }
    else if (e.error && viejo && !viejo.error) {
      // Sin detalle hoy, pero el de antes era bueno: se queda el de antes
      // (con su fecha), con lo nuevo de la búsqueda. Y con su FIRMA vieja:
      // con la nueva, la próxima carga lo daría por leído y no volvería a
      // pedir su detalle nunca (lo encontró test-tripleseat-cron).
      Object.assign(fila, { contrato: viejo.contrato, paquetes: viejo.paquetes, sin_reconocer: viejo.sin_reconocer, sin_lista: viejo.sin_lista,
        tipo: fila.tipo || viejo.tipo, error: false, estado_detalle: null, detalle_at: viejo.detalle_at, paquetes_v: viejo.paquetes_v,
        firma: viejo.firma });
      if (fila.ts_location == null) fila.ts_location = viejo.ts_location;
    }
    if (fila.error) sinDetalle++;
    if (pendiente(fila)) pendientes++;
    filas.push(fila);
  }

  if (filas.length) {
    const w = await pedir(sb.url + 'tripleseat_events?on_conflict=event_id', {
      method: 'POST', headers: sb.h({ Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify(filas) }, 'Supabase');
    if (!w.ok) return guardarEstado(sb, { desde, hasta, ok: false, error: 'Could not save the events (' + w.status + '): ' + recortar(w.cuerpo || w.texto), origen: op.origen }, { ok: false });
  }
  // Lo que ya no está (perdido, borrado, movido fuera de la ventana) se
  // quita, sólo de las locaciones cuya búsqueda salió entera.
  for (const loc of locOk) {
    const ids = filas.filter(f => f.ts_location === loc).map(f => f.event_id);
    const r = await pedir(sb.url + 'tripleseat_events?ts_location=eq.' + loc + '&dia=gte.' + desde + '&dia=lt.' + hasta +
      (ids.length ? '&event_id=not.in.(' + ids.join(',') + ')' : ''), { method: 'DELETE', headers: sb.h({ Prefer: 'return=minimal' }) }, 'Supabase');
    if (!r.ok) fallos.push({ locacion: loc, error: 'Could not remove old events (' + r.status + ').' });
  }

  const ok = !fallos.length;
  return guardarEstado(sb, { desde, hasta, ok, error: ok ? null : fallos.map(f => f.locacion + ': ' + f.error).join(' · '),
    eventos: filas.length, sin_detalle: sinDetalle, detalles, origen: op.origen || null,
    // Sin ninguna búsqueda entera no se guardó nada nuevo: "Read" se queda.
    fetched_at: (locOk.length || filas.length) ? cuando : undefined },
  { ok, eventos: filas.length, detalles, reusados, sinDetalle, pendientes, fallos, desde, hasta });
}

// fetched_at es la última carga que GUARDÓ algo (lo que la app enseña como
// "Read 6:02 AM"); intento_at, la última vez que se intentó. Una carga que
// falla antes de guardar no toca fetched_at: la tabla sigue siendo la de
// antes y decir otra hora mentiría.
async function guardarEstado(sb, estado, salida) {
  const fila = Object.assign({ id: 1, intento_at: new Date().toISOString() }, estado);
  const r = await pedir(sb.url + 'tripleseat_sync?on_conflict=id', {
    method: 'POST', headers: sb.h({ Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify([fila]) }, 'Supabase');
  return Object.assign({}, salida, r.ok ? {} : { estadoNoGuardado: r.status });
}

// Refresh desde la app (con sesión, la comprueba api/integrations.js): si
// la última carga es de hace menos de REFRESCO_MIN minutos y no dejó
// eventos pendientes (ver `pendiente`), no se le vuelve a preguntar a
// TripleSeat. El botón Refresh de la tarjeta del Home es quien lo llama.
async function refrescar(op) {
  op = op || {};
  const sb = supabase();
  if (!sb.listo) return { ok: false, error: 'Supabase is not configured in this deployment.' };
  const est = await leerEstado(sb);
  const ahora = op.ahora || Date.now();
  const hace = (t) => t ? ahora - Date.parse(t) : Infinity;
  if (est && est.ok && hace(est.fetched_at) < REFRESCO_MIN * 60000) {
    // Reciente, pero si dejó eventos sin leer con las hojas de hoy (no
    // cupieron en PRESUPUESTO_MS, o las hojas cambiaron después), Refresh
    // sigue con ellos: para eso lo pidió Axel (2026-12-12). Sólo se pide
    // el detalle de esos; los demás se reusan.
    const g = est.desde && est.hasta ? await leerGuardado(sb, est.desde, est.hasta) : { ok: false };
    const quedan = g.ok ? g.filas.filter(pendiente).length : 0;
    if (!quedan) return { ok: true, reciente: true, fetched_at: est.fetched_at };
  }
  // Recién falló: no se le insiste a TripleSeat (si es un 429, insistir
  // lo alarga).
  if (est && est.ok === false && hace(est.intento_at) < REINTENTO_MIN * 60000) {
    return { ok: false, reciente: true, error: est.error || 'The last load failed.', intento_at: est.intento_at };
  }
  return cargar({ origen: 'refresh', ahora, hoy: op.hoy });
}

// Lo que llama Vercel cada mañana.
async function cronTripleseat(req, res) {
  const no = cronAutorizado(req, 'the daily TripleSeat load');
  if (no) return res.status(no.code).json({ ok: false, error: no.error });
  const r = await cargar({ origen: 'cron' });
  return res.status(r.ok ? 200 : 502).json(r);
}

module.exports = { cargar, refrescar, cronTripleseat, VERSION, REFRESCO_MIN, ANTES, DESPUES };
