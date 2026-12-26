(() => {
  if (window.BarStockParIntelligence) return;

  function getConfig() {
    const config = window.BARSTOCK_CONFIG || {};
    return {
      url: config.SUPABASE_URL,
      key: config.SUPABASE_KEY,
      locationName: config.LOCATION_NAME || 'The Crown Tavern'
    };
  }

  async function fetchLocationId() {
    const { url, key, locationName } = getConfig();
    const res = await fetch(
      `${url}/rest/v1/locations?name=eq.${encodeURIComponent(locationName)}&select=id`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` } }
    );
    const data = await res.json();
    if (!data?.length) throw new Error('Location not found: ' + locationName);
    return data[0].id;
  }

  // La semana que ABRE una accion hecha hoy. Delega en BarStockWeek: la
  // formula vivia aqui duplicada en seis sitios de la app, y la version
  // de aqui ademas formateaba con toISOString(), que en zona horaria
  // negativa convertia cualquier hora de tarde en el dia siguiente. En
  // Chicago, cerrar un conteo a las 19:00 escribia week_start de martes.
  function getWeekStart(date) {
    return window.BarStockWeek.cycleWeekKey(date);
  }

  // ─── fetchAllSnapshotRows ────────────────────────────────────────
  // Supabase corta cualquier respuesta REST en un maximo de filas (1000).
  // inventory_snapshots crece con productos x semanas, asi que en locaciones
  // con historial la respuesta llegaba truncada y muchos productos parecian
  // tener solo 1-3 semanas de datos cuando en realidad tenian 6 u 8.
  // Aqui se pagina explicitamente hasta que la nube deje de devolver filas,
  // ordenando por id para que la paginacion sea estable.
  async function fetchAllSnapshotRows(baseUrl) {
    const { key } = getConfig();
    const PAGE_SIZE = 1000;
    const MAX_PAGES = 100; // tope de seguridad
    const out = [];

    for (let page = 0; page < MAX_PAGES; page++) {
      const offset = page * PAGE_SIZE;
      const sep = baseUrl.includes('?') ? '&' : '?';
      const res = await fetch(
        `${baseUrl}${sep}order=id.asc&limit=${PAGE_SIZE}&offset=${offset}`,
        { headers: { apikey: key, Authorization: `Bearer ${key}` } }
      );
      const rows = await res.json();
      if (!Array.isArray(rows)) break;

      out.push(...rows);
      if (rows.length < PAGE_SIZE) break; // pagina incompleta = ya no hay mas
    }

    return out;
  }

  // Allow overriding the week start date from outside
  let _weekStartOverride = null;
  function getEffectiveWeekStart() {
    return _weekStartOverride || getWeekStart();
  }
  function setWeekStartOverride(dateStr) {
    _weekStartOverride = dateStr || null;
  }

  // ─── saveSnapshot ────────────────────────────────────────────────
  // Called at END of applyPendingImport — opens a new cycle snapshot
  // If a snapshot already exists for this week+item, updates it (no duplicates)
  async function saveSnapshot(master) {
    try {
      const { url, key } = getConfig();
      const locationId = await fetchLocationId();
      const weekStart = getEffectiveWeekStart();

      // Fetch existing snapshots for this week
      const existingRes = await fetch(
        `${url}/rest/v1/inventory_snapshots?location_id=eq.${locationId}&week_start=eq.${weekStart}&select=id,item_name,code`,
        { headers: { apikey: key, Authorization: `Bearer ${key}` } }
      );
      const existing = await existingRes.json();
      const existingMap = new Map();
      for (const r of existing || []) {
        existingMap.set(`${r.item_name}||${r.code || ''}`, r.id);
      }

      // Build upsert payload for all items — all rows must have identical keys for PostgREST
      const upsertRows = (master || []).map(r => ({
        location_id: locationId,
        week_start: weekStart,
        item_name: r.item || '',
        code: r.code || '',
        vendor: r.vendor || '',
        on_hand_start: dec2(r.onHand),
        suggested_at_time: Number(r.suggested || 0),
        ordered: null,
        on_hand_end: null,
        used: null,
        is_event_week: false
      }));

      // Deduplicate by item_name before upsert
      const seenNames = new Set();
      const dedupedRows = upsertRows.filter(r => {
        if (seenNames.has(r.item_name)) return false;
        seenNames.add(r.item_name);
        return true;
      });

      // Upsert in chunks — constraint on (location_id, week_start, item_name) prevents duplicates
      const chunkSize = 200;
      for (let i = 0; i < dedupedRows.length; i += chunkSize) {
        const chunk = dedupedRows.slice(i, i + chunkSize);
        const res = await fetch(`${url}/rest/v1/inventory_snapshots?on_conflict=location_id,week_start,item_name`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: key,
            Authorization: `Bearer ${key}`,
            Prefer: 'resolution=merge-duplicates'
          },
          body: JSON.stringify(chunk)
        });
        if (!res.ok) { const txt = await res.text(); throw new Error('Error upserting snapshot: ' + txt); }
      }

      console.log('[ParIntelligence] Snapshot upserted:', upsertRows.length, 'items for', weekStart);
    } catch (err) {
      console.warn('[ParIntelligence] saveSnapshot failed:', err);
    }
  }

  // ─── completeSnapshot ─────────────────────────────────────────────
  // Called at START of applyPendingImport — closes previous cycle
  async function completeSnapshot(master) {
    try {
      const { url, key } = getConfig();
      const locationId = await fetchLocationId();
      const weekStart = getEffectiveWeekStart();

      // Find open snapshots (on_hand_end is null) from previous weeks
      const openSnapshots = await fetchAllSnapshotRows(
        `${url}/rest/v1/inventory_snapshots?location_id=eq.${locationId}&on_hand_end=is.null&week_start=neq.${weekStart}&select=id,item_name,code,on_hand_start,ordered,week_start`
      );
      if (!openSnapshots?.length) return;

      // Build lookup from current master onHand
      const onHandMap = new Map();
      for (const r of master || []) {
        const key2 = `${(r.item || '').trim()}||${(r.code || '').trim()}`;
        onHandMap.set(key2, Number(r.onHand || 0));
      }

      // NOTA: aqui existia una deteccion automatica de "semana de evento".
      // Se elimino a proposito. Marcaba producto por producto comparando el
      // uso contra el promedio historico x1.5, pero ese promedio excluia las
      // semanas ya marcadas, asi que se congelaba: una vez que un producto
      // empezaba a marcarse, el punto de referencia nunca subia y TODAS las
      // semanas siguientes se marcaban tambien. Un producto que simplemente
      // vendia mas cada semana terminaba con todo su historial descartado y
      // Pour-IQ nunca se activaba.
      //
      // Ademas chocaba con el modelo real: en Theoretical Usage la semana de
      // evento se marca a mano y aplica a la SEMANA COMPLETA, no a productos
      // sueltos. Esa es ahora la unica forma de marcarlas.
      //
      // Por eso este PATCH ya no escribe is_event_week: cerrar la semana no
      // debe tocar una marca que puso (o no puso) Axel.

      // ── La semana que abarcó un "Skip this week" (Axel, 2026-11-23) ──
      // Esa fila la abrió el conteo de ANTES del salto y la cierra éste:
      // su used son dos semanas de consumo como si fueran una, y subiría
      // los pares. Se deja fuera de Pour·IQ por la misma puerta que las
      // semanas de evento (is_event_week, la que leen todos los cálculos),
      // sólo poniéndola en true: nunca quita una marca puesta a mano (lo de
      // arriba sigue valiendo). Abarca un salto si hay uno vigente después
      // del inicio de su semana (un día de margen: el conteo del domingo
      // abre la semana del lunes). Sin poder leer los saltos, se cierra
      // como siempre.
      const conSalto = new Set();
      const SK = window.BarStockCountSkip;
      if (SK && SK.leer) {
        try {
          const saltos = (await SK.leer(true)).filter(x => x && !x.undone_at)
            .map(x => Date.parse(x.skipped_at)).filter(isFinite);
          for (const ws of new Set(openSnapshots.map(x => x.week_start).filter(Boolean))) {
            const desde = Date.parse(ws + 'T00:00:00Z') - 86400000;
            if (saltos.some(t => t > desde)) conSalto.add(ws);
          }
        } catch (e) { console.warn('[ParIntelligence] saltos:', e && e.message || e); }
      }

      // Patch all open snapshots in parallel
      const patches = [];
      for (const snap of openSnapshots) {
        const k = `${snap.item_name}||${snap.code}`;
        const onHandEnd = onHandMap.has(k) ? onHandMap.get(k) : null;
        if (onHandEnd === null) continue;

        const ordered = Number(snap.ordered || 0);
        const onHandStart = Number(snap.on_hand_start || 0);
        const used = onHandStart + ordered - onHandEnd;

        patches.push(fetch(`${url}/rest/v1/inventory_snapshots?id=eq.${snap.id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            apikey: key,
            Authorization: `Bearer ${key}`,
            Prefer: 'return=minimal'
          },
          body: JSON.stringify(Object.assign({
            on_hand_end: dec2(onHandEnd),
            used: dec2(used)
          }, conSalto.has(snap.week_start) ? { is_event_week: true } : {}))
        }));
      }
      await Promise.all(patches);
      console.log('[ParIntelligence] Snapshots completed:', patches.length, 'items (parallel)');
    } catch (err) {
      console.warn('[ParIntelligence] completeSnapshot failed:', err);
    }
  }


  // ─── El used que vale ─────────────────────────────────────────────
  //
  // Si alguien corrigió el conteo de cierre, la resta buena es la que
  // sale del valor corregido, no la columna `used` tal cual.
  //
  // Hasta ahora esto no se miraba aquí: el lápiz de Usage escribía
  // on_hand_end_adjusted y solo lo aplicaban Usage y Consumption Match,
  // así que el par óptimo, Pour-IQ y la tarjeta de la portada seguían
  // calculando con el número sin corregir. Dos verdades sobre el mismo
  // consumo, y ninguna forma de saber cuál estabas mirando.
  //
  // Las correcciones nuevas ya reescriben `used`, así que esto no haría
  // falta para ellas; sigue aquí por las viejas, hechas antes de que esa
  // propagación existiera.
  // ── Un consumo negativo no significa nada ────────────────────────────
  //
  // used = lo que habia + lo que entro − lo que queda. Si al final hay
  // MAS de lo que debia, la resta sale negativa: pasa con una entrega que
  // nadie registro como orden, o con un traslado desde otra barra.
  //
  // El numero se guarda tal cual en el snapshot, que es lo honesto: esa
  // discrepancia existio y esconderla seria perder la pista. Pero no
  // puede entrar en el PROMEDIO del par, porque nadie des-bebe: una
  // semana de −5 tira la media hacia abajo y la semana siguiente se pide
  // de menos.
  //
  // count-insight ya lo acotaba con Math.max(0, ...) para sus avisos.
  // Aqui no, y aqui es donde se decide cuanto comprar.
  function usedParaPromedio(r) { return Math.max(0, usedOf(r)); }

  // ── Dos decimales, y no doce ─────────────────────────────────────────
  //
  // El on hand sale de dividir mililitros entre el tamaño de la botella,
  // asi que arrastra toda la cola binaria: 12.345857864. Dos decimales
  // son el 1% de una botella —unos 7 ml en una de 750— y el deslizador
  // no se lee con esa precision ni de lejos. Lo demas es ruido que
  // ensucia cada pantalla donde aparece.
  function dec2(n) { return Math.round((Number(n) || 0) * 100) / 100; }

  // ── El promedio pondera lo reciente ──────────────────────────────────
  //
  // Antes era la media de TODAS las semanas con el mismo peso, y por eso
  // un producto que despegaba tardaba meses en reflejarse: diez semanas
  // de 0.5 pesaban mas que dos de 6. El Casa Noble marcaba 0.5/sem con
  // cinco botellas semanales saliendo por la puerta.
  //
  // ALPHA sale de medirlo, no de elegirlo a ojo. En el historial real de
  // The Crown —87 productos, 1021 semanas, tools/backtest-par.js— se
  // probaron la media de siempre, ventanas de 4 y 8 semanas, y alfas de
  // 0.2 a 0.5. Resultado por tipo de producto, en quiebres:
  //
  //                      despega    estable    se apaga
  //     media de todo     16.8%      9.7%       6.3%
  //     ultimas 4         15.5%     13.1%       8.9%   ← la peor
  //     ewma 0.2          14.2%      9.4%       4.1%
  //     ewma 0.3          12.9%      9.4%       4.8%   ← esta
  //     ewma 0.5          10.3%      9.7%       6.6%
  //
  // 0.3 gana a la media de siempre en los TRES grupos. Los alfas altos
  // son mejores en lo que despega pero peores en todo lo demas, y los
  // bajos al reves; 0.3 es donde deja de haber que elegir.
  //
  // La ventana de 4 semanas, que era la idea intuitiva, resulto peor que
  // no hacer nada: 126 quiebres contra 101.
  const ALPHA = 0.3;

  // ── El orden importa, y casi se me pasa ──────────────────────────────
  //
  // fetchAllSnapshotRows pide `order=id.asc`, y el id es un UUID: o sea
  // orden ALEATORIO. Para una media plana da igual. Para una ponderada
  // es todo — con las semanas desordenadas, "la mas reciente" seria una
  // cualquiera y el ponderado no significaria nada.
  //
  // No daria ningun error. Solo numeros plausibles y sin sentido, que es
  // exactamente la clase de fallo que este proyecto ya conoce.
  //
  // Devuelve media y desviacion con el MISMO peso. Si solo se ponderara
  // la media, las dos mitades de la formula del par —avg x 1.35 contra
  // avg + 1.28 desviaciones— hablarian de epocas distintas.
  function ewmaStats(weekMap) {
    const semanas = Array.from(weekMap.keys()).sort();   // por fecha, no por id
    if (!semanas.length) return { avg: 0, stdDev: 0, n: 0 };

    let m = weekMap.get(semanas[0]), v = 0;
    for (let i = 1; i < semanas.length; i++) {
      const x = weekMap.get(semanas[i]);
      const d = x - m;
      m = ALPHA * x + (1 - ALPHA) * m;
      v = ALPHA * d * d + (1 - ALPHA) * v;
    }
    return { avg: m, stdDev: Math.sqrt(v), n: semanas.length };
  }

  // ── Lo que cuenta de cada semana (uso-limpio.js, 2026-12-26) ─────────
  //
  // Sin lo que se llevaron las fiestas y sin las semanas muy altas que no
  // se han repetido. El promedio, la variación y el par salen de aquí, así
  // que Pour·IQ, la ficha, Edit, el correo, la orden, Running out y los
  // avisos usan el mismo. Sin el módulo, las semanas tal cual.
  function loQueCuenta(weekMap, producto) {
    const L = window.BarStockUsoLimpio;
    return L && L.limpiar ? L.limpiar(weekMap, { producto }) : { semanas: weekMap, notas: [] };
  }
  const prepararLimpio = () => {
    const L = window.BarStockUsoLimpio;
    return L && L.preparar ? L.preparar().catch(() => 0) : Promise.resolve(0);
  };

  function usedOf(r) {
    const adj = r.on_hand_end_adjusted;
    if (adj !== null && adj !== undefined && r.on_hand_start !== null && r.on_hand_start !== undefined) {
      return Number(r.on_hand_start || 0) + Number(r.ordered || 0) - Number(adj);
    }
    return Number(r.used || 0);
  }

  // ─── runCycle ─────────────────────────────────────────────────────
  // Single entry point called from applyPendingImport
  // 1. completeSnapshot (close previous cycle)
  // 2. saveSnapshot (open new cycle)
  async function runCycle(master) {
    await completeSnapshot(master);
    await saveSnapshot(master);
  }


  // ─── A qué fila va lo pedido ──────────────────────────────────────
  //
  // A la de la semana de la orden. Pero esa fila la abre un conteo, y si
  // esa semana no se contó (Axel, 2026-11-22: "¿qué pasa cuando una
  // locación NO PUEDE HACER SU CONTEO?") no existe. Antes la suma se
  // tiraba sin aviso, y la fila que seguía abierta —la del último conteo,
  // la que cierra el siguiente con inicio + pedido − final— salía con el
  // used de menos justo lo pedido.
  //
  // Sin fila de su semana, va a la fila ABIERTA más reciente de antes:
  // es la que cerrará el próximo conteo, así que ahí esas botellas entran
  // en la resta. Nunca a una cerrada: su used ya está calculado, y cambiar
  // su pedido sin rehacerlo dejaría las dos columnas diciendo cosas
  // distintas. Sumar y restar (borrar o reabrir la orden) pasan por aquí,
  // así que restan de la misma fila a la que se sumó.
  async function filaDelPedido(locationId, weekStart, itemName, code) {
    const { url, key } = getConfig();
    const h = { headers: { apikey: key, Authorization: `Bearer ${key}` } };
    let base = `${url}/rest/v1/inventory_snapshots?location_id=eq.${locationId}&item_name=eq.${encodeURIComponent(itemName)}`;
    if (code) base += `&code=eq.${encodeURIComponent(code)}`;
    const suya = await (await fetch(`${base}&week_start=eq.${weekStart}&select=id,ordered,used,on_hand_end`, h)).json();
    if (Array.isArray(suya) && suya.length) return suya[0];
    const abierta = await (await fetch(
      `${base}&week_start=lt.${weekStart}&on_hand_end=is.null&order=week_start.desc&limit=1&select=id,ordered,used,on_hand_end`, h)).json();
    return Array.isArray(abierta) && abierta.length ? abierta[0] : null;
  }


  // ─── Lo comprado en la tienda (Axel, 2026-12-11) ──────────────────
  //
  // Una orden rápida (lo que se compra en LOOP o en otra tienda) antes NO
  // sumaba a lo pedido de su semana, y used = inicio + pedido − final le
  // quitaba justo eso al consumo: en Crown, el Woodford salía a 0.35–0.95
  // a la semana cuando se iban 1.3–2.9, y el Blanton's llegó a −1. Ahora
  // suma como cualquier pedido, a la semana en que se compró (la fecha de
  // la orden rápida, que puede ser de días antes).
  //
  // Si esa semana ya está cerrada (se compró el sábado y se registra el
  // martes, después del conteo), su used también sube lo mismo: es lo que
  // hace un traspaso (transfers.js, ajustarSemana) y lo que habría dado
  // la resta con la compra dentro.
  //
  // Los traspasos (vendor 'TRANSFER') no pasan por aquí: ellos mismos
  // ajustan su semana. Y una orden rápida de antes de este cambio nunca
  // sumó, así que al borrarla tampoco se resta (antes se restaba de más).
  const redondo = (n) => Math.round(n * 100) / 100;
  const TIENDA_DESDE = Date.parse('2026-12-11T16:51:00Z');   // cuando se publicó (2026-12-11)
  const esDeTienda = (o) => !!(o && (o.quickOrder || o.is_quick)) && String(o.vendor || '').toUpperCase() !== 'TRANSFER';
  function sumaTienda(o) {
    if (!esDeTienda(o)) return null;                 // no es de tienda: lo de siempre
    const t = Date.parse(o.createdAt || o.date || '');
    return isNaN(t) || t >= TIENDA_DESDE;            // ¿sumó al crearla?
  }

  // ─── updateSnapshotOrdered ────────────────────────────────────────
  // Called after a vendor order is placed — adds ordered qty to snapshot.
  // opts.tienda: una compra en la tienda, a la semana de opts.cuando.
  async function updateSnapshotOrdered(rows, opts) {
    const tienda = !!(opts && opts.tienda);
    try {
      const { url, key } = getConfig();
      const locationId = await fetchLocationId();
      const cuando = tienda && opts.cuando ? new Date(opts.cuando) : null;
      const weekStart = cuando && !isNaN(cuando) && window.BarStockWeek
        ? window.BarStockWeek.cycleWeekKey(cuando) : getEffectiveWeekStart();

      for (const row of rows || []) {
        const itemName = (row.item || '').trim();
        const code = (row.code || '').trim();
        const qty = Number(row.finalOrder || 0);
        if (!itemName || qty <= 0) continue;

        const snap = await filaDelPedido(locationId, weekStart, itemName, code);
        if (!snap) continue;
        const currentOrdered = Number(snap.ordered || 0);
        const newOrdered = currentOrdered + qty;
        const cambio = { ordered: newOrdered };
        if (tienda && snap.on_hand_end != null && snap.used != null) cambio.used = redondo(Number(snap.used) + qty);

        await fetch(`${url}/rest/v1/inventory_snapshots?id=eq.${snap.id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            apikey: key,
            Authorization: `Bearer ${key}`,
            Prefer: 'return=minimal'
          },
          body: JSON.stringify(cambio)
        });
      }
      console.log('[ParIntelligence] ordered updated for', rows?.length, 'items' + (tienda ? ' (store run)' : ''));
    } catch (err) {
      console.warn('[ParIntelligence] updateSnapshotOrdered failed:', err);
    }
  }


  // ─── reverseSnapshotOrdered ───────────────────────────────────────
  // Called when an order is deleted or reopened — subtracts ordered qty
  async function reverseSnapshotOrdered(order) {
    // Una compra de tienda de antes de que sumaran: no hay nada que restar.
    const tienda = sumaTienda(order);
    if (tienda === false) return;
    try {
      const { url, key } = getConfig();
      const locationId = await fetchLocationId();

      // La MISMA semana a la que updateSnapshotOrdered escribio. Aqui
      // habia otra formula, la de "a que semana pertenece esta fecha",
      // mientras que al colocar la orden se usaba "que ciclo abre". Las
      // dos coinciden salvo en domingo: una orden puesta un domingo se
      // sumaba a la semana siguiente y al borrarla se restaba de la
      // anterior. La cantidad pedida se quedaba inflada en una semana y
      // en negativo en la otra, y `used` sale de ahi.
      const orderDate = new Date(order.createdAt || order.date || Date.now());
      const weekStart = window.BarStockWeek.cycleWeekKey(orderDate);

      for (const row of order.items || []) {
        const itemName = (row.item || '').trim();
        const code = (row.code || '').trim();
        const qty = Number(row.finalOrder || 0);
        if (!itemName || qty <= 0) continue;

        const snap = await filaDelPedido(locationId, weekStart, itemName, code);
        if (!snap) continue;
        const currentOrdered = Number(snap.ordered || 0);
        const newOrdered = Math.max(0, currentOrdered - qty);
        const cambio = { ordered: newOrdered };
        // Lo mismo que hizo al sumar, al revés: en una semana ya cerrada
        // la compra de tienda también había subido el used.
        if (tienda && snap.on_hand_end != null && snap.used != null) cambio.used = redondo(Number(snap.used) - (currentOrdered - newOrdered));

        await fetch(`${url}/rest/v1/inventory_snapshots?id=eq.${snap.id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            apikey: key,
            Authorization: `Bearer ${key}`,
            Prefer: 'return=minimal'
          },
          body: JSON.stringify(cambio)
        });
      }
      console.log('[ParIntelligence] ordered reversed for order:', order.id);
    } catch (err) {
      console.warn('[ParIntelligence] reverseSnapshotOrdered failed:', err);
    }
  }


  // ─── calculateParOptimal ─────────────────────────────────────────
  // Returns optimal par and avg_used for a single item
  async function calculateParOptimal(locationId, itemName, code) {
    const { url, key } = getConfig();

    let filterUrl = `${url}/rest/v1/inventory_snapshots?location_id=eq.${locationId}&item_name=eq.${encodeURIComponent(itemName)}&is_event_week=eq.false&used=not.is.null&select=used,week_start,on_hand_start,ordered,on_hand_end_adjusted`;
    if (code) filterUrl += `&code=eq.${encodeURIComponent(code)}`;

    const res = await fetch(filterUrl, {
      headers: { apikey: key, Authorization: `Bearer ${key}` }
    });
    const rows = await res.json();
    if (!rows?.length) return null;

    // Deduplicate by week_start — take first occurrence per week
    const byWeek = new Map();
    for (const r of rows) {
      if (!byWeek.has(r.week_start)) byWeek.set(r.week_start, usedParaPromedio(r));
    }
    if (byWeek.size < 4) return { status: 'observing', normalWeeks: byWeek.size };
    await prepararLimpio();
    const { semanas: cuentan } = loQueCuenta(byWeek, itemName);
    const usedValues = Array.from(cuentan.values());

    const { avg: avgUsed } = ewmaStats(cuentan);
    const suggestedOptimal = Math.ceil(avgUsed * 1.35);

    // El historico plano se conserva para poder DECIR cuanto cambio la
    // cosa: "5.5/sem, frente a 0.8 historico" explica el par nuevo mucho
    // mejor que el par nuevo solo.
    const avgHist = usedValues.reduce((a, b) => a + b, 0) / usedValues.length;

    return {
      status: 'active',
      normalWeeks: byWeek.size,
      avgUsed: Math.round(avgUsed * 10) / 10,
      avgHistorical: Math.round(avgHist * 10) / 10,
      suggestedOptimal
    };
  }

  // ─── getPendingAdjustments ────────────────────────────────────────
  // Runs across all master items and returns par adjustment per item
  async function getPendingAdjustments(master) {
    try {
      const locationId = await fetchLocationId();
      const results = new Map();
      const fiestasListas = prepararLimpio();

      // Batch fetch all normal snapshots for this location (paginado: ver
      // fetchAllSnapshotRows — sin esto la respuesta se corta en 1000 filas
      // y los productos aparecen con menos semanas de las que realmente tienen)
      const { url, key } = getConfig();
      // on_hand_end se trae para detectar quiebres: una semana que cerro en
      // cero es una semana en la que te quedaste sin producto.
      const allRows = await fetchAllSnapshotRows(
        `${url}/rest/v1/inventory_snapshots?location_id=eq.${locationId}&is_event_week=eq.false&used=not.is.null&select=id,item_name,code,used,week_start,on_hand_end,on_hand_start,ordered,on_hand_end_adjusted`
      );

      // Group by item
      const byItem = new Map();
      const stockoutsByItem = new Map();
      for (const r of allRows || []) {
        const k = `${r.item_name}||${r.code || ''}`;
        if (!byItem.has(k)) byItem.set(k, new Map());
        const weekMap = byItem.get(k);
        if (!weekMap.has(r.week_start)) weekMap.set(r.week_start, usedParaPromedio(r));

        // El quiebre se mide contra el cierre CORREGIDO: una semana que
        // parecia haber acabado en cero puede no haberlo hecho, y contarla
        // como quiebre infla el par optimo hasta un 30%.
        const endReal = (r.on_hand_end_adjusted !== null && r.on_hand_end_adjusted !== undefined)
          ? Number(r.on_hand_end_adjusted)
          : (r.on_hand_end !== null ? Number(r.on_hand_end) : null);
        if (endReal !== null && endReal <= 0) {
          if (!stockoutsByItem.has(k)) stockoutsByItem.set(k, new Set());
          stockoutsByItem.get(k).add(r.week_start);
        }
      }

      // ── Ventas reales, para comparar contra el uso ──────────────────
      // Si consistentemente USAS mas de lo que VENDES, ahi hay servicio de
      // mas, merma o robo. El dato ya existe en theoretical_sales pero
      // nunca se habia cruzado con las decisiones de par.
      const salesRows = await fetchAllSnapshotRows(
        `${url}/rest/v1/theoretical_sales?location_id=eq.${locationId}&select=id,item_name,sold,week_start`
      );
      const soldByName = new Map();
      for (const r of salesRows || []) {
        const n = String(r.item_name || '').trim().toUpperCase();
        if (!n) continue;
        if (!soldByName.has(n)) soldByName.set(n, new Map());
        soldByName.get(n).set(r.week_start, Number(r.sold || 0));
      }

      // Build ordered map per item per week (paginado por el mismo motivo)
      const orderedRows = await fetchAllSnapshotRows(
        `${url}/rest/v1/inventory_snapshots?location_id=eq.${locationId}&is_event_week=eq.false&ordered=not.is.null&select=id,item_name,code,ordered,week_start`
      );
      const orderedByItem = new Map();
      for (const r of orderedRows || []) {
        const k = `${r.item_name}||${r.code || ''}`;
        if (!orderedByItem.has(k)) orderedByItem.set(k, new Map());
        orderedByItem.get(k).set(r.week_start, Number(r.ordered || 0));
      }

      await fiestasListas;

      // Calculate adjustment per master item
      for (const row of master || []) {
        const k = `${row.item}||${row.code || ''}`;
        const weekMap = byItem.get(k);
        const orderedMap = orderedByItem.get(k);

        if (!weekMap || weekMap.size < 4) {
          results.set(k, { status: 'observing', normalWeeks: weekMap?.size || 0 });
          continue;
        }

        // Never ordered detection — suggested > 0 but ordered = 0 in all available weeks
        const current = Number(row.suggested || 0);
        if (current > 0 && orderedMap) {
          const orderedValues = Array.from(orderedMap.values());
          const totalOrdered = orderedValues.reduce((a, b) => a + b, 0);
          if (orderedValues.length >= 4 && totalOrdered === 0) {
            results.set(k, {
              status: 'never_ordered',
              normalWeeks: weekMap.size,
              currentSuggested: current
            });
            continue;
          }
        }

        // Lo que cuenta: sin fiestas ni semanas altas sueltas. `weekMap`
        // sigue siendo lo usado de verdad (la comparación con lo vendido y
        // la de una semana con otra van con él).
        const { semanas: cuentan, notas } = loQueCuenta(weekMap, row.item);
        const usedValues = Array.from(cuentan.values());

        // ── Que tan predecible es este producto ──────────────────────
        // Dos articulos pueden promediar 5 y comportarse distinto: uno
        // vende 5,5,5,5 y otro 1,9,2,8. El segundo te deja tirado en las
        // semanas altas si le pones el mismo par. La desviacion mide eso.
        //
        // Las dos salen ponderadas y del mismo sitio, para que no midan
        // epocas distintas.
        const { avg: avgUsed, stdDev } = ewmaStats(cuentan);

        // La media plana se guarda como contexto, no como alternativa:
        // es lo que permite decir "subio de 0.8 a 5.5" en vez de soltar
        // dos numeros y que alguien decida.
        const avgHistorical = usedValues.reduce((a, b) => a + b, 0) / usedValues.length;
        // Coeficiente de variacion: desviacion relativa al promedio, para
        // poder comparar un producto de 0.5/sem con uno de 20/sem.
        const cv = avgUsed > 0 ? stdDev / avgUsed : 0;

        const stockoutWeeks = stockoutsByItem.get(k)?.size || 0;

        // ── Par optimo ───────────────────────────────────────────────
        // Base: la formula de siempre, avg x 1.35.
        // Colchon de seguridad: avg + 1.28 desviaciones cubre ~90% de las
        // semanas. Se toma el MAYOR de los dos, nunca el menor, para que
        // esto solo pueda subir el par de lo erratico y jamas recortar el
        // de lo estable. Asi no puede causar quiebres nuevos.
        const basePar = avgUsed * 1.35;
        const safetyPar = avgUsed + (1.28 * stdDev);
        let optimalRaw = Math.max(basePar, safetyPar);

        // Si el producto YA se acabo en semanas pasadas, el promedio esta
        // sesgado hacia abajo: no puedes vender lo que no tienes. El uso
        // registrado es menor que la demanda real, asi que se compensa.
        if (stockoutWeeks > 0) {
          optimalRaw *= (1 + Math.min(0.30, stockoutWeeks * 0.08));
        }

        const suggestedOptimal = Math.ceil(optimalRaw);
        const delta = current - suggestedOptimal;

        // ── Uso contra venta ─────────────────────────────────────────
        // Solo cuenta las semanas donde hay dato de ventas Y de uso.
        const soldMap = soldByName.get(String(row.item || '').trim().toUpperCase());
        let usedTotal = 0, soldTotal = 0, matchedWeeks = 0;
        if (soldMap) {
          for (const [wk, usedVal] of weekMap) {
            if (!soldMap.has(wk)) continue;
            usedTotal += usedVal;
            soldTotal += soldMap.get(wk);
            matchedWeeks++;
          }
        }
        // Cuanto se fue sin venderse, en porcentaje. Se pide un minimo de
        // 3 semanas y algo de volumen para no gritar por ruido.
        const shrinkPct = (matchedWeeks >= 3 && usedTotal > 2 && soldTotal >= 0)
          ? ((usedTotal - soldTotal) / usedTotal)
          : null;

        // El paso de esta semana, con signo (par-paso.js, la única regla).
        const PP = window.BarStockParPaso;
        const adjustment = PP ? PP.ajuste(current, suggestedOptimal) : 0;

        // Week-over-week trend — compare last two closed weeks
        let trendDelta = null;
        if (weekMap.size >= 2) {
          const sortedWeeks = Array.from(weekMap.keys()).sort();
          const lastWeek  = weekMap.get(sortedWeeks[sortedWeeks.length - 1]);
          const prevWeek  = weekMap.get(sortedWeeks[sortedWeeks.length - 2]);
          trendDelta = Math.round((lastWeek - prevWeek) * 10) / 10;
        }

        results.set(k, {
          status: 'active',
          normalWeeks: weekMap.size,
          avgUsed: Math.round(avgUsed * 10) / 10,
          avgHistorical: Math.round(avgHistorical * 10) / 10,
          suggestedOptimal,
          currentSuggested: current,
          delta,
          adjustment,
          trendDelta,
          // Las semanas que no contaron enteras, y por qué (uso-limpio).
          limpio: notas,
          // Señales nuevas
          stdDev: Math.round(stdDev * 10) / 10,
          cv: Math.round(cv * 100) / 100,
          // Erratico a partir de 60% de variacion relativa: por debajo de
          // eso el promedio predice razonablemente bien.
          // El piso de 1/semana evita marcar como "erratico" un producto
          // que simplemente casi no se vende: 0,1,0,0,1,0 da 141% de
          // variacion pero no hay nada que gestionar ahi.
          erratic: cv >= 0.6 && avgUsed >= 1,
          stockoutWeeks,
          // El colchon de seguridad mando sobre la formula base
          safetyDriven: safetyPar > basePar,
          shrinkPct: shrinkPct !== null ? Math.round(shrinkPct * 100) / 100 : null,
          shrinkWeeks: matchedWeeks
        });
      }

      return results;
    } catch (err) {
      console.warn('[ParIntelligence] getPendingAdjustments failed:', err);
      return new Map();
    }
  }


  // ─── updateSnapshotOnHand ─────────────────────────────────────────
  // Called when user manually edits onHand — corrects:
  // 1. on_hand_start of current week snapshot
  // 2. on_hand_end of previous week snapshot (and recalculates used)
  async function updateSnapshotOnHand(itemName, code, newOnHand) {
    try {
      const { url, key } = getConfig();
      const locationId = await fetchLocationId();
      const weekStart = getEffectiveWeekStart();
      const val = Number(newOnHand || 0);

      // 1. Update on_hand_start of current week
      let currentUrl = `${url}/rest/v1/inventory_snapshots?location_id=eq.${locationId}&week_start=eq.${weekStart}&item_name=eq.${encodeURIComponent(itemName)}`;
      if (code) currentUrl += `&code=eq.${encodeURIComponent(code)}`;
      currentUrl += '&select=id';
      const currentRes = await fetch(currentUrl, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
      const currentSnaps = await currentRes.json();
      if (currentSnaps?.length) {
        await fetch(`${url}/rest/v1/inventory_snapshots?id=eq.${currentSnaps[0].id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}`, Prefer: 'return=minimal' },
          body: JSON.stringify({ on_hand_start: val })
        });
      }

      // 2. Update on_hand_end of previous week (week_start < current, on_hand_end not null)
      let prevUrl = `${url}/rest/v1/inventory_snapshots?location_id=eq.${locationId}&week_start=lt.${weekStart}&item_name=eq.${encodeURIComponent(itemName)}&on_hand_end=not.is.null&select=id,on_hand_start,ordered&order=week_start.desc&limit=1`;
      if (code) prevUrl += `&code=eq.${encodeURIComponent(code)}`;
      const prevRes = await fetch(prevUrl, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
      const prevSnaps = await prevRes.json();
      if (prevSnaps?.length) {
        const prev = prevSnaps[0];
        const ordered = Number(prev.ordered || 0);
        const onHandStart = Number(prev.on_hand_start || 0);
        const newUsed = onHandStart + ordered - val;
        await fetch(`${url}/rest/v1/inventory_snapshots?id=eq.${prev.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}`, Prefer: 'return=minimal' },
          body: JSON.stringify({ on_hand_end: val, used: newUsed })
        });
      }

      console.log('[ParIntelligence] onHand correction applied for:', itemName, val);
    } catch (err) {
      console.warn('[ParIntelligence] updateSnapshotOnHand failed:', err);
    }
  }

  window.BarStockParIntelligence = {
    // Faltaba, y dos modulos la llamaban: count-insight para leer el
    // historial y count-finish para saber si el ciclo ya habia corrido.
    // Los dos envolvian la llamada en try/catch, asi que el TypeError se
    // tragaba en silencio y cada uno se degradaba de una forma distinta
    // —y ninguna ruidosa— durante semanas.
    fetchLocationId,
    runCycle,
    saveSnapshot,
    completeSnapshot,
    updateSnapshotOrdered,
    reverseSnapshotOrdered,
    calculateParOptimal,
    // Lo exporta para que count-insight calcule "lo normal" con la MISMA
    // definicion que el par. Teniamos dos: aqui ponderado, alla mediana.
    ewmaStats,
    getPendingAdjustments,
    updateSnapshotOnHand,
    setWeekStartOverride,
    getEffectiveWeekStart
  };

})();
