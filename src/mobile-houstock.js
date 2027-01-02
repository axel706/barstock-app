(() => {
  if (window.BarStockMobileHouStock) return;

  // ── HouStock en el teléfono ──────────────────────────────────────────
  //
  // El otro lado de la app (lado.js): su logo, cómo se cambia y su Home.
  // Láminas "Logo de HouStock Pro" (Axel, 2027-01-01: "La gemela") y
  // "Pantallas de HouStock Pro". Groceries ya estaba hecho y sus pantallas
  // son las mismas: aquí no se lee ni se escribe ninguna tabla.
  //
  // Sólo existe lo que hay: una categoría (house-categorias.js) entra en el
  // Home al tener su primer producto ("no puedes tener nada más ahí una
  // barra vacía").

  const L = () => window.BarStockLado;
  const M = () => window.BarStockMobile;
  const MH = () => window.BarStockMobileHome;
  const G = () => window.BarStockGroceries;
  const B = () => window.BarStockCategorias;
  const MC = () => window.BarStockMobileCategorias;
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
  // La gemela es el mismo logo con otra palabra y otros colores. Las dos
  // cosas van en el MISMO elemento (`marca-hou`, houstock.css) y se pone uno
  // nuevo, no se retoca el que hay: los colores colgaban de <html> y la
  // palabra se cambiaba aparte, y Axel vio en su iPhone "BarStock" con los
  // colores de HouStock (2027-01-01). El logo vive en su propia capa; una
  // nueva se pinta entera, sin nada de la anterior.
  function ponerLogo(casa) {
    const viejo = _banda && _banda.querySelector('.m-logo');
    if (!viejo || viejo.classList.contains('marca-hou') === casa) return;
    const n = viejo.cloneNode(true);
    n.firstChild.nodeValue = casa ? 'Hou' : 'Bar';
    n.classList.toggle('marca-hou', casa);
    viejo.replaceWith(n);
  }
  function pintar() {
    const casa = enCasa(), de = document.documentElement;
    de.classList.toggle('bs-hou', casa);
    de.classList.toggle('bs-dos-lados', !!L() && L().dos());
    ponerLogo(casa);
    if (M()) M().refrescarBadges();
    const mas = document.querySelector('.m-screen[data-screen="more"]');
    if (mas) filaMore(mas);
  }

  function cambiar() {
    if (!L() || !L().dos() || !M()) return;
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
      if (!L() || !L().dos() || !e.touches || e.touches.length !== 1) { soltar(); return; }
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
      if (e.pointerType !== 'mouse' || e.button !== 0 || !L() || !L().dos()) return;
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
    if (_av || visto() || !_banda || !L() || !L().dos() || L().estrenado() || enCasa()) return;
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
    b.hidden = !(L() && L().dos());
    const a = enCasa() ? 'bar' : 'house';
    if (b.dataset.a !== a) {
      b.dataset.a = a;
      b.innerHTML = img(a) + '<span class="m-item-t">Switch to ' + (a === 'bar' ? 'BarStock' : 'HouStock') + '</span><i class="ti ti-chevron-right m-chev" aria-hidden="true"></i>';
    }
    b.onclick = cambiar;
    // Usage: con dos conteos hay algo que decir; antes no sale. Entra por
    // la categoría que tenga algo.
    const u = host.querySelector('#mMoreUso'), MU = window.BarStockMobileGroceriesUse;
    if (!u) return;
    const con = enCasa() && MU ? B().visibles().map(j => ({ j, L: j.u().usados() })).filter(x => x.L.length) : [];
    const suben = con.reduce((n, x) => n + x.L.filter(y => y.r.sube).length, 0), n = host.querySelector('#mMoreUsoN');
    u.hidden = !con.length;
    n.hidden = !suben; n.textContent = suben || '';
    u.onclick = () => { if (!con.some(x => x.j === B().actual())) B().poner(con[0].j.k); MU.abrir(); };
  }

  // ── El botón del centro: contar ──────────────────────────────────────
  // El mismo sitio y las mismas reglas que el escáner del bar: apagado
  // dice por qué, y late con un conteo a medias. Con varias categorías
  // pregunta cuál, y de cada una dice cómo va.
  const llenas = () => B().visibles().filter(j => j.g().estado().items.length);
  // Una que aún no ha leído sus conteos no estorba a las demás.
  const contables = () => llenas().filter(j => j.c().estado().hay);
  const sumar = (L, f) => L.reduce((n, x) => n + f(x), 0);
  // Una pieza de esa categoría: la pantalla que abra habla de ella.
  const en = (j, fn) => () => { B().poner(j.k); fn(); };
  const abierta = (j) => !!j.c().estado().cuenta;
  function como(j) {
    const u = j.c().estado().cerrados[0];
    if (abierta(j)) { const r = j.c().resumen(); return 'In progress, ' + r.contados + ' of ' + r.total; }
    return j.c().alDia() ? 'Counted ' + diaCorto(u.closedAt) : u ? 'Not counted since ' + diaCorto(u.closedAt) : 'Not counted yet';
  }
  function contar(js) { MC().elegir('What are you counting?', js, como, j => en(j, P().contar)()); }

  function boton() {
    const js = contables(), puede = !!P() && P().puede('contar'), ok = js.length > 0;
    return {
      activo: puede && ok, aMedias: js.some(abierta), nombre: js.length === 1 ? 'Count ' + js[0].n.toLowerCase() : 'Count',
      tocar: () => {
        const D = window.BarStockDialog;
        if (!puede) { if (D) D.avisar({ titulo: 'Counting is off for your account.', cuerpo: 'Ask the owner if you need to count.', soloAviso: true }); return; }
        if (!ok) { lista(); return; }
        contar(js);
      }
    };
  }

  const lista = () => M().ir('groceries-list');

  // ── El Home ──────────────────────────────────────────────────────────
  //
  // El del bar con lo de la casa: las cifras, una tarjeta por categoría (la
  // de Groceries es la MISMA que sale en el bar, con otro color) y las
  // listas.
  //
  // Aquí no hay entrada de Groceries (Axel, 2027-01-01, al probarlo: "esta
  // pantalla debe ser inventory, orders se va a orders, counts se va a
  // counts"), así que el segundo botón de la tarjeta no es Manage: con la
  // semana contada, contar otra vez; si no, la lista.
  function carta(j) {
    const t = B().con(j, () => window.BarStockMobileGroceries.tarjeta());
    if (!t) return null;
    const contarla = en(j, () => P().contar()), ver = en(j, lista), c = Object.assign({}, t, { tono: 'hou', abre: ver, go: en(j, t.go) });
    if (c.btn === 'Open') { c.go = ver; return c; }
    delete c.btn2; delete c.go2;
    if (t.contado && P().puede('contar')) Object.assign(c, { btn2: 'Count again', go2: contarla });
    else if (t.contado != null) Object.assign(c, { btn2: 'Inventory', go2: ver });
    // Contar no saca del Home, como el escáner del bar.
    if (t.contado === false) c.go = contarla;
    return c;
  }

  // Las cifras, de una categoría o de todas juntas. Con varias, tocarlas
  // lleva a la que tenga algo, y si son más de una pregunta cuál.
  function cifras(js) {
    const una = js.length === 1 ? js[0] : null, quien = una ? una.n : 'All lists', cuenta = P().puede('contar'), out = [];
    const hub = () => M().ir('groceries'), prods = (n) => (n === 1 ? 'product' : 'products');
    const reporte = (j, tab) => en(j, () => { hub(); P().abrirReporte(j.c().estado().cerrados[0].id, tab); })();
    const pds = js.map(j => ({ j, pd: B().con(j, () => P().pedir()) })).filter(x => x.pd);
    if (pds.length) {
      const faltan = pds.filter(x => x.pd.n), hechas = pds.filter(x => x.pd.ya), n = sumar(faltan, x => x.pd.n);
      if (!n && hechas.length) {
        const h = hechas.reduce((a, b) => (b.pd.ya.createdAt > a.pd.ya.createdAt ? b : a));
        out.push({ k: 'Ordered', s: h.j.n, v: diaCorto(h.pd.ya.createdAt), d: 'by count', btn: 'See it', go: en(h.j, () => MO().verLista()) });
      } else out.push({ k: 'To order', s: faltan.length === 1 ? faltan[0].j.n : quien, v: n, d: prods(n), btn: 'Order',
        go: () => MC().elegir('Which order?', (faltan.length ? faltan : pds).map(x => x.j), j => { const k = pds.find(x => x.j === j).pd.n; return k + ' ' + prods(k) + ' to order'; }, j => en(j, () => MO().abrir())()) });
    }
    const abiertas = js.filter(abierta), dia = js.filter(j => j.c().alDia()), con = js.filter(j => j.c().estado().cerrados.length), faltan = js.filter(j => !j.c().alDia());
    const ult = (j) => j.c().estado().cerrados[0];
    if (abiertas.length) {
      const R = abiertas.map(j => j.c().resumen());
      out.push({ k: 'Counting', s: abiertas.length === 1 ? abiertas[0].n : abiertas.length + ' lists', v: sumar(R, r => r.contados), d: 'of ' + sumar(R, r => r.total), btn: cuenta ? 'Resume' : 'Open',
        go: cuenta ? () => contar(abiertas) : en(abiertas[0], hub) });
    } else if (una && dia.length) { const u = ult(una); out.push({ k: 'Counted', s: diaCorto(u.closedAt), v: u.counted, d: 'of ' + u.products, btn: 'See it', go: () => reporte(una) }); }
    else if (una) { const u = ult(una), n = una.g().estado().items.length; out.push({ k: 'To count', s: una.n, v: n, d: u ? 'since ' + diaCorto(u.closedAt) : 'first count', btn: cuenta ? 'Count' : 'Open', go: cuenta ? () => contar(js) : en(una, lista) }); }
    else if (!faltan.length) out.push({ k: 'Counted', s: quien, v: dia.length, d: 'of ' + js.length + ' lists', btn: 'See them', go: hub });
    else out.push({ k: 'To count', s: faltan.length === 1 ? faltan[0].n : 'This week', v: faltan.length, d: 'of ' + js.length + ' lists', btn: cuenta ? 'Count' : 'Open', go: cuenta ? () => contar(faltan) : hub });
    if (con.length) {
      const fuera = con.filter(j => ult(j).outs), n = sumar(fuera, j => ult(j).outs), de = fuera.length ? fuera : con;
      out.push({ k: 'Out', s: una ? diaCorto(ult(una).closedAt) : fuera.length === 1 ? fuera[0].n : quien, v: n, d: n ? 'nothing left' : 'all in stock', btn: n ? 'See them' : 'See it',
        go: () => MC().elegir(n ? 'What ran out' : 'Which count?', de, j => (ult(j).outs ? ult(j).outs + ' out, ' : '') + 'counted ' + diaCorto(ult(j).closedAt), j => reporte(j, n ? 'out' : 'all')) });
    } else out.push({ k: 'Products', s: quien, v: sumar(js, j => j.g().estado().items.length), d: sumar(js, j => j.g().estado().items.filter(i => i.par != null).length) + ' with a par', btn: 'Open', go: lista });
    return out.map((o, i) => Object.assign({ id: 'hou' + i, sTono: 'm-cf-neu' }, o));
  }

  function render(host) {
    if (!host || !MH() || !B()) return;
    _host = host;
    // Quien sólo tiene HouStock, en una locación que lo apagó: no hay otro
    // lado al que mandarla, así que se dice.
    if (L() && L().solo() && !L().hay() && G().estado().listo) {
      const off = '<div class="m-body"><div class="m-daterow"><span class="m-day">' + esc(MH().saludo()) + '</span>' + MH().piezas.pildora() + '</div>' +
        '<div class="m-item hou-apagado"><span class="m-item-t">HouStock is off in this location<small>Ask the owner to turn it on in Settings, or switch to another location.</small></span></div></div>';
      if (host._html !== off) { host._html = off; host.innerHTML = off; }
      const p = host.querySelector('#mhLoc');
      if (p) p.onclick = MH().piezas.abrirLocs;
      return;
    }
    const js = llenas(), n = js.length, Z = MH().piezas;
    // Lo ya contado, al final, como en el Home del bar.
    const cartas = (n ? js : [B().visibles()[0]]).map(carta).filter(Boolean).sort((a, b) => (a.contado ? 1 : 0) - (b.contado ? 1 : 0));
    const cc = contables(), cf = cc.length ? cifras(cc) : [];
    const fila = (j) => { const k = j.g().estado().items.length; return '<button type="button" class="m-item hou-lista" data-j="' + esc(j.k) + '"><i class="ti ti-' + (j.fija ? 'basket' : 'package') + '" aria-hidden="true"></i>' +
      '<span class="m-item-t">' + esc(j.n) + '<small>' + esc(k ? j.g().grupos().slice(0, 4).join(', ') : 'No products yet') + '</small></span><span class="m-gc-n">' + (k || '') + '</span><i class="ti ti-chevron-right m-chev" aria-hidden="true"></i></button>'; };
    const html = '<div class="m-body"><div class="m-daterow"><span class="m-day">' + esc(MH().saludo()) + '</span>' + Z.pildora() + '</div>' +
      (n ? '<button type="button" class="m-searchbar m-vidrio m-sb-home" id="houBusca" aria-label="Search the list"><i class="ti ti-search" aria-hidden="true"></i><span class="m-sb-t" aria-hidden="true">Do we have…</span></button>' : '') + '</div>' +
      (cf.length ? '<div class="m-body"><div class="m-cf' + (cf.length === 2 ? ' dos' : '') + '">' + cf.map(Z.htmlCifra).join('') + '</div></div>' : '') +
      '<div class="m-railwrap"><div class="m-rail">' + cartas.map(Z.pintarTarjeta).join('') + '</div></div>' +
      '<div class="m-body"><div class="hou-rot"><span>Your lists</span>' + (MC().puedeEditar() ? '<button type="button" id="houNueva"><i class="ti ti-plus" aria-hidden="true"></i> New category</button>' : '') + '</div>' + B().visibles().map(fila).join('') + '</div>';
    if (host._html !== html) { host._html = html; host.innerHTML = html; }
    const q = (s) => host.querySelector(s);
    if (q('#mhLoc')) q('#mhLoc').onclick = Z.abrirLocs;
    Z.atarTarjetas(host, cartas);
    cf.forEach(o => { const b = q('[data-cf="' + o.id + '"]'); if (b) b.onclick = o.go; });
    host.querySelectorAll('[data-j]').forEach(b => { b.onclick = () => { B().poner(b.dataset.j); lista(); }; });
    if (q('#houNueva')) q('#houNueva').onclick = () => MC().nombrar(null, lista);
    const bus = q('#houBusca');
    if (bus) {
      // El foco, dentro del mismo toque: si no, el iPhone no abre el teclado.
      bus.onclick = () => { M().ir('groceries-list'); const i = document.querySelector('.m-screen[data-screen="groceries-list"] #miInput'); if (i) i.focus(); };
      if (window.BarStockBandDock) window.BarStockBandDock.enganchar({ pantalla: host, barra: bus, desvanecer: [q('.m-daterow')] });
    }
  }
  const alaVista = () => !!(_host && _host.classList.contains('on'));
  // Groceries y, detrás, las demás: cada una lee lo suyo.
  const leer = (f) => { const g = B().juegos()[0]; [g.g(), g.c(), g.o()].forEach(x => x.cargar(f)); B().cargar(f); };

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
    if (!M() || !L() || !B() || !MC() || !P()) return;
    _tenia = L().hay();
    L().alCambiar(pintar);
    if (window.BarStockAcceso) window.BarStockAcceso.alCambiar(alCambiarDatos);
    // El centro y la pestaña Orders dependen de lo contado y lo leído.
    const todo = () => { alCambiarDatos(); if (enCasa()) M().refrescarBadges(); };
    const g = B().juegos()[0];
    [g.g(), g.c(), g.o(), B()].forEach(x => x.alCambiar(todo));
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
