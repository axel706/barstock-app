(() => {
  if (window.BarStockMobileHouStock) return;

  // ── HouStock en el teléfono ──────────────────────────────────────────
  //
  // El otro lado de la app (lado.js): su logo, cómo se cambia y su Home.
  // Láminas "Logo de HouStock Pro" (Axel, 2027-01-01: "La gemela") y
  // "Pantallas de HouStock Pro". Groceries ya estaba hecho y sus pantallas
  // son las mismas: aquí no se lee ni se escribe ninguna tabla.
  //
  // Sólo existe lo que hay: con una lista no se anuncian Supplies ni
  // Equipment ("no puedes tener nada más ahí una barra vacía").

  const L = () => window.BarStockLado;
  const M = () => window.BarStockMobile;
  const MH = () => window.BarStockMobileHome;
  const G = () => window.BarStockGroceries;
  const C = () => window.BarStockGroceriesCount;
  const O = () => window.BarStockGroceriesOrder;
  const P = () => window.BarStockMobileGroceriesCount;
  const MO = () => window.BarStockMobileGroceriesOrder;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const aviso = (t) => { const T = window.BarStockToast; if (T && T.show) try { T.show(t); } catch (e) {} };
  const diaCorto = (t) => new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' }).format(new Date(t));
  const enCasa = () => !!L() && L().actual() === 'house';
  const ICONO = { house: 'assets/icons/houstock/h.svg?v=1', bar: 'assets/icons/icon-192.png?v=4' };
  const img = (l) => '<span class="hou-ico"><img src="' + ICONO[l] + '" alt=""></span>';

  let _banda = null, _host = null;

  // ── De qué lado se ve ────────────────────────────────────────────────
  //
  // La gemela es el mismo logo con otra palabra y otros colores: el texto
  // del armazón cambia "Bar" por "Hou", y el degradado sale de la misma
  // variable que ya usaba (houstock.css la cambia con `bs-hou`).
  function pintar() {
    const casa = enCasa(), de = document.documentElement;
    de.classList.toggle('bs-hou', casa);
    de.classList.toggle('bs-dos-lados', !!L() && L().hay());
    const logo = _banda && _banda.querySelector('.m-logo');
    if (logo && logo.firstChild && logo.firstChild.nodeType === 3) {
      const t = casa ? 'Hou' : 'Bar';
      if (logo.firstChild.nodeValue !== t) logo.firstChild.nodeValue = t;
    }
    if (M()) M().refrescarBadges();
    const mas = document.querySelector('.m-screen[data-screen="more"]');
    if (mas) filaMore(mas);
  }

  function cambiar() {
    if (!L() || !L().hay() || !M()) return;
    const primera = !L().estrenado(), casa = !enCasa();
    quitarAviso(true);
    L().fijar(casa ? 'house' : 'bar');
    M().ir('home');
    // Cómo se vuelve, una vez: el gesto no se ve en ningún sitio.
    if (casa && primera) aviso('Hold the logo again to go back to BarStock');
  }

  // ── Dejar pulsado el logo ────────────────────────────────────────────
  //
  // Se escucha en la banda y no en el logo, que mide 26 px de alto: vale
  // un dedo que caiga 14 px alrededor. Con preventDefault en touchstart el
  // iPhone no selecciona el texto ni saca su menú, sin depender sólo de
  // -webkit-touch-callout (hay quien dice que en iOS 26.1 no lo quita).
  // Si el título de una sección tapa el logo, ahí no hay nada que pulsar;
  // un mensaje de dos segundos (m-band-bub) no: el que dice cómo volver sale
  // justo encima, y quien le hace caso pulsa ahí.
  const PULSAR = 650, MUEVE = 12, AIRE = 14;
  let _p = null;

  function sobreElLogo(t, x, y) {
    if (t && t.closest && t.closest('button, a, input')) return null;
    const logo = _banda.querySelector('.m-logo');
    if (!logo) return null;
    const mensaje = _banda.classList.contains('m-band-bub') && !_banda.classList.contains('m-con-titulo') && !_banda.classList.contains('m-en-seccion');
    if (!mensaje && Number(window.getComputedStyle(logo).opacity) < .6) return null;
    const r = logo.getBoundingClientRect();
    return r.width && x >= r.left - AIRE && x <= r.right + AIRE && y >= r.top - AIRE && y <= r.bottom + AIRE ? r : null;
  }
  function soltar() {
    if (!_p) return;
    clearTimeout(_p.reloj);
    if (_p.linea) _p.linea.remove();
    _banda.classList.remove('hou-pulsa');
    _p = null;
  }
  function pulsar(x, y, r) {
    soltar();
    const linea = document.createElement('span');
    linea.className = 'hou-linea';
    linea.style.left = (r.left - 4) + 'px';
    linea.style.width = (r.width + 8) + 'px';
    linea.innerHTML = '<i style="animation-duration:' + PULSAR + 'ms"></i>';
    _banda.appendChild(linea);
    _banda.classList.add('hou-pulsa');
    _p = { x, y, linea, reloj: setTimeout(() => { soltar(); cambiar(); }, PULSAR) };
  }
  const mover = (x, y) => { if (_p && Math.hypot(x - _p.x, y - _p.y) > MUEVE) soltar(); };

  function gesto(b) {
    b.addEventListener('touchstart', (e) => {
      if (!L() || !L().hay() || !e.touches || e.touches.length !== 1) { soltar(); return; }
      const t = e.touches[0], r = sobreElLogo(e.target, t.clientX, t.clientY);
      if (!r) return;
      if (e.cancelable) e.preventDefault();
      pulsar(t.clientX, t.clientY, r);
    }, { passive: false });
    b.addEventListener('touchmove', (e) => { const t = e.touches && e.touches[0]; if (t) mover(t.clientX, t.clientY); }, { passive: true });
    ['touchend', 'touchcancel'].forEach(n => b.addEventListener(n, soltar, { passive: true }));
    b.addEventListener('contextmenu', (e) => { if (_p) e.preventDefault(); });
    // Con ratón, en una ventana angosta del ordenador.
    b.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || !L() || !L().hay()) return;
      const r = sobreElLogo(e.target, e.clientX, e.clientY);
      if (r) pulsar(e.clientX, e.clientY, r);
    });
    b.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') mover(e.clientX, e.clientY); });
    ['pointerup', 'pointerleave'].forEach(n => b.addEventListener(n, (e) => { if (e.pointerType === 'mouse') soltar(); }));
  }

  // ── El aviso, una sola vez ───────────────────────────────────────────
  //
  // Nadie adivina que un logo se deja pulsado. Sale en el Home del bar, a
  // quien puede contar y donde la lista ya tiene algo; nunca encima de una
  // hoja, del conteo o del login. Visto o no, con cambiar una vez ya no
  // hace falta.
  const VISTO = 'bs_hou_aviso';
  const visto = () => { try { return localStorage.getItem(VISTO) === '1'; } catch (e) { return true; } };
  const marcarVisto = () => { try { localStorage.setItem(VISTO, '1'); } catch (e) {} };
  let _av = null, _mirando = 0;

  function quitarAviso(yaVisto) {
    if (yaVisto) marcarVisto();
    if (_av) { _av.forEach(e => e.remove()); _av = null; }
  }
  function despejado() {
    const home = document.querySelector('.m-screen[data-screen="home"].on');
    return !!home && document.visibilityState !== 'hidden' && !document.body.classList.contains('auth-locked') &&
      (window.scrollY || 0) < 4 && !Array.from(document.querySelectorAll('.m-sheet, .sc-overlay.on, [role="dialog"]')).some(e => e.getClientRects().length) &&
      !(_banda.querySelector('.m-band-bub, .m-ico-alert'));
  }
  function avisar() {
    if (_av || visto() || !_banda || !L() || !L().hay() || L().estrenado() || enCasa()) return;
    if (!P() || !P().puede('contar') || !G().estado().items.length || !despejado()) return;
    const r = _banda.querySelector('.m-logo').getBoundingClientRect();
    const velo = document.createElement('div'), caja = document.createElement('div');
    velo.className = 'hou-velo';
    caja.className = 'hou-aviso';
    caja.setAttribute('role', 'status');
    caja.style.top = (r.bottom + 20) + 'px';
    caja.innerHTML = '<div class="hou-aviso-f">' + img('house') + '<span><b>HouStock is here too</b>Press and hold the logo to switch.</span></div>' +
      '<button type="button">Got it</button>';
    document.body.appendChild(velo);
    document.body.appendChild(caja);
    _av = [velo, caja];
    velo.onclick = caja.querySelector('button').onclick = () => quitarAviso(true);
  }
  // Los datos y el login llegan cuando llegan: se mira cada dos segundos,
  // sólo el primer minuto de cada arranque y sólo si aún no se ha visto.
  function vigilarAviso() {
    if (visto() || _mirando) return;
    let n = 0;
    _mirando = setInterval(() => {
      if (++n > 30 || visto() || _av) { clearInterval(_mirando); _mirando = 0; return; }
      avisar();
    }, 2000);
  }

  // ── La fila de More ──────────────────────────────────────────────────
  function filaMore(host) {
    const b = host && host.querySelector('#mMoreLado');
    if (!b) return;
    b.hidden = !(L() && L().hay());
    const a = enCasa() ? 'bar' : 'house';
    if (b.dataset.a !== a) {
      b.dataset.a = a;
      b.innerHTML = img(a) + '<span class="m-item-t">Switch to ' + (a === 'bar' ? 'BarStock' : 'HouStock') + '</span><i class="ti ti-chevron-right m-chev" aria-hidden="true"></i>';
    }
    b.onclick = cambiar;
    // Usage: con dos conteos hay algo que decir; antes no sale.
    const u = host.querySelector('#mMoreUso'), U = window.BarStockGroceriesUse, MU = window.BarStockMobileGroceriesUse;
    if (!u) return;
    const usos = enCasa() && U && MU ? U.usados() : [], suben = usos.filter(x => x.r.sube).length, n = host.querySelector('#mMoreUsoN');
    u.hidden = !usos.length;
    n.hidden = !suben; n.textContent = suben || '';
    u.onclick = () => MU.abrir();
  }

  // ── El botón del centro: contar ──────────────────────────────────────
  // El mismo sitio y las mismas reglas que el escáner del bar: apagado
  // dice por qué, y late con un conteo a medias.
  function boton() {
    const n = G().estado().items.length, puede = !!P() && P().puede('contar'), e = C() ? C().estado() : {};
    return {
      activo: puede && n > 0 && !!e.hay, aMedias: !!e.cuenta, nombre: 'Count groceries',
      tocar: () => {
        const D = window.BarStockDialog;
        if (!puede) { if (D) D.avisar({ titulo: 'Counting is off for your account.', cuerpo: 'Ask the owner if you need to count.', soloAviso: true }); return; }
        if (!n || !e.hay) { lista(); return; }
        P().contar();
      }
    };
  }

  const lista = () => M().ir('groceries-list');

  // ── El Home ──────────────────────────────────────────────────────────
  //
  // El del bar con lo de la casa: las cifras, la tarjeta de la lista (la
  // MISMA que sale en el bar, con otro color) y las listas.
  //
  // Aquí no hay entrada de Groceries (Axel, 2027-01-01, al probarlo: "esta
  // pantalla debe ser inventory, orders se va a orders, counts se va a
  // counts"), así que el segundo botón de la tarjeta no es Manage: con la
  // semana contada, contar otra vez; si no, la lista.
  function carta(t) {
    if (!t) return null;
    const c = Object.assign({}, t, { tono: 'hou', abre: lista });
    if (c.btn === 'Open') { c.go = lista; return c; }
    delete c.btn2; delete c.go2;
    if (t.contado && P().puede('contar')) Object.assign(c, { btn2: 'Count again', go2: () => P().contar() });
    else if (t.contado != null) Object.assign(c, { btn2: 'Inventory', go2: lista });
    // Contar no saca del Home, como el escáner del bar.
    if (t.contado === false) c.go = () => P().contar();
    return c;
  }
  function cifras() {
    const g = G().estado(), n = g.items.length, e = C().estado(), u = e.cerrados[0], r = e.cuenta && C().resumen(), out = [];
    const pd = P().pedir(), cuenta = P().puede('contar');
    const hub = () => M().ir('groceries');
    if (pd) {
      if (pd.ya && !pd.n) out.push({ k: 'Ordered', s: 'Groceries', v: diaCorto(pd.ya.createdAt), d: 'by count', btn: 'See it', go: () => MO().verLista() });
      else out.push({ k: 'To order', s: 'Groceries', v: pd.n, d: pd.n === 1 ? 'product' : 'products', btn: 'Order', go: () => MO().abrir() });
    }
    const contar = () => P().contar();
    if (r) out.push({ k: 'Counting', s: 'Groceries', v: r.contados, d: 'of ' + r.total, btn: cuenta ? 'Resume' : 'Open', go: cuenta ? contar : hub });
    else if (C().alDia()) out.push({ k: 'Counted', s: diaCorto(u.closedAt), v: u.counted, d: 'of ' + u.products, btn: 'See it', go: () => { hub(); P().abrirReporte(u.id); } });
    else out.push({ k: 'To count', s: 'Groceries', v: n, d: u ? 'since ' + diaCorto(u.closedAt) : 'first count', btn: cuenta ? 'Count' : 'Open', go: cuenta ? contar : lista });
    if (u) out.push({ k: 'Out', s: diaCorto(u.closedAt), v: u.outs, d: u.outs ? 'nothing left' : 'all in stock', btn: u.outs ? 'See them' : 'See it', go: () => { hub(); P().abrirReporte(u.id, u.outs ? 'out' : 'all'); } });
    else out.push({ k: 'Products', s: 'Groceries', v: n, d: g.items.filter(i => i.par != null).length + ' with a par', btn: 'Open', go: lista });
    return out.map((o, i) => Object.assign({ id: 'hou' + i, sTono: 'm-cf-neu' }, o));
  }

  function render(host) {
    if (!host || !MH() || !G()) return;
    _host = host;
    const g = G().estado(), n = g.items.length, Z = MH().piezas;
    const t = window.BarStockMobileGroceries.tarjeta();
    const cartas = t ? [carta(t)] : [];
    const cf = n && C().estado().hay ? cifras() : [];
    const html = '<div class="m-body"><div class="m-daterow"><span class="m-day">' + esc(MH().saludo()) + '</span>' + Z.pildora() + '</div>' +
      (n ? '<button type="button" class="m-searchbar m-vidrio m-sb-home" id="houBusca" aria-label="Search the list"><i class="ti ti-search" aria-hidden="true"></i><span class="m-sb-t" aria-hidden="true">Do we have…</span></button>' : '') + '</div>' +
      (cf.length ? '<div class="m-body"><div class="m-cf' + (cf.length === 2 ? ' dos' : '') + '">' + cf.map(Z.htmlCifra).join('') + '</div></div>' : '') +
      '<div class="m-railwrap"><div class="m-rail">' + cartas.map(Z.pintarTarjeta).join('') + '</div></div>' +
      '<div class="m-body"><div class="hou-rot">Your lists</div><button type="button" class="m-item hou-lista" id="houGro"><i class="ti ti-basket" aria-hidden="true"></i>' +
        '<span class="m-item-t">Groceries' + (n ? '<small>' + esc(G().grupos().slice(0, 4).join(', ')) + '</small>' : '') + '</span><span class="m-gc-n">' + (n || '') + '</span><i class="ti ti-chevron-right m-chev" aria-hidden="true"></i></button></div>';
    if (host._html !== html) { host._html = html; host.innerHTML = html; }
    const q = (s) => host.querySelector(s);
    if (q('#mhLoc')) q('#mhLoc').onclick = Z.abrirLocs;
    Z.atarTarjetas(host, cartas);
    cf.forEach(o => { const b = q('[data-cf="' + o.id + '"]'); if (b) b.onclick = o.go; });
    q('#houGro').onclick = lista;
    const bus = q('#houBusca');
    if (bus) {
      // El foco, dentro del mismo toque: si no, el iPhone no abre el teclado.
      bus.onclick = () => { M().ir('groceries-list'); const i = document.querySelector('.m-screen[data-screen="groceries-list"] #miInput'); if (i) i.focus(); };
      if (window.BarStockBandDock) window.BarStockBandDock.enganchar({ pantalla: host, barra: bus, desvanecer: [q('.m-daterow')] });
    }
  }
  const alaVista = () => !!(_host && _host.classList.contains('on'));
  const leer = (f) => { if (G()) G().cargar(f); if (C()) C().cargar(f); if (O()) O().cargar(f); };

  // ── Arranque ─────────────────────────────────────────────────────────

  function montada(b) {
    _banda = b;
    gesto(b);
    pintar();
    vigilarAviso();
  }

  // Lo que se sabía de Groceries en este teléfono sale de su copia, así que
  // casi siempre se entra ya por el lado bueno. Si llega después (un
  // teléfono sin copia, el switch recién encendido o apagado), se corrige
  // estando en un Home; a media faena no se mueve a nadie.
  let _tenia = null;
  function alCambiarDatos() {
    const hay = !!L() && L().hay();
    if (_tenia !== hay) {
      _tenia = hay;
      pintar();
      const a = M() && M().montado() ? M().activa() : '';
      if (a === (enCasa() ? 'home' : L().HOME)) M().ir('home');
      vigilarAviso();
    }
    const mas = document.querySelector('.m-screen[data-screen="more"]');
    if (mas) filaMore(mas);
    if (alaVista()) render(_host);
  }

  function registrar() {
    if (!M() || !L() || !G() || !C() || !P()) return;
    _tenia = L().hay();
    L().alCambiar(pintar);
    [G(), C(), O()].forEach(x => { if (x) x.alCambiar(alCambiarDatos); });
    // El centro y la pestaña Orders dependen de lo contado y lo leído.
    const barra = () => { if (enCasa()) M().refrescarBadges(); };
    C().alCambiar(barra);
    if (O()) O().alCambiar(barra);
    // La píldora sabe cuántas locaciones hay después que el Home.
    const atar = () => { if (MH() && MH().alCambiar) MH().alCambiar(() => { if (alaVista()) render(_host); }); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', atar); else setTimeout(atar, 0);
    M().register({
      id: L().HOME, icon: 'ti-home', label: 'Home', tab: false, lado: 'house', hou: { dibujo: 'home', orden: 10 },
      mount(h) { _host = h; },
      show(h) { h._html = ''; render(h); leer(); },
      regresar(h) { render(h); },
      refrescar(h) { render(h); leer(true); }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', registrar);
  else registrar();

  window.BarStockMobileHouStock = { montada, cambiar, filaMore, boton };
})();
