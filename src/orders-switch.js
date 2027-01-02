(() => {
  if (window.BarStockOrdersSwitch) return;

  // ── El switch de Orders, por locación ────────────────────────────────
  //
  // Axel, 2027-01-01: quien pide en The Jockey "se rehusa a usar la
  // funcion de la app, asi que basicamente la quiere para inventario nada
  // mas", y "si en algun momento prendemos el switch de orders todo sigue
  // normal". Así que apagarlo sólo ESCONDE: no borra, no cambia pares ni
  // conteos, y lo que aprende la app (usos, Pour·IQ) sigue aprendiendo.
  //
  // Vive en location_settings.orders_enabled (migración 075). Sin la
  // columna, sin fila o sin saber todavía, está ENCENDIDO: Crown y W&B no
  // pueden perder sus órdenes por una lectura que falló.
  //
  // Quién lo mira:
  //   · guest.js: puede('ordenes') y puede('avisar_bajo') dicen que no con
  //     esto apagado, y con eso se van los botones de pedir de toda la app.
  //     Transfers y Groceries preguntan por la PERSONA (dePersona): no son
  //     órdenes del bar.
  //   · La clase `bs-orders-off` en <html>: lo que se esconde sin más
  //     (styles/orders-off.css).
  //   · mobile-orders, desk-orders, mobile-home, count-finish y quien
  //     necesite decir otra cosa, con apagado().

  const cfg = () => window.BARSTOCK_CONFIG || {};
  const locacion = () => cfg().LOCATION_NAME || '';
  const clave = (loc) => 'bs_orders_off_' + loc;

  // `hay`: la nube contestó y la columna existe (si no, no sale el switch).
  let E = null, _cargando = null, _cuando = 0, _error = '';
  function estado() {
    const loc = locacion();
    if (!E || E.loc !== loc) {
      // La copia de este teléfono: que al abrir no aparezca Orders un
      // instante y se vaya.
      let off = false;
      try { off = localStorage.getItem(clave(loc)) === '1'; } catch (e) {}
      E = { loc, apagado: off, hay: false };
      _cargando = null; _cuando = 0;
    }
    return E;
  }
  const apagado = () => estado().apagado;

  const _oyentes = new Set();
  const alCambiar = (fn) => { _oyentes.add(fn); return () => _oyentes.delete(fn); };

  function marcar() {
    try { document.documentElement.classList.toggle('bs-orders-off', apagado()); } catch (e) {}
  }
  function poner_(off) {
    const e = estado(), cambia = e.apagado !== off;
    e.apagado = off;
    try { if (off) localStorage.setItem(clave(e.loc), '1'); else localStorage.removeItem(clave(e.loc)); } catch (x) {}
    marcar();
    if (cambia) _oyentes.forEach(f => { try { f(off); } catch (x) { console.warn('[orders switch]', x); } });
  }

  async function idLocacion(loc) {
    const f = await window.BarStockRest.leerTodo('locations?account_id=eq.' + encodeURIComponent(cfg().ACCOUNT_ID || 'wjm-hospitality') +
      '&name=eq.' + encodeURIComponent(loc) + '&select=id&order=id.asc');
    if (!f.length) throw new Error('Location not found: ' + loc);
    return f[0].id;
  }

  // Lo llaman el Home y la barra del escritorio en cada pintado: una
  // lectura cada 5 minutos, o al momento con `fuerza` (al abrir Settings).
  const CADA = 5 * 60 * 1000;
  function cargar(fuerza) {
    const e = estado();
    if (_cargando) return _cargando;
    if (!fuerza && _cuando && Date.now() - _cuando < CADA) return Promise.resolve(e);
    if (!e.loc || !cfg().SUPABASE_URL || !window.BarStockRest) return Promise.resolve(e);
    _cuando = Date.now();
    const p = (async () => {
      try {
        const id = await idLocacion(e.loc);
        const f = await window.BarStockRest.leerTodo('location_settings?location_id=eq.' + id + '&select=orders_enabled&order=location_id.asc');
        if (e !== E) return E;             // se cambió de locación mientras tanto
        e.hay = true;
        poner_(!!f[0] && f[0].orders_enabled === false);
      } catch (err) {
        // Sin la columna todavía: como siempre. Cualquier otro fallo (sin
        // señal, sin sesión) se queda con lo que este teléfono sabía.
        const t = String((err && err.message) || err);
        if (e === E && /orders_enabled/.test(t)) { e.hay = false; poner_(false); }
        else if (e === E) console.warn('[orders switch] no se pudo leer:', t);
      }
      return e;
    })().finally(() => { if (_cargando === p) _cargando = null; });
    _cargando = p;
    return p;
  }

  // Encender o apagar, para todos los teléfonos de la locación. Sólo
  // cambia aquí cuando la base dice que lo guardó: con cero filas de
  // vuelta no se guardó nada.
  async function encender(on) {
    const e = estado(), c = cfg();
    const id = await idLocacion(e.loc);
    const r = await fetch(c.SUPABASE_URL + '/rest/v1/location_settings?on_conflict=location_id', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: c.SUPABASE_KEY, Authorization: 'Bearer ' + c.SUPABASE_KEY,
        Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify([{ location_id: id, orders_enabled: !!on, updated_at: new Date().toISOString() }])
    });
    const t = await r.text();
    let f = null;
    try { f = t ? JSON.parse(t) : null; } catch (x) {}
    if (!r.ok) throw new Error((f && f.message) || t || 'Error ' + r.status);
    if (!Array.isArray(f) || !f[0] || f[0].orders_enabled !== !!on) throw new Error('The cloud did not save it.');
    if (e === E) { e.hay = true; _cuando = Date.now(); poner_(!on); }
  }

  // ── Su fila en Settings › Orders and email ───────────────────────────
  // No abre nada, se prende aquí mismo, como la de Groceries. Sólo quien
  // cambia los ajustes de la locación.
  const puedeCambiar = () => { const g = window.BarStockGuest; return !g || !g.puede || g.puede('ajustes_locacion'); };
  function filaAjustes() {
    const e = estado();
    if (!e.hay || !puedeCambiar()) return '';
    const on = !e.apagado, esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    return '<div class="m-item m-set-ps-fila" id="osFila"><i class="ti ti-shopping-cart" aria-hidden="true"></i>' +
      '<span class="m-item-t">Orders<small>' + esc(_error || (on ? 'Order from the app, on every device here.'
        : 'Hidden on every device here. Inventory has the order sheet.')) + '</small></span>' +
      '<button type="button" class="m-pp-sw' + (on ? ' on' : '') + '" id="osSw" role="switch" aria-checked="' + on + '" aria-label="Orders"><i></i></button></div>';
  }
  function atarAjustes(host, pintar) {
    const b = host.querySelector('#osSw');
    if (!b) return;
    b.onclick = async () => {
      b.disabled = true; _error = '';
      try { await encender(apagado()); }
      catch (e) { _error = 'Could not save it. ' + ((e && e.message) || e); }
      pintar();
    };
  }

  marcar();
  window.BarStockOrdersSwitch = { apagado, estado, cargar, encender, alCambiar, filaAjustes, atarAjustes };
})();
