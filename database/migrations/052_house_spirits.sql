-- ── 052 · Los licores de la casa de cada restaurante ────────────────
--
-- Axel, 2026-12-08, lámina "Recipes · three changes", cambio 1 (las dos
-- opciones juntas). Toast vende la Orange Crush, el Bloody Mary y la
-- Margarita sin decir qué licor llevan, y su receta decía "Customer's
-- choice" sin botella: el LIVE no restaba licor de ninguna.
--
--   house_spirits  { "tequila": "Pedro Morales", "vodka": "Triage Vodka" }
--                  — por tipo, la botella que se resta cuando Toast no
--                  dice cuál. NULL: ninguna puesta.
--
-- Lo escribe Settings › Toast › House spirits (src/toast-house.js) y lo
-- lee el cálculo (src/toast-usage.js). Una receta puede llevar su propia
-- botella en la línea (toast_recipe_lines.item_name), y ésa gana.
--
-- Si se renombra un producto, esta columna NO lo sigue (la función 038 no
-- la conoce): el tipo se queda sin botella y la pantalla lo enseña en
-- ámbar para volver a elegirla.

alter table public.location_settings
  add column if not exists house_spirits jsonb;
