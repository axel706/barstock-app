(() => {
  if (window.BarStockGroceries) return;

  // ── Groceries: lo que no es alcohol ──────────────────────────────────
  //
  // Axel, 2027-01-01: Will's & Bill's cuenta cada semana lo que no es
  // alcohol (café, jugos, latas, syrups) en una hoja de papel. Lo quiere
  // en la app "para no crear una app nueva", pero "independiente del
  // conteo de alcohol". Plan aprobado: una sección propia por locación,
  // con su switch en Settings › Counting y su tarjeta en el Home.
  //
  // ── La regla que lo sostiene ────────────────────────────────────────
  //
  // Esto NO es inventario del bar. Nada de aquí lee `state.master`,
  // `inventory_items` ni Toast, y ninguna pantalla del bar lee estas
  // tablas: si el café entrara en el maestro, saldría en las órdenes, en
  // el correo de la mañana y en el dinero del estante. Lo vigila
  // tools/test-groceries.js.
  //
  // Vive en `groceries_settings` y `groceries_items` (migración 070).
  // Sin ellas, `hay` es false y ni el switch ni la tarjeta salen.
  //
  // Aquí, el switch, la lista y el par. Los conteos, en groceries-count.js
  // (fase 2), y las órdenes, en groceries-order.js (fase 3): las dos hablan
  // con la nube por este mismo sitio (`nube`).
  //
  // ── La misma máquina para cada categoría de HouStock ────────────────
  //
  // Axel, 2027-01-01: "ejemplo groceries, supplies, food depende que
  // categorias y productos agreguemos". Supplies se lista, se cuenta y se
  // pide igual que Groceries, así que no hay otra copia de esto: `crear`
  // hace una máquina más, con sus tablas, su filtro y su copia en el
  // teléfono. `de` dice cuáles: { tabla, donde, extra, copia, kit }. Quien
  // las hace y las guarda es house-categorias.js. `BarStockGroceries` a
  // secas es la de siempre, en sus tablas, y es lo único que ve el bar.
  // Igual en groceries-count.js, -order.js y -use.js.

  const UNIDADES = [
    { k: 'each', n: 'Each' }, { k: 'case', n: 'Case' }, { k: 'box', n: 'Box' },
    { k: 'bag', n: 'Bag' }, { k: 'gallon', n: 'Gallon' }
  ];
  // Las de papel y limpieza: sólo las aceptan las tablas de la 076.
  const DE_LA_CASA = [{ k: 'roll', n: 'Roll' }, { k: 'pack', n: 'Pack' }];
  const nombreUnidad = (k) => (UNIDADES.concat(DE_LA_CASA).find(u => u.k === k) || UNIDADES[0]).n;
  const norm = (s) => String(s || '').trim().replace(/\s+/g, ' ');
  const igual = (a, b) => norm(a).toLowerCase() === norm(b).toLowerCase();

  const cfg = () => window.BARSTOCK_CONFIG || {};
  const locacion = () => cfg().LOCATION_NAME || '';

  function crear(de) {

  // ── El estado, de UNA locación ───────────────────────────────────────
  //
  // `listo` es que la nube contestó; antes, lo que haya es la copia de
  // este teléfono, para que la tarjeta no aparezca tarde en el Home.
  let E = null, _cargando = null, _cuando = 0;
  const vacio = (loc) => ({ loc, locId: null, listo: false, hay: false, fallo: '', encendido: false, items: [] });

  const claveCopia = (loc) => de.copia + loc;
  function copia(loc) {
    try {
      const c = JSON.parse(localStorage.getItem(claveCopia(loc)) || 'null');
      if (c && Array.isArray(c.items)) return Object.assign(vacio(loc), { hay: true, encendido: !!c.encendido, items: c.items });
    } catch (e) { /* una copia rota es como no tenerla */ }
    return vacio(loc);
  }
  function guardarCopia() {
    try { localStorage.setItem(claveCopia(E.loc), JSON.stringify({ encendido: E.encendido, items: E.items })); } catch (e) {}
  }
  // Cambiar de locación cambia todo esto: nunca se enseña la lista de otra.
  function estado() {
    const loc = locacion();
    if (!E || E.loc !== loc) { E = copia(loc); _cargando = null; _cuando = 0; }
    return E;
  }

  const _oyentes = new Set();
  const alCambiar = (fn) => { _oyentes.add(fn); return () => _oyentes.delete(fn); };
  const avisar = () => _oyentes.forEach(f => { try { f(); } catch (e) { console.warn('[groceries]', e); } });

  // ── Hablar con la nube ───────────────────────────────────────────────

  const faltaTabla = (t) => t.includes(de.tabla) && /(does not exist|schema cache|Could not find)/i.test(t);

  async function pedir(ruta, op) {
    const c = cfg();
    const r = await fetch(c.SUPABASE_URL + '/rest/v1/' + ruta, Object.assign({}, op, {
      headers: Object.assign({ 'Content-Type': 'application/json', apikey: c.SUPABASE_KEY,
        Authorization: 'Bearer ' + c.SUPABASE_KEY, Prefer: 'return=representation' }, (op && op.headers) || {})
    }));
    const txt = await r.text();
    if (!r.ok) {
      const mal = (t, codigo) => Object.assign(new Error(t), { codigo });
      if (/23505|duplicate key/.test(txt)) throw mal('That product is already in this group.', 'repetido');
      if (r.status === 401 || r.status === 403 || /42501|row-level security/.test(txt)) throw mal('Your account can’t change this list.', 'niega');
      throw mal(txt || ('Error ' + r.status), 'otro');
    }
    const filas = txt ? JSON.parse(txt) : [];
    // Con las reglas de la base, cambiar una fila que no te toca contesta
    // 200 y CERO filas. Darlo por guardado sería mentir.
    if (!Array.isArray(filas) || !filas.length) throw Object.assign(new Error('Nothing was saved. Your account may not be able to change this list.'), { codigo: 'niega' });
    return filas;
  }

  async function idLocacion(loc) {
    const f = await window.BarStockRest.leerTodo('locations?account_id=eq.' + encodeURIComponent(cfg().ACCOUNT_ID || 'wjm-hospitality') +
      '&name=eq.' + encodeURIComponent(loc) + '&select=id&order=id.asc');
    if (!f.length) throw new Error('Location not found: ' + loc);
    return f[0].id;
  }

  const limpio = (x) => ({ id: x.id, name: x.name, section: x.section, unit: x.unit || 'each',
    par: x.par == null ? null : Number(x.par), sort: Number(x.sort) || 0, active: x.active !== false });
  const orden = (a, b) => a.sort - b.sort || a.name.localeCompare(b.name);

  // `fuerza`: al abrir la pantalla. Sin ella, una lectura cada 5 minutos:
  // el Home la llama en cada pintado.
  const CADA = 5 * 60 * 1000;
  function cargar(fuerza) {
    const e = estado();
    if (_cargando) return _cargando;
    if (!fuerza && _cuando && Date.now() - _cuando < CADA) return Promise.resolve(e);
    if (!e.loc || !cfg().SUPABASE_URL || !window.BarStockRest) return Promise.resolve(e);
    const p = (async () => {
      const antes = JSON.stringify([e.listo, e.hay, e.fallo, e.encendido, e.items]);
      try {
        const id = e.locId || await idLocacion(e.loc);
        const [s, it] = await Promise.all([
          de.extra ? [{ enabled: true }] : window.BarStockRest.leerTodo('groceries_settings?location_id=eq.' + id + '&select=enabled&order=location_id.asc'),
          window.BarStockRest.leerTodo(de.tabla + 'items?location_id=eq.' + id + de.donde + '&active=eq.true&select=id,name,section,unit,par,sort,active&order=sort.asc,id.asc')
        ]);
        if (e !== E) return E;            // se cambió de locación mientras tanto
        Object.assign(e, { locId: id, listo: true, hay: true, fallo: '', encendido: !!(s[0] && s[0].enabled), items: it.map(limpio).sort(orden) });
        guardarCopia();
      } catch (err) {
        if (e !== E) return E;
        const t = String((err && err.message) || err);
        // Sin las tablas, o sin sesión: como si no existiera. Cualquier
        // otro fallo se queda con lo que había y lo dice la pantalla.
        if (faltaTabla(t)) Object.assign(e, { hay: false, listo: true, encendido: false, items: [] });
        else e.fallo = /permission denied|42501|JWT/i.test(t) ? 'Sign in again to see this list.' : 'Could not reach the cloud.';
      }
      _cuando = Date.now();
      if (antes !== JSON.stringify([e.listo, e.hay, e.fallo, e.encendido, e.items])) avisar();
      return e;
    })().finally(() => { if (_cargando === p) _cargando = null; });
    _cargando = p;
    return p;
  }

  async function conLocacion() {
    const e = estado();
    if (!e.locId) e.locId = await idLocacion(e.loc);
    return e;
  }
  const ahora = () => new Date().toISOString();
  const guardado = (e) => { if (e === E) { e.items.sort(orden); guardarCopia(); avisar(); } };

  // El switch: de la locación, no de este teléfono. Apagarlo sólo quita
  // la tarjeta; la lista se queda.
  async function encender(on) {
    const e = await conLocacion();
    await pedir('groceries_settings?on_conflict=location_id', { method: 'POST',
      headers: { Prefer: 'return=representation,resolution=merge-duplicates' },
      body: JSON.stringify([{ location_id: e.locId, enabled: !!on, updated_at: ahora() }]) });
    e.encendido = !!on; e.hay = true;
    guardado(e);
  }

  // Un par vacío o en cero es "no tiene": con cero, la orden nunca lo
  // pediría y nadie sabría por qué.
  const parDe = (v) => { const n = Number(v); return v === '' || v == null || !isFinite(n) || n <= 0 ? null : n; };

  async function guardar(id, cambio) {
    const e = await conLocacion();
    const x = e.items.find(i => i.id === id);
    if (!x) throw new Error('That product is no longer on the list.');
    const c = {};
    if ('name' in cambio) c.name = norm(cambio.name);
    if ('section' in cambio) c.section = norm(cambio.section);
    if ('unit' in cambio) c.unit = cambio.unit;
    if ('par' in cambio) c.par = parDe(cambio.par);
    if ('name' in c && !c.name) throw new Error('Give it a name.');
    const [f] = await pedir(de.tabla + 'items?id=eq.' + encodeURIComponent(id), { method: 'PATCH',
      body: JSON.stringify(Object.assign(c, { updated_at: ahora() })) });
    Object.assign(x, limpio(f));
    guardado(e);
    return x;
  }

  // Uno quitado antes vuelve con su historia en vez de nacer otra vez: dos
  // filas del mismo producto partirían su uso en dos.
  async function agregar(n) {
    const e = await conLocacion();
    const name = norm(n.name), section = norm(n.section);
    if (!name) throw new Error('Give it a name.');
    if (!section) throw new Error('Pick a group.');
    if (e.items.some(i => igual(i.name, name) && igual(i.section, section))) throw new Error('“' + name + '” is already in ' + section + '.');
    const datos = { name, section, unit: n.unit || 'each', par: parDe(n.par), active: true, updated_at: ahora() };
    const fuera = (await window.BarStockRest.leerTodo(de.tabla + 'items?location_id=eq.' + e.locId + de.donde +
      '&active=eq.false&select=id,name,section&order=id.asc')).find(i => igual(i.name, name) && igual(i.section, section));
    // Al final de su grupo, o de la lista si el grupo es nuevo.
    const del = e.items.filter(i => igual(i.section, section));
    datos.sort = Math.max(0, ...(del.length ? del : e.items).map(i => i.sort)) + (del.length ? 1 : 10);
    const [f] = fuera
      ? await pedir(de.tabla + 'items?id=eq.' + encodeURIComponent(fuera.id), { method: 'PATCH', body: JSON.stringify(datos) })
      : await pedir(de.tabla + 'items', { method: 'POST', body: JSON.stringify([Object.assign({ location_id: e.locId }, de.extra, datos)]) });
    const x = limpio(f);
    e.items.push(x);
    guardado(e);
    return x;
  }

  async function quitar(id) {
    const e = await conLocacion();
    await pedir(de.tabla + 'items?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify({ active: false, updated_at: ahora() }) });
    e.items = e.items.filter(i => i.id !== id);
    guardado(e);
  }

  // Los grupos, en el orden de la hoja.
  const grupos = () => { const s = []; estado().items.forEach(i => { if (!s.includes(i.section)) s.push(i.section); }); return s; };

  // Coca Cola está en botella y en lata: suelto, el nombre no dice cuál.
  // En el conteo, en la orden, en el correo y en el PDF, el mismo.
  const nombreDe = (i) => estado().items.filter(x => igual(x.name, i.name)).length > 1 ? i.name + ', ' + i.section.toLowerCase() : i.name;
  const unidadDe = (k, n) => !k || k === 'each' ? '' : (n > 0 && n <= 1 ? k : k === 'box' ? 'boxes' : k + 's');

  // ── El sitio de la tarjeta en el Home ────────────────────────────────
  //
  // Axel, 2027-01-01: "respeta jerarquía actual, iría al fondo, solo
  // segunda los domingos después de las 4 pm… la 1 es el conteo de
  // alcohol… una vez contando se va al final". La hora es la misma del
  // ciclo del bar (home-orden.js, HORA y corte), en Nueva York. Las del
  // bar no se mueven entre ellas: ésta sólo se mete detrás de la primera.
  //
  // De las 4 PM a medianoche: el cambio de hora es a las 2 AM y no toca
  // esas ocho horas.
  function lugar(o) {
    const HO = window.BarStockHomeOrden;
    if (!HO || !HO.corte || (o && o.contado)) return 'fondo';
    const t = o && o.ahora != null ? o.ahora : Date.now();
    return t - HO.corte(t) < (24 - HO.HORA) * 3600e3 ? 'segunda' : 'fondo';
  }
  function colocar(tarjetas, mia, o) {
    if (!mia) return tarjetas;
    if (lugar(o) === 'segunda') tarjetas.splice(Math.min(1, tarjetas.length), 0, mia);
    else tarjetas.push(mia);
    return tarjetas;
  }

  return { estado, cargar, alCambiar, encender, guardar, agregar, quitar, grupos, parDe,
    lugar, colocar, UNIDADES: de.extra ? UNIDADES.concat(DE_LA_CASA) : UNIDADES, nombreUnidad, nombreDe, unidadDe,
    nube: { pedir, conLocacion, faltaTabla } };
  }

  window.BarStockGroceries = Object.assign(crear({ tabla: 'groceries_', donde: '', extra: null, copia: 'bs_groceries_' }), { crear });
})();
