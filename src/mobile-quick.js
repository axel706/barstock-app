(() => {
  if (window.BarStockMobileQuick) return;

  // ── Quick order en el teléfono ───────────────────────────────────────
  //
  // El escritorio tiene un diálogo: una rejilla de cinco columnas, un
  // `datalist` para buscar el producto y dos campos de fecha. En un
  // iPhone eso no se usa — el `datalist` sale como un desplegable de
  // tres líneas y la rejilla se parte—. Así que la FORMA es nueva.
  //
  // Lo que NO es nuevo es nada de lo demás:
  //
  //   · la entrada que acaba en la nube la arma
  //     `BarStockQuickOrder.construirEntrada`
  //   · guardarla la guarda `BarStockQuickOrder.save`
  //   · y enviarla la envía la pantalla de revisión de Orders, con sus
  //     destinatarios, su PDF y sus tres pasos
  //
  // Por eso aquí no hay ni un `fetch` ni un `persistOrder`: esta
  // pantalla sólo arma un borrador y lo entrega.
  //
  // ── Lo que cambia según el proveedor ─────────────────────────────────
  //
  // LOOP no se pide por correo: se sube un CSV a su portal. Así que
  // para LOOP esto es un registro —"Save to history"— y para todos los
  // demás es una orden de verdad que sale por email igual que una del
  // ciclo, y entonces pasa por la revisión. La regla vive en
  // `BarStockQuickOrder.porCorreo`, no aquí.

  const M = () => window.BarStockMobile;
  const Q = () => window.BarStockQuickOrder;
  const O = () => window.BarStockMobileOrders;
  const hay = (f) => typeof window[f] === 'function';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }
  const num = (v) => {
    const n = Number(String(v == null ? '' : v).replace(/[^0-9.\-]/g, ''));
    return Number.isFinite(n) ? n : 0;
  };
  const n2 = (v) => {
    const n = num(v);
    return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
  };
  const money = (v) => hay('fmtMoney') ? window.fmtMoney(num(v))
    : '$' + num(v).toFixed(2);
  // Sin el permiso "Money" (Axel, 2026-12-03, lámina A: "solo botellas en
  // la orden"), el total va en botellas y cada línea dice su precio por
  // botella, no su importe. Sin el candado cargado, sí ve dinero. La usa
  // también Q-O del escritorio (desk-quick.js).
  function veDinero() {
    const g = window.BarStockGuest;
    return !g || !g.puede || g.puede('ver_dinero');
  }

  const master = () => (window.state && Array.isArray(window.state.master))
    ? window.state.master : [];

  const proveedores = () => {
    const q = Q();
    if (q && typeof q.vendors === 'function') {
      const l = q.vendors();
      if (Array.isArray(l) && l.length) return l;
    }
    return hay('getVendorsWithUnknown') ? window.getVendorsWithUnknown() : ['LOOP'];
  };

  const porCorreo = (v) => {
    const q = Q();
    if (q && typeof q.porCorreo === 'function') return q.porCorreo(v);
    // Mismo reparto que `construirEntrada`, por si el módulo del
    // escritorio no cargó. Nunca debería hacer falta.
    return String(v || '').toUpperCase() !== 'LOOP';
  };

  // ── Estado ───────────────────────────────────────────────────────────

  let _vendor = '';
  let _items = [];          // las líneas del borrador
  let _cuando = null;       // Date puesto a mano · null = ahora
  let _nota = '';
  let _abierto = false;     // ¿está desplegado el "Change"?
  let _busca = '';
  let _elegido = null;      // la fila del catálogo elegida
  let _guardando = false;
  let _fallo = '';
  let _hecho = null;        // { vendor, botellas, total } tras guardar
  let _host = null;
  // Las líneas de la lista de compras de las que salió este borrador
  // (precargar): nombre del producto → id de la línea. Al guardar, las
  // que sigan en el borrador pasan a "Ordered". Cambiar de proveedor
  // vacía el borrador y con él esto.
  let _deLista = null;

  const repintar = () => pintar(_host);

  const cuando = () => _cuando || new Date();
  const esHoy = () => {
    const d = cuando(), h = new Date();
    return d.toDateString() === h.toDateString();
  };
  const reloj = () => cuando().toLocaleTimeString('en-US',
    { hour: 'numeric', minute: '2-digit' });
  const dia = () => esHoy() ? 'Today'
    : cuando().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  const botellas = () => _items.reduce((s, r) => s + num(r.qty), 0);
  const total = () => _items.reduce((s, r) => s + num(r.qty) * num(r.value), 0);

  function limpiar() {
    _deLista = null;
    _llegada = undefined;
    _momento = null;
    _items = [];
    _elegido = null;
    _busca = '';
    _cuando = null;
    _nota = '';
    _abierto = false;
    _fallo = '';
  }

  // ── El catálogo ──────────────────────────────────────────────────────
  //
  // Se busca sobre TODO el catálogo de la locación, no sólo el del
  // proveedor elegido (Axel, 2026-12-21, lámina "Quick order · always
  // there, any vendor", B): en un store run se compra de todo, y la orden
  // va igual a UN proveedor, el elegido. Primero lo del elegido —casi
  // todo un quick order sigue siendo suyo— y debajo "Other vendors".
  // Sin texto no se enseña nada: la lista entera son cientos de botellas
  // y desplazarla con el pulgar es peor que teclear tres letras.
  const esDelElegido = (r) => String(r.vendor || '').toUpperCase() === String(_vendor || '').toUpperCase();
  function resultados() {
    const t = _busca.trim().toLowerCase();
    if (t.length < 2) return [];
    const hallados = master()
      .filter(r => r && r.item)
      .filter(r => String(r.item || '').toLowerCase().includes(t) ||
                   String(r.code || '').toLowerCase().includes(t));
    const porNombre = (a, b) => String(a.item).localeCompare(String(b.item));
    return hallados.filter(esDelElegido).sort(porNombre)
      .concat(hallados.filter(r => !esDelElegido(r)).sort(porNombre))
      .slice(0, 10);
  }

  // Cambiar de proveedor ya NO vacía las líneas: pasan al nuevo. Antes una
  // orden sólo podía llevar productos de su proveedor y cambiarlo era
  // empezar otra; ahora el proveedor es a quién va la orden, y lo que ya
  // apuntaste se queda (lámina "Quick order · always there, any vendor").
  // Cada línea lleva el proveedor de la orden (linea()), así que se
  // reescribe en todas.
  function cambiarVendor(v) {
    if (!v || v === _vendor) return;
    _vendor = v;
    _items.forEach(x => { x.vendor = v; });
    _elegido = null; _busca = ''; _fallo = '';
  }

  function agregar() {
    const cant = num((_host && _host.querySelector('#mqQty') || {}).value);
    const precioEscrito = String((_host && _host.querySelector('#mqPrice') || {}).value || '').trim();

    if (!_elegido) return avisar('Pick a bottle first.');
    if (cant <= 0) return avisar('How many did you get?');

    const precio = precioEscrito !== '' ? num(precioEscrito) : num(_elegido.value);
    _items.push(linea(_elegido, cant, precio));

    _elegido = null;
    _busca = '';
    _fallo = '';
    repintar();
  }

  // La MISMA forma de línea que `addItem` del escritorio. `toOrder` y
  // `orderOverride` llevan los dos la cantidad a propósito:
  // `getEffectiveOrder` sólo mira `orderOverride` en los proveedores que
  // admiten ajuste manual, así que con uno solo de los dos la cantidad se
  // perdería en los demás. Una sola función: la usan agregar(),
  // precargar() y Quick order del escritorio (desk-quick.js).
  function linea(r, cant, precio) {
    return {
      code: String(r.code || '').trim(),
      item: String(r.item || ''),
      vendor: _vendor,
      onHand: Math.max(0, num(r.onHand)),
      suggested: Math.max(0, num(r.suggested)),
      value: Math.max(0, precio == null ? num(r.value) : num(precio)),
      qty: cant, toOrder: cant, orderOverride: cant, finalOrder: cant,
      quickOrder: true
    };
  }
  // La cantidad de una línea, en sus cuatro campos a la vez (ver linea()).
  function ponerCantidad(x, cant) {
    x.qty = x.toOrder = x.orderOverride = x.finalOrder = Math.max(0, num(cant));
  }

  function avisar(t) {
    if (window.BarStockToast) window.BarStockToast.show(t);
  }

  // ── Entregar el borrador ─────────────────────────────────────────────

  // LOOP: se guarda y se acabó. Se llama al `save` del escritorio con
  // los datos por parámetro — la misma función, con sus avisos de
  // validación y su registro.
  async function guardar() {
    if (_guardando || !_items.length) return;
    const q = Q();
    if (!q || typeof q.save !== 'function') return avisar('Not available right now.');

    _guardando = true; _fallo = '';
    repintar();
    try {
      const r = await q.save({
        vendor: _vendor,
        when: _momento || cuando(),
        note: _nota.trim() || 'Quick Order',
        items: _items.slice(),
        arrivesAt: _llegada
      });
      const e = (r && r.entrada) || null;
      _hecho = {
        vendor: _vendor,
        botellas: e ? num(e.totalUnits) : botellas(),
        total: e ? num(e.subtotal) : total(),
        deLista: !!_deLista
      };
      if (e) { const aviso = await marcarLista(e.id, _items); if (aviso) _hecho.avisoLista = aviso; }
      limpiar();
    } catch (err) {
      // Se dice, y el borrador se QUEDA. Vaciarlo tras un fallo de red
      // obliga a teclearlo todo otra vez de pie en una tienda.
      _fallo = (err && err.message) ? err.message : String(err);
      console.error('[quick] no se pudo guardar', err);
    } finally {
      _guardando = false;
      repintar();
    }
  }

  // ── Las líneas de To buy, a "Ordered" ──────────────────────────────
  // Una sola función para los dos caminos que colocan un borrador que
  // salió de la lista: el guardado de LOOP de aquí y la revisión de
  // Orders (mobile-orders.colocar, que la llama con trasColocar; antes
  // ése no las marcaba y lo pedido seguía "To buy"). La orden YA existe:
  // si marcar falla se devuelve el aviso, porque las líneas seguirían por
  // comprar y alguien las compraría dos veces.
  async function marcarLista(ordenId, items) {
    if (!_deLista || !ordenId) return '';
    const lineas = (items || []).filter(x => _deLista.has(x.item))
      .map(x => ({ id: _deLista.get(x.item), qty: num(x.finalOrder != null ? x.finalOrder : x.qty) }));
    if (!lineas.length) return '';
    const SL = window.BarStockShoppingList;
    const g = window.BarStockGuest;
    const por = (g && g.nombre && g.nombre()) || '';
    const m = SL && SL.marcarPedidas ? await SL.marcarPedidas(lineas, ordenId, por) : { ok: false, error: 'Not loaded.' };
    return m.ok ? '' : 'Saved, but the To buy list was not updated (' + (m.error || 'unknown error') + '). Remove those lines by hand so nobody buys them twice.';
  }
  // La revisión de Orders acaba de guardar la orden (con sus líneas, las
  // que de verdad se pidieron): marca las de la lista. → '' o el aviso.
  function trasColocar(orden) {
    return marcarLista(orden && orden.id, orden && Array.isArray(orden.items) ? orden.items : _items);
  }

  // El resto de proveedores: a la revisión de Orders. Allí viven los
  // destinatarios, el PDF y los tres pasos. No se duplica aquí.
  function revisar() {
    if (!_items.length) return;
    const o = O();
    if (!o || typeof o.revisarBorrador !== 'function') {
      return avisar('Orders are not ready yet. Try again in a moment.');
    }
    o.revisarBorrador({
      nombre: _vendor,
      filas: _items.slice(),
      nota: _nota.trim() || 'Quick Order',
      llegada: _llegada
    });
  }

  // ── ¿Al LIVE ya? ─────────────────────────────────────────────────────
  //
  // Axel, 2026-11-11, opción A: antes de guardar o de pasar a revisión,
  // una hoja pregunta si lo de este quick order ya está en la bodega.
  //   Sí → cuenta en el LIVE desde la hora del pedido (casi siempre LOOP:
  //        ya lo trae él, o un proveedor de emergencia).
  //   No → cuenta desde la siguiente entrega de su proveedor (Settings →
  //        Delivery). Si se coloca el jueves por la tarde y Wine Merchant
  //        ya entregó, llega el jueves siguiente, en el ciclo siguiente.
  // Una pregunta y no un interruptor: sin responder no se guarda, así que
  // no se puede olvidar. Cada respuesta dice desde cuándo cuenta.
  //
  // Sin horario para el proveedor, el "No" no se ofrece: no hay
  // siguiente entrega que decir, y una llegada inventada sería peor.
  let _llegada;   // la respuesta: ISO de la llegada
  // El momento del pedido, fijado al preguntar. Sin cambiar la hora,
  // cuando() es "ahora" y se leía dos veces (en la pregunta y al
  // guardar), con milésimas de diferencia: el "sí" no coincidía con la
  // hora del pedido. Lo encontró tools/test-quick-movil.js.
  let _momento = null;

  function cerrarPregunta() {
    const h = document.getElementById('mSheet');
    if (h) h.remove();
  }

  async function preguntarLive(seguir) {
    if (_guardando || !_items.length) return;
    const VD = window.BarStockVendorDelivery;
    const ya = cuando();
    _momento = ya;
    let siguiente = null;
    try { siguiente = VD && VD.llegadaDe ? await VD.llegadaDe(_vendor, ya) : null; }
    catch (e) { siguiente = null; }
    const fecha = (iso) => VD && VD.fecha ? VD.fecha(iso) : String(iso);

    cerrarPregunta();
    const h = document.createElement('div');
    h.className = 'm-sheet';
    // El id de todas las hojas del teléfono: las reglas que ganan el
    // radio de 999px de app.css se apoyan en él.
    h.id = 'mSheet';
    h.innerHTML =
      '<div class="m-sheet-bg"></div>' +
      '<div class="m-sheet-box m-ql-hoja" role="dialog" aria-label="Add to Live now?">' +
        '<div class="m-sheet-grip"></div>' +
        '<div class="m-ql-t">Add to Live now?</div>' +
        '<div class="m-ql-p">' + n2(botellas()) + ' bottle' + (botellas() === 1 ? '' : 's') + ' from ' + esc(_vendor) + '.</div>' +
        '<button type="button" class="m-ql-op pri" data-ql="ya">' +
          '<b>Yes, it\u2019s here</b><small>Counts in Live from ' + esc(fecha(ya.toISOString())) + '</small></button>' +
        (siguiente
          ? '<button type="button" class="m-ql-op" data-ql="luego">' +
              '<b>No, it comes with the next delivery</b>' +
              '<small>Counts from ' + esc(_vendor) + '\u2019s next delivery, ' + esc(fecha(siguiente)) + '</small></button>'
          : '<div class="m-ql-op off"><b>No, it comes with the next delivery</b>' +
              '<small>' + esc(_vendor) + ' has no delivery day yet. Set it in Settings \u2192 Delivery.</small></div>') +
      '</div>';
    document.body.appendChild(h);
    if (window.BarStockSheet) window.BarStockSheet.enganchar(h, cerrarPregunta);
    h.querySelector('.m-sheet-bg').onclick = cerrarPregunta;
    h.querySelectorAll('[data-ql]').forEach(b => {
      b.onclick = () => {
        _llegada = b.dataset.ql === 'ya' ? ya.toISOString() : siguiente;
        cerrarPregunta();
        seguir();
      };
    });
  }

  // ── Pintar ───────────────────────────────────────────────────────────

  function pintarHecho(host) {
    const h = _hecho;
    host.innerHTML =
      '<div class="m-rev-ok">' +
        '<div class="m-rev-ok-i"><i class="ti ti-circle-check" aria-hidden="true"></i></div>' +
        '<div class="m-rev-ok-t">Saved · ' + esc(h.vendor) + '</div>' +
        '<div class="m-rev-ok-s">' + n2(h.botellas) + ' bottles' + (veDinero() ? ' · ' + money(h.total) : '') + '</div>' +
        '<div class="m-rev-ok-n">It is in History with the rest of your orders. ' +
          esc(h.vendor) + ' does not take orders by email, so nothing was sent.</div>' +
        (h.avisoLista ? '<div class="m-rev-ok-n m-qk-aviso">' + esc(h.avisoLista) + '</div>' : '') +
        '<button type="button" class="m-rev-go" id="mqDone">Done</button>' +
      '</div>';
    host.querySelector('#mqDone').onclick = () => {
      const deLista = h.deLista;
      _hecho = null;
      // A Sent, que es donde acaba de aparecer. Devolver a Open sería
      // dejarte buscando dónde quedó lo que acabas de apuntar. Si vino
      // de To buy, a To buy: ahí se ven las líneas ya pedidas.
      if (O() && O().abrirSeccion) O().abrirSeccion(deLista ? 'buy' : 'sent');
      else if (M()) M().ir('orders');
    };
  }

  function pintar(host) {
    if (!host) return;
    _host = host;
    if (_hecho) return pintarHecho(host);

    const vs = proveedores();
    if (!_vendor || !vs.includes(_vendor)) _vendor = vs[0] || '';

    const correo = porCorreo(_vendor);
    const res = resultados();
    const cab = (M() && M().cabecera) ? M().cabecera : null;
    const sub = correo
      ? 'Off-cycle. Goes out by email like any other order.'
      : 'Off-cycle. ' + _vendor + ' is a log — nothing gets sent.';
    // Como una subsección de Settings (Axel, 2026-11-18): "Quick order"
    // en la banda y el botón de Time Machine pasa a ser atrás, a Orders.
    // La página empieza con la línea de debajo, sin título grande.
    const enBanda = !!(M() && M().enBanda && M().enBanda('Quick order'));
    if (enBanda && M().alVolverBanda) M().alVolverBanda(() => M().ir('orders'));

    host.innerHTML =
      (enBanda ? '<div class="m-hsub m-set-intro">' + esc(sub) + '</div>'
        : cab ? cab({ volverA: 'Orders', titulo: 'Quick order', sub: esc(sub) }) : '') +

      '<div class="m-sheet-t">Vendor</div>' +
      '<div class="m-chips" id="mqVend">' +
        vs.map(v => '<button type="button" class="m-chip' + (v === _vendor ? ' on' : '') + '"' +
          ' data-qv="' + esc(v) + '">' + esc(v) + '</button>').join('') +
      '</div>' +

      // ── Cuándo, plegado ───────────────────────────────────────────
      //
      // Casi siempre es ahora. En el diálogo del escritorio son dos
      // campos grandes siempre a la vista; aquí es un renglón, y la
      // nota entra en el mismo despliegue porque se cambia igual de
      // poco.
      '<button type="button" class="m-qk-cuando" id="mqWhen">' +
        '<span>' + esc(dia()) + ', ' + esc(reloj()) +
          (_nota.trim() ? ' · ' + esc(_nota.trim()) : '') + '</span>' +
        '<i>' + (_abierto ? 'Done' : 'Change') + '</i>' +
      '</button>' +

      (_abierto ?
        '<div class="m-qk-abre">' +
          '<label class="m-qk-lab" for="mqDate">Date</label>' +
          '<input class="m-qk-campo" id="mqDate" type="date" value="' + esc(fecha()) + '">' +
          '<label class="m-qk-lab" for="mqTime">Time</label>' +
          '<input class="m-qk-campo" id="mqTime" type="time" value="' + esc(hora()) + '">' +
          '<label class="m-qk-lab" for="mqNote">Note</label>' +
          '<input class="m-qk-campo" id="mqNote" type="text" placeholder="Quick Order"' +
            ' value="' + esc(_nota) + '">' +
        '</div>' : '') +

      // ── Añadir una botella ────────────────────────────────────────
      '<div class="m-qk-add">' +
        '<div class="m-qk-add-h">Add a bottle</div>' +

        (_elegido
          ? '<div class="m-qk-elegido">' +
              '<div class="m-qk-elegido-n">' + esc(_elegido.item) + '</div>' +
              '<div class="m-qk-elegido-s">' +
                (_elegido.code ? esc(_elegido.code) + ' · ' : '') +
                n2(_elegido.onHand) + ' on hand' +
                (num(_elegido.value) > 0 ? ' · ' + money(_elegido.value) + ' each' : ' · no price on file') +
              '</div>' +
              '<button type="button" id="mqOtro" aria-label="Pick another bottle">' +
                '<i class="ti ti-x" aria-hidden="true"></i></button>' +
            '</div>'
          : '<input class="m-qk-campo m-qk-busca" id="mqFind" type="search"' +
              ' inputmode="search" autocomplete="off" autocapitalize="off" spellcheck="false"' +
              ' placeholder="Search all products…" value="' + esc(_busca) + '">') +

        '<div id="mqRes">' + listaRes(res) + '</div>' +

        (_elegido ?
          '<div class="m-qk-dos">' +
            '<div class="m-step">' +
              '<button type="button" id="mqLess" aria-label="One less">−</button>' +
              '<input id="mqQty" type="number" inputmode="numeric" step="1" min="0"' +
                ' value="1" aria-label="How many">' +
              '<button type="button" id="mqMore" aria-label="One more">+</button>' +
            '</div>' +
            '<div class="m-money">' +
              '<span>$</span>' +
              '<input class="m-qk-campo" id="mqPrice" type="number" inputmode="decimal"' +
                ' step="0.01" min="0" placeholder="' +
                (num(_elegido.value) > 0 ? n2(_elegido.value) : 'price') +
                '" aria-label="Price each">' +
            '</div>' +
          '</div>' +
          '<button type="button" class="m-qk-go" id="mqAdd">Add</button>'
          : '') +
      '</div>' +

      // ── Lo que llevas ─────────────────────────────────────────────
      (_items.length
        ? '<div class="m-sheet-t">On this order · ' + _items.length + '</div>' +
          '<div class="m-qk-list">' +
            _items.map((r, i) =>
              '<div class="m-qk-l">' +
                '<span class="q">' + n2(r.qty) + '×</span>' +
                '<span class="n">' + esc(r.item) + '</span>' +
                '<span class="v">' + (num(r.value) > 0
                  ? (veDinero() ? money(num(r.value) * num(r.qty)) : money(r.value) + ' each') : 'no price') + '</span>' +
                '<button type="button" class="x" data-quitar="' + i + '"' +
                  ' aria-label="Remove ' + esc(r.item) + '">' +
                  '<i class="ti ti-x" aria-hidden="true"></i></button>' +
              '</div>').join('') +
          '</div>'
        : '<div class="m-qk-vacio">Nothing on it yet.<br>' +
          'Pick the vendor and add what you bought.</div>') +

      (_fallo
        ? '<div class="m-rev-fallo"><b>It was not saved.</b> ' + esc(_fallo) +
          ' Your lines are still here — try again.</div>'
        : '') +

      // ── El pie ────────────────────────────────────────────────────
      //
      // El botón dice lo que PASA, y lo que pasa depende del
      // proveedor. Para los de correo no dice "Place & send": aún no
      // coloca nada, lleva a la revisión, igual que en una orden del
      // ciclo. El "Place & send" está allí, donde sí coloca.
      (_items.length
        ? '<div class="m-qk-pie">' +
            '<div class="m-qk-pie-r">' +
              '<span>' + (veDinero() ? n2(botellas()) + ' bottle' + (botellas() === 1 ? '' : 's') + ' from ' : 'From ') +
                esc(_vendor) + '</span>' +
              '<b>' + (veDinero() ? money(total()) : n2(botellas()) + ' btl') + '</b>' +
            '</div>' +
            // El botón de Done de Running out, en su sitio: fijo justo
            // encima de las pestañas (Axel, 2026-11-18). El hueco deja
            // ver el total por encima de él.
            '<div class="m-tx-hueco" aria-hidden="true"></div>' +
            '<button type="button" id="mqMain"' +
              (_guardando ? ' disabled' : '') + '>' +
              (_guardando ? 'Saving…' : correo ? 'Review and send' : 'Save to history') +
            '</button>' +
          '</div>'
        : '');

    enganchar(host);
  }

  function listaRes(res) {
    if (_elegido || !res.length) {
      return (!_elegido && _busca.trim().length >= 2)
        ? '<div class="m-qk-nada">Nothing matches that.</div>'
        : '';
    }
    // Los del proveedor elegido bajo su nombre y el resto bajo "Other
    // vendors" (resultados() ya viene en ese orden); cada uno dice de
    // qué proveedor suele venir.
    let grupo = null;
    return '<div class="m-qk-res">' + res.map((r, i) => {
      const g = esDelElegido(r) ? 'suyo' : 'otros';
      const cab = g !== grupo
        ? '<div class="m-qk-grupo">' + esc(g === 'suyo' ? _vendor : 'Other vendors') + '</div>' : '';
      grupo = g;
      return cab +
      '<button type="button" data-qr="' + i + '">' +
        '<span class="n">' + esc(r.item) + '</span>' +
        '<span class="s">' + (r.vendor ? '<u>' + esc(r.vendor) + '</u> · ' : '') +
          (r.code ? esc(r.code) + ' · ' : '') +
          (num(r.value) > 0 ? money(r.value) : 'no price') + '</span>' +
      '</button>';
    }).join('') + '</div>';
  }

  // El valor de los dos campos de fecha y hora, en el formato que
  // piden los `input`. Se calculan de `cuando()` para que abrir el
  // despliegue enseñe lo que ya está puesto.
  function fecha() {
    const d = cuando();
    return d.getFullYear() + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' +
      String(d.getDate()).padStart(2, '0');
  }
  function hora() {
    const d = cuando();
    return String(d.getHours()).padStart(2, '0') + ':' +
      String(d.getMinutes()).padStart(2, '0');
  }

  function enganchar(host) {
    if (M() && M().alVolver) M().alVolver(host, () => { if (M()) M().ir('orders'); });

    host.querySelectorAll('[data-qv]').forEach(b => {
      b.onclick = () => {
        if (b.dataset.qv === _vendor) return;
        // Las líneas se quedan y pasan al nuevo (cambiarVendor). Ya no
        // se pregunta: no se pierde nada.
        cambiarVendor(b.dataset.qv);
        repintar();
      };
    });

    const w = host.querySelector('#mqWhen');
    if (w) w.onclick = () => { _abierto = !_abierto; repintar(); };

    const d = host.querySelector('#mqDate');
    const t = host.querySelector('#mqTime');
    const nt = host.querySelector('#mqNote');
    const leerCuando = () => {
      const v = new Date(String((d && d.value) || fecha()) + 'T' +
                         String((t && t.value) || hora()) + ':00');
      if (!Number.isNaN(v.getTime())) _cuando = v;
    };
    if (d) d.onchange = leerCuando;
    if (t) t.onchange = leerCuando;
    // La nota se lee al escribir y NO repinta: repintar en cada letra
    // le quita el foco al campo y el teclado se cierra.
    if (nt) nt.oninput = () => { _nota = nt.value; };

    // El buscador repinta SÓLO la lista de resultados, por lo mismo.
    const f = host.querySelector('#mqFind');
    if (f) f.oninput = () => {
      _busca = f.value;
      const caja = host.querySelector('#mqRes');
      if (caja) { caja.innerHTML = listaRes(resultados()); engancharRes(host); }
    };

    engancharRes(host);

    const otro = host.querySelector('#mqOtro');
    if (otro) otro.onclick = () => { _elegido = null; _busca = ''; repintar(); };

    const q = host.querySelector('#mqQty');
    const mover = (n) => {
      if (!q) return;
      q.value = String(Math.max(0, num(q.value) + n));
    };
    const menos = host.querySelector('#mqLess');
    const mas = host.querySelector('#mqMore');
    if (menos) menos.onclick = () => mover(-1);
    if (mas) mas.onclick = () => mover(1);

    const add = host.querySelector('#mqAdd');
    if (add) add.onclick = agregar;

    host.querySelectorAll('[data-quitar]').forEach(b => {
      b.onclick = () => { _items.splice(Number(b.dataset.quitar), 1); repintar(); };
    });

    const main = host.querySelector('#mqMain');
    if (main) main.onclick = () => preguntarLive(() => porCorreo(_vendor) ? revisar() : guardar());
  }

  function engancharRes(host) {
    const res = resultados();
    host.querySelectorAll('[data-qr]').forEach(b => {
      b.onclick = () => {
        _elegido = res[Number(b.dataset.qr)] || null;
        repintar();
      };
    });
  }

  // ── Registro ─────────────────────────────────────────────────────────

  function registrar() {
    if (!window.BarStockMobile) return;
    window.BarStockMobile.register({
      id: 'quick', icon: 'ti-bolt', label: 'Quick order',
      tab: false, orden: 95,
      mount: pintar,
      // Al volver NO se vacía el borrador. Se entra aquí desde Orders,
      // se va a la revisión y se puede volver: si `show` reiniciara,
      // volver atrás borraría lo que acabas de teclear. Lo vacía
      // `limpiar()`, y lo llama quien sabe que la orden ya existe.
      show: pintar,
      refrescar: pintar,
      // Atrás siempre lleva a Orders: es de donde se entra, y aquí no
      // hay niveles dentro.
      atras(host, hacerlo) {
        if (hacerlo && M()) M().ir('orders');
        return true;
      }
    });
  }

  // ── Desde To buy (fase 4, Axel 2026-11-15, opción A) ────────────────
  //
  // "Order N items" abre esta pantalla ya rellena con la lista, como
  // LOOP: a media semana lo que falta se recoge en LOOP. NO cambia el
  // proveedor de ningún producto: LOOP va sólo en la línea de ESTA
  // orden, como cualquier línea de Quick order (Axel lo preguntó). Aquí
  // se puede cambiar cualquier cosa antes de guardar, y la pregunta del
  // LIVE sale igual que siempre.
  //   filas: [{ id, item, qty }] (las líneas de la lista)
  //   → { ok, faltan: [nombres que ya no están en el inventario] }
  function precargar(filas) {
    limpiar();
    _hecho = null;
    const vs = proveedores();
    _vendor = vs.includes('LOOP') ? 'LOOP' : (vs[0] || 'LOOP');
    const faltan = [];
    _deLista = new Map();
    for (const f of filas || []) {
      const r = master().find(m => m.item === f.item);
      if (!r) { faltan.push(f.item); continue; }
      const cant = Math.max(0, num(f.qty));
      if (!(cant > 0)) continue;
      _items.push(linea(r, cant));
      _deLista.set(r.item, f.id);
    }
    _nota = 'To buy list';
    if (M() && M().ir) M().ir('quick');
    return { ok: _items.length > 0, faltan };
  }

  // ── El escritorio (desk-quick.js, lámina "Quick order · desktop in two
  // steps", Axel 2026-11-26) ──
  // El MISMO borrador, con su forma de pantalla: elige el proveedor (paso
  // 1), añade, cambia cantidades y precios, y lo entrega a la revisión de
  // Open (desk-orders). Nada de aquí guarda: guarda la revisión.
  const escritorio = {
    borrador: () => ({ vendor: _vendor, items: _items, cuando: _cuando, nota: _nota }),
    proveedores,
    // Cambiar de proveedor deja las líneas y las pasa al nuevo
    // (cambiarVendor, lámina "Quick order · always there, any vendor").
    elegirVendor(v) { cambiarVendor(v); },
    // Una botella más de un producto del catálogo: si ya está, +1.
    anadir(r, cant) {
      const ya = _items.find(x => x.item === r.item);
      if (ya) ponerCantidad(ya, num(ya.qty) + (cant || 1));
      else _items.push(linea(r, cant || 1));
    },
    cantidad(i, cant) { const x = _items[i]; if (!x) return; if (num(cant) <= 0) _items.splice(i, 1); else ponerCantidad(x, cant); },
    precio(i, v) { const x = _items[i]; if (x) x.value = Math.max(0, num(v)); },
    quitar(i) { _items.splice(i, 1); },
    ponerCuando(d) { _cuando = d instanceof Date && !Number.isNaN(d.getTime()) ? d : null; },
    ponerNota(t) { _nota = String(t || ''); },
    // Lo que se lleva la revisión: como revisar(), con la llegada que se
    // eligió y el momento del pedido (`cuando`: un store run apuntado
    // después lleva su hora).
    paraRevisar(llegada) {
      return { nombre: _vendor, filas: _items.slice(), nota: _nota.trim() || 'Quick Order', llegada, cuando: cuando() };
    },
    botellas, total, porCorreo, veDinero,
    // To buy del escritorio (desk-tobuy.js, lámina "To buy · desktop", B):
    // la orden de LOOP con lo marcado de la lista. Se rehace cada vez que
    // cambia lo marcado, y lo que ya estaba conserva su cantidad y su
    // precio (lo cambiado a mano en la orden no se pierde al marcar otra).
    //   filas: [{ id, item, qty }] → { faltan: [nombres sin producto] }
    desdeLista(filas) {
      const antes = new Map(_items.map(x => [x.item, x]));
      const vs = proveedores();
      _vendor = vs.includes('LOOP') ? 'LOOP' : (vs[0] || 'LOOP');
      _items = []; _elegido = null; _busca = ''; _fallo = '';
      _deLista = new Map();
      const faltan = [];
      for (const f of filas || []) {
        const r = master().find(m => m.item === f.item);
        if (!r) { faltan.push(f.item); continue; }
        const ya = antes.get(r.item);
        if (ya) _items.push(ya);
        else { const cant = Math.max(0, num(f.qty)); if (cant > 0) _items.push(linea(r, cant)); else continue; }
        _deLista.set(r.item, f.id);
      }
      if (!_nota) _nota = 'To buy list';
      return { faltan };
    },
    // ¿El borrador salió de la lista? (To buy no pisa un Quick order a
    // medias de otra cosa sin preguntar.)
    deLista: () => !!_deLista
  };

  window.BarStockMobileQuick = { limpiar, precargar, trasColocar, pintar: () => repintar(), escritorio };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', registrar);
  else registrar();
})();
