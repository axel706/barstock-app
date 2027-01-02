-- ── 075 · Órdenes encendidas o apagadas, por locación ────────────────
--
-- Axel, 2027-01-01: "Necesito otro switch para apagar “orders” […] la
-- persona que va a hacer las ordenes en the jockey se rehusa a usar la
-- funcion de la app, asi que basicamente la quiere para inventario nada
-- mas". Plan "The Jockey sin Orders", fase 1.
--
-- location_settings.orders_enabled: si la locación pide desde la app. Se
-- cambia en Settings › Orders and email (src/orders-switch.js). Apagada
-- sólo esconde: no borra ni cambia órdenes, conteos, facturas ni pares,
-- y al encenderla todo sigue donde estaba.
--
-- QUÉ CAMBIA: añade UNA columna, encendida en todas las locaciones. Nada
-- cambia en ninguna hasta que alguien la apague. Una locación sin fila en
-- location_settings cuenta como encendida. La versión de main no la lee.
--
-- Hereda los permisos de location_settings (no tiene RLS, como antes). No
-- está en Realtime. Correrla dos veces no hace daño.
--
-- DESHACER (todas vuelven a enseñar las órdenes):
--   alter table public.location_settings drop column if exists orders_enabled;
--   notify pgrst, 'reload schema';

begin;

alter table public.location_settings
  add column if not exists orders_enabled boolean not null default true;

comment on column public.location_settings.orders_enabled is
  'Si la locación pide desde la app (src/orders-switch.js). false sólo esconde las órdenes; no borra nada.';

commit;

-- Para que la app la vea sin esperar.
notify pgrst, 'reload schema';

-- Comprobación: todas encendidas.
select count(*) as locaciones, count(*) filter (where orders_enabled) as encendidas from public.location_settings;
