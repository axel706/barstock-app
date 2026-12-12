// ── El perfil de cada restaurante, una vez por la noche ──────────────
//
// Fase 2 del plan de aprendizaje (Axel, 2026-12-12: "hagamos la fase 2").
// Vercel llama aquí una vez al día (vercel.json, 07:00 UTC, madrugada en
// Nueva York) y esto sólo le pide a Supabase que corra
// refresh_restaurant_profiles() (migración 057). El cálculo entero pasa
// DENTRO de la base de datos: las 8 semanas de órdenes no viajan, sólo
// vuelve el número de locaciones calculadas. Así no suma salida de datos
// de Supabase.
//
// Sin la migración 057 todavía corrida, PostgREST no encuentra la función
// (404 / PGRST202): se contesta 200 y "skipped", para que el cron no salga
// como fallo mientras la migración espera.
//
// Exige CRON_SECRET, como las demás puertas de cron.
const { pedir, valor, cronAutorizado } = require('./integracion');

async function refrescar() {
  const base = valor('SUPABASE_URL').replace(/\/+$/, '');
  const llave = valor('SUPABASE_SERVICE_ROLE_KEY');
  if (!base || !llave) return { ok: false, error: 'Supabase is not configured in this deployment.' };
  const r = await pedir(base + '/rest/v1/rpc/refresh_restaurant_profiles', {
    method: 'POST',
    headers: { apikey: llave, Authorization: 'Bearer ' + llave, 'Content-Type': 'application/json' },
    body: '{}'
  }, 'Supabase');
  if (r.ok) return { ok: true, locaciones: typeof r.cuerpo === 'number' ? r.cuerpo : null };
  const codigo = r.cuerpo && r.cuerpo.code;
  if (r.status === 404 || codigo === 'PGRST202' || codigo === '42883') {
    return { ok: true, skipped: 'Migration 057 has not been run yet.' };
  }
  return { ok: false, status: r.status, error: String((r.cuerpo && r.cuerpo.message) || r.texto || 'Supabase did not answer.').slice(0, 300) };
}

async function cronPerfil(req, res) {
  const no = cronAutorizado(req, 'the nightly restaurant profile');
  if (no) return res.status(no.code).json({ ok: false, error: no.error });
  const r = await refrescar();
  return res.status(r.ok ? 200 : 502).json(r);
}

module.exports = { refrescar, cronPerfil };
