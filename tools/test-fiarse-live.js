// tools/fiarse-live.js (bsFiarseLive): la regla que decide cuánto fiarse
// del LIVE de un producto. Sólo la cuenta pura; la lectura es de la app.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let ok = 0, mal = 0;
const prueba = (n, c, d) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); } };

const w = { console };
vm.createContext(w);
w.window = w;
vm.runInContext(fs.readFileSync(path.join(__dirname, 'fiarse-live.js'), 'utf8'), w);
const C = w.bsFiarseLive.clasificar;
const sem = (usado, sold) => ({ start_count: 10, arrived: 0, counted: 10 - usado, sold });

console.log('\nla regla de cada producto');
prueba('usado = start + arrived − counted', C([{ start_count: 3, arrived: 5, counted: 2, sold: 6 }, sem(6, 6)]).semanas[0].usado === 6);
prueba('entre 80 y 120 % todas las semanas: de fiar', C([sem(10, 9), sem(8, 9), sem(5, 5.5)]).veredicto === 'trust it');
prueba('siempre por debajo: falta receta o pour corto', /missing recipe/.test(C([sem(10, 5), sem(8, 4), sem(6, 3)]).veredicto));
prueba('siempre por encima: receta o pour alto', /too high/.test(C([sem(4, 6), sem(5, 7)]).veredicto));
prueba('a saltos', /jumps/.test(C([sem(10, 5), sem(8, 9)]).veredicto));
prueba('una semana sola no basta', C([sem(10, 9)]).veredicto === 'too few weeks');
prueba('lo usado casi nada no cuenta como semana', C([sem(0.2, 3), sem(10, 9)]).n === 1);
const f = C([sem(10, 6), sem(8, 6)]);
prueba('las botellas que falla de media', Math.abs(f.fallo - 3) < 1e-9, String(f.fallo));
prueba('la mediana de la razón', Math.abs(f.mediana - (0.6 + 0.75) / 2) < 1e-9, String(f.mediana));

console.log('\nsólo lectura');
const src = fs.readFileSync(path.join(__dirname, 'fiarse-live.js'), 'utf8');
prueba('no escribe: sin POST, PATCH ni DELETE', !/method\s*:\s*['"](POST|PATCH|DELETE|PUT)/i.test(src));

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
