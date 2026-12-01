(() => {
  if (window.BarStockMobileTripleSeat) return;

  // ── TripleSeat en el teléfono: la semana de eventos en una pantalla ──
  //
  // Axel, 2026-11-29, lámina "Events · the week on one screen": la tarjeta
  // del Home sólo llevaba a "qué pedir de más" y faltaba ver los eventos
  // como tal: "qué tipo de bar, cuántos invitados", y estaría bien "cuánto
  // agregará a las órdenes ese evento y de qué alcoholes". Eligió una
  // mezcla de B y C, con el nombre TripleSeat y su logo:
  //   · arriba la semana en barras, los invitados de cada día; tocar un
  //     día filtra los eventos, tocarlo otra vez vuelve a la semana (B);
  //   · debajo, pestañas Events | Bottles (C): un renglón por evento que
  //     se abre (lo que incluye su paquete, vino contra licor y lo que más
  //     se lleva), y la semana por producto (lo de los eventos y lo de
  //     más);
  //   · al final, lo de más de la semana entera y "Go to Orders".
  //
  // Lo de cada evento es lo que SE LLEVA, con SUS invitados
  // (eventos-pedido.delEvento); lo de más es de la semana: lo que piden
  // los eventos por encima de una semana típica, que la orden normal ya
  // lleva (eventos-pedido.extra, la cuenta de la tarjeta, de Orders y del
  // correo). Por eso la suma de los eventos es mayor que lo de más.
  //
  // Una pantalla fija como Counts y Running out (.m-trip, en la regla de
  // :has que esconde lo de debajo). Las pestañas, en la MISMA regla de
  // cristal de #mhTabs (#mtTabs). Ni nombres ni notas del cliente: sólo
  // lo que da eventos-pedido (día, paquete, invitados, el tipo y la
  // kitchen sheet; 2026-12-01, M2). Nada escribe.

  const EP = () => window.BarStockEventosPedido;
  const M = () => window.BarStockMobile;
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
  const LOGO = '<img class="m-trip-logo" src="assets/brands/tripleseat.png" width="800" height="200" alt="TripleSeat">';

  let _el = null, _res = null, _error = '', _cargando = false, _gen = 0, _quitarIrse = null;
  let _dia = null, _tab = 'ev', _abiertos = new Set();
  // La pestaña de un evento abierto (Axel, 2026-12-01, lámina "where the
  // kitchen sheet goes", M2): 'lleva' (lo que se lleva) u 'hoja' (la
  // kitchen sheet). Una para todos: quien mira hojas pasa de una a otra.
  let _pest = 'lleva';
  const dinero = (v) => '$' + (Number(v) || 0).toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(Number(v) || 0) ? 0 : 2, maximumFractionDigits: 2 });

  // La kitchen sheet: las líneas del contrato por categoría, como las da el
  // servidor (lib/tripleseat.js, hojaDe), y el evento en TripleSeat, donde
  // está el PDF (la API no lo da).
  function htmlHoja(e) {
    const url = EP().enlace ? EP().enlace(e.id) : null;
    const ir = url ? `<a class="m-trip-ts" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open in TripleSeat ↗</a>` : '';
    if (!e.hoja) return `<p class="m-trip-p">TripleSeat sent no kitchen sheet lines for this event.</p>${ir}`;
    const gs = e.hoja.grupos;
    return gs.map(g => `<div class="m-trip-hk">${esc(g.cat)}</div>${g.lineas.map(l =>
      `<div class="m-trip-hl"><b>${l.n == null ? '—' : esc(n1(l.n))}</b> <span>${l.nombre ? esc(l.nombre) : '—'}</span> <i>${l.precio ? esc(dinero(l.precio)) : '—'}</i></div>`).join('')}`).join('') +
      `<div class="m-trip-tot">${gs.map(g => `<div>${esc(g.cat)} <b>${esc(dinero(g.total))}</b></div>`).join('')}</div>${ir}`;
  }

  // La semana: de hoy a 7 días (lo de la tarjeta del Home).
  function ventana() { const d = hoyNY(); return { desde: d, hasta: masDias(d, 7) }; }
  function eventos() {
    const w = ventana();
    return ((_res && _res.eventos) || []).filter(e => e.dia >= w.desde && e.dia < w.hasta);
  }
  const invDe = (es) => es.reduce((t, e) => t + (Number(e.invitados) || 0), 0);

  async function cargar() {
    const g = ++_gen;
    _cargando = true; _error = ''; pintar();
    try {
      const r = await EP().proximos({ dias: 8 });
      if (g !== _gen) return;
      if (r.estado === 'listo') _res = r;
      else _error = r.estado === 'sinLocacion' ? 'This location is not linked to TripleSeat.' : (r.error || 'TripleSeat did not answer.');
    } catch (e) { if (g !== _gen) return; _error = (e && e.message) || String(e); }
    _cargando = false; pintar();
  }

  function banda() {
    const m = M();
    if (!m || !m.enBanda) return;
    const es = eventos();
    m.enBanda('TripleSeat', _res ? 'Next 7 days · ' + es.length + ' event' + (es.length === 1 ? '' : 's') + ' · ' + invDe(es) + ' guests' : 'Next 7 days');
    if (m.alVolverBanda) m.alVolverBanda(cerrar);
  }

  // ── La semana en barras ──
  function htmlSemana(es) {
    const w = ventana();
    const dias = Array.from({ length: 7 }, (_, k) => masDias(w.desde, k));
    const por = dias.map(d => invDe(es.filter(e => e.dia === d)));
    const max = Math.max(1, ...por);
    return `<div class="m-trip-car">
      <div class="m-trip-cab">${LOGO}<span>Next 7 days</span></div>
      <div class="m-trip-sem">${dias.map((d, k) => `
        <button type="button" class="m-trip-d${_dia === d ? ' on' : ''}${por[k] ? '' : ' vacio'}" data-dia="${d}" aria-pressed="${_dia === d}">
          <em>${por[k] || ''}</em><i style="height:${por[k] ? Math.max(8, Math.round(por[k] / max * 100)) : 3}%"></i><small>${DS[f12(d).getUTCDay()]}</small>
        </button>`).join('')}</div>
    </div>`;
  }

  // ── Events ──
  function htmlEvento(e, i) {
    const E = EP(), loc = _res.locacion;
    const d = e.paquete ? E.delEvento(loc, e) : null;
    const abierto = _abiertos.has(i);
    const pk = e.paquete ? E.corto(e.paquete.nombre) : 'Bar ?';
    const que = e.paquete ? (/open bar$/i.test(e.paquete.nombre) ? 'open bar' : 'bar') : 'not recognized';
    let det = '';
    if (abierto) {
      // Arriba lo que no cambia con la pestaña (lo que incluye); abajo, lo
      // de la pestaña: las botellas o la kitchen sheet.
      let arriba = '', lleva = '';
      if (!e.paquete) lleva = `<p class="m-trip-p">TripleSeat's beverage line matches no package on the sheet, so there is no estimate.</p>`;
      else {
        const inc = E.incluye(loc, e.paquete.clave);
        arriba = inc ? `<p class="m-trip-p">${esc(inc)}</p>` : '';
        if (!d) lleva = `<p class="m-trip-p">What this package drinks is not measured for this location yet.</p>`;
        else {
          const tot = d.vino + d.licor || 1;
          lleva = `<div class="m-trip-vl"><i class="v" style="width:${Math.round(d.vino / tot * 100)}%"></i><i class="l" style="width:${Math.round(d.licor / tot * 100)}%"></i></div>
            <div class="m-trip-ley"><span class="v">Wine ${Math.round(d.vino)}</span> <span class="l">Liquor ${Math.round(d.licor)}</span></div>
            <div class="m-trip-prods">${d.productos.filter(x => x.b >= 0.3).slice(0, 6).map(x =>
              `<div><span>${esc(x.producto)}</span> <b>${esc(n1(x.b))}</b></div>`).join('')}</div>`;
        }
      }
      const pest = [['lleva', 'What it takes'], ['hoja', 'Kitchen sheet']].map(([k, l]) =>
        `<button type="button" role="tab" data-hoja="${k}" class="${_pest === k ? 'on' : ''}" aria-selected="${_pest === k}">${l}</button>`).join('');
      det = `${arriba}<div class="m-trip-tabs" role="tablist">${pest}</div>${_pest === 'hoja' ? htmlHoja(e) : lleva}`;
    }
    return `<div class="m-trip-ev${abierto ? ' abierto' : ''}">
      <button type="button" class="m-trip-evb" data-ev="${i}" aria-expanded="${abierto}">
        <span class="d">${esc(corto(e.dia))}</span>
        <span class="p"><i class="m-hc-pk m-hc-pk-${esc(e.paquete ? e.paquete.clave : 'no')}">${esc(pk)}</i> ${e.tipo ? `<i class="m-trip-ty">${esc(e.tipo)}</i>` : esc(que)}</span>
        <span class="g">${Number(e.invitados) || 0}</span>
        <span class="b">${d ? '≈' + Math.round(d.total) + ' btl' : '—'}</span>
      </button>
      ${det ? `<div class="m-trip-det">${det}</div>` : ''}
    </div>`;
  }
  function htmlEventos(es) {
    const lista = _dia ? es.filter(e => e.dia === _dia) : es;
    const cab = _dia ? `${largo(_dia)} · ${lista.length} event${lista.length === 1 ? '' : 's'} · ${invDe(lista)} guests` : 'All week · tap a day to see only it';
    return `<div class="m-trip-dh">${esc(cab)}</div>` + (lista.length
      ? `<div class="m-trip-car m-trip-evs">${lista.map(e => htmlEvento(e, es.indexOf(e))).join('')}</div>`
      : `<div class="m-trip-nada">No events with a bar that day.</div>`);
  }

  // ── Bottles ──
  function htmlBotellas(x) {
    if (x.estado !== 'listo') return `<div class="m-trip-nada">What each package drinks is not measured for this location yet.</div>`;
    const E = EP();
    const fila = (p) => {
      const n = Math.round(p.extra);
      return `<div class="m-trip-bt"><span>${esc(p.producto)}</span> <b>${esc(n1(p.eventos))}</b> <em class="${n >= 1 ? 'si' : ''}">${n >= 1 ? '+' + n : '—'}</em></div>`;
    };
    const todos = x.todos.filter(p => p.eventos >= 0.3).sort((a, b) => b.eventos - a.eventos);
    const vino = todos.filter(p => !E.esLicor(p.producto)), licor = todos.filter(p => E.esLicor(p.producto));
    const grupo = (k, ps) => ps.length ? `<div class="m-trip-gh"><span class="m-trip-gk">${k}</span><small>events</small><small>extra</small></div>${ps.map(fila).join('')}` : '';
    if (!todos.length) return `<div class="m-trip-nada">No measured events this week.</div>`;
    return `<div class="m-trip-dh">The whole week · what the events take, and what is extra</div>
      <div class="m-trip-car">${grupo('Wine', vino)}${grupo('Liquor', licor)}</div>`;
  }

  // ── Lo de más, al final ──
  function htmlPie(x) {
    if (x.estado !== 'listo') return '';
    const ps = x.productos.map(p => ({ p: p.producto, n: Math.round(p.extra) })).filter(p => p.n >= 1);
    if (!ps.length) return `<div class="m-trip-pie"><div class="k">On top of the usual order</div><div class="big">Nothing extra</div>
      <p class="m-trip-p">A usual week of events, and the usual order already covers it.</p></div>`;
    const bot = ps.reduce((t, p) => t + p.n, 0);
    return `<div class="m-trip-pie"><div class="k">On top of the usual order · the whole week</div>
      <div class="big">${ps.length} product${ps.length === 1 ? '' : 's'} · ${bot} bottle${bot === 1 ? '' : 's'}</div>
      <p class="m-trip-p">A usual week of events is already in your order. This week asks more of: ${esc(ps.slice(0, 4).map(p => p.p + ' ' + p.n).join(' · '))}${ps.length > 4 ? ' …' : ''}</p>
      <button type="button" class="m-trip-ir" data-orders="1">Go to Orders</button></div>`;
  }

  function pintar() {
    if (!_el) return;
    banda();
    if (_error) { _el.innerHTML = `<div class="m-trip-car"><div class="m-trip-cab">${LOGO}</div><div class="m-trip-nada mal"><b>Could not read TripleSeat</b>${esc(_error)}</div></div>`; return; }
    if (_cargando || !_res) { _el.innerHTML = `<div class="m-trip-car"><div class="m-trip-cab">${LOGO}</div><div class="m-trip-nada">Loading…</div></div>`; return; }
    const es = eventos();
    if (!es.length) { _el.innerHTML = `<div class="m-trip-car"><div class="m-trip-cab">${LOGO}<span>Next 7 days</span></div><div class="m-trip-nada"><b>No events with a bar in the next 7 days</b>Only DEFINITE events count.</div></div>`; return; }
    const w = ventana();
    const x = EP().extra({ locacion: _res.locacion, desde: w.desde, hasta: w.hasta, eventos: es });
    _el.innerHTML = htmlSemana(es) +
      `<div class="m-sx-tabs" id="mtTabs" role="tablist">${[['ev', 'Events'], ['bot', 'Bottles']].map(([k, l]) =>
        `<button type="button" role="tab" data-tab="${k}" class="${_tab === k ? 'on' : ''}" aria-selected="${_tab === k}">${l}</button>`).join('')}</div>` +
      (_tab === 'bot' ? htmlBotellas(x) : htmlEventos(es)) + htmlPie(x);
  }

  function alTocar(ev) {
    const d = ev.target.closest('[data-dia]');
    if (d) { _dia = _dia === d.dataset.dia ? null : d.dataset.dia; _tab = 'ev'; return pintar(); }
    const h = ev.target.closest('[data-hoja]');
    if (h) { if (h.dataset.hoja !== _pest) { _pest = h.dataset.hoja; pintar(); } return; }
    const t = ev.target.closest('[data-tab]');
    if (t) { if (t.dataset.tab !== _tab) { _tab = t.dataset.tab; pintar(); } return; }
    const e = ev.target.closest('[data-ev]');
    if (e) { const i = Number(e.dataset.ev); if (_abiertos.has(i)) _abiertos.delete(i); else _abiertos.add(i); return pintar(); }
    if (ev.target.closest('[data-orders]')) { cerrar(); const m = M(); if (m && m.ir) m.ir('orders'); }
  }

  function cerrar() {
    _gen++;
    if (_el) _el.remove();
    _el = null;
    if (_quitarIrse) { _quitarIrse(); _quitarIrse = null; }
    const m = M();
    if (m && m.salirBanda) m.salirBanda();
    if (m && m.sinPestana) m.sinPestana(false);
  }

  function abrir() {
    if (_el) return;
    const donde = document.getElementById('mScreens') || document.body;
    _el = document.createElement('div');
    _el.className = 'm-trip';
    _el.addEventListener('click', alTocar);
    donde.appendChild(_el);
    // Cualquier pestaña la cierra y lleva a la suya (como Counts).
    const m = M();
    if (m && m.alIrse) _quitarIrse = m.alIrse(cerrar);
    if (m && m.sinPestana) m.sinPestana(true);
    _dia = null; _tab = 'ev'; _abiertos = new Set(); _pest = 'lleva';
    cargar();
  }

  window.BarStockMobileTripleSeat = { abrir, cerrar, abierta: () => !!_el };
})();
