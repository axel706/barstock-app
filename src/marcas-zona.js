(() => {
  if (window.BarStockMarcasZona) return;

  // ── La línea punteada, por zona (Axel, 2026-12-26) ───────────────────
  //
  // Al contar una abierta, una línea punteada dice dónde quedó el conteo
  // pasado, para que si no se vendió nada se deje igual. Salía la misma en
  // el Closet, en la barra y en la cava: "No distingue de zonas y creo que
  // debería ser por zonas… si guardé tres Tito's en 0.4, 0.7, 0.6 en main
  // bar, esas sugerencias deberían aparecer cuando estoy contando main bar".
  //
  // ── De dónde sale la zona de cada abierta ────────────────────────────
  //
  // El conteo cerrado guarda dos cosas: las abiertas del producto
  // (inventory_items.last_opens, sin zona) y cuántas botellas hubo en cada
  // zona (count_zones, con decimales). Las selladas son enteras, así que
  // los decimales de cada zona dicen qué abiertas son suyas: con 0.35 y 0.2
  // abiertas, Main Bar 1.35 y Wine Cellar 2.2 sólo se reparten de una
  // manera. Eso no es adivinar: si caben DOS repartos distintos, o ninguno,
  // no se enseña ninguna línea. "No inventes marcas."
  //
  // Además, al cerrar, este dispositivo guarda el reparto exacto: con él no
  // hay nada que deducir. Se usa sólo si coincide con last_opens; si otro
  // teléfono cerró un conteo después, no coincide y se deduce como arriba.
  //
  // ── Por qué hay que leer count_zones ANTES de contar ─────────────────
  //
  // Se reescribe cada dos minutos MIENTRAS se cuenta (zones.sincronizar).
  // Lo de la semana pasada se guarda aquí en cuanto se abre el primer
  // producto, y una fila más nueva que el principio de este conteo nunca
  // pasa por "la semana pasada".
  //
  // Sin zonas configuradas no cambia nada: la línea es la de siempre. No es
  // Realtime, no escribe en la base y no hay tabla nueva.

  const LS_PREVIO = 'bs_zonas_previas_', LS_EXACTO = 'bs_abiertas_zona_', LS_TAM = 'bs_abiertas_tam_';
  const TOPE = 8;                         // más abiertas que esto no se reparten
  const cfg = () => window.BARSTOCK_CONFIG || {};
  const clave = (p) => p + (cfg().ACCOUNT_ID || 'acc') + '__' + (cfg().LOCATION_NAME || 'loc');
  const norm = (z) => String(z || '').trim().toLowerCase();
  const cien = (n) => Math.round((Number(n) || 0) * 100);
  const Z = () => window.BarStockZones;
  const S = () => window.BarStockCountSession;
  const leerLS = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const guardarLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* lleno */ } };

  // ── El reparto, sin red ──────────────────────────────────────────────
  // abiertas: [0.35, 0.2] · zonas: { 'Main Bar': 1.35, … } → { 'Main Bar':
  // [0.35], … } o null si no cuadra o cabe más de uno. Dos abiertas en el
  // mismo nivel son iguales: cambiarlas de sitio no es otro reparto.
  function repartir(abiertas, zonas) {
    const xs = (abiertas || []).map(cien).filter(n => n > 0), ks = Object.keys(zonas || {}).filter(k => cien(zonas[k]) > 0);
    if (!xs.length || !ks.length || xs.length > TOPE) return null;
    const total = ks.map(k => cien(zonas[k])), suma = ks.map(() => 0), donde = new Array(xs.length);
    const vistos = new Map();
    const firma = () => ks.map((k, j) => xs.filter((_, i) => donde[i] === j).sort((a, b) => a - b).join(',')).join('|');
    (function poner(i) {
      if (vistos.size > 1) return;
      if (i === xs.length) {
        if (ks.every((k, j) => (total[j] - suma[j]) % 100 === 0)) { const s = firma(); if (!vistos.has(s)) vistos.set(s, donde.slice()); }
        return;
      }
      for (let j = 0; j < ks.length; j++) {
        if (suma[j] + xs[i] > total[j]) continue;
        donde[i] = j; suma[j] += xs[i];
        poner(i + 1);
        suma[j] -= xs[i];
      }
    })(0);
    if (vistos.size !== 1) return null;
    const r = vistos.values().next().value, out = {};
    ks.forEach((k, j) => { out[k] = xs.filter((_, i) => r[i] === j).map(n => n / 100); });
    return out;
  }
  const iguales = (a, b) => a.length === b.length &&
    a.map(cien).sort((x, y) => x - y).join() === b.map(cien).sort((x, y) => x - y).join();

  // ── Lo de la semana pasada, antes de que se pise ─────────────────────
  // En la memoria vale mientras se cuenta. Sin conteo en curso, diez
  // minutos: una app que se queda abierta días enseñaría lo de otro conteo.
  const VIDA = 10 * 60e3;
  let _de = null, _previo = null, _pidiendo = null, _t = 0;
  function preparar() {
    const k = clave(LS_PREVIO);
    if (_de === k && _previo && ((S() && S().exists && S().exists()) || Date.now() - _t < VIDA)) return Promise.resolve(true);
    if (_pidiendo && _pidiendo.k === k) return _pidiendo.p;
    const p = (async () => {
      if (Z() && Z().cargar) await Z().cargar();
      if (!Z() || !Z().activas()) return false;
      const id = await window.BarStockParIntelligence.fetchLocationId();
      const filas = await window.BarStockRest.leerTodo('count_zones?location_id=eq.' + id +
        '&select=item_name,zone,bottles,counted_at&order=item_name.asc,zone.asc');
      if (clave(LS_PREVIO) !== k) return false;         // cambió de restaurante
      const empezo = S() && S().exists && S().exists() ? S().startedAt() : null;
      const guardado = leerLS(k);
      _previo = armarPrevio(filas, empezo, guardado);
      _de = k; _t = Date.now();
      guardarLS(k, { conteo: empezo, zonas: _previo });
      return true;
    })().catch(e => { console.warn('[marcas-zona] sin lo de la semana pasada', e); return false; })
      .finally(() => { _pidiendo = null; });
    _pidiendo = { k, p };
    return p;
  }
  // Una fila escrita DESDE que empezó este conteo es de este conteo: de ese
  // producto vale lo que se guardó antes, si se guardó para éste.
  function armarPrevio(filas, empezo, guardado) {
    const out = {}, nuevos = new Set(), t0 = empezo ? Date.parse(empezo) : Infinity;
    for (const f of filas || []) {
      if (!f || !f.item_name || !f.zone) continue;
      if (Date.parse(f.counted_at) >= t0) { nuevos.add(f.item_name); continue; }
      (out[f.item_name] = out[f.item_name] || {})[f.zone] = Number(f.bottles) || 0;
    }
    // Lo guardado sirve si es del mismo conteo, o de justo antes de empezarlo.
    const vale = guardado && guardado.zonas && (!guardado.conteo || guardado.conteo === empezo);
    if (empezo && vale) for (const k of Object.keys(guardado.zonas)) if (nuevos.has(k) || !out[k]) out[k] = guardado.zonas[k];
    if (empezo) for (const k of nuevos) if (!vale || !guardado.zonas[k]) delete out[k];
    return out;
  }

  // ── Las abiertas de un producto en una zona ──────────────────────────
  // Siempre un array; vacío = sin línea: zona nueva, producto que no estaba
  // ahí, o un conteo viejo del que no se sabe la zona.
  function de(item, zona, abiertas) {
    const xs = Array.isArray(abiertas) ? abiertas.map(Number).filter(n => isFinite(n) && n > 0) : [];
    if (!xs.length || !zona) return [];
    const ex = (leerLS(clave(LS_EXACTO)) || {})[item];
    const r = ex && iguales([].concat(...Object.values(ex)), xs) ? ex
      : _de === clave(LS_PREVIO) && _previo ? repartir(xs, _previo[item]) : null;
    if (!r) return [];
    const k = Object.keys(r).find(z => norm(z) === norm(zona));
    return k ? r[k].slice() : [];
  }

  // ── De qué tamaño era cada abierta (2026-12-27) ──────────────────────
  //
  // last_opens guarda fracciones sueltas: 0.40 no dice si era la de litro
  // o la de 750. Al cerrar, este dispositivo apunta el tamaño de cada una
  // si hubo de más de uno. Sin apunte (cerró otro teléfono, o un conteo de
  // antes) se supone que eran del que se ordena, que es lo que se contaba.
  function deTamano(item, marcas, abiertas, ml, orden) {
    const xs = Array.isArray(marcas) ? marcas.map(Number) : [];
    const ap = (leerLS(clave(LS_TAM)) || {})[item];
    if (!ap || !iguales(ap.map(a => a[0]), (abiertas || []).map(Number))) return ml === orden ? xs : [];
    const quedan = ap.filter(a => a[1] === ml).map(a => cien(a[0]));
    return xs.filter(n => { const i = quedan.indexOf(cien(n)); if (i < 0) return false; quedan.splice(i, 1); return true; });
  }
  function guardarTam(items) {
    const k = clave(LS_TAM), todo = leerLS(k) || {};
    for (const item of items || []) {
      const row = ((window.state && window.state.master) || []).find(r => r.item === item);
      const orden = Number(row && row.bottleSizeMl) || 750, ap = [];
      for (const p of S().passesOf(item)) for (const n of p.opens || []) if (n > 0) ap.push([n, Number(p.sizeMl) || orden]);
      if (ap.some(a => a[1] !== orden)) todo[item] = ap; else delete todo[item];
    }
    guardarLS(k, todo);
  }

  // ── Al cerrar el conteo ──────────────────────────────────────────────
  // El reparto exacto de lo contado. Una pasada sin zona deja el producto
  // fuera: no se sabe dónde estaba. Lo no contado conserva el suyo.
  function guardar(items) {
    if (S()) guardarTam(items);
    if (!Z() || !Z().activas() || !S()) return;
    const k = clave(LS_EXACTO), todo = leerLS(k) || {};
    for (const item of items || []) {
      const r = {}; let sin = false;
      for (const p of S().passesOf(item)) {
        const ab = (p.opens || []).filter(n => n > 0);
        if (!ab.length) continue;
        if (!p.zona) { sin = true; break; }
        r[p.zona] = (r[p.zona] || []).concat(ab);
      }
      if (sin || !Object.keys(r).length) delete todo[item]; else todo[item] = r;
    }
    guardarLS(k, todo);
    try { localStorage.removeItem(clave(LS_PREVIO)); } catch (e) { /* nada */ }
    _previo = null; _de = null;
  }

  window.BarStockMarcasZona = { repartir, armarPrevio, preparar, de, deTamano, guardar,
    _poner: (previo) => { _previo = previo; _de = clave(LS_PREVIO); _t = Date.now(); } };
})();
