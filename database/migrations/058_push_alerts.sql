-- ── Avisos al teléfono: lo que se va a acabar (push) ─────────────────
--
-- Axel, 2026-12-13: "me gustaría algo tipo N PRODUCTO SE VA A AGOTAR,
-- por qué y cuántos quedan". Vio las cuatro opciones de la lámina y
-- eligió TODAS ("TODAS! LO AMEEEEE"):
--   A  uno por producto, a las 8 AM (como mucho 3; el resto, en un resumen)
--   B  el resumen de la mañana, uno por locación
--   C  el día de pedido de cada proveedor
--   D  durante el servicio, cuando algo se vende muy por encima de lo normal
-- Se encienden en More › Notifications › Alerts, teléfono por teléfono.
--
-- Tres cosas, y sólo se AÑADEN: lo que ya hay no se toca.
--
--   push_subscriptions  un teléfono (o navegador) que encendió los avisos.
--                       La llave es el `endpoint` que da el navegador: un
--                       mismo teléfono que vuelve a encenderlos se pisa a
--                       sí mismo y no se duplica. Con quién es, qué
--                       locaciones sigue, qué avisos quiere (A, B, C, D) y
--                       sus horas de silencio.
--   push_sent           lo que ya se mandó, para no repetirlo: A una vez por
--                       producto (y otra sólo si su día se adelanta), C una
--                       vez por proveedor y día de pedido, D una vez por
--                       producto y noche. Se puede vaciar cuando se quiera:
--                       lo único que se pierde es la memoria de "ya avisé".
--   location_settings.push_who
--                       quién puede encender los avisos en esa locación:
--                       'admins' (quien lleva People and roles), 'orders'
--                       (quien puede hacer pedidos, lo de la lámina) o
--                       'everyone'.
--
-- Las dos tablas nuevas las lee y escribe SÓLO el servidor
-- (api/integrations.js, provider=push, con la llave service_role, que no
-- pasa por RLS). Llevan RLS encendido y ninguna política: con la llave
-- pública del navegador no se ven. El endpoint de un teléfono y sus dos
-- llaves bastan para mandarle avisos, así que no se dejan a la vista.
--
-- NO entran en la publicación de Realtime: nadie las escucha.
--
-- Deshacerlo:
--   drop table if exists public.push_sent;
--   drop table if exists public.push_subscriptions;
--   alter table public.location_settings drop column if exists push_who;

create table if not exists public.push_subscriptions (
  endpoint     text        primary key,
  p256dh       text        not null,
  auth         text        not null,
  user_id      uuid        not null,
  user_email   text,
  -- Las locaciones que sigue este teléfono (ids de locations).
  locations    uuid[]      not null default '{}',
  -- Qué avisos quiere: A, B, C, D (la lámina: A y C encendidos al empezar).
  kinds        text[]      not null default '{A,C}',
  -- Las horas de silencio, en hora de Nueva York. Lo que caiga dentro no
  -- se manda (no se guarda para después: un aviso viejo ya no sirve).
  quiet_start  time        not null default '01:00',
  quiet_end    time        not null default '07:30',
  user_agent   text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- La última vez que el servicio de avisos lo aceptó, y los fallos
  -- seguidos. Un teléfono que el servicio da por muerto (404/410) se borra.
  last_ok_at   timestamptz,
  failures     integer     not null default 0
);

comment on table public.push_subscriptions is
  'Teléfonos con los avisos de BarStock encendidos (058). Sólo el servidor la lee y escribe. No está en Realtime.';

create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

create table if not exists public.push_sent (
  id           bigserial   primary key,
  endpoint     text        not null,
  location_id  uuid,
  -- A, B, C, D, o T (la prueba de "Send a test alert").
  kind         text        not null,
  -- De qué: el producto (A, D), el proveedor y el día (C), el día (B).
  key          text        not null,
  -- Lo que hace falta para decidir la próxima vez: el día en que se
  -- acaba (A), la noche (D).
  info         jsonb,
  sent_at      timestamptz not null default now()
);

comment on table public.push_sent is
  'Lo que ya se avisó a cada teléfono, para no repetirlo (058). Sólo el servidor. No está en Realtime.';

create index if not exists push_sent_busca_idx on public.push_sent (endpoint, kind, key, sent_at desc);

alter table public.push_sent enable row level security;

alter table public.location_settings
  add column if not exists push_who text not null default 'orders'
    check (push_who in ('admins', 'orders', 'everyone'));

comment on column public.location_settings.push_who is
  'Quién puede encender los avisos al teléfono en esta locación: admins, orders (quien hace pedidos) o everyone (058).';
