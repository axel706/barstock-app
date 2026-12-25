(() => {
  if (window.BarStockMobileSales) return;

  // ── Toast Sales: "All products" y "Full report" ──────────────────────
  //
  // Desde el 2026-12-01 ya no son hojas: son las pestañas Products y Money
  // de la pantalla Toast (abajo, "La pantalla Toast del teléfono"). Lo de
  // cada una sigue como se decidió entonces:
  //
  // Axel, 2026-11-12, sobre lámina. La tarjeta Toast Sales del Home sólo
  // enseña las tres más vendidas del día; "All products" abre una hoja
  // sobre el Home con TODO lo vendido ese día en botellas, del que más al
  // que menos, contra lo normal de ese producto ese día de la semana.
  //
  //   · Arriba, los mismos siete días que la tarjeta, en pastillas. Abre
  //     en el día que estaba elegido en la tarjeta.
  //   · El total del día y cómo va contra lo normal (el mismo de la
  //     tarjeta: sale de toast-sales.resumir).
  //   · Un filtro por nombre.
  //   · Cada producto, con su proveedor, una barrita de tamaño y la
  //     diferencia contra lo normal: la mediana de run-out para ese día
  //     de la semana (live-cache.medianas), el mismo número con que se
  //     calcula cuándo se acaba.
  //   · Tocar un producto abre su ficha.
  //
  // "Full report", desde la vista $: las mismas pastillas; el Net sales
  // del día partido en licor (con cócteles) y vino; y dos secciones con
  // cada artículo de Toast vendido ese día, cuántos y cuánto, y qué parte
  // del día es. Los cócteles salen como cócteles: su precio no se reparte
  // entre botellas (Axel). Al pie, lo que el dinero deja fuera —la
  // cerveza, el open bar— con su importe, para que no desaparezca en
  // silencio. Un artículo de Toast no es un producto del inventario:
  // sus filas no abren ficha.
  //
  // Los números los hace toast-sales.js; aquí sólo se pinta.

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const b1 = (n) => String(Math.round((Number(n) || 0) * 10) / 10);
  const norm = (s) => typeof window.normalizeName === 'function'
    ? window.normalizeName(s || '') : String(s || '').toLowerCase().trim();
  const master = () => (window.state && window.state.master) || [];
  const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fechaCorta = (f) => { const d = new Date(f + 'T12:00:00Z'); return M[d.getUTCMonth()] + ' ' + d.getUTCDate(); };

  // _dia: un día de la semana (0 = lunes … 6 = domingo) o 'sem' (la
  // semana entera). _atras: qué semana (0 = la de hoy). Los dos llegan de
  // la tarjeta del Home: la hoja abre en lo mismo que estaba elegido.
  let _dia = 0, _atras = 0, _q = '', _vista = 'botellas';
  // Hoy se llama "Today" y la semana entera, por sus fechas, como en la
  // tarjeta del Home.
  const nomDia = (x) => x.semana ? x.dia : x.esHoy ? 'Today' : x.dia;
  const dinero0 = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('en-US');

  // ── Las cuentas que comparten la hoja y la pantalla Sales del
  // escritorio (desk-sales.js, Axel 2026-11-25, lámina A) ────────────────
  //
  // Cómo va un día (o la semana) contra lo normal. Hoy cargado a medias,
  // o la semana en curso, no están cerrados: compararlos en % contra uno
  // entero mentiría. Devuelve { txt, tono } (tono: 'up', 'dn' o '').
  function comparar(d, vista) {
    const din = vista === 'dinero';
    const v = din ? d.dinero : d.botellas;
    const n = din ? d.normalDinero : d.normalBotellas;
    const txt = d.semana && d.parcial ? 'So far this week'
      : d.parcial ? 'So far today'
      : d.esHoy && !d.cargado ? 'Not synced yet today'
      : !d.cargado ? (d.semana ? 'No data for this week' : 'No data for this day')
      : !v && !n ? 'Closed'
      : n ? ((v - n) / n * 100 >= 0 ? '↗ ' : '↘ ') + Math.abs(Math.round((v - n) / n * 100)) + '% vs usual' + (d.semana ? '' : ' ' + d.dia)
      : '';
    return { txt, tono: n && txt && !d.parcial && d.cargado ? (v >= n ? 'up' : 'dn') : '' };
  }

  // Un producto contra lo normal: la mediana de run-out para ese día de la
  // semana (live-cache.medianas), o la suma de las siete para la semana
  // entera; la semana en curso no se compara. { txt, tono, usual, r }.
  function vsUsual(nombre, botellas, d) {
    const LC = window.BarStockLiveCache;
    const r = master().find(m => m && m.item === nombre);
    const med = r && LC && LC.medianas ? LC.medianas(r) : null;
    const w = new Date(d.fecha + 'T12:00:00Z').getUTCDay();
    const usual = !med ? null : d.semana ? (d.parcial ? null : med.reduce((a, b) => a + (Number(b) || 0), 0)) : med[w];
    const dif = usual === null || usual === undefined ? null : botellas - usual;
    const txt = dif === null ? '' : Math.abs(dif) < 0.05 ? '— usual' : (dif > 0 ? '↗ ' : '↘ ') + b1(Math.abs(dif));
    const tono = dif === null || Math.abs(dif) < 0.05 ? 'eq' : dif > 0 ? 'up' : 'dn';
    return { txt, tono, usual, dif, r };
  }

  // Lo que el dinero deja fuera (la cerveza, el open bar) y las líneas sin
  // precio, en palabras: no desaparecen en silencio.
  function pies(V, fechas, d) {
    const TS = window.BarStockToastSales;
    const fuera = TS && TS.fuera ? TS.fuera(V.base, fechas) : [];
    const out = [];
    if (fuera.length) out.push('Not in this report: ' + fuera.map(x => x.categoria + ' ' + dinero0(x.dinero)).join(' · '));
    if (d.sinPrecio) out.push(d.sinPrecio + ' line' + (d.sinPrecio === 1 ? '' : 's') + ' came without a price and ' + (d.sinPrecio === 1 ? 'is' : 'are') + ' not counted.');
    return out;
  }

  // ── La pantalla Toast del teléfono (Axel, 2026-12-01, lámina "Toast on
  // the phone · a screen of its own", B) ────────────────────────────────
  //
  // Las dos hojas de antes (All products y Full report) son ahora UNA
  // pantalla, como la de TripleSeat: fija sobre el Home, con "Toast" y su
  // atrás en la banda. Arriba la semana con ‹ ›, tres cifras (botellas y
  // dinero contra lo normal, y el mejor día o cuántos productos) y los
  // siete días en barras con la raya de lo normal: tocar uno filtra,
  // tocarlo otra vez vuelve a la semana. Debajo, tres pestañas:
  //   · Products: TODO lo vendido en botellas, con su filtro, contra lo
  //     normal de ese producto (lo de "All products").
  //   · Money: el Net sales en licor y vino y cada artículo de Toast (lo
  //     de "Full report").
  //   · Week: lo normal de cada día de la semana (la raya de las barras,
  //     la mediana de las semanas enteras) y el total de las últimas 8.
  // Las pestañas deciden botellas o dinero: no hay Bottles | $ aquí (lo
  // repetían). "All products" de la tarjeta abre en Products y "Full
  // report" en Money, en la misma semana y día. Nada escribe.
  let _el = null, _V = null, _quitarIrse = null;
  // Sin el permiso "Money" (Axel, 2026-12-03, lámina A: botellas en vez de
  // dólares), sólo botellas: sin la pestaña Money, sin el neto en las
  // cifras ni en Week. La usa también Sales del escritorio.
  function veDinero() {
    const g = window.BarStockGuest;
    return !g || !g.puede || g.puede('ver_dinero');
  }
  // Year (Axel, 2026-12-16, lámina "Sales · vs last year", "year with
  // one week on top") es todo dinero: sin "Money", no sale. Las cuentas,
  // en ventas-ano.js; sin él cargado, tampoco.
  const veAno = () => veDinero() && !!window.BarStockVentasAno;
  const MB = () => window.BarStockMobile;
  const LOGO = '<img class="m-trip-logo m-tsc-logo" src="assets/brands/toast.png" width="307" height="78" alt="Toast">';

  function cerrar() {
    const h = document.getElementById('mSheet');
    if (h && h.querySelector('.m-vl')) h.remove();
    if (!_el) return;
    _el.remove(); _el = null; _V = null; _ano = null;
    if (_quitarIrse) { _quitarIrse(); _quitarIrse = null; }
    const m = MB();
    if (m && m.salirBanda) m.salirBanda();
    if (m && m.sinPestana) m.sinPestana(false);
  }

  // o = { vista: 'botellas' | 'dinero' | 'semana' | 'ano', atras: semana, dia: 0–6 | 'sem',
  //       q, y: el filtro y lo rodado, al volver de una ficha }
  function abrir(o) {
    o = o || {};
    // En el escritorio, su pantalla (desk-sales.js), no la del teléfono
    // (Axel, 2026-11-25: "no tiene una pantalla dedicada de escritorio").
    // El escritorio es donde no está el armazón del teléfono (body.m-shell).
    const DS = window.BarStockDeskSales;
    if (DS && DS.abrir && document.body && !document.body.classList.contains('m-shell')) return DS.abrir(o);
    const TS = window.BarStockToastSales;
    if (!TS) return;
    return TS.ahora().then(V => {
      // La misma semana de lunes a domingo que la tarjeta del Home
      // (2026-11-14): llega por cuántas semanas atrás y el día por su
      // posición, así que es el mismo día.
      _atras = Math.max(0, Number(o.atras) || 0);
      const W = TS.semanaCal(V, _atras);
      if (!W) return;
      _dia = o.dia === 'sem' ? 'sem' : o.dia == null || o.dia > 6 || W.dias[o.dia].futuro ? 'sem' : o.dia;
      _q = o.q || '';
      _vista = o.vista === 'dinero' && veDinero() ? 'dinero' : o.vista === 'ano' && veAno() ? 'ano' : o.vista === 'semana' ? 'semana' : 'botellas';
      if (!_el) {
        const donde = document.getElementById('mScreens') || document.body;
        _el = document.createElement('div');
        _el.className = 'm-tsc';
        _el.addEventListener('click', alTocar);
        donde.appendChild(_el);
        // Cualquier pestaña de abajo la cierra y lleva a la suya (como
        // TripleSeat y Counts).
        const m = MB();
        if (m && m.alIrse) _quitarIrse = m.alIrse(cerrar);
        if (m && m.sinPestana) m.sinPestana(true);
      }
      _V = V;
      pintar();
      if (o.y) _el.scrollTop = o.y;
    }).catch(e => console.warn('[ventas] la pantalla de Toast', e));
  }

  function banda(W) {
    const m = MB();
    if (!m || !m.enBanda) return;
    m.enBanda('Toast', W ? W.etiqueta : '');
    if (m.alVolverBanda) m.alVolverBanda(cerrar);
  }

  // Lo de arriba: ‹ la semana ›, las tres cifras y los siete días.
  function htmlArriba(W, d) {
    const TS = window.BarStockToastSales;
    const maxAtras = TS.semanasAtras ? TS.semanasAtras(_V) : 0;
    const esSem = _dia === 'sem';
    const din = _vista === 'dinero';
    const valor = (x) => din ? x.dinero : x.botellas;
    const normal = (x) => din ? x.normalDinero : x.normalBotellas;
    const sem = W.dias;
    const tope = Math.max(1e-9, ...sem.map(x => Math.max(valor(x) || 0, normal(x) || 0)));
    const pct = (n) => Math.max(0, Math.min(100, (n / tope) * 100)).toFixed(1) + '%';
    const cB = comparar(d, 'botellas'), cD = comparar(d, 'dinero');
    const corta = (c) => c.txt.replace(/ vs usual.*$/, '');
    const pasados = sem.filter(x => !x.futuro && x.cargado);
    const mejor = pasados.length ? pasados.reduce((a, b) => (b.botellas > a.botellas ? b : a)) : null;
    const n = TS.masVendido(_V.base, esSem ? W.fechas : d.fecha, 'botellas').length;
    const tercera = esSem
      ? (mejor && mejor.botellas ? `<b>${esc(mejor.dia)}</b>best day · ${b1(mejor.botellas)}` : '<b>—</b>best day')
      : `<b>${n}</b>product${n === 1 ? '' : 's'}`;
    // Sin dinero, las otras dos cifras son de botellas: el mejor día de la
    // semana y cuántos productos (en un día, la parte de la semana que
    // fue ese día), para que sigan siendo tres y nada se mueva.
    const nSem = TS.masVendido(_V.base, W.fechas, 'botellas').length;
    const parte = W.total.botellas ? Math.round(d.botellas / W.total.botellas * 100) : 0;
    const sinDinero = esSem
      ? `<div>${tercera}</div><div><b>${nSem}</b>product${nSem === 1 ? '' : 's'}</div>`
      : `<div><b>${n}</b>product${n === 1 ? '' : 's'}</div><div><b>${parte}%</b>of the week</div>`;
    return `<div class="m-trip-car m-tsc-car">
      <div class="m-trip-cab">${LOGO}<span>${din ? 'Net sales' : 'Bottles sold'}</span></div>
      <div class="m-ts-sem" role="group" aria-label="Week">
        <button type="button" class="m-ts-flecha" data-vsem="1" aria-label="Previous week"${_atras >= maxAtras ? ' disabled' : ''}><i class="ti ti-chevron-left" aria-hidden="true"></i></button>
        <button type="button" class="m-ts-semt${esSem ? ' on' : ''}" data-vsemt aria-pressed="${esSem}">${esc(W.etiqueta)} · <b>${din ? dinero0(W.total.dinero) : b1(W.total.botellas) + ' btl'}</b></button>
        <button type="button" class="m-ts-flecha" data-vsem="-1" aria-label="Next week"${_atras <= 0 ? ' disabled' : ''}><i class="ti ti-chevron-right" aria-hidden="true"></i></button>
      </div>
      <div class="m-tsc-cifs">
        <div><b>${b1(d.botellas)}</b>bottles${cB.txt ? ` <em class="${cB.tono}">${esc(corta(cB))}</em>` : ''}</div>
        ${veDinero() ? `<div><b>${dinero0(d.dinero)}</b>net${cD.txt ? ` <em class="${cD.tono}">${esc(corta(cD))}</em>` : ''}</div>
        <div>${tercera}</div>` : sinDinero}
      </div>
      <div class="m-ts-g m-tsc-g">
        ${sem.map((x, k) => x.futuro ? `<div class="m-ts-b fut" aria-hidden="true"></div>` : `
          <div class="m-ts-b${!esSem && k === _dia ? ' on' : ''}" data-vd="${k}" role="button" tabindex="0"
               aria-label="${esc(nomDia(x))}: ${din ? dinero0(x.dinero) : b1(x.botellas) + ' bottles'}">
            ${din ? `<i class="vino" style="height:${pct(x.vino)}"></i><i class="licor" style="height:${pct(x.licor)}"></i>`
                  : `<i style="height:${pct(x.botellas)}"></i>`}
            ${normal(x) !== null && normal(x) !== undefined ? `<u style="bottom:${pct(normal(x))}"></u>` : ''}
          </div>`).join('')}
      </div>
      <div class="m-ts-d">${sem.map((x, k) => `<span class="${x.futuro ? 'fut' : !esSem && k === _dia ? 'on' : ''}">${esc(nomDia(x))}</span>`).join('')}</div>
    </div>`;
  }

  function pintar() {
    if (!_el || !_V) return;
    if ((_vista === 'dinero' && !veDinero()) || (_vista === 'ano' && !veAno())) _vista = 'botellas';
    const TS = window.BarStockToastSales;
    const W = TS.semanaCal(_V, _atras);
    if (!W) return;
    banda(W);
    const esSem = _dia === 'sem';
    const d = esSem ? W.total : W.dias[_dia];
    // El campo del filtro se conserva entre pintados: rehacerlo en cada
    // letra le quitaría el foco (y en el iPhone, el teclado).
    const q = _el.querySelector('#mvQ');
    const conFoco = q && document.activeElement === q;
    _el.innerHTML = htmlArriba(W, d) +
      `<div class="m-sx-tabs" id="mvTabs" role="tablist">${[['botellas', 'Products'], ['dinero', 'Money'], ['semana', 'Week'], ['ano', 'Year']].filter(([k]) => (k !== 'dinero' || veDinero()) && (k !== 'ano' || veAno())).map(([k, l]) =>
        `<button type="button" role="tab" data-vt="${k}" class="${_vista === k ? 'on' : ''}" aria-selected="${_vista === k}">${l}</button>`).join('')}</div>` +
      (_vista === 'semana' ? htmlSemana(W) : _vista === 'ano' ? htmlAno() : `<div class="m-vl m-trip-car m-tsc-lista">
        <div class="m-vl-tot" id="mvTot"></div>
        ${_vista === 'dinero' ? '<div class="m-ts-ley m-vl-ley" id="mvLey"></div>' : `
        <div class="m-searchbar on m-vl-bus">
          <i class="ti ti-search" aria-hidden="true"></i>
          <input id="mvQ" type="search" inputmode="search" autocomplete="off"
                 placeholder="Filter products" aria-label="Filter products">
        </div>`}
        <div id="mvLista"></div>
      </div>`);
    const nq = _el.querySelector('#mvQ');
    if (nq) {
      nq.value = _q;
      nq.oninput = () => { _q = nq.value; pintarLista(W, d); };
      if (conFoco) nq.focus();
    }
    if (_vista !== 'semana' && _vista !== 'ano') pintarLista(W, d);
    if (_vista === 'ano' && !_ano) leerAno();
  }

  // ── Year ─────────────────────────────────────────────────────────────
  //
  // Arriba la semana que viene (lo esperado y su porqué), luego el año
  // hasta ayer en tres cifras y el Net de cada mes con la raya del año
  // pasado donde lo hay. Lo que no está cargado se dice, no se rellena.
  // Se lee al entrar en la pestaña (unas 700 filas: no al abrir Toast).
  let _ano = null;   // { estado: 'leyendo' | 'listo' | 'error', R, error }
  function leerAno() {
    const VA = window.BarStockVentasAno;
    const yo = _ano = { estado: 'leyendo' };
    VA.cargar().then(R => { yo.estado = 'listo'; yo.R = R; }, e => { yo.estado = 'error'; yo.error = String((e && e.message) || e); })
      .then(() => { if (_ano === yo && _el && _vista === 'ano') pintar(); });
  }
  const dineroC = (n) => {
    const v = Math.abs(Number(n) || 0), s = n < 0 ? '−' : '';
    return v >= 1e6 ? s + '$' + (v / 1e6).toFixed(2) + 'M' : v >= 1e4 ? s + '$' + Math.round(v / 1e3) + 'K' : s + dinero0(v);
  };
  const etSemana = (a, b) => fechaCorta(a) + ' – ' + (a.slice(5, 7) === b.slice(5, 7) ? String(Number(b.slice(8))) : fechaCorta(b));
  const pctVs = (a, b) => (a >= b ? '↗ ' : '↘ ') + Math.abs(Math.round((a / b - 1) * 100)) + '%';

  function htmlAno() {
    if (!_ano || _ano.estado === 'leyendo') return '<div class="m-trip-car"><p class="m-tsc-p">Reading the year…</p></div>';
    if (_ano.estado === 'error') return `<div class="m-trip-car"><p class="m-tsc-p">Couldn't read the year: ${esc(_ano.error)}</p>
      <button type="button" class="m-ts-pill" data-varetry>Try again</button></div>`;
    const R = _ano.R, yp = R.anioPrev, S = R.siguiente;

    // La semana que viene.
    let sig;
    const cab = `<div class="m-tsc-k"><span>Next week · ${esc(etSemana(S.desde, S.hasta))}</span><small>vs ${yp}</small></div>`;
    if (S.estado !== 'listo') {
      sig = `${cab}<p class="m-tsc-p">The same week of ${yp} isn't loaded (${S.faltan} of 7 days missing): there is nothing to compare it with yet.</p>`;
    } else {
      const f = S.factor && S.factor.net;
      const pill = f ? `<em class="m-ts-pill ${f >= 1 ? 'm-ts-up' : 'm-ts-dn'}">${pctVs(f, 1)} this year's pace</em>`
        : '<em class="m-ts-pill">No trend yet</em>';
      const porque = f
        ? `${yp}, the same week (${esc(etSemana(S.prevDesde, S.prevHasta))}): ${dinero0(S.prev.net)}. The last ${S.semanasTend} full weeks ran ${Math.abs(Math.round((f - 1) * 100))}% ${f >= 1 ? 'above' : 'below'} the same weeks of ${yp}.`
        : `${yp}, the same week (${esc(etSemana(S.prevDesde, S.prevHasta))}), as it was. This year's pace comes in with ${R.MIN_TEND} full weeks to compare against ${yp} (${S.semanasTend} so far).`;
      const dif = S.difLicor == null ? '' : Math.round(S.difLicor) === 0 ? ' · same as a usual week'
        : ` · ${S.difLicor >= 0 ? '+' : '−'}${dinero0(Math.abs(S.difLicor))} vs a usual week`;
      sig = `${cab}<div class="m-ts-hero m-va-hero"><b>≈ ${dinero0(S.esperado.net)}</b></div>${pill}
        <p class="m-tsc-p">${porque}</p>
        <div class="m-va-lw"><b>Liquor &amp; wine ≈ ${dinero0(S.esperado.licor)}</b>${dif}</div>`;
    }

    // El año y el mes hasta ayer.
    const vs = (c) => c.prev && c.prev.net ? ` <em class="${c.net >= c.prev.net ? 'up' : 'dn'}">${pctVs(c.net, c.prev.net)}</em>` : '';
    const vsL = (c) => c.prev && c.prev.licor ? ` <em class="${c.licor >= c.prev.licor ? 'up' : 'dn'}">${pctVs(c.licor, c.prev.licor)}</em>` : '';
    const desde = R.ytd.desde > R.anio + '-01-01' ? ' since ' + fechaCorta(R.ytd.desde) : ' so far';
    const cifs = `<div class="m-tsc-cifs">
      <div><b>${dineroC(R.ytd.net)}</b>${R.anio}${desde}${vs(R.ytd)}</div>
      <div><b>${dineroC(R.ytd.licor)}</b>liquor &amp; wine${vsL(R.ytd)}</div>
      <div><b>${dineroC(R.mes.net)}</b>${R.mes.anio === R.anio ? '' : R.mes.anio + ' '}${esc(window.BarStockVentasAno.MES[R.mes.mes])} so far${vs(R.mes)}</div>
    </div>`;

    // El Net de cada mes, con la raya del año pasado donde está entero.
    const tope = Math.max(1e-9, ...R.meses.map(m => Math.max(m.net || 0, m.prev || 0)));
    const pct = (n) => Math.max(0, Math.min(100, (n / tope) * 100)).toFixed(1) + '%';
    const barras = R.meses.map(m => m.futuro || m.net == null ? '<div class="m-ts-b fut" aria-hidden="true"></div>'
      : `<div class="m-ts-b${m.actual ? ' on' : ''}" aria-label="${m.nombre} ${R.anio}: ${dinero0(m.net)}${m.actual ? ' so far' : ''}${m.prev != null ? ` · ${yp}: ${dinero0(m.prev)}` : ''}">
          <i style="height:${pct(m.net)}"></i>${m.prev != null ? `<u style="bottom:${pct(m.prev)}"></u>` : ''}</div>`).join('');
    const nota = !R.anoPasadoDesde ? `${yp} isn't loaded: its dashes appear as Toast's history comes in.`
      : R.anoPasadoDesde > yp + '-01-01' ? `${yp} is loaded from ${fechaCorta(R.anoPasadoDesde)}, ${yp}: a month gets its dash once all its days are in.`
      : `The dashes: ${yp}, the same month (this month, the same days).`;
    const meses = `<div class="m-tsc-k m-va-k"><span>Net by month</span><small>${R.anio} · dashes ${yp}</small></div>
      <div class="m-ts-g m-va-g">${barras}</div>
      <div class="m-ts-d m-va-d">${R.meses.map(m => `<span class="${m.futuro ? 'fut' : m.actual ? 'on' : ''}">${m.nombre[0]}</span>`).join('')}</div>
      <p class="m-tsc-p">${esc(nota)}</p>`;

    return `<div class="m-trip-car m-va-sig">${sig}</div><div class="m-trip-car">${cifs}${meses}</div>`;
  }

  // Week: lo normal de cada día (la raya de las barras) y las semanas.
  function htmlSemana(W) {
    const TS = window.BarStockToastSales;
    const maxAtras = TS.semanasAtras ? TS.semanasAtras(_V) : 0;
    const usual = W.dias.map(x => ({ dia: x.dia, b: x.normalBotellas, din: x.normalDinero }));
    const topU = Math.max(1e-9, ...usual.map(x => Number(x.b) || 0));
    const semanas = [];
    for (let k = 0; k <= Math.min(7, maxAtras); k++) {
      const s = TS.semanaCal(_V, k);
      if (s) semanas.push({ k, etiqueta: s.etiqueta, b: s.total.botellas, din: s.total.dinero, parcial: s.total.parcial });
    }
    const topS = Math.max(1e-9, ...semanas.map(x => x.b || 0));
    const din = veDinero();
    const barra = (v, tope) => `<span class="b"><i style="width:${Math.max(0, Math.min(100, (Number(v) || 0) / tope * 100)).toFixed(1)}%"></i></span>`;
    return `<div class="m-trip-car">
        <div class="m-tsc-k"><span>The usual of each day</span><small>${din ? 'bottles · net' : 'bottles'}</small></div>
        ${usual.map(x => `<div class="m-tsc-w"><span>${esc(x.dia)}</span>${barra(x.b, topU)}<b>${x.b == null ? '—' : !x.b && !x.din ? 'closed' : b1(x.b)}</b><small>${din && x.din ? dinero0(x.din) : ''}</small></div>`).join('')}
        <p class="m-tsc-p">The median of the full weeks before this one: the dashed line of each bar.</p>
      </div>
      <div class="m-trip-car">
        <div class="m-tsc-k"><span>Week by week</span><small>${din ? 'bottles · net' : 'bottles'}</small></div>
        ${semanas.map(x => `<div class="m-tsc-w${x.k === _atras ? ' on' : ''}" data-vsk="${x.k}" role="button" tabindex="0"><span>${esc(x.etiqueta)}</span>${barra(x.b, topS)}<b>${b1(x.b)}</b><small>${din ? dinero0(x.din) : ''}${x.parcial ? (din ? ' · so far' : 'so far') : ''}</small></div>`).join('')}
      </div>`;
  }

  function alTocar(ev) {
    const TS = window.BarStockToastSales;
    const t = ev.target.closest('[data-vt]');
    if (t) { if (t.dataset.vt !== _vista) { _vista = t.dataset.vt; if (_vista === 'ano' && _ano && _ano.estado === 'error') _ano = null; pintar(); } return; }
    if (ev.target.closest('[data-varetry]')) { _ano = null; return pintar(); }
    const b = ev.target.closest('[data-vd]');
    if (b) { const k = Number(b.dataset.vd); _dia = _dia === k ? 'sem' : k; return pintar(); }
    if (ev.target.closest('[data-vsemt]')) { _dia = 'sem'; return pintar(); }
    const f = ev.target.closest('[data-vsem]');
    if (f && !f.disabled) {
      const maxAtras = TS.semanasAtras ? TS.semanasAtras(_V) : 0;
      _atras = Math.max(0, Math.min(maxAtras, _atras + Number(f.dataset.vsem)));
      _dia = 'sem';
      return pintar();
    }
    const s = ev.target.closest('[data-vsk]');
    if (s) { _atras = Number(s.dataset.vsk); _dia = 'sem'; return pintar(); }
  }

  function pintarLista(W, d) {
    const h = _el;
    const TS = window.BarStockToastSales;
    const V = _V;
    const esSem = _dia === 'sem';
    // Lo que entra en las listas: el día elegido, o lo ya pasado de la semana.
    const fechas = esSem ? W.fechas : d.fecha;
    if (_vista === 'dinero') return pintarDinero(h, V, d, fechas);

    const todos = TS.masVendido(V.base, fechas, 'botellas');
    const n = d.normalBotellas;
    const cmp = comparar(d, 'botellas').txt;
    h.querySelector('#mvTot').innerHTML = `
      <b>${b1(d.botellas)}</b><span>bottles · ${todos.length} product${todos.length === 1 ? '' : 's'} · ${esc(nomDia(d))}</span>
      <em class="${n && cmp ? (d.botellas >= n ? 'm-ts-up' : 'm-ts-dn') : ''}">${esc(cmp)}</em>`;

    const t = norm(_q);
    const filas = t.length >= 2 ? todos.filter(x => norm(x.nombre).includes(t)) : todos;
    const tope = Math.max(1e-9, ...todos.map(x => x.botellas));
    const lista = h.querySelector('#mvLista');
    if (!filas.length) {
      lista.innerHTML = `<div class="m-vl-nada">${todos.length ? 'Nothing matches.' : d.semana ? 'Nothing sold this week.' : 'Nothing sold this day.'}</div>`;
      return;
    }
    // Lo normal de cada producto (vsUsual, la cuenta que usa también la
    // pantalla Sales del escritorio).
    lista.innerHTML = filas.map(x => {
      const { txt, tono, r } = vsUsual(x.nombre, x.botellas, d);
      return `
        <div class="m-vl-r" data-item="${esc(x.nombre)}" role="button" tabindex="0">
          <span class="n">${esc(x.nombre)}<small>${esc((r && r.vendor) || '')}</small>
            <i style="width:${(x.botellas / tope * 100).toFixed(1)}%"></i></span>
          <span class="v">${b1(x.botellas)}<small class="${tono}">${txt}</small></span>
        </div>`;
    }).join('');
    lista.querySelectorAll('[data-item]').forEach(f => {
      const ir = () => {
        // Atrás desde la ficha: esta misma lista, en el mismo día, con su
        // filtro y donde estaba (Axel, 2026-12-25).
        const como = { vista: _vista, atras: _atras, dia: _dia, q: _q, y: _el ? _el.scrollTop : 0 };
        cerrar();
        const S = window.BarStockMobileSearch;
        if (S && S.abrirItem) S.abrirItem(f.dataset.item, { alVolver: () => abrir(como) });
      };
      f.onclick = ir;
      f.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ir(); } };
    });
  }

  function pintarDinero(h, V, d, fechas) {
    const TS = window.BarStockToastSales;
    const n = d.normalDinero;
    const cmp = comparar(d, 'dinero').txt;
    h.querySelector('#mvTot').innerHTML = `
      <b>${dinero0(d.dinero)}</b><span>net · ${esc(nomDia(d))}</span>
      <em class="${n && cmp ? (d.dinero >= n ? 'm-ts-up' : 'm-ts-dn') : ''}">${esc(cmp)}</em>`;
    h.querySelector('#mvLey').innerHTML = `
      <span><i class="licor"></i>Liquor & cocktails ${dinero0(d.licor)}</span>
      <span><i class="vino"></i>Wine ${dinero0(d.vino)}</span>`;

    const todos = TS.masVendido(V.base, fechas, 'dinero');
    const lista = h.querySelector('#mvLista');
    // Lo que el dinero deja fuera y las líneas sin precio (pies, también
    // del escritorio).
    const [pieFuera, pieSin] = (() => {
      const ps = pies(V, fechas, d);
      const fuera = ps.find(x => /^Not in this report/.test(x));
      const sin = ps.find(x => /without a price/.test(x));
      return [fuera ? `<div class="m-vl-pie">${esc(fuera)}</div>` : '', sin ? `<div class="m-vl-pie">${esc(sin)}</div>` : ''];
    })();
    if (!todos.length) {
      lista.innerHTML = '<div class="m-vl-nada">' + (d.semana ? 'Nothing sold this week.' : 'Nothing sold this day.') + '</div>' + pieFuera + pieSin;
      return;
    }
    const total = d.dinero || todos.reduce((a, x) => a + x.dinero, 0);
    const seccion = (cat, titulo, sub) => {
      const xs = todos.filter(x => x.categoria === cat);
      if (!xs.length) return '';
      const tope = Math.max(1e-9, ...xs.map(x => x.dinero));
      return `
        <div class="m-vl-sec"><span>${titulo}</span><b>${dinero0(sub)}</b></div>
        ${xs.map(x => `
          <div class="m-vl-r m-vl-r-din">
            <span class="n">${esc(x.nombre)}<small>${Math.round(x.unidades)} sold</small>
              <i class="${cat}" style="width:${(x.dinero / tope * 100).toFixed(1)}%"></i></span>
            <span class="v">${dinero0(x.dinero)}<small class="eq">${total ? (x.dinero / total * 100).toFixed(1) + '%' : ''}</small></span>
          </div>`).join('')}`;
    };
    lista.innerHTML = seccion('licor', 'Liquor & cocktails', d.licor) + seccion('vino', 'Wine', d.vino) + pieFuera + pieSin;
  }

  window.BarStockMobileSales = { abrir, cerrar, abierta: () => !!_el, veDinero, comparar, vsUsual, pies, nomDia, fechaCorta };
})();
