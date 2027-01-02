(() => {
  if (window.BarStockGroceriesOrder) return;

  // ── La orden de Groceries ────────────────────────────────────────────
  //
  // Axel, 2027-01-01: "después de contar necesitamos ordenar… se genera la
  // pantalla de órdenes con el mismo sistema actual, sugerido pero puedes
  // modificar manualmente, revisas y envías, aparte de la posibilidad de
  // descargar un pdf solo con el nombre del artículo y la cantidad". Una
  // sola, "a quien compra". Las pantallas, en mobile-groceries-order.js.
  //
  // ── La cantidad ─────────────────────────────────────────────────────
  //
  // Abre en lo que falta para el par, hacia arriba (con medio bote y par
  // 4 se piden 4). Sin par, o sin haberlo contado nunca, el producto no
  // entra solo: se agrega a mano. Lo que no se contó ESTA vez usa su
  // último número, que es lo que promete la pantalla de cerrar.
  //
  // Pedido ya lo de este conteo, la orden siguiente abre vacía: lo que
  // falta viene en camino, y ofrecerlo otra vez es pedirlo dos veces.
  //
  // ── Guardar y mandar ────────────────────────────────────────────────
  //
  // Primero se guarda y después sale el correo, como en el bar
  // (mobile-orders.js): una orden guardada sin correo se reenvía; un
  // correo sin orden guardada no lo sabe nadie. Son tres pasos con el
  // mismo id (borrador, líneas, colocada), así que volver a intentarlo no
  // hace dos.
  //
  // Lo cambiado a mano vive en este teléfono hasta que se coloca.

  const CUANTAS = 20;                 // las órdenes que se enseñan
  const CADA = 5 * 60 * 1000;
  const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;
  const ahora = () => new Date(Date.now()).toISOString();
  const quien = () => { const P = window.BarStockGuest; return (P && P.nombre && P.nombre()) || null; };
  const q = encodeURIComponent;
  const uuid = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/[x]/g, () => Math.floor(Math.random() * 16).toString(16));
  const leer = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const poner = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  // Una por categoría: ver `crear` en groceries.js.
  function crear(de) {
  const G = () => de.kit.g();
  const C = () => de.kit.c();
  const N = () => G().nube;
  const clave = (loc) => de.copia + 'ordenes_' + loc;
  const claveB = (loc) => de.copia + 'orden_' + loc;
  const claveS = (loc) => de.copia + 'salieron_' + loc;

  let E = null, _cargando = null, _cuando = 0;
  // Las eliminadas desde aquí: una lectura que ya iba de camino las
  // traería de vuelta.
  const _quitadas = new Set();

  // pedidas: de la más nueva a la más vieja, con sus líneas. borrador:
  // { base, q: { producto: cantidad }, id, firma }. salieron: correos que
  // ya se mandaron y la nube aún no sabe.
  function estado() {
    const loc = G().estado().loc;
    if (!E || E.loc !== loc) {
      const c = leer(clave(loc));
      E = { loc, hay: !!c, listo: false, fallo: '', pedidas: (c && c.pedidas) || [], para: (c && c.para) || [],
        borrador: leer(claveB(loc)), salieron: leer(claveS(loc)) || {} };
      _cargando = null; _cuando = 0;
    }
    return E;
  }
  const guardarCopia = (e) => poner(clave(e.loc), { pedidas: e.pedidas, para: e.para });

  const _oyentes = new Set();
  const alCambiar = (fn) => { _oyentes.add(fn); return () => _oyentes.delete(fn); };
  const avisar = () => _oyentes.forEach(f => { try { f(); } catch (e) { console.warn('[groceries]', e); } });

  // ── Lo que se pide ───────────────────────────────────────────────────

  const conteo = () => C().estado().cerrados[0] || null;
  // La orden que ya salió de este conteo, o null.
  function yaPedida() {
    const c = conteo(), o = estado().pedidas[0];
    return c && o && Date.parse(o.createdAt) >= Date.parse(c.closedAt) ? o : null;
  }
  const hayDe = (id) => { const u = C().ultimo(id); return u ? u.q : null; };
  // Lo que falta para el par. El pellizco es por los decimales: 4 - 0.7 -
  // 0.3 da 3.0000000000000004, y eso no son cuatro.
  function falta(i) {
    const h = hayDe(i.id);
    return i.par == null || h == null ? 0 : Math.max(0, Math.ceil(i.par - h - 1e-6));
  }
  // Con otro conteo u otra orden, lo que se hubiera cambiado ya no vale.
  const base = () => { const c = conteo(), o = estado().pedidas[0]; return (c ? c.id : '') + '/' + (o ? o.id : ''); };
  function borrador() {
    const e = estado(), b = base();
    if (!e.borrador || e.borrador.base !== b) e.borrador = { base: b, q: {} };
    return e.borrador;
  }
  const sugerida = (i) => (yaPedida() ? 0 : falta(i));
  function cantidad(i) { const b = borrador().q; return i.id in b ? b[i.id] : sugerida(i); }

  // Lo más corto arriba: lo que se acabó, y luego lo que menos llega a su
  // par. Lo agregado sin par o sin contar, al final.
  function lineas() {
    const r = (i) => { const h = hayDe(i.id); return i.par && h != null ? h / i.par : h === 0 ? 0 : 9; };
    return G().estado().items.map((i, k) => ({ i, k, q: cantidad(i), hay: hayDe(i.id), sug: sugerida(i), r: r(i) }))
      .filter(l => l.q > 0).sort((a, b) => a.r - b.r || a.k - b.k);
  }
  // Las que faltaban y alguien quitó: se dicen, con su vuelta.
  const fuera = () => G().estado().items.filter(i => sugerida(i) > 0 && cantidad(i) === 0).map(i => ({ i, sug: sugerida(i) }));

  // `n` null: como estaba. Enteros: nadie compra 2.4 cajas.
  function cambiar(id, n) {
    const e = estado(), b = borrador(), i = G().estado().items.find(x => x.id === id);
    if (!i) return;
    const v = n == null ? null : Math.min(9999, Math.max(0, Math.ceil(Number(n) || 0)));
    if (v == null || v === sugerida(i)) delete b.q[id]; else b.q[id] = v;
    poner(claveB(e.loc), b);
    avisar();
  }

  // En el orden de la hoja de papel, que es como está la lista de quien
  // compra. El nombre va como se lee suelto ("Coca Cola, cans").
  const copiar = () => G().estado().items.filter(i => cantidad(i) > 0)
    .map((i, k) => ({ id: i.id, name: G().nombreDe(i), unit: i.unit, qty: cantidad(i), arrived: null, sort: k }));

  // ── La nube ──────────────────────────────────────────────────────────

  const leerTodo = (r) => window.BarStockRest.leerTodo(r);
  const CAMPOS = 'id,count_id,status,created_at,created_by,sent_to,sent_at,remember';
  const limpia = (f, ls) => ({ id: f.id, countId: f.count_id, createdAt: f.created_at, by: f.created_by || '', sentTo: f.sent_to || [], sentAt: f.sent_at || null, lines: ls || [] });
  const sinRed = (err) => err instanceof TypeError || /failed to fetch|load failed|network/i.test(String(err && err.message));

  function cargar(fuerza) {
    const e = estado();
    if (_cargando) return _cargando;
    if (!fuerza && _cuando && Date.now() - _cuando < CADA) return Promise.resolve(e);
    if (!e.loc || !window.BarStockRest) return Promise.resolve(e);
    const p = (async () => {
      const foto = () => JSON.stringify([e.hay, e.listo, e.fallo, e.pedidas, e.para]);
      const antes = foto();
      try {
        const { locId } = await N().conLocacion();
        await anotarSalidas(e);
        const filas = (await leerTodo(de.tabla + 'orders?location_id=eq.' + q(locId) + de.donde + '&status=eq.placed&select=' + CAMPOS + '&order=created_at.desc,id.asc')).filter(f => !_quitadas.has(f.id));
        if (e !== E) return E;
        const ver = filas.slice(0, CUANTAS), ya = new Map(e.pedidas.map(o => [o.id, o.lines]));
        // Lo pedido no cambia: sólo se piden las líneas de las nuevas.
        const nuevas = ver.filter(f => !(ya.get(f.id) || []).length);
        const ls = nuevas.length ? await leerTodo(de.tabla + 'order_lines?order_id=in.(' + nuevas.map(f => f.id).join(',') + ')&select=order_id,item_id,name,unit,qty,arrived,sort&order=order_id.asc,sort.asc,item_id.asc') : [];
        if (e !== E) return E;
        nuevas.forEach(f => ya.set(f.id, ls.filter(l => l.order_id === f.id).map(l => ({ id: l.item_id, name: l.name, unit: l.unit, qty: Number(l.qty), arrived: l.arrived == null ? null : Number(l.arrived), sort: l.sort }))));
        e.pedidas = ver.filter(f => !_quitadas.has(f.id)).map(f => limpia(f, ya.get(f.id)));
        // A quién se le manda: lo de la última que pidió recordarlo.
        const r = filas.find(f => f.remember && (f.sent_to || []).length);
        e.para = r ? r.sent_to.slice() : [];
        e.hay = true; e.listo = true; e.fallo = '';
        guardarCopia(e);
      } catch (err) {
        if (e !== E) return E;
        if (N().faltaTabla(String((err && err.message) || err))) { e.hay = false; e.listo = true; }
        else e.fallo = 'Could not reach the cloud.';
      }
      _cuando = Date.now();
      if (antes !== foto()) avisar();
      return e;
    })().finally(() => { if (_cargando === p) _cargando = null; });
    _cargando = p;
    return p;
  }

  const laDe = async (id) => (await leerTodo(de.tabla + 'orders?id=eq.' + q(id) + '&select=' + CAMPOS + '&order=id.asc'))[0] || null;
  const igualSiYa = (p) => p.catch(err => { if (err.codigo !== 'repetido') throw err; });

  // Guarda la orden y la devuelve. Con el mismo borrador devuelve la misma,
  // aunque la respuesta anterior se perdiera por el camino.
  let _colocando = null;
  function colocar() {
    if (_colocando) return _colocando;
    _colocando = hacer().finally(() => { _colocando = null; });
    return _colocando;
  }
  async function hacer() {
    const e = estado(), b = borrador(), ls = copiar(), c = conteo();
    if (!ls.length) throw new Error('Nothing to order.');
    const firma = JSON.stringify(ls.map(l => [l.id, l.qty]));
    try {
      const { locId } = await N().conLocacion();
      // Un intento anterior con otras cantidades: si al final sí quedó
      // colocado, otra sería la segunda.
      if (b.id && b.firma !== firma) {
        const f = await laDe(b.id);
        if (f && f.status === 'placed') { _cuando = 0; await cargar(true); throw new Error('This order was already placed a moment ago. It’s in Orders.'); }
        b.id = null;
      }
      if (!b.id) { b.id = uuid(); b.firma = firma; poner(claveB(e.loc), b); }
      let f = null;
      try {
        await igualSiYa(N().pedir(de.tabla + 'orders', { method: 'POST', body: JSON.stringify([Object.assign({ id: b.id, location_id: locId, count_id: c ? c.id : null, created_at: ahora(), created_by: quien() }, de.extra)]) }));
        await igualSiYa(N().pedir(de.tabla + 'order_lines', { method: 'POST',
          body: JSON.stringify(ls.map(l => ({ order_id: b.id, item_id: l.id, location_id: locId, name: l.name, unit: l.unit, qty: l.qty, sort: l.sort }))) }));
        [f] = await N().pedir(de.tabla + 'orders?id=eq.' + q(b.id) + '&status=eq.draft', { method: 'PATCH', body: JSON.stringify({ status: 'placed', updated_at: ahora() }) });
      } catch (err) {
        f = await laDe(b.id).catch(() => null);
        if (!f || f.status !== 'placed') throw err;
      }
      const o = limpia(f, ls);
      if (e === E) {
        e.pedidas = [o, ...e.pedidas.filter(x => x.id !== o.id)].slice(0, CUANTAS);
        e.borrador = null; e.hay = true;
        poner(claveB(e.loc), null);
        guardarCopia(e);
        avisar();
      }
      return o;
    } catch (err) {
      throw sinRed(err) ? new Error('No signal. Nothing was placed: try again when it’s back.')
        : err.codigo === 'niega' ? new Error('Your account can’t place orders here.') : err;
    }
  }

  // El correo ya salió: se apunta a quién. Si la nube no contesta, queda en
  // este teléfono y se vuelve a intentar al cargar: la orden no puede
  // decir "no se mandó" con el correo ya en la bandeja de quien compra.
  async function anotarSalidas(e) {
    for (const [id, x] of Object.entries(e.salieron)) {
      try { await N().pedir(de.tabla + 'orders?id=eq.' + q(id), { method: 'PATCH', body: JSON.stringify({ sent_to: x.to, sent_at: x.at, remember: x.remember, updated_at: ahora() }) }); }
      catch (err) { if (err.codigo !== 'niega') continue; }        // niega: ya la quitaron
      delete e.salieron[id];
      poner(claveS(e.loc), Object.keys(e.salieron).length ? e.salieron : null);
    }
  }
  async function salio(o, to, remember) {
    const e = estado(), at = ahora(), x = e.pedidas.find(y => y.id === o.id);
    e.salieron[o.id] = { to: to.slice(), at, remember: !!remember };
    poner(claveS(e.loc), e.salieron);
    if (x) { x.sentTo = to.slice(); x.sentAt = at; }
    if (remember) e.para = to.slice();
    guardarCopia(e);
    avisar();
    await anotarSalidas(e);
  }

  // Eliminar una orden: deja de contar, y si era la de este conteo, lo que
  // faltaba vuelve a salir. El correo que se mandara ya no se recoge.
  async function quitar(id) {
    const e = estado();
    try { await N().pedir(de.tabla + 'orders?id=eq.' + q(id), { method: 'PATCH', body: JSON.stringify({ status: 'removed', updated_at: ahora() }) }); }
    catch (err) {
      const f = await laDe(id).catch(() => null);
      if (!f || f.status !== 'removed') throw sinRed(err) ? new Error('No signal. Try again when it’s back.') : err.codigo === 'niega' ? new Error('Your account can’t delete orders here.') : err;
    }
    _quitadas.add(id);
    _cuando = 0;
    e.pedidas = e.pedidas.filter(o => o.id !== id);
    guardarCopia(e);
    avisar();
  }

  // ── El correo ────────────────────────────────────────────────────────
  //
  // El mismo servidor que las órdenes del bar, sin cambiarle nada. Un
  // rechazo es un fallo; una respuesta que no se entiende o que se pierde
  // es una DUDA (`incierto`): el correo pudo salir, y decir que no haría
  // mandarlo dos veces.
  async function enviar(o, to, nota) {
    const para = to.filter(x => EMAIL.test(x));
    if (!para.length) throw new Error('No address to send it to.');
    const pdf = await window.BarStockGroceriesPdf.base64(o, de.kit.n);
    let replyTo = null, perfil = {};
    try { if (window.BarStockLocationSettings) replyTo = await window.BarStockLocationSettings.getReplyToEmail(); } catch (e) {}
    try { if (window.BarStockSenderProfile) perfil = (await window.BarStockSenderProfile.getProfile()) || {}; } catch (e) {}
    const cuerpo = { to: para, vendor: de.kit.n, items: o.lines.map(l => ({ item: l.name, finalOrder: l.qty })),
      totalUnits: o.lines.reduce((s, l) => s + l.qty, 0), locationName: estado().loc || 'BarStock',
      pdfBase64: pdf, filename: window.BarStockGroceriesPdf.archivo(o, de.kit.n) };
    if (replyTo) cuerpo.replyTo = replyTo;
    if (perfil.name) cuerpo.senderName = perfil.name;
    if (perfil.email) cuerpo.senderEmail = perfil.email;
    if (String(nota || '').trim()) cuerpo.vendorNote = String(nota).trim();
    const duda = (t) => Object.assign(new Error(t), { incierto: true });
    let res = null, r = null;
    try { res = await fetch(window.BarStockEmailOrder.ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }); }
    catch (e) {
      if (window.navigator && navigator.onLine === false) throw new Error('No signal.');
      throw duda('The server did not answer.');
    }
    try { r = await res.json(); } catch (e) { r = null; }
    if (r && r.ok) return para;
    if (r && r.error) throw new Error(r.error);
    throw duda('The server did not answer clearly (HTTP ' + res.status + ').');
  }

  return { estado, cargar, alCambiar, yaPedida, falta, lineas, fuera, cambiar, copiar,
    colocar, salio, quitar, enviar, EMAIL };
  }

  window.BarStockGroceriesOrder = Object.assign(crear({ tabla: 'groceries_', donde: '', extra: null, copia: 'bs_groceries_',
    kit: { n: 'Groceries', g: () => window.BarStockGroceries, c: () => window.BarStockGroceriesCount } }), { crear });
})();
