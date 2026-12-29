(() => {
  if (window.BarStockOrderReceipts) return;

  // ── Cuánto llegó de cada pedido: el reparto factura ↔ pedido ─────────
  //
  // Vivía dentro de Orders → Sent (mobile-history.js), que es quien dice
  // "short", "waiting" o "all in". El LIVE necesita exactamente lo mismo
  // —cuánto llegó de lo ordenado— y, si lo calculara aparte, Sent y el
  // LIVE acabarían diciendo cosas distintas sobre si una botella llegó
  // (Axel, 2026-11-11: "lo ordenado no cambia nunca; cambia cuánto llegó
  // al casar contra la factura"). Por eso está aquí, una vez, y lo usan
  // los dos. El reparto no se ha tocado al moverlo: sus comentarios de
  // por qué es así siguen con él.
  //
  // tools/diagnostico-waiting.js tiene su propia copia, porque se pega en
  // la consola y no carga módulos.

  const PAGINA = 1000;
  // La mitad: la misma que MINIMO_COBERTURA del enlace automático
  // (invoice-order-auto.js). Ver repartir().
  const COBERTURA_MINIMA = 0.50;
  // Las órdenes que se reparten: las más recientes. El LIVE sólo mira
  // las de desde el último conteo, que caben de sobra.
  const MAX_ORDENES = 300;

  // Se usa la misma normalización que el emparejado —sin acentos, sin
  // apóstrofes, sin signos— para que una sola definición de "el mismo
  // nombre" valga en toda la app.
  function norm(x) {
    const M = window.BarStockMarginEdgeMatch;
    if (M && M._norm) { try { return M._norm(x); } catch (e) {} }
    return String(x == null ? '' : x)
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toUpperCase()
      .replace(/['‘’´`]/g, '')
      .replace(/[^A-Z0-9]+/g, ' ')
      .trim();
  }
  const mismoNombre = (a, b) => norm(a) === norm(b);

  // PostgREST corta en 1000 filas sin avisar.
  async function leerTodo(url, key, ruta) {
    let todas = [];
    for (let desde = 0; desde < 40000; desde += PAGINA) {
      const r = await fetch(`${url}/rest/v1/${ruta}&limit=${PAGINA}&offset=${desde}`,
        { headers: { apikey: key, Authorization: `Bearer ${key}` } });
      if (!r.ok) throw new Error(await r.text());
      const t = await r.json();
      if (!Array.isArray(t) || !t.length) break;
      todas = todas.concat(t);
      if (t.length < PAGINA) break;
    }
    return todas;
  }

  // ── Leer lo que hace falta para repartir ─────────────────────────────
  //
  // Sólo lee. El enlace automático (invoice-order-auto.js), que sí
  // escribe, lo sigue llamando Sent con lo que esto devuelve; el LIVE no
  // lo llama: mirar no puede cambiar nada.
  async function leer({ url, key, locId }) {
    // Con la llegada (033). Si la base aún no la tiene, se pide sin ella:
    // Sent no puede quedarse vacío por eso. Sólo si Supabase nombra la
    // columna (orders-cloud.js decide eso); con otro error, se dice.
    const BASE = 'id,app_order_id,vendor,po_number,created_at,subtotal,status';
    const pedirOrdenes = (cols) => leerTodo(url, key,
      `vendor_orders?location_id=eq.${locId}` +
      `&select=${cols}` +
      `&order=created_at.desc`);
    let ordenes;
    try { ordenes = await pedirOrdenes(BASE + ',arrives_at'); }
    catch (e) {
      const falta = window.BarStockOrdersFaltaColumna;
      if (!(falta && falta(e && e.message))) throw e;
      ordenes = await pedirOrdenes(BASE);
    }

    const recortadas = ordenes.slice(0, MAX_ORDENES);
    await completarLlegadas(recortadas);
    const ids = recortadas.map(o => o.id).filter(Boolean);

    const lineas = ids.length ? await leerTodo(url, key,
      `vendor_order_items?vendor_order_id=in.(${ids.join(',')})` +
      `&select=vendor_order_id,item_name,quantity,unit_price&order=item_name.asc`) : [];

    // Lo recibido. Si MarginEdge no está conectado esto viene vacío y
    // todo queda en "waiting", que es la verdad: no sabemos.
    let facturas = [], enlaces = [];
    try {
      facturas = await leerTodo(url, key,
        `marginedge_invoice_lines?location_id=eq.${locId}` +
        `&select=order_id,product_id,packaging_id,quantity,unit_price,invoice_date,created_date,invoice_number,vendor_name,vendor_item_name` +
        `&order=order_id.asc`);
      enlaces = await leerTodo(url, key,
        `marginedge_links?location_id=eq.${locId}` +
        `&select=product_id,item_name&order=product_id.asc`);
    } catch (e) { /* sin MarginEdge el historial sigue en pie */ }

    // La botella de una línea concreta (invoice-line-links.js, 062): gana
    // sobre la del producto sólo en esa línea. Sin la tabla, nada cambia.
    const LL = window.BarStockInvoiceLineLinks;
    if (LL && facturas.length) {
      try { LL.marcar(facturas, await LL.leer({ url, key, locId })); } catch (e) {}
    }

    // ── Las facturas que alguien enlazó a mano ──────────────────────
    //
    // Tabla opcional: su SQL se corre a mano (migración 022). Si no
    // está, esto queda vacío y todo casa como siempre.
    let manuales = [];
    try {
      // Con `origen` (025): Sent dice quién puso cada enlace ("linked by
      // you" / "by the app"). Si la columna faltara, se piden sin ella:
      // el reparto no la necesita y no puede quedarse sin enlaces por eso.
      const pedirEnlaces = (cols) => leerTodo(url, key,
        `invoice_order_links?location_id=eq.${locId}` +
        `&select=${cols}&order=order_id.asc`);
      try { manuales = await pedirEnlaces('order_id,vendor_order_id,origen'); }
      catch (e) { manuales = await pedirEnlaces('order_id,vendor_order_id'); }
    } catch (e) { /* sin la tabla, sólo el emparejamiento automático */ }

    return { ordenes, recortadas, lineas, facturas, enlaces, manuales };
  }

  // ── La llegada de los pedidos que no la guardaron ────────────────────
  //
  // arrives_at se guarda desde 2026-11-11 (033). Los pedidos de antes no
  // la tienen, y el LIVE los trataba como de un proveedor SIN horario:
  // sólo sumaban con su factura. Axel recogió el pedido de LOOP el martes
  // por la mañana, su factura aún no había entrado, y el LIVE decía que
  // no había llegado nada: "loop ya llegó, sólo falta su factura".
  //
  // Si el proveedor SÍ tiene horario, la llegada se calcula al leer, con
  // la misma regla que al guardar (la siguiente entrega después de
  // colocarlo). No se escribe: es lo que se habría guardado.
  //
  // Sólo para pedidos colocados DESPUÉS del arranque del ciclo (el
  // conteo). Fue "este ciclo y la semana anterior", y el Baileys que Axel
  // pidió a mitad de la semana pasada —que llegó y se contó el domingo—
  // salía llegando "el martes siguiente", después del conteo, y el LIVE
  // lo sumaba otra vez: "me muestra un llegó de 7" (4 de ésa + 3 de la
  // de ahora). De un pedido viejo sin llegada no se sabe cuándo llegó de
  // verdad, y adivinarla con el horario cuenta dos veces.
  //
  // Sin horario del proveedor se queda sin llegada, y entonces sí vale la
  // regla de la opción a.
  async function completarLlegadas(ordenes) {
    const VD = window.BarStockVendorDelivery, V = window.BarStockVendorDefaults;
    const C = window.BarStockCycle, SK = window.BarStockCountSkip;
    // Con una semana saltada, desde el inicio de antes del salto: las
    // órdenes de esa semana siguen siendo de este ciclo (count-skip).
    const ini = SK && SK.inicioRealYa ? SK.inicioRealYa() : (C && C.startedAt && C.startedAt());
    const desde = ini ? ini.getTime() : Date.now();
    const faltan = (ordenes || []).filter(o => !o.arrives_at && new Date(o.created_at).getTime() >= desde);
    if (!faltan.length || !VD || !VD.siguienteEntrega || !V || !V.getAllDefaults) return;
    let horarios = [];
    try { horarios = (await V.getAllDefaults()) || []; } catch (e) { return; }
    const de = new Map(horarios.filter(Boolean).map(f => [String(f.vendor || '').trim().toUpperCase(), f]));
    for (const o of faltan) {
      const t = VD.siguienteEntrega(de.get(String(o.vendor || '').trim().toUpperCase()), o.created_at);
      if (t) { o.arrives_at = t; o.llegadaCalculada = true; }
    }
  }

  // ── La fecha de una factura ──────────────────────────────────────────
  //
  // MarginEdge da la fecha de la factura sin hora ("2026-11-16"). Leída
  // con new Date() es la medianoche UTC, que en Nueva York es el DÍA
  // ANTERIOR a las 7 u 8 PM. El conteo cierra el domingo por la noche
  // (9:37 PM el 15 de Crown, lunes 02:37 UTC), así que una factura del
  // lunes quedaba "antes del ciclo": la orden decía "waiting" con su
  // factura delante y el enlace automático ni la miraba (Axel,
  // 2026-11-18: PLCB 2716029 casaba al 100 % con CT-0219 y no se
  // enlazaba). Una fecha sin hora es el MEDIODÍA de ese día en Nueva
  // York: dentro de su día, después de un conteo del domingo por la
  // noche si es del lunes, y antes si es del domingo. La usan el reparto
  // y el enlace automático: una sola regla.
  const SOLO_FECHA = /^\d{4}-\d{2}-\d{2}$/;
  function fechaFactura(x) {
    const t = String(x == null ? '' : x).trim();
    if (!t) return 0;
    if (!SOLO_FECHA.test(t)) { const v = Date.parse(t); return isFinite(v) ? v : 0; }
    // Las 12:00 de Nueva York: se prueba 17:00 UTC (invierno) y se
    // corrige por la hora que de verdad marca Nueva York (16:00 en verano).
    const g = Date.parse(t + 'T17:00:00Z');
    const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(new Date(g)));
    return g - (h - 12) * 3600e3;
  }

  // ── Una línea en cajas ───────────────────────────────────────────────
  //
  // Axel, 2026-11-22, Will's & Bill's: Thistle Finch facturó "Triage
  // Vodka [case/12]", 45 a $66, y el LIVE sumaba 45 BOTELLAS cuando
  // llegaron 540 (que luego se reparten a las otras locaciones con
  // transfers, que las restan). MarginEdge factura el mismo producto en
  // cajas y en botellas —la misma Triage va a $5.50 en un transfer—, así
  // que la caja no es del producto: es de la LÍNEA, y la línea lo dice en
  // su nombre. Sólo se cree un número que va pegado a "case"/"cs" (o
  // "case of N"): un "1.75L", un "750ml" o un año no son cajas.
  //
  // Sin "case" en el nombre, lo dice el precio (Axel, el mismo día:
  // "Triage Blood Orange Vodka", 10 a $72, también cajas, con la botella
  // a $6.50 en el inventario). Sólo si la línea cuesta a un 10 % de 6, 12
  // o 24 botellas: 72 / 6.5 = 11.1 → caja de 12. Lo demás no se adivina
  // y suma tal cual. Lo que dice el nombre gana: el precio del producto
  // puede estar mal (Triage House estaba a $66, el de la caja).
  const CAJAS = [6, 12, 24];
  const EN_EL_NOMBRE = [/\b(?:case|cs)\s*(?:\/|of)\s*(\d{1,3})\b/i, /\b(\d{1,3})\s*\/\s*(?:case|cs)\b/i];
  function cajaDelNombre(nombre) {
    const t = String(nombre || '');
    const m = EN_EL_NOMBRE[0].exec(t) || EN_EL_NOMBRE[1].exec(t);
    const n = m ? Number(m[1]) : 1;
    return n >= 2 && n <= 48 ? n : 0;
  }
  function cajaDelPrecio(precioLinea, precioBotella) {
    const p = Number(precioLinea) || 0, b = Number(precioBotella) || 0;
    if (!(p > 0 && b > 0)) return 0;
    return CAJAS.find(k => Math.abs(p / b / k - 1) <= 0.10) || 0;
  }
  function botellasPorUnidad(nombre, precioLinea, precioBotella) {
    return cajaDelNombre(nombre) || cajaDelPrecio(precioLinea, precioBotella) || 1;
  }

  // ── Lo que las facturas ya dijeron de cada empaque ───────────────────
  //
  // Axel, 2026-12-28, Will's & Bill's: la pantalla de precios proponía
  // Triage a $66 y $72, el precio de la caja, y no se podía aplicar
  // ningún otro cambio sin tragarse ésos. Dos fallos en uno:
  //
  //   · calcularPrecios leía `unit_price` en crudo: la regla de arriba
  //     sólo la usaban las cantidades (desde el 2026-11-22).
  //   · Y con la regla sola no basta. Blood Orange no dice "case" en su
  //     nombre: su caja sólo se sabe comparando con el precio del
  //     inventario, y en cuanto alguien aplicaba los $72, 72 / 72 = 1 y
  //     la línea pasaba a ser una botella. El precio malo borraba la
  //     única pista de que era malo.
  //
  // MarginEdge no dice qué trae un empaque, pero cada empaque tiene su
  // id (`packaging_id`) y no cambia. Así que basta que UNA factura diga
  // cuántas trae para saberlo en todas las de ese producto con ese
  // empaque. Lo dice, por este orden:
  //
  //   1. el nombre de la línea ("[case/12]");
  //   2. el mismo producto, con el MISMO nombre, facturado también por
  //      botella: la Blood Orange va a $72 de Thistle Finch y a $6 en
  //      los transfers, con otro empaque. Exige el mismo nombre para que
  //      una botellita y una de 750 no se tomen por botella y caja. No
  //      depende del inventario, así que aguanta un precio mal puesto;
  //   3. el precio del inventario, como siempre. Una vez que cuadró en
  //      una factura vale para la siguiente aunque el precio se mueva:
  //      una caja que pasa de $72 a $84 son $7 la botella, no $84.
  //
  // Nada se guarda: la memoria son las propias facturas. Y una línea de
  // ese empaque a un precio de otro orden (menos de 0.6 o más de 1.7
  // veces el de la línea que lo dijo) no se cree: algo cambió.
  //
  // Devuelve linea → botellas por unidad. `precioDeItem(item)` es el del
  // inventario; `itemDe(linea)`, la botella de la línea.
  const mismoEmpaque = (f) => String(f.product_id || '') + '|' + String(f.packaging_id || '');
  const sinCaja = (t) => norm(EN_EL_NOMBRE.reduce((x, re) => x.replace(re, ' '), String(t || '')));
  const deSuOrden = (p, q) => p > 0 && q > 0 && p / q >= 0.6 && p / q <= 1.7;
  function leerCajas(facturas, itemDe, precioDeItem) {
    const porEmpaque = new Map(), porProducto = new Map();
    for (const f of facturas || []) {
      const p = Number(f.unit_price) || 0;
      // Una línea que alguien arregló a mano no enseña nada de las demás:
      // un "esta vez son 4" no hace de 4 el empaque.
      if (!(p > 0) || !f.product_id || f.botellas_linea) continue;
      const pid = String(f.product_id);
      if (!porProducto.has(pid)) porProducto.set(pid, []);
      porProducto.get(pid).push({ f, p, emp: String(f.packaging_id || ''), nom: sinCaja(f.vendor_item_name) });
    }
    porProducto.forEach(ls => {
      for (const { f, p, emp, nom } of ls) {
        if (!emp) continue;
        let n = cajaDelNombre(f.vendor_item_name), peso = n ? 3 : 0;
        if (!n && nom) {
          const suelta = ls.find(o => o.emp && o.emp !== emp && o.nom === nom && !cajaDelNombre(o.f.vendor_item_name) && cajaDelPrecio(p, o.p));
          if (suelta) { n = cajaDelPrecio(p, suelta.p); peso = 2; }
        }
        if (!n && itemDe && precioDeItem) { n = cajaDelPrecio(p, precioDeItem(itemDe(f))); peso = n ? 1 : 0; }
        if (!n) continue;
        const k = mismoEmpaque(f);
        if (!porEmpaque.has(k)) porEmpaque.set(k, []);
        porEmpaque.get(k).push({ n, p, peso });
      }
    });
    porEmpaque.forEach(v => v.sort((a, b) => b.peso - a.peso));
    return (f) => {
      // Lo que dijo una persona gana sobre todo (invoice-line-links.js).
      if (f.botellas_linea) return f.botellas_linea;
      const n = cajaDelNombre(f.vendor_item_name);
      if (n) return n;
      const p = Number(f.unit_price) || 0;
      const v = f.packaging_id ? (porEmpaque.get(mismoEmpaque(f)) || []).find(x => deSuOrden(p, x.p)) : null;
      if (v) return v.n;
      return cajaDelPrecio(p, precioDeItem && itemDe ? precioDeItem(itemDe(f)) : 0) || 1;
    };
  }

  // factura → recibos por artículo. `dueno` es factura → orden (los
  // enlaces a mano y los automáticos).
  // `master` (opcional): el inventario, para el precio de la botella de
  // cada producto (ver botellasPorUnidad).
  function recibosDe(facturas, enlaces, dueno, master) {
    const deQuien = new Map((enlaces || []).map(e => [String(e.product_id), e.item_name || '']));
    const precioDe = new Map((master || []).filter(r => r && r.item).map(r => [r.item, Number(r.value) || 0]));
    // Recibido por artículo y por día. La orden reclama lo recibido
    // desde su fecha en adelante: una factura anterior pertenece a una
    // orden anterior.
    const itemDe = (f) => f.sin_botella ? '' : f.item_linea || deQuien.get(String(f.product_id));
    const cajaDe = leerCajas(facturas, itemDe, (it) => precioDe.get(it) || 0);
    const recibos = [];
    for (const f of facturas || []) {
      const item = itemDe(f);
      if (!item) continue;
      // En botellas, que es en lo que cuenta el inventario: 45 cajas de
      // 12 son 540 a $5.50, el mismo dinero que la línea.
      const n = cajaDe(f);
      recibos.push({
        item,
        // Las botellas que trae cada unidad de la línea (1: por botella).
        caja: n,
        // De qué factura sale, y si esa factura está reservada para una
        // orden concreta. Sin esto el reparto no puede distinguir "este
        // recibo es de cualquiera" de "este es de esa orden y de nadie
        // más".
        factId: String(f.order_id || ''),
        reservado: (dueno && dueno.get(String(f.order_id || ''))) || '',
        qty: (Number(f.quantity) || 0) * n,
        // Lo que de verdad costó. Sin esto, "Received" multiplicaba lo
        // recibido por el precio de TU catálogo: una orden de $55.78
        // en la factura aparecía como $71.98 recibidos.
        precio: (Number(f.unit_price) || 0) / n,
        fecha: fechaFactura(f.invoice_date),
        factura: f.invoice_number || '',
        // La línea de la factura de la que sale: Sent dice qué líneas de
        // una factura NO fueron a la orden (lo que hace que no cuadre).
        fila: f
      });
    }
    return recibos;
  }

  // ── El reparto ───────────────────────────────────────────────────────
  //
  // `recortadas`: de la más NUEVA a la más vieja (así llegan de leer()).
  // Devuelve un Map orden.id → sus líneas con lo recibido. Marca en cada
  // recibo `usado`: los que quedan sin usar son entregas que ninguna
  // orden reclamó (lo comprado sin pedido).
  function repartir({ recortadas, lineas, recibos, inicioCiclo }) {
    const porOrden = new Map();
    for (const l of lineas || []) {
      const k = String(l.vendor_order_id);
      if (!porOrden.has(k)) porOrden.set(k, []);
      porOrden.get(k).push(l);
    }

    // ── El suelo es el CICLO, no la fecha de la orden ───────────────
    //
    // Antes una orden sólo reclamaba entregas posteriores a su propia
    // fecha, con un día de margen. Y eso da por supuesto que primero
    // se pide y después llega, que no es como funciona:
    //
    // Con LOOP se pide en su portal, la mercancía llega, y la orden se
    // registra en la app cuando toca. Una factura del 30 con la orden
    // apuntada el 1 se quedaba fuera por dos días, y la orden decía
    // "waiting" con la factura delante.
    //
    // Dentro de una semana los documentos no se ordenan. El criterio
    // es el mismo que usa la conciliación del escritorio: por artículo
    // DENTRO DEL CICLO.
    //
    // ── El reparto sigue yendo de la más NUEVA a la más vieja ───────
    //
    // Lo cambié a "de la más vieja a la más nueva" pensando en que dos
    // órdenes del mismo artículo no se pisaran, y rompí el historial
    // entero: una orden de hace meses conserva su suelo viejo —su
    // fecha menos un día— así que puede reclamar CUALQUIER factura
    // posterior. Al pasar primero, se comió las de este mes y todo lo
    // reciente quedó en "waiting".
    //
    // `recortadas` viene de la más nueva a la más vieja y así se
    // queda: las recientes eligen primero, que es lo que hacía que
    // esto funcionara.
    // ── Una factura suelta sólo va a una orden que de verdad cubre ──
    //
    // Axel, 2026-12-18: la PLCB 2753505 (UNA línea, 12 Prosecco) se la
    // quedó CT-0250 de LOOP, 6 productos, por ser la orden más nueva que
    // pedía Prosecco. Con eso la orden entera contó por factura y sus
    // otros 5 productos quedaron en 0 (On the shelf y Running out).
    // "Tenía más de 5 códigos y la emparejó con una factura que tenía 1
    // solo código, ¿qué clase de lógica es esa?". La de CT-0248 (12
    // Prosecco, 2 productos) era la que cuadraba.
    //
    // La regla es la del enlace automático desde el 16
    // (invoice-order-auto, MINIMO_COBERTURA): una factura sin enlace sólo
    // le da sus recibos a una orden si trae al menos la MITAD de los
    // productos de esa orden. Si ninguna cumple, sus recibos quedan
    // sueltos y suman como lo comprado sin pedido.
    //
    // Sólo para facturas del ciclo abierto (fecha desde su arranque): las
    // de ciclos cerrados reparten como siempre, y el pasado no se mueve.
    // Los enlaces (a mano, automáticos o Unlink) no pasan por aquí: ganan
    // como siempre.
    const conCobertura = new Map();   // factId → Set de productos (norm)
    if (inicioCiclo) {
      for (const r of recibos || []) {
        if (r.reservado || !r.factId || !(r.fecha >= inicioCiclo)) continue;
        if (!conCobertura.has(r.factId)) conCobertura.set(r.factId, new Set());
        conCobertura.get(r.factId).add(norm(r.item));
      }
    }
    const cubre = (factId, deOrden) => {
      const prods = conCobertura.get(factId);
      if (!prods || !deOrden.size) return true;
      let n = 0;
      deOrden.forEach(k => { if (prods.has(k)) n++; });
      return n / deOrden.size >= COBERTURA_MINIMA;
    };

    const resultado = new Map();
    for (const o of recortadas || []) {
      const ls = porOrden.get(String(o.id)) || [];
      const deOrden = new Set(ls.map(l => norm(l.item_name)));
      const t0 = new Date(o.created_at).getTime();
      // Lo ÚNICO que cambia respecto a siempre: dentro del ciclo
      // abierto el suelo es su arranque, para que una factura anterior
      // a la orden —una ida a la tienda apuntada después— también
      // cuente. Fuera del ciclo, el criterio de siempre.
      const suelo = (inicioCiclo && t0 >= inicioCiclo) ? inicioCiclo : (t0 - 86400000);

      const items = ls.map(l => {
        const pedido = Number(l.quantity) || 0;
        let llegado = 0;
        let dinero = 0;
        let conPrecio = false;
        let precioFactura = 0;
        let factura = '';
        // La línea de la que sale `precioFactura`: Sent arregla desde ella
        // un precio que está mal (price-fix.js).
        let filaPrecio = null;
        // La fecha de la última factura que casó con esta línea: el LIVE
        // la usa para saber si el pedido llegó antes del conteo.
        let ultimaFactura = 0;
        for (const r of recibos) {
          if (r.usado) continue;
          if (!mismoNombre(r.item, l.item_name)) continue;

          // ── Un enlace a mano gana sobre todas las reglas ──────────
          //
          // Lo dijo quien estuvo ahí: esta factura es de esta orden.
          // Así que ni el proveedor ni la fecha pueden desmentirlo, y
          // ninguna otra orden puede llevarse estos recibos aunque
          // pase antes por ser más nueva.
          //
          // Es el caso de Crown: se pide en el portal de LOOP, se va a
          // la tienda, y la factura llega a nombre de Fine Wine. Son
          // el mismo pedido y la app no tiene cómo saberlo sola.
          if (r.reservado) {
            if (r.reservado !== String(o.id)) continue;   // de otra orden
          } else if (r.fecha && r.fecha < suelo) {
            continue;   // sin enlace, el criterio de siempre
          } else if (!cubre(r.factId, deOrden)) {
            continue;   // trae muy poco de esta orden (arriba)
          }

          if (llegado >= pedido) break;
          llegado += r.qty;
          // El dinero sale de la FACTURA, no del catálogo. Si una
          // línea viene sin precio se cae al tuyo para esa línea: un
          // cero ahí restaría del total y diría que llegó más barato
          // de lo que llegó.
          if (r.precio > 0) { dinero += r.qty * r.precio; conPrecio = true; precioFactura = r.precio; filaPrecio = r.fila || null; }
          else { dinero += r.qty * (Number(l.unit_price) || 0); }
          if (!factura && r.factura) factura = r.factura;
          if (r.fecha && r.fecha > ultimaFactura) ultimaFactura = r.fecha;
          r.usado = true;
          // Qué orden se lo llevó: el correo de la mañana dice de qué
          // orden es cada factura nueva (resumenFacturas, abajo).
          r.orden = String(o.id);
        }
        return {
          item: l.item_name || '',
          pedido,
          recibido: llegado,
          precio: Number(l.unit_price) || 0,
          dinero,
          conPrecio,
          precioFactura,
          filaPrecio,
          factura,
          ultimaFactura
        };
      });
      resultado.set(String(o.id), items);
    }
    return resultado;
  }

  // Las líneas que no casan con ninguna botella de la app, por orden: Map
  // orden.id → [{ n, precio }]. Después de repartir. Un producto que la orden
  // da por no llegado puede ser una de ellas con otro nombre: el Chablis de
  // Crown vino facturado "Salvestrin Cavaso" (semana-orden.js).
  function sinNombre(facturas, recibos, dueno) {
    const casadas = new Set((recibos || []).map(r => r.fila)), de = new Map(dueno || []), m = new Map();
    for (const r of recibos || []) if (r.orden && r.factId && !de.has(r.factId)) de.set(r.factId, r.orden);
    for (const f of facturas || []) {
      const o = casadas.has(f) ? '' : de.get(String(f.order_id || ''));
      if (!o) continue;
      if (!m.has(o)) m.set(o, []);
      m.get(o).push({ n: Number(f.quantity) || 0, precio: Number(f.unit_price) || 0 });
    }
    return m;
  }

  // ── Las facturas registradas ciertos días (correo de la mañana) ─────
  //
  // Axel, 2026-11-29, bloque 4 de la lámina: "Invoices since yesterday".
  // Sobre el reparto YA hecho (repartir, el mismo del LIVE y de Sent):
  // de qué orden es cada factura y si esa orden llegó entera. Aquí no se
  // reparte otra vez ni se escribe nada.
  //
  // `dias`: los días ('AAAA-MM-DD', Nueva York) en que MarginEdge la
  // registró (created_date); sin ella, la fecha de la factura. Sólo las
  // que tienen al menos una línea con botella (un recibo): la comida y el
  // papel no tienen enlace y no hacen aparecer una factura.
  const diaNY = (x) => {
    const t = String(x || '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
    const ms = Date.parse(t);
    if (!isFinite(ms)) return '';
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
  };
  // Sin `dias`, todas (la tarjeta MarginEdge del Home: sólo quiere el
  // estado de cada una, por su id).
  function resumenFacturas({ facturas, recibos, recortadas, repartido, dias }) {
    const quiero = dias ? new Set(dias) : null;
    const porFact = new Map();
    for (const r of recibos || []) {
      if (!r.factId) continue;
      if (!porFact.has(r.factId)) porFact.set(r.factId, []);
      porFact.get(r.factId).push(r);
    }
    const ordenDe = new Map((recortadas || []).map(o => [String(o.id), o]));
    const meta = new Map();
    for (const l of facturas || []) {
      const id = String(l.order_id || '');
      if (!porFact.has(id)) continue;
      let m = meta.get(id);
      if (!m) {
        m = { id, vendor: l.vendor_name || '', numero: l.invoice_number || '', fecha: l.invoice_date || '',
          dia: diaNY(l.created_date) || diaNY(l.invoice_date) };
        meta.set(id, m);
      }
    }
    const out = [];
    for (const [id, rs] of porFact) {
      const m = meta.get(id);
      if (!m || (quiero && !quiero.has(m.dia))) continue;
      const ids = [...new Set(rs.map(r => r.orden).filter(Boolean))];
      const ordenes = ids.map(oid => {
        const o = ordenDe.get(oid) || {};
        const items = (repartido && repartido.get(oid)) || [];
        const cortos = items.filter(i => i.recibido < i.pedido).map(i => ({ item: i.item, recibido: i.recibido, pedido: i.pedido }));
        const sobras = items.filter(i => i.recibido > i.pedido).length;
        return { po: o.po_number || o.app_order_id || '', estado: cortos.length ? 'short' : sobras ? 'over' : 'ok', cortos, sobras };
      });
      out.push({ id, vendor: m.vendor, numero: m.numero, fecha: m.fecha, dia: m.dia,
        // El dinero, sólo de las líneas con botella (sus recibos): es lo
        // de la barra. qty × precio es la línea (en cajas: ×N y ÷N).
        total: Math.round(rs.reduce((a, r) => a + (Number(r.qty) || 0) * (Number(r.precio) || 0), 0) * 100) / 100,
        botellas: Math.round(rs.reduce((a, r) => a + (Number(r.qty) || 0), 0) * 10) / 10,
        sinOrden: !ids.length, ordenes });
    }
    return out.sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : b.total - a.total));
  }

  // ── "Esta factura no es de ninguna orden" (Axel, 2026-12-16) ─────────
  //
  // Un recibo de tienda de 4 Casa Noble, de una compra que no se apuntó
  // en la app, se lo quedaba CT-0244 de LOOP por producto (el reparto le
  // da cada recibo a la orden más nueva que pidió ese producto), y con
  // él la orden entera contaba por factura: las otras 38 líneas, en 0.
  // Unlink en la factura guarda en invoice_order_links esta orden que no
  // existe. El recibo queda reservado para ella (`reservado`, arriba), así
  // que ninguna orden lo reclama y cuenta suelto, como lo comprado sin
  // pedido; el automático tampoco lo toca (ya tiene fila). Se quita
  // enlazándola a mano a su orden de verdad.
  const SIN_ORDEN = 'none';

  // ── Qué facturas tiene cada orden, y a qué orden va cada factura ─────
  //
  // Axel, 2026-12-18, lámina "Sent & Invoices · links at a glance": ver
  // en cada fila de Sent y de Invoices, sin abrir nada, a qué está ligada,
  // y que una orden pueda tener varias facturas. La tabla ya lo admitía
  // (el unique de la 022 es por FACTURA: una factura, una orden; una
  // orden, las que sean); faltaba verlo.
  //
  // Una factura va a una orden de dos maneras, y las dos se enseñan:
  //   · un enlace guardado (a mano, el automático, o Unlink = SIN_ORDEN);
  //   · el reparto por producto (repartir, arriba): sin enlace, sus
  //     botellas se las lleva la orden que las pidió (`r.orden`).
  // Se calcula sobre el reparto YA hecho; aquí no se reparte otra vez.
  //
  // Sólo facturas con al menos una línea de botella (un recibo) o con un
  // enlace: la comida y el papel de la cocina no son de ninguna orden.
  // `origen`: factura → 'auto' | 'manual' (de leer().manuales).
  function facturasPorOrden({ facturas, recibos, dueno, origen }) {
    const porFactura = new Map();
    const de = (id) => {
      let f = porFactura.get(id);
      if (!f) {
        f = { id, vendor: '', numero: '', fecha: '', total: 0, lineas: 0,
              enlace: (dueno && dueno.get(id)) || '', origen: (origen && origen.get(id)) || '',
              porProducto: [], conBotella: false };
        porFactura.set(id, f);
      }
      return f;
    };
    for (const r of recibos || []) {
      if (!r.factId) continue;
      const f = de(r.factId);
      f.conBotella = true;
      if (r.orden && !r.reservado && !f.porProducto.includes(r.orden)) f.porProducto.push(r.orden);
    }
    if (dueno) dueno.forEach((v, id) => { de(String(id)); });
    // Los datos de cada una, de TODAS sus líneas: es el total del papel.
    for (const l of facturas || []) {
      const f = porFactura.get(String(l.order_id || ''));
      if (!f) continue;
      if (!f.vendor) f.vendor = l.vendor_name || '';
      if (!f.numero) f.numero = l.invoice_number || '';
      if (!f.fecha) f.fecha = l.invoice_date || '';
      f.total += (Number(l.quantity) || 0) * (Number(l.unit_price) || 0);
      f.lineas++;
    }
    const porOrden = new Map();
    const poner = (oid, f, como) => {
      if (!porOrden.has(oid)) porOrden.set(oid, []);
      porOrden.get(oid).push(Object.assign({}, f, { como }));
    };
    for (const f of porFactura.values()) {
      f.total = Math.round(f.total * 100) / 100;
      // Un enlace sin líneas leídas (otra locación, una factura borrada en
      // MarginEdge) no tiene nada que enseñar.
      if (!f.lineas) { porFactura.delete(f.id); continue; }
      if (f.enlace && f.enlace !== SIN_ORDEN) poner(f.enlace, f, f.origen === 'auto' ? 'auto' : 'manual');
      else if (!f.enlace) f.porProducto.forEach(oid => poner(oid, f, 'producto'));
    }
    // La más vieja primero: es el orden en que llegó el papel.
    porOrden.forEach(l => l.sort((a, b) => fechaFactura(a.fecha) - fechaFactura(b.fecha) || String(a.numero).localeCompare(String(b.numero))));
    return { porFactura, porOrden };
  }

  // El proveedor de una factura, corto, para una etiqueta: "PLCB" y no
  // "Pennsylvania Liquor Control Board (PLCB)", "Fine Wine" y no "Fine
  // Wine & Good Spirits". Lo demás, sus dos primeras palabras.
  function proveedorCorto(v) {
    const t = String(v || '').trim();
    const sig = /\(([A-Z0-9&]{2,8})\)\s*$/.exec(t);
    if (sig) return sig[1];
    if (/LIQUOR CONTROL/i.test(t)) return 'PLCB';
    if (/^FINE WINE/i.test(t)) return 'Fine Wine';
    return t.split(/\s+/).slice(0, 2).join(' ');
  }

  window.BarStockOrderReceipts = { leer, recibosDe, botellasPorUnidad, leerCajas, repartir, sinNombre, resumenFacturas, leerTodo, norm, mismoNombre, fechaFactura, MAX_ORDENES, PAGINA, SIN_ORDEN, COBERTURA_MINIMA,
    facturasPorOrden, proveedorCorto };
})();
