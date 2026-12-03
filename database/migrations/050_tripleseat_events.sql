-- ── Los eventos de TripleSeat, leídos UNA vez al día ────────────────
--
-- Axel, 2026-12-02: "los eventos no cambian, una petición al día debería
-- ser más que suficiente" (opción B). Hasta ahora cada teléfono y cada
-- computadora le preguntaba a TripleSeat al abrir el Home, la pantalla
-- TripleSeat, Orders y la pantalla de locaciones, y cada evento costaba
-- una petición más por su detalle (el paquete de bar). Ese día TripleSeat
-- contestó 429 (demasiadas peticiones) a todos los detalles y la app se
-- quedó sin eventos.
--
-- Ahora lo lee el SERVIDOR (lib/tripleseat-cron.js) cada mañana, y cuando
-- alguien toca Refresh, y lo guarda aquí. La app lee de aquí y nunca le
-- pregunta a TripleSeat. Lo escribe sólo el servidor (service_role, que
-- no pasa por RLS); la llave pública sólo lee.
--
-- Lo que se guarda es lo que ya viajaba a la app (la acción `eventos`):
-- día, invitados, estado, el TIPO por palabras (Birthday, Corporate…),
-- el paquete reconocido y el total del contrato. NUNCA el nombre del
-- evento ni ningún texto del cliente.
--
-- Una fila por evento (el id de TripleSeat es único en toda la cuenta).
--   ts_location     la locación de TripleSeat (Crown 15361, Jockey 15362,
--                   Will's & Bill's 22225); null si TripleSeat no la dio
--   paquetes        los paquetes de bar reconocidos ({clave, nombre,
--                   tipo, horas, cantidad}), como los da la acción
--   error           true si TripleSeat no dio su detalle: no se sabe su
--                   bar; estado_detalle dice lo que contestó (429…) o 0
--                   si aún no se leyó (la carga se quedó sin tiempo)
--   firma           lo que la búsqueda dice de él (fecha, invitados,
--                   estado, última edición): si no cambia, su detalle no
--                   se vuelve a pedir
--   detalle_at      cuándo se leyó su detalle
--   paquetes_v      la versión de las hojas de paquetes con que se
--                   reconoció (src/bar-packages.js): si cambian, se relee

create table if not exists public.tripleseat_events (
  event_id        bigint      primary key,
  ts_location     integer,
  dia             date,
  invitados       integer,
  estado          text,
  tipo            text,
  contrato        numeric(12, 2),
  paquetes        jsonb       not null default '[]'::jsonb,
  sin_reconocer   integer     not null default 0,
  sin_lista       boolean     not null default false,
  error           boolean     not null default false,
  estado_detalle  integer,
  firma           text,
  detalle_at      timestamptz,
  paquetes_v      text,
  fetched_at      timestamptz not null default now()
);

create index if not exists tripleseat_events_loc_dia
  on public.tripleseat_events (ts_location, dia);

-- Cómo fue la última carga: una sola fila (id = 1), porque una carga lee
-- todas las locaciones. La app la enseña ("Read 6:02 AM") y Refresh la
-- mira para no volver a pedir si se leyó hace nada.
create table if not exists public.tripleseat_sync (
  id           smallint    primary key default 1 check (id = 1),
  desde        date,
  hasta        date,
  fetched_at   timestamptz,   -- la última carga que guardó algo
  intento_at   timestamptz,   -- la última vez que se intentó
  ok           boolean,
  error        text,
  eventos      integer,
  sin_detalle  integer,
  detalles     integer,
  origen       text
);

alter table public.tripleseat_events enable row level security;
alter table public.tripleseat_sync enable row level security;

-- Sólo leer. Escribir, únicamente el servidor (service_role).
drop policy if exists tripleseat_events_read on public.tripleseat_events;
create policy tripleseat_events_read on public.tripleseat_events for select using (true);

drop policy if exists tripleseat_sync_read on public.tripleseat_sync;
create policy tripleseat_sync_read on public.tripleseat_sync for select using (true);
