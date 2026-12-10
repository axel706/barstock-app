(() => {
  if (window.BarStockLiveCache) return;

  // ── El LIVE de cada producto, una vez para toda la app ───────────────
  //
  // Axel, 2026-11-11: "el live sólo se está mostrando en la vista de lista
  // de Inventory; si entras al producto o lo buscan en Do we have, te
  // muestra el dato del conteo, y eso no está bien. Si ya cambió a live,
  // el dato que se muestra en todos lados es ése, junto con el tag de que
  // es live; si no, seguimos mostrando sólo el conteo."
  //
  // Vivía dentro de mobile-inventory.js. Ahora lo leen todas las
  // pantallas de aquí, para que la lista, la ficha, Do we have y el Home
  // digan el mismo número: con una copia por pantalla acabarían diciendo
  // cosas distintas, que es lo que Axel vio.
  //
  // El LIVE es contado + lo que llegó − lo vendido en Toast desde el
  // conteo (live-stock.js), y "cuándo se acaba" su día (run-out.js). Sólo
  // lo que se MOVIÓ desde el conteo es LIVE: lo demás —la cerveza, lo que
  // no se vendió ni llegó— es lo contado, sin marca, porque "Live" sin
  // nada detrás sería una afordancia que miente. on_hand no se toca.
  //
  // ── Cuándo se vuelve a leer ──────────────────────────────────────────
  //
  // Son varias lecturas (pedidos, facturas, lo vendido desde el conteo y
  // 90 días de Toast): el resultado se guarda en memoria. Se relee solo
  // cada 30 minutos (Axel: las ventas de Toast se cargan una vez al día),
  // y AL MOMENTO cuando pasa algo que lo cambia:
  //   · 'invoicesUpdated': el sync de MarginEdge trajo facturas (Axel:
  //     "si se trae una factura se lee en ese momento lo que llegó");
  //   · 'ordersUpdated': se colocó un pedido o un quick order;
  //   · 'inventoryUpdated': se cerró un conteo o se tiró para recargar;
  //   · 'toastSalesUpdated': el Sync de hoy trajo ventas de Toast;
  //   · 'parAdjustmentsUpdated': llegó Pour·IQ (cuándo se acaba lo usa).
  // Lo que no avisa —la hora de llegada de un pedido que pasa sola— entra
  // en la relectura de los 30 minutos.

  const VIVO_MS = 30 * 60 * 1000;
  let _vivo = null, _agota = null, _vivoEn = 0, _pidiendo = null;
  // El instante del último conteo, para decir "Counted Sun Nov 8".
  let _conteo = null, _desde = null, _hoy = null;
  // Un aviso que llega MIENTRAS se lee: la lectura en curso empezó antes
  // de la factura y daría el número de antes, guardado 30 minutos. Se
  // apunta y se vuelve a leer al terminar.
  let _otraVez = false;
  // Cuántos resultados seguidos se han tirado por llegar viejos (arriba).
  let _descartes = 0;
  const MAX_DESCARTES = 3;
  const _oyentes = new Set();
  const num = (v) => Number(v) || 0;

  function avisar() { for (const f of _oyentes) { try { f(); } catch (e) { console.warn('[live]', e); } } }
  function alCambiar(f) { _oyentes.add(f); return () => _oyentes.delete(f); }

  // Lee si hace falta (nada guardado, o caducado). Las pantallas lo
  // llaman al enseñarse; si ya está fresco no hace nada.
  function cargar() {
    const R = window.BarStockRunOut, L = window.BarStockLive;
    // "Cuándo se acaba" trae el LIVE de cada producto y su día; si no
    // está cargado, sólo el LIVE.
    const fuente = (R && R.ahora) ? R : (L && L.ahora) ? L : null;
    if (!fuente || _pidiendo) return _pidiendo;
    if (_vivo && _vivoEn && Date.now() - _vivoEn < VIVO_MS) return null;
    _pidiendo = fuente.ahora().then(r => {
      // Llegó un aviso MIENTRAS se calculaba (el inventario de la base al
      // arrancar, una factura): este resultado ya se sabe viejo y no se
      // publica; se vuelve a calcular. Se publicaba igual y "On the shelf"
      // enseñaba dos cifras seguidas al entrar (Axel, 2026-11-22, en vídeo:
      // ≈645 y a los dos segundos ≈693). Con un tope: una racha de avisos
      // no puede dejar la pantalla esperando para siempre.
      if (_otraVez && _descartes < MAX_DESCARTES) { _descartes++; return; }
      _descartes = 0;
      // Con un conteo activo, o sin conteo conocido, se enseña lo contado.
      const filas = r && r.estado === 'listo' ? r.filas : [];
      _vivo = new Map(filas.filter(f => f.movimiento).map(f => [f.producto, f]));
      _agota = new Map(filas.map(f => [f.producto, f]));
      _conteo = r && r.estado === 'listo' && r.conteo ? r.conteo : null;
      _desde = r && r.estado === 'listo' ? r.desde || null : null;
      _hoy = r && r.estado === 'listo' ? r.hoy || null : null;
    }).catch(e => {
      console.warn('[live] sin LIVE', e);
      _vivo = new Map();
      _agota = new Map();
    }).finally(() => {
      _vivoEn = _otraVez ? 0 : Date.now();
      _pidiendo = null;
      // Descartado, no se avisa: nada cambió para quien lo enseña.
      if (!(_otraVez && _descartes > 0)) avisar();
      if (_otraVez) { _otraVez = false; cargar(); }
    });
    return _pidiendo;
  }

  // ¿Ya contestó el LIVE al menos una vez (o no hay de dónde sacarlo)?
  // Mientras no, quien enseña una cifra hecha con él espera en vez de
  // enseñar otra cuenta (Axel, 2026-11-22, en vídeo: "On the shelf"
  // pasaba de $16,062 "as counted" a $10,824 al llegar el LIVE). Sin
  // fuente cuenta como listo: si no, esperaría para siempre.
  function listo() {
    const R = window.BarStockRunOut, L = window.BarStockLive;
    return _vivo !== null || !((R && R.ahora) || (L && L.ahora));
  }

  function caducar() {
    if (_pidiendo) _otraVez = true;
    _vivoEn = 0;
    // Sólo se relee ya si alguien lo está enseñando; si no, al volver.
    if (_oyentes.size) cargar();
  }
  if (window.BarStockEvents && window.BarStockEvents.on) {
    // 'toastSalesUpdated': el Sync de hoy de la tarjeta "Sold" trajo
    // ventas (2026-11-13): el LIVE las resta al momento.
    // 'parAdjustmentsUpdated': llegó Pour·IQ, la mitad de la demanda con
    // la que se calcula cuándo se acaba (2026-11-18).
    for (const ev of ['invoicesUpdated', 'ordersUpdated', 'inventoryUpdated', 'toastSalesUpdated', 'parAdjustmentsUpdated']) window.BarStockEvents.on(ev, caducar);
  }

  // La fila del LIVE de un producto si se MOVIÓ desde el conteo; si no, null.
  const vivo = (r) => (_vivo && r ? _vivo.get(r.item) : null) || null;
  // El número que se enseña: el LIVE si se movió, si no lo contado.
  const cuanto = (r) => { const v = vivo(r); return v ? v.live : num(r && r.onHand); };
  // La misma fila con onHand = lo que se enseña, para las funciones que
  // calculan color, barra o botella desde onHand (product-hero.js tono).
  const conVivo = (r) => { const v = vivo(r); return v ? Object.assign({}, r, { onHand: v.live }) : r; };
  // "≈3.9" o "3": el número como texto.
  const texto = (r, n2) => { const v = vivo(r); return v ? '≈' + v.live.toFixed(1) : (n2 ? n2(num(r.onHand)) : String(num(r.onHand))); };

  // ── Cuándo se acaba (Axel, 2026-11-11, opción C) ─────────────────────
  //
  // "Out Sat" SUSTITUYE a los "N days" de Pour·IQ: dos respuestas
  // distintas a "cuánto me dura" acabarían contradiciéndose. Se quitan en
  // todo producto que Toast vende (aunque no se acabe en dos semanas: si
  // Toast dice que dura más, "6 days" lo contradiría); sólo los conserva
  // lo que Toast no vende, como la cerveza, donde es lo único que hay.
  const agotaDe = (r) => (_agota && r ? _agota.get(r.item) : null) || null;
  const toastLoVende = (r) => { const a = agotaDe(r); return !!(a && a.med && a.med.some(x => x > 0)); };
  // Lo que se suele vender de un producto cada día de la semana (las
  // siete medianas de run-out, domingo = 0). La ficha lo usa para la raya
  // de "un día normal": el mismo número con el que se calcula cuándo se
  // acaba, no otro.
  const medianas = (r) => { const a = agotaDe(r); return a && a.med ? a.med : null; };

  // { txt: 'Out Sat', tono: 'r'|'a'|'g', enDias } o null. Rojo a dos días o
  // menos, ámbar dentro de la semana, gris más allá. Más de seis días se
  // dice con la fecha: "Out Sat" sería ambiguo entre este sábado y el
  // siguiente.
  const finCiclo = () => { const HO = window.BarStockHomeOrden; return HO && HO.finCicloAhora ? HO.finCicloAhora() : null; };
  function agota(r) {
    const a = agotaDe(r);
    if (!a || !a.agota) return null;
    const D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const f = new Date(a.agota + 'T12:00:00Z');
    const txt = cuanto(r) <= 0 ? 'Out now'
      : a.enDias === 0 ? 'Out today'
        // Mañana se dice "tomorrow": "Out Thu" para mañana jueves se leía
        // como el jueves de la semana que viene (Axel, 2026-11-18).
        : a.enDias === 1 ? 'Out tomorrow'
        // Después del conteo del domingo es la semana que viene, y se
        // dice: "Out Tue" un jueves se leía como "esta semana" (Axel,
        // 2026-11-19). El fin del ciclo es home-orden.finCiclo, el mismo
        // corte de la lista de Running out.
        : a.enDias < 7 ? 'Out ' + (finCiclo() && a.agota > finCiclo() ? 'next ' : '') + D[f.getUTCDay()]
          : 'Out ' + M[f.getUTCMonth()] + ' ' + f.getUTCDate();
    return { txt, tono: a.enDias <= 2 ? 'r' : a.enDias < 7 ? 'a' : 'g', enDias: a.enDias, dia: a.agota };
  }

  // ── Lo que llegó desde el conteo (Axel, 2026-11-11, opción A) ────────
  //
  // En la ficha, junto a las zonas, va una pieza aparte "+5 Arrived": lo
  // que llegó por pedido está en el bar, pero nadie dijo en qué zona.
  // { n, txt } o null; `txt` es "arrived Tue, LOOP order" si vino de un
  // solo sitio el mismo día, y "arrived since the count" si no: varias
  // llegadas en una frase serían un párrafo.
  function llegadas(r) {
    const v = vivo(r);
    const l = v && v.llegadas ? v.llegadas.filter(x => x && x.n > 0) : [];
    if (!l.length) return null;
    const n = Math.round(l.reduce((s, x) => s + x.n, 0) * 100) / 100;
    const dia = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York',
      year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
    const uno = l.every(x => x.de === l[0].de && dia(x.cuando) === dia(l[0].cuando));
    if (!uno || !l[0].cuando) return { n, txt: 'arrived since the count' };
    // Más de seis días se dice con la fecha: "Tue" sería ambiguo.
    const reciente = Date.now() - l[0].cuando < 6 * 864e5;
    const cuando = new Intl.DateTimeFormat('en-US', reciente
      ? { timeZone: 'America/New_York', weekday: 'short' }
      : { timeZone: 'America/New_York', month: 'short', day: 'numeric' }).format(new Date(l[0].cuando));
    return { n, txt: 'arrived ' + cuando + ', ' + (l[0].de ? l[0].de + ' order' : 'invoice') };
  }

  // ── El dinero del estante, con LIVE (Axel, 2026-11-11) ─────────────
  //
  // "On the shelf" del Home pasa a LIVE × precio. Se parte de lo contado
  // TAL COMO lo calcula inventory-value (on hand × precio, sólo lo que
  // vale algo), y se le suma y resta lo que movió el LIVE, al mismo
  // precio. Así el contado del aviso es el mismo número que enseñaba el
  // Home antes y el escritorio hoy, y la diferencia es sólo el LIVE.
  // null si no hay LIVE (conteo activo, o nada se movió): quien llama
  // enseña lo de antes.
  function dinero() {
    const V = window.BarStockInventoryValue;
    if (!_vivo || !_vivo.size || !V || !V.compute) return null;
    const d = V.compute();
    if (!d) return null;
    const precio = (r) => typeof window.parseNum === 'function' ? window.parseNum(r.value) : Number(r.value) || 0;
    let llego = 0, vendido = 0;
    for (const r of (window.state && window.state.master) || []) {
      const v = vivo(r);
      const p = v ? precio(r) : 0;
      if (!v || p <= 0) continue;
      llego += (Number(v.llego) || 0) * p;
      vendido += (Number(v.vendido) || 0) * p;
    }
    return { contado: d.total, llego, vendido, total: d.total + llego - vendido, sinPrecio: d.noPrice, conteo: _conteo };
  }

  // La semana de un producto con LIVE, día a día desde el conteo
  // (live-stock.diaADia); null sin LIVE. Sólo lo que tiene "Live" lleva
  // la gráfica (Axel, 2026-11-13): sin movimiento sería una raya plana.
  function semana(r) {
    const v = vivo(r), L = window.BarStockLive, U = window.BarStockToastUsage;
    if (!v || !_desde || !L || !L.diaADia || !U || !U.diaDeNegocio) return null;
    const p = L.diaADia(v, _desde, U.diaDeNegocio(Date.now()), (t) => U.diaDeNegocio(t));
    return p.length >= 2 ? p : null;
  }

  // ── Las botellas del estante (Axel, 2026-11-13) ────────────────────
  //
  // La segunda línea de "On the shelf" en el Home: cuántas botellas hay,
  // y que se mueva con el LIVE. Es la suma del MISMO número que enseña
  // cada producto (cuanto: el LIVE si se movió, si no lo contado), así
  // que cuadra con Inventory fila a fila. Todo el inventario es licor y
  // vino (Axel: "no tenemos cerveza ni kegs"): sumar unidades es sumar
  // botellas. `live` dice si algo de la suma viene del LIVE, para la "≈".
  function botellas() {
    let total = 0, live = false;
    for (const r of (window.state && window.state.master) || []) {
      if (!r || !r.item) continue;
      total += cuanto(r);
      if (vivo(r)) live = true;
    }
    return { total: Math.round(total * 100) / 100, live };
  }

  // Las piezas de HTML, iguales en todas las pantallas del teléfono.
  const etiquetaLive = (r) => vivo(r) ? '<span class="m-live"><i></i>Live</span>' : '';
  const etiquetaAgota = (r) => { const a = agota(r); return a ? `<span class="m-out m-out-${a.tono}">${a.txt}</span>` : ''; };

  // Cuánto pedir para llegar al domingo: el MISMO "Order N" del correo de
  // la mañana (run-out.cuantoPedir, con el ritmo de hoy y el margen de la
  // fila). null si de este producto no se sabe lo que se suele gastar.
  // `quedan` (opcional): cuánto pedir si en la estantería hay ESO, no lo
  // que dice el LIVE. Es "Running low": alguien dice cuántas quedan y la
  // línea de la lista sale con ese número, sin esperar a que el LIVE se
  // rehaga con la verificación. Sin margen: un número contado no es un
  // estimado (el mismo criterio de run-out.margenDe tras verificar).
  //
  // Con TODAS las medianas en 0 no hay cuenta (null), no un "pide 0"
  // (Axel, 2026-12-10: Smith Hook en Crown, vendido 14 días de 90, salía
  // en Running out por Pour·IQ con "Out now", "Covered to Sun" y sin "Add
  // to list"). Es la misma regla de toastLoVende: lo que Toast no vende
  // en un día típico se pide como lo que no vende (shopping-list.sugerido,
  // el par menos lo que hay).
  function pedir(r, quedan) {
    const a = agotaDe(r), R = window.BarStockRunOut;
    if (!a || !a.med || !a.med.some(x => x > 0) || !_hoy || !R || !R.cuantoPedir) return null;
    const contado = quedan != null && isFinite(Number(quedan));
    return R.cuantoPedir({ stock: contado ? Number(quedan) : a.live, med: a.med, dem: a.dem, viene: a.viene, hoy: _hoy,
      hoyVendido: a.hoyVendido, hoyFrac: a.hoyFrac, margen: contado ? 0 : a.margen }).pedir;
  }
  // El instante del conteo desde el que corre el LIVE.
  const conteo = () => _conteo;

  // La fila de run-out de un producto, tal cual: el por qué y las barras
  // de Running out (run-out.porQue / recorridoDe) se calculan sobre ella.
  const fila = (r) => agotaDe(r);

  window.BarStockLiveCache = {
    pedir, conteo, fila,
    cargar, caducar, listo, alCambiar, vivo, cuanto, conVivo, texto, agota, toastLoVende, medianas, llegadas, dinero, semana, botellas,
    etiquetaLive, etiquetaAgota, VIVO_MS,
    _reset: () => { _vivo = null; _agota = null; _conteo = null; _desde = null; _hoy = null; _vivoEn = 0; _pidiendo = null; _otraVez = false; _oyentes.clear(); }
  };
})();
