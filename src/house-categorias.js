(() => {
  if (window.BarStockCategorias) return;

  // ── Las categorías de HouStock ───────────────────────────────────────
  //
  // Axel, 2027-01-01, sobre Inventory: "donde ahora ponemos everything y
  // needs fixing irian las categorias, ejemplo groceries, supplies, food
  // depende que categorias y productos agreguemos". Cada locación tiene las
  // suyas, con el nombre que se les ponga (tabla house_categories, 076).
  //
  // Una categoría es un JUEGO de piezas: su lista, sus conteos, sus órdenes
  // y su uso, hechos con las mismas máquinas de Groceries (`crear`, en
  // groceries*.js) sobre las tablas house_*. Groceries es el primero y el
  // único que no vive en esas tablas: sus datos se quedaron donde estaban,
  // y por eso no se renombra, no se mueve y no se quita desde aquí.
  //
  // ── De cuál se habla ────────────────────────────────────────────────
  //
  // Inventory, Counts, Orders y Usage son UNA pantalla cada una, con las
  // categorías arriba. Preguntan aquí por el juego elegido (`actual`), que
  // es el mismo en las cuatro. En el bar es siempre Groceries, y las demás
  // ni se leen: quien no usa HouStock no gasta nada.

  const cfg = () => window.BARSTOCK_CONFIG || {};
  const G = () => window.BarStockGroceries;
  const q = encodeURIComponent;
  const norm = (s) => String(s || '').trim().replace(/\s+/g, ' ');
  const igual = (a, b) => norm(a).toLowerCase() === norm(b).toLowerCase();
  const ahora = () => new Date(Date.now()).toISOString();
  const puede = (k) => { const P = window.BarStockGuest; return !P || !P.puede || P.puede(k); };
  const enCasa = () => { const L = window.BarStockLado; return !!L && L.actual() === 'house'; };
  const LARGO = 30;                   // el tope de la tabla

  const _oyentes = new Set();
  const alCambiar = (fn) => { _oyentes.add(fn); return () => _oyentes.delete(fn); };
  const avisar = () => _oyentes.forEach(f => { try { f(); } catch (e) { console.warn('[categorias]', e); } });

  // ── Los juegos ───────────────────────────────────────────────────────

  const GROCERIES = { k: 'groceries', n: 'Groceries', fija: true, g: () => window.BarStockGroceries, c: () => window.BarStockGroceriesCount,
    o: () => window.BarStockGroceriesOrder, u: () => window.BarStockGroceriesUse };

  // Se hace una vez y se queda: lo contado sin señal vive en el suyo.
  const _juegos = new Map();
  function juego(cat) {
    let j = _juegos.get(cat.id);
    if (!j) {
      j = { k: cat.id, n: cat.name, fija: false };
      const de = { tabla: 'house_', donde: '&category_id=eq.' + q(cat.id), extra: { category_id: cat.id }, copia: 'bs_house_' + cat.id + '_', kit: j };
      const g = window.BarStockGroceries.crear(de), c = window.BarStockGroceriesCount.crear(de), o = window.BarStockGroceriesOrder.crear(de), u = window.BarStockGroceriesUse.crear(de);
      j.g = () => g; j.c = () => c; j.o = () => o; j.u = () => u;
      [g, c, o].forEach(x => x.alCambiar(avisar));
      _juegos.set(cat.id, j);
    }
    j.n = cat.name;
    return j;
  }

  // ── El estado, de UNA locación ───────────────────────────────────────

  let E = null, _cargando = null, _cuando = 0;
  const clave = (loc) => 'bs_house_categorias_' + loc;
  const orden = (a, b) => a.sort - b.sort || a.name.localeCompare(b.name);
  const limpia = (f) => ({ id: f.id, name: f.name, sort: Number(f.sort) || 0 });
  function estado() {
    const loc = cfg().LOCATION_NAME || '';
    if (!E || E.loc !== loc) {
      let c = null;
      try { c = JSON.parse(localStorage.getItem(clave(loc)) || 'null'); } catch (e) { /* una copia rota es como no tenerla */ }
      E = { loc, hay: Array.isArray(c), listo: false, fallo: '', cats: Array.isArray(c) ? c : [] };
      _cargando = null; _cuando = 0;
    }
    return E;
  }
  const guardarCopia = (e) => { try { localStorage.setItem(clave(e.loc), JSON.stringify(e.cats)); } catch (err) {} };

  const juegos = () => [GROCERIES].concat(estado().cats.map(juego));
  // Las que tienen productos. Una recién creada está vacía: la ve quien
  // puede ponerle el primero. Groceries sin lista sólo sale si no hay otra.
  function visibles() {
    const v = juegos().filter(j => j.g().estado().items.length || (!j.fija && puede('editar_productos')));
    return v.length ? v : [GROCERIES];
  }

  // `_fijo`: mientras se cuenta o se pinta una en concreto, no cambia
  // aunque otro teléfono la quite o un aviso abra el bar.
  let _sel = '', _fijo = null;
  function actual() {
    if (_fijo) return _fijo;
    if (!enCasa()) return GROCERIES;
    const v = visibles();
    return v.find(j => j.k === _sel) || v[0];
  }
  function poner(k) { if (_sel !== k) { _sel = k; avisar(); } }
  function fijar(j) { _fijo = j || null; if (j) _sel = j.k; }
  function con(j, fn) { const antes = _fijo; _fijo = j; try { return fn(); } finally { _fijo = antes; } }

  const CADA = 5 * 60 * 1000;
  const leerDentro = (fuerza) => juegos().forEach(j => { if (!j.fija) [j.g(), j.c(), j.o()].forEach(x => x.cargar(fuerza)); });
  function cargar(fuerza) {
    const e = estado();
    if (_cargando) return _cargando;
    if (!fuerza && _cuando && Date.now() - _cuando < CADA) { leerDentro(); return Promise.resolve(e); }
    if (!e.loc || !cfg().SUPABASE_URL || !window.BarStockRest || !G()) return Promise.resolve(e);
    const p = (async () => {
      const foto = () => JSON.stringify([e.hay, e.listo, e.fallo, e.cats]), antes = foto();
      try {
        const { locId } = await G().nube.conLocacion();
        const f = await window.BarStockRest.leerTodo('house_categories?location_id=eq.' + q(locId) + '&active=eq.true&select=id,name,sort&order=sort.asc,id.asc');
        if (e !== E) return E;
        Object.assign(e, { hay: true, listo: true, fallo: '', cats: f.map(limpia).sort(orden) });
        guardarCopia(e);
      } catch (err) {
        if (e !== E) return E;
        // Sin la tabla (la 076 sin correr), como antes: sólo Groceries.
        if (/house_/.test(String((err && err.message) || err))) Object.assign(e, { hay: false, listo: true, cats: [] });
        else e.fallo = 'Could not reach the cloud.';
      }
      _cuando = Date.now();
      leerDentro(fuerza);
      if (antes !== foto()) avisar();
      return e;
    })().finally(() => { if (_cargando === p) _cargando = null; });
    _cargando = p;
    return p;
  }

  // ── Crear, renombrar, ordenar y quitar ───────────────────────────────

  function nombreBueno(n, yo) {
    const name = norm(n);
    if (!name) throw new Error('Give it a name.');
    if (name.length > LARGO) throw new Error('Keep it under ' + (LARGO + 1) + ' letters.');
    if (igual(name, 'groceries') || estado().cats.some(c => c.id !== yo && igual(c.name, name))) throw new Error('There is already a category called ' + name + '.');
    return name;
  }
  const pedir = async (ruta, op) => {
    try { return await G().nube.pedir('house_categories' + ruta, op); }
    catch (e) {
      if (e.codigo === 'repetido') { _cuando = 0; cargar(true); throw new Error('There is already a category with that name.'); }
      throw e.codigo === 'niega' ? new Error('Your account can’t change the categories here.') : e;
    }
  };
  const cambiar = (id, c) => pedir('?id=eq.' + q(id), { method: 'PATCH', body: JSON.stringify(Object.assign(c, { updated_at: ahora() })) });
  const guardado = (e) => { e.cats.sort(orden); guardarCopia(e); if (e === E) avisar(); };

  // Una quitada vuelve con sus productos y su historia si se crea otra con
  // el mismo nombre, como los productos de una lista.
  async function agregar(n) {
    const e = estado(), name = nombreBueno(n);
    const { locId } = await G().nube.conLocacion();
    const fuera = (await window.BarStockRest.leerTodo('house_categories?location_id=eq.' + q(locId) + '&active=eq.false&select=id,name&order=updated_at.desc,id.asc')).find(c => igual(c.name, name));
    const sort = Math.max(0, ...e.cats.map(c => c.sort)) + 10;
    const [f] = fuera ? await cambiar(fuera.id, { name, sort, active: true })
      : await pedir('', { method: 'POST', body: JSON.stringify([{ location_id: locId, name, sort }]) });
    const c = limpia(f);
    e.hay = true;
    e.cats = e.cats.filter(x => x.id !== c.id).concat(c);
    _sel = c.id;
    guardado(e);
    const j = juego(c);
    [j.g(), j.c(), j.o()].forEach(x => x.cargar(true));
    return j;
  }
  const laDe = (id) => { const c = estado().cats.find(x => x.id === id); if (!c) throw new Error('That category is no longer here.'); return c; };
  async function renombrar(id, n) {
    const e = estado(), c = laDe(id), name = nombreBueno(n, id);
    if (name !== c.name) await cambiar(id, { name });
    c.name = name;
    guardado(e);
  }
  async function mover(id, d) {
    const e = estado(), L = e.cats.slice(), i = L.indexOf(laDe(id)), j = i + d;
    if (j < 0 || j >= L.length) return;
    L.splice(j, 0, L.splice(i, 1)[0]);
    // Sólo las que cambian de sitio, y cada una se apunta al quedar.
    for (const [k, c] of L.entries()) { const s = (k + 1) * 10; if (c.sort !== s) { await cambiar(c.id, { sort: s }); c.sort = s; } }
    guardado(e);
  }
  async function quitar(id) {
    const e = estado(), c = laDe(id), J = juego(c);
    await J.c().cargar(true);
    if (J.c().estado().cuenta) throw new Error(c.name + ' has a count in progress. Finish it or discard it first.');
    await cambiar(id, { active: false });
    e.cats = e.cats.filter(x => x.id !== id);
    guardado(e);
  }

  window.BarStockCategorias = { estado, cargar, alCambiar, juegos, visibles, actual, poner, fijar, con, agregar, renombrar, mover, quitar, LARGO };
})();
