(() => {
  if (window.BarStockToastUsage) return;

  // ── Lo vendido en Toast desde el conteo, en botellas ─────────────────
  //
  // El motor del "deberías tener" (Axel, 2026-11-08): contado + lo que
  // llegó − lo vendido en Toast desde el conteo. Este módulo hace la
  // última parte y nada más: de las ventas guardadas (toast_sales, que
  // carga sola la tarea de Vercel) a botellas por producto. NO escribe
  // nada: on_hand es lo que alguien contó y sólo lo escribe un conteo.
  //
  // De una venta a botellas, en este orden:
  //   1. El artículo tiene emparejamiento (toast_item_links): el vino y
  //      el licor solo. Su pour; vacío es una botella entera (el vino
  //      por botella). Si es licor y la venta trae un modificador con
  //      receta (Martini, Cosmo, Manhattan, Old Fashioned), manda la
  //      receta: un Martini de Grey Goose son 2.5 de Grey Goose y 0.5 de
  //      vermouth, no el 3 del UP/RX.
  //   2. Si no, una receta de cóctel por el nombre de Toast ("Golden
  //      Vesper", "HH Cosmopolitan"), con sus líneas según los
  //      modificadores de la venta ("Dirty", "Creamy").
  //   3. Si no, no se convierte, y se DICE: va a `sinConvertir` con el
  //      motivo. Una venta que se pierde en silencio haría que el
  //      estimado pareciera exacto sin serlo.
  //
  // ── Desde cuándo ─────────────────────────────────────────────────────
  //
  // Desde el último conteo: lo más reciente entre la apertura del ciclo
  // (locations.weekly_reset_at, el "Cycle open · Nov 8") y el cierre del
  // último conteo (count_sessions.finished_at, que también apunta los
  // recuentos). Axel, 2026-11-11: "el conteo se hace poco antes de cerrar,
  // a veces después de cerrar". Por eso el día del conteo NO se descuenta:
  // lo vendido ese día ya no estaba en la estantería al contar. Se cuenta
  // desde el día de negocio siguiente. Un conteo pasada la medianoche
  // sigue siendo del día que cerró: el día de negocio cambia a las 4 de
  // la mañana (CORTE_H), no a las 12. Lo poco que se venda después de
  // contar ese día se pierde, y el estimado queda apenas por encima.
  //
  // Durante un conteo activo no se calcula nada: se enseña lo contado
  // (Axel, 2026-11-08).

  const ML_POR_OZ = 29.5735;
  // La misma regla que count-finish.js al pasar mililitros a botellas: un
  // producto sin tamaño es de 750. Dos reglas distintas darían dos
  // números distintos para la misma botella.
  const ML_SIN_TAMANO = 750;
  const CORTE_H = 4;

  const L = () => window.BarStockToastLinks;
  const norm = (t) => L() ? L().norm(t) : String(t || '').toLowerCase().trim();
  const bajo = (t) => String(t || '').trim().toLowerCase();

  // El día de negocio de un instante, en Nueva York.
  let _fmtDia = null;
  function diaDeNegocio(instante) {
    const t = new Date(instante).getTime() - CORTE_H * 3600e3;
    // Uno para todas las llamadas (2026-12-10): el LIVE pregunta el día
    // de cada venta y de cada llegada, y construir el formateador con
    // zona horaria en cada una es lo caro.
    if (!_fmtDia) _fmtDia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York',
      year: 'numeric', month: '2-digit', day: '2-digit' });
    return _fmtDia.format(new Date(t));
  }

  // ── Qué parte de un día se había vendido a una hora ──────────────────
  //
  // Con lo vendido por hora de ESE día (toast_sales_days.hours.q, de toda
  // la barra, migración 041): lo vendido antes de `instante` entre lo
  // vendido en todo el día. Las horas se ordenan desde el corte (4 AM),
  // así que la madrugada va al final del día y no al principio. null si
  // el día no tiene horas o no vendió nada: no se sabe. La usan el
  // reparto del día del conteo (ventasEntre) y el ritmo de hoy
  // (run-out.fraccionDelDia), la misma cuenta en un solo sitio.
  function horaMinNY(iso) {
    const t = new Date(iso);
    if (isNaN(t.getTime())) return null;
    const p = {};
    for (const x of new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23',
      hour: '2-digit', minute: '2-digit' }).formatToParts(t)) p[x.type] = x.value;
    return { h: Number(p.hour) % 24, m: Number(p.minute) };
  }
  function fraccionDia(q, instante) {
    if (!Array.isArray(q)) return null;
    const hm = instante ? horaMinNY(instante) : null;
    if (!hm) return null;
    const orden = (h) => (h - CORTE_H + 24) % 24;
    const pos = orden(hm.h);
    let total = 0, antes = 0;
    for (let h = 0; h < 24; h++) {
      const x = Number(q[h]) || 0;
      total += x;
      if (orden(h) < pos) antes += x;
    }
    if (!(total > 0)) return null;
    antes += (Number(q[hm.h]) || 0) * hm.m / 60;
    return Math.min(1, antes / total);
  }

  // ¿Cuenta esta línea de receta con estos modificadores?
  function vale(l, mods) {
    if (l.soloCon && !mods.has(bajo(l.soloCon))) return false;
    if ((l.sinCon || []).some(m => mods.has(bajo(m)))) return false;
    return true;
  }

  // ── El cálculo, sin red ──────────────────────────────────────────────
  //
  // ventas:   [{ business_date, toast_item_guid, toast_item_name, mods, quantity }]
  // enlaces:  [{ toast_item_guid, item_name, pour_oz, status, kind, toast_group }]
  // recetas:  las de BarStockToastRecipes.recetas()
  // tamanos:  { producto: ml }
  // pourDe:   (grupo de Toast) → onzas, o undefined. Las de la locación
  //           (toast-pours.js). Sin ella, el pour_oz guardado al emparejar.
  // casaDe:   (tipo: 'tequila'…) → la botella de la casa de la locación, o
  //           null (toast-house.js). Sin ella, sólo la de cada receta.
  // detalle:  opcional, (producto, de, botellas) por cada suma, con `de`
  //           = { receta, linea, q } o { enlace, oz, q }: de qué línea o
  //           de qué pour salió. Lo usa Counts para enseñar en qué recetas
  //           va una botella (pour-tries.js, Axel 2026-12-21). No cambia
  //           el resultado: sin él, todo igual que antes.
  function calcular(ventas, enlaces, recetas, tamanos, pourDe, casaDe, detalle) {
    const porGuid = new Map((enlaces || []).map(e => [e.toast_item_guid, e]));
    const cocteles = new Map(), mods = new Map();
    // Cada receta por su nombre de Toast y por los de "Same as…" (also):
    // el mismo trago vendido con otro nombre gasta lo mismo.
    for (const R of recetas || []) {
      const m = R.tipo === 'modifier' ? mods : cocteles;
      m.set(norm(R.nombre), R);
      for (const a of R.tambien || []) m.set(norm(a), R);
    }

    const productos = new Map();
    const sinConvertir = new Map();
    const ml = (p) => Number((tamanos || {})[p]) || ML_SIN_TAMANO;

    // `cat` es la categoría de venta de la fila, tal cual la dice Toast
    // (Liquor, Wine…). catPorDia la guarda por día para partir las
    // botellas en licor y vino (el correo de la mañana, toast-sales.js);
    // quién es licor y quién vino se decide allí, en un solo sitio. Una
    // fila sin categoría no se apunta en ninguna: no se le inventa una.
    const sumar = (producto, fecha, botellas, de, cat, info) => {
      if (detalle && info) detalle(producto, info, botellas);
      if (!productos.has(producto)) productos.set(producto, { producto, botellas: 0, porDia: {}, de: {}, catPorDia: {} });
      const P = productos.get(producto);
      P.botellas += botellas;
      P.porDia[fecha] = (P.porDia[fecha] || 0) + botellas;
      P.de[de] = (P.de[de] || 0) + botellas;
      if (cat) {
        const c = P.catPorDia[fecha] || (P.catPorDia[fecha] = {});
        c[cat] = (c[cat] || 0) + botellas;
      }
    };
    const perder = (nombre, motivo, q) => {
      const k = nombre + '|' + motivo;
      if (!sinConvertir.has(k)) sinConvertir.set(k, { nombre, motivo, unidades: 0 });
      sinConvertir.get(k).unidades += q;
    };
    const aplicar = (R, v, q, eleccion) => {
      const m = new Set(String(v.mods || '').split(' · ').map(bajo).filter(Boolean));
      for (const l of R.lineas) {
        if (!vale(l, m)) continue;
        // El licor del cliente: el que dice Toast (la marca del licor con
        // su modificador); si no dice ninguno, la botella que la receta le
        // puso a esa línea, y si no, la de la casa de su tipo (Axel,
        // 2026-12-08, cambio 1, las dos opciones). Sin ninguna, no se
        // inventa: se dice.
        const p = l.eleccion ? (eleccion || l.producto || (casaDe && l.tipo ? casaDe(l.tipo) : null)) : l.producto;
        if (!p) {
          perder(v.toast_item_name, l.eleccion ? 'No house bottle for "' + l.etiqueta + '" in ' + R.nombre
            : 'No bottle chosen for "' + l.etiqueta + '" in ' + R.nombre, q);
          continue;
        }
        sumar(p, v.business_date, q * l.oz * ML_POR_OZ / ml(p), v.toast_item_name, v.sales_category,
          detalle ? { receta: R, linea: l, q, venta: v } : null);
      }
    };

    for (const v of ventas || []) {
      const q = Number(v.quantity) || 0;
      if (!q) continue;
      const e = porGuid.get(v.toast_item_guid);
      if (e && e.status === 'ignored') continue;   // no es del inventario
      if (e && e.status === 'confirmed' && e.item_name) {
        const ms = String(v.mods || '').split(' · ').map(norm).filter(Boolean);
        const R = e.kind === 'liquor' ? ms.map(x => mods.get(x)).find(Boolean) : null;
        if (R && !R.pendiente) { aplicar(R, v, q, e.item_name); continue; }
        // El licor solo, con el pour de la locación AHORA, por la medida de
        // su grupo de Toast (Axel, 2026-11-13: cambiar una medida
        // recalcula también lo ya emparejado). pour_oz, el que se guardó
        // al emparejar, sólo si la medida no se puede sacar del grupo.
        // Una medida que la locación dejó sin onzas no se cuenta como
        // botella entera: se dice.
        let oz = e.pour_oz == null ? null : Number(e.pour_oz);
        if (e.kind === 'liquor' && pourDe) {
          const g = e.toast_group || v.toast_group;
          const m = g ? pourDe(g) : undefined;
          if (m !== undefined) oz = m;
          else if (oz == null) { perder(v.toast_item_name, 'No pour for its size (' + (g || 'no group') + ')', q); continue; }
        }
        sumar(e.item_name, v.business_date, oz == null ? q : q * oz * ML_POR_OZ / ml(e.item_name), v.toast_item_name, v.sales_category,
          detalle ? { enlace: e, oz, q, venta: v } : null);
        continue;
      }
      const R = cocteles.get(norm(v.toast_item_name));
      if (R) {
        if (R.pendiente || !R.lineas.length) { perder(v.toast_item_name, 'Recipe missing', q); continue; }
        aplicar(R, v, q, null);
        continue;
      }
      perder(v.toast_item_name, v.toast_group ? 'Not matched (' + v.toast_group + ')' : 'Not matched', q);
    }
    const r2 = (n) => Math.round(n * 1000) / 1000;
    return {
      productos: [...productos.values()].map(P => Object.assign(P, { botellas: r2(P.botellas) }))
        .sort((a, b) => b.botellas - a.botellas),
      sinConvertir: [...sinConvertir.values()].sort((a, b) => b.unidades - a.unidades)
    };
  }

  // ── Leer y calcular ──────────────────────────────────────────────────
  const cfg = () => window.BARSTOCK_CONFIG || {};
  const R = () => window.BarStockRest;

  // El instante del último conteo, o null si no se sabe.
  async function ultimoConteo() {
    const C = window.BarStockCycle;
    let ciclo = C && C.load ? await C.load() : null;
    // Un ciclo abierto con "Skip this week" no es un conteo: el LIVE
    // sigue desde el inicio de antes (count-skip.js). Sin seguirlo,
    // volvería a empezar en el salto desde el on hand viejo y se
    // olvidaría de lo vendido en la semana.
    const S = window.BarStockCountSkip;
    if (ciclo && S && S.ancla) {
      try { ciclo = await S.ancla(ciclo); } catch (e) { console.warn('[toast-usage] salto:', e && e.message || e); }
    }
    const filas = await R().leerTodo('count_sessions?location_name=eq.' + encodeURIComponent(cfg().LOCATION_NAME || '') +
      '&select=finished_at&order=finished_at.desc');
    // Sin `limit=1`: leerTodo pone el suyo para paginar, y dos `limit` en
    // la misma petición es pedirle a PostgREST que elija. Son pocas filas
    // (una por conteo) y con order desc la primera es la última.
    const sesion = filas[0] && filas[0].finished_at ? new Date(filas[0].finished_at) : null;
    const t = [ciclo, sesion].filter(d => d && !isNaN(d.getTime())).sort((a, b) => b - a)[0];
    return t || null;
  }

  // ── Los días cerrados se guardan en el teléfono (2026-12-11) ─────────
  //
  // Supabase avisó el 4 de diciembre: la organización (plan Free) pasó
  // su cuota de tráfico de salida, 5 GB al mes, y desde el 4 de enero
  // aplica límites. Casi todo ese tráfico era esta lectura: "cuándo se
  // acaba" (run-out.js) y la tarjeta Toast Sales (toast-sales.js) leen
  // los últimos ~90 días de toast_sales, unos 2.5 MB por locación, cada
  // vez que se abre la app. 126 veces en un día. La sincronización de
  // Toast no es el problema: sólo reescribe un día. Es la app releyendo
  // de Supabase días que ya no cambian.
  //
  // Un día cerrado (`complete` y `closed` en toast_sales_days) no cambia
  // salvo que se vuelva a sincronizar, y toda sincronización le pone un
  // fetched_at nuevo (lib/toast.js, en las dos marcas: la de incompleto
  // y la de completo). Así que se guarda aquí con el fetched_at con que
  // se leyó, y la próxima vez sólo se piden a Supabase:
  //   · los días abiertos (hoy, o el que la carga de la madrugada no
  //     cerró),
  //   · los cerrados cuyo fetched_at ya no es el guardado (se
  //     resincronizaron),
  //   · y cualquier venta de un día sin fila en toast_sales_days: la
  //     petición excluye los días que se tienen (`not.in`), no pide los
  //     que faltan, así que nada que esté en la base se queda fuera.
  // Si se resincroniza un día justo mientras se lee, lo leído queda con
  // el fetched_at viejo y la siguiente vez no coincide: se relee solo.
  //
  // El resultado es la MISMA lista de antes, en el mismo orden (por id,
  // como `order=id.asc`; por eso se pide `id` y se quita al devolver).
  // Lo que se guarda son las filas de la base, no lo calculado: las
  // botellas se siguen calculando con los emparejamientos, pours y
  // recetas de ahora, que es lo que pidió Axel ("cambiar una medida
  // recalcula también lo ya emparejado").
  //
  // Sin almacén (un navegador sin IndexedDB, jsdom en las pruebas) o con
  // cualquier fallo al leerlo o escribirlo, se lee todo de Supabase como
  // antes. El almacén es un ahorro, nunca la fuente: la base sigue
  // siendo el original, y si el teléfono borra lo guardado se vuelve a
  // bajar. Se escribe sólo aquí: nada de esto toca la base ni el
  // inventario.
  const COLUMNAS_VENTA = 'business_date,toast_item_guid,toast_item_name,toast_group,mods,quantity,net,sales_category';
  // Subir este número tira todo lo guardado en todos los teléfonos (si
  // un día hiciera falta cambiar filas de toast_sales a mano sin
  // resincronizar, o las columnas de COLUMNAS_VENTA).
  const ALMACEN_VERSION = 1;
  // Lo guardado de más de 92 días se borra al guardar: "cuándo se acaba"
  // mira 91 y la tarjeta y la pantalla Sales 92, y nada lee más atrás
  // (Axel, 2026-12-11: "solamente necesitamos 90 días"). Si un día algo
  // pide más, lo de antes simplemente se lee de Supabase.
  const DIAS_ALMACEN = 92;
  // IndexedDB en Safari a veces no contesta (modo privado, poco espacio).
  // Esperar más que esto sería peor que leer de Supabase.
  const ALMACEN_MS = 2500;

  const conTiempo = (p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('almacén lento')), ALMACEN_MS))]);
  const esperar = (req) => new Promise((si, no) => { req.onsuccess = () => si(req.result); req.onerror = () => no(req.error); });

  let _db = null;
  function abrirDB() {
    if (_db) return _db;
    _db = conTiempo(new Promise((si, no) => {
      const req = window.indexedDB.open('barstock-toast-ventas', 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('dias')) req.result.createObjectStore('dias', { keyPath: 'k' });
      };
      req.onsuccess = () => si(req.result);
      req.onerror = () => no(req.error);
      req.onblocked = () => no(new Error('almacén bloqueado'));
    }));
    // Si no abrió, la siguiente vez se intenta otra vez en vez de quedarse
    // con el fallo para siempre.
    _db.catch(() => { _db = null; });
    return _db;
  }

  const almacenIDB = {
    // Map de fecha → { fetched_at, filas } de lo guardado para esas fechas.
    leer: (loc, fechas) => conTiempo(abrirDB().then(db => {
      const tx = db.transaction('dias', 'readonly');
      const st = tx.objectStore('dias');
      return Promise.all(fechas.map(f => esperar(st.get(loc + '|' + f)))).then(xs => {
        const m = new Map();
        xs.forEach((x, i) => { if (x && x.v === ALMACEN_VERSION) m.set(fechas[i], { fetched_at: x.fetched_at, filas: x.filas }); });
        return m;
      });
    })),
    // Guarda los días leídos y borra lo de esa locación de antes de `limite`.
    guardar: (loc, entradas, limite) => conTiempo(abrirDB().then(db => new Promise((si, no) => {
      const tx = db.transaction('dias', 'readwrite');
      const st = tx.objectStore('dias');
      for (const e of entradas) st.put({ k: loc + '|' + e.fecha, v: ALMACEN_VERSION, loc, fecha: e.fecha, fetched_at: e.fetched_at, filas: e.filas });
      const cur = st.openCursor();
      cur.onsuccess = () => {
        const c = cur.result;
        if (!c) return;
        const x = c.value;
        if (x && x.loc === loc && (x.fecha < limite || x.v !== ALMACEN_VERSION)) c.delete();
        c.continue();
      };
      tx.oncomplete = () => si();
      tx.onerror = () => no(tx.error);
      tx.onabort = () => no(tx.error || new Error('almacén abortado'));
    }))),
    // Lo que hay guardado, por locación, sin las filas: para Ajustes.
    resumen: () => conTiempo(abrirDB().then(db => new Promise((si, no) => {
      const tx = db.transaction('dias', 'readonly');
      const cur = tx.objectStore('dias').openCursor();
      const por = new Map();
      cur.onsuccess = () => {
        const c = cur.result;
        if (!c) return si(Array.from(por.values()));
        const x = c.value;
        if (x && x.v === ALMACEN_VERSION && x.loc) {
          const r = por.get(x.loc) || { loc: x.loc, dias: 0, desde: x.fecha, hasta: x.fecha, bytes: 0 };
          r.dias++;
          if (x.fecha < r.desde) r.desde = x.fecha;
          if (x.fecha > r.hasta) r.hasta = x.fecha;
          r.bytes += tamanoDe(x.filas);
          por.set(x.loc, r);
        }
        c.continue();
      };
      cur.onerror = () => no(cur.error);
    }))),
    borrar: () => conTiempo(abrirDB().then(db => new Promise((si, no) => {
      const tx = db.transaction('dias', 'readwrite');
      tx.objectStore('dias').clear();
      tx.oncomplete = () => si();
      tx.onerror = () => no(tx.error);
      tx.onabort = () => no(tx.error || new Error('almacén abortado'));
    })))
  };

  // Lo que ocupa un día, más o menos: el texto de sus filas. IndexedDB
  // no dice cuánto ocupa cada cosa, y para "2.4 MB" basta.
  function tamanoDe(filas) {
    try { return JSON.stringify(filas || []).length; } catch (e) { return 0; }
  }

  // Cuándo se habló con Supabase por última vez y cómo se llama cada
  // locación guardada: el almacén se guarda por location_id, y Ajustes
  // enseña el nombre. Sólo en este teléfono, como lo guardado.
  const INFO_LS = 'barstock-toast-ventas-info';
  function infoLeer() {
    try { const x = JSON.parse(window.localStorage.getItem(INFO_LS) || '{}'); return x && typeof x === 'object' ? x : {}; }
    catch (e) { return {}; }
  }
  function infoAnotar(loc) {
    try {
      const x = infoLeer();
      x[loc] = { nombre: String(cfg().LOCATION_NAME || (x[loc] && x[loc].nombre) || ''), revisado: Date.now() };
      window.localStorage.setItem(INFO_LS, JSON.stringify(x));
    } catch (e) { /* sin localStorage: Ajustes sólo no enseña la hora */ }
  }

  // undefined: el de verdad. Las pruebas ponen uno de mentira (o null).
  let _almacenPrueba;
  function almacen() {
    if (_almacenPrueba !== undefined) return _almacenPrueba;
    try { return window.indexedDB ? almacenIDB : null; } catch (e) { return null; }
  }

  // Una lectura a la vez por locación. Al abrir la app, "cuándo se acaba"
  // y la tarjeta Toast Sales piden casi a la vez y con el almacén vacío
  // las dos bajarían los 90 días. En fila, la segunda ya los encuentra
  // guardados y sólo pide lo abierto.
  const _fila = new Map();
  function enFila(loc, fn) {
    const antes = _fila.get(loc) || Promise.resolve();
    const p = antes.then(fn, fn);
    _fila.set(loc, p.then(() => {}, () => {}));
    return p;
  }

  function ventasConGuardadas(A, loc, desde, dias) {
    return enFila(loc, async () => {
      const cerrados = (dias || []).filter(d => d && d.complete && d.closed && d.fetched_at && d.business_date > desde);
      let guardadas = new Map();
      try { guardadas = await A.leer(loc, cerrados.map(d => d.business_date)); }
      catch (e) { console.warn('[toast-usage] almacén (leer):', e && e.message || e); guardadas = new Map(); }
      const usar = cerrados.filter(d => {
        const g = guardadas.get(d.business_date);
        return g && g.fetched_at === d.fetched_at && Array.isArray(g.filas);
      }).map(d => d.business_date);
      const nuevas = await R().leerTodo('toast_sales?location_id=eq.' + loc + '&business_date=gt.' + desde +
        (usar.length ? '&business_date=not.in.(' + usar.join(',') + ')' : '') +
        '&select=id,' + COLUMNAS_VENTA + '&order=id.asc');
      infoAnotar(loc);
      const porDia = new Map();
      for (const f of nuevas) {
        if (!porDia.has(f.business_date)) porDia.set(f.business_date, []);
        porDia.get(f.business_date).push(f);
      }
      const usados = new Set(usar);
      const aGuardar = cerrados.filter(d => !usados.has(d.business_date))
        .map(d => ({ fecha: d.business_date, fetched_at: d.fetched_at, filas: porDia.get(d.business_date) || [] }));
      if (aGuardar.length) {
        const hoy = diaDeNegocio(Date.now());
        const limite = new Date(Date.parse(hoy + 'T12:00:00Z') - DIAS_ALMACEN * 864e5).toISOString().slice(0, 10);
        try { await A.guardar(loc, aGuardar, limite); }
        catch (e) { console.warn('[toast-usage] almacén (guardar):', e && e.message || e); }
      }
      const todas = nuevas.slice();
      for (const f of usar) for (const x of guardadas.get(f).filas) todas.push(x);
      todas.sort((a, b) => Number(a.id) - Number(b.id));
      return todas.map(({ id, ...resto }) => resto);
    });
  }

  // ── Lo vendido en botellas, por producto y por día, desde un día ─────
  //
  // `desde` es un día de negocio 'AAAA-MM-DD' y NO entra (gt): así lo
  // pide el LIVE, para quien el día del conteo no se descuenta. Lo usan
  // el LIVE (desde el conteo) y "cuándo se acaba" (los últimos 90 días),
  // y por eso vive aquí una vez. `dias` son los días que se cargaron:
  // un día sin fila no es un día sin ventas, es un día que no se sabe.
  //
  // ── El tamaño de cada botella sale del inventario: sin él no se suma ──
  //
  // Un trago se vuelve botellas dividiendo sus onzas entre el tamaño de
  // state.master, y lo que no tiene tamaño cuenta como 750 ml. En un
  // teléfono recién estrenado (o la primera vez que abre una locación) no
  // hay inventario guardado: la tarjeta Toast Sales sumaba ANTES de que
  // llegara el de la base, todo salía a 750, y ese número se quedaba media
  // hora (Crown, 14 al 20 dic 2026: 411.7 en vez de 344.1; un vino de
  // 1.5 L cuenta doble). Peor: cerrarPendientes (live-expected.js) guardó
  // así la semana del 15 al 22 nov de Crown, 316 en vez de ~260.
  //
  // Ahora la suma espera al inventario (el aviso inventoryUpdated de la
  // carga de la nube). No añade ninguna lectura: las de Toast salen igual
  // de pronto y sólo espera la cuenta. Si el inventario no llega, no hay
  // número: es mejor "Reading sales" que uno inflado. En el servidor
  // (lib/morning-cron.js) no hay avisos y el inventario ya está puesto.
  const ESPERA_INVENTARIO_MS = 20000;
  const maestro = () => (window.state && window.state.master) || [];
  let _invLeido = false;
  const E = window.BarStockEvents;
  // Una locación sin productos también avisa, y es válida: cuenta como leída.
  if (E && E.on) E.on('inventoryUpdated', (d) => { if (maestro().length || (d && d.source === 'inventory-realtime')) _invLeido = true; });
  function conInventario() {
    if (maestro().length || _invLeido || !E || !E.on) return Promise.resolve();
    return new Promise((si, no) => {
      let quitar = null;
      const t = setTimeout(() => { if (quitar) quitar(); no(new Error('The inventory has not loaded yet.')); }, ESPERA_INVENTARIO_MS);
      quitar = E.on('inventoryUpdated', () => {
        if (!maestro().length && !_invLeido) return;
        clearTimeout(t); quitar(); si();
      });
    });
  }
  function tamanosDe() {
    const t = {};
    for (const r of maestro()) if (r && r.item) t[r.item] = r.bottleSizeMl;
    return t;
  }

  async function ventasDesde(desde) {
    const loc = await window.BarStockInventoryCloud.fetchLocationId();
    const A = almacen();
    const [leidas, enlaces, dias] = await Promise.all([
      // net y sales_category los usa la tarjeta Toast Sales del Home
      // (toast-sales.js): la misma lectura, para no pedir dos veces lo
      // mismo. net es el Net sales de Toast (migración 034).
      // Con almacén en el teléfono, las ventas van DESPUÉS de los días:
      // hacen falta sus fetched_at para saber cuáles ya se tienen.
      A ? null : R().leerTodo('toast_sales?location_id=eq.' + loc + '&business_date=gt.' + desde +
        '&select=' + COLUMNAS_VENTA + '&order=id.asc'),
      R().leerTodo('toast_item_links?location_id=eq.' + loc + '&select=toast_item_guid,item_name,pour_oz,status,kind,toast_group&order=id.asc'),
      R().leerTodo('toast_sales_days?location_id=eq.' + loc + '&business_date=gt.' + desde +
        '&select=business_date,complete,closed,fetched_at,hours&order=business_date.asc')
    ]);
    const ventas = A ? await ventasConGuardadas(A, loc, desde, dias) : leidas;
    const TR = window.BarStockToastRecipes;
    if (TR && (!TR.datos() || TR.datos().estado !== 'listo')) await TR.cargar();
    const recetas = TR ? TR.recetas() : [];
    // Los pours de la locación. Si no se pueden leer (la migración 037 sin
    // correr, un fallo), se sigue con los guardados al emparejar: el LIVE
    // no se queda en blanco por esto.
    const P = window.BarStockToastPours;
    let pourDe = null;
    if (P) {
      try { await P.cargar(); pourDe = (g) => P.ozDe(P.medidaDeGrupo(g)); }
      catch (e) { pourDe = null; }
    }
    const casaDe = await casa();
    // Lo último antes de sumar: los tamaños, con el inventario ya puesto.
    await conInventario();
    const tamanos = tamanosDe();
    // `entrada`: lo mismo que entró al cálculo, para quien quiera volver a
    // pasarlo con `detalle` (pour-tries.js) sin leer otra vez.
    return Object.assign({ desde, dias, ventas, entrada: { enlaces, recetas, tamanos, pourDe, casaDe } },
      calcular(ventas, enlaces, recetas, tamanos, pourDe, casaDe));
  }

  // La misma lectura para dos que la piden seguidos: uso-llegado.js (Pour·IQ,
  // al abrir y en el correo) la hace y run-out.js, que viene detrás, se la
  // lleva (tomarVentas). La siguiente vuelve a leer: nadie ve ventas viejas.
  const COMPARTE_MS = 60 * 1000;
  let _compartida = null;
  const locAbierta = () => (window.BARSTOCK_CONFIG || {}).LOCATION_NAME || '';
  function ventasCompartidas(desde) {
    const p = ventasDesde(desde), x = _compartida = { loc: locAbierta(), desde, en: Date.now(), p };
    p.catch(() => { if (_compartida === x) _compartida = null; });
    return p;
  }
  function tomarVentas(desde) {
    const x = _compartida; _compartida = null;
    return x && x.loc === locAbierta() && x.desde === desde && Date.now() - x.en < COMPARTE_MS ? x.p : null;
  }
  if (window.BarStockEvents && window.BarStockEvents.on) window.BarStockEvents.on('toastSalesUpdated', () => { _compartida = null; });

  // Los licores de la casa de la locación (toast-house.js). Si no se
  // pueden leer (la migración 052 sin correr, un fallo), sólo cuentan las
  // botellas de cada receta, como antes: el LIVE no se queda en blanco.
  async function casa() {
    const Hs = window.BarStockToastHouse;
    if (!Hs) return null;
    try { await Hs.cargar(); return (t) => Hs.botellaDe(t); }
    catch (e) { return null; }
  }

  // ── Lo vendido entre dos instantes (Axel, 2026-11-14) ────────────────
  //
  // "Se cuenta después de las 6 o 7 pm […] sí hay ventas durante el
  // conteo." Toast guarda por día, y el día del conteo se repartía
  // entero a un solo lado: el LIVE nuevo lo dejaba fuera (y empezaba la
  // semana con las botellas vendidas el domingo por la noche de más) y
  // el esperado lo restaba entero (y lo vendido después de contar salía
  // como "More than expected").
  //
  // Ahora cada día de las puntas va por la hora, con su propia curva:
  //   · el día de `desde`, sólo lo vendido DESPUÉS (1 − fracción);
  //   · el día de `hasta`, sólo lo vendido ANTES (fracción);
  //   · los de en medio, enteros; sin `hasta`, hasta hoy.
  // Así cada botella cuenta en un solo ciclo. Un día de punta sin horas
  // va como antes: el de `desde` fuera, el de `hasta` entero. Y un
  // conteo después del cierre da exactamente lo de antes (fracción 1).
  const masDia = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);
  async function ventasEntre(desde, hasta) {
    const dDesde = diaDeNegocio(desde);
    const r = await ventasDesde(masDia(dDesde, -1));
    const horas = new Map((r.dias || []).map(d => [d.business_date, d && d.hours && d.hours.q]));
    const fD = fraccionDia(horas.get(dDesde), desde);
    const dHasta = hasta != null ? diaDeNegocio(hasta) : null;
    const fH = dHasta ? fraccionDia(horas.get(dHasta), hasta) : null;
    const peso = (d) => {
      if (d < dDesde || (dHasta && d > dHasta)) return 0;
      const ini = d === dDesde ? (fD == null ? 1 : fD) : 0;   // lo ya vendido al empezar
      const fin = dHasta && d === dHasta ? (fH == null ? 1 : fH) : 1;
      return Math.max(0, fin - ini);
    };
    const r3 = (n) => Math.round(n * 1000) / 1000;
    const productos = (r.productos || []).map(P => {
      const porDia = {}, catPorDia = {};
      let total = 0;
      for (const [d, b] of Object.entries(P.porDia || {})) {
        const x = (Number(b) || 0) * peso(d);
        if (!(x > 0)) continue;
        porDia[d] = x; total += x;
        const c = (P.catPorDia || {})[d];
        if (c) catPorDia[d] = Object.fromEntries(Object.entries(c).map(([k, v]) => [k, (Number(v) || 0) * peso(d)]));
      }
      // `de` (de qué se vendió) no va por día: se escala con el total.
      const viejo = Number(P.botellas) || 0;
      const de = {};
      for (const [k, b] of Object.entries(P.de || {})) de[k] = viejo > 0 ? b * total / viejo : 0;
      // porDiaBruto: lo vendido cada día SIN partir, para poder partir
      // otro día por otra hora (la verificación de live-stock.js).
      const porDiaBruto = {};
      for (const [d, b] of Object.entries(P.porDia || {})) if (d >= dDesde && (!dHasta || d <= dHasta)) porDiaBruto[d] = Number(b) || 0;
      return Object.assign({}, P, { porDia, porDiaBruto, catPorDia, de, botellas: r3(total) });
    }).filter(P => P.botellas > 0).sort((a, b) => b.botellas - a.botellas);
    return Object.assign({}, r, { desde: dDesde, productos });
  }

  // ── Lo guardado, para Ajustes → Sales on this phone ──────────────────
  //
  // `disponible` es false sin almacén (Safari privado, sin IndexedDB):
  // entonces todo se lee de Supabase, como antes, y no hay nada que borrar.
  async function almacenResumen() {
    const A = almacen();
    if (!A || !A.resumen) return { disponible: false, locaciones: [] };
    const info = infoLeer();
    const filas = await A.resumen();
    const locaciones = (filas || []).map(r => Object.assign({}, r, {
      nombre: (info[r.loc] && info[r.loc].nombre) || '',
      revisado: (info[r.loc] && info[r.loc].revisado) || 0
    }));
    let revisado = 0;
    for (const k of Object.keys(info)) revisado = Math.max(revisado, Number(info[k] && info[k].revisado) || 0);
    return { disponible: true, locaciones, revisado };
  }

  // Borra lo guardado en ESTE teléfono (todas las locaciones). No toca
  // Supabase: la próxima lectura vuelve a bajar los días cerrados. Espera
  // a que termine lo que se esté leyendo, para que no lo guarde detrás.
  async function borrarAlmacen() {
    const A = almacen();
    if (!A || !A.borrar) return false;
    await Promise.all(Array.from(_fila.values()));
    await A.borrar();
    return true;
  }

  async function desdeElConteo() {
    const W = window.BarStockWeeklyCycle;
    if (W && W.estado && W.estado() === 'counting') return { estado: 'contando' };
    const conteo = await ultimoConteo();
    if (!conteo) return { estado: 'sinConteo' };
    const r = await ventasEntre(conteo, null);
    return Object.assign({ estado: 'listo', conteo: conteo.toISOString() }, r);
  }

  window.BarStockToastUsage = { calcular, casa, tamanosDe, ventasDesde, ventasCompartidas, tomarVentas, ventasEntre, fraccionDia, desdeElConteo, ultimoConteo, diaDeNegocio, ML_POR_OZ, ML_SIN_TAMANO, CORTE_H,
    almacenResumen, borrarAlmacen, DIAS_ALMACEN,
    // Para las pruebas: un almacén de mentira (o null, ninguno) en vez de
    // IndexedDB. tools/test-toast-ventas-almacen.js.
    _usarAlmacen: (a) => { _almacenPrueba = a; } };
})();
