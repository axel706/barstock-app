#!/usr/bin/env node
/*
 * ── Arreglar lo contado desde Counts (Axel, 2026-12-12, lámina "Fix the count") ──
 *
 * "Fix the count" vivía sólo en Variance, una pantalla de la versión de
 * antes. Ahora va en Counts, en el teléfono y en el escritorio. Lo que no
 * puede volver a pasar:
 *
 *   1. Un lápiz donde no se puede arreglar (un producto sin la semana
 *      de antes, el primer conteo) o para quien no puede contar. Lo NO
 *      contado sí lo lleva (Axel, 2026-12-12: "los not counted son en
 *      especial los que deberían tener la opción").
 *   2. Otra cuenta: escribe el MISMO savePourFix de Variance, en la
 *      semana que el conteo cerró (la de antes), con el motivo y quién.
 *   3. Que Live vs count siga diciendo lo contado: su fila se arregla
 *      (counted; la diferencia la calcula Postgres).
 *   4. Decir "guardado" sin haberlo leído de vuelta.
 *   5. Sin motivo: Missed it, Other shelf u Other, obligatorio.
 *   6. Guardado, la tarjeta no lo dice: "✎ Fixed 8 → 11.5 · … · Change".
 *   7. Variance cambia: sigue llamando como siempre.
 *   8. Lo no contado: se cerró en 0, la hoja lo dice, se arregla sin
 *      tocar Live vs count (no tiene fila) y deja de pedir que se mire.
 *
 *   node tools/test-arreglar-conteo.js
 */
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const existe = f => fs.existsSync(path.join(RAIZ, f));

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);
const esperar = (ms) => new Promise(r => setTimeout(r, ms || 0));

const fin = (d) => new Date(Date.parse(d + 'T02:30:00Z')).toISOString();
const SES = [{ id: 1, week_key: '2026-11-16', finished_at: fin('2026-11-17'), active_ms: 78 * 60000, items: 188 },
  { id: 2, week_key: '2026-11-23', finished_at: fin('2026-11-24'), active_ms: 72 * 60000, items: 190 }];
const CIC = [{ id: 'c1', cycle_start: fin('2026-11-17'), cycle_end: fin('2026-11-24'), end_day: '2026-11-23', status: 'final', unconverted: [] }];

function entorno(o) {
  o = o || {};
  const dom = new JSDOM('<!doctype html><body class="m-shell"><div id="mBand"><button id="mTime"></button></div><div id="mScreens"></div><div class="wrap"></div></body>',
    { url: 'https://x.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.console = { log() {}, warn() {}, error() {} };
  w.BARSTOCK_CONFIG = { LOCATION_NAME: 'Crown', SUPABASE_URL: 'https://db.test', SUPABASE_KEY: 'k' };
  w.BarStockCountFinish = { MINIMO_PARA_COMPARAR: 300000, comparar: () => '' };
  w.BarStockCountSession = { fmtDur: (ms) => Math.round(ms / 60000) + ' min' };
  w.BarStockMobile = { enBanda: () => true, alVolverBanda() {}, alIrse: () => () => {}, sinPestana() {}, salirBanda() {} };
  w.BarStockGuest = { puede: (k) => !(o.sin || []).includes(k), nombre: () => 'Axel' };
  w.__estado = { contado: { Cinzano: 5.55 }, arreglos: o.arreglos || [], guardado: {}, llamadas: [], patches: [], caducado: 0 };
  const E = w.__estado;
  const F = () => [
    { cycle_id: 'c1', item_name: 'Cinzano', start_count: 6, arrived: 12, sold: 12.45, counted: E.contado.Cinzano, expected: 5.55, difference: E.contado.Cinzano - 5.55, unit_price: 10.6, in_toast: true, checked: null },
    { cycle_id: 'c1', item_name: 'Aperol', start_count: 3, arrived: 6, sold: 4.1, counted: 4.9, expected: 4.9, difference: 0, unit_price: 20, in_toast: true, checked: null },
    { cycle_id: 'c1', item_name: 'Nuevo Gin', start_count: 0, arrived: 6, sold: 1, counted: 5, expected: 5, difference: 0, unit_price: 30, in_toast: true, checked: null }];
  // La semana de antes (2026-11-16) la cerró el conteo de 2026-11-23:
  // Nuevo Gin no la tiene (llegó esa semana); Pedro no se contó.
  const FO = () => [{ week_start: '2026-11-16', item_name: 'Cinzano', on_hand_start: 6, ordered: 12 },
    { week_start: '2026-11-16', item_name: 'Aperol', on_hand_start: 3, ordered: 6 },
    { week_start: '2026-11-16', item_name: 'Pedro', on_hand_start: 5, ordered: 0 },
    { week_start: '2026-11-23', item_name: 'Cinzano', on_hand_start: E.contado.Cinzano },
    { week_start: '2026-11-23', item_name: 'Aperol', on_hand_start: 4.9 },
    { week_start: '2026-11-23', item_name: 'Nuevo Gin', on_hand_start: 5 }];
  E.rutas = [];
  w.BarStockRest = { leerTodo: async (r) => { E.rutas.push(r); return r.startsWith('count_sessions') ? SES.slice().reverse()
    : r.startsWith('live_expected_cycles') ? CIC : r.startsWith('live_expected?') ? F() : r.startsWith('inventory_snapshots') ? FO()
      : r.startsWith('count_corrections') ? E.arreglos : []; } };
  w.BarStockInventoryCloud = { fetchLocationId: async () => 'L1' };
  w.BarStockLiveCache = { caducar: () => { E.caducado++; } };
  w.state = { master: [{ item: 'Cinzano', code: 'CIN1', value: 10.6 }, { item: 'Aperol', code: 'APE', value: 20 }, { item: 'Pedro', value: 14 }, { item: 'Nuevo Gin', value: 30 }] };
  w.BarStockTheoreticalUsage = {
    previewPourFix: async (sem, item) => item === 'Pedro'
      ? ({ counted: o.pedroNulo ? null : '0', curEnd: E.contado.Pedro != null ? E.contado.Pedro : 0, start: 5, ordered: 0, curUsed: 5 - (E.contado.Pedro || 0), closedAfter: 0, touchesLive: true })
      : ({ counted: 5.55, curEnd: E.contado[item] != null ? E.contado[item] : 5.55, start: 6, ordered: 12, curUsed: 18 - (E.contado[item] || 5.55), closedAfter: 0, touchesLive: true }),
    savePourFix: async (...a) => {
      E.llamadas.push(a);
      if (!o.noGuarda) E.guardado[a[1]] = a[3];
      E.contado[a[1]] = a[3];
      E.arreglos = [{ item_name: a[1], counted: a[1] === 'Pedro' ? 0 : 5.55, actual: a[3], reason: a[4], updated_at: '2026-11-28T03:20:00Z', created_by: a[5] }];
      return { live: true };
    },
    invalidateWeeks() {}
  };
  w.fetch = async (url, op) => {
    op = op || {};
    if (op.method === 'PATCH') { E.patches.push({ url, body: JSON.parse(op.body) }); return { ok: true, text: async () => '' }; }
    if (/inventory_snapshots/.test(url)) {
      const item = decodeURIComponent((url.match(/item_name=eq\.([^&]+)/) || [])[1] || '');
      return { ok: true, json: async () => (E.guardado[item] != null ? [{ on_hand_end_adjusted: E.guardado[item] }] : [{ on_hand_end_adjusted: null }]) };
    }
    return { ok: true, json: async () => [], text: async () => '' };
  };
  const fuentes = ['src/live-diagnostico.js', 'src/count-report.js', 'src/num-pad.js'];
  if (existe('src/count-arreglo.js')) fuentes.push('src/count-arreglo.js');
  fuentes.push('src/mobile-counts.js');
  for (const f of fuentes) w.eval(leer(f));
  return w;
}

(async () => {
  grupo('1. Dónde va el lápiz (count-report)');
  {
    const w = entorno();
    const CR = w.BarStockCountReport;
    const b = await CR.lista();
    const r = await CR.reporte('2026-11-23', b);
    const de = (n) => r.filas.find(x => x.item === n) || {};
    prueba('Cinzano (contado, con su semana de antes): sí', de('Cinzano').corregible === true);
    prueba('Nuevo Gin (sin la semana de antes): no', de('Nuevo Gin').corregible === false);
    prueba('Pedro (no se contó, con su semana de antes): sí', de('Pedro').estado === 'sinContar' && de('Pedro').corregible === true && de('Pedro').enCiclo === false);
    prueba('el reporte sabe su ciclo y la semana que cerró', r.ciclo === 'c1' && r.anterior === '2026-11-16');
    prueba('lee los arreglos de ESA semana', w.__estado.rutas.some(x => /^count_corrections\?location_id=eq\.L1&week_start=eq\.2026-11-16/.test(x)), w.__estado.rutas.join(' | '));
    const r0 = await CR.reporte('2026-11-16', b);
    prueba('el primer conteo (sin uno antes): ningún lápiz', r0.filas.every(x => !x.corregible));
  }

  grupo('2. Guardar: el savePourFix de Variance, y Live vs count');
  {
    const w = entorno();
    const CR = w.BarStockCountReport, E = w.__estado;
    prueba('motivos: Missed it, Other shelf, Other', CR.MOTIVOS && CR.MOTIVOS.join('|') === 'Missed it|Other shelf|Other');
    const r = await CR.reporte('2026-11-23', await CR.lista());
    let err = '';
    try { await CR.arreglar(r, 'Cinzano', 11.5, 'Porque sí'); } catch (e) { err = e.message; }
    prueba('sin un motivo de la lista, no guarda', /reason/.test(err) && E.llamadas.length === 0, err);
    err = '';
    try { await CR.arreglar(r, 'Nuevo Gin', 6, 'Missed it'); } catch (e) { err = e.message; }
    prueba('lo que no lleva lápiz no se arregla', /cannot be fixed/.test(err) && E.llamadas.length === 0, err);
    await CR.arreglar(r, 'Cinzano', 11.5, 'Missed it');
    const l = E.llamadas[0] || [];
    prueba('savePourFix(semana de antes, producto, código, número, motivo, quién)', l[0] === '2026-11-16' && l[1] === 'Cinzano' && l[2] === 'CIN1' && l[3] === 11.5 && l[4] === 'Missed it' && l[5] === 'Axel', JSON.stringify(l));
    const p = E.patches[0];
    prueba('y la fila de Live vs count de ESTE conteo: sólo counted', E.patches.length === 1 && /live_expected\?cycle_id=eq\.c1&item_name=eq\.Cinzano/.test(p.url) && JSON.stringify(p.body) === '{"counted":11.5}', JSON.stringify(E.patches));
    prueba('el LIVE de hoy se rehace (la semana está abierta)', E.caducado === 1);
    const r2 = await CR.reporte('2026-11-23', await CR.lista());
    const x = r2.filas.find(f => f.item === 'Cinzano');
    prueba('releído: contado 11.5 y la diferencia nueva', x.contado === 11.5 && Math.abs(x.dif - 5.95) < 0.01, JSON.stringify([x.contado, x.dif]));
    prueba('con su arreglo: de 5.55 a 11.5, motivo y quién', x.arreglo && x.arreglo.antes === 5.55 && x.arreglo.ahora === 11.5 && x.arreglo.motivo === 'Missed it' && x.arreglo.por === 'Axel', JSON.stringify(x.arreglo));
    prueba('las botellas del resumen ya lo cuentan', Math.abs(r2.resumen.botellas - (11.5 + 4.9 + 5)) < 0.05, r2.resumen.botellas);
  }
  {
    const w = entorno({ noGuarda: true });
    const CR = w.BarStockCountReport;
    const r = await CR.reporte('2026-11-23', await CR.lista());
    let err = '';
    try { await CR.arreglar(r, 'Cinzano', 11.5, 'Missed it'); } catch (e) { err = e.message; }
    prueba('si al leerlo de vuelta no está, lo dice (y no toca Live vs count)', /did not save/.test(err) && w.__estado.patches.length === 0, err);
  }

  grupo('3. La hoja (count-arreglo.js + num-pad)');
  {
    const w = entorno();
    const A = w.BarStockCountArreglo, CR = w.BarStockCountReport, D = w.document;
    prueba('count-arreglo.js existe', !!A);
    if (A) {
      const r = await CR.reporte('2026-11-23', await CR.lista());
      let releido = 0;
      await A.abrir(r, 'Cinzano', () => { releido++; });
      const h = D.getElementById('mSheet');
      prueba('abre el teclado de botellas', !!h && !!h.querySelector('.m-kp'));
      const sub = h ? h.querySelector('.m-kp-s').innerHTML : '';
      prueba('pregunta: lo contado y cuántas había de verdad', /Fix the count of Mon Nov 23\. It was counted <b>5\.55<\/b>\. How many were really there\?/.test(sub), sub);
      const celdas = () => [...h.querySelectorAll('.m-cnt-fx-prev > div')].map(d => d.querySelector('b').textContent + ' ' + d.querySelector('span').textContent).join(' | ');
      prueba('bajo el número, lo que cambia (aún nada)', /12\.5 → – poured that week \| 5\.55 → – start of this week \| \$0 on the shelf/.test(celdas()), celdas());
      for (const k of ['1', '1', '.', '5']) h.querySelector('[data-k="' + k + '"]').click();
      prueba('con 11.5: poured, inicio de la semana y dinero', /12\.5 → 6\.5 poured that week \| 5\.55 → 11\.5 start of this week \| \+\$63 on the shelf/.test(celdas()), celdas());
      prueba('el botón: "Fix · 11.5 were there"', h.querySelector('#mKpSave').textContent === 'Fix · 11.5 were there');
      const chips = [...h.querySelectorAll('[data-why]')];
      prueba('tres motivos, Missed it puesto', chips.map(c => c.textContent).join('|') === 'Missed it|Other shelf|Other' && chips[0].classList.contains('on'));
      prueba('y la nota', /The count keeps what was counted/.test(h.querySelector('.m-kp-nota').textContent));
      chips[1].click();
      prueba('tocar otro motivo lo enciende a él solo', chips[1].classList.contains('on') && !chips[0].classList.contains('on'));
      h.querySelector('#mKpSave').click();
      await esperar(20);
      const l = w.__estado.llamadas[0] || [];
      prueba('guarda con el motivo elegido', l[3] === 11.5 && l[4] === 'Other shelf', JSON.stringify(l));
      prueba('se cierra y la pantalla relee', !D.getElementById('mSheet') && releido === 1);
    }
  }
  {
    const w = entorno();
    const A = w.BarStockCountArreglo, CR = w.BarStockCountReport;
    if (A) {
      const r = await CR.reporte('2026-11-23', await CR.lista());
      w.BarStockGuest.puede = (k) => k !== 'veDinero' && k !== 'dinero' && k !== 'money' && true;
      w.BarStockCountReport.veDinero = () => false;
      await A.abrir(r, 'Cinzano');
      const h = w.document.getElementById('mSheet');
      for (const k of ['1', '1', '.', '5']) h.querySelector('[data-k="' + k + '"]').click();
      const t = [...h.querySelectorAll('.m-cnt-fx-prev > div')].map(d => d.querySelector('b').textContent + ' ' + d.querySelector('span').textContent).join(' | ');
      prueba('sin "Money": la estantería en botellas', /\+6 btl on the shelf/.test(t) && !/\$/.test(t), t);
    }
  }

  grupo('4. El teléfono: el lápiz junto a "counted N"');
  {
    const w = entorno({ arreglos: [{ item_name: 'Aperol', counted: 4, actual: 4.9, reason: 'Missed it', updated_at: '2026-11-28T03:20:00Z', created_by: 'Axel' }] });
    const MC = w.BarStockMobileCounts, D = w.document;
    MC.abrir(); await esperar(30);
    await MC.abrirConteo('2026-11-23'); await esperar(30);
    const tarjeta = (n) => [...D.querySelectorAll('.m-cnt-pr')].find(c => c.querySelector('.m-cnt-t1 b').textContent === n);
    const cin = tarjeta('Cinzano');
    const lp = cin && cin.querySelector('.m-cnt-fl span .m-cnt-fix[data-fix="Cinzano"]');
    prueba('Cinzano lleva el lápiz, dentro de la línea de la semana', !!lp && /counted 5\.[56]/.test(cin.querySelector('.m-cnt-fl span').textContent) && lp.getAttribute('aria-label') === 'Fix this count');
    prueba('Nuevo Gin, no', !tarjeta('Nuevo Gin').querySelector('.m-cnt-fix'));
    const pe = tarjeta('Pedro'), lpPe = pe && pe.querySelector('.m-cnt-fl span .m-cnt-fix[data-fix="Pedro"]');
    prueba('Pedro (not counted), sí: junto a "not counted this time"', !!lpPe && /had 5 · not counted this time/.test(pe.querySelector('.m-cnt-fl span').textContent), pe && pe.textContent.replace(/\s+/g, ' '));
    const fx = tarjeta('Aperol').querySelector('.m-cnt-fixed');
    prueba('lo ya arreglado lo dice, con Change', !!fx && /✎ Fixed 4 → 4\.9 · Fri 10:20 PM · Axel · Missed it/.test(fx.textContent) && !!fx.querySelector('.m-fic-chk-x[data-fix="Aperol"]'), fx && fx.textContent);
    let abierto = null;
    w.BarStockCountArreglo.abrir = (rep, item, f) => { abierto = [rep, item, f]; };
    lp.click();
    prueba('tocar el lápiz abre la hoja de ese producto', abierto && abierto[1] === 'Cinzano' && abierto[0] === MC._estado().rep);
    MC._estado();
  }
  {
    const w = entorno({ sin: ['contar'] });
    const MC = w.BarStockMobileCounts, D = w.document;
    MC.abrir(); await esperar(30);
    await MC.abrirConteo('2026-11-23'); await esperar(30);
    prueba('sin el permiso "Count", ningún lápiz', D.querySelectorAll('.m-cnt-pr').length > 0 && !D.querySelector('.m-cnt-fix'));
  }
  {
    const w = entorno();
    const MC = w.BarStockMobileCounts, D = w.document;
    MC.abrir(); await esperar(30);
    await MC.abrirConteo('2026-11-23'); await esperar(30);
    D.querySelector('[data-tab="mas"]').click();
    await w.BarStockCountReport.arreglar(MC._estado().rep, 'Cinzano', 11.5, 'Missed it');
    await MC._recargar(); await esperar(10);
    prueba('releer no cambia de pestaña', MC._estado().tab === 'mas');
    D.querySelector('[data-tab="prod"]').click();
    const c = [...D.querySelectorAll('.m-cnt-pr')].find(x => x.querySelector('.m-cnt-t1 b').textContent === 'Cinzano');
    prueba('y la tarjeta ya dice lo arreglado', c && /counted 11\.5/.test(c.textContent) && /✎ Fixed 5\.55 → 11\.5/.test(c.textContent), c && c.textContent.replace(/\s+/g, ' '));
  }

  grupo('5. El escritorio: el mismo lápiz en COUNTED');
  {
    const DK = leer('src/desk-counts.js');
    prueba('el lápiz en la celda de COUNTED, con la hoja de count-arreglo', /<span class="c">\$\{d\(x\.contado\)\}\$\{lapiz \?/.test(DK) && /A\(\)\.abrir\(_rep, fx\.dataset\.fix, recargar\)/.test(DK));
    prueba('y la línea de lo arreglado bajo la fila', /dkn-fx/.test(DK) && /A\(\)\.texto\(x\)/.test(DK));
    const w = entorno({ arreglos: [{ item_name: 'Aperol', counted: 4, actual: 4.9, reason: 'Other', updated_at: '2026-11-28T03:20:00Z', created_by: 'Mia' }] });
    w.scrollTo = () => {};
    w.BarStockDeskHeader = { registrar() {}, refrescar() {}, menu() {}, campo: () => '', boton: () => '', vacio: () => '' };
    w.eval(DK);
    const sec = w.document.getElementById('countsSection');
    sec.classList.add('bs-active-section'); await esperar(20);
    await w.BarStockDeskCounts.abrirConteo('2026-11-23'); await esperar(20);
    const fila = (n) => [...w.document.querySelectorAll('#dkCnt .dkn-tr')].find(r => r.querySelector('.nm b') && r.querySelector('.nm b').textContent === n);
    prueba('pintado: Cinzano con su lápiz, Nuevo Gin sin él', !!fila('Cinzano').querySelector('.c .dkn-fix[data-fix="Cinzano"]') && !fila('Nuevo Gin').querySelector('.dkn-fix'));
    prueba('y Pedro (not counted) con el suyo en COUNTED', !!fila('Pedro') && !!fila('Pedro').querySelector('.c .dkn-fix[data-fix="Pedro"]'));
    const fx = fila('Aperol').querySelector('.dkn-fx');
    prueba('y Aperol con "✎ Fixed 4 → 4.9 · … · Mia · Other" y Change', !!fx && /✎ Fixed 4 → 4\.9 · Fri 10:20 PM · Mia · Other/.test(fx.textContent) && !!fx.querySelector('[data-fix="Aperol"]'), fx && fx.textContent);
    let abierto = null;
    w.BarStockCountArreglo.abrir = (rep, item) => { abierto = item; };
    fila('Cinzano').querySelector('.dkn-fix').click();
    prueba('el clic abre la hoja de ese producto', abierto === 'Cinzano');
    const CSS = leer('styles/desk-counts.css');
    prueba('su hoja tiene estilo en el escritorio', /body\.dk #mSheet \.m-cnt-fx-why/.test(CSS) && /body\.dk #mSheet \.m-cnt-mini/.test(CSS));
  }

  grupo('6. Lo demás no cambia');
  {
    const INDEX = leer('index.html');
    const i = (f) => INDEX.indexOf(f);
    prueba('count-arreglo carga tras count-report y num-pad, antes de las pantallas',
      i('src/count-arreglo.js') > i('src/count-report.js') && i('src/count-arreglo.js') > i('src/num-pad.js') &&
      i('src/count-arreglo.js') < i('src/mobile-counts.js') && i('src/count-arreglo.js') < i('src/desk-counts.js'));
    // Variance y su Fix the count se fueron el 2026-12-12 (Axel: "tiene
    // cero utilidad"). Fix the count vive sólo en Counts.
    prueba('Variance ya no está, y Counts sigue arreglando con savePourFix',
      !existe('src/consumption-match.js') && !existe('src/count-fix.js') &&
      !/consumption-match|count-fix\.js/.test(INDEX) &&
      /TU\.savePourFix\(/.test(leer('src/count-report.js')));
    const TU = leer('src/theoretical-usage.js');
    prueba('savePourFix: quién, sólo si se manda', /\.\.\.\(by \? \{ created_by: by \} : \{\}\)/.test(TU));
    const NP = leer('src/num-pad.js');
    prueba('el teclado: extra y alCambiar, opcionales', /\$\{o\.extra \|\| ''\}/.test(NP) && /if \(o\.alCambiar\)/.test(NP));
    const SRC = ['src/count-arreglo.js', 'src/count-report.js', 'src/mobile-counts.js', 'src/desk-counts.js'].map(f => existe(f) ? leer(f) : '').join('\n');
    prueba('nada de Realtime', !/realtime|\.channel\(|postgres_changes/i.test(SRC));
  }

  grupo('8. Lo no contado (Axel: "los not counted son en especial los que deberían tener la opción")');
  {
    const w = entorno();
    const A = w.BarStockCountArreglo, CR = w.BarStockCountReport, E = w.__estado, D = w.document;
    const r = await CR.reporte('2026-11-23', await CR.lista());
    const pe0 = r.filas.find(x => x.item === 'Pedro');
    prueba('antes de arreglarlo: pide que se mire', pe0.msg.tono === 'ro' && /A bottle or a shelf skipped\?/.test(pe0.msg.txt));
    await A.abrir(r, 'Pedro');
    const h = D.getElementById('mSheet');
    const sub = h ? h.querySelector('.m-kp-s').innerHTML : '';
    prueba('la hoja: no se contó, quedó en 0', /Fix the count of Mon Nov 23\. It wasn't counted, so it was saved as <b>0<\/b>\. How many were really there\?/.test(sub), sub);
    prueba('empieza vacía', h && !h.querySelector('#mKpSave').textContent.match(/\d/), h && h.querySelector('#mKpSave').textContent);
    for (const k of ['4']) h.querySelector('[data-k="' + k + '"]').click();
    const t = [...h.querySelectorAll('.m-cnt-fx-prev > div')].map(d => d.querySelector('b').textContent + ' ' + d.querySelector('span').textContent).join(' | ');
    prueba('con 4: poured 5 → 1, la semana empieza en 4, +$56', /5 → 1 poured that week \| 0 → 4 start of this week \| \+\$56 on the shelf/.test(t), t);
    h.querySelector('#mKpSave').click();
    await esperar(20);
    const l = E.llamadas[0] || [];
    prueba('guarda con el mismo savePourFix, en la semana que se cerró', l[0] === '2026-11-16' && l[1] === 'Pedro' && l[3] === 4 && l[4] === 'Missed it' && l[5] === 'Axel', JSON.stringify(l));
    prueba('no toca Live vs count (no tiene fila allí)', E.patches.length === 0, JSON.stringify(E.patches));
    const r2 = await CR.reporte('2026-11-23', await CR.lista());
    const pe = r2.filas.find(x => x.item === 'Pedro');
    prueba('releído: sigue "not counted", con su arreglo de 0 a 4', pe.estado === 'sinContar' && pe.arreglo && pe.arreglo.antes === 0 && pe.arreglo.ahora === 4 && A.texto(pe).startsWith('✎ Fixed 0 → 4'), A.texto(pe));
    prueba('y ya no pide que se mire', pe.msg.tono === 'gx' && /fixed after the count to 4/.test(pe.msg.txt), JSON.stringify(pe.msg));
  }
  {
    const w = entorno({ pedroNulo: true });
    const CR = w.BarStockCountReport;
    const r = await CR.reporte('2026-11-23', await CR.lista());
    const p = await CR.antesDeArreglar(r, 'Pedro');
    prueba('si la semana se cerró sin número, la hoja parte de 0', p.counted === 0 && p.sinContar === true);
  }

  console.log('\n' + (mal ? mal + ' MAL de ' + (ok + mal) : 'todo bien   ·   ' + ok + ' comprobaciones'));
  process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
