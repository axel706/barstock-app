# BarStock Pro

Inventario de barra para los restaurantes de WJM Hospitality. En producción
en `app.barstockpro.com`, usado a diario por personal de bar que no es
técnico. **Esto no es un proyecto de juguete: si rompes algo, alguien se
queda sin poder contar su inventario esa noche.**

Un solo desarrollador: **Axel**. Las locaciones son Crown Tavern, Will's &
Bill's, Jockey Tavern, Harvest Seasonal y DEVELOP (la de pruebas).

---

## Cómo se trabaja aquí

**El idioma.** La interfaz va en inglés. La conversación con Axel y **todos
los comentarios del código** van en español. Los comentarios explican *por
qué*, no *qué*: el qué ya lo dice el código. Y cuando algo está escrito de
una forma rara porque la obvia falló, el comentario cuenta ese fallo. Medio
proyecto está comentado así y es la razón de que los mismos errores no
vuelvan.

**Diseño antes que código.** Para cualquier cambio visual, se ofrecen
opciones dibujadas y se espera a que elija. No se construye a ciegas: ya
pasó, y acabó en "lo hiciste MIERDA literalmente".

**Un cambio a la vez.** Dos cambios juntos que fallan son dos horas
averiguando cuál fue.

**No des por buena su premisa sin comprobarla.** Él describe el síntoma
correctamente casi siempre, y el diagnóstico a veces no. Si dice "pasa X
porque Y", comprueba Y en el código antes de arreglarlo. Una vez se
implementó una función entera sobre una causa que no existía, y la pregunta
justa fue: *"¿por qué no dijiste esto antes de que implementáramos?"*.

**Verifícalo tú.** Nunca digas que algo funciona sin haberlo corrido.

**Sin avisos de espera.** Axel espera bien: no le digas que algo "puede
tardar varios minutos", que "el trabajo sigue aunque cuelgues" ni nada
parecido (2026-12-05: "me desesperan porque cada que hablamos me lo
dices"). Di lo que hiciste y lo que sigue, nada más.

---

## Git

Axel trabaja en `develop`. Producción despliega desde `main`.

Si eres una sesión en la nube: **trabaja en una rama y haz push ahí.** No
toques `main` sin su sí. El merge a producción lo decide él.

Si eres una sesión local en su máquina: **tú no corres git.** Le das el
bloque entero y lo corre él. Sólo lecturas: `git --no-optional-locks
log/status/diff/show`.

El bloque completo que usa:

```
cd ~/Desktop/barstock-app
git add -A
git commit -m "..."
git push origin develop
git checkout main && git merge --ff-only develop && git push origin main
git checkout develop
```

### zsh

Su terminal es zsh. Dos reglas que no son opcionales:

- **Nunca un `!` dentro de comillas dobles.** zsh lo expande y el comando
  revienta. Esto incluye los mensajes de commit.
- **Nunca comentarios `#` dentro de un bloque de comandos.**

### Los mensajes de commit

Largos y explicativos, en español, contando *qué estaba mal y por qué*. No
"fix bug". Mira `git log` para el tono.

---

## La base de datos

**Nunca escribas en su Supabase.** Ni para probar.

Las migraciones viven en `database/migrations/` y **las corre él a mano** en
el panel de Supabase. Si tu cambio necesita una, escribe el archivo y dale
el SQL para que lo corra; no asumas que ya está corrido.

### Lo que muerde

- **PostgREST corta en 1000 filas en silencio.** Cualquier lectura que pueda
  pasar de ahí se pagina. Una lectura corta que se tomó por completa borró
  un producto del inventario de verdad (Baileys) y costó una noche.
- **`resolution=merge-duplicates` resuelve contra la LLAVE PRIMARIA** salvo
  que pases `?on_conflict=col,col`. Si la restricción real es un `unique`
  que no es la primaria, el segundo insert choca con un 409. Ya pasó.
- **`vendor_orders` y otras tablas viejas no tienen migración en el repo.**
  No adivines tipos de columna. Declarar `bigint` sin mirar dio
  `Number(uuid)` → `NaN` → `null` → un error de "campo vacío" que en
  realidad era de tipo.

### Credenciales

Toast, MarginEdge y TripleSeat viven en variables de entorno de Vercel,
detrás de las funciones de `api/`. **El repo es público.** Nunca en
`src/config.js`, nunca en un commit, y nunca pegadas en la conversación.

### Pendiente grave

Las 16 políticas RLS están en `using (true)` con el repo público. Está sin
resolver y él lo sabe. No es un descubrimiento que haya que anunciarle.

---

## La arquitectura

Frontend estático, sin build. `index.html` ya NO es un monolito: se
partió el 2026-12-04 y 05 (de ~7,600 líneas a ~900; el mapa y lo que se
hizo, `docs/plan-index.md`) y lo que queda en línea se queda a propósito
(la cortina, el logo, lo que corre antes que nada). Hay ~261 módulos
`src/*.js`, cada uno un IIFE que se cuelga de `window.BarStock*`, y el
HTML que se usa vive en `src/html/`. 50 hojas en `styles/`. Supabase se
habla con `fetch` crudo contra PostgREST. La red que quedó de partirlo
sigue sirviendo: `test-index-cuentas` y `test-index-tiempo-real` congelan
la cuenta de órdenes y el tiempo real, y `node tools/capturas.js
<carpeta> --base HEAD` (fuera de `npm test`, ~5 min) compara 19
pantallas contra el commit de antes con un Supabase de mentira.

11 funciones en `api/` sobre Vercel. **El tope del plan son 12.** Estuvo
lleno desde `api/integrations.js` (la de Toast y TripleSeat: cada
integración vive en `lib/`, y esa función comprueba la sesión una vez y
reparte) hasta el 2026-12-12, cuando `api/send-theoretical-report.js` se
fue con Variance: queda UNA ranura. Antes de crear una nueva, mira si cabe
en una que ya existe.

Las pruebas son 285 suites en `tools/test-*.js`, con `jsdom`. Se corren con
`npm test` y tienen que pasar enteras antes de entregar nada.

### El rompe-caché

Cada `<script>` y cada `<link>` de `index.html` lleva `?v=algo`. **Si tocas
un `.js` o un `.css`, súbele la versión.** Si no, el navegador de su
teléfono sirve el viejo y parece que tu cambio no hizo nada.

**Desde el 2026-12-16 eso es un año** (Axel, en una llamada, "los pasos
1, 2 y 3"): `vercel.json` sirve los `.js` y `.css` de `src/` y `styles/`
que llevan `?v=` con `max-age=31536000, immutable`, y el teléfono ya no
pregunta por ellos en cada arranque; el index (y lo que va sin `?v=`)
sigue revalidándose. Así que, tras subir una versión o añadir un archivo
con `?v=`, se corre `node tools/versiones.js`, que apunta la versión y la
huella de cada uno en `tools/versiones.json`, y se sube con el cambio.
`test-versiones` falla si un archivo cambió y su `?v=` no (y la
herramienta se niega a apuntarlo hasta que se suba). Excel, PDF y JPG
(xlsx, jspdf, html2canvas) ya no van en el `<head>`: los pide
`src/librerias.js` (`BarStockLibs`) la primera vez que se usan; un
archivo nuevo que las use, las pide antes (`test-librerias`).

### El sello del build

`index.html` lleva un `BUILD-AAAAMMDD-HHMMSS` (`#buildBadge`, hora de Nueva
York) con el que Axel sabe qué versión está viendo. **Es texto fijo: se
pone a mano en cada commit que cambia la app.** Durante días no se tocó y
producción enseñaba un build del 3 de noviembre con cambios de días
después. En el teléfono está escondido (`app.css`); sólo se ve en el
escritorio. `tools/test-sello.js` falla si el último commit que tocó la
app es más de dos horas más nuevo que el sello.

**Y cada build lleva su nota en `changelog.json`**, la primera de la lista:
una a tres líneas, en inglés y cortas, de lo que nota quien usa la app
("Clear button in the Inventory search"), no del código. Es lo que enseña
el centro de versiones de More en el teléfono. `tools/test-changelog.js`
falla si la build de `index.html` no tiene su entrada. Una build sin
cambios visibles también la lleva: "Behind-the-scenes fixes".

### El icono de develop

Fuera de `app.barstockpro.com` y `barstock-app.vercel.app` (las Preview
de Vercel, localhost), `src/icono-dev.js` cambia el icono, el manifest
(`manifest-dev.json`), el nombre bajo el icono ("BarStock Dev"), el
favicon y el título por los de `assets/icons/dev/` (Axel, 2026-12-04,
lámina "B, construction", B1: el plano de la B. sobre azul de plano).
iOS lee el icono al añadir a la pantalla de inicio: para verlo, se
quita la app de develop y se vuelve a añadir. Prueba: `test-icono-dev`.

### El orden de carga

Un módulo compartido va **antes** que quien lo usa. Funcionaría igual
después —las llamadas son en tiempo de ejecución—, pero "funciona por
casualidad" ya mordió una vez y hay tests que congelan el orden.

---

### La semana pasada contra la orden

`src/semana-orden.js` (2026-12-27, lámina "Lo usado contra lo pedido",
opción 1): la tarjeta "Last week vs this order" arriba de Orders › Open
(teléfono) y la barra de cada proveedor. Lo usado sale de los CONTEOS
(`inventory_snapshots`), no de Toast: entra el open bar y sale sin
integraciones. Lo pedido cuenta lo pendiente y lo ya mandado del ciclo. El
aviso mira producto por producto (cubre menos del 90 % de lo usado), no
pedido contra usado: eso avisaba 12 veces en 14 semanas de Crown en vez
de 3. Sin una semana cerrada justo antes de este conteo (salto, conteo
sin hacer, resta que no cuadra) NO sale: mejor nada que un número malo. No
cambia cantidades ni escribe. **Lo que hay es lo que queda AHORA**, la fila
del LIVE que enseña Inventory, y sólo se le suma lo que no ha llegado
(2026-12-27, "Error, no tengo 4.4 woodford": sumaba el conteo y la orden
sin restar lo vendido). Sin ventas de Toast, lo contado y con su fecha.
Los tres números son de TODA la barra, con lo que no tiene proveedor y lo
que no se pidió: lo que hay es la suma de On the shelf del Home
("on the shelf marca 802"). El aviso sólo juzga a quien se le pidió. Con
Toast sale también lo vendido ("sold in Toast"), el MISMO total de su
pantalla (`toast-sales.semanaCal`), junto a lo usado ("used by count"); basta con
que el domingo esté leído, aunque Toast lo cierre de madrugada: se cuenta
esa noche.
Se abre y se cierra (`<details>`): empieza cerrada, recuerda en el teléfono
cómo se dejó (`bs-orders-semana`) y cerrada siempre dice si alcanza.
Prueba: `test-semana-orden`.

### Lo que nunca llegó no es uso

`src/uso-llegado.js` (2026-12-28, "la aplicación no debería contarlo como
uso porque nunca llegaron"). `used` es inicio + pedido − final, y 24 Triple
Sec que no vinieron salían como usadas: Pour·IQ subía su meta de 22 a 39 y
la orden sugería 42 en vez de 21. Se quita AL LEER, con una función para
todos: par-intelligence (pares, sugerencias, Running out, correo, avisos),
product-weeks, item-info, count-insight y semana-orden. **Quien lea `used`
para aprender pasa las filas por `corregir()`.** `inventory_snapshots` no
se toca. Sólo con prueba: factura ENLAZADA que traiga la mitad de la orden.
Los recibos sueltos casados por nombre no valen: habrían borrado el uso de
dos semanas de Crown. Se queda si la factura las trae con otro nombre, si
sin ellas da menos de cero o si Toast cuadra mejor con ellas. No lee dos
veces: comparte las facturas del LIVE (`leerReparto`) y las ventas de
run-out (`ventasCompartidas`, `tomarVentas`). Fuera quedan las cuentas hechas en la base:
`weekly_usage` (059), `product_trends` "usos" (064, sólo lo que Toast no
vende) y el perfil (057). Prueba: `test-uso-llegado`.

### Lo sugerido se guarda, y el margen que aprende (escondido)

**La reserva de más ("extra cushion") suma lo que FALTÓ, no lo que se
compró** (`ritmo.colchonExtra`, Axel, 2026-12-28: "de esas 6 extras que
traje sólo usé 1.3"). Sale de `quedaria` del perfil (057): por debajo de
cero, eso faltó; entre 0 y 1 se compró por si acaso y suma cero, pero esa
vez cuenta en la media. Prueba: `test-lo-que-falto`.

Al mandar una orden, `src/sugerido-guardado.js` guarda en
`order_suggestions` (067) lo que se sugirió por producto y lo que habría
dicho `src/margen.js`, un solo margen por producto según cuánto falló la
app con él. Al cerrar un conteo (`runCycle`) queda cada uno corto, justo o
de más. **Todo escondido**: nada en pantalla, ninguna cantidad cambia, y la
app no lo enciende sola; se decide tras 4 lunes con conteo
(`docs/plan-margen.md`). La foto se toma ANTES de guardar la orden (después
ya "viene" y saldría cero). Sin la 067 no pasa nada. No se aprende ni se
juzga con semanas sin conteo a los siete días o cuya resta no cuadra.
Prueba: `test-margen`.

### Productos de otro proveedor en una orden

Axel, 2026-12-28, lámina "Otro vendor en la orden", opción 1: el + de
cualquier orden ofrece también lo de los demás ("Other vendors") y la línea
va mezclada con las suyas, con su proveedor en color. `vendor` es de quién
ES el producto y no cambia; `orderVendor` (`inventory_items.order_vendor`,
migración 068, que corre Axel) es en la orden de quién VA esta semana.
**Quien arme órdenes pregunta `ordenaA(r)` (order-math), no `r.vendor`**; y
la sugerencia sigue saliendo de `r.vendor`, con su horario. Se mueve, no se
copia (`moverALaOrden`, `devolverASuOrden`): está en una sola orden, y en la
suya sale "On another vendor's order". Se vacía con `order_override`. Sin la
columna `BarStockInventoryRow.mezcla` es false y todo sigue como antes. El
código es de su proveedor: al CSV de LOOP sólo va lo de LOOP con número
(`vaEnCsvDeLoop`; lo demás se avisa en Review) y el correo a otro va sin él.
Prueba: `test-otro-vendor`.

### El número de la orden

`persistOrderToSupabase` lo pide, lo guarda y **lo deja en la orden que le
pasaron** (`order.poNumber`): el PDF se hace con esa, no con la releída.
Del 2026-10-30 al 12-28 no lo dejaba y todo lo mandado desde Review and
send salió sin número (en Sent sí se veía). Quien haga un documento de una
orden recién colocada lo toma de ahí; nunca pide otro ni lo busca por
proveedor en el historial. Va en el PDF, en el asunto del correo y en el
JPG de una orden mandada; sin número no sale ni la etiqueta. El CSV de LOOP
no lo lleva: sus dos columnas son las que pide LOOP. Prueba:
`test-numero-de-orden`.

### Faltan conteos: "Suggestions are less precise"

`src/conteos-faltan.js` (2026-12-27, lámina "Aviso de conteos en la
orden", opción 3 con un destello naranja): en Orders › Open y en cada
orden, teléfono y escritorio, una línea que se abre cuando **faltan 2 o
más de los últimos 4 conteos semanales**; se quita sola con 3 de 4.
Saltar la semana es una falta; la semana de ahora sin contar todavía no;
antes del primer conteo no se debe nada. Dos y no una: una falta suelta
cambia 1 de cada 5 sugerencias, contar una semana sí y una no deja sin
sugerencia a casi la mitad (medido con Crown). Con la semana saltada va
dentro de "Count skipped", no en otra caja. Sale de `count_sessions`,
`cycle_periods` y `count_skips`: sin integraciones, sin escribir nada. El
destello sólo mueve `transform`, cada 6 s, y no pasa con reducir
movimiento. Prueba: `test-conteos-faltan`.

### Un producto, varios tamaños

`src/tamanos.js` (2026-12-27, lámina "Un producto, varios tamaños",
opción 1). Un producto se guarda UNA vez y su unidad es la botella que se
ORDENA (`bottle_size_ml`): on hand, par y órdenes van en ella, y una de
750 vale 0.75 de una de litro. Sus otros tamaños salen de `item_sizes`
(migración 065, caja "Sizes" de la ficha del teléfono) y de los códigos
de barras que ya dicen el suyo. **Sin la 065 corrida no cambia nada**: ni
botones ni caja. En el panel de conteo, con dos o más, sale una fila de
botones: por nombre viene marcado el que se ordena, escaneando el del
código. Cada botón guarda lo suyo y un Next guarda una pasada por tamaño.
La punteada de un tamaño no sale sobre otro (`marcas-zona.deTamano`).
Al corregir un código a mitad del conteo (`barcode-fix.js`), lo que se
mueve al producto bueno lleva el tamaño y la zona de cada pasada.
**No se rellena solo el `size_ml` de los códigos**: null significa "el del
producto" y unas 100 etiquetas de tamaño parecen estar mal; fijarlas
dejaría el error clavado. Falta: órdenes, facturas y precios por tamaño,
traspasos y unir dos repetidos (plan en los archivos del proyecto).
Pruebas: `test-tamanos`, `test-contar-tamanos`.

---

### Groceries: lo que no es alcohol (2027-01-01)

Axel, para Will's & Bill's: la hoja de papel de café, jugos, latas y
syrups, en la app pero "independiente del conteo de alcohol". **No es
inventario del bar**: vive en `groceries_items` y `groceries_settings`
(migración 070), `src/groceries.js` es el único que las lee y escribe, y
ninguna pantalla del bar las mira (ni al revés); lo vigila
`test-groceries`. Meterlo en `inventory_items` lo sacaría en órdenes, en
el correo de la mañana y en el dinero del estante.

El switch es de la LOCACIÓN, en Settings › Counting; encendido, sale su
tarjeta en el Home: al fondo, y segunda sólo los domingos desde las 4 PM
sin contar (`BarStockGroceries.lugar` y `colocar`; las del bar no se
mueven entre ellas). Tocarla, o su Manage, abre la entrada de la sección;
sus filas miden lo que las de More. La pantalla (`src/mobile-groceries.js`) es Inventory
con otra lista y reutiliza sus clases E ids a propósito: el cristal y los
permisos cuelgan de ellos. Un producto quitado queda con `active` en
false. Una escritura que la base no aceptó contesta 200 y cero filas: eso
es un fallo y se dice.

Contar (fase 2): `src/groceries-count.js` (los datos) y
`src/mobile-groceries-count.js` (la entrada, contar, cerrar y el conteo
cerrado), en `groceries_counts` y `groceries_numbers` (071). Cada número
se guarda PRIMERO en el teléfono y sube cuando hay señal; sólo cerrar la
pide. Un conteo abierto por locación: otro teléfono sigue el mismo, y en
un producto vale el último que se guardó. `qty` en null es "no se contó",
que no es cero. Uno cerrado no cambia (lo niega la base). Usa el marco del
escáner y el panel de cierre del bar con sus ids, pero crea los suyos y
los quita al salir; `count-session` y `count-finish` no se enteran. La
tarjeta vale siete días como la del bar (`BarStockHomeOrden.cicloAlDia`).
Prueba: `test-groceries-conteo`.

Ordenar (fase 3): `src/groceries-order.js` (los datos y el correo),
`src/groceries-pdf.js` y `src/mobile-groceries-order.js`, en
`groceries_orders` y `groceries_order_lines` (072). Una sola orden, a
quien compra. La cantidad abre en lo que falta para el par; sin par, o sin
contarlo nunca, se agrega a mano. Con la orden de ese conteo ya hecha, la
siguiente abre vacía. Se guarda PRIMERO (borrador, líneas, colocada, con
el mismo id) y después sale el correo, por el mismo `send-order` del bar;
"Mark as ordered" la coloca sin correo y descargar el PDF no marca nada.
Lo pedido no cambia (lo niega la base); `arrived` en null es "no se ha
dicho". El correo que se recuerda es el de la última orden con
`remember`. Un producto repetido lleva su grupo (`nombreDe`): "Coca Cola,
cans". Prueba: `test-groceries-orden`.

Eliminar (Axel, 2027-01-01): un conteo cerrado se apunta en
`groceries_deleted_counts` (073) y una orden pasa a `removed`. Nada se
borra ni cambia en la base. La orden de un conteo eliminado se queda.
Todo lo que lea conteos pasa por `BarStockGroceriesCount.estado()`, que
ya los deja fuera; en el teléfono se apartan también los ids recién
eliminados, o una lectura en camino los devolvería.

Lo que se usa (fase 4): `src/groceries-use.js` hace la cuenta y no guarda
nada; `src/mobile-groceries-use.js` es la pantalla Usage. "conté 1, pedí
4, siguiente conteo encontré 2, entonces sabe que usé 3": lo que había +
lo que entró − lo que hay. Lo que entró se dice al contar y va en
`groceries_arrivals` (074); sin decirlo, vale lo pedido. `uso` en null es
"no se sabe" (se encontró de más, o estuvo vacío todo el tiempo) y nunca
se cambia por cero. Una semana alta se aparta; con dos seguidas dice que
va subiendo. La cantidad de la orden sigue abriendo en el par, y lo
sugerido va debajo (`BarStockSugerido.juzgar`, el del bar). Sin Toast ni
facturas. Prueba: `test-groceries-uso`.

Todo Groceries es sólo del teléfono.

---

### HouStock: el otro lado de la app (2027-01-01)

Axel: "ampliemos Barstock como una familia, vamos a crear HouStock", para el
"resto del restaurante que no es bar"; y "no seria app independiente, dejas
pulsado el logo de barstock y cambias a houstock". Es la misma app con otro
Home y otras pestañas. Logo: "La gemela" (Hou en blanco, Stock en naranja).

- **`src/lado.js`** (`BarStockLado`) sabe en qué lado está ESTE teléfono
  (`bs_lado`) y si ya se estrenó (`bs_lado_estreno`). `hay()`: Groceries
  encendido en la locación y no es un bartender invitado; si no, todo es el
  bar. `destino(id, pant)` lo pregunta `ir()` del armazón: una pantalla sin
  `lado` es del bar (un aviso que abre Orders devuelve a BarStock), las de
  `lado: 'house'` son de HouStock, y las de `lado: 'ambos'` (More, Settings)
  no cambian nada. Sin este archivo el armazón funciona como siempre.
- **Quien nunca cambió no nota nada**: la tarjeta de Groceries sigue en el
  Home del bar y sus pantallas se abren ahí, con sus colores. Al cambiar la
  primera vez la tarjeta se muda a HouStock; en el Home del bar sólo sale el
  domingo desde las 4 PM si falta contar, o mientras haya un conteo abierto
  o en pausa, y tocarla lleva allá (`enElBar`).
- **`src/mobile-houstock.js`**: dejar pulsado el logo (650 ms, con una línea
  que se llena; mover el dedo lo suelta). El `touchstart` se frena porque
  iOS saca su menú de copiar o buscar y se come el gesto. Es lo único que
  se frena, y sólo encima del logo. La otra puerta es la fila de arriba en
  More. El aviso ("Press and hold the logo to switch") sale una vez, donde
  ya hay lista, sin nada abierto encima. También el Home de HouStock: las
  cifras, una tarjeta por categoría (con Order y Count again) y "Your
  lists".
- **Dónde está cada cosa** (Axel, tras probarlo: "esta pantalla debe ser
  inventory, orders se va a orders, counts se va a counts"). En HouStock no
  hay entrada de Groceries: **Inventory** (`groceries-list`) es pestaña,
  igual que la del bar, con las CATEGORÍAS arriba en vez de Everything |
  Needs fixing y "No par" en el botón de filtros. **Counts** (`groceries`) se
  abre con el botón de arriba a la izquierda, como en el bar. **Orders** es
  pestaña, sin atrás (`enBanda(…, raiz)` deja ahí el botón de Counts). El uso,
  en More. Los pares, en cada producto; lo que llegó, al contar. Quien sigue
  en el bar tiene la entrada de siempre: cada cambio pregunta `casa()`.
- Las pestañas salen de `hou: { orden, label, icono, si }` al registrar la
  pantalla (`tab` es la del bar); `houEn` dice cuál se enciende. El FAB
  cuenta en vez de escanear: con varias categorías pregunta cuál.
- **Las categorías** (`src/house-categorias.js`, migración 076). Cada locación
  tiene las suyas, con el nombre que les ponga. Una categoría es un JUEGO de
  piezas: su lista, sus conteos, sus órdenes y su uso, hechos con las mismas
  máquinas de Groceries. `groceries.js`, `-count`, `-order` y `-use` son
  `crear(de)`; lo de siempre (`BarStockGroceries`…) es una de ellas, en sus
  tablas `groceries_*`, y es lo único que ve el bar. Las demás viven en
  `house_*`, filtradas por `category_id`. Arreglar algo en una lo arregla en
  todas: no hagas una copia.
- Las pantallas (`mobile-groceries*.js`) son UNA y preguntan `G()`, `C()`,
  `O()`, `U()`, que son los de la categoría elegida (`actual()`). Lo que
  espera a la nube se guarda la suya en una variable antes del `await`.
  Contando, `fijar` impide que cambie.
- Groceries va siempre primera; no se renombra, no se mueve ni se quita. Una
  categoría vacía la ve sólo quien puede agregar productos, y en el Home no
  hay tarjeta hasta que tenga uno.
- Se crean desde "+ New category": en el Home, al agregar un producto y en
  Settings › Counting › Categories, donde también se renombran, se ordenan y
  se quitan. Quitar la apaga con todo dentro; crear otra con el mismo nombre
  la trae de vuelta. Con un conteo a medias no se deja.
  `src/mobile-categorias.js` lleva las pestañas y esas hojas.
- **`styles/houstock.css`**: todo cuelga de `html.bs-hou` (o de piezas
  `.hou-*`), así que lo del bar no puede cambiar por ella. Lleva su parte
  para el fondo blanco.
- **El logo y sus colores van juntos**, en `marca-hou`, el elemento que dice
  HouStock; nunca en `<html>`. Colgaban de ahí y la cortina de "Opening" y la
  pantalla de actualizar, que decían "BarStock", salían con los colores de
  HouStock. Esas dos se pintan antes que la app y preguntan `__bsHou`
  (index.html), que contesta como lado.js con lo guardado en el teléfono. La
  línea de dejar pulsado lleva los colores del logo que se pulsa.
- En el bar no se lee nada de `house_*`. Abrir en HouStock no abre Setup del
  bar solo; sigue en More.
- **El icono instalado** (`src/icono-houstock.js`). El iPhone lo lee, con el
  nombre, al añadir a la pantalla de inicio, casi siempre antes de entrar.
  Por eso lo dicen dos cosas: la cuenta, si ya entró (sólo HouStock en todas
  sus locaciones), y si no, la dirección: `/houstock` es la misma app
  (vercel.json, en cualquier mayúscula y con barra al final) con el icono y el nombre de HouStock. Quien tiene los dos
  lleva el de BarStock. Cambiar de lado no lo cambia. No cubre, ni puede: un
  icono ya puesto (se quita la app y se vuelve a añadir) y a quien escribe la
  dirección a secas y la añade antes de entrar. Prueba: `test-icono-houstock`.
- Falta: el escritorio, que no tiene este lado, y meter estas tablas en el
  respaldo de la app.

**Quién abre qué** (Axel, 2027-01-01: "si más adelante le quiero dar acceso a
barstock debería poder, o darle acceso a houstock a alguien que actualmente ya
tiene acceso a barstock"; "con acceso sólo a houstock no ven las ventas del
bar al cambiar de locación, sólo locaciones"):

- En People, una fila por locación con dos switches, BarStock y HouStock,
  para gente de PIN y para cuentas de correo (`setAccountAccess`, sólo Axel).
  Los dos apagados es no tener la locación.
- `user_location_sides` (migración 077), **aparte** de
  `user_location_access`: guardar a alguien borra y vuelve a poner sus filas
  de acceso, y un People viejo se habría llevado lo elegido. Sin fila es como
  siempre: el bar sí, y HouStock donde está encendido para quien no vaya bajo
  el candado del bartender. Por eso no hizo falta rellenar nada. La app y el
  servidor funcionan igual sin la tabla, y People enseña las píldoras.
- `src/acceso.js` es quien lo sabe. Donde alguien no tiene BarStock, envuelve
  fetch: una lectura del bar contesta vacía y una escritura, que no. Va por
  la locación de la que habla cada petición. Lo que no esté en su lista
  (`LIBRES`) es del bar: **una tabla nueva que no sea del bar hay que
  añadirla ahí**. Con una cuenta sólo de HouStock no sale ni una petición del
  bar (visto en el registro del servidor de mentira).
- `BarStockLado.solo()`: sin gesto, ni fila en More, y pedir una pantalla del
  bar lleva al Home de HouStock. En pantalla grande, `src/solo-casa.js` dice
  que HouStock está en el teléfono.
- **Quién puede cambiar qué** (`revisarLocs`, api/admin.js): nadie se cambia
  sus propias locaciones; un Owner y Axel sí, sin apagarse su BarStock. A un
  Owner sólo lo toca otro Owner. Quien no es Owner sólo da y quita en sus
  locaciones, y sólo el lado que tiene. Se mira lo que cambia, no la lista.
  El PIN de otro, sólo si todo lo de esa persona lo tiene él también
  (`pasaDeLoMio`): con el PIN se entra como ella.
- **Lo que recibe al crear su cuenta** dice HouStock, BarStock o los dos
  (Axel, 2027-01-02): asunto, quién lo manda, logo, bienvenida, pasos, botón
  y pie (`lado` en `lib/email-shell.js` y `lib/alta-email.js`). Se suman las
  locaciones: uno en cada una son los dos, y el correo dice dónde. Sin
  elegir, lo mismo que enseña People. También "Email a new code", el QR y
  "Copy name and PIN". Con sólo BarStock el correo es el de siempre, letra
  por letra. **Si algo de eso no se puede leer, el correo no sale**: People
  enseña el código y el porqué, y sin los switches el QR va por lo apuntado
  en la cuenta. Desde una Preview el correo lleva la dirección de siempre y
  no `/houstock`: todos apuntan a producción, que puede no tenerla todavía
  (lo dice la dirección de la petición, no `VERCEL_ENV`). Los de Supabase (confirmar el correo de Sign up y Reset
  password) no están aquí: se escriben en su panel y no saben de lados.
- **El servidor mira el campo que escoge los datos**, no el `locationId` que
  diga la petición: `restaurante` en Toast, `restaurantUnitId` en MarginEdge,
  `location_id` en TripleSeat (`negarSinBar`, lib/integracion.js). Sólo a
  quien tiene algún límite; lo que no se puede resolver a una locación suya,
  no. Un proveedor nuevo le nace cerrado.
- Si `user_location_sides` no contesta, vale lo apuntado en la cuenta
  (`app_metadata.sin_bar`, que escribe api/admin.js al guardar): un corte no
  deja a nadie sin BarStock ni se lo abre a quien no lo tiene.
- De verdad lo cierran la base en las quince tablas de HouStock (reglas
  `restrictive`, `house = false`) y el servidor en Toast, MarginEdge,
  TripleSeat, respaldos y avisos (`negarSinBar`, `sinBarDe`). **Las tablas
  del bar, no**: eso es la Fase 0. El correo de la mañana va a una lista de
  direcciones, no a cuentas, así que esto no lo mira.

`node tools/test-houstock.js` (69), `node tools/test-house-categorias.js`
(45) y `node tools/test-accesos.js` (167).

### Orders apagado en una locación, y la hoja para pedir (2027-01-01)

Axel: quien pide en The Jockey "se rehusa a usar la funcion de la app, asi
que basicamente la quiere para inventario nada mas". **Encendido en todas**
al estrenarlo: lo apaga él en Jockey. Plan completo en cinco fases; ésta
es la 1 (el switch y la hoja). Las demás (la factura como llegada, el LIVE
bajo cero, sin MarginEdge, el cron) no están hechas.

- **La columna:** `location_settings.orders_enabled` (075, corrida con su
  sí), `true` por defecto. Sin columna, sin fila o con la lectura rota es
  ENCENDIDO: Crown no puede perder sus órdenes por un fallo de red.
- **`src/orders-switch.js`** (`BarStockOrdersSwitch.apagado()`) es lo único
  que se pregunta. La fila está en Settings › Orders and email (teléfono).
  Guarda copia en el teléfono para que Orders no salga un instante al
  abrir, y relee cada 5 minutos.
- **Apagar ESCONDE, no apaga nada:** el uso, el par, Pour·IQ y el perfil
  nocturno siguen aprendiendo, para encenderlo un día con el historial
  hecho. Orders pasa a ser Invoices. `lib/push-cron.js` no manda el aviso
  de día de orden.
- **`guest.js` `puede('ordenes')`** dice que no con el switch apagado. Lo
  que no es una orden del bar (Transfers, Groceries, el candado del
  bartender) pregunta por `dePersona()`, que no mira el switch. Una
  función nueva de pedir usa `puede('ordenes')`; una que no, `dePersona`.
- **`styles/orders-off.css`** sólo esconde, con `html.bs-orders-off`. No se
  usa `bs-sin-ordenes` porque también esconde la orden de Groceries.
- **`src/order-sheet.js`**, la hoja: Inventory (y al cerrar el conteo, y en
  el ciclo), sólo con Orders apagado y el ciclo en `done`. Sale TODO el
  inventario, también lo contado en cero: lo que no está no se pide. El
  número es el on hand del conteo, nunca el LIVE, y la fecha es la del
  último conteo que cerró una semana (`cycle_periods`), no la del ciclo,
  que "Skip this week" mueve sin contar.
- Pruebas: `test-orders-switch`, `test-order-sheet` (sin jsdom).

## Las trampas de CSS

**`app.css` fuerza `border-radius: 999px !important` sobre todo `<button>`**,
con un selector de 21 `:not()` (especificidad 0,21,1). La única forma fiable
de vencerlo es **un prefijo de ID** (1,0,0). `mobile-app.css` ya lo
documenta con `:is(#mScreens, #mTabs, #mBand, #mSheet)`, y `#cfPanel` se
añadió para la pantalla de cierre de conteo. Esto costó tres rondas de
*"que noooooooo"* antes de encontrarse.

**iOS hace zoom en cualquier `input` por debajo de 16px**, y con el zoom
bloqueado no se sale de ahí. `--m-strong` es 14 × 1.14 = **15.96px, no
sirve**. La forma correcta es `max(16px, var(--m-x))`, dentro de
`@media (pointer: coarse)`. Y **que no afecte al escritorio**: eso fue una
corrección suya explícita.

**Nada de tamaños sueltos en lo que ve el teléfono.** Todo cuelga de la
escala de `:root` en `mobile-app.css` (`--m-base: 14px` y sus múltiplos).
Si necesitas algo más grande que `--m-figure`, usa `calc(var(--m-figure) *
1.5)`. Hay un test que lo exige.

**El aire va por arriba.** `margin-top`, nunca `margin-bottom`. Dos
convenciones en la misma columna se encuentran en algún sitio y ahí el hueco
desaparece o se dobla. Ya pasó dos veces en dos días.

**La barra de "Do we have"** (Home, su copia acoplada y la de Buscar,
marcadas `.m-vidrio`) lleva el cristal del botón de Counts (antes Time Machine), la campana y el
escáner (Axel, 2026-11-13, opción A): comparte LA MISMA regla que
`#mBand .m-ico`, no una copia. Esa regla no puede llevar `position`: con
su id le ganaba al `absolute` de la copia y al `fixed` de Buscar.
Acoplada o fija va sin desenfoque propio (detrás ya está la escalera).
La de Inventory también (2026-11-14, opción B sin las pestañas), con su
filtro y su + en la misma regla: el + de cristal verde, sin desenfoque
propio (va pegado bajo el header), y los tres con un solo alto,
`--m-inv-alto` (medían 50, 52 y 44: la barra arrastraba el margen de
`.m-searchbar.on`). Y la de Orders › Sent, con su filtro y la misma X
(Axel, 2026-12-25: "debería ser como en inventory"; la de Add invoices
también): esas reglas cuelgan de `.m-adj` y de `.m-inv-bar2`, no del id
de Inventory, que dejaba el filtro de Orders sin alto ni cristal. Las
demás barras de búsqueda, no. **Forma (Axel, 2026-12-29 y 30): píldora**
en Home, su copia acoplada, Buscar, Inventory y Orders, con el filtro
redondo como el +; las de las hojas y Toast › All products siguen a 16. Los botones de las tres cifras del
Home y "All products" de Toast, también (opción B): su texto va suelto,
así que el reflejo va en `z-index: -1` con `isolation`, y **Review (y
Retry) sigue amarillo sólido**, el único que avisa. Las pestañas Sales /
Movement / Changes (`#mhTabs`, opción B: la elegida también de cristal,
azul) y Bottles / $ de Toast (opción A: la elegida sigue sólida), con el
mismo cristal en el carril; a sus botones se les quita el desenfoque y la
sombra de `app.css`, que sobre el cristal dibujaban una pastilla fantasma.
`.m-sx-tabs` de People y Orders no se tocó.

**La barra del Home se escribe sola** (Axel, 2026-12-20, lámina "Home
search · brighter and animated": B, nombres de botella, cada 6 s, sólo
teléfono): `src/buscador-vivo.js` escribe "Do we have" al abrir y detrás
nombres del inventario ENTERO de la locación, barajados, sin repetir
hasta acabarlos ("que no vayan a ser nada más 5 o 10"). Desde el
2026-12-30 rotan además todas las preguntas que contesta ("todas las
posibles deben rotar ahora en ese campo"): tres de cada cuatro, de
`src/mobile-preguntas-muestras.js`. Sale sólo lo que, copiado tal cual,
contesta, y lo que cabe entero (`cabe` mide con la letra de la barra; un
nombre largo se corta en palabra, sin "…"). Escribe en TODAS las `.m-sb-vivo` (la barra y el clon de
band-dock), se para fuera del Home o con la app escondida (lo despierta
`mirar()` desde el show del Home), y con reducir movimiento se queda en
"Do we have…". El brillo B (`.m-sb-home`) es sólo de la barra del Home y
su copia; Buscar e Inventory no lo llevan. Prueba: `test-buscador-vivo`.

**Las filas de las listas no llevan desenfoque** (2026-11-15, a prueba:
"si no me gusta lo eliminamos"). `app.css` le pone `blur(6px)` a todo
`<button>`, y las filas son botones: cada fila visible se desenfocaba en
cada fotograma del scroll. Una regla en `mobile-app.css` lo quita en
`#mScreens` salvo a los botones de cristal (en su `:not`, o con id).
Medido en Chromium: ~100 → ~140 fotogramas en 3 s. Un botón de cristal
nuevo en las pantallas tiene que entrar en ese `:not` (o llevar id).
Prueba: `test-listas-sin-blur`. Las escaleras del desenfoque
progresivo (la banda, la búsqueda acoplada y el suelo de las pestañas)
van con CUATRO capas, de 2, 6, 13 y 22 px (eran seis; Axel, 2026-12-16,
lámina "Blur · today vs lighter": "se ven igual"), y el velo del
teléfono (`body.m-shell::after`) ya no desenfoca: la foto se desenfoca
a sí misma (`filter` en `body::before` y `#bgLayer`, salvo con un fondo
animado), que no se rehace al rodar.

**Los fondos animados** (Axel, 2026-11-22, lámina: Aurora, Liquid y
Bokeh; "si hay mucho lag, pongo uno estático"): `src/fondo-vivo.js`, en
el selector del teléfono tras las fotos. Se guardan como `anim:aurora`
en `mobile_background_src` y `fondo.js` los pinta DENTRO de `#bgLayer`.
**Con uno puesto, el velo (`body.m-shell::after`) va SIN
`backdrop-filter`** (`body.fondo-vivo`): desenfocar algo que se mueve
rehace el blur de la pantalla entera en cada fotograma. Los colores ya
son suaves de por sí, sólo se anima `transform`, se pausan con la app
escondida (`fondo-pausa`) y se quedan quietos con reducir movimiento.
Lo que sí sigue desenfocando encima: la escalera de la banda (4 capas,
sólo arriba). **También en el escritorio** (Axel, 2026-11-26: "agrega
versión de los fondos animados del teléfono para escritorio"): el
selector de Settings › Appearance los ofrece (`listaEscritorio`, con su
miniatura; `lista()`, la de la pantalla de entrada, sigue sin ellos) y se
guardan en `background_src`. El dibujo es UNO, `styles/fondo-vivo.css`,
sin media (vivía dentro del @media del teléfono); y con uno puesto, los
vidrios grandes del escritorio (`#dkVidrio`, las tarjetas del Home) van
sin desenfoque, la misma razón que el velo del teléfono; el header y la
barra lateral (`#dkMarco`, un solo vidrio) SÍ lo conservan (Axel,
2026-12-03: "debería conservarlo"). Prueba: `test-fondo-vivo`.

**"Own background": el interruptor y los colores lisos** (Axel,
2026-12-30, lámina: "apagado la app queda como hoy, encendido me deja
elegir entre esas opciones o los fondos que ya tiene la app"; y es de la
LOCACIÓN: "se cambia para todos los teléfonos"). More › Settings ›
Background, sólo teléfono. Ocho colores en `LISOS` (backgrounds.js).
- **Cabe en `mobile_background_src`, sin migración**: encendido, detrás
  del fondo que ya había va `#bs-own;<lo elegido>;<el de antes>`
  (fondo.js). La almohadilla no es parte de la imagen, así que una versión
  que no conoce la marca enseña la de antes. Apagar escribe justo el de
  antes. Nunca se guarda un `solid:` a secas.
- El color lo pinta `styles/fondo-liso.css` por `html.fondo-liso` (en el
  `<html>`: se pone en el `<head>`, con la copia local). Cada color lleva
  su `--tinta` opaca, del mismo tono, y el tinte del header y del suelo.
- **White es el único con letra oscura, y esa hoja se GENERA**: tras tocar
  un color, un fondo o un borde en `mobile-app.css`, correr
  `node tools/fondo-claro.js`, subir su `?v=` y mirar esa pantalla en
  White. Cada regla lleva los dos colores y `--ko`, heredado de la
  superficie, dice cuál: sobre una tarjeta oscura, el de siempre. Un color
  de letra puesto desde JS no pasa por ahí. Detrás de la hora y la batería
  hay un tramo gris: iOS las pinta blancas en la app instalada.
- Prueba: `test-fondo-liso` (sin jsdom) y el final de `test-fondo`.

**Tinta es el fondo de las tarjetas, desde ahora el estándar** (Axel,
2026-11-18, lámina B: "vamos a ir ajustando las distintas pantallas a
él"). Es el de *From Toast* en Recipes: un panel azul marino casi opaco
(`--tinta`, `rgba(15,23,42,.62)`) con borde fino (`--tinta-borde`), en
`:root` de `mobile-app.css`. **No lleva `backdrop-filter`**: lo que se
ve borroso detrás es la foto del fondo, que ya viene desenfocada. Se lee
mejor que el blanco al 6–12 % de antes y no cuesta nada al rodar (el
lag de las listas no venía de ahí: las filas ya iban sin desenfoque).
Lo que avisa conserva su borde ámbar o rojo y un toque de su color en
la esquina, sobre la tinta (`.m-fic-ojo` / `.m-fic-mal`). Ya la llevan
Inventory (`.m-inv`), las tarjetas de Do we have y la ficha (`.m-fic`),
Running out (`.m-ro-c`), las tres cifras del Home (`.m-cf-c`, sin
sus botones), Orders entero (Open `.m-ordv`/`.m-ord-l`, To buy
`.m-tb-l`, Sent `.m-hcard`/`.m-hlist`, Invoices `.m-icard`/`.m-iatar`/
`.m-itot`), More y Settings (`.m-item`, que usa también People; la
tarjeta de versión, `.m-hero-ver`, con su azul) y Recipes. Cuando Axel diga "ponle Tinta" a una pantalla, es esto:
**las variables, nunca el color copiado**; `test-listas-sin-blur`
falla si el color aparece fuera de `:root` o si una regla de Tinta
lleva desenfoque.

**El buscador que contesta** (Axel, 2026-12-30, opción 1: reglas, sin IA;
"La tarjeta"): en Buscar del teléfono, si lo escrito no es ninguna botella
(`buscar()` va primero y no cambió), se mira si es una pregunta.
`src/preguntas.js` sólo ENTIENDE (qué se pregunta, de qué producto y de qué
días; inglés y español; funciona en node) y contestan
`src/mobile-preguntas.js` (vendido, cuándo se acaba, qué se acaba, última
orden y qué llega) y `src/mobile-preguntas-mas.js` (todas las demás: "¿5
preguntas? ¿Que no hiciste muchas más?"), con las mismas piezas (`_p`). De
qué pantalla sale cada número está en la cabecera de cada archivo. Reglas
que no se saltan:

- **Con duda no hay número.** Una palabra desconocida → la dice; mal
  escrita → "Did you mean"; varias → "Which one?"; lo que aún no se
  contesta (`luego`) lo dice. Tres días a la vez, también: contestar por
  el primero sería el número de otra pregunta. Una palabra corriente nueva se añade al
  vocabulario (`V`); si cambia la pregunta, NO va en `RELLENO`.
- **Los números son de las pantallas**: toast-sales (Sales), live-cache y
  run-out (la ficha), running-out (el Home), `state.orderHistory`, y el
  reparto de Sent por `BarStockLive.leerReparto()`, nunca por la carga de
  Sent, que ESCRIBE enlaces. Preguntar no escribe nada: "add 3 Aperol"
  enseña el botón, y al tocarlo hace lo mismo que el de Trends
  (`updateFinalOrder`). Al añadir una pregunta, comparar su respuesta con
  la pantalla con datos de verdad.
- **Un nombre es un nombre** (`tapar`): se quita de la frase ANTES de leer
  fechas y verbos. "How much is Jasci Montepulciano 2017?" contestaba las
  ventas contra el año pasado; igual "Hennessy VS", "10 Year" o "Forever
  Summer". Una palabra nueva en el vocabulario puede estar en un nombre:
  la prueba compara cada nombre difícil con uno neutro, frase por frase.
  "How much is" es el precio; para lo vendido hay que decirlo.
- **Lo que no está cargado se lee al preguntar** (`pide`): una lectura por
  cosa y restaurante, cinco minutos. Más atrás de 13 semanas, un mes como
  mucho, sólo esos días (`vendidoViejo`). De otro restaurante, sólo su
  último conteo y sólo si la cuenta entra en él.
- Si una respuesta falla, se dice en la tarjeta y Buscar sigue.
- Sin "Money", botellas y ni un $; sin "Orders and invoices", nada de lo
  ya pedido. Sin Toast, lo usado entre conteos, y lo dice.
- Una sugerencia (`PLANT`, en los dos archivos) sólo sale si ahí se puede contestar (`si`), y
  `test-preguntas` toca todas y mira que se contesten.
- **"What's in season" es la del MES de hoy** (Axel, 2026-12-31, al ver los
  28 de todo el año: "debería mostrarme qué se elevó en esta temporada, NO
  TODAS"). `preguntas.js` dice de qué meses habla (`cuando`: ahora, el que
  viene, mayo, el verano, todo) y `enSazon` filtra; de noviembre a enero
  son sus tres meses. Salen todos los del mes, lo que más se vende primero.
  La lista entera sólo si la pide ("all seasonal products").
- **La barra del Home rota todas** (`mobile-preguntas-muestras.js`,
  `LISTA`): al añadir una respuesta, su frase va ahí también, con cuándo
  tiene respuesta (`si`, `de`); la prueba avisa si falta. No lee para
  enseñar, salvo cuatro lecturas pequeñas, una vez (`una`).

El escritorio no lo tiene. Prueba: `test-preguntas`.

**Buscar un producto escribiendo es UN buscador, a pantalla completa**
(Axel, 2026-11-18, lámina A): `BarStockBottleSearch.abrir({ pantalla:
true, … })` de `src/bottle-search.js`. Un campo DENTRO de la página no
sirve en el iPhone: al escribir, Safari desplaza la página para ver el
campo, se lleva la banda y la lista queda flotando sobre un hueco
(pasaba en la factura y en Transfers). El buscador ocupa la pantalla
entera con el teclado encima (`BarStockSheet.alTeclado(h, { completo:
true })`; medir sólo lo de encima del teclado dejaba un hueco), es un
velo transparente sobre el FONDO de la app (la página, la banda y las
pestañas se esconden mientras está abierto), con el campo y Cancel
arriba, la sugerida, la lista con su scroll y las salidas al
final (`pie`: "Not mine", "Unlink"); sólo elige, guarda quien lo abre.
Ya lo usan la factura (`mobile-invoices.abrirBuscador`), el + de una
orden de Open (`mobile-orders.buscarParaAnadir`), Transfers
("Add a product" y "Which is yours?"), Liquor from Toast, Recipes y
Wine from Toast (que tenía la rueda nativa, un `<select>`): es
la ÚNICA forma de `BarStockBottleSearch.abrir` (la hoja de abajo de
antes, `.m-tl-hoja`, se quitó). La línea de debajo de cada botella es
`BarStockBottleSearch.ficha()`, la misma en todos. **Un buscador nuevo no se
escribe: se abre éste.**

**Cada tarjeta del carrusel dibuja lo suyo** (Axel, 2026-11-21, lámina
de las siete; Running out R2): los dibujos viven en `src/home-cartas.js`
(`BarStockHomeCartas`), sólo HTML con datos ya calculados, y
`mobile-home.js` los pasa en `libre` a `pintarTarjeta`, que pone el
encabezado (con `kr` a la derecha) y los botones de siempre. El cuerpo
libre mide lo mismo que los tres renglones de la plantilla: todas iguales
de alto. Las siete ya lo usan: Running out (cada botella con la silueta del conteo,
`formaDe`, llena contra su par), Orders waiting (una columna por
proveedor con su logo), Orders placed (la semana desde hoy con cada
logo en el día en que llega su orden, `arrivesAt`; sin llegadas, la
plantilla), el ciclo (la pista de lunes al domingo de
`home-orden.finCiclo`, "Count tomorrow", "Day N of 7"), los pasos del
domingo (1 y 2, como losetas), el conteo (lámina D, 2026-11-21: tres
columnas iguales, botellas, tiempo y lo que falta, con una barra hacia lo
esperado de `bottleProgress`; sin conteo anterior, la tercera son las
zonas y no hay barra; el anillo de antes amontonaba todo a la izquierda
y perdió el tiempo) y el transfer (de
dónde a dónde, en `transfer-confirm.js`, por eso `home-cartas.js` carga
antes que él). Pruebas:
`test-carrusel-cartas` y 1b de `test-transfer-confirm`.

**Debajo del carrusel, Toast · TripleSeat · MarginEdge** (Axel,
2026-12-01, lámina "one card, three connections"): las pestañas
(`#mhTabs`) son las tres conexiones, SIEMPRE las tres; una tarjeta sin
datos dice por qué (sin conectar, leyendo, lo que contestó). Movement y
Changes se escondieron sin borrar el código: con
`window.BarStockHomeViejas` vuelven detrás. **Las tres tarjetas son UNA
forma** (`.m-tj` sobre `.m-ts`, la de Toast), pieza por pieza en el
mismo sitio: logo, estado y selector, ‹ periodo ›, la cifra
con su píldora (y en Toast $ la leyenda en el mismo renglón,
`.m-ts-fila`), siete barras (tocar un día filtra; otra vez, todo), cuatro
renglones y los botones al pie. **De alto FIJO**: 40.4 × `--m-base` (566
px; eran 42 con la línea de estado en su propio renglón). **El estado va
junto al logo** (Axel, 2026-12-29, lámina "Home más pulido"): `.m-tj-ok`
(`okSync` en mobile-home.js), palomita y "Synced 10:59 PM", corto para no
pasar por debajo de Invoices | Vendors; ámbar si es vieja (la regla de
Toast; 26 h en las otras dos) o "Never synced". Con menos de 358 px de
tarjeta se va la palabra. En pantallas anchas Toast sigue con
`.m-ts-sync`. "Only DEFINITE" pasó al título de la lista. El
logo de MarginEdge, todo blanco; nada la hace crecer, lo que no cabe va detrás de su botón ("+N more"). Antes de añadir
algo, medir que cabe en las tres vistas de cada una. Toast: Bottles | $,
Full report y All products al pie, que abren la **pantalla Toast**
(Axel, 2026-12-01, lámina "Toast on the phone · a screen of its own", B:
"necesita una pantalla dedicada como triple seat"): ya no hay hojas;
`mobile-sales.abrir` monta `.m-tsc`, fija como la de TripleSeat (la MISMA
regla `:is(.m-trip, .m-tsc)` y la de `:has` que esconde lo de debajo),
"Toast" en la banda con su atrás. Arriba la semana ‹ ›, tres cifras
(botellas y dinero contra lo normal; el mejor día o cuántos productos) y
los siete días con la raya de lo normal (tocar uno filtra; otra vez, la
semana); pestañas `#mvTabs` (regla de cristal de `#mhTabs`) Products (lo
de All products, con su filtro, que no se rehace en cada letra) | Money
(lo de Full report) | Week (lo normal de cada día y el total de las
últimas 8 semanas; tocar una la pone arriba). Sin Bottles | $: lo
deciden las pestañas. All products abre en Products y Full report en
Money, en la misma semana y día. Prueba: `test-ventas-lista`. **Year**, la cuarta pestaña (Axel,
2026-12-16, lámina "Sales · vs last year", la opción "year with one week
on top", elegida frente a meter la predicción en las barras): arriba la
semana que viene, la misma semana del año pasado (364 días antes) × el
ritmo de este año (las últimas semanas enteras contra las mismas del año
pasado, sólo las que tienen sus 14 días; con menos de 4, "No trend yet" y
la del año pasado tal cual) y Liquor & wine contra una semana normal;
debajo el año, licor y vino y el mes HASTA AYER, y el Net de cada mes con
la raya del año pasado sólo donde está entero. **El año pasado sólo está
desde el 16 de diciembre de 2025** en Crown (la carga del 16 de diciembre
de 2026 pidió 365 días; en W&B se cortó guardando el 20 de enero de 2026 y
Jockey sólo tiene desde el 12 de junio): nada se
compara contra lo que no está, se dice, y se llena solo. Sólo con
"Money" (es todo dinero). Se lee al entrar en la pestaña (unas 700 filas
de `toast_sales_days`, paginadas). Las cuentas, `src/ventas-ano.js`, con
`partir` de locaciones-hoy (la misma regla de Net sales y de Liquor &
wine). El escritorio aún no la tiene. Prueba: `test-ventas-ano` y el
grupo Year de `test-ventas-lista`. TripleSeat (`pintarTrip`): Events |
Bottles, la semana desde hoy y las tres siguientes (cada una se lee al ir
a ella), invitados con ≈ botellas y lo de más (eventos-pedido), All
events (la pantalla) y "Order N extra". **Refresh al pie** (Axel,
2026-12-12: subió la hoja de Jockey y los eventos seguían "Bar ?" hasta la
carga de la mañana): llama `eventos-pedido.refrescar` (el `refrescar` de
lib/tripleseat-cron), gira mientras lee, dice en un toast qué pasó y relee
la semana. Con "Order N extra" va sólo el ícono (no cabe). El servidor no
salta la lectura "reciente" (10 min) si la última carga dejó eventos
PENDIENTES (`pendiente`: sin leer por tiempo o leídos con otra `VERSION`
de las hojas; un 429/404 no cuenta) y `cargar` dice cuántos quedan
(`pendientes`): el toast pide tocar otra vez. Prueba: 6b de
`test-tripleseat-cron` y el de Refresh de `test-home-secciones`. MarginEdge (`pintarMe`): Invoices
| Vendors ("Vendors" y no "Categories" de la lámina: casi nada tiene
categoría), todo de UNA lectura, la de Spent this cycle
(`mobile-invoices.resumen`, que da también cada factura), el estado de
cada factura con `morning-report.facturas` (el reparto del correo y de
Sent), y al pie "N to fix" en ámbar (la hoja de Spent), Sync e Invoices ›;
sin ‹ › (sólo se leen las del ciclo abierto). La tarjeta TripleSeat del
carrusel y la cifra Spent this cycle se quedan: son los avisos cortos.
Prueba: `test-home-secciones`.

**Los títulos de las tarjetas del Home son un PÓSTER** (Axel,
2026-12-02, tres láminas: "planos y pequeños", "quiero una app HERMOSA,
no sólo útil"; G3 y luego A). Barlow Condensed (`--m-poster`, en
`index.html` sólo 800 y 900), mayúsculas, 900 y del MISMO tamaño en
todas las tarjetas del carrusel (`calc(var(--m-figure) * 1.3)` con tope
`10vw`: "TRANSFER TO CONFIRM" no cabía en 375), en su propio renglón;
debajo, la cuenta (`kr`) a la izquierda y "● Live" a la DERECHA (antes
iba delante del título). Lo pinta UNA función, `cabeza` de mobile-home,
para la tarjeta libre y la de plantilla (en ésta, a lo ancho encima de
las dos columnas). **La tinta que se acaba (`.m-hero-tinta`: degradado
más vetas de pincel seco) es SÓLO de Running out first** ("esa sólo
aplica para esta tarjeta"). Las tres cifras (`.m-cf-k`), la misma letra,
blancas y sin tinta. Las tarjetas crecieron de 198 a 245 px. El ⇄ de
Transfer va aparte (`kIco`): el escritorio lo pone delante de su rótulo,
el póster no. La tarjeta de versión de More también es `.m-hero-k` y NO
cambia: el póster vive en `.m-hero-kl`. **El Home del escritorio,
igual** (Axel, el mismo día: "¿por qué no hiciste las del escritorio
también?"): `.dkh-k` en póster a 24 px (a 28 "TRANSFER TO CONFIRM" no
cabía en una columna), la cuenta y Live a la derecha en el MISMO renglón
(las tarjetas son de alto fijo: un renglón de más cortaba su pie), la
tinta (`.dkh-tinta`) sólo en Running out y las cuatro cifras
(`.dkh-cf-k > span`) en la misma letra. Las vetas viven UNA vez,
`--m-vetas` en `:root` de mobile-app.css. Prueba: `test-titulo-poster`.

El radio de las tarjetas del carrusel (`.m-hero`) es **20px**, y es la
referencia cuando pida "como las tarjetas". Las filas de Inventory (`.m-inv`) son
del tamaño de las tarjetas de Running out (Axel, 2026-11-15, opción B):
radio 20, el nombre en `--m-strong` negrita, la cifra en `--m-figure`
con su "/par" pegado, y la línea de abajo en una sola fila.

### El header al hacer scroll (patrón para todas las secciones)

Axel, 2026-11-09, empezando por el Home (opción A sobre lámina). Va a
repetirse en otras secciones, igual:

- **Arriba, todo como siempre.** Nada cambia en reposo.
- **Al bajar, lo que titula la pantalla se va**: en el Home, el saludo
  y la píldora de locación. Se desvanecen con el scroll antes de llegar
  al logo; nunca pasan por debajo de él leyéndose.
- **La búsqueda se acopla bajo el logo, tal cual**: mismo tamaño y
  estilo, 8 px bajo la banda. Desde ahí es parte del header.
- **El desenfoque es PROGRESIVO y empieza justo debajo de la
  búsqueda**: nítido 10 px por debajo de ella, creciendo en 50 px por
  detrás de ella (cuatro capas de 2 a 22 px de radio, la escalera
  `.m-dock-esc`, igual que la banda), y del todo borroso en su parte
  alta y en el header. **No es un blur con
  una máscara que lo transparenta**: eso se hizo primero en las tres
  pantallas y Axel lo notó ("pedí progressive blur y estás poniendo
  blur"). Cuando pida desenfoque progresivo, es la escalera.
- **Todo regresa sólo al volver arriba**, no con cualquier gesto hacia
  arriba a media página (no se le preguntó a Axel; si pide lo de
  Safari, se cambia).

Vive en `src/band-dock.js` (`BarStockBandDock.enganchar({ pantalla,
barra, desvanecer })`), que la pantalla llama en cada pintado. Hay dos
formas: con algo encima que se va (el Home), una copia fija aparece al
llegar la barra a su sitio; con la barra ya arriba y siendo un `<input>`
de verdad (Buscar), `fija: true` con `scroll`, la barra misma va fija,
la lista lleva su propio scroll por debajo de ella y la página no se
mueve. Una copia de un `<input>` no sirve: el teclado escribiría en el
escondido. Y sticky en la página tampoco: en el iPhone el teclado se
lleva el header y el elástico arrastra la barra
(`overscroll-behavior` en el `<html>` no lo para ahí).

Con título **y** campo de verdad (Inventory), la tercera forma:
`pegado`, con `scroll`, `titulo` y `nombre`. La lista lleva su propio
scroll; el bloque que se queda (pestañas y filtro) se pega con sticky
*dentro* de la lista, que lo mueve el navegador y por eso es suave; y
el título de la pantalla sustituye al logo en el header con un fundido
ligado al scroll, no disparado: primero se va el logo, después entra
el título. Axel lo pidió así: "que la animación sea suave". Orders
usa la misma forma: se quedan las pestañas (Open / Sent / Invoices);
"Quick order" sube con la lista. Inventory y Orders entran ya
acopladas (`siempre`): el bloque empieza justo donde se pega, sin
recorrido. Dentro de un detalle de Sent o de Invoices (2026-11-12), el
nombre del proveedor va a la banda con `enBanda` (el botón de Counts, antes Time
Machine pasa a ser atrás, como Settings) y la sección pega su bloque
con `BarStockBandDock.fijar(el)`: la tira de tres totales (`.m-itot`;
en Invoices total, líneas y unidades; en Sent, desde el 2026-11-21,
recibido, pedido y productos, y los totales del final de la lista se
fueron a ella). La línea chica de debajo ("PO · sent · invoice") se
quitó en las dos y va a la banda bajo el nombre, con el estado:
`enBanda(titulo, sub)` ("CT-0221 · Tue Nov 18 · All in", "#1296630 ·
Thu Nov 19 · Closed"; opción B); cada llamada la pone o la quita
(Resend / Reopen de Sent iban pegados así hasta el 2026-11-21; desde
entonces van fijos donde Done en `#mhAcc`, opción B: Resend en el
cristal azul a lo ancho y Reopen redondo en cristal rojo, con su icono;
el aviso de confirmar sale en el mismo sitio, Cancel / Delete and
reopen debajo). Lo marca con `.m-det-fijo` porque su aviso rehace el
marco de Orders, y el marco lo vuelve a pegar; sin la marca, el aviso
deshacía lo pegado. El detalle de un proveedor en Open, igual desde el
2026-11-20 (Axel: "estilo de un submenú de Settings"): el proveedor en
la banda, el atrás en el sitio de Counts (antes Time Machine). Desde el 2026-11-22
(lámina B ajustada: "Review and send" y "Add a product" competían) el
total y las líneas van en la banda bajo el proveedor (`enBanda(titulo,
sub, aviso)`, "8 without price" en ámbar), y abajo, donde Done, `#moAcc`
como `#mhAcc` de Sent: "Review and send" (`#moSend`) a lo ancho en el
cristal azul, sin el total, y el + (`#moAdd`) redondo, verde como Quick
order, a la DERECHA; al tocarlo el buscador a pantalla completa SALE
de él (`salirDelBoton`: se abre al momento y la PÁGINA se abre en un
agujero que crece desde el + —máscara en cada pieza con su centro en
`--mx/--my`, radio `--sale-r` en el body movido por JS—, por el que se
ve el fondo de verdad de la app con el buscador encima recortado al
mismo círculo; un cristal verde que crecía "no sale del botón", y un
buscador que se desenfocaba solo enseñaba "un fondo distinto" hasta
terminar; sin animar con reducir movimiento) (`buscarParaAnadir`, lámina A sin el teclado, el
mismo día: el recuadro de `add-to-order.js` flotaba tras la animación y
su campo hacía zoom): sólo lo de ese proveedor sin colocar; lo elegido
entra con 1 y se ajusta con el −/+ de su línea, marcada "added"; lo que
ya estaba sólo lleva a su línea. La revisión de enviar, en el teléfono,
**sin nada repetido** (Axel, 2026-12-21, lámina "Review the order · without
repeats", "Develop y main"): el proveedor sigue en la banda con
"$total · N lines · N bottles" y su atrás, y la página ya no lleva la
cabecera (ni su chevron, ni "Review the order", ni el total); sin banda
(el escritorio) sigue con su cabecera. Un solo Add: sin la ficha
"+ Add" (#mrAdd sólo en el escritorio), el campo #mrNuevo siempre a la
vista y su Add apagado hasta escribir. Place & send (#mrGo, `.m-rev-fijo`)
fuera de la tarjeta, fijo donde Done con el cristal azul de #moSend, y
`.m-tx-hueco` al final. La tarjeta de enviar con más presencia ("dale un
poquito de protagonismo"): tinte y borde azul, título --m-title, fichas y
campo más grandes, sólo en #mScreens. Prueba: "2c" de `test-sugerencia`. La lista de
Open (2026-11-20, "combina A y C"): cada proveedor con su insignia de
iniciales y la tarjeta teñida en la esquina, los dos del color de
`vendorDotColor()` (en `--vc`; sin precio, el ámbar gana), y "Quick
order" (`#moRun`) fijo donde Done, en cristal verde. Y en Settings (2026-11-21, "como Done"): los
Save (`#msSave` de Sender, Emails, Zones y la ficha de Delivery) y en
People "+ Add person", "+ New role" y "Create …", fijos donde Done con
el cristal azul, cada uno tras su `.m-tx-hueco`. Ese mismo día, la
insignia pasó a ser el LOGO del proveedor donde lo hay ("el logo solo",
sin recuadro), en Open, Sent e Invoices: `src/vendor-logo.js`
(`BarStockVendorLogo.html(v)`), una sola regla para reconocerlo (la
factura dice "PLCB", la orden "LOOP"); sin logo, las iniciales. Los
archivos en `assets/vendors/` (LCB para LOOP, de Breakthru sólo la
flecha; el sello de Fine Wine & Good Spirits desde el 2026-11-21); si se cambia uno, se sube `V` en el módulo. En Sent, la fila del
buscador y los filtros también se queda, debajo de las pestañas: la
pinta la sección, así que se pasa con `tambien` (una función). **Lo que se pega tiene
que colgar directamente de la lista**: un sticky sólo dura lo que su
padre.

Dos cosas que muerden con listas de scroll propio: **el tirón de
recargar** del armazón miraba sólo la página y le robaba el gesto a la
lista (ya mira dónde cae el dedo), y **una página corta sube la barra
de pestañas** en la app instalada (no quitarle el alto mínimo a la
pantalla ni fijar el `body`).

**La barra de pestañas que se sube** (con franja negra debajo) ha
mordido tres veces: al fijar el `body`, al quitarle el alto mínimo a
Buscar, y el 2026-11-12 al **acortar** ese alto mínimo para que More y
Settings no rodaran (restando las zonas seguras: la página cabía
exacta). Las tres tienen la misma causa: en la app instalada del
iPhone, **el documento tiene que medir más que la pantalla**. Por eso
`.m-screen.on` lleva `min-height: calc(100dvh - 200px)` y una página
corta rueda unos 47 px: es el precio, no un error. No se ve en Chromium
(ahí las zonas seguras valen 0), así que **cualquier cambio en el alto
del documento, del `body` o de `.m-screen` se prueba en el teléfono
antes de darlo por bueno**. `test-banda-acoplada` congela el valor. Si
algún día se quita ese rodar sobrante, es haciendo que el documento no
ruede, no acortándolo.
**Y se quitó así** (Axel, 2026-12-14, en una llamada: More y varias
pantallas de Settings "tienen un pequeñito scroll"): `mobile-shell.js`
(`paginaQueCabe`) mide al poner el dedo si lo que hay en la pantalla
termina por encima de la píldora de pestañas y, si cabe, frena el
arrastre, como band-dock frena Buscar. El alto mínimo no se tocó. No
frena con el teclado abierto, con la página ya bajada, en un campo, en
algo que rueda por su cuenta ni en una pantalla con lista propia (ésa
es de band-dock). Prueba: `test-pantalla-cabe`, que también congela
People con sus pestañas People | Roles pegadas (`#btPeg`) y la lista
con su propio scroll (`#btScroll`), el patrón de Pour·IQ.
**Durante el scroll no se mide.** `band-dock.js` tiene dos funciones
y no se mezclan: `medir()` (lo caro: posiciones y tamaños, al pintar,
al cambiar de tamaño o de contenido y al poner el dedo) y `animar()`
(cada fotograma: sólo lee lo bajado y escribe lo que cambió, con
`est`). Medía y reescribía variables del documento en cada fotograma,
y eso era lo que restaba fluidez, no los fundidos. Lo que añadas al
header va en una de las dos; si lee una posición, es `medir()`.

**Una sección nueva lo usa, no lo copia.** La prueba es
`tools/test-banda-acoplada.js`.

---

## El escritorio nuevo (2026-11-25, por pasos)

Axel eligió la opción A1 sobre lámina: **una app que crece**, madre e
hija del teléfono. La barra de pestañas del teléfono es una barra
lateral con los mismos nombres; lo del header de siempre (locación,
ciclo, Import, Export, More, tema, Logout) va arriba en UNA fila. El
mapa de TODAS las funciones (las ~130 del escritorio y las 33 que sólo
tiene el teléfono) y a dónde va cada una está en la lámina "Desktop
map": **ninguna función del escritorio se pierde** (Axel: "te estás
cargando opciones de escritorio como el import y export"). Se rehace
**una sección a la vez**, cada una con su lámina; mientras tanto, cada
sección de hoy vive tal cual dentro del armazón.

- **Paso 1, el armazón (hecho):** `src/desk-shell.js` y
  `styles/desk-shell.css`. Los botones del header NO se mueven del DOM:
  sus líneas pasan a `display: contents` (toolbar-pills.css los estila
  por `.bs-header-line3 …`); sólo `#bsStatusRow` y `#buildBadge` se
  mueven al pie de la barra. La barra llama a `bsOpenSection` /
  `bsCloseSection`, no las envuelve, y lo encendido sigue a
  `.bs-active-section`. Count = clic en `#takeInventoryBtn` (su
  comprobación del ciclo). Admin copia la visibilidad de
  `#bsAdminNavTab`. Lo que aún no existía salía apagado y sin ser botón
  (Axel lo eligió frente a esconderlo), en un grupo "Soon" al final; con
  Counts (2026-11-27) ya no queda nada ahí. **La barra, reestructurada** (2026-11-26,
  lámina "Desktop sidebar · restructure", A: "history? ya no tenemos una
  sección con ese nombre"): Home, Running out (justo después: es lo
  primero que se mira), Inventory › Unmatched, Orders › To buy · Open ·
  Sent · Invoices (las vistas del header, cada una con la cuenta de su
  pestaña; To buy sólo con algo en la lista; `vista` en ITEMS y
  `BarStockDeskOrders.ver`), Transfers (con su número, `cuenta`),
  Reports, Soon; Settings y Admin chicos junto
  a Count. History se fue: `ALIAS` la manda a Sent (el teléfono y la
  portada aún la piden). **El botón del ciclo, de cristal** (Axel: "liquid
  glass para distinguirlo más"), teñido del color de su paso: el rojo
  sigue siendo el que borra. Con poco alto (≤ 960, el iPad horizontal
  mide 820) se compacta sin quitar nada: medía 885 y Settings quedaba
  cortado. Ahí Count mide lo que su icono y su nombre (`max-content`) y
  los círculos se achican al hueco que queda (hasta 42 px): con Locations
  eran tres y Count se salía de su píldora (Axel, 2026-12-12, foto). Con
  mucho alto, el chico que no cabe con su nombre baja de renglón.
  Entre 641 y 1100 px, sólo iconos. **Las reglas de
  ancho de las secciones miran la VENTANA**, no lo que queda junto a la
  barra: la de 980 de Inventory se repite con el ancho de la barra
  sumado; las demás (~18) se arreglan al rehacer cada sección. Prueba:
  `test-armazon-escritorio`.
- **Paso 2, el Home (hecho), H1 sobre lámina:** `src/desk-home.js` y
  `styles/desk-home.css`. Primera fila, las cuatro cifras (On the
  shelf, Sold, Spent this cycle, Live vs count); debajo, ancha, la
  tarjeta que la semana pone primera (la regla de `home-orden`) con el
  transfer por confirmar al lado; después las demás tarjetas y las
  ventas de Toast; al final los reportes de la portada de antes
  (Pour·IQ, Costs con su "Report last week", Variance, Unmatched).
  **Los datos son los del Home del teléfono**:
  `BarStockMobileHome.datos()` da las mismas tarjetas (`tarjetas()`) y
  las cifras ya decididas (`cifras()`, que pinta también el teléfono), y
  `alCambiar` avisa al escritorio donde se repinta el teléfono. Live vs
  count es `BarStockLiveDiag.semana` (la del correo del lunes). Los
  reportes de la portada se MUEVEN con su id (`#fgSub-…`, `#fgStats-…`):
  los sigue escribiendo `focus-stats.js`. Los tonos de las tarjetas son
  variables de `:root` (`--hero-*`, en `mobile-app.css`), las mismas en
  los dos. `BarStockMobile.ir()` sin el armazón del teléfono montado se
  lo pasa a `BarStockDeskShell.desdeMovil` (orders → Orders, inventory →
  Inventory). **Lo que aún no existe en el escritorio no se ofrece**:
  Running out sin "See them" ni "To buy" (y sin "Add to list" / "I have
  enough" por producto, que son de la sección Running out), el transfer
  sin "Choose yours" / "Change" (dice que se elige en el teléfono), sin
  el icono de Cycle detail. Al construir cada cosa, su botón vuelve.
  Prueba: `test-home-escritorio`.
- **Las columnas del Home miran el sitio del Home, no la ventana**
  (Axel, 2026-11-25, en el iPad horizontal: "puede tener el mismo layout
  que el escritorio, hay espacio"). `#dkHome` es un contenedor
  (`container: dkhome / inline-size`) y pasa a dos columnas con
  `@container dkhome (max-width: 960px)`, el mismo corte que antes daba
  la ventana de 1240 con la barra: el escritorio no cambia, y el iPad de
  1180 va a cuatro con la barra escondida (~1130 px) y a dos con ella
  (~900). Es lo que pide "las reglas de ancho miran la VENTANA" de arriba
  para cada sección que se rehaga.
- **LAS TARJETAS DEL HOME DEL ESCRITORIO: SITIO FIJO Y TAMAÑO FIJO**
  (Axel, 2026-11-25: "sabes que odio eso"; "lo que hay que diseñar es
  contenido que se adapte al tamaño actual de la tarjeta, no una tarjeta
  nueva con el contenido que quieres mostrar").
  - **El sitio lo decide Axel: Edit home** (2026-12-02, lámina "Edit
    home", B con Hide; antes, sitio fijo). Las cuatro cifras se quedan
    arriba; lo demás es UNA lista en `.dkh-libre`, una rejilla de cuatro
    columnas con `grid-auto-flow: row dense` (un hueco lo llena la
    siguiente que quepa): Running out (siempre dos columnas y cuatro
    botellas) y Toast miden dos (`.dkh-ancha`), las demás una, los
    reportes también son tarjetas. "Edit home" (`#dkEditHome`, en la barra
    de arriba junto a Import, sólo en el Home) pone el modo edición:
    discontinuas con asa y Hide, se arrastra la tarjeta entera (las demás
    se apartan, FLIP), lo escondido espera en la bandeja ("+ Variance") y
    vuelve a su sitio, Reset y Done (o Esc); editando, los botones de las
    tarjetas no hacen nada. Cada tarjeta lleva su clave en la raíz
    (`data-dkh`: ro, ciclo, tripleseat, ordenes, puestas, transfer, toast,
    rep-…). Se guarda **en este ordenador** (`localStorage`,
    `bs-dk-home-orden`, `{ orden, ocultas }`, con try/catch; Axel no
    eligió dónde y así no hay migración). Sin nada guardado, el orden de
    siempre (`DEFECTO`: Running out, el ciclo, TripleSeat, las órdenes,
    Toast, Transfers —el transfer por confirmar o la tarjeta Transfers,
    lámina "the gap next to Toast"—, los reportes); lo que no estaba al
    guardar entra tras la que la precede en ese orden. Un reporte
    escondido deja sus cifras en `.dkh-guarda` (son de focus-stats). La
    urgencia de `home-orden` sigue siendo SÓLO del teléfono. Prueba: 3d de
    `test-home-escritorio`.
  - **La misma rejilla que las cifras** (Axel, 2026-12-02: "no están bien
    alineadas"): con pistas propias (3fr/1fr, 2fr/1fr/1fr) cada borde
    quedaba ~7 px corrido. En el iPad (dos columnas) las anchas van
    `1 / -1`: un `span` en una rejilla más estrecha CREA columnas.
  - **Tamaño fijo**: una tarjeta nunca estira su fila ni cambia de
    alto al tocar algo (Toast en Bottles / $). Las que llenan su alto con
    su contenido (el ciclo, Orders placed, TripleSeat) llevan `.dkh-fija`
    (`contain: size`): miden lo que la tarjeta grande de su fila; sin una
    (sola o con reportes), `.dkh-sola` les da 330 px, y lo decide
    `marcarSolas` al pintar y al mover (en un orden libre no se sabe de
    antemano con quién caen). Su
    contenido se reparte en ese alto y se corta (un renglón por día con
    "…", tres órdenes con el pie contando todas). Antes de añadir algo a
    una tarjeta, medir que cabe en su alto de siempre.
- **El ciclo, día por día, en el Home del escritorio** (Axel,
  2026-11-25, lámina "Cycle and Orders cards", 1A: "tarjetas de count y
  orders necesitan diseño con contenido adaptado al nuevo tamaño"): la
  tarjeta del ciclo es tan alta como Running out y los tres renglones
  del teléfono dejaban un hueco. Ahora "Count Sunday" de título y, a lo
  ancho, un renglón por día desde que se abrió el ciclo hasta el domingo
  de contar, con lo que ya se sabe de ese día: lo contado, las entregas
  (por la fecha de su factura: `resumen().porDia` de mobile-invoices),
  las órdenes enviadas (`createdAt`, sin transfers), lo que llega
  (`arrivesAt`, sólo lo que no ha llegado), lo que falta pedir hoy y el
  conteo "from 4 PM". Un día sin nada no se rellena. La cuenta es
  `diasDelCiclo` de mobile-home (en la tarjeta, `semana`); el teléfono
  sigue con su pista. **Con el conteo atrasado** (Axel, 2026-12-07,
  lámina "Cycle card · count overdue", C: el domingo pasó sin cerrar el
  conteo y la tarjeta pintaba quince días en el alto de siete, con "Day 1
  of 7"), la tarjeta es otra: "Count overdue", "Was due Sun Dec 6" y "1d
  late", tres renglones (lo que se juntó desde el conteo, el domingo que
  pasó en rojo, hoy) y Count now en azul (el Restart de siempre, con sus
  dos preguntas, y luego el escáner) junto a Skip week. Atrasado es desde
  el día SIGUIENTE al primer domingo después del día en que se abrió el
  ciclo (`home-orden.atraso`); el domingo mismo es el día de contar. Los
  datos, `atrasoDe` de mobile-home; el teléfono no cambia. Pruebas: el
  grupo del atraso de `test-home-orden` y 7e2 de `test-home-escritorio`.
- **Orders placed en el escritorio** (lámina 2A, el mismo día): "Next:
  Southern Thu 4 PM" de título, los siete días desde hoy con el logo de
  lo que llega cada uno, y cada orden del ciclo (enviada en él o que
  llega en él; sin transfers) con su logo, botellas, dinero y estado: la
  hora si aún no llega, "Arrived Tue" si ya pasó su hora (la regla del
  LIVE). Al pie, "3 orders · $1,562". **"No invoice" no sale aquí**: lo
  decide Sent, y su carga escribe los enlaces automáticos factura ↔
  orden; el Home no la dispara. La cuenta es `ordenesDelCiclo` de
  mobile-home (en la tarjeta, `ordenes`); el teléfono no cambia.
- **Las ventas de Toast en el Home del escritorio** (Axel, 2026-11-25,
  lámina A: "no tienen el icono de Toast ni las opciones para ver
  botellas/dinero o la semana completa, semanas pasadas"; "el icono un
  poco más prominente"): es LA tarjeta del teléfono,
  `BarStockMobileHome.ventas(caja, repintar)` (el cuerpo de su
  `pintarVentas`, que el teléfono llama con `#mhVentas`), en `#dkVentas`,
  dos columnas de ancho. Lo elegido (Bottles / $, la semana, el día) es
  uno para los dos. Sus estilos, GENERADOS bajo `#dkVentas`; la caja va
  sin marco propio (la tarjeta trae el suyo) y la tarjeta lleva el vidrio
  de 16 px del Home; el logo de Toast a 30 px. Va oscura también en el
  claro, como las de color. **Compacta** (Axel, el mismo día: "creció
  demasiado"; `{ compacta: true }`): sin Most sold, y All products / Full
  report arriba junto a Bottles / $, y la leyenda de licor y vino en el
  renglón de la píldora, de alto fijo (`.m-ts-fila`): debajo de las barras
  sólo existía en $ y la tarjeta crecía al cambiar de vista; mide lo mismo
  en las dos (362 px, antes 524). La regla del
  margen de arriba lleva `#dkHome` delante: la generada (desk-ficha.css)
  carga después y le ganaba. All products / Full report (mobile-sales.js)
  salen en la ventana centrada de `#mSheet`: el generador acota a
  `body.dk #mSheet` todo lo de dentro de la hoja (teclado, lista, su
  buscador), para que no toque nada más del escritorio.
- **La pantalla Sales** (Axel, 2026-11-25, lámina A: "el Full Report
  que veo es el del teléfono […] no tiene una pantalla dedicada de
  escritorio"): `src/desk-sales.js` y `styles/desk-sales.css`, la sección
  Sales de la barra (ya sin "Soon"). La abren también "Full report" /
  "All products" de la tarjeta: `BarStockMobileSales.abrir` se la pasa a
  `BarStockDeskSales.abrir` donde no está el armazón del teléfono
  (`body.m-shell`), en la misma semana, día y vista. Arriba la semana con
  ‹ ›, cinco cifras y los siete días más la semana; debajo **dos tablas
  con un cambio** (Axel lo eligió al saber que no cabían en una): el
  DINERO va por lo que vende Toast ("Espresso Martini") y las BOTELLAS
  por el producto del inventario ("Kahlua"), que salen de recetas y
  pours. Las dos ordenables por cualquier columna y con filtro por
  nombre; el dinero, además, por licor o vino. Un producto del
  inventario abre su ficha (`BarStockDeskSearch.buscar` + `elegir`); un
  artículo de Toast, no. Las cuentas son de la hoja del teléfono,
  exportadas: `comparar` (vs usual, "So far…", "Closed"), `vsUsual` (un
  producto contra su mediana) y `pies` (lo que el dinero deja fuera, las
  líneas sin precio). Ojo: una clase suelta para un color (`.bot`) pintó
  la tabla entera; los colores van sólo en barras y puntos. Prueba:
  `test-sales-escritorio`.
- **EL ESTÁNDAR DE LAS SECCIONES DEL ESCRITORIO** (Axel, 2026-11-25,
  lámina "Section screens", opción A: "márcalo como el estándar de aquí
  en adelante para las pantallas de secciones y subsecciones"). Sólo el
  Home es un tablero de tarjetas. Al entrar a una sección (Sales, Running
  out, Inventory, Orders, History…) **la sección ES la pantalla**: no una
  caja con una tabla dentro.
  - Una sola lámina de vidrio de borde a borde bajo la barra de arriba
    (sin margen ni radio, hasta abajo): sobre la foto nítida del
    escritorio el texto suelto no se leería.
  - Arriba, la cabeza de la página: el título grande y lo que resume la
    sección (cifras, días…), sin cajas alrededor de cada cosa.
  - Cada elemento de la lista es su propia fila (Tinta, una por
    producto, como las listas del teléfono), no celdas de una tabla
    enmarcada. Rueda la PÁGINA, no una caja.
  - Al bajar, la cabeza se va y **los controles (cambios, filtro,
    semana…) y los títulos de las columnas se quedan pegados bajo la
    barra de arriba** (sticky a `--dk-alto`), con el mismo vidrio.
  - Cada sección se rehace una a la vez, con su lámina para lo que
    enseña; ésta es la forma de todas.
  - Se pone con la clase `dk-pantalla` en la `.section-card`
    (desk-shell.css: sin caja, pegada a la barra, y su vidrio en una capa
    FIJA detrás; desenfocando la sección misma, al bajar por una lista
    larga se veía la foto nítida). **Esa capa es UNA y permanente**
    (`#dkVidrio`, primera de `.wrap`, opacidad 1 con `body.dk-vidrio`, que
    pone `desk-shell.marcar` en la misma vuelta del cambio): era un
    `::before` de cada sección, nacía con ella, y en el iPad una capa con
    desenfoque recién creada sale un instante sin él (Axel, 2026-11-26: "el
    panel aparece sin blur por un instante al cambiar entre secciones"). Ya la llevan Sales y Running
    out.
- **Running out en el Home del escritorio** (Axel, 2026-11-25, lámina A:
  "más similar al del teléfono, siluetas, pero al tener espacio podemos
  seguir incluyendo el estimado en número"): las botellas del teléfono
  en fila, hasta seis, cada una con su número y su par (≈1.6/2), el día
  y cuánto pedir, y el nombre en dos renglones. La silueta es UNA:
  `BarStockHomeCartas.silueta(forma, lleno, id)`, la que usan también
  las botellas del carrusel del teléfono (`formaDe`, llena contra su
  par). El líquido, ámbar; rojo con menos de un tercio del par; vacía,
  el borde en rojo. "See all N ›" abre la sección Running out.
- **La sección Running out** (Axel, 2026-11-25, lámina A: "falta
  pantalla para ver todos los items running out y las respectivas
  acciones"): en la barra lateral, ya sin "Soon". **Es la pantalla del
  teléfono**, `BarStockRunningOutReview.abrir(host, { escritorio: true
  })`, dentro de `#runningOutSection`, que crea `src/desk-running-out.js`
  ANTES de que arranque desk-shell (el armazón vigila las secciones que
  encuentra al montar) y que monta la pantalla al abrirse la sección y la
  suelta al salir. En modo escritorio: sin la banda ni las pestañas del
  teléfono, cada fila con su silueta (`home-cartas.silueta`) y su par
  junto al número, y al arrastrar rueda la página. Las mismas acciones:
  Add N to list, I have enough (el teclado de check-shelf, en ventana),
  Undo / Change y Edit order con el ratón (la misma lista de fijados).
  Sus estilos son los del teléfono GENERADOS por compartir-ficha.js bajo
  `#dkRo` (sin el contenedor fijo `.m-ro`); la fila ancha (silueta ·
  nombre · número · cinco días · el por qué y sus botones, con la
  cabecera del teléfono en `display: contents`) en
  `styles/desk-running-out.css`, que se apila con `@container dkro
  (max-width: 900px)`. Con el estándar de las secciones desde el mismo
  día (`dk-pantalla`): el título grande en la cabeza, y el resumen, Edit
  order y los títulos de las columnas en `.m-ro-pega`, pegados bajo la
  barra al bajar (sólo en el escritorio). Prueba:
  `test-running-out-escritorio`.
- **Spent this cycle en el escritorio** (Axel, 2026-11-25, lámina A:
  "como el teléfono"): UN botón, Sync, o Review en ámbar con algo que
  arreglar, o "MarginEdge" sin conectar (→ Settings › `integrations`).
  Sincronizando, la barra de avance, "3 of 12 invoices…" y el botón
  girando y apagado; si falla, la cifra en ámbar (`--hero-amber`) con
  "Sync failed · lo que dijo" y Retry. El Sync es el del teléfono
  (`BarStockMobileHome.sincronizarGasto`): el avance y el error viven
  como DATO en mobile-home (`_avanceSync`, `_errorSync`, `estadoGasto()`)
  y llegan por `alSync`, que repinta SÓLO esa cifra y la ventana. Review
  abre una ventana (`#dkGasto`) con los renglones de la hoja del
  teléfono, que salen de UNA función (`filasGasto`, la usan las dos):
  "Fix ›" → Settings › Match products (`meMatch`), y Sync now. **"Review
  prices" NO manda a Settings** (Axel: "me lleva a settings"; el
  teléfono nunca lo hizo: "mandar a alguien allí es perderlo"): la lista
  sale en la misma ventana, cada producto con su precio de antes, el de
  su última factura y el %, y "Update N prices" con su avance; con
  `calcularPrecios`/`aplicarPrecios` de marginedge-purchases (los de la
  campana), y después relee el catálogo y vuelve a contar
  (`releerPrecios`). Sin precios cambiados, "What came in" sí lleva a
  Settings (`mePurchases`).

- **Todo lleva vidrio, en los dos modos** (Axel, 2026-11-25, con un
  fondo dibujado y nítido detrás: "TODO necesita blur, tanto light como
  dark, como la app anterior"). La barra lateral y el header, el mismo
  vidrio (16–18 px); las cifras y tarjetas del Home, 16 px. En el
  teléfono Tinta va sin desenfoque porque su foto ya llega desenfocada;
  en el escritorio el fondo llega tal cual. En el claro, lo de Tinta
  (cifras, ventas, reportes) pasa al vidrio claro de app.css con texto
  oscuro; las tarjetas de color siguen oscuras con su texto blanco. El
  logo de la barra a 28 px, con "Bar" y PRO de su color en cada modo y
  "Stock" en un degradado más hondo en el claro (el de la marca no se
  lee sobre blanco). Nada se apaga con opacidad: un renglón "Soon" va
  en gris legible.
- **La barra de arriba y el ciclo** (Axel, 2026-11-25, sobre el Home
  ya hecho): el saludo a la izquierda (`#dkSaludo`, el de
  `BarStockMobileHome.saludo`; sin nombre, la fecha entera), la locación
  en el CENTRO de la barra (absoluta al 50 % del header), y a la derecha
  Import, Export, More, el tema y Logout. El saludo ya no va en el Home.
  El botón del ciclo (`#cycleBtn`, con todos sus estados) vive en la
  barra lateral, bajo el logo y antes de las secciones: se MUEVE el
  mismo elemento, que `weekly-cycle.js` encuentra por id y cuyo clic se
  puso al arrancar. En la barra de iconos, sólo su número o su icono.
- **La barra de estado del iPad** (2026-11-25): la app instalada usa
  `black-translucent` con `viewport-fit=cover`, así que la página
  empieza DETRÁS de la hora y la batería. La barra lateral y el header
  suman `env(safe-area-inset-top)` a su padding (y la lateral, abajo y a
  la izquierda las suyas); sin eso, el logo, el ciclo, el saludo, la
  locación y Import/Export/More quedaban debajo, sin poder tocarse. En
  Chromium vale 0: se mira sirviendo la hoja con 24 px en su lugar.
  **Y las capas fijas se pasan de largo por abajo** (Axel, 2026-12-02:
  una barra blanca al final, sólo en Jockey y Harvest): en la app
  instalada lo fijo acaba antes del borde y, con una página corta, asoma
  el fondo plano. La foto, el velo, `#dkMarco` y `#dkVidrio` van con
  `bottom: -140px` dentro de `@media (display-mode: standalone)` (como el
  teléfono; en el navegador no cambia el encuadre de la foto). Prueba: el
  último grupo de `test-armazon-escritorio`.
  **Y sin el brillo** (Axel, el mismo día, en el iPad: "que no se vea
  como un brillo ahí encima"): el desenfoque no tiene nada que mezclar
  por encima del borde de la pantalla y la franja de la hora salía
  lavada. El header y la barra lateral llevan un degradado: el mismo
  tono, denso (90 %), en la zona segura, que se funde con el vidrio en
  64 px. El claro del header necesita `!important`: es una `.card` y
  app.css le pone `rgba(255,255,255,.21) !important`.
  **El velo es de iOS y no se quita** (Axel, el mismo día): con
  black-translucent, iOS pinta su propio velo detrás de la hora y la
  batería, de cerca del DOBLE de la zona segura (24 pt de zona, ~55 de
  velo en sus capturas). La alternativa (`default`) es una barra sólida
  aparte, y la etiqueta es la misma del teléfono. Así que el contenido de
  las dos barras empieza debajo del velo (`--dk-velo`, dos zonas
  seguras) y su vidrio se espesa en él y se funde en 48 px: "que velo y
  header se mezclen dando ilusión de ser lo mismo". La locación se
  centra en la fila del saludo (`50% + una zona`).
- **UN vidrio para la barra y el header** (Axel, 2026-11-25: "esa parte
  no debe tener una línea, el blur debe integrar ambos blur como uno
  mismo"). Eran dos `backdrop-filter` y en la esquina se veía la costura.
  Ahora es `#dkMarco`, una capa fija en L (`clip-path` hasta `--dk-alto`,
  el alto del header que mide desk-shell con un ResizeObserver, y
  `--dk-x`, el ancho de la barra o 0 escondida) con el degradado de la
  hora y el desenfoque; la barra y el header van TRANSPARENTES encima,
  sin sombra, y la línea de la barra empieza bajo el header. **Cuelga de
  `.wrap`**, con z-index 39: `.wrap` lleva z-index 1 y colgado del body
  tapaba todo el header. Unmatched e History llevan su icono y el tamaño
  de las demás ("todo con su icono, tamaños de texto"), sólo un poco
  metidas.
- **Dónde estás y cómo volver** (Axel, 2026-11-25, lámina C: "desde esta
  misma pantalla debería haber una opción para regresar al home sin
  entrar al menú lateral"): dentro de una sección, el saludo deja su
  sitio a la ruta `#dkMiga`, "Home › Running out", con Home como enlace
  (`ir('home')`); en el Home, el saludo. La pinta `desk-shell.pintarMiga`
  en cada `marcar()` y marca el body con `dk-en-seccion`. Esc hace lo
  mismo, salvo escribiendo en un campo o con algo abierto encima (la hoja
  del teclado, un modal, el buscador, la ventana de Spent). El buscador
  mide también la ruta y, sin sitio (1180 con la barra), el nombre de la
  sección cede con "…"; "Home ›" queda entero.
- **El header va FIJO** (Axel, 2026-11-25, en el iPad: al tirar hacia
  abajo "el contenido del header se viene hacia abajo, mientras la barra
  permanece en su sitio"). Era sticky, y en el rebote de iOS lo sticky
  baja con la página y lo fijo (la barra lateral, `#dkMarco`) se queda.
  Ahora `position: fixed` desde `--dk-x` (sigue a la barra al
  esconderla), y `.wrap` deja su hueco: `padding-top: calc(var(--dk-alto)
  + 18px)`. No se ve en Chromium (no rebota): se mira en el iPad.
- **Sin el renglón de estado de antes**: `#statusBar` ("Orders loaded",
  "Could not load No Match from cloud.") salía suelto encima de las
  secciones. Se esconde en el escritorio (sigue en el DOM); lo mismo ya
  sale como aviso, porque toast.js envuelve `setStatus`.
- **Esconder la barra lateral** (Axel, 2026-11-25, opción A frente a
  dejar los iconos): el botón `#dkMenu`, antes del saludo, la esconde
  DEL TODO (sale por la izquierda) y la página ocupa el ancho; el mismo
  botón la vuelve a sacar. Escondida, el ciclo y Count no se ven hasta
  abrirla: así lo eligió. Se recuerda por dispositivo
  (`localStorage`, `bs-dk-lado-oculto`, con try/catch: sin almacenamiento
  funciona y sólo se olvida al recargar). Sin animación con reducir
  movimiento.
- **Do we have en el escritorio** (Axel, 2026-11-25, lámina A): un
  campo en la barra de arriba, justo tras el saludo, en TODAS las
  pantallas (`src/desk-search.js`, `#dkBusca`). Con 2 letras se abre un
  panel grande debajo (`#dkBuscar`): las tarjetas a la izquierda y la
  ficha del producto elegido a la derecha; Enter abre la primera. Esc,
  tocar fuera o abrir una sección lo cierran; "/" (no escribiendo en otro
  campo) y ⌘K / Ctrl+K llevan al campo. **Todo es del teléfono**:
  `BarStockMobileSearch.buscar`, `tarjetaResultado`,
  `engancharResultados` (✎ Check the shelf y "Tell the team it's low",
  con su teclado como ventana centrada) y `llenarFicha`, que el teléfono
  usa también. **Sus estilos se GENERAN** de los de mobile-app.css:
  `node tools/compartir-ficha.js` escribe `styles/desk-ficha.css`
  (colgado de `#dkBuscar`; el teclado, de `body.dk #mSheet`); no se
  edita a mano, y la prueba falla si no está al día: tocar la tarjeta o
  la ficha del teléfono pide regenerarlo. El panel va oscuro también en
  el claro: las filas de la ficha son transparentes con texto blanco y
  sobre el vidrio claro no se leían. La locación va centrada con
  `absolute` y el flex no la esquiva: el ancho del campo se MIDE contra
  ella (`ajustarAncho`, al montar y con un ResizeObserver, nunca al
  escribir), y sin sitio la fecha del saludo se va (`dkb-apretado`).
  **En el iPad vertical** (Axel, 2026-12-02, lámina A: "el header se
  encima"): si la locación centrada choca con los botones de la derecha
  (o el campo no llega a su mínimo), `ajustarAncho` pone `dk-estrecho`:
  sin saludo (la ruta de una sección se queda), la locación sale del
  centro y va justo tras Do we have con su nombre entero, y Logout sólo
  con su icono. Se mide siempre en la forma ancha; Edit home y Logout
  cambian de ancho después de la primera medida (la fuente de iconos),
  así que se vigilan todos los botones de la derecha y `fonts.ready`.
  La caja de la locación va `relative`, NUNCA `static`: el cambio de
  locación es un `<select>` invisible con `inset: 0`, y con `static` se
  medía contra el header y lo tapaba entero (tocar el botón de la barra
  lateral abría las locaciones).
  Sin pista de teclado en el campo (Axel: "¿qué es ese / en la barra?";
  el atajo sigue). La ventana va CENTRADA junto a la barra lateral
  (`left`/`right` con `max-width` y `margin-inline: auto`). **Detrás no
  rueda nada** (Axel, en el iPad): un `wheel`/`touchmove` en el panel se
  para salvo que la lista o la ficha tengan recorrido en ese sentido
  (`noRodarDetras`); `overscroll-behavior` no basta con una lista corta,
  y no se fija el `<html>` (la barra de pestañas del teléfono).
  Prueba: `test-buscador-escritorio`.
- **Inventory en el escritorio** (Axel, 2026-11-25, láminas "Inventory
  toolbar" C y "Product panel" A): `src/desk-inventory.js` y
  `styles/desk-inventory.css`, con el estándar de las secciones
  (`dk-pantalla`). Lo de antes (`.section-header-row` y
  `#inventorySectionBody`) se escondió hasta el 2026-12-05 y ese día se
  quitó (abajo, "Quitar la estructura vieja de Inventory"):
  `#inventorySection` va vacía y desk-inventory monta dentro. Desde el 2026-11-26 los controles van en
  el header de sitios fijos (abajo): All / Needs fixing / Running out
  al centro, con sus cuentas acotadas por el filtro y el proveedor;
  filtro, proveedor y orden; Count y Add item; en ⋯, categorías y
  botellas automáticas. En la página, las CUATRO cifras de antes (Axel,
  el mismo día, en el iPad: "me gusta más partido en 4", también en una
  fila con la barra lateral): **Money on the shelf**, el MISMO número
  del Home (`BarStockMobileHome.estante`: antes decía lo contado con el
  mismo nombre), con su reparto por categoría sacado fila por fila de la
  misma cuenta (contado + llegó − vendido) para que sume el total;
  Items, Needs fixing y Running out, sobre todo el inventario (las
  vistas del header cuentan lo filtrado); el conteo en curso
  (`#countResumeHost`, movido); y los
  títulos de las columnas, pegados bajo el header, que también
  ordenan. **Las reglas de las filas son
  las del teléfono**: `BarStockMobileInventory.filtrar` y `faltas`. El
  panel A a la derecha (cajón por encima con menos de 1000 px de
  sección): Rename (`BarStockItemEdit.renombrar`), proveedor, categoría,
  botella, par con −/+, precio, Order override (`updateFinalOrder`),
  luego la ficha de Do we have (`llenarFicha`, estilos generados bajo
  `#dkiPanel`) y Pour·IQ history, Received, Zero par, Delete (dos
  clics, `BarStockItemEdit.borrar`) y Save (`bsSaveItemFields`).
  **El panel, reorganizado** (2026-11-26, lámina "Product panel ·
  reorganized", B): la tarjeta de la botella primero (la de la ficha:
  `#dkiFicha` en `display: contents` y el orden con `order`, sin tocar la
  ficha del teléfono), con la ✕ dentro; tres cifras (Uses / week, Unit
  price, Runs out); Add to order (el `#msAdd` de la ficha) y Received, y
  en ⋯ Pour·IQ history y Zero par; debajo **Overview | Edit**: Overview
  es lo de mirar de la ficha (zonas, transfers, Toast, Pour·IQ), Edit los
  campos con Delete y Save fijos al pie. Cada producto abre en Overview;
  cambiar de pestaña no repinta; con algo sin guardar, Edit lleva un
  punto. Lo que repetía (el nombre en una cabecera, el segundo Received,
  Uses / Par / Unit price de la ficha) se fue. De `.m-rows` se esconden SÓLO esos
  renglones: esconder la caja entera se llevó de qué factura vino el
  precio (`#msPrecio`) y "Lasts about · needs N weeks", que no están en
  otro sitio; van primero en Overview.
  **A toda la altura, sin scroll dentro** (2026-11-26, lámina "Product
  panel · full height", A): una columna FIJA desde el header hasta abajo
  (`--dki-pw`, 410), y la lista y las cifras se apartan (`margin-right`
  de `#dkiMain`); por debajo de 1000 px de ventana va encima de la lista.
  **El contenedor de ancho es `#dkiMain`, no `#dkInv`**: un contenedor
  hace de caja a lo fijo de dentro, y el cajón del iPad rodaba con la
  página. Si no cabe, primero Toast deja sus barras (`.apretado`,
  `apretar()`); el scroll es sólo el último recurso. Al apretar se guarda
  el alto COMPLETO que no cupo (`_altoLleno`) y sólo se suelta si ese alto
  cabe: soltando contra el alto de antes de las ventas, iba y venía sin
  parar (20 veces en 1,5 s; en el iPad la gráfica "se glitchea"). Overview: cada bloque
  la MISMA tarjeta con su título (Price, Where it is, Transfers, Sold in
  Toast, Pour·IQ), y los huecos vacíos de la ficha no suman aire. Con el
  panel abierto, las columnas escondidas van en `display: none` (con 0 de
  ancho seguían sumando su separación) y, con poco ancho, también Par.
  Al elegir un producto tardaba 2 s con 220: cada fila recalculaba su
  silueta; `home-cartas.silueta` ya recuerda contorno y nivel por forma.
  **Con un producto abierto, las cuatro cifras se esconden** (Axel, en el
  iPad: apretadas junto al panel salían a medias bajo el header) y la
  sección pierde su aire de arriba; abrir o cerrar el panel compensa el
  scroll para que la fila tocada no salte (`elegir`). Las botellas de la
  lista a 56 px y su líquido del color de su nivel, el MISMO que su
  número (`--liq`, el tono de product-hero): iban todas en amarillo. **"Pour·IQ says the par should
  be…" va en Edit**, justo debajo de Par y Price, en un renglón (Axel,
  2026-11-26: es cambiar el par, no algo que mirar): se MUEVE el bloque
  de la ficha con su Apply ya enganchado; sin permiso de editar no hay
  Edit y se queda en Overview. En Edit no van las tres cifras: sin eso
  no cabía a 820 de alto. Los botones, del cristal
  del header: la MISMA regla de desk-header.css (`.dki-cr`, `.dki-tabs`).
  **Quitado por Axel**: el On Hand a mano (también al crear: empieza en
  0), Scan Price Invoice (los precios vienen de MarginEdge) y el modo
  focus. **El tiempo real no se toca**: inventory-realtime sigue
  reemplazando `state.master`, llamando a `render()` y avisando
  `inventoryUpdated`; el Inventory nuevo escucha ese aviso (y
  `ordersUpdated`, `parAdjustmentsUpdated` y el LIVE), recuerda el
  producto abierto por su NOMBRE (la recarga cambia los objetos) y,
  con algo a medio editar, repinta la lista pero no el panel. **Las
  filas, la mitad más grandes** (2026-11-26, lámina "Inventory rows", B:
  "que todo respire", no sólo la fila): nombre 19, On hand 26, botella 38;
  columnas Product · Vendor · Price · Avg/wk · Par · To order · On hand
  (Price donde estaba On hand, On hand al final). Con el panel abierto se
  van Vendor, Avg/wk y To order. Prueba:
  `test-inventario-escritorio`.
  **El panel, como la pantalla del teléfono** (Axel, 2026-12-09, lámina
  "Product · desktop", D1): arriba la botella GRANDE de product-hero
  (`grande`, con el lápiz de Check the shelf y "✎ Rename" junto al
  código, que abre nombre y código con su aviso, la R2 del teléfono), en
  `.dki-hero`; la tarjeta de la ficha se esconde y las tres cifras se
  fueron (Uses / week y Unit price vuelven a la ficha; de `.m-rows` sólo
  se esconde el Par). Edit, los recuadros del teléfono (Par con − a la
  izquierda y + a la derecha, Vendor, Unit price, Category, Bottle, Order
  override) y Pour·IQ bajo el Par. Las reglas de la pantalla del teléfono
  (`.m-ed …`) se GENERAN bajo `#dkiPanel` (compartir-ficha.js, grupo
  `ED`); el teléfono y el escritorio comparten las clases `.m-ed-hero` y
  `.m-ed-rencaja`. **El panel RUEDA** (con la botella no cabe a 820 de
  alto): `apretar()` y `.apretado` se quitaron; la botella va a 180 px y
  la franja bajo el pie de cristal se tapa con el tono del panel
  (`.dki-pie::after`), o lo que pasaba por debajo asomaba cortado.
- **Orders en el escritorio** (Axel, 2026-11-26, lámina "Orders ·
  desktop", A): `src/desk-orders.js` y `styles/desk-orders.css`, dentro de
  `#vendorSection` (lo de antes se ESCONDE: Export, Quick order y Order
  analysis le hacen clic a sus botones; Export y Order analysis ponen
  antes la pestaña del proveedor elegido con `setVendorTab`, porque
  trabajan sobre ella). Los proveedores en una columna a la izquierda
  (pegada al bajar): su llegada (`BarStockSugerencia.llegada`, del
  horario de Settings › Delivery), sus líneas, su total y lo suyo que no
  llega a su entrega; la orden del elegido a la derecha y, abajo, pegado,
  el total y "Review and send". **La orden es Open del TELÉFONO**
  (`BarStockMobileOrders.abrirEscritorio(host, { sec, vendor, alCambiar
  })`): sin su marco (banda, pestañas, lista pegada), con su cabecera
  propia (sin la banda, `enBanda` contesta que no), sus líneas, la
  revisión y el envío. Lo que coloca y manda una orden vive en un solo
  sitio. La lista de proveedores también es una (`listaResumen`, la usan
  el resumen del teléfono y la columna). Sus estilos, GENERADOS bajo
  `#dkoDet` (compartir-ficha.js); la fila ancha (nombre · sugerencia ·
  cantidad · ✕) y el pie, en desk-orders.css. El header de sitios fijos:
  vistas Open · Sent (Sent lleva a History, hoy lo enviado), la lupa
  (esconde líneas, sin repintar), Export azul (CSV, XLSX, JPG, LOOP) y
  Quick order verde; en ⋯, Order analysis. Sent, Invoices y To buy
  ya están (abajo). Con un proveedor abierto el título del header es "Orders ›
  SOUTHERN" (`titulo` puede ser una función) y la cabecera de dentro
  (nombre y total) se va: el total, sólo en el pie; "No price" va en la
  columna del precio, no junto al nombre (Axel, 2026-11-26, en la Mac).
  La sugerencia ocupa sólo lo que lleva (`max-content`, hasta 280): una
  columna fija cortaba los nombres. **El tiempo real**: escucha los
  mismos avisos que el teléfono (`inventoryUpdated`, `ordersUpdated`,
  `parAdjustmentsUpdated`) y llama a `refresh()`; sin eso, lo cambiado en
  el teléfono no se veía aquí hasta recargar (lo del escritorio sí, porque
  `updateFinalOrder` llama a `refresh()`). **Review and send** (lámina A
  invertida, 2026-11-26): la orden a la izquierda, a lo ancho; el total y
  el envío a la derecha, quietos (sticky); "Orders › LOOP › Review" en el
  header, sin "Back to the lines" (Axel, el mismo día: dejaba mucho aire
  encima de la lista): **"Orders" y el proveedor del título son enlaces de
  vuelta a las líneas**, como el ‹ lleva al Home. El título de una sección
  puede ser una lista de piezas, `{ t, miga }` las que son enlace
  (`data-dkc="miga"`, a su `alClic`). El total y el envío van JUNTOS en una
  columna pegada (`.dko-rev-der`, que desk-orders arma moviendo las piezas
  del teléfono en cada pintado): en filas separadas de la rejilla, la lista
  larga las estiraba y quedaba un hueco entre los dos; al bajar sólo rueda
  la lista. Son las piezas de `pintarRevision` del
  teléfono en una rejilla (su cabecera en `display: contents`, con
  `align-content: start`: el panel mide la pantalla y la rejilla repartía
  lo que sobraba). **LOOP en el escritorio sale por CSV, no por correo**
  (Axel: "al enviar en la versión de escritorio se descarga el csv"):
  "Place & download CSV" guarda la orden y llama a
  `exportLoopCsvFromRows`, sin direcciones ni nota, como el escritorio de
  antes (place-order.js); en el teléfono LOOP sigue igual. Ojo con la
  especificidad: la regla de una columna lleva `body.dk` delante, o la de
  dos columnas ganaba y la revisión cabía en 320 px.
  Prueba: `test-orders-escritorio`.
- **Orders › Sent en el escritorio** (Axel, 2026-11-26, lámina "Sent ·
  desktop", A, con el gasto en la columna, opción 1 de "the top, lighter":
  "la parte superior se siente muy saturada"): `src/desk-sent.js`, la vista
  Sent de Orders (Open · Sent en el header). **Sent de la barra lateral
  (antes History) abre esta vista** (`desk-shell.ir` →
  `BarStockDeskOrders.ver`) y se marca; la sección History de antes se quitó (2026-12-05: su HTML,
  su sitio en la portada y sus botones; Export / Import / Reset del
  historial son funciones de data-tools que llama desk-sent). La forma de Open: a la izquierda Spent this cycle (la cuenta de
  History de antes, `BarStockSpend.compute`, con una barra por categoría y
  lo de antes al pasar el ratón) y las órdenes (este ciclo, "This cycle · N
  orders": el dinero ya está arriba y es otra cuenta; los meses plegados);
  a la derecha la elegida, la primera sola. **Es Sent del TELÉFONO**:
  `BarStockMobileHistory.abrirEscritorio({ lista, detalle, extras,
  alCambiar, elegir })` pinta la lista y la orden a la vez, sin su buscador
  (la lupa, Show: All · Short · Waiting y el proveedor van en el header,
  `verEscritorio`), con la cabecera de la orden (`.m-hdk-cab`), las tres
  cifras y cada línea pedida → recibida con su dinero. Los botones: Resend
  y Reopen del teléfono, de cristal, y **el JPG a la vista** (Axel: "hay un
  export de jpg en las órdenes, no vaya a ser que lo elimines"; el
  Re-export de antes, `reExportHistoryOrder`: CSV en LOOP) y ⋯ con Compare
  to previous, Select to compare (y su barra Compare / Clear) y Delete (que
  ahora pregunta). Export del header: la orden elegida y todas (JSON); en
  ⋯, Import y Reset orders. **"Edit date" no pasó**: sólo cambiaba la copia
  del navegador (`saveHistoryDateEdit` no escribe en la nube) y la
  siguiente carga lo deshacía. Sus estilos del teléfono, GENERADOS bajo
  `#dkOrd[data-vista="sent"]`. Hasta el 2026-12-05 el `@media (max-width:
  640px)` de mobile-app.css se cerraba antes de "Historial de órdenes" (la
  llave tras `.m-qk-vacio`) y ~620 reglas del teléfono valían también en el
  escritorio; la llave se movió al final de ese tramo (Axel, lámina "three
  visible errors", 3A). El generador sigue leyendo ese tramo aparte, sólo
  para Sent, Invoices y la hoja (`tramoSent`), y lo generado no cambió ni un
  byte. Fuera del @media sólo queda lo que vale en los dos a propósito (las
  variables de `:root`, el tamaño de letra y la píldora `.m-trip-ty` de
  TripleSeat): `test-buscador-escritorio` lo exige. **Ajustado el mismo día sobre el iPad** (Axel, en
  una captura): cada columna rueda POR SU CUENTA y la página no (la vista
  mide la pantalla bajo el header; `.wrap` pierde sus 20 px de abajo, que
  con el alto mínimo de `dk-pantalla` hacían rodar la página); los botones
  van abajo en un pie fijo (`.dks-pie`, como el de Open: desk-sent los
  MUEVE ahí en cada pintado, Resend a lo ancho); las tres cifras se pegan
  arriba al rodar la orden, opacas; los meses son un rótulo, no un botón
  flotando (app.css le ponía fondo y borde), con su aire arriba; y la
  tercera cifra son las BOTELLAS pedidas con "products" (contaba códigos;
  también en el teléfono, es la misma tira), y la tarjeta de cada orden de
  la lista igual ("27 products"; Axel: "items también debe ser
  reemplazado por products en el móvil"), las dos con `botellasDe`. El
  aviso de lo corto dice "N products came up short" (ése sí cuenta
  líneas: cuántos productos llegaron cortos). **Resend abre "Review and
  send"** (Axel: "un panel similar a review and send, o el mismo, para
  poder enviar a cualquier destinatario"): la MISMA revisión de Open
  (`BarStockMobileOrders.reenviarEscritorio`) con la orden ya guardada en
  `_colocada`, así que `colocar()` se salta el guardado y sólo hace el PDF
  y el correo, a los destinatarios que se pongan (el guardado del
  proveedor, de entrada). Sin "Remember these" ni "Saving the order"; las
  cantidades son las pedidas (`_enviada` → `finalOrder`, no
  `getEffectiveOrder`). En el título, "Sent › SOUTHERN › Resend"; "Sent" y
  Done vuelven a esa orden (`desk-orders.reenviar` / `terminarReenvio`). En
  el teléfono Resend sigue mandando al guardado, salvo en una orden de
  LOOP (`exportType` `loop_csv`): ahí, en su sitio, "Download CSV"
  (`reExportHistoryOrder`, el JPG/CSV del escritorio), porque LOOP no
  recibe correo (Axel, 2026-12-05, lámina "three visible errors", 1B).
  Prueba: "Sent en el teléfono" de `test-detalle-banda`. Los menús del header se
  abren hacia ARRIBA si abajo no caben (el ⋯ del pie se salía de la
  pantalla), y el pie va más abajo (la vista sin aire debajo).
- **Orders › Q-O, Quick order en el escritorio** (Axel, 2026-11-26,
  lámina "Quick order · desktop", A, en dos pasos: "selecciono el vendor y
  trabajo en una quick order para él"; "Q-O" para que quepa en el header):
  `src/desk-quick.js`, la vista `quick` de Orders, que abre el Quick order
  verde del header (sin desk-quick, el diálogo de antes, que sigue en el
  DOM). Paso 1, una tarjeta por proveedor (sin UNKNOWN) con sus productos y
  su entrega; paso 2, "Orders › Q-O › SOUTHERN": a la izquierda sus
  productos A LA VISTA (lo que Axel pidió conservar del diálogo: elegido el
  proveedor, la lista sólo de los suyos), con la búsqueda encima, + que
  añade y suma, Enter que añade el primero; a la derecha fecha, hora, nota y
  las líneas (−/+, precio, total); abajo, fijos como en Sent, el total,
  "Count in Live now?" (Yes, it's here / Next delivery, en el carril de
  cristal de las vistas; sin contestar no se revisa, como la hoja del
  teléfono) y Review and send. **El borrador es el de Quick order del
  TELÉFONO** (`BarStockMobileQuick.escritorio`; la forma de línea, en
  `linea()`, una sola para agregar, precargar y el escritorio), y enviarlo
  es la revisión de Open (`mobile-orders.revisarBorradorEscritorio`): correo
  a quien sea o, en LOOP, el CSV; guarda `colocar()` con `quickOrder`, la
  llegada elegida y la HORA del borrador (`_extra.createdAt`: un store run
  apuntado después). Colocada, el borrador queda vacío y Done va a Sent.
  Resend y Q-O entran a esa revisión por UNA función de desk-orders
  (`otraRevision` / `salirOtra`, con su título y su vuelta). "Save Quick
  Order" del diálogo de antes no mandaba correo ni preguntaba por el LIVE.
  Prueba: `test-quick-escritorio`. Prueba: `test-sent-escritorio`.
- **Orders › Invoices en el escritorio** (Axel, 2026-11-26, lámina
  "Invoices · desktop", A: "la misma forma que Sent"): `src/desk-invoices.js`,
  la vista `inv` de Orders (Open · Sent · Invoices; la cuenta, las facturas
  con líneas sin botella). **Es Invoices del TELÉFONO**:
  `BarStockMobileInvoices.abrirEscritorio({ lista, detalle, alCambiar,
  buscar })` pinta la lista ("This cycle · N invoices · $") y la factura a
  la vez, sin la banda (`_esc`); la lupa, Show: All · Unlinked y el
  proveedor van en el header (`verEscritorio`). La factura: su cabecera, las
  tres cifras pegadas, a qué orden cuenta (Link to an order e "It arrived
  before the count", la misma regla `ordenesPara`) y cada línea con su
  botella. Hide this invoice / Hide el proveedor se MUEVEN a un pie fijo
  (`.dkv-pie`). El buscador de botellas de una línea es una ventana
  centrada (`#dkvBus`, `buscar` de desk-invoices), no el de pantalla
  completa del teléfono: lo mismo (pista, "Not mine"), con el ratón. Sus
  estilos, GENERADOS bajo `#dkOrd[data-vista="inv"]` (con las `sueltas`,
  como Sent); el diseño de la vista comparte las reglas de Sent en
  desk-orders.css (`:is([data-vista="sent"],[data-vista="inv"])`). Prueba:
  `test-invoices-escritorio`.
- **Orders › To buy en el escritorio** (Axel, 2026-11-26, lámina "To buy ·
  desktop", B: lista y orden en una pantalla): `src/desk-tobuy.js`, la vista
  `buy` de Orders, PRIMERA y sólo con algo por comprar o pedido sin llegar
  (`mobile-orders.hayToBuy`, la regla del teléfono; la lista se lee al abrir
  Orders). A la izquierda la lista del TELÉFONO
  (`BarStockMobileToBuy.escritorio`: porqué, quién, cuándo, ✕), cada línea
  con su casilla y lo que queda con su "Out" (live-cache); a la derecha la
  orden de Q-O (desk-quick con `columna`: la lista en lugar de los productos
  del proveedor) sobre el borrador de Quick order, siempre LOOP
  (`escritorio.desdeLista`: se rehace al marcar; lo cambiado a mano en la
  orden se queda). **Lo desmarcado se QUEDA en la lista** (la casilla es
  nueva: el teléfono manda la lista entera). Un Quick order a medias de
  otra cosa no se pisa sin preguntar. Review abre la revisión de Open
  ("To buy › LOOP › Review"). **Colocada, las líneas pasan a "Ordered"
  también desde la revisión** (`mobile-quick.trasColocar`, que
  `mobile-orders.colocar` llama antes de tirar el borrador): antes sólo lo
  hacía el guardado de LOOP del teléfono. Prueba: `test-tobuy-escritorio`.
- **Transfers en el escritorio** (Axel, 2026-11-27, lámina "Transfers ·
  desktop", A: "como Sent"): `src/desk-transfers.js` y
  `styles/desk-transfers.css`, la sección de la barra lateral (ya sin
  "Soon", con el número de lo que espera que confirmes). Se crea antes de
  desk-shell, como Running out. A la izquierda los transfers (vistas To
  confirm · This week · All en el header, la lupa y la locación); a la
  derecha el elegido, cada producto "lo suyo → lo tuyo" con Choose /
  Change, y en la barra de cristal Confirm all / Choose yours / Not right,
  o Undo. New transfer (el + verde) en el mismo panel: dirección, la otra
  locación, cuándo, las líneas con −/+ y "Transfer N bottles". **Es el
  Transfers del TELÉFONO**: qué sale, el Undo con su pregunta y el guardar
  viven UNA vez en `mobile-transfers` (`datos`, `deshacer`, `crear`);
  confirmar y "Not right", los de `transfer-confirm`. **Elegir una botella
  en el escritorio es UNA ventana**, `src/desk-botella.js` (nació en
  Invoices): la usan Invoices, "Add a product" y "Choose yours"
  (`transfer-confirm.elegir`, sin el armazón del teléfono); sin escribir,
  primero lo que casa con la pista y luego todo lo demás (`verTodo`).
  Prueba: `test-transfers-escritorio`.
- **Reports › Counts** (Axel, 2026-11-27, láminas "Counts · desktop" B y
  "the report of one count": "un registro de los counts […] en modo
  reporte, fácil de entender pero mostrando información útil"; "sin que
  esto se convierta en una lista infinita"): `src/desk-counts.js` y
  `styles/desk-counts.css`, la sección de la barra lateral (en Reports,
  tras Costs; ya no queda nada en "Soon"). La lista: cada conteo (una
  SEMANA, el primer cierre; los demás, "+1 recount") con su tiempo, por
  producto, contra el anterior y su Live vs count. Tocar uno abre su
  reporte, en el orden de Axel: el resumen junto a la cascada ("Where the
  money went": lo que había, lo que llegó, lo vendido, lo esperado y lo
  contado; con el conteo ENTERO en Last count y Counted, los mismos de "on
  the shelf", y dentro de cada barra lo de Toast de color y el resto sin
  Live en gris: sólo con lo de Toast, "Counted $6,455" se leía como el
  conteo y Axel: "nunca he tenido un conteo de 5 mil", 2026-11-29, lámina
  A; un solo precio por producto para las dos, `precioDe`); la tabla de TODOS los productos con
  SU scroll (la página no crece), la diferencia en una píldora, el dinero
  aparte, la verificación de la semana en su columna en la MISMA línea
  ("en un renglón extra está mal") y, bajo el producto, la franja del
  porqué (ámbar faltó, verde sobró, rojo parece error al contar, gris
  información); Check these first, lo corto y lo de más juntos y lo que se
  repite (3 conteos del mismo lado), lado a lado; semana tras semana con
  los tragos sin receta del ciclo. **Las cuentas viven en
  `src/count-report.js`** (las usará el teléfono): lee `count_sessions`,
  `inventory_snapshots.on_hand_start` (lo contado cada semana) y
  `live_expected` (desde el 2026-11-15; sin él, sin esperado ni "not
  counted": no se inventa). El porqué son las causas de
  `live-diagnostico.causa` (las del correo del lunes; su historia por
  producto, `historia()`, es UNA para los dos) más cuatro nuevas: no
  contado esta vez, contado en 0 con ventas, un salto sin nada que lo
  explique y media caja/una caja corta con una orden que llegó. La cifra
  grande es la del Home (lo corto de lo que se aleja). Sin "Recount": no
  hay panel de botella fuera de un conteo. **En el teléfono** (Axel,
  2026-11-29, lámina "Counts · phone", B): el botón redondo de la
  izquierda de la banda (`#mTime`), que era Time Machine, se llama Counts,
  lleva el icono del escritorio (`ti-list-numbers`, la lista numerada: el reloj "me da la hora") y abre una PANTALLA
  (`src/mobile-counts.js`, `.m-conteos`, como Running out; NO `.m-cnt`,
  que es el contador "1 match" de Do we have: con esa clase el contador
  salía fijo encima de la barra, 2026-11-29): la lista y el
  reporte, éste con el resumen arriba y CUATRO pestañas (Products con su
  filtro, Check, Short & more, Trend: la cascada, lo que se repite, las
  semanas y los tragos sin receta), una a la vez para que no sea una lista
  sin fin; cada producto, una tarjeta con la verificación y el porqué. Las
  pestañas son `#mcTabs` en la MISMA regla de cristal de `#mhTabs`. Las
  frases (`frase`, `fraseCascada`) viven en count-report y las dicen los
  dos. La hoja de Time Machine (`mobile-time-machine.js`) se quitó; "Time
  Machine" queda para los respaldos de antes de borrar. Pruebas:
  `test-count-report`, `test-counts-escritorio` y `test-counts-telefono`.
  **Arreglar lo contado desde Counts** (Axel, 2026-12-12, lámina "Fix the
  count", aprobada: "Ok, me parece bien"; PR para revisar, sin merge):
  el "Fix the count" de Variance (la pantalla de antes, quitada el 2026-12-12)
  ahora también en Counts. En el reporte de un conteo, cada producto
  CONTADO cuya semana de antes tiene fila (`x.corregible`; ni lo
  nuevo, ni el primer conteo; lo no contado, sí: ver abajo) lleva un lápiz: en el
  teléfono junto a "counted N", en el escritorio en COUNTED (la columna
  creció). Permiso "Count" (`contar`). Abre el teclado de botellas
  (`num-pad.js`, que ganó `extra` y `alCambiar`, opcionales) desde
  `src/count-arreglo.js` (UNO para las dos pantallas): la pregunta con lo
  contado, lo que cambia (poured de esa semana, inicio de la siguiente,
  la estantería en $ o en botellas sin "Money"), el motivo obligatorio
  (Missed it, Other shelf, Other) y, si ya hay un conteo después, el
  aviso de que su Live vs count se queda como estaba. Guarda
  `count-report.arreglar`: el MISMO `savePourFix` (en la semana que el
  conteo CERRÓ, `rep.anterior`: on_hand_end_adjusted y used, el
  on_hand_start de la semana del conteo, el on-hand de hoy si esa semana
  es la abierta, count_corrections con motivo y `created_by`, que
  savePourFix escribe sólo si se lo pasan), lo lee de vuelta, y arregla
  `live_expected.counted` de la fila del ciclo de ESTE conteo (la
  diferencia la calcula Postgres: `expected` y `difference` son columnas
  generadas). La tarjeta dice "✎ Fixed 5.55 → 11.5 · cuándo · quién ·
  motivo · Change" (lo lee `reporte()` de count_corrections). Sin
  migración (las políticas ya dejan actualizar). Prueba:
  `test-arreglar-conteo`.
  **Lo no contado también lleva lápiz** (Axel, 2026-12-12, con la
  captura del conteo del Sun Dec 6: "los ítems que dicen not counted son
  en especial los que deberían tener la opción"): `x.corregible` vale
  también para `sinContar` (su semana de antes se cerró en 0). La hoja
  dice "It wasn't counted, so it was saved as 0" y empieza vacía; guarda
  igual (savePourFix en `rep.anterior`), sin tocar Live vs count (no
  tiene fila). Ya arreglado, sigue "not counted" con "✎ Fixed 0 → N", y
  su frase deja de pedir que se mire (tono `gx`). Misma prueba.
  **Las recetas de lo que se repite y probar un pour** (Axel,
  2026-12-21, lámina "Counts · recipes and pour tries", opción A; y el
  mismo día: "si los cambios en recetas no funcionan debería sugerir
  overpour o waste"): en Trend, cada producto de Keeps happening lleva
  una línea (lo usado contra lo que dicen las recetas, y una etiqueta) y
  se toca: en el teléfono abre su PANTALLA dentro de Counts (atrás en la
  banda), en el escritorio un PANEL fijo a la derecha. Ahí: lo que Toast
  vendió que se parece a una receta suya y no resta de ninguna botella
  va PRIMERO ("Look here first", y entonces no se ofrece probar:
  Kentucky Tavern, Dec 21, 68 House Manhattan sin emparejar + 28 Old
  Fashioned Well sin receta ≈ los 7.3 que faltaban); el open bar se dice
  aparte; las recetas, copas y pours que la usan esa semana (de
  `toast-usage.calcular` con su `detalle`, la misma cuenta del LIVE; los
  pours de la barra no se tocan desde aquí), con pasos de ±0.25 oz (la
  copa ±0.5), "One step" o "What the count says", y **Try this week**
  (#mcTry, fijo con el cristal de Done; permiso Recipes). Cambia las onzas
  donde viven (`toast_recipe_lines.oz`, la copa en
  `toast_item_links.pour_oz`) y lo apunta en `recipe_tries` (migración
  063, la corre Axel; sin ella se mira y no se prueba). "Trying now" (sólo
  en el último conteo) la sigue; el primer ciclo cerrado después la juzga
  con `seAleja`: worked (¿es la receta o es overpour?), better (otro
  paso), same (no acercó ni la mitad de lo que debía: deshacer, overpour
  o merma) o past (volver). Deshacer no pisa lo cambiado a mano después.
  Toast no guarda recetas: nada cambia en Toast. La semana se nombra con
  sus FECHAS, nunca "that week" (Axel, 2026-12-22, "es confuso"; lámina
  "Counts · naming the week", A): `rangoDe(ciclo)` da "Dec 14–20" (o
  "Dec 28–Jan 3"), los días de negocio del ciclo. El chip "One step" o
  "What the count says" se enciende sólo si el borrador es justo lo que
  sugiere ese modo; movidas las onzas a mano, ninguno. Todo en
  `src/pour-tries.js` (cuentas, escrituras y el dibujo, UNO para las dos
  pantallas). Prueba: `test-pour-tries`.
  **Exportar un conteo, PDF y Excel** (Axel, 2026-12-07, lámina "Count
  export"; en develop y en main a la vez, sólo este cambio):
  `src/count-export.js`, del MISMO reporte de la pantalla (no calcula
  nada). En el escritorio, D2: Export es la acción azul del header del
  reporte (como el de Orders), y para dejarle sitio Count before / after
  pasaron a afinar y Sort a ⋯. En el teléfono, T2 en azul: dentro de un
  conteo, ⤓ (`#mcExp`) va en la banda en el sitio de la campana, con el
  cristal azul de Done; la campana se esconde (`#mBand.m-con-exp`) y
  vuelve al salir. Los dos abren PDF, Excel o los dos (`OPCIONES`); el
  teléfono los da a la hoja de compartir del iPhone. PDF opción A: la
  cabecera del Cost Report (salió a `src/pdf-cabecera.js`, UNA para los
  dos; comprobado que el Cost Report sale igual), el resumen, a dónde se
  fue el dinero y todos los productos. Excel: Products y Summary, números
  como números. Las decisiones: (1) Ordered y Arrived las dos; Arrived es
  lo que el Live sabía al CERRAR (`live_expected.arrived`) y no se
  recalcula: una factura que entra después no lo cambia, y se ve porque
  Ordered va al lado (Ordered es `inventory_snapshots.ordered` de la
  semana del ciclo, `x.pedido` en count-report); (2) lo que Toast no vende,
  al final, con Used = started + arrived − counted y sin diferencia; (3) un
  conteo de antes del 15 de noviembre, sólo Started, Ordered y Counted con
  una línea que lo dice; (4) sin "Money", sin columnas de dinero ("On the
  shelf" sigue en dólares, como en la pantalla). En el PDF sólo va lo que
  dibuja su letra (`pdfTxt`: → y − pasan a ASCII). Prueba:
  `test-count-export`.
  **Todas las pruebas de pour, en PDF** (Axel, 2026-12-28; el botón,
  opción 1 de la lámina): "Pour tests · all N" en ese mismo menú, bajo
  "Every count" porque no son del conteo abierto; sin ninguna prueba no
  sale. `src/pour-tests-pdf.js`. Las tablas las devolvió ("se siente como
  un excel impreso"): eligió la mezcla, un BLOQUE por producto con su
  barra oscura, cada prueba en tres pasos (The count, The change, The next
  count) con sus fechas y el bloque del color del resultado, o con la
  orilla punteada si no lo hay. El resultado de una abierta no está en la
  base: sale de `cicloQueJuzga` y `veredicto`, los de la tarjeta. Los demás
  ingredientes son los de HOY (la prueba sólo guarda la línea que cambió)
  y el pie lo dice. Un producto no se parte entre hojas salvo que tenga más
  pruebas que una. Los datos se piden al ABRIR el menú: la hoja de
  compartir del iPhone gasta el toque si se espera después. Prueba:
  `test-pour-tests-pdf`.
- **LOS PIES DEL ESCRITORIO: UNA barra de cristal** (Axel, 2026-11-26,
  lámina "Quick order & To buy · the footer", A: "ese pie está HORRIBLE";
  "aplícalo a TODAS las pantallas que llevan barras de ese estilo"). Open
  (total y Review and send), Sent (Resend, JPG, Reopen, ⋯), Invoices
  (Hide), Q-O y To buy (total, "Count in Live: Now | Tue 7 AM", Review) y
  Delete / Save del panel de Inventory: una barra que flota a 10 px del
  borde, radio 22, como Done del teléfono. Es UNA regla en
  desk-header.css (`:is(#dkOrd .dko-pie, … #dkiPanel .dki-pie)`); cada
  sección sólo pone lo suyo (dónde se va al fondo, si parte renglón). **Un
  pie nuevo entra en esa lista, no se copia.** El de Q-O va siempre en una
  línea: con poco ancho se compacta, no se parte. Y tocar un trozo
  enlazado del título ("Orders" de "Orders › Q-O") se decide por dónde
  cayó el dedo (`migaEn`): en el iPad, Safari le daba el toque al botón
  del Home que lo contiene. **Sólo el ‹ lleva al Home** (Axel, el mismo
  día: "EL CHEVRON te saca, la palabra te lleva a esa sección o
  subsección"; `enChevron`, con holgura): un trozo enlazado va a lo suyo y
  el resto del título, a la sección misma (`alTitulo` del registro:
  Orders a Open, Inventory cierra el producto). Con el teclado (sin punto)
  el botón sigue siendo volver, como Esc. Pruebas: `test-tobuy-escritorio`, 5a de
  `test-quick-escritorio`.
- **EL HEADER DE LAS SECCIONES: SITIOS FIJOS** (Axel, 2026-11-26, lámina
  "Section header · fixed places": "es dinámico, pero a la vez es fijo
  […] los controles siempre en las mismas posiciones"). El estándar para
  toda sección que se rehaga; el Home no cambia. `src/desk-header.js` y
  `styles/desk-header.css`; la sección se registra
  (`BarStockDeskHeader.registrar(sec, { titulo, vistas, afinar,
  acciones, extras, alClic, alEscribir })`) y llama a `refrescar(sec)`
  al pintarse; desk-shell le avisa en cada `marcar()`. Ya lo usa
  Inventory; las demás siguen con la ruta hasta rehacerse.
  - Cinco sitios, siempre en este orden y del mismo tamaño: 1 la barra
    lateral (`#dkMenu`), 2 el título grande (‹ y clic: Home; Esc
    también), 3 las vistas CENTRADAS (rejilla `1fr auto 1fr`), 4 afinar
    (tres huecos: filtro, proveedor, orden…), 5 acciones (dos huecos:
    la de la sección en azul, crear en verde) y después Do we have y ⋯.
    Un sitio que la sección no usa queda VACÍO del mismo tamaño
    (`vacio()`): la siguiente no se corre.
  - En una sección se van el saludo, la ruta, la locación ("si ya
    estamos en la locación, ya sabemos dónde estamos") e Import,
    Export, More, tema y Logout: van en ⋯, cada renglón le hace clic al
    botón de siempre (escondido, sigue en el DOM; el de un archivo, a
    su `<input>`). Do we have es EL MISMO campo de desk-search, movido a
    su hueco y de vuelta al Home.
  - Los botones son círculos de 38 px que se abren con su nombre al
    pasar el ratón y **APARTAN a sus vecinos** (lámina "Header buttons ·
    no overlapping", A, 2026-11-26; abiertos encima se encimaban, en las
    capturas de Axel): el hueco crece de verdad, los de su izquierda se
    deslizan hacia el sitio libre entre las vistas y los botones, y lo de
    su derecha no se mueve (el botón sigue bajo el ratón). Abierto mide
    su nombre (`--w`); si el sitio libre no alcanza (59 px a 1440 con la
    barra), las VISTAS se apartan lo que falta (`--dkc-empuje`) hacia lo
    que sobra junto al título, y vuelven al cerrarse; nunca más que eso
    (si no cabe, "…"). Los anchos y el sitio se miden al pintar y tras la
    animación con todo cerrado (`medir`), y al pasar el ratón sólo se
    resta (`empujar`): medir no es animar. Los nombres, cortos ("Sort:
    Value"). Do we have sí se abre ancho por encima de todo ("lo hace muy
    bien porque cubre a todos"). Sin `title`: el navegador repetía el
    nombre en su etiqueta gris. Con el dedo, un toque hace la acción y el
    nombre se ve un momento. Un campo (el filtro) se abre al tocarlo; Esc
    o Enter lo cierran sin borrarlo.
  - **Todos de cristal** (Axel, el mismo día: "dales estilo liquid glass
    a todos"): el MISMO cristal del teléfono (la banda, Done, el +): los
    círculos, el carril de las vistas con la elegida en cristal azul,
    `#dkMenu` y Do we have; la acción azul, crear verde, lo que está en
    uso azul. El reflejo, en ::before bajo el icono y el texto.
  - Lo que está en uso (un proveedor, un filtro) va azul con un punto y
    su valor al pasar el ratón; no se queda abierto (no cabía y
    empujaba las vistas). Las cuentas de las vistas bajan ("All 9").
    Su texto se esconde con `opacity`, no `visibility`: el filtro se
    repinta en cada letra y con `visibility` el campo nuevo no recibía
    el foco (sólo entraba la primera letra).
  - Con poco ancho (`@container dkcab`; el iPad de 1180 con la barra):
    las vistas van en el hueco entre el título y los botones, y por
    debajo de 900 con el nombre corto (All / Fix / Out).
  - **Una sección puede ir sin Do we have** (`spec.busca: false`;
    Inventory, Axel 2026-11-26: "en inventario no necesitamos do we have",
    allí se busca en el inventario con la lupa de afinar). Su hueco queda
    VACÍO del mismo tamaño (⋯ no se corre) y el campo, movido igual, va en
    `display: none` (`body.dkc-sin-busca`): "/" y ⌘K no abren un buscador
    invisible.
  - **`refrescar` sólo rehace lo que cambió** (Axel: el filtro iba "super
    laggy"): cada letra rehacía el header entero, el campo incluido. Ni su
    valor ni su marca de "en uso" cuentan como cambio (esa se pone aparte).
    Y la lista de Inventory espera 120 ms a que dejes de escribir. Medido:
    0,1 ms por letra; antes ~130 ms.
  Prueba: grupos 2, 3, 3b y 3c de `test-inventario-escritorio`.

## Reglas del dominio que no son obvias

**`on_hand` es lo que alguien contó, y nada más lo escribe.** Ni `Received`
ni una factura. Es el ancla de `inicio + entradas − final = usado`, y si
algo más lo toca, Pour·IQ calcula los pares con basura. `Received` suma a
`ordered` del snapshot semanal, que es lo correcto.

**Nada de Toast escribe en el conteo.** El "deberías tener" es un número
aparte que se calcula al vuelo (`src/toast-usage.js`) y nunca se guarda.
Lo de Toast sólo escribe en sus tablas (ventas, emparejamientos,
recetas). `tools/test-toast-no-toca-conteo.js` revisa toda pieza con
"toast" en el nombre y falla si escribe en el inventario, los snapshots,
los conteos o `locations`. Axel lo pidió así antes de la prueba y error:
"el conteo, los datos actuales es lo que me preocupa".

**Los días cerrados de Toast se guardan en el teléfono.** `ventasDesde`
(`src/toast-usage.js`) guarda en IndexedDB (`barstock-toast-ventas`) cada
día cerrado y completo, con el `fetched_at` de `toast_sales_days`, y a
Supabase sólo le pide hoy y los días que el sync volvió a escribir. Se hizo
porque bajar 90 días enteros en cada carga pasó de los 5 GB de
transferencia del plan gratis (aviso de Supabase del 4 de dic. de 2026).
Si se corrige una venta a mano en la base sin pasar por el sync, el
`fetched_at` no cambia y el teléfono no se entera: sube `ALMACEN_VERSION`.
Cualquier fallo del almacén vuelve a la lectura entera de siempre.
Guarda 92 días (`DIAS_ALMACEN`), lo más que lee la app (la tarjeta y la
pantalla Sales); lo de antes se borra al guardar. En el teléfono se ve y
se borra en Settings → Toast → Sales on this phone (sin permiso: sólo
toca ese teléfono); "Clear and re-download" borra y vuelve a bajar los 92
días de la locación de ahora. El nombre de cada locación y la hora de la
última lectura van en `localStorage` (`barstock-toast-ventas-info`).
Pruebas: `tools/test-toast-ventas-almacen.js` y `tools/test-ventas-telefono.js`.

**`replaceInventoryMaster()` borra la tabla entera y reinserta** desde
`state.master`. Cinco sitios la llaman. Lleva guardas de merma; no las
quites.

**El nombre es la llave de un producto en ~20 tablas** (lista de
`information_schema`, 2026-11-13): inventario, historial de semanas,
correcciones, zonas, actividad, MarginEdge, Toast, recetas, pedidos,
alias, códigos de barras, siluetas, imágenes… Renombrar NO es cambiar un
campo: lo hace `rename_inventory_item` (migración 038) en una sola
transacción, por locación, y lo compartido en la cuenta (códigos de
barras, siluetas) sólo si ninguna otra locación usa el nombre viejo.
Probada contra un Postgres 16 de verdad. **Renombrar a un nombre que
dejó restos** (migración 054, corrida el 2026-12-10 por una sesión en
la nube con permiso de Axel y comprobada: una sola función, la nueva; y la 055, el mismo día, también
corrida y comprobada, la función ya no nombra la vista: `item_activity` es una VISTA agrupada sobre
`inventory_snapshots` y la 038 la tenía en su lista de tablas, así que
el update fallaba siempre con "cannot update view" y renombrar no
funcionó nunca; la 054 se probó en un Postgres local donde se había
creado como tabla y por eso pasó. **Antes de dar por buena una función
de la base, pedir en la base de verdad el plan (EXPLAIN, sin ejecutar)
de cada sentencia con el rol `authenticated`**): corregir una errata ("Casmigos" →
"Casamigos" en Crown) lo rechazaba el índice único de `item_shapes`,
porque la cuenta ya tenía una silueta con el nombre bueno (la de otra
locación). Ahora esa silueta y la imagen del nombre nuevo se quedan, las
zonas viejas del nombre nuevo se quitan, y el historial por semana se
UNE; sólo con la misma semana en los dos nombres se para y lo dice, sin
borrar nada. Un renombre que falla sale en un aviso en el teléfono (el
renglón `#miErr` queda fuera de la pantalla) y `renombrar()` LANZA o
devuelve lo de la base, sin ningún `ok` (el escritorio lo miraba y daba
por fallido lo hecho). La usa la pantalla de editar del
teléfono (`src/item-edit.js`; nombre, código y Delete con respaldo de
Time Machine antes). **Editar un producto en el teléfono es una
PANTALLA, no una hoja** (Axel, 2026-11-13, sobre lámina): fija encima
de la lista de Inventory (`.m-ed`, la lista no se toca), "Edit item" en
la banda con su atrás, la tarjeta del producto igual que antes, el
nombre una sola vez (fila "Name & code · Rename" que se abre ahí), el
proveedor como una fila con su color (`vendorDotColor()` en
`index.html`) que abre la lista, par y precio lado a lado, lo usado
las últimas 8 semanas (opción C: tocar una barra dice su número; datos
de `BarStockProductWeeks`, el promedio el de Pour·IQ, y su sugerencia
en la cabecera), y Delete y Save en la misma línea, abajo sobre las
pestañas. Cabe sin rodar a la altura útil de un iPhone; lo que se le
añada tiene que caber también. Sin "Save and next" ni Cancel. **Save no saca de la pantalla**
(Axel, 2026-11-13): se queda con la fila nueva del maestro
(bsSaveItemFields la cambia por un objeto nuevo; quedarse con la vieja
hacía que un Delete posterior trabajara sobre una copia), y tras
renombrar ya NO se recarga la app (Axel, 2026-12-10: la pantalla
quieta "casi 10 segundos", "un flashazo al home" y vuelta al producto):
`BarStockItemEdit.ponerAlDia()` tira lo que cada pieza tenía leído con
el nombre viejo (Wine y Liquor from Toast, las recetas, siluetas, "sin
movimiento", los reportes por semana, transfers), relee el inventario y
las órdenes y avisa (`toastSalesUpdated`, `transfersUpdated`,
`inventoryUpdated`); la usan el teléfono, el panel del escritorio y el
modal de antes. **Una memoria nueva que guarde nombres de producto se
añade ahí.** El inventario viene ordenado por nombre, así que tras
renombrar el producto se busca por su NOMBRE, no por su índice. Lo que
NO sigue a un renombre, ni antes con la recarga: los licores de la casa
(arriba), un conteo a medias en ese teléfono (`bs_count_…`), lo fijado
en Running out (`bs_ro_fijados_…`) y un Quick order a medio hacer.
Y el modal del escritorio
(`saveEditedItem`) desde el mismo día: los dos pasan por
`BarStockItemEdit.renombrar()`. Nada más renombra. Y borrar, en los dos,
por `BarStockItemEdit.borrar()`: respaldo de Time Machine antes, y sin
respaldo no borra (el `Delete` del escritorio borraba sin rastro hasta
el 2026-11-13).

**La botella con volumen** (Axel, 2026-12-10, lámina "Bottles with
depth", B sin la raya de reflejo: "no me encanta la línea blanca […] el
destello sí"): la botella GRANDE de la pantalla de producto
(`product-hero.html(r, { grande: true })`, teléfono y panel del
escritorio) se pinta con `siluetaGrande(r, color, true)` → `profunda`: el
vidrio vacío oscuro, el líquido saturado que se oscurece hacia el fondo
con una luz dentro, su superficie que brilla, los bordes oscuros
SIGUIENDO el contorno (un trazo grueso desenfocado y recortado por la
silueta: un degradado de lado a lado no oscurece el cuello), el borde
encendido en el color del nivel y un destello en el hombro, que sale de
la forma (justo encima de donde el cuerpo llega al 80 % de su ancho), no
de una altura fija. **El orden es color → bordes oscuros → marcas**
(Axel, el mismo día, lámina "dark edges and label order", C): con las
marcas debajo, el degradado velaba las de las orillas; y los bordes, un
35 % más claros (.45) y más angostos (21 % del ancho). Es el MISMO
medidor: nivel, marcas y asa no cambian.
**La lista de "Do we have" NO lo lleva**: pinta hasta 40 botellas y cada
desenfoque cuesta; se mide primero en la grande. Prueba:
`test-botella-profunda`.

**Las marcas de la botella** (Axel, 2026-11-21, lámina A2·7): una
silueta puede llevar `marcas` (etiquetas, sello, renglones de texto, a
su altura), y el panel de conteo las pinta sobre el líquido para contar
con "llega al nombre". Etiquetas y sello, contorno punteado tenue y sin
relleno; cada renglón, el nombre incluido, barras del grueso de sus
letras cortadas por palabras. **Ninguna palabra real** ("no dejes eso
como palabra real"): los datos sólo dicen cuántas letras tiene cada
palabra. Como el asa, se dibujan y no cuentan (`marcasFor` en
`bottle-profiles.js`, aparte de `p`). Las llevan Woodford, Elijah Craig
y Basil Hayden, la tanda 1 (aprobada y en main el 2026-11-22): Jameson,
Buffalo Trace, Bulleit, Fireball, Red Label, Dewar's, Bacardí, Campari,
Aperol y Baileys, y la tanda 2 (aprobada y en main el 2026-11-22; Grey Goose
rehecha, silueta incluida, sobre una foto de frente de Axel): Grey Goose, Ketel One, Captain Morgan, Malibu, Cointreau,
Disaronno, Patrón, Don Julio Blanco y 1800, la tanda 3 (aprobada y en
main el 2026-11-24, con el venado y las cintas de Chivas revisados): Casa Noble,
Glenfiddich, Chivas Regal, Monkey Shoulder, Cîroc, Empress, Buchanan's,
Tullamore D.E.W. y Blanton's (Belvedere y Macallan, fuera: sus fotos son
demasiado chicas para medir el grueso de las letras; las cápsulas del
cuello terminan donde la tapa se redondea, porque el ancho de una
etiqueta es el del radio más estrecho entre sus dos bordes), y la tanda 4
(aprobada y en main el 2026-11-24, con la etiqueta de WhistlePig rehecha:
en arco y envolviendo la botella),
la primera CALCADA: Oban, Boulard, Balvenie, Michter's, Skrewball, Bols,
2 Gingers, Dad's Hat y WhistlePig; y la tanda 5 (aprobada y en main el 2026-11-24, con la F de Frangelico
dentro de su panel: un renglón `justo` lleva el ancho medido de su letra): Frangelico, St-Germain,
Mozart, Averna, Blade and Bow, Don Julio Añejo (de su foto, `dj.png`; la de
`djrepo` es la silueta `don_julio`, Blanco y Reposado), Nikka Coffey Grain,
Jura y Drambuie; y la tanda 6 (aprobada y en main el
2026-11-24), de fotos chicas (103 a 233 px de ancho):
360 Double Chocolate (`v360`), Carlo Rossi (el eje es el de la silueta,
x=117.4, no el centro de la caja: el asa va a la derecha), Bluecoat y The
Botanist (sus once renglones de nombres en relieve van, como lo GRANDE de
la botella). Fuera de la 6: St. Elder (la foto es la contraetiqueta, hace
falta una del frente), Clase Azul (pintada a mano, sin un borde que
calcar) y `don_julio` (la foto es del Reposado y la silueta la comparte el
Blanco de 750; sin foto del Blanco no se puede comprobar que su etiqueta
sea igual). En `cajas.json`, `w` y `h` son el tamaño de la IMAGEN, no de
la caja: `encima.js` los usa para dibujar la foto. La tanda 7 (aprobada y
en main el 2026-11-25, tras sus tres correcciones), de fotos de
Total Wine que mandó Axel (la red de la sesión no deja bajarlas: su página
contesta con un captcha): Belvedere (la ORGANIC, la que tienen, con su
renglón ORGANIC), St. Elder (ahora el frente) y Macallan 12 Double Cask.
Corregida el mismo día sobre la lámina: ORGANIC entre BELVEDERE y VODKA;
la etiqueta de St. Elder, CALCADA (un cartucho con corona arriba y abajo,
no el rectángulo con muescas de la primera versión; sin color propio, se
calcó por exclusión del licor crema, con los cantos fuera); y la SILUETA
de Macallan rehecha desde esa foto (desajuste 0.61 % contra 1.20 % de la
vieja, que salía de una foto de 47 px y era una escalera; la fracción a
cada altura cambia 1.2 puntos como mucho), con YEARS OLD y la letra chica
de abajo en bloques ("lo puedes concentrar como un solo bloque").
Fuera de la 7: **Don Julio Blanco de 750**, cuya foto calza con la silueta
REDONDA, `don_julio_blanco` (error medio 0.007), y no con `don_julio`
(0.065): o la foto es la de 1.75 L, o el Blanco de 750 es la botella
redonda y la regla de `bottle-assign.js` que manda "Don Julio Blanco" a
`don_julio` le da la forma del Reposado (eso cambia el conteo: lo decide
Axel, con una foto suya del Blanco de 750). Y Smirnoff No. 21: su forma
es la de la silueta compartida (0.021), así que unas marcas propias piden
una clave `smirnoff_21` con la misma forma, cambiar qué nombre va a cuál
(`test-silueta-smirnoff` exige hoy que "SMIRNOFF NO. 21" y "Smirnoff
Vodka" vayan a `smirnoff`) y reasignar a mano lo que ya tiene su forma
guardada. Smirnoff: su
silueta salió de la foto de Vanilla y la comparten los sabores, y la
No. 21 tiene otra etiqueta. Las
demás se añaden por tandas, de las fotos que Axel ya mandó para las
siluetas (siguen en la sesión), cada tanda con su lámina foto/dibujo.
Sólo en siluetas propias: en las genéricas mentirían. Cada marca puede
ir inclinada (`rot`, grados, positivo sube a la derecha: la banda de Red
Label), en arco (`arco`: en un texto, la flecha del renglón; en una
etiqueta, [arriba, abajo]; negativo es ∪, el borde de Dewar's), con cada borde
inclinado por su lado (`pend`: [arriba, abajo] en grados: la etiqueta
de Bulleit, y una cuña si son opuestos), corrida del eje (`x`: el
medallón de Aperol; desde la tanda 2 también un texto o una etiqueta,
TEQUILA / BLANCO de Don Julio a la derecha de su sello) y con su forma (`forma`: 'ovalo', 'roto'):
Axel, 2026-11-22, "hay botellas con etiquetas diagonales o textos
curvos y todos los estás poniendo planos". **Se mide, no se estima**:
dos rondas a ojo salieron mal (Red Label a 32° cuando eran 19°).

**Desde la tanda 4, las etiquetas se CALCAN** (Axel, 2026-11-24: "¿por
qué no haces con las etiquetas lo que hiciste con el venado?
Calcarlas"): etiquetas, bandas, sellos, cápsulas impresas y dibujos
grandes van como `dibujo`, su contorno sacado de la foto con `calcar.py`,
en las mismas medidas de la silueta (salen de la misma foto: no se
redimensiona nada). Describir con números (alto, ancho, arco, cuña) es
para lo que no se puede calcar limpio (blanco sobre vidrio, oscuro sobre
oscuro, un relieve) o lo que de verdad es un rectángulo, y la lámina lo
dice. El texto sigue siendo barras: calcar letras pondría palabras
reales. Las tandas 1–3 se quedan como están salvo la botella que Axel
señale. `marcasFor` redondea cada vértice sólo en sus 3 px: redondear
entre puntos medios le comía las esquinas a un rectángulo. **Lo que da la
vuelta a la botella la ENVUELVE** (Axel, 2026-11-24, sobre WhistlePig:
"debe envolver la botella, no cortarse"): etiquetas que llegan al canto,
cápsulas, fundas y bandas del cuello van con sus lados más allá del borde
y la silueta las recorta; sólo queda por dentro lo que en la foto es más
angosto que la botella. Y cada calco se mira también como el dibujo SOLO,
recortado por la silueta: es lo que ve Axel en la lámina.

**La tanda 8** (aprobada y en main el 2026-12-02; las formas guardadas las cambia Axel a mano): de las fotos
que mandó Axel ("hablo de botellas como 360 que aún no tienen sus
etiquetas dibujadas, caravella necesita silueta y etiqueta"). Siluetas
NUEVAS de Tito's (`titos`), Angel's Envy (`angels_envy`), Caravella
(`caravella`), Bombay Sapphire (`bombay`) y Absolut (`absolut`), cada una
con sus reglas en `bottle-assign.js`; la de 360 (`v360`) REHECHA (la de
antes salía de una foto de 103 px y no calzaba: esbeltez 3.94 contra
4.21) con la etiqueta de los rayos, que le faltaba. Las marcas de Absolut
salen de la foto de Raspberri y valen para TODOS (Vodka, Citron, Pear):
Axel la mandó a propósito, porque en el transparente no se distingue el
texto, y "la distribución de la etiqueta es la misma" (ABSOLUT grande y el
subtítulo debajo; cambia el largo del subtítulo, no su alto). Caravella,
con el cuerpo RECTO (Axel: "bordes muy irregulares"): el vidrio esmerilado
se confundía con el fondo blanco y el borde salía a saltos. Bombay, de la
foto de 1 L con la 750 en el inventario: sus marcas pueden no caer en su
sitio hasta ver la 750. **El panel cuenta con la forma GUARDADA**
(`bottle_shape`), y la asignación automática sólo llena lo vacío: los
productos que ya tenían "vodka" o "liqueur_slim" no cambian solos; se les
cambia con un SQL que corre Axel. La herramienta que se escribió para
estas siluetas: `silueta8.py` en el scratchpad (el eje del cuello, el lado
más angosto, Douglas-Peucker y el 95 % del volumen).

**La tanda 9** (aprobada y en main el 2026-12-02; las formas guardadas las cambia Axel a mano): de ocho
fotos de Axel. Siluetas NUEVAS de Casamigos (`casamigos`: Blanco, Reposado y
Añejo; el mezcal va en otra botella y no entra), E&J VS (`ej_vs`), E&J VSOP
(`ej_vsop`, que es la del **E&J Apple**: Axel, "es la misma botella"; las
marcas son las del VSOP), Glengoyne (`glengoyne`; lo que hay es el Cask
Strength) y Grand Marnier (`grand_marnier`, antes `squat`). Chambord
(`chambord`) y Crown Royal (`crown_royal`) dan la MISMA forma que sus
genéricas (`globe_footed` 1.45, `crown` 1.77), pero propias para poder
llevar marcas: en una genérica mentirían. Crown Royal, de la foto del
Chocolate, para todos los sabores (como Absolut): sin lo que cambia de un
sabor a otro. Don Julio (`don_julio`) conserva su silueta (calza: 1.731) y
gana sus marcas. Las siluetas se suavizan (mediana de 15 filas y
Douglas-Peucker a 0.01, `suave.py` en el scratchpad): la de Casamigos sin
suavizar tenía una muesca de 0.41 a 0.21 en el cuello, y
`test-silueta-marcas` ya falla con una muesca así. Un `arco` de texto es la
flecha entre el LARGO del renglón (`flecha = arco × largo`), no una altura:
0.089 de alto en Don Julio es `arco: 0.23`. Don Julio y E&J salieron "muy mal hechas" (Axel) en la primera
lámina: la etiqueta de Don Julio, CALCADA, se comía los brillos del vidrio y
salía deforme, y las de E&J, a ojo, anchas y con esquinas cortadas. Se
rehicieron MIDIENDO cada fila por su color (`bordes2.py` en el
scratchpad: el primer y el último píxel del color en cada altura, simétrico). Y en E&J VS la etiqueta es SÓLO el panel crema (Axel: "solo la del
centro es etiqueta"): lo rojo de alrededor es el brandy visto por el
vidrio, no papel. Casamigos de 1 L en Crown y
Bombay: fotos de otro tamaño.

**La tanda 10** (aprobada y en main el 2026-12-02; las formas guardadas
las cambia Axel a mano): de ocho fotos de Axel, todas siluetas NUEVAS y
suavizadas como la 9. High West (`high_west`, del Bourbon; el Double Rye
es la misma botella), Jack Daniel's (`jack_daniels`, de una foto de
1.75 L: la de 750 es la misma botella cuadrada y su etiqueta puede caer
un poco distinta; Single Barrel y Gentleman Jack, fuera), Jacquin's
(`jacquins`, del Creme de Cacao, para los cordiales de 750; el Sloe Gin
de 1 L no; en la foto la botella va girada y la etiqueta sale 0.08 a la
derecha: se dibuja centrada), Jägermeister (`jager`), Jim Beam
(`jim_beam`; Black, Single Barrel y Devil's Cut, fuera), Kahlúa
(`kahlua`), Knob Creek (`knob_creek`; la pestaña de cera de la tapa
queda fuera de la silueta, que usa el lado sin ella; KNOB CREEK / SMALL
BATCH del vidrio va: relieve GRANDE; su etiqueta de papel, CALCADA con el
borde de abajo roto: Axel, en la primera lámina, "la etiqueta" estaba
mal, eran dos rectángulos a ojo) y Lillet (`lillet`). Lo vertical
(los costados de Jack Daniel's y de Jägermeister) no va: las barras son
renglones horizontales.

**La tanda 11** (aprobada y en main el 2026-12-03;
las formas guardadas las cambia él a mano): de ocho fotos suyas. Siluetas
NUEVAS de Maker's Mark (`makers_mark`, antes `squat`; foto de 1 L, en el
inventario la de 750), Milagro (`milagro`; el Select Barrel, fuera),
Romana Sambuca (`romana`; foto de 1 L, en el inventario la de 750),
Seagram's 7 (`seagrams7`; el VO, fuera), Tamdhu (`tamdhu`), Stateside
(`stateside`; "Stateside Vodka Soda Orange" es lata y se queda sin forma;
el alambre del cierre queda fuera de la silueta: `silueta11.py` toma
sólo el tramo de vidrio que contiene el eje) y Tanqueray (`tanqueray`,
antes `shaker_faceted`, que conserva el No. Ten). **Smirnoff No. 21**
(`smirnoff_21`): la MISMA forma que `smirnoff` (copiada literal, la foto
de 1 L se aleja 0.018) con sus propias marcas; sólo la toma un nombre
con "21" ("Smirnoff Vodka" a secas sigue en la compartida) y hoy no hay
ningún No. 21 en el inventario. Lo calcado: la etiqueta rasgada y la
cera de Maker's, la cinta y el Coliseo de Romana, el 7 de Seagram's (en
la etiqueta y en la del cuello), el escudo de Tamdhu y la cinta y el
escudo de Smirnoff. El relieve GRANDE de Stateside (STATESIDE y FEDERAL
DISTILLING) va. Las firmas, no. Prueba: el grupo de la tanda 11 de
`test-silueta-marcas` y el No. 21 en `test-silueta-smirnoff`.

**La tanda 12** (aprobada y en main el 2026-12-10, tras corregir tres etiquetas; las
formas guardadas las cambia Axel a mano): de ocho fotos suyas, todas
siluetas NUEVAS y suavizadas como la 9. Kentucky Tavern
(`kentucky_tavern`, foto de 750; Crown tiene la de 1 L), Jose Cuervo
Especial (`jose_cuervo`, antes `tequila_tall`; foto de 1 L; el
Tradicional y la Reserva siguen en la de antes; el sello va a la
IZQUIERDA del eje, medido), Pimm's (`pimms`), RumChata (`rumchata`, antes
`liqueur_cream`; foto de 1 L; blanca sobre blanco: el contorno por lo que
se aleja del fondo y el borde de fuera de cada fila), Revivalist
(`revivalist`, sólo el Jalapeño: el Garden Gin de W&B no se ha
comparado; foto de 475 px de vidrio transparente, el contorno escrito
recto: un cilindro con su anillo), Paddy's (`paddys`), Suntory Toki (`toki`, el kanji de pincel
CALCADO) y Southern Comfort (`southern_comfort`, de una foto del 100
Proof: la placa del 100 NO va, la del inventario es la New Orleans
Whiskey). Las herramientas de esta tanda, en el scratchpad: `sil12.py`
(la silueta), `fila.py` (los cortes a lo ancho de una fila), `tinta.py`
(dónde cae la tinta por tramos, para la inclinación) y `tope.py` (el
borde de arriba de una etiqueta columna por columna). **Corregida sobre la
primera lámina** (Axel, 2026-12-10, tres etiquetas): en Kentucky Tavern
"el texto no seguía la inclinación real": KENTUCKY sube 9° y TAVERN 7°,
medidos letra por letra contra una rejilla (iban a 3° y en arco), con la K
y la T grandes aparte, `justo`; en Pimm's el borde de arriba iba por
encima del dorado a un lado y por debajo y chueco al otro: ahora es el de
la franja dorada, recto a la misma altura de canto a canto, con la cúpula
medida por su blanco y simétrica; y en Paddy's el texto del círculo "no
seguía la orientación": cada palabra iba girada como una barra recta, y
ahora un texto puede llevar `circulo` (`{ x, y, r, de, a }`, el centro y
el radio medidos en la foto y los ángulos de cada renglón): sus palabras
son trazos sobre ese círculo. La cinta roja de abajo, de bordes medidos
por su rojo y cortada por los lados de su etiqueta (girada como
rectángulo, sus puntas se salían). Prueba: el grupo de la tanda 12 de
`test-silueta-marcas`, con lo corregido.

**La tanda 13** (aprobada y en main el 2026-12-10; las formas guardadas las
cambia Axel a mano): de ocho fotos suyas, todas siluetas NUEVAS y
suavizadas como la 9, cada una sólo en la botella de su foto. The
Glenlivet 12 (`glenlivet`, la Double Oak; el 18 y el Founder's Reserve,
fuera), Nolet's Silver (`nolets`; el Reserve, fuera), Courvoisier VS
(`courvoisier`, foto de 1 L; el VSOP y el XO, fuera), Amaro Montenegro
(`montenegro`), Beefeater London Dry (`beefeater`, foto de 1 L; el 24 y
los de sabor, fuera; el texto del medallón con `circulo`, como Paddy's),
Meiomi Pinot Noir (`meiomi`, ANTES que la regla de "pinot noir"; el oso
CALCADO), Lunazul Blanco (`lunazul`; el lobo, los aros del medallón y el
agave del sello, CALCADOS) y Hendrick's (`hendricks`, antes
`apothecary_squat`; foto de 1 L, la 750 es la misma botella más chica; el
ramo de enebro y las rúbricas de GIN, CALCADOS). **Un texto que se lee de
abajo arriba** (100% DE AGAVE en la tira del cuello de Lunazul) es una
barra con `rot: 90`: se mide acostada (su largo es lo que sube, su grueso
lo ancho de las letras) y se gira. Lo diagonal de la cápsula de
Hendrick's, igual, a 59.5° y 65°, medido por sus píxeles dorados; los
textos de sus cintas (SMALL BATCH sube, HANDCRAFTED baja), con `rot` y
`arco`. No van: la filigrana gris de Hendrick's, el relieve del hombro, el
1823 / HECHO EN MEXICO de Lunazul, sus firmas, y las letras del aro del
sello de Lunazul (no se leen en la foto). Las herramientas, en el
scratchpad (`bin13/`): `caja.py` (lo que cumple un color en una caja y sus
palabras), `trazo.py` (calcar con una máscara escrita a mano),
`arcotxt.py` (un renglón curvo: cuerda, grueso y flecha), `gen.js` (de lo
medido a las marcas, con `vertical`) y `detalle.js` (la foto y el dibujo
encima, por franjas). Prueba: el grupo de la tanda 13 de
`test-silueta-marcas`.

**La tanda 14** (aprobada y en main el 2026-12-10; las formas guardadas las
cambia Axel a mano, y las de Browne Pinot, el Smith Hook de Crown y Belle
Glos Clark & Telephone se dejaron como estaban): ocho VINOS de fotos suyas, todas siluetas NUEVAS, con
sus reglas ANTES que las de la uva (riesling, pinot noir, chardonnay,
sauvignon blanc, cabernet), que los mandaban a las genéricas. Smith & Hook
Reserve (`smith_hook`; sólo con "Reserve": el Cabernet a secas de Crown no
se ha comparado; sin etiqueta de papel, lo impreso en el vidrio con SMITH
en ∩ y HOOK en ∪), Whitehaven Sauvignon Blanc (`whitehaven`; en el
inventario "White Haven", con espacio; el ancla CALCADA), DAOU Cabernet
(`daou`; el Reserve y Soul of a Lion, fuera; la villa CALCADA), Browne
Cabernet (`browne`; en el inventario sólo está el Pinot Noir de Browne,
que es OTRA botella y sigue en wine_burgundy; la etiqueta es un panel al
frente, con los costados a la vista, y sus letras chicas, borrosas en la
foto, se midieron con el contraste subido), Jasci Montepulciano (`jasci`;
los trazos de la cápsula, cada uno con su `rot`; la mano y la rama
CALCADAS), William Hill Chardonnay (`william_hill`; la piedra gris
CALCADA), J. Lohr Riesling (`jlohr`; nubes, olas y rocas CALCADAS) y Belle
Glos (`belle_glos`, de la foto de Las Alturas: la cera y la etiqueta
octagonal son de todos sus viñedos, pero los tres renglones de abajo son
del largo de Las Alturas). **Una palabra mucho más ancha o más angosta que
las demás va en su propia marca** (WILLIAM y HILL, J. y LOHR): las
palabras de un renglón se reparten por su número de letras. Las
herramientas, en el scratchpad (`bin14/`): `bordes.py` (los bordes de
arriba y de abajo de una etiqueta por columna), `ren.py` (las palabras de
un renglón por una máscara), `seg.py` (la altura del centro por tramos) y
`arcoclaro.py` (el arco de un texto claro). Prueba: el grupo de la tanda
14 de `test-silueta-marcas`.

**La tanda 15** (aprobada el 2026-12-30: "mándalas a develop y main"; las
formas guardadas se cambian aparte): las que más
mueve Crown ("Dibuja esas primero"), de fotos de las webs, no de Axel.
Triage Vodka (`triage`, 1 L, foto de la destilería, mismo código de barras),
Blood Orange (`triage_blood_orange`) y Vanilla (`triage_vanilla`): el MISMO
vidrio copiado literal y cada uno su etiqueta. La primera lámina les dejó
fuera la X y el nombre del sabor (Axel: "Es muy tenue, pero está ahí"): lo
tenue del papel también va, igual que en las otras.
Nino Ardevi Prosecco (`nino_ardevi`, 750,
foto del importador; la etiqueta azul, CALCADA; el lleno, visto, debajo de la
cinta del cuello) y Phillips Triple Sec de 1 L (`phillips`, la de tapa negra y
etiqueta naranja: Axel, "Tapa negra"; con el mismo código se vende otra, de
tapa dorada y cinta verde). El cuerpo, casi recto, se escribió con sus anchos
medidos: el borde por gradiente saltaba dentro de la etiqueta. Villa Brici de
1.5 L espera una foto suya: sólo hay fotos de la de 750. Prueba: el grupo de
la tanda 15 de `test-silueta-marcas`.

**La tanda 16** (aprobada el 2026-12-30: "Okay, están bien"; las formas las
pone Axel en cada producto): las nueve siguientes de Crown, de fotos de las
webs. Canyon Oaks de 1.5 L, Cabernet (`canyon_oaks_cabernet`) y Chardonnay
(`canyon_oaks_chardonnay`), el mismo vidrio copiado literal; el lleno, visto en
el Chardonnay, que es claro. Cinzano de 1 L, Sweet (`cinzano_rosso`) y Dry
(`cinzano_extra_dry`), el mismo vidrio; es la etiqueta de "Vermouth": hay una
anterior, sin esa palabra, que pediría su propio dibujo. Kamora de 1 L
(`kamora`), Canal Grando Pinot Grigio (`canal_grando`; su Prosecco va en otra),
Pedro Morales White de 1 L (`pedro_morales`), Aviary Cabernet (`aviary`) y High
Note Malbec (`high_note`), de 750. En Kamora, Pedro Morales, Aviary y High Note
no se ve la línea del líquido: el lleno es el 95 % del volumen. Prueba: el
grupo de la tanda 16 de `test-silueta-marcas`.

**La tanda 17** (lámina del 2026-12-30): diez de Crown, "dale prioridad a
Eagle Rare y Colonel Taylor". Eagle Rare 10 (`eagle_rare`) y E.H. Taylor Small
Batch (`eh_taylor`), las dos con vidrio grueso en la base; The Arborist
(`arborist`); English Market Gin de Mr. Boston (`mr_boston_gin`, 1 L);
Labouré-Roi Chardonnay (`laboure_roi`); Mirabeau Forever Summer (`mirabeau`);
el Pistachio de Fabrizia (`fabrizia_pistachio`: Axel, "uso Fabrizia"); Combier
Mûre de 700 ml (`combier_mure`); CrossBarn (`crossbarn`) y Heinz Eifel Shine
(`heinz_eifel`). Prueba: el grupo de la tanda 17 de `test-silueta-marcas`.

**La tanda 18** (lámina del 2026-12-30): otras diez de Crown, las que más se
mueven de las que quedaban. Luccio Moscato d'Asti (`luccio`, la etiqueta azul),
Taylor Dry Sherry (`taylor_sherry`: la garrafa de 3 L, la de sus facturas),
Calypso Silver (`calypso`, 1 L por su código de barras), Laurent-Perrier La
Cuvée (`laurent_perrier`), Gabbiano Chianti Classico Riserva (`gabbiano`), Les
Cadrans de Lassègue (`cadrans`), Proverb Merlot (`proverb`), Cakebread
Chardonnay (`cakebread`), Fleur de Mer (`fleur_de_mer`) y Line 39 Merlot
(`line39`). Luccio y Fleur de Mer dejan ver el fondo hundido del vino y lo
llevan en `base`, en arco: alto en el centro y casi en el pie en la orilla,
porque el vino baja alrededor de él (el líquido lo hace ver más ancho). Un renglón muy inclinado mide su largo sobre su
propia línea (`escribe.js`). Las cosas chicas se calcan sobre la foto ampliada
cuatro veces: el trazo sale liso. Prueba: el grupo de la tanda 18 de
`test-silueta-marcas`.

**La tanda 19** (lámina del 2026-12-30): otras diez de Crown. Bentley's Peach
(`bentleys_peach`, 1 L), los dos Pucker de DeKuyper, el Sour Apple de 1 L
(`dekuyper_apple`) y el Watermelon de 750 (`dekuyper_watermelon`: su código de
barras es el de la botella de 750, que es otro vidrio), las dos Creme de Cacao
de Mr. Boston de 1 L (`mr_boston_cacao`: la oscura y la blanca llevan la misma
etiqueta), Brady Petite Sirah (`brady_sirah`), Red Schooner Voyage 12
(`red_schooner`), Banfi San Angelo (`san_angelo`, con el fondo hundido en
`base`), Ridge East Bench Zinfandel (`ridge_east_bench`: el de sus facturas) y
Roederer Estate Brut (`roederer`). El fondo hundido se ve más ancho de lo que
es, porque el vino lo agranda: en `base` va el arco con su mismo volumen, no el
que se ve. Una etiqueta muy ilustrada se calca mejor de su arte plano,
enrollado sobre el cilindro de la foto. Prueba: el grupo de la tanda 19 de
`test-silueta-marcas`.

**La tanda 20** (lámina del 2026-12-30): ocho más de Crown. Hennessy V.S
(`hennessy`), Stolichnaya y Stoli Razberi de 1 L (`stoli` y `stoli_raspberry`:
el mismo vidrio, copiado literal; son las de sus facturas y códigos de barras,
con la etiqueta Stoli de hoy), Monte Alban (`monte_alban`), Rémy Martin
V.S.O.P (`remy_vsop`, con la etiqueta de hoy), Wild Turkey 101 de 8 años
(`wild_turkey_101`: el de su código de barras), Writers' Tears Copper Pot
(`writers_tears`) y Luxardo Sour Cherry Gin (`luxardo_cherry_gin`). Un nombre va
en bloque sólido aunque tenga letras propias (Hennessy, STOLI, Wild Turkey),
con su capital aparte si es más alta: calcado letra por letra, en el teléfono
se vuelve una trama de rayitas y el nombre se pierde (se probó). Lo calcado se
queda para firmas, manuscritos y dibujos. Clos du Val The District
no se dibujó: ninguna foto dice The District, y falta una de frente. Prueba: el
grupo de la tanda 20 de `test-silueta-marcas`.

**La tanda 21** (lámina del 2026-12-31): las que quedaban en Crown con on hand
y forma genérica, menos Northbound Rye y Argiano, que Axel mandó rehacer. Van
nueve: Grande Absente (`grande_absente`, 750 por su código de barras), Svedka
Blue Raspberry (`svedka_blue_raspberry`), Mr. Boston Melon de 1 L
(`mr_boston_melon`), Domaine de Canton (`domaine_canton`), Pink Whitney
(`pink_whitney`), New Amsterdam Mango de 1 L (`new_amsterdam_mango`: su código
de barras es el de litro, que es otro vidrio que el de 750), Stoli Cucumber
(`stoli_cucumber`), The Real McCoy de 3 años (`real_mccoy_3`) y Taaka Grape de
1 L (`taaka_grape`). Grande Absente tiene el fondo en cúpula: va en `base` el
arco con su mismo volumen. El nombre manuscrito de Stoli Cucumber va también en
bloque, con su inclinación. Un vidrio claro sobre una franja oscura se recorta
a mano, y una foto algo ladeada se endereza antes de medir. Prueba: el grupo de
la tanda 21 de `test-silueta-marcas`.

**La tanda 22** (lámina del 2026-12-31): una de Crown que Axel mandó rehacer y
once de Will's & Bill's. Argiano Non Confunditur (`argiano_nc`) lleva la
etiqueta azul de la luna, la de 2022 y 2023, no la gris. Northbound Rye NO va:
la suya es la de 1 L ("es una botella larga, no bajita"), no hay foto de ella y
espera una de frente. De Will's &
Bill's: Ca' del Sarto (`ca_del_sarto`), Canal Grando Prosecco
(`canal_grando_prosecco`), J. Moreau Le Sans Bois (`j_moreau`), Bentley's Triple
Sec de 1 L (`bentleys_triple_sec`), Canyon Road Chardonnay de 1.5 L
(`canyon_road_chardonnay`), John Sloat Cabernet (`john_sloat`), Glassblower
(`glassblower`), Santa Margherita (`santa_margherita`), JaM Butter (`butter`),
French Blue (`french_blue`) y Penny Island (`penny_island`). Las letras encajadas
de BUTTER van cada una en su bloque; un nombre en arco, un bloque curvo por palabra; las
rayas tenues de un mapa se calcan por su eje, no por su contorno. Prueba: el
grupo de la tanda 22 de `test-silueta-marcas`.

**La tanda 23** (lámina del 2026-12-31): nueve de Will's & Bill's. Resurgent Young
American Bourbon (`resurgent`), Midori (`midori`), Saint Cosme Côtes du Rhône
(`saint_cosme`), Canadian Club 15 en jerez (`canadian_club`, la de su código de barras), Amaro Nonino
Quintessentia (`nonino`), Wycliff Brut (`wycliff`), Martini & Rossi Rosso y Extra
Dry de 1 L (`martini_rosso` y `martini_dry`, el diseño de 2025: arco y sólo
"MARTINI") y Goslings Black Seal (`goslings`). Dos hermanas con la misma etiqueta
comparten una función y sólo cambian su corrimiento y sus renglones; un escudo que
se repite se calca una vez y se lleva a su otro sitio con `mapa`. Prueba: el grupo
de la tanda 23 de `test-silueta-marcas`.

**La tanda 24** (lámina del 2026-12-31): once, casi todas de Will's & Bill's.
Brancaia TRE (`brancaia_tre`), Revivalist Garden Gin (`revivalist_garden`, para la
de 750 y la de 1 L), Carolans (`carolans`), Mr. Boston Peach de 1 L
(`mr_boston_peach`), DeKuyper Buttershots (`dekuyper_buttershots`), Rumple Minze
(`rumple_minze`), Planteray Barbados 5 Year (`planteray`, la de su código de
barras), Stoli Blueberi, Ohranj y Vanil (`stoli_blueberry`, `stoli_ohranj` y
`stoli_vanil`) y Baileys Chocolate (`baileys_chocolate`; la regla de `baileys` ya
no se la lleva). Un nombre en arco de más de medio círculo va como una franja
curva, no como letras. Si la foto toma la botella desde arriba, el pie se endereza.
Prueba: el grupo de la tanda 24 de `test-silueta-marcas`.

**La tanda 25** (lámina del 2026-12-31): nueve de Crown, todas en cero ese día.
Mr. Boston Amaretto y Sour Apple (`mr_boston_amaretto` y `mr_boston_sour_apple`, con
el sombrero y el sol de la Peach), Effen Blood Orange (`effen_blood_orange`),
Pinnacle Salted Caramel (`pinnacle_salted_caramel`), Hiram Walker Amaretto
(`hiram_walker_amaretto`, también "H Walker"), Kapali (`kapali`), Tribuno Dry y Sweet (`tribuno_dry` y
`tribuno_sweet`) y Castillo Silver (`castillo`, también "Casillo"). Si el vidrio se
confunde con el fondo de la foto, la silueta se marca a mano sobre los recortes.
Prueba: el grupo de la tanda 25 de `test-silueta-marcas`.

De la 23 y la 25 no subieron Windsor, Faber ni Crown Russe: van rehechas en la 27.

**La tanda 26** (lámina del 2026-12-31): ocho, las últimas que faltaban en Crown y
Will's & Bill's. Con su foto: La Crema Monterey Rosé (`la_crema_rose`), Liberty Creek
Pinot Grigio de 1.5 L (`liberty_creek`), Rhiannon (`rhiannon`) y Rutherford Ranch
Merlot (`rutherford_ranch`). Sin foto exacta, dichas como suposición en la lámina
hasta que Axel las confirme: Clos du Val (`clos_du_val`, con la etiqueta del Cabernet
de hoy), Villa Brici de 1.5 L (`villa_brici`, la de 750 ensanchada al magnum),
Northbound Rye de 1 L (`northbound_rye`, la de 750 más larga: "es una botella larga")
y Whatever de 1 L (`whatever_vodka`, su etiqueta registrada sobre el vidrio sin marca).
Prueba: el grupo de la tanda 26 de `test-silueta-marcas`.

**La tanda 27** (lámina del 2026-12-31): las tres que Axel mandó rehacer. Windsor
Canadian (`windsor`) y Faber Blue Curaçao (`faber`), con el vidrio liso, y Crown Russe
de 1 L (`crown_russe`), de su propia foto. **El contorno de un vidrio liso no lleva
ondas** ("la botella no tiene todos esos bumps que dibujas, es lisa"): donde la
etiqueta casi se confunde con el fondo, `contorno.py` ve muescas que no existen. Se mide
la foto a 4 aumentos y sólo se ponen nudos donde la forma cambia de verdad; el cuerpo
recto lleva dos. Se mira la silueta sola, junto a la foto, antes de la lámina. Con ese
mismo arreglo quedaron lisas once que ya estaban en vivo: Goslings, los dos Martini &
Rossi, Saint Cosme, Canadian Club, Stoli Blueberi, Buttershots, Pinnacle, Mr. Boston Sour
Apple y Amaretto, y Tribuno Dry. Prueba: el grupo de la tanda 27 de `test-silueta-marcas`.

**Las primeras tandas, rehechas** (desde la tanda 29, 2026-12-31). Axel: "revisar las
botellas de las primeras tandas… no son tan detalladas como las de las tandas recientes".
Son 111, y se rehacen por uso. **La clave no cambia**, así los productos que ya la llevan
cambian solos; el contorno sale otra vez de la foto (del tamaño que se cuenta: Grey Goose,
Bulleit y Kentucky Tavern, la de 1 L), con los nudos unidos por una curva sin rebotes, y
las marcas pasan de unas 11 a 40 o más: la cápsula o la tapa, los sellos, los dibujos y la
letra chica. La tanda 29: Whitehaven, Tito's, Kentucky Tavern, Smirnoff No. 21 y su
vainilla (`smirnoff_vanilla`), Jasci, Carlo Rossi, Bulleit, Grey Goose y Daou. William
Hill va aparte, con su fondo hundido (abajo).
`smirnoff`, la compartida, sigue sin marcas. Prueba: el grupo `REHECHAS` de
`test-silueta-marcas`.

La tanda 30, rehechas también: Browne, J. Lohr, Ketel One, Elijah Craig,
Maker's Mark, Hendrick's, Woodford, Bombay y Knob Creek. **La cera, un chorro o el halo
de la foto no son el vidrio**: en Maker's Mark el borde del cuello va recto por debajo de
la gota de cera, en Elijah Craig el borde es el del vidrio y no el del halo morado, y en
Ketel One las letras en relieve del cuello no hacen bultos en el contorno.

La tanda 31, rehechas también: Meiomi, Casa Noble, Lunazul, Baileys, Aperol, Empress,
Captain Morgan, Jameson, Buffalo Trace y Tanqueray. **Antes de cambiar un contorno, ver
que la foto sea de la botella de hoy**: la de Dad's Hat que salió primero era la vieja, la
cuadrada, y la suya es redonda. Una orla que se repite se calca de un lado y se refleja.

Dad's Hat, aparte: Axel la quiso con el contorno redondo que ya tenía y más detalle, y vio
mal el fondo. **La base se mira de cerca, foto y dibujo juntos, antes de la lámina**: el
vidrio era un arco de 4 % del alto y en la foto es una sonrisa de 7.5 a 9 %.

La tanda 32, rehechas también: Belvedere, Basil Hayden, Casamigos, Pimm's, St. Elder,
Mozart, Jack Daniel's, E&J VS y Belle Glos. Si un letrero o una franja de la foto tapa un
lado del vidrio, se mide el lado libre y se refleja (E&J), y donde los tapa los dos, el
borde se busca renglón por renglón en el color (Belle Glos): nunca se deja la orilla del
letrero como si fuera la de la botella.

La tanda 34, rehechas también: Crown Royal, Red Label, Patrón, Cointreau, Kahlúa, Bluecoat,
Disaronno, Lillet, Campari y Angel's Envy. Los letreros en relieve que el tono no deja
calcar van con letras de un trazo sobre su sitio, no con barras (Bluecoat). Una forma que
llevan varios productos no calca lo que cambia de uno a otro (el renglón bajo Crown Royal).

La tanda 34, rehechas también: Crown Royal, Red Label, Patrón, Cointreau, Kahlúa, Bluecoat,
Disaronno, Lillet, Campari y Angel's Envy. Los letreros en relieve que el tono no deja
calcar van con letras de un trazo sobre su sitio, no con barras (Bluecoat). Una forma que
llevan varios productos no calca lo que cambia de uno a otro (el renglón bajo Crown Royal).

La tanda 34, rehechas también: Crown Royal, Red Label, Patrón, Cointreau, Kahlúa, Bluecoat,
Disaronno, Lillet, Campari y Angel's Envy. Los letreros en relieve que el tono no deja
calcar van con letras de un trazo sobre su sitio, no con barras (Bluecoat). Una forma que
llevan varios productos no calca lo que cambia de uno a otro (el renglón bajo Crown Royal).

La tanda 35: RumChata, Bacardí, Absolut, Malibu, Courvoisier, Michter's, Tullamore,
Stateside, St-Germain, Nikka Coffey y Smith & Hook, rehechas también; y dos nuevas,
Johnnie Walker Black Label (`black_label`) y Gold Label Reserve (`gold_label`), que
llevaban la de Red Label: la regla las separa por el color, y Double Black y Blue siguen
sin forma propia.

La tanda 36: Caravella, Beefeater, Don Julio Reposado, 1800 Reposado, Seagram's 7, Toki,
Milagro y Southern Comfort, rehechas también; y dos nuevas para que nadie lleve el nombre
de otra: Seagram's VO (`seagrams_vo`), que usaba la del 7, y Nikka Pure Malt
(`nikka_pure`), que usaba la de Coffey Malt. Antes de calcar un letrero, mirar qué
productos comparten la forma.

La tanda 37: Blanton's, Chambord, Glenlivet, Jose Cuervo, Don Julio Añejo, Skrewball,
Macallan, Balvenie, Glenfiddich y Tamdhu, rehechas también. Chambord y Glenlivet ganan su
vidrio de abajo (`base`), y Don Julio Añejo el fondo hundido (`hueco`).

La tanda 38: Frangelico, Jim Beam, 360, Glengoyne, The Botanist, Dewar's, High West,
Blade and Bow, WhistlePig y Romana, rehechas también. Glengoyne gana su vidrio de abajo
(`base`), y el de Blade and Bow y WhistlePig se midió otra vez.
Los lados rectos largos llevan puntos en medio: con sólo sus dos puntas la curva los
abombaba (Frangelico, y 1800 Reposado, corregida aquí).

La tanda 39: Don Julio Blanco, Grand Marnier, Jägermeister, Drambuie, Monkey Shoulder,
Revivalist, Fireball, E&J, Boulard y Clase Azul Reposado, rehechas también; y una nueva,
Clase Azul Plata (`clase_azul_plata`): es de vidrio transparente y usaba la pintada del
Reposado. El sabor de E&J va en letras sin nombre porque la comparten Apple y VSOP.

La tanda 40, la última de las 111 primeras: Oban, Cîroc, Chivas, Nolet's, Jura, Paddy, 2 Gingers,
Bols, Montenegro, Buchanan's y Averna, rehechas también. La de Chivas es la botella nueva, más
alta. El sabor de Cîroc va en letras sin nombre porque la comparten todos sus sabores. De las 111
sólo queda Jacquin's, que espera una foto de frente.

La tanda 41 no dibuja botellas nuevas: quita la luz de la foto de 69 de las 75 de las tandas 34 a
40 (859 trazos; Axel, 2026-12-31, por Smith & Hook). Se quedaron igual Crown Royal, Jose Cuervo,
1800, Jura, Montenegro y Chivas: lo suyo es vidrio tallado. Las de las tandas 17 a 27 no
la llevan.

La tanda 42 hace lo mismo con las 23 rehechas en las tandas 29 a 33 que llevaban esa luz (314
trazos): Carlo Rossi, Elijah Craig, Maker's Mark, Browne, J. Lohr, Woodford, Dad's Hat, Meiomi,
Lunazul, Baileys, Empress, Jameson, Captain Morgan, Buffalo Trace, Tanqueray, Belvedere, Basil
Hayden, Jack Daniel's, Casamigos, E&J VS, Pimm's, St. Elder y Belle Glos. Con ésta ninguna
silueta lleva la luz de su foto.

**El vidrio grueso de la base** (Axel, 2026-12-30, con Eagle Rare: "the bottom
part of the bottle is glass, so there's not even liquid on that bottom part…
it should start above that line"; y "there's math behind that… our 30 % full
now, it's not going to be the same"). `base: [centro, orilla]` en el perfil:
la altura donde acaba el vidrio macizo y empieza el licor, en el eje y en la
pared. El fondo por dentro es una sonrisa (Eagle Rare) o un arco (Elijah Craig);
entre los dos números, una parábola. El CERO es lo más bajo de ese piso: de él
salen la integral (`volumeTo`, `fractionAt`, `heightFor`), el tope del
arrastre (`floorOf`) y los tres dibujos (`liquidFor` y `baseFor`: conteo,
producto y Home). Lleno sigue siendo 1. **Nunca se dibuja como una marca**:
una raya ahí parece una etiqueta, y el licor quedaba pintado dentro del
vidrio.
   - Lo guardado (`last_opens`, `on_hand`, un conteo a medias) es una fracción
     y NO se toca: el mismo 0.30 se dibuja un poco más arriba. A la misma
     altura real la lectura baja (Eagle Rare, de 30 % a 23 %; Dad's Hat, a
     22 %), así que el primer conteo tras el cambio lee un poco menos en una
     botella abierta que nadie tocó.
   - La llevan, medidas en foto: `eagle_rare`, `eh_taylor`, `dads_hat`,
     `empress`, `st_germain`, `skrewball`, `tamdhu`, `high_west`,
     `whistlepig`, `botanist`, `blade_and_bow`, `ciroc`, `casa_noble`, `toki`,
     `glenfiddich` y `elijah_craig`; de la 20, `hennessy`, `wild_turkey_101`, `writers_tears` y
     `luxardo_cherry_gin`; de la 21, `grande_absente` (la cúpula),
     `pink_whitney` y `new_amsterdam_mango`; de la 23, `resurgent`,
     `canadian_club` y `nonino`;
     de la tanda 24, `planteray`, por su domo;
     de la tanda 26, `northbound_rye`;
     de las rehechas, `knob_creek`;
     de las rehechas, `jack_daniels`, por su cúpula;
     de las rehechas, `patron`, `disaronno` y `angels_envy`;
     de las rehechas, `patron`, `disaronno` y `angels_envy`;
     de las rehechas, `patron`, `disaronno` y `angels_envy`;
     de las rehechas, `courvoisier`, `stateside`, `st_germain`, y `gold_label`;
     de la tanda 39, `monkey_shoulder`, `boulard`, `jager`, `revivalist` y `clase_azul_plata`;
     de la tanda 40, `chivas` y `jura` (hueco).
   - Un vidrio de menos del 3 % del alto se queda como está: es menos que un
     paso del conteo (0.05).
   - NO SE PUEDE SABER con la foto que hay, así que siguen como estaban:
     licor y vidrio claros sin línea que se vea (`patron`, `beefeater`,
     `v360`, `revivalist`), vidrio oscuro,
     opaco o esmerilado (`domaine_canton`, `don_julio`, `don_julio_blanco`, `don_julio_anejo`,
     `montenegro`, `grey_goose`, `belvedere`, `hendricks`, `nolets`,
     `milagro`), y las que la foto es de otra versión de la botella
     (`chivas`). Se resuelven con una foto suya
     del fondo.
   Prueba: `test-silueta-base`.

**El fondo hundido del vino** (Axel, 2026-12-31, con William Hill: "ese bump al fondo
reduce el volumen de líquido al fondo de la botella pero tiene líquido alrededor… en el
dibujo debería estar ahí pero no verse negro"; y confirmó: "Sí, es eso"). NO es vidrio
macizo: el fondo sube hacia adentro y el vino lo rodea como un anillo, también por
delante. `hueco: alto` en el perfil (hasta dónde sube, como parte del alto), y nunca junto
con `base`:
   - **El dibujo**: el licor llega a la base y cubre el cono; éste es sólo su línea
     (`baseFor`), al nivel que sea. Nada negro ahí. La línea la pone la app: no va además
     en `marcas`.
   - **La cuenta** (`volumeTo`): el cero es la base, y a cada altura se quita el cono, un
     domo en parábola con la boca de tres cuartos del ancho. En la foto el cono llega de
     pared a pared porque el vino aumenta 1.33 veces lo que tiene dentro.
   - **Vidrio macizo o hueco**: si a través de esa zona se ve el color del licor, es
     hueco (`hueco`); si se ve clara, sin color, es vidrio (`base`: Dad's Hat, Elijah
     Craig).
   - Se mide en la foto de la botella: el borde de arriba del cono, o la curva de sus dos
     lados cuando la etiqueta tapa la punta. **Si la foto no lo deja ver, no se inventa**
     (vidrio oscuro: `daou`, `jasci`, `argiano_nc`, `browne`, `cadrans`, `gabbiano`,
     `line39`, `proverb`, `clos_du_val`, `john_sloat`, `glassblower`, `penny_island`,
     `saint_cosme`, `brancaia_tre`, `red_schooner`, `aviary`, `high_note`, y los
     espumosos `nino_ardevi`, `roederer`, `laurent_perrier` y `canal_grando_prosecco`).
   - Lo llevan `william_hill`, `whitehaven`, `laboure_roi`, `mirabeau`, `crossbarn`,
     `cakebread`, `butter`, `j_moreau`, `villa_brici`, `canal_grando`,
     `canyon_oaks_chardonnay`, `canyon_road_chardonnay`, `luccio`, `fleur_de_mer`,
     `san_angelo`, `french_blue`, `santa_margherita`, `wycliff` y `la_crema_rose`; y de los
     licores, `basil_hayden`, `ej_vs`, `bacardi`, `michters`, `nikka_coffey`,
     `nikka_pure` y `don_julio`.
   - Los niveles guardados no se tocan. Prueba: `test-silueta-base`.

**La botella por defecto** (`vodka`, y `generic`, que la copia) es desde el
2026-12-30 el vidrio de Phillips Triple Sec, literal y SIN marcas (Axel: "el
puro shape […] quítale obviamente etiquetas de ninguna marca […] elimina el
actual y reemplázalo por este nuevo"). Misma clave: ningún producto guardado
se toca. La fracción a cada altura se mueve 0.015 como mucho. Una genérica
nunca lleva marcas.

**El estándar para dibujar botellas** (Axel, 2026-12-30, tras las tandas 15
y 16: el proceso de dibujarlas y de entregar la lámina "debe ser el estándar
para dibujar las botellas de aquí en adelante"). Reemplaza al de la tanda 1.
La razón es la de siempre: las marcas son la regla con la que se cuenta, y
una etiqueta corrida es un conteo mal hecho ("los dibujos deben ser precisos
y calcados en proporción con la real"). Los pasos, en orden; `T` es
`tools/marcas` y todo se hace en una carpeta de trabajo FUERA del repo.

*0. Qué hace falta.* Una vez por máquina: `imagemagick xvfb xdotool
gir1.2-webkit2-4.1 python3-gi` del sistema; `pillow numpy scipy scikit-image
beautifulsoup4 fonttools cairosvg` de Python; `terser` por `npx`. Si la
sesión no puede instalarlos, se pide. **Las fotos y las láminas nunca van al
repo: es público.** En los datos tampoco va ninguna palabra real de una
etiqueta: sólo cuántas letras tiene cada una.

*1. Qué botellas.* De la locación que diga Axel: las que están en uso (con on
hand o par) y se cuentan con una silueta genérica o sin ninguna
(`inventory_items.bottle_shape`, `item_shapes`; sólo lecturas). Se le proponen
ordenadas por lo que más se mueve, unas diez por lote, y él elige.

*2. La foto, y que sea LA SUYA.* Una de frente, entera, de fondo claro y de
1000 px de alto o más si la hay: la destilería o el importador, y si no, una
tienda. Antes de medir se comprueba:
   - **El código de barras** (`item_barcodes`) contra el de la página de la
     foto. Dice la marca, el tamaño y a veces la versión: así salió que la
     ginebra Mr. Boston de Crown es de 1 L y su Combier Mûre la botella nueva
     de 700 ml, las dos guardadas como 750. Un producto sin marca en el nombre
     ("Pistachio Liqueur") se busca en sus facturas; si hay dos, se pregunta.
   - **El tamaño**: la de 1.5 L o la de 1 L suele ser otra botella que la de
     750. Se dibuja la que él tiene.
   - **La etiqueta de hoy**: dos fotos distintas del mismo producto pueden ser
     dos épocas. Va la actual, y la nota de la lámina dice cuál es.
   Si no hay foto fiable NO se dibuja a ojo: se dice cuál falta y se le pide
   una de frente (Villa Brici de 1.5 L). Un tamaño mal guardado se le dice; no
   se cambia.

*3. El contorno.* `T/fondo.py` deja en blanco lo de alrededor.
`T/contorno.py CARPETA mira` enseña los anchos por fila; con eso se escribe
`contorno.json` (boca, base, umbral; el pie a mano, que la sombra engaña al
borde) y `T/contorno.py CARPETA` escribe `perfiles.json` (`asp`, `p`,
`yFull`), `cajas.json` y la foto limpia `<clave>_l.png`. La clave es la que
llevará la silueta. El lleno (`yFull`) es la línea del líquido VISTA en la
foto; si no se ve (vidrio oscuro, etiqueta en el cuello), el 95 % del volumen
de ese contorno, y se dice. **El fondo se mira aparte, ampliado**: si abajo hay
vidrio macizo, sin licor, de más del 3 % del alto, se mide dónde empieza el
licor en el centro y en la pared y va en `base` (arriba, "El vidrio grueso de
la base"); nunca como marca. Si la foto no deja verlo, se dice cuál. Dos
productos en el mismo vidrio lo copian literal
(`vidrio: 'otra_clave'`). El contorno se mira encima de la foto antes de
seguir.

*4. Cada marca, medida.* `T/rejilla.py` amplía una franja con su rejilla: se
recorre la botella ENTERA, de la base a la tapa, y se apunta cada elemento con
su altura (0 la base, 1 la boca), de dónde a dónde va y su grueso. Lo que no
se lee bien sale de `renglones.py` (los renglones de una franja), `cortes.py`
(bordes en una columna), `color.py` y `borde.py` (los bordes de una etiqueta
por su color, con inclinación y curva; `muestra.py` da el color). Lo que tiene
forma propia se CALCA: `calcar-tono.py` (por lo oscuro, lo claro o lo
saturado: un nombre manuscrito, un águila blanca) o `calcar.py` (por un color,
con espejo o envolviendo). Se escribe `marcas.js` (el formato, en la cabecera
de `T/escribe.js`) y `node T/escribe.js CARPETA <n.º de tanda>` lo mete en
`src/bottle-profiles.js` entre sus señales; se repite cuantas veces haga
falta. Los dibujos quedan escritos cortos, `raya('…')` y `dibujo('…')`: lo que
cambia de un punto al otro, en milésimas de x y diezmilésimas de y; la app los
abre al cargar a sus `puntos` de siempre, los mismos números
(`T/compacta.js`, que también pasa a corto lo escrito largo; prueba: el último
grupo de `test-silueta-marcas`). Las reglas:
   - **No falta ningún elemento** de la etiqueta, del cuello ni de la tapa:
     rayas, sellos, iconos, escudos, firmas, el relieve del vidrio y la letra
     chica. Lo que no se lee ni en la foto grande es lo único que queda fuera,
     y la nota lo dice. (Antes lo grabado, los dibujos sueltos y las firmas no
     iban: ya no es así.)
   - **La luz de la foto NO se dibuja** (Axel, 2026-12-31, por Smith & Hook:
     "estás haciendo que los reflejos de la foto sean parte del diseño de la
     botella […] y eso está mal"). Ni reflejos ni brillos ni sombras ni lo que
     el vidrio deforma: las rayas largas que corren pegadas a la orilla, las
     del cuello liso, las manchas claras de los hombros, los destellos del pie
     y los de la tapa. Son del estudio, no de la botella: con otra lámpara
     estarían en otro lado. Sí va lo que es VIDRIO: aros, escalones, facetas,
     estrías, marcos y letras en relieve, el hueco y el piso del fondo, la
     raya del licor. Si hay duda, se mira otra foto de la misma botella: lo que
     se mueve o desaparece era luz. El brillo de la app lo pone ella, igual en
     todas. Lo tenue del punto siguiente es de la etiqueta, no del vidrio.
   - **Lo tenue se dibuja igual que lo demás** (Axel, la X de Triage Blood
     Orange: "Es muy tenue, pero está ahí"; "va a ir igual").
   - **Las letras y los logos grandes, a su tamaño real** y en su propia marca
     (`justo`): la X de Vanilla, la Z de CINZANO, la C de COMBIER.
   - **El nombre del sabor o de la uva, en su propio renglón**, donde está.
   - Una marca por renglón, con la altura de cada punta (así sale su
     inclinación) y su curva (`sag`). Una palabra mucho más ancha o más angosta
     que las demás va en su propia marca. Lo que se lee de lado, `m.lado`.
   - Una etiqueta que no es un rectángulo va por su contorno (`m.d`); la que da
     la vuelta, con los lados a ±1.15.
   - Nada se rellena a ojo, y una inclinación se confirma en la foto.

*5. Elemento por elemento, encima de la foto.* `ALTO=1500 node T/encima.js
CARPETA clave…` pinta el contorno y las marcas sobre la foto a la misma escala
(`enc-<clave>.png`). Se recorre otra vez la foto de arriba abajo y, por cada
cosa que se ve, se comprueba que está dibujada, en su sitio, a su tamaño, con
su inclinación y su curva; y que el nivel empieza ENCIMA del vidrio de la base
(la raya naranja), no en el suelo. Lo que no cae se corrige y se vuelve a pintar. Esto
va ANTES de la lámina: los fallos los encuentra quien dibuja, no Axel. Y al
revés: cada raya dibujada se busca en la foto y se dice qué es. La que sólo
puede llamarse "la luz" o "el reflejo" se quita.

*6. Conectarla.* La regla del nombre en `BY_NAME` de `src/bottle-assign.js`,
antes que las de la uva y las genéricas, con el nombre como está en su
inventario y dejando fuera lo que va en otra botella (otra uva, otro tamaño, el
Reserve). Un grupo nuevo en `tools/test-silueta-marcas.js`, como el de la tanda
16: forma válida, contorno sin muescas, sin palabras reales, nada fuera de la
botella, cada nombre de su inventario va a la suya y sus parecidos no. Un
párrafo de la tanda aquí arriba. Y BUILD, `changelog.json`, el `?v=` de los
archivos tocados y `node tools/versiones.js`. En una rama propia, desde
develop.

*7. La lámina.* Con las pantallas REALES de la app, nunca imitadas: se abre la
app de esa rama con datos inventados, se le saca el marcado y el CSS de
verdad, y con su mismo motor de dibujo se arma un solo HTML. En una carpeta con
`cajas.json`, las fotos `_l.png` y `lote.json` (`titulo`, `descripcion`,
`fotos: [alto, calidad]` y por producto `k`, `n`, `item`, `code`, `vendor`,
`oh`, `par`, `value`, `category`, `hoy: [silueta, ml]`, `nue: [silueta, ml]` y
`nota`; `sinbase: 2` si ya está en la app y sólo gana el vidrio de la base, 1
si es nueva y lo lleva; los datos, los de su inventario):
```
bash T/lamina/prepara.sh .       los iconos y las letras, una vez por lote
node T/lamina/captura.js .       las pantallas, con la silueta de hoy y la nueva
python3 T/lamina/arma.py .       escribe lamina.html
node T/lamina/revisa.js .        cada pantalla en WebKit, 440 de ancho, en hojas
node T/lamina/revisa.js . 375 667    y en el teléfono chico
```
   **El estándar de la lámina es UNO y no se rediseña** (Axel, 2027-01-01: "ya
   habíamos definido cuál es el estándar de esa lámina de siluetas y lo estás
   cambiando"). Es la de la undécima tanda, `estandar.html`, guardada fuera del
   repo en la carpeta de láminas del proyecto (`barstock-laminas/estandar/`,
   con `arma-lamina.py`: pone los datos en la plantilla y se detiene si algo
   más que los datos cambió). Lo que lleva, y así se queda:
   - Pantalla completa en el teléfono; abre en **Count**, en **New**.
   - Cinco vistas, en este orden: **Count** (el panel de conteo, con el nivel
     que se arrastra), **Product** (la ficha, con la botella RELLENA según su on
     hand y su par), **Photo** (la foto real, y al lado la misma con el dibujo
     encima: contorno azul, marcas verdes, renglones rosas, vidrio naranja),
     **Bottom** (el fondo de cerca: foto, contorno y nivel casi vacío) y
     **Numbers** (qué lee la misma altura hoy y con la nueva).
   - El interruptor **Today / New**: Today es lo que está EN VIVO ese día.
   - Una pastilla por botella, en el orden de las tandas; sin flechas, grupos ni
     otros controles. Una nota corta. Los textos en inglés, como la app.
   Si Axel pide algo de una lámina (otra botella, un dibujo corregido, juntar
   varias), cambian los datos, no la lámina. Antes de entregarla se ponen lado a
   lado las mismas botellas en ella y en el estándar, en las cinco vistas
   (`compara.js` y `dif.py`): sólo puede cambiar el dibujo.
   **Ligera**: unos 300 KB por tanda (se baja `fotos`); una con muchas botellas
   va en UN solo archivo con el motor comprimido. Se miran todas las hojas, sin
   errores de JavaScript y sin desborde a los lados.
   Se entrega como página PRIVADA (un artifact) y con el enlace. Si pide un
   cambio, se actualiza la misma página: un lote, un enlace.

*8. A la app.* En este orden, y nada antes que lo anterior:
   1. Axel mira la lámina y la aprueba. **Hasta entonces nada va a develop.**
   2. Las pruebas completas (`npm test`), UNA vez, en la rama. Antes sólo las
      de siluetas, mientras se dibuja.
   3. Si pasan, develop.
   4. A main cuando él lo pida (puede pedir los dos a la vez): directo, **sin
      volver a correr las pruebas**. Sólo se comprueba con un diff que el
      código es el mismo que pasó ("solo tienes que correr las pruebas una vez.
      Si las corres y pasan, subes a Develop. Y cuando te pida que lo mandes a
      main, solo lo mandas directo").
   5. Se comprueba que el despliegue quedó en vivo y se le dice.
   6. **Las siluetas se las pone él a sus productos**, y los tamaños también
      (Inventory › producto › Bottle: "Eso lo hago yo"). Ni SQL ni cambios de
      datos.

Lo de antes que sigue valiendo: `calcar.py --envuelve` y `--espejo izq|der`, y
`trazos.py` para lo que Axel dibuja a mano sobre una lámina (la inclinación de
su trazo no es la de la etiqueta: Bacardí). `T/lamina.js` es la lámina vieja,
ya no se usa. Prueba: `test-silueta-marcas`.

**El par no salta de golpe:** ±2 por paso (`BarStockProductWeeks.paso`). Un
óptimo de 9 sobre un par de 1 puede venir de un mes raro.

**Cerrar un conteo abre el ciclo siguiente** si no estaba abierto:
`cicloYaCorrio()` → `runCycle()` + `marcarCicloAbierto()` → y después
`rebuildPlacedOrdersFromHistory()` contra la frontera NUEVA. `cycleWeekFor()`
es lunes-base y mete el domingo en la semana del lunes *siguiente*.

**Saltar una semana sin contar** (Axel, 2026-11-23, lámina, opción
A): "Skip week" (opción A de la segunda lámina: la larga partía el
botón en dos renglones) en la tarjeta del ciclo, el día de contar o con
el ciclo viejo, para quien tiene "Count inventory". Abre el ciclo de
PEDIDOS (`weekly_reset_at`) sin tocar el on hand, y queda en
`count_skips` (migración 047) con el inicio de antes: el LIVE sigue
desde ahí (`BarStockCountSkip.ancla`, en `toast-usage.ultimoConteo`;
también en el correo). **El reparto factura↔orden también mira desde
ahí** (`BarStockCountSkip.inicioReal`/`inicioRealYa`, en `live-stock.
ahora`, Sent y `order-receipts.completarLlegadas`): con el inicio del
salto, las órdenes de la semana saltada dejaban de quedarse con sus
facturas de antes (las compras de LOOP) y lo mismo se contaba dos veces,
orden "llegada" más factura "sin orden"; en Will's & Bill's, On the
shelf de ~$11–12 mil a $15 mil (2026-11-22). Pero Sent AGRUPA por el
ciclo de pedidos: "This cycle" empieza en el salto (`iniPedidos`), y las
órdenes de la semana saltada van a su mes. Undo hasta que sale la
primera orden del ciclo saltado. Desde el paso 2 (on hand ya a 0) no se salta: "si se pierde se
pierde", nada de reponer el conteo viejo. En la semana saltada, Open
pide con el interruptor "Live ≈ | Empty shelf" (`#moBase`, arriba de
Open y de cada proveedor; de cada teléfono y de cada salto, en
`localStorage`): `autoOrder` de `index.html` → `BarStockCountSkip.
aPedir` (par − el LIVE, lo contado en lo que Toast no vende, o el par
entero), así que `getEffectiveOrder` lo da igual en Open, el Home y el
escritorio; lo puesto a mano sigue mandando. La fila de Pour·IQ que
cierra con dos semanas (la abrió el conteo de antes del salto) sale de
los pares: `completeSnapshot` le pone `is_event_week` (la misma puerta
de las semanas de evento, sólo a true; sale con ⚡ en Theoretical
Usage). Pruebas: `test-saltar-conteo` y el último grupo de
`test-snapshot-pedido`. Lo pedido en
una semana sin fila de Pour·IQ va a la fila abierta de antes
(`filaDelPedido`, `test-snapshot-pedido`).

**Deshacer un reinicio hecho por error** (Axel, 2026-12-21, lámina
"Counts · undo a restart", A: reinició Will's & Bill's el domingo por la
noche con las órdenes del lunes por salir; "restaurar el conteo de cierre
como conteo de inicio y darle skip week, sin que eso afecte las órdenes
ya colocadas"). Una tarjeta ámbar arriba de Counts (teléfono y
escritorio) con **Undo restart**, SÓLO cuando el ciclo abierto lo abrió
un reinicio (`cycle_periods.origen = 'reset'`) y hay uno de antes, nada
contado ni cerrado desde entonces, no es ya un salto, no hay un conteo en
curso (uno en pausa sí) y existe el respaldo de ese reinicio; para quien
tiene "Count inventory", como Skip week. Pregunta con el diálogo de Skip
week y entonces: respalda, vuelve a poner el on hand del respaldo
`reset-on-hand` SÓLO donde sigue en 0 (`on_hand=eq.0`), apunta la semana
en `count_skips` con la MISMA hora del ciclo y el inicio de antes, y tira
el conteo en pausa. **El ciclo no se mueve**: lo pedido desde el reinicio
sigue siendo de esta semana, y el LIVE y el reparto factura↔orden siguen
desde el ciclo de antes por el salto. Va contra el "si se pierde se
pierde" de arriba a propósito: lo pidió para este caso, y es lo contado
tal cual se guardó. El respaldo lo da `api/backup.js` (`reinicio`, sólo
nombre y on hand, del guardado en los dos minutos antes del inicio, a
quien tiene la locación; `get` sigue siendo sólo del admin). La regla y
las palabras, `src/deshacer-reinicio.js` (`BarStockUndoRestart`), UNA
para las dos pantallas. Prueba: `test-deshacer-reinicio`.

**La cámara del escáner sólo corre mientras puede leer** (Axel,
2026-11-23: contando por nombre el teléfono "empieza a calentarse aun
cuando no se está usando"; lámina "Count without the camera"). Se abría a
1920×1080 y no se soltaba hasta cerrar: buscar por nombre, el panel de una
botella o Finish count sólo paraban la lectura. Ahora `scan-count.js`
la APAGA (suelta sus pistas: `apagar()`) en todo lo que tapa el visor y la
enciende al volver (`encender()`, ~1 s; un arranque en vuelo que llega
tarde se suelta, `camGen`), y 30 s sin leer la duermen (`dormir()`,
"Camera off to save battery · Tap to scan"). Leer un código reinicia los
30 s. Con la hoja subida sigue encendida (a propósito: volver a escanear
sería un arranque cada vez). Sin probar todavía en el iPhone si volver a
pedir la cámara repite el permiso en la app instalada. Prueba:
`test-camara-dormida`.

**Contar por nombre, sin cámara** (Axel, 2026-11-25; lámina "Count without
the camera" opción B y "Count by name" orden 2). Al empezar un conteo, el
escáner pregunta UNA vez: "Scan barcodes" o "Search by name"; vale para
todo ese conteo (`count-session.modo()`/`setModo`, sólo en el teléfono:
elegir todavía no es contar y no toca la nube) y el siguiente vuelve a
preguntar. Un conteo empezado antes, sin modo, sigue escaneando. Por
nombre es `src/count-by-name.js` (`BarStockCountByName`) dentro del MISMO
marco del escáner (progreso, zonas, hoja con Finish count): en el visor,
el buscador (palabras en cualquier orden, lo contado incluido) y la lista;
arriba lo que la última vez se contó en la zona donde estás
(`zones.ultimas()`, paginada, de `count_zones`; cambiar de zona reordena
por el evento `barstock-zona` de `setActiva`) y luego lo demás, de la A a
la Z; lo contado abajo con su número. Tocar abre el mismo panel de
conteo; al volver se limpia la búsqueda y, si se llegó BUSCANDO, el
buscador recupera el foco y el teclado sigue arriba (Axel, en el
teléfono: "hay que estar tocando la barra de búsqueda todo el tiempo";
el focus() va dentro del toque que cierra el panel, sin setTimeout, o iOS
no abre el teclado; elegida bajando por la lista, no se abre). Un aviso
verde justo bajo el buscador dice "✓ … · 2.4" con Undo (sólo si no estaba
contado; recontado no tiene un "antes" que devolver): abajo lo tapaba el
teclado. Las filas, del tamaño de las de Inventory (`.m-inv`): "los
resultados están muy chicos". **Escanear UNA botella desde la lista**
(Axel, 2026-11-25, lámina "Scan from the list", A: "¿y si dentro de esa
pantalla necesito ESCANEAR una botella?"): un botón con el código de
barras AL LADO del buscador (en cristal azul, la misma regla de
"Done" con `#scBnEsc`, del alto de la barra; dentro de la pastilla se
encimaba con su borde: lámina "Scan button options", A) abre la cámara
para una botella (`sc-una`,
`escanearUna`); leerla abre su panel y, al cerrarlo, de vuelta a la lista
con la cámara apagada (`trasPanel` → `volverDeUna`); "← List" vuelve sin
leer. El modo del conteo sigue siendo por nombre. La cámara no se pide NUNCA por nombre:
`encender()` lo mira. Prueba: `test-contar-por-nombre`.

**El emparejamiento factura↔orden** va línea por línea y el primero que pide
un recibo se lo queda. `src/invoice-order-auto.js` decide una sola vez de
qué orden es cada factura y lo escribe como enlace, **sólo del ciclo
abierto**: los ciclos cerrados ya están bien y no se tocan. Eso fue
explícito.

---

## Los seis fallos que se repiten

Si algo se comporta raro, mira primero aquí. Todos han mordido ya, varias
veces:

1. **Lo mismo escrito en dos sitios.** Los márgenes de pantalla (×4), el
   catálogo de fondos (×2), el dibujado del logo (×4), la cabecera de
   producto (×2), el armado de facturas (×2), el gesto de las hojas (×6), el
   consumo semanal (×2). Siempre acaba igual: se toca una y las dos dejan de
   decir lo mismo. **Antes de copiar un bloque, sácalo a un módulo.**
2. **Un comentario que dice lo contrario del código.** El de "delegación" de
   `admin-panel.js`, el `:last-of-type` que quitaba un margen inexistente.
   Mandan a buscar la causa donde no está.
3. **Código debajo de un `return` temprano.** El pie de la lista de facturas
   vacía.
4. **Dos reglas CSS para el mismo selector.** `.cp-stage` tenía tres.
5. **Una afordancia que miente.** El asa que no arrastraba, la etiqueta
   "counted" sobre algo que no se contó.
6. **Un mensaje de error que adivina.** "Falta la tabla, corre la migración
   022" ante cualquier error que mencionara la tabla. La migración estaba
   corrida y el mensaje mandaba a correrla otra vez. **Di lo que pasó, no lo
   que supones.**

---

## Las pruebas

`npm test` · 285 suites · ~2630 comprobaciones. Tienen que pasar enteras.

**Se corren UNA vez, en la rama, antes de develop** (Axel, 2026-12-30: "solo
tienes que correr las pruebas una vez"). A main va lo mismo que ya pasó, sin
repetirlas: basta un diff que diga que el código es igual.

**Un test que no puede fallar no sirve.** Escribe el test, compruébalo
contra el código roto, y sólo entonces arréglalo. En esta sesión varios
mordieron de verdad y encontraron bugs que yo no había visto.

Lo que se prueba aquí no es que se vea bien, es **lo que no puede volver a
pasar**: que el pasado no se mueva, que un fallo no se disfrace de dato, que
un número no se calcule en dos sitios, que `on_hand` no lo escriba nadie más.

Los tests se registran a mano en el `scripts.test` de `package.json`.

---

## Herramientas de diagnóstico

En `tools/`, sólo lectura, se pegan en la consola del navegador.
**Cada vez que le pidas usar una, dale el código entero para pegar**, junto
con la llamada: él no tiene el repo abierto en el teléfono ni en el
navegador, y lo pidió así (2026-11-08). En Safari no hay `await` suelto
en la consola: la llamada va dentro de `(async () => { ... })();`.

- `diagnostico-waiting.js` → `await bsPorQue('CT-0207')` — por qué una orden
  dice "waiting"
- `forense.js` → `await bsCuando('Baileys')` — qué le pasó a un producto
- `existe.js` — si un producto está en la nube
- `por-que-se-acaba.js` → `await bsSeAcaba('Laboure')` — por qué un producto
  dice que se acaba: cada pieza de la cuenta y la fecha sin cada una
- `demanda.js` → `await bsDemanda()` / `bsDemanda('Laboure')` — de dónde sale
  la demanda semanal de cada producto (Pour·IQ o lo reciente de Toast),
  cuánto subió y si el salto es casualidad
- `cocteles.js` → `await bsCocteles()` — en qué recetas va cada producto
  (onzas, vendidos y onzas en 30 días), las líneas sin botella y lo que
  Toast vendió como cóctel sin receta
- `open-bar.js` → `await bsOpenBar()` — si lo que falta en los licores de
  la casa (conteos − Toast) sube con los invitados de open bar de cada
  semana ("Banquet Beverage"): base, botellas por invitado y r
  · `bsOpenBarDias()`: los días con open bar, tragos en Toast contra un día
  normal del mismo día de la semana (¿los tragos descontados entran?)
- `sin-botella.js` → `await bsSinBotella()` — lo que Toast vende y la cuenta
  del LIVE no resta de ninguna botella, con su motivo, y lo marcado "no es
  del inventario" con lo que vendió
- `bebidas.js` → `await bsBebidas()` / `bsBebidas(60, 'Margarita')` —
  TODO lo que Toast vendió de bebida, una fila por artículo y
  combinación de modificadores, con cómo la cuenta el LIVE (de qué
  botellas resta y cuántas onzas por trago, y por qué camino: receta,
  Liquor from Toast…) y lo que NO se resta con su motivo (la fuga).
  Cada combinación pasa por `toast-usage.calcular`, la cuenta del LIVE.
  Baja un CSV con todo (Axel, 2026-12-07)
- `toast.js` → `await bsToast('ping')` — qué contesta Toast (`ping`,
  `restaurant`, `menu`, `orders`, `drinks`, `wine`, `sales`), a través de `api/integrations.js`.
  `await bsToastVentas('liquor')` es el DINERO vendido hoy por categoría
  de venta (acción `sales`): bruto, descuentos, neto e impuesto, con los
  modificadores con precio aparte. Medido contra el informe de Toast
  (2026-11-10, al centavo): **el neto es Net sales, y los modificadores
  ya van dentro**; sumarlos los cuenta dos veces. La carga diaria guarda
  ese neto por fila en `toast_sales.net` (migración 034, corrida, con la
  historia de 91 días rehecha), con `sales_category` para partirlo.
  Lo mismo con botones, sin consola y desde el teléfono: Settings →
  Connections → *Toast · Developer tools* (`src/toast-panel.js`), con
  Ping, Sales y Drinks. No tiene botón para `sync`. La llamada y el
  copiar de los dos paneles viven en `src/dev-panel.js`.
  `drinks` resume un día entero de ventas por categoría, con modificadores,
  sin texto libre: es para ver cómo cuenta Toast los tragos.
  **`await bsToastHistoria(365)` NO es sólo lectura:** carga lo vendido día
  por día en `toast_sales` / `toast_sales_days` (acción `sync`, la única de
  Toast que escribe, y sólo esas dos tablas). Se salta lo ya cargado y se
  para en el primer error; `bsToastParar = true` la detiene
- `tripleseat.js` → `await bsTripleseat('ping')` — qué contesta TripleSeat
  (`ping`, `locations`, `events`, `bookings`, `search`, `menu`, `detalle`, `catalogo`), por la misma función.
  Lo mismo con botones, sin consola: Settings → Connections →
  *TripleSeat · Developer tools* (`src/tripleseat-panel.js`)
- `fiarse-live.js` → `await bsFiarseLive()` / `bsFiarseLive('Tito')` —
  cuánto fiarse del LIVE de cada producto: por ciclo de `live_expected`
  (desde el 2026-11-18 y de 72 h o más, sólo lo que Toast vende), lo
  usado de verdad (`start_count + arrived − counted`) contra lo que vio
  Toast, y si es de fiar (80–120 % todas las semanas), le faltan recetas
  o pour corto (siempre por debajo), receta o pour alto (siempre por
  encima) o va a saltos. Ordenado por lo que pesa en dinero; con un
  nombre, ciclo por ciclo con de qué tragos salió. La primera lectura fue
  el 2026-12-07; la siguiente, en Pendientes. Prueba: `test-fiarse-live`
- `ensayo-auto.js` → `await bsEnsayo()` — qué enlazaría el automático sin
  enlazarlo
- `fiestas-datos.js` → se pega y corre solo, luego `copy(bsFiestas)` — los
  datos crudos para medir el consumo de fiestas fuera de la app: día,
  invitados y tipo de barra de cada una (TripleSeat, sin nombres) y las
  botellas vendidas por producto y día (Toast, ~4 meses). Sólo en Crown
- `eventos.js` → `await bsEventos()` — cuántas botellas de más se lleva
  cada tipo de evento por cada 100 invitados, producto por producto: los
  eventos de ~90 días de TripleSeat (acción `eventos`: día, invitados,
  estado y paquete, sin nombres ni textos) y lo vendido en Toast. Cuentan
  TODOS los eventos con bar, también Consumption y Cash (Axel,
  2026-11-29: pagan como cualquier cliente, "pero son 80 o 100 invitados
  para los que sí necesito tener más alcohol"). Como en Crown hay algún
  evento casi todos los días, no se compara contra "un día sin eventos"
  (dejaba 14 días y todo en 0): es una REGRESIÓN por producto, lo vendido
  = lo normal de su día de la semana + Σ invitados de cada tipo × lo suyo,
  con su margen (dos errores estándar; "de fiar" si el número lo supera).
  Tipos: cada open bar por paquete, Consumption y Cash; un open bar con
  Consumption después va con su open bar; un tipo con menos de 3 días no
  se mide. Para pedir de más ANTES de un evento, no para el LIVE: Toast
  ya descuenta lo servido. **TripleSeat ignora `location_id` en la
  búsqueda** (devolvió las tres locaciones): la acción `eventos` filtra
  por la locación de cada evento (la de la búsqueda o, sin ella, la del
  detalle)

---

## Dónde nos quedamos · 2026-11-08

**Esta sección caduca.** Es lo que estaba en el aire el día de la fecha, no
historia. Si la fecha es vieja, créela a medias: comprueba contra el código
y el `git log` antes de actuar, y actualízala o bórrala. Lo de abajo
—"Pendientes conocidos"— sí es estable.

### Toast: de las ventas a botellas, para el inventario en vivo

**Lo que se busca:** dejar el CSV de MarginEdge y sacar las ventas de
Toast, convertidas a botellas. Y sobre eso, el "deberías tener" en vivo
y un correo cada mañana con lo que se va a acabar.

**Hecho y en producción:** *Wine from Toast* (`src/toast-wine.js`, la
tabla del escritorio y las tarjetas del teléfono). Y *Liquor from Toast*
(`src/toast-liquor.js`, sólo en el teléfono: Settings → Toast), con el
mismo motor (`src/toast-links.js`): en Toast el licor solo es la MARCA y
la medida la dice el grupo del menú (`DRINKS › Liquor › Vodka › UP/RX`).
Una fila por marca; la botella se guarda para todas sus medidas. **Los
pours son de cada restaurante** (Axel, 2026-11-13, opción A): Settings ›
Toast › *Pours* (`src/mobile-toast-pours.js`), una fila por cada medida
que ESA locación usa en Toast, guardadas en `location_settings.pours`
(migración 037) sólo si cambian; las de siempre (Single 1.5, Double
2.5, Up/Rocks 3, Shot 1.5, Mix 1.5, de la hoja de Axel) por defecto, y
"2oz"/"3oz" por su nombre. Viven en `src/toast-pours.js`. **Cambiar
una recalcula todo**, también lo ya emparejado: `toast-usage.js` lee
el pour al calcular, por la medida del grupo de Toast
(`medidaDeGrupo`, la regla de `lib/toast.js`); `pour_oz` de
`toast_item_links` queda de reserva. Una medida desconocida no se
guarda ni se cuenta: vacío sería "botella entera". Los cócteles y lo de Happy Hour van por receta (pendiente). Cada vino de Toast
apunta a un producto en `toast_item_links` (migración 027, corrida).
Crown tiene su `toast_restaurant_guid`; las demás locaciones no. Axel ya
emparejó todos los vinos de Crown. **Desde el 2026-11-12, Toast va por
locación:** cada una con su `locations.toast_restaurant_guid` (Will's &
Bill's: `02fb0d1b-5b41-4c7c-80eb-c9a5a06a9116`, la misma credencial lo
abre aunque no tenga "Restaurants: read"). `toast-links.js` manda el de
la locación abierta en cada llamada, `sync` carga el de su locación (con
el menú guardado por restaurante), y la carga diaria recorre todas las
locaciones enlazadas. `TOAST_RESTAURANT_GUID` de Vercel sigue siendo el
de por defecto (Crown) para el panel; el correo de la mañana ya no lo
usa (2026-11-15: sale para cada locación enlazada). Copa = 6 oz siempre; se venden
botellas. La lista de opciones es el inventario entero: casi nada tiene
categoría.

**Decidido con Axel, sin construir:**

- **El "deberías tener" en vivo** = contado + lo que llegó desde el
  conteo − lo vendido en Toast desde el conteo. Es un número aparte:
  **nunca se escribe en `on_hand`**, vuelve a empezar en cada conteo y
  va con "≈".
- **Lo que llegó** sale de `marginedge_invoice_lines` (`product_id`,
  `quantity`, `invoice_date`) → `marginedge_links` → producto. Para
  licor, Axel confirma que `quantity` son botellas, no cajas (la comida
  sí puede ser caja, pero no está en el inventario). Protección
  acordada: una línea que cueste por unidad mucho más que la botella
  (4× o más) se marca para revisar, no se suma a ciegas. El vino
  también se factura siempre por botella (Axel, 2026-11-08).
- **Cuándo se acaba:** desde lo que queda HOY (con las ventas reales),
  día por día hacia adelante con lo que se suele gastar CADA día de la
  semana, aprendido de Toast (mediana, para que un evento no lo
  infle). No dividir entre un promedio: una semana movida tiene que
  adelantar el aviso. Así lo pidió Axel.
- **Dónde se ve:**
  - Inventory, opción A: el número grande es el estimado ("≈3.1/4",
    "Out Sat"), con "● Live" al principio de la línea pequeña de abajo
    (opción 3 de la marca). Lo que no tiene datos en vivo (el licor sin
    receta, la cerveza) enseña lo contado, sin marca.
  - Ficha del producto: la cuenta línea por línea y la semana día por
    día, lo vendido contra lo que se suele gastar ese día.
  - Home: tarjeta "Running out", lo mismo que dirá el correo.
- **Comparación Toast vs MarginEdge del vino:** opción C (barras), con
  semanas viejas de `theoretical_sales`, sólo lectura. Axel no sabe si
  MarginEdge seguirá dando los CSV sin su báscula, y por eso se compara
  contra lo ya cargado.
- **Pantalla de ventas:** lo vendido cada día, y los promedios por día
  de la semana y por semana. Falta su diseño.

**La matemática del LIVE** (Axel, 2026-11-11; sustituye a "lo que llegó
sale de marginedge_invoice_lines" de arriba):

- `LIVE = contado + lo que llegó − lo vendido en Toast desde el conteo`.
- **Lo ordenado no cambia nunca.** Lo que cambia es CUÁNTO LLEGÓ de lo
  ordenado: hasta que se casa contra la factura, llegó lo ordenado; desde
  la factura, lo que dice la factura (corto, nada o de más).
- **Lo ordenado empieza a contar a la hora de entrega del proveedor**, una
  por proveedor y por locación, en Settings › Delivery (`delivery_day` y
  `delivery_time` de cada proveedor; ya construido y configurado a mano
  por Axel en cada locación, 2026-11-14). El pedido fija con ella su
  `arrives_at`, que es lo que lee `live-stock.js`. Crown: LOOP martes 7:00 AM (Axel lo recoge el lunes y el lunes
  está cerrado), Breakthru martes 4:00 PM, Southern miércoles 4:00 PM, Wine
  Merchant jueves 4:00 PM.
- **Una línea de factura sin pedido** también llegó: suma desde que entra
  la factura.
- **Una línea en cajas suma botellas** (Axel, 2026-11-22, Will's &
  Bill's: "Triage Vodka [case/12]", 45 a $66, que el LIVE sumaba como 45
  botellas; se reparten luego con transfers). La caja es de la LÍNEA, no
  del producto (MarginEdge factura la misma Triage en cajas y a $5.50 por
  botella): `order-receipts.botellasPorUnidad(vendor_item_name)` cree
  sólo un número pegado a "case"/"cs" ("case/12", "12/case", "case of
  12"); la cantidad × N y el precio ÷ N. Sin "case" en el nombre, el
  precio: si la línea cuesta a un 10 % de 6, 12 o 24 veces la botella del
  producto (`recibosDe(…, master)`), es esa caja ("Triage Blood Orange
  Vodka", 10 a $72 con la botella a $6.50 → 120); si no, no adivina. Lo
  que dice el nombre gana. El precio del PRODUCTO tiene que
  ser el de la botella: Triage a $66 (el de la caja) hacía las 540 valer
  $35 mil. Prueba: `test-factura-cajas`. La protección de "4× el precio
  de la botella → a revisar" sigue sin construir.
- **El precio de la factura también es por botella** (Axel, 2026-12-28:
  "el precio de las facturas es por case no por producto… no podemos
  aplicar ningún cambio de precios porque esos vienen incluidos").
  `calcularPrecios` leía `unit_price` en crudo y proponía Triage a $66 y
  $72. Ahora sale de `recibosDe`, como las cantidades. Y la caja ya no
  depende sólo del precio del inventario, que con los $72 aplicados la
  dejaba de ver: `order-receipts.leerCajas` recuerda cuántas trae cada
  EMPAQUE (`product_id` + `packaging_id`) por lo que digan las propias
  facturas: el nombre, el mismo producto facturado por botella, o el
  inventario. Nada se guarda. Prueba: `test-precios-por-caja`.
- **Un precio de factura que está mal se arregla UNA vez** (Axel,
  2026-12-28: ignorarlo "no lo arregla ni hace que desaparezca, ahí va a
  estar por siempre"; lámina "Arreglar un precio una sola vez", opción
  1). En la campana, en Review prices del escritorio, en la tarjeta de
  precios de Sent y en Settings › Prices, los que no cuadran (el doble o
  la mitad, o el nombre de otra botella suya) NO entran en "Update N
  prices": van aparte, `price-fix.js` dice qué cree que pasó y él lo
  confirma. Cuatro respuestas: varias botellas (sólo esta factura, o
  siempre), otra botella (o ninguna), la factura está mal, el precio está
  bien. Se guardan en `invoice_fixes` (migración 069, por
  `product_id` + `packaging_id`, y `order_id` si es una sola factura; no
  va en Realtime) y las lee `invoice-line-links.js`, así que las siguen
  los precios, el LIVE, Sent, Invoices, el enlace automático y el correo.
  Sin la tabla, la lista es la de siempre. Lo que muerde: "esta vez son
  4" no puede volverse "siempre" (Mr Boston: 4 × $5.99 capturado como 1 a
  $23.96 con el empaque de la botella suelta), y si lo guardado no se
  puede leer no se propone ningún precio. Prueba: `test-arreglar-precio`.
- **Antes de su hora de entrega, un pedido sigue en camino aunque ya
  tenga factura** (con lo que dice la factura). Hasta el 2026-11-19 la
  factura que entraba antes de la entrega lo hacía desaparecer: ni
  "viene" ni "llegó" (el Nino, "Nothing on the way" a las 3 PM con Wine
  Merchant a las 4). Prueba: "la factura llega antes que el pedido" en
  `test-live`.
- **Quick order:** antes de enviar pregunta si se añade al LIVE ya. Sí =
  cuenta desde ese momento (ya llegó, o viene un proveedor de emergencia);
  no = cuenta desde la siguiente entrega del proveedor. Después la factura
  manda, como en un pedido normal.
- **Cada pedido pertenece al ciclo en el que LLEGA, no en el que se
  colocó** (Axel, 2026-11-11, confirmado). Su fecha de llegada se fija al
  enviarlo: la siguiente entrega de su proveedor, o "ahora" en un quick
  order con sí. De ella cuelgan cuándo suma al LIVE, en qué ciclo sale
  como "ordered" (con una leyenda si se colocó en otro: "Placed Thu Nov 12
  · arrives Thu Nov 19") y a qué ciclo cuenta su gasto. Vale también para
  un pedido normal colocado tarde (Breakthru el miércoles, después de su
  entrega del martes, llega el martes siguiente). El conteo del domingo no
  lo incluye porque no estaba en la estantería: no se cuenta dos veces.
  **Cambiar el horario de un proveedor mueve lo que está en camino**
  (Axel, 2026-11-25: cambiarlo "no lo cambia en la tarjeta running out ni
  en la de pedidos", porque las dos leen el `arrives_at` del pedido). Al
  guardar en Settings › Delivery, los pedidos de ese proveedor que AÚN NO
  HAN LLEGADO se recalculan desde la hora en que se enviaron con el
  horario nuevo (`vendor-delivery.reprogramar`, la cuenta;
  `orders-cloud.reprogramarLlegadas`, la nube, la memoria y
  `ordersUpdated`), y el aviso dice cuántos. Lo que ya llegó, el quick
  order dado por llegado y un proveedor sin día no se tocan. Prueba:
  `test-reprogramar-entrega`.
- Sin pedido no hay nada que sumar, y lo contado sólo pasa a LIVE al
  descontar la primera venta.
- Ejemplo de Axel: contó 3 Tito's el domingo, ordenó 5 → martes 7 AM, 8 →
  miércoles con las ventas del martes, 7 → la factura dice que no llegó, 2.

**La tarjeta de "Do we have", L1** (Axel, 2026-12-09, lámina "Do we
have · like the new product screen", L1 ajustada): la botella GRANDE de
la pantalla de producto (`siluetaGrande`, con su etiqueta y la luz de su
nivel) a la izquierda; el nombre como antes, ×1.15 y en UN renglón con
"…" (el póster de la maqueta lo partía en dos: "no es necesario"); el
número en su caja con "On hand" en el borde y el lápiz. La semana, lo
verificado y "Tell the team it's low" van DENTRO de la tarjeta, a lo
ancho, en su naranja (en la primera maqueta el botón iba fuera, "se ve
como encimado"). `product-hero.html(r, { lista: true, … })`; las marcas
de la etiqueta comparten la regla de `.m-ed`. El escritorio la pinta
igual (sus estilos, generados). Prueba: el grupo L1 de
`test-busqueda-tarjetas`. **Tocar una abre una PANTALLA, F1** (el
mismo día, lámina "Do we have · the detail"): la ficha ya no es la hoja
que subía desde abajo sino la pantalla de producto de Inventory (`.m-ed
.m-edf`, dentro de Buscar, sin la barra de pestañas): la botella grande,
el nombre, On hand en su caja y cada bloque (Where it is, Transfers, Sold
in Toast, This product con sus semanas, Pour·IQ) en su caja con el rótulo
en el borde; una caja vacía no sale. Received y Add to order fijos abajo,
donde Delete y Save. El atrás de la banda vuelve a la lista. Es
`llenarFicha(…, { pantalla: true })`. Prueba: "la de búsqueda es una
PANTALLA" de `test-ficha-unificada`. **En el escritorio, la misma
pantalla en el panel derecho de Do we have** (Axel, el mismo día, lámina
"the product, on the desktop", P1: el mismo reparto, todo en una columna
como el teléfono): `desk-search.elegir` llama a `llenarFicha` con
`pantalla`, el panel RUEDA y Received / Add to order van abajo en LA
barra de cristal de los pies (`#dkbFicha .m-ed-acts`, en la lista de
desk-header.css) con el cristal de `.dki-cr` (la clase se la pone
desk-search; `#dkBuscar` entró en esas reglas). Las reglas de la botella
grande, las cajas y `.m-edf` se GENERAN bajo `#dkbFicha` (`aEd` y `aEdf`
de compartir-ficha.js); en desk-search.css sólo lo del panel (la botella
a 200 px). Al repintarse la misma ficha (Apply, Received) no vuelve
arriba. El panel de Inventory (`#dkiPanel`) sigue con la ficha sin
`pantalla`. Prueba: el bloque P1 del grupo 3 de
`test-buscador-escritorio`.

**La semana en la tarjeta de "Do we have"** (Axel, 2026-11-13, opción
A sobre lámina): lo que tiene "Live" lleva una línea con lo que quedaba
al final de cada día desde el conteo, cada punto con su número y hoy
relleno, en el color de la tarjeta. Sólo con Live y sólo en esa lista
(`product-hero.html(r, { semana: true })`); la ficha no. Los datos son
los del LIVE (`live-cache.semana` → `live-stock.diaADia`: lo contado,
las llegadas por su día y lo vendido por día), así que el último punto
ES el número grande. Compacta a propósito ("que las tarjetas no crezcan
demasiado"): 48 px de gráfica, unos 105 px más por tarjeta; con más de
ocho días, los ocho últimos y "Since …". Prueba: `test-semana-tarjeta`.

**Cargar hoy a mano desde Toast** (2026-11-13, sobre lámina).
Es el botón **Sync** de la mini tarjeta "Sold" del Home, donde estaba
Report (el reporte sigue en *Full report* de la tarjeta grande).
`BarStockToastSales.sincronizarHoy()` llama a `sync` con el día de
hoy y avisa `toastSalesUpdated`: toast-sales olvida lo leído y
live-cache rehace el LIVE. Con ventas, la tarjeta dice "Sold today"
con la hora del sync **bajo el título** (Axel: no bajo la cifra); sin
ventas sigue ayer con "no sales yet"; si falla, ámbar, "Sync failed",
Retry y un aviso con lo que dijo el servidor. La tarjeta grande y sus
hojas enseñan hoy como "Today", con "So far today" en vez de un %
(`semanaConHoy`); `resumir().semana` sigue acabando AYER porque el
correo toma su último día como "ayer". No cuenta doble: `sync` borra
el día y lo vuelve a escribir, y la carga de la madrugada rehace los
días `closed: false`. `run-out.js` ya resta lo vendido hoy del día 0.
El invitado no ve el botón (el servidor se lo niega igual).
**Sold contra el año pasado** (Axel, 2026-12-16, lámina "Sold on the
Home · vs last year", C): la línea de Sold dice lo de siempre (ayer contra
un día normal; hoy, "so far today") y, al TOCARLA, contra el mismo día del
año pasado ("↗ 34% vs 2025"; hoy, hasta la hora de su Sync con las horas
de `totals`). Dos puntos debajo dicen cuál se ve, colgados en el margen del
botón: la tarjeta no crece. Lo elegido se recuerda en el equipo
(`localStorage`, `bs-sold-vs`). Teléfono y escritorio (es la misma cifra,
`engancharVs`). **Sold es licor y vino SIN el open bar** (toast-sales:
/liquor/ o /wine/ en la categoría), así que lo del año pasado se suma con
esa regla sobre `totals` (`ventas-ano.soldDe`; medido en Crown, cuadra al
centavo con `toast_sales`), no con el Liquor & wine de Year. La pareja
(`ventas-ano.pareja`): el mismo día de la semana 52 semanas antes, salvo
**los festivos, que van contra su festivo** (Axel: "deberían compararse con
el holiday del año pasado"; Año Nuevo, San Valentín, San Patricio, Pascua,
Mother's y Father's Day, Memorial, 4 de julio, Labor Day, Halloween,
Thanksgiving y su víspera, Nochebuena, Navidad y Nochevieja), y un día
normal cuya pareja fue un festivo va contra la semana de antes (371 días).
Sólo se leen los dos días pareja (`leerSold`). Sin el día del año pasado
cargado y cerrado, o sin "Money" (botellas), la línea de siempre sin
puntos. Pruebas: el grupo del año pasado de `test-home-cifras` y los de
Sold de `test-ventas-ano`.

**"On the shelf" del Home lleva las botellas** bajo el título (Axel,
2026-11-13): "≈1,204 bottles" con LIVE, lo contado sin "≈" si no. Es la
suma del número de cada producto (`live-cache.botellas()`, con
`cuanto()`), así que cuadra con Inventory. Todo el inventario es licor y
vino ("no tenemos cerveza ni kegs"): sumar unidades es sumar botellas.
Se descartó "−$X vs count": el estante es contado + llegó − vendido, y
compararlo con el conteo mezclaba las dos cosas.

**El orden del carrusel del Home sigue la semana** (Axel, 2026-11-13,
`src/home-orden.js`): desde el domingo a las 4:00 PM de Nueva York hasta
que se cierra un conteo (`resetAt` en o después de ese corte), el ciclo
primero; cerrado, las órdenes; colocadas (o si no salió ninguna), Running
out el resto de la semana; sin nada que se acabe, el ciclo. Un conteo
hecho el lunes cuenta igual. Un conteo a medias va delante de eso. La
tarjeta de update ya no está en el carrusel (Axel, 2026-11-17): la
versión y "Update now" viven sólo en More (`version-center.js`).
Prueba: `test-home-orden` y `test-tarjeta-version`.

**La tarjeta de Toast va por semanas de lunes a domingo** (Axel,
2026-11-14, opción B): las siete barras son una
semana de calendario (la de Toast), con ‹ › para ir a las anteriores
(hasta donde haya ventas cargadas, ~13 semanas) y en medio la semana y su
total, que se toca (control SIN cristal, un carril oscuro como la
primera lámina: fue de cristal y Axel lo quitó; elegida la semana, el
centro en azul sólido), y pone la semana entera en el número grande, con su
licor y vino, lo más vendido de la semana y su "vs usual" (la mediana de
las semanas ENTERAS anteriores). Se sigue viendo un día al tocar una
barra. Lo que aún no llega de la semana de hoy, apagado. Abre en hoy si
el Sync trajo ventas, si no en ayer (un lunes, el domingo de la semana
anterior). Los números son `toast-sales.semanaCal()`: los mismos días de
`resumir` (`V.dia`) y el total, su suma. Ojo: en lo que devuelve
`ahora()`, `V.hoy` es la ENTRADA de hoy y la fecha es `V.base.hoy`.
`resumir().semana` (los siete días hasta ayer) sigue igual para el correo.
Las hojas (*All products* / *Full report*) abren en la misma semana y en
lo elegido, con la pastilla *Week* primero.

**Cuándo sale la marca "Live"** (Axel, 2026-11-08): durante un conteo
activo se enseña lo contado, sin marca. Al cerrar el conteo todo vuelve
a cero: el número es lo contado y NO lleva "Live". La marca aparece con
el primer movimiento después del conteo, la primera venta de Toast o la
primera factura recibida, lo que llegue antes. Una tarjeta con "Live"
tiene que tener algo restado o sumado detrás; si no, es una afordancia
que miente.

**El orden acordado:**
1. Guardar las ventas diarias de Toast, con la historia hacia atrás.
   Migración 028 corrida (`toast_sales`, `toast_sales_days`). Toast
   contesta al menos un año atrás (comprobado: 2025-11-01; su documentación
   no pone límite). Se guarda lo
   que dijo Toast, sólo bebida, sin texto libre; las botellas se
   calculan al leer. Acción `sync` en `lib/toast.js` y
   `bsToastHistoria` en `tools/toast.js`. Cargados 90 días (Axel
   preguntó si hacía falta un año: para la mediana por día de la semana
   bastan ~13 semanas, y lo viejo tiene otro menú). La carga diaria la
   hace Vercel (`lib/toast-cron.js`, dos llamadas en `vercel.json`, un
   día por llamada por el tope de 10 s); necesita `CRON_SECRET` en
   Vercel o no corre. "Beverage" en Toast es sin alcohol y se queda
   fuera; "Banquet Beverage" se guarda pero es el paquete de open bar
   por persona y no se puede pasar a botellas.
2. La comparación C.
3. La pantalla de ventas: primero el diseño.
4. El "deberías tener" en Inventory, la ficha y el Home.
   **La suma espera al inventario** (2026-12-26): el tamaño de cada
   botella sale de `state.master` y sin él todo cuenta como 750 ml. En un
   teléfono recién estrenado la tarjeta sumaba antes de que llegara (411.7
   en vez de 344.1) y `cerrarPendientes` llegó a guardar así la semana del
   15 al 22 nov de Crown en `live_expected` (final: no se mueve sola).
   `ventasDesde` espera ahora al aviso `inventoryUpdated`; si no llega, da
   error y no un número. Prueba: `test-toast-tamanos`.
5. Recetas y licor: Tito's va casi todo en cócteles, sin recetas no hay
   estimado. Faltan de Axel las recetas y los pours (Single, Double,
   3oz, UP/RX).
   **Escribirlas desde la app (2026-11-12, opción A):** Settings › Toast
   › Recipes. "+ New recipe" (de cero), Edit en cada tarjeta (onzas de
   0.25 en 0.25, borrar con dos toques), y la pestaña *From Toast*: lo
   que Toast vendió en 30 días como cóctel (categoría Liquor, o colgado
   de un grupo "Cocktails" en cualquier categoría —la Mimosa es Wine y no
   salía, 2026-11-19—, fuera del grupo "Liquor", que es el licor solo)
   sin receta, con *Write recipe*,
   *Same as…* (añade el nombre a `also`) y *Not a drink* (fila
   `ignored` en `toast_item_links`; lo marcado sale al final de From
   Toast, "Not drinks · N", con *Restore*, que borra esa fila —opción A,
   2026-11-13, tras marcar varios por accidente—; se distingue del "Not
   in inventory" de Liquor from Toast porque no cuelga de un grupo
   "Liquor"). Una receta que Toast no vende con
   su nombre lleva "Not in Toast · Match": emparejar cambia
   `toast_name` y guarda el tuyo en `name`. Migración 036 (`name`,
   `also`). Los datos en `src/toast-recipes.js`, la pantalla en
   `src/mobile-toast-recipes.js`; la prueba, `test-recetas-editar`.
   **`pending` sólo vale sin líneas** (2026-12-07): la 029 marcó lo que
   no venía en la hoja ("Not on the sheet.") y guardar las líneas no lo
   quitaba; el Bloody Mary y la Margarita, ya escritos, seguían "Recipe
   missing" y fuera del LIVE (toast-usage mira `pendiente` antes que las
   líneas). Ahora con líneas manda lo escrito al leer, y guardar con
   líneas pone `pending` a null. Grupo 3b.
   **El licor del cliente sale de la CASA** (Axel, 2026-12-08, lámina
   "Recipes · three changes", cambio 1 con sus dos opciones: "una
   pantalla con las botellas de la casa"): Toast vende la Orange Crush,
   el Bloody Mary y la Margarita sin decir qué licor llevan, y "Customer's
   choice" no restaba nada (216 tragos en 30 días en Crown). Settings ›
   Toast › *House spirits* (`src/mobile-toast-house.js`): una botella de
   la casa por tipo (vodka, tequila, gin, rum, bourbon, whiskey), en
   `location_settings.house_spirits` (migración 052, la corre Axel; sin
   ella, la pantalla lo dice y el LIVE sigue como antes). En la receta,
   la línea del licor del cliente de un CÓCTEL dice su tipo, guardado en
   su `label` ("Tequila"; sin otra columna), y puede llevar su botella
   propia en `item_name` ("only this drink": la Orange Crush con Triage
   Blood Orange). El orden en `toast-usage.calcular`: la marca de Toast,
   la propia de la línea, la de la casa de su tipo; sin ninguna, "No
   house bottle", sin inventar. En un modificador (Martini) la pone
   Toast, como siempre. Lo que falta (`porElegir`) cuenta el cóctel sin
   botella para su licor. La casa NO sigue a un renombre (la 038 no la
   conoce): la pantalla dice "Not in the inventory anymore". Los datos,
   `src/toast-house.js`. Prueba: `test-licor-casa`. **"Only this drink"
   no se podía guardar hasta la migración 061** (2026-12-16, el Bloody
   Mary): la 029 tenía en la base `check (not (chosen and item_name is
   not null))` y la 052 no la quitó; el Supabase de mentira de las
   pruebas no tiene esa regla y no lo vio.
6. El correo de la mañana. Resend ya está; la tarea diaria tiene que
   caber en una función de `api/` que ya exista (están las 12).
   **Diseño acordado (Axel, 2026-11-12, sobre lámina; sin construir):**
   el molde de `lib/email-shell.js` (el del correo de órdenes), con el
   orden de la opción A y una o dos frases en palabras encima de cada
   bloque: ni lista seca ni carta. Las frases salen de plantillas que
   eligen los números, no de una IA: nunca dicen nada que los datos no
   digan. Secciones: el saludo con una línea del día; *Yesterday* (Net
   de Toast en dinero —total, licor con cócteles, vino— y luego en
   botellas, cada uno contra lo de siempre de ese día de la semana, y lo
   más vendido); *Needs attention today* (lo que se acaba hoy) y *Later
   this week* (lo que se acaba antes del domingo). "What stood out" se
   quitó: le sobraba. Un día sin nada urgente, la sección no sale.
   **Cuánto pedir:** cada producto que se acaba lleva su "Order N":
   lo que se suele vender cada día desde hoy **hasta el domingo,
   incluidas todas sus ventas**, menos lo que queda y lo que ya viene,
   redondeado hacia arriba. Se acaba el miércoles → pide más; el sábado
   → pide menos. **No hasta la siguiente entrega del proveedor:** a
   mitad de semana ningún proveedor vuelve a entregar, así que lo que
   falta se busca igual o parecido en LOOP, que se recoge al momento
   (Axel). Sin la etiqueta "from LOOP" (Axel la descartó), y "Won't
   make it to Sunday" es UNA sección: se acaba hoy y no llega al domingo
   juntos, por el día en que se acaba.
   **Construido (2026-11-12), sólo a mano:** Settings › Toast › *Morning
   email* (`src/morning-report.js`) reúne los números con los mismos
   módulos del Home (`toast-sales.js`, `run-out.js` y su `cuantoPedir`),
   enseña la vista y "Send to me" lo manda con "[Test]" en el asunto.
   Las frases y el HTML los escribe `lib/morning-report.js`, por
   `api/integrations.js?provider=report` (`preview` / `send`), y se
   manda al correo de la sesión ("Send to me", con "[Test]") o, con
   "Send to the list" (dos toques), a la lista de Settings › Emails ›
   *Morning email recipients* (`location_settings.morning_recipients`,
   migración 035, corrida), que el servidor lee de la base: nunca acepta
   destinatarios de la petición.
   Si no se sabe qué se acaba (conteo a medias, poca historia, un
   fallo), lo dice en vez de "nothing runs out".
   **Automático (2026-11-12), sólo para Axel:** Vercel lo llama cada día
   a las 13 UTC (`vercel.json`; Hobby lo dispara dentro de esa hora: 8–9
   AM en Nueva York en invierno, 9–10 en verano), después de las cargas
   de Toast, y va **sólo al reply-to** de cada locación enlazada a
   Toast (Settings › Emails), cada una con sus números (2026-11-15, para
   Will's & Bill's; antes sólo Crown). Una sin reply-to se salta y la
   respuesta dice cuál; las demás salen igual. Si ayer está cargado y no tuvo
   ni una venta (el lunes cerrado), no sale correo (2026-11-17); sin
   cargar, sí: un lunes abierto por un evento tiene ventas y sale.
   **El del lunes es el resumen de la semana** (2026-11-17, sobre
   lámina): sustituye al de cada día. La semana pasada de lunes a
   domingo (`semanaCal(V, 1)`, con su "vs usual"), el domingo en su caja
   ("Yesterday · Sunday"), lo más vendido, lo que suele dar esta semana
   día por día (lo de siempre de cada día; cero es "closed") y lo que no
   llega al domingo. `datos()` lo reúne el lunes, o con `{ semanal: true }`
   desde Weekly en Settings (abajo).
   Lo escribe `armarSemana` de `lib/morning-report.js`.
   **Pour·IQ** va también en el del lunes (Axel, 2026-11-29, bloque 8 de
   la lámina "more messages for the body"): los pares pendientes con la
   regla de la portada (`focus-stats`: activo y con ajuste), cada uno con
   el par al que lo llevaría su Apply (`par-paso.propuesta`, de 1, 2 o 3, no el
   óptimo) y lo que usa a la semana. Lo reúne `pourIq()` de
   src/morning-report.js; el servidor carga `product-weeks` para eso.
   **Las facturas desde ayer** van al FINAL del de cada día, tras lo que
   se acaba (bloque 4; Axel quitó el trago que destacaba, bloque 10, el
   mismo día que lo pidió): las que
   MarginEdge registró ayer (`created_date`; sin ella, su fecha), y
   anteayer también si el correo de ayer no salió (anteayer cerrado).
   Cada una con su orden y lo que dice el reparto de Sent y del LIVE
   ("2 short · Tito's 6 of 8", All in, No order), con la MISMA lectura y
   el mismo reparto (`order-receipts.resumenFacturas` sobre `repartir`,
   que marca en cada recibo la orden que se lo llevó;
   `live-stock.inicioReparto`). Sólo lee: el enlace automático lo sigue
   escribiendo Sent. Al pie, el último sync de MarginEdge: el sync es a
   mano, y lo que se sincroniza después de su día no sale en ningún
   correo. Prueba: `test-correo-facturas`.
   **El asunto es D1** (Axel, 2026-11-29, lámina "Subject D"): sin la
   locación (ya es el remitente), el semáforo primero y ayer después.
   🔴 algo se acaba hoy ("🔴 2 out today · Sat $4,812 ↗12%"; con lo de
   después, "🔴 2 out today, 3 more by Sun · Sat $4,812", sin flecha), 🟠
   no llega al domingo ("3 running out"), 🟢 "All good", ⏳ conteo a
   medias, ⚪ "No forecast today"; el domingo "won't last today". Ayer,
   "on pace" a menos de un 10 %, "closed" o "sales not in yet". El
   lunes: "📊 Week $28,410 ↗4% · 🟠 2 running out" ("so far (5 of 7
   days)" a medio cargar). Sin el 🧮 del conteo, que era opcional.
   `semaforo`, `asuntoDia` y `asuntoSemana` en lib/morning-report.js.
   **Live vs count** va dentro (2026-11-17, "que sugiera qué estuvo
   mal"): del último ciclo de `live_expected` cerrado desde el lunes de
   la semana pasada, lo que se alejó (la regla de Finish count, que vive
   en `src/live-diagnostico.js` y `live-expected.js` usa) con "Less/More
   than expected" y "What it could be", por la tabla de
   `docs/plan-esperado.md`: caja justa (6/12) sin factura, una semana que
   deshace la anterior (error al contar), la misma parte de lo vendido
   2+ semanas (receta o pour, con cuánto más o menos se usa; "very
   likely" desde 3), cuadraba 3 semanas y falta (merma); si no, "too
   early to tell". El ciclo no guarda de qué tragos salió cada botella:
   no se dice "va en cócteles". Lo vendido sin receta se dice del ciclo,
   sin colgárselo a un producto. Prueba: `test-live-diagnostico`.
   **A quién (2026-11-17, lámina B):** el automático va al reply-to y a
   la lista *Morning email recipients* ("Every morning"), sin repetir
   (`partirLista`, la regla de leerla). En Settings › Toast › Morning
   email: Daily | Weekly arriba (la vista cambia; un lunes abre en
   Weekly), "Send a test" (al reply-to, "[Test]") y "Send to…": una hoja
   con la lista puesta, quitar y añadir correos, que MANDA ese correo una
   vez y no guarda. La lista de cada mañana es la fila "Every morning"
   (`#mrCada`, con quién: "gm, bar + reply-to"), cuya hoja SÓLO guarda
   (Axel, 2026-11-29, lámina B: "agregar destinatarios sin enviarles una
   copia"; antes guardar iba atado a mandar con un interruptor). Las dos
   hojas son una (`hojaCorreos`). Guarda con lo de la locación releído
   justo antes. `para: 'otros'` es lo único que acepta direcciones de la
   petición: con `ajustes_locacion`, válidas y 10 como mucho, sin
   "[Test]". `lib/morning-cron.js`
   corre en el servidor **los mismos archivos de `src/`** (vm, con un
   `window` de mentira) y llama a `BarStockMorningReport.datos()`: un
   solo cálculo. No carga `inventory-cloud.js` (trae los borrados);
   `state.master` sale de `inventory_items` con `src/inventory-row.js`,
   la conversión que usa la app. `vercel.json` le pone a
   `api/integrations.js` `includeFiles: src/**` (se leen al correr, no
   con `require`, y sin eso Vercel no los empaqueta) y `maxDuration: 60`.
   La llave la exige `cronAutorizado()` de `lib/integracion.js`, la
   misma de la carga de Toast.

**El pie de una factura dice la regla de verdad** (Axel, 2026-12-05,
lámina "three visible errors", 2A; decía "purchase units" y que el stock
salía del "confirmed packaging", que nada confirma): "A line that says
"case/12", or costs what a case does, counts as bottles in Live.
Anything else counts as written." Y la línea en cajas enseña sus
botellas con la MISMA regla del LIVE (`order-receipts.botellasPorUnidad`):
"45 cs" y debajo "540 btl". Teléfono y escritorio (es la misma
pantalla). Prueba: "Invoices: el pie" de `test-detalle-banda`.

### Roles y permisos (2026-11-13, lámina 3A)

Settings › People (`src/mobile-bartenders.js`, el nombre se quedó por el
orden de carga): Owner, Manager, Bartender y los roles que Axel cree,
**todos con nombre y PIN**, el mismo rol en todas sus locaciones, y por
persona las excepciones ("aun cuando tengan el rol de manager pueda yo
quitarle acceso a ciertas funciones"): la ficha enseña TODOS los permisos
con su interruptor, lo quitado sólo a ella en ámbar ("Off for …") y lo
que el rol no da, apagado y "Not in …", que se le puede dar a ella.

- **El catálogo y la cuenta viven en `src/permisos.js`** (navegador y
  servidor, como `bartender-id.js`): 15 permisos; lo que puede una
  persona = su rol + lo añadido a ella − lo quitado a ella (`on` y
  `off` en `app_metadata`). Lo añadido es del 2026-11-22: "debo poder
  darle acceso a lo que yo quiera a quien yo quiera aunque su rol sea
  barrendero"; hasta entonces lo que el rol no daba salía gris y quieto.
  En la ficha, "Added for …" en verde junto a "Not in Manager"; en la
  lista, "N added". Cambiar de rol borra las dos listas. `dePin()` dice quién es persona de
  PIN, una sola regla para la app y el servidor.
- **Los roles en la tabla `roles`** (migración 039): nombre y permisos.
  Sólo lectura con la llave pública; la escribe el servidor. Owner no
  está: el rol da todo, fijo. Pero a cada Owner se le pueden quitar
  permisos como a un Manager (2026-11-17, "mientras aprenden"), y sólo
  otro Owner (o Axel) toca sus excepciones.
- **De cada persona, en `app_metadata`** (sólo el servidor): `role`,
  `off` y `perms` ya calculados. Cambiar un rol se lo recalcula a quien lo
  tiene; llega con su próxima sesión (una hora como mucho).
- **Un usuario de correo sin rol** (Axel, y los de antes) lo puede todo,
  como siempre, y un rol viejo que no salió de aquí (`staff`) también.
  Pero NO administra gente: `api/admin.js` sólo deja People a Axel o a
  quien tenga "People and roles"; los roles y el Owner, sólo un Owner.
  Nadie se cambia a sí mismo.
- **Qué se cumple y qué no** (hablado con Axel): un permiso apagado
  esconde sus botones (`html.bs-sin-<permiso>`, bloque al final de
  `mobile-app.css`), y el servidor niega lo que pasa por él (People,
  `sync`, `send`). El candado de escrituras de `guest.js` es sólo para
  quien no puede hacer nada más que recetas. Un candado por permiso
  necesita RLS por usuario: Fase 0.
- **"Money"** (`ver_dinero`; Axel, 2026-12-03, lámina "Money · when it's
  off", A: botellas en vez de dólares, "el dinero que sí pueden ver sería
  cuánto cuesta una botella y el on the shelf"). Se construyó por
  pasos y, entero, dejó de ser "Soon" en People (2026-12-04: `PRONTO` de
  mobile-bartenders vacío); ya se apaga como cualquier otro. El rol
  Bartender guardado en `roles` LO TIENE encendido: nada cambia hasta que
  Axel lo apague en People › Bartender. **Paso 1 (hecho): el
  Home y la tarjeta de Toast**, teléfono y escritorio (es la misma
  cuenta): Sold en botellas ("186 btl", su % contra lo normal en
  botellas), Spent tapado con el candado (no tiene versión en botellas),
  On the shelf igual, y la tarjeta de Toast sin Bottles | $ ni Full
  report. La regla es `veDinero()` de mobile-home. **Paso 2 (hecho): la
  pantalla Toast del teléfono y Sales del escritorio**, sólo botellas:
  sin la pestaña Money ni el cambio a Money (pedida en dinero, abre en
  botellas), y las cifras en botellas (teléfono: botellas, el mejor día
  y cuántos productos, o en un día cuántos productos y su parte de la
  semana; escritorio: botellas, productos y el mejor día, `.dks-c3`).
  Week sin el neto. La regla, `veDinero` de mobile-sales (la usa
  desk-sales). **Paso 3 (hecho): Locations** (Axel: "solo muestren la
  locacion, no tarjetas de ningun tipo"): la pantalla del teléfono y la
  ventana del escritorio sólo dicen qué locaciones hay (logo, nombre, "You
  are here") y abren una; ni ventas, ni la semana, ni Sync, ni eventos, y
  no se leen. La regla, `veDin` del controlador de mobile-cambiar-locacion.
  **Paso 4 (hecho): Live vs count** en botellas: la cifra del Home del
  escritorio ("−6.4 btl", `cortoB`/`sobraB` de live-diagnostico) y Finish
  count (las filas sin su dinero, "−11.5 btl this week", y "Check the
  order" con sus botellas en vez de "~$"). **Paso 5 (hecho): Counts**,
  escritorio y teléfono: Live vs count, la cascada ("Where the bottles
  went"), lo corto y lo de más y semana tras semana en botellas; la tabla
  sin la columna $ (`.sin-din`) y sin ordenar por dinero. "On the shelf"
  sigue en dólares (Axel: ése sí lo pueden ver). Cada cifra de dinero de
  count-report lleva su gemela en botellas (`cortoB`, `cascadaB`,
  `botCorto`…) y la regla (`veDinero`, `val`, `cant`) vive ahí para las dos
  pantallas. **Paso 6 (hecho): Orders › Open**, teléfono y escritorio
  (Axel, 2026-12-03: "solo botellas en la orden"): el total de cada
  proveedor, el de la columna y el pie del escritorio, la banda y la
  revisión en botellas ("15 btl"), y la confirmación sin el dinero; cada
  línea conserva su precio por botella ("$26 each") y pierde su total. La
  regla y la cifra, `veDinero` y `totalDe` de mobile-orders (las usa
  desk-orders). **Paso 7 (hecho): Quick order**, el del teléfono y Q-O
  del escritorio (que es también la orden de To buy; To buy no enseña
  dinero): el total del pie en botellas, cada línea con su precio por
  botella y sin su importe (en Q-O el campo del precio se queda), y lo
  guardado sin el dinero. La regla, `veDinero` de mobile-quick (la usa
  desk-quick). **Paso 8 (hecho): Sent**, teléfono y escritorio: sin el
  importe de cada orden ni de cada mes, "This cycle · N orders", la tira
  en botellas (received, ordered, lines), las líneas sin "Received $"
  (`.m-hlist.sin-din`), lo corto en botellas y, en el escritorio, sin
  Spent this cycle (no tiene versión en botellas). Los precios que
  cambiaron en la factura (por botella) se quedan. La regla, `veDinero` de
  mobile-history (la usa desk-sent). Sin tocar: Compare to previous y el
  JPG / CSV de la orden (lo de antes, place-order). **Paso 9 (hecho):
  Invoices**, teléfono y escritorio (es la misma pantalla): sin el total de
  cada factura, de cada ciclo ni de "This cycle", sin el subtotal de las
  órdenes al enlazar, las cifras de arriba sin "total" (quedan líneas y
  unidades) y cada línea sólo con su precio por botella ("$22.99 ea"). La
  regla, `veDinero` de mobile-invoices. **Paso 10 (hecho): las tarjetas
  de órdenes del Home**: "Orders waiting" (teléfono y escritorio, con su
  dibujo o en plantilla) sin un dólar, sus botellas y sus líneas; "Orders
  placed" del escritorio, cada orden sin su dinero y el pie en botellas
  ("3 orders · 42 btl"). **Paso 11 (hecho): la pestaña MarginEdge del
  Home** (Axel, 2026-12-04: "tapada con el candado"), toda dinero (lo
  facturado por día y por proveedor): la misma tarjeta con su logo y su
  alto, y debajo el candado con `rotuloTapa()` (`.m-tj-tapa`); ni una cifra
  llega a la página. Sólo el teléfono la pinta. El correo de la mañana va
  a direcciones, no a personas: no lo cubre. Pruebas: el último grupo de
  `test-home-secciones` y de `test-ventas-lista`, el 6 de
  `test-sales-escritorio`, el 9 de `test-cambiar-locacion`, "sin Money" de
  `test-cierre-conteo` y de `test-home-escritorio`, el resumen de
  `test-live-diagnostico`, el 5 de `test-counts-escritorio` y de
  `test-counts-telefono`, las botellas de `test-count-report`, "sin
  Money" de `test-orders-screen`, el 10 de `test-orders-escritorio`, "sin
  Money" de `test-quick-movil`, el grupo 2 de `test-quick-escritorio` y el
  8 de `test-sent-escritorio`, "sin Money" de `test-facturas` y de
  `test-tarjeta-ordenes` y el 7f de `test-home-escritorio`.
- **"Orders and invoices"** (`ver_ordenes`; Axel, 2026-12-03, lámina
  "Orders and invoices · when it's off", B, al ver a Beth con el
  interruptor gris: lo tenía, el gris mentía). Sin él, Orders se queda
  con lo que viene, To buy y Open: Sent e Invoices se van (las pestañas
  del teléfono, las vistas y la barra lateral del escritorio; pedirlas,
  la campana incluida, cae en Open). Del Home se va la pestaña MarginEdge,
  y Sold y Spent this cycle se quedan en su sitio TAPADOS, con un candado
  y "Not in bartender mode" ("Not in your access" fuera de ese modo: a un
  Manager no se le dice bartender), sin su número ni su botón en la
  página (`cifraTapada` de mobile-home; el escritorio pinta la misma).
  La regla es UNA por archivo, `veOrdenes()` (BarStockGuest.puede). El
  rol Bartender guardado en `roles` LO TIENE encendido: hasta que Axel lo
  apague en People › Bartender, nada cambia. Pruebas: el último grupo de
  `test-home-secciones` y de `test-to-buy`, el 4 de
  `test-orders-escritorio` y "Orders and invoices" de `test-bartenders`.
- **Al abrir con la sesión guardada no se ve el login** (Axel,
  2026-12-14: salía uno o dos segundos, a veces con el teclado, y alguna
  vez tanto que empezaba a escribir y entraba sola). El login se pinta
  desde el primer fotograma a propósito, y auth.js lo quitaba en el
  `load` (que espera a todo) y tras preguntarle a Supabase. Ahora el
  `<head>` pone `html.auth-revisando` si hay una sesión `sb-…-auth-token`
  en el equipo (no desde `?reset=1`; tope 12 s): `#authOverlay` va en
  `display:none` (iOS no ve el campo ni abre el teclado) y se ve sólo el
  fondo (`#bgLayer` visible). auth.js le pregunta a Supabase (getUser, la
  misma) al cargarse, no en el `load`; `showOverlay`/`hideOverlay` quitan
  la clase. Pasado el corte de medianoche la app no asoma: `vigilarCorte`
  dice si cerró. Prueba: `test-login-al-abrir`.
- **Los dos logos del login** (Axel, 2027-01-02: "el login debe tener ambos
  logos"; lámina "Login y emails de HouStock", la 1): BarStock y HouStock
  lado a lado con una raya en medio, los dos del mismo tamaño y encogiendo
  juntos en un teléfono angosto; en pantalla grande, uno arriba del otro
  (esa parte mide 220px). Salen siempre, también en `/houstock`. La tarjeta
  se centra con `margin:auto` y no con `align-items`: Sign up es más alto que
  el teléfono y los logos quedaban cortados arriba, sin poder subir hasta
  ellos. Prueba: `test-login-cristal`.
- **El login** (2026-11-13, opción A): arriba de la tarjeta, antes del
  título, las pestañas "Email | PIN" (`src/pin-login.js`). Sin
  "Bartender" en ningún sitio: con PIN entra cualquiera. En Sign up y
  Reset password no salen (`html.auth-no-login`, lo pone `auth.js`).
- **Pausar el acceso sin borrar** (2026-11-15, opción A sobre lámina;
  login opción 1): "Access · Can sign in", arriba de la ficha.
  `setPerson { pausar }` bloquea en Supabase (`ban_duration`, 100 años;
  `'none'` lo quita) y guarda quién y cuándo en `app_metadata.pausa`;
  nada más cambia, y el mismo PIN vuelve a funcionar. La app abierta
  pierde la sesión al renovarla (una hora como mucho). En el login,
  `auth.js` ve `user_banned` y `pin-login.pausado(nombre)` pone la
  tarjeta "Hi Leo, your access is paused" en lugar del teclado.
  **Supabase mira el bloqueo ANTES que la contraseña**: la tarjeta sale
  con cualquier PIN para ese nombre (comprobado en `token.go` de
  supabase/auth). Nadie se pausa a sí mismo; a un Owner, sólo otro.
- **Alta sin PIN** (2026-11-16, opción C sobre lámina): en Add person,
  "They set it" (de entrada) o "Set it now". Sin PIN, la cuenta nace con
  una contraseña al azar y `app_metadata.alta` (huella sha256 con el id,
  24 h, 5 intentos; nunca el código). Quien la crea ve el QR
  (`?alta=Nombre&c=código`, `src/qrcode.js`, MIT, en el repo) y el
  código; People dice "Waiting for PIN" y la ficha "Show code and QR
  again" (`nuevoCodigo`, uno nuevo) o "Set the PIN for …" (cierra el
  alta). En el login, **el código va en las casillas del PIN**: si el
  login falla, `auth.js` prueba esos dígitos con `altaVerificar`, y con
  uno bueno `pin-login.js` pide crear el PIN dos veces
  (`altaReclamar`) y entra. Ese paso es otra pantalla (2026-11-17,
  opción C): el ✓, "Welcome, Drew" y sin el campo del nombre; Drew no
  vio el de antes y su PIN quedó igual al código. El código no vale
  como PIN, ni en la app ni en el servidor. **Supabase MEZCLA
  `app_metadata`**: una clave que no se manda se queda, sólo `null` la
  borra. Quitar el alta con `delete` dejaba "Waiting for PIN" a quien ya
  lo había puesto (Una, 2026-11-17); ahora va `alta: null` (y `pausa:
  null`), el simulacro de `test-roles` mezcla como Supabase, y People
  no marca a quien entró después de recibir su código (así se arreglan
  las altas que quedaron puestas). La fila de People dice su último
  login ("Last in today 3:12 PM", "Never signed in"), no sus
  locaciones, que están en la ficha. `altaVerificar`/`altaReclamar` son lo único
  de `api/admin.js` sin sesión, y contestan IGUAL a un código malo, a un
  nombre que no existe y a quien ya tiene PIN: el login es público. El
  QR se borra de la dirección al leerlo. Prueba: 3d de `test-roles`, la
  pantalla en `test-bartenders`, 3c de `test-pin-login`.
- **El código por correo** (2026-11-17, sobre lámina: texto 1, pasos en
  estilo B y YOUR ACCOUNT antes del código): con "They set it", un campo
  **Email · optional**. Al crear, `createPerson { email }` lo manda con
  `lib/alta-email.js` (el marco de `email-shell.js`; la línea de los
  pasos es una celda de 2 px, no un degradado, por Outlook) y lo guarda
  en `app_metadata.contacto` sólo para reenviar. La ficha: "Code emailed
  to …" y **Email a new code** (`nuevoCodigo { enviar }`). El código
  sólo existe al crearlo: el correo sale ahí o con uno nuevo, nunca
  después. Si Resend falla, la persona se crea igual, el panel lo dice y
  el código sigue en pantalla. Lo firma quien la crea: el nombre de su
  sesión o, en una cuenta de correo, el del perfil de remitente (el del
  saludo del Home); sin ninguno no firma "BarStock". YOUR ACCOUNT va
  al pie, y el encabezado nombra la locación sólo si es una. Prueba: `test-alta-correo`, 3e de
  `test-roles` y la pantalla en `test-bartenders`.
- Pruebas: `test-roles`, `test-bartenders`, `test-invitado`,
  `test-invitado-pantallas`, `test-pin-login`.

### Bartender invitado: nombre y PIN (2026-11-12)

Axel: "puede seguir viendo todo, absolutamente toda la información, pero
no puede editar nada que no son las recetas". Elegido sobre lámina:
login **C** (nombre y teclado numérico), dentro **1** (lo que edita
desaparece), alta **A** (Settings › People › Bartenders, sólo Axel). La
marca es "BARTENDER MODE" en ámbar DENTRO de la banda, bajo el logo o el
título (2026-11-13, opción A): la primera píldora colgaba por debajo y
tapaba las pestañas de Orders. El saludo del Home usa el nombre de su
sesión (el perfil de remitente es de la locación) y el botón del
escáner va apagado con un aviso.

- **Billie es un usuario de Supabase.** Correo sacado del nombre
  (`billie@bartenders.barstockpro.com`, nadie lo ve) y el PIN de
  contraseña. La cuenta vive en `src/bartender-id.js`, que usan el login
  y `api/admin.js` (require): una sola.
- **Lo que lo hace invitado es `app_metadata.role = 'bartender'`**, que
  sólo escribe el servidor. `user_location_access.role` también dice
  `bartender`, pero no es lo que se lee.
- **El candado es `src/guest.js`**, cargado justo tras `config.js`:
  envuelve `window.fetch` y para un invitado sólo deja salir lecturas,
  `toast_recipes`, `toast_recipe_lines`, el "Not a drink" y su Restore
  (crear o borrar sólo filas `ignored` de licor en `toast_item_links`),
  "Tell the team it’s low" (antes "Running low") con su permiso (añadir UNA fila a `stock_checks` y una
  de persona a `shopping_list`; ni cambiar ni quitar) y la sesión. Va
  bajo el candado quien sólo puede recetas y avisar
  (`permisos.bajoCandado`, antes `soloRecetas`). supabase-js
  pasa por él (`global.fetch` en `supabase-client.js`). Esconder botones
  (`html.bs-guest` en el CSS) es para que se vea limpio; lo que impide
  escribir es el candado. El servidor niega además `sync` y `send` en
  `api/integrations.js` (`lib/integracion.js`) y todo `api/admin.js`.
- **No es un candado de verdad** mientras RLS siga en `using (true)`:
  con la sesión de Billie y conocimientos se escribe saltándose la app.
- Quitar a un bartender lo borra de verdad (el nombre queda libre). Una
  app ya abierta sigue con su sesión hasta que caduca (una hora); al
  volver a abrirla, fuera.
- **Lo que se esconde** está en un solo bloque al final de
  `mobile-app.css` (`html.bs-guest`), acotado para no tocar Recipes ni
  la hoja de botellas que comparte. Dos toques mezclaban mirar y editar
  y se cambiaron en JS: la fila de Inventory abre la ficha (la de
  Buscar), y la tarjeta del ciclo del Home lleva `data-kind="cycle"`.
  Settings le enseña sólo lo de Toast y letra/tamaño. **Un control nuevo
  que edite tiene que entrar en ese bloque.** El escritorio no tiene
  nada escondido: el candado lo cubre igual, pero los botones se ven.
- Pruebas: `test-invitado`, `test-bartenders`, `test-pin-login`,
  `test-invitado-pantallas`.

### TripleSeat: en pausa, esperando la lista de paquetes de bar

**Lo que se busca:** que BarStock sepa qué eventos vienen en cada
restaurante y con qué bar, para tenerlo delante al pedir. Todo es sólo
lectura; no se ha guardado nada de TripleSeat en Supabase.

**Lo que ya se sabe**, medido contra producción con el panel
(Settings → Connections → *TripleSeat · Developer tools*):

- Locaciones: Crown `15361`, Jockey `15362`, Will's & Bill's `22225`, todas
  bajo el site `8469`. Harvest no usa TripleSeat. Se emparejan por id: el
  nombre de Crown en TripleSeat empieza con un espacio y Will's & Bill's se
  escribe con `+`.
- `/v1/events.json` viene por orden de CREACIÓN, no por fecha (121
  páginas). Para "lo de las próximas dos semanas" se usa
  `/v1/events/search.json` con `event_start_date` / `event_end_date`.
- Los `LOST` y los que traen `deleted_at` también llegan: hay que
  descartarlos. `guest_count` viene casi siempre.
- **El tipo de bar no es un campo.** No está en los campos del evento, ni en
  los personalizados (sólo dos fechas de depósito, vacías), ni en
  `menu_item_selections` (vacío incluso en eventos con bar), ni en el
  catálogo (`/v1/menus.json` contesta cero menús: WJM no los carga).
- **Está en el documento del evento.** `/v1/events/{id}.json?show_financial=true`
  trae `documents[].line_items`, con `category` Food / Beverage, `price`,
  `quantity`, `total_price`. Es el "Contract & Event Order" del que sale la
  hoja de cocina. Ejemplo: evento `58038602` (Crown, 11/6, 31 invitados),
  hoja de cocina con "Silver Open Bar · 2 hours | per person" ($26) y
  "Consumption bar (after 8pm)".
- **Pero el nombre no se puede cortar del texto.** `display_name` y
  `long_description` vienen vacíos y `menu_item_id` es null: las líneas se
  escriben a mano. `description` es texto plano que pega el nombre a su
  descripción sin separarlo ("Silver Open Barhand crafted brews…").
- Los eventos que entran por el planificador online traen además una línea
  `Drinks:` en `description` (sólo ~6 de 50).

**El plan acordado:** el coordinador de eventos le da a Axel la lista de
paquetes de bar, escritos como en TripleSeat (Silver Open Bar, Consumption
Bar, los demás niveles, y la duración si la hay). Con ella, cada línea de
Beverage se RECONOCE por cómo empieza su texto, sin adivinar. Uno que no esté
en la lista sale como "Beverage sin reconocer", sin inventarle nombre.
Después se decide con Axel dónde se enseña en la app (diseño antes que
código).

**El reconocimiento, hecho para Crown (2026-11-29)** con la hoja
"Beverage Packages" que mandó Axel: `src/bar-packages.js` (servidor y
app, como permisos.js) guarda por locación de TripleSeat (Crown 15361)
los paquetes con su tarifa por persona y hora y lo que incluyen —Silver
$13 (draught, vino de la casa, licor de la casa), Tavern $10 (draught,
vino de la casa), Gold $15 (draught, vino premium, licor premium),
Platinum $17 (draught, vino premium, licor platino), Luxe Brunch $12
(vino de la casa, draught y cerveza, mimosas y bloody marys),
Consumption y Cash— y las marcas de cada nivel (`NIVELES`; el licor de
la casa no viene en la hoja). **Mimosa Open Bar** (2026-12-07), fuera de la hoja: salió
de la hoja de cocina de un evento (Prosecco, jugos y lo sin alcohol, "3
hours | per person"), que decía "Bar ?". Sin tarifa (la hoja de cocina
no la dice). Medido el mismo día con `bsEventos({ dias: 183 })`: 12
eventos, 464 invitados, 11.1 botellas de más por cada 100, 8 de ellas
prosecco (Nino Ardevi). Prueba: su grupo en `test-tripleseat-api`. Cada línea del contrato lleva `paquete`:
reconocido si su texto EMPIEZA por un nombre de la lista (aunque venga
pegado, "Silver Open Barhand…"), con las horas sólo si el texto las dice
o el precio es un múltiplo exacto de la tarifa (un Silver real iba a
$30: no se adivina); si no, `reconocido: false`, y sin lista para su
locación (Will's & Bill's, Jockey), `sinLista`. El nombre que enseña una
línea es el del paquete o un campo de nombre, NUNCA la descripción: con
60 letras o menos salía tal cual y podía llevar a un cliente. Los campos
de diagnóstico (`texto`, `esqueleto`, `primero`, `menu_item_id`) se
quitaron. **El objetivo** (Axel, 2026-11-29): NO el LIVE (Toast ya
descuenta lo que se sirve en un evento), sino (1) un resumen de los
eventos de la semana que viene (día, invitados, paquete) y (2) sugerir
qué pedir de MÁS para cubrirlos, aparte de la orden normal, con lo que
cada paquete suele consumir. Para (2), primero se MIDE: la acción
`eventos` de lib/tripleseat.js (una página de la búsqueda por fechas y
el detalle de cada evento que no es LOST ni borrado, 4 a la vez:
`{ id, dia, invitados, estado, paquetes, sinReconocer, sinLista }`, sin
nombres ni textos) y `tools/eventos.js` (`bsEventos`). Falta: lo que
salga de la medición, las hojas de Will's & Bill's y Jockey (ya están), y las
láminas del resumen y de la sugerencia (`docs/plan-pedido.md` § 6).
**La hoja de Will's & Bill's (2026-12-01)**, en `bar-packages.js`
(`POR_LOCACION[22225]`, `NIVELES_POR[22225]`): Seasonal $10 (draught, vino
de la casa), Uptown $13 (más licor de la casa), Luxe Brunch $14 (vino,
draught, mimosas y bloody marys), Main Line $15 (vino premium, licor
Silver y up cocktails), Cosmopolitan $17 (vino premium, licor Gold
top-shelf y up cocktails), Consumption y Cash; sus niveles se llaman Gold
y Silver. Un "Silver Open Bar" allí NO es suyo (no reconocido). Sus
píldoras llevan el color del de Crown que más se les parece (Uptown =
Silver, Main Line = Gold, Cosmopolitan = Platinum, Seasonal = Tavern), y
`test-tripleseat-escritorio` (6b) pide un color para cada paquete de cada
locación. **Medida el mismo día** (`bsEventos({ dias: 183 })` EN su
locación: corrida desde Crown mide Crown), `CONSUMO[22225]`: 63 eventos
DEFINITE pero sólo 109 días de Toast cargados. Botellas de más por cada
100 invitados, lo de fiar: Main Line 14.0 (6 eventos), Consumption 8.9
(33), Seasonal 6.8 (5, primera lectura; sin Bulleit Rye ni Crown Royal
Apple, "de fiar" en 3 días en un paquete sin licor) y Cash 1.4 (5,
primera lectura: su total salió −1.6, ruido). Cosmopolitan (2 días),
Uptown y Luxe Brunch, sin medir: salen sin botellas. 7 eventos con
bebida no se reconocieron (nombres fuera de la hoja).
**La hoja de Jockey (2026-12-12)**, `POR_LOCACION[15362]` y
`NIVELES_POR[15362]`, con nombres de carreras: Jockey Tavern $10 (cerveza
y vino de la casa; clave `jtavern`), Pimlico $13 (más licor de la casa),
Luxe Brunch $15 (vino, cerveza, mimosas, bloody marys y Espresso
Martinis), Belmont Park $16 (vino y licor premium), Churchill Downs $18
(vino premium, bar de Mint Julep y licor Grand Prix), Consumption y Cash.
"Craft Draught & Bottled Beers" va en todos (`draught` y `botella`). Sus
niveles: Grand Prix (las marcas del Platino de Crown) y Premium (las de
Crown más Jose Cuervo). Las píldoras, por lo que incluyen: Pimlico =
Silver, Belmont = Gold, Churchill = Platinum, Jockey Tavern = Tavern.
**Sin medir** (sin `CONSUMO[15362]`): sus eventos se reconocen, pero no
dicen botellas; medirlo es `bsEventos({ dias: 183 })` con Jockey abierta,
y necesita las ventas de Toast de Jockey cargadas. La carga diaria de
TripleSeat vuelve a pedir el detalle de los eventos al cambiar las hojas
(`paquetes_v`). Prueba: su grupo en `test-tripleseat-api`.
**Medido en Crown (rehecho el 2026-12-07 con el Mimosa Open Bar ya
reconocido: seis meses, 205 eventos DEFINITE, ninguno sin detalle)**,
botellas de más por cada 100 invitados, sólo lo de fiar: Silver 23.2,
Platinum 21.8, Gold 17.3, Consumption 12.2, Mimosa 11.1, Tavern 9.6,
Luxe Brunch 6.0, Cash 5.0 (Platinum, Brunch y Mimosa, 4, 5 y 12
eventos: primera lectura; la primera medición, del 2026-11-29, daba
Silver 19.8 y Tavern 11.0). Las pruebas leen las cifras de `CONSUMO`,
no las copian: rehacerlo no las rompe salvo las que pintan una pantalla. Un día normal sin eventos, ~181 botellas a la semana; los
eventos suman ~28 de media, que la orden normal YA cubre: la sugerencia
sólo pide lo que una semana trae por encima. El informe en inglés para
Axel se hizo fuera del repo (es público). **Con seis meses de una vez
TripleSeat no dio el detalle** (los Silver desaparecieron): bsEventos
pide mes a mes y `eventos` reintenta el 429/5xx de dos en dos y dice el
código (`estadoDetalle`).
**Pasos 1–3 hechos (2026-11-29, sin pantalla; Axel: "sólo DEFINITE"):**
las cifras viven en `bar-packages.CONSUMO` (por locación de TripleSeat,
sólo lo de fiar, con eventos e invitados del periodo) y `locacionDe`
(el nombre del restaurante → su id de TripleSeat; Harvest, ninguno).
`src/eventos-pedido.js` (`BarStockEventosPedido`): `proximos({ dias })`
lee los DEFINITE de hoy a N días (todas las páginas, 15 min en memoria;
sin bebida, `sinBar`; sin detalle, `sinDetalle`; un bar sin reconocer,
`paquete: null`) y `extra({ locacion, desde, hasta, eventos })` da por
producto lo de los eventos, lo de una semana típica (los invitados del
periodo medido por lo suyo, a prorrata de los días) y lo de MÁS, nunca
negativo; lo sin medir va en `sinMedir`, sin botellas. Prueba:
`test-eventos-pedido`.
**Dónde se ve (2026-11-29, lámina "Events · where they show", 1C y 2B;
cada evento con SUS invitados, nunca con el promedio):**
- **2B, Orders › Open:** arriba del proveedor, tras lo que no llega a su
  entrega, `.m-ord-ev` ("Events this order covers"): los eventos entre la
  llegada de ESTA orden y la siguiente (`sugerencia.ventana`), sólo los
  productos del proveedor (`eventos-pedido.paraProveedor`, en botellas
  enteras; menos de media no sale) con "Add" (lo sugerido más lo de los
  eventos, nunca baja lo que hay) y "Add all". Ya pedido sale "Covered",
  mirando la cantidad de la orden contra sugerido + eventos: aguanta una
  recarga y no suma dos veces (desde el 2026-12-26 mira el número entero, `sugerido.de`). **La sugerencia de la línea cuenta lo de
  los eventos** ("+ 2 for the events", y "Use" al total): sin
  eso, su "Use 6" deshacía el Add. También en el escritorio (es Open del
  teléfono; estilos generados). **Explicado, opción C** (Axel, 2026-11-30,
  lámina "Events this order covers, explained": "1 extra for 9 events ·
  all covered" con los nueve eventos en fila no se entendía, ni por qué
  460 invitados pedían UNA botella): el logo y la ventana ("Tue 1 → Tue
  8"), "9 events · 460 guests", que una semana normal trae ≈270 invitados
  de eventos y ya va en la orden (`invitadosSemana` de `extra`), y por
  producto la resta a la vista: Events · Usual · Extra, con Add o ✓. Debajo
  lo de los DEMÁS proveedores, cada uno en la ventana de SU orden
  ("Other vendors: WINE MERCHANT +6"; pide sus horarios con
  `prepararTodos`), y "See the 9 events" (la pantalla TripleSeat, o la
  sección en el escritorio). **Con eventos en la ventana y nada de más
  para el proveedor, el bloque sale igual** ("nothing extra from
  SOUTHERN"): desaparecer no decía si se habían mirado. **Una barra
  reconocida sin cifras se avisa, sin botellas** (Axel, 2026-12-26, con
  Cosmopolitan, Uptown y Luxe Brunch de Will's & Bill's: salían como "not
  recognized" y "Your usual order covers…"; probado un estimado, acertaba
  casi igual que cero y lo rechazó): `eventos-pedido.sinNumero` y
  `avisos` ("No numbers yet for Uptown (Fri 8, 50 guests). Check this order
  by hand."), en la orden y en el Home del teléfono y del escritorio.
  "Lo cubre la orden de siempre" sólo se dice de los eventos con cifras. Un
  bar que de verdad no se reconoce lo sigue diciendo. La pantalla
  TripleSeat, igual (`sinExtra`, su pie). El correo
  (`lib/morning-report.js`) sigue como estaba.
  Prueba: `test-barra-sin-numero`. La sugerencia
  de cada línea sigue con su cuenta ENTERA a la vista: la versión corta
  con la cuenta detrás de una ⓘ (L2) duró un despliegue (Axel, el mismo
  día: "sí necesito la sugerencia anterior"). En el escritorio la lista iba
  pegada al bloque: el aire del teléfono va al hermano de al lado, y ahí
  está el "Review and send" escondido (`.m-ord-pte ~ #moList` en
  desk-orders.css). Prueba: "2d" de `test-sugerencia` y el grupo 1 de
  `test-orders-escritorio`.
- **1C, la tarjeta del Home del teléfono** (`fase: 'eventos'`, violeta,
  libre con `home-cartas.eventos`): los DEFINITE con bar de los próximos 7
  días (el total y tres renglones: día, la pastilla de su paquete,
  invitados; lo demás, "and N more"). **Se llama TripleSeat** (Axel, el
  mismo día: "llamémoslo tripleseat, no events"), con su logo en el
  encabezado (`assets/brands/tripleseat.png`, blanco y rosa para fondo
  oscuro, sacado de la imagen de Axel; `tripleseat-color.png` es el
  original, para fondo claro). "See events" abre la pantalla TripleSeat
  (abajo) y "Order extra · N", en blanco, va a Orders; sin nada de más,
  "Covered by the usual order".
- **La pantalla TripleSeat del teléfono** (Axel, 2026-11-29, lámina
  "Events · the week on one screen", mezcla de B y C:
  `src/mobile-tripleseat.js`, `.m-trip`, fija como Counts): arriba el
  logo y la semana en barras con los invitados de cada día (tocar un día
  filtra, tocarlo otra vez vuelve a la semana); pestañas Events | Bottles
  (`#mtTabs`, en la MISMA regla de cristal de `#mhTabs`). Events: un
  renglón por evento (día, paquete, invitados, "≈17 btl") que se abre con
  lo que incluye su paquete (`eventos-pedido.incluye`, las palabras de la
  hoja), vino contra licor y lo que más se lleva, con SUS invitados
  (`eventos-pedido.delEvento`; licor o vino por el nombre, `esLicor`).
  Bottles: la semana por producto, lo de los eventos y lo de más, vino y
  licor aparte. Al final lo de más de la semana y "Go to Orders". Lo de
  cada evento es lo que SE LLEVA; lo de más es de la semana (por encima
  de una semana típica): la suma de los eventos es mayor, y así lo dice.
  Prueba: `test-tripleseat-telefono`. La tarjeta del teléfono no se pinta
  en el escritorio (`soloTelefono`): el escritorio pinta la suya (abajo).
  Prueba: el último grupo de `test-carrusel-cartas`.
- **En el Home del escritorio** (Axel, 2026-11-29: "running out del mismo
  tamaño que toast […] y dos tarjetas pequeñitas del mismo tamaño que la
  del ciclo"; R1): la fila de Running out toma la forma de la de Toast:
  Running out de DOS columnas con CUATRO botellas del
  tamaño de siempre (el pie cuenta las demás), el ciclo y TripleSeat de una.
  **Sólo cambia el ancho**: el alto es el de siempre (las dos chicas son
  `.dkh-fija`). La tarjeta (`desk-home.tarjetaTripleSeat`) sale de
  `datos().tripleseat`, que es `mobile-home.semanaEventos()`, la MISMA
  cuenta de la tarjeta del teléfono: el logo, el total, cinco renglones y
  "and N more", "See events" (a la sección) y "Order extra · N" (a
  Orders). Sin eventos, se queda en su sitio y lo dice; leyendo o con un
  fallo, lo dice; sin TripleSeat (Harvest), no hay tarjeta (desde Edit
  home, 2026-12-02, Running out mide siempre dos columnas y cuatro
  botellas, y el hueco lo llena la siguiente). En el iPad (dos columnas),
  Running out a lo ancho y el ciclo y TripleSeat debajo. Las pastillas de
  los paquetes son las del teléfono, GENERADAS bajo `#dkHome` y `#dkTrip`
  (`rePk` en compartir-ficha.js): viven dentro del @media del teléfono.
  Prueba: 3c de `test-home-escritorio`.
- **La sección TripleSeat del escritorio** (lámina "TripleSeat · on the
  desktop", S1: "como Sent"): `src/desk-tripleseat.js` y
  `styles/desk-tripleseat.css`, en la barra lateral tras Transfers con los
  eventos de esta semana (`cuenta`), creada antes de desk-shell
  como Transfers. Arriba el logo, las cifras (eventos, invitados, ≈
  botellas) y la semana en barras (tocar un día filtra); vistas Events ·
  Bottles en el header. Events: los eventos por día a la izquierda y el
  elegido a la derecha (lo que incluye su paquete, ≈ botellas, vino y
  licor y TODO lo que se lleva, con SUS invitados); Bottles: la semana por
  producto, vino y licor lado a lado. El logo, las cifras y la semana van
  en UN bloque Tinta (Axel, 2026-12-01, lámina "TripleSeat · the top
  block", A con los títulos de C: "Guests per day" y "Tap a day to
  filter" sobre la semana). **Rueda la PÁGINA, como Sales** (Axel, 2026-12-02: "debe haber
  scroll en esa página, ese header se debe comportar como el de toast"):
  medía la pantalla y cada columna rodaba por su cuenta, y en un monitor
  de 1080 el bloque de arriba se comía media pantalla; ahora se va al
  bajar y el elegido se queda pegado bajo la barra de arriba (con su
  propio scroll sólo si no cabe). Abajo LA barra de cristal (`#dkTrip
  .dktr-pie` en la lista de desk-header.css) con lo de más y "Go to
  Orders"; sus botones, en la regla de cristal de `#dkInv, #dkOrd, #dkTx,
  #dkTrip`. Las cuentas, de eventos-pedido. Prueba:
  `test-tripleseat-escritorio`.
- **El tipo de evento** (Axel, 2026-12-01, lámina "where the kitchen
  sheet goes", M2 con T2), en la pantalla del teléfono y en la sección del
  escritorio. El campo de tipo de TripleSeat (`event_type`, `event_style`)
  viene VACÍO en todos los eventos de WJM. Es una píldora rosa
  (`.m-trip-ty`, en mobile-app.css fuera de su @media: vale también en el
  escritorio) junto al paquete, que decide el SERVIDOR por las palabras
  del nombre (`tipoDe` de lib/tripleseat.js: Rehearsal dinner, Baby
  shower, Birthday, Holiday party, Corporate…, y desde el mismo día
  Business dinner y Dinner, al final de la lista: el del miércoles era un
  business dinner y salía "Other"; sin palabra, "Other"): el nombre del
  evento no sale nunca. **La kitchen sheet se quitó el mismo
  día** (Axel, al verla en el teléfono: "no es muy útil"): era una pestaña
  con las líneas del contrato y "Open in TripleSeat". La API no da el PDF
  de la hoja de cocina (los documentos traen título y `line_items`, sin
  enlace). Pruebas: el último grupo de `test-tripleseat-api`, grupo 4 de
  `test-eventos-pedido`, 5b de `test-tripleseat-escritorio` y 2b de
  `test-tripleseat-telefono`.
- **1C, el correo del lunes:** "Events this week" tras lo que suele dar
  la semana (`eventosSemana` de src/morning-report.js; `eventosHtml` de
  lib): la frase, un renglón por evento y "Order on top of the usual", o
  que la orden de siempre los cubre; sin cifras para la locación, lo dice;
  si no se pudo leer, lo que pasó; sin eventos, no sale. Desde el
  2026-12-03 lee la MISMA tabla que la app (`tripleseat_events`, abajo):
  la carga de TripleSeat corre antes que el correo (`eventosServidor` y
  `llamadaServidor` se quitaron). Pruebas: grupos 5 y 6 de
  `test-eventos-pedido`.

**TripleSeat limita las peticiones (429)** (Axel, 2026-12-02: "Tripleseat
no está cargando datos ahora"): la búsqueda contestaba, pero TripleSeat
devolvía 429 al detalle de los siete eventos de la semana, aun con los
reintentos del servidor, y sin detalle no se sabe su bar: la tarjeta decía
"No events with a bar this week". Coincidió con la pantalla de locaciones,
que pedía los eventos de hoy de cada locación (cada uno con su detalle)
cada vez que se abría. Arreglado de raíz con la carga diaria (abajo); y lo
no leído se DICE:
`eventos-pedido.sinLeer(R, desde, hasta, dia)` ("7 events couldn't be read:
TripleSeat is limiting requests (429). Try again in a few minutes."), en la
tarjeta del Home y la pantalla TripleSeat, en el teléfono y el escritorio.
La tarjeta del carrusel sigue sin salir sin eventos leídos. El límite exacto
de TripleSeat no se conoce. Pruebas: `test-eventos-pedido` (grupo 4) y
`test-locaciones-hoy`.

**Los eventos se leen UNA vez al día, en el servidor** (Axel, 2026-12-02:
"los eventos no cambian, una petición al día debería ser más que
suficiente", opción B). `lib/tripleseat-cron.js` lee de hoy − 7 a hoy + 35
días de las tres locaciones y lo guarda en `tripleseat_events` (migración
050: día, invitados, estado, tipo, paquetes, contrato; nunca nombres ni
textos) y cómo fue en `tripleseat_sync` (una fila: `fetched_at`, la última
carga que GUARDÓ algo, lo que la app enseña como "read Wed 6:02 AM";
`intento_at`, el último intento; `ok` y `error`). Lo escribe sólo el
servidor (service_role); la llave pública sólo lee. Vercel la llama a las
11:00 y 12:30 UTC (`provider=tripleseat&cron=sync`, con `CRON_SECRET`),
antes del correo. **La app NUNCA le pregunta a TripleSeat**:
`eventos-pedido.proximos` y `locaciones-hoy` leen la tabla con
`BarStockRest` (y `rest-paginado.js` carga antes que eventos-pedido); sin
ninguna carga, "Events have not been loaded from TripleSeat yet.", no "no
events". Un detalle no se vuelve a pedir si la búsqueda dice lo mismo
(`firma`: fecha, estado, invitados, locación, última edición), las hojas
de paquetes no cambiaron (`paquetes_v`) y tiene menos de 7 días; con un
429, se queda el detalle bueno de antes CON SU FIRMA VIEJA (con la nueva no
se volvería a pedir nunca); sin tiempo (40 s), estado 0. Lo que ya no sale
en la búsqueda se borra, sólo de las locaciones cuya búsqueda salió entera.
Refresh: la acción `refrescar` (`eventos-pedido.refrescar`), que no carga
si la última buena es de hace < 10 min ni si falló hace < 2; todavía sin
botón (es diseño). Prueba: `test-tripleseat-cron`.

**La semana de eventos es de lunes a domingo** (Axel, 2026-12-02: "un
miércoles me enseña los eventos del próximo martes, que ya son de la
siguiente semana; las órdenes ya se colocaron"): la tarjeta del Home (los
dos), la pestaña TripleSeat (‹ › de semana en semana, cada una de lunes a
domingo) y las dos pantallas cuentan de HOY al domingo del ciclo, no los
próximos 7 días. UNA cuenta, `eventos-pedido.semana(k)` (el domingo de
`home-orden.finCiclo`: cerrado el conteo del domingo, ya es la semana que
viene), con las siete barras de lunes a domingo; lo de días pasados de la
semana no se lee. Lo de una orden (2B) sigue con la ventana de SU entrega.
Prueba: 3b de `test-eventos-pedido`.

**Lo que no se debe repetir:** el resumen de valores (`resumir`) enseñó
entera la `description` de 50 eventos, con nombres de clientes, en un
bloque del que se había dicho que era seguro copiar. Ya está tapado
(`sinTextoLibre`, y lo copiable sale de una lista cerrada de claves), pero
cualquier bloque nuevo del panel tiene que pasar por esas reglas.

### Del 2026-11-03, sin volver a mirar desde entonces

**El enlace automático de facturas está recién conectado y sin estrenar.**
`src/invoice-order-auto.js` escribe en `invoice_order_links` con
`origen = 'auto'`, sólo para facturas del ciclo abierto, desde
`mobile-history.cargar()`. Las migraciones 022, 024 y 025 están corridas y
verificadas contra el esquema. Pero **nunca ha escrito una fila de verdad**:
no hubo facturas nuevas desde que se conectó. Axel quedó en mirar las
próximas.

Lo que hay que vigilar cuando lleguen: que enlace la factura a la orden
correcta, y que ninguna orden de un ciclo cerrado cambie de estado. Antes de
tocar nada, `tools/ensayo-auto.js` → `await bsEnsayo()` enseña qué haría sin
hacerlo. Los pesos y umbrales de ese módulo son un punto de partida mío, no
una verdad medida: si fallan, se ajustan ahí, con el ensayo delante.

La marcha atrás es una línea, y no toca los enlaces hechos a mano:

```sql
delete from public.invoice_order_links where origen = 'auto';
```

**Tres cosas más que están en producción pero casi sin usar**, todas de los
últimos dos días. Si algo se ve raro en ellas, es reciente y probablemente
mío:

- La pantalla `Count closed` rediseñada, que aún no se ha visto con una
  orden de verdad detrás.
- La ficha de producto con la gráfica de semanas en el hueco de la cabecera
  y el botón de aplicar Pour·IQ.
- `On the shelf` del Home, que ahora suma lo facturado desde el conteo.

**Estrenado el 2026-11-18, y no enlazaba nada:** MarginEdge da
`invoice_date` sin hora, y `new Date('2026-11-16')` es la medianoche
UTC, el DÍA ANTERIOR a las 7 PM en Nueva York. El conteo cierra el
domingo por la noche (lunes ~02:30 UTC), así que una factura del lunes
quedaba "antes del ciclo": el automático no la miraba (PLCB 2716029
casaba al 100 % con CT-0219) y el reparto no se la daba a una orden
colocada después del cierre, que decía `waiting` con su factura delante.
Ahora una fecha sin hora es el mediodía de ese día en Nueva York
(`order-receipts.fechaFactura`), y la usan el reparto y el automático.
Es muy probablemente la causa de las órdenes `waiting` de Crown
(CT-0207/CT-0204, entregas del lunes), sin comprobar con sus datos.
Prueba: los dos grupos del 2026-11-16 en `test-enlace-auto`.

---

### El esperado: el LIVE al cerrar el ciclo (2026-11-14, fase 1 hecha)

Idea de Axel: el LIVE justo antes de reiniciar el ciclo es lo que
DEBERÍA haber en la estantería. Puesto al lado de lo contado, la
diferencia, semana tras semana, señala recetas o pours mal puestos,
merma o robo, y errores al contar, y dice cuánto fiarse del LIVE de cada
producto. Se guarda aparte (tabla nueva, nunca en `on_hand` ni en
`inventory_snapshots`), en dos tiempos (provisional al cerrar el conteo,
final cuando Toast tiene el día completo), y lo guardado no se recalcula.
El plan entero, con la tabla, los patrones, las fases y las preguntas
pendientes para Axel: **`docs/plan-esperado.md`**. La fase 2 (empezar a
guardar) es la urgente: cada semana sin guardar es historial perdido.

**Dónde quedó (2026-11-14, se sigue el 2026-11-15 temprano para tenerlo
por la tarde):**

- **Fase 1 hecha** (`e099375`): migración 040 (`live_expected_cycles` y
  `live_expected`), probada contra un Postgres 16 local; prueba
  `test-esperado`. **Corrida por Axel el 2026-11-15** (comprobada en
  `information_schema`).
- **Fase 2 hecha (2026-11-14, guardar):** `src/live-expected.js`.
  `count-finish` llama a `antes(master)` ANTES del bucle que escribe el
  on hand (on hand y precio copiados, y `ultimoConteo()` de
  toast-usage, ya exportado), y tras cerrar, sólo si `!yaHayCiclo`, a
  `guardar()` SIN esperarla, con `.catch`. `guardar` pide el LIVE a
  `live-stock.entre()` (el maestro de antes, desde el conteo anterior,
  hasta el cierre), que arma con `armarFilas`, la MISMA función que
  `ahora()`. Escribe el ciclo (`provisional`, `return=representation`
  para su id) y luego sus filas, sólo de lo contado; si algo falla, dice
  lo que contestó el servidor y no escribe filas sueltas. Pruebas:
  `test-esperado-guardar` y "el esperado no puede tumbar el cierre" en
  `test-cierre-conteo`.
  **Corregido el 2026-11-17:** `antes()` usaba `ultimoConteo()` y el on
  hand del maestro, y el paso 1 de cada domingo ("Start new cycle",
  `resetOnHand`) pone todo a 0 y mueve `weekly_reset_at` a la hora en
  que se empieza a contar: el ciclo del 15 de Crown midió 2 horas desde
  0 (Tito's −0.1 esperado contra 8.3). Ahora mide desde el conteo de la
  semana ANTERIOR: el primer `count_sessions.finished_at` de la última
  semana antes de la que se cierra, y lo contado entonces,
  `inventory_snapshots.on_hand_start` de esa semana. Sin los dos, no
  guarda y lo dice. Y `live-diagnostico` no diagnostica un ciclo de
  menos de 72 h (`MIN_HORAS`) ni lo usa como historia: el correo dice
  que no se puede comparar.
- **Cerrar lo provisional, hecho:** `cerrarPendientes()` en
  `live-expected.js`, solo (`cerrarSolo`: 20 s después de abrir la app y
  cada 30 min). Busca los ciclos `provisional` de la locación; si TODOS
  sus días (después de `start_day`, hasta `end_day`) están cargados,
  completos y cerrados, rehace `sold` y `sold_by_day` de cada fila con
  esos días (upsert por `id`, con las columnas que exige un INSERT) y
  pasa el ciclo a `final`. Un día sin cargar lo deja esperando. Lo de
  antes no se toca.
- **Fase 3, en "Finish count" (2026-11-14, sobre lámina: 1, 2 y C):**
  `live-expected.previo()` hace el Sync de hoy (si falla, sigue y lo
  dice con `sincronizado: false`) y calcula lo esperado con lo mismo
  que se guarda (`entre`); `comparar()` decide qué sale: más de
  `UMBRAL` (1) botella Y más de `PARTE` (¼) de lo vendido en la semana,
  sólo lo que Toast vende, ordenado por dinero. En `count-finish`:
  (1) antes de cerrar, la tarjeta "N counts far from what Live
  expected" ("Tap to recount" primero) SUSTITUYE a "do not look right"
  cuando hay Toast; sin Toast, sigue la vieja. (2) Su vista
  `esperado`: "Less than expected" y "More than expected", filas
  `.cf-ex` que abren su panel de conteo. (C) Después de cerrar, "Live
  vs count · −$X this week", los tres que más pesan y "See all N" que
  despliega el resto ahí mismo (el separador va dentro de lo que se
  esconde). Estilos `.cf-ex*` en `count-panel.css`. Pruebas: "3c" en
  `test-esperado-guardar` y "lo que se aleja del LIVE" en
  `test-cierre-conteo`.
- **La verificación también se guarda (2026-11-15, migración 044,
  corrida y verificada por Axel el mismo día):** `live_expected.checked` (jsonb) con
  la última verificación del ciclo (`n`, `at`, `live_said`, `by`, y
  `expected`: el LIVE al cerrar partiendo de ella, lo que enseñó Finish
  count). `expected`/`difference` de la fila siguen siendo los de la
  semana entera, la cuenta para recetas y merma. Un ciclo final no deja
  cambiarla. Sin la columna, `guardar` repite sin ella y lo dice
  (`aviso`, "044"). Probada contra Postgres 16. Prueba: "2b" de
  `test-esperado-guardar`.
- **Las verificaciones en Finish count (2026-11-15, A y B sobre
  lámina):** (A) bajo cada fila de "Far from Live" (antes de cerrar, con
  día y hora) y de "Live vs count" (después, con el día): "✓ Checked Thu
  3:12 PM: 6 (Live said ≈8.1) · Mia"; el expected de esa fila ya parte de
  la verificación. (B) Después de cerrar, "Checked this week · N": TODO
  lo verificado y contado, cuadre o no, con "since check"
  (`live-expected.verificados`). Pruebas: el final del grupo "lo que se
  aleja del LIVE" de `test-cierre-conteo`.
- **Falta:** la ficha del producto (su historial), los patrones y el
  resumen semanal (fases 4 en adelante del plan), sobre lámina.
- *(Lo de abajo es lo que se planeó; ya construido.)* **Guardar al cerrar el conteo**, en
  `count-finish.js`, sólo cuando el conteo abre ciclo (`!yaHayCiclo`;
  un reconteo no). El LIVE se calcula con lo de ANTES: hay que tomar
  los `onHand` del maestro y el instante del conteo anterior
  (`ultimoConteo()` de `toast-usage.js`, hoy privado) antes del bucle
  que los sobrescribe. `BarStockLive.ahora()` no sirve tal cual: lee
  `state.master` y el último conteo, y con un conteo activo contesta
  `contando`. La idea: una función de `live-stock.js` que reciba el
  maestro y los dos instantes, y que `ahora()` pase a usar. Ventas de
  los días DESPUÉS del día del conteo anterior hasta el de éste
  incluido (cada día en un solo ciclo, como ya hace el LIVE). Sólo filas
  de lo contado; con el modo `zero`, decidir. Si guardar falla, el
  conteo se cierra igual y se avisa con lo que pasó. Después, cerrar
  los provisionales cuando Toast tenga el día (en `lib/morning-cron.js`,
  que ya corre `src/` en el servidor, o al abrir la app).
- **La hora del conteo (Axel, 2026-11-14):** "se cuenta después de las
  6 o 7 pm […] sí hay ventas durante el conteo; en ocasiones después
  del cierre". Por eso el día del conteo se PARTE por la hora:
  `toast-usage.ventasEntre(desde, hasta)` pesa los días de las puntas
  con la curva por hora de ESE día (`fraccionDia`, toast_sales_days.
  hours): del día de `desde`, lo vendido después; del de `hasta`, lo de
  antes; los de en medio, enteros. Cada botella cuenta en un solo
  ciclo. Lo usan el LIVE (`desdeElConteo`), el esperado (`entre`) y el
  cierre de lo provisional (desde `cycle_start` hasta `cycle_end`). Un
  día sin horas va como antes, y un conteo después del cierre da lo
  mismo que antes. La línea de la semana de "Do we have" ya resta el
  día del conteo (sólo lo de después). `run-out.fraccionDelDia` usa la
  misma `fraccionDia`. Es una aproximación: la curva es de toda la
  barra, no de cada producto.
- **Quién ve la merma en dinero:** managers, owners y Axel (2026-11-14).
  Hoy no hace falta tocar nada: el bartender no tiene "contar" ni
  "cerrar el conteo" y no llega a Finish count. Cuenta para cuando se
  construya el permiso "Money".

### El ritmo de hoy: "Out today" con lo que se lleva vendido (2026-11-14)

Axel, con una fiesta a mediodía: el prosecco iba a 12.5 botellas a las
3 PM, quedaban 6, y la app decía "Out Thu". La causa: `run-out.js` resta
para hoy `max(0, lo de siempre − lo ya vendido)`, y como ya se había
pasado de un sábado normal, daba el resto del día por terminado. Las
ventas se guardaban por día, sin hora: no se sabía si 12.5 a las 3 PM era
mucho o poco. (Se descartó antes un "factor de semana movida": sus
conteos dicen ~30 a la semana, y esta semana era normal.)

El arreglo acordado, en tres fases:
1. **Hecha:** `sync` guarda lo vendido de bebida por HORA de Nueva York,
   de toda la barra, en `toast_sales_days.hours` (`{ q:[24], net:[24],
   sin_hora }`, migración 041, **corrida el 2026-11-15**). La hora es la de la
   línea (`createdDate`), si no la de su cuenta, si no la de su orden;
   sin ninguna, `sin_hora`. Sin el open bar. Sin la columna, la carga
   sigue sin horas y lo dice (`horas: false`, aviso con "041").
   **Comprobado contra Toast** (2026-11-14, Crown): las horas llegan,
   `sin_hora` 0; un sábado va de las 11 AM a las 8 PM, con el pico de 4
   a 7 PM.
2. **La herramienta está:** `await bsToastHistoria(90, { sinHoras: true
   })` vuelve a cargar sólo los días sin horas (`tools/toast.js`), y se
   para si la función contesta que guardó sin ellas. **Corrida en una
   locación (2026-11-14, 92 días, 8,903 filas) y en Will's & Bill's.**
3. **Hecha:** `run-out.js` → `fraccionDelDia(dias, fecha, instante)`:
   qué parte del día suele llevar vendida la barra a esa hora (mediana
   de los mismos días de la semana, cerrados, completos y con horas;
   mínimo 4; las horas desde las 4 AM, así que la madrugada va al
   final). El resto de hoy (`restaDia`, día 0) = lo MAYOR de lo de
   siempre − lo vendido y lo vendido × (1 − f) / f; con f por debajo del
   15 % (`FRAC_MIN`) no se extrapola. La hora es la del último Sync de
   hoy (`fetched_at`). `proyectar` y `cuantoPedir` reciben `hoyFrac`;
   `ahora()` lo calcula y lo deja en cada fila, y el correo lo pasa a
   `cuantoPedir`. Prueba: `test-run-out` ("el ritmo de hoy").
4. **Cuánto creerle a hoy (2026-11-18):** extrapolar lo vendido tal
   cual convertía tres copas del Laboure Roi (0.71 a las 5 PM, f 22 %,
   un miércoles de 0.40) en 2.5 botellas esa noche y "Out today". Axel:
   nada de parchar productos, que el motor reconozca el tipo. Ahora
   `run-out.ritmoHoy`: a hoy se le cree Z = f / (f + cv), con `cv` lo
   que ESE producto varía de un día a otro (`pedido.variacionDiaria`,
   sus 13 semanas, en `dem.cv`; sin datos, 1; entre 0.25 y 2); λ = 1 +
   Z(ρ − 1), ρ = vendido / (lo de siempre × f); resto = lo de siempre ×
   (1 − f) × λ, nunca menos que lo de siempre − lo vendido. Parejo y
   tarde → se le cree a hoy; a saltos y temprano → manda lo de siempre.
   El prosecco de la fiesta sigue "Out today". Diagnóstico de un
   producto: `tools/por-que-se-acaba.js` → `bsSeAcaba('Laboure')`.
   Prueba: "cuánto creerle a hoy" en `test-run-out`.

### La fecha prudente: media botella de margen (2026-11-14)

Axel, con el Dad's Hat a ≈1.0 un sábado por la noche y "Out Wed": "no
sé si hay más de una, pero puede haber menos de una". El LIVE es un
estimado y la fecha se calculaba como si fuera exacto. `run-out.js`
`proyectar` y `cuantoPedir` reciben `margen` (0 si no se pasa) y restan
esas botellas a lo que queda; `ahora()` pasa el de cada fila y lo deja
en ella, y el correo se lo pasa a `cuantoPedir` (la fecha y el "Order
N" con el mismo margen, o se contradirían). **El margen es del tamaño de
la duda** (`margenDe`): `MARGEN_PARTE` (0.25) de lo que Toast restó
desde el conteo, nunca más de `MARGEN` (0.5). La primera versión, media
botella fija para todo y también en la rama de Pour·IQ de
`running-out.js`, metía en "Running out first" lo que casi no se mueve
(Don Julio ≈0.5 con su fila diciendo "19 days"; Axel: "exactamente de
qué me sirve?"). Lo que Toast no descuenta va SIN margen: su número es
lo contado. El número grande NO cambia, ni
`fuera` ("Out now" mira el estante). **Es provisional:** cuando el
esperado tenga ~4 semanas de un producto, su margen pasa a ser lo que
ese producto suele fallar por el lado de "había menos" (algo como el
80 % de las últimas ~8 semanas), y se encoge solo si sus recetas se
arreglan. Hablado y aceptado así con Axel. Prueba: `test-run-out`
("la fecha prudente").

### Cuánto pedir, de entrega a entrega (2026-11-18, fase 1 hecha)

Axel: "que la app me enseñe a ordenar sin overstock, que duren de orden
a orden de proveedor", y que avise con al menos dos días si algo se
acaba, con su por qué. El plan entero: **`docs/plan-pedido.md`**.
Decidido: colchón del 80 % (0.84 σ, LOOP cubre lo demás), botellas, el
vino en múltiplos de 3 (Wine Merchant o vino), tendencia con la MEDIANA
de las 4 últimas semanas contra las 13 (de ½ a 3×). Sin frases tipo
"Order by Tue" ni "LOOP today": el aviso sólo dice que se acaba.
**Fase 1 hecha:** `src/pedido.js`, puro:
`demanda` (lo MAYOR de Pour·IQ y la mediana de Toast de las 4 últimas
semanas, repartido con la forma de la semana de Toast; la σ de los
conteos sin escalar, como mucho media semana), `cuantoPedir` (uso de la
vuelta + colchón − lo que habrá al llegar; vino de 3 en 3 en Wine
Merchant, en los demás sólo si cuesta una botella o menos:
`redondeoPara`) y `seAcaba` (lo típico más el colchón, que crece con lo
que se USA —un lunes cerrado no lo agranda—, y entregas a su hora). Las
dos tablas de Crown del 2026-11-18 sacaron: Pour·IQ × tendencia (el Nino
a 42/semana), un día fuerte CADA día, el colchón con el reloj (White
Haven "Mon"), la σ escalada (Cinzano Dry) y el vino siempre ×3 (Red
Schooner). Triage no tiene día de entrega fijo (Axel): sin sugerido.
**La fuga del "Order N" (2026-11-18, tarde):** con una entrega YA en
camino que llega después de que se acabe, el "Order N" de Running out,
de "Tell the team it's low" y del correo es lo que FALTA hasta esa
entrega (`run-out.hastaLaEntrega` → `pedido.recorrido({ hasta })
.falta`: lo mínimo de más para no bajar del colchón antes de que
llegue; la misma cuenta que las barras), la compra de LOOP para
aguantar. El Canyon Oaks pedía 15 con 24 llegando al día siguiente: la
cuenta hasta el domingo daba 0 y `shopping-list.sugerido` tomaba el 0
por "no hay" y caía al par − lo que hay. Ahora un 0 vale 0 ("Covered to
Sun", sin "Add"); el par sólo cuando la cuenta no puede hacerse. Sin
nada en camino, sigue hasta el domingo. La entrega que se busca es la
que llega EN el momento del cruce o después (`>=`): `recorrido` mira
justo antes de sumar cada llegada y el cruce suele caer en su hora (el
Nino, 7.1 con 48 a las 4 PM, decía "Out Thu" y "Covered to Sun"). Prueba: el grupo "Order N" de
`test-run-out`.
**Con todas las medianas de Toast en 0 no hay "Order 0"** (Axel,
2026-12-10: Smith Hook en Crown, vendido 14 días de 90, entraba en
Running out por Pour·IQ y salía "Out now", "Covered to Sun" y sin "Add
to list"): `live-cache.pedir` da null, como `toastLoVende`, y
`shopping-list.sugerido` pide el par menos lo que hay. El Home del
escritorio usa también `sugerido`. Prueba: `test-pedir-sin-mediana`.
**Fase 2 hecha (2026-11-18):** `run-out.proyectar` es `pedido.seAcaba`
(una sola cuenta), con la demanda de `pedido.demanda` en `ahora()` para
lo que Toast vende, el ritmo de hoy (`hoyResta`) y el margen de antes;
la fila lleva `dem` y `med` = su `porDia`. El "Order N" hasta el domingo
(`run-out.cuantoPedir` con `dem`) lleva el mismo colchón. Pour·IQ es
`window.parAdjustments`: la app avisa `parAdjustmentsUpdated` al tenerlo
(llega 2.5 s tarde) y `live-cache` se rehace; el correo lo calcula en el
servidor (`week` y `par-intelligence` en `MODULOS`; si falla, Toast
solo). Pruebas: `test-pedido` y "fase 2" de `test-run-out`.
**Fase 3 hecha (2026-11-18, lámina E):** en cada tarjeta de la revisión
de Running out, bajo el nombre, lo que quedará al final de cada día (5
días: hoy en ámbar, el 0 en rojo, una entrega pedida en azul con su
"+N", un día cerrado o lo que sigue en 0 apagado) y debajo la frase en
una franja ámbar. Las barras son `pedido.recorrido` (seAcaba sin
pararse: una sola cuenta) y enseñan lo que queda MENOS el colchón, así
que llegan a 0 el día del "Out". La frase es `run-out.porQue`, de
plantillas: hoy muy por encima de lo normal (×1.3 y 1 botella, sola) ›
"Selling N× its usual" (`dem.tendencia` ≥ 1.3) + lo que se usa hasta
que se acaba › lo que se usa + lo que viene o "Nothing on the way". La
lee `live-cache.fila(r)`. El correo lleva la misma frase bajo cada
producto (`porque`, recortada a 160). Sin demanda (lo que Toast no
vende), ni barras ni frase. Estilos `.m-ro-dia*` y `.m-ro-why`. Prueba:
`test-por-que`.
**Fase 4 hecha (2026-11-18, lámina C):** en el detalle de un proveedor
de Orders › Open, cada línea lleva bajo la cantidad una franja azul con
"Suggested N" y su cuenta ("to last until next Tue 4 PM: uses 6.6 +
cushion 1.4, 0.6 left Tue") y "Use N" si no coincide; al final, "Not
on this order · BarStock would add N": lo de ese proveedor que está en
su par (no sale en la orden) y la app pediría, con "Add N". Ni lo
excluido a mano ni lo ya colocado. "Use"/"Add" ponen la cantidad a
mano por `updateFinalOrder` (sale "edited" y su undo); mirar no cambia
nada, y el par no se toca. La cuenta vive en `src/sugerencia.js`
(`preparar(vendor)`, `para(r)`): `pedido.cuantoPedir` de la siguiente
entrega del proveedor a la de después (Settings › Delivery), con la
demanda, `viene` y `vino` de la fila de run-out (`live-cache.fila`) y
lo que hay de `live-cache.cuanto`; lo que Toast no vende, con Pour·IQ
solo. Sin horario (Triage, UNKNOWN), nada. `.m-ord-use` está en el
bloque `bs-sin-ordenes`. Un proveedor sin ninguna línea por debajo del
par no sale en Open, así que su "Not on this order" tampoco. Prueba:
`test-sugerencia`. Sigue: los eventos (fase 5), cuando esté la lista
de paquetes de bar.
**La franja, pulida (Axel, 2026-12-26):** probó en develop una orden que
abría vacía con un solo número por producto (#108) y se quitó: "no es tan
funcional como la pantalla actual". La cantidad sigue abriendo con lo que
falta para el par y la sugerencia, debajo, con otra forma: el total
delante ("Suggested 7 bottles", lo que pone "Use") y una razón por
renglón. **Pedir lo sugerido o algo más cuenta como seguirla** (verde,
"Covers the suggested 10", sin botón); la mitad más o por encima, y al
menos 3 botellas de más, sale en ámbar ("That's a lot: 5 over the
suggested 10"). La regla es una, `sugerido.juzgar(pide, sugiere)` (el
total también se suma ahí, en `src/sugerido.js`, para que ninguna pantalla
diga otro); sólo informa. Pruebas: `test-sugerencia` y `test-sugerencia-margen`.
**Una sola sugerencia (paso 1, Axel, 2026-12-26):** quien diga cuánto
pedir de un producto a su proveedor pregunta a `sugerido.de(r, contexto)`
y a nadie más: la línea y su "Use", los "Add" y "Add all" de los bloques
(ponen el número ENTERO y "Add all N" cuenta las botellas que pone), lo que
está en su par ("Not on this order", ahora también con la reserva de más),
Trends y "Add to order" de la ficha. Antes cada botón sumaba sus partes y
el mismo producto pedía 3 en un sitio y 7 en otro. Dos reglas nuevas,
medidas con los lunes de las dos locaciones (se queda corto menos veces y
pide menos): lo que sobra en la estantería (`sobra`, de `pedido.cuantoPedir`)
cubre primero los extras, y lo que gasta menos de una botella a la semana no
lleva reserva de más. **No son este número, a propósito:** la cantidad con
que abre la línea (el relleno del par), ni "Order N" de Running out, el
correo y los avisos (cuánto comprar hoy para llegar al domingo). Prueba:
`test-una-sugerencia` (sin jsdom).
**El uso no se "limpia" (Axel, 2026-12-26):** Pour·IQ, la ficha y la orden
leen lo CONTADO (`used`), entero. Unas horas en develop (#111) se le
restaban las fiestas de TripleSeat y las semanas muy altas no contaban: las
metas caían por debajo de lo que se usaba y la app pedía BAJAR pares de
productos que se movían cada semana ("eso está muy mal"). Se quitó entero.
Si se vuelve a intentar: primero como propuesta con números; un ajuste
nunca baja el uso por debajo de lo normal de las semanas sin fiestas; la
gráfica no se toca; y se comparan TODOS los productos de cada restaurante,
los que bajan también, antes de decir que está bien. Prueba:
`test-uso-real`.
**Un conteo que sube sin entrega no es cero uso (Axel, 2026-12-26):** "o no
conté bien la semana anterior, o llegó algo sin una orden… porque sí hubo
uso". Sin tabla nueva ni integraciones, lo pregunta Counts:
- `src/conteo-sube.js`: al cerrar, Finish count junta en UNA tarjeta ("Did
  some arrive without an order?") los que subieron una botella o más. Yes, N
  llegaron → se suman a `ordered` de la semana que se cierra; No, I
  miscounted → corrige el conteo anterior con `savePourFix` y reparte el uso
  entre las dos; Not sure o nada → no escribe, queda como se contó. Más de 10: una sola pregunta.
  Se escribe al tocar Close the count, nunca al contestar.
  **Sin contestar, el promedio no cambia:** se probó poner lo normal en vez
  del cero y se quitó antes de subirlo. El cero compensa la semana de al
  lado, que salió inflada por el mismo conteo malo; contra lo vendido en
  Toast, un vodka de 7 por semana pasaba de 6.7 a 10.2.
**La línea punteada es de la zona (Axel, 2026-12-26):** `src/marcas-zona.js`
reparte las abiertas del último conteo por zona, y `count-panel` enseña TODAS
las de la zona que se está contando y ninguna de otra. Si no se puede saber
de quién era (zona nueva, dos repartos posibles, conteo sin zonas) no sale
ninguna: no se inventan. Desde este cambio cada cierre las guarda en el
teléfono. Sin zonas configuradas, como siempre. Pruebas: `test-conteo-sube`
y `test-marcas-zona`.
**De cuánto en cuánto se mueve un par (Axel, 2026-12-26):** depende de lo
lejos de la meta: faltan 1 a 4, de 1 en 1; 5 a 9, de 2 en 2; 10 o más, de
3 en 3; subir y bajar, sin pasarse, un paso por semana. A una botella ya
está "On par". **La regla vive SOLO en `src/par-paso.js`** (`propuesta(fila,
par)` da `{ de, a, meta, cada }` o null; también null si ya se movió esta
semana) y la usan Pour·IQ, la ficha, "Do we have", el Edit del escritorio y
el correo: antes cada uno decía un número distinto. En la ficha del
teléfono, con sugerencia, el campo Par vive DENTRO de la tarjeta de Pour·IQ
(`#miPiq`: la frase, el porqué, el − n + y "Use 14"; lámina "Pour·IQ en la
ficha", la 2 con el par dentro) y el par no sale dos veces; sin sugerencia,
el campo de siempre. "Use" sólo pone el número: lo guarda Save, que marca la
semana (`pasoPourIq` → `par_adjusted_week`) si el par se movió hacia la
meta. **El par no mira cuánto hay** (Axel, 2026-12-26: "el par sigue siendo
independiente de cuánto haya"): con mucho en el estante Pour·IQ sigue
pidiendo subir si la meta lo dice. No propongas callarlo. Prueba:
`test-par-paso`.
**El ciclo de cada proveedor (Axel, 2026-12-11):** "la orden siguiente"
no es siempre la de la semana que viene. Settings › Delivery tiene, bajo
el día y la hora, una rueda "Ordered": Every week … Every 6 weeks
(`vendor_defaults.order_cycle_weeks`, migración 056; vacío = cada
semana, y sin la 056 todo sigue semanal y el día y la hora se guardan
sin ella). `vendor-delivery.entregaTrasCiclo(fila, llegada)` da la
entrega de la orden siguiente (N semanas después, a su día y su hora) y
la usan `sugerencia.para` y `sugerencia.ventana`: con ciclo 2 la cuenta
cubre dos semanas y dice "to last 2 weeks, until Wed Dec 30 4 PM: …";
con ciclo 1, el texto de siempre. La llegada de cada pedido
(`siguienteEntrega`, `arrives_at`) no cambia, ni "se acaba antes de que
llegue" (`antes`). Crown: Southern cada 2 semanas (lo pone la 056).
Prueba: `test-ciclo-tienda`.
**Lo comprado en la tienda es consumo (Axel, 2026-12-11).** Una orden
rápida (LOOP u otra tienda) ahora suma a `ordered` de la fila de
inventory_snapshots de la semana en que se compró (su fecha, que puede
ser de días antes): `updateSnapshotOrdered(items, { tienda: true,
cuando })`, desde `BarStockQuickOrder.save` y el camino rápido de
`mobile-orders`. Si esa semana ya está cerrada, su `used` sube lo mismo,
como en un traspaso. Antes no sumaba y el used salía de menos justo eso
(Woodford 0.35–0.95/sem en vez de 1.3–2.9; Blanton's −1). Los traspasos
(vendor TRANSFER) no pasan por ahí: `transfers.ajustarSemana` ajusta su
semana. Borrar una compra de tienda resta lo mismo; una de antes de
`TIENDA_DESDE` (par-intelligence) nunca sumó y no resta. Lo de antes no
se reescribe. Prueba: `test-ciclo-tienda`.
**El perfil de cada restaurante (fase 2 del plan de aprendizaje, Axel
2026-12-12).** Cada noche (vercel.json, 07:00 UTC,
`/api/integrations?provider=profile&cron=nightly`, con CRON_SECRET)
`lib/perfil-cron.js` sólo llama a `refresh_restaurant_profiles()` (migración
057): el cálculo pasa DENTRO de Supabase y las 8 semanas de órdenes no
salen. Deja en `restaurant_profiles` una fila por locación (~10 KB en
Crown): por proveedor, el día en que se pide, cada cuántas semanas (la
mediana entre órdenes regulares, con 3 o más) contra el ciclo de
Settings › Delivery, y cuándo llega; y cada compra fuera del ciclo
(quick y tienda, no traspasos) con su proveedor de siempre (el de más
órdenes regulares de ese producto, por nombre), los días que faltaban
para su siguiente entrega, lo que se calcula que había (conteo del
lunes + lo que entró − uso por día) y si se quedó corto: `no_alcanzaba`
si al llegar el camión quedaba menos de una botella. `src/perfil.js`
(`BarStockPerfil`) lo lee una vez al día y lo guarda en localStorage.
NADIE lo usa todavía: la sugerencia no cambia hasta la fase 3. Sin la
057 el cron contesta "skipped" y el teléfono no vuelve a preguntar ese
día. No está en Realtime. Prueba: `test-perfil`.
**El open bar, medido (2026-11-19):** los tragos se timbran uno por uno
y el cheque se DESCUENTA; Toast cobra el paquete como "Banquet Beverage"
(`quantity` = invitados). Lo descontado entra en `toast_sales` y el LIVE
lo resta (sólo se descarta lo anulado). Los eventos grandes de Crown dan
**~2.2 tragos de más por invitado** contra un día normal (Sat 10-17: 187
invitados, +413), y lo que falta en los licores de la casa NO depende del
open bar. La tabla y lo que falta para pasarlo a botellas, en
`docs/plan-pedido.md` § 6. Herramientas: `bsOpenBar`, `bsOpenBarDias`.
**Cuánto fiarse del LIVE, la conclusión (2026-11-19).** Medido con
`bsDemanda`, `bsCocteles`, `bsOpenBar` y `bsSinBotella`: el motor cuenta
bien; lo que falla es lo que le entra. Vinos y licores pedidos por marca
cuadran con los conteos (White Haven 19.0/18.3, Tito's 12.2/12.4, Villa
Brici, Canyon Oaks, Grey Goose, Maker's: dentro de un 10–20 %). Lo que va
en cócteles no: Toast ve un 40–60 % (Kentucky Tavern, Pedro Morales,
triple sec, Kamora, Cinzano Sweet, los gins, Smirnoff Vanilla; el Nino
por la Mimosa, 92 al mes sin receta), así que su LIVE resta de menos y
el "Out" llega tarde; Cinzano Dry (martini a 0.5 oz, de verdad ~0.15) y
Mirabeau restan de más. El "cuánto pedir" ya va protegido (lo MAYOR de
Pour·IQ y Toast); la fecha no. Lo que queda tras las recetas (~3
botellas/semana en los de la casa, igual con o sin open bar) es servir de
más o merma. **Decidido con Axel: esperar ~2 ciclos de `live_expected`
(Live vs count) mientras él escribe las recetas** (Mimosa, las 6 vacías:
Bloody Mary, Margarita, Old Fashioned Well, Moscow Mule, LIT - House,
Seasonal Martini; el martini a 0.25), y con eso decidir, sobre lámina,
si la app corrige el LIVE con lo que Toast ve de cada producto o marca
dónde no es de fiar. Hoy el "≈ Live" enseña la misma seguridad en todos.

### La lista de compras y la verificación (2026-11-14, sin construir)

Desde "Running out first", un manager confirma lo que se acaba (a una
lista de compras compartida por locación, que se convierte en quick
order) o dice "I have enough" CON UN NÚMERO: esa verificación corrige el
LIVE del producto hasta el siguiente conteo, nunca toca `on_hand`, y su
diferencia con lo que decía la app es la misma señal del esperado, a
media semana. "Running low" desde cualquier producto para lo que la app
no avisó. El plan: **`docs/plan-lista-compras.md`**. Decidido con Axel
el 2026-11-14: pestaña "To buy" en Orders con resumen en el Home; los
bartenders avisan y sólo quien pide compra (permiso nuevo); "I have
enough" pide siempre el número; las verificaciones salen en Finish
count.

**Fase 1 hecha (2026-11-14): la verificación, sin pantalla.** Migración
042 (`stock_checks`: `counted`, `live_said`, `checked_by`,
`checked_at`; insertar y leer, sin editar ni borrar; trigger para
renombrar), probada contra Postgres 16 y **corrida por Axel el 2026-11-15**.
`src/stock-checks.js` (`guardar`, `leer`), cargado antes de
`live-stock.js`. `live-stock.calcular` recibe `verificaciones`,
`fraccion` y `diaDe`: con una verificación después del conteo, LIVE =
lo verificado + lo que llegó DESPUÉS − lo vendido DESPUÉS (su día
partido por la hora; gana la última; `contado`, `llego` y `vendido`
siguen siendo desde el conteo). `armarFilas` las lee y, si no puede,
sigue sin ellas. `diaADia` salta a lo verificado ese día.
`run-out.margenDe` mide la duda desde la verificación (`vendidoVerif`).
`toast-usage.ventasEntre` devuelve también `porDiaBruto`. Prueba:
`test-verificar`.

**Fase 2 hecha (2026-11-14, lámina B): revisar lo que se acaba.** "See
them" de la tarjeta "Running out first" abre `src/mobile-running-out.js`
(`BarStockRunningOutReview.abrir`): una PANTALLA fija (`.m-ro`, como
`.m-ed`) con "Running out" en la banda y su atrás, una tarjeta por
producto (LIVE, "Out", "Order N" de `live-cache.pedir`, el mismo del
correo) y dos botones: "Add N to list" (permiso `ordenes`) e "I have
enough" (permiso `contar`), que abre la hoja del número (teclado de
botones, sin campo de texto: nada de zoom de iOS; ".5" para la botella
abierta; desde el 2026-11-15 un punto con UN decimal: .2, .5, .7). Lo decidido se queda en la tarjeta con quién y cuándo: "On the
list · 2 by Ana · Undo" y "Checked: 6 on the shelf · Wed 3:12 PM · Mia ·
Change" (CHANGE, no Undo: una verificación no se deshace, se corrige con
otra). Lo revisado sigue en la pantalla aunque deje de acabarse. La
lista vive en `shopping_list` (migración 043, **corrida por Axel el 2026-11-15**: probada
contra Postgres 16; quitar pasa a `removed`, no borra) y
`src/shopping-list.js` (`anadir`, `quitar`, `leer`). Si la revisión no
está cargada, "See them" abre Inventory filtrado como antes. Prueba:
`test-revisar`.

**Fase 3 (2026-11-15, sobre lámina):**
- **To buy** (`src/mobile-to-buy.js`): pestaña de Orders ANTES de Open
  y SÓLO con algo por comprar; vacía, las tres de siempre. Una sola
  lista, sin agrupar por proveedor: la orden de la fase 4 irá entera
  como LOOP (Axel). Cada línea con quién, cuándo y por qué, −/+ y el
  número que abre el teclado (el "Order N" se propone y se ajusta), ✕
  que pasa a `removed`. Lo pedido, aparte y sin botones. El cuerpo de
  Orders es el mismo elemento para las cuatro: lleva `data-sec` y To
  buy sólo pinta si es la suya. Prueba: `test-to-buy`.
- **El teclado** vive en `src/num-pad.js` (lo usan la revisión, To buy
  y Running low) y **cuánto pedir** en `shopping-list.sugerido(r,
  quedan)`, con `live-cache.pedir(r, quedan)`.
- **Running low** en cada tarjeta de "Do we have" (dentro de la
  tarjeta: `product-hero.html(r, { pie })`). Pide cuántas quedan,
  guarda la verificación (corrige el LIVE: "el número del bartender sí
  corrige") y una línea de persona con el "Order N" de ese número y
  "only N left". Ya en la lista, "On the list · Leo: only 1 left" y
  "Remove" (sólo quien compra; quita la línea, no la verificación).
  Permiso nuevo **"Report running low"** (`avisar_bajo`), de fábrica en
  Bartender. Prueba: `test-running-low`.
- **El Home** (opción 1, botón B): "To buy · N" en blanco al lado de
  "See them" de "Running out first", sólo con algo en la lista; lleva
  a la pestaña. Sin nada que se acabe no hay tarjeta, y tampoco botón.
  Prueba: el último grupo de `test-tarjeta-pronto`.

**Fase 4 (2026-11-15, opción A): de la lista a la compra.** "Order N
items" arriba de To buy (sólo con "Make and send orders") abre Quick
order YA RELLENA como LOOP (`BarStockMobileQuick.precargar`), con la
pregunta del LIVE de siempre; al guardar, las líneas que siguen en el
borrador pasan a `ordered` con `order_ref` = el id de la orden y la
cantidad pedida de verdad (`shopping-list.marcarPedidas`). **No cambia
el proveedor de ningún producto**: LOOP va sólo en la línea de esa
orden (Axel lo preguntó). Cambiar de proveedor vacía el borrador y
suelta la lista. Si marcar falla, la pantalla de hecho lo dice. Lo
pedido se enseña como "LOOP · CT-0220 · Sun 2:10 PM · Axel · arrives
Tue 7 AM" hasta la llegada de SU orden (`state.orderHistory`; sin la
orden, 8 días), calculado al leer, sin escribir nada; la pestaña sigue
mientras haya algo pedido sin llegar. La regla vive en `shopping-list.js`
(`llego`, `vigentes`) y la usan To buy y la revisión de Running out:
ésta leía la lista entera y lo pedido que ya llegó seguía "On the list"
sin "Add" para siempre (2026-11-17). Pedido sin llegar: "Ordered", sin
Undo. La firma es el nombre de la
sesión: cada quien usa su teléfono (Axel). Prueba: `test-pedir-lista`.

**Añadir cualquier producto a To buy** (Axel, 2026-12-11, lámina "To buy
· add any product", A con 2: "agregar productos que no están en running
out, de cualquier vendor"). Un + verde redondo a la derecha de "Order N
items" (`#tbAdd` en `#tbAcc`, la barra fija donde Done; el MISMO cristal
y las mismas reglas que el + de Open, `:is(#moAcc …, #tbAcc …)`). Abre
el buscador de la app a pantalla completa con TODO el inventario, saliendo
del botón con la animación de Open (`mobile-orders.salirDelBoton`,
exportada, no copiada); cada producto con su vendor y lo que hay contra su
par, o "Already on the list · N", que sólo lleva a su línea. Lo nuevo pide
cuántas con el teclado de la lista, de partida par − lo que hay (el LIVE
si se movió) hacia arriba, o 1 en su par, y entra como línea de persona
con la nota "Added" (sin migración). Con la lista vacía la pestaña sigue
escondida (opción 2): lo primero entra por Running out o "Tell the team
it's low". La línea nueva va al final (la lista va por cuándo se añadió):
se rueda hasta ella y se marca en verde un momento. Sólo en el teléfono;
sólo con "Make and send orders". Prueba: grupos 8 y 9 de `test-to-buy`.

**Check the shelf: el lápiz junto al número (2026-11-18, lámina C).**
Un transfer de Will's & Bill's contado el domingo en Crown, con su
factura de "Internal Transfers" del lunes, dejó Triage Vodka con 12 de
más en el LIVE, y "I have enough" sólo sale en lo que se acaba. Ahora un
lápiz junto al número grande de la tarjeta de "Do we have" y de la ficha
abre "cuántas hay" en CUALQUIER producto: la misma verificación de
`stock_checks` (corrige el LIVE hasta el siguiente conteo, on_hand no se
toca, sale en Finish count) y nada en la lista de compras. Lo verificado
se queda en la tarjeta: "✓ Checked 19.8 · Wed 10:30 AM · Axel · Change",
y la semana dice "checked N". El teclado y el guardado viven en
`src/check-shelf.js` (`abrir`, `lapiz`, `linea`); "I have enough" de
Running out lo usa también. `product-hero.html(r, { lapiz: i })` (el
índice del maestro) sólo donde se pide: en Inventory la fila es un botón.
Permiso "Count" (`contar`). Prueba: `test-check-shelf`. **Pendiente, por
lámina ya enseñada:** el Transfer entre locaciones (ficha, chips en las
dos locaciones, enlazar la factura de "Internal Transfers"); Axel aún no
lo ha confirmado. Lo de Crown se arregló a mano (semana del 9 de
noviembre de Triage Vodka: `ordered` 12, `used` 20.85); W+B se dejó
como estaba (Axel: su conteo de hace 15 días ya salió bajo).

**Transfers entre locaciones (2026-11-18, fases 1–4 hechas; plan en
`docs/plan-transfer.md`).** Migración 045 (`location_transfers`),
corrida por Axel. Quien lo registra (More › *Transfers*,
`src/mobile-transfers.js`, 2026-11-18: lista B con la pantalla A, como
las subsecciones de Settings: "New transfer", "To confirm" y "This
week" con Undo; la ficha ya no lleva botón) lo aplica al momento en SU locación; la otra lo
confirma sin mover un dedo (`src/transfer-confirm.js`: la primera tarjeta
del Home, la campana y el bloque "Transfers" de la ficha) o dice "Not
right", que llega a la campana de quien lo mandó. Cada lado pone SU
producto (Triage Vodka en Crown, Triage House Vodka en W+B); la pareja se
recuerda; sin pareja ni nombre igual, se elige de una lista (nunca a
ciegas). Sólo con "Make and send orders". **Las cuentas**
(`src/transfers.js`, `aplicar`/`revertir`): cada app aplica su lado al
registrar o confirmar. Pour·IQ ±qty en `ordered` de su semana (con
"Before the count", en la semana que cerró el conteo, también `used`);
la que RECIBE tiene una orden "TRANSFER" (quick-order.save, sin
proveedor en sus líneas: no marca el suyo como colocado) que llega a la
hora del transfer: sale en Sent, suma al LIVE y es a lo que se enlaza la
factura de "Internal Transfers"; la que DA resta en el LIVE
(`live-stock` › `salidas`). Undo (mientras no haya un conteo después) y
"Not right" quitan lo aplicado y borran la orden. `transfers.js` va antes
de `live-stock.js` y también en `MODULOS` del correo. Pruebas:
`test-transfers`, `test-transfer-confirm`. **Varios productos en un
transfer** (migración 046, `group_id`, corrida por Axel el 2026-11-18): las filas del mismo envío
comparten grupo, se confirman o se rechazan juntas ("Confirm all") y
la que recibe tiene UNA orden TRANSFER con todas las líneas. Un
transfer de un solo producto no manda `group_id` (funciona sin la 046). **Fase 4 (la factura):** el
enlace automático (`invoice-order-auto.proponer`) tiene en cuenta las
órdenes TRANSFER aunque sean de antes del ciclo (las demás no: el pasado
no se mueve). Sin enlace, el reparto ya se la daba a la orden
TRANSFER por producto (no exige proveedor). **"It arrived before the
count" de la factura ya NO crea un transfer** (Axel, 2026-11-26: "eso es
incorrecto, ese botón debería permitirme linkear ese invoice con una
orden de ciclos anteriores"): abre la lista de las órdenes de ANTES del
ciclo (`mobile-invoices.ordenesPara('antes', …)`, la más nueva primero) y
enlaza con la misma tabla que "Link to an order". Sirve porque el reparto
empieza por la orden más NUEVA: sin enlace, la factura de una orden vieja
se la quedaba la de este ciclo del mismo producto ("llegó" sin haber
llegado) y la vieja seguía "waiting". El transfer "antes del conteo"
sigue en More › Transfers. Prueba: `test-llego-antes`.

**"This week" es la semana del ciclo (2026-11-19).** Running out decía
"10 run out this week" un jueves y todos se acababan el martes o el
miércoles SIGUIENTE: `running-out.lista()` contaba los 7 días desde hoy.
Ahora entra lo que se acaba hasta el domingo del ciclo
(`home-orden.finCiclo`: cerrado el conteo del domingo, el domingo
siguiente; el domingo desde las 4 PM sin cerrar, ese domingo; si no, el
que viene). Desde el domingo por la noche ya se ve la semana nueva (Axel
lo eligió frente al lunes: es cuando se piensa el pedido). Fuera de esa
ventana, la etiqueta dice "Out next Tue" (`live-cache.agota`). Lo que se
acaba la semana que viene tiene que avisarse al hacer la orden (Orders ›
Open), por lámina (hecho, abajo). `home-orden.js` carga antes de `live-cache` y
`running-out`. Pruebas: el último grupo de `test-home-orden` y "this
week es la semana del ciclo" en `test-tarjeta-pronto`.

**Lo que no llega a su entrega, al hacer la orden (2026-11-19, lámina
C).** Arriba del detalle de un proveedor en Orders › Open, un bloque
ámbar sobre Tinta (`.m-ord-pte`): lo suyo que se acaba ANTES de que
llegue esta orden ("Out Wed · 2 from LOOP") con "To buy". Rediseñado el
2026-11-20 (lámina B, "el contenido necesita respirar"): una tarjeta
resumen con el número grande arriba ("2 won't last until their
delivery"), cada producto separado por una línea fina con el día en
ámbar al principio de su renglón, 16 px dentro y 22 px hasta lo que
sigue; las tarjetas de "Not on this order" también a 16 px. Y en **LOOP**,
lo mismo de TODOS los demás proveedores, con su proveedor y su entrega
(Axel: "cualquier vendor se resurte en LOOP"); LOOP sale en Open aunque
no tenga líneas propias. "To buy" lo manda a la lista de compras
(`shopping-list.anadir`, con la nota "Out Wed · before BREAKTHRU Tue 4
PM"); ya en la lista (`mobile-to-buy.deProducto`), desaparece de los dos
sitios. La sugerencia de la línea se queda y lleva el porqué: "short
this week · to last until next Thu…". La cuenta es
`sugerencia.antes(r)` → `run-out.antesDe(fila, llegada)`: la misma de
Running out (LIVE con margen, ritmo de hoy, colchón, lo que viene) hasta
la siguiente entrega del proveedor; sólo lo que Toast vende. Los
horarios de todos los proveedores se piden juntos una vez
(`prepararTodos`). Prueba: "1b" y "2b" de `test-sugerencia`.

**Fijar arriba en Running out (2026-11-15, lámina B).** "Edit order"
en la pantalla de revisión: las tarjetas sin botones y con asa (≡);
arrastrar por encima de "By date" fija, por debajo suelta; "Reset" y
"Done". Lo fijado va primero y en su orden, el resto por la app
(`running-out.lista()`; `{ porFecha: true }` da el de la app). **De
cada persona**: `localStorage`, por locación (`fijados` / `fijar`),
sin migración. Vale para la tarjeta del Home (se repinta con
`runningOutOrder`) y la revisión; el correo no cambia. Lo fijado que
deja de acabarse se conserva y vuelve a su sitio. Prueba:
`test-orden-running-out`, con el arrastre simulado.

---

### El alta de una locación nueva (2026-12-02, en curso)

Axel, al empezar Jockey Tavern: "no tenemos ningún sistema sencillo";
cargar el master trae sólo nombres y después había que editar producto
por producto. Eligió, sobre lámina, la **tabla A** (todo en una tabla
como Excel: pegar columnas, Tab/Enter, elegir vendor de varios, "Accept
suggestions", lo que falta en ámbar) dentro de un **asistente O2** (un
paso por pantalla, Back / Next / "Do it later"; **se reabre solo** cada
vez que se abre una locación sin conteo cerrado, en el paso donde se
dejó, y hay un "Setup" en la barra lateral / More). Los pasos se dan por
hechos por los DATOS, nunca a mano. El orden, con sus respuestas: (1)
vendors, **sus códigos** (Settings › Vendor codes, `vendor_code_mappings`
es POR LOCACIÓN: Jockey puede escribir Southern STN y no ST, y sus
números de LOOP) y la entrega de cada uno; (2) los productos; (3)
correos; (4) zonas, opcional; (5) conexiones (Toast se conecta en el
mismo paso, abajo;
MarginEdge tiene su propio asistente en `settings-integrations.js`;
TripleSeat, Jockey es 15362, con su hoja desde el 2026-12-12); (6) gente, opcional;
(7) el primer conteo, que lo termina.

**Las cuentas ya están**, sin pantalla: `src/alta-locacion.js`
(`BarStockAlta`). Sólo AÑADE (un insert de lo que no está por nombre;
"Load master" reemplaza el inventario entero), on_hand y par a 0 (Axel:
"empezar sin pares"), y **el código nunca se pone solo**: se propone desde
el 2027-01-01 (abajo, "El código, propuesto"); el
vendor sale del código con las reglas de ESTA locación (`inferVendor`);
de las otras (Crown, Will's & Bill's, leídas paginadas y comprobadas
contra el total) sólo se PROPONE vendor (sin código), precio, categoría y
botella, por nombre igual; aceptar sólo rellena lo vacío. Prueba:
`test-alta-locacion`.

**El asistente y su paso 1 ya están** (lámina "step 1 and step 2",
2026-12-02): `src/desk-alta.js` y `styles/desk-alta.css`, sólo en el
escritorio por ahora. Se abre solo si la locación no tiene un
`count_sessions` cerrado (`alta.hayConteo`; si la lectura falla NO se
abre), nunca al invitado ni sin "Location settings", y pone "Setup"
(`#dkAltaNav`) primero en la barra lateral. El paso donde se dejó, en
`localStorage` por locación (`bs-alta-paso:`). Paso 1, "Who sells to …":
una fila por vendor (reglas de código ∪ fichas de `vendor_defaults`:
`alta.vendores`), con "Start with…" y sus prefijos o "Numbers", el día y
la hora de entrega y el correo; listo = códigos y entrega
(`vendorListo`), el correo no (LOOP sale por CSV); dos vendors con el
mismo prefijo se avisan (`choques`). Cada cambio se guarda al momento y
EN FILA (replaceMappings borra y reinserta): las reglas con
`replaceMappings` + `hydrateVendorMappings`, la entrega con
`saveDelivery` (sólo con día Y hora), el correo con `saveEmail` (nuevo:
`saveDefaults` manda la ficha entera y borraría el representante), un
vendor nuevo crea su ficha (`saveEmail(v, '')`) y el ✕ (dos toques) la
quita (`removeVendor`, nuevo). **No llama a `reapplyVendorMapping`**:
pone a TODO el inventario el vendor de su código (sin código, UNKNOWN,
aunque se hubiera puesto a mano) y reescribe la tabla entera.
**`replaceMappings` ya no deja la locación sin códigos**: comprueba el
borrado y, si el insert falla, vuelve a poner las de antes y dice lo que
contestó Supabase. Prueba: `test-alta-asistente`.

**Paso 2, la tabla A** (2026-12-02): sin productos, primero los nombres
(pegados, uno por renglón o dos columnas de Excel con el código; o el
master con `parseFile`), "Add N products" con `alta.anadir` (sólo lo que
no está) y relee el inventario (`inventory-realtime.recargar`). Luego una
fila por producto: código, vendor, precio, categoría, botella y el par
(desde el 2026-12-12, abajo "El par en Setup"; antes "—"). Lo propuesto de otras locaciones (`alta.indice`
de `leerOtras`) va en azul y cursiva, sólo en lo vacío, con "like Crown
Tavern" o "new to the account"; "Use" por fila y "Accept N suggestions"
(de cuatro en cuatro, con su avance). **Cada campo se guarda solo**:
`alta.guardarCampos` hace UN PATCH de esa columna por locación y nombre
(bsSaveItemFields reescribe el par y el on hand y repinta Inventory en
cada campo); el código va por `alta.guardarCodigo` → `BarStockItemEdit.
renombrar` (la función de la base), y su vendor sale de las reglas de
aquí. Inventory se repinta UNA vez al cerrar. Enter baja como en Excel,
pegar una columna rellena hacia abajo, casillas con "Vendor for N
selected". **Las filas no se reordenan mientras se edita** (`_orden`,
fijo al entrar): lo que ya estaba listo va abajo en "Ready · N".
**"Teach Jockey?"** (`alta.aprender`): tres o más códigos con las mismas
letras del principio, que las reglas no reconocen, TODOS con el mismo
vendor puesto a mano → propone la regla; uno distinto lo impide; "Yes"
la añade a las de la locación (`replaceMappings`, sin perder las demás).
Prueba: `test-alta-tabla`.

**El código, propuesto** (Axel, 2027-01-01: "No sugiere los codigos. Y
deberia"; `alta.codigoPara`). El código es del VENDOR: sólo se propone el
del que está puesto o propuesto. Primero el de otra locación con el mismo
nombre (dos distintos, ninguno; uno de letras, como se escriba aquí: ST →
STN). Luego el número de las facturas (`alta.leerFacturas`): el código de
artículo de PLCB y de Fine Wine ES el de LOOP con ceros delante (155 de 160
enlazados de Crown y W&B), y el producto de MarginEdge tiene que llamarse
igual. **PLCB factura lo de TODOS los vendors**: seis cifras o más son
pedidos especiales de Southern, Breakthru y Wine Merchant, así que sin
vendor sólo se propone uno de cuatro cifras o menos de PLCB, y con él LOOP.
"Use" y "Use the suggestions" pasan por `alta.usar` (el código por su
función y después lo demás). Jockey ese día: 52 de sus 133 sin código.
Pruebas: `test-alta-locacion` (2b), `test-alta-telefono` (3a), `test-alta-tabla` (1b).

**Paso 3, quién firma y los correos** (2026-12-02): lo mismo que Settings
› Sender y Recipients. "Signed by" (nombre, título, correo y teléfono de
`sender_profile`, con `saveProfile`, que manda los cuatro) y "Emails"
(Replies go to = `reply_to_email`, y "Morning email also to" =
`morning_recipients`). **`saveSettings` sólo toca lo que le llega**
(2026-12-02): cada columna, sólo si quien guarda la trae; lo que llega
vacío sí se vacía. Ponía a vacío lo que no le llegaba, y el Save de la
bienvenida vieja (`onboarding.js`, sólo el reply-to) borraba los
destinatarios de los reportes de la locación. Prueba:
`test-ajustes-locacion`. Un correo mal escrito no se guarda y se dice;
listo = quién firma y a dónde van las respuestas. El correo de cada
vendor está en el paso 1 ("Edit in step 1"). **La bienvenida vieja**
(`onboarding.js`, que pide Reply To y remitente a cualquier locación sin
ellos) espera `BarStockDeskAlta.decidido` y no sale si el asistente se
encarga (salía encima). **Y en una locación sin un conteo cerrado no sale nunca**
(Axel, 2026-12-02, en el teléfono: "el splash screen anterior sigue
apareciendo"): lo mira ella misma con `alta.hayConteo` (si no se puede
leer, tampoco), sin fiarse sólo de que Setup avise a tiempo. Prueba:
grupo 0 de `test-onboarding`. **El asistente es sólo del escritorio**: desk-shell
pone `.dk` también en el teléfono, así que mira `(min-width: 641px)` (el
ANCHO de mobile-shell) y en el teléfono contesta `decidido = false` al
momento. Prueba: `test-alta-correos`.

**Paso 4, las zonas (opcional)** (2026-12-02): la lista de `zones.js`
(`locations.zones`), la de Settings › Zones. Se lee con `cargar(true)` y
se guarda ENTERA con `guardarLista` a cada cambio (limpia vacíos y
repetidos). Las de las otras locaciones se ofrecen con un toque, sin
repetir (Bar y bar son una); ★ elige con qué zona empieza cada conteo
(`default_zone`), y quitar la ★ deja otra en su lugar. Sin zonas, Next
sigue: "Optional · you can skip it". Prueba: `test-alta-zonas`.

**Paso 5, las conexiones** (2026-12-02): dice cómo está cada una. Toast,
por `locations.toast_restaurant_guid` de la locación, **se conecta aquí**
(Axel, el mismo día: "la conexión a Toast, ¿no debe ser más fácil?";
lámina "Connecting Toast · without Supabase", A): sin restaurante, la
lista de los que abre el login (la acción `restaurants`, la de Developer
tools), con "In use · Crown" sin botón en lo que tiene otra locación, "This
login can't open it (403)" en lo que no abre, y PROPUESTO (azul, Connect)
el único libre que se llama como la locación (`alta.nucleo`: sin "the",
"tavern", y "+" = "&"); "Not listed? Paste its GUID" como salida. Connect
va al SERVIDOR, `vincular` de lib/toast.js (con "Location settings",
lib/integracion.js): lo guarda sólo si el login lo abre (se lee con SU
GUID; la llave de WJM no tiene "Restaurants: read" y esa lectura da 403 /
10010, así que entonces se piden las órdenes de ayer, UNA, con su GUID, lo
mismo que Sales (Jockey, 2026-12-12), ninguna otra locación lo tiene y ésta no tiene ya otro (cambiarlo
no se hace desde aquí), y escribe esa sola columna. Es la ÚNICA escritura
de Toast en `locations` que deja `test-toast-no-toca-conteo`: un cuerpo
con `toast_restaurant_guid` y nada más (otra columna sigue fallando; el
test lo comprueba). Después carga 90 días de ventas (`alta.toastHistoria`,
un `sync` por día, de ayer hacia atrás, saltando lo cargado), con su
avance, mientras la app siga abierta; un fallo se para, dice el día y
"Try again". Conectado sin ventas, "Load 90 days of sales". **MarginEdge
también se conecta aquí** (Axel, el mismo día: "¿por qué no podemos
conectar MarginEdge desde el teléfono?"; lámina "Setup · the welcome,
MarginEdge and the master file", 2): igual que Toast, los restaurantes
que ve la clave (`alta.meRestaurantes`), "In use · Crown" en lo que tiene
otra locación, el que se llama como ésta propuesto, y Connect por el
SERVIDOR (`vincular` de api/marginedge.js: "Location settings", que la
clave lo vea, que ninguna otra locación lo tenga y que ésta no tenga ya
otro; escribe SÓLO `marginedge_unit_id`). Antes el navegador lo escribía
directo (`guardarUnidad`) sin mirar a las demás. **Settings › MarginEdge
también pasa por ahí** (el mismo día): `guardarUnidad` llama a `vincular`
con `cambiar` (allí se puede elegir OTRO restaurante, como siempre; el de
otra locación, nunca), lanza con lo que contestó el servidor (decía
"puede que falte la columna marginedge_unit_id" ante cualquier fallo) y
"Set up MarginEdge" se para sin copiar el catálogo. Después lo mismo que su asistente de Settings
(`marginedge-connect.conectar` con `guardado`): el catálogo, las facturas
del ciclo y lo obvio emparejado, con su avance paso a paso (`alCambiar`);
lo demás por emparejar, en Settings › MarginEdge, en la computadora.
**Ojo con `marginedge-connect.js`**: tenía DOS `function paso` en el mismo
IIFE; gana la última (la que sólo devuelve HTML, hoy `pasoVista`), así
que el avance de "Set up MarginEdge" no se movía hasta terminar.
Conectado, "Open" lleva a su panel de Settings. TripleSeat, por
`bar-packages.locacionDe` (Jockey, 15362), con su hoja y su consumo
medido: sin hoja sale "◐ Needs its sheet", no "Connected" (lee los
eventos pero no reconoce ningún paquete); Harvest, "Not used here". Lo
que no se puede leer, con lo que contestó. Pruebas:
`test-alta-conexiones`, `test-me-vincular` y el último grupo de
`test-conectar`.

**Paso 6, la gente (opcional)** (2026-12-02): el escritorio no tiene
pantalla de People, así que el paso lleva lo justo para abrir una
locación, con las acciones de People del teléfono (`api/admin.js`): quién
entra ya aquí (rol, "Waiting for PIN"), "+ Give access" a quien está en
otras locaciones (`setPerson` con sus locaciones de antes MÁS ésta:
`locationIds` REEMPLAZA, mandar sólo ésta le quitaría las demás) y "Add a
person" sin PIN, sólo aquí (`createPerson`, con correo opcional): el
código sale una vez en el paso; sin código de vuelta, dice cómo sacarlo.
Sin Owner entre los roles; cambiar rol, permisos o pausar, en People del
teléfono. Sin el permiso "People and roles", lo que contestó el servidor,
y Next sigue. Prueba: `test-alta-gente`.

**Paso 7, el primer conteo** (2026-12-02): cuántos productos están
listos y cuántos no ("Fix in step 2"; lo que falta NO bloquea, sin
productos sí), y "Start the first count" por el camino del botón del
ciclo: con el ciclo sin abrir, `BarStockWeeklyCycle.empezarDeNuevo()`
(con todo a 0 no pregunta) y luego el escáner; con un conteo abierto,
"Continue the count", sin tocar el ciclo. Con Count a secas salía el
aviso de "mixes this week with last week's numbers", falso en una
locación sin semana anterior. **El alta termina con un conteo CERRADO**,
no con un botón: con `inventoryUpdated`, si `hayConteo` ya dice que sí,
"Setup" se va sin recargar. Prueba: `test-alta-conteo`.

**En el teléfono** (2026-12-02, lámina "Setup on the phone", B: "el
teléfono revisa, la computadora escribe"): `src/mobile-alta.js`
(`BarStockMobileAlta`), UNA pantalla fija (`.m-alta`, como Counts) con los
siete pasos y cómo va cada uno; "Setup Jockey" en la banda. Vendors,
Products, Emails y Connections dicen "Computer" y lo que les falta, y no
son botones (no llevan a ningún sitio). Zones y People abren SU panel de
Settings (`BarStockMobileSettings.abrirPanel`, el de siempre), y First
count y el botón fijo (`#maGo`, el cristal azul de Done) empiezan el
conteo. **Las reglas de "listo" son UNA** en alta-locacion.js
(`correosListos`, `conexiones`, `empezarConteo`, `resumen`), y el
escritorio las usa también. Se abre sola en una locación sin conteo
cerrado (sólo en el teléfono, con permiso; si no se puede leer, no), con
"Setup" en More (`#mMoreAlta`) hasta que se cierra el primer conteo; su
`decidido` también calla la bienvenida de antes (onboarding.js). Prueba:
`test-alta-telefono`.
**Todo desde el teléfono** (Axel, el mismo día, con una captura de esa
pantalla: "creo que sí debemos permitir set up desde el móvil"; lámina
"Setup on the phone · every step, right there"): cada fila abrirá su
paso, una pantalla con "Setup" de vuelta en la banda y Next abajo, por
pasos. **Hecho: 2 Products, A** ("un producto a la vez, desde el
principio", frente a la lista C): directo al primero al que le falta
algo, tarjeta tras tarjeta (`_p.cola`, fija al entrar: completar uno no
lo hace saltar), con CODE, VENDOR, PRICE, CATEGORY y BOTTLE (lo que falta
con su rótulo en ámbar; vendor, categoría y botella son chips), lo
propuesto de las otras locaciones en chips azules discontinuos "Use $24.00"
y "Use the suggestions" si hay más de uno, "Next ›" y al final "Back to
Setup". Sin productos, los nombres pegados ("Add N products"). **Es la
misma cuenta que la tabla del escritorio**: botellas, categorías, vendors,
lo propuesto y el guardado de un campo salieron de desk-alta a
alta-locacion (`BOTELLAS`, `categorias`, `nombresVendors`,
`sugerencias`, `guardarUno`), y los dos las usan. **Hecho: 1 Vendors**
(el mismo día, como en la lámina): una fila por vendor con lo que le
falta ("✓ Codes STN · Wed 4:00 PM" o "Codes and delivery missing", el
correo no cuenta), "Add a vendor" con los de las otras locaciones y uno
nuevo por su nombre, y su ficha: CODES AT JOCKEY ("Start with…" con sus
prefijos o "Numbers"), DELIVERY ARRIVES (el día en chips y la hora; sin
los dos no se guarda medio horario), ORDERS GO TO y "Remove this vendor"
con dos toques. "Next: Products ›" lleva al paso 2. Guardar un vendor
también es UNO: `cambiarVendor`, `anadirVendor`, `quitarVendor` y
`guardarReglasDe` salieron de desk-alta a alta-locacion; devuelven lo
que hay que guardar y cada pantalla lo pone en SU fila (replaceMappings
borra y reinserta). **Hecho: 3 Emails**: Sender y Emails de Settings
en una pantalla (SIGNED BY, TITLE, THEIR EMAIL, PHONE; REPLIES GO TO y
MORNING EMAIL ALSO TO, en ámbar lo que falta para estar listo), cada campo
al salir de él con `alta.cambiarCorreo` (también salió de desk-alta: el
remitente con sus cuatro campos, los ajustes con TODO lo que ya tenía la
locación; un correo mal escrito lanza y no se guarda), y "Next: Zones ›"
abre su panel de Settings. **Hecho: 5 Connections**, y con él ya no
queda nada en "Computer": Toast se conecta como en el escritorio (los
restaurantes del login, el propuesto con Connect, "In use · Crown" sin
botón, pegar el GUID) por `alta.toastVincular`, y después la historia de
90 días con su avance (`_hist`, fuera del paso: sigue al volver);
MarginEdge igual que en el escritorio (la lista, Connect por el
servidor y su avance) y TripleSeat, si tiene su hoja. "Next: People ›" abre su panel. La banda
de Setup dice cuántos pasos de los que cuentan están listos ("2 of 4
steps ready").

**Previous y quitar el vendor en Setup › Products** (Axel, 2026-12-12,
con captura: "necesito botón previous por si cometimos un error en el
anterior" y "no te da la opción de dejarlo sin proveedor"). Desde el
segundo producto, ‹ redondo (`#maAnt`, `data-p="ant"`) a la izquierda de
Next en un bloque fijo encima del menú (`#maAcc`, como `#tbAcc`/`#mhAcc`;
dentro, `#maGo` deja de ir fixed por su cuenta). También en la pantalla
final, para volver al último. Vuelve aunque el anterior ya esté listo: la
cola guarda los nombres con los que se abrió. **Tocar el vendor elegido
lo quita**: se guarda vacío, que `guardarCampos` vuelve UNKNOWN, y el
producto cuenta otra vez como "missing something" (VENDOR en ámbar).
`desk-ficha.css` regenerado (lleva `#maAnt` en la lista del cristal).
Prueba: 3b de `test-alta-telefono`.

**El par en Setup** (Axel, 2026-12-12, lámina "Setup · the Par", A: al
cargar sólo los nombres, el paso 2 pedía código, vendor, precio, categoría
y botella, pero no el par; "entre las principales, fácil de poner y grande
y visualmente accesible"). En el teléfono es el PRIMER campo de la
tarjeta: − / el número / +, grandes (`.m-altp-par`), y tocar el número
abre el teclado de la app (`BarStockNumPad`, sin `<input>`: nada de zoom
de iOS); en el escritorio, una columna de la tabla (`.alt-par`, también
con menos de 1100 px). **El par cuenta como lo que falta** (`CAMPOS` de
alta-locacion lleva `suggested`): lo que sólo tenía el par vacío vuelve a
la cola de uno en uno. **Y nunca se propone de otra locación** (Axel: "el
par es adaptado a cada restaurante"): `indice` no lo lee y no hay "Use" ni
azul para él; lo demás sí se sigue proponiendo. Se guarda como cualquier
campo (`guardarUno` → un PATCH de `suggested`, en botellas enteras).
Prueba: 3p de `test-alta-telefono` y los del par de `test-alta-tabla` y
`test-alta-locacion`.

**La bienvenida** (Axel, 2026-12-02, lámina "the welcome (W2)", A: "el
logo de BarStock en lugar del emoji y una descripción breve de todo lo
que hace por ti", y el master "en esta pantalla"): sale cada vez que
Setup se abre SOLO **mientras el alta no se ha empezado**, y eso lo dicen
los DATOS (Axel, el mismo día: "aparece siempre mientras el wizard no ha
sido iniciado"; iniciado = "master o vendors configurados"):
`alta.empezado()`, la locación tiene algún producto o alguna regla de
código de vendor. Si no se puede leer, no sale (no se enseña a ciegas).
Primero se apuntaba en `localStorage` al verla: el teléfono no sabía de
la computadora y "Start without it" la apagaba para siempre. Lo decide
`arrancar` (`abrir({ bienvenida })` en el teléfono, `abrir(null, {
bienvenida })` en el escritorio); abierto desde More o la barra, no. "What is Setup?" (al
pie de la lista del teléfono y en el renglón del paso del escritorio) la
vuelve a enseñar, con "Back to Setup". El logo (el de la banda en el
teléfono, el de `#headerLogo` en el escritorio), "Let's set up Jockey",
lo que hace BarStock (seis renglones), los tres bloques de Setup y lo que
conviene tener a mano: el texto vive UNA vez en alta-locacion (`QUE_HACE`,
`BLOQUES`, `A_MANO`). El botón es **Upload the master file**: la misma
lectura del paso 2 (`alta.leerMaster`: parseFile, deFilas, separar y
`fila`, con el vendor del código de ESTA locación) que CUENTA antes de
añadir (productos, con código, vendor sacado del código, ya están), y
"Add N products" (`alta.anadirMaster`: sólo lo nuevo, on hand y par a 0,
y relee el inventario) lleva al paso 2. "Start without it", al paso 1
(sin apagarla: vuelve a salir hasta que haya productos o códigos).
Prueba: `test-alta-bienvenida`.

### Settings › Locations (2026-12-02, lámina B)

Axel: "no tengo ninguna opción para crear o eliminar locaciones" (crear
existía, escondido en Admin del escritorio; borrar no). En el teléfono,
Settings › People › *Locations* (`src/mobile-locations.js`), sólo para
Axel o un Owner (`puedeVer`; decide `api/admin.js`, `locaciones()`): una
tarjeta Tinta por locación (productos, último conteo o "setting up",
gente, Toast · MarginEdge · TripleSeat), su ficha y "+ New location"
(`#lcNueva`, fijo donde Done). Crear da acceso a quien la crea y a Axel,
y "Open … and set it up" la abre: Setup sale solo. **Archive no borra
nada** (migración 048, `archived_at`/`archived_by`, corrida por Axel el
2026-12-02 y comprobada): sale del selector
(`location-access`), de la carga de Toast y del correo de la mañana, y
Restore la devuelve; la última activa no se archiva. **Delete sólo sin
ningún conteo cerrado y escribiendo el nombre**, por
`delete_location` (048), en UNA transacción: 25 tablas caen en cascada
pero ~20 guardan la locación SIN llave (por `location_id` o
`location_name`: count_sessions, toast_sales, stock_checks…) y quedaban
huérfanas; la función las saca de information_schema al correr (no
toca app_logs ni el respaldo de agosto) y sólo la puede llamar
service_role. Probada contra Postgres 16. Lo que lee la columna nueva
pide `*` (o `select=*`): sin la 048 corrida, nombrarla hacía fallar la
lectura. **En el escritorio** (2026-12-02, lámina "Locations · on the
desktop", A: "es la que sigue el estilo de la aplicación"):
`src/desk-locations.js` y `styles/desk-locations.css`, la sección
Locations de la barra lateral, chica junto a Settings y Admin y sólo
para quien la ve en el teléfono (`ver` en ITEMS de desk-shell, mirado en
cada `cuentas()`: la sesión llega después de montar la barra). La forma
de Transfers: las locaciones a la izquierda, la elegida a la derecha con
sus cuatro cifras, conexiones y si se puede borrar, Archive / Delete (o
Restore) en LA barra de cristal; Active · Archived en el header y el +
verde, New location, en el mismo panel. Lo de dentro es UNO con el
teléfono: `BarStockMobileLocations` da `leer`, `llamar`,
`salirSiEsEsta`, `abrirLocacion`, `tono`, `iniciales`, `cuando`. El
"Create location" de Admin sigue y pasa por `locaciones()`. Prueba:
`test-locaciones` (grupo 10, el escritorio). **Con sus logos** (Axel, el
mismo día, lámina "Locations · with their logos", A): el logo de cada
restaurante donde iban las iniciales, en los dos, y la ficha lo lleva
grande; sin logo (Harvest, DEVELOP, una nueva), las iniciales. Viven en
`assets/locations/`, ya preparados para la Tinta (Crown venía negro sobre
negro: el texto pasó a blanco y la corona sigue roja; Will's & Bill's
sobre crema: blanco y su dorado). UNA regla por el nombre,
`mobile-locations.logo`/`insignia` (Will's & Bill's también con "+"); si
se cambia un archivo, se sube `V_LOGO`. **El 2026-12-03, Crown y Will's &
Bill's rehechos** de las versiones buenas de Axel (`V_LOGO` 2): Crown a 880
de ancho, W&B a los 512 de su foto; lo negro a blanco y la corona y el
dorado en su color sólido (`logos-loc.py` en el scratchpad). El mismo día
W&B, REDIBUJADO en vectores (no hay imagen de más de 512 px; `V_LOGO`
3): el negro y el dorado calcados por separado con potrace, a 1200 de
ancho (`wbvec/vec.py` en el scratchpad).

### Cambiar de locación: la pantalla (2026-12-02, en curso)

Axel, sobre láminas: la pastilla de locación (Home del teléfono y barra de
arriba del escritorio) deja de abrir una lista de nombres y abre una
pantalla con una tarjeta por locación a la que tiene acceso, con lo de
HOY hasta el último sync. **Diseño aprobado, sin construir**: la tarjeta
C2 (Net sales con su "vs usual" a ESTA hora, Liquor & wine en ámbar,
Events de TripleSeat si los hay y, debajo, "N% liquor & wine" con una
barra partida: Liquor & wine resaltado, Beer y Food & other en gris);
la pastilla, P2 con SÓLO el logo (sin logo, el nombre); en el teléfono una
pantalla propia con Sync all donde Done y ↻ en cada tarjeta; en el
escritorio una VENTANA que baja de la pastilla, en lista (una fila por
locación), con el vidrio de la app; y la cortina de "Switching to" pasa a
ser el logo grande y "Opening …". Decidido con Axel: **Liquor & wine =
licor + cócteles + vino + Banquet Beverage** (el open bar: sus tragos se
timbran a $0 y el dinero entra como el paquete por invitado); la cerveza,
fuera. **Events NO se suma** a Net sales: las fiestas se cobran casi
todas por Toast y ya están dentro ("≈ included in Net sales"). La caja
Events es el TOTAL DE LOS CONTRATOS de TripleSeat de ese día, sólo
informativo (Axel, 2026-12-02: "ni sumarlo a los net sales, ni
descontarlos […] para dar una idea general de cuánto se está generando
por fiestas"). Sync all sincroniza a la vez cada locación con Toast a la
que tiene acceso.

**Paso 1, los datos (hecho):** `sync` guarda además el dinero de TODO el
día, comida incluida, por categoría de venta y por hora de Nueva York, en
`toast_sales_days.totals` (migración 049; `totalesDelDia` de lib/toast.js:
la misma regla de hora que la bebida, sólo importes por categoría, sin
artículos ni texto; una línea sin precio se cuenta, no es $0). Sin la 049
la carga sigue y lo dice. `bsToastHistoria(90, { sinTotales: true })`
rellena los días de atrás. **Paso 2:** 049 corrida por Axel el
2026-12-02 y Crown rellenada (91 días). **Paso 3, medido contra el Sales
Summary de Toast (Axel, 2026-12-02): Net sales = la suma de TODAS las
categorías MENOS "(no sales category)"**. Sábado 28 de noviembre, Crown:
BarStock $28,508.84, Toast $27,983.84, la diferencia justo los $525 sin
categoría. Los **Deposits SÍ cuentan** (miércoles 21 de octubre: $11,283.11
en los dos, con $500 de Deposits): el depósito de una fiesta es venta del
día en que se cobra, no del día del evento. Se descarta al LEER, no al
guardar (cada categoría está aparte). En 90 días de Crown, Liquor + Wine +
Banquet Beverage es ~22 % del Net sales (Food 57 %, Banquet Food 10 %,
Beer 6 %): las láminas usaban 50 %, inventado. Will's & Bill's también
rellenada (22.8 %; no tiene categorías de Banquet). **Paso 4a, la puerta
(hecho):** `sync` y `vincular` sólo para una locación con fila en
`user_location_access` de quien llama (`sesion()` de lib/integracion.js);
antes bastaba el permiso del rol y el navegador podía mandar cualquier
id. Si el acceso no se puede leer, 500 con lo que pasó, sin sincronizar.
Prueba: "sólo en una locación a la que tienes acceso" en `test-toast-api`.
**Paso 4b, el contrato (hecho):** la acción `eventos` de lib/tripleseat.js
da en cada evento `contrato` = `actual_amount` del detalle (las líneas del
contrato, comida y bebida, SIN impuesto ni servicio; Axel lo eligió frente
a `grand_total`, 2026-12-02: se lee como el Net sales). Medido en Crown:
866.15 + 221.12 de impuesto y servicio = 1087.27 de `grand_total`; el
depósito y `amount_due` no viajan. Ojo: en un Consumption Bar el contrato
casi no trae bebida (se cobra luego en Toast); en un open bar, el paquete
sí va. Prueba: el último grupo de `test-tripleseat-api`. **Paso 4c, las
cifras de hoy (hecho, sin pantalla):** `src/locaciones-hoy.js`
(`BarStockLocacionesHoy`). `calcular(dias, hoy)` da de la fila de hoy Net
sales, Liquor & wine (licor, cócteles, vino y Banquet Beverage), cerveza y
lo demás; el "usual" de la parte de licor y vino, contra la MEDIANA de los
mismos días de la semana (hasta 8, cerrados y completos, con totales; con
menos de 3, sin usual) A LA HORA del último Sync (la hora en curso a
prorrata; la madrugada es el final del día); con el día cerrado, contra el
día entero. **Net sales va contra el AÑO PASADO** (Axel, 2026-12-26, "se
supone que debería comparar contra el año pasado"; antes iba contra ese
"usual" y la píldora no lo decía): `ano`, con la `pareja` de Sold en el
Home (ventas-ano: 364 días antes, un festivo con su festivo) y a la misma
hora; la semana, la suma de las parejas de sus días. La píldora dice "vs
2025"; con un solo día pareja sin cargar no hay porcentaje: "2025 not
loaded" (o "2025 incomplete" en la semana), nunca vuelve a "usual".
`leerDias` pide aparte sólo esos días pareja. Sin fila de hoy
o sin totales, `sinHoy`: no enseña $0. `deLocacion`/`deTodas` leen ocho
semanas de `toast_sales_days` y los eventos DEFINITE de hoy de TripleSeat
(la suma de `contrato`, uno sin él aparte) y nunca lanzan: cada locación
dice su error sin tumbar a las demás; sin Toast (Harvest) no se lee.
`sincronizarTodas` pide `sync` de hoy a las que tienen Toast, a la vez,
cada una con lo que contestó. Prueba: `test-locaciones-hoy`. **Paso 4d,
la pantalla del teléfono (hecho):** `src/mobile-cambiar-locacion.js`
(`BarStockMobileCambiar`), la abre la píldora del Home (`abrirLocs` de
mobile-home; la hoja de nombres queda sólo si el módulo no cargó). Fija
como Counts (`.m-lhoy`, en la regla de `:has` que esconde lo de debajo),
"Locations" en la banda: la de aquí primero con su borde verde; cada una
con Toast, la tarjeta C2 (Net sales y su píldora, Liquor & wine, Events
sólo si hay, la parte de licor y vino con su barra y su leyenda); sin
Toast (Harvest), una fila con ›. Las tarjetas NO son `<button>`: llevan
dentro el ↻ (un botón en otro no es HTML válido). Tocar una la abre
(recarga, como antes); la de aquí sólo cierra. ↻ sincroniza ésa y, si es
la de aquí, avisa `toastSalesUpdated`; "Sync all · N" (`#lhSync`, el
cristal de Done) todas las que tienen Toast; un fallo, "Sync failed · lo
que contestó" en su tarjeta. `location-access` da ahora
`toastRestaurantGuid`. **A pantalla completa** (Axel, el mismo día: "esa
barra debería desaparecer"): con `.m-lhoy` abierta, `#mTabs` y su suelo
`#mFloor` van en `visibility: hidden` y Sync all baja al borde (14 px
sobre la zona segura); al cerrar vuelven. **Las tarjetas, dibujadas desde
que se abre** (Axel, el mismo día: "es raro entrar y que no haya nada y que
después cargue solamente estas tarjetitas y que después se agranden"):
la lista de locaciones no se vuelve a pedir (la del Home,
`BarStockMobileHome.locaciones()`, la que leyó la píldora del escritorio
o la última leída: cambiarla es recargar), y mientras lee cada tarjeta ya
lleva sus cajas, su barra y su leyenda con el brillo de "On the shelf"
(`.m-cf-esq`) donde irán las cifras. Las cajas miden lo de la de Events
(rótulo, cifra y dos renglones) y las filas del escritorio 90 px: Events
no se sabe hasta leer y la tarjeta crecía al llegar. Prueba:
`test-cambiar-locacion`. Falta: Jockey si
tiene Toast. **Paso 4f, la cortina (hecho):** al cambiar de locación ya no
dice "Switching to" con la píldora: el logo grande de la locación y, debajo,
"Opening Crown Tavern"; sin logo (Harvest, DEVELOP), el wordmark de BarStock
y la misma línea. La RUTA del logo la guarda `setActiveLocationName` en
`sessionStorage['barstock.switchingLogo']` con `mobile-locations.logo` (la
cortina se pinta antes de que cargue ese módulo: no se repite la regla), el
script en línea de la cortina sólo acepta una ruta de `assets/locations/` y,
si la imagen no carga, vuelve el wordmark. Prueba: el grupo 4f de
`test-cortina-locacion`. **Sin saltos** (Axel, 2026-12-03: el logo
bajaba de golpe y volvía a subir con cualquier cambio): mientras está,
un campo que recibe el foco lo suelta (el login de debajo abría el
teclado detrás), el bloque va a una altura fija (`--lc-cy`, de
`__bsCentro`, la misma medida que usa la llegada de una versión), el
fondo se pasa 140 px por abajo, y la página vuelve arriba antes de
recargar y al levantarse. **Y cualquier arranque de la app instalada,
también** (Axel, 2026-12-05: al abrirla por primera vez en el día salía
bajada): iOS la recarga tras sacarla de memoria y le devolvía el scroll.
Un script en línea del <head> (`__bsArriba`) pone `scrollRestoration`
en manual y la página arriba sólo en la app instalada (en el navegador,
una recarga a mano sigue donde estaba), y `auth.js` vuelve arriba al
quitar el login la primera vez. Prueba: `test-arranque-arriba`. **Y la barra de pestañas vuelve** (Axel, el
mismo día, en video: tras cambiar de locación el Home salía sin ella):
soltar el foco dentro del aviso hacía que el armazón recibiera "lo
soltó" ANTES que "lo recibió" y se quedaba con `m-kb` (teclado
abierto, barra escondida). `mobile-shell.alEnfocar` sólo cree en el
teclado si el campo SIGUE con el foco; vale también para la llegada de
una versión. Prueba: `test-barra-tras-cortina`. **Paso 4g,
la píldora del teléfono (hecho, antes que el escritorio: Axel la echó en
falta al ver la pantalla):** con logo, SÓLO el logo y el ⌄
(`.m-pill.con-logo`, `.m-pill-logo`; el nombre va en `aria-label`); sin
logo, el punto y el nombre de siempre. El logo es `mobile-locations.logo`,
así que mobile-locations carga ANTES que mobile-home. Prueba: 1b de
`test-cambiar-locacion`. **Paso 4e, el escritorio (hecho, DA en lista):**
`src/desk-cambiar-locacion.js` y `styles/desk-cambiar-locacion.css`. La
píldora de la barra de arriba lleva sólo el logo (`.bs-loc-chip.con-logo`,
oscura también en el claro: los logos son blancos; el nombre sigue en
`#bsLocName`, escondido). Tocarla abre `#dkCambia` (NO `#dkLoc`: es la
sección Locations), una ventana que baja de ella con una fila por
locación: logo y nombre, Net sales y su píldora, Liquor & wine, Events, la
parte de licor y vino con su barra y ↻; "Sync all · N" arriba; Esc, un clic
fuera o la píldora la cierran; una fila abre esa locación. Con menos de
1180 px se va la parte de licor y vino. **El estado, la lectura y el Sync
son UNO**: `BarStockMobileCambiar.controlador(alCambiar)`, el del teléfono
(los dos sólo pintan). El `<select>` invisible de location-access se
quita en el escritorio (`body.dkl-on`): abre su lista al APRETAR, antes
que cualquier clic. Cuántas locaciones hay se pregunta al tocar, no al
cargar (al cargar puede no haber sesión). El clic se escucha en captura en
`.bs-loc-wrap` y no llega al onclick del chip. Prueba: 7 de
`test-cambiar-locacion`. Prueba: "sync: guarda el total de la locación" en
`test-toast-api` y `sinTotales` en `test-toast-historia`.
**Días y semanas de antes** (Axel, 2026-12-03, lámina "Locations · past
days", C: "una opción para ver ventas de días o semanas anteriores"; y
"cada tarjeta, su semana", no sólo el total): arriba de la pantalla del
teléfono, la tira de la tarjeta de Toast (sus clases `.m-ts-sem`,
`.m-ts-g`, `.m-ts-d`, en una tarjeta `.m-lh-sem`): ‹ › de semana en semana
(lunes a domingo, hasta `MAX_ATRAS` = 12, las ventas cargadas), en medio
la semana y el total de TODAS las locaciones, y una barra por día. Tocar
un día pone ese día en cada tarjeta; otra vez, o tocar la semana, la
semana entera de CADA locación; lo que aún no llega va apagado a la
altura de lo normal. De entrada, hoy (lo de siempre). El "usual" de la
semana de una locación (`calcularSemana`) es la mediana de sus ocho semanas de
antes sobre los MISMOS días (hoy a medias, a la hora de su Sync), y una
semana de antes cuenta sólo con TODOS sus días cargados y cerrados: un
día sin fila es un día sin cargar (el lunes cerrado sí tiene fila). Se
lee una vez por semana y locación (`leerSemana`: sus días desde ocho
semanas antes y sus eventos de lunes a domingo); cambiar de día es
`vistaDe` sobre lo leído. ↻ sólo donde entra hoy; Sync all sigue (hoy).
Los eventos sólo existen desde la carga diaria (2026-12-02). El estado
vive en el controlador (`k`, `dia`, con su contador `genV` aparte del del
Sync). **También en el escritorio** (Axel, el mismo día: "ponlo en el
escritorio también"): la ventana `#dkCambia` lleva la MISMA tira
(`tiraHtml`, con la clase `dkl-sem`: ‹ semana › a la izquierda, las barras
a la derecha), y la línea de cada fila y la cabeza salen de `leyenda` y
`rotulo`, las del teléfono; sus estilos, bajo `#dkCambia` en
desk-cambiar-locacion.css. Un clic que repinta la ventana para su
propagación: lo tocado dejaba de estar dentro y el clic de fuera la
cerraba. Pruebas: grupo 8 de `test-locaciones-hoy` y de
`test-cambiar-locacion`, y el final del grupo 7 (el escritorio).

### Costs se llena solo (2026-12-12, lámina v9 "check only")

Axel: "que se llene solo, yo lo reviso antes de aprobarlo". El Cost
Report de escritorio no se toca (una locación sin integraciones lo
llena a mano igual); el teléfono tiene ahora More › Costs y una cuarta
pestaña Costs en el Home (opción A).

- **`src/cost-autofill.js`** arma la semana (lunes a domingo, NY) y no
  escribe nada. `calcular` es pura; `leer(desde, hasta)` lee con
  `BarStockRest.leerTodo`. Sus decisiones, en sus palabras: el proveedor
  es el de la ORDEN de BarStock con la que casa la factura
  (`invoice_order_links`, si no el producto de la línea en una orden de
  los 10 días antes; lo que no casa en una factura que sí casó hereda su
  proveedor); sin orden, cuenta sólo si el proveedor de MarginEdge es de
  bebida por su historial de 90 días (≥ 50 % vino+licor; así quedan fuera
  las fresas de Whole Foods marcadas LIQUOR); el transfer de McKenzie va
  con su signo en la fila TRANSFERS (compra de quien recibe, se resta a
  quien manda); ventas de vino y licor ANTES del descuento, sin Banquet
  Beverage. LOOP se guarda como "LOOP / PLCB", el nombre del Cost Report.
- **`gross`** en `toast_sales_days.totals` (lib/toast.js,
  `totalesDelDia`): preDiscountPrice por categoría y del día. Sin
  migración (jsonb). Los días guardados antes sólo tienen `net`: Costs
  usa el neto y lo dice ("N days are after discounts") hasta que se
  vuelvan a cargar de Toast.
- **`src/mobile-costs.js`**: lista (la semana pendiente en ámbar, 4
  semanas en barras, las aprobadas con la palomita verde), historial
  (3/6/12 meses, huecos sin reporte, por mes), una semana guardada y la
  revisión (metas, año pasado y ventas a mano con el num-pad de dinero:
  `enteros`/`decimales`). Aprobar = `BarStockCostReportCloud.saveReport`,
  la misma tabla y forma que el escritorio; antes relee la lista para no
  guardar dos veces. Todo es dinero: sin `ver_dinero` no sale en More y
  la pestaña del Home va con el candado. La pestaña lee sólo al abrirse.
- El botón Approve & save week lleva `id="msSave"`, el de los Save de
  Settings, para entrar en las reglas de `mobile-app.css` que lo dejan
  fijo encima del menú y en Liquid Glass (Axel, 2026-12-12). Un botón
  de abajo con id nuevo tiene que entrar en esas listas o reusar un id
  que ya esté; si no, rueda con la página.
- Pruebas: `test-costs-automatico` y el grupo 049 de `test-toast-api`.

### Costs del escritorio, con el diseño nuevo (2026-12-12)

Axel: "primero deberías empezar por el cost de escritorio con el diseño
nuevo". Reports › Costs del escritorio es Costs del teléfono con la forma
de los reportes del escritorio (la de Counts).

- **`src/desk-costs.js`** monta `#dkCost` DENTRO de `#costReportSection`
  (las entradas siguen: la barra, la tarjeta del Home, el mini menú) y
  registra `costReport` en el header. Vistas: Weeks (la pendiente en
  ámbar, barras de 12 semanas con `MC.barras`, aprobadas por mes con la
  palomita), Months (sumas de las semanas y los periodos de 4 semanas
  guardados a mano, que en el teléfono no salen), una semana (resumen,
  Wine & liquor contra meta y año pasado, compras con su parte; ‹ › entre
  semanas; Export PDF/Email; ⋯ Edit/Delete) y la revisión (ventas, metas,
  año pasado y notas en campos; Approve & save week en la barra de
  cristal del pie).
- **No calcula ni guarda nada suyo.** Lee `BarStockMobileCosts.datos()`,
  escribe en la misma revisión con `fijar` (lo escrito en un sitio se ve
  en el otro) y aprueba con `aprobarSemana('desktop')`, que es la del
  teléfono (relee la lista antes; la nota dice "approved on the desktop"
  y lleva delante las notas que él escriba). Borrar usa
  `BarStockCostReportCloud.deleteReport`, con confirmación.
- **El Cost Report de siempre se queda** en la misma sección: ⋯ › Classic
  report (`.dkx-clasico`) lo enseña con todo (una semana a mano para una
  locación sin MarginEdge ni Toast, el mensual, Compare, Import/Export).
  Export de una semana carga la semana en su formulario (`_loadReport`;
  si se aprobó después de pintar su lista, primero `_renderHistory`) y
  llama a su `generatePdf` u `openEmailCostReportModal`.
- "Report last week" del Home (`focus-stats.startLastWeek`) abre la
  revisión; si esa semana no se llenó sola, lo de antes (el Cost Report
  con la semana elegida).
- Sin `.dk` no se ve nada nuevo (`#dkCost { display: none }` fuera del
  escritorio nuevo). Campos a 16 px (test-zoom-ios).
- Pruebas: `test-costs-escritorio`.

### Variance y el marcador de semana de eventos, fuera (2026-12-12)

Axel: "se pueden ir los dos. Si en algún momento necesitamos un marcador
de ese tipo, lo diseñamos de nuevo y adaptado a la necesidad de ese
momento. … para el estado actual de la aplicación tiene cero utilidad".
Antes de borrar pidió comprobar que nada encadenado se cayera; el mapa:

- **Se fue** (sólo lo usaba Variance, sólo escritorio): `consumption-match`
  (.js y .css, con el interruptor Event week, la subida de ventas en Excel
  y Exclude), `consumption-report.js` (PDF y correo), `sales-fix.js`,
  `count-fix.js`, `api/send-theoretical-report.js` (deja una ranura de
  Vercel), las ventanas `#cfModalBg`, `#sfModalBg`, `#cmEmailModalBg`,
  `#consumptionSection`, la pastilla, la entrada de la barra, la tarjeta
  de la portada y del Home (`rep-consumption`, un orden guardado que la
  tenga se ignora solo) y el paso "Upload this week's sales · Open
  Variance" del cierre de conteo (sin nada que pedir dice "Nothing to
  order right now" y el botón es Done).
- **Se queda igual**: `theoretical-usage.js` entero (lo usan count-finish,
  count-report, focus-stats, item-edit), Fix the count de Counts
  (`count-arreglo` → `count-report.arreglar` → `savePourFix`), y la
  exclusión de semanas de evento en Pour·IQ y los pares
  (`par-intelligence`, que además sigue marcando sola una semana cuando
  un conteo salta), `product-weeks`, `item-info`, `count-insight`.
- **Supabase sin tocar**: ninguna vista, trigger ni función lee
  `is_event_week` (el perfil de las 2 AM tampoco); ninguna de esas tablas
  está en Realtime. Quedan los datos: la semana del 16 de noviembre de
  Will's sigue marcada, y las ventas subidas a mano (hasta la semana del
  31 de agosto), 12 exclusiones, 4 overrides y 5 aliases siguen
  aplicándose donde se aplicaban.
- `count-panel.css` hereda lo que `consumption-match.css` le sumaba sin
  querer a `.cf-warn` y `.cf-row` (cargaba antes), para que el cierre de
  conteo se vea igual.
- Pruebas: `test-arreglar-conteo` (grupo 6), `test-armazon-escritorio`,
  `test-home-escritorio`, `test-index-cuentas` (6j: 8 hermanos),
  `test-logo`.

### Atrás desde la ficha: a donde se estaba (2026-12-25)

Axel: "el botón atrás debería regresarme a ese artículo en Trends, y en
su lugar me regresa a Do we have con una búsqueda en blanco". La ficha
vive en Buscar; `abrirItem` pasa por allí desde Trends, Home, Toast e
Inventory.

- **`BarStockMobile.recordar()`** se llama antes de irse y devuelve cómo
  volver: la misma pantalla, repintada con `regresar` (o `refrescar`), con
  lo rodado y con su propio atrás. `volver()` no: llama a `show()`, que
  empieza de cero. Quien abra una ficha usa `abrirItem` y no hace nada más.
- `dePaso(vuelta)`: Buscar con una ficha no cuenta como sitio. Un aviso
  que abre Trends desde ahí no vuelve a una búsqueda en blanco.
- Trends recuerda igual quién la abrió (More, una orden, un aviso).
- Prueba: `test-volver-ficha`, con el armazón de verdad.

### Trends: qué sube y qué tiene temporada (2026-12-25)

Axel, 2026-12-25: "Woodford se está usando como loco esta temporada, y sé
que Aperol se dispara en verano". Sobre lámina (la pantalla propia,
explicada como el bloque de la orden): "Constrúyela".

- **Las reglas viven sólo en `src/tendencias.js`** (navegador y servidor).
  Rising: las dos últimas semanas enteras, cada una por encima de cada una
  de las 8 de antes; sin su mejor día, 1 botella y 1.5× más, quitando lo
  que creció la casa. Se queda 4 semanas como mucho sin volver a
  cumplirla. Seasons, corregida por Axel el mismo día ("si algo se eleva
  en ciertos meses comparado con el resto de su año debería mostrarlo"):
  de 1 a 6 meses seguidos, 1.3× el resto de SU año, sin que sea
  casualidad. No tiene que ser una estación ni ganarle a la casa: si toda
  la barra subió, la tarjeta lo dice. Diciembre va seguido de enero.
- **Extra por temporada** sólo si se vio subir Y bajar. Lo que sigue
  arriba, o ya lo estaba al empezar el dato, sale en Seasons, lo dice y no
  añade nada: nadie sabe todavía si va a volver.
- **Cada número dice su unidad** (Axel: "diciembre 3.1 ¿qué? ¿cuánto es
  1×?"; lámina, opción C): tres cajas con el resto de su año, esos meses y
  las veces, y "Bottles a week" sobre las barras. "Usual" es sólo de
  Rising (las 8 semanas de antes), nunca el resto del año.
- Un producto vendido en Toast y contado con otro apóstrofo es uno solo
  (`calcular`): va el que se vende.
- **Los datos, la migración 064** (`product_trends_cache`): Supabase suma
  57 semanas por producto y el teléfono lee esa fila una vez al día (13 KB
  comprimida en Crown). Un año de `toast_sales` no se descarga nunca. Lo
  que Toast no vende va por conteos, así que anda sin integraciones.
  Las onzas son las guardadas al emparejar (`pour_oz`), no las medidas que
  la locación cambió después.
- **Se calcula de noche** (`lib/perfil-cron.js`) y otra vez el lunes antes
  del correo (`lib/morning-cron.js`): de noche el domingo de Toast aún no
  está cargado.
- **Dónde se ve:** More › Trends (`src/mobile-trends.js`; la fila no sale
  sin datos), el bloque verde de la orden (`mobile-orders.js`,
  `tendenciasDe`), la caja del año en la ficha del teléfono y un renglón
  en el Morning Stock Check del lunes. En el escritorio sólo sale el
  bloque de la orden: su pantalla no está dibujada.
- **Extra** = lo que haría falta si cada semana fuera como la más alta de
  las dos últimas (`sugerencia.para`, tercer argumento) menos lo sugerido.
  Puede ser 0. Nunca se añade solo.
- Prueba: `test-tendencias`, con ventas inventadas (el repo es público).

### El widget del iPhone: Running out y TripleSeat (2026-12-14, en curso)

Axel, sobre lámina ("B1 ajustada"): un widget de la pantalla de inicio
para Crown, con pestañas Running out | Events, las siluetas de VERDAD
llenas contra su par con el día en que se acaban, la semana de
invitados de TripleSeat, un brillo que llena media tarjeta (ámbar y
rosa) y la B. de BarStock. Se pone al día ~8:15 AM y cada hora de 3 a
11 PM de Nueva York. **El widget no lleva llave** (el repo es
público y la llave pública se cierra con la Fase 0): no calcula nada.
Lo calcula el servidor y una tarea programada de Claude lo lee con el
conector de Supabase y lo publica en el widget.

**Paso 1, el servidor (hecho):** `lib/widget-cron.js` escribe en
`widget_running_out` (migración 060, corrida por Claude con permiso de
Axel: "también viene a estar que tú corras la migración"; RLS sin
políticas, sólo service_role) la lista de lo que no llega al domingo,
la MISMA del correo (`morning-report.agotan`, que salió de `datos()`
para que sea una), por el día en que se acaba, 30 como mucho (el widget
pinta 12, pero la cuenta es la de verdad). Cada
botella con SU silueta (`bottle-profiles.formaDe`) ya hecha puntos
[y, r] (la mitad, simplificada en la escala del dibujo: 26 puntos como
mucho en las 133 formas), `asp` y `nivel` = `heightFor` de lo que hay
contra el par: el widget no tiene bottle-profiles. Se escribe con el
correo de las 8 AM (`unaLocacion`, aunque no haya reply-to ni
teléfonos) y en cada vuelta de los avisos de la noche (`cronServicio`,
con el Sync de hoy antes, aunque no haya teléfonos ni llaves VAPID),
**sólo para las locaciones con fila `activo`** (la 060 pone la de Crown;
otra, con una fila). Sin previsión se apunta (`prevision`) y las
botellas de antes se quedan; un fallo no tumba el correo ni los avisos
y queda en `ok`/`error` de su fila. **Las horas de más** (Axel, el mismo
día: "que empiecen desde las 3, 4 de la tarde"): 3, 4, 5 y 11 PM van por
su propia puerta, `provider=widget&cron=sync` (`cronWidget`: el Sync de
hoy, el LIVE y guardar, corrida `widget`), a las 20, 21, 22 y 4 UTC;
llamar más a menudo a `cronServicio` habría mandado el aviso D a media
tarde. En total, 8 AM y de 3 a 11 PM cada hora (en verano, de 4 PM a
medianoche: los crons van en UTC). Prueba: `test-widget-running-out`.

## Pendientes conocidos

- **Volver a medir cuánto fiarse del LIVE tras el conteo del domingo
  13 de diciembre.** La primera lectura ya se hizo (2026-12-07) con los
  TRES ciclos buenos de Crown, los que cierran el 22 y el 29 de noviembre
  y el 6 de diciembre (el de 3 h del 15 de noviembre no cuenta: es de
  antes del arreglo del 17). Con tres es poco: se espera a tener más
  ciclos antes de elegir entre corregir el LIVE con el porcentaje de cada
  producto, marcar el que no es de fiar o sólo señalar qué receta
  revisar. El método es `bsFiarseLive` (Herramientas de diagnóstico).
- **Fase 0**: las 16 políticas RLS en `using (true)` con repo público, y
  20 tablas SIN RLS (el informe de seguridad de Supabase, 2026-12-05:
  `inventory_items`, `vendor_orders`, `locations`, `user_location_access`
  —con ella cualquiera se daría acceso a una locación: va primero—, el
  respaldo `inventory_items_backup_20260817`…). Axel no quiere pegar SQL
  (2026-12-05): lo de la base espera a que decida cómo se corre.
  **Paso 1 hecho (2026-12-05), sólo código:** `src/sesion-rest.js`, justo
  tras guest.js, hace que lo que sale a `/rest/v1/` con la llave pública
  salga con la SESIÓN (los ~40 módulos de fetch crudo; supabase-js ya lo
  hacía), para que un día las políticas puedan mirar `auth.uid()`. Sin
  sesión vigente, como antes; si la base niega con la sesión (401/403),
  repite una vez con la llave y lo cuenta (`BarStockSesionRest.stats()`,
  `vuelta`). Prueba: `test-sesion-rest`. **Una sesión caducada se
  RENUEVA, no se cambia por la llave** (2026-12-05, antes del candado de
  `locations`): al volver a la app tras horas cerrada, la sesión guardada
  ya caducó y varios módulos piden datos antes de que supabase-js la
  renueve. Con RLS, la llave no da error: lee VACÍO y una escritura dice
  "OK" sin escribir (el ciclo que no se abre, la orden "CT-null"), y la
  vuelta del 401/403 no lo cubre. Ahora, con `refresh_token` guardado, se
  espera a `getSession()` (una renovación para todas, tope de 8 s; si no
  sale, la llave y 30 s sin volver a esperar). `stats()` cuenta
  `renovada` y `sinRenovar`.
  **Paso 3, `locations` (mapa hecho, sin migración):** el servidor va con
  service_role. El navegador LEE ~30 sitios, tres de ellos TODAS las de
  la cuenta (Transfers, Setup y Copy prices), y ESCRIBE sólo en la suya:
  `weekly_reset_at`, `counting_*`, `zones`/`default_zone`, los dos
  fondos y `po_counter` (por `increment_po_counter`, que corre como quien
  llama). Crear y borrar, sólo el servidor. La migración acordada (la 053: la 052 son los licores de la casa): leer, quien
  tenga acceso a alguna locación de la cuenta; editar, sólo las suyas y
  sólo esas columnas; `anon`, nada. Antes de correrla, unos días de
  `BarStockSesionRest.stats()` en producción.
  **Paso 2 corrido y comprobado (2026-12-05):** la migración 051, RLS en
  `user_location_access` con `ula_lee_lo_suyo` (cada sesión lee sus
  filas; nadie con la llave pública ni con una sesión escribe: lo que
  escribe va con service_role). La corrió una sesión en la nube con
  permiso de Axel. Antes: sin RLS, sin políticas, 19 filas; ninguna
  política, función de `public` ni vista dependía de ella. Después: 19
  filas; simulado dentro de un bloque que se deshace, una sesión ve sus
  4 filas y 0 ajenas, y ni ella ni `anon` pueden insertar (`anon` ve 0).
  En el informe de seguridad ya no sale; quedan 19 tablas sin RLS.
- **Producción tarda unos minutos en Vercel** (2026-11-26): tras empujar
  a `main`, el despliegue de Production aparece en GitHub
  (`api.github.com/repos/axel706/barstock-app/deployments`) uno a varios
  minutos después del Preview de `develop`. Mirarlo en seguida y no verlo
  NO es que falle: con `e3b604d` se dio por fallo y salió 40 s después.
  Antes de decir que no se desplegó, esperar y volver a mirar.
- El manual de usuario (`docs/manual-usuario.md`) le faltan las secciones
  5–9 y nueve capturas.
- Las órdenes `waiting` de Crown: muy probablemente la fecha de factura
  sin hora (arreglado el 2026-11-18, ver "Estrenado el 2026-11-18");
  confirmarlo cuando una entrega del lunes llegue sin enlace a mano.
