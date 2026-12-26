(() => {
  if (window.BarStockConteoSube) return;

  // ── "Did some arrive without an order?" (Axel, 2026-12-26) ───────────
  //
  // Un producto que se cuenta más alto de lo que había sin que llegara
  // nada: "o no conté bien la semana anterior, o llegó algo sin una orden…
  // y contarlo como cero uso tampoco es la solución, porque sí hubo uso".
  // Al cerrar el conteo (lámina "¿Llegó algo sin orden?", al cerrar) una
  // tarjeta junta todas las preguntas. Tres salidas:
  //
  //   · Yes: cuántas llegaron. Se suman a `ordered` de la semana que se
  //     cierra, lo mismo que "Received without an order" (stock-in.js), y
  //     el uso sale solo: tenía 54, llegaron 12, contó 60, usó 6.
  //   · No, I miscounted last week: las dos semanas se juntan y el uso se
  //     reparte según sus días. Corrige el conteo pasado con el MISMO
  //     lápiz de Counts (theoretical-usage.savePourFix): queda escrito en
  //     count_corrections. Si ni juntas cuadran, no se toca nada.
  //   · Not sure, o nada: no escribe y todo queda como se contó.
  //
  // Se probó que, sin contestar, esa semana llevara "lo normal" en el
  // promedio en vez de cero. NO se usa: cuando el conteo malo fue el
  // anterior, su semana ya salió inflada en esas mismas botellas, y el cero
  // de ésta la compensa. Contra lo que vendió Toast, un vodka que vende 7
  // por semana pasaba de 6.7 a 10.2. Lo que arregla el uso es contestar.
  //
  // Se pregunta desde UNA botella de más (SUBE). Con más de 10
  // productos sale UNA pregunta por todos, y contestar de uno en uno es
  // una de sus salidas. Medido (12 conteos de Crown): 4 por conteo.
  //
  // Funciona sin ninguna integración: sólo con conteos y órdenes. NADA se
  // escribe al contestar: se aplica al tocar Close the count, después de
  // guardar el inventario y antes de cerrar la semana. No es Realtime y no
  // hay tabla nueva.

  const SUBE = 1;                         // botellas de más para preguntar
  const GRUPO = 10;                       // más de 10: una sola pregunta
  const DIA = 864e5;
  const dos = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const f = (n) => String(dos(n)).replace('-', '\u2212');
  const f1 = (n) => String(Math.round((Number(n) || 0) * 10) / 10);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cfg = () => window.BARSTOCK_CONFIG || {};
  const cab = () => ({ 'Content-Type': 'application/json', apikey: cfg().SUPABASE_KEY, Authorization: 'Bearer ' + cfg().SUPABASE_KEY });
  const quien = () => { const g = window.BarStockGuest; return (g && g.nombre && g.nombre()) || ''; };
  const dias = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / DIA);
  const cierreDe = (r) => (r.on_hand_end_adjusted != null ? Number(r.on_hand_end_adjusted) : Number(r.on_hand_end));

  // ── Leer: la semana que este conteo va a cerrar, y la de antes ───────
  //
  // null si no hay nada que preguntar: un reconteo de la misma semana no
  // cierra ninguna, y una semana que Pour·IQ ya no cuenta (evento, o la que
  // abarcó un Skip this week) tampoco necesita que se aclare.
  async function leer() {
    const R = window.BarStockRest, P = window.BarStockParIntelligence, W = window.BarStockWeek;
    if (!R || !P || !W) return null;
    const loc = await P.fetchLocationId();
    if (!loc) return null;
    const semana = W.cycleWeekKey(), base = 'inventory_snapshots?location_id=eq.' + loc;
    if ((await R.leerTodo(base + '&week_start=eq.' + semana + '&select=id&order=id.asc')).length) return null;
    const filas = (await R.leerTodo(base + '&on_hand_end=is.null&week_start=lt.' + semana +
      '&select=id,item_name,on_hand_start,ordered,week_start,is_event_week&order=id.asc'));
    if (!filas.length) return null;
    const saltadas = P.semanasConSalto ? await P.semanasConSalto(filas) : new Set();
    const abiertas = new Map();
    for (const r of filas) {
      const y = abiertas.get(r.item_name);
      if (r.item_name && (!y || r.week_start > y.week_start)) abiertas.set(r.item_name, r);
    }
    for (const [k, r] of abiertas) if (r.is_event_week || saltadas.has(r.week_start)) abiertas.delete(k);
    if (!abiertas.size) return null;
    const ultima = Array.from(abiertas.values()).map(r => r.week_start).sort().pop();
    const desde = new Date(Date.parse(ultima + 'T12:00:00Z') - 42 * DIA).toISOString().slice(0, 10);
    const antes = new Map();
    for (const r of await R.leerTodo(base + '&on_hand_end=not.is.null&week_start=gte.' + desde + '&week_start=lt.' + ultima +
      '&select=id,item_name,on_hand_start,ordered,on_hand_end,on_hand_end_adjusted,week_start&order=id.asc')) {
      const a = abiertas.get(r.item_name), y = antes.get(r.item_name);
      if (a && r.week_start < a.week_start && (!y || r.week_start > y.week_start)) antes.set(r.item_name, r);
    }
    return { loc, semana, abiertas, antes };
  }

  // ── Las cuentas, sin red ─────────────────────────────────────────────
  //
  // Lo normal de esta semana: el promedio por semana por las que lleva
  // abierta (mínimo una). Sin historia, null.
  function pregunta(leido, item, contado, semanal) {
    const a = leido && leido.abiertas.get(item);
    if (!a || contado == null) return null;
    const tenia = Number(a.on_hand_start) || 0, llego = Number(a.ordered) || 0;
    const sube = dos(contado - tenia - llego);
    if (sube < SUBE - 1e-9) return null;
    const largo = Math.max(1, dias(a.week_start, leido.semana) / 7);
    const normal = semanal > 0 ? semanal * largo : null;
    const x = { item, id: a.id, semana: a.week_start, tenia: dos(tenia), llego: dos(llego), contado: dos(contado), sube, normal,
      // Con qué abre el teclado: lo que cuadra con una semana normal, y
      // nunca menos de lo que tuvo que llegar.
      sugiere: Math.max(Math.ceil(sube - 1e-9), Math.round(sube + (normal || 0))), par: null };
    x.par = pareja(x, leido.antes.get(item), leido.semana);
    return x;
  }

  // Las dos semanas juntas: lo que había hace dos, más lo que llegó, menos
  // lo de ahora. Se reparte por días. null si da negativo.
  function pareja(x, p, semanaNueva) {
    if (!p || p.on_hand_start == null) return null;
    const entro = Number(p.ordered) || 0, inicio = Number(p.on_hand_start) || 0;
    const total = inicio + entro + x.llego - x.contado;
    if (total < -1e-9) return null;
    const d1 = Math.max(1, dias(p.week_start, x.semana)), d2 = Math.max(1, dias(x.semana, semanaNueva));
    const antes = total * d1 / (d1 + d2);
    return { semana: p.week_start, inicio: dos(inicio), entro: dos(entro), total: dos(total), antes: dos(antes), ahora: dos(total - antes),
      decia: dos(inicio + entro - cierreDe(p)), corregido: dos(inicio + entro - antes) };
  }

  const usoCon = (x, n) => dos(x.tenia + x.llego + n - x.contado);

  // ── El estado: lo contestado, sin escribir ───────────────────────────
  //
  // Una respuesta vale para el número que se contestó: si se vuelve a
  // contar el producto y cambia, se pregunta otra vez.
  let _leido = null, _r = new Map(), _grupo = null, _unoAUno = false, _ab = null, _modo = 'q', _q = 1;
  const huella = (x) => [x.id, x.tenia, x.llego, x.contado].join('|');
  const respuesta = (x) => { const r = _r.get(x.item); return r && r.h === huella(x) ? r : null; };

  async function preparar() {
    const l = await leer();
    if (!l || !_leido || l.loc !== _leido.loc || l.semana !== _leido.semana) { _r = new Map(); _grupo = null; _unoAUno = false; _ab = null; _modo = 'q'; }
    _leido = l;
    return !!l;
  }
  function olvidar() { _leido = null; _r = new Map(); _grupo = null; _unoAUno = false; _ab = null; _modo = 'q'; }
  // contado(item) → número o null; semanal(item) → botellas por semana o null.
  function lista(contado, semanal) {
    if (!_leido) return [];
    const out = [];
    for (const item of _leido.abiertas.keys()) {
      const x = pregunta(_leido, item, contado(item), semanal(item));
      if (x) out.push(x);
    }
    return out.sort((a, b) => b.sube - a.sube || a.item.localeCompare(b.item));
  }
  const enGrupo = (xs) => xs.length > GRUPO && !_unoAUno;
  const faltan = (xs) => (enGrupo(xs) ? (_grupo ? 0 : xs.length) : xs.filter(x => !respuesta(x)).length);

  // ── Guardar, al cerrar ───────────────────────────────────────────────
  // Lo que se va a escribir: sólo Yes y No. Devuelve [{ item, error }].
  function porEscribir(xs) {
    if (enGrupo(xs)) return _grupo === 'no' ? xs.filter(x => x.par).map(x => ({ x, r: { k: 'no' } })) : [];
    return xs.map(x => ({ x, r: respuesta(x) })).filter(o => o.r && !o.r.escrita && (o.r.k === 'si' || (o.r.k === 'no' && o.x.par)));
  }
  async function guardar(xs) {
    const cola = porEscribir(xs), mal = [];
    const uno = async ({ x, r }) => {
      try { await (r.k === 'si' ? llegaron(x, r.n) : corregir(x)); r.escrita = true; }
      catch (e) { console.warn('[conteo-sube] ' + x.item, e); mal.push({ item: x.item, error: (e && e.message) || String(e) }); }
    };
    while (cola.length) await Promise.all(cola.splice(0, 5).map(uno));
    return mal;
  }
  // Se SUMA a lo que diga la fila ahora mismo, no a lo leído al abrir: una
  // orden pudo entrar mientras se contestaba.
  async function llegaron(x, n) {
    const u = cfg().SUPABASE_URL + '/rest/v1/inventory_snapshots?id=eq.' + encodeURIComponent(x.id);
    const r0 = await fetch(u + '&select=id,ordered', { headers: cab() });
    const fila = r0.ok ? (await r0.json())[0] : null;
    if (!fila) throw new Error('This week has no row for it.');
    const r = await fetch(u, { method: 'PATCH', headers: Object.assign(cab(), { Prefer: 'return=representation' }),
      body: JSON.stringify({ ordered: dos((Number(fila.ordered) || 0) + n) }) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    if (!(await r.json()).length) throw new Error('It did not save.');
  }
  // savePourFix no mira las respuestas: se lee de vuelta lo guardado.
  async function corregir(x) {
    const TU = window.BarStockTheoreticalUsage;
    if (!TU || !TU.savePourFix) throw new Error('The fix module did not load.');
    const m = ((window.state && window.state.master) || []).find(r => r.item === x.item);
    await TU.savePourFix(x.par.semana, x.item, m ? m.code : '', x.par.corregido, 'Miscounted', quien());
    const v = await window.BarStockRest.leerTodo('inventory_snapshots?location_id=eq.' + _leido.loc + '&week_start=eq.' + x.par.semana +
      '&item_name=eq.' + encodeURIComponent(x.item) + '&select=id,on_hand_end_adjusted&order=id.asc');
    if (!v.length || Math.abs(Number(v[0].on_hand_end_adjusted) - x.par.corregido) > 0.001) throw new Error('The fix did not save.');
  }

  // ── Pintar ───────────────────────────────────────────────────────────
  const cuantos = (n) => n + (n === 1 ? ' count' : ' counts');
  function tarjeta(xs) {
    const n = faltan(xs);
    return n ? { tono: 'urge', ico: 'truck-delivery', t: cuantos(n) + ' went up with no delivery', s: 'Did something arrive without an order?' }
      : { tono: 'bien', ico: 'check', t: cuantos(xs.length) + ' that went up: answered', s: 'Tap to see or change ' + (xs.length === 1 ? 'it' : 'them') };
  }
  const titulo = (xs) => ['Went up with no delivery', faltan(xs) ? faltan(xs) + ' to answer' : 'All answered'];
  const IGUAL = 'Stays as you counted it';

  function dicho(x, r) {
    if (r.k === 'si') return r.n + ' arrived without an order. Used ' + f(usoCon(x, r.n)) + '.';
    if (r.k === 'no') return x.par ? 'Last count was low. Used ' + f1(x.par.antes) + ' last week and ' + f1(x.par.ahora) + ' this week.'
      : 'Last count was low. The two weeks do not add up, so nothing changes.';
    return 'Not sure. ' + IGUAL + '.';
  }
  const pie = (k, ok) => `<div class="cs-p"><button type="button" class="cf-b cf-b-gh" data-cs-m="q">Back</button><button type="button" class="cf-b cf-b-go" data-cs-ok="${k}"${ok ? '' : ' disabled'}>Save</button></div>`;
  function cuerpo(x) {
    if (_modo === 'si') {
      const u = usoCon(x, _q), ok = u >= 0;
      return `<div class="cs-q">How many arrived?</div>
        <div class="si-step"><button type="button" data-cs-q="-1" aria-label="One less">&minus;</button>
          <input class="si-num" id="csN" type="text" size="3" inputmode="numeric" pattern="[0-9]*" autocomplete="off" aria-label="Bottles that arrived" value="${_q}">
          <button type="button" data-cs-q="1" aria-label="One more">+</button></div>
        <div class="cs-s${ok ? '' : ' mal'}">Had ${f(x.tenia + x.llego)}, ${_q} arrived, counted ${f(x.contado)}.<br><b>${ok ? 'Used ' + f(u) + ' this week' : 'More must have arrived'}</b></div>
        ${x.normal > 0 ? `<div class="cs-t">Its normal is about ${f1(x.normal)}.</div>` : ''}${pie('si', ok)}`;
    }
    if (_modo === 'no') {
      const p = x.par;
      if (!p) return `<div class="cs-q">The two weeks do not add up</div><div class="cs-s">There is more now than two weeks ago, even together.<br><b>Nothing changes</b></div>${pie('no', true)}`;
      return `<div class="cs-q">Share the use between both weeks</div>
        <div class="cs-w"><div><span>Last week</span><b><s>${f(p.decia)}</s>${f1(p.antes)}</b></div><div><span>This week</span><b><s>${f(-x.sube)}</s>${f1(p.ahora)}</b></div></div>
        <div class="cs-s">Two weeks ago ${f(p.inicio)}${p.entro + x.llego > 0 ? ', ' + f(p.entro + x.llego) + ' came in' : ''}, now ${f(x.contado)}.<br><b>Used ${f(p.total)} in both weeks</b></div>
        <div class="cs-t">Last count changes from ${f(x.tenia)} to ${f(p.corregido)}.</div>${pie('no', true)}`;
    }
    return `<div class="cs-q">Did some arrive without an order?</div>
      <button type="button" class="cf-opt" data-cs-m="si"><b>Yes, some arrived</b><small>Say how many</small></button>
      <button type="button" class="cf-opt" data-cs-m="no"><b>No, I miscounted last week</b><small>${x.par ? 'Shares the use between both weeks' : 'The two weeks do not add up'}</small></button>
      <button type="button" class="cf-opt" data-cs-ok="nose"><b>Not sure</b><small>${IGUAL}</small></button>`;
  }
  function fila(x, i) {
    const r = respuesta(x), on = !r && _ab === x.item;
    return `<div class="cs${r ? (r.k === 'nose' ? ' sk' : ' ok') : ''}">
      <div class="cs-h"><button type="button" class="cs-ab" data-cs-ab="${i}" aria-expanded="${on}"><b>${esc(x.item)}</b>
        <small>had ${f(x.tenia)} &middot; ${x.llego ? f(x.llego) + ' came in' : 'nothing came in'} &middot; counted ${f(x.contado)}</small></button>
        ${r ? '' : `<button type="button" class="cs-re" data-cs-re="${i}" aria-label="Count ${esc(x.item)} again"><i class="ti ti-pencil" aria-hidden="true"></i></button><span class="cs-n">+${f(x.sube)}</span>`}</div>
      ${r ? `<div class="cs-r"><i class="ti ti-${r.k === 'nose' ? 'minus' : 'check'}" aria-hidden="true"></i><span>${esc(dicho(x, r))}</span><button type="button" class="cs-c" data-cs-chg="${i}">Change</button></div>`
        : on ? cuerpo(x) : ''}</div>`;
  }
  function html(xs) {
    if (!xs.length) return '<div class="cf-empty">Nothing went up without a delivery.</div>';
    const intro = '<div class="cf-sub">What you leave blank stays as you counted it.</div>';
    if (!enGrupo(xs)) {
      if (!xs.some(x => x.item === _ab && !respuesta(x))) { const s = xs.find(x => !respuesta(x)); _ab = s ? s.item : null; _modo = 'q'; _q = s ? s.sugiere : 1; }
      return intro + xs.map(fila).join('');
    }
    const parejas = xs.filter(x => x.par).length;
    const o = (k, t, s) => `<button type="button" class="cf-opt${_grupo === k ? ' on' : ''}" data-cs-g="${k}" aria-pressed="${_grupo === k}"><b>${t}</b><small>${s}</small></button>`;
    return intro + `<div class="cs"><div class="cs-q cs-q1">${xs.length} products went up. Was a delivery never entered?</div>
      ${o('si', 'Not sure', 'They stay as you counted them')}
      ${o('no', 'No, last count was off', 'Shares the use between both weeks' + (parejas < xs.length ? ' for ' + parejas + ', the rest stay the same' : ''))}
      <button type="button" class="cf-opt" data-cs-g="uno"><b>Answer one by one</b><small>To say how many arrived of each</small></button></div>`;
  }

  // Los toques. Devuelve true si hay que repintar; recontar(item) abre su
  // panel de conteo.
  function tocar(b, xs, recontar) {
    const d = b.dataset, x = xs.find(y => y.item === _ab);
    if (d.csRe !== undefined) { recontar(xs[Number(d.csRe)].item); return false; }
    if (d.csG) { if (d.csG === 'uno') { _unoAUno = true; _grupo = null; } else _grupo = _grupo === d.csG ? null : d.csG; return true; }
    if (d.csAb !== undefined) { const y = xs[Number(d.csAb)]; if (respuesta(y) || y.item === _ab) return false; _ab = y.item; _modo = 'q'; _q = y.sugiere; return true; }
    if (d.csChg !== undefined) { const y = xs[Number(d.csChg)], r = respuesta(y); _r.delete(y.item); _ab = y.item; _q = (r && r.n) || y.sugiere; _modo = !r || r.k === 'nose' ? 'q' : r.k; return true; }
    if (!x) return false;
    if (d.csM) { _modo = d.csM; return true; }
    if (d.csQ) { _q = Math.min(9999, Math.max(1, _q + Number(d.csQ))); return true; }
    if (d.csOk) { _r.set(x.item, Object.assign({ k: d.csOk, h: huella(x) }, d.csOk === 'si' ? { n: _q } : {})); _ab = null; return true; }
    return false;
  }
  function escribir(v) { _q = Math.min(9999, Math.max(1, Number(String(v).replace(/[^0-9]/g, '')) || 1)); }

  window.BarStockConteoSube = { SUBE, GRUPO, leer, pregunta, pareja, preparar, olvidar, lista, faltan, porEscribir, guardar, tarjeta, titulo, html, tocar, escribir,
    _estado: (e) => { if (e && e.leido !== undefined) _leido = e.leido; return { r: _r, grupo: _grupo, ab: _ab, modo: _modo, q: _q }; } };
})();
