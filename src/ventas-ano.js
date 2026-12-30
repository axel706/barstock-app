(() => {
  if (window.BarStockVentasAno) return;

  // ── Toast · Year: este año contra el pasado, y la semana que viene ───
  //
  // Axel, 2026-12-16, lámina "Sales · vs last year", la última opción
  // ("year with one week on top"): una pestaña Year en la pantalla Toast
  // del teléfono con, arriba, lo que se espera de la semana que viene y,
  // debajo, el año hasta ayer y el Net de cada mes contra el año pasado.
  // Aquí viven las cuentas y la lectura; mobile-sales.js sólo pinta.
  //
  // De dónde sale cada número: toast_sales_days.totals (migración 049),
  // partido con `partir` de locaciones-hoy (Net sales = todas las
  // categorías menos "(no sales category)"; Liquor & wine = licor con
  // cócteles, vino y Banquet Beverage). UNA regla para las dos pantallas.
  //
  // Lo que se decidió con Axel antes de construirlo: el año pasado sólo
  // está cargado desde el 16 de diciembre de 2025 (Toast contesta hasta un
  // año atrás). Así que NADA se compara contra lo que no está: un rango
  // del año pasado sólo cuenta con TODOS sus días cargados, y lo que falta
  // se dice. Se va llenando solo con la carga diaria.
  //
  //   · Un mes y el año hasta ayer se comparan por FECHA (1 de diciembre
  //     con 1 de diciembre); una semana, por día de la semana (364 días
  //     atrás: un sábado con un sábado).
  //   · La semana que viene = la misma semana del año pasado × cómo va
  //     este año: la suma de las últimas semanas enteras (hasta 8) contra
  //     las mismas del año pasado, contando sólo las que tienen sus 14
  //     días cargados. Con menos de MIN_TEND no hay ritmo ("no trend
  //     yet"): sale la semana del año pasado tal cual, y lo dice.
  //   · "vs a usual week" de Liquor & wine: la mediana de las últimas 8
  //     semanas enteras de este año (lo de "Order N extra" de la lámina C
  //     queda para después: un cambio a la vez).
  //
  // Hoy no entra en ninguna suma: va a medias, y compararlo con un día
  // entero del año pasado mentiría. Todo es "hasta ayer".

  const MIN_TEND = 4;
  const SEMANAS = 8;
  const VIGENCIA = 10 * 60e3;
  const MES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const LH = () => window.BarStockLocacionesHoy;
  const c2 = (n) => Math.round(n * 100) / 100;

  function sumarDias(iso, n) {
    const d = new Date(iso + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function lunesDe(iso) {
    const d = new Date(iso + 'T12:00:00Z');
    return sumarDias(iso, -((d.getUTCDay() + 6) % 7));
  }
  function rango(a, b) {
    const out = [];
    for (let f = a; f <= b; f = sumarDias(f, 1)) out.push(f);
    return out;
  }
  // La misma fecha un año antes. El 29 de febrero no tiene pareja: no
  // cuenta en ningún lado de la comparación.
  const fechaAnterior = (iso) => iso.slice(5) === '02-29' ? null : (Number(iso.slice(0, 4)) - 1) + iso.slice(4);
  const mediana = (xs) => {
    const v = xs.slice().sort((a, b) => a - b);
    if (!v.length) return null;
    const m = v.length >> 1;
    return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
  };

  // `filas`: toast_sales_days (business_date, closed, complete, totals) de
  // la locación desde el 1 de enero del año pasado. `hoy`: el día de
  // negocio. Sin red.
  function calcular(filas, hoy) {
    const partir = LH() && LH().partir;
    if (!partir) throw new Error('The app is not fully loaded yet.');
    // Un día cuenta sólo cerrado, completo y con totales: uno sin fila (o
    // de antes de la 049) no es un día sin ventas, es un día sin cargar.
    const dia = new Map();
    for (const f of filas || []) {
      if (!f || !f.closed || f.complete === false || f.business_date >= hoy) continue;
      const p = partir(f.totals);
      if (p) dia.set(f.business_date, p);
    }
    const ayer = sumarDias(hoy, -1);
    const anio = Number(hoy.slice(0, 4));
    const anioPrev = anio - 1;

    // Lo de un rango de este año (lo que hay) y, si el año pasado tiene
    // TODAS sus parejas cargadas, lo mismo del año pasado.
    const suma = (fechas) => {
      const o = { net: 0, licor: 0, dias: 0 };
      for (const f of fechas) { const p = dia.get(f); if (p) { o.net += p.net; o.licor += p.licor; o.dias++; } }
      o.net = c2(o.net); o.licor = c2(o.licor);
      return o;
    };
    const comparar = (fechas, aAntes) => {
      const ahora = suma(fechas);
      const antes = fechas.map(aAntes).filter(Boolean);
      const faltan = antes.filter(f => !dia.has(f)).length;
      return { ...ahora, prev: antes.length && !faltan ? suma(antes) : null, faltan };
    };

    // Lo que hay de este año: desde el 1 de enero o desde el primer día
    // cargado (Jockey empieza en junio: su año empieza ahí, y lo dice).
    const primeroEste = [...dia.keys()].filter(f => f.startsWith(anio + '-')).sort()[0] || null;
    const desdeEste = primeroEste && primeroEste > anio + '-01-01' ? primeroEste : anio + '-01-01';
    const ytd = ayer >= desdeEste ? comparar(rango(desdeEste, ayer), fechaAnterior) : { net: 0, licor: 0, dias: 0, prev: null, faltan: 0 };
    ytd.desde = desdeEste;

    // El mes de ayer, hasta ayer.
    const mesAyer = ayer.slice(0, 7);
    const mes = comparar(rango(mesAyer + '-01', ayer), fechaAnterior);
    mes.mes = Number(mesAyer.slice(5)) - 1;
    mes.anio = Number(mesAyer.slice(0, 4));
    mes.hasta = ayer;

    // Cada mes de este año. El año pasado, el mes ENTERO (el de ayer, los
    // mismos días); sin todos sus días, sin marca.
    const meses = MES.map((nombre, m) => {
      const ini = anio + '-' + String(m + 1).padStart(2, '0') + '-01';
      const finMes = sumarDias(m === 11 ? (anio + 1) + '-01-01' : anio + '-' + String(m + 2).padStart(2, '0') + '-01', -1);
      if (ini > ayer) return { mes: m, nombre, futuro: true, net: null, licor: null, prev: null };
      const hasta = finMes < ayer ? finMes : ayer;
      const c = comparar(rango(ini, hasta), fechaAnterior);
      return { mes: m, nombre, futuro: false, actual: hasta === ayer && finMes > ayer,
        net: c.dias ? c.net : null, licor: c.dias ? c.licor : null, prev: c.prev ? c.prev.net : null };
    });

    // La semana que viene, de lunes a domingo, contra la del año pasado
    // (364 días antes) por el ritmo de este año.
    const lunes = lunesDe(hoy);
    const sigLunes = sumarDias(lunes, 7);
    const sig = rango(sigLunes, sumarDias(sigLunes, 6));
    const atras364 = (f) => sumarDias(f, -364);
    const sigPrev = sig.map(atras364);
    const faltanSig = sigPrev.filter(f => !dia.has(f)).length;
    const semanas = [];
    for (let k = 1; k <= SEMANAS; k++) {
      const fs = rango(sumarDias(lunes, -7 * k), sumarDias(lunes, -7 * k + 6));
      const entera = fs.every(f => dia.has(f));
      const ps = fs.map(atras364);
      semanas.push({ ahora: entera ? suma(fs) : null, prev: entera && ps.every(f => dia.has(f)) ? suma(ps) : null });
    }
    const tend = semanas.filter(s => s.ahora && s.prev);
    const factorDe = (k) => {
      const a = tend.reduce((s, x) => s + x.ahora[k], 0), b = tend.reduce((s, x) => s + x.prev[k], 0);
      return b > 0 ? a / b : null;
    };
    const factor = tend.length >= MIN_TEND ? { net: factorDe('net'), licor: factorDe('licor') } : null;
    const enteras = semanas.filter(s => s.ahora).map(s => s.ahora.licor);
    const usualLicor = enteras.length >= 3 ? c2(mediana(enteras)) : null;
    let siguiente;
    if (faltanSig) siguiente = { estado: 'sinAnoPasado', desde: sig[0], hasta: sig[6], faltan: faltanSig, semanasTend: tend.length };
    else {
      const prev = suma(sigPrev);
      const fN = factor && factor.net != null ? factor.net : 1;
      const fL = factor && factor.licor != null ? factor.licor : 1;
      const esperado = { net: c2(prev.net * fN), licor: c2(prev.licor * fL) };
      siguiente = { estado: 'listo', desde: sig[0], hasta: sig[6], prevDesde: sigPrev[0], prevHasta: sigPrev[6],
        prev, factor, semanasTend: tend.length, esperado, usualLicor,
        difLicor: usualLicor == null ? null : c2(esperado.licor - usualLicor) };
    }

    const prevCargados = [...dia.keys()].filter(f => f.startsWith(anioPrev + '-')).sort();
    return { hoy, ayer, anio, anioPrev, ytd, mes, meses, siguiente,
      anoPasadoDesde: prevCargados[0] || null, MIN_TEND };
  }

  // ── Sold del Home contra el año pasado ───────────────────────────────
  //
  // Axel, 2026-12-16, lámina "Sold on the Home · vs last year", C: la
  // línea de Sold dice lo de siempre (contra un día normal) y, al
  // tocarla, contra el mismo día del año pasado. Sold es licor y vino
  // SIN el open bar (toast-sales.js: /liquor/ o /wine/ en la categoría
  // de Toast), así que el año pasado se suma con esa MISMA regla sobre
  // totals: medido en Crown, las dos cuadran al centavo (15 y 16 de
  // diciembre). No es el Liquor & wine de Year, que sí lleva Banquet
  // Beverage.
  //
  // La pareja de un día es el mismo día de la semana 52 semanas antes
  // (364 días: un martes con un martes), como la semana de Year. Salvo
  // los días especiales (Axel, el mismo día: "deberían compararse con el
  // holiday del año pasado, no con el día en el que cae en este año"):
  // Navidad 2026 (viernes) va contra Navidad 2025 (jueves). Y al revés:
  // un día normal cuya pareja fue un día especial (el viernes 3 de julio
  // de 2026 y el 4 de julio de 2025) va contra la semana de antes, 371
  // días: compararlo con un festivo no dice nada.
  const esSold = (cat) => /liquor|wine/i.test(String(cat || ''));

  const iso = (y, m, d) => new Date(Date.UTC(y, m - 1, d, 12)).toISOString().slice(0, 10);
  // El n-ésimo día de la semana `ds` (0 = domingo) de un mes; n = -1, el último.
  function enesimo(y, m, ds, n) {
    if (n > 0) {
      const d1 = new Date(Date.UTC(y, m - 1, 1, 12)).getUTCDay();
      return iso(y, m, 1 + ((ds - d1 + 7) % 7) + (n - 1) * 7);
    }
    const ult = new Date(Date.UTC(y, m, 0, 12));
    return iso(y, m, ult.getUTCDate() - ((ult.getUTCDay() - ds + 7) % 7));
  }
  // El domingo de Pascua (el cálculo gregoriano de siempre, el de Butcher).
  function pascua(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
    const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
    return iso(y, mes, dia);
  }
  // Los días especiales de un bar en EE. UU. La víspera de Thanksgiving
  // va aparte: es de las noches más fuertes del año en la barra.
  function festivos(y) {
    const tg = enesimo(y, 11, 4, 4);
    return {
      [iso(y, 1, 1)]: 'New Year', [iso(y, 2, 14)]: "Valentine's", [iso(y, 3, 17)]: "St. Patrick's",
      [pascua(y)]: 'Easter', [enesimo(y, 5, 0, 2)]: "Mother's Day", [enesimo(y, 5, 1, -1)]: 'Memorial Day',
      [enesimo(y, 6, 0, 3)]: "Father's Day", [iso(y, 7, 4)]: 'July 4', [enesimo(y, 9, 1, 1)]: 'Labor Day',
      [iso(y, 10, 31)]: 'Halloween', [sumarDias(tg, -1)]: 'Thanksgiving Eve', [tg]: 'Thanksgiving',
      [iso(y, 12, 24)]: 'Christmas Eve', [iso(y, 12, 25)]: 'Christmas', [iso(y, 12, 31)]: "New Year's Eve"
    };
  }
  const festivoDe = (f) => festivos(Number(f.slice(0, 4)))[f] || null;

  // { fecha, festivo }: con qué día del año pasado se compara `f`.
  function pareja(f) {
    const fe = festivoDe(f);
    if (fe) {
      const F = festivos(Number(f.slice(0, 4)) - 1);
      const g = Object.keys(F).find(k => F[k] === fe);
      return { fecha: g, festivo: fe };
    }
    let g = sumarDias(f, -364);
    if (festivoDe(g)) g = sumarDias(f, -371);
    return { fecha: g, festivo: null };
  }

  // Lo de Sold de un día de totals: entero, o hasta una hora de Nueva
  // York ({ h, m }) con la cuenta de locaciones-hoy (hastaHora: desde las
  // 4 AM, la hora en curso a prorrata) sobre sólo esas categorías.
  function soldDe(totals, hm) {
    if (!totals || !totals.cats) return null;
    const cats = {};
    for (const [k, v] of Object.entries(totals.cats)) if (esSold(k)) cats[k] = v;
    if (hm) {
      const L = LH();
      const x = L && L.hastaHora ? L.hastaHora({ cats }, hm) : null;
      return x ? x.net : null;
    }
    let n = 0;
    for (const v of Object.values(cats)) n += Number(v && v.net) || 0;
    return c2(n);
  }

  // { ayer, hoy }: cada uno { fecha, festivo, sold } del día pareja, o
  // null si ese día no está cargado entero (no se compara contra lo que
  // no está). `hm` es la hora del Sync de hoy, para cortarlo igual.
  function vsSold(filas, ayer, hoy, hm) {
    const fila = (f) => (filas || []).find(x => x && x.business_date === f);
    const uno = (f, corte) => {
      if (!f) return null;
      const P = pareja(f), d = fila(P.fecha);
      if (!d || !d.closed || d.complete === false) return null;
      const v = soldDe(d.totals, corte);
      return v == null ? null : { fecha: P.fecha, festivo: P.festivo, sold: v };
    };
    return { ayer: uno(ayer, null), hoy: hm ? uno(hoy, hm) : null };
  }

  // Sólo los dos días pareja (ayer y hoy): el Home no baja el año entero.
  // Uno por locación y día de negocio; toastSalesUpdated lo olvida.
  let _cacheSold = null;
  async function leerSold(ayer, hoy) {
    const R = window.BarStockRest, IC = window.BarStockInventoryCloud;
    if (!R || !R.leerTodo || !IC || !IC.fetchLocationId) throw new Error('The app is not fully loaded yet.');
    const loc = await IC.fetchLocationId();
    if (!loc) throw new Error('No location is open.');
    const fs = [ayer, hoy].filter(Boolean).map(f => pareja(f).fecha);
    const llave = loc + '|' + fs.join(',');
    if (_cacheSold && _cacheSold.llave === llave) return _cacheSold.filas;
    const filas = await R.leerTodo('toast_sales_days?location_id=eq.' + encodeURIComponent(loc) +
      '&business_date=in.(' + fs.join(',') + ')&select=business_date,closed,complete,totals');
    _cacheSold = { llave, filas };
    return filas;
  }

  // ¿Está cargada la pareja de ese día? Sólo mira lo que ya leyó Sold.
  function tieneAno(f) {
    const d = _cacheSold && _cacheSold.filas.find(x => x && x.business_date === pareja(f).fecha);
    return !!(d && d.closed && d.complete !== false);
  }

  // ── La lectura ───────────────────────────────────────────────────────
  //
  // Unas 730 filas como mucho (dos años): pasa de las 1000 de PostgREST en
  // cuanto se acumule, así que va paginada. Se recuerda 10 minutos por
  // locación; el Sync de hoy no la toca (hoy no entra en las sumas), pero
  // una carga de días de antes sí: toastSalesUpdated la olvida.
  let _cache = null;
  async function leer(locId, hoy) {
    const R = window.BarStockRest;
    if (!R || !R.leerTodo) throw new Error('The app is not fully loaded yet.');
    const desde = (Number(hoy.slice(0, 4)) - 1) + '-01-01';
    return R.leerTodo('toast_sales_days?location_id=eq.' + encodeURIComponent(locId) + '&business_date=gte.' + desde +
      '&select=business_date,closed,complete,totals&order=business_date.asc');
  }
  async function cargar(op) {
    op = op || {};
    const U = window.BarStockToastUsage, IC = window.BarStockInventoryCloud;
    if (!U || !U.diaDeNegocio || !IC || !IC.fetchLocationId) throw new Error('The app is not fully loaded yet.');
    const hoy = op.hoy || U.diaDeNegocio(Date.now());
    const loc = await IC.fetchLocationId();
    if (!loc) throw new Error('No location is open.');
    const ahora = Date.now();
    if (_cache && _cache.loc === loc && _cache.hoy === hoy && ahora - _cache.t < VIGENCIA) return _cache.R;
    const filas = await leer(loc, hoy);
    const R = calcular(filas, hoy);
    _cache = { loc, hoy, t: ahora, R };
    return R;
  }
  function olvidar() { _cache = null; _cacheSold = null; }
  if (window.BarStockEvents && window.BarStockEvents.on) window.BarStockEvents.on('toastSalesUpdated', olvidar);

  window.BarStockVentasAno = { calcular, cargar, olvidar, fechaAnterior, MIN_TEND, MES,
    festivoDe, pareja, soldDe, vsSold, leerSold, tieneAno };
})();
