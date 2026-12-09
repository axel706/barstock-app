(() => {
  if (window.BarStockMobileToastHouse) return;
  // ── Settings › Toast › House spirits ─────────────────────────────────
  //
  // Axel, 2026-12-08, lámina "Recipes · three changes", cambio 1 B (junto
  // con la A): "una pantalla con las botellas de la casa, el tequila de la
  // casa, el vodka de la casa y así". Una fila por tipo con su botella;
  // tocarla abre el buscador de siempre (bottle-search) y elegir ES
  // guardar, como en Recipes. Debajo de cada tipo, qué recetas la usan:
  // así se ve qué deja de restarse si se queda vacía (en ámbar, si alguna
  // la usa y no tiene botella). Los datos, en toast-house.js.

  const Hs = () => window.BarStockToastHouse;
  const TR = () => window.BarStockToastRecipes;
  const S = () => window.BarStockBottleSearch;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  let _host = null, _cab = null, _volver = null;
  let _listo = false, _error = '';

  // Las recetas cuyo licor del cliente es de este tipo y no llevan botella
  // propia: las que toman la de la casa.
  function usanCasa(tipo) {
    const out = [];
    for (const R of (TR() ? TR().recetas() : [])) {
      if (R.tipo === 'modifier') continue;
      if (R.lineas.some(l => l.eleccion && l.tipo === tipo && !l.producto)) out.push(R.titulo || R.nombre);
    }
    return out;
  }

  // La botella guardada tiene que seguir en el inventario: un producto
  // renombrado o borrado no se resta de ningún sitio.
  function enInventario(p) {
    const m = (window.state && window.state.master) || [];
    return m.some(r => r && r.item === p);
  }

  function fila(tipo) {
    const p = Hs().botellaDe(tipo);
    const usan = usanCasa(tipo);
    const perdida = p && !enInventario(p);
    const falta = (!p && usan.length) || perdida;
    const sub = perdida ? 'Not in the inventory anymore: choose it again'
      : usan.length ? 'Used by ' + usan.join(', ') : 'No recipe uses it yet';
    const dest = p ? `<span class="m-tl-dest${perdida ? ' vacio' : ''}">${esc(p)}</span>`
      : `<span class="m-tl-dest${falta ? ' vacio' : ' mut'}">Choose a bottle</span>`;
    return `<button type="button" class="m-tl-fila m-rc-fila m-casa-f" data-tipo="${tipo}">
      <span class="m-rc-ing">${esc(Hs().NOMBRE[tipo])}<small>${esc(sub)}</small></span>${dest}<i class="ti ti-chevron-right m-tl-v" aria-hidden="true"></i></button>`;
  }

  function pintar() {
    const host = _host;
    if (!host || !host.isConnected) return;
    const loc = (window.BARSTOCK_CONFIG || {}).LOCATION_NAME || 'this location';
    let cuerpo;
    if (!_listo && !_error) cuerpo = '<div class="m-tw-aviso">Loading the house spirits…</div>';
    else if (!_listo) cuerpo = `<div class="m-tw-aviso mal">Couldn't load the house spirits.<small>${esc(_error)}</small></div>`;
    else {
      cuerpo = `<div class="m-tw-p">When Toast doesn't say which bottle went into a drink (a Margarita, a Bloody Mary), it comes out of the house one at ${esc(loc)}. A recipe can still use its own.</div>` +
        (_error ? `<div class="m-tw-aviso mal">${esc(_error)}</div>` : '') +
        `<div class="m-tl-sec m-rc-card">${Hs().TIPOS.map(fila).join('')}</div>`;
    }
    // Sin `.m-rc`: Recipes repinta cuando la ve (alCambiar), y pisaría
    // esta pantalla.
    host.innerHTML = (_cab ? _cab() : '') + '<div class="m-tw m-casa">' + cuerpo + '</div>';
    if (_volver) _volver();
    host.querySelectorAll('[data-tipo]').forEach(b => { b.onclick = () => elegir(b.dataset.tipo); });
  }

  function elegir(tipo) {
    const d = TR() && TR().datos();
    const productos = (d && d.productos) || ((window.state && window.state.master) || []).map(r => r.item).filter(Boolean);
    const actual = Hs().botellaDe(tipo);
    S().abrir({
      titulo: 'House ' + Hs().NOMBRE[tipo].toLowerCase(),
      sub: 'When Toast doesn\'t say which',
      productos, pista: Hs().NOMBRE[tipo], actual,
      pie: actual ? [{ id: 'quitar', texto: 'No house ' + Hs().NOMBRE[tipo].toLowerCase() }] : [],
      alElegir: (p) => guardar(tipo, p),
      alPie: () => guardar(tipo, null)
    });
  }

  // Primero la nube (toast-house lo hace así); un fallo se dice arriba y
  // la fila se queda como estaba.
  async function guardar(tipo, p) {
    _error = '';
    try {
      await Hs().guardar(tipo, p);
      const t = Hs().NOMBRE[tipo];
      if (window.BarStockToast && window.BarStockToast.show) {
        try { window.BarStockToast.show(p ? 'House ' + t.toLowerCase() + ': ' + p : 'No house ' + t.toLowerCase()); } catch (e) {}
      }
    } catch (e) {
      _error = 'Not saved: ' + String((e && e.message) || e);
    }
    S().cerrar();
    pintar();
  }

  async function montar(host, cab, volver) {
    if (!Hs()) return;
    _host = host; _cab = cab; _volver = volver;
    _listo = false; _error = '';
    pintar();
    // Otra vez de la nube: pudo cambiarse en otro teléfono. Las recetas,
    // para decir quién usa cada una.
    try { await Hs().cargar(true); _listo = true; }
    catch (e) { _error = String((e && e.message) || e); }
    try { if (TR() && (!TR().datos() || TR().datos().estado !== 'listo')) await TR().cargar(); } catch (e) { /* sin "Used by" */ }
    pintar();
  }

  window.BarStockMobileToastHouse = { montar, usanCasa };
})();
