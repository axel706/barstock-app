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
 *   7. Corrigiendo el código a mitad del conteo, lo que se mueve a otro
 *      producto conserva el tamaño de cada botella, su zona y sus
 *      abiertas; y el código también. Se perdía (Axel: "Sí, arréglalo").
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

// ── El código estaba en el producto que no era ────────────────────────
// `de` es el producto equivocado y `a` el bueno. Se cuenta, se abre "Wrong
// product?", se escoge el bueno y se mueve lo contado.
const espera = (ms) => new Promise(r => setTimeout(r, ms));
async function corregir(de, a, tamanos, contar, tamCodigo, mover) {
  const x = montar(tamanos);
  x.w.state.master = [de, a];
  const env = [], mapa = [];
  global.fetch = x.w.fetch = async (u, o) => {
    if (o && o.method === 'POST') env.push({ u: String(u), b: JSON.parse(o.body)[0] });
    return { ok: true, status: 200, json: async () => [], text: async () => '' };
  };
  x.w.BarStockScanCount = { learnedSize: () => null, forget: (...q) => mapa.push(['forget', q[0]]),
    setLearnedSize: (u, ml) => mapa.push(['tam', u, ml]) };
  new x.w.Function(fs.readFileSync(path.join(RAIZ, 'src', 'barcode-fix.js'), 'utf8'))();
  contar(x.S);
  x.P.open(de, null, '111', tamCodigo);
  x.$('cpUpcFix').click();
  [...x.w.document.querySelectorAll('#bfList [data-item]')].find(b => b.dataset.item === a.item).click();
  await espera(30);
  const b = x.$(mover === false ? 'bfLeave' : 'bfMove');
  if (b) b.click();
  await espera(120);
  const cod = env.find(e => /item_barcodes/.test(e.u));
  const res = { codigo: cod && cod.b, mapa, ps: x.S.passesOf(a.item), quedan: x.S.passesOf(de.item).length,
    botellas: Math.round(x.S.bottlesFor(a.item, a.bottleSizeMl) * 1000) / 1000, cab: x.$('cpSub').textContent };
  // Fuera de lo que se imprime si falla: es la ventana entera.
  return Object.defineProperty(res, 'x', { value: x });
}
const LITRO = { item: 'Titos', vendor: 'V', bottleSizeMl: 1000, onHand: 0 }, SET = { item: 'Makers', vendor: 'V', bottleSizeMl: 750, onHand: 0 };
const OTRO750 = { item: 'Jameson', vendor: 'V', bottleSizeMl: 750, onHand: 0 };
const UNO = { hay: true }, DOSL = { hay: true, puestos: { Titos: [750] } }, DOSM = { hay: true, puestos: { Makers: [1000] } };

(async () => {
  grupo('Corrigiendo el código: lo contado se mueve con su tamaño');
  let r = await corregir(SET, OTRO750, UNO, S => { S.addPass('Makers', 2, [0.5], 1000, 'Closet'); S.addPass('Makers', 1, [0.25], null, 'Main Bar'); }, 1000);
  prueba('las de 1 L siguen siendo de 1 L, abierta incluida', r.botellas === 4.583, r);
  prueba('cada pasada con su tamaño', r.ps.length === 2 && r.ps[0].sizeMl === 1000 && r.ps[0].opens[0] === 0.5 && !r.ps[1].sizeMl, r.ps);
  prueba('y con su zona', r.ps.length === 2 && r.ps[0].zona === 'Closet' && r.ps[1].zona === 'Main Bar', r.ps);
  prueba('en el equivocado no queda nada', r.quedan === 0);
  prueba('el código guarda su litro', r.codigo.item_name === 'Jameson' && r.codigo.size_ml === 1000, r.codigo);
  prueba('y el panel se abre contando de 1 L', /1 L/.test((r.x.w.document.querySelector('#cpTam .on') || {}).textContent || ''), r.cab);

  r = await corregir(LITRO, SET, DOSL, S => S.addPass('Titos', 2, [0.5], null, ''), null);
  prueba('de uno que se ordena en 1 L a uno de 750: 2.5 litros son 3.33', r.botellas === 3.333 && r.ps[0].sizeMl === 1000, r);
  prueba('y su código dice 1 L', r.codigo.size_ml === 1000 && r.mapa.some(m => m[0] === 'tam' && m[2] === 1000), r);
  r = await corregir(SET, LITRO, DOSM, S => S.addPass('Makers', 2, [0.5], null, ''), null);
  prueba('al revés: 2.5 de 750 son 1.875 de litro', r.botellas === 1.875 && r.ps[0].sizeMl === 750, r);
  r = await corregir(SET, LITRO, UNO, S => S.addPass('Makers', 1, [0.5], 1000, ''), 1000);
  prueba('de 1 L a uno que se ordena en 1 L: como siempre, sin tamaño propio', r.botellas === 1.5 && !r.ps[0].sizeMl, r);

  grupo('Corrigiendo el código: con un solo tamaño, como siempre');
  r = await corregir(SET, OTRO750, UNO, S => S.addPass('Makers', 2, [0.5], null, ''), null);
  prueba('2.5 siguen siendo 2.5', r.botellas === 2.5 && !r.ps[0].sizeMl, r);
  prueba('al código no se le inventa un tamaño', !('size_ml' in r.codigo) && !r.mapa.some(m => m[0] === 'tam'), r);
  r = await corregir(LITRO, SET, UNO, S => S.addPass('Titos', 2, [], null, ''), null);
  prueba('nadie dijo de qué tamaño era: manda el producto bueno', r.botellas === 2 && !r.ps[0].sizeMl && !('size_ml' in r.codigo), r);

  grupo('Corrigiendo el código: sin mover o sin nada contado');
  r = await corregir(SET, OTRO750, UNO, S => S.addPass('Makers', 2, [], 1000, ''), 1000, false);
  prueba('dejarlo no mueve nada', r.ps.length === 0 && r.quedan === 1);
  r = await corregir(SET, OTRO750, UNO, () => {}, 1000);
  prueba('recién escaneada, lo que se cuente después es de 1 L', /1 L/.test((r.x.w.document.querySelector('#cpTam .on') || {}).textContent || ''), r.cab);

  console.log('\n' + ok + ' bien, ' + mal + ' mal');
  process.exit(mal ? 1 : 0);
})();
