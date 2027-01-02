#!/usr/bin/env node
/*
 * ── Excel, PDF y JPG sólo al usarlos (src/librerias.js; 2026-12-16) ──
 *
 * xlsx, jspdf, autotable y html2canvas iban en el <head> como <script>
 * normales: ~1 MB que el teléfono bajaba y compilaba en cada arranque.
 * Lo que no puede volver a pasar:
 *
 *   1. Que vuelvan al <head> (o a cualquier <script> del index).
 *   2. Que alguien use XLSX, jsPDF o html2canvas sin pedirlas antes.
 *   3. Que librerias.js cargue DESPUÉS de quien la usa.
 *   4. Que con la librería ya cargada, lo que era síncrono deje de serlo
 *      (el clic del usuario tiene que seguir vivo para la descarga).
 *   5. Que un fallo de red deje la exportación rota hasta recargar.
 *   6. Que cambien las versiones de las librerías.
 *
 * Sin jsdom: un document de mentira basta para ver qué <script> pide.
 *
 *   node tools/test-librerias.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);
const esperar = (ms) => new Promise(r => setTimeout(r, ms || 0));

const INDEX = leer('index.html');
const scripts = [...INDEX.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)].map(m => m[1]);

grupo('1. Nada de Excel ni PDF en el index');
for (const lib of ['xlsx', 'jspdf', 'autotable', 'html2canvas']) {
  prueba(lib + ' no va en ningún <script> del index', !scripts.some(s => s.toLowerCase().includes(lib)), scripts.filter(s => s.toLowerCase().includes(lib)).join(' '));
}
prueba('librerias.js sí, con su versión', scripts.some(s => /^src\/librerias\.js\?v=/.test(s)));

grupo('1b. La letra, sin @import en cadena (2026-12-16)');
{
  // Manrope iba en un @import de theme.css: el navegador sólo la veía al
  // terminar de bajar esa hoja. Ahora va en el index, antes que ella.
  const tema = leer('styles/theme.css').replace(/\/\*[\s\S]*?\*\//g, '');
  prueba('theme.css no trae ningún @import', !/@import/.test(tema));
  const iM = INDEX.indexOf('family=Manrope'), iT = INDEX.indexOf('styles/theme.css');
  prueba('el index pide Manrope antes de theme.css', iM > 0 && iM < iT);
  prueba('con preconnect a las dos direcciones de Google Fonts',
    /rel="preconnect" href="https:\/\/fonts\.googleapis\.com"/.test(INDEX) && /rel="preconnect" href="https:\/\/fonts\.gstatic\.com" crossorigin/.test(INDEX));
}

grupo('2. Quien las usa, las pide antes');
const USOS = {
  'src/order-export.js': ['xlsx', 'canvas', 'pdf'],
  'src/file-import.js': ['xlsx'],
  'src/count-export.js': ['pdf', 'xlsx'],
  'src/groceries-pdf.js': ['pdf'],
  'src/order-sheet.js': ['pdf'],
  'src/pour-tests-pdf.js': ['pdf'],
  'src/cost-report.js': ['pdf'],
  'src/email-order.js': ['pdf']
};
for (const [f, libs] of Object.entries(USOS)) {
  const s = leer(f);
  for (const l of libs) {
    prueba(f + ' pide ' + l, new RegExp("(cargar|conLib|con)\\('" + l + "'").test(s));
  }
}
// Cualquier otro archivo que empiece a usarlas tiene que entrar en USOS.
const src = fs.readdirSync(path.join(RAIZ, 'src')).filter(f => f.endsWith('.js')).map(f => 'src/' + f);
const sinComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map(l => l.replace(/\/\/.*$/, '')).join('\n');
const usan = src.filter(f => f !== 'src/librerias.js' && /\bXLSX\.|window\.XLSX|window\.jspdf|\bhtml2canvas\(/.test(sinComentarios(leer(f))));
prueba('nadie más las usa sin estar en esta lista', usan.every(f => USOS[f]), usan.filter(f => !USOS[f]).join(' '));

grupo('3. Antes que quien la usa');
const pos = (f) => scripts.findIndex(s => s.split('?')[0] === f);
const L = pos('src/librerias.js');
for (const f of Object.keys(USOS)) prueba('antes que ' + f, L >= 0 && pos(f) > L, L + ' / ' + pos(f));

// ── Un document de mentira: apunta qué <script> se piden ─────────────
function ventana({ falla } = {}) {
  const pedidos = [];
  const w = { pedidos, setTimeout, clearTimeout, alertas: [], estados: [] };
  w.alert = (m) => w.alertas.push(m);
  w.setStatus = (m) => w.estados.push(m);
  w.document = {
    createElement: () => ({ remove() {} }),
    head: {
      appendChild(s) {
        pedidos.push(s.src);
        setTimeout(() => {
          if (falla && falla(s.src)) return s.onerror && s.onerror();
          if (/xlsx/.test(s.src)) w.XLSX = { utils: {} };
          if (/jspdf\.umd/.test(s.src)) { const J = function () {}; J.API = {}; w.jspdf = { jsPDF: J }; }
          if (/autotable/.test(s.src)) w.jspdf.jsPDF.API.autoTable = function () {};
          if (/html2canvas/.test(s.src)) w.html2canvas = function () {};
          s.onload && s.onload();
        }, 1);
      }
    }
  };
  w.window = w;
  vm.runInNewContext(leer('src/librerias.js'), w, { filename: 'librerias.js' });
  return w;
}

(async () => {
  grupo('4. Se piden una vez, en orden, y lo síncrono sigue síncrono');
  const w = ventana();
  const B = w.BarStockLibs;
  prueba('al cargar el archivo no pide nada', w.pedidos.length === 0, w.pedidos.join(' '));
  const p1 = B.cargar('pdf'), p2 = B.cargar('pdf');
  await Promise.all([p1, p2]);
  prueba('PDF: jspdf y luego autotable, una sola vez', w.pedidos.length === 2 && /jspdf\.umd/.test(w.pedidos[0]) && /autotable/.test(w.pedidos[1]), w.pedidos.join(' '));
  await B.cargar('pdf');
  prueba('ya cargada, no se vuelve a pedir', w.pedidos.length === 2);
  let corrio = 'no';
  const r = B.con('pdf', () => { corrio = 'sí'; return true; });
  prueba('con() corre en el acto si ya está, y devuelve lo mismo', corrio === 'sí' && r === true);
  const r2 = B.con('xlsx', () => 'hecho');
  prueba('sin ella, con() devuelve una promesa', r2 && typeof r2.then === 'function');
  prueba('… que corre la función al llegar', (await r2) === 'hecho' && w.pedidos.some(u => /xlsx/.test(u)));
  await B.cargar('canvas');
  prueba('canvas: html2canvas', w.pedidos.some(u => /html2canvas/.test(u)));

  grupo('5. Sin conexión: lo dice, y el siguiente clic lo vuelve a intentar');
  let caida = true;
  const w2 = ventana({ falla: () => caida });
  let err = '';
  try { await w2.BarStockLibs.cargar('xlsx'); } catch (e) { err = e.message; }
  prueba('el error dice qué no cargó', /Excel library did not load/.test(err), err);
  const r3 = await w2.BarStockLibs.con('xlsx', () => 'no debía');
  prueba('con(): false, un aviso y la línea de estado', r3 === false && w2.alertas.length === 1 && w2.estados.length === 1);
  caida = false;
  await w2.BarStockLibs.cargar('xlsx');
  prueba('vuelta la red, carga', !!w2.XLSX && w2.pedidos.filter(u => /xlsx/.test(u)).length === 3);

  grupo('5b. Una prueba con su librería de mentira no dispara descargas');
  const w3 = ventana();
  w3.jspdf = { jsPDF: function () {} };
  await w3.BarStockLibs.cargar('pdf');
  prueba('un jsPDF sin API vale como cargado', w3.pedidos.length === 0);

  grupo('6. Las mismas versiones de antes');
  const U = w.BarStockLibs.URLS;
  prueba('xlsx 0.18.5', /xlsx@0\.18\.5\/dist\/xlsx\.full\.min\.js$/.test(U.xlsx[0]));
  prueba('jspdf 2.5.1 y autotable 3.8.2', /jspdf@2\.5\.1\/dist\/jspdf\.umd\.min\.js$/.test(U.pdf[0]) && /jspdf-autotable@3\.8\.2\//.test(U.pdf[1]));
  prueba('html2canvas 1.4.1', /html2canvas@1\.4\.1\/dist\/html2canvas\.min\.js$/.test(U.canvas[0]));

  console.log('\n' + ok + ' ok, ' + mal + ' mal');
  process.exit(mal ? 1 : 0);
})();
