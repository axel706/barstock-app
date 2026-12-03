#!/usr/bin/env node
/**
 * La barra de pestañas del teléfono vuelve tras cambiar de locación
 * (Axel, 2026-12-03, en video: "observa lo que pasa con el menú
 * inferior"; tras cambiar de locación, el Home salía SIN la barra).
 *
 * La causa: mientras está la cortina, un campo que recibe el foco lo
 * suelta (el arreglo de "que no salte"). Pero el aviso de "recibió el
 * foco" seguía su camino y llegaba al armazón DESPUÉS del de "lo
 * soltó": el armazón creía que el teclado estaba abierto, ponía `m-kb`
 * y escondía la barra para siempre. Lo mismo pasaba con la llegada de
 * una versión, que suelta el foco igual.
 *
 * Se prueba con la cortina y la llegada DE VERDAD (los scripts de
 * index.html) y el armazón de verdad (src/mobile-shell.js).
 *
 *   node tools/test-barra-tras-cortina.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
const { JSDOM } = require('jsdom');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}

const html = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const CORTINA = scripts.find(s => s.includes('__bsLiftCurtain'));
const LLEGADA = scripts.find(s => s.includes('__bsUpdListo'));

function armar(marca) {
  const dom = new JSDOM('<!doctype html><html><head></head><body><input id="campo"></body></html>',
    { url: 'https://app.example/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  w.scrollTo = () => {};
  marca(w);
  w.eval(CORTINA);
  if (LLEGADA) w.eval(LLEGADA);
  w.eval(fs.readFileSync(path.join(RAIZ, 'src/mobile-shell.js'), 'utf8'));
  if (w.BarStockMobile && !w.BarStockMobile.montado()) {
    w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  }
  return w;
}

console.log('\nla cortina de cambiar de locación');
{
  const w = armar(w => {
    w.sessionStorage.setItem('barstock.switchingTo', 'The Crown Tavern');
  });
  prueba('la cortina está puesta', w.document.documentElement.classList.contains('loc-switch'));
  prueba('el armazón está montado', w.BarStockMobile && w.BarStockMobile.montado());
  w.document.getElementById('campo').focus();
  prueba('el campo soltó el foco', w.document.activeElement !== w.document.getElementById('campo'));
  prueba('la barra NO se da por escondida por el teclado', !w.document.body.classList.contains('m-kb'),
    w.document.body.className);
}

console.log('\nla llegada de una versión');
{
  const w = armar(w => {
    w.sessionStorage.setItem('barstock.updatingTo', '20261203-000000');
  });
  prueba('la pantalla de la versión está puesta', w.document.documentElement.classList.contains('bs-upd'));
  w.document.getElementById('campo').focus();
  prueba('el campo soltó el foco', w.document.activeElement !== w.document.getElementById('campo'));
  prueba('la barra NO se da por escondida por el teclado', !w.document.body.classList.contains('m-kb'),
    w.document.body.className);
}

console.log('\nsin cortina, un campo de verdad sí la esconde (y al salir, vuelve)');
{
  const w = armar(() => {});
  const c = w.document.getElementById('campo');
  c.focus();
  prueba('con el foco, m-kb', w.document.body.classList.contains('m-kb'));
  c.blur();
  prueba('sin el foco, fuera m-kb', !w.document.body.classList.contains('m-kb'));
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
