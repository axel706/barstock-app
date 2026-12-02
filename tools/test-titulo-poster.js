#!/usr/bin/env node
/*
 * ── Los títulos de las tarjetas del Home, en póster ──────────────────
 *
 * Axel, 2026-12-02 ("los títulos se me hacen planos y pequeños";
 * "quiero una app HERMOSA, no sólo útil"), sobre tres láminas: letra
 * condensada en mayúsculas (Barlow Condensed), del tamaño de Running out
 * en TODAS las tarjetas del carrusel (A), la cuenta debajo a la
 * izquierda y Live a la derecha, y la tinta que se acaba SÓLO en
 * Running out first (G3: "esa sólo aplica para esta tarjeta"). Las tres
 * cifras de arriba, en la misma letra, blancas y sin tinta.
 *
 * Lo que se protege:
 *
 *   1. La fuente se carga (sin ella cae a Arial Narrow y nadie lo ve en
 *      el escritorio).
 *   2. La tinta es de Running out y de nadie más.
 *   3. El renglón del título sale de UNA función (`cabeza`), para la
 *      tarjeta libre y la de plantilla: eran dos copias y la de la
 *      plantilla no llevaba la cuenta.
 *   4. El póster no se cuela en la tarjeta de versión de More, que
 *      también es un .m-hero-k.
 *   5. El ⇄ de Transfer va aparte: con él, "TRANSFER TO CONFIRM" no cabía.
 *
 *   node tools/test-titulo-poster.js
 */

const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

const html = leer('index.html');
const css = leer('styles/mobile-app.css');
const home = leer('src/mobile-home.js');
const tr = leer('src/transfer-confirm.js');
const desk = leer('src/desk-home.js');

// El cuerpo de una regla por su selector exacto (al principio de línea).
function reglas(sel) {
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return [...css.matchAll(new RegExp('^\\s*' + esc + '\\s*\\{([^}]*)\\}', 'gm'))].map(m => m[1]);
}

grupo('1. La fuente');
{
  const link = (html.match(/<link[^>]*Barlow\+Condensed[^>]*>/) || [''])[0];
  prueba('index.html carga Barlow Condensed', !!link, link);
  prueba('con el 800 (las cifras) y el 900 (los títulos)', /wght@[0-9;]*800;[0-9;]*900/.test(link), link);
  prueba('y la variable de la letra vive en :root', /--m-poster:\s*"Barlow Condensed"/.test(css));
}

grupo('2. La tinta, sólo en Running out');
{
  const tinta = reglas('.m-hero-tinta');
  prueba('una sola regla de tinta', tinta.length === 1, tinta.length);
  prueba('con su máscara (degradado y vetas)', tinta[0] && /mask-image:\s*linear-gradient[^;]*var\(--m-vetas\)/.test(tinta[0]));
  prueba('las vetas viven UNA vez en :root (teléfono y escritorio)', /--m-vetas:\s*url\("data:image\/svg/.test(css) && (css.match(/--m-vetas:/g) || []).length === 1);
  prueba('sólo una tarjeta la pide (tinta: true)', (home.match(/tinta:\s*true/g) || []).length === 1);
  const i = home.indexOf('tinta: true');
  prueba('y es Running out first', i > 0 && /k:\s*'Running out first'/.test(home.slice(i, i + 200)), home.slice(i, i + 200));
  prueba('las tres cifras sin máscara', !/mask/.test(reglas('.m-cf-k').join('')) && /var\(--m-poster\)/.test(reglas('.m-cf-k').join('')));
}

grupo('3. Una sola cabeza');
{
  prueba('libre y plantilla la usan', (home.match(/\$\{cabeza\(c\)\}/g) || []).length === 2);
  prueba('nadie más escribe el renglón a mano', (home.match(/class="m-hero-k m-hero-kl"/g) || []).length === 1);
  prueba('Live ya no va dentro del título', !/m-live[^']*'\s*:\s*''\)\s*\+\s*'Running out first'/.test(home) && /live:\s*pronto\.some/.test(home));
  prueba('Live a la derecha (margin-left: auto)', /\.m-hero-k \.m-hero-lv\s*\{[^}]*margin-left:\s*auto/.test(css));
  prueba('el escritorio lo pone tras la cuenta, en las dos plantillas', (desk.match(/c\.kr \? `<i>\$\{esc\(c\.kr\)\}<\/i>` : ''\}\$\{c\.live \? '<span class="m-live">/g) || []).length === 2);
}

grupo('4. La tarjeta de versión no cambia');
{
  const k = reglas('.m-hero-k');
  prueba('una sola regla .m-hero-k', k.length === 1, k.length);
  prueba('sigue siendo el rótulo chico', k[0] && /font-size:\s*var\(--m-eyebrow\)/.test(k[0]) && !/m-poster/.test(k[0]), k[0]);
  const kl = reglas('.m-hero-kl');
  prueba('el póster va en .m-hero-kl, una sola regla', kl.length === 1 && /var\(--m-poster\)/.test(kl[0]), kl.length);
  prueba('con tope en el ancho de la pantalla', kl[0] && /font-size:\s*min\(calc\(var\(--m-figure\) \* 1\.3\),\s*10vw\)/.test(kl[0]), kl[0]);
}

grupo('4b. El escritorio, también en póster');
{
  const dcss = leer('styles/desk-home.css');
  const k = (dcss.match(/#dkHome \.dkh-k \{([^}]*)\}/) || ['', ''])[1];
  prueba('el título de sus tarjetas en la misma letra, 900 y mayúsculas', /var\(--m-poster\)/.test(k) && /font-weight:\s*900/.test(k) && /uppercase/.test(k), k);
  prueba('la tinta, sólo si la tarjeta la pide', (desk.match(/c\.tinta \? ' class="dkh-tinta"'/g) || []).length === 2);
  prueba('con las mismas vetas', /\.dkh-tinta\s*\{[^}]*var\(--m-vetas\)/.test(dcss));
  prueba('las cuatro cifras, la misma letra', /\.dkh-cf-k > span\s*\{[^}]*var\(--m-poster\)/.test(dcss) && !/\.dkh-cf-k[^{]*\{[^}]*mask/.test(dcss));
}

grupo('5. El ⇄ de Transfer, aparte');
{
  prueba('el título sin la flecha', (tr.match(/k: 'Transfer to confirm', kIco: '⇄'/g) || []).length === 2 && !/k: '⇄/.test(tr));
  prueba('el escritorio la pone', (desk.match(/c\.kIco \? esc\(c\.kIco\)/g) || []).length === 2);
}

console.log('\n' + (mal ? mal + ' MAL   ·   ' : 'todo bien   ·   ') + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
