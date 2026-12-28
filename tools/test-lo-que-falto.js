#!/usr/bin/env node
/**
 * ── La reserva de más suma lo que FALTÓ, no lo que se compró ─────────
 *
 * Axel, 2026-12-28: "titos el par dice 12, tengo 4 on hand, la orden abre
 * con 8 y pido eso pero me quedo corto y tengo que ir a la tienda, compro
 * 6 más y actualmente la app usa ese 6 para el suggested… pero en realidad
 * de esas 6 extras que traje sólo usé 1.3". Con los módulos de verdad
 * (ritmo, pedido, sugerido), sin red y sin jsdom.
 *
 *   node tools/test-lo-que-falto.js
 */
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
let ok = 0, mal = 0;
const prueba = (q, c, x) => { c ? ok++ : mal++; console.log('  ' + (c ? '✓' : '✗') + ' ' + q + (c || x === undefined ? '' : '\n      → ' + (typeof x === 'string' ? x : JSON.stringify(x)))); };

const w = { localStorage: { getItem: () => null, setItem() {} } };
w.window = w;
new Function('window', leer('src/ritmo.js'))(w);
const R = w.BarStockRitmo;
const HOY = Date.parse('2026-12-28T15:00:00Z');
const c = (d, producto, cant, casa, quedaria, motivo) => ({ d, producto, cant, casa, quedaria, motivo: motivo || (quedaria < 1 ? 'no_alcanzaba' : 'alcanzaba') });
const extra = (compras, vendor, prod) => { const x = R.colchonExtra({ compras }, vendor, HOY).get(R.norm(prod)); return x ? x.n : 0; };

console.log("el ejemplo de Tito's");
{
  // 4 que había + 8 de la orden = 12; se usaron 13.3: sin ir a la tienda
  // faltaban 1.3. Compró 6 y sobraron 4.7.
  const usado = 13.3, habia = 4 + 8, quedaria = Math.round((habia - usado) * 100) / 100;
  const x = R.colchonExtra({ compras: [c('2026-12-25', "Tito's Vodka", 6, 'LOOP', quedaria)] }, 'LOOP', HOY).get("tito's vodka");
  prueba('lo que faltó es 1.3, no las 6 que compró', !!x && Math.abs(x.unidades - 1.3) < 1e-9, x);
  prueba('la orden siguiente lleva 2 de más (1.3 hacia arriba), no 6', !!x && x.n === 2, x);
  prueba('la frase dice las dos cosas', R.textoColchon(x, 'LOOP') ===
    'Extra cushion: it ran short before the last Loop order arrived. About 1.3 were missing, and 6 were bought between orders on Fri Dec 25.', R.textoColchon(x, 'LOOP'));
}

console.log('compró por si acaso: no faltó nada');
prueba('con menos de una botella pero sin llegar a cero, no suma', extra([c('2026-12-13', 'Pedro', 3, 'BREAKTHRU', 0.21)], 'BREAKTHRU', 'Pedro') === 0);
prueba('ni sale en la lista (la orden no dice que se quedó corto)', !R.colchonExtra({ compras: [c('2026-12-13', 'Pedro', 3, 'BREAKTHRU', 0.21)] }, 'BREAKTHRU', HOY).has('pedro'));
prueba('sin saber cuánto quedaría, no se inventa', extra([{ d: '2026-12-13', producto: 'Pedro', cant: 3, casa: 'BREAKTHRU', motivo: 'no_alcanzaba' }], 'BREAKTHRU', 'Pedro') === 0);

console.log('varias compras');
prueba('la media cuenta también la vez que no faltó: 0.34 y 0 → 1', extra([c('2026-11-15', "Dad's Hat", 2, 'LOOP', -0.34), c('2026-12-11', "Dad's Hat", 4, 'LOOP', 0.61)], 'LOOP', "Dad's Hat") === 1);
prueba('nunca más de lo que se compró esa vez: 12, 4, 8.21 y 0 en 4 veces → 7',
  extra([c('2026-11-15', 'Nino', 12, 'WINE MERCHANT', -13.74), c('2026-11-18', 'Nino', 4, 'WINE MERCHANT', -4.56), c('2026-12-15', 'Nino', 12, 'WINE MERCHANT', -8.21), c('2026-12-16', 'Nino', 6, 'WINE MERCHANT', 0.43)], 'WINE MERCHANT', 'Nino') === 7);
{
  const x = R.colchonExtra({ compras: [c('2026-11-15', 'Hat', 2, 'LOOP', -0.34), c('2026-12-11', 'Hat', 4, 'LOOP', 0.61)] }, 'LOOP', HOY).get('hat');
  prueba('la fecha y las veces que enseña son las que de verdad faltó', x.veces === 1 && x.ultima.d === '2026-11-15' && x.ultima.cant === 2, x);
}
prueba('lo de otro proveedor, lo que alcanzaba y lo de hace más de 8 semanas, fuera', extra([c('2026-12-10', 'Gin', 3, 'SOUTHERN', -2), c('2026-12-10', 'Gin', 3, 'LOOP', 2), c('2026-10-01', 'Gin', 3, 'LOOP', -2)], 'LOOP', 'Gin') === 0);

console.log('en la orden');
{
  const m = { state: { master: [{ item: "Tito's Vodka", vendor: 'LOOP', onHand: 4.7, suggested: 12 }] } };
  m.window = m;
  m.BarStockSugerencia = { preparar: async () => {}, para: () => ({ pedir: 8, sobra: 0, semanal: 12, texto: '' }), ventana: () => ({ desde: '2026-12-29', hasta: '2027-01-05' }) };
  m.BarStockRitmo = Object.assign({}, R, { perfil: () => ({ compras: [c('2026-12-25', "Tito's Vodka", 6, 'LOOP', -1.3)] }), leidas: () => [],
    colchonExtra: (p, v) => R.colchonExtra(p, v, HOY) });
  new Function('window', leer('src/sugerido.js'))(m);
  const d = m.BarStockSugerido.de(m.state.master[0]);
  prueba('8 de siempre + 2 de reserva = 10, no 14', d.total === 10 && d.colchon === 2, d.total);
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
