#!/usr/bin/env node
/*
 * ── Exportar un conteo: PDF y Excel (count-export.js; Axel 2026-12-07) ──
 *
 * Lámina "Count export": PDF opción A, Excel de dos hojas, el botón en el
 * escritorio D2 (Export azul, la acción de la sección) y en el teléfono T2
 * (⤓ en la banda, en lugar de la campana, en cristal azul). Lo que no
 * puede volver a pasar:
 *
 *   1. Arrived es lo que el Live sabía al CERRAR (live_expected), no se
 *      recalcula al exportar; y va con Ordered al lado (decisión 1).
 *   2. Lo que Toast no vende va al final, con Used y sin diferencia
 *      (decisión 2).
 *   3. Un conteo sin ciclo (antes del 15 de noviembre) sólo con Started,
 *      Ordered y Counted (decisión 3).
 *   4. Sin el permiso "Money", ninguna columna de dinero (decisión 4).
 *   5. El PDF del conteo y el Cost Report tienen UNA cabecera.
 *   6. En el PDF no entra lo que su letra no dibuja (→, −).
 *   7. Los dos botones, donde Axel los eligió; la campana vuelve al salir.
 *
 *   node tools/test-count-export.js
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
const esperar = (ms) => new Promise(r => setTimeout(r, ms || 0));

const INDEX = leer('index.html');
const fin = (d) => new Date(Date.parse(d + 'T02:30:00Z')).toISOString();
const SES = [{ id: 1, week_key: '2026-11-16', finished_at: fin('2026-11-17'), active_ms: 78 * 60000, items: 188 },
  { id: 2, week_key: '2026-11-23', finished_at: fin('2026-11-24'), active_ms: 72 * 60000, items: 190 }];
const CIC = [{ id: 'c1', cycle_start: fin('2026-11-17'), cycle_end: fin('2026-11-24'), end_day: '2026-11-23', status: 'final', unconverted: [] }];
// Tito's: llegaron 12 según el Live al cerrar, aunque se pidieron 14.
const F = [{ cycle_id: 'c1', item_name: "Tito's", start_count: 8, arrived: 12, sold: 9.4, counted: 8, expected: 10.6, difference: -2.6, unit_price: 24, in_toast: true, checked: null },
  { cycle_id: 'c1', item_name: 'Aperol', start_count: 3, arrived: 6, sold: 4.1, counted: 4.9, expected: 4.9, difference: 0, unit_price: 20, in_toast: true, checked: null },
  // Dad's Hat: Toast no lo vende.
  { cycle_id: 'c1', item_name: "Dad's Hat", start_count: 2, arrived: 1, sold: 0, counted: 1.5, expected: 0, difference: 0, unit_price: 30, in_toast: false, checked: null }];
const FO = [{ week_start: '2026-11-16', item_name: "Tito's", on_hand_start: 8, ordered: 14 }, { week_start: '2026-11-23', item_name: "Tito's", on_hand_start: 8 },
  { week_start: '2026-11-16', item_name: 'Aperol', on_hand_start: 3, ordered: 6 }, { week_start: '2026-11-23', item_name: 'Aperol', on_hand_start: 4.9 },
  { week_start: '2026-11-16', item_name: "Dad's Hat", on_hand_start: 2, ordered: 1 }, { week_start: '2026-11-23', item_name: "Dad's Hat", on_hand_start: 1.5 }];
const MASTER = [{ item: "Tito's", value: 24, suggested: 6, vendor: 'SOUTHERN' }, { item: 'Aperol', value: 20, suggested: 4, vendor: 'BREAKTHRU' }, { item: "Dad's Hat", value: 30, suggested: 2, vendor: 'LOOP' }];

function ventana(cuerpo) {
  const dom = new JSDOM('<!doctype html>' + cuerpo, { url: 'https://x.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.BARSTOCK_CONFIG = { LOCATION_NAME: 'Crown Tavern' };
  w.scrollTo = () => {};
  w.BarStockCountFinish = { MINIMO_PARA_COMPARAR: 300000, comparar: (a, b) => (a < b ? Math.round((b - a) / 60000) + ' min faster' : Math.round((a - b) / 60000) + ' min slower') };
  w.BarStockCountSession = { fmtDur: (ms) => Math.round(ms / 60000) + ' min' };
  w.BarStockRest = { leerTodo: async (r) => (r.startsWith('count_sessions') ? SES.slice().reverse() : r.startsWith('live_expected_cycles') ? CIC : r.startsWith('live_expected?') ? F : r.startsWith('inventory_snapshots') ? FO : []) };
  w.BarStockInventoryCloud = { fetchLocationId: async () => 'L1' };
  w.state = { master: MASTER };
  w.fetch = () => Promise.resolve({ ok: true, text: async () => '[]' });
  return w;
}

(async () => {
  grupo('0. Su sitio y su orden de carga');
  const i = (f) => INDEX.indexOf(f);
  prueba('count-export y pdf-cabecera en el index', i('src/count-export.js') > 0 && i('src/pdf-cabecera.js') > 0);
  prueba('después de count-report y pdf-cabecera (los usa)', i('src/count-report.js') < i('src/count-export.js') && i('src/pdf-cabecera.js') < i('src/count-export.js'));
  prueba('antes de quien lo abre (desk-counts, mobile-counts)', i('src/count-export.js') < i('src/desk-counts.js') && i('src/count-export.js') < i('src/mobile-counts.js'));
  prueba('pdf-cabecera antes del Cost Report', i('src/pdf-cabecera.js') < i('src/cost-report.js'));
  const CRsrc = leer('src/cost-report.js');
  prueba('el Cost Report usa la cabecera compartida, no su copia', /BarStockPdfCabecera\.dibujar\(pdf, \{ location, titulo: 'COST REPORT'/.test(CRsrc) && !/pdf\.text\('BarStock'/.test(CRsrc));
  prueba('count-export sólo lee: nada de fetch ni de escribir', !/fetch\(|BarStockRest|method:/.test(leer('src/count-export.js')));

  const w = ventana('<body class="dk"><div class="wrap"></div></body>');
  w.BarStockDeskHeader = {
    registrar: (s, spec) => { w.__spec = spec; }, refrescar: () => {}, abiertoMenu: () => false, cerrarMenu: () => {},
    menu: (t, items) => { w.__menu = items; },
    campo: (o) => `<span data-campo="${o.id}"></span>`, boton: (o) => `<span data-acc="${o.acc}" data-tono="${o.tono || ''}" data-apagado="${o.apagado ? 1 : ''}"></span>`, vacio: () => '<span data-vacio></span>'
  };
  for (const f of ['src/live-diagnostico.js', 'src/count-report.js', 'src/pdf-cabecera.js', 'src/count-export.js', 'src/desk-counts.js']) w.eval(leer(f));
  const CR = w.BarStockCountReport, X = w.BarStockCountExport;
  const base = await CR.lista();
  const rep = await CR.reporte('2026-11-23', base);

  grupo('1. Ordered y Arrived, las dos; Arrived es el guardado al cerrar');
  const tito = rep.filas.find(x => x.item === "Tito's");
  prueba('cada fila lleva lo pedido (la fila de Pour·IQ de la semana del ciclo)', tito.pedido === 14, String(tito.pedido));
  prueba('y su proveedor y su precio', tito.vendor === 'SOUTHERN' && tito.precio === 24);
  const H = X.hojaProductos(rep);
  const col = (t) => H.aoa[0].indexOf(t);
  const filaDe = (n) => H.aoa.find(r => r[0] === n);
  prueba('el Excel lleva Ordered y Arrived', col('Ordered') > 0 && col('Arrived') > 0);
  prueba('Arrived = lo que guardó el cierre (12), no lo pedido (14)', filaDe("Tito's")[col('Arrived')] === 12 && filaDe("Tito's")[col('Ordered')] === 14);
  prueba('los números van como NÚMEROS, no como texto', typeof filaDe("Tito's")[col('Diff (btl)')] === 'number' && filaDe("Tito's")[col('Diff (btl)')] === -2.6);
  prueba('Used = started + arrived − counted', filaDe("Tito's")[col('Used')] === 12);
  prueba('un producto sin lo pedido no dice 0: va vacío', X.usado({ tenia: null, contado: 1 }) === null);

  grupo('2. Lo que Toast no vende, al final, con Used y sin diferencia');
  const P = X.partes(rep);
  prueba('Dad\'s Hat va aparte (fuera) y no entre lo de Toast', P.fuera.some(x => x.item === "Dad's Hat") && !P.principal.some(x => x.item === "Dad's Hat"));
  const dh = filaDe("Dad's Hat");
  prueba('en el Excel, después de todo lo de Toast', H.aoa.indexOf(dh) > H.aoa.indexOf(filaDe("Tito's")) && H.aoa.indexOf(dh) > H.aoa.indexOf(filaDe('Aperol')));
  prueba('con Used (2 + 1 − 1.5 = 1.5) y sin diferencia', dh[col('Used')] === 1.5 && dh[col('Diff (btl)')] === '' && dh[col('Diff ($)')] === '');
  prueba('y dice por qué', dh[col('Why')] === 'Not sold in Toast');

  grupo('3. Un conteo de antes del 15 de noviembre');
  const viejo = Object.assign({}, rep, { sinCiclo: true, filas: rep.filas.map(x => Object.assign({}, x, { estado: 'sinLive', esperado: null, dif: null, dinero: null })) });
  const Hv = X.hojaProductos(viejo);
  prueba('sólo Product, Vendor, Started, Ordered y Counted', JSON.stringify(Hv.aoa[0]) === JSON.stringify(['Product', 'Vendor', 'Started', 'Ordered', 'Counted']), JSON.stringify(Hv.aoa[0]));
  prueba('todo en la misma tabla, nada en "lo de Toast"', X.partes(viejo).principal.length === 0 && X.partes(viejo).fuera.length === viejo.filas.length);

  grupo('4. Sin el permiso Money, sin dinero');
  prueba('con Money: Unit $ y Diff ($)', col('Unit $') > 0 && col('Diff ($)') > 0);
  w.BarStockGuest = { puede: (p) => p !== 'ver_dinero' };
  const Hs = X.hojaProductos(rep);
  prueba('sin Money: ninguna columna de dinero', !Hs.aoa[0].some(t => /\$/.test(t)), JSON.stringify(Hs.aoa[0]));
  delete w.BarStockGuest;

  grupo('5 y 6. El PDF');
  const llamadas = [];
  const pdfFalso = () => {
    const d = { internal: { pageSize: { getWidth: () => 612, getHeight: () => 792 } }, lastAutoTable: { finalY: 300 }, _pag: 1 };
    for (const m of ['setFillColor', 'rect', 'setFont', 'setFontSize', 'setTextColor', 'circle', 'roundedRect', 'addPage', 'setPage'])
      d[m] = (...a) => { llamadas.push([m].concat(a)); };
    d.text = (...a) => { llamadas.push(['text'].concat(a)); };
    d.getTextWidth = (t) => String(t).length * 5;
    d.splitTextToSize = (t) => [t];
    d.autoTable = (o) => { llamadas.push(['autoTable', o]); };
    d.getNumberOfPages = () => 2;
    d.output = () => new w.Blob(['%PDF'], { type: 'application/pdf' });
    return d;
  };
  let errorSinLib = '';
  try { X.pdf(rep); } catch (e) { errorSinLib = e.message; }
  prueba('sin la librería, lo dice (no un error de JavaScript)', /PDF library did not load/.test(errorSinLib), errorSinLib);
  w.jspdf = { jsPDF: function () { return pdfFalso(); } };
  const a = X.pdf(rep);
  prueba('el nombre: la locación y el día', a.nombre === 'count_crown-tavern_2026-11-23.pdf', a.nombre);
  const textos = llamadas.filter(c => c[0] === 'text').map(c => [].concat(c[1]).join(' '));
  prueba('la cabecera del Cost Report: BarStock, la locación y WEEKLY COUNT', textos.includes('BarStock') && textos.includes('CROWN TAVERN') && textos.includes('WEEKLY COUNT'));
  const tablas = llamadas.filter(c => c[0] === 'autoTable').map(c => c[1]);
  const cab = (t) => t.head[0].map(h => (typeof h === 'string' ? h : h.content));
  const prod = tablas.find(t => cab(t)[0] === 'Product' && cab(t).includes('Sold'));
  prueba('opción A: la tabla de TODOS los productos de Toast', !!prod && prod.body.filter(r => r.length > 1).length === 2);
  prueba('con Started, Ordered, Arrived, Sold, Expected, Counted, Diff y $', !!prod && JSON.stringify(cab(prod)) === JSON.stringify(['Product', 'Started', 'Ordered', 'Arrived', 'Sold', 'Expected', 'Counted', 'Diff', '$']));
  prueba('y lo que Toast no vende, en su tabla con Used', tablas.some(t => cab(t).includes('Used') && t.body.some(r => /Dad/.test(r[0].content))));
  prueba('a dónde se fue el dinero, sus cinco cifras', tablas.some(t => JSON.stringify(cab(t)) === JSON.stringify(['Last count', 'Came in', 'Sold in Toast', 'Expected', 'Counted'])));
  const todo = JSON.stringify(llamadas);
  prueba('nada que su letra no dibuje (→, −)', !/[→−≈]/.test(todo));
  prueba('pdfTxt cambia la flecha y el menos', X.pdfTxt('4 → 1 · −2') === '4 -> 1 · -2', X.pdfTxt('4 → 1 · −2'));
  w.BarStockGuest = { puede: (p) => p !== 'ver_dinero' };
  llamadas.length = 0; X.pdf(rep);
  const prodS = llamadas.filter(c => c[0] === 'autoTable').map(c => c[1]).find(t => cab(t)[0] === 'Product' && cab(t).includes('Sold'));
  prueba('sin Money, sin la columna $ en el PDF', !!prodS && !cab(prodS).includes('$'));
  delete w.BarStockGuest;

  grupo('7a. Escritorio, D2: Export azul en el sitio de la acción');
  const sec = w.document.getElementById('countsSection');
  sec.classList.add('bs-active-section');
  await esperar(20);
  await w.BarStockDeskCounts.abrirConteo('2026-11-23');
  await esperar(20);
  const S = w.__spec;
  const acc = S.acciones().join(''), af = S.afinar().join('');
  prueba('la acción azul de la sección es Export', /data-acc="exportar" data-tono="azul"/.test(acc));
  prueba('Count before / after pasan a afinar, junto al filtro', /data-campo="dknQ"/.test(af) && /data-acc="antes"/.test(af) && /data-acc="despues"/.test(af));
  prueba('y Sort se va a ⋯, con su orden marcado', S.extras().some(x => x.h === 'Sort') && S.extras().some(x => x.on && x.label === 'What to look at first'));
  const t = w.document.createElement('span'); t.dataset.dkc = 'exportar';
  S.alClic({}, t);
  prueba('Export abre PDF, Excel o los dos', (w.__menu || []).filter(x => x.fn).map(x => x.label).join('|') === 'PDF report|Excel · every product|Both', JSON.stringify(w.__menu));
  w.BarStockDeskCounts.aLista(); await esperar(20);
  prueba('en la lista no hay Export', !/exportar/.test(S.acciones().join('')));

  grupo('7b. Teléfono, T2: ⤓ azul en la banda, en lugar de la campana');
  const wt = ventana('<body class="m-shell"><div id="mBand"><button id="mTime"></button><span class="m-band-ico"><button class="m-ico" id="mBell"></button></span></div><div id="mScreens"></div></body>');
  wt.BarStockMobile = { enBanda: () => true, alVolverBanda: () => {}, salirBanda: () => {}, alIrse: () => () => {}, sinPestana: () => {} };
  for (const f of ['src/live-diagnostico.js', 'src/count-report.js', 'src/pdf-cabecera.js', 'src/count-export.js', 'src/mobile-counts.js']) wt.eval(leer(f));
  const MC = wt.BarStockMobileCounts;
  MC.abrir(); await esperar(20);
  prueba('en la lista, sin ⤓', !wt.document.getElementById('mcExp'));
  await MC.abrirConteo('2026-11-23'); await esperar(20);
  const exp = wt.document.getElementById('mcExp');
  prueba('dentro de un conteo, ⤓ en el grupo de la campana', !!exp && exp.parentElement.classList.contains('m-band-ico'));
  prueba('la campana se esconde (la banda lo marca)', wt.document.getElementById('mBand').classList.contains('m-con-exp'));
  exp.click();
  const ops = [...wt.document.querySelectorAll('#mSheet [data-exp]')].map(b => b.dataset.exp);
  prueba('tocarlo abre la hoja con PDF, Excel o los dos', ops.join(',') === 'pdf,xlsx,ambos', ops.join(','));
  wt.document.getElementById('mSheet').remove();
  MC.aLista(); await esperar(20);
  prueba('al volver a la lista, ⤓ se va y la campana vuelve', !wt.document.getElementById('mcExp') && !wt.document.getElementById('mBand').classList.contains('m-con-exp') && !!wt.document.getElementById('mBell'));
  await MC.abrirConteo('2026-11-23'); await esperar(20);
  MC.cerrar();
  prueba('y al cerrar Counts, también', !wt.document.getElementById('mcExp') && !wt.document.getElementById('mBand').classList.contains('m-con-exp'));
  const CSS = leer('styles/mobile-app.css');
  prueba('⤓ en el cristal AZUL de Done (la misma regla, no una copia)', /body\.m-shell #mBand #mcExp,\s*body\.m-shell #mScreens :is\(#mRoDone[^)]*\),\s*body\.m-shell #mTabs \.m-tab\.on \{\s*color: #f0f9ff/.test(CSS));
  prueba('la campana se esconde por CSS, sin quitarla', /#mBand\.m-con-exp \.m-band-ico > :not\(#mcExp\) \{ display: none; \}/.test(CSS));

  console.log('\n' + (mal ? mal + ' MAL   ·   ' : 'todo bien   ·   ') + (ok + mal) + ' comprobaciones');
  process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
