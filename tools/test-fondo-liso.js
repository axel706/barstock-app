#!/usr/bin/env node
/*
 * ── "Own background": los colores lisos y el interruptor ─────────────
 *
 * Axel, 2026-12-30: "Que sea un switch, apagado la app queda como hoy,
 * encendido me deja elegir entre esas opciones o los fondos que ya tiene
 * la app", y es de la locación: "se cambia para todos los telefonos".
 *
 * Lo que se protege:
 *
 *   1. Apagado es como antes, letra por letra: ni una clase en el <html>,
 *      ni un valor distinto en la base.
 *   2. Encendido cabe en la columna de siempre, y una versión de la app
 *      que no sabe leer la marca (producción comparte la base) sigue
 *      pidiendo la imagen que ya enseñaba.
 *   3. Apagar devuelve justo el fondo de antes: una imagen, un animado o
 *      ninguno.
 *   4. Las hojas nuevas no hacen nada fuera de su clase ni del teléfono,
 *      y la de la letra oscura está al día con mobile-app.css.
 *   5. La letra se lee: contraste de verdad, calculado.
 *
 * Sin jsdom: con un documento de mentira, para correr en cualquier sitio.
 *
 *   node tools/test-fondo-liso.js
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const RAIZ = path.join(__dirname, '..');
const lee = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

function elemento(id) {
  const cl = new Set(), at = {}, pr = {};
  return { id, dataset: {}, firstChild: null, media: 'not all', _cl: cl, _at: at, _pr: pr,
    classList: { add: c => cl.add(c), remove: c => cl.delete(c), contains: c => cl.has(c), toggle: (c, s) => (s ? cl.add(c) : cl.delete(c)) },
    setAttribute: (k, v) => { at[k] = v; }, removeAttribute: k => { delete at[k]; },
    style: { backgroundImage: '', setProperty: (k, v) => { pr[k] = v; }, removeProperty: k => { delete pr[k]; } } };
}

// Un teléfono: su propio almacén, y la fila de la locación compartida.
function telefono(fila, o) {
  o = o || {};
  const ids = { bgLayer: elemento('bgLayer'), cssFondoClaro: elemento('cssFondoClaro') };
  const document = { documentElement: elemento('html'), body: elemento('body'), getElementById: i => ids[i] || null };
  const m = Object.assign({ 'barstock.activeLocationName': 'DEVELOP' }, o.local);
  const localStorage = { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } };
  const escrito = [];
  const cliente = { from: () => { const q = {}; const c = {
    select: x => { q.cols = x; return c; }, update: x => { q.up = x; return c; },
    eq: () => { if (q.up) { escrito.push(q.up); Object.assign(fila, q.up); return Promise.resolve({ error: null }); } return c; },
    single: async () => ({ data: q.cols === 'id' ? { id: 'loc' } : { [q.cols]: fila[q.cols] || null }, error: null }) }; return c; } };
  const animados = [];
  const window = { addEventListener() {}, BarStockMobile: { montado: () => !o.escritorio, esMovil: () => !o.escritorio },
    BarStockSupabase: { getClient: () => cliente },
    BarStockFondoVivo: { nombre: s => (/^anim:/.test(String(s)) ? s : null), pintar: (l, s) => animados.push(s), quitar() {} } };
  for (const f of ['src/backgrounds.js', o.fondo || 'src/fondo.js'])
    new Function('window', 'document', 'localStorage', 'setTimeout', lee(f))(window, document, localStorage, () => 0);
  return { F: window.BarStockFondo, B: window.BarStockBackgrounds, html: document.documentElement, capa: ids.bgLayer, hoja: ids.cssFondoClaro, m, escrito, fila, animados };
}
// Lo que pinta una versión que no conoce la marca: `url('<valor>')`. El
// navegador pide lo que va antes de la almohadilla.
const versionVieja = v => (/^anim:/.test(v || '') ? 'animado' : v ? v.split('#')[0] : 'el del escritorio');

(async () => {
const BLANCO = 'assets/backgrounds/movil-white.svg';

grupo('apagado, como hoy');
{
  const t = telefono({ mobile_background_src: BLANCO });
  await t.F.cargar();
  prueba('pinta la imagen de siempre', t.capa.style.backgroundImage === "url('" + BLANCO + "')", t.capa.style.backgroundImage);
  prueba('ni clase, ni atributo, ni color en el <html>', !t.html._cl.has('fondo-liso') && !t.html._cl.has('fondo-claro') &&
    !Object.keys(t.html._at).length && !Object.keys(t.html._pr).length);
  prueba('la letra oscura, apagada', t.hoja.media === 'not all');
  prueba('y no escribe nada en la base', t.escrito.length === 0);
  prueba('el interruptor sale apagado', t.F.propioEncendido() === false && t.F.propioMovil() === '');
  await t.F.guardarMovil('assets/backgrounds/movil-groovy.jpg');
  prueba('elegir un fondo como antes guarda su ruta a secas', t.fila.mobile_background_src === 'assets/backgrounds/movil-groovy.jpg');
}

grupo('ida y vuelta, con cualquier fondo de antes');
for (const [nombre, antes, pc, vieja] of [
  ['una imagen', BLANCO, null, BLANCO],
  ['el mismo que el escritorio', null, 'assets/backgrounds/crown-lounge.jpg', 'assets/backgrounds/crown-lounge.jpg'],
  ['ninguno en ningún lado', null, null, 'assets/bar-background.jpg'],
  ['un animado', 'anim:bokeh', null, 'assets/backgrounds/midnight.svg']
]) {
  const fila = { mobile_background_src: antes, background_src: pc };
  const t = telefono(fila);
  await t.F.cargar();
  await t.F.encenderPropio(true);
  prueba(nombre + ': encender sin elegir no cambia lo que se ve', t.F.propioEncendido() && !t.html._cl.has('fondo-liso') &&
    (antes === 'anim:bokeh' ? t.animados.length > 0 : t.capa.style.backgroundImage === (antes || pc ? "url('" + (antes || pc) + "')" : '')), t.capa.style.backgroundImage);
  await t.F.elegirPropio('solid:navy');
  prueba(nombre + ': el color se ve', t.html._cl.has('fondo-liso') && t.html._at['data-liso'] === 'navy' && t.html._pr['--liso'] === '#0b1220' && t.html._pr['--liso-rgb'] === '11,18,32');
  prueba(nombre + ': sin imagen debajo', t.capa.style.backgroundImage === '');
  prueba(nombre + ': la versión vieja enseña una imagen de verdad', versionVieja(fila.mobile_background_src) === vieja &&
    fs.existsSync(path.join(RAIZ, vieja)), fila.mobile_background_src);
  prueba(nombre + ': la marca no rompe el url(\'…\')', !/['"()\s\\]/.test(fila.mobile_background_src));
  const otro = telefono(fila);
  await otro.F.cargar();
  prueba(nombre + ': otro teléfono de la locación ve lo mismo', otro.html._at['data-liso'] === 'navy' && otro.F.propioEncendido());
  await t.F.encenderPropio(false);
  prueba(nombre + ': apagar escribe justo el de antes', fila.mobile_background_src === antes, JSON.stringify(fila.mobile_background_src));
  prueba(nombre + ': y no queda rastro en el <html>', !t.html._cl.has('fondo-liso') && !Object.keys(t.html._pr).length && !Object.keys(t.html._at).length);
  await otro.F.cargar();
  prueba(nombre + ': el otro teléfono vuelve también', !otro.html._cl.has('fondo-liso') && !otro.F.propioEncendido());
  prueba(nombre + ': sólo se tocó la columna del teléfono', t.escrito.every(u => Object.keys(u).join() === 'mobile_background_src'));
  prueba(nombre + ': y nunca un "solid:" a secas', t.escrito.every(u => !/^solid:/.test(u.mobile_background_src || '')));
  await t.F.encenderPropio(true);
  prueba(nombre + ': al volver a encender, el último elegido', t.F.propioMovil() === 'solid:navy');
}

grupo('encendido, también los fondos que ya tiene la app');
{
  const t = telefono({ mobile_background_src: BLANCO });
  await t.F.cargar();
  await t.F.elegirPropio('assets/backgrounds/movil-groovy.jpg');
  prueba('una foto se pinta como siempre', /movil-groovy/.test(t.capa.style.backgroundImage) && !t.html._cl.has('fondo-liso'));
  prueba('con la de la locación guardada debajo', t.F.actualMovil() === BLANCO);
  await t.F.elegirPropio('anim:aurora');
  prueba('un animado se anima', t.animados.includes('anim:aurora'));
}

grupo('el blanco enciende la letra oscura, y los demás no');
{
  const t = telefono({ mobile_background_src: BLANCO });
  await t.F.cargar();
  for (const l of t.B.listaLisos()) {
    await t.F.elegirPropio(l.src);
    const claro = l.id === 'white';
    prueba(l.label, t.html._cl.has('fondo-claro') === claro && t.hoja.media === (claro ? 'all' : 'not all'));
  }
}

grupo('raros');
{
  const v = BLANCO + '#bs-own;' + encodeURIComponent('solid:ya-no-existe') + ';' + encodeURIComponent(BLANCO);
  const t = telefono({ mobile_background_src: v });
  await t.F.cargar();
  prueba('un color que ya no está: vuelve el de la locación', !t.html._cl.has('fondo-liso') && t.capa.style.backgroundImage === "url('" + BLANCO + "')");
  const r = telefono({ mobile_background_src: BLANCO + '#bs-own;%E0%A4%A;%' });
  let e = null; try { await r.F.cargar(); } catch (x) { e = x; }
  prueba('una marca rota no revienta', !e, String(e));
  const pc = telefono({ mobile_background_src: v.replace('ya-no-existe', 'navy'), background_src: 'assets/backgrounds/crown-lounge.jpg' }, { escritorio: true });
  await pc.F.cargar();
  prueba('el escritorio ni se entera', !pc.html._cl.has('fondo-liso') && /crown-lounge/.test(pc.capa.style.backgroundImage));
  // La copia local viste el <html> al cargar el archivo, en el <head>.
  const ya = telefono({}, { local: { bs_background_mobile_develop: BLANCO + '#bs-own;' + encodeURIComponent('solid:white') + ';' + encodeURIComponent(BLANCO) } });
  prueba('al abrir, el color sale desde el primer momento', ya.html._cl.has('fondo-liso') && ya.html._cl.has('fondo-claro'));
}

grupo('las hojas');
const FC = require('./fondo-claro.js');
const LISO = lee('styles/fondo-liso.css'), CLARO = lee('styles/fondo-claro.css'), HTML = lee('index.html');
{
  let r = ''; try { execFileSync(process.execPath, [path.join(__dirname, 'fondo-claro.js'), '--check'], { stdio: 'pipe' }); } catch (e) { r = String(e.stdout) + e.stderr; }
  prueba('fondo-claro.css está al día con mobile-app.css', !r, r.trim());
  const sinCom = LISO.replace(/\/\*[\s\S]*?\*\//g, '').trim();
  prueba('fondo-liso.css, entera dentro del teléfono', /^@media \(max-width: 640px\) \{/.test(sinCom) && /\}\s*\}$/.test(sinCom) && (sinCom.match(/@media/g) || []).length === 1);
  const sueltas = FC.reglas(LISO).flatMap(x => x.sel.split(/,(?![^()]*\))/)).filter(s => !/fondo-(liso|claro)|data-liso|m-set-liso/.test(s));
  prueba('y toda bajo su clase', !sueltas.length, sueltas.join(' | '));
  const cs = FC.reglas(CLARO).filter(x => !/fondo-claro/.test(x.sel));
  prueba('fondo-claro.css, toda bajo html.fondo-claro', !cs.length, cs.slice(0, 3).map(x => x.sel).join(' | '));
  const p = s => HTML.indexOf(s);
  prueba('en el index, detrás de mobile-app.css', p('styles/mobile-app.css') < p('styles/fondo-claro.css') && p('styles/fondo-claro.css') < p('styles/fondo-liso.css'));
  prueba('la de la letra oscura llega apagada', /<link[^>]*id="cssFondoClaro"[^>]*media="not all"/.test(HTML));
  // Las variables de la letra oscura no pueden ser de otro: --s ya lo usa
  // la escalera del desenfoque, y pisarla la rompía.
  const mias = [...new Set((CLARO.match(/--k[a-z]+(?=:)/g) || []))], mob = lee('styles/mobile-app.css');
  prueba('con variables propias', mias.length > 5 && mias.every(v => !mob.includes(v + ':')), mias.join());
}

grupo('se lee');
{
  const rgb = h => FC.leerColor(h), con = (a, b) => { const x = 1.05 / FC.sobreBlanco(a), y = 1.05 / FC.sobreBlanco(b); return Math.max(x, y) / Math.min(x, y); };
  const t = telefono({});
  for (const l of t.B.listaLisos()) {
    if (l.claro) continue;
    prueba(l.label + ': la letra clara de siempre', con(rgb('#ffffff'), rgb(l.color)) >= 7 && con(rgb('#cbd5e1'), rgb(l.color)) >= 4.5,
      con(rgb('#cbd5e1'), rgb(l.color)).toFixed(1));
    const m = new RegExp('data-liso="' + l.id + '"\\]\\s*\\{[^}]*--tinta: (#[0-9a-f]{6})').exec(LISO);
    if (l.id !== 'gray') prueba(l.label + ': las tarjetas se despegan y se leen', m && m[1] !== l.color && con(rgb(m[1]), rgb(l.color)) >= 1.1 && con(rgb('#9fb0c4'), rgb(m[1])) >= 4, m && con(rgb(m[1]), rgb(l.color)).toFixed(2));
  }
  const flojos = ['#ffffff', '#e2e8f0', '#cbd5e1', '#94a3b8', '#6ee7b7', '#fbbf24', '#fca5a5', '#7dd3fc'].map(c => [c, FC.oscuro(rgb(c))]).filter(([, o]) => FC.sobreBlanco(rgb(o)) < 4.5);
  prueba('White: cada color claro tiene su oscuro, a 4.5 o más', !flojos.length, JSON.stringify(flojos));
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
})();
