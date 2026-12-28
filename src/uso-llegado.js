(() => {
  if (window.BarStockUsoLlegado) return;

  // ── Lo que nunca llegó no se usó ─────────────────────────────────────
  //
  // Lo usado de una semana es inicio + pedido − final. Con una orden que no
  // vino entera, lo que faltó salía como usado: Crown pidió 24 Phillips
  // Triple Sec, no llegaron, y salían 28.9 usadas (con 24 pedidas y ninguna
  // recibida). Pour·IQ subía su meta de 22 a 39 y la orden siguiente
  // sugería 42 en vez de 21. Axel, 2026-12-28: "la aplicación no debería
  // contarlo como uso porque nunca llegaron".
  //
  // Una función para todos los que aprenden de lo usado: Pour·IQ y los
  // pares (par-intelligence), y con ellos las sugerencias, Running out, el
  // correo y los avisos; las semanas de la ficha (product-weeks, item-info),
  // el conteo (count-insight) y la tarjeta de Orders (semana-orden). Se
  // corrige al LEER; lo guardado en inventory_snapshots no se toca.
  //
  // ── Sin prueba no se quita nada ──────────────────────────────────────
  //
  // Hace falta una factura ENLAZADA a la orden (a mano o por la app) que
  // traiga al menos la mitad de sus productos. Sin factura, o con recibos
  // sueltos que cuadraron por nombre, la orden cuenta entera, como siempre:
  // en Crown dos órdenes de LOOP de 22 y 35 productos sólo tenían 3 casados
  // y habría borrado el uso de una semana entera. Tampoco se quita si:
  //   · la factura trae las mismas botellas, a un precio parecido, con un
  //     nombre que la app no conoce (4 Chablis de $19.99 vinieron como 4
  //     "Salvestrin" de $19.99);
  //   · sin ellas la cuenta da menos de cero: llegaron, y se usaron;
  //   · Toast cuadra mejor con ellas (un Browne con 7.4 vendidas: 7.3 con
  //     las 4 de la orden, 3.3 sin ellas). Sin Toast, esta no se mira.
  //
  // ── Lo que llega después del cierre ──────────────────────────────────
  //
  // Si la factura es de la semana siguiente, al contar no estaban: tampoco
  // son uso de la semana en que se pidieron, y sí entrada de aquélla en que
  // llegaron. Se nota en que ésa sale negativa (subió sin pedir nada), o en
  // que alguien ya las apuntó en ella: contestó "Yes" a "Did some arrive
  // without an order?" (conteo-sube.js) o usó Received without an order, y
  // su `ordered` trae más de lo que piden sus órdenes; ahí no se suman otra
  // vez. Si no, no se mueve. Con esa semana aún abierta vale la fecha.
  //
  // Sin MarginEdge no hay facturas: no cambia nada.

  const num = (x) => Number(x) || 0;
  const W = () => window.BarStockWeek;
  const mayus = (v) => String(v || '').trim().toUpperCase();
  const OJO = 0.15;            // lo que se va al ojo de un conteo a otro
  const PARECIDO = 0.3;        // el precio de lo que vino con otro nombre
  const MITAD = 0.5;           // lo mínimo que trae la factura de la orden
  const DIAS_TOAST = 91;       // la misma lectura que run-out

  // Lo usado de una fila. usado_llegado (lo que pone corregirCon) gana;
  // luego el cierre corregido a mano; luego la columna.
  function usadoDe(x) {
    if (x.usado_llegado != null) return num(x.usado_llegado);
    const adj = x.on_hand_end_adjusted;
    return adj !== null && adj !== undefined && x.on_hand_start !== null && x.on_hand_start !== undefined
      ? num(x.on_hand_start) + num(x.ordered) - num(adj) : num(x.used);
  }
  const dia = (ms) => new Date(ms).toISOString().slice(0, 10);
  const semanaDe = (d) => W().cycleWeekKey(new Date(d));

  // Por semana y producto: lo pedido que no estaba al contar (falta), y lo
  // que entró en otra semana (tarde: [{ ws, n }]). R: lo de live-stock
  // (ordenes, repartido, sinNombre, enlazadas) y norm.
  function faltas(R) {
    const m = new Map();
    if (!R || !R.repartido || !R.enlazadas || !W()) return m;
    const de = (ws, k) => { const c = ws + '|' + k; if (!m.has(c)) m.set(c, { falta: 0, tarde: [] }); return m.get(c); };
    for (const o of R.ordenes || []) {
      if (!o || mayus(o.vendor) === 'TRANSFER' || !R.enlazadas.has(String(o.id))) continue;
      const items = R.repartido.get(String(o.id)) || [];
      if (!items.length || items.filter(i => num(i.recibido) > 0).length < items.length * MITAD) continue;
      const ws = semanaDe(o.created_at), sueltas = (R.sinNombre && R.sinNombre.get(String(o.id))) || [];
      for (const i of items) {
        const f = num(i.pedido) - num(i.recibido), p = num(i.precio), k = R.norm(i.item);
        const otro = p > 0 && sueltas.some(l => l.n === f && Math.abs(l.precio - p) <= p * PARECIDO);
        if (f > 0 && !otro) de(ws, k).falta += f;
        const w2 = num(i.recibido) > 0 && i.ultimaFactura ? semanaDe(dia(i.ultimaFactura) + 'T12:00:00') : ws;
        if (w2 > ws) de(ws, k).tarde.push({ ws: w2, n: num(i.recibido) });
      }
    }
    return m;
  }

  // Lo que piden las órdenes, por semana y producto (con los traspasos).
  function pedidoDe(R) {
    const m = new Map();
    for (const o of R.ordenes || []) {
      if (!o) continue;
      const ws = semanaDe(o.created_at);
      for (const i of R.repartido.get(String(o.id)) || []) { const c = ws + '|' + R.norm(i.item); m.set(c, (m.get(c) || 0) + num(i.pedido)); }
    }
    return m;
  }

  // Las filas con usado_llegado donde cambia; las demás, las mismas.
  // vendido: (item, ws) → lo de Toast esa semana, 0 si no lo vende o no hay.
  function corregirCon(filas, R, vendido) {
    const m = R && R.norm ? faltas(R) : null;
    if (!m || !m.size) return filas || [];
    const sem = (x) => String(x.week_start).slice(0, 10), clave = (ws, x) => ws + '|' + R.norm(x.item_name || '');
    const cerradas = new Map(), entra = new Map(), pedido = pedidoDe(R);
    for (const x of filas || []) if (x && x.used != null) cerradas.set(clave(sem(x), x), { u: usadoDe(x), o: num(x.ordered) });
    // Lo que llegó tarde, si la semana en que llegó lo confirma.
    for (const [c, d] of m) {
      const k = c.slice(c.indexOf('|'));
      for (const t of d.tarde) {
        const s = cerradas.get(t.ws + k);
        const apuntadas = !!s && s.o - (pedido.get(t.ws + k) || 0) >= t.n - OJO;
        if (s && !apuntadas && !(s.u < -OJO)) continue;
        d.falta += t.n;
        if (apuntadas) continue;
        entra.set(t.ws + k, (entra.get(t.ws + k) || 0) + t.n);
      }
    }
    return (filas || []).map(x => {
      if (!x || !x.item_name || x.used == null) return x;
      const c = clave(sem(x), x), d = m.get(c), u = usadoDe(x);
      // Un pedido negativo es lo que salió por traspaso: ahí no falta nada.
      const nuevo = u - Math.min((d && d.falta) || 0, Math.max(0, num(x.ordered))) + (entra.get(c) || 0);
      if (nuevo === u || (nuevo < u && nuevo < -OJO)) return x;
      const v = vendido ? num(vendido(x.item_name, sem(x))) : 0;
      if (v > 0 && Math.abs(u - v) < Math.abs(nuevo - v)) return x;
      return Object.assign({}, x, { usado_llegado: Math.round(Math.max(0, nuevo) * 100) / 100 });
    });
  }

  // Lo de Toast por producto y día → vendido(item, ws).
  function deToast(productos) {
    const porDia = new Map((productos || []).map(p => [p.producto, p.porDia || {}]));
    const fin = (ws) => dia(Date.parse(ws + 'T12:00:00Z') + 6 * 864e5);
    return (item, ws) => { const f = fin(ws); return Object.entries(porDia.get(item) || {}).reduce((t, [d, b]) => t + (d >= ws && d <= f ? num(b) : 0), 0); };
  }

  // ── Con lo de la app ─────────────────────────────────────────────────
  //
  // Sin leer dos veces: las órdenes y facturas son las del LIVE
  // (live-stock.leerReparto) y las ventas las de run-out
  // (toast-usage.ventasCompartidas). Si algo falla, las filas tal cual: es
  // lo que había antes de esto.
  let _v = null;
  const loc = () => (window.BARSTOCK_CONFIG || {}).LOCATION_NAME || '';
  async function vendidoDe() {
    if (_v && _v.loc === loc() && Date.now() - _v.en < 30 * 60 * 1000) return _v.f;
    const U = window.BarStockToastUsage;
    if (!U || !U.ventasCompartidas || !U.diaDeNegocio) return null;
    try {
      const h = await U.ventasCompartidas(dia(Date.parse(U.diaDeNegocio(Date.now()) + 'T12:00:00Z') - DIAS_TOAST * 864e5));
      _v = { loc: loc(), en: Date.now(), f: deToast(h && h.productos) };
      return _v.f;
    } catch (e) { console.warn('[uso-llegado] sin Toast', e && e.message || e); return null; }
  }
  async function corregir(filas) {
    const L = window.BarStockLive, RC = window.BarStockOrderReceipts;
    if (!Array.isArray(filas) || !filas.length || !L || !L.leerReparto || !RC || !RC.norm) return filas;
    try {
      const R = Object.assign({ norm: RC.norm }, await L.leerReparto());
      if (!faltas(R).size) return filas;
      return corregirCon(filas, R, await vendidoDe());
    } catch (e) { console.warn('[uso-llegado] lo usado, sin mirar las facturas', e && e.message || e); return filas; }
  }

  window.BarStockUsoLlegado = { usadoDe, faltas, corregirCon, corregir, deToast };
})();
