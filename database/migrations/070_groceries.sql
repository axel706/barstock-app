-- ── 070 · Groceries: lo que no es alcohol, aparte del bar ─────────────
--
-- Axel, 2027-01-01: Will's & Bill's cuenta cada semana lo que no es
-- alcohol (café, jugos, latas, syrups) en una hoja de papel, y lo quiere
-- en la app, "independiente del conteo de alcohol". Eligió una sección
-- propia, con un switch por locación en Settings › Counting.
--
-- Fase 1: la lista con su par y el switch. Los conteos y las órdenes
-- llegan en otra migración.
--
--   groceries_settings  una fila por locación: si la sección está
--                       encendida. Sin fila = apagada.
--   groceries_items     un producto de la lista. `section` es su grupo en
--                       la hoja ("Cans"); `unit`, cómo se cuenta ('each',
--                       'case', 'box', 'bag' o 'gallon'); `par` en null = todavía no tiene;
--                       `active` en false = quitado, sin borrar su
--                       historia. El mismo nombre puede estar en dos
--                       grupos (Coca Cola en botella y en lata).
--
-- QUÉ CAMBIA: crea DOS tablas vacías. No toca ninguna tabla ni ninguna
-- fila de las que ya hay. No va en Realtime. El bar no las lee, y nada de
-- aquí lee las del bar. Se puede correr dos veces sin daño.
--
-- QUIÉN: como order_suggestions (067): cada quien lee sólo sus
-- locaciones, y escribe sólo si su acceso no es de bartender. Desde la
-- app no se borra nada: quitar un producto es active = false.
--
-- DESHACER (se pierde la lista):
--   drop table if exists public.groceries_items;
--   drop table if exists public.groceries_settings;
--   notify pgrst, 'reload schema';

begin;

create table if not exists public.groceries_settings (
  location_id uuid        primary key references public.locations(id) on delete cascade,
  enabled     boolean     not null default false,
  updated_at  timestamptz not null default now()
);

create table if not exists public.groceries_items (
  id          uuid        primary key default gen_random_uuid(),
  location_id uuid        not null references public.locations(id) on delete cascade,
  name        text        not null check (btrim(name) <> ''),
  section     text        not null check (btrim(section) <> ''),
  unit        text        not null default 'each' check (unit in ('each', 'case', 'box', 'bag', 'gallon')),
  par         numeric     check (par >= 0),
  sort        integer     not null default 0,
  active      boolean     not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Dos veces el mismo producto en el mismo grupo partiría su conteo. Uno
-- quitado no estorba: se puede volver a agregar.
create unique index if not exists groceries_items_uno
  on public.groceries_items (location_id, lower(btrim(section)), lower(btrim(name))) where active;

comment on table public.groceries_settings is
  'Si la sección Groceries está encendida en una locación (src/groceries.js). No está en Realtime.';
comment on table public.groceries_items is
  'La lista de lo que no es alcohol, con su par (src/groceries.js). Nada del bar la lee. No está en Realtime.';

alter table public.groceries_settings enable row level security;
alter table public.groceries_items    enable row level security;
revoke all on public.groceries_settings, public.groceries_items from anon, authenticated;
grant select, insert, update on public.groceries_settings, public.groceries_items to authenticated;

drop policy if exists groceries_settings_read on public.groceries_settings;
create policy groceries_settings_read on public.groceries_settings for select to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = groceries_settings.location_id));

drop policy if exists groceries_settings_insert on public.groceries_settings;
create policy groceries_settings_insert on public.groceries_settings for insert to authenticated
  with check (exists (select 1 from public.user_location_access a
                       where a.user_id = auth.uid() and a.location_id = groceries_settings.location_id and a.role <> 'bartender'));

drop policy if exists groceries_settings_update on public.groceries_settings;
create policy groceries_settings_update on public.groceries_settings for update to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = groceries_settings.location_id and a.role <> 'bartender'))
  with check (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = groceries_settings.location_id and a.role <> 'bartender'));

drop policy if exists groceries_items_read on public.groceries_items;
create policy groceries_items_read on public.groceries_items for select to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = groceries_items.location_id));

drop policy if exists groceries_items_insert on public.groceries_items;
create policy groceries_items_insert on public.groceries_items for insert to authenticated
  with check (exists (select 1 from public.user_location_access a
                       where a.user_id = auth.uid() and a.location_id = groceries_items.location_id and a.role <> 'bartender'));

drop policy if exists groceries_items_update on public.groceries_items;
create policy groceries_items_update on public.groceries_items for update to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = groceries_items.location_id and a.role <> 'bartender'))
  with check (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = groceries_items.location_id and a.role <> 'bartender'));

commit;

notify pgrst, 'reload schema';

-- Comprobación: 0 y 0.
select (select count(*) from public.groceries_settings) as encendidas,
       (select count(*) from public.groceries_items) as productos;
