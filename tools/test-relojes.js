#!/usr/bin/env node
/*
 * ── Los relojes de la portada vieja, sólo cuando se ven (2026-12-16) ──
 *
 * focus-stats.refresh (2 s), bsUpdateFocusGrid (2 s) y bsUpdateStatusRow
 * (3 s) escriben en el Home del escritorio y en el pie de su barra. En el
 * teléfono y con la app en segundo plano no los ve nadie y corrían igual.
 * Lo que se protege: que en el escritorio a la vista sigan escribiendo, y
 * que en el teléfono o escondida la app no.
 *
 *   node tools/test-relojes.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}

function ventana(telefono, escondida) {
  const dom = new JSDOM('<!doctype html><body' + (telefono ? ' class="m-shell"' : '') + '><span id="bsStatusItems"><span id="bsStatusItemsText"></span></span></body>',
    { runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w.document, 'hidden', { get: () => !!escondida });
  w.state = { master: [{}, {}, {}] };
  w.eval(leer('src/focus-stats.js'));
  // De sections.js, sólo la fila de estado: el resto monta la portada.
  const src = leer('src/sections.js');
  const i = src.indexOf('window.bsUpdateStatusRow = function()');
  const j = src.indexOf('setInterval(window.bsUpdateStatusRow');
  w.eval(src.slice(i, j));
  return w;
}

for (const [nombre, tel, esc, escribe] of [
  ['escritorio a la vista: escribe', false, false, true],
  ['teléfono: no hace nada', true, false, false],
  ['app en segundo plano: no hace nada', false, true, false]
]) {
  const w = ventana(tel, esc);
  prueba('bsRelojVisible · ' + nombre, w.bsRelojVisible() === escribe);
  w.bsUpdateStatusRow();
  const t = w.document.getElementById('bsStatusItemsText').textContent;
  prueba('fila de estado · ' + nombre, escribe ? t === '3 items' : t === '', JSON.stringify(t));
}
prueba('focus-stats.refresh lo mira', /function refresh\(\) \{\s*if \(!window\.bsRelojVisible\(\)\) return;/.test(leer('src/focus-stats.js')));
prueba('y la rejilla de sections.js también', /function bsUpdateFocusGrid\(\) \{[\s\S]{0,200}bsRelojVisible\(\)\) return;/.test(leer('src/sections.js')));
const html = leer('index.html');
prueba('focus-stats.js carga antes que sections.js', html.indexOf('src/focus-stats.js') < html.indexOf('src/sections.js'));

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
