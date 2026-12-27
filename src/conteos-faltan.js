(() => {
  if (window.BarStockConteosFaltan) return;

  // ── "Suggestions are less precise" ───────────────────────────────────
  //
  // Axel, 2026-12-27: cualquier restaurante "que no completa sus conteos
  // con regularidad debería recibir una alerta en las órdenes diciendo que
  // las sugerencias no son tan precisas por ese detalle y alentando a
  // completar sus conteos cada semana". Lámina "Aviso de conteos en la
  // orden", opción 3 (una línea que se abre), con un destello naranja que
  // la recorre. Aquí está la CUENTA; la pinta mobile-orders (baseHtml).
  //
  // ── Cuándo sale ──────────────────────────────────────────────────────
  //
  // Faltan 2 o más de los últimos 4 conteos semanales. Se quita solo en
  // cuanto hay 3 de 4. Por qué 2 y no 1: lo usado en una semana sólo se
  // sabe con un conteo a cada lado, y la fila que abarca un salto lleva dos
  // semanas juntas y no se usa para aprender. Medido quitándole conteos a
  // Crown (569 productos-semana): faltando 1 de 4 cambia o se pierde 1 de
  // cada 5 sugerencias; contando una semana sí y una no se queda SIN
  // sugerencia casi la mitad. Will's & Bill's contaba así en diciembre.
  //
  //   · Un "Skip this week" vigente es una falta (no hubo conteo).
  //   · La semana de ahora, sin contar y sin saltar, todavía no cuenta: no
  //     se regaña a nadie el domingo por la mañana.
  //   · Las semanas de antes del primer conteo no son faltas: un
  //     restaurante nuevo no lo ve. Sin ningún conteo tampoco: su orden ya
  //     dice "No count yet".
  //
  // ── De dónde sale ────────────────────────────────────────────────────
  //
  // Sólo de lo de BarStock, sin ninguna integración: los conteos cerrados
  // (count_sessions, y cycle_periods para los que entran por archivo) y los
  // saltos (count_skips, ya leídos por count-skip). Dos lecturas de pocas
  // filas, guardadas media hora. No escribe nada ni cambia cantidades.

  const VENTANA = 4, FALTAN_MIN = 2;
  const DIA = 864e5;
  const W = () => window.BarStockWeek;
  const deClave = (k) => { const [a, m, d] = k.split('-').map(Number); return new Date(a, m - 1, d, 12); };
  const mas = (k, n) => { const d = deClave(k); d.setDate(d.getDate() + n); return W().key(d); };
  const valida = (x) => { const d = new Date(x); return x && !isNaN(d.getTime()) ? d : null; };
  // Un conteo que se cierra a las 12:47 de la noche es el del domingo.
  const noche = (d) => W().key(new Date(d.getTime() - 5 * 36e5));

  // cierres y saltos: fechas. hoy: Date.
  // → { semanas: [{ dia, ok }], faltan, de, cerrar } o null si no avisa.
  function cuenta({ cierres, saltos, hoy }) {
    if (!W()) return null;
    const contadas = new Map();          // lunes de la semana → el día que se contó
    for (const x of cierres || []) {
      const d = valida(x);
      if (!d) continue;
      const k = W().cycleWeekKey(d), n = noche(d);
      if (!contadas.has(k) || contadas.get(k) < n) contadas.set(k, n);
    }
    if (!contadas.size) return null;
    const saltadas = new Set((saltos || []).map(valida).filter(Boolean).map(d => W().cycleWeekKey(d)));
    const orden = [...contadas.keys()].sort();
    const primera = orden[0], ultima = orden[orden.length - 1];
    const ahora = W().cycleWeekKey(hoy);
    const fin = contadas.has(ahora) || saltadas.has(ahora) ? ahora : mas(ahora, -7);

    const ventana = (hasta, hay) => {
      const l = [];
      for (let i = VENTANA - 1; i >= 0; i--) { const k = mas(hasta, -7 * i); if (k >= primera) l.push({ k, ok: hay(k) }); }
      return l;
    };
    const faltas = (l) => l.filter(x => !x.ok).length;
    const v = ventana(fin, k => contadas.has(k));
    if (faltas(v) < FALTAN_MIN) return null;

    // Cuántos conteos seguidos lo quitan, desde el próximo.
    let cerrar = 1;
    while (cerrar < VENTANA && faltas(ventana(mas(fin, 7 * cerrar), k => k > fin || contadas.has(k))) >= FALTAN_MIN) cerrar++;

    // El día de una falta: el mismo de la semana en que se contó la última
    // vez (el domingo, casi siempre), que es como la recuerda quien cuenta.
    const salto = Math.round((deClave(contadas.get(ultima)) - deClave(ultima)) / DIA);
    return { semanas: v.map(x => ({ dia: x.ok ? contadas.get(x.k) : mas(x.k, salto), ok: x.ok })), faltan: faltas(v), de: v.length, cerrar };
  }

  // ── Los textos, en un solo sitio ─────────────────────────────────────
  const MES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const TEXTO = {
    linea: (x) => 'Suggestions are less precise: ' + x.faltan + ' of ' + x.de + ' counts missing',
    porque: (x) => x.faltan + ' of the last ' + x.de + ' weekly counts are missing, so BarStock can’t tell what was used those weeks.',
    animo: (x) => 'Close the next ' + (x.cerrar === 1 ? 'count' : x.cerrar + ' counts') + ' and this goes away.',
    dia: (k) => { const [, m, d] = k.split('-').map(Number); return MES[m - 1] + ' ' + d; }
  };

  // ── Lo leído ─────────────────────────────────────────────────────────
  const VIDA = 30 * 60 * 1000, VIDA_SIN = 3 * 60 * 1000;
  let _r = null, _clave = '', _t = 0, _bien = false, _p = null, _pDe = '';
  // El inicio del ciclo va en la clave: al cerrar un conteo o saltar la
  // semana se mueve, y se lee otra vez sin esperar la media hora.
  const clave = () => {
    const loc = (window.BARSTOCK_CONFIG || {}).LOCATION_NAME || '';
    const C = window.BarStockCycle, ini = C && C.startedAt && C.startedAt();
    return loc && W() ? [loc, ini ? new Date(ini).getTime() : '', W().key(new Date())].join('|') : '';
  };
  const vale = () => !!_clave && _clave === clave() && Date.now() - _t < (_bien ? VIDA : VIDA_SIN);

  async function filas(ruta) {
    const c = window.BARSTOCK_CONFIG || {};
    const r = await fetch(c.SUPABASE_URL + '/rest/v1/' + ruta, { headers: { apikey: c.SUPABASE_KEY, Authorization: 'Bearer ' + c.SUPABASE_KEY } });
    if (!r.ok) throw new Error(await r.text());
    const x = await r.json();
    return Array.isArray(x) ? x : [];
  }
  async function leer() {
    const c = window.BARSTOCK_CONFIG || {};
    if (!c.SUPABASE_URL || !c.SUPABASE_KEY) return null;
    const loc = 'location_name=eq.' + encodeURIComponent(c.LOCATION_NAME), SK = window.BarStockCountSkip;
    // 60 cierres son más de un año: el más viejo de la lista vale como
    // primer conteo, y si hubiera más, ya queda fuera de la ventana.
    const [ses, arch, salt] = await Promise.all([
      filas('count_sessions?' + loc + '&finished_at=not.is.null&select=finished_at&order=finished_at.desc&limit=60'),
      filas('cycle_periods?' + loc + '&origen=in.(count,file)&select=started_at&order=started_at.desc&limit=60'),
      SK && SK.leer ? SK.leer() : []
    ]);
    return cuenta({ cierres: ses.map(f => f.finished_at).concat(arch.map(f => f.started_at)),
      saltos: (salt || []).filter(f => !f.undone_at).map(f => f.skipped_at), hoy: new Date() });
  }
  // Una lectura en vuelo aunque se pinte muchas veces. → true sólo si lo
  // que hay que pintar cambió. Sin red no avisa: mejor nada que un regaño
  // que no toca.
  function cargar() {
    const k = clave();
    if (!k || vale()) return Promise.resolve(false);
    if (_p && _pDe === k) return _p;
    _pDe = k;
    let bien = true;
    const p = _p = leer().catch(e => { bien = false; console.warn('[conteos-faltan] no se pudieron leer los conteos', e && e.message || e); return null; })
      .then(r => {
        if (_p === p) _p = null;
        if (k !== clave()) return false;     // cambió la locación o el ciclo mientras leía
        const cambia = JSON.stringify(r) !== JSON.stringify(leido());
        _r = r; _clave = k; _t = Date.now(); _bien = bien;
        return cambia;
      });
    return p;
  }
  const leido = () => (_clave && _clave === clave() ? _r : null);

  window.BarStockConteosFaltan = { TEXTO, cuenta, cargar, leido };
})();
