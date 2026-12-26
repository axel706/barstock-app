(() => {
  if (window.BarStockUnNumero) return;

  // ── Un solo número por producto en la orden (Axel, 2026-12-26) ──────
  //
  // Lámina "Suggestions in the order", opción 1. Antes cada línea salía
  // con el par menos lo que hay ("2") y, debajo, otra cifra con sus partes
  // sueltas ("Suggested 4 + 2 extra cushion + 1 rising", "Use 7"): dos
  // números para la misma botella, y las sugerencias repartidas entre las
  // líneas, tres bloques con su Add y "Not on this order". Ahora hay UNO,
  // el que daba ese "Use", con su porqué, y nada está en la orden hasta
  // que alguien lo acepta: Add en cada línea o "Use all" para el proveedor.
  //
  // Está A PRUEBA, sólo en develop: "si no me gusta la quitamos". Para
  // quitarlo, revertir su commit; todo lo que pregunta por este módulo
  // (order-math, Orders, Home, Trends, Pour·IQ) sigue como antes sin él.
  //
  // ── La cuenta (ninguna fórmula nueva) ───────────────────────────────
  //   sugerencia.para().pedir        lo de siempre: uso + colchón − queda
  //   + los eventos de TripleSeat    (eventos-pedido)
  //   + las Busy weeks               (ritmo.extraFiesta)
  //   + el colchón de más            (ritmo.colchonExtra), y ahora de TODO
  //     lo del proveedor: antes sólo de lo que ya estaba bajo su par
  //   + lo que sube o su temporada   (tendencias.extraDe), menos el colchón
  // Lo que gasta menos de una botella a la semana se llena hasta su par:
  // de tan poco movimiento la cuenta sale 0 y se quedaría sin botella. Y
  // sin cuenta (sin Toast ni Pour·IQ, o sin día de entrega), el par, que
  // es lo que la orden hacía siempre: esto anda sin ninguna integración.
  //
  // ── Qué es "estar en la orden" ──────────────────────────────────────
  // Tener la cantidad a mano (order_override), la misma columna de
  // siempre: aceptar es updateFinalOrder con el número. Así el filtro vive
  // en UN sitio, getOrderRowsForVendor, y lo que se ve es lo que se manda.
  // getEffectiveOrder no se toca.

  const S = () => window.BarStockSugerencia;
  const RT = () => window.BarStockRitmo;
  const TR = () => window.BarStockTendencias;
  const EP = () => window.BarStockEventosPedido;
  const SK = () => window.BarStockCountSkip;
  const num = (x) => Number(x) || 0;
  const hay = (f) => typeof window[f] === 'function';
  const master = () => (window.state && Array.isArray(window.state.master)) ? window.state.master : [];
  const mayus = (v) => String(v || '').trim().toUpperCase();
  const real = (v) => !!mayus(v) && mayus(v) !== 'UNKNOWN' && mayus(v) !== 'ALL';
  const auto = (r) => (hay('autoOrder') ? num(window.autoOrder(r)) : num(r.toOrder));
  const aMano = (r) => r.orderOverride !== '' && r.orderOverride !== null && r.orderOverride !== undefined;
  const dentro = (r) => !!r && aMano(r) && num(r.orderOverride) > 0;
  const fuera = (r) => !!r && aMano(r) && !(num(r.orderOverride) > 0);
  const colocada = (r) => hay('isRowPlaced') && !!window.isRowPlaced(r);

  // ── Lo que hay que tener leído ──────────────────────────────────────
  //
  // El LIVE, los horarios de todos los proveedores, el perfil de la noche,
  // Trends y los eventos. Hasta tenerlo no se enseña ningún número: uno
  // provisional que luego cambia es peor (y "Use all" lo guardaría). Con
  // un tope: si algo no contesta, se sigue con lo que haya, que para eso
  // cada parte sabe faltar.
  const TOPE = 8000;
  const _pedidos = new Set(), _hechos = new Set();
  let _extras = null, _ev = null, _evT = 0;
  const vendores = () => [...new Set(master().filter(r => r && r.item && real(r.vendor) && num(r.suggested) > 0).map(r => r.vendor))];
  const listo = (vendor) => (vendor ? _hechos.has(vendor) || !vendores().includes(vendor)
    : vendores().length > 0 && vendores().every(v => _hechos.has(v)));

  function leerEventos() {
    if (!EP() || !EP().proximos || (_evT && Date.now() - _evT < 15 * 60 * 1000)) return Promise.resolve();
    _evT = Date.now();
    // 16 días: la entrega siguiente de un proveedor semanal cae hasta ahí.
    return EP().proximos({ dias: 16 }).then(r => { _ev = r; _memo.clear(); }).catch(() => {});
  }
  const suave = (f) => { try { return Promise.resolve(f()).catch(() => {}); } catch (e) { return Promise.resolve(); } };
  function preparar() {
    const faltan = vendores().filter(v => !_pedidos.has(v));
    if (!faltan.length) return;
    faltan.forEach(v => _pedidos.add(v));
    if (!_extras) {
      _extras = Promise.all([
        suave(() => RT() && Promise.all([RT().preparar(), RT().semanas()])),
        suave(() => TR() && TR().cargar()),
        leerEventos()
      ]);
    }
    const todo = Promise.all(faltan.map(v => suave(() => S() && S().preparar(v))).concat([_extras]));
    const ya = () => { faltan.forEach(v => _hechos.add(v)); _memo.clear(); avisar(); };
    const reloj = setTimeout(ya, TOPE);
    todo.then(() => { clearTimeout(reloj); ya(); });
  }
  // Quien enseña una orden: Orders (teléfono y escritorio) y el Home.
  function avisar() {
    for (const n of ['BarStockMobileOrders', 'BarStockMobileHome', 'BarStockMobileCycle', 'BarStockMobileTrends', 'BarStockMobilePourIq', 'BarStockFocusStats']) {
      const m = window[n];
      if (m && typeof m.refresh === 'function') { try { m.refresh(); } catch (e) { console.warn('[un-numero]', n, e); } }
    }
  }

  // ── La cuenta de cada producto ──────────────────────────────────────
  //
  // Guardada dos segundos: el Home y Orders preguntan por todos los
  // productos varias veces en el mismo pintado.
  const _memo = new Map();
  function recordado(k, f) {
    const y = _memo.get(k);
    if (y && Date.now() - y.t < 2000) return y.v;
    const v = f();
    _memo.set(k, { t: Date.now(), v });
    return v;
  }
  function contexto(vendor) {
    return recordado('v|' + vendor, () => {
      const w = S() && S().ventana ? S().ventana(vendor) : null;
      const p = RT() && RT().perfil ? RT().perfil() : null;
      const cu = p && RT().colchonExtra ? RT().colchonExtra(p, vendor) : new Map();
      const fs = w && RT() && RT().enVentana && RT().leidas ? (RT().enVentana(RT().leidas(), w.desde, w.hasta) || []) : [];
      const pp = w && _ev && EP() && EP().paraProveedor ? EP().paraProveedor(_ev, { desde: w.desde, hasta: w.hasta,
        nombres: new Set(master().filter(r => r && r.vendor === vendor).map(r => r.item)) }) : null;
      return { w, cu, fs, pp, ev: new Map(((pp && pp.lineas) || []).map(l => [l.producto, num(l.n)])) };
    });
  }
  // → { n, base, sg, ev, fi, fiNombre, cu, tr, lento, par }
  //   n: cuánto pedir. par: true si llena hasta su par (sin cuenta, o en
  //   una semana saltada con "Empty shelf", que ES pedir el par entero).
  function numero(r) {
    return recordado('n|' + [r.vendor, r.item, r.onHand, r.suggested, r.toOrder].join('|'), () => {
      const a = auto(r);
      const vacio = !!(SK() && SK().modo && SK().modo() === 'vacio');
      const sg = !vacio && S() && S().para ? S().para(r) : null;
      if (!sg) return { n: a, base: a, sg: null, ev: 0, fi: 0, fiNombre: '', cu: null, tr: null, lento: false, par: true, vacio };
      const c = contexto(r.vendor);
      const base = num(sg.pedir), ev = c.ev.get(r.item) || 0;
      const fi = c.fs.length ? Math.max(0, Math.round(RT().extraFiesta(sg.semanal, c.fs))) : 0;
      // De lo que gasta menos de una a la semana, ni colchón de más ni
      // subida: con tan poco movimiento, una sola compra ya los dispara. Lo
      // sostiene su par.
      const poco = num(sg.semanal) < 1;
      const cu = !poco && RT() && RT().norm ? c.cu.get(RT().norm(r.item)) || null : null;
      const x = !poco && TR() && TR().guardado && TR().guardado() ? TR().extraDe(r, sg) : null;
      const trN = x && x.n != null ? Math.max(0, num(x.n) - (cu ? cu.n : 0)) : 0;
      const n = base + ev + fi + (cu ? cu.n : 0) + trN;
      const lento = poco && a > n;
      return { n: lento ? a : n, base, sg, ev, fi, fiNombre: c.fs.length === 1 ? c.fs[0].nombre : 'busy weeks',
        cu, tr: trN ? { n: trN, tipo: x.tipo } : null, lento, par: false, vacio };
    });
  }
  // Lo que se va a pedir de esta fila: lo aceptado, o lo que se sugiere.
  const cuanto = (r) => (aMano(r) ? num(r.orderOverride) : numero(r).n);

  // ── ¿Este proveedor ya se pidió en este ciclo? ──────────────────────
  // Lo que se quedó sin aceptar al mandar la orden ya se decidió: si
  // siguiera saliendo, el Home diría toda la semana que falta por pedir.
  // Un Quick order no cierra nada: es una compra suelta.
  function cerrado(vendor) {
    const W = window.BarStockWeeklyCycle;
    const t = Date.parse((W && W.resetAt && W.resetAt()) || '');
    if (!Number.isFinite(t)) return false;
    const v = mayus(vendor);
    return ((window.state && window.state.orderHistory) || []).some(o => o && !o.quickOrder && !o.is_quick &&
      mayus(o.vendor) === v && Date.parse(o.createdAt || o.date || '') >= t);
  }

  // Lo que espera de un proveedor, en el orden de la lista: lo aceptado y
  // lo sugerido. → [{ r, n, dentro }]
  function esperan(vendor) {
    const v = mayus(vendor), cerr = cerrado(vendor), ok = listo();
    const out = [];
    for (const r of master()) {
      if (!r || !r.item || mayus(r.vendor) !== v || !real(r.vendor) || colocada(r) || fuera(r)) continue;
      const d = dentro(r);
      if (!d && (cerr || !ok)) continue;
      const n = cuanto(r);
      if (n > 0) out.push({ r, n, dentro: d });
    }
    return out;
  }
  const valor = (l) => l.n * Math.max(0, num(l.r.value));
  // → { lineas, botellas, total, sinPrecio, dentro, faltan }
  function resumen(vendor) {
    const ls = esperan(vendor), faltan = ls.filter(l => !l.dentro);
    return { lineas: ls, faltan, dentro: ls.length - faltan.length,
      botellas: ls.reduce((t, l) => t + l.n, 0), total: ls.reduce((t, l) => t + valor(l), 0),
      sinPrecio: ls.filter(l => !(num(l.r.value) > 0)).length };
  }
  // Bajo su par, pero le alcanza: la cuenta dice que no hace falta. Antes
  // salían en la orden; se dicen aparte para que nadie los eche de menos.
  function alcanza(vendor) {
    if (!listo() || cerrado(vendor)) return [];
    const v = mayus(vendor);
    return master().filter(r => r && r.item && mayus(r.vendor) === v && !aMano(r) && !colocada(r) && auto(r) > 0 && !(numero(r).n > 0))
      .map(r => ({ r, auto: auto(r), x: numero(r) }));
  }

  // ── Aceptar varias de una vez ───────────────────────────────────────
  //
  // updateFinalOrder repinta la app ENTERA en cada llamada: con 34 líneas,
  // 34 veces. Lo mismo que hace ella (la fila, el guardado local y la
  // nube), con un solo pintado al final.
  function poner(pares) {
    const M = master();
    let n = 0;
    for (const [i, v] of pares) {
      const r = M[i];
      if (!r || !hay('supportsManualFinalOrder') || !window.supportsManualFinalOrder(r.vendor)) continue;
      r.orderOverride = v === '' ? '' : Math.max(0, num(v));
      if (hay('persistOrderOverride')) window.persistOrderOverride(r);
      n++;
    }
    if (!n) return 0;
    if (hay('saveState')) window.saveState();
    if (hay('render')) { try { window.render(); } catch (e) { console.warn('[un-numero]', e); } }
    return n;
  }
  // Lo que puso el último "Use all" de cada proveedor, para su Undo.
  const _usado = new Map();
  function usarTodo(vendor) {
    const M = master(), ls = resumen(vendor).faltan;
    if (!ls.length) return 0;
    _usado.set(mayus(vendor), new Map(ls.map(l => [l.r.item, l.n])));
    return poner(ls.map(l => [M.indexOf(l.r), l.n]));
  }
  // Sólo lo que puso Use all y sigue igual: lo que se cambió después a
  // mano es de quien lo cambió.
  const deshacibles = (vendor) => {
    const u = _usado.get(mayus(vendor));
    return u ? master().filter(r => r && mayus(r.vendor) === mayus(vendor) && !colocada(r) && dentro(r) && num(r.orderOverride) === u.get(r.item)) : [];
  };
  function deshacer(vendor) {
    const M = master(), rs = deshacibles(vendor);
    _usado.delete(mayus(vendor));
    return poner(rs.map(r => [M.indexOf(r), '']));
  }

  window.BarStockUnNumero = { preparar, listo, numero, cuanto, dentro, esperan, resumen, alcanza, cerrado, contexto,
    usarTodo, deshacer, deshacibles, vendores };
})();
