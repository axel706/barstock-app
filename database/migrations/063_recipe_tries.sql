-- 063 · Las pruebas de pour desde Counts (2026-12-21)
--
-- Axel, 2026-12-21 (lámina "Counts · recipes and pour tries", opción A):
-- en Counts, un producto que sale corto o de más varios conteos seguidos
-- enseña las recetas que lo usan, sugiere cambiar sus onzas "y probar esta
-- semana", y la app recuerda qué se cambió y en el siguiente conteo dice
-- si funcionó. Si no funcionó, apunta a overpour o merma (Axel, el mismo
-- día: "si los cambios en recetas no funcionan debería sugerir overpour o
-- waste").
--
-- Una fila por prueba. Las onzas de verdad siguen viviendo donde siempre
-- (toast_recipe_lines.oz y, para la copa de vino, toast_item_links.pour_oz):
-- esta tabla sólo recuerda qué eran antes, qué se pusieron y qué pasó.
--
--   item_name     la botella que se prueba (como en live_expected).
--   cycle_id      el ciclo de Live vs count del conteo que la sugirió.
--   gap_before    su diferencia en ese ciclo, en botellas (− corto, + de más).
--   sold_before   lo que Toast vendió de ella en ese ciclo, en botellas.
--   effect        cuántas botellas a la semana mueve el cambio, con lo
--                 vendido en ese ciclo: lo que el siguiente conteo
--                 debería acercar si el pour era la causa.
--   changes       [{ kind: 'line' | 'glass', id, recipe, label, before, after }]
--                 kind 'line': toast_recipe_lines.id; 'glass': el
--                 toast_item_guid de la copa de vino.
--   status        trying   aplicada, esperando el siguiente conteo
--                 kept     se queda como la receta
--                 stepped  se siguió con otro paso (otra fila, parent_id)
--                 undone   se deshizo
--                 overpour se deshizo: no era la receta, sino overpour o merma
--   judged_cycle_id, gap_after, verdict  lo que dijo el siguiente conteo
--                 (worked | better | same | past), al decidir.
--
-- La escribe src/pour-tries.js. Sin esta tabla, Counts sigue como antes:
-- enseña las recetas y no ofrece probar. No va en Realtime.

create table if not exists public.recipe_tries (
  id              bigserial   primary key,
  location_id     uuid        not null,
  item_name       text        not null,
  parent_id       bigint      references public.recipe_tries (id) on delete set null,
  cycle_id        uuid,
  gap_before      numeric,
  sold_before     numeric,
  effect          numeric,
  changes         jsonb       not null default '[]',
  status          text        not null default 'trying'
                  check (status in ('trying', 'kept', 'stepped', 'undone', 'overpour')),
  judged_cycle_id uuid,
  gap_after       numeric,
  verdict         text        check (verdict in ('worked', 'better', 'same', 'past')),
  started_at      timestamptz not null default now(),
  started_by      text,
  decided_at      timestamptz,
  decided_by      text
);

create index if not exists recipe_tries_producto
  on public.recipe_tries (location_id, item_name, started_at desc);

alter table public.recipe_tries enable row level security;

drop policy if exists recipe_tries_read on public.recipe_tries;
create policy recipe_tries_read
  on public.recipe_tries for select
  using (true);

drop policy if exists recipe_tries_insert on public.recipe_tries;
create policy recipe_tries_insert
  on public.recipe_tries for insert
  with check (true);

drop policy if exists recipe_tries_update on public.recipe_tries;
create policy recipe_tries_update
  on public.recipe_tries for update
  using (true) with check (true);
