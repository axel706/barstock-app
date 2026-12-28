(() => {
  if (window.BarStockSugerencia) return;

  // ── Cuánto sugiere la app pedir en una orden (fase 4) ────────────────
  //
  // Axel, 2026-11-18, sobre lámina (opción C): en cada línea de una orden
  // de Orders › Open, "Suggested N" con su cuenta y "Use N"; y al final,
  // lo que está en su par (no sale en la orden) pero no llega a la
  // siguiente entrega, con "Add N". El plan: docs/plan-pedido.md.
  //
  // La cuenta es pedido.cuantoPedir: lo que se va a usar desde que llega
  // ESTE pedido hasta que llega el siguiente del mismo proveedor (Settings
  // › Delivery) + el colchón del 80 % − lo que quedará cuando llegue.
  //   · La demanda es la de la fila de run-out (pedido.demanda: lo MAYOR
  //     de Pour·IQ y lo reciente de Toast, con la forma de la semana).
  //     Lo que Toast no vende va con Pour·IQ solo, repartido por igual.
  //   · Lo que hay es el número de Inventory (live-cache.cuanto: el LIVE,
  //     o lo contado) y lo que ya viene, el `viene` de esa misma fila.
  //   · Sin horario de entrega del proveedor (Triage, UNKNOWN) no hay
  //     sugerencia: sin "hasta cuándo" no hay cuánto.
  //
  // No se guarda nada ni toca el par: sólo enseña. La cantidad de la
  // orden la cambia quien toque "Use" o "Add" (updateFinalOrder, como
  // cualquier cantidad puesta a mano).

  const P = () => window.BarStockPedido;
  const LC = () => window.BarStockLiveCache;
  const VD = () => window.BarStockVendorDelivery;

  // El horario de cada proveedor, leído una vez por pantalla.
  const _horario = new Map();

  // Lo que hay que tener leído antes de sugerir: el LIVE (con su demanda)
  // y el horario del proveedor. Se puede llamar en cada pintado: lo ya
  // leído no se vuelve a pedir.
  async function preparar(vendor) {
    const esperas = [];
    const lc = LC();
    if (lc && lc.cargar) { const x = lc.cargar(); if (x && x.then) esperas.push(x.catch(() => {})); }
    const V = window.BarStockVendorDefaults;
    if (vendor && !_horario.has(vendor) && V && V.getDefaults) {
      _horario.set(vendor, undefined);
      esperas.push(V.getDefaults(vendor).then(f => _horario.set(vendor, f || null)).catch(() => _horario.set(vendor, null)));
    }
    await Promise.all(esperas);
  }
  // Un horario que cambia en Settings › Delivery vale al volver a abrir.
  const olvidar = () => _horario.clear();

  function demandaDe(r, fila) {
    if (fila && fila.dem && fila.dem.porDia) return fila.dem;
    const pa = window.parAdjustments;
    const a = pa && pa.get ? pa.get(r.item + '||' + (r.code || '')) : null;
    if (!a || a.status !== 'active' || !P()) return null;
    const d = P().demanda({ pouriq: { avg: a.avgUsed, sd: a.stdDev, semanas: a.normalWeeks }, toast: null, hoy: P().diaDe(Date.now()) });
    return d && d.semanal > 0 ? d : null;
  }

  // La entrega de la orden que sigue a la que llega en `a`: la de la
  // semana siguiente, o la de dentro de N semanas si el proveedor se pide
  // cada N (Settings › Delivery, vendor-delivery.entregaTrasCiclo). Sin
  // esa función (una vendor-delivery vieja en caché), lo de siempre.
  function siguienteOrden(vd, horario, a) {
    return vd.entregaTrasCiclo ? vd.entregaTrasCiclo(horario, a) : vd.siguienteEntrega(horario, Date.parse(a) + 60000);
  }
  const mesDia = (ms) => new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' }).format(new Date(ms));

  const uno = (n) => (Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, '');
  function cuando(ms) {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: '2-digit' })
      .formatToParts(new Date(ms));
    const v = (t) => (f.find(x => x.type === t) || {}).value || '';
    return { dia: v('weekday'), hora: (v('hour') + ':' + v('minute')).replace(':00', '') + ' ' + v('dayPeriod') };
  }

  // Todo lo que entra en la cuenta de un producto: su demanda y la vuelta
  // de su proveedor (lo que hay, lo que viene, cuándo llega ésta y la
  // siguiente). Aparte para que el margen que aprende (margen.js) haga la
  // suya con LO MISMO y sólo cambie el margen. → { t, a, b, horario, fila,
  // dem, vuelta } o null.
  function entrada(r, ahora) {
    const p = P(), vd = VD(), lc = LC();
    if (!p || !vd || !r || !r.vendor) return null;
    const horario = _horario.get(r.vendor);
    if (!horario) return null;
    const t = ahora == null ? Date.now() : ahora;
    const a = vd.siguienteEntrega(horario, t);
    const b = a ? siguienteOrden(vd, horario, a) : null;
    if (!a || !b) return null;
    const fila = lc && lc.fila ? lc.fila(r) : null;
    const dem = demandaDe(r, fila);
    if (!dem) return null;
    const stock = lc && lc.cuanto ? lc.cuanto(r) : Number(r.onHand) || 0;
    const viene = ((fila && fila.viene) || []).map(v => ({ cuando: Date.parse(v.cuando), n: Number(v.n) || 0 }));
    return { t, a, b, horario, fila, dem, vuelta: Object.assign({ stock, viene, ahora: t, llegada: Date.parse(a), siguiente: Date.parse(b) },
      p.redondeoPara({ vendor: r.vendor, vino: !!(fila && fila.vino) })) };
  }

  // → { pedir, uso, colchon, queda, llegada, siguiente, texto } o null.
  //
  // siFuera (Trends, 2026-12-25; tendencias.extraDe): botellas a la
  // semana. Con él sale además `pedirCon`: lo que haría falta pedir si
  // cada semana fuera como ésa, con el mismo colchón y lo mismo en la
  // estantería. Nunca menos que `pedir`, y `pedir` no cambia.
  function para(r, ahora, siFuera) {
    const p = P(), vd = VD();
    const e = entrada(r, ahora);
    if (!e) return null;
    const { t, a, b, horario, dem } = e;
    const cuenta = (d) => p.cuantoPedir(Object.assign({ dem: d }, e.vuelta));
    const c = cuenta(dem);
    const k = Number(siFuera) > dem.semanal && dem.semanal > 0 ? Number(siFuera) / dem.semanal : 1;
    const pedirCon = siFuera == null ? undefined
      : k > 1 ? Math.max(c.pedir, cuenta(Object.assign({}, dem, { semanal: Number(siFuera), porDia: dem.porDia.map(x => x * k) })).pedir)
      : c.pedir;
    const sig = cuando(Date.parse(b)), lleg = cuando(Date.parse(a));
    const semanas = vd.ciclo ? vd.ciclo(horario) : 1;
    // Si esta vuelta se queda corta (se acaba antes de que llegue esta
    // orden), la sugerencia lo dice: es POR ESO que pide más que el par.
    const corto = antes(r, t);
    // Con un ciclo de más de una semana, "next Wed" engañaría: dice
    // cuántas semanas y la fecha ("to last 2 weeks, until Wed Dec 23 4 PM").
    const hasta = semanas > 1
      ? 'to last ' + semanas + ' weeks, until ' + sig.dia + ' ' + mesDia(Date.parse(b)) + ' ' + sig.hora
      : 'to last until next ' + sig.dia + ' ' + sig.hora;
    const texto = (corto ? 'short this week · ' : '') + hasta + ': uses ' + uno(c.uso) +
      ' + cushion ' + uno(c.colchon) + ', ' + uno(c.queda) + ' left ' + lleg.dia;
    // semanal: lo de una semana normal, para lo de más de una Busy week
    // (fase 3, ritmo.extraFiesta). No cambia nada de lo de arriba.
    return { pedir: c.pedir, uso: c.uso, colchon: c.colchon, queda: c.queda, sobra: Number(c.sobra) || 0, llegada: a, siguiente: b, multiplo: c.multiplo, semanas, texto, pedirCon,
      semanal: Number(dem.semanal) || 0 };
  }

  // ── Se acaba antes de que llegue esta orden (Axel, 2026-11-19, C) ──
  //
  // "Un vino de Wine Merchant que llegó el jueves y no llega al jueves
  // siguiente (se acaba martes o miércoles)": cuando se pide, la orden
  // tiene que decirlo y cuánto traer de LOOP para llegar. La cuenta es la
  // de Running out (run-out.antesDe: el LIVE con su margen, el ritmo de
  // hoy, el colchón y lo que ya viene) hasta la SIGUIENTE entrega de su
  // proveedor (Settings › Delivery). Sólo lo que Toast vende: sin la
  // demanda día por día no se sabe el día.
  //
  // → { fin: { dia, en }, llegada (ISO), loop (botellas, entero ≥ 1),
  //     outTxt: 'Out Wed', llegaTxt: 'Thu 4 PM' } o null.
  function antes(r, ahora) {
    const vd = VD(), lc = LC(), R = window.BarStockRunOut;
    if (!vd || !lc || !lc.fila || !R || !R.antesDe || !r || !r.vendor) return null;
    const horario = _horario.get(r.vendor);
    if (!horario) return null;
    const t = ahora == null ? Date.now() : ahora;
    const a = vd.siguienteEntrega(horario, t);
    if (!a) return null;
    const fila = lc.fila(r);
    const x = R.antesDe(fila, Date.parse(a));
    if (!x || !x.fin || !(x.fin.en < Date.parse(a))) return null;
    const ag = lc.agota ? lc.agota(r) : null;
    const ll = cuando(Date.parse(a));
    return { fin: x.fin, llegada: a, loop: Math.max(1, Math.ceil((Number(x.falta) || 0) - 1e-6)),
      outTxt: ag && ag.txt ? ag.txt : 'Out ' + cuando(x.fin.en).dia, llegaTxt: ll.dia + ' ' + ll.hora };
  }

  // Cuándo llega la siguiente entrega del proveedor ("Wed 4 PM"), o null
  // sin su horario (o sin leerlo aún: preparar). La columna de proveedores
  // de Orders del escritorio (desk-orders.js).
  function llegada(vendor, ahora) {
    const vd = VD(), horario = _horario.get(vendor);
    if (!vd || !horario) return null;
    const a = vd.siguienteEntrega(horario, ahora == null ? Date.now() : ahora);
    if (!a) return null;
    const c = cuando(Date.parse(a));
    return c.dia + ' ' + c.hora;
  }

  // Los días que cubre la orden de este proveedor: desde que llega hasta
  // que llega la siguiente (Settings › Delivery, con su ciclo de 1 a 6
  // semanas), la misma ventana de la
  // sugerencia de cada línea. desde y hasta son días de Nueva York
  // ('AAAA-MM-DD'; hasta no se incluye). Para los eventos que tiene que
  // cubrir esta orden (eventos-pedido.js): uno ANTES de que llegue ya no
  // lo cubre ella, y uno después de la siguiente, la siguiente.
  const diaNY = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York',
    year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
  function ventana(vendor, ahora) {
    const vd = VD(), horario = _horario.get(vendor);
    if (!vd || !horario) return null;
    const a = vd.siguienteEntrega(horario, ahora == null ? Date.now() : ahora);
    const b = a ? siguienteOrden(vd, horario, a) : null;
    if (!a || !b) return null;
    const ca = cuando(Date.parse(a)), cb = cuando(Date.parse(b));
    return { desde: diaNY(Date.parse(a)), hasta: diaNY(Date.parse(b)), llegada: a, siguiente: b,
      llegaTxt: ca.dia + ' ' + ca.hora, sigTxt: cb.dia + ' ' + cb.hora };
  }

  // Cada cuántas semanas se le pide (Settings › Delivery); 1 sin leer.
  // El proveedor puede venir en mayúsculas (semana-orden.js).
  function ciclo(vendor) {
    const v = String(vendor || '').toUpperCase(), vd = VD();
    for (const [k, h] of _horario) if (h && String(k).toUpperCase() === v) return vd && vd.ciclo ? vd.ciclo(h) : 1;
    return 1;
  }

  window.BarStockSugerencia = { preparar, olvidar, entrada, para, antes, llegada, ventana, ciclo };
})();
