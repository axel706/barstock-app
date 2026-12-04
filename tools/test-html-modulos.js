#!/usr/bin/env node
/**
 * El HTML que sale de index.html a src/html/ (fase 4 de docs/plan-index.md,
 * 2026-12-04, para que el index baje de 1000 líneas sin cambiar nada de
 * lo que se ve).
 *
 * Cada src/html/X.js va en el index donde estaba su HTML; el navegador lo
 * corre al llegar ahí, pone el HTML delante de él y él se quita. Lo que
 * no puede pasar: que el HTML no llegue (una comilla invertida sin
 * escapar rompe el archivo entero), que llegue en otro sitio o dos
 * veces, o que el <script> se quede en el DOM (cambiaría un :last-child).
 *
 *   node tools/test-html-modulos.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const { indexEntero, htmlDe } = require('./index-entero');
const RAIZ = path.join(__dirname, '..');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}

const html = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
const dir = path.join(RAIZ, 'src/html');
const archivos = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')).map(f => 'src/html/' + f) : [];

console.log('1. lo que ya salió');
prueba('la ventana de Settings vive en src/html/settings.js', archivos.includes('src/html/settings.js'));
prueba('el index ya no la lleva escrita', !html.includes('<div id="settingsModalBg"'));

console.log('2. cada archivo, una vez en el index, con su ?v, y pone su HTML');
for (const f of archivos) {
  const n = html.split('<script src="' + f + '?v=').length - 1;
  prueba(f + ': una vez, con versión', n === 1, String(n));
  let h = '';
  try { h = htmlDe(f); } catch (e) { prueba(f + ': corre', false, e.message); continue; }
  prueba(f + ': pone HTML', /<\w/.test(h));
}

console.log('3. en el navegador: el mismo DOM y el script se va');
{
  const entero = indexEntero();
  // Sólo los <script src="src/html/…">; los demás, fuera, como en jsdom.
  const conHtml = html.replace(/<script(?![^>]*src="src\/html\/)[\s\S]*?<\/script>/g, '');
  // jsdom no baja archivos locales sin servidor: se corre cada uno en su sitio.
  const d = new JSDOM(conHtml.replace(/<script src="(src\/html\/[^"?]+\.js)[^"]*"><\/script>/g,
    (_, f) => '<script>' + fs.readFileSync(path.join(RAIZ, f), 'utf8').replace(/<\/script>/gi, '<\\/script>') + '</script>'),
    { url: 'https://app.test/', runScripts: 'dangerously' }).window.document;
  const ref = new JSDOM(entero.replace(/<script[\s\S]*?<\/script>/g, ''), { url: 'https://app.test/' }).window.document;
  prueba('la ventana de Settings está', !!d.getElementById('settingsModalBg') && !!d.getElementById('copyPricesSource'));
  const m = d.getElementById('settingsModalBg');
  prueba('en su sitio: entre lo de antes y Excluded items', m && m.nextElementSibling && m.nextElementSibling.id === 'excludedItemsModalBg' &&
    m.previousElementSibling && m.previousElementSibling.id === ref.getElementById('settingsModalBg').previousElementSibling.id);
  prueba('una sola vez', d.querySelectorAll('#settingsModalBg').length === 1);
  prueba('el <script> se quitó', ![...d.scripts].some(s => /settingsModalBg/.test(s.textContent)));
  prueba('el body, igual que con el HTML escrito', d.body.innerHTML.replace(/\s+/g, ' ') === ref.body.innerHTML.replace(/\s+/g, ' '));
}

console.log(`\n${ok} ok, ${mal} mal`);
process.exit(mal ? 1 : 0);
