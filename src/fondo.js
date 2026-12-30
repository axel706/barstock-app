(() => {
  if (window.BarStockFondo) return;

  // ── Aplicar, cargar y guardar el fondo de la app ─────────────────────
  //
  // Vivía dentro de un `<script>` del index ("BACKGROUND SELECTOR"), y
  // desde ahí sólo lo podía usar el selector del escritorio. El teléfono
  // va a tener su propio fondo (columna `mobile_background_src`), y sin
  // esto la única forma de aplicarlo era copiar estas funciones, que es
  // como empiezan dos versiones que un día pintan cosas distintas.
  //
  // Se mudó TAL CUAL: mismo comportamiento, mismas claves, misma columna.
  // Este paso no cambia nada de lo que se ve. El catálogo de imágenes no
  // vive aquí: está en `src/backgrounds.js`.
  //
  // El fondo es de la LOCACIÓN, no del navegador: se guarda en
  // `locations.background_src` y el localStorage es sólo la copia para no
  // esperar a la red al abrir.

  const STORAGE_KEY = 'bs_background';
  // La copia local del fondo del TELÉFONO, aparte de la del escritorio.
  const STORAGE_MOVIL = 'bs_background_mobile';

  function nombreLocacion() {
    return localStorage.getItem('barstock.activeLocationName') ||
           (window.BARSTOCK_CONFIG && window.BARSTOCK_CONFIG.LOCATION_NAME) || null;
  }

  const sufijo = () => (nombreLocacion() || 'default').replace(/\s+/g, '_').toLowerCase();

  function claveLocal() { return STORAGE_KEY + '_' + sufijo(); }
  function claveMovil() { return STORAGE_MOVIL + '_' + sufijo(); }

  // ¿Se está viendo la app del teléfono? La decide el armazón móvil, que
  // se monta antes de que se cargue el fondo.
  const esMovil = () => !!(window.BarStockMobile && window.BarStockMobile.montado &&
                           window.BarStockMobile.montado());

  // ── Que al abrir no salga el fondo viejo (Axel, 2026-12-14) ─────────
  //
  // Debajo de todo, app.css pinta en `body::before` la foto de fábrica de
  // la primera versión (assets/bar-background.jpg). Es el "Default" del
  // selector y lo que se ve cuando una locación no tiene fondo. Pero el
  // fondo elegido sólo se ponía en el `load` de la página y tras
  // preguntarle a Supabase: hasta entonces se veía esa foto vieja, y en
  // el teléfono además el fondo del escritorio de la locación antes del
  // suyo. En incógnito o en un equipo nuevo, segundos.
  //
  // Ahora: mientras no se sabe el fondo, `html.bs-fondo-espera` cambia
  // esa foto por un color liso (app.css y mobile-app.css). Se quita al
  // poner un fondo o cuando `cargar()` confirma que no hay ninguno (y
  // entonces vuelve el Default de siempre). Y `pintarYa()`, que el index
  // llama en línea justo después del armazón del teléfono, pone la copia
  // local antes del primer fotograma en que se ve la app.
  const ESPERA = 'bs-fondo-espera';
  try { document.documentElement.classList.add(ESPERA); } catch (e) {}
  const yaSeSabe = () => { try { document.documentElement.classList.remove(ESPERA); } catch (e) {} };
  // Un tope, como la cortina: si algo se cuelga, el color liso no se
  // queda para siempre.
  setTimeout(yaSeSabe, 15000);

  function aplicar(src) {
    const layer = document.getElementById('bgLayer');
    if (!layer) return;
    yaSeSabe();
    // Un fondo animado ("anim:aurora") no es una imagen: lo pinta
    // fondo-vivo.js dentro de la capa. Cualquier otro deja la capa vacía
    // por dentro (lo animado se quita) y sigue como siempre. Un "anim:"
    // que no existe se trata como sin fondo.
    const V = window.BarStockFondoVivo;
    if (V && V.nombre(src)) {
      // El mismo animado que ya está: no se vuelve a dibujar. Ahora se
      // pone al abrir (pintarYa) y otra vez cuando responde la nube, y
      // redibujarlo lo hacía empezar de nuevo, un salto a la vista.
      if (layer.dataset.fondo !== src || !layer.firstChild) {
        layer.style.backgroundImage = '';
        V.pintar(layer, src);
        layer.dataset.fondo = src;
      }
      layer.classList.add('active');
      document.body.classList.add('has-custom-bg');
      return;
    }
    delete layer.dataset.fondo;
    if (V) V.quitar(layer);
    if (/^anim:/.test(String(src || ''))) src = '';
    if (!src || src === 'default') {
      layer.style.backgroundImage = '';
      layer.classList.remove('active');
      document.body.classList.remove('has-custom-bg');
    } else {
      layer.style.backgroundImage = `url('${src}')`;
      layer.classList.add('active');
      document.body.classList.add('has-custom-bg');
    }
  }

  // ── El interruptor: "Own background" (Axel, 2026-12-30) ─────────────
  //
  // "Que sea un switch, apagado la app queda como hoy, encendido me deja
  // elegir entre esas opciones [colores lisos] o los fondos que ya tiene
  // la app". Y es de la LOCACIÓN, como el fondo de siempre: "se cambia
  // para todos los teléfonos de la locación".
  //
  // Todo cabe en la columna de siempre (`mobile_background_src`), sin
  // migración: encendido, detrás del fondo que la locación ya tenía va una
  // marca con lo elegido.
  //
  //   apagado    assets/backgrounds/movil-white.svg
  //   encendido  assets/backgrounds/movil-white.svg#bs-own;solid:navy;<el de antes>
  //
  // Lo de detrás de la almohadilla no es parte de la imagen, y por eso
  // está ahí: develop y producción comparten la base, y una versión de la
  // app que no sabe leer la marca pide la MISMA imagen de antes y se ve
  // como antes. Escribir "solid:navy" a secas la dejaba sin fondo (pedía
  // una imagen con ese nombre).
  //
  // El de antes va además entero al final, porque no siempre es una
  // imagen: vacío ("Same as computer") o animado ("anim:bokeh"). En esos
  // dos, delante se pone una imagen de verdad que la app vieja pueda
  // enseñar. Apagar escribe justo el de antes, letra por letra.
  const MARCA = '#bs-own;';
  const catalogo = () => window.BarStockBackgrounds || {};
  const esLiso = (src) => (catalogo().liso ? catalogo().liso(src) : null);
  // Va dentro de un url('…'): ni comillas ni punto y coma sueltos.
  const cifrar = (s) => encodeURIComponent(s || '').replace(/'/g, '%27');
  const descifrar = (s) => { try { return decodeURIComponent(s); } catch (e) { return ''; } };

  // { on, propio, base }: si el interruptor está encendido, lo elegido, y
  // el fondo de la locación por debajo ('' es "el mismo que el escritorio").
  function leer(valor) {
    const v = String(valor || '');
    const i = v.indexOf(MARCA);
    if (i < 0) return { on: false, propio: '', base: v };
    const p = v.slice(i + MARCA.length).split(';');
    return { on: true, propio: descifrar(p[0] || ''), base: descifrar(p[1] || '') };
  }

  function escribir(base, propio) {
    const esImagen = (s) => s && !/^(anim|solid):/.test(s) && s !== 'default';
    const pc = localStorage.getItem(claveLocal()) || '';
    const delante = esImagen(base) ? base
      : base ? 'assets/backgrounds/midnight.svg'
      : esImagen(pc) ? pc : 'assets/bar-background.jpg';
    return delante.split('#')[0] + MARCA + cifrar(propio) + ';' + cifrar(base);
  }

  // Lo elegido, si el interruptor está encendido y sigue en el catálogo.
  // Un nombre que ya no existe (se quitó un color) no pinta nada raro:
  // vuelve a mandar el de debajo.
  function propioDe(valor) {
    const l = leer(valor);
    if (!l.on || !l.propio) return '';
    if (esLiso(l.propio)) return l.propio;
    const fotos = catalogo().listaMovil ? catalogo().listaMovil() : [];
    return fotos.some(x => x.src === l.propio) ? l.propio : '';
  }

  // Un color liso no es una imagen de #bgLayer: es la clase `fondo-liso`
  // del <html>, con su color en --liso, y lo pinta styles/fondo-liso.css
  // en el sitio del velo. En el <html> y no en el body porque se pone
  // AQUÍ, al cargar este archivo en el <head> y con la copia local, cuando
  // el body aún no existe: así no asoma antes el fondo de debajo. Fuera
  // del teléfono no hace nada: toda esa hoja va dentro de su media query.
  // La hoja de la letra oscura (styles/fondo-claro.css) sólo cuenta con el
  // blanco puesto. El index la pide apagada y llama aquí justo después de
  // ella: al vestir en el <head>, el <link> aún no existía.
  function hojaClara() {
    const h = document.getElementById && document.getElementById('cssFondoClaro');
    if (h) h.media = document.documentElement.classList.contains('fondo-claro') ? 'all' : 'not all';
  }

  function vestir(valor) {
    const el = document.documentElement;
    if (!el || !el.classList || !el.setAttribute) return;
    const l = esLiso(propioDe(valor));
    if (!l && !el.classList.contains('fondo-liso')) return;
    el.classList.toggle('fondo-liso', !!l);
    el.classList.toggle('fondo-claro', !!(l && l.claro));
    if (l) {
      el.setAttribute('data-liso', l.id);
      el.style.setProperty('--liso', l.color);
      // El mismo color en números, para los degradados que lo desvanecen
      // (el tinte del header y el del suelo): rgba(var(--liso-rgb), .6).
      const n = parseInt(l.color.slice(1), 16);
      el.style.setProperty('--liso-rgb', [n >> 16, (n >> 8) & 255, n & 255].join(','));
    } else {
      el.removeAttribute('data-liso');
      el.style.removeProperty('--liso');
      el.style.removeProperty('--liso-rgb');
    }
    hojaClara();
  }
  try { vestir(localStorage.getItem(claveMovil())); } catch (e) {}

  // Pinta lo que dice la columna del teléfono. Apagado es `aplicar` con el
  // valor tal cual, como antes de que existiera el interruptor. Con un
  // color liso, debajo no se deja nada: ni una foto desenfocada ni un
  // animado gastando batería donde nadie lo ve.
  function aplicarMovil(valor) {
    vestir(valor);
    const l = leer(valor);
    if (!l.on) { aplicar(valor); return; }
    const p = propioDe(valor);
    aplicar(esLiso(p) ? null : (p || l.base || localStorage.getItem(claveLocal()) || null));
  }

  async function locationId() {
    try {
      const client = window.BarStockSupabase?.getClient();
      if (!client) return null;
      const locName = nombreLocacion();
      if (!locName) return null;
      const { data } = await client.from('locations').select('id').eq('name', locName)
        .eq('account_id', window.BARSTOCK_CONFIG?.ACCOUNT_ID || 'wjm-hospitality').single();
      return data?.id || null;
    } catch (e) { return null; }
  }

  // El fondo de la locación y, encima, el del teléfono si estamos en él
  // y la locación tiene uno. En el escritorio, sólo lo primero: igual
  // que antes de que existiera el del teléfono.
  async function cargar() {
    const movil = esMovil();
    // En el teléfono con fondo propio, el de la locación se lee y se
    // guarda igual, pero no se pinta: se veía un instante el del
    // escritorio antes del suyo.
    let tieneMovil = false;
    try { tieneMovil = movil && !!localStorage.getItem(claveMovil()); } catch (e) {}
    try {
      await cargarLocacion(tieneMovil);
      if (movil) await cargarMovil();
    } finally {
      yaSeSabe();
    }
  }

  async function cargarLocacion(sinPintar) {
    const poner = (src) => { if (!sinPintar) aplicar(src); };
    // Primero Supabase, que es donde vive de verdad.
    try {
      const client = window.BarStockSupabase?.getClient();
      const id = await locationId();
      if (client && id) {
        const { data } = await client.from('locations').select('background_src').eq('id', id).single();
        if (data?.background_src) {
          localStorage.setItem(claveLocal(), data.background_src);
          poner(data.background_src);
          return;
        }
      }
    } catch (e) {}
    // Sin red, o sin fondo en la nube: la copia local.
    const guardado = localStorage.getItem(claveLocal());
    if (guardado) poner(guardado);
  }

  // La copia local, puesta en el acto, sin esperar al `load` ni a la red.
  // La llama el index en línea, después de mobile-shell.js: el armazón
  // aún no está montado (eso pasa en DOMContentLoaded), así que se le
  // pregunta por el ancho con su propio `esMovil`, sin copiar aquí el
  // número. Sin copia local (incógnito, equipo nuevo) no pone nada y se
  // queda el color liso hasta que responda `cargar()`.
  function pintarYa() {
    try {
      const M = window.BarStockMobile;
      const movil = !!(M && M.esMovil && M.esMovil());
      const mio = movil && localStorage.getItem(claveMovil());
      const src = mio || localStorage.getItem(claveLocal());
      if (mio) aplicarMovil(mio);
      else if (src) aplicar(src);
    } catch (e) {}
  }

  async function guardar(src) {
    if (!src || src === 'default') {
      localStorage.removeItem(claveLocal());
      aplicar(null);
    } else {
      localStorage.setItem(claveLocal(), src);
      aplicar(src);
    }
    try {
      const client = window.BarStockSupabase?.getClient();
      const id = await locationId();
      if (client && id) {
        await client.from('locations').update({ background_src: src || null }).eq('id', id);
      }
    } catch (e) { console.warn('Could not sync background to Supabase:', e); }
  }

  // El fondo elegido ahora en esta locación, de la copia local.
  const actual = () => localStorage.getItem(claveLocal()) || '';

  // ── El fondo del teléfono ────────────────────────────────────────────
  //
  // Por locación, en `locations.mobile_background_src` (migración 026):
  // todos los teléfonos de una locación ven el mismo, y el escritorio
  // sigue con el suyo. Vacío quiere decir "el mismo que el escritorio".
  //
  // Lo que NO hace nunca: escribir `background_src`. Ésa es la del
  // escritorio, y elegir en el teléfono no puede cambiarle el fondo al
  // ordenador de la barra.
  async function cargarMovil() {
    // La copia local primero, para no esperar a la red al abrir.
    const local = localStorage.getItem(claveMovil());
    if (local) aplicarMovil(local); else vestir('');
    try {
      const client = window.BarStockSupabase?.getClient();
      const id = await locationId();
      if (!client || !id) return;
      const { data, error } = await client.from('locations')
        .select('mobile_background_src').eq('id', id).single();
      // Si la lectura falla —sin red, o una columna que no está— el
      // teléfono se queda con lo que ya tiene: el suyo de la copia local
      // o el de la locación. Nunca un fondo vacío por un error.
      if (error) return;
      const src = data && data.mobile_background_src;
      if (src) {
        localStorage.setItem(claveMovil(), src);
        aplicarMovil(src);
      } else if (local) {
        // Otro teléfono lo quitó: vuelve el de la locación.
        localStorage.removeItem(claveMovil());
        vestir('');
        aplicar(localStorage.getItem(claveLocal()) || null);
      }
    } catch (e) {}
  }

  // Devuelve { ok, error } para que la pantalla diga lo que pasó si no se
  // pudo guardar. `null` es "el mismo que el escritorio".
  async function guardarMovil(src) {
    const v = (src && src !== 'default') ? src : null;
    if (v) {
      localStorage.setItem(claveMovil(), v);
      aplicarMovil(v);
    } else {
      localStorage.removeItem(claveMovil());
      vestir('');
      aplicar(localStorage.getItem(claveLocal()) || null);
    }
    try {
      const client = window.BarStockSupabase?.getClient();
      const id = await locationId();
      if (!client || !id) return { ok: false, error: 'Could not reach the cloud. It is set on this phone only.' };
      const r = await client.from('locations').update({ mobile_background_src: v }).eq('id', id);
      if (r && r.error) return { ok: false, error: r.error.message || String(r.error) };
      return { ok: true };
    } catch (e) {
      return { ok: false, error: (e && e.message) || String(e) };
    }
  }

  // El fondo de la locación en el teléfono: con el interruptor encendido,
  // el de debajo, que es el que vuelve al apagarlo.
  const actualMovil = () => leer(localStorage.getItem(claveMovil())).base;

  // Los dos gestos del interruptor. Guardan por donde siempre
  // (guardarMovil), así que contestan lo mismo y cambian el fondo de todos
  // los teléfonos de la locación.
  //
  // Lo último elegido se recuerda en este teléfono, sólo para no tener que
  // buscarlo otra vez al volver a encender: en la base, apagado, no queda
  // rastro.
  const claveUltimo = () => 'bs_background_own_' + sufijo();
  const propioMovil = () => propioDe(localStorage.getItem(claveMovil()));
  const propioEncendido = () => leer(localStorage.getItem(claveMovil())).on;
  function encenderPropio(on) {
    if (!on) return guardarMovil(actualMovil());
    return guardarMovil(escribir(actualMovil(), localStorage.getItem(claveUltimo()) || ''));
  }
  function elegirPropio(src) {
    localStorage.setItem(claveUltimo(), src || '');
    return guardarMovil(escribir(actualMovil(), src));
  }

  // Si la ventana cruza el ancho del teléfono —un ordenador con la ventana
  // estrecha—, el armazón se monta o se desmonta y el fondo tiene que
  // seguirle. Se le PREGUNTA al armazón si está montado en vez de copiar
  // aquí su ancho: ese número vive en mobile-shell.js (ANCHO), y una
  // segunda copia es la que se queda atrás el día que cambie.
  let _eraMovil = null;
  window.addEventListener('resize', () => setTimeout(() => {
    const ahora = esMovil();
    if (_eraMovil !== null && ahora !== _eraMovil) {
      // Al ensanchar con un propio puesto, el escritorio recupera el suyo
      // en el acto: si no tiene ninguno, cargar() no pinta nada y se
      // quedaría el del teléfono.
      if (!ahora && propioEncendido()) aplicar(localStorage.getItem(claveLocal()) || null);
      cargar();
    }
    _eraMovil = ahora;
  }, 0));
  window.addEventListener('load', () => { _eraMovil = esMovil(); });

  window.BarStockFondo = { aplicar, cargar, pintarYa, guardar, actual, claveLocal, locationId,
                           cargarMovil, guardarMovil, actualMovil, claveMovil,
                           propioMovil, propioEncendido, encenderPropio, elegirPropio, hojaClara };
})();
