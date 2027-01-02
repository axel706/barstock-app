(() => {
  if (window.BarStockMobileGroceriesUse) return;

  // ── Groceries: lo que se usa ─────────────────────────────────────────
  //
  // Lámina "Inventario sin alcohol" (Axel, 2027-01-01), fase 4: la lista
  // de lo que más se usa y, por producto, semana a semana. La cuenta, en
  // groceries-use.js. Todo número dice "a week": es lo que eligió para
  // Trends (2026-12-25, opción C).

  // De qué categoría se habla: la elegida en HouStock, y en el bar siempre
  // Groceries (house-categorias.js). Lo que espera a la nube se queda con
  // la suya en una variable: mientras tanto se puede elegir otra.
  const B = () => window.BarStockCategorias;
  const MC = () => window.BarStockMobileCategorias;
  const de = (k, w) => () => (B() ? B().actual()[k]() : window[w]);
  const cat = () => (B() ? B().actual() : { k: 'groceries', n: 'Groceries' });
  const U = de('u', 'BarStockGroceriesUse');
  const C = de('c', 'BarStockGroceriesCount');
  const G = de('g', 'BarStockGroceries');
  const M = () => window.BarStockMobile;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const n2 = (n) => String(Math.round(Number(n) * 100) / 100);
  const NY = { timeZone: 'America/New_York', month: 'short', day: 'numeric' };
  const dia = (t) => new Intl.DateTimeFormat('en-US', NY).format(new Date(t));

  // _volver: quién abrió la página de un producto.
  let _host = null, _id = '', _sube = false, _volver = null;
  const alaVista = () => !!(_host && _host.classList.contains('on'));
  const banda = (t, s, atras) => { const m = M(); if (!m || !m.enBanda) return; m.enBanda(t, s); if (m.alVolverBanda) m.alVolverBanda(atras); };
  const arriba = () => { const s = _host.closest('.m-screens'); if (s) s.scrollTop = 0; if (window.scrollTo) window.scrollTo(0, 0); };
  // En HouStock se entra por More, o desde un producto.
  const casa = () => { const L = window.BarStockLado; return !!L && L.actual() === 'house'; };
  const atras = () => { if (!_id) return M().ir(casa() ? 'more' : 'groceries'); const v = _volver; _id = ''; _volver = null; if (v) v(); else { _host._html = ''; arriba(); pintar(); } };
  function poner(html) { if (_host._html === html) return false; _host._html = html; _host.innerHTML = html; return true; }
  const semana = (i, n) => { const u = G().unidadDe(i.unit, n); return (u ? u + ' ' : '') + 'a week'; };

  function lista() {
    const tabs = casa() && MC() ? MC().pestanas() : '';
    banda('Usage', tabs ? '' : cat().n, atras);
    const L = U().usados(), S = L.filter(x => x.r.sube);
    if (!S.length) _sube = false;
    const ver = _sube ? S : L;
    if (!poner(tabs + (S.length ? '<div class="m-sx-tabs m-gc-tabs" style="margin:0 0 10px"><button type="button" class="' + (_sube ? '' : 'on') + '" data-t="">Most used</button><button type="button" class="' + (_sube ? 'on' : '') + '" data-t="1">Rising ' + S.length + '</button></div>' : '') +
      (ver.length ? ver.map(({ i, r }) => { const h = C().ultimo(i.id);
        return '<button type="button" class="m-cnt-lc m-gc-us" data-i="' + esc(i.id) + '"><span><b>' + esc(G().nombreDe(i)) + '</b><small>' + esc([h ? n2(h.q) + ' on hand' : '', i.section].filter(Boolean).join(' · ')) +
          (r.sube ? ' · <em>rising, was ' + U().num(r.antes) + '</em>' : '') + '</small></span><span class="m-gc-wk' + (r.sube ? ' up' : '') + '"><b>' + U().num(r.porSemana) + '</b>' + semana(i, r.porSemana) + '</span></button>'; }).join('')
        : '<div class="m-nada"><span class="m-nada-i"><i class="ti ti-trending-up" aria-hidden="true"></i></span><b>No use yet</b><small>It takes two counts of the same product to know what was used in between.</small></div>'))) return;
    if (tabs) MC().atar(_host);
    _host.querySelectorAll('[data-t]').forEach(b => { b.onclick = () => { _sube = !!b.dataset.t; lista(); }; });
    _host.querySelectorAll('[data-i]').forEach(b => { b.onclick = () => { _id = b.dataset.i; _volver = null; _host._html = ''; arriba(); pintar(); }; });
  }

  function una() {
    const i = G().estado().items.find(x => x.id === _id);
    if (!i) { _id = ''; return lista(); }
    banda(G().nombreDe(i), i.section, atras);
    const r = U().ritmo(_id), P = U().periodos(_id);
    const S = r ? r.semanas.slice(-6) : [], max = Math.max(1, ...S.map(x => x.uso));
    const raro = P.some(p => p.sobra), vac = P.some(p => p.vacio);
    if (!poner('<div class="m-cnt-car" style="margin-top:0"><div class="m-cnt-k">Uses</div><div class="m-cnt-big">' + (r ? 'About ' + U().num(r.porSemana) + ' ' + semana(i, r.porSemana) : 'Not known yet') + '</div>' +
        (r && r.sube ? '<div class="m-tr-ojo m-gc-sube"><i class="ti ti-trending-up" aria-hidden="true"></i><span>Rising two weeks in a row. It was about ' + U().num(r.antes) + ' a week before.</span></div>' : '') +
        // Una sola barra no compara nada.
        (S.length > 1 ? '<div class="m-gc-bar">' + S.map((x, k) => '<div><b>' + n2(x.uso) + '</b><i class="' + (r.sube && k >= S.length - 2 ? 'on' : '') + '" style="height:' + Math.max(3, Math.round(x.uso / max * 75)) + 'px"></i><small>' + dia(x.conteo.closedAt) + '</small></div>').join('') + '</div>' : '') + '</div>' +
      (P.length ? '<div class="m-cnt-car"><div class="m-gc-f cuatro h"><b>Count by count</b><span>Had</span><span>In</span><span>Now</span><span>Used</span></div>' +
        P.map(p => '<div class="m-gc-f cuatro"><b>' + dia(p.conteo.closedAt) + '</b>' + celdas(p) + '</div>').join('') + '</div>' : '') +
      (raro ? '<div class="m-gc-nt">' + RARO + '</div>' : '') + (vac ? '<div class="m-gc-nt">It was out the whole time in the weeks with a dash, so there is no use to go by.</div>' : ''))) return;
  }

  // Las cuatro cifras de un renglón: aquí y en el conteo cerrado. La
  // explicación del "?", también la misma.
  const RARO = '? means more was found than there could be: something came in that nobody wrote down, or the count before was off.';
  const celdas = (p) => '<span>' + n2(p.habia) + '</span><span class="' + (p.entro ? 'p' : '') + '">' + (p.entro ? '+' + n2(p.entro) : '·') + '</span><span class="' + (p.hay === 0 ? 'o' : 'v') + '">' + n2(p.hay) + '</span><span class="u">' + (p.uso != null ? n2(p.uso) : p.sobra ? '?' : '–') + '</span>';

  const pintar = () => { if (_host) { if (_id) una(); else lista(); } };

  // `vuelve`: adónde va el atrás. Sin él, a la lista de Usage.
  function abrir(id, vuelve) { _id = id || ''; _volver = vuelve || null; M().ir('groceries-use'); }

  function registrar() {
    if (!M() || !G() || !C() || !U()) return;
    const cambio = () => { if (alaVista()) pintar(); };
    ['Count', '', 'Order'].map(x => window['BarStockGroceries' + x]).forEach(x => { if (x) x.alCambiar(cambio); });
    if (B()) B().alCambiar(cambio);
    M().register({
      id: 'groceries-use', icon: 'ti-trending-up', label: 'Groceries usage', tab: false, lado: 'house', houEn: () => (_volver ? 'groceries-list' : 'more'),
      mount(h) { _host = h; h.classList.add('m-gc'); },
      show(h) { _host = h; h._html = ''; pintar(); C().cargar(); if (window.BarStockGroceriesOrder) window.BarStockGroceriesOrder.cargar(); if (casa() && B()) B().cargar(); },
      atras(h, hacerlo) { if (hacerlo) atras(); return true; }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', registrar);
  else registrar();

  window.BarStockMobileGroceriesUse = { abrir, celdas, RARO };
})();
