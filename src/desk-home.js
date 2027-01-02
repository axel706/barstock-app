(() => {
  if (window.BarStockDeskHome) return;

  // ── El Home del escritorio (Axel, 2026-11-25, lámina H1) ─────────────
  //
  // El saludo no va aquí: vive en la barra de arriba (desk-shell.js),
  // en todas las pantallas.
  //
  // "Lo de ahora primero", con las cuatro cifras como PRIMERA fila (Axel
  // lo corrigió sobre la lámina): On the shelf, Sold, Spent this cycle y
  // Live vs count. Debajo, ancha, la tarjeta que la semana pone primero
  // (la regla de home-orden: el conteo, las órdenes o Running out) con el
  // transfer por confirmar al lado; después las demás tarjetas y las
  // ventas de Toast; y al final los reportes de la portada de antes.
  //
  // Los DATOS son los del Home del teléfono (BarStockMobileHome.datos():
  // las mismas tarjetas, las mismas cifras ya decididas); aquí sólo se
  // pinta. Dos Homes calculando por su lado acabarían diciendo cosas
  // distintas del mismo bar, que es el fallo que más ha mordido aquí.
  //
  // Lo que el escritorio aún no tiene no se ofrece: un botón que lleva a
  // una pantalla que no existe es una afordancia que miente. Por eso:
  //   · Running out sale sin "See them" ni "To buy" (la revisión y la
  //     lista son la sección Running out, que llega en su paso).
  //   · "Choose yours" / "Change" de un transfer (abren el buscador del
  //     teléfono) no salen: se dice que se elige en el teléfono.
  //   · El icono de "Cycle detail" (la pantalla del ciclo) no sale.
  //   · Spent this cycle va sin botón (su hoja es del teléfono).
  // Cuando cada cosa exista aquí, su botón vuelve.

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => '$' + Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-US');

  let _host = null, _cards = [], _diag = undefined, _pidiendoDiag = false;

  function MH() { return window.BarStockMobileHome; }

  // Se ve sólo en el armazón del escritorio y sin sección abierta.
  //
  // El ancho se pregunta con matchMedia, no con window.innerWidth
  // (2026-12-10): innerWidth obliga al navegador a calcular la página
  // entera si hay algo pendiente de maquetar, y esto se llama en el
  // TELÉFONO en cada cambio del Home y en cada cambio de pestaña (el
  // armazón del escritorio también vive ahí, escondido). Medido con el
  // procesador frenado 4×: ~200 ms al arrancar y 13–50 ms por toque, para
  // contestar "no". La consulta de medios sólo mira el tamaño de la
  // ventana. Y va PRIMERO: en el teléfono no hace falta mirar nada más.
  const ANCHO = window.matchMedia ? window.matchMedia('(min-width: 641px)') : null;
  function visible() {
    if (ANCHO ? !ANCHO.matches : !(window.innerWidth > 640)) return false;
    const wrap = document.querySelector('.wrap');
    return !!(_host && document.body.classList.contains('dk') && wrap &&
      !wrap.classList.contains('bs-focus-mode'));
  }

  // ── Live vs count: el último ciclo cerrado ──────────────────────────
  //
  // Lo dice live-diagnostico (la misma lectura del correo del lunes y de
  // Finish count): lo que se alejó del LIVE, en dinero, por debajo y por
  // encima. Se lee una vez por pintado de la app; el ciclo cerrado no
  // cambia en el día.
  function leerDiag() {
    const LD = window.BarStockLiveDiag;
    if (_pidiendoDiag || _diag !== undefined || !LD || !LD.semana) return;
    _pidiendoDiag = true;
    const desde = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);
    LD.semana(desde)
      .then(d => { _diag = d || { hay: false }; })
      .catch(e => { _diag = { error: String((e && e.message) || e) }; })
      .then(() => { _pidiendoDiag = false; pintar(); });
  }

  // Sin "Money" (Axel, 2026-12-03, lámina A: botellas en vez de dólares),
  // lo que se alejó en botellas. La regla, la de mobile-home.
  function veDinero() {
    const g = window.BarStockGuest;
    return !g || !g.puede || g.puede('ver_dinero');
  }
  const btl = (x) => (Math.round((Number(x) || 0) * 10) / 10).toLocaleString('en-US') + ' btl';

  function cifraDiag() {
    const d = _diag;
    const din = veDinero();
    const cant = (x, b) => din ? money(x) : btl(b);
    if (d === undefined) return { id: 'diag', k: 'Live vs count', v: '<span class="dkh-esq"></span>', d: 'Loading', s: '' };
    // Un fallo se dice con lo que pasó, no se disfraza de "nada".
    if (d.error) return { id: 'diag', k: 'Live vs count', v: '—', d: 'Could not read: ' + esc(d.error), tono: 'am' };
    if (!d.hay) return { id: 'diag', k: 'Live vs count', v: '—', d: 'No closed cycle yet' };
    if (d.invalido) return { id: 'diag', k: 'Live vs count', v: '—', d: 'Last cycle too short to compare' };
    const fin = d.fin ? new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' })
      .format(new Date(d.fin + 'T12:00:00Z')) : '';
    if (!d.total) return { id: 'diag', k: 'Live vs count', s: 'cycle to ' + esc(fin), v: din ? '$0' : '0 btl', d: 'Everything close to Live' };
    // Con dinero, el signo lo decide lo que faltó en dinero; sin él, en
    // botellas (un faltante sin precio no suma dólares, sí botellas).
    const falta = din ? d.corto > 0 : d.cortoB > 0;
    const sobra = din ? d.sobra > 0 : d.sobraB > 0;
    return {
      id: 'diag', k: 'Live vs count', s: 'cycle to ' + esc(fin) + (d.provisional ? ' · provisional' : ''),
      tono: falta ? 'am' : '',
      v: (falta ? '−' + cant(d.corto, d.cortoB) : '+' + cant(d.sobra, d.sobraB)),
      d: d.total + ' far off' + (falta && sobra ? ' · +' + cant(d.sobra, d.sobraB) + ' more' : '')
    };
  }

  // ── Spent this cycle (Axel, 2026-11-25, lámina "Spent this cycle", A) ──
  //
  // Como en el teléfono: UN botón. Sync, o Review en ámbar con algo que
  // arreglar, o "MarginEdge" sin conectar. Mientras sincroniza, la barra
  // de avance y "3 of 12 invoices…" con el botón girando y apagado; si
  // falla, ámbar, "Sync failed", lo que dijo y Retry. El Sync es el del
  // teléfono (mobile-home.sincronizarGasto): el avance y el error llegan
  // como dato por alSync, y sólo se repinta esta cifra.
  let _oGasto = null;
  function htmlGasto(o) {
    const M = MH();
    const G = M && M.estadoGasto ? M.estadoGasto() : null;
    const cargando = /m-cf-esq/.test(String(o.v));
    let tono = o.tono || '', s = o.s || '', sTono = o.sTono || '', d = o.d, btn = '', que = '', barra = '';
    if (G && G.sincronizando) {
      const a = G.avance || {};
      d = !a.pedidos ? 'Looking for invoices…'
        : a.hechos ? a.hechos + ' of ' + a.pedidos + ' invoices…'
        : a.pedidos + (a.pedidos === 1 ? ' invoice found…' : ' invoices found…');
      const parte = a.pedidos ? Math.max(4, Math.min(100, (a.hechos || 0) / a.pedidos * 100)) : 0;
      barra = `<span class="dkh-gbar${a.pedidos ? '' : ' sin'}"><i style="width:${parte.toFixed(0)}%"></i></span>`;
      btn = '<span class="dkh-gira"></span> Syncing';
      que = 'nada';
    } else if (G && G.error) {
      // "Sync failed" va al principio de la línea, no en la cabecera: ahí,
      // junto al logo y el título, se cortaba en "Sy…". Y la línea puede
      // ocupar dos renglones: lo que dijo MarginEdge se lee entero.
      tono = 'err';
      d = '<b class="m-cf-err">Sync failed</b> · ' + esc(G.error);
      btn = '<i class="ti ti-refresh" aria-hidden="true"></i> Retry'; que = 'sync';
    } else if (cargando) {
      que = '';
    } else if (o.btn === 'Review') {
      btn = 'Review'; que = 'review';
    } else if (o.btn === 'MarginEdge') {
      btn = 'MarginEdge'; que = 'conectar';
    } else {
      d = o.d + (G && G.hace ? ' · synced ' + esc(G.hace) : '');
      btn = '<i class="ti ti-refresh" aria-hidden="true"></i> Sync'; que = 'sync';
    }
    return `
      <div class="dkh-cf dkh-gasto${tono ? ' dkh-' + esc(tono) : ''}" data-cifra="gasto">
        <div class="dkh-cf-k"><span>${o.logo || ''}${o.k}</span>${s ? `<i class="${esc(sTono)}">${s}</i>` : ''}</div>
        <b class="dkh-cf-v">${o.v}</b>
        ${barra}
        <div class="dkh-cf-d"><span>${d}</span>${btn ? `<button type="button" class="dkh-cf-b${que === 'review' ? ' dkh-am' : ''}" data-gasto="${que}"${que === 'nada' ? ' disabled' : ''}>${btn}</button>` : ''}</div>
      </div>`;
  }

  // El avance del Sync repinta SÓLO esta cifra (y la ventana, si está
  // abierta): rehacer el Home entero en cada tanda de facturas es mucho.
  function pintarGasto() {
    if (_oGasto && _host) {
      const viejo = _host.querySelector('[data-cifra="gasto"]');
      if (viejo) {
        const t = document.createElement('div');
        t.innerHTML = htmlGasto(_oGasto).trim();
        viejo.replaceWith(t.firstElementChild);
        engancharGasto();
      }
    }
    if (_ventana) pintarVentana();
  }

  function sincronizar() {
    const M = MH();
    if (M && M.sincronizarGasto) M.sincronizarGasto();
  }

  // A Settings, al panel que se pide: 'meMatch' (Match products, las
  // líneas sin botella), 'mePurchases' (What came in, con su "Update N
  // prices") o 'integrations' (la conexión de MarginEdge).
  function irAjustes(panel) {
    cerrarVentana();
    if (typeof window.openSettingsModal === 'function') window.openSettingsModal();
    if (typeof window.showSettingsPanel === 'function') window.showSettingsPanel(panel);
  }

  function engancharGasto() {
    const b = _host && _host.querySelector('[data-gasto]');
    if (!b) return;
    const que = b.dataset.gasto;
    b.onclick = () => {
      if (que === 'sync') sincronizar();
      else if (que === 'review') abrirVentana();
      else if (que === 'conectar') irAjustes('integrations');
    };
  }

  // ── La ventana de Review: lo de la hoja del teléfono ────────────────
  let _ventana = null;
  function abrirVentana() {
    cerrarVentana();
    _vista = 'resumen';
    _ventana = document.createElement('div');
    _ventana.id = 'dkGasto';
    _ventana.innerHTML = '<div class="dkg-bg"></div><div class="dkg-box" role="dialog" aria-modal="true" aria-label="Spent this cycle"></div>';
    document.body.appendChild(_ventana);
    _ventana.querySelector('.dkg-bg').onclick = cerrarVentana;
    document.addEventListener('keydown', alTeclado);
    pintarVentana();
  }
  function cerrarVentana() {
    if (!_ventana) return;
    _ventana.remove();
    _ventana = null;
    document.removeEventListener('keydown', alTeclado);
  }
  function alTeclado(ev) {
    if (ev.key !== 'Escape') return;
    // Con el buscador de botellas encima, Escape cierra sólo ése.
    const B = window.BarStockDeskBotella;
    if (B && B.abierta && B.abierta()) return B.cerrar();
    cerrarVentana();
  }
  // ── Review prices, DENTRO de la ventana (Axel, 2026-11-25) ──────────
  //
  // La primera versión mandaba a Settings › What came in, y Axel lo
  // notó: "review > review prices me lleva a settings". El teléfono
  // nunca lo hizo (mobile-notif.pintarPrecios: "mandar a alguien allí
  // desde una notificación es perderlo. Aquí se ve la lista, se aprueba,
  // y se acabó"). Aquí igual: la lista de lo que cambió, cada producto
  // con su precio de antes y el de su última factura, y "Update N
  // prices". La cuenta y el guardado son los de marginedge-purchases
  // (calcularPrecios, aplicarPrecios): los mismos que usan la campana y
  // What came in.
  let _vista = 'resumen';         // 'resumen' | 'precios' | 'arreglar'
  let _precios = null;            // null = leyendo · { cambios } · { error }
  let _aplicando = null;          // null · { n, tot } · { hecho, ok, problemas } · { error }

  async function verPrecios() {
    _vista = 'precios'; _precios = null; _aplicando = null;
    pintarVentana();
    const P = window.BarStockMarginEdgePurchases;
    try {
      if (!P || !P.calcularPrecios) throw new Error('Prices are not loaded.');
      const r = await P.calcularPrecios();
      _precios = { cambios: (r && r.cambios) || [], conArreglos: !!(r && r.conArreglos) };
    } catch (e) { _precios = { error: String((e && e.message) || e) }; }
    pintarVentana();
  }

  // Los que no cuadran no entran en "Update N prices" (Axel, 2026-12-28,
  // lámina "Arreglar un precio una sola vez", opción 1): van aparte, con
  // lo que la app cree que pasó. price-fix.js decide cuáles y guarda la
  // respuesta; sin él o sin su tabla, todos son buenos, como antes.
  const PF = () => window.BarStockPriceFix;
  function separados() {
    const todos = (_precios && _precios.cambios) || [];
    return PF() ? PF().separar(todos) : { buenos: todos, malos: [] };
  }
  const arreglados = () => (PF() && _precios && _precios.conArreglos ? PF().hechos() : []);
  let _arreglando = null;         // { c, volver, alGuardar }

  // Tras arreglar o deshacer: la lista se calcula otra vez con las mismas
  // facturas y lo que se acaba de decir.
  async function releerPrecios() {
    const r = await window.BarStockMarginEdgePurchases.calcularPrecios({ guardadas: true });
    _precios = { cambios: r.cambios || [], conArreglos: !!r.conArreglos };
    _vista = 'precios'; _arreglando = null; _aplicando = null;
    pintarVentana();
  }
  function arreglar(c, op) {
    _arreglando = Object.assign({ c, volver: () => { _vista = 'precios'; _arreglando = null; pintarVentana(); }, alGuardar: releerPrecios }, op || {});
    _vista = 'arreglar';
    pintarVentana();
  }
  // Desde otra pantalla (la tarjeta de precios de Sent, Settings): la
  // lista entera, o un solo precio, que al guardar cierra la ventana.
  function verPreciosDe(c, alGuardar) {
    abrirVentana();
    if (!c) return verPrecios();
    arreglar(c, { volver: cerrarVentana, alGuardar: async (h) => {
      cerrarVentana();
      if (window.BarStockToast) window.BarStockToast.show(h.c.item + ': ' + h.texto + '.');
      if (alGuardar) await alGuardar(h);
    } });
  }
  function pintarArreglar(caja) {
    const A = _arreglando;
    caja.innerHTML = '<button type="button" class="dkg-x" aria-label="Close"><i class="ti ti-x" aria-hidden="true"></i></button>' +
      '<h3><button type="button" class="dkg-atras" aria-label="Back"><i class="ti ti-chevron-left" aria-hidden="true"></i></button>Fix this price</h3><div class="dkg-pf"></div>';
    caja.querySelector('.dkg-x').onclick = cerrarVentana;
    caja.querySelector('.dkg-atras').onclick = A.volver;
    PF().pantalla(caja.querySelector('.dkg-pf'), A.c, {
      clases: { titulo: 'dkg-s', guardar: 'dkg-b dkg-am' },
      buscar: (o) => { const B = window.BarStockDeskBotella; if (B && B.abrir) B.abrir(o); },
      alGuardar: A.alGuardar
    });
  }

  async function actualizarPrecios() {
    const P = window.BarStockMarginEdgePurchases;
    const cambios = separados().buenos;
    if (!P || !P.aplicarPrecios || !cambios.length || (_aplicando && !_aplicando.error && !_aplicando.hecho)) return;
    _aplicando = { n: 0, tot: cambios.length };
    pintarVentana();
    try {
      const r = await P.aplicarPrecios(cambios, (n, tot) => { _aplicando = { n, tot }; pintarVentana(); });
      _aplicando = { hecho: true, ok: r.ok || 0, problemas: (r.problemas || []).length };
      pintarVentana();
      // El catálogo se relee ANTES de volver a contar los precios: la
      // cuenta compara cada factura con el catálogo en memoria y, sin
      // releerlo, volvería a decir que cambiaron los que se acaban de
      // actualizar (lo mismo que hace la campana del teléfono).
      const RT = window.BarStockInventoryRealtime;
      if (RT && RT.recargar) { try { await RT.recargar(); } catch (e) { console.warn('[desk-home] no se pudo releer el catálogo', e); } }
      const M = MH();
      if (M && M.releerPrecios) M.releerPrecios();
    } catch (e) {
      _aplicando = { error: String((e && e.message) || e) };
      pintarVentana();
    }
  }

  function htmlPrecios() {
    const dinero = (n) => '$' + (Number(n) || 0).toFixed(2);
    const pct = (c) => c.antes ? Math.round(((c.precio - c.antes) / c.antes) * 100) : 0;
    const A = _aplicando;
    const cab = `
      <button type="button" class="dkg-x" aria-label="Close"><i class="ti ti-x" aria-hidden="true"></i></button>
      <h3><button type="button" class="dkg-atras" data-accion="atras" aria-label="Back"><i class="ti ti-chevron-left" aria-hidden="true"></i></button>${
        _precios && _precios.cambios ? _precios.cambios.length + (_precios.cambios.length === 1 ? ' price changed' : ' prices changed') : 'Prices'}</h3>`;
    if (!_precios) return cab + '<p class="dkg-s">Reading the latest invoice of each item…</p>';
    if (_precios.error) return cab + `<div class="dkg-r dkg-am"><span>Could not read prices: ${esc(_precios.error)}</span></div>`;
    if (A && A.hecho) {
      return cab + `<div class="dkg-ok"><i class="ti ti-circle-check" aria-hidden="true"></i>${A.ok} price${A.ok === 1 ? '' : 's'} updated.${
        A.problemas ? `<br>${A.problemas} could not be saved.` : ''}</div>
        <div class="dkg-bs"><button type="button" class="dkg-b" data-accion="atras">Done</button></div>`;
    }
    const { buenos: cambios, malos } = separados(), hechos = arreglados(), con = !!(PF() && _precios.conArreglos);
    if (!cambios.length && !malos.length && !hechos.length) return cab + '<p class="dkg-s">Every price already matches its latest invoice.</p>';
    const corriendo = A && !A.error && !A.hecho;
    const fila = (c) => `<span class="dkg-pr-n"><b>${esc(c.item)}</b><small>${esc(c.vendor || '')}${c.factura ? ' · invoice ' + esc(c.factura) : ''}${c.fecha ? ' · ' + esc(c.fecha) : ''}</small></span>
          <span class="dkg-pr-v ${c.precio > c.antes ? 'up' : 'dn'}">${dinero(c.antes)} → <b>${dinero(c.precio)}</b><small>${pct(c) > 0 ? '+' : ''}${pct(c)}%</small></span>`;
    return cab + `<div class="dkg-todo">
      ${A && A.error ? `<div class="dkg-r dkg-am"><span>${esc(A.error)}</span></div>` : ''}
      ${cambios.length ? `
      <p class="dkg-s">${malos.length ? 'Ready to update' : 'From the latest invoice of each item'}</p>
      <div class="dkg-lista">${cambios.map((c, i) => con
        ? `<button type="button" class="dkg-pr dkg-pr-b" data-pf-abrir="b${i}"${corriendo ? ' disabled' : ''}>${fila(c)}</button>`
        : `<div class="dkg-pr">${fila(c)}</div>`).join('')}</div>
      <div class="dkg-bs">
        <button type="button" class="dkg-b dkg-am" data-accion="actualizar"${corriendo ? ' disabled' : ''}>${
          corriendo ? 'Updating… ' + A.n + ' of ' + A.tot : 'Update ' + cambios.length + (cambios.length === 1 ? ' price' : ' prices')}</button>
      </div>
      <p class="dkg-s">${con ? (cambios.length === 1 ? 'Is it wrong? Click it to fix it.' : 'Is one of them wrong? Click it to fix it.')
        : 'Only these change. Everything else keeps the price you typed — nothing is cleared.'}</p>` : ''}
      ${malos.length || hechos.length ? `
      <p class="dkg-s dkg-sep">${malos.length ? 'Needs a fix' : 'Fixed'}</p>
      <div class="dkg-lista dkg-malos">${hechos.map((h, i) => `
        <div class="dkg-pr pf-hecho"><i class="ti ti-circle-check-filled" aria-hidden="true"></i><span class="dkg-pr-n"><b>${esc(h.c.item)}</b><small>${esc(h.texto)}</small></span>
          <button type="button" class="dkg-b" data-pf-undo="${i}">Undo</button></div>`).join('')}${malos.map((c, i) => `
        <div class="dkg-pr pf-raro">${fila(c)}
          <div class="pf-pista"><i class="ti ti-bulb" aria-hidden="true"></i><span>${esc(c.pista)}</span></div>
          <div class="pf-pie">${c.propuesta
            ? `<button type="button" class="dkg-b" data-pf-abrir="m${i}">Something else</button><button type="button" class="dkg-b dkg-am" data-pf-si="${i}">${esc(c.si)}</button>`
            : `<button type="button" class="dkg-b dkg-am" data-pf-abrir="m${i}">Fix it</button>`}</div></div>`).join('')}</div>` : ''}
    </div>`;
  }

  function engancharArreglos(caja) {
    const { buenos, malos } = separados(), hechos = arreglados();
    caja.querySelectorAll('[data-pf-abrir]').forEach(b => {
      const k = b.dataset.pfAbrir;
      b.onclick = () => arreglar((k[0] === 'b' ? buenos : malos)[Number(k.slice(1))]);
    });
    const ocupado = async (b, texto, que) => {
      const era = b.textContent, f = b.closest('.dkg-pr'), v = f.querySelector('.pf-err');
      if (v) v.remove();
      b.disabled = true; b.textContent = texto;
      try { await que(); await releerPrecios(); }
      catch (e) { b.disabled = false; b.textContent = era; f.insertAdjacentHTML('beforeend', '<div class="pf-err" role="alert">' + esc(String((e && e.message) || e)) + '</div>'); }
    };
    caja.querySelectorAll('[data-pf-si]').forEach(b => {
      const c = malos[Number(b.dataset.pfSi)];
      b.onclick = () => ocupado(b, 'Saving…', () => PF().resolver(c, c.propuesta));
    });
    caja.querySelectorAll('[data-pf-undo]').forEach(b => { b.onclick = () => ocupado(b, 'Undoing…', () => hechos[Number(b.dataset.pfUndo)].deshacer()); });
  }

  function pintarVentana() {
    const M = MH();
    if (!_ventana || !M) return;
    if (_vista === 'arreglar' && _arreglando) {
      // El avance de un Sync repinta la ventana: lo que se está eligiendo
      // aquí no se puede perder por eso.
      const caja = _ventana.querySelector('.dkg-box');
      if (caja._arreglando !== _arreglando) { caja._arreglando = _arreglando; pintarArreglar(caja); }
      return;
    }
    if (_vista === 'precios') {
      const caja = _ventana.querySelector('.dkg-box');
      caja._arreglando = null;
      caja.innerHTML = htmlPrecios();
      caja.querySelector('.dkg-x').onclick = cerrarVentana;
      caja.querySelectorAll('[data-accion="atras"]').forEach(b => { b.onclick = () => { _vista = 'resumen'; pintarVentana(); }; });
      const up = caja.querySelector('[data-accion="actualizar"]');
      if (up) up.onclick = actualizarPrecios;
      if (_precios && _precios.cambios && !(_aplicando && _aplicando.hecho)) engancharArreglos(caja);
      return;
    }
    const G = M.estadoGasto ? M.estadoGasto() : {};
    const fg = M.filasGasto ? M.filasGasto() : { conectada: true, filas: [] };
    const a = G.avance || {};
    const sub = G.sincronizando
      ? (!a.pedidos ? 'Looking for invoices…' : a.hechos ? a.hechos + ' of ' + a.pedidos + ' invoices…' : a.pedidos + ' invoices found…')
      : (G.hace ? 'synced ' + G.hace : 'never synced');
    const filas = fg.filas.map(f => {
      const ir = f.que === 'fix' ? 'meMatch' : f.que === 'precios' ? 'precios' : '';
      const der = f.que === 'fix' ? 'Fix ›' : f.que === 'precios' ? 'Review ›' : (f.v || '');
      return ir
        ? `<button type="button" class="dkg-r dkg-am" data-ir="${ir}"><span>${esc(f.t)}</span><b>${esc(der)}</b></button>`
        : `<div class="dkg-r${f.am ? ' dkg-am' : ''}"><span>${esc(f.t)}</span>${der ? `<b>${esc(der)}</b>` : ''}</div>`;
    }).join('');
    const precios = (G.precios || 0) > 0;
    _ventana.querySelector('.dkg-box').innerHTML = `
      <button type="button" class="dkg-x" aria-label="Close"><i class="ti ti-x" aria-hidden="true"></i></button>
      <h3>Spent this cycle${G.total ? ' · ' + money(G.total) : ''}</h3>
      <p class="dkg-s">${G.desde ? 'Since ' + esc(G.desde) + ' · ' : ''}MarginEdge · ${esc(sub)}</p>
      ${G.error && !G.sincronizando ? `<div class="dkg-r dkg-am"><span>Last sync failed: ${esc(G.error)}</span></div>` : ''}
      ${filas}
      <div class="dkg-bs">
        ${fg.conectada ? `<button type="button" class="dkg-b" data-accion="sync"${G.sincronizando ? ' disabled' : ''}>${G.sincronizando ? '<span class="dkh-gira"></span> Syncing' : '<i class="ti ti-refresh" aria-hidden="true"></i> Sync now'}</button>` : ''}
        <button type="button" class="dkg-b${precios ? ' dkg-am' : ''}" data-ir="${!fg.conectada ? 'integrations' : precios ? 'precios' : 'mePurchases'}">${!fg.conectada ? 'Connect MarginEdge' : precios ? 'Review prices' : 'What came in'}</button>
      </div>`;
    const caja = _ventana.querySelector('.dkg-box');
    caja.querySelector('.dkg-x').onclick = cerrarVentana;
    const sy = caja.querySelector('[data-accion="sync"]');
    if (sy) sy.onclick = sincronizar;
    caja.querySelectorAll('[data-ir]').forEach(b => {
      b.onclick = () => b.dataset.ir === 'precios' ? verPrecios() : irAjustes(b.dataset.ir);
    });
  }

  function htmlCifra(o) {
    // Tapada (sin "Orders and invoices"): las cifras son las del teléfono
    // (mobile-home.cifras) y llegan sin número ni botón. _oGasto se
    // suelta: el avance de un Sync no debe volver a pintarla destapada.
    if (o.tapa) {
      if (o.id === 'gasto') _oGasto = null;
      return `
      <div class="dkh-cf dkh-tapada" data-cf-tapa="${esc(o.id)}">
        <div class="dkh-cf-k"><span>${o.logo || ''}${o.k}</span></div>
        <div class="dkh-tapa"><i class="ti ti-lock" aria-hidden="true"></i><span>${esc(o.tapa)}</span></div>
      </div>`;
    }
    if (o.id === 'gasto') { _oGasto = o; return htmlGasto(o); }
    const btn = o.id === 'estante' ? 'Details' : o.id === 'ayer' ? o.btn : '';
    return `
      <div class="dkh-cf${o.tono ? ' dkh-' + esc(o.tono) : ''}">
        <div class="dkh-cf-k"><span>${o.logo || ''}${o.k}</span>${o.s ? `<i class="${o.sTono ? esc(o.sTono) : ''}">${o.s}</i>` : ''}</div>
        <b class="dkh-cf-v">${o.v}</b>
        <div class="dkh-cf-d"><span${o.vs ? ` class="m-cf-dvs" data-cf-vs="${esc(o.vs)}" role="button" tabindex="0" aria-label="${esc(o.vsLabel)}"` : ''}>${o.d}</span>${btn ? `<button type="button" class="dkh-cf-b" data-cf="${esc(o.id)}"${o.off ? ' disabled' : ''}>${btn}</button>` : ''}</div>
      </div>`;
  }

  // ── Una tarjeta, de los datos de siempre ─────────────────────────────
  function botones(c, i) {
    const bs = [];
    const elegir = c.transfer && /^Choose yours$/.test(c.btn || '');
    if (c.btn && c.fase !== 'agota' && !elegir) bs.push(`<button type="button" class="dkh-b dkh-b1" data-go="${i}">${esc(c.btn)}</button>`);
    if (c.btn2 && c.fase !== 'agota') bs.push(`<button type="button" class="dkh-b" data-go2="${i}">${esc(c.btn2)}</button>`);
    if (c.btn3 && !c.transfer) bs.push(`<button type="button" class="dkh-b" data-gob3="${i}">${esc(c.btn3)}</button>`);
    const nota = elegir ? '<span class="dkh-nota">Choose your product on your phone</span>' : '';
    // Con sus órdenes, el pie las cuenta: "3 orders · $1,562"; sin "Money"
    // (lámina A, 2026-12-03), "3 orders · 42 btl".
    const O = c.ordenes && c.ordenes.ordenes && c.ordenes.ordenes.length ? c.ordenes : null;
    const vs = O ? O.ordenes.length + (O.ordenes.length === 1 ? ' order' : ' orders') + (veDinero() ? (O.total ? ' · ' + money(O.total) : '') : ' · ' + btl(O.ordenes.reduce((t, o) => t + (o.unidades || 0), 0))) : c.vs;
    return (bs.length || nota || vs) ? `<div class="dkh-acts">${vs ? `<span class="dkh-vs">${esc(vs)}</span>` : ''}${nota}${bs.join('')}</div>` : '';
  }

  function cuerpo(c, i) {
    const partes = [];
    // Con la lista de órdenes, la frase de "You are up to date" sobra.
    if (c.sub && !(c.ordenes && c.ordenes.ordenes && c.ordenes.ordenes.length)) partes.push(`<p class="dkh-sub">${esc(c.sub)}</p>`);
    if (c.lista) partes.push(`<div class="dkh-lista">${c.lista.map(x => '<span>' + x + '</span>').join('')}</div>`);
    // El ciclo, día por día (lámina "Cycle and Orders cards" 1A): la
    // semana entera llena el alto de la tarjeta. La arma mobile-home
    // (diasDelCiclo) con <em> y números ya puestos; si no está, los tres
    // renglones de siempre.
    // (La semana va fuera, a lo ancho: semanaHtml, en tarjeta().)
    if (semanaDe(c)) { /* nada aquí */ }
    // La línea del ciclo trae <em> armado con números por mobile-home.
    else if (c.linea) partes.push(`<ul class="dkh-linea">${c.linea.map(x =>
      `<li class="${x.hoy ? 'hoy' : ''}"><u>${esc(x.d)}</u><p>${x.t}</p></li>`).join('')}</ul>`);
    if (c.filas) partes.push(`<div class="dkh-filas">${c.filas.map(x => `
      <div class="dkh-fila"><span class="izq">${x.q ? `<b>${esc(x.q)}</b>` : ''}${esc(x.n)}</span>
        <span class="der">${x.tag ? esc(x.tag) + ' ' : ''}${x.out ? `<em class="dkh-out-${esc(x.out.tono)}">${esc(x.out.txt)}</em>` : ''}${x.v ? esc(x.v) : ''}</span></div>`).join('')}</div>`);
    if (c.prov) partes.push(`<div class="dkh-filas">${c.prov.map((x, k) => `
      <button type="button" class="dkh-fila dkh-pv" data-pv="${i}-${k}"><span class="izq">${esc(x.nombre)}</span><span class="der">${esc(x.d)} ›</span></button>`).join('')}</div>`);
    if (c.mas) partes.push(`<p class="dkh-mas">${esc(c.mas)}</p>`);
    return partes.join('');
  }

  const semanaDe = (c) => c && c.semana && c.semana.dias && c.semana.dias.length ? c.semana.dias : null;
  // Va debajo del título y del número ("3d"), a lo ancho de la tarjeta:
  // al lado del número quedaba en media columna y cada día en dos renglones.
  function semanaHtml(c) {
    const dias = semanaDe(c);
    if (!dias) return '';
    return `<ol class="dkh-semana">${dias.map(x =>
      `<li class="${[x.hecho ? 'hecho' : '', x.hoy ? 'hoy' : '', x.cuenta ? 'cuenta' : '', !x.hecho && !x.hoy ? 'fut' : ''].filter(Boolean).join(' ')}">` +
      `<u>${esc(x.u)}</u><i aria-hidden="true"></i><p title="${esc(x.ev.join(' · ').replace(/<[^>]+>/g, ''))}">${x.ev.join(' · ')}</p></li>`).join('')}</ol>`;
  }

  // Orders placed: la semana con lo que llega cada día y las órdenes del
  // ciclo (lámina "Cycle and Orders cards" 2A). Los datos, de
  // mobile-home (ordenesDelCiclo); el logo, de vendor-logo.js.
  function ordenesHtml(c) {
    const O = c && c.ordenes;
    if (!O || !O.ordenes || !O.ordenes.length) return '';
    const VL = window.BarStockVendorLogo;
    const logo = (v) => VL && VL.html ? VL.html(v) : `<span class="dkh-ini">${esc(String(v).slice(0, 2))}</span>`;
    const nombre = (v) => v.charAt(0) + v.slice(1).toLowerCase();
    const dias = `<div class="dkh-osem">${O.dias.map(d =>
      `<div class="${d.hoy ? 'hoy' : ''}"><u>${esc(d.u)}</u>${d.provs.map(logo).join('')}</div>`).join('')}</div>`;
    // Caben tres en el alto de la tarjeta (el de Toast, a su lado); el
    // pie cuenta todas ("5 orders · $…") y See orders las enseña.
    const filas = `<div class="dkh-olist">${O.ordenes.slice(0, 3).map(o => `
      <div class="dkh-ofila"${o.enviada ? ` title="Placed ${esc(o.enviada)}"` : ''}><span class="dkh-ologo">${logo(o.vendor)}</span>
        <span class="dkh-otx"><b>${esc(nombre(o.vendor))}</b>
          <small>${[o.unidades ? Math.round(o.unidades) + (o.unidades === 1 ? ' bottle' : ' bottles') : '', o.dinero && veDinero() ? money(o.dinero) : ''].filter(Boolean).map(esc).join(' · ')}</small></span>
        ${o.cuando ? `<span class="dkh-oest ${o.estado}">${esc(o.cuando)}</span>` : ''}</div>`).join('')}</div>`;
    return dias + filas;
  }

  // El título póster, como en el teléfono (Axel, 2026-12-02: "¿por qué
  // no hiciste las del escritorio también?"): la cuenta y "● Live" a la
  // derecha, Live al final; la tinta que se acaba sólo donde la tarjeta
  // la pide (Running out). El ⇄ de Transfer delante (`kIco`): aquí cabe.
  function tarjeta(c, i, clase) {
    if (c.atraso) return tarjetaAtraso(c, i, clase);
    const amt = c.amt ? `<div class="dkh-amt">${esc(c.amt)}${c.amtPie ? `<small>${esc(c.amtPie)}</small>` : ''}</div>` : '';
    return `
      <article class="dkh-card dkh-${esc(c.tono || 'calm')} ${clase || ''}${c.ciclo || c.fase === 'puestas' ? ' dkh-fija' : ''}">
        <div class="dkh-k"><span${c.tinta ? ' class="dkh-tinta"' : ''}>${c.kIco ? esc(c.kIco) + ' ' : ''}${c.kHtml ? c.k : esc(c.k)}</span>${c.kr ? `<i>${esc(c.kr)}</i>` : ''}${c.live ? '<span class="m-live"><i></i>Live</span>' : ''}</div>
        <div class="dkh-top">
          <div class="dkh-txt">
            <h3>${esc((c.semana && c.semana.titulo) || (c.ordenes && c.ordenes.siguiente ? 'Next: ' + c.ordenes.siguiente : '') || c.tt)}${c.ttU ? ` <small>${esc(c.ttU)}</small>` : ''}</h3>
            ${cuerpo(c, i)}
          </div>
          ${amt}
        </div>
        ${semanaHtml(c)}
        ${ordenesHtml(c)}
        ${botones(c, i)}
      </article>`;
  }

  // ── El conteo atrasado (Axel, 2026-12-07, lámina "Cycle card · count
  // overdue", C) ──────────────────────────────────────────────────────
  // Pasado el domingo sin cerrar el conteo, la semana día por día pintaba
  // del día en que se abrió al domingo SIGUIENTE (quince renglones en el
  // alto de siete, "Day 1 of 7"). Ahora tres renglones: lo que se juntó
  // desde el conteo, el domingo que pasó y hoy; Count now en azul y Skip
  // week. Los datos y las acciones son de mobile-home (atrasoDe).
  function tarjetaAtraso(c, i, clase) {
    const a = c.atraso;
    const dias = `<ol class="dkh-semana dkh-atraso">${a.dias.map(x =>
      `<li class="${[x.mal ? 'mal' : 'hecho', x.hoy ? 'hoy' : ''].filter(Boolean).join(' ')}">` +
      `<u>${esc(x.u)}</u><i aria-hidden="true"></i><p>${x.ev.join('<br>')}</p></li>`).join('')}</ol>`;
    const bs = [];
    if (a.go) bs.push(`<button type="button" class="dkh-b dkh-azul" data-goat="${i}">Count now</button>`);
    if (a.go2) bs.push(`<button type="button" class="dkh-b" data-goat2="${i}">Skip week</button>`);
    return `
      <article class="dkh-card dkh-amber dkh-fija ${clase || ''}">
        <div class="dkh-k"><span>Count overdue</span>${c.kr ? `<i>${esc(c.kr)}</i>` : ''}</div>
        <div class="dkh-top">
          <div class="dkh-txt"><h3>${esc(a.titulo)}</h3></div>
          <div class="dkh-amt">${esc(a.amt)}</div>
        </div>
        ${dias}
        ${bs.length ? `<div class="dkh-acts">${bs.join('')}</div>` : ''}
      </article>`;
  }

  // ── Transfers, sin nada que confirmar ──────────────────────────────
  // Lo que dice la sección (mobile-transfers.datos, la misma lista): nada
  // por confirmar, cuántos van esta semana, y New transfer (con "Make and
  // send orders") / See all, que abren la sección. Sin leer todavía, sin
  // número: un "0 this week" sería un dato que no hay. Mide lo que Toast
  // (sitio fijo): el texto arriba a la izquierda dejaba la tarjeta vacía,
  // así que va en el centro con su icono, como el vacío de Orders, y los
  // botones centrados debajo (Axel, 2026-11-27, en el iPad).
  function tarjetaTransfers() {
    const MT = window.BarStockMobileTransfers;
    if (!MT || !MT.datos) return '';
    let d;
    try { d = MT.datos(); } catch (e) { return ''; }
    const n = (d.recientes || []).length;
    const sub = d.loc == null ? 'Between your locations' : n ? n + ' this week' : 'None this week';
    return `
      <article class="dkh-card dkh-calm dkh-txs">
        <div class="dkh-k"><span><i class="ti ti-arrows-exchange" aria-hidden="true"></i> Transfers</span></div>
        <div class="dkh-txs-vacio">
          <span class="dkh-txs-i"><i class="ti ti-arrows-exchange" aria-hidden="true"></i></span>
          <h3>Nothing to confirm</h3>
          <p class="dkh-sub">${esc(sub)}</p>
        </div>
        <div class="dkh-acts">
          ${d.puede ? '<button type="button" class="dkh-b dkh-b1" data-tx="nuevo"><i class="ti ti-plus" aria-hidden="true"></i> New transfer</button>' : ''}
          <button type="button" class="dkh-b" data-tx="todos">See all</button>
        </div>
      </article>`;
  }

  // ── Running out, ancha: las botellas del teléfono, con su número ────
  //
  // Axel, 2026-11-25, lámina A: "el estilo debería ser más similar al del
  // teléfono, siluetas, pero al tener espacio podemos seguir incluyendo
  // el estimado de cuánto hay en número". La misma lista de la tarjeta del
  // teléfono (running-out.js) y la misma silueta (home-cartas.silueta, la
  // del conteo: formaDe), llena contra su par como en el teléfono; debajo,
  // el número, el día y cuánto pedir, y el nombre. Hasta seis.
  // ── TripleSeat en el Home (Axel, 2026-11-29: "la primera línea […]
  // running out del mismo tamaño que toast […] y dos tarjetas pequeñitas
  // del mismo tamaño que la del ciclo"; R1) ─────────────────────────────
  // La fila de Running out toma la forma de la de Toast: Running out de dos
  // columnas, el ciclo y TripleSeat de una, con el alto de siempre. La
  // cuenta es la del teléfono (mobile-home.semanaEventos, en
  // datos().tripleseat); la tarjeta del teléfono no se pinta aquí. Sin
  // eventos se queda en su sitio y lo dice; sin TripleSeat en la locación
  // (Harvest), no hay tarjeta y Running out vuelve a sus tres columnas.
  const LOGO_TS = '<img class="dkh-ts-logo" src="assets/brands/tripleseat.png" width="800" height="200" alt="TripleSeat">';
  const conTripleSeat = (t) => !!t && t.estado !== 'sinLocacion' && t.estado !== 'sinModulo';
  function tarjetaTripleSeat(t) {
    const EP = window.BarStockEventosPedido;
    const DS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const dia = (d) => DS[new Date(d + 'T12:00:00Z').getUTCDay()] + ' ' + Number(String(d).slice(8));
    const corto = (n) => (EP && EP.corto ? EP.corto(n) : String(n || ''));
    let cuerpo, botones = '';
    if (t.estado === 'cargando') cuerpo = '<p class="dkh-ts-nada">Loading…</p>';
    else if (t.estado === 'error') cuerpo = `<p class="dkh-ts-nada">${esc(t.error || 'Could not read the events.')}</p>`;
    // Lo que TripleSeat no dejó leer (429) no es "no hay eventos".
    else if (!t.eventos.length) cuerpo = `<p class="dkh-ts-nada">${esc(t.sinLeer ? t.sinLeer.frase : 'No events with a bar this week')}</p>`;
    else {
      const MAX = 5;
      const filas = t.eventos.slice(0, MAX).map(e => {
        const pk = e.paquete ? corto(e.paquete.nombre) : 'Bar ?';
        const que = !e.paquete ? 'not recognized' : EP && EP.sinNumero && EP.sinNumero(t.locacion, e) ? 'no numbers yet' : /open bar$/i.test(e.paquete.nombre) ? 'open bar' : 'bar';
        return `<div class="dkh-ts-ev"><b>${esc(dia(e.dia))}</b><span><i class="m-hc-pk m-hc-pk-${esc(e.paquete ? e.paquete.clave : 'no')}">${esc(pk)}</i> ${esc(que)}</span><em>${Number(e.invitados) || 0}</em></div>`;
      }).join('');
      // Como en el teléfono (Axel, 2026-12-26): el aviso que no cabe, abajo.
      const masSin = EP && EP.sinNumero ? t.eventos.slice(MAX).filter(e => EP.sinNumero(t.locacion, e)).length : 0;
      const mas = t.eventos.length > MAX ? `<span class="dkh-vs">and ${t.eventos.length - MAX} more${masSin ? ', ' + masSin + ' with no numbers yet' : ''}</span>` : '';
      cuerpo = `<h3>${t.eventos.length} event${t.eventos.length === 1 ? '' : 's'} <small>· ${t.invitados} guests</small></h3>
        <div class="dkh-ts-evs">${filas}</div>${mas}`;
      botones = `<button type="button" class="dkh-b" data-ts="ver">See events</button>` +
        (t.nExtra ? `<button type="button" class="dkh-b dkh-b1" data-ts="orders">Order extra · ${t.nExtra}</button>` : '');
      if (!t.nExtra && t.medido) cuerpo += '<span class="dkh-vs">Covered by the usual order</span>';
    }
    return `
      <article class="dkh-card dkh-violet dkh-ts dkh-fija">
        <div class="dkh-k"><span>${LOGO_TS}</span><i>This week</i></div>
        ${cuerpo}
        ${botones ? `<div class="dkh-acts">${botones}</div>` : ''}
      </article>`;
  }

  function tarjetaAgota(c, i, max) {
    const RO = window.BarStockRunningOut;
    const LC = window.BarStockLiveCache;
    const HC = window.BarStockHomeCartas;
    const BP = window.BarStockBottleProfiles;
    const lista = RO ? RO.lista() : [];
    const r1 = (v) => String(Math.round(v * 10) / 10);
    // Seis con la fila para ella; cuatro, del mismo tamaño, cuando la
    // comparte con el ciclo y TripleSeat (R1).
    const MAX = max || 6;
    const cols = lista.slice(0, MAX).map((x, k) => {
      const par = Number(x.r && x.r.suggested) || 0;
      const hay = LC && LC.cuanto ? LC.cuanto(x.r) : (Number(x.r && x.r.onHand) || 0);
      const lleno = par > 0 ? Math.max(0, Math.min(1, hay / par)) : 0;
      // El número de la pantalla Running out del teléfono (con la vuelta
      // al par de lo que Toast no vende en un día típico), no la cuenta
      // de Toast a secas: ésa daba "Covered" a Smith Hook sin una botella.
      const SL = window.BarStockShoppingList;
      const n = SL && SL.sugerido ? SL.sugerido(x.r) : null;
      // El color del líquido dice lo mismo que el número: vacía (borde
      // rojo), poca (roja, menos de un tercio del par) o lo demás (ámbar).
      const tono = hay <= 0 ? 'cero' : lleno < 1 / 3 ? 'bajo' : 'medio';
      const sil = HC && HC.silueta && BP && BP.formaDe ? HC.silueta(BP.formaDe(x.r), lleno, 'dkhRo' + k) : '';
      return `
        <div class="dkh-ro dkh-ro-${tono}">
          ${sil}
          <span class="dkh-ro-v">${x.vivo ? '≈' : ''}${r1(hay)}<small>/${r1(par)}</small></span>
          <span class="dkh-ro-d"><em class="dkh-out-${esc((x.out && x.out.tono) || 'a')}">${esc((x.out && x.out.txt) || '')}</em>${n > 0 ? ' · Order ' + esc(n) : n === 0 ? ' · Covered' : ''}</span>
          <b class="dkh-ro-n" title="${esc(x.item)}">${esc(x.item)}</b>
        </div>`;
    }).join('');
    const mas = lista.length > MAX ? `<span class="dkh-vs">and ${lista.length - MAX} more</span>` : '';
    // "See all" abre la sección Running out (desk-running-out.js): toda la
    // lista con sus acciones. Sólo con la sección montada.
    const todo = lista.length && document.getElementById('runningOutSection')
      ? `<button type="button" class="dkh-b dkh-b1" data-ro-todo>See all ${lista.length} ›</button>` : '';
    return `
      <article class="dkh-card dkh-red dkh-agota dkh-hero">
        <div class="dkh-k"><span${c.tinta ? ' class="dkh-tinta"' : ''}>${c.kIco ? esc(c.kIco) + ' ' : ''}${c.kHtml ? c.k : esc(c.k)}</span>${c.kr ? `<i>${esc(c.kr)}</i>` : ''}${c.live ? '<span class="m-live"><i></i>Live</span>' : ''}</div>
        <h3>${esc(c.tt)}</h3>
        <div class="dkh-ros">${cols}</div>
        ${mas || todo ? `<div class="dkh-acts">${mas}${todo}</div>` : ''}
      </article>`;
  }

  // ── Las ventas de Toast: la tarjeta del teléfono ────────────────────
  //
  // Axel, 2026-11-25, lámina A: "no tienen el icono de Toast ni las
  // opciones para ver botellas/dinero o la semana completa, semanas
  // pasadas". La primera versión era una tarjeta escrita aquí, sólo la
  // semana en dinero. Ahora es LA del teléfono (mobile-home.ventas: el
  // logo y su sync, Bottles / $, ‹ › semanas, el total que da la semana
  // entera, un día por barra, Most sold y All products / Full report), en
  // su caja; sus estilos salen generados del teléfono (#dkVentas en
  // desk-ficha.css). Sin Toast, la caja queda vacía y no se ve.
  function tarjetaVentas() {
    return '<article class="dkh-card dkh-ventas" id="dkVentas"></article>';
  }
  function pintarVentas() {
    const caja = _host && _host.querySelector('#dkVentas');
    const M = MH();
    if (!caja || !M || !M.ventas) return;
    // Compacta: sin Most sold y con All products arriba, para que no
    // estire la fila del Home (Axel, 2026-11-25).
    M.ventas(caja, pintarVentas, { compacta: true });
    marcarSolas();
  }

  // ── Los reportes de la portada de antes ────────────────────────────
  //
  // Sus cifras las escribe focus-stats.js por id (#fgSub-…, #fgStats-…),
  // con el botón "Report last week" de Costs. No se copian: se MUEVEN
  // esos mismos elementos aquí, una vez, y focus-stats sigue
  // escribiéndolos donde estén.
  const REPORTES = [
    { sec: 'pourIq', t: 'Pour·IQ' },
    { sec: 'costReport', t: 'Costs' },
    { sec: 'noMatch', t: 'Unmatched' }
  ];
  function reporte(x) {
    return `
      <div class="dkh-card dkh-rep" data-sec="${x.sec}" role="button" tabindex="0">
        <div class="dkh-k"><span>${esc(x.t)}</span><i>Open ›</i></div>
        <div class="dkh-rep-c" data-rep="${x.sec}"></div>
      </div>`;
  }
  function moverReportes() {
    REPORTES.forEach(x => {
      const caja = _host.querySelector(`[data-rep="${x.sec}"]`);
      if (!caja) return;
      ['fgSub-' + x.sec, 'fgStats-' + x.sec].forEach(id => {
        const el = document.getElementById(id);
        if (el && el.parentElement !== caja) caja.appendChild(el);
      });
    });
  }


  // ── Edit home (Axel, 2026-12-02, lámina "Edit home", B con Hide) ────
  //
  // "¿podemos hacer una versión en la que ponga las tarjetas en la
  // posición que yo quiera?". Las cuatro cifras se quedan arriba; todo lo
  // demás es UNA lista en orden de lectura dentro de una rejilla de cuatro
  // columnas con `dense`: Running out y Toast miden dos, las demás una, y
  // un hueco lo llena la siguiente que quepa. Se arrastra cualquiera a
  // cualquier sitio, se esconde con Hide y espera en la bandeja. El orden
  // y lo escondido se guardan en ESTE ordenador (localStorage): Axel no
  // eligió dónde, y así no hace falta migración. Sin almacenamiento
  // funciona igual y sólo se olvida al recargar. El teléfono no cambia.
  const CLAVE_ORDEN = 'bs-dk-home-orden';
  // El orden de siempre: el de los sitios fijos de antes. 'otras' es el
  // sitio de cualquier tarjeta que no tenga uno propio.
  const DEFECTO = ['ro', 'ciclo', 'tripleseat', 'ordenes', 'puestas', 'otras', 'toast', 'transfer',
    'rep-pourIq', 'rep-costReport', 'rep-noMatch'];
  // 'rep-consumption' (Variance) se fue el 2026-12-12. Si un ordenador lo
  // tiene guardado en su orden, ordenar() lo ignora: no hay tarjeta.
  const lista = (v) => Array.isArray(v) ? v.filter(k => typeof k === 'string') : [];
  function leerPref() {
    try {
      const v = JSON.parse(window.localStorage.getItem(CLAVE_ORDEN) || 'null');
      if (v && typeof v === 'object') return { orden: lista(v.orden), ocultas: lista(v.ocultas) };
    } catch (e) { /* sin almacenamiento: el orden de siempre */ }
    return { orden: [], ocultas: [] };
  }
  function guardarPref() {
    try {
      if (!_pref.orden.length && !_pref.ocultas.length) window.localStorage.removeItem(CLAVE_ORDEN);
      else window.localStorage.setItem(CLAVE_ORDEN, JSON.stringify(_pref));
    } catch (e) { /* se queda en memoria hasta recargar */ }
  }
  let _pref = leerPref();
  let _editando = false;
  let _arrastre = null, _pendiente = false;

  function claveDe(c) {
    if (c.ciclo) return 'ciclo';
    if (c.fase === 'ordenes' || c.fase === 'puestas') return c.fase;
    if (c.transfer) return 'transfer';
    return 'otra-' + String(c.fase || c.k || 'x').toLowerCase().replace(/<[^>]*>/g, '').replace(/[^a-z0-9]+/g, '-');
  }
  function nombreDe(c) {
    if (c.ciclo) return 'Cycle';
    if (c.fase === 'ordenes') return 'Orders waiting';
    if (c.fase === 'puestas') return 'Orders placed';
    if (c.transfer) return 'Transfers';
    return String(c.k || 'Card').replace(/<[^>]*>/g, '').trim();
  }
  // La clave va en la raíz de la tarjeta (no en una caja alrededor): las
  // de alto fijo (contain: size) toman el alto de su fila, y dentro de
  // otra caja ese alto no les llegaba.
  function conClave(it) {
    return it.html.replace(/^\s*<(article|div)\b([^>]*?)class="/, (m, tag, attrs) =>
      `<${tag} data-dkh="${esc(it.clave)}"${attrs}class="${it.ancha ? 'dkh-ancha ' : ''}`);
  }
  function rangoDe(k) {
    const base = k.replace(/-\d+$/, '');
    const i = DEFECTO.indexOf(/^otra-/.test(base) ? 'otras' : base);
    return i < 0 ? DEFECTO.indexOf('otras') : i;
  }
  // Lo guardado manda; lo que no estaba al guardar (TripleSeat en otra
  // locación, una tarjeta nueva) entra tras la que la precede en el orden
  // de siempre.
  function ordenar(items) {
    const def = items.slice().sort((a, b) => rangoDe(a.clave) - rangoDe(b.clave));
    const hay = new Map(items.map(it => [it.clave, it]));
    const out = _pref.orden.filter(k => hay.has(k)).map(k => hay.get(k));
    if (!out.length) return def;
    def.forEach((it, j) => {
      if (out.includes(it)) return;
      let pos = 0;
      for (let m = j - 1; m >= 0; m--) { const p = out.indexOf(def[m]); if (p >= 0) { pos = p + 1; break; } }
      out.splice(pos, 0, it);
    });
    return out;
  }
  // El orden de la pantalla, sin perder lo que no se ve (lo escondido,
  // las tarjetas de otra locación): cada una, tras la que tenía delante.
  function guardarDesdePantalla() {
    const L = _host && _host.querySelector('.dkh-libre');
    if (!L) return;
    const out = [...L.children].map(e => e.dataset.dkh).filter(Boolean);
    const viejo = _pref.orden.length ? _pref.orden : out.slice();
    viejo.forEach((k, j) => {
      if (out.includes(k)) return;
      let pos = 0;
      for (let m = j - 1; m >= 0; m--) { const p = out.indexOf(viejo[m]); if (p >= 0) { pos = p + 1; break; } }
      out.splice(pos, 0, k);
    });
    // Lo escondido sin orden guardado aún: en su sitio de siempre.
    _pref.ocultas.forEach(k => {
      if (out.includes(k)) return;
      const r = rangoDe(k);
      const p = out.findIndex(x => rangoDe(x) > r);
      out.splice(p < 0 ? out.length : p, 0, k);
    });
    _pref.orden = out;
    guardarPref();
  }

  function barraEdicion() {
    return `
      <div class="dkh-edbar" role="toolbar" aria-label="Edit home">
        <span><i class="ti ti-arrows-move" aria-hidden="true"></i> Drag cards to move them · Hide puts one away</span>
        <button type="button" class="dkh-b" data-dkh-ed="reset">Reset</button>
        <button type="button" class="dkh-b dkh-b1" data-dkh-ed="listo">Done</button>
      </div>`;
  }
  function bandeja(escondidas) {
    const chips = escondidas.map(it => `<button type="button" class="dkh-chip" data-dkh-ver="${esc(it.clave)}">+ ${esc(it.nombre)}</button>`).join('');
    return `<div class="dkh-bandeja">${chips ? `<span>Hidden · tap to bring back:</span>${chips}` : '<span>Nothing hidden</span>'}</div>`;
  }

  function editar(si) {
    _editando = !!si;
    const b = document.getElementById('dkEditHome');
    if (b) b.setAttribute('aria-pressed', _editando ? 'true' : 'false');
    pintar();
  }
  function esconder(clave) {
    guardarDesdePantalla();
    if (!_pref.ocultas.includes(clave)) _pref.ocultas.push(clave);
    guardarPref();
    pintar();
  }
  function traer(clave) {
    _pref.ocultas = _pref.ocultas.filter(k => k !== clave);
    guardarPref();
    pintar();
  }
  function restablecer() {
    _pref = { orden: [], ocultas: [] };
    guardarPref();
    pintar();
  }

  const sinMovimiento = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  // Las demás se apartan con un deslizamiento (FLIP): se mide antes y
  // después de mover y cada una sale de donde estaba.
  function moverEl(L, el, ref) {
    if (ref === el || el.nextSibling === ref) return false;
    const hijos = [...L.children];
    const antes = new Map(hijos.map(h => [h, h.getBoundingClientRect()]));
    L.insertBefore(el, ref || null);
    if (sinMovimiento()) return true;
    hijos.forEach(h => {
      if (h === el) return;
      const a = antes.get(h), b = h.getBoundingClientRect();
      const dx = a.left - b.left, dy = a.top - b.top;
      if (!dx && !dy) return;
      h.style.transition = 'none';
      h.style.transform = `translate(${dx}px, ${dy}px)`;
      h.getBoundingClientRect();
      h.style.transition = 'transform .22s ease';
      h.style.transform = '';
    });
    return true;
  }
  // Mover una tarjeta antes de otra (sin `antes`, al final). La usa el
  // arrastre y la prueba.
  function mover(clave, antesDe) {
    const L = _host && _host.querySelector('.dkh-libre');
    if (!L) return;
    const el = L.querySelector(`:scope > [data-dkh="${clave}"]`);
    const ref = antesDe ? L.querySelector(`:scope > [data-dkh="${antesDe}"]`) : null;
    if (!el) return;
    moverEl(L, el, ref);
    guardarDesdePantalla();
    marcarSolas();
  }

  const dentro = (r, x, y) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  function engancharEdicion() {
    const L = _host.querySelector('.dkh-libre');
    if (!L) return;
    [...L.children].forEach(el => {
      const ed = document.createElement('div');
      ed.className = 'dkh-ed';
      ed.innerHTML = `<span class="dkh-asa" aria-hidden="true">≡</span><button type="button" class="dkh-esconder" data-dkh-esc>Hide</button>`;
      el.appendChild(ed);
      ed.querySelector('[data-dkh-esc]').addEventListener('click', (ev) => { ev.stopPropagation(); esconder(el.dataset.dkh); });
    });
    // El arrastre: se coge la tarjeta entera (no sólo el asa). Al pasar
    // sobre otra, se pone delante o detrás según de dónde venga; la misma
    // no se vuelve a cambiar hasta pasar por otra (sin eso, al apartarse
    // quedaba otra vez bajo el puntero y se cambiaban sin parar).
    // addEventListener y no onpointer…: la lista es nueva en cada pintado,
    // así que no se duplican.
    L.addEventListener('pointerdown', (ev) => {
      if (ev.button) return;
      if (ev.target.closest('[data-dkh-esc]')) return;
      const el = ev.target.closest('.dkh-libre > [data-dkh]');
      if (!el) return;
      ev.preventDefault();
      _arrastre = { el, ultimo: null, movio: false };
      el.classList.add('dkh-cogida');
      if (L.setPointerCapture && ev.pointerId != null) { try { L.setPointerCapture(ev.pointerId); } catch (e) { /* sin captura, igual */ } }
    });
    L.addEventListener('pointermove', (ev) => {
      const a = _arrastre;
      if (!a) return;
      const sobre = [...L.children].find(e => e !== a.el && e.dataset.dkh && dentro(e.getBoundingClientRect(), ev.clientX, ev.clientY));
      if (!sobre) { if (dentro(a.el.getBoundingClientRect(), ev.clientX, ev.clientY)) a.ultimo = null; return; }
      if (sobre === a.ultimo) return;
      a.ultimo = sobre;
      const hijos = [...L.children];
      const despues = hijos.indexOf(a.el) < hijos.indexOf(sobre);
      if (moverEl(L, a.el, despues ? sobre.nextSibling : sobre)) a.movio = true;
    });
    const soltar = () => {
      const a = _arrastre;
      if (!a) return;
      _arrastre = null;
      a.el.classList.remove('dkh-cogida');
      if (a.movio) { guardarDesdePantalla(); marcarSolas(); }
      if (_pendiente) { _pendiente = false; pintar(); }
    };
    L.addEventListener('pointerup', soltar);
    L.addEventListener('pointercancel', soltar);
  }

  // Una tarjeta de alto fijo (el ciclo, Orders placed, TripleSeat) toma
  // el alto de su fila (contain: size). Sin una tarjeta que lo marque en
  // su fila (sola, o con reportes, que miden lo suyo), su propio alto. Se
  // mira al pintar y al mover: en un orden libre no se sabe de antemano.
  function marcarSolas() {
    const L = _host && _host.querySelector('.dkh-libre');
    if (!L) return;
    const hijos = [...L.children];
    hijos.forEach(e => e.classList.remove('dkh-sola'));
    const altos = hijos.filter(e => !e.classList.contains('dkh-fija') && !e.classList.contains('dkh-rep'))
      .map(e => e.getBoundingClientRect()).filter(r => r.height > 0);
    hijos.filter(e => e.classList.contains('dkh-fija')).forEach(e => {
      const t = e.getBoundingClientRect().top;
      if (!altos.some(r => Math.abs(r.top - t) < 2)) e.classList.add('dkh-sola');
    });
  }

  // "Edit home", en la barra de arriba junto a Import (sólo en el Home).
  function botonEditar() {
    if (document.getElementById('dkEditHome')) return;
    const imp = document.getElementById('importMenuBtn');
    const grupo = imp && imp.closest('.bs-toolbar-group');
    if (!grupo || !grupo.parentElement) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.id = 'dkEditHome';
    b.className = 'bs-btn bs-btn-default tb-pill tb-pill--hdr';
    b.setAttribute('aria-pressed', 'false');
    b.innerHTML = '<i class="ti ti-pencil" aria-hidden="true"></i><span class="tb-label">Edit home</span>';
    b.addEventListener('click', () => editar(!_editando));
    grupo.parentElement.insertBefore(b, grupo);
    document.body.classList.add('dkh-con-editar');
  }

  function pintar() {
    if (!visible()) {
      // Una sección abierta en medio de la edición la termina.
      if (_editando) { _editando = false; const b = document.getElementById('dkEditHome'); if (b) b.setAttribute('aria-pressed', 'false'); }
      return;
    }
    // Arrastrando, no se rehace nada: se repinta al soltar.
    if (_arrastre) { _pendiente = true; return; }
    const M = MH();
    if (!M || !M.datos) return;
    leerDiag();
    let d;
    try { d = M.datos(); } catch (e) { console.warn('[desk-home] datos', e); return; }
    _cards = d.tarjetas || [];

    // Los elementos de los reportes se apartan antes de reescribir y
    // vuelven después: son de focus-stats y no se pueden perder.
    const aparte = document.createDocumentFragment();
    REPORTES.forEach(x => ['fgSub-' + x.sec, 'fgStats-' + x.sec].forEach(id => {
      const el = document.getElementById(id);
      if (el && _host.contains(el)) aparte.appendChild(el);
    }));

    const cifras = (d.cifras || []).slice();
    cifras.push(cifraDiag());

    // ── Las tarjetas, en UNA lista que ordena Axel ──────────────────
    // Hasta el 2026-12-02 cada tarjeta tenía su sitio fijo (2025-11-25:
    // "deben tener la posición que ya tenemos"; la urgencia de
    // home-orden es SÓLO del teléfono). Con Edit home (lámina "Edit
    // home", B con Hide) el sitio lo decide él: arrastra cualquiera a
    // cualquier sitio y esconde las que no quiere. Sin nada guardado, el
    // orden de siempre (DEFECTO), que es el de los sitios fijos.
    // La tarjeta de eventos del teléfono no entra: el escritorio pinta la
    // suya, TripleSeat (tarjetaTripleSeat, de datos().tripleseat). Lo
    // mismo cualquier otra sólo del teléfono.
    const todas = _cards.map((c, i) => ({ c, i })).filter(x => x.c && !x.c.soloTelefono && x.c.fase !== 'eventos');
    const tsd = d.tripleseat;
    const items = [];
    const usadas = {};
    const poner = (clave, nombre, html, ancha) => {
      // Dos del mismo tipo (dos transfers por confirmar) no comparten
      // clave: la segunda lleva su número.
      usadas[clave] = (usadas[clave] || 0) + 1;
      const k = usadas[clave] > 1 ? clave + '-' + usadas[clave] : clave;
      items.push({ clave: k, nombre, html, ancha: !!ancha });
    };
    todas.forEach(x => {
      const c = x.c;
      // Running out, siempre de dos columnas con cuatro botellas (las de
      // R1): de tres no cabe junto a Toast, y en un orden libre puede ir
      // junto a cualquiera.
      if (c.fase === 'agota') poner('ro', 'Running out', tarjetaAgota(c, x.i, 4), true);
      else poner(claveDe(c), nombreDe(c), tarjeta(c, x.i));
    });
    if (conTripleSeat(tsd)) poner('tripleseat', 'TripleSeat', tarjetaTripleSeat(tsd));
    poner('toast', 'Toast', tarjetaVentas(), true);
    // Sin transfer por confirmar, la tarjeta Transfers en el mismo sitio
    // (Axel, 2026-11-27, lámina "the gap next to Toast", B).
    if (!items.some(it => it.clave === 'transfer')) {
      const txs = tarjetaTransfers();
      if (txs) poner('transfer', 'Transfers', txs);
    }
    // Con Orders apagado en la locación (orders-switch.js), sin Pour·IQ.
    const OS = window.BarStockOrdersSwitch;
    REPORTES.filter(x => x.sec !== 'pourIq' || !(OS && OS.apagado())).forEach(x => poner('rep-' + x.sec, x.t, reporte(x)));

    const ocultas = new Set(_pref.ocultas);
    const ordenadas = ordenar(items);
    const vistas = ordenadas.filter(it => !ocultas.has(it.clave));
    const escondidas = ordenadas.filter(it => ocultas.has(it.clave));
    // Un reporte escondido guarda sus cifras en una caja que no se ve:
    // sus elementos son de focus-stats y no se pueden perder.
    const guarda = escondidas.filter(it => /^rep-/.test(it.clave))
      .map(it => `<div data-rep="${esc(it.clave.slice(4))}"></div>`).join('') +
      (OS && OS.apagado() ? '<div data-rep="pourIq"></div>' : '');

    _host.classList.toggle('dkh-editando', _editando);
    _host.innerHTML = `
      <div class="dkh-cifras">${cifras.map(htmlCifra).join('')}</div>
      ${_editando ? barraEdicion() : ''}
      <div class="dkh-libre">${vistas.map(it => conClave(it)).join('')}</div>
      ${_editando ? bandeja(escondidas) : ''}
      ${guarda ? `<div class="dkh-guarda" hidden>${guarda}</div>` : ''}`;

    REPORTES.forEach(x => ['fgSub-' + x.sec, 'fgStats-' + x.sec].forEach(id => {
      const el = aparte.querySelector('#' + id);
      const caja = _host.querySelector(`[data-rep="${x.sec}"]`);
      if (el && caja) caja.appendChild(el);
    }));
    moverReportes();
    pintarVentas();
    enganchar();
    if (_editando) engancharEdicion();
    marcarSolas();
  }

  function enganchar() {
    _host.querySelectorAll('[data-dkh-ed]').forEach(b => {
      b.onclick = () => { if (b.dataset.dkhEd === 'reset') restablecer(); else editar(false); };
    });
    _host.querySelectorAll('[data-dkh-ver]').forEach(b => { b.onclick = () => traer(b.dataset.dkhVer); });
    const en = (sel, clave, fn) => _host.querySelectorAll(sel).forEach(b => {
      const c = _cards[Number(b.dataset[clave])];
      if (c && c[fn]) b.onclick = (ev) => { ev.stopPropagation(); c[fn](); };
    });
    en('[data-go]', 'go', 'go');
    en('[data-go2]', 'go2', 'go2');
    en('[data-gob3]', 'gob3', 'goB3');
    const enAt = (sel, clave, fn) => _host.querySelectorAll(sel).forEach(b => {
      const c = _cards[Number(b.dataset[clave])];
      const a = c && c.atraso;
      if (a && a[fn]) b.onclick = (ev) => { ev.stopPropagation(); a[fn](); };
    });
    enAt('[data-goat]', 'goat', 'go');
    enAt('[data-goat2]', 'goat2', 'go2');
    _host.querySelectorAll('[data-pv]').forEach(b => {
      const [ci, pi] = String(b.dataset.pv).split('-').map(Number);
      const p = _cards[ci] && _cards[ci].prov && _cards[ci].prov[pi];
      if (p && p.go) b.onclick = () => p.go();
    });
    const M = MH();
    const cf = (id) => _host.querySelector(`[data-cf="${id}"]`);
    if (cf('estante') && M.detalleEstante) cf('estante').onclick = () => M.detalleEstante();
    if (cf('ayer') && M.sincronizarHoy) cf('ayer').onclick = () => M.sincronizarHoy();
    const vs = _host.querySelector('[data-cf-vs]');
    if (vs && M.engancharVs) M.engancharVs(vs);
    engancharGasto();
    _host.querySelectorAll('[data-tx]').forEach(b => {
      b.onclick = () => {
        const S = window.BarStockDeskShell;
        if (S && S.ir) S.ir('transfers');
        const T = window.BarStockDeskTransfers;
        if (b.dataset.tx === 'nuevo' && T && T.nuevo) T.nuevo();
      };
    });
    // TripleSeat: See events a su sección; Order extra a Orders (como el
    // teléfono: BarStockMobile.ir se lo pasa al armazón del escritorio).
    _host.querySelectorAll('[data-ts]').forEach(b => {
      b.onclick = () => {
        if (b.dataset.ts === 'ver') { const S = window.BarStockDeskShell; if (S && S.ir) S.ir('tripleseat'); }
        else if (window.BarStockMobile && window.BarStockMobile.ir) window.BarStockMobile.ir('orders');
      };
    });
    _host.querySelectorAll('[data-ro-todo]').forEach(b => {
      b.onclick = () => { const S = window.BarStockDeskShell; if (S && S.ir) S.ir('runningOut'); };
    });
    _host.querySelectorAll('.dkh-rep[data-sec]').forEach(t => {
      const abrir = () => { if (typeof window.bsOpenSection === 'function') window.bsOpenSection(t.dataset.sec); };
      // El botón de dentro ("Report last week") hace lo suyo y para el
      // clic: la tarjeta no se lo come.
      t.onclick = (ev) => { if (!ev.target.closest('button')) abrir(); };
      t.onkeydown = (ev) => { if (ev.key === 'Enter') abrir(); };
    });
  }

  function montar() {
    if (_host || !document.body || !document.body.classList.contains('dk')) return;
    const grid = document.getElementById('bsFocusGrid');
    if (!grid || !grid.parentElement) return;
    _host = document.createElement('section');
    _host.id = 'dkHome';
    _host.setAttribute('aria-label', 'Home');
    grid.parentElement.insertBefore(_host, grid);
    // Editando, un clic en una tarjeta no hace lo suyo: sólo valen la
    // barra de edición, la bandeja y Hide. En la captura, antes que el
    // onclick de cada botón.
    _host.addEventListener('click', (ev) => {
      if (!_editando) return;
      if (ev.target.closest('.dkh-edbar, .dkh-bandeja, .dkh-ed, .dkh-cifras')) return;
      ev.stopPropagation();
      ev.preventDefault();
    }, true);
    document.addEventListener('keydown', (ev) => {
      if (_editando && ev.key === 'Escape') { ev.stopPropagation(); editar(false); }
    }, true);
    botonEditar();

    const M = MH();
    if (M && M.alCambiar) M.alCambiar(pintar);
    if (M && M.alSync) M.alSync(pintarGasto);
    // Al volver al Home (se quita .bs-focus-mode) se repinta: el ciclo y
    // las órdenes pueden haber cambiado en la sección de la que vienes.
    const wrap = document.querySelector('.wrap');
    if (wrap) new MutationObserver(() => { if (visible()) pintar(); })
      .observe(wrap, { attributes: true, attributeFilter: ['class'] });
    // Una ventana que pasa de teléfono a escritorio se encuentra el Home
    // sin pintar (pintar() no hace nada mientras no se ve).
    let espera = null;
    window.addEventListener('resize', () => {
      clearTimeout(espera);
      espera = setTimeout(() => { if (visible()) pintar(); }, 200);
    }, { passive: true });
    pintar();
    // Lo que llega después de arrancar (inventario, Pour·IQ, el LIVE):
    // el mismo vigilante del Home del teléfono, que repinta al cambiar.
    if (M && M.vigilar) M.vigilar();
  }

  // El armazón (desk-shell.js) se monta en DOMContentLoaded y pone .dk
  // en el body; éste va detrás. Si no llega en dos segundos, no hay
  // armazón y no hay Home nuevo: la portada de siempre sigue ahí.
  function arrancar(n) {
    if (!document.body.classList.contains('dk')) { if (n < 40) setTimeout(() => arrancar(n + 1), 50); return; }
    montar();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(() => arrancar(0), 0));
  else setTimeout(() => arrancar(0), 0);

  window.BarStockDeskHome = { pintar, montar, cifraDiag, abrirVentana, cerrarVentana, verPrecios: verPreciosDe, editar, _mover: mover, _releer: () => { _pref = leerPref(); }, _diag: (d) => { _diag = d; } };
})();
