(() => {
  if (window.BarStockMobile) return;

  // ── El armazón de la app móvil ───────────────────────────────────────
  //
  // Barra de pestañas abajo, botón de escanear, y un sitio donde vivir
  // para las pantallas que sólo existen en el teléfono.
  //
  // ── Nada de esto pasa en escritorio ──────────────────────────────────
  //
  // El armazón se monta sólo por debajo de ANCHO px, y se desmonta
  // entero si la ventana crece. No es una decisión estética: la app de
  // escritorio funciona y lleva meses afinándose. Un módulo nuevo que
  // pueda tocarla es un riesgo que no hace falta correr.
  //
  // ── Cómo se añade una pantalla ───────────────────────────────────────
  //
  //   BarStockMobile.register({
  //     id: 'home',
  //     icon: 'ti-home',            // icono de la pestaña
  //     label: 'Home',
  //     tab: true,                  // ¿sale en la barra?
  //     orden: 10,                  // posición
  //     mount(host) { ... },        // una vez, al entrar la primera vez
  //     show(host) { ... },         // cada vez que se entra
  //     badge() { return 3; }       // opcional, puntito en la pestaña
  //   });
  //
  // O para mandar a una sección que YA existe en el escritorio:
  //
  //   BarStockMobile.register({ id:'inventory', seccion:'inventory', ... });
  //
  // Registrar es lo único que hace falta: la barra se dibuja sola a
  // partir de lo registrado. Añadir una pestaña no toca este archivo, y
  // por eso no hay ninguna lista de pantallas escrita a mano en ningún
  // sitio — que es como empiezan los desajustes entre el botón y lo que
  // abre.

  const ANCHO = 640;

  const _pant = new Map();   // id -> definicion
  let _activa = null;
  let _sinPestana = false;   // ver sinPestana()
  let _montado = false;
  let _entrado = false;      // ¿ya se decidió por dónde se entra?
  let _host = null;          // contenedor de las pantallas propias
  let _barra = null;
  let _banda = null;         // el encabezado fijo, común a todas

  const esMovil = () => window.matchMedia('(max-width: ' + ANCHO + 'px)').matches;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  // ── Registro ─────────────────────────────────────────────────────────

  function register(def) {
    if (!def || !def.id) return;
    _pant.set(def.id, Object.assign({ tab: false, orden: 100 }, def));
    if (_montado) { pintarBarra(); entrada(); }
  }

  // Cambiar cómo se llama una pestaña, o quitarla, sin volver a
  // registrarla (Orders pasa a Invoices con el switch de la locación).
  function ajustar(id, cambio) {
    const p = _pant.get(id);
    if (!p) return;
    Object.assign(p, cambio);
    if (_montado) pintarBarra();
  }

  // En HouStock (lado.js) la barra es otra: sale de lo que cada pantalla
  // diga en `hou` (su nombre, su sitio, `si` para no salir sin permiso y
  // `abre` si entrar es más que ir). `houEn`: qué pestaña se enciende en
  // una pantalla que no es pestaña (o una función que lo dice).
  const enHou = () => { const L = window.BarStockLado; return !!L && L.actual() === 'house'; };
  function tabs() {
    const hou = enHou();
    return Array.from(_pant.values())
      .filter(p => (hou ? p.hou && (!p.hou.si || p.hou.si()) : p.tab))
      .map(p => (hou ? Object.assign({}, p, p.hou) : p))
      .sort((a, b) => a.orden - b.orden);
  }
  function encendida(id) {
    const p = _pant.get(id);
    const de = p && enHou() ? p.houEn : null;
    return (typeof de === 'function' ? de() : de) || id;
  }

  // ── Montaje ──────────────────────────────────────────────────────────

  // ── La banda ─────────────────────────────────────────────────────────
  //
  // Vive aquí y no en el Home porque tiene que estar en TODAS las
  // pantallas, también en las que son secciones del escritorio. Mientras
  // la pintaba el Home sólo existía en el Home, y al entrar a Buscar o a
  // Inventario desaparecía.
  //
  // Va fija: el contenido pasa por debajo. Por eso lleva su propio
  // desenfoque — el velo de .m-screens está detrás del contenido, no
  // delante, así que sin esto se leería el texto a través de la banda.
  function pildoraInvitado() {
    const G = window.BarStockGuest;
    if (!G || !G.activo()) return '';
    return '<span class="m-guest-pill" role="status">Bartender Mode</span>';
  }

  function montarBanda() {
    _banda = document.createElement('header');
    _banda.id = 'mBand';
    _banda.className = 'm-band';
    // La escalera del desenfoque progresivo. Cuatro capas vacías: cada
    // una desenfoca más que la anterior y la CSS la recorta a su
    // franja con una máscara. Van primero en el DOM para que el logo y
    // los botones queden por encima.
    _banda.innerHTML =
      '<span class="m-blur" aria-hidden="true">' +
        '<i></i><i></i><i></i><i></i>' +
      '</span>' +
      // El punto es un círculo, no un carácter. Ver el brandbook: es la
      // regla que más se incumple.
      // "Stock" va en su propio <b> para poder teñirlo aparte: lleva el
      // degradado de verde a azul que acaba en el punto. Es un <b> sin
      // peso extra —el wordmark entero ya es 800— y no un <span>,
      // porque así el texto copiado sigue diciendo "BarStock".
      '<span class="m-logo">Bar<b class="m-logo-st">Stock</b>' +
        '<i class="m-logo-dot"></i><em>PRO</em></span>' +
      // Sin boton de luna: en el telefono el modo claro no existe (ver
      // la cabecera de mobile-app.css). Un boton que no hace nada es
      // peor que no tener boton.
      // Un botón a cada lado del logo: Counts a la izquierda, la
      // campana a la derecha.
      //
      // ── Sin botón de Ajustes ───────────────────────────────────────
      //
      // Hubo un perfil a la derecha que llevaba a Ajustes. Axel lo quitó:
      // Ajustes ya se abre desde More → Settings (mobile-tabs.js), y dos
      // caminos a la misma pantalla en la misma vista son uno de sobra.
      // La campana ocupó su esquina y la banda quedó simétrica.
      '<span class="m-band-izq">' +
        // Counts (antes Time Machine; Axel, 2026-11-29): el mismo botón,
        // con el nombre y el icono de Counts del escritorio, la lista
        // numerada (opción H): el reloj "me da la hora", no los conteos.
        // "Time Machine" se queda para los respaldos de antes de borrar.
        '<button type="button" class="m-ico" id="mTime" aria-label="Counts">' +
          '<i class="ti ti-list-numbers" aria-hidden="true"></i></button>' +
      '</span>' +
      // El grupo de la derecha. Nace vacío: la campana la mete
      // mobile-notif.js cuando arranca.
      '<span class="m-band-ico"></span>' +
      // El bartender invitado (src/guest.js): "BARTENDER MODE" bajo el
      // logo o el título, DENTRO de la banda, en todas las pantallas
      // (Axel, 2026-11-13, opción A). Colgaba por debajo de la banda y
      // tapaba las pestañas de Orders. Va en la banda porque la banda
      // está siempre; en cada pantalla habría que acordarse de ponerla.
      pildoraInvitado();
    // Al principio del body: así el bloqueo de la pantalla de entrada
    // (body.auth-locked > *) también la tapa, como a todo lo demás.
    document.body.insertBefore(_banda, document.body.firstChild);

    // Counts es una pantalla (mobile-counts.js): el botón la abre o la
    // cierra. Dentro, la banda pone su atrás en este mismo sitio.
    const tm = _banda.querySelector('#mTime');
    if (tm) tm.onclick = () => {
      // En HouStock, sus conteos: los del bar no son de ese lado.
      if (enHou()) { ir('groceries'); return; }
      if (window.BarStockMobileCounts) window.BarStockMobileCounts.alternar();
    };
  }

  function montar() {
    if (_montado || !esMovil()) return;

    montarBanda();

    _host = document.createElement('div');
    _host.id = 'mScreens';
    _host.className = 'm-screens hidden';
    document.body.appendChild(_host);

    // La misma escalera de desenfoque que la banda de arriba, abajo.
    // Cuatro capas vacías (eran seis hasta el 2026-12-16, ver .m-blur):
    // cada una desenfoca más que la anterior y la
    // CSS la recorta a su franja. Va ANTES de la barra en el DOM y
    // con menos z-index — es el suelo sobre el que la barra se apoya,
    // no parte de ella, y así la barra no se desenfoca a sí misma.
    const suelo = document.createElement('div');
    suelo.id = 'mFloor';
    suelo.className = 'm-floor';
    suelo.setAttribute('aria-hidden', 'true');
    suelo.innerHTML = '<i></i><i></i><i></i><i></i>';
    document.body.appendChild(suelo);

    _barra = document.createElement('nav');
    _barra.id = 'mTabs';
    _barra.className = 'm-tabs';
    _barra.setAttribute('role', 'tablist');
    document.body.appendChild(_barra);

    document.body.classList.add('m-shell');
    _montado = true;
    bloquearZoom(true);
    vigilarTeclado(true);
    gestos(true);
    pintarBarra();
    // El logo de este lado y el gesto de cambiar (mobile-houstock.js).
    if (window.BarStockMobileHouStock) window.BarStockMobileHouStock.montada(_banda);
    entrada();
  }

  // ── Por dónde se entra ───────────────────────────────────────────────
  //
  // Se entra por Home. Si alguien llega con una sección ya abierta —un
  // enlace, una recarga a media faena— se respeta: cambiarle la pantalla
  // a alguien que estaba en algo es peor que no tener Home.
  //
  // Esto NO puede decidirse una sola vez al montar. El armazón y las
  // pantallas cuelgan los dos de DOMContentLoaded, y el <script> del
  // armazón va primero, así que al montar todavía no hay ningún 'home'
  // registrado: la comprobación salía que no, no se entraba a ninguna
  // parte, y se quedaba viéndose la página de escritorio hasta que
  // tocabas el icono de la casa. Por eso se reintenta cada vez que algo
  // se registra, y _entrado garantiza que ocurra una vez y no más.
  function entrada() {
    if (!_montado || _entrado) return;

    const abierta = document.querySelector('.card.section-card.bs-active-section');
    if (abierta) { _entrado = true; marcarActiva(null); return; }

    // Todavía sin Home: no es un fallo, es que su script aún no corrió.
    // Se vuelve por aquí en cuanto se registre.
    // Quien sólo tiene HouStock entra en el suyo: el del bar ni se monta.
    const L = window.BarStockLado;
    if (!_pant.has(L && L.solo() ? L.HOME : 'home')) return;

    _entrado = true;
    ir('home');
  }

  // ── Nada de pellizcar para ampliar ───────────────────────────────────
  //
  // `touch-action: manipulation` ya mata el zoom del doble toque, pero
  // NO el del pellizco, y con el pellizco la app se mueve de sitio y
  // deja de parecer una app.
  //
  // No se hace con `user-scalable=no` en el viewport a propósito: esa
  // meta es global y le quitaría el zoom también al iPad, que ve la
  // tabla del escritorio y ahí sí hace falta. Esto va en JavaScript y
  // sólo mientras el armazón está montado.
  //
  // Dos frentes porque son dos navegadores: `gesturestart` y compañía
  // son de Safari, y el `touchmove` con dos dedos es para Chrome en
  // Android, que no dispara los otros.
  //
  // Lo pagamos en accesibilidad: quien necesite agrandar para leer ya
  // no puede. Es una decisión, no un descuido.
  function sinPellizco(e) { e.preventDefault(); }
  function sinDosDedos(e) { if (e.touches && e.touches.length > 1) e.preventDefault(); }

  // ── Con el teclado abierto, la barra estorba ─────────────────────────
  //
  // En iOS un elemento fijo se queda pegado al borde de la ventana
  // VISIBLE, y al abrirse el teclado esa ventana encoge: la barra sube
  // con ella y deja un escalón debajo. Pelear contra eso es pelear
  // contra el sistema.
  //
  // Se esconde y ya. Mientras escribes no vas a cambiar de pestaña, y
  // la pantalla gana cinco centímetros justo cuando menos tiene.
  function conTeclado(si) {
    document.body.classList.toggle('m-kb', si);
  }
  // Sólo si el campo SIGUE teniendo el foco. La cortina de cambiar de
  // locación y la llegada de una versión sueltan el foco en el acto,
  // dentro del mismo aviso: el de "lo soltó" llegaba aquí ANTES que el
  // de "lo recibió", y la barra se quedaba escondida para siempre (Axel,
  // 2026-12-03, en video: el Home sin barra tras cambiar de locación).
  function alEnfocar(e) {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') && document.activeElement === t) conTeclado(true);
  }
  function alSalir(e) {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) conTeclado(false);
  }

  function bloquearZoom(si) {
    const m = si ? 'addEventListener' : 'removeEventListener';
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(ev =>
      document[m](ev, sinPellizco, { passive: false }));
    document[m]('touchmove', sinDosDedos, { passive: false });
  }

  function vigilarTeclado(si) {
    const m = si ? 'addEventListener' : 'removeEventListener';
    document[m]('focusin', alEnfocar);
    document[m]('focusout', alSalir);
    if (!si) conTeclado(false);
  }

  function desmontar() {
    if (!_montado) return;
    if (_host) _host.remove();
    if (_barra) _barra.remove();
    if (_banda) _banda.remove();
    _host = _barra = _banda = null;
    _activa = null;
    _montado = false;
    _entrado = false;
    bloquearZoom(false);
    vigilarTeclado(false);
    gestos(false);
    document.body.classList.remove('m-shell');
    document.body.classList.remove('m-on');
    // Las pantallas propias se quedan sin dibujar; las secciones del
    // escritorio nunca se tocaron, asi que no hay nada que restaurar.
  }

  // ── La barra ─────────────────────────────────────────────────────────

  // ── Los iconos de la barra ───────────────────────────────────────────
  //
  // Axel, 2026-12-13, lámina "Bottom menu icons": eligió una mezcla y la
  // mandó en captura. Home es la tarjeta de arriba del Home con su
  // gráfica y los puntos del carrusel (una casa se confundía con More),
  // Inventory una botella con una copa de cóctel, el escáner un código de
  // barras, Orders un camión y More tres rayas, todo con el mismo grosor
  // de línea (eligió "Even").
  //
  // Van dibujados aquí y no como glifos de Tabler porque la botella con
  // copa y la tarjeta no existen en la fuente, y el código de barras de
  // Tabler no es el de la lámina (lleva cuadritos, no cuatro barras).
  // Con los cinco iguales se ven del mismo grosor; mezclar glifos y SVG
  // los dejaba desparejos.
  //
  // Una pestaña que no esté aquí sigue con su `icon` de Tabler, así que
  // registrar una nueva no obliga a dibujarla.
  //
  // Los puntos del Home van más gruesos (2.8): un punto es un trazo de
  // largo casi cero y a 2 se pierde. Lleva su propio stroke-width para
  // que el engrosado de la pestaña activa (en el <svg>, por CSS) no lo
  // toque.
  const ICONOS = {
    home:
      '<path d="M5.5 3.5h13a2.5 2.5 0 0 1 2.5 2.5v8a2.5 2.5 0 0 1 -2.5 2.5h-13a2.5 2.5 0 0 1 -2.5 -2.5v-8a2.5 2.5 0 0 1 2.5 -2.5z"/>' +
      '<path d="M7 12.5l3 -3l2.5 2l4.5 -4.5"/>' +
      '<path d="M7.5 20.5h.01M16.5 20.5h.01M10.5 20.5h3" stroke-width="2.8"/>',
    inventory:
      '<path d="M6.2 3h2.6M6.5 3v3.2c0 .7 -.4 1.3 -1.1 2.2c-.7 .9 -1.4 2 -1.4 3.6v7.5a1.5 1.5 0 0 0 1.5 1.5h3a1.5 1.5 0 0 0 1.5 -1.5v-7.5c0 -1.6 -.7 -2.7 -1.4 -3.6c-.7 -.9 -1.1 -1.5 -1.1 -2.2v-3.2M4 14.5h6"/>' +
      '<path d="M13.2 9h7.6l-3.8 4.8zM17 13.8v6.5M14.5 20.5h5"/>',
    orders:
      '<path d="M5 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M15 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/>' +
      '<path d="M5 17h-2v-11a1 1 0 0 1 1 -1h9v12m-4 0h6m4 0h2v-6h-8m0 -5h5l3 5"/>',
    invoices:
      '<path d="M14 3v4a1 1 0 0 0 1 1h4"/>' +
      '<path d="M17 21h-10a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2z"/>' +
      '<path d="M9 7h1M9 13h6M13 17h2"/>',
    more:
      '<path d="M4 6h16M4 12h16M4 18h16"/>',
    // Las de HouStock: la lista y, en el centro, contar con una tabla de
    // conteo en vez del código de barras: allí no se escanea.
    caja:
      '<path d="M12 3l8 4.5v9l-8 4.5l-8 -4.5v-9zM12 12l8 -4.5M12 12v9M12 12l-8 -4.5M16 5.25l-8 4.5"/>',
    cuenta:
      '<path d="M9 5h-2a2 2 0 0 0 -2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-12a2 2 0 0 0 -2 -2h-2"/>' +
      '<path d="M9 3h6v4h-6zM9 14l2 2l4 -4"/>',
    scan:
      '<path d="M4 7v-1a2 2 0 0 1 2 -2h2M4 17v1a2 2 0 0 0 2 2h2M16 4h2a2 2 0 0 1 2 2v1M16 20h2a2 2 0 0 0 2 -2v-1"/>' +
      '<path d="M8 9v6M11 9v6M14 9v6M16.5 9v6"/>'
  };

  function iconoSvg(id) {
    const d = Object.prototype.hasOwnProperty.call(ICONOS, id) ? ICONOS[id] : '';
    if (!d) return '';
    return '<svg class="m-ico-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor"' +
      ' stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      d + '</svg>';
  }


  function pintarBarra() {
    if (!_barra) return;
    const lista = tabs();

    const boton = (p) => {
      const n = typeof p.badge === 'function' ? (p.badge() || 0) : 0;
      // La etiqueta se PINTA, ya no vive sólo en el aria-label. Un
      // icono solo obliga a adivinar: el cubo es Inventory y el carrito
      // Orders si ya lo sabes, y si no, lo descubres entrando.
      //
      // Va también en la pestaña activa. Quitársela —que es como se
      // veía en la captura— rompe la retícula: al cambiar de sección
      // una palabra aparece y otra desaparece, y ese salto se ve.
      const etiqueta = p.label || p.id;
      const on = !_sinPestana && encendida(_activa) === p.id;
      return `<button type="button" class="m-tab${on ? ' on' : ''}"
                      data-m="${esc(p.id)}" role="tab"
                      aria-selected="${on}" aria-label="${esc(etiqueta)}">
                ${iconoSvg(p.dibujo || p.id) || `<i class="ti ${esc(p.icon || 'ti-point')}" aria-hidden="true"></i>`}
                <span class="m-tab-lab">${esc(etiqueta)}</span>
                ${n ? '<span class="m-dot"></span>' : ''}
              </button>`;
    };

    // ── El escáner va en el CENTRO ──────────────────────────────────
    //
    // Antes colgaba del extremo derecho, fuera de la barra. Es la
    // acción más frecuente del teléfono y estaba en la esquina peor
    // alcanzable del pulgar derecho; en el centro llega cualquiera.
    //
    // La barra se parte por la mitad y deja un hueco: el círculo se
    // apoya encima y la barra parece salir de él hacia los lados. El
    // corte sale de cuántas pestañas haya, no de una lista a mano.
    const mitad = Math.ceil(lista.length / 2);
    const hou = enHou() && window.BarStockMobileHouStock ? window.BarStockMobileHouStock.boton() : null;

    _barra.innerHTML =
      '<div class="m-tabs-bar">' +
        lista.slice(0, mitad).map(boton).join('') +
        '<span class="m-tabs-hole" aria-hidden="true"></span>' +
        lista.slice(mitad).map(boton).join('') +
      '</div>' +
      // ── El latido ───────────────────────────────────────────────
      //
      // Pulsa SOLO si hay un conteo a medias, y por eso significa algo:
      // es la señal de "te dejaste algo abierto". Un botón que late
      // siempre es decoración, y a los dos minutos deja de verse.
      //
      // Va en los dos estados, verde y apagado. El caso que más
      // importa es justo el apagado: el ciclo ya está cerrado, el
      // botón está gris, y aún así quedó un conteo colgando. Hoy eso
      // no tiene ninguna señal en la barra.
      //
      // Se pregunta por `exists()`, que es false con la sesión recién
      // creada y vacía: abrir el escáner y cerrarlo sin contar nada no
      // deja el botón parpadeando.
      '<button type="button" class="m-fab' + ((hou ? hou.activo : escaneo().activo) ? '' : ' off') +
              ((hou ? hou.aMedias : hayConteo()) ? ' pulsa' : '') + '"' +
              ' id="mFab" aria-label="' + (hou ? esc(hou.nombre) : 'Scan and count') + '">' +
        (iconoSvg(hou ? 'cuenta' : 'scan') || '<i class="ti ti-scan" aria-hidden="true"></i>') +
      '</button>';

    _barra.querySelectorAll('.m-tab').forEach(b => {
      const t = lista.find(p => p.id === b.dataset.m);
      b.onclick = () => (t && t.abre ? t.abre() : ir(b.dataset.m));
    });

    const fab = _barra.querySelector('#mFab');
    if (fab && hou) fab.onclick = hou.tocar;
    else if (fab) fab.onclick = async () => {
      // Apagado no es inerte: explica POR QUÉ y ofrece el camino. Un
      // boton que no hace nada al tocarlo se lee como roto.
      //
      // El mensaje viene partido en titulo, detalle y consecuencia,
      // porque el diálogo de la app los distingue. Antes era una sola
      // cadena con saltos de línea: lo único que cabe en un
      // `confirm()`.
      const e = escaneo();
      if (!e.activo) {
        const d = e.dialogo;
        if (!d) return;
        const D = window.BarStockDialog;
        if (!D) { if (window.confirm(d.titulo)) ir('cycle'); return; }
        if (d.soloAviso) { D.avisar(d); return; }
        if (await D.confirmar(d)) ir('cycle');
        return;
      }
      // El escaner es el mismo de siempre. Esta app no reimplementa el
      // conteo: es lo que mejor funciona y lo que mas ha costado.
      if (window.BarStockScanCount && window.BarStockScanCount.open) window.BarStockScanCount.open();
      else if (typeof window.openScanCount === 'function') window.openScanCount();
    };
  }

  // Lo contesta mobile-cycle, que es quien sabe qué es un ciclo. Si ese
  // archivo no cargara, el botón se queda encendido: más vale un botón
  // de más que bloquear la acción principal del teléfono porque faltó
  // un script.
  // ¿Quedó un conteo a medias? Lo contesta la sesión, que es quien lo
  // sabe. Si el módulo no cargó se dice que no: un botón quieto de más
  // es mejor que uno latiendo sin motivo.
  function hayConteo() {
    const S = window.BarStockCountSession;
    if (!S || typeof S.exists !== 'function') return false;
    try { return !!S.exists(); } catch (e) { return false; }
  }

  function escaneo() {
    // El bartender invitado (src/guest.js) no cuenta: el candado no deja
    // guardar nada, así que contar sería trabajo que se pierde al cerrar.
    // Axel, 2026-11-13: "aún pueden tomar inventario desde el botón
    // verde, debería estar bloqueado". El botón va en su estado apagado
    // de siempre y, al tocarlo, dice por qué; no lleva al ciclo.
    const G = window.BarStockGuest;
    if (G && G.activo && G.activo()) {
      return { activo: false, dialogo: {
        titulo: 'Counting is off in Bartender Mode.',
        cuerpo: 'You can see everything and edit recipes. The bar team does the count.',
        soloAviso: true
      } };
    }
    // Sin "Count inventory" (roles, 2026-11-13): lo mismo, para cualquiera.
    // Dice "your account" y no "your role": desde las excepciones por
    // persona (también a un Owner, 2026-11-17) puede no ser cosa del rol.
    if (G && G.puede && !G.puede('contar')) {
      return { activo: false, dialogo: {
        titulo: 'Counting is off for your account.',
        cuerpo: 'Ask the owner if you need to count.',
        soloAviso: true
      } };
    }
    const C = window.BarStockMobileCycle;
    if (!C || typeof C.escaneo !== 'function') return { activo: true };
    try { return C.escaneo() || { activo: true }; }
    catch (e) { return { activo: true }; }
  }

  // ── Una pantalla encima que no es de ninguna pestaña ────────────────
  //
  // Axel, 2026-11-15, con Running out abierta desde el Home: la barra
  // dejaba "Home" encendido, "dando a entender que estamos en home
  // cuando no es así". Las pantallas que no son pestaña y pasan por ir()
  // (Search, Quick order, Settings) ya salían sin ninguna encendida; las
  // que van ENCIMA de otra (la revisión de Running out) no pasan por
  // ir(), y la barra seguía marcando la de debajo. Esas lo dicen con
  // sinPestana(true) y la barra no enciende ninguna hasta que se cierran
  // (sinPestana(false)) o se toca una pestaña: ir() lo quita siempre.
  // `_activa` NO cambia: sigue siendo la pantalla de debajo, la que
  // vuelve al cerrar.
  function marcarActiva(id) {
    _activa = id;
    pintarMarcas();
  }
  function pintarMarcas() {
    if (!_barra) return;
    _barra.querySelectorAll('.m-tab').forEach(b => {
      const on = !_sinPestana && b.dataset.m === encendida(_activa);
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
    });
  }
  function sinPestana(si) {
    _sinPestana = !!si;
    pintarMarcas();
  }

  // Lo llaman las pantallas cuando su contador cambia, para que el
  // puntito aparezca sin tener que repintar la barra entera desde fuera.
  function refrescarBadges() { if (_montado) pintarBarra(); }

  // ── Navegar ──────────────────────────────────────────────────────────

  // ── De dónde vengo ───────────────────────────────────────────────────
  //
  // Las pantallas que no son pestaña —Ajustes, Historial— se abren
  // desde otro sitio y hay que poder volver a ese sitio. Sin esto, se
  // entraba a Ajustes desde More y no había salida: ninguna pestaña
  // está encendida y el gesto del borde tampoco sirve, porque el panel
  // raíz no tiene a dónde retroceder.
  //
  // Se guarda la anterior y se ofrece `volver()`. Una sola, no una
  // pila: con dos saltos ya estás en una pestaña, que siempre es una
  // salida válida.
  let _anterior = null;

  function volver() {
    const destino = _anterior && _pant.has(_anterior) ? _anterior : 'home';
    _anterior = null;
    ir(destino);
  }

  // ── Volver a donde estaba, tal cual ─────────────────────────────────
  //
  // Axel, 2026-12-25: "si entro al detallado desde un artículo en Trends,
  // el botón atrás debería regresarme a ese artículo en Trends, y en su
  // lugar me regresa a Do we have con una búsqueda en blanco". La ficha
  // vive en Buscar, así que quien la abre desde fuera (abrirItem) pasa por
  // allí. volver() no sirve: llama a show(), que empieza la pantalla de
  // cero, arriba y en su primera pestaña.
  //
  // recordar() se llama ANTES de irse y devuelve cómo volver: la misma
  // pantalla, repintada con lo de ahora (`regresar` si la tiene; si no,
  // `refrescar`, que promete no mover a nadie), con lo rodado y con SU
  // propio atrás. null en el escritorio.
  let _paso = null;   // { en, vuelta }: se está en `en` sólo de paso
  const cajaDe = (id) => (_host ? Array.from(_host.children).find(c => c.dataset.screen === id) : null) || null;

  // Lo rodado dentro de la caja (una lista, un carrusel), por su sitio en
  // el árbol y no por el elemento: repintar los cambia por otros.
  function rodado(caja) {
    const out = [];
    caja.querySelectorAll('*').forEach(e => {
      if (!e.scrollTop && !e.scrollLeft) return;
      const sitio = [];
      for (let x = e; x !== caja; x = x.parentElement) sitio.unshift(Array.prototype.indexOf.call(x.parentElement.children, x));
      out.push({ sitio, y: e.scrollTop, x: e.scrollLeft });
    });
    return out;
  }
  function recordar() {
    if (!_montado || !_host || !_activa) return null;
    // De paso en Buscar con una ficha: el sitio es el de antes.
    if (_paso && _paso.en === _activa) return _paso.vuelta;
    const id = _activa, ant = _anterior, caja = cajaDe(id);
    const y = window.scrollY || 0, dentro = caja ? rodado(caja) : [];
    const vuelta = () => {
      const p = _pant.get(id), c = _montado ? cajaDe(id) : null;
      if (!p || !c || p.seccion) { ir(id); return; }
      cerrarEncima();
      _sinPestana = false;
      _paso = null;
      salirBanda();
      _anterior = ant;
      Array.from(_host.children).forEach(x => x.classList.toggle('on', x === c));
      marcarActiva(id);
      const f = p.regresar || p.refrescar || p.show;
      if (typeof f === 'function') { try { f.call(p, c); } catch (e) { console.warn('[movil] regresar ' + id, e); } }
      window.scrollTo({ top: y });
      dentro.forEach(d => {
        const e = d.sitio.reduce((x, i) => x && x.children[i], c);
        if (e) { e.scrollTop = d.y; e.scrollLeft = d.x; }
      });
    };
    vuelta.id = id;
    return vuelta;
  }
  // La pantalla de ahora sólo es de paso: quien se vaya de aquí a otra
  // (un aviso que abre Trends) no debe volver a ella.
  function dePaso(vuelta) { _paso = vuelta ? { en: _activa, vuelta } : null; }

  function nombreAnterior() {
    const p = _anterior && _pant.get(_anterior);
    return p ? (p.label || '') : '';
  }

  function ir(id) {
    // En el escritorio el armazón del teléfono no está montado, pero las
    // tarjetas del Home (las mismas en los dos, desk-home.js) llaman aquí
    // para ir a Orders o a Inventory. Se le pasa al armazón del
    // escritorio, que abre SU sección: una sola tabla de equivalencias,
    // en desk-shell.js, y no un "si es escritorio" en cada tarjeta.
    if (!_montado) {
      const D = window.BarStockDeskShell;
      if (D && D.desdeMovil) D.desdeMovil(id);
      return;
    }
    // BarStock o HouStock: de qué lado es esta pantalla, y cuál es su Home.
    if (window.BarStockLado) id = window.BarStockLado.destino(id, _pant);
    const p = _pant.get(id);
    if (!p) return;
    cerrarEncima();
    _sinPestana = false;
    salirBanda();

    // Sólo se recuerda al ENTRAR en una pantalla que no es pestaña: al
    // volver a una pestaña no hace falta, y guardarlo siempre haría que
    // "volver" rebotara entre dos.
    const desde = _paso && _paso.en === _activa ? _paso.vuelta.id : _activa;
    _paso = null;
    if (!p.tab && desde && desde !== id) _anterior = desde;

    // Pestaña que apunta a una seccion del escritorio: se usa la
    // navegacion que ya existe en vez de duplicarla. Una segunda forma
    // de abrir una seccion es una segunda forma de que se desincronice.
    if (p.seccion) {
      ocultarPropias();
      if (typeof window.bsOpenSection === 'function') window.bsOpenSection(p.seccion);
      marcarActiva(id);
      window.scrollTo({ top: 0 });
      return;
    }

    // Pantalla propia: se cierra lo del escritorio y se enseña la suya.
    if (typeof window.bsCloseSection === 'function') {
      try { window.bsCloseSection(); } catch (e) {}
    }

    // Se busca entre los hijos en vez de con un selector: los id son
    // nuestros, pero un selector obliga a escapar y CSS.escape es una
    // dependencia que no hace falta para recorrer cinco elementos.
    let caja = Array.from(_host.children).find(c => c.dataset.screen === id);
    if (!caja) {
      caja = document.createElement('div');
      caja.className = 'm-screen';
      caja.dataset.screen = id;
      _host.appendChild(caja);
      if (typeof p.mount === 'function') {
        try { p.mount(caja); } catch (e) { console.warn('[movil] mount ' + id, e); }
      }
    }

    _host.classList.remove('hidden');
    // La pagina de siempre se esconde: el contenedor de las pantallas
    // propias cuelga del body, asi que sin esto el Home nuevo se
    // dibujaba DEBAJO del viejo en vez de sustituirlo.
    //
    // Se hace con una clase en el body y la regla vive en la media
    // query, no con un style inline: asi en escritorio es imposible
    // que algo esconda la app aunque este modulo se ejecute por error.
    document.body.classList.add('m-on');
    Array.from(_host.children).forEach(c => c.classList.toggle('on', c === caja));
    if (typeof p.show === 'function') {
      try { p.show(caja); } catch (e) { console.warn('[movil] show ' + id, e); }
    }

    marcarActiva(id);
    window.scrollTo({ top: 0 });
  }

  // ── Tiempo real ──────────────────────────────────────────────────────
  //
  // Del teléfono al escritorio funcionaba porque el escritorio se
  // repinta con su propio render(). Al revés no: cada pantalla del
  // teléfono se pintaba al entrar y ahí se quedaba, así que un cambio
  // hecho en el ordenador no se veía hasta salir y volver.
  //
  // Se suscribe AQUÍ y no en cada módulo. Son los mismos dos eventos
  // para todos, y repetir la suscripción en cinco sitios es garantizar
  // que la sexta pantalla que se escriba se olvide de hacerlo.
  //
  // Cada pantalla decide QUÉ significa refrescarse con `refrescar`. No
  // se llama a `show` porque algunas lo usan para volver a su estado
  // inicial —Buscar te sacaría de la ficha abierta— y refrescar no
  // puede mover a nadie de donde está.
  function refrescarActiva() {
    if (!_montado || !_activa || !_host) return;
    const p = _pant.get(_activa);
    if (!p || typeof p.refrescar !== 'function') return;
    const caja = Array.from(_host.children).find(c => c.dataset.screen === _activa);
    if (!caja || !caja.classList.contains('on')) return;
    try { p.refrescar(caja); } catch (e) { console.warn('[movil] refrescar ' + _activa, e); }
  }

  // ── El aviso de la nube espera a que pares de rodar ──────────────────
  //
  // Un cambio del inventario o de las órdenes repinta la pantalla de
  // delante. Si llega con el dedo en la pantalla o con la lista todavía
  // deslizándose, ese repintado cae a media inercia y se nota como un
  // tirón (2026-12-16, "que se sienta más ágil"). Ahora espera a que el
  // scroll lleve QUIETO_MS quieto y el dedo arriba; sin scroll, va al
  // momento, como siempre. Varios avisos seguidos dan UN repintado. Lo
  // demás que escucha esos avisos (el LIVE, el escritorio) no cambia, y
  // los archivos de tiempo real tampoco: aquí sólo se decide CUÁNDO.
  const QUIETO_MS = 250;
  // Un dedo que nunca se levantó (la pantalla se bloqueó a media
  // caricia) no puede dejar la pantalla sin repintar: a los DEDO_MAX
  // deja de contar.
  const DEDO_MAX = 8000;
  let _ultimoScroll = 0, _dedo = 0, _pendienteNube = null;
  const rodando = () => (_dedo && Date.now() - _dedo < DEDO_MAX) || Date.now() - _ultimoScroll < QUIETO_MS;
  function alAvisoNube() {
    if (!rodando()) { refrescarActiva(); return; }
    if (_pendienteNube) return;
    const revisar = () => {
      if (rodando()) { _pendienteNube = setTimeout(revisar, QUIETO_MS); return; }
      _pendienteNube = null;
      refrescarActiva();
    };
    _pendienteNube = setTimeout(revisar, QUIETO_MS);
  }

  function escucharNube() {
    const E = window.BarStockEvents;
    if (!E || !E.on) return;
    E.on('inventoryUpdated', alAvisoNube);
    E.on('ordersUpdated', alAvisoNube);
    // El scroll de cualquier lista (no sube: se escucha en captura) y el
    // dedo. Sólo apuntan la hora: nada que maquetar.
    const marca = () => { _ultimoScroll = Date.now(); };
    document.addEventListener('scroll', marca, { passive: true, capture: true });
    document.addEventListener('touchstart', () => { _dedo = Date.now(); }, { passive: true, capture: true });
    const suelta = () => { _dedo = 0; marca(); };
    document.addEventListener('touchend', suelta, { passive: true, capture: true });
    document.addEventListener('touchcancel', suelta, { passive: true, capture: true });
  }

  // ── Gestos ───────────────────────────────────────────────────────────
  //
  // Dos, los que cualquiera da por hecho en un teléfono:
  //
  //   Tirar hacia abajo    vuelve a leer la nube. El tiempo real cubre
  //                        lo normal, pero con la pantalla apagada o
  //                        sin cobertura un rato se pierden eventos, y
  //                        éste es el gesto con el que todo el mundo
  //                        pide "mira otra vez".
  //   Deslizar desde el    vuelve a la pantalla anterior, pero sólo
  //   borde izquierdo      donde hay una: dentro de un proveedor, o en
  //                        la ficha de un producto.
  //
  // Van con eventos táctiles y no con una librería: son veinte líneas
  // y una librería aquí es un kilobyte y una dependencia por un gesto.

  const TIRON = 72;        // cuánto hay que bajar para que cuente
  const TOPE_TIRON = 110;  // y hasta dónde estira, para que no sea un chicle
  const BORDE = 30;        // la franja desde la que se desliza para volver
  const VOLVER = 64;       // cuánto hay que recorrer

  let _t = null;

  function arribaDelTodo() {
    return (window.scrollY || document.documentElement.scrollTop || 0) <= 0;
  }

  // ¿El dedo cayó dentro de algo que tiene su propio scroll y está
  // bajado? Entonces bajar el dedo es desplazar ESO, no recargar.
  //
  // El tirón sólo miraba la página, y en Buscar la página está siempre
  // arriba: lo que se desplaza es la lista (band-dock.js). Al final de
  // los resultados, bajar el dedo para volver disparaba el tirón —la
  // cinta giraba y salía "Orders loaded"— y la lista no se movía (Axel,
  // 2026-11-09, en video). Yo lo había tomado por un bloqueo de iOS.
  //
  // Más de 1 px, no más de 0: band-dock.js deja la lista a 1 px del
  // tope al poner el dedo, y eso sigue siendo "arriba".
  function dentroDeAlgoBajado(el) {
    for (let n = el; n && n !== document.body && n.nodeType === 1; n = n.parentElement) {
      if (n.scrollTop > 1) return true;
    }
    return false;
  }

  function cinta() {
    let el = document.getElementById('mPull');
    if (!el) {
      el = document.createElement('div');
      el.id = 'mPull';
      el.className = 'm-pull';
      el.innerHTML = '<i class="ti ti-refresh" aria-hidden="true"></i>';
      document.body.appendChild(el);
    }
    return el;
  }

  // ── Una pantalla que cabe entera no rueda ────────────────────────
  //
  // Axel, 2026-12-14, en una llamada: "La pantalla More no necesita
  // scroll... pero tiene un pequeñito scroll", y lo mismo en Settings
  // (Sender, Emails, Delivery, Zones), Pours, House spirits, Sales on
  // this phone, Typeface y Text size. La causa es UNA y está a propósito:
  // .m-screen.on lleva `min-height: calc(100dvh - 200px)` y en la app
  // instalada una página corta mide ~47 px más que la pantalla. Acortarlo
  // ya se hizo el 2026-11-12 y esa noche la barra de pestañas se subió
  // con la franja negra debajo (ver la regla en mobile-app.css y
  // test-banda-acoplada): el documento TIENE que pasar de la pantalla.
  //
  // Así que no se acorta: se frena el arrastre, el mismo camino que ya
  // funciona en Buscar (band-dock.js, alArrastrar). Al poner el dedo se
  // mide UNA vez (durante el gesto no se mide) si lo que hay en la
  // pantalla termina por encima de la barra de pestañas; si es así, el
  // arrastre no mueve la página. Lo que no cabe sigue rodando como
  // siempre. No se frena:
  //   - una pantalla con lista propia (m-scroll-propio): ya la frena
  //     band-dock.js, con sus excepciones;
  //   - con el teclado abierto: ahí lo de debajo del teclado sí se
  //     tiene que poder alcanzar;
  //   - con la página ya bajada: que se pueda volver arriba;
  //   - un dedo que cae en un campo, en algo que rueda por su cuenta
  //     (a lo alto o a lo ancho) o fuera de la pantalla, la banda y la
  //     barra (una ficha o una hoja en <body>).
  // Frenar el arrastre no apaga los gestos del armazón: el tirón de
  // recargar y el de volver los lleva este mismo módulo con sus eventos.
  function hayScrollPropio(t, hasta) {
    for (let n = t; n && n !== hasta && n.nodeType === 1; n = n.parentElement) {
      const cs = window.getComputedStyle(n);
      if (/(auto|scroll)/.test(cs.overflowY) && n.scrollHeight - n.clientHeight > 1) return true;
      if (/(auto|scroll)/.test(cs.overflowX) && n.scrollWidth - n.clientWidth > 1) return true;
    }
    return false;
  }

  // Hasta dónde llega lo que se ve de la pantalla. Se miden sus hijos y
  // no la pantalla: ella mide al menos su alto mínimo. Lo fijo no
  // cuenta (un Save "donde Done" va encima de la barra, y su hueco
  // .m-tx-hueco sí está en el flujo y sí cuenta).
  function finDelContenido(caja) {
    let fin = 0;
    Array.from(caja.children).forEach(c => {
      const cs = window.getComputedStyle(c);
      if (cs.display === 'none' || cs.position === 'fixed') return;
      const r = c.getBoundingClientRect();
      if (r.height > 0 && r.bottom > fin) fin = r.bottom;
    });
    return fin;
  }

  // El borde de arriba de la píldora de pestañas: lo que queda debajo no
  // se lee. Sin barra a la vista, el borde de la pantalla.
  function techoDeLaBarra() {
    const bar = _barra && _barra.querySelector('.m-tabs-bar');
    const r = bar && bar.getBoundingClientRect();
    return r && r.height > 0 ? r.top : window.innerHeight;
  }

  function paginaQueCabe(t) {
    if (!_montado || !_host || !_activa || !t || !t.closest) return false;
    const de = document.documentElement, body = document.body;
    if (de.classList.contains('m-scroll-propio') || body.classList.contains('m-kb')) return false;
    if ((window.scrollY || de.scrollTop || 0) > 1) return false;
    const caja = Array.from(_host.children).find(c => c.dataset.screen === _activa && c.classList.contains('on'));
    if (!caja) return false;
    const band = document.getElementById('mBand');
    const dentro = caja.contains(t) || (band && band.contains(t)) || (_barra && _barra.contains(t));
    if (!dentro) return false;
    if (t.closest('input, textarea, select, [contenteditable="true"]')) return false;
    if (caja.contains(t) && hayScrollPropio(t, caja)) return false;
    return finDelContenido(caja) <= techoDeLaBarra() + 1;
  }

  function alTocar(e) {
    if (!e.touches || e.touches.length !== 1) { _t = null; return; }
    // Con una hoja abierta, estos dos gestos no existen. La hoja tiene
    // el suyo propio —arrastrar el asa para cerrarla— y ambos cuelgan de
    // `document`, así que bajar el dedo sobre la hoja disparaba también
    // el tirón de recargar: la cinta giraba detrás mientras la ficha
    // bajaba. Lo de detrás de una hoja está fuera de juego, entero.
    if (window.BarStockSheet && window.BarStockSheet.hayAlguna()) { _t = null; return; }
    const t = e.touches[0];
    _t = {
      x: t.clientX, y: t.clientY,
      // Sólo cuenta como tirón si se empieza con la página arriba del
      // todo. Si no, tirar hacia abajo es desplazarse, no recargar.
      puedeTirar: arribaDelTodo() && !dentroDeAlgoBajado(e.target),
      puedeVolver: t.clientX <= BORDE && !!atrasDe(),
      // Se mide aquí, al poner el dedo, y no en cada movimiento.
      frenar: paginaQueCabe(e.target),
      haciendo: null
    };
  }

  function alMover(e) {
    if (!_t || !e.touches || e.touches.length !== 1) return;
    // Desde el PRIMER movimiento: en iOS es el que decide si la página
    // rueda, y frenar uno posterior ya no para el gesto empezado.
    if (_t.frenar && e.cancelable) e.preventDefault();
    const t = e.touches[0];
    const dx = t.clientX - _t.x, dy = t.clientY - _t.y;

    // El primer movimiento decide qué gesto es y ya no cambia. Sin
    // esto, un dedo que baja en diagonal dispara los dos.
    if (!_t.haciendo) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (_t.puedeVolver && dx > Math.abs(dy)) _t.haciendo = 'volver';
      else if (_t.puedeTirar && dy > Math.abs(dx)) _t.haciendo = 'tirar';
      else _t.haciendo = 'nada';
    }

    if (_t.haciendo === 'tirar') {
      e.preventDefault();
      const d = Math.min(TOPE_TIRON, dy * 0.55);
      const c = cinta();
      c.classList.add('on');
      c.style.transform = 'translate(-50%, ' + d + 'px) rotate(' + (d * 3) + 'deg)';
      c.classList.toggle('listo', d >= TIRON * 0.55);
    } else if (_t.haciendo === 'volver') {
      e.preventDefault();
    }
  }

  function alSoltar() {
    if (!_t) return;
    const hacia = _t.haciendo, t = _t;
    _t = null;

    if (hacia === 'tirar') {
      const c = cinta();
      const listo = c.classList.contains('listo');
      c.classList.remove('on', 'listo');
      c.style.transform = '';
      if (listo) recargar();
    }
  }

  function alSoltarVolver(e) {
    if (!_t || _t.haciendo !== 'volver') return;
    const t = (e.changedTouches && e.changedTouches[0]) || null;
    if (t && t.clientX - _t.x >= VOLVER) {
      const f = atrasDe();
      if (f) { try { f(); } catch (err) {} }
    }
  }

  // La pantalla activa decide si tiene a dónde volver. Si no lo tiene,
  // el gesto ni se arma: deslizar y que no pase nada es peor que no
  // tener gesto.
  function atrasDe() {
    if (!_montado || !_activa || !_host) return null;
    const p = _pant.get(_activa);
    if (!p || typeof p.atras !== 'function') return null;
    const caja = Array.from(_host.children).find(c => c.dataset.screen === _activa);
    if (!caja || !caja.classList.contains('on')) return null;
    return p.atras(caja) ? () => p.atras(caja, true) : null;
  }

  let _recargando = false;

  async function recargar() {
    if (_recargando) return;
    _recargando = true;
    const c = cinta();
    c.classList.add('girando');
    try {
      // Las mismas dos cargas que usa el arranque, no unas propias.
      const t = [];
      if (window.BarStockInventoryRealtime && window.BarStockInventoryRealtime.recargar) {
        t.push(window.BarStockInventoryRealtime.recargar());
      }
      if (typeof window.loadOrdersFromCloud === 'function') t.push(window.loadOrdersFromCloud());
      await Promise.all(t);
      if (window.BarStockWeeklyCycle && window.BarStockWeeklyCycle.refresh) {
        await window.BarStockWeeklyCycle.refresh();
      }
    } catch (e) {
      console.warn('[movil] recargar', e);
    } finally {
      c.classList.remove('girando');
      _recargando = false;
      refrescarActiva();
    }
  }

  function gestos(si) {
    const m = si ? 'addEventListener' : 'removeEventListener';
    document[m]('touchstart', alTocar, { passive: true });
    document[m]('touchmove', alMover, { passive: false });
    document[m]('touchend', alSoltarVolver, { passive: true });
    document[m]('touchend', alSoltar, { passive: true });
    document[m]('touchcancel', alSoltar, { passive: true });
  }

  function ocultarPropias() {
    if (_host) _host.classList.add('hidden');
    document.body.classList.remove('m-on');
  }

  // ── Arranque ─────────────────────────────────────────────────────────
  //
  // Se vigila el ancho en vez de mirarlo una vez: girar el telefono o
  // abrir el inspector cambia de lado sin recargar, y un armazon a
  // medias es peor que ninguno.
  function sincronizar() {
    if (esMovil()) montar(); else desmontar();
  }

  function init() {
    escucharNube();
    sincronizar();
    try {
      window.matchMedia('(max-width: ' + ANCHO + 'px)').addEventListener('change', sincronizar);
    } catch (e) {
      window.addEventListener('resize', sincronizar);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // ── El encabezado de una pantalla, en un solo sitio ──────────────
  //
  // Antes cada pantalla escribía lo mismo a mano: un botón de volver
  // ocupando un renglón entero y, debajo, el título. Dos líneas para
  // una sola idea, y repetido en ocho sitios.
  //
  // Ahora el chevron va A LA IZQUIERDA del título, en la misma fila.
  // Se recupera un renglón en cada pantalla y el gesto no cambia.
  //
  // Lo que se pierde es la etiqueta de a dónde vuelves —"More",
  // "Settings", "All orders"—. Sigue estando para quien usa lector de
  // pantalla, en el `aria-label`: la decisión es que en un teléfono
  // ese renglón cuesta más de lo que informa, porque el sitio al que
  // vuelves es casi siempre el que acabas de dejar.
  //
  //   cabecera({ volverA: 'Settings', titulo: 'Delivery', sub: '...' })
  //
  // `der` es HTML YA ARMADO para la esquina derecha —la cifra de una
  // orden, por ejemplo—. Va sin escapar a propósito: quien lo pasa es
  // esta misma app con números, nunca texto que venga de fuera. Si
  // algún día entra ahí el nombre de un proveedor, tiene que pasar
  // por esc() antes.
  //
  // Devuelve HTML. El `id` del botón es siempre `mAtras`, así que
  // quien lo usa engancha una sola cosa.
  function cabecera(o) {
    const t = (o && o.titulo) || '';
    const v = (o && o.volverA) || '';
    const s = (o && o.sub) || '';
    const d = (o && o.der) || '';
    return '<div class="m-cab">' +
      '<button type="button" class="m-atras" id="mAtras"' +
        ' aria-label="' + esc(v ? 'Back to ' + v : 'Back') + '">' +
        '<i class="ti ti-chevron-left" aria-hidden="true"></i></button>' +
      '<div class="m-cab-t">' +
        '<div class="m-inv-t">' + esc(t) + '</div>' +
        (s ? '<div class="m-hsub">' + esc(s) + '</div>' : '') +
      '</div>' +
      (d ? '<div class="m-cab-d">' + d + '</div>' : '') +
      '</div>';
  }

  // ── El nombre de la sección en la banda ──────────────────────────────
  //
  // Axel, 2026-11-11, opción 1 de la lámina, para todas las subsecciones
  // de Settings: el nombre de la sección ocupa el sitio del logo y el
  // botón redondo de la izquierda (Time Machine) pasa a ser "atrás". La
  // página ya no repite el título grande y empieza con su contenido.
  //
  // No es lo mismo que el título de Inventory al bajar (band-dock.js,
  // .m-band-titulo): aquél entra con el scroll y se va al volver arriba;
  // éste está fijo mientras dure la sección. Por eso va en su propio
  // elemento y su propia clase, y uno no pisa al otro.
  //
  // Se quita al cambiar de pantalla (ir()): una sección que se olvidara
  // de quitarlo dejaría su nombre en el Home.
  let _bandaAtras = null;

  // `sub`: una línea chica bajo el nombre (Axel, 2026-11-21, opción B):
  // el número, la fecha y el estado del detalle de una orden de Sent o
  // de una factura. Texto, nunca HTML. Cada llamada la pone o la quita:
  // una sección sin línea no hereda la del detalle de antes.
  // `aviso` (opcional) va al final de la línea de abajo, en ámbar: lo que
  // avisa dentro de ella ("8 without price" en Orders › Open, Axel
  // 2026-11-22). Texto, como lo demás: nunca HTML.
  // `raiz`: es una pestaña de HouStock, no algo que se abrió: su nombre,
  // con el botón de Counts a la izquierda en vez del atrás.
  function enBanda(titulo, sub, aviso, raiz) {
    if (!_banda) return false;
    let t = _banda.querySelector('.m-band-seccion');
    if (!t) {
      t = document.createElement('span');
      t.className = 'm-band-seccion';
      _banda.appendChild(t);
    }
    if (t.textContent !== (titulo || '')) t.textContent = titulo || '';
    let l = _banda.querySelector('.m-band-sub');
    const linea = [sub, aviso].filter(Boolean).join(' · ');
    if (!l && linea) {
      l = document.createElement('span');
      l.className = 'm-band-sub';
      _banda.appendChild(l);
    }
    // Se rehace sólo si cambia: comparar el texto entero (con el aviso)
    // basta, porque el aviso siempre va al final.
    if (l && l.textContent !== linea) {
      l.textContent = sub && aviso ? sub + ' · ' : (sub || '');
      if (aviso) {
        const e = document.createElement('em');
        e.className = 'm-band-aviso';
        e.textContent = aviso;
        l.appendChild(e);
      }
    }
    _banda.classList.toggle('m-con-sub', !!linea);
    let b = _banda.querySelector('#mBandAtras');
    if (!b) {
      b = document.createElement('button');
      b.type = 'button';
      b.className = 'm-ico';
      b.id = 'mBandAtras';
      b.setAttribute('aria-label', 'Back');
      b.innerHTML = '<i class="ti ti-chevron-left" aria-hidden="true"></i>';
      b.onclick = () => { if (_bandaAtras) _bandaAtras(); };
      const izq = _banda.querySelector('.m-band-izq');
      (izq || _banda).appendChild(b);
    }
    _banda.classList.add('m-en-seccion');
    _banda.classList.toggle('m-en-raiz', !!raiz);
    return true;
  }

  // Lo que hace el "atrás" de la banda. Lo pone la sección, igual que
  // engancha el de su cabecera con alVolver().
  function alVolverBanda(fn) { _bandaAtras = typeof fn === 'function' ? fn : null; }

  function salirBanda() {
    if (_banda) _banda.classList.remove('m-en-seccion', 'm-con-sub', 'm-en-raiz');
    _bandaAtras = null;
  }

  // ── Lo que va fijo encima de las pantallas ──────────────────────────
  //
  // Una pantalla que se monta fija sobre todo (la revisión de "Running
  // out", .m-ro) no vive dentro de ninguna caja de pantalla, así que
  // ir() no la escondía: tocar una pestaña quitaba sólo la banda, la
  // pantalla se quedaba encima sin su atrás y no había forma de salir
  // sin cerrar la app (Axel, 2026-11-15). Quien se monta así registra
  // aquí cómo cerrarse, y cualquier pestaña la cierra antes de ir,
  // también la pestaña en la que ya estabas.
  //
  // No se reutiliza el atrás de la banda (_bandaAtras): en Settings ese
  // atrás navega, y llamarlo desde ir() navegaría dentro de una
  // navegación.
  const _encima = new Set();
  function alIrse(fn) {
    if (typeof fn !== 'function') return () => {};
    _encima.add(fn);
    return () => _encima.delete(fn);
  }
  function cerrarEncima() {
    const fns = Array.from(_encima);
    _encima.clear();
    fns.forEach(f => { try { f(); } catch (e) { console.warn('[movil] cerrar encima', e); } });
  }

  // Engancha el botón de la cabecera. Devuelve false si no hay, para
  // que quien llama pueda decidir.
  function alVolver(host, fn) {
    const b = host && host.querySelector('#mAtras');
    if (!b) return false;
    b.onclick = fn;
    return true;
  }

  window.BarStockMobile = {
    register, ajustar, ir, volver, recordar, dePaso, nombreAnterior, refrescarBadges, refrescarActiva,
    esMovil, montado: () => _montado, activa: () => _activa,
    cabecera, alVolver, enBanda, alVolverBanda, salirBanda, alIrse, sinPestana,
    ANCHO
  };
})();
