(() => {
  if (window.BarStockScanCount) return;

  // ── Conteo por escaneo · lectura y aprendizaje de codigos ────────────
  //
  // Esto NO es todavia la funcion de conteo: no ajusta cantidades ni
  // toca inventory_items. Lo que si hace es APRENDER, y por eso ya no es
  // solo una prueba.
  //
  // Escribe en UNA tabla: item_barcodes. Cuando aparece un codigo que
  // nadie ha enseñado, se para y pregunta de que articulo es; la
  // respuesta queda guardada para siempre y para todas las locaciones.
  // Cada escaneo durante las pruebas deja valor permanente en vez de
  // tirarse a la basura.
  //
  // El inventario sigue sin tocarse.
  //
  // ── Lo que se aprendio en la primera prueba ─────────────────────────
  //
  // Con decodeFromStream el bucle corria a 27 intentos por segundo y no
  // leia ni un codigo. Esa velocidad ERA el sintoma: 27 fps decodificando
  // 1280x720 en un telefono es imposible, asi que la libreria estaba
  // analizando un lienzo mucho mas pequeño. Y un UPC tiene barras de
  // fracciones de milimetro: al reducir la imagen se funden en un gris
  // uniforme. Legible para el ojo en la pantalla, ilegible para el
  // decodificador.
  //
  // Por eso aqui NO se usa el ayudante de la libreria. Se hace a mano:
  //
  //   1. Se recorta la banda del recuadro guia
  //   2. Se copia al lienzo A TAMAÑO NATIVO, sin reducir ni un pixel
  //   3. Se decodifica ese recorte
  //
  // Menos intentos por segundo, pero cada uno sobre una imagen que de
  // verdad contiene las barras. Es el intercambio correcto: no sirve de
  // nada analizar treinta veces por segundo algo que no se puede leer.
  //
  // Y si el navegador trae lector nativo (BarcodeDetector), se usa ese y
  // no ZXing: va en codigo compilado y es mucho mejor. Safari no lo ha
  // tenido historicamente, pero se comprueba en vez de darlo por hecho.

  const CDN = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/+esm';
  const REPEAT_MS = 2500;   // relecturas del mismo codigo = un solo intento
  const FPS = 8;            // intentos por segundo sobre el recorte grande

  // Fraccion del fotograma que ocupa el recuadro guia. Tiene que
  // coincidir con .sc-guide > i en el CSS, o se decodificaria una zona
  // distinta de la que la persona esta apuntando.
  //
  // Casi cuadrado, y no una banda ancha, porque MUCHAS BOTELLAS LLEVAN
  // EL CODIGO EN VERTICAL. Una botella abierta no se puede voltear ni
  // inclinar, asi que el lector tiene que apañarselas con el codigo tal
  // como esta. En una banda baja un codigo vertical ni siquiera cabe
  // entero dentro del recorte.
  const CROP_W = 0.80;
  const CROP_H = 0.52;

  let ZX = null;
  let coreReader = null;
  let nativeDetector = null;
  let stream = null;
  let running = false;
  let loopId = null;
  let tStart = 0;
  let lastCode = '';
  let lastAt = 0;
  let times = [];
  let frames = 0;
  let hudTimer = null;
  let markTimer = null;
  let canvas = null;
  let ctx = null;
  let rotCanvas = null;
  let rotCtx = null;
  let audio = null;
  let learned = new Map();   // upc -> { item_name, code }
  let pausedFor = null;      // upc a la espera de que alguien diga que es
  let suenoTimer = null;     // los 30 s sin leer antes de dormir la cámara
  let camGen = 0;            // sube al apagar: un arranque en vuelo se descarta

  const $ = (id) => document.getElementById(id);
  const fmt = (ms) => (ms / 1000).toFixed(1) + ' s';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, c =>
      ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));
  }

  // ── Pintar los chips de zona ─────────────────────────────────────────
  function pintarZonas() {
    const host = $('scZones');
    const Z = window.BarStockZones;
    if (!host) return;
    if (!Z || !Z.activas()) { host.innerHTML = ''; host.classList.add('hidden'); return; }

    const act = Z.paraPasada();
    host.classList.remove('hidden');
    host.innerHTML = Z.lista().map(z =>
      `<button type="button" class="sc-zone${z === act ? ' on' : ''}" data-z="${esc(z)}"
               aria-pressed="${z === act}">${esc(z)}</button>`).join('');

    host.querySelectorAll('.sc-zone').forEach(b => {
      b.onclick = () => { Z.setActiva(b.dataset.z); pintarZonas(); };
    });

    engancharScroll();
    centrarZona(true);
  }

  // ── El carrusel de zonas ─────────────────────────────────────────────
  //
  // Se comporta como un selector, no como una tira que se puede dejar a
  // medias: lo que queda en el centro ES la zona activa. Deslizar
  // selecciona.
  //
  // Antes el scroll era libre y la seleccion solo cambiaba al tocar, asi
  // que la tira se quedaba donde la soltaras y la zona encendida podia
  // acabar fuera de la pantalla. Con una mano ocupada por una botella,
  // tener que buscar cual esta encendida es justo lo que no puede pasar.
  //
  // `_centrando` evita el bucle: centrar la zona es un scroll, y ese
  // scroll volveria a disparar la deteccion.
  let _zonasPintadas = false;
  let _centrando = false;
  let _tScroll = null;

  function centrarZona(suave) {
    const host = $('scZones');
    if (!host) return;
    const on = host.querySelector('.sc-zone.on');
    // clientWidth es 0 mientras el panel todavia no tiene layout —al
    // abrir el escaner— y la cuenta saldria negativa, dejando la tira al
    // principio con la zona activa cortada. Ese era el fallo de "se
    // cortan al abrir la camara".
    if (!on || !host.clientWidth) return;

    const x = on.offsetLeft - (host.clientWidth - on.offsetWidth) / 2;
    _centrando = true;
    try {
      host.scrollTo({ left: Math.max(0, x), behavior: suave && _zonasPintadas ? 'smooth' : 'auto' });
    } catch (e) {
      host.scrollLeft = Math.max(0, x);
    }
    // El scroll suave sigue corriendo despues de esta linea, asi que la
    // bandera se suelta con holgura.
    clearTimeout(centrarZona._t);
    centrarZona._t = setTimeout(() => { _centrando = false; }, suave ? 420 : 60);
    _zonasPintadas = true;
  }

  // Al soltar el dedo: la que quedo mas cerca del centro gana.
  function zonaDelCentro() {
    const host = $('scZones');
    if (!host) return null;
    const centro = host.scrollLeft + host.clientWidth / 2;
    let mejor = null, dist = Infinity;
    host.querySelectorAll('.sc-zone').forEach(el => {
      const c = el.offsetLeft + el.offsetWidth / 2;
      const d = Math.abs(c - centro);
      if (d < dist) { dist = d; mejor = el; }
    });
    return mejor;
  }

  function engancharScroll() {
    const host = $('scZones');
    if (!host || host._eng) return;
    host._eng = true;
    host.addEventListener('scroll', () => {
      if (_centrando) return;
      clearTimeout(_tScroll);
      // 110 ms despues del ultimo evento de scroll se da por soltado.
      // Safari no dispara 'scrollend' de forma fiable todavia.
      _tScroll = setTimeout(() => {
        const el = zonaDelCentro();
        const Z = window.BarStockZones;
        if (!el || !Z) return;
        if (el.dataset.z !== Z.paraPasada()) { Z.setActiva(el.dataset.z); pintarZonas(); }
        else centrarZona(true);
      }, 110);
    }, { passive: true });
  }

  function build() {
    if ($('scOverlay')) return;
    const el = document.createElement('div');
    el.id = 'scOverlay';
    el.className = 'sc-overlay';
    el.innerHTML = `
      <div class="sc-top">
        <button class="sc-x" id="scClose" type="button" aria-label="Close">
          <i class="ti ti-x" aria-hidden="true"></i>
        </button>
        <span class="sc-lab">Count</span>
        <span class="sc-n" id="scN">0 / 0</span>
      </div>

      <div class="sc-bar"><i id="scBar"></i></div>

      <!-- ── Las zonas ────────────────────────────────────────────────
           Arriba del todo y siempre visibles, no en un menu. Si se te
           olvida cambiarla, todo lo que escanees cae en la zona
           equivocada y el desglose miente SIN DAR NINGUN ERROR: el total
           sigue bien, solo esta mal repartido. Un ajuste que falla en
           silencio tiene que estar donde no se pueda ignorar.

           Vacio y sin ocupar sitio si no hay zonas configuradas. -->
      <div class="sc-zones" id="scZones" role="group" aria-label="Zone"></div>

      <div class="sc-stage" id="scStage">
        <video id="scVid" playsinline muted autoplay></video>
        <div class="sc-guide"><i></i></div>
        <!-- Lo ultimo leido flota AQUI, sobre la camara, y no abajo en la
             hoja. Mientras escaneas estas mirando el visor; poner la
             confirmacion fuera de el obliga a bajar la vista para algo
             que dura dos segundos. Y es tocable: el caso de "se abrio el
             producto equivocado" se resuelve sin salir de la pantalla. -->
        <div class="sc-hit" id="scHit"></div>
        <!-- Contar por nombre y la pregunta del principio ocupan el
             visor: el marco (progreso, zonas, hoja) es el mismo. -->
        <div class="sc-nombre" id="scNombre"></div>
        <button type="button" class="sc-a-lista" id="scALista">
          <i class="ti ti-arrow-left" aria-hidden="true"></i> List</button>
        <div class="sc-elige" id="scElige"></div>
      </div>

      <!-- ── La hoja ──────────────────────────────────────────────────
           Se arrastra hacia arriba para ver qué falta y hacia abajo para
           seguir escaneando. La alternativa era una pantalla aparte con
           la lista, y esa es justo la que nadie abre a mitad de conteo:
           obliga a parar la cámara, mirar, y volver a arrancarla. Aquí la
           cámara no se apaga en ningún momento. -->
      <div class="sc-sheet" id="scSheet">
        <div class="sc-grab" id="scGrab" role="button" tabindex="0"
             aria-label="Show what is left"><i></i></div>

        <div class="sc-sheet-head">
          <div class="sc-prog">
            <b id="scProgN">0</b>
            <span id="scProgTxt">of 0 · 0 left</span>
          </div>
          <button class="sc-pause" id="scPause" type="button">
            <i class="ti ti-player-pause" aria-hidden="true"></i> Pause
          </button>
        </div>

        <!-- Solo se ve con la hoja subida. Mientras se escanea estorba, y
             en 300 artículos es una lista que no cabe. Con ella salen
             tambien los botones secundarios y el diagnostico: con la hoja
             abajo, lo unico que hace falta es el progreso y terminar. -->
        <div class="sc-left" id="scLeft"></div>

        <div class="sc-btns">
          <button class="sc-ghost" id="scTorch" type="button">Flashlight</button>
          <button class="sc-ghost" id="scFind" type="button">Find by name</button>
        </div>

        <!-- El diagnostico era del banco de pruebas: "Native reader ·
             camera 1280x720" no le dice nada a quien cuenta y ocupaba el
             sitio de lo que si importa. Sigue existiendo, pero solo se ve
             con la hoja subida, que es cuando alguien esta mirando la
             pantalla en vez de las botellas. -->
        <div class="sc-diag" id="scDiag"></div>

        <button class="sc-finish" id="scFinish" type="button">Finish count</button>
      </div>

      <div class="sc-assign" id="scAssign">
        <div class="sc-assign-head">
          <button class="sc-x" id="scAssignX" type="button" aria-label="Back">
            <i class="ti ti-arrow-left" aria-hidden="true"></i>
          </button>
          <div class="sc-assign-t">Which item is this?</div>
        </div>
        <div class="sc-assign-code" id="scAssignCode"></div>
        <div class="sc-search" id="scAssignFind">
          <i class="ti ti-search" aria-hidden="true"></i>
          <input id="scAssignSearch" type="text" placeholder="Search by name" autocomplete="off">
        </div>
        <div class="sc-picks" id="scPicks"></div>
      </div>`;
    document.body.appendChild(el);

    // ── Salir del escaner PAUSA ────────────────────────────────────────
    //
    // Antes solo pausaba el boton Pause. Cerrar con la X no dejaba marca,
    // asi que el gesto natural de "ya, lo dejo aqui" no quedaba
    // registrado: la sesion seguia viva pero sin decir que estaba en
    // pausa, y a los tres dias el boton del ciclo la llamaba abandonada
    // en todos los dispositivos.
    //
    // Pausar no destruye nada —la sesion ya sobrevivia de todas formas—,
    // lo unico que cambia es que la app lo admite.
    $('scClose').addEventListener('click', () => {
      if (window.BarStockCountSession?.exists?.()) {
        window.BarStockCountSession.pause();
      }
      close();
    });
    // Desde el paso del tamaño, atras vuelve a la lista de productos.
    // Cerrarlo entero obligaria a volver a escanear la botella solo por
    // haberse equivocado de articulo.
    $('scAssignX').addEventListener('click', () => {
      if (_enTamano) { volverALista(); return; }
      closeAssign();
    });
    $('scAssignSearch').addEventListener('input', (e) => renderPicks(e.target.value));
    $('scFinish').addEventListener('click', () => {
      if (window.BarStockCountFinish) {
        apagar();
        window.BarStockCountFinish.open(trasPanel, close);
      }
    });
    // Etiqueta rota, botella rellenable o destileria pequeña sin codigo:
    // sin esta salida el conteo se para en seco.
    $('scFind').addEventListener('click', () => askAssign(null));
    $('scALista').addEventListener('click', () => volverDeUna());

    $('scGrab').addEventListener('click', toggleSheet);
    $('scGrab').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleSheet(); }
    });

    // Pausar cierra el escaner y deja la marca. No borra nada: la sesion
    // ya vivia en el dispositivo. Lo que cambia es que la pantalla
    // principal va a poder decir que hay un conteo a medias, que es lo
    // que hacia falta para que alguien se atreva a retomarlo.
    $('scPause').addEventListener('click', () => {
      if (window.BarStockCountSession) window.BarStockCountSession.pause();
      close();   // close() ya refresca la barra y el boton del ciclo
      if (typeof window.setStatus === 'function') {
        window.setStatus('Count paused. Pick it up from the banner on the main screen.');
      }
    });
  }

  // ── Subir y bajar la hoja ────────────────────────────────────────────
  //
  // La camara NO se para al subir la hoja. Se hizo a proposito: si al
  // mirar la lista se apagara el visor, volver a escanear costaria el
  // arranque de la camara cada vez, que en un telefono es casi un
  // segundo. Se queda encendida detras.
  function toggleSheet() {
    const el = $('scOverlay');
    if (!el) return;
    const abierta = el.classList.toggle('sheet-up');
    if (abierta) paintLeft();
  }

  // Lo que falta por contar. Se cortan a cuarenta: la lista completa son
  // trescientas filas que nadie recorre con el pulgar, y lo util es ver
  // el siguiente estante, no el inventario entero. El resto se dice en
  // una linea al final.
  function paintLeft() {
    const host = $('scLeft');
    const S = window.BarStockCountSession;
    if (!host || !S) return;

    const faltan = S.missingRows();
    if (!faltan.length) {
      host.innerHTML = `<div class="sc-left-done">
        <i class="ti ti-check" aria-hidden="true"></i> Everything counted.</div>`;
      return;
    }

    const porCat = {};
    for (const r of faltan) {
      const c = r.category || 'Uncategorised';
      (porCat[c] = porCat[c] || []).push(r);
    }

    let n = 0;
    const bloques = Object.keys(porCat).sort().map(cat => {
      const filas = porCat[cat].filter(() => n++ < 40);
      if (!filas.length) return '';
      return `<div class="sc-left-cat">${esc(cat)} · ${porCat[cat].length}</div>` +
        filas.map(r => `<div class="sc-left-row">${esc(r.item)}</div>`).join('');
    }).join('');

    host.innerHTML = bloques +
      (faltan.length > 40 ? `<div class="sc-left-more">${faltan.length - 40} more</div>` : '');
  }

  function diag(html, cls) {
    const d = $('scDiag');
    if (d) d.innerHTML = `<div class="${cls || ''}">${html}</div>`;
  }

  function mark() { tStart = performance.now(); }

  // ── Códigos aprendidos ──────────────────────────────────────────────
  //
  // inventory_items.code guarda el codigo del PROVEEDOR, que no tiene
  // nada que ver con el UPC impreso en la botella. Asi que escanear no
  // encuentra nada, y la unica salida es que el sistema aprenda la
  // correspondencia preguntando una vez por codigo.
  //
  // La tabla va por CUENTA: una botella de Casamigos es la misma en
  // todos los bares, asi que enseñarla en uno la deja enseñada en todos.

  function cfg() {
    const c = window.BARSTOCK_CONFIG || {};
    return { url: c.SUPABASE_URL, key: c.SUPABASE_KEY, account: c.ACCOUNT_ID || 'wjm-hospitality' };
  }

  async function loadLearned() {
    const { url, key, account } = cfg();
    if (!url || !key) return;
    try {
      // ── Paginado ──────────────────────────────────────────────────────
      //
      // Esto era una sola consulta sin limite, y PostgREST corta cualquier
      // respuesta en un maximo de filas —mil por defecto— EN SILENCIO:
      // devuelve un array valido y mas corto. Hoy no molesta porque hay
      // unos cientos de codigos, pero al pasar de mil los del final
      // dejarian de reconocerse y la app volveria a preguntar "¿que
      // articulo es?" por botellas que ya habia aprendido. Sin error, sin
      // pista, y con la respuesta guardandose otra vez encima.
      //
      // Es el mismo fallo que ya mordio en inventory_snapshots, donde
      // productos con ocho semanas de historial parecian tener tres.
      const PAGE = 1000;
      learned = new Map();
      for (let p = 0; p < 50; p++) {
        const res = await fetch(
          `${url}/rest/v1/item_barcodes?account_id=eq.${encodeURIComponent(account)}` +
          `&select=upc,item_name,code,size_ml&order=upc.asc&limit=${PAGE}&offset=${p * PAGE}`,
          { headers: { apikey: key, Authorization: `Bearer ${key}` } }
        );
        const rows = await res.json();
        if (!Array.isArray(rows)) break;
        rows.forEach(r => learned.set(String(r.upc), r));
        if (rows.length < PAGE) break;
      }
    } catch (e) {
      // Sin la lista, todo codigo se vera como nuevo. Molesto, pero no
      // rompe nada: peor seria no dejar escanear.
      learned = new Map();
      console.warn('scan: no se pudieron leer los codigos aprendidos', e);
    }
  }

  // Primero lo aprendido; si no, se prueba contra el codigo de proveedor
  // por si en alguna locacion coincidieran de casualidad.
  // El MISMO criterio de "mismo nombre" que usa el resto de la app.
  // Comparar con `===` era el fallo: el codigo aprendido guardaba
  // "Bailey's Irish Cream" con apostrofo tipografico y el catalogo dice
  // "Baileys Irish Cream" sin el. Un caracter, y la botella dejaba de
  // existir para el escaner.
  function norm(x) {
    return typeof window.normalizeName === 'function'
      ? window.normalizeName(x || '')
      : String(x == null ? '' : x).trim().toLowerCase();
  }

  function resolve(upc) {
    const master = (window.state && state.master) || [];
    const rec = learned.get(String(upc));
    if (rec) {
      // Exacto primero —si existe tal cual, es ese— y si no, por
      // nombre normalizado.
      const m = master.find(r => r.item === rec.item_name)
             || master.find(r => norm(r.item) === norm(rec.item_name));
      // El tamaño del CODIGO, no el del producto. Un Hendrick's de 750
      // comprado de emergencia tiene su propio codigo y su propio
      // tamaño, aunque el que se ordene sea el litro. Null significa
      // "nadie lo ha dicho": ahi manda el del producto.
      return { item: rec.item_name, row: m || null, sizeMl: Number(rec.size_ml) || null };
    }
    const byCode = master.find(r => String(r.code || '') === String(upc));
    return byCode ? { item: byCode.item, row: byCode, sizeMl: null } : null;
  }

  // ── Preguntar de qué artículo es ────────────────────────────────────
  // upc === null significa "buscar a mano": no hay codigo que aprender,
  // solo hay que llegar al articulo. Pasa mas de lo que parece — etiqueta
  // rota, botella rellenable, destileria que no imprime codigo.
  function askAssign(upc) {
    pausedFor = upc;
    apagar();                     // buscando por nombre no se lee: cámara apagada

    const box = $('scAssign');
    box.classList.add('on');
    _enTamano = false;
    const find0 = $('scAssignFind');
    if (find0) find0.style.display = '';
    $('scAssignCode').textContent = upc || 'no barcode';
    $('scAssign').querySelector('.sc-assign-t').textContent =
      upc ? 'Which item is this?' : 'Find the item';
    $('scAssignCode').style.display = upc ? '' : 'none';
    $('scAssignSearch').value = '';
    renderPicks('');

    // ── El teclado y el límite de iOS ─────────────────────────────────
    //
    // La idea era que el teclado subiera solo al entrar aquí, para que
    // escribir tres letras fuera lo único que hiciera falta. Se consigue
    // a medias, y conviene saber por qué.
    //
    // Safari en iOS solo abre el teclado si el `.focus()` ocurre DENTRO
    // de un gesto de la persona. Cuando este panel lo abre el botón
    // "Find by name", eso se cumple y el teclado sube. Cuando lo abre un
    // código desconocido —que es el caso frecuente— no hay gesto: lo
    // disparó la cámara. Ahí el campo queda enfocado pero el teclado no
    // aparece hasta que alguien lo toca.
    //
    // No hay forma de forzarlo desde la web. En Android y en escritorio
    // sí sube siempre. Lo que sí se puede es que el campo sea lo primero
    // y lo más grande, que es lo que hace el CSS.
    const input = $('scAssignSearch');
    try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
    setTimeout(() => { try { input.focus({ preventScroll: true }); } catch (e) {} }, 60);
  }

  function renderPicks(q) {
    const master = (window.state && state.master) || [];
    const needle = String(q || '').trim().toLowerCase();

    // Ordenado por nombre. Antes salian los primeros 30 en el orden que
    // trajera la nube, que para quien busca es orden aleatorio: la lista
    // no servia ni para leerla ni para descartarla.
    let list = master.slice().sort((a, b) =>
      String(a.item || '').localeCompare(String(b.item || '')));

    if (needle) {
      // Las palabras se buscan por separado, asi "casa blanco" encuentra
      // "Casamigos Tequila Blanco". Escribiendo con una mano y en un
      // almacen, exigir el orden exacto es exigir demasiado.
      const words = needle.split(/\s+/).filter(Boolean);
      list = list.filter(r => {
        const hay = (String(r.item || '') + ' ' + String(r.vendor || '')).toLowerCase();
        return words.every(w => hay.includes(w));
      });
    }

    // Los articulos que aun no tienen ningun codigo aprendido van
    // primero. Si estas escaneando algo desconocido, lo mas probable es
    // que sea uno de esos; los que ya tienen codigo suelen aparecer solos
    // al escanearlos.
    const conCodigo = new Set(Array.from(learned.values()).map(v => v.item_name));
    list.sort((a, b) => (conCodigo.has(a.item) ? 1 : 0) - (conCodigo.has(b.item) ? 1 : 0));

    const shown = list.slice(0, 60);
    const head = needle
      ? `${list.length} match${list.length === 1 ? '' : 'es'}`
      : `${master.length} items · type to narrow`;

    $('scPicks').innerHTML =
      `<div class="sc-picks-head">${head}</div>` +
      (shown.length
        ? shown.map(r => `
            <button type="button" class="sc-pick" data-item="${esc(r.item)}" data-code="${esc(r.code || '')}">
              <span class="sc-pick-name">${esc(r.item)}</span>
              <span class="sc-pick-meta">
                ${r.vendor ? `<em>${esc(r.vendor)}</em>` : ''}
                ${conCodigo.has(r.item) ? '<i class="ti ti-barcode" aria-hidden="true"></i>' : ''}
              </span>
            </button>`).join('')
        : '<div class="sc-empty">No items match</div>') +
      (list.length > shown.length
        ? `<div class="sc-empty">${list.length - shown.length} more · keep typing</div>`
        : '');

    $('scPicks').querySelectorAll('.sc-pick').forEach(b => {
      b.onclick = () => elegido(pausedFor, b.dataset.item, b.dataset.code);
    });
  }

  // ── ¿Hay que preguntar de qué tamaño es este código? ─────────────────
  //
  // Solo si el producto YA tiene otro código. Esa es exactamente la
  // situación del 750 de emergencia: se acabó el Hendrick's de litro,
  // alguien fue a la tienda, y esa botella trae otro código.
  //
  // Con el primer código no hay nada que elegir —el producto tiene un
  // solo tamaño conocido, el que se ordena— y preguntarlo sería un toque
  // de más en el caso que pasa casi siempre.
  // Si se esta en el paso del tamaño. Mientras lo este, la busqueda se
  // esconde: escribir ahi repintaria la lista encima de las pastillas.
  let _enTamano = false;

  function volverALista() {
    _enTamano = false;
    const f = $('scAssignFind');
    if (f) f.style.display = '';
    $('scAssign').querySelector('.sc-assign-t').textContent =
      pausedFor ? 'Which item is this?' : 'Find the item';
    renderPicks($('scAssignSearch').value || '');
  }

  function cuantosCodigos(itemName) {
    let n = 0;
    learned.forEach(r => { if (r && r.item_name === itemName) n++; });
    return n;
  }

  function elegido(upc, itemName, code) {
    if (!upc || cuantosCodigos(itemName) === 0) {
      return saveAssignment(upc, itemName, code, null);
    }
    preguntarTamano(upc, itemName, code);
  }

  // ── El paso del tamaño ───────────────────────────────────────────────
  //
  // Viene con el tamaño que se ORDENA ya marcado, que es lo que acertará
  // casi siempre: un toque en "Save and count" y listo. Las demás
  // pastillas están ahí para el caso raro.
  function preguntarTamano(upc, itemName, code) {
    const master = (window.state && state.master) || [];
    const row = master.find(r => r.item === itemName);
    const orden = Number(row && row.bottleSizeMl) || 750;
    const yaHay = cuantosCodigos(itemName);
    let elegida = orden;

    const SIZES = [50, 187, 200, 250, 330, 355, 375, 473, 500, 700, 750, 1000, 1500, 1750, 3000];
    const lista = SIZES.includes(orden) ? SIZES : SIZES.concat([orden]).sort((a, b) => a - b);
    // Misma regla que el panel de conteo: de un litro para arriba, en
    // litros. 1500 ml es 1.5 L, que es como se llama la botella.
    const fmt = (ml) => ml < 1000 ? ml + ' ml' : Number((ml / 1000).toFixed(2)) + ' L';

    _enTamano = true;
    const find = $('scAssignFind');
    if (find) find.style.display = 'none';
    $('scAssign').querySelector('.sc-assign-t').textContent = 'What size is this one?';

    function pinta() {
      $('scPicks').innerHTML =
        `<div class="sc-sz-item">
           <b>${esc(itemName)}</b>
           <span>already has ${yaHay} barcode${yaHay === 1 ? '' : 's'} · you order ${esc(fmt(orden))}</span>
         </div>
         <div class="sc-sizes">
           ${lista.map(ml => `
             <button type="button" class="sc-sz${ml === elegida ? ' on' : ''}" data-ml="${ml}">
               ${esc(fmt(ml))}
             </button>`).join('')}
         </div>
         <div class="sc-sz-note">
           ${elegida === orden
             ? 'Same as what you order.'
             : 'This bottle is a different size — it will count as ' + esc(fmt(elegida)) + '.'}
         </div>
         <button type="button" class="sc-go" id="scSzOk">Save and count</button>`;

      $('scPicks').querySelectorAll('.sc-sz').forEach(b => {
        b.onclick = () => { elegida = Number(b.dataset.ml); pinta(); };
      });
      // Se guarda null cuando coincide con el del producto: null significa
      // "el del producto", asi que si mañana cambia el formato que se
      // ordena, este codigo lo sigue. Fijarlo seria congelarlo.
      $('scSzOk').onclick = () =>
        saveAssignment(upc, itemName, code, elegida === orden ? null : elegida);
    }
    pinta();
  }

  async function saveAssignment(upc, itemName, code, sizeMl) {
    const { url, key, account } = cfg();

    // Sin codigo no hay nada que aprender: se va directo a contar.
    if (!upc) { closeAssign(false); toCount(itemName); return; }

    $('scPicks').innerHTML = '<div class="sc-empty">Saving…</div>';

    try {
      // upsert sobre (account_id, upc): si alguien reasigna un codigo mal
      // puesto, se corrige en vez de fallar por el indice unico.
      const res = await fetch(
        `${url}/rest/v1/item_barcodes?on_conflict=account_id,upc`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: key,
            Authorization: `Bearer ${key}`,
            Prefer: 'resolution=merge-duplicates,return=minimal'
          },
          body: JSON.stringify([{
            account_id: account,
            upc: String(upc),
            item_name: itemName,
            code: code || null,
            size_ml: sizeMl || null,
            created_by: window.__bsUserEmail || null
          }])
        }
      );
      if (!res.ok) throw new Error(res.status + ' · ' + (await res.text()).slice(0, 180));

      learned.set(String(upc), { upc, item_name: itemName, code, size_ml: sizeMl || null });
      hit(`<div class="sc-found" data-upc="${esc(upc)}">
             <div class="sc-item">${esc(itemName)}</div>
             <div class="sc-meta">learned · tap if this is the wrong bottle</div>
           </div>`);
      closeAssign(false);
      toCount(itemName, upc, sizeMl || null);
    } catch (e) {
      // No se cierra el panel: el codigo sigue en pantalla y se puede
      // reintentar sin volver a escanear la botella.
      //
      // Y se enseña el error DE VERDAD, no un "no se pudo guardar". Un
      // 401 o un 42501 dicen que falta una politica en la tabla; un
      // fallo de red dice otra cosa. En un telefono no hay consola, asi
      // que si el mensaje no sale aqui, no sale en ningun sitio.
      $('scPicks').innerHTML =
        `<div class="sc-empty sc-bad">Could not save</div>
         <div class="sc-err">${esc(e.message)}</div>
         <button type="button" class="sc-ghost" id="scRetry">Try again</button>`;
      const rb = $('scRetry');
      // El tamaño viaja en el reintento. Sin el, volver a pulsar tras un
      // fallo de red guardaria el codigo sin formato y en silencio.
      if (rb) rb.onclick = () => saveAssignment(upc, itemName, code, sizeMl);
      console.warn('scan: fallo al guardar el codigo', e);
    }
  }

  // Puente al panel de conteo. Identificar un articulo sin poder contarlo
  // dejaria el flujo a medias justo en el paso que importa.
  function toCount(itemName, upc, sizeMl) {
    const master = (window.state && state.master) || [];
    const row = master.find(r => r.item === itemName);
    if (!row || !window.BarStockCountPanel) return encender();
    apagar();
    // El cuarto argumento es el tamaño de ESTE codigo. Sin el, el panel
    // usa el del producto, que es lo correcto al contar por nombre.
    window.BarStockCountPanel.open(
      row, trasPanel, upc, sizeMl || null);
  }

  // `seguir` en false cuando lo que viene es el panel de la botella: la
  // cámara seguiría apagada, y encenderla para apagarla al instante es
  // un arranque de cámara para nada.
  function closeAssign(seguir) {
    $('scAssign').classList.remove('on');
    _enTamano = false;
    pausedFor = null;
    if (seguir !== false) encender();
  }

  function onHit(text, format) {
    const now = performance.now();
    if (text === lastCode && (now - lastAt) < REPEAT_MS) { lastAt = now; return; }

    const ms = now - tStart;
    lastCode = text; lastAt = now;
    times.push(ms);

    feedback();
    stats();
    armarSueno();          // leer algo reinicia los 30 s

    const found = resolve(text);

    // ── Un codigo aprendido cuyo producto ya no se encuentra ────────
    //
    // Pasaba y la pantalla MENTIA: pintaba "counted" y no abria el
    // panel, porque abrirlo depende de `found.row`. No se contaba
    // nada y no habia forma de saberlo — tres botellas en una noche,
    // y la sensacion de que el inventario se estaba borrando.
    //
    // Si no hay fila, esto es exactamente un codigo sin dueño: se
    // trata como tal y se pregunta de que botella es. La respuesta
    // corrige el enlace para siempre.
    if (found && !found.row) {
      hit(`<div class="sc-new">
             <div class="sc-code">${esc(text)}</div>
             <div class="sc-item">${esc(found.item)} is not in this catalogue</div>
           </div>`);
      askAssign(text);
      return;
    }

    if (found) {
      // Sin el codigo crudo ni el formato ni el tiempo: eso era del banco
      // de pruebas. Lo que hace falta saber es QUE botella se leyo, y que
      // si no es esa hay salida.
      hit(`<div class="sc-found" data-upc="${esc(text)}">
             <div class="sc-item">${esc(found.item)}</div>
             <div class="sc-meta">counted · tap if this is the wrong bottle</div>
           </div>`);

      // Se para la camara y se abre el panel del articulo. Seguir
      // decodificando por detras solo puede colar otra lectura encima de
      // la que se esta contando.
      if (found.row && window.BarStockCountPanel) {
        apagar();
        window.BarStockCountPanel.open(found.row, trasPanel, text, found.sizeMl);   // el upc viaja —el panel ofrece corregirlo
                                  //  si esta mal— y con el su tamaño
      }
    } else {
      // Codigo que nadie ha enseñado todavia. Se para el bucle y se
      // pregunta: es la unica forma de que la app aprenda, y cada
      // respuesta vale para siempre y para todas las locaciones.
      hit(`<div class="sc-new">
             <div class="sc-code">${esc(text)}</div>
             <div class="sc-item">New code</div>
           </div>`);
      askAssign(text);
      return;
    }

    // El cronometro de la siguiente botella NO arranca aqui, arranca
    // cuando termina la ventana de bloqueo. Si arrancara ya, midiendo
    // con la misma botella repetida cada lectura llevaria dentro los
    // 2.5 s de espera obligatoria, y la mediana saldria inflada por el
    // propio instrumento. Con botellas distintas da igual; con una sola,
    // era la diferencia entre 5.8 s y 3.3 s.
    clearTimeout(markTimer);
    markTimer = setTimeout(mark, REPEAT_MS);
  }

  // ── La marca de lo ultimo leido ─────────────────────────────────────
  //
  // Flota sobre la camara y se va sola a los cuatro segundos. Antes vivia
  // en la hoja de abajo y se quedaba puesta hasta la siguiente lectura,
  // asi que a mitad de conteo lo que se leia ahi podia ser de tres
  // botellas atras.
  //
  // Tocarla abre el panel de ese articulo otra vez. Es la salida del caso
  // mas molesto: escaneas, se abre el producto equivocado porque el
  // codigo esta mal aprendido, y cierras sin darte cuenta hasta un
  // segundo despues.
  let hitTimer = null;
  function hit(html) {
    const el = $('scHit');
    if (!el) return;
    el.innerHTML = html;
    el.classList.add('on');
    clearTimeout(hitTimer);
    hitTimer = setTimeout(() => el.classList.remove('on'), 4000);

    const card = el.querySelector('[data-upc]');
    if (card) {
      card.onclick = () => {
        const upc = card.dataset.upc;
        const f = resolve(upc);
        if (!f || !f.row || !window.BarStockCountPanel) return;
        apagar();
        el.classList.remove('on');
        window.BarStockCountPanel.open(f.row, trasPanel, upc, f.sizeMl);
      };
    }
  }

  // ── Aviso de lectura ────────────────────────────────────────────────
  // navigator.vibrate NO existe en Safari de iOS. No es que falle: la
  // API no esta, asi que en un iPhone no hay vibracion posible desde la
  // web. Se avisa con un pitido y un destello.
  //
  // El pitido es ademas mejor aviso que la vibracion para esto: mientras
  // escaneas estas mirando la botella, no la pantalla. Es lo que hace
  // cualquier lector de supermercado.
  function feedback() {
    try {
      if (audio) {
        const o = audio.createOscillator();
        const g = audio.createGain();
        o.type = 'sine';
        o.frequency.value = 880;
        g.gain.setValueAtTime(0.0001, audio.currentTime);
        g.gain.exponentialRampToValueAtTime(0.25, audio.currentTime + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.10);
        o.connect(g); g.connect(audio.destination);
        o.start(); o.stop(audio.currentTime + 0.11);
      }
    } catch (e) {}

    const st = $('scStage');
    if (st) {
      st.classList.add('sc-flash');
      setTimeout(() => st.classList.remove('sc-flash'), 180);
    }
    if (navigator.vibrate) navigator.vibrate(40);   // Android sí lo tiene
  }

  // Ya no se miden tiempos: eso era el banco de pruebas y sirvio para
  // decidir que el escaneo era viable. Lo unico que necesita ver quien
  // cuenta es cuantos articulos lleva.
  function stats() {
    const S = window.BarStockCountSession;
    if (!S) return;
    const p = S.progress();

    // El denominador es el dato que faltaba. "84 counted" no dice si vas
    // por la mitad o por el final; "84 / 261" si, y es la diferencia
    // entre saber cuanto queda y no saberlo.
    if ($('scN')) $('scN').textContent = `${p.counted} / ${p.total}`;
    if ($('scBar')) $('scBar').style.width = p.pct + '%';
    if ($('scProgN')) $('scProgN').textContent = p.counted;
    if ($('scProgTxt')) {
      $('scProgTxt').textContent =
        `of ${p.total} · ${p.missing} left`;
    }
    if ($('scOverlay') && $('scOverlay').classList.contains('sheet-up')) paintLeft();
  }

  // ── Decodificar un lienzo ───────────────────────────────────────────
  async function tryDecode(cv) {
    try {
      if (nativeDetector) {
        const found = await nativeDetector.detect(cv);
        if (found && found.length) return { text: found[0].rawValue, format: found[0].format || 'nativo' };
        return null;
      }
      const src = new ZX.HTMLCanvasElementLuminanceSource(cv);
      const bmp = new ZX.BinaryBitmap(new ZX.HybridBinarizer(src));
      const res = coreReader.decode(bmp);
      if (!res) return null;
      const f = res.getBarcodeFormat?.();
      return { text: res.getText(), format: (ZX.BarcodeFormat && ZX.BarcodeFormat[f]) || 'barcode' };
    } catch (e) {
      // NotFoundException en cada intento sin codigo es el caso normal.
      // Cualquier otro error tampoco debe matar el bucle.
      return null;
    } finally {
      // El lector conserva estado entre llamadas y con el tiempo empieza
      // a fallar lecturas validas.
      if (coreReader && coreReader.reset) coreReader.reset();
    }
  }

  // Gira el recorte un cuarto de vuelta. El lienzo girado se reutiliza
  // entre fotogramas: crear uno nuevo ocho veces por segundo daria
  // trabajo al recolector de basura en mitad del escaneo.
  function rotate90(src, w, h) {
    if (!rotCanvas) { rotCanvas = document.createElement('canvas'); rotCtx = rotCanvas.getContext('2d'); }
    if (rotCanvas.width !== h || rotCanvas.height !== w) { rotCanvas.width = h; rotCanvas.height = w; }
    rotCtx.save();
    rotCtx.translate(h / 2, w / 2);
    rotCtx.rotate(Math.PI / 2);
    rotCtx.drawImage(src, -w / 2, -h / 2);
    rotCtx.restore();
    return rotCanvas;
  }

  // ── El bucle ────────────────────────────────────────────────────────
  // ── Un solo bucle de decodificacion, y solo uno ──────────────────────
  //
  // `tick` tiene dos `await` entre la comprobacion de `running` y el
  // `setTimeout` del final. En ese hueco cabe un escaneo entero:
  //
  //   1. tick() arranca y se queda esperando al decodificador
  //   2. se lee un codigo → toCount() → running = false, clearTimeout
  //   3. el await termina, la ejecucion sigue al final y agenda otro
  //      tick SIN mirar que running ya es false
  //   4. se cierra el panel del articulo → el callback llama tick()
  //      otra vez → ya van DOS bucles
  //
  // Un bucle de mas por cada botella. A las cien, cien bucles capturando
  // fotogramas y corriendo dos decodificaciones cada uno — por eso la
  // interfaz se arrastraba justo a partir de ahi. Y `clearTimeout(loopId)`
  // solo cancelaba el ultimo: los huerfanos no los apuntaba nadie.
  //
  // La generacion lo cierra por construccion. Arrancar el bucle sube el
  // contador, y cualquier tick que vuelva de un await con una generacion
  // vieja se muere en vez de reagendarse. No hace falta acertar con los
  // clearTimeout.
  let gen = 0;

  function startLoop() {
    running = true;
    clearTimeout(loopId);
    loopId = null;
    gen++;
    tick(gen);
  }

  function stopLoop() {
    running = false;
    gen++;              // invalida cualquier tick en vuelo
    clearTimeout(loopId);
    loopId = null;
  }

  // ── La cámara sólo corre mientras puede leer ────────────────────────
  //
  // Axel, 2026-11-23: contando por nombre, "el dispositivo empieza a
  // calentarse aun cuando no se está usando". La cámara se abría a
  // 1920×1080 al entrar y no se soltaba hasta cerrar el escáner: buscar
  // por nombre, el panel de una botella o Finish count sólo paraban la
  // LECTURA (stopLoop) y la cámara seguía capturando detrás. Ahora todo
  // lo que tapa el visor la APAGA (suelta sus pistas) y volver la
  // enciende (~1 s), y 30 s sin leer nada la duermen con "Tap to scan".
  // Lámina "Count without the camera", lo común a A y B.
  const SUENO_MS = 30000;

  function armarSueno() {
    clearTimeout(suenoTimer);
    suenoTimer = setTimeout(dormir, SUENO_MS);
  }

  function apagar() {
    stopLoop();
    clearTimeout(suenoTimer);
    suenoTimer = null;
    camGen++;            // un getUserMedia en vuelo suelta lo que traiga
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = null;
    const vid = $('scVid');
    if (vid) vid.srcObject = null;
  }

  // Dormida: apagada, y el visor lo dice. Un toque la vuelve a encender.
  function dormir() {
    apagar();
    const st = $('scStage');
    if (!st) return;
    st.classList.add('sc-zzz');
    let b = $('scDormida');
    if (!b) {
      b = document.createElement('button');
      b.type = 'button';
      b.id = 'scDormida';
      b.className = 'sc-dormida';
      b.innerHTML = '<i class="ti ti-camera-off" aria-hidden="true"></i>' +
        '<span>Camera off to save battery</span><b>Tap to scan</b>';
      b.addEventListener('click', () => encender());
      st.appendChild(b);
    }
  }

  function despertar() {
    const st = $('scStage');
    if (st) st.classList.remove('sc-zzz');
  }

  async function encender() {
    despertar();
    if (!$('scOverlay') || !$('scOverlay').classList.contains('on')) return;
    // Contando por nombre no hay cámara: volver de un panel o de Finish
    // count sólo repinta la lista.
    if ($('scOverlay').classList.contains('sc-por-nombre')) {
      stats();
      if (window.BarStockCountByName) window.BarStockCountByName.refrescar();
      return;
    }
    if (stream) { mark(); startLoop(); armarSueno(); return; }
    const mio = ++camGen;
    let s2;
    try {
      // Resolucion alta y enfoque continuo. En un UPC las barras miden
      // fracciones de milimetro: sin resolucion y sin foco no hay nada
      // que decodificar por mucho que se vea bien en la pantalla.
      s2 = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width:  { ideal: 1920 },
          height: { ideal: 1080 },
          advanced: [{ focusMode: 'continuous' }]
        },
        audio: false
      });
    } catch (e) {
      return diag('No camera permission (' + esc(e.name) + '). Enable it in Safari settings.', 'sc-bad');
    }
    // Se apagó mientras arrancaba (se abrió el panel, se cerró el
    // escáner): lo que llegó se suelta en vez de quedarse encendido sin
    // que nadie lo apunte.
    if (mio !== camGen) { s2.getTracks().forEach(t => t.stop()); return; }
    stream = s2;

    const track = stream.getVideoTracks()[0];
    const st = track.getSettings ? track.getSettings() : {};

    const vid = $('scVid');
    vid.srcObject = stream;
    await vid.play().catch(() => {});

    diag((nativeDetector ? 'Native reader' : 'ZXing') + ' · camera ' +
         (st.width || '?') + '×' + (st.height || '?'), 'sc-ok');

    mark();
    startLoop();
    armarSueno();

    // La linterna cambia mucho las cosas en una bodega. El soporte en
    // iOS es irregular, asi que se ofrece y si falla se dice. Es de ESTA
    // pista: al volver a encender, la de antes ya no existe.
    const caps = track.getCapabilities ? track.getCapabilities() : {};
    const tb = $('scTorch');
    if (!('torch' in caps)) {
      tb.disabled = true;
      tb.textContent = 'No flashlight';
    } else {
      let on = false;
      tb.disabled = false;
      tb.textContent = 'Flashlight';
      tb.onclick = async () => {
        on = !on;
        try {
          await track.applyConstraints({ advanced: [{ torch: on }] });
          tb.textContent = on ? 'Turn off' : 'Flashlight';
        } catch (e) { tb.disabled = true; tb.textContent = 'No flashlight'; }
      };
    }
  }

  async function tick(mine) {
    if (!running || mine !== gen) return;
    const vid = $('scVid');

    if (vid && vid.videoWidth) {
      const vw = vid.videoWidth, vh = vid.videoHeight;

      // El recuadro azul esta dibujado sobre el ELEMENTO, y el elemento
      // muestra el video recortado por object-fit:cover. Calcular el
      // recorte sobre las dimensiones del video da una zona distinta de
      // la que la persona esta apuntando: con una camara vertical de
      // 1080x1920 salia una region alta y estrecha en vez de la banda
      // ancha y baja que se ve. Funcionaba por casualidad, porque el
      // recorte era mas grande y acababa incluyendo el codigo.
      //
      // cover escala por el lado que mas haga falta y recorta el resto,
      // asi que la parte visible del video mide ew/escala por eh/escala.
      const ew = vid.clientWidth || vw;
      const eh = vid.clientHeight || vh;
      const scale = Math.max(ew / vw, eh / vh);
      const visW = ew / scale;
      const visH = eh / scale;

      const sw = Math.round(visW * CROP_W);
      const sh = Math.round(visH * CROP_H);
      const sx = Math.round((vw - sw) / 2);
      const sy = Math.round((vh - sh) / 2);

      if (canvas.width !== sw || canvas.height !== sh) {
        canvas.width = sw; canvas.height = sh;
        diag('Crop ' + sw + '×' + sh + ' px · aim at the barcode', 'sc-ok');
      }
      // 1:1. El recorte se copia a tamaño nativo: reducir aqui es
      // exactamente el error que hacia ilegibles las barras.
      ctx.drawImage(vid, sx, sy, sw, sh, 0, 0, sw, sh);

      frames++;

      // Primero tal cual. Si no hay nada, se gira el recorte 90 grados y
      // se vuelve a intentar: los lectores 1D barren lineas
      // HORIZONTALES, asi que un codigo vertical es invisible para ellos
      // por muy nitido que este. Girar la imagen es la unica forma de
      // que lo vean, y es lo que hay que hacer porque la botella abierta
      // no se puede girar.
      //
      // El segundo intento solo ocurre cuando el primero falla, asi que
      // un codigo horizontal no paga nada por esto.
      let out = await tryDecode(canvas);
      if (!out) out = await tryDecode(rotate90(canvas, sw, sh));
      if (out) onHit(out.text, out.format);
    }

    // Se vuelve a comprobar DESPUES de los await: entre el principio de
    // esta funcion y esta linea el escaner pudo pararse.
    if (!running || mine !== gen) return;
    loopId = setTimeout(() => tick(mine), 1000 / FPS);
  }

  // ── Abrir y cerrar ──────────────────────────────────────────────────
  async function open() {
    build();
    $('scOverlay').classList.add('on');
    // Se abre SIEMPRE con la hoja abajo, aunque la vez anterior se
    // cerrara subida. Quien abre el escaner viene a escanear; empezar con
    // la lista tapando el visor seria empezar por el paso equivocado.
    $('scOverlay').classList.remove('sheet-up');
    document.body.classList.add('sc-locked');
    // Abrir el escaner es retomar: si venia pausado deja de estarlo, y la
    // barra de la pantalla principal se entera al cerrar.
    if (window.BarStockCountSession) window.BarStockCountSession.resume();
    times = []; lastCode = ''; frames = 0; stats();
    loadLearned();   // sin await: que la camara no espere a la red
    if (window.BarStockTamanos) window.BarStockTamanos.cargar();   // ni la lista a los tamaños

    // Las zonas igual: se pintan vacias y aparecen cuando llega la
    // lista. Esperarlas retrasaria el arranque de la camara por una tira
    // de chips.
    pintarZonas();
    if (window.BarStockZones) {
      window.BarStockZones.cargar().then(() => {
        pintarZonas();
        // Otra vez en el siguiente fotograma: al llegar aqui el panel
        // puede seguir animando su apertura y clientWidth todavia no es
        // el definitivo. Sin esta segunda pasada la tira arranca al
        // principio y la zona activa sale cortada.
        requestAnimationFrame(() => centrarZona(false));
        setTimeout(() => centrarZona(false), 260);
      }).catch(() => {});
    }

    // El contador de arriba se refresca solo. Se perdió el 2026-11-25 al
    // sacar el arranque de la cámara a encender(), y "N / M" se quedaba
    // quieto tras contar una botella hasta la siguiente lectura.
    clearInterval(hudTimer);
    hudTimer = setInterval(stats, 500);

    // ── ¿Escanear o por nombre? ───────────────────────────────────────
    // Se pregunta al empezar un conteo, una vez (lámina "Count without
    // the camera", opción B), y vale para todo ese conteo. Un conteo ya
    // empezado antes de esto no tiene modo y sigue escaneando.
    const SS = window.BarStockCountSession;
    const modo = SS && SS.modo ? SS.modo() : '';
    if (modo === 'nombre') return porNombre();
    if (!modo && !(SS && SS.exists && SS.exists()) && window.BarStockCountByName) return elegir();
    return arrancarEscaner();
  }

  // La pregunta del principio, en el visor. Sin cámara: hasta elegir no
  // hay nada que leer.
  function elegir() {
    const ov = $('scOverlay');
    ov.classList.add('sc-eligiendo');
    const box = $('scElige');
    box.innerHTML = `
      <b class="sc-el-t">How do you want to count?</b>
      <span class="sc-el-s">You can pick the other one next time.</span>
      <button type="button" class="sc-el-b" data-m="escaner">
        <i class="ti ti-barcode" aria-hidden="true"></i>
        <span><b>Scan barcodes</b><em>Uses the camera. Fastest with a full shelf.</em></span>
      </button>
      <button type="button" class="sc-el-b" data-m="nombre">
        <i class="ti ti-search" aria-hidden="true"></i>
        <span><b>Search by name</b><em>No camera. Type a few letters, or go down the list.</em></span>
      </button>`;
    box.querySelectorAll('.sc-el-b').forEach(b => {
      b.onclick = () => {
        const SS = window.BarStockCountSession;
        if (SS && SS.setModo) SS.setModo(b.dataset.m);
        ov.classList.remove('sc-eligiendo');
        box.innerHTML = '';
        if (b.dataset.m === 'nombre') porNombre(); else arrancarEscaner();
      };
    });
  }

  // Por nombre: la lista en el visor y la cámara NUNCA se pide. Lo que
  // en el escáner vuelve a encenderla (cerrar el panel, Finish count)
  // aquí sólo repinta la lista: encender() lo mira.
  function porNombre() {
    const ov = $('scOverlay');
    ov.classList.add('sc-por-nombre');
    if (window.BarStockCountByName) {
      window.BarStockCountByName.abrir($('scNombre'), { alCerrar: stats, escanear: escanearUna });
    }
  }

  // ── Escanear UNA botella sin dejar de contar por nombre ─────────────
  // Axel, 2026-11-25: "¿y si dentro de esa pantalla necesito ESCANEAR una
  // botella? Ya no tengo opción para prender la cámara de nuevo". Lámina
  // "Scan from the list", opción A: el botón de la barra de búsqueda abre
  // la cámara para una botella; leerla abre su panel, y al cerrarlo se
  // vuelve a la lista con la cámara apagada. "← List" vuelve sin leer. El
  // conteo sigue por nombre: no cambia el modo.
  function escanearUna() {
    const ov = $('scOverlay');
    ov.classList.remove('sc-por-nombre');
    ov.classList.add('sc-una');
    arrancarEscaner();
  }

  function volverDeUna() {
    const ov = $('scOverlay');
    if (!ov || !ov.classList.contains('sc-una')) return false;
    apagar();
    despertar();
    ov.classList.remove('sc-una');
    ov.classList.add('sc-por-nombre');
    stats();
    if (window.BarStockCountByName) window.BarStockCountByName.refrescar();
    return true;
  }

  // Lo que pasa al cerrar el panel de una botella (o Finish count): si se
  // vino a escanear UNA desde la lista, de vuelta a la lista; si no, la
  // cámara otra vez (encender() ya sabe que por nombre no la hay).
  function trasPanel() {
    if (volverDeUna()) return;
    stats();
    encender();
  }

  async function arrancarEscaner() {
    if (!window.isSecureContext) return diag('Connection is not secure, the camera cannot start.', 'sc-bad');
    if (!navigator.mediaDevices?.getUserMedia) return diag('This browser gives no camera access.', 'sc-bad');

    if (!canvas) { canvas = document.createElement('canvas'); ctx = canvas.getContext('2d', { willReadFrequently: true }); }

    // El audio se crea AQUI y no al leer el primer codigo: iOS solo deja
    // arrancar un AudioContext dentro de un gesto del usuario, y abrir
    // este panel es un toque. Creado mas tarde nacería suspendido y no
    // sonaria nunca.
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) { audio = audio || new AC(); if (audio.state === 'suspended') audio.resume(); }
    } catch (e) { audio = null; }

    // Lector nativo si existe: va en codigo compilado y no hay libreria
    // en JavaScript que se le acerque.
    if ('BarcodeDetector' in window) {
      try {
        nativeDetector = new window.BarcodeDetector({ formats: ['upc_a','upc_e','ean_13','ean_8'] });
      } catch (e) { nativeDetector = null; }
    }

    if (!nativeDetector) {
      diag('Loading reader…');
      if (!ZX) {
        try { ZX = await import(/* webpackIgnore: true */ CDN); }
        catch (e) { return diag('Could not load the reader: ' + esc(e.message), 'sc-bad'); }
      }
      if (!coreReader) {
        // Restringir los formatos no es cosmetico: sin esto se prueba
        // tambien QR, Code128 y PDF417 en cada intento.
        const F = ZX.BarcodeFormat;
        const hints = new Map();
        hints.set(ZX.DecodeHintType.POSSIBLE_FORMATS, [F.UPC_A, F.UPC_E, F.EAN_13, F.EAN_8]);
        hints.set(ZX.DecodeHintType.TRY_HARDER, true);
        coreReader = new ZX.MultiFormatReader();
        coreReader.setHints(hints);
      }
    }

    await encender();
  }

  function close() {
    // stopLoop y no `running = false` a secas: sube la generacion, asi
    // que un tick que vuelva de su await con el escaner ya cerrado se
    // muere en vez de reagendarse contra una camara apagada.
    // Soltar las pistas es obligatorio: sin esto la camara se queda
    // encendida gastando bateria con el panel ya cerrado. apagar() lo
    // hace y quita el sueño pendiente.
    apagar();
    despertar();
    clearTimeout(markTimer);
    clearInterval(hudTimer);
    hudTimer = null; markTimer = null;
    pausedFor = null;
    const a = $('scAssign');
    if (a) a.classList.remove('on');
    const o = $('scOverlay');
    if (o) {
      o.classList.remove('on'); o.classList.remove('sheet-up');
      o.classList.remove('sc-por-nombre'); o.classList.remove('sc-eligiendo'); o.classList.remove('sc-una');
    }
    if (window.BarStockCountByName) window.BarStockCountByName.cerrar();
    document.body.classList.remove('sc-locked');
    // Las DOS cosas que muestran que hay un conteo a medias: la barra de
    // Inventory y el boton del ciclo. Al boton no lo avisaba nadie —no
    // habia una sola llamada a BarStockWeeklyCycle.refresh() fuera de su
    // propio archivo— asi que se quedaba diciendo "Load the count" con un
    // conteo ya empezado, hasta que alguien recargaba la pagina.
    if (window.BarStockCountResume) window.BarStockCountResume.refresh();
    if (window.BarStockWeeklyCycle) window.BarStockWeeklyCycle.refresh();
    // Y la TERCERA, que llego despues: el Home del telefono. Su tarjeta
    // de "conteo a medias" solo se pinta al entrar a la pantalla, y
    // cerrar el escaner no es entrar: quedaba debajo, con lo que habia
    // antes de contar. Mismo fallo que el de arriba, otro sitio.
    if (window.BarStockMobileHome) window.BarStockMobileHome.refresh();
  }

  window.addEventListener('pagehide', close);

  // El mapa de codigos aprendidos vive en memoria y se carga una vez al
  // abrir el escaner. Cuando alguien corrige un codigo desde otra
  // pantalla, esta copia se queda con el valor viejo y el siguiente
  // escaneo abriria otra vez el producto equivocado, ya corregido en la
  // nube. Esto la pone al dia sin volver a pedir las 300 filas.
  function forget(upc, row) {
    const k = String(upc);
    if (row) {
      // El tamaño del codigo se conserva: reasignar a que PRODUCTO apunta
      // no cambia de que tamaño es la botella. Antes se reconstruia la
      // entrada sin el y el codigo volvia a contar como el del producto.
      const antes = learned.get(k);
      learned.set(k, {
        upc: k, item_name: row.item, code: row.code || '',
        size_ml: antes ? (antes.size_ml || null) : null
      });
    } else learned.delete(k);
    // Y se suelta el bloqueo de repeticion: acabas de cambiar lo que
    // significa ese codigo, asi que volver a leerlo dentro de los 2.5 s
    // de la ventana tiene que funcionar.
    if (lastCode === k) { lastCode = ''; lastAt = 0; }
  }

  // El tamaño que tiene guardado un codigo, y como cambiarlo. Lo usa la
  // pantalla de "wrong product?": un codigo aprendido antes de que los
  // codigos llevaran tamaño no tiene forma de corregirse sin esto.
  function learnedSize(upc) {
    const r = learned.get(String(upc));
    return r ? (Number(r.size_ml) || null) : null;
  }

  function setLearnedSize(upc, ml) {
    const k = String(upc);
    const r = learned.get(k);
    if (r) r.size_ml = Number(ml) || null;
    if (lastCode === k) { lastCode = ''; lastAt = 0; }
  }

  window.BarStockScanCount = { open, close, forget, learnedSize, setLearnedSize,
    // Solo para tools/test-count.js: deja empezar en el paso de asignar
    // sin tener que simular una camara.
    __askAssign: askAssign,
    // Solo para tools/test-camara-dormida.js: lo que hace leer un código
    // con el sueño (lo llama onHit), sin simular una lectura.
    __leido: armarSueno,
    // Solo para tools/test-contar-por-nombre.js: una lectura sin cámara.
    __leer: (t) => onHit(String(t), 'test') };
})();

// ── El botón de contar (#takeInventoryBtn) ───────────────────────────
//
// Vivía en un <script> escrito dentro de index.html (bloque 3 del mapa de
// docs/plan-index.md), justo después de cargar este archivo: se mueve TAL
// CUAL al final de él, que es el módulo que abre (BarStockScanCount), y
// corre en el mismo momento que antes, con el botón ya en el HTML.
  // Aqui habia una puerta: el boton de escaneo solo lo veia el admin,
  // "porque esto todavia no es una funcion terminada sino una medicion".
  // Ya lo es, y mientras la puerta estuviera puesta nadie del staff podia
  // contar — que es precisamente para quien se hizo.
  //
  // El boton es un atajo al mismo sitio al que lleva el paso 2 del ciclo.
  // Y comprueba lo mismo que comprueba aquel: contar sin haber reseteado
  // el on hand mezcla lo de esta semana con lo de la anterior, y el
  // resultado parece correcto porque los numeros existen.
  //
  // La comprobación es BarStockScanCount.contar() (2026-12-05, paso 2 de
  // "Quitar la estructura vieja de Inventory" en CLAUDE.md): vivía sólo en
  // el clic de este botón, que va en la tabla de Inventory de antes
  // (escondida), y los Count del escritorio le hacían clic. Ahora el
  // botón, la barra lateral y el header de Inventory la llaman a ella, y
  // el botón se puede quitar sin que Count deje de comprobar el ciclo.
  (() => {
    function contar() {
      if (!window.BarStockScanCount) return;

      const C = window.BarStockCycle;
      const d = C && typeof C.startedAt === 'function' ? C.startedAt() : null;
      const lunes = window.BarStockWeek.weekOf();

      const yaEmpezado = window.BarStockCountSession?.exists?.();
      const cicloAbierto = d && d >= lunes;

      // Retomar un conteo ya empezado no necesita aviso: el reset, si
      // hacia falta, ya se hizo cuando se empezo.
      if (!cicloAbierto && !yaEmpezado) {
        const ok = confirm(
          'The cycle for this week has not been started.\n\n' +
          'Counting now mixes this week with last week\'s numbers. ' +
          'Use the cycle button to start a new cycle first.\n\n' +
          'Press OK to count anyway.');
        if (!ok) return;
      }
      window.BarStockScanCount.open();
    }
    if (window.BarStockScanCount) window.BarStockScanCount.contar = contar;

    const btn = document.getElementById('takeInventoryBtn');
    if (!btn) return;
    btn.style.display = '';
    btn.onclick = () => contar();
  })();
