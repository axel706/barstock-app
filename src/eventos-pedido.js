// ── Lo que piden los eventos que vienen (TripleSeat) ──────────────────
//
// Axel, 2026-11-29: "tienes tantos eventos de esta capacidad con este
// tipo de bar; aparte de tu orden normal, para tenerlos cubiertos,
// deberías ordenar también esto". Toast ya descuenta lo que se sirve en
// un evento: esto NO toca el LIVE ni el conteo, sólo dice qué pedir de
// más ANTES.
//
// Dos piezas, sin pantalla todavía (eso va por lámina):
//   · proximos(): los eventos DEFINITE de los próximos días del
//     restaurante abierto, con su paquete. Sólo DEFINITE: Axel,
//     2026-11-29; un TENTATIVE puede no hacerse. Desde el 2026-12-02 se
//     leen de `tripleseat_events` (migración 050), que llena el servidor
//     una vez al día (lib/tripleseat-cron.js): antes cada aparato le
//     preguntaba a TripleSeat al abrir, con un detalle por evento, y
//     TripleSeat contestó 429 a todos. Aquí ya no se le pregunta nunca;
//     sólo refrescar() le pide al servidor que vuelva a leer.
//   · extra(): por producto, lo que piden esos eventos menos lo que trae
//     una semana TÍPICA de eventos, con las cifras medidas de
//     bar-packages.CONSUMO. La orden normal (Pour·IQ, la mediana de Toast)
//     ya lleva dentro la media de eventos (~28 botellas a la semana en
//     Crown): sumarlo entero pediría dos veces lo de una semana normal.
//     Por eso una semana de eventos normal no pide nada, y nunca sale
//     negativo (una semana tranquila no quita de la orden: eso ya lo hace
//     la demanda, que baja sola).
(function () {
  if (window.BarStockEventosPedido) return;

  const DIA = 864e5;
  const masDias = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * DIA).toISOString().slice(0, 10);
  const hoyNY = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York',
    year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const B = () => window.BarStockBarPackages || {};

  // Lo leído de la tabla se guarda un rato (cada pantalla pide lo suyo al
  // pintarse); refrescar() lo olvida.
  const VIDA = 15 * 60 * 1000;
  const memo = new Map();

  // El paquete que manda en un evento: su open bar (un open bar con
  // "Consumption bar (after 8pm)" es un open bar), si no el primero.
  function paqueteDe(e) {
    const ps = e.paquetes || [];
    const p = ps.find(x => x.tipo === 'open') || ps[0];
    return p ? { clave: p.clave, nombre: p.nombre, tipo: p.tipo, horas: p.horas == null ? null : p.horas } : null;
  }

  async function proximos(op) {
    op = op || {};
    const dias = op.dias || 14;
    const nombre = (window.BARSTOCK_CONFIG || {}).LOCATION_NAME || '';
    const loc = B().locacionDe ? B().locacionDe(nombre) : null;
    if (!loc) return { estado: 'sinLocacion', locacion: null };
    const desde = op.hoy || hoyNY(), hasta = masDias(desde, dias);
    const clave = loc + '|' + desde + '|' + hasta;
    const ya = memo.get(clave);
    if (ya && Date.now() - ya.t < VIDA) return ya.r;

    // De la tabla que llena el servidor. Una fila por evento, ya con su
    // paquete reconocido; la misma forma que daba la acción `eventos`.
    const R = window.BarStockRest;
    if (!R || !R.leerTodo) return { estado: 'error', error: 'The app is not fully loaded yet.' };
    let crudos, est;
    try {
      const filas = await R.leerTodo('tripleseat_events?ts_location=eq.' + loc + '&dia=gte.' + desde + '&dia=lt.' + hasta + '&select=*&order=dia.asc');
      est = ((await R.leerTodo('tripleseat_sync?id=eq.1&select=*')) || [])[0] || null;
      crudos = (filas || []).map(f => ({ id: f.event_id, dia: f.dia, invitados: f.invitados, estado: f.estado, tipo: f.tipo,
        paquetes: f.paquetes || [], sinReconocer: f.sin_reconocer, sinLista: f.sin_lista, error: !!f.error, estadoDetalle: f.estado_detalle }));
    } catch (e) {
      // Lo que dijo Supabase, tal cual ("sin eventos" sería mentir).
      return { estado: 'error', locacion: loc, error: String((e && e.message) || e) };
    }
    // Nunca se ha cargado: no es que no haya eventos.
    if (!est || !est.fetched_at) return { estado: 'error', locacion: loc, error: 'Events have not been loaded from TripleSeat yet.' };

    const eventos = [], fallidos = [];
    let sinDetalle = 0, sinBar = 0;
    for (const e of crudos) {
      if (!/^definite$/i.test(String(e.estado || ''))) continue;
      // Sin su detalle no se sabe su bar: se guarda su día y lo que contestó
      // TripleSeat, para decirlo (sinLeer) en vez de "no hay eventos".
      if (e.error) { sinDetalle++; fallidos.push({ dia: e.dia || null, codigo: e.estadoDetalle == null ? null : Number(e.estadoDetalle) }); continue; }
      const p = paqueteDe(e);
      const sinReconocer = !p && (e.sinReconocer > 0 || !!e.sinLista);
      // Sin ninguna línea de bebida no es un evento de bar.
      if (!p && !sinReconocer) { sinBar++; continue; }
      // Sólo esto: ni nombres ni textos del cliente.
      // El tipo ya llega del servidor sin el nombre del evento
      // (lib/tripleseat.js, tipoDe; 2026-12-01).
      eventos.push({ id: e.id, dia: e.dia, invitados: Number(e.invitados) || 0, paquete: p, sinReconocer, tipo: e.tipo || null });
    }
    eventos.sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0));
    // leido: cuándo leyó el servidor (no cuándo leyó este aparato).
    // cargaFallo: lo que contestó la última carga si falló; lo de la tabla
    // es lo de la carga buena de antes.
    const r = { estado: 'listo', locacion: loc, desde, hasta, eventos, sinDetalle, sinBar, fallidos,
      leido: est.fetched_at, cargaFallo: est.ok === false ? (est.error || 'The last load failed.') : null };
    memo.set(clave, { t: Date.now(), r });
    return r;
  }

  // desde y hasta son días 'AAAA-MM-DD'; hasta NO se incluye (la ventana
  // suele ser de una entrega a la siguiente).
  function extra(op) {
    const C = B().CONSUMO && B().CONSUMO[Number(op.locacion)];
    const vacio = { productos: [], todos: [], eventos: [], sinMedir: [] };
    if (!C) return Object.assign({ estado: 'sinDatos' }, vacio);
    const dias = Math.max(0, Math.round((Date.parse(op.hasta + 'T12:00:00Z') - Date.parse(op.desde + 'T12:00:00Z')) / DIA));
    const semanas = C.dias / 7;

    // Lo que una semana típica de eventos se lleva de cada producto: los
    // invitados de cada paquete en el periodo medido, por lo suyo.
    const tipicoSemana = {};
    for (const p of Object.values(C.paquetes)) {
      for (const [prod, por100] of Object.entries(p.productos)) {
        tipicoSemana[prod] = (tipicoSemana[prod] || 0) + p.invitados * por100 / 100 / semanas;
      }
    }

    const evs = (op.eventos || []).filter(e => e && e.dia >= op.desde && e.dia < op.hasta);
    const por = {};
    const sinMedir = [], medidos = [];
    for (const e of evs) {
      const inv = Number(e.invitados) || 0;
      if (!(inv > 0)) continue;
      const m = e.paquete && C.paquetes[e.paquete.clave];
      // Un bar sin reconocer, o un paquete sin medir: se dice, sin
      // inventarle botellas.
      if (!m) { sinMedir.push({ dia: e.dia, invitados: inv, paquete: e.paquete ? e.paquete.nombre : null }); continue; }
      medidos.push(e);
      for (const [prod, por100] of Object.entries(m.productos)) {
        const b = inv * por100 / 100;
        const x = por[prod] || (por[prod] = { producto: prod, eventos: 0, de: [] });
        x.eventos += b;
        x.de.push({ dia: e.dia, paquete: e.paquete.clave, nombre: e.paquete.nombre, invitados: inv, botellas: b });
      }
    }
    const todos = Object.values(por).map(x => {
      const tipico = (tipicoSemana[x.producto] || 0) * dias / 7;
      return Object.assign(x, { tipico, extra: Math.max(0, x.eventos - tipico) });
    }).sort((a, b) => b.extra - a.extra || b.eventos - a.eventos);
    // Los invitados de una semana típica (todos los paquetes): el bloque de
    // Orders lo dice para que "tan poco" se entienda (Axel, 2026-11-30).
    const invitadosSemana = Object.values(C.paquetes).reduce((t, p) => t + (Number(p.invitados) || 0), 0) / semanas;
    return { estado: 'listo', medido: C.medido, dias, eventos: evs, medidos, productos: todos.filter(x => x.extra > 0), todos, sinMedir, invitadosSemana };
  }

  // "Silver Fri": el paquete sin "Open Bar"/"Bar" y el día de la semana.
  const DS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const diaSem = (d) => DS[new Date(d + 'T12:00:00Z').getUTCDay()];
  const corto = (nombre) => String(nombre || '').replace(/\s+open bar$/i, '').replace(/\s+bar$/i, '');
  function etiqueta(e) { return corto(e.paquete ? e.paquete.nombre : '') + ' ' + diaSem(e.dia); }

  // Lo de más que le toca a UN proveedor (Orders › Open, 2026-11-29,
  // lámina "Events · where they show", 2B): sólo sus productos (nombres),
  // en la ventana de su orden. Cada línea en botellas enteras (n): lo
  // que no llega a media botella no sale. → { eventos (los medidos de la
  // ventana), lineas: [{ producto, n, extra, eventos, tipico, de:
  // ['Silver Fri'] }], sinMedir, enVentana, dias, invitadosSemana } o null
  // sin cifras para la locación.
  function paraProveedor(res, op) {
    if (!res || res.estado !== 'listo') return null;
    const x = extra({ locacion: res.locacion, desde: op.desde, hasta: op.hasta, eventos: res.eventos });
    if (x.estado !== 'listo') return null;
    const nombres = op.nombres instanceof Set ? op.nombres : new Set(op.nombres || []);
    const lineas = x.productos.filter(p => nombres.has(p.producto))
      .map(p => ({ producto: p.producto, n: Math.round(p.extra), extra: p.extra, eventos: p.eventos, tipico: p.tipico,
        de: [...new Set(p.de.map(d => etiqueta({ dia: d.dia, paquete: { nombre: d.nombre } })))] }))
      .filter(l => l.n >= 1);
    // enVentana: todos los eventos de la ventana (también los sin medir),
    // para el título del bloque; dias e invitadosSemana, para su porqué.
    return { eventos: x.medidos, lineas, sinMedir: x.sinMedir, enVentana: x.eventos, dias: x.dias, invitadosSemana: x.invitadosSemana };
  }

  // ── Lo de UN evento (la pantalla TripleSeat del teléfono, 2026-11-29) ──
  // Lo que suele llevarse ese evento con SUS invitados (no lo de más: eso
  // es de la semana, extra()), por producto, y el vino y el licor aparte.
  // El inventario casi no tiene categorías, así que licor o vino se dice
  // por el nombre; lo que no dice licor, es vino (todo es licor y vino).
  const LICOR = /vodka|tequila|\bgin\b|bourbon|\brum\b|\brye\b|whiske?y|liqueur|triple sec|aperol|aperitivo|schnapps|irish cream|buffalo trace|casamigos|patr[oó]n|stolichnaya|jack daniels|cognac|brandy|mezcal|scotch|amaretto|campari|vermouth|bitters/i;
  const esLicor = (nombre) => LICOR.test(String(nombre || ''));
  function delEvento(locacion, e) {
    const C = B().CONSUMO && B().CONSUMO[Number(locacion)];
    const m = C && e && e.paquete && C.paquetes[e.paquete.clave];
    const inv = Number(e && e.invitados) || 0;
    if (!m || !(inv > 0)) return null;
    const productos = Object.entries(m.productos).map(([producto, por100]) => ({ producto, b: inv * por100 / 100, licor: esLicor(producto) }))
      .sort((a, b) => b.b - a.b);
    return { total: inv * m.por100 / 100, productos,
      vino: productos.filter(x => !x.licor).reduce((t, x) => t + x.b, 0),
      licor: productos.filter(x => x.licor).reduce((t, x) => t + x.b, 0) };
  }
  // Lo que trae cada paquete, con las palabras de la hoja de su locación.
  const PALABRAS = { draught: 'draught', vinoCasa: 'house wine', vinoPremium: 'premium wine', licorCasa: 'house liquor',
    licorPremium: 'premium liquor', licorPlatino: 'platinum liquor', licorSilver: 'silver liquor', licorGold: 'gold top-shelf liquor',
    upCocktails: 'up cocktails', botella: 'bottled beer', mimosas: 'mimosas', bloody: 'bloody marys',
    // Los de Jockey (2026-12-12).
    licorGrandPrix: 'Grand Prix top-shelf liquor', mintJulep: 'mint julep bar', espresso: 'espresso martinis' };
  function incluye(locacion, clave) {
    const p = ((B().POR_LOCACION || {})[Number(locacion)] || []).find(x => x.clave === clave);
    if (!p) return '';
    if (p.tipo === 'consumo') return 'The host pays for what is poured';
    if (p.tipo === 'cash') return 'Each guest pays for their own drinks';
    const t = p.incluye.map(k => PALABRAS[k] || k).join(', ');
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  // La semana de los eventos (Axel, 2026-12-02): de lunes a domingo, la
  // del ciclo. Con "los próximos 7 días", un miércoles salía el martes
  // SIGUIENTE, que ya es de la otra semana y de otra orden: no se puede
  // hacer nada con él y confundía la cuenta de "esta semana". La semana 0
  // va de hoy al domingo del ciclo (home-orden.finCiclo: cerrado el conteo
  // del domingo, ya es la que viene, como Running out); las siguientes,
  // cada una de lunes a domingo. `dias` son los siete, de lunes a domingo,
  // para las barras; `hasta` no se incluye. Sin el módulo del ciclo, el
  // domingo del calendario.
  function semana(k, op) {
    op = op || {};
    const hoy = op.hoy || hoyNY();
    const HO = window.BarStockHomeOrden;
    let fin = op.fin || (HO && HO.finCicloAhora ? HO.finCicloAhora() : null);
    if (!fin) fin = masDias(hoy, (7 - new Date(hoy + 'T12:00:00Z').getUTCDay()) % 7);
    fin = masDias(fin, 7 * (Number(k) || 0));
    const lunes = masDias(fin, -6);
    return { lunes, fin, desde: lunes > hoy ? lunes : hoy, hasta: masDias(fin, 1),
      dias: Array.from({ length: 7 }, (_, j) => masDias(lunes, j)) };
  }

  // Los eventos de [desde, hasta) (o de un día) cuyo detalle TripleSeat no
  // dio, con la frase que lo dice; null si no hay. Axel, 2026-12-02: la
  // tarjeta decía "No events with a bar this week" con siete eventos en la
  // semana, todos con 429 (TripleSeat limitando las peticiones): sin su
  // detalle no se sabe su bar y se contaban como "sin bar". Un evento sin
  // día cuenta en cualquier rango.
  function sinLeer(R, desde, hasta, dia) {
    const f = ((R && R.fallidos) || []).filter(x => !x.dia || (dia ? x.dia === dia : (!desde || x.dia >= desde) && (!hasta || x.dia < hasta)));
    if (!f.length) return null;
    const cod = (f.find(x => x.codigo != null) || {}).codigo;
    const n = f.length + ' event' + (f.length === 1 ? '' : 's');
    return { n: f.length, codigo: cod == null ? null : cod,
      frase: cod === 429 ? n + " couldn't be read: TripleSeat is limiting requests (429). Try again in a few minutes."
        : n + " couldn't be read" + (cod ? ': TripleSeat answered ' + cod + '.' : '.') };
  }

  // ── La barra que se reconoce pero no tiene cifras ───────────────────
  // Axel, 2026-12-26, con Cosmopolitan, Uptown y Luxe Brunch de Will's &
  // Bill's: extra() no les suma nada porque nunca se midieron, y la orden
  // decía "a bar not recognized" (sí se reconoce) y "Your usual order
  // covers…" (no se sabe). Sin inventar botellas ("un estimado de 2
  // botellas no me ayuda en absolutamente nada"), se avisa. Sólo donde la
  // locación tiene cifras: donde no hay ninguna ya lo dicen las pantallas.
  function sinNumero(locacion, e) {
    const C = B().CONSUMO && B().CONSUMO[Number(locacion)];
    return !!(C && e && e.paquete && !C.paquetes[e.paquete.clave]);
  }
  // Los sinMedir de extra(), con sus palabras: los que no tienen cifras,
  // cada uno con su día y sus invitados, y los que de verdad no se
  // reconocen. Una frase por cosa, o ninguna.
  // `fin`: qué hacer, según la pantalla que lo dice.
  function avisos(sinMedir, fin) {
    const l = sinMedir || [], sin = l.filter(e => e.paquete), no = l.filter(e => !e.paquete);
    const out = [];
    if (sin.length) {
      const ns = sin.map(e => corto(e.paquete) + ' (' + diaSem(e.dia) + ' ' + Number(String(e.dia).slice(8, 10)) + ', ' + e.invitados + ' guests)');
      out.push('No numbers yet for ' + (ns.length > 1 ? ns.slice(0, -1).join(', ') + ' and ' + ns[ns.length - 1] : ns[0]) + '. ' + (fin || 'Check this order by hand.'));
    }
    if (no.length) out.push(no.length + ' event' + (no.length === 1 ? '' : 's') + ' with a bar not recognized · ' + no.reduce((t, e) => t + e.invitados, 0) + ' guests');
    return out;
  }

  // El pie de la pantalla TripleSeat cuando no hay nada de más, en el
  // teléfono y en el escritorio (extra() de la semana): que la orden de
  // siempre lo cubre sólo se dice de los eventos con cifras.
  function sinExtra(x) {
    const sin = x.sinMedir || [], con = (x.medidos || []).length;
    if (!sin.length) return { titulo: 'Nothing extra', texto: 'A usual week of events, and the usual order already covers it.', avisos: [] };
    const av = avisos(sin, 'Check your orders by hand.');
    if (con) return { titulo: 'Nothing extra', texto: 'The usual order already covers the events that have numbers.', avisos: av };
    return { titulo: 'Extra not known yet', texto: '', avisos: av };
  }

  // Refresh: le pide al servidor que vuelva a leer TripleSeat (él decide
  // si la última carga es tan reciente que no hace falta) y olvida lo
  // leído aquí. Devuelve lo que contestó.
  async function refrescar() {
    const llamar = window.BarStockDevPanel && window.BarStockDevPanel.llamar;
    if (!llamar) return { ok: false, error: 'The app is not fully loaded yet.' };
    let r;
    try { r = await llamar('tripleseat', 'refrescar', {}); }
    catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
    memo.clear();
    return r || { ok: false, error: 'TripleSeat did not answer.' };
  }

  const api = { proximos, refrescar, extra, semana, sinLeer, paqueteDe, paraProveedor, sinNumero, avisos, sinExtra, etiqueta, corto, delEvento, esLicor, incluye,
    _espera: 800, _olvidar: () => memo.clear() };
  window.BarStockEventosPedido = api;
})();
