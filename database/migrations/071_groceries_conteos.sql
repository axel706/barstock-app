-- ── 071 · Groceries: los conteos ─────────────────────────────────────
--
-- Axel, 2027-01-01 ("Sí, construye la fase 2"): contar la lista de la
-- 070 cada semana, pausar y cerrar, avisando de lo que faltó.
--
--   groceries_counts   un conteo. `status`: 'open' (también en pausa),
--                      'closed' o 'discarded'. Al cerrar se guardan sus
--                      tres cifras, para la lista de conteos.
--   groceries_numbers  cuánto había de cada producto en cada conteo.
--                      `qty` en null = no se contó. No es cero: cero es
--                      que se acabó.
--
-- Un solo conteo abierto por locación (lo cuida el índice): otro
-- teléfono continúa el mismo.
--
-- Un conteo cerrado ya no cambia: las reglas sólo dejan escribir en uno
-- abierto. Así el teléfono puede guardar los cerrados y no volver a
-- pedirlos, y un teléfono que vuelve sin señal no altera la historia.
--
-- QUÉ CAMBIA: crea DOS tablas vacías. No toca ninguna tabla ni ninguna
-- fila de las que ya hay. No va en Realtime. El bar no las lee. Se puede
-- correr dos veces sin daño.
--
-- QUIÉN: lee quien tiene la locación. Escribe quien no es bartender, o
-- el bartender al que se le dio "Count inventory" (app_metadata.perms,
-- que sólo escribe el servidor): los mismos que cuentan el bar.
--
-- DESHACER (se pierden los conteos):
--   drop table if exists public.groceries_numbers;
--   drop table if exists public.groceries_counts;
--   notify pgrst, 'reload schema';

begin;

create table if not exists public.groceries_counts (
  id          uuid        primary key default gen_random_uuid(),
  location_id uuid        not null references public.locations(id) on delete cascade,
  status      text        not null default 'open' check (status in ('open', 'closed', 'discarded')),
  started_at  timestamptz not null default now(),
  started_by  text,
  closed_at   timestamptz,
  closed_by   text,
  products    integer,
  counted     integer,
  outs        integer,
  updated_at  timestamptz not null default now(),
  unique (id, location_id),
  check (status <> 'closed' or closed_at is not null)
);

create unique index if not exists groceries_counts_uno
  on public.groceries_counts (location_id) where status = 'open';
create index if not exists groceries_counts_cerrados
  on public.groceries_counts (location_id, closed_at desc) where status = 'closed';

create table if not exists public.groceries_numbers (
  count_id    uuid        not null,
  item_id     uuid        not null references public.groceries_items(id) on delete cascade,
  location_id uuid        not null,
  qty         numeric     check (qty >= 0),
  at          timestamptz not null default now(),
  primary key (count_id, item_id),
  foreign key (count_id, location_id) references public.groceries_counts (id, location_id) on delete cascade
);

comment on table public.groceries_counts is
  'Un conteo de Groceries (src/groceries-count.js). Cerrado, ya no cambia. Nada del bar la lee. No está en Realtime.';
comment on table public.groceries_numbers is
  'Cuánto había de cada producto en cada conteo de Groceries; null = no se contó. No está en Realtime.';

alter table public.groceries_counts  enable row level security;
alter table public.groceries_numbers enable row level security;
revoke all on public.groceries_counts, public.groceries_numbers from anon, authenticated;
grant select, insert, update on public.groceries_counts, public.groceries_numbers to authenticated;

drop policy if exists groceries_counts_read on public.groceries_counts;
create policy groceries_counts_read on public.groceries_counts for select to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = groceries_counts.location_id));

drop policy if exists groceries_counts_insert on public.groceries_counts;
create policy groceries_counts_insert on public.groceries_counts for insert to authenticated
  with check (status = 'open' and exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = groceries_counts.location_id
                    and (a.role <> 'bartender' or coalesce(auth.jwt() -> 'app_metadata' -> 'perms', '[]'::jsonb) ? 'contar')));

drop policy if exists groceries_counts_update on public.groceries_counts;
create policy groceries_counts_update on public.groceries_counts for update to authenticated
  using (status = 'open' and exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = groceries_counts.location_id
                    and (a.role <> 'bartender' or coalesce(auth.jwt() -> 'app_metadata' -> 'perms', '[]'::jsonb) ? 'contar')))
  with check (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = groceries_counts.location_id
                    and (a.role <> 'bartender' or coalesce(auth.jwt() -> 'app_metadata' -> 'perms', '[]'::jsonb) ? 'contar')));

drop policy if exists groceries_numbers_read on public.groceries_numbers;
create policy groceries_numbers_read on public.groceries_numbers for select to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = groceries_numbers.location_id));

drop policy if exists groceries_numbers_insert on public.groceries_numbers;
create policy groceries_numbers_insert on public.groceries_numbers for insert to authenticated
  with check (exists (select 1 from public.groceries_counts c
                  where c.id = groceries_numbers.count_id and c.status = 'open')
          and exists (select 1 from public.groceries_items i
                  where i.id = groceries_numbers.item_id and i.location_id = groceries_numbers.location_id)
          and exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = groceries_numbers.location_id
                    and (a.role <> 'bartender' or coalesce(auth.jwt() -> 'app_metadata' -> 'perms', '[]'::jsonb) ? 'contar')));

drop policy if exists groceries_numbers_update on public.groceries_numbers;
create policy groceries_numbers_update on public.groceries_numbers for update to authenticated
  using (exists (select 1 from public.groceries_counts c
                  where c.id = groceries_numbers.count_id and c.status = 'open')
         and exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = groceries_numbers.location_id
                    and (a.role <> 'bartender' or coalesce(auth.jwt() -> 'app_metadata' -> 'perms', '[]'::jsonb) ? 'contar')))
  with check (exists (select 1 from public.groceries_counts c
                  where c.id = groceries_numbers.count_id and c.status = 'open'));

commit;

notify pgrst, 'reload schema';

-- Comprobación: 0 y 0.
select (select count(*) from public.groceries_counts) as conteos,
       (select count(*) from public.groceries_numbers) as numeros;
