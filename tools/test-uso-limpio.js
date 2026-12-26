#!/usr/bin/env node
/*
 * ── Lo que un producto usa de verdad (src/uso-limpio.js) ─────────────
 *
 * Axel, 2026-12-26: Pour·IQ no debe inflar un par por las fiestas, y el
 * motor tiene que aprender también en un restaurante sin integraciones.
 *
 *   1. Sólo con conteos: una semana muy alta no sube nada hasta que se
 *      repite; si se repite, cuenta entera.
 *   2. Con TripleSeat, a cada semana se le quita lo de MÁS de sus fiestas,
 *      con la misma cuenta que la orden (eventos-pedido.extra), y lo que
 *      él pide aparte sí cuenta (su ejemplo: 20 − 6 = 14).
 *   3. Pour·IQ (getPendingAdjustments, el de verdad) sale de ahí.
 *   4. Sin TripleSeat, o si falla la lectura, sigue con los conteos.
 *
 * Datos inventados.  node tools/test-uso-limpio.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const RAIZ = path.join(__dirname, '..');
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);
const dia = (n) => new Date(Date.UTC(2026, 9, 5 + n, 12)).toISOString().slice(0, 10); // lunes 5 oct + n
const semanas = (xs) => new Map(xs.map((x, i) => [dia(i * 7), x]));
const cuentan = (r) => Array.from(r.semanas.values());
const cerca = (a, b) => Math.abs(a - b) < 0.011;

// Un navegador de mentira con los módulos de verdad.
function montar({ nombre = 'Bar Nuevo', filas = [], eventos = [], falla = false } = {}) {
  const pedidas = [], guardado = {};
  const w = { console: { log() {}, warn() {}, error() {} }, setTimeout, clearTimeout, Date, Promise, Map, Set, JSON, Math, URL, URLSearchParams, Intl };
  w.window = w; w.globalThis = w;
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'http://x', SUPABASE_KEY: 'k', LOCATION_NAME: nombre };
  w.localStorage = { getItem: k => (k in guardado ? guardado[k] : null), setItem: (k, v) => { guardado[k] = String(v); }, removeItem: k => { delete guardado[k]; } };
  w.addEventListener = () => {};
  w.document = { readyState: 'complete', addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] };
  w.fetch = async (u) => {
    pedidas.push(String(u));
    if (/tripleseat_events/.test(u) && falla) return { ok: false, status: 500, headers: { get: () => null }, json: async () => ({}), text: async () => 'no' };
    const todas = /locations\?/.test(u) ? [{ id: 'L' }] : /tripleseat_events/.test(u) ? eventos : /inventory_snapshots/.test(u) ? filas : [];
    const off = Number((/offset=(\d+)/.exec(u) || [0, 0])[1]);
    const s = todas.slice(off, off + 1000);
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => s, text: async () => JSON.stringify(s) };
  };
  vm.createContext(w);
  for (const f of ['rest-paginado', 'bar-packages', 'eventos-pedido', 'uso-limpio', 'par-paso', 'par-intelligence']) vm.runInContext(leer('src/' + f + '.js'), w, { filename: f });
  w.pedidas = pedidas;
  return w;
}
const filasDe = (item, xs) => xs.map((u, i) => ({ id: i + 1, item_name: item, code: '1', used: u, week_start: dia(i * 7), on_hand_start: null, on_hand_end: 5, ordered: u, on_hand_end_adjusted: null }));
const evento = (d, invitados, clave, tipo, estado) => ({ dia: d, invitados, estado: estado || 'DEFINITE', error: false, paquetes: [{ clave, nombre: clave, tipo }] });

(async () => {
  const w = montar(), L = w.BarStockUsoLimpio;

  grupo('1 · sin integraciones: sólo conteos');
  let r = L.limpiar(semanas([4, 5, 4, 6, 5, 4, 14]), { producto: 'Vodka' });
  prueba('una semana muy alta recién cerrada espera: no entra en el promedio', cuentan(r).length === 6 && r.notas.length === 1 && r.notas[0].por === 'espera' && r.notas[0].cuenta === null, JSON.stringify(r.notas));
  r = L.limpiar(semanas([4, 5, 4, 6, 5, 4, 14, 5]), { producto: 'Vodka' });
  prueba('si la siguiente vuelve a lo de siempre, cuenta sólo hasta el tope (1.5× 4.5)', cerca(cuentan(r)[6], 6.75) && r.notas[0].por === 'sola', JSON.stringify(r.notas));
  r = L.limpiar(semanas([4, 5, 4, 6, 5, 4, 14, 13]), { producto: 'Vodka' });
  prueba('si se repite es una subida: las dos cuentan enteras', cuentan(r)[6] === 14 && cuentan(r)[7] === 13 && !r.notas.length, JSON.stringify(r.notas));
  r = L.limpiar(semanas([1, 1.2, 0.8, 1, 1, 3.6, 6.8]), { producto: 'Bourbon' });
  prueba('lo que despega (1, 3.6, 6.8) sube desde la segunda semana', cuentan(r)[5] === 3.6 && cuentan(r)[6] === 6.8, JSON.stringify(cuentan(r)));
  r = L.limpiar(semanas([1, 0, 1, 1, 0, 2.9]), { producto: 'Rye' });
  prueba('en algo de poca venta, dos botellas de más no es "muy alta"', !r.notas.length);
  r = L.limpiar(semanas([1, 9, 1, 8, 1, 9]), { producto: 'A saltos' });
  prueba('un producto que va a saltos no se recorta: ya llegó ahí antes', !r.notas.length);
  r = L.limpiar(semanas([4, 5, 20]), { producto: 'Nuevo' });
  prueba('con menos de 4 semanas antes no se juzga', cuentan(r).join() === '4,5,20');
  r = L.limpiar(semanas([5, 5, 5, 5, 1, 0]), { producto: 'Baja' });
  prueba('una semana baja no se toca: bajar sigue igual', cuentan(r).join() === '5,5,5,5,1,0');
  r = L.limpiar(semanas([3, 3, 3, 3, -2]), { producto: 'Rebote' });
  prueba('nunca por debajo de cero', cuentan(r)[4] === 0);
  const des = new Map(Array.from(semanas([4, 5, 4, 6, 5, 4, 14])).reverse());
  prueba('da igual en qué orden lleguen las semanas', L.limpiar(des, {}).notas[0].semana === dia(42));
  prueba('sin TripleSeat no se lee ningún evento', (await L.preparar()) === 0 && !w.pedidas.some(u => /tripleseat/.test(u)));

  grupo('2 · con TripleSeat: su ejemplo, 20 usadas y 6 de fiestas');
  {
    const c = montar({ nombre: 'The Crown Tavern' }), U = c.BarStockUsoLimpio, EP = c.BarStockEventosPedido, B = c.BarStockBarPackages;
    const loc = B.locacionDe('The Crown Tavern');
    const cons = B.CONSUMO[loc].paquetes.consumo.productos;
    const prod = Object.keys(cons).sort((a, b) => cons[b] - cons[a])[0];
    // Cuántos invitados hacen falta para 6 botellas por encima de lo típico.
    const tip = EP.extra({ locacion: loc, desde: dia(42), hasta: dia(49), eventos: [{ dia: dia(44), invitados: 1, paquete: { clave: 'consumo', nombre: 'c' } }] }).todos.find(x => x.producto === prod).tipico;
    const inv = (tip + 6) / cons[prod] * 100;
    c.BarStockRest.leerTodo = async () => [evento(dia(44), inv, 'consumo', 'consumo'), evento(dia(45), 500, 'consumo', 'consumo', 'TENTATIVE'), Object.assign(evento(dia(45), 500, 'consumo', 'consumo'), { error: true })];
    prueba('sólo las confirmadas y leídas', (await U.preparar(dia(56))) === 1);
    const x = U.limpiar(semanas([12, 13, 12, 14, 13, 12, 20]), { producto: prod });
    prueba('20 − 6 = 14: eso es lo normal, y las 2 que pidió de más sí cuentan', cerca(cuentan(x)[6], 14) && cerca(x.notas[0].fiestas, 6) && x.notas[0].por === 'fiestas', JSON.stringify(x.notas));
    prueba('es la MISMA cuenta que suma la orden', cerca(U.fiestasDe(prod, dia(42), dia(49)), EP.extra({ locacion: loc, desde: dia(42), hasta: dia(49), eventos: await EP.pasados({ locacion: loc, desde: dia(0), hasta: dia(56) }) }).productos.find(p => p.producto === prod).extra));
    const y = U.limpiar(semanas([12, 13, 12, 14, 13, 12, 3]), { producto: prod });
    prueba('si las fiestas suman más que lo usado, cero y no menos', cuentan(y)[6] === 0);
    prueba('un producto que no va en las fiestas, igual', U.limpiar(semanas([1, 1, 1, 1, 1, 1, 1]), { producto: 'Otro' }).notas.length === 0);
    const lunes = U.fiestasPorLunes(prod, [dia(35), dia(42)]);
    prueba('por lunes, para lo reciente de Toast', Object.keys(lunes).join() === dia(42) && cerca(lunes[dia(42)], 6), JSON.stringify(lunes));
    c.BARSTOCK_CONFIG.LOCATION_NAME = 'Bar Nuevo';
    prueba('al cambiar de restaurante no se restan las fiestas del otro', U.fiestasDe(prod, dia(42), dia(49)) === 0);
  }

  grupo('3 · Pour·IQ, el de verdad');
  {
    const juega = async (xs, par, op) => {
      const c = montar(Object.assign({ filas: filasDe('Vodka', xs) }, op));
      return (await c.BarStockParIntelligence.getPendingAdjustments([{ item: 'Vodka', code: '1', suggested: par }])).get('Vodka||1');
    };
    const calma = await juega([4, 5, 4, 6, 5, 4], 7), pico = await juega([4, 5, 4, 6, 5, 4, 14], 7), sube = await juega([4, 5, 4, 6, 5, 4, 14, 13], 7);
    prueba('una semana suelta de 14 no mueve la meta ni el promedio', pico.suggestedOptimal === calma.suggestedOptimal && pico.avgUsed === calma.avgUsed && pico.adjustment === 0, JSON.stringify([calma, pico]));
    prueba('…pero sigue sabiendo que son 7 semanas y cuánto cambió', pico.normalWeeks === 7 && pico.trendDelta === 10);
    prueba('…y dice cuál espera', pico.limpio.length === 1 && pico.limpio[0].por === 'espera');
    prueba('a la segunda semana alta sí pide subir', sube.suggestedOptimal > 10 && sube.adjustment === 2, JSON.stringify(sube));
  }

  grupo('4 · si algo falla, sigue con los conteos');
  {
    const c = montar({ nombre: 'The Crown Tavern', filas: filasDe('Vodka', [4, 5, 4, 6, 5, 4]), falla: true });
    const r2 = (await c.BarStockParIntelligence.getPendingAdjustments([{ item: 'Vodka', code: '1', suggested: 7 }])).get('Vodka||1');
    prueba('TripleSeat caído: el par sale igual', r2.status === 'active' && r2.avgUsed > 4, JSON.stringify(r2));
    const v = montar(); delete v.BarStockUsoLimpio;
    prueba('sin el módulo, tampoco se rompe', (await v.BarStockParIntelligence.getPendingAdjustments([{ item: 'X', suggested: 1 }])).size === 1);
  }

  grupo('5 · la orden: lo reciente de Toast también sin fiestas');
  {
    const v = montar(); vm.runInContext(leer('src/pedido.js'), v);
    const P = v.BarStockPedido, porDia = {}, cargados = [];
    for (let i = 0; i < 28; i++) { cargados.push(dia(i)); porDia[dia(i)] = 2; }
    const base = { pouriq: null, hoy: dia(29) };
    const sin = P.demanda(Object.assign({ toast: { porDia, cargados } }, base));
    const con = P.demanda(Object.assign({ toast: { porDia, cargados, fiestas: { [dia(0)]: 4, [dia(7)]: 4, [dia(14)]: 4, [dia(21)]: 4 } } }, base));
    prueba('14 a la semana, 4 de fiestas: 10', sin && con && cerca(sin.semanal, 14) && cerca(con.semanal, 10), JSON.stringify([sin, con]));
    const mas = P.demanda(Object.assign({ toast: { porDia, cargados, fiestas: { [dia(0)]: 99, [dia(7)]: 99, [dia(14)]: 99, [dia(21)]: 99 } } }, base));
    prueba('nunca bajo cero', mas.semanal === 0 && mas.porDia.every(x => x >= 0), JSON.stringify(mas));
  }

  grupo('6 · dónde se carga');
  const html = leer('index.html'), M = (leer('lib/morning-cron.js').match(/const MODULOS = \[([\s\S]*?)\]/) || ['', ''])[1].split(/[',\s]+/);
  prueba('en la app, antes que Pour·IQ', html.indexOf('src/uso-limpio.js') > 0 && html.indexOf('src/uso-limpio.js') < html.indexOf('src/par-intelligence.js'));
  prueba('en el servidor (correo y avisos), también', M.indexOf('uso-limpio') >= 0 && M.indexOf('uso-limpio') < M.indexOf('par-intelligence') && M.includes('eventos-pedido'));
  prueba('Counts usa las mismas semanas que el par', /tipico\(loQueCuenta\(/.test(leer('src/count-insight.js')));
  prueba('Running out quita las fiestas de lo reciente', /fiestasPorLunes/.test(leer('src/run-out.js')));

  console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
  process.exit(mal ? 1 : 0);
})();
