(() => {
  if (window.BarStockLocacionesHoy) return;

  // ── Lo de HOY de cada locación, para cambiar de locación ─────────────
  //
  // La pantalla de locaciones (Axel, 2026-12-02, tarjeta C2 sobre lámina)
  // enseña de cada restaurante al que tienes acceso lo vendido HOY hasta
  // su último Sync: Net sales contra el año pasado a esta misma hora, Liquor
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
  // "Lo normal a esta hora" (el "usual" de la parte de licor y vino): los
  // mismos días de la semana de las últimas ocho semanas, cerrados y completos. Con menos de tres no hay "usual":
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

  // ── Net sales contra el año pasado ───────────────────────────────────
  //
  // Axel, 2026-12-26, con una captura de esta pantalla: "Se supone que
  // debería comparar contra el año pasado". La píldora iba contra los
  // últimos ocho sábados y no lo decía. Ahora va contra el día pareja de
  // Sold en el Home (`pareja` de ventas-ano: 364 días antes, y un festivo
  // contra ese festivo): UNA regla para las dos pantallas. La semana es la
  // suma de las parejas de sus días. El día a medias se corta a la hora de
  // su Sync, también el del año pasado.
  //
  // Nunca se rellena: con un solo día pareja sin cargar (sin fila,
  // incompleto o sin totales) no hay porcentaje, y se dice que falta.
  //   { estado: 'listo', anio, net, dif, festivo }  dif: +0.09 = 9 % más
  //   { estado: 'falta', anio, faltan, de }   días sin cargar, de cuántos
  //   { estado: 'cerrado', anio }             ese día no abrió
  //   null                                    sin ventas este año, o aún
  //                                           no había abierto a esa hora
  const parejaDe = (f) => {
    const V = window.BarStockVentasAno;
    return V && V.pareja ? V.pareja(f) : null;
  };
  function contraAno(dias, fechas, net, aMedias, hm) {
    const ps = fechas.map(parejaDe);
    if (!ps.length || ps.some(p => !p || !p.fecha)) return null;
    const anio = ps[0].fecha.slice(0, 4);
    let antes = 0, entero = 0, faltan = 0;
    ps.forEach((p, i) => {
      const d = (dias || []).find(x => x && x.business_date === p.fecha);
      const todo = d && d.closed && d.complete !== false ? partir(d.totals) : null;
      if (!todo) { faltan++; return; }
      entero += todo.net;
      antes += fechas[i] === aMedias ? (hastaHora(d.totals, hm) || { net: 0 }).net : todo.net;
    });
    if (faltan) return { estado: 'falta', anio, faltan, de: ps.length };
    // Sin ventas este año (un lunes cerrado, Navidad) un "↘100%" no dice
    // nada; y antes de la hora a la que abrió el año pasado no hay con qué
    // dividir.
    if (!(net > 0)) return null;
    if (!(entero > 0)) return { estado: 'cerrado', anio };
    if (!(antes > 0)) return null;
    return { estado: 'listo', anio, net: c2(antes), dif: net / antes - 1,
      festivo: ps.length === 1 ? ps[0].festivo : null };
  }

  // ── La cuenta de una locación, sin red ───────────────────────────────
  //
  // `dias`: sus filas de toast_sales_days (business_date, closed,
  // complete, fetched_at, totals). `hoy`: el día de negocio. Devuelve:
  //   { estado: 'sinHoy' }       nada de Toast hoy todavía (o sin totales)
  //   { estado: 'listo', sincronizado, cerrado, net, licor, cerveza, otro,
  //     parteLicor, usual: { net, parteLicor, dias } | null, ano }
  // `usual` es lo normal de ese día de la semana A LA HORA del último Sync
  // (la pantalla enseña su parte de licor y vino); `ano`, Net sales contra
  // el año pasado (`contraAno`), a esa misma hora. Con el día cerrado, la
  // hora es el día entero.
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
    const ano = cerrado || hm ? contraAno(dias, [hoy], hoyP.net, cerrado ? null : hoy, hm) : null;
    return Object.assign({ estado: 'listo', sincronizado: fila.fetched_at || null, cerrado }, hoyP,
      { parteLicor, usual, ano });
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

  // `hasta`: sólo para una semana pasada (la de hoy no tiene nada después).
  // `fechas`: los días que se van a enseñar; de cada uno se lee también su
  // pareja del año pasado, y sólo ésa (no el año entero). Si una de las dos
  // lecturas falla, falla la tarjeta: decir "2025 not loaded" sería mentir.
  async function leerDias(locId, hoy, hasta, fechas) {
    const R = window.BarStockRest;
    if (!R || !R.leerTodo) throw new Error('The app is not fully loaded yet.');
    const de = 'toast_sales_days?location_id=eq.' + locId;
    const que = '&select=business_date,closed,complete,fetched_at,totals&order=business_date.asc';
    const ps = [...new Set((fechas || []).map(parejaDe).filter(p => p && p.fecha).map(p => p.fecha))];
    const [estos, antes] = await Promise.all([
      R.leerTodo(de + '&business_date=gte.' + sumarDias(hoy, -7 * SEMANAS) + (hasta ? '&business_date=lte.' + hasta : '') + que),
      ps.length ? R.leerTodo(de + '&business_date=in.(' + ps.join(',') + ')' + que) : []]);
    return (estos || []).concat(antes || []);
  }

  // Los eventos de hoy salen de `tripleseat_events` (migración 050), que
  // llena el servidor una vez al día (lib/tripleseat-cron.js), no de
  // TripleSeat. Axel, 2026-12-02: con esta pantalla, cada vez que se abría
  // se pedían los eventos de hoy de cada locación, cada uno con su detalle,
  // y TripleSeat empezó a contestar 429 a todos: el Home se quedó sin
  // eventos. Leer la tabla no le cuesta nada a nadie: ya no se recuerda.
  // Los de un día o, con `hasta`, los de lunes a domingo: { estado, lista }.
  async function leerListaEventos(nombre, desde, hasta) {
    const B = window.BarStockBarPackages;
    const ts = B && B.locacionDe ? B.locacionDe(nombre) : null;
    if (!ts) return { estado: 'sinTripleseat' };
    const R = window.BarStockRest;
    if (!R || !R.leerTodo) return { estado: 'error', error: 'The app is not fully loaded yet.' };
    const cual = hasta && hasta !== desde ? 'dia=gte.' + desde + '&dia=lte.' + hasta : 'dia=eq.' + desde;
    const [filas, est] = await Promise.all([
      R.leerTodo('tripleseat_events?ts_location=eq.' + ts + '&' + cual + '&select=dia,invitados,estado,contrato'),
      R.leerTodo('tripleseat_sync?id=eq.1&select=fetched_at')]);
    // Sin ninguna carga, "sin eventos" sería mentir.
    if (!est || !est[0] || !est[0].fetched_at) return { estado: 'error', error: 'Events have not been loaded from TripleSeat yet.' };
    const lista = (filas || []).map(f => ({ dia: f.dia, invitados: f.invitados, estado: f.estado,
      contrato: f.contrato == null ? null : Number(f.contrato) }));
    return { estado: 'listo', lista };
  }
  async function leerEventos(nombre, hoy) {
    const r = await leerListaEventos(nombre, hoy);
    return r.estado === 'listo' ? Object.assign({ estado: 'listo' }, eventosDe(r.lista)) : r;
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
      : leerDias(loc.id, hoy, null, [hoy]).then(d => calcular(d, hoy), e => ({ estado: 'error', error: String((e && e.message) || e) }));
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

  // ── Días y semanas de antes (Axel, 2026-12-03, lámina "Locations ·
  //    past days", C: "una opción para ver ventas de días o semanas
  //    anteriores") ──
  //
  // La pantalla lleva arriba la semana de lunes a domingo con ‹ › y siete
  // barras (todas las locaciones sumadas), como la tarjeta de Toast: tocar
  // un día pone ESE día en cada tarjeta, tocar la semana pone la semana
  // entera de CADA locación. Se lee una vez por semana y locación (sus
  // filas desde ocho semanas antes del lunes, para lo normal, y sus
  // eventos de lunes a domingo); cambiar de día dentro de la semana ya no
  // lee nada: es `vistaDe` sobre lo leído.
  const MAX_ATRAS = 12;   // ~90 días de ventas cargadas (bsToastHistoria)

  function lunesDe(iso) {
    const d = new Date(iso + 'T12:00:00Z');
    return sumarDias(iso, -((d.getUTCDay() + 6) % 7));
  }
  const semanaDe = (lunes) => [0, 1, 2, 3, 4, 5, 6].map(i => sumarDias(lunes, i));

  // La semana de una locación, de lunes a domingo, hasta hoy si es la de
  // hoy. Su `ano` es contra las parejas del año pasado de esos MISMOS días,
  // y su `usual`, la mediana de sus OCHO semanas anteriores (los dos, si
  // hoy va a medias, con hoy a la hora de su último Sync, como `calcular`).
  // Una semana de antes sólo cuenta si tiene TODOS sus días cargados y
  // cerrados: un día sin fila es un día sin cargar, no uno sin ventas (el
  // lunes cerrado sí tiene su fila, en 0).
  function calcularSemana(dias, lunes, hoy) {
    const filaDe = (f) => (dias || []).find(d => d && d.business_date === f);
    const domingo = sumarDias(lunes, 6);
    const fin = domingo < hoy ? domingo : hoy;
    if (fin < lunes) return { estado: 'sinHoy' };
    const rango = semanaDe(lunes).filter(f => f <= fin);
    const o = { net: 0, licor: 0, cerveza: 0, otro: 0 };
    const cargados = [];
    let abiertos = 0;
    for (const f of rango) {
      const p = filaDe(f) ? partir(filaDe(f).totals) : null;
      if (!p) continue;
      cargados.push(f);
      if (p.net > 0) abiertos++;
      for (const k of Object.keys(o)) o[k] += p[k];
    }
    if (!cargados.length) return { estado: 'sinHoy' };
    for (const k of Object.keys(o)) o[k] = c2(o[k]);

    const ult = filaDe(fin);
    const aMedias = fin === hoy && ult && !ult.closed;
    const hm = aMedias ? horaMinNY(ult.fetched_at) : null;
    const previos = [];
    if (!aMedias || hm) {
      for (let k = 1; k <= SEMANAS; k++) {
        const s = { net: 0, licor: 0, cerveza: 0, otro: 0 };
        let entera = true;
        for (const f of rango) {
          const d = filaDe(sumarDias(f, -7 * k));
          if (!d || !d.closed || d.complete === false || !d.totals) { entera = false; break; }
          const p = aMedias && f === fin ? hastaHora(d.totals, hm) : partir(d.totals);
          if (!p) { entera = false; break; }
          for (const x of Object.keys(s)) s[x] += p[x];
        }
        if (entera) previos.push(s);
      }
    }
    let usual = null;
    if (previos.length >= MIN_DIAS) {
      usual = { net: c2(mediana(previos.map(p => p.net))),
        parteLicor: mediana(previos.filter(p => p.net > 0).map(p => p.licor / p.net)), dias: previos.length };
    }
    const completa = fin === domingo && rango.every(f => filaDe(f) && filaDe(f).closed);
    return Object.assign({ estado: 'listo', semana: true, desde: lunes, hasta: fin, completa, abiertos,
      sincronizado: fin === hoy && ult ? ult.fetched_at || null : null, cerrado: completa }, o,
      { parteLicor: o.net > 0 ? o.licor / o.net : null, usual, ano: !aMedias || hm ? contraAno(dias, cargados, o.net, aMedias ? hoy : null, hm) : null });
  }

  // Lo leído de una semana de una locación: { id, nombre, lunes, hoy,
  // dias | toastError | sinToast, ev }. Nunca lanza.
  async function leerSemana(loc, lunes, op) {
    op = op || {};
    const hoy = op.hoy || diaDeNegocio(op.ahora || Date.now());
    const domingo = sumarDias(lunes, 6);
    const conToast = !!String(loc.toast_restaurant_guid || '').trim();
    const out = { id: loc.id, nombre: loc.name, lunes, hoy, dias: null, toastError: null, sinToast: !conToast, ev: null };
    const pToast = !conToast ? Promise.resolve(null)
      : leerDias(loc.id, lunes, domingo < hoy ? domingo : null, semanaDe(lunes).filter(f => f <= hoy)).then(d => { out.dias = d || []; },
        e => { out.toastError = String((e && e.message) || e); });
    const pEv = leerListaEventos(loc.name, lunes, domingo).then(r => { out.ev = r; },
      e => { out.ev = { estado: 'error', error: String((e && e.message) || e) }; });
    await Promise.all([pToast, pEv]);
    return out;
  }

  // Lo que enseña una tarjeta de lo leído: `dia` (un día de esa semana) o
  // null (la semana entera). La misma forma que `deLocacion`.
  function vistaDe(cr, dia) {
    const out = { id: cr.id, nombre: cr.nombre, hoy: cr.hoy, dia: dia || null, toast: null, eventos: null };
    if (cr.sinToast) out.toast = { estado: 'sinToast' };
    else if (cr.toastError) out.toast = { estado: 'error', error: cr.toastError };
    else out.toast = dia ? calcular(cr.dias, dia) : calcularSemana(cr.dias, cr.lunes, cr.hoy);
    const ev = cr.ev || { estado: 'error', error: 'not read' };
    if (ev.estado !== 'listo') out.eventos = ev;
    else {
      const domingo = sumarDias(cr.lunes, 6);
      out.eventos = Object.assign({ estado: 'listo' },
        eventosDe(ev.lista.filter(e => dia ? e.dia === dia : e.dia >= cr.lunes && e.dia <= domingo)));
    }
    return out;
  }

  // Las siete barras de arriba: Net sales de cada día, todas las
  // locaciones sumadas. Un día que aún no llega lleva lo normal de ese
  // día de la semana (la suma de la mediana de cada una), para dibujarlo
  // apagado. `net` null: ninguna locación tiene ese día cargado.
  function tira(crudos, lunes, hoy) {
    const leidos = (crudos || []).filter(c => c && Array.isArray(c.dias));
    return semanaDe(lunes).map(f => {
      if (f > hoy) {
        let u = 0;
        for (const c of leidos) {
          const xs = [];
          for (let k = 1; k <= SEMANAS; k++) {
            const d = c.dias.find(x => x && x.business_date === sumarDias(f, -7 * k));
            const p = d && d.closed ? partir(d.totals) : null;
            if (p) xs.push(p.net);
          }
          u += xs.length >= MIN_DIAS ? mediana(xs) : 0;
        }
        return { fecha: f, futuro: true, net: null, usual: c2(u) };
      }
      let n = null;
      for (const c of leidos) {
        const d = c.dias.find(x => x && x.business_date === f);
        const p = d ? partir(d.totals) : null;
        if (p) n = (n || 0) + p.net;
      }
      return { fecha: f, futuro: false, net: n == null ? null : c2(n) };
    });
  }

  window.BarStockLocacionesHoy = { calcular, calcularSemana, partir, hastaHora, horaMinNY, eventosDe, deLocacion, deTodas,
    leerSemana, vistaDe, tira, lunesDe, sumarDias, diaDeNegocio, MAX_ATRAS,
    sincronizar, sincronizarTodas, tipoDe, SIN_CATEGORIA, SEMANAS, MIN_DIAS };
})();
