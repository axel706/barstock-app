#!/usr/bin/env node
/*
 * ── Nada de Toast toca el conteo ─────────────────────────────────────
 *
 * Axel, 2026-11-11, antes de mandar el motor a producción: "el conteo,
 * los datos actuales es lo que me preocupa, porque al final del día todo
 * esto va a requerir prueba y error". El "deberías tener" es un número
 * aparte que se calcula al vuelo: nunca se guarda en el conteo. Este test
 * hace que eso no dependa del cuidado de quien escriba la próxima pieza.
 *
 * Revisa TODO lo de Toast (las piezas de la app, las del servidor y la
 * herramienta de consola; las que se añadan con "toast" en el nombre
 * entran solas) y falla si alguna:
 *   1. escribe (POST, PATCH, PUT, DELETE, upsert) en una tabla del
 *      conteo: inventory_items, inventory_snapshots, count_sessions,
 *      cycle_periods, inventory_backups, item_barcodes, o en locations
 *      (ahí viven la apertura del ciclo y el conteo activo);
 *   2. llama a lo que escribe el inventario o abre un ciclo
 *      (replaceInventoryMaster, saveSnapshot, runCycle,
 *      marcarCicloAbierto, touchWeeklyReset...);
 *   3. asigna onHand / on_hand.
 * Leer sí puede: lo contado es el punto de partida del estimado.
 *
 * UNA excepción (Axel, 2026-12-02, al pedir que conectar Toast no fuera a
 * mano en Supabase): escribir en locations un cuerpo que es SÓLO
 * { toast_restaurant_guid: … }, el enlace del restaurante. Cualquier otra
 * columna en ese cuerpo (el ciclo, el conteo activo) sigue fallando, y el
 * grupo del final lo comprueba.
 *
 *   node tools/test-toast-no-toca-conteo.js
 */
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}

// src/toast.js son los avisos de la app (BarStockToast), no Toast el
// sistema de ventas: no entra.
const ARCHIVOS = [
  ...fs.readdirSync(path.join(RAIZ, 'src')).filter(f => /^(mobile-)?toast-.*\.js$/.test(f)).map(f => 'src/' + f),
  'src/bottle-search.js', 'src/dev-panel.js',
  // El LIVE y el reparto que usa: leen el conteo, nunca lo escriben.
  'src/live-stock.js', 'src/order-receipts.js', 'src/run-out.js', 'src/live-cache.js',
  // El esperado: guarda el LIVE junto a lo contado, en sus propias tablas.
  'src/live-expected.js',
  // Live vs count, para el correo del lunes: sólo lee lo guardado.
  'src/live-diagnostico.js',
  // La verificación: escribe sólo en stock_checks, nunca en on_hand.
  'src/stock-checks.js',
  // La lista de compras y su pantalla: sólo shopping_list y stock_checks.
  'src/shopping-list.js', 'src/mobile-running-out.js',
  ...fs.readdirSync(path.join(RAIZ, 'lib')).filter(f => /^toast.*\.js$/.test(f)).map(f => 'lib/' + f),
  'tools/toast.js'
];
// Para comprobar el propio test: `node tools/test-toast-no-toca-conteo.js archivo.js`
// revisa sólo ese archivo.
const lista = process.argv[2] ? [process.argv[2]] : ARCHIVOS;

const TABLAS = ['inventory_items', 'inventory_snapshots', 'count_sessions', 'cycle_periods', 'inventory_backups', 'item_barcodes', 'locations'];
const FUNCIONES = ['replaceInventoryMaster', 'updateInventoryItem', 'createInventoryItem', 'deleteInventoryItem', 'resetInventory',
  'saveSnapshot', 'completeSnapshot', 'runCycle', 'marcarCicloAbierto', 'touchWeeklyReset', 'rebuildPlacedOrdersFromHistory'];
const sinComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

prueba('revisa las piezas de Toast que hay', lista.length >= 10 || !!process.argv[2], lista.join(', '));

// El enlace del restaurante: un cuerpo con esa sola clave.
const SOLO_ENLACE = /body\s*:\s*JSON\.stringify\(\s*\{\s*toast_restaurant_guid\s*:\s*[\w.]+\s*\}\s*\)/;
function problemasDe(s) {
  const problemas = [];
  for (const t of TABLAS) {
    let i = -1;
    while ((i = s.indexOf(t, i + 1)) >= 0) {
      // La sentencia de la petición: desde el nombre de la tabla hasta el
      // cierre de la llamada. Si en ella hay un método que escribe, es una
      // escritura a esa tabla.
      const tramo = s.slice(i, i + 400).split(/\)\s*;/)[0];
      if (/method\s*:\s*['"`](POST|PATCH|PUT|DELETE)['"`]|\.(insert|update|upsert|delete)\s*\(/i.test(tramo)) {
        if (t === 'locations' && SOLO_ENLACE.test(tramo) && (tramo.match(/body\s*:/g) || []).length === 1) continue;
        problemas.push('escribe en ' + t);
      }
    }
    if (new RegExp("\\.from\\(\\s*['\"`]" + t + "['\"`]\\s*\\)[\\s\\S]{0,200}?\\.(insert|update|upsert|delete)\\s*\\(").test(s)) problemas.push('escribe en ' + t + ' (cliente)');
  }
  for (const fn of FUNCIONES) if (new RegExp('\\b' + fn + '\\s*\\(').test(s)) problemas.push('llama a ' + fn);
  if (/\.onHand\s*=[^=]|\bon_hand\s*:/.test(s)) problemas.push('asigna onHand / on_hand');
  return problemas;
}

for (const f of lista) {
  const problemas = problemasDe(sinComentarios(fs.readFileSync(path.resolve(RAIZ, f), 'utf8')));
  prueba(f + ': no toca el conteo', !problemas.length, [...new Set(problemas)].join(', '));
}

// La excepción, y sólo ella.
if (!process.argv[2]) {
  const W = (cuerpo) => "await sb('locations?id=eq.' + loc, { method: 'PATCH', headers: sbH(), body: JSON.stringify(" + cuerpo + ") });";
  prueba('el enlace del restaurante sí puede escribirse', !problemasDe(W('{ toast_restaurant_guid: otro }')).length);
  prueba('…pero con otra columna en el cuerpo, no', problemasDe(W('{ toast_restaurant_guid: otro, weekly_reset_at: x }')).length > 0);
  prueba('…ni otra columna sola', problemasDe(W('{ counting_since: null }')).length > 0);
  prueba('…ni un cuerpo armado aparte', problemasDe("await sb('locations?id=eq.' + loc, { method: 'PATCH', body: cuerpo });").length > 0);
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
