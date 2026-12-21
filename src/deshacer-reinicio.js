// ── Deshacer un reinicio del ciclo hecho por error ("Undo restart") ──
//
// Axel, 2026-12-21: reinició el ciclo de Will's & Bill's por error el
// domingo 20 a las 7:55 PM, y el lunes ya había colocado dos órdenes
// sobre ese ciclo. Pidió volver a poner su conteo de cierre como el de
// inicio, darle "skip week" sin que las órdenes colocadas se perdieran y
// que se sumaran bien, y "una opción en Counts para esto". Lámina
// "Counts · undo a restart", opción A: una tarjeta arriba de Counts SÓLO
// cuando hace falta, con su pregunta.
//
// ── Por qué se puede ──────────────────────────────────────────────────
//
// `resetOnHand` (data-tools.js) guarda un respaldo 'reset-on-hand' justo
// antes de poner todo a 0: lo contado sigue ahí. Deshacer es:
//
//   1 · volver a poner el on hand de ese respaldo, producto por producto;
//   2 · apuntar la semana como SALTADA (count_skips, lo mismo que "Skip
//       week") con el inicio del ciclo de antes. Así el LIVE sigue desde
//       el conteo de verdad (count-skip.ancla) y el reparto factura↔orden
//       mira desde el inicio de antes (inicioReal);
//   3 · tirar el conteo en pausa, si quedó uno (Axel lo tenía abierto
//       desde las 7:53 PM, por eso la app decía "Counting").
//
// El ciclo NO se mueve: `weekly_reset_at` se queda en la hora del
// reinicio, así que lo pedido desde entonces sigue siendo de esta semana
// (colocado, y Open no lo vuelve a pedir). Por eso el Undo de un salto
// no sale: ya hay órdenes en el ciclo (count-skip.puedeDeshacer).
//
// ── Lo que choca con una regla, a propósito ──────────────────────────
//
// count-skip dice "desde el paso 2 (on hand ya a 0) no se salta… nada de
// reponer el conteo viejo" (Axel, 2026-11-23). Aquí sí se repone, porque
// él lo pidió para ESTE caso: un reinicio por error, con el conteo del
// respaldo del mismo momento. No es "on hand escrito por otro": es lo que
// alguien contó, tal cual se guardó antes de borrarlo. Y sólo escribe
// donde el on hand sigue en 0 (`on_hand=eq.0`): lo que alguien haya
// contado después no se pisa.
//
// ── Cuándo se ofrece (todo a la vez) ─────────────────────────────────
//
//   · el ciclo abierto lo abrió un reinicio (cycle_periods, origen
//     'reset') y hay uno de antes al que volver;
//   · no se ha cerrado ningún conteo desde entonces, y no hay nada
//     contado (todo el on hand en 0);
//   · no es ya una semana saltada;
//   · no hay un conteo EN CURSO (uno en pausa sí: se tira);
//   · existe el respaldo de ese reinicio con algo contado;
//   · quien mira tiene "Count inventory" (`contar`), como Skip week.
(function () {
  if (window.BarStockUndoRestart) return;

  const cfg = () => window.BARSTOCK_CONFIG || {};
  const hdr = (extra) => Object.assign({ apikey: cfg().SUPABASE_KEY, Authorization: 'Bearer ' + cfg().SUPABASE_KEY }, extra || {});
  const t = (x) => { const v = x instanceof Date ? x.getTime() : Date.parse(x || ''); return isFinite(v) ? v : NaN; };
  const iso = (x) => new Date(t(x)).toISOString();

  // Lo leído, por locación e inicio de ciclo: las pantallas pintan con
  // `estadoYa()` y piden `estado()` para repintar cuando llegue.
  let _clave = '', _estado = null, _leyendo = null;

  function puede() {
    const G = window.BarStockGuest;
    return !G || !G.puede || G.puede('contar');
  }

  async function leerJson(q) {
    const r = await fetch(cfg().SUPABASE_URL + '/rest/v1/' + q, { headers: hdr() });
    if (!r.ok) throw new Error((await r.text().catch(() => '')) || ('The server answered ' + r.status));
    const j = await r.json();
    return Array.isArray(j) ? j : [];
  }

  // Lo que se puede decidir sin preguntar a nadie: con esto en falso no
  // hace falta leer nada.
  function aLaVista() {
    const C = window.BarStockCycle;
    const ini = C && C.startedAt && C.startedAt();
    if (!ini || !isFinite(t(ini))) return null;
    const m = (window.state && window.state.master) || [];
    if (!m.length || m.some(r => Number(r.onHand) > 0)) return null;
    const SK = window.BarStockCountSkip;
    if (SK && SK.actualYa && SK.actualYa()) return null;
    const W = window.BarStockWeeklyCycle;
    const contando = !!(W && W.estado && W.estado() === 'counting');
    if (contando && !(W.pausado && W.pausado())) return null;
    return { ini, contando };
  }

  async function calcular(base) {
    const c = cfg(), loc = encodeURIComponent(c.LOCATION_NAME || '');
    const ini = base.ini, iniIso = iso(ini);

    const periodos = await leerJson('cycle_periods?location_name=eq.' + loc +
      '&select=started_at,origen&order=started_at.desc&limit=60');
    const este = periodos.find(p => t(p.started_at) === t(ini));
    if (!este || este.origen !== 'reset') return null;
    const SK = window.BarStockCountSkip;
    if (SK && SK.actual && await SK.actual()) return null;
    const deshechos = SK && SK.deshechos ? await SK.deshechos() : [];
    const antes = periodos.find(p => t(p.started_at) < t(ini) && !deshechos.includes(t(p.started_at)));
    if (!antes) return null;

    const despues = await leerJson('count_sessions?location_name=eq.' + loc +
      '&finished_at=gte.' + encodeURIComponent(iniIso) + '&select=id&limit=1');
    if (despues.length) return null;
    const ultimo = await leerJson('count_sessions?location_name=eq.' + loc +
      '&finished_at=lt.' + encodeURIComponent(iniIso) + '&select=finished_at&order=finished_at.desc&limit=1');

    const B = window.BarStockBackup;
    const r = B && B.reinicio ? await B.reinicio(iniIso) : null;
    if (!r || !r.ok || !r.backup) return null;
    const contado = (r.backup.items || []).filter(x => Number(x.on_hand) > 0);
    if (!contado.length) return null;

    const ordenes = ((window.state && window.state.orderHistory) || [])
      .filter(o => o && !o.deleted && t(o.createdAt || o.date) >= t(ini));
    return {
      inicio: iniIso,
      antes: iso(antes.started_at),
      conteo: ultimo[0] ? ultimo[0].finished_at : r.backup.created_at,
      respaldo: r.backup.id,
      items: contado,
      productos: contado.length,
      ordenes: ordenes.map(o => ({ vendor: o.vendor, po: o.poNumber || '' })),
      contando: base.contando
    };
  }

  // Lee (una vez por locación e inicio, salvo `fresco`) y devuelve el
  // estado o null. Nunca lanza: un fallo es "no se ofrece".
  async function estado(fresco) {
    const base = aLaVista();
    const clave = (cfg().LOCATION_NAME || '') + '|' + (base ? t(base.ini) : '');
    if (!base || !puede()) { _clave = clave; _estado = null; return null; }
    if (!fresco && clave === _clave && !_leyendo) return _estado;
    if (_leyendo && clave === _clave) return _leyendo;
    _clave = clave;
    _leyendo = (async () => {
      try { _estado = await calcular(base); }
      catch (e) { console.warn('[deshacer reinicio] no se pudo leer:', e && e.message || e); _estado = null; }
      return _estado;
    })();
    try { return await _leyendo; } finally { _leyendo = null; }
  }

  // Sin esperar, para pintar: lo último leído, si sigue valiendo.
  function estadoYa() {
    const base = aLaVista();
    if (!base || !puede()) return null;
    return _clave === (cfg().LOCATION_NAME || '') + '|' + t(base.ini) ? _estado : null;
  }

  async function enTandas(lista, n, fn) {
    const fallos = [];
    for (let i = 0; i < lista.length; i += n) {
      const res = await Promise.all(lista.slice(i, i + n).map(x => fn(x).then(() => null, e => ({ x, e }))));
      res.forEach(f => { if (f) fallos.push(f); });
    }
    return fallos;
  }

  // ── Deshacer ─────────────────────────────────────────────────────────
  // Primero el on hand y después el salto: si el on hand falla a medias
  // no se apunta nada, y volver a tocar Undo restart termina lo que
  // falta (sólo escribe donde sigue en 0). Al revés, un salto apuntado
  // con todo en 0 dejaría la semana saltada y vacía.
  async function deshacer() {
    const c = cfg();
    const e = await estado(true);
    if (!e) return { ok: false, error: 'There is no restart to undo here anymore.' };
    const IC = window.BarStockInventoryCloud;
    if (!IC || !IC.fetchLocationId) return { ok: false, error: 'The inventory module is not loaded.' };

    if (window.BarStockBackup && window.BarStockBackup.snapshot) {
      await window.BarStockBackup.snapshot('before-undo-restart');
    }

    let locId;
    try { locId = await IC.fetchLocationId(); }
    catch (err) { return { ok: false, error: 'Could not find the location: ' + (err && err.message || err) }; }

    const master = (window.state && window.state.master) || [];
    const hay = new Set(master.map(r => r.item));
    const poner = e.items.filter(x => hay.has(x.item_name));
    const fallos = await enTandas(poner, 6, async (x) => {
      const r = await fetch(c.SUPABASE_URL + '/rest/v1/inventory_items?location_id=eq.' + encodeURIComponent(locId) +
        '&item_name=eq.' + encodeURIComponent(x.item_name) + '&on_hand=eq.0', {
        method: 'PATCH', headers: hdr({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
        body: JSON.stringify({ on_hand: Number(x.on_hand) })
      });
      if (!r.ok) throw new Error((await r.text().catch(() => '')) || ('The server answered ' + r.status));
    });
    if (fallos.length) {
      return { ok: false, error: 'Could not put back ' + fallos.length + ' of ' + poner.length +
        ' products (' + (fallos[0].e && fallos[0].e.message || fallos[0].e) + '). Nothing else changed; try again.' };
    }

    const cuanto = new Map(poner.map(x => [x.item_name, Number(x.on_hand)]));
    if (window.state && Array.isArray(window.state.master)) {
      window.state.master = window.state.master.map(r => {
        if (!cuanto.has(r.item) || Number(r.onHand) > 0) return r;
        const n = cuanto.get(r.item);
        const toOrder = typeof window.computeToOrder === 'function' ? window.computeToOrder(n, r.suggested) : r.toOrder;
        return Object.assign({}, r, { onHand: n, toOrder });
      });
      if (typeof window.saveState === 'function') window.saveState();
    }

    // El salto, con la MISMA hora del ciclo abierto: count-skip lo
    // reconoce por esa igualdad (deEse) y desde ahí sigue hacia atrás.
    const G = window.BarStockGuest;
    let r;
    try {
      r = await fetch(c.SUPABASE_URL + '/rest/v1/count_skips', {
        method: 'POST', headers: hdr({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
        body: JSON.stringify({ location_name: c.LOCATION_NAME, skipped_at: e.inicio,
          prev_reset_at: e.antes, skipped_by: (G && G.nombre && G.nombre()) || null })
      });
    } catch (err) { r = { ok: false, text: async () => String(err && err.message || err) }; }
    if (!r.ok) {
      const txt = await r.text().catch(() => '');
      return { ok: false, error: 'On hand is back, but the week could not be marked as skipped: ' +
        (txt || ('the server answered ' + r.status)) + '. Tap Undo restart again.' };
    }

    let aviso = '';
    const W = window.BarStockWeeklyCycle;
    if (e.contando && W && W.descartarConteo) {
      try { await W.descartarConteo(); }
      catch (err) { aviso = 'The paused count is still open: ' + (err && err.message || err); }
    }

    _estado = null; _clave = '';
    const SK = window.BarStockCountSkip;
    if (SK && SK.leer) { try { await SK.leer(true); } catch (err) {} }
    if (W && W.refresh) { try { await W.refresh(); } catch (err) {} }
    const E = window.BarStockEvents;
    if (E && E.emit) { E.emit('inventoryUpdated', { source: 'undo-restart' }); E.emit('ordersUpdated', { source: 'undo-restart' }); }
    if (typeof window.render === 'function') { try { window.render(); } catch (err) {} }
    return aviso ? { ok: true, productos: poner.length, aviso } : { ok: true, productos: poner.length };
  }

  // ── Las palabras, UNA vez para el teléfono y el escritorio ───────────
  const NY = 'America/New_York';
  function dia(x) {
    const d = new Date(x);
    return isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: NY }).replace(',', '');
  }
  function cuando(x) {
    const d = new Date(x);
    return isNaN(d.getTime()) ? '' : dia(x) + ', ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: NY });
  }
  function nombresOrdenes(e) {
    const vs = [];
    (e.ordenes || []).forEach(o => { const v = String(o.vendor || '').trim(); if (v && !vs.includes(v)) vs.push(v); });
    return vs;
  }
  function textos(e) {
    const n = (e.ordenes || []).length, vs = nombresOrdenes(e);
    const ord = n ? (n === 1 ? '1 order' : n + ' orders') + ' went out since' + (vs.length ? ': ' + vs.join(' and ') : '') + '.' : '';
    return {
      k: 'This week · restarted, not counted',
      titulo: 'Restarted ' + cuando(e.inicio),
      cuerpo: 'On hand went to 0 and no count was closed after it.' + (ord ? ' ' + ord : ''),
      boton: 'Undo restart'
    };
  }
  // La pregunta (BarStockDialog.confirmar), la misma forma que Skip week.
  function pregunta(e) {
    const n = (e.ordenes || []).length;
    const filas = [
      { k: 'On hand', v: 'back to ' + dia(e.conteo) + ' · ' + e.productos + ' products' },
      { k: 'This week', v: 'skipped, Live counts from ' + dia(e.conteo) },
      { k: 'Orders', v: n ? (n === 1 ? '1 stays' : n + ' stay') + ' in this week' : 'nothing to keep' }
    ];
    if (e.contando) filas.push({ k: 'Paused count', v: 'dropped' });
    return {
      titulo: 'Undo the restart?',
      cuerpo: 'The week stays open. Nothing is counted again.',
      filas,
      nota: 'On hand comes from the backup saved right before the restart.',
      ok: 'Undo restart', cancelar: 'Cancel'
    };
  }

  window.BarStockUndoRestart = { estado, estadoYa, deshacer, textos, pregunta, puede };
})();
