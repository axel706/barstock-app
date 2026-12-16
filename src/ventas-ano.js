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
  function olvidar() { _cache = null; }
  if (window.BarStockEvents && window.BarStockEvents.on) window.BarStockEvents.on('toastSalesUpdated', olvidar);

  window.BarStockVentasAno = { calcular, cargar, olvidar, fechaAnterior, MIN_TEND, MES };
})();
