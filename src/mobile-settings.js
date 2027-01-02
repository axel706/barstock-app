(() => {
  if (window.BarStockMobileSettings) return;

  // ── Ajustes en el teléfono ───────────────────────────────────────────
  //
  // No es el modal del escritorio metido en una pantalla estrecha. Ése
  // tiene rejillas de dos columnas y filas de botones alineadas a la
  // derecha: en un móvil los campos salen a media anchura y "Guardar"
  // acaba fuera del pulgar.
  //
  // Esta pantalla pinta su propio marcado —una columna, campos a lo
  // alto, guardar ancho abajo— pero NO duplica lógica: guarda con las
  // mismas funciones que el escritorio (BarStockSenderProfile,
  // BarStockLocationSettings, BarStockVendorDefaults, BarStockZones).
  // Dos formas de escribir el mismo ajuste es como se desincronizan.
  //
  // Lo que no está aquí —categorías, códigos de proveedor, copiar
  // precios, MarginEdge— son tablas anchas. Se declara que son de
  // escritorio en vez de llevar a algo inservible.

  let _panel = null;      // null | 'sender' | 'emails' | 'delivery' | 'busy' | 'zones' | 'look' | 'size' | 'fondo' | 'phonesales'
  let _vendor = null;     // proveedor abierto dentro de delivery
  let _valores = {};      // lo que se enseña bajo cada entrada del menú

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c =>
    ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));

  function aviso(t) {
    if (typeof window.setStatus === 'function') window.setStatus(t);
  }

  // ── El menú ──────────────────────────────────────────────────────────

  const GRUPOS = [
    { t: 'Orders and email', items: [
      { id: 'sender',   perm: 'ajustes_locacion', ico: 'ti-user-circle',    n: 'Sender',   d: 'Who signs the order' },
      { id: 'emails',   perm: 'ajustes_locacion', ico: 'ti-mail',           n: 'Emails',   d: 'Reply-to and reports' },
      { id: 'delivery', perm: 'ajustes_locacion', ico: 'ti-truck-delivery', n: 'Delivery', d: 'Details per vendor' }
    ]},
    { t: 'Counting', items: [
      { id: 'zones', perm: 'ajustes_locacion', ico: 'ti-map-pin', n: 'Zones', d: 'Where the bottles are' },
      // Las de HouStock (mobile-categorias.js); en el bar no sale.
      { id: 'houcats', hou: true, ico: 'ti-category', n: 'Categories', d: 'What HouStock counts' }
    ]},
    // El vino y el licor de Toast, emparejados con el inventario
    // (mobile-toast-wine.js y mobile-toast-liquor.js), y las recetas de
    // los cócteles, ingrediente por ingrediente (mobile-toast-recipes.js).
    { t: 'Toast', items: [
      { id: 'toastwine', perm: 'ver_ajustes', ico: 'ti-glass-full', n: 'Wine from Toast', d: 'Match to your inventory' },
      { id: 'toastliquor', perm: 'ver_ajustes', ico: 'ti-bottle', n: 'Liquor from Toast', d: 'Each brand to its bottle' },
      // Cuánto sirve cada medida, por restaurante (mobile-toast-pours.js).
      { id: 'toastpours', perm: 'toast', ico: 'ti-ruler-measure', n: 'Pours', d: 'How much each size pours' },
      // La botella de la casa de cada licor, para lo que Toast no dice
      // (mobile-toast-house.js; Axel, 2026-12-08).
      { id: 'toasthouse', perm: 'toast', ico: 'ti-home', n: 'House spirits', d: 'When Toast doesn\'t say which bottle' },
      { id: 'toastrecipes', perm: 'recetas', ico: 'ti-glass-cocktail', n: 'Recipes', d: 'Each ingredient to its bottle' },
      // El correo de la mañana, para probarlo a mano (src/morning-report.js).
      { id: 'morning', perm: 'ver_ajustes', ico: 'ti-mail-forward', n: 'Morning email', d: 'Preview it, send a test or send it to others' },
      // Las ventas de los días cerrados guardadas en ESTE teléfono
      // (toast-usage.js; Axel, 2026-12-11). Sin permiso, como la letra y
      // el tamaño: sólo toca este teléfono.
      { id: 'phonesales', ico: 'ti-device-mobile', n: 'Sales on this phone', d: 'Saved so Sales opens faster' }
    ]},
    // Los bartenders invitados (mobile-bartenders.js): sólo para Axel,
    // como el Admin del escritorio. Esconderlo es comodidad; quien decide
    // es /api/admin.
    { t: 'People', admin: true, items: [
      { id: 'bartenders', ico: 'ti-users', n: 'People', d: 'Who signs in, and what they can do' },
      // Crear, archivar y borrar locaciones (mobile-locations.js; Axel,
      // 2026-12-02, lámina B): sólo Axel o un Owner (`owner`).
      { id: 'locations', owner: true, ico: 'ti-building-store', n: 'Locations', d: 'Create, archive or delete one' }
    ]},
    { t: 'Appearance', items: [
      { id: 'look', ico: 'ti-typography', n: 'Typeface',  d: 'The app font' },
      { id: 'size', ico: 'ti-text-size',  n: 'Text size', d: 'Default' },
      { id: 'fondo', perm: 'ajustes_locacion', ico: 'ti-photo',     n: 'Background', d: 'Same as computer' }
    ]}
  ];


  // Cada entrada lleva el permiso que hace falta para verla (`perm`;
  // sin él, la ve cualquiera: letra y tamaño, que sólo cambian este
  // teléfono). Roles, 2026-11-13: antes había una lista aparte para el
  // bartender (PARA_INVITADO); ahora es el mismo filtro para todos, y el
  // bartender sale con lo mismo que veía. People: Axel o quien tenga
  // "People and roles" (quien decide es /api/admin).
  function grupos() {
    const A = window.BarStockAdminApi;
    const G = window.BarStockGuest;
    const puede = (k) => !G || !G.puede || G.puede(k);
    const admin = !!(A && A.soyAdmin && A.soyAdmin()) || (!!(G && G.persona && G.persona()) && puede('personas'));
    // Quien aquí sólo tiene HouStock (acceso.js): lo suyo y lo de la app, sin
    // los proveedores, las zonas ni Toast, que son del bar.
    const casa = soloCasa();
    return GRUPOS.filter(g => !g.admin || admin)
      .map(g => Object.assign({}, g, { items: g.items.filter(it => (!casa || DE_LA_CASA.indexOf(it.id) >= 0) && (!it.perm || puede(it.perm)) &&
        (!it.hou || (window.BarStockMobileCategorias && window.BarStockMobileCategorias.puedeEditar())) &&
        (!it.owner || (window.BarStockMobileLocations && window.BarStockMobileLocations.puedeVer()))) }))
      .filter(g => g.items.length);
  }

  const soloCasa = () => !!(window.BarStockAcceso && window.BarStockAcceso.solo());
  const DE_LA_CASA = ['sender', 'houcats', 'bartenders', 'look', 'size', 'fondo'];
  const GR = () => window.BarStockMobileGroceries;
  const OS = () => window.BarStockOrdersSwitch;

  function pintarMenu(host) {
    const loc = (window.BARSTOCK_CONFIG || {}).LOCATION_NAME || '';

    // La raíz también necesita salida: se entra desde More o desde el
    // engranaje de la banda, y sin flecha no hay forma de volver —
    // ninguna pestaña está encendida y el gesto del borde no tiene a
    // dónde retroceder.
    const M = window.BarStockMobile;
    const vuelta = (M && M.nombreAnterior && M.nombreAnterior()) || 'Back';

    // La raíz también lleva su nombre en la banda, como sus subsecciones
    // (Axel, 2026-11-11: "settings debe tener la misma apariencia que las
    // otras subsecciones"). Su atrás sigue yendo a la pantalla de antes.
    host.innerHTML =
      seccion({ volverA: vuelta, titulo: 'Settings' }) +
      '<div class="m-hsub m-set-intro">' + esc(loc) + '</div>' +
      grupos().map(g =>
        '<div class="m-lab">' + esc(g.t.toUpperCase()) + '</div>' +
        g.items.map(it =>
          '<button type="button" class="m-item" data-p="' + it.id + '">' +
            '<i class="ti ' + it.ico + '" aria-hidden="true"></i>' +
            '<span class="m-item-t">' + esc(it.n) +
              '<small>' + esc(_valores[it.id] || it.d) + '</small>' +
            '</span>' +
            '<i class="ti ti-chevron-right m-chev" aria-hidden="true"></i>' +
          '</button>').join('') +
          // El switch de Groceries (mobile-groceries.js; Axel, 2027-01-01):
          // no abre nada, se prende aquí mismo.
          (g.t === 'Counting' && GR() ? GR().filaAjustes() : '') +
          // Y el de Orders, para la locación que no pide desde la app
          // (orders-switch.js; Axel, 2027-01-01).
          (g.t === 'Orders and email' && OS() && !soloCasa() ? OS().filaAjustes() : '')
      ).join('') +

      // Decirlo es mejor que esconderlo: así nadie busca categorías en
      // el teléfono creyendo que se le han perdido.
      (soloCasa() ? '' : '<div class="m-lab">ON DESKTOP ONLY</div>' +
      '<div class="m-set-off">' +
        'Categories, vendor codes, copy prices and the MarginEdge ' +
        'integration are wide tables. Open those on a computer.' +
      '</div>');

    volverCon(host, () => { if (M && M.volver) M.volver(); });
    const otraVez = () => { if (_panel === null && host.isConnected) pintarMenu(host); };
    if (GR()) GR().atarAjustes(host, otraVez);
    if (OS()) OS().atarAjustes(host, otraVez);

    host.querySelectorAll('[data-p]').forEach(b => {
      // Al entrar se vuelven a pedir los horarios: pudieron cambiarse
      // en el escritorio desde la última vez.
      b.onclick = () => { _panel = b.dataset.p; _vendor = null; _horarios = null; pintar(host); };
    });
  }

  // ── Piezas de formulario ─────────────────────────────────────────────

  function campo(id, etiqueta, valor, pista, tipo) {
    return '<div class="m-set-f">' +
      '<label for="' + id + '">' + esc(etiqueta) + '</label>' +
      '<input id="' + id + '" type="' + (tipo || 'text') +
        '" value="' + esc(valor || '') + '" autocomplete="off">' +
      (pista ? '<small>' + esc(pista) + '</small>' : '') +
    '</div>';
  }

  // Las subsecciones llevan su nombre en la banda, en el sitio del logo,
  // y el botón de la izquierda es "atrás" (Axel, 2026-11-11, opción 1,
  // "en todas las subsecciones"). En la página sólo queda la línea que
  // explica la sección. La raíz de Settings, igual desde el mismo día.
  function cabecera(host, titulo, sub) {
    return seccion({ volverA: 'Settings', titulo: titulo, sub: sub || '' });
  }

  function seccion(o) {
    const M = window.BarStockMobile;
    if (M && M.enBanda && M.enBanda(o.titulo || '')) {
      return o.sub ? '<div class="m-hsub m-set-intro">' + esc(o.sub) + '</div>' : '';
    }
    return cab(o);
  }

  // El encabezado lo arma el armazón: chevron a la izquierda del
  // título, en la misma fila, para no gastar un renglón en volver.
  const cab = (o) => (window.BarStockMobile && window.BarStockMobile.cabecera)
    ? window.BarStockMobile.cabecera(o)
    : '<div class="m-inv-t">' + esc(o.titulo || '') + '</div>';
  // Con el nombre en la banda, la página no tiene botón de atrás: el de
  // la banda hace lo mismo.
  const volverCon = (host, fn) => {
    const M = window.BarStockMobile;
    if (!M) return;
    if (M.alVolver && M.alVolver(host, fn)) return;
    if (M.alVolverBanda) M.alVolverBanda(fn);
  };

  function volver(host) {
    volverCon(host, () => { _panel = null; _vendor = null; montar(host); });
  }

  function guardar(host, texto, fn) {
    const b = host.querySelector('#msSave');
    if (!b) return;
    b.onclick = async () => {
      b.disabled = true;
      const antes = b.textContent;
      b.textContent = 'Saving…';
      let ok = false;
      try { ok = await fn(); } catch (e) { ok = false; }
      b.disabled = false;
      b.textContent = antes;
      aviso(ok ? texto : 'Could not save that.');
      if (ok) { _panel = null; _vendor = null; montar(host); }
    };
  }

  const val = (host, id) => {
    const el = host.querySelector('#' + id);
    return el ? el.value.trim() : '';
  };

  // ── Sender ───────────────────────────────────────────────────────────

  async function pintarSender(host) {
    let p = {};
    try { p = (await window.BarStockSenderProfile.getProfile()) || {}; } catch (e) {}

    host.innerHTML = cabecera(host, 'Sender', 'How you appear on purchase orders.') +
      campo('ms_name',  'Full name', p.name,  '', 'text') +
      campo('ms_title', 'Title',     p.title, 'Optional. Prints under your name.') +
      campo('ms_email', 'Email',     p.email, '', 'email') +
      campo('ms_phone', 'Phone',     p.phone, 'Optional.', 'tel') +
      '<div class="m-tx-hueco"></div><button type="button" class="m-set-save" id="msSave">Save</button>';

    volver(host);
    guardar(host, 'Sender saved', () =>
      window.BarStockSenderProfile.saveProfile({
        name:  val(host, 'ms_name'),
        title: val(host, 'ms_title'),
        email: val(host, 'ms_email'),
        phone: val(host, 'ms_phone')
      }).then(() => true));
  }

  // ── Emails ───────────────────────────────────────────────────────────

  async function pintarEmails(host) {
    let s = {};
    try { s = (await window.BarStockLocationSettings.getSettings()) || {}; } catch (e) {}

    host.innerHTML = cabecera(host, 'Emails', 'Where order replies and reports go.') +
      campo('ms_reply', 'Reply-to email', s.reply_to_email,
        'When a vendor replies to an order, it goes here. Empty means it goes to whoever sent it.',
        'email') +
      campo('ms_rcpt', 'Cost report recipients', s.report_recipients,
        'Separate several with commas. Pre-filled when sending the cost report.') +
      // Aparte de la del informe de costes (Axel, 2026-11-12, eligió
      // una lista propia). La lee el servidor al mandar.
      campo('ms_morn', 'Morning email recipients', s.morning_recipients,
        'Who gets the morning report. Separate several with commas.') +
      '<div class="m-tx-hueco"></div><button type="button" class="m-set-save" id="msSave">Save</button>';

    volver(host);
    guardar(host, 'Emails saved', () =>
      window.BarStockLocationSettings.saveSettings({
        reply_to_email: val(host, 'ms_reply'),
        report_recipients: val(host, 'ms_rcpt'),
        morning_recipients: val(host, 'ms_morn')
      }).then(() => true));
  }

  // ── Delivery ─────────────────────────────────────────────────────────
  //
  // En el escritorio son pestañas de proveedor sobre un formulario. En
  // el teléfono no caben siete pestañas, así que son dos pasos: elegir
  // proveedor y luego su ficha. Un paso más, pero legible.

  function vendors() {
    if (typeof window.getActiveVendors !== 'function') return [];
    return window.getActiveVendors().filter(v => v && v !== 'UNKNOWN');
  }

  // ── El horario de entrega, en la misma lista (opción B) ─────────────
  //
  // Axel, 2026-11-11: cada proveedor dice en la lista cuándo llega su
  // pedido ("Arrives Tue · 7:00 AM"), y el que no tiene día sale en rojo.
  // Tocarlo abre una hoja con dos ruedas, día y hora: en el iPhone un
  // <select> ES una rueda, la del sistema. La ficha del proveedor (correo,
  // cuenta…) no cambia y se abre desde la misma hoja.
  //
  // Es la hora desde la que lo ordenado cuenta en el LIVE.
  const VD = () => window.BarStockVendorDelivery;
  let _horarios = null;   // vendor → fila de vendor_defaults

  // ── El ritmo de cada proveedor (fase 3, Axel 2026-12-14) ───────────
  //
  // Bajo cada proveedor, si lo que de verdad se pide coincide con su
  // ciclo (el perfil de la noche, ritmo.js). Si uno no coincide, un aviso
  // arriba con los dos botones de la lámina: "Keep every week" lo
  // esconde hasta que el ritmo cambie otra vez; "Set every 2 weeks"
  // guarda el ciclo como la hoja de siempre (saveDelivery, con su día y
  // su hora de antes). Nada cambia solo. Sin perfil (aún sin calcular, o
  // sin la migración 057), las líneas no salen.
  const RT = () => window.BarStockRitmo;
  let _ritmoPedido = false;
  function ritmo(v) {
    const p = RT() && RT().perfil();
    if (!p || !_horarios || !VD() || !VD().ciclo) return null;
    return RT().ritmoDe(p, v, VD().ciclo(_horarios[v] || {}));
  }
  function avisoRitmo(vs) {
    const v = vs.find(x => { const r = ritmo(x); return r && r.estado === 'distinto' && !RT().mantenido(x, r); });
    if (!v) return '';
    const r = ritmo(v);
    const sem = (n) => (n > 1 ? n + ' weeks' : '1 week');
    const que = r.cada > r.puesto
      ? 'Suggestions only cover ' + sem(r.puesto) + ', so each order comes up short before the next one.'
      : 'Suggestions cover ' + sem(r.puesto) + ', so each order brings more than you need until the next one.';
    return '<div class="m-rit-aviso">' +
      '<div class="m-rit-k"><i class="ti ti-repeat" aria-hidden="true"></i>Order rhythm</div>' +
      '<b class="m-rit-t">You order ' + esc(v) + ' ' + esc(RT().cadaTxt(r.cada)) + ', but it’s set to ' + esc(RT().cadaTxt(r.puesto)) + '</b>' +
      '<p>Your last ' + r.ordenes + ' ' + esc(v) + ' orders were about ' + (r.cada > 1 ? r.cada + ' weeks' : 'a week') + ' apart. ' + esc(que) + '</p>' +
      '<div class="m-rit-btns">' +
        '<button type="button" data-rit-keep="' + esc(v) + '">Keep ' + esc(RT().cadaTxt(r.puesto)) + '</button>' +
        '<button type="button" class="si" data-rit-set="' + esc(v) + '">Set ' + esc(RT().cadaTxt(r.cada)) + '</button>' +
      '</div></div>';
  }

  function pintarDeliveryLista(host) {
    const vs = vendors();
    const linea = (v) => {
      if (!_horarios) return '<small>Loading…</small>';
      const t = VD() ? VD().texto(_horarios[v]) : '';
      // "Arrives Wed · 4:00 PM · every 2 weeks": el ciclo sólo se dice si
      // no es semanal (Axel, 2026-12-11).
      const n = t && VD().ciclo ? VD().ciclo(_horarios[v]) : 1;
      const r = ritmo(v);
      const rit = r ? '<small class="m-rit m-rit-' + (r.estado === 'ok' ? 'ok' : r.estado === 'distinto' ? 'am' : 'gr') + '">' +
        esc(RT().textoRitmo(r)) + '</small>' : '';
      return (t ? '<small class="m-ent-on">Arrives ' + esc(t) + (n > 1 ? ' · every ' + n + ' weeks' : '') + '</small>'
        : '<small class="m-ent-no">No delivery day yet</small>') + rit;
    };
    host.innerHTML = cabecera(host, 'Delivery',
      'When each vendor’s order arrives. Live adds it from that moment.') +
      (_horarios ? avisoRitmo(vs) : '') +
      (vs.length
        ? vs.map(v =>
            '<button type="button" class="m-item" data-v="' + esc(v) + '">' +
              '<i class="ti ti-truck-delivery" aria-hidden="true"></i>' +
              '<span class="m-item-t">' + esc(v) + linea(v) + '</span>' +
              '<i class="ti ti-chevron-right m-chev" aria-hidden="true"></i>' +
            '</button>').join('')
        : '<div class="m-empty">No vendors yet.</div>') +
      (window.BarStockMobileBusy && RT()
        ? '<div class="m-lab">BUSY WEEKS</div>' +
          '<button type="button" class="m-item" data-busy="1">' +
            '<i class="ti ti-calendar-star" aria-hidden="true"></i>' +
            '<span class="m-item-t">Busy weeks<small>' + esc(textoBusy()) + '</small></span>' +
            '<i class="ti ti-chevron-right m-chev" aria-hidden="true"></i>' +
          '</button>'
        : '');

    volver(host);
    host.querySelectorAll('[data-v]').forEach(b => {
      b.onclick = () => abrirHorario(host, b.dataset.v);
    });
    host.querySelectorAll('[data-busy]').forEach(b => {
      b.onclick = () => { _panel = 'busy'; pintar(host); };
    });
    host.querySelectorAll('[data-rit-keep]').forEach(b => {
      b.onclick = () => { const v = b.dataset.ritKeep; RT().mantener(v, ritmo(v)); pintarDeliveryLista(host); };
    });
    host.querySelectorAll('[data-rit-set]').forEach(b => {
      b.onclick = async () => {
        const v = b.dataset.ritSet, r = ritmo(v), f = (_horarios && _horarios[v]) || {};
        b.disabled = true;
        const res = await window.BarStockVendorDefaults.saveDelivery(v, f.delivery_day == null ? null : Number(f.delivery_day),
          f.delivery_time || null, r.cada);
        b.disabled = false;
        if (!res.ok) { aviso('Not saved: ' + res.error); return; }
        if (window.BarStockSugerencia && window.BarStockSugerencia.olvidar) window.BarStockSugerencia.olvidar();
        _horarios[v] = Object.assign({}, f, { vendor: v, order_cycle_weeks: r.cada > 1 ? r.cada : null });
        aviso(v + ': ' + RT().cadaTxt(r.cada));
        pintarDeliveryLista(host);
      };
    });

    // Se pide una vez y se repinta: una lista que tarda en salir porque
    // está consultando la nube es peor que una que dice "Loading…".
    if (!_horarios && window.BarStockVendorDefaults && window.BarStockVendorDefaults.getAllDefaults) {
      window.BarStockVendorDefaults.getAllDefaults().then(filas => {
        _horarios = {};
        for (const f of filas || []) if (f && f.vendor) _horarios[f.vendor] = f;
        if (_panel === 'delivery' && !_vendor && host.isConnected) pintarDeliveryLista(host);
      });
    }
    // El perfil y las semanas fuertes, una vez por visita: al llegar, se
    // repinta (sin ellos la lista sale igual que antes).
    if (RT() && !_ritmoPedido) {
      _ritmoPedido = true;
      Promise.all([RT().preparar(), RT().semanas()]).then(() => {
        if (_panel === 'delivery' && !_vendor && host.isConnected) pintarDeliveryLista(host);
      }).catch(() => {});
    }
  }

  // "Christmas week and New Year's week, +20% each", "No busy weeks yet".
  function textoBusy() {
    const l = (RT() && RT().leidas()) || null;
    if (!l) return 'Weeks you expect to sell more';
    const lunes = RT().lunesDe(RT().diaNY());
    const vienen = l.filter(s => RT().lunesDe(s.week_start) >= lunes);
    if (!vienen.length) return 'None yet · weeks you expect to sell more';
    const pcts = [...new Set(vienen.map(s => Number(s.lift_pct)))];
    const nombres = vienen.length <= 2 ? vienen.map(s => s.name).join(' and ') : vienen.length + ' weeks';
    return nombres + ', ' + (pcts.length === 1 ? '+' + pcts[0] + '%' + (vienen.length > 1 ? ' each' : '') : 'each its own %');
  }

  function cerrarHorario() {
    const h = document.getElementById('mSheet');
    if (h) h.remove();
  }

  function abrirHorario(host, v) {
    cerrarHorario();
    const D = VD();
    const f = (_horarios && _horarios[v]) || {};
    const dia = f.delivery_day == null ? '' : String(f.delivery_day);
    const hora = D.corta(f.delivery_time);
    const cada = D.ciclo ? D.ciclo(f) : 1;
    const h = document.createElement('div');
    h.className = 'm-sheet';
    // El id de todas las hojas del teléfono: las reglas que ganan el
    // radio de 999px de app.css se apoyan en él.
    h.id = 'mSheet';
    h.innerHTML =
      '<div class="m-sheet-bg"></div>' +
      '<div class="m-sheet-box m-ent-hoja" role="dialog" aria-label="' + esc(v) + ' delivery">' +
        '<div class="m-sheet-grip"></div>' +
        '<div class="m-ent-t"><b>' + esc(v) + '</b><span>Arrives</span></div>' +
        '<div class="m-ent-ruedas">' +
          '<select id="msEntDia" aria-label="Day">' +
            '<option value=""' + (dia === '' ? ' selected' : '') + '>No day</option>' +
            D.DIAS.map((n, i) => '<option value="' + i + '"' + (dia === String(i) ? ' selected' : '') + '>' + n + '</option>').join('') +
          '</select>' +
          '<select id="msEntHora" aria-label="Time">' +
            D.HORAS.map(t => '<option value="' + t + '"' + (t === (hora || '16:00') ? ' selected' : '') + '>' + D.hora(t) + '</option>').join('') +
          '</select>' +
        '</div>' +
        // Cada cuántas semanas se le pide (Axel, 2026-12-11: "1, 2, 3, 4
        // semanas, 5 semanas, 6 semanas […] para que se ajuste a cada
        // usuario"). La sugerencia de cuánto pedir cubre hasta la orden
        // siguiente, no sólo hasta la semana que viene.
        (D.CICLOS
          ? '<div class="m-ent-cada">Ordered</div>' +
            '<div class="m-ent-ruedas m-ent-uno">' +
              '<select id="msEntCiclo" aria-label="How often it is ordered">' +
                D.CICLOS.map(n => '<option value="' + n + '"' + (n === cada ? ' selected' : '') + '>' + D.cicloTexto(n) + '</option>').join('') +
              '</select>' +
            '</div>'
          : '') +
        '<div class="m-ent-nota">Orders to this vendor count in Live from this moment, until the invoice says what arrived. Suggestions cover until the next order.</div>' +
        '<div class="m-ent-err" hidden></div>' +
        '<button type="button" class="m-set-save" id="msEntOk">Save</button>' +
        '<button type="button" class="m-tw-b2 m-ent-ficha" id="msEntFicha">Vendor details</button>' +
      '</div>';
    document.body.appendChild(h);
    if (window.BarStockSheet) window.BarStockSheet.enganchar(h, cerrarHorario);
    h.querySelector('.m-sheet-bg').onclick = cerrarHorario;

    h.querySelector('#msEntFicha').onclick = () => { cerrarHorario(); _vendor = v; pintar(host); };
    const ok = h.querySelector('#msEntOk');
    ok.onclick = async () => {
      const d = h.querySelector('#msEntDia').value;
      const t = h.querySelector('#msEntHora').value;
      const selCiclo = h.querySelector('#msEntCiclo');
      const n = selCiclo ? Number(selCiclo.value) : undefined;
      ok.disabled = true;
      const antes = ok.textContent;
      ok.textContent = 'Saving…';
      // "No day" borra el horario entero: una hora sin día no dice nada.
      const r = await window.BarStockVendorDefaults.saveDelivery(v, d === '' ? null : Number(d), d === '' ? null : t, n);
      ok.disabled = false;
      ok.textContent = antes;
      if (!r.ok) {
        // Lo que contestó Supabase, tal cual, en la hoja: si la 032 no
        // está corrida, lo dice la propia respuesta.
        const e = h.querySelector('.m-ent-err');
        e.textContent = 'Not saved: ' + r.error;
        e.hidden = false;
        return;
      }
      // La sugerencia de cuánto pedir guarda el horario de cada proveedor:
      // que tome el nuevo (y su ciclo) ya, sin recargar la app.
      if (window.BarStockSugerencia && window.BarStockSugerencia.olvidar) window.BarStockSugerencia.olvidar();
      _horarios = _horarios || {};
      _horarios[v] = Object.assign({}, _horarios[v] || {}, { vendor: v,
        delivery_day: d === '' ? null : Number(d), delivery_time: d === '' ? null : t },
        n === undefined ? {} : { order_cycle_weeks: n > 1 ? n : null });
      // Lo que ya está en camino de este proveedor pasa al horario nuevo
      // (Axel, 2026-11-25: cambiarlo "no lo cambia en la tarjeta running
      // out ni en la de pedidos"). Sin día no se mueve nada. Si falla, el
      // horario ya quedó guardado: se dice lo que contestó la nube.
      let mov = { movidos: 0 };
      if (d !== '' && window.BarStockOrdersCloud && window.BarStockOrdersCloud.reprogramarLlegadas) {
        ok.disabled = true; ok.textContent = 'Saving…';
        mov = await window.BarStockOrdersCloud.reprogramarLlegadas(v);
        ok.disabled = false; ok.textContent = antes;
      }
      cerrarHorario();
      const enCamino = mov.error ? ' · orders on the way not updated: ' + mov.error
        : mov.movidos ? ' · ' + mov.movidos + ' order' + (mov.movidos === 1 ? '' : 's') + ' on the way updated' : '';
      const cadaTexto = n > 1 ? ', every ' + n + ' weeks' : '';
      aviso((d === '' ? v + ': no delivery day' : v + ' arrives ' + VD().texto(_horarios[v]) + cadaTexto) + enCamino);
      pintarDeliveryLista(host);
    };
  }

  async function pintarDeliveryFicha(host) {
    let d = {};
    try { d = (await window.BarStockVendorDefaults.getDefaults(_vendor)) || {}; } catch (e) {}

    host.innerHTML =
      seccion({ volverA: 'Delivery', titulo: _vendor,
            sub: 'These details print on this vendor\u2019s orders only.' }) +
      campo('ms_vemail', 'Vendor email', d.vendor_email,
        'Pre-filled when emailing an order.', 'email') +
      campo('ms_acct',   'Account number', d.account_number, 'Optional.') +
      campo('ms_rep',    'Rep name',       d.rep_name,       'Optional.') +
      campo('ms_repph',  'Rep phone',      d.rep_phone,      'Optional.', 'tel') +
      campo('ms_win',    'Delivery window', d.delivery_window, 'Optional. e.g. 8am – 2pm') +
      campo('ms_addr',   'Delivery address', d.delivery_address, 'Optional.') +
      campo('ms_note',   'Special instructions', d.special_instructions, 'Optional.') +
      '<div class="m-tx-hueco"></div><button type="button" class="m-set-save" id="msSave">Save</button>';

    // El atrás de esta ficha vuelve a la LISTA de proveedores, no al
    // menú: salir del todo desde aquí perdería el sitio.
    volverCon(host, () => { _vendor = null; pintar(host); });

    guardar(host, 'Delivery saved for ' + _vendor, () =>
      window.BarStockVendorDefaults.saveDefaults(_vendor, {
        vendor_email: val(host, 'ms_vemail'),
        account_number: val(host, 'ms_acct'),
        rep_name: val(host, 'ms_rep'),
        rep_phone: val(host, 'ms_repph'),
        delivery_window: val(host, 'ms_win'),
        delivery_address: val(host, 'ms_addr'),
        special_instructions: val(host, 'ms_note')
      }));
  }

  // ── Zones ────────────────────────────────────────────────────────────

  async function pintarZonas(host) {
    const Z = window.BarStockZones;
    let lista = [], defecto = '';
    try { lista = (await Z.cargar(true)) || []; defecto = Z.porDefecto() || ''; } catch (e) {}

    host.innerHTML = cabecera(host, 'Zones',
      'Where the bottles are. While scanning you pick one, so later you can ' +
      'see where a bottle is without being at the bar.') +
      (lista.length
        ? '<div class="m-set-zs">' + lista.map((z, i) =>
            '<div class="m-set-z">' +
              '<button type="button" class="m-set-zd' + (z === defecto ? ' on' : '') +
                '" data-def="' + esc(z) + '" aria-label="Start counts here">' +
                '<i class="ti ti-star" aria-hidden="true"></i></button>' +
              '<span class="m-set-zn">' + esc(z) + '</span>' +
              '<button type="button" class="m-set-zx" data-del="' + i + '">Remove</button>' +
            '</div>').join('') + '</div>'
        : '<div class="m-empty">No zones yet. Counting works exactly as it does today.</div>') +
      '<div class="m-set-add">' +
        '<input id="ms_zona" type="text" placeholder="New zone…" autocomplete="off">' +
        '<button type="button" id="msZAdd">Add</button>' +
      '</div>' +
      '<div class="m-tx-hueco"></div><button type="button" class="m-set-save" id="msSave">Save zones</button>';

    volver(host);

    // El borrador vive en memoria hasta que se guarda: tocar una zona
    // no puede reescribir el reparto de un conteo en curso.
    let borrador = lista.slice();
    let def = defecto;

    const repintar = () => {
      _valores.zones = borrador.join(' · ');
      host.querySelectorAll('[data-del]').forEach(b => {
        b.onclick = () => { borrador.splice(Number(b.dataset.del), 1); refrescarZonas(); };
      });
      host.querySelectorAll('[data-def]').forEach(b => {
        b.onclick = () => { def = b.dataset.def; refrescarZonas(); };
      });
    };

    const refrescarZonas = () => {
      const cont = host.querySelector('.m-set-zs');
      if (!cont) return;
      cont.innerHTML = borrador.map((z, i) =>
        '<div class="m-set-z">' +
          '<button type="button" class="m-set-zd' + (z === def ? ' on' : '') +
            '" data-def="' + esc(z) + '" aria-label="Start counts here">' +
            '<i class="ti ti-star" aria-hidden="true"></i></button>' +
          '<span class="m-set-zn">' + esc(z) + '</span>' +
          '<button type="button" class="m-set-zx" data-del="' + i + '">Remove</button>' +
        '</div>').join('');
      repintar();
    };

    repintar();

    const add = host.querySelector('#msZAdd');
    if (add) add.onclick = () => {
      const el = host.querySelector('#ms_zona');
      const v = el ? el.value.trim() : '';
      if (!v || borrador.includes(v)) return;
      borrador.push(v);
      if (el) el.value = '';
      refrescarZonas();
    };

    guardar(host, 'Zones saved', () => Z.guardarLista(borrador, def).then(() => true));
  }

  // ── Typeface ─────────────────────────────────────────────────────────

  function pintarLook(host) {
    const T = window.BarStockTypeface;
    const actual = T.current();

    host.innerHTML = cabecera(host, 'Typeface', 'The app font. The logo never changes.') +
      '<div class="m-set-fonts">' + T.FONTS.map(f =>
        '<button type="button" class="m-set-font' + (f.id === actual ? ' on' : '') +
          '" data-font="' + esc(f.id) + '">' +
          '<span class="m-set-font-s" style="font-family:\'' + esc(f.name) +
            '\',-apple-system,BlinkMacSystemFont,sans-serif">Wine COGS 22.4%</span>' +
          '<span class="m-set-font-n">' + esc(f.name) +
            '<small>' + esc(f.note) + '</small></span>' +
        '</button>').join('') + '</div>';

    volver(host);
    host.querySelectorAll('[data-font]').forEach(b => {
      b.onclick = () => {
        T.set(b.dataset.font);
        _valores.look = (T.FONTS.find(f => f.id === b.dataset.font) || {}).name || '';
        pintarLook(host);
      };
    });
  }

  // ── Tamaño del texto ─────────────────────────────────────────────────
  //
  // Toda la escala del móvil cuelga de una variable, `--m-base`. Tres
  // ajustes la mueven y los ocho pasos se recolocan solos: no hay una
  // lista de tamaños que mantener en paralelo.
  //
  // Vive en el dispositivo, no en la nube: es una preferencia de los
  // ojos de quien mira esta pantalla, no de la locación. El iPad de la
  // barra y el teléfono del gerente pueden querer cosas distintas.

  const TAMANOS = [
    { id: 'sm', n: 'Small',   d: 'Fits more on screen' },
    { id: 'md', n: 'Default', d: 'What the app was drawn at' },
    { id: 'lg', n: 'Large',   d: 'Easier at arm\u2019s length' }
  ];
  const LS_TAM = 'bs_m_txt';

  function tamanoActual() {
    try { return localStorage.getItem(LS_TAM) || 'md'; } catch (e) { return 'md'; }
  }

  function aplicarTamano(id) {
    const b = document.body;
    b.classList.remove('m-txt-sm', 'm-txt-lg');
    if (id === 'sm') b.classList.add('m-txt-sm');
    if (id === 'lg') b.classList.add('m-txt-lg');
    try { localStorage.setItem(LS_TAM, id); } catch (e) {}
  }

  function pintarTamano(host) {
    const act = tamanoActual();
    host.innerHTML = cabecera(host, 'Text size',
      'Moves every size in the app at once. Only on this device.') +
      '<div class="m-set-fonts">' + TAMANOS.map(t =>
        '<button type="button" class="m-set-font' + (t.id === act ? ' on' : '') +
          '" data-size="' + t.id + '">' +
          '<span class="m-set-font-s">Wine COGS 22.4%</span>' +
          '<span class="m-set-font-n">' + esc(t.n) +
            '<small>' + esc(t.d) + '</small></span>' +
        '</button>').join('') + '</div>';

    volver(host);
    host.querySelectorAll('[data-size]').forEach(b => {
      b.onclick = () => {
        aplicarTamano(b.dataset.size);
        _valores.size = (TAMANOS.find(t => t.id === b.dataset.size) || {}).n || '';
        pintarTamano(host);
      };
    });
  }

  // Se aplica al cargar, no al abrir Ajustes: si no, la app arrancaría
  // con el tamaño de fábrica y daría un salto al entrar aquí.
  aplicarTamano(tamanoActual());

  // ── Sales on this phone ──────────────────────────────────────────────
  //
  // Lo que toast-usage.js guarda de los días cerrados de Toast para que
  // "cuándo se acaba" y Sales no los vuelvan a bajar (Supabase avisó de
  // la cuota de tráfico, 2026-12-11). Aquí sólo se enseña y se borra; no
  // se escribe nada en Supabase. Borrar es por si algo se ve raro: la
  // próxima lectura trae lo mismo de la base.

  const NY = 'America/New_York';
  const fechaCorta = (f) => new Date(Date.parse(f + 'T12:00:00Z'))
    .toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const diaNY = (ms) => new Date(ms).toLocaleDateString('en-CA', { timeZone: NY });
  const horaNY = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: NY });
  function megas(b) {
    if (!b) return '0 KB';
    if (b < 100000) return Math.max(1, Math.round(b / 1000)) + ' KB';
    return (b / 1e6).toFixed(1) + ' MB';
  }
  function cuandoRevisado(ms) {
    if (!ms) return '';
    if (diaNY(ms) === diaNY(Date.now())) return 'today at ' + horaNY(ms);
    return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: NY }) + ' at ' + horaNY(ms);
  }
  const hoyRevisado = (ms) => !!ms && diaNY(ms) === diaNY(Date.now());

  // Lo de debajo de la entrada del menú: la locación de ahora si está,
  // si no la que más días tenga.
  function textoMenuVentas(r) {
    if (!r || !r.disponible) return 'Not saved on this browser';
    const nombre = (window.BARSTOCK_CONFIG || {}).LOCATION_NAME || '';
    const l = r.locaciones.find(x => x.nombre && x.nombre === nombre) ||
      r.locaciones.slice().sort((a, b) => b.dias - a.dias)[0];
    if (!l) return 'Nothing saved yet';
    return l.dias + ' day' + (l.dias === 1 ? '' : 's') + ' saved' + (hoyRevisado(r.revisado) ? ' · Up to date' : '');
  }

  let _psOcupado = false;

  async function pintarVentasTelefono(host) {
    const U = window.BarStockToastUsage;
    const intro = 'Kept here so Running out and Sales open without downloading them again.';
    // El título ya, y lo guardado cuando conteste IndexedDB (poco).
    host.innerHTML = cabecera(host, 'Sales on this phone', intro);
    volver(host);
    let r = null;
    try { r = U && U.almacenResumen ? await U.almacenResumen() : null; } catch (e) { r = null; }
    // Mientras se leía, quien sea pudo salir del panel.
    if (_panel !== 'phonesales' || !host.isConnected) return;

    const dias = (U && U.DIAS_ALMACEN) || 92;
    if (!r || !r.disponible) {
      host.innerHTML = cabecera(host, 'Sales on this phone', intro) +
        '<div class="m-set-off">This browser doesn\'t keep sales, so Running out and Sales ' +
        'download them each time they open. Everything still works the same.</div>';
      volver(host);
      return;
    }

    const actual = (window.BARSTOCK_CONFIG || {}).LOCATION_NAME || '';
    const locs = r.locaciones.slice().sort((a, b) =>
      (b.nombre === actual) - (a.nombre === actual) || String(a.nombre).localeCompare(String(b.nombre)));
    const filas = locs.length ? locs.map(l =>
      '<div class="m-item m-set-ps-fila"><i class="ti ti-building-store" aria-hidden="true"></i>' +
        '<span class="m-item-t">' + esc(l.nombre || 'Another restaurant') +
          '<small>' + l.dias + ' day' + (l.dias === 1 ? '' : 's') + ' · ' + esc(fechaCorta(l.desde)) +
            ' to ' + esc(fechaCorta(l.hasta)) + ' · ' + esc(megas(l.bytes)) + '</small>' +
        '</span></div>').join('')
      : '<div class="m-set-off">Nothing saved yet. It fills up the next time Running out or Sales opens.</div>';

    const hoy = hoyRevisado(r.revisado);
    const revision = r.revisado
      ? '<div class="m-item m-set-ps-fila"><i class="ti ' + (hoy ? 'ti-circle-check m-set-ps-ok' : 'ti-clock') + '" aria-hidden="true"></i>' +
          '<span class="m-item-t">' + (hoy ? 'Up to date with Supabase' : 'Last check with Supabase') +
            '<small>Checked ' + esc(cuandoRevisado(r.revisado)) + '. Today\'s sales always come fresh.</small>' +
          '</span></div>'
      : '<div class="m-set-off">Not checked yet. Today\'s sales always come fresh.</div>';

    const conDatos = locs.filter(l => l.dias);
    const media = conDatos.length ? conDatos.reduce((s, l) => s + l.bytes, 0) / conDatos.length : 0;
    const nota = 'Only clears this phone. The next time Running out or Sales opens, it downloads the ' +
      dias + ' days again' + (media ? ', about ' + megas(media) + ' per restaurant.' : '.');

    host.innerHTML = cabecera(host, 'Sales on this phone', intro) +
      '<div class="m-lab">SAVED ON THIS PHONE</div>' + filas +
      '<div class="m-lab">LAST CHECK</div>' + revision +
      '<div class="m-set-off m-set-ps-nota">' + esc(nota) + '</div>' +
      '<div class="m-tx-hueco"></div><button type="button" class="m-set-save" id="msSave"' +
        (_psOcupado ? ' disabled' : '') + '>' + (_psOcupado ? 'Downloading…' : 'Clear and re-download') + '</button>';

    volver(host);
    const b = host.querySelector('#msSave');
    if (b) b.onclick = () => borrarYBajar(host);
  }

  // Borra lo guardado y baja ya los días de la locación de ahora, para
  // que la próxima vez que se abra Running out no espere. Las otras
  // locaciones se bajan cuando se usen.
  async function borrarYBajar(host) {
    const U = window.BarStockToastUsage;
    if (_psOcupado || !U || !U.borrarAlmacen) return;
    _psOcupado = true;
    const b = host.querySelector('#msSave');
    if (b) { b.disabled = true; b.textContent = 'Clearing…'; }
    let ok = false;
    try {
      await U.borrarAlmacen();
      if (b) b.textContent = 'Downloading…';
      // La misma ventana que la tarjeta y la pantalla Sales (92 días).
      const hoy = U.diaDeNegocio(Date.now());
      const desde = new Date(Date.parse(hoy + 'T12:00:00Z') - ((U.DIAS_ALMACEN || 92) * 864e5)).toISOString().slice(0, 10);
      await U.ventasDesde(desde);
      ok = true;
    } catch (e) {
      console.warn('[settings] sales on this phone:', e && e.message || e);
    }
    _psOcupado = false;
    aviso(ok ? 'Sales downloaded again.' : 'Could not download them now. They load the next time Sales opens.');
    try { _valores.phonesales = textoMenuVentas(await U.almacenResumen()); } catch (e) {}
    if (_panel === 'phonesales' && host.isConnected) pintarVentasTelefono(host);
  }

  // ── El fondo del teléfono ────────────────────────────────────────────
  //
  // Al revés que el tipo de letra y el tamaño, éste NO es de este
  // teléfono: es de la locación, y lo ven todos los teléfonos de ella
  // (locations.mobile_background_src). Axel lo eligió así. Por eso el
  // texto de arriba lo dice, para que quien lo cambia sepa que no es
  // sólo el suyo. El escritorio sigue con su fondo.
  //
  // Aplicar y guardar viven en src/fondo.js; aquí sólo se elige.
  //
  // Desde el 2026-12-30 hay un interruptor arriba, "Own background" (Axel:
  // "que sea un switch, apagado la app queda como hoy, encendido me deja
  // elegir entre esas opciones o los fondos que ya tiene la app"). Es de
  // la locación, igual que el fondo, y apagarlo devuelve el que tenía.

  const lisos = () => (window.BarStockBackgrounds && window.BarStockBackgrounds.listaLisos)
    ? window.BarStockBackgrounds.listaLisos() : [];

  const fondos = () => (window.BarStockBackgrounds && window.BarStockBackgrounds.listaMovil)
    ? window.BarStockBackgrounds.listaMovil() : [];

  function nombreFondo() {
    const F = window.BarStockFondo;
    // Con el interruptor encendido, lo elegido ahí.
    const p = F && F.propioMovil ? F.propioMovil() : '';
    const mio = p && lisos().concat(fondos()).find(x => x.src === p);
    if (mio) return mio.label;
    const src = F && F.actualMovil ? F.actualMovil() : '';
    const f = src && fondos().find(x => x.src === src);
    return f ? f.label : 'Same as computer';
  }

  let _errFondo = '';

  function pintarFondo(host) {
    const F = window.BarStockFondo;
    const act = F && F.actualMovil ? F.actualMovil() : '';
    const loc = (window.BARSTOCK_CONFIG || {}).LOCATION_NAME || 'this location';
    // "Same as computer" enseña el fondo que tiene el escritorio, para que
    // se vea qué es lo que se elige al tocarlo.
    const delPc = F && F.actual ? F.actual() : '';
    const mini = (src) => src ? ' style="background-image:url(\'' + esc(src) + '\')"' : '';

    const hay = !!(F && F.propioEncendido);
    if (hay && F.propioEncendido()) return pintarFondoPropio(host, loc);

    host.innerHTML = cabecera(host, 'Background',
      'Every phone at ' + loc + ' sees it. The computer keeps its own.') +
      (hay ? filaPropio(false) : '') +
      (_errFondo ? '<div class="m-set-err">Could not save it. ' + esc(_errFondo) + '</div>' : '') +
      '<div class="m-set-bgs">' +
        '<button type="button" class="m-set-bg m-set-bg-pc' + (!act ? ' on' : '') + '" data-bg=""' + mini(delPc) + '>' +
          (!act ? '<i class="ti ti-check" aria-hidden="true"></i>' : '') +
          '<span>Same as computer</span></button>' +
        // Un fondo animado no tiene archivo: su miniatura es un degradado
        // quieto con sus colores (f.mini, en backgrounds.js).
        fondos().map(f =>
          '<button type="button" class="m-set-bg' + (f.src === act ? ' on' : '') + '"' +
            ' data-bg="' + esc(f.src) + '"' + (f.anim ? ' style="background:' + esc(f.mini || '') + '"' : mini(f.src)) + '>' +
            (f.src === act ? '<i class="ti ti-check" aria-hidden="true"></i>' : '') +
            '<span>' + esc(f.label) + '</span></button>').join('') +
      '</div>';

    volver(host);
    atarPropio(host);
    host.querySelectorAll('[data-bg]').forEach(b => {
      b.onclick = async () => {
        if (!F || !F.guardarMovil) return;
        host.querySelectorAll('[data-bg]').forEach(x => { x.disabled = true; });
        const r = await F.guardarMovil(b.dataset.bg || null);
        // Si no se pudo guardar, se dice lo que contestó la nube, tal
        // cual: el fondo ya se ve en este teléfono, pero los demás no lo
        // verán, y eso es lo que hay que saber.
        _errFondo = r && r.ok ? '' : ((r && r.error) || 'Unknown error.');
        _valores.fondo = nombreFondo();
    try {
      const U = window.BarStockToastUsage;
      if (U && U.almacenResumen) _valores.phonesales = textoMenuVentas(await U.almacenResumen());
    } catch (e) {}
        pintarFondo(host);
      };
    });
  }

  // El interruptor, con la fila y la pieza de siempre (las de People y
  // Alerts), en las dos vistas y en el mismo sitio.
  const filaPropio = (on) =>
    '<div class="m-item m-set-ps-fila m-set-propio"><i class="ti ti-palette" aria-hidden="true"></i>' +
      '<span class="m-item-t">Own background<small>' +
        (on ? 'Turn it off to go back to the one before.' : 'Pick a solid color or a picture.') + '</small></span>' +
      '<button type="button" class="m-pp-sw' + (on ? ' on' : '') + '" id="msPropio" role="switch" aria-checked="' + on +
        '" aria-label="Own background"><i></i></button></div>';

  // Guardar desde el interruptor o desde sus losetas: lo mismo que las de
  // siempre (se apaga todo mientras, y si la nube no contesta se dice).
  async function guardarPropio(host, hacer) {
    host.querySelectorAll('.m-set-bg, .m-set-liso, #msPropio').forEach(x => { x.disabled = true; });
    const r = await hacer();
    _errFondo = r && r.ok ? '' : ((r && r.error) || 'Unknown error.');
    _valores.fondo = nombreFondo();
    if (_panel === 'fondo' && host.isConnected) pintarFondo(host);
  }

  function atarPropio(host) {
    const b = host.querySelector('#msPropio');
    const F = window.BarStockFondo;
    if (b) b.onclick = () => guardarPropio(host, () => F.encenderPropio(!F.propioEncendido()));
  }

  function pintarFondoPropio(host, loc) {
    const F = window.BarStockFondo;
    // Encendido y sin elegir aún: sigue puesto el de la locación, y es el
    // que sale marcado.
    const act = F.propioMovil() || F.actualMovil();
    const loseta = (f, estilo) =>
      '<button type="button" class="m-set-bg' + (f.src === act ? ' on' : '') + '"' +
        ' data-mio="' + esc(f.src) + '" aria-pressed="' + (f.src === act) + '" style="' + estilo + '">' +
        (f.src === act ? '<i class="ti ti-check" aria-hidden="true"></i>' : '') +
        '<span>' + esc(f.label) + '</span></button>';

    host.innerHTML = cabecera(host, 'Background',
      'Every phone at ' + loc + ' sees it. The computer keeps its own.') +
      filaPropio(true) +
      (_errFondo ? '<div class="m-set-err">Could not save it. ' + esc(_errFondo) + '</div>' : '') +
      '<div class="m-lab">SOLID COLORS</div>' +
      '<div class="m-set-lisos">' + lisos().map(f =>
        '<button type="button" class="m-set-liso' + (f.src === act ? ' on' : '') + '"' +
          ' data-mio="' + esc(f.src) + '" aria-pressed="' + (f.src === act) + '">' +
          '<b style="background:' + esc(f.color) + '">' + (f.src === act ? '<i class="ti ti-check" aria-hidden="true"></i>' : '') + '</b>' +
          '<span>' + esc(f.label) + '</span></button>').join('') + '</div>' +
      '<div class="m-lab">PICTURES</div>' +
      '<div class="m-set-bgs">' + fondos().map(f =>
        loseta(f, f.anim ? 'background:' + esc(f.mini || '') : 'background-image:url(\'' + esc(f.src) + '\')')).join('') + '</div>';

    volver(host);
    atarPropio(host);
    host.querySelectorAll('[data-mio]').forEach(b => {
      b.onclick = () => guardarPropio(host, () => F.elegirPropio(b.dataset.mio));
    });
  }

  // ── Entrada ──────────────────────────────────────────────────────────

  function pintar(host) {
    if (!host) return;
    if (_panel === 'sender')   return pintarSender(host);
    if (_panel === 'emails')   return pintarEmails(host);
    if (_panel === 'delivery') return _vendor ? pintarDeliveryFicha(host)
                                              : pintarDeliveryLista(host);
    if (_panel === 'busy' && window.BarStockMobileBusy) {
      // Su atrás vuelve a Delivery, no al menú (está dentro de Delivery).
      window.BarStockMobileBusy.montar(host, (t, sub) => seccion({ volverA: 'Delivery', titulo: t, sub: sub }),
        () => volverCon(host, () => { _panel = 'delivery'; montar(host); }));
      return;
    }
    if (_panel === 'zones')    return pintarZonas(host);
    if (_panel === 'houcats' && window.BarStockMobileCategorias) {
      window.BarStockMobileCategorias.montar(host, () => cabecera(host, 'Categories', 'What you count outside the bar. Each one has its own products, count and order.'), () => volver(host));
      return;
    }
    if (_panel === 'look')     return pintarLook(host);
    if (_panel === 'size')     return pintarTamano(host);
    if (_panel === 'fondo')    { _errFondo = ''; return pintarFondo(host); }
    if (_panel === 'phonesales') { pintarVentasTelefono(host); return; }
    if (_panel === 'toastwine' && window.BarStockMobileToastWine) {
      window.BarStockMobileToastWine.montar(host, () => cabecera(host, 'Wine from Toast'), () => volver(host));
      return;
    }
    if (_panel === 'toastliquor' && window.BarStockMobileToastLiquor) {
      window.BarStockMobileToastLiquor.montar(host, () => cabecera(host, 'Liquor from Toast'), () => volver(host));
      return;
    }
    if (_panel === 'morning' && window.BarStockMorningReport) {
      window.BarStockMorningReport.montar(host, () => cabecera(host, 'Morning email', 'This morning\'s report, built from the app\'s numbers.'), () => volver(host));
      return;
    }
    if (_panel === 'bartenders' && window.BarStockMobileBartenders) {
      window.BarStockMobileBartenders.montar(host, (t) => cabecera(host, t || 'Bartenders'), () => volver(host));
      return;
    }
    if (_panel === 'locations' && window.BarStockMobileLocations) {
      window.BarStockMobileLocations.montar(host, (t) => cabecera(host, t || 'Locations'), () => volver(host));
      return;
    }
    if (_panel === 'toastpours' && window.BarStockMobileToastPours) {
      window.BarStockMobileToastPours.montar(host, () => cabecera(host, 'Pours'), () => volver(host));
      return;
    }
    if (_panel === 'toasthouse' && window.BarStockMobileToastHouse) {
      window.BarStockMobileToastHouse.montar(host, () => cabecera(host, 'House spirits'), () => volver(host));
      return;
    }
    if (_panel === 'toastrecipes' && window.BarStockMobileToastRecipes) {
      window.BarStockMobileToastRecipes.montar(host, () => cabecera(host, 'Recipes'), () => volver(host));
      return;
    }
    return pintarMenu(host);
  }

  // Los valores bajo cada entrada se piden en segundo plano: una
  // portada que tarda en salir porque está consultando la nube es peor
  // que una con subtítulos genéricos.
  async function valores(host) {
    try {
      const p = await window.BarStockSenderProfile.getProfile();
      const bits = [p && p.name, p && p.title].filter(Boolean);
      if (bits.length) _valores.sender = bits.join(' · ');
    } catch (e) {}
    try {
      const s = await window.BarStockLocationSettings.getSettings();
      const n = String((s && s.report_recipients) || '')
        .split(/[,;]/).map(x => x.trim()).filter(Boolean).length;
      const bits = [];
      if (s && s.reply_to_email) bits.push('Reply-to set');
      if (n) bits.push(n + ' recipient' + (n === 1 ? '' : 's'));
      if (bits.length) _valores.emails = bits.join(' · ');
    } catch (e) {}
    try {
      const z = await window.BarStockZones.cargar();
      _valores.zones = z.length ? z.slice(0, 3).join(' · ') + (z.length > 3 ? ' +' + (z.length - 3) : '')
                                : 'Off · counting as usual';
    } catch (e) {}
    try {
      const T = window.BarStockTypeface;
      const f = T.FONTS.find(x => x.id === T.current());
      if (f) _valores.look = f.name;
    } catch (e) {}
    const n = vendors().length;
    if (n) _valores.delivery = n + ' vendor' + (n === 1 ? '' : 's') + ', each its own';
    _valores.size = (TAMANOS.find(t => t.id === tamanoActual()) || {}).n || '';
    _valores.fondo = nombreFondo();
    try {
      const U = window.BarStockToastUsage;
      if (U && U.almacenResumen) _valores.phonesales = textoMenuVentas(await U.almacenResumen());
    } catch (e) {}
    // Si Groceries está prendido aquí: su fila sale cuando se sabe.
    try { if (window.BarStockGroceries) await window.BarStockGroceries.cargar(); } catch (e) {}
    try { if (OS()) await OS().cargar(true); } catch (e) {}

    if (_panel === null) pintarMenu(host);
  }

  function montar(host) {
    pintar(host);
    if (_panel === null) valores(host);
  }

  // Entrar directo a un panel desde fuera (Setup del teléfono, paso 4
  // Zones y 6 People): el mismo panel de siempre, no una copia. Lo coge
  // show() al entrar; su atrás vuelve al menú de Settings.
  let _pend = null;
  function abrirPanel(p) {
    _pend = p;
    if (window.BarStockMobile && window.BarStockMobile.ir) window.BarStockMobile.ir('settings');
  }

  window.BarStockMobileSettings = { montar, abrirPanel };

  function registrar() {
    if (!window.BarStockMobile) return;
    window.BarStockMobile.register({
      id: 'settings', icon: 'ti-settings', label: 'Settings',
      tab: false, lado: 'ambos',
      mount: montar,
      show(host) { _panel = _pend || null; _pend = null; _vendor = null; montar(host); },
      atras(host, hacerlo) {
        // Desde la raíz, el gesto sale de Ajustes en vez de no hacer
        // nada: es lo que espera cualquiera que entró desde More.
        if (_panel === null) {
          if (hacerlo && window.BarStockMobile) window.BarStockMobile.volver();
          return true;
        }
        if (hacerlo) {
          if (_panel === 'delivery' && _vendor) _vendor = null;
          else if (_panel === 'busy') _panel = 'delivery';
          else { _panel = null; _vendor = null; }
          montar(host);
        }
        return true;
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', registrar);
  else registrar();
})();
