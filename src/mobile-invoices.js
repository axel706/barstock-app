(() => {
  if (window.BarStockMobileInvoices) return;

  // ── Las facturas de este ciclo ───────────────────────────────────────
  //
  // Hasta ahora las compras sólo se podían mirar por ARTÍCULO del
  // estante —"What came in", en el escritorio—. Sirve para conciliar,
  // pero no se parece a nada que tengas en la mano. Una factura sí: es
  // el papel que te dio el repartidor, con su número y su total.
  //
  // Esta pantalla existe para dos cosas que hoy no se pueden hacer:
  //
  //   1. Cuadrar contra el papel. Total, líneas y unidades arriba.
  //   2. Ver A QUÉ BOTELLA alimenta cada línea. Que "Daou Paso Robles
  //      Cabernet Sauvignon" esté cargando al Daou y no a otro no se
  //      podía comprobar en ningún sitio.
  //
  // Y la tercera, que es la que de verdad cambia el día a día: la
  // línea que no tiene botella se arregla AQUÍ, en el momento en que
  // la ves. Pedirte que te acuerdes y vayas a otra pantalla es el
  // paso que sobra.
  //
  // ── Sólo el ciclo abierto ────────────────────────────────────────
  //
  // Con las 82 facturas históricas, el primer día salen cuarenta cosas
  // de meses pasados y se abandona. Lo que importa es lo que todavía
  // no está contado en esta semana. Recién reiniciado el ciclo la
  // pantalla sale vacía, y eso se dice con palabras.
  //
  // ── Lo que NO hace ───────────────────────────────────────────────
  //
  // No escribe en el inventario. Enlazar una línea sólo dice qué
  // botella es; lo recibido y los precios se aplican desde la tarjeta
  // del Home, que es una decisión aparte y con su propio botón.

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const dinero = (n) => '$' + (Math.round((Number(n) || 0) * 100) / 100)
    .toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const n1 = (n) => String(Math.round((Number(n) || 0) * 100) / 100);
  // Sin el permiso "Money" (Axel, 2026-12-03, lámina A: "solo botellas en
  // la orden"), Invoices va sin totales en dinero: ni el de cada factura,
  // ni el de cada ciclo, ni el de cada línea; el precio de cada botella
  // ("$22.99 ea") se queda. Sin el candado cargado, sí ve dinero. El
  // escritorio es esta misma pantalla (abrirEscritorio).
  function veDinero() {
    const g = window.BarStockGuest;
    return !g || !g.puede || g.puede('ver_dinero');
  }

  // PostgREST corta en 1000 filas y no avisa.
  const PAGINA = 1000;
  const MAX_PAGINAS = 40;

  let _facturas = null;   // [{ id, vendor, numero, fecha, total, lineas[] }]
  // Lo que NO se enseña, por motivo. Que algo falte es aceptable; que
  // no haya forma de saber por qué, no.
  let _fuera = { comida: 0, ocultas: 0, sinFecha: 0 };
  let _antes = 0;
  // Las líneas descartadas, no sólo cuántas. Un contador dice que
  // falta algo; la lista dice QUÉ, y es la diferencia entre media
  // hora de preguntas y cinco segundos.
  let _descartadas = { comida: [], ocultas: [] };
  let _verFuera = '';   // '' | 'comida' | 'ocultas' | 'antes'
  let _viejas = null;   // facturas de ciclos anteriores, bajo demanda
  let _ciclos = null;   // aperturas registradas, de la mas nueva a la mas vieja
  let _enlaceOrden = null;  // { porFactura: Map, ordenes: [...] } o null
  // El reparto de Sent (BarStockMobileHistory.reparto): a qué orden le
  // dio el reparto por producto cada factura SIN enlace. Null mientras se
  // lee; las filas enseñan entretanto sólo lo que dicen los enlaces.
  let _reparto = null;
  // Los conjuntos que deciden QUE se enseña: proveedores ocultos,
  // facturas ocultas, que product_id es bebida, de quien es cada uno.
  // Se guardan porque los necesitan DOS vistas —la del ciclo y la de
  // ciclos anteriores— y montarlos dos veces fue justo el fallo: la
  // segunda lista salia con todos los proveedores.
  let _ctx = null;
  let _viejasFac = [];      // las facturas de antes, ya montadas
  let _verAjenas = false;   // enseñar tambien las que no son de barra
  let _eligiendoOrden = false;
  let _abierta = null;    // order_id de la que se está mirando
  // En el escritorio (desk-invoices.js, lámina "Invoices · desktop", A,
  // Axel 2026-11-26): la lista y la factura a la vez, cada una en su sitio
  // ({ lista, detalle, alCambiar, buscar }). La búsqueda, "sólo sin
  // botella" y el proveedor los pone el header de allí.
  let _esc = null;
  let _escBusca = '', _escSueltas = false, _escProv = '';
  let _busy = new Set();

  function cfg() {
    const c = window.BARSTOCK_CONFIG || {};
    return { url: c.SUPABASE_URL, key: c.SUPABASE_KEY };
  }

  async function locationId() {
    const P = window.BarStockParIntelligence;
    return P && P.fetchLocationId ? await P.fetchLocationId() : null;
  }

  function master() { return (window.state && window.state.master) || []; }

  // El mismo criterio de "mismo nombre" que el resto de la app. Los
  // nombres de proveedor llegan con puntuación distinta según el día.
  function norm(x) {
    const M = window.BarStockMarginEdgeMatch;
    if (M && M._norm) { try { return M._norm(x); } catch (e) {} }
    return String(x == null ? '' : x)
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toUpperCase().replace(/['\u2018\u2019\u00b4`]/g, '')
      .replace(/[^A-Z0-9]+/g, ' ').trim();
  }

  // ── Los ciclos que hubo ─────────────────────────────────────────
  //
  // `cycle_periods` guarda una fila por apertura. El FIN de un ciclo
  // es el inicio del siguiente, asi que no se guarda: se deduce.
  //
  // Si la tabla no existe todavia —su SQL se corre a mano— se
  // devuelve lista vacia y la pantalla se comporta como antes, con un
  // solo cajon. Que falte una migracion no puede tumbar una vista.
  async function ciclos() {
    if (_ciclos) return _ciclos;
    const { url, key } = cfg();
    const nombre = (window.BARSTOCK_CONFIG || {}).LOCATION_NAME || '';
    if (!url || !key || !nombre) { _ciclos = []; return _ciclos; }
    try {
      const r = await fetch(
        `${url}/rest/v1/cycle_periods?location_name=eq.${encodeURIComponent(nombre)}` +
        `&select=started_at&order=started_at.desc&limit=200`,
        { headers: { apikey: key, Authorization: `Bearer ${key}` } });
      const filas = await r.json();
      if (!Array.isArray(filas)) {
        console.warn('[facturas] falta la tabla cycle_periods. Corre la migracion 021.');
        _ciclos = [];
      } else {
        // Un "Skip this week" deshecho dejó su fila (la tabla no deja
        // borrar), pero ese ciclo no existió: no parte las facturas.
        const S = window.BarStockCountSkip;
        let fuera = [];
        if (S && S.deshechos) { try { fuera = await S.deshechos(); } catch (e) { fuera = []; } }
        _ciclos = filas.map(f => f.started_at).filter(Boolean)
          .filter(iso => !fuera.includes(Date.parse(iso)));
      }
    } catch (e) {
      console.warn('[facturas] no se pudieron leer los ciclos', e);
      _ciclos = [];
    }
    return _ciclos;
  }

  // Fecha local 'YYYY-MM-DD' de una marca de tiempo. La misma cuenta
  // que `fechaInicioLocal()` del ciclo: cortar el ISO da la fecha UTC,
  // y un ciclo abierto el 26 por la tarde en Pensilvania es el 27 en
  // UTC. Las facturas traen fecha sin hora, o sea local.
  function ymdLocal(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  // 'Oct 26'
  function corto(ymd) {
    const t = dia(ymd);
    if (!t.t) return ymd || '';
    return new Date(t.t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  // ── Las facturas, con su cabecera de ciclo ──────────────────────
  //
  // `agrupar` en false para las otras dos vistas —comida y ocultas—,
  // donde el ciclo no es la pregunta: ahi se listan seguidas, como
  // siempre.
  // Un BOTÓN, no un div. Eran divs y por eso no se podía entrar al
  // detalle de una factura de un ciclo anterior — ni enlazarla a una
  // orden, que es justo para lo que se mira esa lista.
  // El logo del proveedor, o sus iniciales (vendor-logo.js, el mismo
  // de Open y Sent). El nombre de MarginEdge no es el de la orden
  // ("PLCB" y no "LOOP"): la regla de reconocerlo vive allí.
  const logo = (v) => (window.BarStockVendorLogo ? window.BarStockVendorLogo.html(v) : '');

  // ── A qué orden va cada factura, a la vista ────────────────────────
  //
  // Axel, 2026-12-18 (lámina "Sent & Invoices · links at a glance",
  // pantalla 2): en cada fila, la orden a la que cuenta, sin abrirla.
  // Primero lo que dice su enlace guardado (a mano, el automático o
  // Unlink); sin enlace, lo que le dio el reparto por producto, el MISMO
  // de Sent (facturasPorOrden). Mientras ese reparto se lee, sin
  // etiqueta: mejor nada que un "No order" que luego resulta falso.
  // La etiqueta (.m-enl) es la de Sent.
  function ordenDe(id) {
    const k = String(id);
    const o = ((_enlaceOrden && _enlaceOrden.ordenes) || []).find(x => String(x.id) === k);
    if (o) return { po: o.po_number || o.app_order_id || '', vendor: o.vendor || '' };
    const h = _reparto && (_reparto.ordenes || []).find(x => x.id === k);
    return h ? { po: h.po, vendor: h.vendor } : null;
  }
  // ── La tarjeta del teléfono, con el estilo de Sent (Axel, 2026-12-19:
  //    "Invoices debería tener un estilo similar"; lámina B, pantalla 2) ──
  //
  // Las mismas líneas en todas, cada una en un renglón: a la izquierda el
  // proveedor y el número; a la derecha el total, cuántas líneas y la
  // orden a la que va; abajo, la franja que lo dice en palabras. "1
  // unlinked" pasa a la franja: "1 line without a bottle". Sólo el
  // teléfono: el escritorio sigue con la de siempre.
  const sinOrders = () => { const S = window.BarStockOrdersSwitch; return !!(S && S.apagado()); };
  function ordenTel(f) {
    const atada = (_enlaceOrden && _enlaceOrden.porFactura.get(String(f.id))) || '';
    const r = _reparto && _reparto.porFactura ? _reparto.porFactura.get(String(f.id)) : null;
    const ps = (!atada && r && !r.enlace && r.porProducto) || [];
    const nombre = (o) => o ? [o.po || 'an order', o.vendor].filter(Boolean).join(' \u00b7 ') : 'An earlier order';
    if (atada === SIN_ORDEN) return { tipo: 'fuera', tag: ['fuera', 'ti-unlink', 'Kept off orders'] };
    if (atada) return { tipo: 'orden', orden: String(atada), tag: ['si', 'ti-link', nombre(ordenDe(atada))] };
    if (ps.length === 1) return { tipo: 'prod', orden: String(ps[0]), tag: ['prod', 'ti-arrows-split-2', 'By product \u00b7 ' + ((ordenDe(ps[0]) || {}).po || 'an order')] };
    if (ps.length > 1) return { tipo: 'prod', tag: ['prod', 'ti-arrows-split-2', 'By product \u00b7 ' + ps.length + ' orders'] };
    // Sin órdenes en la app (orders-switch.js) "No order" es lo normal en
    // todas: no se dice.
    if (sinOrders()) return { tipo: 'sola', tag: null };
    if (_reparto) return { tipo: 'nada', tag: ['nada', 'ti-clock', 'No order'] };
    return { tipo: '', tag: null };
  }
  function franjaTel(f, ot) {
    const partes = [];
    if (f.sueltas) partes.push(f.sueltas + (f.sueltas === 1 ? ' line' : ' lines') + ' without a bottle');
    if (ot.orden && ot.tipo === 'orden' && _reparto) {
      const o = (_reparto.ordenes || []).find(x => x.id === ot.orden);
      const fuera = ((o && o.fuera) || []).filter(x => x.factura === String(f.id) && x.conBotella);
      const tot = fuera.reduce((t, x) => t + (Number(x.dinero) || 0), 0);
      if (fuera.length) partes.push(veDinero() ? dinero(tot) + ' not on this order'
        : fuera.length + (fuera.length === 1 ? ' line' : ' lines') + ' not on this order');
    }
    if (partes.length) return ['corto', 'ti-alert-triangle', partes.join(' \u00b7 ')];
    if (ot.tipo === 'orden') return ['bien', 'ti-circle-check', 'Matches the order'];
    if (ot.tipo === 'fuera') return ['espera', 'ti-unlink', 'Counts on its own, not on an order'];
    if (ot.tipo === 'prod') return ['viene', 'ti-arrows-split-2', 'Bottles given to orders by product'];
    if (ot.tipo === 'nada') return ['espera', 'ti-clock', 'Not on an order yet'];
    if (ot.tipo === 'sola') return ['bien', 'ti-circle-check', 'Every line has its bottle'];
    return ['espera', '', '\u00a0'];
  }
  function tarjetaTel(f, i) {
    const ot = ordenTel(f);
    const [cls, icono, texto] = franjaTel(f, ot);
    const n = f.lineas.length;
    const MH = window.BarStockMobileHistory;
    const et = MH && MH.etiquetaEnlace;
    const tag = ot.tag && et ? et(ot.tag[0], ot.tag[1], ot.tag[2])
      : '<span class="m-enl m-enl-hueco" aria-hidden="true">\u00a0</span>';
    return '<button type="button" class="m-hcard m-hcard-u m-hcard-iu" data-inv="' + i + '">' +
      logo(f.vendor) +
      '<span class="m-hcard-l">' +
        '<span class="m-hcard-v">' + esc(f.vendor || 'Unknown vendor') + '</span>' +
        '<span class="m-hcard-m">' + (f.numero ? '#' + esc(f.numero) : '') + '</span>' +
      '</span>' +
      '<span class="m-hcard-r m-hcard-ru">' +
        '<span class="m-hcard-a">' + (veDinero() ? dinero(f.total) : (Math.round(f.unidades * 10) / 10) + ' btl') + '</span>' +
        '<span class="m-hcard-q">' + n + (n === 1 ? ' line' : ' lines') + '</span>' +
        tag +
      '</span>' +
      '<span class="m-hfr m-hfr-' + cls + '">' + (icono ? '<i class="ti ' + icono + '" aria-hidden="true"></i>' : '') + esc(texto) + '</span>' +
    '</button>';
  }

  function etiquetaOrden(f) {
    const MH = window.BarStockMobileHistory;
    const et = MH && MH.etiquetaEnlace;
    if (!et) return '';
    const atada = (_enlaceOrden && _enlaceOrden.porFactura.get(String(f.id))) || '';
    let html = '';
    if (atada === SIN_ORDEN) html = et('fuera', 'ti-unlink', 'Kept off orders');
    else if (atada) {
      const o = ordenDe(atada);
      html = et('si', 'ti-link', o ? 'On ' + [o.po || 'an order', o.vendor].filter(Boolean).join(' \u00b7 ') : 'On an earlier order');
    } else if (_reparto && _reparto.porFactura) {
      const r = _reparto.porFactura.get(String(f.id));
      const ps = (r && !r.enlace && r.porProducto) || [];
      if (ps.length === 1) { const o = ordenDe(ps[0]); html = et('prod', 'ti-arrows-split-2', 'By product \u00b7 ' + (o ? o.po || o.vendor : 'an order')); }
      else if (ps.length > 1) html = et('prod', 'ti-arrows-split-2', 'By product \u00b7 ' + ps.length + ' orders');
      else if (!sinOrders()) html = et('nada', 'ti-clock', 'No order');
    }
    // En el teléfono todas las tarjetas miden lo mismo (Axel, 2026-12-19:
    // "el tamaño de las listas debe ser uniforme"): sin etiqueta, su
    // renglón queda vacío en vez de desaparecer.
    if (!html && !_esc) return '<span class="m-enl-fila m-enl-hueco" aria-hidden="true"><span class="m-enl">\u00a0</span></span>';
    return html ? '<span class="m-enl-fila">' + html + '</span>' : '';
  }
  // Cuántas facturas tiene ya cada orden (para "Link to an order"): las
  // enlazadas, y si se sabe el reparto, también las que le dio por producto.
  function facturasPorOrdenId() {
    const n = new Map();
    const sumar = (id, f) => { if (!n.has(id)) n.set(id, new Set()); n.get(id).add(f); };
    if (_enlaceOrden) _enlaceOrden.porFactura.forEach((o, f) => { if (o && o !== SIN_ORDEN) sumar(String(o), f); });
    if (_reparto && _reparto.porFactura) _reparto.porFactura.forEach((r, f) => {
      if (!r.enlace && !(_enlaceOrden && _enlaceOrden.porFactura.has(f))) (r.porProducto || []).forEach(o => sumar(String(o), f));
    });
    return n;
  }
  // El reparto de Sent, una vez por montar, en segundo plano: la lista
  // sale ya con los enlaces y las etiquetas sin enlace llegan después.
  async function leerReparto(host) {
    const MH = window.BarStockMobileHistory;
    if (!MH || !MH.reparto) return;
    try { _reparto = await MH.reparto(); }
    catch (e) { console.warn('[facturas] sin el reparto de Sent', e); return; }
    if (_esc) { if (_facturas && !_verFuera) pintarLista(_esc.lista); return; }
    // Sólo la lista: un detalle abierto se queda como está (puede haber
    // una línea a medio enlazar).
    if (host && host.isConnected && !_abierta && !_verFuera) pintar(host);
  }

  function tarjetaFactura(f) {
    return '<button type="button" class="m-hcard' + (_esc ? '' : ' m-hcard-iu') + '" data-vieja="' + esc(String(f.id)) + '">' +
      logo(f.vendor) +
      '<span class="m-hcard-l">' +
        '<span class="m-hcard-v">' + esc(f.vendor || 'Unknown vendor') + '</span>' +
        '<span class="m-hcard-m">' +
          (f.numero ? esc(f.numero) + ' · ' : '') +
          (f.fecha ? esc(dia(f.fecha).txt) + ' · ' : '') +
          f.n + (f.n === 1 ? ' line' : ' lines') +
        '</span>' +
        etiquetaOrden(f) +
      '</span>' +
      '<span class="m-hcard-r">' + (veDinero() ? '<span class="m-hcard-a">' +
        dinero(f.total) + '</span>' : '') + '</span>' +
      '<i class="ti ti-chevron-right m-hcard-go" aria-hidden="true"></i>' +
    '</button>';
  }

  function pintarGrupos(grupos, agrupar) {
    if (!agrupar) {
      return grupos.reduce((a, g) => a.concat(g.facturas), [])
                   .map(tarjetaFactura).join('');
    }
    let html = '';
    for (const g of grupos) {
      // Un ciclo sin facturas no se anuncia. La cabecera esta para
      // separar lo que hay, no para listar semanas vacias.
      if (!g.facturas.length) continue;

      const total = g.facturas.reduce((a, f) => a + (Number(f.total) || 0), 0);
      const n = g.facturas.length;

      let titulo, meta;
      if (g.sinRegistro) {
        titulo = g.hasta ? 'Before ' + corto(g.hasta) : 'No date';
        // Se dice POR QUE no tiene rango. La alternativa —enseñar una
        // fecha inventada— es peor que decir que no se sabe.
        meta = 'cycles not recorded yet';
      } else {
        titulo = corto(g.desde) + ' – ' + corto(g.hasta);
        const d = Math.max(1, Math.round(
          (dia(g.hasta).t - dia(g.desde).t) / 86400000));
        meta = d + (d === 1 ? ' day' : ' days');
      }

      html += '<div class="m-iciclo">' +
          '<span class="m-iciclo-t">' + esc(titulo) + '</span>' +
          '<span class="m-iciclo-s">' + esc(meta) + ' · ' +
            n + (n === 1 ? ' invoice' : ' invoices') +
            (veDinero() ? ' · ' + esc(dinero(total)) : '') + '</span>' +
        '</div>' +
        g.facturas.map(tarjetaFactura).join('');
    }
    return html;
  }

  // ── Enlazar una factura con su orden, a mano ────────────────────
  //
  // El emparejamiento automatico va por PRODUCTO dentro del ciclo y
  // funciona casi siempre. Casi: en Crown se pide en el portal de
  // LOOP, se va a la tienda, y la factura llega a nombre de Fine Wine
  // & Good Spirits. Son el mismo pedido y la app no tiene como
  // saberlo.
  //
  // Esto no afina el automatico: lo deja en paz y anade una forma de
  // que la persona que estuvo ahi lo diga. Un enlace a mano gana
  // sobre cualquier regla — ver `src/mobile-history.js`.
  // La orden que no existe de Unlink: la de order-receipts, para que
  // las dos digan lo mismo (sin él, el valor de siempre).
  const SIN_ORDEN = (window.BarStockOrderReceipts && window.BarStockOrderReceipts.SIN_ORDEN) || 'none';

  async function cargarEnlaceOrden() {
    if (_enlaceOrden) return _enlaceOrden;
    const { url, key } = cfg();
    const locId = await locationId();
    if (!url || !key || !locId) { _enlaceOrden = { porFactura: new Map(), ordenes: [] }; return _enlaceOrden; }

    let links = [], ordenes = [];
    try {
      links = await leerPaginado(url, key,
        `invoice_order_links?location_id=eq.${locId}` +
        `&select=order_id,vendor_order_id&order=order_id.asc`);
    } catch (e) {
      // Tabla opcional: su SQL se corre a mano. Sin ella no se puede
      // enlazar, pero la pantalla no se cae.
      console.warn('[facturas] falta invoice_order_links. Corre la migracion 022.');
    }
    try {
      // Solo las del ciclo abierto y un poco antes: enlazar una
      // factura a una orden de hace tres meses no es un caso real, y
      // una lista de trescientas no se puede mirar en un telefono.
      const desde = new Date(dia(desdeCiclo()).t - 30 * 86400000).toISOString();
      ordenes = await leerPaginado(url, key,
        `vendor_orders?location_id=eq.${locId}&created_at=gte.${desde}` +
        `&select=id,app_order_id,vendor,po_number,created_at,subtotal` +
        `&order=created_at.desc`);
    } catch (e) {
      console.warn('[facturas] no se pudieron leer las ordenes', e);
    }

    _enlaceOrden = {
      porFactura: new Map(links.map(l => [String(l.order_id), String(l.vendor_order_id)])),
      ordenes: ordenes
    };
    return _enlaceOrden;
  }

  async function guardarEnlaceOrden(facturaId, ordenId) {
    const { url, key } = cfg();
    const locId = await locationId();
    // La escritura vive en invoice-order-auto.guardarAMano, la misma que usa
    // "Add invoices" de Sent (varias facturas a una orden): un solo sitio
    // que escribe enlaces a mano. Allí está por qué `on_conflict` no es
    // opcional (sin él, reenlazar daba 409 y el mensaje mandaba a correr
    // una migración ya corrida) y por qué va como 'manual'. El error
    // trae su estado (e.status), como antes.
    const A = window.BarStockInvoiceOrderAuto;
    if (!A || !A.guardarAMano) throw new Error('Linking is not available right now.');
    await A.guardarAMano({ url, key, locId, pares: [{ factura: facturaId, orden: ordenId }] });
    (await cargarEnlaceOrden()).porFactura.set(String(facturaId), String(ordenId));
    // Lo que Sent sabía del reparto ya no vale: con este enlace cambia.
    const MH = window.BarStockMobileHistory;
    if (MH && MH.olvidar) MH.olvidar();
    if (_reparto) _reparto = null;
  }

  function desdeCiclo() {
    // La fecha del reinicio en LOCAL, no cortando el ISO: `resetAt()`
    // es UTC y un ciclo reiniciado el 26 por la tarde en Pensilvania
    // es el 27 en UTC. Las facturas traen fecha sin hora —fecha
    // local—, así que comparar contra la UTC se comía el día entero
    // del reinicio. Faltaban dos facturas del 26 por esto.
    const W = window.BarStockWeeklyCycle;
    const t = (W && W.fechaInicioLocal) ? W.fechaInicioLocal() : '';
    if (t) return t;
    return new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10);
  }

  // 'YYYY-MM-DD' con new Date() se lee en UTC: al oeste de Greenwich
  // una factura del 27 se enseñaría como del 26.
  function dia(ymd) {
    const p = String(ymd || '').slice(0, 10).split('-');
    if (p.length !== 3) return { t: 0, txt: '' };
    const d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    return {
      t: d.getTime(),
      txt: d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
    };
  }

  // Conteo sin descargar filas: el número viene en la cabecera.
  async function contar(url, key, ruta) {
    try {
      const r = await fetch(`${url}/rest/v1/${ruta}&limit=0`, {
        headers: {
          apikey: key, Authorization: `Bearer ${key}`,
          Prefer: 'count=exact', Range: '0-0'
        }
      });
      const n = Number(String(r.headers.get('content-range') || '').split('/')[1]);
      return isFinite(n) ? n : 0;
    } catch (e) { return 0; }
  }

  async function leerPaginado(url, key, ruta) {
    let todo = [];
    for (let p = 0; p < MAX_PAGINAS; p++) {
      const r = await fetch(`${url}/rest/v1/${ruta}&limit=${PAGINA}&offset=${p * PAGINA}`,
        { headers: { apikey: key, Authorization: `Bearer ${key}` } });
      if (!r.ok) throw new Error(await r.text());
      const trozo = await r.json();
      if (!Array.isArray(trozo) || !trozo.length) break;
      todo = todo.concat(trozo);
      if (trozo.length < PAGINA) break;
    }
    return todo;
  }

  // ── Leer ───────────────────────────────────────────────────────────

  async function cargar() {
    const { url, key } = cfg();
    const locId = await locationId();
    if (!url || !key || !locId) throw new Error('No location.');

    const d = desdeCiclo();

    // ── Una tabla que falte no puede tumbar la pantalla ─────────────
    //
    // La primera versión leía las tres con un `Promise.all` pelado.
    // Si `marginedge_not_mine` todavía no existe —su SQL se corre a
    // mano— la lectura falla y se lleva por delante TODA la vista: no
    // ves tus facturas por una tabla que sólo sirve para descartar
    // papel de cocina.
    //
    // Las facturas son obligatorias: sin ellas no hay nada que
    // enseñar y el error sí tiene que verse. Las otras dos degradan:
    // sin vínculos todo sale como "sin botella", y sin descartados no
    // hay nada descartado. Las dos cosas son ciertas y se entienden.
    const opcional = async (ruta) => {
      try { return await leerPaginado(url, key, ruta); }
      catch (e) { console.warn('[facturas] tabla opcional', ruta, e); return []; }
    };

    const [lineas, enlaces, fuera, bebida, ocultos] = await Promise.all([
      // ── Y las que no traen fecha ────────────────────────────────
      //
      // MarginEdge manda `invoiceDate` nula en algunas, y entonces se
      // guarda nula. Un filtro `>= fecha` EXCLUYE los nulos, así que
      // esas facturas desaparecían para siempre sin que nada lo
      // dijera. Entran, y se agrupan aparte.
      leerPaginado(url, key,
        `marginedge_invoice_lines?location_id=eq.${locId}` +
        `&or=(invoice_date.gte.${d},invoice_date.is.null)` +
        `&select=order_id,line_no,invoice_date,invoice_number,vendor_name,status,` +
        `product_id,packaging_id,vendor_item_name,unit_price,quantity,line_price` +
        `&order=order_id.asc,line_no.asc`),
      opcional(`marginedge_links?location_id=eq.${locId}&select=product_id,item_name&order=product_id.asc`),
      opcional(`marginedge_not_mine?location_id=eq.${locId}&select=product_id&order=product_id.asc`),
      // ── Sólo bebida ─────────────────────────────────────────────
      //
      // MarginEdge manda el restaurante ENTERO. La primera versión
      // enseñaba todo y la pantalla se llenó de J. Ambrogi Foods,
      // cebolla, marisco, Amazon y "Fish Window Cleaning", con cada
      // línea diciendo "no bottle claims this" — claro que no: no son
      // botellas. Eso no es una lista de trabajo, es ruido.
      //
      // Se piden sólo los ids de categoría de bebida, que son unos
      // pocos miles de los diez mil y pico del catálogo, y se filtra
      // contra ellos. Es la misma familia de tipos que usa la
      // pantalla de emparejar.
      opcional(`marginedge_products?location_id=eq.${locId}` +
        `&type=in.(BEER,LIQUOR,WINE,NA_BEVERAGES)&select=product_id&order=product_id.asc`),
      // Proveedores y facturas que dijiste que no son de la barra. El
      // servidor ya no los guarda; esto es para que desaparezcan al
      // instante, sin esperar al siguiente sync.
      opcional(`marginedge_hidden?location_id=eq.${locId}&select=kind,clave&order=clave.asc`)
    ]);

    const ocultoVendor = new Set(
      ocultos.filter(o => o.kind === 'vendor').map(o => String(o.clave)));
    const ocultoFactura = new Set(
      ocultos.filter(o => o.kind === 'invoice').map(o => String(o.clave)));

    // Sin catálogo guardado no se puede distinguir bebida de comida.
    // En ese caso se enseña todo: es peor esconder una factura real
    // que colar una de lechuga.
    // Cuántas líneas quedaron fuera por ser anteriores al ciclo. Sólo
    // el número: sirve para explicar un hueco, no para enseñarlas.
    _antes = await contar(url, key,
      `marginedge_invoice_lines?location_id=eq.${locId}&invoice_date=lt.${d}&select=order_id`);

    const esBebida = bebida.length
      ? new Set(bebida.map(p => String(p.product_id)))
      : null;

    const dueno = new Map(enlaces.map(e => [String(e.product_id), e.item_name || '']));
    const descartado = new Set(fuera.map(e => String(e.product_id)));
    // La botella de una línea concreta (invoice-line-links.js): gana sobre
    // la del producto sólo en esa línea de esa factura.
    const LL = window.BarStockInvoiceLineLinks;
    let porLinea = new Map();
    if (LL) { try { porLinea = await LL.leer({ url, key, locId }); } catch (e) {} }

    _fuera = { comida: 0, ocultas: 0, sinFecha: 0 };
    _descartadas = { comida: [], ocultas: [] };

    // El contexto, para que la vista de ciclos anteriores filtre con
    // EXACTAMENTE el mismo criterio. Sin esto montaba su propia lista
    // en crudo y salian todos los proveedores, incluidos los que
    // marcaste como no tuyos y las facturas que no son de barra.
    _ctx = { ocultoFactura, ocultoVendor, esBebida, dueno, descartado, porLinea };

    const todas = armar(lineas, _ctx, true);
    sugerir(todas);
    _facturas = todas;
    return todas;
  }

  // ── De lineas sueltas a facturas ────────────────────────────────
  //
  // Lo usan la lista del ciclo y la de ciclos anteriores. Estaba
  // escrito solo en la primera, y la segunda se monto aparte: por eso
  // una filtraba proveedores ocultos y comida, y la otra no.
  //
  // `contar` solo en la del ciclo: los contadores del pie —"6 no son
  // bebida", "3 de proveedores ocultos"— explican huecos de ESA
  // lista.
  function armar(lineas, ctx, contar) {
    const { ocultoFactura, ocultoVendor, esBebida, dueno, descartado, porLinea } = ctx;
    const LL = window.BarStockInvoiceLineLinks;
    const porOrden = new Map();
    for (const l of lineas) {
      const id = String(l.order_id);
      if (ocultoFactura.has(id) || ocultoVendor.has(norm(l.vendor_name))) {
        if (contar) { _fuera.ocultas++; _descartadas.ocultas.push(l); }
        continue;
      }
      let f = porOrden.get(id);
      if (!f) {
        f = { id, vendor: l.vendor_name || '', numero: l.invoice_number || '',
              fecha: l.invoice_date || '', status: l.status || '',
              total: 0, unidades: 0, sueltas: 0, ocultas: 0, lineas: [] };
        porOrden.set(id, f);
      }
      const pid = String(l.product_id || '');

      // La comida se cuenta pero no se enseña: hay que poder decir
      // "y 6 líneas más que no son bebida" en vez de que los totales
      // no cuadren con el papel sin explicación.
      // Comida fuera, pero sólo cuando se SABE que lo es.
      //
      // `esBebida` son los product_id del catálogo actual de
      // MarginEdge. Una línea sin product_id, o de un producto que ya
      // no está en ese catálogo —cosa normal en facturas viejas— no
      // se puede clasificar: no es prueba de que sea comida.
      // Descartarla sería hacer desaparecer una factura real sin
      // decirlo, que es el fallo que llevamos todo el día persiguiendo.
      if (esBebida && pid && !esBebida.has(pid)) {
        f.ocultas++;
        if (contar) { _fuera.comida++; _descartadas.comida.push(l); }
        continue;
      }

      // Lo que se dijo de la línea: su botella (Fix, en Sent) o la de su
      // empaque (Fix this price); '' = no es ninguna de las tuyas.
      const dicho = (porLinea && LL) ? LL.deLinea(l, porLinea) : { propia: '' };
      const deLinea = dicho.propia;
      const item = dicho.item === '' ? '' : dicho.item || dueno.get(pid) || '';
      // Descartado no es lo mismo que suelto: dijiste que no es tuyo,
      // así que no vuelve a pedir atención.
      const suelto = !item && dicho.item !== '' && !descartado.has(pid);
      if (suelto) f.sueltas++;
      f.total += Number(l.line_price) || 0;
      f.unidades += Number(l.quantity) || 0;
      f.lineas.push({
        pid,
        nombre: l.vendor_item_name || pid,
        qty: Number(l.quantity) || 0,
        unit: Number(l.unit_price) || 0,
        total: Number(l.line_price) || 0,
        item, suelto,
        // La botella la dijiste para esta línea sola (Fix, en Sent).
        soloAqui: !!deLinea
      });
    }

    // Una factura sin una sola línea de bebida no pinta nada aquí.
    // "Fish Window Cleaning" no es una compra de barra.
    const todas = Array.from(porOrden.values()).filter(f => f.lineas.length);
    for (const f of todas) {
      f.ts = dia(f.fecha).t;
      if (!f.fecha) { f.sinFecha = true; if (contar) _fuera.sinFecha++; }
    }
    // Las sin fecha al final: no se pueden ordenar con las demás, pero
    // tampoco pueden desaparecer.
    todas.sort((a, b) =>
      (a.sinFecha ? 1 : 0) - (b.sinFecha ? 1 : 0) ||
      b.ts - a.ts || String(a.vendor).localeCompare(String(b.vendor)));

    return todas;
  }

  // El mismo motor de parecido de la pantalla de emparejar, importado.
  // Dos motores darían dos respuestas distintas a la misma pregunta
  // según por dónde entraras.
  function sugerir(facturas) {
    const M = window.BarStockMarginEdgeMatch;
    const filas = master();
    if (!M || !M._puntuar || !filas.length) return;
    if (M._idf) { try { M._idf(filas.map(r => r.item)); } catch (e) {} }

    for (const f of facturas) {
      for (const l of f.lineas) {
        if (!l.suelto) continue;
        let mejor = null, mejorS = 0;
        for (const r of filas) {
          const s = M._puntuar(r.item, l.nombre);
          if (s > mejorS) { mejorS = s; mejor = r; }
        }
        // Por debajo de esto no se propone: más vale preguntar que
        // adivinar, porque un enlace equivocado mueve dinero a la
        // botella que no es.
        if (mejor && mejorS >= 0.42) l.sugerida = mejor;
      }
    }
  }

  // ── Pintar ─────────────────────────────────────────────────────────

  function pintarLista(host) {
    const n = _facturas.length;

    if (!n) {
      // El pie va TAMBIEN aqui, y es donde mas falta hace: el dia
      // despues de abrir un ciclo no hay ni una factura propia, y sin
      // el pie la unica puerta a las anteriores no existe. Justo lo
      // que ve quien acaba de reiniciar la semana.
      //
      // Estaba fuera por el return temprano de arriba. Es el mismo
      // patron que ya mordio en settings-integrations.js y en el panel
      // de admin: codigo que decide lo que el usuario ve, colocado
      // donde no se ejecuta en el camino que importa.
      host.innerHTML = cabecera() +
        '<div class="m-ivacio"><b>No invoices yet this cycle.</b><br>' +
        'They show up on their own as MarginEdge closes them.</div>' +
        pieHuecos();
      enlacesDelPie(host);
      salirDeLaRaiz(host);
      return;
    }

    let html = cabecera();
    let ultimoDia = '';
    if (_esc) {
      const t = _facturas.reduce((a, f) => a + (Number(f.total) || 0), 0);
      html += '<div class="m-lab">This cycle · ' + n + (n === 1 ? ' invoice' : ' invoices') + (veDinero() ? ' · ' + dinero(t) : '') + '</div>';
    }
    let vistas = 0;

    for (let i = 0; i < n; i++) {
      const f = _facturas[i];
      if (_esc && !pasaEsc(f)) continue;
      vistas++;
      const d = f.sinFecha ? 'No date from MarginEdge' : dia(f.fecha).txt;
      if (d !== ultimoDia) { html += '<div class="m-iday">' + esc(d) + '</div>'; ultimoDia = d; }

      // `m-hcard` es la tarjeta que ya usan el historial de órdenes y
      // las filas de inventario. Se reusa en vez de inventar otra: la
      // primera versión eran filas sueltas con una rayita, y al lado
      // del resto de la app se veían de otro programa.
      // Teléfono y, desde el 2026-12-20, también el escritorio.
      html += tarjetaTel(f, i).replace('class="m-hcard m-hcard-u m-hcard-iu"',
        'class="m-hcard m-hcard-u m-hcard-iu' + (_esc && f.id === _abierta ? ' sel' : '') + '"');
      continue;
      html +=
        '<button type="button" class="m-hcard' + (_esc ? (f.id === _abierta ? ' sel' : '') : ' m-hcard-iu') + '" data-inv="' + i + '">' +
          logo(f.vendor) +
          '<span class="m-hcard-l">' +
            '<span class="m-hcard-v">' + esc(f.vendor || 'Unknown vendor') + '</span>' +
            '<span class="m-hcard-m">' +
              (f.numero ? esc(f.numero) + ' &middot; ' : '') +
              f.lineas.length + (f.lineas.length === 1 ? ' line' : ' lines') +
            '</span>' +
            etiquetaOrden(f) +
          '</span>' +
          // La pastilla es lo que te hace abrirla: sin ella una factura
          // completa y una a la que le falta una botella se ven igual.
          // Va bajo el importe, donde Sent pone la suya, y no al lado del
          // número: con uno largo (los de 21 cifras de Fine Wine) bajaba
          // de renglón y se encimaba (Axel, 2026-11-21).
          '<span class="m-hcard-r">' + (veDinero() ? '<span class="m-hcard-a">' + dinero(f.total) + '</span>' : '') +
            (f.sueltas ? '<i class="m-iflag">' + f.sueltas + ' unlinked</i>' : '') +
          '</span>' +
          '<i class="ti ti-chevron-right m-chev" aria-hidden="true"></i>' +
        '</button>';
    }

    if (_esc && !vistas) html += '<div class="m-empty">' + (_escBusca.trim() ? 'No invoice has that vendor, number or product.' : 'Nothing with that filter.') + '</div>';
    html += pieHuecos();

    host.innerHTML = html;
    salirDeLaRaiz(host);
    host.querySelectorAll('[data-inv]').forEach(b => {
      b.onclick = () => { _abierta = _facturas[Number(b.dataset.inv)].id; pintar(host); cambioDeNivel(); };
    });
    enlacesDelPie(host);
  }

  // Los enlaces del pie, en su propia funcion: los pintan DOS caminos
  // —la lista con facturas y la lista vacia— y engancharlos solo en
  // uno es como el de arriba se quedo sin ellos.
  function enlacesDelPie(host) {
    host.querySelectorAll('[data-ver]').forEach(b => {
      b.onclick = () => { _verFuera = b.dataset.ver; pintar(host); cambioDeNivel(); };
    });
  }

  // ── Por qué no está aquí ───────────────────────────────────────────
  //
  // Hoy faltaban dos facturas de Fine Wine & Good Spirits y no había
  // manera de saber si era por el filtro de bebida, por el ciclo, por
  // estar ocultas o porque no se habían descargado. Media hora para
  // una respuesta que la pantalla podía dar sola.
  function pieHuecos() {
    const t = [];
    if (_fuera.comida)  t.push('<button type="button" class="m-ilink" data-ver="comida">' +
                               _fuera.comida + ' not beverages</button>');
    if (_fuera.ocultas) t.push('<button type="button" class="m-ilink" data-ver="ocultas">' +
                               _fuera.ocultas + ' from hidden vendors</button>');
    if (_antes)         t.push('<button type="button" class="m-ilink" data-ver="antes">' +
                               _antes + ' from earlier cycles</button>');
    if (!t.length) return '';
    return '<div class="m-ipie"><b>Not shown here:</b> ' + t.join(' · ') +
      '. Tap any of them to see what they are.</div>';
  }

  // ── Qué hay detrás de cada número ──────────────────────────────────
  //
  // Un contador dice que falta algo; sin la lista no se puede saber
  // si lo que falta es lechuga o la factura que estás buscando. Eso
  // costó varias rondas de preguntas, así que se enseña.
  async function pintarFuera(host) {
    const cual = _verFuera;
    const titulo = cual === 'comida' ? 'Not beverages'
                 : cual === 'ocultas' ? 'From hidden vendors'
                 : 'Earlier cycles';

    host.innerHTML =
      cab({ volverA: 'Invoices', titulo: titulo, sub: 'Reading…' });

    let lineas = [];
    try {
      if (cual === 'antes') {
        if (!_viejas) {
          const { url, key } = cfg();
          const locId = await locationId();
          // LAS MISMAS columnas que la lista del ciclo. Antes se pedian
          // cuatro campos sueltos, y por eso estas facturas no podian
          // abrirse: sin `product_id` ni `vendor_item_name` no hay
          // detalle que enseñar.
          _viejas = await leerPaginado(url, key,
            `marginedge_invoice_lines?location_id=eq.${locId}&invoice_date=lt.${desdeCiclo()}` +
            `&select=order_id,product_id,packaging_id,vendor_item_name,invoice_date,invoice_number,` +
            `vendor_name,unit_price,line_price,quantity,status` +
            `&order=invoice_date.desc`);
        }
        lineas = _viejas;
      } else {
        lineas = _descartadas[cual] || [];
      }
    } catch (e) {
      host.innerHTML =
        cab({ volverA: 'Invoices', titulo: titulo }) +
        '<div class="m-ivacio mal">' + esc(String(e && e.message || e)) + '</div>';
      volverCon(host, () => { _verFuera = ''; pintar(host); cambioDeNivel(); });
      return;
    }

    // ── Por FACTURA, y con EL MISMO criterio que la lista del ciclo ──
    //
    // Antes esto montaba su propia agrupacion en crudo: sin filtrar
    // proveedores ocultos ni lineas que no son bebida. El resultado
    // era una lista interminable con TODOS los proveedores, incluidos
    // los que marcaste como no tuyos.
    //
    // Ahora usa `armar()`, el mismo de la lista del ciclo. `contar` en
    // false: los contadores del pie explican huecos de aquella, no de
    // esta.
    // ── Con qué criterio se agrupa cada vista ───────────────────────
    //
    // "Earlier cycles" son facturas de verdad, así que pasan por el
    // MISMO filtro que la lista del ciclo: proveedores ocultos fuera,
    // comida fuera. Eso es lo que faltaba.
    //
    // Las otras dos enseñan justo lo que ese filtro descarta. Pasarlas
    // por él las dejaría vacías — que es exactamente lo que acabo de
    // hacer al unificarlas sin pensar. Ahí se agrupa sin excluir nada.
    const SIN_FILTRO = {
      ocultoFactura: new Set(), ocultoVendor: new Set(),
      esBebida: null, dueno: new Map(), descartado: new Set()
    };
    const ctx = cual === 'antes' ? (_ctx || SIN_FILTRO) : SIN_FILTRO;
    let facturas = armar(lineas, ctx, false);

    // ── Lo que no es una compra de barra ────────────────────────────
    //
    // En el ciclo abierto basta con el filtro de bebida: los productos
    // de esta semana estan en el catalogo de MarginEdge, asi que se
    // sabe cual es cual.
    //
    // En el historial no. Un producto de hace meses puede no estar ya
    // en ese catalogo, y descartar por eso haria desaparecer facturas
    // reales — por eso una linea con producto desconocido se conserva.
    // El efecto secundario fue que se colaron Target y la ferreteria.
    //
    // Asi que aqui la pregunta es por FACTURA, no por linea: es una
    // compra de barra si ALGUNA de sus lineas apunta a algo tuyo —una
    // botella enlazada, o un producto que el catalogo dice que es
    // bebida—. Una factura de Target no tiene ninguna.
    //
    // Y no se esconden en silencio: se cuentan y se pueden desplegar.
    // Esconder sin decirlo es el fallo que ya nos costo caro con los
    // productos "dormidos".
    let ajenas = 0;
    if (cual === 'antes' && _ctx) {
      const mia = (f) => f.lineas.some(l =>
        (_ctx.dueno && _ctx.dueno.has(l.pid)) ||
        (_ctx.esBebida && _ctx.esBebida.has(l.pid)));
      const dentro = facturas.filter(mia);
      ajenas = facturas.length - dentro.length;
      if (!_verAjenas) facturas = dentro;
    }
    for (const f of facturas) f.n = f.lineas.length;
    _viejasFac = cual === 'antes' ? facturas : _viejasFac;

    // ── Repartirlas por el ciclo en que cayeron ─────────────────────
    //
    // Era un cajon plano: en dos meses, cuatrocientas facturas
    // ordenadas por fecha y nada mas. Ahora cada una cae en el ciclo
    // que estaba abierto el dia que llego.
    //
    // El ultimo grupo es el de antes del primer registro. Esa historia
    // NO existe —`weekly_reset_at` solo recordaba el ciclo abierto— y
    // no hay de donde sacarla, asi que se dice con esas palabras en
    // vez de inventar una fecha.
    const aperturas = cual === 'antes' ? await ciclos() : [];
    const grupos = [];
    if (aperturas.length) {
      // De la mas nueva a la mas vieja: [inicio, fin) en fecha local.
      for (let i = 0; i < aperturas.length; i++) {
        grupos.push({
          desde: ymdLocal(aperturas[i]),
          hasta: i === 0 ? desdeCiclo() : ymdLocal(aperturas[i - 1]),
          facturas: []
        });
      }
    }
    // El cajon del final, siempre: recoge lo anterior al primer
    // registro, y tambien cualquier factura sin fecha legible.
    const primera = aperturas.length ? ymdLocal(aperturas[aperturas.length - 1]) : '';
    grupos.push({ desde: '', hasta: primera, facturas: [], sinRegistro: true });

    for (const f of facturas) {
      const d = String(f.fecha || '').slice(0, 10);
      const g = grupos.find(x => !x.sinRegistro && d >= x.desde && d < x.hasta);
      (g || grupos[grupos.length - 1]).facturas.push(f);
    }

    const sub = cual === 'comida'
      ? 'Invoices with lines whose product is not in a beverage category. ' +
        'The count is lines; this list is invoices.'
      : cual === 'ocultas'
        ? 'Invoices from vendors you marked as not yours.'
        : 'Invoices from cycles that are already closed. Nothing is deleted — ' +
          'the prices and matches they set are still in place.';

    host.innerHTML =
      cab({ volverA: 'Invoices', titulo: titulo }) +
      '<div class="m-isub">' + sub + '</div>' +
      (facturas.length ? pintarGrupos(grupos, cual === 'antes')
        : '<div class="m-ivacio"><b>Nothing here.</b><br>' +
          'The count came from a different query — tell me and I will look at it.</div>') +
      '<div class="m-ipie">' + facturas.length +
        (facturas.length === 1 ? ' invoice' : ' invoices') +
        (ajenas
          ? ' · <button type="button" class="m-ilink" id="miAjenas">' +
            (_verAjenas ? 'hide ' : 'show ') + ajenas +
            ' with nothing of yours</button>'
          : '') +
      '</div>';

    // Entrar al detalle desde aqui. Es lo que faltaba: sin esto la
    // lista de ciclos anteriores se podia mirar pero no abrir, y
    // enlazar una factura a su orden —que es para lo que se mira— era
    // imposible.
    const aj = host.querySelector('#miAjenas');
    if (aj) aj.onclick = () => { _verAjenas = !_verAjenas; pintar(host); };

    host.querySelectorAll('[data-vieja]').forEach(b => {
      b.onclick = () => {
        _abierta = b.dataset.vieja;
        pintar(host);
        cambioDeNivel();
      };
    });

    volverCon(host, () => { _verFuera = ''; pintar(host); cambioDeNivel(); });
  }

  // El encabezado lo arma el armazón: chevron a la izquierda del
  // título, en la misma fila. Esta pantalla se había quedado con el
  // patrón viejo porque usaba su propia clase, `m-iback`, y no salió
  // en el barrido de `m-back`.
  //
  // Desde 2026-11-12 (Axel: "la misma historia para Sent e Invoices"),
  // con el armazón el título va a la banda en el sitio del logo y el
  // botón de la izquierda es atrás, como Settings: la página sólo pinta
  // su subtítulo. Vale para todo lo que se abre desde Invoices —una
  // factura, "Not beverages", los ciclos anteriores—, que un nivel con
  // el nombre en la banda y el de al lado con chevron en la página
  // sería otra vez dos maneras de volver.
  const cab = (o) => {
    const M = window.BarStockMobile;
    if (!_esc && M && M.enBanda && M.enBanda(o.titulo || '')) {
      return o.sub ? '<div class="m-hsub m-set-intro">' + esc(o.sub) + '</div>' : '';
    }
    return (M && M.cabecera) ? M.cabecera(o) : '<div class="m-inv-t">' + esc(o.titulo || '') + '</div>';
  };
  const volverCon = (host, fn) => {
    // En el escritorio no hay banda: la vuelta es el ‹ de la cabecera.
    if (_esc) { const a = host.querySelector('.m-atras'); if (a) a.onclick = fn; return; }
    const M = window.BarStockMobile;
    if (!M) return;
    if (M.alVolver && M.alVolver(host, fn)) return;
    if (M.alVolverBanda) M.alVolverBanda(fn);
  };

  // La raíz de esta pantalla NO tenía vuelta, y se entra a ella igual
  // que a Ajustes o al historial: desde More, donde ninguna pestaña
  // queda encendida. Sin flecha no había forma de salir salvo pulsar
  // otra pestaña — que es irse, no volver.
  // La raíz ya no pinta encabezado: el título, el subtítulo y el
  // segmentado los pone la pantalla de Orders, que es donde vive
  // esta sección desde la mudanza.
  function cabecera() { return ''; }
  function salirDeLaRaiz() {}

  // La de bottle-search.js: la misma línea aquí y en el buscador.
  function ficha(r) {
    const B = window.BarStockBottleSearch;
    return B && B.fichaFila ? B.fichaFila(r) : '';
  }

  // ── "Esta factura es de esta orden" ─────────────────────────────
  //
  // Va justo debajo de los totales y encima de las lineas: es una
  // afirmacion sobre la factura entera, no sobre un producto.
  //
  // Cuando ya esta enlazada se dice a cual y se puede soltar. El
  // enlace equivocado tiene que poder quitarse sin obligarte a elegir
  // otro para salir del paso — el mismo criterio que el `Unlink` de
  // las botellas.
  function bloqueOrden(f) {
    const d = _enlaceOrden;
    if (!d) return '';
    const atada = d.porFactura.get(String(f.id)) || '';
    // Sin órdenes en la app no hay a cuál enlazar; una de antes, que ya
    // está en la suya, se sigue diciendo.
    if (!atada && sinOrders()) return '';

    if (_eligiendoOrden) {
      const antes = _eligiendoOrden === 'antes';
      const ords = ordenesPara(antes ? 'antes' : 'todas', d.ordenes, dia(desdeCiclo()).t);
      // Cuántas facturas tiene ya cada orden (lámina, pantalla 5): enlazar
      // ésta se SUMA a ellas, no las quita.
      const yaTiene = facturasPorOrdenId();
      const MH = window.BarStockMobileHistory;
      const cuantas = (o) => {
        if (!MH || !MH.etiquetaEnlace) return '';
        const n = (yaTiene.get(String(o.id)) || new Set()).size;
        return ' ' + (n ? MH.etiquetaEnlace('si', 'ti-link', n + (n === 1 ? ' invoice' : ' invoices'))
                        : MH.etiquetaEnlace('nada', 'ti-clock', 'no invoice yet'));
      };
      const lista = ords.length
        ? ords.map(o =>
            '<button type="button" class="m-iord" data-ord="' + esc(String(o.id)) + '">' +
              '<span class="m-iord-l">' +
                '<b>' + esc(o.vendor || 'Unknown vendor') + '</b>' +
                '<small>' + esc(o.po_number || o.app_order_id || '') + ' · ' +
                  esc(dia(o.created_at).txt) + cuantas(o) + '</small>' +
              '</span>' +
              (veDinero() ? '<span class="m-iord-r">' + dinero(o.subtotal) + '</span>' : '') +
            '</button>').join('')
        : '<div class="m-ivacio">' + (antes ? 'No orders from earlier cycles in the last weeks.' : 'No orders in the last weeks.') + '</div>';
      return '<div class="m-iatar">' +
        (antes
          ? '<div class="m-iask">Which earlier order did it come with?</div>' +
            '<div class="m-iatar-s">It was already on the shelf when you counted: linked to its order, it stops counting as a new delivery.</div>'
          : '<div class="m-iask">Which order is this invoice for?</div>' +
            '<div class="m-iatar-s m-enl-junta">It joins the invoices the order already has. Nothing comes off it.</div>') +
        lista +
        '<button type="button" class="m-ino" id="miOrdX">Cancel</button>' +
      '</div>';
    }

    // Unlink la dejó sin orden a propósito (order-receipts.SIN_ORDEN):
    // cuenta suelta hasta que se enlace a mano a la suya.
    if (atada === SIN_ORDEN) {
      return '<div class="m-iatar">' +
        '<div class="m-iatar-t"><i class="ti ti-unlink" aria-hidden="true"></i> Not linked to any order</div>' +
        '<div class="m-iatar-s">You unlinked it. It counts on its own until you link it to its order.</div>' +
        '<button type="button" class="m-ialt" id="miOrdOn">' +
          '<i class="ti ti-link" aria-hidden="true"></i> Link to an order</button>' +
      '</div>';
    }

    if (atada) {
      const o = d.ordenes.find(x => String(x.id) === atada);
      return '<div class="m-iatar on">' +
        '<div class="m-iatar-t"><i class="ti ti-link" aria-hidden="true"></i> ' +
          'Counts toward ' + esc(o ? (o.po_number || o.app_order_id || o.vendor) : 'an order') +
          (o ? ' · ' + esc(o.vendor || '') : '') + '</div>' +
        '<button type="button" class="m-ialt" id="miOrdOff">Unlink</button>' +
      '</div>';
    }

    // "It arrived before the count" (Axel, 2026-11-26): la mercancía
    // llegó con una orden de un ciclo ANTERIOR, se contó, y su factura
    // entró después. Se enlaza a esa orden (la misma tabla que "Link to
    // an order", sólo con las órdenes de antes del ciclo). Antes creaba un
    // transfer "antes del conteo" desde otra locación, y Axel: "eso es
    // incorrecto". Sin órdenes de antes del ciclo, no se ofrece.
    const hayAntes = ordenesPara('antes', d.ordenes, dia(desdeCiclo()).t).length > 0;
    return '<div class="m-iatar">' +
      '<button type="button" class="m-ialt" id="miOrdOn">' +
        '<i class="ti ti-link" aria-hidden="true"></i> Link to an order</button>' +
      '<div class="m-iatar-s">For when the invoice comes from a different ' +
        'vendor than the order — a store run, say.</div>' +
      // Unlink sin enlace: el reparto le da la factura por producto a la
      // orden más nueva que lo pidió, y así se le quita (Axel,
      // 2026-12-16: "una opción para unlink").
      '<button type="button" class="m-ialt" id="miOrdNone">' +
        '<i class="ti ti-unlink" aria-hidden="true"></i> Unlink from orders</button>' +
      '<div class="m-iatar-s">For an invoice the app gave to the wrong order. It counts on its own until you link it.</div>' +
      (hayAntes ? '<button type="button" class="m-ialt" id="miAntes">' +
        '<i class="ti ti-history" aria-hidden="true"></i> It arrived before the count</button>' +
        '<div class="m-iatar-s">It came with an order from an earlier cycle and was already on the shelf when you counted. ' +
        'Link it to that order.</div>' : '') +
    '</div>';
  }

  // Qué órdenes ofrece cada lista: "Link to an order", todas las leídas
  // (este ciclo y unas semanas antes); "It arrived before the count", sólo
  // las de ANTES del ciclo, la más nueva primero. Una sola regla, la usan
  // el teléfono y el escritorio.
  function ordenesPara(modo, ordenes, desdeMs) {
    const l = (ordenes || []).slice();
    if (modo !== 'antes') return l;
    return l.filter(o => new Date(o.created_at).getTime() < desdeMs)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }

  function pintarDetalle(host, f) {
    const M = window.BarStockMobile;
    const titulo = f.vendor || 'Unknown vendor';
    const sub = (f.numero ? 'invoice ' + f.numero + ' \u00b7 ' : '') +
                dia(f.fecha).txt +
                (f.status ? ' \u00b7 ' + String(f.status).toLowerCase() : '');
    // Los tres totales existen para una sola cosa: cuadrar contra el
    // papel que tienes en la mano. Por eso, con el proveedor en la
    // banda, son lo primero y se quedan pegados bajo el header mientras
    // bajas por las líneas (Axel, 2026-11-12, eligió esa de dos). La
    // línea de la factura iba debajo; desde el 2026-11-21 va a la banda.
    const totales = (fijo) =>
      '<div class="m-itot' + (fijo ? ' m-det-fijo' : '') + '">' +
        (veDinero() ? '<div><b>' + dinero(f.total) + '</b><span>total</span></div>' : '') +
        '<div><b>' + f.lineas.length + '</b><span>' +
          (f.lineas.length === 1 ? 'line' : 'lines') + '</span></div>' +
        '<div><b>' + n1(f.unidades) + '</b><span>units</span></div>' +
      '</div>';
    // La línea chica de debajo se fue a la banda, bajo el nombre (Axel,
    // 2026-11-21, opción B): "#1296630 · Thu Nov 19 · Closed".
    const linea = [f.numero ? '#' + f.numero : '', dia(f.fecha).txt.replace(',', ''),
      f.status ? String(f.status).charAt(0).toUpperCase() + String(f.status).slice(1).toLowerCase() : '']
      .filter(Boolean).join(' \u00b7 ');
    const enBanda = !_esc && !!(M && M.enBanda && M.enBanda(titulo, linea));
    // En el escritorio, su cabecera (logo, nombre, la línea de la banda y
    // si le faltan botellas), las tres cifras pegadas arriba y los
    // títulos de las columnas. Una factura de un ciclo anterior lleva la
    // vuelta a esa lista: un renglón propio con texto, porque en el
    // escritorio no hay banda donde poner el atrás del teléfono (y con la
    // flecha, no el chevron: el chevron con texto es el patrón viejo que
    // test-logo no deja volver al teléfono).
    const cabEsc = () =>
      (_verFuera ? '<button type="button" class="m-atras m-dkv-atras"><i class="ti ti-arrow-left" aria-hidden="true"></i> Earlier cycles</button>' : '') +
      '<div class="m-hdk-cab">' + logo(f.vendor) +
        '<div class="m-hdk-t"><b>' + esc(titulo) + '</b><span>' + esc(linea) +
          (f.sueltas ? ' <i class="m-iflag">' + f.sueltas + ' unlinked</i>' : '') + '</span></div></div>' +
      totales(true) + bloqueOrden(f) +
      '<div class="m-iln-cols"><span>Qty</span><span>On the invoice → your bottle</span><span>' + (veDinero() ? 'Total · each' : 'Each') + '</span><span></span></div>';
    let html =
      (_esc ? cabEsc()
        : (enBanda
          ? totales(true)
          : cab({ volverA: 'Invoices', titulo, sub }) + totales(false)) +
          bloqueOrden(f));

    // Una línea en cajas suma botellas en el LIVE (order-receipts.
    // botellasPorUnidad: "case/12" en el nombre, o el precio de 6, 12 o
    // 24 botellas del producto). La línea lo enseña con la MISMA regla
    // (Axel, 2026-12-05, lámina "three visible errors", 2A): "45 cs ·
    // 540 btl". Sin la regla cargada, como antes.
    const OR = window.BarStockOrderReceipts;
    const precioDe = new Map(((window.state && window.state.master) || [])
      .filter(r => r && r.item).map(r => [r.item, Number(r.value) || 0]));
    const cant = (l) => {
      const n = OR && OR.botellasPorUnidad
        ? OR.botellasPorUnidad(l.nombre, l.unit, l.item ? precioDe.get(l.item) : 0) : 1;
      return n > 1
        ? n1(l.qty) + ' cs<small>' + n1(l.qty * n) + ' btl</small>'
        : n1(l.qty) + '&times;';
    };

    f.lineas.forEach((l, k) => {
      const cuerpo =
        '<span class="q">' + cant(l) + '</span>' +
        '<span class="co">' +
          '<span class="n">' + esc(l.nombre) + '</span>' +
          (l.item ? '<span class="who">&rarr; ' + esc(l.item) + (l.soloAqui ? ' · only on this invoice' : '') + '</span>' : '') +
        '</span>' +
        '<span class="v">' + (veDinero() ? dinero(l.total) +
          '<small>' + dinero(l.unit) + ' ea</small>' : dinero(l.unit) + ' ea') + '</span>';

      // ── Una línea enlazada también se puede corregir ──────────────
      //
      // Antes el enlace era de ida y sin vuelta: si una línea apuntaba
      // a la botella equivocada, desde aquí no había nada que hacer y
      // había que irse a la pantalla de emparejar a buscarla entre
      // doscientas sesenta.
      //
      // `Change` abre el mismo picker que una línea sin dueño, más la
      // salida de soltarla del todo.
      if (!l.suelto && !l.editando) {
        html +=
          '<div class="m-iln m-icard">' + cuerpo +
            '<button type="button" class="m-ichg" data-chg="' + k + '" ' +
              'aria-label="Change the bottle">' +
              '<i class="ti ti-pencil" aria-hidden="true"></i></button>' +
          '</div>';
        return;
      }

      if (l.editando) {
        html +=
          '<div class="m-isin" data-sin="' + k + '">' +
            '<div class="m-iln" style="padding-top:0">' + cuerpo + '</div>' +
            '<div class="m-iask">Pick the right bottle</div>' +
            '<button type="button" class="m-ibus" data-bus="' + k + '">' +
              '<i class="ti ti-search" aria-hidden="true"></i> Search your bottles…</button>' +
            '<div class="m-irow2">' +
              (l.item
                ? '<button type="button" class="m-ialt" data-unlink="' + k + '">Unlink</button>'
                : '') +
              '<button type="button" class="m-ino" data-cancel="' + k + '">Cancel</button>' +
            '</div>' +
            '<div class="m-iav" data-av="' + k + '"></div>' +
          '</div>';
        return;
      }

      // La línea sin botella se queda EN SU SITIO, dentro de la
      // factura. Sacarla a otra pantalla es perder el contexto que la
      // explica: de quién vino, en qué factura y por cuánto.
      html +=
        '<div class="m-isin" data-sin="' + k + '">' +
          '<div class="m-iln" style="padding-top:0">' + cuerpo + '</div>' +
          '<div class="m-iask">No bottle claims this</div>' +
          (l.sugerida
            ? '<button type="button" class="m-isug" data-pick="' + k + '">' +
                '<span class="tick">&#10003;</span>' +
                '<span class="t">' + esc(l.sugerida.item) +
                  '<small>' + esc(ficha(l.sugerida)) + '</small></span>' +
              '</button>' +
              '<div class="m-irow2">' +
                '<button type="button" class="m-ialt" data-otra="' + k + '">Another bottle</button>' +
                '<button type="button" class="m-ino" data-no="' + k + '">Not mine</button>' +
              '</div>'
            : '<button type="button" class="m-ibus" data-bus="' + k + '">' +
                '<i class="ti ti-search" aria-hidden="true"></i> Search your bottles…</button>' +
              '<div class="m-irow2">' +
                '<button type="button" class="m-ino" data-no="' + k + '">Not mine</button>' +
              '</div>') +
          '<div class="m-iav" data-av="' + k + '"></div>' +
        '</div>';
    });

    const ocultas = f.ocultas
      ? '<b>' + f.ocultas + (f.ocultas === 1 ? ' line is' : ' lines are') +
        '</b> not beverages and are hidden — MarginEdge sends the whole restaurant, ' +
        'food and all. The totals above are the beverage part of this invoice. '
      : '';

    // ── Descartar ───────────────────────────────────────────────────
    //
    // Al final y separado del resto: borrar historial no puede estar a
    // la misma distancia del pulgar que enlazar una botella.
    html +=
      '<div class="m-idanger">' +
        '<div class="m-idlab">Not a bar purchase?</div>' +
        '<div class="m-idrow">' +
          '<button type="button" class="m-idbtn" id="mInvHideV">Hide ' +
            esc(f.vendor || 'this vendor') + '</button>' +
          '<button type="button" class="m-idbtn soft" id="mInvHideI">Hide this invoice</button>' +
        '</div>' +
        '<div class="m-idnote">MarginEdge marks juice, soda and cream as beverages, so a ' +
          'food distributor slips through the category filter. Hiding a vendor is how you ' +
          'tell the app which ones are yours.</div>' +
      '</div>';

    // La regla de verdad, la de botellasPorUnidad, en una frase. Decía
    // "purchase units, not bottles" y "comes from the confirmed
    // packaging": nada en la app confirma un empaque, y las cajas ya
    // cuentan como botellas desde el 2026-11-22 (Axel, 2026-12-05,
    // lámina "three visible errors", 2A). En los dos: es la misma pantalla.
    html += '<div class="m-ipie">' + ocultas +
      'A line that says "case/12", or costs what a case does, counts as ' +
      'bottles in Live. Anything else counts as written.</div>';

    host.innerHTML = html;
    enganchar(host, f);
  }

  function avisar(k, texto, malo) {
    const el = document.querySelector('[data-av="' + k + '"]');
    if (!el) return;
    el.className = 'm-iav' + (malo ? ' mal' : '');
    el.textContent = texto || '';
  }

  // Bloqueo POR LÍNEA, nunca global: un candado global se traga los
  // clics en silencio y se pierden enlaces sin que nada lo diga.
  async function conBloqueo(k, fn) {
    if (_busy.has(k)) return;
    _busy.add(k);
    try { await fn(); }
    catch (e) { avisar(k, String(e && e.message || e), true); }
    finally { _busy.delete(k); }
  }

  function U() { return window.BarStockMarginEdgeUnclaimed || null; }

  function enganchar(host, f) {
    volverCon(host, () => { _abierta = null; pintar(host); cambioDeNivel(); });
    // En cada pintado: elegir una orden o cambiar una botella repinta
    // aquí sin pasar por el marco de Orders, y el bloque es otro.
    const fijo = host.querySelector(':scope > .m-det-fijo');
    if (fijo && !_esc && window.BarStockBandDock && window.BarStockBandDock.fijar) window.BarStockBandDock.fijar(fijo);

    const tras = (k, item) => {
      // Se refleja en memoria y se repinta: volver a leer la base
      // entera por un enlace es lento y además perdería el sitio.
      f.lineas[k].item = item;
      f.lineas[k].suelto = false;
      f.sueltas = f.lineas.filter(x => x.suelto).length;
      pintarDetalle(host, f);
    };

    host.querySelectorAll('[data-pick]').forEach(b => {
      b.onclick = () => {
        const k = Number(b.dataset.pick);
        const l = f.lineas[k];
        if (!l || !l.sugerida) return;
        conBloqueo(k, async () => {
          b.disabled = true;
          avisar(k, 'Linking…');
          const u = U();
          if (!u || !u.asignar) throw new Error('Linking is not available right now.');
          await u.asignar(l.pid, l.sugerida, l.nombre);
          tras(k, l.sugerida.item);
        });
      };
    });

    host.querySelectorAll('[data-no]').forEach(b => {
      b.onclick = () => {
        const k = Number(b.dataset.no);
        const l = f.lineas[k];
        if (!l) return;
        conBloqueo(k, async () => {
          b.disabled = true;
          avisar(k, 'Dismissing…');
          const u = U();
          if (!u || !u.noEsMio) throw new Error('Not available right now.');
          await u.noEsMio(l.pid, l.nombre);
          l.suelto = false;
          f.sueltas = f.lineas.filter(x => x.suelto).length;
          pintarDetalle(host, f);
        });
      };
    });

    // La sugerencia estaba mal: se cambia por el buscador.
    host.querySelectorAll('[data-otra]').forEach(b => {
      b.onclick = () => {
        const k = Number(b.dataset.otra);
        if (!f.lineas[k]) return;
        f.lineas[k].sugerida = null;
        pintarDetalle(host, f);
        abrirBuscador(host, f, k);
      };
    });

    // Corregir una línea ya enlazada: abre el picker en su sitio.
    // ── Los botones del enlace con la orden ───────────────────────
    const ant = host.querySelector('#miAntes');
    if (ant) ant.onclick = () => { _eligiendoOrden = 'antes'; pintar(host); };
    const on = host.querySelector('#miOrdOn');
    if (on) on.onclick = () => { _eligiendoOrden = true; pintar(host); };
    const x = host.querySelector('#miOrdX');
    if (x) x.onclick = () => { _eligiendoOrden = false; pintar(host); };

    host.querySelectorAll('[data-ord]').forEach(b => {
      b.onclick = async () => {
        b.disabled = true;
        try {
          await guardarEnlaceOrden(_abierta, b.dataset.ord);
          _eligiendoOrden = false;
          // El historial de órdenes lee esta tabla al pintar, así que
          // en cuanto vuelva se recalcula solo. Aquí sólo se repinta
          // lo de delante.
          pintar(host);
          const T = window.BarStockToast;
          if (T && T.show) T.show('Linked. The order will count it.');
        } catch (e) {
          b.disabled = false;
          const D = window.BarStockDialog;
          // ── El error dice lo que paso, no lo que uno supone ────────
          //
          // Esto decia "falta la tabla, corre la migracion 022" ante
          // CUALQUIER error que mencionara la tabla, y PostgREST la
          // menciona en todos: en un 409 por el unique, en una columna
          // que no cuadra, en un permiso. La migracion estaba corrida y
          // el mensaje mandaba a correrla otra vez.
          //
          // Ahora solo se dice eso cuando de verdad falta la relacion:
          // un 404, o el 42P01 de Postgres. Lo demas se enseña tal
          // cual, feo pero cierto.
          const txt = String((e && e.message) || e);
          const falta = e && e.status === 404 || /42P01|does not exist/i.test(txt);
          if (D && D.avisar) {
            D.avisar({
              titulo: 'Could not link',
              cuerpo: falta ? 'The table is missing. Run migration 022.' : txt
            });
          }
        }
      };
    });

    // Unlink se QUEDA (Axel, 2026-12-16): borrar la fila devolvía la
    // factura al reparto por producto y al automático, que la volvían a
    // pegar a la misma orden. Se guarda como "sin orden" (SIN_ORDEN).
    const off = host.querySelector('#miOrdOff') || host.querySelector('#miOrdNone');
    if (off) off.onclick = async () => {
      off.disabled = true;
      try { await guardarEnlaceOrden(_abierta, SIN_ORDEN); pintar(host); }
      catch (e) {
        // Antes esto se tragaba el error: el boton volvia a estar
        // disponible, el enlace seguia ahi, y la pantalla no decia
        // nada. Quitar un enlace equivocado y que no pase nada, sin
        // aviso, es como no tener el boton.
        off.disabled = false;
        const D = window.BarStockDialog;
        if (D && D.avisar) {
          D.avisar({ titulo: 'Could not unlink',
                     cuerpo: String((e && e.message) || e) });
        }
      }
    };

    host.querySelectorAll('[data-chg]').forEach(b => {
      b.onclick = () => {
        const k = Number(b.dataset.chg);
        if (!f.lineas[k]) return;
        f.lineas[k].editando = true;
        pintarDetalle(host, f);
        abrirBuscador(host, f, k);
      };
    });

    host.querySelectorAll('[data-cancel]').forEach(b => {
      b.onclick = () => {
        const k = Number(b.dataset.cancel);
        if (!f.lineas[k]) return;
        f.lineas[k].editando = false;
        pintarDetalle(host, f);
      };
    });

    // Soltarla del todo. Hace falta para deshacer: un enlace
    // equivocado tiene que poder quitarse sin obligarte a elegir una
    // botella cualquiera para salir del paso.
    host.querySelectorAll('[data-unlink]').forEach(b => {
      b.onclick = () => {
        const k = Number(b.dataset.unlink);
        const l = f.lineas[k];
        if (!l) return;
        conBloqueo(k, async () => {
          b.disabled = true;
          avisar(k, 'Unlinking…');
          // Una línea con su propia botella (Fix, en Sent) suelta sólo ésa:
          // vuelve a contar como diga el producto, y el producto no cambia.
          const LL = window.BarStockInvoiceLineLinks;
          if (l.soloAqui && LL) {
            const { url, key } = cfg();
            await LL.borrar({ url, key, locId: await locationId(), orderId: f.id, productId: l.pid });
            l.soloAqui = false;
            l.item = (_ctx && _ctx.dueno && _ctx.dueno.get(l.pid)) || '';
            l.suelto = !l.item;
            l.editando = false;
            f.sueltas = f.lineas.filter(x => x.suelto).length;
            pintarDetalle(host, f);
            return;
          }
          const u = U();
          if (!u || !u.desenlazar) throw new Error('Not available right now.');
          await u.desenlazar(l.pid);
          l.item = '';
          l.suelto = true;
          l.editando = false;
          l.sugerida = null;
          f.sueltas = f.lineas.filter(x => x.suelto).length;
          sugerir([f]);
          pintarDetalle(host, f);
        });
      };
    });

    host.querySelectorAll('[data-bus]').forEach(b => {
      b.onclick = () => abrirBuscador(host, f, Number(b.dataset.bus));
    });

    // ── Ocultar ─────────────────────────────────────────────────────
    //
    // Se pregunta con las consecuencias EXACTAS, incluidas cuántas
    // facturas se van a borrar. "¿Ocultar proveedor?" no deja decidir
    // nada; "se borran las 14 que ya están guardadas" sí.
    const hv = host.querySelector('#mInvHideV');
    if (hv) hv.onclick = async () => {
      const nom = f.vendor || '';
      const cuantas = _facturas.filter(x => norm(x.vendor) === norm(nom)).length;
      const ok = await preguntar({
        titulo: 'Hide ' + nom + '?',
        cuerpo: 'From now on this vendor is treated as not yours:\n' +
                '· its invoices stop being saved when MarginEdge syncs\n' +
                '· nothing in your inventory, orders or prices changes\n' +
                '\nYou can bring it back from Settings › Connections.',
        aviso: 'The ' + cuantas + ' invoice' + (cuantas === 1 ? '' : 's') +
               ' already stored ' + (cuantas === 1 ? 'is' : 'are') + ' deleted.',
        ok: 'Hide it', cancelar: 'Cancel', peligro: true
      });
      if (!ok) return;
      hv.disabled = true;
      try {
        await ocultar('vendor', norm(nom), nom);
        await borrarDe({ vendor: nom });
        _abierta = null;
        await montar(host);
      } catch (e) {
        hv.disabled = false;
        fallo(e);
      }
    };

    const hi = host.querySelector('#mInvHideI');
    if (hi) hi.onclick = async () => {
      const ok = await preguntar({
        titulo: 'Hide this invoice?',
        cuerpo: 'Other invoices from ' + (f.vendor || 'this vendor') +
                ' keep coming in.',
        aviso: 'It stops being saved and the lines already stored are deleted.',
        ok: 'Hide it', cancelar: 'Cancel', peligro: true
      });
      if (!ok) return;
      hi.disabled = true;
      try {
        await ocultar('invoice', f.id, (f.vendor || '') + ' · ' + (f.numero || f.id));
        await borrarDe({ orderId: f.id });
        _abierta = null;
        await montar(host);
      } catch (e) {
        hi.disabled = false;
        fallo(e);
      }
    };
  }

  // ── Escribir el descarte ─────────────────────────────────────────

  // El diálogo de la app en vez de los del navegador. El respaldo es
  // por si esto corriera sin `dialog.js`: ocultar un proveedor borra
  // facturas, así que seguir adelante sin preguntar no es una opción.
  function preguntar(o) {
    const D = window.BarStockDialog;
    if (D && D.confirmar) return D.confirmar(o);
    return Promise.resolve(window.confirm(o.titulo));
  }

  // Un fallo al ocultar deja el botón vivo para reintentar, así que lo
  // único que hace falta es contarlo.
  function fallo(e) {
    const texto = String((e && e.message) || e);
    const D = window.BarStockDialog;
    if (D && D.avisar) D.avisar({ titulo: 'It could not be hidden.', cuerpo: texto, peligro: true });
    else window.alert(texto);
  }

  async function ocultar(kind, clave, label) {
    const { url, key } = cfg();
    const locId = await locationId();
    if (!url || !key || !locId) throw new Error('No location.');

    const r = await fetch(
      `${url}/rest/v1/marginedge_hidden?on_conflict=location_id,kind,clave`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: key, Authorization: `Bearer ${key}`,
          Prefer: 'resolution=merge-duplicates,return=representation'
        },
        body: JSON.stringify({
          location_id: locId, kind, clave: String(clave), label: String(label || '')
        })
      });
    if (!r.ok) {
      const t = await r.text();
      // El caso que de verdad va a pasar: falta la tabla.
      if (/marginedge_hidden/.test(t) || /does not exist|PGRST205/.test(t)) {
        throw new Error('Run docs/sql/marginedge-hidden.sql in Supabase first.');
      }
      throw new Error(t);
    }
    return true;
  }

  // Borrar lo ya guardado. Ocultar sin borrar dejaría la tabla
  // creciendo con comida y la pantalla mintiendo sobre el tamaño del
  // historial.
  async function borrarDe(q) {
    const { url, key } = cfg();
    const locId = await locationId();
    if (!url || !key || !locId) throw new Error('No location.');

    const filtro = q.orderId
      ? `&order_id=eq.${encodeURIComponent(String(q.orderId))}`
      : `&vendor_name=eq.${encodeURIComponent(String(q.vendor || ''))}`;

    const r = await fetch(
      `${url}/rest/v1/marginedge_invoice_lines?location_id=eq.${locId}${filtro}`, {
        method: 'DELETE',
        headers: { apikey: key, Authorization: `Bearer ${key}` }
      });
    if (!r.ok) throw new Error(await r.text());
    return true;
  }

  // ── Elegir la botella de una línea ───────────────────────────────
  //
  // Era un campo DENTRO de la factura, y en el iPhone escribir en él
  // desplazaba la página entera: se iba la banda y la lista quedaba
  // flotando (Axel, 2026-11-18). Ahora abre el buscador de toda la app
  // a pantalla completa (bottle-search.js, lámina A), con lo que antes
  // estaba aquí: cada botella con su categoría, proveedor y lo que hay,
  // y la salida de la línea al final ("Not mine" o "Unlink").
  function abrirBuscador(host, f, k) {
    const l = f.lineas[k];
    const B = window.BarStockBottleSearch;
    if (!l || ((!B || !B.abrir) && !(_esc && _esc.buscar))) return;
    const filas = master().filter(r => r && r.item);
    const deNombre = new Map(filas.map(r => [r.item, r]));
    const pie = l.suelto && !l.editando
      ? [{ id: 'no', texto: 'Not mine', sub: 'This line is not a bar bottle' }]
      : (l.item ? [{ id: 'unlink', texto: 'Unlink', sub: 'Leave this line without a bottle' }] : []);
    // En el escritorio, su propia ventana (desk-invoices.buscar): el
    // buscador del teléfono es a pantalla completa con su teclado.
    const abrirB = (_esc && _esc.buscar) ? _esc.buscar : B.abrir;
    abrirB({
      pantalla: true,
      titulo: l.nombre || '',
      sub: 'For: ' + n1(l.qty) + '× ' + (l.nombre || ''),
      productos: filas.map(r => r.item).sort((a, b) => a.localeCompare(b)),
      pista: l.nombre || '',
      actual: l.item || '',
      pie,
      alElegir: (p) => {
        if (!_esc || !_esc.buscar) B.cerrar();
        const r = deNombre.get(p);
        if (r) enlazar(host, f, k, r);
      },
      alPie: (id) => {
        if (!_esc || !_esc.buscar) B.cerrar();
        const b = host.querySelector('[data-' + (id === 'no' ? 'no' : 'unlink') + '="' + k + '"]');
        if (b) b.click();
      }
    });
  }

  function enlazar(host, f, k, r) {
    const l = f.lineas[k];
    if (!r || !l) return;
    conBloqueo(k, async () => {
      avisar(k, 'Linking…');
      const u = U();
      if (!u || !u.asignar) throw new Error('Linking is not available right now.');
      await u.asignar(l.pid, r, l.nombre);
      // Si esta línea tenía su propia botella (Fix, en Sent), la elección
      // de ahora manda: se quita la suya para que cuente la del producto.
      const LL = window.BarStockInvoiceLineLinks;
      if (l.soloAqui && LL) {
        const { url, key } = cfg();
        await LL.borrar({ url, key, locId: await locationId(), orderId: f.id, productId: l.pid });
        l.soloAqui = false;
      }
      l.item = r.item;
      l.suelto = false;
      l.editando = false;
      f.sueltas = f.lineas.filter(x => x.suelto).length;
      pintarDetalle(host, f);
    });
  }

  // Un fallo aquí dejaba la pantalla en blanco, que es indistinguible
  // de "no hay nada". Se enseña, con la forma de volver.
  function pintar(host) {
    if (_esc) return pintarEsc();
    if (!host || !_facturas) return;
    try {
      // El DETALLE manda sobre la lista, venga de donde venga.
      //
      // Antes `_verFuera` cortaba antes de llegar aqui, asi que una
      // factura de un ciclo anterior no podia abrirse: pulsarla
      // repintaba la misma lista. Se busca en las dos, y al volver
      // `_verFuera` sigue puesto, asi que se regresa a la lista de
      // ciclos anteriores y no a la del ciclo.
      const f = _abierta &&
        (_facturas.find(x => x.id === _abierta) ||
         _viejasFac.find(x => x.id === _abierta));
      if (f) { pintarDetalle(host, f); return; }
      if (_abierta) _abierta = null;

      if (_verFuera) {
        const p = pintarFuera(host);
        if (p && p.catch) p.catch(e => falloAlPintar(host, e));
        return;
      }
      pintarLista(host);
    } catch (e) {
      falloAlPintar(host, e);
    }
  }

  // ── En el escritorio: la lista y lo abierto a la vez ─────────────────
  // Lo abierto puede ser una factura o una de las listas de "Not shown
  // here" (pintarFuera); sin nada abierto, la primera factura que se ve.
  function pasaEsc(f) {
    if (_escSueltas && !f.sueltas) return false;
    if (_escProv && f.vendor !== _escProv) return false;
    const q = _escBusca.trim().toUpperCase();
    if (!q) return true;
    return String(f.vendor || '').toUpperCase().includes(q) || String(f.numero || '').toUpperCase().includes(q) ||
      f.lineas.some(l => String(l.nombre || '').toUpperCase().includes(q) || String(l.item || '').toUpperCase().includes(q));
  }
  function pintarEsc() {
    if (!_esc || !_facturas) return;
    const det = _esc.detalle;
    try {
      pintarLista(_esc.lista);
      let f = _abierta && (_facturas.find(x => x.id === _abierta) || _viejasFac.find(x => x.id === _abierta));
      if (!f && !_verFuera) {
        f = _facturas.find(pasaEsc) || null;
        _abierta = f ? f.id : null;
        if (f) pintarLista(_esc.lista);
      }
      if (f) pintarDetalle(det, f);
      else if (_verFuera) {
        const p = pintarFuera(det);
        if (p && p.catch) p.catch(e => falloAlPintar(det, e));
      } else det.innerHTML = '<div class="m-ivacio">' + (_facturas.length ? 'No invoice matches.' : '<b>No invoices yet this cycle.</b><br>They show up on their own as MarginEdge closes them.') + '</div>';
    } catch (e) { falloAlPintar(det, e); }
    if (_esc.alCambiar) _esc.alCambiar({ abierta: _abierta });
  }

  function falloAlPintar(host, e) {
    console.error('[facturas]', e);
    host.innerHTML =
      cab({ volverA: 'Invoices', titulo: 'Something broke' }) +
      '<div class="m-ivacio mal">' + esc(String((e && (e.stack || e.message)) || e)) + '</div>';
    volverCon(host, () => { _verFuera = ''; _abierta = null; pintar(host); cambioDeNivel(); });
  }

  // Ver el comentario gemelo en mobile-history.js: `aviso` es lo que
  // hace que el marco de Orders sepa que esta sección entró o salió
  // de un detalle.
  let _aviso = null;
  const cambioDeNivel = () => { if (_aviso) _aviso(); };

  async function montar(host, aviso) {
    if (typeof aviso === 'function') _aviso = aviso;
    _verFuera = '';
    _viejas = null;
    _eligiendoOrden = false;
    _enlaceOrden = null;
    _reparto = null;
    _verAjenas = false;
    // Sin título propio: lo pone el contenedor.
    host.innerHTML = '<div class="m-isub">Reading…</div>';
    try {
      await cargar();
      // Los enlaces a mano, antes de pintar: el detalle de una factura
      // tiene que saber de salida si ya está atada a una orden.
      await cargarEnlaceOrden();
      pintar(host);
      leerReparto(host);
    } catch (e) {
      host.innerHTML = '<div class="m-ivacio mal">' + esc(String(e.message || e)) + '</div>';
    }
  }

  // ── El resumen que usa la tarjeta del Home ─────────────────────────
  //
  // La tarjeta leía las líneas por su cuenta y SIN el filtro de
  // bebida: decía 24 facturas y 15.424 dólares, que es el restaurante
  // entero —lechuga, marisco y limpieza de ventanas— mientras esta
  // pantalla enseñaba cuatro facturas de licor. Dos lectores de los
  // mismos datos con reglas distintas, que es el fallo que más veces
  // ha mordido este proyecto.
  //
  // Ahora sale de aquí: una sola lectura, una sola respuesta.
  async function resumen() {
    const fs_ = await cargar();

    // ── ¿Está conectada esta locación? ──────────────────────────────
    //
    // Sin catálogo copiado no hay conexión: lo que falta no son
    // facturas, es dar de alta la locación. La tarjeta del Home
    // necesita distinguirlo o dice "nothing new yet" sobre algo que
    // nadie ha conectado nunca — mentira por omisión.
    const { url, key } = cfg();
    const locId = await locationId();
    const prods = await contar(url, key,
      `marginedge_products?location_id=eq.${locId}&select=product_id`);
    let unidades = 0, dinero = 0, sueltas = 0, ultima = '';
    // Cuántas facturas hubo cada día ('YYYY-MM-DD'): la semana del ciclo
    // del escritorio las pone en su día (mobile-home.diasDelCiclo).
    const porDia = {};
    for (const f of fs_) {
      unidades += f.unidades;
      dinero += f.total;
      sueltas += f.sueltas;
      if (f.fecha && f.fecha > ultima) ultima = f.fecha;
      const k = String(f.fecha || '').slice(0, 10);
      if (k) porDia[k] = (porDia[k] || 0) + 1;
    }
    // Y cada factura, en corto: la tarjeta MarginEdge del Home (2026-12-01)
    // las lista y suma por día y por proveedor con LO MISMO que da el total.
    const facturas = fs_.map(f => ({ id: f.id, vendor: f.vendor, fecha: String(f.fecha || '').slice(0, 10), total: f.total, sueltas: f.sueltas }));
    return { n: fs_.length, unidades: Math.round(unidades), dinero, sueltas, ultima, porDia, facturas,
             conectado: prods > 0 };
  }

  // ── Ya no es una pantalla, es una SECCIÓN de Orders ──────────────
  //
  // Misma idea que el historial: el contenedor le pasa un `host`
  // propio y esta pantalla pinta sobre él como siempre.
  //
  // `enDetalle` cuenta las DOS formas de estar dentro: una factura
  // abierta, o una de las listas de "no mostrado aquí".
  // El escritorio (desk-invoices.js).
  async function abrirEscritorio(o) {
    _esc = o || {};
    _abierta = null;
    _esc.lista.innerHTML = '';
    return montar(_esc.detalle);
  }
  function cerrarEscritorio() { _esc = null; _abierta = null; _verFuera = ''; _escBusca = ''; _escSueltas = false; _escProv = ''; }
  function verEscritorio(c) {
    if (!c) return;
    if ('busca' in c) _escBusca = String(c.busca || '');
    if ('sueltas' in c) _escSueltas = !!c.sueltas;
    if ('prov' in c) _escProv = c.prov || '';
    // Con un filtro nuevo, lo abierto se elige otra vez si ya no se ve.
    const f = _abierta && (_facturas || []).find(x => x.id === _abierta);
    if (f && !pasaEsc(f)) _abierta = null;
    pintarEsc();
  }

  window.BarStockMobileInvoices = {
    ordenesPara, abrirEscritorio, cerrarEscritorio, verEscritorio,
    estadoEscritorio: () => ({
      busca: _escBusca, sueltas: _escSueltas, prov: _escProv, abierta: _abierta,
      conSueltas: (_facturas || []).filter(f => f.sueltas).length,
      total: (_facturas || []).length,
      proveedores: [...new Set((_facturas || []).map(f => f.vendor).filter(Boolean))].sort()
    }),
    montar, resumen, _cargar: cargar, _sugerir: sugerir,
    enDetalle: () => !!_abierta || !!_verFuera,
    cerrarDetalle(host) {
      if (_verFuera) { _verFuera = ''; pintar(host); cambioDeNivel(); return; }
      _abierta = null; pintar(host); cambioDeNivel();
    },
    reiniciar() { _abierta = null; _verFuera = ''; }
  };

  // Sin `register`: desde que vive dentro de Orders, no es una
  // pantalla del armazón. Quien la pinta es `mobile-orders.js`.
})();
