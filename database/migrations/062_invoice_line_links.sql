-- 062 · La botella de UNA línea de factura (2026-12-20)
--
-- marginedge_links dice qué botella es cada producto de MarginEdge, uno
-- por producto. MarginEdge a veces usa el mismo producto para dos
-- botellas (112331372: Casamigos Blanco en Fine Wine, Reposado en PLCB).
-- Esta tabla guarda la botella de una línea concreta de una factura, y
-- gana sobre el enlace del producto sólo para esa línea.
--
-- La escribe el botón Fix del bloque "Invoice doesn't fully match" en
-- Sent (src/invoice-line-links.js). Sin esta tabla la app sigue como
-- antes. No va en Realtime.

create table if not exists public.invoice_line_links (
  location_id uuid        not null,
  order_id    text        not null,   -- la factura, en MarginEdge
  product_id  text        not null,   -- la línea: su producto en esa factura
  item_name   text        not null,   -- la botella con la que cuenta
  created_at  timestamptz not null default now(),
  primary key (location_id, order_id, product_id)
);

alter table public.invoice_line_links enable row level security;

drop policy if exists invoice_line_links_read on public.invoice_line_links;
create policy invoice_line_links_read
  on public.invoice_line_links for select
  using (true);

drop policy if exists invoice_line_links_insert on public.invoice_line_links;
create policy invoice_line_links_insert
  on public.invoice_line_links for insert
  with check (true);

drop policy if exists invoice_line_links_update on public.invoice_line_links;
create policy invoice_line_links_update
  on public.invoice_line_links for update
  using (true) with check (true);

drop policy if exists invoice_line_links_delete on public.invoice_line_links;
create policy invoice_line_links_delete
  on public.invoice_line_links for delete
  using (true);

notify pgrst, 'reload schema';
