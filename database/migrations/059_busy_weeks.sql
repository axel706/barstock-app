-- ── Busy weeks: las semanas que se espera vender más (fase 3) ────────
--
-- Axel, 2026-12-14, sobre la lámina de la fase 3 ("Sí, constrúyela"):
-- Settings › Delivery › Busy weeks. Cada locación apunta sus semanas
-- fuertes (Christmas week, New Year's week…) con cuánto más espera
-- vender. Una orden que tiene que durar a través de una lleva lo
-- proporcional: días dentro / 7 × lo de una semana × el %. El primer año
-- el % lo pone él; después de la semana, los conteos dicen cuánto más se
-- usó de verdad y el año siguiente arranca de ese número.
--
-- Dos cosas, y sólo se AÑADEN: lo que ya hay no se toca.
--
--   busy_weeks    una fila por semana fuerte de una locación: el nombre,
--                 el lunes de la semana y el %. La lee y la escribe el
--                 teléfono con la llave pública, como count_skips.
--   weekly_usage  una vista: las botellas usadas por semana en cada
--                 locación (la suma de inventory_snapshots.used). Una
--                 fila por semana, no los cientos de productos, para
--                 medir cuánto más se usó una semana fuerte que las 4 de
--                 antes. security_invoker: con los permisos de quien la
--                 lee, como si leyera inventory_snapshots.
--
-- NO entran en la publicación de Realtime: nadie las escucha.
--
-- Deshacerlo:
--   drop view if exists public.weekly_usage;
--   drop table if exists public.busy_weeks;

create table if not exists public.busy_weeks (
  id           bigserial   primary key,
  location_id  uuid        not null references public.locations(id) on delete cascade,
  name         text        not null,
  -- El lunes de la semana (de lunes a domingo, como inventory_snapshots).
  week_start   date        not null,
  -- Cuánto más se espera vender, en %: 20 = un 20 % más que una semana normal.
  lift_pct     integer     not null default 20 check (lift_pct between 0 and 300),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (location_id, week_start)
);

create index if not exists busy_weeks_loc
  on public.busy_weeks (location_id, week_start);

alter table public.busy_weeks enable row level security;

drop policy if exists busy_weeks_read on public.busy_weeks;
create policy busy_weeks_read on public.busy_weeks for select using (true);

drop policy if exists busy_weeks_insert on public.busy_weeks;
create policy busy_weeks_insert on public.busy_weeks for insert with check (true);

drop policy if exists busy_weeks_update on public.busy_weeks;
create policy busy_weeks_update on public.busy_weeks for update using (true) with check (true);

drop policy if exists busy_weeks_delete on public.busy_weeks;
create policy busy_weeks_delete on public.busy_weeks for delete using (true);

create or replace view public.weekly_usage
  with (security_invoker = true) as
select s.location_id, s.week_start, round(sum(s.used)::numeric, 1) as used, count(*) as items
  from public.inventory_snapshots s
 where s.used is not null
 group by s.location_id, s.week_start;

grant select on public.weekly_usage to anon, authenticated;
