-- ── El widget del iPhone: Running out ya calculado ───────────────────
--
-- Axel, 2026-12-14 (lámina "B1 ajustada": pestañas Running out | Events,
-- las siluetas de verdad llenas hasta su nivel contra el par, el día en
-- que se acaba, y la B. de BarStock). Un widget de la pantalla de inicio
-- no puede llevar llave (el repo es público y la llave pública se va a
-- cerrar con la Fase 0; una sesión caduca en una hora), así que no
-- calcula nada: lee lo que el servidor YA calculó.
--
-- El servidor (lib/widget-cron.js) escribe aquí la lista de lo que no
-- llega al domingo, la MISMA del correo de la mañana
-- (morning-report.agotan), con la silueta de cada botella (los puntos de
-- su perfil, ya simplificados) y su nivel contra el par: a las 8 AM, con
-- el correo, y cada hora del servicio, con los avisos de la noche. Una
-- tarea programada de Claude lo lee con el conector de Supabase y lo
-- publica en el widget.
--
-- Qué locaciones: las que tienen fila aquí con `activo`. La migración
-- pone la de Crown Tavern (lo que pidió Axel); otra se añade con una fila
-- y se quita con `activo = false`. Así ni el correo ni la noche calculan
-- de más para una locación que nadie mira.
--
-- RLS encendido y ninguna política, como push_subscriptions (058): la
-- escribe y la lee sólo quien va con service_role (el servidor y el
-- conector de Supabase); con la llave pública del navegador no se ve.
-- No entra en Realtime.
--
-- Deshacerlo:
--   drop table if exists public.widget_running_out;

create table if not exists public.widget_running_out (
  location_id  uuid        primary key references public.locations(id) on delete cascade,
  activo       boolean     not null default true,
  -- Cuándo se calculó lo que hay en `items` (y en qué corrida: morning o
  -- service), y el último intento con su resultado. Un fallo NO borra lo
  -- de antes: el widget sigue enseñando lo último bueno con su hora.
  computed_at  timestamptz,
  run          text,
  intento_at   timestamptz,
  ok           boolean,
  error        text,
  -- 'ok', 'counting', 'history' o 'error', lo mismo que `prevision` del
  -- correo: sin previsión no es "nada se acaba".
  prevision    text,
  hoy          date,
  items        jsonb       not null default '[]'::jsonb
);

comment on table public.widget_running_out is
  'Running out ya calculado para el widget del iPhone (060). Lo escribe el servidor (lib/widget-cron.js); sólo service_role. No está en Realtime.';

alter table public.widget_running_out enable row level security;

insert into public.widget_running_out (location_id)
select id from public.locations where name = 'The Crown Tavern'
on conflict (location_id) do nothing;
