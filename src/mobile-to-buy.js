(() => {
  if (window.BarStockMobileToBuy) return;

  // ── To buy: la lista de compras en Orders ────────────────────────────
  //
  // Axel, 2026-11-15, sobre lámina: una pestaña "To buy" ANTES de Open,
  // y SÓLO si la lista tiene algo; vacía, Orders enseña las tres de
  // siempre. Una sola lista, sin agrupar por proveedor: la orden que
  // salga de ella (fase 4) va entera como LOOP, que es lo que se hace a
  // media semana. Cada línea dice cuánto, quién, cuándo y por qué, con
  // −/+ y el número que se toca (el teclado de num-pad.js: el "Order N"
  // de la app se propone, "pero se debe poder ajustar"), y ✕ para
  // quitarla (pasa a `removed`, no se borra).
  //
  // Lo que ya se pidió ("Ordered") no lleva ✕: sale solo cuando llega.
  //
  // Lo que ve todo el mundo; cambiar y quitar piden "Make and send
  // orders". Sin él, la lista se lee igual, sin botones.

  let _lista = [], _cargada = false, _cargando = null, _host = null;
  let _recien = null;   // el producto recién añadido con el +, para marcar su línea

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const G = () => window.BarStockGuest;
  const puede = (k) => { const g = G(); return !g || !g.puede || g.puede(k); };
  const quien = () => { const g = G(); return (g && g.nombre && g.nombre()) || ''; };
  const aviso = (t) => { const T = window.BarStockToast; if (T && T.show) try { T.show(t); } catch (e) {} };
  const SL = () => window.BarStockShoppingList;
  const num = (x) => { const n = Number(x) || 0; return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10); };

  // "Sat 9:40 PM", en Nueva York.
  const cuandoNY = (iso) => {
    const t = new Date(iso);
    if (isNaN(t.getTime())) return '';
    return new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short',
      hour: 'numeric', minute: '2-digit' }).format(t).replace(',', '');
  };

  const porComprar = () => _lista.filter(x => x.status === 'to_buy');

  // Lo pedido, hasta que llega: la regla vive en shopping-list.js
  // (llego), la misma que usa la revisión de Running out.
  const SLx = () => window.BarStockShoppingList;
  const ordenDe = (x) => SLx().ordenDe(x);
  const llego = (x, ahora) => SLx().llego(x, ahora);
  const pedidas = () => { const t = Date.now(); return _lista.filter(x => x.status === 'ordered' && !llego(x, t)); };

  // Cuántas líneas hay por comprar. Es lo que decide si la pestaña sale
  // y su contador; null mientras no se ha leído nunca.
  const cuantos = () => (_cargada ? porComprar().length : null);
  const pedidos = () => (_cargada ? pedidas().length : null);
  // ¿Sale la pestaña? Con algo por comprar, o con algo pedido que aún no
  // llega: si no, al pedirlo todo la pestaña se iría con lo pedido
  // dentro y no se vería (Axel, 2026-11-15).
  const visible = () => !!_cargada && (porComprar().length > 0 || pedidas().length > 0);

  // Lee la lista. Si la cifra cambia, avisa a Orders (la pestaña sale o
  // se va) y al Home (su botón). Dos lecturas a la vez son una.
  function cargar() {
    if (_cargando) return _cargando;
    const L = SL();
    if (!L || !L.leer) return Promise.resolve(_lista);
    const antes = _cargada ? porComprar().length + ':' + pedidas().length : '';
    _cargando = L.leer()
      .then(f => { _lista = Array.isArray(f) ? f : []; _cargada = true; })
      .catch(e => { console.warn('[to buy] no se pudo leer la lista:', e && e.message || e); })
      .then(() => {
        _cargando = null;
        const ahora = _cargada ? porComprar().length + ':' + pedidas().length : '';
        pintar();
        if (ahora !== antes) {
          const O = window.BarStockMobileOrders;
          if (O && O.refresh) O.refresh();
          if (window.BarStockEvents && window.BarStockEvents.emit) window.BarStockEvents.emit('toBuyCounted', {});
        }
        return _lista;
      });
    return _cargando;
  }

  // Por qué está en la lista. Lo que añade la app ("Add N to list" de
  // Running out) va como "Running out"; lo de una persona, su nota.
  function porque(x) {
    const partes = [];
    partes.push(x.reason === 'app' ? 'Running out' : (x.note || 'Running low'));
    if (x.added_by) partes.push(x.added_by);
    const c = cuandoNY(x.added_at);
    if (c) partes.push(c);
    return partes.join(' · ');
  }

  // "LOOP · CT-0220 · Sun 2:10 PM · Axel · arrives Tue 7 AM": de qué
  // orden, cuándo y quién la pidió, y cuándo llega.
  function pedidaTxt(x) {
    const o = ordenDe(x);
    const partes = [];
    if (o) { partes.push(o.vendor || ''); if (o.poNumber) partes.push(o.poNumber); }
    else partes.push('Ordered');
    const c = cuandoNY(x.status_at);
    if (c) partes.push(c);
    if (x.status_by) partes.push(x.status_by);
    if (o && o.arrivesAt) {
      const t = new Date(o.arrivesAt).getTime();
      partes.push(t - Date.now() < 5 * 60e3 ? 'arrives now' : 'arrives ' + cuandoNY(o.arrivesAt));
    }
    return partes.filter(Boolean).join(' · ');
  }

  function linea(x, ordenada) {
    const editar = !ordenada && puede('ordenes');
    return `<div class="m-tb-l${ordenada ? ' es-pedida' : ''}" data-tb="${esc(x.id)}">
      <div class="m-tb-top">
        <span class="m-tb-n">${esc(x.item_name)}</span>
        ${editar ? `<button type="button" class="m-tb-x" data-tb-x aria-label="Remove from the list">
            <i class="ti ti-x" aria-hidden="true"></i></button>` : ''}
      </div>
      <div class="m-tb-s${x.reason === 'app' ? '' : ' de-persona'}">${esc(ordenada ? pedidaTxt(x) : porque(x))}</div>
      ${editar ? `<div class="m-ord-q m-tb-q">
          <button type="button" data-tb-q="-1" aria-label="One less">−</button>
          <button type="button" class="m-tb-num" data-tb-num aria-label="Change the amount">${esc(num(x.qty))}</button>
          <button type="button" data-tb-q="1" aria-label="One more">+</button>
        </div>`
        : `<div class="m-tb-fija"><b>${esc(num(x.qty))}</b> ${ordenada ? 'ordered' : 'to buy'}</div>`}
    </div>`;
  }

  // El cuerpo de Orders es el MISMO elemento para las cuatro secciones:
  // Orders marca en él cuál está puesta, y sólo se pinta si es ésta. Sin
  // eso, una lectura que llega tarde pintaría la lista encima de Open.
  const mia = () => !!(_host && _host.isConnected && _host.dataset.sec === 'buy');

  function pintar() {
    const host = _host;
    if (!mia()) return;
    const a = porComprar(), b = pedidas();
    if (!_cargada) { host.innerHTML = '<div class="m-tb-vacio">Loading…</div>'; return; }
    if (!a.length && !b.length) {
      host.innerHTML = `<div class="m-nada"><span class="m-nada-i bien"><i class="ti ti-circle-check" aria-hidden="true"></i></span>
        <b>Nothing to buy</b><small>Add products from Running out, or with Running low on any product.</small></div>`;
      return;
    }
    // "Order N items" (fase 4, opción A): toda la lista a Quick order,
    // como LOOP, para revisar y guardar. Lo que no se quiera pedir se
    // quita antes con la ✕. Sólo quien compra.
    // Abajo, fijo donde Done, en el cristal azul (Axel, 2026-11-22: "debe
    // ir abajo como Done"), como Quick order de Open: va al FINAL, tras su
    // hueco, para que la última línea se pueda leer por encima de él.
    // Y a su derecha el + verde (Axel, 2026-12-11, lámina "To buy · add any
    // product", A con la 2): cualquier producto del inventario, de
    // cualquier proveedor, con el buscador a pantalla completa, que sale
    // del botón como el + de Open. Va sólo aquí: con la lista vacía la
    // pestaña no sale (opción 2), y lo primero se añade desde Running out
    // o Running low, como antes.
    const ir = a.length && puede('ordenes')
      ? `<div id="tbAcc">
          <button type="button" class="m-tb-go" id="tbGo" data-tb-go>Order ${a.length} item${a.length === 1 ? '' : 's'}</button>
          <button type="button" id="tbAdd" data-tb-add aria-label="Add a product"><i class="ti ti-plus" aria-hidden="true"></i></button>
        </div>` : '';
    host.innerHTML = `${a.length ? `<div class="m-tb-k">To buy · ${a.length}</div>${a.map(x => linea(x, false)).join('')}` : ''}
      ${b.length ? `<div class="m-tb-k">Ordered · ${b.length}</div>${b.map(x => linea(x, true)).join('')}` : ''}
      ${ir ? '<div class="m-tx-hueco"></div>' + ir : ''}`;
    // La línea recién añadida (o la que ya estaba y se eligió otra vez),
    // marcada un momento y a la vista. Va al final: la lista sigue el
    // orden en que se añadió cada cosa.
    if (_recien) {
      const l = [...host.querySelectorAll('[data-tb]')].find(e => {
        const x = _lista.find(y => String(y.id) === e.dataset.tb);
        return x && x.item_name === _recien && x.status === 'to_buy';
      });
      if (l) {
        _recien = null;
        l.classList.add('m-tb-nuevo');
        setTimeout(() => l.classList.remove('m-tb-nuevo'), 2400);
        if (l.scrollIntoView) l.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }
  }

  // ── Añadir cualquier producto (lámina "To buy · add any product", A) ──
  // El buscador de la app (BarStockBottleSearch, a pantalla completa) con
  // TODO el inventario; lo que ya está en la lista lo dice y sólo lleva a
  // su línea. Lo nuevo pide cuántas con el teclado de la lista, empezando
  // en par − lo que hay (el LIVE si se movió, como en todas partes), o 1
  // si está en su par. Se guarda como línea de persona con la nota
  // "Added": no hace falta migración (reason sólo es 'app' o 'person').
  function anadirOtro(btn) {
    const B = window.BarStockBottleSearch;
    if (!B || !B.abrir) { aviso('The search is not ready yet. Try again in a moment.'); return; }
    const master = ((window.state && window.state.master) || []).filter(r => r && r.item);
    const porNombre = new Map(master.map(r => [r.item, r]));
    const enLista = new Map(porComprar().map(x => [x.item_name, x]));
    const LC = window.BarStockLiveCache;
    const hay = (r) => (LC && LC.cuanto ? Number(LC.cuanto(r)) || 0 : Number(r.onHand) || 0);
    const abrir = () => B.abrir({
      pantalla: true,
      titulo: 'To buy',
      sub: 'Add to To buy',
      que: 'products',
      productos: master.map(r => r.item).sort((x, y) => x.localeCompare(y)),
      detalle: (p) => {
        const x = enLista.get(p);
        if (x) return 'Already on the list · ' + num(x.qty);
        const r = porNombre.get(p);
        if (!r) return '';
        const par = Number(r.suggested) || 0;
        return [r.vendor, num(hay(r)) + (par > 0 ? ' of ' + num(par) + ' par' : ' on hand')].filter(Boolean).join(' · ');
      },
      alElegir: (p) => {
        if (B.cerrar) B.cerrar();
        if (enLista.has(p)) { _recien = p; pintar(); return; }
        const r = porNombre.get(p);
        if (!r) return;
        const par = Number(r.suggested) || 0, h = hay(r);
        const falta = Math.ceil(par - h);
        window.BarStockNumPad.abrir({
          titulo: p,
          sub: 'How many? · ' + (h !== Number(r.onHand) ? '≈' : '') + num(h) + ' on the shelf' + (par > 0 ? ', par ' + num(par) : ''),
          inicial: String(falta >= 1 ? falta : 1),
          medias: false, cero: false,
          boton: (v) => 'Add ' + v + ' to To buy',
          guardar: async (n) => {
            const res = await SL().anadir({ item: p, qty: n, motivo: 'person', nota: 'Added', por: quien() });
            if (res && res.ok) _recien = p;
            return res;
          }
        });
      }
    });
    const O = window.BarStockMobileOrders;
    if (btn && O && O.salirDelBoton) O.salirDelBoton(btn, abrir); else abrir();
  }

  async function guardarQty(x, q) {
    if (!(q > 0)) return { ok: false, error: 'The amount has to be more than zero.' };
    const antes = x.qty;
    x.qty = q;
    pintar();
    const r = await SL().cambiar(x.id, q, quien());
    if (!r.ok) { x.qty = antes; pintar(); }
    return r;
  }

  function pedirTodo() {
    const Q = window.BarStockMobileQuick;
    if (!Q || !Q.precargar) { aviso('Quick order is not ready yet. Try again in a moment.'); return; }
    const r = Q.precargar(porComprar().map(x => ({ id: x.id, item: x.item_name, qty: x.qty })));
    if (r && r.faltan && r.faltan.length) aviso('Not in the inventory anymore: ' + r.faltan.join(', '));
  }

  function alTocar(ev) {
    const b = ev.target.closest && ev.target.closest('button');
    if (b && b.hasAttribute('data-tb-go')) { if (puede('ordenes')) pedirTodo(); return; }
    if (b && b.hasAttribute('data-tb-add')) { if (puede('ordenes')) anadirOtro(b); return; }
    const l = ev.target.closest && ev.target.closest('[data-tb]');
    if (!b || !l || !puede('ordenes')) return;
    const x = _lista.find(y => String(y.id) === l.dataset.tb);
    if (!x || x.status !== 'to_buy') return;
    if (b.hasAttribute('data-tb-q')) {
      const q = (Number(x.qty) || 0) + Number(b.dataset.tbQ);
      // Menos de 1 no: quitar la línea es la ✕, y bajar a 0 sin querer
      // la haría desaparecer de un toque.
      if (q < 1) return;
      guardarQty(x, q).then(r => { if (!r.ok) aviso('Not saved: ' + (r.error || 'unknown error')); });
    } else if (b.hasAttribute('data-tb-num')) {
      window.BarStockNumPad.abrir({
        titulo: x.item_name, sub: 'How many to buy?', inicial: num(x.qty),
        medias: false, cero: false,
        boton: (v) => 'Buy ' + v,
        guardar: (n) => guardarQty(x, n)
      });
    } else if (b.hasAttribute('data-tb-x')) {
      b.disabled = true;
      SL().quitar(x.id, quien()).then(r => {
        if (!r.ok) { aviso('Not removed: ' + (r.error || 'unknown error')); b.disabled = false; return; }
        _lista = _lista.filter(y => y !== x);
        pintar();
        // Sin nada por comprar, la pestaña se va y Orders vuelve a Open.
        const O = window.BarStockMobileOrders;
        if (O && O.refresh) O.refresh();
        if (window.BarStockEvents && window.BarStockEvents.emit) window.BarStockEvents.emit('toBuyCounted', {});
      });
    }
  }

  // Orders la monta en su cuerpo, como Sent e Invoices.
  function montar(cuerpo) {
    _host = cuerpo;
    if (!cuerpo.dataset.tbOyente) {
      cuerpo.dataset.tbOyente = '1';
      cuerpo.addEventListener('click', (ev) => { if (_host === cuerpo && mia()) alTocar(ev); });
    }
    pintar();
    cargar();
  }

  // Cuando alguien la cambia (Running out, Running low, otra pestaña):
  // se vuelve a leer, y Orders y el Home se enteran por cargar().
  function enganchar() {
    if (window.BarStockEvents && window.BarStockEvents.on) window.BarStockEvents.on('shoppingListUpdated', () => cargar());
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', enganchar);
  else enganchar();

  // La línea viva de un producto (por comprar o pedida), o null. La
  // tarjeta de "Do we have" la usa para decir que ya está en la lista.
  const deProducto = (item) => porComprar().find(x => x.item_name === item) || pedidas().find(x => x.item_name === item) || null;

  // ── El escritorio (desk-tobuy.js, lámina "To buy · desktop", B) ──
  // La MISMA lista y las mismas reglas (qué está por comprar, qué pedido
  // sigue sin llegar, el porqué de cada línea, cambiar y quitar); allí
  // sólo cambia cómo se pinta.
  const escritorio = {
    porComprar, pedidas, porque, pedidaTxt, puede: () => puede('ordenes'),
    cantidad: (x, q) => guardarQty(x, q),
    quitar(x) {
      return SL().quitar(x.id, quien()).then(r => {
        if (!r.ok) return r;
        _lista = _lista.filter(y => y !== x);
        const O = window.BarStockMobileOrders;
        if (O && O.refresh) O.refresh();
        if (window.BarStockEvents && window.BarStockEvents.emit) window.BarStockEvents.emit('toBuyCounted', {});
        return r;
      });
    }
  };

  window.BarStockMobileToBuy = { montar, cargar, cuantos, pedidos, visible, deProducto, escritorio };
})();
