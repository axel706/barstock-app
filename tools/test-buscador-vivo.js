#!/usr/bin/env node
/**
 * El "Do we have…" del Home que se escribe solo (src/buscador-vivo.js,
 * Axel 2026-12-20, lámina "Home search · brighter and animated": B,
 * nombres de botella, cada 6 s, "que no vayan a ser nada más 5 o 10").
 *
 * Sin jsdom a propósito: el módulo sólo toca unas pocas cosas del DOM y
 * aquí van imitadas, así que la prueba corre en cualquier máquina.
 *
 *   node tools/test-buscador-vivo.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const RAIZ = path.join(__dirname, '..');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

// ── Un DOM mínimo: lo que el módulo usa y nada más ───────────────────
function clases() {
  const s = new Set();
  return { add: (...a) => a.forEach(x => s.add(x)), remove: (...a) => a.forEach(x => s.delete(x)),
    contains: x => s.has(x), toggle: (x, f) => { const v = f === undefined ? !s.has(x) : !!f; v ? s.add(x) : s.delete(x); return v; } };
}
function texto(d) { return { nodeType: 3, data: d }; }
function el(cls) {
  const e = { kids: [], classList: clases(), className: '', nextElementSibling: null,
    get firstChild() { return this.kids[0] || null; },
    appendChild(k) { this.kids.push(k); return k; },
    get textContent() { return this.kids.map(k => k.nodeType === 3 ? k.data : k.textContent).join(''); },
    set textContent(v) { this.kids = v === '' ? [] : [texto(v)]; },
    querySelector(sel) { return this.kids.find(k => k.nodeType !== 3 && k.className === sel.slice(1)) || null; }
  };
  (cls || '').split(' ').filter(Boolean).forEach(c => e.classList.add(c));
  return e;
}
function barra() {
  const t = el('m-sb-t m-sb-vivo'); t.textContent = 'Do we have…';
  const c = el('m-sb-car'); t.nextElementSibling = c;
  return t;
}

let reducir = false;
const barras = [barra(), barra()];            // la del Home y la copia de band-dock
const home = el('m-screen'); home.classList.add('on');
home.querySelector = (s) => s === '.m-sb-vivo' ? barras[0] : null;
const document = {
  hidden: false,
  createTextNode: texto,
  createElement: () => el(''),
  addEventListener() {},
  querySelector: (s) => s === '.m-screen[data-screen="home"]' ? home : null,
  querySelectorAll: (s) => s === '.m-sb-vivo' ? barras : []
};
const timers = [];
const win = { state: { master: [] } };
const ctx = {
  window: win, document,
  matchMedia: () => ({ matches: reducir }),
  setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
  clearTimeout: () => {},
  Math, Date, Set, String
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(RAIZ, 'src/buscador-vivo.js'), 'utf8'), ctx);
const V = win.BarStockBuscadorVivo;
// Corre el reloj: cada vuelta toma el último setTimeout pedido.
function correr(n) {
  for (let i = 0; i < n; i++) {
    const t = timers.pop(); timers.length = 0;
    if (!t) return false;
    t.fn();
  }
  return true;
}
const leido = (b) => b.textContent;

grupo('1. los nombres: todo el inventario, sin repetir hasta acabarlo');
{
  const items = [];
  for (let i = 0; i < 40; i++) items.push({ item: 'Bottle ' + i });
  items.push({ item: 'bottle 3' }, { item: '  ' }, { item: null }, { item: 'Tito\u2019s   Handmade' });
  win.state.master = items;
  const vistos = new Set();
  for (let i = 0; i < 41; i++) vistos.add(V._siguiente());
  prueba('41 distintos seguidos (40 + Tito’s; sin el duplicado ni los vacíos)', vistos.size === 41, String(vistos.size));
  prueba('los espacios de más, fuera', vistos.has('Tito\u2019s Handmade?'));
  const otra = V._siguiente();
  prueba('acabada la baraja, empieza otra', typeof otra === 'string' && otra.length > 0);
  win.state.master = [{ item: 'Solo' }];
  prueba('otra locación (otro inventario): otra baraja', V._siguiente() === 'Solo?');
}

grupo('2. un nombre largo se corta en palabra, y sigue siendo una pregunta');
{
  prueba('corto: con "?"', V._corto('Aperol') === 'Aperol?');
  const c = V._corto('Casamigos Reposado Tequila Limited Edition');
  prueba('largo: hasta la palabra que cabe', c === 'Casamigos Reposado?', c);
  prueba('sin acabar en "du" ni en "&"', V._corto('Cabernet Sauvignon Clos du Val The District') === 'Cabernet Sauvignon Clos?', V._corto('Cabernet Sauvignon Clos du Val The District'));
}

grupo('3. al abrir: se escribe "Do we have", luego una botella, en las dos barras');
{
  win.state.master = [{ item: 'Aperol' }];
  V.mirar();
  correr(10);
  prueba('"Do we have" escrito', leido(barras[0]).startsWith('Do we have'), leido(barras[0]));
  correr(8);
  prueba('la botella entera', leido(barras[0]) === 'Do we have Aperol?', leido(barras[0]));
  prueba('la copia acoplada dice lo mismo', leido(barras[1]) === leido(barras[0]));
  prueba('el cursor se ve', barras[0].nextElementSibling.classList.contains('on'));
  // Un repintado del Home trae "Do we have…": se pone al día al momento.
  barras[0].textContent = 'Do we have…';
  correr(1);
  prueba('tras repintar el Home, vuelve el nombre', leido(barras[0]) === 'Do we have Aperol?', leido(barras[0]));
}

grupo('4. el ciclo dura unos 6 s');
{
  win.state.master = [{ item: 'Casamigos Blanco' }];
  V.parar(); V._st.fase = 'hueco'; timers.length = 0;
  V.mirar();
  let ms = 0, vueltas = 0, visto = false;
  const t0 = Date.now();
  const realNow = Date.now;
  let reloj = t0;
  Date.now = () => reloj;
  while (vueltas < 400) {
    const t = timers.pop(); timers.length = 0;
    if (!t) break;
    ms += t.ms; reloj += t.ms; vueltas++;
    t.fn();
    if (V._st.fase === 'quieto') visto = true;
    if (visto && V._st.fase === 'escribe' && V._st.n === 0) break;
  }
  Date.now = realNow;
  prueba('una vuelta entre 5.5 y 7 s', ms >= 5500 && ms <= 7000, ms + ' ms');
}

grupo('4b. las preguntas rotan con las botellas');
{
  // Axel, 2026-12-30: "todas las posibles deben rotar ahora en ese campo,
  // no solo Do we have n producto".
  win.state.master = [{ item: 'Aperol' }, { item: 'Campari' }, { item: 'Cynar' }];
  const pedidas = [], quiere = ['What sells the most?', 'How much is Campari?', 'Friday vs Saturday?'];
  let k = 0;
  win.BarStockMobilePreguntasMuestras = { ejemplo: (cabe) => { pedidas.push(cabe('x'.repeat(30)) && !cabe('x'.repeat(60))); const s = quiere[k++ % 3]; const i = s.indexOf(' '); return { pre: s.slice(0, i), resto: s.slice(i + 1) }; } };
  V.parar(); V._st.fase = 'hueco'; timers.length = 0; V._st.reloj = null; V.mirar();
  const dichas = [];
  for (let i = 0; i < 9000 && dichas.length < 8; i++) {
    const t = timers.pop(); timers.length = 0; if (!t) break;
    if (V._st.fase === 'quieto') { if (dichas[dichas.length - 1] !== leido(barras[0])) dichas.push(leido(barras[0])); V._st.hasta = 0; }
    t.fn();
  }
  const bot = dichas.filter(x => /^Do we have/.test(x)).length;
  prueba('de cada cuatro, tres preguntas y una botella', dichas.length === 8 && bot === 2, dichas.join(' | '));
  prueba('escritas enteras', quiere.every(q => dichas.includes(q)), dichas.join(' | '));
  prueba('y le dice cuánto cabe', pedidas.length > 0 && pedidas.every(Boolean));
  win.BarStockMobilePreguntasMuestras = { ejemplo: () => null };
  V.parar(); V._st.fase = 'hueco'; timers.length = 0; V._st.reloj = null; V.mirar(); correr(1);
  prueba('sin ninguna que valga, una botella', /^Do we have/.test(leido(barras[0])), leido(barras[0]));
  delete win.BarStockMobilePreguntasMuestras;
}

grupo('5. se para fuera del Home y con la app escondida');
{
  home.classList.remove('on');
  timers.length = 0;
  V._paso();
  prueba('fuera del Home: no pide más reloj', timers.length === 0);
  home.classList.add('on');
  document.hidden = true;
  V.mirar();
  prueba('app escondida: mirar() no arranca', timers.length === 0);
  document.hidden = false;
}

grupo('6. con "Reducir movimiento", quieta');
{
  reducir = true;
  V.parar(); V._st.reloj = null; timers.length = 0;
  V.mirar();
  prueba('dice "Do we have…"', leido(barras[0]) === 'Do we have…' && leido(barras[1]) === 'Do we have…');
  prueba('sin cursor', !barras[0].nextElementSibling.classList.contains('on'));
  prueba('sin reloj', timers.length === 0);
  reducir = false;
}

grupo('7. en el Home, en la hoja y en el index');
{
  const home = fs.readFileSync(path.join(RAIZ, 'src/mobile-home.js'), 'utf8');
  prueba('la barra del Home lleva .m-sb-home y el texto .m-sb-vivo',
    /class="m-searchbar m-vidrio m-sb-home" id="mhSearch"/.test(home) && /m-sb-t m-sb-vivo/.test(home));
  prueba('con su nombre accesible fijo', /id="mhSearch" aria-label="Search products"/.test(home));
  prueba('el Home lo despierta al mostrarse', /show\(host\) \{[^}]*vivo\(\)/.test(home));
  const css = fs.readFileSync(path.join(RAIZ, 'styles/mobile-app.css'), 'utf8');
  prueba('píldora en el Home, su copia acoplada, Buscar, Inventory y Orders (Axel, 2026-12-29 y 30)',
    /#mScreens :is\(\.m-sb-home, \.m-screen\[data-screen="search"\] \.m-searchbar, \.m-inv-bar2 \.m-searchbar\) \{ border-radius: 999px !important; \}/.test(css) &&
    /#mDock \.m-dock-barra \{[^}]*border-radius: 999px !important/.test(css));
  prueba('y el filtro de al lado, redondo como el +', /\.m-adj \{ border-radius: 50% !important; \}/.test(css));
  prueba('el brillo B, sólo en la del Home', /\.m-searchbar\.m-vidrio\.m-sb-home \{/.test(css));
  prueba('el cursor se apaga con reducir movimiento', /prefers-reduced-motion: reduce\) \{ \.m-sb-car/.test(css));
  const idx = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
  const i = idx.indexOf('src/buscador-vivo.js'), j = idx.indexOf('src/mobile-home.js');
  prueba('buscador-vivo.js se carga antes que mobile-home.js', i > 0 && i < j);
}

console.log('\n' + ok + ' ok, ' + mal + ' mal');
process.exit(mal ? 1 : 0);
