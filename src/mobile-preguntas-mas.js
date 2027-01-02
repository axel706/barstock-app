(() => {
  if (window.BarStockMobilePreguntasMas) return;

  // ── El resto de las preguntas (Axel, 2026-12-30) ─────────────────────
  //
  // "¿5 preguntas? ¿Que no hiciste muchas más?" La lámina "El buscador
  // que contesta" traía 36 tipos marcados "Ya" o "Falta poco"; las cinco
  // primeras están en mobile-preguntas.js y éstas son las demás, con la
  // misma tarjeta. Aquí sólo se leen y se dicen: las reglas para entender
  // están en preguntas.js y las piezas de la tarjeta, en
  // mobile-preguntas.js (`_p`).
  //
  // ── La misma regla ───────────────────────────────────────────────────
  //
  // Cada número sale de la función de su pantalla:
  //   · dónde está            zones.donde (la ficha)
  //   · lo que vale           el estante del Home
  //   · lo que no se mueve    dormant-items (8 semanas)
  //   · más y menos vendido   toast-sales.masVendido (Sales)
  //   · el año pasado         ventas-ano (Sold del Home: misma pareja de días)
  //   · cuánto pedir          sugerido.de (la orden y Trends)
  //   · qué falta por mandar  mobile-orders.listaResumen (Orders › Open)
  //   · precio y su factura   marginedge-purchases.leerHistorial (la ficha)
  //   · lo gastado            cost-autofill.leer (Costs)
  //   · liquor y wine cost    mobile-costs (las semanas aprobadas)
  //   · conteos               count-report (Counts)
  //   · pruebas de pour       pour-tests-pdf.leer (Counts › Trend)
  //   · recetas               toast-recipes
  //   · fiestas               eventos-pedido (TripleSeat, sólo definitivas)
  //   · qué sube, temporada   tendencias (Trends)
  //   · transfers             transfers.leer (60 días)
  //
  // Nada se hace al preguntar: "add 3 Aperol" enseña el botón, y lo que
  // hace es lo mismo que el de Trends. Ninguna lectura escribe.

  const P = () => window.BarStockMobilePreguntas._p;
  const Q = () => window.BarStockPreguntas;
  const M = () => window.BarStockMobile;
  const LC = () => window.BarStockLiveCache;
  const TS = () => window.BarStockToastSales;
  const TR = () => window.BarStockToastRecipes;
  const R = () => window.BarStockRest;
  const num = (x) => Number(x) || 0;
  const r1 = (n) => Math.round(num(n) * 10) / 10;
  const esc = (s) => P().esc(s);
  const b1 = (n) => P().b1(n);
  const bot = (n) => P().bot(n);
  const d0 = (n) => P().dinero0(n);
  const d2 = (n) => '$' + num(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const tar = (o) => P().tarjeta(o);
  const filas = (xs) => P().filas(xs);
  const tira = (xs) => P().tira(xs);
  const master = () => (window.state && window.state.master) || [];
  const puede = (k) => { const g = window.BarStockGuest; return !g || !g.puede || g.puede(k); };
  const loc = () => window.BarStockInventoryCloud.fetchLocationId();
  const diaDe = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
  const cuantos = (n, uno, varios) => n + ' ' + (n === 1 ? uno : varios || uno + 's');
  const minus = (s) => String(s).replace(/^(\w)/, (c) => c.toLowerCase());

  // ── Lo que se lee al preguntar ───────────────────────────────────────
  // Una lectura por cosa y restaurante, y vale cinco minutos. Mientras
  // llega se dice qué se está leyendo; al llegar se repinta.
  const VIDA = 5 * 60 * 1000;
  let _l = new Map();
  function pide(k, f, ctx) {
    const kk = P().aqui() + '|' + k, x = _l.get(kk);
    if (x && (x.p || Date.now() - x.t < VIDA)) return x.listo ? x : null;
    const y = { p: null, t: 0, v: x ? x.v : null, e: null, listo: !!(x && x.listo) };
    const mapa = _l;
    _l.set(kk, y);
    let q;
    try { q = Promise.resolve(f()); } catch (e) { q = Promise.reject(e); }
    y.p = q.then((v) => { y.v = v; y.e = null; }, (e) => { console.warn('[preguntas] ' + k, e); y.e = e || true; })
      .then(() => { y.p = null; y.t = Date.now(); y.listo = true; if (mapa === _l) ctx.repintar(); });
    return y.listo ? y : null;
  }
  const fallo = (k, que) => tar({ k, n: 'I could not read ' + que, v: 'Check the connection and ask again.' });
  const leyendo = (t) => P().leyendo(t);
  const sinDinero = (k, n) => tar({ k, n, v: 'Your access does not include money. A manager can turn on “Money” for you in People.' });
  const sinOrdenes = () => P().sinPermiso();
  const ver = (ctx, it) => [['See product', () => ctx.abrirItem(it)]];
  const pantalla = (id) => () => { const m = M(); if (m && m.ir) m.ir(id); };
  const enPeriodo = (e, futuro) => (e.per ? Q().fechas(e.per, diaDe(Date.now()), futuro) : null);

  // ── Una clase entera, o un proveedor ─────────────────────────────────
  // "Tequila" es la categoría del inventario; "chardonnay", los que lo
  // llevan en el nombre. La etiqueta dice cuál de las dos fue.
  const CATEG = { tequila: 'Tequila & Mezcal', vodka: 'Vodka', gin: 'Gin', ginebra: 'Gin', rum: 'Rum', ron: 'Rum', bourbon: 'Whiskey & Bourbon', whiskey: 'Whiskey & Bourbon', whisky: 'Whiskey & Bourbon',
    brandy: 'Brandy & Cognac', cognac: 'Brandy & Cognac', liqueur: 'Liqueur' };
  function deClase(e) {
    const m = master().filter(r => r && r.item);
    if (e.vendor) {
      const v = String(e.vendor).toUpperCase();
      return { t: e.vendor, xs: m.filter(r => String(r.vendor || '').toUpperCase() === v) };
    }
    if (e.clase === 'vino') return { t: 'Wine', xs: m.filter(r => r.category === 'Wine') };
    if (e.clase === 'licor') return { t: 'Liquor', xs: m.filter(r => r.category && r.category !== 'Wine') };
    if (!e.cat) return null;
    const c = CATEG[e.cat], xs = c ? m.filter(r => r.category === c) : [];
    if (xs.length) return { t: c, xs };
    return { t: 'With “' + e.cat + '” in the name', xs: m.filter(r => Q().N(r.item).split(' ').some(y => Q().pega(e.cat, y))) };
  }
  const sinToast = (que) => tar({ k: 'Sold', n: 'No Toast sales here', v: 'I need Toast sales to say ' + que + '.' });

  // ── Vendido, sumado ──────────────────────────────────────────────────
  function suma(e, ctx) {
    const c = deClase(e);
    if (!c || !c.xs.length) return tar({ k: 'Sold', n: c ? c.t : '', v: 'There is nothing like that in the inventory.' });
    if (!P().hayToast()) return sinToast('how much of a whole group sold');
    return P().vendido({ productos: c.xs.map(r => r.item), per: e.per, etiqueta: c.t }, ctx);
  }

  // Los tragos de Toast, por coctel, con los de Happy Hour en el suyo. La
  // cuenta de `trago` para todos a la vez.
  function tragosDe(ds) {
    const en = new Set(ds), de = new Map();
    for (const x of P().recetas()) { const t = P().sinHH(x.titulo || x.nombre); for (const n of [x.nombre].concat(x.tambien || [])) de.set(Q().N(n), t); }
    const m = new Map();
    for (const v of P().ventas().base.ventas || []) {
      if (!en.has(v.business_date) || v.net === null || v.net === undefined || !/liquor|wine/i.test(String(v.sales_category || ''))) continue;
      const t = de.get(Q().N(v.toast_item_name));
      if (t) m.set(t, (m.get(t) || 0) + num(v.quantity));
    }
    return [...m].map(([n, q]) => ({ n, q })).filter(x => x.q > 0).sort((a, b) => b.q - a.q);
  }
  const tragosU = (n) => b1(n) + (Number(b1(n)) === 1 ? ' drink' : ' drinks');
  function tragos(e, ctx) {
    if (!P().hayToast()) return sinToast('how many drinks sold');
    const T = P().tramo(e.per);
    if (T.limite) return P().limite(T, 'Cocktails', '');
    if (!T.hay.length) return P().sinCargar(T, 'Cocktails', '');
    const tot = (ds) => tragosDe(ds).reduce((s, x) => s + x.q, 0), ds = T.hay.map(d => d.f), xs = tragosDe(ds), t = tot(ds);
    return tar({ k: 'Cocktails', p: T.f.txt, g: b1(t), u: Number(b1(t)) === 1 ? 'drink' : 'drinks', v: P().cero(T, t) || P().comparacion(T, tot, null, tragosU),
      x: filas(xs.slice(0, 5).map(x => ({ n: x.n, v: b1(x.q) }))), f: (xs.length > 5 ? 'And ' + (xs.length - 5) + ' more. ' : '') + P().pieToast(T) });
  }

  // ── Lo más y lo menos vendido ────────────────────────────────────────
  const CUATRO = { k: 'ultimos', n: 4, u: 'semanas', usa: [] };
  function top(e, ctx) {
    if (!P().hayToast()) return sinToast('what sells the most');
    const T = P().tramo(e.per || CUATRO), k = e.menos ? 'Sold the least' : 'Sold the most';
    if (T.limite) return P().limite(T, k, '');
    if (!T.hay.length) return P().sinCargar(T, k, '');
    const ds = T.hay.map(d => d.f), c = e.cocteles ? null : deClase(e), solo = c ? new Set(c.xs.map(r => r.item)) : null;
    let xs = e.cocteles ? tragosDe(ds) : TS().masVendido(P().ventas().base, ds, 'botellas').map(x => ({ n: x.nombre, q: x.botellas })).filter(x => !solo || solo.has(x.n));
    if (e.menos) xs = xs.slice().reverse();
    if (!xs.length) return tar({ k, p: T.f.txt, n: c ? c.t : '', v: 'Toast has none sold in those days.' });
    const uni = e.cocteles ? 'drink' : 'bottle', x0 = xs[0];
    // Un chorrito en cuatro semanas no son "0": eso sería no haberlo vendido.
    const val = (q) => (b1(q) === '0' ? 'Under 0.1' : b1(q));
    const en = (t, o) => [t, () => ctx.preguntar(o)];
    const chips = [];
    if (!e.cocteles && !c) chips.push(en('Cocktails', 'Which cocktail sells the most?'));
    if (!c) chips.push(e.menos ? en('The most', e.cocteles ? 'Which cocktail sells the most?' : 'What sells the most?') : en('The least', e.cocteles ? 'Which cocktail sells the least?' : 'What sells the least?'));
    return tar({ k, p: T.f.txt, n: x0.n, g: val(x0.q), u: Number(b1(x0.q)) === 1 ? uni : uni + 's', x: filas(xs.slice(1, 6).map(x => ({ n: x.n, v: val(x.q) }))),
      f: (c ? c.t + '. ' : '') + (e.menos ? 'Only what sold at least once. ' : '') + P().pieToast(T), a: !e.cocteles ? ver(ctx, x0.n) : [] }) + tira(chips);
  }

  // Qué día se vendió más: en dinero a quien lo ve, si no en botellas.
  function topDia(e) {
    if (!P().hayToast()) return sinToast('which day sold the most');
    const w = e.dia === undefined ? null : e.dia, D = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const T = P().tramo(e.per || (w === null ? CUATRO : { k: 'ultimos', n: 12, u: 'semanas', usa: [] })), k = (e.menos ? 'Slowest ' : 'Best ') + (w === null ? 'day' : D[w]);
    if (T.limite) return P().limite(T, k, '');
    const din = puede('ver_dinero'), V = P().ventas(), c = e.clase === 'licor' ? (din ? 'licor' : 'botLicor') : e.clase === 'vino' ? (din ? 'vino' : 'botVino') : (din ? 'dinero' : 'botellas');
    const xs = T.hay.filter(d => !d.hoy && (w === null || Q().semanaDia(d.f) === w)).map(d => ({ f: d.f, q: num(V.dia(d.f)[c]) })).filter(x => x.q > 0).sort((a, b) => (e.menos ? a.q - b.q : b.q - a.q));
    if (!xs.length) return P().sinCargar(T, k, '');
    const t = din ? d0 : bot;
    return tar({ k, p: T.f.txt, n: e.clase === 'vino' ? 'Wine' : e.clase === 'licor' ? 'Liquor' : 'Liquor and wine', g: Q().larga(xs[0].f), u: t(xs[0].q),
      x: filas(xs.slice(1, 5).map(x => ({ n: Q().larga(x.f), v: t(x.q) }))), f: (e.menos ? 'Days with no sales are left out. ' : '') + P().pieToast(T) });
  }

  // Dos periodos: "friday vs saturday", "this month vs last month".
  function periodos(e, ctx) {
    if (!P().hayToast()) return sinToast('how two dates compare');
    const din = puede('ver_dinero'), V = P().ventas(), h = P().hoy();
    let fs = e.pers.map(p => P().tramo(p));
    const l = fs.find(T => T.limite);
    if (l) return P().limite(l, 'Sold', '');
    // Un mes a medias contra uno entero mentiría: los mismos días de cada
    // uno, y se dice.
    let nota = '';
    const i = fs.findIndex(T => T.f.enCurso && T.f.k !== 'dia');
    if (i >= 0 && fs[1 - i].f.k === fs[i].f.k) {
      const n = fs[i].dias.filter(d => !d.hoy).length, otro = fs[1 - i];
      if (n && n < otro.dias.length) {
        fs = fs.map((T) => { const dias = T.dias.slice(0, n).filter(d => !d.hoy); return Object.assign({}, T, { dias, hay: dias.filter(d => !d.falta), faltan: dias.filter(d => d.falta) }); });
        nota = 'The first ' + cuantos(n, 'day') + ' of each one. ';
      }
    }
    if (fs.some(T => !T.hay.length)) return P().sinCargar(fs.find(T => !T.hay.length), 'Sold', '');
    let valor, uni, n;
    if (e.producto) {
      const pd = P().porDia(e.producto);
      if (!pd) return P().vendido({ productos: [e.producto], producto: e.producto, per: e.pers[0] }, ctx);
      valor = (ds) => P().r2(ds.reduce((s, d) => s + num(pd[d]), 0)); uni = bot; n = e.producto;
    } else if (e.bebida) {
      const nb = Q().N(e.bebida);
      valor = (ds) => (tragosDe(ds).find(x => Q().N(x.n) === nb) || { q: 0 }).q; uni = tragosU; n = e.bebida;
    } else if (e.cat || e.vendor) {
      const c = deClase(e), ps = (c ? c.xs : []).map(r => P().porDia(r.item)).filter(Boolean);
      valor = (ds) => P().r2(ps.reduce((t, pd) => t + P().r2(ds.reduce((s, d) => s + num(pd[d]), 0)), 0)); uni = bot; n = c ? c.t : '';
    } else {
      const c = e.clase === 'licor' ? (din ? 'licor' : 'botLicor') : e.clase === 'vino' ? (din ? 'vino' : 'botVino') : (din ? 'dinero' : 'botellas');
      valor = (ds) => P().r2(ds.reduce((s, d) => s + num(((d === h && V.hoy) || V.dia(d))[c]), 0)); uni = din ? d0 : bot;
      n = e.clase === 'vino' ? 'Wine' : e.clase === 'licor' ? 'Liquor' : 'Liquor and wine';
    }
    const q = fs.map(T => valor(T.hay.map(d => d.f)));
    const t = fs.map(T => T.f.txt.replace(/^(Yesterday|Today|This week|Last week), /, ''));
    const nada = fs.find((T, j) => !(q[j] > 0));
    return tar({ k: 'Sold', n, g: uni(q[0]), u: t[0], v: nada && !e.producto && !e.bebida && !e.cat && !e.vendor ? 'Toast has nothing sold on ' + esc(nada.f.txt) + '. Were you closed?' : P().contra(q[0], q[1], t[1], uni), x: filas(fs.map((T, j) => ({ n: T.f.txt, v: uni(q[j]) }))),
      f: nota + (fs.some(T => T.hay.some(d => d.hoy)) ? 'Today is not over. ' : '') + P().pieToast({ faltan: fs[0].faltan.concat(fs[1].faltan) }) });
  }

  // ── Contra el año pasado ─────────────────────────────────────────────
  // La pareja de cada día es la de Sold en el Home (ventas-ano.pareja):
  // sábado con sábado, y un festivo con su festivo.
  function ano(e, ctx) {
    const VA = window.BarStockVentasAno;
    if (e.bebida || (e.producto && !P().hayToast())) return tar({ k: 'Last year', n: e.bebida || e.producto, v: 'I can compare last year in money for the whole bar, or in bottles for one product.' });
    if (!P().hayToast() || !VA) return sinToast('how it compares with last year');
    if (!e.producto && !puede('ver_dinero')) return sinDinero('Last year', 'That comparison is in money');
    const h = P().hoy(), f = Q().fechas(e.per || { k: 'semana', atras: 1 }, h);
    const ds = [];
    for (let d = f.de; d <= f.a && ds.length < 63; d = Q().mas(d, 1)) if (d < h) ds.push(d);
    if (ds.length > 62) return tar({ k: 'Last year', n: 'That is a lot of days', v: 'Ask me for a day, a week or a month. The whole year is in Costs › Year.', a: abrirSi('costs') });
    if (!ds.length) return tar({ k: 'Last year', p: f.txt, n: 'Today is not over', v: 'The Sold card on Home compares today so far. I compare days that are closed.' });
    const par = ds.map(d => VA.pareja(d));
    const txtPar = ds.length === 1 ? (par[0].festivo ? par[0].festivo + ', ' : '') + Q().larga(par[0].fecha) + ', ' + par[0].fecha.slice(0, 4)
      : Q().corta(par[0].fecha) + ' – ' + Q().corta(par[par.length - 1].fecha) + ', ' + par[par.length - 1].fecha.slice(0, 4);
    const x = pide('ano|' + f.de + '|' + f.a, async () => {
      const l = await loc(), fs = [...new Set(ds.concat(par.map(p => p.fecha)))];
      return R().leerTodo('toast_sales_days?location_id=eq.' + encodeURIComponent(l) + '&business_date=in.(' + fs.join(',') + ')&select=business_date,closed,complete,totals');
    }, ctx);
    if (!x) return leyendo('Reading last year…');
    if (x.e) return fallo('Last year', 'last year’s sales');
    const de = new Map(x.v.filter(d => d.closed && d.complete !== false).map(d => [d.business_date, d]));
    const faltan = par.filter(p => !de.has(p.fecha)), fa = ds.filter(d => !de.has(d));
    if (faltan.length || fa.length) {
      return tar({ k: 'Last year', p: f.txt, n: 'I can’t compare ' + (ds.length === 1 ? 'that day' : 'those days'), v: faltan.length
        ? 'BarStock does not have ' + (faltan.length === par.length ? '<b>' + esc(txtPar) + '</b>' : cuantos(faltan.length, 'of the days', 'of the days') + ' from <b>' + esc(txtPar) + '</b>') + ' from Toast, so the comparison would be wrong.'
        : esc(cuantos(fa.length, 'of those days is', 'of those days are')) + ' not loaded from Toast yet.' });
    }
    if (e.producto) {
      const pd = P().porDia(e.producto), v = viejo(par[0].fecha < par[par.length - 1].fecha ? par[0].fecha : par[par.length - 1].fecha, par.reduce((m, p) => (p.fecha > m ? p.fecha : m), ''), ctx);
      if (!v) return leyendo('Adding up last year…');
      if (v.e) return fallo('Last year', 'last year’s sales');
      const V = P().ventas(), pa = (v.v.find(p => p.producto === e.producto) || {}).porDia || {};
      if (V.desde && ds[0] < V.desde) return tar({ k: 'Last year', p: f.txt, n: e.producto, v: 'Ask me for a day, a week or a month of the last 13 weeks.' });
      const a = P().r2(ds.reduce((s, d) => s + num((pd || {})[d]), 0)), b = P().r2(par.reduce((s, q) => s + num(pa[q.fecha]), 0));
      return tar({ k: 'Last year', p: f.txt, n: e.producto, g: b1(a), u: Number(b1(a)) === 1 ? 'bottle' : 'bottles', v: b > 0 ? P().contra(a, b, txtPar, bot) : 'Toast had none sold on ' + esc(txtPar) + '.',
        f: 'With today’s recipes and pours for both years. From Toast', a: ver(ctx, e.producto) });
    }
    const S = (fs) => P().r2(fs.reduce((s, d) => s + num(VA.soldDe(de.get(d).totals)), 0));
    const a = S(ds), b = S(par.map(p => p.fecha));
    return tar({ k: 'Last year', p: f.txt, n: 'Liquor and wine', g: d0(a), v: P().contra(a, b, txtPar, d0), x: filas([{ n: f.txt.replace(/^(Yesterday|Last week|This week), /, ''), v: d0(a) }, { n: txtPar, v: d0(b) }]),
      f: ds.length > 1 ? 'Each day against the same weekday, and holidays against the same holiday.' : par[0].festivo ? 'A holiday against the same holiday.' : 'The same weekday, a year ago.' });
  }

  // Botellas de días que el teléfono no guarda (más de 13 semanas): se
  // leen esos días y se calculan como los demás (toast-usage.calcular).
  // Un mes como mucho, y una lectura por rango.
  const MAX_VIEJO = 31;
  function viejo(de, a, ctx) {
    return pide('viejo|' + de + '|' + a, async () => {
      const U = window.BarStockToastUsage, l = encodeURIComponent(await loc());
      const [ventas, enlaces] = await Promise.all([
        R().leerTodo('toast_sales?location_id=eq.' + l + '&business_date=gte.' + de + '&business_date=lte.' + a +
          '&select=business_date,toast_item_guid,toast_item_name,toast_group,mods,quantity,net,sales_category&order=id.asc'),
        R().leerTodo('toast_item_links?location_id=eq.' + l + '&select=toast_item_guid,item_name,pour_oz,status,kind,toast_group&order=id.asc')]);
      if (TR() && (!TR().datos() || TR().datos().estado !== 'listo')) await TR().cargar();
      const TP = window.BarStockToastPours;
      let pourDe = null;
      if (TP) { try { await TP.cargar(); pourDe = (g) => TP.ozDe(TP.medidaDeGrupo(g)); } catch (err) { pourDe = null; } }
      const xs = U.calcular(ventas, enlaces, TR() ? TR().recetas() : [], U.tamanosDe(), pourDe, await U.casa()).productos;
      xs.dias = new Set(ventas.map(v => v.business_date));
      return xs;
    }, ctx);
  }
  // "¿Cuánto Aperol vendí en julio?" null si no puede: sigue el aviso de
  // hasta dónde llega el teléfono.
  function vendidoViejo(nombre, f, ctx) {
    if (!R() || !window.BarStockToastUsage) return null;
    const n = Math.round((Date.parse(f.a) - Date.parse(f.de)) / 864e5) + 1;
    if (n > MAX_VIEJO) return null;
    const x = viejo(f.de, f.a, ctx);
    if (!x) return leyendo('Adding up ' + f.txt + '…');
    if (x.e) return fallo('Sold', 'those days from Toast');
    if (!x.v.dias.size) return tar({ k: 'Sold', p: f.txt, n: nombre, v: 'BarStock has no Toast sales from those days.' });
    const p = x.v.find(y => y.producto === nombre), t = P().r2(p ? Object.values(p.porDia || {}).reduce((s, b) => s + num(b), 0) : 0);
    const sem = n >= 14 && t > 0 ? 'About <b>' + esc(bot(t / n * 7)) + '</b> a week.' : '';
    return tar({ k: 'Sold', p: f.txt, n: nombre, g: b1(t), u: Number(b1(t)) === 1 ? 'bottle' : 'bottles', v: sem || (t ? '' : 'Toast has none sold in those days.'),
      f: 'With today’s recipes and pours. From Toast' + (x.v.dias.size < n ? ', ' + x.v.dias.size + ' of ' + n + ' days had sales' : ''), a: ver(ctx, nombre) });
  }

  // ── A qué hora se vende más ──────────────────────────────────────────
  // El dinero por hora que guarda cada día de Toast. Sin permiso de Money
  // se dice qué parte de la noche fue cada hora, sin dólares.
  const h12 = (h) => ((h % 12) || 12) + (h < 12 ? ' AM' : ' PM');
  function hora(e, ctx) {
    if (!P().hayToast()) return sinToast('which hour sells the most');
    const h = P().hoy(), p = e.per && e.per.k !== 'dia' ? e.per : null, f = Q().fechas(p || CUATRO, h), w = e.per && e.per.k === 'dia' ? e.per.dia : null;
    if (Math.round((Date.parse(f.a) - Date.parse(f.de)) / 864e5) > 100) return tar({ k: 'Busiest hour', n: 'That is a lot of days', v: 'Ask me for a week or a month.' });
    const x = pide('hora|' + f.de + '|' + f.a, async () => R().leerTodo('toast_sales_days?location_id=eq.' + encodeURIComponent(await loc()) + '&business_date=gte.' + f.de + '&business_date=lte.' + f.a +
      '&select=business_date,closed,complete,totals'), ctx);
    if (!x) return leyendo('Reading the hours…');
    if (x.e) return fallo('Busiest hour', 'the hours from Toast');
    const ds = x.v.filter(d => d.closed && d.complete !== false && d.business_date < h && (w === null || Q().semanaDia(d.business_date) === w));
    const hs = Array(24).fill(0);
    let dias = 0;
    for (const d of ds) {
      let algo = 0;
      for (const [k, C] of Object.entries((d.totals && d.totals.cats) || {})) if (/liquor|wine/i.test(k) && Array.isArray(C.hours)) C.hours.forEach((n, i) => { hs[i] += num(n); algo += num(n); });
      if (algo > 0) dias++;
    }
    const t = hs.reduce((a, b) => a + b, 0);
    if (!(t > 0)) return tar({ k: 'Busiest hour', p: f.txt, n: 'Toast has no hours for those days' });
    const xs = hs.map((n, i) => ({ i, n })).filter(y => y.n > 0).sort((a, b) => b.n - a.n), din = puede('ver_dinero');
    const nom = (i) => h12(i) + ' to ' + h12((i + 1) % 24), val = (y) => (din ? d0(y.n / dias) : Math.round(y.n / t * 100) + '%');
    const D = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
    return tar({ k: 'Busiest hour', p: (w === null ? '' : D[w] + ', ') + (w === null ? f.txt : minus(f.txt)), n: 'Liquor and wine', g: nom(xs[0].i), u: '',
      v: '<b>' + Math.round(xs[0].n / t * 100) + '%</b> of ' + (w === null ? 'the day' : 'the day') + '’s sales' + (din ? ', about <b>' + esc(d0(xs[0].n / dias)) + '</b> a day.' : '.'),
      x: filas(xs.slice(1, 5).map(y => ({ n: nom(y.i), v: val(y) }))), f: 'Average of ' + cuantos(dias, 'day') + ' with sales, from Toast' });
  }

  // ── Dónde está, cuánto vale y qué no se mueve ────────────────────────
  const quedan = (r) => (LC() && LC().cuanto ? LC().texto(r, b1) : b1(r.onHand)) + ' left';
  function donde(e, ctx) {
    const Z = window.BarStockZones, r = P().filaDe(e.producto);
    if (!r) return '';
    const no = (v) => tar({ k: 'Where', n: r.item, g: quedan(r).replace(' left', ''), u: 'left', v, a: ver(ctx, r.item) });
    if (!Z || !Z.donde) return no('');
    const l = pide('zonas', async () => { if (!Z.lista().length) await Z.cargar(); return Z.activas(); }, ctx);
    if (!l) return leyendo('Reading the zones…');
    if (l.e || !l.v) return no('This restaurant is not counted by zones, so I only know how much there is.');
    const x = pide('donde|' + r.item, () => Z.donde(r.item), ctx);
    if (!x) return leyendo('Reading the zones…');
    const zs = x.v ? x.v.zonas.filter(z => z.botellas > 0) : [];
    if (!zs.length) return no('It was not in any zone the last time the zones were counted.');
    const m = zs.slice().sort((a, b) => b.botellas - a.botellas)[0], empate = zs.filter(z => b1(z.botellas) === b1(m.botellas)).length > 1, c = x.v.at ? Q().larga(diaDe(x.v.at)) : '';
    return tar({ k: 'Where', n: r.item, g: empate ? zs.length + ' zones' : m.zona, u: empate ? '' : zs.length === 1 ? bot(m.botellas) : 'has the most', x: zs.length > 1 ? filas(zs.map(z => ({ n: z.zona, v: bot(z.botellas) }))) : '',
      f: 'Counted' + (c ? ' ' + c : '') + '. Live stock says ' + quedan(r), a: ver(ctx, r.item) });
  }
  function estante(e, ctx) {
    if (LC() && LC().listo && !LC().listo()) { LC().cargar(); return leyendo('Reading live stock…'); }
    const H = window.BarStockMobileHome, x = H && H.estante ? H.estante() : null, B = LC() && LC().botellas ? LC().botellas() : null;
    if (!puede('ver_dinero') || e.botellas) {
      return B ? tar({ k: 'On the shelf', g: b1(B.total), u: 'bottles', v: B.live ? 'What should be there now: counted, plus what arrived, minus what Toast sold.' : 'As counted.' }) : '';
    }
    if (!x) return tar({ k: 'On the shelf', n: 'I can’t say what it is worth yet', v: 'There is no count with prices.' });
    const xs = x.live ? [{ n: 'Counted', v: d0(x.contado) }, { n: 'Arrived since', v: '+' + d0(x.llego) }, { n: 'Sold in Toast since', v: '−' + d0(x.vendido) }]
      : [{ n: 'Counted', v: d0(x.contado) }, { n: 'Invoiced since', v: '+' + d0(x.llego) }];
    return tar({ k: 'On the shelf', g: d0(x.total), u: B ? bot(B.total) : '', x: filas(xs), f: 'At your unit prices.' + (x.sin ? ' ' + cuantos(x.sin, 'item has', 'items have') + ' no price and ' + (x.sin === 1 ? 'is' : 'are') + ' left out.' : '') });
  }
  function quieto(e, ctx) {
    const din = puede('ver_dinero');
    if (e.per) {
      // "¿Qué no se vendió esta semana?": lo que Toast sí vende (algo en 13
      // semanas), hay en el estante y esos días no.
      if (!P().hayToast()) return sinToast('what did not sell');
      const T = P().tramo(e.per);
      if (T.limite) return P().limite(T, 'Did not sell', '');
      if (!T.hay.length) return P().sinCargar(T, 'Did not sell', '');
      const c = deClase(e), base = c ? c.xs : master().filter(r => r && r.item), hay = (r) => (LC() && LC().cuanto ? LC().cuanto(r) : num(r.onHand));
      const xs = base.filter(r => { const pd = P().porDia(r.item); return pd && hay(r) > 0 && !(T.hay.reduce((s, d) => s + num(pd[d.f]), 0) > 0); }).sort((a, b) => hay(b) - hay(a));
      if (!xs.length) return tar({ k: 'Did not sell', p: T.f.txt, n: 'Everything on the shelf sold', v: 'Of what Toast sells.' });
      return tar({ k: 'Did not sell', p: T.f.txt, n: c ? c.t : '', g: String(xs.length), u: xs.length === 1 ? 'product with stock' : 'products with stock', x: filas(xs.slice(0, 6).map(r => ({ n: r.item, v: bot(hay(r)) }))),
        f: (xs.length > 6 ? 'And ' + (xs.length - 6) + ' more. ' : '') + 'Only what Toast has sold in the last 13 weeks' }) + tira([['8 weeks or more', () => ctx.preguntar('What has not moved?')]]);
    }
    const D = window.BarStockDormant;
    if (!D || !D.stockMuerto) return '';
    const x = pide('quieto', () => D.cargar(), ctx);
    if (!x) return leyendo('Reading what moves…');
    if (x.e || !x.v) return fallo('Not moving', 'what moved');
    const val = (r) => num(r.onHand) * num(r.value);
    const xs = D.stockMuerto(master()).sort((a, b) => (din ? val(b) - val(a) : num(b.onHand) - num(a.onHand)));
    if (!xs.length) return tar({ k: 'Not moving', p: D.SEMANAS_QUIETO + ' weeks or more', n: 'Nothing is sitting there', v: 'Everything with stock moved in the last ' + D.SEMANAS_QUIETO + ' weeks.' });
    const t = xs.reduce((s, r) => s + val(r), 0);
    return tar({ k: 'Not moving', p: D.SEMANAS_QUIETO + ' weeks or more', g: String(xs.length), u: xs.length === 1 ? 'product with stock' : 'products with stock', v: din && t > 0 ? 'About <b>' + esc(d0(t)) + '</b> on the shelf.' : '',
      x: filas(xs.slice(0, 6).map(r => ({ n: r.item, s: bot(r.onHand), v: din && val(r) > 0 ? d0(val(r)) : '' }))), f: (xs.length > 6 ? 'And ' + (xs.length - 6) + ' more. ' : '') + 'No use in the counts and no order in that time' });
  }

  // ── Cuánto pedir y qué falta por mandar ──────────────────────────────
  const MO = () => window.BarStockMobileOrders;
  const pide1 = (r) => (typeof window.getEffectiveOrder === 'function' ? num(window.getEffectiveOrder(r)) : num(r.toOrder));
  const aQuien = (r) => (typeof window.ordenaA === 'function' ? window.ordenaA(r) : String(r.vendor || '').toUpperCase());
  const colocada = (r) => typeof window.isRowPlaced === 'function' && !!window.isRowPlaced(r);
  // Orders apagado en la locación (orders-switch.js): lo de pedir no se
  // ofrece, y si se pregunta se dice por qué.
  const sinOrders = () => { const S = window.BarStockOrdersSwitch; return !!(S && S.apagado()); };
  const apagadas = () => tar({ k: 'Orders', n: 'Orders are off at this restaurant', v: 'It orders by hand, with the order sheet in Inventory.' });
  const abrirOrden = (v) => () => { if (MO() && MO().abrirVendor) MO().abrirVendor(v); };
  function pedir(e, ctx) {
    if (sinOrders()) return apagadas();
    if (!puede('ver_ordenes')) return sinOrdenes();
    const r = P().filaDe(e.producto), SU = window.BarStockSugerido;
    if (!r) return '';
    if (LC() && LC().listo && !LC().listo()) { LC().cargar(); return leyendo('Reading live stock…'); }
    const x = SU ? pide('prep|' + r.vendor, () => SU.preparar([r.vendor]), ctx) : { v: null };
    if (!x) return leyendo('Working out the order…');
    const d = SU ? SU.de(r) : null, q = pide1(r), v = aQuien(r), ya = colocada(r);
    const viene = P().enCamino(r.item);
    const lin = [{ n: 'Left', v: quedan(r).replace(' left', '') }, { n: 'Par', v: b1(r.suggested) }];
    if (viene.length) lin.push({ n: 'On the way', s: viene[0].vendor + ', ' + P().cuandoLlega(viene[0].llega), v: bot(P().deItem(viene[0], r.item)), c: 'v' });
    if (!ya) lin.push({ n: 'In your ' + (v || '') + ' order now', v: b1(q) });
    const a = (!ya && v && v !== 'UNKNOWN' && q > 0 ? [['Open the ' + v + ' order', abrirOrden(v)]] : []).concat(ver(ctx, r.item));
    const nota = ya ? 'This cycle’s ' + v + ' order already went out.' : '';
    if (!d) {
      return tar({ k: 'How much to order', n: r.item, g: b1(q), u: Number(b1(q)) === 1 ? 'bottle, up to its par' : 'bottles, up to its par', v: esc(nota) || 'I can’t work out a suggestion for it yet: that needs a delivery day and weeks of counts.', x: filas(lin), a });
    }
    const w = window.BarStockSugerencia && window.BarStockSugerencia.ventana ? window.BarStockSugerencia.ventana(r.vendor) : null;
    const de = [];
    if (d.colchon) de.push(b1(d.colchon) + ' extra cushion'); if (d.sube) de.push(b1(d.sube) + ' because it is selling more');
    if (d.fiestas) de.push(b1(d.fiestas) + ' for a busy week'); if (d.eventos) de.push(b1(d.eventos) + ' for parties');
    const usa = d.sg && num(d.sg.semanal) > 0 ? 'It uses about <b>' + esc(bot(d.sg.semanal)) + '</b> a week' + (w && w.hasta ? ' and has to last until <b>' + esc(Q().larga(String(w.hasta).slice(0, 10))) + '</b>.' : '.') : '';
    return tar({ k: 'How much to order', n: r.item, g: b1(d.total), u: d.total === 1 ? 'bottle suggested' : 'bottles suggested',
      v: [esc(nota), d.total ? usa : 'What you have covers it. ' + usa, de.length ? 'Includes ' + esc(de.join(' and ')) + '.' : ''].filter(Boolean).join(' '), x: filas(lin), f: 'The same suggestion as in the order', a });
  }
  function pedirTodo(e) {
    if (sinOrders()) return apagadas();
    if (!puede('ver_ordenes')) return sinOrdenes();
    const O = MO();
    if (!O || !O.listaResumen) return '';
    let vs = O.listaResumen().filter(v => v.filas.length);
    const abrir = [['Open Orders', pantalla('orders')]];
    if (e.vendor) {
      const v = vs.find(x => String(x.nombre).toUpperCase() === String(e.vendor).toUpperCase());
      if (!v) return tar({ k: 'Left to send', n: e.vendor, v: 'Nothing is waiting in that order: it went out this cycle, or everything is at its par.', a: abrir });
      const xs = v.filas.slice().sort((a, b) => pide1(b) - pide1(a));
      return tar({ k: 'Left to send', n: v.nombre + ' order', g: O.totalDe(v), u: cuantos(v.filas.length, 'product') + (puede('ver_dinero') ? ', ' + bot(v.botellas) : ''), x: filas(xs.slice(0, 8).map(r => ({ n: r.item, v: b1(pide1(r)) }))),
        f: (xs.length > 8 ? 'And ' + (xs.length - 8) + ' more. ' : '') + 'The quantities in your order now', a: [['Open the ' + v.nombre + ' order', abrirOrden(v.nombre)]] });
    }
    if (!vs.length) { const z = O.vacio ? O.vacio() : null; return tar({ k: 'Left to send', n: z ? z.titulo : 'Nothing to order', v: z ? esc(z.texto) : '' }); }
    return tar({ k: 'Left to send', g: String(vs.length), u: vs.length === 1 ? 'order' : 'orders', x: filas(vs.map(v => ({ n: v.nombre, s: cuantos(v.filas.length, 'product') + ', ' + bot(v.botellas), v: O.totalDe(v) }))), a: abrir });
  }

  // ── Dinero ───────────────────────────────────────────────────────────
  const MP = () => window.BarStockMarginEdgePurchases;
  const historial = (ctx) => (MP() && MP().leerHistorial ? pide('precios', () => MP().leerHistorial(400), ctx) : { v: [] });
  const diaPrecio = (h) => String(h.invoice_date || h.applied_at || '').slice(0, 10);
  function precio(e, ctx) {
    if (!puede('ver_dinero')) return sinDinero('Price', e.producto || 'Prices are money');
    const x = historial(ctx);
    if (!x) return leyendo('Reading the prices…');
    const hs = x.v || [], pct = (h) => (MP() && MP()._pct ? MP()._pct(h.price_before, h.price_after) : null);
    if (!e.producto) {
      if (!e.sube) return P().noSe({ raras: [] }, ctx);
      if (x.e) return fallo('Prices', 'the price changes');
      if (!hs.length) return tar({ k: 'Prices', n: 'I have no price changes', v: 'They come from the MarginEdge invoices whose prices you applied.' });
      const f = enPeriodo(e) || Q().fechas({ k: 'ultimos', n: 30, u: 'dias' }, diaDe(Date.now())), visto = new Set(), xs = [], raro = [];
      for (const h of hs) {
        const d = diaPrecio(h), p = pct(h);
        if (d < f.de || d > diaDe(Date.now()) || (f.a < d && f.k !== 'ultimos') || !(p > 0) || visto.has(h.item_name) || !P().filaDe(h.item_name)) continue;
        visto.add(h.item_name);
        // Casi el doble de una factura a otra es casi siempre un precio
        // corregido (una caja, otra botella), no una subida: aparte.
        if (p >= 90) { raro.push(h); continue; }
        xs.push({ h, p, d });
      }
      xs.sort((a, b) => b.p - a.p);
      if (!xs.length) return tar({ k: 'Prices went up', p: f.txt, n: 'No price went up', v: 'Going by the invoices whose prices you applied.' });
      return tar({ k: 'Prices went up', p: f.txt, g: String(xs.length), u: xs.length === 1 ? 'product' : 'products',
        v: raro.length ? esc(raro[0].item_name) + (raro.length > 1 ? ' and ' + (raro.length - 1) + ' more' : '') + ' went from ' + esc(d2(raro[0].price_before)) + ' to ' + esc(d2(raro[0].price_after)) + ', which looks like a correction, so I left ' + (raro.length > 1 ? 'them' : 'it') + ' out.' : '',
        x: filas(xs.slice(0, 6).map(y => ({ n: y.h.item_name, s: d2(y.h.price_before) + ' to ' + d2(y.h.price_after) + ', ' + Q().corta(y.d), v: '+' + y.p + '%', c: 'r' }))), f: (xs.length > 6 ? 'And ' + (xs.length - 6) + ' more. ' : '') + 'From the invoices whose prices you applied' });
    }
    const r = P().filaDe(e.producto), h = hs.filter(y => y.item_name === e.producto);
    if (!r) return '';
    if (!(num(r.value) > 0)) return tar({ k: 'Price', n: r.item, v: 'It has no price yet.', a: ver(ctx, r.item) });
    const u = h[0], p = u ? pct(u) : null;
    const v = !u ? '' : 'From invoice <b>' + esc(u.invoice_number || '—') + '</b>' + (diaPrecio(u) ? ', ' + esc(Q().larga(diaPrecio(u))) : '') + (u.vendor_name ? ', ' + esc(u.vendor_name) : '') + '.' +
      (p ? ' <span class="' + (p > 0 ? 'b' : 's') + '">' + (p > 0 ? '+' : '') + p + '%</span> from ' + esc(d2(u.price_before)) + '.' : '');
    // Si alguien lo cambió a mano después, la factura no es su origen.
    const suyo = u && Math.abs(num(u.price_after) - num(r.value)) < 0.005;
    // De una fecha que ya pasó, el de hoy y lo que dijeron las facturas.
    const deAntes = e.per && !(e.per.k === 'hoy' || e.per.k === 'estemes' || (e.per.k === 'semana' && !e.per.atras));
    return tar({ k: deAntes ? 'Price now' : 'Price', n: r.item, g: d2(r.value), u: 'a bottle', v: suyo || !u ? v : 'It was changed after its last invoice, which had ' + esc(d2(u.price_after)) + '.',
      x: h.length > 1 ? filas(h.slice(0, 3).map(y => ({ n: Q().corta(diaPrecio(y)) + ', ' + diaPrecio(y).slice(0, 4), v: d2(y.price_after) }))) : '', f: u ? '' : 'No invoice has changed this price in BarStock', a: ver(ctx, r.item) });
  }

  // Quién lo vende más barato: el precio por botella de su última factura
  // con cada proveedor, con la misma regla de cajas que Prices.
  function barato(e, ctx) {
    if (!puede('ver_dinero')) return sinDinero('Cheapest', e.producto);
    const it = e.producto;
    const x = pide('barato|' + it, async () => {
      const l = encodeURIComponent(await loc());
      const en = await R().leerTodo('marginedge_links?location_id=eq.' + l + '&item_name=eq.' + encodeURIComponent(it) + '&select=product_id&order=product_id.asc');
      // Las líneas corregidas a mano (Fix, en Sent) son de la botella que
      // dijo: las suyas entran, y las que se llevó otra, no.
      const mano = await R().leerTodo('invoice_line_links?location_id=eq.' + l + '&select=order_id,product_id,item_name&order=order_id.asc,product_id.asc').catch(() => []);
      const pr = [...new Set(en.concat(mano.filter(y => y.item_name === it)).map(y => String(y.product_id)))], suyos = new Set(en.map(y => String(y.product_id)));
      if (!pr.length) return [];
      const deMano = new Map(mano.map(y => [y.order_id + '|' + y.product_id, y.item_name]));
      const todas = await R().leerTodo('marginedge_invoice_lines?location_id=eq.' + l + '&product_id=in.(' + pr.map(encodeURIComponent).join(',') + ')' +
        '&invoice_date=gte.' + Q().mas(diaDe(Date.now()), -270) + '&select=order_id,invoice_date,vendor_name,vendor_item_name,packaging_id,product_id,quantity,unit_price,line_price&order=invoice_date.desc,order_id.desc');
      const ls = todas.filter(y => { const m = deMano.get(y.order_id + '|' + y.product_id); return m ? m === it : suyos.has(String(y.product_id)); });
      // El proveedor de verdad es el de la orden enlazada: MarginEdge pone
      // PLCB en lo que se le pide a LOOP, a Breakthru y a Southern.
      const ids = [...new Set(ls.map(y => y.order_id))].slice(0, 80);
      if (!ids.length) return ls;
      const en2 = await R().leerTodo('invoice_order_links?location_id=eq.' + l + '&order_id=in.(' + ids.map(encodeURIComponent).join(',') + ')&select=order_id,vendor_order_id&order=order_id.asc');
      const os = [...new Set(en2.map(y => String(y.vendor_order_id || '')).filter(y => y && y !== 'none'))];
      const vo = os.length ? await R().leerTodo('vendor_orders?id=in.(' + os.map(encodeURIComponent).join(',') + ')&select=id,vendor&order=id.asc') : [];
      const v = new Map(vo.map(y => [String(y.id), y.vendor])), de = new Map(en2.map(y => [String(y.order_id), v.get(String(y.vendor_order_id))]));
      return ls.map(y => Object.assign({}, y, { vendor_name: de.get(String(y.order_id)) || y.vendor_name }));
    }, ctx);
    if (!x) return leyendo('Reading the invoices…');
    if (x.e) return fallo('Cheapest', 'the invoices');
    const r = P().filaDe(it), act = num(r && r.value), por = new Map();
    let raros = 0;
    for (const l of x.v) {
      const p = num(l.unit_price), v = l.vendor_name || '';
      if (!(p > 0) || !(num(l.quantity) > 0) || !v || por.has(v) || /internal\s+transfer|^transfer$/i.test(v)) continue;
      // Un precio de caja entre botellas no se compara: se deja fuera.
      if (act > 0 && (p > act * 1.9 || p < act * 0.52)) { raros++; continue; }
      por.set(v, { v, p, d: String(l.invoice_date || '').slice(0, 10) });
    }
    const xs = [...por.values()].sort((a, b) => a.p - b.p);
    if (!xs.length) return tar({ k: 'Cheapest', n: it, v: 'No invoice of the last 9 months has it' + (raros ? ' at a bottle price' : '') + ', so I can’t compare.', a: ver(ctx, it) });
    if (xs.length === 1) return tar({ k: 'Cheapest', n: it, g: d2(xs[0].p), u: 'a bottle', v: 'Only <b>' + esc(xs[0].v) + '</b> has billed it in the last 9 months, last on ' + esc(Q().corta(xs[0].d)) + '.', a: ver(ctx, it) });
    return tar({ k: 'Cheapest', n: it, g: xs[0].v, u: d2(xs[0].p), v: esc(d2(xs[1].p - xs[0].p)) + ' less a bottle than ' + esc(xs[1].v) + '.', x: filas(xs.slice(0, 5).map(y => ({ n: y.v, s: 'Last invoice ' + Q().corta(y.d) + ', ' + y.d.slice(0, 4), v: d2(y.p) }))),
      f: 'Each one’s last invoice in the last 9 months', a: ver(ctx, it) });
  }

  function gasto(e, ctx) {
    if (!puede('ver_dinero')) return sinDinero('Spent', 'Spending is money');
    const A = window.BarStockCostAutofill;
    if (!A || !A.leer) return '';
    const f = Q().fechas(e.per || { k: 'estemes' }, diaDe(Date.now()));
    if (!f) return '';
    if (Math.round((Date.parse(f.a) - Date.parse(f.de)) / 864e5) > 62) return tar({ k: 'Spent', p: f.txt, n: 'That is a lot of invoices', v: 'Ask me for a week or a month.' });
    const x = pide('gasto|' + f.de + '|' + f.a, () => A.leer(f.de, f.a), ctx);
    if (!x) return leyendo('Reading the invoices…');
    if (x.e) return fallo('Spent', 'the invoices');
    const c = e.clase === 'vino' ? (v) => v.wine : e.clase === 'licor' ? (v) => v.liquor : (v) => v.wine + v.liquor;
    const vs = x.v.vendors.map(v => ({ n: v.name, q: c(v), w: v.wine, l: v.liquor, t: v.transfer })).filter(v => Math.abs(v.q) >= 0.005);
    const pie = (e.clase === 'vino' ? 'Wine' : e.clase === 'licor' ? 'Liquor' : 'Wine and liquor') + ' on MarginEdge invoices, by invoice date';
    const abre = puede('ver_ordenes') && MO() && MO().abrirSeccion ? [['Open Invoices', () => MO().abrirSeccion('inv')]] : [];
    if (!x.v.hayCompras) return tar({ k: 'Spent', p: f.txt, n: e.vendor || '', v: 'There are no invoices from those days. What you spend comes from MarginEdge.' });
    if (e.vendor) {
      const k = String(e.vendor).toUpperCase(), g = (A.GUARDADO || {})[k] || k, v = vs.find(y => String(y.n).toUpperCase() === String(g).toUpperCase());
      if (!v) return tar({ k: 'Spent', p: f.txt, n: e.vendor, g: '$0', v: 'No invoice of theirs has that date.', f: pie, a: abre });
      return tar({ k: 'Spent', p: f.txt, n: v.n, g: d0(v.q), x: e.clase ? '' : filas([{ n: 'Liquor', v: d0(v.l) }, { n: 'Wine', v: d0(v.w) }]), f: pie, a: abre });
    }
    const t = vs.reduce((s, v) => s + v.q, 0);
    return tar({ k: 'Spent', p: f.txt, n: e.clase === 'vino' ? 'Wine' : e.clase === 'licor' ? 'Liquor' : 'Wine and liquor', g: d0(t), x: filas(vs.map(v => ({ n: v.t ? 'Transfers' : v.n, v: d0(v.q) }))), f: pie, a: abre });
  }

  const MC = () => window.BarStockMobileCosts;
  function costo(e, ctx) {
    if (!puede('ver_dinero')) return sinDinero('Cost', 'Costs are money');
    if (!MC() || !MC().puede()) return '';
    const x = pide('costos', () => MC().cargar(), ctx);
    if (!x) return leyendo('Reading Costs…');
    const D = x.v;
    if (x.e || !D || D.error) return fallo('Cost', 'Costs');
    // Las semanas de Costs, con las que esperan su aprobación: los mismos
    // números que enseña su tarjeta, dichos como "sin aprobar".
    const sems = MC().todasLasSemanas().map(s => Object.assign({ pend: !!s.pend }, s.pend ? MC().numerosPend(s.pend) : MC().deReporte(s.rep))), abre = [['Open Costs', () => MC().abrir()]];
    if (!sems.length) return tar({ k: 'Cost', n: 'There is no week in Costs yet', a: abre });
    const txt = (s) => Q().corta(s.desde) + ' – ' + Q().corta(s.hasta), pf = enPeriodo(e);
    const largo = pf && pf.a > Q().mas(pf.de, 6);
    // De un mes, la última semana con la mayoría de sus días en él.
    const r = pf ? sems.slice().reverse().find(s => (largo ? Q().mas(s.desde, 3) <= pf.a && Q().mas(s.desde, 3) >= pf.de : s.desde <= pf.a && s.hasta >= pf.de)) : sems[sems.length - 1];
    if (!r) return tar({ k: 'Cost', p: pf.txt, n: 'That week is not in Costs', v: 'The last one is ' + esc(txt(sems[sems.length - 1])) + '.', a: abre });
    const vino = e.clase === 'vino', pw = (s) => MC().pct(s.w, s.sw), pl = (s) => MC().pct(s.l, s.sl), g = vino ? pw(r) : pl(r), meta = vino ? r.wt : r.lt;
    const p1 = (n) => (n === null ? '–' : n.toFixed(1) + '%'), con = (m) => (m === null || m === undefined ? '' : 'Target ' + m + '%');
    const otra = vino ? { n: 'Liquor cost', s: con(r.lt), v: p1(pl(r)) } : { n: 'Wine cost', s: con(r.wt), v: p1(pw(r)) };
    const i = sems.indexOf(r), prev = sems.slice(Math.max(0, i - 3), i).reverse().map(s => ({ n: txt(s), s: (vino ? 'Wine' : 'Liquor') + (s.pend ? ', not approved yet' : ''), v: p1(vino ? pw(s) : pl(s)) }));
    return tar({ k: vino ? 'Wine cost' : 'Liquor cost', p: txt(r), g: p1(g), tono: g !== null && meta !== null && g > meta ? 'a' : '',
      v: [g === null ? 'There are no sales that week to compare with.' : meta === null ? '' : g <= meta ? '<span class="s">Under</span> your ' + meta + '% target.' : '<span class="a">' + r1(g - meta).toFixed(1) + ' points over</span> your ' + meta + '% target.',
        r.pend ? 'That week still waits for you to approve it.' : ''].filter(Boolean).join(' '),
      x: filas([otra].concat(prev)), f: d0(vino ? r.w : r.l) + ' bought, ' + d0(vino ? r.sw : r.sl) + ' sold, as in Costs', a: abre });
  }

  // ── Conteos y pruebas ────────────────────────────────────────────────
  const CR = () => window.BarStockCountReport;
  const lista = (ctx) => pide('conteos', () => CR().lista(), ctx);
  const abrirConteos = (sem) => () => { const C = window.BarStockMobileCounts; if (!C) return; C.abrir(); if (sem && C.abrirConteo) C.abrirConteo(sem); };
  const durT = (ms) => { const S = window.BarStockCountSession; return S && S.fmtDur ? S.fmtDur(ms) : Math.round(ms / 60000) + ' min'; };
  // El conteo del que se habla: el último, o el de esos días.
  function elConteo(e, cs) {
    const f = enPeriodo(e);
    // El del domingo se cierra a menudo pasada la medianoche: vale por los dos.
    return f ? cs.find(c => [diaDe(c.fecha), diaDe(Date.parse(c.fecha) - 4 * 36e5)].some(d => d >= f.de && d <= f.a)) : cs[0];
  }
  const fechaC = (c) => Q().larga(diaDe(c.fecha));   // el mismo día que dice Counts
  const sinConteo = (e, cs) => tar({ k: 'Counts', p: e.per ? (enPeriodo(e) || {}).txt : '', n: cs.length ? 'No count closed in those days' : 'No count is closed yet', v: cs.length ? 'The last one was <b>' + esc(fechaC(cs[0])) + '</b>.' : '' });
  function conteo(e, ctx) {
    if (e.quien) return tar({ k: 'Counts', n: 'BarStock does not save who counted', v: 'It saves when each count closed, how long it took and what was counted.', a: [['Open Counts', abrirConteos()]] });
    if (!CR()) return '';
    const x = lista(ctx);
    if (!x) return leyendo('Reading the counts…');
    if (x.e) return fallo('Counts', 'the counts');
    const cs = x.v.conteos, c = elConteo(e, cs);
    if (!c) return sinConteo(e, cs);
    const i = cs.indexOf(c);
    return tar({ k: i ? 'Count' : 'Last count', g: fechaC(c), u: '', v: '<b>' + esc(cuantos(c.items, 'product')) + '</b>' + (c.activo ? ' in <b>' + esc(durT(c.activo)) + '</b>' : '') + (c.vs && c.vs.txt ? ', ' + esc(c.vs.txt) : '') + '.' +
      (c.botellas !== null && c.botellas !== undefined ? ' <b>' + esc(bot(c.botellas)) + '</b> counted.' : ''), x: filas(cs.slice(i + 1, i + 4).map(y => ({ n: fechaC(y), s: cuantos(y.items, 'product'), v: y.activo ? durT(y.activo) : '' }))),
      f: 'Active time, pauses not counted', a: [['Open that count', abrirConteos(c.semana)]] }) + (LD() ? tira([['What came up short?', () => ctx.preguntar('What came up short in the last count?')]]) : '');
  }
  const LD = () => window.BarStockLiveDiag;
  function corto(e, ctx) {
    if (!CR()) return '';
    const x = lista(ctx);
    if (!x) return leyendo('Reading the counts…');
    if (x.e) return fallo('Counts', 'the counts');
    const cs = x.v.conteos, c = elConteo(e, cs);
    if (!c) return sinConteo(e, cs);
    const y = pide('conteo|' + c.semana, () => CR().reporte(c.semana, x.v), ctx);
    if (!y) return leyendo('Reading the count of ' + fechaC(c) + '…');
    if (y.e) return fallo('Counts', 'that count');
    const rep = y.v, din = CR().veDinero(), abre = [['Open that count', abrirConteos(c.semana)]], p = fechaC(c);
    if (rep.sinCiclo) return tar({ k: 'Short', p, n: 'That count can’t say what came up short', v: 'It needs Toast sales between two counts to know how much there should have been.', a: abre });
    const val = (z) => (din && z.dinero !== null && z.dinero !== undefined ? CR().usd(z.dinero) : '');
    if (e.producto) {
      const z = rep.filas.find(q => q.item === e.producto), rei = rep.reincidentes.find(q => q.item === e.producto);
      if (!z || z.dif === null || z.dif === undefined) return tar({ k: 'Count', p, n: e.producto, v: z && z.msg ? esc(z.msg.txt) : 'That count has nothing to compare it with: Toast does not sell it, or it was not counted.', a: abre });
      const l = z.estado === 'corto' ? 'short' : z.estado === 'mas' ? 'over' : '';
      return tar({ cl: l === 'short' ? 'ojo' : '', k: 'Count', p, n: e.producto, g: l ? b1(Math.abs(z.dif)) : 'It matched', u: l ? (Number(b1(Math.abs(z.dif))) === 1 ? 'bottle ' : 'bottles ') + l : '', tono: l === 'short' ? 'a' : '',
        v: (z.msg ? esc(z.msg.txt) + (/[.?!]$/.test(z.msg.txt) ? ' ' : '. ') : '') + (rei ? '<b>' + rei.difs.length + ' counts in a row</b>.' : ''), x: filas([{ n: 'There should have been', v: b1(z.esperado) }, { n: 'Counted', v: b1(z.contado) }].concat(val(z) && l ? [{ n: 'Worth', v: val(z) }] : [])), a: abre.concat(ver(ctx, e.producto)) });
    }
    if (e.repite) {
      const xs = rep.reincidentes.filter(z => z.lado === 'corto');
      if (!xs.length) return tar({ k: 'Keeps coming up short', p, n: 'Nothing keeps coming up short', v: 'Going by the counts in a row up to that one.', a: abre });
      return tar({ cl: 'ojo', k: 'Keeps coming up short', p, g: String(xs.length), u: xs.length === 1 ? 'product' : 'products', x: filas(xs.slice(0, 6).map(z => ({ n: z.item, s: z.difs.map(d => b1(Math.abs(d))).join(', ') + ' short, oldest first', v: z.difs.length + ' in a row', c: 'a' }))),
        f: (xs.length > 6 ? 'And ' + (xs.length - 6) + ' more. ' : '') + 'In bottles, count by count', a: abre });
    }
    if (!rep.cortos.length) return tar({ k: 'Short', p, n: 'Nothing came up short', v: 'Every product was close to what it should have been.', a: abre });
    const rep2 = rep.reincidentes.filter(z => z.lado === 'corto').length;
    return tar({ cl: 'ojo', k: 'Short', p, g: String(rep.cortos.length), u: rep.cortos.length === 1 ? 'product' : 'products', v: '<b>' + esc(CR().cant(CR().val(rep.resumen.live, 'corto'))) + '</b> less than there should have been.' + (rep.resumen.revisar ? ' ' + cuantos(rep.resumen.revisar, 'product looks', 'products look') + ' like a counting mistake.' : ''),
      x: filas(rep.cortos.slice(0, 6).map(z => ({ n: z.item, s: val(z), v: b1(Math.abs(z.dif)) + ' short', c: 'a' }))), f: (rep.cortos.length > 6 ? 'And ' + (rep.cortos.length - 6) + ' more. ' : '') + 'In bottles, against Toast and the invoices', a: abre }) +
      (rep2 ? tira([['What keeps coming up short?', () => ctx.preguntar('What keeps coming up short?')]]) : '');
  }
  const RES = { worked: ['Worked', 'v'], better: ['Better, not there', ''], same: ['Did not help', 'a'], past: ['Went past', 'r'] };
  function prueba(e, ctx) {
    const PT = window.BarStockPourTestsPdf;
    if (!PT || !PT.leer || !CR()) return '';
    const l = lista(ctx);
    if (!l) return leyendo('Reading the pour tests…');
    const x = pide('pruebas', () => PT.leer(l.v), ctx);
    if (!x) return leyendo('Reading the pour tests…');
    if (x.e) return fallo('Pour tests', 'the pour tests');
    const abre = [['Open Counts', abrirConteos(l.v && l.v.conteos[0] ? l.v.conteos[0].semana : null)]];
    const gs = x.v.filter(g => !e.producto || g.item === e.producto);
    if (!gs.length) return tar({ k: 'Pour tests', n: e.producto || 'There are no pour tests yet', v: e.producto ? 'It has no pour test.' : 'They start in Counts, on a product that keeps coming up short.', a: abre });
    const ps = gs.map(g => g.pruebas[0]), oz = (n) => b2(n) + ' oz', esp = ps.filter(p => !p.res && !p.cortada);
    const linea = (p) => ({ n: e.producto ? (p.empezada ? 'Since ' + Q().larga(diaDe(p.empezada)) : p.item) : p.item, s: p.cambios.slice(0, 2).map(c => c.receta + ' ' + b2(c.antes) + ' to ' + oz(c.despues)).join(', ') + (p.cambios.length > 2 ? ' and ' + (p.cambios.length - 2) + ' more' : ''),
      v: p.res && RES[p.res] ? RES[p.res][0] : p.cortada ? 'Not judged' : 'Waiting', c: p.res && RES[p.res] ? RES[p.res][1] : '' });
    return tar({ k: 'Pour tests', n: e.producto || '', g: e.producto ? null : String(ps.length), u: ps.length === 1 ? 'test' : 'tests', v: esp.length ? (esp.length === ps.length && ps.length > 1 ? 'All of them wait' : esp.length === 1 ? 'One waits' : esp.length + ' wait') + ' for the next count to say if it worked.' : '',
      x: filas((e.producto ? gs[0].pruebas : ps).slice(0, 6).map(linea)), f: e.producto && gs[0].pruebas[0].antes ? 'It was ' + b1(Math.abs(gs[0].pruebas[0].antes.dif)) + ' ' + (gs[0].pruebas[0].antes.dif < 0 ? 'short' : 'over') + ' when the test started' : '', a: abre });
  }
  const b2 = (n) => String(Math.round(num(n) * 100) / 100);

  // ── Recetas ──────────────────────────────────────────────────────────
  function conRecetas(ctx, f) {
    if (!TR()) return '';
    const d = TR().datos();
    if (!d || d.estado !== 'listo') {
      const x = pide('recetas', () => TR().cargar(), ctx);
      if (!x) return leyendo('Reading the recipes…');
      if (!TR().datos() || TR().datos().estado !== 'listo') return fallo('Recipes', 'the recipes');
    }
    return f();
  }
  const queLleva = (l) => l.producto || (TR().casaDe && TR().casaDe(l)) || l.etiqueta;
  // La receta de un coctel: la normal antes que la de Happy Hour.
  function laReceta(n) {
    const xs = P().recetas().filter(x => Q().N(P().sinHH(x.titulo || x.nombre)) === Q().N(n));
    return xs.find(x => !x.hh && x.lineas.length) || xs.find(x => x.lineas.length) || xs[0] || null;
  }
  const lineasDe = (x) => x.lineas.map(l => ({ l, p: queLleva(l), cond: [l.soloCon || (l.sinCon && l.sinCon.length) ? TR().condicion(l) : '', l.eleccion ? (/choice|liquor|spirit/i.test(l.etiqueta) ? 'the guest picks it' : 'or the guest’s own ' + String(l.etiqueta).toLowerCase()) : ''].filter(Boolean).join(', ') }));
  function receta(e, ctx) {
    return conRecetas(ctx, () => {
      if (e.bebida) {
        const x = laReceta(e.bebida);
        if (!x || !x.lineas.length) return tar({ k: 'Recipe', n: e.bebida, v: 'Its recipe is not written in BarStock yet.' });
        const t = x.lineas.reduce((s, l) => s + (l.soloCon ? 0 : num(l.oz)), 0);
        return tar({ k: 'Recipe', n: e.bebida, g: b2(t) + ' oz', u: 'from bottles', x: filas(lineasDe(x).map(y => ({ n: y.p, s: y.cond, v: b2(y.l.oz) + ' oz' }))), f: 'Only what comes from a bottle. No juice, soda or garnish' }) +
          tira((P().hayToast() ? [['Sold last week', () => ctx.preguntar('How many ' + e.bebida + ' did we sell last week?', { bebida: e.bebida })]] : []).concat(puede('ver_dinero') ? [['What it costs', () => ctx.preguntar('How much does a ' + e.bebida + ' cost?', { bebida: e.bebida })]] : []));
      }
      const it = e.producto, m = new Map();
      for (const x of P().recetas()) for (const l of x.lineas) if (queLleva(l) === it) { const n = P().sinHH(x.titulo || x.nombre); if (!m.has(n) || !x.hh) m.set(n, num(l.oz)); }
      const xs = [...m].sort((a, b) => a[0].localeCompare(b[0]));
      if (!xs.length) return tar({ k: 'Drinks', n: it, v: 'No recipe in BarStock uses it.', a: ver(ctx, it) });
      return tar({ k: 'Drinks', n: it, g: String(xs.length), u: xs.length === 1 ? 'drink uses it' : 'drinks use it', x: filas(xs.slice(0, 12).map(([n, oz]) => ({ n, v: b2(oz) + ' oz' }))), f: xs.length > 12 ? 'And ' + (xs.length - 12) + ' more' : '', a: ver(ctx, it) });
    });
  }
  // Lo que cuesta hacerlo: onzas por el precio de su botella y su tamaño.
  function costoTrago(e, ctx) {
    if (!puede('ver_dinero')) return sinDinero('Cost', e.bebida);
    return conRecetas(ctx, () => {
      const x = laReceta(e.bebida), U = window.BarStockToastUsage;
      if (!x || !x.lineas.length) return tar({ k: 'Cost to make', n: e.bebida, v: 'Its recipe is not written in BarStock yet.' });
      let t = 0; const sin = [], mas = [];
      const xs = lineasDe(x).map(y => {
        const r = P().filaDe(y.p), p = num(r && r.value), ml = num(r && r.bottleSizeMl) || (U && U.ML_SIN_TAMANO) || 750, c = p > 0 ? num(y.l.oz) * ((U && U.ML_POR_OZ) || 29.5735) / ml * p : null;
        // "Only with Creamy" no es de todos: se enseña y no se suma.
        if (y.l.soloCon) { if (c !== null) mas.push(d2(c) + ' ' + TR().condicion(y.l)); } else if (c === null) sin.push(y.p); else t += c;
        return { n: y.p, s: b2(y.l.oz) + ' oz' + (y.cond ? ', ' + y.cond : ''), v: c === null ? 'No price' : d2(c) };
      });
      return tar({ k: 'Cost to make', n: e.bebida, g: d2(t), u: sin.length ? 'or more' : 'in alcohol', v: [mas.length ? 'Plus ' + esc(mas.join(' and ')) + '.' : '', num(x.precio) > 0 ? 'It sells for <b>' + esc(d2(x.precio)) + '</b>.' : ''].filter(Boolean).join(' '), x: filas(xs),
        f: (sin.length ? sin.join(' and ') + ' has no price. ' : '') + 'Only the bottles, at your prices. No juice, soda or garnish' });
    });
  }

  // ── Fiestas ──────────────────────────────────────────────────────────
  function eventos(e, ctx) {
    const EP = window.BarStockEventosPedido, h = diaDe(Date.now());
    if (!EP || !EP.proximos) return '';
    let f = null;
    if (e.per && e.per.k !== 'semana') f = Q().fechas(e.per, h, !e.antes);
    else if (e.per && e.per.atras) f = Q().fechas(e.per, h);
    // "When is the next party": la primera de los próximos 30 días.
    const sig = !e.per && e.prox && !e.antes;
    if (sig) f = { de: h, a: Q().mas(h, 30), txt: 'Next 30 days', k: 'ultimos' };
    if (!f) { const W = EP.semana(0); f = { de: e.antes ? W.lunes : W.desde, a: W.fin, txt: 'This week, ' + Q().corta(W.lunes) + ' – ' + Q().corta(W.fin), k: 'semana', esta: true }; }
    if (f.enCurso && f.k !== 'dia' && e.per && e.per.k === 'estemes') f.a = Q().mas(Q().mas(f.de.slice(0, 8) + '28', 4).slice(0, 8) + '01', -1);
    const n = Math.round((Date.parse(f.a) - Date.parse(f.de)) / 864e5) + 1;
    if (n > 62) return tar({ k: 'Parties', p: f.txt, n: 'That is a lot of days', v: 'Ask me for a day, a week or a month.' });
    const x = pide('fiestas|' + f.de + '|' + n, () => EP.proximos({ hoy: f.de, dias: n }), ctx);
    if (!x) return leyendo('Reading the parties…');
    const r = x.v;
    if (r && r.estado === 'sinLocacion') return tar({ k: 'Parties', n: 'TripleSeat is not connected here', v: 'I read the parties from it.' });
    if (x.e || !r || r.estado !== 'listo') return fallo('Parties', 'TripleSeat');
    const xs = r.eventos.filter(y => y.dia >= f.de && y.dia <= f.a), inv = xs.reduce((s, y) => s + num(y.invitados), 0);
    const pie = ['Only definite parties with a bar', r.sinBar ? cuantos(r.sinBar, 'without a bar is', 'without a bar are') + ' left out' : '', r.sinDetalle ? cuantos(r.sinDetalle, 'could not be read', 'could not be read') : ''].filter(Boolean).join('. ');
    const TM = window.BarStockMobileTripleSeat, abre = f.esta && TM ? [['Open TripleSeat', () => TM.abrir()]] : [];
    if (!xs.length) return tar({ k: 'Parties', p: f.txt, n: 'No parties with a bar', f: pie, a: abre });
    if (sig) { const d = xs.map(y => y.dia).sort()[0]; xs.sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0)); return tar({ k: 'Next party', g: Q().larga(d), u: '', x: filas(xs.slice(0, 4).map(y => ({ n: Q().larga(y.dia) + (y.tipo ? ', ' + y.tipo : ''), v: num(y.invitados) + ' guests' }))), f: (xs.length > 4 ? 'And ' + (xs.length - 4) + ' more in 30 days. ' : '') + pie }); }
    const nom = (y) => (y.paquete ? EP.corto ? EP.corto(y.paquete.nombre) + ' bar' : y.paquete.nombre : 'Bar not recognized');
    return tar({ k: 'Parties', p: f.txt, g: String(inv), u: inv === 1 ? 'guest' : 'guests' + (xs.length === 1 ? ' in 1 party' : ' in ' + xs.length + ' parties'),
      x: filas(xs.slice(0, 8).map(y => ({ n: Q().larga(y.dia) + (y.tipo ? ', ' + y.tipo : ''), s: nom(y), v: num(y.invitados) + ' guests' }))), f: (xs.length > 8 ? 'And ' + (xs.length - 8) + ' more. ' : '') + pie, a: abre });
  }

  // ── Qué sube y qué tiene temporada ───────────────────────────────────
  //
  // Los productos que suben en los meses de la pregunta (preguntas.js,
  // `cuando`), lo que más se vende primero. Un producto de noviembre a
  // enero lleva sus tres meses en `meses`: el cambio de año no se nota.
  // La usan la respuesta y la barra que rota, para no ofrecerla vacía.
  function enSazon(c, e, hoy) {
    const T = window.BarStockTendencias, u = (e && e.cuando) || { k: 'ahora' }, m = Number(hoy.slice(5, 7)) - 1, de = e ? deClase(e) : null;
    const ms = u.k === 'todo' ? null : u.k === 'meses' ? u.m : [(m + (u.k === 'mas' ? u.n : 0) + 12) % 12];
    const solo = de ? new Set(de.xs.map(r => T.norm(r.item))) : null;
    const base = c.temporadas.filter(t => !solo || solo.has(T.norm(t.producto)));
    const xs = ms ? base.filter(t => t.meses.some(x => ms.includes(x))).sort((a, b) => b.alto - a.alto) : base;
    const nom = ms ? ms.map(x => T.MES_L[x]) : [];
    // ¿Hay datos de alguno de esos meses? W&B empieza el 20 de enero: decir
    // que en enero no sube nada sería decir algo que no se sabe.
    const con = [...c.porNombre.values()].filter(f => f.ano), visto = !ms || !con.length || con.some(f => ms.some(x => f.ano.meses[x] && f.ano.meses[x].n >= 2));
    return { xs, meses: ms, visto, todos: base.length, de, ahora: u.k === 'ahora',
      txt: u.txt || (nom.length < 2 ? nom.join('') : nom.slice(0, -1).join(', ') + ' and ' + nom[nom.length - 1]) };
  }
  function tendencia(e, ctx) {
    const T = window.BarStockTendencias;
    if (!T || !T.cargar) return '';
    if (!T.guardado()) {
      const x = pide('trends', () => T.cargar(), ctx);
      if (!x) return leyendo('Reading Trends…');
    }
    const c = T.guardado(), TM = window.BarStockMobileTrends, abre = TM ? [['Open Trends', () => TM.abrir()]] : [];
    if (!c || !c.semanas) return tar({ k: 'Trends', n: 'There are no weeks to compare yet', v: 'It needs sales or counts of several weeks.' });
    if (e.producto) {
      const y = c.porNombre.get(T.norm(e.producto)), u = y && y.subida, t = y && y.temporada, caja = TM && TM.cajaAno ? TM.cajaAno(e.producto) : null;
      const tx = t ? T.textoTemporada(t) : null;
      const g = u ? 'Rising' : t ? tx.b.replace(/\.$/, '') : 'No clear change';
      return tar({ k: 'Trends', n: e.producto, g, tono: '', v: u ? '<b>Since ' + esc(T.mesDia(u.desde)) + '.</b> ' + esc(T.porque(u)) + (t ? ' ' + esc(tx.b + ' ' + tx.p) : '') : t ? esc(tx.p) : c.sabeTemporadas ? 'It does not rise in certain months, and it is not rising now.' : 'It is not rising now. Seasons need about a year of data.',
        x: caja ? '<div class="m-pq-ano">' + TM.barras(y.ano, t ? t.meses : []) + '</div>' : '', f: caja ? 'Bottles a week, by month' : '', a: ver(ctx, e.producto).concat(abre) });
    }
    if (e.temporada) {
      if (!c.sabeTemporadas) return tar({ k: 'Seasons', n: 'Not enough months yet', v: 'Seasons need about a year of ' + (c.toast ? 'sales' : 'counts') + '.', a: abre });
      // Sólo lo que sube en el mes que se pregunta; sin decirlo, el de hoy
      // (Axel, 2026-12-31: "debería mostrarme qué se elevó en esta
      // temporada, NO TODAS"). Con la lista entera van en orden del año.
      const q = enSazon(c, e, P().hoy()), n = q.xs.length, de = q.de ? q.de.t.toLowerCase() + ' ' : '';
      const fila = (t) => ({ n: t.producto, s: 'Up in ' + T.mesesTxt(t) + (t.bajo >= 0.05 ? '. Usually ' + T.uno(t.bajo) : '. Almost none before'), v: T.uno(t.alto) + ' a week' });
      const otros = q.todos - n, resto = q.meses && otros > 0 ? cuantos(otros, 'product rises', 'products rise') + (n ? ' only in other months.' : ' in other months.') : '';
      abre.forEach(b => { b[1] = () => TM.abrir('temp'); });
      if (!q.visto) return tar({ k: 'Seasons', p: q.txt, n: 'No ' + (c.toast ? 'sales' : 'counts') + ' from ' + q.txt + ' yet', v: 'I need a few weeks of it to compare.' + (resto ? ' ' + resto : ''), a: abre });
      if (!n) return tar({ k: 'Seasons', p: q.meses ? q.txt : '', n: 'No ' + de + 'product rises clearly in ' + (q.meses ? q.txt : 'certain months'), v: resto, a: abre });
      return tar({ k: 'Seasons', p: q.ahora ? 'This month' : '', g: String(n), u: de + (n === 1 ? 'product rises in ' : 'products rise in ') + (q.meses ? q.txt : 'certain months'), x: filas(q.xs.map(fila)),
        f: 'Bottles a week in those months. ' + resto, a: abre });
    }
    if (!c.sabeSubir) return tar({ k: 'Rising now', n: 'Not enough weeks yet', v: 'It compares the last two weeks with the 8 before them.', a: abre });
    if (!c.subiendo.length) return tar({ k: 'Rising now', n: 'Nothing is rising right now', v: 'I look for what sells more than in any of the 8 weeks before, two weeks in a row.', a: abre });
    return tar({ k: 'Rising now', g: String(c.subiendo.length), u: c.subiendo.length === 1 ? 'product' : 'products', x: filas(c.subiendo.slice(0, 6).map(u => ({ n: u.producto, s: 'Usually ' + T.uno(u.siempre), v: T.uno(u.ahora) + ' a week', c: 'v' }))),
      f: (c.subiendo.length > 6 ? 'And ' + (c.subiendo.length - 6) + ' more in Trends. ' : '') + 'Bottles a week', a: abre });
  }

  // ── Transfers y los otros restaurantes ───────────────────────────────
  function transfers(e, ctx) {
    const T = window.BarStockTransfers, X = window.BarStockMobileTransfers;
    if (!T) return '';
    if (T.puede && !T.puede()) return tar({ k: 'Transfers', n: 'Your access does not include transfers' });
    const x = pide('transfers', async () => { const [fs, ls, l] = await Promise.all([T.leer(), T.locaciones(), loc()]); return { fs, ls, l }; }, ctx);
    if (!x) return leyendo('Reading the transfers…');
    if (x.e) return fallo('Transfers', 'the transfers');
    const { fs, ls, l } = x.v, f = enPeriodo(e), otra = e.loc && e.loc !== P().aqui() ? e.loc : null, corta = (s) => String(s || '').replace(/^the\s+/i, '');
    // Lo rechazado y lo deshecho no pasó.
    const xs = fs.filter(t => (t.status === 'confirmed' || t.status === 'pending') && (!otra || T.nombreDe(ls, T.otraLoc(t, l)) === otra) && (!f || (diaDe(t.moved_at) >= f.de && diaDe(t.moved_at) <= f.a)) &&
      (!(otra || e.entran) || T.entra(t, l) === !!e.entran)).sort((a, b) => Date.parse(b.moved_at) - Date.parse(a.moved_at));
    const que = otra ? (e.entran ? 'From ' : 'To ') + corta(otra) : 'Transfers', abre = [['Open Transfers', pantalla('transfers')]];
    if (!xs.length) return tar({ k: 'Transfers', p: f ? f.txt : 'Last ' + T.DIAS + ' days', n: otra ? 'Nothing ' + minus(que) : 'No transfers', a: abre });
    const t = xs.reduce((s, y) => s + num(y.qty), 0);
    return tar({ k: 'Transfers', p: f ? f.txt : 'Last ' + T.DIAS + ' days', n: que, g: b1(t), u: Number(b1(t)) === 1 ? 'bottle' : 'bottles',
      x: filas(xs.slice(0, 7).map(y => ({ n: T.miItem(y, l) || T.suItem(y, l) || '—', s: Q().larga(diaDe(y.moved_at)) + (otra ? '' : ', ' + (T.entra(y, l) ? 'from ' : 'to ') + corta(T.nombreDe(ls, T.otraLoc(y, l)))) + (y.status === 'pending' ? ', not confirmed yet' : ''), v: b1(y.qty) }))),
      f: xs.length > 7 ? 'And ' + (xs.length - 7) + ' more' : '', a: abre });
  }
  // Lo de otro restaurante: sólo si esta cuenta entra en él, y sólo lo de
  // su último conteo, que es lo que se sabe de lejos.
  function otra(e, ctx) {
    const A = window.BarStockLocationAccess;
    if (!e.producto) return tar({ k: 'Another restaurant', n: 'I answer for ' + P().aqui(), v: 'Sales, orders and counts of ' + (e.loc ? esc(e.loc) : 'another one') + ' are in BarStock when you switch to it. From here I can tell you what it counted of one bottle.' });
    if (!A || !A.getAllowedLocations) return '';
    const it = e.producto, x = pide('otra|' + it, async () => {
      const ls = (await A.getAllowedLocations() || []).filter(l => l.name !== P().aqui() && l.bar !== false);
      return Promise.all(ls.map(async (l) => {
        const [is, cs] = await Promise.all([R().leerTodo('inventory_items?location_id=eq.' + encodeURIComponent(l.id) + '&select=item_name,on_hand&order=item_name.asc'),
          R().leerTodo('count_sessions?location_name=eq.' + encodeURIComponent(l.name) + '&finished_at=not.is.null&select=finished_at&order=finished_at.desc&limit=1')]);
        return { n: l.name, is, c: cs[0] ? cs[0].finished_at : null };
      }));
    }, ctx);
    if (!x) return leyendo('Asking the other restaurants…');
    if (x.e) return fallo('Another restaurant', 'the other restaurants');
    const ls = x.v.filter(l => !e.loc || l.n === e.loc);
    if (!ls.length) return tar({ k: 'Another restaurant', n: e.loc || 'There is no other restaurant', v: e.loc ? 'Your account does not open it.' : 'Your account only opens this one.' });
    const xs = ls.map(l => {
      const exacto = l.is.filter(i => Q().N(i.item_name) === Q().N(it));
      const hay = exacto.length ? exacto : (() => { const d = Q().entender(P().corto(it), { productos: l.is.map(i => i.item_name), tragos: [], proveedores: [], aqui: '' }); const ns = d.tipo === 'hay' ? [d.producto] : d.tipo === 'cual' ? d.opciones : []; return l.is.filter(i => ns.includes(i.item_name)).slice(0, 4); })();
      return { l, hay, c: l.c ? 'Counted ' + Q().larga(diaDe(l.c)) : 'Never counted' };
    });
    if (xs.length === 1) {
      const y = xs[0];
      if (!y.l.c) return tar({ k: 'Another restaurant', n: y.l.n, v: 'It has no closed count in BarStock, so I don’t know what it has.' });
      if (!y.hay.length) return tar({ k: 'Another restaurant', p: y.c, n: y.l.n, v: 'It does not have <b>' + esc(it) + '</b> in its inventory.' });
      if (y.hay.length === 1) return tar({ k: y.l.n, p: y.c, n: y.hay[0].item_name, g: b1(y.hay[0].on_hand), u: Number(b1(y.hay[0].on_hand)) === 1 ? 'bottle counted' : 'bottles counted', f: 'Its last count, not what it has this minute' });
      return tar({ k: y.l.n, p: y.c, x: filas(y.hay.map(i => ({ n: i.item_name, v: b1(i.on_hand) }))), f: 'Its last count, not what it has this minute' });
    }
    return tar({ k: 'The other restaurants', n: it, x: filas(xs.map(y => ({ n: y.l.n, s: y.c, v: !y.l.c || !y.hay.length ? 'Not there' : b1(y.hay.reduce((s, i) => s + num(i.on_hand), 0)) }))), f: 'Their last count, in bottles' });
  }

  // ── Lo que se pide hacer ─────────────────────────────────────────────
  const SC = () => window.BarStockMobileCounts;
  const PANTS = {
    prueba: ['the pour tests', 'ti-flask', () => !!SC(), () => abrirConteos()()], conteos: ['Counts', 'ti-clipboard-list', () => !!SC(), () => abrirConteos()()],
    costs: ['Costs', 'ti-receipt-2', () => !!(MC() && MC().puede()), () => MC().abrir()], trends: ['Trends', 'ti-trending-up', () => !!(window.BarStockMobileTrends && window.BarStockMobileTrends.hayDatos()), () => window.BarStockMobileTrends.abrir()],
    transfers: ['Transfers', 'ti-arrows-exchange', () => !!(window.BarStockTransfers && window.BarStockTransfers.puede()), () => pantalla('transfers')()], pouriq: ['Pour·IQ', 'ti-brain', () => !sinOrders() && !!(window.BarStockMobilePourIq && window.BarStockMobilePourIq.puede()), () => pantalla('pouriq')()],
    tripleseat: ['TripleSeat', 'ti-calendar', () => { const B = window.BarStockBarPackages; return !!(window.BarStockMobileTripleSeat && B && B.locacionDe && B.locacionDe(P().aqui())); }, () => window.BarStockMobileTripleSeat.abrir()],
    sent: ['Sent', 'ti-send', () => puede('ver_ordenes') && !sinOrders(), () => MO().abrirSeccion('sent')], facturas: ['Invoices', 'ti-file-invoice', () => puede('ver_ordenes'), () => MO().abrirSeccion('inv')], orders: ['Orders', 'ti-shopping-cart', () => puede('ver_ordenes') && !sinOrders(), () => pantalla('orders')()],
    toast: ['Toast sales', 'ti-chart-bar', () => P().hayToast() && !!window.BarStockMobileSales, () => window.BarStockMobileSales.abrir({ atras: 0, dia: 'sem', vista: puede('ver_dinero') ? 'dinero' : 'botellas' })],
    running: ['Running out', 'ti-alert-triangle', () => !!window.BarStockRunningOutReview, () => window.BarStockRunningOutReview.abrir()], alerts: ['Alerts', 'ti-bell-ringing', () => true, () => pantalla('alerts')()],
    settings: ['Settings', 'ti-settings', () => puede('ver_ajustes'), () => pantalla('settings')()], quick: ['Quick order', 'ti-bolt', () => puede('ordenes'), () => pantalla('quick')()],
    inventory: ['Inventory', 'ti-package', () => true, () => pantalla('inventory')()], home: ['Home', 'ti-home', () => true, () => pantalla('home')()]
  };
  const abrirSi = (k) => (PANTS[k][2]() ? [['Open ' + PANTS[k][0], PANTS[k][3]]] : []);
  const _puestos = new Map();
  function accion(e, ctx) {
    if (e.hace === 'abrir') {
      const p = PANTS[e.pantalla];
      if (!p) return '';
      if (!p[2]()) return tar({ k: 'Open', n: 'You can’t open ' + p[0] + ' here', v: 'It is not connected at this restaurant, or your access does not include it.' });
      return P().titulo('Go to') + P().renglones([{ i: p[1], h: 'Open <u>' + esc(p[0]) + '</u>', f: p[3] }]);
    }
    const it = e.producto, r = it ? P().filaDe(it) : null;
    if (e.hace === 'transferir') {
      if (!window.BarStockTransfers || !window.BarStockTransfers.puede()) return tar({ k: 'Transfer', n: 'Your access does not include transfers' });
      return tar({ k: 'Transfer', n: it || '', v: 'I open a new transfer' + (it ? ' with it on the list' : '') + '. You choose the restaurant and how many, and you save it.',
        a: [['New transfer', () => { pantalla('transfers')(); const X = window.BarStockMobileTransfers; if (X && X.abrirNuevo) X.abrirNuevo(it || null); }]] });
    }
    if (!r) return '';
    if (e.hace === 'par') return tar({ k: 'Par', n: it, g: b1(r.suggested), u: 'is its par now', v: puede('editar_productos') ? 'You change it on its page' + (e.n !== null ? ': set it to <b>' + e.n + '</b> there.' : '.') : 'Changing it needs “Edit items” in your access.', a: ver(ctx, it) });
    if (e.hace === 'avisar') return tar({ k: 'Running low', n: it, g: quedan(r).replace(' left', ''), u: 'left', v: 'You report it on its page, with how many are left.', a: ver(ctx, it) });
    if (sinOrders()) return apagadas();
    if (!puede('ordenes')) return tar({ k: 'Order', n: it, v: 'Making orders is not in your access.' });
    const v = aQuien(r), q = pide1(r), i = master().indexOf(r), mano = typeof window.supportsManualFinalOrder === 'function' && window.supportsManualFinalOrder(v) && typeof window.updateFinalOrder === 'function';
    if (_puestos.get(it) === q && q > 0) return tar({ k: 'Order', n: it, g: b1(q), u: 'in the ' + v + ' order', v: '<span class="s">Done.</span> Nothing is sent until you send the order.', a: [['Open the ' + v + ' order', abrirOrden(v)]] });
    if (colocada(r)) return tar({ k: 'Order', n: it, v: 'This cycle’s ' + esc(v) + ' order already went out, so I can’t add to it. Quick order sends it apart.', a: [['Open Quick order', pantalla('quick')]] });
    if (!v || v === 'UNKNOWN' || !mano) return tar({ k: 'Order', n: it, v: v && v !== 'UNKNOWN' ? 'The ' + esc(v) + ' order does not take quantities by hand.' : 'It has no vendor yet. You set it on its page.', a: ver(ctx, it) });
    if (e.n === null || !(e.n > 0)) return pedir(e, ctx);
    const meta = e.suma ? q + e.n : e.n;
    return tar({ k: 'Order', n: it, g: b1(q), u: 'in the ' + v + ' order now', v: 'Nothing changes until you tap, and nothing is sent.',
      a: [[(e.suma && q > 0 ? 'Add ' + e.n + ', to ' + b1(meta) : 'Put ' + b1(meta) + ' in the order'), () => { if (master()[i] !== r) return; window.updateFinalOrder(i, meta); _puestos.set(it, meta); ctx.repintar(); }], ['Open the ' + v + ' order', abrirOrden(v)]] });
  }

  // ── Las que se ofrecen mientras se escribe ───────────────────────────
  // Sólo con lo que ya está leído: `si` no pide nada.
  const conCocteles = () => P().recetas().some(x => x.lineas.length);
  const PLANT = [
    { t: 'How much {p} should I order?', i: 'ti-shopping-cart', al: 'cuanto cuanta cuantas debo pedir necesito need to', si: () => puede('ver_ordenes') && !sinOrders() && !!window.BarStockSugerido },
    { t: 'What’s left to order?', i: 'ti-shopping-cart', al: 'que me falta pedir mandar por send do i need', si: () => puede('ver_ordenes') && !sinOrders() && !!MO() },
    { t: 'What sells the most?', i: 'ti-trophy', al: 'que se vende mas lo vendido top best seller which', si: () => P().hayToast() },
    { t: 'Which cocktail sells the most?', i: 'ti-glass-cocktail', al: 'que cual coctel trago se vende mas what top best drink', si: () => P().hayToast() && conCocteles() },
    { t: 'What came up short in the last count?', i: 'ti-clipboard-list', al: 'que salio corto en el ultimo conteo', si: () => !!CR() && !!CR().lista && P().hayToast() },
    { t: 'When was the last count?', i: 'ti-clipboard-list', al: 'cuando fue el ultimo conteo', si: () => !!CR() },
    { t: 'How much is {p}?', i: 'ti-tag', al: 'cuanto cuesta a como esta precio de price cost what', si: () => puede('ver_dinero') },
    { t: 'What went up in price?', i: 'ti-tag', al: 'que subio de precio prices', si: () => puede('ver_dinero') && !!MP() && P().hayFacturas() },
    { t: 'How much did we spend this month?', i: 'ti-receipt-2', al: 'cuanto gaste gastamos este mes', si: () => puede('ver_dinero') && !!window.BarStockCostAutofill && P().hayFacturas() },
    { t: 'What’s on the shelf worth?', i: 'ti-building-warehouse', al: 'cuanto vale lo que hay en el estante inventario how much is', si: () => puede('ver_dinero') },
    { t: 'What has not moved?', i: 'ti-zzz', al: 'que no se mueve ha movido lleva semanas sin moverse hasnt', si: () => !!window.BarStockDormant },
    { t: 'What’s rising?', i: 'ti-trending-up', al: 'que esta subiendo trending trend whats', si: () => !!(window.BarStockMobileTrends && window.BarStockMobileTrends.hayDatos()) },
    { t: 'What parties are there this week?', i: 'ti-calendar', al: 'que fiestas eventos hay esta semana any events do we have', si: () => PANTS.tripleseat[2]() },
    { t: 'Where is the {p}?', i: 'ti-map-pin', al: 'donde esta el la wheres', si: () => !!(window.BarStockZones && window.BarStockZones.activas && window.BarStockZones.activas()) },
    { t: 'Which drinks use {p}?', i: 'ti-glass-cocktail', al: 'que tragos cocteles usan llevan con what', si: conCocteles, solo: (p) => P().recetas().some(x => x.lineas.some(l => queLleva(l) === p)) }
  ];

  if (window.BarStockEvents && window.BarStockEvents.on) {
    for (const ev of ['invoicesUpdated', 'ordersUpdated', 'inventoryUpdated', 'transfersUpdated', 'toastSalesUpdated']) window.BarStockEvents.on(ev, () => { _l = new Map(); });
  }

  window.BarStockMobilePreguntasMas = { PLANT, vendidoViejo, deClase, tragosDe,
    enSazon, F: { suma, tragos, top, topDia, periodos, ano, hora, donde, estante, quieto, pedir, pedirTodo, precio, barato, gasto, costo, conteo, corto, prueba, receta, costoTrago, eventos, tendencia, transfers, otra, accion } };
})();
