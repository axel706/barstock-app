#!/usr/bin/env node
/*
 * ── Cuánto pedir de lo que Toast vende pocas veces ───────────────────
 *
 * Axel, 2026-12-10, en Running out del teléfono: Smith Hook Cabernet en
 * Crown, ≈0.0, "Out now", "Covered to Sun" y sin "Add to list". En Toast
 * se vendió 14 días de 90: la mediana de CADA día de la semana es 0. La
 * lista lo metía por Pour·IQ (sí se gasta cada semana), pero cuánto pedir
 * salía de esas medianas: "se venden 0 hasta el domingo, pide 0".
 *
 * Con todas las medianas en 0 la cuenta de Toast no sabe nada: cuánto
 * pedir es la de lo que Toast no vende (el par menos lo que hay), la
 * misma que ya usaba shopping-list.sugerido cuando no hay cuenta.
 *
 *   node tools/test-pedir-sin-mediana.js
 */
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

const HOY = new Date().toISOString().slice(0, 10);
const fila = (producto, live, med) => ({ producto, contado: 2, llego: 0, vendido: 2 - live, live, movimiento: true,
  de: [], llegadas: [], viene: [], med, agota: null, enDias: null, margen: 0, hoyVendido: 0 });

(async () => {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/' });
  const w = dom.window;
  global.window = w; global.document = w.document; global.CustomEvent = w.CustomEvent;
  new Function(leer('src/events.js'))();
  new Function(leer('src/run-out.js'))();
  const ahoraDeVerdad = w.BarStockRunOut.ahora;
  w.BarStockRunOut.ahora = async () => ({ estado: 'listo', hoy: HOY, filas: [
    fila('Smith Hook Cabernet Sauvignon', 0, [0, 0, 0, 0, 0, 0, 0]),
    fila('Canal Grando Pinot Grigio', 0.4, [1, 1, 1, 1, 1, 1, 1])
  ] });
  new Function(leer('src/live-cache.js'))();
  new Function(leer('src/shopping-list.js'))();
  w.state = { master: [
    { item: 'Smith Hook Cabernet Sauvignon', code: '', vendor: 'BREAKTHRU', onHand: 2, suggested: 3 },
    { item: 'Canal Grando Pinot Grigio', code: '', vendor: 'WINE MERCHANT', onHand: 2, suggested: 6 }
  ] };
  await w.BarStockLiveCache.cargar();
  const LC = w.BarStockLiveCache, SL = w.BarStockShoppingList;
  const [smith, canal] = w.state.master;

  grupo('1 · Toast lo vende, pero ningún día típico tiene ventas');
  prueba('Toast no cuenta como que lo vende', LC.toastLoVende(smith) === false);
  prueba('la cuenta de Toast no da un número (no dice "pide 0")', LC.pedir(smith) == null, String(LC.pedir(smith)));
  prueba('lo que sale en la pantalla: el par menos lo que hay', SL.sugerido(smith) === 3, String(SL.sugerido(smith)));
  prueba('y con un número dicho ("Running low"), contra ése', SL.sugerido(smith, 1) === 2, String(SL.sugerido(smith, 1)));

  grupo('2 · Lo que Toast vende a diario no cambia');
  prueba('sigue con su cuenta de Toast', LC.toastLoVende(canal) === true && typeof LC.pedir(canal) === 'number' && LC.pedir(canal) > 0, String(LC.pedir(canal)));
  prueba('y la pantalla dice ese mismo número', SL.sugerido(canal) === LC.pedir(canal));

  grupo('3 · El Home del escritorio dice lo mismo que el teléfono');
  const dh = leer('src/desk-home.js');
  prueba('usa el número de la lista de compras, no la cuenta de Toast a secas', /BarStockShoppingList[\s\S]{0,80}sugerido\(x\.r\)/.test(dh) && !/LC\.pedir\(x\.r\)/.test(dh));
  void ahoraDeVerdad;

  console.log('\n' + ok + ' ok · ' + mal + ' mal');
  process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
