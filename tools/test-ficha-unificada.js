#!/usr/bin/env node
/*
 * ── El mismo producto, la misma cabecera ────────────────────────────
 *
 * Buscar "Tito's" desde Home y abrirlo desde Inventory enseñaban dos
 * cosas distintas del mismo producto: una con silueta, número grande y
 * color de estado, la otra con dos renglones de texto gris. Dos
 * pantallas que aprender para la misma pregunta.
 *
 * Ahora las dos piden la cabecera a `src/product-hero.js`. Lo que NO
 * cambia es el tipo: Inventory sigue siendo una hoja que sube desde
 * abajo, porque el "Save and next" es lo que convierte 118
 * correcciones en una sesión y una pantalla completa por artículo se
 * lo cargaría.
 *
 * Lo que se protege:
 *
 *   1. Las dos pintan la MISMA cabecera, del mismo módulo.
 *   2. Inventory sigue siendo hoja, con todos sus controles.
 *   3. El on hand sigue sin poder tocarse desde ahí.
 *   4. La silueta mide contra el PAR, no contra la botella abierta.
 *   5. Ninguna de las dos vuelve a tener su propia copia.
 *
 *   node tools/test-ficha-unificada.js
 */

const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');

try { require.resolve('jsdom'); }
catch (e) {
  console.error('\nFalta jsdom. Una vez:\n\n  npm install\n\nY despues:  npm test\n');
  process.exit(2);
}
const { JSDOM } = require('jsdom');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

const TITOS = {
  item: "Tito's Vodka", code: '2153', vendor: 'LOOP', category: 'Vodka',
  onHand: 7.3, suggested: 18, value: 27.99, bottleSizeMl: 750,
  bottleShape: '', itemNorm: "tito's vodka", toOrder: 11
};
const OTRO = {
  item: 'Absolut Citron', code: '2154', vendor: 'LOOP', category: 'Vodka',
  onHand: 0, suggested: 6, value: 19.5, bottleSizeMl: 750,
  itemNorm: 'absolut citron', toOrder: 6
};

function base() {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/' });
  const w = dom.window;
  global.window = w; global.document = w.document;
  w.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  w.state = { master: [TITOS, OTRO].map(r => Object.assign({}, r)) };
  w.normalizeName = (s) => String(s || '').trim().toLowerCase();
  w.getVendorsForFilter = () => ['ALL', 'LOOP'];
  w.getVendorsWithUnknown = () => ['LOOP', 'BREAKTHRU', 'UNKNOWN'];
  w.parAdjustments = new Map();
  w.BarStockToast = { show() {} };
  w.scrollTo = () => {};

  // Los dos módulos DE VERDAD. Con un stub de product-hero esta prueba
  // no probaría nada: es justo la pieza que se comparte.
  new Function(fs.readFileSync(path.join(RAIZ, 'src/bottle-profiles.js'), 'utf8'))();
  new Function(fs.readFileSync(path.join(RAIZ, 'src/product-hero.js'), 'utf8'))();
  return w;
}

// La ficha de búsqueda (desde Home).
function fichaBusqueda() {
  const w = base();
  let def = null;
  w.BarStockMobile = { register(d) { def = d; }, ir() {}, refrescarBadges() {} };
  new Function(fs.readFileSync(path.join(RAIZ, 'src/mobile-search.js'), 'utf8'))();
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));

  const host = w.document.createElement('div');
  host.className = 'm-screen on'; host.dataset.screen = 'search';
  w.document.body.appendChild(host);
  def.mount(host);
  def.abrir ? def.abrir("Tito's Vodka") : null;

  // Si no hay atajo, se teclea y se pulsa el resultado.
  if (!w.document.querySelector('.m-fic')) {
    const inp = host.querySelector('#msQ') || host.querySelector('input');
    inp.value = "Tito"; inp.oninput && inp.oninput();
    const b = host.querySelector('[data-i]');
    if (b) b.onclick();
  }
  // La ficha de busqueda es ahora una HOJA y vive en <body>, igual que
  // la de Inventory. Era lo ultimo que las hacia distintas.
  // La de la pantalla de la ficha (F1, 2026-12-09): la lista de detrás
  // también tiene sus tarjetas (L1).
  return { w, host, def, fic: w.document.querySelector('.m-edf .m-fic') };
}

// La hoja de Inventory.
function hojaInventario() {
  const w = base();
  w.__guardados = [];
  w.bsSaveItemFields = async (idx, campos) => {
    w.__guardados.push({ idx, campos });
    Object.assign(w.state.master[idx], campos); return true;
  };
  let def = null;
  w.BarStockMobile = { register(d) { def = d; }, ir() {}, refrescarBadges() {} };
  new Function(fs.readFileSync(path.join(RAIZ, 'src/mobile-inventory.js'), 'utf8'))();
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));

  const host = w.document.createElement('div');
  host.className = 'm-screen on'; host.dataset.screen = 'inventory';
  w.document.body.appendChild(host);
  def.mount(host);

  // Arranca en "needs fixing" y Tito's está completo, así que no sale.
  host.querySelector('[data-s="todo"]').click();

  const fila = Array.from(host.querySelectorAll('[data-i]'))
    .find(b => /Tito/.test(b.textContent));
  fila.onclick();
  const h = w.document.querySelector('.m-ed');
  return { w, host, hoja: h, fic: h.querySelector('.m-fic') };
}

(() => {

grupo('las dos pantallas pintan la misma cabecera');
{
  const a = fichaBusqueda();
  const b = hojaInventario();
  prueba('la de búsqueda la tiene', !!a.fic);
  prueba('la hoja de Inventory también', !!b.fic);

  for (const [n, c] of [['búsqueda', a.fic], ['Inventory', b.fic]]) {
    prueba(n + ': dibuja la silueta', !!c.querySelector('.m-bot svg'));
    prueba(n + ': el número grande es el on hand',
      c.querySelector('.m-fic-big b').textContent.trim() === '7.3',
      c.querySelector('.m-fic-big b').textContent);
    prueba(n + ': y va contra el par',
      /of 18/.test(c.querySelector('.m-fic-big span').textContent),
      c.querySelector('.m-fic-big span').textContent);
    prueba(n + ': el nombre entero', /Tito/.test(c.querySelector('.m-fic-n').textContent));
  }

  // El color del estado tiene que salir igual en las dos, o el mismo
  // producto se vería sano en una pantalla y en apuros en la otra.
  const col = (c) => c.querySelector('.m-fic-big b').getAttribute('style');
  prueba('mismo color de estado en las dos', col(a.fic) === col(b.fic),
    col(a.fic) + ' vs ' + col(b.fic));
  // Sólo el tono (m-fic-bien / -ojo / -mal): la tarjeta de la lista
  // lleva además "Running low" abajo (m-fic-conpie), y la ficha no.
  const tonoDe = (c) => Array.from(c.classList).filter(k => /^m-fic-(bien|ojo|mal)$/.test(k)).join(' ');
  prueba('y la misma clase de tono', !!tonoDe(a.fic) && tonoDe(a.fic) === tonoDe(b.fic),
    a.fic.className + ' vs ' + b.fic.className);
}

grupo('la de búsqueda es una PANTALLA, como la de Inventory (F1)');
{
  // Fue una hoja desde abajo (al volver no se perdían los resultados).
  // Desde el 2026-12-09 (Axel, lámina "Do we have · the detail", F1) es
  // la pantalla de producto de Inventory: fija encima de la lista, que
  // sigue detrás tal cual, y el atrás vuelve a ella.
  const a = fichaBusqueda();
  const ed = a.host.querySelector(':scope > .m-ed.m-edf');
  prueba('es pantalla (.m-ed), dentro de Buscar', !!ed);
  prueba('sin hoja ni asa', !a.w.document.querySelector('#mSheet') && !a.w.document.querySelector('.m-sheet-grip'));
  prueba('con la botella grande de la pantalla de producto', !!ed && !!ed.querySelector('.m-ed-hero .m-fic-grande .m-bot-grande svg'));
  prueba('cada bloque en su caja con el rótulo en el borde',
    !!ed && ['Where it is', 'This product'].every(t => [...ed.querySelectorAll('fieldset.m-ed-caja > legend')].some(l => l.textContent === t)));
  prueba('Received y Add to order abajo, donde Delete y Save',
    !!ed && !!ed.querySelector('.m-ed-acts #msRecv') && !!ed.querySelector('.m-ed-acts #msAdd'));

  // Los resultados siguen detrás: no se navegó a ningún sitio.
  prueba('los resultados siguen ahí', !!a.host.querySelector('[data-i]'));
  prueba('y no hay chevron propio', !a.w.document.querySelector('#msBack'));

  prueba('el atrás la cierra', a.def.atras(a.host, true) === true && !a.host.querySelector('.m-ed'));
  prueba('y los resultados siguen enteros', !!a.host.querySelector('[data-i]'));
  prueba('cerrada, el atrás ya no tiene nada que cerrar', a.def.atras(a.host, false) === false);

  // Lo que escondían los permisos en la hoja lo esconden en la pantalla.
  const css = fs.readFileSync(path.join(RAIZ, 'styles/mobile-app.css'), 'utf8');
  prueba('sin "Make and send orders", sin Received ni Add to order', /html\.bs-sin-ordenes #mScreens \.m-edf \.m-ed-acts,/.test(css));
  prueba('sin "Edit products", sin aplicar el par de Pour·IQ', /html\.bs-sin-editar_productos #mScreens \.m-edf #msIQ,/.test(css));
  prueba('Add to order en el cristal azul de Save', /#miSave, #msAdd, #lhSync\)\s*,\s*body\.m-shell #mTabs \.m-tab\.on \{\s*color: #f0f9ff/.test(css));
}

grupo('un cambio en tiempo real repinta la ficha SIN desmontarla');
{
  // Se volvía a montar desde cero: quien leía abajo saltaba arriba, y el
  // teclado de "cuántas hay" (#mSheet) se cerraba a media escritura.
  const a = fichaBusqueda();
  const w = a.w, ed = a.host.querySelector(':scope > .m-ed');
  let abiertos = 0;
  w.BarStockCheckShelf = { abrir: () => { abiertos++; }, lapiz: (r, i) => '<button type="button" data-check="' + i + '"></button>', linea: () => '' };
  ed.scrollTop = 300;
  const teclado = w.document.createElement('div'); teclado.id = 'mSheet';
  w.document.body.appendChild(teclado);
  // La recarga cambia los objetos del maestro y su orden.
  const tito = w.state.master.find(r => /Tito/.test(r.item));
  w.state.master = [{ item: 'Aaa Nuevo', vendor: 'LOOP', onHand: 1, suggested: 2 }]
    .concat(w.state.master.map(r => Object.assign({}, r, r === tito ? { onHand: 9 } : {})));
  a.def.refrescar(a.host);
  const ed2 = a.host.querySelector(':scope > .m-ed');
  prueba('es la MISMA pantalla, no una nueva', ed2 === ed);
  prueba('lo rodado se conserva', ed.scrollTop === 300, String(ed.scrollTop));
  prueba('el teclado abierto encima sigue ahí', w.document.getElementById('mSheet') === teclado);
  prueba('sigue siendo el mismo producto, aunque cambió de sitio en el maestro',
    /Tito/.test(ed.querySelector('.m-fic-n').textContent) && ed.querySelector('.m-fic-big b').textContent.trim() === '9',
    ed.querySelector('.m-fic-n').textContent + ' ' + ed.querySelector('.m-fic-big b').textContent);
  a.def.refrescar(a.host);
  ed.querySelector('[data-check]').click();
  prueba('el lápiz abre el teclado UNA vez tras varios repintados', abiertos === 1, String(abiertos));

  // Lo borraron en otro teléfono: de vuelta a la lista, sin pantalla vacía.
  w.state.master = w.state.master.filter(r => !/Tito/.test(r.item));
  a.def.refrescar(a.host);
  prueba('si el producto ya no existe, vuelve a la lista', !a.host.querySelector(':scope > .m-ed'));
}

grupo('pero sólo Inventory lleva el código, que es lo que casa facturas');
{
  const a = fichaBusqueda();
  const b = hojaInventario();
  prueba('la hoja lo enseña', /2153/.test(b.fic.querySelector('.m-fic-s').textContent),
    b.fic.querySelector('.m-fic-s').textContent);
  prueba('y la ficha de búsqueda no', !/2153/.test(a.fic.querySelector('.m-fic-s').textContent),
    a.fic.querySelector('.m-fic-s').textContent);
}

grupo('Inventory edita en una pantalla, con todo a la vista');
{
  // Era una hoja que subía desde abajo y se hizo larga; desde el
  // 2026-11-13 es una pantalla (Axel: "debe ser pantalla en lugar de
  // tarjeta… que todo entre en la pantalla"), con la misma cabecera.
  const { w, hoja } = hojaInventario();
  prueba('es pantalla, no hoja', !!hoja && !hoja.querySelector('.m-sheet-box') && !hoja.querySelector('.m-sheet-grip'));
  prueba('proveedor (una fila que abre la lista)', !!hoja.querySelector('#miVendBtn'));
  prueba('par', !!hoja.querySelector('#miPar'));
  prueba('precio', !!hoja.querySelector('#miVal'));
  prueba('guardar y borrar, en la misma línea', !!hoja.querySelector('.m-ed-acts #miSave') && !!hoja.querySelector('.m-ed-acts #miDel'));
  prueba('sin "guardar y siguiente" (Axel: no es necesario)', !hoja.querySelector('#miNext'));

  // La regla de siempre: el on hand viene del escáner y de recibir
  // mercancía. Si una pantalla de edición lo toca, deja de poder
  // rastrearse de dónde salió cada número. (Nombre y código salen al
  // tocar Rename; ver test-editar-articulo.)
  const ids = Array.from(hoja.querySelectorAll('input')).map(i => i.id).sort();
  prueba('y el on hand NO se puede editar', ids.join('|') === 'miPar|miVal', ids.join('|'));

  hoja.querySelector('#miPar').value = '21';
  hoja.querySelector('#miSave').click();
  prueba('guardar sigue guardando', w.__guardados.length === 1,
    JSON.stringify(w.__guardados));
}

grupo('la silueta mide contra el par, no contra la botella abierta');
{
  // 7.3 de 18 es menos de la mitad. Si midiera la parte decimal —0.3—
  // el recorte caería casi abajo del todo y el medidor mentiría.
  // La botella chica es la de la tarjeta de siempre (la ficha del
  // escritorio); el teléfono ya pinta la grande en la lista y la ficha.
  const { w: w0 } = fichaBusqueda();
  const t0 = w0.document.createElement('div');
  t0.innerHTML = w0.BarStockProductHero.html(w0.state.master.find(r => /Tito/.test(r.item)));
  const y = Number(t0.querySelector('clipPath rect').getAttribute('y'));
  prueba('el recorte cae en la mitad de arriba', y > 116 * 0.4 && y < 116 * 0.75, 'y=' + y);

  // La botella GRANDE de la pantalla de editar (2026-12-09) es el MISMO
  // medidor: el par llega a la línea de llena y el on hand marca el
  // nivel, lineal. 7.3 de 18 → 0.41 de la línea de llena, no 0.3 (la
  // parte decimal, que sería "la botella abierta").
  const { w, fic: g } = hojaInventario();
  const svg = g.querySelector('.m-bot-grande svg');
  const [, , W, H] = svg.getAttribute('viewBox').split(' ').map(Number);
  const liq = Number(svg.querySelector('g[clip-path] rect').getAttribute('y'));
  const V = w.BarStockBottleProfiles;
  const key = V.forSize(w.state.master.find(r => /Tito/.test(r.item)).bottleShape, 750);
  const { usable, base } = V.boxFor(key, W, H, 6);
  const nivel = (base - liq) / usable / V.get(key).yFull;
  prueba('la grande también: el nivel es on hand / par de la línea de llena', Math.abs(nivel - 7.3 / 18) < 0.02, 'nivel=' + nivel.toFixed(3));
}

grupo('y ninguna de las dos guarda su propia copia');
{
  const search = fs.readFileSync(path.join(RAIZ, 'src/mobile-search.js'), 'utf8');
  const inv    = fs.readFileSync(path.join(RAIZ, 'src/mobile-inventory.js'), 'utf8');
  const hero   = fs.readFileSync(path.join(RAIZ, 'src/product-hero.js'), 'utf8');

  // La silueta es el trozo gordo y no se duplica en ningún cliente.
  prueba('la silueta vive sólo en product-hero',
    /V\.pathFor/.test(hero) && !/V\.pathFor/.test(search) && !/V\.pathFor/.test(inv));

  // Las dos pantallas PIDEN la cabecera al módulo.
  prueba('búsqueda se la pide al módulo', /BarStockProductHero/.test(search));
  prueba('Inventory también', /BarStockProductHero/.test(inv));

  // Cada una tiene respaldo por si el archivo no carga, y tiene que
  // ser eso: un respaldo detrás de una comprobación, no el camino
  // normal. `tono()` lo llama cada fila de la lista de búsqueda, así
  // que sin respaldo un fallo de carga tira la pantalla entera.
  prueba('y el respaldo va detrás de comprobar que el módulo está',
    /if \(H && H\.tono\)/.test(search) && /if \(H && H\.html\)/.test(search) &&
    /if \(H && H\.html\)/.test(inv));

  // Y se carga antes que sus dos clientes, o la primera ficha del día
  // se cae al respaldo de texto.
  const html = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
  const pos = (f) => html.indexOf(f);
  prueba('product-hero carga antes que mobile-search',
    pos('src/product-hero.js') < pos('src/mobile-search.js'));
  prueba('y antes que mobile-inventory',
    pos('src/product-hero.js') < pos('src/mobile-inventory.js'));
  prueba('y después de bottle-profiles, que es quien dibuja',
    pos('src/bottle-profiles.js') < pos('src/product-hero.js'));
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') +
            '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);

})();
