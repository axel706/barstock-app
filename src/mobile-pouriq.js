(() => {
  if (window.BarStockMobilePourIq) return;

  // ── Pour·IQ en el teléfono (Axel, 2026-12-13) ─────────────────────────
  //
  // "Vamos a trabajar en la pantalla de pour iq para movil y escritorio,
  // conservando todas las funciones actuales, protagonismo para review
  // one by one." Lámina aprobada ("Constrúyelo de una vez"):
  //
  //   - More › Pour·IQ abre con la revisión al frente: una línea que dice
  //     cuántos productos esperan su paso, los chips de proveedor y LA
  //     TARJETA, con las dos de atrás asomando como un mazo. Raise / Lower
  //     y Skip van en la tarjeta: la aplicada baja, la saltada se va a la
  //     izquierda y la de atrás pasa al frente.
  //   - Full screen (arriba a la derecha de la tarjeta, o tocar la botella
  //     o el nombre): la tarjeta entera, con el porqué, lo usado por semana
  //     y el precio; Skip y Raise abajo, siguiendo con la siguiente.
  //   - Debajo: To raise / To lower, lo que libera esta semana y en total,
  //     y "Everything else": la lista completa (con Apply en cada fila y
  //     sus filtros), On par, Done this week, Still learning, Never
  //     ordered (hoy escondidos en el escritorio) y Apply all, que pregunta.
  //
  // No calcula nada: lee y aplica con PourIqSection (par-intelligence-
  // section.js), lo mismo que el escritorio. Un paso por semana, la misma
  // regla. Los saltados vuelven la próxima vez que se abre Pour·IQ.

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const P = () => window.PourIqSection;
  const M = () => window.BarStockMobile;
  const H = () => window.BarStockProductHero;
  const toast = (x) => { if (window.BarStockToast) window.BarStockToast.show(x); };
  const G = (k) => { const g = window.BarStockGuest; return !g || !g.puede || g.puede(k); };
  // Mover un par es editar el producto (el mismo permiso que el par de
  // Inventory); el dinero, el de siempre.
  const puedeCambiar = () => G('editar_productos');
  const veDinero = () => G('ver_dinero');
  const ESPERA = 360;   // lo que tarda en irse una tarjeta (el CSS)

  let _host = null, _vista = 'inicio', _vendor = 'ALL', _dir = 'under', _grupo = 'on';
  let _saltados = new Set();
  let _sesion = { up: 0, dn: 0, sk: 0, libera: 0 };
  let _hechosAqui = 0;          // los de este proveedor, para el "3 OF 39"
  let _ocupado = false;         // una tarjeta yéndose: nadie repinta
  let _fs = null;               // la pantalla completa: { key, dir, el }

  const clave = (it) => P().claveDe(it);
  const nombreLoc = () => (window.BARSTOCK_CONFIG && window.BARSTOCK_CONFIG.LOCATION_NAME) || '';
  const vend = (v) => P().nombreVendor(v);
  const plural = (n, s) => n + ' ' + s + (n === 1 ? '' : 's');
  const dinero = (n) => P().dinero(n);
  const uso = (x) => x == null ? '—' : (Math.round(x * 10) / 10).toString();

  // ── Fuera del ciclo (fase 3, Axel 2026-12-14) ──
  //
  // Lo comprado entre órdenes 2 veces o más en las últimas 4 semanas (el
  // perfil de la noche, ritmo.fueraDeCiclo): un chip "Off-cycle N×" en
  // la tarjeta y en Full list, junto a "Ran out" y "Erratic", y un filtro
  // "Off-cycle" con los proveedores. El filtro es un valor más de
  // _vendor ('OFF'): todos los proveedores, sólo lo comprado fuera.
  // Raise y Skip, como siempre. Sin perfil, nada de esto sale.
  const RT = () => window.BarStockRitmo;
  let _fuera = new Map(), _rtPedido = false;
  function prepararFuera() {
    if (_rtPedido || !RT()) return;
    _rtPedido = true;
    RT().preparar().then(p => {
      _fuera = p ? RT().fueraDeCiclo(p) : new Map();
      if (_fuera.size && _host && _host.classList.contains('on') && !_ocupado && !_fs) pintar();
    }).catch(() => {});
  }
  const fuera = (it) => (RT() && it ? _fuera.get(RT().norm(it.item)) : null);
  function pend(o) {
    const off = o.vendor === 'OFF';
    const l = P().pendientes(Object.assign({}, o, { vendor: off ? 'ALL' : o.vendor }));
    return off ? l.filter(it => fuera(it)) : l;
  }
  function chipsVend(vendors) {
    const n = _fuera.size ? P().pendientes({ vendor: 'ALL' }).filter(it => fuera(it)).length : 0;
    if (_vendor === 'OFF' && !n) _vendor = 'ALL';
    const nombre = (v) => (v === 'ALL' ? 'All vendors' : vend(v));
    return '<div class="m-chips mpq-vch" id="mpqVend">' +
      '<button type="button" class="m-chip' + (_vendor === 'ALL' ? ' on' : '') + '" data-v="ALL">All vendors</button>' +
      (n ? '<button type="button" class="m-chip mpq-offc' + (_vendor === 'OFF' ? ' on' : '') + '" data-v="OFF">Off-cycle<em>' + n + '</em></button>' : '') +
      vendors.map(v => '<button type="button" class="m-chip' + (_vendor === v ? ' on' : '') + '" data-v="' + esc(v) + '">' + esc(nombre(v)) + '</button>').join('') + '</div>';
  }
  const vendTxt = (v) => (v === 'ALL' ? 'All vendors' : v === 'OFF' ? 'Off-cycle' : vend(v));

  function cola(dir) {
    return pend({ vendor: _vendor, dir }).filter(it => !_saltados.has(clave(it)));
  }
  function porClave(k) {
    const d = P().datos();
    return d.items.find(it => clave(it) === k) || null;
  }

  // ── La cabecera: el nombre en la banda, como Costs ──
  function cabecera(sub, aviso, atras) {
    const m = M();
    if (m && m.enBanda && m.enBanda('Pour·IQ', sub, aviso)) {
      if (m.alVolverBanda) m.alVolverBanda(atras);
      return '';
    }
    return m && m.cabecera ? m.cabecera({ volverA: 'More', titulo: 'Pour·IQ' }) : '<div class="m-inv-t">Pour·IQ</div>';
  }
  const aMas = () => { const m = M(); if (m && m.volver) m.volver(); };
  const aInicio = () => { _vista = 'inicio'; pintar(); };

  // ── Las piezas ──
  function senales(it, clase) {
    const f = fuera(it);
    return (f ? '<span class="' + clase + ' off">Off-cycle ' + f.veces + '\u00d7</span>' : '') +
      P().senales(it).map(s => '<span class="' + clase + ' ' + s.k + '">' + esc(s.t) + '</span>').join('');
  }
  function botella(it) {
    const h = H();
    if (!h || !h.siluetaGrande || !h.tono) return '';
    return h.siluetaGrande(it, h.tono(it).c);
  }
  function impacto(it) {
    const p = it._piq;
    if (p.adjustment > 0) {
      const d = P().diasQueQuedan(it);
      return '<span class="mpq-imp rd">' + (d !== null ? plural(d, 'day') + ' of stock left' : 'Running low') + '</span>';
    }
    return veDinero() ? '<span class="mpq-imp ok">Frees ' + dinero(P().libera(it)) + ' this week</span>' : '<span class="mpq-imp ok">Too much on the shelf</span>';
  }
  const verbo = (it) => (it._piq.adjustment > 0 ? 'Raise' : 'Lower') + ' to ' + (it._piq.currentSuggested + it._piq.adjustment);
  const sube = (it) => it._piq.adjustment > 0;

  // Una tarjeta del mazo. `vacia`: sólo la forma (la tercera, que apenas
  // asoma): pintar su botella sería trabajo que no se ve.
  function tarjeta(it, pos, n, total, vacia) {
    if (vacia) return '<div class="mpq-c p-' + pos + '" aria-hidden="true"></div>';
    const p = it._piq, k = esc(clave(it));
    const botones = puedeCambiar()
      ? '<div class="mpq-cbt"><button type="button" class="sk" data-sk="' + k + '">Skip</button>' +
        '<button type="button" class="ap' + (sube(it) ? '' : ' dn') + '" data-ap="' + k + '">' + verbo(it) + '</button></div>'
      : '<div class="mpq-nota">Changing a par is not in your access.</div>';
    return '<div class="mpq-c p-' + pos + '"' + (pos ? ' aria-hidden="true"' : '') + '>' +
      '<div class="mpq-chd"><span class="k"><b>' + n + '</b> OF <b>' + total + '</b> · ' + esc(vend(it.vendor).toUpperCase()) + '</span>' +
        '<button type="button" class="mpq-fs" data-fs="' + k + '"><i class="ti ti-arrows-maximize" aria-hidden="true"></i>Full screen</button></div>' +
      '<button type="button" class="mpq-ctop" data-fs="' + k + '"><span class="bt">' + botella(it) + '</span><span class="tx">' +
        '<span class="nm">' + esc(it.item) + '</span>' +
        '<span class="vd">Uses ' + uso(p.avgUsed) + ' a week · target ' + (p.optimal ?? '—') + '</span>' +
        '<span class="st' + (sube(it) ? '' : ' dn') + '">' + p.currentSuggested + ' <i class="ti ti-arrow-right" aria-hidden="true"></i> ' + (p.currentSuggested + p.adjustment) + ' <small>par</small></span>' +
        impacto(it) +
        '<span class="sg">' + senales(it, 'mpq-sig') + '</span></span></button>' +
      botones + '</div>';
  }

  function resumenSesion() {
    const s = _sesion;
    return '<div class="mpq-q3"><div><span>Raised</span><b class="am">' + s.up + '</b></div><div><span>Lowered</span><b class="ok">' + s.dn + '</b></div><div><span>Skipped</span><b>' + s.sk + '</b></div></div>' +
      (s.libera > 0 && veDinero() ? '<div class="mpq-imp ok mpq-libero">' + dinero(s.libera) + ' freed this week</div>' : '');
  }

  // El final del mazo: lo hecho, y los saltados para volver a verlos.
  function fin(d) {
    const quedan = pend({ vendor: _vendor }).length;
    const hizo = _sesion.up + _sesion.dn + _sesion.sk > 0;
    return '<div class="mpq-c mpq-fin p-0"><div class="ok"><i class="ti ti-check" aria-hidden="true"></i></div>' +
      (hizo ? '<b>Review complete</b>' + resumenSesion() : '<b>Nothing to change' + (_vendor === 'ALL' ? '' : ' for ' + esc(vendTxt(_vendor))) + ' this week</b>' +
        '<span>Every product is on par, waiting for next week or still learning.</span>') +
      (quedan ? '<div class="mpq-cbt"><button type="button" class="ap" data-otra>Review the ' + plural(quedan, 'skipped one') + ' again</button></div>' : '') +
      '</div>';
  }

  // ── Inicio: la revisión al frente ──
  function pintarInicio() {
    const h = _host, d = P().datos();
    const cab = cabecera(nombreLoc(), d.counts.over + d.counts.under ? (d.counts.over + d.counts.under) + ' to change' : '', aMas);
    if (!d.hayDatos) { h.innerHTML = cab + '<div class="m-ipie">Pour·IQ needs your inventory. It shows here once it has loaded.</div>'; return; }
    const todos = pend({ vendor: _vendor });
    const c = cola();
    const total = c.length + _hechosAqui;
    const vendors = d.vendors;
    if (_vendor !== 'ALL' && _vendor !== 'OFF' && vendors.indexOf(_vendor) < 0 && !todos.length) _vendor = 'ALL';
    const chips = vendors.length > 1 || _fuera.size ? chipsVend(vendors) : '';
    const n = d.counts.over + d.counts.under;
    const lead = n
      ? 'This week\'s review: ' + plural(n, 'product') + ' to adjust, one step each. Raise or lower right on the card, or skip it.'
      : 'Nothing to adjust this week. Pour·IQ checks again with each weekly count.';
    const mazo = c.length
      ? c.slice(0, 3).map((it, i) => tarjeta(it, i, _hechosAqui + i + 1, total, i === 2)).reverse().join('')
      : fin(d);
    const sub = pend({ vendor: _vendor, dir: 'under' }).length, baja = pend({ vendor: _vendor, dir: 'over' }).length;
    const dinStat = veDinero()
      ? '<div><b class="ok">' + dinero(d.libera) + '</b><span>frees this week</span></div><div><b>' + dinero(d.total) + '</b><span>in all · ' + plural(d.semanas, 'wk') + '</span></div>'
      : '';
    h.innerHTML = cab +
      '<div class="mpq-lead">' + lead + '</div>' + chips +
      '<div class="mpq-stack" id="mpqStack">' + mazo + '</div>' +
      '<div class="m-cnt-car mpq-sum"><div class="mk-duo"><div><span class="m-cnt-k">To raise</span><div class="m-cnt-big am">' + sub + '</div><small>Running short</small></div>' +
        '<div><span class="m-cnt-k">To lower</span><div class="m-cnt-big ok">' + baja + '</div><small>Money on the shelf</small></div></div>' +
        '<div class="m-cnt-mini' + (veDinero() ? '' : ' mk-2') + '">' + dinStat + '<div><b>' + d.counts.on + '</b><span>on par</span></div>' + (veDinero() ? '' : '<div><b>' + d.counts.adjusted + '</b><span>done this week</span></div>') + '</div></div>' +
      '<div class="m-lab">Everything else</div>' +
      item('ti-list-details', 'Full list', 'Every change, with Apply on each row', n, 'am', ' data-ir="lista"') +
      item('ti-circle-check', 'On par', 'Within one bottle of where it should be', d.counts.on, 'ok', ' data-grupo="on"') +
      item('ti-history', 'Done this week', 'Changed this week, back next week', d.counts.adjusted, '', ' data-grupo="adjusted"') +
      item('ti-hourglass', 'Still learning', 'Needs 4 normal weeks before it suggests', d.counts.observing, '', ' data-grupo="observing"') +
      item('ti-zzz', 'Never ordered', 'Has a par but no order in 4 weeks', d.counts.review, '', ' data-grupo="review"') +
      (puedeCambiar() && todos.length ? item('ti-checks', 'Apply all ' + todos.length + ' at once', 'Asks first' + (_vendor === 'ALL' ? '' : '. Only ' + vendTxt(_vendor)), '', '', ' data-todos') : '');
    alto();
    enlazar(h);
  }
  const item = (ico, t, sub, n, cls, extra) => '<button type="button" class="m-item mpq-item"' + (extra || '') + '><i class="ti ' + ico + '" aria-hidden="true"></i>' +
    '<span class="m-item-t">' + esc(t) + '<small>' + esc(sub) + '</small></span>' +
    (n !== '' && n != null ? '<span class="mpq-n ' + (cls || '') + '">' + n + '</span>' : '') +
    '<i class="ti ti-chevron-right m-chev" aria-hidden="true"></i></button>';

  // La caja del mazo mide lo que la tarjeta de delante: las de atrás son
  // absolutas y no la empujan.
  function alto() {
    const st = _host && _host.querySelector('#mpqStack');
    const f = st && st.querySelector('.p-0');
    if (st && f) st.style.height = f.offsetHeight + 'px';
  }

  function enlazar(h) {
    h.querySelectorAll('#mpqVend [data-v]').forEach(b => { b.onclick = () => { _vendor = b.dataset.v; _hechosAqui = 0; pintar(); }; });
    h.querySelectorAll('[data-ir="lista"]').forEach(b => { b.onclick = () => { _vista = 'lista'; pintar(); }; });
    h.querySelectorAll('[data-grupo]').forEach(b => { b.onclick = () => { _vista = 'grupo'; _grupo = b.dataset.grupo; pintar(); }; });
    h.querySelectorAll('[data-todos]').forEach(b => { b.onclick = () => aplicarTodos(); });
    h.querySelectorAll('[data-otra]').forEach(b => { b.onclick = () => { _saltados.clear(); _hechosAqui = 0; pintar(); }; });
    h.querySelectorAll('#mpqStack [data-fs]').forEach(b => { b.onclick = () => abrirPantalla(b.dataset.fs); });
    h.querySelectorAll('#mpqStack [data-ap]').forEach(b => { b.onclick = () => enMazo(b.dataset.ap, 'ap'); });
    h.querySelectorAll('#mpqStack [data-sk]').forEach(b => { b.onclick = () => enMazo(b.dataset.sk, 'sk'); });
  }

  // Aplicar o saltar en el mazo: la de delante se va (abajo si se aplicó,
  // a la izquierda si se saltó) y las de atrás avanzan un puesto.
  async function enMazo(k, que) {
    if (_ocupado) return;
    const it = porClave(k);
    const st = _host && _host.querySelector('#mpqStack');
    if (!it || !st) return;
    _ocupado = true;
    const frente = st.querySelector('.p-0');
    if (frente) frente.classList.add(que === 'ap' ? 'out-ap' : 'out-sk');
    const p1 = st.querySelector('.p-1'), p2 = st.querySelector('.p-2');
    if (p1) { p1.classList.replace('p-1', 'p-0'); p1.removeAttribute('aria-hidden'); }
    if (p2) p2.classList.replace('p-2', 'p-1');
    if (p1) st.style.height = p1.offsetHeight + 'px';
    const espera = new Promise(r => setTimeout(r, ESPERA));
    try {
      if (que === 'ap') await hacer(it);
      else saltar(it);
      _hechosAqui++;
    } catch (e) {
      toast('Could not change the par of ' + it.item + '. Try again.');
    }
    await espera;
    _ocupado = false;
    pintar();
  }
  async function hacer(it) {
    const s = sube(it);
    const libera = s ? 0 : P().libera(it);
    await P().aplicar(it);
    if (s) _sesion.up++; else { _sesion.dn++; _sesion.libera += libera; }
  }
  function saltar(it) { _saltados.add(clave(it)); _sesion.sk++; }

  // ── Full list: To raise / To lower, con Apply en cada fila ──
  function pintarLista() {
    const h = _host;
    const sub = pend({ vendor: _vendor, dir: 'under' }), baja = pend({ vendor: _vendor, dir: 'over' });
    const lista = _dir === 'under' ? sub : baja;
    const d = P().datos();
    const cab = cabecera('Full list · ' + nombreLoc(), '', aInicio);
    const chips = d.vendors.length > 1 || _fuera.size ? chipsVend(d.vendors) : '';
    // "See it in the LOOP order" (un-numero.js): el par es cuánto tener; lo
    // que hay que comprar ahora está en la orden, con su número.
    const un = window.BarStockUnNumero;
    if (un) un.preparar();
    const irA = (it) => {
      const r = un && un.listo() && ((window.state && window.state.master) || []).find(x => x && x.item === it.item && x.vendor === it.vendor);
      if (!r || !un.resumen(r.vendor).lineas.some(l => l.r === r)) return '';
      return '<button type="button" class="mpq-ord" data-ord="' + esc(r.item) + '" data-ov="' + esc(r.vendor) + '">See it in the ' + esc(r.vendor) + ' order ›</button>';
    };
    const fila = (it) => {
      const p = it._piq, k = esc(clave(it));
      const d2 = P().diasQueQuedan(it);
      const der = sube(it)
        ? '<span class="m-hcard-a mpq-rd">' + (d2 !== null ? plural(d2, 'day') : '—') + '</span><span class="m-hcard-m">left</span>'
        : (veDinero() ? '<span class="m-hcard-a mpq-ok">' + dinero(P().libera(it)) + '</span><span class="m-hcard-m">frees</span>' : '');
      return '<div class="m-hcard mpq-fila" role="button" tabindex="0" data-fs="' + k + '"><span class="m-hcard-l"><span class="m-hcard-v">' + esc(it.item) + '</span>' +
        '<span class="m-hcard-m">' + esc(vend(it.vendor)) + ' · par ' + p.currentSuggested + ' → <b>' + (p.optimal ?? '—') + '</b> · ' + uso(p.avgUsed) + ' a week</span>' +
        '<span class="mpq-sgs">' + senales(it, 'mpq-sig') + '</span></span>' +
        '<span class="m-hcard-r">' + der + (puedeCambiar() ? '<button type="button" class="mpq-ap' + (sube(it) ? '' : ' dn') + '" data-ap="' + k + '">' + verbo(it) + '</button>' : '') + '</span>' + irA(it) + '</div>';
    };
    // ── Las pestañas y los proveedores, pegados bajo el header ──
    //
    // Axel (2026-12-13, sobre su captura): "esta parte debería ser
    // sticky como en inventory u orders, lo que está debajo hace
    // scroll". Es lo mismo que Inventory y Orders: la lista lleva su
    // propio scroll (#mpqScroll) y el bloque (#mpqPeg) se pega con
    // position: sticky DENTRO de ella, con el desenfoque detrás. Lo hace
    // band-dock.js; el nombre ya está en la banda (enBanda), así que va
    // sin nombre, como el bloque de un detalle de Orders.
    //
    // El marco se arma una vez y se queda mientras se esté en la lista:
    // así Apply en una fila de abajo no te devuelve arriba. Cambiar de
    // pestaña o de proveedor sí vuelve arriba: es otra lista.
    let sc = h.querySelector(':scope > #mpqScroll');
    if (!sc) {
      h.innerHTML = '<div id="mpqScroll">' + cab + '<div id="mpqPeg"></div><div id="mpqCuerpo"></div></div>';
      sc = h.querySelector('#mpqScroll');
    }
    const peg = sc.querySelector('#mpqPeg'), cuerpo = sc.querySelector('#mpqCuerpo');
    peg.innerHTML =
      '<div class="m-sx-tabs mpq-tabs" role="tablist"><button type="button" role="tab" data-dir="under" class="' + (_dir === 'under' ? 'on' : '') + '">To raise<em>' + sub.length + '</em></button>' +
        '<button type="button" role="tab" data-dir="over" class="' + (_dir === 'over' ? 'on' : '') + '">To lower<em>' + baja.length + '</em></button></div>' + chips;
    cuerpo.innerHTML =
      (lista.length
        ? (un ? '<div class="mpq-lead">The par is how many to keep on the shelf. How many to buy now is in the order.</div>' : '') + '<div class="m-lab">' + (_dir === 'under' ? 'Runs out first at the top' : 'Most money freed at the top') + '</div>' + lista.map(fila).join('')
        : '<div class="m-ipie">Nothing ' + (_dir === 'under' ? 'to raise' : 'to lower') + (_vendor === 'ALL' ? '' : ' for ' + esc(vendTxt(_vendor))) + ' this week.</div>') +
      (lista.length && puedeCambiar()
        ? '<div class="m-tx-hueco"></div><button type="button" class="m-set-save" id="msSave"><i class="ti ti-cards" aria-hidden="true"></i>Review these one by one<em>' + lista.length + '</em></button>' : '');
    const D = window.BarStockBandDock;
    if (D && D.enganchar) D.enganchar({ pantalla: h, scroll: sc, pegado: peg, siempre: true });
    const arriba = () => { const s2 = h.querySelector('#mpqScroll'); if (s2) s2.scrollTop = 0; };
    h.querySelectorAll('[data-dir]').forEach(b => { b.onclick = () => { _dir = b.dataset.dir; pintar(); arriba(); }; });
    h.querySelectorAll('#mpqVend [data-v]').forEach(b => { b.onclick = () => { _vendor = b.dataset.v; _hechosAqui = 0; pintar(); arriba(); }; });
    h.querySelectorAll('.mpq-fila').forEach(r => {
      r.onclick = (ev) => { if (ev.target.closest('[data-ap], [data-ord]')) return; abrirPantalla(r.dataset.fs, _dir); };
      r.onkeydown = (ev) => { if (ev.key === 'Enter' && ev.target === r) abrirPantalla(r.dataset.fs, _dir); };
    });
    h.querySelectorAll('.mpq-fila [data-ord]').forEach(b => {
      b.onclick = () => { const O = window.BarStockMobileOrders; if (O && O.abrirLinea) O.abrirLinea(b.dataset.ov, b.dataset.ord); };
    });
    h.querySelectorAll('.mpq-fila [data-ap]').forEach(b => {
      b.onclick = async (ev) => {
        ev.stopPropagation();
        if (_ocupado) return;
        const it = porClave(b.dataset.ap);
        if (!it) return;
        _ocupado = true; b.disabled = true;
        try { await hacer(it); toast('Par of ' + it.item + ' is now ' + it._piq.currentSuggested); }
        catch (e) { toast('Could not change the par of ' + it.item + '. Try again.'); }
        _ocupado = false;
        pintar();
      };
    });
    const go = h.querySelector('#msSave');
    if (go) go.onclick = () => introYRevisar(_dir, lista.length);
  }

  // ── Lo que no cambia esta semana ──
  const GRUPOS = [
    ['on', 'On par', 'Within one bottle of where Pour·IQ thinks the par should be.'],
    ['adjusted', 'Done', 'Changed this week. One step per week: they come back next week if they still need to move.'],
    ['observing', 'Learning', 'Pour·IQ needs 4 normal weeks before it suggests a par. Event weeks don\'t count.'],
    ['review', 'Never', 'Has a par but wasn\'t ordered in 4 normal weeks. Worth a look: keep the par or set it to 0 in Inventory.']
  ];
  function pintarGrupo() {
    const h = _host, d = P().datos();
    const g = GRUPOS.find(x => x[0] === _grupo) || GRUPOS[0];
    const lista = P().deEstado(g[0], 'ALL');
    const cab = cabecera('Not changing this week', '', aInicio);
    const fila = (it) => {
      const p = it._piq;
      let m = '', der = '';
      if (g[0] === 'on') { m = 'par ' + p.currentSuggested + ' · ' + uso(p.avgUsed) + ' a week'; }
      else if (g[0] === 'adjusted') {
        const f = P().pasosQueFaltan(it);
        m = 'par now ' + p.currentSuggested + (p.optimal != null ? ' · target ' + p.optimal : '');
        der = '<span class="m-hcard-a mpq-big">' + (p.optimal == null || Math.abs(p.currentSuggested - p.optimal) <= 1 ? 'on par' : plural(f + 1, 'wk')) + '</span><span class="m-hcard-m">' + (p.optimal == null || Math.abs(p.currentSuggested - p.optimal) <= 1 ? '' : 'to go') + '</span>';
      } else if (g[0] === 'observing') {
        m = 'par ' + (Number(it.suggested) || 0);
        der = '<span class="m-hcard-a mpq-big">' + (p.weeksNormal || 0) + ' of 4</span><span class="m-hcard-m">weeks</span>';
      } else { m = 'par ' + (Number(it.suggested) || 0) + ' · no order in 4 weeks'; }
      return '<div class="m-hcard mpq-wat"><span class="m-hcard-l"><span class="m-hcard-v">' + esc(it.item) + '</span><span class="m-hcard-m">' + esc(vend(it.vendor)) + ' · ' + m + '</span></span>' +
        (der ? '<span class="m-hcard-r">' + der + '</span>' : '') + '</div>';
    };
    // ── Las pestañas y su explicación, pegadas bajo el header ──
    //
    // Axel (2026-12-13, sobre su captura de esta pantalla): "lo mismo con
    // este", después de pegar las de Full list. El mismo patrón: la lista
    // con su propio scroll (#mpqgScroll) y el bloque (#mpqgPeg) pegado
    // con position: sticky dentro de ella, por band-dock.js, sin nombre
    // porque el título ya está en la banda. La línea que explica la
    // pestaña va con ellas: dice qué es lo que estás viendo debajo.
    // Ids propios y no los de Full list: cada vista arma su marco.
    let sc = h.querySelector(':scope > #mpqgScroll');
    if (!sc) {
      h.innerHTML = '<div id="mpqgScroll">' + cab + '<div id="mpqgPeg"></div><div id="mpqgCuerpo"></div></div>';
      sc = h.querySelector('#mpqgScroll');
    }
    const peg = sc.querySelector('#mpqgPeg'), cuerpo = sc.querySelector('#mpqgCuerpo');
    peg.innerHTML =
      '<div class="m-sx-tabs mpq-tabs" role="tablist">' + GRUPOS.map(x => '<button type="button" role="tab" data-g="' + x[0] + '" class="' + (x[0] === g[0] ? 'on' : '') + '">' + x[1] + '<em>' + (d.counts[x[0]] || 0) + '</em></button>').join('') + '</div>' +
      '<div class="m-ipie mpq-expl">' + esc(g[2]) + '</div>';
    cuerpo.innerHTML = lista.length ? lista.map(fila).join('') : '<div class="m-ipie">None right now.</div>';
    const D = window.BarStockBandDock;
    if (D && D.enganchar) D.enganchar({ pantalla: h, scroll: sc, pegado: peg, siempre: true });
    // Otra pestaña es otra lista: vuelve arriba.
    h.querySelectorAll('[data-g]').forEach(b => { b.onclick = () => { _grupo = b.dataset.g; pintar(); const s2 = h.querySelector('#mpqgScroll'); if (s2) s2.scrollTop = 0; }; });
  }

  // ── Apply all: pregunta en una hoja, como la lámina ──
  function aplicarTodos() {
    const lista = pend({ vendor: _vendor });
    if (!lista.length || !puedeCambiar()) return;
    const sub = lista.filter(sube).length, baja = lista.length - sub;
    const libera = lista.filter(it => !sube(it)).reduce((s, it) => s + P().libera(it), 0);
    const vieja = document.getElementById('mSheet');
    if (vieja) vieja.remove();
    const sh = document.createElement('div');
    sh.className = 'm-sheet mpq-sh';
    sh.id = 'mSheet';
    sh.innerHTML = '<div class="m-sheet-bg"></div><div class="m-sheet-box" role="dialog" aria-label="Apply all"><div class="m-sheet-grip"></div>' +
      '<div class="m-kp-t">Apply all ' + plural(lista.length, 'change') + '?</div>' +
      '<div class="m-kp-s">Each product moves one step toward its target. Nothing is ordered; only the par changes.</div>' +
      '<div class="m-ts-r"><span class="n">Raise</span><span class="v"><b>' + plural(sub, 'product') + '</b></span></div>' +
      '<div class="m-ts-r"><span class="n">Lower</span><span class="v"><b>' + plural(baja, 'product') + (veDinero() && libera ? ' · frees ' + dinero(libera) : '') + '</b></span></div>' +
      '<div class="m-ts-r"><span class="n">Vendor</span><span class="v"><b>' + esc(vendTxt(_vendor)) + '</b></span></div>' +
      '<div class="mpq-shb"><button type="button" class="no">Cancel</button><button type="button" class="si">Apply ' + lista.length + '</button></div></div>';
    document.body.appendChild(sh);
    const cerrar = () => sh.remove();
    if (window.BarStockSheet && window.BarStockSheet.enganchar) window.BarStockSheet.enganchar(sh, cerrar);
    sh.querySelector('.m-sheet-bg').onclick = cerrar;
    sh.querySelector('.no').onclick = cerrar;
    const si = sh.querySelector('.si');
    si.onclick = async () => {
      si.disabled = true; si.textContent = 'Applying…';
      const r = await P().aplicarVarios(lista);
      cerrar();
      toast(r.failed.length ? r.ok + ' applied. ' + r.failed.length + ' could not change: ' + r.failed.slice(0, 2).join(', ') : plural(r.ok, 'par') + ' changed');
      pintar();
    };
  }

  // ── La tarjeta a pantalla completa ──
  //
  // La de Do we have (.m-ed.m-edf): la botella grande arriba, cada bloque
  // en su caja, Skip y Raise fijos abajo (los de Received y Add to order).
  // Aplicar o saltar pasa a la siguiente del mismo montón; al final, el
  // resumen. La X de la banda (o atrás) cierra.
  function abrirPantalla(k, dir) {
    cerrarPantalla(true);
    const ed = document.createElement('div');
    ed.className = 'm-ed m-edf mpq-ed';
    ed.setAttribute('role', 'dialog');
    ed.setAttribute('aria-label', 'Review one by one');
    _host.appendChild(ed);
    _fs = { key: k || null, dir: dir || null, el: ed };
    const m = M();
    if (m && m.enBanda) m.enBanda('Review one by one', '');
    if (m && m.alVolverBanda) m.alVolverBanda(() => cerrarPantalla());
    const x = document.querySelector('#mBandAtras i');
    if (x) x.className = 'ti ti-x';
    pintarPantalla();
  }
  function cerrarPantalla(sinPintar) {
    if (!_fs) return;
    if (_fs.el) _fs.el.remove();
    if (_fs.intro) clearTimeout(_fs.intro);
    _fs = null;
    const x = document.querySelector('#mBandAtras i');
    if (x) x.className = 'ti ti-chevron-left';
    if (!sinPintar) pintar();
  }
  function actualFs() {
    if (_fs.key) {
      const it = porClave(_fs.key);
      if (it && (it._piq.status === 'over' || it._piq.status === 'under') && !_saltados.has(_fs.key)) return it;
      _fs.key = null;
    }
    return cola(_fs.dir)[0] || null;
  }

  // Lo usado cada semana (las 9 últimas), con el par de ahora y la meta.
  function grafica(sem, par, meta) {
    const w = 320, hh = 120;
    const mx = Math.max(1, par || 0, meta || 0, ...sem.map(s => Number(s.usado) || 0)) * 1.1;
    const bw = (w - 30) / sem.length;
    const y = (v) => 12 + (hh - 34) * (1 - v / mx);
    const MES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    let mesAntes = '';
    let out = '<svg class="mpq-ch" viewBox="0 0 ' + w + ' ' + hh + '" role="img" aria-label="Used per week">';
    sem.forEach((s, i) => {
      const v = Number(s.usado) || 0, x = 24 + i * bw;
      const f = String(s.semana || '');
      const mes = MES[Number(f.slice(5, 7)) - 1] || '';
      const lab = mes !== mesAntes ? mes + ' ' + Number(f.slice(8, 10)) : String(Number(f.slice(8, 10)));
      mesAntes = mes;
      out += '<rect x="' + (x + 3).toFixed(1) + '" y="' + y(v).toFixed(1) + '" width="' + (bw - 6).toFixed(1) + '" height="' + Math.max(1, (hh - 22) - y(v)).toFixed(1) + '" rx="3" fill="#38bdf8" opacity=".85"/>' +
        '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (hh - 6) + '" fill="#7b8a9e" font-size="9.5" text-anchor="middle">' + esc(lab) + '</text>';
    });
    [[par, '#cbd5e1', '4 3'], [meta, '#fbbf24', '']].forEach(([v, c, dash]) => {
      if (v == null) return;
      out += '<line x1="22" x2="' + (w - 4) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '" stroke="' + c + '" stroke-width="1.6"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/>' +
        '<text x="2" y="' + (y(v) + 3).toFixed(1) + '" fill="' + c + '" font-size="10" font-weight="700">' + v + '</text>';
    });
    return out + '</svg>';
  }

  function pintarPantalla() {
    if (!_fs || !_fs.el) return;
    const ed = _fs.el;
    const it = actualFs();
    const m = M();
    if (!it) {
      if (m && m.enBanda) m.enBanda('Review one by one', 'Complete');
      ed.innerHTML = '<div class="m-ed-in"><div class="mpq-done"><div class="okc"><i class="ti ti-check" aria-hidden="true"></i></div>' +
        '<h2>Review complete</h2><p>' + plural(_sesion.up + _sesion.dn + _sesion.sk, 'product') + ' reviewed</p>' +
        '<div class="m-cnt-car mpq-donec">' + resumenSesion() + '</div>' +
        '<p class="mpq-hint">Changed products wait in "Done this week" until next week. Skipped ones come back next time.</p></div>' +
        '<div class="m-ed-acts"><button type="button" id="msAdd">Done</button></div></div>';
      ed.querySelector('#msAdd').onclick = () => cerrarPantalla();
      return;
    }
    const p = it._piq, k = clave(it);
    _fs.key = k;
    const lista = cola(_fs.dir);
    const pos = Math.max(0, lista.findIndex(x => clave(x) === k));
    const total = lista.length + _sesion.up + _sesion.dn + _sesion.sk;
    if (m && m.enBanda) m.enBanda('Review one by one', (_sesion.up + _sesion.dn + _sesion.sk + pos + 1) + ' of ' + total);
    const nuevo = p.currentSuggested + p.adjustment;
    const pasos = Math.max(1, Math.abs(p.currentSuggested - (p.optimal ?? p.currentSuggested)));
    const faltan = P().pasosQueFaltan(it);
    const d = P().diasQueQuedan(it);
    const imp = sube(it)
      ? '<div class="mpq-imp2 rd">' + (d !== null ? plural(d, 'day') + ' of stock left' : 'Running low') + '<small>Raise one step now. ' + (faltan ? plural(faltan, 'more week') + ' after this to reach ' + p.optimal : 'This is the last step to the target') + '.</small></div>'
      : '<div class="mpq-imp2 ok">' + (veDinero() ? 'Frees ' + dinero(P().libera(it)) + ' this week' : 'Too much on the shelf') + '<small>Lower one step now. ' + (faltan ? plural(faltan, 'more week') + ' after this to reach ' + p.optimal : 'This is the last step to the target') + '.</small></div>';
    const rz = P().razones(it).map(r => '<div class="mpq-rz ' + r.tono + '"><i class="ti ' + r.icono + '" aria-hidden="true"></i><span>' + esc(r.t) + '</span></div>').join('');
    const caja = (t, html) => '<fieldset class="m-ed-caja m-edf-b"><legend class="m-ed-lab">' + t + '</legend>' + html + '</fieldset>';
    const h = H();
    const hero = h && h.html ? h.html(it, { grande: true }) : '<div class="m-inv-t">' + esc(it.item) + '</div>';
    ed.innerHTML = '<div class="m-ed-in m-ficha">' +
      '<div class="m-ed-hero">' + hero + '</div>' +
      caja('Pour·IQ suggests',
        '<div class="mpq-go"><span class="p">' + p.currentSuggested + '</span><i class="ti ti-arrow-right" aria-hidden="true"></i><span class="p to">' + nuevo + '</span><span class="u">par this week</span></div>' +
        '<div class="mpq-path' + (sube(it) ? '' : ' dn') + '">' + Array.from({ length: Math.min(pasos, 20) }, (_, i) => '<i' + (i === 0 ? ' class="on"' : '') + '></i>').join('') + '</div>' +
        '<div class="mpq-q3 mpq-q3l"><div><span>Par now</span><b>' + p.currentSuggested + '</b></div><div><span>Uses a week</span><b>' + uso(p.avgUsed) + '</b></div><div><span>Target</span><b class="' + (sube(it) ? 'am' : 'ok') + '">' + (p.optimal ?? '—') + '</b></div></div>' + imp) +
      (rz ? caja('Why', '<div>' + rz + '</div>') : '') +
      caja('Used per week · last 9', '<div class="mpq-chc"><div class="m-ipie">Reading the weeks…</div></div>' +
        '<div class="mpq-ley"><span><i class="b"></i>used</span><span><i class="p"></i>par now</span><span><i class="t"></i>target</span></div>') +
      caja('This product', '<div class="m-rows"><div class="m-row"><span><i class="ti ti-calendar-stats" aria-hidden="true"></i> Normal weeks</span><b>' + (p.weeksNormal || 0) + '</b></div>' +
        '<div class="m-row m-row-end"><span><i class="ti ti-tag" aria-hidden="true"></i> Unit price</span><b>' + (P().precio(it) ? '$' + P().precio(it).toFixed(2) : '—') + '</b></div></div>') +
      (puedeCambiar()
        ? '<div class="m-ed-acts"><button type="button" id="msRecv">Skip</button><button type="button" id="msAdd">' + verbo(it) + '</button></div>'
        : '<div class="m-ipie">Changing a par is not in your access.</div>') +
      '</div>';
    ed.scrollTop = 0;
    const W = window.BarStockProductWeeks;
    const chc = ed.querySelector('.mpq-chc');
    if (W && W.semanas && chc) {
      W.semanas(it, 9).then(sem => {
        if (!_fs || _fs.key !== k || !chc.isConnected) return;
        chc.innerHTML = sem && sem.length ? grafica(sem, p.currentSuggested, p.optimal) : '<div class="m-ipie">No weekly history yet.</div>';
      }).catch(() => { if (chc.isConnected) chc.innerHTML = '<div class="m-ipie">Could not read the weeks.</div>'; });
    }
    const sk = ed.querySelector('#msRecv'), ap = ed.querySelector('#msAdd');
    if (sk) sk.onclick = () => { if (_ocupado) return; saltar(it); _fs.key = null; pintarPantalla(); };
    if (ap) ap.onclick = async () => {
      if (_ocupado) return;
      _ocupado = true; ap.disabled = true;
      try { await hacer(it); _fs.key = null; }
      catch (e) { toast('Could not change the par of ' + it.item + '. Try again.'); }
      _ocupado = false;
      pintarPantalla();
    };
  }

  // Los dos martinis de siempre (los del escritorio) antes de la revisión
  // que se pide desde la lista: uno muy lleno, otro muy vacío, y los dos
  // llegan a la misma línea. Tocar adelanta.
  function introYRevisar(dir, n) {
    abrirPantalla(null, dir);
    if (!_fs) return;
    const vaso = (s) => {
      const L = s === 'L';
      return '<g clip-path="url(#mpqC' + s + ')"><g class="mpq-f' + s + '"><rect x="-24" width="48" height="40" fill="#38bdf8" opacity=".5" y="' + (L ? -58 : -44) + '"/>' +
        '<ellipse cx="0" ry="2.2" fill="#7dd3fc" opacity=".8" cy="' + (L ? -58 : -44) + '" rx="' + (L ? 18.4 : 9.2) + '"/></g></g>' +
        '<line x1="' + (L ? -11 : 11) + '" y1="-70" x2="' + (L ? 12 : -12) + '" y2="-38" stroke="currentColor" stroke-width="1.1" opacity=".75"/>' +
        '<circle cx="' + (L ? 3.3 : -3.3) + '" cy="-50.2" r="4.2" fill="#7d8c3a"/><circle cx="' + (L ? 7.4 : -7.4) + '" cy="-44.4" r="4.2" fill="#8a9a44"/>' +
        '<path d="M-21 -62 L21 -62 L0 -30 Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>' +
        '<line x1="0" y1="-30" x2="0" y2="-4" stroke="currentColor" stroke-width="1.6"/><ellipse cx="0" cy="-3" rx="12.5" ry="2.6" fill="none" stroke="currentColor" stroke-width="1.6"/>';
    };
    const ov = document.createElement('div');
    ov.className = 'mpq-intro';
    ov.innerHTML = '<svg width="250" height="134" viewBox="0 0 250 134" aria-hidden="true"><defs><clipPath id="mpqCL"><path d="M-21 -62 L21 -62 L0 -30 Z"/></clipPath><clipPath id="mpqCR"><path d="M-21 -62 L21 -62 L0 -30 Z"/></clipPath></defs>' +
      '<g class="mpq-gL">' + vaso('L') + '</g><g class="mpq-gR">' + vaso('R') + '</g><line class="mpq-tl" x1="70" y1="63" x2="180" y2="63" stroke="currentColor" stroke-width="1.4" stroke-dasharray="3 3"/></svg>' +
      '<div class="mpq-beats"><div class="mpq-beat b1">One pours too much. One not enough.</div>' +
      '<div class="mpq-beat b2"><div class="n">' + n + '</div>' + (n === 1 ? 'decision' : 'decisions') + ' to level up</div>' +
      '<div class="mpq-beat b3 f">Let\'s make some pour decisions</div></div><div class="mpq-skip">Tap to skip</div>';
    _fs.el.appendChild(ov);
    const quitar = () => { if (_fs) clearTimeout(_fs.intro); ov.remove(); };
    ov.onclick = quitar;
    _fs.intro = setTimeout(quitar, 3600);
  }

  // ── Pintar ──
  function pintar() {
    if (!_host || _ocupado) return;
    if (!P() || !P().datos) { _host.innerHTML = cabecera('', '', aMas) + '<div class="m-ipie">Pour·IQ is not available here.</div>'; return; }
    if (_fs) { pintarPantalla(); return; }
    if (_vista === 'lista') pintarLista();
    else if (_vista === 'grupo') pintarGrupo();
    else pintarInicio();
  }

  function montar(host) {
    _host = host;
    _vista = 'inicio'; _vendor = 'ALL'; _dir = 'under'; _grupo = 'on';
    _saltados = new Set();
    _sesion = { up: 0, dn: 0, sk: 0, libera: 0 };
    _hechosAqui = 0;
    _fs = null;
    pintar();
    prepararFuera();
  }

  // Llega un cambio (el inventario se recargó, otro aplicó un par, el
  // escritorio movió algo): se repinta sólo si la pantalla está a la
  // vista y nada se está moviendo.
  let _quitar = null;
  function oir() {
    if (_quitar || !P() || !P().alCambiar) return;
    _quitar = P().alCambiar(() => { if (_host && _host.classList.contains('on')) pintar(); });
  }

  // ── El botón de la cabecera (Axel, 2026-12-13) ───────────────────────
  //
  // Por teléfono, en la llamada: la campana de arriba a la derecha pasa
  // a ser Pour·IQ, con el cerebro ("yo creo que sí, el cerebro"), el
  // mismo icono de Pour·IQ en la barra del escritorio y en More. Las
  // notificaciones no se quitan: se mudan a More (mobile-notif.js,
  // mobile-tabs.js). Y Pour·IQ se QUEDA también en More: "eso no
  // significa que vas a eliminar la sección… simplemente ahora vas a
  // agregar la de notificaciones también".
  //
  // El número, en ámbar, es lo que espera revisión esta semana (lo
  // mismo que el número de la fila de More); sin nada, no hay número.
  // Ocupa el sitio de la campana: el primer hijo del grupo de la
  // derecha (.m-band-ico), dentro de su propio .m-band-note. Así el
  // botón de exportar de Counts lo esconde igual que escondía la
  // campana (#mBand.m-con-exp .m-band-ico > :not(#mcExp)).
  function huecoCabecera() {
    const banda = document.getElementById('mBand');
    if (!banda) return null;
    let el = banda.querySelector('.m-band-note');
    if (!el) {
      el = document.createElement('span');
      el.className = 'm-band-note';
      // Si el grupo de la derecha aún no existe, se cuelga del header y
      // la CSS lo deja pasable igual.
      const grupo = banda.querySelector('.m-band-ico');
      if (grupo) grupo.insertBefore(el, grupo.firstChild);
      else banda.appendChild(el);
    }
    return el;
  }

  function aRevisar() {
    const p = P();
    if (!p || !p.datos) return 0;
    try {
      const c = p.datos().counts || {};
      return (c.over || 0) + (c.under || 0);
    } catch (e) { return 0; }
  }

  function pintarCabecera() {
    const nota = huecoCabecera();
    if (!nota) return;
    const k = aRevisar();
    const etiqueta = k ? 'Pour·IQ, ' + k + ' to review' : 'Pour·IQ';
    let b = nota.querySelector('#mPiqHdr');
    if (!b) {
      nota.innerHTML =
        '<button type="button" class="m-ico m-ico-piq" id="mPiqHdr">' +
          '<i class="ti ti-brain" aria-hidden="true"></i>' +
          '<i class="m-ico-n m-ico-n-am" hidden></i>' +
        '</button>';
      b = nota.querySelector('#mPiqHdr');
      b.onclick = () => { if (window.BarStockMobile) window.BarStockMobile.ir('pouriq'); };
    }
    b.setAttribute('aria-label', etiqueta);
    const n = b.querySelector('.m-ico-n');
    n.textContent = k ? String(k) : '';
    n.hidden = !k;
  }

  function esMovil() {
    return window.matchMedia && window.matchMedia('(max-width: 640px)').matches;
  }

  // La banda la arma mobile-shell.js al arrancar; si aún no está, se
  // espera un poco, como hacía la campana.
  let _esperas = 0, _oyeCab = false;
  function arrancarCabecera() {
    if (!esMovil() || !P() || !P().datos) return;
    if (!document.getElementById('mBand')) {
      if (_esperas++ > 40) return;
      setTimeout(arrancarCabecera, 300);
      return;
    }
    pintarCabecera();
    if (!_oyeCab && P().alCambiar) { _oyeCab = true; P().alCambiar(pintarCabecera); }
  }

  function registrar() {
    if (!window.BarStockMobile) return;
    oir();
    window.BarStockMobile.register({
      id: 'pouriq', icon: 'ti-brain', label: 'Pour·IQ', tab: false,
      mount: montar,
      show(host) { montar(host); },
      atras(host, hacerlo) {
        if (hacerlo) {
          if (_fs) cerrarPantalla();
          else if (_vista !== 'inicio') aInicio();
          else aMas();
        }
        return true;
      }
    });
  }
  function arrancar() { registrar(); arrancarCabecera(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arrancar);
  else arrancar();

  window.BarStockMobilePourIq = {
    puede: () => !!(P() && P().datos),
    montar,
    cabecera: pintarCabecera,
    // Al leerse lo que hace falta para sugerir (un-numero.js): la lista
    // gana sus enlaces a la orden.
    refresh: () => { if (_vista === 'lista' && !_fs && _host && _host.classList.contains('on')) pintar(); },
    _estado: () => ({ vista: _vista, vendor: _vendor, dir: _dir, grupo: _grupo, saltados: [..._saltados], sesion: Object.assign({}, _sesion), pantalla: _fs ? _fs.key : null, ocupado: _ocupado })
  };
})();
