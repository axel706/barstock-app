(() => {
  if (window.BarStockMobilePreguntasMuestras) return;

  // ── Las preguntas que rotan en la barra del Home ──────────────────────
  //
  // Axel, 2026-12-30: "las preguntas, todas las posibles deben rotar ahora
  // en ese campo, no solo Do we have n producto". buscador-vivo.js las
  // escribe; aquí está cuál toca y con qué botella.
  //
  // Cada línea de LISTA es una clase de pregunta de las que contestan
  // mobile-preguntas.js y mobile-preguntas-mas.js. Al añadir una allí, va
  // también aquí: si no, nadie sabe que se puede preguntar.
  //
  // ── La regla ─────────────────────────────────────────────────────────
  //
  // Lo que se ve escrito, copiado tal cual, contesta. Por eso una frase
  // sólo sale si:
  //   · `si`: esta persona tiene ese permiso y este restaurante ese dato
  //     (ni dinero sin Money, ni ventas sin Toast, ni fiestas sin
  //     TripleSeat, ni una lista que sale vacía);
  //   · la botella es de las que tienen respuesta (`de`);
  //   · entender() la lee como esa pregunta y con esa botella, comprobado
  //     aquí con la frase entera antes de enseñarla;
  //   · cabe entera en la barra de este teléfono (`cabe`, que mide).
  //
  // No lee para enseñar: usa lo que el Home ya cargó. Cuatro cosas que el
  // Home no siempre sabe se leen una vez, cuando les toca, y son pocas
  // filas: las pruebas de pour, los transfers, los días de entrega y
  // Trends (una fila, que tendencias.js guarda todo el día).

  const P = () => window.BarStockMobilePreguntas && window.BarStockMobilePreguntas._p;
  const Q = () => window.BarStockPreguntas;
  const LC = () => window.BarStockLiveCache;
  const MC = () => window.BarStockMobileCosts;
  const TT = () => window.BarStockTendencias;
  const PT = () => window.BarStockPourTries;
  const puede = (k) => { const g = window.BarStockGuest; return !g || !g.puede || g.puede(k); };
  const master = () => ((window.state && window.state.master) || []).filter(r => r && r.item);
  const num = (x) => Number(x) || 0;
  const LOCS = { 'The Crown Tavern': 'Crown', "Will's & Bill's": 'W&B', 'The Jockey Tavern': 'Jockey' };

  // ── De dónde salen los nombres ───────────────────────────────────────
  const toast = () => P().hayToast();
  const dinero = () => puede('ver_dinero');
  const ordenes = () => puede('ver_ordenes');
  const vende = () => master().filter(r => LC() && LC().toastLoVende && LC().toastLoVende(r)).map(r => r.item);
  const acaban = () => { const R = window.BarStockRunningOut; return R && (!LC() || !LC().listo || LC().listo()) ? R.lista().map(x => x.item) : []; };
  const filas = (xs) => [...new Set(xs)].filter(n => P().filaDe(n));
  const pedidas = () => filas(P().pedidos().slice(0, 12).flatMap(x => x.items.filter(i => num(i.finalOrder) > 0).map(i => i.item)));
  const vienen = () => filas(P().pedidos().filter(x => x.llega > Date.now()).flatMap(x => x.items.filter(i => num(i.finalOrder) > 0).map(i => i.item)));
  const conPrecio = () => master().filter(r => num(r.value) > 0).map(r => r.item);
  // Las que alguna factura ha traído: lo dice el reparto de Sent.
  const facturadas = () => { const L = window.BarStockLive, R = L && L.reparto && L.reparto(); return R && R.repartido ? filas([...R.repartido.values()].flat().filter(i => num(i.recibido) > 0).map(i => i.item)) : []; };
  const enZona = () => (window.BarStockZones && window.BarStockZones.activas && window.BarStockZones.activas() ? master().filter(r => num(r.onHand) > 0).map(r => r.item) : []);
  const conReceta = () => { const T = window.BarStockToastRecipes; return filas(P().recetas().flatMap(x => x.lineas.map(l => l.producto || (T.casaDe && T.casaDe(l))))); };
  const cocteles = () => [...new Set(P().recetas().filter(x => x.lineas.length).map(x => P().sinHH(x.titulo || x.nombre)))];
  // Los que se pueden costear: cada botella con su precio, y ninguna a
  // elegir por el cliente.
  const costeables = () => { const T = window.BarStockToastRecipes; const no = new Set(P().recetas().filter(x => !x.lineas.every(l => { const r = P().filaDe(l.producto || (T.casaDe && T.casaDe(l)) || ''); return !l.eleccion && r && num(r.value) > 0; })).map(x => P().sinHH(x.titulo || x.nombre))); return cocteles().filter(n => !no.has(n)); };
  // Los días con ventas de un periodo; sin él, los de "did we sell?", que
  // es esta semana. El lunes, o tras un festivo, aún no hay: entonces se
  // pregunta por la pasada, y no se enseña una respuesta que diga 0.
  const dias = (per) => {
    if (!toast()) return [];
    const T = P().tramo(per || null);
    return T.limite ? [] : T.hay.filter(d => !d.hoy && num(P().ventas().dia(d.f).botellas) > 0).map(d => d.f);
  };
  const PASADA = { k: 'semana', atras: 1 };
  const enDias = (per) => { const ds = dias(per); return !ds.length ? [] : vende().filter(n => { const x = P().porDia(n); return x && ds.reduce((s, d) => s + num(x[d]), 0) >= 0.5; }); };
  const DS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const elDia = (n) => dias({ k: 'dia', dia: DS.indexOf(n) }).length > 0;
  // Los cocteles que Toast vendió esos días.
  const vendidos = (ds) => {
    const M = window.BarStockMobilePreguntasMas;
    return ds.length && M && M.tragosDe ? M.tragosDe(ds).map(x => x.n) : [];
  };
  const tend = () => { const T = TT(); if (!T || !T.guardado) return null; const c = T.guardado(); if (!c && T.cargar) una('trends', () => T.cargar().then(() => 1)); return c || null; };
  const conTemporada = () => { const c = tend(); return c && c.sabeTemporadas ? filas(c.temporadas.map(t => t.producto)) : []; };
  // "What's in season?" contesta el mes de hoy: si nada sube en él, no sale.
  const enMes = () => { const c = tend(), M = window.BarStockMobilePreguntasMas; return !!(c && c.sabeTemporadas && M && M.enSazon && M.enSazon(c, null, P().hoy()).xs.length); };
  // La última que llegó (o la última de cada proveedor), si su factura ya
  // dice cómo vino: sin factura la respuesta es "no lo sé todavía".
  const llego = (v) => {
    if (!ordenes()) return [];
    const xs = P().pedidos().filter(x => x.llega <= Date.now() && Date.now() - x.llega < 7 * 864e5).sort((a, b) => b.llega - a.llega);
    const bien = (x) => { const c = x && P().comoLlego(x); return !!(c && c.estado !== 'waiting' && c.recibido >= c.pedido / 2); };
    return v ? [...new Set(xs.map(x => x.vendor))].filter(n => bien(xs.find(x => x.vendor === n))) : bien(xs[0]) ? [xs[0].vendor] : [];
  };
  const conteo = () => !!(window.BarStockCountReport && window.BarStockCountReport.lista && LC() && LC().conteo && LC().conteo());
  const CLASE = { vodka: 'Vodka', gin: 'Gin', rum: 'Rum', tequila: 'Tequila & Mezcal', bourbon: 'Whiskey & Bourbon' };
  const clases = () => { const v = new Set(vende()); return Object.keys(CLASE).filter(k => master().some(r => r.category === CLASE[k] && v.has(r.item))); };
  const vino = () => { const v = new Set(vende()); return master().some(r => r.category === 'Wine' && v.has(r.item)); };
  const ayer = () => dias({ k: 'ayer' }).length > 0;
  const ayerAno = () => { const V = window.BarStockVentasAno, h = P().hoy(); return ayer() && !!(V && V.tieneAno && V.tieneAno(Q().mas(h, -1))); };
  const facturas = () => dinero() && !!window.BarStockCostAutofill && P().hayFacturas();
  // Costs se arma solo con las facturas y Toast: con las dos hay semanas.
  const costos = () => !!(facturas() && toast() && MC() && MC().puede());
  const fiestas = () => { const H = window.BarStockMobileHome, S = H && H.semanaEventos && window.BarStockEventosPedido ? H.semanaEventos() : null; return S && S.estado === 'listo' ? S : null; };
  // Lo que la orden de esta semana tiene puesto y no ha salido. La lista de
  // Orders (listaResumen) diría lo mismo, pero lee los horarios.
  const aQuien = (r) => (typeof window.ordenaA === 'function' ? window.ordenaA(r) : r.vendor);
  const salio = (r) => typeof window.isRowPlaced === 'function' && !!window.isRowPlaced(r);
  // Con Orders apagado en la locación no hay nada por mandar.
  const porMandar = () => !(window.BarStockOrdersSwitch && window.BarStockOrdersSwitch.apagado()) && ordenes() && !!window.BarStockMobileOrders && typeof window.getEffectiveOrder === 'function' &&
    master().some(r => { const v = aQuien(r); return v && v !== 'UNKNOWN' && !salio(r) && num(window.getEffectiveOrder(r)) > 0; });
  // Se le pueden poner botellas a mano en la orden de esta semana.
  const alaOrden = () => (puede('ordenes') && typeof window.updateFinalOrder === 'function' && typeof window.supportsManualFinalOrder === 'function'
    ? master().filter(r => { const v = aQuien(r); return v && v !== 'UNKNOWN' && window.supportsManualFinalOrder(v) && !salio(r); }).map(r => r.item) : []);

  // Lo que se lee una vez, cuando le toca. Mientras, esa pregunta no sale.
  const _una = new Map();
  function una(k, f) {
    const kk = P().aqui() + '|' + k;
    if (!_una.has(kk)) {
      _una.set(kk, null);
      Promise.resolve().then(f).then(v => _una.set(kk, v), (e) => console.warn('[muestras] ' + k, e));
    }
    return _una.get(kk);
  }
  const pruebas = () => conteo() && !!window.BarStockPourTestsPdf && !!PT() && num(((PT().pruebas && PT().pruebas()) || una('pruebas', () => PT().leerPruebas()) || []).length) > 0;
  const otros = () => {
    const H = window.BarStockMobileHome, xs = window.BarStockLocationAccess && H && H.locaciones ? H.locaciones() : null;
    return (xs || []).map(l => l.name).filter(n => n !== P().aqui() && LOCS[n]).map(n => LOCS[n]);
  };
  // Con quién hubo transfers, y hacia dónde.
  const transfers = (entra) => {
    const T = window.BarStockTransfers;
    if (!T || !T.leer || !T.puede || !T.puede()) return [];
    const x = una('transfers', async () => {
      const [fs, ls, l] = await Promise.all([T.leer(), T.locaciones(), window.BarStockInventoryCloud.fetchLocationId()]);
      return fs.filter(t => t.status === 'confirmed' || t.status === 'pending').map(t => ({ n: LOCS[T.nombreDe(ls, T.otraLoc(t, l))], entra: T.entra(t, l) }));
    });
    return [...new Set((x || []).filter(t => t.n && t.entra === entra).map(t => t.n))];
  };
  // Las que tienen sugerencia: su proveedor tiene día de entrega.
  const sugerida = () => {
    const S = window.BarStockSugerencia, de = new Map();
    if (!S || !S.ventana || !window.BarStockSugerido) return [];
    // Los días de entrega los lee Orders; si aún no se abrió, se piden.
    if (!una('entregas', () => Promise.all([...new Set(master().map(r => r.vendor).filter(v => v && v !== 'UNKNOWN'))].map(v => S.preparar(v))).then(() => 1))) return [];
    const con = (v) => { if (!de.has(v)) de.set(v, !!S.ventana(v)); return de.get(v); };
    return vende().filter(n => { const r = P().filaDe(n); return r && r.vendor && con(r.vendor); });
  };

  // ── La lista ─────────────────────────────────────────────────────────
  //
  // `t`: la frase; {p} botella, {c} coctel, {v} proveedor, {k} clase, {l}
  // otro restaurante. `n`: cuántas palabras salen de golpe, en blanco; el
  // resto se escribe letra por letra, en azul. `g`: el tema, para que dos
  // seguidas no sean de lo mismo. `e`: lo que tiene que entender.
  const LISTA = [
    { t: 'How much {p} did we sell?', n: 2, g: 'venta', e: 'vendido', de: () => enDias() },
    { t: 'How much {p} last week?', n: 2, g: 'venta', e: 'vendido', de: () => enDias(PASADA) },
    { t: 'When does {p} run out?', n: 2, g: 'acaba', e: 'acaba', de: acaban },
    { t: 'What’s running out this week?', n: 1, g: 'acaba', e: 'porAcabar', si: () => acaban().length > 0 },
    { t: 'Why is {p} running out?', n: 2, g: 'acaba', e: 'porque', de: acaban },
    { t: 'When did we order {p}?', n: 2, g: 'orden', e: 'ultima', si: ordenes, de: pedidas },
    { t: 'What was our last order?', n: 2, g: 'orden', e: 'ultima', si: () => ordenes() && P().pedidos().length > 0 },
    { t: 'What’s on the way?', n: 1, g: 'llega', e: 'llegada', si: () => vienen().length > 0 },
    { t: 'Is {p} on the way?', n: 1, g: 'llega', e: 'llegada', de: vienen },
    { t: 'Did {v} come complete?', n: 1, g: 'llega', e: 'llegada', v: () => llego(true) },
    { t: 'Did our last order come complete?', n: 2, g: 'llega', e: 'llegada', si: () => llego().length > 0 },
    { t: 'Should I order {p}?', n: 2, g: 'pedir', e: 'pedir', si: ordenes, de: sugerida },
    { t: 'What’s left to order?', n: 1, g: 'pedir', e: 'pedirTodo', si: porMandar },
    { t: 'Add 2 {p} to the order', n: 1, g: 'pedir', e: 'accion', de: alaOrden },
    { t: 'What sells the most?', n: 2, g: 'top', e: 'top', si: () => toast() && vende().length > 0 },
    { t: 'What sells the least?', n: 2, g: 'top', e: 'top', si: () => toast() && vende().length > 0 },
    { t: 'Which cocktail sells the most?', n: 2, g: 'top', e: 'top', si: () => vendidos(dias(PASADA)).length > 0 },
    { t: 'How many {c} did we sell?', n: 2, g: 'coctel', e: 'trago', c: () => vendidos(dias()) },
    { t: 'How many {c} last week?', n: 2, g: 'coctel', e: 'trago', c: () => vendidos(dias(PASADA)) },
    { t: 'How many cocktails did we sell?', n: 2, g: 'coctel', e: 'tragos', si: () => vendidos(dias()).length > 0 },
    { t: 'What’s in a {c}?', n: 1, g: 'coctel', e: 'receta', c: cocteles },
    { t: 'What does a {c} cost?', n: 2, g: 'coctel', e: 'costoTrago', si: dinero, c: costeables },
    { t: 'Which drinks use {p}?', n: 2, g: 'coctel', e: 'receta', de: conReceta },
    { t: 'What was our best {d}?', n: 2, g: 'dia', e: 'topDia', si: toast, d: () => ['Friday', 'Saturday', 'Sunday'] },
    { t: 'What’s our busiest hour?', n: 1, g: 'dia', e: 'hora', si: toast },
    { t: 'What did we sell yesterday?', n: 2, g: 'casa', e: 'casa', si: ayer },
    { t: 'How was {d}?', n: 1, g: 'casa', e: 'casa', d: () => DS.filter(elDia) },
    { t: 'Friday vs Saturday?', n: 1, g: 'compara', e: 'periodos', si: () => elDia('Friday') && elDia('Saturday') },
    { t: 'Saturday vs Sunday?', n: 1, g: 'compara', e: 'periodos', si: () => elDia('Saturday') && elDia('Sunday') },
    { t: 'This month vs last month?', n: 1, g: 'compara', e: 'periodos', si: toast },
    { t: 'Yesterday vs last year?', n: 1, g: 'compara', e: 'ano', si: () => dinero() && ayerAno() },
    { t: 'More {p} than last week?', n: 1, g: 'compara', e: 'comparar', de: () => enDias() },
    { t: 'How much {k} did we sell?', n: 2, g: 'venta', e: 'suma', si: () => dias().length > 0, k: clases },
    { t: 'How much {k} last week?', n: 2, g: 'venta', e: 'suma', si: () => dias(PASADA).length > 0, k: clases },
    { t: 'How much wine did we sell?', n: 2, g: 'venta', e: 'casa', si: () => dias().length > 0 && vino() },
    { t: 'How much wine last week?', n: 2, g: 'venta', e: 'casa', si: () => dias(PASADA).length > 0 && vino() },
    { t: 'How much is {p}?', n: 2, g: 'precio', e: 'precio', si: dinero, de: conPrecio },
    { t: 'What went up in price?', n: 1, g: 'precio', e: 'precio', si: () => dinero() && !!window.BarStockMarginEdgePurchases && P().hayFacturas() },
    { t: 'Who sells {p} cheaper?', n: 1, g: 'precio', e: 'barato', si: () => dinero() && P().hayFacturas(), de: facturadas },
    { t: 'What did we spend this month?', n: 2, g: 'gasto', e: 'gasto', si: facturas },
    { t: 'What’s our liquor cost?', n: 1, g: 'gasto', e: 'costo', si: costos },
    { t: 'What’s our wine cost?', n: 1, g: 'gasto', e: 'costo', si: costos },
    { t: 'What’s on the shelf worth?', n: 1, g: 'estante', e: 'estante', si: () => { const H = window.BarStockMobileHome; return dinero() && !!(H && H.estante && H.estante()); } },
    { t: 'What has not moved?', n: 1, g: 'estante', e: 'quieto', si: () => !!window.BarStockDormant && conteo() },
    { t: 'What didn’t sell last week?', n: 1, g: 'estante', e: 'quieto', si: () => toast() && vende().length > 0 },
    { t: 'Where is the {p}?', n: 2, g: 'estante', e: 'donde', de: enZona },
    { t: 'When was the last count?', n: 2, g: 'conteo', e: 'conteo', si: conteo },
    { t: 'What came up short last count?', n: 1, g: 'conteo', e: 'corto', si: () => conteo() && toast() },
    { t: 'What keeps coming up short?', n: 1, g: 'conteo', e: 'corto', si: () => conteo() && toast() },
    { t: 'How are the pour tests going?', n: 2, g: 'conteo', e: 'prueba', si: pruebas },
    { t: 'Any parties this week?', n: 1, g: 'fiesta', e: 'eventos', si: () => { const S = fiestas(); return !!S && S.eventos.length > 0; } },
    { t: 'When is the next party?', n: 2, g: 'fiesta', e: 'eventos', si: () => !!fiestas() },
    { t: 'What’s rising?', n: 1, g: 'sube', e: 'tendencia', si: () => { const c = tend(); return !!(c && c.semanas && c.sabeSubir); } },
    { t: 'What’s in season?', n: 1, g: 'sube', e: 'tendencia', si: enMes },
    { t: 'When does {p} go up?', n: 2, g: 'sube', e: 'tendencia', de: conTemporada },
    { t: 'What did we send to {l}?', n: 2, g: 'otro', e: 'transfers', l: () => transfers(false) },
    { t: 'What did we get from {l}?', n: 2, g: 'otro', e: 'transfers', l: () => transfers(true) },
    { t: 'Does {l} have {p}?', n: 1, g: 'otro', e: 'otra', l: otros, de: vende }
  ];

  function barajar(xs) {
    const l = xs.slice();
    for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
    return l;
  }
  // "How much" en blanco y de golpe; "Campari did we sell?" letra a letra.
  function partir(s, n) {
    const w = s.split(' ');
    return { pre: w.slice(0, n).join(' '), resto: w.slice(n).join(' ') };
  }

  // Una frase de esta clase, o null si aquí no hay ninguna buena.
  // `todas`: todas las que podrían salir (para probarlas).
  function frases(L, cabe, todas) {
    if (L.si && !L.si()) return [];
    const poner = (t, k, xs) => xs.flatMap(x => t.map(y => Object.assign({}, y, { s: y.s.replace('{' + k + '}', () => x.t), [k]: x.n })));
    let ops = [{ s: L.t }];
    for (const k of ['v', 'k', 'd', 'l', 'c']) if (L[k]) ops = poner(ops, k, barajar(L[k]()).map(n => ({ t: n, n })));
    if (L.de) ops = poner(ops, 'p', barajar(L.de()).map(n => ({ t: P().corto(n), n })));
    const out = [], ctx = P().contexto();
    for (const o of ops) {
      if (!cabe(o.s)) continue;
      const e = Q().entender(o.s, ctx);
      if (e.tipo !== L.e || (o.p && e.producto !== o.p) || (o.c && e.bebida !== o.c) || (!o.p && e.producto)) continue;
      out.push(o);
      if (!todas) break;
    }
    return out;
  }

  let _mazo = [], _tema = '', _loc = '';
  // La siguiente: { pre, resto }, o null si de momento no hay ninguna.
  function ejemplo(cabe) {
    if (!P() || !Q() || !master().length) return null;
    P().leerVentas();
    if (_loc !== P().aqui()) { _loc = P().aqui(); _mazo = []; }
    // Se reparten todas antes de repetir. Las que hoy no tienen respuesta
    // se saltan, y a la vuelta se vuelve a mirar.
    for (let vuelta = 0; vuelta < 2; vuelta++) {
      if (!_mazo.length) _mazo = barajar(LISTA);
      const saltadas = [];
      while (_mazo.length) {
        const L = _mazo.pop();
        if (L.g === _tema) { saltadas.push(L); continue; }
        const o = frases(L, cabe || (() => true))[0];
        if (!o) continue;
        _mazo = saltadas.concat(_mazo);
        _tema = L.g;
        return partir(o.s, L.n);
      }
      // Las que sólo repetían el tema, al final de la vuelta siguiente.
      _mazo = saltadas.concat(barajar(LISTA.filter(L => !saltadas.includes(L))));
    }
    _tema = '';
    return null;
  }

  window.BarStockMobilePreguntasMuestras = { LISTA, ejemplo, frases, partir };
})();
