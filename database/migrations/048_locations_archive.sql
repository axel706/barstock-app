-- ── 048 · Archivar una locación, y borrar una que nunca se contó ──────
--
-- Axel, 2026-12-02: "así como tenemos opciones para editar accesos a
-- personas […] no tengo ninguna opción para crear o eliminar locaciones".
-- Lámina "Settings › Locations", opción B.
--
-- 1. ARCHIVAR (archived_at / archived_by): la locación sale del selector,
--    de los correos de la mañana y de las cargas de Toast, pero no se
--    borra NADA. Restore la devuelve. Es lo que se hace con una locación
--    con historia.
--
-- 2. BORRAR (delete_location): sólo una locación sin ningún conteo
--    cerrado (DEVELOP, una creada por error). Borrar la fila de
--    `locations` NO basta: 25 tablas caen en cascada, pero otras ~20
--    guardan la locación sin llave foránea (por location_id o por
--    location_name: count_sessions, toast_sales, stock_checks, …) y se
--    quedarían huérfanas; una locación nueva con el mismo nombre
--    heredaría sus conteos. La lista sale de information_schema AL
--    CORRER, no de una lista escrita aquí: una tabla nueva entra sola.
--    Todo en una transacción: o todo o nada.
--    No se tocan: app_logs (es el registro) e
--    inventory_items_backup_20260817 (un respaldo viejo de la cuenta).
--    weekly_briefings tiene llave SIN cascada: se borra antes, o la
--    llave impediría borrar la locación.
--
-- La función sólo la puede llamar el servidor (service_role): con RLS en
-- using (true), dejársela a anon sería dejar borrar a cualquiera.

alter table public.locations add column if not exists archived_at timestamptz;
alter table public.locations add column if not exists archived_by text;

create or replace function public.delete_location(p_location text, p_confirm text)
returns jsonb language plpgsql as $$
declare
  v_name text;
  v_n    int;
  v_out  jsonb := '{}'::jsonb;
  r      record;
begin
  select name into v_name from public.locations where id::text = p_location;
  if v_name is null then raise exception 'Location % was not found.', p_location; end if;
  if coalesce(trim(p_confirm), '') <> v_name then
    raise exception 'Type "%" exactly to delete it.', v_name;
  end if;
  if exists (select 1 from public.count_sessions where location_name = v_name and finished_at is not null) then
    raise exception '% has closed counts. Archive it instead: deleting would erase its history.', v_name;
  end if;

  for r in
    select c.table_name, c.column_name
    from information_schema.columns c
    join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
    where c.table_schema = 'public' and t.table_type = 'BASE TABLE'
      and c.column_name in ('location_id', 'location_name')
      and c.table_name not in ('locations', 'app_logs', 'inventory_items_backup_20260817')
    order by (c.table_name = 'weekly_briefings') desc, c.table_name, c.column_name
  loop
    if r.column_name = 'location_id' then
      execute format('delete from public.%I where location_id::text = $1', r.table_name) using p_location;
    else
      execute format('delete from public.%I where location_name = $1', r.table_name) using v_name;
    end if;
    get diagnostics v_n = row_count;
    if v_n > 0 then
      v_out := v_out || jsonb_build_object(r.table_name, coalesce((v_out ->> r.table_name)::int, 0) + v_n);
    end if;
  end loop;

  delete from public.locations where id::text = p_location;
  return jsonb_build_object('name', v_name, 'borrado', v_out);
end $$;

revoke all on function public.delete_location(text, text) from public, anon, authenticated;
grant execute on function public.delete_location(text, text) to service_role;
