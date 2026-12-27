#!/usr/bin/env node
/*
 * ── Pedir algo más de lo sugerido cuenta como seguirlo ───────────────
 *
 * Axel, 2026-12-26: con 10 sugeridas y 11 pedidas, la orden volvía a
 * ofrecer "Use 10" como si estuviera mal. Lo que se protege
 * (sugerido.juzgar, la única regla):
 *   1. Sus ejemplos: sugiere 10; 11 y 12 están bien, 15 ya es mucho.
 *   2. Con sugerencias chicas, 1 o 2 de más nunca es mucho.
 *   3. El total es uno: la base más cada cosa que suma.
 *   4. La línea de la orden usa esa regla, y avisar no cambia la cantidad.
 *
 *   node tools/test-sugerencia-margen.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const leer = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d === undefined ? '' : '   → ' + JSON.stringify(d))); }
}
const w = { Intl, Date, Math, Map, Promise }; w.window = w;
vm.createContext(w);
vm.runInContext(leer('src/sugerido.js'), w);
const J = w.BarStockSugerido.juzgar;
const todos = (s, qs) => qs.map(q => J(q, s)).join(' ');

prueba('sugiere 10: 8 y 9 se quedan cortas', todos(10, [8, 9]) === 'falta falta', todos(10, [8, 9]));
prueba('10, 11 y 12 la siguen (sus ejemplos)', todos(10, [10, 11, 12]) === 'bien bien bien', todos(10, [10, 11, 12]));
prueba('14 todavía; 15 ya es mucho', todos(10, [14, 15, 30]) === 'bien mucho mucho', todos(10, [14, 15, 30]));
prueba('sugiere 2: 3 y 4 no es pasarse, 5 sí', todos(2, [3, 4, 5]) === 'bien bien mucho', todos(2, [3, 4, 5]));
prueba('sugiere 1: hasta 3 bien, 4 mucho', todos(1, [1, 3, 4]) === 'bien bien mucho', todos(1, [1, 3, 4]));
prueba('no sugiere nada: 1 y 2 bien, 3 mucho', todos(0, [0, 1, 2, 3]) === 'bien bien bien mucho', todos(0, [0, 1, 2, 3]));
prueba('una caja de 24: 30 bien, 36 mucho', todos(24, [30, 36]) === 'bien mucho', todos(24, [30, 36]));
prueba('un vacío no revienta', J('', undefined) === 'bien' && J(null, 4) === 'falta');

const t = w.BarStockSugerido.total({ pedir: 4 }, { colchon: 2, sube: 1 });
prueba('el total suma la base y cada cosa (4 + 2 + 1)', t.total === 7 && t.base === 4 && t.eventos === 0, t);
prueba('sin nada de más, la base sola', w.BarStockSugerido.total({ pedir: 3 }).total === 3);

const ord = leer('src/mobile-orders.js');
prueba('la línea de la orden usa esta regla', /SU\(\)\.juzgar\(q, pedir\)/.test(ord));
prueba('y no compara ya con el número exacto', !/pedir !== q/.test(ord));
prueba('y la suma no se repite en la línea', /SU\(\)\.de\(r,/.test(ord) && !/num\(sg\.pedir\) \+/.test(ord));
prueba('sugerido.js carga antes que la orden', leer('index.html').indexOf('src/sugerido.js') > 0 && leer('index.html').indexOf('src/sugerido.js') < leer('index.html').indexOf('src/mobile-orders.js'));
prueba('con lo pedido cubierto, sin botón', /j !== 'bien'\s*\?\s*`<button/.test(ord));
prueba('los bloques de eventos, Busy weeks y Trends también cuentan lo que pasa de lo sugerido', /cubierto: q >= t/.test(ord) && (ord.match(/meta\(r, l?\.?n\)/g) || []).length >= 3);

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
