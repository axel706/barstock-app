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
  // lo que da eventos-pedido (día, paquete, invitados y el tipo;
  // 2026-12-01). Nada escribe.

  const EP = () => window.BarStockEventosPedido;
  const M = () => window.BarStockMobile;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n1 = (v) => { const x = Math.round((Number(v) || 0) * 10) / 10; return Number.isInteger(x) ? String(x) : x.toFixed(1); };
  const f12 = (d) => new Date(d + 'T12:00:00Z');
  const DS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const DL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const corto = (d) => DS[f12(d).getUTCDay()] + ' ' + f12(d).getUTCDate();
  const largo = (d) => DL[f12(d).getUTCDay()] + ' ' + MS[f12(d).getUTCMonth()] + ' ' + f12(d).getUTCDate();
  const LOGO = '<img class="m-trip-logo" src="assets/brands/tripleseat.png" width="800" height="200" alt="TripleSeat">';

  let _el = null, _res = null, _error = '', _cargando = false, _gen = 0, _quitarIrse = null;
  let _dia = null, _tab = 'ev', _abiertos = new Set();

  // La semana: de hoy a 7 días (lo de la tarjeta del Home).
  // Esta semana, de hoy al domingo del ciclo (eventos-pedido.semana; Axel,
  // 2026-12-02): los próximos 7 días traían el martes de la siguiente.
  function ventana() { return EP().semana(0); }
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
    m.enBanda('TripleSeat', _res ? 'This week · ' + es.length + ' event' + (es.length === 1 ? '' : 's') + ' · ' + invDe(es) + ' guests' : 'This week');
    if (m.alVolverBanda) m.alVolverBanda(cerrar);
  }

  // ── La semana en barras ──
  function htmlSemana(es) {
    const w = ventana();
    const dias = w.dias;
    const por = dias.map(d => invDe(es.filter(e => e.dia === d)));
    const max = Math.max(1, ...por);
    return `<div class="m-trip-car">
      <div class="m-trip-cab">${LOGO}<span>This week</span></div>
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
      det = arriba + lleva;
    }
    return `<div class="m-trip-ev${abierto ? ' abierto' : ''}">
      <button type="button" class="m-trip-evb" data-ev="${i}" aria-expanded="${abierto}">
        <span class="d">${esc(corto(e.dia))}</span>
        <span class="p"><i class="m-hc-pk m-hc-pk-${esc(e.paquete ? e.paquete.clave : 'no')}">${esc(pk)}</i> ${e.tipo ? `<i class="m-trip-ty">${esc(e.tipo)}</i>` : esc(que)}</span>
        <span class="g">${Number(e.invitados) || 0}</span>
        <span class="b">${d ? '≈' + Math.round(d.total) + ' btl' : E.sinNumero(loc, e) ? 'no numbers' : '—'}</span>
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
  const sinOrders = () => { const S = window.BarStockOrdersSwitch; return !!(S && S.apagado()); };
  function htmlPie(x) {
    if (x.estado !== 'listo') return '';
    const ps = x.productos.map(p => ({ p: p.producto, n: Math.round(p.extra) })).filter(p => p.n >= 1);
    const avisos = (l) => l.map(t => `<p class="m-trip-p m-trip-sin">${esc(t)}</p>`).join('');
    if (!ps.length) {
      const s = EP().sinExtra(x);
      return `<div class="m-trip-pie"><div class="k">On top of the usual order</div><div class="big">${esc(s.titulo)}</div>
      ${s.texto ? `<p class="m-trip-p">${esc(s.texto)}</p>` : ''}${avisos(s.avisos)}</div>`;
    }
    const bot = ps.reduce((t, p) => t + p.n, 0);
    return `<div class="m-trip-pie"><div class="k">On top of the usual order · the whole week</div>
      <div class="big">${ps.length} product${ps.length === 1 ? '' : 's'} · ${bot} bottle${bot === 1 ? '' : 's'}</div>
      <p class="m-trip-p">A usual week of events is already in your order. This week asks more of: ${esc(ps.slice(0, 4).map(p => p.p + ' ' + p.n).join(' · '))}${ps.length > 4 ? ' …' : ''}</p>${avisos(EP().avisos(x.sinMedir, 'Check your orders by hand.'))}
      ${sinOrders() ? '' : '<button type="button" class="m-trip-ir" data-orders="1">Go to Orders</button>'}</div>`;
  }

  function pintar() {
    if (!_el) return;
    banda();
    if (_error) { _el.innerHTML = `<div class="m-trip-car"><div class="m-trip-cab">${LOGO}</div><div class="m-trip-nada mal"><b>Could not read TripleSeat</b>${esc(_error)}</div></div>`; return; }
    if (_cargando || !_res) { _el.innerHTML = `<div class="m-trip-car"><div class="m-trip-cab">${LOGO}</div><div class="m-trip-nada">Loading…</div></div>`; return; }
    const es = eventos();
    const w = ventana();
    // Lo que TripleSeat no dejó leer (429) no es "no hay eventos".
    const fl = EP().sinLeer(_res, w.desde, w.hasta);
    if (!es.length) { _el.innerHTML = `<div class="m-trip-car"><div class="m-trip-cab">${LOGO}<span>This week</span></div>` +
      (fl ? `<div class="m-trip-nada mal"><b>Could not read this week's events</b>${esc(fl.frase)}</div>`
        : `<div class="m-trip-nada"><b>No events with a bar this week</b>Only DEFINITE events count.</div>`) + `</div>`; return; }
    const x = EP().extra({ locacion: _res.locacion, desde: w.desde, hasta: w.hasta, eventos: es });
    _el.innerHTML = htmlSemana(es) +
      `<div class="m-sx-tabs" id="mtTabs" role="tablist">${[['ev', 'Events'], ['bot', 'Bottles']].map(([k, l]) =>
        `<button type="button" role="tab" data-tab="${k}" class="${_tab === k ? 'on' : ''}" aria-selected="${_tab === k}">${l}</button>`).join('')}</div>` +
      (_tab === 'bot' ? htmlBotellas(x) : htmlEventos(es)) + htmlPie(x);
  }

  function alTocar(ev) {
    const d = ev.target.closest('[data-dia]');
    if (d) { _dia = _dia === d.dataset.dia ? null : d.dataset.dia; _tab = 'ev'; return pintar(); }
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
    _dia = null; _tab = 'ev'; _abiertos = new Set();
    cargar();
  }

  window.BarStockMobileTripleSeat = { abrir, cerrar, abierta: () => !!_el };
})();
