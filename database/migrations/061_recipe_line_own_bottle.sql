-- ── 061 · El licor del cliente puede llevar su botella ("only this drink") ──
--
-- Axel, 2026-12-16, en el teléfono: guardar el Bloody Mary con "Triage
-- Vodka · only this drink" contestaba 400, "new row for relation
-- toast_recipe_lines violates check constraint toast_recipe_lines_check".
--
-- La 029 puso en la tabla `check (not (chosen and item_name is not null))`:
-- entonces el licor que elige el cliente no tenía botella. La 052 (los
-- licores de la casa, 2026-12-08) le dio una botella PROPIA a esa línea,
-- guardada en `item_name` (la misma columna que sigue a un renombre, 038),
-- pero no quitó la regla: la pantalla y el cálculo (toast-usage.js) ya la
-- usaban, la base la rechazaba. Las pruebas no la veían porque su Supabase
-- de mentira no tiene esa regla.
--
-- Sólo se quita la regla. Ninguna fila cambia: con ella puesta no podía
-- existir ninguna línea así.

alter table public.toast_recipe_lines
  drop constraint if exists toast_recipe_lines_check;
