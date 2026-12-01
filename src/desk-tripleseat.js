(() => {
  if (window.BarStockDeskTripleSeat) return;

  // ── TripleSeat en el escritorio (Axel, 2026-11-29, lámina "TripleSeat ·
  //    on the desktop", S1: "como Sent") ──
  //
  // La sección de la barra lateral, tras Transfers, con el número de
  // eventos de los próximos 7 días. Con el estándar de las secciones
  // (dk-pantalla):
  //   · arriba el logo, las cifras de la semana (eventos, invitados, ≈
  //     botellas) y los siete días en barras; tocar uno filtra, tocarlo
  //     otra vez vuelve a la semana;
  //   · Events: a la izquierda los eventos por día; a la derecha el
  //     elegido, con lo que incluye su paquete, sus botellas, vino contra
  //     licor y TODO lo que se lleva (en el escritorio hay sitio);
  //   · Bottles: la semana por producto, lo que se llevan los eventos y lo
  //     de más, vino y licor aparte;
  //   · abajo, LA barra de cristal de los pies (desk-header.css) con lo de
  //     más de la semana y "Go to Orders".
  //
  // Nada es nuevo por dentro: lo de cada evento (delEvento, con SUS
  // invitados), lo de más (extra, por encima de una semana típica), lo
  // que incluye cada paquete y licor o vino son de eventos-pedido.js, la
  // cuenta de la pantalla del teléfono, la tarjeta del Home y el correo.
  // Ni nombres ni notas del cliente: día, paquete, invitados, el tipo
  // (que el servidor saca del nombre sin mandarlo) y la kitchen sheet (sus
  // líneas, con el nombre que escribe el coordinador; Axel lo aceptó,
  // 2026-12-01, M2 con T2 y K3). Nada escribe. La sección existe ANTES de que arranque desk-shell (este
  // archivo se carga antes que él), como Transfers.

  const EP = () => window.BarStockEventosPedido;
  const DH = () => window.BarStockDeskHeader;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n1 = (v) => { const x = Math.round((Number(v) || 0) * 10) / 10; return Number.isInteger(x) ? String(x) : x.toFixed(1); };
  const hoyNY = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const masDias = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);
  const f12 = (d) => new Date(d + 'T12:00:00Z');
  const DS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const DL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const corto = (d) => DS[f12(d).getUTCDay()] + ' ' + f12(d).getUTCDate();
  const largo = (d) => DL[f12(d).getUTCDay()] + ' ' + MS[f12(d).getUTCMonth()] + ' ' + f12(d).getUTCDate();
  const LOGO = '<img class="dktr-logo" src="assets/brands/tripleseat.png" width="800" height="200" alt="TripleSeat">';

  let _sec = null, _res = null, _error = '', _cargando = false, _gen = 0;
  let _dia = null, _vista = 'ev', _sel = null;
  // La pestaña del elegido (Axel, 2026-12-01, lámina "where the kitchen
  // sheet goes", M2): 'lleva' (lo que se lleva en botellas) u 'hoja' (la
  // kitchen sheet). Se queda al elegir otro evento: quien está mirando
  // hojas pasa de una a otra.
  let _pest = 'lleva';
  const dinero = (v) => '$' + (Number(v) || 0).toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(Number(v) || 0) ? 0 : 2, maximumFractionDigits: 2 });
  // El tipo de evento, la píldora rosa junto al paquete. Lo decide el
  // servidor por las palabras del nombre, que no llega aquí.
  const tipoHtml = (e) => (e && e.tipo ? `<i class="m-trip-ty">${esc(e.tipo)}</i>` : '');

  function abierta() { return !!(_sec && _sec.classList.contains('bs-active-section')); }
  function ventana() { const d = hoyNY(); return { desde: d, hasta: masDias(d, 7) }; }
  function eventos() {
    const w = ventana();
    return ((_res && _res.eventos) || []).filter(e => e.dia >= w.desde && e.dia < w.hasta);
  }
  const invDe = (es) => es.reduce((t, e) => t + (Number(e.invitados) || 0), 0);
  const claveDe = (e, i) => String(e.id != null ? e.id : i);

  async function cargar() {
    const g = ++_gen;
    _cargando = !_res; _error = '';
    pintar();
    try {
      const r = await EP().proximos({ dias: 8 });
      if (g !== _gen) return;
      if (r.estado === 'listo') { _res = r; _error = ''; }
      else _error = r.estado === 'sinLocacion' ? 'This location is not linked to TripleSeat.' : (r.error || 'TripleSeat did not answer.');
    } catch (e) { if (g !== _gen) return; _error = (e && e.message) || String(e); }
    _cargando = false;
    pintar();
    const S = window.BarStockDeskShell;
    if (S && S.marcarLado) S.marcarLado();
  }

  // ── Arriba: el logo, las cifras y la semana ──
  function htmlCab(es) {
    const E = EP(), w = ventana();
    const dias = Array.from({ length: 7 }, (_, k) => masDias(w.desde, k));
    const por = dias.map(d => invDe(es.filter(e => e.dia === d)));
    const max = Math.max(1, ...por);
    const bot = es.reduce((t, e) => { const d = E.delEvento(_res.locacion, e); return t + (d ? d.total : 0); }, 0);
    return `<div class="dktr-cab">
      <div class="dktr-res">${LOGO}
        <div class="dktr-cifras"><div><b>${es.length}</b> event${es.length === 1 ? '' : 's'}</div><div><b>${invDe(es)}</b> guests</div><div><b>≈${Math.round(bot)}</b> bottles</div></div>
        <small>Next 7 days · only DEFINITE events</small></div>
      <div class="dktr-sem">${dias.map((d, k) => `
        <button type="button" class="dktr-d${_dia === d ? ' on' : ''}${por[k] ? '' : ' vacio'}" data-dia="${d}" aria-pressed="${_dia === d}">
          <em>${por[k] || ''}</em><i style="height:${por[k] ? Math.max(8, Math.round(por[k] / max * 100)) : 4}%"></i><small>${DS[f12(d).getUTCDay()]}</small>
        </button>`).join('')}</div>
    </div>`;
  }

  // ── Events: la columna y el elegido ──
  function htmlLista(lista) {
    const E = EP();
    if (!lista.length) return '<p class="dktr-nada">No events with a bar that day.</p>';
    const dias = [...new Set(lista.map(e => e.dia))];
    return dias.map(d => `<div class="dktr-k">${esc(largo(d))}</div>` + lista.filter(e => e.dia === d).map(e => {
      const i = eventos().indexOf(e), k = claveDe(e, i);
      const x = e.paquete ? E.delEvento(_res.locacion, e) : null;
      const que = !e.paquete ? 'not recognized' : /open bar$/i.test(e.paquete.nombre) ? 'open bar' : 'bar';
      return `<button type="button" class="dktr-ev${_sel === k ? ' sel' : ''}" data-ev="${esc(k)}">
        <b class="d">${esc(corto(e.dia))}</b>
        <span class="p"><i class="m-hc-pk m-hc-pk-${esc(e.paquete ? e.paquete.clave : 'no')}">${esc(e.paquete ? E.corto(e.paquete.nombre) : 'Bar ?')}</i> ${e.tipo ? tipoHtml(e) : esc(que)}</span>
        <b class="g">${Number(e.invitados) || 0}</b>
        <span class="bt">${x ? '≈' + Math.round(x.total) + ' btl' : '—'}</span></button>`;
    }).join('')).join('');
  }
  function htmlDetalle(e) {
    const E = EP(), loc = _res.locacion;
    if (!e) return '<p class="dktr-nada">Choose an event on the left.</p>';
    const inv = Number(e.invitados) || 0;
    const pk = `<i class="m-hc-pk m-hc-pk-${esc(e.paquete ? e.paquete.clave : 'no')}">${esc(e.paquete ? e.paquete.nombre : 'Bar not recognized')}</i>`;
    const cab = `<div class="dktr-pks">${pk}${tipoHtml(e)}</div><h3>${esc(largo(e.dia))} · ${inv} guests</h3>`;
    // Arriba lo que no cambia con la pestaña (lo que incluye, las cifras);
    // abajo, lo de la pestaña: las botellas o la kitchen sheet.
    let arriba = '', lleva = '';
    if (!e.paquete) lleva = `<p class="dktr-p">TripleSeat's beverage line matches no package on the sheet, so there is no estimate.</p>`;
    else {
      const x = E.delEvento(loc, e);
      const inc = E.incluye(loc, e.paquete.clave);
      arriba = inc ? `<p class="dktr-p">${esc(inc)}</p>` : '';
      if (!x) lleva = `<p class="dktr-p">What this package drinks is not measured for this location yet.</p>`;
      else {
        const tot = x.vino + x.licor || 1;
        arriba += `<div class="dktr-tres"><div><b>≈${Math.round(x.total)}</b> bottles</div><div><b>${Math.round(x.vino)}</b> wine</div><div><b>${Math.round(x.licor)}</b> liquor</div></div>
          <div class="dktr-vl"><i class="v" style="width:${Math.round(x.vino / tot * 100)}%"></i><i class="l" style="width:${Math.round(x.licor / tot * 100)}%"></i></div>`;
        lleva = `<div class="dktr-k">What it usually takes</div>
          <div class="dktr-prods">${x.productos.map(p => `<div class="dktr-pr"><span>${esc(p.producto)}</span> <i>${p.licor ? 'Liquor' : 'Wine'}</i> <b>${esc(n1(p.b))}</b></div>`).join('')}</div>
          <p class="dktr-nota">What each guest of a ${esc(e.paquete.nombre)} usually adds, measured on six months of events, times ${inv} guests. The extra to order is for the whole week, at the bottom.</p>`;
      }
    }
    const pest = [['lleva', 'What it takes'], ['hoja', 'Kitchen sheet']].map(([k, l]) =>
      `<button type="button" role="tab" data-hoja="${k}" class="${_pest === k ? 'on' : ''}" aria-selected="${_pest === k}">${l}</button>`).join('');
    return `${cab}${arriba}<div class="dktr-tabs" role="tablist">${pest}</div>${_pest === 'hoja' ? htmlHoja(e) : lleva}`;
  }
  // La kitchen sheet: las líneas del contrato por categoría, como las da el
  // servidor (lib/tripleseat.js, hojaDe), y el evento en TripleSeat, donde
  // está el PDF (la API no lo da).
  function htmlHoja(e) {
    const url = EP().enlace ? EP().enlace(e.id) : null;
    const ir = url ? `<a class="dktr-ts" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open in TripleSeat ↗</a>` : '';
    if (!e.hoja) return `<p class="dktr-p">TripleSeat sent no kitchen sheet lines for this event.</p>${ir}`;
    const gs = e.hoja.grupos;
    return gs.map(g => `<div class="dktr-k">${esc(g.cat)}</div>
      <div class="dktr-prods">${g.lineas.map(l => `<div class="dktr-pr dktr-hl"><b>${l.n == null ? '—' : esc(n1(l.n))}</b> <span>${l.nombre ? esc(l.nombre) : '—'}</span> <i>${l.precio ? esc(dinero(l.precio)) : '—'}</i></div>`).join('')}</div>`).join('') +
      `<div class="dktr-tot">${gs.map(g => `<div>${esc(g.cat)} <b>${esc(dinero(g.total))}</b></div>`).join('')}</div>${ir}`;
  }

  // ── Bottles: la semana por producto ──
  function htmlBotellas(x) {
    if (x.estado !== 'listo') return '<p class="dktr-nada">What each package drinks is not measured for this location yet.</p>';
    const E = EP();
    const todos = x.todos.filter(p => p.eventos >= 0.1).sort((a, b) => b.eventos - a.eventos);
    if (!todos.length) return '<p class="dktr-nada">No measured events this week.</p>';
    const fila = (p) => { const n = Math.round(p.extra); return `<div class="dktr-bt"><span>${esc(p.producto)}</span> <b>${esc(n1(p.eventos))}</b> <em class="${n >= 1 ? 'si' : ''}">${n >= 1 ? '+' + n : '—'}</em></div>`; };
    const col = (k, ps) => `<div class="dktr-bcol"><div class="dktr-gh"><span class="dktr-gk">${k}</span><small>events</small><small>extra</small></div>${ps.length ? ps.map(fila).join('') : '<p class="dktr-nada">—</p>'}</div>`;
    return `<div class="dktr-k">The whole week · what the events take, and what is extra</div>
      <div class="dktr-bots">${col('Wine', todos.filter(p => !E.esLicor(p.producto)))}${col('Liquor', todos.filter(p => E.esLicor(p.producto)))}</div>`;
  }

  // ── Abajo: lo de más ──
  function htmlPie(x) {
    if (x.estado !== 'listo') return '';
    const ps = x.productos.map(p => ({ p: p.producto, n: Math.round(p.extra) })).filter(p => p.n >= 1);
    if (!ps.length) return `<div class="dktr-pie"><span class="dktr-pie-t"><b>Nothing extra to order</b><small>A usual week of events: the usual order already covers it.</small></span></div>`;
    const bot = ps.reduce((t, p) => t + p.n, 0);
    return `<div class="dktr-pie"><span class="dktr-pie-t"><b>On top of the usual · ${ps.length} product${ps.length === 1 ? '' : 's'} · ${bot} bottle${bot === 1 ? '' : 's'}</b>
      <small>${esc(ps.slice(0, 5).map(p => p.p + ' ' + p.n).join(' · '))}${ps.length > 5 ? ' …' : ''}</small></span>
      <button type="button" class="dki-cr azul dktr-go" data-orders="1">Go to Orders</button></div>`;
  }

  function pintar() {
    const D = DH();
    if (D && D.refrescar && abierta()) D.refrescar('tripleseat');
    if (!_sec || !abierta()) return;
    const el = _sec.querySelector('#dkTrip');
    const solo = (html) => { el.innerHTML = `<div class="dktr-cab"><div class="dktr-res">${LOGO}</div></div>${html}`; };
    if (_error) return solo(`<p class="dktr-nada mal"><b>Could not read TripleSeat</b>${esc(_error)}</p>`);
    if (_cargando || !_res) return solo('<p class="dktr-nada">Loading…</p>');
    const es = eventos();
    if (!es.length) return solo('<p class="dktr-nada"><b>No events with a bar in the next 7 days</b>Only DEFINITE events count.</p>');
    const w = ventana();
    const x = EP().extra({ locacion: _res.locacion, desde: w.desde, hasta: w.hasta, eventos: es });
    const lista = _dia ? es.filter(e => e.dia === _dia) : es;
    if (!_sel || !lista.some((e) => claveDe(e, es.indexOf(e)) === _sel)) _sel = lista.length ? claveDe(lista[0], es.indexOf(lista[0])) : null;
    const elegido = lista.find((e) => claveDe(e, es.indexOf(e)) === _sel) || null;
    el.innerHTML = htmlCab(es) + (_vista === 'bot'
      ? `<div class="dktr-una">${htmlBotellas(x)}</div>`
      : `<div class="dktr-cols"><aside class="dktr-col" id="dktrLista" aria-label="Events">${htmlLista(lista)}</aside>
          <div class="dktr-det" id="dktrDet">${htmlDetalle(elegido)}</div></div>`) + htmlPie(x);
  }

  function alClic(ev) {
    const d = ev.target.closest('[data-dia]');
    if (d) { _dia = _dia === d.dataset.dia ? null : d.dataset.dia; _vista = 'ev'; return pintar(); }
    const h = ev.target.closest('[data-hoja]');
    if (h) { if (h.dataset.hoja !== _pest) { _pest = h.dataset.hoja; pintar(); } return; }
    const e = ev.target.closest('[data-ev]');
    if (e) { _sel = e.dataset.ev; return pintar(); }
    if (ev.target.closest('[data-orders]')) { const M = window.BarStockMobile; if (M && M.ir) M.ir('orders'); }
  }

  // ── El header de sitios fijos: el título y las vistas ──
  const CAB = {
    titulo: 'TripleSeat',
    alTitulo() { _dia = null; _vista = 'ev'; pintar(); if (window.scrollTo) window.scrollTo(0, 0); },
    vistas() {
      const b = (k, l) => `<button type="button" data-dkc="vista" data-vista="${k}" class="${_vista === k ? 'on' : ''}"><span class="l">${l}</span><span class="c">${l}</span></button>`;
      return `<div class="dkc-seg" role="group" aria-label="View">${b('ev', 'Events')}${b('bot', 'Bottles')}</div>`;
    },
    afinar() { const D = DH(); return [D.vacio(), D.vacio(), D.vacio()]; },
    acciones() { const D = DH(); return [D.vacio(), D.vacio()]; },
    extras() { return []; },
    alClic(ev, t) { if (t && t.dataset.dkc === 'vista') { _vista = t.dataset.vista; pintar(); } }
  };

  // El número de la barra lateral: los eventos de los próximos 7 días (lo
  // ya leído; al abrir la app se pide una vez).
  function cuenta() { return _res ? eventos().length : 0; }

  function alAbrirCerrar() { if (abierta()) cargar(); }

  function montar() {
    if (_sec) return;
    const wrap = document.querySelector('.wrap');
    if (!wrap) return;
    _sec = document.createElement('section');
    // dk-pantalla: la forma de las secciones (desk-shell.css, el estándar).
    _sec.className = 'card section-card dk-pantalla dk-trip-sec';
    _sec.id = 'tripleseatSection';
    _sec.innerHTML = '<div id="dkTrip"></div>';
    wrap.appendChild(_sec);
    _sec.querySelector('#dkTrip').addEventListener('click', alClic);
    new MutationObserver(alAbrirCerrar).observe(_sec, { attributes: true, attributeFilter: ['class'] });
    const D = DH();
    if (D && D.registrar) D.registrar('tripleseat', CAB);
    // Una vez al arrancar, para el número de la barra lateral (eventos-
    // pedido lo guarda 15 min: abrir la sección no vuelve a pedirlo).
    if (document.body.classList.contains('dk') && EP() && EP().proximos) setTimeout(() => { if (!_res && !abierta()) cargar(); }, 3000);
  }

  if (document.querySelector('.wrap')) montar();
  else document.addEventListener('DOMContentLoaded', montar);

  window.BarStockDeskTripleSeat = { montar, abierta, cuenta, _estado: () => ({ dia: _dia, vista: _vista, sel: _sel }) };
})();
