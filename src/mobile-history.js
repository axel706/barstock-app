(() => {
  if (window.BarStockMobileHistory) return;

  // ── Historial de órdenes ─────────────────────────────────────────────
  //
  // No es un registro, es la respuesta a "¿me llegó lo que pedí?".
  //
  // Cada orden se cruza con las facturas de MarginEdge que ya están
  // copiadas en `marginedge_invoice_lines`, y de ahí sale su estado. Si
  // no hay facturas todavía —o si un proveedor no está en MarginEdge—
  // las órdenes salen igual, con el estado "waiting". El historial
  // funciona desde el primer día y se vuelve más útil cuando llegan los
  // datos; no depende de ellos.
  //
  // ── Esta pantalla NO ESCRIBE NADA ───────────────────────────────────
  //
  // Ni órdenes, ni inventario, ni ciclos. Todo lo que muestra se calcula
  // al leer. Un histórico que se puede reescribir deja de ser histórico,
  // y los estados derivados de un dato guardado se desincronizan del
  // dato en cuanto uno de los dos cambia.

  let _orden = null;     // la orden abierta, si hay
  let _filtro = 'all';   // all | short | waiting
  // Meses abiertos. Arranca vacío y el más reciente se abre solo: con
  // ciento y pico órdenes, desplegarlo todo es una lista infinita.
  let _abiertos = null;
  let _busca = '';
  let _datos = null;     // { ciclos: [...], porOrden: Map }
  // En el escritorio (desk-sent.js, lámina "Sent · desktop", A con el
  // gasto en la columna, Axel 2026-11-26): la lista y la orden se pintan
  // a la vez, cada una en su sitio ({ lista, detalle, alCambiar, extras }).
  // La búsqueda y el filtro los pone el header de allí (sin la barra de
  // aquí) y, además, el proveedor (`_prov`).
  let _esc = null;
  let _prov = '';
  let _cuenta = { all: 0, short: 0, waiting: 0 };
  // "Add invoices" de una orden (Axel, 2026-12-18, lámina "Sent &
  // Invoices · links at a glance", pantalla 4): null, o lo que se va
  // marcando ({ sel: Set de facturas, q: la búsqueda }).
  let _anadir = null;
  // Fix de una línea del bloque ámbar (Axel, 2026-12-20, lámina "Fix an
  // invoice line from the order", A): { oid, k, item, todas, guardando,
  // error }. `k` es el índice en o.fuera.
  let _fix = null;

  // "El mismo nombre" (sin acentos, apóstrofes ni signos: "Bailey's" y
  // "Baileys" son el mismo producto) vive en order-receipts.js, con el
  // reparto que lo usa: una sola definición en toda la app.
  const mismoNombre = (a, b) => window.BarStockOrderReceipts.mismoNombre(a, b);

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c =>
    ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));

  function money(n) {
    const v = Math.round((Number(n) || 0) * 100) / 100;
    return '$' + v.toFixed(2).replace(/\.00$/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  // Sin el permiso "Money" (Axel, 2026-12-03, lámina A: "solo botellas en
  // la orden"), Sent va en botellas: sin el importe de cada orden ni el de
  // cada línea, y los totales en botellas. El precio de cada botella (lo
  // que cambió en la factura) se queda. Sin el candado cargado, sí ve
  // dinero. La usa también Sent del escritorio (desk-sent.js).
  function veDinero() {
    const g = window.BarStockGuest;
    return !g || !g.puede || g.puede('ver_dinero');
  }
  const btl = (n) => (Math.round((Number(n) || 0) * 10) / 10).toLocaleString('en-US') + ' btl';
  // Lo que llegó de una orden, en botellas (lo pedido es botellasDe).
  const recibidasDe = (o) => o.items.reduce((t, i) => t + (Number(i.recibido) || 0), 0);

  function cfg() {
    const c = window.BARSTOCK_CONFIG || {};
    return { url: c.SUPABASE_URL, key: c.SUPABASE_KEY };
  }

  async function locationId() {
    const P = window.BarStockParIntelligence;
    return P && P.fetchLocationId ? await P.fetchLocationId() : null;
  }

  function mesDe(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return { id: 'x', txt: 'Undated' };
    return {
      id: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'),
      txt: d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
    };
  }

  function dia(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }

  // ── Agrupar por ciclo ────────────────────────────────────────────────
  //
  // Por ciclo y no por mes: es como trabajas y como piensa el resto de
  // la app. El ciclo abierto se saca de BarStockCycle; los anteriores,
  // de las semanas que ya tienen snapshot. Sin esa lista, todo cae en
  // un único grupo y la pantalla sigue siendo legible.
  function cicloDe(iso, cortes) {
    const t = new Date(iso).getTime();
    for (let i = 0; i < cortes.length; i++) {
      if (t >= cortes[i].desde) return cortes[i];
    }
    return null;
  }

  async function cargar() {
    const { url, key } = cfg();
    const locId = await locationId();
    if (!url || !key || !locId) throw new Error('No location.');

    // Leer y repartir viven en order-receipts.js, que comparte con el
    // LIVE: los dos tienen que decir lo mismo sobre cuánto llegó.
    const RC = window.BarStockOrderReceipts;
    const { recortadas, lineas, facturas, enlaces, manuales } = await RC.leer({ url, key, locId });

    // factura -> orden a la que pertenece.
    const dueno = new Map(manuales.map(m => [String(m.order_id), String(m.vendor_order_id)]));
    // Quién puso cada enlace (025): "linked by you" o "by the app".
    const origen = new Map(manuales.filter(m => m.origen).map(m => [String(m.order_id), String(m.origen)]));

    // El arranque del ciclo abierto. Se lee aquí arriba y no más abajo
    // —donde se armaban los cortes— porque el enlace automático lo
    // necesita antes: es su frontera, lo que deja el pasado fuera.
    // Calcularlo dos veces sería tener dos respuestas posibles a
    // "cuándo empezó esta semana".
    // Con una semana saltada, el inicio de antes del salto (count-skip
    // .inicioReal): el mismo del LIVE, o Sent y On the shelf repartirían
    // las facturas de la semana de dos formas distintas.
    // Pero en PANTALLA el ciclo es el de pedidos (iniPedidos, el del
    // salto): "This cycle" son las órdenes de esta semana, no también las
    // de la semana saltada, que se van a su mes como un ciclo cerrado
    // (Axel, 2026-11-22: "se van a confundir con el ciclo anterior").
    const C = window.BarStockCycle, SK = window.BarStockCountSkip;
    const iniPedidos = C && C.startedAt && C.startedAt();
    let ini = iniPedidos;
    if (ini && SK && SK.inicioReal) { try { ini = await SK.inicioReal(); } catch (e) {} }

    // ── Y las que decide la app sola ────────────────────────────────
    //
    // El reparto de abajo va LÍNEA POR LÍNEA: el primero que pide un
    // recibo se lo queda, recorriendo las órdenes de la más nueva a la
    // más vieja. Por eso registrar una orden nueva le quita los
    // recibos a una anterior, y esa vuelve a decir "waiting" con la
    // factura delante.
    //
    // Esto decide, UNA sola vez, de qué orden es cada factura, y lo
    // escribe en la misma tabla del enlace a mano. A partir de ahí
    // deja de moverse: ni otra orden más nueva se lo lleva, ni se
    // recalcula al repintar.
    //
    // Tres cosas que NO hace, y las tres son deliberadas:
    //
    //   · No toca el reparto. Ni una línea de lo de abajo cambia: sólo
    //     le llegan más enlaces, que ya sabía respetar.
    //   · No mira el pasado. Sólo facturas y órdenes del ciclo
    //     abierto, porque los cerrados ya están bien y reasignarlos
    //     sería estropear lo que funciona.
    //   · No adivina. Si ninguna orden comparte suficientes productos,
    //     o si las dos mejores van empatadas, no escribe nada y esa
    //     factura se reparte como siempre.
    //
    // Si falla, no escribe y aquí no pasa nada: la pantalla sigue
    // igual que hoy.
    const A = window.BarStockInvoiceOrderAuto;
    if (A && A.escribir) {
      const nuevos = await A.escribir({
        url, key, locId,
        lineas: facturas, enlaces,
        ordenes: recortadas, lineasOrden: lineas,
        yaEnlazadas: new Set(dueno.keys()),
        desde: ini ? ini.toISOString() : ''
      });
      // Se meten en el mapa en vez de releer la tabla: acaban de
      // escribirse y ya se sabe qué dicen.
      for (const f of nuevos) dueno.set(String(f.order_id), String(f.vendor_order_id));
      for (const f of nuevos) origen.set(String(f.order_id), 'auto');
    }

    const recibos = RC.recibosDe(facturas, enlaces, dueno, (window.state && window.state.master) || []);

    // Cortes de ciclo, del más reciente al más viejo. `C` e `ini` se
    // leyeron arriba: el enlace automático los necesitaba antes.
    const cortes = [];
    if (iniPedidos) cortes.push({ id: 'abierto', titulo: 'This cycle', desde: iniPedidos.getTime() });

    // El reparto, línea por línea (order-receipts.js: por qué va de la
    // orden más nueva a la más vieja y por qué el suelo es el ciclo).
    const repartido = RC.repartir({ recortadas, lineas, recibos, inicioCiclo: ini ? ini.getTime() : 0 });
    // Las facturas de cada orden (las enlazadas y las que le dio el
    // reparto por producto), sobre el reparto que acaba de hacerse:
    // order-receipts.facturasPorOrden. Las etiquetas de cada fila, el
    // bloque "Invoices on this order" y las de Invoices salen de aquí.
    const FX = RC.facturasPorOrden ? RC.facturasPorOrden({ facturas, recibos, dueno, origen })
      : { porFactura: new Map(), porOrden: new Map() };

    // ── Lo de sus facturas que NO fue a la orden (Axel, 2026-12-19,
    //    lámina "Sent · does the invoice match the order", B) ──
    //
    // La etiqueta enseñaba el total de la factura entera y la tarjeta lo
    // que llegó de la orden: dos números sin explicar ($561.80 y $475.82
    // en CT-0252). La diferencia son las líneas de la factura que no se
    // quedó esta orden: sin botella enlazada, contadas como otro producto
    // (2 Casamigos Blanco que MarginEdge guarda como el Reposado) o que
    // se llevó otra orden. Se dicen una por una en la orden.
    const filasDe = new Map();
    for (const l of facturas || []) {
      const k = String(l.order_id || '');
      if (!filasDe.has(k)) filasDe.set(k, []);
      filasDe.get(k).push(l);
    }
    const reciboDe = new Map();
    for (const r of recibos) if (r.fila) reciboDe.set(r.fila, r);
    const fueraDe = (oid) => {
      const out = [];
      for (const f of FX.porOrden.get(oid) || []) {
        for (const l of filasDe.get(String(f.id)) || []) {
          const r = reciboDe.get(l);
          if (r && r.orden === oid) continue;
          out.push({
            // De qué factura es la línea, y si tiene botella: Invoices
            // dice en su tarjeta lo de cada factura que no fue a su orden.
            factura: String(f.id),
            conBotella: !!r,
            nombre: l.vendor_item_name || '',
            qty: Number(l.quantity) || 0,
            botellas: r ? r.qty : (Number(l.quantity) || 0),
            dinero: Math.round((Number(l.quantity) || 0) * (Number(l.unit_price) || 0) * 100) / 100,
            // Por qué no es de la orden: sin botella, otra orden, o la
            // botella enlazada no está en la orden.
            otraOrden: r && r.orden ? r.orden : '',
            comoItem: r && !r.orden ? r.item : '',
            // Para arreglarla desde aquí (Fix): qué línea es y con qué
            // botella cuenta hoy.
            pid: String(l.product_id || ''),
            item: r ? r.item : '',
            numero: l.invoice_number || '',
            vendor: l.vendor_name || '',
            soloAqui: !!l.item_linea && !l.item_empaque
          });
        }
      }
      return out;
    };

    const detalles = recortadas.map(o => {
      const items = repartido.get(String(o.id)) || [];
      const fuera = fueraDe(String(o.id));

      const conDato = items.some(i => i.recibido > 0);
      const cortos = items.filter(i => i.recibido < i.pedido).length;
      const sobras = items.filter(i => i.recibido > i.pedido).length;

      const estado = !conDato ? 'waiting'
                   : cortos ? 'short'
                   : sobras ? 'over'
                   : 'ok';

      const pedidoDinero   = items.reduce((s, i) => s + i.pedido * i.precio, 0);
      // Lo que costó de verdad. `i.dinero` ya viene de la factura
      // cuando la hay.
      const recibidoDinero = items.reduce((s, i) => s + i.dinero, 0);
      // ¿Alguna línea trae precio de factura? Si no, lo que se enseña
      // es una estimación con tus precios y hay que decirlo.
      const precioReal = items.some(i => i.conPrecio);

      return {
        // DOS ids, y no son intercambiables:
        //   `id`     es la fila de `vendor_orders`, y sirve para unir
        //            con sus líneas en esta misma pantalla.
        //   `appId`  es `app_order_id`, el que genera la app. Es el que
        //            usan `state.orderHistory`, `deleteOrderFromSupabase`
        //            y el escritorio entero.
        //
        // Usar el primero donde va el segundo hacía que "reabrir" no
        // encontrara nunca la orden y dijera que era demasiado vieja.
        id: String(o.id),
        appId: String(o.app_order_id || ''),
        vendor: o.vendor || '',
        po: o.po_number || '',
        fecha: o.created_at,
        // Cuándo llega (033). Null en los pedidos de antes, o si el
        // proveedor no tenía horario: entonces no se dice nada.
        llegada: o.arrives_at || null,
        // Colocado en el ciclo anterior y llega en éste: lleva la nota.
        delAnterior: !!(iniPedidos && o.arrives_at && new Date(o.created_at).getTime() < iniPedidos.getTime() &&
          new Date(o.arrives_at).getTime() >= iniPedidos.getTime()),
        items, estado, cortos, sobras,
        pedidoDinero, recibidoDinero, precioReal,
        factura: (items.find(i => i.factura) || {}).factura || '',
        facturas: FX.porOrden.get(String(o.id)) || [],
        fuera,
        fueraDinero: Math.round(fuera.reduce((t, x) => t + x.dinero, 0) * 100) / 100,
        // Cada pedido es del ciclo en el que LLEGA (Axel, 2026-11-11):
        // uno colocado el jueves para el jueves siguiente sale en el
        // ciclo de su llegada. Sin llegada, el de siempre: su fecha.
        ciclo: cicloDe(o.arrives_at || o.created_at, cortes)
      };
    });

    // Las líneas de cada producto de MarginEdge, en todas las facturas
    // leídas: Fix avisa de cuáles más cambiaría "Every invoice".
    const porProducto = new Map();
    for (const l of facturas || []) {
      const pid = String(l.product_id || '');
      if (!pid) continue;
      if (!porProducto.has(pid)) porProducto.set(pid, []);
      porProducto.get(pid).push({ factura: String(l.order_id || ''), numero: l.invoice_number || '',
        vendor: l.vendor_name || '', nombre: l.vendor_item_name || '', qty: Number(l.quantity) || 0,
        propia: !!l.item_linea && !l.item_empaque });
    }
    _datos = { ordenes: detalles, porFactura: FX.porFactura, porProducto, locId, cuando: Date.now() };
    return _datos;
  }

  // ── Pintar la lista ──────────────────────────────────────────────────

  const ETIQ = {
    ok:      ['all in',  'bien'],
    short:   ['short',   'corto'],
    over:    ['over',    'sobra'],
    waiting: ['waiting', 'espera'],
    coming:  ['coming',  'viene']
  };

  // ── La llegada en la tarjeta (Axel, 2026-11-11, opción A) ────────────
  //
  // Antes de su hora de llegada un pedido "viene": todavía no se espera
  // su factura, y decir "waiting" lo mezclaba con los que ya llegaron y
  // esperan. Su línea dice cuándo llega. Llegado y sin factura, vuelve a
  // "waiting" y la línea dice cuándo llegó. Con factura, nada: el
  // estado ya lo dice todo.
  const VD = () => window.BarStockVendorDelivery;
  const fechaLlegada = (iso) => VD() && VD().fecha ? VD().fecha(iso) : dia(iso);
  const viene = (o, ahora) => o.estado === 'waiting' && !!o.llegada &&
    new Date(o.llegada).getTime() > (ahora == null ? Date.now() : ahora);

  // La línea de la banda en el detalle: "CT-0221 · Tue Nov 18 · All in".
  // El estado con las mismas palabras que la etiqueta de la tarjeta.
  function lineaBanda(o) {
    const [txt] = viene(o) ? ETIQ.coming : (ETIQ[o.estado] || ETIQ.waiting);
    const n = o.estado === 'short' ? o.cortos : o.estado === 'over' ? o.sobras : 0;
    const estado = n ? n + ' ' + txt : txt.charAt(0).toUpperCase() + txt.slice(1);
    const d = o.fecha ? new Date(o.fecha) : null;
    const fecha = d && !isNaN(d.getTime())
      ? d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).replace(',', '')
      : '';
    return [o.po, fecha, estado].filter(Boolean).join(' · ');
  }

  function etiqueta(o) {
    const [txt, cls] = viene(o) ? ETIQ.coming : (ETIQ[o.estado] || ETIQ.waiting);
    const n = o.estado === 'short' ? o.cortos : o.estado === 'over' ? o.sobras : 0;
    return '<span class="m-hs m-hs-' + cls + '">' +
           (n ? n + ' ' : '') + esc(txt) + '</span>';
  }

  // El logo del proveedor, o sus iniciales (vendor-logo.js, el mismo
  // de Open e Invoices).
  const logo = (v) => (window.BarStockVendorLogo ? window.BarStockVendorLogo.html(v) : '');

  // Las botellas pedidas de una orden: lo que dice "products" en la
  // tarjeta y en la tira (Axel, 2026-11-26: "items" contaba códigos, y lo
  // que se mira es cuántas botellas). Una sola cuenta para las dos.
  const botellasDe = (o) => Math.round(o.items.reduce((t, i) => t + (Number(i.pedido) || 0), 0) * 10) / 10;
  const productos = (o) => { const n = botellasDe(o); return n + (n === 1 ? ' product' : ' products'); };

  // ── A qué facturas va cada orden, a la vista ───────────────────────
  //
  // Axel, 2026-12-18: "poder ver sin entrar al detallado si están
  // linkeadas y a qué invoice". Una etiqueta por factura bajo la línea de
  // la fecha (lámina, pantalla 1): verde si está enlazada (a mano o por
  // el automático), punteada si se la dio el reparto por producto sin
  // enlace, y "No invoice yet" si todavía no hay ninguna. Las mismas
  // etiquetas (.m-enl) las usa Invoices, del otro lado.
  const RCm = () => window.BarStockOrderReceipts || {};
  const corto = (v) => (RCm().proveedorCorto ? RCm().proveedorCorto(v) : String(v || ''));
  // Un número de 21 cifras (Fine Wine) no cabe en una etiqueta.
  const numCorto = (n) => { const t = String(n || ''); return t.length > 10 ? '\u2026' + t.slice(-6) : t; };
  function etiqueta_(clase, icono, texto) {
    return '<span class="m-enl m-enl-' + clase + '"><i class="ti ' + icono + '" aria-hidden="true"></i>' +
      esc(texto) + '</span>';
  }
  function textoFactura(f) {
    return corto(f.vendor) + (veDinero() ? ' \u00b7 ' + money(f.total) : ' #' + numCorto(f.numero));
  }
  function etiquetasOrden(o) {
    const fs_ = o.facturas || [];
    if (!fs_.length) {
      return o.estado === 'waiting'
        ? '<span class="m-enl-fila">' + etiqueta_('nada', 'ti-clock', 'No invoice yet') + '</span>'
        : '';
    }
    return '<span class="m-enl-fila">' + fs_.map(f => f.como === 'producto'
      ? etiqueta_('prod', 'ti-arrows-split-2', 'By product \u00b7 ' + textoFactura(f))
      : etiqueta_('si', 'ti-link', textoFactura(f))).join('') + '</span>';
  }

  // ── La tarjeta del teléfono (Axel, 2026-12-19, lámina B) ──────────
  //
  // "Me gusta B pero no me gusta que unas invoices/orders sean más grandes
  // que otras, el tamaño de las listas debe ser uniforme". Todas las
  // tarjetas tienen las mismas líneas, cada una en UN renglón (lo largo
  // se corta con "…"): a la izquierda proveedor y PO; a la derecha el
  // total de la factura (o lo pedido mientras no hay), "invoice" u
  // "ordered", y debajo la etiqueta de la factura ("con el total arriba,
  // la etiqueta dice su número"); abajo, una franja que lo dice en
  // palabras. Sólo el teléfono: el escritorio sigue con la de siempre
  // ("Haz solo el teléfono por ahora").
  function franja(o) {
    const din = veDinero();
    if (viene(o)) return ['viene', 'ti-truck-delivery', 'Arrives ' + fechaLlegada(o.llegada)];
    if (o.estado === 'waiting') {
      return o.llegada
        ? ['espera', 'ti-truck-delivery', 'Arrived ' + fechaLlegada(o.llegada)]
        : ['espera', 'ti-clock', 'Waiting for the invoice'];
    }
    const partes = [];
    if (o.cortos) partes.push(o.cortos + ' short');
    if (o.sobras) partes.push(o.sobras + ' over');
    if (o.fuera && o.fuera.length) {
      partes.push(din ? money(o.fueraDinero) + ' not on this order'
        : btl(o.fuera.reduce((t, x) => t + x.botellas, 0)) + ' not on this order');
    }
    if (partes.length) return ['corto', 'ti-alert-triangle', partes.join(' \u00b7 ')];
    return ['bien', 'ti-circle-check', 'Invoice matches \u00b7 all in'];
  }
  const FILA_NUEVA = true;
  function filaTel(o, i) {
    const din = veDinero();
    const fs_ = o.facturas || [];
    const conFactura = fs_.length > 0;
    const totalFact = fs_.reduce((t, f) => t + (Number(f.total) || 0), 0);
    const etq = !conFactura
      ? '<i class="m-enl m-enl-gris"><i class="ti ti-clock" aria-hidden="true"></i>No invoice yet</i>'
      : fs_.length === 1
        ? '<i class="m-enl m-enl-gris"><i class="ti ti-file-invoice" aria-hidden="true"></i>' +
            esc(corto(fs_[0].vendor) + (fs_[0].numero ? ' #' + numCorto(fs_[0].numero) : '')) + '</i>'
        : '<i class="m-enl m-enl-gris"><i class="ti ti-files" aria-hidden="true"></i>' + fs_.length + ' invoices</i>';
    const cifra = din
      ? money(conFactura ? totalFact : o.pedidoDinero)
      : (conFactura ? btl(recibidasDe(o)) : btl(botellasDe(o)));
    const [cls, icono, texto] = franja(o);
    return '<button type="button" class="m-hcard m-hcard-u" data-o="' + i + '">' +
      logo(o.vendor) +
      '<span class="m-hcard-l">' +
        '<span class="m-hcard-v">' + esc(o.vendor) + '</span>' +
        '<span class="m-hcard-m">' +
          // Mientras viene, la fecha que importa es la de llegada (va en
          // la franja); colocado en el ciclo anterior, se dice aquí.
          (o.po ? esc(o.po) + ' · ' : '') +
          (o.delAnterior ? 'Placed ' + esc(dia(o.fecha)) + ' · last cycle · '
            : viene(o) ? '' : esc(dia(o.fecha)) + ' · ') +
          productos(o) +
        '</span>' +
      '</span>' +
      '<span class="m-hcard-r m-hcard-ru">' +
        '<span class="m-hcard-a">' + cifra + '</span>' +
        '<span class="m-hcard-q">' + (conFactura ? 'invoice' : 'ordered') + '</span>' +
        etq +
      '</span>' +
      '<span class="m-hfr m-hfr-' + cls + '"><i class="ti ' + icono + '" aria-hidden="true"></i>' + esc(texto) + '</span>' +
    '</button>';
  }

  function fila(o, i) {
    // Desde el 2026-12-20 también el escritorio ("trabaja en las versiones
    // de escritorio de sent e invoices con los cambios de ayer"): la misma
    // tarjeta, con la elegida marcada.
    if (FILA_NUEVA) return filaTel(o, i).replace('class="m-hcard m-hcard-u"',
      'class="m-hcard m-hcard-u' + (_esc && _orden === o ? ' sel' : '') + '"');
    // El dinero que se enseña es lo RECIBIDO cuando ya se sabe. Una
    // orden no puede vivir diciendo que gastaste 1.422 si llegaron
    // 1.208.
    const importe = o.estado === 'waiting' ? o.pedidoDinero : o.recibidoDinero;
    return '<button type="button" class="m-hcard' + (_esc && _orden === o ? ' sel' : '') + '" data-o="' + i + '">' +
      logo(o.vendor) +
      '<span class="m-hcard-l">' +
        '<span class="m-hcard-v">' + esc(o.vendor) + '</span>' +
        '<span class="m-hcard-m">' +
          // Mientras viene, la fecha que importa es la de llegada, en
          // su línea; la de colocación sólo estorbaría.
          (o.po ? esc(o.po) + ' · ' : '') + (viene(o) ? '' : esc(dia(o.fecha)) + ' · ') +
          productos(o) +
        '</span>' +
        (o.llegada && viene(o)
          ? '<span class="m-hcard-arr">Arrives ' + esc(fechaLlegada(o.llegada)) + '</span>'
          : o.llegada && o.estado === 'waiting'
            ? '<span class="m-hcard-m">Arrived ' + esc(fechaLlegada(o.llegada)) + '</span>'
            : '') +
        (o.delAnterior
          ? '<span class="m-hcard-leg">Placed ' + esc(dia(o.fecha)) + ' \u00b7 last cycle</span>'
          : '') +
        etiquetasOrden(o) +
      '</span>' +
      '<span class="m-hcard-r">' +
        (veDinero() ? '<span class="m-hcard-a">' + money(importe) + '</span>' : '') +
        etiqueta(o) +
      '</span></button>';
  }

  function pintarLista(host) {
    const todas = _datos ? _datos.ordenes : [];

    if (!todas.length) {
      // Sin título: lo pone el contenedor de Orders.
      host.innerHTML = '<div class="m-hsub">Orders you place show up here ' +
        'with what actually arrived against them.</div>';
      return;
    }

    // Las cuentas de las pastillas respetan la búsqueda: con "titos"
    // escrito, "Short · 3" son tres órdenes de Tito's, no tres del
    // total. Un contador que ignora el filtro de al lado miente.
    const enBusca = todas.filter(o => {
      if (_esc && _prov && o.vendor !== _prov) return false;
      if (!_busca.trim()) return true;
      const t = _busca.trim().toUpperCase();
      return String(o.vendor).toUpperCase().includes(t) ||
             o.items.some(i => String(i.item).toUpperCase().includes(t));
    });
    const cuenta = {
      all: enBusca.length,
      short: enBusca.filter(o => o.estado === 'short').length,
      // Lo que todavía viene no "espera" factura: la tarjeta dice
      // "coming", y el contador no puede decir otra cosa.
      waiting: enBusca.filter(o => o.estado === 'waiting' && !viene(o)).length
    };
    _cuenta = cuenta;
    // Los nombres de los filtros, para el botón y para la hoja.
    const NOMBRE = { all: 'All', short: 'Short', waiting: 'Waiting' };

    // ── Buscar por proveedor O por producto ───────────────────────
    //
    // Lo segundo es lo que de verdad usas: "¿cuándo pedí Tito's y
    // cuánto llegó?". Buscar sólo por proveedor obligaría a abrir
    // órdenes una por una hasta dar con la que lo lleva.
    const q = _busca.trim().toUpperCase();
    const coincide = o => {
      if (!q) return true;
      if (String(o.vendor).toUpperCase().includes(q)) return true;
      return o.items.some(i => String(i.item).toUpperCase().includes(q));
    };

    const delProv = o => !_esc || !_prov || o.vendor === _prov;
    const pasa = o => (_filtro === 'all' || (o.estado === _filtro && !(_filtro === 'waiting' && viene(o)))) && coincide(o) && delProv(o);
    const visibles = todas.filter(pasa);

    const importe = o => o.estado === 'waiting' ? o.pedidoDinero : o.recibidoDinero;

    // El ciclo abierto va suelto arriba: es lo que está pasando ahora y
    // no debería esconderse detrás de un mes.
    const abiertas = visibles.filter(o => o.ciclo && o.ciclo.id === 'abierto');
    const resto = visibles.filter(o => !o.ciclo || o.ciclo.id !== 'abierto');

    // ── El resto, por mes y plegado ────────────────────────────────
    //
    // Con ciento y pico órdenes una lista continua no se puede leer ni
    // recorrer. Por mes y cerrados, salvo el más reciente: así la
    // pantalla cabe de un vistazo y bajar a marzo son dos toques, no
    // treinta segundos de scroll.
    const meses = [];
    const porMes = new Map();
    for (const o of resto) {
      const m = mesDe(o.fecha);
      if (!porMes.has(m.id)) { porMes.set(m.id, { ...m, ordenes: [] }); meses.push(m.id); }
      porMes.get(m.id).ordenes.push(o);
    }
    if (_abiertos === null) {
      _abiertos = new Set(meses.length ? [meses[0]] : []);
    }
    // En el escritorio se busca desde el header: buscar abre todos los
    // meses, como el campo de aquí (abajo, oninput).
    if (_esc && _busca.trim()) _abiertos = new Set(meses);

    const M = window.BarStockMobile;

    // Sin subtítulo: lo pone el contenedor de Orders, justo encima del
    // segmentado. Decía casi lo mismo —"what you sent, and what
    // actually arrived"— y salía dos veces seguidas.
    // ── La misma fila que Inventory ─────────────────────────────────
    //
    // Buscador y botón de filtros en una línea. Las tres pastillas
    // —All, Short, Waiting— se mudan dentro de ese botón: ocupaban un
    // renglón entero para una elección que se hace de vez en cuando.
    //
    // El botón se enciende cuando hay un filtro puesto, para que no se
    // pueda estar filtrando sin verlo.
    // En el escritorio la búsqueda y el filtro van en el header.
    let html = _esc ? '' :
      '<div class="m-inv-bar2">' +
        '<label class="m-searchbar on m-vidrio m-hfind">' +
          '<i class="ti ti-search" aria-hidden="true"></i>' +
          '<input type="search" id="mhQ" placeholder="Vendor or product\u2026" ' +
            'aria-label="Vendor or product" autocomplete="off" value="' + esc(_busca) + '">' +
          equisBusca('mhQX') +
        '</label>' +
        '<button type="button" class="m-adj' + (_filtro === 'all' ? '' : ' on') + '" ' +
          'id="mhAdj" aria-label="Filters">' +
          '<i class="ti ti-adjustments-horizontal" aria-hidden="true"></i>' +
        '</button>' +
      '</div>' +
      // Cuando hay filtro puesto se dice CUÁL, y se puede quitar sin
      // abrir la hoja. Un icono encendido avisa de que algo está
      // filtrando, pero no de qué.
      (_filtro === 'all' ? ''
        : '<button type="button" class="m-hfiltro" id="mhClr">' +
            esc(NOMBRE[_filtro] || _filtro) + ' &middot; ' + cuenta[_filtro] +
            ' <i class="ti ti-x" aria-hidden="true"></i></button>');
    // Lo que se ve, en su orden: desk-sent elige la primera sola.
    if (_esc) _esc.visibles = abiertas.concat(resto);

    if (abiertas.length) {
      const gasto = abiertas.reduce((t, o) => t + importe(o), 0);
      // En el escritorio, cuántas: el dinero ya lo dice Spent this cycle
      // encima, y es otra cuenta (lo pedido, no lo recibido): dos cifras
      // distintas con el mismo nombre una sobre otra confunden.
      html += '<div class="m-lab">This cycle · ' + (_esc || !veDinero()
        ? abiertas.length + (abiertas.length === 1 ? ' order' : ' orders')
        : money(gasto)) + '</div>' +
              abiertas.map(o => fila(o, todas.indexOf(o))).join('');
    }

    for (const id of meses) {
      const m = porMes.get(id);
      const abierto = _abiertos.has(id);
      const gasto = m.ordenes.reduce((t, o) => t + importe(o), 0);
      const cortos = m.ordenes.filter(o => o.estado === 'short').length;

      html +=
        '<button type="button" class="m-hmes' + (abierto ? ' on' : '') +
          '" data-m="' + esc(id) + '">' +
          '<i class="ti ti-chevron-right m-hmes-v" aria-hidden="true"></i>' +
          '<span class="m-hmes-t">' + esc(m.txt) + '</span>' +
          '<span class="m-hmes-m">' + m.ordenes.length + (veDinero() ? ' · ' + money(gasto) : '') +
            (cortos ? ' · ' + cortos + ' short' : '') +
          '</span>' +
        '</button>' +
        (abierto
          ? '<div class="m-hmes-c">' +
            m.ordenes.map(o => fila(o, todas.indexOf(o))).join('') + '</div>'
          : '');
    }

    if (!abiertas.length && !meses.length) {
      html += '<div class="m-empty">' +
        (q ? 'No order has that vendor or product.' : 'Nothing with that status.') +
        '</div>';
    }

    host.innerHTML = html;

    // Buscar abre todos los meses: si lo que buscas está en marzo, no
    // sirve de nada que marzo siga plegado.
    const inp = host.querySelector('#mhQ');
    if (inp) {
      const buscar = (txt) => {
        _busca = txt;
        // Al borrar la búsqueda se vuelve al estado de siempre: sólo
        // el mes más reciente abierto.
        if (_busca.trim()) _abiertos = new Set(meses); else _abiertos = null;
        pintarLista(host);
        const n = host.querySelector('#mhQ');
        if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
      };
      inp.oninput = () => buscar(inp.value);
      // La X, como la de Inventory: vacía el campo y deja el teclado.
      host.querySelector('#mhQX').onclick = () => buscar('');
    }


    // Las pastillas ya no están en la pantalla: viven en el cajón.
    const aj = host.querySelector('#mhAdj');
    if (aj) aj.onclick = () => cajon(host, cuenta);
    const clr = host.querySelector('#mhClr');
    if (clr) clr.onclick = () => { _filtro = 'all'; pintarLista(host); };

    host.querySelectorAll('[data-m]').forEach(b => {
      b.onclick = () => {
        const id = b.dataset.m;
        if (_abiertos.has(id)) _abiertos.delete(id); else _abiertos.add(id);
        pintarLista(host);
      };
    });
    host.querySelectorAll('[data-o]').forEach(b => {
      b.onclick = () => { _orden = todas[Number(b.dataset.o)]; _anadir = null; pintar(host); cambioDeNivel(); };
    });
  }

  // ── Pintar el detalle ────────────────────────────────────────────────

  // La X del buscador, la misma de Inventory (.m-searchbar > button):
  // siempre a la vista, también con el campo vacío.
  const equisBusca = (id) =>
    '<button type="button" id="' + id + '" aria-label="Clear"><i class="ti ti-x" aria-hidden="true"></i></button>';

  // El encabezado lo arma el armazón: chevron a la izquierda del
  // título, en la misma fila. Si por lo que sea no estuviera, se cae
  // a un título suelto en vez de dejar la pantalla sin cabecera.
  const cab = (o) => (window.BarStockMobile && window.BarStockMobile.cabecera)
    ? window.BarStockMobile.cabecera(o)
    : '<div class="m-inv-t">' + esc(o.titulo || '') + '</div>';
  // Con el nombre en la banda, la página no tiene chevron: el atrás es
  // el botón de la banda (como Settings).
  const volverCon = (host, fn) => {
    const M = window.BarStockMobile;
    if (!M) return false;
    if (M.alVolver && M.alVolver(host, fn)) return true;
    if (M.alVolverBanda) { M.alVolverBanda(fn); return true; }
    return false;
  };

  function pintarDetalle(host) {
    if (_anadir) return pintarAnadir(host);
    const o = _orden;
    const faltan = o.items.filter(i => i.recibido < i.pedido);

    // ── Dos causas distintas, dos cuentas distintas ───────────────
    //
    // Desde que "Received" sale de la factura, la resta entre pedido y
    // recibido mezcla dos cosas: mercancía que no llegó y mercancía
    // que llegó a otro precio. Decir que todo "never arrived" acusa a
    // la segunda de ser la primera.
    //
    // Lo que falta se cuenta con TU precio: es lo que no llegó, y de
    // lo que no llegó no hay factura.
    const diferencia = faltan.reduce(
      (s, i) => s + (i.pedido - i.recibido) * i.precio, 0);

    // ── Los que llegaron a un precio distinto del de tu CATÁLOGO ─────
    //
    // Se comparaba con `i.precio`, que es el precio de la línea de la
    // orden: lo que valía la botella el día que se pidió, congelado. El
    // botón de abajo cambia el catálogo, no la orden, así que ese número
    // no se movía nunca y la tarjeta seguía pidiendo lo mismo después de
    // actualizar, cada vez que se volvía a entrar.
    //
    // La pregunta es "¿tu catálogo dice lo que dice esta factura?", y se
    // contesta contra el catálogo de ahora, igual que la campana
    // (`calcularPrecios` en marginedge-purchases.js).
    //
    // Del catálogo se toma también el NOMBRE: el PATCH busca por nombre
    // exacto, y la orden puede escribirlo con otro apóstrofo. Con el de la
    // orden la fila no aparecía y no se actualizaba nada, sin error.
    //
    // Un artículo que ya no está en el catálogo no se propone: no hay
    // precio que cambiar.
    const CAMBIO_MIN = 0.005;
    const master = (window.state && window.state.master) || [];
    const cambios = o.items
      .filter(i => i.recibido > 0 && i.precioFactura > 0)
      .map(i => {
        const fila = master.find(r => mismoNombre(r.item, i.item));
        return fila ? {
          item: fila.item,
          actual: Number(fila.value) || 0,
          // Al céntimo, como la campana: es lo que se va a escribir.
          factura: Math.round(i.precioFactura * 100) / 100,
          linea: i.filaPrecio || null
        } : null;
      })
      .filter(c => c && Math.abs(c.factura - c.actual) > CAMBIO_MIN && !(c.linea && c.linea.precio_no));

    // Los que no cuadran no van en el botón: se arreglan (price-fix.js,
    // Axel 2026-12-28), con la misma regla y la misma pantalla que la
    // campana. Sin la tabla de arreglos, todos juntos como siempre.
    const PF = window.BarStockPriceFix, PM = window.BarStockMarginEdgePurchases, LLi = window.BarStockInvoiceLineLinks;
    const conArreglos = !!(PF && PM && PM.deLinea && LLi && LLi.hay && LLi.hay());
    const nombres = conArreglos ? master.map(r => r && r.item).filter(Boolean) : [];
    for (const c of cambios) {
      if (!conArreglos || !c.linea) continue;
      const x = Object.assign({ item: c.item, antes: c.actual, precio: c.factura, fecha: c.linea.invoice_date || '', factura: c.linea.invoice_number || o.factura || '',
        vendor: c.linea.vendor_name || o.vendor || '', caja: Number(c.linea.unit_price) > 0 ? Math.max(1, Math.round(Number(c.linea.unit_price) / c.factura)) : 0 }, PM.deLinea(c.linea));
      const n = Math.abs(x.cantidad), pedido = (o.items.find(i => i.filaPrecio === c.linea) || {}).pedido || 0;
      Object.assign(x, PF.explicar(x, { productos: nombres, pedidas: new Map([[PF.claveDe(x), n ? pedido : 0]]) }));
      if (x.malo) c.arreglo = x;
    }
    const sanos = cambios.filter(c => !c.arreglo), porArreglar = cambios.filter(c => c.arreglo);

    // En el escritorio cada línea lleva también su dinero recibido, y la
    // lista sus títulos (lámina "Sent · desktop": Ordered, Received,
    // Received $).
    const din = veDinero();
    const lineas = (_esc
      ? '<div class="m-hln-cols"><span>Product</span><span>Ordered → received</span>' + (din ? '<span>Received $</span>' : '') + '</div>'
      : '') + o.items.map(i => {
      const mal = i.recibido !== i.pedido;
      return '<div class="m-hln' + (mal ? ' mal' : '') + '">' +
        '<span class="m-hln-n">' + esc(i.item) + '</span>' +
        '<span class="m-hln-q">' + i.pedido +
          '<em>→</em>' +
          (o.estado === 'waiting' ? '—' : i.recibido) +
        '</span>' +
        (_esc && din ? '<span class="m-hln-d">' + (o.estado === 'waiting' ? '—' : money(i.dinero)) + '</span>' : '') +
        '</div>';
    }).join('');

    // ── El nombre en el header, los dos botones abajo ────────────
    //
    // Axel, 2026-11-12, sobre su captura ("la misma historia para Sent
    // e Invoices"): el proveedor ocupa el sitio del logo y el botón de
    // la izquierda pasa a ser atrás, como Settings. Resend / Reopen iban
    // pegados bajo el header; desde el 2026-11-21 (opción B) bajan a
    // donde va Done, en cristal, como Add a product y Quick order:
    // Resend a lo ancho y Reopen redondo, con su icono, porque BORRA la
    // orden y no debe pesar lo mismo bajo el pulgar. Arriba va la tira
    // de totales (abajo, "la tira de totales").
    //
    // Una orden vieja no tiene botones, sólo una nota: ésa va arriba.
    // Sin banda (fuera del armazón) queda la cabecera de antes, con los
    // botones arriba.
    // ── La tira de totales arriba; la línea, a la banda ──────────
    //
    // Axel, 2026-11-21, opción B: la tira de tres totales de Invoices
    // (le gusta cómo se funde con el header) también aquí, pegada bajo
    // el header: lo recibido, lo pedido y los productos. Los dos totales
    // que iban al final de la lista suben a ella: con treinta productos
    // no se veían sin bajar. La línea chica ("PO · sent · invoice") se
    // quita de la página y sube a la banda, bajo el nombre, con el
    // estado de la orden. El número de factura no cabe ahí (el de LOOP
    // tiene 21 cifras) y se queda fuera.
    const M = window.BarStockMobile;
    const sub = (o.po ? 'PO ' + o.po + ' · ' : '') + 'sent ' + dia(o.fecha) +
                (o.factura ? ' · invoice ' + o.factura : '');
    // En el escritorio no hay banda: la cabecera es suya (logo, nombre, la
    // línea de la banda con su estado, y los botones con los de allí).
    const enBanda = !_esc && !!(M && M.enBanda && M.enBanda(o.vendor, lineaBanda(o)));
    const conBotones = !!laDelEscritorio(o.appId);
    const espera = o.estado === 'waiting';
    // Sin precio de factura, lo recibido es una estimación con los
    // tuyos: decirlo en su etiqueta. Un número que parece dato y es
    // cálculo es peor que no darlo.
    const botellas = botellasDe(o);
    // Sin Money, la tira en botellas: lo que llegó, lo pedido y las líneas.
    const tira = !din
      ? '<div class="m-itot m-det-fijo">' +
          '<div><b>' + (espera ? '—' : btl(recibidasDe(o))) + '</b><span>received</span></div>' +
          '<div><b>' + btl(botellas) + '</b><span>ordered</span></div>' +
          '<div><b>' + o.items.length + '</b><span>' + (o.items.length === 1 ? 'line' : 'lines') + '</span></div>' +
        '</div>'
      :
      '<div class="m-itot m-det-fijo">' +
        '<div><b>' + (espera ? '—' : money(o.recibidoDinero)) + '</b><span>' +
          (espera || o.precioReal ? 'received' : 'received, est.') + '</span></div>' +
        '<div><b>' + money(o.pedidoDinero) + '</b><span>ordered</span></div>' +
        // Las botellas pedidas, no los códigos (Axel, 2026-11-26: "items"
        // contaba las líneas; lo que se mira es cuántas botellas).
        '<div><b>' + botellas + '</b><span>products</span></div>' +
      '</div>';
    const cabEsc = () =>
      '<div class="m-hdk-cab">' + logo(o.vendor) +
        '<div class="m-hdk-t"><b>' + esc(o.vendor) + '</b>' +
          '<span>' + esc([o.po ? 'PO ' + o.po : '', 'sent ' + dia(o.fecha), o.factura ? 'invoice ' + o.factura : ''].filter(Boolean).join(' · ')) +
          ' ' + etiqueta(o) + '</span></div>' +
        (_esc.extras ? _esc.extras(o, !!conBotones) : '') +
        acciones(o) +
      '</div>';
    host.innerHTML =
      (_esc
        ? cabEsc() + tira
        : enBanda
          ? tira + (conBotones ? '' : acciones(o))
          : cab({ volverA: 'Order history', titulo: o.vendor, sub }) + acciones(o)) +

      bloqueFacturas(o) +

      '<div class="m-hlist' + (din ? '' : ' sin-din') + '">' + lineas + '</div>' +

      (o.estado === 'waiting'
        ? '<div class="m-hnote espera">No invoice has come through for this order ' +
          'yet, so the figure below is what you ordered, not what arrived.</div>'
        : faltan.length
          ? '<div class="m-hnote">' + faltan.length +
            (faltan.length === 1 ? ' product came' : ' products came') + ' up short. ' +
            (din ? money(diferencia) : btl(botellas - recibidasDe(o))) + ' of this order never arrived — the received ' +
            'figure below already reflects that.</div>'
          : '') +

      // ── Los precios de esta factura ────────────────────────────
      //
      // Aquí es donde se ve: tienes la orden delante y el papel al
      // lado. La campana ya avisa de todos los precios del ciclo,
      // pero esto es el de ESTA entrega, y aprobarlo aquí ahorra ir a
      // buscarlo.
      //
      // Se aplica con `aplicarPrecios` del módulo de compras, el
      // mismo que usa la campana: una sola forma de escribir un
      // precio.
      (cambios.length
        ? '<div class="m-hprec">' +
            '<div class="m-hprec-h">' + cambios.length +
              (cambios.length === 1 ? ' price is different' : ' prices are different') +
              ' on this invoice</div>' +
            sanos.map(c =>
              '<div class="m-hprec-l"><span class="n">' + esc(c.item) + '</span>' +
                '<span class="v ' + (c.factura > c.actual ? 'up' : 'dn') + '">' +
                  money(c.actual) + ' → <b>' + money(c.factura) + '</b></span>' +
              '</div>').join('') +
            (sanos.length
              ? '<button type="button" class="m-hprec-go" id="mhPrec">Update ' +
                  sanos.length + (sanos.length === 1 ? ' price' : ' prices') + '</button>' +
                '<div class="m-hprec-n">Changes what each bottle is worth from now on. ' +
                  'It does not touch this order.</div>'
              : '') +
            porArreglar.map((c, k) =>
              '<div class="m-hprec-l m-hprec-mal"><span class="n">' + esc(c.item) + '<small>' + esc(c.arreglo.pista) + '</small></span>' +
                '<span class="v ' + (c.factura > c.actual ? 'up' : 'dn') + '">' +
                  money(c.actual) + ' → <b>' + money(c.factura) + '</b></span>' +
                '<button type="button" class="m-hprec-fix" data-pfix="' + k + '">Fix</button></div>').join('') +
          '</div>'
        : '') +

      // Sin banda, los totales siguen al final; con ella (o en el
      // escritorio), van en la tira.
      (enBanda || _esc ? '' :
        '<div class="m-htot"><span>Ordered</span><b>' + (din ? money(o.pedidoDinero) : btl(botellas)) + '</b></div>' +
        (o.estado !== 'waiting'
          ? '<div class="m-htot"><span>Received' +
            // Sin precio de factura, lo que se enseña es una estimación
            // con los tuyos. Decirlo: un número que parece dato y es
            // cálculo es peor que no darlo.
            (o.precioReal || !din ? '' : ' <small>at your prices</small>') +
            '</span><b>' + (din ? money(o.recibidoDinero) : btl(recibidasDe(o))) + '</b></div>'
          : '')) +

      // Abajo, fijos: el hueco para que lo último no quede tapado.
      (enBanda && conBotones ? '<div class="m-tx-hueco"></div>' + acciones(o, true) : '');

    if (!_esc) volverCon(host, () => { _orden = null; pintar(host); cambioDeNivel(); });
    engancharAcciones(host, o);
    engancharFacturas(host, o);
    // En cada pintado: confirmar Reopen repinta aquí sin pasar por el
    // marco de Orders, y la tira es otro elemento.
    const fijo = host.querySelector(':scope > .m-det-fijo');
    if (fijo && !_esc && window.BarStockBandDock && window.BarStockBandDock.fijar) window.BarStockBandDock.fijar(fijo);

    host.querySelectorAll('[data-pfix]').forEach(b => {
      b.onclick = () => PF.abrir(porArreglar[Number(b.dataset.pfix)].arreglo, async () => {
        const id = o.id;
        await cargar();
        _orden = (_datos.ordenes.find(y => y.id === id)) || null;
        pintar(host);
        if (!_orden) cambioDeNivel();
      });
    });

    const bp = host.querySelector('#mhPrec');
    if (bp) bp.onclick = async () => {
      const P = window.BarStockMarginEdgePurchases;
      if (!P || !P.aplicarPrecios) return;
      bp.disabled = true;
      try {
        const r = await P.aplicarPrecios(
          sanos.map(c => ({ item: c.item, precio: c.factura, antes: c.actual,
                              factura: o.factura, vendor: o.vendor })),
          (n, tot) => { bp.textContent = 'Updating… ' + n + ' of ' + tot; });
        bp.textContent = r.ok + ' updated';
        // Se relee el catálogo y se repinta la orden: así la tarjeta se
        // va en cuanto el catálogo dice lo mismo que la factura, sin
        // salir y volver a entrar.
        //
        // `recargar` y no `refresh`: el módulo exporta `recargar`, y
        // `refresh` no existe. Como la llamada iba dentro de un `if`, no
        // fallaba: no hacía nada.
        const RT = window.BarStockInventoryRealtime;
        if (RT && RT.recargar) {
          try { await RT.recargar(); } catch (e) { console.warn('[historial] no se pudo releer el catálogo', e); }
        }
        // pintar y no pintarDetalle: en el escritorio repinta las dos
        // partes y avisa (los botones vuelven a su pie).
        if (_orden === o) pintar(host);
        // Y la campana deja de pedir lo que ya se hizo.
        if (window.BarStockMobileNotif) window.BarStockMobileNotif.refrescar();
      } catch (e) {
        // El botón vuelve. Un "Updating…" eterno no dice si funcionó.
        bp.disabled = false;
        bp.textContent = 'Update ' + sanos.length + ' prices';
        if (window.BarStockToast) window.BarStockToast.show(String(e && e.message || e));
      }
    };
  }

  // ── "Invoices on this order" ───────────────────────────────────────
  //
  // Lámina "Sent & Invoices · links at a glance", pantalla 3 (Axel,
  // 2026-12-18, "Ok constrúyelo"): encima de las líneas, cada factura de
  // la orden —quién la enlazó, su total contra lo pedido—, un Unlink en
  // cada una y "Add invoices" para ligar varias de una vez. Unlink aquí es
  // el mismo de Invoices (SIN_ORDEN): la factura cuenta suelta hasta que
  // se enlace a su orden.
  const COMO = { auto: 'linked by the app', manual: 'linked by you', producto: 'matched by product' };
  function diaFactura(ymd) {
    const t = RCm().fechaFactura ? RCm().fechaFactura(ymd) : Date.parse(ymd);
    return t ? new Date(t).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : '';
  }
  function bloqueFacturas(o) {
    const fs_ = o.facturas || [];
    const din = veDinero();
    const filas = fs_.map(f =>
      '<div class="m-enl-inv">' + logo(f.vendor) +
        '<span class="m-enl-inv-l"><b>' + esc(corto(f.vendor)) + (f.numero ? ' #' + esc(f.numero) : '') + '</b>' +
          '<small>' + esc([diaFactura(f.fecha), f.lineas + (f.lineas === 1 ? ' line' : ' lines'), COMO[f.como] || ''].filter(Boolean).join(' \u00b7 ')) + '</small></span>' +
        (din ? '<span class="m-enl-inv-r">' + money(f.total) + '</span>' : '') +
        '<button type="button" class="m-enl-x" data-unl="' + esc(f.id) + '" aria-label="Unlink this invoice">' +
          '<i class="ti ti-unlink" aria-hidden="true"></i></button>' +
      '</div>').join('');
    const total = fs_.reduce((t, f) => t + (Number(f.total) || 0), 0);
    const dif = Math.round((total - o.pedidoDinero) * 100) / 100;
    const suma = din && fs_.length
      ? '<div class="m-enl-suma"><span>Invoices ' + money(total) + ' \u00b7 ordered ' + money(o.pedidoDinero) + '</span>' +
          (Math.abs(dif) >= 0.01 ? '<b class="' + (dif > 0 ? 'mas' : 'menos') + '">' + (dif > 0 ? '+' : '\u2212') + money(Math.abs(dif)) + '</b>' : '') +
        '</div>'
      : '';
    // En el teléfono, si algo de sus facturas no es de esta orden, el
    // bloque va en ámbar y lo dice línea por línea (lámina B, pantalla 2).
    const fuera = o.fuera || [];
    const mal = fuera.length > 0;
    const sumaTel = mal
      ? '<div class="m-enl-suma"><span>' + (fs_.length === 1 ? 'Invoice ' : 'Invoices ') +
          (din ? money(total) + ' \u00b7 on this order ' + money(o.recibidoDinero) : '') + '</span>' +
          (din ? '<b class="mas">' + money(o.fueraDinero) + '</b>' : '') +
        '</div>'
      : '';
    const listaFuera = mal
      ? '<div class="m-enl-no"><div class="m-enl-no-t">On the invoice, not on this order</div>' +
          fuera.map((x, k) =>
            '<div class="m-enl-no-r"><span class="m-enl-no-n"><b>' + esc(x.nombre || 'Unnamed line') + ' \u00d7' + x.qty + '</b>' +
              '<small>' + esc(porQueFuera(x)) + '</small></span>' +
              (din ? '<span class="m-enl-no-a">' + money(x.dinero) + '</span>' : '') +
              (x.pid ? botonFix(o, k) : '') +
            '</div>' + (x.pid ? editorFix(o, x, k) : '')).join('') +
        '</div>'
      : '';
    // En el escritorio el bloque ámbar es la opción A de la lámina (Axel,
    // 2026-12-20: "me quedo con la opción A"; el de antes lo sentía "muy
    // disperso"): las tres cifras en fila, una tabla de lo que sobra con
    // su razón, y debajo la factura y Add invoices.
    if (_esc && mal) return bloqueFueraEsc(o, fs_, filas, total, din);
    return '<div class="m-iatar m-enl-blk' + (fs_.length ? ' on' : '') + (mal ? ' m-enl-mal' : '') + '">' +
      '<div class="m-iatar-t"><span><i class="ti ' + (mal ? 'ti-alert-triangle' : 'ti-file-invoice') + '" aria-hidden="true"></i> ' +
        (mal ? (fs_.length === 1 ? "Invoice doesn't fully match" : "Invoices don't fully match")
          : fs_.length ? 'Invoices on this order' : 'No invoice on this order yet') + '</span>' +
        (fs_.length ? '<em>' + fs_.length + '</em>' : '') + '</div>' +
      filas + (mal ? sumaTel + listaFuera : suma) +
      '<button type="button" class="m-ialt" id="mhAddInv"><i class="ti ti-plus" aria-hidden="true"></i> Add invoices</button>' +
    '</div>';
  }

  // ── Fix: la botella de una línea, desde la orden ─────────────────────
  //
  // Antes había que irse a Invoices, buscar la factura y cambiar la
  // línea allí (Axel: "desde aquí debería poder"). Ahora cada línea del
  // bloque ámbar trae Fix: la botella que más se parece entre las que a
  // esta orden le faltan, un buscador, y para quién vale el cambio:
  // sólo esta línea (lo de siempre) o todas las facturas con ese
  // producto de MarginEdge, diciendo cuáles más cambiarían.
  const palabras = (t) => new Set(String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 3));
  function sugerenciaFix(o, x) {
    const pl = palabras(x.nombre);
    let mejor = null, pts = 0;
    for (const i of o.items || []) {
      if (!(i.recibido < i.pedido) || !i.item || i.item === x.item) continue;
      let c = 0;
      palabras(i.item).forEach(w => { if (pl.has(w)) c++; });
      if (c > pts) { pts = c; mejor = i; }
    }
    return pts >= 1 ? mejor : null;
  }
  function otrasLineas(x) {
    const todas = (_datos && _datos.porProducto && _datos.porProducto.get(x.pid)) || [];
    return todas.filter(l => l.factura !== x.factura && !l.propia);
  }
  function fixActivo(o, k) {
    return _fix && o && _fix.oid === o.id && _fix.k === k ? _fix : null;
  }
  function editorFix(o, x, k) {
    const fx = fixActivo(o, k);
    if (!fx) return '';
    const sug = sugerenciaFix(o, x);
    const din = veDinero();
    const elegida = fx.item || '';
    const tile = (item, sub, data) =>
      '<button type="button" class="m-enl-sug' + (elegida === item ? ' on' : '') + '" ' + data + '>' +
        '<span class="tick">' + (elegida === item ? '\u2713' : '') + '</span>' +
        '<span class="t">' + esc(item) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span></button>';
    const otras = otrasLineas(x);
    const aviso = otras.length
      ? 'Also changes ' + otras.slice(0, 3).map(l => corto(l.vendor) + (l.numero ? ' #' + l.numero : '') + ' \u00b7 ' +
          (l.nombre || 'a line') + ' \u00d7' + l.qty).join('; ') +
        (otras.length > 3 ? ' and ' + (otras.length - 3) + ' more' : '') + '.'
      : 'No other invoice has this product right now.';
    const facTxt = corto(x.vendor) + (x.numero ? ' #' + x.numero : '');
    return '<div class="m-enl-ed" data-fixed="' + k + '">' +
      '<div class="m-enl-ed-t">Count this invoice line as</div>' +
      (sug ? tile(sug.item, 'On this order \u00b7 ' + sug.pedido + ' ordered, ' + sug.recibido + ' received', 'data-fixsug="' + esc(sug.item) + '"') : '') +
      (elegida && (!sug || sug.item !== elegida) ? tile(elegida, 'Picked from your bottles', 'data-fixsug="' + esc(elegida) + '"') : '') +
      '<button type="button" class="m-enl-bus" data-fixbus="' + k + '"><i class="ti ti-search" aria-hidden="true"></i> Search your bottles\u2026</button>' +
      '<div class="m-enl-ed-t">Change it for</div>' +
      '<button type="button" class="m-enl-op' + (fx.todas ? '' : ' on') + '" data-fixscope="0"><span class="rd"></span>' +
        '<span><b>Only this line on ' + esc(facTxt) + '</b><small>The other invoices stay as they are.</small></span></button>' +
      '<button type="button" class="m-enl-op' + (fx.todas ? ' on' : '') + '" data-fixscope="1"><span class="rd"></span>' +
        '<span><b>Every invoice with this MarginEdge product</b><small>' + esc(aviso) + '</small></span></button>' +
      (fx.error ? '<div class="m-enl-ed-err">' + esc(fx.error) + '</div>' : '') +
      '<div class="m-enl-ed-b">' +
        '<button type="button" class="m-enl-ok" data-fixok="' + k + '"' + (!elegida || fx.guardando ? ' disabled' : '') + '>' +
          (fx.guardando ? 'Saving\u2026' : 'Save') + '</button>' +
        '<button type="button" class="m-enl-no2" data-fixno="' + k + '">Cancel</button>' +
      '</div>' +
    '</div>';
  }
  function botonFix(o, k) {
    return '<button type="button" class="m-enl-fx' + (fixActivo(o, k) ? ' on' : '') + '" data-fix="' + k + '">' +
      '<i class="ti ti-pencil" aria-hidden="true"></i> Fix</button>';
  }

  function porQueFuera(x) {
    return x.otraOrden ? 'Counted on ' + poDe(x.otraOrden)
      : x.comoItem ? 'Counted as ' + x.comoItem
      : 'Not linked to a bottle';
  }

  function bloqueFueraEsc(o, fs_, filas, total, din) {
    const fuera = o.fuera || [];
    const titulo = fs_.length === 1 ? "Invoice doesn't fully match" : "Invoices don't fully match";
    const cifras = din
      ? '<div class="m-enl-cif">' +
          '<div><b>' + money(total) + '</b><span>' + (fs_.length === 1 ? 'invoice' : 'invoices') + '</span></div>' +
          '<div><b>' + money(o.recibidoDinero) + '</b><span>on this order</span></div>' +
          '<div class="am"><b>' + money(o.fueraDinero) + '</b><span>not on this order</span></div>' +
        '</div>'
      : '';
    const tabla = '<div class="m-enl-tab"><div class="m-enl-tab-c"><span>On the invoice, not on this order</span><span>Why</span>' +
        (din ? '<span>Amount</span>' : '') + '<span></span></div>' +
      fuera.map((x, k) =>
        '<div class="m-enl-tab-r' + (din ? '' : ' sin-d') + '"><span class="n">' + esc(x.nombre || 'Unnamed line') + ' <em>\u00d7' + x.qty + '</em></span>' +
          '<span class="w">' + esc(porQueFuera(x)) + '</span>' +
          (din ? '<span class="a">' + money(x.dinero) + '</span>' : '') +
          '<span class="f">' + (x.pid ? botonFix(o, k) : '') + '</span>' +
        '</div>' + (x.pid ? editorFix(o, x, k) : '')).join('') +
      '</div>';
    return '<div class="m-iatar m-enl-blk on m-enl-mal m-enl-a">' +
      '<div class="m-iatar-t"><span><i class="ti ti-alert-triangle" aria-hidden="true"></i> ' + titulo + '</span>' +
        (din ? '<em>' + money(o.fueraDinero) + ' not on this order</em>' : '') + '</div>' +
      cifras + tabla + filas +
      '<button type="button" class="m-ialt" id="mhAddInv"><i class="ti ti-plus" aria-hidden="true"></i> Add invoices</button>' +
    '</div>';
  }

  // Escribe y relee: el reparto entero cambia con un enlace (la orden
  // reclama otros recibos, otra los suelta), así que se vuelve a leer
  // como al entrar, sin perder la orden que se miraba.
  async function enlazarYReleer(host, pares, aviso) {
    const { url, key } = cfg();
    const locId = await locationId();
    const A = window.BarStockInvoiceOrderAuto;
    if (!url || !key || !locId || !A || !A.guardarAMano) throw new Error('Not connected right now.');
    await A.guardarAMano({ url, key, locId, pares });
    const id = _orden && _orden.id;
    await cargar();
    _orden = (_datos.ordenes.find(x => x.id === id)) || null;
    _anadir = null;
    pintar(host);
    if (!_orden) cambioDeNivel();
    if (aviso && window.BarStockToast) window.BarStockToast.show(aviso);
  }
  function fallo(titulo, e) {
    const D = window.BarStockDialog;
    const txt = String((e && e.message) || e);
    if (D && D.avisar) D.avisar({ titulo, cuerpo: txt });
    else if (window.BarStockToast) window.BarStockToast.show(titulo + ': ' + txt);
  }

  function engancharFacturas(host, o) {
    engancharFix(host, o);
    const add = host.querySelector('#mhAddInv');
    if (add) add.onclick = () => { _anadir = { sel: new Set(), q: '' }; pintar(host); };
    host.querySelectorAll('[data-unl]').forEach(b => {
      b.onclick = async () => {
        b.disabled = true;
        try {
          await enlazarYReleer(host, [{ factura: b.dataset.unl, orden: RCm().SIN_ORDEN || 'none' }],
            'Unlinked. It counts on its own until you link it again.');
        } catch (e) { b.disabled = false; fallo('Could not unlink', e); }
      };
    });
  }

  // Los botones de Fix (ver editorFix). Guardar escribe y relee como
  // un enlace: el reparto entero puede cambiar con una línea.
  function engancharFix(host, o) {
    if (!o) return;
    const fuera = o.fuera || [];
    const repintar = () => pintar(host);
    host.querySelectorAll('[data-fix]').forEach(b => {
      b.onclick = () => {
        const k = Number(b.dataset.fix);
        _fix = fixActivo(o, k) ? null : { oid: o.id, k, item: '', todas: false, guardando: false, error: '' };
        repintar();
      };
    });
    if (!_fix || _fix.oid !== o.id) return;
    const fx = _fix, x = fuera[fx.k];
    if (!x) { _fix = null; return; }
    host.querySelectorAll('[data-fixsug]').forEach(b => {
      b.onclick = () => { fx.item = b.dataset.fixsug; fx.error = ''; repintar(); };
    });
    host.querySelectorAll('[data-fixscope]').forEach(b => {
      b.onclick = () => { fx.todas = b.dataset.fixscope === '1'; repintar(); };
    });
    const no = host.querySelector('[data-fixno]');
    if (no) no.onclick = () => { _fix = null; repintar(); };
    const bus = host.querySelector('[data-fixbus]');
    if (bus) bus.onclick = () => {
      const filas = ((window.state && window.state.master) || []).filter(r => r && r.item);
      const DB = window.BarStockDeskBotella, B = window.BarStockBottleSearch;
      const abrirB = (_esc && DB && DB.abrir) ? (op) => DB.abrir(op) : (B && B.abrir);
      if (!abrirB) return;
      abrirB({
        pantalla: true,
        titulo: x.nombre || '',
        sub: 'For: ' + x.qty + '\u00d7 ' + (x.nombre || ''),
        productos: filas.map(r => r.item).sort((a, c) => a.localeCompare(c)),
        pista: x.nombre || '',
        actual: fx.item || x.item || '',
        alElegir: (p) => {
          if (!(_esc && DB && DB.abrir) && B && B.cerrar) B.cerrar();
          fx.item = p; fx.error = ''; repintar();
        }
      });
    };
    const ok = host.querySelector('[data-fixok]');
    if (ok) ok.onclick = async () => {
      if (!fx.item || fx.guardando) return;
      fx.guardando = true; fx.error = ''; repintar();
      try {
        const { url, key } = cfg();
        const locId = await locationId();
        if (fx.todas) {
          // El producto entero, como el lápiz de Invoices.
          const U = window.BarStockMarginEdgeUnclaimed;
          const r = ((window.state && window.state.master) || []).find(m => m && m.item === fx.item);
          if (!U || !U.asignar || !r) throw new Error('Linking is not available right now.');
          await U.asignar(x.pid, r, x.nombre);
          // Si esta línea tenía la suya, manda la de ahora.
          const LL = window.BarStockInvoiceLineLinks;
          if (x.soloAqui && LL) await LL.borrar({ url, key, locId, orderId: x.factura, productId: x.pid });
        } else {
          const LL = window.BarStockInvoiceLineLinks;
          if (!LL) throw new Error('Not available right now.');
          await LL.guardar({ url, key, locId, orderId: x.factura, productId: x.pid, item: fx.item });
        }
        const id = o.id, que = fx.item, todas = fx.todas;
        _fix = null;
        await cargar();
        _orden = (_datos.ordenes.find(y => y.id === id)) || null;
        pintar(host);
        if (!_orden) cambioDeNivel();
        if (window.BarStockToast) window.BarStockToast.show(todas
          ? 'Saved. Every invoice with this product counts it as ' + que + '.'
          : 'Saved. This line counts as ' + que + '.');
      } catch (e) {
        fx.guardando = false;
        fx.error = String((e && e.message) || e);
        repintar();
      }
    };
  }

  // ── "Add invoices": varias facturas a la vez ──────────────────────
  //
  // Lámina, pantalla 4. Las facturas con botella desde un mes antes de la
  // orden, la más nueva primero, menos las que ya son suyas. Arriba las
  // que no son de ninguna orden; abajo las que están en otra, que al
  // marcarlas se MUEVEN aquí (una factura es de una sola orden: el unique
  // de la 022). El botón va donde Done, en cristal (#mhLink).
  function candidatas(o) {
    const SIN = RCm().SIN_ORDEN || 'none';
    const desde = new Date(o.fecha).getTime() - 30 * 86400000;
    const fecha = (f) => (RCm().fechaFactura ? RCm().fechaFactura(f.fecha) : Date.parse(f.fecha)) || 0;
    const q = _anadir && _anadir.q ? _anadir.q.trim().toUpperCase() : '';
    const todas = [...((_datos && _datos.porFactura) || new Map()).values()]
      .filter(f => f.conBotella || (f.enlace && f.enlace !== SIN))
      .filter(f => f.enlace !== o.id && !(!f.enlace && f.porProducto.includes(o.id)))
      .filter(f => !f.fecha || !(desde > 0) || fecha(f) >= desde)
      .filter(f => !q || String(f.numero).toUpperCase().includes(q) || String(f.vendor).toUpperCase().includes(q))
      .sort((a, b) => fecha(b) - fecha(a) || String(a.numero).localeCompare(String(b.numero)));
    const libre = (f) => f.enlace === SIN || (!f.enlace && !f.porProducto.length);
    return { libres: todas.filter(libre), otras: todas.filter(f => !libre(f)) };
  }
  function poDe(id) {
    const x = _datos && _datos.ordenes.find(z => z.id === String(id));
    return x ? (x.po || x.vendor) : 'another order';
  }
  function estadoFactura(f) {
    const SIN = RCm().SIN_ORDEN || 'none';
    if (f.enlace === SIN) return etiqueta_('fuera', 'ti-unlink', 'Kept off orders');
    if (f.enlace) return etiqueta_('si', 'ti-link', 'On ' + poDe(f.enlace));
    if (f.porProducto.length) return etiqueta_('prod', 'ti-arrows-split-2', 'By product \u00b7 ' +
      (f.porProducto.length === 1 ? poDe(f.porProducto[0]) : f.porProducto.length + ' orders'));
    return etiqueta_('nada', 'ti-clock', 'No order');
  }
  function textoBoton(o) {
    const n = _anadir.sel.size;
    return n ? 'Link ' + n + (n === 1 ? ' invoice' : ' invoices') + ' to ' + (o.po || o.vendor) : 'Tick the invoices to link';
  }
  // El pie del escritorio: lo marcado en palabras y el botón con la orden.
  function facturaPorId(id) {
    const m = (_datos && _datos.porFactura) || new Map();
    return m.get(id) || [...m.values()].find(f => f.id === id) || null;
  }
  function resumenEsc(o) {
    const ids = [..._anadir.sel];
    if (!ids.length) {
      return '<b>Nothing ticked yet</b><span>Tick the invoices that came with ' + esc(o.po || o.vendor) + '</span>';
    }
    const fs_ = ids.map(facturaPorId).filter(Boolean);
    const total = fs_.reduce((t, f) => t + (Number(f.total) || 0), 0);
    const nombres = fs_.map(f => corto(f.vendor) + (f.numero ? ' #' + numCorto(f.numero) : '')).join(', ');
    return '<b>' + ids.length + ' ticked</b><span>' + esc([veDinero() ? money(total) : '', nombres].filter(Boolean).join(' \u00b7 ')) + '</span>';
  }
  function botonEsc(o) {
    return '<i class="ti ti-link" aria-hidden="true"></i> Link to ' + esc(o.po || o.vendor);
  }
  function pintarAnadir(host) {
    const o = _orden;
    const M = window.BarStockMobile;
    const enBanda = !_esc && !!(M && M.enBanda && M.enBanda('Add invoices', [o.vendor, o.po].filter(Boolean).join(' \u00b7 ')));
    const { libres, otras } = candidatas(o);
    const fila_ = (f) => {
      const sel = _anadir.sel.has(f.id);
      return '<button type="button" class="m-hcard m-enl-pick' + (sel ? ' sel' : '') + '" data-pick="' + esc(f.id) + '" aria-pressed="' + sel + '">' +
        '<i class="ti ' + (sel ? 'ti-circle-check-filled' : 'ti-circle') + ' m-enl-ck" aria-hidden="true"></i>' +
        logo(f.vendor) +
        '<span class="m-hcard-l"><span class="m-hcard-v">' + esc(corto(f.vendor)) + (f.numero ? ' #' + esc(f.numero) : '') + '</span>' +
          '<span class="m-hcard-m">' + esc([diaFactura(f.fecha), f.lineas + (f.lineas === 1 ? ' line' : ' lines')].filter(Boolean).join(' \u00b7 ')) + '</span>' +
          '<span class="m-enl-fila">' + estadoFactura(f) + '</span></span>' +
        (veDinero() ? '<span class="m-hcard-r"><span class="m-hcard-a">' + money(f.total) + '</span></span>' : '') +
      '</button>';
    };
    const ya = (o.facturas || []).length;
    const sigue = ya ? (ya === 1 ? ' The one already on it stays.' : ' The ' + ya + ' already on it stay.') : '';
    const vacio = (!libres.length && !otras.length)
      ? '<div class="m-hsub">' + (_anadir.q.trim() ? 'No invoice has that number or vendor.' : 'No other invoices from the weeks around this order.') + '</div>'
      : '';
    if (_esc) {
      // Escritorio (Axel, 2026-12-20, lámina B con la cabecera nueva:
      // "Ok, así está bien"; el teléfono se queda como está). Arriba,
      // como la cabecera de una orden: atrás en cristal, logo, "Add
      // invoices" y la búsqueda en cristal. Las tarjetas, las de Sent.
      // Abajo, fijo en Liquid Glass como Resend: cuántas, cuánto, Clear
      // y "Link to CT-0244" — antes el botón se iba al final de la lista,
      // gris tenue, y había que bajar para encontrarlo.
      const filaEsc = (f) => {
        const sel = _anadir.sel.has(f.id);
        const tag = estadoFactura(f).replace(/^<span /, '<i ').replace(/<\/span>$/, '</i>');
        return '<button type="button" class="m-hcard m-hcard-u m-enl-pick' + (sel ? ' sel' : '') + '" data-pick="' + esc(f.id) + '" aria-pressed="' + sel + '">' +
          '<i class="ti ' + (sel ? 'ti-circle-check-filled' : 'ti-circle') + ' m-enl-ck" aria-hidden="true"></i>' +
          logo(f.vendor) +
          '<span class="m-hcard-l"><span class="m-hcard-v">' + esc(corto(f.vendor)) + (f.numero ? ' #' + esc(f.numero) : '') + '</span>' +
            '<span class="m-hcard-m">' + esc(diaFactura(f.fecha) || '') + '</span></span>' +
          '<span class="m-hcard-r m-hcard-ru">' +
            (veDinero() ? '<span class="m-hcard-a">' + money(f.total) + '</span>' : '') +
            '<span class="m-hcard-q">' + f.lineas + (f.lineas === 1 ? ' line' : ' lines') + '</span>' +
            tag +
          '</span>' +
        '</button>';
      };
      const nada = !_anadir.sel.size;
      host.innerHTML =
        '<div class="m-hdk-cab m-anad-cab">' +
          '<button type="button" class="dki-cr m-anad-atras" id="mhAnX" aria-label="Back to the order"><i class="ti ti-chevron-left" aria-hidden="true"></i></button>' +
          logo(o.vendor) +
          '<div class="m-hdk-t"><b>Add invoices</b><span>' +
            esc([o.po ? 'PO ' + o.po : '', o.vendor].filter(Boolean).join(' \u00b7 ') + ' \u00b7 tick every invoice that came with it.' + sigue) +
          '</span></div>' +
          '<label class="dki-cr m-anad-busca"><i class="ti ti-search" aria-hidden="true"></i>' +
            '<input type="search" id="mhInvQ" placeholder="Invoice number or vendor" autocomplete="off" value="' + esc(_anadir.q) + '"></label>' +
        '</div>' +
        (libres.length ? '<div class="m-lab">Not on an order</div>' + libres.map(filaEsc).join('') : '') +
        (otras.length ? '<div class="m-lab">On another order \u00b7 ticking moves it here</div>' + otras.map(filaEsc).join('') : '') +
        vacio +
        '<div class="dks-pie m-anad-pie">' +
          '<div class="m-anad-sum">' + resumenEsc(o) + '</div>' +
          '<div class="dks-ext"><button type="button" class="dki-cr" id="mhClr"' + (nada ? ' disabled' : '') + '>Clear</button></div>' +
          '<div class="m-hacc"><button type="button" id="mhLink"' + (nada ? ' disabled' : '') + '>' + botonEsc(o) + '</button></div>' +
        '</div>';
    } else {
    host.innerHTML =
      (enBanda ? '' : cab({ volverA: o.vendor, titulo: 'Add invoices' })) +
      '<div class="m-inv-bar2 m-det-fijo"><label class="m-searchbar on m-vidrio m-hfind">' +
        '<i class="ti ti-search" aria-hidden="true"></i>' +
        '<input type="search" id="mhInvQ" placeholder="Invoice number or vendor\u2026" aria-label="Invoice number or vendor" autocomplete="off" value="' + esc(_anadir.q) + '">' +
        equisBusca('mhInvQX') +
      '</label></div>' +
      '<div class="m-enl-nota">Tick every invoice that came with <b>' + esc(o.po || o.vendor) + '</b>.' + sigue + '</div>' +
      (libres.length ? '<div class="m-lab">Not on an order</div>' + libres.map(fila_).join('') : '') +
      (otras.length ? '<div class="m-lab">On another order \u00b7 ticking moves it here</div>' + otras.map(fila_).join('') : '') +
      vacio +
      '<div class="m-tx-hueco"></div>' +
      '<button type="button" class="m-set-save" id="mhLink"' + (_anadir.sel.size ? '' : ' disabled') + '>' + esc(textoBoton(o)) + '</button>';
    }

    const volver = () => { _anadir = null; pintar(host); };
    if (!_esc) volverCon(host, volver);
    const x = host.querySelector('#mhAnX');
    if (x) x.onclick = volver;
    const fijo = host.querySelector(':scope > .m-det-fijo');
    if (fijo && !_esc && window.BarStockBandDock && window.BarStockBandDock.fijar) window.BarStockBandDock.fijar(fijo);

    const inp = host.querySelector('#mhInvQ');
    const buscar = (txt) => {
      _anadir.q = txt;
      pintarAnadir(host);
      const n = host.querySelector('#mhInvQ');
      if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
    };
    if (inp) inp.oninput = () => buscar(inp.value);
    // Sólo en el teléfono: el buscador del escritorio no la lleva.
    const equis = host.querySelector('#mhInvQX');
    if (equis) equis.onclick = () => buscar('');
    const ir = host.querySelector('#mhLink');
    // Marcar no repinta: se cambia la fila y el botón en su sitio, para
    // que la lista no salte bajo el dedo.
    host.querySelectorAll('[data-pick]').forEach(b => {
      b.onclick = () => {
        const id = b.dataset.pick;
        const sel = !_anadir.sel.has(id);
        if (sel) _anadir.sel.add(id); else _anadir.sel.delete(id);
        b.classList.toggle('sel', sel);
        b.setAttribute('aria-pressed', String(sel));
        const ck = b.querySelector('.m-enl-ck');
        if (ck) ck.className = 'ti ' + (sel ? 'ti-circle-check-filled' : 'ti-circle') + ' m-enl-ck';
        if (ir) {
          if (_esc) ir.innerHTML = botonEsc(o); else ir.textContent = textoBoton(o);
          ir.disabled = !_anadir.sel.size;
        }
        const sum = host.querySelector('.m-anad-sum');
        if (sum) sum.innerHTML = resumenEsc(o);
        const clr = host.querySelector('#mhClr');
        if (clr) clr.disabled = !_anadir.sel.size;
      };
    });
    const clr = host.querySelector('#mhClr');
    if (clr) clr.onclick = () => { _anadir.sel.clear(); pintarAnadir(host); };
    if (ir) ir.onclick = async () => {
      const ids = [..._anadir.sel];
      if (!ids.length) return;
      ir.disabled = true;
      ir.textContent = 'Linking\u2026';
      try {
        await enlazarYReleer(host, ids.map(f => ({ factura: f, orden: o.id })),
          'Linked ' + ids.length + (ids.length === 1 ? ' invoice' : ' invoices') + ' to ' + (o.po || o.vendor) + '.');
      } catch (e) {
        ir.disabled = false;
        if (_esc) ir.innerHTML = botonEsc(o); else ir.textContent = textoBoton(o);
        fallo('Could not link', e);
      }
    };
  }

  // ── El cajón de filtros ──────────────────────────────────────────
  //
  // Misma forma que el de Inventory: una hoja desde abajo con las
  // opciones en pastillas. No se inventa otro patrón — con dos, el día
  // que uno cambie el otro se queda viejo.
  function cajon(host, cuenta) {
    const NOMBRE = { all: 'All', short: 'Short', waiting: 'Waiting' };
    const PIE = {
      all: 'Every order this cycle and before.',
      short: 'Something you ordered never arrived.',
      waiting: 'No invoice has come through yet.'
    };

    const hoja_ = document.createElement('div');
    hoja_.className = 'm-sheet';
    // El id no es decoración: las reglas de la hoja se apoyan en él
    // para ganarle en especificidad al radio de app.css.
    hoja_.id = 'mSheet';
    hoja_.innerHTML =
      '<div class="m-sheet-bg"></div>' +
      '<div class="m-sheet-box" role="dialog" aria-label="Filters">' +
        '<div class="m-sheet-grip"></div>' +
        '<div class="m-sheet-t">Show</div>' +
        ['all', 'short', 'waiting'].map(id =>
          '<button type="button" class="m-sheet-op' + (_filtro === id ? ' on' : '') + '" ' +
            'data-f="' + id + '">' +
            '<span>' + NOMBRE[id] + ' &middot; ' + cuenta[id] + '<br>' +
            '<small>' + PIE[id] + '</small></span>' +
            (_filtro === id ? '<i class="ti ti-check" aria-hidden="true"></i>' : '') +
          '</button>').join('') +
      '</div>';
    document.body.appendChild(hoja_);
    // El asa de arriba dice "arrastrame para cerrar". Que lo diga
    // de verdad, y que el fondo no se mueva mientras tanto.
    if (window.BarStockSheet) window.BarStockSheet.enganchar(hoja_, () => hoja_.remove());

    const cerrar = () => hoja_.remove();
    hoja_.querySelector('.m-sheet-bg').onclick = cerrar;
    hoja_.querySelectorAll('[data-f]').forEach(b => {
      b.onclick = () => { _filtro = b.dataset.f; cerrar(); pintarLista(host); };
    });
  }

  // ── Reenviar y reabrir ───────────────────────────────────────────────
  //
  // Aquí y no en Órdenes. Una orden colocada DESAPARECE de Órdenes —sus
  // líneas dejan de estar pendientes—, así que éste es el único sitio
  // donde esa orden existe para poder tocarla.
  //
  // Sólo si sigue en `state.orderHistory`. Esa lista es la que carga el
  // escritorio desde la nube y la que tiene las líneas con la forma que
  // necesita el correo; las de esta pantalla vienen de otra consulta y
  // están cruzadas contra facturas, que es otra cosa.

  let _confirmando = false;   // el Reopen pide un segundo toque
  let _vuelve = false;        // Cancel: los botones entran animados, una vez
  let _trabajando = '';       // '' | 'enviar' | 'reabrir'

  function laDelEscritorio(id) {
    const h = (window.state && window.state.orderHistory) || [];
    return h.find(x => String(x.id) === String(id)) || null;
  }

  // `abajo`: los botones van fijos donde Done (el detalle con su nombre
  // en la banda), en un bloque con id (#mhAcc) que la regla de lo fijo
  // de mobile-app.css reconoce. Ocupado y confirmando van en el MISMO
  // sitio: el aviso de Reopen crece hacia arriba desde ahí, y Cancel /
  // Delete and reopen quedan donde estaban Resend / Reopen.
  function acciones(o, abajo) {
    const id = abajo ? ' id="mhAcc"' : '';
    if (!laDelEscritorio(o.appId)) {
      // Órdenes viejas que ya no están cargadas. Decirlo es mejor que
      // dos botones que fallarían al pulsarlos.
      return '<div class="m-hacc-no">This order is older than what the app keeps ' +
             'loaded. Resend it from a computer.</div>';
    }
    if (_trabajando) {
      return '<div class="m-hacc"' + id + '><div class="m-hacc-busy">' +
        (_trabajando === 'enviar' ? 'Building the PDF and sending…' : 'Reopening…') +
        '</div></div>';
    }
    if (_confirmando) {
      return '<div class="m-hacc-conf"' + id + '>' +
        '<b>Reopen deletes this order.</b> Its lines come back to Ordering ' +
        'and the vendor keeps whatever you already sent them.' +
        '<div class="m-hacc"><button type="button" id="mhNo">Cancel</button>' +
        '<button type="button" id="mhSi" class="mal">Delete and reopen</button></div></div>';
    }
    // `vuelve` sólo en el pintado que sigue a Cancel: la animación es la
    // de deshacer el aviso, no la de entrar al detalle.
    const vuelve = abajo && _vuelve ? ' vuelve' : '';
    _vuelve = false;
    // LOOP no recibe correo: su orden se sube a su web como CSV. En el
    // teléfono, Resend le mandaba un correo que nadie lee (Axel,
    // 2026-12-05, lámina "three visible errors", 1B): en su sitio, bajar
    // el CSV, el mismo re-export de siempre. En el escritorio Resend abre
    // la revisión, que en LOOP ya baja el CSV: allí no cambia nada. Mismo
    // id, para que lleve el cristal azul de Done.
    const csv = !_esc && esCsv(o);
    return '<div class="m-hacc' + vuelve + '"' + id + '>' +
      (csv
        ? '<button type="button" id="mhRe" data-csv="1"><i class="ti ti-download" aria-hidden="true"></i> Download CSV</button>'
        : '<button type="button" id="mhRe">Resend</button>') +
      (abajo
        ? '<button type="button" id="mhAbrir" class="mal" aria-label="Reopen">' +
            '<i class="ti ti-arrow-back-up" aria-hidden="true"></i></button>'
        : '<button type="button" id="mhAbrir" class="mal">Reopen</button>') +
      '</div>';
  }

  // La regla del re-export (reExportHistoryOrder): CSV si la orden se
  // guardó como export de LOOP.
  function esCsv(o) {
    const h = laDelEscritorio(o.appId);
    return !!h && h.exportType === 'loop_csv';
  }

  function engancharAcciones(host, o) {
    const avisar = (t) => { if (window.BarStockToast) window.BarStockToast.show(t); };
    const re = host.querySelector('#mhRe');
    const ab = host.querySelector('#mhAbrir');
    const no = host.querySelector('#mhNo');
    const si = host.querySelector('#mhSi');

    if (ab) ab.onclick = () => { _confirmando = true; pintar(host); };
    if (no) no.onclick = () => { _confirmando = false; _vuelve = true; pintar(host); };

    // En el escritorio Resend abre la revisión de "Review and send" con
    // esta orden (desk-orders), para mandarla a quien sea; en el teléfono,
    // al correo guardado del proveedor, como siempre.
    if (re && re.dataset.csv) re.onclick = () => {
      const h = laDelEscritorio(o.appId);
      if (!h || typeof window.reExportHistoryOrder !== 'function') {
        return avisar('The CSV export is not available right now.');
      }
      window.reExportHistoryOrder(h.id);
    };
    else if (re && _esc && _esc.reenviar) re.onclick = () => _esc.reenviar(laDelEscritorio(o.appId), o);
    else if (re) re.onclick = async () => {
      const orden = laDelEscritorio(o.appId);
      const M = window.BarStockMobileOrders;
      if (!orden || !M || typeof M.enviarCorreo !== 'function') {
        return avisar('The order mailer is not available right now.');
      }
      let para = [];
      try {
        if (window.BarStockVendorDefaults) {
          const d = await window.BarStockVendorDefaults.getDefaults(orden.vendor);
          para = String((d && d.vendor_email) || '').split(',')
            .map(x => x.trim()).filter(Boolean);
        }
      } catch (e) {}
      if (!para.length) {
        return avisar('No saved address for ' + orden.vendor + '. Add one in Settings.');
      }

      _trabajando = 'enviar';
      pintar(host);
      try {
        const fueron = await M.enviarCorreo(orden, para);
        avisar(orden.vendor + ' order sent again to ' + fueron.join(', '));
      } catch (e) {
        avisar('It did not go out: ' + (e && e.message ? e.message : String(e)));
        console.error('[history] reenviar falló', e);
      }
      _trabajando = '';
      pintar(host);
    };

    if (si) si.onclick = async () => {
      const orden = laDelEscritorio(o.appId);
      if (typeof window.deleteOrderFromSupabase !== 'function') {
        return avisar('Not connected right now. Try again in a moment.');
      }
      _trabajando = 'reabrir';
      _confirmando = false;
      pintar(host);
      try {
        // Con el id de la APP: la función consulta por `app_order_id`.
        await window.deleteOrderFromSupabase(o.appId);
        // Devolver lo que esta orden apuntó como pedido, o Par
        // Intelligence seguiría creyendo que esas botellas se pidieron.
        // Envuelto, y comprobando que la función exista. La orden YA
        // está borrada a estas alturas: si esto lanzara, el `catch` de
        // abajo diría "no se pudo reabrir" sobre una orden que sí se
        // reabrió. Es el mismo fallo que tuvimos con el correo.
        try {
          const PI = window.BarStockParIntelligence;
          if (orden && PI && typeof PI.reverseSnapshotOrdered === 'function') {
            Promise.resolve(PI.reverseSnapshotOrdered(orden))
              .catch(e => console.warn('[ParIntelligence] reverse', e));
          }
        } catch (e) { console.warn('[ParIntelligence] reverse', e); }
        if (typeof window.loadOrdersFromCloud === 'function') {
          await window.loadOrdersFromCloud();
        }
        _trabajando = '';
        _orden = null;
        _datos = null;           // la lista se relee: esta orden ya no está
        avisar((orden ? orden.vendor : 'The') + ' order reopened · its lines are back in Ordering');
        await montar(host);
        if (window.BarStockMobileOrders) window.BarStockMobileOrders.refresh();
      } catch (e) {
        _trabajando = '';
        pintar(host);
        avisar('Could not reopen it: ' + (e && e.message ? e.message : String(e)));
        console.error('[history] reabrir falló', e);
      }
    };
  }

  function pintar(host) {
    if (_esc) return pintarEsc();
    if (!host) return;
    if (_orden) pintarDetalle(host); else pintarLista(host);
  }

  // ── En el escritorio: la lista y la orden a la vez ──────────────────
  //
  // Lo que elige, busca o reabre aquí llama a pintar(host) con su propio
  // sitio; en el escritorio pinta los dos. Sin orden elegida (al entrar,
  // o la elegida se reabrió), la primera de lo que se ve.
  function pintarEsc() {
    if (!_esc) return;
    if (!_datos) return;
    pintarLista(_esc.lista);
    const vis = _esc.visibles || [];
    if (!_orden && vis.length) { _orden = vis[0]; pintarLista(_esc.lista); }
    if (_orden) pintarDetalle(_esc.detalle);
    else _esc.detalle.innerHTML = '<div class="m-hsub">' +
      (_datos.ordenes.length ? 'No order matches.' : 'Orders you place show up here with what actually arrived against them.') + '</div>';
    if (_esc.alCambiar) _esc.alCambiar({ orden: _orden, cuenta: _cuenta });
  }

  // `aviso` lo pasa el contenedor de Orders. Hay que llamarlo cada vez
  // que esta sección CAMBIA DE NIVEL —abre o cierra un detalle— porque
  // es lo único que hace que el marco de arriba se entere.
  //
  // Sin esto, el detalle se pintaba dentro y el segmentado seguía
  // puesto encima: dos salidas compitiendo, una que te saca del
  // detalle y otra que te manda a otra sección.
  let _aviso = null;
  const cambioDeNivel = () => { if (_aviso) _aviso(); };

  async function montar(host, aviso) {
    if (typeof aviso === 'function') _aviso = aviso;
    // Sin título propio: lo pone el contenedor.
    host.innerHTML = '<div class="m-hsub">Reading orders…</div>';
    try {
      await cargar();
      pintar(host);
    } catch (e) {
      host.innerHTML = '<div class="m-hsub">' + esc(String(e.message || e)) + '</div>';
    }
  }

  // ── Ya no es una pantalla, es una SECCIÓN de Orders ──────────────
  //
  // El contenedor le pasa un `host` propio —un div dentro de la
  // pantalla de Orders— y esta pantalla sigue pintando `innerHTML`
  // sobre él exactamente igual que antes. No se entera de la mudanza.
  //
  // Lo que sí tiene que exponer es su estado de navegación: el
  // contenedor necesita saber si está en un detalle para esconder el
  // segmentado, y poder cerrarlo desde el gesto del borde.
  // El escritorio (desk-sent.js). `abrirEscritorio` lee y pinta; los
  // demás cambian lo que se ve sin volver a leer.
  async function abrirEscritorio(o) {
    _esc = o || {};
    _orden = null; _anadir = null; _confirmando = false; _trabajando = '';
    _datos = null;
    _esc.lista.innerHTML = '';
    // Releer sin perder la orden que se miraba (`elegir`, su id de
    // vendor_orders): si ya no está (se borró), la primera.
    // Si la lectura falla, montar() la repite y dice qué pasó.
    if (_esc.elegir) {
      const quiere = String(_esc.elegir);
      try { await cargar(); } catch (e) { _datos = null; }
      if (_datos) { _orden = _datos.ordenes.find(x => x.id === quiere) || null; pintarEsc(); return; }
    }
    return montar(_esc.detalle);
  }
  function cerrarEscritorio() { _esc = null; _orden = null; _prov = ''; _busca = ''; _filtro = 'all'; _abiertos = null; }
  function verEscritorio(c) {
    if (!c) return;
    if ('busca' in c) { _busca = String(c.busca || ''); if (!_busca.trim()) _abiertos = null; }
    if ('filtro' in c) _filtro = c.filtro || 'all';
    if ('prov' in c) _prov = c.prov || '';
    pintarEsc();
  }

  window.BarStockMobileHistory = {
    veDinero,
    // La etiqueta de enlace (.m-enl): Invoices pinta las suyas con ésta.
    etiquetaEnlace: etiqueta_,
    abrirEscritorio, cerrarEscritorio, verEscritorio,
    // Lo que el header del escritorio necesita: las cuentas de los
    // filtros, los proveedores y la orden abierta (con su `appId`).
    estadoEscritorio: () => ({
      cuenta: _cuenta, filtro: _filtro, busca: _busca, prov: _prov, orden: _orden,
      proveedores: _datos ? [...new Set(_datos.ordenes.map(o => o.vendor).filter(Boolean))].sort() : [],
      cargado: !!_datos
    }),
    // Lo de la orden en el escritorio de antes (state.orderHistory), por
    // su id: Resend/JPG/⋯ trabajan sobre ella.
    laDelEscritorio,
    montar,
    enDetalle: () => !!_orden,
    // Desde "Add invoices", atrás vuelve a la orden, no a la lista.
    cerrarDetalle(host) {
      if (_anadir) { _anadir = null; pintar(host); return; }
      _orden = null; pintar(host); cambioDeNivel();
    },
    // Volver a entrar arranca siempre en la lista: caer dentro de la
    // orden que miraste ayer desorienta.
    reiniciar() { _orden = null; _anadir = null; },
    // Invoices dice a qué orden va cada factura con lo MISMO que Sent
    // (facturasPorOrden sobre este reparto): si hace poco que se leyó y es
    // de esta locación, sin volver a leer; si no, como al abrir Sent.
    async reparto() {
      const locId = await locationId();
      if (!_datos || _datos.locId !== locId || !_datos.porFactura || Date.now() - (_datos.cuando || 0) > 10 * 60000) await cargar();
      return _datos;
    },
    // Un enlace cambiado desde Invoices: lo de aquí ya no vale.
    olvidar() { if (_datos) _datos.cuando = 0; }
  };

  // Sin `register`: desde que vive dentro de Orders, no es una
  // pantalla del armazón. Quien la pinta es `mobile-orders.js`.
})();
