#!/usr/bin/env node
/*
 * ── La tarjeta y la ficha del teléfono, para el buscador del escritorio ──
 *
 * El buscador "Do we have" del escritorio (src/desk-search.js, Axel,
 * 2026-11-25, lámina A) pinta LAS MISMAS tarjetas y LA MISMA ficha que el
 * teléfono (product-hero.html, mobile-search.llenarFicha). Sus estilos
 * viven en styles/mobile-app.css, dentro de @media (max-width: 640px): en
 * el escritorio no existen.
 *
 * Copiarlos a mano sería el fallo número 1 del proyecto (lo mismo escrito
 * en dos sitios, y un día dejan de decir lo mismo). Así que se GENERAN:
 * este script toma de mobile-app.css las reglas de las clases de la
 * tarjeta y de la ficha, las cuelga de #dkBuscar (el panel del escritorio;
 * el id además le gana al radio que app.css fuerza en los <button>) y las
 * escribe en styles/desk-ficha.css. tools/test-buscador-escritorio.js lo
 * vuelve a generar y falla si el archivo no es igual: tocar la tarjeta del
 * teléfono sin regenerar no pasa la suite.
 *
 *   node tools/compartir-ficha.js           (escribe styles/desk-ficha.css)
 *   node tools/compartir-ficha.js --check   (sólo compara; sale 1 si difiere)
 */
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');

// Las clases de la tarjeta de resultado (product-hero), de su pie
// ("Tell the team it's low", el lápiz de check-shelf) y de la ficha
// (mobile-search.llenarFicha: zonas, ventas de Toast, semanas, Pour·IQ,
// filas y botones).
const CLASES = [
  'm-fic', 'm-bot', 'm-dad', 'm-live', 'm-low', 'm-res', 'm-card', 'm-rows', 'm-row',
  'm-acts', 'm-act', 'm-zon', 'm-vt', 'm-ts-b', 'm-ts-d', 'm-ts-g', 'm-iqb',
  'm-fuente', 'm-soft', 'm-nada', 'm-cnt', 'm-empty', 'm-out'
];
const reClase = new RegExp('\\.(' + CLASES.map(c => c.replace(/-/g, '\\-')).join('|') + ')(?![A-Za-z0-9_])|\\.(' +
  CLASES.map(c => c.replace(/-/g, '\\-')).join('|') + ')-[A-Za-z0-9_-]+');

// Lo que en el teléfono acota una regla a su armazón; en el escritorio lo
// sustituye #dkBuscar.
const ARMAZON = [
  /^body\.m-shell(\.[\w-]+)*\s+/, /^:is\(#mScreens,\s*#mSheet\)\s+/, /^:is\(#mSheet,\s*#mScreens\)\s+/,
  /^:is\([^)]*\)\s+/, /^#mScreens\s+/, /^#mSheet\s+/, /^\.m-screen(\[[^\]]*\])?\s+/, /^\.m-sheet-box(\.[\w-]+)*\s+/
];

function trozos(css) {
  // Devuelve las reglas planas de dentro de los bloques @media (max-width: 640px).
  const out = [];
  const limpio = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const re = /@media\s*\(max-width:\s*640px\)\s*\{/g;
  let m;
  while ((m = re.exec(limpio))) {
    let i = m.index + m[0].length, prof = 1, ini = i;
    const cuerpo = [];
    // Recorre el bloque y saca cada regla de primer nivel.
    let sel = '', j = i;
    while (i < limpio.length && prof > 0) {
      const ch = limpio[i];
      if (ch === '{') {
        if (prof === 1) { sel = limpio.slice(j, i).trim(); ini = i + 1; }
        prof++;
      } else if (ch === '}') {
        prof--;
        if (prof === 1) { cuerpo.push({ sel, decl: limpio.slice(ini, i) }); j = i + 1; }
      }
      i++;
    }
    out.push(...cuerpo);
  }
  return out;
}

// Running out (desk-running-out.js, lámina A del 2026-11-25): la pantalla
// de revisión del teléfono (mobile-running-out.js) dentro de su sección,
// en #dkRo. Todas sus clases empiezan por m-ro-; el contenedor del
// teléfono (.m-ro, fijo a pantalla completa) no entra: en el escritorio
// es .m-ro-dk, dentro de la sección.
const reRo = /\.m-ro-[A-Za-z0-9_-]+/;

// Las ventas de Toast del Home (desk-home.js, lámina A del 2026-11-25): la
// tarjeta del teléfono (mobile-home.ventas) en #dkVentas. Sus clases son
// m-ts y m-ts-*.
const reTs = /\.m-ts(?![A-Za-z0-9_-])|\.m-ts-[A-Za-z0-9_-]+/;

// TripleSeat (2026-11-29): las pastillas de cada paquete (Silver, Gold…,
// m-hc-pk) son las del teléfono y viven dentro de su @media; la tarjeta del
// Home del escritorio (#dkHome) y la sección TripleSeat (#dkTrip) las
// usan con sus mismos colores, generados, no copiados.
const rePk = /\.m-hc-pk(?![A-Za-z0-9_-])|\.m-hc-pk-[A-Za-z0-9_-]+/;

// Orders (desk-orders.js, lámina "Orders · desktop", A, 2026-11-26): Open
// del teléfono (mobile-orders.js en modo escritorio) en el panel de la
// derecha, #dkoDet: sus líneas (m-ord-*), lo que no llega a su entrega, la
// revisión y el envío (m-rev-*) y la cabecera que pinta sin la banda
// (m-cab, m-atras, m-inv-t, m-hsub).
const ORD = ['m-ord', 'm-ordv', 'm-rev', 'm-cab', 'm-atras', 'm-inv-t', 'm-hsub', 'm-nada', 'm-chev'];
const reOrd = new RegExp('\\.(' + ORD.map(c => c.replace(/-/g, '\\-')).join('|') + ')(?![A-Za-z0-9_])|\\.(' +
  ORD.map(c => c.replace(/-/g, '\\-')).join('|') + ')-[A-Za-z0-9_-]+');

// Sent (desk-sent.js, lámina "Sent · desktop", A con el gasto en la
// columna, 2026-11-26): Sent del teléfono (mobile-history.js en modo
// escritorio), con su lista en la columna (#dksCol) y la orden a la derecha
// (#dksDet). Colgado de la vista: #dkOrd[data-vista="sent"].
// m-enl y m-hfr (2026-12-20): las etiquetas de qué factura va con qué
// orden, el bloque "Invoices on this order" y la franja en palabras. Sin
// ellas, en el escritorio salían como texto suelto (Axel, con foto).
// m-iatar y m-ialt (2026-12-20): la caja de ese bloque y su botón Add
// invoices; sin ellas el título y la cuenta caían en líneas sueltas.
const SENT = ['m-hcard', 'm-hmes', 'm-hs', 'm-hlist', 'm-hln', 'm-hnote', 'm-hprec', 'm-itot', 'm-hacc', 'm-hsub', 'm-empty', 'm-lab', 'm-enl', 'm-hfr', 'm-iatar', 'm-ialt'];
const reSent = new RegExp('\\.(' + SENT.map(c => c.replace(/-/g, '\\-')).join('|') + ')(?![A-Za-z0-9_])|\\.(' +
  SENT.map(c => c.replace(/-/g, '\\-')).join('|') + ')-[A-Za-z0-9_-]+');
const SENT_RAIZ = '#dkOrd[data-vista="sent"] ';

// Invoices (desk-invoices.js, lámina "Invoices · desktop", A,
// 2026-11-26): Invoices del teléfono (mobile-invoices.js en modo
// escritorio), con la misma forma que Sent. Sus reglas también están
// en el tramo de Sent (ver tramoSent()).
const INV = ['m-iln', 'm-icard', 'm-isin', 'm-iask', 'm-isug', 'm-irow2', 'm-ialt', 'm-ino', 'm-ibus', 'm-iav',
  'm-iatar', 'm-iord', 'm-itot', 'm-iday', 'm-iflag', 'm-ipie', 'm-ilink', 'm-idanger', 'm-idlab', 'm-idrow',
  'm-idbtn', 'm-idnote', 'm-ivacio', 'm-ichg', 'm-isub', 'm-hcard', 'm-hsub', 'm-lab', 'm-empty', 'm-cab', 'm-atras', 'm-inv-t', 'm-enl', 'm-hfr'];
const reInv = new RegExp('\\.(' + INV.map(c => c.replace(/-/g, '\\-')).join('|') + ')(?![A-Za-z0-9_])|\\.(' +
  INV.map(c => c.replace(/-/g, '\\-')).join('|') + ')-[A-Za-z0-9_-]+');
const INV_RAIZ = '#dkOrd[data-vista="inv"] ';

// El teclado numérico de ✎ Check the shelf y 📣 Tell the team it's low
// (num-pad.js): una hoja #mSheet colgada del body, con sus clases m-kp.
// Y la hoja de "All products" / "Full report" (mobile-sales.js), que en el
// escritorio sale en la misma ventana centrada: m-vl, su buscador
// (m-searchbar) y la leyenda de licor y vino (m-ts-ley).
const TECLADO = ['m-sheet', 'm-kp', 'm-ro-b', 'm-ro-go', 'm-vl', 'm-searchbar', 'm-ts-ley'];
const reTeclado = new RegExp('\\.(' + TECLADO.map(c => c.replace(/-/g, '\\-')).join('|') + ')(?![A-Za-z0-9_])|\\.(' +
  TECLADO.map(c => c.replace(/-/g, '\\-')).join('|') + ')-[A-Za-z0-9_-]+');

// Las reglas de primer nivel, fuera de cualquier @media.
function sueltas(css) {
  const out = [];
  const limpio = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let prof = 0, j = 0, ini = 0, sel = '';
  for (let i = 0; i < limpio.length; i++) {
    const ch = limpio[i];
    if (ch === '{') { if (prof === 0) { sel = limpio.slice(j, i).trim(); ini = i + 1; } prof++; }
    else if (ch === '}') { prof--; if (prof === 0) { if (!sel.startsWith('@')) out.push({ sel, decl: limpio.slice(ini, i) }); j = i + 1; } }
  }
  return out;
}

// El tramo de Sent e Invoices: desde "Historial de órdenes" hasta el
// final del @media (max-width: 640px) que lo contiene. Hasta el
// 2026-12-05 ese @media se cerraba justo antes (una llave suelta tras
// .m-qk-vacio) y el tramo vivía fuera, valiendo también en el escritorio
// (Axel, lámina "three visible errors", 3A: se movió la llave). Se sigue
// leyendo APARTE y se reparte como entonces (Sent, Invoices y la hoja):
// mandado por las demás rutas, la ficha, Running out, Orders… recibirían
// reglas que nunca tuvieron, y lo generado cambiaría sin que cambiara nada
// del teléfono. Devuelve el CSS sin el tramo y el tramo.
const MARCA_SENT = '/* ── Historial de órdenes';
function tramoSent(css) {
  const ini = css.indexOf(MARCA_SENT);
  if (ini < 0) throw new Error('compartir-ficha: no encuentro "' + MARCA_SENT + '" en mobile-app.css');
  let prof = 0, i = ini;
  for (; i < css.length; i++) {
    if (css.startsWith('/*', i)) { const f = css.indexOf('*/', i + 2); i = f < 0 ? css.length : f + 1; continue; }
    if (css[i] === '{') prof++;
    else if (css[i] === '}') { if (prof === 0) break; prof--; }
  }
  return { resto: css.slice(0, ini) + css.slice(i), tramo: css.slice(ini, i) };
}

function partir(sel) {
  // Por comas de primer nivel: un :is(a, b) no se parte.
  const out = [];
  let prof = 0, cur = '';
  for (const ch of sel) {
    if (ch === '(') prof++;
    if (ch === ')') prof--;
    if (ch === ',' && prof === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

// Para el teclado: lo del armazón del teléfono pasa a ser del escritorio
// (body.dk) y la hoja conserva su id.
function aTeclado(s) {
  if (!reTeclado.test(s)) return null;
  if (/m-txt-|bs-guest|bs-sin-|m-on\b|fondo-vivo|m-ficha|m-cfh|m-nf|m-tl|m-ed|m-tbs/.test(s)) return null;
  // El buscador del teléfono en sus pantallas (acoplado, de cristal): no es
  // el de la hoja.
  if (/#mScreens|#mDock|m-vidrio|m-dock/.test(s)) return null;
  s = s.replace(/^body\.m-shell\s+:where\([^)]*\)\s+/, 'body.dk #mSheet ')
       .replace(/^body\.m-shell(\.[\w-]+)*\s+/, 'body.dk ')
       .replace(/^:is\(#mScreens,\s*#mSheet\)\s+/, 'body.dk #mSheet ')
       .replace(/^:is\(#mSheet,\s*#mScreens\)\s+/, 'body.dk #mSheet ');
  if (/^:is\(|^#mScreens|^\.m-screen/.test(s)) return null;
  // Lo que sigue hablando del armazón del teléfono no es de la hoja.
  if (/m-shell|\.m-screens|\.m-tabs/.test(s)) return null;
  // La hoja misma (.m-sheet, .m-sheet-box…) cuelga del body; lo de dentro
  // (el teclado, la lista, su buscador), de la hoja: así no puede tocar
  // nada más del escritorio que se llame igual.
  if (!/^body\.dk/.test(s)) s = 'body.dk ' + s;
  if (!/^body\.dk (#mSheet|\.m-sheet)/.test(s)) s = s.replace(/^body\.dk /, 'body.dk #mSheet ');
  return s;
}

// La pantalla de producto del teléfono (.m-ed: la botella grande, el
// nombre, On hand en su caja y los campos con el rótulo en el borde;
// Axel, 2026-12-09) es también el panel del producto de Inventory del
// escritorio (D1): sus reglas, colgadas de #dkiPanel en vez de .m-ed.
// Lo que es sólo de la pantalla del teléfono (su marco, la gráfica de
// semanas, Delete y Save fijos) no viaja.
const ED = ['m-fic-grande', 'm-fic-esc', 'm-bot-grande', 'm-bot-marcas', 'm-fic-ren', 'm-ed-hero', 'm-ed-rencaja',
  'm-ed-ren-n', 'm-fic-caja', 'm-fic-rot', 'm-ed-caja', 'm-ed-lab', 'm-ed-fila', 'm-ed-k', 'm-ed-dot', 'm-ed-chev',
  'm-ed-in1', 'm-ed-paso'];
const reEd = new RegExp('\\.(' + ED.map(c => c.replace(/-/g, '\\-')).join('|') + ')(?![A-Za-z0-9_-])');
const reEdFuera = /\.m-edf(?![\w-])|:has\(|m-ed-acts|m-ed-sem|#miDel|#miSave|m-ed-tit|m-ed-in(?![\w-])|m-iqline|m-txt-|bs-guest|bs-sin-|fondo-vivo/;
function aEd(s) {
  if (!reEd.test(s) || reEdFuera.test(s)) return null;
  let t = s, q = true;
  while (q) { q = false; for (const a of ARMAZON) { if (a.test(t)) { t = t.replace(a, ''); q = true; } } }
  if (/^(html|body)\b/.test(t)) return null;
  t = t.replace(/^\.m-ed\s+/, '');
  if (/\.m-ed(?![\w-])/.test(t)) return null;
  // Y el panel del producto de Do we have (#dkbFicha, P1, 2026-12-09):
  // la misma cabecera grande y las mismas cajas.
  return '#dkiPanel ' + t + ',\n  #dkbFicha ' + t;
}
// La ficha de "Do we have" como pantalla (.m-edf, F1) es también el panel
// derecho del buscador del escritorio (Axel, 2026-12-09, lámina "the
// product, on the desktop", P1): sus reglas, colgadas de #dkbFicha. Los
// botones de abajo no viajan: allí van en LA barra de cristal de los pies.
function aEdf(s) {
  if (!/\.m-edf(?![\w-])/.test(s) || /m-txt-|bs-guest|bs-sin-|fondo-vivo|m-ed-acts/.test(s)) return null;
  let t = s, q = true;
  while (q) { q = false; for (const a of ARMAZON) { if (a.test(t)) { t = t.replace(a, ''); q = true; } } }
  if (/^(html|body)\b/.test(t)) return null;
  t = t.replace(/^\.m-edf\s+/, '');
  if (/\.m-edf(?![\w-])/.test(t)) return null;
  return '#dkbFicha ' + t;
}

function generar() {
  const { resto, tramo } = tramoSent(fs.readFileSync(path.join(RAIZ, 'styles/mobile-app.css'), 'utf8'));
  const reglas = [], teclado = [], ro = [], ts = [], ord = [], sent = [], inv = [], pk = [], ed = [];
  const deMedia = trozos(resto);
  const fuera = new Set(sueltas(resto).concat(sueltas(tramo)));
  for (const r of deMedia.concat([...fuera])) {
    const soloSent = fuera.has(r);
    if (!r.sel || r.sel.startsWith('@')) continue;          // las @media de dentro (reducir movimiento) se quedan fuera
    if (/\{/.test(r.decl)) continue;                          // nada anidado
    const partes = r.sel.split(',').map(s => s.trim()).filter(Boolean);
    // Selectores con paréntesis (:is(a, b)) se partirían mal por la coma:
    // se rehacen respetando paréntesis.
    const sel = [];
    let prof = 0, cur = '';
    for (const ch of r.sel) {
      if (ch === '(') prof++;
      if (ch === ')') prof--;
      if (ch === ',' && prof === 0) { sel.push(cur.trim()); cur = ''; } else cur += ch;
    }
    if (cur.trim()) sel.push(cur.trim());
    const nuevos = [], deRo = [], deTs = [], deOrd = [], deSent = [], deInv = [], dePk = [];
    for (let s of sel) {
      if (soloSent) {
        const limpio = (x) => { let t = x, q = true;
          while (q) { q = false; for (const a of ARMAZON) { if (a.test(t)) { t = t.replace(a, ''); q = true; } } }
          return /^(html|body)\b/.test(t) ? null : t; };
        if (reSent.test(s) && !/:has\(|m-txt-|bs-guest|bs-sin-|fondo-vivo|m-hero|#mhAcc|m-det-fijo|m-tx-hueco/.test(s)) {
          const t = limpio(s); if (t) deSent.push(SENT_RAIZ + t);
        }
        if (reInv.test(s) && !/:has\(|m-txt-|bs-guest|bs-sin-|fondo-vivo|m-hero|#mhAcc|m-det-fijo|m-tx-hueco|#mInvHide/.test(s)) {
          const t = limpio(s); if (t) deInv.push(INV_RAIZ + t);
        }
        continue;
      }
      if (rePk.test(s) && !/:has\(|m-txt-|bs-guest|bs-sin-|fondo-vivo/.test(s)) {
        let t = s, q = true;
        while (q) { q = false; for (const a of ARMAZON) { if (a.test(t)) { t = t.replace(a, ''); q = true; } } }
        if (!/^(html|body)\b/.test(t)) dePk.push('#dkHome ' + t, '#dkTrip ' + t);
      }
      if (reTs.test(s) && !/:has\(|m-txt-|bs-guest|bs-sin-|fondo-vivo|m-vl/.test(s)) {
        let t = s, q = true;
        while (q) { q = false; for (const a of ARMAZON) { if (a.test(t)) { t = t.replace(a, ''); q = true; } } }
        if (!/^(html|body)\b/.test(t)) deTs.push('#dkVentas ' + t);
      }
      if (reRo.test(s) && !/:has\(|m-txt-|bs-guest|bs-sin-|fondo-vivo/.test(s)) {
        let t = s, q = true;
        while (q) { q = false; for (const a of ARMAZON) { if (a.test(t)) { t = t.replace(a, ''); q = true; } } }
        if (!/^(html|body)\b/.test(t)) deRo.push('#dkRo ' + t);
      }
      if (reOrd.test(s) && !/:has\(|m-txt-|bs-guest|bs-sin-|fondo-vivo|#moAcc|#moRun|m-tx-hueco/.test(s)) {
        let t = s, q = true;
        while (q) { q = false; for (const a of ARMAZON) { if (a.test(t)) { t = t.replace(a, ''); q = true; } } }
        if (!/^(html|body)\b/.test(t)) deOrd.push('#dkoDet ' + t);
      }
      // .m-hero-ln .m-hln es la tarjeta del Home, no Sent.
      if (reSent.test(s) && !/:has\(|m-txt-|bs-guest|bs-sin-|fondo-vivo|m-hero|#mhAcc|m-det-fijo|m-tx-hueco/.test(s)) {
        let t = s, q = true;
        while (q) { q = false; for (const a of ARMAZON) { if (a.test(t)) { t = t.replace(a, ''); q = true; } } }
        if (!/^(html|body)\b/.test(t)) deSent.push(SENT_RAIZ + t);
      }
      // Invoices también: sin esto le llegaban sólo las sueltas y le faltaba
      // el radio de 15 px de las tarjetas (`:is(#mScreens…) .m-hcard`), así
      // que app.css las dejaba en píldora (Axel, en el iPad, 2026-11-26).
      if (reInv.test(s) && !/:has\(|m-txt-|bs-guest|bs-sin-|fondo-vivo|m-hero|#mhAcc|m-det-fijo|m-tx-hueco|#mInvHide/.test(s)) {
        let t = s, q = true;
        while (q) { q = false; for (const a of ARMAZON) { if (a.test(t)) { t = t.replace(a, ''); q = true; } } }
        if (!/^(html|body)\b/.test(t)) deInv.push(INV_RAIZ + t);
      }
      if (!reClase.test(s)) continue;
      // Lo que depende del tamaño de letra del teléfono o del modo invitado
      // no aplica en el escritorio.
      if (/m-txt-|bs-guest|bs-sin-|m-on\b|fondo-vivo/.test(s)) continue;
      // La pantalla de editar del teléfono (.m-ed) lleva la tarjeta en
      // grande (product-hero, `grande`, 2026-12-09): es suya, no de la
      // ficha del escritorio.
      if (/\.m-ed(?![\w-])/.test(s)) continue;
      // La ficha de "Do we have" como pantalla (.m-edf, F1) es sólo del
      // teléfono: el escritorio sigue pintando la ficha en su panel.
      if (/\.m-edf(?![\w-])/.test(s)) continue;
      let quitado = true;
      while (quitado) {
        quitado = false;
        for (const a of ARMAZON) {
          if (a.test(s)) { s = s.replace(a, ''); quitado = true; }
        }
      }
      if (/^(html|body)\b/.test(s)) continue;               // otras raíces: no son de la ficha
      // La misma ficha vive en el buscador (#dkBuscar) y en el panel del
      // producto de Inventory (#dkiPanel, desk-inventory.js).
      nuevos.push('#dkBuscar ' + s, '#dkiPanel ' + s);
    }
    const decl = r.decl.split(';').map(d => d.trim()).filter(Boolean).map(d => '    ' + d + ';').join('\n');
    if (!decl) continue;
    if (nuevos.length) reglas.push('  ' + nuevos.join(',\n  ') + ' {\n' + decl + '\n  }');
    if (deRo.length) ro.push('  ' + deRo.join(',\n  ') + ' {\n' + decl + '\n  }');
    if (deTs.length) ts.push('  ' + deTs.join(',\n  ') + ' {\n' + decl + '\n  }');
    if (dePk.length) pk.push('  ' + dePk.join(',\n  ') + ' {\n' + decl + '\n  }');
    if (deInv.length) inv.push('  ' + deInv.join(',\n  ') + ' {\n' + decl + '\n  }');
    if (deSent.length) sent.push('  ' + deSent.join(',\n  ') + ' {\n' + decl + '\n  }');
    if (deOrd.length) ord.push('  ' + deOrd.join(',\n  ') + ' {\n' + decl + '\n  }');
    const deEd = soloSent ? [] : sel.map(aEd).concat(sel.map(aEdf)).filter(Boolean);
    if (deEd.length) ed.push('  ' + deEd.join(',\n  ') + ' {\n' + decl + '\n  }');
    const tec = sel.map(aTeclado).filter(Boolean);
    if (tec.length) teclado.push('  ' + tec.join(',\n  ') + ' {\n' + decl + '\n  }');
  }
  return '/* GENERADO por tools/compartir-ficha.js desde styles/mobile-app.css.\n' +
    ' * No se edita a mano: se cambia la regla del teléfono y se vuelve a correr\n' +
    ' * `node tools/compartir-ficha.js`. test-buscador-escritorio falla si no\n' +
    ' * está al día. Son la tarjeta y la ficha de "Do we have", colgadas del\n' +
    ' * panel del buscador del escritorio (#dkBuscar) y del producto de\n' +
    ' * Inventory (#dkiPanel), y la pantalla de\n' +
    ' * Running out, en su sección (#dkRo), y las ventas de Toast del Home\n' +
    ' * (#dkVentas). */\n' +
    '@media (min-width: 641px) {\n' + reglas.join('\n') + '\n\n' +
    '  /* La pantalla de producto del teléfono (.m-ed), en el panel del producto\n' +
    '     de Inventory: DESPUÉS de la ficha, para ganarle a la tarjeta chica. */\n' +
    ed.join('\n') + '\n\n' +
    '  /* Running out (mobile-running-out.js), en la sección del escritorio. */\n' +
    ro.join('\n') + '\n\n' +
    '  /* Las ventas de Toast (mobile-home.ventas), en el Home del escritorio. */\n' +
    ts.join('\n') + '\n\n' +
    '  /* Las pastillas de los paquetes de TripleSeat, en el Home y en su sección. */\n' +
    pk.join('\n') + '\n\n' +
    '  /* Orders (mobile-orders.js en modo escritorio), en el panel #dkoDet. */\n' +
    ord.join('\n') + '\n\n' +
    '  /* Sent (mobile-history.js en modo escritorio), en la vista Sent de Orders. */\n' +
    sent.join('\n') + '\n\n' +
    '  /* Invoices (mobile-invoices.js en modo escritorio), en la vista Invoices de Orders. */\n' +
    inv.join('\n') + '\n\n' +
    '  /* El teclado numérico (num-pad.js), en la hoja #mSheet del body. */\n' +
    teclado.join('\n') + '\n}\n';
}

const DESTINO = path.join(RAIZ, 'styles/desk-ficha.css');
if (require.main === module) {
  const nuevo = generar();
  if (process.argv.includes('--check')) {
    const viejo = fs.existsSync(DESTINO) ? fs.readFileSync(DESTINO, 'utf8') : '';
    if (viejo !== nuevo) { console.log('styles/desk-ficha.css no está al día: node tools/compartir-ficha.js'); process.exit(1); }
    console.log('al día');
  } else {
    fs.writeFileSync(DESTINO, nuevo);
    console.log('escrito ' + path.relative(RAIZ, DESTINO) + ' · ' + (nuevo.match(/\{\n/g) || []).length + ' reglas');
  }
}
module.exports = { generar, DESTINO };
