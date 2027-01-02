(() => {
  if (window.BarStockProductHero) return;

  // ── La cabecera de un producto, en UN sitio ──────────────────────────
  //
  // Es la tarjeta que abre la ficha de búsqueda: silueta llena hasta
  // donde está el producto, nombre, proveedor, el número grande contra
  // el par, y el aviso teñido del color del estado.
  //
  // Vivía dentro de `mobile-search.js` como tres funciones privadas.
  // Ahora la usan dos pantallas —buscar desde Home y editar desde
  // Inventory— y copiarla habría sido la cuarta vez en este proyecto
  // que la misma cosa se escribe en dos sitios y un día dejan de
  // decir lo mismo. Las otras tres fueron los márgenes de pantalla, el
  // catálogo de fondos y el dibujado del logo.
  //
  // Aquí NO se decide dónde se enseña ni qué va debajo. Eso es de cada
  // pantalla: una enseña zonas y acciones, la otra campos editables.

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const n2 = (x) => String(Math.round((Number(x) || 0) * 100) / 100);

  // Con menos historia que esto, "te alcanza para X días" es una
  // corazonada con aspecto de dato — y de los que se creen.
  const SEMANAS_PARA_FIAR = 4;

  const BOT = { w: 52, h: 116, pad: 4 };

  // ── El color del estado, en UN sitio ────────────────────────────────
  //
  // Lo primero que se ve desde lejos es el color, no el número.
  //
  // Había tres reglas para esto. La lista de Inventory pintaba rojo
  // hasta el 25 % del par y ámbar hasta el 60 %; esta ficha, rojo sólo
  // en cero y ámbar hasta el 25 %; y la búsqueda llevaba una copia de
  // la ficha como respaldo. Tito's con 7.7 de 18 (43 %) salía ámbar en
  // la lista y verde al tocarlo. La buena es la de la lista —Axel la
  // dio por buena— y ahora es la única: las pantallas la piden aquí.
  //
  //   cero, o ≤25 % del par   rojo
  //   ≤60 % del par           ámbar
  //   más                     verde
  //   sin par                 gris: no hay contra qué medir
  //
  // `pct` es cuánto hay contra el par, en %. La barrita de la lista que
  // lo dibujaba se quitó (Axel, 2026-11-11); se sigue devolviendo para
  // quien lo quiera.
  const CORTE_ROJO = 0.25;
  const CORTE_AMBAR = 0.60;
  const COLOR = { mal: '#f87171', ojo: '#fbbf24', bien: '#4ade80', sin: '#94a3b8' };

  function tono(r) {
    const oh = Number(r.onHand) || 0;
    const par = Number(r.suggested) || 0;
    if (oh <= 0) return { c: COLOR.mal, t: 'out of stock', nivel: 'mal', pct: par > 0 ? 0 : null };
    if (par <= 0) return { c: COLOR.sin, t: '', nivel: 'sin', pct: null };
    // A milésimas: 10.8 / 18 da 0.6000000000000001 en coma flotante, y
    // un producto justo en el corte del 60 % salía verde. La lista vieja
    // tenía el mismo fallo; lo encontró test-tono-unico.
    const ratio = Math.round(oh / par * 1000) / 1000;
    const pct = Math.min(100, Math.round(ratio * 100));
    if (ratio <= CORTE_ROJO) return { c: COLOR.mal, t: 'running low', nivel: 'mal', pct };
    if (ratio <= CORTE_AMBAR) return { c: COLOR.ojo, t: '', nivel: 'ojo', pct };
    return { c: COLOR.bien, t: '', nivel: 'bien', pct };
  }

  // Sin par la tarjeta va neutra: el tinte verde diría "bien" de algo
  // que no se puede medir.
  function clase(k) {
    return k.nivel === 'sin' ? 'bien' : (k.nivel || 'bien');
  }

  // "of 8 par" junto a la cifra, salvo con Orders apagado en la locación
  // (orders-switch.js): sin órdenes en la app, el par no se enseña.
  const conPar = (r) => Number(r.suggested) > 0 && !(window.BarStockOrdersSwitch && window.BarStockOrdersSwitch.apagado());

  function parDe(r) {
    const m = window.parAdjustments;
    if (!m || !m.size) return null;
    return m.get(r.item + '||' + (r.code || '')) || null;
  }

  // ── La botella es un medidor, no una botella ───────────────────────
  //
  // El PAR es la botella llena —hasta su línea de llena, no hasta la
  // tapa— y el on hand marca el nivel. 7.3 de un par de 18 sale a poco
  // menos de la mitad de esa línea; 30 de 36, casi en ella.
  //
  // El nivel es lineal, no por volumen. `heightFor` convierte volumen
  // de líquido en altura teniendo en cuenta el hombro, y eso es
  // correcto para una botella de verdad: aquí falsearía el medidor,
  // porque la mitad del par se dibujaría por debajo de la mitad de la
  // altura.
  //
  // Sin par no hay contra qué medir, así que se queda vacía. No se
  // escribe nada: el par ya está en la ficha y un texto de más en el
  // icono es ruido.
  function silueta(r, color) {
    const V = window.BarStockBottleProfiles;
    if (!V || !V.pathFor) return '';

    const key = (r.bottleShape && V.forSize)
      ? V.forSize(r.bottleShape, r.bottleSizeMl) : 'generic';

    let d = '';
    try { d = V.pathFor(key, BOT.w, BOT.h, BOT.pad); } catch (e) { return ''; }
    if (!d) return '';
    // El asa (Carlo Rossi) va FUERA del recorte del líquido: está vacía.
    let asa = '';
    try { asa = V.asaFor ? V.asaFor(key, BOT.w, BOT.h, BOT.pad) : ''; } catch (e) {}

    const oh = Number(r.onHand) || 0;
    const par = Number(r.suggested) || 0;
    const ratio = par > 0 ? Math.max(0, Math.min(1, oh / par)) : null;

    // El par completo llega a la LÍNEA DE LLENA de la silueta (yFull), no
    // a la tapa. Antes la proporción se repartía sobre la altura entera y
    // un producto en su par pintaba el cuello y la cápsula; con la Clase
    // Azul pintaba el tapón esférico, que es macizo. Sigue siendo lineal
    // —la mitad del par, a media línea de llena—, sólo cambia el tope.
    const prof = V.get ? V.get(key) : null;
    const tope = prof && Number(prof.yFull) > 0 ? Number(prof.yFull) : 1;
    // Y arranca donde empieza el licor: encima del vidrio de la base en
    // una botella que lo tiene (Eagle Rare; bottle-profiles, `base`).
    const piso = V.floorOf ? V.floorOf(key) : 0;
    let yPx = BOT.h - BOT.pad, liq = '';
    if (ratio !== null && ratio > 0) {
      try {
        const y = piso + ratio * (tope - piso);
        yPx = V.yToPx(key, y, BOT.w, BOT.h, BOT.pad);
        if (piso) liq = V.liquidFor(key, y, BOT.w, BOT.h, BOT.pad);
      } catch (e) {}
    }
    const frac = ratio || 0;

    const id = 'ph' + Math.random().toString(36).slice(2, 8);
    return `
      <div class="m-bot">
        <svg viewBox="0 0 ${BOT.w} ${BOT.h}" width="${BOT.w}" height="${BOT.h}" aria-hidden="true">
          <defs>
            <clipPath id="${id}">${liq ? `<path d="${liq}"/>` : `<rect x="0" y="${yPx}" width="${BOT.w}" height="${BOT.h}"/>`}</clipPath>
          </defs>
          <path d="${d}" fill="rgba(0,0,0,.22)" stroke="rgba(255,255,255,.38)" stroke-width="1.6"/>
          ${frac > 0 ? `<g clip-path="url(#${id})">
            <path d="${d}" fill="${color}" opacity=".78"/></g>` : ''}
          <path d="${d}" fill="none" stroke="rgba(255,255,255,.38)" stroke-width="1.6"/>
          ${asa ? `<path class="m-bot-asa" d="${asa}" fill="rgba(0,0,0,.22)" stroke="rgba(255,255,255,.38)" stroke-width="1.6" stroke-linejoin="round"/>` : ''}
        </svg>
      </div>`;
  }

  // ── La botella GRANDE, con su etiqueta (Axel, 2026-12-09) ────────────
  //
  // La pantalla de editar del teléfono, opción A de la lámina "the bottle
  // in the middle" (inspirada en la página de producto de Starbucks): la
  // botella en el centro, donde ellos ponen el vaso, con las marcas de la
  // etiqueta que dibuja el panel de conteo (bottle-profiles.marcasFor).
  //
  // Es el MISMO medidor que silueta(), a otro tamaño: el par llega a la
  // línea de llena y el on hand marca el nivel, lineal; el color, el del
  // estado. No es el nivel de una botella abierta (el LIVE no lo sabe), y
  // pintarlo así mentiría. Las marcas van dentro del vidrio, encima del
  // líquido, y sólo las tiene una silueta propia: en una genérica
  // mentirían, así que una genérica sale lisa.
  const GRANDE = { h: 230, pad: 6 };
  const _grandes = new Map();
  // El licor: un rectángulo hasta abajo o, si la botella tiene el fondo de
  // vidrio grueso, el trazo que acaba encima de él (V.liquidFor).
  function nivel(y, W, H, liq, fill) {
    return liq ? `<path d="${liq}" fill="${fill}"/>`
      : `<rect x="0" y="${y}" width="${W}" height="${H}" fill="${fill}"/>`;
  }
  // Ese vidrio: su borde de arriba, del color del vidrio y no del de una
  // etiqueta.
  function pisoSVG(V, key, W, H, P) {
    const b = V.baseFor ? V.baseFor(key, W, H, P) : '';
    return b ? `<path class="m-bot-piso" d="${b}" fill="none" stroke="rgba(255,255,255,.4)" stroke-width="1.1"/>` : '';
  }
  // La botella B: lo mismo que siluetaGrande (contorno, nivel, marcas y
  // asa), pintado con volumen. `y` es la línea del líquido (null, vacía).
  // El orden es color → bordes oscuros → marcas (Axel, 2026-12-10, lámina
  // "dark edges and label order", C): con las marcas debajo, el degradado
  // velaba las de las orillas. Y los bordes, un 35 % más claros (.45 en
  // vez de .7) y más angostos (21 % del ancho en vez de 26 %).
  function profunda(id, W, H, d, asa, marcas, chispa, y, color, liq, piso) {
    const yy = y == null ? null : y.toFixed(1);
    return `
      <div class="m-bot m-bot-grande m-bot-prof">
        <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">
          <defs>
            <clipPath id="${id}"><path d="${d}"/></clipPath>
            <filter id="${id}f6" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>
            <filter id="${id}f2" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2"/></filter>
            <linearGradient id="${id}l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".95"/><stop offset="1" stop-color="${color}" stop-opacity=".55"/></linearGradient>
            <radialGradient id="${id}g" cx=".35" cy=".45" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
          </defs>
          <path d="${d}" fill="#05080d" fill-opacity=".55"/>
          <g clip-path="url(#${id})">
            ${yy != null ? `${nivel(yy, W, H, liq, `url(#${id}l)`)}
            ${nivel(yy, W, H, liq, `url(#${id}g)`)}
            <rect x="0" y="${(y - 1).toFixed(1)}" width="${W}" height="3" fill="#fff" fill-opacity=".45" filter="url(#${id}f2)"/>` : ''}
            <path d="${d}" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="${(W * 0.21).toFixed(1)}" filter="url(#${id}f6)"/>
            <path d="${d}" fill="none" stroke="${color}" stroke-opacity=".9" stroke-width="3" filter="url(#${id}f2)"/>
            ${piso || ''}
            <g class="m-bot-marcas">${marcas}</g>
            ${chispa ? `<circle cx="${chispa.x.toFixed(1)}" cy="${chispa.y.toFixed(1)}" r="6" fill="#fff" fill-opacity=".25" filter="url(#${id}f2)"/>
            <circle cx="${chispa.x.toFixed(1)}" cy="${chispa.y.toFixed(1)}" r="2.2" fill="#fff"/>` : ''}
          </g>
          <path d="${d}" fill="none" stroke="rgba(255,255,255,.3)" stroke-width="1"/>
          ${asa ? `<path class="m-bot-asa" d="${asa}" fill="rgba(255,255,255,.05)" stroke="rgba(255,255,255,.55)" stroke-width="1.4" stroke-linejoin="round"/>` : ''}
        </svg>
      </div>`;
  }

  // `vol` (Axel, 2026-12-10, lámina "Bottles with depth", B sin la raya
  // de reflejo, con el destello): la botella con volumen. El vidrio vacío
  // oscuro, el líquido saturado que se oscurece hacia el fondo con una luz
  // dentro, su superficie que brilla, los bordes oscuros SIGUIENDO el
  // contorno (un trazo grueso desenfocado y recortado por la silueta: un
  // degradado de lado a lado no oscurecía el cuello), el borde encendido
  // en el color del nivel y un destello en el hombro. Sólo la botella
  // grande de la pantalla de producto: la lista de "Do we have" pinta hasta
  // 40 y cada desenfoque cuesta; primero se mide aquí.
  function siluetaGrande(r, color, vol) {
    const V = window.BarStockBottleProfiles;
    if (!V || !V.pathFor) return '';
    const key = (r.bottleShape && V.forSize)
      ? V.forSize(r.bottleShape, r.bottleSizeMl) : 'generic';
    const prof = V.get ? V.get(key) : null;
    const asp = prof && Number(prof.asp) > 0 ? Number(prof.asp) : 3.4;
    const H = GRANDE.h, P = GRANDE.pad;
    // El contorno, el asa y las marcas dependen SÓLO de la forma: se
    // calculan una vez por forma y se recuerdan (2026-12-09). La lista de
    // "Do we have" pinta hasta 40 botellas en cada letra, y rehacer las
    // marcas de cada una costaba más que todo lo demás de la tarjeta. El
    // nivel y el color, que sí cambian, se ponen después.
    let g = _grandes.get(key);
    if (!g) {
      // El ancho, del de la botella a ese alto, y el doble del pad de
      // aire: un asa (Carlo Rossi) cabe porque boxFor encoge la botella
      // si hace falta.
      const W0 = Math.round(H / asp) + 4 * P + (V.asaFor && V.asaFor(key, 10, 10, 0) ? Math.round(H / asp * 0.5) : 0);
      g = { W: W0, d: '', asa: '', marcas: '' };
      try { g.d = V.pathFor(key, W0, H, P); } catch (e) { return ''; }
      if (!g.d) return '';
      try { g.asa = V.asaFor ? V.asaFor(key, W0, H, P) : ''; } catch (e) {}
      try { g.piso = pisoSVG(V, key, W0, H, P); } catch (e) {}
      try { g.marcas = V.marcasFor ? V.marcasFor(key, W0, H, P) : ''; } catch (e) {}
      // El destello: en el hombro, del lado izquierdo, justo encima de
      // donde el cuerpo llega a su ancho (bajando desde la tapa). Sale de
      // la forma, no de una altura fija: en una botella chata o en una
      // alta, una altura fija caía en el cuello o fuera del vidrio.
      try {
        const b = V.boxFor(key, W0, H, P);
        let y = 0.5;
        for (let i = 100; i >= 0; i--) if (V.radiusAt(key, i / 100) >= 0.8) { y = i / 100; break; }
        y = Math.max(0.05, y - 0.04);
        g.chispa = { x: b.cx - 0.55 * V.radiusAt(key, y) * b.maxR, y: b.base - y * b.usable };
      } catch (e) {}
      _grandes.set(key, g);
    }
    const W = g.W, d = g.d, asa = g.asa, marcas = g.marcas;

    const oh = Number(r.onHand) || 0;
    const par = Number(r.suggested) || 0;
    const ratio = par > 0 ? Math.max(0, Math.min(1, oh / par)) : 0;
    const tope = prof && Number(prof.yFull) > 0 ? Number(prof.yFull) : 1;
    // Desde donde empieza el licor (encima del vidrio de la base), lineal.
    const piso = V.floorOf ? V.floorOf(key) : 0;
    let yPx = H, liq = '';
    if (ratio > 0) {
      try {
        const y = piso + ratio * (tope - piso);
        yPx = V.yToPx(key, y, W, H, P);
        if (piso) liq = V.liquidFor(key, y, W, H, P);
      } catch (e) {}
    }

    const id = 'pg' + Math.random().toString(36).slice(2, 8);
    if (vol) return profunda(id, W, H, d, asa, marcas, g.chispa, ratio > 0 ? yPx : null, color, liq, g.piso);
    return `
      <div class="m-bot m-bot-grande">
        <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">
          <defs>
            <clipPath id="${id}"><path d="${d}"/></clipPath>
            <linearGradient id="${id}v" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".45" stop-color="#fff" stop-opacity=".03"/><stop offset="1" stop-color="#fff" stop-opacity=".1"/></linearGradient>
            <linearGradient id="${id}l" x1="0" x2="1"><stop offset="0" stop-color="${color}" stop-opacity=".3"/><stop offset=".5" stop-color="${color}" stop-opacity=".5"/><stop offset="1" stop-color="${color}" stop-opacity=".26"/></linearGradient>
            <linearGradient id="${id}b" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".32"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
          </defs>
          <path d="${d}" fill="url(#${id}v)"/>
          <g clip-path="url(#${id})">
            ${ratio > 0 ? `${nivel(yPx.toFixed(1), W, H, liq, `url(#${id}l)`)}
            <line x1="0" x2="${W}" y1="${yPx.toFixed(1)}" y2="${yPx.toFixed(1)}" stroke="${color}" stroke-opacity=".9" stroke-width="1.4"/>` : ''}
            ${g.piso || ''}
            <g class="m-bot-marcas">${marcas}</g>
            <rect x="${(W * 0.3).toFixed(1)}" y="0" width="${(W * 0.07).toFixed(1)}" height="${H}" fill="url(#${id}b)"/>
          </g>
          <path d="${d}" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.4"/>
          ${asa ? `<path class="m-bot-asa" d="${asa}" fill="rgba(255,255,255,.05)" stroke="rgba(255,255,255,.55)" stroke-width="1.4" stroke-linejoin="round"/>` : ''}
        </svg>
      </div>`;
  }

  // "1 days" era un fallo que llevaba ahí desde el principio.
  const cuantos = (n, u) => n + ' ' + u + (n === 1 ? '' : 's');

  // Días que aguanta, o null si la historia no da para decirlo.
  function diasQueAguanta(r, p) {
    const avg = p && p.avgUsed != null ? Number(p.avgUsed) : null;
    const semanas = p && p.normalWeeks ? p.normalWeeks : 0;
    if (avg === null || avg <= 0 || semanas < SEMANAS_PARA_FIAR) return null;
    return Math.round((Number(r.onHand) || 0) / avg * 7);
  }

  function aviso(r, dias) {
    if (Number(r.onHand) <= 0) return 'Out of stock';
    if (dias !== null) return 'Runs out in ' + cuantos(dias, 'day');
    const sug = Number(r.suggested) || 0;
    if (sug > 0 && Number(r.onHand) / sug <= CORTE_ROJO) return 'Running low';
    return '';
  }

  // ── El bloque ────────────────────────────────────────────────────────
  //
  // `o.sub` deja a cada pantalla poner su propia segunda línea. Por
  // defecto es "proveedor · categoría · tamaño", que es lo que dice la
  // ficha de búsqueda. Inventory le añade el código, que ahí sí
  // importa: es con lo que se cruzan las facturas.
  //
  // `o.hueco` abre una ranura vacía a la derecha. A la derecha del
  // nombre sobraba espacio —media tarjeta en blanco— y la gráfica de
  // las semanas estaba abajo ocupando una tarjeta entera para sí sola.
  // Aquí sólo se reserva el sitio; lo que entra lo pone quien llama,
  // DESPUÉS, porque ese dato llega de una consulta y la cabecera no
  // espera a nadie.
  //
  // Vacía no ocupa: una ranura que reserva aire cuando no hay nada que
  // meter descoloca el nombre sin motivo.
  //
  // ── El LIVE (Axel, 2026-11-11, opción A sobre lámina) ──────────────
  //
  // "Si ya cambió a live, el dato que se muestra en todos lados es ése,
  // junto con el tag de que es live." La cabecera lo pide a
  // live-cache.js, el mismo que la lista de Inventory, y no cada
  // pantalla por su lado: así la ficha, Do we have y la lista no pueden
  // decir números distintos. Con LIVE:
  //   · el número es "≈7.1", y el color y la botella salen de él;
  //   · "● Live" va en la esquina de arriba a la derecha (Axel la quiso
  //     ahí siempre, con nombre corto o largo);
  //   · bajo el número, "Out Fri" donde Toast lo vende, en vez de los
  //     "Runs out in N days" de Pour·IQ: dos respuestas a "cuánto me
  //     dura" acabarían contradiciéndose.
  // Lo que no se movió desde el conteo enseña lo contado y sin marca.
  // `o.vivo: false` la deja en lo contado, para quien lo necesite.
  // ── La semana en la tarjeta (Axel, 2026-11-13, opción A) ───────────
  //
  // En la lista de "Do we have", lo que tiene "Live" lleva debajo una
  // línea con lo que quedaba al final de cada día desde el conteo: con
  // cuánto empezó, cuánto se fue cada día y cuánto queda, cada punto con
  // su número y el de hoy relleno. Los datos son los del LIVE
  // (live-cache.semana → live-stock.diaADia): el último punto es el
  // número grande de la tarjeta.
  //
  // "Que las tarjetas no crezcan demasiado": una línea de título, 48 px
  // de gráfica y los días. Más de ocho días (un conteo viejo) no caben
  // legibles: se enseñan los ocho últimos y el título dice desde cuándo.
  // La línea va en el color de la tarjeta: verde, ámbar o rojo.
  //
  // Los puntos y los números son HTML sobre un SVG estirado: el SVG
  // pinta la línea a lo ancho que tenga la tarjeta, y un círculo o un
  // texto dentro de él saldrían deformados.
  const MAX_DIAS = 8;
  const DSEM = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const n1 = (n) => String(Math.round((Number(n) || 0) * 10) / 10);
  function semana(r, color) {
    const LC = window.BarStockLiveCache;
    const v = LC && LC.vivo ? LC.vivo(r) : null;
    const todos = v && LC.semana ? LC.semana(r) : null;
    if (!todos) return '';
    const p = todos.slice(-MAX_DIAS);
    const recorte = p.length < todos.length;
    const n = p.length;
    const vals = p.map(x => x.queda);
    const min = Math.min(...vals), max = Math.max(...vals);
    // Arriba queda sitio para el número de cada punto; abajo, el aire
    // del punto. Todo igual (lo que llegó tapó lo vendido): a media altura.
    const ALTO = 48, ARR = 16, ABA = 5;
    const y = (q) => max === min ? (ARR + ALTO - ABA) / 2 : ARR + (ALTO - ARR - ABA) * (max - q) / (max - min);
    const x = (i) => (i + 0.5) / n * 100;
    const linea = p.map((d, i) => (i ? 'L' : 'M') + x(i).toFixed(2) + ',' + y(d.queda).toFixed(2)).join('');
    const area = linea + 'L' + x(n - 1).toFixed(2) + ',' + ALTO + 'L' + x(0).toFixed(2) + ',' + ALTO + 'Z';
    const usado = n1(v.vendido), llego = Number(v.llego) || 0;
    const f0 = new Date(p[0].fecha + 'T12:00:00Z');
    const titulo = recorte ? 'Since ' + MES[f0.getUTCMonth()] + ' ' + f0.getUTCDate() : 'This week';
    const dia = (d, i) => i === n - 1 ? 'Today' : DSEM[new Date(d.fecha + 'T12:00:00Z').getUTCDay()];
    return `
      <div class="m-dad" style="--sem:${color}">
        <div class="m-dad-k">${titulo}<i>started ${n1(v.contado)}${llego > 0 ? ' · +' + n1(llego) + ' in' : ''} · used ${usado}${
          v.verificado ? ' · checked ' + n1(v.verificado.n) : ''}</i></div>
        <div class="m-dad-g" role="img" aria-label="${titulo}: ${p.map((d, i) => dia(d, i) + ' ' + n1(d.queda)).join(', ')}">
          <svg viewBox="0 0 100 ${ALTO}" preserveAspectRatio="none">
            <path d="${area}" class="m-dad-a"/>
            <path d="${linea}" class="m-dad-l" vector-effect="non-scaling-stroke"/>
          </svg>
          ${p.map((d, i) => `<i class="m-dad-p${i === n - 1 ? ' hoy' : ''}" style="left:${x(i).toFixed(2)}%;top:${y(d.queda).toFixed(1)}px"></i>` +
            `<b class="m-dad-v${i === n - 1 ? ' hoy' : ''}" style="left:${x(i).toFixed(2)}%;top:${y(d.queda).toFixed(1)}px">${n1(d.queda)}</b>`).join('')}
        </div>
        <div class="m-dad-d">${p.map((d, i) => `<span${i === n - 1 ? ' class="hoy"' : ''}>${dia(d, i)}</span>`).join('')}</div>
      </div>`;
  }

  function html(r, o) {
    o = o || {};
    const LC = o.vivo === false ? null : window.BarStockLiveCache;
    const v = LC ? LC.vivo(r) : null;
    const rv = v ? Object.assign({}, r, { onHand: v.live }) : r;
    const k = tono(rv);
    const p = o.par !== undefined ? o.par : parDe(r);
    const vende = !!(LC && LC.toastLoVende(r));
    const out = vende ? LC.etiquetaAgota(r) : '';
    const dias = vende ? null : diasQueAguanta(rv, p);
    const av = o.aviso !== undefined ? o.aviso : (vende ? '' : aviso(rv, dias));

    const sub = o.sub !== undefined ? o.sub
      : (String(r.vendor || '') +
         (r.category ? ' · ' + r.category : '') +
         (r.bottleSizeMl ? ' · ' + r.bottleSizeMl + ' ml' : ''));

    // La semana, sólo donde se pide (la lista de "Do we have") y sólo
    // con LIVE: semana() devuelve '' si no.
    const sem = o.semana ? semana(r, k.c) : '';
    // `pie`: una fila entera al final de la tarjeta, dentro de ella. La
    // usa "Do we have" para "Running low" (2026-11-15); lo trae ya
    // escapado quien llama.
    const pie = o.pie ? `<div class="m-fic-pie">${o.pie}</div>` : '';
    // `lapiz`: el índice del maestro (Axel, 2026-11-18, lámina C). Un
    // lápiz junto al número grande abre "cuántas hay" (check-shelf.js),
    // y lo ya verificado desde el conteo sale en su línea. Sólo donde se
    // pide (Do we have y la ficha): en Inventory la fila entera es un
    // botón, y un botón dentro de otro no se puede tocar.
    const CS = o.lapiz != null ? window.BarStockCheckShelf : null;
    const lap = CS ? CS.lapiz(r, o.lapiz) : '';
    const chk = CS ? CS.linea(r, o.lapiz) : '';

    // `grande`: la pantalla de editar (Axel, 2026-12-09, opción A). Los
    // MISMOS datos y las mismas clases (.m-fic-n, .m-fic-big, .m-fic-x,
    // .m-fic-live): lo que cambia es el dibujo. El número va en una caja
    // con su rótulo cortando el borde ("On hand"), como los campos de
    // debajo; "Out Fri" o el aviso, a su derecha. `alSub` (HTML) va al
    // final del renglón de debajo del nombre y `bajoSub` (HTML) justo
    // después: la pantalla de editar pone ahí "Rename" y sus campos.
    if (o.grande) {
      return `
      <div class="m-fic m-fic-grande m-fic-${clase(k)}${v ? ' m-fic-conlive' : ''}" style="--nivel:${k.c}">
        <div class="m-fic-esc">${siluetaGrande(rv, k.c, true)}${v ? '<span class="m-live m-fic-live"><i></i>Live</span>' : ''}</div>
        <div class="m-fic-n">${esc(r.item)}</div>
        <div class="m-fic-s">${esc(sub)}${o.alSub || ''}</div>
        ${o.bajoSub || ''}
        <fieldset class="m-fic-caja">
          <legend class="m-fic-rot">On hand</legend>
          <div class="m-fic-big">
            <b style="color:${k.c}">${v ? '≈' + v.live.toFixed(1) : n2(r.onHand)}</b>
            <span>${conPar(r) ? 'of ' + n2(r.suggested) + ' par' : 'on hand'}</span>
            ${out ? `<span class="m-fic-x">${out}</span>` : ''}${lap}
          </div>
          ${av ? `<div class="m-fic-av" style="color:${k.c}">${esc(av)}</div>` : ''}
          ${chk}
        </fieldset>
      </div>`;
    }

    // `lista`: la tarjeta de "Do we have" (Axel, 2026-12-09, lámina L1
    // ajustada): la botella GRANDE de la pantalla de producto, con su
    // etiqueta y la luz de su nivel, a la izquierda; el nombre del tamaño
    // de siempre, un poco más grande y en UN renglón ("no es necesario"
    // el póster de la maqueta, que lo partía en dos); el número en su caja
    // con "On hand" en el borde, como la pantalla de producto. La semana,
    // lo verificado y "Tell the team it's low" van DENTRO, a lo ancho:
    // en la primera maqueta el botón quedaba fuera, "encimado".
    if (o.lista) {
      return `
      <div class="m-fic m-fic-lista m-fic-${clase(k)}${v ? ' m-fic-conlive' : ''}${sem ? ' m-fic-consem' : ''}${pie ? ' m-fic-conpie' : ''}${chk ? ' m-fic-conchk' : ''}" style="--nivel:${k.c}">
        <div class="m-fic-esc">${siluetaGrande(rv, k.c)}</div>
        <div class="m-fic-d">
          <div class="m-fic-n">${esc(r.item)}</div>
          <div class="m-fic-s">${esc(sub)}</div>
          <fieldset class="m-fic-caja">
            <legend class="m-fic-rot">On hand</legend>
            <div class="m-fic-big">
              <b style="color:${k.c}">${v ? '\u2248' + v.live.toFixed(1) : n2(r.onHand)}</b>
              <span>${conPar(r) ? 'of ' + n2(r.suggested) + ' par' : 'on hand'}</span>
              ${out ? `<span class="m-fic-x">${out}</span>` : ''}${lap}
            </div>
            ${av ? `<div class="m-fic-av" style="color:${k.c}">${esc(av)}</div>` : ''}
          </fieldset>
        </div>
        ${v ? '<span class="m-live m-fic-live"><i></i>Live</span>' : ''}
        ${sem}
        ${chk}
        ${pie}
      </div>`;
    }

    return `
      <div class="m-fic m-fic-${clase(k)}${v ? ' m-fic-conlive' : ''}${sem ? ' m-fic-consem' : ''}${pie ? ' m-fic-conpie' : ''}${chk ? ' m-fic-conchk' : ''}">
        ${silueta(rv, k.c)}
        <div class="m-fic-d">
          <div class="m-fic-n">${esc(r.item)}</div>
          <div class="m-fic-s">${esc(sub)}</div>
          <div class="m-fic-big">
            <b style="color:${k.c}">${v ? '\u2248' + v.live.toFixed(1) : n2(r.onHand)}</b>
            <span>${conPar(r) ? 'of ' + n2(r.suggested) : 'on hand'}</span>${lap}
          </div>
          ${out ? `<div class="m-fic-x">${out}</div>` : ''}
          ${av ? `<div class="m-fic-av" style="color:${k.c}">${esc(av)}</div>` : ''}
        </div>
        ${o.hueco ? '<div class="m-fic-g"></div>' : ''}
        ${v ? '<span class="m-live m-fic-live"><i></i>Live</span>' : ''}
        ${sem}
        ${chk}
        ${pie}
      </div>`;
  }

  window.BarStockProductHero = {
    html, tono, silueta, siluetaGrande, parDe, diasQueAguanta, aviso, semana,
    SEMANAS_PARA_FIAR
  };
})();
