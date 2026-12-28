-- ── 068 · En la orden de quién va cada producto ──────────────────────
--
-- Axel, 2026-12-28: "Necesito poder agregar productos de otro vendor a una
-- orden normal, ejemplo, estoy haciendo una de loop y necesito poder
-- agregar productos de wine merchant, pero aplica para cualquier mezcla".
-- Lámina "Otro vendor en la orden", opción 1.
--
-- inventory_items.order_vendor: el proveedor en cuya orden va el producto
-- esta semana. Vacía (null) = la de su proveedor de siempre, `vendor`, que
-- no cambia. Va al lado de order_override, la cantidad a mano, y se vacía
-- con ella al abrir la semana.
--
-- QUÉ CAMBIA: añade UNA columna vacía. Ninguna fila cambia: ni conteos, ni
-- pares, ni cantidades, ni órdenes. Sin ella la app sigue como antes, sin
-- ofrecer productos de otro proveedor. La versión de main no la lee.
--
-- Hereda los permisos de inventory_items, y su Realtime: no se añade nada
-- a la publicación. Correrla dos veces no hace daño.
--
-- DESHACER (cada producto vuelve a la orden de su proveedor; lo ya enviado
-- se queda como se envió):
--   alter table public.inventory_items drop column if exists order_vendor;
--   notify pgrst, 'reload schema';

begin;

alter table public.inventory_items
  add column if not exists order_vendor text;

comment on column public.inventory_items.order_vendor is
  'En la orden de qué proveedor va esta semana. null = la de vendor. Se vacía con order_override.';

commit;

-- Para que la app la vea sin esperar.
notify pgrst, 'reload schema';

-- Comprobación: una fila, y 0 productos en otra orden.
select count(*) as productos, count(order_vendor) as en_otra_orden from public.inventory_items;
