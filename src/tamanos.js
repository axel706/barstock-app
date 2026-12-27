(() => {
  if (window.BarStockTamanos) return;

  // ── Un producto, varios tamaños (Axel, 2026-12-27) ───────────────────
  //
  // "Tengo Captain Morgan de 750 y tengo botellas de 1 litro. Y yo
  // simplemente por evitar conflicto las cuento todas como de 1 litro."
  // Lámina "Un producto, varios tamaños", opción 1. El conteo ya sumaba en
  // mililitros y cada código de barras ya podía llevar su tamaño (013);
  // lo que faltaba es que el PRODUCTO supiera qué tamaños tiene, para
  // poder escogerlo contando por NOMBRE, que es como él cuenta.
  //
  // Los tamaños de un producto son tres cosas juntas:
  //   · el que se ordena (inventory_items.bottle_size_ml): la unidad de
  //     todo (on hand, par, órdenes). Va siempre primero y aquí no se
  //     cambia: lo cambia el selector de botella.
  //   · los que se añaden en la ficha (item_sizes, migración 065).
  //   · los que ya dijo un código de barras (item_barcodes.size_ml).
  //
  // ── Sin la 065, nada ─────────────────────────────────────────────────
  // La tabla la crea él a mano. Hasta entonces hay() es false, de()
  // devuelve una lista vacía y el panel y la ficha son los de siempre. No
  // se adivina: sólo cuenta como "no está" la respuesta que lo dice (404).
  // Cualquier otro fallo deja lo último que se leyó en este teléfono, que
  // en un almacén sin señal es lo que hace falta para seguir contando.
  //
  // No es Realtime, no toca on_hand ni ninguna cuenta.

  const LS = 'bs_tamanos_';
  const VIDA = 5 * 60e3;
  const LISTA = [50, 187, 200, 250, 330, 355, 375, 473, 500, 700, 750, 1000, 1500, 1750, 3000, 4000, 5000];
  const cfg = () => window.BARSTOCK_CONFIG || {};
  const clave = () => LS + (cfg().ACCOUNT_ID || 'acc') + '__' + (cfg().LOCATION_NAME || 'loc');
  const norm = (x) => typeof window.normalizeName === 'function'
    ? window.normalizeName(x || '') : String(x == null ? '' : x).trim().toLowerCase();

  // { k, hay, puestos: {nombre: [ml]}, codigos: {nombre: [ml]} }
  let _d = null, _t = 0, _pidiendo = null;

  function datos() {
    const k = clave();
    if (_d && _d.k === k) return _d;
    let g = null;
    try { g = JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { g = null; }
    _t = 0;
    _d = { k, hay: !!(g && g.hay), puestos: (g && g.puestos) || {}, codigos: (g && g.codigos) || {} };
    return _d;
  }
  function guardar(d) {
    _d = d;
    try { localStorage.setItem(d.k, JSON.stringify({ hay: d.hay, puestos: d.puestos, codigos: d.codigos })); } catch (e) { /* lleno */ }
  }
  function agrupar(filas) {
    const out = {};
    for (const f of filas || []) {
      const ml = Number(f && f.size_ml);
      if (!f || !f.item_name || !(ml > 0)) continue;
      const a = out[f.item_name] = out[f.item_name] || [];
      if (!a.includes(ml)) a.push(ml);
    }
    return out;
  }
  const cab = (mas) => Object.assign({ apikey: cfg().SUPABASE_KEY, Authorization: 'Bearer ' + cfg().SUPABASE_KEY }, mas || {});
  const rest = (r) => cfg().SUPABASE_URL + '/rest/v1/' + r;

  let _loc = null;
  async function locacion() {
    const n = cfg().LOCATION_NAME || '';
    if (_loc && _loc.n === n) return _loc.id;
    const id = await window.BarStockParIntelligence.fetchLocationId();
    _loc = { n, id };
    return id;
  }

  // Lee la tabla. Devuelve si hay tamaños que enseñar. Nunca lanza.
  function cargar(aFuerza) {
    const d0 = datos(), k = d0.k;
    if (!aFuerza && _t && Date.now() - _t < VIDA) return Promise.resolve(d0.hay);
    if (_pidiendo && _pidiendo.k === k) return _pidiendo.p;
    const p = (async () => {
      const id = await locacion();
      // La primera pregunta es si la tabla existe. Con un sólo renglón:
      // la lista entera la lee leerTodo, por páginas.
      const r = await fetch(rest('item_sizes?location_id=eq.' + id + '&select=item_name&limit=1'), { headers: cab() });
      if (r.status === 404) {
        if (clave() === k) { guardar({ k, hay: false, puestos: {}, codigos: {} }); _t = Date.now(); }
        return false;
      }
      if (!r.ok) throw new Error('item_sizes ' + r.status);
      const R = window.BarStockRest;
      const [a, b] = await Promise.all([
        R.leerTodo('item_sizes?location_id=eq.' + id + '&select=item_name,size_ml&order=item_name.asc,size_ml.asc'),
        R.leerTodo('item_barcodes?account_id=eq.' + encodeURIComponent(cfg().ACCOUNT_ID || 'wjm-hospitality') +
          '&size_ml=not.is.null&select=upc,item_name,size_ml&order=upc.asc')
      ]);
      if (clave() !== k) return false;                    // cambió de restaurante
      guardar({ k, hay: true, puestos: agrupar(a), codigos: agrupar(b) });
      _t = Date.now();
      return true;
    })().catch(e => { console.warn('[tamanos] me quedo con lo último leído', e); return datos().hay; })
      .finally(() => { _pidiendo = null; });
    _pidiendo = { k, p };
    return p;
  }

  const hay = () => datos().hay;

  // Un nombre exacto gana; si no, el mismo criterio de "mismo nombre" del
  // escáner (un apóstrofo tipográfico no hace otro producto).
  function deMapa(m, item) {
    if (m[item]) return m[item];
    const n = norm(item), k = n && Object.keys(m).find(x => norm(x) === n);
    return k ? m[k] : [];
  }

  // [{ ml, orden, puesto }]: el que se ordena primero, los demás de menor a
  // mayor. `puesto`: se añadió en la ficha y se puede quitar ahí. Vacío si
  // no hay tabla o el producto no dice qué tamaño se ordena: sin eso no se
  // sabe cuánto vale otra botella.
  function de(row) {
    const base = Number(row && row.bottleSizeMl) || 0;
    if (!base || !hay()) return [];
    const d = datos(), puestos = deMapa(d.puestos, row.item), codigos = deMapa(d.codigos, row.item);
    const otros = Array.from(new Set(puestos.concat(codigos))).filter(ml => ml !== base).sort((a, b) => a - b);
    return [{ ml: base, orden: true, puesto: false }]
      .concat(otros.map(ml => ({ ml, orden: false, puesto: puestos.includes(ml), codigo: codigos.includes(ml) })));
  }

  // Cuánto vale una botella de `ml` en botellas de `base`: 0.75, 1.33.
  function vale(ml, base) { return Math.round((Number(ml) || 0) / (Number(base) || 1) * 100) / 100; }

  // "750 ml", "1 L", "1.75 L". La misma regla que el panel y el escáner.
  function txt(ml) {
    const n = Number(ml) || 0;
    if (!n) return '';
    return n < 1000 ? n + ' ml' : Number((n / 1000).toFixed(2)) + ' L';
  }

  // Dice si se guardó DE VERDAD: con RLS, una escritura negada contesta
  // "bien" sin haber escrito nada. Por eso pide la fila de vuelta.
  async function escribir(metodo, ruta, cuerpo) {
    const r = await fetch(rest(ruta), {
      method: metodo,
      headers: cab({ 'Content-Type': 'application/json',
        Prefer: (metodo === 'POST' ? 'resolution=ignore-duplicates,' : '') + 'return=representation' }),
      body: cuerpo ? JSON.stringify(cuerpo) : undefined
    });
    if (!r.ok) throw new Error(await r.text().catch(() => 'error ' + r.status));
    return r.json().catch(() => []);
  }
  function cambiar(item, fn) {
    const d = datos(), puestos = Object.assign({}, d.puestos);
    const k = puestos[item] ? item : Object.keys(puestos).find(x => norm(x) === norm(item)) || item;
    const xs = fn((puestos[k] || []).slice());
    if (xs.length) puestos[k] = xs; else delete puestos[k];
    guardar(Object.assign({}, d, { puestos }));
  }
  async function agregar(item, ml, quien) {
    const n = Number(ml);
    if (!item || !(n > 0)) throw new Error('Pick a size.');
    const id = await locacion();
    await escribir('POST', 'item_sizes?on_conflict=location_id,item_name,size_ml',
      { location_id: id, item_name: item, size_ml: n, created_by: quien || null });
    // Con ignore-duplicates una fila que ya estaba vuelve vacía, igual que
    // una negada: se comprueba leyéndola.
    const f = await (await fetch(rest('item_sizes?location_id=eq.' + id + '&item_name=eq.' + encodeURIComponent(item) +
      '&size_ml=eq.' + n + '&select=size_ml'), { headers: cab() })).json();
    if (!Array.isArray(f) || !f.length) throw new Error('The size was not saved. You may not have access to edit this restaurant.');
    cambiar(item, xs => xs.includes(n) ? xs : xs.concat([n]));
  }
  async function quitar(item, ml) {
    const id = await locacion();
    const f = await escribir('DELETE', 'item_sizes?location_id=eq.' + id + '&item_name=eq.' + encodeURIComponent(item) + '&size_ml=eq.' + Number(ml));
    if (!Array.isArray(f) || !f.length) throw new Error('The size was not removed. You may not have access to edit this restaurant.');
    cambiar(item, xs => xs.filter(x => x !== Number(ml)));
  }

  window.BarStockTamanos = { cargar, hay, de, vale, txt, agregar, quitar, LISTA,
    _poner: (d) => { _d = Object.assign({ k: clave(), hay: true, puestos: {}, codigos: {} }, d); _t = Date.now(); } };
})();
