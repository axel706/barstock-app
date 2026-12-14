#!/usr/bin/env node
/*
 * ── Que al abrir no salga el fondo viejo (2026-12-14) ────────────────
 *
 * Axel: "a veces al cargar la página ... los primeros segundos se ve el
 * fondo de pantalla, el primerísimo ... o se ve un fondo distinto al que
 * tenemos configurado". Pasaba más en incógnito y en equipos nuevos.
 *
 * La causa: debajo de todo, `body::before` pinta la foto de fábrica de la
 * primera versión (assets/bar-background.jpg), y el fondo elegido sólo se
 * ponía en el `load` y después de preguntarle a Supabase. En el teléfono,
 * además, primero se pintaba el fondo del escritorio de la locación y
 * luego el suyo.
 *
 * Lo que se congela:
 *
 *   1. Mientras no se sabe el fondo, la foto vieja no se ve: hay una clase
 *      en <html> y un color liso en su lugar (escritorio y teléfono).
 *   2. El index pone la copia local en el acto, en línea, sin esperar.
 *   3. En el teléfono con fondo propio, el del escritorio no se pinta ni
 *      un instante.
 *   4. Sin fondo en ningún sitio, vuelve el Default de siempre.
 *   5. El mismo fondo animado no se redibuja (empezaba de nuevo).
 *
 * Sin jsdom a propósito: un documento de mentira con lo justo, para que
 * corra en cualquier sitio.
 *
 *   node tools/test-fondo-al-abrir.js
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

function clases() {
  const s = new Set();
  return { add: c => s.add(c), remove: c => s.delete(c), contains: c => s.has(c),
           toggle: (c, v) => (v === undefined ? !s.has(c) : v) ? s.add(c) : s.delete(c) };
}

// Un documento mínimo: <html>, <body> y #bgLayer. La capa apunta cada
// fondo que se le pone, en orden, para ver lo que asomó por el medio.
function entorno(o) {
  o = o || {};
  const visto = [];
  let dibujos = 0;
  const capa = {
    classList: clases(), dataset: {}, style: {},
    _html: '', get innerHTML() { return this._html; },
    set innerHTML(v) { this._html = v; if (v) dibujos++; },
    get firstChild() { return this._html ? {} : null; }
  };
  let img = '';
  Object.defineProperty(capa.style, 'backgroundImage', {
    get: () => img, set: v => { img = v; if (v) visto.push(v); }
  });
  const doc = {
    documentElement: { classList: clases() },
    body: { classList: clases() },
    getElementById: id => id === 'bgLayer' ? capa : null,
    addEventListener() {}, hidden: false
  };
  const datos = Object.assign({}, o.local || {});
  const localStorage = {
    getItem: k => (k in datos ? datos[k] : null),
    setItem: (k, v) => { datos[k] = String(v); },
    removeItem: k => { delete datos[k]; }
  };
  const nube = {
    from() {
      const q = {};
      const c = {
        select(cols) { q.cols = cols; return c; },
        update() { return c; },
        eq() { return c; },
        async single() {
          if (q.cols === 'id') return { data: { id: 'loc-1' } };
          if (q.cols === 'background_src') return { data: { background_src: o.nube || null } };
          if (q.cols === 'mobile_background_src') return { data: { mobile_background_src: o.movil || null } };
          return { data: null };
        }
      };
      return c;
    }
  };
  const w = {
    document: doc, localStorage, console,
    setTimeout: () => 0,
    addEventListener() {},
    BARSTOCK_CONFIG: { LOCATION_NAME: 'The Crown Tavern', ACCOUNT_ID: 'wjm-hospitality' },
    BarStockSupabase: { getClient: () => nube },
    BarStockMobile: { esMovil: () => !!o.telefono, montado: () => !!o.telefono }
  };
  w.window = w;
  vm.createContext(w);
  vm.runInContext(leer('src/fondo-vivo.js'), w);
  vm.runInContext(leer('src/fondo.js'), w);
  const espera = () => doc.documentElement.classList.contains('bs-fondo-espera');
  return { w, capa, visto, espera, dibujos: () => dibujos, custom: () => doc.body.classList.contains('has-custom-bg') };
}

const CROWN = 'bs_background_the_crown_tavern';
const CROWN_MOVIL = 'bs_background_mobile_the_crown_tavern';

(async () => {

grupo('mientras no se sabe el fondo, nada de la foto vieja');
{
  const e = entorno();
  prueba('al cargar fondo.js, <html> queda en espera', e.espera());
  const app = leer('styles/app.css');
  const regla = /html\.bs-fondo-espera\s+body::before\s*\{([^}]*)\}/.exec(app);
  prueba('app.css tiene la regla de espera', !!regla);
  prueba('y es un color liso, sin imagen', regla && /background\s*:\s*#[0-9a-f]{3,6}\s*;?\s*$/i.test(regla[1].trim()),
    regla && regla[1]);
  prueba('la foto vieja sigue siendo el Default de siempre',
    /body::before\{[^}]*bar-background\.jpg/.test(app.replace(/\s+/g, ' ').replace(/\{ /g, '{')) ||
    /bar-background\.jpg/.test(app));
  const movil = leer('styles/mobile-app.css');
  const i = movil.indexOf('html.bs-fondo-espera body::before');
  prueba('el teléfono tiene su color de espera', i > 0);
  const antes = movil.slice(0, i);
  const media = antes.lastIndexOf('@media (max-width: 640px)');
  prueba('dentro del bloque del teléfono', media >= 0 && antes.slice(media).split('{').length > antes.slice(media).split('}').length);
}

grupo('el index pone la copia local en el acto');
{
  const html = leer('index.html');
  const shell = html.indexOf('src/mobile-shell.js');
  const ya = html.indexOf('BarStockFondo.pintarYa()');
  const capa = html.indexOf('<div id="bgLayer">');
  prueba('lo llama en línea', ya > 0);
  prueba('después del armazón del teléfono (para saber si es teléfono)', shell > 0 && ya > shell);
  prueba('y después de la capa del fondo', capa > 0 && ya > capa);
  prueba('fondo.js se carga antes, en el <head>', html.indexOf('src/fondo.js') > 0 &&
    html.indexOf('src/fondo.js') < html.indexOf('</head>'));
}

grupo('con copia local, el fondo elegido sale ya');
{
  const e = entorno({ local: { [CROWN]: 'anim:liquid' } });
  e.w.BarStockFondo.pintarYa();
  prueba('escritorio: el animado de la locación', e.capa.dataset.fondo === 'anim:liquid' && e.custom());
  prueba('y se acaba la espera', !e.espera());
}
{
  const e = entorno({ telefono: true, local: { [CROWN]: 'anim:liquid', [CROWN_MOVIL]: 'assets/backgrounds/movil-white.svg' } });
  e.w.BarStockFondo.pintarYa();
  prueba('teléfono: el suyo, no el del escritorio', /movil-white/.test(e.capa.style.backgroundImage) && e.dibujos() === 0,
    e.capa.style.backgroundImage);
}
{
  const e = entorno({ telefono: true, local: { [CROWN]: 'assets/backgrounds/jockey-bar.jpg' } });
  e.w.BarStockFondo.pintarYa();
  prueba('teléfono sin fondo propio: el de la locación, como hoy', /jockey-bar/.test(e.capa.style.backgroundImage));
}
{
  const e = entorno();
  e.w.BarStockFondo.pintarYa();
  prueba('sin copia (incógnito, equipo nuevo): no pinta nada', !e.capa.style.backgroundImage && !e.custom());
  prueba('y sigue en espera (color liso, no la foto vieja)', e.espera());
}

grupo('en el teléfono, el del escritorio no asoma');
{
  const e = entorno({ telefono: true, nube: 'assets/backgrounds/jockey-bar.jpg', movil: 'assets/backgrounds/movil-white.svg',
                      local: { [CROWN_MOVIL]: 'assets/backgrounds/movil-white.svg' } });
  e.w.BarStockFondo.pintarYa();
  await e.w.BarStockFondo.cargar();
  prueba('nunca se pintó el de la locación', !e.visto.some(v => /jockey-bar/.test(v)), e.visto.join(' | '));
  prueba('queda el del teléfono', /movil-white/.test(e.capa.style.backgroundImage));
  prueba('y la copia del escritorio se guarda igual', e.w.localStorage.getItem(CROWN) === 'assets/backgrounds/jockey-bar.jpg');
}
{
  // Otro teléfono lo quitó: vuelve el de la locación, como antes.
  const e = entorno({ telefono: true, nube: 'assets/backgrounds/jockey-bar.jpg',
                      local: { [CROWN_MOVIL]: 'assets/backgrounds/movil-chalk.jpg' } });
  await e.w.BarStockFondo.cargar();
  prueba('si se quitó en otro teléfono, sale el de la locación', /jockey-bar/.test(e.capa.style.backgroundImage));
  prueba('y se borra la copia vieja', !e.w.localStorage.getItem(CROWN_MOVIL));
}
{
  const e = entorno({ telefono: true, nube: 'assets/backgrounds/jockey-bar.jpg', movil: 'assets/backgrounds/movil-white.svg' });
  await e.w.BarStockFondo.cargar();
  prueba('equipo nuevo: termina en el del teléfono', /movil-white/.test(e.capa.style.backgroundImage));
}

grupo('sin fondo en ningún sitio, vuelve el Default');
{
  const e = entorno();
  await e.w.BarStockFondo.cargar();
  prueba('se acaba la espera al responder la nube', !e.espera());
  prueba('y no hay fondo propio: se ve el Default', !e.custom());
}

grupo('el mismo animado no vuelve a empezar');
{
  const e = entorno({ nube: 'anim:liquid', local: { [CROWN]: 'anim:liquid' } });
  e.w.BarStockFondo.pintarYa();
  await e.w.BarStockFondo.cargar();
  prueba('se dibuja una sola vez', e.dibujos() === 1, 'dibujos: ' + e.dibujos());
  e.w.BarStockFondo.aplicar('anim:bokeh');
  prueba('otro animado sí se dibuja', e.dibujos() === 2 && e.capa.dataset.fondo === 'anim:bokeh');
  e.w.BarStockFondo.aplicar('assets/backgrounds/midnight.svg');
  prueba('y una imagen quita el animado', !e.capa.innerHTML && /midnight/.test(e.capa.style.backgroundImage));
  e.w.BarStockFondo.aplicar('anim:bokeh');
  prueba('volver al animado lo dibuja de nuevo', e.dibujos() === 3);
}

console.log('\n' + ok + ' ok, ' + mal + ' mal\n');
process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
