(() => {
  if (window.BarStockDeskPourIq) return;

  // ── Pour·IQ en el escritorio (Axel, 2026-12-13) ───────────────────────
  //
  // "Vamos a trabajar en la pantalla de pour iq para movil y escritorio,
  // conservando todas las funciones actuales, protagonismo para review
  // one by one." Lámina aprobada: arriba, la revisión de la semana (el
  // primer producto en un mazo y "Review one by one", que abre la tarjeta
  // de siempre, rediseñada) y a su lado dónde están: To raise / To lower,
  // lo que libera esta semana y en total. Debajo, la lista por grupos con
  // Apply en cada fila; tocar la fila abre la revisión desde ese producto.
  //
  // En el header de sitios fijos: las vistas (To change, On par, Done
  // this week, Still learning, Never ordered — este último hoy escondido),
  // el proveedor, Apply all (pregunta) y en ⋯ la vista de siempre
  // (Classic view: la tabla con sus filtros y pestañas) y Read again.
  //
  // No calcula nada: lee y aplica con PourIqSection, lo mismo que el
  // teléfono (mobile-pouriq.js). La tabla de siempre vive debajo en la
  // misma sección y no se dibuja mientras esta vista la tapa.

  const P = () => window.PourIqSection;
  const H = () => window.BarStockProductHero;
  const DH = () => window.BarStockDeskHeader;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const avisar = (t) => { if (window.BarStockToast) window.BarStockToast.show(t); };
  const G = (k) => { const g = window.BarStockGuest; return !g || !g.puede || g.puede(k); };
  const puedeCambiar = () => G('editar_productos');
  const veDinero = () => G('ver_dinero');
  const plural = (n, s) => n + ' ' + s + (n === 1 ? '' : 's');
  const uso = (x) => x == null ? '—' : (Math.round(x * 10) / 10).toString();

  let _sec = null, _vista = 'cambiar', _vendor = 'ALL', _ocupado = false;
  const abierta = () => !!(_sec && _sec.classList.contains('bs-active-section'));
  const esDk = () => document.body.classList.contains('dk') && (!window.matchMedia || window.matchMedia('(min-width: 641px)').matches);
  const caja = () => _sec && _sec.querySelector('#dkPiq');
  const vend = (v) => P().nombreVendor(v);
  const clave = (it) => P().claveDe(it);
  const sube = (it) => it._piq.adjustment > 0;
  const verbo = (it) => (sube(it) ? 'Raise' : 'Lower') + ' to ' + (it._piq.currentSuggested + it._piq.adjustment);

  // Lo que el resto pregunta: ¿la vista nueva tapa la tabla de siempre?
  function tapa() { return abierta() && esDk() && _vista !== 'clasico'; }

  // ── Piezas ──
  const senales = (it) => P().senales(it).map(s => `<span class="mq-sig ${s.k}">${esc(s.t)}</span>`).join('');
  function botella(it, alto) {
    const h = H();
    if (!h || !h.siluetaGrande || !h.tono) return '';
    return h.siluetaGrande(it, h.tono(it).c).replace('<svg', `<svg style="height:${alto}px;width:auto"`);
  }
  function estaSemana(it) {
    if (sube(it)) {
      const d = P().diasQueQuedan(it);
      return `<span class="rd">${d !== null ? plural(d, 'day') + ' left' : 'Running low'}</span>`;
    }
    return veDinero() ? `<span class="ok">${esc(P().dinero(P().libera(it)))} frees</span>` : '<span class="ok">Too much</span>';
  }
  function faltan(it) {
    const f = P().pasosQueFaltan(it) - 1;       // después del de esta semana
    return f > 0 ? 'then ' + plural(f, 'more week') : 'reaches the target';
  }
  function barra(it) {
    const p = it._piq;
    const total = Math.max(1, Math.abs(p.currentSuggested - (p.optimal ?? p.currentSuggested)));
    const w = Math.min(100, Math.max(8, 100 * Math.abs(p.adjustment || 1) / total));
    return `<span class="mq-bar${sube(it) ? '' : ' dn'}"><i style="width:${w.toFixed(0)}%"></i></span>`;
  }

  const COLS = '<div class="dkn-cols mq-lc"><span>PRODUCT</span><span>VENDOR</span><span>PAR → TARGET</span><span>USE / WK</span><span>WEEKS</span><span>THIS WEEK</span><span></span></div>';
  function fila(it) {
    const p = it._piq, k = esc(clave(it));
    return `<div class="dkn-fila mq-lc mq-fila" role="button" tabindex="0" data-rev="${k}">
      <span class="mq-nm"><b>${esc(it.item)}</b>${senales(it)}</span><span>${esc(vend(it.vendor))}</span>
      <span class="mq-t"><b>${p.currentSuggested} → ${p.optimal ?? '—'}</b>${barra(it)}<small>${faltan(it)}</small></span>
      <span>${uso(p.avgUsed)}</span><span>${p.weeksNormal || 0}</span><span>${estaSemana(it)}</span>
      ${puedeCambiar() ? `<button type="button" class="mq-ap${sube(it) ? '' : ' dn'}" data-ap="${k}">${verbo(it)}</button>` : '<span></span>'}</div>`;
  }

  // Lo que no cambia esta semana: una lista sencilla con lo que importa.
  const OTRAS = {
    on: ['On par', 'Within one bottle of where Pour·IQ thinks the par should be.'],
    adjusted: ['Done this week', 'Changed this week. One step per week: they come back next week if they still need to move.'],
    observing: ['Still learning', 'Pour·IQ needs 4 normal weeks before it suggests a par. Event weeks don\'t count.'],
    review: ['Never ordered', 'Has a par but wasn\'t ordered in 4 normal weeks. Worth a look: keep the par or set it to 0 in Inventory.']
  };
  function filaOtra(it, st) {
    const p = it._piq;
    let a = '', b = '';
    if (st === 'on') { a = 'par ' + p.currentSuggested; b = uso(p.avgUsed) + ' a week'; }
    else if (st === 'adjusted') {
      const llego = p.optimal == null || Math.abs(p.currentSuggested - p.optimal) <= 1;
      a = 'par now ' + p.currentSuggested + (p.optimal != null ? ' · target ' + p.optimal : '');
      b = llego ? 'on par' : plural(P().pasosQueFaltan(it), 'week') + ' to go';
    } else if (st === 'observing') { a = 'par ' + (Number(it.suggested) || 0); b = (p.weeksNormal || 0) + ' of 4 weeks'; }
    else { a = 'par ' + (Number(it.suggested) || 0); b = 'no order in 4 weeks'; }
    return `<div class="dkn-fila mq-lo"><span class="mq-nm"><b>${esc(it.item)}</b></span><span>${esc(vend(it.vendor))}</span><span>${esc(a)}</span><span class="n">${esc(b)}</span></div>`;
  }

  // ── Las vistas ──
  function htmlCambiar(d) {
    const todos = P().pendientes({ vendor: _vendor });
    const sub = todos.filter(sube), baja = todos.filter(it => !sube(it));
    const libera = baja.reduce((s, it) => s + P().libera(it), 0);
    const f = todos[0];
    const deck = f ? `<div class="mq-deck"><span class="bk b2"></span><span class="bk"></span>
        <div class="fr" role="button" tabindex="0" data-rev="${esc(clave(f))}">${botella(f, 150)}<span class="tx">
          <span class="k">UP FIRST · ${sube(f) ? 'RUNS OUT SOONEST' : 'MOST MONEY ON THE SHELF'}</span><span class="nm">${esc(f.item)}</span>
          <span class="vd">${esc(vend(f.vendor))} · uses ${uso(f._piq.avgUsed)} a week${sube(f) && P().diasQueQuedan(f) !== null ? ' · ' + plural(P().diasQueQuedan(f), 'day') + ' left' : ''}</span>
          <span class="st${sube(f) ? '' : ' dn'}">${f._piq.currentSuggested} → ${f._piq.currentSuggested + f._piq.adjustment} <small>${sube(f) ? 'Raise' : 'Lower'} one step · target ${f._piq.optimal ?? '—'}</small></span>
          <span class="sg">${senales(f)}</span></span></div></div>
      <div class="mq-go"><button type="button" data-cola><i class="ti ti-cards" aria-hidden="true"></i>Review one by one · ${todos.length}</button><small><kbd>Enter</kbd> apply · <kbd>→</kbd> skip · <kbd>Esc</kbd> close</small></div>`
      : `<div class="mq-vacio"><span class="mq-okc"><i class="ti ti-check" aria-hidden="true"></i></span><b>Nothing to change${_vendor === 'ALL' ? '' : ' for ' + esc(vend(_vendor))} this week</b><small>Every product is on par, waiting for next week or still learning.</small></div>`;
    const dd = P().datos();
    const mini = veDinero()
      ? `<div><b class="ok">${esc(P().dinero(libera))}</b><span>frees this week</span></div><div><b>${esc(P().dinero(dd.total))}</b><span>in all · ${plural(dd.semanas, 'week')}</span></div>`
      : '';
    const top = `<div class="mq-top"><div class="mq-rev"><div class="dkn-k">This week's review · ${plural(todos.length, 'decision')} · one step per product per week</div>${deck}</div>
      <div class="mq-sum"><div class="dkn-k">Where the ${todos.length} stand</div>
        <div class="dkx-duo"><div><span class="dkn-k">To raise</span><div class="dkn-big am">${sub.length}</div><small>Running short. Sorted by days left</small></div>
        <div><span class="dkn-k">To lower</span><div class="dkn-big ok">${baja.length}</div><small>Money on the shelf. Sorted by what it frees</small></div></div>
        <div class="dkn-mini${veDinero() ? '' : ' dos'}">${mini}<div><b>${dd.counts.on}</b><span>on par</span></div>${veDinero() ? '' : `<div><b>${dd.counts.adjusted}</b><span>done this week</span></div>`}</div></div></div>`;
    const grupo = (t, l) => l.length ? `<div class="dkn-sk">${t} · ${l.length}</div>${COLS}${l.map(fila).join('')}` : '';
    return top + grupo('To raise', sub) + grupo('To lower', baja);
  }
  function htmlOtra() {
    const g = OTRAS[_vista];
    const l = P().deEstado(_vista, _vendor);
    return `<p class="mq-expl">${esc(g[1])}</p>` + (l.length
      ? `<div class="dkn-cols mq-lo"><span>PRODUCT</span><span>VENDOR</span><span>PAR</span><span class="n"></span></div>${l.map(it => filaOtra(it, _vista)).join('')}`
      : '<div class="mq-vacio"><b>None right now</b></div>');
  }

  // ── Pintar ──
  function pintar() {
    const c = caja();
    if (!c || !abierta() || !esDk() || _ocupado) return;
    _sec.classList.toggle('dk-pantalla', _vista !== 'clasico');
    _sec.classList.toggle('dkq-clasico', _vista === 'clasico');
    c.dataset.vista = _vista;
    if (_vista === 'clasico') { c.innerHTML = ''; c._html = ''; P().render(); refrescar(); return; }
    const d = P().datos();
    if (_vendor !== 'ALL' && !P().pendientes({ vendor: _vendor }).length && !P().deEstado(_vista, _vendor).length && d.vendors.indexOf(_vendor) < 0) _vendor = 'ALL';
    let html;
    if (!d.hayDatos) html = '<div class="mq-vacio"><i class="ti ti-brain" aria-hidden="true"></i><b>Pour·IQ needs your inventory</b><small>It shows here once the inventory has loaded.</small></div>';
    else if (OTRAS[_vista]) html = htmlOtra();
    else { _vista = 'cambiar'; c.dataset.vista = _vista; html = htmlCambiar(d); }
    if (c._html !== html) { c.innerHTML = html; c._html = html; }
    refrescar();
  }
  function refrescar() { const D = DH(); if (D && D.refrescar) D.refrescar('pourIq'); }
  function ir(v) { _vista = v; pintar(); }

  function revisar(desde) {
    if (!P() || !P()._openQueue) return;
    P()._openQueue({ vendor: _vendor, desde: desde || undefined, intro: !desde });
  }

  async function aplicarUno(k, b) {
    if (_ocupado) return;
    const it = P().datos().items.find(x => clave(x) === k);
    if (!it) return;
    _ocupado = true;
    if (b) { b.disabled = true; b.textContent = 'Applying…'; }
    try {
      await P().aplicar(it);
      avisar('Par of ' + it.item + ' is now ' + it._piq.currentSuggested);
    } catch (e) { avisar('Could not change the par of ' + it.item + '. Try again.'); }
    _ocupado = false;
    pintar();
  }

  async function aplicarTodos() {
    const lista = P().pendientes({ vendor: _vendor });
    if (!lista.length || !puedeCambiar()) return;
    const sub = lista.filter(sube).length, baja = lista.length - sub;
    const libera = lista.filter(it => !sube(it)).reduce((s, it) => s + P().libera(it), 0);
    const cuerpo = 'Each product moves one step toward its target. Nothing is ordered; only the par changes.\n\n' +
      'Raise: ' + plural(sub, 'product') + '\nLower: ' + plural(baja, 'product') + (veDinero() && libera ? ' · frees ' + P().dinero(libera) : '') +
      '\nVendor: ' + (_vendor === 'ALL' ? 'All vendors' : vend(_vendor));
    const Dg = window.BarStockDialog;
    const si = Dg && Dg.confirmar
      ? await Dg.confirmar({ titulo: 'Apply all ' + plural(lista.length, 'change') + '?', cuerpo, ok: 'Apply ' + lista.length, cancelar: 'Cancel' })
      : window.confirm('Apply all ' + plural(lista.length, 'change') + '?\n\n' + cuerpo);
    if (!si) return;
    _ocupado = true;
    const r = await P().aplicarVarios(lista);
    _ocupado = false;
    avisar(r.failed.length ? r.ok + ' applied. ' + r.failed.length + ' could not change: ' + r.failed.slice(0, 2).join(', ') : plural(r.ok, 'par') + ' changed');
    pintar();
  }

  function alClic(ev) {
    const ap = ev.target.closest('[data-ap]');
    if (ap) { ev.stopPropagation(); return aplicarUno(ap.dataset.ap, ap); }
    if (ev.target.closest('[data-cola]')) return revisar();
    const r = ev.target.closest('[data-rev]');
    if (r) return revisar(r.dataset.rev);
  }
  function alTecla(ev) {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    const r = ev.target.closest && ev.target.closest('[data-rev]');
    if (r && ev.target === r) { ev.preventDefault(); revisar(r.dataset.rev); }
  }

  // ── El header de sitios fijos ──
  const CAB = {
    busca: false,
    titulo() {
      if (_vista === 'clasico') return [{ t: 'Pour·IQ', miga: 'nuevo' }, 'Classic view'];
      return 'Pour·IQ';
    },
    alTitulo() { if (_vista !== 'cambiar') ir('cambiar'); else if (window.scrollTo) window.scrollTo(0, 0); },
    vistas() {
      if (_vista === 'clasico' || !P() || !P().datos) return '';
      const c = P().datos().counts;
      const n = P().pendientes({ vendor: _vendor }).length;
      const b = (k, t, x, a) => `<button type="button" data-dkc="vista" data-vista="${k}" class="${_vista === k ? 'on' : ''}"><span class="l">${t}</span><span class="c">${t}</span>${a && x ? `<em class="a">${x}</em>` : ''}</button>`;
      return `<div class="dkc-seg" role="group" aria-label="View">${b('cambiar', 'To change', n, true)}${b('on', 'On par', c.on, false)}${b('adjusted', 'Done this week', c.adjusted, false)}${b('observing', 'Still learning', c.observing, false)}${b('review', 'Never ordered', c.review, true)}</div>`;
    },
    afinar() {
      const D = DH();
      if (_vista === 'clasico' || !P() || !P().datos || P().datos().vendors.length < 2) return [D.vacio(), D.vacio(), D.vacio()];
      return [D.vacio(), D.vacio(), D.boton({ acc: 'vendor', icon: 'ti-truck', label: 'Vendor', en: _vendor !== 'ALL', valor: _vendor === 'ALL' ? '' : vend(_vendor) })];
    },
    acciones() {
      const D = DH();
      if (_vista !== 'cambiar' || !puedeCambiar() || !P() || !P().pendientes) return [D.vacio(), D.vacio()];
      const n = P().pendientes({ vendor: _vendor }).length;
      return [n ? D.boton({ acc: 'todos', icon: 'ti-checks', label: 'Apply all ' + n, tono: 'azul' }) : D.vacio(), D.vacio()];
    },
    extras() {
      const out = [{ h: 'Pour·IQ' }];
      if (_vista === 'clasico') out.push({ icon: 'ti-arrow-left', label: 'Back to the new view', fn: () => ir('cambiar') });
      else out.push({ icon: 'ti-table', label: 'Classic view', fn: () => ir('clasico') });
      out.push({ icon: 'ti-refresh', label: 'Read again', fn: () => { if (P() && P().refresh) P().refresh(); pintar(); } });
      return out;
    },
    alClic(ev, t) {
      const k = t.dataset.dkc;
      if (k === 'miga') return ir('cambiar');
      if (k === 'vista') return ir(t.dataset.vista);
      if (k === 'todos') return aplicarTodos();
      if (k === 'vendor') {
        const D = DH();
        if (D.abiertoMenu && D.abiertoMenu()) { D.cerrarMenu(); return; }
        const vs = P().datos().vendors;
        D.menu(t, [{ h: 'Vendor' }, { icon: 'ti-building-store', label: 'All vendors', on: _vendor === 'ALL', fn: () => { _vendor = 'ALL'; pintar(); } }]
          .concat(vs.map(v => ({ icon: 'ti-truck', label: vend(v), on: _vendor === v, fn: () => { _vendor = v; pintar(); } }))));
      }
    }
  };

  function alAbrirCerrar() {
    if (!abierta()) {
      // toggle(…, false), nunca remove: remove reescribe la clase aunque
      // no haya nada que quitar, y este mismo vigilante vuelve a entrar
      // sin fin (la app congelada del 2026-12-12, desk-costs.js).
      _sec.classList.toggle('dk-pantalla', false);
      _sec.classList.toggle('dkq-clasico', false);
      return;
    }
    pintar();
  }

  function montar() {
    if (_sec) return;
    const s = document.getElementById('pourIqSection');
    if (!s) return;
    _sec = s;
    const c = document.createElement('div');
    c.id = 'dkPiq';
    s.insertBefore(c, s.firstChild);
    c.addEventListener('click', alClic);
    c.addEventListener('keydown', alTecla);
    new MutationObserver(alAbrirCerrar).observe(s, { attributes: true, attributeFilter: ['class'] });
    if (P() && P().alCambiar) P().alCambiar(() => { if (abierta() && _vista !== 'clasico') pintar(); });
    const D = DH();
    if (D && D.registrar) D.registrar('pourIq', CAB);
  }
  // Se monta siempre; lo nuevo sólo se ve con body.dk en pantalla ancha
  // (desk-pouriq.css). Sin .dk, la sección es la de siempre.
  if (document.getElementById('pourIqSection')) montar();
  else document.addEventListener('DOMContentLoaded', montar);

  window.BarStockDeskPourIq = { tapa, ir, pintar, _estado: () => ({ vista: _vista, vendor: _vendor }) };
})();
