-- ── 065 · Un producto, varios tamaños ─────────────────────────────────
--
-- Axel, 2026-12-27: "al escanear un código de barras, debería abrir el
-- producto, contarlo y el conteo sumar a un solo producto". Lámina "Un
-- producto, varios tamaños", opción 1.
--
-- item_sizes: qué otros tamaños tiene cada producto en cada locación. La
-- lee el panel de conteo (los botones 1 L | 750 ml) y la escribe la caja
-- "Sizes" de la ficha (src/tamanos.js).
--
-- QUÉ CAMBIA: crea UNA tabla vacía y un disparador que, al renombrar un
-- producto, renombra también sus tamaños. No toca ninguna fila de las que
-- ya hay: ni conteos, ni pares, ni códigos de barras, ni órdenes. La
-- unidad de todo sigue siendo inventory_items.bottle_size_ml.
--
-- Sin esta tabla la app sigue como antes. La versión de main no la lee.
-- No va en Realtime.
--
-- QUIÉN: a diferencia de las tablas viejas (`using (true)`), aquí cada
-- quien lee sólo sus locaciones, y escribe sólo si su acceso no es de
-- bartender. Sin sesión no se lee ni se escribe nada. Se apoya en
-- user_location_access, donde cada quien lee lo suyo (051).
--
-- DESHACER (vuelve todo a como estaba; se pierden sólo los tamaños
-- añadidos desde entonces, no los conteos):
--   drop trigger if exists item_sizes_renombrar on public.inventory_items;
--   drop function if exists public.item_sizes_renombrar();
--   drop table if exists public.item_sizes;
--   notify pgrst, 'reload schema';

begin;

create table if not exists public.item_sizes (
  location_id uuid        not null references public.locations(id) on delete cascade,
  item_name   text        not null,
  size_ml     integer     not null check (size_ml > 0),
  vendor_code text,                       -- el código del vendor de ESTE tamaño (paso de órdenes)
  price       numeric,                    -- y su precio
  created_at  timestamptz not null default now(),
  created_by  text,
  primary key (location_id, item_name, size_ml)
);

alter table public.item_sizes enable row level security;
revoke all on public.item_sizes from anon;
grant select, insert, update, delete on public.item_sizes to authenticated;

drop policy if exists item_sizes_read on public.item_sizes;
create policy item_sizes_read on public.item_sizes for select to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = item_sizes.location_id));

drop policy if exists item_sizes_insert on public.item_sizes;
create policy item_sizes_insert on public.item_sizes for insert to authenticated
  with check (exists (select 1 from public.user_location_access a
                       where a.user_id = auth.uid() and a.location_id = item_sizes.location_id and a.role <> 'bartender'));

drop policy if exists item_sizes_update on public.item_sizes;
create policy item_sizes_update on public.item_sizes for update to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = item_sizes.location_id and a.role <> 'bartender'))
  with check (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = item_sizes.location_id and a.role <> 'bartender'));

drop policy if exists item_sizes_delete on public.item_sizes;
create policy item_sizes_delete on public.item_sizes for delete to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = item_sizes.location_id and a.role <> 'bartender'));

-- Al renombrar un producto, sus tamaños van con él (como live_expected en
-- la 040). SECURITY DEFINER: el renombrado lo puede hacer una sesión que
-- no pasa por las reglas de arriba, y los tamaños no deben quedarse atrás.
-- Si el nombre nuevo ya tenía ese tamaño, se queda el que estaba.
create or replace function public.item_sizes_renombrar() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from public.item_sizes v
   where v.location_id = new.location_id and v.item_name = old.item_name
     and exists (select 1 from public.item_sizes n
                  where n.location_id = v.location_id and n.item_name = new.item_name and n.size_ml = v.size_ml);
  update public.item_sizes set item_name = new.item_name
   where location_id = new.location_id and item_name = old.item_name;
  return new;
end;
$$;
revoke all on function public.item_sizes_renombrar() from public, anon, authenticated;

drop trigger if exists item_sizes_renombrar on public.inventory_items;
create trigger item_sizes_renombrar after update of item_name on public.inventory_items
  for each row when (old.item_name is distinct from new.item_name)
  execute function public.item_sizes_renombrar();

commit;

notify pgrst, 'reload schema';
