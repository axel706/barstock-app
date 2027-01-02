(() => {
  if (window.BarStockGroceriesCount) return;

  // ── Contar Groceries ─────────────────────────────────────────────────
  //
  // Axel, 2027-01-01 ("Sí, construye la fase 2"): "se cuenta y ya, la
  // siguiente semana lo mismo". Un número por producto, sin zonas ni
  // botellas. Las pantallas, en mobile-groceries-count.js.
  //
  // ── Primero en el teléfono ──────────────────────────────────────────
  //
  // En el closet no hay señal. Cada número se guarda en este teléfono en
  // el momento y sube cuando se puede (`s` = ya subió). Sólo cerrar pide
  // señal: un conteo cerrado que nadie más ve no está cerrado.
  //
  // El conteo abierto es UNO por locación (índice de la migración 071):
  // otro teléfono sigue el mismo. Si dos lo empiezan sin señal, el
  // segundo en llegar pasa sus números al primero. En el mismo producto
  // vale el último que se guardó.
  //
  // Un conteo cerrado ya no cambia, así que sus números se guardan aquí
  // y no se vuelven a pedir.
  //
  // `null` no es cero: es que no se contó. Cero es que se acabó.
  //
  // Con cada número va `ent`: cuánto entró de ese producto desde su conteo
  // anterior (fase 4, tabla groceries_arrivals). Sin él, vale lo pedido:
  // lo resuelve groceries-use.js, que es quien hace la cuenta del uso.

  const CUANTOS = 12;                 // los conteos cerrados que se enseñan
  const CADA = 5 * 60 * 1000;
  const ahora = () => new Date(Date.now()).toISOString();
  const uuid = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/[x]/g, () => Math.floor(Math.random() * 16).toString(16));

  const leer = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };

  // Una por categoría: ver `crear` en groceries.js.
  function crear(de) {
  const G = () => de.kit.g();
  const N = () => G().nube;
  let E = null, _cargando = null, _cuando = 0, _cola = Promise.resolve();
  const claveCta = (loc) => de.copia + 'conteo_' + loc;
  const claveHist = (loc) => de.copia + 'cerrados_' + loc;

  // hay: existen las tablas. cerrados: del más nuevo al más viejo.
  // nums: { conteo: { producto: cantidad o null } }, sólo de los cerrados.
  // ent: lo mismo, con lo que entró. hayEnt: existe su tabla (074).
  // aviso: algo que hay que decir una vez (un conteo que cerró otro).
  function estado() {
    const loc = G().estado().loc;
    if (!E || E.loc !== loc) {
      const c = leer(claveCta(loc)), h = leer(claveHist(loc)) || {};
      E = { loc, hay: !!h.cerrados, listo: false, sube: '', aviso: '', hayEnt: !!h.ent,
        cerrados: Array.isArray(h.cerrados) ? h.cerrados : [], nums: h.nums || {}, ent: h.ent || {},
        cuenta: c && c.id && c.nums ? c : null };
      _cargando = null; _cuando = 0;
    }
    return E;
  }
  // false si el teléfono no tiene sitio: quien cuenta tiene que saberlo.
  function guardarCuenta(e) {
    try {
      if (e.cuenta) localStorage.setItem(claveCta(e.loc), JSON.stringify(e.cuenta));
      else localStorage.removeItem(claveCta(e.loc));
      return true;
    } catch (err) { return false; }
  }
  function guardarHist(e) {
    try { localStorage.setItem(claveHist(e.loc), JSON.stringify({ cerrados: e.cerrados, nums: e.nums, ent: e.hayEnt ? e.ent : undefined })); } catch (err) {}
  }

  // Los eliminados desde aquí: una lectura que ya iba de camino los
  // traería de vuelta.
  const _borrados = new Set();
  const _oyentes = new Set();
  const alCambiar = (fn) => { _oyentes.add(fn); return () => _oyentes.delete(fn); };
  const avisar = () => _oyentes.forEach(f => { try { f(); } catch (e) { console.warn('[groceries]', e); } });

  // ── El conteo abierto ────────────────────────────────────────────────

  const quien = () => { const P = window.BarStockGuest; return (P && P.nombre && P.nombre()) || null; };
  const n2 = (n) => Math.round(Number(n) * 100) / 100;

  function empezar() {
    const e = estado();
    if (!e.cuenta) { e.cuenta = { id: uuid(), startedAt: ahora(), by: quien(), enNube: false, nums: {} }; guardarCuenta(e); avisar(); }
    return e.cuenta;
  }
  const numero = (id) => { const c = estado().cuenta, x = c && c.nums[id]; return x && x.q != null ? x.q : null; };

  // Guarda en el teléfono y lanza la subida sin esperarla. `q` null quita
  // el número (Undo). `ent` sin decir deja el que hubiera. Devuelve false
  // si no cupo en el teléfono.
  const entrado = (id) => { const c = estado().cuenta, x = c && c.nums[id]; return x && x.ent != null ? x.ent : null; };
  function poner(id, q, ent) {
    const e = estado();
    empezar();
    const antes = e.cuenta.nums[id] || {};
    // undefined no se sube: en el primer conteo nadie dice qué entró.
    e.cuenta.nums[id] = { q: q == null ? null : n2(q), at: ahora(), s: false, ent: ent === undefined ? antes.ent : ent == null ? null : n2(ent) };
    const bien = guardarCuenta(e);
    avisar();
    subir();
    return bien;
  }

  function resumen() {
    const it = G().estado().items, faltan = it.filter(i => numero(i.id) == null);
    return { total: it.length, contados: it.length - faltan.length, faltan, ceros: it.filter(i => numero(i.id) === 0).length };
  }
  const ultimoNumero = () => { const c = estado().cuenta; return c ? Object.values(c.nums).reduce((m, x) => (x.at > m ? x.at : m), c.startedAt) : null; };

  // ── La nube ──────────────────────────────────────────────────────────

  const leerTodo = (r) => window.BarStockRest.leerTodo(r);
  const q = encodeURIComponent;
  const CAMPOS = 'id,status,started_at,started_by,closed_at,closed_by,products,counted,outs';

  // Una cosa a la vez: dos subidas cruzadas pisarían el número nuevo con
  // el viejo. Un fallo no para a la siguiente.
  function enFila(fn) {
    const p = _cola.then(fn, fn);
    _cola = p.catch(() => {});
    return p;
  }

  // El conteo de la nube con ese id, o null.
  const eliminados = (cual) => leerTodo(de.tabla + 'deleted_counts?' + cual + '&select=count_id&order=count_id.asc');
  const conteoDe = async (id) => (await leerTodo(de.tabla + 'counts?id=eq.' + q(id) + '&select=' + CAMPOS + '&order=id.asc'))[0] || null;

  async function crear(e) {
    const c = e.cuenta, { locId } = await N().conLocacion();
    try {
      await N().pedir(de.tabla + 'counts', { method: 'POST',
        body: JSON.stringify([Object.assign({ id: c.id, location_id: locId, started_at: c.startedAt, started_by: c.by }, de.extra)]) });
    } catch (err) {
      if (err.codigo !== 'repetido') throw err;
      // Ya hay uno abierto: el de otro teléfono, o éste mismo si la
      // respuesta anterior se perdió por el camino.
      const a = (await leerTodo(de.tabla + 'counts?location_id=eq.' + q(locId) + de.donde + '&status=eq.open&select=' + CAMPOS + '&order=id.asc'))[0];
      if (!a) return cerradoPorOtro(e, await conteoDe(c.id));
      c.id = a.id; c.startedAt = a.started_at; c.by = a.started_by;
    }
    c.enNube = true;
    guardarCuenta(e);
  }

  // Este conteo ya no está abierto: lo cerró (o lo tiró) otro teléfono.
  // Lo que aquí no había subido se pierde, y hay que decirlo.
  function cerradoPorOtro(e, fila) {
    const sin = Object.values(e.cuenta.nums).filter(x => !x.s && x.q != null).length;
    const que = fila && fila.status === 'discarded' ? 'discarded' : 'closed';
    e.aviso = 'This count was ' + que + (fila && fila.closed_by ? ' by ' + fila.closed_by : ' on another phone') + '.' +
      (sin ? ' ' + sin + (sin === 1 ? ' number' : ' numbers') + ' from this phone did not get in.' : '');
    e.cuenta = null;
    guardarCuenta(e);
    _cuando = 0;
    throw Object.assign(new Error(e.aviso), { codigo: 'cerrado' });
  }

  // Lo que entró, a su tabla. Sin ella (la 074 sin correr), el conteo
  // sigue igual y el uso sale de lo pedido.
  async function subirEnt(e, filas) {
    if (!filas.length) return;
    try {
      await N().pedir(de.tabla + 'arrivals?on_conflict=count_id,item_id', { method: 'POST',
        headers: { Prefer: 'return=representation,resolution=merge-duplicates' }, body: JSON.stringify(filas) });
      e.hayEnt = true;
    } catch (err) { if (!N().faltaTabla(String(err.message))) throw err; e.hayEnt = false; }
  }
  const leerEnt = async (e, ruta) => {
    try { const f = await leerTodo(ruta); e.hayEnt = true; return f; }
    catch (err) { if (!N().faltaTabla(String((err && err.message) || err))) throw err; e.hayEnt = false; return null; }
  };

  // Sube lo que falte y, con `traer`, baja lo que haya puesto otro.
  async function sincronizar(e, traer) {
    const c = e.cuenta;
    if (!c) return;
    const mios = () => Object.entries(c.nums).filter(([, x]) => !x.s);
    if (!c.enNube) {
      if (!mios().some(([, x]) => x.q != null)) return;    // vacío: nadie más tiene que verlo
      await crear(e);
    }
    const van = mios();
    if (van.length) {
      const { locId } = await N().conLocacion();
      try {
        // Antes que los números: si se corta en medio, todo el lote sigue
        // pendiente y vuelve a ir.
        await subirEnt(e, van.filter(([, x]) => x.ent !== undefined).map(([id, x]) => ({ count_id: c.id, item_id: id, location_id: locId, qty: x.ent, at: x.at })));
        await N().pedir(de.tabla + 'numbers?on_conflict=count_id,item_id', { method: 'POST',
          headers: { Prefer: 'return=representation,resolution=merge-duplicates' },
          body: JSON.stringify(van.map(([id, x]) => ({ count_id: c.id, item_id: id, location_id: locId, qty: x.q, at: x.at }))) });
      } catch (err) {
        if (err.codigo === 'niega') { const f = await conteoDe(c.id); if (!f || f.status !== 'open') cerradoPorOtro(e, f); }
        throw err;
      }
      // Lo que cambió mientras subía sigue pendiente.
      van.forEach(([id, x]) => { const y = c.nums[id]; if (y && y.at === x.at) y.s = true; });
      guardarCuenta(e);
    }
    if (!traer) return;
    const f = await conteoDe(c.id);
    if (!f || f.status !== 'open') cerradoPorOtro(e, f);
    const filas = await leerTodo(de.tabla + 'numbers?count_id=eq.' + q(c.id) + '&select=item_id,qty,at&order=item_id.asc');
    const ents = new Map(((await leerEnt(e, de.tabla + 'arrivals?count_id=eq.' + q(c.id) + '&select=item_id,qty&order=item_id.asc')) || []).map(r => [r.item_id, r.qty == null ? null : Number(r.qty)]));
    filas.forEach(r => { const y = c.nums[r.item_id]; if (!y || y.s) c.nums[r.item_id] = { q: r.qty == null ? null : Number(r.qty), at: r.at, s: true, ent: ents.get(r.item_id) }; });
    guardarCuenta(e);
  }

  const sinRed = (err) => err instanceof TypeError || /failed to fetch|load failed|network/i.test(String(err && err.message));

  // La subida de fondo. Lo que no suba se reintenta al siguiente número,
  // al volver la señal y al abrir la pantalla.
  function subir(traer) {
    const e = estado();
    return enFila(async () => {
      if (e !== E || !e.cuenta) return;
      const antes = e.sube;
      try { await sincronizar(e, traer); e.sube = ''; }
      catch (err) { e.sube = err.codigo === 'cerrado' ? '' : sinRed(err) ? 'red' : String((err && err.message) || err); if (err.codigo === 'cerrado') cargar(true); }
      if (e === E && (traer || antes !== e.sube || e.aviso)) avisar();
    });
  }
  const pendientes = () => { const c = estado().cuenta; return c ? Object.values(c.nums).filter(x => !x.s).length : 0; };
  if (window.addEventListener) window.addEventListener('online', () => { if (G() && estado().cuenta) subir(true); });

  // ── Lo que hay en la nube: los cerrados y el abierto ─────────────────

  const limpio = (f) => ({ id: f.id, startedAt: f.started_at, closedAt: f.closed_at, by: f.closed_by || f.started_by || '',
    products: Number(f.products) || 0, counted: Number(f.counted) || 0, outs: Number(f.outs) || 0 });

  function cargar(fuerza) {
    const e = estado();
    if (_cargando) return _cargando;
    if (!fuerza && _cuando && Date.now() - _cuando < CADA) return Promise.resolve(e);
    if (!e.loc || !window.BarStockRest) return Promise.resolve(e);
    const p = (async () => {
      const foto = () => JSON.stringify([e.hay, e.listo, e.cerrados, e.cuenta]);
      const antes = foto();
      try {
        const { locId } = await N().conLocacion();
        // Antes que los conteos: uno eliminado mientras tanto sale a la próxima.
        const fuera = new Set((await eliminados('location_id=eq.' + q(locId))).map(r => r.count_id));
        const filas = await leerTodo(de.tabla + 'counts?location_id=eq.' + q(locId) + de.donde + '&status=in.(open,closed)&select=' + CAMPOS + '&order=started_at.desc,id.asc');
        if (e !== E) return E;
        const cerrados = filas.filter(f => f.status === 'closed' && !fuera.has(f.id) && !_borrados.has(f.id)).map(limpio).sort((a, b) => (a.closedAt < b.closedAt ? 1 : -1)).slice(0, CUANTOS);
        const nuevos = cerrados.filter(c => !e.nums[c.id]);
        if (nuevos.length) {
          const ns = await leerTodo(de.tabla + 'numbers?count_id=in.(' + nuevos.map(c => c.id).join(',') + ')&select=count_id,item_id,qty&order=count_id.asc,item_id.asc');
          if (e !== E) return E;
          nuevos.forEach(c => { e.nums[c.id] = {}; });
          ns.forEach(r => { e.nums[r.count_id][r.item_id] = r.qty == null ? null : Number(r.qty); });
        }
        const sinEnt = cerrados.filter(c => !e.ent[c.id]);
        if (sinEnt.length) {
          const es = await leerEnt(e, de.tabla + 'arrivals?count_id=in.(' + sinEnt.map(c => c.id).join(',') + ')&select=count_id,item_id,qty&order=count_id.asc,item_id.asc');
          if (e !== E) return E;
          if (es) { sinEnt.forEach(c => { e.ent[c.id] = {}; }); es.forEach(r => { if (r.qty != null) e.ent[r.count_id][r.item_id] = Number(r.qty); }); }
        }
        [e.nums, e.ent].forEach(t => Object.keys(t).forEach(id => { if (_borrados.has(id) || !cerrados.some(c => c.id === id)) delete t[id]; }));
        // Otra vez: pudo eliminarse uno mientras se leían sus números.
        e.cerrados = cerrados.filter(c => !_borrados.has(c.id)); e.hay = true; e.listo = true;
        guardarHist(e);
        const ab = filas.find(f => f.status === 'open');
        // Uno empezado en otro teléfono se ve aquí y se puede seguir. Uno
        // de aquí que aún no subió pasa por crear(), que los junta.
        if (ab && !e.cuenta) { e.cuenta = { id: ab.id, startedAt: ab.started_at, by: ab.started_by, enNube: true, nums: {} }; guardarCuenta(e); }
      } catch (err) {
        if (e !== E) return E;
        if (N().faltaTabla(String((err && err.message) || err))) { e.hay = false; e.listo = true; }
      }
      _cuando = Date.now();
      if (antes !== foto()) avisar();
      if (e.cuenta) subir(true);
      return e;
    })().finally(() => { if (_cargando === p) _cargando = null; });
    _cargando = p;
    return p;
  }

  // ── Cerrar y tirar ───────────────────────────────────────────────────
  //
  // `modo`: 'keep' deja sin número lo que faltó; 'zero' lo pone en cero.
  // Se escribe también lo que NO se contó (null): así el conteo cerrado
  // sabe qué había en la lista ese día aunque después cambie.
  function cerrar(modo) {
    const e = estado();
    return enFila(async () => {
      if (e !== E || !e.cuenta) throw new Error('There is no open count.');
      const c = e.cuenta;
      try {
        await G().cargar(true);
        await sincronizar(e, true);
        if (!Object.values(c.nums).some(x => x.q != null)) throw new Error('Nothing counted yet.');
        const t = ahora(), falta = resumen().faltan;
        // Van marcados como sin subir: si el cierre falla a la mitad,
        // volver a intentarlo los manda otra vez. En 'keep' no se tocan.
        const filas = {};
        Object.entries(c.nums).forEach(([id, x]) => { if (x.q != null) filas[id] = x.q; });
        falta.forEach(i => { filas[i.id] = modo === 'zero' ? 0 : null; });
        const { locId } = await N().conLocacion();
        // Puesto en cero también cuenta como encontrado: con lo pedido.
        const ent = {}, U = de.kit.u();
        Object.entries(c.nums).forEach(([id, x]) => { if (x.q != null && x.ent != null) ent[id] = x.ent; });
        if (modo === 'zero' && U) falta.forEach(i => { const n = U.porLlegar(i.id); if (n != null) ent[i.id] = n; });
        if (modo === 'zero') await subirEnt(e, falta.filter(i => i.id in ent).map(i => ({ count_id: c.id, item_id: i.id, location_id: locId, qty: ent[i.id], at: t })));
        if (falta.length) await N().pedir(de.tabla + 'numbers?on_conflict=count_id,item_id', { method: 'POST',
          headers: { Prefer: 'return=representation,resolution=merge-duplicates' },
          body: JSON.stringify(falta.map(i => ({ count_id: c.id, item_id: i.id, location_id: locId, qty: filas[i.id], at: t }))) });
        const v = Object.values(filas), datos = { status: 'closed', closed_at: t, closed_by: quien(), updated_at: t,
          products: v.length, counted: v.filter(x => x != null).length, outs: v.filter(x => x === 0).length };
        const [f] = await N().pedir(de.tabla + 'counts?id=eq.' + q(c.id) + '&status=eq.open', { method: 'PATCH', body: JSON.stringify(datos) });
        if (e !== E) return f.id;
        terminar(e, limpio(f), filas, ent);
        return f.id;
      } catch (err) {
        // ¿Se cerró y lo que se perdió fue la respuesta? Entonces está
        // cerrado, y decir que no haría contarlo otra vez.
        if (err.codigo === 'cerrado') { avisar(); throw err; }
        const f = await conteoDe(c.id).catch(() => null);
        if (f && f.status === 'closed' && e === E) { e.cuenta = null; guardarCuenta(e); _cuando = 0; await cargar(true); avisar(); return f.id; }
        throw sinRed(err) ? new Error('No signal. Your numbers are saved on this phone: try again when it’s back.') : err;
      }
    });
  }
  function terminar(e, c, filas, ent) {
    e.cerrados = [c, ...e.cerrados.filter(x => x.id !== c.id)].slice(0, CUANTOS);
    e.nums[c.id] = filas; e.ent[c.id] = ent;
    e.cuenta = null; e.hay = true; e.sube = '';
    guardarHist(e); guardarCuenta(e);
    avisar();
  }

  function descartar() {
    const e = estado();
    return enFila(async () => {
      const c = e.cuenta;
      if (!c) return;
      if (c.enNube) await N().pedir(de.tabla + 'counts?id=eq.' + q(c.id) + '&status=eq.open', { method: 'PATCH', body: JSON.stringify({ status: 'discarded', updated_at: ahora() }) });
      e.cuenta = null; e.sube = '';
      guardarCuenta(e);
      if (e === E) avisar();
    });
  }
  // Un conteo ya cerrado (Axel, 2027-01-01: "estoy haciendo conteos y
  // órdenes de prueba así que dame la opción para eliminarlos"). Deja de
  // contar en todas partes; la orden que saliera de él se queda. En la
  // base el conteo no se toca: se apunta aparte que se eliminó (073).
  async function borrar(id) {
    const e = estado();
    try {
      const { locId } = await N().conLocacion();
      await N().pedir(de.tabla + 'deleted_counts?on_conflict=count_id', { method: 'POST',
        headers: { Prefer: 'return=minimal,resolution=ignore-duplicates' },
        body: JSON.stringify([{ count_id: id, location_id: locId, deleted_by: quien() || null }]) });
    } catch (err) {
      // Puede que se apuntara y se perdiera la respuesta.
      const ya = await eliminados('count_id=eq.' + q(id)).catch(() => []);
      if (!ya.length) throw sinRed(err) ? new Error('No signal. Try again when it’s back.') : err.codigo === 'niega' ? new Error('Your account can’t delete counts here.') : err;
    }
    _borrados.add(id);
    e.cerrados = e.cerrados.filter(c => c.id !== id);
    delete e.nums[id]; delete e.ent[id];
    guardarHist(e);
    _cuando = 0;
    if (e === E) avisar();
  }
  // Salir sin haber contado nada no deja un conteo a medias.
  function salir() {
    const e = estado(), c = e.cuenta;
    if (c && !c.enNube && !Object.values(c.nums).some(x => x.q != null)) { e.cuenta = null; guardarCuenta(e); avisar(); }
  }

  // ── Lo que dicen los cerrados ────────────────────────────────────────

  // Lo último que se supo de un producto: { q, conteo }, o null. `antes`:
  // sólo los conteos anteriores a ése.
  function ultimo(id, antes) {
    const e = estado();
    const i = antes ? e.cerrados.findIndex(c => c.id === antes) + 1 : 0;
    for (const c of e.cerrados.slice(i)) { const v = (e.nums[c.id] || {})[id]; if (v != null) return { q: v, conteo: c }; }
    return null;
  }
  // La regla del ciclo del bar (home-orden.js; Axel, 2026-12-17: "un
  // conteo que se cierra a cualquier hora es un conteo cerrado"): vale
  // siete días, hasta las 4 PM de ese día de la semana.
  function alDia() {
    const c = estado().cerrados[0], HO = window.BarStockHomeOrden;
    return !!(c && HO && HO.cicloAlDia && HO.cicloAlDia({ ahora: Date.now(), resetAt: c.closedAt }));
  }

  const tomarAviso = () => { const e = estado(), a = e.aviso; e.aviso = ''; return a; };

  return { estado, cargar, alCambiar, empezar, poner, numero, entrado, resumen, ultimoNumero,
    subir, pendientes, cerrar, descartar, borrar, salir, ultimo, alDia, tomarAviso };
  }

  window.BarStockGroceriesCount = Object.assign(crear({ tabla: 'groceries_', donde: '', extra: null, copia: 'bs_groceries_',
    kit: { g: () => window.BarStockGroceries, u: () => window.BarStockGroceriesUse } }), { crear });
})();
