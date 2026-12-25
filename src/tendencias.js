(() => {
  if (window.BarStockTendencias) return;

  // ── Qué producto está subiendo y cuál tiene temporada (Trends) ──────
  //
  // Axel, 2026-12-25: "Ejemplo Woodford se está usando como loco esta
  // temporada, y sé que Aperol se dispara en verano". Sobre lámina: la
  // pantalla Trends (la C), explicada como el bloque de la orden (la A).
  // "Constrúyela".
  //
  // Aquí están las reglas y la lectura, y sólo aquí: las usan la pantalla
  // (mobile-trends.js), el bloque verde de la orden (mobile-orders.js),
  // la caja del producto (mobile-search.js) y el aviso del lunes
  // (lib/push-cron.js, en el servidor, con ESTE mismo archivo).
  //
  // Los datos son las botellas por semana de cada producto, que calcula
  // Supabase por la noche (migración 064): un año de ventas no se
  // descarga. Lo que Toast no vende, o quien no tiene Toast, va por los
  // conteos: sin Toast, MarginEdge ni TripleSeat también anda.
  //
  // ── Rising: la regla ────────────────────────────────────────────────
  //
  // Probada hacia atrás con 41 lunes de Crown (16 de marzo a 21 de
  // diciembre de 2026): 19 avisos en 12 lunes; Woodford y Bulleit salen,
  // y un día suelto de 28 Woodford (16 de diciembre) no lo levanta.
  //   1. Las dos últimas semanas enteras, CADA UNA por encima de cada una
  //      de las 8 de antes. Una semana buena sola no cuenta.
  //   2. Quitando el mejor día de las dos, siguen al menos 1 botella por
  //      encima de lo de siempre (la mediana de esas 8).
  //   3. Y son 1.5× lo de siempre después de quitar lo que creció la casa
  //      entera: en diciembre sube todo, y eso no es noticia de nadie.
  // Una vez dentro, se queda mientras siga claramente por encima de lo
  // que era lo suyo, hasta 4 semanas sin volver a cumplir la regla:
  // después, eso ya ES lo suyo.
  //
  // ── Seasons: la regla ───────────────────────────────────────────────
  //
  // De 3 a 6 meses seguidos, cada uno por encima de todos los demás del
  // año (dos meses buenos de un licor no son una temporada: en Crown el
  // Mozart White salía "July to August" sin serlo), comparado con
  // lo que vendió la casa, con ventas antes y después (algo que entró en
  // abril y se quitó en agosto no es una temporada). Hace falta casi un
  // año; con uno solo se dice que es uno.
  //
  // Nada cambia una cantidad: lo de más lo pone quien toque Add o Use.
  // No es Realtime: una lectura REST al día.

  const N = 57;                    // semanas que trae la 064
  const ANTES = 8;                 // las de comparar
  const DURA = 4;                  // semanas que se queda sin volver a cumplirla
  const VECES = 1.5, MAS = 1;      // 1.5× y una botella
  const DIAS_BIEN = 6;             // días cargados para que una semana valga
  const LARGO = [3, 6], Z_MIN = 3; // meses de una temporada, y cuánto se tiene que notar
  const MESES_MIN = 10;            // meses con ventas para hablar de temporadas
  const LS = 'barstock.tendencias.v1';
  const LS_VISTO = 'barstock.tendencias.visto.v1';
  const RETRASO_MS = 22000;        // después de abrir, sin estorbar la carga

  // ── Fechas, al mediodía UTC para que un cambio de hora no mueva nada ─
  const diaNY = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York',
    year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms == null ? Date.now() : ms));
  const msDe = (d) => Date.parse(String(d).slice(0, 10) + 'T12:00:00Z');
  const masDias = (d, n) => new Date(msDe(d) + n * 864e5).toISOString().slice(0, 10);
  const lunesDe = (d) => masDias(d, -((new Date(msDe(d)).getUTCDay() + 6) % 7));
  const MES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MES_L = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const mesDia = (d) => MES[Number(String(d).slice(5, 7)) - 1] + ' ' + Number(String(d).slice(8, 10));

  const norm = (s) => String(s == null ? '' : s).trim().replace(/’/g, "'").replace(/\s+/g, ' ').toLowerCase();
  const suma = (xs) => xs.reduce((a, b) => a + b, 0);
  const media = (xs) => (xs.length ? suma(xs) / xs.length : 0);
  function mediana(xs) {
    if (!xs.length) return 0;
    const o = xs.slice().sort((a, b) => a - b), m = o.length >> 1;
    return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
  }
  // "3", "3.5": como el resto de la app.
  const uno = (n) => (Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, '');

  // ── De la fila de Supabase a las series ─────────────────────────────
  //
  // → [{ p, w: [57 | null], m: [57 | null], t, toast, lunes, casa }]
  // w y m en botellas; null en una semana sin datos (sin cargar o sin
  // contar). `casa`: lo de toda la barra, semana a semana.
  function series(x) {
    const out = [];
    const grupo = (filas, lunes, vale, toast) => {
      const xs = (filas || []).map(f => ({
        p: f.p, toast, lunes, t: f.t || null,
        w: Array.from({ length: N }, (_, i) => (vale[i] && f.w && f.w[i] != null ? Number(f.w[i]) / 10 : null)),
        m: Array.from({ length: N }, (_, i) => (f.m && i >= N - f.m.length ? Number(f.m[i - (N - f.m.length)]) / 10 : null))
      }));
      const casa = Array.from({ length: N }, (_, i) => (vale[i] ? suma(xs.map(s => s.w[i] || 0)) : null));
      xs.forEach(s => { s.casa = casa; out.push(s); });
    };
    if (x && x.toast) grupo(x.ventas, x.toast.lunes, (x.toast.dias || []).map(d => d >= DIAS_BIEN), true);
    if (x && x.conteo) grupo(x.usos, x.conteo.lunes, (x.conteo.hay || []).map(Boolean), false);
    return out;
  }
  // El lunes en que empieza la semana i.
  const lunesDeI = (s, i) => masDias(s.lunes, (i - N) * 7);

  // ¿Sube en la semana e (y la de antes)? → { siempre, ahora } o null.
  function subeEn(s, e) {
    const a = s.w[e - 1], b = s.w[e];
    if (a == null || b == null) return null;
    // Las 8 de antes que tengan datos, sin ir más atrás de 10: una semana
    // sin contar no estorba, un hueco grande sí.
    const idx = [];
    for (let i = e - 2; i >= Math.max(0, e - 11) && idx.length < ANTES; i--) if (s.w[i] != null) idx.push(i);
    if (idx.length < ANTES) return null;
    const antes = idx.map(i => s.w[i]);
    const tope = Math.max(...antes);
    if (!(a > tope && b > tope)) return null;
    const siempre = mediana(antes);
    // Sin el mejor día: quedan 11 de los 12 que abre el bar (de los conteos no se sabe el día: van las dos
    // semanas, que ya son dos seguidas).
    const top = Math.max(s.m[e - 1] || 0, s.m[e] || 0);
    const limpio = s.toast ? Math.max(0, a + b - top) * 12 / 11 / 2 : (a + b) / 2;
    if (limpio < siempre + MAS) return null;
    const casa = media([s.casa[e - 1], s.casa[e]]) / Math.max(1e-9, mediana(idx.map(i => s.casa[i])));
    if (limpio / Math.max(1, casa) < VECES * siempre) return null;
    return { siempre, ahora: (a + b) / 2 };
  }

  // Lo de estas mismas fechas el año pasado (4 semanas desde la primera
  // de la subida). null si no se veía todavía.
  function anoPasado(s, i0) {
    const idx = [0, 1, 2, 3].map(k => i0 - 52 + k).filter(i => i >= 0 && s.w[i] != null);
    if (idx.length < 2) return null;
    const d = masDias(lunesDeI(s, idx[idx.length >> 1]), 3), n = Number(d.slice(8, 10));
    return { v: media(idx.map(i => s.w[i])), cuando: (n <= 10 ? 'early' : n <= 20 ? 'mid' : 'late') + ' ' + MES_L[Number(d.slice(5, 7)) - 1] + ' last year',
      fiestas: ['11', '12', '01'].includes(d.slice(5, 7)) };
  }

  // → la subida de un producto, o null.
  function subida(s) {
    let act = null;
    for (let e = N - 11; e < N; e++) {                 // hasta donde hay "mejor día"
      const f = subeEn(s, e);
      if (!act) { if (f) act = { siempre: f.siempre, i0: e - 1, desdeE: e, ult: e }; continue; }
      if (f) { act.ult = e; continue; }
      if (e - act.ult > DURA) { act = null; continue; }
      const a = s.w[e - 1], b = s.w[e];
      if (a == null || b == null || (a + b) / 2 < Math.max(act.siempre + MAS, act.siempre * VECES)) act = null;
    }
    if (!act) return null;
    const a = s.w[N - 2], b = s.w[N - 1], ahora = (a + b) / 2;
    const ap = anoPasado(s, act.i0);
    return {
      producto: s.p, siempre: act.siempre, ahora, semanas: [a, b], alta: Math.max(a, b),
      veces: act.siempre >= 0.3 ? ahora / act.siempre : null,
      desde: lunesDeI(s, act.i0), nueva: act.desdeE === N - 1, toast: s.toast,
      servido: s.t || null, anoPasado: ap,
      tambien: !!(ap && ap.v >= act.siempre * 1.25 && ap.v >= act.siempre + 0.5)
    };
  }

  // ── El año de un producto, mes a mes ────────────────────────────────
  //
  // Cada semana va al mes de su jueves. De cada mes, el más reciente.
  // → { meses: [12 × { m, ano, v, n, rel } | null], vistos, unAno }
  function ano(s) {
    const por = new Map();
    const totalCasa = media(s.casa.slice(-52).filter(x => x != null)) || 1;
    for (let i = N - 52; i < N; i++) {
      if (s.w[i] == null) continue;
      const j = masDias(lunesDeI(s, i), 3), k = j.slice(0, 7);
      const x = por.get(k) || { ws: [], cs: [] };
      x.ws.push(s.w[i]); x.cs.push(s.casa[i]);
      por.set(k, x);
    }
    const meses = Array(12).fill(null);
    for (const k of [...por.keys()].sort()) {
      const x = por.get(k), m = Number(k.slice(5, 7)) - 1, v = media(x.ws);
      meses[m] = { m, ano: Number(k.slice(0, 4)), k, v, ws: x.ws, n: x.ws.length,
        rel: v / Math.max(1e-9, media(x.cs) / totalCasa) };
    }
    const con = meses.filter(x => x && x.n >= 2);
    return { meses, vistos: con.length, unAno: new Set(meses.filter(Boolean).map(x => x.ano)).size <= 1 };
  }

  // → la temporada de un producto, o null.
  function temporada(s, a) {
    a = a || ano(s);
    if (a.vistos < MESES_MIN) return null;
    const orden = a.meses.filter(x => x && x.n >= 2).sort((x, y) => (x.k < y.k ? -1 : 1));
    let mejor = null;
    // Ni el primer mes visto ni los dos últimos: no se sabe si empezó
    // antes, ni si ya acabó (eso es Rising).
    for (let i = 1; i + LARGO[0] <= orden.length - 2; i++) {
      for (let n = LARGO[0]; n <= LARGO[1] && i + n <= orden.length - 2; n++) {
        const den = orden.slice(i, i + n), fue = orden.slice(0, i).concat(orden.slice(i + n));
        const alto = media(den.map(x => x.rel)), bajo = Math.max(media(fue.map(x => x.rel)), mediana(fue.map(x => x.rel)));
        const antes = media(orden.slice(0, i).map(x => x.v)), luego = media(orden.slice(i + n).map(x => x.v));
        if (!(antes >= 0.2 && luego >= 0.2)) continue;
        // Más alta que lo de antes Y que lo de después, sin comparar con la
        // casa: algo que baja y ya no vuelve no es una temporada (en W&B,
        // el Tito's salía "March to June" por haber bajado en julio).
        const dentro = media(den.map(x => x.v));
        if (dentro < 1.25 * antes || dentro < 1.25 * luego) continue;
        const min = Math.min(...den.map(x => x.rel)), max = Math.max(...fue.map(x => x.rel));
        if (min <= max) continue;                                    // un mes de fuera igual de alto: no hay forma
        const A = [].concat(...den.map(x => x.ws)), B = [].concat(...fue.map(x => x.ws));
        const va = media(A.map(x => (x - media(A)) ** 2)), vb = media(B.map(x => (x - media(B)) ** 2));
        const z = (media(A) - media(B)) / Math.sqrt(Math.max(1e-9, va / A.length + vb / B.length));
        const veces = alto / bajo;
        if (veces < 1.25 || z < Z_MIN || media(A) - media(B) < 0.4) continue;
        const punt = z * Math.sqrt(n);
        if (!mejor || punt > mejor.punt) mejor = { punt, den, veces, alto: media(A), bajo: media(B), z };
      }
    }
    if (!mejor) return null;
    const ms = mejor.den.map(x => x.m);
    const suave = mejor.veces < VECES;
    return { producto: s.p, meses: ms, desde: ms[0], hasta: ms[ms.length - 1], veces: mejor.veces, z: mejor.z,
      alto: mejor.alto, bajo: mejor.bajo, suave, extra: suave ? 0 : Math.max(1, Math.round(mejor.alto - mejor.bajo)) };
  }
  // El primer día de la temporada que viene, desde `hoy`.
  function empieza(t, hoy) {
    const y = Number(hoy.slice(0, 4)), d = (a) => a + '-' + String(t.desde + 1).padStart(2, '0') + '-01';
    return d(y) > hoy ? d(y) : d(y + 1);
  }

  // ── Todo junto ──────────────────────────────────────────────────────
  let _memo = null, _de = null;
  function calcular(x) {
    if (x && x === _de) return _memo;
    const ss = series(x);
    const porNombre = new Map();
    const subiendo = [], temporadas = [];
    for (const s of ss) {
      const a = ano(s), t = temporada(s, a), u = subida(s);
      porNombre.set(norm(s.p), { serie: s, ano: a, temporada: t, subida: u });
      if (u) subiendo.push(u);
      if (t) temporadas.push(t);
    }
    subiendo.sort((p, q) => (q.veces || 99) - (p.veces || 99));
    temporadas.sort((p, q) => (p.suave - q.suave) || (q.veces - p.veces));
    // Desde cuándo hay datos, y cuántas semanas valen: lo que la pantalla
    // dice cuando todavía no puede saber algo.
    const ref = ss.find(s => s.toast) || ss[0] || null;
    const val = ref ? ref.casa.map((c, i) => (c != null && c > 0 ? i : -1)).filter(i => i >= 0) : [];
    const mesesVistos = ref ? new Set(val.map(i => masDias(lunesDeI(ref, i), 3).slice(0, 7))).size : 0;
    _memo = { subiendo, temporadas, porNombre,
      semanas: val.length, desdeDatos: ref && val.length ? lunesDeI(ref, val[0]) : null,
      hasta: ref ? ref.lunes : null, toast: !!(ref && ref.toast),
      sabeSubir: val.length >= ANTES + 2, sabeTemporadas: mesesVistos >= MESES_MIN + 1 };
    _de = x;
    return _memo;
  }

  // ── Las frases, una vez para todos los sitios ───────────────────────
  const plural = (n) => (/s$/i.test(n) ? n : n + 's');
  // "Old Fashioneds went from 7 to 26 a week."
  function porque(u) {
    const t = (u.servido || [])[0];
    if (t) {
      const que = t[0] === 'r' ? plural(t[1] || 'Drink') : t[0] === 'g' ? 'Glasses' : t[0] === 's' ? 'Straight pours' : 'Bottles';
      const a = Math.round(t[2]), b = Math.round(t[3]);
      if (b > a) return a > 0 ? que + ' went from ' + a + ' to ' + b + ' a week.' : que + ' went from almost none to ' + b + ' a week.';
    }
    return (u.toast ? 'Sales' : 'Use') + ' went from ' + uno(u.siempre) + ' to ' + uno(u.ahora) + ' bottles a week.';
  }
  function dosSemanas(u) {
    const [a, b] = u.semanas.map(uno), v = u.toast ? 'It sold ' : 'You used ';
    return a === b ? v + a + ' bottles in each of the last two weeks.' : v + a + ' and ' + b + ' bottles in the last two weeks.';
  }
  function textoAno(u) {
    if (!u.tambien) return '';
    return 'It was also up in ' + u.anoPasado.cuando + ', so it may be ' + (u.anoPasado.fiestas ? 'the holidays.' : 'the season.');
  }
  function mesesTxt(t) { return MES_L[t.desde] + ' to ' + MES_L[t.hasta]; }
  function textoTemporada(t) {
    if (t.suave) return { b: 'Mild, highest from ' + mesesTxt(t) + '.', p: 'The change is too small to add bottles.' };
    const v = t.veces >= 1.95 ? String(Math.round(t.veces)) : uno(t.veces);
    return { b: mesesTxt(t) + ', about ' + v + '× the rest of its year.',
      p: 'The last order in ' + MES_L[(t.desde + 11) % 12] + ' will suggest ' + t.extra + ' extra.' };
  }
  // El aviso del lunes: "Bulleit 3.7× its usual, Jasci 2.5× and
  // Woodford 2.3×". Todos los nombres, sin "N more" (Axel, 2026-12-14).
  function fraseAviso(us, corto) {
    const f = corto || ((x) => x);
    let puesto = false;
    const xs = us.map(u => {
      if (u.veces == null) return f(u.producto) + ' ' + uno(u.ahora) + ' a week';
      const t = f(u.producto) + ' ' + uno(u.veces) + '×' + (puesto ? '' : ' its usual');
      puesto = true;
      return t;
    });
    return xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1];
  }

  // ── Lo de más en la orden ───────────────────────────────────────────
  //
  // Con lo que sugerencia.js ya calcula: la orden que haría falta si cada
  // semana fuera como la MÁS ALTA de las dos últimas (o como su
  // temporada), menos la que ya sugiere. Puede dar 0: lo que ya se
  // sugiere (lo reciente de Toast y su colchón) a veces ya lo cubre.
  // → { tipo: 'sube' | 'temporada', n, siempre, ahora, pedir, u | t } o null
  function extraDe(r, sg, hoy) {
    const c = guardado();
    if (!c || !r) return null;
    const x = c.porNombre.get(norm(r.item));
    if (!x) return null;
    const S = window.BarStockSugerencia;
    const con = (semanal) => {
      const y = sg && S && S.para ? S.para(r, null, semanal) : null;
      return y ? Math.max(0, (Number(y.pedirCon) || 0) - (Number(sg.pedir) || 0)) : null;
    };
    if (x.subida) return { tipo: 'sube', n: con(x.subida.alta), siempre: x.subida.siempre, ahora: x.subida.ahora, pedir: sg ? sg.pedir : null, u: x.subida };
    const t = x.temporada;
    if (!t || t.suave || !sg || !S || !S.ventana) return null;
    // Sólo la última orden antes de que empiece: la que tiene que durar
    // hasta dentro de la temporada.
    const d = hoy || diaNY(), ini = empieza(t, d), w = S.ventana(r.vendor);
    if (!w || !(d < ini && ini < w.hasta)) return null;
    return { tipo: 'temporada', n: con(t.alto), siempre: t.bajo, ahora: t.alto, pedir: sg.pedir, t };
  }

  // ── La lectura: una vez al día y guardada en el teléfono ────────────
  function leerLS(k) {
    try { const x = JSON.parse(window.localStorage.getItem(k) || '{}'); return x && typeof x === 'object' ? x : {}; }
    catch (e) { return {}; }
  }
  function guardarLS(k, x) {
    try { window.localStorage.setItem(k, JSON.stringify(x)); } catch (e) { /* sin almacén: se pide otra vez */ }
  }
  let _loc = null, _datos = null, _sinTabla = false;
  const _oyentes = new Set();
  const alCambiar = (f) => { _oyentes.add(f); return () => _oyentes.delete(f); };
  const avisar = () => _oyentes.forEach(f => { try { f(); } catch (e) { console.warn('[tendencias]', e); } });

  // Lo ya leído, calculado; null si no hay nada todavía.
  function guardado() { return _datos ? calcular(_datos) : null; }

  async function locacion() {
    const C = window.BarStockInventoryCloud;
    if (!C || typeof C.fetchLocationId !== 'function') return null;
    try { return await C.fetchLocationId(); } catch (e) { return null; }
  }
  let _enVuelo = null;
  function cargar(opts) {
    if (_enVuelo) return _enVuelo;
    _enVuelo = (async () => {
      const o = opts || {};
      const loc = o.loc || await locacion();
      if (!loc) return null;
      const ahora = o.ahora == null ? Date.now() : o.ahora, hoy = diaNY(ahora);
      if (_loc !== loc) { _loc = loc; _datos = null; }
      const todo = window.localStorage ? leerLS(LS) : {};
      const e = todo[loc];
      if (e && e.x && !_datos) { _datos = e.x; avisar(); }
      // El lunes la semana nueva llega a media mañana, con el domingo ya
      // cargado: hasta tenerla, se vuelve a mirar cada 3 horas.
      const lun = lunesDe(hoy);
      const vieja = !!(e && e.x && hoy === lun && ((e.x.toast || e.x.conteo || {}).lunes || '') < lun && ahora - (e.ms || 0) > 3 * 3600e3);
      if (e && e.dia === hoy && !vieja && !o.forzar) { _sinTabla = !!e.sin; return guardado(); }
      const c = window.BARSTOCK_CONFIG || {};
      if (!c.SUPABASE_URL || !c.SUPABASE_KEY) return guardado();
      let r;
      try {
        r = await fetch(c.SUPABASE_URL + '/rest/v1/product_trends_cache?location_id=eq.' + encodeURIComponent(loc) + '&select=trends,computed_at',
          { headers: { apikey: c.SUPABASE_KEY, Authorization: 'Bearer ' + c.SUPABASE_KEY } });
      } catch (err) { return guardado(); }               // sin red: lo de ayer
      let x = null;
      if (r.ok) {
        try { const f = await r.json(); x = Array.isArray(f) && f[0] && f[0].trends; } catch (err) { return guardado(); }
        _sinTabla = false;
      } else if (r.status === 404) _sinTabla = true;      // sin la 064: hoy ya no se pregunta más
      else return guardado();
      todo[loc] = { dia: hoy, ms: ahora, x: x || (e && e.x) || null, sin: _sinTabla };
      if (window.localStorage) guardarLS(LS, todo);
      if (_loc === loc) { _datos = todo[loc].x; avisar(); }
      return guardado();
    })().finally(() => { _enVuelo = null; });
    return _enVuelo;
  }

  // ── El número rojo de More: lo que empezó a subir y no se ha visto ──
  const clave = (u) => norm(u.producto) + '|' + u.desde;
  function sinVer() {
    const c = guardado();
    if (!c || !_loc) return 0;
    const v = leerLS(LS_VISTO)[_loc] || [];
    return c.subiendo.filter(u => !v.includes(clave(u))).length;
  }
  function visto() {
    const c = guardado();
    if (!c || !_loc || !sinVer()) return;
    const x = leerLS(LS_VISTO);
    x[_loc] = c.subiendo.map(clave).concat(x[_loc] || []).filter((k, i, a) => a.indexOf(k) === i).slice(0, 80);
    guardarLS(LS_VISTO, x);
    avisar();
  }

  if (window.document) {
    const arrancar = () => setTimeout(() => { cargar().catch(() => {}); }, RETRASO_MS);
    if (document.readyState === 'complete') arrancar();
    else window.addEventListener('load', arrancar, { once: true });
  }

  window.BarStockTendencias = {
    calcular, series, subeEn, subida, ano, temporada, empieza, extraDe,
    porque, dosSemanas, textoAno, textoTemporada, mesesTxt, fraseAviso, uno, mesDia, MES, MES_L, norm,
    cargar, guardado, sinTabla: () => _sinTabla, alCambiar, sinVer, visto,
    N, LS, LS_VISTO
  };
})();
