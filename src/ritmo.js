(() => {
  if (window.BarStockRitmo) return;

  // ── Lo que la app aprendió de cada restaurante (fase 3) ─────────────
  //
  // Axel, 2026-12-14, sobre la lámina de la fase 3: "Sí, constrúyela".
  // Cuatro cosas, todas con lo que la app ya tiene (órdenes y conteos):
  // sin Toast, MarginEdge ni TripleSeat, porque la quiere vender a otros
  // restaurantes (2026-12-12) y el motor tiene que andar sin ellos.
  //
  //   1. El ritmo de cada proveedor (Settings › Delivery): si lo que de
  //      verdad se pide coincide con el ciclo puesto. Del perfil de la
  //      noche (perfil.js, migración 057: proveedores[].cada_semanas).
  //   2. Más reserva en lo que se quedó corto: un producto que hubo que
  //      comprar entre órdenes porque no llegaba al camión de su
  //      proveedor (compras[].motivo = 'no_alcanzaba') lleva en la orden
  //      de ESE proveedor lo que faltó de media cada vez (lo que faltó, no
  //      lo que se compró: 2026-12-28).
  //   3. Busy weeks: semanas que se espera vender más (migración 059).
  //      Una orden que tiene que durar a través de una lleva lo
  //      proporcional: días dentro / 7 × lo de una semana × el %. Después
  //      de cada una, los conteos dicen cuánto más se usó de verdad
  //      (la vista weekly_usage), y el año siguiente arranca de ahí.
  //   4. Fuera del ciclo (Pour·IQ): lo comprado entre órdenes 2 veces o
  //      más en las últimas 4 semanas.
  //
  // Aquí sólo están las cuentas y las lecturas; lo pintan
  // mobile-settings.js, mobile-busy.js, mobile-orders.js y
  // mobile-pouriq.js. Nada cambia una cantidad solo: lo nuevo sale como
  // "+ N" en la sugerencia, y la cantidad la cambia quien toque Use o
  // Add, como siempre. No es Realtime: lecturas REST, nada más.

  // ── El nombre de un producto como lo guarda el perfil ───────────────
  // (057: lower(regexp_replace(replace(trim(x), '’', ''''), '\s+', ' ')))
  const norm = (s) => String(s == null ? '' : s).trim().replace(/’/g, "'").replace(/\s+/g, ' ').toLowerCase();
  const prov = (s) => String(s == null ? '' : s).trim().toUpperCase();

  // Días de Nueva York ('AAAA-MM-DD') y sus cuentas, al mediodía UTC para
  // que un cambio de hora no mueva el día.
  const diaNY = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York',
    year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms == null ? Date.now() : ms));
  const msDe = (d) => Date.parse(String(d).slice(0, 10) + 'T12:00:00Z');
  const masDias = (d, n) => new Date(msDe(d) + n * 864e5).toISOString().slice(0, 10);
  const entre = (a, b) => Math.round((msDe(b) - msDe(a)) / 864e5);
  const lunesDe = (d) => { const w = new Date(msDe(d)).getUTCDay(); return masDias(d, -((w + 6) % 7)); };
  const MES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DSEM = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const mesDia = (d) => MES[Number(String(d).slice(5, 7)) - 1] + ' ' + Number(String(d).slice(8, 10));
  const diaLargo = (d) => DSEM[new Date(msDe(d)).getUTCDay()] + ' ' + mesDia(d);
  // "Dec 21 – 27", o "Dec 28 – Jan 3" si cambia de mes.
  function rango(desde, hastaIncl) {
    const a = mesDia(desde), b = mesDia(hastaIncl);
    return a.split(' ')[0] === b.split(' ')[0] ? a + ' – ' + b.split(' ')[1] : a + ' – ' + b;
  }
  const semanaTxt = (ws) => rango(ws, masDias(ws, 6));

  // ── El perfil de la noche, de perfil.js ─────────────────────────────
  let _perfil = null;
  async function preparar() {
    const P = window.BarStockPerfil;
    if (!P || !P.cargar) return null;
    try { _perfil = (await P.cargar()) || null; } catch (e) { /* sin perfil: nada que enseñar */ }
    return _perfil;
  }
  const perfil = () => _perfil;

  // ── 1. El ritmo de un proveedor ─────────────────────────────────────
  //
  // `puesto` es el ciclo de Settings › Delivery AHORA (no el del perfil,
  // que es de anoche: si Axel lo cambia hoy, la línea lo dice ya).
  // → { estado: 'ok' | 'distinto' | 'pocas', cada, puesto, dia, ordenes }
  function ritmoDe(p, vendor, puesto) {
    const n = Number(puesto) > 1 ? Number(puesto) : 1;
    const x = ((p && p.proveedores) || []).find(f => prov(f.prov) === prov(vendor));
    if (!x || x.cada_semanas == null) return { estado: 'pocas', puesto: n, ordenes: x ? Number(x.ordenes) || 0 : 0 };
    const cada = Number(x.cada_semanas);
    return { estado: cada === n ? 'ok' : 'distinto', cada, puesto: n, dia: x.dia_orden || null, ordenes: Number(x.ordenes) || 0 };
  }
  const cadaTxt = (n) => (n > 1 ? 'every ' + n + ' weeks' : 'every week');
  const PLURAL = { Mon: 'Mondays', Tue: 'Tuesdays', Wed: 'Wednesdays', Thu: 'Thursdays', Fri: 'Fridays', Sat: 'Saturdays', Sun: 'Sundays' };
  // La línea bajo cada proveedor, como en la lámina.
  function textoRitmo(r) {
    if (!r) return '';
    if (r.estado === 'ok') return '✓ Matches: ordered ' + cadaTxt(r.cada) + (r.dia && PLURAL[r.dia] ? ', ' + PLURAL[r.dia] : '');
    if (r.estado === 'distinto') return 'You order it ' + cadaTxt(r.cada);
    return 'Not enough orders yet to check';
  }

  // "Keep every week" esconde el aviso hasta que el ritmo cambie otra vez:
  // se recuerda lo que se vio (proveedor, cada, puesto) en este teléfono.
  const LS_GUARDA = 'barstock.ritmo.guardar.v1';
  const claveAviso = (vendor, r) => prov(vendor) + '|' + r.cada + '|' + r.puesto;
  function leerGuardados() {
    try { const x = JSON.parse(window.localStorage.getItem(LS_GUARDA) || '[]'); return Array.isArray(x) ? x : []; }
    catch (e) { return []; }
  }
  function mantener(vendor, r) {
    const x = leerGuardados().filter(k => k !== claveAviso(vendor, r));
    x.push(claveAviso(vendor, r));
    try { window.localStorage.setItem(LS_GUARDA, JSON.stringify(x.slice(-40))); } catch (e) { /* sin almacén */ }
  }
  const mantenido = (vendor, r) => leerGuardados().includes(claveAviso(vendor, r));

  // ── 2. Más reserva en lo que se quedó corto ─────────────────────────
  //
  // De compras[] del perfil: lo que se compró entre órdenes y, sin
  // comprarlo, no llegaba al camión de su proveedor (`casa`). Sólo las
  // últimas 8 semanas (lo que mira el perfil).
  //
  // Lo de más es lo que FALTÓ de media cada vez, no lo que se compró
  // (Axel, 2026-12-28, con Tito's: 4 que había + 8 de la orden, compró 6
  // en la tienda y "de esas 6 extras que traje sólo usé 1.3"). Antes
  // sumaba las 6 y la orden siguiente salía inflada ocho semanas: en
  // Crown, 98 botellas compradas en 34 veces cuando faltaban unas 34.
  //
  // Lo que faltó sale de `quedaria` (057): lo que habría quedado al llegar
  // el camión sin esa compra. Por debajo de cero, eso faltó, y nunca más
  // de lo que se compró. Entre 0 y 1 se compró por si acaso ("no
  // alcanzaba" es menos de una botella): no faltó nada, pero esa vez SÍ
  // cuenta en la media, porque es una orden que llegó.
  // → Map(nombre normalizado → { n, veces, unidades, ultima: { d, cant, falto } }),
  //   sólo con lo que faltó de verdad alguna vez. `veces` y `ultima`, las
  //   de esas veces; `unidades`, lo que faltó en total.
  const falto = (c) => (c.quedaria == null || !(Number(c.quedaria) < 0) ? 0 : Math.min(Number(c.cant) || 0, -Number(c.quedaria)));
  function colchonExtra(p, vendor, ahora) {
    const todo = new Map(), out = new Map();
    const desde = masDias(diaNY(ahora), -56);
    for (const c of (p && p.compras) || []) {
      if (!c || c.motivo !== 'no_alcanzaba' || prov(c.casa) !== prov(vendor) || !c.d || String(c.d) < desde) continue;
      const k = norm(c.producto), d = String(c.d);
      if (!todo.has(k)) todo.set(k, new Map());
      const dias = todo.get(k), x = dias.get(d) || { d, cant: 0, falto: 0 };
      x.cant += Number(c.cant) || 0;
      x.falto += falto(c);
      dias.set(d, x);
    }
    for (const [k, dias] of todo) {
      const cortas = [...dias.values()].filter(x => x.falto > 0).sort((a, b) => (a.d < b.d ? -1 : 1));
      if (!cortas.length) continue;
      const unidades = cortas.reduce((t, x) => t + x.falto, 0);
      out.set(k, { n: Math.ceil(unidades / dias.size - 1e-6), veces: cortas.length, unidades, ultima: cortas[cortas.length - 1] });
    }
    return out;
  }
  // "Extra cushion: it ran short before the last Southern order arrived.
  // About 1.3 were missing, and 6 were bought between orders on Wed Dec 9."
  function textoColchon(x, vendor) {
    if (!x) return '';
    const v = String(vendor || '').toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase());
    const cuando = x.veces > 1
      ? 'it ran short ' + x.veces + ' times before its ' + v + ' order arrived. The last time, about '
      : 'it ran short before the last ' + v + ' order arrived. About ';
    const uno = (n) => Math.max(0.1, Math.round(n * 10) / 10);
    const f = uno(x.ultima.falto), n = uno(x.ultima.cant);
    return 'Extra cushion: ' + cuando + f + (f === 1 ? ' was' : ' were') + ' missing, and ' + n + (n === 1 ? ' was' : ' were') +
      ' bought between orders on ' + diaLargo(x.ultima.d) + '.';
  }

  // ── 4. Fuera del ciclo (Pour·IQ) ────────────────────────────────────
  //
  // Lo comprado entre órdenes (compras[] del perfil) 2 veces o más en las
  // últimas 4 semanas. Varias compras el mismo día cuentan una.
  // → Map(nombre normalizado → { veces, unidades, faltas })
  function fueraDeCiclo(p, ahora, dias) {
    const desde = masDias(diaNY(ahora), -(dias || 28));
    const m = new Map();
    for (const c of (p && p.compras) || []) {
      if (!c || !c.d || String(c.d) < desde) continue;
      const k = norm(c.producto);
      const x = m.get(k) || { dias: new Set(), unidades: 0, faltas: 0 };
      x.dias.add(String(c.d));
      x.unidades += Number(c.cant) || 0;
      if (c.motivo === 'no_alcanzaba') x.faltas++;
      m.set(k, x);
    }
    const out = new Map();
    for (const [k, x] of m) if (x.dias.size >= 2) out.set(k, { veces: x.dias.size, unidades: x.unidades, faltas: x.faltas });
    return out;
  }

  // ── 3. Busy weeks ───────────────────────────────────────────────────
  const cfg = () => window.BARSTOCK_CONFIG || {};
  const cab = (extra) => Object.assign({ apikey: cfg().SUPABASE_KEY, Authorization: 'Bearer ' + cfg().SUPABASE_KEY }, extra || {});
  async function locacion() {
    const C = window.BarStockInventoryCloud;
    if (!C || typeof C.fetchLocationId !== 'function') return null;
    try { return await C.fetchLocationId(); } catch (e) { return null; }
  }

  // Las semanas de la locación, leídas una vez por carga de la app (y otra
  // tras guardar). Sin la migración 059 (404) → [] y `sinTabla`.
  let _semanas = null, _sinTabla = false;
  function semanas(opts) {
    if (_semanas && !(opts && opts.forzar)) return _semanas;
    _semanas = (async () => {
      const c = cfg(), loc = await locacion();
      if (!loc || !c.SUPABASE_URL) return [];
      try {
        const r = await fetch(c.SUPABASE_URL + '/rest/v1/busy_weeks?location_id=eq.' + encodeURIComponent(loc) +
          '&select=id,name,week_start,lift_pct&order=week_start.asc', { headers: cab() });
        if (!r.ok) { _sinTabla = r.status === 404; return []; }
        _sinTabla = false;
        const f = await r.json();
        return Array.isArray(f) ? f : [];
      } catch (e) { return []; }
    })();
    _semanas.then(x => { _listas = x; });
    return _semanas;
  }
  let _listas = null;            // lo ya leído, para pintar sin esperar
  const leidas = () => _listas;
  const sinTabla = () => _sinTabla;

  async function guardarSemana(f) {
    const c = cfg(), loc = await locacion();
    if (!loc) return { ok: false, error: 'No location' };
    const fila = { location_id: loc, name: String(f.name || '').trim() || 'Busy week', week_start: lunesDe(f.week_start),
      lift_pct: Math.round(Number(f.lift_pct) || 0), updated_at: new Date().toISOString() };
    try {
      const r = await fetch(c.SUPABASE_URL + '/rest/v1/busy_weeks' + (f.id ? '?id=eq.' + encodeURIComponent(f.id) : '?on_conflict=location_id,week_start'), {
        method: f.id ? 'PATCH' : 'POST',
        headers: cab({ 'Content-Type': 'application/json', Prefer: f.id ? 'return=minimal' : 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify(fila)
      });
      if (!r.ok) return { ok: false, error: 'Supabase answered ' + r.status + ': ' + (await r.text()).slice(0, 200) };
    } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
    semanas({ forzar: true });
    return { ok: true };
  }
  async function borrarSemana(id) {
    const c = cfg();
    try {
      const r = await fetch(c.SUPABASE_URL + '/rest/v1/busy_weeks?id=eq.' + encodeURIComponent(id), { method: 'DELETE', headers: cab() });
      if (!r.ok) return { ok: false, error: 'Supabase answered ' + r.status + ': ' + (await r.text()).slice(0, 200) };
    } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
    semanas({ forzar: true });
    return { ok: true };
  }

  // Las semanas que caen dentro de la ventana de una orden (desde la
  // llegada de ésta hasta la de la siguiente; hasta no se incluye).
  // → [{ id, nombre, ws, pct, dias }]
  function enVentana(lista, desde, hasta) {
    const out = [];
    for (const s of lista || []) {
      if (!s || !s.week_start) continue;
      const ws = lunesDe(s.week_start), we = masDias(ws, 7);
      const a = desde > ws ? desde : ws, b = hasta < we ? hasta : we;
      const dias = entre(a, b);
      const pct = Number(s.lift_pct) || 0;
      if (dias > 0 && pct > 0) out.push({ id: s.id, nombre: s.name || 'Busy week', ws, pct, dias });
    }
    return out;
  }
  // Lo de más de un producto: lo de una semana × días dentro / 7 × %.
  function extraFiesta(semanal, fiestas) {
    const s = Number(semanal) || 0;
    if (!(s > 0)) return 0;
    return (fiestas || []).reduce((t, f) => t + s * (f.dias / 7) * (f.pct / 100), 0);
  }

  // ── Lo que de verdad se usó cada semana (vista weekly_usage) ────────
  //
  // Una fila por semana contada: botellas usadas en toda la locación. Es
  // pequeño (una fila por semana), no los cientos de productos.
  let _uso = null;
  function usoSemanal() {
    if (_uso) return _uso;
    _uso = (async () => {
      const c = cfg(), loc = await locacion();
      if (!loc || !c.SUPABASE_URL) return [];
      try {
        const r = await fetch(c.SUPABASE_URL + '/rest/v1/weekly_usage?location_id=eq.' + encodeURIComponent(loc) +
          '&select=week_start,used&order=week_start.asc', { headers: cab() });
        if (!r.ok) return [];
        const f = await r.json();
        return Array.isArray(f) ? f.map(x => ({ ws: String(x.week_start).slice(0, 10), used: Number(x.used) || 0 })) : [];
      } catch (e) { return []; }
    })();
    return _uso;
  }
  // Cuánto más se usó una semana que la media de las 4 contadas antes.
  // → { pct, used, base } o null (sin esa semana contada o sin 4 antes).
  function medida(uso, ws) {
    const i = (uso || []).findIndex(x => x.ws === ws);
    if (i < 0) return null;
    const antes = uso.slice(0, i).filter(x => x.used > 0 && x.ws >= masDias(ws, -35)).slice(-4);
    if (antes.length < 4) return null;
    const base = antes.reduce((t, x) => t + x.used, 0) / antes.length;
    if (!(base > 0) || !(uso[i].used > 0)) return null;
    return { pct: Math.round((uso[i].used / base - 1) * 100), used: uso[i].used, base };
  }
  // El % para una semana nueva: lo medido la última vez que hubo una con
  // ese nombre (el año pasado), o nada.
  function sugeridoPara(nombre, lista, uso, hoy) {
    const k = norm(nombre);
    const pasadas = (lista || []).filter(s => norm(s.name) === k && lunesDe(s.week_start) < lunesDe(hoy || diaNY()))
      .sort((a, b) => (a.week_start < b.week_start ? 1 : -1));
    for (const s of pasadas) { const m = medida(uso, lunesDe(s.week_start)); if (m) return m.pct; }
    return null;
  }

  window.BarStockRitmo = {
    norm, diaNY, lunesDe, masDias, entre, mesDia, diaLargo, rango, semanaTxt,
    preparar, perfil, ritmoDe, textoRitmo, cadaTxt, mantener, mantenido,
    colchonExtra, textoColchon, fueraDeCiclo,
    semanas, leidas, sinTabla, guardarSemana, borrarSemana, enVentana, extraFiesta,
    usoSemanal, medida, sugeridoPara
  };
})();
