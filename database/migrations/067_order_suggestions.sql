-- ── 067 · Lo que la app sugirió en cada orden ─────────────────────────
--
-- Axel, 2026-12-28: "siento que las sugerencias están muy infladas…
-- debemos tener un plan y sistema correcto". Eligió la opción 2 del plan
-- (docs/plan-margen.md). Hasta hoy la app no guardaba lo que sugería, así
-- que no había forma de saber si acertó.
--
-- order_suggestions: una fila por orden mandada. La escribe la app al
-- mandar la orden (src/sugerido-guardado.js) y le pone el resultado al
-- cerrar el conteo.
--
--   order_id      la orden (vendor_orders.app_order_id).
--   week_start    el lunes de su semana, como inventory_snapshots.
--   weeks         cuántas semanas tiene que durar (2 si se pide cada dos).
--   arrives_at    cuándo llega; next_at, cuándo llega la siguiente.
--   lines         un elemento por producto de ese proveedor: lo que había,
--                 su par, lo que se pidió, `hoy` (lo sugerido en pantalla)
--                 y `nueva` (lo que habría dicho el margen que aprende).
--   result        { estado: 'ok' | 'sin_conteo', hoy, nueva, items }:
--                 cuántos quedaron cortos, justos o de más con cada una.
--   evaluated_at  cuándo se miró; null = todavía no se puede.
--
-- QUÉ CAMBIA: crea UNA tabla vacía. No toca ninguna fila de las que ya hay:
-- ni conteos, ni pares, ni órdenes. Se puede correr dos veces sin daño y
-- sin perder lo guardado.
--
-- Sin esta tabla la app sigue igual, en develop y en main. No va en
-- Realtime.
--
-- QUIÉN: como item_sizes (065): cada quien lee sólo sus locaciones, y
-- escribe sólo si su acceso no es de bartender. Sin sesión, nada. Nadie
-- borra desde la app.
--
-- DESHACER (se pierden sólo estas notas, nada más las usa):
--   drop table if exists public.order_suggestions;
--   notify pgrst, 'reload schema';

begin;

create table if not exists public.order_suggestions (
  id           bigint generated always as identity primary key,
  location_id  uuid        not null references public.locations(id) on delete cascade,
  order_id     text        not null,
  vendor       text        not null,
  ordered_at   timestamptz not null,
  week_start   date        not null,
  weeks        integer     not null default 1 check (weeks between 1 and 12),
  arrives_at   timestamptz not null,
  next_at      timestamptz not null,
  version      integer     not null default 1,
  lines        jsonb       not null default '[]' check (jsonb_typeof(lines) = 'array'),
  result       jsonb,
  evaluated_at timestamptz,
  created_at   timestamptz not null default now(),
  unique (location_id, order_id)
);

comment on table public.order_suggestions is
  'Lo que la app sugirió en cada orden y si acertó (src/sugerido-guardado.js). No está en Realtime.';

create index if not exists order_suggestions_semana
  on public.order_suggestions (location_id, week_start);

alter table public.order_suggestions enable row level security;
revoke all on public.order_suggestions from anon, authenticated;
grant select, insert, update on public.order_suggestions to authenticated;

drop policy if exists order_suggestions_read on public.order_suggestions;
create policy order_suggestions_read on public.order_suggestions for select to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = order_suggestions.location_id));

drop policy if exists order_suggestions_insert on public.order_suggestions;
create policy order_suggestions_insert on public.order_suggestions for insert to authenticated
  with check (exists (select 1 from public.user_location_access a
                       where a.user_id = auth.uid() and a.location_id = order_suggestions.location_id and a.role <> 'bartender'));

drop policy if exists order_suggestions_update on public.order_suggestions;
create policy order_suggestions_update on public.order_suggestions for update to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = order_suggestions.location_id and a.role <> 'bartender'))
  with check (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = order_suggestions.location_id and a.role <> 'bartender'));

commit;

notify pgrst, 'reload schema';
