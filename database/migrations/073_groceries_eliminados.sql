-- ── 073 · Groceries: conteos eliminados ──────────────────────────────
--
-- Axel, 2027-01-01: "ahorita estoy haciendo conteos y órdenes de prueba
-- así que dame la opción para eliminarlos".
--
-- Un conteo cerrado no se deja cambiar (071), y eso sigue así: aquí sólo
-- se apunta que se eliminó, y la app lo deja fuera de todo. Ni el conteo
-- ni sus números se tocan; si fue un error, se quita su fila de aquí.
--
-- Una orden no la necesita: su regla (072) ya deja pasarla a 'removed'.
--
-- QUÉ CAMBIA: crea UNA tabla vacía. Ninguna otra tabla, regla ni fila.
-- QUIÉN: la leen los de la locación; apuntan los que cuentan en ella.
-- Nadie la cambia ni borra desde la app. No está en Realtime.
--
-- DESHACER: drop table if exists public.groceries_deleted_counts;

begin;

create table if not exists public.groceries_deleted_counts (
  count_id    uuid        primary key,
  location_id uuid        not null,
  deleted_by  text        check (char_length(deleted_by) <= 120),
  at          timestamptz not null default now(),
  foreign key (count_id, location_id) references public.groceries_counts (id, location_id) on delete cascade
);
create index if not exists groceries_deleted_counts_loc on public.groceries_deleted_counts (location_id);

comment on table public.groceries_deleted_counts is
  'Los conteos de Groceries que se eliminaron: la app los deja fuera (src/groceries-count.js). No está en Realtime.';

alter table public.groceries_deleted_counts enable row level security;
revoke all on public.groceries_deleted_counts from anon, authenticated;
grant select, insert on public.groceries_deleted_counts to authenticated;

drop policy if exists groceries_deleted_counts_read on public.groceries_deleted_counts;
create policy groceries_deleted_counts_read on public.groceries_deleted_counts for select to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = groceries_deleted_counts.location_id));

drop policy if exists groceries_deleted_counts_insert on public.groceries_deleted_counts;
create policy groceries_deleted_counts_insert on public.groceries_deleted_counts for insert to authenticated
  with check (exists (select 1 from public.groceries_counts c
                  where c.id = groceries_deleted_counts.count_id and c.status = 'closed')
          and exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = groceries_deleted_counts.location_id
                    and (a.role <> 'bartender' or coalesce(auth.jwt() -> 'app_metadata' -> 'perms', '[]'::jsonb) ? 'contar')));

commit;

notify pgrst, 'reload schema';

-- Comprobación: 0.
select count(*) as eliminados from public.groceries_deleted_counts;
