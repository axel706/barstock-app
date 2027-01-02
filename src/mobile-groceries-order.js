(() => {
  if (window.BarStockMobileGroceriesOrder) return;

  // ── Groceries: la orden ──────────────────────────────────────────────
  //
  // Lámina "Inventario sin alcohol" (Axel, 2027-01-01), fase 3: "la
  // pantalla de órdenes con el mismo sistema actual". Son las pantallas
  // de Orders › Open, con sus clases y sus ids (#moSend, #moAdd, #mrGo):
  // el cristal, los colores y lo que se esconde a quien no puede ordenar
  // cuelgan de esos nombres en mobile-app.css. Todo se busca dentro de
  // `host`, y las dos pantallas no se ven nunca a la vez.
  //
  // Lo que se pide, guardarlo y mandarlo, en groceries-order.js. El PDF,
  // en groceries-pdf.js.

  // De qué categoría se habla: la elegida en HouStock, y en el bar siempre
  // Groceries (house-categorias.js). Lo que espera a la nube se queda con
  // la suya en una variable: mientras tanto se puede elegir otra.
  const B = () => window.BarStockCategorias;
  const MC = () => window.BarStockMobileCategorias;
  const de = (k, w) => () => (B() ? B().actual()[k]() : window[w]);
  const cat = () => (B() ? B().actual() : { k: 'groceries', n: 'Groceries' });
  const O = de('o', 'BarStockGroceriesOrder');
  const C = de('c', 'BarStockGroceriesCount');
  const G = de('g', 'BarStockGroceries');
  const PDF = () => window.BarStockGroceriesPdf;
  const U = de('u', 'BarStockGroceriesUse');
  const M = () => window.BarStockMobile;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const n2 = (n) => String(Math.round(Number(n) * 100) / 100);
  const aviso = (t) => { const T = window.BarStockToast; if (T && T.show) try { T.show(t); } catch (e) {} };
  const puede = (k) => { const P = window.BarStockGuest; return !P || !P.puede || (P.dePersona || P.puede)(k); };
  const NY = { timeZone: 'America/New_York' };
  const f = (o) => (t) => new Intl.DateTimeFormat('en-US', Object.assign({}, o, NY)).format(new Date(t));
  const dia = f({ weekday: 'short', month: 'short', day: 'numeric' }), diaCorto = f({ month: 'short', day: 'numeric' }), hora = f({ hour: 'numeric', minute: '2-digit' });
  const plural = (n, uno, varios) => n + ' ' + (n === 1 ? uno : varios);
  const productos = (n) => plural(n, 'product', 'products');
  const veces = (ls) => productos(ls.length);

  // _vista: 'lista' | 'orden' | 'revisar' | 'una' | 'hecha'. _de: de dónde
  // se abrió la orden, para que atrás vuelva ahí.
  let _host = null, _vista = 'lista', _de = 'lista', _id = '', _nuevo = '', _cat = '';
  // La revisión: a quién, la nota, y la orden ya guardada. Mientras haya
  // `orden`, volver a intentarlo manda el correo y nada más.
  let R = null;
  const nuevaRevision = (orden) => ({ orden: orden || null, reenvio: !!orden, to: orden && orden.sentTo.length ? orden.sentTo.slice() : O().estado().para.slice(),
    tocado: false, nota: '', abierta: false, recordar: true, paso: 0, fallo: '', err: '' });

  const alaVista = () => !!(_host && _host.classList.contains('on'));
  const arriba = () => { const s = _host && _host.closest('.m-screens'); if (s) s.scrollTop = 0; if (window.scrollTo) window.scrollTo(0, 0); };
  function ver(v) { _vista = v; _host._html = ''; arriba(); pintar(); }
  // En HouStock, Orders es pestaña: su lista no tiene atrás, y de una orden
  // se vuelve a ella. En el bar, a la entrada de Groceries.
  const casa = () => { const L = window.BarStockLado; return !!L && L.actual() === 'house'; };
  const alHub = () => { if (casa()) ver('lista'); else M().ir('groceries'); };
  const volver = { lista: alHub, orden: () => (_de === 'lista' ? ver('lista') : alHub()),
    revisar: () => { const r = R; if (r.paso) return; R = null; if (r.orden) abrirUna(r.orden.id); else ver('orden'); },
    una: () => ver('lista'), hecha: () => { R = null; ver('lista'); } };
  const banda = (t, s, raiz) => { const m = M(); if (!m || !m.enBanda) return; m.enBanda(t, s, '', raiz); if (m.alVolverBanda) m.alVolverBanda(raiz ? null : () => volver[_vista]()); };
  function poner(html) { if (_host._html === html) return false; _host._html = html; _host.innerHTML = html; return true; }
  const nada = (ico, t, s) => '<div class="m-nada"><span class="m-nada-i"><i class="ti ti-' + ico + '" aria-hidden="true"></i></span><b>' + t + '</b><small>' + s + '</small></div>';

  function abrirUna(id) { _id = id; ver('una'); }
  function verLista() { _vista = 'lista'; M().ir('groceries-order'); }
  // Desde la entrada, un conteo cerrado o el Home.
  function abrir(de) { _de = de || 'hub'; _vista = 'orden'; M().ir('groceries-order'); }

  // ── Las órdenes ──────────────────────────────────────────────────────

  function lista() {
    banda('Orders', casa() ? '' : 'Groceries', casa());
    const tabs = casa() && MC() ? MC().pestanas() : '';
    const e = O().estado(), c = C().estado().cerrados[0], ya = O().yaPedida(), n = O().lineas().length, hace = puede('ordenes') && !!c;
    const html = tabs + (e.fallo ? '<div class="m-set-err">' + esc(e.fallo) + '</div>' : '') +
      (hace ? '<div class="m-cnt-car" style="margin-top:0"><div class="m-cnt-k">From the ' + esc(diaCorto(c.closedAt)) + ' count</div>' +
        '<div class="m-cnt-big">' + (ya ? (n ? n + ' more to order' : 'Ordered') : n ? n + ' to order' : 'Nothing to order') + '</div>' +
        '<p class="m-cnt-p">' + esc(porque(n, ya)) + '</p>' +
        '<div class="m-gc-b"><button type="button" class="m-ro-b ' + (n ? 'm-ro-go' : 'm-ro-gh') + '" id="goIr">' + (n ? 'Order ' + productos(n) : ya ? 'Order something else' : 'Make an order') + '</button></div></div>' : '') +
      (e.pedidas.length ? '<div class="m-gc-sec"><span>Past orders</span></div>' + e.pedidas.map(o =>
        '<button type="button" class="m-cnt-lc" data-o="' + esc(o.id) + '"><b>' + esc(dia(o.createdAt)) + '</b><span class="r">' + veces(o.lines) + '</span>' +
        '<small>' + esc(o.by ? 'by ' + o.by : 'at ' + hora(o.createdAt)) + '</small><small class="r">' + (o.sentAt ? 'emailed' : 'marked as ordered') + '</small></button>').join('') : '') +
      (!hace && !e.pedidas.length ? nada('shopping-cart', 'No orders yet', 'They will show here once one is placed.') : '');
    if (!poner(html)) return;
    if (tabs) MC().atar(_host);
    const ir = _host.querySelector('#goIr');
    if (ir) ir.onclick = () => { _de = 'lista'; ver('orden'); };
    _host.querySelectorAll('[data-o]').forEach(b => { b.onclick = () => abrirUna(b.dataset.o); });
  }

  // Una frase que explica el número. Sin pares no sale nada solo, y eso
  // hay que decirlo: parecería que no hace falta nada.
  function porque(n, ya) {
    if (ya) return 'Ordered ' + dia(ya.createdAt) + ', ' + veces(ya.lines) + (ya.sentAt ? ', emailed to ' + ya.sentTo.join(', ') : '') + '.';
    const sin = G().estado().items.filter(i => i.par == null).length;
    return (n ? 'What is missing to reach each par.' : sin === G().estado().items.length ? 'No product has a par yet, so nothing comes in by itself.' : 'Everything counted is at its par.') +
      (sin && sin < G().estado().items.length ? ' ' + plural(sin, 'product has', 'products have') + ' no par: add those by hand.' : '');
  }

  // ── La orden ─────────────────────────────────────────────────────────

  // ── Lo sugerido ─────────────────────────────────────────────────────
  //
  // Debajo de la línea, como en el bar: "no me gusta que la cantidad a
  // pedir sea la que la app sugiere". Es lo que se usa en una semana menos
  // lo que hay, y pedir eso o un poco más cuenta como seguirlo: lo juzga
  // la misma función (sugerido.js). Sin uso todavía no sale nada.
  const SU = () => window.BarStockSugerido;
  const usa = (s) => 'to last a week: ' + (s.sube ? 'rising, ' : '') + 'about ' + U().num(s.porSemana) + ' used' + (s.viene ? ', ' + n2(s.viene) + ' on the way' : '');
  function sugHtml(l) {
    if (!U() || !SU()) return '';
    const s = U().sugerido(l.i.id);
    const caja = (c, t, d, b) => '<div class="m-ord-sg m-ord-un' + c + '"><span><b class="m-ord-un-n">' + t + '</b>' + d + '</span>' + (b || '') + '</div>';
    if (!s) return U().vacio(l.i.id) ? caja('', 'No suggestion yet', 'It was out the whole week, so there is no use to go by') : '';
    const j = SU().juzgar(l.q, s.n);
    const t = j === 'mucho' ? 'That’s a lot: ' + (s.n ? n2(l.q - s.n) + ' over the suggested ' + s.n : 'none suggested') : !s.n ? 'None suggested'
      : j === 'bien' ? '<i class="ti ti-check" aria-hidden="true"></i> Covers the suggested ' + s.n : 'Suggested ' + s.n;
    return caja(j === 'mucho' ? ' mucho' : j === 'bien' && s.n ? ' bien' : '', t, s.n ? usa(s) : 'What’s on hand is enough ' + usa(s),
      s.n && j !== 'bien' ? '<button type="button" class="m-ord-use" data-use="' + s.n + '">Use ' + s.n + '</button>' : '');
  }
  // Lo que no está en la orden (en su par, o sin par) y no llega a la
  // semana, con su Add: el bloque "Not on this order" del bar. Con lo de
  // este conteo ya pedido no sale: lo que se dejó fuera fue a propósito.
  function otros() {
    if (!U() || !SU() || O().yaPedida()) return [];
    const no = new Set(O().lineas().map(l => l.i.id).concat(O().fuera().map(x => x.i.id)));
    return U().usados().filter(x => !no.has(x.i.id)).map(x => ({ i: x.i, s: U().sugerido(x.i.id) })).filter(x => x.s && x.s.n > 0);
  }

  function linea(l) {
    const i = l.i, mano = l.sug > 0 && l.q !== l.sug, u = G().unidadDe(i.unit, l.q);
    const uh = G().unidadDe(i.unit, i.par != null ? i.par : l.hay);
    const s = l.hay == null ? 'Never counted' + (i.par != null ? ' · par ' + n2(i.par) : '') : n2(l.hay) + (i.par != null ? ' of ' + n2(i.par) : '') + (uh ? ' ' + uh : '') + ' on hand' + (i.par == null ? ' · no par' : '');
    const nuevo = _nuevo === i.id;
    return '<div class="m-ord-l' + (mano ? ' editada' : '') + (nuevo ? ' m-ord-nuevo' : '') + '" data-id="' + esc(i.id) + '"><div class="m-ord-l-top"><span class="m-ord-l-n">' + esc(G().nombreDe(i)) + '</span>' +
      (nuevo ? '<span class="m-ord-added">added</span>' : mano ? '<span class="m-ord-ed">edited</span>' : l.hay === 0 ? '<span class="m-ord-out">out</span>' : '') +
      '<button type="button" class="m-ord-x" aria-label="Leave out of this order"><i class="ti ti-x" aria-hidden="true"></i></button></div>' +
      '<div class="m-ord-l-s">' + esc(s) + '</div>' +
      '<div class="m-ord-q"><button type="button" data-q="-1" aria-label="One less">−</button><input type="number" inputmode="numeric" min="0" step="1" value="' + l.q + '" aria-label="Quantity to order">' +
      '<button type="button" data-q="1" aria-label="One more">+</button>' + (u ? '<span class="m-ord-l-t m-gc-u">' + u + '</span>' : '') + '</div>' +
      (mano ? '<button type="button" class="m-ord-undo">Up to par is ' + l.sug + ' · <b>undo</b></button>' : '') + sugHtml(l) + '</div>';
  }

  function orden() {
    const c = C().estado().cerrados[0], ls = O().lineas(), fu = O().fuera(), ya = O().yaPedida();
    banda(cat().n + ' order', [ls.length ? plural(ls.length, 'line', 'lines') : '', c ? 'from the ' + diaCorto(c.closedAt) + ' count' : ''].filter(Boolean).join(' · '));
    const ot = otros();
    const html = (ya ? '<div class="m-gc-ya2">' + esc(porque(0, ya)) + ' Add here only what was left out.</div>' : '') +
      (ls.length ? ls.map(linea).join('') : nada('shopping-cart', ya ? 'Already ordered' : 'Nothing to order', ya ? 'Add anything else with the green button.' : esc(porque(0)) + ' Add what you need with the green button.')) +
      (ot.length ? '<div class="m-ord-k">Not on this order &middot; BarStock would add ' + ot.length + '</div>' + ot.map(x => { const h = C().ultimo(x.i.id);
        return '<div class="m-ord-l m-ord-extra"><div class="m-ord-l-top"><span class="m-ord-l-n">' + esc(G().nombreDe(x.i)) + '</span><button type="button" class="m-ord-use m-ord-add-sg" data-mas="' + esc(x.i.id) + '" data-n="' + x.s.n + '">Add ' + x.s.n + '</button></div>' +
          '<div class="m-ord-l-s">' + n2(h.q) + ' on hand · ' + (x.i.par == null ? 'no par' : 'at par ' + n2(x.i.par)) + '</div><div class="m-ord-why">' + esc(x.s.n + ' ' + usa(x.s)) + '</div></div>'; }).join('') : '') +
      (fu.length ? '<div class="m-ord-fuera"><div class="m-ord-fuera-h">Left out of this order · ' + fu.length + '</div>' + fu.map(x =>
        '<div class="m-ord-fl"><span class="m-ord-fl-n">' + esc(G().nombreDe(x.i)) + '</span><small>' + x.sug + ' to par</small><button type="button" class="m-ord-volver" data-v="' + esc(x.i.id) + '">Bring back</button></div>').join('') + '</div>' : '') +
      '<div class="m-tx-hueco"></div><div id="moAcc">' + (ls.length ? '<button type="button" id="moSend">Review and send</button>' : '') +
      '<button type="button" id="moAdd" aria-label="Add a product"><i class="ti ti-plus" aria-hidden="true"></i></button></div>';
    if (!poner(html)) return;
    const q = (s) => _host.querySelector(s);
    _host.querySelectorAll('[data-mas]').forEach(b => { b.onclick = () => { _nuevo = b.dataset.mas; O().cambiar(b.dataset.mas, Number(b.dataset.n)); }; });
    _host.querySelectorAll('.m-ord-l[data-id]').forEach(k => {
      const id = k.dataset.id, inp = k.querySelector('input'), va = (n) => { _nuevo = ''; O().cambiar(id, n); };
      k.querySelector('.m-ord-x').onclick = () => va(0);
      k.querySelectorAll('[data-q]').forEach(b => { b.onclick = () => va(Math.max(0, (Number(inp.value) || 0) + Number(b.dataset.q))); });
      // change y no input: escribiendo 12 se pasa por 1. Borrarlo entero no
      // es un cero: se queda como estaba.
      inp.onchange = () => { if (inp.value.trim() === '') { _host._html = ''; orden(); } else va(Number(inp.value)); };
      const u = k.querySelector('.m-ord-undo');
      if (u) u.onclick = () => va(null);
      const us = k.querySelector('[data-use]');
      if (us) us.onclick = () => va(Number(us.dataset.use));
    });
    _host.querySelectorAll('[data-v]').forEach(b => { b.onclick = () => O().cambiar(b.dataset.v, null); });
    if (q('#moSend')) q('#moSend').onclick = () => { _nuevo = ''; R = nuevaRevision(); ver('revisar'); };
    const mas = q('#moAdd'), MO = window.BarStockMobileOrders;
    mas.onclick = () => (MO && MO.salirDelBoton ? MO.salirDelBoton(mas, agregar) : agregar());
    const nv = q('.m-ord-nuevo');
    if (nv && nv.scrollIntoView) nv.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  // El buscador a pantalla completa de la app, con esta lista. Lo elegido
  // entra con 1, o con lo que le falta para su par; lo que ya estaba no
  // cambia de cantidad.
  function agregar() {
    const B = window.BarStockBottleSearch;
    if (!B || !B.abrir) return;
    const it = G().estado().items, por = new Map(it.map(i => [G().nombreDe(i), i])), van = new Map(O().lineas().map(l => [l.i.id, l.q]));
    B.abrir({
      pantalla: true, titulo: cat().n + ' order', sub: 'Add to the order', que: 'products', verTodo: true,
      productos: [...por.keys()],
      grupo: (p) => por.get(p).section,
      detalle: (p) => { const i = por.get(p), u = C().ultimo(i.id);
        return van.has(i.id) ? 'in this order · ' + van.get(i.id) + ' to order' : [u ? n2(u.q) + ' on hand' : 'never counted', i.par != null ? 'par ' + n2(i.par) : 'no par'].join(' · '); },
      alElegir: (p) => {
        B.cerrar();
        const i = por.get(p);
        _nuevo = i.id; _host._html = '';
        if (van.has(i.id)) orden();
        else { O().cambiar(i.id, Math.max(1, O().yaPedida() ? 1 : O().falta(i))); if (alaVista()) pintar(); }
      }
    });
  }

  // ── Revisar y mandar ─────────────────────────────────────────────────

  const filas = (ls) => '<div class="m-rev-list">' + ls.map(l => '<div class="m-rev-l"><span class="q">' + l.qty + '×</span><span class="n">' + esc(l.name) + '</span><span class="v">' + G().unidadDe(l.unit, l.qty) + '</span></div>').join('') + '</div>';
  const botonPdf = '<button type="button" id="goPdf"><i class="ti ti-file-download" aria-hidden="true"></i> Download PDF</button>';
  function engancharPdf(o) {
    const b = _host.querySelector('#goPdf');
    if (window.BarStockLibs) window.BarStockLibs.preparar('pdf');
    if (b) b.onclick = async () => {
      b.disabled = true;
      try { await PDF().bajar(o(), cat().n); } catch (e) { aviso('No PDF: ' + ((e && e.message) || e)); }
      b.disabled = false;
    };
  }

  function revisar() {
    // Mientras se guarda, lo que se está guardando: en cuanto queda
    // colocada el borrador se vacía, y aquí aún no ha llegado la orden.
    const ls = R.orden ? R.orden.lines : R.van || O().copiar(), t = R.to, va = !!R.paso;
    if (!ls.length) return ver('orden');
    banda(R.reenvio ? 'Send it again' : 'Review the order', productos(ls.length));
    // Lo que ya estuviera guardado llega tarde a veces: entra sólo si
    // nadie ha tocado a quién se le manda.
    if (!R.tocado && !t.length) R.to = O().estado().para.slice();
    const paso = (n, s) => '<div class="' + (R.paso > n ? 'ok' : R.paso === n ? 'go' : '') + '">' + (R.paso > n ? '✓' : '●') + ' ' + s + '</div>';
    const html = '<div class="m-rev-enviar"><div class="m-rev-enviar-h">' + (R.reenvio ? 'Send this order again' : 'Send this order') + '</div><div class="m-rev-lab">To</div>' +
      (R.to.length ? '<div class="m-rev-chips">' + R.to.map((x, k) => '<span class="m-rev-chip">' + esc(x) + '<button type="button" data-k="' + k + '" aria-label="Remove ' + esc(x) + '"' + (va ? ' disabled' : '') + '><i class="ti ti-x" aria-hidden="true"></i></button></span>').join('') + '</div>' : '') +
      '<div class="m-rev-nuevo"><input type="email" id="mrMail" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" placeholder="' + (R.to.length ? 'Add another address' : 'Who buys it: name@email.com') + '"' + (va ? ' disabled' : '') + '><button type="button" id="mrOk" disabled>Add</button></div>' +
      (R.abierta ? '<div class="m-rev-lab">Note <span class="m-rev-op">· optional</span></div><textarea id="mrNota" class="m-rev-nota" rows="3" maxlength="1000" placeholder="A brand, a store, when it is needed…"' + (va ? ' disabled' : '') + '>' + esc(R.nota) + '</textarea><div class="m-rev-nota-pie">Shows at the top of the email. Not in the PDF.</div>'
        : '<button type="button" class="m-rev-nota-add" id="mrNotaAdd"><i class="ti ti-message-plus" aria-hidden="true"></i> Add a note</button>') +
      '<label class="m-rev-rec"><input type="checkbox" id="mrRec"' + (R.recordar ? ' checked' : '') + '><span>Remember for ' + esc(cat().n) + '</span></label>' +
      '<div class="m-gc-pdf">' + botonPdf + (R.orden ? '' : '<button type="button" id="goMarcar"' + (va ? ' disabled' : '') + '><i class="ti ti-check" aria-hidden="true"></i> Mark as ordered</button>') + '</div>' +
      (va ? '<div class="m-rev-pasos">' + (R.reenvio ? '' : paso(1, 'Saving the order')) + (R.soloMarcar ? '' : paso(2, 'Building the PDF and emailing ' + esc(R.to[0] || ''))) + '</div>' : '') +
      (R.fallo === 'duda' ? '<div class="m-rev-fallo duda"><b>The order is placed.</b> We could not confirm the email. It may well have gone out: ask whoever buys before sending it again.</div>'
        : R.fallo ? '<div class="m-rev-fallo">' + (R.reenvio ? '<b>The email did not go out.</b> The order is as it was. ' : '<b>The order is placed.</b> The email did not go out. ') + 'Try again from here.</div>' : '') +
      (R.err ? '<div class="m-rev-fallo"><b>Not placed.</b> ' + esc(R.err) + '</div>' : '') +
      '</div><div class="m-rev-lab">You are ordering</div>' + filas(ls) +
      '<div class="m-tx-hueco"></div><button type="button" class="m-rev-go m-rev-fijo" id="mrGo"' + (R.to.length && !va ? '' : ' disabled') + '>' +
        (va ? 'Working…' : R.fallo === 'duda' ? 'Send it again anyway' : R.fallo ? 'Try sending again' : R.reenvio ? 'Send' : 'Place &amp; send') + '</button>';
    if (!poner(html)) return;
    const q = (s) => _host.querySelector(s), mail = q('#mrMail'), ok = q('#mrOk');
    _host.querySelectorAll('[data-k]').forEach(b => { b.onclick = () => { R.tocado = true; R.to.splice(Number(b.dataset.k), 1); repintar(); }; });
    mail.oninput = () => { ok.disabled = !mail.value.trim(); mail.removeAttribute('aria-invalid'); };
    const meter = () => {
      const v = mail.value.trim();
      if (!O().EMAIL.test(v)) { mail.setAttribute('aria-invalid', 'true'); aviso('That address does not look right.'); return; }
      R.tocado = true;
      if (!R.to.includes(v)) R.to.push(v);
      repintar();
    };
    ok.onclick = meter;
    mail.onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); meter(); } };
    if (q('#mrNotaAdd')) q('#mrNotaAdd').onclick = () => { R.abierta = true; repintar(); q('#mrNota').focus(); };
    if (q('#mrNota')) q('#mrNota').oninput = (ev) => { R.nota = ev.target.value; };
    q('#mrRec').onchange = (ev) => { R.recordar = ev.target.checked; };
    engancharPdf(() => R.orden || { createdAt: new Date(Date.now()).toISOString(), lines: O().copiar() });
    if (q('#goMarcar')) q('#goMarcar').onclick = () => colocar(true);
    q('#mrGo').onclick = () => colocar(false);
  }
  const repintar = () => { _host._html = ''; revisar(); };

  // Guardar y, si no es sólo marcarla, mandar. Cuando la orden ya existe,
  // nada de lo que falle después la deshace, y la pantalla lo dice.
  async function colocar(marcar) {
    const r = R, orden = O();
    if (r.paso || (!marcar && !r.to.length)) return;
    r.fallo = ''; r.err = ''; r.soloMarcar = marcar;
    if (!r.orden) {
      r.paso = 1; r.van = orden.copiar(); repintar();
      try { r.orden = await orden.colocar(); }
      catch (e) { r.paso = 0; r.van = null; r.err = String((e && e.message) || e); if (R === r && _vista === 'revisar') repintar(); return; }
    }
    if (!marcar) {
      r.paso = 2; if (R === r && _vista === 'revisar') repintar();
      let fue = null;
      try { fue = await orden.enviar(r.orden, r.to, r.nota); }
      catch (e) { r.paso = 0; r.fallo = e && e.incierto ? 'duda' : 'no'; console.error('[groceries] el correo no salió', e); if (R === r && _vista === 'revisar') repintar(); return; }
      // El correo YA SALIÓ: que no se pueda apuntar no lo hace fallar.
      try { await orden.salio(r.orden, fue, r.recordar); } catch (e) { console.warn('[groceries]', e); }
    }
    r.paso = 0;
    if (R === r && _vista === 'revisar') ver('hecha');
  }

  // Salir lo decide quien mandó: que la pantalla se cierre sola se lee
  // como que falló (la regla de Orders).
  function hecha() {
    const m = R.soloMarcar, o = R.orden;
    banda(cat().n + ' order', '');
    if (!poner('<div class="m-rev-ok"><div class="m-rev-ok-i"><i class="ti ti-circle-check" aria-hidden="true"></i></div><div class="m-rev-ok-t">' + (m ? 'Marked as ordered' : 'Order sent') + '</div><div class="m-rev-ok-s">' + veces(o.lines) + '</div>' +
      (m ? '<div class="m-rev-ok-n">No email went out. You can send it later from Orders.</div>' : '<div class="m-rev-ok-m">' + R.to.map(esc).join('<br>') + '</div><div class="m-rev-ok-n">The email is on its way with the PDF attached.</div>') +
      '<button type="button" class="m-rev-go" id="mrDone">Done</button></div>')) return;
    _host.querySelector('#mrDone').onclick = () => volver.hecha();
  }

  // ── Una orden ya hecha ───────────────────────────────────────────────

  function una() {
    const o = O().estado().pedidas.find(x => x.id === _id);
    if (!o) return ver('lista');
    banda(dia(o.createdAt), cat().n + ' order');
    const ed = puede('ordenes');
    if (!poner('<div class="m-cnt-car" style="margin-top:0"><div class="m-cnt-k">' + (o.sentAt ? 'Emailed' : 'Marked as ordered') + '</div><div class="m-cnt-big">' + veces(o.lines) + '</div>' +
      '<p class="m-cnt-p">' + esc((o.by ? 'By ' + o.by + ', ' : '') + hora(o.createdAt) + '.' + (o.sentAt ? ' Sent to ' + o.sentTo.join(', ') + '.' : ' No email went out.')) + '</p>' +
      '<div class="m-gc-pdf">' + botonPdf + (ed ? '<button type="button" id="goMandar"><i class="ti ti-mail" aria-hidden="true"></i> ' + (o.sentAt ? 'Send it again' : 'Send by email') + '</button>' : '') + '</div>' +
      (ed ? '<div class="m-gc-b"><button type="button" class="m-ro-b m-ro-gh" id="goQuitar">Delete this order</button></div>' : '') + '<div class="m-nerr" id="goErr"></div></div>' +
      '<div class="m-rev-lab">Ordered</div>' + filas(o.lines))) return;
    const q = (s) => _host.querySelector(s);
    engancharPdf(() => o);
    if (q('#goMandar')) q('#goMandar').onclick = () => { R = nuevaRevision(o); R.reenvio = true; ver('revisar'); };
    const b = q('#goQuitar');
    if (b) b.onclick = async () => {
      if (b.dataset.armado !== '1') {
        b.dataset.armado = '1'; b.textContent = 'Tap again';
        setTimeout(() => { if (b.isConnected && b.dataset.armado === '1') { b.dataset.armado = ''; b.textContent = 'Delete this order'; } }, 4000);
        return;
      }
      b.dataset.armado = ''; b.disabled = true;
      try { await O().quitar(o.id); aviso(o.sentAt ? 'Order deleted. The email had already gone out.' : 'Order deleted'); ver('lista'); }
      catch (x) { b.disabled = false; b.textContent = 'Delete this order'; q('#goErr').textContent = 'Not deleted: ' + ((x && x.message) || x); }
    };
  }

  // ── La pantalla ──────────────────────────────────────────────────────

  function pintar() {
    if (!_host) return;
    // Con otra categoría, lo que estuviera abierto era de la de antes.
    if (_cat !== cat().k) { _cat = cat().k; if (_vista !== 'orden') _vista = 'lista'; R = null; _nuevo = ''; }
    // Con alguien escribiendo un correo o una nota, lo que llegue de la
    // nube espera: repintar le cerraría el teclado.
    if (_vista === 'revisar' && /^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '') && _host.contains(document.activeElement)) return;
    ({ lista, orden, revisar, una, hecha })[_vista]();
  }

  function registrar() {
    if (!M() || !G() || !C() || !O()) return;
    const cambio = () => { if (alaVista()) pintar(); };
    ['Order', 'Count', ''].forEach(x => window['BarStockGroceries' + x].alCambiar(cambio));
    if (B()) B().alCambiar(cambio);
    M().register({
      id: 'groceries-order', icon: 'ti-shopping-cart', label: 'Groceries order', tab: false,
      lado: 'house', hou: { label: 'Orders', dibujo: 'orders', orden: 40, abre: () => verLista(), si: () => puede('ver_ordenes') && window.BarStockGroceriesOrder.estado().hay },
      mount(h) { _host = h; h.classList.add('m-gc'); },
      // Quien abre dice qué vista; lo que se estuviera mandando sigue
      // solo y se ve en la lista.
      show(h) { _host = h; h._html = ''; _nuevo = ''; if (_vista !== 'orden') { _vista = 'lista'; R = null; } pintar(); G().cargar(true); C().cargar(); O().cargar(true); if (casa() && B()) B().cargar(); },
      atras(h, hacerlo) { if (_vista === 'lista' && casa()) return false; if (hacerlo) volver[_vista](); return true; }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', registrar);
  else registrar();

  window.BarStockMobileGroceriesOrder = { abrir, verLista };
})();
