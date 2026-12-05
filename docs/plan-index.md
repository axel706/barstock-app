# Partir `index.html` sin romper nada

Axel, 2026-12-04: "que nos deshagamos de ese índex monolítico […] pero sí
tengo también bastante miedo de que dañes todo ese tema": el tiempo real y
la matemática de inventario y órdenes. Este documento es el mapa (hecho
sólo leyendo, sin tocar nada) y el camino.

**La regla de todo el proyecto: mover sin cambiar.** Mientras se parte el
index, ninguna cuenta se mejora ni se arregla; sólo cambia de archivo. Lo
que se encuentre roto se apunta aquí y se arregla DESPUÉS, en su propio
cambio.

---

## 1. El mapa

`index.html`: 7,612 líneas, 382 KB. 187 `<script src>` y 15 bloques de
JavaScript escritos dentro (5,365 líneas). Casi todo está en UNO.

| Bloque | Línea | Líneas | Qué es |
|---|---|---|---|
| 0 | 160 | 89 | la cortina (centro de la pantalla) |
| 1 | 274 | 92 | el fotograma del logo |
| **2** | **1420** | **4,162** | **el monolito: estado, órdenes, inventario, modales, importar** |
| 3 | 5762 | 37 | botón de escaneo |
| 4, 5 | 5803 | 52 | escuchas de eventos (inventario y órdenes) |
| 6 | 5883 | 69 | **tiempo real de órdenes** (`postgres_changes`) |
| 7 | 5956 | 60 | **tiempo real de No Match** |
| 8 | 6020 | 63 | pulido de UX |
| 9 | 6188 | 22 | lo que corre mientras arranca |
| 10 | 6217 | 244 | navegación entre secciones (`bsScrollTo`…) |
| ~~11~~ | | | ~~selector de fondos~~: `src/fondo-selector.js` (2026-12-05) |
| 12 | 6850 | 42 | frases de carga |
| 13 | 7262 | 242 | ficha de un artículo (lee snapshots y órdenes) |
| 14 | 7514 | 83 | Order analysis |

El tiempo real del INVENTARIO ya no vive aquí: es `src/inventory-realtime.js`.
En el index quedan el de órdenes y el de No Match (bloques 6 y 7).

### El bloque 2, por tema (260 definiciones)

| Tema | Funciones | Líneas |
|---|---|---|
| Órdenes (proveedores, colocar, excluir, LOOP, JPG, PDF, CSV) | 72 | ~1,140 |
| Inventario y su edición (fichas, categorías, par, copiar precios) | 57 | ~1,365 |
| Estado y guardado (`state`, `localStorage`, respaldos) | 13 | ~270 |
| Pintar y avisos (`render`, `setStatus`, modales) | 26 | ~400 |
| Importar y escanear facturas | 8 | ~220 |
| No Match | 9 | ~140 |
| Lo demás (utilidades sueltas) | 74 | ~630 |

### Quién depende del index (lo que no se ve)

- **97 nombres del index los usan módulos de `src/`** (y `lib/`) por su
  nombre suelto. Los que más: `state` (73 módulos), `render` (41),
  `setStatus` (31), `badge` (15), `parAdjustments` (14), `saveState` (13),
  `escapeHtml` (11), `bsOpenSection` y `showSettingsPanel` (9),
  `getActiveVendors`, `normalizeName` y `parseNum` (8), y la cuenta de
  órdenes: `getEffectiveOrder`, `getOrderRowsForVendor`,
  `computeOrderSubtotal` (6), `computeToOrder`, `updateFinalOrder` (5),
  `isRowPlaced` (4). Es lo que Axel intuía: "módulos que ya están
  separados siguen teniendo conexiones en el index".
- **131 `onclick=""` en el HTML** llaman a 38 funciones del index.
  Tienen que seguir siendo globales con el mismo nombre.
- **`let state = loadState()`** es una variable global LÉXICA, no
  `window.state`: los demás scripts la ven por su nombre. Seguirá así si
  se mueve a un archivo clásico (sin `type="module"`) que cargue antes que
  todos los que la usan.
- Seis módulos reemplazan partes de `state` (`count-skip`, `cycle-open`,
  `inventory-realtime`, `order-history-ui`, `orders-cloud`,
  `quick-order`).
- `replaceInventoryMaster` (la que borra la tabla entera y reinserta) se
  llama desde CINCO sitios del index y uno de `count-finish`.
- El index escribe directo en Supabase en `locations` e
  `inventory_items` (categorías, copiar precios) y lee
  `inventory_snapshots` y `vendor_order_items` (la ficha del bloque 13).

### El hallazgo que cambia el orden

**La matemática de órdenes del index no la prueba nadie con el código de
verdad.** 87 pruebas leen `index.html`, pero como TEXTO (que exista un id,
el orden de carga). Las que necesitan `getEffectiveOrder`,
`computeToOrder` o `autoOrder` (`test-orders-screen`, `test-quick-movil`,
`test-order-add`, `test-saltar-conteo`…) se escriben su propia imitación
de una línea. Hoy, si al mover se rompe la cuenta de verdad, las 209
suites siguen en verde. Por eso la red va ANTES que el primer movimiento.

---

## 2. El camino

### Fase 1 · La red (antes de mover nada)

1. **Ejecutar el monolito en las pruebas.** Un cargador que saca el
   bloque 2 tal cual del `index.html` y lo corre en jsdom con un
   inventario y unas órdenes de mentira (inventados: el repo es público).
   Sobre él, pruebas que CONGELAN lo que da hoy: `computeToOrder`,
   `getEffectiveOrder` (con y sin cantidad a mano, UNKNOWN, semana
   saltada), `autoOrder`, `getOrderRowsForVendor`,
   `computeOrderSubtotal`, `isRowPlaced`, `updateFinalOrder`,
   `resetOnHand` (con la nube simulada), `saveState`/`loadState` y lo que
   escribe `render()`. Cada prueba se rompe a propósito una vez para ver
   que falla. El cargador sigue al código: el día que esa parte salga a
   `src/`, la misma prueba la carga de allí y tiene que dar lo mismo.
2. **Comparación con datos de verdad, fuera del repo.** Leer (sólo leer)
   el inventario y las órdenes de cada locación, pasarlos por la cuenta
   de hoy y guardar el resultado en el scratchpad. Después de cada paso,
   otra vez: botella a botella y centavo a centavo. Nunca entra al repo.
3. **El tiempo real, probado.** Un evento de `postgres_changes` simulado
   para órdenes y No Match (bloques 6 y 7) y para el inventario: tiene
   que llegar a `state` y repintar igual que hoy.
4. **Capturas.** Playwright con los datos de mentira: Home, Inventory,
   Orders (Open, Sent, Invoices), Running out, Counts, en iPhone, iPad y
   escritorio. Se guardan las de hoy y se comparan después de cada paso.
   Atrapa lo encimado o lo corrido, que una prueba de texto no ve.

### Fase 2 · Mover, un pedazo por commit

De menos a más riesgo. Cada paso: mover, subir el `?v=`, sello y
changelog ("Behind-the-scenes fixes"), `npm test` entero, la
comparación con datos de verdad y las capturas. Si algo cambia, se
deshace ESE paso.

1. Los bloques chicos y aislados: 3, 4, 5, 8, 9, 11, 12.
2. El tiempo real de órdenes y de No Match (6, 7) a `src/`, con su prueba.
3. La navegación (10), la ficha del artículo (13) y Order analysis (14).
4. Del bloque 2, primero lo que no depende de nada: las utilidades
   (`parseNum`, `escapeHtml`, `fmtMoney`, `setStatus`, `setButtonBusy`…).
5. La cuenta de órdenes, a UN módulo (`computeToOrder`,
   `getEffectiveOrder`, `autoOrder`, `isRowPlaced`,
   `getOrderRowsForVendor`, `computeOrderSubtotal`). Las pruebas que
   hoy la imitan pasan a usar la de verdad.
6. El estado y su guardado (`state`, `loadState`, `saveState`,
   respaldos), cargado antes que todo lo que lo lee.
7. Proveedores y códigos, edición de artículos, No Match, importar y
   escanear, exportar (JPG, PDF, CSV), y al final `render` y la tabla
   vieja.

Los 38 nombres de los `onclick` y los 97 que usa `src/` se quedan
globales con el mismo nombre: se mueven, no se renombran.

### Fase 3 · Después, ya con todo en su sitio

- Borrar lo que ya no usa nadie (la estructura vieja de Inventory del
  escritorio, ya en "Pendientes conocidos"; el modo focus, que Axel quitó
  pero cuyo código sigue aquí). Una cosa por commit.
- Arreglar lo apuntado en la fase 2, cada arreglo con su prueba.

---

## 3. Lo que se apunta al mover (sin arreglarlo todavía)

- ~~Una migración vieja borra precios (`resetLegacyValuesIfNeeded`,
  marca `crown_inventory_value_reset_v241`)~~: quitada en la fase 3
  (2026-12-04). Sólo escribía en el navegador, nunca en la nube. La
  prueba (un navegador sin la marca conserva sus precios) está en
  `test-index-cuentas`.
- **`toOrder` guardado no vale nada**: al arrancar se recalcula siempre
  como par − lo contado redondeado. Lo que se guarde ahí se pisa.
- ~~`getOrderRowsForVendor` compara el proveedor tal cual~~: desde el
  2026-12-05 en mayúsculas, como la llave de "colocado".
- ~~Plegar secciones (`initSectionToggles`) no hacía nada~~: quitado el
  2026-12-05 (`loadSectionStates`/`saveSectionStates` se quedan por el
  formato del respaldo).
- ~~Las categorías escritas dos veces (`CATS` y `CATEGORIES`)~~: desde el
  2026-12-05 `CATEGORIES` sale de `CATS`.
- ~~Escanear una factura lee "750ML" como el precio~~: el escaneo entero
  (Scan Price Invoice, sus dos ventanas, `src/invoice-scan.js` y la
  librería de OCR, tesseract.js, que se descargaba en cada carga) se quitó
  en la fase 3 (2026-12-04); los precios llegan de MarginEdge. **Queda**
  `priceAliases` en `state.js`: lo escribía sólo el escaneo, pero va en
  los respaldos (`data-tools.js`, sacar y meter); quitarlo cambia el
  formato del respaldo y es su propio paso.
- **Copias de las utilidades** (`cost-report.js` con su `fmtMoney` y su
  `escapeHtml`; `add-to-order.js` y `zones.js` con su `fmt`). **No son lo
  mismo** (mirado el 2026-12-05): el `fmt` de utiles da "1.50" y el de
  add-to-order y zones "1.5"; el `escapeHtml` de cost-report no escapa la
  comilla simple y deja un 0 en blanco; su `fmtMoney` fuerza `en-US`.
  Juntarlas cambia lo que se enseña: no es mover sin cambiar. Se juntan
  sólo con una decisión de cuál vale.
- **`orders-realtime.js` pide el mapeo de proveedores** a los 800 ms del
  'load' (`hydrateVendorMappings`), que no es tiempo real: su sitio es
  `vendor-rules.js`, con cuidado de no cambiar cuándo corre.
- ~~**`detectColumns` toma "Item Code" como la columna del NOMBRE**~~:
  arreglado en la fase 3 (2026-12-04): una columna con CODE en el título
  ya no puede ser la del nombre ("Item Code", "Product Code").
- ~~**"TITOS VODKA" contra "Tito's Vodka" se parece sólo 0.25**~~:
  arreglado en la fase 3 (2026-12-04): `scoreMatch` quita el apóstrofo
  (recto o curvo) antes de comparar, y ya da 1.
- **Las categorías escritas dos veces**: `CATEGORIES` (lo que salió del
  bloque) y `CATS` (dentro del IIFE de `src/auto-category.js`) son la
  misma lista, ahora en el mismo archivo. A juntar.
- ~~**Copy prices lee `inventory_items` sin paginar**~~: arreglado en la
  fase 3 (2026-12-04), con `BarStockRest.leerTodo` (rest-paginado.js pasó
  a cargar antes, primero de todos); si la lectura falla no copia nada y
  lo dice. **Queda**: no mira si la locación de origen está archivada.
- **La categoría no se guarda en el navegador**: `loadState` no la lee, la
  trae la nube. Sin nube, la lista de Settings sale sin ninguna elegida.
- ~~`_focusSectionBody`, `_focusSectionNext` y `_focusSectionParent`,
  declaradas y nunca usadas~~: quitadas en la fase 3 (2026-12-04).
- ~~`rowOrderHistoryMatchesItem`, `getRecentVendorOrders`,
  `normalizeLooseName` y `tokenKey`, que no usaba nadie~~: quitadas en
  la fase 3 (2026-12-04).
- **Plegar las secciones del escritorio de antes no hace nada**
  (`initSectionToggles` / `setSectionCollapsed`, hoy en
  `src/apariencia.js`): ninguna de las cinco secciones que lista
  (inventory, vendor, history, noMatch, costReport) tiene ya su botón
  `…Toggle` en el HTML, así que las dos salen en la primera línea. Lo
  llaman al cargar, `data-tools.js` y `sections.js`, y el comentario de
  `cost-report.js` dice que "el colapso lo maneja initSectionToggles()":
  una afordancia que ya no existe. A quitar o rehacer en la fase 3.
- ~~Las ventanas de la factura llevaban sus escuchas de "tocar el fondo"
  dos veces~~: quitada la copia en la fase 3 (2026-12-04); la prueba
  (cierra una sola vez) está en `test-index-cuentas`.
- ~~Los enganches de `compareOrdersBtn` y `clearCompareBtn`, botones que
  ya no existen~~: quitados en la fase 3 (2026-12-04). **Queda
  `renderCompareToolbar`**: busca `compareToolbar`, `compareStatus` y
  `compareOrdersBtn`, ninguno en el HTML, así que sale en su primera
  línea siempre. Lo llaman seis sitios (order-history-ui, orders-cloud,
  arranque, repintar, la propia order-compare): quitarlo es su propio
  paso.
- ~~Los cuatro enganches de Quick order del bloque 2 y
  `renderQuickOrderVendorTabs`, que nunca corrían (quick-order.js carga
  después y engancha los suyos)~~: quitados en la fase 3 (2026-12-04). El
  fondo de su ventana se queda, congelado en `test-index-cuentas`.

## 4. La red, por dónde va

- **Paso 1 hecho (2026-12-04):** `tools/cargar-index.js` corre el bloque
  grande del index como un `<script>` de verdad (con `vm`, no `eval`: los
  `const`/`let` de un script se ven desde los demás, los de un eval no) y
  `tools/test-index-cuentas.js` congela la cuenta de órdenes (50
  comprobaciones). Rompiendo el index a propósito en cinco sitios, las
  cinco roturas se notan; una no se notaba (semana saltada) y se añadió.
- **Paso 2 hecho (2026-12-04): los datos de verdad, fuera del repo.** Un
  SELECT del inventario y los códigos de proveedor de Crown, Will's &
  Bill's y DEVELOP (Jockey, vacía; Harvest no tiene fila) en el
  scratchpad (`real/datos.json`), y `real/comparar.js`, que pasa cada
  producto por la cuenta del index (y por `inventory-row.deNube`, la
  conversión de la nube) y compara fila a fila: proveedor, lo que sale
  del código, toOrder, lo que se pide, y por proveedor líneas, botellas
  y subtotal. Congelado el 2026-12-04; romper el redondeo da 22
  diferencias. Sin lo colocado (`placedOrders` vacío) ni semana saltada:
  eso lo cubre la prueba del repo. El scratchpad se puede borrar: si
  falta, se vuelve a leer y a congelar ANTES de mover nada.
- **Paso 3 hecho (2026-12-04): el tiempo real.**
  `tools/test-index-tiempo-real.js` corre los bloques 6 y 7 tal cual con
  un Supabase y un reloj de mentira: las tablas de cada canal, los 800 /
  1700 / 1800 ms de arranque, una recarga por ráfaga (700 y 500 ms),
  volver a la app, soltar el canal viejo y arrancar una sola vez (22
  comprobaciones; tres roturas del index a mano, las tres se notan). Ojo
  para la próxima prueba así: jsdom dispara su propio `load`; hay que
  esperarlo antes de cargar el bloque o todo se suscribe dos veces.
- **Paso 4 hecho (2026-12-04): las capturas.** `tools/capturas.js` arranca
  la app de verdad en Chromium con un Supabase de mentira
  (`tools/capturas/falso.js`: nada sale a la red, toda escritura se
  contesta sin guardarse y se apunta) y datos inventados de DEVELOP
  (`tools/capturas/datos.js`), con el reloj quieto en un miércoles. Saca
  19 pantallas: teléfono (Home, Inventory, Orders Open · Sent · Invoices,
  More, Running out, Counts), iPad (Home, Inventory, Open, Running out) y
  escritorio (Home, Inventory, Open, Sent, Invoices, Running out,
  Counts). Cada pantalla arranca en una pestaña NUEVA (pasando de una a
  otra en la misma, el carril de vistas del iPad salía con las letras
  distintas una de cada tres veces: el header reutilizaba piezas de la
  anterior), se repite hasta salir igual dos veces seguidas, y el sello
  y la nota de la versión se tapan: cambian en cada commit. Cuatro
  corridas seguidas, idénticas. **Con `--base
  REF` no guarda nada**: saca las del commit de antes en un worktree, las
  de ahora, y compara píxel a píxel (deja `dif-*.png` con lo cambiado en
  rojo). Comparado consigo mismo, 19 de 19 iguales. Rompiendo el
  redondeo de `roundOnHand` cambian 5; el radio de la tarjeta del
  carrusel, 1. No está en `npm test` (Chromium, ~5 min). Se corre en cada
  paso de la fase 2:

      node tools/capturas.js <carpeta del scratchpad> --base HEAD

  Lo que les falta (datos inventados que no hay todavía): Running out y
  Counts salen vacías (sin ventas de Toast ni conteos guardados),
  Invoices sin facturas y el detalle de Sent con $0. Enseñan el
  armazón, no las filas; si un paso mueve lo que pinta esas filas, antes
  se les añaden datos. Las fuentes (Barlow, los iconos) no cargan sin
  red: igual antes y después.
- **La red está completa.**

## 5. La fase 2, por dónde va

Cada movimiento: el código sale del index TAL CUAL (se comprueba byte a
byte), va a un `<script src>` en el MISMO sitio del HTML (corre en el
mismo momento), lleva su `?v=`, el sello y "Behind-the-scenes fixes", y
pasa `npm test`, la comparación con datos de verdad y las capturas
contra el commit de antes. Un bloque por commit.

**Dónde va cada pedazo** (Axel, 2026-12-04: "metelo donde deba de ir
[…] el objetivo es construir una app escalable"): primero se busca el
módulo que ya es DUEÑO de ese tema; si existe y carga en el sitio donde
estaba el bloque (o justo antes), el pedazo va al final de él. Un módulo
nuevo sólo cuando nadie lo es, o cuando el dueño carga en otro momento y
moverlo cambiaría cuándo corre. Nada de un archivo suelto por bloque.

- **Bloque 12, la pantalla de carga con frases (2026-12-04):**
  `src/count-loading.js` (`showCountLoadingOverlay`). Capturas 19 de 19
  iguales, datos de verdad iguales, y llamada en la app: se enciende con
  su primera frase.
  Va aparte porque nadie más lo es: tiene su HTML y su CSS propios en el
  index, que más adelante pueden irse con él.
- **Bloque 3, el botón de contar (2026-12-04):** al final de
  `src/scan-count.js`, el módulo que abre, que cargaba justo antes del
  bloque. Capturas iguales, datos de verdad iguales, y en la app el botón
  lleva su clic.
- **Bloque 8, el pulido de setStatus y `setButtonBusy` (2026-12-04):** al
  final de `src/toast.js`, el de los mensajes. Corre antes (5594 contra
  5982), pero `setStatus` ya existe y la cadena queda igual: el aviso
  envuelve al pulido, que envuelve al de antes. En la app: la barra de
  estado con `status-pop`, el aviso sale, y los botones ocupados y libres.
- **Bloque 14, Order analysis (2026-12-04):** `src/order-analysis.js`,
  nuevo: nadie era dueño (desk-orders sólo le hace clic a su botón). En
  el mismo sitio, tras el HTML de su ventana. Capturas iguales, datos de
  verdad iguales, y en la app la ventana se abre y contesta.
- **Bloque 13, la ficha de un artículo del escritorio de antes
  (2026-12-04):** `src/item-info.js`, nuevo por lo mismo (desk-inventory
  sólo la abre), en su sitio tras `#itemInfoModalBg`. Capturas iguales,
  datos de verdad iguales, y en la app la ficha se abre con sus cifras.
- **Bloque 10, abrir y cerrar secciones (2026-12-04):** `src/sections.js`,
  nuevo: lo usan el teléfono y el escritorio, así que no es de
  desk-shell (que además carga después y lo necesita antes). En el mismo
  sitio, con sus escuchas en el mismo orden. `test-armazon-escritorio`
  congelaba el orden buscando el texto de la definición en el index:
  ahora mira que `sections.js` la define y carga antes que desk-shell
  (comprobado que falla si se carga después). En la app, una sección se
  abre y se cierra.
- **Bloque 6, el tiempo real de órdenes (2026-12-04):**
  `src/orders-realtime.js`, hermano de `inventory-realtime.js` (el
  patrón que ya había: el tiempo real de cada cosa en su módulo, aparte
  del de la nube). En el MISMO sitio, así que sus esperas desde el
  'load' (800 y 1700 ms) y su `visibilitychange` quedan en el mismo orden;
  al final de `orders-cloud.js` habrían cambiado de puesto frente a otras
  escuchas. `cargar-index.bloqueCon` sigue al código: busca el bloque en
  el index o en el módulo al que se movió (en un solo sitio), y
  `test-index-tiempo-real` lo carga de allí (comprobado rompiéndolo a
  propósito). En la app, el canal `barstock-orders-realtime-clean` se
  crea. **Apuntado:** lleva dentro, tal como estaba, el pedido del mapeo
  de códigos de proveedor (`hydrateVendorMappings`, a los 800 ms), que no
  es tiempo real; va a su sitio en otro cambio.
- **Bloque 7, el tiempo real de No Match (2026-12-04):**
  `src/no-match-realtime.js`, el tercer hermano, en el mismo sitio (al
  final de `no-match-cloud.js`, 300 líneas antes, su `visibilitychange` se
  habría adelantado a los de weekly-cycle, version-check y count-resume).
  `test-index-tiempo-real` lo carga de allí (comprobado quitándole la
  espera de 500 ms: falla). En la app, el canal
  `barstock-no-match-realtime-clean` se crea.
- **Bloque 2, paso 4, las utilidades (2026-12-04):** `src/utiles.js`,
  cargado justo ANTES del bloque grande: `normalizeName`, `parseNum`,
  `clampNonNegative`, `fmt`, `fmtMoney`, `escapeHtml` y `escapeJsAttr`,
  tal cual (las mismas líneas, comprobado). Dentro del bloque ya existían
  desde su primera línea (una función declarada sube al principio de su
  `<script>`), y nada de lo que carga antes las usa. `cargar-index` corre
  lo que ya salió del bloque (`SALIDOS`) antes que él, y `cambiar` recibe
  todo junto: comprobado rompiendo `parseNum` en el archivo nuevo, y
  `test-index-cuentas` falla (8). **Apuntado:** `cost-report.js` lleva su
  propia `fmtMoney` y su `escapeHtml` (y `add-to-order.js`, `zones.js`,
  su `fmt`): lo mismo en dos sitios, se junta aparte.
- **Bloque 2, paso 5, la cuenta de órdenes (2026-12-04):**
  `src/order-math.js`, tras `utiles.js` y justo antes del bloque grande:
  `roundOnHand`, `computeToOrder`, `supportsManualFinalOrder`,
  `getEffectiveOrder`, `autoOrder`, `placedKeyForRow`, `isRowPlaced`,
  `getOrderRowsForVendor`, `effectiveFinalOrder` y `computeOrderSubtotal`,
  tal cual (las mismas líneas, comprobado). Sólo leen `state` y
  `BarStockCountSkip` al llamarlas. `test-order-add` y
  `test-saltar-conteo` leían su texto del index: ahora del módulo.
  Comprobado rompiendo a propósito, en el archivo nuevo, el redondeo
  (`test-index-cuentas` 5 MAL), UNKNOWN (5 y 2) y `autoOrder`
  (`test-saltar-conteo` 4). Datos de verdad de las tres locaciones:
  iguales, botella a botella y centavo a centavo.
- **Bloque 2, las reglas de proveedor (2026-12-04):** `src/vendor-rules.js`,
  tras `order-math.js`: `inferVendor`, `hydrateVendorMappings`,
  `getActiveVendors`, `getVendorsWithUnknown`, `getVendorsForFilter` y el
  `window.__vendorMappings = … || []` que las precede, tal cual. **Va
  ANTES que el estado por obligación**: `let state = loadState()` corre en
  la primera línea del bloque y llama a `inferVendor`; si el estado
  saliera a un archivo propio antes que esto, la app no arrancaría. Por
  eso el paso 6 (el estado) tiene que esperar a lo que `loadState` usa.
  Comprobado rompiendo a propósito el respaldo de Crown (4 MAL) y la
  regla numérica (2 MAL) en el archivo nuevo.
  Capturas: 18 iguales y `ipad-orders-open` con 769 px distintos, sólo
  en el texto del carril Open · Sent · Invoices; repetido el iPad, las
  cuatro iguales. **El parpadeo de ese carril sigue apareciendo de vez en
  cuando** (la pestaña nueva por pantalla lo redujo, no lo quitó): si
  sale SOLO eso con 769 px, se repite el iPad antes de creerlo.
- **Bloque 2, paso 6, el estado (2026-12-04):** `src/state.js`, tras
  `vendor-rules.js` y justo antes de lo que queda del bloque: desde
  `const BASE_STORAGE_KEY` hasta `reconcileImportedState`, tal cual (las
  mismas líneas): las llaves de localStorage, `let state = loadState()`,
  `saveState`, los alias y los de precio, y los `let` de la pantalla que
  se declaraban con él (`activeVendorTab`, `currentEditIndex`,
  `parAdjustments`…), que más adelante pueden irse con su pantalla. Era la
  primera línea del bloque: corre en el mismo momento. `cargar-index`
  reconoce ahora el bloque por su nueva primera línea (`loadTheme`).
  `test-editar-articulo` buscaba `bsRenombrarAliases` en el index: ahora
  exige que esté UNA vez, en `state.js` y no en el index (comprobado con
  una copia en el index: falla). Roto a propósito en el archivo nuevo:
  `saveState` a otra llave (2 MAL) y `loadState` sumando 1 al on hand
  (10 MAL). En la app: 30 productos, `window.state === state`, guarda y
  los `let` se ven desde fuera.
- **Bloque 2, paso 7, No Match (2026-12-04):** `src/no-match.js`, tras
  `state.js`: las ventanas de crear, enlazar e ignorar una línea
  (`openNoMatchModal` … `saveNoMatchAsItem`, un tramo seguido), tal cual.
  La nube y el tiempo real ya tenían su módulo; esto es la pantalla.
  **Ninguna prueba las corría**: antes de moverlas se añadió el grupo 6b
  de `test-index-cuentas` (abrir, cerrar, enlazar con y sin sugerencia,
  ignorar: la nube, `state` y lo guardado) y una rotura a propósito en el
  7; las 63 pasan también con el código de antes (corridas sobre HEAD).
- **Bloque 2, paso 7, escanear una factura (2026-12-04):**
  `src/invoice-scan.js`, tras `no-match.js`: de `cleanInvoiceCode` a
  `saveInvoiceLink`, un tramo seguido de ~500 líneas, tal cual.
  `scoreMatch` y `bestMatch` se quedan en el bloque (los usan también el
  import y No Match). Antes de moverlo, el grupo 6c de
  `test-index-cuentas` (lo que sale de un texto de factura inventado) y
  una rotura a propósito; pasan también sobre HEAD. Encontrado al
  congelarlo: lee "750ML" como el precio (sección 3).
- **Bloque 2, paso 7, comparar órdenes y el historial (2026-12-04):**
  `src/order-compare.js`, tras `invoice-scan.js`: de
  `clearCompareSelection` a `renderHistoryVendorTabs` (comparar, cambiar
  la fecha, las pestañas de proveedor del historial), tal cual. Su dueño
  natural es `order-history-ui.js`, pero carga después del bloque y el
  bloque llama a `renderCompareToolbar` y `renderHistoryVendorTabs`
  mientras carga: se juntan cuando eso deje de pasar. Antes de moverlo,
  el grupo 6d de `test-index-cuentas` y una rotura a propósito; pasan
  también sobre HEAD.
- **Bloque 2, paso 7, exportar una orden (2026-12-04):**
  `src/order-export.js`, tras `order-compare.js`: de
  `currentVendorFilenameStem` a `exportNoMatch` (CSV, XLSX, JPG, PDF,
  LOOP, el maestro y No Match), tal cual; los comentarios de
  `resetOnHand`, justo debajo, se quedan con ella. Antes de moverlo, el
  grupo 6e de `test-index-cuentas` (la orden de la semana por proveedor y
  lo que va al CSV de LOOP) y una rotura a propósito; pasan también sobre
  HEAD. Fijado tal como está: la orden de la semana incluye lo ya
  colocado.
- **Bloque 2, paso 7, reiniciar y respaldar (2026-12-04):**
  `src/data-tools.js`, tras `order-export.js`: de `resetOnHand` (con sus
  comentarios) a `resetOrderHistory`, tal cual. `test-reinicio` leía
  `resetOnHand` del index: ahora del módulo (roto a propósito: 3 MAL).
  Los respaldos no tenían prueba: el grupo 6f de `test-index-cuentas`
  (sacar, meter con `force`, borrar el maestro, y que el `state`
  REASIGNADO desde este archivo es el que ven los demás); roto a
  propósito sin `force` (2 MAL) y asignando a `window.state` en vez de a
  `state` (2 MAL). Pasa también sobre HEAD.
- **Bloque 2, paso 8, leer archivos y el parecido de nombres
  (2026-12-04):** dos módulos, porque son dos temas con usuarios
  distintos. `src/name-match.js` (de `sanitizeForTokens` a `bestMatch`),
  justo tras `utiles.js`: lo usan No Match, las facturas, el import y
  `render()`, y lo compartido va antes de quien lo usa.
  `src/file-import.js`, tras `data-tools.js`: dos tramos del bloque, de
  `detectColumns` a `materializeMaster` y de `loadMasterFile` a
  `applyPendingImport`, juntos porque son lo mismo (leer un archivo).
  Tal cual; los comentarios de invoice-scan y no-match que decían que
  `scoreMatch` "se queda en el bloque" se corrigieron. El grupo 6g de
  `test-index-cuentas` (el parecido, las columnas, el maestro leído, a qué
  fila va cada nombre del conteo, la vista previa, aplicarlo y cargar un
  maestro que conserva precios) pasa también sobre HEAD; roto a propósito
  con otro umbral y eligiendo uno de dos empatados. `test-ciclos-facturas`
  (camino 2) lee ahora file-import.js (roto: MAL).
- **Bloque 2, paso 9, crear, editar, guardar y borrar un producto
  (2026-12-04):** `src/item-save.js`, tras `file-import.js`: de
  `openNewItemModal` a `saveNewInventoryItem` y de `quickZeroSuggested` a
  `deleteEditedItem` (con el botón de la silueta, que se engancha al
  cargar), dos tramos juntos porque son lo mismo. `item-edit.js` sería el
  dueño natural, pero carga DESPUÉS del bloque y los botones del modal se
  enganchan mientras carga el bloque. La línea suelta
  `window.getVendorsWithUnknown = …` que vivía entre los dos fue a
  `vendor-rules.js`, su sitio. `test-editar-articulo` (4b y 4c) leía las
  dos funciones del index: ahora del módulo (roto a propósito: 7 MAL). El
  grupo 6h de `test-index-cuentas` (crear, el repetido, editar con y sin
  renombrar, bsSaveItemFields sin tocar el on hand, par a 0 y borrar) pasa
  también sobre HEAD; roto a propósito dejando pasar un repetido y
  mandando el on hand desde bsSaveItemFields.
- **Bloque 2, paso 10, las categorías (2026-12-04):** al FINAL de
  `src/auto-category.js` (su dueño), fuera del IIFE: `openCategoryModal`,
  `saveCategoryFromModal`, `CATEGORIES`, `renderCategorySettings` y
  `saveCategoryInline`, tal cual. Es el primer pedazo que va a un módulo
  que carga DESPUÉS del bloque: se puede porque nada las llama mientras
  carga la página (sólo un clic, abrir Settings › Categories o la revisión
  de auto-category). Copy prices, que vivía entre ellas, se queda. El
  grupo 6i de `test-index-cuentas` corre auto-category.js tras el bloque,
  como el index, y pasa también sobre HEAD; roto a propósito sin poner la
  categoría en memoria.
- **Bloque 2, paso 11, el modo focus (2026-12-04):** al final de
  `src/sections.js` (su dueño: `bsOpenSection` lo usa al cambiar de
  sección en focus), del comentario "Focus Mode" a `exitFocusMode`, tal
  cual. Carga después del bloque; nada lo llama mientras carga la página.
  El grupo 6j de `test-index-cuentas` corre sections.js tras el bloque y
  pasa también sobre HEAD; roto a propósito sin devolver lo escondido.
- **Bloque 2, paso 12, cómo se ve un proveedor (2026-12-04):** al final
  de `src/vendor-rules.js` (su dueño, que ya carga antes del bloque): del
  comentario "Los <select> de proveedor se llenan solos" a
  `vendorDotColor` (los selects, la pastilla, el color, reasignar por el
  código), tal cual y con sus comentarios. `test-vendors` sacaba
  `fillVendorSelect` del texto del index: ahora de `delIndex()` (roto a
  propósito: 3 MAL). El grupo 6k de `test-index-cuentas` pasa también
  sobre HEAD; roto a propósito sin el color de WINE.
- **Bloque 2, paso 13, copiar una fila y la cantidad a mano
  (2026-12-04):** al final de `src/order-math.js` (su dueño: es la otra
  mitad de `getEffectiveOrder`): `cloneOrderRow` y, con sus comentarios,
  `persistOrderOverride`, `updateFinalOrder` y `resetFinalOrder`, tal
  cual. Ya los congelaban los grupos 4 y 5 de `test-index-cuentas`; se
  añadió una rotura a propósito (una cantidad a mano negativa). Un
  comentario de `test-orders-screen` que decía "desde index.html" se
  corrigió.
- **Bloque 2, paso 14, el panel de órdenes de antes (2026-12-04):**
  `src/vendor-panel.js`, tras `item-save.js`: seis tramos del bloque, cada
  uno con sus comentarios de encima (las filas de la orden, "colocada"
  comprobada, la marca de precio, el alto de la tabla, el panel lateral,
  cambiar de proveedor, el panel de un producto y lo excluido), juntos
  porque son la misma pantalla. Es la sección Orders del escritorio de
  antes, escondida pero viva (Export, Quick order y Order analysis le
  hacen clic). Carga antes del bloque: `render()` la pinta mientras el
  bloque carga. El grupo 6l de `test-index-cuentas` pasa también sobre
  HEAD; roto a propósito dejando la marca de una orden que no existe.
- **Bloque 2, paso 15, el panel de Inventory de antes (2026-12-04):**
  `src/inventory-panel.js`, tras `vendor-panel.js`: del comentario
  "Inventory Item Panel" a `toggleAvgWkColumn` (abrir el panel, Received,
  aplicar el par de Pour·IQ, esconder AVG/WK), tal cual. Antes del bloque
  y de `render()`, que lee `_invSelectedIdx` y `_avgWkHidden`.
  `test-ficha-semanas` leía el panel del index, también para sus
  comprobaciones de "ya no" (que habrían pasado sin mirar nada): ahora de
  `delIndex()`; roto a propósito, las dos clases fallan. El grupo 6m de
  `test-index-cuentas` pasa también sobre HEAD; roto a propósito con un
  AVG/WK que no se esconde.
- **Bloque 2, paso 16, render() (2026-12-04):** `src/render.js`, tras
  `inventory-panel.js`: `toOrderClass`, `render()` y, con su comentario,
  `setInventoryVendorFilter`, tal cual. `vendorQuery` (el buscador de la
  tabla de la orden) fue al final de `vendor-panel.js`, que es quien lo
  usa. Antes de moverlo, `test-sin-dormidos` dejó de mirar sólo el texto
  del index (sus "ya no" son sobre render()). El grupo 6n de
  `test-index-cuentas` (las pestañas, Inventory, la orden y su resumen,
  Unmatched, el color de "to order", el filtro, la búsqueda y el vacío)
  pasa también sobre HEAD; roto a propósito ordenando la orden sin la
  urgencia (una primera versión de esa rotura no podía fallar: se
  rehízo con datos donde el orden bueno y el roto difieren).
- **Bloque 2, paso 17, Copy prices (2026-12-04):** `src/copy-prices.js`,
  tras `render.js`: del comentario "Copy Prices" a `executeCopyPrices`,
  tal cual. Ningún módulo de Settings era su dueño. El grupo 6o de
  `test-index-cuentas` (las demás locaciones, la vista previa y copiar,
  con un PATCH por producto) pasa también sobre HEAD; roto a propósito
  sin igualar mayúsculas.
- **Bloque 2, paso 18, limpiar el maestro al cargar (2026-12-04):**
  `reconcileLoadedMaster` y `resetLegacyValuesIfNeeded`, al final de
  `src/state.js`, su dueño (el estado que tocan y la llave de la
  migración ya vivían ahí; carga antes que el bloque, que las sigue
  llamando al arrancar). Ningún módulo nuevo. Las congelaba ya el grupo
  2; se añadió que toOrder se rehace al cargar, y roto a propósito sin
  rehacerlo (quitar el `.trim()` del nombre no se notaba: la carga ya
  limpia los nombres antes).
- **Bloque 2, paso 19, las fechas del historial (2026-12-04):**
  `formatHistoryGroupDate` y `formatHistoryDate`, al final de
  `src/order-compare.js`. Las usan la comparación de ahí y
  `order-history-ui.js`; éste carga DESPUÉS del bloque y el otro antes,
  así que el dueño es order-compare (sin módulo nuevo). Congeladas en
  `test-index-cuentas` (el día con el mes entero, la hora con el mes
  corto) y rotas a propósito poniendo el mes corto en el día.
- **Bloque 2, paso 20, Pour·IQ en las tablas de antes (2026-12-04):**
  `refreshParAdjustments` y `getParChipHtml`, a un módulo nuevo,
  `src/pour-iq-chip.js`, justo antes de `render.js`. Ningún módulo de
  antes del bloque era su dueño: `par-intelligence.js` carga DESPUÉS y
  `render()` pinta el chip ya al terminar el bloque (con el dueño de
  después, la primera pintada reventaría). `parAdjustments` sigue siendo
  el `let` de state.js. No las congelaba nada: el grupo nuevo de
  `test-index-cuentas` (llenar y avisar; los chips +1, −1, Review, ✓,
  observando y lo que no está; el apóstrofo escapado) pasa también sobre
  HEAD, roto a propósito sin escapar el apóstrofo. `test-run-out` buscaba
  el aviso en el texto de index.html: ahora en `delIndex()`, y se
  comprobó que falla sin el aviso.
- **Bloque 2, paso 21, las tres ayudas de la página (2026-12-04):**
  `safeEl`, `bindIfExists` y `setStatus`, al final de `src/utiles.js`
  (sin módulo nuevo). Ningún módulo de antes las usa al cargar
  (settings-ui sólo al guardar, y mirando si existe), y `toast.js`, que
  envuelve `setStatus`, sigue cargando después. El grupo nuevo de
  `test-index-cuentas` pasa también sobre HEAD, roto a propósito
  quitando el "si existe" de `bindIfExists` (revienta ya al cargar el
  bloque). `test-armazon-escritorio` buscaba `setStatus` en el texto de
  index.html: ahora en `delIndex()`, y se comprobó que falla roto.
- **Bloque 2, paso 22, el tema y las secciones plegadas (2026-12-04):**
  `loadTheme`, `saveTheme`, `applyTheme`, `toggleTheme` y las cuatro de
  plegar secciones, a un módulo nuevo, `src/apariencia.js`, justo antes
  del bloque: las dos se aplican al cargarlo y no había dueño antes de él
  (`sections.js` carga después). Era la primera línea del bloque, así que
  la marca de `cargar-index` pasa a ser su arranque
  (`reconcileLoadedMaster(); resetLegacyValuesIfNeeded();`), que se queda
  hasta el final. El grupo nuevo de `test-index-cuentas` (el tema guardado
  al cargar, cambiarlo, y plegar con un botón que pone la prueba, porque
  hoy no hay ninguno: §3) pasa también sobre HEAD, roto a propósito sin
  aplicar el tema claro.
- **Bloque 2, paso 23, los botones de escanear una factura
  (2026-12-04):** las 14 líneas que enganchan sus ventanas, al final de
  `src/invoice-scan.js`, que declara todo lo que enganchan (un
  `addEventListener(…, fn)` busca `fn` al enganchar: sólo puede ir donde
  ya existe). Ningún módulo entre él y el bloque toca esos elementos, así
  que el orden de las escuchas no cambia. Es el primero de los enganches
  del bloque que va a su dueño; los demás (No Match, importar, crear y
  editar un producto, los menús) igual, uno por paso. El grupo nuevo de
  `test-index-cuentas` (abrir, Cancel, el fondo, la imagen, Cancel de
  enlazar) pasa también sobre HEAD, roto a propósito sin enganchar el
  botón.
- **Bloque 2, paso 24, los botones de No Match (2026-12-04):** sus 7
  líneas (Cancel, Save, buscar, elegir, Cancel y Save de enlazar, y el
  fondo, que estaba más abajo entre las de editar un producto) al final
  de `src/no-match.js`, en el mismo orden. Hay cinco `closeModal`, pero
  sólo la de no-match es global (las otras viven dentro de su IIFE): el
  listener recibe la misma. Nada entre no-match y el bloque toca esos
  elementos. El grupo nuevo de `test-index-cuentas` pasa también sobre
  HEAD, roto a propósito sin enganchar Cancel.
- **Bloque 2, paso 25, los enganches de importar (2026-12-04):** el
  `<input>` del maestro y el del conteo y los dos botones de la vista
  previa, al final de `src/file-import.js`, en su orden. El del maestro
  llama a `bsCloseAllMenus`, que sigue en el bloque (los menús del header,
  su propio paso): sólo al elegir un archivo, con todo ya cargado. El
  grupo nuevo de `test-index-cuentas` cambia los lectores por unos de
  mentira para ver que el enganche les pasa el archivo y cierra el menú;
  pasa también sobre HEAD, roto a propósito sin enganchar Cancel.
- **Bloque 2, paso 26, los botones de crear y editar un producto
  (2026-12-04):** sus 8 líneas (añadir, Cancel, Save y el fondo de las dos
  ventanas, y Delete) al final de `src/item-save.js`, en su orden. Nada
  entre item-save y el bloque toca esos elementos. El grupo nuevo de
  `test-index-cuentas` pasa también sobre HEAD, roto a propósito sin
  enganchar el botón de añadir.
- **Bloque 2, paso 27, los botones de reiniciar y respaldar
  (2026-12-04):** Reset on hand (su botón ya no existe: lo dice su
  comentario, que va con él), Restore, Reset master, los tres del
  historial de órdenes y su archivo, y el archivo del respaldo, al final
  de `src/data-tools.js`, en su orden. `backupBtn` NO: el menú de Export le
  engancha primero su cierre y después el respaldo; moverlo antes daría la
  vuelta a ese orden. Va con los menús del header, igual que los botones
  de exportar. Restore llama a `bsCloseAllMenus` al tocarlo, con todo ya
  cargado. El grupo nuevo de `test-index-cuentas` pasa también sobre HEAD,
  roto a propósito sin enganchar Reset master.
- **Bloque 2, paso 28, la búsqueda y el filtro (2026-12-04):** las 3
  líneas que enganchan la búsqueda y el filtro de proveedor de Inventory y
  la búsqueda de la orden, al final de `src/render.js`, que pinta lo que
  filtran. Nadie más escucha esos campos. El grupo nuevo de
  `test-index-cuentas` pasa también sobre HEAD, roto a propósito sin
  enganchar la búsqueda.
- **Bloque 2, paso 29, la ventana de comparar órdenes (2026-12-04):**
  sus 18 líneas (los dos botones, que hoy no existen: §3; Close y el
  fondo) al final de `src/order-compare.js`. Nadie más escucha esos
  elementos. El grupo nuevo de `test-index-cuentas` pasa también sobre
  HEAD, roto a propósito sin cerrar con Close.
- **Bloque 2, paso 30, el botón del tema (2026-12-04):** su línea, al
  final de `src/apariencia.js`, con el tema. Nadie más lo escucha
  (desk-header sólo lo lee para su menú). El grupo nuevo de
  `test-index-cuentas` pasa también sobre HEAD, roto a propósito sin
  engancharlo.
- **Bloque 2, paso 31, los menús desplegables (2026-12-04):** Import,
  Export y More del header con sus botones de exportar, y el Export de la
  orden del escritorio de antes con los suyos, a un módulo nuevo,
  `src/menus.js`, justo antes del bloque, ENTERO y en su orden: está
  trabado (en cada botón de exportar se engancha primero el cierre del
  menú y después la exportación, y dos escuchas en el documento cierran
  al tocar fuera); partirlo por dueños daría la vuelta a ese orden. No
  tenía dueño antes del bloque. `bsCloseAllMenus` la siguen llamando
  data-tools y file-import por su nombre, al tocar. El grupo nuevo de
  `test-index-cuentas` (abrir uno cierra los demás, tocar dentro no
  cierra, tocar fuera sí, More y el Export de la orden) pasa también
  sobre HEAD, roto a propósito sin cerrar al tocar fuera.
- **Bloque 2, paso 32, el código muerto a sus dueños (2026-12-04):**
  `rowOrderHistoryMatchesItem` y `getRecentVendorOrders` (con el
  comentario viejo que iba tras ellas) al final de `src/order-compare.js`,
  y `normalizeLooseName` y `tokenKey` al final de `src/name-match.js`.
  Nadie las llama (§3, a quitar en la fase 3), pero hasta entonces se
  mueven sin cambiar, cada una con lo suyo. Congeladas en
  `test-index-cuentas` y rotas a propósito sin ordenar en `tokenKey`.
- **Bloque 2, paso 33, el arranque: el bloque 2 deja el index
  (2026-12-04):** lo que quedaba de él, tal cual, a `src/arranque.js`, cuyo
  `<script src>` ocupa SU sitio en el index: corre en el mismo momento y
  en el mismo orden (limpiar el maestro guardado, el tema, Pour·IQ a los
  2.5 s, los filtros del historial de antes, el fondo de Quick order, la
  primera pintada y el mensaje de la barra). `cargar-index` encuentra el
  bloque donde esté (`bloqueCon`, que exige UN solo sitio) y `delIndex`
  lo incluye. Comprobado también en la app contra el commit de antes, en
  una copia aparte: las mismas 30 filas, los 30 ajustes de Pour·IQ, el
  tema y el mensaje. Lo que podría seguir: el botón de colocar la orden y
  los filtros del historial con sus dueños (`place-order.js`,
  `order-history-ui.js`), que cargan DESPUÉS: los engancharía más tarde, y
  es otro paso con su prueba.
- **Bloques 4 y 5, repintar al cambiar (2026-12-04, paso 34):** las
  escuchas de `inventoryUpdated` y `ordersUpdated` de la app de antes, que
  iban una detrás de la otra, a un módulo nuevo, `src/repintar.js`, cuyo
  `<script src>` ocupa su sitio exacto. No van a `inventory-realtime.js`
  ni a `orders-cloud.js`: allí escucharían antes que weekly-cycle y
  mobile-shell, y el orden cambiaría. Congeladas en el grupo 7 de
  `test-index-tiempo-real` (una escucha de cada aunque el código corra dos
  veces; esperan a rehacer lo colocado y después pintan, en su orden) y
  rotas a propósito pintando sin esperar.
- **Lo que NO se mueve todavía, y por qué:**
  - **9, el nombre y el logo de la cortina:** se queda en línea a
    propósito. Tiene que correr mientras el HTML se va leyendo, en el
    primer fotograma de la cortina; un archivo aparte es una petición más
    antes de ese fotograma.
  - **0, la cortina (`__bsCentro`, TOPE de 6 s) y 1, el fotograma del
    logo de una versión nueva (`__bsUpdCentro`, TOPE de 10 s):** se
    quedan en línea por la misma razón que el 9 (Axel, 2026-12-04: "si
    dejarlos es la mejor decisión, déjalos"). Pintan mientras el HTML se
    lee, antes del primer fotograma; en un archivo aparte, mientras esa
    petición llega, se vería justo el parpadeo que vinieron a tapar. Y
    su TOPE no depende de que cargue ningún otro archivo. `__bsCentro`
    lo usan los dos: viven juntos.
  - **11, el selector de fondos:** son DOS cosas en un bloque: la
    rejilla de fondos (su dueño es `fondo.js`) y `showSettingsPanel`, el
    que abre cada panel de Settings (su dueño es `settings-ui.js`). Los
    dos dueños cargan al principio (líneas 53–60) y moverlo ahí cambia
    cuándo corre: `location-access.setActiveLocationName` ya encontraría
    `BarStockBackground`. Partirlo pide cambiar una línea (la rejilla se
    llamaría por `BarStockBackground.renderBgGrid`): es un cambio, no un
    traslado, y va aparte con capturas de Settings › Appearance (hoy no
    hay).
  - **Lo que sigue es el bloque 2**, por temas (sección 1), cada tema a
    su dueño o a un módulo nuevo si no lo tiene.

## Fase 4 · el HTML que se usa, a su módulo (2026-12-04)

Axel: "¿vamos a poder bajarlo a menos de 1000 líneas?". Medido: de 2,502
líneas, ~1,420 son HTML, y lo que ya nadie ve son ~120 (el Inventory
viejo ~45, el diálogo viejo de Quick order ~55, la sección History ~20).
Lo que baja el número es mover lo que SÍ se usa. Se decidió empezar por
ahí y dejar lo muerto para el final.

**La forma:** el HTML va TAL CUAL a `src/html/X.js`, un texto entre
comillas invertidas; en el index queda su `<script src>` en el mismo
sitio. Al llegar ahí, el navegador lo corre, el script pone el HTML
delante de él y se quita: el DOM queda exactamente como antes y en el
mismo momento. Las pruebas que leen el index usan
`tools/index-entero.js` (`indexEntero()`), que vuelve a poner cada pedazo
en su sitio corriendo el mismo archivo; `test-html-modulos` comprueba que
cada pedazo corre, está una vez, en su sitio, y que el script se va.

- **Paso 1, la ventana de Settings del escritorio** (`src/html/settings.js`,
  ~325 líneas): 2,502 → 2,172. `indexEntero()` da el index de antes byte
  a byte.
- **Paso 2, la sección Costs** (`src/html/costos.js`, 287 líneas):
  2,172 → 1,886. Las capturas abren ahora también Costs, Pour·IQ,
  Variance y Unmatched del escritorio, y el texto del sello va
  transparente (con una ventana encima, el desenfoque lo derramaba fuera
  de su recuadro).
- **Paso 3, Pour·IQ, Admin y Variance** (`src/html/herramientas.js`, 51
  líneas): 1,886 → 1,836.
- **Paso 4, Inventory, Orders, History y Unmatched** (`src/html/secciones.js`,
  193 líneas): 1,836 → 1,644. Las secciones viejas que el escritorio nuevo
  esconde (Inventory, Orders) salen tal cual: quitarlas es lo último.
- **Paso 5, las ventanas del inventario** (`src/html/ventanas.js`, 263
  líneas): crear desde Unmatched, producto nuevo, editar, enlazar, la vista
  previa del import, la fecha de una orden, la categoría y el Quick order de
  antes. 1,644 → 1382.
- **Paso 6, las ventanas de correo y sus avisos** (`src/html/correos.js`,
  174 líneas): 1,382 → 1209.
- **Paso 7, la portada del escritorio** (`src/html/portada.js`, 78
  líneas): 1,209 → 1132.
- **Paso 8, el login** (`src/html/login.js`, 82 líneas): 1,132 → 1,051.
  La cabecera se queda en el index: lleva el sello del build
  (`#buildBadge`), que se pone a mano en el index y que leen
  `test-sello` y el centro de versiones.
- **Paso 9, las ventanas del final** (`ordenes-items.js`, `excluidos.js`
  con el overlay de focus, `info-producto.js`, `analisis.js`): 1,051 →
  1,000. Ojo, lo que cazó `test-html-modulos`: el rango de
  `info-producto` dejó su `</div>` de cierre en el index. El TEXTO
  re-expandido era idéntico, pero el navegador cierra el `<div>` solo al
  insertar el pedazo e ignora el `</div>` suelto: el DOM no era el mismo.
  Cada pedazo tiene que abrir y cerrar sus propias etiquetas.
- **Paso 10, la pantalla de carga del conteo** (`src/html/carga-conteo.js`,
  con su `<style>`): 1,000 → 969. Está escondida hasta que
  `showCountLoadingOverlay` la enciende, así que las capturas no la ven:
  se encendió en Chromium antes y después (sin el `auth-locked` de sin
  sesión, que esconde todo menos el login) y salió idéntica.

## Fase 5 · lo muerto, fuera (2026-12-05)

- **La ventana de lo pedido de una orden** (`src/html/ordenes-items.js`,
  `#ohItemsModal`): la abría sólo `openOrderItemsModal` del historial de
  antes, que se quitó con `renderOrderHistory` (6c8a6b4). Fuera el
  archivo y su `<script>`.
- **La ventana Edit date** (`#historyDateEditModalBg`, en
  `src/html/ventanas.js`, y sus funciones de order-compare.js): la abría
  sólo el menú de cada orden del historial de antes. Y nunca guardaba en
  la nube (sólo la copia del navegador; la siguiente carga lo deshacía).
