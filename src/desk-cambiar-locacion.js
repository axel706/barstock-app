(() => {
  if (window.BarStockDeskCambiar) return;

  // ── Cambiar de locación en el escritorio (Axel, 2026-12-02, lámina
  //    "Switch location · round 2": la ventana DA, en lista) ──
  //
  // La píldora de la barra de arriba era un <select> invisible encima del
  // nombre. Ahora:
  //   · la píldora lleva SÓLO el logo de la locación (P2), como la del
  //     teléfono; sin logo, el punto y el nombre de siempre;
  //   · tocarla abre una VENTANA que baja de ella, con una fila por
  //     locación y las cifras de la tarjeta C2 en columnas (Net sales con
  //     su píldora, Liquor & wine, Events, la parte de licor y vino con su
  //     barra) y su ↻; "Sync all · N" arriba. Esc, un clic fuera o la
  //     píldora otra vez la cierran; una fila abre esa locación.
  // El estado, la lectura y el Sync son los del teléfono
  // (BarStockMobileCambiar.controlador): una sola vez. Aquí sólo se pinta.
  //
  // desk-shell pone .dk también en el teléfono: esto mira el ANCHO, como
  // mobile-shell (más de 640 px es escritorio).

  const MC = () => window.BarStockMobileCambiar;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const esEscritorio = () => !window.matchMedia || window.matchMedia('(min-width: 641px)').matches;

  let _win = null, _c = null, _varias = false, _lista = null;

  function insignia(n) {
    const L = window.BarStockMobileLocations;
    return L && L.insignia ? L.insignia(n, 'dkl-logo', 'dkl-ini') : '<span class="dkl-ini">' + esc(String(n).charAt(0)) + '</span>';
  }

  // ── La píldora: sólo el logo ──
  function pildora() {
    const chip = document.getElementById('bsLocChip');
    const L = window.BarStockMobileLocations;
    const MCx = MC();
    if (!chip || !L || !L.logo || !MCx) return;
    const nombre = MCx.aqui();
    const url = L.logo(nombre);
    let img = chip.querySelector('.bs-loc-logo');
    if (!url) { if (img) img.remove(); chip.classList.remove('con-logo'); return; }
    if (!img) {
      img = document.createElement('span');
      img.className = 'bs-loc-logo';
      img.setAttribute('role', 'img');
      chip.insertBefore(img, chip.firstChild);
    }
    img.style.backgroundImage = 'url(' + url + ')';
    img.setAttribute('aria-label', nombre);
    chip.classList.add('con-logo');
  }

  // ── La ventana ──
  function pildoraVs(v) {
    if (v == null) return '';
    const p = Math.round(v * 100);
    if (p === 0) return '<span class="dkl-pil eq">= usual</span>';
    return '<span class="dkl-pil ' + (p > 0 ? 'up' : 'dn') + '">' + (p > 0 ? '↗' : '↘') + Math.abs(p) + '%</span>';
  }
  function fila(l) {
    const M = MC();
    const d = _c.datos[l.id];
    const t = d && d.toast;
    const esAqui = l.name === M.aqui();
    const girando = !!_c.sync[l.id];
    const cab = '<div class="dkl-loc">' + insignia(l.name) + '<span class="dkl-n"><b>' + esc(l.name) + '</b>' +
      (esAqui ? '<i class="dkl-aqui">● You are here</i>' : '');
    // Sin "Money" (Axel, 2026-12-03): la locación y nada más, como en el
    // teléfono. La regla la decide el controlador (`veDin`).
    if (!_c.veDin) {
      return '<div class="dkl-fila solo' + (esAqui ? ' aqui' : '') + '" role="button" tabindex="0" data-abrir="' + esc(l.name) + '">' +
        cab + '</span></div><i class="ti ti-chevron-right dkl-go" aria-hidden="true"></i></div>';
    }
    if (!M.conToast(l)) {
      return '<div class="dkl-fila' + (esAqui ? ' aqui' : '') + '" role="button" tabindex="0" data-abrir="' + esc(l.name) + '">' +
        cab + '<small>No Toast here</small></span></div><div class="dkl-ancho dkl-abre">Open it ›</div><div></div></div>';
    }
    const Lg = M.leyenda(_c, d);
    let sub = Lg.sub, cuerpo;
    // Mientras lee, la fila ya con sus celdas y el brillo del Home donde
    // irán las cifras (Axel, 2026-12-02: las tarjetas "siempre deben estar
    // dibujadas"; antes, "Reading today…" y la fila crecía al llegar).
    if (!d) {
      const e = (c) => '<span class="m-cf-esq ' + c + '"></span>';
      cuerpo = '<div class="dkl-cel" aria-label="Loading"><b class="dkl-num">' + e('dkl-esq-v') + '</b>' + e('dkl-esq-p') + '</div>' +
        '<div class="dkl-cel"><b class="dkl-num">' + e('dkl-esq-v') + '</b></div><div class="dkl-cel"></div>' +
        '<div class="dkl-cel"><div class="dkl-lin"><b>' + e('dkl-esq-n') + '</b><span>liquor &amp; wine</span></div><div class="dkl-barra"></div></div>';
    }
    else if (Lg.mal) cuerpo = '<div class="dkl-ancho dkl-mal">' + esc(Lg.mal) + '</div>';
    else if (Lg.nada) cuerpo = '<div class="dkl-ancho dkl-nada">' + esc(Lg.nada) +
      (_c.incluyeHoy() ? ' · tap <i class="ti ti-refresh" aria-hidden="true"></i> or Sync all' : '') + '</div>';
    else {
      const ev = d.eventos;
      const conEv = ev && ev.estado === 'listo' && ev.n > 0;
      const l2 = t.net > 0 ? t.licor / t.net : 0, c2 = t.net > 0 ? t.cerveza / t.net : 0;
      const w = (x) => (Math.max(0, x) * 100).toFixed(1) + '%';
      cuerpo =
        '<div class="dkl-cel"><b class="dkl-num">' + M.usd(t.net) + '</b>' + pildoraVs(t.vsUsual) + '</div>' +
        '<div class="dkl-cel"><b class="dkl-num liq">' + M.usd(t.licor) + '</b></div>' +
        '<div class="dkl-cel">' + (conEv
          ? '<b class="dkl-num ev">' + (ev.contrato > 0 ? M.usd(ev.contrato) : '—') + '</b><small>' + ev.n + ' event' + (ev.n === 1 ? '' : 's') +
            (ev.invitados ? ' · ' + ev.invitados + ' guests' : '') + ' · ≈ in Net sales</small>'
          : '') + '</div>' +
        '<div class="dkl-cel">' + (t.net > 0
          ? '<div class="dkl-lin"><b>' + M.pct(l2) + '</b><span>liquor &amp; wine</span>' +
              (t.usual && t.usual.parteLicor != null ? '<em>usual ' + M.pct(t.usual.parteLicor) + '</em>' : '') + '</div>' +
            '<div class="dkl-barra"><i class="liq" style="width:' + w(l2) + '"></i><i class="cer" style="width:' + w(c2) + '"></i><i class="otr" style="width:' + w(1 - l2 - c2) + '"></i></div>'
          : '') + '</div>';
    }
    if (girando) sub = 'Syncing…';
    if (_c.errSync[l.id]) cuerpo = '<div class="dkl-ancho dkl-mal">Sync failed · ' + esc(_c.errSync[l.id]) + '</div>';
    // ↻ sólo donde entra hoy (como en el teléfono); su columna se queda.
    const sync = _c.incluyeHoy() || girando
      ? '<button type="button" class="dkl-sync' + (girando ? ' gira' : '') + '" data-sync="' + esc(l.id) + '" aria-label="Sync ' + esc(l.name) + '"' +
        (girando ? ' disabled' : '') + '><i class="ti ti-refresh" aria-hidden="true"></i></button>' : '<span></span>';
    return '<div class="dkl-fila' + (esAqui ? ' aqui' : '') + '" role="button" tabindex="0" data-abrir="' + esc(l.name) + '">' +
      cab + '<small>' + esc(sub) + '</small></span></div>' + cuerpo + sync + '</div>';
  }
  function pintar() {
    if (!_win || !_c) return;
    const caja = _win.querySelector('.dkl-cuerpo');
    const bt = _win.querySelector('#dklSync');
    if (_c.error) { caja.innerHTML = '<div class="dkl-mal">Could not load your locations · ' + esc(_c.error) + '</div>'; return; }
    if (!_c.locs) { caja.innerHTML = '<div class="dkl-gris">Loading…</div>'; bt.hidden = true; return; }
    const n = _c.veDin ? _c.locs.filter(MC().conToast).length : 0;
    _win.querySelector('.dkl-caja').classList.toggle('dkl-solo', !_c.veDin);
    bt.hidden = !n;
    bt.disabled = !!_c.todas;
    bt.innerHTML = '<i class="ti ti-refresh" aria-hidden="true"></i> ' + (_c.todas ? 'Syncing…' : 'Sync all · ' + n);
    const rot = _win.querySelector('.dkl-cab > span');
    if (rot) rot.textContent = MC().rotulo(_c);
    // La semana de la pantalla del teléfono (lámina "Locations · past
    // days", C; Axel, 2026-12-03: "ponlo en el escritorio también"): el
    // mismo HTML y el mismo controlador, con sus estilos aquí.
    if (!_c.veDin) { caja.innerHTML = _c.locs.map(fila).join(''); return; }
    caja.innerHTML = (n ? MC().tiraHtml(_c, 'dkl-sem') : '') + '<div class="dkl-tit"><span>Location</span><span>Net sales</span><span>Liquor &amp; wine</span><span>Events</span><span>Share of sales</span><span></span></div>' +
      _c.locs.map(fila).join('');
  }

  // Bajo la barra de arriba y a la derecha de la barra lateral (si se ve),
  // como el panel de Do we have. Se mide al abrir.
  function colocar() {
    const h = document.querySelector('.wrap > .bs-header');
    const top = h ? Math.round(h.getBoundingClientRect().bottom) : 64;
    const lado = document.body.classList.contains('dk-sin-lado') ? 0
      : (document.getElementById('dkLado') || { getBoundingClientRect: () => ({ right: 0 }) }).getBoundingClientRect().right;
    _win.style.setProperty('--dkl-top', top + 'px');
    _win.style.setProperty('--dkl-izq', Math.max(0, Math.round(lado)) + 'px');
  }

  const abierta = () => !!(_win && !_win.hidden);
  // `lista`: la que se leyó al tocar la píldora, para no volver a pedirla.
  function abrir(lista) {
    if (!_win || abierta()) return;
    colocar();
    _win.hidden = false;
    document.body.classList.add('dkl-abierta');
    _c = MC().controlador(pintar);
    pintar();
    _c.cargar(_lista || lista);
  }
  function cerrar() {
    if (!abierta()) return;
    _win.hidden = true;
    document.body.classList.remove('dkl-abierta');
    if (_c) _c.soltar();
    _c = null;
  }

  function alTocar(ev) {
    if (ev.target.closest('#dklX')) return cerrar();
    // Lo que repinta la ventana: lo tocado deja de estar dentro de ella y
    // el clic de fuera (en el documento) la cerraba.
    const fl = ev.target.closest('[data-lsem]'), st = ev.target.closest('[data-lsemt]'), b = ev.target.closest('[data-ld]');
    if (fl || st || b || ev.target.closest('[data-sync], #dklSync')) ev.stopPropagation();
    if (fl) return _c && !fl.disabled && _c.moverSemana(Number(fl.dataset.lsem));
    if (st) return _c && _c.verSemana();
    if (b) return _c && _c.verDia(b.dataset.ld);
    if (ev.target.closest('#dklSync')) return _c && _c.sincronizarTodas();
    const s = ev.target.closest('[data-sync]');
    if (s) return _c && _c.sincronizarUna(s.dataset.sync);
    const f = ev.target.closest('[data-abrir]');
    if (f) MC().abrirLocacion(f.dataset.abrir, cerrar);
  }

  function montar() {
    if (_win || !MC() || !esEscritorio()) return;
    const wrap = document.querySelector('.bs-header .bs-loc-wrap');
    if (!wrap) return;
    pildora();

    _win = document.createElement('div');
    _win.id = 'dkCambia';
    _win.hidden = true;
    _win.innerHTML = `
      <section class="dkl-caja" role="dialog" aria-label="Locations">
        <div class="dkl-cab"><b>Locations</b><span>Today, up to each sync</span>
          <button type="button" id="dklSync" hidden></button>
          <button type="button" id="dklX" aria-label="Close">Esc <i class="ti ti-x" aria-hidden="true"></i></button></div>
        <div class="dkl-cuerpo"></div>
      </section>`;
    document.body.appendChild(_win);
    _win.addEventListener('click', alTocar);
    _win.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      const b = ev.target.closest && ev.target.closest('[data-ld]');
      if (b && ev.target === b) { ev.preventDefault(); return _c && _c.verDia(b.dataset.ld); }
      const f = ev.target.closest && ev.target.closest('[data-abrir]');
      if (f && ev.target === f) { ev.preventDefault(); MC().abrirLocacion(f.dataset.abrir, cerrar); }
    });

    // La píldora abre la ventana en vez del <select> de location-access.
    // El select se quita desde el principio (body.dkl-on): abre su lista al
    // apretar, antes de cualquier clic. Cuántas locaciones hay se pregunta
    // al tocar, no al cargar: al cargar puede no haber sesión todavía, y
    // con una respuesta vacía la ventana no se habría abierto nunca. Con
    // una sola locación no hay nada que elegir y no se abre. Se escucha en
    // CAPTURA en la caja de la píldora: así el clic no llega al onclick
    // del chip, que abría el select.
    document.body.classList.add('dkl-on');
    wrap.addEventListener('click', (ev) => {
      if (!esEscritorio()) return;
      ev.stopPropagation(); ev.preventDefault();
      if (abierta()) return cerrar();
      if (_varias) return abrir();
      Promise.resolve().then(() => window.BarStockLocationAccess.getAllowedLocations())
        .then(l => { _varias = Array.isArray(l) && l.length > 1; if (_varias) { _lista = l; abrir(l); } })
        .catch(() => {});
    }, true);
    document.addEventListener('click', (ev) => {
      if (abierta() && !_win.contains(ev.target) && !wrap.contains(ev.target)) cerrar();
    });
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && abierta()) { ev.stopPropagation(); cerrar(); }
    }, true);
    window.addEventListener('resize', () => { if (abierta()) colocar(); }, { passive: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar);
  else montar();

  window.BarStockDeskCambiar = { abrir, cerrar, abierta, pildora, _montar: montar,
    _estado: () => (_c ? { locs: _c.locs, datos: _c.datos, errSync: _c.errSync } : {}) };
})();
