-- ── 076 · HouStock: las categorías ───────────────────────────────────
--
-- Corrida el 2027-01-01 (Axel: "Sí, corre el SQL").
--
-- Axel, 2027-01-01, sobre Inventory de HouStock: "irian las categorias,
-- ejemplo groceries, supplies, food depende que categorias y productos
-- agreguemos". Así que la categoría no es una lista cerrada: se crea con
-- el nombre que se le ponga, por locación, y se puede renombrar, ordenar o
-- quitar. Cada una tiene lo que ya sabe hacer Groceries: productos con
-- par, conteo, lo que llegó, orden y uso por semana.
--
-- Groceries sigue en SUS tablas y sale como una categoría más. Por qué no
-- una columna en ellas: main y develop usan la misma base, y el Groceries
-- que está en main lee TODOS los productos de la locación. Lo que se
-- pusiera en Supplies saldría mezclado ahí hasta subir el código nuevo. Por
-- lo mismo, ninguna categoría se puede llamar "Groceries".
--
-- QUÉ CAMBIA: crea OCHO tablas vacías: house_categories y las de Groceries
-- (070 a 074) con otro nombre y su categoría. No toca ninguna tabla ni
-- ninguna fila de las que ya hay. No va en Realtime. Se puede correr dos
-- veces sin daño.
--
-- QUIÉN: las mismas reglas que Groceries. Además, un producto de una
-- categoría no entra en el conteo ni en la orden de otra. Quitar una
-- categoría es active = false, sin borrar su historia.
--
-- DESHACER (se pierden las categorías nuevas; Groceries no):
--   drop table if exists public.house_order_lines;
--   drop table if exists public.house_orders;
--   drop table if exists public.house_arrivals;
--   drop table if exists public.house_deleted_counts;
--   drop table if exists public.house_numbers;
--   drop table if exists public.house_counts;
--   drop table if exists public.house_items;
--   drop table if exists public.house_categories;
--   notify pgrst, 'reload schema';

begin;

create table if not exists public.house_categories (
  id          uuid        primary key default gen_random_uuid(),
  location_id uuid        not null references public.locations(id) on delete cascade,
  name        text        not null check (char_length(btrim(name)) between 1 and 30 and lower(btrim(name)) <> 'groceries'),
  sort        integer     not null default 0,
  active      boolean     not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, location_id)
);

-- Dos "Supplies" en la misma locación no se distinguirían.
create unique index if not exists house_categories_una
  on public.house_categories (location_id, lower(btrim(name))) where active;

create table if not exists public.house_items (
  id          uuid        primary key default gen_random_uuid(),
  location_id uuid        not null references public.locations(id) on delete cascade,
  category_id uuid        not null,
  name        text        not null check (btrim(name) <> ''),
  section     text        not null check (btrim(section) <> ''),
  unit        text        not null default 'each' check (unit in ('each', 'case', 'box', 'bag', 'gallon', 'roll', 'pack')),
  par         numeric     check (par >= 0),
  sort        integer     not null default 0,
  active      boolean     not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  foreign key (category_id, location_id) references public.house_categories (id, location_id) on delete cascade
);

-- Dos veces el mismo producto en el mismo grupo partiría su conteo. Uno
-- quitado no estorba: se puede volver a agregar.
create unique index if not exists house_items_uno
  on public.house_items (location_id, category_id, lower(btrim(section)), lower(btrim(name))) where active;

comment on table public.house_categories is
  'Las categorías de HouStock de una locación, con el nombre que se les ponga. Groceries no va aquí: tiene sus tablas. No está en Realtime.';
comment on table public.house_items is
  'Los productos de las categorías de HouStock, con su par. Nada del bar ni de Groceries la lee. No está en Realtime.';

alter table public.house_categories enable row level security;
alter table public.house_items    enable row level security;
revoke all on public.house_categories, public.house_items from anon, authenticated;
grant select, insert on public.house_categories, public.house_items to authenticated;
-- Columna por columna: un producto no cambia de categoría ni de locación.
grant update (name, sort, active, updated_at) on public.house_categories to authenticated;
grant update (name, section, unit, par, sort, active, updated_at) on public.house_items to authenticated;

drop policy if exists house_categories_read on public.house_categories;
create policy house_categories_read on public.house_categories for select to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = house_categories.location_id));

drop policy if exists house_categories_insert on public.house_categories;
create policy house_categories_insert on public.house_categories for insert to authenticated
  with check (exists (select 1 from public.user_location_access a
                       where a.user_id = auth.uid() and a.location_id = house_categories.location_id and a.role <> 'bartender'));

drop policy if exists house_categories_update on public.house_categories;
create policy house_categories_update on public.house_categories for update to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = house_categories.location_id and a.role <> 'bartender'))
  with check (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = house_categories.location_id and a.role <> 'bartender'));

drop policy if exists house_items_read on public.house_items;
create policy house_items_read on public.house_items for select to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = house_items.location_id));

drop policy if exists house_items_insert on public.house_items;
create policy house_items_insert on public.house_items for insert to authenticated
  with check (exists (select 1 from public.user_location_access a
                       where a.user_id = auth.uid() and a.location_id = house_items.location_id and a.role <> 'bartender'));

drop policy if exists house_items_update on public.house_items;
create policy house_items_update on public.house_items for update to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = house_items.location_id and a.role <> 'bartender'))
  with check (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = house_items.location_id and a.role <> 'bartender'));

create table if not exists public.house_counts (
  id          uuid        primary key default gen_random_uuid(),
  location_id uuid        not null references public.locations(id) on delete cascade,
  category_id uuid        not null,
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
  check (status <> 'closed' or closed_at is not null),
  foreign key (category_id, location_id) references public.house_categories (id, location_id) on delete cascade
);

create unique index if not exists house_counts_uno
  on public.house_counts (location_id, category_id) where status = 'open';
create index if not exists house_counts_cerrados
  on public.house_counts (location_id, category_id, closed_at desc) where status = 'closed';

create table if not exists public.house_numbers (
  count_id    uuid        not null,
  item_id     uuid        not null references public.house_items(id) on delete cascade,
  location_id uuid        not null,
  qty         numeric     check (qty >= 0),
  at          timestamptz not null default now(),
  primary key (count_id, item_id),
  foreign key (count_id, location_id) references public.house_counts (id, location_id) on delete cascade
);

comment on table public.house_counts is
  'Un conteo de una categoría de HouStock. Cerrado, ya no cambia. No está en Realtime.';
comment on table public.house_numbers is
  'Cuánto había de cada producto en cada conteo; null = no se contó. No está en Realtime.';

alter table public.house_counts  enable row level security;
alter table public.house_numbers enable row level security;
revoke all on public.house_counts, public.house_numbers from anon, authenticated;
grant select, insert on public.house_counts, public.house_numbers to authenticated;
grant update (status, closed_at, closed_by, products, counted, outs, updated_at) on public.house_counts to authenticated;
grant update on public.house_numbers to authenticated;

drop policy if exists house_counts_read on public.house_counts;
create policy house_counts_read on public.house_counts for select to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = house_counts.location_id));

drop policy if exists house_counts_insert on public.house_counts;
create policy house_counts_insert on public.house_counts for insert to authenticated
  with check (status = 'open' and exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = house_counts.location_id
                    and (a.role <> 'bartender' or coalesce(auth.jwt() -> 'app_metadata' -> 'perms', '[]'::jsonb) ? 'contar')));

drop policy if exists house_counts_update on public.house_counts;
create policy house_counts_update on public.house_counts for update to authenticated
  using (status = 'open' and exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = house_counts.location_id
                    and (a.role <> 'bartender' or coalesce(auth.jwt() -> 'app_metadata' -> 'perms', '[]'::jsonb) ? 'contar')))
  with check (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = house_counts.location_id
                    and (a.role <> 'bartender' or coalesce(auth.jwt() -> 'app_metadata' -> 'perms', '[]'::jsonb) ? 'contar')));

drop policy if exists house_numbers_read on public.house_numbers;
create policy house_numbers_read on public.house_numbers for select to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = house_numbers.location_id));

drop policy if exists house_numbers_insert on public.house_numbers;
create policy house_numbers_insert on public.house_numbers for insert to authenticated
  with check (exists (select 1 from public.house_counts c
                  join public.house_items i on i.location_id = c.location_id and i.category_id = c.category_id
                  where c.id = house_numbers.count_id and c.status = 'open'
                    and i.id = house_numbers.item_id and i.location_id = house_numbers.location_id)
          and exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = house_numbers.location_id
                    and (a.role <> 'bartender' or coalesce(auth.jwt() -> 'app_metadata' -> 'perms', '[]'::jsonb) ? 'contar')));

drop policy if exists house_numbers_update on public.house_numbers;
create policy house_numbers_update on public.house_numbers for update to authenticated
  using (exists (select 1 from public.house_counts c
                  where c.id = house_numbers.count_id and c.status = 'open')
         and exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = house_numbers.location_id
                    and (a.role <> 'bartender' or coalesce(auth.jwt() -> 'app_metadata' -> 'perms', '[]'::jsonb) ? 'contar')))
  with check (exists (select 1 from public.house_counts c
                  where c.id = house_numbers.count_id and c.status = 'open'));

create table if not exists public.house_orders (
  id          uuid        primary key default gen_random_uuid(),
  location_id uuid        not null references public.locations(id) on delete cascade,
  category_id uuid        not null,
  count_id    uuid        references public.house_counts(id) on delete set null,
  status      text        not null default 'draft' check (status in ('draft', 'placed', 'removed')),
  created_at  timestamptz not null default now(),
  created_by  text,
  sent_to     text[],
  sent_at     timestamptz,
  remember    boolean     not null default false,
  updated_at  timestamptz not null default now(),
  unique (id, location_id),
  foreign key (category_id, location_id) references public.house_categories (id, location_id) on delete cascade
);

create index if not exists house_orders_fecha
  on public.house_orders (location_id, category_id, created_at desc);

create table if not exists public.house_order_lines (
  order_id    uuid        not null,
  item_id     uuid        not null references public.house_items(id) on delete cascade,
  location_id uuid        not null,
  name        text        not null,
  unit        text        not null default 'each',
  qty         numeric     not null check (qty > 0),
  arrived     numeric     check (arrived >= 0),
  sort        integer     not null default 0,
  primary key (order_id, item_id),
  foreign key (order_id, location_id) references public.house_orders (id, location_id) on delete cascade
);

comment on table public.house_orders is
  'Una orden de una categoría de HouStock. No está en Realtime.';
comment on table public.house_order_lines is
  'Qué se pidió en cada orden; arrived null = no se ha dicho. No está en Realtime.';

alter table public.house_orders      enable row level security;
alter table public.house_order_lines enable row level security;
revoke all on public.house_orders, public.house_order_lines from anon, authenticated;
grant select, insert on public.house_orders, public.house_order_lines to authenticated;
-- Columna por columna: ni la fecha, ni de quién es, ni lo pedido cambian.
grant update (status, sent_to, sent_at, remember, updated_at) on public.house_orders to authenticated;
grant update (arrived) on public.house_order_lines to authenticated;

drop policy if exists house_orders_read on public.house_orders;
create policy house_orders_read on public.house_orders for select to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = house_orders.location_id));

drop policy if exists house_orders_insert on public.house_orders;
create policy house_orders_insert on public.house_orders for insert to authenticated
  with check (status = 'draft'
          and (count_id is null or exists (select 1 from public.house_counts c
                  where c.id = house_orders.count_id and c.location_id = house_orders.location_id and c.category_id = house_orders.category_id))
          and exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = house_orders.location_id
                    and (a.role <> 'bartender' or coalesce(auth.jwt() -> 'app_metadata' -> 'perms', '[]'::jsonb) ? 'ordenes')));

-- Una quitada ya no vuelve, y una colocada no vuelve a borrador.
drop policy if exists house_orders_update on public.house_orders;
create policy house_orders_update on public.house_orders for update to authenticated
  using (status <> 'removed' and exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = house_orders.location_id
                    and (a.role <> 'bartender' or coalesce(auth.jwt() -> 'app_metadata' -> 'perms', '[]'::jsonb) ? 'ordenes')))
  with check (status <> 'draft' and exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = house_orders.location_id
                    and (a.role <> 'bartender' or coalesce(auth.jwt() -> 'app_metadata' -> 'perms', '[]'::jsonb) ? 'ordenes')));

drop policy if exists house_order_lines_read on public.house_order_lines;
create policy house_order_lines_read on public.house_order_lines for select to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = house_order_lines.location_id));

drop policy if exists house_order_lines_insert on public.house_order_lines;
create policy house_order_lines_insert on public.house_order_lines for insert to authenticated
  with check (arrived is null
          and exists (select 1 from public.house_orders o
                  join public.house_items i on i.location_id = o.location_id and i.category_id = o.category_id
                  where o.id = house_order_lines.order_id and o.status = 'draft'
                    and i.id = house_order_lines.item_id and i.location_id = house_order_lines.location_id)
          and exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = house_order_lines.location_id
                    and (a.role <> 'bartender' or coalesce(auth.jwt() -> 'app_metadata' -> 'perms', '[]'::jsonb) ? 'ordenes')));

drop policy if exists house_order_lines_update on public.house_order_lines;
create policy house_order_lines_update on public.house_order_lines for update to authenticated
  using (exists (select 1 from public.house_orders o
                  where o.id = house_order_lines.order_id and o.status = 'placed')
         and exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = house_order_lines.location_id
                    and (a.role <> 'bartender' or coalesce(auth.jwt() -> 'app_metadata' -> 'perms', '[]'::jsonb) ?| array['ordenes', 'contar'])));

create table if not exists public.house_deleted_counts (
  count_id    uuid        primary key,
  location_id uuid        not null,
  deleted_by  text        check (char_length(deleted_by) <= 120),
  at          timestamptz not null default now(),
  foreign key (count_id, location_id) references public.house_counts (id, location_id) on delete cascade
);
create index if not exists house_deleted_counts_loc on public.house_deleted_counts (location_id);

comment on table public.house_deleted_counts is
  'Los conteos eliminados: la app los deja fuera. No está en Realtime.';

alter table public.house_deleted_counts enable row level security;
revoke all on public.house_deleted_counts from anon, authenticated;
grant select, insert on public.house_deleted_counts to authenticated;

drop policy if exists house_deleted_counts_read on public.house_deleted_counts;
create policy house_deleted_counts_read on public.house_deleted_counts for select to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = house_deleted_counts.location_id));

drop policy if exists house_deleted_counts_insert on public.house_deleted_counts;
create policy house_deleted_counts_insert on public.house_deleted_counts for insert to authenticated
  with check (exists (select 1 from public.house_counts c
                  where c.id = house_deleted_counts.count_id and c.status = 'closed')
          and exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = house_deleted_counts.location_id
                    and (a.role <> 'bartender' or coalesce(auth.jwt() -> 'app_metadata' -> 'perms', '[]'::jsonb) ? 'contar')));

create table if not exists public.house_arrivals (
  count_id    uuid        not null,
  item_id     uuid        not null references public.house_items(id) on delete cascade,
  location_id uuid        not null,
  qty         numeric     check (qty >= 0),
  at          timestamptz not null default now(),
  primary key (count_id, item_id),
  foreign key (count_id, location_id) references public.house_counts (id, location_id) on delete cascade
);

comment on table public.house_arrivals is
  'Cuánto entró de cada producto desde su conteo anterior; null = no se ha dicho. No está en Realtime.';

alter table public.house_arrivals enable row level security;
revoke all on public.house_arrivals from anon, authenticated;
grant select, insert, update on public.house_arrivals to authenticated;

drop policy if exists house_arrivals_read on public.house_arrivals;
create policy house_arrivals_read on public.house_arrivals for select to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = house_arrivals.location_id));

drop policy if exists house_arrivals_insert on public.house_arrivals;
create policy house_arrivals_insert on public.house_arrivals for insert to authenticated
  with check (exists (select 1 from public.house_counts c
                  join public.house_items i on i.location_id = c.location_id and i.category_id = c.category_id
                  where c.id = house_arrivals.count_id and c.status = 'open'
                    and i.id = house_arrivals.item_id and i.location_id = house_arrivals.location_id)
          and exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = house_arrivals.location_id
                    and (a.role <> 'bartender' or coalesce(auth.jwt() -> 'app_metadata' -> 'perms', '[]'::jsonb) ? 'contar')));

drop policy if exists house_arrivals_update on public.house_arrivals;
create policy house_arrivals_update on public.house_arrivals for update to authenticated
  using (exists (select 1 from public.house_counts c
                  where c.id = house_arrivals.count_id and c.status = 'open')
         and exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = house_arrivals.location_id
                    and (a.role <> 'bartender' or coalesce(auth.jwt() -> 'app_metadata' -> 'perms', '[]'::jsonb) ? 'contar')))
  with check (exists (select 1 from public.house_counts c
                  where c.id = house_arrivals.count_id and c.status = 'open'));

commit;

notify pgrst, 'reload schema';

-- Comprobación: 8.
select count(*) as tablas from pg_tables where schemaname = 'public' and tablename like 'house\_%';
