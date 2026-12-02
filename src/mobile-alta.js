// ── Setup en el teléfono (Axel, 2026-12-02, lámina B) ──────────────────
//
// "El teléfono revisa, la computadora escribe". El asistente del
// escritorio (desk-alta.js) tiene siete pasos; en el teléfono teclear
// códigos y precios de 200 productos no tiene sentido, y lo que se hace
// de pie en la barra sí: las zonas, la gente y el primer conteo. Así que
// es UNA pantalla con los siete pasos y cómo va cada uno:
//   · 1 Vendors, 2 Products, 3 Emails y 5 Connections dicen "Computer" y
//     lo que les falta. No se tocan: no son botones (una fila que se toca
//     y no lleva a ningún sitio mentiría).
//   · 4 Zones y 6 People abren su panel de Settings, el mismo de siempre
//     (`BarStockMobileSettings.abrirPanel`), no una copia.
//   · 7 y el botón fijo empiezan el primer conteo, por el mismo camino del
//     escritorio (`BarStockAlta.empezarConteo`).
// Cómo va cada paso sale de `BarStockAlta.resumen()`: las reglas de
// "listo" son las del escritorio, una sola vez.
//
// Se abre sola al abrir la app en una locación sin un conteo cerrado (como
// el escritorio), y "Setup" queda en More hasta que se cierra ese conteo.
(() => {
  if (window.BarStockMobileAlta) return;

  const A = () => window.BarStockAlta;
  const M = () => window.BarStockMobile;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const loc = () => ((window.BARSTOCK_CONFIG || {}).LOCATION_NAME) || '';
  const corto = (n) => String(n || '').replace(/^the\s+/i, '').replace(/\s+tavern$/i, '').trim() || 'this location';

  let _el = null, _r = null, _gen = 0, _quitarIrse = null, _pendiente = false;
  let _decidir;
  const decidido = new Promise(r => { _decidir = r; });

  function puede() {
    const h = document.documentElement.classList;
    return !h.contains('bs-guest') && !h.contains('bs-sin-ajustes_locacion');
  }

  // ── Cómo va cada paso ──
  // tono: ok (verde), am (ámbar: falta algo), gr (nada aún, sin urgencia),
  // ma (no se pudo leer: lo que contestó).
  function filas(r) {
    const err = (x) => x && x.error ? { t: 'Could not read: ' + x.error, tono: 'ma' } : null;
    const v = r.vendores, p = r.productos, c = r.correos, z = r.zonas, x = r.conexiones, g = r.gente, k = r.conteo || {};
    const nCon = x && !x.error ? ['toast', 'me'].filter(n => x[n] === 'si').length : 0;
    return [
      { n: 1, t: 'Vendors', donde: 'pc', e: err(v) || (!v.total ? { t: 'None yet', tono: 'gr' }
        : { t: `${v.listos} of ${v.total} ready`, tono: v.listos === v.total ? 'ok' : 'am' }) },
      { n: 2, t: 'Products', donde: 'pc', e: err(p) || (!p.total ? { t: 'None yet', tono: 'am' }
        : p.listos === p.total ? { t: `${p.total} ready`, tono: 'ok' }
        : { t: `${p.total} · ${p.total - p.listos} missing something`, tono: 'am' }) },
      { n: 3, t: 'Emails', donde: 'pc', e: err(c) || (c.listo ? { t: 'Ready', tono: 'ok' } : { t: 'Who signs or where replies go missing', tono: 'am' }) },
      { n: 4, t: 'Zones', opc: true, ir: 'zones', e: err(z) || (z.total ? { t: `${z.total} zone${z.total === 1 ? '' : 's'}`, tono: 'ok' } : { t: 'None yet', tono: 'gr' }) },
      { n: 5, t: 'Connections', donde: 'pc', e: err(x) || { t: `${nCon} of 2 connected${x.ts ? (x.tsHoja ? ' · TripleSeat ready' : ' · TripleSeat needs its sheet') : ''}`, tono: nCon === 2 ? 'ok' : 'am' } },
      { n: 6, t: 'People', opc: true, ir: 'bartenders', e: err(g) || { t: g.total ? `${g.total} at ${corto(loc())}` : 'Nobody yet', tono: g.total ? 'ok' : 'gr' } },
      { n: 7, t: 'First count', ir: 'contar', e: k.contando ? { t: 'A count is open', tono: 'am' } : { t: 'Not started', tono: 'gr' } }
    ];
  }

  function pintar() {
    if (!_el) return;
    banda();
    if (!_r) { _el.innerHTML = '<div class="m-alta-car"><span class="gr">Reading…</span></div>'; return; }
    const fs = filas(_r);
    const prod = _r.productos && !_r.productos.error ? _r.productos.total : 0;
    const contando = !!(_r.conteo && _r.conteo.contando);
    _el.innerHTML = `
      <p class="m-alta-exp">Typing-heavy steps are done on the computer, in Setup. Zones, people and the first count, right here.</p>
      <div class="m-alta-car">
        ${fs.map(f => {
          const cuerpo = `<span class="m-alta-tx"><b>${f.n} ${esc(f.t)}</b>${f.opc ? ' <span class="gr">optional</span>' : ''}<br><span class="${f.e.tono}">${f.e.tono === 'ma' ? '!' : f.e.tono === 'gr' ? '○' : '●'} ${esc(f.e.t)}</span></span>`;
          return f.ir
            ? `<button type="button" class="m-alta-f" data-ir="${f.ir}">${cuerpo}<i class="ti ti-chevron-right" aria-hidden="true"></i></button>`
            : `<div class="m-alta-f">${cuerpo}<span class="m-alta-pc">Computer</span></div>`;
        }).join('')}
      </div>
      ${!prod ? '<p class="m-alta-exp">The count goes product by product: add the products on the computer first.</p>' : ''}
      <div class="m-tx-hueco"></div>
      <button type="button" id="maGo"${prod ? '' : ' disabled'}>${contando ? 'Continue the count' : 'Start the first count'}</button>`;
  }

  function banda() {
    const m = M();
    if (!m || !m.enBanda) return;
    const fs = _r ? filas(_r).filter(f => f.donde === 'pc') : [];
    m.enBanda('Setup ' + corto(loc()), _r ? `On the computer: ${fs.filter(f => f.e.tono === 'ok').length} of ${fs.length} ready` : '');
    if (m.alVolverBanda) m.alVolverBanda(cerrar);
  }

  async function cargar() {
    const g = ++_gen;
    _r = null; pintar();
    let r;
    try { r = await A().resumen(); } catch (e) { r = { error: String((e && e.message) || e) }; }
    if (g !== _gen) return;
    _r = r; pintar();
  }

  async function contar() {
    cerrar();
    try { await A().empezarConteo(); } catch (e) {
      abrir();
      const t = window.BarStockToast;
      if (t && t.show) t.show('Could not start the cycle: ' + ((e && e.message) || e));
    }
  }

  function alTocar(ev) {
    const b = ev.target.closest('[data-ir], #maGo');
    if (!b || b.disabled) return;
    const ir = b.id === 'maGo' ? 'contar' : b.dataset.ir;
    if (ir === 'contar') return contar();
    // Al panel de Settings: esta pantalla se cierra (es una pantalla de
    // encima) y vuelve con "Setup" de More.
    cerrar();
    const S = window.BarStockMobileSettings;
    if (S && S.abrirPanel) S.abrirPanel(ir);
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
    if (_el || !A() || !puede()) return false;
    const donde = document.getElementById('mScreens') || document.body;
    _el = document.createElement('div');
    _el.className = 'm-alta';
    _el.addEventListener('click', alTocar);
    donde.appendChild(_el);
    // Cualquier pestaña la cierra y lleva a la suya (como Counts).
    const m = M();
    if (m && m.alIrse) _quitarIrse = m.alIrse(cerrar);
    if (m && m.sinPestana) m.sinPestana(true);
    cargar();
    return true;
  }

  // "Setup" en More, sólo mientras la locación es nueva.
  function marcarMas() {
    const b = document.getElementById('mMoreAlta');
    if (b) b.hidden = !_pendiente;
  }

  // Cerrar el primer conteo termina el alta: "Setup" se va de More y la
  // pantalla se cierra, sin recargar.
  async function comprobarFin() {
    if (!_pendiente) return;
    let hay = false;
    try { hay = await A().hayConteo(); } catch (e) { return; }
    if (!hay) return;
    _pendiente = false;
    marcarMas();
    cerrar();
  }

  // Al abrir la app, en el teléfono: una locación sin un conteo cerrado
  // abre Setup. Si no se puede saber, no se abre (no se da por nueva a
  // ciegas). `decidido` le dice a la bienvenida de antes (onboarding.js)
  // si este se encarga: pedía lo mismo y salía encima.
  const telefono = () => !!(window.matchMedia && !window.matchMedia('(min-width: 641px)').matches);
  async function arrancar() {
    if (!document.body.classList.contains('m-shell') || !telefono() || !A() || !puede()) return _decidir(false);
    let hay;
    try { hay = await A().hayConteo(); } catch (e) { console.warn('[alta]', e); return _decidir(false); }
    if (hay) return _decidir(false);
    _pendiente = true;
    marcarMas();
    if (window.BarStockEvents && window.BarStockEvents.on) window.BarStockEvents.on('inventoryUpdated', comprobarFin);
    _decidir(abrir());
  }
  function esperar(n) {
    if (!telefono()) return _decidir(false);
    // El armazón pone .m-shell al montar; la locación llega con la sesión.
    if (!document.body.classList.contains('m-shell') || !loc()) {
      if (n < 60) setTimeout(() => esperar(n + 1), 100);
      else _decidir(false);
      return;
    }
    arrancar();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(() => esperar(0), 0));
  else setTimeout(() => esperar(0), 0);

  window.BarStockMobileAlta = { abrir, cerrar, abierta: () => !!_el, pendiente: () => _pendiente, decidido, arrancar,
    _comprobarFin: comprobarFin, _estado: () => ({ r: _r }) };
})();
