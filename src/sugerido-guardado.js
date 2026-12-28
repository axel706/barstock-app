(() => {
  if (window.BarStockSugeridoGuardado) return;

  // ── Guardar lo que la app sugirió, y mirar si acertó ─────────────────
  //
  // Hasta hoy la app sugería y no lo apuntaba: `suggested_at_time` de
  // inventory_snapshots es el PAR, no la sugerencia, así que no había forma
  // de saber si acertó (Axel, 2026-12-28, "debemos tener un plan y sistema
  // correcto"). Al mandar una orden se guarda, por cada producto de ese
  // proveedor (también lo que no se pidió), lo que había, lo sugerido con
  // la cuenta de siempre y lo que habría sugerido el margen que aprende
  // (margen.js). Al cerrar un conteo se mira cuál acertó.
  //
  // Una fila por orden en `order_suggestions` (migración 067).
  //
  // ── Lo que NO hace ───────────────────────────────────────────────────
  //
  // No sale en ninguna pantalla ni cambia una cantidad. Nadie lo espera: la
  // orden y el conteo ya están guardados cuando esto empieza, y si falla se
  // apunta en la consola y ya. Sin la 067 corrida la base contesta 404 y no
  // pasa nada; no se recuerda ese 404, para que empiece a guardar solo en
  // cuanto él la corra, sin cerrar la app. No va en Realtime.
  //
  // Sin Toast sale igual (los conteos bastan) y sin horario de entrega no
  // hay sugerencia que guardar, como en la pantalla.

  const num = (x) => Number(x) || 0;
  const r2 = (x) => Math.round(num(x) * 100) / 100, r3 = (x) => Math.round(num(x) * 1000) / 1000;
  const cfg = () => window.BARSTOCK_CONFIG || {};
  const M = () => window.BarStockMargen;
  const SG = () => window.BarStockSugerencia, SU = () => window.BarStockSugerido, RT = () => window.BarStockRitmo;
  const PD = () => window.BarStockPedido;
  const VERSION = 1, SEM = 7 * 864e5;
  const avisa = (que, e) => console.warn('[sugerido-guardado] ' + que, (e && e.message) || e);
  const dia = (x) => String(x).slice(0, 10);

  // ── 1. La foto, ANTES de mandar ──────────────────────────────────────
  //
  // Se toma antes de guardar la orden: un segundo después esas botellas ya
  // "vienen" y la sugerencia saldría en cero. No lee nada ni espera: usa lo
  // que la pantalla ya tenía leído, que es lo que él estaba viendo.
  // → la foto, o null (sin sugerencias que guardar).
  function foto(orden) {
    try {
      const vendor = orden && orden.vendor;
      if (!vendor || orden.quickOrder || orden.is_quick || !M() || !SG() || !SG().entrada || !SU() || !PD() || !window.BarStockWeek) return null;
      const filas = ((window.state && window.state.master) || []).filter(r => r && r.item && r.vendor === vendor &&
        !(typeof window.vaConOtro === 'function' && window.vaConOtro(r)));
      const pedido = new Map();
      for (const x of orden.items || []) pedido.set(x.item, num(pedido.get(x.item)) + num(x.finalOrder));
      const cx = SU().contexto(vendor), pa = window.parAdjustments, lineas = [];
      const ws = window.BarStockWeek.cycleWeekKey(new Date(orden.createdAt || Date.now()));
      let vuelta = null, semanas = 1, hayToast = false;
      for (const r of filas) {
        const d = SU().de(r, cx), e = d && SG().entrada(r);
        if (!d || !e) continue;
        const v = e.vuelta, dem = e.dem, a = pa && pa.get ? pa.get(r.item + '||' + (r.code || '')) : null;
        vuelta = v;
        semanas = Math.max(1, Math.round((v.siguiente - v.llegada) / SEM));
        const conToast = (dem.totales || []).some(x => num(x) > 0);
        hayToast = hayToast || conToast;
        // Qué parte de una semana suya va entre dos instantes; al revés, en negativo.
        const parte = (x, y) => !(dem.semanal > 0) ? 0 : y >= x ? PD().consumoEntre(dem.porDia, x, y) / dem.semanal : -PD().consumoEntre(dem.porDia, y, x) / dem.semanal;
        const lunes = PD().inicio(ws), fin = PD().inicio(M().mas(ws, 7 * semanas));
        let v1 = 0, v2 = 0;
        for (const x of v.viene || []) { if (x.cuando <= v.llegada) v1 += num(x.n); else if (x.cuando < v.siguiente) v2 += num(x.n); }
        lineas.push({ item: r.item, h: r2(v.stock), par: num(r.suggested), pidio: num(pedido.get(r.item)),
          v1: r2(v1), v2: r2(v2), a0: r3(parte(v.ahora, v.llegada)), a1: r3(parte(lunes, v.llegada)), z: r3(parte(fin, v.siguiente)),
          hoy: { t: d.total, b: d.base, eventos: d.eventos, fiestas: d.fiestas, extra: d.colchon, sube: d.sube, semana: r2(dem.semanal), margen: r2(d.sg && d.sg.colchon) },
          _: { vuelta: v, usos: (a && a.semanas) || [], totales: conToast ? dem.totales : [], forma: dem.semanal > 0 ? dem.porDia.map(x => x / dem.semanal) : null,
            eventos: num(cx.eventos && cx.eventos.get(r.item)), fiestas: cx.semanas || [] } });
      }
      if (!lineas.length) return null;
      return { orden: String(orden.id), vendor, cuando: orden.createdAt || new Date().toISOString(), ws, semanas, hayToast,
        llegada: new Date(vuelta.llegada).toISOString(), siguiente: new Date(vuelta.siguiente).toISOString(), lineas };
    } catch (e) { avisa('sin la foto de lo sugerido', e); return null; }
  }

  // Lo que habría sugerido el margen que aprende, con las semanas buenas.
  function conMargen(f, limpias) {
    return f.lineas.map(l => {
      const x = l._, usos = x.usos.filter(([ws]) => limpias.has(dia(ws))).map(([, n]) => num(n));
      const dem = M().demanda({ usos, totales: x.totales, forma: x.forma });
      const fiestas = dem && x.fiestas.length && RT() && RT().extraFiesta ? Math.max(0, Math.round(RT().extraFiesta(dem.semanal, x.fiestas))) : 0;
      const n = dem ? M().pedir(dem, x.vuelta, { eventos: x.eventos, fiestas }, f.hayToast) : null;
      const out = Object.assign({}, l, { nueva: n ? { t: n.total, b: n.base, eventos: n.eventos, fiestas: n.fiestas, semana: r2(dem.semanal), margen: r2(n.margen), semanas: dem.semanas, de: dem.fuente } : null });
      delete out._;
      return out;
    });
  }

  // ── La base ──────────────────────────────────────────────────────────
  const cab = (mas) => Object.assign({ apikey: cfg().SUPABASE_KEY, Authorization: 'Bearer ' + cfg().SUPABASE_KEY }, mas || {});
  const rest = (r) => cfg().SUPABASE_URL + '/rest/v1/' + r;
  const locacion = () => window.BarStockParIntelligence.fetchLocationId();
  async function leer(ruta) {
    const r = await fetch(rest(ruta), { headers: cab() });
    if (!r.ok) { const e = new Error('Supabase answered ' + r.status); e.status = r.status; throw e; }
    const x = await r.json();
    return Array.isArray(x) ? x : [];
  }
  // Las semanas de la locación: una fila por semana cerrada (la vista de la
  // 059) y el lunes de la abierta. Dos lecturas de unas decenas de filas.
  async function calendario(loc) {
    const l = encodeURIComponent(loc);
    const [cerradas, abierta] = await Promise.all([
      leer('weekly_usage?location_id=eq.' + l + '&select=week_start,used&order=week_start.asc'),
      leer('inventory_snapshots?location_id=eq.' + l + '&used=is.null&select=week_start&order=week_start.desc&limit=1')]);
    const semanas = cerradas.map(x => ({ ws: dia(x.week_start), used: num(x.used) }));
    const ab = abierta.length ? dia(abierta[0].week_start) : null;
    return { semanas, abierta: ab, limpias: M().limpias(semanas, ab), ultima: [ab].concat(semanas.map(x => x.ws)).filter(Boolean).sort().pop() || null };
  }

  // ── 2. Guardar, DESPUÉS de mandar ────────────────────────────────────
  // Nunca lanza. → true si quedó guardada.
  async function guardar(f) {
    if (!f || !cfg().SUPABASE_URL) return false;
    try {
      const loc = await locacion(), c = await calendario(loc);
      const r = await fetch(rest('order_suggestions?on_conflict=location_id,order_id'), { method: 'POST',
        headers: cab({ 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=minimal' }),
        body: JSON.stringify({ location_id: loc, order_id: f.orden, vendor: f.vendor, ordered_at: f.cuando, week_start: f.ws, weeks: f.semanas,
          arrives_at: f.llegada, next_at: f.siguiente, version: VERSION, lines: conMargen(f, c.limpias) }) });
      if (r.ok) { evaluar({ pendientes: true }); return true; }
      if (r.status !== 404) avisa('no se guardó lo sugerido', 'Supabase answered ' + r.status);
      return false;
    } catch (e) { avisa('no se guardó lo sugerido', e); return false; }
  }

  // ── 3. Mirar si acertó, al cerrar un conteo ──────────────────────────
  //
  // Una orden se juzga cuando todas las semanas de su vuelta están cerradas
  // (dos, si a ese proveedor se le pide cada dos). Si alguna no tuvo su
  // conteo, o su resta no cuadra, la orden entera queda 'sin_conteo' y no
  // cuenta para decidir. Las de las últimas tres semanas se vuelven a mirar
  // en cada conteo: una factura o un conteo corregido cambian lo usado.
  const REPASO = 21, ATRAS = 63;

  // o: la fila. cal: calendario(). usos: Map(lunes → Map(item → usado)).
  // → result, o null si todavía no se puede.
  function resultado(o, cal, usos) {
    const ws = dia(o.week_start), n = Math.max(1, num(o.weeks)), semanas = [];
    for (let i = 0; i < n; i++) semanas.push(M().mas(ws, 7 * i));
    // Cerrada = ya hay una fila más nueva que su última semana.
    if (!cal.ultima || cal.ultima <= semanas[n - 1]) return null;
    if (!semanas.every(s => cal.limpias.has(s) && usos.has(s))) return { estado: 'sin_conteo' };
    const cero = () => ({ corto: 0, justo: 0, mas: 0, botellas: 0 });
    const hoy = cero(), nueva = cero(), items = [];
    for (const l of o.lines || []) {
      // Sin lo usado de alguna semana (se renombró, se quitó) o sin las dos
      // cuentas, ese producto no se compara.
      const u = semanas.map(s => usos.get(s).get(l.item));
      if (!l.hoy || !l.nueva || u.some(x => x == null)) continue;
      const a = M().juzgar(l, l.hoy.t, u), b = M().juzgar(l, l.nueva.t, u);
      hoy[a.v]++; nueva[b.v]++; hoy.botellas += num(l.hoy.t); nueva.botellas += num(l.nueva.t);
      items.push([l.item, r2(a.uso), a.v, r2(a.sobra), b.v, r2(b.sobra)]);
    }
    return items.length ? { estado: 'ok', hoy, nueva, items } : { estado: 'sin_conteo' };
  }

  // La base devuelve el jsonb con las llaves en otro orden: comparado tal
  // cual, siempre parecería distinto y se escribiría en cada conteo.
  const canon = (x) => Array.isArray(x) ? '[' + x.map(canon).join() + ']'
    : x && typeof x === 'object' ? '{' + Object.keys(x).sort().map(k => k + ':' + canon(x[k])).join() + '}' : JSON.stringify(x);

  let _p = null;
  // Nunca lanza. → cuántas órdenes cambiaron de resultado.
  // op.pendientes: sólo las de semanas de antes que siguen sin mirar (el
  // teléfono se cerró tras el conteo); casi siempre, ninguna.
  function evaluar(op) {
    if (_p) return _p;
    _p = (async () => {
      if (!M() || !cfg().SUPABASE_URL) return 0;
      const loc = await locacion(), l = encodeURIComponent(loc);
      const hace = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
      const ordenes = await leer('order_suggestions?location_id=eq.' + l + '&week_start=gte.' + hace(ATRAS) +
        (op && op.pendientes ? '&evaluated_at=is.null&week_start=lt.' + window.BarStockWeek.cycleWeekKey(new Date())
          : '&or=(evaluated_at.is.null,week_start.gte.' + hace(REPASO) + ')') + '&select=id,week_start,weeks,lines,result&order=ordered_at.asc');
      if (!ordenes.length) return 0;
      const cal = await calendario(loc), pide = new Set();
      for (const o of ordenes) for (let i = 0; i < Math.max(1, num(o.weeks)); i++) { const s = M().mas(dia(o.week_start), 7 * i); if (cal.limpias.has(s)) pide.add(s); }
      const usos = new Map();
      if (pide.size) {
        const UL = window.BarStockUsoLlegado;
        let filas = await window.BarStockRest.leerTodo('inventory_snapshots?location_id=eq.' + l + '&week_start=in.(' + [...pide].join(',') +
          ')&is_event_week=eq.false&used=not.is.null&select=id,item_name,week_start,on_hand_start,ordered,used,on_hand_end_adjusted&order=id.asc');
        if (UL) filas = await UL.corregir(filas);
        for (const x of filas) {
          const s = dia(x.week_start);
          if (!usos.has(s)) usos.set(s, new Map());
          usos.get(s).set(x.item_name, Math.max(0, UL ? UL.usadoDe(x) : num(x.used)));
        }
      }
      let n = 0;
      for (const o of ordenes) {
        const res = resultado(o, cal, usos);
        if (!res || canon(res) === canon(o.result)) continue;
        const r = await fetch(rest('order_suggestions?id=eq.' + encodeURIComponent(o.id)), { method: 'PATCH',
          headers: cab({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
          body: JSON.stringify({ result: res, evaluated_at: new Date().toISOString() }) });
        if (r.ok) n++; else avisa('no se guardó el resultado', 'Supabase answered ' + r.status);
      }
      return n;
    })().catch(e => { if (!e || e.status !== 404) avisa('sin mirar si lo sugerido acertó', e); return 0; })
      .finally(() => { _p = null; });
    return _p;
  }

  // Tras cerrar un conteo, con un respiro: cerrar el conteo relee el
  // inventario, el ciclo y las órdenes, y esto no se mete en medio. Si el
  // teléfono se cierra antes, lo hace la siguiente orden (guardar).
  const RESPIRO_MS = 15000;
  const trasConteo = () => { setTimeout(() => evaluar(), RESPIRO_MS); };

  // Cómo va la prueba, para la consola: BarStockSugeridoGuardado.resumen()
  async function resumen() {
    const loc = await locacion();
    return M().decidir(await leer('order_suggestions?location_id=eq.' + encodeURIComponent(loc) +
      '&select=vendor,ordered_at,week_start,arrives_at,result&order=ordered_at.asc'));
  }

  window.BarStockSugeridoGuardado = { foto, guardar, evaluar, trasConteo, resumen, resultado, conMargen };
})();
