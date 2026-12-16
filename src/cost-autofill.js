(() => {
  if (window.BarStockCostAutofill) return;

  // ── Costs se llena solo (Axel, 2026-12-12) ───────────────────────────
  //
  // El Cost Report de siempre se llenaba a mano: cada semana, factura por
  // factura, el vino y el licor de cada proveedor, y las ventas de vino y
  // licor de Toast. Desde Sep 7 no se guardó ninguna semana en Crown. Esto
  // arma la semana sola con lo que la app ya tiene, y él la revisa y la
  // aprueba antes de que se guarde (decisión 4: "que se llene solo, yo lo
  // reviso antes de aprobarlo").
  //
  // Las cuatro decisiones, en sus palabras y en el código:
  //
  //   1. El proveedor de verdad es el de la ORDEN de BarStock con la que
  //      casa la factura, no el nombre que trae MarginEdge. Lo de LOOP se
  //      factura como Fine Wine & Good Spirits o como PLCB; lo de Southern,
  //      Breakthru y Wine Merchant llega como PLCB. Primero el enlace
  //      factura → orden (invoice_order_links, a mano o 'auto'); si no hay,
  //      línea por línea: el producto de la línea (marginedge_links) en una
  //      orden de los DIAS_ORDEN días antes de la factura.
  //   2. Los transfers de McKenzie (GFS · Internal Transfers) son compra
  //      para quien recibe y se restan a quien manda. MarginEdge ya los
  //      trae así: positivo en la que recibe, negativo en la que manda. Se
  //      suman tal cual, en su propia fila.
  //   3. Ventas de vino y licor de Toast ANTES del descuento
  //      (preDiscountPrice, `gross` en toast_sales_days.totals). Banquet
  //      Beverage no entra y no se enseña: contarlo sería contar el evento
  //      dos veces (los tragos del open bar ya van en vino y licor).
  //   4. Se llena solo y él aprueba. Aprobar es guardar en cost_reports, la
  //      misma tabla y la misma forma que el Cost Report de escritorio:
  //      una semana aprobada aquí sale igual en el historial de allí.
  //
  // ── Qué compra cuenta ────────────────────────────────────────────────
  //
  // Sólo vino y licor (el tipo del producto en MarginEdge) de un proveedor
  // de vino y licor, o casado con una orden. Whole Foods puso "Strawberries,
  // Fresh" como LIQUOR (Dec 5, $32.97): una tienda de comida no es un
  // proveedor de bebida aunque una línea suya lo diga. "Proveedor de vino y
  // licor" se decide con su propio historial, no con una lista de nombres:
  // la app se va a vender a restaurantes que no conocemos. Si en los
  // últimos DIAS_HISTORIA días al menos la mitad de lo que facturó es vino
  // o licor, lo es (Crown: FW&GS 93 %, PLCB 97 %, Whole Foods 4 %, Amazon
  // 5 %).
  //
  // ── Lo que NO hace ───────────────────────────────────────────────────
  //
  // No escribe nada: ni enlaces, ni ventas, ni reportes. `calcular` es pura
  // (se prueba sin base de datos) y `leer` sólo lee. Guardar lo hace quien
  // aprueba, con BarStockCostReportCloud.saveReport, el de siempre. Las
  // metas y las ventas del año pasado siguen siendo suyas: aquí no se
  // inventan.

  const DIAS_ORDEN = 10;       // una orden casa con facturas de hasta 10 días después
  const DIAS_HISTORIA = 90;    // el historial con el que se decide si un proveedor es de bebida
  const PARTE_BEBIDA = 0.5;    // la mitad o más de lo facturado
  const BEBIDA = { WINE: 'wine', LIQUOR: 'liquor' };

  // El nombre con el que el Cost Report de escritorio guarda cada
  // proveedor (DEFAULT_VENDORS de cost-report.js): las órdenes dicen
  // "LOOP" y los reportes de siempre "LOOP / PLCB". Con el mismo nombre,
  // el historial de escritorio suma la semana aprobada aquí en la misma
  // fila que las de antes.
  const GUARDADO = { LOOP: 'LOOP / PLCB' };
  const TRANSFERS = 'TRANSFERS';

  const n = (x) => Number(x) || 0;
  const c2 = (x) => Math.round(x * 100) / 100;

  function norm(x) {
    const R = window.BarStockOrderReceipts;
    if (R && R.norm) { try { return R.norm(x); } catch (e) {} }
    return String(x == null ? '' : x).normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toUpperCase().replace(/['‘’´`]/g, '').replace(/[^A-Z0-9]+/g, ' ').trim();
  }

  // ── Las fechas: semanas de lunes a domingo, en Nueva York ────────────
  //
  // Como el Cost Report de siempre (lastMonday … lastSunday) y como las 18
  // semanas guardadas de Crown (May 4 – Sep 6, todas lunes a domingo).
  const fechaNY = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York',
    year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
  function masDias(d, k) {
    const t = new Date(d + 'T12:00:00Z');
    t.setUTCDate(t.getUTCDate() + k);
    return t.toISOString().slice(0, 10);
  }
  function lunesDe(d) {
    const dia = new Date(d + 'T12:00:00Z').getUTCDay();   // 0 domingo
    return masDias(d, -((dia + 6) % 7));
  }
  // La semana que acaba de cerrar (la que se revisa) y la que va.
  let _hoyFijo = null;   // sólo las pruebas
  function semanas(hoy) {
    hoy = hoy || _hoyFijo || fechaNY(Date.now());
    const esta = lunesDe(hoy);
    const pasada = masDias(esta, -7);
    return {
      hoy,
      pasada: { desde: pasada, hasta: masDias(pasada, 6) },
      esta: { desde: esta, hasta: hoy }
    };
  }
  // Un reporte guardado es semanal si cubre 7 días. El escritorio también
  // guarda periodos de 4 semanas (los "monthly"): esos no van en las
  // barras semana a semana.
  function esSemanal(r) {
    if (!r || !r.period_from || !r.period_to) return false;
    return masDias(String(r.period_from).slice(0, 10), 6) === String(r.period_to).slice(0, 10);
  }

  // ── Las ventas de un día: vino y licor, antes del descuento ──────────
  //
  // `gross` llega desde el 2026-12-12 (lib/toast.js, totalesDelDia). Los
  // días guardados antes sólo tienen `net`: se usa el neto y se dice
  // cuántos días van así, en vez de enseñar un número que parece lo que
  // él pidió y no lo es.
  function catDe(cats, nombre) {
    if (!cats) return null;
    const k = Object.keys(cats).find(c => c.trim().toLowerCase() === nombre);
    return k ? cats[k] : null;
  }
  function ventasDia(totals) {
    const cats = totals && totals.cats;
    const out = { wine: 0, liquor: 0, bruto: true };
    for (const [k, nombre] of [['wine', 'wine'], ['liquor', 'liquor']]) {
      const C = catDe(cats, nombre);
      if (!C) continue;
      if (typeof C.gross === 'number') out[k] = C.gross;
      else { out[k] = n(C.net); if (C.net) out.bruto = false; }
    }
    return out;
  }

  // ── El cálculo ───────────────────────────────────────────────────────
  //
  //   d = {
  //     desde, hasta,           la semana (YYYY-MM-DD)
  //     lineas,                 marginedge_invoice_lines de la semana
  //     historia,               las del proveedor en DIAS_HISTORIA días (vendor_name, product_id, line_price)
  //     tipos,                  Map product_id → 'WINE' | 'LIQUOR' (lo demás no viene)
  //     enlaces,                marginedge_links: [{ product_id, item_name }]
  //     facturaOrden,           invoice_order_links: [{ order_id, vendor_order_id }]
  //     ordenes,                vendor_orders: [{ id, vendor, created_at }]
  //     itemsOrden,             vendor_order_items: [{ vendor_order_id, item_name }]
  //     dias                    toast_sales_days: [{ business_date, totals }]
  //   }
  function calcular(d) {
    d = d || {};
    const tipos = d.tipos instanceof Map ? d.tipos : new Map(Object.entries(d.tipos || {}));
    const tipo = (pid) => BEBIDA[tipos.get(String(pid))] || null;

    // Proveedores de bebida, por su historial.
    const parte = new Map();
    for (const l of d.historia || []) {
      const v = l.vendor_name || '';
      const x = parte.get(v) || { bebida: 0, todo: 0 };
      const p = Math.abs(n(l.line_price));
      x.todo += p;
      if (tipo(l.product_id)) x.bebida += p;
      parte.set(v, x);
    }
    const esDeBebida = (v) => { const x = parte.get(v || ''); return !!x && x.todo > 0 && x.bebida / x.todo >= PARTE_BEBIDA; };
    const esTransfer = (v) => /internal\s+transfer/i.test(v || '');

    // Las órdenes con sus productos.
    const ords = new Map();
    for (const o of d.ordenes || []) ords.set(String(o.id), { id: String(o.id), vendor: o.vendor || '', fecha: o.created_at || '', items: new Set() });
    for (const it of d.itemsOrden || []) { const o = ords.get(String(it.vendor_order_id)); if (o) o.items.add(norm(it.item_name)); }
    const itemDe = new Map((d.enlaces || []).map(e => [String(e.product_id), norm(e.item_name)]));
    const ordenDeFactura = new Map((d.facturaOrden || []).map(x => [String(x.order_id), String(x.vendor_order_id)]));
    const dia = (s) => String(s || '').slice(0, 10);

    function ordenDeLinea(l) {
      const it = itemDe.get(String(l.product_id));
      if (!it) return null;
      const f = dia(l.invoice_date);
      let mejor = null;
      ords.forEach(o => {
        const od = dia(fechaNY(Date.parse(o.fecha) || 0));
        if (!o.items.has(it)) return;
        // Antes (o el día después: una orden del lunes por la noche y su
        // factura del lunes) y no más de DIAS_ORDEN días antes.
        if (od > masDias(f, 1) || od < masDias(f, -DIAS_ORDEN)) return;
        if (!mejor || o.fecha > mejor.fecha) mejor = o;
      });
      return mejor;
    }

    // Por factura: cada línea de vino o licor, con su proveedor.
    const facturas = new Map();
    for (const l of d.lineas || []) {
      const id = String(l.order_id || '');
      if (!facturas.has(id)) facturas.set(id, []);
      facturas.get(id).push(l);
    }

    const filas = new Map();   // nombre guardado → fila
    const fuera = [];          // líneas de vino/licor que no cuentan, para decir cuáles
    const fila = (nombre) => {
      if (!filas.has(nombre)) filas.set(nombre, { name: nombre, wine: 0, liquor: 0, lineas: 0, casadas: 0, sinOrden: 0, facturadoComo: new Set() });
      return filas.get(nombre);
    };
    const nombreDe = (v) => { const k = norm(v); return GUARDADO[k] || String(v || '').trim().toUpperCase(); };

    facturas.forEach((ls, id) => {
      const meVendor = (ls[0] && ls[0].vendor_name) || '';
      const enlazada = ords.get(ordenDeFactura.get(id) || '');
      const bebida = ls.filter(l => tipo(l.product_id));
      if (!bebida.length) return;

      // El transfer de McKenzie, o una factura casada con una orden TRANSFER.
      const transfer = esTransfer(meVendor) || (enlazada && norm(enlazada.vendor) === 'TRANSFER');

      // Línea por línea, y luego lo que no casó hereda el proveedor que
      // más dinero casó en la MISMA factura: una factura es de un
      // proveedor, y una línea suelta (un producto sin enlace) no cambia
      // de quién es.
      const asignadas = bebida.map(l => {
        if (transfer) return { l, nombre: TRANSFERS, casada: true };
        if (enlazada) return { l, nombre: nombreDe(enlazada.vendor), casada: true };
        const o = ordenDeLinea(l);
        return { l, nombre: o ? nombreDe(o.vendor) : null, casada: !!o };
      });
      const porNombre = new Map();
      asignadas.forEach(a => { if (a.nombre) porNombre.set(a.nombre, (porNombre.get(a.nombre) || 0) + Math.abs(n(a.l.line_price))); });
      const mayor = [...porNombre.entries()].sort((a, b) => b[1] - a[1])[0];

      for (const a of asignadas) {
        let nombre = a.nombre || (mayor && mayor[0]) || null;
        let sinOrden = false;
        if (!nombre) {
          // Sin orden: cuenta sólo si el proveedor es de bebida.
          if (!esDeBebida(meVendor)) {
            fuera.push({ vendor: meVendor, producto: a.l.vendor_item_name || '', fecha: dia(a.l.invoice_date), importe: c2(n(a.l.line_price)), tipo: tipo(a.l.product_id) });
            continue;
          }
          nombre = nombreDe(meVendor);
          sinOrden = true;
        }
        const f = fila(nombre);
        f[tipo(a.l.product_id)] += n(a.l.line_price);
        f.lineas++;
        if (a.casada) f.casadas++;
        if (sinOrden) f.sinOrden++;
        if (meVendor) f.facturadoComo.add(meVendor);
      }
    });

    const vendors = [...filas.values()].map(f => ({
      name: f.name, wine: c2(f.wine), liquor: c2(f.liquor),
      lineas: f.lineas, casadas: f.casadas, sinOrden: f.sinOrden, facturadoComo: [...f.facturadoComo].sort(),
      transfer: f.name === TRANSFERS
    })).sort((a, b) => (a.transfer - b.transfer) || ((b.wine + b.liquor) - (a.wine + a.liquor)));

    // Las ventas, día por día.
    const porDia = new Map((d.dias || []).map(x => [dia(x.business_date), x.totals]));
    const todos = [];
    for (let k = 0; ; k++) { const f = masDias(d.desde, k); if (f > d.hasta) break; todos.push(f); }
    let wineSales = 0, liquorSales = 0;
    const sinVentas = [], netos = [];
    for (const f of todos) {
      const t = porDia.get(f);
      if (!t) { sinVentas.push(f); continue; }
      const v = ventasDia(t);
      wineSales += v.wine; liquorSales += v.liquor;
      if (!v.bruto) netos.push(f);
    }

    const totalWine = c2(vendors.reduce((s, v) => s + v.wine, 0));
    const totalLiquor = c2(vendors.reduce((s, v) => s + v.liquor, 0));
    return {
      desde: d.desde, hasta: d.hasta,
      vendors, totalWine, totalLiquor,
      wineSales: c2(wineSales), liquorSales: c2(liquorSales),
      // Lo que la revisión tiene que decir, no esconder.
      sinVentas, netos, fuera,
      hayCompras: (d.lineas || []).length > 0,
      hayVentas: todos.length > sinVentas.length,
      lineasBebida: vendors.reduce((s, v) => s + v.lineas, 0),
      casadas: vendors.reduce((s, v) => s + v.casadas, 0)
    };
  }

  // ── Leer ─────────────────────────────────────────────────────────────
  //
  // Todo con BarStockRest.leerTodo (pagina: PostgREST corta en 1000) y
  // sólo las columnas que se usan. Una semana de Crown son ~300 líneas de
  // MarginEdge y 7 días de Toast; el historial de proveedores se lee una
  // vez por locación y sesión.
  const _historia = new Map();   // locId → { hasta, filas }
  const _cache = new Map();      // locId|desde|hasta → { t, r }
  const CACHE_MS = 5 * 60 * 1000;

  const lista = (xs) => '(' + xs.map(x => '"' + String(x).replace(/"/g, '\\"') + '"').join(',') + ')';
  const enc = encodeURIComponent;

  async function locationId() {
    const C = window.BarStockInventoryCloud;
    return C && C.fetchLocationId ? C.fetchLocationId() : null;
  }

  async function leerEnTrozos(base, campo, ids, resto) {
    const R = window.BarStockRest;
    let out = [];
    for (let i = 0; i < ids.length; i += 80) {
      const trozo = ids.slice(i, i + 80);
      out = out.concat(await R.leerTodo(base + '&' + campo + '=in.' + enc(lista(trozo)) + (resto || '')));
    }
    return out;
  }

  async function leer(desde, hasta, op) {
    op = op || {};
    const R = window.BarStockRest;
    if (!R || !R.leerTodo) throw new Error('The app is still loading. Try again in a moment.');
    const loc = op.locId || await locationId();
    if (!loc) throw new Error('Could not tell which location this is.');
    const clave = loc + '|' + desde + '|' + hasta;
    const c = _cache.get(clave);
    if (c && !op.fresco && Date.now() - c.t < CACHE_MS) return c.r;

    const L = 'location_id=eq.' + enc(loc);
    const [lineas, dias] = await Promise.all([
      R.leerTodo('marginedge_invoice_lines?' + L + '&invoice_date=gte.' + desde + '&invoice_date=lte.' + hasta +
        '&select=order_id,line_no,invoice_date,vendor_name,vendor_item_name,product_id,line_price&order=order_id,line_no'),
      R.leerTodo('toast_sales_days?' + L + '&business_date=gte.' + desde + '&business_date=lte.' + hasta +
        '&select=business_date,totals&order=business_date')
    ]);

    // Los tipos: sólo los de vino y licor (lo demás no hace falta).
    const tiposFilas = await R.leerTodo('marginedge_products?' + L + '&type=in.(WINE,LIQUOR)&select=product_id,type&order=product_id');
    const tipos = new Map(tiposFilas.map(p => [String(p.product_id), p.type]));

    // El historial de los proveedores de esta semana que traen vino o
    // licor sin orden: es lo único para lo que hace falta.
    const vendorsSemana = [...new Set(lineas.filter(l => tipos.has(String(l.product_id))).map(l => l.vendor_name).filter(Boolean))];
    let historia = [];
    if (vendorsSemana.length) {
      const h = _historia.get(loc) || { filas: [], vendors: new Set(), hasta: '' };
      const faltan = vendorsSemana.filter(v => !h.vendors.has(v));
      if (faltan.length) {
        const ini = masDias(hasta, -DIAS_HISTORIA);
        const nuevas = await leerEnTrozos('marginedge_invoice_lines?' + L + '&invoice_date=gte.' + ini + '&invoice_date=lte.' + hasta +
          '&select=vendor_name,product_id,line_price&order=order_id,line_no', 'vendor_name', faltan);
        h.filas = h.filas.concat(nuevas);
        faltan.forEach(v => h.vendors.add(v));
        _historia.set(loc, h);
      }
      historia = h.filas.filter(l => vendorsSemana.includes(l.vendor_name));
    }

    const facturasIds = [...new Set(lineas.map(l => String(l.order_id)).filter(Boolean))];
    const productos = [...new Set(lineas.filter(l => tipos.has(String(l.product_id))).map(l => String(l.product_id)))];
    const [facturaOrden, enlaces] = await Promise.all([
      facturasIds.length ? leerEnTrozos('invoice_order_links?' + L + '&select=order_id,vendor_order_id&order=order_id', 'order_id', facturasIds) : [],
      productos.length ? leerEnTrozos('marginedge_links?' + L + '&select=product_id,item_name&order=product_id', 'product_id', productos) : []
    ]);

    // Las órdenes de la ventana, y las enlazadas aunque sean de antes.
    const ini = masDias(desde, -DIAS_ORDEN - 1) + 'T00:00:00Z';
    const fin = masDias(hasta, 2) + 'T00:00:00Z';
    let ordenes = await R.leerTodo('vendor_orders?' + L + '&created_at=gte.' + enc(ini) + '&created_at=lt.' + enc(fin) +
      '&select=id,vendor,status,created_at&order=created_at');
    const ya = new Set(ordenes.map(o => String(o.id)));
    // Sin "none" (Unlink de la factura, order-receipts.SIN_ORDEN): no es
    // una orden, y vendor_orders.id es uuid (pedirla daba un 400).
    const faltanOrd = [...new Set(facturaOrden.map(x => String(x.vendor_order_id)))].filter(id => !ya.has(id) && id !== 'none');
    if (faltanOrd.length) ordenes = ordenes.concat(await leerEnTrozos('vendor_orders?select=id,vendor,status,created_at&order=id', 'id', faltanOrd));
    // Una orden cancelada no compró nada.
    ordenes = ordenes.filter(o => !/cancel/i.test(o.status || ''));
    const ordIds = ordenes.map(o => String(o.id));
    const itemsOrden = ordIds.length ? await leerEnTrozos('vendor_order_items?select=vendor_order_id,item_name&order=vendor_order_id', 'vendor_order_id', ordIds) : [];

    const r = calcular({ desde, hasta, lineas, historia, tipos, enlaces, facturaOrden, ordenes, itemsOrden, dias });
    r.locId = loc;
    _cache.set(clave, { t: Date.now(), r });
    return r;
  }

  function olvidar() { _cache.clear(); }

  window.BarStockCostAutofill = {
    _fijarHoy: (d) => { _hoyFijo = d || null; },
    calcular, leer, olvidar, semanas, esSemanal, ventasDia, lunesDe, masDias, fechaNY,
    GUARDADO, TRANSFERS, DIAS_ORDEN, DIAS_HISTORIA, PARTE_BEBIDA
  };
})();
