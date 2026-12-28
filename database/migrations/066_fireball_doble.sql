-- ── 066 · Fireball está guardado dos veces en Crown ───────────────────
--
-- Son dos filas iguales, creadas el mismo día (2026-06-08): mismo nombre,
-- código, par, precio, tamaño y conteo (3.45 el 2026-12-27). No son el 750
-- y el litro: los códigos de barras de los dos ya abren el mismo nombre.
-- El doble suma 3.45 botellas de más en los totales de Home y de Orders.
--
-- QUÉ CAMBIA: borra UNA de las dos filas, la que no se queda es idéntica.
-- El historial, las recetas y los códigos van por nombre y no se tocan.
-- Si no encuentra exactamente dos filas iguales, o hay un conteo abierto
-- en Crown, se niega y no cambia nada.
--
-- NO borres Fireball desde la app: borra por nombre y código, y se irían
-- las dos.
--
-- DESPUÉS: cierra y vuelve a abrir BarStock en cada teléfono y computadora
-- de Crown. Uno que siga abierto tiene las dos en memoria y las volvería a
-- subir al cerrar un conteo (no rompe nada: volvería a salir doble).
--
-- DESHACER: vuelve a poner la copia.
--   insert into public.inventory_items
--   select (jsonb_populate_record(i, jsonb_build_object('id', gen_random_uuid()))).*
--     from public.inventory_items i join public.locations l on l.id = i.location_id
--    where l.name = 'The Crown Tavern' and i.item_name = 'Fireball Cinnamon Whisky';

do $$
declare n int; iguales int; fuera uuid;
begin
  if exists (select 1 from public.locations where name = 'The Crown Tavern' and counting_since is not null) then
    raise exception 'There is a count open at Crown. Close it first. Nothing was changed.';
  end if;
  select count(*), count(distinct (to_jsonb(i) - 'id')) into n, iguales
    from public.inventory_items i join public.locations l on l.id = i.location_id
   where l.name = 'The Crown Tavern' and i.item_name = 'Fireball Cinnamon Whisky';
  if n <> 2 or iguales <> 1 then
    raise exception 'Expected 2 identical rows, found % (% different). Nothing was changed.', n, iguales;
  end if;
  select i.id into fuera from public.inventory_items i join public.locations l on l.id = i.location_id
   where l.name = 'The Crown Tavern' and i.item_name = 'Fireball Cinnamon Whisky' order by i.id desc limit 1;
  delete from public.inventory_items where id = fuera;
end $$;

-- Tiene que salir una sola fila.
select i.item_name, i.on_hand from public.inventory_items i join public.locations l on l.id = i.location_id
 where l.name = 'The Crown Tavern' and i.item_name = 'Fireball Cinnamon Whisky';
