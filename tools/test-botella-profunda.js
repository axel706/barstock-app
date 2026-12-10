#!/usr/bin/env node
/*
 * ── La botella con volumen (Axel, 2026-12-10) ───────────────────────
 *
 * Lámina "Bottles with depth", opción B sin la raya de reflejo que
 * cruzaba la botella ("no me encanta"), con el destello ("el destello
 * sí"). Sólo la botella grande de la pantalla de producto.
 *
 * Lo que se protege:
 *
 *   1. La pantalla de producto (`grande`) la pinta con volumen.
 *   2. La lista de "Do we have" (`lista`) NO: pinta hasta 40 botellas
 *      y cada desenfoque cuesta; se mide primero en la grande.
 *   3. La raya de reflejo de B no vuelve (ni la de hoy, recta).
 *   4. El destello cae DENTRO del vidrio, en cualquier forma: sale del
 *      hombro de cada silueta, no de una altura fija.
 *   5. El nivel y las marcas siguen ahí: es el mismo medidor.
 *   6. Las marcas van ENCIMA de los bordes oscuros (lámina C).
 *
 *   node tools/test-botella-profunda.js
 */
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
global.window = {};
for (const f of ['src/bottle-profiles.js', 'src/product-hero.js']) new Function(fs.readFileSync(path.join(RAIZ, f), 'utf8'))();
const V = window.BarStockBottleProfiles, PH = window.BarStockProductHero;

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + d : '')); }
}
const r = { item: 'Aperol Aperitivo', bottleShape: 'aperol', bottleSizeMl: 750, onHand: 3, suggested: 5, vendor: 'LOOP' };

console.log('\n1 · la pantalla de producto, con volumen');
const g = PH.html(r, { grande: true });
prueba('lleva la botella con volumen', /m-bot-prof/.test(g));
prueba('con los bordes desenfocados que siguen el contorno', /feGaussianBlur/.test(g));

console.log('\n2 · la lista de Do we have, como siempre');
const l = PH.html(r, { lista: true });
prueba('sin volumen', !/m-bot-prof/.test(l) && /m-bot-grande/.test(l));
prueba('y sin desenfoques', !/feGaussianBlur/.test(l));

console.log('\n3 · sin la raya de reflejo');
const s = PH.siluetaGrande(r, '#34c46e', true);
// La raya era un rect alto (todo el alto de la botella o el 90 %) con
// un degradado blanco de lado a lado.
const H = 230;
const altos = [...s.matchAll(/<rect [^>]*height="([\d.]+)"[^>]*fill="url\(#\w+(\w)\)"/g)].filter(m => +m[1] >= H * 0.85 && !['l', 'g'].includes(m[2]));
prueba('ningún rect blanco de arriba abajo', altos.length === 0, altos.map(m => m[0]).join(' | '));

console.log('\n4 · el destello, dentro del vidrio en cada forma');
for (const k of ['aperol', 'woodford', 'bordeaux', 'wine_burgundy', 'titos', 'grey_goose', 'casamigos', 'generic', 'jager', 'chambord']) {
  const o = PH.siluetaGrande(Object.assign({}, r, { bottleShape: k }), '#fff', true);
  const m = o.match(/<circle cx="([\d.]+)" cy="([\d.]+)" r="2.2"/);
  if (!m) { prueba(k + ': lleva destello', false, 'sin destello'); continue; }
  const key = V.forSize ? V.forSize(k, 750) : k;
  const W = +o.match(/viewBox="0 0 ([\d.]+) /)[1];
  const b = V.boxFor(key, W, H, 6);
  const y = (b.base - +m[2]) / b.usable;
  const borde = b.cx - V.radiusAt(key, y) * b.maxR;
  prueba(k + ': el destello cae dentro del vidrio', y > 0 && y < 1 && +m[1] > borde + 2 && +m[1] < b.cx, 'x ' + m[1] + ' borde ' + borde.toFixed(1) + ' y ' + y.toFixed(2));
}

console.log('\n5 · el mismo medidor');
const lleno = PH.siluetaGrande(Object.assign({}, r, { onHand: 5 }), '#fff', true);
const mitad = PH.siluetaGrande(Object.assign({}, r, { onHand: 2.5 }), '#fff', true);
const yDe = (o) => +(o.match(/<rect x="0" y="([\d.]+)"/) || [])[1];
prueba('más botellas, el líquido más arriba', yDe(lleno) < yDe(mitad), yDe(lleno) + ' / ' + yDe(mitad));
prueba('vacía, sin líquido', !/<rect x="0" y=/.test(PH.siluetaGrande(Object.assign({}, r, { onHand: 0 }), '#fff', true)));
prueba('con sus marcas', /class="m-bot-marcas"><[^>]+cp-/.test(s));

console.log('\n6 · las marcas, encima de los bordes oscuros (lámina C)');
// Con las marcas debajo, el degradado velaba las de las orillas.
const iMarcas = s.indexOf('class="m-bot-marcas"'), iBorde = s.indexOf('stroke="#000"');
prueba('las marcas van después (encima) de los bordes oscuros', iMarcas > iBorde && iBorde > 0, iMarcas + ' / ' + iBorde);
const op = +(s.match(/stroke="#000" stroke-opacity="([\d.]+)"/) || [])[1];
prueba('los bordes, más claros que la primera versión (.7)', op > 0 && op <= 0.5, op);

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
