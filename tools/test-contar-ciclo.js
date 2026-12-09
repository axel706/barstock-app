#!/usr/bin/env node
/*
 * ── Contar comprueba el ciclo, sin depender del botón viejo ──────────
 *
 * Antes de contar, la app mira si el ciclo de esta semana está abierto:
 * contar sin haber puesto el on hand a cero mezcla lo de esta semana con
 * lo de la anterior, y el resultado parece correcto porque los números
 * existen. Esa comprobación vivía SÓLO en el clic de #takeInventoryBtn,
 * el botón de la tabla de Inventory de antes (escondida), y los Count
 * del escritorio (la barra lateral y el header de Inventory) le hacían
 * clic. Sin ese botón, Count no hacía nada.
 *
 * Paso 2 de "Quitar la estructura vieja de Inventory" (CLAUDE.md,
 * 2026-12-05): la comprobación es `BarStockScanCount.contar()`, el botón
 * la llama y los Count del escritorio también, directamente. Aquí se
 * prueba la de verdad (src/scan-count.js entero), no una copia.
 *
 *   node tools/test-contar-ciclo.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const RAIZ = path.join(__dirname, '..');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);
const SRC = fs.readFileSync(path.join(RAIZ, 'src/scan-count.js'), 'utf8');

const LUNES = new Date('2026-11-30T05:00:00Z');
// conBoton: si el HTML trae el botón viejo. inicio: cuándo se abrió el
// ciclo (null, nunca). empezado: si hay un conteo a medias. acepta: lo
// que contesta el confirm.
function armar({ conBoton = true, inicio = null, empezado = false, acepta = false } = {}) {
  const w = new JSDOM('<body>' + (conBoton ? '<button id="takeInventoryBtn" style="display:none"></button>' : '') + '</body>',
    { runScripts: 'outside-only', url: 'https://app.example/' }).window;
  w.BarStockCycle = { startedAt: () => inicio };
  w.BarStockWeek = { weekOf: () => LUNES };
  w.BarStockCountSession = { exists: () => empezado };
  const r = { preguntas: 0, abiertos: 0, w };
  w.confirm = () => { r.preguntas++; return acepta; };
  w.eval(SRC);
  if (w.BarStockScanCount) w.BarStockScanCount.open = () => { r.abiertos++; };
  return r;
}

grupo('1. La comprobación es una función del escáner');
{
  const r = armar();
  prueba('BarStockScanCount.contar existe', typeof r.w.BarStockScanCount.contar === 'function');
  const s = armar({ conBoton: false });
  prueba('también sin el botón viejo en el HTML', typeof s.w.BarStockScanCount.contar === 'function');
}

grupo('2. Lo que comprueba (sin el botón en el HTML)');
{
  const llamar = (r) => { if (typeof r.w.BarStockScanCount.contar === 'function') r.w.BarStockScanCount.contar(); return r; };
  let r = llamar(armar({ conBoton: false, inicio: null, acepta: false }));
  prueba('ciclo sin abrir: pregunta', r.preguntas === 1, r.preguntas);
  prueba('   y si dice que no, no abre el escáner', r.abiertos === 0, r.abiertos);
  r = llamar(armar({ conBoton: false, inicio: null, acepta: true }));
  prueba('   y si dice que sí, lo abre', r.abiertos === 1, r.abiertos);
  r = llamar(armar({ conBoton: false, inicio: new Date('2026-11-23T05:00:00Z'), acepta: false }));
  prueba('ciclo de la semana pasada: también pregunta', r.preguntas === 1 && r.abiertos === 0, r.preguntas + '/' + r.abiertos);
  r = llamar(armar({ conBoton: false, inicio: new Date('2026-11-30T23:00:00Z') }));
  prueba('ciclo de esta semana abierto: abre sin preguntar', r.preguntas === 0 && r.abiertos === 1, r.preguntas + '/' + r.abiertos);
  r = llamar(armar({ conBoton: false, inicio: null, empezado: true }));
  prueba('un conteo a medias: lo retoma sin preguntar', r.preguntas === 0 && r.abiertos === 1, r.preguntas + '/' + r.abiertos);
}

grupo('3. El botón viejo, mientras exista, hace lo mismo');
{
  const r = armar({ conBoton: true, inicio: new Date('2026-11-30T23:00:00Z') });
  const b = r.w.document.getElementById('takeInventoryBtn');
  prueba('se enseña', b.style.display === '');
  b.click();
  prueba('su clic abre el escáner', r.abiertos === 1, r.abiertos);
  const s = armar({ conBoton: true, inicio: null, acepta: false });
  s.w.document.getElementById('takeInventoryBtn').click();
  prueba('y pregunta igual con el ciclo sin abrir', s.preguntas === 1 && s.abiertos === 0, s.preguntas + '/' + s.abiertos);
}

grupo('4. Los Count del escritorio la llaman a ella, no al botón');
{
  const SHELL = fs.readFileSync(path.join(RAIZ, 'src/desk-shell.js'), 'utf8');
  const INV = fs.readFileSync(path.join(RAIZ, 'src/desk-inventory.js'), 'utf8');
  prueba('desk-shell no busca #takeInventoryBtn', !/takeInventoryBtn/.test(SHELL));
  prueba('desk-inventory no busca #takeInventoryBtn', !/takeInventoryBtn/.test(INV));
  // Lo que hacen al tocarlas lo prueban test-armazon-escritorio y
  // test-inventario-escritorio, sin el botón en el HTML.
  prueba('los dos llaman a BarStockScanCount.contar', [SHELL, INV].every(t => /window\.BarStockScanCount;[^\n]*\.contar\(\)/.test(t) || /window\.BarStockScanCount;\s*\n\s*if \(S && typeof S\.contar === 'function'\) S\.contar\(\)/.test(t)));
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
