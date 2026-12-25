#!/usr/bin/env node
/*
 * ── "Do we have…": los resultados son tarjetas ───────────────────────
 *
 * La lista eran filas de texto (nombre, proveedor y zonas, la cifra a la
 * derecha). Axel pidió que cada resultado sea la MISMA tarjeta de la
 * ficha —botella, cifra con su color, "Runs out in…"—. Llevaba las ZONAS
 * en el hueco de la derecha hasta el LIVE (Axel, 2026-11-11): con "≈1.4"
 * en grande, las zonas suman lo contado y la tarjeta se contradecía.
 * Ahora van sólo en la ficha (test-ficha-live.js). La gráfica de semanas
 * se queda en la ficha, como estaba.
 *
 * Lo que se protege:
 *
 *   1. Cada resultado es la tarjeta de product-hero, y al tocarla se
 *      abre la ficha de ese producto, igual que antes.
 *   2. En la lista, ni zonas ni gráfica: la lista no las pide.
 *   3. La ficha sigue pidiendo y pintando la gráfica, y las zonas.
 *
 *   node tools/test-busqueda-tarjetas.js
 */

const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);
const esperar = ms => new Promise(r => setTimeout(r, ms));

function entorno(o) {
  o = o || {};
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/' });
  const w = dom.window;
  global.window = w; global.document = w.document;
  w.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  new Function(leer('src/bottle-profiles.js'))();
  new Function(leer('src/product-hero.js'))();
  w.state = { master: [] };
  for (let i = 0; i < 10; i++) {
    w.state.master.push({ item: 'Tequila Blanco ' + i, vendor: 'LOOP', code: 'C' + i, category: 'Tequila',
      onHand: i === 0 ? 0.85 : 3, suggested: 4, value: 20, bottleShape: 'vodka', bottleSizeMl: 750 });
  }
  w.normalizeName = (s) => String(s || '').toLowerCase();
  w.parAdjustments = new Map();
  w.__zonasPedidas = [];
  w.BarStockZones = o.zonasApagadas
    ? { lista: () => [], cargar: async () => {}, activas: () => false, donde: async () => null }
    : { lista: () => [{}], cargar: async () => {}, activas: () => true,
        donde: async (item) => { w.__zonasPedidas.push(item);
          return { zonas: [{ zona: 'Closet', botellas: 1 }, { zona: 'Main Bar', botellas: 0.55 }], at: Date.now() }; } };
  w.__semanas = [];
  w.BarStockProductWeeks = { semanas: async (item) => { w.__semanas.push(item);
    return [{ usado: 2 }, { usado: 3 }, { usado: 1 }]; }, rumbo: () => ({ d: -0.5 }) };
  if (o.observador) {
    // Un IntersectionObserver de mentira que da todo por visible al
    // observarlo: lo que se prueba es que se USA, no la geometría.
    w.IntersectionObserver = function (cb) {
      const o = { observe: (el) => cb([{ isIntersecting: true, target: el }], o), unobserve() {}, disconnect() {} };
      return o;
    };
  }
  let def = null;
  w.BarStockMobile = { register(d) { def = d; }, ir() {} };
  new Function(leer('src/mobile-search.js'))();
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  const host = w.document.createElement('div');
  host.className = 'm-screen on'; host.dataset.screen = 'search';
  w.document.body.appendChild(host);
  def.mount(host);
  const inp = host.querySelector('#msInput');
  inp.value = 'blanco'; inp.oninput();
  return { w, host };
}

(async () => {

grupo('cada resultado es la tarjeta de la ficha');
{
  const { w, host } = entorno();
  await esperar(30);
  const tarjetas = host.querySelectorAll('#msList .m-res');
  prueba('diez resultados, diez tarjetas', tarjetas.length === 10, String(tarjetas.length));
  const t = tarjetas[0];
  prueba('con la tarjeta de product-hero dentro', !!t && !!t.querySelector('.m-fic'));
  prueba('con su botella', !!t && !!t.querySelector('.m-bot svg path'));
  prueba('con su cifra y su color', !!t && /0\.85/.test(t.querySelector('.m-fic-big').textContent) &&
    /#f87171/.test(t.querySelector('.m-fic-big b').getAttribute('style') || ''));
  prueba('y su nombre', !!t && /Tequila Blanco 0/.test(t.querySelector('.m-fic-n').textContent));
}

grupo('L1: la botella grande a un lado, el número en su caja, el botón dentro');
{
  // Axel, 2026-12-09, lámina L1 ajustada: la botella de la pantalla de
  // producto con su etiqueta; el nombre "un poquito" más grande que antes
  // y en un renglón; "Tell the team it's low" DENTRO de la tarjeta (en
  // la primera maqueta iba fuera y "se ve como encimado").
  const { host } = entorno();
  await esperar(30);
  const t = host.querySelector('#msList .m-res');
  const fic = t && t.querySelector('.m-fic');
  prueba('la tarjeta es la de la lista (.m-fic-lista)', !!fic && fic.classList.contains('m-fic-lista'));
  prueba('con la botella GRANDE de la pantalla de producto', !!t && !!t.querySelector('.m-fic-esc .m-bot-grande svg'));
  prueba('con la luz de su nivel', !!fic && /--nivel:#f87171/.test(fic.getAttribute('style') || ''));
  const caja = t && t.querySelector('fieldset.m-fic-caja');
  prueba('el número en su caja, "On hand" en el borde',
    !!caja && /On hand/.test(caja.querySelector('legend').textContent) && /0\.85/.test(caja.textContent) && /of 4 par/.test(caja.textContent));
  const pie = t && t.querySelector('.m-fic-pie');
  prueba('"Tell the team it\u2019s low" dentro de la misma tarjeta', !!pie && pie.parentElement === fic && !!pie.querySelector('.m-low-b'));
  const css = leer('styles/mobile-app.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const n = /\.m-fic-lista \.m-fic-n\s*\{([^}]*)\}/.exec(css);
  prueba('el nombre en UN renglón, con "…"', !!n && /white-space:\s*nowrap/.test(n[1]) && /text-overflow:\s*ellipsis/.test(n[1]), n && n[1]);
  prueba('un poco más grande que antes, no el póster',
    !!n && /font-size:\s*calc\(var\(--m-strong\) \* 1\.15\)/.test(n[1]) && !/m-poster/.test(n[1]), n && n[1]);
  prueba('y la regla le gana al recorte a dos renglones (va después)',
    css.indexOf('.m-res-fic .m-fic-n') > -1 && css.indexOf('.m-res-fic .m-fic-n') < css.indexOf('.m-fic-lista .m-fic-n'));
  prueba('las marcas de la etiqueta, la MISMA regla que la pantalla de producto',
    /\.m-ed \.m-bot-marcas \.cp-marca, \.m-fic-lista \.m-bot-marcas \.cp-marca\s*\{/.test(css));
  const gen = leer('styles/desk-ficha.css');
  prueba('el escritorio (Do we have) la tiene, generada', /#dkBuscar \.m-fic-lista \.m-fic-n/.test(gen));
}

grupo('la lista no pinta las 40 de golpe');
{
  // Con la botella grande, pintar todas en cada letra costaba ~230 ms
  // por letra en un teléfono lento (2026-12-09). Las primeras salen YA,
  // dentro de la misma letra; el resto llega después y, si entre tanto
  // se escribió otra cosa, se tira.
  const { w, host } = entorno();
  const inp = host.querySelector('#msInput');
  inp.value = 'blanc'; inp.oninput();
  const ya = host.querySelectorAll('#msList .m-res').length;
  prueba('en la misma letra, sólo las primeras', ya === 6, String(ya));
  prueba('y ya se pueden tocar', typeof host.querySelector('#msList .m-res').onclick === 'function');
  await esperar(30);
  const todas = host.querySelectorAll('#msList .m-res');
  prueba('después, todas', todas.length === 10, String(todas.length));
  prueba('las que llegan después también se tocan', typeof todas[9].onclick === 'function');
  prueba('sin repetir ninguna', new Set([...todas].map(t => t.dataset.i)).size === 10);

  // Otra letra antes de que llegue el resto: lo pendiente no se cuela.
  inp.value = 'blanco'; inp.oninput();
  inp.value = 'blanco 3'; inp.oninput();
  await esperar(30);
  const una = host.querySelectorAll('#msList .m-res');
  prueba('otra letra tira el resto pendiente de la anterior', una.length === 1 && /Blanco 3/.test(una[0].textContent), String(una.length));

  // El contorno y las marcas de una forma se calculan una vez.
  const V = w.BarStockBottleProfiles;
  let n = 0; const marcas = V.marcasFor;
  V.marcasFor = function () { n++; return marcas.apply(this, arguments); };
  const r = Object.assign({}, w.state.master[0], { bottleShape: 'woodford' });
  w.BarStockProductHero.siluetaGrande(r, '#fff');
  w.BarStockProductHero.siluetaGrande(Object.assign({}, r, { onHand: 2 }), '#f00');
  prueba('la botella grande calcula sus marcas una vez por forma', n === 1, String(n));
  const css = leer('styles/mobile-app.css').replace(/\/\*[\s\S]*?\*\//g, '');
  prueba('lo que no está en pantalla no se maqueta', /\.m-res-fic\s*\{\s*content-visibility:\s*auto;\s*contain-intrinsic-size:\s*auto /.test(css));
}

grupo('en la lista, nada; en la ficha, las zonas y la grafica');
{
  const { w, host } = entorno({ observador: true });
  await esperar(30);
  prueba('la tarjeta no lleva hueco', !host.querySelector('#msList .m-res .m-fic-g'));
  prueba('ni zonas', !/Closet/.test(host.querySelector('#msList').textContent));
  prueba('la lista no pide zonas', w.__zonasPedidas.length === 0, String(w.__zonasPedidas.length));
  prueba('ni semanas', w.__semanas.length === 0, String(w.__semanas.length));

  host.querySelector('#msList .m-res').click();
  await esperar(30);
  // La ficha es una pantalla desde el 2026-12-09 (F1): .m-edf.
  const hoja = w.document.querySelector('.m-edf');
  prueba('tocarla abre la ficha de ese producto', !!hoja && /Tequila Blanco 0/.test(hoja.textContent));
  prueba('la ficha pinta su grafica, como antes', w.__semanas.includes('Tequila Blanco 0') && !!hoja.querySelector('.m-fic-gb'));
  prueba('y sus zonas', /Closet/.test((hoja.querySelector('#msZonas') || {}).textContent || ''));
}

grupo('la tarjeta no va dentro de otra');
{
  // El envoltorio lleva `m-res` y con eso heredaba el fondo, el borde y
  // el relleno de la fila vieja: salía una tarjeta dentro de otra. Lo
  // vio la captura, no un test; ahora lo vigila éste.
  const css = require('fs').readFileSync(require('path').join(__dirname, '..', 'styles', 'mobile-app.css'), 'utf8');
  const m = /body\.m-shell \.m-res\.m-res-fic\s*\{([^}]*)\}/.exec(css);
  const r = m ? m[1] : '';
  prueba('hay regla que gana a body.m-shell .m-res', !!m);
  prueba('sin fondo', /background:\s*none/.test(r), r);
  prueba('sin borde', /border:\s*0/.test(r), r);
  prueba('sin relleno', /padding:\s*0/.test(r), r);
}

grupo('la barra de "Do we have", de cristal');
{
  // Axel, 2026-11-13, opción A: el mismo cristal de Time Machine, la
  // campana y el escáner, sólo en "Do we have" (Home) y en Buscar.
  const home = leer('src/mobile-home.js'), bus = leer('src/mobile-search.js');
  prueba('la del Home y la de Buscar llevan .m-vidrio',
    /class="m-searchbar m-vidrio[^"]*" id="mhSearch"/.test(home) && /class="m-searchbar on m-vidrio"/.test(bus));
  const css = leer('styles/mobile-app.css').replace(/\/\*[\s\S]*?\*\//g, '');
  // La MISMA regla que los botones, no una copia: si se toca el cristal,
  // cambian los dos.
  const m = /body\.m-shell #mBand \.m-ico:not\(\.m-ico-alert\),\s*body\.m-shell :is\(#mScreens, #mDock\) \.m-searchbar\.m-vidrio(?:,[^{]*)?\s*\{([^}]*)\}/.exec(css);
  prueba('comparte la regla de cristal de los botones', !!m && /backdrop-filter: blur\(10px\)/.test(m[1]));
  // Con su id, un `position` ahí le ganaba al absolute de la copia
  // acoplada y al fixed de Buscar.
  prueba('y esa regla no pone position', !!m && !/position/.test(m[1]), m && m[1]);
  prueba('acoplada o fija, sin desenfoque propio (ya está la escalera)',
    /#mDock \.m-searchbar\.m-vidrio,\s*body\.m-shell #mScreens \.m-searchbar\.m-vidrio\.m-dock-fija \{\s*-webkit-backdrop-filter: none; backdrop-filter: none;/.test(css));
  // Inventory la lleva desde el 2026-11-14 (abajo). Las demás, no.
  prueba('ninguna otra barra de búsqueda la lleva', leer('src/mobile-sales.js').indexOf('m-vidrio') < 0);
}

grupo('la fila de Inventory: cristal y un solo alto');
{
  // Axel, 2026-11-14, opción B sin las pestañas: la barra, el filtro y
  // el + de cristal (el + teñido de verde, un poco más intenso que en la
  // lámina), y los tres alineados. Medían 50, 52 y 44: la barra
  // arrastraba los 2 px de margen de .m-searchbar.on (su regla le ganaba
  // a la de Inventory), el filtro se estiraba a la fila y el + tenía 44
  // fijos.
  const inv = leer('src/mobile-inventory.js');
  prueba('la barra de Inventory lleva .m-vidrio', /class="m-searchbar on m-vidrio"/.test(inv));
  const css = leer('styles/mobile-app.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const sel = /(body\.m-shell #mBand \.m-ico:not\(\.m-ico-alert\),[^{]*)\{/.exec(css);
  prueba('el filtro y el + en la MISMA regla de cristal',
    !!sel && /\.m-adj\b/.test(sel[1]) && /#miNuevo/.test(sel[1]), sel && sel[1]);
  prueba('las pestañas de Inventory no (no se pidieron)', !!sel && !/#miSeg|\.m-seg/.test(sel[1]));
  const verde = /body\.m-shell #mScreens #miNuevo\s*\{([^}]*)\}/.exec(css);
  prueba('el + es cristal verde, no el verde sólido',
    !!verde && /background:\s*rgba\(52,\s*211,\s*153/.test(verde[1]), verde && verde[1]);
  prueba('sin desenfoque propio: detrás ya está la escalera del header',
    /#miPegado[^{]*\{\s*-webkit-backdrop-filter: none; backdrop-filter: none;/.test(css));
  const barra = /body\.m-shell #mScreens \.m-inv-bar2 \.m-searchbar\s*\{([^}]*)\}/.exec(css);
  prueba('la barra mide el alto de la fila, sin el margen de .on',
    !!barra && /height:\s*var\(--m-inv-alto\)/.test(barra[1]) && /margin-bottom:\s*0/.test(barra[1]), barra && barra[1]);
  const bot = /body\.m-shell #mScreens :is\(\.m-adj, #miNuevo\)\s*\{([^}]*)\}/.exec(css);
  prueba('el filtro y el + son cuadrados del mismo alto',
    !!bot && /width:\s*var\(--m-inv-alto\)/.test(bot[1]) && /height:\s*var\(--m-inv-alto\)/.test(bot[1]), bot && bot[1]);
  prueba('y ese alto cuelga de la escala, no es un número suelto',
    /--m-inv-alto:\s*calc\(var\(--m-strong\)/.test(css));

  // Axel, 2026-12-25, dos capturas: "la barra y botón de filtro en orders
  // debería ser como en inventory". El alto, el ancho y el cristal
  // colgaban de #miAdj, y el de Orders › Sent (#mhAdj) se encogía hasta
  // su icono: una pastilla de un tercio de la barra.
  prueba('nada del filtro cuelga del id de Inventory: vale para el de Orders', !/#miAdj/.test(css));
  prueba('ni el de Orders lleva reglas suyas', !/#mhAdj/.test(css));
  prueba('en Orders tampoco lleva desenfoque propio (también va pegada)',
    /:is\(#miPegado, \.m-inv-bar2\) :is\(\.m-searchbar\.m-vidrio, \.m-adj, #miNuevo\) \{\s*-webkit-backdrop-filter: none; backdrop-filter: none;/.test(css));
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
})();
