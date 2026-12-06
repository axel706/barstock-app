#!/usr/bin/env node
/*
 * ── La app instalada abre ARRIBA ──────────────────────────────────────
 *
 * Axel, 2026-12-05: al abrir la app instalada por primera vez en el día
 * salía ya bajada, sin el saludo ni la locación. iOS recarga la página
 * que sacó de memoria y le devuelve el scroll de antes. Lo que se
 * protege:
 *
 *   1. En la app instalada, el <head> apaga el scroll devuelto
 *      (scrollRestoration 'manual') y empieza arriba.
 *   2. En el navegador no cambia nada: una recarga a mano sigue donde
 *      estaba.
 *   3. Al quitar el login (hideOverlay), la app instalada vuelve arriba,
 *      una sola vez.
 *   4. El script va en línea en el <head>, antes de la cortina.
 *
 *   node tools/test-arranque-arriba.js
 */
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const html = leer('index.html');
const auth = leer('src/auth.js');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

const cabeza = html.slice(0, html.indexOf('</head>'));
const scripts = [...cabeza.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const codigo = scripts.find(s => /window\.__bsArriba\s*=/.test(s)) || '';

function correr({ standalone, display }) {
  const llamadas = [];
  const hist = { scrollRestoration: 'auto' };
  const w = {
    matchMedia: (q) => ({ matches: !!display && /display-mode:\s*standalone/.test(q) }),
    scrollTo: (...a) => llamadas.push(a)
  };
  new Function('window', 'navigator', 'history', codigo)(w, { standalone: !!standalone }, hist);
  return { w, hist, llamadas };
}

grupo('1. la app instalada empieza arriba');
{
  prueba('el script existe en línea en el <head>', !!codigo);
  const a = correr({ standalone: true });
  prueba('iPhone (navigator.standalone): scroll devuelto apagado', a.hist.scrollRestoration === 'manual');
  prueba('y arriba', a.llamadas.length === 1 && a.llamadas[0][0] === 0 && a.llamadas[0][1] === 0);
  prueba('y lo deja dicho para auth.js', a.w.__bsArriba === true);
  const b = correr({ display: true });
  prueba('iPad / display-mode standalone: también', b.hist.scrollRestoration === 'manual' && b.llamadas.length === 1);
}

grupo('2. en el navegador, nada cambia');
{
  const c = correr({});
  prueba('scrollRestoration se queda en auto', c.hist.scrollRestoration === 'auto');
  prueba('no mueve la página', c.llamadas.length === 0);
  prueba('__bsArriba es false', c.w.__bsArriba === false);
}

grupo('3. al quitar el login, arriba una sola vez');
{
  const m = /let _arribaHecho = false;\s*function arribaAlEntrar\(\)\{[\s\S]*?\n  \}/.exec(auth);
  prueba('arribaAlEntrar existe', !!m);
  const hide = /function hideOverlay\(\)\{([\s\S]*?)\n  \}/.exec(auth);
  prueba('hideOverlay la llama', !!hide && /arribaAlEntrar\(\)/.test(hide[1]));
  prueba('showOverlay no (el login no mueve nada)',
    !/arribaAlEntrar\(\)/.test((/function showOverlay\(\)\{([\s\S]*?)\n  \}/.exec(auth) || [])[1] || ''));
  if (m) {
    const llamadas = [];
    const w = { __bsArriba: true, scrollTo: (...a) => llamadas.push(a) };
    const f = new Function('window', m[0] + '\nreturn arribaAlEntrar;')(w);
    f(); f();
    prueba('instalada: sube, y sólo la primera vez', llamadas.length === 1, llamadas.length);
    const l2 = [];
    const f2 = new Function('window', m[0] + '\nreturn arribaAlEntrar;')({ __bsArriba: false, scrollTo: (...a) => l2.push(a) });
    f2();
    prueba('navegador: no la mueve', l2.length === 0);
  }
}

grupo('4. el orden en el <head>');
{
  const iArr = cabeza.indexOf('window.__bsArriba');
  const iCort = cabeza.indexOf("sessionStorage.getItem('barstock.switchingTo')");
  prueba('antes de la cortina', iArr > 0 && iCort > 0 && iArr < iCort);
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
