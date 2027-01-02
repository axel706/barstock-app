#!/usr/bin/env node
/**
 * El icono y el nombre de HouStock (src/icono-houstock.js; Axel, 2027-01-01:
 * "si tu cuenta fue creada para housestock tu app instalada es el de
 * HouStock"). El iPhone los lee del <head> al añadir a la pantalla de
 * inicio, casi siempre antes de entrar.
 *
 *   1. En /houstock, sin haber entrado: los de HouStock.
 *   2. Con cuenta: lo que diga la cuenta, en cualquier dirección.
 *   3. En la dirección de siempre, sin cuenta: los de BarStock.
 *   4. Lo que señala existe, y /houstock abre la misma app.
 *   5. El QR y el texto de People llevan a la dirección de cada quien.
 *
 *   node tools/test-icono-houstock.js        (sin paquetes: no los necesita)
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + d : '')); }
}
const html = leer('index.html'), head = html.slice(html.indexOf('<head>'), html.indexOf('</head>')).replace(/<!--[\s\S]*?-->/g, '');
const SEL = { 'link[rel="apple-touch-icon"]': /<link[^>]*rel="apple-touch-icon"[^>]*>/, 'link[rel="manifest"]': /<link[^>]*rel="manifest"[^>]*>/, 'link[rel="icon"]': /<link[^>]*rel="icon"[^>]*>/, 'meta[name="apple-mobile-web-app-title"]': /<meta[^>]*name="apple-mobile-web-app-title"[^>]*>/ };

// El <head> de verdad, y los tres scripts en su orden. filas: lo que abre.
function abrir(url, filas, sesion) {
  const u = new URL(url), els = {};
  for (const [s, re] of Object.entries(SEL)) {
    const a = {}; (re.exec(head) || [''])[0].replace(/([a-z-]+)="([^"]*)"/g, (m, k, v) => { a[k] = v; });
    els[s] = { a, getAttribute: k => (k in a ? a[k] : null), setAttribute: (k, v) => { a[k] = v; } };
  }
  const M = new Map(filas ? [['bs_acceso', JSON.stringify({ u: 'u1', l: filas })]] : []);
  const w = { console, URL, location: { hostname: u.hostname, pathname: u.pathname, href: url, reload() {} },
    localStorage: { getItem: k => (M.has(k) ? M.get(k) : null), setItem: (k, v) => M.set(k, v), removeItem: k => M.delete(k) },
    sessionStorage: { getItem: () => null, setItem() {} }, document: { title: 'BarStock Pro', querySelector: s => els[s] || null, documentElement: { classList: { toggle() {} } } } };
  w.window = w; w.BarStockGuest = { id: () => (sesion === false ? null : filas ? 'u1' : null), activo: () => false };
  vm.createContext(w);
  for (const f of ['src/acceso.js', 'src/icono-dev.js', 'src/icono-houstock.js']) vm.runInContext(leer(f), w);
  const q = () => ({ touch: els['link[rel="apple-touch-icon"]'].a.href, manifest: els['link[rel="manifest"]'].a.href, fav: els['link[rel="icon"]'].a.href, nombre: els['meta[name="apple-mobile-web-app-title"]'].a.content, titulo: w.document.title });
  return Object.assign(q(), { q, w });
}
const P = 'https://app.barstockpro.com', HOU = { b: false, h: true }, BAR = { b: true, h: null };
const esHou = x => /^assets\/icons\/houstock\/apple-touch-icon\.png\?v=/.test(x.touch) && x.manifest === 'manifest-houstock.json' && /houstock\/favicon/.test(x.fav) && x.nombre === 'HouStock' && x.titulo === 'HouStock Pro';
const esBar = x => /^assets\/icons\/apple-touch-icon\.png/.test(x.touch) && x.manifest === 'manifest.json' && x.nombre === 'BarStock' && x.titulo === 'BarStock Pro';

console.log('1 · antes de entrar');
for (const r of ['/houstock', '/houstock?alta=Nia&c=482913', '/HouStock']) prueba(r + ': HouStock', esHou(abrir(P + r)), JSON.stringify(abrir(P + r).q()));
for (const r of ['/', '/?alta=Nia&c=482913', '/houstock-x', '/index.html']) prueba(r + ': BarStock', esBar(abrir(P + r)));

console.log('2 · con su cuenta, mande la dirección que mande');
prueba('sólo HouStock en todas: HouStock, también en la de siempre', esHou(abrir(P + '/', [HOU, HOU])));
prueba('con BarStock en una: BarStock', esBar(abrir(P + '/', [HOU, BAR])) && esBar(abrir(P + '/houstock', [HOU, BAR])));
prueba('sólo BarStock o los dos: BarStock', esBar(abrir(P + '/houstock', [BAR])) && esBar(abrir(P + '/', [{ b: true, h: true }])));
prueba('lo de otra persona, o ya sin sesión, no cuenta', esBar(abrir(P + '/', [HOU], false)) && esHou(abrir(P + '/houstock', [BAR], false)));
{
  const a = abrir(P + '/houstock', [HOU]);
  a.w.BarStockAcceso.guardar('u1', [{ locationId: 'x', name: 'X', bar: true, house: true }]);
  prueba('si le dan BarStock, vuelve el de BarStock', esBar(a.q()), JSON.stringify(a.q()));
}

console.log('3 · en develop');
{
  const d = abrir('https://barstock-app-git-develop-x.vercel.app/houstock'), b = abrir('https://barstock-app-git-develop-x.vercel.app/');
  prueba('en /houstock, el icono de HouStock y se llama HouStock Dev', /houstock\//.test(d.touch) && d.nombre === 'HouStock Dev' && d.titulo === 'HouStock Dev', JSON.stringify(d.q()));
  prueba('en la de siempre, el plano de BarStock Dev', /icons\/dev\//.test(b.touch) && b.nombre === 'BarStock Dev');
}

console.log('4 · lo que señala existe');
{
  const m = JSON.parse(leer('manifest-houstock.json')), png = f => { const b = fs.readFileSync(path.join(RAIZ, f)); return b.readUInt32BE(16) + 'x' + b.readUInt32BE(20) + ':' + b[25]; };
  prueba('el manifest se llama HouStock y abre en /houstock', m.short_name === 'HouStock' && m.start_url === '/houstock' && m.scope === '/');
  for (const i of m.icons) prueba(i.src + ' mide ' + i.sizes, png(i.src.split('?')[0]).startsWith(i.sizes + ':'));
  // Sin transparencia (tipo 2): iOS pinta de negro lo que no lo es.
  prueba('el del iPhone, 180 y sin transparencia', png('assets/icons/houstock/apple-touch-icon.png') === '180x180:2');
  const reglas = JSON.parse(leer('vercel.json')).rewrites.filter(x => /\[Hh\]/.test(x.source));
  const cae = u => reglas.some(x => new RegExp('^' + x.source.replace(/:\w+\(/, '(') + '$').test(u));
  for (const u of ['/houstock', '/houstock/', '/HouStock', '/houStock', '/HOUSTOCK', '/Houstock/']) prueba(u + ' abre la misma app', cae(u) && reglas.every(x => x.destination === '/index.html'));
  for (const u of ['/', '/houstock/x', '/houstocks', '/sw.js', '/api/admin', '/api/houstock', '/src/houstock.js', '/src/icono-houstock.js', '/styles/houstock.css', '/assets/icons/houstock/h.svg', '/manifest-houstock.json']) prueba(u + ' no cae ahí', !cae(u));
  prueba('sin ningún redirect que pueda dar vueltas', !JSON.parse(leer('vercel.json')).redirects);
  // La barra del final se quita antes de pedir ningún archivo relativo.
  const quita = (/<script>(if \([^<]*houstock[^<]*)<\/script>/.exec(html) || [])[1] || '';
  const va = (pathname, search) => { let a = null; new Function('location', quita)({ pathname, search: search || '', hash: '', replace: x => { a = x; } }); return a; };
  prueba('/houstock/ pasa a /houstock, con lo que traiga', va('/houstock/', '?alta=Nia&c=1') === '/houstock?alta=Nia&c=1' && va('/HouStock/') === '/houstock');
  prueba('y nadie más se mueve', ['/houstock', '/', '/HouStock', '/houstock/x'].every(p => va(p) === null));
  prueba('va antes que el primer archivo', html.indexOf(quita) > 0 && html.indexOf(quita) < html.search(/(src|href)="(?!https)[a-z]/));
  prueba('index.html lo carga tras acceso.js y justo tras icono-dev.js', html.indexOf('src="src/acceso.js') > 0 && html.indexOf('src="src/acceso.js') < html.indexOf('src="src/icono-dev.js') && /icono-dev\.js[^>]*><\/script>\s*(<!--[\s\S]*?-->\s*)?<script src="src\/icono-houstock\.js/.test(html));
  // La dirección sin barra al final: lo relativo sigue saliendo de la raíz.
  prueba('desde /houstock, los archivos siguen siendo los de la raíz', new URL('src/auth.js', P + '/houstock').pathname === '/src/auth.js');
}

console.log('5 · People: el QR y lo que se copia');
{
  const s = leer('src/mobile-bartenders.js');
  const corte = (a, b) => { const i = s.indexOf(a); return s.slice(i, s.indexOf(b, i)); };
  const arma = (origen, conLados, malos) => new Function('window', '_lados', '_ladosMal', '_locs', corte('  const conCasa = ', '\n') + '\n' + corte('  const abreCasa = ', '\n') + '\n' + corte('  const abreBar = ', '\n') + '\n' +
    corte('  function ladoDe(t) {', '  function dice(') + corte('  const base = ', '  function qrDe(') + 'return { ladoDe, urlAlta, textoPin };')({ location: { origin: origen } }, conLados, !!malos, [{ id: 'wb', houstock: true }, { id: 'cr', houstock: false }]);
  const A = arma(P, true), t = (l, candado) => ({ lados: l, candado });
  prueba('sólo HouStock', A.ladoDe(t({ wb: { bar: false, house: true } })) === 'house');
  prueba('uno en cada locación: los dos', A.ladoDe(t({ wb: { bar: false, house: true }, cr: { bar: true, house: null } })) === 'ambos');
  prueba('sin elegir: lo que ya dice People', A.ladoDe(t({ wb: { bar: true, house: null } })) === 'ambos' && A.ladoDe(t({ wb: { bar: true, house: null } }, true)) === 'bar' && A.ladoDe(t({ cr: { bar: true, house: null } })) === 'bar');
  prueba('sin los switches: BarStock', arma(P, false).ladoDe(t({ wb: { bar: false, house: true } })) === 'bar');
  // Los switches no cargaron: queda lo apuntado en la cuenta.
  const M = arma(P, false, true);
  prueba('sin poder leerlos: quien sólo tiene HouStock no recibe un QR de BarStock', M.ladoDe(t({ wb: { bar: false, house: true } })) === 'house' && M.ladoDe(t({ wb: { bar: false, house: true }, cr: { bar: true, house: null } })) === 'ambos');
  prueba('y a quien sólo se le sabe BarStock no se le inventa HouStock', M.ladoDe(t({ wb: { bar: true, house: null } })) === 'bar');
  prueba('el QR de sólo HouStock abre /houstock', A.urlAlta({ nombre: 'Nia', code: '482913', lado: 'house' }) === P + '/houstock?alta=Nia&c=482913');
  const pin = l => A.textoPin({ nombre: 'Leo', pin: '123456', lado: l });
  prueba('Copy name and PIN: el de BarStock, como siempre', pin('bar') === 'BarStock · sign in as Leo with PIN 123456');
  prueba('el de HouStock, con su dirección; el de los dos, con los dos nombres', pin('house') === 'HouStock · open app.barstockpro.com/houstock and sign in as Leo with PIN 123456' && pin('ambos') === 'BarStock and HouStock · sign in as Leo with PIN 123456', pin('house'));
  for (const l of ['bar', 'ambos', undefined]) prueba('el de ' + (l || 'antes') + ', la de siempre', A.urlAlta({ nombre: 'Nia', code: '482913', lado: l }) === P + '/?alta=Nia&c=482913');
}

console.log('\n' + ok + ' ok, ' + mal + ' mal');
process.exit(mal ? 1 : 0);
