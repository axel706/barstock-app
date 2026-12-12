-- ── Cada cuántas semanas se le pide a cada proveedor ─────────────────
--
-- Axel, 2026-12-11: "una opción donde decidas qué tan frecuente es el
-- ciclo, 1, 2, 3, 4 semanas, 5 semanas, 6 semanas, […] para que se
-- ajuste a cada usuario y no haya que ajustar el código todo el tiempo".
-- En Crown, Southern se pide cada dos semanas (2, 16 y 30 de noviembre)
-- y la sugerencia de cuánto pedir cubría sólo hasta la entrega de la
-- semana siguiente.
--
-- Una columna en vendor_defaults, la ficha de cada proveedor por
-- locación, al lado de delivery_day y delivery_time (032). Se pone en
-- Settings → Delivery, en la hoja de cada proveedor.
--
--   order_cycle_weeks  1 a 6. Null = cada semana (lo de siempre).
--
-- Sólo se AÑADE una columna: lo que ya hay no se toca. Sin correr esta
-- migración la app sigue igual (todo cada semana) y guarda el día y la
-- hora sin ella.

alter table public.vendor_defaults
  add column if not exists order_cycle_weeks smallint
    check (order_cycle_weeks between 1 and 6);

comment on column public.vendor_defaults.order_cycle_weeks is
  'Cada cuántas semanas se le pide a este proveedor, 1 a 6. Null = cada semana.';

-- Southern en Crown, cada dos semanas (lo que pidió Axel el 2026-12-11).
-- Sólo esa fila; las demás locaciones y proveedores quedan en semanal.
update public.vendor_defaults
   set order_cycle_weeks = 2, updated_at = now()
 where location_id = 'cb2ff3a7-ea10-4473-baba-8550257d7af3'   -- The Crown Tavern
   and upper(vendor) = 'SOUTHERN'
   and order_cycle_weeks is null;
