(() => {
  if (window.BarStockSemanaOrden) return;

  // ── La semana pasada contra lo que se pide ───────────────────────────
  //
  // Axel, 2026-12-26: "si vendí 280, ¿por qué solamente estoy pidiendo
  // 180?". Lámina "Lo usado contra lo pedido", opción 1 (2026-12-27: "Me
  // gusta esa versión"): arriba de Orders › Open una tarjeta con lo usado
  // la semana pasada, lo que se pide y lo que hay, y en cada proveedor una
  // barra con lo mismo. Aquí está la CUENTA; la pinta mobile-orders.
  //
  //   usado   lo que dicen los CONTEOS (inventory_snapshots, la semana ya
  //           cerrada), no Toast: así entra el open bar y sale igual en un
  //           restaurante sin Toast.
  //   pide    lo pendiente de Open MÁS lo ya mandado en este ciclo: al
  //           mandar una orden sale de la lista, y sin esto el total
  //           bajaría solo con cada envío.
  //   hay     lo que queda AHORA: el mismo número de Inventory (el LIVE).
  //           Sin ventas de Toast desde el conteo, el on hand del conteo.
  //
  // ── Lo que queda ahora, no lo del conteo (Axel, 2026-12-27) ──────────
  //
  // "Error, no tengo 4.4 woodford". La tarjeta decía "you'd have 4.4": lo
  // contado el lunes (1.4) más lo pedido ese día (3), sin restar los 28
  // tragos vendidos hasta el domingo. Inventory decía ≈1.2. Al pedir, recién
  // contado, era verdad; cada día que pasaba lo era menos, y en todos los
  // productos y en el total. Ahora cada producto trae su fila del LIVE
  // (contado + llegado − vendido) y sólo se le suma lo que NO ha llegado:
  // lo llegado ya va dentro.
  //
  // El aviso no cambia de criterio: ¿lo del conteo más la orden da para una
  // semana como la pasada? A media semana es lo vendido desde el conteo más
  // lo que queda y lo que viene. Comparar lo que queda un sábado con una
  // semana ENTERA lo pondría en rojo todos los sábados.
  //
  // ── Los tres números son de TODA la barra (Axel, 2026-12-27) ─────────
  //
  // "Dice 617 on hand now, pero la realidad es que on the shelf marca 802".
  // Sólo contaba los proveedores a los que se pidió ese ciclo: fuera
  // quedaban Triage (150) y lo que no tiene proveedor (30), y "used" dejaba
  // 58 fuera igual. Lo que hay es ahora la MISMA suma de On the shelf en el
  // Home (live-cache.botellas): fila a fila, también un producto repetido o
  // un LIVE en negativo. Lo usado y lo pedido, también de todo.
  //
  // ── Lo que vendió Toast, al lado (Axel, 2026-12-27: "Los dos") ───────
  //
  // "¿De dónde está sacando 412? […] la pantalla de Toast dice 344.1". Son
  // dos medidas: lo que bajó en los conteos y lo que Toast cobró (no le pone
  // botellas al open bar ni a un trago sin receta). Se enseñan las dos, cada
  // una con su nombre. La de Toast es la MISMA de su pantalla
  // (toast-sales.semanaCal), no otra suma; sin Toast, con un día sin leer
  // o si no son los mismos siete días, no sale. No entra en el aviso.
  //
  // Con el último día leído pero sin cerrar sí sale (Axel, 2026-12-28: "lo
  // que debería estar reflejando es ese uso de 266.4, no 340"). Se cuenta
  // el domingo por la noche y Toast cierra ese día de madrugada: pedirlo
  // cerrado escondía el número justo al hacer la orden, y quedaba sólo el
  // del conteo. Es lo que dice la pantalla de Toast en ese momento.
  //
  // ── Lo pedido que no llegó no se usó (Axel, 2026-12-28) ──────────────
  //
  // Lo usado es inicio + pedido − final, y de 24 Triple Sec pedidas que no
  // vinieron salían 28.9 usadas con 5.5 vendidas. Si la orden ya tiene
  // factura, lo que ésta no trae se quita: el MISMO reparto de Sent y del
  // LIVE (order-receipts). Sin factura la orden cuenta entera, como
  // siempre: no se sabe. Y a veces sí llegaron, facturadas con otro nombre
  // (4 Chablis de $19.99 vinieron como 4 "Salvestrin" de $19.99): se nota en
  // que la factura trae las mismas botellas, a un precio parecido, con un
  // nombre que la app no conoce; en que sin ellas la cuenta da menos de cero;
  // o en que se aleja de lo que Toast vendió (un Browne con 7.4 vendidas:
  // 7.3 con ellas, 3.3 sin ellas). Entonces se deja como estaba. La semana
  // guardada no se toca.
  //
  // ── El aviso mira producto por producto ──────────────────────────────
  //
  // Comparar sólo "usé 101, pido 54" avisaba 12 veces en 14 semanas de
  // Crown, casi siempre sin motivo: había 147. Y el total de un proveedor
  // tapa la botella que falta (12 de octubre, LOOP: 91 usadas, 78 pedidas
  // y 205 en la barra, y se acabó el Crown Russe). Así que de cada producto
  // se mira cuánto de lo usado cubren lo que hay y lo que se pide, y un
  // proveedor no alcanza si entre todos cubren menos del 90 %. Son 3 avisos
  // en esas 14 semanas.
  //
  // ── Sin una semana de fiar, no hay tarjeta ───────────────────────────
  //
  // En Will's & Bill's se saltan conteos: la fila que cierra el siguiente
  // lleva DOS semanas de consumo como si fueran una. Un número equivocado
  // es peor que ninguno, así que semana() devuelve null si la última
  // semana cerrada no es justo la de antes de este conteo, si el ciclo lo
  // abrió un "Skip this week", si esta semana aún no se ha contado, o si
  // lo contado subió sin entregas tanto que la resta no se sostiene.
  //
  // No escribe nada: dos lecturas chicas (la última semana abierta y lo
  // usado de las dos anteriores), guardadas media hora.

  const num = (x) => Number(x) || 0;
  const DIA = 864e5;
  const masDias = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * DIA).toISOString().slice(0, 10);
  const dias = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / DIA);
  const W = () => window.BarStockWeek;
  const mayus = (v) => String(v || '').trim().toUpperCase();
  const sinProv = (v) => !v || v === 'UNKNOWN';

  const CUBRE = 0.9;           // menos de esto, el proveedor no alcanza
  const FALTA_MIN = 1;         // botellas que faltan para nombrar un producto…
                               // …y que sean más del 10 % de lo que usó: 35
                               // para algo que usó 36 no es quedarse corto.
  const RUIDO_MAX = 0.25;      // lo que "subió" sin entregas, contra lo usado
  const PARECIDO = 0.3;        // el precio de lo que vino con otro nombre
  const OJO = 0.15;            // lo que se va al ojo de un conteo a otro

  // Los textos, en un solo sitio (los escogió Axel, 2026-12-27: "Covers 99%
  // of another week like that" era "muy confuso").
  const TEXTO = {
    bien: 'Enough for another week like last week',
    mal: 'Not enough for another week like last week',
    // Pasado el día siguiente al conteo ya no es "otra semana": se dice de
    // lo que falta de ésta.
    bienResta: 'Enough to finish a week like last week',
    malResta: 'Not enough to finish a week like last week'
  };

  // ── La semana que vale, o por qué no hay ─────────────────────────────
  // abierta: el week_start más nuevo (el ciclo de ahora). filas: las
  // cerradas de antes. hoy y reset: Date. → { ws, usado, usado2, de } o null.
  const usadoCrudo = (x) => {
    const adj = x.on_hand_end_adjusted;
    return adj !== null && adj !== undefined && x.on_hand_start !== null && x.on_hand_start !== undefined
      ? num(x.on_hand_start) + num(x.ordered) - num(adj) : num(x.used);
  };
  // Lo pedido en la semana `ws` que su factura no trae: Map nombre → n. Los
  // nombres, por norm(): la orden puede escribirlo de otra forma.
  function noLlego(ws, R) {
    const m = new Map();
    if (!R || !R.repartido || !W()) return m;
    for (const o of R.ordenes || []) {
      if (!o || mayus(o.vendor) === 'TRANSFER' || W().cycleWeekKey(new Date(o.created_at)) !== ws) continue;
      const items = R.repartido.get(String(o.id)) || [];
      if (!items.some(i => num(i.recibido) > 0)) continue;
      const sueltas = (R.sinNombre && R.sinNombre.get(String(o.id))) || [];
      for (const i of items) {
        const f = num(i.pedido) - num(i.recibido), k = R.norm(i.item), p = num(i.precio);
        const otro = p > 0 && sueltas.some(l => l.n === f && Math.abs(l.precio - p) <= p * PARECIDO);
        if (f > 0 && !otro) m.set(k, (m.get(k) || 0) + f);
      }
    }
    return m;
  }
  // Las filas con lo usado sin lo que no llegó. vendido: (item, ws) → lo de
  // Toast esa semana, o 0 si no lo vende o no hay Toast.
  function sinLoQueFalto(filas, R, vendido) {
    const de = new Map();
    if (!R || !R.norm) return filas || [];
    return (filas || []).map(x => {
      const ws = String(x.week_start).slice(0, 10);
      if (!de.has(ws)) de.set(ws, noLlego(ws, R));
      const u = usadoCrudo(x), falta = u > 0 && x.item_name ? Math.min(de.get(ws).get(R.norm(x.item_name)) || 0, num(x.ordered)) : 0;
      if (!(falta > 0) || u - falta < -OJO) return x;
      const v = vendido ? num(vendido(x.item_name, ws)) : 0;
      if (v > 0 && Math.abs(u - v) < Math.abs(u - falta - v)) return x;
      return Object.assign({}, x, { used: Math.max(0, u - falta), on_hand_end_adjusted: null });
    });
  }
  // Las cerradas que van justo antes de `ws` (7 días; se deja uno de
  // margen: hay semanas viejas de Crown que empiezan en martes).
  function cerradaAntes(filas, ws) {
    const suyas = (filas || []).filter(x => { const n = dias(String(x.week_start).slice(0, 10), ws); return n >= 6 && n <= 8; });
    if (!suyas.length) return null;
    const usado = new Map();
    let mas = 0, menos = 0;
    for (const x of suyas) {
      const u = usadoCrudo(x);
      if (u > 0) mas += u; else menos -= u;
      if (u > 0 && x.item_name) usado.set(x.item_name, (usado.get(x.item_name) || 0) + u);
    }
    if (!(mas > 0) || menos > mas * RUIDO_MAX) return null;
    return { ws: String(suyas[0].week_start).slice(0, 10), usado };
  }
  function semanaDe({ abierta, filas, hoy, reset }) {
    if (!abierta || !reset || !W()) return null;
    const O = String(abierta).slice(0, 10);
    // Ya empezó otra semana y no se ha contado: "la semana pasada" sería
    // la que nadie contó.
    if (W().weekKey(hoy) > O) return null;
    // El ciclo se abrió después de esa semana: el conteo de ahora aún no
    // ha escrito la suya (se está cerrando, o fue un salto).
    if (O < W().cycleWeekKey(reset)) return null;
    const una = cerradaAntes(filas, O);
    if (!una) return null;
    const dos = cerradaAntes(filas, una.ws);
    return { ws: una.ws, fin: masDias(una.ws, 6), abierta: O, usado: una.usado, usado2: dos ? dos.usado : null };
  }

  // ── La cuenta ────────────────────────────────────────────────────────
  // sem: semanaDe(). master: las filas del inventario. pendiente y mandado:
  // [{ item, vendor, n }]. entro: igual, lo recibido por transfer (hay
  // botellas, pero no son un pedido). ciclo: (vendor) → semanas.
  // vivo: null, o (fila del maestro) → su fila del LIVE { live, llego,
  // vendido, verificado }; camino: lo mandado que aún no está en ese LIVE.
  // → { ws, fin, usado, pide, hay, mandado, porMandar, mandados, bien,
  //     faltan, cerca, porVendor, ahora } o null. `ahora`: hay es lo
  // que queda ahora, no lo contado.
  function cuenta({ sem, master, pendiente, mandado, entro, ciclo, vivo, camino }) {
    if (!sem) return null;
    const de = new Map(), hay = new Map(), fila = new Map(), filasM = [];
    for (const r of master || []) {
      if (!r || !r.item) continue;
      if (!de.has(r.item)) de.set(r.item, mayus(r.vendor));
      hay.set(r.item, (hay.get(r.item) || 0) + Math.max(0, num(r.onHand)));
      const f = vivo && vivo(r);
      if (f) fila.set(r.item, f);
      filasM.push(r);
    }
    // Sin nada vendido en Toast desde el conteo (o sin Toast) no se sabe lo
    // que queda: se enseña lo contado, y con su fecha.
    // Con Toast vale en cuanto algo se mueve: el martes por la mañana llegó
    // la orden y aún no hay ventas, e Inventory ya enseña lo llegado.
    const enToast = (f) => num(f.vendido) > 0 || !!(f.med && f.med.some(n => n > 0));
    const filasV = [...fila.values()];
    const ahora = filasV.some(enToast) && filasV.some(f => num(f.vendido) > 0 || num(f.llego) !== 0);
    const contado = new Map(hay);
    const pide = new Map(), llego = new Map(), vs = new Map();
    const V = (v) => vs.get(v) || (vs.set(v, { usado: 0, usado2: 0, pide: 0, mandado: 0, viene: 0, hay: 0, cubre: 0, faltan: [] }), vs.get(v));
    const sumar = (m, k, n) => m.set(k, (m.get(k) || 0) + n);
    const viene = new Map();
    // El proveedor de un producto; '' si no tiene (o si ya no está).
    const suyo = (item, vendor) => { const v = de.has(item) ? de.get(item) : mayus(vendor); return sinProv(v) ? '' : v; };
    // Cada botella cuenta en SU proveedor, aunque se pidiera a otro (una
    // Quick order a LOOP con un vino de Wine Merchant): lo usado y lo que
    // hay están en el suyo.
    const poner = (l, yaMandado) => {
      const n = num(l.n), v = suyo(l.item, l.vendor);
      if (!(n > 0)) return;
      sumar(pide, l.item, n);
      const x = V(v);
      x.pide += n; if (yaMandado) x.mandado += n; else { sumar(viene, l.item, n); x.viene += n; }
    };
    for (const l of mandado || []) poner(l, true);
    for (const l of pendiente || []) poner(l, false);
    for (const l of entro || []) if (num(l.n) > 0) sumar(llego, l.item, num(l.n));
    for (const l of camino || []) {
      if (!(num(l.n) > 0)) continue;
      sumar(viene, l.item, num(l.n));
      V(suyo(l.item, l.vendor)).viene += num(l.n);
    }
    // Sin nada pedido no hay orden con que comparar.
    if (!pide.size) return null;

    // Lo que hay para la semana de un producto, desde el conteo. `queda` y
    // `viene`, si se sabe lo que queda ahora (se vendió en Toast, o alguien
    // lo miró en la estantería); si no, lo contado y lo pedido.
    const para = (item) => {
      const f = fila.get(item), n = contado.get(item) || 0;
      if (!f) return { total: n + (pide.get(item) || 0) + (llego.get(item) || 0), contado: n, pedido: pide.get(item) || 0 };
      const va = viene.get(item) || 0, live = Math.max(0, num(f.live)), sabe = (ahora && enToast(f)) || !!f.verificado;
      // Lo gastado: lo de Toast; sin Toast, lo que dice quien lo miró.
      const gastado = num(f.vendido) > 0 ? num(f.vendido) : f.verificado ? Math.max(0, n + num(f.llego) - live) : 0;
      return Object.assign({ total: gastado + live + va, contado: n, pedido: pide.get(item) || 0,
        // Pedido y ya facturado sin ello: no está ni viene.
        entro: num(f.llego) + va }, sabe ? { queda: live, viene: va } : null);
    };

    // Fila a fila, como On the shelf.
    for (const r of filasM) V(suyo(r.item)).hay += ahora && fila.has(r.item) ? num(fila.get(r.item).live) : Math.max(0, num(r.onHand));
    for (const [item, u] of sem.usado) {
      const v = suyo(item), x = V(v);
      x.usado += u;
      // El aviso juzga la ORDEN: sólo los proveedores a los que se pidió.
      // Con todos, una semana sin orden a Southern (va cada dos) avisaba
      // sola: 8 avisos en 13 semanas de Crown en vez de 3.
      if (!v || !(x.pide > 0)) continue;
      const p = para(item), tendra = p.total;
      x.cubre += Math.min(u, tendra);
      if (u - tendra >= FALTA_MIN && tendra < u * CUBRE) x.faltan.push(Object.assign({ item, vendor: v, usado: u, tendra }, p));
    }
    if (sem.usado2) for (const [item, u] of sem.usado2) { V(suyo(item)).usado2 += u; }

    const porVendor = new Map();
    const t = { usado: 0, pide: 0, hay: 0, mandado: 0 };
    const mandados = [], faltan = [], cerca = [];
    for (const [v, x] of vs) {
      x.faltan.sort((a, b) => (b.usado - b.tendra) - (a.usado - a.tendra));
      // A quien se le pide cada dos semanas, su barra lleva dos: con una,
      // la orden de Southern (que tiene que durar dos) parecería de más.
      const doble = !!sem.usado2 && num(ciclo && ciclo(v)) === 2;
      const mal = x.faltan.length > 0 && x.cubre < x.usado * CUBRE;
      porVendor.set(v, { usado: doble ? x.usado + x.usado2 : x.usado, semanas: doble ? 2 : 1, pide: x.pide, hay: x.hay,
        // Lo que se suma a lo que hay: lo llegado ya va en lo que queda.
        viene: ahora ? x.viene : x.pide,
        falta: mal ? x.faltan[0] : null });
      for (const k of Object.keys(t)) t[k] += x[k];
      if (x.mandado > 0) mandados.push(v);
      if (mal) faltan.push(x.faltan[0]); else cerca.push(...x.faltan.slice(0, 1));
    }
    cerca.sort((a, b) => (b.usado - b.tendra) - (a.usado - a.tendra));
    return Object.assign(t, { ws: sem.ws, fin: sem.fin, abierta: sem.abierta, ahora, porMandar: t.pide - t.mandado, mandados,
      bien: !faltan.length, faltan, cerca: cerca[0] || null, porVendor });
  }

  // ── Lo leído ─────────────────────────────────────────────────────────
  const VIDA = 30 * 60 * 1000, VIDA_SIN = 3 * 60 * 1000;
  let _r = null, _clave = '', _t = 0, _p = null, _pDe = '';
  const reset = () => { const C = window.BarStockCycle; return (C && C.startedAt && C.startedAt()) || null; };
  const clave = () => {
    const d = reset();
    return d && W() ? [(window.BARSTOCK_CONFIG || {}).LOCATION_NAME || '', d.getTime(), W().key(new Date())].join('|') : '';
  };
  const vale = () => !!_clave && _clave === clave() && Date.now() - _t < (_r ? VIDA : VIDA_SIN);

  // Los invitados de TripleSeat de esas dos semanas. Sólo donde hay
  // TripleSeat; si falta o falla, la tarjeta sale sin esa línea.
  async function fiestas(sem) {
    const B = window.BarStockBarPackages, R = window.BarStockRest;
    const loc = B && B.locacionDe ? B.locacionDe((window.BARSTOCK_CONFIG || {}).LOCATION_NAME || '') : null;
    if (!loc) return null;
    try {
      const f = await R.leerTodo('tripleseat_events?ts_location=eq.' + loc + '&dia=gte.' + sem.ws + '&dia=lt.' + masDias(sem.abierta, 7) +
        '&estado=ilike.definite&select=dia,invitados&order=event_id.asc');
      const suma = (a, b) => f.filter(e => e.dia >= a && e.dia < b).reduce((t, e) => t + num(e.invitados), 0);
      const x = { pasada: suma(sem.ws, masDias(sem.ws, 7)), esta: suma(sem.abierta, masDias(sem.abierta, 7)) };
      return x.pasada || x.esta ? x : null;
    } catch (e) { return null; }
  }
  // Las botellas de esa semana en la pantalla de Toast, o null.
  async function enToast(sem) {
    const TS = window.BarStockToastSales;
    if (!sem || !TS || !TS.ahora || !TS.semanaCal) return null;
    try {
      const V = await TS.ahora();
      sem.base = (V && V.base) || null;
      for (let k = 0; V && k <= 3; k++) {
        const s = TS.semanaCal(V, k);
        if (!s || s.lunes < sem.ws) return null;
        if (s.lunes !== sem.ws) continue;
        const leidos = new Set(((V.base && V.base.dias) || []).filter(d => d && d.complete).map(d => d.business_date));
        return s.dias.every(d => d.cargado || leidos.has(d.fecha)) && s.total.botellas > 0 ? s.total.botellas : null;
      }
    } catch (e) { console.warn('[semana-orden] sin lo vendido en Toast', e && e.message || e); }
    return null;
  }
  // Se mira cada vez: Toast guarda lo suyo, y si allí cambia (una receta, un
  // Sync), aquí tiene que cambiar igual. → true si cambió.
  async function ponerToast() {
    const r = _r, n = await enToast(r);
    if (!r || r !== _r || r.toast === n) return false;
    r.toast = n;
    return true;
  }
  async function leer() {
    const R = window.BarStockRest, IC = window.BarStockInventoryCloud;
    if (!R || !IC || !IC.fetchLocationId) return null;
    const loc = encodeURIComponent(await IC.fetchLocationId());
    const base = 'inventory_snapshots?location_id=eq.' + loc;
    const c = window.BARSTOCK_CONFIG || {};
    const r = await fetch(c.SUPABASE_URL + '/rest/v1/' + base + '&select=week_start&order=week_start.desc&limit=1',
      { headers: { apikey: c.SUPABASE_KEY, Authorization: 'Bearer ' + c.SUPABASE_KEY } });
    if (!r.ok) throw new Error(await r.text());
    const u = ((await r.json()) || [])[0];
    if (!u) return null;
    const abierta = String(u.week_start).slice(0, 10), op = { abierta, hoy: new Date(), reset: reset() };
    // Si la de ahora ya no vale, ni se piden las cerradas.
    if (W().weekKey(op.hoy) > abierta || !op.reset || abierta < W().cycleWeekKey(op.reset)) return null;
    const filas = await R.leerTodo(base + '&week_start=gte.' + masDias(abierta, -16) + '&week_start=lt.' + abierta +
      '&on_hand_end=not.is.null&used=neq.0' +
      '&select=item_name,week_start,used,ordered,on_hand_start,on_hand_end_adjusted&order=id.asc');
    const sem = semanaDe(Object.assign({ filas }, op));
    // Para rehacerla sin lo que no llegó cuando se sepa (resumen).
    if (sem) Object.assign(sem, { filas, op });
    if (sem) [sem.fiestas, sem.toast] = await Promise.all([fiestas(sem), enToast(sem)]);
    return sem;
  }
  // Una lectura en vuelo aunque se pinte muchas veces. → true si hay algo
  // nuevo que pintar.
  function cargar() {
    const k = clave();
    if (!k) return Promise.resolve(false);
    if (vale()) return ponerToast();
    if (_p && _pDe === k) return _p;
    _pDe = k;
    const p = _p = leer().catch(e => { console.warn('[semana-orden] no se pudo leer la semana pasada', e && e.message || e); return null; })
      .then(r => {
        if (_p === p) _p = null;
        if (k !== clave()) return false;     // cambió la locación o el ciclo mientras leía
        const cambia = !!r || !!_r;
        _r = r; _clave = k; _t = Date.now();
        return cambia;
      });
    return p;
  }
  const leida = () => (_clave && _clave === clave() ? _r : null);

  // La semana sin lo que no llegó, una vez por reparto. Sin él (sin leer el
  // LIVE, o sin facturas), tal cual.
  let _con = null;
  function conLoQueLlego(sem) {
    const L = window.BarStockLive, RC = window.BarStockOrderReceipts, R = L && L.reparto && L.reparto();
    if (!R || !RC || !RC.norm || !sem.filas) return sem;
    if (_con && _con.sem === sem && _con.R === R && _con.base === sem.base) return _con.s;
    const porDia = new Map(((sem.base && sem.base.productos) || []).map(p => [p.producto, p.porDia || {}]));
    const vendido = (item, ws) => Object.entries(porDia.get(item) || {}).reduce((t, [f, b]) => t + (f >= ws && f <= masDias(ws, 6) ? num(b) : 0), 0);
    const s = semanaDe(Object.assign({}, sem.op, { filas: sinLoQueFalto(sem.filas, Object.assign({ norm: RC.norm }, R), vendido) })) || sem;
    _con = { sem, R, base: sem.base, s };
    return s;
  }

  // ── Con lo de la app ─────────────────────────────────────────────────
  // pendiente: las líneas de Open (mobile-orders), [{ item, vendor, n }].
  function resumen(pendiente) {
    const sem = leida(), ini = reset(), CW = window.BarStockWeeklyCycle, SK = window.BarStockCountSkip;
    if (!sem || !ini) return null;
    // Contando, o sin conteo todavía, lo que hay está a medias.
    if (CW && CW.estado && CW.estado() !== 'done') return null;
    if (SK && SK.modo && SK.modo()) return null;
    // El LIVE aún se está leyendo: se espera, que enseñar lo contado y al
    // momento otra cifra es peor. Si no se pudo leer, contesta sin filas.
    const LC = window.BarStockLiveCache;
    if (LC && LC.listo && !LC.listo()) return null;
    const vivo = LC && LC.fila ? LC.fila : null;
    const mandado = [], entro = [], camino = [];
    const T = Date.now(), porItem = new Map();
    if (vivo) for (const r of (window.state && window.state.master) || []) if (r && r.item && !porItem.has(r.item)) porItem.set(r.item, vivo(r));
    for (const o of (window.state && window.state.orderHistory) || []) {
      if (!o || o.deleted) continue;
      const deAhora = new Date(o.createdAt || o.date) >= ini;
      // Lo que aún no está en el LIVE: lo que llega después; lo que no tiene
      // hora de llegada, hasta su factura; y lo que acaba de llegar, que el
      // LIVE guardado (30 minutos) todavía no sabe.
      const llega = o.arrivesAt ? new Date(o.arrivesAt).getTime() : NaN;
      if (llega > T || (deAhora && (isNaN(llega) || T - llega < 35 * 60e3))) {
        const po = String(o.poNumber || '');
        for (const i of o.items || []) {
          const f = porItem.get(i.item);
          if (llega > T || !(po && f && (f.de || []).some(t => String(t).startsWith(po + ' ')))) camino.push({ item: i.item, vendor: o.vendor, n: i.finalOrder });
        }
      }
      if (!deAhora) continue;
      const a = mayus(o.vendor) === 'TRANSFER' ? entro : mandado;
      for (const i of o.items || []) a.push({ item: i.item, vendor: o.vendor, n: i.finalOrder });
    }
    const S = window.BarStockSugerencia;
    const x = cuenta({ sem: conLoQueLlego(sem), master: (window.state && window.state.master) || [], pendiente, mandado, entro, vivo, camino,
      ciclo: (v) => (S && S.ciclo ? S.ciclo(v) : 1) });
    if (x) { x.fiestas = sem.fiestas || null; x.toast = sem.toast == null ? null : sem.toast; x.contado = W().key(ini); }
    return x;
  }

  window.BarStockSemanaOrden = { TEXTO, semanaDe, sinLoQueFalto, cuenta, cargar, leida, resumen };
})();
