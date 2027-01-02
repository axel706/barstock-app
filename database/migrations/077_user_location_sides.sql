-- ── BORRADOR · 077 · BarStock, HouStock o los dos, por persona ────────
--
-- NO SE HA CORRIDO. Espera el sí de Axel.
--
-- Axel, 2027-01-01: "si más adelante le quiero dar acceso a BarStock
-- debería poder, o darle acceso a HouStock a alguien que actualmente ya
-- tiene acceso a BarStock". Dos switches por locación en People.
--
--   user_location_sides   una fila por persona y locación en la que se ha
--                         elegido. `bar`: abre BarStock. `house`: abre
--                         HouStock; null = nadie lo ha tocado.
--
-- SIN FILA = COMO HOY: BarStock sí, y HouStock donde está encendido para
-- quien no sea bartender. Por eso no hay que rellenar nada: quien hoy lo
-- abre lo sigue abriendo, y nadie más (lo que Axel eligió: "prendido a
-- quienes hoy ya pueden abrirlo").
--
-- POR QUÉ UNA TABLA Y NO DOS COLUMNAS en user_location_access: People
-- guarda a una persona BORRANDO sus filas de allí y volviéndolas a poner.
-- Main y develop usan la misma base, y el People de main no conoce las
-- columnas: al cambiar cualquier cosa de alguien se perdería lo elegido, y
-- a quien sólo tuviera HouStock le volvería BarStock. Aquí no llega.
--
-- QUÉ CAMBIA: crea UNA tabla vacía y añade UNA regla a cada tabla de
-- HouStock y de Groceries (15). No cambia ni quita ninguna regla de las que
-- hay, ni toca una sola fila. Las nuevas son `restrictive`: se suman a las
-- de siempre, y sólo cierran donde `house` es false. groceries_settings (el
-- switch de la locación) queda como está. No va en Realtime. Se puede
-- correr dos veces sin daño.
--
-- LO QUE NO HACE: cerrar las tablas del bar a quien sólo tiene HouStock. La
-- app no se las pide y el servidor no le da Toast, MarginEdge ni respaldos,
-- pero casi ninguna tabla del bar mira todavía quién lee (Fase 0).
--
-- QUIÉN: cada quien lee lo suyo. Escribirla, sólo el servidor
-- (api/admin.js), como user_location_access.
--
-- DESHACER (todos vuelven a como están hoy): el bloque del final.

begin;

create table if not exists public.user_location_sides (
  user_id     uuid        not null references auth.users(id) on delete cascade,
  location_id uuid        not null references public.locations(id) on delete cascade,
  bar         boolean     not null default true,
  house       boolean,
  updated_at  timestamptz not null default now(),
  primary key (user_id, location_id),
  -- Ninguno de los dos no es una fila: es no tener la locación.
  constraint user_location_sides_alguno check (bar or house is true)
);

comment on table public.user_location_sides is
  'Qué abre cada persona en cada locación: BarStock (bar) y HouStock (house; null = como antes de haber switches). Sin fila, como antes. La escribe sólo api/admin.js. No está en Realtime.';

alter table public.user_location_sides enable row level security;
revoke all on public.user_location_sides from anon, authenticated;
grant select on public.user_location_sides to authenticated;
grant select, insert, update, delete on public.user_location_sides to service_role;

drop policy if exists user_location_sides_lo_suyo on public.user_location_sides;
create policy user_location_sides_lo_suyo on public.user_location_sides
  for select to authenticated using (user_id = (select auth.uid()));

-- A quien se le apagó HouStock en una locación, la base no se lo enseña ni
-- se lo deja escribir allí, por mucho que la app se lo pida.
do $$
declare t text;
begin
  foreach t in array array[
    'groceries_items', 'groceries_counts', 'groceries_numbers', 'groceries_orders',
    'groceries_order_lines', 'groceries_deleted_counts', 'groceries_arrivals',
    'house_categories', 'house_items', 'house_counts', 'house_numbers', 'house_orders',
    'house_order_lines', 'house_deleted_counts', 'house_arrivals'
  ] loop
    execute format('drop policy if exists %I on public.%I', t || '_lado', t);
    execute format(
      'create policy %I on public.%I as restrictive for all to authenticated
         using (location_id not in (select s.location_id from public.user_location_sides s
                                     where s.user_id = (select auth.uid()) and s.house is false))
         with check (location_id not in (select s.location_id from public.user_location_sides s
                                     where s.user_id = (select auth.uid()) and s.house is false))',
      t || '_lado', t);
  end loop;
end $$;

commit;

notify pgrst, 'reload schema';

-- Comprobación: 0 y 15.
select (select count(*) from public.user_location_sides) as filas,
       (select count(*) from pg_policies where schemaname = 'public' and permissive = 'RESTRICTIVE'
          and policyname like '%\_lado') as reglas;

-- ── DESHACER ─────────────────────────────────────────────────────────
-- begin;
-- do $$ declare p record; begin
--   for p in select tablename, policyname from pg_policies where schemaname = 'public'
--              and permissive = 'RESTRICTIVE' and policyname = tablename || '_lado' loop
--     execute format('drop policy %I on public.%I', p.policyname, p.tablename);
--   end loop;
-- end $$;
-- drop table if exists public.user_location_sides;
-- commit;
-- notify pgrst, 'reload schema';
