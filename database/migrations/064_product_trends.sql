-- ── Las tendencias de cada producto (la pantalla Trends) ─────────────
--
-- Axel, 2026-12-25: "Qué hay de tendencias por producto? (…) Woodford se
-- está usando como loco esta temporada, y sé que Aperol se dispara en
-- verano". Sobre lámina (la C, explicada como la A): "Constrúyela".
--
-- Una fila por locación con las botellas por semana de cada producto en
-- las últimas 57 semanas, en un jsonb de unas decenas de KB.
--   · Lo calcula la base de datos misma: un año de ventas de Toast (unas
--     36,000 filas en Crown) no sale de Supabase, sólo sale el resumen.
--   · Lo refresca el servidor cada noche (lib/perfil-cron.js) y los lunes
--     por la mañana, ya con el domingo cargado (lib/morning-cron.js).
--   · El teléfono lo lee una vez al día y lo guarda (src/tendencias.js).
--   · Aquí NO se decide qué sube ni qué tiene temporada: eso son reglas
--     y viven en un solo sitio, src/tendencias.js.
--   · NO está en la publicación de Realtime: nadie lo escucha.
--   · No reescribe nada: sólo LEE toast_sales, toast_sales_days,
--     toast_item_links, toast_recipes, toast_recipe_lines,
--     inventory_items e inventory_snapshots, y escribe esta tabla.
--
-- Qué hay en `trends` (v 1). Las semanas van de lunes a domingo, de la
-- más vieja a la más nueva; `lunes` es el lunes DESPUÉS de la última.
--   toast      { lunes, dias: [57] } días cargados de cada semana, o null
--              si la locación no tiene ventas de Toast
--   ventas     lo vendido en Toast, en botellas (la misma cuenta que
--              src/toast-usage.js: enlaces, recetas y modificadores):
--              p  el producto
--              w  [57] DÉCIMAS de botella por semana (35 = 3.5): enteros
--                 para que la fila pese menos (11 KB comprimida en Crown)
--              m  [12] el día que más se vendió, en décimas, de cada una de
--                 las últimas 12 semanas
--              t  sólo si las dos últimas van por encima: en qué se sirvió,
--                 [tipo, nombre, a la semana antes (8), ahora (2)]; tipo:
--                 r receta, g copas, s licor solo, b botella entera
--   conteo     { lunes, hay: [57] } en qué semanas hubo conteo
--   usos       lo mismo por conteo (inventory_snapshots.used), de los
--              productos que Toast no vende o de quien no tiene Toast:
--              { p, w }, con null donde ese producto no se contó
--
-- Con esto anda sin Toast, MarginEdge ni TripleSeat (Axel, 2026-12-12).
--
-- Deshacerlo:
--   drop function if exists public.refresh_product_trends();
--   drop function if exists public.product_trends(uuid, timestamptz);
--   drop table if exists public.product_trends_cache;

create table if not exists public.product_trends_cache (
  location_id  uuid        primary key references public.locations(id) on delete cascade,
  trends       jsonb       not null,
  computed_at  timestamptz not null default now()
);

comment on table public.product_trends_cache is
  'Botellas por semana de cada producto (Trends): lo calcula refresh_product_trends(). No está en Realtime.';

-- Lo escribe sólo el servidor; la llave pública sólo lee, como
-- restaurant_profiles (057).
alter table public.product_trends_cache enable row level security;
drop policy if exists product_trends_cache_read on public.product_trends_cache;
create policy product_trends_cache_read on public.product_trends_cache for select using (true);

-- ── El cálculo, para una locación ───────────────────────────────────
-- `ahora` es now() salvo para probarlo hacia atrás.
create or replace function public.product_trends(loc uuid, ahora timestamptz default now())
returns jsonb
language sql
stable
set search_path = public
as $$
with p0 as (select loc as l, date_trunc('week', ahora at time zone 'America/New_York')::date as lun),   -- PARAMS
-- El lunes hasta el que se cuenta en Toast: el de esta semana, o el de
-- antes si el domingo todavía no está cargado y completo.
p as materialized (
  select p0.l, p0.lun,
         case when exists (select 1 from toast_sales_days d where d.location_id = p0.l
                              and d.business_date = p0.lun - 1 and d.complete)
              then p0.lun else p0.lun - 7 end as h
    from p0
),
dias as (
  select (d.business_date - (p.h - 399)) / 7 as i, count(*) as n
    from toast_sales_days d, p
   where d.location_id = p.l and d.complete and d.business_date >= p.h - 399 and d.business_date < p.h
   group by 1
),
v as materialized (
  select s.business_date as dia, s.toast_item_guid as g, s.toast_item_name as nom, coalesce(s.mods, '') as mods,
         sum(s.quantity) as q
    from toast_sales s, p
   where s.location_id = p.l and s.business_date >= p.h - 399 and s.business_date < p.h
   group by 1, 2, 3, 4
),
-- Cada venta distinta una vez: la receta se busca aquí, no por día.
c as materialized (
  select x.*, lower(btrim(x.nom)) as n,
         (select coalesce(array_agg(lower(btrim(m)) order by o), '{}')
            from unnest(string_to_array(x.mods, ' · ')) with ordinality as z(m, o) where btrim(m) <> '') as ms
    from (select distinct g, nom, mods from v) x
),
nombres as materialized (
  select r.id, r.tipo, coalesce(nullif(btrim(r.name), ''), r.toast_name) as titulo, r.pending, lower(btrim(x)) as nm
    from toast_recipes r, p, unnest(array_append(coalesce(r.also, '{}'), r.toast_name)) as x
   where r.location_id = p.l
),
j as materialized (
  select c.*, k.status, k.kind, k.item_name as enlazado, k.pour_oz,
         case when k.status = 'confirmed' and k.kind = 'liquor'
              then (select n1.id from nombres n1 where n1.tipo = 'modifier' and n1.pending is null and n1.nm = any (c.ms)
                     order by array_position(c.ms, n1.nm), n1.id limit 1)
              when k.status is null
              then (select n2.id from nombres n2 where n2.tipo = 'cocktail' and n2.pending is null and n2.nm = c.n
                     order by n2.id limit 1) end as receta
    from c cross join p
    left join toast_item_links k on k.location_id = p.l and k.toast_item_guid = c.g
),
-- De cada venta, qué producto gasta y cuántas onzas (null: la botella).
u as materialized (
  select j.g, j.nom, j.mods, case when l.chosen then coalesce(j.enlazado, l.item_name) else l.item_name end as item,
         l.oz, 'r'::text as tipo, (select t.titulo from nombres t where t.id = j.receta limit 1) as que
    from j join toast_recipe_lines l on l.recipe_id = j.receta
   where (l.only_with is null or lower(btrim(l.only_with)) = any (j.ms))
     and not exists (select 1 from unnest(coalesce(l.not_with, '{}')) x where lower(btrim(x)) = any (j.ms))
  union all
  select j.g, j.nom, j.mods, j.enlazado, j.pour_oz,
         case when j.pour_oz is null then 'b' when j.kind = 'liquor' then 's' else 'g' end, ''
    from j where j.status = 'confirmed' and j.receta is null and j.enlazado is not null
),
tam as (
  select distinct on (i.item_name) i.item_name, nullif(i.bottle_size_ml, 0)::numeric as ml
    from inventory_items i, p where i.location_id = p.l order by i.item_name, i.bottle_size_ml desc nulls last
),
b as materialized (
  select u.item, u.tipo, u.que, v.dia, (v.dia - (p.h - 399)) / 7 as i, v.q,
         case when u.oz is null then v.q else v.q * u.oz * 29.5735 / coalesce(tam.ml, 750) end as bot
    from p cross join v join u using (g, nom, mods) left join tam on tam.item_name = u.item
   where u.item is not null
),
dia as (select item, i, dia, sum(bot) as bot from b group by 1, 2, 3),
sem as (select item, i, sum(bot) as bot, max(bot) as top from dia group by 1, 2),
prod as (
  select s.item,
         sum(s.bot) filter (where s.i >= 55) / 2.0 as ahora2,
         coalesce(sum(s.bot) filter (where s.i between 47 and 54), 0) / 8.0 as antes8
    from sem s group by 1
),
-- En qué se sirvió: lo de las 8 semanas de antes y lo de las 2 últimas.
serv as (
  select b.item, b.tipo, b.que,
         coalesce(sum(b.q) filter (where b.i between 47 and 54), 0) / 8.0 as qa,
         coalesce(sum(b.q) filter (where b.i >= 55), 0) / 2.0 as qb,
         coalesce(sum(b.bot) filter (where b.i >= 55), 0) / 2.0
           - coalesce(sum(b.bot) filter (where b.i between 47 and 54), 0) / 8.0 as sube
    from b join prod using (item)
   where b.i >= 47 and prod.ahora2 > prod.antes8 * 1.2
   group by 1, 2, 3
),
serv3 as (
  select item, jsonb_agg(jsonb_build_array(tipo, que, round(qa, 1), round(qb, 1)) order by sube desc) as t
    from (select s.*, row_number() over (partition by item order by sube desc) as k from serv s where sube > 0) x
   where k <= 3 group by item
),
-- Por conteo: lo usado de cada semana contada, por producto.
cont as materialized (
  select s.item_name as item, (s.week_start - (p.lun - 399)) / 7 as i, sum(greatest(s.used::numeric, 0)) as usado
    from inventory_snapshots s, p
   where s.location_id = p.l and s.used is not null and s.week_start >= p.lun - 399 and s.week_start < p.lun
   group by 1, 2
)
select jsonb_build_object(
  'v', 1,
  'toast', case when exists (select 1 from v) then (select jsonb_build_object('lunes', p.h,
      'dias', (select jsonb_agg(coalesce(d.n, 0) order by g.i) from generate_series(0, 56) g(i) left join dias d on d.i = g.i)) from p) end,
  'ventas', coalesce((
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('p', q.item,
             'w', (select jsonb_agg(round(coalesce(s.bot, 0) * 10)::int order by g.i) from generate_series(0, 56) g(i) left join sem s on s.item = q.item and s.i = g.i),
             'm', (select jsonb_agg(round(coalesce(s.top, 0) * 10)::int order by g.i) from generate_series(45, 56) g(i) left join sem s on s.item = q.item and s.i = g.i),
             't', t.t)) order by q.item)
      from prod q left join serv3 t on t.item = q.item), '[]'::jsonb),
  'conteo', case when exists (select 1 from cont) then (select jsonb_build_object('lunes', p.lun,
      'hay', (select jsonb_agg(case when exists (select 1 from cont x where x.i = g.i and x.usado > 0) then 1 else 0 end order by g.i) from generate_series(0, 56) g(i))) from p) end,
  'usos', coalesce((
    select jsonb_agg(jsonb_build_object('p', q.item,
             'w', (select jsonb_agg(round(s.usado * 10)::int order by g.i) from generate_series(0, 56) g(i) left join cont s on s.item = q.item and s.i = g.i)) order by q.item)
      from (select item from cont group by 1 having sum(usado) > 0) q
     where not exists (select 1 from sem s where s.item = q.item and s.i >= 45)), '[]'::jsonb)
);
$$;

-- ── Todas las locaciones ────────────────────────────────────────────
create or replace function public.refresh_product_trends()
returns integer
language plpgsql
security definer
set search_path = public
set statement_timeout = '55s'
as $$
declare n integer := 0; r record;
begin
  for r in select id from locations loop
    insert into product_trends_cache (location_id, trends, computed_at)
    values (r.id, product_trends(r.id), now())
    on conflict (location_id) do update set trends = excluded.trends, computed_at = excluded.computed_at;
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Sólo el servidor los corre: con la llave pública, ninguno.
revoke all on function public.product_trends(uuid, timestamptz) from public, anon, authenticated;
revoke all on function public.refresh_product_trends() from public, anon, authenticated;
grant execute on function public.product_trends(uuid, timestamptz) to service_role;
grant execute on function public.refresh_product_trends() to service_role;
