(() => {
  if (window.BarStockMobileTrends) return;

  // ── Trends en el teléfono: More › Trends (Axel, 2026-12-25) ─────────
  //
  // "Me gusta el trend screen pero me gusta como explicas el tren en la
  // opción A": la pantalla propia, con cada producto explicado como el
  // bloque de la orden. Lámina aprobada ("Constrúyela"):
  //
  //   - Rising now: por qué sube ("Old Fashioneds went from 7 to 26 a
  //     week"), Usual, Now y Extra, y el botón que pone lo de más en la
  //     orden de su proveedor.
  //   - Seasons: los meses en verde y qué orden llevará más.
  //
  // También es quien dibuja la caja del año en la ficha del producto
  // (mobile-search.js): las barras son las mismas.
  //
  // Nada se añade solo: Add pone la cantidad (updateFinalOrder), como en
  // la orden. Las cuentas son de tendencias.js y sugerencia.js.

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const T = () => window.BarStockTendencias;
  const S = () => window.BarStockSugerencia;
  const M = () => window.BarStockMobile;
  const hay = (f) => typeof window[f] === 'function';
  const master = () => (window.state && Array.isArray(window.state.master)) ? window.state.master : [];
  const num = (x) => Number(x) || 0;
  const nombreLoc = () => (window.BARSTOCK_CONFIG && window.BARSTOCK_CONFIG.LOCATION_NAME) || '';
  const cantidad = (r) => (hay('getEffectiveOrder') ? num(window.getEffectiveOrder(r)) : num(r.toOrder));
  const ajustable = (r) => (hay('supportsManualFinalOrder') ? !!window.supportsManualFinalOrder(r.vendor) : false);
  const colocada = (r) => hay('isRowPlaced') && !!window.isRowPlaced(r);

  let _host = null, _tab = 'sube';
  const _listos = new Set();        // proveedores con su horario ya leído
  const _puestos = new Map();       // lo que se añadió desde aquí: "✓ 2 added"

  // Sin datos (la 064 sin correr, o una locación sin conteos ni ventas),
  // la fila de More no sale: nada vacío.
  const hayDatos = () => { const c = T() && T().guardado(); return !!(c && c.semanas); };

  function cabecera() {
    const m = M();
    if (m && m.enBanda && m.enBanda('Trends', nombreLoc(), '')) {
      if (m.alVolverBanda) m.alVolverBanda(aMas);
      return '';
    }
    return m && m.cabecera ? m.cabecera({ volverA: 'More', titulo: 'Trends' }) : '<div class="m-inv-t">Trends</div>';
  }
  // A donde se abrió: More, la orden de un proveedor (con ella abierta) o
  // lo que hubiera al tocar el aviso.
  let _vuelta = null;
  const aMas = () => {
    const m = M(), v = _vuelta;
    _vuelta = null;
    if (v) v(); else if (m && m.volver) m.volver();
  };

  // ── Las barras del año ──────────────────────────────────────────────
  // `on`: los meses en verde (0 a 11). Un mes sin datos, "–".
  function barras(ano, on) {
    const top = Math.max(0.1, ...ano.meses.map(x => (x ? x.v : 0)));
    return '<div class="m-tr-ano">' + ano.meses.map((x, i) =>
      '<div class="' + (on.includes(i) ? 'on' : '') + '"><b>' + (x ? (x.v >= 9.95 ? Math.round(x.v) : T().uno(x.v)) : '–') + '</b><span><u style="height:' +
      (x ? Math.max(5, Math.round(x.v / top * 100)) : 0) + '%"></u></span>' + T().MES[i][0] + '</div>').join('') + '</div>';
  }

  // Axel, 2026-12-25, con Bulleit delante: "diciembre 3.1 ¿qué? ¿Pero
  // cuánto es 1×?". Cada número dice su unidad, y las veces van junto a
  // las dos cifras que comparan (lámina, opción C). No dice "usual": en
  // Rising eso son las 8 semanas de antes, y aquí es el resto del año.
  function cajasMeses(t) {
    const uno = T().uno;
    return '<div class="m-cnt-mini m-tr-mini"><div><b>' + uno(t.bajo) + '</b><span>bottles a week, rest of its year</span></div>' +
      '<div><b class="ok">' + uno(t.alto) + '</b><span>bottles a week, ' + esc(T().mesesTxt(t)) + '</span></div>' +
      '<div><b class="ok">' + T().vecesTxt(t.veces) + '×</b><span>the rest of its year</span></div></div>';
  }
  const botellas = (v) => { const n = T().uno(v); return n + (n === '1' ? ' bottle' : ' bottles'); };

  // ── Rising now ──────────────────────────────────────────────────────
  function accion(u, r) {
    if (!r) return { n: null, html: '' };
    const sg = S() && _listos.has(r.vendor) ? S().para(r) : null;
    const x = sg ? T().extraDe(r, sg) : null;
    const v = esc(r.vendor || '');
    const ya = (t) => '<div class="m-tr-ya">✓ ' + t + '</div>';
    if (!x || x.n == null) {
      if (S() && _listos.has(r.vendor) && S().ventana && !S().ventana(r.vendor)) {
        return { n: null, html: '<div class="m-tr-no">No extra yet: ' + (v || 'its vendor') + ' has no delivery day in Settings.</div>' };
      }
      return { n: null, html: '' };
    }
    // Con un solo número por producto (un-numero.js) aquí no se añade nada:
    // la cantidad entera, con lo que sube dentro, está en la orden.
    const un = window.BarStockUnNumero;
    if (un) {
      if (colocada(r)) return { n: null, html: ya('This cycle’s ' + v + ' order is already placed') };
      un.preparar();
      if (!un.listo()) return { n: null, html: '' };
      const q = un.cuanto(r);
      if (!(q > 0) || (un.cerrado(r.vendor) && !un.dentro(r))) return { n: null, html: q > 0 ? '' : ya('What you have on hand covers it') };
      return { n: q, orden: un.dentro(r) ? 'in the ' + v + ' order' : 'suggested to order', html: '<button type="button" class="m-ord-use m-tr-add" data-orden="' +
        esc(r.item) + '" data-v="' + v + '">See it in the ' + v + ' order ›</button>' };
    }
    const q = cantidad(r), pedir = num(sg.pedir);
    if (_puestos.has(r.item) && q >= pedir + x.n) return { n: x.n, html: ya(_puestos.get(r.item) + ' added to the ' + v + ' order') };
    if (colocada(r)) return { n: x.n, html: ya('This cycle’s ' + v + ' order is already placed') };
    if (q > 0 && q >= pedir + x.n) return { n: x.n, html: ya('The ' + v + ' order already covers it') };
    if (!x.n && !pedir) return { n: 0, html: ya('What you have on hand covers it') };
    if (!ajustable(r)) return { n: x.n, html: '' };
    const meta = Math.max(q, pedir) + x.n, mas = meta - q;
    if (mas < 1) return { n: x.n, html: ya('The ' + v + ' order already covers it') };
    return { n: x.n, html: '<button type="button" class="m-ord-use m-tr-add" data-item="' + esc(r.item) + '" data-n="' + meta + '" data-mas="' + mas + '">Add ' +
      mas + ' to the ' + v + ' order</button>' };
  }
  function tarjeta(u) {
    const r = master().find(x => x && x.item === u.producto) || null;
    const a = accion(u, r), ojo = T().textoAno(u), uno = T().uno;
    return '<div class="m-cnt-car m-tr-c">' +
      '<button type="button" class="m-tr-n" data-abrir="' + esc(u.producto) + '"' + (r ? '' : ' disabled') + '><b>' + esc(u.producto) + '</b>' +
        (r ? '<i class="ti ti-chevron-right" aria-hidden="true"></i>' : '') + '</button>' +
      '<p class="m-tr-p"><b>' + esc(T().porque(u)) + '</b> ' + esc(T().dosSemanas(u)) + '</p>' +
      (ojo ? '<div class="m-tr-ojo"><i class="ti ti-calendar" aria-hidden="true"></i><span>' + esc(ojo) + '</span></div>' : '') +
      '<div class="m-cnt-mini"><div><b>' + uno(u.siempre) + '</b><span>bottles a week, its usual</span></div>' +
        '<div><b class="ok">' + uno(u.ahora) + '</b><span>bottles a week now</span></div>' +
        '<div><b class="ok">' + (a.n == null ? '–' : a.orden ? a.n : a.n ? '+' + a.n : '0') + '</b><span>' + (a.orden ? (a.n === 1 ? 'bottle ' : 'bottles ') + a.orden : 'extra bottles to order') + '</span></div></div>' + a.html + '</div>';
  }
  function subiendo(c) {
    if (!c.sabeSubir) {
      return '<div class="mpq-lead">Rising compares the last two weeks with the 8 before them. BarStock has ' + c.semanas + ' full week' + (c.semanas === 1 ? '' : 's') + ' so far.</div>';
    }
    const us = c.subiendo, n = us.length;
    if (!n) return '<div class="mpq-lead">Nothing is rising right now. A product shows here when it ' + (c.toast ? 'sells' : 'gets used') + ' more than in any of the 8 weeks before, two weeks in a row.</div>';
    return '<div class="mpq-lead">' + (n === 1 ? '1 product' : n + ' products') + (c.toast ? ' sold more' : ' got used more') +
      ' than in any of the 8 weeks before, two weeks in a row, and grew faster than the whole bar.</div>' + us.map(tarjeta).join('');
  }

  // ── Seasons ─────────────────────────────────────────────────────────
  function temporadas(c) {
    if (!c.sabeTemporadas) {
      const d = c.desdeDatos, k = d ? new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1 + 11, 1)).toISOString() : null;
      return '<div class="mpq-lead">Seasons need about a year of ' + (c.toast ? 'sales' : 'counts') + '.' +
        (d ? ' BarStock has them since ' + esc(T().mesDia(d)) + ', so the first seasons can show around ' + T().MES_L[Number(k.slice(5, 7)) - 1] + ' ' + k.slice(0, 4) + '.' : '') + '</div>';
    }
    if (!c.temporadas.length) return '<div class="mpq-lead">No product rises clearly in certain months yet. BarStock has seen one year so far.</div>';
    return '<div class="mpq-lead">Products that rise in certain months, compared with the rest of their own year. Seen one year so far, and each new year makes it surer.</div>' +
      c.temporadas.map(t => {
        const x = T().textoTemporada(t), f = c.porNombre.get(T().norm(t.producto));
        const r = master().some(y => y && y.item === t.producto);
        return '<div class="m-cnt-car m-tr-c"><button type="button" class="m-tr-n" data-abrir="' + esc(t.producto) + '"' + (r ? '' : ' disabled') + '><b>' + esc(t.producto) + '</b>' +
          (r ? '<i class="ti ti-chevron-right" aria-hidden="true"></i>' : '') + '</button>' +
          '<p class="m-tr-p"><b>' + esc(x.b) + '</b> ' + esc(x.p) + '</p>' +
          cajasMeses(t) + '<div class="m-tr-tit">Bottles a week</div>' + barras(f.ano, t.meses) + '</div>';
      }).join('');
  }

  function pintar() {
    if (!_host) return;
    const c = T() && T().guardado();
    const tabs = '<div class="m-sx-tabs m-tr-tabs" role="tablist">' + [['sube', 'Rising now'], ['temp', 'Seasons']].map(([k, n]) =>
      '<button type="button" role="tab" data-tab="' + k + '" class="' + (_tab === k ? 'on' : '') + '" aria-selected="' + (_tab === k) + '">' + n + '</button>').join('') + '</div>';
    const cuerpo = !c || !c.semanas
      ? '<div class="m-ipie">' + (T() && T().sinTabla() ? 'Trends isn’t set up in Supabase yet (migration 064).' : 'Trends shows here once there are sales or counts to compare.') + '</div>'
      : _tab === 'sube' ? subiendo(c) : temporadas(c);
    _host.innerHTML = cabecera() + tabs + cuerpo;
    const at = _host.querySelector('#mAtras');
    if (at) at.onclick = aMas;
    _host.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => { _tab = b.dataset.tab; pintar(); _host.scrollTop = 0; }; });
    _host.querySelectorAll('[data-abrir]').forEach(b => {
      b.onclick = () => { const X = window.BarStockMobileSearch; if (X && X.abrirItem) X.abrirItem(b.dataset.abrir); };
    });
    _host.querySelectorAll('[data-orden]').forEach(b => {
      b.onclick = () => { const O = window.BarStockMobileOrders; if (O && O.abrirLinea) O.abrirLinea(b.dataset.v, b.dataset.orden); };
    });
    _host.querySelectorAll('.m-tr-add:not([data-orden])').forEach(b => {
      b.onclick = () => {
        const i = master().findIndex(r => r && r.item === b.dataset.item);
        if (i < 0 || !hay('updateFinalOrder')) return;
        window.updateFinalOrder(i, num(b.dataset.n));
        _puestos.set(b.dataset.item, num(b.dataset.mas));
        pintar();
      };
    });
    if (c && _tab === 'sube') preparar(c);
  }

  // Los horarios de los proveedores de lo que sube, y el LIVE: una vez, y
  // se repinta al tenerlos todos.
  let _preparando = false;
  function preparar(c) {
    if (!S() || _preparando) return;
    const vs = [...new Set(c.subiendo.map(u => (master().find(r => r && r.item === u.producto) || {}).vendor).filter(v => v && !_listos.has(v)))];
    if (!vs.length) return;
    _preparando = true;
    Promise.all(vs.map(v => S().preparar(v).catch(() => {}))).then(() => {
      vs.forEach(v => _listos.add(v));
      _preparando = false;
      if (alaVista()) pintar();
    });
  }
  const alaVista = () => !!(_host && _host.classList.contains('on'));

  function montar(host) {
    _host = host;
    host.classList.add('m-trends');
    _tab = 'sube';
    _listos.clear();                 // un horario cambiado en Settings vale al volver
    _puestos.clear();
    pintar();
    // Abrirla quita el número de More: ya se vio.
    if (T()) { T().visto(); T().cargar().then(() => { if (alaVista()) T().visto(); }).catch(() => {}); }
  }
  function abrir() {
    const m = M();
    if (!m || !m.ir) return;
    const v = m.recordar ? m.recordar() : null;
    // Ya en Trends (o en una ficha abierta desde aquí): su atrás no cambia.
    if (!v || v.id !== 'trends') _vuelta = v;
    m.ir('trends');
  }

  // ── La caja del año en la ficha de un producto ──────────────────────
  // → { titulo, html, verde } o null (sin datos suyos no hay caja).
  function cajaAno(item) {
    const c = T() && T().guardado(), x = c && c.porNombre.get(T().norm(item));
    if (!x || x.ano.vistos < 3 || !x.ano.meses.some(m => m && m.v >= 0.1)) return null;
    const u = x.subida, t = x.temporada, uno = T().uno;
    const on = t ? t.meses : u ? [mesDe(x.serie.lunes)] : [];
    let h = barras(x.ano, on);
    if (u) {
      const ap = u.anoPasado;
      h += '<p class="m-tr-lee"><b>Rising since ' + esc(T().mesDia(u.desde)) + '.</b> ' + esc(T().porque(u)) +
        // Sin el porqué de un trago, la frase ya son las botellas.
        (/ bottles a week\.$/.test(T().porque(u)) ? '' : ' It went from ' + uno(u.siempre) + ' to ' + uno(u.ahora) + ' bottles a week.') + '</p>' +
        (u.tambien ? '<p class="m-tr-lee">' + esc(T().textoAno(u)) + '</p>'
          : ap && !(t && !t.sigue) ? '<p class="m-tr-lee">Not a season so far: in ' + esc(ap.cuando) + ' it ' + (u.toast ? 'sold ' : 'used ') + botellas(ap.v) + ' a week.</p>' : '');
    }
    // Lo que sube ahora ya lo dice arriba: sus meses van en las barras.
    if (t && !(u && t.sigue)) {
      const x = T().textoTemporada(t);
      h += cajasMeses(t) + '<p class="m-tr-lee"><b>' + esc(x.b) + '</b> ' + esc(x.p) + '</p>';
    }
    return { titulo: (x.ano.unAno ? 'This year' : 'Last 12 months') + ' · bottles a week', html: h, verde: !!(u || t) };
  }
  // El mes de la última semana entera (la de antes de `lunes`), 0 a 11.
  const mesDe = (lunes) => new Date(Date.parse(lunes + 'T12:00:00Z') - 4 * 864e5).getUTCMonth();

  let _oye = false;
  function registrar() {
    if (!M()) return;
    if (!_oye && T()) { _oye = true; T().alCambiar(() => { if (alaVista()) pintar(); }); }
    M().register({
      id: 'trends', icon: 'ti-trending-up', label: 'Trends', tab: false,
      mount: montar,
      show(host) { montar(host); },
      // De vuelta de la ficha: la misma pestaña, en el mismo artículo.
      regresar() { pintar(); },
      atras(host, hacerlo) { if (hacerlo) aMas(); return true; }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', registrar);
  else registrar();

  window.BarStockMobileTrends = { abrir, montar, hayDatos, cajaAno, barras, refresh: () => { if (alaVista()) pintar(); } };
})();
