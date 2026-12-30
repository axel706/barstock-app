(() => {
  if (window.BarStockMobilePreguntas) return;

  // ── El buscador que contesta (Axel, 2026-12-30, "La tarjeta") ────────
  //
  // "Do we have…" sigue buscando botellas igual que siempre y PRIMERO.
  // Esto sólo entra donde el buscador diría "Nothing called …": si lo
  // escrito es una pregunta que se entiende (preguntas.js, reglas, sin
  // IA), contesta con una tarjeta.
  //
  // ── De dónde salen los números ───────────────────────────────────────
  //
  // De las mismas funciones que las pantallas, nunca de una cuenta propia:
  //   · lo vendido          toast-sales (la tarjeta de Toast y Sales)
  //   · cuándo se acaba     live-cache y run-out (la ficha, Running out)
  //   · qué se acaba        running-out.lista (la tarjeta del Home)
  //   · órdenes y llegadas  state.orderHistory (la tarjeta de órdenes)
  //   · si llegó completa   order-receipts, por live-stock.leerReparto:
  //     lo mismo que enseña Sent, SIN la carga de Sent, que escribe los
  //     enlaces automáticos. Preguntar no puede cambiar nada.
  //   · sin Toast, lo usado entre conteos: product-weeks (la ficha).
  //
  // ── Las cinco primeras, y las demás ──────────────────────────────────
  //
  // Vendido, cuándo y por qué se acaba, qué se está acabando, la última
  // orden y qué llega están aquí. Lo demás (precios, conteos, recetas,
  // fiestas…), en mobile-preguntas-mas.js, con estas mismas piezas (`_p`).
  // Lo que se entiende y no se puede contestar lo dice: contestar otra
  // cosa sería peor. Y ninguna sugerencia ofrece algo que en ese
  // restaurante, o a esa persona, no se le pueda contestar.

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const b1 = (n) => String(Math.round((Number(n) || 0) * 10) / 10);
  // Como masVendido: a centésimas primero. 0.9496 es "0.95" y sale "1",
  // no "0.9": Sales y la respuesta decían números distintos.
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const bot = (n) => b1(n) + (Number(b1(n)) === 1 ? ' bottle' : ' bottles');
  const dinero0 = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('en-US');
  const Q = () => window.BarStockPreguntas;
  const MAS = () => window.BarStockMobilePreguntasMas;
  const TS = () => window.BarStockToastSales;
  const LC = () => window.BarStockLiveCache;
  const RO = () => window.BarStockRunningOut;
  const VD = () => window.BarStockVendorDelivery;
  const master = () => (window.state && window.state.master) || [];
  const puede = (k) => { const g = window.BarStockGuest; return !g || !g.puede || g.puede(k); };
  const veDinero = () => puede('ver_dinero');
  const veOrdenes = () => puede('ver_ordenes');
  const aqui = () => (window.BARSTOCK_CONFIG || {}).LOCATION_NAME || '';
  const filaDe = (nombre) => master().find(r => r && r.item === nombre) || null;
  const parDe = (r) => { const m = window.parAdjustments; return m && m.get ? m.get(r.item + '||' + (r.code || '')) || null : null; };
  const DL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const D3 = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const clave = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
  const diaNY = (ms) => clave.format(new Date(ms));
  const dif = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);

  // ── Lo que ya se leyó ────────────────────────────────────────────────
  // Sólo se guarda lo de la locación abierta; toast-sales tiene su propio
  // reloj, así que se le vuelve a pedir en cada pregunta.
  let _V = null, _Vloc = '', _R = null, _Rloc = '';
  const ventas = () => (_Vloc === aqui() ? _V : null);
  const reparto = () => {
    const L = window.BarStockLive;
    return (L && L.reparto && L.reparto()) || (_Rloc === aqui() ? _R : null);
  };
  const hayToast = () => { const V = ventas(); return !!(V && V.cargados); };
  const hoy = () => { const V = ventas(); return (V && V.base && V.base.hoy) || diaNY(Date.now()); };

  // El nombre del cóctel sin "HH": el de Happy Hour es el mismo trago.
  const sinHH = (n) => String(n || '').replace(/^\s*HH\s+/i, '');
  function recetas() {
    const T = window.BarStockToastRecipes;
    return ((T && T.recetas && T.recetas()) || []).filter(R => R.tipo === 'cocktail');
  }
  function contexto(o) {
    const provs = new Set();
    for (const x of pedidos()) provs.add(x.vendor);
    for (const r of master()) { const v = String((r && r.vendor) || '').toUpperCase(); if (v && v !== 'UNKNOWN') provs.add(v); }
    return { productos: [...new Set(master().filter(r => r && r.item).map(r => r.item))],
      tragos: [...new Set(recetas().map(R => sinHH(R.titulo || R.nombre)))],
      proveedores: [...provs], aqui: aqui(), fijo: o && o.fijo, bebida: o && o.bebida };
  }

  // Las órdenes de proveedor, de la más nueva a la más vieja.
  function pedidos() {
    const h = (window.state && Array.isArray(window.state.orderHistory)) ? window.state.orderHistory : [];
    return h.map(o => ({ o, id: String(o.id || ''), vendor: String(o.vendor || '').toUpperCase(),
      en: Date.parse(o.createdAt || o.date || ''), llega: o.arrivesAt ? Date.parse(o.arrivesAt) : NaN,
      po: o.poNumber || '', unidades: Number(o.totalUnits) || 0, items: o.items || [] }))
      .filter(x => x.vendor && x.vendor !== 'TRANSFER' && x.vendor !== 'UNKNOWN' && isFinite(x.en))
      .sort((a, b) => b.en - a.en);
  }
  const mismo = (a, b) => { const RC = window.BarStockOrderReceipts; return RC && RC.mismoNombre ? RC.mismoNombre(a, b) : a === b; };
  const deItem = (x, nombre) => x.items.reduce((s, i) => s + (mismo(i.item, nombre) ? Number(i.finalOrder) || 0 : 0), 0);
  const unidades = (x) => x.unidades || x.items.reduce((s, i) => s + (Number(i.finalOrder) || 0), 0);

  // Cómo llegó una orden: la regla de Sent (mobile-history.cargar), sobre
  // el mismo reparto. null si no se ha leído o la orden no está en él.
  function comoLlego(x) {
    const R = reparto();
    const f = R && (R.ordenes || []).find(o => String(o.app_order_id) === x.id);
    if (!f) return null;
    const items = R.repartido.get(String(f.id)) || [];
    if (!items.length) return null;
    const cortos = items.filter(i => i.recibido < i.pedido), sobras = items.filter(i => i.recibido > i.pedido);
    const conDato = items.some(i => i.recibido > 0);
    return { estado: !conDato ? 'waiting' : cortos.length ? 'short' : sobras.length ? 'over' : 'ok', items, cortos, sobras,
      pedido: items.reduce((s, i) => s + (Number(i.pedido) || 0), 0), recibido: items.reduce((s, i) => s + Math.min(Number(i.recibido) || 0, Number(i.pedido) || 0), 0) };
  }
  // ¿Este restaurante recibe facturas? Sin MarginEdge, "no invoice yet"
  // no significa nada.
  const hayFacturas = () => {
    const R = reparto();
    return !!(R && ((R.enlazadas && R.enlazadas.size) || [...R.repartido.values()].some(l => l.some(i => i.recibido > 0))));
  };
  const cuandoLlega = (ms) => {
    const t = VD() && VD().fecha ? VD().fecha(new Date(ms).toISOString()) : diaNY(ms);
    const d = dif(diaNY(ms), diaNY(Date.now()));
    return d === 0 ? t.replace(/^\w+ \w+ \d+/, 'Today') : d === 1 ? t.replace(/^\w+ \w+ \d+/, 'Tomorrow') : t;
  };

  // ── Las piezas de la tarjeta ─────────────────────────────────────────
  // Lo que se puede tocar se apunta aquí y se engancha tras pintar.
  let _acc = [];
  const toca = (f) => 'data-pq="' + (_acc.push(f) - 1) + '"';
  const tarjeta = (o) => `<div class="m-pq-c ${o.cl || ''}">
      <div class="m-pq-k"><span>${esc(o.k)}</span>${o.p ? `<i>${esc(o.p)}</i>` : ''}</div>
      ${o.n ? `<div class="m-pq-n">${esc(o.n)}</div>` : ''}
      ${o.g != null ? `<div class="m-pq-g ${o.tono || ''}"><b>${esc(o.g)}</b><span>${esc(o.u || '')}</span></div>` : ''}
      ${o.v ? `<div class="m-pq-v">${o.v}</div>` : ''}${o.x || ''}
      ${o.f ? `<div class="m-pq-f">${esc(o.f)}</div>` : ''}
      ${o.a && o.a.length ? `<div class="m-acts m-pq-a">${o.a.map(([t, f]) => `<button type="button" class="m-act" ${toca(f)}>${esc(t)}</button>`).join('')}</div>` : ''}
    </div>`;
  const tira = (xs) => xs.length ? '<div class="m-pq-t">' + xs.map(([t, f]) => `<button type="button" ${toca(f)}>${esc(t)}</button>`).join('') + '</div>' : '';
  // [{ n, s, v, c }]: nombre, debajo, a la derecha y su color.
  const filas = (xs) => xs.length ? '<div class="m-pq-l">' + xs.map(x =>
    `<div><span>${esc(x.n)}${x.s ? `<small>${esc(x.s)}</small>` : ''}</span><b class="${x.c || ''}">${esc(x.v || '')}</b></div>`).join('') + '</div>' : '';
  // [{ i, h, f }]: icono, texto ya escapado y qué hace.
  const renglones = (xs) => '<div class="m-pq-r">' + xs.map(x =>
    `<button type="button" ${toca(x.f)}><i class="ti ${x.i || 'ti-search'}" aria-hidden="true"></i><span>${x.h}</span><i class="ti ti-chevron-right" aria-hidden="true"></i></button>`).join('') + '</div>';
  const titulo = (t) => `<div class="m-pq-h">${esc(t)}</div>`;
  const nota = (t) => `<p class="m-pq-nota">${t}</p>`;
  const bloque = (...x) => '<div class="m-pq">' + x.join('') + '</div>';

  // "↗ 12% vs a usual Saturday (9.1 bottles)".
  function contra(a, b, que, uni) {
    if (!(b > 0)) return '';
    const p = Math.round((a - b) / b * 100);
    const fl = p === 0 ? '<b>Same</b> as ' : `<span class="${p > 0 ? 's' : 'b'}">${p > 0 ? '↗' : '↘'} ${Math.abs(p)}%</span> vs `;
    return fl + esc(que) + ' <b>(' + esc(uni(b)) + ')</b>';
  }

  // Las barras de los días, con las clases de la tarjeta de Toast.
  function barras(dias, valor, usual) {
    const vs = dias.map(d => d.falta ? null : valor(d.f)), us = dias.map(d => usual ? usual(d.f) : null);
    const tope = Math.max(1e-9, ...vs.map(x => x || 0), ...us.map(x => x || 0));
    const alto = (n) => Math.max(0, Math.min(100, n / tope * 100)).toFixed(1) + '%';
    return `<div class="m-ts-g m-pq-b">${dias.map((d, i) => `<div class="m-ts-b m-pq-bd${d.hoy ? ' on' : ''}${vs[i] === null ? ' m-pq-no' : ''}" role="img" aria-label="${D3[Q().semanaDia(d.f)]}: ${vs[i] === null ? 'no data' : b1(vs[i])}"><i style="height:${vs[i] === null ? '6%' : alto(vs[i])}"></i>${us[i] ? `<u style="bottom:${alto(us[i])}"></u>` : ''}</div>`).join('')}</div>
      <div class="m-ts-d">${dias.map(d => `<span class="${d.hoy ? 'on' : ''}">${D3[Q().semanaDia(d.f)]}</span>`).join('')}</div>`;
  }

  // ── Los días que se preguntan, contra lo que hay cargado ─────────────
  //
  // null si no hay Toast. { limite } si pide más atrás de lo que guarda el
  // teléfono: se dice hasta dónde llega en vez de sumar sólo una parte.
  function tramo(per) {
    const V = ventas(), h = hoy();
    const cargado = new Set((V.base.dias || []).filter(d => d && d.complete && d.closed).map(d => d.business_date));
    if (V.hoy) cargado.add(h);
    // Sin decir cuándo: esta semana, y el lunes por la mañana la pasada.
    let f = per ? Q().fechas(per, h) : null;
    if (!f) {
      f = Q().fechas({ k: 'semana', atras: 0 }, h);
      if (![...cargado].some(d => d >= f.de)) f = Q().fechas({ k: 'semana', atras: 1 }, h);
    }
    if (V.desde && f.de < V.desde) return { f, limite: V.desde };
    const dias = [];
    for (let d = f.de; d <= f.a && dias.length < 100; d = Q().mas(d, 1)) dias.push({ f: d, hoy: d === h, falta: !cargado.has(d) });
    const hay = dias.filter(d => !d.falta);
    return { f, dias, hay, cargado, faltan: dias.filter(d => d.falta && !d.hoy), sinHoy: dias.some(d => d.hoy && d.falta) };
  }
  function pieToast(T) {
    const V = ventas(), c = TS().ultimaCarga ? TS().ultimaCarga(V.base.dias) : null;
    const t = [c ? 'From Toast, synced ' + TS().textoCarga(c) : 'From Toast'];
    if (T.faltan && T.faltan.length) t.push(T.faltan.length === 1 ? Q().corta(T.faltan[0].f) + ' is not loaded' : T.faltan.length + ' days are not loaded');
    return t.join('. ');
  }
  // Contra qué se compara. Un día, contra uno normal de su día de la
  // semana (la raya de la ficha). Una semana, un fin o "last 7 days",
  // contra los mismos días de antes, y sólo con días cerrados: hoy a
  // medias contra un día entero mentiría.
  function comparacion(T, suma, usual, uni) {
    const cerr = T.hay.filter(d => !d.hoy).map(d => d.f);
    if (T.f.k === 'dia') {
      const d = T.f.de, w = DL[Q().semanaDia(d)], u = usual ? usual(d) : null;
      if (!T.hay.length) return '';
      if (T.hay[0].hoy) return u > 0 ? 'So far today. A usual ' + w + ' sells <b>' + esc(uni(u)) + '</b>.' : 'So far today.';
      if (usual) return u > 0 ? contra(suma([d]), u, 'a usual ' + w, uni) : '';
    }
    const paso = T.f.k === 'ultimos' ? T.dias.length : 7;
    if (!['dia', 'semana', 'finde', 'ultimos'].includes(T.f.k) || !cerr.length) return '';
    const antes = cerr.map(d => Q().mas(d, -paso));
    if (!antes.every(d => T.cargado.has(d))) return '';
    const a = suma(cerr), b = suma(antes);
    const enCurso = T.f.enCurso && cerr.length < T.dias.length || T.f.k === 'semana' && cerr.length < 7;
    const hasta = enCurso ? ' by ' + DL[Q().semanaDia(cerr[cerr.length - 1])] : '';
    const que = T.f.k === 'dia' ? 'the ' + DL[Q().semanaDia(T.f.de)] + ' before' : T.f.k === 'ultimos' ? 'the ' + paso + ' days before'
      : T.f.k === 'finde' ? 'the weekend before' : T.f.enCurso || enCurso ? 'last week' + hasta : 'the week before';
    // Con lo de hoy ya en el número grande, se dice de qué días es esto.
    if (T.hay.some(d => d.hoy)) return !(b > 0) ? '' : 'Without today, <b>' + esc(uni(a)) + '</b>: ' + contra(a, b, que, uni);
    return contra(a, b, que, uni);
  }
  // Un cero se explica: un lunes cerrado no es que ése no se vendiera.
  function cero(T, total) {
    if (Number(b1(total)) > 0) return '';
    const V = ventas(), todo = T.hay.reduce((s, d) => s + (Number(((d.hoy && V.hoy) || V.dia(d.f)).botellas) || 0), 0);
    return todo > 0 ? 'Toast has none sold ' + (T.dias.length === 1 ? 'that day' : 'in those days') + '.' : 'Toast has no liquor or wine sold at all ' + (T.dias.length === 1 ? 'that day' : 'in those days') + '. Were you closed?';
  }
  function limite(T, k, n, o) {
    return tarjeta(Object.assign({ k, p: T.f.txt, n,
      v: 'Day by day, this phone keeps the last <b>13 weeks</b> of Toast, since <b>' + esc(Q().corta(T.limite)) + '</b>. That is older, so I won’t guess a number.' }, o));
  }
  function sinCargar(T, k, n) {
    return tarjeta({ k, p: T.f.txt, n, v: T.sinHoy && T.dias.length === 1 ? 'Toast has not synced today yet.' : T.f.de > hoy() ? 'That day has not happened yet.' : 'Toast has nothing loaded for those days yet.' });
  }

  // ── Vendido ──────────────────────────────────────────────────────────
  const porDia = (nombre) => { const p = (ventas().base.productos || []).find(x => x.producto === nombre); return (p && p.porDia) || null; };
  function vendido(e, ctx) {
    if (!hayToast()) return porConteo(e, ctx);
    const nombres = e.productos && e.productos.length ? e.productos : [e.producto];
    // Lo que Toast no ha vendido nunca en 13 semanas no son "0 bottles":
    // casi siempre es que su botón no está enlazado.
    const con = nombres.filter(n => porDia(n));
    const T = tramo(e.per), uno = nombres.length === 1 && !e.etiqueta;
    // Más atrás de lo que guarda el teléfono: esos días se leen aparte.
    const v = T.limite && uno && MAS() ? MAS().vendidoViejo(nombres[0], T.f, ctx) : null;
    if (v) return v + tira(siguientes(nombres[0], ctx, 'esta'));
    if (!con.length) return e.etiqueta ? tarjeta({ k: 'Sold', n: e.etiqueta, v: 'Toast has not sold any of them in 13 weeks, or their buttons are not linked.' }) : porConteo(e, ctx, 'Toast has not sold it in 13 weeks, or its button is not linked.');
    const n = e.etiqueta || (uno ? nombres[0] : nombres.length + ' products together');
    const chips = () => tira(uno ? siguientes(nombres[0], ctx, T.f.k === 'semana' && !T.f.enCurso ? 'pasada' : 'esta') : []);
    if (T.limite) return limite(T, 'Sold', n, { a: uno ? [['See product', () => ctx.abrirItem(nombres[0])]] : [] }) + chips();
    if (!T.hay.length) return sinCargar(T, 'Sold', n) + chips();
    const val = (nom, d) => Number((porDia(nom) || {})[d]) || 0;
    // Una categoría entera son 50 botellas: las que más, y cuántas quedan.
    const lin = nombres.map(x => ({ x, b: r2(T.hay.reduce((s, d) => s + val(x, d.f), 0)) }));
    const vis = e.etiqueta ? lin.filter(l => l.b > 0).sort((a, b) => b.b - a.b) : lin, max = e.etiqueta ? 5 : 12;
    const suma = (ds) => r2(con.reduce((t, x) => t + r2(ds.reduce((s, d) => s + val(x, d), 0)), 0));
    const meds = con.map(x => LC() && LC().medianas ? LC().medianas(filaDe(x)) : null);
    const usual = meds.every(Boolean) ? (d) => meds.reduce((s, m) => s + (Number(m[Q().semanaDia(d)]) || 0), 0) : null;
    const total = suma(T.hay.map(d => d.f));
    const sem = T.f.k === 'semana' ? semanaEntera(T) : T.dias;
    return tarjeta({ k: 'Sold', p: T.f.txt, n, g: b1(total), u: Number(b1(total)) === 1 ? 'bottle' : 'bottles',
      v: cero(T, total) || comparacion(T, suma, usual, bot),
      x: (sem.length > 1 && sem.length <= 7 ? barras(sem, (d) => suma([d]), usual) : '') +
        (uno ? '' : filas(vis.slice(0, max).map(l => ({ n: l.x, v: bot(l.b) })))),
      f: (vis.length > max ? 'And ' + (vis.length - max) + ' more. ' : '') + (sem.length > 1 && sem.length <= 7 && usual ? 'Dashed line: a usual day. ' : '') + pieToast(T) }) + chips();
  }
  // La semana en curso enseña sus siete días, los que faltan apagados.
  function semanaEntera(T) {
    const out = T.dias.slice();
    for (let d = Q().mas(T.f.a, 1); out.length < 7; d = Q().mas(d, 1)) out.push({ f: d, falta: true });
    return out;
  }

  // Dos botellas, una contra otra.
  function dos(e, ctx) {
    if (!hayToast()) return tarjeta({ k: 'Sold', n: 'I need Toast to compare them', v: 'Without Toast sales I can only tell you what each one used between counts.' }) +
      tira(e.productos.map(x => [corto(x), () => ctx.preguntar('How much ' + corto(x) + ' did we use last week?', { fijo: [x] })]));
    // "¿Se vende más…?" sin decir cuándo no pregunta por esta semana.
    const T = tramo(e.per || { k: 'ultimos', n: 4, u: 'semanas' });
    if (T.limite) return limite(T, 'Sold', '');
    if (!T.hay.length) return sinCargar(T, 'Sold', '');
    const xs = e.productos.map(n => ({ n, ok: !!porDia(n), b: r2(T.hay.reduce((s, d) => s + (Number((porDia(n) || {})[d.f]) || 0), 0)) })).sort((a, b) => b.b - a.b);
    if (xs.some(x => !x.ok)) return porQueNoComparo(xs);
    const igual = b1(xs[0].b) === b1(xs[1].b);
    return tarjeta({ k: 'Sold', p: T.f.txt, n: igual ? 'Both sold the same' : corto(xs[0].n) + ' sold more',
      g: igual ? null : b1(xs[0].b - xs[1].b), u: (Number(b1(xs[0].b - xs[1].b)) === 1 ? 'bottle more' : 'bottles more'),
      x: filas(xs.map(x => ({ n: x.n, v: bot(x.b) }))), f: pieToast(T) }) +
      tira(!(T.f.k === 'semana' && !T.f.enCurso) ? [['Last week', () => ctx.preguntar(corto(xs[0].n) + ' vs ' + corto(xs[1].n) + ' sold last week', { par: xs.map(x => x.n) })]] : []);
  }
  const porQueNoComparo = (xs) => tarjeta({ k: 'Sold', n: 'I can’t compare those two', v: 'Toast has not sold <b>' + esc(xs.find(x => !x.ok).n) + '</b> in 13 weeks, or its button is not linked.' });

  // Un cóctel, en tragos, como lo cuenta Money en la pantalla de Toast:
  // lo que lleva precio, en licor o vino.
  function trago(e, ctx) {
    if (!hayToast()) return tarjeta({ k: 'Sold', n: e.bebida, v: 'Drinks sold come from Toast, and this restaurant is not connected to it.' });
    const T = tramo(e.per);
    if (T.limite) return limite(T, 'Sold', e.bebida);
    if (!T.hay.length) return sinCargar(T, 'Sold', e.bebida);
    const nm = Q().N(e.bebida);
    const nombres = new Set();
    for (const R of recetas()) if (Q().N(sinHH(R.titulo || R.nombre)) === nm) { for (const x of [R.nombre].concat(R.tambien || [])) nombres.add(Q().N(x)); }
    const cuenta = new Map();
    for (const v of ventas().base.ventas || []) {
      if (!nombres.has(Q().N(v.toast_item_name)) || v.net === null || v.net === undefined || !/liquor|wine/i.test(String(v.sales_category || ''))) continue;
      if (!cuenta.has(v.business_date)) cuenta.set(v.business_date, new Map());
      const m = cuenta.get(v.business_date);
      m.set(v.toast_item_name, (m.get(v.toast_item_name) || 0) + (Number(v.quantity) || 0));
    }
    const de = (ds, nom) => ds.reduce((s, d) => s + [...(cuenta.get(d) || new Map())].reduce((t, [k, q]) => t + (!nom || k === nom ? q : 0), 0), 0);
    const ds = T.hay.map(d => d.f), total = de(ds), uni = (n) => b1(n) + (Number(b1(n)) === 1 ? ' drink' : ' drinks');
    const vistos = new Set(ds.flatMap(d => [...(cuenta.get(d) || new Map()).keys()]));
    const partes = [...vistos].map(n => ({ n, q: de(ds, n) })).filter(x => x.q > 0).sort((a, b) => b.q - a.q);
    return tarjeta({ k: 'Sold', p: T.f.txt, n: e.bebida, g: b1(total), u: Number(b1(total)) === 1 ? 'drink' : 'drinks',
      v: cero(T, total) || comparacion(T, (x) => de(x), null, uni), x: partes.length > 1 ? filas(partes.map(x => ({ n: x.n, v: b1(x.q) }))) : '',
      f: 'As rung in Toast. ' + pieToast(T).replace('From Toast, synced', 'Synced') });
  }

  // Lo que vendió la casa. En dinero, sólo a quien lo ve.
  function casa(e, ctx) {
    if (!hayToast()) return tarjeta({ k: 'Sold', n: 'No Toast sales here', v: 'I answer this with Toast, and this restaurant has no Toast sales. I can tell you what a bottle used between counts.' });
    const din = veDinero(), T = tramo(e.per);
    const campo = e.clase === 'licor' ? (din ? 'licor' : 'botLicor') : e.clase === 'vino' ? (din ? 'vino' : 'botVino') : (din ? 'dinero' : 'botellas');
    const cb = e.clase === 'licor' ? 'botLicor' : e.clase === 'vino' ? 'botVino' : 'botellas';
    const k = e.clase === 'licor' ? 'Liquor' : e.clase === 'vino' ? 'Wine' : 'Liquor and wine';
    const abre = [['Open Toast sales', () => abrirToast(T)]];
    if (T.limite) return limite(T, k, '', { a: [['Open Toast sales', () => abrirToast(null)]] });
    if (!T.hay.length) return sinCargar(T, k, '');
    const V = ventas(), un = (d) => (d === hoy() && V.hoy) || V.dia(d);
    const de = (c) => (ds) => r2(ds.reduce((s, d) => s + (Number(un(d)[c]) || 0), 0));
    const suma = de(campo), ds = T.hay.map(d => d.f), uni = din ? dinero0 : bot;
    const NORM = { dinero: 'normalDinero', licor: 'normalLicor', vino: 'normalVino', botellas: 'normalBotellas', botLicor: 'normalBotLicor', botVino: 'normalBotVino' };
    const lin = [];
    if (!e.clase) lin.push({ n: 'Liquor', v: uni(de(din ? 'licor' : 'botLicor')(ds)) }, { n: 'Wine', v: uni(de(din ? 'vino' : 'botVino')(ds)) });
    if (din) lin.push({ n: 'Bottles', v: b1(de(cb)(ds)) });
    return tarjeta({ k, p: T.f.txt, g: din ? dinero0(suma(ds)) : b1(suma(ds)), u: din ? '' : 'bottles',
      v: cero(T, suma(ds)) || comparacion(T, suma, (d) => un(d)[NORM[campo]], uni), x: filas(lin), f: pieToast(T), a: abre });
  }
  function abrirToast(T) {
    const S = window.BarStockMobileSales;
    if (!S || !S.abrir) return;
    const l = Q().lunesDe(hoy()), o = { atras: 0, dia: 'sem', vista: veDinero() ? 'dinero' : 'botellas' };
    if (T && T.f) {
      o.atras = Math.max(0, Math.round(dif(l, Q().lunesDe(T.f.de)) / 7));
      if (T.f.k === 'dia') o.dia = (Q().semanaDia(T.f.de) + 6) % 7;
    }
    S.abrir(o);
  }

  // Sin Toast (o sin enlazar): lo usado entre los dos últimos conteos,
  // las mismas semanas que la ficha.
  function porConteo(e, ctx, porque) {
    const n = e.producto || (e.productos || [])[0], P = window.BarStockProductWeeks;
    const nada = tarjeta({ k: 'Used by count', n, v: (porque ? esc(porque) + ' ' : '') + 'There are not two weekly counts in a row to say how much it used.' });
    if (!P || !P.semanas) return nada;
    const kn = aqui() + '|' + n, x = _sem.get(kn);
    if (x === undefined) {
      P.semanas(n, 6).then(s => { _sem.set(kn, s || []); ctx.repintar(); }, () => { _sem.set(kn, []); ctx.repintar(); });
      return leyendo('Reading the counts…');
    }
    if (!x.length) return nada;
    const u = x[x.length - 1], a = x.length > 1 ? x[x.length - 2] : null;
    const pedia = e.per && !(e.per.k === 'semana');
    return tarjeta({ k: 'Used by count', p: 'Week of ' + Q().corta(String(u.semana).slice(0, 10)), n, g: b1(u.usado), u: Number(b1(u.usado)) === 1 ? 'bottle' : 'bottles',
      v: (a ? contra(u.usado, a.usado, 'the week before', bot) : ''),
      f: (porque ? porque + ' ' : '') + 'From your weekly counts' + (pedia ? ': I can only say whole weeks.' : '.') }) + tira(siguientes(n, ctx, ''));
  }
  // Por restaurante y producto; se tira cuando cambia el inventario.
  const _sem = new Map();
  const leyendo = (t) => tarjeta({ k: 'One moment', v: esc(t) });

  // ── Cuándo y por qué se acaba ────────────────────────────────────────
  const enCamino = (nombre) => pedidos().filter(x => x.llega > Date.now() && deItem(x, nombre) > 0).sort((a, b) => a.llega - b.llega);
  function acaba(e, ctx) {
    const r = filaDe(e.producto);
    if (!r) return '';
    if (LC() && LC().listo && !LC().listo()) { LC().cargar(); return leyendo('Reading live stock…'); }
    const queda = LC() ? LC().cuanto(r) : Number(r.onHand) || 0;
    const left = (LC() ? LC().texto(r, b1) : b1(queda)) + ' left';
    const viene = enCamino(r.item);
    const linV = viene.length ? [{ n: 'On the way', s: viene[0].vendor + ', ' + cuandoLlega(viene[0].llega), v: bot(deItem(viene[0], r.item)), c: 'v' }] : [];
    const ult = veOrdenes() ? pedidos().find(x => deItem(x, r.item) > 0) : null;
    const linU = ult ? [{ n: 'Last order', s: Q().larga(diaNY(ult.en)) + ', ' + ult.vendor, v: bot(deItem(ult, r.item)) }] : [];
    const ver = { a: [['See product', () => ctx.abrirItem(r.item)]] };
    const chips = tira(siguientes(r.item, ctx, 'acaba'));
    const pq = window.BarStockRunningOutReview && window.BarStockRunningOutReview.porQueHtml ? window.BarStockRunningOutReview.porQueHtml(r) : '';
    if (queda <= 0) {
      return tarjeta(Object.assign({ cl: 'mal', k: 'Running out', n: r.item, g: 'Out now', tono: 'r', v: viene.length ? '' : 'Nothing is on the way.', x: filas(linV.concat(linU)) }, ver)) + chips;
    }
    if (LC() && LC().toastLoVende(r)) {
      const a = LC().agota(r);
      // "¿Llego al martes?": el día que se pregunta contra el día en que
      // se acaba, los dos ya calculados.
      const f = e.per ? Q().fechas(e.per, diaNY(Date.now()), true) : null;
      const llegaA = f && f.k === 'dia' && dif(f.de, diaNY(Date.now())) <= 13
        ? (a && a.dia <= f.de ? '<span class="b">It does not make it</span> past ' + esc(Q().larga(f.de)) + '.' : '<span class="s">It makes it</span> past ' + esc(Q().larga(f.de)) + '.') : '';
      if (!a) return tarjeta(Object.assign({ k: 'Running out', n: r.item, g: '2+ weeks', u: left, v: llegaA || 'At its usual pace it does not run out in the next two weeks.', x: pq + filas(linV.concat(linU)) }, ver)) + chips;
      return tarjeta(Object.assign({ cl: a.tono === 'r' ? 'mal' : a.tono === 'a' ? 'ojo' : '', k: 'Running out', n: r.item, g: a.txt, tono: a.tono, u: left, v: llegaA, x: pq + filas(linV.concat(linU)) }, ver)) + chips;
    }
    // Lo que Toast no vende: Pour·IQ, como en la ficha.
    const p = parDe(r), avg = p ? Number(p.avgUsed) || 0 : 0, sem = p ? p.normalWeeks || 0 : 0;
    const min = RO() ? RO().SEMANAS_MIN : 4;
    if (!(avg > 0) || sem < min) {
      return tarjeta(Object.assign({ k: 'Running out', n: r.item, g: left.replace(' left', ''), u: 'left', v: 'I need <b>' + min + ' weeks</b> of counts to say how long it lasts. It has ' + sem + '.', x: filas(linV.concat(linU)) }, ver)) + chips;
    }
    const dias = Math.max(0, Math.round(queda / avg * 7));
    // En Running out sale con su día ("Out Mon"): se dice igual aquí.
    const enLista = RO() ? RO().lista().find(x => x.item === r.item) : null;
    return tarjeta(Object.assign({ cl: dias <= 2 ? 'mal' : dias < 7 ? 'ojo' : '', k: 'Running out', n: r.item, g: 'About ' + dias + (dias === 1 ? ' day' : ' days'), tono: dias <= 2 ? 'r' : dias < 7 ? 'a' : '',
      u: left, v: (enLista && enLista.out && enLista.out.txt ? '<b>' + esc(enLista.out.txt) + '.</b> ' : '') + 'It uses <b>' + esc(bot(avg)) + '</b> a week, from your counts.', x: filas(linV.concat(linU)) }, ver)) + chips;
  }

  // ── Qué se está acabando ─────────────────────────────────────────────
  function porAcabar(e, ctx) {
    if (LC() && LC().listo && !LC().listo()) { LC().cargar(); return leyendo('Reading live stock…'); }
    const abrir = () => { const R = window.BarStockRunningOutReview; if (R && R.abrir) R.abrir(); };
    const num = (r) => LC() ? LC().texto(r, b1) : b1(r.onHand);
    if (e.cero) {
      // Lo que se pide (tiene par) y está en cero, se venda o no.
      const de = MAS() && (e.vendor || e.cat || e.clase) ? MAS().deClase(e) : null;
      const xs = (de ? de.xs : master()).filter(r => r && r.item && Number(r.suggested) > 0 && (LC() ? LC().cuanto(r) : Number(r.onHand) || 0) <= 0);
      if (!xs.length) return tarjeta({ k: 'Out of stock', n: 'Nothing with a par is at zero', v: 'I can tell you what is about to run out.', a: [['What’s running out?', () => ctx.preguntar('What’s running out this week?')]] });
      return tarjeta({ cl: 'mal', k: 'Out of stock', g: String(xs.length), u: xs.length === 1 ? 'product with a par' : 'products with a par',
        x: filas(xs.slice(0, 8).map(r => ({ n: r.item, s: 'Par ' + b1(r.suggested) + (r.vendor ? ', ' + r.vendor : ''), v: 'Out', c: 'r' }))), f: xs.length > 8 ? 'And ' + (xs.length - 8) + ' more in Inventory.' : '' });
    }
    if (!RO()) return '';
    let xs = RO().lista(), p = '';
    // "What's running out from LOOP", "what tequila is running out".
    const de = MAS() && (e.vendor || e.cat || e.clase) ? MAS().deClase(e) : null;
    if (de) { const solo = new Set(de.xs.map(r => r.item)); xs = xs.filter(x => solo.has(x.item)); }
    const h = diaNY(Date.now());
    const f = e.per && ['hoy', 'manana', 'dia', 'fecha', 'fiesta', 'diames'].includes(e.per.k) ? Q().fechas(e.per, h, true) : null;
    const HO = window.BarStockHomeOrden, fin = HO && HO.finCicloAhora ? HO.finCicloAhora() : null;
    if (f && (!fin || f.de <= fin)) { xs = xs.filter(x => x.dias <= dif(f.de, h)); p = 'By ' + f.txt.replace('Today, ', '').replace('Tomorrow, ', ''); }
    else if (fin) p = 'Before the next count';
    if (!xs.length) return tarjeta({ k: 'Running out', p, n: (de ? 'No ' + de.t + ' runs' : 'Nothing runs') + ' out by then', v: 'Going by live stock and what each one usually sells.' });
    return tarjeta({ cl: 'mal', k: 'Running out', p, n: de ? de.t : '', g: String(xs.length), u: xs.length === 1 ? 'product' : 'products',
      x: filas(xs.slice(0, 5).map(x => ({ n: x.item, s: num(x.r) + ' of ' + b1(x.r.suggested) + ' par', v: x.out && x.out.txt || '', c: x.out && x.out.tono === 'r' ? 'r' : 'a' }))),
      a: [[xs.length > 5 ? 'See all ' + RO().lista().length : 'See them', abrir]] });
  }

  // ── La última orden ──────────────────────────────────────────────────
  const sinPermiso = () => tarjeta({ k: 'Orders', n: 'Your access does not include sent orders', v: 'A manager can turn on “Orders and invoices” for you in People.' });
  // Lo que pasó con ella, en una frase. `item`: sólo ese producto.
  function destino(x, item) {
    const c = comoLlego(x), ya = !(x.llega > Date.now());
    if (!ya) return 'Arrives <b>' + esc(cuandoLlega(x.llega)) + '</b>.';
    const cuando = isFinite(x.llega) ? cuandoLlega(x.llega) : '';
    if (!c || c.estado === 'waiting') return cuando ? 'It was due <b>' + esc(cuando) + '</b>' + (c && hayFacturas() ? ', no invoice yet.' : '.') : '';
    if (c.recibido < c.pedido / 2) return 'Its invoices bring only <b>' + esc(b1(c.recibido)) + ' of ' + esc(b1(c.pedido)) + '</b> so far.';
    const ls = item ? c.items.filter(i => mismo(i.item, item)) : c.items;
    const ped = ls.reduce((s, i) => s + i.pedido, 0), rec = ls.reduce((s, i) => s + i.recibido, 0);
    if (rec >= ped) return '<span class="s">All in</span>' + (cuando ? ', ' + esc(cuando) : '') + '.';
    return '<span class="a">' + esc(b1(rec)) + ' of ' + esc(b1(ped)) + '</span> on the invoice.';
  }
  function ultima(e, ctx) {
    if (!veOrdenes()) return sinPermiso();
    const it = e.producto, h = diaNY(Date.now());
    const cuanto = (x) => it ? bot(deItem(x, it)) : bot(unidades(x));
    let xs = pedidos().filter(x => (!it || deItem(x, it) > 0) && (!e.vendor || x.vendor === String(e.vendor).toUpperCase()));
    const n = it || (e.vendor ? e.vendor + ' order' : 'All vendors');
    const todas = pedidos();
    if (!xs.length) return tarjeta({ k: 'Last order', n, v: todas.length ? 'It is not in any order since <b>' + esc(Q().corta(diaNY(todas[todas.length - 1].en))) + '</b>, the first one in BarStock.' : 'There are no orders in BarStock yet.' });
    leerReparto(ctx);
    let aviso = '';
    if (e.per) {
      const f = Q().fechas(e.per, h), en = f ? xs.filter(x => diaNY(x.en) >= f.de && diaNY(x.en) <= f.a) : xs;
      if (f && !en.length) aviso = '<b>Not ordered</b> ' + esc(f.k === 'dia' ? 'on ' + Q().larga(f.de) : 'in ' + f.txt.replace(/^(\w)/, (c) => c.toLowerCase())) + '. This is the last one. ';
      else if (f) {
        const tot = en.reduce((s, x) => s + (it ? deItem(x, it) : unidades(x)), 0);
        if (en.length > 1) return tarjeta({ k: 'Ordered', p: f.txt, n, g: b1(tot), u: 'bottles in ' + en.length + ' orders',
          x: filas(en.slice(0, 6).map(x => ({ n: Q().larga(diaNY(x.en)), s: [x.vendor, x.po].filter(Boolean).join(', '), v: cuanto(x) }))), a: [['Open Sent', abrirSent]] });
        xs = en.concat(xs.filter(x => x.en < en[0].en));
      }
    }
    const u = xs[0], np = u.items.filter(i => Number(i.finalOrder) > 0).length;
    return tarjeta({ k: 'Last order', p: u.po, n, g: Q().larga(diaNY(u.en)),
      v: aviso + '<b>' + esc(cuanto(u)) + '</b>' + (it ? '' : ', ' + np + (np === 1 ? ' product' : ' products')) + (e.vendor ? '' : ' from ' + esc(u.vendor)) + '. ' + destino(u, it),
      x: xs.length > 1 ? filas(xs.slice(1, 3).map(x => ({ n: Q().larga(diaNY(x.en)), s: [x.vendor, x.po].filter(Boolean).join(', '), v: cuanto(x) }))) : '',
      a: [['Open Sent', abrirSent]].concat(it ? [['See product', () => ctx.abrirItem(it)]] : []) }) + (it ? tira(siguientes(it, ctx, 'orden')) : '');
  }
  const abrirSent = () => { const O = window.BarStockMobileOrders; if (O && O.abrirSeccion) O.abrirSeccion('sent'); };

  // ── Qué llega, y si llegó completo ───────────────────────────────────
  function llegada(e, ctx) {
    const it = e.producto, ahora = Date.now(), h = diaNY(ahora);
    const de = pedidos().filter(x => (!it || deItem(x, it) > 0) && (!e.vendor || x.vendor === String(e.vendor).toUpperCase()));
    const cuanto = (x) => it ? deItem(x, it) : unidades(x);
    const fut = de.filter(x => x.llega > ahora).sort((a, b) => a.llega - b.llega);
    const quien = it || (e.vendor ? e.vendor + ' order' : '');
    if (e.paso) {
      if (!veOrdenes()) return sinPermiso();
      const f = e.per ? Q().fechas(e.per, h) : null;
      let ya = de.filter(x => !(x.llega > ahora) && isFinite(x.llega)).sort((a, b) => b.llega - a.llega);
      if (f) ya = ya.filter(x => diaNY(x.llega) >= f.de && diaNY(x.llega) <= f.a);
      // La que se espera, si la anterior es de hace más de una semana.
      if (fut.length && !f && (!ya.length || ahora - ya[0].llega > 7 * 864e5)) return vienen(fut.slice(0, 1), 'Not yet', quien, cuanto, it);
      if (!ya.length) return tarjeta({ k: 'Arrived', p: f ? f.txt : '', n: quien || 'No deliveries', v: f ? 'No order was due ' + (f.k === 'dia' ? 'that day.' : 'in those days.') : 'No order of it has a delivery date yet.',
        x: fut.length ? filas([{ n: 'Next', s: fut[0].vendor + ', ' + cuandoLlega(fut[0].llega), v: bot(cuanto(fut[0])) }]) : '' });
      const listo = leerReparto(ctx);
      // Dos del mismo proveedor en tres días (la grande y lo que faltó): se
      // enseñan las dos, no la última como si fuera la única.
      if (!f) ya = ya.filter(x => ya[0].llega - x.llega < 3 * 864e5 && (quien || x === ya[0]));
      if (ya.length > 1) {
        return tarjeta({ k: 'Arrived', p: f ? f.txt : '', n: quien, g: String(ya.length), u: 'orders',
          x: filas(ya.slice(0, 6).map(x => { const c = comoLlego(x); return { n: x.vendor, s: [x.po, cuandoLlega(x.llega)].filter(Boolean).join(', '), v: palabra(c, x), c: c && c.estado === 'short' ? 'a' : c && c.estado === 'ok' ? 'v' : '' }; })), a: [['Open Sent', abrirSent]] });
      }
      return llegoUna(ya[0], it, listo) + (fut.length ? tira([['What’s on the way?', () => ctx.preguntar('What’s on the way?')]]) : '');
    }
    const f = e.per ? Q().fechas(e.per, h, true) : null;
    const xs = f ? fut.filter(x => diaNY(x.llega) >= f.de && diaNY(x.llega) <= f.a) : fut;
    if (xs.length) return vienen(xs, 'On the way', quien, cuanto, it, f);
    if (fut.length) return tarjeta({ k: 'On the way', p: f.txt, n: 'Nothing ' + (quien ? 'of ' + quien + ' ' : '') + 'is due then', x: filas([{ n: 'Next', s: fut[0].vendor + ', ' + cuandoLlega(fut[0].llega), v: bot(cuanto(fut[0])) }]) });
    const ant = veOrdenes() && quien ? de.filter(x => isFinite(x.llega)).sort((a, b) => b.llega - a.llega)[0] : null;
    if (ant) leerReparto(ctx);
    return tarjeta({ k: 'On the way', p: f ? f.txt : '', n: 'Nothing ' + (quien ? 'of ' + quien + ' ' : '') + 'is on the way', v: quien ? '' : 'Every order sent has reached its delivery time.',
      x: ant ? filas([{ n: 'Last one', s: ant.vendor + ', ' + cuandoLlega(ant.llega), v: bot(cuanto(ant)) }]) : '' });
  }
  const palabra = (c) => !c ? '' : c.estado === 'ok' ? 'All in' : c.estado === 'short' ? c.cortos.length + ' short' : c.estado === 'over' ? c.sobras.length + ' over' : 'No invoice';
  function vienen(xs, k, quien, cuanto, it, f) {
    if (xs.length === 1) {
      const x = xs[0], np = x.items.filter(i => Number(i.finalOrder) > 0).length;
      const [d, h] = cuandoLlega(x.llega).split(' · ');
      return tarjeta({ k, p: x.po, n: quien || x.vendor + ' order', g: d, u: h || '', v: '<b>' + esc(bot(cuanto(x))) + '</b>' + (it ? ' from ' + esc(x.vendor) : ', ' + np + (np === 1 ? ' product' : ' products')) + '.' });
    }
    const t = xs.reduce((s, x) => s + cuanto(x), 0);
    return tarjeta({ k, p: f ? f.txt : '', n: quien, g: b1(t), u: 'bottles in ' + xs.length + ' orders',
      x: filas(xs.slice(0, 6).map(x => ({ n: x.vendor, s: cuandoLlega(x.llega), v: bot(cuanto(x)) }))) });
  }
  function llegoUna(x, it, listo) {
    const c = comoLlego(x), a = [['Open Sent', abrirSent]], p = Q().larga(diaNY(x.llega));
    const n = it || x.vendor + ' order', de = [it ? x.vendor : '', x.po].filter(Boolean).join(', ');
    if (!c && !listo) return leyendo('Reading the invoices…');
    if (!c || c.estado === 'waiting') {
      return tarjeta({ k: 'Arrived', p, n, v: (de ? esc(de) + '. ' : '') + (hayFacturas() ? 'It was due ' + esc(cuandoLlega(x.llega)) + ' and <b>there is no invoice yet</b>, so I can’t say if it came complete.'
        : 'It was due ' + esc(cuandoLlega(x.llega)) + '. Without its invoice I can’t say if it came complete.'), a });
    }
    // Con menos de la mitad de la orden en sus facturas, lo normal es que
    // falte una factura, no 24 productos: se dice eso.
    if (c.recibido < c.pedido / 2) {
      return tarjeta({ cl: 'ojo', k: 'Arrived', p, n, v: (de ? esc(de) + '. ' : '') + 'The invoices linked to it bring only <b>' + esc(b1(c.recibido)) + ' of ' + esc(bot(c.pedido)) + '</b>. One is probably missing or not linked, so I can’t say if it came complete.', a });
    }
    const ls = it ? c.items.filter(i => mismo(i.item, it)) : c.items;
    const ped = ls.reduce((s, i) => s + i.pedido, 0), rec = ls.reduce((s, i) => s + Math.min(i.recibido, i.pedido), 0);
    const cor = ls.filter(i => i.recibido < i.pedido), sob = ls.filter(i => i.recibido > i.pedido);
    const lin = cor.map(i => ({ n: i.item, s: 'Ordered ' + b1(i.pedido) + ', the invoice has ' + b1(i.recibido), v: b1(i.pedido - i.recibido) + ' short', c: 'a' }))
      .concat(sob.map(i => ({ n: i.item, s: 'Ordered ' + b1(i.pedido) + ', the invoice has ' + b1(i.recibido), v: b1(i.recibido - i.pedido) + ' over' })));
    return tarjeta({ cl: cor.length ? 'ojo' : '', k: 'Arrived', p, n, g: b1(rec) + ' of ' + b1(ped), u: 'bottles',
      v: (de ? esc(de) + '. ' : '') + (cor.length ? '<span class="a">' + cor.length + (cor.length === 1 ? ' product came short.' : ' products came short.') + '</span>' : '<span class="s">It came complete.</span>'),
      x: filas(lin.slice(0, 6)), f: (lin.length > 6 ? 'And ' + (lin.length - 6) + ' more in Sent. ' : '') + 'From the invoice linked to this order', a });
  }
  // Las facturas, si nadie las ha leído: contesta y vuelve a pintar.
  // Devuelve si ya están (o si no se pudieron leer).
  let _leyendoR = false, _falloR = '';
  function leerReparto(ctx) {
    const L = window.BarStockLive;
    if (reparto() || !L || !L.leerReparto || _falloR === aqui()) return true;
    if (_leyendoR) return false;
    _leyendoR = true;
    const loc = aqui();
    L.leerReparto().then(R => { _R = R; _Rloc = loc; }, (err) => { console.warn('[preguntas] sin facturas', err); _falloR = loc; })
      .then(() => { _leyendoR = false; ctx.repintar(); });
    return false;
  }

  // ── Cuando no contesta ───────────────────────────────────────────────
  const LUEGO = { clase: ['A whole kind of bottle', 'I got the question, but I only know it bottle by bottle. These I can answer:'], comparar: ['Those dates together', 'I can do one date, or one against another. These I can answer:'] };
  function luego(e, ctx) {
    const de = e.tipo === 'luego' ? e.de : e.tipo;
    const p = e.producto;
    return tarjeta({ k: 'Not yet', n: (LUEGO[de] ? LUEGO[de][0] : 'That one') + ': I can’t answer that yet', v: LUEGO[de] ? LUEGO[de][1] : 'These I can answer:',
      a: p ? [['See product', () => ctx.abrirItem(p)]] : [] }) + ideas(ctx, p, 3);
  }
  function imposible(e, ctx) {
    return tarjeta({ k: 'I can’t answer that', n: 'BarStock does not keep that', v: 'It knows stock, sales, orders, invoices, counts and recipes. Not who sold it, what is to come, or the kitchen.' }) + ideas(ctx, e.productos && e.productos[0], 3);
  }
  function noSe(e, ctx) {
    const una = e.raras[0];
    return tarjeta({ k: 'Not sure I got that', n: una ? 'I don’t know “' + una + '”' : 'I don’t know what that asks', v: (una ? 'If I skipped it, the number could be wrong. ' : '') + 'I can answer these:' }) + ideas(ctx, e.productos && e.productos.length === 1 ? e.productos[0] : null, 3);
  }
  // Varias, o mal escrito: se toca una y contesta la misma pregunta.
  function escoger(e, ctx, q) {
    const ops = e.opciones.slice(0, 12);
    const xs = ops.map(n => ({ i: e.bebidas ? 'ti-glass-cocktail' : 'ti-bottle', h: esc(n), f: () => ctx.preguntar(q, e.bebidas ? { bebida: n } : { fijo: [n] }) }));
    if (e.tipo === 'cual' && e.de === 'vendido' && !e.dos && !e.bebidas && e.opciones.length <= 6 && hayToast()) {
      xs.push({ i: 'ti-sum', h: '<u>All ' + e.opciones.length + ' together</u>', f: () => ctx.preguntar(q, { fijo: e.opciones.slice() }) });
    }
    return bloque(titulo(e.tipo === 'cual' ? (e.dos ? 'Too many match. Which one?' : 'Which one?') : 'Did you mean'), renglones(xs),
      e.tipo === 'cual' ? '' : nota('It is not spelled like any of your bottles, so I’m checking before I give you a number.'));
  }

  // ── Las preguntas listas para tocar ──────────────────────────────────
  //
  // {p} es una botella y {v} un proveedor. `al`: palabras en español (y
  // otras en inglés) con las que también aparece mientras se escribe.
  const PLANT = [
    { t: 'How much {p} did we sell this week?', i: 'ti-chart-bar', al: 'cuanto cuanta cuantas vendi vendimos vendio se de esta semana sold', si: () => hayToast() },
    { t: 'When does {p} run out?', i: 'ti-alert-triangle', al: 'cuando se me nos acaba acabar termina va a el la dura para will long last', si: () => true },
    { t: 'When did we last order {p}?', i: 'ti-receipt', al: 'cuando pedi pedimos la ultima vez orden ultimo pedido was the ordered', si: () => veOrdenes() && pedidos().length > 0 },
    { t: 'How much {p} did we sell yesterday?', i: 'ti-chart-bar', al: 'cuanto cuanta cuantas vendi vendimos vendio se de ayer sold', si: () => hayToast() },
    { t: 'How much {p} did we sell last week?', i: 'ti-chart-bar', al: 'cuanto cuanta cuantas vendi vendimos vendio se de la semana pasada sold', si: () => hayToast() },
    { t: 'Is any {p} on the way?', i: 'ti-truck-delivery', al: 'cuando llega viene when does arrive coming', si: () => pedidos().length > 0 },
    { t: 'What’s running out this week?', i: 'ti-alert-triangle', al: 'que se me nos va a acabar acaba acabando esta semana is about to run low', si: () => !!RO() },
    { t: 'How much did we sell yesterday?', i: 'ti-chart-bar', al: 'cuanto vendi vendimos se vendio ayer', si: () => hayToast() },
    { t: 'What’s on the way?', i: 'ti-truck-delivery', al: 'que llega viene en camino is arriving arrives coming today tomorrow manana when', si: () => pedidos().some(x => x.llega > Date.now()) },
    { t: 'Did the {v} order come complete?', i: 'ti-package', al: 'llego la orden de completa arrive', si: () => veOrdenes() && !!ultimoLlegado() },
    { t: 'What was our last order?', i: 'ti-receipt', al: 'cual fue la ultima orden pedido when did we', si: () => veOrdenes() && pedidos().length > 0 }
  ];
  const plantillas = () => PLANT.concat(MAS() ? MAS().PLANT : []);
  // El último proveedor que ya llegó y tiene factura: se puede contestar.
  function ultimoLlegado() {
    if (!hayFacturas()) return null;
    const x = pedidos().filter(p => p.llega <= Date.now() && Date.now() - p.llega < 14 * 864e5).sort((a, b) => b.llega - a.llega)
      .find(p => { const c = comoLlego(p); return c && c.estado !== 'waiting'; });
    return x ? x.vendor : null;
  }
  // Lo que más se mueve, para que el ejemplo sea una botella suya.
  function masMovido() {
    if (!hayToast() || !TS().masVendido) return [];
    const l = Q().lunesDe(hoy()), ds = [];
    for (let k = 1; k <= 7; k++) ds.push(Q().mas(l, -k));
    return TS().masVendido(ventas().base, ds, 'botellas').map(x => x.nombre).filter(filaDe);
  }
  // "Tito's Vodka" → "Tito's": como se diría.
  function corto(n) {
    const t = String(n).replace(/\s+/g, ' ').trim().replace(/(\s+(vodka|gin|rum|tequila|bourbon|whiske?y|scotch|liqueur|irish|canadian))+$/i, '');
    if (t.length < 3) return String(n);
    // Un nombre de vino entero no cabe en una pregunta: hasta la palabra
    // que entra. La botella va fija aparte (`fijo`), no por el nombre.
    if (t.length <= 24) return t;
    const i = t.lastIndexOf(' ', 24);
    return i > 8 ? t.slice(0, i).replace(/[\s,&\-–]+$/, '') : t;
  }
  const poner = (P, p, v) => P.t.replace('{p}', p ? corto(p) : '').replace('{v}', v || '');
  const conU = (P, p, v) => esc(P.t).replace('{p}', '<u>' + esc(p ? corto(p) : '') + '</u>').replace('{v}', '<u>' + esc(v || '') + '</u>');
  const renglonDe = (P, ctx, p, v) => ({ i: P.i, h: conU(P, p, v), f: () => ctx.preguntar(poner(P, p, v), P.t.includes('{p}') ? { fijo: [p] } : null) });

  // `p`: sobre esa botella; sin ella, las generales.
  function ideas(ctx, p, n) {
    const xs = p ? plantillas().filter(P => P.t.includes('{p}') && P.si() && (!P.solo || P.solo(p))).map(P => renglonDe(P, ctx, p)) : generales(ctx);
    return xs.length ? renglones(xs.slice(0, n)) : '';
  }
  function generales(ctx) {
    const xs = [], v = ultimoLlegado(), mov = masMovido()[0];
    const lista = RO() && (!LC() || !LC().listo || LC().listo()) ? RO().lista() : [];
    const de = (i) => PLANT[i];
    if (lista.length) xs.push(renglonDe(de(6), ctx));
    if (mov && de(0).si()) xs.push(renglonDe(de(0), ctx, mov));
    if (de(8).si()) xs.push(renglonDe(de(8), ctx));
    if (de(7).si()) xs.push(renglonDe(de(7), ctx));
    if (v && de(9).si()) xs.push(renglonDe(de(9), ctx, null, v));
    const o = lista[0] && lista[0].item;
    if (o) xs.push(renglonDe(de(1), ctx, o));
    const pe = (lista[1] && lista[1].item) || mov;
    if (pe && de(2).si()) xs.push(renglonDe(de(2), ctx, pe));
    return xs;
  }

  // Mientras se escribe: las preguntas cuyas palabras empiezan por lo
  // escrito. Lo que no es de la pregunta tiene que ser de una botella (o
  // del proveedor), así que nunca propone algo que luego no contesta.
  function alEscribir(q, ctx) {
    const ws = Q().N(q).split(' ').filter(Boolean);
    if (!ws.length) return [];
    const mov = masMovido(), orden = new Map(mov.map((n, i) => [n, i]));
    const nombres = contexto().productos.slice().sort((a, b) => (orden.has(a) ? orden.get(a) : 1e6) - (orden.has(b) ? orden.get(b) : 1e6));
    const out = [];
    for (const P of plantillas()) {
      if (!P.si()) continue;
      const pal = Q().N(P.t.replace(/\{.\}/, '')).split(' ').concat(P.al.split(' '));
      if (!pal.some(y => y.startsWith(ws[0]))) continue;
      const resto = ws.filter(x => !pal.some(y => y.startsWith(x)));
      if (P.t.includes('{v}')) {
        const v = ultimoLlegado();
        if (resto.every(x => Q().N(v).split(' ').some(y => y.startsWith(x)))) out.push({ P, v });
      } else if (P.t.includes('{p}')) {
        const c = resto.length ? nombres.filter(n => { const t = Q().N(n).split(' '); return resto.every(x => t.some(y => y.startsWith(x))); }) : mov.length ? mov : nombres.slice(0, 2);
        (P.solo ? c.filter(P.solo) : c).slice(0, 2).forEach((p, k) => out.push({ P, p, k }));
      } else if (!resto.length) out.push({ P });
    }
    // Primero la mejor botella de cada pregunta; después, la segunda.
    out.sort((a, b) => (a.k || 0) - (b.k || 0));
    return out.slice(0, 6).map(x => renglonDe(x.P, ctx, x.p, x.v));
  }

  // Los chips de debajo de una respuesta: lo siguiente que se pregunta.
  function siguientes(item, ctx, de) {
    const p = corto(item), va = (t) => () => ctx.preguntar(t, { fijo: [item] });
    const xs = [];
    if (hayToast() && porDia(item)) {
      if (de !== 'pasada' && de !== 'acaba' && de !== 'orden') xs.push(['Last week', va('How much ' + p + ' did we sell last week?')]);
      if (de !== 'esta') xs.push([de === 'pasada' ? 'This week' : 'Sold this week', va('How much ' + p + ' did we sell this week?')]);
    }
    if (de !== 'acaba') xs.push(['When does it run out?', va('When does ' + p + ' run out?')]);
    if (de !== 'orden' && veOrdenes() && pedidos().some(x => deItem(x, item) > 0)) xs.push(['Last order', va('When did we last order ' + p + '?')]);
    if (MAS() && de === 'acaba' && MAS().PLANT[0].si()) xs.push(['How much to order', va('How much ' + p + ' should I order?')]);
    return xs;
  }

  // ── Lo que llama Buscar ──────────────────────────────────────────────
  //
  // ctx = { preguntar(texto, { fijo, bebida, par }), abrirItem(nombre),
  //         repintar() }
  // Una pregunta de muestra para la barra del Home (buscador-vivo.js), con
  // una botella que Toast vende o que se está acabando. No lee nada: usa
  // lo que el Home ya cargó. Corta, que quepa en la barra.
  let _ej = 0;
  function ejemplo() {
    if (!LC() || (LC().listo && !LC().listo())) return null;
    const cabe = (n) => corto(n).length <= 15;
    if (++_ej % 2) {
      const xs = master().filter(r => r && r.item && cabe(r.item) && LC().toastLoVende(r));
      if (xs.length) return { pre: 'How much', resto: corto(xs[Math.floor(Math.random() * xs.length)].item) + ' did we sell?' };
    }
    const ys = (RO() ? RO().lista() : []).filter(x => cabe(x.item));
    return ys.length ? { pre: 'When does', resto: corto(ys[Math.floor(Math.random() * ys.length)].item) + ' run out?' } : null;
  }

  const enganchar = (caja) => {
    const acc = _acc;
    caja.querySelectorAll('[data-pq]').forEach(b => { b.onclick = (ev) => { ev.preventDefault(); ev.stopPropagation(); const f = acc[Number(b.dataset.pq)]; if (f) f(); }; });
  };

  // Con el campo vacío: las preguntas listas. '' si no hay ninguna que se
  // pueda contestar: Buscar dice lo de siempre.
  function vacio(ctx) {
    if (!Q() || !master().length) return '';
    pedirVentas(ctx);
    _acc = [];
    const xs = generales(ctx);
    // Las de siempre arriba, y debajo unas de las otras, que cambian con el
    // día: son la única forma de saber que también se pueden preguntar.
    const mas = (MAS() ? MAS().PLANT : []).filter(P => !P.t.includes('{p}') && P.si()), d = Number(hoy().slice(8));
    const otras = mas.map((P, i) => mas[(i + d) % mas.length]).slice(0, 4);
    return xs.length || otras.length ? bloque(titulo('Type a bottle, or ask'), renglones(xs.slice(0, 5).concat(otras.map(P => renglonDe(P, ctx))))) : '';
  }
  // Debajo de una botella sola.
  function chips(r, ctx) {
    if (!Q() || !r) return '';
    pedirVentas(ctx);
    _acc = [];
    const xs = siguientes(r.item, ctx, '').filter(x => x[0] !== 'Last week');
    return xs.length ? bloque(titulo('Ask about ' + corto(r.item)), tira(xs)) : '';
  }

  // toast-sales guarda 30 minutos: pedirlo cada vez no lee de más, y si
  // cambió se vuelve a pintar.
  function pedirVentas(ctx) {
    if (!TS() || !TS().ahora) return;
    const loc = aqui();
    let p;
    try { p = TS().ahora(); } catch (err) { return; }
    if (!p || !p.then) return;
    p.then(V => {
      if (loc !== aqui() || (V === _V && _Vloc === loc)) return;
      _V = V || { cargados: 0 }; _Vloc = loc;
      ctx.repintar();
    }, (err) => {
      console.warn('[preguntas] sin ventas de Toast', err);
      if (_Vloc !== loc) { _V = { cargados: 0, fallo: true }; _Vloc = loc; ctx.repintar(); }
    });
  }
  const listasVentas = () => _Vloc === aqui() || !TS() || !TS().ahora;

  // null: no es una pregunta (Buscar dice "Nothing called…").
  // { tarjetas: [filas] }: son botellas; las pinta Buscar, como siempre.
  // { html, espera }: la respuesta. `espera`: no se entendió, y quizá es
  //   que aún se está escribiendo; Buscar la enseña tras una pausa.
  function responder(q, o, ctx) {
    if (!Q() || !master().length) return null;
    pedirVentas(ctx);
    _acc = [];
    const e = o && o.par ? { tipo: 'dos', productos: o.par, per: Q().entender(q, contexto({ fijo: o.par })).per } : Q().entender(q, contexto(o));
    if (e.tipo === 'vacio') return null;
    if (e.tipo === 'hay' || (e.tipo === 'cual' && e.de === 'hay')) {
      const ns = e.tipo === 'hay' ? [e.producto] : e.opciones;
      return { tarjetas: ns.map(filaDe).filter(Boolean).slice(0, 40) };
    }
    if (e.tipo === 'no') {
      const xs = alEscribir(q, ctx);
      if (xs.length) return { html: bloque(titulo('Ask'), renglones(xs)) };
      return e.pregunta ? { html: bloque(noSe(e, ctx)), espera: true } : null;
    }
    if (e.tipo === 'quisiste' && e.de === 'hay') return { html: escoger(e, ctx, q), espera: true, nada: !!e.solo };
    if (e.tipo === 'cual' || e.tipo === 'quisiste') return { html: escoger(e, ctx, q) };
    const F = { vendido, comparar: e.producto ? vendido : casa, dos, trago, casa, acaba, porque: acaba, porAcabar, ultima, llegada, imposible };
    if (['vendido', 'comparar', 'dos', 'trago', 'casa'].includes(e.tipo) && !listasVentas()) return { html: bloque(leyendo('Reading Toast sales…')) };
    if (ventas() && ventas().fallo && ['vendido', 'comparar', 'dos', 'trago', 'casa'].includes(e.tipo)) {
      return { html: bloque(tarjeta({ k: 'Sold', n: 'I could not read Toast sales', v: 'Check the connection and ask again.' })) };
    }
    const G = MAS() ? MAS().F : {};
    if (['suma', 'tragos', 'top', 'topDia', 'periodos', 'ano', 'hora'].includes(e.tipo) || (e.tipo === 'quieto' && e.per)) {
      if (!listasVentas()) return { html: bloque(leyendo('Reading Toast sales…')) };
      if (ventas() && ventas().fallo) return { html: bloque(tarjeta({ k: 'Sold', n: 'I could not read Toast sales', v: 'Check the connection and ask again.' })) };
    }
    // Lee de medio programa: si algo falla, se dice aquí y Buscar sigue.
    let html;
    try { html = (F[e.tipo] || G[e.tipo] || luego)(e, ctx); }
    catch (err) { console.warn('[preguntas] ' + e.tipo, err); _acc = []; html = tarjeta({ k: 'Sorry', n: 'I could not work that one out', v: 'Something is missing to answer it. The bottles still search as always.' }); }
    return html ? { html: bloque(html) } : null;
  }

  if (window.BarStockEvents && window.BarStockEvents.on) {
    // Una factura, un enlace, un renombre o un conteo: lo leído ya no vale.
    // (Las ventas las renueva toast-sales, que ya escucha lo suyo.)
    for (const ev of ['invoicesUpdated', 'ordersUpdated']) window.BarStockEvents.on(ev, () => { _R = null; _falloR = ''; });
    window.BarStockEvents.on('inventoryUpdated', () => _sem.clear());
  }

  window.BarStockMobilePreguntas = { responder, vacio, chips, enganchar, ejemplo, corto,
    // Las piezas, para mobile-preguntas-mas.js.
    _p: { esc, b1, r2, bot, dinero0, aqui, hoy, ventas, hayToast, hayFacturas, filaDe, recetas, sinHH, pedidos, deItem, enCamino, cuandoLlega, porDia,
      tarjeta, filas, tira, renglones, titulo, contra, tramo, comparacion, cero, limite, sinCargar, pieToast, vendido, leyendo, sinPermiso, noSe, corto } };
})();
