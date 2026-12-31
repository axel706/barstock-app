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
  const SU = () => window.BarStockSugerido;
  const M = () => window.BarStockMobile;
  const hay = (f) => typeof window[f] === 'function';
  const master = () => (window.state && Array.isArray(window.state.master)) ? window.state.master : [];
  const num = (x) => Number(x) || 0;
  const nombreLoc = () => (window.BARSTOCK_CONFIG && window.BARSTOCK_CONFIG.LOCATION_NAME) || '';
  const cantidad = (r) => (hay('getEffectiveOrder') ? num(window.getEffectiveOrder(r)) : num(r.toOrder));
  // En la orden de quién va (order-math.ordenaA).
  const orden = (r) => (hay('ordenaA') ? window.ordenaA(r) : r.vendor);
  const ajustable = (r) => (hay('supportsManualFinalOrder') ? !!window.supportsManualFinalOrder(orden(r)) : false);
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
    const v = esc(orden(r) || '');
    const ya = (t) => '<div class="m-tr-ya">✓ ' + t + '</div>';
    if (!x || x.n == null) {
      if (S() && _listos.has(r.vendor) && S().ventana && !S().ventana(r.vendor)) {
        return { n: null, html: '<div class="m-tr-no">No extra yet: ' + (esc(r.vendor || '') || 'its vendor') + ' has no delivery day in Settings.</div>' };
      }
      return { n: null, html: '' };
    }
    // El número de la orden, el mismo de su línea (sugerido.de): lo de la
    // semana, los eventos, la reserva y lo que sube. Lo de más de aquí es
    // su parte. Antes Trends sumaba sólo la base y lo que sube, y el mismo
    // producto pedía 7 aquí y 9 en su orden.
    const d = SU().de(r), q = cantidad(r), meta = d.total, n = d.sube;
    if (_puestos.has(r.item) && q >= meta) return { n, html: ya(_puestos.get(r.item) + ' added to the ' + v + ' order') };
    if (colocada(r)) return { n, html: ya('This cycle’s ' + v + ' order is already placed') };
    if (!meta) return { n, html: ya('What you have on hand covers it') };
    if (q >= meta) return { n, html: ya('The ' + v + ' order already covers it') };
    if (!ajustable(r)) return { n, html: '' };
    const mas = meta - q;
    return { n, html: '<button type="button" class="m-ord-use m-tr-add" data-item="' + esc(r.item) + '" data-n="' + meta + '" data-mas="' + mas + '">Add ' +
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
        '<div><b class="ok">' + (a.n == null ? '–' : a.n ? '+' + a.n : '0') + '</b><span>extra bottles to order</span></div></div>' + a.html + '</div>';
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
    _host.querySelectorAll('.m-tr-add').forEach(b => {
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
    // Con todo lo del número entero (eventos, Busy weeks, lo que faltó).
    SU().preparar(vs).then(() => {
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
  // `tab` 'temp': en Seasons, desde una respuesta del buscador.
  function abrir(tab) {
    const m = M();
    if (!m || !m.ir) return;
    const v = m.recordar ? m.recordar() : null;
    // Ya en Trends (o en una ficha abierta desde aquí): su atrás no cambia.
    if (!v || v.id !== 'trends') _vuelta = v;
    m.ir('trends');
    if (tab === 'temp' && _host) { _tab = 'temp'; pintar(); }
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

  window.BarStockMobileTrends = { abrir, montar, hayDatos, cajaAno, barras };
})();
