(() => {
  if (window.BarStockMorningReport) return;
  // ── El correo de la mañana, desde la app ─────────────────────────────
  //
  // Axel, 2026-11-12: "constrúyelo y dame una opción de enviarlo
  // manualmente para fines de prueba, en ajustes tal vez". Vive en
  // Settings › Toast › Morning email: al entrar se ve el correo tal cual
  // saldría, y "Send a test" lo manda al reply-to de la locación, donde
  // llega el automático (el servidor lo lee de la base y no acepta otro
  // destinatario; lib/morning-report.js).
  //
  // Aquí sólo se REÚNEN los números, con los mismos módulos que enseñan
  // el Home y la ficha, para que no se calculen en dos sitios:
  //   · ayer:    BarStockToastSales.ahora() (la tarjeta Toast Sales).
  //   · agotan:  BarStockRunOut.ahora() (el LIVE, lo de siempre de cada
  //              día y lo que viene) y cuantoPedir() (hasta el domingo).
  // Las frases y el HTML los escribe el servidor.
  //
  // Lo que entra en "Won't make it to Sunday": lo que Toast vende, tiene
  // PAR y no llega al domingo. Sin par no se pide (Axel, 2026-11-11, la
  // misma regla que running-out.js).
  //
  // Si no se puede saber qué se acaba (un conteo a medias, poca historia
  // de Toast, un fallo), se dice por qué en `prevision`: una lista vacía
  // se leería "nothing runs out", y sería mentira.

  const conPar = (producto) => {
    const m = ((window.state && window.state.master) || []).find(r => r && r.item === producto);
    return !!(m && (Number(m.suggested) || 0) > 0);
  };

  // ── El resumen de la semana (el correo del lunes) ──────────────────
  //
  // Axel, 2026-11-17, sobre lámina: el lunes no se abre, así que el
  // correo del lunes es el resumen de la semana pasada (de lunes a
  // domingo, con el domingo en su caja), lo que suele dar esta semana día
  // por día, y lo que no llega al domingo. Los números son los de la
  // tarjeta de Toast del Home: semanaCal (la semana y su "vs usual", la
  // mediana de las semanas enteras anteriores), masVendido y la entrada
  // de cada día (V.dia: lo de siempre de ese día de la semana). Nada se
  // calcula aquí que no se calcule ya allí.
  const SEM_FIJOS = ['dinero', 'licor', 'vino', 'botellas', 'botLicor', 'botVino',
    'normalDinero', 'normalLicor', 'normalVino', 'normalBotellas', 'normalBotLicor', 'normalBotVino'];
  function semanal(V, TS) {
    const W = TS.semanaCal(V, 1);
    if (!W) return null;
    const total = {};
    for (const k of SEM_FIJOS) total[k] = W.total[k];
    const mejor = W.dias.reduce((m, x) => (!m || (x.dinero || 0) > (m.dinero || 0) ? x : m), null);
    const top = (f) => TS.masVendido(V.base, f, 'botellas').slice(0, 3).map(x => ({ nombre: x.nombre, botellas: x.botellas }));
    const dom = W.dias[6];
    const W0 = TS.semanaCal(V, 0);
    return {
      lunes: W.lunes, cargados: W.dias.filter(x => x.cargado).length, total,
      mejor: mejor && mejor.dinero > 0 ? { fecha: mejor.fecha, dinero: mejor.dinero } : null,
      top: top(W.fechas),
      domingo: { fecha: dom.fecha, cargado: dom.cargado, dinero: dom.dinero, normalDinero: dom.normalDinero, top: top(dom.fecha)[0] || null },
      // Esta semana: lo de siempre de cada día (la mediana de ese día de
      // la semana en lo cargado, ~13 semanas). Un día que siempre da cero
      // es un día cerrado.
      plan: W0 ? W0.dias.map(x => ({ fecha: x.fecha, dinero: x.normalDinero, botellas: x.normalBotellas })) : []
    };
  }

  // ── Pour·IQ en el correo del lunes (Axel, 2026-11-29, bloque 8) ──────
  // Lo pendiente con la regla de la portada (focus-stats: activo y con
  // ajuste), y el par al que lo llevaría su Apply: el paso de ±2 de
  // product-weeks, no el óptimo entero. Así el correo dice el mismo
  // número que el botón. Lo que más se mueve primero; como mucho 8.
  function pourIq() {
    const map = window.parAdjustments, PW = window.BarStockProductWeeks;
    if (!map || !map.size || !PW || !PW.paso) return null;
    const xs = [];
    for (const row of (window.state && window.state.master) || []) {
      const par = row && map.get(row.item + '||' + (row.code || ''));
      if (!par || par.status !== 'active' || !par.adjustment) continue;
      const de = Number(row.suggested) || 0;
      const a = PW.paso(de, par.suggestedOptimal);
      if (a == null) continue;
      xs.push({ nombre: row.item, de, a, usa: Number(par.avgUsed) || 0 });
    }
    xs.sort((x, y) => Math.abs(y.a - y.de) - Math.abs(x.a - x.de) || (x.a > x.de ? -1 : 1) || x.nombre.localeCompare(y.nombre));
    return { sube: xs.filter(x => x.a > x.de).length, baja: xs.filter(x => x.a < x.de).length, lista: xs.slice(0, 8) };
  }

  // ── Las facturas registradas esos días (bloque 4) ────────────────────
  // La MISMA lectura y el MISMO reparto del LIVE (order-receipts.leer,
  // recibosDe, repartir, con live-stock.inicioReparto): de qué orden es
  // cada una y si llegó entera lo dice lo mismo que Sent y el LIVE. Sólo
  // lee: el enlace automático (invoice-order-auto) lo escribe Sent, no
  // esto. Con la hora del último sync de MarginEdge, porque lo que aún no
  // se sincronizó no puede salir.
  async function facturasNuevas(dias) {
    const RC = window.BarStockOrderReceipts;
    if (!RC || !RC.resumenFacturas) return null;
    const c = window.BARSTOCK_CONFIG || {};
    const locId = await window.BarStockInventoryCloud.fetchLocationId();
    const datos = await RC.leer({ url: c.SUPABASE_URL, key: c.SUPABASE_KEY, locId });
    const master = (window.state && window.state.master) || [];
    const dueno = new Map(datos.manuales.map(m => [String(m.order_id), String(m.vendor_order_id)]));
    const recibos = RC.recibosDe(datos.facturas, datos.enlaces, dueno, master);
    const L = window.BarStockLive;
    const ini = L && L.inicioReparto ? await L.inicioReparto() : 0;
    const repartido = RC.repartir({ recortadas: datos.recortadas, lineas: datos.lineas, recibos, inicioCiclo: ini });
    const lista = RC.resumenFacturas({ facturas: datos.facturas, recibos, recortadas: datos.recortadas, repartido, dias });
    let sync = null;
    try {
      const f = await window.BarStockRest.leerTodo('location_settings?location_id=eq.' + locId + '&select=marginedge_invoices_synced_at');
      sync = (f && f[0] && f[0].marginedge_invoices_synced_at) || null;
    } catch (e) { sync = null; }
    return { dias, sync, lista };
  }

  // Los eventos DEFINITE con bar de esta semana (de hoy a 7 días), de
  // TripleSeat, y lo que piden por encima de una semana típica de
  // eventos (eventos-pedido.js, la cuenta de la tarjeta del Home y del
  // bloque de Orders). Sin TripleSeat en la locación (Harvest), null: no
  // hay bloque. Lo de más, en botellas enteras; menos de media no sale.
  async function eventosSemana(hoy) {
    const EP = window.BarStockEventosPedido;
    if (!EP || !EP.proximos) return null;
    const r = await EP.proximos({ dias: 7, hoy });
    if (r.estado === 'sinLocacion') return null;
    if (r.estado !== 'listo') return { error: r.error || 'TripleSeat did not answer.' };
    const hasta = new Date(Date.parse(hoy + 'T12:00:00Z') + 7 * 864e5).toISOString().slice(0, 10);
    const evs = (r.eventos || []).filter(e => e.dia >= hoy && e.dia < hasta);
    const x = EP.extra({ locacion: r.locacion, desde: hoy, hasta, eventos: evs });
    return {
      eventos: evs.map(e => ({ dia: e.dia, paquete: e.paquete ? e.paquete.nombre : null, invitados: e.invitados })),
      extra: x.estado === 'listo' ? x.productos.map(p => ({ producto: p.producto, n: Math.round(p.extra) })).filter(p => p.n >= 1) : [],
      medido: x.estado === 'listo'
    };
  }

  // op.semanal: el resumen de la semana aunque no sea lunes (Weekly en
  // Settings). Un lunes sale solo, porque es el correo de ese día, salvo
  // con op.diario (Daily en Settings, para mandar el de cada día).
  async function datos(op) {
    const TS = window.BarStockToastSales, R = window.BarStockRunOut;
    const out = { local: (window.BARSTOCK_CONFIG || {}).LOCATION_NAME || '', hoy: null, ayer: null,
      agotan: [], prevision: 'ok', detalle: '' };

    const v = TS && TS.ahora ? await TS.ahora().catch(() => null) : null;
    const sem = (v && v.semana) || [];
    const a = sem[sem.length - 1];
    // La FECHA de hoy es v.base.hoy: v.hoy es la entrada de hoy (la del
    // Sync), no una fecha (toast-sales.js, semanaCal).
    const hoyF = v && ((v.base && v.base.hoy) || (typeof v.hoy === 'string' ? v.hoy : null));
    if (hoyF) out.hoy = hoyF;
    const lunes = hoyF && new Date(hoyF + 'T12:00:00Z').getUTCDay() === 1;
    if (v && TS.semanaCal && ((op && op.semanal) || (lunes && !(op && op.diario)))) {
      try { out.semanal = semanal(v, TS); } catch (e) { out.semanal = null; }
      // Live vs count: lo que encontró el último conteo de la semana
      // pasada, con lo que podría ser (live-diagnostico.js). Un fallo
      // aquí no tumba el resumen: se dice lo que pasó.
      if (out.semanal) out.semanal.pour = pourIq();
      const DG = window.BarStockLiveDiag;
      if (out.semanal && DG && DG.semana) {
        try { out.semanal.conteo = await DG.semana(out.semanal.lunes); }
        catch (e) { out.semanal.conteo = { error: String((e && e.message) || e) }; }
      }
      // Events this week (Axel, 2026-11-29, lámina 1C): tampoco tumba el
      // resumen; un fallo de TripleSeat se dice en el bloque.
      if (out.semanal && hoyF) {
        try { out.semanal.eventos = await eventosSemana(hoyF); }
        catch (e) { out.semanal.eventos = { error: String((e && e.message) || e) }; }
      }
    }
    if (a) {
      out.ayer = {};
      for (const k of ['fecha', 'cargado', 'dinero', 'licor', 'vino', 'normalDinero', 'normalLicor', 'normalVino',
        'botellas', 'botLicor', 'botVino', 'normalBotellas', 'normalBotLicor', 'normalBotVino']) out.ayer[k] = a[k];
    }
    // Las facturas desde ayer (Axel, 2026-11-29, bloque 4). Si el correo
    // de ayer no salió (anteayer cargado y sin ventas: lib/morning-cron
    // no manda tras un día cerrado), también las de anteayer. Un fallo
    // aquí no tumba el correo: sale sin el bloque.
    if (a && a.fecha) {
      const ante = sem[sem.length - 2];
      const dias = (ante && ante.cargado && !(ante.dinero > 0) ? [ante.fecha] : []).concat([a.fecha]);
      try { out.facturas = await facturasNuevas(dias); }
      catch (e) { console.warn('[morning] facturas:', (e && e.message) || e); out.facturas = null; }
    }

    let ro = null;
    try { ro = R && R.ahora ? await R.ahora() : null; }
    catch (e) { out.prevision = 'error'; out.detalle = String((e && e.message) || e); return out; }
    if (!ro) { out.prevision = 'error'; out.detalle = 'The run-out module is not loaded.'; return out; }
    if (ro.estado === 'contando') { out.prevision = 'counting'; return out; }
    if (ro.estado === 'sinConteo') { out.prevision = 'error'; out.detalle = 'there is no closed count to start from yet'; return out; }
    if (ro.estado !== 'listo') { out.prevision = 'error'; out.detalle = ro.error || ro.estado || ''; return out; }
    if (!ro.suficiente) { out.prevision = 'history'; return out; }
    out.hoy = ro.hoy || out.hoy;

    out.agotan = agotan(ro, out.hoy);
    return out;
  }

  // Lo que no llega al domingo, de las filas de run-out.ahora() ya
  // listas. Sale de datos() y la usa también el widget del iPhone
  // (lib/widget-cron.js, Axel 2026-12-14): la misma lista en el correo y
  // en el widget, no dos reglas que un día digan cosas distintas.
  function agotan(ro, hoy) {
    const R = window.BarStockRunOut, out = [];
    if (!R || !ro) return out;
    hoy = hoy || ro.hoy;
    for (const f of ro.filas || []) {
      if (!f || !f.med || !f.med.some(x => x > 0) || !conPar(f.producto)) continue;
      const c = R.cuantoPedir({ stock: f.live, med: f.med, dem: f.dem, viene: f.viene, hoy, hoyVendido: f.hoyVendido, hoyFrac: f.hoyFrac, margen: f.margen });
      if (!(c.pedir > 0)) continue;
      // El por qué (fase 3 de docs/plan-pedido.md): la misma frase que la
      // tarjeta de Running out, de la misma fila.
      const pq = R.porQue ? R.porQue(f) : null;
      out.push({ producto: f.producto, queda: f.live, agota: f.agota || c.hasta,
        vende: c.vende, llega: c.llega, pedir: c.pedir, porque: pq ? pq.texto : '' });
    }
    return out;
  }

  const D = () => window.BarStockDevPanel;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ── Settings › Toast › Morning email (Axel, 2026-11-17, lámina B) ────
  //
  // "Quiero mandar cualquiera de los 2 a distintos correos si lo
  // necesito, y configurar algunos a los que siempre se envía."
  //   · Arriba Daily | Weekly: la vista cambia y lo que se manda es lo que
  //     se ve. Un lunes abre en Weekly, que es el correo de ese día.
  //   · "Send a test": al reply-to con "[Test]", como siempre.
  //   · "Send to…": una hoja con la lista de siempre ya puesta; se quitan
  //     o se añaden correos y se manda ESE correo, una vez. Desde el
  //     2026-11-29 (lámina B) no guarda: la lista de cada mañana es la
  //     fila "Every morning", con su hoja que sólo guarda. El servidor manda sólo a quien
  //     tenga el permiso de ajustes de la locación, a correos válidos y a
  //     10 como mucho.
  // Sustituye a "Send last week's summary (test)" y "Send to the list":
  // con el selector, cada uno era un botón que hacía lo mismo para un
  // solo tipo de correo.
  const CORREO = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
  const MAX_OTROS = 10;
  // La lista guardada, con la regla del servidor (lib/morning-report.js,
  // partirLista): comas o punto y coma, sólo correos, sin repetir.
  function partir(crudo) {
    const vistos = new Set(), out = [];
    for (const x of String(crudo || '').split(/[,;]/).map(t => t.trim())) {
      if (!x || !CORREO.test(x) || vistos.has(x.toLowerCase())) continue;
      vistos.add(x.toLowerCase()); out.push(x);
    }
    return out;
  }
  const cuenta = () => (window.BARSTOCK_CONFIG || {}).ACCOUNT_ID || 'wjm-hospitality';
  const NOMBRE = { daily: 'daily', weekly: 'weekly' };

  // op.tipo ('daily' | 'weekly') abre en ese; sin él, Weekly el lunes.
  async function montar(host, cab, volver, op) {
    host.innerHTML = cab() +
      '<div class="m-mr">' +
        '<div class="m-seg m-mr-tipo" id="mrTipo">' +
          '<button type="button" data-t="daily">Daily</button>' +
          '<button type="button" data-t="weekly">Weekly</button>' +
        '</div>' +
        // Quién lo recibe cada mañana (lámina B, 2026-11-29): una fila con
        // los nombres; Edit abre una hoja que sólo guarda.
        '<button type="button" class="m-item m-mr-cada" id="mrCada">' +
          '<i class="ti ti-users" aria-hidden="true"></i>' +
          '<span class="m-item-t">Every morning<small id="mrCadaQuien">…</small></span>' +
          '<span class="m-mr-edit">Edit</span><i class="ti ti-chevron-right m-chev" aria-hidden="true"></i></button>' +
        '<button type="button" class="m-set-save m-mr-test" id="mrSend" disabled>Send a test</button>' +
        '<button type="button" class="m-set-save m-mr-otros" id="mrOtros" disabled>Send to…</button>' +
        '<div class="m-mr-estado" id="mrEstado">Building this morning\'s report…</div>' +
        // Sin scripts: el correo no lleva ninguno. allow-same-origin para
        // medir su alto; los enlaces se abren fuera, no dentro del marco.
        '<iframe class="m-mr-vista" title="Morning email preview" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"></iframe>' +
      '</div>';
    if (volver) volver();
    const estado = host.querySelector('#mrEstado');
    const bTest = host.querySelector('#mrSend');
    const bOtros = host.querySelector('#mrOtros');
    const marco = host.querySelector('.m-mr-vista');
    const decir = (t) => { if (estado) estado.textContent = t; };
    const avisar = (t) => { decir(t); if (window.BarStockToast) window.BarStockToast.show(t); };

    // Lo que se ve es lo que se manda: los datos de cada tipo se reúnen
    // una vez y se guardan aquí.
    const cache = {};
    let tipo = null, actual = null, version = 0;
    const lunes = () => { const h = new Date(); return h.getDay() === 1; };

    async function elegir(t) {
      tipo = t;
      const v = ++version;
      host.querySelectorAll('#mrTipo button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
      actual = null;
      bTest.disabled = bOtros.disabled = true;
      decir(t === 'weekly' ? 'Building last week\'s summary…' : 'Building this morning\'s report…');
      try {
        if (!cache[t]) {
          const d = await datos(t === 'weekly' ? { semanal: true } : { diario: true });
          if (t === 'weekly' && !d.semanal) throw new Error('there is no full week of Toast sales to summarize yet');
          const r = await D().llamar('report', 'preview', { datos: d });
          if (!r || !r.ok) throw new Error((r && r.error) || 'no answer');
          cache[t] = { d, r };
        }
      } catch (e) {
        if (v === version) decir('Could not build the preview: ' + ((e && e.message) || e));
        return;
      }
      if (v !== version) return;   // ya se eligió el otro
      actual = cache[t];
      if (marco) {
        marco.setAttribute('srcdoc', '<base target="_blank">' + actual.r.html);
        marco.onload = () => {
          try { marco.style.height = marco.contentDocument.documentElement.scrollHeight + 'px'; } catch (e) { /* se queda con su alto */ }
        };
      }
      decir('Subject: ' + actual.r.asunto);
      bTest.disabled = bOtros.disabled = false;
    }
    host.querySelectorAll('#mrTipo button').forEach(b => { b.onclick = () => { if (b.dataset.t !== tipo) elegir(b.dataset.t); }; });

    bTest.onclick = async () => {
      if (!actual) return;
      bTest.disabled = true; bTest.textContent = 'Sending…';
      let s;
      try { s = await D().llamar('report', 'send', { datos: actual.d, para: 'replyto', cuenta: cuenta() }); }
      catch (e) { s = { ok: false, error: (e && e.message) || String(e) }; }
      bTest.disabled = false; bTest.textContent = 'Send a test';
      avisar(s && s.ok ? 'Sent to ' + s.to + '. Check that inbox.' : 'Could not send: ' + ((s && s.error) || 'no answer'));
    };
    bOtros.onclick = () => { if (actual) hoja(actual, tipo, avisar); };

    // La fila "Every morning": se lee al entrar y se repinta al guardar.
    const bLista = host.querySelector('#mrCada');
    const quien = host.querySelector('#mrCadaQuien');
    const pintarLista = async () => {
      const st = await leerAjustes();
      if (!st) { quien.textContent = 'Could not read the list'; return; }
      quien.textContent = quienLoRecibe(partir(st.morning_recipients), String(st.reply_to_email || '').trim());
    };
    bLista.onclick = () => hojaLista(avisar, pintarLista);
    pintarLista();

    await elegir((op && op.tipo) || (lunes() ? 'weekly' : 'daily'));
  }

  const LS = () => window.BarStockLocationSettings;
  async function leerAjustes() {
    try { return LS() ? await LS().getSettings() : null; } catch (e) { return null; }
  }
  // "gm, bar + reply-to": el nombre de cada correo (lo de antes de la @),
  // porque la fila no da para direcciones enteras.
  function quienLoRecibe(lista, rt) {
    const n = lista.map(x => x.split('@')[0]);
    if (!n.length) return rt ? 'Only the reply-to, ' + rt : 'Nobody yet';
    return n.join(', ') + (rt ? ' + reply-to' : '');
  }

  // Una hoja con una lista de correos: los chips, el campo para añadir y
  // su error. La usan "Send to…" y "Every morning", que antes eran UNA
  // hoja con un interruptor: guardar iba atado a mandar, y no había
  // forma de añadir a alguien sin mandarle una copia (Axel, 2026-11-29).
  function hojaCorreos(titulo, aria, lista, extra, pie) {
    const h = document.createElement('div');
    h.className = 'm-sheet';
    // El id le gana al radio de app.css (cabecera de mobile-app.css).
    h.id = 'mSheet';
    h.innerHTML =
      '<div class="m-sheet-bg"></div>' +
      '<div class="m-sheet-box m-mr-hoja" role="dialog" aria-label="' + esc(aria) + '">' +
        '<div class="m-sheet-grip"></div>' +
        '<div class="m-mr-ht">' + esc(titulo) + '</div>' +
        '<div class="m-sheet-t m-mr-to">' + extra.rotulo + '</div>' +
        '<div class="m-mr-chips" id="mrChips"></div>' +
        '<input class="m-mr-add" id="mrAdd" type="email" inputmode="email" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Add an email…">' +
        '<div class="m-mr-err" id="mrErr" hidden></div>' +
        extra.nota + pie +
      '</div>';
    document.body.appendChild(h);
    const cerrar = () => h.remove();
    if (window.BarStockSheet) window.BarStockSheet.enganchar(h, cerrar);
    h.querySelector('.m-sheet-bg').onclick = cerrar;
    const chips = h.querySelector('#mrChips'), campo = h.querySelector('#mrAdd'), err = h.querySelector('#mrErr');
    const error = (t) => { err.hidden = !t; err.textContent = t || ''; };
    const o = { h, cerrar, error, lista, alCambiar: () => {} };
    o.pintar = () => {
      chips.innerHTML = lista.map((x, i) =>
        '<span class="m-mr-chip">' + esc(x) + '<button type="button" data-i="' + i + '" aria-label="Remove ' + esc(x) + '">✕</button></span>').join('');
      chips.querySelectorAll('button').forEach(b => { b.onclick = () => { lista.splice(Number(b.dataset.i), 1); o.pintar(); }; });
      o.alCambiar();
    };
    // Lo escrito entra como chip al poner coma, Enter o salir del campo.
    o.anadir = () => {
      const partes = campo.value.split(/[,;\s]+/).map(t => t.trim()).filter(Boolean);
      const malos = [];
      for (const x of partes) {
        if (!CORREO.test(x)) { malos.push(x); continue; }
        if (!lista.some(y => y.toLowerCase() === x.toLowerCase())) lista.push(x);
      }
      campo.value = malos.join(', ');
      error(malos.length ? 'Not an email address: ' + malos.join(', ') : '');
      o.pintar();
      return !malos.length;
    };
    // Antes de mandar o guardar: lo que quedó escrito sin Enter cuenta.
    o.pendiente = () => !campo.value.trim() || o.anadir();
    campo.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); o.anadir(); } });
    campo.addEventListener('blur', () => { if (campo.value.trim()) o.anadir(); });
    return o;
  }

  // ── La hoja "Send to…": manda ESTE correo, una vez ──────────────────
  // Empieza con la lista de cada mañana puesta; lo que se quite o se
  // añada aquí no la cambia (para eso está "Every morning").
  async function hoja(actual, tipo, avisar) {
    const st = await leerAjustes();
    const lista = partir(st && st.morning_recipients);
    const o = hojaCorreos('Send the ' + NOMBRE[tipo] + ' email', 'Send the morning email', lista,
      { rotulo: 'To', nota: '' },
      '<button type="button" class="m-set-save m-mr-mandar" id="mrMandar"></button>');
    const bM = o.h.querySelector('#mrMandar');
    o.alCambiar = () => {
      bM.textContent = lista.length ? 'Send to ' + lista.length : 'Add someone to send it to';
      bM.disabled = !lista.length;
    };
    o.pintar();
    bM.onclick = async () => {
      if (!o.pendiente() || !lista.length) return;
      if (lista.length > MAX_OTROS) return o.error('At most ' + MAX_OTROS + ' addresses at a time.');
      bM.disabled = true; bM.textContent = 'Sending…';
      let s;
      try { s = await D().llamar('report', 'send', { datos: actual.d, para: 'otros', to: lista.slice() }); }
      catch (e) { s = { ok: false, error: (e && e.message) || String(e) }; }
      if (!s || !s.ok) { o.error('Could not send: ' + ((s && s.error) || 'no answer')); o.pintar(); return; }
      o.cerrar();
      avisar('Sent the ' + NOMBRE[tipo] + ' email to ' + s.to + '.');
    };
  }

  // ── La hoja "Every morning": SÓLO guarda (lámina B, 2026-11-29) ─────
  // Es la lista que recibe el automático (location_settings.
  // morning_recipients, la misma de Settings › Emails). Guardar no manda
  // nada: quien se añade lo recibe a partir de la mañana siguiente.
  async function hojaLista(avisar, alGuardar) {
    const st = await leerAjustes();
    const lista = partir(st && st.morning_recipients);
    const rt = String((st && st.reply_to_email) || '').trim();
    const o = hojaCorreos('Every morning', 'Who gets the morning email', lista,
      { rotulo: 'They get the daily and the weekly email',
        nota: rt ? '<div class="m-mr-nota">It also goes to the reply-to, ' + esc(rt) + '.</div>' : '' },
      '<button type="button" class="m-set-save m-mr-mandar" id="mrGuardar">Save</button>');
    const bG = o.h.querySelector('#mrGuardar');
    o.pintar();
    bG.onclick = async () => {
      if (!o.pendiente()) return;
      if (lista.length > 20) return o.error('At most 20 addresses.');
      bG.disabled = true; bG.textContent = 'Saving…';
      // Con lo de la locación releído justo antes, por si otro lo cambió
      // mientras la hoja estaba abierta (saveSettings ya no toca lo que no
      // le llega; antes ponía el reply-to a vacío).
      try {
        const ahora = await leerAjustes();
        if (!LS() || !ahora) throw new Error('the location settings could not be read');
        await LS().saveSettings(Object.assign({}, ahora, { morning_recipients: lista.join(', ') }));
      } catch (e) {
        o.error('Could not save the list: ' + ((e && e.message) || e));
        bG.disabled = false; bG.textContent = 'Save';
        return;
      }
      o.cerrar();
      avisar(lista.length ? 'Saved. ' + lista.length + (lista.length === 1 ? ' person gets' : ' people get') + ' it from tomorrow morning.' : 'Saved. It goes only to the reply-to.');
      if (alGuardar) alGuardar();
    };
  }

  // `facturas`: la tarjeta MarginEdge del Home lee el estado de cada
  // factura (All in, short, No order) con esta MISMA lectura y reparto.
  window.BarStockMorningReport = { datos, agotan, montar, esc, partir, facturas: facturasNuevas };
})();
