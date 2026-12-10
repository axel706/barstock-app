-- ── 055 · item_activity es una VISTA: renombrar no la toca ───────────
--
-- Axel, 2026-12-10, con la 054 ya corrida y el aviso nuevo del teléfono:
--   "Not renamed · The database said: cannot update view "item_activity""
--
-- La 038 metió item_activity en la lista de tablas a renombrar porque
-- sale en information_schema con location_id e item_name. Pero no es una
-- tabla: es una vista agrupada sobre inventory_snapshots (la última
-- semana con movimiento de cada producto), y una vista con GROUP BY no
-- se puede actualizar. Postgres lo rechaza al PLANEAR el update, haya o
-- no filas, así que renombrar un producto ha fallado SIEMPRE con esta
-- función; no se veía porque el error se escribía fuera de la pantalla.
--
-- No hay nada que hacerle a la vista: sale de inventory_snapshots, que
-- sí se renombra, y dice el nombre nuevo sola.
--
-- La 054 arregló un choque de verdad (item_shapes), pero venía DESPUÉS
-- de éste en la función y se probó en un Postgres local donde
-- item_activity se había creado como tabla: por eso pasó la prueba y
-- falló en la base. Esta vez: (1) en el Postgres local item_activity es
-- la vista, con la definición copiada de la base; (2) en la base de
-- verdad se pidió el plan (EXPLAIN, sin ejecutar) de cada update y del
-- delete de la función y de sus cuatro disparadores, con el rol de la
-- app: todos se pueden planear menos el de item_activity.
--
-- Lo demás es la 054 tal cual.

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
    'inventory_snapshots', 'count_corrections', 'count_zones',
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
