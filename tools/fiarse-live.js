/* ── ¿Cuánto fiarse del LIVE de cada producto? ───────────────────────
 *
 * SÓLO LECTURA. Lee live_expected_cycles y live_expected de la locación
 * abierta (paginado, con BarStockRest) y no escribe nada.
 *
 *   1. Abre app.barstockpro.com en la locación (Crown primero).
 *   2. Consola. Pega este archivo entero y Enter.
 *   3. (async () => { await bsFiarseLive(); })();
 *      (async () => { await bsFiarseLive('Tito'); })();   ← uno, ciclo por ciclo
 *
 * Por qué existe (Axel, 2026-12-04: "esperemos a cerrar esta semana y
 * entonces sí lo analizamos"): es la decisión pendiente de "Cuánto
 * fiarse del LIVE, la conclusión (2026-11-19)" de CLAUDE.md. Con cuatro
 * ciclos buenos se puede ver, producto por producto, si lo que Toast ve
 * se parece a lo que de verdad se usó.
 *
 * La cuenta, por producto y por ciclo:
 *   usado de verdad = start_count + arrived − counted
 *   lo que vio Toast = sold
 *   razón = sold / usado
 * Semana tras semana: estable entre 80 y 120 % es de fiar; siempre por
 * debajo, faltan recetas o el pour es corto (el LIVE resta de menos y el
 * "Out" llega tarde); siempre por encima, receta o pour alto; a saltos,
 * conteo, merma o semanas raras.
 *
 * Fuera, a propósito:
 *  - los ciclos que terminan antes del 2026-11-18: medían desde 0 (el
 *    arreglo de `antes()` del 2026-11-17, ver CLAUDE.md);
 *  - los de menos de 72 h (MIN_HORAS de live-diagnostico);
 *  - lo que Toast no vende (in_toast false): su LIVE es lo contado;
 *  - un ciclo en que se usó menos de media botella: la razón de casi
 *    nada contra casi nada es ruido.
 * Lo guardado no se recalcula: los ciclos de antes y de después de cada
 * receta dicen si la receta lo arregló.
 */
(() => {
  const DESDE = '2026-11-18';
  const MIN_HORAS = 72;
  const MIN_USADO = 0.5;

  // Pura, para la prueba (tools/test-fiarse-live.js): de las filas de un
  // producto (una por ciclo), qué dice de su LIVE.
  function clasificar(filas) {
    const semanas = filas
      .map(f => {
        const usado = Number(f.start_count) + Number(f.arrived) - Number(f.counted);
        const sold = Number(f.sold) || 0;
        return { usado, sold, razon: usado >= MIN_USADO ? sold / usado : null };
      });
    const con = semanas.filter(s => s.razon != null);
    if (con.length < 2) return { veredicto: 'too few weeks', semanas, n: con.length };
    const rs = con.map(s => s.razon).sort((a, b) => a - b);
    const mediana = rs.length % 2 ? rs[(rs.length - 1) / 2] : (rs[rs.length / 2 - 1] + rs[rs.length / 2]) / 2;
    const dentro = (r) => r >= 0.8 && r <= 1.2;
    let veredicto;
    if (con.every(s => dentro(s.razon))) veredicto = 'trust it';
    else if (con.every(s => s.razon < 0.8)) veredicto = 'Toast sees less: missing recipe or short pour';
    else if (con.every(s => s.razon > 1.2)) veredicto = 'Toast sees more: recipe or pour too high';
    else veredicto = 'jumps around: count, loss or odd weeks';
    // Las botellas que el LIVE se equivoca de media por semana (usado −
    // lo que vio Toast): ordena la lista por lo que pesa.
    const fallo = con.reduce((a, s) => a + (s.usado - s.sold), 0) / con.length;
    return { veredicto, mediana, fallo, semanas, n: con.length };
  }

  async function bsFiarseLive(filtro) {
    const R = window.BarStockRest;
    const PI = window.BarStockParIntelligence;
    if (!R || !PI) { console.warn('Open the app first (BarStockRest / ParIntelligence not loaded).'); return; }
    const loc = await PI.fetchLocationId();
    const ciclos = (await R.leerTodo('live_expected_cycles?location_id=eq.' + loc +
      '&select=id,cycle_start,cycle_end,status&order=cycle_end.asc,id.asc'))
      .filter(c => String(c.cycle_end).slice(0, 10) >= DESDE &&
        (new Date(c.cycle_end) - new Date(c.cycle_start)) / 36e5 >= MIN_HORAS);
    if (!ciclos.length) { console.log('No usable cycles yet (from ' + DESDE + ', 72 h or more).'); return; }
    const ids = new Set(ciclos.map(c => c.id));
    const orden = new Map(ciclos.map((c, i) => [c.id, i]));
    const filas = (await R.leerTodo('live_expected?location_id=eq.' + loc +
      '&in_toast=is.true&select=cycle_id,item_name,start_count,arrived,sold,counted,unit_price,sold_from&order=id.asc'))
      .filter(f => ids.has(f.cycle_id));

    const porProducto = new Map();
    for (const f of filas) {
      if (!porProducto.has(f.item_name)) porProducto.set(f.item_name, []);
      porProducto.get(f.item_name).push(f);
    }
    const n1 = (x) => x == null || !isFinite(x) ? '—' : (Math.round(x * 10) / 10).toFixed(1);
    const lista = [...porProducto].map(([item, fs]) => {
      fs.sort((a, b) => orden.get(a.cycle_id) - orden.get(b.cycle_id));
      const c = clasificar(fs);
      const precio = Number((fs[fs.length - 1] || {}).unit_price) || 0;
      return { item, ...c, precio, fs };
    });

    if (filtro) {
      const q = String(filtro).toLowerCase();
      for (const p of lista.filter(p => p.item.toLowerCase().includes(q))) {
        console.log('%c' + p.item + ' · ' + p.veredicto, 'font-weight:bold');
        console.table(p.fs.map((f, i) => ({
          week: String(ciclos[orden.get(f.cycle_id)].cycle_end).slice(0, 10),
          start: n1(+f.start_count), arrived: n1(+f.arrived), counted: n1(+f.counted),
          used: n1(p.semanas[i].usado), toast: n1(p.semanas[i].sold),
          ratio: p.semanas[i].razon == null ? '—' : Math.round(p.semanas[i].razon * 100) + '%',
          from: Object.entries(f.sold_from || {}).sort((a, b) => b[1] - a[1]).slice(0, 3)
            .map(([k, v]) => k + ' ' + n1(v)).join(', ')
        })));
      }
      return;
    }

    lista.sort((a, b) => Math.abs((b.fallo || 0) * (b.precio || 1)) - Math.abs((a.fallo || 0) * (a.precio || 1)));
    console.log(ciclos.length + ' cycles · ' + lista.length + ' products Toast sells');
    console.table(lista.map(p => ({
      product: p.item, weeks: p.n,
      'Toast/used': p.mediana == null ? '—' : Math.round(p.mediana * 100) + '%',
      'off btl/wk': n1(p.fallo), '$/wk': p.fallo == null ? '—' : Math.round(p.fallo * p.precio),
      verdict: p.veredicto
    })));
    const cuenta = {};
    lista.forEach(p => { cuenta[p.veredicto] = (cuenta[p.veredicto] || 0) + 1; });
    console.log(cuenta);
    return lista.map(({ fs, ...r }) => r);
  }

  window.bsFiarseLive = bsFiarseLive;
  window.bsFiarseLive.clasificar = clasificar;
})();
