(() => {
  if (window.BarStockLive) return;

  // ── El LIVE: lo que debería haber en la estantería ahora ─────────────
  //
  // Axel, 2026-11-11:
  //
  //   LIVE = contado + lo que llegó − lo vendido en Toast desde el conteo
  //
  // Es un número aparte que se calcula al vuelo: NUNCA se escribe en
  // on_hand, que es lo que alguien contó. Vuelve a empezar en cada conteo.
  // Este módulo sólo lee (tools/test-toast-no-toca-conteo.js lo vigila).
  //
  // ── Lo que llegó ─────────────────────────────────────────────────────
  //
  // "Lo ordenado no cambia nunca; cambia cuánto llegó al casar contra la
  // factura." Cuánto llegó de cada pedido lo decide el MISMO reparto que
  // Orders → Sent (order-receipts.js): si los dos lo calcularan por su
  // lado, uno diría "short" y el otro sumaría la botella entera.
  //
  //   · Un pedido cuya llegada (arrives_at, la siguiente entrega de su
  //     proveedor) cae entre el conteo y ahora: hasta que entra su
  //     factura cuenta lo ordenado; desde la factura, lo que dice ella
  //     (corto, nada o de más). Antes de su hora de llegada, nada.
  //   · Un pedido SIN llegada (su proveedor no tenía horario): sólo lo de
  //     su factura, y sólo si se colocó después del conteo (Axel, opción
  //     a: "no cuenta botellas que quizá no están").
  //   · Un pedido que llegó ANTES del conteo ya estaba en la estantería
  //     al contar: no suma, o se contaría dos veces.
  //   · Lo facturado sin pedido —los recibos que ninguna orden reclamó—
  //     también llegó: suma si la factura es de después del día del
  //     conteo.

  const RC = () => window.BarStockOrderReceipts;

  // ── El cálculo, sin red ──────────────────────────────────────────────
  //
  // o = { master, ordenes, repartido, recibos, conteo, diaConteo, ahora, vendido }
  //   master     [{ item, onHand }]
  //   ordenes    las de order-receipts (con arrives_at y created_at)
  //   repartido  Map orden.id → líneas con pedido / recibido
  //   recibos    los de recibosDe(), ya marcados `usado` por repartir()
  //   conteo     el instante del último conteo (ms)
  //   diaConteo  su día de negocio 'AAAA-MM-DD'
  //   vendido    [{ producto, botellas }] de toast-usage.js
  function calcular(o) {
    const ahora = o.ahora == null ? Date.now() : o.ahora;
    const filas = new Map();
    // El maestro, por su nombre normalizado, UNA vez (2026-12-09). Antes
    // cada línea de orden, de factura y de venta lo recorría entero con
    // mismoNombre, normalizando los dos nombres en cada comparación: 250
    // productos por cada nombre, en cada aviso de tiempo real. La regla
    // no cambia: el mismo `norm` de order-receipts, y con dos productos
    // que dan la misma clave gana el primero, como con el find de antes.
    const nrm = RC().norm;
    const porNombre = new Map();
    for (const r of o.master || []) {
      if (!r) continue;
      const k = nrm(r.item);
      if (!porNombre.has(k)) porNombre.set(k, r);
    }
    const fila = (item) => {
      let f = filas.get(item);
      if (!f) {
        const m = porNombre.get(nrm(item));
        const nombre = m ? m.item : item;
        f = filas.get(nombre);
        if (!f) {
          f = { producto: nombre, enInventario: !!m, contado: m ? Number(m.onHand) || 0 : 0,
                llego: 0, vendido: 0, de: [], viene: [], llegadas: [], porDia: {} };
          filas.set(nombre, f);
        }
      }
      return f;
    };

    // Todos los productos del inventario, se hayan movido o no: el que
    // no se movió vale lo contado. Inventory los enseña todos.
    for (const m of o.master || []) if (m && m.item) fila(m.item);

    for (const ord of o.ordenes || []) {
      const items = (o.repartido && o.repartido.get(String(ord.id))) || [];
      if (!items.length) continue;
      const conFactura = items.some(i => i.recibido > 0);
      // Su factura es del día del conteo o de antes: llegó antes de
      // contar y ya estaba en la estantería, diga lo que diga su llegada
      // (un pedido que llegó antes de lo previsto, o uno viejo). Sumarlo
      // es contarlo dos veces: el Baileys de la semana pasada salía en
      // "llegó" (Axel, 2026-11-11).
      const ultima = Math.max(0, ...items.map(i => i.ultimaFactura || 0));
      if (conFactura && ultima && new Date(ultima).toISOString().slice(0, 10) <= o.diaConteo) continue;
      const llega = ord.arrives_at ? new Date(ord.arrives_at).getTime() : null;
      const colocada = new Date(ord.created_at).getTime();
      let cuenta;
      if (llega != null) {
        // Todavía no ha llegado: no suma, pero se apunta cuándo llega,
        // para que "cuándo se acaba" lo sume ese día (run-out.js).
        // Con o sin factura: antes de su hora sigue EN CAMINO. Exigir "sin
        // factura" hacía desaparecer el pedido cuya factura entra antes de
        // la entrega (Wine Merchant, 2026-11-19: el Nino "Nothing on the
        // way" a las 3 PM con la entrega a las 4): ni venía ni había
        // llegado. Con factura, viene lo que dice ella (la regla de
        // Axel: desde la factura, manda la factura).
        if (llega > ahora) {
          for (const i of items) {
            const n = conFactura ? i.recibido : i.pedido;
            if (n) fila(i.item).viene.push({ cuando: new Date(llega).toISOString(), n });
          }
          continue;
        }
        if (!(llega > o.conteo && llega <= ahora)) continue;
        cuenta = conFactura ? 'factura' : 'pedido';
      } else {
        if (!(colocada > o.conteo) || !conFactura) continue;
        cuenta = 'factura';
      }
      // Cuándo llegó: su hora de entrega; sin ella, el día de su factura.
      const cuando = llega != null ? llega : (ultima || colocada);
      for (const i of items) {
        const n = cuenta === 'factura' ? i.recibido : i.pedido;
        if (!n) continue;
        const f = fila(i.item);
        f.llego += n;
        f.de.push((ord.po_number || ord.vendor || 'order') + (cuenta === 'factura' ? ' (invoice)' : ' (ordered)') + ' +' + n);
        // Lo mismo que `de`, para pintarlo: la ficha dice "+5 Arrived ·
        // arrived Tue, LOOP order" y no puede sacarlo de un texto.
        f.llegadas.push({ n, cuando, de: ord.vendor || '' });
      }
    }

    for (const r of o.recibos || []) {
      if (r.usado || !r.qty) continue;
      const dia = r.fecha ? new Date(r.fecha).toISOString().slice(0, 10) : '';
      if (!dia || !(dia > o.diaConteo)) continue;
      const f = fila(r.item);
      f.llego += r.qty;
      f.de.push('invoice ' + (r.factura || '') + ' without order +' + r.qty);
      // Sin pedido no se sabe de qué proveedor: la factura no lo trae.
      f.llegadas.push({ n: r.qty, cuando: r.fecha, de: '' });
    }

    // ── Lo que salió a otra locación (transfers, 2026-11-18) ───────────
    //
    // Lo que entra de otra locación llega como una orden (transfers.js
    // la crea en la que recibe) y suma arriba con las demás. Lo que SALE
    // no tiene orden ni factura: se resta aquí, desde su hora, si es de
    // después del conteo. Uno de antes del conteo ya no estaba al contar.
    for (const sx of o.salidas || []) {
      const cuando = sx && sx.cuando ? new Date(sx.cuando).getTime() : NaN;
      if (!sx || !(sx.n > 0) || isNaN(cuando) || !(cuando > o.conteo) || cuando > ahora) continue;
      const f = fila(sx.item);
      f.llego -= sx.n;
      f.de.push('transfer to ' + (sx.a || 'another location') + ' −' + sx.n);
      f.llegadas.push({ n: -sx.n, cuando, de: 'Transfer to ' + (sx.a || 'another location') });
    }

    for (const v of o.vendido || []) {
      if (!v || !v.botellas) continue;
      const f = fila(v.producto);
      f.vendido += v.botellas;
      // Lo vendido cada día, para la gráfica de la semana (diaADia).
      for (const [d, b] of Object.entries(v.porDia || {})) f.porDia[d] = (f.porDia[d] || 0) + (Number(b) || 0);
      // Y sin partir el día del conteo, para poder partir otro día por
      // otra hora (la verificación, abajo).
      f.porDiaBruto = f.porDiaBruto || {};
      for (const [d, b] of Object.entries(v.porDiaBruto || v.porDia || {})) f.porDiaBruto[d] = (f.porDiaBruto[d] || 0) + (Number(b) || 0);
    }

    // ── La verificación (docs/plan-lista-compras.md, 2026-11-14) ───────
    //
    // Alguien miró la estantería a media semana y dijo "hay 6": desde ese
    // momento el LIVE de ese producto es 6 + lo que llegó DESPUÉS − lo
    // vendido DESPUÉS. Gana la última; una de antes del conteo o de
    // después de `ahora` no cuenta. El día de la verificación se parte
    // por la hora, como el del conteo (o.fraccion(día, instante): la
    // parte del día vendida antes; sin saberlo, el día entero antes).
    // Lo contado, lo que llegó y lo vendido desde el conteo no cambian:
    // on_hand es lo que se contó.
    const ult = new Map();
    for (const c of o.verificaciones || []) {
      const t = c && c.checked_at ? new Date(c.checked_at).getTime() : NaN;
      if (!c || !c.item_name || isNaN(t) || !(t > o.conteo) || t > ahora) continue;
      const prev = ult.get(c.item_name);
      if (!prev || t >= prev.t) ult.set(c.item_name, { t, c });
    }
    for (const { t, c } of ult.values()) {
      const f = fila(c.item_name);
      const dT = o.diaDe ? o.diaDe(t) : new Date(t).toISOString().slice(0, 10);
      const antes = o.fraccion ? o.fraccion(dT, t) : null;
      const porDiaVerif = {};
      let vendidoVerif = 0;
      for (const [d, b] of Object.entries(f.porDiaBruto || {})) {
        const x = d > dT ? Number(b) || 0 : d === dT ? (Number(b) || 0) * (1 - (antes == null ? 1 : antes)) : 0;
        if (x > 0) { porDiaVerif[d] = x; vendidoVerif += x; }
      }
      let llegoVerif = 0;
      for (const l of f.llegadas) {
        const cuando = l.cuando == null ? ahora : new Date(l.cuando).getTime();
        if (cuando > t) llegoVerif += Number(l.n) || 0;
      }
      f.verificado = { n: Number(c.counted) || 0, cuando: t, dia: dT,
        decia: c.live_said == null ? null : Number(c.live_said), por: c.checked_by || null };
      f.porDiaVerif = porDiaVerif;
      f.vendidoVerif = vendidoVerif;
      f.llegoVerif = llegoVerif;
    }

    const r2 = (n) => Math.round(n * 100) / 100;
    return [...filas.values()].map(f => Object.assign(f, {
      llego: r2(f.llego), vendido: r2(f.vendido),
      live: f.verificado ? r2(f.verificado.n + f.llegoVerif - f.vendidoVerif) : r2(f.contado + f.llego - f.vendido),
      vendidoVerif: f.verificado ? r2(f.vendidoVerif) : undefined,
      // La marca "Live" sólo con algo sumado o restado detrás: si no, es
      // lo contado y decir "Live" sería una afordancia que miente. Una
      // verificación también es algo detrás.
      movimiento: f.llego !== 0 || f.vendido !== 0 || !!f.verificado
    })).sort((a, b) => a.producto.localeCompare(b.producto));
  }

  // ── Leer y calcular ──────────────────────────────────────────────────
  //
  // Las filas, a partir de lo vendido (`uso`, de toast-usage), los
  // pedidos y las facturas. La usan ahora() (el LIVE de la app) y
  // entre() (el de un ciclo que se cierra, para el esperado): el mismo
  // cálculo, o el esperado y el "≈" de Inventory dirían cosas distintas.
  async function armarFilas({ master, uso, conteo, inicioCiclo, ahora: hasta, alRepartir }) {
    const c = window.BARSTOCK_CONFIG || {};
    const locId = await window.BarStockInventoryCloud.fetchLocationId();
    // Si Pour·IQ acaba de leerlas (leerReparto), son ésas: una vez.
    const datos = await tomarLeidas(locId, () => RC().leer({ url: c.SUPABASE_URL, key: c.SUPABASE_KEY, locId }));
    const { recibos, r: elReparto } = repartoDe(datos, master, inicioCiclo);
    const repartido = elReparto.repartido;
    // Las verificaciones desde el conteo (stock-checks.js). Si no se
    // pueden leer (la migración 042 sin correr, un fallo), el LIVE sigue
    // sin ellas y se dice: no puede quedarse en blanco por esto.
    let verificaciones = [];
    const SC = window.BarStockStockChecks;
    if (SC && SC.leer) {
      try { verificaciones = await SC.leer(conteo); }
      catch (e) { console.warn('[live] sin verificaciones:', e && e.message || e); verificaciones = []; }
    }
    // Lo que salió a otra locación (transfers.js): lo registrado aquí o
    // confirmado aquí. Sin la tabla (o sin el módulo, en el servidor
    // antes de cargarlo) sigue sin ello y lo dice.
    let salidas = [];
    const TR = window.BarStockTransfers;
    if (TR && TR.leer) {
      try {
        const [filas, locs] = await Promise.all([TR.leer(), TR.locaciones().catch(() => [])]);
        salidas = filas.filter(t => t.from_location === locId && TR.cuentaAqui(t, locId) && !t.before_count && t.from_item)
          .map(t => ({ item: t.from_item, n: Number(t.qty) || 0, cuando: t.moved_at, a: TR.nombreDe(locs, t.to_location) }));
      } catch (e) { console.warn('[live] sin transfers:', e && e.message || e); salidas = []; }
    }
    if (alRepartir) alRepartir(elReparto);
    const U = window.BarStockToastUsage;
    const horas = new Map((uso.dias || []).map(d => [d.business_date, d && d.hours && d.hours.q]));
    return calcular({
      master: master || [],
      ordenes: datos.recortadas, repartido, recibos, salidas,
      conteo: new Date(conteo).getTime(), diaConteo: uso.desde,
      vendido: uso.productos, ahora: hasta, verificaciones,
      diaDe: U && U.diaDeNegocio, fraccion: (d, t) => (U && U.fraccionDia ? U.fraccionDia(horas.get(d), t) : null)
    });
  }

  // El inicio del ciclo con el que se reparten las facturas, en ms (0 si
  // no se sabe). Lo usan ahora() y el correo de la mañana (sus facturas
  // nuevas): el mismo reparto, o dirían cosas distintas de una orden.
  async function inicioReparto() {
    const C = window.BarStockCycle;
    if (C && C.load && !(C.isLoaded && C.isLoaded())) {
      try { await C.load(); } catch (e) { console.warn('[live] sin inicio del ciclo:', e && e.message || e); }
    }
    // El inicio de verdad: con una semana saltada, el de antes del salto
    // (count-skip.inicioReal). Con el del salto, las facturas de la
    // semana se contaban dos veces (ver allí).
    const SK = window.BarStockCountSkip;
    let ini = C && C.startedAt && C.startedAt();
    if (ini && SK && SK.inicioReal) {
      try { ini = await SK.inicioReal(); } catch (e) { console.warn('[live] salto:', e && e.message || e); }
    }
    return ini ? ini.getTime() : 0;
  }

  // Cuánto llegó de cada orden en el último LIVE leído, para quien mira una
  // semana ya cerrada (semana-orden.js) sin leer todas las facturas otra
  // vez. null si aún no se ha leído el de esta locación.
  let _reparto = null;
  const locAbierta = () => (window.BARSTOCK_CONFIG || {}).LOCATION_NAME || '';
  const reparto = () => (_reparto && _reparto.loc === locAbierta() ? _reparto : null);

  // Las órdenes y facturas, repartidas: lo que llegó de cada línea, las
  // líneas de factura sin producto y qué órdenes tienen factura enlazada.
  function repartoDe(datos, master, inicioCiclo) {
    const dueno = new Map(datos.manuales.map(m => [String(m.order_id), String(m.vendor_order_id)]));
    const recibos = RC().recibosDe(datos.facturas, datos.enlaces, dueno, master);
    const repartido = RC().repartir({ recortadas: datos.recortadas, lineas: datos.lineas, recibos,
      inicioCiclo: inicioCiclo || 0 });
    return { recibos, r: { ordenes: datos.recortadas, repartido, enlazadas: new Set(dueno.values()),
      sinNombre: RC().sinNombre ? RC().sinNombre(datos.facturas, recibos, dueno) : new Map() } };
  }

  // Lo mismo para quien lo necesita ANTES del primer LIVE (Pour·IQ al
  // abrir, y el correo). Lo leído se queda para el LIVE que viene detrás,
  // que lo usa una vez: no se piden las facturas dos veces. Un aviso de
  // factura u orden nueva lo tira.
  const LEIDAS_MS = 60 * 1000;
  let _leidas = null, _enCurso = null, _vuela = null;
  function tomarLeidas(locId, leer) {
    const x = _leidas; _leidas = null;
    if (x && x.locId === locId && Date.now() - x.en < LEIDAS_MS) return x.p.catch(leer);
    // La que está leyendo el LIVE le sirve a Pour·IQ si llega mientras.
    const v = _vuela = { locId, p: leer() };
    const fin = () => { if (_vuela === v) _vuela = null; };
    v.p.then(fin, fin);
    return v.p;
  }
  async function leerReparto() {
    if (reparto()) return reparto();
    const loc = locAbierta();
    if (_enCurso && _enCurso.loc === loc) return _enCurso.p;
    const p = (async () => {
      const c = window.BARSTOCK_CONFIG || {}, locId = await window.BarStockInventoryCloud.fetchLocationId();
      const vuela = _vuela && _vuela.locId === locId;
      const lee = vuela ? _vuela.p : RC().leer({ url: c.SUPABASE_URL, key: c.SUPABASE_KEY, locId });
      if (!vuela) _leidas = { locId, en: Date.now(), p: lee };
      const datos = await lee;
      return repartoDe(datos, (window.state && window.state.master) || [], await inicioReparto()).r;
    })();
    _enCurso = { loc, p };
    try { return await p; } finally { if (_enCurso && _enCurso.p === p) _enCurso = null; }
  }
  if (window.BarStockEvents && window.BarStockEvents.on) {
    for (const ev of ['invoicesUpdated', 'ordersUpdated']) window.BarStockEvents.on(ev, () => { _leidas = null; });
  }

  async function ahora() {
    const loc = locAbierta();
    const U = window.BarStockToastUsage;
    if (!U) return { estado: 'error', error: 'The Toast usage module is not loaded.' };
    const uso = await U.desdeElConteo();
    // Con un conteo activo se enseña lo contado; sin conteo conocido no
    // hay desde dónde empezar. Se dice tal cual.
    if (uso.estado !== 'listo') return { estado: uso.estado };
    // El inicio del ciclo se ESPERA (Axel, 2026-11-22, en vídeo: "On the
    // shelf" enseñaba hasta tres cifras al entrar). Con startedAt() a
    // secas, un LIVE pedido antes de leer el ciclo repartía las facturas
    // con inicio 0, otro reparto y otro "llegó"; al recalcular con el
    // ciclo leído salía otro número. Si no se puede leer, sigue sin él,
    // como antes.
    const filas = await armarFilas({ master: (window.state && window.state.master) || [], uso,
      conteo: uso.conteo, inicioCiclo: await inicioReparto(),
      alRepartir: (r) => { _reparto = Object.assign({ loc }, r); } });
    return { estado: 'listo', conteo: uso.conteo, desde: uso.desde, dias: uso.dias,
      filas, sinConvertir: uso.sinConvertir };
  }

  // El LIVE de un ciclo que se cierra (el esperado, live-expected.js):
  // con el maestro de ANTES del conteo, desde el conteo anterior y hasta
  // el cierre. Sin mirar si hay un conteo activo: se llama justo al
  // cerrarlo. Lo vendido, de un instante a otro con los días de las
  // puntas partidos por la hora (toast-usage.ventasEntre), como el LIVE.
  async function entre({ master, conteo, inicioCiclo, ahora: hasta }) {
    const U = window.BarStockToastUsage;
    const uso = await U.ventasEntre(conteo, hasta == null ? Date.now() : hasta);
    const filas = await armarFilas({ master, uso, conteo, inicioCiclo, ahora: hasta });
    return { desde: uso.desde, dias: uso.dias, filas, sinConvertir: uso.sinConvertir };
  }

  // ── La semana de un producto, día a día (Axel, 2026-11-13, opción A) ─
  //
  // La línea de la tarjeta de "Do we have": lo que quedaba al final de
  // cada día de negocio, desde el día del conteo hasta hoy. Se rehace
  // con las MISMAS piezas que el LIVE de esa fila (lo contado, sus
  // llegadas y lo vendido por día), así que el último punto es el LIVE
  // y no otro número. Una llegada sin hora cuenta hoy, y una del mismo
  // día del conteo cuenta ese día: si no, el último punto no cuadraría
  // con el LIVE, que sí las suma.
  //
  // diaDe(instante) → 'AAAA-MM-DD' del día de negocio (toast-usage).
  // Devuelve [{ fecha, queda, vendido, llego }], el primero el del conteo.
  const masDia = (d, k) => new Date(new Date(d + 'T12:00:00Z').getTime() + k * 864e5).toISOString().slice(0, 10);
  function diaADia(f, desde, hoy, diaDe) {
    if (!f || !desde || !hoy || hoy < desde) return [];
    const dias = [];
    for (let d = desde; d <= hoy && dias.length < 400; d = masDia(d, 1)) dias.push(d);
    const llego = {};
    for (const l of f.llegadas || []) {
      if (!l || !(Number(l.n) > 0)) continue;
      let d = l.cuando != null && diaDe ? diaDe(l.cuando) : hoy;
      if (!d || d > hoy) d = hoy;
      if (d < desde) d = desde;
      llego[d] = (llego[d] || 0) + Number(l.n);
    }
    const r2 = (n) => Math.round(n * 100) / 100;
    let q = Number(f.contado) || 0;
    // Con una verificación (2026-11-14), su día acaba en lo verificado
    // más lo que llegó y menos lo vendido DESPUÉS de verificar, y de ahí
    // en adelante sigue igual: el último punto es el LIVE.
    const V = f.verificado;
    let verifDia = null, verifLlego = {};
    if (V) {
      const llegoTras = {};
      for (const l of f.llegadas || []) {
        if (!l || !(Number(l.n) > 0)) continue;
        const cuando = l.cuando == null ? null : new Date(l.cuando).getTime();
        if (cuando != null && cuando <= V.cuando) continue;
        let d = cuando != null && diaDe ? diaDe(cuando) : hoy;
        if (!d || d > hoy) d = hoy;
        llegoTras[d] = (llegoTras[d] || 0) + Number(l.n);
      }
      verifDia = V.dia; verifLlego = llegoTras;
    }
    return dias.map((d, i) => {
      if (V && d === verifDia) {
        const v = Number(f.porDiaVerif && f.porDiaVerif[d]) || 0;
        const ll = verifLlego[d] || 0;
        q = V.n + ll - v;
        return { fecha: d, queda: r2(q), vendido: r2(Number(f.porDia && f.porDia[d]) || 0), llego: r2(llego[d] || 0), verificado: V.n };
      }
      // El día del conteo lleva sólo lo vendido DESPUÉS de contar
      // (toast-usage.ventasEntre, 2026-11-14): lo de antes ya no estaba
      // en la estantería contada. Antes se saltaba el día entero.
      const v = Number(f.porDia && f.porDia[d]) || 0;
      const ll = llego[d] || 0;
      q += ll - v;
      return { fecha: d, queda: r2(q), vendido: r2(v), llego: r2(ll) };
    });
  }

  window.BarStockLive = { calcular, ahora, reparto, leerReparto, entre, diaADia, inicioReparto };
})();
