(() => {
  if (window.BarStockSpend) return;

  // ── Gasto por categoría, con tendencia ───────────────────────────────
  //
  // Sale de las órdenes colocadas, no del cost report. Son cosas
  // distintas: el cost report son las facturas que capturas a mano, esto
  // es lo que la app sabe que pediste. Pueden no coincidir, y esa
  // diferencia es informativa por sí sola.
  //
  // Las líneas de orden NO guardan categoría — vendor_order_items tiene
  // código, nombre, cantidad y precio. La categoría se cruza al leer
  // contra state.master por nombre. Efecto secundario: si recategorizas
  // un producto, el gasto pasado se reclasifica solo. Casi siempre es lo
  // que quieres, pero significa que un reporte viejo puede dar otro
  // número hoy.

  const COLORS = {
    'Wine':               '#a78bfa',
    'Whiskey & Bourbon':  '#c084fc',
    'Vodka':              '#38bdf8',
    'Gin':                '#22d3ee',
    'Tequila & Mezcal':   '#818cf8',
    'Rum':                '#f472b6',
    'Liqueur':            '#e879f9',
    'Brandy & Cognac':    '#a5b4fc',
    'Beer & Cider':       '#7dd3fc',
    'Non-Alcoholic':      '#94a3b8'
  };
  const NONE = '#475569';

  // Lunes de la semana que contiene esa fecha
  function mondayOf(d) { return window.BarStockWeek.weekOf(d); }

  function catOf(itemName) {
    const master = (window.state && state.master) || [];
    const hit = master.find(m => m.item === itemName);
    return (hit && hit.category) || null;
  }

  // ── El periodo es el CICLO, no la semana del calendario ─────────────
  //
  // Esto contaba de lunes a domingo. El síntoma: terminabas el conteo
  // un miércoles, reiniciabas el ciclo, y la cifra seguía incluyendo
  // las órdenes del lunes anterior hasta que daban las doce de la
  // noche del domingo.
  //
  // Es exactamente el fallo que documenta la cabecera de cycle.js para
  // otras tres pantallas: tres definiciones distintas de "esta semana"
  // conviviendo, y una sola correcta —weekly_reset_at—. Ésta era la
  // cuarta que faltaba por convertir.
  //
  // El ciclo anterior no se guarda en ningún sitio, así que para
  // comparar se usan los siete días previos al arranque de este. Es
  // una aproximación y por eso el rótulo dice "before this cycle" y no
  // "last cycle": un ciclo de diez días se compara con siete.
  const DIA = 24 * 3600 * 1000;

  function arranqueCiclo() {
    const C = window.BarStockCycle;
    if (!C || !C.startedAt) return null;
    try { return C.startedAt() || null; } catch (e) { return null; }
  }

  function ventanas() {
    const ini = arranqueCiclo();
    // Sin ciclo cargado todavía, el lunes de siempre: más vale la cifra
    // de antes un segundo que un cero que parece un dato.
    if (!ini) {
      const lun = mondayOf(new Date());
      return { ahora: [lun.getTime(), lun.getTime() + 7 * DIA],
               antes: [lun.getTime() - 7 * DIA, lun.getTime()] };
    }
    const t = ini.getTime();
    return { ahora: [t, Date.now() + DIA], antes: [t - 7 * DIA, t] };
  }

  // Suma por categoría de las órdenes dentro de [start, end)
  function spendEntre(start, end) {
    const orders = (window.state && state.orderHistory) || [];
    const byCat = new Map();
    let total = 0, lines = 0;

    orders.forEach(o => {
      const t = new Date(o.createdAt).getTime();
      if (isNaN(t) || t < start || t >= end) return;
      (o.items || []).forEach(it => {
        const qty = Number(it.finalOrder || 0);
        const price = Number(it.value || 0);
        const amount = qty * price;
        if (amount <= 0) return;
        const cat = catOf(it.item) || '— uncategorized';
        byCat.set(cat, (byCat.get(cat) || 0) + amount);
        total += amount;
        lines++;
      });
    });
    return { byCat, total, lines };
  }

  function compute() {
    const v = ventanas();
    const now = spendEntre(v.ahora[0], v.ahora[1]);
    const prev = spendEntre(v.antes[0], v.antes[1]);

    const names = new Set([...now.byCat.keys(), ...prev.byCat.keys()]);
    const cats = Array.from(names).map(name => {
      const a = now.byCat.get(name) || 0;
      const b = prev.byCat.get(name) || 0;
      // Sin gasto previo no hay porcentaje que calcular. Un "+∞%" porque
      // la semana pasada fue cero no es una tendencia, es ruido.
      const pctChange = b > 0 ? ((a - b) / b) * 100 : null;
      return { name, now: a, prev: b, delta: a - b, pctChange };
    }).sort((x, y) => y.now - x.now);

    const totalDelta = now.total - prev.total;
    const totalPct = prev.total > 0 ? (totalDelta / prev.total) * 100 : null;

    return { now, prev, cats, totalDelta, totalPct, weekStart: new Date(v.ahora[0]) };
  }

  // render() pintaba estas cuentas en #spendByCat, la caja de la sección
  // History de antes; se fue con ella (2026-12-05, sus estilos .sp-* de
  // app.css también). Lo de hoy es compute(): Sent del escritorio.

  // El color de una categoría, el mismo de estas barras: Sent del
  // escritorio (desk-sent.js) pinta la suya con él.
  const color = (name) => String(name || '').startsWith('—') ? NONE : (COLORS[name] || NONE);
  window.BarStockSpend = { compute, color };
})();
