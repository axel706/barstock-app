-- ── 069 · Lo que se arregló de una línea de factura ───────────────────
--
-- Axel, 2026-12-28, sobre un precio de factura que está mal: ignorarlo
-- "no lo arregla ni hace que desaparezca, ahí va a estar por siempre".
-- Lámina "Arreglar un precio una sola vez", opción 1: la app dice qué
-- pasó, él lo confirma una vez y la app se acuerda.
--
-- invoice_fixes: una fila por cosa dicha. La clave es el EMPAQUE de
-- MarginEdge (product_id + packaging_id), que es lo que no cambia de una
-- factura a otra: el mismo producto por botella y por caja tiene dos.
--
--   order_id    la factura, si lo dicho vale sólo para ella; '' = vale
--               siempre, para todas las de ese empaque.
--   bottles     cuántas botellas trae cada unidad de la línea.
--   item_name   con qué botella cuenta; '' = con ninguna.
--   keep_price  el precio de esa factura está mal: no se propone.
--
-- Un campo en null (o keep_price en false) es "de esto no se dijo nada".
--
-- QUÉ CAMBIA: crea UNA tabla vacía. No toca ninguna fila de las que ya
-- hay: ni precios, ni conteos, ni facturas, ni órdenes. Se puede correr
-- dos veces sin daño y sin perder lo guardado.
--
-- Sin esta tabla la app sigue igual, en develop y en main. No va en
-- Realtime: los demás dispositivos la leen al leer las facturas.
--
-- QUIÉN: como order_suggestions (067): cada quien lee sólo sus
-- locaciones, y escribe sólo si su acceso no es de bartender. Aquí sí se
-- borra desde la app: es el Undo.
--
-- DESHACER (los precios raros vuelven a la lista; nada más la usa):
--   drop table if exists public.invoice_fixes;
--   notify pgrst, 'reload schema';

begin;

create table if not exists public.invoice_fixes (
  location_id  uuid        not null references public.locations(id) on delete cascade,
  product_id   text        not null check (product_id <> ''),
  packaging_id text        not null default '',
  order_id     text        not null default '',
  bottles      integer     check (bottles between 1 and 99),
  item_name    text,
  keep_price   boolean     not null default false,
  line_name    text        not null default '',
  created_at   timestamptz not null default now(),
  primary key (location_id, product_id, packaging_id, order_id)
);

comment on table public.invoice_fixes is
  'Lo que se arregló de una línea de factura, una vez o para siempre (src/invoice-line-links.js). No está en Realtime.';

alter table public.invoice_fixes enable row level security;
revoke all on public.invoice_fixes from anon, authenticated;
grant select, insert, update, delete on public.invoice_fixes to authenticated;
-- El correo de la mañana la lee desde el servidor. Hoy Supabase da este
-- permiso solo; dicho aquí, el correo no depende de eso.
grant select on public.invoice_fixes to service_role;

drop policy if exists invoice_fixes_read on public.invoice_fixes;
create policy invoice_fixes_read on public.invoice_fixes for select to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = invoice_fixes.location_id));

drop policy if exists invoice_fixes_insert on public.invoice_fixes;
create policy invoice_fixes_insert on public.invoice_fixes for insert to authenticated
  with check (exists (select 1 from public.user_location_access a
                       where a.user_id = auth.uid() and a.location_id = invoice_fixes.location_id and a.role <> 'bartender'));

drop policy if exists invoice_fixes_update on public.invoice_fixes;
create policy invoice_fixes_update on public.invoice_fixes for update to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = invoice_fixes.location_id and a.role <> 'bartender'))
  with check (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = invoice_fixes.location_id and a.role <> 'bartender'));

drop policy if exists invoice_fixes_delete on public.invoice_fixes;
create policy invoice_fixes_delete on public.invoice_fixes for delete to authenticated
  using (exists (select 1 from public.user_location_access a
                  where a.user_id = auth.uid() and a.location_id = invoice_fixes.location_id and a.role <> 'bartender'));

commit;

notify pgrst, 'reload schema';

-- Comprobación: 0 filas.
select count(*) as arreglos from public.invoice_fixes;
