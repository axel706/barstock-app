#!/usr/bin/env node
/**
 * El icono de develop (Axel, 2026-12-04, lámina "B, construction", B1:
 * "le puedes poner un icono diferente a la versión develop?"). Con las
 * dos apps en la pantalla de inicio no se sabía cuál era cuál. Fuera de
 * producción, src/icono-dev.js cambia el icono, el manifest, el nombre
 * bajo el icono y el favicon por los de assets/icons/dev/. En producción
 * no toca nada.
 *
 * Se prueba con el <head> DE VERDAD de index.html y el módulo de verdad.
 *
 *   node tools/test-icono-dev.js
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
const head = html.slice(html.indexOf('<head>') + 6, html.indexOf('</head>'))
  .replace(/<script[\s\S]*?<\/script>/g, '');
const RUTA = path.join(RAIZ, 'src/icono-dev.js');
const codigo = fs.existsSync(RUTA) ? fs.readFileSync(RUTA, 'utf8') : '';

function abrir(url) {
  const dom = new JSDOM('<!doctype html><html><head>' + head + '</head><body></body></html>',
    { url, runScripts: 'outside-only' });
  try { dom.window.eval(codigo); } catch (e) { prueba('el módulo corre en ' + url, false, e.message); }
  const d = dom.window.document;
  const attr = (sel, a) => (d.querySelector(sel) || { getAttribute: () => null }).getAttribute(a);
  return {
    touch: attr('link[rel="apple-touch-icon"]', 'href'),
    manifest: attr('link[rel="manifest"]', 'href'),
    nombre: attr('meta[name="apple-mobile-web-app-title"]', 'content'),
    favicon: attr('link[rel="icon"]', 'href'),
    titulo: d.title,
  };
}

console.log('1. en producción no cambia nada');
for (const url of ['https://app.barstockpro.com/', 'https://barstock-app.vercel.app/']) {
  const p = abrir(url);
  prueba(url + ': el icono de siempre', /^assets\/icons\/apple-touch-icon\.png/.test(p.touch), p.touch);
  prueba(url + ': el manifest de siempre', p.manifest === 'manifest.json', p.manifest);
  prueba(url + ': se llama BarStock', p.nombre === 'BarStock', p.nombre);
  prueba(url + ': el favicon de siempre', /^assets\/favicon\.png/.test(p.favicon), p.favicon);
}

console.log('2. en develop, el plano');
for (const url of ['https://barstock-app-git-develop-axel706s-projects.vercel.app/', 'http://localhost:8080/']) {
  const p = abrir(url);
  prueba(url + ': el icono de develop', /^assets\/icons\/dev\/apple-touch-icon\.png\?v=/.test(p.touch || ''), p.touch);
  prueba(url + ': su manifest', p.manifest === 'manifest-dev.json', p.manifest);
  prueba(url + ': se llama BarStock Dev', p.nombre === 'BarStock Dev', p.nombre);
  prueba(url + ': su favicon', /^assets\/icons\/dev\/favicon\.png/.test(p.favicon || ''), p.favicon);
  prueba(url + ': la pestaña dice Dev', /Dev/.test(p.titulo), p.titulo);
}

console.log('3. lo que señala existe');
const mf = fs.existsSync(path.join(RAIZ, 'manifest-dev.json'))
  ? JSON.parse(fs.readFileSync(path.join(RAIZ, 'manifest-dev.json'), 'utf8')) : null;
prueba('manifest-dev.json existe', !!mf);
if (mf) {
  prueba('su nombre corto es BarStock Dev', mf.short_name === 'BarStock Dev', mf.short_name);
  for (const ic of mf.icons) {
    prueba('existe ' + ic.src, /^assets\/icons\/dev\//.test(ic.src) && fs.existsSync(path.join(RAIZ, ic.src.split('?')[0])), ic.src);
  }
}
for (const f of ['apple-touch-icon.png', 'favicon.png']) {
  prueba('existe assets/icons/dev/' + f, fs.existsSync(path.join(RAIZ, 'assets/icons/dev', f)));
}
const pos = html.indexOf('<script src="src/icono-dev.js'), fav = html.indexOf('rel="icon"');
prueba('index.html carga icono-dev.js justo después del favicon', pos > fav && fav > 0
  && !/<script/.test(html.slice(fav, pos)), String(pos));

console.log(`\n${ok} ok, ${mal} mal`);
process.exit(mal ? 1 : 0);
