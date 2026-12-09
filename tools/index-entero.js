// index.html con el HTML que se movió a src/html/ puesto otra vez en su
// sitio (fase 4 de docs/plan-index.md).
//
// En el navegador, cada <script src="src/html/X.js"> pone su HTML justo
// delante de él y se quita. Las pruebas que arman el DOM con jsdom quitan
// los scripts sin correrlos, y las que buscan algo en el texto del index
// no lo encontrarían. Aquí se corre cada uno de esos archivos con un
// "script" de mentira que apunta lo que inserta: lo que sale es lo que
// el navegador ve, sacado del mismo archivo, no de una copia.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const RAIZ = path.join(__dirname, '..');

function htmlDe(archivo) {
  let puesto = null;
  const aqui = { insertAdjacentHTML: (donde, h) => { if (donde !== 'beforebegin') throw new Error(archivo + ': ' + donde); puesto = h; }, remove() {} };
  vm.runInNewContext(fs.readFileSync(path.join(RAIZ, archivo), 'utf8'), { document: { currentScript: aqui } }, { filename: archivo });
  if (puesto === null) throw new Error(archivo + ' no puso ningún HTML');
  return puesto;
}

function indexEntero(html) {
  if (html === undefined) html = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
  return html.replace(/<script src="(src\/html\/[^"?]+\.js)(\?[^"]*)?"><\/script>/g, (_, f) => htmlDe(f));
}

module.exports = { indexEntero, htmlDe };
