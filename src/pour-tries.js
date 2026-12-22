(() => {
  if (window.BarStockPourTries) return;

  // ── Las recetas de lo que se repite, y probar un pour (Counts) ─────────
  //
  // Axel, 2026-12-21: "en counts necesito poder ver todas las recetas que
  // incluyen esos productos y poder [editarlas], así mismo si algo está
  // consistentemente corto o sobrado cada semana debería sugerirme elevar
  // de 1 oz a 1.25 oz cada receta y 'probar' esta semana, pero a la vez
  // ser capaz de recordar qué cambios hicimos y en el siguiente conteo
  // detectar si esos cambios fueron buenos". Lámina "Counts · recipes and
  // pour tries", opción A: cada producto de Keeps happening lleva una
  // línea (lo usado contra lo que dicen las recetas, y qué sugiere) y abre
  // su propia pantalla; una tarjeta "Trying now" sigue cada prueba hasta el
  // siguiente conteo. Y el mismo día: "si los cambios en recetas no
  // funcionan debería sugerir overpour o waste".
  //
  // Lo que se protege (tools/test-pour-tries.js):
  //   · En qué recetas va una botella sale de la MISMA cuenta del LIVE
  //     (toast-usage.calcular, con su `detalle`): ni otra regla ni otra
  //     lista. Los pours de la barra (Single, Up/Rx…) son de todas las
  //     botellas: se enseñan, no se cambian desde aquí.
  //   · Si Toast vendió tragos de esa botella que no restan de ninguna
  //     (sin receta, o sin emparejar con la que hay), eso va PRIMERO y no
  //     se ofrece cambiar el pour: con esos tragos fuera, subir onzas
  //     taparía el hueco con un número falso (Kentucky Tavern, Dec 21:
  //     68 House Manhattan + 28 Old Fashioned Well ≈ los 7.3 que faltaban).
  //   · Un paso es ±0.25 oz por receta (la copa de vino, ±0.5), como el
  //     "1 a 1.25" de Axel. "What the count says" reparte lo que falta.
  //   · El siguiente conteo juzga con la regla de Finish count (seAleja):
  //     worked (ya dentro), better (más cerca, mismo lado), same (no se
  //     acercó ni la mitad de lo que el cambio debía mover: no era la
  //     receta → overpour o merma) y past (se pasó al otro lado).
  //   · Las onzas viven donde siempre (toast_recipe_lines.oz y la copa en
  //     toast_item_links.pour_oz); recipe_tries (migración 063) sólo
  //     recuerda qué eran, qué se pusieron y qué pasó. Toast no guarda
  //     recetas: nada cambia en Toast.

  const PASO = 0.25, PASO_COPA = 0.5;
  const cfg = () => window.BARSTOCK_CONFIG || {};
  const U = () => window.BarStockToastUsage;
  const D = () => window.BarStockLiveDiag;
  const TR = () => window.BarStockToastRecipes;
  const Rs = () => window.BarStockRest;
  const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const r1 = (n) => Math.round(n * 10) / 10;
  const r2 = (n) => Math.round(n * 100) / 100;
  const n1 = (v) => { const x = r1(Number(v) || 0); return Number.isInteger(x) ? String(x) : x.toFixed(1); };
  const ozT = (v) => { const x = r2(Number(v) || 0); return String(x); };
  const firma = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + n1(Math.abs(v));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fecha = (iso) => { const d = new Date(iso); return isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' }); };
  const ML_OZ = () => (U() && U().ML_POR_OZ) || 29.5735;
  const mlDe = (item) => {
    const m = ((window.state && window.state.master) || []).find(r => r && r.item === item);
    return num(m && m.bottleSizeMl) || (U() && U().ML_SIN_TAMANO) || 750;
  };

  // ── En qué va una botella ───────────────────────────────────────────
  //
  // De las sumas de calcular (su `detalle`), por línea de receta, por copa
  // de vino y por pour suelto. q son tragos (o copas); botellas, lo que
  // restó el LIVE.
  function juntarUsos(registros, producto) {
    const m = new Map();
    for (const [p, de, b] of registros) {
      if (p !== producto) continue;
      let k, base;
      if (de.linea) {
        k = 'l' + de.linea.id;
        base = { kind: 'line', id: de.linea.id, recetaId: de.receta.id, receta: de.receta.titulo || de.receta.nombre,
          modificador: de.receta.tipo === 'modifier', hh: !!de.receta.hh, eleccion: !!de.linea.eleccion, oz: num(de.linea.oz) };
      } else if (de.enlace && de.enlace.kind === 'wine' && de.oz != null) {
        k = 'g' + de.enlace.toast_item_guid;
        base = { kind: 'glass', id: de.enlace.toast_item_guid, receta: de.venta.toast_item_name, oz: num(de.oz) };
      } else if (de.enlace && de.oz == null) {
        k = 'b' + de.enlace.toast_item_guid;
        base = { kind: 'bottle', id: de.enlace.toast_item_guid, receta: de.venta.toast_item_name, oz: null };
      } else if (de.enlace) {
        // El licor solo: por nombre y medida, como lo vende Toast.
        k = 'p' + de.venta.toast_item_name + '|' + de.oz;
        const P = window.BarStockToastPours;
        const g = de.enlace.toast_group || de.venta.toast_group;
        base = { kind: 'pour', id: null, receta: de.venta.toast_item_name, oz: num(de.oz),
          medida: (P && P.medidaDeGrupo && g) ? (P.medidaDeGrupo(g) || '') : '' };
      } else continue;
      if (!m.has(k)) m.set(k, Object.assign(base, { q: 0, botellas: 0 }));
      const u = m.get(k);
      u.q += num(de.q); u.botellas += num(b);
    }
    return [...m.values()].map(u => Object.assign(u, { q: r2(u.q), botellas: r2(u.botellas) }))
      .sort((a, b) => b.botellas - a.botellas || String(a.receta).localeCompare(String(b.receta)));
  }

  // Las recetas que la usan aunque no se vendieran en esa semana: también
  // se pueden mirar (y no se tocan al sugerir: sin tragos no dicen nada).
  function sumarSinVentas(usos, recetas, producto) {
    const ya = new Set(usos.filter(u => u.kind === 'line').map(u => u.id));
    const extra = [];
    for (const R of recetas || []) for (const l of R.lineas || []) {
      if (l.producto !== producto || ya.has(l.id)) continue;
      extra.push({ kind: 'line', id: l.id, recetaId: R.id, receta: R.titulo || R.nombre, modificador: R.tipo === 'modifier',
        hh: !!R.hh, eleccion: !!l.eleccion, oz: num(l.oz), q: 0, botellas: 0 });
    }
    return usos.concat(extra.sort((a, b) => String(a.receta).localeCompare(String(b.receta))));
  }

  const editable = (u) => (u.kind === 'line' || u.kind === 'glass') && u.oz > 0;
  const pasoDe = (u) => (u.kind === 'glass' ? PASO_COPA : PASO);

  // ── Lo que Toast vendió y no resta de ninguna botella ───────────────
  //
  // Del ciclo (live_expected_cycles.unconverted), sólo lo que parece de
  // ESTA botella: un trago sin receta, o sin emparejar, cuyo nombre es el
  // de una receta que ya la usa ("House Manhattan" ↔ "HH House Manhattan",
  // "Old Fashioned Well" ↔ "HH Old Fashioned"). Por nombre y no por
  // adivinar ingredientes: lo que no se parece a nada, no se le cuelga.
  const VACIAS = new Set(['hh', 'happy', 'hour', 'well', 'the', 'a', 'of']);
  function nucleo(t) {
    return String(t || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/)
      .filter(w => w && !VACIAS.has(w)).join(' ');
  }
  function seParece(a, b) {
    const x = nucleo(a), y = nucleo(b);
    if (x.length < 4 || y.length < 4) return false;
    return x === y || x.includes(y) || y.includes(x);
  }
  const sinBotella = (motivo) => /^(Recipe missing|Not matched|No bottle chosen)/.test(String(motivo || ''));
  function mirarPrimero(unconverted, usos, producto) {
    const recetas = usos.filter(u => u.kind === 'line');
    const out = [];
    for (const x of unconverted || []) {
      if (!sinBotella(x.motivo) || /PARTY|Open Bar/i.test(String(x.motivo))) continue;
      const r = recetas.find(u => seParece(x.nombre, u.receta));
      if (!r) continue;
      const botellas = num(x.unidades) * r.oz * ML_OZ() / mlDe(producto);
      out.push({ nombre: x.nombre, unidades: num(x.unidades), vacia: /^Recipe missing/.test(x.motivo),
        como: r.receta, oz: r.oz, botellas: r1(botellas) });
    }
    return out.sort((a, b) => b.unidades - a.unidades);
  }
  // Los paquetes de open bar: Toast los vende por persona y no se pueden
  // pasar a botellas (CLAUDE.md, "Banquet Beverage"). Se dicen, de todos.
  function openBar(unconverted) {
    return (unconverted || []).filter(x => /PARTY|Open Bar/i.test(String(x.motivo)) || /open bar/i.test(String(x.nombre)))
      .reduce((n, x) => n + num(x.unidades), 0);
  }

  // ── Sugerir ─────────────────────────────────────────────────────────
  //
  // modo 'paso': un paso en cada receta (o copa) con ventas, hacia donde
  // dice el conteo (corto: más onzas; de más: menos). modo 'conteo': lo
  // que falta repartido entre ellas por igual, en proporción a lo que ya
  // restan, redondeado al paso. Nunca por debajo de un paso.
  function sugerir(usos, dif, modo) {
    const out = {};
    const tocan = usos.filter(u => editable(u) && u.q > 0);
    if (!tocan.length || !dif) return out;
    const signo = dif < 0 ? 1 : -1;
    const E = tocan.reduce((t, u) => t + u.botellas, 0);
    for (const u of tocan) {
      const p = pasoDe(u);
      let oz = modo === 'conteo' && E > 0 ? u.oz * (1 + signo * Math.abs(dif) / E) : u.oz + signo * p;
      oz = Math.max(p, Math.round(oz / p) * p);
      if (Math.abs(oz - u.oz) > 1e-9) out[u.kind + ':' + u.id] = r2(oz);
    }
    return out;
  }
  // Cuántas botellas a la semana mueve un borrador, con lo vendido.
  function efecto(usos, borrador, producto) {
    let t = 0;
    for (const u of usos) {
      const k = u.kind + ':' + u.id;
      if (!(k in borrador)) continue;
      t += (num(borrador[k]) - u.oz) * u.q * ML_OZ() / mlDe(producto);
    }
    return r2(t);
  }

  // ── Juzgar una prueba con el siguiente conteo ───────────────────────
  //
  // El ciclo que la juzga: el primero cerrado (final) que termina después
  // de empezarla y no es el que la sugirió. Ese ciclo se calculó al
  // cerrar con las onzas nuevas para toda su semana (el LIVE recalcula
  // con las recetas de ahora).
  function cicloQueJuzga(prueba, ciclos) {
    const t = String(prueba.started_at || '');
    return (ciclos || []).filter(c => c.status === 'final' && c.id !== prueba.cycle_id && String(c.cycle_end) > t)
      .sort((a, b) => String(a.cycle_end).localeCompare(String(b.cycle_end)))[0] || null;
  }
  function veredicto(prueba, fila) {
    if (!fila) return null;
    const antes = num(prueba.gap_before), despues = num(fila.difference), vendido = num(fila.sold);
    const G = D();
    if (G && !G.seAleja(despues, vendido)) return 'worked';
    if (antes && despues && Math.sign(despues) !== Math.sign(antes)) return 'past';
    const acerco = Math.abs(antes) - Math.abs(despues);
    const debia = Math.abs(num(prueba.effect));
    return acerco > 0 && acerco >= 0.5 * debia ? 'better' : 'same';
  }
  const VEREDICTO = {
    worked: { t: 'Worked', tono: 'v', txt: 'It came out inside the rule. Is the new pour the recipe you want, or is the bar overpouring?' },
    better: { t: 'Better, not there', tono: 's', txt: 'Closer, on the same side. One more step can try the rest.' },
    same: { t: 'Didn\'t help', tono: 'a', txt: 'It didn\'t close even half of what the change should move. It isn\'t the recipe: likely overpour or waste.' },
    past: { t: 'Went past', tono: 'r', txt: 'Now it comes out on the other side. Going back is safer.' }
  };
  const DECISIONES = {
    worked: [['keep', 'Keep as the recipe', 'az'], ['overpour', 'It\'s overpour · go back', '']],
    better: [['next', 'Next step', 'az'], ['keep', 'Keep as is', ''], ['undo', 'Undo', '']],
    same: [['overpour', 'Overpour or waste · undo', 'az'], ['keep', 'Keep anyway', '']],
    past: [['undo', 'Go back', 'az'], ['keep', 'Keep', '']]
  };
  const ESTADO = { trying: 'trying', kept: 'kept', stepped: 'next step', undone: 'undone', overpour: 'overpour or waste' };

  // ── Leer ────────────────────────────────────────────────────────────
  const loc = () => window.BarStockInventoryCloud && window.BarStockInventoryCloud.fetchLocationId
    ? window.BarStockInventoryCloud.fetchLocationId() : Promise.resolve(null);
  const H = (extra) => Object.assign({ apikey: cfg().SUPABASE_KEY, Authorization: 'Bearer ' + cfg().SUPABASE_KEY, 'Content-Type': 'application/json' }, extra || {});
  async function pedir(ruta, op) {
    const r = await fetch(cfg().SUPABASE_URL + '/rest/v1/' + ruta, Object.assign({}, op, { headers: H((op && op.headers) || {}) }));
    if (!r.ok) {
      const t = await r.text();
      const e = new Error('Supabase answered ' + r.status + ': ' + t.slice(0, 200));
      // Sin la migración 063, la tabla no existe (PGRST205 / 404).
      e.sinTabla = r.status === 404 || /PGRST205|recipe_tries/.test(t);
      throw e;
    }
    return r.status === 204 ? null : r.json();
  }

  let _pruebas = null, _sinTabla = false, _cache = new Map();
  async function leerPruebas() {
    const l = await loc();
    if (!l) return [];
    try {
      _pruebas = await Rs().leerTodo('recipe_tries?location_id=eq.' + encodeURIComponent(l) + '&select=*&order=started_at.desc,id.desc');
      _sinTabla = false;
    } catch (e) {
      // Sin la migración 063: se enseñan las recetas, sin probar.
      _pruebas = []; _sinTabla = true;
    }
    return _pruebas;
  }
  const pruebasDe = (item) => (_pruebas || []).filter(p => p.item_name === item);

  // Lo vendido en la semana de un ciclo, con su detalle (una lectura por
  // ciclo: los productos de Keeps happening la comparten). Los días de
  // negocio del ciclo, enteros: del día siguiente al conteo que lo abrió
  // al del conteo que lo cerró. Para "en qué va" basta; Live vs count es
  // el guardado.
  async function usosDelCiclo(ciclo) {
    if (_cache.has(ciclo.id)) return _cache.get(ciclo.id);
    const p = (async () => {
      const T = U();
      const dDesde = T.diaDeNegocio(ciclo.cycle_start), dHasta = T.diaDeNegocio(ciclo.cycle_end);
      const antes = new Date(Date.parse(dDesde + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
      const r = await T.ventasDesde(antes);
      const e = r.entrada || {};
      const ventas = (r.ventas || []).filter(v => v.business_date > dDesde && v.business_date <= dHasta);
      const reg = [];
      T.calcular(ventas, e.enlaces, e.recetas, e.tamanos, e.pourDe, e.casaDe, (p2, de, b) => reg.push([p2, de, b]));
      return { reg, recetas: e.recetas || [] };
    })();
    _cache.set(ciclo.id, p);
    p.catch(() => _cache.delete(ciclo.id));
    return p;
  }

  // Los días de la semana de un ciclo, con nombre (Axel, 2026-12-22,
  // lámina "Counts · naming the week", A: "that week" no decía cuál;
  // ahora las fechas, que siguen claras en un conteo viejo): los días de
  // negocio que usa usosDelCiclo, del siguiente al conteo que lo abrió al
  // del conteo que lo cerró. corto "Dec 14–20" (o "Nov 30–Dec 6"), largo
  // "Dec 14 to 20" (o "Nov 30 to Dec 6").
  function rangoDe(ciclo) {
    const T = U();
    if (!ciclo || !T || !T.diaDeNegocio) return null;
    const masUno = (d) => new Date(Date.parse(d + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10);
    const a = masUno(T.diaDeNegocio(ciclo.cycle_start)), b = T.diaDeNegocio(ciclo.cycle_end);
    const f = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    const fa = f(a), fb = f(b);
    const mismoMes = a.slice(0, 7) === b.slice(0, 7);
    const finCorto = mismoMes ? String(Number(b.slice(8, 10))) : fb;
    return { desde: a, hasta: b, corto: a === b ? fa : fa + '–' + finCorto, largo: a === b ? 'on ' + fa : 'from ' + fa + ' to ' + finCorto };
  }

  // Lo de un producto en el reporte de un conteo: base es la de
  // count-report.lista() (sus ciclos y filas), rep el reporte.
  function filaDe(base, cicloId, item) {
    return ((base && base.filas) || []).find(f => f.cycle_id === cicloId && f.item_name === item) || null;
  }
  async function producto(rep, base, item) {
    const ciclo = ((base && base.ciclos) || []).find(c => c.id === rep.ciclo) || null;
    if (!ciclo) throw new Error('This count has no Live vs count to compare.');
    if (_pruebas == null) await leerPruebas();
    const f = filaDe(base, ciclo.id, item);
    const vendido = num(f && f.sold), dif = num(f && f.difference);
    const c = await usosDelCiclo(ciclo);
    const usos = sumarSinVentas(juntarUsos(c.reg, item), c.recetas, item);
    const reinc = (rep.reincidentes || []).find(x => x.item === item) || null;
    return {
      item, ciclo, vendido: r1(vendido), dif: r1(dif), usado: r1(vendido - dif), difs: reinc ? reinc.difs : [r1(dif)],
      lado: dif < 0 ? 'corto' : 'mas', usos,
      mirar: mirarPrimero(ciclo.unconverted, usos, item), openBar: openBar(ciclo.unconverted),
      pruebas: pruebasDe(item), sinTabla: _sinTabla, rango: rangoDe(ciclo)
    };
  }

  // La lectura de cada producto de Keeps happening, para su línea.
  async function trend(rep, base) {
    const ciclo = ((base && base.ciclos) || []).find(c => c.id === rep.ciclo) || null;
    await leerPruebas();
    const out = {};
    if (!ciclo) return { lineas: out, pruebas: _pruebas || [], sinTabla: _sinTabla };
    const c = await usosDelCiclo(ciclo);
    for (const x of rep.reincidentes || []) {
      const f = filaDe(base, ciclo.id, x.item);
      const usos = juntarUsos(c.reg, x.item);
      out[x.item] = linea(x, f, usos, mirarPrimero(ciclo.unconverted, usos, x.item), pruebasDe(x.item));
    }
    return { lineas: out, pruebas: _pruebas || [], sinTabla: _sinTabla };
  }
  function linea(x, f, usos, mirar, pruebas) {
    const vendido = num(f && f.sold), dif = num(f && f.difference);
    const ult = pruebas[0];
    const soloCopas = usos.length && usos.every(u => u.kind === 'glass' || u.kind === 'bottle');
    const soloRecetas = usos.length && usos.every(u => u.kind === 'line');
    const dice = soloCopas ? 'glasses say' : soloRecetas ? 'recipes say' : 'Live says';
    const txt = `used ${n1(vendido - dif)} · ${dice} ${n1(vendido)}`;
    let tag = null;
    if (ult && ult.status === 'trying') tag = { t: 'Trying since ' + fecha(ult.started_at), tono: 'v' };
    else if (ult && ult.status === 'overpour') tag = { t: 'Overpour or waste?', tono: 'r' };
    else if (mirar.length) tag = { t: mirar.length === 1 ? '1 drink takes nothing' : mirar.length + ' drinks take nothing', tono: 'a' };
    else if (usos.some(u => editable(u) && u.q > 0)) tag = { t: x.lado === 'corto' ? 'Try a pour' : 'Smaller pour?', tono: 's' };
    return { txt, tag };
  }

  // Las pruebas que la tarjeta Trying now enseña: abiertas, con lo que
  // dijo el conteo si ya lo hubo.
  function abiertas(base) {
    return (_pruebas || []).filter(p => p.status === 'trying').map(p => {
      const c = cicloQueJuzga(p, base && base.ciclos);
      const f = c ? filaDe(base, c.id, p.item_name) : null;
      return { prueba: p, ciclo: c, fila: f, veredicto: f ? veredicto(p, f) : null };
    });
  }

  // ── Escribir ────────────────────────────────────────────────────────
  const quien = () => { const g = window.BarStockGuest; return (g && g.nombre && g.nombre()) || ''; };
  const puede = () => { const g = window.BarStockGuest; return !g || !g.puede || g.puede('recetas'); };

  async function ponerOz(cambios, cual) {
    const l = await loc();
    for (const c of cambios) {
      const oz = num(c[cual]);
      if (!(oz > 0) || oz > 12) throw new Error('That pour is not valid: ' + oz + ' oz.');
      if (c.kind === 'line') await pedir('toast_recipe_lines?id=eq.' + encodeURIComponent(c.id), { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ oz }) });
      else if (c.kind === 'glass') await pedir('toast_item_links?location_id=eq.' + encodeURIComponent(l) + '&toast_item_guid=eq.' + encodeURIComponent(c.id),
        { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ pour_oz: oz }) });
    }
    // Leído de vuelta: un PATCH que no casó con nada no da error.
    const lineas = cambios.filter(c => c.kind === 'line').map(c => c.id);
    if (lineas.length) {
      const v = await pedir('toast_recipe_lines?id=in.(' + lineas.map(encodeURIComponent).join(',') + ')&select=id,oz', { method: 'GET' });
      for (const c of cambios.filter(x => x.kind === 'line')) {
        const r = (v || []).find(x => String(x.id) === String(c.id));
        if (!r || Math.abs(num(r.oz) - num(c[cual])) > 1e-6) throw new Error('The recipe ' + c.recipe + ' did not save. Try again.');
      }
    }
    // Las recetas en memoria y el LIVE, con las onzas nuevas.
    if (TR() && TR().cargar) await TR().cargar();
    if (window.BarStockLiveCache && window.BarStockLiveCache.caducar) window.BarStockLiveCache.caducar();
    _cache.clear();
  }

  // Empezar una prueba con un borrador { 'line:12': 1.25, ... }.
  async function probar(d, borrador, padre) {
    if (!puede()) throw new Error('Only someone who can edit recipes can try a pour.');
    if (d.sinTabla) throw new Error('Trying needs the update to the database (migration 063).');
    const cambios = d.usos.filter(u => (u.kind + ':' + u.id) in borrador).map(u => ({
      kind: u.kind, id: u.id, recipe: u.receta, before: u.oz, after: num(borrador[u.kind + ':' + u.id]) }))
      .filter(c => Math.abs(c.after - c.before) > 1e-9);
    if (!cambios.length) throw new Error('Change at least one recipe first.');
    if (pruebasDe(d.item).some(p => p.status === 'trying')) throw new Error('There is already a try running for this bottle.');
    const l = await loc();
    const fila = await pedir('recipe_tries', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({
      location_id: l, item_name: d.item, parent_id: padre || null, cycle_id: d.ciclo.id, gap_before: d.dif, sold_before: d.vendido,
      effect: efecto(d.usos, borrador, d.item), changes: cambios, status: 'trying', started_by: quien() || null }) });
    const nueva = Array.isArray(fila) ? fila[0] : fila;
    try { await ponerOz(cambios, 'after'); }
    catch (e) {
      // Lo que sí se cambió vuelve a como estaba, y la prueba queda deshecha.
      try { await ponerOz(cambios, 'before'); } catch (e2) { /* se dice abajo */ }
      if (nueva && nueva.id) await pedir('recipe_tries?id=eq.' + nueva.id, { method: 'PATCH', headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ status: 'undone', decided_at: new Date().toISOString(), decided_by: quien() || null }) }).catch(() => {});
      throw e;
    }
    await leerPruebas();
    return nueva;
  }

  // Decidir sobre una prueba: keep | next | undo | overpour.
  async function decidir(pruebaId, decision, base, rep) {
    if (!puede()) throw new Error('Only someone who can edit recipes can change a try.');
    if (_pruebas == null) await leerPruebas();
    const p = (_pruebas || []).find(x => String(x.id) === String(pruebaId));
    if (!p || p.status !== 'trying') throw new Error('That try is no longer open.');
    const c = cicloQueJuzga(p, base && base.ciclos);
    const f = c ? filaDe(base, c.id, p.item_name) : null;
    const v = f ? veredicto(p, f) : null;
    const cambio = { decided_at: new Date().toISOString(), decided_by: quien() || null };
    if (f) Object.assign(cambio, { judged_cycle_id: c.id, gap_after: r2(num(f.difference)), verdict: v });
    const cambios = Array.isArray(p.changes) ? p.changes : [];
    if (decision === 'undo' || decision === 'overpour') {
      // Sólo vuelve lo que sigue como lo dejó la prueba: si alguien lo
      // cambió a mano después, eso manda.
      const recetas = TR() ? TR().recetas() : [];
      const siguen = cambios.filter(x => x.kind !== 'line' || recetas.some(R => R.lineas.some(l => String(l.id) === String(x.id) && Math.abs(num(l.oz) - num(x.after)) < 1e-6)));
      if (siguen.length) await ponerOz(siguen, 'before');
      cambio.status = decision === 'undo' ? 'undone' : 'overpour';
    } else if (decision === 'keep') {
      cambio.status = 'kept';
    } else if (decision === 'next') {
      if (!f) throw new Error('The next count is not in yet.');
      cambio.status = 'stepped';
    } else throw new Error('Unknown choice.');
    await pedir('recipe_tries?id=eq.' + p.id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(cambio) });
    if (decision === 'next') {
      // El paso siguiente sale de donde quedó, con el ciclo que la juzgó.
      const d = await producto(Object.assign({}, rep, { ciclo: c.id }), base, p.item_name);
      const b = sugerir(d.usos, d.dif, 'paso');
      await leerPruebas();
      return probar(d, b, p.id);
    }
    await leerPruebas();
    return true;
  }

  // ── Pintar (lo mismo en el teléfono y en el escritorio) ─────────────
  function htmlPrueba(a, conBotones) {
    const p = a.prueba, cs = Array.isArray(p.changes) ? p.changes : [];
    const que = cs.length === 1 ? `${esc(cs[0].recipe)} ${ozT(cs[0].before)} → ${ozT(cs[0].after)} oz`
      : `${cs.length} recipes ${cs.every(c => c.after > c.before) ? '+' : cs.every(c => c.after < c.before) ? '−' : '±'}${ozT(Math.abs(num(cs[0].after) - num(cs[0].before)))} oz`;
    if (!a.veredicto) {
      return `<div class="pt-li"><div><b>${esc(p.item_name)}</b><small>${que} since ${esc(fecha(p.started_at))}. It was ${p.gap_before < 0 ? 'short' : 'over'} ${n1(Math.abs(num(p.gap_before)))}.</small></div><span class="pt-sk">next count</span></div>`;
    }
    const V = VEREDICTO[a.veredicto];
    const lado = (v) => (v < 0 ? 'short ' : v > 0 ? 'over ' : '') + n1(Math.abs(v));
    return `<div class="pt-li"><div><b>${esc(p.item_name)}</b><small>${que} · ${lado(num(p.gap_before))} → ${lado(num(a.fila.difference))}</small></div><span class="pt-tag ${V.tono}">${esc(V.t)}</span></div>
      <div class="pt-wy ${V.tono}">${esc(V.txt)}</div>
      ${conBotones ? `<div class="pt-btns">${DECISIONES[a.veredicto].map(([k, t, c]) => `<button type="button" class="pt-btn ${c}" data-pt-dec="${esc(p.id)}:${k}">${esc(t)}</button>`).join('')}</div>` : ''}`;
  }

  function htmlProducto(d, st, o) {
    o = o || {};
    const corto = d.lado === 'corto';
    const max = Math.max.apply(null, d.difs.map(x => Math.abs(x)).concat([1]));
    const barras = d.difs.length > 1 ? `<div class="pt-bars">${d.difs.map((x, i) => `<div><b>${esc(firma(x))}</b><i class="${i === d.difs.length - 1 ? 'on' : ''}${x > 0 ? ' p' : ''}" style="height:${Math.max(6, Math.round(Math.abs(x) / max * 100))}%"></i></div>`).join('')}</div>` : '';
    const ab = (_pruebas || []).filter(p => p.item_name === d.item && p.status === 'trying').map(p => {
      const c = cicloQueJuzga(p, o.base && o.base.ciclos);
      const f = c ? filaDe(o.base, c.id, p.item_name) : null;
      return { prueba: p, ciclo: c, fila: f, veredicto: f ? veredicto(p, f) : null };
    })[0] || null;
    const puedeProbar = !ab && !d.mirar.length && puede() && !d.sinTabla;
    const tocables = d.usos.filter(u => editable(u) && u.q > 0);
    const borr = st.borrador || {};
    // Cómo se nombra la semana: las fechas del conteo; sin ellas, como antes.
    const R = d.rango || { corto: 'that week', largo: 'that week' };

    let h = `<div class="pt-car ${corto ? 'am' : 'ok'}">
      <div class="pt-big ${corto ? 'am' : 'ok'}">${esc(firma(d.dif))}</div>
      <p class="pt-p">The count says the bar used <b>${esc(n1(d.usado))} bottle${d.usado === 1 ? '' : 's'}</b> ${esc(R.largo)}. What Toast sold takes <b>${esc(n1(d.vendido))}</b>${d.vendido > 0 && d.usado / d.vendido >= 1.6 ? ': about ' + esc(n1(d.usado / d.vendido)) + ' times as much went out' : ''}.</p>
      ${barras}</div>`;

    if (ab) h += `<div class="pt-car sky"><div class="pt-k sky">${ab.veredicto ? 'The try, one count later' : 'Trying now'}</div>${htmlPrueba(ab, puede())}
      ${!ab.veredicto && puede() ? `<div class="pt-btns"><button type="button" class="pt-btn" data-pt-dec="${esc(ab.prueba.id)}:undo">Undo the try</button></div>` : ''}</div>`;

    if (d.mirar.length) {
      const tot = d.mirar.reduce((t, x) => t + x.botellas, 0);
      h += `<div class="pt-car am"><div class="pt-k am">Look here first · ${d.mirar.length} drink${d.mirar.length === 1 ? '' : 's'}</div>
        <p class="pt-p">Toast sold ${d.mirar.length === 1 ? 'this' : 'these'} ${esc(R.corto)} and Live took ${d.mirar.length === 1 ? 'it' : 'them'} from no bottle.</p>
        ${d.mirar.map(x => `<div class="pt-rc"><div class="n"><b>${esc(x.nombre)}</b><small>${esc(n1(x.unidades))} sold · ${x.vacia ? 'its recipe is empty' : 'no recipe matched. You have "' + esc(x.como) + '"'}</small></div></div>`).join('')}
        <div class="pt-wy a">If ${d.mirar.length === 1 ? 'it uses' : 'they use'} ${esc(d.item)} like ${esc(d.mirar.map(x => x.como).filter((v, i, a) => a.indexOf(v) === i).join(' and '))}, ${d.mirar.length === 1 ? 'it\'s' : 'they\'re'} about <b>${esc(n1(tot))} bottles</b> of the ${esc(n1(Math.abs(d.dif)))}. A pour change wouldn't fix this, so there's nothing to try until they take from a bottle.</div>
        ${o.recetas ? '<div class="pt-btns"><button type="button" class="pt-btn az" data-pt-recetas="1">Open Recipes</button></div>' : '<p class="pt-p gr">Fix them in Settings › Toast › Recipes on the phone.</p>'}</div>`;
    }
    if (d.openBar > 0) h += `<div class="pt-wy gx">${esc(n1(d.openBar))} open-bar packages sold ${esc(R.corto)} take from no bottle (Toast sells them per person). They may be part of any gap.</div>`;

    // Las recetas y pours que la usan.
    const filas = d.usos.map(u => {
      const k = u.kind + ':' + u.id;
      const sub = u.kind === 'line' ? (u.modificador ? 'with a spirit · ' : u.eleccion ? 'house spirit · ' : '') + n1(u.q) + ' sold'
        : u.kind === 'glass' ? 'glass · ' + n1(u.q) + ' sold' : u.kind === 'bottle' ? 'bottle · ' + n1(u.q) + ' sold'
        : (u.medida ? u.medida + ' · ' : '') + n1(u.q) + ' sold';
      let der;
      if (u.kind === 'pour') der = `<div class="pt-lock">${esc(ozT(u.oz))} oz<small>bar pour</small></div>`;
      else if (u.kind === 'bottle') der = '<div class="pt-lock">whole bottle</div>';
      else if (ab) {
        const ch = (Array.isArray(ab.prueba.changes) ? ab.prueba.changes : []).find(c => c.kind === u.kind && String(c.id) === String(u.id));
        der = `<div class="pt-oz${ch ? ' up' : ''}">${esc(ozT(u.oz))} oz${ch ? `<small>was ${esc(ozT(ch.before))}</small>` : ''}</div>`;
      } else if (puedeProbar && editable(u)) {
        const v = k in borr ? borr[k] : u.oz;
        der = `<div class="pt-step"><button type="button" class="pt-sb" data-pt-step="${esc(k)}:-1" aria-label="Less"><i class="ti ti-minus" aria-hidden="true"></i></button><span class="${Math.abs(v - u.oz) > 1e-9 ? 'up' : ''}">${esc(ozT(v))} oz${Math.abs(v - u.oz) > 1e-9 ? `<small>was ${esc(ozT(u.oz))}</small>` : ''}</span><button type="button" class="pt-sb" data-pt-step="${esc(k)}:1" aria-label="More"><i class="ti ti-plus" aria-hidden="true"></i></button></div>`;
      } else der = `<div class="pt-oz">${esc(ozT(u.oz))} oz</div>`;
      return `<div class="pt-rc"><div class="n"><b>${esc(u.receta)}</b><small>${esc(sub)}</small></div>${der}</div>`;
    }).join('');
    const ef = puedeProbar ? efecto(d.usos, borr, d.item) : 0;
    // El chip encendido es el que dice el borrador: movidas las onzas a
    // mano, ninguno (Axel, 2026-12-22, con la captura de Triage Vanilla:
    // "One step" seguía encendido con 1 → 2 oz).
    const mismo = (a, b) => { const ka = Object.keys(a).sort(), kb = Object.keys(b).sort();
      return ka.length === kb.length && ka.every((k, i) => k === kb[i] && Math.abs(num(a[k]) - num(b[k])) < 1e-9); };
    const modoOn = (m) => (st.modo || 'paso') === m && mismo(borr, sugerir(d.usos, d.dif, m));
    const hayPours = d.usos.some(u => u.kind === 'pour');
    h += `<div class="pt-car"><div class="pt-k">What uses it · ${esc(R.corto)}</div>
      ${puedeProbar && tocables.length ? `<div class="pt-seg"><button type="button" class="${modoOn('paso') ? 'on' : ''}" data-pt-modo="paso">One step · ${corto ? '+' : '−'}0.25 oz</button><button type="button" class="${modoOn('conteo') ? 'on' : ''}" data-pt-modo="conteo">What the count says</button></div>` : ''}
      ${filas || '<p class="pt-p gr">Nothing Toast sold took from it ${esc(R.corto)}.</p>'}
      ${puedeProbar && ef ? `<div class="pt-wy s">Selling like ${esc(R.corto)}, this takes about <b>${esc(n1(Math.abs(ef)))} ${ef > 0 ? 'more' : 'fewer'} bottle${Math.abs(ef) === 1 ? '' : 's'}</b> a week, of the ${esc(n1(Math.abs(d.dif)))} ${corto ? 'short' : 'over'}. The next count says whether it worked.</div>` : ''}
      ${hayPours ? '<div class="pt-wy gx">Bar pours (Single, Up/Rx…) are the same for every bottle (Settings › Toast › Pours), so they aren\'t changed from here.</div>' : ''}
      ${puedeProbar && tocables.length ? '<p class="pt-p gr">Trying changes the recipes in BarStock only; Toast doesn\'t keep recipes. Live and Running out use the new ounces from now, and the app remembers what they were.</p>' : ''}
      ${!puede() ? '<p class="pt-p gr">Only someone who can edit recipes can try a pour.</p>' : ''}
      ${d.sinTabla && puede() ? '<p class="pt-p gr">Trying a pour needs one update to the database first (migration 063).</p>' : ''}</div>`;

    // El historial de la botella.
    const ps = d.pruebas;
    h += `<div class="pt-car"><div class="pt-k">Changes · ${ps.length ? ps.length : 'none yet'}</div>
      ${ps.length ? ps.map(p => {
        const cs = Array.isArray(p.changes) ? p.changes : [];
        const que = cs.map(c => `${esc(c.recipe)} ${esc(ozT(c.before))} → ${esc(ozT(c.after))}`).join(', ');
        const res = p.verdict ? ` · next count: ${p.gap_before < 0 ? 'short' : 'over'} ${esc(n1(Math.abs(num(p.gap_before))))} → ${esc(n1(Math.abs(num(p.gap_after))))}` : '';
        return `<div class="pt-li"><div><b>${esc(fecha(p.started_at))} · ${cs.length} change${cs.length === 1 ? '' : 's'}</b><small>${que}${p.started_by ? ' · ' + esc(p.started_by) : ''}${res}</small></div><span class="${p.status === 'overpour' ? 'ma' : p.status === 'kept' ? 'ok' : 'pt-sk'}">${esc(ESTADO[p.status] || p.status)}</span></div>`;
      }).join('') : '<p class="pt-p gr">Every pour change for this bottle shows here, with what the next count said.</p>'}</div>`;
    return { html: h, puedeProbar: puedeProbar && tocables.length > 0, hayCambio: Object.keys(borr).length > 0 };
  }

  // La tarjeta de Trend con las pruebas abiertas (sólo el último conteo).
  function htmlTrying(base) {
    const xs = abiertas(base);
    if (!xs.length) return '';
    const listo = xs.some(a => a.veredicto);
    return `<div class="pt-car sky"><div class="pt-k sky">${listo ? 'Tries, one count later' : 'Trying now'} · ${xs.length}</div>
      ${xs.map(a => htmlPrueba(a, puede())).join('<div class="pt-sep"></div>')}</div>`;
  }

  // La línea de un producto en Keeps happening.
  function htmlLinea(l) {
    if (!l) return '';
    return `<div class="pt-lee">${l.tag ? `<span class="pt-tag ${l.tag.tono}">${esc(l.tag.t)}</span>` : ''}<span>${esc(l.txt)}</span><i class="ti ti-chevron-right" aria-hidden="true"></i></div>`;
  }

  // El borrador: un paso más o menos en una receta.
  function mover(d, st, k, dir) {
    const u = d.usos.find(x => x.kind + ':' + x.id === k);
    if (!u || !editable(u)) return st;
    const p = pasoDe(u);
    const b = Object.assign({}, st.borrador || {});
    const v = Math.max(p, r2((k in b ? num(b[k]) : u.oz) + dir * p));
    if (Math.abs(v - u.oz) < 1e-9) delete b[k]; else b[k] = v;
    return Object.assign({}, st, { borrador: b });
  }
  function inicial(d, modo) {
    return { modo: modo || 'paso', borrador: d.mirar.length ? {} : sugerir(d.usos, d.dif, modo || 'paso') };
  }

  window.BarStockPourTries = {
    // las cuentas (las prueba tools/test-pour-tries.js)
    juntarUsos, sumarSinVentas, mirarPrimero, openBar, sugerir, efecto, veredicto, cicloQueJuzga, linea, seParece, nucleo,
    // leer y escribir
    leerPruebas, producto, trend, rangoDe, abiertas, probar, decidir, puede, pruebas: () => _pruebas, sinTabla: () => _sinTabla,
    // pintar
    htmlProducto, htmlTrying, htmlLinea, mover, inicial,
    PASO, PASO_COPA, VEREDICTO, DECISIONES
  };
})();
