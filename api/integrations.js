// ── Integraciones: UNA función para todas ────────────────────────────
//
// El plan de Vercel admite 12 funciones. La doce se liberó a propósito al
// mudar `contact` a lib/ (ver api/notify.js), y era para esto: una sola
// función que atiende a las integraciones externas. Cada una vive en
// lib/ (que no cuenta) y aquí se reparte por `provider`.
//
// Hoy: Toast (lib/toast.js) y TripleSeat (lib/tripleseat.js); además el
// correo de la mañana y los avisos al teléfono (lib/push.js). Si un día
// una integración pide su propio api/*.js, la trece no despliega: tiene
// que entrar aquí.
//
// `provider` llega por la ruta (?provider=toast) o en el cuerpo. Sin
// rewrites en vercel.json a propósito: cambiar el enrutado de producción
// para conservar una URL que nadie usaba no valía el riesgo.
//
// ── La sesión se comprueba AQUÍ, una vez ─────────────────────────────
//
// Cada integración devuelve datos de un restaurante, y el diagnóstico de
// "falta una variable" lista nombres de variables: nada de eso puede
// quedar abierto a quien sepa la URL. Antes lo comprobaba cada
// integración por su cuenta; con dos, una se lo podía saltar. Ahora no
// se llega a ninguna sin pasar por aquí.

const { sesion } = require('../lib/integracion');
const toast = require('../lib/toast');
const tripleseat = require('../lib/tripleseat');
// El correo de la mañana no es una integración, pero vive aquí por lo
// mismo que ellas: el tope de 12 funciones está lleno, y aquí la sesión
// ya se comprueba una vez antes de repartir.
const report = require('../lib/morning-report');
const { cronToast } = require('../lib/toast-cron');
const { cronManana } = require('../lib/morning-cron');
const { cronTripleseat } = require('../lib/tripleseat-cron');
const { cronPerfil } = require('../lib/perfil-cron');
// Los avisos al teléfono (lib/push.js): encender, apagar y probar desde
// More › Notifications › Alerts, con la sesión de la app como todo lo
// demás. Tampoco es una integración; vive aquí por el tope de funciones.
const push = require('../lib/push');
const { cronServicio } = require('../lib/push-cron');
// El widget del iPhone (lib/widget-cron.js): las horas que no cubren el
// correo ni los avisos de la noche.
const { cronWidget } = require('../lib/widget-cron');

const PROVEEDORES = { toast, tripleseat, report, push: push.handler };

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const p = String((req.query && req.query.provider) || (req.body && req.body.provider) || '').toLowerCase();
  // El perfil de cada restaurante, una vez por la noche (lib/perfil-cron.js,
  // fase 2 del plan de aprendizaje). No es una integración: sólo le pide a
  // Supabase que lo calcule. Lo llama Vercel, sin sesión: exige CRON_SECRET.
  if (req.method === 'GET' && p === 'profile' && req.query && req.query.cron === 'nightly') {
    try { return await cronPerfil(req, res); }
    catch (e) { return res.status(500).json({ ok: false, error: String((e && e.message) || e) }); }
  }
  // Running out para el widget del iPhone, a las horas de más (3, 4, 5 y
  // 11 PM, vercel.json). Lo llama Vercel, sin sesión: exige CRON_SECRET.
  if (req.method === 'GET' && p === 'widget' && req.query && req.query.cron === 'sync') {
    try { return await cronWidget(req, res, toast); }
    catch (e) { return res.status(500).json({ ok: false, error: String((e && e.message) || e) }); }
  }
  const h = Object.prototype.hasOwnProperty.call(PROVEEDORES, p) ? PROVEEDORES[p] : null;
  if (!h) {
    return res.status(404).json({ ok: false, error: 'Unknown integration. Use: ' + Object.keys(PROVEEDORES).join(', ') });
  }
  // La carga diaria de Toast (lib/toast-cron.js). La llama Vercel con un
  // GET, sin sesión de la app: en su lugar exige el CRON_SECRET, que
  // comprueba toast-cron.js, y sólo hace la acción `sync` del día que
  // falte. Las puertas sin sesión son ésta, el correo, la de TripleSeat
  // (abajo) y la del perfil (arriba), todas con CRON_SECRET; cualquier
  // otro GET sigue en 405.
  if (req.method === 'GET' && p === 'toast' && req.query && req.query.cron === 'sync') {
    try { return await cronToast(req, res, h); }
    catch (e) { return res.status(500).json({ ok: false, error: String((e && e.message) || e) }); }
  }
  // El correo de la mañana, cada día (vercel.json). Lo llama Vercel, sin
  // sesión: cronManana exige CRON_SECRET, como la carga de Toast.
  if (req.method === 'GET' && p === 'report' && req.query && req.query.cron === 'morning') {
    try { return await cronManana(req, res); }
    catch (e) { return res.status(500).json({ ok: false, error: String((e && e.message) || e) }); }
  }
  // Los eventos de TripleSeat, una vez al día (lib/tripleseat-cron.js,
  // Axel 2026-12-02: "una petición al día debería ser más que
  // suficiente"). Lo llama Vercel, sin sesión: exige CRON_SECRET.
  if (req.method === 'GET' && p === 'tripleseat' && req.query && req.query.cron === 'sync') {
    try { return await cronTripleseat(req, res); }
    catch (e) { return res.status(500).json({ ok: false, error: String((e && e.message) || e) }); }
  }
  // Lo que se vende muy rápido esta noche (aviso D, lib/push-cron.js): una
  // vez por hora durante el servicio (vercel.json). Lo llama Vercel, sin
  // sesión: exige CRON_SECRET. Sin teléfonos que lo quieran, no hace nada.
  if (req.method === 'GET' && p === 'push' && req.query && req.query.cron === 'service') {
    try { return await cronServicio(req, res, toast); }
    catch (e) { return res.status(500).json({ ok: false, error: String((e && e.message) || e) }); }
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }
  try {
    const no = await sesion(req);
    if (no) return res.status(no.code).json({ ok: false, error: no.error });
  } catch (e) {
    return res.status(500).json({ ok: false, error: String((e && e.message) || e) });
  }
  return h(req, res);
};
