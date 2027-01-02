#!/usr/bin/env node
/**
 * HouStock, el otro lado de la app (src/lado.js, src/mobile-houstock.js;
 * Axel, 2027-01-01).
 *
 *   1. Quién tiene los dos lados, y que uno solo se vea al bar.
 *   2. Quien nunca cambió no nota nada: la tarjeta de Groceries sigue en el
 *      Home del bar y sus pantallas no cambian de lado.
 *   3. Estrenado: la tarjeta se muda, y lo del bar devuelve al bar.
 *   4. El armazón pregunta, y sin lado.js funciona como antes.
 *   5. Aquí no se lee ni se escribe ninguna tabla.
 *   6. El gesto: no depende de una regla de iOS, y hay otra puerta en More.
 *
 *   node tools/test-houstock.js        (sin jsdom: no lo necesita)
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

// Las pantallas como las registran sus archivos.
const PANT = new Map([['home', {}], ['orders', {}], ['inventory', {}], ['more', { lado: 'ambos' }], ['settings', { lado: 'ambos' }],
  ['hou-home', { lado: 'house' }], ['groceries', { lado: 'house' }], ['groceries-list', { lado: 'house' }]]);
function entorno(o) {
  o = Object.assign({ hay: true, encendido: true, guardado: {}, lugar: 'fondo', invitado: false }, o);
  const M = new Map(Object.entries(o.guardado));
  const w = { console, localStorage: { getItem: k => (M.has(k) ? M.get(k) : null), setItem: (k, v) => M.set(k, String(v)) } };
  w.window = w;
  w.BarStockGroceries = { estado: () => ({ hay: o.hay, encendido: o.encendido }), lugar: () => o.lugar };
  w.BarStockGuest = { activo: () => o.invitado };
  vm.createContext(w);
  vm.runInContext(leer('src/lado.js'), w);
  return { L: w.BarStockLado, M, o };
}
const CASA = { bs_lado: 'house', bs_lado_estreno: '1' };

grupo('1 · quién tiene los dos lados');
{
  prueba('con Groceries encendido, los dos', entorno().L.hay());
  prueba('apagado en la locación, sólo el bar', !entorno({ encendido: false }).L.hay());
  prueba('sin las tablas, sólo el bar', !entorno({ hay: false }).L.hay());
  prueba('el bartender invitado, sólo el bar', !entorno({ invitado: true }).L.hay());
  const a = entorno({ encendido: false, guardado: CASA }).L;
  prueba('guardado en HouStock pero aquí no lo hay: se ve el bar', a.actual() === 'bar' && a.destino('home', PANT) === 'home');
  prueba('pedir su Home sin tenerlo lleva al del bar', a.destino('hou-home', PANT) === 'home');
  prueba('y no se olvida para la locación que sí lo tiene', a.guardado() === 'house');
  prueba('se abre en el último lado que se usó', entorno({ guardado: CASA }).L.destino('home', PANT) === 'hou-home');
  prueba('la primera vez, en el bar', entorno().L.destino('home', PANT) === 'home');
  prueba('si su Home aún no se registró, el del bar', entorno({ guardado: CASA }).L.destino('home', new Map([['home', {}]])) === 'home');
}

grupo('2 · quien nunca cambió no nota nada');
{
  const { L, M } = entorno();
  prueba('la tarjeta de Groceries sigue en el Home del bar', L.enElBar({ contado: true }) === true);
  prueba('sin tarjeta, nada', L.enElBar(null) === false);
  prueba('tocarla no cambia de lado', L.destino('groceries', PANT) === 'groceries' && L.actual() === 'bar');
  prueba('ni sus pantallas de dentro', L.destino('groceries-list', PANT) === 'groceries-list' && L.actual() === 'bar');
  prueba('y no apunta nada en el teléfono', M.size === 0);
  prueba('un invitado conserva su tarjeta', entorno({ invitado: true, guardado: CASA }).L.enElBar({}) === true);
}

grupo('3 · ya estrenado');
{
  const { L, o } = entorno(), oido = [];
  L.alCambiar(l => oido.push(l));
  L.fijar('house');
  prueba('cambiar avisa y queda', oido.join() === 'house' && L.actual() === 'house' && L.estrenado());
  prueba('la tarjeta se muda', L.enElBar({ contado: true }) === false);
  o.lugar = 'segunda';
  prueba('menos el domingo sin contar: ahí recuerda', L.enElBar({ contado: false }) === true);
  o.lugar = 'fondo';
  prueba('y un conteo abierto o en pausa se queda a la vista', L.enElBar({ contado: false, abierto: true }) === true && L.enElBar({ contado: false }) === false);
  prueba('la tarjeta dice si hay uno abierto', /abierto: !!r/.test(leer('src/mobile-groceries-count.js')));
  o.lugar = 'segunda';
  L.destino('orders', PANT);
  prueba('un aviso que abre Orders devuelve al bar', L.actual() === 'bar' && oido.join() === 'house,bar');
  L.destino('groceries', PANT);
  prueba('y la tarjeta del domingo entra en HouStock', L.actual() === 'house');
  L.destino('more', PANT); L.destino('settings', PANT);
  prueba('More y Settings son de los dos', L.actual() === 'house');
  const n = oido.length; L.fijar('house');
  prueba('fijar el mismo no avisa', oido.length === n);
}

grupo('4 · el armazón');
{
  const S = leer('src/mobile-shell.js'), X = leer('index.html'), T = leer('src/mobile-tabs.js');
  prueba('sin lado.js, como antes', /const enHou = \(\) => \{ const L = window\.BarStockLado; return !!L && /.test(S) && /if \(window\.BarStockLado\) id = window\.BarStockLado\.destino\(id, _pant\)/.test(S));
  prueba('en el escritorio no interviene', S.indexOf('D.desdeMovil(id)') < S.indexOf('BarStockLado.destino'));
  prueba('fuera de HouStock, las pestañas de siempre', /hou \? p\.hou && \(!p\.hou\.si \|\| p\.hou\.si\(\)\) : p\.tab/.test(S));
  const en = f => X.indexOf('src="src/' + f + '.js');
  prueba('lado antes que el armazón; HouStock tras Groceries y antes que el Home', en('lado') > 0 && en('lado') < en('mobile-shell') && en('mobile-groceries-use') < en('mobile-houstock') && en('mobile-houstock') < en('mobile-home'));
  prueba('su hoja, después de la del teléfono y las de los fondos', X.indexOf('houstock.css') > X.indexOf('fondo-liso.css') && X.indexOf('fondo-liso.css') > X.indexOf('mobile-app.css'));
  for (const f of ['mobile-groceries', 'mobile-groceries-count', 'mobile-groceries-order', 'mobile-groceries-use']) prueba(f + ' es de la casa', /lado: 'house'/.test(leer('src/' + f + '.js')));
  prueba('More y Settings, de los dos', /id: 'more'.*lado: 'ambos'/.test(T) && /lado: 'ambos'/.test(leer('src/mobile-settings.js')));
  prueba('Setup del bar no se abre encima de HouStock', /BarStockLado\.actual\(\) === 'house'\) return _decidir\(true\)/.test(leer('src/mobile-alta.js')));
}

grupo('5 · ni una tabla');
{
  const todo = leer('src/lado.js') + leer('src/mobile-houstock.js');
  prueba('no habla con la nube', !/fetch\(|rest\/v1|leerTodo|pedir\('|groceries_/.test(todo));
  prueba('ni lee nada del bar', !/inventory_items|state\.master|vendor_orders|getMaster|BarStockLiveCache/.test(todo));
}

grupo('6 · el gesto y el aviso');
{
  const H = leer('src/mobile-houstock.js'), css = leer('styles/houstock.css');
  prueba('touchstart se frena: el iPhone no saca su menú', /addEventListener\('touchstart'[\s\S]{0,400}e\.preventDefault\(\)[\s\S]{0,200}passive: false/.test(H));
  prueba('y sólo encima del logo', H.indexOf('if (!r) return;') < H.indexOf('if (e.cancelable) e.preventDefault();'));
  prueba('con el título de una sección encima, no hay logo que pulsar', /opacity\) < \.6/.test(H));
  prueba('un mensaje encima del logo no lo impide', /mensaje && Number/.test(H) && /'m-band-bub'\) && !_banda\.classList\.contains\('m-con-titulo'\)/.test(H));
  prueba('mover el dedo lo suelta', /Math\.hypot\(x - _p\.x, y - _p\.y\) > MUEVE\) soltar\(\)/.test(H));
  prueba('la otra puerta, en More, nace escondida', /id="mMoreLado" hidden/.test(leer('src/mobile-tabs.js')) && /b\.hidden = !\(L\(\) && L\(\)\.dos\(\)\)/.test(H));
  // .m-item es flex: [hidden] solo no la esconde. Con dos id le gana.
  prueba('y escondida no se ve', /\n  #mScreens :is\(#mMoreLado, #mMoreUso\)\[hidden\], #mScreens #miSeg\[hidden\] \{ display: none; \}/.test(css));
  {
    const S = leer('src/mobile-groceries.js');
    prueba('Settings dice dónde está para quien lo lee', /!\(LA && LA\.hay\(\) && LA\.estrenado\(\)\) \? 'Its card is on Home/.test(S));
  }
  prueba('el aviso sale una vez', /quitarAviso\(true\)/.test(H) && /if \(_av \|\| visto\(\)/.test(H));
  // Lo que pinta el bar no puede cambiar por esta hoja.
  const reglas = css.replace(/\/\*[\s\S]*?\*\//g, '').split('}').map(r => r.split('{').slice(-2)[0].trim()).filter(r => r && !/^(@|\d|to|from)/.test(r));
  const sueltas = reglas.flatMap(r => r.split(/,(?![^(]*\))/)).map(s => s.trim()).filter(s => s && !/bs-hou|marca-hou|bs-dos-lados|\.hou-|hou-home|m-hero-hou|#mMoreLado|#mMoreUso|#soloCasa|#miSeg\[hidden\]|m-en-raiz/.test(s));
  prueba('todo cuelga de HouStock: el bar no cambia', !sueltas.length, sueltas.join(' | '));
}

grupo('6b · el logo y sus colores van juntos');
{
  // "Cambiando de barstock a houstock muestra el logo de barstock con los
  // colores de houstock" (Axel, 2027-01-01).
  const css = leer('styles/houstock.css').replace(/\/\*[\s\S]*?\*\//g, ''), H = leer('src/mobile-houstock.js'), X = leer('index.html');
  const con = css.split('}').map(r => r.split('{')).filter(p => /--bs-stock-grad\s*:/.test(p[p.length - 1])).flatMap(p => p[p.length - 2].split(',')).map(s => s.trim());
  prueba('los colores de HouStock sólo los lleva quien lo dice', con.length === 4 && con.every(s => /\.marca-hou$|\.m-day$/.test(s)), con.join(' | '));
  // La palabra y los colores, probados: de un lado al otro y de vuelta.
  const corre = (casa, antes) => {
    const clases = new Set(antes ? ['m-logo', 'marca-hou'] : ['m-logo']);
    const nodo = (cl, t) => { const e = { firstChild: { nodeValue: t }, classList: { contains: k => cl.has(k), toggle: (k, v) => { if (v) cl.add(k); else cl.delete(k); } }, cloneNode: () => nodo(new Set(cl), e.firstChild.nodeValue), replaceWith: n => { puesto = n; } }; return e; };
    const viejo = nodo(clases, antes ? 'Hou' : 'Bar');
    let puesto = null;
    const fn = /function ponerLogo\(casa\) \{[\s\S]*?\n  \}/.exec(H)[0];
    new Function('_banda', 'casa', fn + '; ponerLogo(casa);')({ querySelector: () => viejo }, casa);
    return { puesto, viejo };
  };
  const ida = corre(true, false), vuelta = corre(false, true);
  prueba('al ir, un logo nuevo que dice Hou y lleva su color', ida.puesto && ida.puesto !== ida.viejo && ida.puesto.firstChild.nodeValue === 'Hou' && ida.puesto.classList.contains('marca-hou'));
  prueba('al volver, uno que dice Bar y no lo lleva', vuelta.puesto && vuelta.puesto.firstChild.nodeValue === 'Bar' && !vuelta.puesto.classList.contains('marca-hou'));
  prueba('sin cambio de lado no se toca', !corre(true, true).puesto && !corre(false, false).puesto);
  // La cortina y la pantalla de actualizar, antes que la app.
  const fn = /window\.__bsHou = (function\(loc\)\{[\s\S]*?\n  \});/.exec(X)[1];
  const hou = (g, loc, ancho) => new Function('localStorage', 'window', 'return (' + fn + ')(' + JSON.stringify(loc) + ')')({ getItem: k => (k in g ? g[k] : null) }, { matchMedia: () => ({ matches: ancho !== false }) });
  const g = { bs_lado: 'house', 'barstock.activeLocationName': 'A', bs_groceries_A: '{"encendido":true}', bs_groceries_B: '{"encendido":false}' };
  prueba('abriendo en HouStock, su logo', hou(g) && hou(g, 'A'));
  prueba('hacia una locación sin HouStock, el de BarStock', !hou(g, 'B') && !hou(g, 'C'));
  prueba('en el bar o en el escritorio, el de BarStock', !hou(Object.assign({}, g, { bs_lado: 'bar' })) && !hou(g, 'A', false));
  prueba('la cortina y la actualización lo preguntan', /window\.__bsHou\(n\)\) \{ marca\.firstChild\.nodeValue = 'Hou'; marca\.classList\.add\('marca-hou'\)/.test(X) && /\(hou \? 'Hou' : 'Bar'\)/.test(X));
}

grupo('7 · Inventory, Orders y Counts, cada cosa en su sitio');
{
  // "Esta pantalla debe ser inventory, orders se va a orders, counts se va a
  // counts" (Axel, 2027-01-01, al probarlo en su iPhone).
  const L = leer('src/mobile-groceries.js'), C = leer('src/mobile-groceries-count.js'), O = leer('src/mobile-groceries-order.js'),
    S = leer('src/mobile-shell.js'), H = leer('src/mobile-houstock.js');
  prueba('la pestaña es la lista, y se llama Inventory', /id: 'groceries-list'[\s\S]{0,200}hou: \{ label: 'Inventory', dibujo: 'caja', orden: 20 \}/.test(L) && /\n    caja:/.test(S));
  prueba('la entrada de antes ya no es pestaña', !/hou: \{/.test(C));
  prueba('arriba van las categorías, y vacío no se rotula nada', /hou \? MC\(\)\.botones\(j => j\.g\(\)\.estado\(\)\.items\.length\)/.test(L) && /seg\.hidden = hou && B\(\)\.visibles\(\)\.length < 2 && !it\.length/.test(L));
  prueba('lo que no tiene par se filtra en el botón', /casa\(\) && \(sin \|\| _solo === 'nopar'\)/.test(L) && /data-p=/.test(L));
  prueba('el botón de arriba abre sus conteos', /if \(enHou\(\)\) \{ ir\('groceries'\); return; \}/.test(S) && /banda\('Counts', /.test(C));
  prueba('en Counts no hay filas de lista ni de órdenes', /\(hou \? '' : '<div class="m-gc-filas">'/.test(C));
  prueba('y desde ahí se elimina, como antes', /id="gcBorrar"/.test(C) && /C\(\)\.borrar\(c\.id\)/.test(C));
  prueba('Orders es raíz: sin atrás en su lista', /banda\('Orders', casa\(\) \? '' : 'Groceries', casa\(\)\)/.test(O) && /_vista === 'lista' && casa\(\)\) return false/.test(O));
  prueba('y una orden se elimina desde la suya', /id="goQuitar"/.test(O) && /O\(\)\.quitar\(o\.id\)/.test(O));
  prueba('salir de una sección quita también la marca de raíz', /remove\('m-en-seccion', 'm-con-sub', 'm-en-raiz'\)/.test(S));
  prueba('contar otra vez, en la tarjeta del Home', /btn2: 'Count again', go2: contarla/.test(H));
  prueba('lo usado, en More, sólo cuando hay algo', /u\.hidden = !con\.length/.test(H) && /id="mMoreUso" hidden/.test(leer('src/mobile-tabs.js')));
  // El bar: cada cambio va detrás de casa().
  prueba('desde el bar, la entrada sigue igual', /else banda\('Groceries', G\(\)\.estado\(\)\.loc, alHome\)/.test(C) && /: b\('todo', 'Everything', it\.length\) \+ b\('nopar', 'No par', sin\)/.test(L));
}

console.log('\n' + ok + ' bien, ' + mal + ' mal');
process.exit(mal ? 1 : 0);
