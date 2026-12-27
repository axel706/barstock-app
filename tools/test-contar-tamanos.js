#!/usr/bin/env node
/*
 * ── Contar un producto que viene en dos tamaños ──────────────────────
 *
 * Axel, 2026-12-27, sobre contar escribiendo el nombre: "si escribo el
 * nombre no estoy escribiendo el tamaño". Lo que se protege, en el panel:
 *   1. Con un solo tamaño (o sin la migración 065) no sale nada extra.
 *   2. Por nombre viene marcado el que se ordena.
 *   3. Cada botón guarda lo suyo y un Next guarda los dos, a UN producto.
 *   4. El escáner marca el tamaño de su código.
 *   5. Corrigiendo una pasada, el botón le cambia el tamaño.
 *   6. Atrás no guarda nada.
 *
 *   node tools/test-contar-tamanos.js
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const RAIZ = path.join(__dirname, '..');
let ok = 0, mal = 0;
function prueba(n, c, d) { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + JSON.stringify(d) : '')); } }
const grupo = t => console.log('\n' + t);

const ROW = { item: 'Captain Morgan', vendor: 'PLCB', bottleSizeMl: 1000, onHand: 1.85 };
function montar(tamanos) {
  const w = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://x.test/' }).window;
  global.window = w; global.document = w.document; global.localStorage = w.localStorage;
  w.BARSTOCK_CONFIG = { ACCOUNT_ID: 'acct', LOCATION_NAME: 'Test', SUPABASE_URL: 'https://s.test', SUPABASE_KEY: 'k' };
  global.fetch = w.fetch = async () => ({ ok: false, status: 500, json: async () => [], text: async () => '' });
  global.confirm = w.confirm = () => true;
  w.state = { master: [ROW] };
  for (const f of ['bottle-profiles.js', 'count-session.js', 'tamanos.js', 'marcas-zona.js', 'count-panel.js'])
    new w.Function(fs.readFileSync(path.join(RAIZ, 'src', f), 'utf8'))();
  w.BarStockTamanos._poner(tamanos);
  const $ = id => w.document.getElementById(id);
  return { w, $, S: w.BarStockCountSession, P: w.BarStockCountPanel,
    boton: ml => w.document.querySelector('#cpTam [data-tam="' + ml + '"]'),
    puesto: () => { const b = w.document.querySelector('#cpTam .on'); return b && Number(b.dataset.tam); } };
}
const DOS = { hay: true, puestos: { 'Captain Morgan': [750] } };

grupo('Un solo tamaño, o sin la tabla');
for (const [n, d] of [['un solo tamaño', { hay: true }], ['sin la migración', { hay: false, puestos: DOS.puestos }]]) {
  const x = montar(d);
  x.P.open(ROW, null, null, null);
  prueba(n + ': no salen botones', x.$('cpTam').hidden && !x.boton(750));
  prueba(n + ': la cabecera dice el tamaño', /^1 L · was 1\.85/.test(x.$('cpSub').textContent), x.$('cpSub').textContent);
}

grupo('Por nombre, dos tamaños');
{
  const x = montar(DOS);
  x.P.open(ROW, null, null, null);
  prueba('viene marcado el que se ordena', x.puesto() === 1000);
  x.$('cpPlus').click(); x.$('cpPlus').click();
  x.boton(750).click();
  prueba('el otro empieza en cero', x.$('cpSealed').value === '0');
  x.$('cpPlus').click();
  prueba('el total suma los dos', x.$('cpTotal').textContent === '2.75', x.$('cpTotal').textContent);
  prueba('y dice de qué son', /bottles of 1 L/.test(x.$('cpMl').textContent));
  x.boton(1000).click();
  prueba('al volver, lo del litro sigue ahí', x.$('cpSealed').value === '2');
  x.$('cpNext').click();
  const ps = x.S.passesOf('Captain Morgan');
  prueba('un Next guarda los dos', ps.length === 2, ps);
  prueba('la de 750, con su tamaño', ps.some(p => p.sizeMl === 750 && p.sealed === 1));
  prueba('la del litro, como siempre', ps.some(p => !p.sizeMl && p.sealed === 2));
  prueba('a un solo producto', x.S.countedItems().length === 1 && x.S.bottlesFor('Captain Morgan', 1000) === 2.75);
}
{
  const x = montar(DOS);
  x.P.open(ROW, null, null, null);
  x.$('cpPlus').click(); x.boton(750).click(); x.$('cpPlus').click();
  x.$('cpBack').click();
  prueba('atrás no guarda nada', x.S.passesOf('Captain Morgan').length === 0);
  x.P.open(ROW, null, null, null);
  prueba('y al volver a abrir no queda nada a medias', x.$('cpTotal').textContent === '0');
}

grupo('Escaneando');
{
  const x = montar(DOS);
  x.P.open(ROW, null, '222', 750);
  prueba('el código marca su tamaño', x.puesto() === 750 && !!x.boton(750).querySelector('.ti-barcode'));
  x.$('cpPlus').click(); x.$('cpNext').click();
  prueba('y suma 0.75', x.S.bottlesFor('Captain Morgan', 1000) === 0.75);
  x.P.open(ROW, null, '333', 1750);
  prueba('un tamaño que nadie había puesto también sale', x.puesto() === 1750);
}

grupo('Corregir una pasada');
{
  const x = montar(DOS);
  x.S.addPass('Captain Morgan', 1, [], null, '');
  x.P.open(ROW, null, null, null);
  x.$('cpTotalBtn').click();
  x.w.document.querySelector('[data-fix="0"]').click();
  x.boton(750).click();
  prueba('conserva lo contado', x.$('cpSealed').value === '1');
  x.$('cpNext').click();
  const ps = x.S.passesOf('Captain Morgan');
  prueba('y le cambia el tamaño', ps.length === 1 && ps[0].sizeMl === 750, ps);
}

console.log('\n' + ok + ' bien, ' + mal + ' mal');
process.exit(mal ? 1 : 0);
