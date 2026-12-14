(() => {
  if (window.BarStockDeskCosts) return;

  // ── Reports › Costs en el escritorio, con el diseño nuevo (Axel,
  //    2026-12-12: "primero deberías empezar por el cost de escritorio con
  //    el diseño nuevo") ──
  //
  // Es Costs del TELÉFONO (mobile-costs.js, lámina v9 "check only") con
  // la forma de los reportes del escritorio (la de Counts: el resumen
  // arriba, cada semana su fila, el reporte de una al tocarla):
  //   - Weeks: la semana que espera revisión en ámbar, las semanas en
  //     barras (vino y licor), y cada semana aprobada con su palomita.
  //   - Months: lo de cada mes sumando sus semanas, y los reportes de un
  //     periodo largo que se guardaron a mano (May 4 – May 31…).
  //   - Una semana: Wine cost y Liquor cost de protagonistas, lo vendido y
  //     lo gastado, contra la meta y el año pasado, y las compras por
  //     proveedor. Export (PDF, Email) y Delete.
  //   - La revisión: lo mismo con lo que es suyo para escribir (ventas,
  //     metas, año pasado, notas) y Approve & save week en la barra de
  //     cristal.
  //
  // Los datos, la semana en revisión y el aprobar son UNOS, los de
  // mobile-costs (datos, revision, fijar, aprobarSemana): lo que se cambia
  // en el escritorio se ve en el teléfono y al revés, y no hay una segunda
  // forma de guardar. Aquí no se calcula nada de la semana.
  //
  // El Cost Report de siempre (cost-report.js) NO se borra: vive en la
  // misma sección, detrás de ⋯ › "Classic report", con todo lo que tenía
  // (una semana a mano para una locación sin MarginEdge ni Toast, el
  // reporte mensual armado de semanas, Compare, Import/Export). PDF y
  // Email de una semana los hace él (cargándola en su formulario).

  const MC = () => window.BarStockMobileCosts;
  const A = () => window.BarStockCostAutofill;
  const C = () => window.BarStockCostReportCloud;
  const CR = () => window.BarStockCostReport;
  const DH = () => window.BarStockDeskHeader;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (x) => Number(x) || 0;
  const d0 = (x) => (x < 0 ? '−$' : '$') + Math.round(Math.abs(x)).toLocaleString('en-US');
  const d2 = (x) => (x < 0 ? '−$' : '$') + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const p1 = (p) => (p == null ? '–' : p.toFixed(1) + '%');
  const dia = (s) => String(s || '').slice(0, 10);
  const MESL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const avisar = (t) => { if (window.BarStockToast) window.BarStockToast.show(t); };
  const pct = (b, s) => (MC() ? MC().pct(b, s) : null);
  const rango = (a, b) => (MC() ? MC().rango(a, b) : a + ' – ' + b);
  // Verde dentro de la meta, ámbar fuera; sin meta o sin ventas, sin color.
  const tono = (p, t) => (p == null || t == null ? '' : p <= t ? 'ok' : 'am');

  let _sec = null, _vista = 'semanas', _sel = null, _guardando = false, _quitarOyente = null;
  const abierta = () => !!(_sec && _sec.classList.contains('bs-active-section'));
  const esDk = () => document.body.classList.contains('dk');
  const caja = () => _sec && _sec.querySelector('#dkCost');
  const datos = () => (MC() ? MC().datos() : null);
  const puede = () => !!(MC() && MC().puede());

  // ── Piezas ──
  const ok = () => '<span class="dkx-ok" aria-label="Approved"><i class="ti ti-check" aria-hidden="true"></i></span>';
  // Wine cost y Liquor cost, partidos por la raya (la de la lámina).
  function duo(x) {
    const una = (k, b, s, t) => {
      const p = pct(b, s);
      const nota = p == null ? 'No sales to compare'
        : t == null ? 'No target set'
        : p <= t ? 'Under your ' + t + '% target'
        : (Math.round((p - t) * 10) / 10).toFixed(1) + ' pts over your ' + t + '%';
      return `<div><span class="dkn-k">${k}</span><div class="dkn-big ${tono(p, t)}">${p1(p)}</div><small class="${p != null && t != null && p > t ? 'am' : ''}">${esc(nota)}</small></div>`;
    };
    return `<div class="dkx-duo">${una('Wine cost', x.w, x.sw, x.wt)}${una('Liquor cost', x.l, x.sl, x.lt)}</div>`;
  }
  // Sold, spent y, si se escribió, cómo van las ventas contra el año pasado.
  function mini(x, ly) {
    const vs = (ahora, antes) => antes > 0 ? (ahora >= antes ? '+' : '−') + Math.abs(Math.round((ahora - antes) / antes * 1000) / 10).toFixed(1) + '%' : null;
    const c = ly ? vs(x.sw + x.sl, ly.w + ly.l) : null;
    return `<div class="dkn-mini"><div><b>${d0(x.sw + x.sl)}</b><span>sold</span></div><div><b>${d0(x.w + x.l)}</b><span>spent</span></div>` +
      `<div><b class="${c && c[0] === '−' ? 'am' : c ? 'ok' : ''}">${c || '–'}</b><span>${c ? 'sales vs last year' : 'no last year typed'}</span></div></div>`;
  }
  function grafica(filas, metas) {
    const M = MC();
    if (!M || !filas.length) return '';
    return `<div class="dkx-graf">${M.barras(filas, false, metas)}${M.leyenda(metas || {})}</div>`;
  }

  // ── Weeks ──
  function htmlSemanas(d) {
    const M = MC();
    const s = d.semanales;
    if (!s.length && !d.pend) {
      return `<div class="dkn-nada"><i class="ti ti-chart-bar" aria-hidden="true"></i><b>No weeks yet</b><small>Costs fills itself once MarginEdge invoices or Toast sales come in for a full week, Monday to Sunday. You can still type a week by hand in ⋯ › Classic report.</small></div>`;
    }
    const m = M.metasVista();
    // Arriba, la última semana cerrada: la que espera o la aprobada.
    const u = M.ultimaSemana();
    const top = u.pend ? M.numerosPend(u.pend) : M.deReporte(u.rep);
    // Las barras: las 12 últimas semanas, aprobadas o esperando revisión.
    const barras = M.todasLasSemanas().slice(-12).map(M.barraDeSemana);
    const cab = `<div class="dkn-cab dkx-cab">
        <div class="dkx-cab-l"><div class="dkn-k">${!u.pend ? 'Last week approved' : M.etiquetaPend(u.pend) === 'Not approved' ? 'Not approved' : 'Last week · ready to review'} · ${esc(rango(top.desde, top.hasta))}</div>${duo(top)}${mini(top)}</div>
        ${grafica(barras, m)}
      </div>`;
    // Cada semana sin aprobar, en su fila ámbar, la más nueva arriba: una
    // que no se aprobó se queda aquí hasta que se apruebe.
    const pend = (d.pendientes || []).slice().reverse().map(p => {
      const x = M.numerosPend(p);
      return `<button type="button" class="dkn-fila dkx-lc dkx-pend" data-rev="${esc(p.desde)}">
        <span><b>${esc(rango(x.desde, x.hasta))}</b><small>Filled from your invoices</small></span>
        <span class="n ${tono(pct(x.w, x.sw), x.wt)}">${p1(pct(x.w, x.sw))}</span><span class="n ${tono(pct(x.l, x.sl), x.lt)}">${p1(pct(x.l, x.sl))}</span>
        <span class="n">${d0(x.sw + x.sl)}</span><span class="n">${d0(x.w + x.l)}</span><span class="n"><span class="dkx-pill">${esc(M.etiquetaPend(p))}</span></span></button>`;
    }).join('');
    // Por mes, el más reciente arriba.
    const porMes = new Map();
    s.slice().reverse().forEach(r => { const k = dia(r.period_to).slice(0, 7); if (!porMes.has(k)) porMes.set(k, []); porMes.get(k).push(r); });
    const anio = A() ? A().semanas().hoy.slice(0, 4) : '';
    const filas = [...porMes.entries()].map(([k, rs]) =>
      `<div class="dkn-sk">${MESL[Number(k.slice(5, 7)) - 1]}${k.slice(0, 4) !== anio ? ' ' + k.slice(0, 4) : ''} · ${rs.length} week${rs.length === 1 ? '' : 's'}</div>` +
      rs.map(filaReporte).join('')).join('');
    return cab + `<div class="dkn-cols dkx-lc"><span>WEEK</span><span>WINE COST</span><span>LIQUOR COST</span><span>SOLD</span><span>SPENT</span><span></span></div>` + pend + filas;
  }
  function filaReporte(r) {
    const x = MC().deReporte(r), wp = pct(x.w, x.sw), lp = pct(x.l, x.sl);
    return `<button type="button" class="dkn-fila dkx-lc" data-rep="${esc(r.id)}">
      <span><b>${esc(rango(x.desde, x.hasta))}</b>${r.notes && !/^Filled from /.test(r.notes) ? '<small>has notes</small>' : ''}</span>
      <span class="n ${tono(wp, x.wt)}">${p1(wp)}</span><span class="n ${tono(lp, x.lt)}">${p1(lp)}</span>
      <span class="n">${d0(x.sw + x.sl)}</span><span class="n">${d0(x.w + x.l)}</span><span class="n">${ok()}</span></button>`;
  }

  // ── Months: sus semanas sumadas, y los periodos guardados a mano ──
  function htmlMeses(d) {
    const M = MC();
    const porMes = new Map();
    d.semanales.forEach(r => {
      const k = dia(r.period_to).slice(0, 7);
      const a = porMes.get(k) || { w: 0, l: 0, sw: 0, sl: 0, n: 0 };
      a.w += num(r.total_wine); a.l += num(r.total_liquor); a.sw += num(r.wine_sales); a.sl += num(r.liquor_sales); a.n++;
      porMes.set(k, a);
    });
    const m = M.metasUltimas();
    const claves = [...porMes.keys()].sort().reverse();
    const anio = A() ? A().semanas().hoy.slice(0, 4) : '';
    const largos = d.reportes.filter(r => !A().esSemanal(r)).sort((a, b) => dia(a.period_from) < dia(b.period_from) ? 1 : -1);
    if (!claves.length && !largos.length) return `<div class="dkn-nada"><i class="ti ti-calendar-month" aria-hidden="true"></i><b>No months yet</b><small>Each month adds up the weeks you approve.</small></div>`;
    const fila = (t, sub, x, extra) => `<${extra ? 'button type="button"' : 'div'} class="dkn-fila dkx-lc${extra ? '' : ' dkx-fija'}"${extra || ''}>
      <span><b>${esc(t)}</b><small>${esc(sub)}</small></span>
      <span class="n ${tono(pct(x.w, x.sw), m.wine)}">${p1(pct(x.w, x.sw))}</span><span class="n ${tono(pct(x.l, x.sl), m.liquor)}">${p1(pct(x.l, x.sl))}</span>
      <span class="n">${d0(x.sw + x.sl)}</span><span class="n">${d0(x.w + x.l)}</span><span class="n">${extra ? '<i class="ti ti-chevron-right" aria-hidden="true"></i>' : ''}</span></${extra ? 'button' : 'div'}>`;
    return `<div class="dkn-cols dkx-lc"><span>MONTH</span><span>WINE COST</span><span>LIQUOR COST</span><span>SOLD</span><span>SPENT</span><span></span></div>` +
      claves.map(k => { const a = porMes.get(k); return fila(MESL[Number(k.slice(5, 7)) - 1] + (k.slice(0, 4) !== anio ? ' ' + k.slice(0, 4) : ''), a.n + ' approved week' + (a.n === 1 ? '' : 's') + ' added up', a); }).join('') +
      (largos.length ? `<div class="dkn-sk">Longer periods saved by hand</div>` + largos.map(r => { const x = M.deReporte(r); return fila(rango(x.desde, x.hasta), 'Saved in the classic report', x, ` data-rep="${esc(r.id)}"`); }).join('') : '');
  }

  // ── Una semana guardada ──
  function filaCat(nombre, sold, bought, t, ly, entrada) {
    const p = pct(bought, sold);
    const vs = ly > 0 ? (sold >= ly ? '+' : '−') + Math.abs(Math.round((sold - ly) / ly * 1000) / 10).toFixed(1) + '%' : '–';
    return `<div class="dkx-tr"><span class="nm"><b>${nombre}</b></span><span>${entrada ? entrada.venta : d2(sold)}</span><span>${d2(bought)}</span>
      <span class="c ${tono(p, t)}">${p1(p)}</span><span>${entrada ? entrada.meta : t != null ? t + '%' : '–'}</span>
      <span>${entrada ? entrada.ly : ly > 0 ? d2(ly) : '–'}</span><span class="${vs[0] === '−' ? 'am' : vs !== '–' ? 'ok' : ''}">${vs}</span></div>`;
  }
  const cabCat = () => `<div class="dkx-tr dkx-th"><span>CATEGORY</span><span>SOLD</span><span>BOUGHT</span><span>COST</span><span>TARGET</span><span>LAST YEAR</span><span>VS LAST YEAR</span></div>`;
  function tablaCompras(vs, total) {
    if (!vs.length) return '<p class="dkn-nd">No wine or liquor purchases.</p>';
    return `<div class="dkx-tb"><div class="dkx-tr dkx-tv dkx-th"><span>VENDOR</span><span>WINE</span><span>LIQUOR</span><span>TOTAL</span><span>SHARE</span></div>` +
      vs.map(v => {
        const t = num(v.wine) + num(v.liquor), sh = total > 0 ? t / total * 100 : 0;
        return `<div class="dkx-tr dkx-tv${v.aviso ? ' am' : ''}"><span class="nm"><b>${esc(v.name)}</b>${v.sub ? `<small>${esc(v.sub)}</small>` : ''}</span><span>${num(v.wine) ? d2(num(v.wine)) : '–'}</span><span>${num(v.liquor) ? d2(num(v.liquor)) : '–'}</span>
          <span class="c">${d2(t)}</span><span class="dkx-sh"><i style="width:${Math.max(0, Math.min(100, sh)).toFixed(1)}%"></i><em>${sh.toFixed(0)}%</em></span></div>`;
      }).join('') +
      `<div class="dkx-tr dkx-tv dkx-tot"><span class="nm"><b>Total</b></span><span>${d2(vs.reduce((a, v) => a + num(v.wine), 0))}</span><span>${d2(vs.reduce((a, v) => a + num(v.liquor), 0))}</span><span class="c">${d2(total)}</span><span></span></div></div>`;
  }
  function htmlSemana(d) {
    const r = d.reportes.find(x => String(x.id) === String(_sel));
    if (!r) return '<div class="dkn-nada"><b>This week is no longer saved</b></div>';
    const x = MC().deReporte(r);
    const cuando = r.created_at ? new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(r.created_at)).replace(',', '') : '';
    const ly = { w: num(r.wine_sales_ly), l: num(r.liquor_sales_ly) };
    const vs = (Array.isArray(r.vendors) ? r.vendors : []).filter(v => num(v.wine) || num(v.liquor))
      .map(v => ({ name: v.name || '', wine: v.wine, liquor: v.liquor,
        sub: v.source === 'marginedge' ? (v.lines ? v.lines + ' line' + (v.lines === 1 ? '' : 's') + (v.noOrder ? ' · ' + v.noOrder + ' with no order' : ' · matched') : '') : '' }))
      .sort((a, b) => (num(b.wine) + num(b.liquor)) - (num(a.wine) + num(a.liquor)));
    const notas = r.notes ? String(r.notes) : '';
    return `<div class="dkn-top dkx-top">
        <div class="dkn-car"><div class="dkn-k">${ok()} Approved${cuando ? ' · saved ' + esc(cuando) : ''}</div>${duo(x)}${mini(x, ly.w || ly.l ? ly : null)}</div>
        <div class="dkn-car"><div class="dkn-k">Wine &amp; liquor</div><div class="dkx-tb dkx-cat">${cabCat()}${filaCat('Wine', x.sw, x.w, x.wt, ly.w)}${filaCat('Liquor', x.sl, x.l, x.lt, ly.l)}</div>
          ${notas ? `<p class="dkn-p dkx-notas">${esc(notas).replace(/\n/g, '<br>')}</p>` : ''}</div>
      </div>
      <div class="dkn-sk">Purchases · ${d0(x.w + x.l)}</div>${tablaCompras(vs, x.w + x.l)}`;
  }

  // ── La revisión: la semana que se llenó sola ──
  const campo = (k, val, ph, unidad) => `<label class="dkx-in"><span>${unidad === '%' ? '' : '$'}</span><input type="number" step="${unidad === '%' ? '0.1' : '0.01'}" min="0" data-campo="${k}" value="${val == null ? '' : esc(val)}" placeholder="${esc(ph || '')}"><span>${unidad === '%' ? '%' : ''}</span></label>`;
  function htmlRevision(d) {
    const M = MC(), p = d.pend;
    const v = M.revision(), r = p.r, x = M.numerosPend(p);
    const ly = v.wineSalesLY != null || v.liquorSalesLY != null ? { w: num(v.wineSalesLY), l: num(v.liquorSalesLY) } : null;
    const venta = (k, toast) => campo(k, v[k] != null ? v[k] : toast.toFixed(2), toast.toFixed(2), '$') +
      `<small class="dkx-src">${v[k] != null ? 'typed by you · Toast says ' + d2(toast) : 'from Toast'}</small>`;
    const vs = r.vendors.map(f => {
      const como = f.facturadoComo.filter(c => c.toUpperCase() !== f.name.toUpperCase());
      const partes = [];
      if (como.length) partes.push('Billed as ' + como.slice(0, 2).join(', ') + (como.length > 2 ? ' +' + (como.length - 2) : ''));
      partes.push(f.lineas + (f.lineas === 1 ? ' line' : ' lines'));
      const sinOrden = !f.transfer && f.sinOrden > 0 && f.casadas === 0;
      partes.push(f.transfer ? 'received adds, sent subtracts' : sinOrden ? 'no order to match' : f.sinOrden ? f.sinOrden + ' with no order' : 'matched');
      return { name: f.transfer ? 'Transfers' : f.name, wine: f.wine, liquor: f.liquor, sub: partes.join(' · '), aviso: sinOrden };
    }).sort((a, b) => (b.wine + b.liquor) - (a.wine + a.liquor));
    const avisos = [];
    if (r.sinVentas.length) avisos.push('No Toast sales for ' + r.sinVentas.map(dd => M.fd(dd)).join(', ') + '. Type the week’s sales above.');
    if (r.netos.length) avisos.push('Sales for ' + r.netos.length + (r.netos.length === 1 ? ' day is' : ' days are') + ' after discounts: ' +
      (r.netos.length === 1 ? 'that day was' : 'those days were') + ' loaded from Toast before the app kept the before-discount amount.');
    if (r.fuera.length) avisos.push('Left out: ' + r.fuera.slice(0, 3).map(f => f.vendor + ' · ' + f.producto + ' ' + d2(f.importe)).join('; ') +
      (r.fuera.length > 3 ? ' and ' + (r.fuera.length - 3) + ' more' : '') + '. Not from a wine or liquor vendor.');
    const entrada = (k, toast, meta, lyk) => ({ venta: venta(k, toast), meta: campo(meta, v[meta], 'Target', '%'), ly: campo(lyk, v[lyk], 'Type it', '$') });
    return `<div class="dkn-top dkx-top">
        <div class="dkn-car dkx-am"><div class="dkn-k">${esc(M.etiquetaPend(p))} · from MarginEdge and Toast</div>${duo(x)}${mini(x, ly)}</div>
        <div class="dkn-car"><div class="dkn-k">Wine &amp; liquor · yours to check</div><div class="dkx-tb dkx-cat dkx-edit">${cabCat()}
          ${filaCat('Wine', x.sw, x.w, x.wt, ly ? ly.w : 0, entrada('wineSales', r.wineSales, 'wineTarget', 'wineSalesLY'))}
          ${filaCat('Liquor', x.sl, x.l, x.lt, ly ? ly.l : 0, entrada('liquorSales', r.liquorSales, 'liquorTarget', 'liquorSalesLY'))}</div>
          <label class="dkx-notas-in"><span class="dkn-k">Notes (optional)</span><textarea data-campo="notas" rows="2" placeholder="Anything about this week: an event, a big delivery…">${esc(v.notas || '')}</textarea></label></div>
      </div>
      ${avisos.length ? `<div class="dkn-car am2 dkx-avisos">${avisos.map(a => `<p>${esc(a)}</p>`).join('')}</div>` : ''}
      <div class="dkn-sk">Purchases · from MarginEdge · ${d0(x.w + x.l)}</div>${tablaCompras(vs, x.w + x.l)}
      <div class="dkx-pie"><span class="dkx-pie-t"><b>${esc(rango(p.desde, p.hasta))} · ${d0(x.w + x.l)} spent</b><small>Nothing is saved until you approve. Saved weeks show on the phone too.</small></span>
        <button type="button" class="dki-cr azul dkx-go" data-aprobar${_guardando ? ' disabled' : ''}><i class="ti ti-check" aria-hidden="true"></i>${_guardando ? 'Saving…' : 'Approve &amp; save week'}</button></div>`;
  }

  // ── Pintar ──
  function pintar() {
    const c = caja();
    if (!c || !abierta() || !esDk()) return;
    _sec.classList.toggle('dk-pantalla', _vista !== 'clasico');
    _sec.classList.toggle('dkx-clasico', _vista === 'clasico');
    c.dataset.vista = _vista;
    if (_vista === 'clasico') { c.innerHTML = ''; c._html = ''; refrescar(); return; }
    const d = datos();
    let html;
    if (!puede()) html = '<div class="dkn-nada"><i class="ti ti-lock" aria-hidden="true"></i><b>Costs is not in your access</b></div>';
    else if (!d) html = '<div class="dkn-nada"><b>Reading your weeks…</b></div>';
    else if (d.error) html = `<div class="dkn-nada mal"><i class="ti ti-alert-triangle" aria-hidden="true"></i><b>Could not read Costs</b><small>${esc(d.error)}</small></div>`;
    else if (_vista === 'revision' && d.pend) html = htmlRevision(d);
    else if (_vista === 'semana') html = htmlSemana(d);
    else if (_vista === 'meses') html = htmlMeses(d);
    else { _vista = 'semanas'; c.dataset.vista = _vista; html = htmlSemanas(d); }
    if (c._html !== html) { c.innerHTML = html; c._html = html; }
    refrescar();
  }
  function refrescar() { const D = DH(); if (D && D.refrescar) D.refrescar('costReport'); }

  function ir(vista, sel) {
    _vista = vista; _sel = sel == null ? null : String(sel);
    pintar();
    if (window.scrollTo) window.scrollTo(0, 0);
  }
  // Las semanas guardadas y las que esperan, de la más vieja a la última:
  // para ‹ ›. → { rep } o { rev: desde }
  function vecina(paso) {
    const d = datos();
    if (!d || !MC()) return null;
    const t = MC().todasLasSemanas();
    const i = _vista === 'revision' && d.pend ? t.findIndex(x => x.pend && x.desde === d.pend.desde)
      : t.findIndex(x => x.rep && String(x.rep.id) === String(_sel));
    if (i < 0) return null;
    const v = t[i + paso];
    if (!v) return null;
    return v.pend ? { rev: v.desde } : { rep: v.rep };
  }
  function irRevision(desde) {
    if (desde && MC()) MC().elegir(desde);
    return ir('revision');
  }

  // Lo que él escribe en la revisión va a la semana de mobile-costs (la
  // misma del teléfono). Al soltar el campo, no con cada tecla: repintar
  // con cada tecla le quitaba el cursor.
  function alCambio(ev) {
    const t = ev.target.closest('[data-campo]');
    if (!t || !MC()) return;
    const k = t.dataset.campo;
    if (k === 'notas') { MC().revision().notas = t.value; return; }
    const s = String(t.value).trim();
    const n = s === '' ? null : Math.max(0, Number(s));
    if (s !== '' && !isFinite(n)) return;
    MC().fijar(k, n);
  }

  async function aprobar() {
    if (_guardando || !MC()) return;
    _guardando = true; pintar();
    try {
      const res = await MC().aprobarSemana('desktop');
      _guardando = false;
      if (res.ya) { avisar('This week was already saved'); ir('semana', res.ya.id); return; }
      avisar('Week approved and saved');
      if (res.guardado && res.guardado.id) ir('semana', res.guardado.id); else ir('semanas');
      if (window.BarStockFocusStats && window.BarStockFocusStats.reloadCosts) window.BarStockFocusStats.reloadCosts();
    } catch (e) {
      _guardando = false; pintar();
      avisar('Not saved: ' + ((e && e.message) || e));
    }
  }

  // Export de una semana guardada: el PDF y el correo de siempre, que
  // leen el formulario del Cost Report. Se carga la semana en él y se
  // llama a lo suyo; el formulario queda con esa semana, que es lo que
  // haría "Open" en sus Saved Reports.
  // _loadReport busca en la lista que el Cost Report pintó al abrir; una
  // semana aprobada después no está en ella, y entonces se le pide que la
  // vuelva a leer (_renderHistory) y se intenta otra vez.
  async function cargarEnClasico(id) {
    const R = CR();
    if (!R || !R._loadReport) { avisar('The classic report did not load. Reload the app.'); return false; }
    const r = (datos() && datos().reportes || []).find(x => String(x.id) === String(id));
    const f = () => document.getElementById('crPeriodFrom');
    const cargo = () => !!(r && f() && f().value === dia(r.period_from));
    R._loadReport(id);
    if (!cargo() && R._renderHistory) { await R._renderHistory(); R._loadReport(id); }
    if (!cargo()) { avisar('Could not open this week in the classic report. Try again in a moment.'); return false; }
    return true;
  }
  async function borrar(id) {
    const r = (datos() && datos().reportes || []).find(x => String(x.id) === String(id));
    if (!r) return;
    const t = rango(dia(r.period_from), dia(r.period_to));
    const D = window.BarStockDialog;
    const si = D ? await D.confirmar({ titulo: 'Delete ' + t + '?', texto: 'The saved report goes away for every phone and computer. If MarginEdge and Toast have that week, it fills itself again.', ok: 'Delete', peligro: true })
      : window.confirm('Delete ' + t + '?');
    if (!si) return;
    try {
      await C().deleteReport(id);
      if (A() && A().olvidar) A().olvidar();
      await MC().cargar(true);
      avisar('Deleted ' + t);
      ir('semanas');
    } catch (e) { avisar('Not deleted: ' + ((e && e.message) || e)); }
  }

  function alClic(ev) {
    if (ev.target.closest('[data-aprobar]')) return aprobar();
    const rp = ev.target.closest('[data-rep]');
    if (rp) return ir('semana', rp.dataset.rep);
    const rv = ev.target.closest('[data-rev]');
    if (rv) return irRevision(rv.dataset.rev);
  }

  // ── El header de sitios fijos ──
  const CAB = {
    busca: false,
    titulo() {
      const d = datos();
      if (_vista === 'clasico') return [{ t: 'Costs', miga: 'lista' }, 'Classic report'];
      if (_vista === 'revision' && d && d.pend) return [{ t: 'Costs', miga: 'lista' }, rango(d.pend.desde, d.pend.hasta)];
      if (_vista === 'semana' && d) {
        const r = d.reportes.find(x => String(x.id) === String(_sel));
        return [{ t: 'Costs', miga: 'lista' }, r ? rango(dia(r.period_from), dia(r.period_to)) : '…'];
      }
      return 'Costs';
    },
    alTitulo() { if (_vista !== 'semanas') ir('semanas'); else if (window.scrollTo) window.scrollTo(0, 0); },
    vistas() {
      if (_vista !== 'semanas' && _vista !== 'meses') return '';
      const d = datos();
      const b = (k, t, c) => `<button type="button" data-dkc="vista" data-vista="${k}" class="${_vista === k ? 'on' : ''}"><span class="l">${t}</span><span class="c">${t}</span>${c ? `<em class="a">${c}</em>` : ''}</button>`;
      return `<div class="dkc-seg" role="group" aria-label="View">${b('semanas', 'Weeks', d && d.pendientes ? d.pendientes.length : 0)}${b('meses', 'Months', 0)}</div>`;
    },
    afinar() {
      const D = DH();
      if (_vista !== 'semana' && _vista !== 'revision') return [D.vacio(), D.vacio(), D.vacio()];
      return [D.vacio(), D.boton({ acc: 'antes', icon: 'ti-chevron-left', label: 'Week before', apagado: !vecina(-1) }),
        D.boton({ acc: 'despues', icon: 'ti-chevron-right', label: 'Week after', apagado: !vecina(1) })];
    },
    acciones() {
      const D = DH();
      if (_vista === 'semana') return [D.boton({ acc: 'exportar', icon: 'ti-download', label: 'Export', tono: 'azul' }), D.vacio()];
      return [D.vacio(), D.vacio()];
    },
    extras() {
      const out = [{ h: 'Costs' }];
      if (_vista === 'clasico') return out.concat([{ icon: 'ti-arrow-left', label: 'Back to Costs', fn: () => ir('semanas') }]);
      if (_vista === 'semana' && _sel) {
        const id = _sel;
        out.push({ icon: 'ti-pencil', label: 'Edit in the classic report', fn: async () => { if (await cargarEnClasico(id)) ir('clasico'); } });
        out.push({ icon: 'ti-trash', label: 'Delete this week', peligro: true, fn: () => borrar(id) });
      }
      out.push({ icon: 'ti-file-spreadsheet', label: 'Classic report', fn: () => ir('clasico') });
      out.push({ icon: 'ti-refresh', label: 'Read again', fn: () => { if (A() && A().olvidar) A().olvidar(); MC().cargar(true); } });
      return out;
    },
    alClic(ev, t) {
      const k = t.dataset.dkc;
      if (k === 'miga') return ir('semanas');
      if (k === 'vista') return ir(t.dataset.vista === 'meses' ? 'meses' : 'semanas');
      if (k === 'antes' || k === 'despues') {
        const v = vecina(k === 'antes' ? -1 : 1);
        if (!v) return;
        return v.rev ? irRevision(v.rev) : ir('semana', v.rep.id);
      }
      if (k === 'exportar' && _sel) {
        const D = DH();
        if (D.abiertoMenu && D.abiertoMenu()) { D.cerrarMenu(); return; }
        const id = _sel;
        D.menu(t, [{ h: 'Export this week' },
          { icon: 'ti-file-type-pdf', label: 'PDF', fn: async () => { if (await cargarEnClasico(id)) Promise.resolve(CR().generatePdf()).catch(e => avisar('Could not make the PDF: ' + ((e && e.message) || e))); } },
          { icon: 'ti-mail', label: 'Email', fn: async () => { if (await cargarEnClasico(id) && window.openEmailCostReportModal) window.openEmailCostReportModal(); } }]);
      }
    }
  };

  // Al abrir: lo de mobile-costs (si ya es viejo, se relee). La revisión
  // abierta se queda abierta si se vuelve a la sección.
  function alAbrirCerrar() {
    if (!abierta()) {
      // Con toggle(…, false) y no con remove: remove reescribe la clase
      // AUNQUE no tenga nada que quitar, y eso es otro cambio de clase
      // para este mismo vigilante, que vuelve a entrar aquí, sin fin. Con
      // la sección cerrada, abrir cualquier otra (Sales, Inventory…)
      // dejaba la app congelada (Axel, 2026-12-12). toggle con false no
      // toca nada si la clase no está.
      _sec.classList.toggle('dk-pantalla', false);
      _sec.classList.toggle('dkx-clasico', false);
      return;
    }
    pintar();
    if (puede()) MC().cargar().then(pintar);
  }

  function montar() {
    if (_sec) return;
    const s = document.getElementById('costReportSection');
    if (!s) return;
    _sec = s;
    const c = document.createElement('div');
    c.id = 'dkCost';
    s.insertBefore(c, s.firstChild);
    c.addEventListener('click', alClic);
    c.addEventListener('change', alCambio);
    // Las notas se guardan al escribir (no repintan).
    c.addEventListener('input', (ev) => { if (ev.target.dataset && ev.target.dataset.campo === 'notas') alCambio(ev); });
    new MutationObserver(alAbrirCerrar).observe(s, { attributes: true, attributeFilter: ['class'] });
    if (MC() && MC().alCambiar) _quitarOyente = MC().alCambiar(() => { if (abierta() && _vista !== 'clasico') pintar(); });
    const D = DH();
    if (D && D.registrar) D.registrar('costReport', CAB);
  }
  // Se monta siempre (como Transfers): .dk lo pone desk-shell.js después.
  // Lo nuevo sólo se ve con body.dk en pantalla ancha (desk-costs.css); sin
  // .dk, la sección es la de siempre.
  if (document.getElementById('costReportSection')) montar();
  else document.addEventListener('DOMContentLoaded', montar);

  // "Report last week" de la tarjeta Costs del Home: la semana en
  // revisión. Si esa semana no se llenó sola (una locación sin MarginEdge
  // ni Toast), lo de siempre: el Cost Report con la semana elegida.
  async function abrirRevision(desde, hasta) {
    if (typeof window.bsOpenSection === 'function') window.bsOpenSection('costReport');
    if (!_sec) return false;
    let d = datos();
    if (!d || (desde && !(d.pendientes || []).some(p => p.desde === desde))) d = puede() ? await MC().cargar() : null;
    if (d && desde && MC().elegir(desde)) { ir('revision'); return true; }
    if (d && d.pend && !desde) { ir('revision'); return true; }
    ir('clasico');
    setTimeout(() => {
      const S = window.BarStockCostSteps;
      if (desde && S && S.pickPeriod) S.pickPeriod(desde, hasta);
      if (desde && S && S.go) S.go(2);
    }, 120);
    return true;
  }

  window.BarStockDeskCosts = {
    montar, abierta, abrirRevision, ir,
    _estado: () => ({ vista: _vista, sel: _sel, guardando: _guardando }),
    _quitar: () => { if (_quitarOyente) _quitarOyente(); }
  };
})();
