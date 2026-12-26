// Pour·IQ rediseñado (Axel, 2026-12-13): "Vamos a trabajar en la
// pantalla de pour iq para movil y escritorio, conservando todas las
// funciones actuales, protagonismo para review one by one".
//
// Lo que se protege:
//   1. Los datos compartidos (PourIqSection.datos/pendientes/deEstado,
//      senales, razones): el teléfono y el escritorio leen lo mismo.
//   2. El teléfono: More › Pour·IQ abre con el mazo (tarjeta al frente,
//      dos detrás), Raise/Lower en la tarjeta aplica UN paso y guarda en
//      la nube, Skip la deja para la próxima vez, la lista completa tiene
//      Apply por fila, Apply all pregunta antes y los grupos que no
//      cambian (Never ordered incluido) se pueden ver.
//   3. El escritorio: la vista nueva tapa la tabla de siempre (y la tabla
//      no se dibuja debajo), Review one by one abre la tarjeta de siempre
//      desde el producto tocado, Apply en la fila aplica, ⋯ › Classic view
//      vuelve a la tabla con todas sus funciones.
//   4. La tarjeta de revisión rediseñada sigue aplicando y saltando.
//   8. Full list: pestañas y proveedores pegados bajo el header y la
//      lista con su propio scroll, como Inventory y Orders.
//   9. Not changing this week: lo mismo con sus pestañas.
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const leer = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

let ok = 0, mal = 0;
const prueba = (n, c, d) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (d ? '  → ' + d : '')); } };
const espera = (ms) => new Promise(r => setTimeout(r, ms));

function montar(o) {
  o = o || {};
  const dom = new JSDOM('<!doctype html><body>' +
    '<div class="card section-card" id="pourIqSection"><div id="pourIqSectionBody"><div id="pourIqRoot"></div></div></div>' +
    '<div id="mScreens"><div class="m-screen on" id="piqHost"></div></div></body>',
    { url: 'https://x.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  const master = [];
  // 0–3 suben (par 4 → 6), 4–7 bajan (par 4 → 2), 8 en su par, 9 aprendiendo,
  // 10 sin órdenes. Dos proveedores.
  for (let i = 0; i < 11; i++) master.push({ item: 'Producto ' + i, code: 'ST' + i, vendor: i % 2 ? 'SOUTHERN' : 'BREAKTHRU', suggested: 4, onHand: 2, value: 20 });
  w.state = { master };
  w.parAdjustments = new Map();
  master.forEach((r, i) => {
    let p;
    if (i < 4) p = { status: 'ready', normalWeeks: 6, avgUsed: 3, suggestedOptimal: 6, currentSuggested: 4, adjustment: 1, weekly: [3, 3, 0, 3], stockoutWeeks: i === 0 ? 1 : 0 };
    else if (i < 8) p = { status: 'ready', normalWeeks: 6, avgUsed: 1, suggestedOptimal: 2, currentSuggested: 4, adjustment: -1, weekly: [1, 1, 1, 1] };
    else if (i === 8) p = { status: 'ready', normalWeeks: 6, avgUsed: 2, suggestedOptimal: 4, currentSuggested: 4, adjustment: 0, weekly: [2, 2, 2, 2] };
    else if (i === 9) p = { status: 'observing', normalWeeks: 2, avgUsed: 1, currentSuggested: 4 };
    else p = { status: 'never_ordered', normalWeeks: 0, avgUsed: 0, currentSuggested: 4 };
    w.parAdjustments.set(r.item + '||' + r.code, p);
  });
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://db.test', SUPABASE_KEY: 'k', LOCATION_NAME: 'The Crown Tavern', LOCATION_ID: 'crown' };
  w.parches = [];
  w.fetch = async (url, op) => {
    if (/\/locations\?/.test(String(url))) return { ok: true, status: 200, json: async () => [{ id: 'loc1' }], text: async () => '' };
    w.parches.push({ url: String(url), op });
    return { ok: true, status: 204, json: async () => [], text: async () => '' };
  };
  w.bsUpdatePourIqBadge = () => {};
  w.BarStockToast = { show: (t) => { (w.toasts = w.toasts || []).push(t); } };
  w.eval(leer('src/par-paso.js'));
  w.eval(leer('src/par-intelligence-section.js'));
  if (o.telefono) {
    w.pantallas = {};
    w.BarStockMobile = {
      register: (d) => { w.pantallas[d.id] = d; },
      enBanda: () => true, alVolverBanda: () => {}, volver: () => { w.volvio = true; }, ir: (id) => { w.fue = id; }
    };
    w.BarStockProductHero = { html: (r) => '<div class="m-fic">' + r.item + '</div>', tono: () => ({ c: '#38bdf8' }), siluetaGrande: () => '<svg></svg>' };
    w.BarStockProductWeeks = { semanas: async () => [{ semana: '2026-12-07', usado: 3 }] };
    w.eval(leer('src/mobile-pouriq.js'));
  }
  if (o.escritorio) {
    w.document.body.classList.add('dk');
    w.matchMedia = () => ({ matches: true });
    w.cabeceras = {};
    w.BarStockDeskHeader = {
      registrar: (s, spec) => { w.cabeceras[s] = spec; }, refrescar: () => {},
      boton: (b) => '<span data-dkc="' + b.acc + '">' + b.label + '</span>', vacio: () => '<span></span>',
      menu: (a, items) => { w.menuItems = items; }, cerrarMenu: () => {}, abiertoMenu: () => false
    };
    w.BarStockProductHero = { tono: () => ({ c: '#38bdf8' }), siluetaGrande: () => '<svg></svg>' };
    w.BarStockDialog = { confirmar: async (x) => { w.pregunto = x; return w.responder !== false; } };
    w.eval(leer('src/desk-pouriq.js'));
  }
  return w;
}

(async () => {
  console.log('\n1. Los datos compartidos');
  {
    const w = montar();
    const P = w.PourIqSection;
    const d = P.datos();
    prueba('cuenta lo que sube y lo que baja', d.counts.under === 4 && d.counts.over === 4, JSON.stringify(d.counts));
    prueba('y lo que no cambia: en su par, aprendiendo, sin órdenes', d.counts.on === 1 && d.counts.observing === 1 && d.counts.review === 1, JSON.stringify(d.counts));
    prueba('los proveedores con algo que revisar, por nombre', d.vendors.join() === 'BREAKTHRU,SOUTHERN', d.vendors.join());
    prueba('pendientes por dirección', P.pendientes({ dir: 'under' }).length === 4 && P.pendientes({ dir: 'over' }).length === 4);
    prueba('pendientes por proveedor', P.pendientes({ vendor: 'SOUTHERN' }).every(it => it.vendor === 'SOUTHERN') && P.pendientes({ vendor: 'SOUTHERN' }).length === 4);
    prueba('primero lo que sube', P.pendientes()[0]._piq.status === 'under');
    prueba('deEstado da los que no cambian', P.deEstado('review').length === 1 && P.deEstado('review')[0].item === 'Producto 10');
    prueba('"No vendor" para lo que no tiene', P.nombreVendor('') === 'No vendor' && P.nombreVendor('UNKNOWN') === 'No vendor' && P.nombreVendor('SOUTHERN') === 'Southern');
    const p0 = d.items.find(it => it.item === 'Producto 0');
    prueba('la señal de que se quedó sin nada', P.senales(p0).some(s => s.k === 'out'), JSON.stringify(P.senales(p0)));
    prueba('las razones dicen algo', P.razones(p0).length > 0);
    prueba('sin abrir la sección, calcula igual (el teléfono no la abre)', (() => { const w2 = montar(); return w2.PourIqSection.pendientes().length === 8; })());
  }

  console.log('\n2. El teléfono: el mazo');
  {
    const w = montar({ telefono: true });
    await espera(20);
    const def = w.pantallas.pouriq;
    prueba('se registra como pantalla del armazón, fuera de las pestañas', def && def.tab === false && def.icon === 'ti-brain');
    prueba('More la ofrece', w.BarStockMobilePourIq.puede());
    const host = w.document.getElementById('piqHost');
    def.mount(host);
    const st = host.querySelector('#mpqStack');
    prueba('el mazo: una al frente y dos detrás', st && st.querySelectorAll('.mpq-c').length === 3 && st.querySelector('.p-0') && st.querySelector('.p-1') && st.querySelector('.p-2'));
    const frente = st.querySelector('.p-0');
    prueba('la de delante dice 1 OF 8 y su proveedor', /1\s*OF\s*8/.test(frente.querySelector('.k').textContent.replace(/<[^>]+>/g, '')), frente.querySelector('.k').textContent);
    prueba('con Full screen, Skip y Raise to 5 en la tarjeta', frente.querySelector('[data-fs]') && frente.querySelector('[data-sk]') && /Raise to 5/.test(frente.querySelector('[data-ap]').textContent));
    prueba('chips de proveedor', host.querySelectorAll('#mpqVend [data-v]').length === 3);
    prueba('To raise / To lower debajo', /To raise/.test(host.textContent) && /To lower/.test(host.textContent));
    prueba('Everything else con Never ordered', /Never ordered/.test(host.textContent) && /Full list/.test(host.textContent));

    const primero = w.PourIqSection.pendientes()[0];
    frente.querySelector('[data-ap]').click();
    await espera(450);
    prueba('Raise guarda en la nube un paso', w.parches.some(x => /inventory_items/.test(x.url) && x.op && x.op.method === 'PATCH'), w.parches.map(x => x.url).join(' | '));
    prueba('y el producto sale de lo que falta esta semana (par 5)', primero._piq.status !== 'under' && primero._piq.currentSuggested === 5, primero._piq.status + ' ' + primero._piq.currentSuggested);
    prueba('la siguiente pasa al frente: 2 OF 8', /2\s*OF\s*8/.test(host.querySelector('#mpqStack .p-0 .k').textContent), host.querySelector('#mpqStack .p-0 .k').textContent);

    const segundo = host.querySelector('#mpqStack .p-0 [data-sk]').dataset.sk;
    host.querySelector('#mpqStack .p-0 [data-sk]').click();
    await espera(450);
    prueba('Skip no guarda nada', w.parches.length === 1);
    prueba('y la saltada no vuelve a salir en esta visita', host.querySelector('#mpqStack .p-0 [data-sk]').dataset.sk !== segundo);
    prueba('3 OF 8', /3\s*OF\s*8/.test(host.querySelector('#mpqStack .p-0 .k').textContent));
    def.mount(host);
    prueba('al volver a entrar, la saltada vuelve', host.querySelector('#mpqStack .p-0 [data-sk]').dataset.sk === segundo);

    console.log('\n3. El teléfono: lista, grupos, Apply all');
    host.querySelector('[data-ir="lista"]').click();
    prueba('la lista abre en To raise con sus filas', host.querySelectorAll('.mpq-fila').length === 3, host.querySelectorAll('.mpq-fila').length);
    prueba('cada fila con su Apply', host.querySelectorAll('.mpq-fila [data-ap]').length === 3);
    prueba('Review these one by one, arriba del menú', !!host.querySelector('#msSave.m-set-save'));
    host.querySelector('[data-dir="over"]').click();
    prueba('To lower', host.querySelectorAll('.mpq-fila').length === 4 && /Lower to 3/.test(host.querySelector('.mpq-fila [data-ap]').textContent));
    host.querySelector('.mpq-fila [data-ap]').click();
    await espera(30);
    prueba('Apply de la fila aplica', w.parches.length === 2 && host.querySelectorAll('.mpq-fila').length === 3);
    def.atras(host, true);
    prueba('atrás vuelve al mazo', !!host.querySelector('#mpqStack'));
    host.querySelector('[data-grupo="review"]').click();
    prueba('Never ordered se ve (en el escritorio estaba escondido)', /Producto 10/.test(host.textContent));
    def.atras(host, true);
    host.querySelector('[data-todos]').click();
    const hoja = w.document.getElementById('mSheet');
    prueba('Apply all pregunta en una hoja, sin aplicar nada', hoja && /Apply all 6 changes/.test(hoja.textContent) && w.parches.length === 2);
    hoja.querySelector('.no').click();
    prueba('Cancel no aplica', !w.document.getElementById('mSheet') && w.parches.length === 2);
    host.querySelector('[data-todos]').click();
    w.document.querySelector('#mSheet .si').click();
    await espera(50);
    prueba('Apply aplica todos', w.parches.length === 8, w.parches.length);
    prueba('y el mazo dice que terminó', !!host.querySelector('.mpq-fin'));

    console.log('\n4. El teléfono: pantalla completa');
    const w2 = montar({ telefono: true });
    await espera(20);
    const h2 = w2.document.getElementById('piqHost');
    w2.pantallas.pouriq.mount(h2);
    h2.querySelector('#mpqStack .p-0 [data-fs]').click();
    const ed = h2.querySelector('.mpq-ed');
    prueba('abre la tarjeta entera', ed && /Pour·IQ suggests/.test(ed.textContent) && /Used per week/.test(ed.textContent) && /This product/.test(ed.textContent));
    prueba('con Skip y Raise abajo', ed.querySelector('#msRecv') && /Raise to 5/.test(ed.querySelector('#msAdd').textContent));
    await espera(20);
    prueba('lo usado por semana se dibuja', !!ed.querySelector('.mpq-ch'));
    ed.querySelector('#msAdd').click();
    await espera(30);
    prueba('Raise aplica y sigue con el siguiente', w2.parches.length === 1 && /Raise to 5|Lower to 3/.test(h2.querySelector('.mpq-ed #msAdd').textContent));
    w2.pantallas.pouriq.atras(h2, true);
    prueba('atrás la cierra', !h2.querySelector('.mpq-ed') && !!h2.querySelector('#mpqStack'));
  }

  console.log('\n5. El escritorio');
  {
    const w = montar({ escritorio: true });
    await espera(20);
    const sec = w.document.getElementById('pourIqSection');
    const root = w.document.getElementById('pourIqRoot');
    prueba('se registra en el header de sitios fijos', !!w.cabeceras.pourIq);
    prueba('la vista nueva vive dentro de la sección', sec.firstElementChild.id === 'dkPiq');
    let escrituras = 0;
    new w.MutationObserver((l) => { escrituras += l.length; }).observe(root, { childList: true, subtree: true });
    sec.classList.add('bs-active-section');
    await espera(20);
    const c = w.document.getElementById('dkPiq');
    prueba('al abrir pinta la revisión y el resumen', /This week's review/.test(c.textContent) && /Review one by one · 8/.test(c.textContent) && /To raise/.test(c.textContent));
    prueba('la tabla de siempre no se dibuja debajo', escrituras === 0, escrituras + ' cambios');
    w.PourIqSection.refresh();
    await espera(20);
    prueba('ni con un aviso del inventario', escrituras === 0, escrituras + ' cambios');
    prueba('filas por grupos, con Apply', c.querySelectorAll('.mq-fila').length === 8 && c.querySelectorAll('.mq-fila [data-ap]').length === 8);
    const vs = w.cabeceras.pourIq.vistas();
    prueba('vistas: To change, On par, Done this week, Still learning, Never ordered', ['To change', 'On par', 'Done this week', 'Still learning', 'Never ordered'].every(t => vs.indexOf(t) >= 0));
    w.PourIqSection._openQueue = (o) => { w.cola = o; };
    const quinta = c.querySelectorAll('.mq-fila')[4];
    quinta.click();
    prueba('tocar una fila abre la revisión desde ese producto, sin los martinis', w.cola && w.cola.desde === quinta.dataset.rev && w.cola.intro === false, JSON.stringify(w.cola));
    c.querySelector('[data-cola]').click();
    prueba('Review one by one abre la revisión entera', w.cola && !w.cola.desde && w.cola.intro === true);
    c.querySelector('.mq-fila [data-ap]').click();
    await espera(30);
    prueba('Apply de la fila guarda un paso', w.parches.length === 1 && c.querySelectorAll('.mq-fila').length === 7);
    w.responder = false;
    w.cabeceras.pourIq.alClic({}, { dataset: { dkc: 'todos' } });
    await espera(20);
    prueba('Apply all pregunta, y sin el sí no aplica', w.pregunto && w.parches.length === 1);
    w.responder = true;
    w.cabeceras.pourIq.alClic({}, { dataset: { dkc: 'todos' } });
    await espera(50);
    prueba('con el sí, aplica todos', w.parches.length === 8, w.parches.length);
    w.cabeceras.pourIq.alClic({}, { dataset: { dkc: 'vista', vista: 'review' } });
    prueba('Never ordered se puede ver', /Producto 10/.test(c.textContent));
    const ex = w.cabeceras.pourIq.extras();
    const clas = ex.find(x => x.label === 'Classic view');
    prueba('⋯ tiene Classic view', !!clas);
    clas.fn();
    await espera(20);
    prueba('Classic view: la tabla de siempre vuelve y se dibuja', sec.classList.contains('dkq-clasico') && root.children.length > 0 && !w.BarStockDeskPourIq.tapa());
    sec.classList.remove('bs-active-section');
    await espera(20);
    prueba('cerrar la sección no deja el vigilante en un bucle', !sec.classList.contains('dkq-clasico'));
  }

  console.log('\n6. La tarjeta de revisión rediseñada');
  {
    const w = montar();
    w.BarStockProductHero = { tono: () => ({ c: '#38bdf8' }), siluetaGrande: () => '<svg></svg>' };
    w.PourIqSection._openQueue({ vendor: 'ALL', intro: false });
    const ov = w.document.getElementById('piqQueueOverlay');
    prueba('abre sin martinis cuando se pide', ov && !!ov.querySelector('.piq-qc'));
    prueba('dice el par de ahora y el nuevo', /par this week/i.test(ov.textContent));
    prueba('con su botón Raise to 5', /Raise to 5/.test(ov.querySelector('.piq-queue-primary').textContent));
    let avisos = 0;
    w.PourIqSection.alCambiar(() => { avisos++; });
    await w.PourIqSection._queueApply();
    prueba('aplicar guarda y pasa al siguiente', w.parches.length === 1 && /2 OF 8/i.test(ov.textContent.replace(/\s+/g, ' ')), ov.textContent.replace(/\s+/g, ' ').slice(0, 120));
    prueba('y avisa al teléfono y al escritorio', avisos > 0);
    w.PourIqSection._queueSkip();
    prueba('saltar pasa al siguiente sin guardar', w.parches.length === 1 && /3 OF 8/i.test(ov.textContent.replace(/\s+/g, ' ')));
  }

  console.log('\n7. La cabecera del teléfono: Pour·IQ donde estaba la campana (2026-12-13)');
  {
    const w = montar({ telefono: true });
    await espera(20);
    const banda = w.document.createElement('header');
    banda.id = 'mBand';
    banda.innerHTML = '<span class="m-band-izq"></span><span class="m-band-ico"></span>';
    w.document.body.insertBefore(banda, w.document.body.firstChild);
    w.BarStockMobilePourIq.cabecera();
    const b = w.document.querySelector('#mBand .m-band-ico #mPiqHdr');
    prueba('el botón entra en el grupo de la derecha, el primero', !!b && w.document.querySelector('#mBand .m-band-ico').firstElementChild.contains(b));
    prueba('con el cerebro', !!b && !!b.querySelector('.ti.ti-brain'));
    const n = b && b.querySelector('.m-ico-n');
    prueba('y el número de lo que espera revisión, en ámbar', !!n && !n.hidden && n.textContent === '8' && n.classList.contains('m-ico-n-am'), n && n.textContent);
    prueba('lo dice en voz alta', /8 to review/.test(b.getAttribute('aria-label')));
    b.click();
    prueba('al tocarlo abre Pour·IQ', w.fue === 'pouriq');
    // Con nada que revisar, el número se va (y el botón se queda).
    const P = w.PourIqSection;
    const orig = P.datos;
    P.datos = () => { const d = orig(); d.counts.over = 0; d.counts.under = 0; return d; };
    w.BarStockMobilePourIq.cabecera();
    const b2 = w.document.getElementById('mPiqHdr');
    prueba('sin nada que revisar, sin número', !!b2 && b2.querySelector('.m-ico-n').hidden && b2.getAttribute('aria-label') === 'Pour·IQ');
    prueba('y un solo botón, no uno por cada repintado', w.document.querySelectorAll('#mPiqHdr').length === 1);
    P.datos = orig;

    const tabs = leer('src/mobile-tabs.js');
    prueba('More: Notifications la primera fila', tabs.indexOf('id="mMoreNotif"') > 0 && tabs.indexOf('id="mMoreNotif"') < tabs.indexOf('id="mMoreAlta"'));
    prueba('con su número y abriendo el panel de siempre', /id="mMoreNotifN"/.test(tabs) && /BarStockMobileNotif\.abrir\(\)/.test(tabs));
    prueba('y Pour·IQ se queda en More', /id="mMorePiq"/.test(tabs));
    const css = leer('styles/mobile-app.css');
    prueba('el número ámbar tiene su estilo', /\.m-ico-n\.m-ico-n-am\s*\{[^}]*#f59e0b/.test(css));
    prueba('el escritorio no cambia: sin cabecera nueva allí', !/mPiqHdr/.test(leer('src/desk-pouriq.js')));
  }

  console.log('\n8. Full list: pestañas y proveedores pegados, la lista rueda (2026-12-13)');
  {
    const w = montar({ telefono: true });
    await espera(20);
    w.enganches = [];
    w.BarStockBandDock = { enganchar: (o) => { w.enganches.push(o); } };
    const host = w.document.getElementById('piqHost');
    w.pantallas.pouriq.mount(host);
    host.querySelector('[data-ir="lista"]').click();
    const sc = host.querySelector(':scope > #mpqScroll');
    const peg = sc && sc.querySelector(':scope > #mpqPeg');
    prueba('la lista lleva su propio scroll, como Inventory y Orders', !!sc);
    prueba('To raise / To lower y los proveedores van en el bloque pegado', !!peg && !!peg.querySelector('[data-dir="under"]') && !!peg.querySelector('[data-dir="over"]') && !!peg.querySelector('#mpqVend'));
    prueba('las filas no: ellas son lo que rueda', !!peg && !peg.querySelector('.mpq-fila') && sc.querySelectorAll('#mpqCuerpo .mpq-fila').length === 4);
    const ult = w.enganches[w.enganches.length - 1];
    prueba('se engancha a band-dock como Inventory: acoplado desde el principio', !!ult && ult.pantalla === host && ult.scroll === sc && ult.pegado === peg && ult.siempre === true);
    prueba('sin nombre: el de la banda ya lo pone enBanda', !!ult && !ult.nombre);
    prueba('Review these one by one sigue ahí', !!host.querySelector('#msSave.m-set-save'));
    sc.scrollTop = 120;
    host.querySelector('.mpq-fila [data-ap]').click();
    await espera(30);
    prueba('Apply en una fila no rehace el marco (no te devuelve arriba)', host.querySelector('#mpqScroll') === sc && sc.scrollTop === 120 && host.querySelectorAll('.mpq-fila').length === 3, sc.scrollTop);
    host.querySelector('[data-dir="over"]').click();
    prueba('cambiar de pestaña sí vuelve arriba', host.querySelector('#mpqScroll') === sc && sc.scrollTop === 0 && host.querySelectorAll('.mpq-fila').length === 4);
    sc.scrollTop = 80;
    host.querySelector('#mpqVend [data-v="SOUTHERN"]').click();
    prueba('y cambiar de proveedor también', sc.scrollTop === 0 && [...host.querySelectorAll('.mpq-fila')].every(r => /Southern/.test(r.textContent)));
    w.pantallas.pouriq.atras(host, true);
    prueba('al volver al mazo, el marco de la lista se va', !host.querySelector('#mpqScroll') && !!host.querySelector('#mpqStack'));
    // Con el band-dock de verdad: las mismas clases que Inventory.
    const w3 = montar({ telefono: true });
    await espera(20);
    w3.eval(leer('src/band-dock.js'));
    const h3 = w3.document.getElementById('piqHost');
    w3.pantallas.pouriq.mount(h3);
    h3.querySelector('[data-ir="lista"]').click();
    const sc3 = h3.querySelector('#mpqScroll'), peg3 = h3.querySelector('#mpqPeg');
    prueba('con band-dock: la lista rueda sola y el bloque se pega', sc3.classList.contains('m-dock-scroll') && sc3.classList.contains('m-dock-siempre') && peg3.classList.contains('m-dock-pegado'));
    prueba('con el desenfoque detrás, una sola vez aunque se repinte', (() => { h3.querySelector('[data-dir="over"]').click(); return peg3.querySelectorAll(':scope > .m-dock-velo').length === 1; })());
    const pq = leer('src/mobile-pouriq.js');
    prueba('no toca Realtime', !/realtime|channel\(/i.test(pq));
  }

  console.log('\n9. Not changing this week: pestañas pegadas, la lista rueda (2026-12-13)');
  {
    const w = montar({ telefono: true });
    await espera(20);
    w.eval(leer('src/band-dock.js'));
    const host = w.document.getElementById('piqHost');
    w.pantallas.pouriq.mount(host);
    host.querySelector('[data-grupo="on"]').click();
    const sc = host.querySelector(':scope > #mpqgScroll');
    const peg = sc && sc.querySelector(':scope > #mpqgPeg');
    prueba('la lista lleva su propio scroll', !!sc && sc.classList.contains('m-dock-scroll') && sc.classList.contains('m-dock-siempre'));
    prueba('On par / Done / Learning / Never y su explicación van pegados', !!peg && peg.classList.contains('m-dock-pegado') && peg.querySelectorAll('[data-g]').length === 4 && !!peg.querySelector('.mpq-expl'));
    prueba('las filas ruedan debajo', !peg.querySelector('.mpq-wat') && sc.querySelectorAll('#mpqgCuerpo .mpq-wat').length === 1);
    sc.scrollTop = 60;
    host.querySelector('[data-g="observing"]').click();
    prueba('otra pestaña: mismo marco, arriba, y su explicación', host.querySelector('#mpqgScroll') === sc && sc.scrollTop === 0 && /4 normal weeks/.test(peg.textContent) && /Producto 9/.test(sc.textContent));
    prueba('el desenfoque una sola vez', peg.querySelectorAll(':scope > .m-dock-velo').length === 1);
    w.pantallas.pouriq.atras(host, true);
    host.querySelector('[data-ir="lista"]').click();
    prueba('Full list arma su propio marco, no el de esta', !!host.querySelector('#mpqScroll #mpqPeg') && !host.querySelector('#mpqgScroll'));
  }

  console.log(`\n${ok} ok, ${mal} mal`);
  process.exit(mal ? 1 : 0);
})();
