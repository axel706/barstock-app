(() => {
  if (window.BarStockMobileHome) return;

  // ── Home del teléfono ────────────────────────────────────────────────
  //
  //   banda        logo centrado, modo claro/oscuro y ajustes
  //   fecha        el día y la locación, que juntos dicen dónde y cuándo
  //   buscar       siempre en el mismo sitio, nunca se mueve
  //   carrusel     lo de ahora mismo, una tarjeta por asunto
  //   top movers   qué se mueve más
  //   despegó/se apagó   qué CAMBIÓ respecto a su propia historia
  //   dinero       gastado esta semana y lo que hay en el estante
  //
  // ── No calcula nada nuevo ────────────────────────────────────────────
  //
  // Todos estos números salen de módulos que ya existen: el gasto de
  // BarStockSpend, el valor del estante de BarStockInventoryValue, el
  // consumo de parAdjustments. Volver a sumarlos aquí sería permitir que
  // dos pantallas dieran cifras distintas del mismo dinero, que es el
  // fallo que más veces ha mordido a este proyecto.
  //
  // ── Y nada dice cero mientras no se sabe ─────────────────────────────
  //
  // Cada hueco arranca en "…" y se rellena cuando su dato llega. Ya nos
  // costó caro tres veces: un historial que no cargaba se leía como
  // "esta es tu primera semana", y así estuvo diecisiete semanas.

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const money = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('en-US');
  const n1 = (n) => String(Math.round((Number(n) || 0) * 10) / 10);

  // Cuatro semanas es el mismo listón que usa Pour-IQ para dejar de
  // "observar". Por debajo, el promedio ponderado y el plano son casi el
  // mismo número y decir que algo "cambió" no significaría nada.
  const SEMANAS_MIN = 4;

  function cfgNombre() {
    return (window.BARSTOCK_CONFIG || {}).LOCATION_NAME || '';
  }

  function hoy() {
    return new Date().toLocaleDateString('en-US', { weekday: 'long' });
  }

  // ── El saludo ────────────────────────────────────────────────────────
  //
  // Se saluda a QUIEN ENTRÓ, nunca a la locación. Antes el nombre salía
  // sólo del perfil de remitente de Ajustes, y ese perfil es de la
  // locación (el encargado que firma los pedidos): quien tiene acceso a
  // varias locaciones veía "Hello, Axel" en Crown y, al pasar a Will's &
  // Bill's, el nombre del encargado de allí (Axel, 2026-12-12: "debería
  // detectar qué usuario soy … no con el usuario dueño del restaurante").
  //
  // Por orden:
  //   1. Su nombre de la cuenta (user_metadata.first_name), el que se pone
  //      al darle de alta. Viene en la sesión: no se pide nada.
  //   2. El perfil de remitente, SÓLO si su correo es el de quien entró:
  //      entonces ese perfil es suyo. Las cuentas viejas no llevan nombre
  //      en la sesión y así siguen saludando en su propia locación.
  //   3. Nada: el día de la semana, que es lo que había. Un "Hello" a
  //      secas o un "Hello undefined" es peor que una fecha. El nombre de
  //      otra persona es peor todavía.
  //
  // El perfil vive en la nube, así que se pide una vez por locación y se
  // guarda: el Home se repinta muchas veces y no va a consultar la base de
  // datos en cada una. Cambiar de locación recarga la página, pero se
  // guarda con la locación por si algún día deja de hacerlo.
  let _nombre = null;        // null = sin saber; '' = no hay
  let _nombreDe = null;      // la locación con la que se pidió
  let _pidiendoNombre = false;

  function soloNombre(n) {
    return String(n || '').trim().split(/\s+/)[0] || '';
  }

  // Su nombre de la cuenta viene en la sesión, que guest.js ya lee del
  // almacén (y guarda mientras no cambie): no se le pregunta a Supabase.
  function nombreDeCuenta() {
    const G = window.BarStockGuest;
    try { return soloNombre(G && G.nombre ? G.nombre() : ''); } catch (e) { return ''; }
  }

  // El correo de quien entró lo publica auth.js al comprobar la sesión.
  function correoSesion() {
    return String(window.__bsUserEmail || '').trim().toLowerCase();
  }

  function cargarNombre() {
    const loc = cfgNombre();
    if (_nombreDe !== loc) { _nombre = null; _nombreDe = loc; }
    if (_nombre !== null || _pidiendoNombre) return;
    // Sin saber todavía quién entró no se puede saber si el perfil es
    // suyo: no se decide nada y se vuelve a mirar en el siguiente repintado.
    if (!correoSesion()) return;
    const S = window.BarStockSenderProfile;
    if (!S || !S.getProfile) { _nombre = ''; return; }
    _pidiendoNombre = true;
    Promise.resolve()
      .then(() => S.getProfile())
      .then(p => {
        if (_nombreDe !== loc) return;          // cambió de locación mientras tanto
        const suyo = p && correoSesion() &&
          String(p.email || '').trim().toLowerCase() === correoSesion();
        _nombre = suyo ? soloNombre(p.name) : '';
        if (_nombre) refresh();
      })
      .catch(() => { _nombre = ''; })
      .then(() => { _pidiendoNombre = false; });
  }

  // Quien entra con PIN (src/guest.js) entra con SU nombre, y el perfil
  // de remitente es el de la locación: a Billie le saludaba con el de
  // otro (Axel, 2026-11-13). Su nombre viene en su sesión. Desde los
  // roles vale para toda persona de PIN, no sólo el bartender.
  function saludo() {
    const G = window.BarStockGuest;
    if (G && (G.persona ? G.persona() : G.activo && G.activo())) {
      const n = soloNombre(G.nombre());
      return n ? 'Hello, ' + n : hoy();
    }
    const propio = nombreDeCuenta();
    if (propio) return 'Hello, ' + propio;
    cargarNombre();
    return _nombre ? 'Hello, ' + _nombre : hoy();
  }

  function master() { return (window.state && window.state.master) || []; }

  // Lo que SE CONTÓ, que no es lo mismo que lo que hay en el catálogo.
  //
  // La tarjeta del ciclo decía "Counted 265 items" con master().length,
  // y esos 265 son el inventario entero. Un artículo en cero no es un
  // artículo contado en cero: es uno que nadie miró. Contar el catálogo
  // y llamarlo conteo infla el número justo en la cifra que sirve para
  // saber si el conteo quedó completo.
  function contados() {
    let n = 0;
    for (const r of master()) if (Number(r.onHand) > 0) n++;
    return n;
  }

  // ── Las entregas de este ciclo ───────────────────────────────────────
  //
  // Una sola fila para TODAS —"3 deliveries in"— y no una por entrega.
  // La línea de tiempo de la tarjeta tiene tres pasos fijos: se contó,
  // llegó mercancía, esto es lo que queda. Así no crece con la semana:
  // un ciclo con nueve entregas se ve igual de limpio que uno con una.
  //
  // null = todavía no se sabe, y mientras no se sabe la fila NO sale.
  // Un "0 deliveries" falso en una tarjeta que se mira de reojo es peor
  // que una fila de menos; es el mismo fallo de las diecisiete semanas.
  let _entregas = null;        // null = sin saber · false = no hay · {…}
  let _entregasDe = '';        // el resetAt con el que se pidió
  let _pidiendoEntregas = false;



  // 'YYYY-MM-DD' con new Date() se interpreta en UTC, así que en
  // cualquier huso al oeste de Greenwich una factura del 26 se enseña
  // como del 25. Se arma la fecha a mano, en local.
  function fmtDia(ymd) {
    const p = String(ymd || '').slice(0, 10).split('-');
    if (p.length !== 3) return '';
    const d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  async function pedirEntregas(desde) {
    // ── Cuándo se habló con MARGINEDGE ──────────────────────────────
    //
    // Esto era `Date.now()`, y por eso el pie decía "checked just now"
    // sin que nadie hubiera hablado con MarginEdge en horas: lo que
    // marcaba era el instante en que esta función leía la caché de
    // Supabase, cosa que pasa al abrir el Home y en cada repintado.
    //
    // Contestaba otra pregunta, y justo al lado de un botón de
    // refrescar — así que se leía como "está al día" cuando no se
    // sabía nada de eso.
    //
    // La marca de verdad la escribe la función de servidor al acabar
    // de bajar las líneas. Si no se puede leer se devuelve null, y la
    // tarjeta dice que nunca se ha sincronizado en vez de inventarse
    // una hora.
    async function ultimoSync() {
      const I = window.BarStockIntegrations;
      if (!I || typeof I.ultimoSync !== 'function') return null;
      try {
        const t = await I.ultimoSync();
        const ms = t ? Date.parse(t) : 0;
        return ms || null;
      } catch (e) { return null; }
    }

    // ── Una sola lectura para las dos pantallas ─────────────────────
    //
    // Esto leía las líneas por su cuenta y SIN el filtro de bebida.
    // La tarjeta decía 24 facturas y 15.424 dólares —el restaurante
    // entero, con comida y limpieza— mientras la pantalla de facturas
    // enseñaba cuatro de licor. Dos lectores de los mismos datos con
    // reglas distintas es el fallo que más veces ha mordido este
    // proyecto, y aquí estaba otra vez.
    //
    // Ahora manda el módulo de facturas, que es el dueño de esa
    // pregunta. Esta función sólo queda como respaldo para cuando no
    // esté cargado — y entonces devuelve `false`, que es "no sé", no
    // un número inventado.
    const F = window.BarStockMobileInvoices;
    if (F && F.resumen) {
      try {
        const r = await F.resumen();
        // Con cero facturas también se devuelve: la tarjeta sale
        // igual para poder pulsar refrescar.
        return r ? Object.assign({ revisado: await ultimoSync() }, r) : false;
      } catch (e) {
        // ── Un fallo NO esconde la tarjeta ───────────────────────
        //
        // Devolver `false` la hacía desaparecer, y una tarjeta que no
        // está es indistinguible de "no hay nada que contar". En
        // Will's & Bill's eso dejó la integración invisible sin una
        // sola pista de por qué.
        console.warn('[home] resumen de facturas', e);
        return { n: 0, unidades: 0, dinero: 0, sueltas: 0, ultima: '',
                 revisado: null, error: String(e && e.message || e) };
      }
    }
    return false;
  }


  // Mira cada poco si el ciclo semanal ya se leyó y repinta: entonces
  // tarjetas() pide las facturas con su fecha. Una sola espera a la vez,
  // y con un tope (10 s): si no llega, se piden sin ciclo, como antes.
  let _esperandoCiclo = false;
  function esperarCiclo() {
    if (_esperandoCiclo) return;
    _esperandoCiclo = true;
    const t0 = Date.now();
    const mirar = () => {
      const W = window.BarStockWeeklyCycle;
      const listo = !W || !W.estado || W.estado() !== 'loading';
      if (listo || Date.now() - t0 > 10000) {
        _esperandoCiclo = false;
        if (listo) refresh();
        else cargarEntregas((W && W.resetAt && W.resetAt()) || '');
        return;
      }
      setTimeout(mirar, 120);
    };
    setTimeout(mirar, 120);
  }

  // ¿La locación abierta vende por Toast? Se recuerda en este teléfono,
  // por locación (una comodidad: si falla el almacenamiento, se supone que
  // sí y la tarjeta sale cargando). true / false / null (no se sabe).
  const claveToast = () => 'bs-home-toast:' + ((window.BARSTOCK_CONFIG && window.BARSTOCK_CONFIG.LOCATION_NAME) || '');
  function conToastAqui() {
    try { const v = localStorage.getItem(claveToast()); return v === '1' ? true : v === '0' ? false : null; }
    catch (e) { return null; }
  }
  function recordarToast(si) {
    try { localStorage.setItem(claveToast(), si ? '1' : '0'); } catch (e) {}
  }

  // Se vuelve a pedir cuando cambia el arranque del ciclo, no cada vez
  // que se pinta el Home: reiniciar la semana es lo único que cambia la
  // respuesta, y el Home se repinta decenas de veces por sesión.
  function cargarEntregas(desde) {
    // Sin ciclo abierto todavía se pregunta: el módulo de facturas
    // sabe caerse a los últimos días por su cuenta, y una locación
    // recién creada también tiene derecho a ver sus compras.
    const clave = desde || 'sin-ciclo';
    if (_entregasDe === clave || _pidiendoEntregas) return;
    _pidiendoEntregas = true;
    _entregasDe = clave;
    Promise.resolve()
      .then(() => pedirEntregas(desde))
      // Siempre se repinta: `pedirEntregas` ya devuelve un objeto con
      // `error` cuando falla, y esa tarjeta hay que enseñarla. Antes
      // un fallo dejaba la integración invisible.
      .then(e => { _entregas = e; depositarLlegado(e); refresh(); })
      .catch(e => {
        _entregas = { n: 0, unidades: 0, dinero: 0, sueltas: 0, ultima: '',
                      revisado: null, error: String(e && e.message || e) };
        depositarLlegado(null);
        refresh();
      })
      .then(() => { _pidiendoEntregas = false; });
  }

  // Lo facturado desde el conteo se le deja a inventory-value, que es
  // quien responde "cuánto dinero hay en el estante" para las dos
  // pantallas. Si la consulta falló se deposita CERO y no se deja el
  // de antes: un número viejo presentado como fresco es peor que no
  // tenerlo.
  function depositarLlegado(e) {
    const V = window.BarStockInventoryValue;
    if (!V || !V.recordarLlegado) return;
    V.recordarLlegado((e && !e.error && Number(e.dinero)) || 0);
  }

  // Todos los artículos con su ficha de par, que es donde viven el
  // consumo ponderado y el histórico.
  function conPar() {
    const m = window.parAdjustments;
    if (!m || !m.size) return [];
    const out = [];
    for (const r of master()) {
      const p = m.get(r.item + '||' + (r.code || ''));
      if (p && p.status === 'active') out.push({ r, p });
    }
    return out;
  }

  // ── El carrusel ──────────────────────────────────────────────────────
  //
  // Una tarjeta por asunto, no una sola que elige. Antes se quedaba con
  // el proveedor de más dinero y escondía los demás en silencio: un
  // lunes con tres proveedores pendientes sólo veías uno.
  //
  // El orden es por urgencia, y lo que tiene fecha límite va primero.

  // ── El ciclo, siempre la primera ─────────────────────────────────────
  //
  // Antes eran dos tarjetas sueltas —conteo a medias y ciclo demasiado
  // viejo— y sólo aparecían cuando pasaba algo. El resto del tiempo, que
  // es casi siempre, el Home no decía en qué estado estaba la semana.
  //
  // Ahora es UNA tarjeta que está siempre y cambia de color y de texto
  // con el estado. El estado se le pregunta a weekly-cycle, igual que
  // hace la pantalla del ciclo: aquí no se deduce nada.
  function tarjetaCiclo() {
    const W = window.BarStockWeeklyCycle;
    const irAlCiclo = () => { if (window.BarStockMobile) window.BarStockMobile.ir('cycle'); };

    const st = (W && W.estado) ? W.estado() : 'loading';

    // Sin botón mientras no se sabe. Ofrecer una acción antes de saber
    // en qué paso estás es ofrecer la equivocada.
    if (st === 'loading') {
      return { tono: 'calm', k: 'Cycle', tt: '…', sub: 'Checking the cycle',
               amt: '…', vs: '', btn: '' };
    }

    // ── Los tres pasos del domingo (lámina de las siete, Axel,
    // 2026-11-21) ─────────────────────────────────────────────────────
    // El paso 1 y el 2 enseñan los tres pasos como losetas, la de ahora
    // más grande. Los mismos tres pasos que la pantalla del ciclo.
    const HCc = window.BarStockHomeCartas;
    const pasosDomingo = (ahora, linea) => HCc ? HCc.pasos({
      pasos: [
        { u: ahora === 1 ? '1 · Now' : '1 · Done', t: 'New cycle', estado: ahora === 1 ? 'now' : 'ok' },
        { u: ahora === 2 ? '2 · Now' : '2', t: 'Count the bottles', estado: ahora === 2 ? 'now' : '' },
        { u: '3', t: 'Close', estado: '' }
      ],
      linea
    }) : '';

    if (st === 'step1') {
      return {
        libre: pasosDomingo(1, 'Sets on hand to zero so the count starts clean'),
        kr: 'step 1 of 3',
        tono: 'calm', k: 'No cycle yet', tt: 'Start the week',
        sub: 'Sets on hand to zero so the count starts clean',
        // "1 of 3" es la esquina de la plantilla; con los pasos dibujados
        // ya va arriba a la derecha y el pie queda vacío.
        amt: '1', vs: HCc ? '' : 'of 3',
        btn: 'Start new cycle',
        // La misma función del botón del escritorio: en el paso 1 llama
        // a resetOnHand, que pide su propia confirmación.
        go: () => { const w = window.BarStockWeeklyCycle; if (w && w.accion) w.accion(); },
        ico: 'list-details', icot: 'Cycle detail', go3: irAlCiclo
      };
    }

    const fecha = (W && W.resetAt && W.fmtDate && W.resetAt()) ? W.fmtDate(W.resetAt()) : '';

    // Dos salidas de verdad, no un botón que abre un menú que ofrece
    // dos salidas. En el escritorio hay un modal de por medio porque
    // ahí el ciclo es UN botón que no puede ofrecer dos cosas; aquí
    // hay sitio, así que se ofrecen las dos y se ahorra el modal.
    if (st === 'step2') {
      // ── Las tres salidas del paso 2, en la misma fila ──────────
      //
      // Contar, importar, y empezar la semana de nuevo.
      //
      // La tercera estuvo primero detrás de una detección —"¿está
      // atascada?"— que falló dos veces, y después sólo en la pantalla
      // del ciclo. Lo segundo fue peor: a esa pantalla no se llega
      // desde ningún sitio en el teléfono, así que el botón existía y
      // no lo veía nadie.
      //
      // Va SIN condición. Si esta semana se cuenta o no lo sabe quien
      // lleva la barra, no la app.
      return {
        // Teal porque esto SIGUE siendo la tarjeta del ciclo, solo que
        // en otro paso. Iba en azul, que es la familia de las órdenes,
        // y al avanzar de paso parecía que el carrusel había saltado a
        // otra tarjeta.
        tono: 'teal',
        libre: pasosDomingo(2, 'Scan them, or import the sheet'),
        kr: 'step 2 of 3',
        k: HCc ? 'Sunday count' : 'Cycle open' + (fecha ? ' · ' + fecha : ''),
        tt: 'Load the count',
        sub: 'Scan the bottles, or import the sheet',
        amt: '2', vs: HCc ? '' : 'of 3',
        btn: 'Count now',
        go: () => { if (window.BarStockScanCount) window.BarStockScanCount.open(); },
        btn2: HCc ? 'Import' : 'Import a file',
        // El mismo <input type=file> de siempre, el que usa el modal
        // del escritorio. No hay un segundo camino de importación.
        go2: () => { const f = document.getElementById('countFile'); if (f) f.click(); },
        btn3: 'Start over',
        goB3: () => empezarDeNuevo()
      };
    }

    if (st === 'counting') {
      const S = window.BarStockCountSession;
      const pr = (S && S.progress) ? S.progress() : null;
      const n = pr ? pr.counted : ((S && S.size) ? S.size() : 0);
      const tot = pr ? pr.total : 0;
      const pct = tot ? Math.round((n / tot) * 100) : 0;

      const pau = !!(W && W.pausado && W.pausado());
      const viejo = !!(W && W.abandonado && W.abandonado());
      const zona = (window.BarStockZones && window.BarStockZones.activas())
        ? window.BarStockZones.paraPasada() : '';

      // El tiempo activo del conteo, ya con formato. Se pregunta en vez
      // de calcularlo aquí: la regla de qué cuenta como tiempo activo
      // vive en un solo sitio, y es la misma que acabará guardada.
      const crono = () => {
        if (!S || !S.activeMs || !S.fmtDur) return '';
        let ms = 0;
        try { ms = S.activeMs(); } catch (e) { return ''; }
        return ms > 0 ? S.fmtDur(ms) : '';
      };

      // ── Cuando queda poco, se dice QUÉ queda ──────────────────
      //
      // "259 left" no manda a nadie a ningún estante. Pero al final
      // del conteo, con cinco o seis pendientes, los nombres sí: o
      // vuelves a por ellos, o compruebas que de verdad no hay.
      //
      // Antes no tenía sentido enseñarlos porque la lista incluía los
      // UNKNOWN y nunca bajaba de cien. Ahora que el progreso sólo
      // cuenta lo que se pide, el final del conteo llega de verdad.
      const UMBRAL = 12;
      const MUESTRA = 3;
      let pendientes = [];
      if (tot && (tot - n) > 0 && (tot - n) <= UMBRAL && S && S.missingRows) {
        try { pendientes = S.missingRows().map(r => r.item).filter(Boolean); } catch (e) {}
      }

      // ── Los tres renglones del cuerpo ────────────────────────────
      //
      // Esta tarjeta tenía una línea de texto y dos renglones de aire:
      // mucha tarjeta para muy poco. La plantilla reserva tres a
      // TODAS, así que lo que había que arreglar no era el alto, era
      // no estar metiendo nada.
      //
      // Lo que se mete es lo único que no se puede saber mirándola:
      // cuánto queda. Sale del cronómetro —botellas entre tiempo
      // activo, por las que faltan—, así que es TU ritmo de hoy y no
      // una media inventada.
      //
      // ── Pero no desde la primera botella ─────────────────────────
      //
      // Con seis contadas en dos minutos, el ritmo se calcula sobre
      // dos minutos: la estimación baila de 50 a 80 y vuelve a 40, y
      // un número que baila se deja de creer. Hasta las 20 el cuerpo
      // enseña lo que sí se sabe —lo contado y las zonas donde no has
      // entrado— y la estimación aparece cuando significa algo.
      //
      // ── Y por BOTELLAS, no por productos ─────────────────────────
      //
      // Estimaba con productos: "125 de 174" en 37 min daba "18 s a
      // bottle" y "15 min", y era tiempo entre productos, como si los
      // que faltan estuvieran en fila. Axel lo vio contando: lo que
      // falta son botellas, muchas de productos ya escaneados en otra
      // zona. Ahora el ritmo es por botella de verdad y lo que falta
      // sale de `bottleProgress()` (producto por producto, contra lo de
      // la última vez). Por eso el umbral también va en botellas.
      const FIABLE = 30;
      const ms = (S && S.activeMs) ? (() => { try { return S.activeMs(); } catch (e) { return 0; } })() : 0;
      const dur = (x) => (S && S.fmtDur) ? S.fmtDur(x) : Math.round(x / 60000) + ' min';
      let bp = null;
      try { bp = (S && S.bottleProgress) ? S.bottleProgress() : null; } catch (e) { bp = null; }
      const contadas = bp ? bp.contadas : 0;
      // Sin conteo anterior (`antes` = 0) no hay nada que esperar: ni
      // raya, ni "lo que falta", ni tiempo. Inventarlo sería peor.
      const hayAntes = !!(bp && bp.antes > 0);
      const faltan = hayAntes ? bp.faltan : 0;
      const redondo = (x) => Math.round(x).toLocaleString('en-US');

      // Cuánto hace del último apunte. Se usa `hace` del ciclo, que es
      // quien ya sabe decir "40 min" en vez de un número de milisegundos.
      // La hora a la que cayó la primera botella.
      const desde = () => {
        if (!S || !S.cronoDesde) return '';
        const t = Date.parse(S.cronoDesde() || '');
        if (!t) return '';
        return new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
      };

      const hace = () => {
        if (!S || !S.updatedAt) return '';
        const t = Date.parse(S.updatedAt() || '');
        if (!t) return '';
        const ms2 = Date.now() - t;
        if (ms2 < 60000) return 'just now';
        return (W && W.hace ? W.hace(ms2) : Math.round(ms2 / 60000) + ' min') + ' ago';
      };

      // Las zonas donde todavía no has entrado. Es la pregunta de quien
      // retoma un conteo pausado, y hoy hay que abrir el escáner para
      // contestarla.
      // null: no se sabe (sin zonas o sin el módulo); [] ninguna.
      const zonasSin = () => {
        const Z = window.BarStockZones;
        if (!Z || !Z.lista || !S || !S.zonesUsed) return null;
        let todas = [], usadas = [];
        try { todas = Z.lista() || []; usadas = S.zonesUsed() || []; } catch (e) { return null; }
        if (!todas.length) return null;
        const hechas = new Set(usadas.map(x => String(x).toLowerCase()));
        return todas.map(z => (z && z.nombre) ? z.nombre : String(z))
          .filter(x => x && !hechas.has(x.toLowerCase()));
      };
      const sinEmpezar = () => {
        const faltan2 = zonasSin();
        if (faltan2 === null) return '';
        if (!faltan2.length) return 'none left';
        const corte = 3;
        return faltan2.slice(0, corte).join(' · ') +
               (faltan2.length > corte ? ' +' + (faltan2.length - corte) : '');
      };

      // La cifra y su unidad por separado: la columna de la derecha
      // enseña el número grande y la unidad pequeña debajo. Por encima
      // de la hora se parte en 1:32 para que quepa; "92" sin más no se
      // entiende y "1 h 32 min" no cabe.
      const reloj = () => {
        if (!ms) return { n: '—', u: '' };
        const min = Math.round(ms / 60000);
        if (min < 60) return { n: String(min), u: 'min' };
        return { n: Math.floor(min / 60) + ':' + String(min % 60).padStart(2, '0'), u: 'h' };
      };

      let cuerpo;
      if (pendientes.length) {
        // ── Cerca del final: los nombres ─────────────────────────────
        //
        // Con doce o menos pendientes, "7 left" no manda a nadie a
        // ningún estante y los NOMBRES sí: o vuelves a por ellos, o
        // compruebas que de verdad no hay.
        //
        // Un renglón por botella y no una lista separada por comas.
        // La lista era prosa, y la prosa deja los otros dos renglones
        // en blanco — que es justo lo que esta tarjeta venía a dejar
        // de hacer.
        // El resto se cuenta en el ÚLTIMO renglón, no en `mas`. `mas`
        // va entre el cuerpo y el pie, y con `vs` puesto son dos
        // renglones donde solo cabe uno: se comerían los botones.
        const caben = pendientes.length > MUESTRA ? MUESTRA - 1 : MUESTRA;
        cuerpo = pendientes.slice(0, caben).map(x => ({ n: x, v: '' }));
        if (pendientes.length > caben) {
          cuerpo.push({ n: '+' + (pendientes.length - caben) + ' more', v: '' });
        }
      } else if (viejo) {
        // Abandonado: lo primero es desde cuándo. El rótulo ya lo dice,
        // pero el dato concreto —tres días— es lo que decide si lo
        // retomas o lo tiras.
        cuerpo = [
          { n: 'Untouched', v: hace() || 'three days' },
          { n: 'Started', v: desde() || '—' },
          { n: 'Not started', v: sinEmpezar() || '—' }
        ];
      } else if (hayAntes && contadas >= FIABLE && ms > 0) {
        // Ya no hay renglón de ritmo: era "a bottle" y medía productos.
        // Lo que sirve es cuánto falta; el ritmo va dentro de la cuenta.
        cuerpo = [
          { n: 'Products', v: tot ? n + ' of ' + tot : String(n) },
          { n: 'Left at this pace', v: faltan >= 0.5 ? 'about ' + dur((ms / contadas) * faltan) : '—' },
          { n: 'Last scan', v: [zona, hace()].filter(Boolean).join(' · ') || '—' }
        ];
      } else {
        // Nada de "6 in 2 min": eso ya lo dicen el título y la cifra
        // grande. La hora a la que empezaste no está en ningún sitio,
        // y es la que te dice si llevas toda la tarde en esto.
        cuerpo = [
          { n: 'Started', v: desde() || '—' },
          { n: 'Last scan', v: [zona, hace()].filter(Boolean).join(' · ') || '—' },
          { n: 'Not started', v: sinEmpezar() || '—' }
        ];
      }

      // ── Tres columnas (Axel, 2026-11-21, lámina D) ──────────────
      // Botellas (contra lo esperado: lo contado + lo que falta de
      // bottleProgress, la cuenta de los diez tramos), el tiempo activo y
      // lo que falta: a tu ritmo en minutos desde 30 botellas (con menos,
      // baila) y en botellas antes. Sin conteo anterior no hay qué
      // faltaría: la tercera son las zonas sin pisar, y no hay barra.
      // Lo que aún no has pisado va en pastillas: cerca del final, los
      // productos que faltan; si no, las zonas.
      let libreConteo = '';
      if (HCc && bp) {
        const esperado = contadas + faltan;
        const fiable = hayAntes && contadas >= FIABLE && ms > 0;
        const zs = zonasSin();
        const minutos = (x) => {
          const m = Math.round(x / 60000);
          return m < 60 ? { n: String(m), u: 'm' } : { n: Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'), u: 'h' };
        };
        const cols = [
          hayAntes ? { n: redondo(contadas), l: 'of ~' + redondo(esperado) } : { n: redondo(contadas), l: contadas === 1 ? 'bottle' : 'bottles' },
          ms > 0 ? Object.assign(minutos(ms), { l: 'counting' }) : { n: '—', l: 'counting' }
        ];
        if (hayAntes) {
          cols.push(faltan < 0.5 ? { n: '0', l: 'left' }
            : fiable ? Object.assign(minutos((ms / contadas) * faltan), { l: 'left' })
            : { n: '≈' + redondo(faltan), l: 'btl left' });
        } else if (zs !== null) {
          cols.push({ n: String(zs.length), l: zs.length === 1 ? 'zone left' : 'zones left' });
        }
        const chipsDe = (xs) => xs.length > 2 ? xs.slice(0, 2).concat('+' + (xs.length - 2)) : xs;
        libreConteo = HCc.columnas({
          cols,
          pct: hayAntes && esperado > 0 ? contadas / esperado : null,
          chips: pendientes.length ? chipsDe(pendientes) : (zs && zs.length ? chipsDe(zs) : [])
        });
      }
      const ultimo = [zona, hace()].filter(Boolean).join(' · ');

      return Object.assign({
        filas: cuerpo,
        // Con un conteo a medias, ESTA es la tarjeta que tiene que
        // estar delante: o lo retomas, o al menos ves que quedó
        // abierto. La bienvenida puede esperar.
        //
        // La marca es un nombre y no un sí/pelado porque lo que
        // dispara el movimiento es que CAMBIE: pausar y reanudar no
        // vuelven a tirar del carrusel, pero que aparezca un conteo
        // donde no había, sí.
        foco: 'conteo',
        tono: viejo ? 'red' : 'amber',
        k: pau ? 'Count paused' : viejo ? 'Count abandoned' : 'Counting',
        // El titular son las botellas: es lo que se hace con las manos.
        // Los productos bajan a un renglón.
        tt: bp ? redondo(contadas) : (tot ? n + ' of ' + tot : String(n)),
        ttU: bp ? 'bottles' : '',
        // Sin línea de prosa: el cuerpo son SIEMPRE tres renglones. Lo
        // que antes iba apretado en una línea —tiempo, zona, lo que
        // falta— vive ahora en ellos, cada cosa en el suyo.
        sub: '',
        // Diez tramos hasta una raya, cada uno el 10 % de lo esperado
        // (lo que llevas + lo que falta). Diseño de Axel (E5 + E6). Sin
        // tramos de "más de lo esperado" detrás de la raya: lo esperado
        // sube con lo que cuentas, así que nunca se pasaría y serían
        // tramos que no se encienden jamás. Lo de más lo dice el pie.
        tramos: hayAntes
          ? ((contadas + faltan) > 0 ? Math.min(10, Math.round((contadas / (contadas + faltan)) * 10)) : 10)
          : undefined,
        barra: bp ? undefined : pct,
        // ── La cifra grande es el TIEMPO ─────────────────────────────
        //
        // Era el porcentaje, y el porcentaje ya lo dicen otras dos
        // cosas en la misma tarjeta: el título ("40 of 162") y la
        // barra. Tres veces lo mismo y cero veces el dato que se
        // quiere mirar a mitad de conteo, que es cuánto llevas.
        //
        // Estaba en el pie, en gris y en letra pequeña: ahí no se ve.
        amt: reloj().n,
        amtPie: reloj().u,
        // El porcentaje baja aquí: sigue estando para quien lo quiera,
        // sin ocupar el sitio del tiempo.
        vs: !bp ? [tot ? (tot - n) + ' left' : '', tot ? pct + '%' : ''].filter(Boolean).join(' · ')
          : !hayAntes ? ''
          : faltan >= 0.5 ? '≈' + redondo(faltan) + ' bottles left'
          : (contadas - bp.antes) >= 0.5 ? '≈' + redondo(contadas - bp.antes) + ' more than last time'
          : 'Nothing left from last time',
        btn: viejo ? 'Pick it up' : 'Keep counting',
        go: () => { if (window.BarStockScanCount) window.BarStockScanCount.open(); },

        // El bote. Va aquí y no sólo en la pantalla del ciclo porque es
        // la pareja de "seguir contando": cuando miras un conteo a
        // medias las dos únicas salidas son retomarlo o tirarlo, y
        // tener una a un toque y la otra a dos las desequilibra.
        //
        // Pequeño, sin color y al lado: tirar trabajo nunca debe ser
        // más fácil de pulsar que seguirlo.
        ico: 'trash',
        icot: 'Discard this count',
        go3: () => descartar(n)
      }, libreConteo ? {
        libre: libreConteo,
        kr: viejo ? (hace() ? 'untouched ' + hace().replace(/ ago$/, '') : '') : (desde() ? 'started ' + desde() : ''),
        // Dónde y cuándo fue el último escaneo, sin rótulo (lámina D).
        vs: ultimo,
        btn: viejo ? 'Pick it up' : 'Continue'
      } : {});
    }

    // done
    const ms = (W && W.edadCiclo) ? W.edadCiclo() : null;
    // Días de calendario. `edadCiclo()` da horas transcurridas, y
    // dividirlas entre 24 decía "5d" del 25 al 31 — ver
    // `diasDeCalendario` en weekly-cycle.
    const dias = (W && W.diasDeCalendario) ? (W.diasDeCalendario() || 0)
               : (ms ? Math.floor(ms / 86400000) : 0);
    const viejo = !!(W && W.cicloViejo && W.cicloViejo());

    // ── El ciclo contado como lo que es: tres momentos ───────────────
    //
    // Aquí había una sola línea —"Counted 265 items"— y debajo 130px de
    // nada, porque todas las tarjetas del carril miden lo que la más
    // alta. El hueco no se quita: se llena con lo que la tarjeta ya
    // sabe y no estaba diciendo.
    //
    // Tres pasos FIJOS y no un registro de eventos: se contó, llegó
    // mercancía, esto es lo que queda hoy. Un registro crecería con la
    // semana y habría que cortarlo con un "y 4 más", que es la forma
    // de que una línea de tiempo deje de valer para nada.
    const inicio = (W && W.resetAt) ? W.resetAt() : '';

    const linea = [];
    linea.push({ d: fecha || 'Start', t: '<em>' + contados() + ' items</em> counted' });

    // Sólo cuando se sabe. Mientras la consulta viaja, la fila no
    // existe; nunca dice "0 deliveries" por no haber mirado todavía.
    if (_entregas) {
      linea.push({
        d: fmtDia(_entregas.ultima),
        t: '<em>' + _entregas.n + (_entregas.n === 1 ? ' delivery' : ' deliveries') +
           '</em> in, ' + _entregas.unidades + ' units'
      });
    }

    if (viejo) {
      // El aviso que antes vivía en el subtítulo. Cabe aquí mejor: es
      // justamente en qué punto está el ciclo hoy.
      linea.push({ hoy: true, alerta: true, d: 'Today',
                   t: 'Open ' + dias + ' days — usage keeps adding up' });
    } else {
      const pend = lineasPendientes();
      if (pend === null) {
        // No se sabe: no se inventa una fila.
      } else if (pend > 0) {
        linea.push({ hoy: true, d: 'Today',
                     t: '<em>' + pend + (pend === 1 ? ' line' : ' lines') +
                        '</em> waiting to order' });
      } else {
        const puestos = colocados().length;
        linea.push({ hoy: true, d: 'Today',
                     t: puestos
                        ? '<em>' + puestos + (puestos === 1 ? ' vendor' : ' vendors') + '</em> ordered'
                        : 'Nothing waiting' });
      }
    }

    // ── La pista de la semana (lámina de las siete) ──────────────────
    // Los siete días del ciclo, de lunes al domingo que lo cierra (el
    // de home-orden.finCiclo: la misma semana de "Running out this
    // week"), llenos hasta hoy, y encima cuándo toca contar. El pie,
    // qué día es y cómo van las órdenes. Sin home-orden, la de antes.
    let libreCiclo = '', vsCiclo = '', diaDeContar = false;
    const HO = window.BarStockHomeOrden;
    const fin = HCc && HO && HO.finCicloAhora ? HO.finCicloAhora() : null;
    if (fin) {
      const finMs = Date.parse(fin + 'T00:00:00Z');
      const hoyK = fechaFmt('en-CA', { timeZone: 'America/New_York' }).format(new Date());
      const fmtU = (ms, o) => fechaFmt('en-US', Object.assign({ timeZone: 'UTC' }, o)).format(new Date(ms));
      const diasP = [];
      for (let k = 6; k >= 0; k--) {
        const ms2 = finMs - k * 864e5;
        const key = new Date(ms2).toISOString().slice(0, 10);
        diasP.push({ u: fmtU(ms2, { weekday: 'short' }), hecho: key < hoyK, hoy: key === hoyK });
      }
      const iHoy = diasP.findIndex(d => d.hoy);
      const faltanD = Math.round((finMs - Date.parse(hoyK + 'T00:00:00Z')) / 864e5);
      diaDeContar = faltanD <= 0;
      const hora = (HO.HORA != null ? (HO.HORA % 12 || 12) + (HO.HORA < 12 ? ' AM' : ' PM') : '4 PM');
      let titulo, sub;
      if (viejo) { titulo = 'Open ' + dias + ' days'; sub = 'usage keeps adding up'; }
      else if (faltanD <= 0) { titulo = 'Count today'; sub = 'from ' + hora; }
      else if (faltanD === 1) { titulo = 'Count tomorrow'; sub = 'Sun · from ' + hora; }
      else { titulo = 'Count Sunday'; sub = fmtU(finMs, { month: 'short', day: 'numeric' }) + ' · from ' + hora; }
      libreCiclo = HCc.pista({ titulo, sub, dias: diasP });
      const pend = lineasPendientes();
      const ords = pend === null ? '' : pend > 0 ? pend + (pend === 1 ? ' line' : ' lines') + ' to order'
        : colocados().length ? 'all orders sent' : '';
      vsCiclo = [iHoy >= 0 ? 'Day ' + (iHoy + 1) + ' of 7' : '', ords].filter(Boolean).join(' · ');
    }
    const desdeK = inicio ? fechaFmt('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric' })
      .format(new Date(inicio)).replace(',', '') : '';

    // ── Skip this week (Axel, 2026-11-23, lámina, opción A) ────────────
    // El día de contar (o con el ciclo viejo), a quien puede contar. Con
    // la semana ya saltada, la tarjeta lo dice y ofrece deshacerlo hasta
    // que salga la primera orden. La regla vive en count-skip.js; aquí
    // sólo se pinta. Los saltos se leen una vez por locación y repintan.
    const SK = window.BarStockCountSkip;
    const loc = (window.BARSTOCK_CONFIG && window.BARSTOCK_CONFIG.LOCATION_NAME) || '';
    if (SK && SK.leer && _saltosDe !== loc) {
      _saltosDe = loc;
      SK.leer().then(() => refresh()).catch(() => {});
    }
    const salto = SK && SK.actualYa ? SK.actualYa() : null;
    const G = window.BarStockGuest;
    const cuenta = !G || !G.puede || G.puede('contar');
    const conSalto = {};
    if (salto) {
      const antes = salto.prev_reset_at ? fechaFmt('en-US', { timeZone: 'America/New_York',
        weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(salto.prev_reset_at)).replace(',', '') : '';
      conSalto.k = 'Count skipped';
      if (antes) conSalto.kr = 'on hand from ' + antes;
      if (cuenta && SK.puedeDeshacer(salto)) Object.assign(conSalto, { btn2: 'Undo skip', btn2Tono: 'saltar', go2: deshacerSalto });
    } else if (cuenta && SK && (diaDeContar || viejo)) {
      // "Skip week" y no "Skip this week": la larga partía el botón en dos
      // renglones junto a Restart (Axel, en el teléfono; lámina, opción A).
      Object.assign(conSalto, { btn2: 'Skip week', btn2Tono: 'saltar', go2: saltarSemana });
    }

    // La semana día por día, para el escritorio (diasDelCiclo, abajo).
    const tituloSem = libreCiclo ? (viejo ? 'Open ' + dias + ' days'
      : (() => { const hoyK = fechaFmt('en-CA', { timeZone: 'America/New_York' }).format(new Date());
          const f = fin ? Math.round((Date.parse(fin + 'T00:00:00Z') - Date.parse(hoyK + 'T00:00:00Z')) / 864e5) : null;
          return f === null ? '' : f <= 0 ? 'Count today' : f === 1 ? 'Count tomorrow' : 'Count Sunday'; })()) : '';
    const semanaDias = diasDelCiclo(inicio, fin, {
      contados: contados(), salto: !!salto, pend: lineasPendientes(),
      entregas: _entregas && _entregas.porDia ? _entregas.porDia : null,
      hora: HO && HO.HORA != null ? (HO.HORA % 12 || 12) + (HO.HORA < 12 ? ' AM' : ' PM') : '4 PM'
    });

    // El conteo atrasado (opción C de la lámina "Cycle card · count
    // overdue"): sólo lo pinta el escritorio; el teléfono sigue con su
    // pista. Con la semana saltada no hay atraso (el salto abre ciclo).
    const atr = !salto && HO && HO.atraso && inicio ? HO.atraso({ ahora: Date.now(), resetAt: inicio }) : null;

    return Object.assign({
      atraso: atr ? atrasoDe(atr, inicio, cuenta, SK) : null,
      tono: viejo && !salto ? 'amber' : 'teal',
      k: 'Cycle open',
      tt: fecha ? 'Since ' + fecha : 'Open',
      linea,
      amt: dias + 'd',
      vs: 'usual is 7',

      // Con el ciclo cerrado la única acción que queda es abrir el
      // siguiente, así que eso es lo que dice el botón. "Open cycle"
      // ahí no significaba nada: el ciclo YA está abierto.
      //
      // Reiniciar vive aquí y en ningún otro sitio. Estaba también en
      // la pantalla del ciclo, y dos caminos para lo único de esta app
      // que pone todo el inventario a cero es uno de más.
      btn: 'Restart cycle',
      btnTono: 'peligro',
      go: reiniciar,

      ico: 'list-details',
      icot: 'Cycle detail',
      go3: irAlCiclo
    }, libreCiclo ? { libre: libreCiclo, kr: desdeK ? 'since ' + desdeK : '', vs: vsCiclo, btn: 'Restart' } : {},
      semanaDias ? { semana: { titulo: tituloSem, dias: semanaDias } } : {}, conSalto);
  }

  // ── La semana del ciclo, día por día (el escritorio, Axel 2026-11-25,
  // lámina "Cycle and Orders cards", 1A) ─────────────────────────────────
  //
  // En el escritorio la tarjeta del ciclo es tan alta como Running out, y
  // los tres renglones del teléfono dejaban un hueco. Se llena con la
  // semana misma: un renglón por día, desde el día en que se abrió el
  // ciclo hasta el domingo de contar (home-orden.finCiclo), y en cada uno
  // lo que la app ya sabe de ese día: lo contado, las entregas (por la
  // fecha de su factura), las órdenes enviadas (createdAt), lo que llega
  // (arrivesAt, sólo lo que aún no llegó), lo que falta pedir hoy y el
  // conteo. Un día sin nada no se rellena. El teléfono sigue con su pista.
  function diasDelCiclo(inicio, fin, o) {
    if (!inicio || !fin) return null;
    const enNY = (ms) => fechaFmt('en-CA', { timeZone: 'America/New_York' }).format(new Date(ms));
    const k0 = enNY(Date.parse(inicio));
    if (!k0 || !/^\d{4}-\d{2}-\d{2}$/.test(fin) || k0 > fin) return null;
    const hoyK = enNY(Date.now());
    const ahora = Date.now();
    const cap = (v) => String(v || '').toLowerCase().replace(/(^|[\s-])\S/g, m => m.toUpperCase());
    const horaDe = (ms) => fechaFmt('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' })
      .format(new Date(ms)).replace(':00', '');
    const hist = (window.state && Array.isArray(window.state.orderHistory)) ? window.state.orderHistory : [];
    const dias = [];
    for (let ms = Date.parse(k0 + 'T12:00:00Z'); dias.length < 15; ms += 864e5) {
      const k = new Date(ms).toISOString().slice(0, 10);
      if (k > fin) break;
      const u = fechaFmt('en-US', { timeZone: 'UTC', weekday: 'short' }).format(new Date(ms)) + ' ' + Number(k.slice(8));
      const ev = [];
      if (k === k0) ev.push(o.salto ? 'Count <em>skipped</em>' : '<em>' + o.contados + ' items</em> counted');
      const ent = o.entregas && o.entregas[k];
      if (ent) ev.push('<em>' + ent + (ent === 1 ? ' delivery' : ' deliveries') + '</em> in');
      const pedidos = [], llegan = [];
      for (const x of hist) {
        const v = String(x.vendor || '').toUpperCase();
        if (!v || v === 'TRANSFER' || v === 'UNKNOWN') continue;
        const c = x.createdAt ? Date.parse(x.createdAt) : NaN;
        if (isFinite(c) && enNY(c) === k && k >= k0 && !pedidos.includes(v)) pedidos.push(v);
        const a = x.arrivesAt ? Date.parse(x.arrivesAt) : NaN;
        if (isFinite(a) && a >= ahora && enNY(a) === k) llegan.push(cap(v) + ' arrives ' + horaDe(a));
      }
      if (pedidos.length) ev.push('Ordered <em>' + pedidos.map(cap).join(', ') + '</em>');
      llegan.forEach(t => ev.push(t));
      if (k === hoyK && o.pend > 0) ev.push('<em>' + o.pend + (o.pend === 1 ? ' line' : ' lines') + '</em> waiting to order');
      else if (k === hoyK && !ev.length && o.pend === 0) ev.push('Nothing waiting to order');
      if (k === fin) ev.push('<em>Count</em> · from ' + o.hora);
      dias.push({ k, u: k === hoyK ? 'Today' : u, hecho: k < hoyK, hoy: k === hoyK, cuenta: k === fin, ev });
    }
    return dias;
  }
  let _saltosDe = null;

  // ── La tarjeta del conteo atrasado, en el escritorio ─────────────────
  // (Axel, 2026-12-07, lámina "Cycle card · count overdue", C: "Just the
  // overdue count".) Sin lista de días: lo que se juntó desde el conteo,
  // el domingo que pasó sin contar y hoy. El título dice cuándo tocaba
  // ("Was due Sun Dec 6") y la cifra cuánto va ("1d late"). Las acciones:
  // Count now, que es el mismo Restart de siempre (el paso 1 del domingo:
  // on hand a cero, con sus dos preguntas) y luego el escáner, y Skip week.
  function atrasoDe(atr, inicio, cuenta, SK) {
    const fU = (k, o) => fechaFmt('en-US', Object.assign({ timeZone: 'UTC' }, o)).format(new Date(k + 'T12:00:00Z'));
    const debia = fU(atr.debia, { weekday: 'short', month: 'short', day: 'numeric' }).replace(',', '');
    const domingo = fU(atr.debia, { weekday: 'short' }) + ' ' + Number(atr.debia.slice(8));
    const desde = fechaFmt('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' }).format(new Date(inicio));
    const junto = [];
    if (_entregas && _entregas.n) junto.push('<em>' + _entregas.n + (_entregas.n === 1 ? ' delivery' : ' deliveries') + '</em> in');
    const LC = window.BarStockLiveCache;
    const dl = veDinero() && LC && LC.dinero ? LC.dinero() : null;
    if (dl && dl.vendido > 0) junto.push('<em>$' + Math.round(dl.vendido).toLocaleString('en-US') + '</em> sold in Toast');
    if (!junto.length) junto.push('<em>' + contados() + ' items</em> counted');
    return {
      titulo: 'Was due ' + debia,
      amt: atr.dias + 'd late',
      dias: [
        { u: 'Since ' + desde, ev: [junto.join(' · ')] },
        { u: domingo, mal: true, ev: ['Count missed'] },
        { u: 'Today', hoy: true, ev: ['Live keeps going from ' + desde + '.', '<span>The longer it waits, the less Live can be trusted.</span>'] }
      ],
      go: cuenta ? contarAhora : null,
      go2: cuenta && SK ? saltarSemana : null
    };
  }

  // Count now: el Restart de siempre y, si de verdad abrió el ciclo
  // (resetAt cambió: Cancel no lo cambia), el escáner.
  async function contarAhora() {
    const W = window.BarStockWeeklyCycle;
    const antes = W && W.resetAt ? W.resetAt() : null;
    await reiniciar();
    const despues = W && W.resetAt ? W.resetAt() : null;
    if (despues && despues !== antes && window.BarStockScanCount && window.BarStockScanCount.open) window.BarStockScanCount.open();
  }

  // ── Saltar la semana / deshacerlo ──────────────────────────────────
  // Lo que pasa, dicho antes de decidir: el on hand NO se toca (eso es
  // lo que lo distingue de Restart), las órdenes se abren y el LIVE
  // sigue. Si algo falla, se dice lo que contestó el servidor.
  async function saltarSemana() {
    const W = window.BarStockWeeklyCycle;
    const fecha = (W && W.resetAt && W.fmtDate && W.resetAt()) ? W.fmtDate(W.resetAt()) : '';
    const ok = await preguntar({
      titulo: "Skip this week's count?",
      cuerpo: 'For a week that cannot be counted.',
      filas: [
        { k: 'On hand', v: fecha ? 'stays as counted ' + fecha : 'stays as counted' },
        { k: 'Orders', v: 'everything opens again' },
        { k: 'Live', v: 'keeps counting' }
      ].filter(x => x.k !== 'Orders' || !sinOrders()),
      nota: sinOrders() ? 'You can undo it.' : 'You can undo it until the first order goes out.',
      ok: 'Skip this week', cancelar: 'Not now'
    });
    if (!ok) return;
    const SK = window.BarStockCountSkip;
    const r = SK ? await SK.saltar() : { ok: false, error: 'Not loaded.' };
    if (!r.ok) avisarFallo('Could not skip the count', r.error);
    refresh();
  }

  async function deshacerSalto() {
    const SK = window.BarStockCountSkip;
    const s = SK && SK.actualYa ? SK.actualYa() : null;
    const antes = s && s.prev_reset_at ? fechaFmt('en-US', { timeZone: 'America/New_York',
      weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(s.prev_reset_at)).replace(',', '') : '';
    const ok = await preguntar({
      titulo: 'Undo the skip?',
      cuerpo: 'The cycle goes back to the one ' + (antes ? 'from ' + antes : 'before') + ', as if this week had not been skipped.',
      ok: 'Undo skip', cancelar: 'Keep it'
    });
    if (!ok) return;
    const r = SK ? await SK.deshacer() : { ok: false, error: 'Not loaded.' };
    if (!r.ok) avisarFallo('Could not undo the skip', r.error);
    else if (r.aviso) avisarFallo('The skip was undone, but not marked', r.aviso);
    refresh();
  }

  function avisarFallo(titulo, error) {
    const D = window.BarStockDialog;
    if (D && D.avisar) D.avisar({ titulo, peligro: true, cuerpo: String(error || ''), ok: 'Got it' });
    else console.warn('[home]', titulo, error);
  }

  // Pregunta antes, y dice lo que de verdad va a pasar. "¿Reiniciar el
  // ciclo?" no significa nada; "los 270 vuelven a cero" sí.
  //
  // Se pregunta DOS veces, y está bien: es la única acción de la app sin
  // deshacer. Pero las dos en la misma caja (`luego`): la segunda era
  // antes el confirm() del navegador de resetOnHand, que salía encima de
  // este diálogo. Por eso se le avisa a resetOnHand de que ya está
  // confirmado.
  async function reiniciar() {
    const n = master().length;
    const ok = await preguntar({
      titulo: 'Restart the cycle?',
      cuerpo: 'A new week starts.',
      aviso: 'On hand goes back to zero for all ' + n +
             ' items. This cannot be undone.',
      ok: 'Restart', cancelar: 'Cancel', peligro: true,
      luego: {
        titulo: 'Are you sure?',
        cuerpo: 'This is the last step.',
        aviso: 'All ' + n + ' items go to 0 on hand, here and in the cloud. ' +
               'A backup is saved first.',
        ok: 'Reset to 0'
      }
    });
    if (!ok) return;
    const W = window.BarStockWeeklyCycle;
    if (W && W.reiniciar) await W.reiniciar({ yaConfirmado: true });
  }

  // El mismo descarte que la pantalla del ciclo: tira el conteo, deja
  // la semana abierta. Y dice el número — "¿descartar el conteo?" no
  // deja decidir nada, "vas a tirar 112 botellas contadas" sí.
  async function descartar(n) {
    const ok = await preguntar({
      titulo: 'Discard this count?',
      cuerpo: 'The cycle stays open.',
      aviso: n + ' bottle' + (n === 1 ? '' : 's') +
             ' counted so far will be thrown away. This cannot be undone.',
      ok: 'Discard', cancelar: 'Keep counting', peligro: true
    });
    if (!ok) return;
    const W = window.BarStockWeeklyCycle;
    if (W && W.descartarConteo) W.descartarConteo();
  }

  // ── Cerrar un ciclo que nunca se contó ──────────────────────────
  //
  // No es lo mismo que "Restart cycle" del ciclo cerrado, aunque por
  // debajo llame a lo mismo: aquí NO hay conteo que perder y el on
  // hand ya está a cero, así que lo único que pasa es que la semana
  // empieza otra vez y todo vuelve a poder pedirse.
  //
  // El botón de la tarjeta dice sólo "Start over" porque en esa fila
  // no cabe más. Toda la explicación va aquí, que es donde se lee
  // antes de decidir: el miedo a un botón de reiniciar es justo que
  // te borre algo, y lo primero que tiene que leerse es que no.
  async function empezarDeNuevo() {
    const ok = await preguntar({
      titulo: 'Start the week over?',
      cuerpo: 'For a week that is not going to be counted. Closes this ' +
              'cycle without a count and opens a new one. Everything ' +
              'becomes available to order again.',
      aviso: 'On hand stays where it is — there is no count to lose.',
      ok: 'Start over', cancelar: 'Not now'
    });
    if (!ok) return;
    // Ver `empezarDeNuevo` en weekly-cycle.js: comprueba que lo que se
    // acaba de prometer ("stays where it is") sea verdad.
    const W = window.BarStockWeeklyCycle;
    if (W && W.empezarDeNuevo) W.empezarDeNuevo();
  }

  // El diálogo de la app en vez del `confirm()` del navegador. El
  // respaldo es por si esto corriera sin `dialog.js`: seguir adelante
  // sin preguntar es lo peor que podría pasar en estas dos.
  function preguntar(o) {
    const D = window.BarStockDialog;
    if (D && D.confirmar) return D.confirmar(o);
    return Promise.resolve(window.confirm(o.titulo));
  }

  // ── Sin bienvenida ni consejos (Axel, 2026-11-12) ───────────────────
  //
  // El carrusel llevaba una primera tarjeta que rotaba entre una
  // bienvenida y siete consejos ("Did you know"). Con el rediseño del
  // Home se quitaron: el carrusel queda para lo que pide algo o dice en
  // qué va la semana (el ciclo, los pedidos, lo que se acaba, la versión
  // nueva). La tarjeta de MarginEdge también salió: vive en la cifra
  // "Spent this cycle" y su hoja (pintarCifras, hojaGasto).

  // Proveedores con alguna línea ya colocada en este ciclo. Es lo que
  // distingue "ya se pidió todo" de "nunca hizo falta pedir nada".
  // ── Orders placed: cuándo llega cada orden (lámina de las siete) ──
  //
  // Los siete días desde hoy, en Nueva York, con el logo de cada
  // proveedor en el día en que llega su orden (arrivesAt, la hora de
  // Settings › Delivery que se fijó al enviarla: la misma que lee el
  // LIVE) y, debajo, la próxima en palabras. Los transfers no: tienen
  // su tarjeta. Sin ninguna llegada en esos días, null: la tarjeta se
  // queda con la plantilla ("You are up to date"), que no miente.
  function semanaLlegadas(ahoraMs) {
    const HC = window.BarStockHomeCartas;
    const hist = (window.state && Array.isArray(window.state.orderHistory)) ? window.state.orderHistory : [];
    if (!HC) return null;
    const ahora = ahoraMs || Date.now();
    const clave = (ms) => fechaFmt('en-CA', { timeZone: 'America/New_York' }).format(new Date(ms));
    const corto = (ms) => fechaFmt('en-US', { timeZone: 'America/New_York', weekday: 'short' }).format(new Date(ms));
    const dias = [];
    for (let k = 0; k < 7; k++) {
      const ms = ahora + k * 864e5;
      dias.push({ c: clave(ms), u: corto(ms), hoy: k === 0, provs: [] });
    }
    const porClave = new Map(dias.map(d => [d.c, d]));
    const proximas = [];
    for (const o of hist) {
      const v = String(o.vendor || '').toUpperCase();
      if (!o.arrivesAt || !v || v === 'TRANSFER' || v === 'UNKNOWN') continue;
      const t = new Date(o.arrivesAt).getTime();
      if (!isFinite(t)) continue;
      const d = porClave.get(clave(t));
      if (!d) continue;
      if (!d.provs.includes(v)) d.provs.push(v);
      if (t >= ahora) proximas.push({ v, t, u: Number(o.totalUnits) || 0 });
    }
    if (!dias.some(d => d.provs.length)) return null;
    proximas.sort((a, b) => a.t - b.t);
    const p = proximas[0];
    const hora = (ms) => fechaFmt('en-US', { timeZone: 'America/New_York', weekday: 'short',
      hour: 'numeric', minute: '2-digit' }).format(new Date(ms)).replace(',', '').replace(':00', '');
    return HC.llegadas({
      dias,
      siguiente: p ? p.v + ' ' + hora(p.t) + (p.u ? ' · ' + p.u + (p.u === 1 ? ' bottle' : ' bottles') : '') : 'Everything arrived'
    });
  }

  // ── Orders placed en el escritorio (Axel, 2026-11-25, lámina "Cycle
  // and Orders cards", 2A) ─────────────────────────────────────────────
  //
  // La tarjeta es tan alta como la de Toast, y "You are up to date" con
  // una frase dejaba un hueco. Se llena con las órdenes del ciclo:
  // arriba los siete días desde hoy con lo que llega cada uno (la misma
  // cuenta que la pista del teléfono), y debajo cada orden con su
  // proveedor, botellas, dinero, cuándo se envió y cuándo llega.
  //
  // "Llegó" es la hora de entrega (arrivesAt): la regla del LIVE, que
  // cuenta lo ordenado como llegado a su hora hasta que la factura diga
  // otra cosa. "No invoice" no sale aquí: lo decide Sent, cuya carga
  // escribe los enlaces automáticos factura ↔ orden, y el Home no la
  // dispara. Los transfers tienen su tarjeta.
  function ordenesDelCiclo(ahoraMs) {
    const hist = (window.state && Array.isArray(window.state.orderHistory)) ? window.state.orderHistory : [];
    const W = window.BarStockWeeklyCycle;
    const ini = W && W.resetAt ? Date.parse(W.resetAt()) : NaN;
    if (!isFinite(ini)) return null;
    const ahora = ahoraMs || Date.now();
    const clave = (ms) => fechaFmt('en-CA', { timeZone: 'America/New_York' }).format(new Date(ms));
    const corto = (ms) => fechaFmt('en-US', { timeZone: 'America/New_York', weekday: 'short' }).format(new Date(ms));
    const hora = (ms) => fechaFmt('en-US', { timeZone: 'America/New_York', weekday: 'short',
      hour: 'numeric', minute: '2-digit' }).format(new Date(ms)).replace(',', '').replace(':00', '');
    const ordenes = [];
    for (const o of hist) {
      const v = String(o.vendor || '').toUpperCase();
      if (!v || v === 'TRANSFER' || v === 'UNKNOWN') continue;
      const c = Date.parse(o.createdAt || o.date || '');
      const a = o.arrivesAt ? Date.parse(o.arrivesAt) : NaN;
      // Del ciclo: enviada en él, o que llega en él (cada pedido es del
      // ciclo en que LLEGA).
      if (!(c >= ini || a >= ini)) continue;
      ordenes.push({
        vendor: v, unidades: Number(o.totalUnits) || 0, dinero: Number(o.subtotal) || 0,
        enviada: isFinite(c) ? corto(c) : '',
        llega: isFinite(a) ? a : null,
        estado: !isFinite(a) ? 'sin' : a > ahora ? 'viene' : 'llego',
        cuando: !isFinite(a) ? '' : a > ahora ? hora(a) : 'Arrived ' + corto(a)
      });
    }
    if (!ordenes.length) return null;
    // Lo que viene primero (por cuándo llega), después lo que llegó.
    ordenes.sort((x, y) => (x.estado === 'viene' ? 0 : 1) - (y.estado === 'viene' ? 0 : 1) || (x.llega || 0) - (y.llega || 0));
    const dias = [];
    for (let k = 0; k < 7; k++) {
      const ms = ahora + k * 864e5;
      const kk = clave(ms);
      dias.push({ u: corto(ms), hoy: k === 0, provs: [...new Set(ordenes.filter(o => o.llega && clave(o.llega) === kk).map(o => o.vendor))] });
    }
    const prox = ordenes.find(o => o.estado === 'viene');
    return {
      ordenes, dias,
      // Sólo el día: la hora va en su fila, y el título cabe en un renglón.
      siguiente: prox ? prox.vendor.charAt(0) + prox.vendor.slice(1).toLowerCase() + ' · ' + prox.cuando.split(' ')[0] : '',
      total: ordenes.reduce((s, o) => s + o.dinero, 0)
    };
  }

  function colocados() {
    if (typeof window.isRowPlaced !== 'function') return [];
    const s = new Set();
    for (const r of master()) {
      // El proveedor al que se le pidió, que puede no ser el del producto.
      const v = typeof window.ordenaA === 'function' ? window.ordenaA(r) : String(r.vendor || '').toUpperCase();
      if (!v || v === 'UNKNOWN') continue;
      try { if (window.isRowPlaced(r)) s.add(v); } catch (e) {}
    }
    return Array.from(s);
  }

  // Líneas que esperan a que alguien las pida. Es el mismo recuento que
  // alimenta la tarjeta de órdenes; aquí sólo hace falta el número, no
  // los subtotales, así que no se reusa aquella — se reusan las mismas
  // funciones de siempre, que es lo que importa para que las dos
  // tarjetas nunca se contradigan.
  //
  // null cuando no se puede saber todavía: el Home se pinta antes de
  // que el inventario llegue, y un 0 ahí sería mentira.
  function lineasPendientes() {
    // Con Orders apagado no se pide desde aquí: no hay cuenta que enseñar.
    if (sinOrders()) return null;
    if (typeof window.getActiveVendors !== 'function' ||
        typeof window.getOrderRowsForVendor !== 'function') return null;
    let n = 0;
    for (const v of window.getActiveVendors()) {
      if (v === 'UNKNOWN') continue;
      n += (window.getOrderRowsForVendor(v) || []).length;
    }
    return n;
  }

  // ── Cuántas se van a PEDIR ────────────────────────────────────────
  //
  // `getEffectiveOrder` y nada más: respeta el override manual cuando
  // el proveedor lo admite y si no usa `toOrder`. Es exactamente la
  // misma función que alimenta `computeOrderSubtotal`, así que la
  // tarjeta no puede contradecir a la pantalla de órdenes.
  //
  // El primer intento leyó `finalOrder`, que es el campo de una orden
  // YA GUARDADA — otra forma de fila—. Aquí no existe, así que salía
  // "0×" y, multiplicado por el precio, un "$0" en una línea que sí
  // tenía precio. El pie decía $30 al mismo tiempo: dos cifras del
  // mismo dinero sin hablarse.
  function cuantas(r) {
    if (typeof window.getEffectiveOrder === 'function') {
      try { return Math.max(0, Number(window.getEffectiveOrder(r)) || 0); } catch (e) {}
    }
    const v = r.orderOverride;
    if (v !== '' && v !== null && v !== undefined) return Math.max(0, Number(v) || 0);
    return Math.max(0, Number(r.toOrder) || 0);
  }

  // ── Las órdenes que esperan ──────────────────────────────────────────
  //
  // Dos formas de la MISMA tarjeta, según cuántos proveedores haya.
  //
  //   varios → un índice, una fila por proveedor, y cada fila entra
  //            DIRECTO a esa orden. Antes la tarjeta listaba los
  //            nombres sin más y el único botón te dejaba en el índice
  //            de la pantalla de órdenes: leías la lista dos veces.
  //
  //   uno    → se salta el índice. Enseñar una lista de un elemento
  //            para que lo pulses es un paso de más, así que el título
  //            pasa a ser el proveedor y debajo van sus líneas.
  //
  // ── Y el $0 se va ───────────────────────────────────────────────
  //
  // La cifra de la esquina era el importe. Con 47 artículos sin precio
  // salía "$0", que no significa "gratis" sino "no lo sé", y una cifra
  // falsa en la esquina es peor que ninguna. Van botellas, que siempre
  // se saben. El dinero vuelve al pie y sólo cuando existe.
  function tarjetaOrdenes(v, tot) {
    const irA = (nombre) => () => {
      const O = window.BarStockMobileOrders;
      if (O && O.abrirVendor) O.abrirVendor(nombre);
      else if (window.BarStockMobile) window.BarStockMobile.ir('orders');
    };

    // Sin el permiso "Money" (Axel, 2026-12-03, lámina A: "solo botellas en
    // la orden"), la tarjeta va como si nada tuviera precio: botellas y
    // líneas, ningún dólar.
    const din = veDinero();
    const pie = !din ? tot.lineas + (tot.lineas === 1 ? ' line' : ' lines')
      : tot.total > 0
      ? tot.lineas + (tot.lineas === 1 ? ' line · ' : ' lines · ') + money(tot.total)
      : tot.lineas + (tot.lineas === 1 ? ' line · ' : ' lines · ') +
        tot.conPrecio + ' priced';

    const base = {
      tono: 'blue',
      k: 'Orders waiting',
      amt: String(tot.botellas),
      amtPie: tot.botellas === 1 ? 'bottle' : 'bottles',
      vs: pie
    };

    // ── Una columna por proveedor (Axel, 2026-11-21, lámina de las
    // siete) ──────────────────────────────────────────────────────────
    // Arriba el total; debajo cada proveedor con su logo, su dinero y
    // sus botellas, como mucho cuatro. Sin precio no hay "$0" (es "no
    // lo sé", ver arriba): manda lo que siempre se sabe, las botellas.
    const HC = window.BarStockHomeCartas;
    if (HC) {
      const btl = (n) => n + (n === 1 ? ' bottle' : ' bottles');
      base.libre = HC.proveedores({
        total: din && tot.total > 0 ? money(tot.total) : btl(tot.botellas),
        botellas: din && tot.total > 0 ? btl(tot.botellas) : tot.lineas + (tot.lineas === 1 ? ' line' : ' lines'),
        provs: v.slice(0, 4).map(x => din && x.sub > 0
          ? { nombre: x.nombre, dinero: money(x.sub), detalle: x.btl + ' btl' }
          : { nombre: x.nombre, dinero: x.btl + ' btl', detalle: x.filas.length + (x.filas.length === 1 ? ' line' : ' lines') })
      });
      base.kr = v.length + (v.length === 1 ? ' vendor' : ' vendors');
      // El total ya va arriba: el pie sólo dice lo que no cabe.
      base.vsLibre = v.length > 4 ? 'and ' + (v.length - 4) + ' more' : '';
    }

    if (v.length === 1) {
      const u = v[0];
      return Object.assign(base, {
        tt: u.nombre,
        // TRES, que es lo que cabe en el cuerpo de la plantilla. Antes
        // eran dos porque cada fila estiraba el carril entero; ahora la
        // altura está fija en el CSS y tres es tres en todas.
        filas: u.filas.slice(0, 3).map(r => ({
          q: cuantas(r) + '×',
          n: r.item || '',
          v: !din ? '' : Number(r.value) > 0 ? money(Number(r.value) * cuantas(r)) : 'no price'
        })),
        mas: '',
        vs: u.filas.length > 3
          ? 'and ' + (u.filas.length - 3) + ' more · ' + pie
          : pie,
        btn: 'Review the order',
        go: irA(u.nombre)
      }, base.libre ? { vs: base.vsLibre } : {});
    }

    return Object.assign(base, {
      tt: v.length + ' vendors',
      // Tres como mucho: la cuarta fila ya empuja el carril entero.
      prov: v.slice(0, 3).map(x => ({
        nombre: x.nombre,
        d: x.filas.length + (x.filas.length === 1 ? ' line · ' : ' lines · ') +
           x.btl + ' btl',
        go: irA(x.nombre)
      })),
      // El "and N more" va en el PIE, no en una línea suya.
      //
      // Antes esta tarjeta usaba `mas` y `vs` a la vez: dos renglones
      // de pie. Con la altura libre simplemente crecía; con la altura
      // fija se habría comido los botones. La de un solo proveedor ya
      // lo hacía así —"and 4 more · 7 lines · $147"— y ahora las dos
      // dicen lo mismo en el mismo sitio.
      mas: '',
      vs: (v.length > 3 ? 'and ' + (v.length - 3) + ' more · ' : '') + pie,
      btn: 'Review all',
      btnTono: 'suave',
      go: () => { if (window.BarStockMobile) window.BarStockMobile.ir('orders'); }
    }, base.libre ? { vs: base.vsLibre } : {});
  }

  // ── Lo que llegó de los proveedores ──────────────────────────────────
  //
  // Sale de la MISMA lectura que alimenta la línea de tiempo del
  // ciclo, así que la tarjeta y la tarjeta de al lado no se pueden
  // contradecir.
  //
  // Sólo aparece si hay facturas en el ciclo. No es un panel de
  // control permanente: el carrusel enseña lo que pasa AHORA, y una
  // tarjeta que siempre está deja de mirarse.
  //
  // De momento lleva a la pantalla de facturas. Aplicar lo recibido y
  // los precios desde aquí es el paso siguiente y necesita columnas
  // nuevas en la orden; mientras no existan, un botón que dijera
  // "Apply" mentiría.


  // ── Cuántos precios esperan ──────────────────────────────────────
  //
  // Se pide una vez y se recuerda, igual que el resumen de facturas:
  // el cálculo lee todas las líneas de factura y todos los enlaces, y
  // el Home se repinta decenas de veces por sesión.
  //
  // El cálculo es el del módulo de compras, que es su dueño. Aquí no
  // se decide qué precio vale.
  let _precios = 0;
  let _pidiendoPrecios = false;
  let _preciosLeidos = false;

  function cargarPrecios() {
    if (_preciosLeidos || _pidiendoPrecios) return;
    const P = window.BarStockMarginEdgePurchases;
    if (!P || typeof P.calcularPrecios !== 'function') return;
    _pidiendoPrecios = true;
    Promise.resolve()
      .then(() => P.calcularPrecios())
      .then(r => {
        const n = ((r && r.cambios) || []).length;
        _preciosLeidos = true;
        if (n !== _precios) { _precios = n; refresh(); }
      })
      .catch(e => { console.warn('[home] precios pendientes', e); _preciosLeidos = true; })
      .then(() => { _pidiendoPrecios = false; });
  }

  // Cuánto hace, en palabras. Un reloj exacto no dice nada; "hace dos
  // horas" sí dice si merece la pena volver a mirar.
  function hace(ms) {
    const min = Math.round((Date.now() - ms) / 60000);
    if (min < 1) return 'just now';
    if (min < 60) return min + (min === 1 ? ' minute ago' : ' minutes ago');
    const h = Math.round(min / 60);
    if (h < 24) return h + (h === 1 ? ' hour ago' : ' hours ago');
    const d = Math.round(h / 24);
    return d + (d === 1 ? ' day ago' : ' days ago');
  }

  // ── Buscar facturas nuevas desde la tarjeta ──────────────────────
  //
  // Gira mientras busca. Un botón que tarda cinco segundos sin
  // moverse se pulsa dos veces, y cada pulsación son peticiones a una
  // API que contesta 429 a la segunda por segundo.
  let _sincronizando = false;
  // Los botones que giran por la búsqueda en curso: el de la hoja que la
  // lanzó y el de cualquier hoja abierta después mientras sigue. Todos
  // paran juntos.
  const _botonesSync = new Set();
  let _syncDesde = 0;

  // ── El estado del Sync, para quien no tiene sus botones ────────────
  //
  // El escritorio (desk-home.js, 2026-11-25, lámina "Spent this cycle",
  // A) pinta la misma cifra con su propio botón y se repinta entero
  // cuando algo cambia: un botón de aquí apuntado en _botonesSync se le
  // quedaría viejo a media búsqueda. Así que el avance, y el error si
  // lo hubo, viven también aquí como DATO (`_avanceSync`, `_errorSync`)
  // y se avisa a quien escuche (alSync) en cada tanda. El teléfono sigue
  // como estaba: sus botones y su pie.
  let _avanceSync = null;       // null = no busca · { pedidos, hechos }
  let _errorSync = null;        // lo que dijo el último Sync que falló
  const _oyentesSync = new Set();
  function avisarSync() {
    _oyentesSync.forEach(fn => { try { fn(); } catch (e) { console.warn('[home] oyente del sync', e); } });
  }

  // Lo llama "Sync now" de la hoja de Spent this cycle (era el botón de
  // la tarjeta de MarginEdge del carrusel). `pie` es el elemento donde
  // se dice por dónde va y, al acabar, cuándo se sincronizó.
  async function sincronizarMarginEdge(btn, pie) {
    const avisar = (t) => { if (window.BarStockToast) window.BarStockToast.show(t); };

    // ── Ya hay una buscando ─────────────────────────────────────────
    //
    // Antes esto era un `return` mudo (Axel, 2026-11-18: "no pasa nada,
    // no gira, no sincroniza"): con una búsqueda colgada de antes, cada
    // toque salía sin girar ni decir nada. Ahora el botón gira con la
    // que sigue y se dice desde cuándo.
    if (_sincronizando) {
      if (btn) { btn.classList.add('girando'); btn.disabled = true; _botonesSync.add(btn); }
      const seg = Math.max(1, Math.round((Date.now() - _syncDesde) / 1000));
      avisar('Already syncing with MarginEdge · started ' + (seg < 60 ? seg + ' s' : Math.round(seg / 60) + ' min') + ' ago');
      return;
    }
    _sincronizando = true;
    _syncDesde = Date.now();
    _errorSync = null;
    _avanceSync = { pedidos: 0, hechos: 0 };
    avisarSync();
    if (btn) _botonesSync.add(btn);

    // `parar()` en TODAS las salidas —éxito, nada nuevo, error,
    // MarginEdge sin configurar, sin respuesta—, que es donde se quedaba
    // pegado el giro.
    const parar = () => {
      _botonesSync.forEach(b => { b.classList.remove('girando'); b.disabled = false; });
      _botonesSync.clear();
      _sincronizando = false;
      _avanceSync = null;
      avisarSync();
    };

    _botonesSync.forEach(b => { b.classList.add('girando'); b.disabled = true; });

    const C = window.BarStockMarginEdgeConnect;
    if (!C || !C.buscarFacturas) {
      parar();
      avisar('MarginEdge is not set up for this location yet.');
      return;
    }

    // Un mínimo en pantalla, no por capricho: sin esto un sync rápido
    // es un parpadeo, el botón parece que no hizo nada y se vuelve a
    // pulsar — y cada pulsación son peticiones a una API que contesta
    // 429 a la segunda por segundo.
    //
    // Es la misma lección que la cortina del cambio de locación.
    const MINIMO_MS = 1000;
    const t0 = Date.now();

    // ── Decir por dónde va ──────────────────────────────────────────
    //
    // El recorrido son decenas de viajes encadenados a MarginEdge y
    // puede tardar minutos. Antes sólo giraba el botón, y una espera
    // larga sin cifras se lee como un cuelgue — se pulsa otra vez, y
    // cada pulsación son más peticiones a una API que ya nos frena.
    //
    // `facturas()` lleva desde siempre un aviso con (pedidos, hechos)
    // y aquí se le pasaba una función vacía: el dato estaba y lo
    // tirábamos.
    //
    // Se escribe DIRECTO en el pie, sin repintar: un repintado por cada
    // tanda reconstruiría la hoja en mitad de la espera.
    //
    // En la tarjeta del Home el pie es el "Synced 2h" de junto al logo
    // (okSync), con sitio para dos o tres palabras: ahí va corto. Y se
    // guarda su HTML, no su texto: "Synced" va en su <em>, que se
    // esconde en un iPhone angosto.
    const pieAntes = pie ? pie.innerHTML : '';
    const corto = !!(pie && pie.hasAttribute('data-mpie'));
    const avance = (pedidos, hechos) => {
      _avanceSync = { pedidos: pedidos || 0, hechos: hechos || 0 };
      avisarSync();
      if (!pie) return;
      if (corto) { pie.textContent = !pedidos ? 'Looking…' : hechos ? hechos + ' of ' + pedidos : pedidos + ' found'; return; }
      if (!pedidos) { pie.textContent = 'looking for invoices…'; return; }
      pie.textContent = hechos
        ? hechos + ' of ' + pedidos + ' invoices'
        : pedidos + (pedidos === 1 ? ' invoice found' : ' invoices found');
    };
    const devolverPie = () => { if (pie && pie.isConnected) pie.innerHTML = pieAntes; };
    avance(0, 0);

    // ── Si nadie contesta, se deja de esperar ───────────────────────
    //
    // Cada llamada a MarginEdge pasa por la sesión de Supabase y por la
    // función de Vercel, y ninguna lleva tiempo límite: si una no
    // vuelve, la búsqueda no termina nunca y el botón queda tomado. El
    // recorrido legítimo tarda minutos, así que no se mide el total sino
    // el silencio: sin un solo aviso de avance en ESPERA, se para y se
    // dice. Lo que ya se hubiera guardado, guardado queda.
    const ESPERA = window.BarStockSyncEspera || 90000;
    let ultimo = Date.now(), vigila = null;
    const avanceVivo = (pedidos, hechos) => { ultimo = Date.now(); avance(pedidos, hechos); };
    const silencio = new Promise((_, rechazar) => {
      vigila = setInterval(() => {
        if (Date.now() - ultimo < ESPERA) return;
        clearInterval(vigila);
        rechazar(new Error('MarginEdge did not answer for ' + Math.round(ESPERA / 1000) + ' s · stopped waiting, try again'));
      }, Math.min(1000, Math.max(50, ESPERA / 4)));
    });

    try {
      let r;
      try { r = await Promise.race([C.buscarFacturas(avanceVivo), silencio]); }
      finally { clearInterval(vigila); }
      const falta = MINIMO_MS - (Date.now() - t0);
      if (falta > 0) await new Promise(res => setTimeout(res, falta));

      // ── Decir SIEMPRE qué pasó ──────────────────────────────────
      //
      // "Nada nuevo" es un resultado, no un fallo, y hay que decirlo:
      // sin eso, un sync correcto sobre un día sin entregas se lee
      // como un botón roto.
      const n = (r && r.lineas) || 0;
      avisar(n
        ? n + (n === 1 ? ' new line' : ' new lines') + ' from MarginEdge'
        : 'Already up to date · nothing new');

      if (n) {
        // Sólo se relee si entró algo: el resumen está cacheado
        // contra el arranque del ciclo y releer por releer son cuatro
        // consultas de más.
        _entregasDe = '';
        _entregas = null;
        // Facturas nuevas pueden traer precios nuevos: la cuenta que
        // se enseña en la tarjeta deja de valer.
        _preciosLeidos = false;
        parar();
        refresh();
        return;
      }

      // Nada nuevo, pero SÍ se habló con MarginEdge. El pie dice
      // cuándo fue eso, así que tiene que moverse aunque el resumen
      // no cambie — si no, sincronizas y sigue diciendo "synced 3 h
      // ago", que es el mismo engaño de antes al revés.
      //
      // Se toca sólo esa marca y no se tira el resumen entero: las
      // cuatro consultas que cuesta releerlo no aportan nada cuando
      // no entró ni una línea.
      if (_entregas) _entregas.revisado = Date.now();
      parar();
      refresh();
    } catch (e) {
      devolverPie();
      _errorSync = String(e && e.message || e);
      parar();
      avisar(_errorSync);
    }
  }

  // La tarjeta de versión nueva salió del carrusel (Axel, 2026-11-17:
  // "eliminemos la tarjeta de update del carrusel, sólo conservemos los
  // datos de la versión y todo como está en More"). Actualizar vive en
  // More (version-center.js, "Update now").
  function tarjetas() {
    // ── La carga va AQUÍ, no dentro de una tarjeta ──────────────────
    //
    // Estaba dentro de la rama "ciclo cerrado" de la tarjeta del
    // ciclo. Con la locación contando, o sin conteo cargado, esa rama
    // no se ejecuta: los datos de MarginEdge no se pedían nunca y su
    // tarjeta no aparecía — sin error, sin hueco, sin pista.
    //
    // Que la tarjeta de MarginEdge dependa del estado del conteo no
    // tiene ningún sentido: son dos cosas distintas.
    const W = window.BarStockWeeklyCycle;
    // Con el ciclo aún leyéndose no se piden: la primera lectura salía con
    // otra ventana y, al leerse el ciclo, se repetía con otro número
    // ("17 to fix" y luego "11 to fix", Axel, 2026-11-22, en vídeo).
    if (W && W.estado && W.estado() === 'loading') esperarCiclo();
    else cargarEntregas((W && W.resetAt && W.resetAt()) || '');
    cargarPrecios();

    // `ciclo` marca la tarjeta (data-kind="cycle"): sus botones empiezan,
    // siguen o tiran un conteo, y el bartender invitado no los ve
    // (mobile-app.css, html.bs-guest). Por color no se distingue: el rojo
    // y el azul los usan también tarjetas que sólo enseñan.
    const t = [Object.assign(tarjetaCiclo(), { ciclo: true })];

    // Con Orders apagado en la locación (orders-switch.js) no hay tarjeta
    // de órdenes ni de "up to date", ni botón To buy.
    const OSw = window.BarStockOrdersSwitch;
    if (OSw) OSw.cargar();

    // 3 · Ordenes sin colocar, TODAS.
    if (!sinOrders() && typeof window.getActiveVendors === 'function' &&
        typeof window.getOrderRowsForVendor === 'function' &&
        typeof window.computeOrderSubtotal === 'function') {
      const v = [];
      let total = 0, botellas = 0, lineas = 0, conPrecio = 0;
      for (const nombre of window.getActiveVendors()) {
        if (nombre === 'UNKNOWN') continue;
        const filas = window.getOrderRowsForVendor(nombre);
        if (!filas.length) continue;
        const sub = window.computeOrderSubtotal(filas);
        const btl = filas.reduce((s, r) => s + cuantas(r), 0);
        total += sub;
        botellas += btl;
        lineas += filas.length;
        conPrecio += filas.filter(r => Number(r.value) > 0).length;
        v.push({ nombre, sub, filas, btl });
      }

      if (v.length) {
        // Por botellas y no por dinero: con 47 artículos sin precio, el
        // orden por importe pondría arriba al proveedor más barato que
        // encima tiene precios, y abajo el pedido grande sin ellos.
        v.sort((a, b) => b.btl - a.btl);
        t.push(Object.assign(tarjetaOrdenes(v, { total, botellas, lineas, conPrecio }), { fase: 'ordenes' }));
      } else {
        // ── Y cuando ya no queda ninguna ─────────────────────────────
        //
        // La tarjeta desaparecía, y desaparecer no dice nada: no se
        // distingue de "nunca hubo órdenes". Colocarlas todas es el
        // final de la semana de trabajo y merece decirse.
        //
        // state.placedOrders se reconstruye desde el historial EN LA
        // NUBE contra la fecha del ciclo, así que el teléfono se
        // entera de una orden colocada en el escritorio.
        const puestos = colocados();
        if (puestos.length) {
          const sem = semanaLlegadas();
          t.push(Object.assign({
            // Azul: esta tarjeta es de ÓRDENES y sustituye a la de
            // "Orders waiting" cuando no queda ninguna. Que cambie de
            // familia al quedarse vacía haría pensar que es otra cosa.
            tono: 'blue',
            // El escritorio pone cada tarjeta en su sitio por su tipo.
            fase: 'puestas',
            k: 'Orders placed',
            tt: 'You are up to date',
            sub: 'Nothing waiting. New lines show up when a count drops something below par.',
            icoR: 'circle-check',
            vs: puestos.length + (puestos.length === 1 ? ' vendor' : ' vendors'),
            amt: '',
            btn: 'See orders',
            go: () => { if (window.BarStockMobile) window.BarStockMobile.ir('orders'); },
            // Las órdenes del ciclo, para el escritorio (ordenesDelCiclo).
            ordenes: ordenesDelCiclo()
          }, sem ? { libre: sem, kr: 'all sent', vs: '' } : {}));
        }
      }
    }

    // 4 · Se acaba antes que lo demas.
    //
    // ── Con Toast, por su día (Axel, 2026-11-11, opción A) ─────────
    //
    // Lo que Toast vende entra por el día en que se acaba según
    // run-out.js —el LIVE de hoy menos lo que se suele gastar cada día
    // de la semana—, el mismo "Out Thu" que Inventory y la ficha. Sólo
    // lo de los próximos siete días, el que se acaba antes primero:
    // antes se ordenaba por botellas a la semana porque con los días de
    // Pour·IQ todo salía en "0 days" y no se distinguía nada; el día de
    // Toast sí distingue.
    //
    // Lo que Toast no vende (la cerveza) sigue con Pour·IQ, pero sobre
    // el número que enseña Inventory (el LIVE si se movió): dos
    // pantallas con dos existencias distintas del mismo producto es lo
    // que Axel vio con St Elder.
    //
    // La lista vive en running-out.js: "See them" abre Inventory
    // filtrado a ESTOS productos, y si cada uno la calculara por su
    // lado, la tarjeta y la lista dejarían de decir lo mismo.
    const RO = window.BarStockRunningOut;
    const pronto = RO ? RO.lista() : [];
    // Lo que hay por comprar. La primera vez se lee; después la lista
    // avisa sola (toBuyCounted, abajo) y el Home se repinta.
    const TBy = window.BarStockMobileToBuy;
    const nBuy = TBy && TBy.cuantos ? TBy.cuantos() : null;
    if (TBy && nBuy === null && TBy.cargar) TBy.cargar();

    if (pronto.length) {
      // Ya viene ordenada: lo que está fuera, después el que se acaba
      // antes y, a igual día, el que más se mueve.
      const fuera = pronto.filter(x => x.fuera).length;
      // TRES, los que caben en el cuerpo de la plantilla: la altura de
      // las tarjetas está fija en el CSS.
      const CUANTAS = 3;
      const resto = pronto.length - Math.min(CUANTAS, pronto.length);
      // El día de la semana dentro de k días, en Nueva York.
      const dia = (k) => fechaFmt('en-US', { timeZone: 'America/New_York', weekday: 'short' })
        .format(new Date(Date.now() + k * 864e5));
      const urgentes = pronto.filter(x => x.dias <= 2).length;
      const ultimo = Math.max(...pronto.map(x => x.dias));
      const n = pronto.length;

      // ── Las botellas (Axel, 2026-11-21, lámina R2) ────────────────
      // Cada producto con su silueta (la del conteo: formaDe), llena
      // contra su par, con el día en que se acaba y su nombre. Lo que
      // dice cada una sale de la misma lista de siempre (pronto).
      const HC = window.BarStockHomeCartas;
      const BP = window.BarStockBottleProfiles;
      const LCh = window.BarStockLiveCache;
      const libreAgota = HC && BP && BP.formaDe ? HC.botellas(pronto.slice(0, 4).map(x => {
        const par = Number(x.r && x.r.suggested) || 0;
        const hay = LCh && LCh.cuanto ? LCh.cuanto(x.r) : (Number(x.r && x.r.onHand) || 0);
        return {
          forma: BP.formaDe(x.r),
          lleno: par > 0 ? hay / par : 0,
          // "Out now" → "Now": el día solo, en mayúsculas pequeñas.
          dia: String((x.out && x.out.txt) || '').replace(/^Out\s+/i, '').replace(/^./, m => m.toUpperCase()),
          nombre: x.item
        };
      })) : '';

      t.push({
        fase: 'agota',
        tono: 'red',
        libre: libreAgota,
        kr: n + ' before Sun',
        // La marca "● Live", como en todas partes, sólo con algo vendido
        // o llegado detrás. Iba ANTES del título; con el título grande
        // (Axel, 2026-12-02, G3) va a la DERECHA, en el renglón de la
        // cuenta: Live habla de los números, no del título.
        live: pronto.some(x => x.vivo),
        // La tinta que se acaba es SÓLO de esta tarjeta (Axel: "esa sólo
        // aplica para esta tarjeta").
        tinta: true,
        k: 'Running out first',
        // El titular es el número que exige algo hoy.
        tt: fuera
          ? fuera + (fuera === 1 ? ' is out right now' : ' are out right now')
          : n + (n === 1 ? ' runs out this week' : ' run out this week'),
        // Nombres enteros: los corta el ancho, con puntos suspensivos.
        filas: pronto.slice(0, CUANTAS).map(x => ({ n: x.item, out: x.out, v: '' })),
        mas: '',
        // La esquina: lo que se acaba en dos días o menos, que es lo que
        // no espera al siguiente pedido. Si no hay, el total.
        amt: String(fuera || urgentes || n),
        amtPie: fuera ? 'out now' : urgentes ? 'by ' + dia(2) : 'this week',
        // Con las botellas caben cuatro, y el total ya va arriba a la
        // derecha: el pie sólo dice lo que no se dibujó (la lámina lo deja
        // vacío si caben todas). Sin ellas, la plantilla de tres.
        vs: (libreAgota ? n > 4 : resto)
          ? 'and ' + (libreAgota ? n - 4 : resto) + ' more ' + (ultimo === 0 ? 'today' : ultimo < 7 ? 'by ' + dia(ultimo) : 'this week')
          : libreAgota ? '' : n + ' this week',
        btn: 'See them',
        // ── "To buy · N" (Axel, 2026-11-15, opción 1 con el botón
        // blanco, B) ────────────────────────────────────────────────
        // Lo que hay en la lista de compras, al lado de "See them", y
        // SÓLO si hay algo: lleva a la pestaña To buy de Orders. Blanco
        // para que se vea sin competir con el rojo de "See them". La
        // cifra es la de mobile-to-buy.js, la misma de la pestaña.
        btn2: nBuy > 0 && !sinOrders() ? 'To buy · ' + nBuy : '',
        btn2Tono: 'blanco',
        go2: () => {
          const O = window.BarStockMobileOrders;
          if (O && O.abrirSeccion) O.abrirSeccion('buy');
        },
        // A la pantalla de revisión (Axel, 2026-11-14, lámina B): los
        // mismos productos y en el mismo orden (running-out.js), cada uno
        // con "Add to list" e "I have enough". Antes abría Inventory
        // filtrado (2026-11-11, opción B), que sigue siendo el plan B si
        // la revisión no está cargada.
        go: () => {
          const P = window.BarStockRunningOutReview;
          if (P && P.abrir) { P.abrir(); return; }
          const I = window.BarStockMobileInventory;
          if (I && I.abrirCon) I.abrirCon('agota');
          else if (window.BarStockMobile) window.BarStockMobile.ir('inventory');
        }
      });
    }

    // 5 · Los eventos de la semana (Axel, 2026-11-29, lámina "Events ·
    //     where they show", 1C) ──────────────────────────────────────
    // Los DEFINITE con bar de los próximos 7 días (eventos-pedido.js,
    // de TripleSeat), cada uno con su paquete e invitados, y "What to
    // order extra · N": los productos que esos eventos piden por ENCIMA
    // de una semana típica de eventos, la que la orden normal ya lleva.
    // Lleva a Orders, donde cada proveedor tiene su bloque con lo suyo
    // (en la ventana de SU orden, por eso allí puede cambiar la cuenta).
    // Sólo del teléfono: el Home del escritorio tiene sus sitios fijos y
    // ésta no tiene uno (desk-home la deja fuera, soloTelefono).
    const te = tarjetaEventos();
    if (te) t.push(te);

    // ── La que importa va primera ────────────────────────────────
    //
    // Con un conteo a medias, su tarjeta se pone delante de la
    // bienvenida. Antes se dejaba en su sitio y se desplazaba el
    // carril hasta ella, lo cual dependía de medir anchos que al
    // pintar todavía no existen y de distinguir "entrar" de
    // "refrescar". Cambiar el ORDEN no depende de nada: la primera
    // tarjeta es la primera y ya está.
    // ── La semana manda el orden (Axel, 2026-11-13) ──────────────────
    //
    // Domingo desde las 4 PM hasta cerrar el conteo, el ciclo; cerrado,
    // las órdenes; colocadas, Running out el resto de la semana. La
    // regla y sus casos viven en home-orden.js. Las demás siguen detrás
    // en su orden de siempre.
    const HO = window.BarStockHomeOrden;
    if (HO && HO.primera) {
      const quiere = HO.primera({
        ahora: Date.now(),
        resetAt: W && W.resetAt ? W.resetAt() : null,
        hayOrdenes: t.some(c => c && c.fase === 'ordenes'),
        hayAgota: t.some(c => c && c.fase === 'agota')
      });
      const i = quiere === 'ciclo' ? t.findIndex(c => c && c.ciclo) : t.findIndex(c => c && c.fase === quiere);
      if (i > 0) t.unshift(t.splice(i, 1)[0]);
    }

    const iFoco = t.findIndex(c => c && c.foco);
    if (iFoco > 0) t.unshift(t.splice(iFoco, 1)[0]);

    // Groceries (groceries.js; Axel, 2027-01-01): al fondo, y segunda
    // sólo los domingos desde las 4 PM. Va después de ordenar las del bar
    // para no moverlas: "respeta jerarquía actual".
    const GR = window.BarStockMobileGroceries;
    // Con HouStock estrenado en este teléfono, vive allí (lado.js).
    const tg = GR && GR.tarjeta(), LA = window.BarStockLado;
    if (tg && (!LA || LA.enElBar(tg))) window.BarStockGroceries.colocar(t, tg, { contado: tg.contado });

    // Un transfer que otra locación espera que confirmes va delante de
    // todo (Axel, 2026-11-18, lámina C: "imposible de pasar por alto").
    // Lo lee transfer-confirm.js; al llegar algo, repinta (alCambiar).
    const TC = window.BarStockTransferConfirm;
    if (TC) {
      TC.cargar();
      const ct = TC.tarjeta();
      if (ct) t.unshift(ct);
    }

    // Ya no hay tarjeta de "All clear": la del ciclo está siempre, y
    // cuando no hay nada pendiente ella misma es el "todo en orden"
    // —dice desde cuándo está abierto y cuántos artículos se contaron—.
    // Una tarjeta que sólo sirve para decir que no hay tarjetas era un
    // hueco ocupado.

    return t;
  }

  // Lo leído de TripleSeat, una vez cada 15 minutos (eventos-pedido
  // también lo guarda): al llegar, se repinta.
  let _evHome = null, _evHomeT = 0, _evHomePidiendo = false;
  function cargarEventosHome() {
    const EP = window.BarStockEventosPedido;
    if (!EP || _evHomePidiendo || (_evHome && Date.now() - _evHomeT < 15 * 60 * 1000)) return;
    _evHomePidiendo = true;
    EP.proximos({ dias: 8 }).then(r => { _evHome = r; _evHomeT = Date.now(); _evHomePidiendo = false; refresh(); avisarOyentes(); })
      .catch(() => { _evHomePidiendo = false; });
  }
  // La semana de eventos, UNA cuenta para la tarjeta del teléfono y la del
  // Home del escritorio (desk-home, por datos().tripleseat): los DEFINITE
  // con bar de ESTA semana (de hoy al domingo del ciclo,
  // eventos-pedido.semana: los próximos 7 días traían el martes de la
  // semana siguiente), sus invitados y cuántos productos piden
  // de más. estado: 'sinModulo', 'cargando', 'sinLocacion' (Harvest),
  // 'error' (con lo que contestó TripleSeat) o 'listo'.
  function semanaEventos() {
    const EP = window.BarStockEventosPedido;
    if (!EP) return { estado: 'sinModulo' };
    cargarEventosHome();
    if (!_evHome) return { estado: 'cargando' };
    if (_evHome.estado === 'sinLocacion') return { estado: 'sinLocacion' };
    if (_evHome.estado !== 'listo') return { estado: 'error', error: _evHome.error || 'TripleSeat did not answer.' };
    const { desde, hasta } = EP.semana(0);
    const evs = (_evHome.eventos || []).filter(e => e.dia >= desde && e.dia < hasta);
    const inv = evs.reduce((s, e) => s + (Number(e.invitados) || 0), 0);
    const x = evs.length ? EP.extra({ locacion: _evHome.locacion, desde, hasta, eventos: evs }) : { estado: 'listo', productos: [] };
    // "Order extra" lleva a Orders: sin órdenes, los eventos se ven y ya.
    const nExtra = x.estado === 'listo' && !sinOrders() ? x.productos.filter(p => Math.round(p.extra) >= 1).length : 0;
    // sinMedir: con alguno, no se sabe si la orden de siempre los cubre.
    return { estado: 'listo', eventos: evs, invitados: inv, nExtra, medido: x.estado === 'listo' && !sinOrders() && !(x.sinMedir || []).length, locacion: _evHome.locacion, desde, hasta, sinLeer: EP.sinLeer(_evHome, desde, hasta) };
  }

  function tarjetaEventos() {
    const EP = window.BarStockEventosPedido, HC = window.BarStockHomeCartas;
    if (!EP || !HC || !HC.eventos) return null;
    const S = semanaEventos();
    if (S.estado !== 'listo' || !S.eventos.length) return null;
    const evs = S.eventos, inv = S.invitados;
    const DS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const diaTxt = (d) => DS[new Date(d + 'T12:00:00Z').getUTCDay()] + ' ' + Number(d.slice(8));
    const filas = evs.map(e => {
      const nombre = e.paquete ? e.paquete.nombre : '';
      return { dia: diaTxt(e.dia), clave: e.paquete ? e.paquete.clave : '', inv: Number(e.invitados) || 0,
        pk: e.paquete ? EP.corto(nombre) : 'Bar ?', resto: !e.paquete ? 'not recognized' : EP.sinNumero(S.locacion, e) ? 'no numbers yet' : /open bar$/i.test(nombre) ? 'open bar' : 'bar' };
    });
    const nExtra = S.nExtra;
    const mas = filas.length - 3;
    // Un aviso que cae fuera de las tres filas se dice abajo.
    const masSin = evs.slice(3).filter(e => EP.sinNumero(S.locacion, e)).length;
    return {
      fase: 'eventos',
      soloTelefono: true,
      tono: 'violet',
      // TripleSeat, con su logo (Axel, 2026-11-29: "llamémoslo tripleseat,
      // no events"); el de fondo oscuro, como el de Toast en su tarjeta.
      kHtml: true,
      k: '<img class="m-hero-tslogo" src="assets/brands/tripleseat.png" width="800" height="200" alt="TripleSeat"> This week',
      kr: diaTxt(evs[0].dia).slice(0, 3) + (evs.length > 1 && evs[evs.length - 1].dia !== evs[0].dia ? '–' + diaTxt(evs[evs.length - 1].dia).slice(0, 3) : ''),
      libre: HC.eventos({ titulo: evs.length + (evs.length === 1 ? ' event' : ' events'), sub: '· ' + inv + ' guests', filas }),
      vs: mas > 0 ? 'and ' + mas + ' more' + (masSin ? ', ' + masSin + ' with no numbers yet' : '') : nExtra ? '' : S.medido ? 'Covered by the usual order' : '',
      // "See events" abre la semana en una pantalla (mobile-tripleseat.js,
      // lámina "Events · the week on one screen", B + C); lo de más sigue
      // llevando a Orders, en blanco.
      btn: 'See events',
      go: () => { const T = window.BarStockMobileTripleSeat; if (T && T.abrir) T.abrir(); },
      btn2: nExtra ? 'Order extra · ' + nExtra : '',
      btn2Tono: 'blanco',
      go2: () => { if (window.BarStockMobile) window.BarStockMobile.ir('orders'); }
    };
  }

  // La fila de abajo (el pie y los botones), la misma para todas: la
  // usan la plantilla de siempre y la libre.
  function acciones(c, i) {
    return `
        <div class="m-hero-acts">
          ${c.vs ? `<span class="m-hero-vs">${esc(c.vs)}</span>` : ''}
          ${c.btn ? `<button type="button" class="m-hero-b${c.btnTono ? ' m-hero-b-' + esc(c.btnTono) : ''}"
                             data-go="${i}">${esc(c.btn)}</button>` : ''}
          ${c.btn2 ? `<button type="button" class="m-hero-b2${c.btn2Tono ? ' m-hero-b2-' + esc(c.btn2Tono) : ''}" data-go2="${i}">${esc(c.btn2)}</button>` : ''}
          <!-- El tercero. Va con data-gob3 y no con data-go3 porque
               ese ultimo ya es el del boton de icono de mas abajo. -->
          ${c.btn3 ? `<button type="button" class="m-hero-b2" data-gob3="${i}">${esc(c.btn3)}</button>` : ''}
          ${c.ico ? `<button type="button" class="m-hero-x" data-go3="${i}"
                             aria-label="${esc(c.icot || '')}">
                       <i class="ti ti-${esc(c.ico)}" aria-hidden="true"></i>
                     </button>` : ''}
        </div>`;
  }

  // ── El título de cada tarjeta del carrusel ─────────────────────────
  //
  // Axel, 2026-12-02 (lámina "the whole carousel in the new style", A):
  // el título es un PÓSTER, letra condensada en mayúsculas y grande, en
  // su propio renglón; debajo, a la izquierda, su cuenta (`kr`) y, a la
  // derecha, "● Live" donde lo hay. Una sola función para las dos
  // formas de tarjeta (libre y plantilla): eran dos copias del mismo
  // renglón, y la de la plantilla no llevaba `kr`.
  function cabeza(c) {
    const titulo = c.kHtml ? c.k : esc(c.k);
    const live = c.live ? '<span class="m-live m-hero-lv"><i></i>Live</span>' : '';
    const kr = c.kr ? `<span class="m-hero-kr">${esc(c.kr)}</span>` : '';
    return `<div class="m-hero-k m-hero-kl"><span class="m-hero-kt${c.tinta ? ' m-hero-tinta' : ''}">${titulo}</span>${kr || live ? `<span class="m-hero-ks">${kr}${live}</span>` : ''}</div>`;
  }

  function pintarTarjeta(c, i) {
    // ── Libre: el cuerpo lo dibuja la tarjeta (home-cartas.js) ───────
    //
    // Axel, 2026-11-21 ("una tarjeta para cada tarea"): las que traen
    // `libre` ya no pasan por título + tres renglones + cifra; dibujan
    // lo suyo. El encabezado (con su texto a la derecha, `kr`) y la fila
    // de botones son los de siempre, y el cuerpo mide lo mismo que el
    // título y los tres renglones de la plantilla (.m-hero-libre-c):
    // todas las tarjetas del carril siguen igual de altas.
    if (c.libre) {
      return `
      <article class="m-hero m-hero-${c.tono} m-hero-libre" data-hero="${i}"${c.ciclo ? ' data-kind="cycle"' : ''}>
        ${cabeza(c)}
        <div class="m-hero-libre-c">${c.libre}</div>
        ${acciones(c, i)}
      </article>`;
    }
    return `
      <article class="m-hero m-hero-${c.tono}" data-hero="${i}"${c.ciclo ? ' data-kind="cycle"' : ''}>
        <!-- Arriba el texto y la cifra, en dos columnas. Abajo, una
             fila entera para la pie de página y los botones.
             Antes todo colgaba de la columna izquierda, así que los
             botones se alineaban al borde de ESA columna y les
             faltaban los 82px de la de cifras para llegar al borde de
             la tarjeta. -->
        <!-- El título póster va a lo ancho, ENCIMA de las dos columnas:
             dentro de la del texto, la cifra de la derecha lo cortaba. -->
        ${cabeza(c)}
        <div class="m-hero-top">
          <!-- El texto crece y empuja la fila de abajo al suelo de la
               tarjeta. Sin esto los botones se pegaban al final del
               texto, y como cada tarjeta tiene un número distinto de
               líneas, quedaban a alturas distintas y se veía al
               deslizar. -->
          <div class="m-hero-txt">
            <div class="m-hero-t">${esc(c.tt)}${c.ttU ? ` <small class="m-hero-tu">${esc(c.ttU)}</small>` : ''}</div>
            ${c.tramos !== undefined
              ? `<div class="m-tramos" aria-hidden="true">${
                  Array.from({ length: 10 }, (_, k) => `<i${k < c.tramos ? ' class="on"' : ''}></i>`).join('')
                }<b></b></div>`
              : c.barra !== undefined ? `<div class="m-prog"><i style="width:${c.barra}%"></i></div>` : ''}

            <!-- ── El cuerpo, con altura fija ────────────────────────
                 Tres renglones del mismo alto, se llenen o no. Antes
                 cada tipo de contenido traía su propio alto de fila
                 —la línea de tiempo uno, las filas de una orden otro,
                 y el índice de proveedores el doble por la barra de
                 progreso— así que cada tarjeta medía distinto.

                 El carril estira todas a la más alta, de modo que la
                 tarjeta de cuatro proveedores agrandaba el Home
                 entero. Fijando el alto AQUÍ, en un solo sitio, da
                 igual qué meta cada tarjeta: ninguna puede crecer.

                 Lo que no entra se cuenta en el pie ("and N more"). -->
            <div class="m-hero-cuerpo${c.sub || c.lista ? ' es-prosa' : ''}">
            ${c.sub ? `<div class="m-hero-s">${esc(c.sub)}</div>` : ''}
            ${c.lista ? `<div class="m-hero-list">${c.lista.map(x => '<span>' + x + '</span>').join('')}</div>` : ''}
            <!-- La línea de tiempo del ciclo. El texto lleva <em> para
                 destacar la cifra y lo arma esta misma página con
                 números, nunca con nombres que vengan de fuera: por eso
                 va sin escapar. Si algún día entra un proveedor ahí,
                 tiene que pasar por esc(). -->
            ${c.linea ? `<ul class="m-hero-tl">${c.linea.map(x =>
              `<li${x.hoy ? ' class="is-hoy' + (x.alerta ? ' is-alerta' : '') + '"' : ''}>
                 <u>${esc(x.d)}</u><p>${x.t}</p>
               </li>`).join('')}</ul>` : ''}

            <!-- Las líneas de una orden y el índice de proveedores
                 salen de la columna de la cifra y acaban en el mismo
                 borde que los botones del pie: esa columna reserva 80px
                 en TODA la altura, y ahí abajo no hay nada. -->
            <!-- Izquierda y derecha, siempre. La izquierda crece y se
                 recorta con puntos suspensivos; la derecha se pega al
                 borde de la tarjeta y NUNCA encoge.

                 Antes todo iba en una sola fila flex y un nombre como
                 "Chateau Lassegue Les Cadrans De Lassegue Grand Cru
                 2020" empujaba el precio fuera de la tarjeta. -->
            ${c.filas ? `<div class="m-hero-ln">${c.filas.map(x =>
              `<div class="m-hln">
                 <span class="izq">
                   ${x.q ? `<span class="q">${esc(x.q)}</span>` : ''}
                   <span class="n">${esc(x.n)}</span>
                 </span>
                 <span class="der">
                   ${x.tag ? `<span class="tag">${esc(x.tag)}</span>` : ''}
                   ${x.out ? `<span class="m-out m-out-${esc(x.out.tono)}">${esc(x.out.txt)}</span>` : ''}
                   ${x.v ? `<span class="v">${esc(x.v)}</span>` : ''}
                 </span>
               </div>`).join('')}</div>` : ''}

            <!-- Un proveedor ocupa UN renglón, igual que un producto.
                 Antes llevaba una barra de progreso debajo del nombre
                 y un chevron redondo de 30px, así que cada fila valía
                 por dos y tres proveedores no cabían en ninguna
                 altura razonable.

                 La barra comparaba a los proveedores entre sí, y eso
                 no es una carrera: que LOOP tenga 96 líneas y Wine
                 Merchant 12 no dice nada que no diga ya el número. -->
            ${c.prov ? `<div class="m-hero-pv">${c.prov.map((x, k) =>
              `<button type="button" class="m-hpv" data-pv="${i}-${k}">
                 <span class="izq"><span class="nm">${esc(x.nombre)}</span></span>
                 <span class="der"><span class="d">${esc(x.d)}</span>
                   <i class="ti ti-chevron-right chev" aria-hidden="true"></i></span>
               </button>`).join('')}</div>` : ''}
            </div>

            ${c.mas ? `<div class="m-hero-mas">${esc(c.mas)}</div>` : ''}
          </div>
          <div class="m-hero-r">
            ${c.icoR
              ? `<i class="ti ti-${esc(c.icoR)} m-hero-ir" aria-hidden="true"></i>`
              : (c.amt
                  ? `<div class="m-hero-amt">${esc(c.amt)}${
                      c.amtPie ? `<small>${esc(c.amtPie)}</small>` : ''}</div>`
                  : '')}
          </div>
        </div>

        ${acciones(c, i)}
      </article>`;
  }

  // ── Top movers ───────────────────────────────────────────────────────

  // Cinco y no tres. Tres eran los que cabían con el formato viejo, no
  // los que hacen falta: de 270 productos, tres es una anécdota.
  const CUANTOS_MOVERS = 5;

  // Los que más se mueven, en botellas a la semana o en dinero a la
  // semana (a tu precio). `usual` es su histórico plano, el mismo número
  // contra el que se mide la tendencia: la raya punteada de la barra.
  // Sin historia suficiente no hay raya ni tendencia (tendencia null).
  function movers(vista) {
    const din = vista === 'dinero';
    return conPar()
      .map(({ r, p }) => {
        const precio = Number(r.value) || 0;
        const k = din ? precio : 1;
        const pct = tendencia(p);
        const antes = Number(p.avgHistorical) || 0;
        return {
          item: r.item,
          vendor: r.vendor,
          valor: (Number(p.avgUsed) || 0) * k,
          usual: pct === null ? null : antes * k,
          // La tendencia contra su PROPIA historia: que un producto se
          // mueva mucho no es noticia si siempre se movió mucho.
          pct
        };
      })
      .filter(x => x.valor > 0)
      .sort((a, b) => b.valor - a.valor)
      .slice(0, CUANTOS_MOVERS);
  }

  // null = no se sabe todavía. Con menos de SEMANAS_MIN de historia el
  // ponderado y el plano son casi el mismo número, y decir "subió un
  // 4%" ahí sería ruido con aspecto de dato.
  function tendencia(p) {
    if (!p || (p.normalWeeks || 0) < SEMANAS_MIN) return null;
    const hoy_ = Number(p.avgUsed) || 0;
    const antes = Number(p.avgHistorical) || 0;
    if (antes <= 0.2) return null;
    const d = Math.round((hoy_ / antes - 1) * 100);
    return Math.abs(d) < 8 ? 0 : d;   // por debajo de 8% es la misma semana
  }



  // ── Qué cambió ───────────────────────────────────────────────────────
  //
  // El ponderado contra el histórico plano. Los dos los calcula
  // par-intelligence desde que el promedio del par pasó a ser ponderado:
  // esta pantalla sólo los compara.
  function cambios() {
    const arriba = [], abajo = [];
    for (const { r, p } of conPar()) {
      if ((p.normalWeeks || 0) < SEMANAS_MIN) continue;
      const hoy_ = Number(p.avgUsed) || 0;
      const antes = Number(p.avgHistorical) || 0;
      if (antes <= 0.2 && hoy_ <= 0.2) continue;   // ruido, no cambio

      if (antes > 0.2 && hoy_ >= antes * 1.5) {
        const x = hoy_ / antes;
        arriba.push({ item: r.item, hoy: hoy_, antes, orden: x });
      } else if (antes > 0.5 && hoy_ <= antes * 0.4) {
        abajo.push({ item: r.item, hoy: hoy_, antes, orden: antes - hoy_ });
      }
    }
    arriba.sort((a, b) => b.orden - a.orden);
    abajo.sort((a, b) => b.orden - a.orden);
    return { arriba, abajo };
  }

  // ── Dinero ───────────────────────────────────────────────────────────

  function gasto() {
    const S = window.BarStockSpend;
    if (!S || typeof S.compute !== 'function') return null;
    try {
      const d = S.compute();
      if (!d || !d.now) return null;
      // Las dos semanas en cero es la firma de "todavia no se", no de
      // "no gastaste nada".
      if (!d.now.total && !d.prev.total) return null;
      return { total: d.now.total, delta: d.totalDelta };
    } catch (e) { return null; }
  }

  // ── Lo que hay en el estante, en dinero ──────────────────────────────
  //
  // Es `on hand × precio`, y `on hand` es lo que alguien conto. Entre
  // un conteo y el siguiente ese numero no se mueve: ni `Received` ni
  // una factura lo tocan, A PROPOSITO. `on_hand` es el ancla de toda la
  // matematica de consumo —inicio + entradas − final = usado— y si una
  // factura lo subiera, Pour·IQ calcularia los pares con basura.
  //
  // Pero el dinero del estante SI tiene que moverse. Llega una factura
  // de $2,000 y las botellas estan ahi: decir que hay $9,990 cuando
  // hay $12,030 es mirar una foto vieja.
  //
  // Asi que se suma aparte. `_entregas.dinero` lo da el modulo de
  // facturas, que es el dueño de esa pregunta: solo el ciclo abierto,
  // solo proveedores de bebida, y suma `line_price` —sin impuesto ni
  // depositos—, que es lo unico comparable con el valor del catalogo.
  // Calcularlo aqui por mi cuenta seria el fallo que mas veces ha
  // mordido este proyecto, y en esta misma tarjeta ya mordio una vez.
  //
  // Lo que este numero NO es: lo que hay AHORA. Nadie resta lo que se
  // sirve. Es el techo —lo que se pago y deberia estar ahi— y por eso
  // el desglose va debajo en vez de un solo numero sin explicar.
  function estante() {
    const V = window.BarStockInventoryValue;
    if (!V || typeof V.compute !== 'function') return null;
    try {
      const d = V.compute();
      if (!d || !d.items) return null;
      if (!d.total && d.noPrice >= d.items) return null;
      // `d.llegado` lo guarda inventory-value, no se calcula aqui: el
      // panel del escritorio lee el mismo numero y los dos tienen que
      // decir lo mismo del mismo estante.
      // ── Con LIVE: LIVE × precio (Axel, 2026-11-11) ──────────────
      //
      // Lo contado más lo que llegó menos lo vendido en Toast, al
      // precio de cada producto. Lo suma live-cache, partiendo del
      // mismo contado que inventory-value, para que la cuenta del
      // aviso cuadre con lo que el Home decía antes. Sin LIVE (conteo
      // activo, nada movido), lo de antes: contado + facturado.
      const LC = window.BarStockLiveCache;
      // Hasta que el LIVE conteste la primera vez, nada: la cuenta de
      // abajo (contado + todo lo facturado, sin restar ventas) es otra, y
      // enseñarla primero hacía saltar la tarjeta entre dos cifras que
      // no se pueden comparar (Axel, 2026-11-22, en vídeo).
      if (LC && LC.listo && !LC.listo()) return null;
      const dl = LC && LC.dinero ? LC.dinero() : null;
      if (dl) {
        return { live: true, total: dl.total, contado: dl.contado, llego: dl.llego,
                 vendido: dl.vendido, conteo: dl.conteo, n: d.items, sin: d.noPrice };
      }
      const llego = Number(d.llegado) || 0;
      return { total: d.total + llego, contado: d.total, llego,
               n: d.items, sin: d.noPrice };
    } catch (e) { return null; }
  }

  // ── Los logos: un solo elemento cada uno ──────────────────────────────
  //
  // Axel, 2026-11-18, en dos vídeos: al entrar a la app los logos de
  // MarginEdge y Toast parpadeaban. Con el hueco reservado ya no saltaba
  // nada, pero cada vez que su tarjeta se reescribía el <img> era NUEVO,
  // y en el iPhone uno nuevo tarda unos cuadros en verse aunque el
  // archivo esté en caché. Cada logo se crea una vez, al cargar este
  // archivo (así ya está descodificado al primer pintado), y cada pasada
  // mueve ESE elemento a su sitio en vez de usar el que trae el HTML.
  const _logos = new Map();
  function conservarLogos(caja) {
    caja.querySelectorAll('img[data-logo]').forEach(nuevo => {
      const viejo = _logos.get(nuevo.dataset.logo);
      if (viejo && viejo !== nuevo) nuevo.replaceWith(viejo);
      else if (!viejo) _logos.set(nuevo.dataset.logo, nuevo);
    });
  }
  function prepararLogo(clave, html) {
    if (_logos.has(clave) || typeof document === 'undefined') return;
    // Un <div> suelto del documento, no un <template>: lo de un template
    // es inerte y la imagen no se descargaría hasta insertarla.
    const d = document.createElement('div');
    d.innerHTML = html.trim();
    const img = d.firstElementChild;
    if (!img) return;
    _logos.set(clave, img);
    if (img.decode) img.decode().catch(() => {});
  }
  const LOGO_ME = '<img class="m-cf-logo" data-logo="marginedge" src="assets/brands/marginedge.png?v=1" width="480" height="65" alt="MarginEdge">';
  const LOGO_TOAST = '<img class="m-ts-logo" data-logo="toast" src="assets/brands/toast.png" width="307" height="78" alt="Toast">';
  prepararLogo('marginedge', LOGO_ME);
  prepararLogo('toast', LOGO_TOAST);

  // ── Pintar ───────────────────────────────────────────────────────────

  // ── Un formateador de fechas por forma, no uno por llamada ──────────
  //
  // 2026-12-10. Construir un Intl.DateTimeFormat con zona horaria es de
  // lo más caro que hace el Home, y se construía uno NUEVO en cada
  // llamada: la tarjeta del ciclo pregunta "¿qué día es esto en Nueva
  // York?" por cada orden y cada día. Medido: 429 al arrancar y 188 por
  // cada aviso del inventario (154 y 62 ms con la CPU del teléfono). El
  // formateador no guarda nada de la fecha: se hace una vez por
  // combinación de idioma y opciones y se reutiliza. Lo que devuelve
  // .format() es lo mismo de antes.
  const _fmts = new Map();
  function fechaFmt(loc, o) {
    const k = loc + '|' + JSON.stringify(o || {});
    let f = _fmts.get(k);
    if (!f) { f = new Intl.DateTimeFormat(loc, o); _fmts.set(k, f); }
    return f;
  }

  function render(host) {
    if (!host) return;
    // El LIVE lo lee live-cache una vez para toda la app; si nadie lo
    // pidió aún (el Home es lo primero que se abre), se pide aquí y el
    // Home se repinta al llegar (alCambiar, abajo).
    if (window.BarStockLiveCache) window.BarStockLiveCache.cargar();

    const cards = tarjetas();

    const html = `
      <div class="m-body">
        <div class="m-daterow">
          <span class="m-day">${esc(saludo())}</span>
          ${pildora()}
        </div>

        <!-- El texto se escribe solo (src/buscador-vivo.js, Axel
             2026-12-20): nombres de botella del inventario tras "Do we
             have". El nombre accesible va fijo en aria-label; el que se
             mueve, escondido, o el lector de pantalla lo leería en cada
             letra. -->
        <button type="button" class="m-searchbar m-vidrio m-sb-home" id="mhSearch" aria-label="Search products">
          <i class="ti ti-search" aria-hidden="true"></i>
          <span class="m-sb-t m-sb-vivo" aria-hidden="true">Do we have…</span><i class="m-sb-car" aria-hidden="true"></i>
        </button>
      </div>

      <!-- Las tres cifras (Axel, 2026-11-12, sobre lámina). Van en su
           propio bloque, fuera del que lleva el saludo y la búsqueda:
           band-dock acopla esos dos y nada más, y esto sube con el resto
           del contenido por debajo del desenfoque, como el carrusel. Las
           pinta pintarCifras(), que se vuelve a llamar cuando llegan las
           ventas de Toast o el LIVE sin rehacer el Home. -->
      <div class="m-body"><div class="m-cf" id="mhCifras"></div></div>

      <div class="m-railwrap"><div class="m-rail" id="mhRail">
        ${cards.map(pintarTarjeta).join('')}
      </div></div>
      ${cards.length > 1
        ? `<div class="m-dots" id="mhDots">${cards.map((_, i) =>
            `<i class="${i === 0 ? 'on' : ''}"></i>`).join('')}</div>`
        : ''}

      <div class="m-body">
        <!-- Las secciones: Toast, TripleSeat y MarginEdge (Axel,
             2026-12-01, lámina "one card, three connections"), las tres
             siempre y con UNA tarjeta estándar de alto fijo. Movement y
             Changes (2026-11-12) se esconden: su código sigue, y vuelven
             con window.BarStockHomeViejas. Las pinta pintarSecciones()
             aparte: al cambiar de pestaña o de vista sólo se repinta su
             tarjeta, sin mover el carrusel. -->
        <div class="m-sx" id="mhSecciones">
          <div class="m-sx-tabs" id="mhTabs" role="tablist"></div>
          <div id="mhVentas"></div>
          <div id="mhTrip" hidden></div>
          <div id="mhMe" hidden></div>
          <!-- Costs (Axel, 2026-12-12, opción A): la cuarta pestaña; la
               pinta mobile-costs.js. -->
          <div id="mhCosts" hidden></div>
          <div id="mhMov" hidden></div>
          <div id="mhCamb" hidden></div>
        </div>
      </div>`;

    // Si el armazón sale IGUAL que el que ya está puesto, no se toca la
    // página (2026-12-10). refresh() llega por muchos caminos (el LIVE,
    // Toast, las entregas, los eventos, la firma de vigilar…) y cada uno
    // rehacía el Home entero: medido al arrancar, 16 veces en dos
    // segundos, 10 de ellas con el mismo HTML letra por letra. Reponerlo
    // tiraba el carrusel a su primera tarjeta, y band-dock volvía a medir
    // la pantalla cada vez (25–45 ms con la CPU del teléfono). Los
    // botones de las tarjetas sí se vuelven a atar: llaman a funciones de
    // `cards`, que es una lista nueva en cada vuelta. Y lo que tiene su
    // propio pintado (las cifras, Toast, las pestañas) sigue abajo como
    // siempre: cada uno sabe si cambió.
    if (host._mhHtml === html && host.querySelector('#mhRail') && host.querySelector('#mhSearch')) {
      atarTarjetas(host, cards);
      pintarCifras(host);
      pintarVentas(host);
      pintarSecciones(host);
      return;
    }
    // Las cifras y la tarjeta de Toast se CONSERVAN entre repintados: el
    // Home se rehace entero cada vez que llega algo (el LIVE, Toast, la
    // lista…), y rehacerlas creaba sus logos de nuevo: en el iPhone
    // parpadeaban y la tarjeta saltaba al entrar a la app (Axel,
    // 2026-11-18, en vídeo). Se apartan antes y vuelven a su sitio
    // después; sus pintar*() sólo reescriben si algo cambió.
    const guardadas = ['mhCifras', 'mhVentas', 'mhTrip', 'mhMe', 'mhCosts'].map(id => host.querySelector('#' + id)).filter(Boolean);
    host.innerHTML = html;
    host._mhHtml = html;

    guardadas.forEach(viejo => {
      const nuevo = host.querySelector('#' + viejo.id);
      if (nuevo) nuevo.replaceWith(viejo);
    });

    enganchar(host, cards);
    pintarCifras(host);
    pintarVentas(host);
    pintarSecciones(host);
  }

  // ── Las secciones: Toast · TripleSeat · MarginEdge ────────────────────
  //
  // Axel, 2026-12-01 (lámina "one card, three connections"): las tres
  // conexiones, SIEMPRE, cada una con la tarjeta estándar de alto fijo;
  // sin datos, la tarjeta dice por qué (una pestaña que desaparece no
  // dice si se miró). Movement y Changes (2026-11-12) se esconden sin
  // borrarse ("no elimines el código"): con window.BarStockHomeViejas
  // vuelven detrás de las tres, y sus pruebas las miran así. La elegida
  // se recuerda mientras la app está abierta: al volver al Home sigues
  // donde estabas.
  let _pestana = 'toast', _vistaMov = 'botellas', _vistaCamb = 'arriba';
  // Costs (Axel, 2026-12-12, "agrega una pestaña al lado de Toast,
  // TripleSeat y MarginEdge"): la última semana con sus dos porcentajes y
  // lo que va de esta en dinero. Su tarjeta vive en mobile-costs.js; aquí
  // sólo el sitio. Sin "Money" sale con el candado, como MarginEdge.
  const PESTANAS = { toast: ['Toast', '#mhVentas'], tripleseat: ['TripleSeat', '#mhTrip'], marginedge: ['MarginEdge', '#mhMe'], costs: ['Costs', '#mhCosts'] };
  const VIEJAS = { movement: ['Movement', '#mhMov'], changes: ['Changes', '#mhCamb'] };

  function pintarSecciones(host) {
    const tabs = host && host.querySelector('#mhTabs');
    if (!tabs) return;
    const viejas = !!window.BarStockHomeViejas;
    const todas = Object.assign({}, PESTANAS, VIEJAS);
    const ch = viejas ? cambios() : null;
    const hay = {
      movement: viejas && movers('botellas').length > 0,
      changes: viejas && (ch.arriba.length > 0 || ch.abajo.length > 0)
    };
    // MarginEdge son las facturas: sin "Orders and invoices", fuera.
    const lista = Object.keys(PESTANAS).filter(k => k !== 'marginedge' || veOrdenes())
      .filter(k => k !== 'costs' || !!window.BarStockMobileCosts)
      .concat(Object.keys(VIEJAS).filter(k => hay[k]));
    if (!lista.includes(_pestana)) _pestana = 'toast';
    tabs.innerHTML = lista.map(k => `
      <button type="button" role="tab" class="${k === _pestana ? 'on' : ''}" data-tab="${k}"
              aria-selected="${k === _pestana}">${todas[k][0]}</button>`).join('');
    tabs.querySelectorAll('[data-tab]').forEach(b => {
      b.onclick = () => { _pestana = b.dataset.tab; pintarSecciones(host); };
    });
    Object.keys(todas).forEach(k => { const el = host.querySelector(todas[k][1]); if (el) el.hidden = _pestana !== k; });
    if (viejas) { pintarMovement(host); pintarChanges(host, ch); }
    pintarTrip(host);
    pintarMe(host);
    const MC = window.BarStockMobileCosts;
    if (MC) MC.pintarHome(host.querySelector('#mhCosts'), { activa: _pestana === 'costs', tapa: rotuloTapa() });
  }

  // ── MarginEdge: la tarjeta estándar (2026-12-01) ──────────────────────
  //
  // Las piezas de la de Toast: el logo e Invoices | Vendors; cuándo se
  // sincronizó; el ciclo; lo facturado con cuántas facturas; el dinero
  // de cada día (tocar uno filtra); cuatro facturas con su estado (o el
  // dinero por proveedor) y, al pie, lo que hay que arreglar en ámbar,
  // Sync e Invoices ›. TODO sale de UNA lectura, la de "Spent this cycle"
  // (_entregas, mobile-invoices.resumen): el total, cada factura, los días
  // y los proveedores suman lo mismo. El estado de cada factura (All in,
  // short, No order) es el del correo y de Sent: morning-report.facturas,
  // sobre el reparto de order-receipts; se lee al abrir la pestaña.
  // "Vendors" y no "Categories" (la lámina): casi nada del inventario
  // tiene categoría, y la tarjeta diría "uncategorized" en casi todo.
  // Sin ‹ › en el periodo: las facturas se leen sólo del ciclo abierto, y
  // unas flechas que no llevan a ningún sitio mentirían.
  let _meVista = 'facturas', _meDia = null;
  let _meEstados = null, _meEstadosDe = null, _meEstadosPidiendo = false;
  // Otra clave de logo que la cifra de arriba (data-logo="marginedge"):
  // conservarLogos MUEVE el elemento guardado, y uno solo para las dos se
  // iría de la cifra a la tarjeta.
  const LOGO_ME_TJ = '<img class="m-ts-logo m-tj-melogo" data-logo="marginedge-tj" src="assets/brands/marginedge.png?v=1" width="480" height="65" alt="MarginEdge">';
  const kDinero = (n) => n >= 1000 ? '$' + (Math.round(n / 100) / 10) + 'k' : '$' + Math.round(n);

  function cargarEstadosMe() {
    const MR = window.BarStockMorningReport;
    if (!MR || !MR.facturas || _meEstadosPidiendo || _meEstadosDe === _entregasDe) return;
    _meEstadosPidiendo = true;
    const de = _entregasDe;
    Promise.resolve().then(() => MR.facturas())
      .then(r => { _meEstados = new Map(((r && r.lista) || []).map(f => [String(f.id), f])); })
      .catch(e => { console.warn('[home] estado de las facturas', e); _meEstados = new Map(); })
      .then(() => {
        _meEstadosDe = de; _meEstadosPidiendo = false;
        const host = document.querySelector('.m-screen[data-screen="home"]');
        if (host) pintarMe(host);
      });
  }

  function estadoMe(id) {
    const f = _meEstados && _meEstados.get(String(id));
    if (!f) return null;
    if (f.sinOrden) return { t: 'No order', c: 'no' };
    const cortos = (f.ordenes || []).reduce((t, o) => t + ((o.cortos || []).length), 0);
    if (cortos) return { t: cortos + ' short', c: 'sh' };
    if ((f.ordenes || []).some(o => o.estado === 'over')) return { t: 'More than ordered', c: 'sh' };
    return { t: 'All in', c: 'ok' };
  }

  // ── "Synced", junto al logo de cada tarjeta ────────────────────────
  //
  // Axel, 2026-12-29, lámina "Home más pulido": la línea de estado era un
  // renglón entero en mayúsculas bajo el logo; ahora va a su lado, una
  // palomita verde y cuándo se cargó, y las tres tarjetas ganan ese
  // renglón. Ámbar y con "!" si la carga es vieja, falló o no hubo
  // ninguna: el mismo aviso que daba el punto, que no se pierde por ir
  // más chico. "Synced" va en su <em>: en un iPhone angosto no cabe
  // entre el logo y el selector, y la CSS lo quita (.m-tj-ok). Lo entero
  // queda en el aria-label. Sólo el teléfono: el escritorio sigue con su
  // línea (.m-ts-sync).
  function okSync(vieja, cuando, entero, atr) {
    return `<span class="m-tj-ok${vieja ? ' vieja' : ''}" role="group" aria-label="${esc(entero)}"><i class="ti ${vieja ? 'ti-exclamation-mark' : 'ti-check'}" aria-hidden="true"></i><span${atr || ''}>${cuando ? '<em>Synced </em>' + esc(cuando) : 'Never<em> synced</em>'}</span></span>`;
  }
  // La hora si fue hoy (en Nueva York); si no, el día.
  const cuandoCorto = (iso) => {
    const f = new Date(iso), tz = { timeZone: 'America/New_York' };
    return fechaNY(f.getTime()) === fechaNY(Date.now())
      ? f.toLocaleTimeString('en-US', { ...tz, hour: 'numeric', minute: '2-digit' })
      : f.toLocaleDateString('en-US', { ...tz, month: 'short', day: 'numeric' });
  };
  // MarginEdge tiene el logo y el selector más largos: "2h" y no "2 hours ago".
  const haceCorto = (ms) => {
    const min = Math.max(0, Math.round((Date.now() - ms) / 60000));
    if (min < 1) return 'now';
    if (min < 60) return min + 'm';
    return min < 1440 ? Math.round(min / 60) + 'h' : Math.round(min / 1440) + 'd';
  };
  // Vieja, con la misma vara que Toast (toast-sales.VIEJA_H): más de un
  // día sin cargar.
  const VIEJA_MS = 26 * 3600e3;

  function pintarMe(host) {
    const caja = host && host.querySelector('#mhMe');
    if (!caja) return;
    const E = _entregas;
    const nada = (t) => `<div class="m-ts m-tj"><div class="m-ts-h m-ts-marca"><span class="m-ts-ti">${LOGO_ME_TJ}</span></div><p class="m-tj-nada">${esc(t)}</p></div>`;
    let html;
    if (E === null) html = nada('Reading invoices from MarginEdge…');
    else if (!E) html = nada('MarginEdge is not connected at this location.');
    else if (E.error) html = nada('Could not read invoices: ' + E.error);
    else if (E.conectado === false) html = nada('MarginEdge is not connected at this location yet. Connect it from Settings › Connections on a computer.');
    // Sin "Money" la pestaña entera es dinero (lo facturado, por día, por
    // proveedor): no tiene versión en botellas. Tapada con el candado como
    // Spent this cycle (Axel, 2026-12-04), la misma tarjeta con su logo y su
    // alto; ni una cifra llega a la página.
    else if (!veDinero()) html = `<div class="m-ts m-tj"><div class="m-ts-h m-ts-marca"><span class="m-ts-ti">${LOGO_ME_TJ}</span></div>
      <div class="m-tj-tapa"><i class="ti ti-lock" aria-hidden="true"></i><span>${esc(rotuloTapa())}</span></div></div>`;
    else {
      if (!caja.hidden) cargarEstadosMe();
      const W = window.BarStockWeeklyCycle;
      const ini = W && W.resetAt && W.resetAt();
      const hoy = fechaNY(Date.now());
      let desde = ini ? fechaNY(Date.parse(ini)) : masDiasF(hoy, -6);
      // Un ciclo de más de una semana (un salto): los siete últimos días.
      if (masDiasF(desde, 6) < hoy) desde = masDiasF(hoy, -6);
      const dias = Array.from({ length: 7 }, (_, j) => masDiasF(desde, j));
      const fs = (E.facturas || []).slice().sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : b.total - a.total));
      const porDia = dias.map(d => fs.filter(f => f.fecha === d).reduce((t, f) => t + (Number(f.total) || 0), 0));
      const tope = Math.max(1, ...porDia);
      const dia = _meDia && dias.includes(_meDia) ? _meDia : null;
      const lista = dia ? fs.filter(f => f.fecha === dia) : fs;
      const total = dia ? lista.reduce((t, f) => t + (Number(f.total) || 0), 0) : E.dinero;
      const n = dia ? lista.length : E.n;
      const arreglar = (E.sueltas || 0) + (_precios || 0);
      const rot = (d) => MES[Number(d.slice(5, 7)) - 1] + ' ' + Number(d.slice(8));
      const VL = window.BarStockVendorLogo;
      let filas, mas;
      if (_meVista === 'proveedores') {
        const por = new Map();
        lista.forEach(f => { const x = por.get(f.vendor) || { v: f.vendor, t: 0, n: 0 }; x.t += Number(f.total) || 0; x.n++; por.set(f.vendor, x); });
        const ps = [...por.values()].sort((a, b) => b.t - a.t);
        mas = Math.max(0, ps.length - 4);
        filas = ps.slice(0, 4).map(x => `<div class="m-ts-r m-tj-r m-tj-re"><span class="n">${VL ? VL.html(x.v) : ''}<span class="m-tj-v">${esc(x.v)}</span></span>
          <span class="v"><b>${dinero0(x.t)}</b><small>${x.n} invoice${x.n === 1 ? '' : 's'}</small></span></div>`);
      } else {
        mas = Math.max(0, lista.length - 4);
        filas = lista.slice(0, 4).map(f => {
          const st = estadoMe(f.id);
          return `<div class="m-ts-r m-tj-r m-tj-re"><span class="n">${VL ? VL.html(f.vendor) : ''}<span class="m-tj-v">${esc(f.vendor)}</span>${st ? `<i class="m-tj-st ${st.c}">${esc(st.t)}</i>` : ''}</span>
            <span class="v"><b>${dinero0(f.total)}</b><small>${f.fecha ? esc(diaCorto(f.fecha)) : ''}</small></span></div>`;
        });
      }
      const vacio = !lista.length ? `<p class="m-tj-vacio">${dia ? 'No invoices that day.' : 'No invoices yet this cycle.'}</p>` : '';
      html = `
      <div class="m-ts m-tj">
        <div class="m-ts-h m-ts-marca">
          <span class="m-ts-ti">${LOGO_ME_TJ}
            ${okSync(!E.revisado || Date.now() - E.revisado > VIEJA_MS, E.revisado ? haceCorto(E.revisado) : '',
              E.revisado ? 'Invoices synced ' + hace(E.revisado) : 'Invoices never synced', ' data-mpie')}</span>
          <span class="m-ts-acc"><span class="m-ts-seg" role="group" aria-label="Show invoices or vendors">
            <button type="button" class="${_meVista === 'proveedores' ? '' : 'on'}" data-mv="facturas">Invoices</button>
            <button type="button" class="${_meVista === 'proveedores' ? 'on' : ''}" data-mv="proveedores">Vendors</button>
          </span></span>
        </div>
        <div class="m-ts-sem"><button type="button" class="m-ts-semt${dia ? '' : ' on'}" data-msemt>${ini ? 'This cycle · since ' + esc(rot(fechaNY(Date.parse(ini)))) : 'Last 7 days'}</button></div>
        <div class="m-ts-t m-ts-hero"><b>${dinero0(total)}</b><span>${n} invoice${n === 1 ? '' : 's'}${dia ? ' · ' + esc(diaCorto(dia)) : ''}</span></div>
        <div class="m-ts-fila"><em class="m-ts-pill m-tj-pm">${dia ? 'Invoiced that day' : (E.unidades || 0) + ' unit' + (E.unidades === 1 ? '' : 's') + ' in'}</em></div>
        <div class="m-ts-g m-tj-g m-tj-gm">
          ${dias.map((d, j) => d > hoy ? `<div class="m-ts-b fut" aria-hidden="true"></div>` : `<div class="m-ts-b${dia === d ? ' on' : ''}${porDia[j] ? '' : ' vacio'}" data-md="${j}" role="button" tabindex="0" aria-label="${esc(diaCorto(d))}: ${dinero0(porDia[j])}">
            <em>${porDia[j] ? kDinero(porDia[j]) : ''}</em><i style="height:${porDia[j] ? Math.max(6, porDia[j] / tope * 100).toFixed(1) : 3}%"></i></div>`).join('')}
        </div>
        <div class="m-ts-d">${dias.map(d => `<span class="${d > hoy ? 'fut' : dia === d ? 'on' : ''}">${DSEM[new Date(d + 'T12:00:00Z').getUTCDay()]}</span>`).join('')}</div>
        <div class="m-ts-top">
          <div class="m-ts-top-h m-tj-h"><span>${_meVista === 'proveedores' ? 'Vendors' : 'Invoices'} · ${dia ? esc(diaCorto(dia)) : 'this cycle'}</span><small>${dia ? 'tap again for the cycle' : 'tap a day to filter'}</small></div>
          ${filas.join('')}${vacio}
        </div>
        <div class="m-ts-pie">
          ${mas ? `<span class="m-tj-mas">+${mas} more</span>` : ''}
          ${arreglar ? `<button type="button" class="m-ts-mas m-tj-ambar" data-mfix>${arreglar} to fix</button>` : ''}
          <button type="button" class="m-ts-mas m-tj-sync" data-msync aria-label="Sync with MarginEdge"><i class="ti ti-refresh" aria-hidden="true"></i> Sync</button>
          <button type="button" class="m-ts-mas" data-minv>Invoices <i class="ti ti-chevron-right" aria-hidden="true"></i></button>
        </div>
      </div>`;
    }
    if (caja._html !== html) { caja.innerHTML = html; caja._html = html; conservarLogos(caja); }
    const repintar = () => pintarMe(host);
    caja.querySelectorAll('[data-mv]').forEach(b => { b.onclick = () => { _meVista = b.dataset.mv; repintar(); }; });
    const semt = caja.querySelector('[data-msemt]');
    if (semt) semt.onclick = () => { _meDia = null; repintar(); };
    caja.querySelectorAll('[data-md]').forEach(b => {
      const elegir = () => {
        const W = window.BarStockWeeklyCycle, ini = W && W.resetAt && W.resetAt(), hoy = fechaNY(Date.now());
        let desde = ini ? fechaNY(Date.parse(ini)) : masDiasF(hoy, -6);
        if (masDiasF(desde, 6) < hoy) desde = masDiasF(hoy, -6);
        const d = masDiasF(desde, Number(b.dataset.md));
        _meDia = _meDia === d ? null : d; repintar();
      };
      b.onclick = elegir;
      b.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); elegir(); } };
    });
    const fix = caja.querySelector('[data-mfix]');
    if (fix) fix.onclick = () => hojaGasto(false);
    const sync = caja.querySelector('[data-msync]');
    if (sync) {
      if (_sincronizando) { sync.classList.add('girando'); sync.disabled = true; _botonesSync.add(sync); }
      sync.onclick = () => sincronizarMarginEdge(sync, caja.querySelector('[data-mpie]'));
    }
    const inv = caja.querySelector('[data-minv]');
    if (inv) inv.onclick = () => { const O = window.BarStockMobileOrders; if (O && O.abrirSeccion) O.abrirSeccion('inv'); };
  }

  // ── TripleSeat: la tarjeta estándar (2026-12-01) ──────────────────────
  //
  // Las piezas de la de Toast, en su sitio: el logo y Events | Bottles;
  // "Only DEFINITE events" y cuándo se leyó; ‹ la semana › (siete días
  // desde hoy, y las tres siguientes); los invitados con ≈ botellas y lo
  // de más; los invitados por día (tocar uno filtra; otra vez, la semana);
  // cuatro renglones y, al pie, "+N more", All events (la pantalla
  // TripleSeat) y "Order N extra" (a Orders). Las cuentas son las de la
  // tarjeta del carrusel y la pantalla: eventos-pedido (extra, delEvento).
  // La semana de hoy es _evHome (la del carrusel); las siguientes se leen
  // al ir a ellas, una vez cada una.
  let _tsSem = 0, _tsDia = null, _tsVista = 'eventos', _tsRefrescando = false;
  const _evSem = new Map(), _evSemPidiendo = new Set();
  const TS_SEMANAS = 4;
  const LOGO_TS = '<img class="m-ts-logo m-tj-tslogo" data-logo="tripleseat" src="assets/brands/tripleseat.png" width="800" height="200" alt="TripleSeat">';
  const fechaNY = (ms) => fechaFmt('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
  const masDiasF = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);
  const DSEM = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const diaCorto = (d) => DSEM[new Date(d + 'T12:00:00Z').getUTCDay()] + ' ' + Number(d.slice(8));

  function semanaTrip(k) {
    const EP = window.BarStockEventosPedido;
    if (!EP) return { estado: 'sinModulo' };
    if (k === 0) { cargarEventosHome(); return _evHome || { estado: 'cargando' }; }
    const desde = EP.semana(k).lunes;
    const ya = _evSem.get(desde);
    if (ya) return ya;
    if (!_evSemPidiendo.has(desde)) {
      _evSemPidiendo.add(desde);
      EP.proximos({ hoy: desde, dias: 7 })
        .catch(e => ({ estado: 'error', error: String((e && e.message) || e) }))
        .then(r => {
          _evSem.set(desde, r); _evSemPidiendo.delete(desde);
          const host = document.querySelector('.m-screen[data-screen="home"]');
          if (host) pintarTrip(host);
        });
    }
    return { estado: 'cargando' };
  }

  // ── Refresh: volver a leer TripleSeat sin esperar a la mañana ─────
  //
  // Axel, 2026-12-12: la hoja de paquetes de Jockey llegó a las 11:28 y
  // sus eventos se habían leído a las 8:11, así que salían "Bar ?" hasta
  // la carga del día siguiente. El paquete se reconoce en el servidor al
  // leer el detalle de cada evento; esto le pide que relea
  // (eventos-pedido.refrescar → lib/tripleseat-cron.js refrescar, que no
  // le pregunta a TripleSeat si la última carga es de hace menos de 10
  // minutos y no dejó eventos pendientes). Una carga sólo lee los que
  // caben en su tiempo: si quedan, se dice cuántos y que se toque otra
  // vez. Al acabar se vuelven a leer los eventos de la tabla.
  async function refrescarTrip(host) {
    const EP = window.BarStockEventosPedido;
    if (_tsRefrescando || !EP || !EP.refrescar) return;
    _tsRefrescando = true;
    const girar = (si) => {
      const b = host && host.querySelector('#mhTrip [data-tsync]');
      if (b) { b.classList.toggle('girando', si); b.disabled = si; }
    };
    girar(true);
    let r;
    try { r = await EP.refrescar(); }
    catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
    _tsRefrescando = false;
    girar(false);
    r = r || {};
    const n = Number(r.pendientes) || 0;
    const aviso = !r.ok ? "Couldn't read TripleSeat · " + (r.error || 'it did not answer.')
      : r.reciente ? 'TripleSeat was read a few minutes ago · this is the latest'
      : n ? 'Read TripleSeat · ' + n + ' event' + (n === 1 ? '' : 's') + ' still to read, tap Refresh again'
      : 'Read TripleSeat · events up to date';
    if (window.BarStockToast) window.BarStockToast.show(aviso);
    // Lo leído en este teléfono se olvida y se vuelve a leer la tabla.
    _evHomeT = 0; _evSem.clear();
    cargarEventosHome();
    pintarTrip(host);
  }

  function pintarTrip(host) {
    const caja = host && host.querySelector('#mhTrip');
    if (!caja) return;
    const EP = window.BarStockEventosPedido;
    const k = Math.max(0, Math.min(TS_SEMANAS - 1, _tsSem));
    const R = semanaTrip(k);
    const nada = (t) => `<div class="m-ts m-tj"><div class="m-ts-h m-ts-marca"><span class="m-ts-ti">${LOGO_TS}</span></div><p class="m-tj-nada">${esc(t)}</p></div>`;
    let html;
    if (R.estado === 'sinModulo' || R.estado === 'sinLocacion') html = nada('TripleSeat is not connected at this location.');
    else if (R.estado === 'cargando') html = nada('Reading events…');
    // Lo que pasó, tal cual ("Events have not been loaded from TripleSeat
    // yet", lo que contestó Supabase): desde el 2026-12-02 se lee la tabla
    // que llena el servidor, y no siempre es TripleSeat el que falla.
    else if (R.estado !== 'listo') html = nada(R.error || 'Could not read the events.');
    else {
      // De lunes a domingo (eventos-pedido.semana): la 0 desde hoy.
      const W = EP.semana(k), desde = W.desde, hasta = W.hasta, dias = W.dias;
      const semana = (R.eventos || []).filter(e => e.dia >= desde && e.dia < hasta);
      const dia = _tsDia && dias.includes(_tsDia) ? _tsDia : null;
      const evs = dia ? semana.filter(e => e.dia === dia) : semana;
      const inv = (l) => l.reduce((t, e) => t + (Number(e.invitados) || 0), 0);
      const porDia = dias.map(d => inv(semana.filter(e => e.dia === d)));
      const tope = Math.max(1, ...porDia);
      const btl = (e) => { const x = EP.delEvento(R.locacion, e); return x ? x.total : 0; };
      const bot = evs.reduce((t, e) => t + btl(e), 0);
      // Lo de más es de la SEMANA (por encima de una típica), no de un día.
      const x = EP.extra({ locacion: R.locacion, desde, hasta, eventos: semana });
      const nExtra = x.estado === 'listo' && !sinOrders() ? x.productos.reduce((t, p) => t + (Math.round(p.extra) >= 1 ? Math.round(p.extra) : 0), 0) : 0;
      const rot = (d) => MES[Number(d.slice(5, 7)) - 1] + ' ' + Number(d.slice(8));
      const etiqueta = rot(W.lunes) + ' – ' + (W.lunes.slice(5, 7) === W.fin.slice(5, 7) ? Number(W.fin.slice(8)) : rot(W.fin));
      // Las botellas son sólo de los que tienen cifras (Axel, 2026-12-26):
      // con todos sin ellas, "≈0 bottles" sería inventar un cero.
      const sinN = evs.filter(e => EP.sinNumero(R.locacion, e)).length, conN = evs.length - sinN;
      const pill = sinN && !conN ? '<em class="m-ts-pill m-tj-pv">no numbers yet</em>'
        : semana.length ? `<em class="m-ts-pill m-tj-pv">≈${Math.round(bot)} bottles${sinN ? ' from ' + conN + ' event' + (conN === 1 ? '' : 's') : ''}${!dia && nExtra ? ' · ' + nExtra + ' extra to order' : ''}</em>` : '';
      // Cuándo los leyó el SERVIDOR (tripleseat_sync), no este teléfono: la
      // tabla se llena una vez al día. Si la última carga falló, se dice:
      // lo que se ve es lo de la carga buena de antes.
      const leido = R.leido ? ' synced ' + new Date(R.leido).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: '2-digit' })
        + (R.cargaFallo ? ' · last load failed' : '') : '';
      // Los renglones: los eventos, o (Bottles) lo que se llevan, con lo
      // de más de la semana a la derecha.
      let filas, mas = 0;
      if (_tsVista === 'botellas') {
        const por = {};
        evs.forEach(e => { const d = EP.delEvento(R.locacion, e); if (d) d.productos.forEach(p => { por[p.producto] = (por[p.producto] || 0) + p.b; }); });
        const extraDe = {};
        if (x.estado === 'listo') x.productos.forEach(p => { extraDe[p.producto] = Math.round(p.extra); });
        const lista = Object.entries(por).sort((a, b) => (extraDe[b[0]] || 0) - (extraDe[a[0]] || 0) || b[1] - a[1]);
        mas = Math.max(0, lista.length - 4);
        filas = lista.slice(0, 4).map(([n, b]) => `<div class="m-ts-r m-tj-r"><span class="n">${esc(n)}</span>
          <span class="v"><b>≈${bot1(b)}</b><small>${extraDe[n] >= 1 ? '+' + extraDe[n] + ' extra' : 'covered'}</small></span></div>`);
      } else {
        mas = Math.max(0, evs.length - 4);
        filas = evs.slice(0, 4).map(e => {
          const b = btl(e);
          return `<div class="m-ts-r m-tj-r m-tj-re"><span class="n"><span class="m-tj-d">${esc(diaCorto(e.dia))}</span>${e.paquete
            ? `<i class="m-hc-pk m-tj-pk m-hc-pk-${esc(e.paquete.clave)}">${esc(EP.corto(e.paquete.nombre))}</i>` : '<i class="m-hc-pk m-tj-pk m-hc-pk-no">Bar ?</i>'}${e.tipo ? `<span class="m-tj-ty">${esc(e.tipo)}</span>` : ''}</span>
            <span class="v"><b>${Number(e.invitados) || 0}</b><small>${b ? '≈' + Math.round(b) + ' btl' : EP.sinNumero(R.locacion, e) ? 'no numbers yet' : '—'}</small></span></div>`;
        });
      }
      // Lo que TripleSeat no dejó leer se dice: sin eventos, en lugar de
      // "No events…"; con alguno, en un renglón más (eventos-pedido.sinLeer).
      const fl = EP.sinLeer(R, desde, hasta, dia);
      const vacio = !evs.length ? `<p class="m-tj-vacio">${esc(fl ? fl.frase : dia ? 'No events with a bar that day.' : 'No events with a bar this week.')}</p>`
        : fl ? `<p class="m-tj-vacio">${esc(fl.frase)}</p>` : '';
      html = `
      <div class="m-ts m-tj">
        <div class="m-ts-h m-ts-marca">
          <span class="m-ts-ti">${LOGO_TS}
            ${okSync(!R.leido || !!R.cargaFallo || Date.now() - Date.parse(R.leido) > VIEJA_MS, R.leido ? cuandoCorto(R.leido) : '',
              R.leido ? 'Events' + leido : 'Events never synced')}</span>
          <span class="m-ts-acc"><span class="m-ts-seg" role="group" aria-label="Show events or bottles">
            <button type="button" class="${_tsVista === 'botellas' ? '' : 'on'}" data-tv="eventos">Events</button>
            <button type="button" class="${_tsVista === 'botellas' ? 'on' : ''}" data-tv="botellas">Bottles</button>
          </span></span>
        </div>
        <div class="m-ts-sem" role="group" aria-label="Week">
          <button type="button" class="m-ts-flecha" data-tsem="-1" aria-label="Previous week"${k <= 0 ? ' disabled' : ''}><i class="ti ti-chevron-left" aria-hidden="true"></i></button>
          <button type="button" class="m-ts-semt${dia ? '' : ' on'}" data-tsemt>${esc(etiqueta)} · <b>${semana.length} event${semana.length === 1 ? '' : 's'}</b></button>
          <button type="button" class="m-ts-flecha" data-tsem="1" aria-label="Next week"${k >= TS_SEMANAS - 1 ? ' disabled' : ''}><i class="ti ti-chevron-right" aria-hidden="true"></i></button>
        </div>
        <div class="m-ts-t m-ts-hero"><b>${inv(evs)}</b><span>guests · ${dia ? esc(diaCorto(dia)) : k === 0 ? 'this week' : 'that week'}</span></div>
        ${pill}
        <div class="m-ts-g m-tj-g">
          ${dias.map((d, j) => `<div class="m-ts-b${dia === d ? ' on' : ''}${porDia[j] ? '' : ' vacio'}" data-td="${j}" role="button" tabindex="0" aria-label="${esc(diaCorto(d))}: ${porDia[j]} guests">
            <em>${porDia[j] || ''}</em><i style="height:${porDia[j] ? Math.max(6, porDia[j] / tope * 100).toFixed(1) : 3}%"></i></div>`).join('')}
        </div>
        <div class="m-ts-d">${dias.map(d => `<span class="${dia === d ? 'on' : ''}">${DSEM[new Date(d + 'T12:00:00Z').getUTCDay()]}</span>`).join('')}</div>
        <div class="m-ts-top">
          <div class="m-ts-top-h m-tj-h"><span>${_tsVista === 'botellas' ? 'Bottles' : 'Events'} · ${dia ? esc(diaCorto(dia)) : 'this week'}</span><small>Only DEFINITE · ${dia ? 'tap again for the week' : 'tap a day'}</small></div>
          ${filas.join('')}${vacio}
        </div>
        <div class="m-ts-pie">
          ${mas ? `<span class="m-tj-mas">+${mas} more</span>` : ''}
          ${/* Con "Order N extra" el pie no cabe en el teléfono (cuatro piezas en
             ~330 px): Refresh queda en el ícono solo, el mismo botón. */ ''}<button type="button" class="m-ts-mas m-tj-sync" data-tsync aria-label="Read TripleSeat again"><i class="ti ti-refresh" aria-hidden="true"></i>${nExtra ? '' : ' Refresh'}</button>
          <button type="button" class="m-ts-mas" data-tall>All events <i class="ti ti-chevron-right" aria-hidden="true"></i></button>
          ${nExtra ? `<button type="button" class="m-ts-mas m-tj-blanco" data-textra>Order ${nExtra} extra</button>` : ''}
        </div>
      </div>`;
    }
    if (caja._html !== html) { caja.innerHTML = html; caja._html = html; conservarLogos(caja); }
    const repintar = () => pintarTrip(host);
    caja.querySelectorAll('[data-tv]').forEach(b => { b.onclick = () => { _tsVista = b.dataset.tv; repintar(); }; });
    caja.querySelectorAll('[data-tsem]').forEach(b => {
      b.onclick = () => { if (b.disabled) return; _tsSem = Math.max(0, Math.min(TS_SEMANAS - 1, k + Number(b.dataset.tsem))); _tsDia = null; repintar(); };
    });
    const semt = caja.querySelector('[data-tsemt]');
    if (semt) semt.onclick = () => { _tsDia = null; repintar(); };
    caja.querySelectorAll('[data-td]').forEach(b => {
      const elegir = () => {
        const d = masDiasF(masDiasF(fechaNY(Date.now()), 7 * k), Number(b.dataset.td));
        _tsDia = _tsDia === d ? null : d; repintar();
      };
      b.onclick = elegir;
      b.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); elegir(); } };
    });
    const all = caja.querySelector('[data-tall]');
    if (all) all.onclick = () => { const T = window.BarStockMobileTripleSeat; if (T && T.abrir) T.abrir(); };
    const rf = caja.querySelector('[data-tsync]');
    if (rf) {
      // La tarjeta se repinta mientras lee: el botón nuevo sigue girando.
      if (_tsRefrescando) { rf.classList.add('girando'); rf.disabled = true; }
      rf.onclick = () => refrescarTrip(host);
    }
    const ex = caja.querySelector('[data-textra]');
    if (ex) ex.onclick = () => { if (window.BarStockMobile) window.BarStockMobile.ir('orders'); };
  }

  // La pastilla de tendencia en texto: "↗ 20%", "↘ 12%", "— steady".
  const tendTxt = (pct) => pct === null ? '' : pct === 0 ? '— steady' : (pct > 0 ? '↗ ' : '↘ ') + Math.abs(pct) + '%';
  const tendCls = (pct) => pct === null || pct === 0 ? 'eq' : pct > 0 ? 'up' : 'dn';

  // Una fila de barra horizontal: la barra es lo de ahora y la raya
  // punteada lo de siempre. La misma idea que las barras de Toast Sales.
  function filaBarra(o) {
    const tope = Math.max(1e-9, o.tope);
    const ancho = (n) => Math.max(0, Math.min(100, n / tope * 100)).toFixed(1) + '%';
    return `
      <div class="m-hb-r${o.on ? ' on' : ''}" data-item="${esc(o.item)}" role="button" tabindex="0">
        <span class="i">${o.i}</span>
        <span class="n">${esc(o.item)}</span>
        <span class="v">${o.v}<small class="${o.cls}">${esc(o.sub)}</small></span>
        <span class="m-hb-bar"><i style="width:${ancho(o.valor)}"></i>${o.usual !== null && o.usual !== undefined
          ? `<u style="left:${ancho(o.usual)}"></u>` : ''}</span>
      </div>`;
  }

  // Abre la ficha del producto al tocar su fila, como Top movers antes.
  function filasAFicha(caja) {
    caja.querySelectorAll('[data-item]').forEach(f => {
      const ir = () => {
        const S = window.BarStockMobileSearch;
        if (S && S.abrirItem) S.abrirItem(f.dataset.item);
      };
      f.onclick = ir;
      f.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ir(); } };
    });
  }

  // ── Movement: Top movers con el molde de Toast Sales ──────────────────
  //
  // Los cinco que más se mueven a la semana, en botellas o en dinero a tu
  // precio (en $ el orden puede cambiar: algo caro y lento sube). Cada
  // barra contra su histórico, la raya punteada. El primero es el número
  // grande. Los datos son los de Pour·IQ de siempre (movers()).
  function pintarMovement(host) {
    const caja = host.querySelector('#mhMov');
    if (!caja) return;
    const din = _vistaMov === 'dinero';
    const mv = movers(_vistaMov);
    if (!mv.length) {
      caja.innerHTML = movers('botellas').length
        ? `<div class="m-ts m-mv">${cabezaMov(din)}<div class="m-hb-nada">No prices on file for these bottles yet.</div></div>` : '';
      enganchaMov(host, caja);
      return;
    }
    const tope = Math.max(...mv.map(x => Math.max(x.valor, x.usual || 0)));
    const v = (n) => din ? money(n) : n1(n);
    const p = mv[0];
    caja.innerHTML = `
      <div class="m-ts m-mv">
        ${cabezaMov(din)}
        <div class="m-ts-t">
          <b>${v(p.valor)}</b><span>${din ? 'a week' : 'btl/wk'} · ${esc(p.item)}</span>
          <em class="${p.pct ? (p.pct > 0 ? 'm-ts-up' : 'm-ts-dn') : ''}">${p.pct === null ? '' : esc(tendTxt(p.pct)) + (p.pct ? ' vs usual' : '')}</em>
        </div>
        <div class="m-hb">
          ${mv.map((x, k) => filaBarra({ item: x.item, i: k + 1, on: k === 0, v: v(x.valor),
            sub: tendTxt(x.pct), cls: tendCls(x.pct), valor: x.valor, usual: x.usual, tope })).join('')}
        </div>
        <div class="m-hb-ley"><span><i></i>recent weeks</span><span><u></u>its usual</span></div>
        <div class="m-ts-pie">
          <button type="button" class="m-ts-mas" data-allmov>See all <i class="ti ti-chevron-right" aria-hidden="true"></i></button>
        </div>
      </div>`;
    enganchaMov(host, caja);
  }
  function cabezaMov(din) {
    return `<div class="m-ts-h">
        <span class="m-ts-k">Top movers</span>
        <span class="m-ts-seg" role="group" aria-label="Show bottles or money">
          <button type="button" class="${din ? '' : 'on'}" data-vm="botellas">Bottles</button>
          <button type="button" class="${din ? 'on' : ''}" data-vm="dinero">$</button>
        </span>
      </div>`;
  }
  function enganchaMov(host, caja) {
    caja.querySelectorAll('[data-vm]').forEach(b => {
      b.onclick = () => { _vistaMov = b.dataset.vm; pintarMovement(host); };
    });
    const all = caja.querySelector('[data-allmov]');
    if (all) all.onclick = () => { if (window.BarStockMobile) window.BarStockMobile.ir('inventory'); };
    filasAFicha(caja);
  }

  // ── Changes: Took off / Went quiet con el molde de Toast Sales ────────
  //
  // Los productos cuyo consumo reciente se fue lejos de su histórico (el
  // mismo criterio de siempre: 1.5× o más arriba; 0.4× o menos abajo).
  // Cada fila: lo de ahora en la barra y lo de antes en la raya, con
  // "was X". Hasta cinco de cada lado.
  const CUANTOS_CAMBIOS = 5;
  function pintarChanges(host, ch) {
    const caja = host.querySelector('#mhCamb');
    if (!caja) return;
    if (!ch.arriba.length && !ch.abajo.length) { caja.innerHTML = ''; return; }
    const arriba = _vistaCamb === 'arriba';
    const xs = (arriba ? ch.arriba : ch.abajo).slice(0, CUANTOS_CAMBIOS);
    const n = (arriba ? ch.arriba : ch.abajo).length;
    caja.innerHTML = `
      <div class="m-ts m-ch">
        <div class="m-ts-h">
          <span class="m-ts-k">Changes</span>
          <span class="m-ts-seg" role="group" aria-label="Took off or went quiet">
            <button type="button" class="${arriba ? 'on' : ''}" data-vc="arriba">Took off</button>
            <button type="button" class="${arriba ? '' : 'on'}" data-vc="abajo">Went quiet</button>
          </span>
        </div>
        <div class="m-ts-t">
          <b>${n}</b><span>${n === 1 ? 'product' : 'products'} using ${arriba ? 'more' : 'less'} than usual</span>
          <em>vs their history</em>
        </div>
        ${xs.length ? `<div class="m-hb">
          ${xs.map(x => filaBarra({ item: x.item, i: arriba ? '↗' : '↘', on: true,
            v: n1(x.hoy) + ' /wk', sub: 'was ' + n1(x.antes), cls: arriba ? 'up' : 'dn',
            valor: x.hoy, usual: x.antes, tope: Math.max(x.hoy, x.antes) })).join('')}
        </div>
        <div class="m-hb-ley"><span><i></i>now</span><span><u></u>before</span></div>`
        : `<div class="m-hb-nada">${arriba ? 'Nothing took off.' : 'Nothing went quiet.'}</div>`}
      </div>`;
    caja.querySelectorAll('[data-vc]').forEach(b => {
      b.onclick = () => { _vistaCamb = b.dataset.vc; pintarChanges(host, cambios()); };
    });
    filasAFicha(caja);
  }

  // ── Las tres cifras ──────────────────────────────────────────────────
  //
  // Sustituyen al par "Spent this cycle / On the shelf". Cada una dice
  // qué es (título), cuánto (número), una línea corta de contexto y un
  // botón; lo que no cabe en una línea va dentro de lo que abre su botón
  // (Axel: "esos números necesitan más clarificación", y el contexto
  // largo se cortaba en tres columnas).
  //
  //   On the shelf     · LIVE × precio · Details: la cuenta del estante
  //   Sold yesterday   · Net sales de ayer en Toast · Report: el Full
  //                      report de ayer. Sin Toast no sale, y quedan dos.
  //   Spent this cycle · desde la apertura del ciclo · ↻ Sync: sincroniza
  //                      MarginEdge y abre su hoja (era la tarjeta de
  //                      MarginEdge del carrusel). Con algo que arreglar
  //                      —líneas sin botella, precios cambiados, un error
  //                      leyendo facturas— se pone ámbar y el botón dice
  //                      Review.
  // La hora del sync, en Nueva York como el resto: "6:12 PM".
  const horaNY = (iso) => {
    const f = new Date(iso);
    return isNaN(f) ? '' : f.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
  };

  // El estado del Sync de hoy: null, 'cargando' o { error }. Lo demás
  // (la hora, si hubo ventas) sale de los datos: sobrevive a recargar.
  let _syncHoy = null;

  // ── Sold contra el año pasado ─────────────────────────────────────────
  //
  // Axel, 2026-12-16, lámina "Sold on the Home · vs last year", C: la
  // línea de Sold dice lo de siempre (contra un día normal) y, al tocarla,
  // contra el mismo día del año pasado; dos puntos debajo dicen cuál se ve.
  // Lo elegido se recuerda en este equipo. Las cuentas (la pareja de cada
  // día, los festivos con su festivo, sólo licor y vino como Sold) viven en
  // ventas-ano.js; aquí sólo se leen los dos días pareja y se pinta. Sin
  // el año pasado cargado, la línea es la de siempre, sin puntos.
  let _vsSold = null; // { llave, filas }
  const VS_LLAVE = 'bs-sold-vs';
  function vsAnoElegido() {
    try { return window.localStorage.getItem(VS_LLAVE) === 'ano'; } catch (e) { return false; }
  }
  function pedirVsSold(ayerF, hoyF) {
    const VA = window.BarStockVentasAno;
    if (!VA || !VA.leerSold) return;
    const llave = ayerF + '|' + hoyF;
    if (_vsSold && _vsSold.llave === llave) return;
    _vsSold = { llave, filas: null };
    VA.leerSold(ayerF, hoyF).then((filas) => {
      if (!_vsSold || _vsSold.llave !== llave) return;
      _vsSold.filas = filas || [];
      const h = document.querySelector('.m-screen[data-screen="home"]');
      if (h) pintarCifras(h);
      avisarOyentes();
    }).catch((e) => console.warn('[home] Sold vs el año pasado', e));
  }
  function cambiarVsSold() {
    try { window.localStorage.setItem(VS_LLAVE, vsAnoElegido() ? 'usual' : 'ano'); } catch (e) {}
    const h = document.querySelector('.m-screen[data-screen="home"]');
    if (h) pintarCifras(h);
    avisarOyentes();
  }
  async function sincronizarHoy(host) {
    const TS = window.BarStockToastSales;
    if (!TS || !TS.sincronizarHoy || _syncHoy === 'cargando') return;
    _syncHoy = 'cargando';
    pintarCifras(host);
    avisarOyentes();
    try {
      await TS.sincronizarHoy();
      // Lo vendido ya se olvidó en toast-sales (escucha el aviso): se
      // relee AQUÍ, y hasta tenerlo la tarjeta sigue en "Syncing…" con
      // lo de antes. Antes se vaciaba _ventas y se releía aparte: entre
      // medias el Home se pintaba sin datos y la tarjeta desaparecía
      // unos segundos (Axel, 2026-11-13).
      try { _ventas = await TS.ahora(); } catch (e) { console.warn('[home] Toast Sales tras el sync', e); }
      _syncHoy = null;
      const h0 = document.querySelector('.m-screen[data-screen="home"]') || host;
      pintarVentas(h0);
      pintarSecciones(h0);
    } catch (e) {
      const msg = String((e && e.message) || e);
      _syncHoy = { error: msg };
      const T = window.BarStockToast;
      if (T && T.show) try { T.show('Toast sync failed: ' + msg); } catch (x) {}
    }
    const h = document.querySelector('.m-screen[data-screen="home"]') || host;
    pintarCifras(h);
    avisarOyentes();
  }

  // Lo que dice cada cifra, sin pintar: la usa pintarCifras y el Home del
  // escritorio (desk-home.js), que la pinta a su manera. Así el número, su
  // línea y su estado se deciden en UN sitio.
  function cifras() {
    const e = estante();
    const g = gasto();
    const W = window.BarStockWeeklyCycle;
    const fecha = (W && W.resetAt && W.fmtDate && W.resetAt()) ? W.fmtDate(W.resetAt()) : '';
    const V = _ventas;
    const ayer = V && V.cargados && V.semana && V.semana.length ? V.semana[V.semana.length - 1] : null;
    const E = _entregas;
    const arreglar = E ? (E.error ? 1 : (E.sueltas || 0) + (_precios || 0)) : 0;

    // Cada cifra es un objeto ({ id, k, s, v, d, btn, … }); su HTML lo
    // pone htmlCifra, más abajo.
    const cifra = (o) => o;

    // Una cifra que todavía no sabe su número: la barra que brilla donde
    // va la cifra y otra donde va su línea, "Loading" y el botón apagado,
    // del mismo tamaño que la de verdad (las tres en su sitio desde que se
    // abre la app; la de "On the shelf", lámina A, 2026-11-22).
    const cifraCargando = (o) => cifra(Object.assign({
      s: '<span class="m-cf-esq m-cf-esq-s"></span>',
      v: '<span class="m-cf-esq m-cf-esq-v" aria-label="Loading"></span>',
      d: 'Loading', btn: o.id === 'gasto' ? '<i class="ti ti-refresh" aria-hidden="true"></i> Sync' : o.id === 'ayer' ? '<i class="ti ti-refresh" aria-hidden="true"></i> Sync' : 'Details',
      off: true
    }, o));

    // La segunda línea de "On the shelf": las botellas (Axel,
    // 2026-11-13). Se descartó "−$1,060 vs count": el estante es lo
    // contado MÁS lo que llegó menos lo vendido, y comparar sólo con el
    // conteo mezclaba las dos cosas. Con LIVE lleva "≈", como el resto.
    const LCb = window.BarStockLiveCache;
    const bt = e && LCb && LCb.botellas ? LCb.botellas() : null;
    // Mientras el LIVE no ha contestado la primera vez (estante() espera):
    // una barra con brillo donde va la cifra y otra fina donde van las
    // botellas, "Counting" debajo y Details apagado, para que la tarjeta
    // no cambie de tamaño al llegar (Axel, 2026-11-22, lámina: la A con
    // la palabra de la C; primero eligió la B, el aro: "me equivoqué").
    const contando = !e && LCb && LCb.listo && !LCb.listo();
    const partes = [cifra({
      id: 'estante', k: 'On the shelf',
      s: bt ? (bt.live ? '≈' : '') + Math.round(bt.total).toLocaleString('en-US') + ' bottle' + (Math.round(bt.total) === 1 ? '' : 's')
        : contando ? '<span class="m-cf-esq m-cf-esq-s"></span>' : '',
      sTono: 'm-cf-neu',
      v: e ? money(e.total) : contando ? '<span class="m-cf-esq m-cf-esq-v" aria-label="Counting"></span>' : '…',
      d: e && e.live ? '<span class="m-cf-live">Live</span> now' : e ? 'as counted' : contando ? 'Counting' : '&nbsp;',
      btn: 'Details', off: contando
    })];
    // ── "Sold": ayer, o lo de hoy tras un Sync ───────────────────────
    //
    // Axel, 2026-11-13, sobre lámina: el botón Report pasa a ser "↻ Sync"
    // (el reporte sigue en el Full report de la tarjeta grande). Sync
    // carga lo vendido HOY hasta ese momento (BarStockToastSales.
    // sincronizarHoy). Con ventas, "Sold today" y la hora del sync bajo
    // el título; sin ventas, sigue ayer y lo dice; si falla, ámbar,
    // "Sync failed", Retry, y un aviso con lo que dijo el servidor. Los
    // números no cambian por un fallo.
    const H = V && V.hoy;
    const conHoy = H && (H.dinero > 0 || H.botellas > 0);
    // ¿Esta locación vende por Toast? Se apunta en este teléfono al saber
    // la respuesta, para que la próxima vez la fila salga ya con sus
    // tarjetas (Axel, 2026-11-22, en vídeo: Sold today aparecía después
    // y empujaba a las otras, "da más página web cargando que app").
    const TS = window.BarStockToastSales;
    if (V) recordarToast(!!(ayer || H));
    const sabeVentas = !!V || !TS;
    // Sin "Orders and invoices" (Axel, 2026-12-03, lámina "Orders and
    // invoices · when it's off", B): Sold y Spent se quedan en su sitio,
    // tapados, para que la fila no cambie; ni su número ni su botón
    // llegan a la página.
    const ve = veOrdenes();
    if (!ve) {
      if (ayer || H || (!sabeVentas && conToastAqui() !== false)) partes.push(cifraTapada('ayer', 'Sold'));
      partes.push(cifraTapada('gasto', 'Spent this cycle', LOGO_ME));
      return { partes, arreglar: 0, E };
    }
    // Sin "Money" (Axel, 2026-12-03, lámina A, "el dinero que sí pueden
    // ver sería cuánto cuesta una botella y el on the shelf"): Sold dice
    // botellas en vez de dólares, con su % contra lo normal en botellas, y
    // Spent se tapa: no tiene versión en botellas. On the shelf, igual.
    const din = veDinero();
    if (!sabeVentas && conToastAqui() !== false) partes.push(cifraCargando({ id: 'ayer', k: 'Sold' }));
    if (ayer || H) {
      const n = ayer && (din ? ayer.normalDinero : ayer.normalBotellas);
      const pct = ayer && n ? Math.round(((din ? ayer.dinero : ayer.botellas) - n) / n * 100) : null;
      // En botellas, la unidad va pegada al número: "186" a secas no dice
      // de qué es, y en la línea de abajo ya van el día y el %.
      const cifraVenta = (x) => din ? money(x.dinero)
        : Math.round(Number(x.botellas) || 0).toLocaleString('en-US') + '<small class="m-cf-u"> btl</small>';
      const lineaAyer = ayer ? esc(ayer.dia) + (pct === null ? '' : ' · <span class="' + (pct >= 0 ? 'm-cf-sube' : 'm-cf-baja') + '">' +
          (pct >= 0 ? '↗ ' : '↘ ') + Math.abs(pct) + '%</span>') : '&nbsp;';
      const hora = H && H.sincronizado ? horaNY(H.sincronizado) : '';
      const st = _syncHoy;
      // La línea contra el año pasado (sólo en dinero: el año pasado no
      // tiene botellas guardadas).
      let d = conHoy ? 'so far today' : lineaAyer, vs = null, vsLabel = '';
      const VA = window.BarStockVentasAno, LHo = window.BarStockLocacionesHoy;
      const hoyF = H && H.fecha ? H.fecha : (V && V.base && V.base.hoy) || null;
      if (din && VA && VA.vsSold && (ayer || conHoy)) {
        pedirVsSold(ayer ? ayer.fecha : null, hoyF);
        const hm = conHoy && H.sincronizado && LHo && LHo.horaMinNY ? LHo.horaMinNY(H.sincronizado) : null;
        const P = _vsSold && _vsSold.filas ? VA.vsSold(_vsSold.filas, ayer ? ayer.fecha : null, hoyF, hm) : null;
        const ly = P && (conHoy ? P.hoy : P.ayer);
        const x = conHoy ? H : ayer;
        if (ly && ly.sold > 0 && x) {
          const p = Math.round((x.dinero - ly.sold) / ly.sold * 100);
          const anio = ly.fecha.slice(0, 4);
          const ano = vsAnoElegido();
          const pctA = '<span class="' + (p >= 0 ? 'm-cf-sube' : 'm-cf-baja') + '">' + (p >= 0 ? '↗ ' : '↘ ') + Math.abs(p) + '%</span>';
          const texto = ano ? pctA + ' vs ' + anio : d;
          d = '<span class="m-cf-vt">' + texto + '</span><i class="m-cf-pts" aria-hidden="true"><b' +
            (ano ? '' : ' class="on"') + '></b><b' + (ano ? ' class="on"' : '') + '></b></i>';
          vs = ano ? 'ano' : 'usual';
          const contra = (ly.festivo ? ly.festivo + ' ' : '') + anio + (conHoy ? ' by the same hour' : '');
          vsLabel = ano ? 'Against ' + contra + ': ' + (p >= 0 ? 'up ' : 'down ') + Math.abs(p) + '%. Tap for a usual day.'
            : 'Against a usual day. Tap for ' + contra + '.';
        }
      }
      partes.push(cifra({
        id: 'ayer',
        k: conHoy ? 'Sold today' : 'Sold yesterday',
        tono: st && st.error ? 'am' : '',
        s: st && st.error ? 'Sync failed'
          : conHoy ? 'synced ' + esc(hora)
          // Corto: la tarjeta es un tercio de pantalla y la línea no
          // parte; "none today yet · 6:12 PM" se cortaba.
          : H ? 'no sales yet' : '',
        sTono: st && st.error ? 'm-cf-err' : '',
        v: conHoy ? cifraVenta(H) : ayer ? cifraVenta(ayer) : '—',
        // Vender más es bueno: verde arriba. (.m-up/.m-down son del gasto,
        // donde va al revés.)
        d, vs, vsLabel,
        btn: st === 'cargando' ? '<i class="ti ti-loader-2 m-gira" aria-hidden="true"></i> Syncing…'
          : '<i class="ti ti-refresh" aria-hidden="true"></i> ' + (st && st.error ? 'Retry' : 'Sync'),
        off: st === 'cargando'
      }));
    }
    // Sin las facturas (o sin los precios) aún, la barra que brilla: lo de
    // antes ("since Nov 15 · Sync" y luego "17 to fix", "11 to fix") eran
    // cifras provisionales que cambiaban al llegar.
    const Pm = window.BarStockMarginEdgePurchases;
    const gastoCargando = E === null || (Pm && typeof Pm.calcularPrecios === 'function' && !_preciosLeidos);
    if (!din) partes.push(cifraTapada('gasto', 'Spent this cycle', LOGO_ME));
    else if (gastoCargando) partes.push(cifraCargando({ id: 'gasto', k: 'Spent this cycle', logo: LOGO_ME }));
    else partes.push(cifra({
      id: 'gasto', k: 'Spent this cycle', v: g ? money(g.total) : '…',
      // El archivo que dio Axel, tal cual (assets/brands/, como el de
      // Toast); el blanco lo pone el CSS.
      // width/height: el tamaño del archivo, para que el hueco exista
      // antes de que cargue. Sin ellos el logo medía 0 al pintar, la
      // cabecera se encogía y todo saltaba al llegar (Axel, 2026-11-18,
      // en vídeo: "glitchean cada que entras a la app").
      logo: LOGO_ME,
      tono: arreglar ? 'am' : '',
      d: arreglar ? '<span class="m-cf-fix">' + arreglar + ' to fix</span>' : (fecha ? 'since ' + esc(fecha) : '&nbsp;'),
      btn: arreglar ? 'Review' : E && E.conectado === false ? 'MarginEdge'
        : '<i class="ti ti-refresh" aria-hidden="true"></i> Sync'
    }));
    return { partes, arreglar: din ? arreglar : 0, E };
  }

  // `s`: una línea de estado bajo el título (Axel, 2026-11-13: "va
  // debajo del título, no debajo de la cifra"), hoy sólo la del Sync
  // de "Sold".
  // `logo`: la marca de donde sale la cifra, en su primera fila, y el
  // título pasa a una sola línea más pequeña (Axel, 2026-11-18, opción
  // B: MarginEdge en blanco sobre "Spent this cycle").
  //
  // La cabecera (logo, título y estado) va en UN bloque: las tres
  // tarjetas comparten filas (subgrid, mobile-app.css) y cada fila mide
  // lo de la más alta, así que las cifras, su línea y los botones caen
  // a la misma altura tenga cada cabecera lo que tenga (Axel,
  // 2026-11-18: "los contenidos no están bien alineados").
  // ¿Ve esta persona órdenes y facturas? Sin el armazón de permisos
  // (guest.js no cargó), sí: como siempre.
  function veOrdenes() {
    const g = window.BarStockGuest;
    return !g || !g.puede || g.puede('ver_ordenes');
  }
  // ¿Orders apagado en esta locación? (orders-switch.js)
  function sinOrders() {
    const S = window.BarStockOrdersSwitch;
    return !!(S && S.apagado());
  }
  // ¿Ve esta persona dinero (permiso "Money")? Sin el armazón, sí.
  function veDinero() {
    const g = window.BarStockGuest;
    return !g || !g.puede || g.puede('ver_dinero');
  }
  // El rótulo de lo tapado. "Not in bartender mode" es de Axel; a quien
  // no está en ese modo (un Manager al que se le apagó) no se le puede
  // decir eso: sería un rótulo que miente.
  function rotuloTapa() {
    const g = window.BarStockGuest;
    return g && g.activo && g.activo() ? 'Not in bartender mode' : 'Not in your access';
  }
  function cifraTapada(id, k, logo) {
    return { id, k, logo: logo || '', tapa: rotuloTapa() };
  }

  // Cuántas letras tiene la cifra: desde el 2026-12-29 mide 25 px y no 19,
  // y "$114,205" no cabía en un iPhone de 375. La CSS (.m-cf-v) la
  // achica sólo si no cabe. Lo que va en <small> ("btl") mide la mitad;
  // el esqueleto y "…" no llevan letras y se quedan en las de siempre.
  const letras = (v) => {
    const t = String(v), chico = (/<small[^>]*>([^<]*)<\/small>/.exec(t) || [])[1] || '';
    const n = t.replace(/<small[\s\S]*$/, '').replace(/<[^>]*>/g, '').length;
    return Math.max(6, Math.ceil(n + chico.length * .55));
  };

  const htmlCifra = (o) => o.tapa ? `
      <div class="m-cf-c m-cf-tapada" data-cf-tapa="${o.id}">
        <div class="m-cf-cab">
          ${o.logo || ''}
          <span class="m-cf-k${o.logo ? ' m-cf-k1' : ''}">${o.k}</span>
        </div>
        <div class="m-cf-tapa"><i class="ti ti-lock" aria-hidden="true"></i><span>${esc(o.tapa)}</span></div>
      </div>` : `
      <div class="m-cf-c${o.tono ? ' m-cf-' + o.tono : ''}">
        <div class="m-cf-cab">
          ${o.logo || ''}
          <span class="m-cf-k${o.logo ? ' m-cf-k1' : ''}">${o.k}</span>
          ${o.s ? `<span class="m-cf-s${o.sTono ? ' ' + o.sTono : ''}">${o.s}</span>` : ''}
        </div>
        <b class="m-cf-v" style="--letras:${letras(o.v)}">${o.v}</b>
        <span class="m-cf-d${o.vs ? ' m-cf-dvs' : ''}"${o.vs ? ` data-cf-vs="${o.vs}" role="button" tabindex="0" aria-label="${esc(o.vsLabel)}"` : ''}>${o.d}</span>
        <button type="button" class="m-cf-b" data-cf="${o.id}"${o.off ? ' disabled' : ''}>${o.btn}</button>
      </div>`;

  // La línea de Sold que cambia entre lo normal y el año pasado: un toque,
  // o Enter / espacio con el teclado. La usa también el escritorio.
  function engancharVs(el) {
    el.onclick = (e) => { e.stopPropagation(); cambiarVsSold(); };
    el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cambiarVsSold(); } };
  }

  function pintarCifras(host) {
    const caja = host && host.querySelector('#mhCifras');
    if (!caja) return;
    const { partes: lista, arreglar, E } = cifras();
    const partes = lista.map(htmlCifra);
    caja.classList.toggle('dos', partes.length === 2);
    // Al arrancar se pinta varias veces seguidas (llegan el LIVE, Toast,
    // las facturas…). Si lo de dentro no cambió no se reescribe: rehacerlo
    // crea el logo de nuevo y en el iPhone parpadeaba en cada pasada.
    const html = partes.join('');
    if (caja._html !== html) { caja.innerHTML = html; caja._html = html; conservarLogos(caja); }

    const b = (id) => caja.querySelector('[data-cf="' + id + '"]');
    if (b('estante')) b('estante').onclick = () => detalleEstante();
    if (b('ayer')) b('ayer').onclick = () => sincronizarHoy(host);
    const vs = caja.querySelector('[data-cf-vs]');
    if (vs) engancharVs(vs);
    // Sync sincroniza al abrir; Review (algo que arreglar) y una
    // locación sin MarginEdge sólo abren la hoja.
    if (b('gasto')) b('gasto').onclick = () => hojaGasto(!arreglar && !(E && E.conectado === false));
  }

  // ── Lo que dice la hoja de "Spent this cycle", renglón por renglón ──
  //
  // Las mismas reglas que tenía la tarjeta de MarginEdge:
  //   · una lectura que falla se DICE, con su error, y se puede
  //     reintentar: esconderlo es indistinguible de "no hay nada";
  //   · sin conectar no es lo mismo que sin facturas, y sin conectar
  //     no hay Sync now, que no haría nada: se dice dónde se conecta;
  //   · con cero facturas sí hay Sync now: es justo cuando se espera
  //     una entrega.
  // La usan la hoja del teléfono y la ventana del escritorio
  // (desk-home.js): una sola lista de lo que se dice. `que` es adónde
  // lleva el renglón ('fix': las líneas sin botella; 'precios').
  function filasGasto(E, precios) {
    const conectada = !(E && !E.error && E.conectado === false);
    const filas = [];
    if (!E) filas.push({ t: 'Reading invoices…' });
    else if (E.error) filas.push({ t: 'Could not read invoices: ' + E.error, am: true });
    else if (!conectada) filas.push({ t: 'Not connected yet. This location has no MarginEdge catalog: connect it from Settings › Connections on a computer.' });
    else if (!E.n) filas.push({ t: 'Nothing new yet · no invoices since the cycle opened' });
    else {
      filas.push({ t: E.n + ' invoice' + (E.n === 1 ? '' : 's') + ' · ' + E.unidades + ' unit' + (E.unidades === 1 ? '' : 's'), v: E.dinero ? money(E.dinero) : '' });
      if (E.sueltas) filas.push({ t: E.sueltas + ' line' + (E.sueltas === 1 ? ' has' : 's have') + ' no bottle', v: 'fix', am: true, que: 'fix' });
      if (precios > 0) filas.push({ t: precios + ' price' + (precios === 1 ? '' : 's') + ' changed', v: 'review', am: true, que: 'precios' });
    }
    return { conectada, filas };
  }

  // ── La hoja de "Spent this cycle": lo que decía la tarjeta de MarginEdge
  //
  // Las facturas del ciclo, sus unidades y su dinero; lo que hay que
  // arreglar; cuándo se sincronizó; y dos botones, Sync now y See
  // invoices (o Review prices). `sincronizar`: el botón Sync de la cifra
  // sincroniza al abrirla —si lo tocas es que quieres sincronizar—; el
  // Review sólo la abre.
  function hojaGasto(sincronizar) {
    const viejo = document.getElementById('mSheet');
    if (viejo) viejo.remove();
    const h = document.createElement('div');
    h.className = 'm-sheet';
    // El id: las reglas de las hojas se apoyan en él para ganarle al
    // radio forzado de app.css.
    h.id = 'mSheet';
    h.innerHTML = '<div class="m-sheet-bg"></div><div class="m-sheet-box m-cfh" role="dialog" aria-label="Spent this cycle"></div>';
    document.body.appendChild(h);
    const cerrar = () => h.remove();
    h.querySelector('.m-sheet-bg').onclick = cerrar;
    if (window.BarStockSheet) window.BarStockSheet.enganchar(h, cerrar);
    const caja = h.querySelector('.m-cfh');

    const pintar = () => {
      const E = _entregas, g = gasto();
      const W = window.BarStockWeeklyCycle;
      const fecha = (W && W.resetAt && W.fmtDate && W.resetAt()) ? W.fmtDate(W.resetAt()) : '';
      // Los renglones los decide filasGasto (más abajo), que usa también
      // la ventana del escritorio: los dos dicen lo mismo.
      const fg = filasGasto(E, _precios);
      const conectada = fg.conectada;
      const filas = fg.filas.map(f =>
        `<div class="m-cfh-r${f.am ? ' am' : ''}"><span>${esc(f.t)}</span>${f.v !== undefined ? `<b>${esc(f.v)}</b>` : ''}</div>`);
      const precios = _precios > 0;
      caja.innerHTML = `
        <div class="m-sheet-grip"></div>
        <div class="m-cfh-t">Spent this cycle${g ? ' · ' + money(g.total) : ''}</div>
        <div class="m-cfh-s">${fecha ? 'Since ' + esc(fecha) + ' · ' : ''}MarginEdge · <span id="mcfVs">${E && E.revisado ? 'synced ' + hace(E.revisado) : 'never synced'}</span></div>
        ${filas.join('')}
        <div class="m-cfh-bs">
          ${conectada ? '<button type="button" class="m-cfh-sync" id="mcfSync"><i class="ti ti-refresh" aria-hidden="true"></i> Sync now</button>' : ''}
          <button type="button" class="m-cfh-go" id="mcfGo">${precios ? 'Review prices' : 'See invoices'}</button>
        </div>`;
      const sync = caja.querySelector('#mcfSync');
      if (sync) sync.onclick = (ev) => sincronizarHoja(ev.currentTarget);
      // Repintada mientras sigue una búsqueda: su botón gira con ella.
      if (sync && _sincronizando) { sync.classList.add('girando'); sync.disabled = true; _botonesSync.add(sync); }
      caja.querySelector('#mcfGo').onclick = () => {
        cerrar();
        if (precios) {
          const N = window.BarStockMobileNotif;
          if (N && N.abrir) return N.abrir();
        }
        const O = window.BarStockMobileOrders;
        if (O && O.abrirSeccion) O.abrirSeccion('inv');
      };
    };
    // El sync de siempre: avisa al terminar, dice por dónde va en la
    // línea de "synced" y relee el resumen si entró algo. Al acabar se
    // repinta la hoja con lo nuevo, si sigue abierta.
    const sincronizarHoja = async (btn) => {
      await sincronizarMarginEdge(btn, caja.querySelector('#mcfVs'));
      const t0 = Date.now();
      // Si entró algo, el resumen se relee aparte (cargarEntregas); se
      // espera a que llegue para no pintar el de antes.
      while (!_entregas && Date.now() - t0 < 15000) await new Promise(r => setTimeout(r, 200));
      if (h.isConnected) pintar();
    };
    pintar();
    const sync = caja.querySelector('#mcfSync');
    if (sincronizar && sync) sincronizarHoja(sync);
  }

  // ── Toast Sales (Axel, 2026-11-12, sobre lámina) ───────────────────
  //
  // La semana en barras —los siete días cerrados hasta ayer— con una
  // raya punteada que marca lo de un día normal. Arriba, el total del
  // día elegido y cómo va contra lo normal; abajo, sus tres más
  // vendidos. Bottles / $ cambia de vista: en $, cada barra se parte en
  // licor (con cócteles) y vino, y lo más vendido va por dinero. Al
  // tocar una barra, ese día queda elegido.
  //
  // Los números los hace toast-sales.js; aquí sólo se pinta. Sin días de
  // Toast cargados (una locación sin Toast) la tarjeta no sale.
  //
  // "All products" (botellas) y "Full report" ($) abren la lista entera
  // del día elegido en una hoja (mobile-sales.js).
  let _ventas = null, _pidiendoVentas = false;
  // La semana que se ve (0 = la de hoy; null = la de por defecto) y lo
  // elegido en ella: un día (0 = lunes … 6 = domingo), 'sem' (la semana
  // entera, al tocar su total) o null (el de por defecto).
  let _vista = 'botellas', _diaV = null, _semAtras = null;

  // Por defecto: hoy si el Sync trajo ventas; si no, ayer. Un lunes sin
  // ventas de hoy, ayer es el domingo de la semana anterior: se abre ahí,
  // no en una semana vacía.
  function ventasPorDefecto(V, TS) {
    const s0 = TS.semanaCal(V, 0);
    const iHoy = s0.dias.findIndex(x => x.esHoy);
    const H = V.hoy && typeof V.hoy === 'object' ? V.hoy : null;
    if (H && (H.dinero > 0 || H.botellas > 0)) return { atras: 0, i: iHoy };
    return iHoy > 0 ? { atras: 0, i: iHoy - 1 } : { atras: 1, i: 6 };
  }

  function cargarVentas() {
    const TS = window.BarStockToastSales;
    if (!TS || _pidiendoVentas) return;
    _pidiendoVentas = true;
    // Sólo se repinta si llegó algo distinto: toast-sales devuelve el
    // MISMO objeto mientras no caduca, y repintar siempre volvería a
    // pedir (pintarVentas pide), en un bucle sin fin.
    TS.ahora()
      .then(d => { const cambio = d !== _ventas; _ventas = d; return cambio; })
      .catch(e => { console.warn('[home] Toast Sales', e); return false; })
      .then((cambio) => {
        _pidiendoVentas = false;
        const host = document.querySelector('.m-screen[data-screen="home"]');
        if (cambio && host) { pintarCifras(host); pintarVentas(host); pintarSecciones(host); }
        if (cambio) avisarOyentes();
      });
  }

  const dinero0 = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('en-US');
  const bot1 = (n) => String(Math.round((Number(n) || 0) * 10) / 10);

  function pintarVentas(host) {
    const caja = host && host.querySelector('#mhVentas');
    if (!caja) return;
    pintarVentasEn(caja, () => pintarVentas(host));
  }

  // La tarjeta en `caja`, y `repintar` para cuando se toca algo. La usan
  // el Home del teléfono (#mhVentas) y el del escritorio (desk-home.js,
  // lámina A del 2026-11-25: "como el teléfono", con el logo de Toast más
  // grande): una sola tarjeta, con lo elegido (Bottles / $, la semana, el
  // día) compartido.
  // `compacta` (el escritorio, Axel 2026-11-25: "creció demasiado […]
  // hay que cortarle Most Sold y el botón ponerlo arriba"): sin la lista
  // de lo más vendido, y All products / Full report junto a Bottles / $.
  function pintarVentasEn(caja, repintar, opts) {
    const compacta = !!(opts && opts.compacta);
    // Pide cada vez que se pinta: toast-sales guarda lo leído y sólo
    // vuelve a la base al cambiar el día o pasada media hora.
    if (!_pidiendoVentas) cargarVentas();
    const V = _ventas;
    const TS = window.BarStockToastSales;
    if (!V || !V.cargados || !V.semana || !V.semana.length || !TS || !TS.semanaCal) {
      // El escritorio no enseña la tarjeta sin ventas. El teléfono sí: su
      // pestaña está siempre (2026-12-01) y la tarjeta dice por qué.
      const html = compacta ? '' : `<div class="m-ts m-tj"><div class="m-ts-h m-ts-marca"><span class="m-ts-ti">${LOGO_TOAST}</span></div>
        <p class="m-tj-nada">${!V ? 'Reading sales from Toast…' : 'No sales from Toast yet at this location.'}</p></div>`;
      if (caja._html !== html) { caja.innerHTML = html; caja._html = html; conservarLogos(caja); }
      return;
    }

    // ── La semana de lunes a domingo (Axel, 2026-11-14, opción B) ──────
    //
    // Antes eran los últimos siete días corridos. Ahora una semana de
    // calendario (la de Toast), con ‹ › para ir a las anteriores y su
    // total en medio (opción A del control, de cristal). Se sigue viendo
    // UN día; tocar el total pone la semana entera en el número grande.
    // Los números salen de toast-sales.semanaCal: los mismos días de
    // siempre, y el total, su suma.
    const def = ventasPorDefecto(V, TS);
    const maxAtras = TS.semanasAtras(V);
    const atras = _semAtras === null ? def.atras : Math.max(0, Math.min(maxAtras, _semAtras));
    const W = TS.semanaCal(V, atras);
    const sem = W.dias;
    const esSem = _diaV === 'sem';
    let i = _diaV === null || esSem ? (atras === def.atras ? def.i : 6) : _diaV;
    // Un día que todavía no llega no se elige: el último que ya pasó.
    while (i > 0 && sem[i].futuro) i--;
    const d = esSem ? W.total : sem[i];
    const nomDia = (x) => x.semana ? x.dia : x.esHoy ? 'Today' : x.dia;
    // Sin "Money" (lámina A), sólo botellas: sin el $ ni Full report, que
    // es el reporte en dinero. Lo elegido antes no lo reabre.
    const puedeDin = veDinero();
    const din = puedeDin && _vista === 'dinero';
    const valor = (x) => din ? x.dinero : x.botellas;
    const normal = (x) => din ? x.normalDinero : x.normalBotellas;
    const tope = Math.max(1e-9, ...sem.map(x => Math.max(valor(x), normal(x) || 0)));
    const pct = (n) => Math.max(0, Math.min(100, (n / tope) * 100)).toFixed(1) + '%';

    // Cómo va contra lo normal. Un día cerrado (0 y lo normal 0) lo dice;
    // un día sin cargar también, en vez de pintar un cero con cara de dato.
    // Hoy a medias, o la semana en curso, no se comparan en % contra uno
    // entero.
    const n = normal(d);
    const cmp = d.semana
      ? (d.parcial ? 'So far this week' : !d.cargado ? 'No data for this week'
        : n ? ((valor(d) - n) / n * 100 >= 0 ? '↗ ' : '↘ ') + Math.abs(Math.round((valor(d) - n) / n * 100)) + '% vs usual' : '')
      : d.parcial ? 'So far today'
      : d.esHoy && !d.cargado ? 'Not synced yet today'
      : !d.cargado ? 'No data for this day'
      : !valor(d) && !n ? 'Closed'
      : n ? ((valor(d) - n) / n * 100 >= 0 ? '↗ ' : '↘ ') + Math.abs(Math.round((valor(d) - n) / n * 100)) + '% vs usual ' + d.dia
      : '';
    const sube = n && valor(d) >= n;

    // Cuatro en el teléfono (la tarjeta estándar de alto fijo, 2026-12-01),
    // tres en el escritorio.
    const top = TS.masVendido(V.base, esSem ? W.fechas : d.fecha, din ? 'dinero' : 'botellas').slice(0, compacta ? 3 : 4);

    // ── El encabezado (Axel, 2026-11-12, opción C sobre lámina) ──────
    //
    // El logo de Toast solo en la primera línea: el archivo que dio él,
    // tal cual (assets/brands/toast.png), sin redibujarlo. Debajo, cuándo
    // se cargó lo último, con un punto verde; ámbar si lleva más de
    // VIEJA_H horas, que es que la carga de la mañana no corrió.
    const carga = TS && TS.ultimaCarga ? TS.ultimaCarga(V.base && V.base.dias) : null;
    // En el teléfono, junto al logo (okSync); el escritorio (compacta)
    // conserva su línea debajo.
    const sync = !compacta
      ? okSync(!carga || TS.cargaVieja(carga), carga ? cuandoCorto(carga) : '', carga ? 'Sales synced ' + TS.textoCarga(carga) : 'Sales never synced')
      : carga
      ? `<span class="m-ts-sync${TS.cargaVieja(carga) ? ' vieja' : ''}">Sales · synced ${esc(TS.textoCarga(carga))}<i aria-hidden="true"></i></span>`
      : `<span class="m-ts-sync vieja">Sales · never synced<i aria-hidden="true"></i></span>`;
    // La comparación, en su píldora debajo del número. Sin "Wed" al
    // final: el día ya va al lado del número. Color sólo cuando compara
    // de verdad; "Closed" y "No data for this day" van en gris.
    const pill = !cmp ? ''
      : `<em class="m-ts-pill${d.cargado && n ? (sube ? ' m-ts-up' : ' m-ts-dn') : ''}">${esc(cmp.replace(/ vs usual \w+$/, ' vs usual'))}</em>`;

    // Qué es azul y qué morado en $. Va en el renglón de la píldora, a la
    // derecha: debajo de las barras era un renglón que sólo existía en $ y
    // la tarjeta crecía al cambiar de vista (Axel, 2026-11-25, en el
    // escritorio; desde el 2026-12-01 también en el teléfono, cuya tarjeta
    // es de alto fijo y en $ se salía 21 px).
    const leyenda = `<div class="m-ts-ley">
            <span><i class="licor"></i>Liquor & cocktails ${dinero0(d.licor)}</span>
            <span><i class="vino"></i>Wine ${dinero0(d.vino)}</span></div>`;

    // Igual que las cifras: si no cambió nada no se reescribe, o el logo
    // de Toast se crea de nuevo y parpadea al arrancar (Axel, 2026-11-18).
    const html = `
      <div class="m-ts${compacta ? '' : ' m-tj'}">
        <div class="m-ts-h m-ts-marca">
          <span class="m-ts-ti">
            ${LOGO_TOAST}
            ${sync}
          </span>
          <span class="m-ts-acc">
            ${compacta && top.length ? `<button type="button" class="m-ts-mas" data-mas>${din ? 'Full report' : 'All products'} <i class="ti ti-chevron-right" aria-hidden="true"></i></button>` : ''}
            ${puedeDin ? `<span class="m-ts-seg" role="group" aria-label="Show bottles or money">
              <button type="button" class="${din ? '' : 'on'}" data-v="botellas">Bottles</button>
              <button type="button" class="${din ? 'on' : ''}" data-v="dinero">$</button>
            </span>` : ''}
          </span>
        </div>
        <div class="m-ts-sem" role="group" aria-label="Week">
          <button type="button" class="m-ts-flecha" data-sem="1" aria-label="Previous week"${atras >= maxAtras ? ' disabled' : ''}><i class="ti ti-chevron-left" aria-hidden="true"></i></button>
          <button type="button" class="m-ts-semt${esSem ? ' on' : ''}" data-semt aria-pressed="${esSem}">${esc(W.etiqueta)} · <b>${din ? dinero0(W.total.dinero) : bot1(W.total.botellas) + ' btl'}</b></button>
          <button type="button" class="m-ts-flecha" data-sem="-1" aria-label="Next week"${atras <= 0 ? ' disabled' : ''}><i class="ti ti-chevron-right" aria-hidden="true"></i></button>
        </div>
        <div class="m-ts-t m-ts-hero">
          <b>${din ? dinero0(d.dinero) : bot1(d.botellas)}</b>
          <span>${din ? 'net' : 'bottles'} · ${nomDia(d)}</span>
        </div>
        <div class="m-ts-fila">${pill}${din ? leyenda : ''}</div>
        <div class="m-ts-g">
          ${sem.map((x, k) => x.futuro ? `<div class="m-ts-b fut" aria-hidden="true"></div>` : `
            <div class="m-ts-b${esSem || k === i ? ' on' : ''}" data-d="${k}" role="button" tabindex="0"
                 aria-label="${nomDia(x)}: ${din ? dinero0(x.dinero) : bot1(x.botellas) + ' bottles'}">
              ${din
                ? `<i class="vino" style="height:${pct(x.vino)}"></i><i class="licor" style="height:${pct(x.licor)}"></i>`
                : `<i style="height:${pct(x.botellas)}"></i>`}
              ${normal(x) !== null ? `<u style="bottom:${pct(normal(x))}"></u>` : ''}
            </div>`).join('')}
        </div>
        <div class="m-ts-d">${sem.map((x, k) => `<span class="${x.futuro ? 'fut' : !esSem && k === i ? 'on' : ''}">${nomDia(x)}</span>`).join('')}</div>
        ${top.length && !compacta ? `
          <div class="m-ts-top">
            <div class="m-ts-top-h">Most sold · ${nomDia(d)}</div>
            ${top.map(x => `<div class="m-ts-r"><span class="n">${esc(x.nombre)}</span>
              <span class="v"><b>${din ? dinero0(x.dinero) : bot1(x.botellas)}</b><small>${din
                ? esc(String(Math.round(x.unidades))) + ' sold' : 'bottles'}</small></span></div>`).join('')}
          </div>` : ''}
        ${!compacta ? `<div class="m-ts-pie">
            ${puedeDin ? '<button type="button" class="m-ts-mas" data-mas="dinero">Full report</button>' : ''}
            <button type="button" class="m-ts-mas" data-mas="botellas">All products <i class="ti ti-chevron-right" aria-hidden="true"></i></button>
          </div>` : ''}
      </div>`;
    if (caja._html !== html) { caja.innerHTML = html; caja._html = html; conservarLogos(caja); }

    caja.querySelectorAll('[data-v]').forEach(b => {
      b.onclick = () => { _vista = b.dataset.v; repintar(); };
    });
    // La lista entera del día elegido, o el reporte en $ (mobile-sales.js).
    // En el teléfono, uno para cada una (2026-12-01): Full report es el
    // de $ y All products el de botellas. El de la compacta, el de la vista.
    caja.querySelectorAll('[data-mas]').forEach(mas => {
      mas.onclick = () => {
        const S = window.BarStockMobileSales;
        if (S) S.abrir({ vista: mas.dataset.mas || (din ? 'dinero' : 'botellas'), atras, dia: esSem ? 'sem' : i });
      };
    });
    // ‹ una semana atrás, › una adelante. Al cambiar, se elige su último
    // día que ya pasó (en la de hoy, el de por defecto).
    caja.querySelectorAll('[data-sem]').forEach(b => {
      b.onclick = () => {
        if (b.disabled) return;
        _semAtras = Math.max(0, Math.min(maxAtras, atras + Number(b.dataset.sem)));
        _diaV = null;
        repintar();
      };
    });
    const semt = caja.querySelector('[data-semt]');
    if (semt) semt.onclick = () => { _semAtras = atras; _diaV = esSem ? null : 'sem'; repintar(); };
    caja.querySelectorAll('[data-d]').forEach(b => {
      const elegir = () => { _semAtras = atras; _diaV = Number(b.dataset.d); repintar(); };
      b.onclick = elegir;
      b.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); elegir(); } };
    });
  }



  // ── La píldora de locación ───────────────────────────────────────────
  //
  // Con UNA sola locación no es un botón, es una etiqueta: un control
  // que no hace nada es peor que no tener control.
  //
  // Dos cosas que lo tenían muerto:
  //
  // 1. getAllowedLocations() es ASYNC. Se le estaba preguntando
  //    Array.isArray() a una promesa, que nunca es un array, así que
  //    siempre salía la etiqueta y jamás el botón. Una promesa no se
  //    queja de que la trates como un array — por eso no había error en
  //    consola y parecía "que no servía".
  //
  // 2. Aunque hubiera salido el botón, abría el <select> del encabezado
  //    de escritorio, y ese vive dentro de .wrap, que con body.m-on está
  //    en display:none. Un <select> dentro de algo oculto no se puede
  //    enfocar ni abrir. Por eso aquí la lista se pinta propia.
  //
  // El CAMBIO sí reusa lo de siempre: setActiveLocationName + recargar,
  // exactamente lo que hace el escritorio. Lo que no se duplica es la
  // decisión de qué significa cambiar de locación.

  let _locs = null;       // null = todavia no se sabe; [] = no hay
  let _pidiendo = false;

  function cargarLocs() {
    if (_locs !== null || _pidiendo) return;
    const L = window.BarStockLocationAccess;
    if (!L || !L.getAllowedLocations) { _locs = []; return; }
    _pidiendo = true;
    Promise.resolve()
      .then(() => L.getAllowedLocations())
      .then(l => {
        _locs = Array.isArray(l) ? l : [];
        // Sólo se repinta si cambia algo de lo que se ve: con una sola
        // locación la etiqueta ya estaba bien y repintar movería el
        // carrusel de sitio sin motivo.
        if (_locs.length > 1) refresh();
      })
      .catch(() => { _locs = []; })
      .then(() => { _pidiendo = false; });
  }

  function pildora() {
    const nombre = esc(cfgNombre());
    cargarLocs();

    // Con su logo, SÓLO el logo (Axel, 2026-12-02, lámina "Switch location ·
    // round 2", P2): más chica, y el logo ya dice dónde estás. Sin logo
    // (Harvest, DEVELOP, una nueva), el punto y el nombre de siempre. La
    // regla del logo es UNA, la de Settings › Locations.
    const L = window.BarStockMobileLocations;
    const url = L && L.logo ? L.logo(cfgNombre()) : null;
    const dentro = url
      ? `<span class="m-pill-logo" style="background-image:url(${url})" role="img" aria-label="${nombre}"></span>`
      : `<i class="m-dot"></i><span class="m-pill-t">${nombre}</span>`;

    const varias = Array.isArray(_locs) && _locs.length > 1;
    if (!varias) return `<span class="m-pill m-pill-solo${url ? ' con-logo' : ''}">${dentro}</span>`;

    return `<button type="button" class="m-pill${url ? ' con-logo' : ''}" id="mhLoc"${url ? ` aria-label="Location: ${nombre}"` : ''}>
              ${dentro}
              <i class="ti ti-chevron-down" aria-hidden="true"></i>
            </button>`;
  }

  function abrirLocs() {
    if (!Array.isArray(_locs) || _locs.length < 2) return;
    // Desde el 2026-12-02 la píldora abre la pantalla de locaciones con lo
    // de hoy de cada una (mobile-cambiar-locacion.js, lámina C2). La hoja
    // de nombres de abajo queda sólo si esa pantalla no cargó.
    if (window.BarStockMobileCambiar) return window.BarStockMobileCambiar.abrir();
    const activa = cfgNombre();

    const hoja = document.createElement('div');
    hoja.className = 'm-sheet';
    // El id no es decoracion: las reglas de esta hoja se apoyan en el
    // para ganarle en especificidad al radio de app.css. Ver la
    // cabecera de mobile-app.css.
    hoja.id = 'mSheet';
    hoja.innerHTML = `
      <div class="m-sheet-bg"></div>
      <div class="m-sheet-box" role="dialog" aria-label="Choose location">
        <div class="m-sheet-grip"></div>
        <div class="m-sheet-t">Location</div>
        ${_locs.map(l => `
          <button type="button" class="m-sheet-op${l.name === activa ? ' on' : ''}"
                  data-loc="${esc(l.name)}">
            <span>${esc(l.name)}</span>
            ${l.name === activa ? '<i class="ti ti-check" aria-hidden="true"></i>' : ''}
          </button>`).join('')}
      </div>`;
    document.body.appendChild(hoja);
    // El asa de arriba dice "arrastrame para cerrar". Que lo diga
    // de verdad, y que el fondo no se mueva mientras tanto.
    if (window.BarStockSheet) window.BarStockSheet.enganchar(hoja, () => hoja.remove());

    const cerrar = () => hoja.remove();
    hoja.querySelector('.m-sheet-bg').onclick = cerrar;

    hoja.querySelectorAll('.m-sheet-op').forEach(b => {
      b.onclick = () => {
        const n = b.dataset.loc;
        if (n === activa) return cerrar();
        const L = window.BarStockLocationAccess;
        if (!L || !L.setActiveLocationName) return cerrar();
        L.setActiveLocationName(n);
        // Recargar y no repintar: media app lleva la locación metida en
        // sus consultas y su caché. Es lo mismo que hace el escritorio.
        window.location.reload();
      };
    });
  }

  function enganchar(host, cards) {
    // El logo y los dos botones ya no viven aquí: son del armazón, para
    // que estén también en Buscar y en las secciones del escritorio.

    const loc = host.querySelector('#mhLoc');
    if (loc) loc.onclick = abrirLocs;

    const bus = host.querySelector('#mhSearch');
    if (bus) bus.onclick = () => window.BarStockMobile.ir('search');
    // Al bajar, la búsqueda se acopla bajo el logo y el saludo con la
    // locación se desvanecen (Axel, 2026-11-09). Vive en band-dock.js
    // porque va a repetirse en otras secciones.
    const D = window.BarStockBandDock;
    if (bus && D) D.enganchar({ pantalla: host, barra: bus, desvanecer: [host.querySelector('.m-daterow')] });

    atarTarjetas(host, cards);
    puntos(host);
    if (window.BarStockBuscadorVivo) window.BarStockBuscadorVivo.mirar();
  }

  // Los botones de las tarjetas, aparte: render los vuelve a atar cuando
  // el armazón no cambió (las funciones son de la lista nueva de
  // tarjetas). Todo con `onclick =`, que sustituye: atar dos veces no
  // dobla nada.
  function atarTarjetas(host, cards) {
    // `abre`: tocar la tarjeta fuera de sus botones. Hoy, sólo Groceries
    // (Axel, 2027-01-01); las del bar no lo llevan.
    host.querySelectorAll('[data-hero]').forEach(a => {
      const c = cards[Number(a.dataset.hero)];
      a.onclick = c && c.abre ? () => c.abre() : null;
    });
    host.querySelectorAll('[data-go]').forEach(b => {
      const c = cards[Number(b.dataset.go)];
      if (c && c.go) b.onclick = (ev) => { ev.stopPropagation(); c.go(); };
    });

    host.querySelectorAll('[data-go2]').forEach(b => {
      const c = cards[Number(b.dataset.go2)];
      if (c && c.go2) b.onclick = (ev) => { ev.stopPropagation(); c.go2(); };
    });

    host.querySelectorAll('[data-gob3]').forEach(b => {
      const c = cards[Number(b.dataset.gob3)];
      if (c && c.goB3) b.onclick = (ev) => { ev.stopPropagation(); c.goB3(); };
    });

    host.querySelectorAll('[data-go3]').forEach(b => {
      const c = cards[Number(b.dataset.go3)];
      if (c && c.go3) b.onclick = (ev) => { ev.stopPropagation(); c.go3(); };
    });

    // Cada proveedor del índice entra en SU orden. La clave lleva los
    // dos números —tarjeta y fila— porque el carril pinta todas las
    // tarjetas a la vez y un índice suelto chocaría entre ellas.
    host.querySelectorAll('[data-pv]').forEach(b => {
      const [ci, pi] = String(b.dataset.pv).split('-').map(Number);
      const p = cards[ci] && cards[ci].prov && cards[ci].prov[pi];
      if (p && p.go) b.onclick = (ev) => { ev.stopPropagation(); p.go(); };
    });
  }

  // ── La cuenta de "On the shelf" ──────────────────────────────────
  //
  // En el aviso de la app, el mismo de reiniciar el ciclo: Axel no
  // quiso que la tarjeta creciera para enseñarla. Se recalcula al
  // abrirlo, no se copia de lo pintado: si el LIVE se releyó entre
  // medias, el aviso y la tarjeta (que se repinta) dicen lo mismo.
  function detalleEstante() {
    const e = estante();
    const D = window.BarStockDialog;
    if (!e || !D || !D.avisar) return;
    // Sin LIVE (conteo activo, nada movido): lo de antes, contado más lo
    // facturado desde el conteo, que es lo que suma la cifra.
    if (!e.live) {
      D.avisar({
        titulo: 'On the shelf · ' + money(e.total),
        icono: 'ti-building-warehouse',
        cuerpo: 'What was counted, plus what came in on invoices since.',
        filas: [
          { k: 'Counted', v: money(e.contado) },
          { k: 'Invoiced since', v: '+' + money(e.llego) },
          { k: 'On the shelf', v: money(e.total), total: true }
        ],
        nota: e.sin ? e.sin + (e.sin === 1 ? ' item has no price and is left out.' : ' items have no price and are left out.') : '',
        ok: 'Got it'
      });
      return;
    }
    const cuando = e.conteo ? fechaFmt('en-US', { timeZone: 'America/New_York',
      weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(e.conteo)).replace(',', '') : '';
    D.avisar({
      titulo: 'On the shelf · ' + money(e.total),
      icono: 'ti-building-warehouse',
      cuerpo: 'What should be on the shelf now, at your unit prices.',
      filas: [
        { k: 'Counted' + (cuando ? ' ' + cuando : ''), v: money(e.contado) },
        { k: 'Arrived since', v: '+' + money(e.llego) },
        { k: 'Sold in Toast since', v: '\u2212' + money(e.vendido) },
        { k: 'On the shelf now', v: money(e.total), total: true }
      ],
      nota: e.sin ? e.sin + (e.sin === 1 ? ' item has no price and is left out.' : ' items have no price and are left out.') : '',
      ok: 'Got it'
    });
  }

  // Los puntos siguen al dedo. Es la unica confirmacion de cuantas
  // tarjetas hay y en cual estas; sin ellos, el asomo de la siguiente
  // dice que hay mas pero no cuantas.
  function puntos(host) {
    const rail = host.querySelector('#mhRail');
    const dots = host.querySelector('#mhDots');
    if (!rail || !dots) return;
    rail.addEventListener('scroll', () => {
      const hijos = Array.from(rail.children);
      if (!hijos.length) return;
      const centro = rail.scrollLeft + rail.clientWidth / 2;
      let mejor = 0, dist = Infinity;
      hijos.forEach((c, i) => {
        const d = Math.abs((c.offsetLeft + c.offsetWidth / 2) - centro);
        if (d < dist) { dist = d; mejor = i; }
      });
      Array.from(dots.children).forEach((d, i) => d.classList.toggle('on', i === mejor));
    }, { passive: true });
  }

  // Lo llama quien termina de cargar datos: el Home se pinta antes de
  // que lleguen el inventario y las ordenes, y sin esto se queda con los
  // huecos puestos hasta que cambias de pestaña y vuelves.
  if (window.BarStockTransferConfirm) window.BarStockTransferConfirm.alCambiar(() => refresh());
  if (window.BarStockOrdersSwitch) window.BarStockOrdersSwitch.alCambiar(() => refresh());
  if (window.BarStockGroceries) window.BarStockGroceries.alCambiar(() => refresh());
  if (window.BarStockGroceriesCount) window.BarStockGroceriesCount.alCambiar(() => refresh());
  if (window.BarStockGroceriesOrder) window.BarStockGroceriesOrder.alCambiar(() => refresh());
  function refresh() {
    const host = document.querySelector('.m-screen[data-screen="home"]');
    if (host && host.classList.contains('on')) render(host);
    avisarOyentes();
  }

  // ── Quien más escucha: el Home del escritorio (2026-11-25) ──────────
  //
  // El escritorio pinta sus propias tarjetas (desk-home.js) con los
  // MISMOS datos de aquí: las tarjetas de tarjetas(), las cifras, las
  // ventas. Se entera de que algo cambió por aquí, en el mismo sitio en
  // que se entera el Home del teléfono: dos caminos para enterarse
  // acabarían diciendo cosas distintas.
  const _oyentes = new Set();
  function avisarOyentes() {
    _oyentes.forEach(fn => { try { fn(); } catch (e) { console.warn('[home] oyente', e); } });
  }
  if (window.BarStockLiveCache) window.BarStockLiveCache.alCambiar(refresh);
  // La cifra de "To buy · N" cambió (alguien añadió o quitó algo).
  if (window.BarStockEvents && window.BarStockEvents.on) window.BarStockEvents.on('toBuyCounted', refresh);
  // Alguien fijó o soltó productos de "Running out first" (Edit order):
  // los tres de la tarjeta siguen ese orden.
  if (window.BarStockEvents && window.BarStockEvents.on) window.BarStockEvents.on('runningOutOrder', refresh);

  // ── Esperar a que lleguen los datos ──────────────────────────────────
  //
  // Esto apareció al arreglar la entrada por Home. Antes el Home no se
  // pintaba hasta que tocabas la casa, y para entonces ya había cargado
  // todo; ahora se pinta al arrancar, con el inventario y Pour·IQ aún en
  // camino, y se quedaba con media pantalla hasta que la tocabas.
  //
  // Se vigila una FIRMA de lo que el Home necesita en vez de engancharse
  // a un evento. No hay ninguno que diga "ya está todo": los que hay son
  // de cambios en vivo, y la carga inicial pasa por varios caminos
  // asíncronos distintos. Engancharse a uno sería arreglar el camino que
  // probé hoy y dejar rotos los otros.
  //
  // Se apaga solo: en cuanto la firma se queda quieta un rato, o a los
  // VIGILA_MAX, deja de mirar. Un intervalo eterno en el móvil es
  // batería que se va sin que nadie lo pida.

  const VIGILA_CADA = 400;
  const VIGILA_MAX = 25000;
  const QUIETO_BASTA = 6;        // 6 vueltas sin cambio = ya cargó

  let _reloj = null, _firma = null, _quieto = 0, _desde = 0;

  function firma() {
    const m = (window.state && window.state.master) || [];
    const p = window.parAdjustments;
    const g = gasto(), v = estante();
    const S = window.BarStockCountSession;
    let c = '-';
    try {
      if (S && S.exists && S.exists()) {
        c = (S.size ? S.size() : 0) + (S.isPaused && S.isPaused() ? 'p' : '');
      }
    } catch (e) {}
    return [
      m.length,
      p && p.size ? p.size : 0,
      g ? g.total : '-',
      v ? v.total : '-',
      c
    ].join('|');
  }

  function vigilar() {
    if (_reloj) return;
    _firma = firma(); _quieto = 0; _desde = Date.now();
    _reloj = setInterval(() => {
      const f = firma();
      if (f !== _firma) { _firma = f; _quieto = 0; refresh(); }
      else _quieto++;
      if (_quieto >= QUIETO_BASTA || Date.now() - _desde > VIGILA_MAX) {
        clearInterval(_reloj); _reloj = null;
      }
    }, VIGILA_CADA);
  }

  // Lo que el escritorio lee para su Home: los mismos números, sin
  // pintar nada. Pedirlos pone en marcha las mismas cargas que pintar el
  // Home del teléfono (el LIVE, Toast, las facturas, los precios).
  function datos() {
    if (window.BarStockLiveCache) window.BarStockLiveCache.cargar();
    if (!_pidiendoVentas) cargarVentas();
    return { saludo: saludo(), tarjetas: tarjetas(), cifras: cifras().partes, ventas: _ventas, tripleseat: semanaEventos() };
  }

  window.BarStockMobileHome = {
    render, refresh, datos, vigilar, detalleEstante, saludo,
    // Las piezas que el Home de HouStock (mobile-houstock.js) usa tal cual:
    // la píldora de la locación, una cifra y una tarjeta grande.
    piezas: { pildora, abrirLocs, htmlCifra, pintarTarjeta, atarTarjetas },
    // La lista de locaciones que ya leyó la píldora (o null): la pantalla
    // de cambiar de locación sale con sus tarjetas sin volver a pedirla.
    locaciones: () => (Array.isArray(_locs) && _locs.length ? _locs : null),
    // "On the shelf" en dinero, la MISMA cuenta para el Inventory del
    // escritorio: con el mismo nombre decía lo contado y el Home el LIVE
    // (Axel, 2026-11-26: "no es el mismo money on the shelf").
    estante,
    // La semana de TripleSeat, para saber si aquí se puede preguntar.
    semanaEventos,
    sincronizarHoy: () => sincronizarHoy(null),
    // La línea de Sold: lo normal o el año pasado (lámina C del 2026-12-16).
    engancharVs,
    // La cifra de MarginEdge en el escritorio: su Sync (el mismo de
    // aquí, sin botón propio: el avance llega por alSync) y lo que dice
    // la hoja de "Spent this cycle" (facturas, líneas sin botella,
    // precios cambiados, cuándo se habló con MarginEdge).
    sincronizarGasto: () => sincronizarMarginEdge(null, null),
    estadoGasto: () => ({
      sincronizando: _sincronizando, avance: _avanceSync, error: _errorSync,
      entregas: _entregas, precios: _precios || 0, total: (gasto() || {}).total || 0,
      desde: (() => { const W = window.BarStockWeeklyCycle; return (W && W.resetAt && W.fmtDate && W.resetAt()) ? W.fmtDate(W.resetAt()) : ''; })(),
      hace: (_entregas && _entregas.revisado) ? hace(_entregas.revisado) : ''
    }),
    alSync(fn) { _oyentesSync.add(fn); return () => _oyentesSync.delete(fn); },
    filasGasto: () => filasGasto(_entregas, _precios),
    // Tras actualizar precios en el escritorio: volver a contar los que
    // esperan, para que "N to fix" y Review dejen de decirlo.
    releerPrecios: () => { _preciosLeidos = false; cargarPrecios(); },
    alCambiar(fn) { _oyentes.add(fn); return () => _oyentes.delete(fn); },
    // La semana del ciclo día por día (la cuenta de la tarjeta del ciclo
    // del escritorio), para las pruebas.
    _diasDelCiclo: diasDelCiclo, _atrasoDe: atrasoDe,
    _ordenesDelCiclo: ordenesDelCiclo,
    // La tarjeta de Toast, pintada en otra caja (el Home del escritorio).
    ventas: (caja, repintar, opts) => pintarVentasEn(caja, repintar || (() => pintarVentasEn(caja, null, opts)), opts)
  };

  // El "Do we have…" que se escribe solo: se para al salir del Home y
  // vuelve a andar aquí. Tras el render, que es quien pone la barra.
  function vivo() { if (window.BarStockBuscadorVivo) window.BarStockBuscadorVivo.mirar(); }

  function registrar() {
    if (!window.BarStockMobile) return;
    window.BarStockMobile.register({
      id: 'home', icon: 'ti-home', label: 'Home', tab: true, orden: 10,
      mount(host) { render(host); vigilar(); vivo(); },
      show(host) { render(host); vigilar(); vivo(); },  // el estado del ciclo cambia
      regresar(host) { render(host); vigilar(); vivo(); },
      refrescar(host) { render(host); }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', registrar);
  else registrar();
})();
