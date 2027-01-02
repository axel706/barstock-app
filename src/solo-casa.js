(() => {
  if (window.BarStockSoloCasa) return;

  // ── En una pantalla grande, quien sólo tiene HouStock ────────────────
  //
  // HouStock vive en el teléfono: no hay lado de escritorio. A esta cuenta
  // (acceso.js) el escritorio le saldría con el bar vacío, así que en vez de
  // eso se dice dónde está lo suyo, con salida a las locaciones en las que
  // sí tiene BarStock. En el teléfono, nada de esto se monta.
  const A = () => window.BarStockAcceso;
  const M = () => window.BarStockMobile;
  const LA = () => window.BarStockLocationAccess;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let _el = null;

  function quitar() { if (_el) { _el.remove(); _el = null; } }
  async function pintar() {
    const va = !!A() && A().solo() && !(M() && M().montado && M().montado());
    if (!va) return quitar();
    if (_el) return;
    const aqui = LA() && LA().getActiveLocationName ? LA().getActiveLocationName() : '';
    _el = document.createElement('div');
    _el.id = 'soloCasa';
    _el.setAttribute('role', 'main');
    _el.innerHTML = '<div class="sca-caja"><div class="brand-logo-type sca-logo marca-hou">Hou<b class="bs-stock">Stock</b><span class="brand-logo-dot"></span><span class="brand-logo-pro">PRO</span></div>' +
      '<h1>HouStock is on your phone</h1><p>Your account opens HouStock' + (aqui ? ' in ' + esc(aqui) : '') + ', and it’s made for the phone. Open this same address there and sign in the same way.</p>' +
      '<div class="sca-locs"></div><button type="button" class="sca-salir">Log out</button></div>';
    document.body.appendChild(_el);
    _el.querySelector('.sca-salir').onclick = () => { const b = document.getElementById('authLogoutBtn'); if (b) b.click(); };
    try {
      const ls = (await LA().getAllowedLocations()).filter(l => l.bar !== false && l.name !== aqui);
      if (!_el || !ls.length) return;
      const caja = _el.querySelector('.sca-locs');
      caja.innerHTML = ls.map(l => '<button type="button" data-loc="' + esc(l.name) + '">Open BarStock in ' + esc(l.name) + '</button>').join('');
      caja.querySelectorAll('button').forEach(b => { b.onclick = () => { LA().setActiveLocationName(b.dataset.loc); window.location.reload(); }; });
    } catch (e) { /* sin la lista, queda el aviso y la salida */ }
  }
  function montar() {
    pintar();
    // Girar una tableta o ensanchar la ventana cambia de armazón.
    window.addEventListener('resize', pintar, { passive: true });
    if (A()) A().alCambiar(pintar);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar); else montar();

  window.BarStockSoloCasa = { pintar };
})();
