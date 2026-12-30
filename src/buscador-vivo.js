(() => {
  if (window.BarStockBuscadorVivo) return;

  // ── "Do we have…" que se escribe solo (Axel, 2026-12-20) ──────────────
  //
  // Lámina "Home search · brighter and animated": eligió el brillo B
  // (Strongest), la animación 1 (nombres de botella) y una frase cada
  // 6 segundos, "y que sean bastantes opciones de botellas distintas, o
  // sea, que no vayan a ser nada más 5 o 10".
  //
  // Al abrir la app se escribe "Do we have"; detrás, el nombre de una
  // botella se escribe letra por letra, se queda, se borra igual y viene
  // otra. Los nombres son el inventario ENTERO de la locación que está
  // abierta, barajado, y no se repite ninguno hasta que salen todos.
  //
  // ── Por qué nombres y no frases ──────────────────────────────────────
  //
  // Axel temía que una frase como "status running low" hiciera creer
  // que escribirla da un resultado. Y no lo da: el buscador
  // (mobile-search.js, buscar()) sólo compara el nombre y el código del
  // producto. Un nombre de botella del propio inventario es lo único que
  // seguro funciona si alguien lo copia tal cual.
  //
  // Desde el 2026-12-30 el buscador también contesta preguntas
  // (mobile-preguntas.js, lámina "El buscador que contesta"), y una de
  // cada tres veces se escribe una: "How much Aperol did we sell?". La
  // regla sigue igual: sólo las que ahí se contestan, con una botella que
  // tiene la respuesta (mobile-preguntas.ejemplo). Sin ninguna, un nombre.
  //
  // ── Lo que NO hace ───────────────────────────────────────────────────
  //
  //   · No toca el buscador: la barra del Home sigue siendo un botón que
  //     lleva a Buscar, y ahí el campo es el de siempre.
  //   · No corre con el Home escondido ni con la app en segundo plano:
  //     el reloj se para del todo, sin intervalos vivos. Vuelve a andar
  //     con mirar(), que llaman el show del Home y visibilitychange.
  //   · Con "Reducir movimiento" en el iPhone se queda quieta en
  //     "Do we have…".
  //
  // ── La copia acoplada ────────────────────────────────────────────────
  //
  // band-dock.js CLONA la barra del Home para la versión acoplada bajo
  // el header. Un clon se queda con el texto del momento en que se hizo,
  // así que aquí no se guarda "la barra": en cada paso se escriben TODAS
  // las que llevan .m-sb-vivo (la de verdad y su copia), y así siguen
  // iguales aunque el Home se repinte o band-dock rehaga la copia.

  const INICIO = 'Do we have';
  const QUIETO = 'Do we have…';
  const CICLO = 6000;              // una botella cada 6 s (lámina)
  const ESCRIBE = 65, BORRA = 32, ARRANCA = 70, HUECO = 350;
  const MIN_QUIETO = 2500;         // aunque el nombre sea largo, que se lea
  const LARGO = 24;                // más largo que esto se corta en palabra

  const st = {
    fase: 'parado',   // parado · inicio · escribe · quieto · borra · hueco
    pre: '',          // lo escrito de "Do we have"
    nombre: '',       // la botella completa (con su "?")
    n: 0,             // cuántas letras del nombre se ven
    hasta: 0,         // fin del "quieto"
    reloj: null,
    entro: false      // "Do we have" ya se escribió en esta apertura
  };

  // ── Los nombres ──────────────────────────────────────────────────────
  let _ref = null, _baraja = [], _ultimo = '';

  function limpiar(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }

  // Un nombre muy largo no cabe en la barra de un iPhone de 375. Se corta
  // en la última palabra que entra, con "…" y sin "?", que detrás de los
  // puntos se leía como una errata. Lo que aun así sobre, lo corta la
  // CSS (text-overflow) y el cursor no se va, porque va aparte.
  function corto(s) {
    if (s.length <= LARGO) return s + '?';
    const i = s.lastIndexOf(' ', LARGO);
    return (i > 8 ? s.slice(0, i) : s.slice(0, LARGO)).replace(/[\s,.\-–]+$/, '') + '…';
  }

  function nombres() {
    const m = (window.state && window.state.master) || [];
    // Otra locación, o el inventario recargado: otra baraja.
    if (m !== _ref) { _ref = m; _baraja = []; }
    if (_baraja.length) return _baraja;
    const vistos = new Set(), lista = [];
    for (const r of m) {
      const n = limpiar(r && r.item);
      const k = n.toLowerCase();
      if (n.length < 2 || vistos.has(k)) continue;
      vistos.add(k); lista.push(n);
    }
    for (let i = lista.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [lista[i], lista[j]] = [lista[j], lista[i]];
    }
    // Que la vuelta nueva no empiece por la que acaba de salir.
    if (lista.length > 1 && lista[lista.length - 1] === _ultimo) lista.unshift(lista.pop());
    _baraja = lista;
    return _baraja;
  }

  function siguiente() {
    const b = nombres();
    if (!b.length) return '';
    _ultimo = b.pop();
    return corto(_ultimo);
  }

  // ── Escribir en las barras ───────────────────────────────────────────
  function barras() { return document.querySelectorAll('.m-sb-vivo'); }

  function pintar(cursor, parpadea) {
    const nm = st.nombre.slice(0, st.n);
    for (const t of barras()) {
      // La estructura se hace aquí y no en la plantilla del Home: si este
      // archivo no carga, la barra sigue diciendo "Do we have…" sin más.
      let b = t.querySelector('.m-sb-nm');
      if (!b) {
        t.textContent = '';
        t.appendChild(document.createTextNode(''));
        b = document.createElement('b');
        b.className = 'm-sb-nm';
        t.appendChild(b);
      }
      const pre = st.pre + (nm ? ' ' : '');
      if (t.firstChild.data !== pre) t.firstChild.data = pre;
      if (b.textContent !== nm) b.textContent = nm;
      const c = t.nextElementSibling;
      if (c && c.classList.contains('m-sb-car')) {
        c.classList.toggle('on', !!cursor);
        c.classList.toggle('late', !!parpadea);
      }
    }
  }

  function quieta() {
    for (const t of barras()) {
      t.textContent = QUIETO;
      const c = t.nextElementSibling;
      if (c && c.classList.contains('m-sb-car')) c.classList.remove('on', 'late');
    }
  }

  // ── El reloj ─────────────────────────────────────────────────────────
  function reduce() {
    try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
  }

  function aLaVista() {
    if (document.hidden) return false;
    const h = document.querySelector('.m-screen[data-screen="home"]');
    return !!(h && h.classList.contains('on') && h.querySelector('.m-sb-vivo'));
  }

  function parar() {
    clearTimeout(st.reloj); st.reloj = null;
  }

  function luego(ms) { st.reloj = setTimeout(paso, ms); }

  function paso() {
    st.reloj = null;
    if (!aLaVista()) return;            // se para; mirar() lo despierta
    if (reduce()) { st.fase = 'parado'; quieta(); return; }

    switch (st.fase) {
      case 'inicio':
        if (st.pre.length < INICIO.length) {
          st.pre = INICIO.slice(0, st.pre.length + 1);
          pintar(true); return luego(ARRANCA);
        }
        st.entro = true;
        return empezarNombre();
      case 'escribe':
        if (st.n < st.nombre.length) { st.n++; pintar(true); return luego(ESCRIBE); }
        st.fase = 'quieto';
        st.hasta = Date.now() + Math.max(MIN_QUIETO,
          CICLO - st.nombre.length * (ESCRIBE + BORRA) - HUECO);
        pintar(true, true);
        return luego(250);
      case 'quieto':
        // Cada 250 ms se repinta (no cambia nada si ya está escrito): un
        // repintado del Home o una copia nueva de band-dock llegan con
        // "Do we have…" y aquí se ponen al día sin esperar a la siguiente.
        pintar(true, true);
        if (Date.now() < st.hasta) return luego(250);
        st.fase = 'borra';
        return luego(BORRA);
      case 'borra':
        if (st.n > 0) { st.n--; pintar(true); return luego(BORRA); }
        st.fase = 'hueco'; pintar(true, true);
        return luego(HUECO);
      case 'hueco':
      default:
        return empezarNombre();
    }
  }

  let _vez = 0;
  function pregunta() {
    if (++_vez % 3) return null;
    const P = window.BarStockMobilePreguntas;
    try { return (P && P.ejemplo && P.ejemplo()) || null; } catch (e) { return null; }
  }

  function empezarNombre() {
    const p = pregunta();
    if (p) {
      st.pre = p.pre; st.nombre = p.resto; st.n = 0; st.fase = 'escribe';
      pintar(true);
      return luego(ESCRIBE);
    }
    const s = siguiente();
    if (!s) {
      // El inventario aún no llegó (o la locación no tiene nada): "Do we
      // have…" con sus puntos, y se vuelve a mirar en un segundo.
      st.fase = 'hueco'; st.nombre = ''; st.n = 0; st.pre = QUIETO;
      pintar(false);
      return luego(1000);
    }
    st.pre = INICIO; st.nombre = s; st.n = 0; st.fase = 'escribe';
    pintar(true);
    return luego(ESCRIBE);
  }

  // Lo llaman el Home al pintarse o al volver a él, y la app al volver
  // del segundo plano. Si ya anda, no hace nada.
  function mirar() {
    if (st.reloj || !aLaVista()) return;
    if (reduce()) { quieta(); return; }
    if (st.fase === 'parado') {
      if (st.entro) return empezarNombre();
      st.fase = 'inicio'; st.pre = ''; st.nombre = ''; st.n = 0;
      pintar(true);
      return luego(ARRANCA);
    }
    // Volver a donde iba; un Home recién pintado trae "Do we have…".
    pintar(true, st.fase === 'quieto' || st.fase === 'hueco');
    luego(st.fase === 'quieto' ? 250 : ESCRIBE);
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden) parar(); else mirar(); });

  window.BarStockBuscadorVivo = {
    mirar, parar,
    // Para las pruebas.
    _st: st, _corto: corto, _nombres: nombres, _siguiente: siguiente, _paso: paso
  };
})();
