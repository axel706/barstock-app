(() => {
  if (window.BarStockLocacionesHoy) return;

  // ── Lo de HOY de cada locación, para cambiar de locación ─────────────
  //
  // La pantalla de locaciones (Axel, 2026-12-02, tarjeta C2 sobre lámina)
  // enseña de cada restaurante al que tienes acceso lo vendido HOY hasta
  // su último Sync: Net sales con su "vs usual" a esta misma hora, Liquor
  // & wine, el porcentaje con la barra partida y, si hay fiestas, el total
  // de sus contratos. Aquí viven las cuentas y la lectura; la pantalla del
  // teléfono y la ventana del escritorio sólo pintan lo que sale de aquí.
  //
  // De dónde sale cada número:
  //   · toast_sales_days.totals (migración 049): el dinero del día por
  //     categoría de venta, con lo de cada hora de Nueva York. Lo escribe
  //     `sync` (lib/toast.js).
  //   · Net sales = TODAS las categorías menos "(no sales category)".
  //     Medido contra el Sales Summary de Toast (Axel, 2026-12-02): Crown,
  //     sábado 28 de noviembre, $27,983.84 en los dos; los Deposits SÍ
  //     cuentan. Se descarta aquí, al leer, no al guardar.
  //   · Liquor & wine = licor (con los cócteles, que Toast pone ahí), vino
  //     y Banquet Beverage, que es el open bar: sus tragos se timbran a $0
  //     y el dinero entra como el paquete por invitado. La cerveza, fuera
  //     (Axel: "la cerveza no entra en licor").
  //   · Events = la suma de `contrato` (actual_amount de TripleSeat: comida
  //     y bebida del contrato, sin impuesto ni servicio) de los eventos
  //     DEFINITE de hoy. Sólo informa: NO se suma a Net sales ni se resta
  //     (Axel: las fiestas se cobran casi todas por Toast y ya están dentro).

  const SIN_CATEGORIA = '(no sales category)';
  const LICOR = /liquor|spirit|cocktail|wine|banquet\s*bev/i;
  const CERVEZA = /beer|draught|draft/i;
  // "Lo normal a esta hora": los mismos días de la semana de las últimas
  // ocho semanas, cerrados y completos. Con menos de tres no hay "usual":
  // una sola semana rara lo sería todo.
  const SEMANAS = 8;
  const MIN_DIAS = 3;
  const CORTE_H = 4;   // el día de negocio empieza a las 4 AM, como en toast-usage

  function tipoDe(cat) {
    if (cat === SIN_CATEGORIA) return null;
    if (LICOR.test(cat)) return 'licor';
    if (CERVEZA.test(cat)) return 'cerveza';
    return 'otro';
  }

  const c2 = (n) => Math.round(n * 100) / 100;

  // El día entero, partido: { net, licor, cerveza, otro }. null sin totales
  // (un día cargado antes de la 049): no es un día sin ventas.
  function partir(totals) {
    if (!totals || !totals.cats || typeof totals.cats !== 'object') return null;
    const o = { net: 0, licor: 0, cerveza: 0, otro: 0 };
    for (const [cat, C] of Object.entries(totals.cats)) {
      const t = tipoDe(cat);
      if (!t) continue;
      const n = Number(C && C.net) || 0;
      o[t] += n; o.net += n;
    }
    for (const k of Object.keys(o)) o[k] = c2(o[k]);
    return o;
  }

  // La hora y el minuto de Nueva York de un instante.
  function horaMinNY(iso) {
    const t = new Date(iso);
    if (isNaN(t.getTime())) return null;
    const p = {};
    for (const x of new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23',
      hour: '2-digit', minute: '2-digit' }).formatToParts(t)) p[x.type] = x.value;
    return { h: Number(p.hour) % 24, m: Number(p.minute) };
  }

  // Lo vendido de un día ANTES de una hora (h:m de Nueva York), partido
  // como `partir`. Las horas cuentan desde las 4 AM: la madrugada es el
  // final del día, no el principio. La hora en curso entra a prorrata. El
  // dinero sin hora (`no_hour`) no se puede poner antes ni después: se
  // deja fuera de lo "normal a esta hora", y es casi siempre 0.
  function hastaHora(totals, hm) {
    if (!totals || !totals.cats || !hm) return null;
    const orden = (h) => (h - CORTE_H + 24) % 24;
    const pos = orden(hm.h);
    const o = { net: 0, licor: 0, cerveza: 0, otro: 0 };
    for (const [cat, C] of Object.entries(totals.cats)) {
      const t = tipoDe(cat);
      if (!t || !C || !Array.isArray(C.hours)) continue;
      let n = 0;
      for (let h = 0; h < 24; h++) {
        const x = Number(C.hours[h]) || 0;
        if (orden(h) < pos) n += x;
        else if (h === hm.h) n += x * hm.m / 60;
      }
      o[t] += n; o.net += n;
    }
    for (const k of Object.keys(o)) o[k] = c2(o[k]);
    return o;
  }

  function mediana(xs) {
    const v = xs.filter(x => typeof x === 'number' && isFinite(x)).sort((a, b) => a - b);
    if (!v.length) return null;
    const m = v.length >> 1;
    return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
  }

  function sumarDias(iso, n) {
    const d = new Date(iso + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }

  function diaDeNegocio(ms) {
    const U = window.BarStockToastUsage;
    if (U && U.diaDeNegocio) return U.diaDeNegocio(ms);
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York',
      year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms - CORTE_H * 3600e3));
  }

  // ── La cuenta de una locación, sin red ───────────────────────────────
  //
  // `dias`: sus filas de toast_sales_days (business_date, closed,
  // complete, fetched_at, totals). `hoy`: el día de negocio. Devuelve:
  //   { estado: 'sinHoy' }       nada de Toast hoy todavía (o sin totales)
  //   { estado: 'listo', sincronizado, cerrado, net, licor, cerveza, otro,
  //     parteLicor, usual: { net, parteLicor, dias } | null, vsUsual }
  // `vsUsual` es la parte (+0.09 = 9 % más) de Net sales contra lo normal
  // de ese día de la semana A LA HORA del último Sync; null si no hay
  // usual. Con el día cerrado, la hora es el día entero.
  function calcular(dias, hoy) {
    const fila = (dias || []).find(d => d && d.business_date === hoy);
    const hoyP = fila ? partir(fila.totals) : null;
    if (!fila || !hoyP) return { estado: 'sinHoy' };
    const cerrado = !!fila.closed;
    const hm = cerrado ? { h: (CORTE_H + 23) % 24, m: 60 } : horaMinNY(fila.fetched_at);

    const previos = [];
    for (let k = 1; k <= SEMANAS; k++) {
      const f = sumarDias(hoy, -7 * k);
      const d = (dias || []).find(x => x && x.business_date === f);
      if (!d || !d.closed || d.complete === false || !d.totals) continue;
      const p = hm ? hastaHora(d.totals, hm) : null;
      if (p) previos.push(p);
    }
    let usual = null;
    if (previos.length >= MIN_DIAS) {
      usual = {
        net: c2(mediana(previos.map(p => p.net))),
        // La parte de licor y vino de cada día, y su mediana: un día con una
        // fiesta grande de comida no la arrastra.
        parteLicor: mediana(previos.filter(p => p.net > 0).map(p => p.licor / p.net)),
        dias: previos.length
      };
    }
    const parteLicor = hoyP.net > 0 ? hoyP.licor / hoyP.net : null;
    const vsUsual = usual && usual.net > 0 ? hoyP.net / usual.net - 1 : null;
    return Object.assign({ estado: 'listo', sincronizado: fila.fetched_at || null, cerrado }, hoyP,
      { parteLicor, usual, vsUsual });
  }

  // Los eventos de hoy de una locación, de lo que da la acción `eventos`:
  // sólo DEFINITE (Axel, 2026-11-29), con su contrato y sus invitados. Un
  // evento sin detalle o sin contrato cuenta en `sinContrato`: el total no
  // se completa a ojo.
  function eventosDe(lista) {
    const o = { n: 0, contrato: 0, invitados: 0, sinContrato: 0 };
    for (const e of lista || []) {
      if (!e || !/^definite$/i.test(String(e.estado || ''))) continue;
      o.n++;
      o.invitados += Number(e.invitados) || 0;
      if (typeof e.contrato === 'number' && isFinite(e.contrato)) o.contrato += e.contrato;
      else o.sinContrato++;
    }
    o.contrato = c2(o.contrato);
    return o;
  }

  // ── La lectura ───────────────────────────────────────────────────────

  async function leerDias(locId, hoy) {
    const R = window.BarStockRest;
    if (!R || !R.leerTodo) throw new Error('The app is not fully loaded yet.');
    return R.leerTodo('toast_sales_days?location_id=eq.' + locId + '&business_date=gte.' + sumarDias(hoy, -7 * SEMANAS) +
      '&select=business_date,closed,complete,fetched_at,totals&order=business_date.asc');
  }

  // Lo leído de TripleSeat se recuerda 15 minutos por locación y día, como
  // el Home (eventos-pedido). Axel, 2026-12-02: con la pantalla nueva,
  // cada vez que se abría pedía los eventos de hoy de cada locación, cada
  // uno con su detalle, y TripleSeat empezó a contestar 429 a todos los
  // detalles: la tarjeta del Home se quedó sin eventos. Lo que falla no se
  // recuerda.
  const VIDA_EV = 15 * 60 * 1000;
  const _evMemo = new Map();
  async function leerEventos(nombre, hoy) {
    const B = window.BarStockBarPackages;
    const ts = B && B.locacionDe ? B.locacionDe(nombre) : null;
    if (!ts) return { estado: 'sinTripleseat' };
    const clave = ts + '|' + hoy, ya = _evMemo.get(clave);
    if (ya && Date.now() - ya.t < VIDA_EV) return ya.r;
    const r = await leerEventosDe(ts, hoy);
    if (r.estado === 'listo') _evMemo.set(clave, { t: Date.now(), r });
    return r;
  }
  async function leerEventosDe(ts, hoy) {
    const llamar = window.BarStockDevPanel && window.BarStockDevPanel.llamar;
    if (!llamar) return { estado: 'error', error: 'The app is not fully loaded yet.' };
    const todos = [];
    for (let pag = 1, total = 1; pag <= total && pag <= 5; pag++) {
      const j = await llamar('tripleseat', 'eventos', { location_id: ts, event_start_date: hoy, event_end_date: hoy, page: pag });
      // Lo que contestó, tal cual: "sin eventos" sería mentir.
      if (!j || !j.ok) return { estado: 'error', error: (j && j.error) || 'TripleSeat did not answer.' };
      // La búsqueda va por fechas y un evento de la víspera que acaba tarde
      // puede venir: sólo los de HOY.
      todos.push(...(j.eventos || []).filter(e => e && e.dia === hoy));
      total = j.paginas || 1;
    }
    return Object.assign({ estado: 'listo' }, eventosDe(todos));
  }

  // Una locación: { id, name, toast_restaurant_guid } (lo de
  // location-access). Nunca lanza: cada parte dice si falló, para que una
  // locación caída no tumbe la pantalla entera.
  async function deLocacion(loc, op) {
    op = op || {};
    const hoy = op.hoy || diaDeNegocio(op.ahora || Date.now());
    const out = { id: loc.id, nombre: loc.name, hoy, toast: null, eventos: null };
    const conToast = !!String(loc.toast_restaurant_guid || '').trim();
    const pToast = !conToast ? Promise.resolve({ estado: 'sinToast' })
      : leerDias(loc.id, hoy).then(d => calcular(d, hoy), e => ({ estado: 'error', error: String((e && e.message) || e) }));
    const pEv = leerEventos(loc.name, hoy).catch(e => ({ estado: 'error', error: String((e && e.message) || e) }));
    [out.toast, out.eventos] = await Promise.all([pToast, pEv]);
    return out;
  }

  // Todas a la vez: cada una lee por su cuenta.
  function deTodas(locs, op) {
    return Promise.all((locs || []).map(l => deLocacion(l, op)));
  }

  // ── El Sync de hoy ───────────────────────────────────────────────────
  //
  // ↻ de una tarjeta y "Sync all" de la pantalla. El servidor comprueba
  // que tienes acceso a CADA locación (lib/integracion.js, 2026-12-02):
  // aquí no se filtra nada que él no vuelva a mirar. Devuelve, por
  // locación, { id, ok, error } con lo que dijo el servidor.
  async function sincronizar(loc, op) {
    op = op || {};
    const llamar = window.BarStockDevPanel && window.BarStockDevPanel.llamar;
    if (!llamar) return { id: loc.id, ok: false, error: 'The app is not fully loaded yet.' };
    const hoy = op.hoy || diaDeNegocio(op.ahora || Date.now());
    try {
      const r = await llamar('toast', 'sync', { businessDate: hoy.replace(/-/g, ''), locationId: loc.id });
      if (r && r.ok) return { id: loc.id, ok: true };
      const que = r ? (r.error || (r.paso ? 'step "' + r.paso + '" failed' + (r.status ? ' (' + r.status + ')' : '') : '')) : '';
      return { id: loc.id, ok: false, error: que || 'no answer from the server' };
    } catch (e) {
      return { id: loc.id, ok: false, error: String((e && e.message) || e) };
    }
  }

  function sincronizarTodas(locs, op) {
    const conToast = (locs || []).filter(l => String(l.toast_restaurant_guid || '').trim());
    return Promise.all(conToast.map(l => sincronizar(l, op)));
  }

  window.BarStockLocacionesHoy = { _olvidar: () => _evMemo.clear(), calcular, partir, hastaHora, eventosDe, deLocacion, deTodas,
    sincronizar, sincronizarTodas, tipoDe, SIN_CATEGORIA, SEMANAS, MIN_DIAS };
})();
