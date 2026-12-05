-- ── Que nadie se dé acceso a una locación (Fase 0, paso 2) ──────────
--
-- El informe de seguridad de Supabase (2026-12-05): `user_location_access`
-- no tenía RLS. Con la llave pública, que está en el repo (es público),
-- cualquiera podía leer quién entra a qué locación y, peor, INSERTAR una
-- fila con su usuario y cualquier locación: el selector se la enseñaría y
-- lib/integracion.js le dejaría sincronizar sus ventas. Es la primera
-- porque abre todas las demás.
--
-- Quién la usa hoy:
--   · el navegador sólo LEE, y sólo lo suyo: src/location-access.js pide
--     `.eq('user_id', <el suyo>)` con supabase-js, que ya manda la sesión.
--   · todo lo que ESCRIBE es del servidor (api/admin.js: crear persona,
--     dar acceso, crear o borrar locación), y lo que comprueba acceso
--     (lib/integracion.js, api/backup.js) también: van con service_role,
--     que no pasa por RLS.
-- Así que la regla es: cada quien lee sus propias filas, y nadie con la
-- llave pública ni con una sesión escribe nada.
--
-- Deshacerlo (si algo deja de cargar locaciones):
--   drop policy if exists "ula_lee_lo_suyo" on public.user_location_access;
--   alter table public.user_location_access disable row level security;

alter table public.user_location_access enable row level security;

drop policy if exists "ula_lee_lo_suyo" on public.user_location_access;
create policy "ula_lee_lo_suyo" on public.user_location_access
  for select to authenticated
  using (user_id = auth.uid());
