(() => {
  if (window.BarStockMobileCosts) return;

  // ── Costs en el teléfono (Axel, 2026-12-12) ──────────────────────────
  //
  // La lámina aprobada (v9, "check only"): More › Costs con la semana
  // que espera su revisión, las 4 últimas semanas en barras, las semanas
  // aprobadas con su palomita verde y "See all weeks"; la revisión con
  // Wine cost y Liquor cost de protagonistas, partidos por una raya, lo
  // vendido y lo gastado, las compras por proveedor y lo que es suyo
  // (metas y año pasado), y el botón Approve & save week encima del menú.
  // Y en el Home, una cuarta pestaña junto a Toast, TripleSeat y
  // MarginEdge (opción A).
  //
  // La semana se llena sola (cost-autofill.js) y no se guarda nada hasta
  // que él aprueba. Aprobar escribe en cost_reports con
  // BarStockCostReportCloud.saveReport, la misma función que el Cost
  // Report de escritorio: no hay una segunda forma de guardar un
  // reporte. El Cost Report de escritorio no se toca: una locación sin
  // MarginEdge ni Toast sigue llenándolo a mano como siempre, y lo que
  // guarde sale aquí igual.
  //
  // Todo es dinero: sin "Money" (BarStockGuest 'ver_dinero') no hay
  // entrada en More, y la pestaña del Home sale con el candado.

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const A = () => window.BarStockCostAutofill;
  const C = () => window.BarStockCostReportCloud;
  const M = () => window.BarStockMobile;
  const toast = (x) => { if (window.BarStockToast) window.BarStockToast.show(x); };
  const num = (x) => Number(x) || 0;
  const d0 = (x) => (x < 0 ? '−$' : '$') + Math.round(Math.abs(x)).toLocaleString('en-US');
  const d2 = (x) => (x < 0 ? '−$' : '$') + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  // El costo: lo comprado entre lo vendido. Sin ventas no hay porcentaje
  // (un 0 % o un infinito dirían algo que no pasó).
  const pct = (b, s) => s > 0 ? Math.round(b / s * 1000) / 10 : null;
  const MES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MESL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DSEM = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const fd = (d) => MES[Number(d.slice(5, 7)) - 1] + ' ' + Number(d.slice(8, 10));
  const rango = (a, b) => a.slice(0, 7) === b.slice(0, 7) ? fd(a) + ' – ' + Number(b.slice(8, 10)) : fd(a) + ' – ' + fd(b);
  const dsem = (d) => DSEM[new Date(d + 'T12:00:00Z').getUTCDay()];
  const dia = (s) => String(s || '').slice(0, 10);

  function veDinero() {
    const g = window.BarStockGuest;
    return !g || !g.puede || g.puede('ver_dinero');
  }
  const puede = () => !!(A() && C() && veDinero());

  // ── Los datos: una lectura, la usan More › Costs y el Home ───────────
  //
  //   _d = { reportes,        cost_reports de la locación (todos)
  //          semanales,       los de 7 días, de la más vieja a la última
  //          pendientes,      [{ desde, hasta, r }] las semanas cerradas sin
  //                           reporte, llenadas solas, de la más vieja a la
  //                           última; [] si no hay
  //          pend,            la de `pendientes` que se está revisando (la
  //                           que él abrió; si no, la última); null si no hay
  //          esta,            { desde, hasta, r } lo que va de esta semana
  //          error }
  let _d = null, _leyendo = null, _leidoEn = 0, _pendSel = null;
  const _oyentes = new Set();
  const FRESCO_MS = 5 * 60 * 1000;
  const avisar = () => _oyentes.forEach(f => { try { f(); } catch (e) { console.warn('[costs]', e); } });

  // Una semana sin aprobar se queda esperando hasta que él la apruebe.
  // Antes sólo se ofrecía la semana que acababa de cerrar, y el lunes
  // siguiente la que no se aprobó desaparecía (Axel, 2026-12-14: Nov 30 –
  // Dec 6). Se buscan desde la primera semana que Costs automático ofreció
  // (Nov 30, 2026; lo de antes se escribía a mano en el Cost Report) y como
  // mucho las 8 últimas, para no leer meses de facturas cada vez.
  const PRIMERA_PEND = '2026-11-30', MAX_PEND = 8;

  function cargar(fresco) {
    if (_leyendo) return _leyendo;
    if (_d && !fresco && Date.now() - _leidoEn < FRESCO_MS) return Promise.resolve(_d);
    _leyendo = (async () => {
      const S = A().semanas();
      const reportes = await C().listReports();
      const semanales = (reportes || []).filter(A().esSemanal)
        .sort((a, b) => dia(a.period_from) < dia(b.period_from) ? -1 : 1);
      const guardada = new Set(semanales.map(r => dia(r.period_from)));
      const faltan = [];
      for (let k = 0, d = S.pasada.desde; k < MAX_PEND && d >= PRIMERA_PEND; k++, d = A().masDias(d, -7)) {
        if (!guardada.has(d)) faltan.unshift(d);
      }
      const [leidas, re] = await Promise.all([
        Promise.all(faltan.map(d => A().leer(d, A().masDias(d, 6), { fresco }).then(r => ({ desde: d, r }), e => ({ desde: d, error: e })))),
        A().leer(S.esta.desde, S.esta.hasta, { fresco }).catch(e => ({ error: e }))
      ]);
      // Una semana sólo espera revisión si hay algo con qué llenarla: una
      // locación sin MarginEdge ni Toast no tiene nada que aprobar aquí.
      const pendientes = [];
      leidas.forEach(x => {
        if (x.error) { console.warn('[costs] semana ' + x.desde, x.error); return; }
        if (x.r && (x.r.lineasBebida > 0 || x.r.hayVentas)) pendientes.push({ desde: x.desde, hasta: A().masDias(x.desde, 6), r: x.r });
      });
      const pend = pendientes.find(p => p.desde === _pendSel) || pendientes[pendientes.length - 1] || null;
      let esta = null;
      if (re && !re.error) esta = { desde: S.esta.desde, hasta: S.esta.hasta, r: re };
      return { reportes: reportes || [], semanales, pendientes, pend, esta, error: null };
    })().catch(e => ({ reportes: [], semanales: [], pendientes: [], pend: null, esta: null, error: String(e && e.message || e) }))
      .then(d => { _d = d; _leidoEn = Date.now(); _leyendo = null; avisar(); return d; });
    return _leyendo;
  }

  // Qué semana sin aprobar se revisa: la que él abrió de la lista.
  function elegir(desde) {
    if (!_d || !_d.pendientes) return null;
    const p = _d.pendientes.find(x => x.desde === desde);
    if (!p) return null;
    _pendSel = desde;
    _d.pend = p;
    return p;
  }

  // Las semanas aprobadas y las que esperan, juntas por fecha, de la más
  // vieja a la última: { desde, rep } o { desde, pend }.
  function todasLasSemanas() {
    if (!_d) return [];
    return _d.semanales.map(r => ({ desde: dia(r.period_from), rep: r }))
      .concat((_d.pendientes || []).map(p => ({ desde: p.desde, pend: p })))
      .sort((a, b) => a.desde < b.desde ? -1 : a.desde > b.desde ? 1 : 0);
  }
  // La última semana cerrada: la que espera o la aprobada, la más nueva.
  function ultimaSemana() {
    const t = todasLasSemanas();
    return t.length ? t[t.length - 1] : null;
  }

  // Las metas por defecto: las del último reporte guardado (texto en la
  // tabla: "24", "15"). Sin ninguno, ninguna: no se inventan.
  function metasUltimas() {
    const s = (_d && _d.semanales) || [];
    const r = s[s.length - 1];
    return { wine: r ? num(r.wine_target) : null, liquor: r ? num(r.liquor_target) : null };
  }

  // ── Las piezas de la lámina, con las clases de la app ────────────────
  const VL = () => window.BarStockVendorLogo;
  const logo = (n) => VL() ? VL().html(n) : '';
  const colorV = (n) => VL() ? VL().color(n) : '#94a3b8';

  function filaV(nombre, valor, sub, aviso, extra) {
    return '<button type="button" class="m-ordv' + (aviso ? ' aviso' : '') + '" style="--vc:' + esc(colorV(nombre)) + '"' + (extra || '') + '>' + logo(nombre) +
      '<span class="m-ordv-l"><span class="m-ordv-n">' + esc(nombre) + '</span><small>' + sub + '</small></span><b>' + d0(valor) + '</b>' +
      '<i class="ti ti-chevron-right m-chev" aria-hidden="true"></i></button>';
  }
  const filaTransfers = (valor, sub, extra) =>
    '<button type="button" class="m-ordv" style="--vc:#94a3b8"' + (extra || '') + '><span class="m-vlogo m-vlogo-ini" style="--vc:#94a3b8" aria-hidden="true">TR</span>' +
    '<span class="m-ordv-l"><span class="m-ordv-n">Transfers</span><small>' + sub + '</small></span><b>' + d0(valor) + '</b>' +
    '<i class="ti ti-chevron-right m-chev" aria-hidden="true"></i></button>';
  const lc = (b, r, s, sr, extra) => '<button type="button" class="m-cnt-lc"' + (extra || '') + '><b>' + b + '</b><span class="r">' + r + '</span><small>' + s + '</small><small class="r">' + sr + '</small></button>';
  const item = (ico, n, v, extra, sinFlecha) => '<button type="button" class="m-item"' + (extra || '') + '><i class="ti ' + ico + '" aria-hidden="true"></i><span class="m-item-t">' + n + '<small>' + v + '</small></span>' +
    (sinFlecha ? '' : '<i class="ti ti-chevron-right m-chev" aria-hidden="true"></i>') + '</button>';
  const ok = (chico) => '<span class="mk-ok' + (chico ? ' s' : '') + '" aria-label="Approved"><i class="ti ti-check" aria-hidden="true"></i></span>';

  // Wine cost y Liquor cost, partidos por la raya.
  function duo(w, l, sw, sl, wt, lt) {
    const una = (k, b, s, t) => {
      const p = pct(b, s);
      const clase = p == null || t == null ? '' : p <= t ? 'ok' : 'am';
      const nota = p == null ? '<small>No sales to compare</small>'
        : t == null ? '<small>No target set</small>'
        : p <= t ? '<small>Under your ' + t + '% target</small>'
        : '<small class="am">' + (Math.round((p - t) * 10) / 10).toFixed(1) + ' pts over your ' + t + '%</small>';
      return '<div><span class="m-cnt-k">' + k + '</span><div class="m-cnt-big ' + clase + '">' + (p == null ? '–' : p.toFixed(1) + '%') + '</div>' + nota + '</div>';
    };
    return '<div class="mk-duo">' + una('Wine cost', w, sw, wt) + una('Liquor cost', l, sl, lt) + '</div>';
  }
  const mini = (vendido, gastado) => '<div class="m-cnt-mini mk-2"><div><b>' + d0(vendido) + '</b><span>sold</span></div><div><b>' + d0(gastado) + '</b><span>spent</span></div></div>';

  // Barras agrupadas: el costo de vino y de licor por semana.
  //   filas: [{ et, w, l, pend }]  (o { hueco: true } entre semanas sin reporte)
  function barras(filas, chico, metas) {
    const n = Math.max(filas.length, 1), MK = n <= 6, W = 340;
    const H = (chico ? 132 : 158) + (MK ? 14 : 0), x0 = 24, x1 = 336, y0 = chico ? 6 : 16, y1 = H - 22 - (MK ? 14 : 0);
    // El techo: 40 % casi siempre; si una semana pasa de ahí, la barra no
    // se sale del dibujo.
    const TOP = Math.max(40, Math.ceil(Math.max(0, ...filas.filter(f => !f.hueco).flatMap(f => [f.w || 0, f.l || 0])) / 10) * 10);
    const Y = (v) => y1 - (y1 - y0) * Math.min(v, TOP) / TOP;
    const paso = (x1 - x0) / n, bw = Math.min(26, paso * 0.34), sep = Math.min(4, paso * 0.06);
    const t = (x, y, s, extra) => '<text x="' + x + '" y="' + y + '" ' + extra + ' font-family="Manrope">' + s + '</text>';
    let s = '<svg class="mk-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Wine and liquor cost by week">';
    for (const v of [0, TOP / 2, TOP]) s += '<line x1="' + x0 + '" x2="' + x1 + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="rgba(255,255,255,.08)"/>' +
      t(x0 - 4, Y(v) + 3.5, v + '%', 'text-anchor="end" font-size="9" fill="#7b8a9e"');
    filas.forEach((f, i) => {
      const cx = x0 + paso * (i + .5), op = f.pend ? .45 : 1;
      if (f.hueco) { s += t(cx, Y(TOP / 2), 'no report', 'text-anchor="middle" font-size="8.5" fill="#7b8a9e"'); return; }
      [[f.w, '#c084fc', cx - sep / 2 - bw], [f.l, '#38bdf8', cx + sep / 2]].forEach(([v, col, x]) => {
        if (v == null) return;
        s += '<rect x="' + x.toFixed(1) + '" y="' + Y(v).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + (y1 - Y(v)).toFixed(1) + '" rx="' + (chico ? 2 : 4) +
          '" fill="' + col + '" fill-opacity="' + op + '"' + (f.pend ? ' stroke="' + col + '" stroke-dasharray="3 2"' : '') + '/>';
        if (!chico || n <= 6) s += t((x + bw / 2).toFixed(1), (Y(v) - 4).toFixed(1), v.toFixed(n > 6 ? 0 : 1),
          'text-anchor="middle" font-size="' + (n > 6 ? 8 : 10) + '" font-weight="800" fill="#e2e8f0"');
      });
      if (n <= 6 || i % 3 === 0 || i === n - 1) s += t(cx, H - 7 - (MK ? 14 : 0), esc(f.et), 'text-anchor="middle" font-size="9.5" fill="' + (f.pend ? '#fcd34d' : '#93a5b8') + '"');
      if (MK) s += f.pend
        ? t(cx, H - 5, 'TO REVIEW', 'text-anchor="middle" font-size="8.5" font-weight="800" fill="#fcd34d"')
        : '<circle cx="' + cx + '" cy="' + (H - 9) + '" r="6.5" fill="rgba(16,185,129,.22)" stroke="#34d399" stroke-width="1.2"/>' +
          '<path d="M' + (cx - 3) + ' ' + (H - 9) + ' l2.2 2.2 l4 -4.4" fill="none" stroke="#6ee7b7" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>';
    });
    if (metas && metas.wine != null) s += '<line x1="' + x0 + '" x2="' + x1 + '" y1="' + Y(metas.wine) + '" y2="' + Y(metas.wine) + '" stroke="#c084fc" stroke-opacity=".7" stroke-dasharray="4 4"/>';
    if (metas && metas.liquor != null) s += '<line x1="' + x0 + '" x2="' + x1 + '" y1="' + Y(metas.liquor) + '" y2="' + Y(metas.liquor) + '" stroke="#38bdf8" stroke-opacity=".7" stroke-dasharray="4 4"/>';
    return s + '</svg>';
  }
  const leyenda = (m) => '<div class="m-ts-ley"><span><i class="vino"></i>Wine' + (m.wine != null ? ' · target ' + m.wine + '%' : '') + '</span>' +
    '<span><i class="licor"></i>Liquor' + (m.liquor != null ? ' · target ' + m.liquor + '%' : '') + '</span></div>';

  // Un reporte guardado, en números.
  const deReporte = (r) => ({
    desde: dia(r.period_from), hasta: dia(r.period_to),
    w: num(r.total_wine), l: num(r.total_liquor), sw: num(r.wine_sales), sl: num(r.liquor_sales),
    wt: r.wine_target !== '' && r.wine_target != null ? num(r.wine_target) : null,
    lt: r.liquor_target !== '' && r.liquor_target != null ? num(r.liquor_target) : null
  });
  const barraDe = (x, pend) => ({ et: fd(x.desde), w: pct(x.w, x.sw), l: pct(x.l, x.sl), pend: !!pend });

  // La semana pendiente, con lo que él haya cambiado en la revisión.
  // Una por semana sin aprobar: pasar de una a otra no borra lo escrito.
  const _revs = new Map();   // desde → { desde, wineTarget, liquorTarget, wineSalesLY, liquorSalesLY, wineSales, liquorSales }
  function revDe(p) {
    if (!_revs.has(p.desde)) {
      const m = metasUltimas();
      _revs.set(p.desde, { desde: p.desde, wineTarget: m.wine, liquorTarget: m.liquor, wineSalesLY: null, liquorSalesLY: null, wineSales: null, liquorSales: null });
    }
    return _revs.get(p.desde);
  }
  function numerosPend(p) {
    const v = revDe(p);
    return {
      desde: p.desde, hasta: p.hasta,
      w: p.r.totalWine, l: p.r.totalLiquor,
      sw: v.wineSales != null ? v.wineSales : p.r.wineSales,
      sl: v.liquorSales != null ? v.liquorSales : p.r.liquorSales,
      wt: v.wineTarget, lt: v.liquorTarget
    };
  }
  // Una semana de todasLasSemanas() como barra: punteada si espera.
  const barraDeSemana = (t) => t.pend ? barraDe(numerosPend(t.pend), true) : barraDe(deReporte(t.rep));
  // Las cuatro últimas, aprobadas o esperando revisión.
  function ultimas4() {
    return todasLasSemanas().slice(-4).map(barraDeSemana);
  }
  function metasVista() {
    if (_d && _d.pend) { const v = revDe(_d.pend); return { wine: v.wineTarget, liquor: v.liquorTarget }; }
    return metasUltimas();
  }

  // ── La pantalla: More › Costs ────────────────────────────────────────
  let _host = null, _vista = 'lista', _sel = null, _rangoHist = 26, _mesesAbiertos = null;

  function cabecera(titulo, sub, aviso, atras) {
    const m = M();
    if (m && m.enBanda && m.enBanda(titulo, sub, aviso)) {
      if (m.alVolverBanda) m.alVolverBanda(atras);
      return '';
    }
    return m && m.cabecera ? m.cabecera({ volverA: 'More', titulo }) : '<div class="m-inv-t">' + esc(titulo) + '</div>';
  }
  const aMas = () => { const m = M(); if (m && m.volver) m.volver(); };
  const aLista = () => { _vista = 'lista'; _sel = null; pintar(); };
  const nombreLoc = () => (window.BARSTOCK_CONFIG && window.BARSTOCK_CONFIG.LOCATION_NAME) || '';

  function filaSemana(r) {
    const x = deReporte(r), wp = pct(x.w, x.sw), lp = pct(x.l, x.sl);
    const c = (p, t) => p == null ? '' : t == null ? '' : p <= t ? 'ok' : 'am';
    return '<button type="button" class="m-hcard" data-rep="' + esc(r.id) + '">' + ok() +
      '<span class="m-hcard-l"><span class="m-hcard-v">' + rango(x.desde, x.hasta) + '</span>' +
      '<span class="m-hcard-m">Wine <span class="' + c(wp, x.wt) + '">' + (wp == null ? '–' : wp.toFixed(1) + '%') + '</span> · Liquor <span class="' + c(lp, x.lt) + '">' + (lp == null ? '–' : lp.toFixed(1) + '%') + '</span></span></span>' +
      '<span class="m-hcard-r"><span class="m-hcard-a">' + d0(x.w + x.l) + '</span><span class="m-hcard-m">spent</span></span><i class="ti ti-chevron-right m-hcard-go" aria-hidden="true"></i></button>';
  }
  // La semana que acaba de cerrar dice "Ready to review"; una más vieja
  // que se quedó sin aprobar, "Not approved".
  const etiquetaPend = (p) => p && p.desde < A().semanas().pasada.desde ? 'Not approved' : 'Ready to review';
  function filaPend(p) {
    const x = numerosPend(p), wp = pct(x.w, x.sw), lp = pct(x.l, x.sl);
    return '<button type="button" class="m-hcard mk-pend" data-rev="' + esc(p.desde) + '"><span class="m-hcard-l"><span class="m-hcard-v">' + rango(p.desde, p.hasta) + '</span>' +
      '<span class="m-hcard-m">Filled from your invoices' + (wp != null ? ' · wine ' + wp.toFixed(1) + '%' : '') + (lp != null ? ' · liquor ' + lp.toFixed(1) + '%' : '') + '</span>' +
      '<span class="m-hs m-hs-corto">' + etiquetaPend(p) + '</span></span>' +
      '<span class="m-hcard-r"><span class="m-hcard-a">' + d0(x.w + x.l) + '</span></span><i class="ti ti-chevron-right m-hcard-go" aria-hidden="true"></i></button>';
  }

  function pintarLista() {
    const h = _host;
    const cab = cabecera('Costs', nombreLoc(), _d && _d.pend ? 'Ready to review' : '', aMas);
    if (!_d) { h.innerHTML = cab + '<div class="m-ipie">Reading your weeks…</div>'; return; }
    if (_d.error) { h.innerHTML = cab + '<div class="m-ipie">Could not read Costs: ' + esc(_d.error) + '</div>'; return; }
    const s = _d.semanales;
    if (!s.length && !_d.pend) {
      h.innerHTML = cab + '<div class="m-ipie">No weeks yet. Costs fills itself once MarginEdge invoices or Toast sales come in for a full week, Monday to Sunday. You can still save a week by hand in Cost Report on a computer.</div>';
      return;
    }
    const m = metasVista();
    const ult = s.slice(-3).reverse();
    h.innerHTML = cab +
      (_d.pendientes || []).slice().reverse().map(filaPend).join('') +
      '<div class="m-cnt-car"><div class="m-cnt-k">Last 4 weeks with a report</div>' + barras(ultimas4(), false, m) + leyenda(m) +
        '<div class="m-ts-pie"><button type="button" class="m-ts-mas" data-hist>See all weeks <i class="ti ti-chevron-right" aria-hidden="true"></i></button></div></div>' +
      (ult.length ? '<div class="m-lab">Approved weeks</div>' + ult.map(filaSemana).join('') +
        item('ti-history', 'All weeks', s.length + ' saved · ' + fd(dia(s[0].period_from)) + ' – ' + fd(dia(s[s.length - 1].period_to)), ' data-hist') : '');
    enlazarLista(h);
  }
  function enlazarLista(h) {
    h.querySelectorAll('[data-hist]').forEach(b => { b.onclick = () => { _vista = 'historia'; pintar(); }; });
    h.querySelectorAll('[data-rep]').forEach(b => { b.onclick = () => { _vista = 'semana'; _sel = b.dataset.rep; pintar(); }; });
    h.querySelectorAll('[data-rev]').forEach(b => { b.onclick = () => { if (elegir(b.dataset.rev)) { _vista = 'revision'; pintar(); } }; });
  }

  function pintarHistoria() {
    const h = _host;
    const cab = cabecera('Costs', 'All weeks · ' + nombreLoc(), '', aLista);
    const S = A().semanas();
    const desde = A().masDias(S.esta.desde, -7 * _rangoHist);
    const s = _d.semanales.filter(r => dia(r.period_from) >= desde);
    // Entre dos semanas que no se siguen, un hueco: las barras no
    // fingen que Sep 7 – Nov 29 existió.
    // Las que esperan revisión van en su lugar, punteadas.
    const filas = [], huecos = [];
    const t = todasLasSemanas().filter(x => x.desde >= desde);
    t.forEach((x, i) => {
      if (i && A().masDias(t[i - 1].desde, 7) < x.desde) {
        filas.push({ hueco: true });
        huecos.push([A().masDias(t[i - 1].desde, 7), A().masDias(x.desde, -1)]);
      }
      filas.push(barraDeSemana(x));
    });
    const sw = s.reduce((a, r) => a + num(r.wine_sales), 0), sl = s.reduce((a, r) => a + num(r.liquor_sales), 0);
    const bw = s.reduce((a, r) => a + num(r.total_wine), 0), bl = s.reduce((a, r) => a + num(r.total_liquor), 0);
    const m = metasVista();
    const avg = (b, v, t) => { const p = pct(b, v); return '<b class="' + (p == null || t == null ? '' : p <= t ? 'ok' : 'am') + '">' + (p == null ? '–' : p.toFixed(1) + '%') + '</b>'; };
    // Por mes, el más reciente arriba; los dos primeros abiertos.
    const porMes = new Map();
    s.slice().reverse().forEach(r => { const k = dia(r.period_to).slice(0, 7); if (!porMes.has(k)) porMes.set(k, []); porMes.get(k).push(r); });
    const claves = [...porMes.keys()];
    if (!_mesesAbiertos) _mesesAbiertos = new Set(claves.slice(0, 2));
    const anio = S.hoy.slice(0, 4);
    h.innerHTML = cab +
      '<div class="m-cnt-car"><div class="m-sx-tabs" role="tablist">' +
        [[13, '3 months'], [26, '6 months'], [52, '1 year']].map(([k, t]) => '<button type="button" role="tab" data-rango="' + k + '"' + (k === _rangoHist ? ' class="on" aria-selected="true"' : ' aria-selected="false"') + '>' + t + '</button>').join('') + '</div>' +
        (filas.length ? barras(filas, true, m) + leyenda(m) : '<p class="m-tj-vacio">No weeks saved in this range.</p>') +
        '<div class="m-cnt-mini"><div>' + avg(bw, sw, m.wine) + '<span>wine, avg</span></div><div>' + avg(bl, sl, m.liquor) + '<span>liquor, avg</span></div><div><b>' + s.length + '</b><span>weeks saved</span></div></div>' +
      '</div>' +
      huecos.slice(-3).reverse().map(([a, b]) => '<span class="mk-gap">' + rango(a, b) + ' · no reports saved</span>').join('') +
      claves.map(k => {
        const abierto = _mesesAbiertos.has(k), n = porMes.get(k).length;
        return '<button type="button" class="m-hmes' + (abierto ? ' on' : '') + '" data-mes="' + k + '"><i class="ti ti-chevron-right m-hmes-v" aria-hidden="true"></i>' +
          '<span class="m-hmes-t">' + MESL[Number(k.slice(5, 7)) - 1] + (k.slice(0, 4) !== anio ? ' ' + k.slice(0, 4) : '') + '</span><span class="m-hmes-m">' + n + ' week' + (n === 1 ? '' : 's') + '</span></button>' +
          (abierto ? '<div class="m-hmes-c">' + porMes.get(k).map(filaSemana).join('') + '</div>' : '');
      }).join('');
    h.querySelectorAll('[data-rango]').forEach(b => { b.onclick = () => { _rangoHist = Number(b.dataset.rango); pintar(); }; });
    h.querySelectorAll('[data-mes]').forEach(b => { b.onclick = () => {
      const k = b.dataset.mes;
      if (_mesesAbiertos.has(k)) _mesesAbiertos.delete(k); else _mesesAbiertos.add(k);
      pintar();
    }; });
    enlazarLista(h);
  }

  // Una semana guardada: la misma pantalla que la revisión, sin el botón.
  function pintarSemana() {
    const h = _host;
    const r = _d.reportes.find(x => String(x.id) === String(_sel));
    if (!r) { aLista(); return; }
    const x = deReporte(r);
    const cab = cabecera('Costs', rango(x.desde, x.hasta), '', aLista);
    const cuando = r.created_at ? new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(r.created_at)).replace(',', '') : '';
    const vs = Array.isArray(r.vendors) ? r.vendors.filter(v => num(v.wine) || num(v.liquor)) : [];
    const subV = (v) => {
      const partes = [];
      if (num(v.wine)) partes.push('Wine ' + d2(num(v.wine)));
      if (num(v.liquor)) partes.push((partes.length ? 'liquor ' : 'Liquor ') + d2(num(v.liquor)));
      return esc(partes.join(' · '));
    };
    h.innerHTML = cab +
      '<div class="m-cnt-car"><div class="m-cnt-k">' + ok(true) + 'Approved' + (cuando ? ' · saved ' + esc(cuando) : '') + '</div>' +
        duo(x.w, x.l, x.sw, x.sl, x.wt, x.lt) + mini(x.sw + x.sl, x.w + x.l) + '</div>' +
      '<div class="m-lab">Wine &amp; liquor</div>' +
      lc('Wine', d2(x.sw) + ' sold', 'Bought ' + d2(x.w), pct(x.w, x.sw) == null ? '–' : pct(x.w, x.sw).toFixed(1) + '% cost') +
      lc('Liquor', d2(x.sl) + ' sold', 'Bought ' + d2(x.l), pct(x.l, x.sl) == null ? '–' : pct(x.l, x.sl).toFixed(1) + '% cost') +
      (vs.length ? '<div class="m-lab">Purchases</div>' + vs.map(v => /^transfers?$/i.test(v.name || '')
        ? filaTransfers(num(v.wine) + num(v.liquor), subV(v)) : filaV(v.name || '', num(v.wine) + num(v.liquor), subV(v))).join('') : '') +
      '<div class="m-lab">Targets &amp; last year</div>' +
      item('ti-target', 'Wine target', x.wt != null ? x.wt + '% of wine sales' : 'Not set', '', true) +
      item('ti-target', 'Liquor target', x.lt != null ? x.lt + '% of liquor sales' : 'Not set', '', true) +
      item('ti-calendar-repeat', 'Sales last year', num(r.wine_sales_ly) || num(r.liquor_sales_ly)
        ? 'Wine ' + d0(num(r.wine_sales_ly)) + ' · liquor ' + d0(num(r.liquor_sales_ly)) : 'Not typed that week', '', true) +
      (r.notes ? '<div class="m-ipie">' + esc(r.notes) + '</div>' : '');
  }

  // ── La revisión ──────────────────────────────────────────────────────
  function pintarRevision() {
    const h = _host, p = _d.pend;
    if (!p) { aLista(); return; }
    const v = revDe(p), r = p.r, x = numerosPend(p);
    const cab = cabecera('Costs', rango(p.desde, p.hasta), etiquetaPend(p), aLista);
    const fuenteVenta = (k) => v[k] != null ? 'typed by you' : 'from Toast';
    const filaVendor = (f, i) => {
      const total = f.wine + f.liquor;
      const como = f.facturadoComo.filter(c => c.toUpperCase() !== f.name.toUpperCase());
      const partes = [];
      if (como.length) partes.push('Billed as ' + como.slice(0, 2).join(', ') + (como.length > 2 ? ' +' + (como.length - 2) : ''));
      partes.push(f.lineas + (f.lineas === 1 ? ' line' : ' lines'));
      const sinOrden = f.sinOrden > 0 && f.casadas === 0;
      partes.push(sinOrden ? 'no order to match' : f.sinOrden ? f.sinOrden + ' with no order' : 'matched');
      return f.transfer ? filaTransfers(total, esc(partes.join(' · ')), ' data-v="' + i + '"')
        : filaV(f.name, total, esc(partes.join(' · ')), sinOrden, ' data-v="' + i + '"');
    };
    const avisos = [];
    if (r.sinVentas.length) avisos.push('No Toast sales for ' + r.sinVentas.map(d => dsem(d) + ' ' + fd(d)).join(', ') + '. Tap Wine or Liquor to type the week’s sales.');
    if (r.netos.length) avisos.push('Sales for ' + r.netos.length + (r.netos.length === 1 ? ' day is' : ' days are') + ' after discounts: ' +
      (r.netos.length === 1 ? 'that day was' : 'those days were') + ' loaded from Toast before the app kept the before-discount amount.');
    if (r.fuera.length) avisos.push('Left out: ' + r.fuera.slice(0, 3).map(f => f.vendor + ' · ' + f.producto + ' ' + d2(f.importe)).join('; ') +
      (r.fuera.length > 3 ? ' and ' + (r.fuera.length - 3) + ' more' : '') + '. Not from a wine or liquor vendor.');
    h.innerHTML = cab +
      '<div class="m-cnt-car"><div class="m-cnt-k">' + etiquetaPend(p) + ' · from MarginEdge and Toast</div>' +
        duo(x.w, x.l, x.sw, x.sl, x.wt, x.lt) + mini(x.sw + x.sl, x.w + x.l) + '</div>' +
      '<div class="m-lab">Wine &amp; liquor</div>' +
      lc('Wine', d2(x.sw) + ' sold', 'Bought ' + d2(x.w), pct(x.w, x.sw) == null ? fuenteVenta('wineSales') : pct(x.w, x.sw).toFixed(1) + '% cost', ' data-venta="wineSales"') +
      lc('Liquor', d2(x.sl) + ' sold', 'Bought ' + d2(x.l), pct(x.l, x.sl) == null ? fuenteVenta('liquorSales') : pct(x.l, x.sl).toFixed(1) + '% cost', ' data-venta="liquorSales"') +
      '<div class="m-lab">Purchases · from MarginEdge</div>' +
      (r.vendors.filter(f => !f.transfer).map((f) => filaVendor(f, r.vendors.indexOf(f))).join('') || '<div class="m-ipie">No wine or liquor invoices this week.</div>') +
      (r.vendors.some(f => f.transfer) ? r.vendors.filter(f => f.transfer).map(f => filaVendor(f, r.vendors.indexOf(f))).join('')
        : filaTransfers(0, 'None this week')) +
      '<div class="m-lab">Yours to set</div>' +
      item('ti-target', 'Wine target', v.wineTarget != null ? v.wineTarget + '% of wine sales' : 'Tap to set it', ' data-meta="wineTarget"') +
      item('ti-target', 'Liquor target', v.liquorTarget != null ? v.liquorTarget + '% of liquor sales' : 'Tap to set it', ' data-meta="liquorTarget"') +
      item('ti-calendar-repeat', 'Wine sales last year', v.wineSalesLY != null ? d2(v.wineSalesLY) : 'Tap to type it', ' data-ly="wineSalesLY"') +
      item('ti-calendar-repeat', 'Liquor sales last year', v.liquorSalesLY != null ? d2(v.liquorSalesLY) : 'Tap to type it', ' data-ly="liquorSalesLY"') +
      (avisos.length ? '<div class="m-ipie mk-aviso">' + avisos.map(esc).join('<br>') + '</div>' : '') +
      // id="msSave", el de los Save de Settings: así entra en las reglas de
      // mobile-app.css que lo dejan fijo encima del menú y en Liquid Glass
      // (Axel, 2026-12-12). Con un id propio rodaba con la página.
      '<div class="m-tx-hueco"></div><button type="button" class="m-set-save" id="msSave">Approve &amp; save week</button>';

    h.querySelectorAll('[data-meta]').forEach(b => { b.onclick = () => teclear(b.dataset.meta, {
      titulo: b.dataset.meta === 'wineTarget' ? 'Wine target' : 'Liquor target', sub: 'Cost as a % of sales', unidad: '%', enteros: 2, decimales: 1 }); });
    h.querySelectorAll('[data-ly]').forEach(b => { b.onclick = () => teclear(b.dataset.ly, {
      titulo: b.dataset.ly === 'wineSalesLY' ? 'Wine sales last year' : 'Liquor sales last year', sub: 'Same week, last year', unidad: 'dollars', enteros: 6, decimales: 2 }); });
    h.querySelectorAll('[data-venta]').forEach(b => { b.onclick = () => teclear(b.dataset.venta, {
      titulo: b.dataset.venta === 'wineSales' ? 'Wine sales' : 'Liquor sales',
      sub: rango(p.desde, p.hasta) + ' · Toast says ' + d2(b.dataset.venta === 'wineSales' ? r.wineSales : r.liquorSales),
      unidad: 'dollars', enteros: 6, decimales: 2, inicial: v[b.dataset.venta] != null ? v[b.dataset.venta] : (b.dataset.venta === 'wineSales' ? r.wineSales : r.liquorSales) }); });
    h.querySelectorAll('[data-v]').forEach(b => { b.onclick = () => detalleVendor(r.vendors[Number(b.dataset.v)]); });
    const save = h.querySelector('#msSave');
    if (save) save.onclick = () => aprobar(save);
  }

  function teclear(campo, o) {
    const NP = window.BarStockNumPad;
    const rv = _d && _d.pend ? revDe(_d.pend) : null;
    if (!NP || !rv) return;
    NP.abrir({
      titulo: o.titulo, sub: esc(o.sub), unidad: o.unidad, enteros: o.enteros, decimales: o.decimales,
      inicial: o.inicial != null ? o.inicial : (rv[campo] != null ? rv[campo] : ''),
      cero: true, boton: () => 'Use it',
      guardar: async (n) => { rv[campo] = n; pintar(); return { ok: true }; }
    });
  }

  // De dónde sale la fila: con qué nombre facturó MarginEdge y cuántas
  // líneas casaron con una orden. Sólo para leer.
  function detalleVendor(f) {
    if (!f) return;
    const vieja = document.getElementById('mSheet');
    if (vieja) vieja.remove();
    const h = document.createElement('div');
    h.className = 'm-sheet';
    h.id = 'mSheet';
    const lineas = [
      ['Wine', d2(f.wine)], ['Liquor', d2(f.liquor)],
      ['Invoice lines', String(f.lineas)],
      ['Matched to an order', String(f.casadas)],
      f.sinOrden ? ['No order to match', String(f.sinOrden)] : null,
      ['Billed in MarginEdge as', f.facturadoComo.join(', ') || '–']
    ].filter(Boolean);
    h.innerHTML = '<div class="m-sheet-bg"></div><div class="m-sheet-box" role="dialog" aria-label="' + esc(f.name) + '"><div class="m-sheet-grip"></div>' +
      '<div class="m-kp-t">' + esc(f.transfer ? 'Transfers' : f.name) + '</div>' +
      '<div class="m-kp-s">' + (f.transfer ? 'Received counts as bought here; sent is taken off.' : f.sinOrden && !f.casadas
        ? 'No BarStock order matched these lines. They count because this vendor sells wine and liquor.'
        : 'The vendor is the BarStock order each invoice matched.') + '</div>' +
      lineas.map(([k, v]) => '<div class="m-ts-r"><span class="n">' + esc(k) + '</span><span class="v"><b>' + esc(v) + '</b></span></div>').join('') +
      '</div>';
    document.body.appendChild(h);
    const cerrar = () => h.remove();
    if (window.BarStockSheet && window.BarStockSheet.enganchar) window.BarStockSheet.enganchar(h, cerrar);
    h.querySelector('.m-sheet-bg').onclick = cerrar;
  }

  // Aprobar = guardar en cost_reports, como el Cost Report de siempre.
  // Antes se vuelve a leer la lista: si otro teléfono (o el escritorio)
  // ya guardó esa semana, no se guarda dos veces. Lo usan el teléfono y
  // Costs del escritorio (desk-costs.js): UNA forma de aprobar.
  //   donde: 'phone' | 'desktop' (sólo para la nota del reporte)
  //   → { ya: reporte }  si ya estaba guardada
  //   → { guardado }     el que se acaba de guardar
  async function aprobarSemana(donde) {
    const p = _d && _d.pend;
    if (!p) throw new Error('No week waiting for review');
    const todos = await C().listReports();
    const ya = (todos || []).find(r => A().esSemanal(r) && dia(r.period_from) === p.desde);
    if (ya) { await cargar(true); return { ya }; }
    const v = revDe(p), x = numerosPend(p);
    const guardado = await C().saveReport(armarReporte(p, v, x, donde));
    _revs.delete(p.desde);
    if (_pendSel === p.desde) _pendSel = null;
    A().olvidar();
    await cargar(true);
    return { guardado };
  }
  async function aprobar(boton) {
    const p = _d && _d.pend;
    if (!p || boton.dataset.ocupado) return;
    boton.dataset.ocupado = '1';
    boton.disabled = true;
    const antes = boton.textContent;
    boton.textContent = 'Saving…';
    try {
      const res = await aprobarSemana('phone');
      if (res.ya) {
        toast('This week was already saved');
        _vista = 'semana'; _sel = String(res.ya.id); pintar();
        return;
      }
      toast('Week approved and saved');
      if (res.guardado && res.guardado.id) { _vista = 'semana'; _sel = String(res.guardado.id); } else _vista = 'lista';
      pintar();
    } catch (e) {
      toast('Not saved: ' + (e && e.message || e));
      boton.textContent = antes;
      boton.disabled = false;
    } finally {
      delete boton.dataset.ocupado;
    }
  }

  // Lo que se guarda: la forma de siempre ({ name, wine, liquor } por
  // proveedor, metas en texto), y de más, de dónde salió cada fila. El
  // escritorio lee sólo name, wine y liquor; lo demás no le estorba.
  // Las notas que él escriba (el escritorio tiene su campo) van delante de
  // la de dónde salió la semana.
  function armarReporte(p, v, x, donde) {
    const r = p.r;
    const en = donde === 'desktop' ? 'desktop' : 'phone';
    const fuentes = ['MarginEdge invoices'];
    fuentes.push(v.wineSales != null || v.liquorSales != null ? 'sales typed on the ' + en : 'Toast sales before discounts');
    return {
      periodFrom: p.desde, periodTo: p.hasta,
      vendors: r.vendors.map(f => ({
        name: f.name, wine: f.wine, liquor: f.liquor,
        source: 'marginedge', lines: f.lineas, matched: f.casadas, noOrder: f.sinOrden, billedAs: f.facturadoComo
      })),
      totalWine: x.w, totalLiquor: x.l,
      wineSales: x.sw, liquorSales: x.sl,
      wineTarget: v.wineTarget != null ? String(v.wineTarget) : '',
      liquorTarget: v.liquorTarget != null ? String(v.liquorTarget) : '',
      wineSalesLY: v.wineSalesLY || 0, liquorSalesLY: v.liquorSalesLY || 0,
      notes: (v.notas && String(v.notas).trim() ? String(v.notas).trim() + '\n' : '') +
        'Filled from ' + fuentes.join(' and ') + ', approved on the ' + en + '.' +
        (r.netos.length && v.wineSales == null && v.liquorSales == null ? ' ' + r.netos.length + ' day(s) of sales after discounts.' : '')
    };
  }

  function pintar() {
    if (!_host) return;
    if (!puede()) { _host.innerHTML = cabecera('Costs', '', '', aMas) + '<div class="m-ipie">Costs is not in your access.</div>'; return; }
    if (_d && !_d.error && _vista === 'historia') pintarHistoria();
    else if (_d && !_d.error && _vista === 'semana') pintarSemana();
    else if (_d && !_d.error && _vista === 'revision') pintarRevision();
    else pintarLista();
  }
  _oyentes.add(() => { if (_host && _host.classList.contains('on')) pintar(); });

  function montar(host) {
    _host = host; _vista = 'lista'; _sel = null; _mesesAbiertos = null;
    pintar();
    if (puede()) cargar().then(pintar);
  }
  function abrir(vista, desde) {
    const m = M();
    if (!m) return;
    m.ir('costs');
    if (vista === 'revision' && desde) elegir(desde);
    if (vista === 'revision' && _d && _d.pend) { _vista = 'revision'; pintar(); }
  }

  // ── El Home: la pestaña Costs (opción A) ─────────────────────────────
  //
  // La semana que acaba de cerrar (la que espera revisión, o la última
  // aprobada), sus dos porcentajes, las 4 semanas en barras chicas y lo
  // que va de esta semana EN DINERO: un porcentaje a mitad de semana
  // engaña (las compras llegan el lunes y las ventas el fin de semana).
  // Se lee sólo cuando se abre la pestaña.
  let _homeVista = 'pasada';
  function pintarHome(caja, op) {
    if (!caja) return;
    op = op || {};
    const cab = (acc) => '<div class="m-ts-h m-ts-marca"><span class="m-ts-ti"><b class="mk-ti">Costs</b></span>' + (acc || '') + '</div>';
    const nada = (t) => '<div class="m-ts m-tj">' + cab() + '<p class="m-tj-nada">' + esc(t) + '</p></div>';
    let html;
    if (!A() || !C()) html = nada('Costs is not available here.');
    else if (!veDinero()) html = '<div class="m-ts m-tj">' + cab() + '<div class="m-tj-tapa"><i class="ti ti-lock" aria-hidden="true"></i><span>' + esc(op.tapa || 'Not in your access') + '</span></div></div>';
    else if (!_d) {
      if (op.activa) cargar();
      html = nada('Reading your weeks…');
    } else if (_d.error) html = nada('Could not read Costs: ' + _d.error);
    else if (!_d.semanales.length && !_d.pend && !(_d.esta && (_d.esta.r.lineasBebida || _d.esta.r.hayVentas))) {
      html = nada('No weeks yet. Costs fills itself once MarginEdge invoices or Toast sales come in.');
    } else {
      if (op.activa) cargar();   // si ya es vieja, se relee y vuelve a pintar
      const seg = '<span class="m-ts-acc"><span class="m-ts-seg" role="group" aria-label="Week">' +
        '<button type="button" data-hcv="pasada"' + (_homeVista === 'pasada' ? ' class="on"' : '') + '>Last week</button>' +
        '<button type="button" data-hcv="esta"' + (_homeVista === 'esta' ? ' class="on"' : '') + '>This week</button></span></span>';
      const e = _d.esta;
      const hoy = A().semanas().hoy;
      const estaSoFar = e ? '<div class="m-ts-top"><div class="m-ts-top-h m-tj-h"><span>This week so far · ' + (e.desde === e.hasta ? dsem(e.desde) : dsem(e.desde) + ' – ' + dsem(e.hasta)) +
        '</span><small>cost settles Sunday</small></div>' +
        '<div class="m-ts-r"><span class="n">Wine</span><span class="v"><b>' + d0(e.r.totalWine) + '</b><small>bought of ' + d0(e.r.wineSales) + ' sold</small></span></div>' +
        '<div class="m-ts-r"><span class="n">Liquor</span><span class="v"><b>' + d0(e.r.totalLiquor) + '</b><small>bought of ' + d0(e.r.liquorSales) + ' sold</small></span></div></div>' : '';
      const mas = '<button type="button" class="m-ts-mas" data-hcopen>Open Costs <i class="ti ti-chevron-right" aria-hidden="true"></i></button>';
      let cuerpo;
      if (_homeVista === 'esta') {
        cuerpo = (e ? '<div class="m-ts-sem"><button type="button" class="m-ts-semt on">' + rango(e.desde, hoy) + ' · <b>' + d0(e.r.totalWine + e.r.totalLiquor) + ' so far</b></button></div>' + estaSoFar
          : '<p class="m-tj-vacio">Nothing read for this week yet.</p>') +
          '<div class="m-ts-pie">' + mas + '</div>';
      } else {
        // La última semana cerrada: la que espera o la aprobada. Si una
        // más vieja se quedó sin aprobar, la pastilla lo dice.
        const u = ultimaSemana(), nPend = (_d.pendientes || []).length;
        const x = u ? (u.pend ? numerosPend(u.pend) : deReporte(u.rep)) : null;
        const pie = u && u.pend ? '<span class="m-hs m-hs-corto mk-pill">' + (nPend > 1 ? nPend + ' to review' : etiquetaPend(u.pend)) + '</span>'
          : nPend ? '<span class="m-hs m-hs-corto mk-pill">' + nPend + ' not approved</span>'
          : u ? '<span class="mk-hecho">' + ok(true) + 'Approved</span>' : '';
        cuerpo = x
          ? '<div class="m-ts-sem"><button type="button" class="m-ts-semt on">' + rango(x.desde, x.hasta) + ' · <b>' + d0(x.w + x.l) + ' spent</b></button></div>' +
            duo(x.w, x.l, x.sw, x.sl, x.wt, x.lt) + barras(ultimas4(), true, metasVista()) + estaSoFar +
            '<div class="m-ts-pie mk-pie">' + pie + mas + '</div>'
          : estaSoFar + '<div class="m-ts-pie">' + mas + '</div>';
      }
      html = '<div class="m-ts m-tj">' + cab(seg) + cuerpo + '</div>';
    }
    if (caja._html !== html) { caja.innerHTML = html; caja._html = html; }
    caja.querySelectorAll('[data-hcv]').forEach(b => { b.onclick = () => { _homeVista = b.dataset.hcv; pintarHome(caja, op); }; });
    caja.querySelectorAll('[data-hcopen]').forEach(b => { b.onclick = () => {
      // Una sola esperando: su revisión. Más de una: la lista, con todas.
      const u = _d && _homeVista === 'pasada' && (_d.pendientes || []).length === 1 ? ultimaSemana() : null;
      abrir(u && u.pend ? 'revision' : null, u && u.pend ? u.desde : null);
    }; });
    if (!caja._oyente) {
      caja._oyente = () => { if (caja.isConnected && !caja.hidden) pintarHome(caja, caja._op); };
      _oyentes.add(caja._oyente);
    }
    caja._op = op;
  }

  function registrar() {
    if (!window.BarStockMobile) return;
    window.BarStockMobile.register({
      id: 'costs', icon: 'ti-receipt-2', label: 'Costs', tab: false,
      mount: montar,
      show(host) { montar(host); },
      atras(host, hacerlo) {
        if (hacerlo) { if (_vista !== 'lista') aLista(); else aMas(); }
        return true;
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', registrar);
  else registrar();

  // Lo que lee Costs del escritorio (desk-costs.js): los mismos datos, la
  // misma semana en revisión (_revs: lo que él cambie en un sitio se ve en
  // el otro) y la misma forma de aprobar. El escritorio no calcula nada.
  function fijar(campo, valor) {
    if (!_d || !_d.pend) return;
    revDe(_d.pend)[campo] = valor;
    avisar();
  }
  function alCambiar(fn) { _oyentes.add(fn); return () => _oyentes.delete(fn); }

  window.BarStockMobileCosts = {
    puede, cargar, montar, abrir, pintarHome, barras, duo, armarReporte,
    datos: () => _d, revision: () => (_d && _d.pend ? revDe(_d.pend) : null),
    elegir, todasLasSemanas, ultimaSemana, barraDeSemana, etiquetaPend,
    numerosPend, deReporte, barraDe, ultimas4, metasVista, metasUltimas, leyenda,
    aprobarSemana, fijar, alCambiar, pct, rango, fd,
    _estado: () => ({ vista: _vista, sel: _sel, rev: _d && _d.pend ? _revs.get(_d.pend.desde) || null : null, datos: _d }),
    _olvidar: () => { _d = null; _leyendo = null; _leidoEn = 0; _pendSel = null; _revs.clear(); _homeVista = 'pasada'; }
  };
})();
