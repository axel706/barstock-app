#!/usr/bin/env node
/*
 * ── La huella de cada archivo con ?v= (2026-12-16) ───────────────────
 *
 * Desde que vercel.json deja que el teléfono guarde un año los .js y .css
 * que llevan ?v= (sin volver a preguntar), un archivo cambiado SIN subirle
 * la versión no le llegaría nunca: seguiría con el viejo. Este archivo
 * apunta, para cada uno, su versión y la huella de su contenido en
 * tools/versiones.json, y tools/test-versiones.js falla si el contenido
 * cambió y la versión no.
 *
 * Tras subir una versión (o añadir un archivo con ?v=), se corre:
 *
 *   node tools/versiones.js
 *
 * y se sube tools/versiones.json con el cambio.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const RAIZ = path.join(__dirname, '..');
const ARCHIVO = path.join(__dirname, 'versiones.json');

// Los .js y .css propios que el index pide con ?v=, con su versión.
function versionados() {
  const html = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
  const out = [];
  for (const m of html.matchAll(/(?:src|href)="((?:src|styles)\/[^"?]+\.(?:js|css))\?v=([^"]+)"/g)) out.push({ f: m[1], v: m[2] });
  return out;
}
function huella(f) {
  return crypto.createHash('sha256').update(fs.readFileSync(path.join(RAIZ, f))).digest('hex').slice(0, 16);
}
function leer() {
  try { return JSON.parse(fs.readFileSync(ARCHIVO, 'utf8')); } catch (_) { return {}; }
}
function guardar() {
  const m = {};
  for (const { f, v } of versionados().sort((a, b) => a.f.localeCompare(b.f))) m[f] = { v, h: huella(f) };
  fs.writeFileSync(ARCHIVO, JSON.stringify(m, null, 1) + '\n');
  return m;
}

module.exports = { versionados, huella, leer, guardar, ARCHIVO };

// Un archivo que cambió con la MISMA versión no se apunta: sería
// tapar justo lo que la prueba busca. Primero se sube su ?v=.
function sinSubir(antes) {
  return versionados().filter(({ f, v }) => antes[f] && antes[f].v === v && antes[f].h !== huella(f)).map(x => x.f);
}
module.exports.sinSubir = sinSubir;

if (require.main === module) {
  const antes = leer();
  const malos = sinSubir(antes);
  if (malos.length) {
    console.log('Cambiaron sin subir su ?v= en index.html (súbela y vuelve a correr esto):\n  ' + malos.join('\n  '));
    process.exit(1);
  }
  const m = guardar();
  const cambios = Object.keys(m).filter(f => !antes[f] || antes[f].v !== m[f].v || antes[f].h !== m[f].h);
  const lista = cambios.length > 12 ? cambios.slice(0, 12).join(', ') + ' y ' + (cambios.length - 12) + ' más' : cambios.join(', ');
  console.log(Object.keys(m).length + ' archivos con ?v=' + (cambios.length ? ' · al día: ' + lista : ' · sin cambios'));
}
