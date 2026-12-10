-- ── 054 · Renombrar a un nombre que dejó restos ──────────────────────
--
-- Axel, 2026-12-10: en Crown, "Casmigos Tequila Anejo" (le falta una a)
-- no se dejaba renombrar a "Casamigos Tequila Anejo". La 038 hacía
--   update item_shapes set item_name = nuevo where item_name = viejo
-- y la cuenta YA tenía una silueta guardada con el nombre nuevo (la del
-- producto de otra locación que se llama así, DEVELOP): el índice único
-- item_shapes (account_id, item_name) lo rechazaba y, como todo va en
-- una transacción, no se renombraba nada. Corregir una errata es justo
-- renombrar a un nombre que ya existe en algún sitio, así que el caso
-- no es raro: es el normal.
--
-- La 038 decía "si algo choca, no cambia nada y devuelve el error de
-- Postgres tal cual". Para lo que es de UN producto eso sigue bien. Lo
-- que cambia aquí es lo que se guarda POR NOMBRE y puede tener ya una
-- fila con el nombre nuevo sin que haya un producto con ese nombre en
-- esta locación (la función sigue negándose si lo hay):
--
--   item_shapes (compartida en la cuenta, única por nombre): si el
--     nombre nuevo ya tiene silueta, se queda ésa (es la de ese nombre,
--     de quien la use) y la del nombre viejo no se toca. La forma con la
--     que se cuenta es inventory_items.bottle_shape, que va con el
--     producto y no cambia.
--   bottle_images (única por item_norm): si el nombre nuevo ya tiene
--     imagen, se queda ésa y la del viejo no se toca.
--   count_zones (única por locación, nombre y zona): las del nombre
--     nuevo en esta locación son de un producto que ya no existe aquí;
--     se quitan, y entran las del producto que se renombra.
--   Las de una fila por SEMANA (inventory_snapshots, count_corrections,
--     sales_overrides, theoretical_exclusions): el historial del nombre
--     nuevo se UNE al del producto (es lo que se quiere al corregir una
--     errata). Sólo si los dos tienen la misma semana no se puede unir
--     sin tirar una de las dos: ahí se para, sin cambiar nada, y dice
--     qué tabla y cuántas semanas. No se borra historial de Pour·IQ.
--
-- Lo demás es la 038 tal cual. Probada contra un Postgres 16 con el caso
-- de Crown (falla con la 038, pasa con ésta) y con cada choque.

create or replace function public.rename_inventory_item(
  p_location text, p_old text, p_new text,
  p_old_norm text, p_new_norm text, p_new_code text default null
) returns jsonb language plpgsql as $$
declare
  v_loc_name text;
  v_account  text;
  v_n        int;
  v_out      jsonb := '{}'::jsonb;
  v_shared   boolean;
  t          text;
begin
  p_new := trim(coalesce(p_new, ''));
  if p_new = '' then raise exception 'The new name is empty.'; end if;

  select name, account_id::text into v_loc_name, v_account from public.locations where id::text = p_location;
  if v_loc_name is null then raise exception 'Location % was not found.', p_location; end if;

  if not exists (select 1 from public.inventory_items where location_id::text = p_location and item_name = p_old) then
    raise exception 'There is no item called "%" at %.', p_old, v_loc_name;
  end if;

  -- Sólo el código: no hay nombre que arrastrar.
  if p_new = p_old then
    update public.inventory_items set code = coalesce(p_new_code, code), updated_at = now()
      where location_id::text = p_location and item_name = p_old;
    get diagnostics v_n = row_count;
    return jsonb_build_object('inventory_items', v_n, 'renamed', false);
  end if;

  if exists (select 1 from public.inventory_items
             where location_id::text = p_location and lower(item_name) = lower(p_new) and item_name <> p_old) then
    raise exception 'There is already an item called "%" at %.', p_new, v_loc_name;
  end if;

  update public.inventory_items
     set item_name = p_new, code = coalesce(p_new_code, code), updated_at = now()
   where location_id::text = p_location and item_name = p_old;
  get diagnostics v_n = row_count;
  v_out := v_out || jsonb_build_object('inventory_items', v_n);

  -- Semanas que tienen los dos nombres: no se pueden unir.
  foreach t in array array['inventory_snapshots', 'count_corrections', 'sales_overrides', 'theoretical_exclusions'] loop
    execute format('select count(*) from public.%I a join public.%I b
                      on b.location_id = a.location_id and b.week_start = a.week_start
                    where a.location_id::text = $1 and a.item_name = $2 and b.item_name = $3', t, t)
      into v_n using p_location, p_old, p_new;
    if v_n > 0 then
      raise exception '"%" already has rows in % for % of the same weeks as "%" at %, from an older item. They cannot be joined, so nothing was renamed.',
        p_new, t, v_n, p_old, v_loc_name;
    end if;
  end loop;

  -- Las zonas que quedaron de un producto que ya no está aquí.
  delete from public.count_zones where location_id::text = p_location and item_name = p_new;
  get diagnostics v_n = row_count;
  if v_n > 0 then v_out := v_out || jsonb_build_object('count_zones_viejas', v_n); end if;

  foreach t in array array[
    'inventory_snapshots', 'count_corrections', 'count_zones', 'item_activity',
    'marginedge_links', 'marginedge_price_log', 'no_match_items', 'quick_order_drafts',
    'sales_aliases', 'sales_overrides', 'theoretical_exclusions', 'theoretical_sales', 'toast_item_links'
  ] loop
    execute format('update public.%I set item_name = $1 where location_id::text = $2 and item_name = $3', t)
      using p_new, p_location, p_old;
    get diagnostics v_n = row_count;
    v_out := v_out || jsonb_build_object(t, v_n);
  end loop;

  update public.toast_recipe_lines set item_name = p_new
   where item_name = p_old
     and recipe_id in (select id from public.toast_recipes where location_id::text = p_location);
  get diagnostics v_n = row_count;
  v_out := v_out || jsonb_build_object('toast_recipe_lines', v_n);

  update public.vendor_order_items set item_name = p_new
   where item_name = p_old
     and vendor_order_id in (select id from public.vendor_orders where location_id::text = p_location);
  get diagnostics v_n = row_count;
  v_out := v_out || jsonb_build_object('vendor_order_items', v_n);

  update public.inventory_aliases set item_norm = p_new_norm
   where location_id::text = p_location and item_norm = p_old_norm;
  get diagnostics v_n = row_count;
  v_out := v_out || jsonb_build_object('inventory_aliases', v_n);

  -- Las imágenes de ESTA locación son suyas.
  update public.bottle_images set item = p_new, item_norm = p_new_norm, updated_at = now()
   where item_norm = p_old_norm and location = v_loc_name
     and not exists (select 1 from public.bottle_images x where x.item_norm = p_new_norm);
  get diagnostics v_n = row_count;
  v_out := v_out || jsonb_build_object('bottle_images', v_n);

  -- Lo compartido en la cuenta, sólo si nadie más usa el nombre viejo.
  v_shared := exists (
    select 1 from public.inventory_items i join public.locations l on l.id = i.location_id
     where l.account_id::text = v_account and i.location_id::text <> p_location and i.item_name = p_old);
  if not v_shared then
    update public.item_barcodes set item_name = p_new where account_id::text = v_account and item_name = p_old;
    get diagnostics v_n = row_count;
    v_out := v_out || jsonb_build_object('item_barcodes', v_n);
    -- Si el nombre nuevo ya tiene silueta en la cuenta, se queda ésa.
    update public.item_shapes set item_name = p_new, updated_at = now()
     where account_id::text = v_account and item_name = p_old
       and not exists (select 1 from public.item_shapes x where x.account_id::text = v_account and x.item_name = p_new);
    get diagnostics v_n = row_count;
    v_out := v_out || jsonb_build_object('item_shapes', v_n);
    update public.bottle_images set item = p_new, item_norm = p_new_norm, updated_at = now()
     where item_norm = p_old_norm and location is null
       and not exists (select 1 from public.bottle_images x where x.item_norm = p_new_norm);
    get diagnostics v_n = row_count;
    v_out := v_out || jsonb_build_object('bottle_images_shared', v_n);
  end if;

  return v_out || jsonb_build_object('renamed', true, 'compartidas', v_shared);
end;
$$;
