(() => {
  if (window.BarStockMobileCambiar) return;

  // ── Cambiar de locación en el teléfono (Axel, 2026-12-02, lámina
  //    "Switch location · the screen", tarjeta C2) ──
  //
  // La píldora de locación del Home abría una hoja con los nombres. Ahora
  // abre una PANTALLA (fija, como Counts y TripleSeat) con una tarjeta por
  // locación a la que se tiene acceso y lo de HOY hasta el último Sync:
  // Net sales con su "vs usual" (a esta hora), Liquor & wine, Events de
  // TripleSeat si los hay, y la parte de licor y vino con su barra. La de
  // aquí va primero, con su borde verde. Sin Toast (Harvest), una fila
  // que sólo se abre. Tocar una tarjeta abre esa locación (recarga, como
  // antes); ↻ sincroniza esa; "Sync all" donde Done, todas a la vez.
  //
  // Las cuentas son de locaciones-hoy.js (una sola cuenta, la usará
  // también el escritorio). Aquí sólo se pinta. Settings › Locations
  // (crear, archivar) no cambia: esto es sólo para mirar y cambiar.

  const H = () => window.BarStockLocacionesHoy;
  const M = () => window.BarStockMobile;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const usd = (v) => '$' + Math.round(Number(v) || 0).toLocaleString('en-US');
  const pct = (v) => Math.round((Number(v) || 0) * 100) + '%';
  const aqui = () => {
    const L = window.BarStockLocationAccess;
    return (L && L.getActiveLocationName ? L.getActiveLocationName() : '') || (window.BARSTOCK_CONFIG || {}).LOCATION_NAME || '';
  };
  const hora = (iso) => {
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '' : d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' });
  };
  // El logo o las iniciales: la MISMA regla de Settings › Locations.
  function insignia(n) {
    const L = window.BarStockMobileLocations;
    if (L && L.insignia) return L.insignia(n, 'm-lh-logo', 'm-lh-ini');
    return '<span class="m-lh-ini">' + esc(String(n).charAt(0)) + '</span>';
  }

  let _el = null, _locs = null, _datos = {}, _sync = {}, _errSync = {}, _todas = false, _error = '', _gen = 0, _quitarIrse = null;

  // { id, name, toast_restaurant_guid }: lo que espera locaciones-hoy.
  const forma = (l) => ({ id: l.locationId, name: l.name, toast_restaurant_guid: l.toastRestaurantGuid || null });
  const conToast = (l) => !!String(l.toast_restaurant_guid || '').trim();

  async function cargar() {
    const g = ++_gen;
    _error = '';
    try {
      const L = window.BarStockLocationAccess;
      if (!L || !L.getAllowedLocations) throw new Error('The app is not fully loaded yet.');
      const todas = (await L.getAllowedLocations()).map(forma);
      if (g !== _gen) return;
      // La de aquí primero; las demás, en el orden de siempre.
      const a = aqui();
      _locs = todas.filter(l => l.name === a).concat(todas.filter(l => l.name !== a));
    } catch (e) {
      if (g !== _gen) return;
      _error = (e && e.message) || String(e);
      return pintar();
    }
    pintar();
    await Promise.all(_locs.map(l => leerUna(l, g)));
  }
  async function leerUna(l, g) {
    const r = await H().deLocacion(l);
    if (g !== _gen) return;
    _datos[l.id] = r;
    pintar();
  }

  // Sincronizar una: el servidor mira que tengas acceso. La de aquí avisa
  // a la app (toastSalesUpdated), como el Sync de la tarjeta Sold: el Home
  // y el LIVE leen lo nuevo.
  function trasSync(l, r) {
    if (r.ok) delete _errSync[l.id]; else _errSync[l.id] = r.error;
    if (r.ok && l.name === aqui() && window.BarStockEvents && window.BarStockEvents.emit) {
      window.BarStockEvents.emit('toastSalesUpdated', { fecha: (_datos[l.id] || {}).hoy });
    }
  }
  async function sincronizarUna(id) {
    const l = (_locs || []).find(x => x.id === id);
    if (!l || _sync[id]) return;
    const g = _gen;
    _sync[id] = true; pintar();
    const r = await H().sincronizar(l);
    if (g !== _gen) return;
    trasSync(l, r);
    await leerUna(l, g);
    delete _sync[id]; pintar();
  }
  async function sincronizarTodas() {
    if (_todas || !_locs) return;
    const g = _gen;
    const lista = _locs.filter(conToast);
    _todas = true; lista.forEach(l => { _sync[l.id] = true; }); pintar();
    const rs = await H().sincronizarTodas(lista);
    if (g !== _gen) return;
    rs.forEach(r => { const l = lista.find(x => x.id === r.id); if (l) trasSync(l, r); });
    await Promise.all(lista.map(l => leerUna(l, g)));
    _todas = false; lista.forEach(l => { delete _sync[l.id]; }); pintar();
  }

  // ── Pintar ──
  function pildora(v) {
    if (v == null) return '';
    const p = Math.round(v * 100);
    if (p === 0) return '<span class="m-lh-pil eq">= usual</span>';
    return '<span class="m-lh-pil ' + (p > 0 ? 'up' : 'dn') + '">' + (p > 0 ? '↗' : '↘') + Math.abs(p) + '%</span>';
  }
  function cajas(t, ev) {
    const conEv = ev && ev.estado === 'listo' && ev.n > 0;
    const evCaja = conEv
      ? '<div class="m-lh-c ev"><span class="m-lh-k">Events · ' + ev.n + '</span><b>' +
        (ev.contrato > 0 ? usd(ev.contrato) : '—') + '</b><small>≈ in Net sales' +
        (ev.invitados ? ' · ' + ev.invitados + ' guests' : '') + '</small></div>'
      : '';
    return '<div class="m-lh-cajas' + (conEv ? '' : ' dos') + '">' +
      '<div class="m-lh-c"><span class="m-lh-k">Net sales</span><b>' + usd(t.net) + '</b>' + pildora(t.vsUsual) + '</div>' +
      '<div class="m-lh-c liq"><span class="m-lh-k">Liquor &amp; wine</span><b>' + usd(t.licor) + '</b></div>' +
      evCaja + '</div>';
  }
  function parte(t) {
    if (!(t.net > 0)) return '';
    const l = t.licor / t.net, c = t.cerveza / t.net, o = Math.max(0, 1 - l - c);
    const w = (x) => (Math.max(0, x) * 100).toFixed(1) + '%';
    return '<div class="m-lh-lin"><b>' + pct(l) + '</b><span>liquor &amp; wine</span>' +
        (t.usual && t.usual.parteLicor != null ? '<em>usual ' + pct(t.usual.parteLicor) + '</em>' : '') + '</div>' +
      '<div class="m-lh-barra"><i class="liq" style="width:' + w(l) + '"></i><i class="cer" style="width:' + w(c) + '"></i><i class="otr" style="width:' + w(o) + '"></i></div>' +
      '<div class="m-lh-ley"><span class="liq">Liquor &amp; wine ' + pct(l) + '</span><span class="cer">Beer ' + pct(c) + '</span><span class="otr">Food &amp; other ' + pct(o) + '</span></div>';
  }
  function tarjeta(l) {
    const d = _datos[l.id];
    const esAqui = l.name === aqui();
    const t = d && d.toast;
    const girando = !!_sync[l.id];
    const cls = 'm-lh-car' + (esAqui ? ' aqui' : '');
    if (!conToast(l)) {
      return '<div class="' + cls + ' sin" role="button" tabindex="0" data-abrir="' + esc(l.name) + '">' +
        '<div class="m-lh-cab">' + insignia(l.name) + '<span class="m-lh-n"><b>' + esc(l.name) + '</b>' +
        (esAqui ? '<i class="m-lh-aqui">● You are here</i>' : '') + '<small>No Toast here</small></span>' +
        '<i class="ti ti-chevron-right m-lh-go" aria-hidden="true"></i></div></div>';
    }
    let sub, cuerpo = '';
    if (!d) { sub = 'Reading…'; }
    else if (t.estado === 'error') { sub = 'Could not read today'; cuerpo = '<div class="m-lh-mal">' + esc(t.error) + '</div>'; }
    else if (t.estado === 'sinHoy') { sub = 'Not synced today'; cuerpo = '<div class="m-lh-nada">Nothing from Toast yet today.</div>'; }
    else {
      sub = 'Today · ' + (t.cerrado ? 'day closed' : 'synced ' + hora(t.sincronizado));
      cuerpo = cajas(t, d.eventos) + parte(t);
    }
    if (girando) sub = 'Syncing…';
    if (_errSync[l.id]) cuerpo = '<div class="m-lh-mal">Sync failed · ' + esc(_errSync[l.id]) + '</div>' + cuerpo;
    return '<div class="' + cls + '" role="button" tabindex="0" data-abrir="' + esc(l.name) + '">' +
      '<div class="m-lh-cab">' + insignia(l.name) + '<span class="m-lh-n"><b>' + esc(l.name) + '</b>' +
      (esAqui ? '<i class="m-lh-aqui">● You are here</i>' : '') + '<small>' + esc(sub) + '</small></span>' +
      '<button type="button" class="m-lh-sync' + (girando ? ' gira' : '') + '" data-sync="' + esc(l.id) + '" aria-label="Sync ' + esc(l.name) + '"' +
      (girando ? ' disabled' : '') + '><i class="ti ti-refresh" aria-hidden="true"></i></button></div>' + cuerpo + '</div>';
  }
  function pintar() {
    if (!_el) return;
    banda();
    if (_error) { _el.innerHTML = '<div class="m-lh-car"><div class="m-lh-mal">Could not load your locations · ' + esc(_error) + '</div></div>'; return; }
    if (!_locs) { _el.innerHTML = '<div class="m-lh-car"><div class="m-lh-nada">Loading…</div></div>'; return; }
    const n = _locs.filter(conToast).length;
    _el.innerHTML = _locs.map(tarjeta).join('') +
      (n ? '<div class="m-tx-hueco"></div><button type="button" id="lhSync"' + (_todas ? ' disabled' : '') + '>' +
        '<i class="ti ti-refresh" aria-hidden="true"></i> ' + (_todas ? 'Syncing…' : 'Sync all · ' + n + ' location' + (n === 1 ? '' : 's')) + '</button>' : '');
  }
  function banda() {
    const m = M();
    if (!m || !m.enBanda) return;
    m.enBanda('Locations', 'Today, up to each sync');
    if (m.alVolverBanda) m.alVolverBanda(cerrar);
  }

  // Abrir otra locación: lo mismo que hacía la hoja (recargar, porque media
  // app lleva la locación en sus consultas y su caché).
  function abrirLocacion(nombre) {
    if (nombre === aqui()) return cerrar();
    const L = window.BarStockLocationAccess;
    if (!L || !L.setActiveLocationName) return;
    L.setActiveLocationName(nombre);
    window.location.reload();
  }

  function alTocar(ev) {
    if (ev.target.closest('#lhSync')) return sincronizarTodas();
    const s = ev.target.closest('[data-sync]');
    if (s) return sincronizarUna(s.dataset.sync);
    const c = ev.target.closest('[data-abrir]');
    if (c) abrirLocacion(c.dataset.abrir);
  }
  function alTecla(ev) {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    const c = ev.target.closest && ev.target.closest('[data-abrir]');
    if (c && ev.target === c) { ev.preventDefault(); abrirLocacion(c.dataset.abrir); }
  }

  function cerrar() {
    _gen++;
    if (_el) _el.remove();
    _el = null; _locs = null; _datos = {}; _sync = {}; _errSync = {}; _todas = false;
    if (_quitarIrse) { _quitarIrse(); _quitarIrse = null; }
    const m = M();
    if (m && m.salirBanda) m.salirBanda();
    if (m && m.sinPestana) m.sinPestana(false);
  }
  function abrir() {
    if (_el) return;
    const donde = document.getElementById('mScreens') || document.body;
    _el = document.createElement('div');
    _el.className = 'm-lhoy';
    _el.addEventListener('click', alTocar);
    _el.addEventListener('keydown', alTecla);
    donde.appendChild(_el);
    // Cualquier pestaña la cierra y lleva a la suya (como Counts).
    const m = M();
    if (m && m.alIrse) _quitarIrse = m.alIrse(cerrar);
    if (m && m.sinPestana) m.sinPestana(true);
    pintar();
    cargar();
  }

  window.BarStockMobileCambiar = { abrir, cerrar, abierta: () => !!_el,
    _estado: () => ({ locs: _locs, datos: _datos, sync: _sync, errSync: _errSync }) };
})();
