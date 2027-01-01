-- ── 074 · Groceries: lo que llegó ────────────────────────────────────
--
-- Axel, 2027-01-01 ("construye la fase 4"): "conté 1, pedí 4, siguiente
-- conteo encontré 2, entonces sabe que usé 3". Para esa cuenta hace falta
-- saber cuánto ENTRÓ entre los dos conteos, y se dice contando: el número
-- viene puesto con lo pedido y se cambia si llegó otra cosa, o si alguien
-- compró por fuera.
--
--   groceries_arrivals  cuánto entró de cada producto desde la última vez
--                       que se contó. Una fila por producto y conteo.
--                       `qty` en null = no se ha dicho (se usa lo pedido).
--                       No es cero: cero es que no llegó nada, y lo que
--                       nunca llegó no cuenta como uso.
--
-- Aparte de groceries_numbers para no cambiar una tabla que ya existe.
-- `groceries_order_lines.arrived` (072) se queda sin usar: una entrega
-- tarde, o algo comprado sin orden, no cabe en la línea de una orden.
--
-- QUÉ CAMBIA: crea UNA tabla vacía. No toca ninguna tabla ni ninguna fila
-- de las que ya hay. No va en Realtime. El bar no la lee. Se puede correr
-- dos veces sin daño.
--
-- QUIÉN: los mismos que cuentan, y sólo en un conteo abierto.
--
-- DESHACER (se pierde lo que llegó):
--   drop table if exists public.groceries_arrivals;
--   notify pgrst, 'reload schema';

begin;

create table if not exists public.groceries_arrivals (
  count_id    uuid        not null,
  item_id     uuid        not null references public.groceries_items(id) on delete cascade,
  location_id uuid        not null,
  qty         numeric     check (qty >= 0),
  at          timestamptz not null default now(),
  primary key (count_id, item_id),
  foreign key (count_id, location_id) references public.groceries_counts (id, location_id) on delete cascade
);

comment on table public.groceries_arrivals is
  'Cuánto entró de cada producto de Groceries desde su conteo anterior (src/groceries-count.js); null = no se ha dicho. No está en Realtime.';

alter table public.groceries_arrivals enable row level security;
revoke all on public.groceries_arrivals from anon, authenticated;
grant select, insert, update on public.groceries_arrivals to authenticated;

drop policy if exists groceries_arrivals_read on public.groceries_arrivals;
create policy groceries_arrivals_read on public.groceries_arrivals for select to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = groceries_arrivals.location_id));

drop policy if exists groceries_arrivals_insert on public.groceries_arrivals;
create policy groceries_arrivals_insert on public.groceries_arrivals for insert to authenticated
  with check (exists (select 1 from public.groceries_counts c
                  where c.id = groceries_arrivals.count_id and c.status = 'open')
          and exists (select 1 from public.groceries_items i
                  where i.id = groceries_arrivals.item_id and i.location_id = groceries_arrivals.location_id)
          and exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = groceries_arrivals.location_id
                    and (a.role <> 'bartender' or coalesce(auth.jwt() -> 'app_metadata' -> 'perms', '[]'::jsonb) ? 'contar')));

drop policy if exists groceries_arrivals_update on public.groceries_arrivals;
create policy groceries_arrivals_update on public.groceries_arrivals for update to authenticated
  using (exists (select 1 from public.groceries_counts c
                  where c.id = groceries_arrivals.count_id and c.status = 'open')
         and exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = groceries_arrivals.location_id
                    and (a.role <> 'bartender' or coalesce(auth.jwt() -> 'app_metadata' -> 'perms', '[]'::jsonb) ? 'contar')))
  with check (exists (select 1 from public.groceries_counts c
                  where c.id = groceries_arrivals.count_id and c.status = 'open'));

commit;

notify pgrst, 'reload schema';

-- Comprobación: 0.
select count(*) as llegadas from public.groceries_arrivals;
