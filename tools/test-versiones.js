#!/usr/bin/env node
/*
 * ── El teléfono guarda los archivos con ?v= (vercel.json; 2026-12-16) ──
 *
 * Antes, Vercel servía cada .js y .css con max-age=0: en cada arranque
 * el teléfono preguntaba por los ~300 archivos, uno por uno, aunque no
 * hubieran cambiado. Ahora lo que lleva ?v= se guarda un año sin
 * preguntar (la versión cambia la dirección cuando cambia el archivo) y
 * el index sigue revalidándose (sin él, nunca se enteraría de una
 * versión nueva). Lo que no puede pasar:
 *
 *   1. Que un archivo cambie y su ?v= no: con un año de caché, el
 *      teléfono se quedaría con el viejo. tools/versiones.json apunta la
 *      versión y la huella de cada uno.
 *   2. Que la regla alcance el index, la API o lo que va sin ?v=.
 *
 *   node tools/test-versiones.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const V = require('./versiones');
const RAIZ = path.join(__dirname, '..');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

grupo('1. Cada archivo con ?v= coincide con su huella');
const lista = V.versionados();
const apuntado = V.leer();
prueba('cada archivo se pide UNA vez desde el index', new Set(lista.map(x => x.f)).size === lista.length);
const sinSubir = V.sinSubir(apuntado);
prueba('ninguno cambió sin subir su ?v= (súbela en index.html)', sinSubir.length === 0, sinSubir.join(', '));
const sinApuntar = lista.filter(({ f, v }) => !apuntado[f] || apuntado[f].v !== v || apuntado[f].h !== V.huella(f)).map(x => x.f).filter(f => !sinSubir.includes(f));
prueba('versiones.json al día (corre: node tools/versiones.js)', sinApuntar.length === 0, sinApuntar.slice(0, 10).join(', '));
const sobran = Object.keys(apuntado).filter(f => !lista.some(x => x.f === f));
prueba('nada apuntado que el index ya no pide (node tools/versiones.js)', sobran.length === 0, sobran.join(', '));

grupo('1b. La prueba muerde: un archivo cambiado con la misma versión');
const uno = lista[0];
const falso = Object.assign({}, apuntado, { [uno.f]: { v: uno.v, h: '0000000000000000' } });
prueba('sinSubir lo encuentra', V.sinSubir(falso).includes(uno.f));
const subido = Object.assign({}, apuntado, { [uno.f]: { v: uno.v + 'x', h: '0000000000000000' } });
prueba('con la versión subida, no', !V.sinSubir(subido).includes(uno.f));

grupo('2. La regla de vercel.json');
const VC = JSON.parse(fs.readFileSync(path.join(RAIZ, 'vercel.json'), 'utf8'));
const reglas = (VC.headers || []).filter(r => (r.headers || []).some(h => /cache-control/i.test(h.key)));
prueba('una sola regla de caché', reglas.length === 1, reglas.length);
const R = reglas[0] || { headers: [] };
const cc = (R.headers.find(h => /cache-control/i.test(h.key)) || {}).value || '';
prueba('un año, sin volver a preguntar', /public/.test(cc) && /max-age=31536000/.test(cc) && /immutable/.test(cc), cc);
prueba('sólo con ?v= en la dirección', (R.has || []).some(h => h.type === 'query' && h.key === 'v') && !(R.has || []).some(h => h.value));
const re = new RegExp('^' + R.source + '$');
const si = ['/src/order-export.js', '/styles/mobile-app.css', '/src/html/login.js'];
const no = ['/', '/index.html', '/api/integrations', '/assets/icons/icon-192.png', '/changelog.json', '/sw.js', '/manifest.json', '/src/x.json'];
prueba('alcanza los .js y .css de src y styles', si.every(p => re.test(p)), si.filter(p => !re.test(p)).join(' '));
prueba('y nada más (el index, la API, las imágenes, el changelog)', no.every(p => !re.test(p)), no.filter(p => re.test(p)).join(' '));

grupo('3. El index no lleva ?v= (es quien dice qué versión pedir)');
const HTML = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
prueba('version-check pide el index sin caché', /no-store/.test(fs.readFileSync(path.join(RAIZ, 'src/version-check.js'), 'utf8')));
prueba('lo que el index pide sin ?v= no entra en la regla', [...HTML.matchAll(/(?:src|href)="((?:src|styles)\/[^"?]+\.(?:js|css))"/g)].length > 0);

console.log('\n' + (mal ? mal + ' MAL   ·   ' : 'todo bien   ·   ') + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
