(() => {
  if (window.BarStockMobileCambiar) return;

  // ── Cambiar de locación en el teléfono (Axel, 2026-12-02, lámina
  //    "Switch location · the screen", tarjeta C2) ──
  //
  // La píldora de locación del Home abría una hoja con los nombres. Ahora
  // abre una PANTALLA (fija, como Counts y TripleSeat) con una tarjeta por
  // locación a la que se tiene acceso y lo de HOY hasta el último Sync:
  // Net sales contra el año pasado (a esta hora), Liquor & wine, Events de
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
  const fecha = (iso) => new Date(iso + 'T12:00:00Z');
  const diaCorto = (iso) => fecha(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  const mesDia = (iso) => fecha(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  // "Nov 24 – 30", y "Nov 30 – Dec 6" si cambia de mes.
  function rotSemana(lunes) {
    const d = H().sumarDias(lunes, 6);
    return mesDia(lunes) + ' – ' + (lunes.slice(5, 7) === d.slice(5, 7) ? String(Number(d.slice(8))) : mesDia(d));
  }
  const DSEM = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const kUsd = (v) => v >= 1000 ? '$' + (v / 1000).toFixed(v >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'k' : '$' + Math.round(v);
  // El logo o las iniciales: la MISMA regla de Settings › Locations.
  function insignia(n) {
    const L = window.BarStockMobileLocations;
    if (L && L.insignia) return L.insignia(n, 'm-lh-logo', 'm-lh-ini');
    return '<span class="m-lh-ini">' + esc(String(n).charAt(0)) + '</span>';
  }

  // ── El estado y las acciones, UNA vez: los usan el teléfono (abajo) y la
  //    ventana del escritorio (desk-cambiar-locacion.js). Cada uno pide su
  //    controlador con lo que hace al cambiar algo (pintar). ──
  // { id, name, toast_restaurant_guid }: lo que espera locaciones-hoy.
  const forma = (l) => ({ id: l.locationId, name: l.name, toast_restaurant_guid: l.toastRestaurantGuid || null, sinBar: l.bar === false });
  // Donde sólo tiene HouStock, sin las ventas del bar: la locación y nada
  // más, ni se leen ni se sincronizan (Axel, 2027-01-01: "no ven las ventas
  // del bar al cambiar de locación, sólo locaciones").
  const conToast = (l) => !l.sinBar && !!String(l.toast_restaurant_guid || '').trim();

  // La lista de locaciones, sin volver a pedirla (Axel, 2026-12-02, con
  // una captura: "es raro entrar y que no haya nada y que después cargue
  // solamente estas tarjetitas y que después se agranden"). Pedirla a la
  // nube al abrir dejaba la pantalla en "Loading…" mientras contestaba. El
  // Home ya la tiene (su píldora la necesita para saber si es botón), el
  // escritorio la lee al tocar la píldora, y la última leída aquí se
  // recuerda mientras la app siga abierta: cambiarla es recargar.
  let _lista = null;
  function listaYaSabida() {
    if (Array.isArray(_lista) && _lista.length) return _lista;
    const MH = window.BarStockMobileHome;
    const l = MH && MH.locaciones && MH.locaciones();
    return Array.isArray(l) && l.length ? l : null;
  }

  // Sin el permiso "Money" (Axel, 2026-12-03: "las locations que solo
  // muestren la locacion, no tarjetas de ningun tipo"): la pantalla y la
  // ventana sólo dicen qué locaciones hay y abren una. Ni ventas, ni la
  // semana, ni Sync, ni eventos, y no se leen: lo que no se enseña no se
  // pide. La regla, la de mobile-home (`veDinero`).
  function veDinero() {
    const g = window.BarStockGuest;
    return !g || !g.puede || g.puede('ver_dinero');
  }

  function controlador(alCambiar) {
    // `k`: cuántas semanas atrás (0, la de hoy); `dia`: el día que enseñan
    // las tarjetas, o null para la semana entera (Axel, 2026-12-03, lámina
    // "Locations · past days", C). De entrada, hoy: lo de siempre. Las
    // lecturas llevan su propio contador (`genV`): cambiar de semana no
    // tiene que dejar colgado un Sync a medias (ése mira `gen`).
    const c = { locs: null, datos: {}, crudos: {}, sync: {}, errSync: {}, todas: false, error: '', gen: 0, genV: 0,
      hoy: null, k: 0, dia: null, veDin: veDinero() };
    const avisar = () => { if (alCambiar) alCambiar(c); };
    c.lunes = () => H().sumarDias(H().lunesDe(c.hoy), -7 * c.k);
    c.incluyeHoy = () => c.k === 0 && (!c.dia || c.dia === c.hoy);
    async function leerUna(l, g) {
      const cr = await H().leerSemana(l, c.lunes(), { hoy: c.hoy });
      if (g !== c.genV) return;
      c.crudos[l.id] = cr;
      c.datos[l.id] = H().vistaDe(cr, c.dia);
      avisar();
    }
    function rehacer() {
      for (const id of Object.keys(c.crudos)) c.datos[id] = H().vistaDe(c.crudos[id], c.dia);
      avisar();
    }
    // Un día: ése en todas las tarjetas; el mismo otra vez, la semana.
    c.verDia = function (f) {
      if (!f || f > c.hoy) return;
      c.dia = c.dia === f ? null : f;
      rehacer();
    };
    c.verSemana = function () { c.dia = null; rehacer(); };
    // -1, la semana de antes; +1, la siguiente. Hasta donde hay ventas
    // cargadas (~90 días) y nunca después de la de hoy.
    c.moverSemana = function (d) {
      const k = c.k - d;
      if (k < 0 || k > H().MAX_ATRAS || !c.locs || !c.veDin) return;
      c.k = k; c.dia = null; c.crudos = {}; c.datos = {};
      const g = ++c.genV;
      avisar();
      return Promise.all(c.locs.filter(l => !l.sinBar).map(l => leerUna(l, g)));
    };
    c.tira = () => H().tira(Object.values(c.crudos), c.lunes(), c.hoy);
    // `dada`: la lista que ya tiene quien abre (la del escritorio).
    c.cargar = async function (dada) {
      const g = ++c.gen;
      const gv = ++c.genV;
      c.error = ''; c.locs = null; c.datos = {}; c.crudos = {}; c.sync = {}; c.errSync = {}; c.todas = false;
      c.hoy = H().diaDeNegocio(Date.now()); c.k = 0; c.dia = c.hoy;
      try {
        const L = window.BarStockLocationAccess;
        if (!L || !L.getAllowedLocations) throw new Error('The app is not fully loaded yet.');
        const ya = (Array.isArray(dada) && dada.length ? dada : null) || listaYaSabida();
        // Sin `await` si ya se sabe: así las tarjetas salen en el mismo
        // pintado que la pantalla.
        const crudas = ya || await L.getAllowedLocations();
        _lista = crudas;
        const todas = crudas.map(forma);
        if (g !== c.gen) return;
        // La de aquí primero; las demás, en el orden de siempre.
        const a = aqui();
        c.locs = todas.filter(l => l.name === a).concat(todas.filter(l => l.name !== a));
        // Ninguna con bar: la pantalla entera, como sin "Money".
        c.veDin = veDinero() && c.locs.some(l => !l.sinBar);
      } catch (e) {
        if (g !== c.gen) return;
        c.error = (e && e.message) || String(e);
        return avisar();
      }
      avisar();
      if (!c.veDin) return;
      await Promise.all(c.locs.filter(l => !l.sinBar).map(l => leerUna(l, gv)));
    };
    // Sincronizar: el servidor mira que tengas acceso. La de aquí avisa a
    // la app (toastSalesUpdated), como el Sync de la tarjeta Sold: el Home
    // y el LIVE leen lo nuevo.
    function trasSync(l, r) {
      if (r.ok) delete c.errSync[l.id]; else c.errSync[l.id] = r.error;
      if (r.ok && l.name === aqui() && window.BarStockEvents && window.BarStockEvents.emit) {
        window.BarStockEvents.emit('toastSalesUpdated', { fecha: (c.datos[l.id] || {}).hoy });
      }
    }
    c.sincronizarUna = async function (id) {
      const l = (c.locs || []).find(x => x.id === id);
      if (!l || l.sinBar || c.sync[id] || !c.veDin) return;
      const g = c.gen;
      c.sync[id] = true; avisar();
      const r = await H().sincronizar(l);
      if (g !== c.gen) return;
      trasSync(l, r);
      await leerUna(l, c.genV);
      delete c.sync[id]; avisar();
    };
    c.sincronizarTodas = async function () {
      if (c.todas || !c.locs || !c.veDin) return;
      const g = c.gen;
      const lista = c.locs.filter(conToast);
      c.todas = true; lista.forEach(l => { c.sync[l.id] = true; }); avisar();
      const rs = await H().sincronizarTodas(lista);
      if (g !== c.gen) return;
      rs.forEach(r => { const l = lista.find(x => x.id === r.id); if (l) trasSync(l, r); });
      await Promise.all(lista.map(l => leerUna(l, c.genV)));
      c.todas = false; lista.forEach(l => { delete c.sync[l.id]; }); avisar();
    };
    c.soltar = function () { c.gen++; };
    return c;
  }

  let _el = null, _c = null, _quitarIrse = null;

  // ── Pintar ──
  // Net sales contra el año pasado (Axel, 2026-12-26: "se supone que
  // debería comparar contra el año pasado"): la píldora de siempre y, al
  // lado, contra qué año, como Sold en el Home ("vs 2025"). Sin ese año
  // cargado no hay píldora y se dice, en vez de volver a "usual". `pre`:
  // las clases de quien pinta (m-lh en el teléfono, dkl en el escritorio).
  function contraAno(a, pre) {
    if (!a) return '';
    const linea = (html, titulo, em) => '<span class="' + pre + '-ano"' + (em ? ' style="--ancho:' + em + '"' : '') + (titulo ? ' title="' + esc(titulo) + '"' : '') + '>' + html + '</span>';
    if (a.estado === 'cerrado') return linea('closed in ' + a.anio);
    if (a.estado === 'falta') {
      return linea(a.anio + (a.faltan < a.de ? ' incomplete' : ' not loaded'),
        a.de > 1 ? a.faltan + ' of ' + a.de + ' days of ' + a.anio + ' are not loaded from Toast' : 'That day of ' + a.anio + ' is not loaded from Toast');
    }
    const p = Math.round(a.dif * 100);
    const pil = (c, t) => '<span class="' + pre + '-pil ' + c + '">' + t + '</span>';
    return linea(p === 0 ? pil('eq', '= ' + a.anio)
      : pil(p > 0 ? 'up' : 'dn', (p > 0 ? '↗' : '↘') + Math.abs(p) + '%') + ' vs ' + a.anio,
      usd(a.net) + ' ' + (a.festivo ? 'on ' + a.festivo + ' ' : 'in ') + a.anio,
      // Con dos cifras, "↗44% vs 2025" mide 7 em; con tres, 7.7 (el CSS).
      Math.abs(p) < 100 ? 7 : 0);
  }
  // La cifra de una caja, entera (Axel, 2026-12-19, lámina "Net sales
  // that fits", A): con seis dígitos ($101,523) no cabía en su tercio de
  // tarjeta y la regla de la caja la cortaba en "$101,5…". Ahora la que no
  // cabe se achica lo justo y las demás quedan igual. `--ancho` es lo que
  // mide el texto en em de Barlow Condensed 900 con cifras tabulares (las
  // de .m-lhoy): cada cifra .54, "$" .463, la coma .233, el punto .246 y
  // la raya .593, más un 2 % de holgura. El CSS lo divide en el ancho de
  // la caja (cqi) y se queda con lo menor: sin medir en el navegador ni
  // repintar, y vale igual con la letra grande o chica de Settings.
  const ANCHOS = { '$': 0.463, ',': 0.233, '.': 0.246, '—': 0.593 };
  function ancho(s) {
    let em = 0;
    for (const ch of String(s)) em += ANCHOS[ch] != null ? ANCHOS[ch] : 0.54;
    return Math.round(em * 1.02 * 1000) / 1000;
  }
  const cifra = (s) => '<b style="--ancho:' + ancho(s) + '">' + s + '</b>';
  function cajas(t, ev) {
    const conEv = ev && ev.estado === 'listo' && ev.n > 0;
    const evCaja = conEv
      ? '<div class="m-lh-c ev"><span class="m-lh-k">Events · ' + ev.n + '</span>' +
        cifra(ev.contrato > 0 ? usd(ev.contrato) : '—') + '<small>≈ in Net sales' +
        (ev.invitados ? ' · ' + ev.invitados + ' guests' : '') + '</small></div>'
      : '';
    return '<div class="m-lh-cajas' + (conEv ? '' : ' dos') + '">' +
      '<div class="m-lh-c"><span class="m-lh-k">Net sales</span>' + cifra(usd(t.net)) + contraAno(t.ano, 'm-lh') + '</div>' +
      '<div class="m-lh-c liq"><span class="m-lh-k">Liquor &amp; wine</span>' + cifra(usd(t.licor)) + '</div>' +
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
  // Mientras lee: la tarjeta YA de su tamaño, con sus cajas y su barra, y
  // el brillo de "On the shelf" del Home (.m-cf-esq) donde irán las
  // cifras; al llegar, las cifras ocupan su sitio y nada crece. Events no
  // se sabe hasta leer y no se dibuja: es una caja más en la misma fila.
  function esqueleto() {
    const e = (c) => '<span class="m-cf-esq ' + c + '"></span>';
    return '<div class="m-lh-cajas dos" aria-label="Loading">' +
      '<div class="m-lh-c"><span class="m-lh-k">Net sales</span><b>' + e('m-lh-esq-v') + '</b>' + e('m-lh-esq-p') + '</div>' +
      '<div class="m-lh-c liq"><span class="m-lh-k">Liquor &amp; wine</span><b>' + e('m-lh-esq-v') + '</b></div></div>' +
      '<div class="m-lh-lin"><b>' + e('m-lh-esq-n') + '</b><span>liquor &amp; wine</span></div>' +
      '<div class="m-lh-barra"></div>' +
      '<div class="m-lh-ley"><span class="liq">Liquor &amp; wine</span><span class="cer">Beer</span><span class="otr">Food &amp; other</span></div>';
  }
  function tarjeta(l) {
    const d = _c.datos[l.id];
    const esAqui = l.name === aqui();
    const t = d && d.toast;
    const girando = !!_c.sync[l.id];
    const cls = 'm-lh-car' + (esAqui ? ' aqui' : '');
    // Sin "Money", o sin el bar de ésta: la locación y nada más.
    if (!_c.veDin || l.sinBar) {
      return '<div class="' + cls + ' sin solo" role="button" tabindex="0" data-abrir="' + esc(l.name) + '">' +
        '<div class="m-lh-cab">' + insignia(l.name) + '<span class="m-lh-n"><b>' + esc(l.name) + '</b>' +
        (esAqui ? '<i class="m-lh-aqui">● You are here</i>' : '') + '</span>' +
        '<i class="ti ti-chevron-right m-lh-go" aria-hidden="true"></i></div></div>';
    }
    if (!conToast(l)) {
      return '<div class="' + cls + ' sin" role="button" tabindex="0" data-abrir="' + esc(l.name) + '">' +
        '<div class="m-lh-cab">' + insignia(l.name) + '<span class="m-lh-n"><b>' + esc(l.name) + '</b>' +
        (esAqui ? '<i class="m-lh-aqui">● You are here</i>' : '') + '<small>No Toast here</small></span>' +
        '<i class="ti ti-chevron-right m-lh-go" aria-hidden="true"></i></div></div>';
    }
    const L = leyenda(_c, d);
    let sub = L.sub, cuerpo = '';
    if (!d) cuerpo = esqueleto();
    else if (L.mal) cuerpo = '<div class="m-lh-mal">' + esc(L.mal) + '</div>';
    else if (L.nada) cuerpo = '<div class="m-lh-nada">' + esc(L.nada) + '</div>';
    else cuerpo = cajas(t, d.eventos) + parte(t);
    if (girando) sub = 'Syncing…';
    if (_c.errSync[l.id]) cuerpo = '<div class="m-lh-mal">Sync failed · ' + esc(_c.errSync[l.id]) + '</div>' + cuerpo;
    // ↻ sólo donde hay algo de hoy que traer: un día pasado ya está cargado.
    const sync = _c.incluyeHoy() || girando
      ? '<button type="button" class="m-lh-sync' + (girando ? ' gira' : '') + '" data-sync="' + esc(l.id) + '" aria-label="Sync ' + esc(l.name) + '"' +
        (girando ? ' disabled' : '') + '><i class="ti ti-refresh" aria-hidden="true"></i></button>' : '';
    return '<div class="' + cls + '" role="button" tabindex="0" data-abrir="' + esc(l.name) + '">' +
      '<div class="m-lh-cab">' + insignia(l.name) + '<span class="m-lh-n"><b>' + esc(l.name) + '</b>' +
      (esAqui ? '<i class="m-lh-aqui">● You are here</i>' : '') + '<small>' + esc(sub) + '</small></span>' +
      sync + '</div>' + cuerpo + '</div>';
  }
  function pintar() {
    if (!_el) return;
    banda();
    if (_c.error) { _el.innerHTML = '<div class="m-lh-car"><div class="m-lh-mal">Could not load your locations · ' + esc(_c.error) + '</div></div>'; return; }
    if (!_c.locs) { _el.innerHTML = '<div class="m-lh-car"><div class="m-lh-nada">Loading…</div></div>'; return; }
    const n = _c.veDin ? _c.locs.filter(conToast).length : 0;
    _el.innerHTML = (n ? semana() : '') + _c.locs.map(tarjeta).join('') +
      (n ? '<div class="m-tx-hueco"></div><button type="button" id="lhSync"' + (_c.todas ? ' disabled' : '') + '>' +
        '<i class="ti ti-refresh" aria-hidden="true"></i> ' + (_c.todas ? 'Syncing…' : 'Sync all · ' + n + ' location' + (n === 1 ? '' : 's')) + '</button>' : '');
  }
  // La línea de debajo del nombre y, sin cifras, por qué: hoy (lo de
  // siempre), otro día o la semana entera. La dicen el teléfono y la
  // ventana del escritorio. { sub, nada?, mal? }
  function leyenda(c, d) {
    const dia = c.dia, esHoy = dia && dia === c.hoy;
    const cuando = !dia ? (c.k === 0 ? 'This week' : 'Week of ' + mesDia(c.lunes())) : esHoy ? 'Today' : diaCorto(dia);
    const t = d && d.toast;
    if (!d) return { sub: 'Reading…' };
    if (t.estado === 'error') return { sub: 'Could not read ' + (esHoy ? 'today' : 'it'), mal: t.error };
    if (t.estado === 'sinHoy') return { sub: esHoy ? 'Not synced today' : cuando,
      nada: esHoy ? 'Nothing from Toast yet today.' : 'No Toast sales loaded for ' + (dia ? 'that day' : 'that week') + '.' };
    if (!dia) return { sub: cuando + ' · ' + (t.sincronizado && !t.completa ? 'synced ' + hora(t.sincronizado)
      : t.abiertos + ' day' + (t.abiertos === 1 ? '' : 's') + ' open') };
    return { sub: cuando + ' · ' + (t.cerrado ? (esHoy ? 'day closed' : 'closed') : 'synced ' + hora(t.sincronizado)) };
  }
  // Lo que dice la banda (o la cabeza de la ventana del escritorio).
  function rotulo(c) {
    const dia = c && c.dia;
    if (c && c.veDin === false) return 'Tap one to open it';
    return !c || (dia && dia === c.hoy) ? 'Today, up to each sync'
      : dia ? diaCorto(dia) : c.k === 0 ? 'This week, up to each sync' : 'Week of ' + rotSemana(c.lunes());
  }

  // La semana arriba, la tira de la tarjeta de Toast (sus mismas clases,
  // .m-ts-sem / .m-ts-g / .m-ts-d): ‹ › de semana en semana, en medio la
  // semana y el total de todas las locaciones (tocarla, la semana entera
  // en cada tarjeta) y una barra por día (tocar uno, ese día; otra vez, la
  // semana). Lo que aún no llega, apagado, a la altura de lo normal.
  function semana() { return tiraHtml(_c, 'm-lh-car m-lh-sem'); }
  // El escritorio la pone en su ventana con sus estilos (bajo #dkCambia).
  function tiraHtml(_c, clase) {
    const T = _c.tira();
    const leyendo = Object.keys(_c.crudos).length < _c.locs.filter(conToast).length;
    const tope = Math.max(1, ...T.map(x => x.futuro ? x.usual || 0 : x.net || 0));
    const total = T.reduce((a, x) => a + (x.net || 0), 0);
    const etq = (_c.k === 0 ? 'This week' : rotSemana(_c.lunes())) + (leyendo ? '' : ' · <b>' + usd(total) + '</b>');
    const alto = (v) => (v ? Math.max(6, v / tope * 100).toFixed(1) : 3) + '%';
    return '<div class="' + clase + '">' +
      '<div class="m-ts-sem" role="group" aria-label="Week">' +
        '<button type="button" class="m-ts-flecha" data-lsem="-1" aria-label="Previous week"' + (_c.k >= H().MAX_ATRAS ? ' disabled' : '') + '><i class="ti ti-chevron-left" aria-hidden="true"></i></button>' +
        '<button type="button" class="m-ts-semt' + (_c.dia ? '' : ' on') + '" data-lsemt>' + etq + '</button>' +
        '<button type="button" class="m-ts-flecha" data-lsem="1" aria-label="Next week"' + (_c.k <= 0 ? ' disabled' : '') + '><i class="ti ti-chevron-right" aria-hidden="true"></i></button>' +
      '</div>' +
      '<div class="m-ts-g">' + T.map(x => x.futuro
        ? '<div class="m-ts-b fut" aria-hidden="true"><em></em><i style="height:' + alto(x.usual) + '"></i></div>'
        : '<div class="m-ts-b' + (_c.dia === x.fecha ? ' on' : '') + (x.net ? '' : ' vacio') + '" data-ld="' + x.fecha + '" role="button" tabindex="0" aria-label="' +
          esc(diaCorto(x.fecha)) + ': ' + (x.net == null ? 'not loaded' : usd(x.net)) + '"><em>' + (x.net ? kUsd(x.net) : '') + '</em><i style="height:' + alto(leyendo ? 0 : x.net) + '"></i></div>').join('') +
      '</div>' +
      '<div class="m-ts-d">' + T.map(x => '<span class="' + (x.futuro ? 'fut' : _c.dia === x.fecha ? 'on' : '') + '">' +
        (x.fecha === _c.hoy ? 'Today' : DSEM[fecha(x.fecha).getUTCDay()]) + '</span>').join('') + '</div>' +
      '</div>';
  }
  function banda() {
    const m = M();
    if (!m || !m.enBanda) return;
    m.enBanda('Locations', rotulo(_c));
    if (m.alVolverBanda) m.alVolverBanda(cerrar);
  }

  // Abrir otra locación: lo mismo que hacía la hoja (recargar, porque media
  // app lleva la locación en sus consultas y su caché).
  function abrirLocacion(nombre, alQuedarse) {
    if (nombre === aqui()) return (alQuedarse || cerrar)();
    const L = window.BarStockLocationAccess;
    if (!L || !L.setActiveLocationName) return;
    L.setActiveLocationName(nombre);
    window.location.reload();
  }

  function alTocar(ev) {
    if (ev.target.closest('#lhSync')) return _c.sincronizarTodas();
    const fl = ev.target.closest('[data-lsem]');
    if (fl) return fl.disabled ? null : _c.moverSemana(Number(fl.dataset.lsem));
    if (ev.target.closest('[data-lsemt]')) return _c.verSemana();
    const b = ev.target.closest('[data-ld]');
    if (b) return _c.verDia(b.dataset.ld);
    const s = ev.target.closest('[data-sync]');
    if (s) return _c.sincronizarUna(s.dataset.sync);
    const c = ev.target.closest('[data-abrir]');
    if (c) abrirLocacion(c.dataset.abrir);
  }
  function alTecla(ev) {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    const b = ev.target.closest && ev.target.closest('[data-ld]');
    if (b && ev.target === b) { ev.preventDefault(); return _c.verDia(b.dataset.ld); }
    const c = ev.target.closest && ev.target.closest('[data-abrir]');
    if (c && ev.target === c) { ev.preventDefault(); abrirLocacion(c.dataset.abrir); }
  }

  function cerrar() {
    if (_c) _c.soltar();
    if (_el) _el.remove();
    _el = null; _c = null;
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
    _c = controlador(pintar);
    pintar();
    _c.cargar();
  }

  window.BarStockMobileCambiar = { abrir, cerrar, abierta: () => !!_el,
    // Lo que comparte con la ventana del escritorio.
    controlador, veDinero, abrirLocacion, aqui, conToast, hora, usd, pct, contraAno, leyenda, rotulo, tiraHtml,
    _estado: () => (_c ? { locs: _c.locs, datos: _c.datos, sync: _c.sync, errSync: _c.errSync } : {}) };
})();
