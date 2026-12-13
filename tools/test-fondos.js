#!/usr/bin/env node
/*
 * ── Los fondos ───────────────────────────────────────────────────────
 *
 * Había DOS listas de imágenes escritas a mano: la del selector de
 * fondo de la app, dentro de un `<script>` del index, y la del fondo de
 * la pantalla de entrada, en `login-background.js`. Nadie las
 * sincronizaba, así que habían divergido sin que nadie lo decidiera —
 * las dos "neon" estaban sólo en una y "midnight" sólo en la otra—.
 *
 * Lo que se protege:
 *
 *   1. Hay UN catálogo y los dos selectores lo leen. Una lista escrita
 *      a mano que no sea el respaldo es la divergencia volviendo.
 *   2. Cada imagen del catálogo existe de verdad. Un `src` con una
 *      letra de más no se ve hasta que alguien elige ese fondo.
 *   3. Ninguna pesa de más. Esto se carga en un teléfono con 5G en la
 *      barra, antes de iniciar sesión.
 *   4. Las etiquetas están en inglés, como toda la interfaz.
 *
 *   node tools/test-fondos.js
 */

const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');

let pasa = 0, falla = 0;
function ok(n, c, d) {
  if (c) { pasa++; console.log('  ok   ' + n); }
  else { falla++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}

// El catálogo de verdad, ejecutado tal cual.
const w = {};
new Function('window', fs.readFileSync(path.join(RAIZ, 'src/backgrounds.js'), 'utf8'))(w);
const lista = w.BarStockBackgrounds.lista();

console.log('\nel catalogo');
{
  ok('existe', Array.isArray(lista) && lista.length > 0);

  const ids = lista.map(x => x.id);
  ok('sin ids repetidos', new Set(ids).size === ids.length,
     ids.filter((x, i) => ids.indexOf(x) !== i).join(','));

  ok('estan las dos nuevas',
     ids.includes('neon-plum') && ids.includes('neon-fade'), ids.join(','));
  ok('y las dos de antes siguen',
     ids.includes('neon-tall') && ids.includes('neon-wide'));

  // Devolver el array de dentro dejaría que un selector le metiera su
  // "Default" al del otro.
  w.BarStockBackgrounds.lista().push({ id: 'colado' });
  ok('la lista se entrega en copia',
     w.BarStockBackgrounds.lista().length === lista.length);
}

console.log('\ncada imagen existe y no pesa de mas');
{
  const TOPE_KB = 400;
  lista.forEach(b => {
    const f = path.join(RAIZ, b.src);
    const hay = fs.existsSync(f);
    ok(b.id + ' esta en el disco', hay, b.src);
    if (hay) {
      const kb = Math.round(fs.statSync(f).size / 1024);
      ok(b.id + ' pesa ' + kb + ' KB', kb <= TOPE_KB, 'tope ' + TOPE_KB + ' KB');
    }
  });
}

console.log('\nlos del telefono');
{
  // Los siete dibujos en vertical que trajo Axel y, desde el 2026-11-22,
  // cuatro fotos más (estantería roja, carrito, barra de madera y el
  // cóctel naranja), sólo para el teléfono. Y desde el 2026-12-13 el
  // blanco liso.
  const movil = w.BarStockBackgrounds.listaMovil();
  const soloMovil = movil.filter(b => /^movil-/.test(b.id));
  ok('estan las doce', soloMovil.length === 12, soloMovil.map(b => b.id).join(','));
  ok('y van primero', movil.slice(0, 12).every(b => /^movil-/.test(b.id)));
  // El escritorio y la pantalla de entrada leen `lista()`: verticales en
  // un monitor apaisado se recortarían por la mitad.
  ok('no salen en el escritorio ni en la entrada', !lista.some(b => /^movil-/.test(b.id)));
  // Salvo White en el selector del escritorio (Axel, 2026-12-13: "Sí,
  // agrégalo"): un color liso no se recorta. Es la MISMA entrada (mismo
  // src) que la del teléfono, y la pantalla de entrada (`lista()`) sigue
  // sin ella.
  const esc = w.BarStockBackgrounds.listaEscritorio();
  const blancoEsc = esc.filter(b => b.label === 'White');
  ok('White sale en el escritorio, una vez', blancoEsc.length === 1, esc.map(b => b.id).join(','));
  ok('con el mismo src que el del telefono',
    blancoEsc.length === 1 && blancoEsc[0].src === (movil.find(b => b.label === 'White') || {}).src);
  ok('ninguna otra del telefono en el escritorio', esc.filter(b => /^movil-/.test(b.id)).length === 1);
  // Las apaisadas del patrón, recortadas en vertical, se ven como "Neon".
  ok('sin las apaisadas del patron', !movil.some(b => ['neon-wide', 'neon-plum', 'neon-fade'].includes(b.id)));
  ok('pero si las fotos de las locaciones y Neon',
    ['wills-bills', 'jockey-bar', 'crown-dining', 'crown-lounge', 'neon-tall', 'midnight']
      .every(id => movil.some(b => b.id === id)));
  const ids = movil.map(b => b.id);
  ok('sin repetidas', new Set(ids).size === ids.length);

  const TOPE_KB = 400;
  soloMovil.forEach(b => {
    const f = path.join(RAIZ, b.src);
    const hay = fs.existsSync(f);
    ok(b.id + ' esta en el disco', hay, b.src);
    if (hay) {
      const kb = Math.round(fs.statSync(f).size / 1024);
      ok(b.id + ' pesa ' + kb + ' KB', kb <= TOPE_KB, 'tope ' + TOPE_KB + ' KB');
    }
  });
  const raros = soloMovil.filter(b => /[áéíóúñ¿¡]/i.test(b.label));
  ok('con nombre en ingles', raros.length === 0, raros.map(b => b.label).join(','));
}

console.log('\nla interfaz va en ingles');
{
  // "Medianoche" estuvo meses en el selector de la entrada. Es la unica
  // forma de que no vuelva sin que nadie lo note.
  const raros = lista.filter(b => /[áéíóúñ¿¡]/i.test(b.label));
  ok('ninguna etiqueta en español', raros.length === 0,
     raros.map(b => b.label).join(','));
}

console.log('\nlos dos selectores leen el catalogo, no su propia lista');
{
  const login = fs.readFileSync(path.join(RAIZ, 'src/login-background.js'), 'utf8');
  const index = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');

  ok('la pantalla de entrada lo lee',
     /PRESETS\s*=\s*\(window\.BarStockBackgrounds/.test(login));
  // El selector del escritorio salió del index a su archivo (2026-12-05).
  const selector = fs.readFileSync(path.join(RAIZ, 'src/fondo-selector.js'), 'utf8');
  ok('el selector de la app tambien',
     /BACKGROUNDS\s*=\s*\(\(window\.BarStockBackgrounds/.test(selector));

  // El catálogo tiene que cargarse ANTES que quien lo lee. El fondo de
  // la entrada se pinta sin sesión y no espera a nadie.
  const iCat = index.indexOf('src/backgrounds.js');
  const iLog = index.indexOf('src/login-background.js');
  ok('y el catalogo se carga antes', iCat > 0 && iCat < iLog,
     'catalogo en ' + iCat + ', entrada en ' + iLog);

  // ── La guarda de verdad ──────────────────────────────────────────
  //
  // Un respaldo esta bien; una lista que vuelva a ser la fuente, no.
  // Se cuenta cuantas rutas a assets/backgrounds hay escritas fuera del
  // catalogo: las del respaldo de cada selector y ninguna mas.
  const cuenta = (s) => (s.match(/assets\/backgrounds\//g) || []).length;
  // El respaldo (5) mas las dos rutas que aparecen en los comentarios
  // que explican el fallo de la barra inicial.
  ok('la entrada solo tiene su respaldo', cuenta(login) <= 8, String(cuenta(login)));
  ok('y el selector solo el suyo', cuenta(selector) <= 5, String(cuenta(selector)));
  ok('y el index ninguno', cuenta(index) === 0, String(cuenta(index)));
}

console.log('\nla ruta del fondo de la entrada sale con barra inicial');
{
  // ── Lo que pasaba ────────────────────────────────────────────────
  //
  // El valor se guarda como `assets/backgrounds/neon-plum.jpg` y se
  // mete en una variable CSS que usa `#authOverlay`, cuya regla vive
  // en `styles/auth.css`. El navegador resuelve una `url()` relativa
  // que viene de una variable contra la HOJA donde se usa, no contra
  // el documento, así que pedía
  //
  //     /styles/assets/backgrounds/neon-plum.jpg
  //
  // 404, y detrás del login quedaba el color sólido: se veía negro.
  // Le pasaba a los cinco fondos de siempre y al valor por defecto del
  // propio CSS; nadie lo había visto porque nadie había cambiado nunca
  // el fondo de la entrada.
  //
  // Medido en el navegador, no deducido: `getComputedStyle` daba
  // `https://app.barstockpro.com/styles/assets/...`.
  let JSDOM = null;
  try { JSDOM = require('jsdom').JSDOM; } catch (e) {}

  if (!JSDOM) {
    ok('(hace falta jsdom para esta parte)', false, 'npm install');
  } else {
    // El módulo pinta al cargarse con lo último que vio, así que basta
    // con dejarlo en la caché y mirar la variable.
    const pintar = (guardado) => {
      const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/' });
      const w = dom.window;
      global.window = w; global.document = w.document;
      // Sin BARSTOCK_CONFIG, `refresh()` se va sin tocar la red. Un
      // test que salga a internet es un test que falla en el avión.
      w.fetch = () => { throw new Error('la prueba no debe salir a la red'); };
      // `localStorage` TAMBIÉN en el global de Node: el módulo lo llama
      // a secas y dentro de un `new Function` eso no resuelve al del
      // navegador falso. Es la misma trampa que el proyecto ya tiene
      // anotada con `fetch` y con `state`, y aquí se traduce en que la
      // caché se lee vacía y la prueba no comprueba nada.
      global.localStorage = w.localStorage;
      try { w.localStorage.setItem('bs_login_bg_cache', guardado); } catch (e) {}
      new Function(fs.readFileSync(path.join(RAIZ, 'src/login-background.js'), 'utf8'))();
      return w.document.documentElement.style.getPropertyValue('--login-bg');
    };

    ok('una ruta del catalogo sale con /',
       pintar('assets/backgrounds/neon-plum.jpg') === 'url("/assets/backgrounds/neon-plum.jpg")',
       pintar('assets/backgrounds/neon-plum.jpg'));

    // Lo que ya es absoluto no se toca: las subidas son `data:` y los
    // enlaces pegados son `http(s):`.
    ok('una imagen subida se queda igual',
       pintar('data:image/jpeg;base64,AAA') === 'url("data:image/jpeg;base64,AAA")');
    ok('un enlace pegado tambien',
       pintar('https://images.unsplash.com/x.jpg') === 'url("https://images.unsplash.com/x.jpg")');
    ok('y una que ya tenia barra no se duplica',
       pintar('/assets/backgrounds/midnight.svg') === 'url("/assets/backgrounds/midnight.svg")');
  }

  // Y la misma trampa en el CSS: el valor por defecto de `auth.css`
  // estaba escrito relativo y apuntaba a /styles/assets/...
  const css = fs.readFileSync(path.join(RAIZ, 'styles', 'auth.css'), 'utf8');
  ok('el valor por defecto del CSS tambien',
     /url\(['"]?\/assets\/backgrounds\//.test(css));

  // Ninguna hoja puede volver a escribir `url(assets/...)` a secas:
  // desde `styles/` eso siempre apunta a un sitio que no existe. Con
  // `../assets/` sí vale, que es como lo tiene `app.css`.
  const malas = [];
  fs.readdirSync(path.join(RAIZ, 'styles'))
    .filter(f => f.endsWith('.css'))
    .forEach(f => {
      const s = fs.readFileSync(path.join(RAIZ, 'styles', f), 'utf8');
      (s.match(/url\(\s*['"]?assets\//g) || []).forEach(() => malas.push(f));
    });
  ok('ninguna hoja apunta a assets/ sin salir de styles/', malas.length === 0,
     malas.join(', '));
}

console.log('\n' + (falla ? falla + ' MAL' : 'todo bien') +
            '   ·   ' + (pasa + falla) + ' comprobaciones');
process.exit(falla ? 1 : 0);
