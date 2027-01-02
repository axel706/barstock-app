(() => {
  if (window.BarStockMobileSearch) return;

  // ── Buscar un producto desde el teléfono ─────────────────────────────
  //
  // El caso real: Axel no está en el restaurante, le escriben "no hay St
  // Germain", y necesita contestar en diez segundos. Hoy eso son cuatro
  // toques y una tabla de ocho columnas pensada para una pantalla de 27
  // pulgadas.
  //
  // Dos niveles a propósito:
  //
  //   LISTA   la respuesta corta — cuánto hay, dónde, y ya. La mayoría
  //           de las veces no hace falta abrir nada.
  //   FICHA   al tocar uno: para cuántos días alcanza, el par, cuándo
  //           se pidió. Lo que hace falta para DECIDIR, no sólo para
  //           contestar.
  //
  // ── Los que están en cero también salen ──────────────────────────────
  //
  // "No aparece en la búsqueda" y "no hay existencias" son dos
  // respuestas distintas, y si el producto en cero se escondiera se
  // verían igual. El que no tiene sale, en rojo, diciéndolo.
  //
  // ── Y los escondidos también ─────────────────────────────────────────
  //
  // La regla de esconder lo que no se mueve vale para la lista de
  // inventario, no para una búsqueda: buscar algo por su nombre es la
  // prueba de que lo quieres ver.

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const n2 = (x) => String(Math.round((Number(x) || 0) * 100) / 100);

  // Cuatro semanas es el listón que ya usa Pour-IQ para dejar de
  // "observar". Por debajo de eso el promedio es una corazonada, y
  // "te alcanza para 6 días" calculado sobre una corazonada es
  // justamente el tipo de dato que se cree y no se debería.
  const SEMANAS_PARA_FIAR = 4;

  let _q = '';
  // Qué ficha está abierta, para poder repintarla sin cerrarla.
  let _ficha = -1;
  // Su nombre: el índice deja de valer cuando el maestro se recarga.
  let _fichaItem = null;

  function master() { return (window.state && window.state.master) || []; }

  // La cabecera del producto y el color de su estado viven en
  // `src/product-hero.js`, porque los comparte con la hoja de
  // Inventory. Aqui solo se piden.
  //
  // Con respaldo, y no por elegancia: `tono()` lo llama CADA fila de
  // la lista. Sin el, un fallo al cargar ese archivo no dejaria la
  // ficha sin adorno — tiraria la pantalla de busqueda entera, que es
  // de las mas usadas. El respaldo era el mismo criterio copiado, y se
  // separo del de la lista de Inventory: ahora es gris y sin aviso. Sin
  // el modulo, mejor sin color que con una tercera regla.
  const HERO = () => window.BarStockProductHero;

  // La hoja abierta, si hay. Vive en <body> como las demas hojas de la
  // app, no dentro de la pantalla: asi el teclado y el scroll de los
  // resultados no la arrastran.
  function cerrarHoja() {
    const h = document.getElementById('mSheet');
    if (h) h.remove();
    // La ficha es una PANTALLA desde el 2026-12-09 (F1, abajo): se quita
    // con ella el atrás de la banda que puso al abrirse.
    const ed = pantallaFicha();
    if (ed) {
      ed.remove();
      const M = window.BarStockMobile;
      if (M && M.salirBanda) M.salirBanda();
    }
    _ficha = -1;
  }
  // Atrás con la ficha abierta: a la lista, o al sitio desde donde se
  // abrió (abrirItem). Las dos salidas, la banda y el gesto del borde.
  let _volverA = null;
  function atrasFicha() {
    const v = _volverA;
    _volverA = null;
    cerrarHoja();
    if (v) v();
  }
  const pantallaFicha = () => document.querySelector('.m-screen[data-screen="search"] > .m-ed');
  const hojaAbierta = () => !!document.getElementById('mSheet') || !!pantallaFicha();

  function tono(r) {
    const H = HERO();
    if (H && H.tono) return H.tono(r);
    return { c: '#94a3b8', t: Number(r.onHand) > 0 ? '' : 'out of stock' };
  }

  // La cabecera entera. Sin el modulo, los datos en texto: feo, pero
  // la ficha sigue diciendo que producto es y cuanto hay.
  function cabecera(r, par, aviso) {
    const H = HERO();
    // `hueco` abre la ranura de la derecha, donde va la grafica de las
    // semanas. La llena `pintarSemanas` cuando llegue la consulta.
    // Sin `aviso`: lo decide product-hero, que sabe si hay LIVE y si
    // Toast lo vende ("Out Fri" en vez de los días de Pour·IQ).
    if (H && H.html) return H.html(r, { par, hueco: true, lapiz: master().indexOf(r) });
    const k = tono(r);
    return `<div class="m-fic m-fic-bien"><div class="m-fic-d">
      <div class="m-fic-n">${esc(r.item)}</div>
      <div class="m-fic-big"><b style="color:${k.c}">${n2(r.onHand)}</b>
      <span>${Number(r.suggested) > 0 ? 'of ' + n2(r.suggested) : 'on hand'}</span></div>
      ${aviso ? `<div class="m-fic-av" style="color:${k.c}">${esc(aviso)}</div>` : ''}
      </div></div>`;
  }

  function parDe(r) {
    const m = window.parAdjustments;
    if (!m || !m.size) return null;
    return m.get(r.item + '||' + (r.code || '')) || null;
  }

  function norm(s) {
    return typeof window.normalizeName === 'function'
      ? window.normalizeName(s || '')
      : String(s || '').trim().toLowerCase();
  }

  function buscar(q) {
    const t = norm(q);
    if (t.length < 2) return [];
    return master()
      .filter(r => norm(r.item).includes(t) || norm(r.code).includes(t))
      .sort((a, b) => {
        // Primero los que empiezan por lo que escribiste: con "cas",
        // Casamigos antes que "Delicias del Cascabel".
        const ea = norm(a.item).startsWith(t) ? 0 : 1;
        const eb = norm(b.item).startsWith(t) ? 0 : 1;
        if (ea !== eb) return ea - eb;
        return String(a.item).localeCompare(String(b.item));
      })
      .slice(0, 40);
  }

  // ── El color del numero es la respuesta rapida ───────────────────────

  // ── Lista ────────────────────────────────────────────────────────────

  function pintarLista(host) {
    const caja = host.querySelector('#msList');
    const cnt = host.querySelector('#msCount');
    if (!caja) return;

    // Cualquier pintado deja sin efecto el resto pendiente del anterior.
    _tanda++;
    clearTimeout(_espera);
    const PQ = window.BarStockMobilePreguntas, cx = PQ ? ctxPreguntas(host) : null;
    if (norm(_q).length < 2) {
      // Con el campo vacío, las preguntas que se pueden tocar (Axel,
      // 2026-12-30); sin ninguna que se pueda contestar, lo de siempre.
      const listas = PQ ? PQ.vacio(cx) : '';
      caja.innerHTML = listas || '<div class="m-empty">Type at least two letters.</div>';
      if (listas) PQ.enganchar(caja);
      if (cnt) cnt.textContent = '';
      return;
    }

    let res = buscar(_q);
    // Primero, siempre, la búsqueda de botellas. Sólo si no hay ninguna
    // se mira si es una pregunta (mobile-preguntas.js).
    const resp = !res.length && PQ ? PQ.responder(_q, _op, cx) : null;
    if (resp && resp.tarjetas) res = resp.tarjetas;
    if (cnt) cnt.textContent = res.length ? res.length + ' match' + (res.length === 1 ? '' : 'es') : '';

    if (!res.length) {
      const nada = `
        <div class="m-nada">
          <span class="m-nada-i"><i class="ti ti-search-off" aria-hidden="true"></i></span>
          <b>Nothing called “${esc(_q)}”</b>
          <small>If it is on the shelf, it is not in the inventory yet.</small>
        </div>`;
      if (!resp || !resp.html) { caja.innerHTML = nada; return; }
      const poner = () => { caja.innerHTML = (resp.nada ? nada : '') + resp.html; PQ.enganchar(caja); _dicho = _q; };
      // "No sé esa palabra" a media palabra sería un regaño en cada letra:
      // espera a que se deje de escribir. Mientras, no se queda a la vista
      // la botella de lo que se escribió antes.
      if (!resp.espera || _dicho === _q) { poner(); return; }
      if (resp.nada) caja.innerHTML = nada;
      else if (caja.querySelector('.m-res, .m-nada')) caja.innerHTML = '';
      const t = _tanda;
      _espera = setTimeout(() => { if (t === _tanda && caja.isConnected) poner(); }, ESPERA);
      return;
    }

    // ── Cada resultado es la tarjeta de la ficha ─────────────────────
    //
    // Eran filas de texto. Axel pidió la MISMA tarjeta que abre la ficha
    // —botella, cifra con su color, "Runs out in…"—. Llevaba las ZONAS en
    // el hueco de la derecha hasta el LIVE (Axel, 2026-11-11): con
    // "≈1.4" en grande, "1 Bar · 1 Closet" suma 2, lo contado, y la
    // tarjeta se contradecía. Las zonas salen sólo en la ficha, con la
    // fecha del conteo debajo. La gráfica de semanas también se queda en
    // la ficha: es una consulta por producto, y en una lista serían
    // decenas. Lo que sí lleva la lista, si tiene "Live", es la línea de
    // esta semana (Axel, 2026-11-13, opción A): sale de lo ya leído por
    // live-cache, sin consultas por tarjeta.
    //
    // `m-res` sigue en el envoltorio porque es lo que se toca para abrir
    // la ficha, igual que con la fila.
    //
    // ── Las primeras ya, el resto en el fotograma siguiente ──────────
    //
    // Con la botella grande (L1, 2026-12-09) cada tarjeta pesa unos 14 KB
    // y pintar las 40 de golpe costaba ~230 ms por letra en un teléfono
    // lento (medido en Chromium frenado 4×; antes de L1, ~100). Caben dos
    // o tres en pantalla: se pintan PRIMERAS y el resto llega después,
    // sin bloquear la letra siguiente. Si entre tanto se volvió a pintar
    // (otra letra, el LIVE), el resto de ESTA vez se tira: `_tanda`.
    const tanda = ++_tanda;
    const abrir = (i) => ficha(host, i), repintar = () => pintarLista(host);
    caja.innerHTML = res.slice(0, PRIMERAS).map(r => tarjetaResultado(r)).join('');
    engancharResultados(caja, abrir, repintar);
    // Debajo de una botella sola, lo que se puede preguntar de ella.
    if (res.length === 1 && PQ) {
      const ch = PQ.chips(res[0], cx);
      if (ch) { caja.insertAdjacentHTML('beforeend', ch); PQ.enganchar(caja); }
    }
    if (res.length <= PRIMERAS) return;
    // De doce en doce: las 34 que faltan de una vez eran otro tirón de
    // ~100 ms justo cuando llega la letra siguiente.
    let desde = PRIMERAS;
    const luego = (fn) => {
      if (typeof window.requestAnimationFrame === 'function') window.requestAnimationFrame(() => setTimeout(fn, 0));
      else setTimeout(fn, 0);
    };
    const resto = () => {
      if (tanda !== _tanda || !caja.isConnected) return;
      caja.insertAdjacentHTML('beforeend', res.slice(desde, desde + TANDA).map(r => tarjetaResultado(r)).join(''));
      desde += TANDA;
      engancharResultados(caja, abrir, repintar);
      if (desde < res.length) luego(resto);
    };
    luego(resto);
  }
  const PRIMERAS = 6, TANDA = 12;
  let _tanda = 0;

  // ── Las preguntas (mobile-preguntas.js) ──────────────────────────────
  // `_op`: la botella que se tocó en "Which one?" o en una sugerencia. Vale
  // para ese texto; en cuanto se escribe otra letra, se olvida.
  const ESPERA = 700;
  let _op = null, _espera = 0, _dicho = null;
  function ctxPreguntas(host) {
    return {
      preguntar(texto, o) {
        const inp = host.querySelector('#msInput'), sc = host.querySelector('#msScroll');
        _q = texto; _op = o || null;
        // Sin teclado: se tocó, y la respuesta tiene que verse entera.
        if (inp) { inp.value = texto; try { inp.blur(); } catch (e) {} }
        cerrarHoja();
        pintarLista(host);
        if (sc) sc.scrollTop = 0;
      },
      abrirItem(nombre) {
        const i = master().findIndex(r => r && r.item === nombre);
        if (i >= 0) ficha(host, i);
      },
      repintar() { if (host.classList.contains('on') && !hojaAbierta()) pintarLista(host); }
    };
  }

  // ── Una tarjeta de resultado y sus botones ──────────────────────────
  //
  // Fuera de pintarLista porque el buscador del escritorio (desk-search.js,
  // 2026-11-25, lámina A) pinta LAS MISMAS tarjetas en su panel: una sola
  // tarjeta, con su "Tell the team it's low" y su lápiz. Cada uno dice
  // cómo abrir la ficha y cómo repintar su lista.
  function tarjetaResultado(r) {
    const H = HERO();
    const mi = master().indexOf(r);
    if (H && H.html) {
      return `<div class="m-res m-res-fic" data-i="${mi}" role="button" tabindex="0">
          ${H.html(r, { lista: true, par: parDe(r), semana: true, pie: bajo(r, mi), lapiz: mi })}</div>`;
    }
    // Sin el módulo, la fila de antes: fea, pero dice qué hay.
    const k = tono(r);
    return `
        <button type="button" class="m-card m-res" data-i="${mi}">
          <span class="m-res-l">
            <span class="m-res-n">${esc(r.item)}</span>
            <span class="m-res-s">${esc(r.vendor || '')}</span>
          </span>
          <span class="m-res-r">
            <b style="color:${k.c}">${n2(r.onHand)}</b>
            <small>${esc(k.t)}</small>
          </span>
          <i class="ti ti-chevron-right m-chev" aria-hidden="true"></i>
        </button>`;
  }

  function engancharResultados(caja, abrir, repintar) {
    caja.querySelectorAll('.m-res').forEach(b => {
      b.onclick = () => abrir(Number(b.dataset.i));
    });
    // Los botones de "Running low" viven DENTRO de la tarjeta, que abre la
    // ficha al tocarla: sin parar el toque, abrirían las dos cosas.
    // El lápiz y "Change" (check-shelf.js) también viven dentro.
    caja.querySelectorAll('[data-check]').forEach(b => {
      b.onclick = (ev) => {
        ev.stopPropagation();
        const r = master()[Number(b.dataset.check)];
        if (r && window.BarStockCheckShelf) window.BarStockCheckShelf.abrir(r);
      };
    });
    caja.querySelectorAll('[data-low], [data-low-x]').forEach(b => {
      b.onclick = (ev) => {
        ev.stopPropagation();
        const r = master()[Number(b.dataset.low != null ? b.dataset.low : b.dataset.lowR)];
        if (!r) return;
        if (b.hasAttribute('data-low')) avisarBajo(repintar, r);
        else quitarDeLista(repintar, b);
      };
    });
  }

  // ── "Running low" (Axel, 2026-11-15, lámina 1) ───────────────────────
  //
  // Desde cualquier tarjeta, también lo que la app no avisó. Pide
  // CUÁNTAS quedan (el teclado de num-pad.js) y hace dos cosas:
  //   1. Una verificación (stock-checks.js): el LIVE de ese producto parte
  //      de ese número hasta el siguiente conteo, igual que "I have
  //      enough". Axel: "el número del bartender sí corrige". on_hand no
  //      se toca.
  //   2. Una línea de persona en To buy, con el "Order N" calculado con
  //      ESE número (shopping-list.sugerido) y la nota "only N left".
  // Pide el permiso "Report running low"; el bartender lo tiene de
  // fábrica, y el candado de guest.js le deja escribir justo esas dos
  // filas. Ya en la lista, la tarjeta lo dice con quién; "Remove" sólo
  // para quien compra ("Make and send orders"), y quita la línea, no la
  // verificación: por eso no se llama "Undo".
  const G = () => window.BarStockGuest;
  const puede = (k) => { const g = G(); return !g || !g.puede || g.puede(k); };
  const quien = () => { const g = G(); return (g && g.nombre && g.nombre()) || ''; };
  const TB = () => window.BarStockMobileToBuy;
  const n1 = (x) => (Math.round((Number(x) || 0) * 10) / 10).toFixed(1);

  function bajo(r, mi) {
    const l = TB() && TB().deProducto ? TB().deProducto(r.item) : null;
    if (l && l.status === 'ordered') {
      return `<div class="m-low-hecho m-low-pedido"><span>Ordered${l.order_ref ? ' · ' + esc(l.order_ref) : ''}</span></div>`;
    }
    if (l) {
      const dice = l.reason === 'app' ? 'Running out' : (l.note || 'Running low');
      return `<div class="m-low-hecho"><span>On the list · ${esc(l.added_by ? l.added_by + ': ' : '')}${esc(dice)}</span>${
        puede('ordenes') ? `<button type="button" class="m-low-x" data-low-x="${esc(l.id)}" data-low-r="${mi}">Remove</button>` : ''}</div>`;
    }
    if (!puede('avisar_bajo')) return '';
    // "Tell the team it's low" con su megáfono (Axel, 2026-11-15, B en
    // naranja): "Running low" se leía como el estado del producto, no
    // como algo que se puede hacer.
    return `<button type="button" class="m-low-b" data-low="${mi}"><i class="ti ti-speakerphone" aria-hidden="true"></i>Tell the team it’s low</button>`;
  }

  function avisarBajo(repintar, r) {
    const LC = window.BarStockLiveCache;
    const queda = LC && LC.cuanto ? LC.cuanto(r) : Number(r.onHand) || 0;
    const vivo = !!(LC && LC.vivo && LC.vivo(r));
    window.BarStockNumPad.abrir({
      titulo: r.item,
      sub: 'How many are left? ' + (vivo ? 'Live says &asymp;' : 'The count says ') + esc(n1(queda)),
      boton: (v) => 'Add to the list · ' + v + ' left',
      nota: 'Live starts from this until the next count. The count itself does not change.',
      guardar: async (n) => {
        const SC = window.BarStockStockChecks, SL = window.BarStockShoppingList;
        if (!SC || !SL) return { ok: false, error: 'Not loaded.' };
        const c = await SC.guardar({ item: r.item, n, decia: queda, por: quien() });
        if (!c.ok) return c;
        // Quien avisa quiere que alguien lo mire: aunque lo que viene en
        // camino alcance (la cuenta da 0), la línea va con 1, que se
        // cambia en To buy.
        const qty = Math.max(1, SL.sugerido(r, n) || 0);
        const a = await SL.anadir({ item: r.item, qty, motivo: 'person', por: quien(),
          nota: n > 0 ? 'only ' + n + ' left' : 'none left' });
        if (LC && LC.caducar) LC.caducar();
        // La verificación ya está guardada: si la lista falla, se dice
        // así, no como si no se hubiera guardado nada.
        if (!a.ok) return { ok: false, error: 'the count of ' + n + ' was saved, but it was not added to the list (' + (a.error || 'unknown error') + ')' };
        if (TB() && TB().cargar) TB().cargar().then(() => repintar());
        return { ok: true };
      }
    });
  }

  function quitarDeLista(repintar, b) {
    const SL = window.BarStockShoppingList;
    b.disabled = true;
    SL.quitar(b.dataset.lowX, quien()).then(x => {
      if (!x.ok) {
        b.disabled = false;
        if (window.BarStockToast) window.BarStockToast.show('Not removed: ' + (x.error || 'unknown error'));
        return;
      }
      if (TB() && TB().cargar) TB().cargar().then(() => repintar());
    });
  }

  // ── Dónde están ──────────────────────────────────────────────────────
  //
  // Sólo si las zonas están encendidas. Con la función apagada no se
  // dice nada: "Zones are off, turn them on in Settings" es un ajuste
  // metido en una ficha de producto, y en el teléfono estorba más de
  // lo que informa.

  // ── De qué factura vino este precio ──────────────────────────────────
  //
  // Después de que una factura actualice un precio, la ficha pone
  // $28.50 y no hay forma de saber si eso se tecleó en marzo o llegó
  // el martes. Esta línea lo dice, y de paso cuánto se movió.

  async function pintarOrigenPrecio(caja, item) {
    const el = caja.querySelector('#msPrecio');
    const P = window.BarStockMarginEdgePurchases;
    if (!el || !P || !P.leerHistorial) return;

    let h = null;
    try {
      const todo = await P.leerHistorial(200);
      h = todo.find(x => x.item_name === item) || null;
    } catch (e) { return; }
    if (!h) return;

    const p = P._pct ? P._pct(h.price_before, h.price_after) : null;
    // Subir un coste es malo y bajarlo es bueno: el color va con lo
    // que significa, no con el signo.
    const col = p === null ? '' : p > 0 ? '#fca5a5' : '#6ee7b7';
    const sig = p === null ? '' : (p > 0 ? '+' : '') + p + '%';

    el.innerHTML = '<div class="m-fuente">' +
      'from invoice ' + esc(h.invoice_number || '—') +
      (h.invoice_date ? ' · ' + esc(h.invoice_date) : '') +
      (sig ? ' · <b style="color:' + col + '">' + esc(sig) + '</b> vs ' +
             '$' + Number(h.price_before).toFixed(2) : '') +
      '</div>';
  }

  // El bloque "Transfers" de la ficha (transfer-confirm.js): lee, pinta
  // y engancha. Al tocar algo se lee otra vez y se repinta sólo el bloque.
  async function pintarTransfers(caja, item) {
    const el = caja.querySelector('#msTrfs');
    const TC = window.BarStockTransferConfirm;
    if (!el || !TC) return;
    const pinta = () => { el.innerHTML = TC.ficha(item); TC.enganchar(el, () => TC.cargar().then(pinta)); };
    pinta();
    await TC.cargar();
    pinta();
  }

  async function pintarZonas(caja, item) {
    const el = caja.querySelector('#msZonas');
    const Z = window.BarStockZones;
    if (!el || !Z) return;

    try { if (!Z.lista().length) await Z.cargar(); } catch (e) {}
    if (!Z.activas || !Z.activas()) return;

    el.innerHTML = '<div class="m-zon"><span class="m-zon-k">Where it is</span>' +
                   '<span class="m-zon-wait">Looking…</span></div>';
    let d = null;
    try { d = await Z.donde(item); } catch (e) {}

    // ── Y CUANDO se contó ────────────────────────────────────────────
    //
    // El panel de escritorio siempre lo ha dicho. El teléfono pinta su
    // propio bloque —la hoja no es el panel lateral— y al escribirlo se
    // dejó fuera la fecha. No es adorno: "1 en el closet" de un conteo
    // de hace cinco días manda a alguien a buscar algo que ya se acabó.
    //
    // El cálculo se pide a Zones en vez de repetirlo aquí, así que de
    // paso el móvil hereda el ámbar a los siete días.
    const c = (Z.cuando && d && d.at) ? Z.cuando(d.at) : null;

    // ── Lo que llegó desde el conteo (Axel, 2026-11-11, opción A) ────
    //
    // Las zonas son lo que se CONTÓ; lo que llegó después por pedido
    // está en el bar, pero nadie dijo en qué zona. Va como una pieza más,
    // punteada y en verde para que no se lea como una zona, y de dónde
    // vino junto a la fecha del conteo. Sale de live-cache, el mismo
    // número que suma el LIVE de la cabecera.
    const LC = window.BarStockLiveCache;
    const r = master().find(x => x && x.item === item);
    const ll = LC && r ? LC.llegadas(r) : null;
    const pieza = ll ? `<span class="m-zon-t lleg"><b>+${n2(ll.n)}</b>Arrived</span>` : '';

    if (!d || !d.zonas || !d.zonas.length) {
      // Hay zonas puestas pero este producto no se ha repartido. No es
      // lo mismo que no tener zonas, y se dice.
      el.innerHTML = '<div class="m-zon"><span class="m-zon-k">Where it is</span>' +
                     '<span class="m-zon-wait">Not counted by zone yet</span>' +
                     (ll ? '<div class="m-zon-s">' + pieza + '</div>' +
                       '<span class="m-zon-when">' + esc(ll.txt.charAt(0).toUpperCase() + ll.txt.slice(1)) + '</span>' : '') +
                     '</div>';
      return;
    }

    const cuando = c && c.txt
      ? '<span class="m-zon-when' + (c.viejo ? ' viejo' : '') + '">' + esc(c.txt) + (ll ? ' · ' + esc(ll.txt) : '') + '</span>'
      : ll ? '<span class="m-zon-when">' + esc(ll.txt.charAt(0).toUpperCase() + ll.txt.slice(1)) + '</span>' : '';

    el.innerHTML =
      '<div class="m-zon"><span class="m-zon-k">Where it is</span>' +
      '<div class="m-zon-s">' +
        d.zonas.map(z => `
          <span class="m-zon-t${Number(z.botellas) > 0 ? '' : ' cero'}">
            <b>${n2(z.botellas)}</b>${esc(z.zona)}
          </span>`).join('') + pieza +
      '</div>' + cuando + '</div>';
  }

  // ── Lo vendido en Toast (Axel, 2026-11-12, opción A) ────────────────
  //
  // Los siete días cerrados hasta ayer, en botellas, con una raya en lo
  // de un día normal; y debajo, lo vendido desde el conteo y ayer contra
  // lo normal de ese día. SÓLO BOTELLAS: Axel quitó el dinero de la
  // ficha, porque un cóctel no se puede repartir entre sus botellas (ni
  // entre los mixers, la menta o el lime juice que no se cuentan), y un
  // "$10" de Tito's escondería todo lo que se fue en martinis.
  //
  // Cada número sale de donde ya existe, para no tener dos:
  //   · las botellas por día, de toast-sales (la lectura de la tarjeta
  //     del Home y del LIVE);
  //   · "un día normal", de las medianas con que run-out calcula cuándo
  //     se acaba (live-cache.medianas);
  //   · "since the count", de lo vendido que resta el LIVE.
  // Las barras usan el estilo de la tarjeta del Home (.m-ts-g).
  //
  // Lo que Toast no vende (la cerveza) y no tiene ventas esa semana no
  // lleva el bloque: siete barras a cero dirían "no se vendió" de algo
  // que Toast no sabe vender.
  // El día elegido en la ficha abierta; null es ayer. ficha() lo pone a
  // null cada vez que se abre una.
  let _diaFicha = null;

  function pintarVentasFicha(caja, r) {
    const el = caja && caja.querySelector('#msVentas');
    const TS = window.BarStockToastSales, LC = window.BarStockLiveCache;
    if (!el || !TS || !r) return;
    TS.ahora().then(V => {
      // La ficha pudo cambiar mientras se leía: no pintar la de otro.
      if (!el.isConnected || !V || !V.cargados) { if (el.isConnected) el.innerHTML = ''; return; }
      const sem = TS.semanaDe(V.base, r.item);
      const med = LC && LC.medianas ? LC.medianas(r) : null;
      const vende = !!(LC && LC.toastLoVende(r));
      if (!vende && !sem.some(x => x.botellas > 0)) { el.innerHTML = ''; return; }
      const normal = (x) => med && x.cargado ? med[x.semana] : null;
      const tope = Math.max(1e-9, ...sem.map(x => Math.max(x.botellas, normal(x) || 0)));
      const pct = (n) => Math.max(0, Math.min(100, n / tope * 100)).toFixed(1) + '%';
      const b1 = (n) => String(Math.round((Number(n) || 0) * 10) / 10);
      // Tocar una barra elige ese día (Axel: "no puedo pulsar en un día
      // distinto al actual"), como en la tarjeta del Home. Por defecto,
      // ayer, que se dice "yesterday".
      const i = _diaFicha === null || _diaFicha >= sem.length ? sem.length - 1 : _diaFicha;
      const dia = sem[i];
      const nombreDia = i === sem.length - 1 ? 'yesterday' : dia.dia;
      const v = LC ? LC.vivo(r) : null;
      // Desde el conteo: lo vendido del LIVE. Sin LIVE (conteo activo,
      // o nada vendido desde el conteo) se dice sólo lo del día.
      const desde = v ? 'Since the count <b>' + b1(v.vendido) + ' btl</b> · ' : '';
      const n = normal(dia);
      el.innerHTML = `
        <div class="m-vt">
          <div class="m-vt-k">Sold in Toast <span>last 7 days</span></div>
          <div class="m-ts-g">
            ${sem.map((x, k) => `
              <div class="m-ts-b${k === i ? ' on' : ''}" data-d="${k}" role="button" tabindex="0"
                   aria-label="${x.dia}: ${b1(x.botellas)} bottles">
                <i style="height:${pct(x.botellas)}"></i>
                ${normal(x) !== null ? `<u style="bottom:${pct(normal(x))}"></u>` : ''}
              </div>`).join('')}
          </div>
          <div class="m-ts-d">${sem.map((x, k) => `<span class="${k === i ? 'on' : ''}">${x.dia}</span>`).join('')}</div>
          <div class="m-vt-s">${desde}${nombreDia} <b>${b1(dia.botellas)}</b>${n !== null
            ? ' <span>(usual ' + dia.dia + ' ' + b1(n) + ')</span>' : ''}</div>
        </div>`;
      el.querySelectorAll('[data-d]').forEach(b => {
        const elegir = () => { _diaFicha = Number(b.dataset.d); pintarVentasFicha(caja, r); };
        b.onclick = elegir;
        b.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); elegir(); } };
      });
    }).catch(e => { console.warn('[ficha] Toast Sales', e); });
  }

  // ── Las últimas semanas ──────────────────────────────────────────────
  //
  // Lo más rico que tenía el escritorio y no tenía el teléfono, y es
  // justo lo que una pantalla pequeña hace bien: de un vistazo dice si
  // este producto se mueve más o menos que de costumbre.
  //
  // Se pinta DESPUÉS, como las zonas: la hoja ya está arriba con todo
  // lo demás y no se queda esperando a una consulta.
  //
  // Va en el hueco de la cabecera, a la derecha del nombre. Empezó
  // siendo una tarjeta propia debajo de las zonas, y ahí se comía 110px
  // de una hoja que ya llegaba demasiado arriba mientras media cabecera
  // estaba en blanco. Los seis números bajo las barras se quedaron en
  // el camino: a este tamaño nadie lee "13.2" parado frente al estante,
  // lo que se lee es la forma.
  //
  // Sin historia no se pinta nada. En el escritorio el hueco se queda
  // con un "No weekly history yet" porque ahí el panel tiene una
  // rejilla fija y un vacío movería todo lo de abajo; aquí el hueco es
  // aire al lado de un nombre, y aire no se nota.

  const SEMANAS_GRAFICA = 6;

  async function pintarSemanas(caja, item) {
    const el = caja.querySelector('.m-fic-g');
    const W = window.BarStockProductWeeks;
    if (!el || !W) return;

    let s = [];
    try { s = await W.semanas(item, SEMANAS_GRAFICA); } catch (e) { return; }
    if (!s.length) return;

    const tope = Math.max(...s.map(x => Number(x.usado) || 0), 1);
    const r = W.rumbo(s);

    // El pie es la leyenda de lo que ya se está mirando: cuántas
    // semanas son y hacia dónde van. Sin él las barras son un dibujo
    // bonito del que no se sabe la escala ni el periodo.
    const pie = s.length + ' wks' + (r && r.d !== 0
      ? ' · <b style="color:' + (r.d > 0 ? '#86efac' : '#fca5a5') + '">' +
        (r.d > 0 ? '↑' : '↓') + Math.abs(r.d) + '</b>'
      : '');

    el.innerHTML =
      '<div class="m-fic-gb">' +
        s.map((x, i) => '<i style="height:' +
          Math.max(8, Math.round((Number(x.usado) || 0) / tope * 100)) + '%"' +
          (i === s.length - 1 ? ' class="hoy"' : '') + '></i>').join('') +
      '</div>' +
      '<div class="m-fic-gp">' + pie + '</div>';
  }

  // ── Pour·IQ, con su botón ────────────────────────────────────────────
  //
  // El teléfono ya decía "Pour·IQ says 3" y ahí se quedaba: te daba la
  // respuesta y te mandaba a la computadora a ejecutarla. Una
  // afordancia al revés.
  //
  // Tres estados, los mismos que el escritorio, porque los tres son
  // distintos y callarse uno confunde:
  //   · todavía mirando  → lo dice, y cuántas semanas le faltan
  //   · ya coincide      → no aparece nada; no hay nada que decir
  //   · hay salto        → el botón, con el paso de esta semana (par-paso.js)
  //   · ya se movió      → tampoco: un paso por semana
  const sinOrders = () => { const S = window.BarStockOrdersSwitch; return !!(S && S.apagado()); };
  function bloqueIQ(r, par) {
    const W = window.BarStockProductWeeks;
    // Sin órdenes en la app, Pour·IQ sigue aprendiendo sin decirlo.
    if (!W || sinOrders()) return '';
    const opt = par && par.suggestedOptimal != null ? Number(par.suggestedOptimal) : null;
    const sem = par && par.normalWeeks ? par.normalWeeks : 0;

    if (opt === null) {
      return sem
        ? '<div class="m-iqb mirando">Pour·IQ is still watching · ' +
          sem + ' of ' + SEMANAS_PARA_FIAR + ' weeks</div>'
        : '';
    }
    const x = window.BarStockParPaso ? window.BarStockParPaso.propuesta(r, par) : null;
    if (!x) return '';
    const destino = x.a;

    // Si el tope recorta el salto, se dice: un botón que pone 3 cuando
    // arriba se lee "says 6" parece que se equivocó.
    const recortado = destino !== opt;
    return '<div class="m-iqb">' +
      '<div class="m-iqb-t">Pour·IQ says the par should be ' + opt +
        (recortado ? ' · ' + x.cada + ' at a time' : '') + '</div>' +
      '<button type="button" class="m-iqb-b" id="msIQ" data-to="' + destino + '">' +
        'Apply → ' + destino + '</button>' +
    '</div>';
  }

  // ── Ficha ────────────────────────────────────────────────────────────

  function ficha(host, idx) {
    if (!master()[idx]) return;
    // ── Una PANTALLA, como la de producto de Inventory (F1) ─────────
    //
    // Axel, 2026-12-09, lámina "Do we have · the detail": la ficha deja
    // de ser la hoja que subía desde abajo y es la pantalla de producto
    // de Inventory (.m-ed): la botella grande, el nombre, On hand en su
    // caja y cada bloque en su caja con el rótulo en el borde; Received
    // y Add to order fijos abajo, donde Delete y Save. Sin la barra de
    // pestañas (la regla de :has de .m-ed), y el atrás de la banda, el
    // gesto del borde o tocar una pestaña vuelven a la lista, que sigue
    // detrás tal cual.
    cerrarHoja();
    // DESPUÉS de cerrarHoja(), que lo pone a -1. Se apuntaba antes y la
    // ficha abierta quedaba siempre en -1: refrescar() repintaba la lista
    // en vez de la ficha, y el LIVE que llegaba no la encontraba.
    _ficha = idx;
    _fichaItem = master()[idx].item;
    const ed = document.createElement('div');
    ed.className = 'm-ed m-edf';
    ed.setAttribute('role', 'dialog');
    ed.setAttribute('aria-label', 'Product');
    const caja = document.createElement('div');
    caja.className = 'm-ed-in m-ficha';
    ed.appendChild(caja);
    host.appendChild(ed);
    const M = window.BarStockMobile;
    // La banda sin título, como Inventory: el nombre ya va grande debajo.
    if (M && M.enBanda) M.enBanda('');
    if (M && M.alVolverBanda) M.alVolverBanda(atrasFicha);

    llenarFicha(caja, idx, () => rehacerFicha(host), false, { pantalla: true });
  }

  // ── Repintar la ficha abierta SIN desmontarla (2026-12-09) ─────────
  //
  // Cuando llega un cambio en tiempo real (alguien cuenta, entra una
  // orden) o tras Received / aplicar el par, se volvía a llamar a
  // ficha(): pantalla nueva desde cero. Dos fallos: quien leía abajo
  // saltaba arriba, y cerrarHoja() se llevaba el teclado de "cuántas hay"
  // (#mSheet) a media escritura. Ahora se rellena la MISMA caja, se
  // conserva lo rodado y no se toca ninguna hoja abierta encima.
  //
  // El producto se busca por su NOMBRE: la recarga cambia los objetos del
  // maestro y puede cambiar su orden, y el índice de antes apuntaría a
  // otro. Si ya no existe (lo borraron), se vuelve a la lista.
  function rehacerFicha(host) {
    const ed = pantallaFicha();
    const caja = ed && ed.querySelector('.m-ficha');
    if (!caja) { pintarLista(host); return; }
    const idx = master().findIndex(r => r && r.item === _fichaItem);
    if (idx < 0) { atrasFicha(); pintarLista(host); return; }
    _ficha = idx;
    const y = ed.scrollTop;
    // Los bloques (zonas, ventas…) se rellenan después, leyendo: mientras
    // tanto la caja no encoge, o lo rodado se recortaría.
    caja.style.minHeight = caja.offsetHeight + 'px';
    llenarFicha(caja, idx, () => rehacerFicha(host), false, { pantalla: true, conservar: true });
    ed.scrollTop = y;
    setTimeout(() => { if (caja.isConnected) caja.style.minHeight = ''; }, 800);
    // La lista de detrás, también al día para cuando se vuelva.
    pintarLista(host);
  }

  // El año del producto, mes a mes, con su porqué si sube o tiene
  // temporada (Trends, Axel 2026-12-25; lo dibuja mobile-trends.js). Se
  // pinta con lo ya guardado: sin datos suyos, sin caja.
  function cajaAno(item, b) {
    const X = window.BarStockMobileTrends, c = X && X.cajaAno ? X.cajaAno(item) : null;
    if (!c) return '';
    const h = b(esc(c.titulo), c.html);
    return c.verde ? h.replace('m-ed-caja m-edf-b', 'm-ed-caja m-edf-b m-tr-verde') : h;
  }

  // La cabecera de la pantalla: la botella grande de product-hero, la
  // misma de Inventory, con el lápiz de Check the shelf.
  function heroPantalla(r, par) {
    const H = HERO();
    if (H && H.html) return H.html(r, { grande: true, par, lapiz: master().indexOf(r) });
    return cabecera(r, par);
  }

  // ── Lo de dentro de la ficha, en cualquier caja ────────────────────
  //
  // Separado de la hoja (2026-11-25) porque el buscador del escritorio
  // (desk-search.js) pinta LA MISMA ficha en la columna derecha de su
  // panel: una sola ficha, con sus zonas, sus ventas, sus semanas, su
  // Pour·IQ y sus botones. `rehacer` es cómo se vuelve a pintar quien la
  // tiene (tras aplicar el par o recibir); `asa`, la del teléfono.
  function llenarFicha(caja, idx, rehacer, asa, o) {
    o = o || {};
    const r = master()[idx];
    if (!r || !caja) return;
    // Abrir una ficha vuelve a poner "Sold in Toast" en ayer: el día que
    // tocaste en otra (o en ésta, la vez anterior) no es el que buscas.
    // (Al repintar la que ya está abierta, `conservar`, se queda el día.)
    if (!o.conservar) _diaFicha = null;
    const par = parDe(r);
    const k = tono(r);

    const avg = par && par.avgUsed != null ? Number(par.avgUsed) : null;
    const semanas = par && par.normalWeeks ? par.normalWeeks : 0;

    // "Te alcanza para X dias" solo cuando el promedio se sostiene.
    // Con dos semanas de historia ese numero es una corazonada con
    // aspecto de dato, y es de los que se creen.
    const fiable = avg !== null && avg > 0 && semanas >= SEMANAS_PARA_FIAR;
    const H = HERO();
    const dias = !fiable ? null
      : H && H.diasQueAguanta ? H.diasQueAguanta(r, par)
      : Math.round((Number(r.onHand) || 0) / avg * 7);
    // Toast lo vende: "cuánto dura" lo dice "Out Fri" en la cabecera, y
    // "Lasts about · needs 4 weeks" de Pour·IQ sería la otra respuesta.
    const LC = window.BarStockLiveCache;
    const vende = !!(LC && LC.toastLoVende(r));

    // "1 days" era un fallo que llevaba ahi desde el principio.
    const cuantos = (n, u) => n + ' ' + u + (n === 1 ? '' : 's');

    // La tarjeta se tiñe segun como este el producto: lo primero que
    // se ve desde lejos es el color, no el numero.
    const par18 = n2(r.suggested);
    // El aviso lo escribe product-hero, con el mismo corte que el color.
    // Éste es sólo para la cabecera de respaldo, sin el módulo.
    const aviso = H && H.aviso ? H.aviso(r, dias)
      : Number(r.onHand) <= 0 ? 'Out of stock'
      : dias !== null ? 'Runs out in ' + cuantos(dias, 'day') : '';

    // Las filas del producto, las mismas en la hoja del escritorio y en
    // la pantalla del teléfono.
    const filas = `
        <div class="m-row">
          <span><i class="ti ti-trending-up" aria-hidden="true"></i> Uses per week</span>
          <b>${avg !== null ? avg : '—'}</b></div>
        <!-- El par, a secas. Lo que Pour·IQ opina tiene su propio bloque
             y su botón, debajo: decirlo en los dos sitios era decirlo dos
             veces. -->
        ${sinOrders() ? '' : `<div class="m-row">
          <span><i class="ti ti-brain" aria-hidden="true"></i> Par</span>
          <b>${par18}</b></div>`}
        <div class="m-row m-row-end">
          <span><i class="ti ti-tag" aria-hidden="true"></i> Unit price</span>
          <b>${Number(r.value) > 0 ? '$' + Number(r.value).toFixed(2) : '—'}</b></div>
        <!-- De qué factura salió ese precio; se rellena después leyendo
             el registro. Si nunca vino de una, no pone nada. -->
        <div id="msPrecio"></div>
        ${dias === null && !vende ? `<div class="m-row m-row-end">
          <span><i class="ti ti-hourglass" aria-hidden="true"></i> Lasts about</span>
          <b><span class="m-soft">needs ${SEMANAS_PARA_FIAR} weeks · has ${semanas}</span></b></div>` : ''}`;

    // ── La pantalla del teléfono (F1, 2026-12-09) ──────────────────
    // Cada bloque en su caja con el rótulo en el borde (<fieldset>, las
    // cajas de la pantalla de producto): el rótulo de dentro de cada
    // bloque se esconde (lo dice el legend) y una caja vacía no sale
    // (zonas apagadas, sin transfers, lo que Toast no vende). Las
    // semanas, que en la hoja iban junto al nombre, van en su renglón.
    if (o.pantalla) {
      const iq = bloqueIQ(r, par);
      const b = (t, html) => `<fieldset class="m-ed-caja m-edf-b"><legend class="m-ed-lab">${t}</legend>${html}</fieldset>`;
      caja.innerHTML = `
      <div class="m-ed-hero">${heroPantalla(r, par)}</div>
      ${b('Where it is', '<div class="m-edf-c" id="msZonas"></div>')}
      ${b('Transfers', '<div class="m-edf-c" id="msTrfs"></div>')}
      ${b('Sold in Toast · last 7 days', '<div class="m-edf-c" id="msVentas"></div>')}
      ${cajaAno(r.item, b)}
      ${b('This product', `<div class="m-rows">${filas}
        <div class="m-row m-edf-sem"><span><i class="ti ti-chart-bar" aria-hidden="true"></i> Last weeks</span><div class="m-fic-g"></div></div></div>`)}
      ${iq ? b('Pour·IQ', iq) : ''}
      <div class="m-ed-acts">
        <button type="button" id="msRecv">Received</button>
        <button type="button" id="msAdd">Add to order</button>
      </div>`;
    } else caja.innerHTML = `
      ${asa ? '<div class="m-sheet-grip"></div>' : ''}

      <!-- La MISMA cabecera que usa la hoja de Inventory. Es un solo
           sitio a proposito: dos copias acaban diciendo cosas
           distintas el dia que una se toque. -->
      ${cabecera(r, par, aviso)}

      <div id="msZonas"></div>
      <div id="msTrfs"></div>
      <div id="msVentas"></div>

      <div class="m-card m-rows">${filas}
      </div>

      ${bloqueIQ(r, par)}

      <div class="m-acts">
        <button type="button" class="m-act" id="msAdd"><i class="ti ti-plus" aria-hidden="true"></i> Add to order</button>
        <button type="button" class="m-act" id="msRecv"><i class="ti ti-truck-delivery" aria-hidden="true"></i> Received</button>
      </div>
`;


    // ── Aplicar el par ───────────────────────────────────────────────
    //
    // Se desactiva mientras escribe y sólo se repinta si el PATCH
    // devolvio bien. Un par que no se guardo y dice que si es peor que
    // un error en pantalla: la siguiente orden sale con el numero
    // viejo y nadie se entera.
    const iq = caja.querySelector('#msIQ');
    if (iq) iq.onclick = async () => {
      const destino = Number(iq.dataset.to);
      iq.disabled = true;
      iq.textContent = 'Saving…';
      try {
        await window.BarStockProductWeeks.aplicarPar(r, destino);
        if (window.BarStockToast) window.BarStockToast.show('Par set to ' + destino);
        if (typeof window.render === 'function') window.render();
        rehacer();
      } catch (e) {
        console.warn('[ficha] no se pudo aplicar el par', e);
        iq.disabled = false;
        iq.textContent = 'Could not save · retry';
      }
    };

    const add = caja.querySelector('#msAdd');
    if (add) add.onclick = () => {
      // Con el proveedor del propio producto: sin el, el dialogo mira
      // la pestaña del escritorio y se cierra sin abrir nada.
      if (!window.BarStockAddToOrder) return;
      if (!window.BarStockAddToOrder.open(r.vendor)) {
        const D = window.BarStockDialog;
        const t = 'This vendor does not take manual order lines.';
        if (D && D.avisar) {
          D.avisar({ titulo: t,
            cuerpo: (r.vendor || 'This vendor') + ' orders are built from the ' +
                    'cycle. Change the quantity from Orders instead.' });
        } else window.alert(t);
      }
    };
    const recv = caja.querySelector('#msRecv');
    if (recv) recv.onclick = () => {
      if (window.BarStockStockIn) window.BarStockStockIn.open(r, rehacer);
    };
    // El lápiz de la cabecera y su "Change" (check-shelf.js). Delegado en
    // la caja: alLive() cambia la cabecera entera cuando se rehace el
    // LIVE, y un onclick puesto en el botón viejo se perdería con ella.
    // Una sola vez por caja: rehacerFicha() rellena la misma, y dos
    // escuchas abrirían el teclado dos veces.
    if (!caja._conLapiz) caja._conLapiz = true, caja.addEventListener('click', (ev) => {
      const b = ev.target.closest && ev.target.closest('[data-check]');
      if (!b || !window.BarStockCheckShelf) return;
      const rr = master()[Number(b.dataset.check)];
      if (rr) window.BarStockCheckShelf.abrir(rr);
    });

    pintarZonas(caja, r.item);
    pintarTransfers(caja, r.item);
    pintarVentasFicha(caja, r);
    pintarOrigenPrecio(caja, r.item);
    pintarSemanas(caja, r.item);
  }

  // ── La pantalla ──────────────────────────────────────────────────────

  function mount(host) {
    host.innerHTML = `
      <!-- Sin encabezado propio: el logo lo pinta el armazón, fijo y en
           todas las pantallas. Dos logos era uno de más. -->
      <div class="m-searchbar on m-vidrio">
        <i class="ti ti-search" aria-hidden="true"></i>
        <input id="msInput" type="search" inputmode="search" autocomplete="off"
               placeholder="Do we have…" aria-label="Search products">
        <button type="button" id="msClear" aria-label="Clear"><i class="ti ti-x" aria-hidden="true"></i></button>
      </div>
      <!-- La lista con su propio scroll, por debajo de la barra: así
           ni el teclado ni el elástico de iOS mueven la barra. Ver
           band-dock.js. -->
      <div id="msScroll">
        <div class="m-cnt" id="msCount"></div>
        <div id="msList"></div>
      </div>
`;

    const inp = host.querySelector('#msInput');
    inp.oninput = () => { _q = inp.value; _op = null; cerrarHoja(); pintarLista(host); };
    host.querySelector('#msClear').onclick = () => {
      _q = ''; _op = null; inp.value = ''; cerrarHoja(); pintarLista(host); inp.focus();
    };

    pintarLista(host);
  }

  // Cuando se entra a Buscar sólo para abrir una ficha (abrirItem, desde
  // Top movers), nadie va a escribir. Sin esto, show() ponía el foco en
  // el buscador, la ficha se abría encima y el teclado del buscador de
  // detrás se quedaba abierto tapando media ficha. Es de una sola vez: la
  // siguiente entrada normal vuelve a dar el teclado.
  let _sinTeclado = false;

  // La barra se queda arriba y los resultados pasan por debajo, con el
  // desenfoque empezando bajo ella: el mismo header del Home (Axel,
  // 2026-11-09, "es el mismo concepto"). Aquí la barra es el <input> de
  // verdad, así que va `fija` con la lista en su propio scroll, y no con
  // copia; ver band-dock.js.
  function fijarBarra(host) {
    const D = window.BarStockBandDock;
    const b = host.querySelector('.m-searchbar');
    const sc = host.querySelector('#msScroll');
    if (D && b) D.enganchar({ pantalla: host, barra: b, fija: true, scroll: sc });
  }

  function show(host) {
    _volverA = null;
    cerrarHoja();
    // El LIVE lo lee live-cache una vez para toda la app; si nadie lo
    // pidió aún (se entró directo aquí, sin pasar por Inventory), se pide
    // ahora y alLive() repinta al llegar.
    if (window.BarStockLiveCache) window.BarStockLiveCache.cargar();
    // La lista de compras, para que cada tarjeta diga si ya está en ella.
    if (TB() && TB().cargar) TB().cargar().then(() => { if (host.classList.contains('on') && !hojaAbierta()) pintarLista(host); });
    pintarLista(host);
    fijarBarra(host);
    if (_sinTeclado) { _sinTeclado = false; return; }

    // ── El foco va SIN setTimeout ──────────────────────────────────
    //
    // iOS sólo abre el teclado si el focus() ocurre dentro del gesto
    // que lo pidió. Con un setTimeout de 60ms el gesto ya terminó, así
    // que el teclado no salía: el primer toque entraba en Buscar sin
    // teclado y hacía falta un segundo toque sobre el campo.
    //
    // Esto funciona porque `ir()` es síncrono de principio a fin —monta
    // la pantalla y llama a show() dentro del mismo click—, así que
    // aquí seguimos dentro del gesto.
    const inp = host.querySelector('#msInput');
    if (inp) { try { inp.focus(); } catch (e) {} }
  }

  // Lo llama el Home al tocar un producto de Top movers: se entra a
  // Buscar y se abre su ficha directamente, sin teclear. Atrás devuelve a
  // donde se estaba, tal cual, y no a esta búsqueda en blanco que nadie
  // pidió (Axel, 2026-12-25; mobile-shell.recordar). `o.alVolver`: lo que
  // falta para dejarlo igual (la pantalla de Toast, que va encima del Home).
  function abrirItem(nombre, o) {
    const M = window.BarStockMobile;
    if (!M) return;
    const vuelta = M.recordar ? M.recordar() : null;
    _sinTeclado = true;
    window.BarStockMobile.ir('search');
    // Por si ir() no llegó a llamar a show() (la pantalla no se pudo
    // mostrar): que el aviso no se quede para la próxima vez.
    _sinTeclado = false;
    const host = document.querySelector('.m-screen[data-screen="search"]');
    if (!host) return;
    const i = master().findIndex(r => r.item === nombre);
    if (i < 0) return;
    ficha(host, i);
    if (!vuelta || vuelta.id === 'search') return;
    M.dePaso(vuelta);
    _volverA = () => { vuelta(); if (o && o.alVolver) o.alVolver(); };
  }

  // ── Cuando llega el LIVE (o se relee por una factura) ──────────────
  //
  // Se repintan los resultados y, con una ficha abierta, sólo su
  // cabecera y "Where it is": rehacer la pantalla entera la volvería a
  // subir arriba delante de quien la está leyendo. La gráfica de semanas
  // va en su renglón, fuera de la cabecera, y se queda tal cual.
  function alLive() {
    const host = document.querySelector('.m-screen[data-screen="search"]');
    if (!host || !host.classList.contains('on')) return;
    pintarLista(host);
    const ed = pantallaFicha();
    const caja = ed && ed.querySelector('.m-ficha');
    // Por nombre: el índice no vale tras una recarga del maestro.
    const r = caja && _fichaItem ? master().find(x => x && x.item === _fichaItem) || null : null;
    const viejo = caja && caja.querySelector('.m-ed-hero .m-fic');
    if (!r || !viejo) return;
    const t = document.createElement('div');
    t.innerHTML = heroPantalla(r, parDe(r));
    const nuevo = t.querySelector('.m-fic');
    if (!nuevo) return;
    viejo.replaceWith(nuevo);
    pintarZonas(caja, r.item);
    // "Since the count" sale de lo vendido del LIVE, que acaba de llegar.
    pintarVentasFicha(caja, r);
  }
  if (window.BarStockLiveCache) window.BarStockLiveCache.alCambiar(alLive);

  window.BarStockMobileSearch = {
    mount, show, abrirItem,
    // Para el buscador del escritorio: la misma búsqueda, la misma
    // tarjeta con sus botones y la misma ficha.
    buscar, tarjetaResultado, engancharResultados, llenarFicha
  };

  function registrar() {
    if (!window.BarStockMobile) return;
    window.BarStockMobile.register({
      // Sin pestaña propia: su sitio lo ocupa el ciclo. Buscar no se
      // pierde — es lo primero del Home, grande y fijo, que es desde
      // donde se entra de verdad. Una pestaña para algo que ya tiene un
      // campo enorme dos dedos más arriba era un hueco desperdiciado en
      // la única barra que no se puede hacer más larga.
      id: 'search', icon: 'ti-search', label: 'Search', tab: false, orden: 20,
      mount, show,
      // Sin tocar dónde estás: en la lista repinta la lista, y con una
      // ficha abierta repinta ESA ficha. show() te sacaría de ella.
      refrescar(host) {
        if (pantallaFicha() && _ficha >= 0) rehacerFicha(host);
        else pintarLista(host);
      },
      // Con la hoja abierta, atras la cierra. En la lista no hay vuelta
      // atras: los resultados son el sitio, no un paso.
      atras(host, hacerlo) {
        if (!hojaAbierta()) return false;
        if (hacerlo) atrasFicha();
        return true;
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', registrar);
  else registrar();
})();
