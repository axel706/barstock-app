-- ── 072 · Groceries: las órdenes ─────────────────────────────────────
--
-- Axel, 2027-01-01 ("Construye la fase 3"): "después de contar
-- necesitamos ordenar". Una sola orden, a quien compra, sugerida hasta el
-- par y con la cantidad que él deje.
--
--   groceries_orders       una orden: cuándo y quién la hizo, a quién se
--                          le mandó. `sent_at` vacío = se marcó como
--                          pedida sin correo (o el correo no salió).
--   groceries_order_lines  qué se pidió en cada una y cuánto llegó.
--                          `arrived` en null = no se ha dicho. No es cero:
--                          cero es que no llegó. Lo llena la fase 4, al
--                          contar.
--
-- El correo que se recuerda es el de la última orden con `remember`: no
-- hace falta otra columna en groceries_settings.
--
-- `status`: 'draft' mientras se escriben sus líneas, 'placed' cuando ya
-- está entera, 'removed' si se marcó por error. Lo pedido sólo se escribe
-- en un borrador: una orden colocada no cambia de cantidades.
--
-- El nombre y la unidad van copiados en la línea: es lo que leyó quien
-- compra, aunque el producto cambie de nombre después.
--
-- QUÉ CAMBIA: crea DOS tablas vacías. No toca ninguna tabla ni ninguna
-- fila de las que ya hay. No va en Realtime. El bar no las lee. Se puede
-- correr dos veces sin daño.
--
-- QUIÉN: lee quien tiene la locación. Ordena quien no es bartender, o el
-- bartender al que se le dio "Make and send orders" (app_metadata.perms,
-- que sólo escribe el servidor). Lo que llegó lo puede poner también quien
-- cuenta: se sabe contando.
--
-- DESHACER (se pierden las órdenes):
--   drop table if exists public.groceries_order_lines;
--   drop table if exists public.groceries_orders;
--   notify pgrst, 'reload schema';

begin;

create table if not exists public.groceries_orders (
  id          uuid        primary key default gen_random_uuid(),
  location_id uuid        not null references public.locations(id) on delete cascade,
  count_id    uuid        references public.groceries_counts(id) on delete set null,
  status      text        not null default 'draft' check (status in ('draft', 'placed', 'removed')),
  created_at  timestamptz not null default now(),
  created_by  text,
  sent_to     text[],
  sent_at     timestamptz,
  remember    boolean     not null default false,
  updated_at  timestamptz not null default now(),
  unique (id, location_id)
);

create index if not exists groceries_orders_fecha
  on public.groceries_orders (location_id, created_at desc);

create table if not exists public.groceries_order_lines (
  order_id    uuid        not null,
  item_id     uuid        not null references public.groceries_items(id) on delete cascade,
  location_id uuid        not null,
  name        text        not null,
  unit        text        not null default 'each',
  qty         numeric     not null check (qty > 0),
  arrived     numeric     check (arrived >= 0),
  sort        integer     not null default 0,
  primary key (order_id, item_id),
  foreign key (order_id, location_id) references public.groceries_orders (id, location_id) on delete cascade
);

comment on table public.groceries_orders is
  'Una orden de Groceries (src/groceries-order.js). Nada del bar la lee. No está en Realtime.';
comment on table public.groceries_order_lines is
  'Qué se pidió en cada orden de Groceries y cuánto llegó; arrived null = no se ha dicho. No está en Realtime.';

alter table public.groceries_orders      enable row level security;
alter table public.groceries_order_lines enable row level security;
revoke all on public.groceries_orders, public.groceries_order_lines from anon, authenticated;
grant select, insert on public.groceries_orders, public.groceries_order_lines to authenticated;
-- Columna por columna: ni la fecha, ni de quién es, ni lo pedido cambian.
grant update (status, sent_to, sent_at, remember, updated_at) on public.groceries_orders to authenticated;
grant update (arrived) on public.groceries_order_lines to authenticated;

drop policy if exists groceries_orders_read on public.groceries_orders;
create policy groceries_orders_read on public.groceries_orders for select to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = groceries_orders.location_id));

drop policy if exists groceries_orders_insert on public.groceries_orders;
create policy groceries_orders_insert on public.groceries_orders for insert to authenticated
  with check (status = 'draft'
          and (count_id is null or exists (select 1 from public.groceries_counts c
                  where c.id = groceries_orders.count_id and c.location_id = groceries_orders.location_id))
          and exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = groceries_orders.location_id
                    and (a.role <> 'bartender' or coalesce(auth.jwt() -> 'app_metadata' -> 'perms', '[]'::jsonb) ? 'ordenes')));

-- Una quitada ya no vuelve, y una colocada no vuelve a borrador.
drop policy if exists groceries_orders_update on public.groceries_orders;
create policy groceries_orders_update on public.groceries_orders for update to authenticated
  using (status <> 'removed' and exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = groceries_orders.location_id
                    and (a.role <> 'bartender' or coalesce(auth.jwt() -> 'app_metadata' -> 'perms', '[]'::jsonb) ? 'ordenes')))
  with check (status <> 'draft' and exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = groceries_orders.location_id
                    and (a.role <> 'bartender' or coalesce(auth.jwt() -> 'app_metadata' -> 'perms', '[]'::jsonb) ? 'ordenes')));

drop policy if exists groceries_order_lines_read on public.groceries_order_lines;
create policy groceries_order_lines_read on public.groceries_order_lines for select to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = groceries_order_lines.location_id));

drop policy if exists groceries_order_lines_insert on public.groceries_order_lines;
create policy groceries_order_lines_insert on public.groceries_order_lines for insert to authenticated
  with check (arrived is null
          and exists (select 1 from public.groceries_orders o
                  where o.id = groceries_order_lines.order_id and o.status = 'draft')
          and exists (select 1 from public.groceries_items i
                  where i.id = groceries_order_lines.item_id and i.location_id = groceries_order_lines.location_id)
          and exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = groceries_order_lines.location_id
                    and (a.role <> 'bartender' or coalesce(auth.jwt() -> 'app_metadata' -> 'perms', '[]'::jsonb) ? 'ordenes')));

drop policy if exists groceries_order_lines_update on public.groceries_order_lines;
create policy groceries_order_lines_update on public.groceries_order_lines for update to authenticated
  using (exists (select 1 from public.groceries_orders o
                  where o.id = groceries_order_lines.order_id and o.status = 'placed')
         and exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = groceries_order_lines.location_id
                    and (a.role <> 'bartender' or coalesce(auth.jwt() -> 'app_metadata' -> 'perms', '[]'::jsonb) ?| array['ordenes', 'contar'])));

commit;

notify pgrst, 'reload schema';

-- Comprobación: 0 y 0.
select (select count(*) from public.groceries_orders) as ordenes,
       (select count(*) from public.groceries_order_lines) as lineas;
