-- ── El perfil de cada restaurante (fase 2 del plan de aprendizaje) ───
--
-- Axel, 2026-12-11: que la app aprenda cómo trabaja cada restaurante:
-- qué día se le pide a cada proveedor, cada cuánto, cuándo llega, y que
-- una orden fuera del ciclo cuente como que algo se quedó corto. Y que se
-- guarde compacto, para no leer de Supabase de más.
-- Axel, 2026-12-12: "hagamos la fase 2 y esperamos después del lunes para
-- la 3". Esta fase SÓLO aprende y guarda: la sugerencia de cuánto pedir
-- no lo usa todavía (eso es la fase 3).
--
-- Una fila por locación con todo el perfil en un jsonb de pocos KB.
--   · Lo calcula la base de datos misma (restaurant_profile), así que las
--     8 semanas de órdenes no salen de Supabase: sólo sale el resumen.
--   · Lo refresca el servidor una vez al día (lib/perfil-cron.js, desde
--     el cron de Vercel) con refresh_restaurant_profiles().
--   · El teléfono lo lee una vez al día y lo guarda (src/perfil.js).
--   · NO está en la publicación de Realtime: nadie lo escucha.
--   · No reescribe nada: sólo LEE vendor_orders, vendor_order_items,
--     vendor_defaults e inventory_snapshots, y escribe esta tabla.
--
-- Qué hay en `profile` (v 1):
--   proveedores  una por proveedor con órdenes regulares en 8 semanas:
--                ordenes (días distintos), dia_orden (Mon…), cada_semanas
--                (lo visto: la mediana entre órdenes), ciclo_puesto (lo de
--                Settings › Delivery), coincide, dia_llega, horas_a_llegar,
--                ultima (el día de la última orden)
--   compras      cada producto comprado fuera del ciclo (quick orders y la
--                tienda; las transferencias NO), con su proveedor de
--                siempre (casa), cuántos días faltaban para la siguiente
--                entrega de ese proveedor, lo que se calcula que había, el
--                uso por día y si se quedó corto:
--                  no_alcanzaba   sin comprarlo, al llegar el camión
--                                 quedaba menos de una botella
--                  alcanzaba      había para llegar (evento, plan…)
--                  sin_proveedor  no sale en ninguna orden regular
--                  sin_conteo     no hay conteo o uso para calcularlo
--   faltantes    el resumen: por proveedor y los productos que más se
--                quedaron cortos
--
-- Deshacerlo:
--   drop function if exists public.refresh_restaurant_profiles();
--   drop function if exists public.restaurant_profile(uuid, timestamptz);
--   drop table if exists public.restaurant_profiles;

create table if not exists public.restaurant_profiles (
  location_id  uuid        primary key references public.locations(id) on delete cascade,
  profile      jsonb       not null,
  computed_at  timestamptz not null default now()
);

comment on table public.restaurant_profiles is
  'El ritmo de cada restaurante (fase 2): lo calcula refresh_restaurant_profiles() una vez al día. No está en Realtime.';

-- Lo escribe sólo el servidor (service_role, que no pasa por RLS); la
-- llave pública sólo lee, como tripleseat_events (050).
alter table public.restaurant_profiles enable row level security;
drop policy if exists restaurant_profiles_read on public.restaurant_profiles;
create policy restaurant_profiles_read on public.restaurant_profiles for select using (true);

-- ── El cálculo, para una locación ───────────────────────────────────
-- `hasta` es "ahora" salvo para probarlo hacia atrás.
create or replace function public.restaurant_profile(loc uuid, hasta timestamptz default now())
returns jsonb
language sql
stable
set search_path = public
as $$
with p as (select loc as l, hasta as h, hasta - interval '56 days' as d),   -- PARAMS
ord as (
  select o.id, upper(trim(o.vendor)) as prov, coalesce(o.is_quick, false) as rapida, o.created_at,
         coalesce(o.arrives_at, o.created_at) as llega, o.arrives_at is not null as con_llegada,
         (o.created_at at time zone 'America/New_York')::date as dia
    from vendor_orders o, p
   where o.location_id = p.l
     and o.created_at >= p.d - interval '42 days' and o.created_at < p.h
     and coalesce(lower(o.status), '') not in ('cancelled', 'canceled', 'void', 'deleted', 'draft')
),
-- Las regulares: ni quick ni transferencia. Varias el mismo día cuentan una.
reg as (select * from ord where not rapida and prov <> 'TRANSFER'),
regdia as (
  select prov, dia, min(created_at) as creado, max(llega) as llega, bool_or(con_llegada) as con_llegada
    from reg group by prov, dia
),
gaps as (
  select r.*, r.dia - lag(r.dia) over (partition by r.prov order by r.dia) as gap
    from regdia r
),
ritmo as (
  select g.prov,
         count(*) as ordenes,
         mode() within group (order by extract(isodow from g.dia)) as dow_orden,
         percentile_disc(0.5) within group (order by g.gap) filter (where g.gap is not null) as gap_dias,
         mode() within group (order by extract(isodow from (g.llega at time zone 'America/New_York')))
           filter (where g.con_llegada) as dow_llega,
         percentile_disc(0.5) within group (order by round(extract(epoch from g.llega - g.creado) / 3600))
           filter (where g.con_llegada) as horas_a_llegar,
         max(g.dia) as ultima
    from gaps g, p
   where g.creado >= p.d
   group by g.prov
),
prov as (
  select r.*,
         case when r.ordenes >= 3 and r.gap_dias is not null
              then greatest(1, least(6, round(r.gap_dias / 7.0)))::int end as cada,
         coalesce(vd.order_cycle_weeks, 1)::int as puesto
    from ritmo r
    left join lateral (
      select v.order_cycle_weeks from vendor_defaults v, p
       where v.location_id = p.l and upper(trim(v.vendor)) = r.prov
       order by v.updated_at desc nulls last limit 1
    ) vd on true
),
-- Los productos, por nombre (los códigos NVO, BT, ST… no son únicos).
items as (
  select o.prov, o.rapida, o.created_at, o.llega, o.dia, i.item_name, i.quantity::numeric as cant,
         lower(regexp_replace(replace(trim(i.item_name), '’', ''''), '\s+', ' ', 'g')) as k
    from ord o join vendor_order_items i on i.vendor_order_id = o.id
   where o.prov <> 'TRANSFER' and coalesce(i.quantity, 0) > 0
),
-- El proveedor de siempre de cada producto: el de más órdenes regulares.
casa as (
  select distinct on (k) k, prov as casa
    from (select k, prov, count(*) as n, max(created_at) as ult from items where not rapida group by k, prov) x
   order by k, n desc, ult desc
),
uso as (
  select lower(regexp_replace(replace(trim(s.item_name), '’', ''''), '\s+', ' ', 'g')) as k,
         avg(s.used::numeric) / 7.0 as dia
    from inventory_snapshots s, p
   where s.location_id = p.l and s.used is not null
     and s.week_start >= (p.d - interval '28 days')::date and s.week_start < p.h::date
   group by 1
),
compra as (
  select it.*, c.casa,
         date_trunc('week', it.created_at at time zone 'America/New_York')::date as semana
    from items it left join casa c using (k), p
   where it.rapida and it.created_at >= p.d
),
calc as (
  select cp.*,
         nx.llega as sig, nx.est as sig_est,
         s.on_hand_start::numeric as inicio, u.dia as uso_dia,
         -- lo que entró de este producto en la semana antes de comprarlo
         (select coalesce(sum(i2.cant), 0) from items i2
           where i2.k = cp.k and i2.llega >= (cp.semana::timestamp at time zone 'America/New_York')
             and i2.llega < cp.created_at) as entro
    from compra cp
    left join lateral (
      select r.llega, false as est from regdia r
       where r.prov = cp.casa and r.llega > cp.created_at
       order by r.llega limit 1
    ) nx0 on true
    left join lateral (
      select coalesce(nx0.llega, pr.llega + make_interval(days => 7 * coalesce(pv.cada, pv.puesto, 1))) as llega,
             nx0.llega is null as est
        from (select max(r.llega) as llega from regdia r where r.prov = cp.casa and r.llega <= cp.created_at) pr
        left join prov pv on pv.prov = cp.casa
    ) nx on cp.casa is not null
    left join lateral (
      select s1.on_hand_start from inventory_snapshots s1, p
       where s1.location_id = p.l and s1.week_start = cp.semana
         and lower(regexp_replace(replace(trim(s1.item_name), '’', ''''), '\s+', ' ', 'g')) = cp.k
       limit 1
    ) s on true
    left join uso u on u.k = cp.k
),
res as (
  select c.*,
         round(extract(epoch from c.sig - c.created_at) / 86400.0, 1) as dias_antes,
         case when c.inicio is null or c.uso_dia is null then null
              else round(c.inicio + c.entro
                         - c.uso_dia * extract(epoch from c.created_at - (c.semana::timestamp at time zone 'America/New_York')) / 86400.0, 2)
         end as habia
    from calc c
),
-- Se quedó corto si, sin comprarlo, al llegar el camión de su proveedor
-- quedaba menos de una botella (lo que había menos lo que se usa por día
-- hasta esa entrega).
fin as (
  select q.*,
         case when q.casa is null then 'sin_proveedor'
              when q.quedaria is null then 'sin_conteo'
              when q.quedaria < 1 then 'no_alcanzaba'
              else 'alcanzaba' end as motivo
    from (select r.*,
                 case when r.habia is not null and r.sig is not null
                      then round(greatest(r.habia, 0) - coalesce(r.uso_dia, 0) * greatest(r.dias_antes, 0), 2) end as quedaria
            from res r) q
)
select jsonb_build_object(
  'v', 1,
  'desde', (select (d at time zone 'America/New_York')::date from p),
  'hasta', (select (h at time zone 'America/New_York')::date from p),
  'proveedores', coalesce((
    select jsonb_agg(jsonb_build_object(
             'prov', pv.prov, 'ordenes', pv.ordenes,
             'dia_orden', (array['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])[pv.dow_orden::int],
             'cada_semanas', pv.cada, 'ciclo_puesto', pv.puesto,
             'coincide', case when pv.cada is null then null else pv.cada = pv.puesto end,
             'dia_llega', (array['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])[pv.dow_llega::int],
             'horas_a_llegar', pv.horas_a_llegar, 'ultima', pv.ultima)
           order by pv.prov)
      from prov pv), '[]'::jsonb),
  'compras', coalesce((
    select jsonb_agg(jsonb_build_object(
             'd', f.dia, 'producto', f.item_name, 'cant', f.cant, 'casa', f.casa,
             'dias_antes', f.dias_antes, 'sig_estimada', f.sig_est,
             'habia', f.habia, 'quedaria', f.quedaria, 'uso_dia', round(f.uso_dia, 2), 'motivo', f.motivo)
           order by f.created_at, f.item_name)
      from (select * from fin order by created_at desc limit 300) f), '[]'::jsonb),
  'faltantes', jsonb_build_object(
    'por_proveedor', coalesce((
      select jsonb_agg(jsonb_build_object('prov', x.casa, 'compras', x.n, 'faltas', x.f, 'unidades', coalesce(x.u, 0)) order by x.f desc, x.casa)
        from (select casa, count(*) as n, count(*) filter (where motivo = 'no_alcanzaba') as f,
                     sum(cant) filter (where motivo = 'no_alcanzaba') as u
                from fin where casa is not null group by casa) x), '[]'::jsonb),
    'productos', coalesce((
      select jsonb_agg(jsonb_build_object('producto', y.producto, 'casa', y.casa, 'veces', y.n, 'unidades', y.u) order by y.n desc, y.u desc)
        from (select min(item_name) as producto, min(casa) as casa, count(*) as n, sum(cant) as u
                from fin where motivo = 'no_alcanzaba' group by k
               order by count(*) desc, sum(cant) desc limit 25) y), '[]'::jsonb))
);
$$;

-- ── Todas las locaciones, una vez al día ────────────────────────────
create or replace function public.refresh_restaurant_profiles()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare n integer := 0; r record;
begin
  for r in select id from locations loop
    insert into restaurant_profiles (location_id, profile, computed_at)
    values (r.id, restaurant_profile(r.id), now())
    on conflict (location_id) do update set profile = excluded.profile, computed_at = excluded.computed_at;
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Sólo el servidor los corre: con la llave pública, ninguno.
revoke all on function public.restaurant_profile(uuid, timestamptz) from public, anon, authenticated;
revoke all on function public.refresh_restaurant_profiles() from public, anon, authenticated;
grant execute on function public.restaurant_profile(uuid, timestamptz) to service_role;
grant execute on function public.refresh_restaurant_profiles() to service_role;
