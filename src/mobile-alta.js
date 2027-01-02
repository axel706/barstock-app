// ── Setup en el teléfono (Axel, 2026-12-02, lámina B) ──────────────────
//
// Empezó como "el teléfono revisa, la computadora escribe": UNA pantalla
// con los siete pasos y cómo va cada uno, y los de mucho teclear en la
// computadora. Axel pidió después hacerlo todo desde el teléfono (lámina
// "Setup on the phone · every step, right there"), y cada fila abre ya su
// paso aquí:
//   · 1 Vendors, 2 Products, 3 Emails y 5 Connections, con las MISMAS
//     funciones del escritorio (alta-locacion). En 5, Toast se conecta
//     aquí; MarginEdge sólo dice dónde, porque su asistente es del
//     escritorio (Settings del teléfono no lo tiene).
//   · 4 Zones y 6 People abren su panel de Settings, el mismo de siempre
//     (`BarStockMobileSettings.abrirPanel`), no una copia.
//   · 7 y el botón fijo empiezan el primer conteo, por el mismo camino del
//     escritorio (`BarStockAlta.empezarConteo`).
// Cómo va cada paso sale de `BarStockAlta.resumen()`: las reglas de
// "listo" son las del escritorio, una sola vez.
//
// Se abre sola al abrir la app en una locación sin un conteo cerrado (como
// el escritorio), y "Setup" queda en More hasta que se cierra ese conteo.
(() => {
  if (window.BarStockMobileAlta) return;

  const A = () => window.BarStockAlta;
  const M = () => window.BarStockMobile;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const loc = () => ((window.BARSTOCK_CONFIG || {}).LOCATION_NAME) || '';
  const corto = (n) => String(n || '').replace(/^the\s+/i, '').replace(/\s+tavern$/i, '').trim() || 'this location';

  let _el = null, _r = null, _gen = 0, _quitarIrse = null, _pendiente = false;
  // El paso 2 abierto (lámina "Setup on the phone", A): null en la lista.
  let _p = null;
  // El paso 1 abierto: { lista, otras, abierto, … }; null en la lista.
  let _v = null;
  // El paso 3 abierto: { pf, aj, … }; null en la lista.
  let _c = null;
  // El paso 5 abierto: lo de alta.conexiones y la lista de Toast.
  let _x = null;
  // La historia de ventas de Toast que se está cargando: vive fuera del
  // paso para que salir y volver la siga enseñando (corre mientras la app
  // esté abierta).
  let _hist = null;
  let _meAv = null;   // el avance de conectar MarginEdge, fuera del paso como _hist
  // La bienvenida abierta (lámina "the welcome (W2)", A): {} sin archivo;
  // con el master leído, { res } (alta.leerMaster). null, cerrada.
  let _w = null;
  let _decidir;
  const decidido = new Promise(r => { _decidir = r; });

  function puede() {
    const h = document.documentElement.classList;
    return !h.contains('bs-guest') && !h.contains('bs-sin-ajustes_locacion');
  }

  // ── Cómo va cada paso ──
  // tono: ok (verde), am (ámbar: falta algo), gr (nada aún, sin urgencia),
  // ma (no se pudo leer: lo que contestó).
  function filas(r) {
    const err = (x) => x && x.error ? { t: 'Could not read: ' + x.error, tono: 'ma' } : null;
    const v = r.vendores, p = r.productos, c = r.correos, z = r.zonas, x = r.conexiones, g = r.gente, k = r.conteo || {};
    const nCon = x && !x.error ? ['toast', 'me'].filter(n => x[n] === 'si').length : 0;
    return [
      { n: 1, t: 'Vendors', ir: 'vendores', e: err(v) || (!v.total ? { t: 'None yet', tono: 'gr' }
        : { t: `${v.listos} of ${v.total} ready`, tono: v.listos === v.total ? 'ok' : 'am' }) },
      { n: 2, t: 'Products', ir: 'productos', e: err(p) || (!p.total ? { t: 'None yet', tono: 'am' }
        : p.listos === p.total ? { t: `${p.total} ready`, tono: 'ok' }
        : { t: `${p.total} · ${p.total - p.listos} missing something`, tono: 'am' }) },
      { n: 3, t: 'Emails', ir: 'correos', e: err(c) || (c.listo ? { t: 'Ready', tono: 'ok' } : { t: 'Who signs or where replies go missing', tono: 'am' }) },
      { n: 4, t: 'Zones', opc: true, ir: 'zones', e: err(z) || (z.total ? { t: `${z.total} zone${z.total === 1 ? '' : 's'}`, tono: 'ok' } : { t: 'None yet', tono: 'gr' }) },
      { n: 5, t: 'Connections', ir: 'conexiones', e: err(x) || { t: `${nCon} of 2 connected${x.ts ? (x.tsHoja ? ' · TripleSeat ready' : ' · TripleSeat needs its sheet') : ''}`, tono: nCon === 2 ? 'ok' : 'am' } },
      { n: 6, t: 'People', opc: true, ir: 'bartenders', e: err(g) || { t: g.total ? `${g.total} at ${corto(loc())}` : 'Nobody yet', tono: g.total ? 'ok' : 'gr' } },
      { n: 7, t: 'First count', ir: 'contar', e: k.contando ? { t: 'A count is open', tono: 'am' } : { t: 'Not started', tono: 'gr' } }
    ];
  }

  function pintar() {
    if (!_el) return;
    if (_w) return pintarW();
    if (_p) return pintarP();
    if (_v) return pintarV();
    if (_c) return pintarC();
    if (_x) return pintarX();
    banda();
    if (!_r) { _el.innerHTML = '<div class="m-alta-car"><span class="gr">Reading…</span></div>'; return; }
    const fs = filas(_r);
    const prod = _r.productos && !_r.productos.error ? _r.productos.total : 0;
    const contando = !!(_r.conteo && _r.conteo.contando);
    _el.innerHTML = `
      <p class="m-alta-exp">Each step opens right here. What you set is also on the computer, in Setup.</p>
      <div class="m-alta-car">
        ${fs.map(f => {
          const cuerpo = `<span class="m-alta-tx"><b>${f.n} ${esc(f.t)}</b>${f.opc ? ' <span class="gr">optional</span>' : ''}<br><span class="${f.e.tono}">${f.e.tono === 'ma' ? '!' : f.e.tono === 'gr' ? '○' : '●'} ${esc(f.e.t)}</span></span>`;
          return f.ir
            ? `<button type="button" class="m-alta-f" data-ir="${f.ir}">${cuerpo}<i class="ti ti-chevron-right" aria-hidden="true"></i></button>`
            : `<div class="m-alta-f">${cuerpo}<span class="m-alta-pc">Computer</span></div>`;
        }).join('')}
      </div>
      ${!prod ? '<p class="m-alta-exp">The count goes product by product: add the products in step 2 first.</p>' : ''}
      <button type="button" class="m-alta-link" data-ir="bienvenida">What is Setup?</button>
      <div class="m-tx-hueco"></div>
      <button type="button" id="maGo"${prod ? '' : ' disabled'}>${contando ? 'Continue the count' : 'Start the first count'}</button>`;
  }

  // ── La bienvenida (lámina "the welcome (W2)", A) ────────────────────
  // Lo que hace BarStock, los tres bloques de Setup y lo que conviene
  // tener a mano; el botón es subir el master: llena el paso 2 (nombres,
  // códigos y vendors) antes de empezar. El texto es de alta-locacion
  // (QUE_HACE, BLOQUES, A_MANO): el escritorio dice lo mismo. Sale una vez
  // vez que Setup se abre solo mientras la locación no tiene productos ni
  // reglas de códigos (alta.empezado).
  function pintarW() {
    const w = _w, A_ = A();
    const m = M();
    if (m && m.enBanda) {
      m.enBanda('Setup ' + corto(loc()), 'Welcome');
      if (m.alVolverBanda) m.alVolverBanda(() => { _w = null; cargar(); });
    }
    const r = w.res;
    const logo = '<span class="m-logo">Bar<b class="m-logo-st">Stock</b><i class="m-logo-dot"></i><em>PRO</em></span>';
    const cabeza = `<div class="m-alta-bv">${logo}<h3>Let's set up ${esc(corto(loc()))}</h3><div class="gr">About 20 minutes · it saves as you go</div></div>`;
    const archivo = '<input type="file" id="maArchivo" accept=".xlsx,.xls,.csv" hidden>';
    const err = w.error ? `<p class="m-alta-err">${esc(w.error)}</p>` : '';
    if (r) {
      _el.innerHTML = `${cabeza}
        <div class="m-alta-car m-altp">
          <b class="m-alta-bv-f">${esc(r.archivo)}</b>
          <div class="m-alta-bv-n">
            <span class="gr">Products</span><b>${r.total}</b>
            <span class="gr">With a code</span><b>${r.conCodigo}</b>
            <span class="gr">Vendor from the code</span><b>${r.conVendor}</b>
            <span class="gr">Already here</span><b>${r.yaEstan}</b>
          </div>
          <div class="gr m-altv-nota">On hand and par start at 0. Then one product at a time: price, category and bottle, with suggestions from your other locations.</div>
        </div>
        ${err}${archivo}
        <button type="button" class="m-alta-link" data-w="otro">Choose another file</button>
        <div class="m-tx-hueco"></div>
        <button type="button" id="maGo" data-w="${r.nuevos.length ? 'anadir' : 'sin'}"${w.anadiendo ? ' disabled' : ''}>${
          w.anadiendo ? 'Adding…' : r.nuevos.length ? `Add ${r.nuevos.length} products` : 'Nothing new · Start'}</button>`;
      return;
    }
    _el.innerHTML = `${cabeza}
      <div class="m-alta-lab">WHAT BARSTOCK DOES FOR YOU</div>
      <div class="m-alta-car">${A_.QUE_HACE.map(x => `<div class="m-alta-bv-q"><i class="ti ${x.ico}" aria-hidden="true"></i><span><b>${esc(x.t)}</b> ${esc(x.d)}</span></div>`).join('')}</div>
      <div class="m-alta-lab">THEN</div>
      <div class="m-alta-bv-b">${A_.BLOQUES.map(x => `<span><b>${esc(x.t)}</b>${esc(x.d)}</span>`).join('')}</div>
      <div class="m-alta-lab">HAVE AT HAND</div>
      <p class="m-alta-exp">${esc(A_.A_MANO)}</p>
      ${err}${archivo}
      <button type="button" class="m-alta-link" data-w="sin">${w.desdeLista ? 'Back to Setup' : 'Start without it'}</button>
      <div class="m-tx-hueco"></div>
      <button type="button" id="maGo" data-w="subir"${w.leyendo ? ' disabled' : ''}>${w.leyendo ? 'Reading the file…' : '<i class="ti ti-upload" aria-hidden="true"></i> Upload the master file'}</button>`;
  }
  function alTocarW(ev) {
    const b = ev.target.closest('[data-w]');
    if (!b || b.disabled) return;
    const k = b.dataset.w;
    // El selector de archivos se abre DENTRO del toque: iOS no lo abre
    // desde una promesa.
    if (k === 'subir' || k === 'otro') { const i = _el.querySelector('#maArchivo'); if (i) i.click(); return; }
    if (k === 'sin') {
      const desdeLista = _w.desdeLista;
      _w = null;
      // Desde la lista, de vuelta a ella; la primera vez, al paso 1.
      return desdeLista ? cargar() : abrirVendores();
    }
    if (k === 'anadir') {
      const w = _w;
      w.anadiendo = true; w.error = '';
      pintar();
      A().anadirMaster(w.res).then(() => {
        if (_w === w) { _w = null; abrirProductos(); }
      }).catch(e => {
        w.anadiendo = false; w.error = String((e && e.message) || e);
        if (_w === w) pintar();
      });
    }
  }
  function alArchivoW(ev) {
    if (!_w || ev.target.id !== 'maArchivo') return;
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    const w = _w;
    w.leyendo = true; w.error = '';
    pintar();
    A().leerMaster(f).then(res => { w.res = res; }).catch(e => { w.error = String((e && e.message) || e); })
      .then(() => { w.leyendo = false; if (_w === w) pintar(); });
  }

  function banda() {
    const m = M();
    if (!m || !m.enBanda) return;
    // Sólo los pasos que hacen falta (los opcionales no cuentan) y el
    // conteo, que termina el alta y nunca sale "listo" aquí.
    const fs = _r ? filas(_r).filter(f => !f.opc && f.n !== 7) : [];
    m.enBanda('Setup ' + corto(loc()), _r ? `${fs.filter(f => f.e.tono === 'ok').length} of ${fs.length} steps ready` : '');
    if (m.alVolverBanda) m.alVolverBanda(cerrar);
  }

  async function cargar() {
    const g = ++_gen;
    _r = null; pintar();
    let r;
    try { r = await A().resumen(); } catch (e) { r = { error: String((e && e.message) || e) }; }
    if (g !== _gen) return;
    _r = r; pintar();
  }

  async function contar() {
    cerrar();
    try { await A().empezarConteo(); } catch (e) {
      abrir();
      const t = window.BarStockToast;
      if (t && t.show) t.show('Could not start the cycle: ' + ((e && e.message) || e));
    }
  }

  function alTocar(ev) {
    if (_w) return alTocarW(ev);
    if (_p) return alTocarP(ev);
    if (_v) return alTocarV(ev);
    if (_c) return alTocarC(ev);
    if (_x) return alTocarX(ev);
    const b = ev.target.closest('[data-ir], #maGo');
    if (!b || b.disabled) return;
    const ir = b.id === 'maGo' ? 'contar' : b.dataset.ir;
    if (ir === 'contar') return contar();
    if (ir === 'productos') return abrirProductos();
    if (ir === 'vendores') return abrirVendores();
    if (ir === 'correos') return abrirCorreos();
    if (ir === 'conexiones') return abrirConexiones();
    if (ir === 'bienvenida') { _w = { desdeLista: true }; return pintar(); }
    // Al panel de Settings: esta pantalla se cierra (es una pantalla de
    // encima) y vuelve con "Setup" de More.
    cerrar();
    const S = window.BarStockMobileSettings;
    if (S && S.abrirPanel) S.abrirPanel(ir);
  }

  // ── Paso 1 en el teléfono: los vendors (lámina "every step, right there") ─
  // Una fila por vendor con lo que le falta; tocarla abre su ficha: cómo
  // empiezan sus códigos AQUÍ, el día y la hora de entrega y el correo de
  // las órdenes. Cada cambio se guarda al momento y EN FILA (replaceMappings
  // borra y reinserta), con las MISMAS funciones del escritorio
  // (alta.cambiarVendor, anadirVendor, quitarVendor).
  const DIAS = () => (window.BarStockVendorDelivery && window.BarStockVendorDelivery.DIAS) || ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const HORAS = () => (window.BarStockVendorDelivery && window.BarStockVendorDelivery.HORAS) || [];
  const hora = (h) => window.BarStockVendorDelivery && window.BarStockVendorDelivery.hora ? window.BarStockVendorDelivery.hora(h) : h;
  async function abrirVendores() {
    _v = { lista: null, otras: [], error: '', cola: Promise.resolve() };
    pintar();
    const v = _v;
    try {
      const [m, d] = await Promise.all([window.BarStockVendorMappingCloud.listMappings(), window.BarStockVendorDefaults.getAllDefaults()]);
      v.lista = A().vendores(m, d);
    } catch (e) { v.lista = []; v.error = 'Could not read the vendors: ' + ((e && e.message) || e); }
    A().vendoresDeOtras().then(o => { v.otras = o; }).catch(() => { v.otras = []; }).then(() => { if (_v === v) pintar(); });
    if (_v === v) pintar();
  }
  function enFilaV(g) {
    const v = _v;
    if (!g) { pintar(); return v.cola; }
    pintar();
    v.cola = v.cola.then(g).then(() => { v.error = ''; }).catch(e => { v.error = String((e && e.message) || e); })
      .then(() => { if (_v === v) pintar(); });
    return v.cola;
  }
  function estadoV(x) {
    if (A().vendorListo(x)) {
      const c = x.numeros ? 'Numbers' : 'Codes ' + x.prefijos.join(' ');
      return { t: `${c} · ${DIAS()[x.dia]} ${hora(x.hora)}`, tono: 'ok' };
    }
    const f = A().faltaVendor(x).filter(k => k !== 'email').join(' and ') || 'something';
    return { t: f.charAt(0).toUpperCase() + f.slice(1) + ' missing', tono: 'am' };
  }
  function pintarV() {
    const v = _v, M_ = M();
    const x = v.abierto ? (v.lista || []).find(y => y.vendor === v.abierto) : null;
    if (M_ && M_.enBanda) {
      if (x) M_.enBanda(x.vendor, 'Vendor');
      else M_.enBanda('Vendors', v.lista ? `Step 1 of 7 · ${v.lista.filter(A().vendorListo).length} of ${v.lista.length} ready` : 'Step 1 of 7');
      if (M_.alVolverBanda) M_.alVolverBanda(x ? () => { v.abierto = null; v.borrar = false; pintar(); } : volverDeV);
    }
    const err = v.error ? `<p class="m-alta-err">${esc(v.error)}</p>` : '';
    if (!v.lista) { _el.innerHTML = '<div class="m-alta-car"><span class="gr">Reading…</span></div>'; return; }
    if (x) {
      _el.innerHTML = `
        ${err}
        <div class="m-alta-car m-altp">
          <div class="m-altp-lb${!x.numeros && !x.prefijos.length ? ' am' : ''}">CODES AT ${esc(corto(loc()).toUpperCase())}</div>
          <div class="m-altp-chs">${chip('data-vnum', '0', 'Start with…', !x.numeros)}${chip('data-vnum', '1', 'Numbers', x.numeros)}</div>
          ${x.numeros ? '<div class="gr m-altv-nota">Codes made only of numbers are this vendor’s.</div>' : `<input class="m-altp-in" id="mavPref" value="${esc(x.prefijos.join(' '))}" placeholder="STN" autocomplete="off" autocapitalize="characters">`}
          <div class="m-altp-lb${x.dia == null || !x.hora ? ' am' : ''}">DELIVERY ARRIVES</div>
          <div class="m-altp-chs">${DIAS().map((d, k) => chip('data-vdia', k, d, x.dia === k)).join('')}</div>
          <select class="m-altp-in" id="mavHora"><option value="">Time</option>${HORAS().map(h => `<option value="${esc(h)}"${x.hora === h ? ' selected' : ''}>${esc(hora(h))}</option>`).join('')}</select>
          <div class="m-altp-lb">ORDERS GO TO</div>
          <input class="m-altp-in" id="mavMail" type="email" value="${esc(x.email)}" placeholder="${/^LOOP$/.test(x.vendor) ? 'CSV download, no email' : 'orders@…'}" autocomplete="off" autocapitalize="none">
        </div>
        <button type="button" class="m-alta-link m-altv-x" data-v="quitar">${v.borrar ? `Tap again to remove ${esc(x.vendor)}` : 'Remove this vendor'}</button>
        <div class="m-tx-hueco"></div>
        <button type="button" id="maGo" data-v="listo">Done</button>`;
      const pref = _el.querySelector('#mavPref'), hr = _el.querySelector('#mavHora'), mail = _el.querySelector('#mavMail');
      const enter = (i) => { i.onkeydown = (ev) => { if (ev.key === 'Enter') i.blur(); }; };
      if (pref) { pref.onchange = () => enFilaV(A().cambiarVendor(v.lista, x, 'prefijos', pref.value)); enter(pref); }
      if (hr) hr.onchange = () => enFilaV(A().cambiarVendor(v.lista, x, 'hora', hr.value));
      if (mail) { mail.onchange = () => enFilaV(A().cambiarVendor(v.lista, x, 'email', mail.value)); enter(mail); }
      return;
    }
    const ch = A().choques(v.lista);
    const otras = (v.otras || []).filter(n => !v.lista.some(y => y.vendor === n));
    _el.innerHTML = `
      <p class="m-alta-exp">Each vendor with how its codes start at ${esc(corto(loc()))}, the day and time its delivery arrives and where its orders go.</p>
      ${err}
      ${v.lista.length ? `<div class="m-alta-car">${v.lista.map(y => { const e = estadoV(y); return `
        <button type="button" class="m-alta-f" data-vabrir="${esc(y.vendor)}"><span class="m-alta-tx"><b>${esc(y.vendor)}</b><br><span class="${e.tono}">${e.tono === 'ok' ? '✓' : '●'} ${esc(e.t)}</span></span><i class="ti ti-chevron-right" aria-hidden="true"></i></button>`; }).join('')}</div>` : '<p class="m-alta-exp">No vendors yet: add the first one below.</p>'}
      ${ch.length ? `<p class="m-alta-exp am">${ch.map(c => `${esc(c.prefijo)} is in ${esc(c.vendors.join(' and '))}: a code goes to the first one`).join(' · ')}</p>` : ''}
      <div class="m-alta-car m-altp">
        <div class="m-altp-lb">ADD A VENDOR</div>
        ${otras.length ? `<div class="m-altp-chs">${otras.map(n => chip('data-vadd', n, '+ ' + n, false)).join('')}</div>` : ''}
        <input class="m-altp-in" id="mavNuevo" placeholder="New vendor" autocomplete="off" autocapitalize="characters">
      </div>
      <div class="m-tx-hueco"></div>
      <button type="button" id="maGo" data-v="sig">Next: Products ›</button>`;
    const n = _el.querySelector('#mavNuevo');
    if (n) n.onkeydown = (ev) => { if (ev.key === 'Enter') { const val = n.value; n.value = ''; enFilaV(A().anadirVendor(v.lista, val)); } };
    if (n) n.onchange = () => { const val = n.value; if (!val.trim()) return; n.value = ''; enFilaV(A().anadirVendor(v.lista, val)); };
  }
  function volverDeV() {
    _v = null;
    cargar();
    if (_el) _el.scrollTop = 0;
  }
  function alTocarV(ev) {
    const v = _v;
    const b = ev.target.closest('[data-v], [data-vabrir], [data-vnum], [data-vdia], [data-vadd]');
    if (!b || b.disabled || !v.lista) return;
    const d = b.dataset;
    const x = v.abierto ? v.lista.find(y => y.vendor === v.abierto) : null;
    if (d.vabrir) { v.abierto = d.vabrir; v.borrar = false; pintar(); if (_el) _el.scrollTop = 0; return; }
    if (d.vadd) return enFilaV(A().anadirVendor(v.lista, d.vadd));
    if (d.v === 'sig') { _v = null; return abrirProductos(); }
    if (d.v === 'listo') { v.abierto = null; v.borrar = false; return pintar(); }
    if (!x) return;
    if (d.vnum != null) return enFilaV(A().cambiarVendor(v.lista, x, 'numeros', d.vnum === '1'));
    if (d.vdia != null) return enFilaV(A().cambiarVendor(v.lista, x, 'dia', d.vdia));
    if (d.v === 'quitar') {
      if (!v.borrar) { v.borrar = true; return pintar(); }
      v.abierto = null; v.borrar = false;
      return enFilaV(A().quitarVendor(v.lista, x));
    }
  }

  // ── Paso 3 en el teléfono: quién firma y los correos ─────────────────
  // Sender y Emails de Settings juntos en una pantalla (lámina "every step,
  // right there"). Cada campo se guarda al salir de él, con la MISMA
  // función del escritorio (alta.cambiarCorreo): el remitente con sus
  // cuatro campos y los ajustes con todo lo que ya tenía la locación.
  async function abrirCorreos() {
    _c = { leyendo: true, cola: Promise.resolve(), error: '' };
    pintar();
    const c = _c;
    try {
      const [aj, pf] = await Promise.all([window.BarStockLocationSettings.getSettings(), window.BarStockSenderProfile.getProfile()]);
      c.aj = aj || {}; c.pf = pf || {};
    } catch (e) { c.aj = {}; c.pf = {}; c.error = 'Could not read the emails: ' + ((e && e.message) || e); }
    c.leyendo = false;
    if (_c === c) pintar();
  }
  function pintarC() {
    const c = _c, M_ = M();
    if (M_ && M_.enBanda) {
      M_.enBanda('Emails', c.leyendo ? 'Step 3 of 7' : `Step 3 of 7 · ${A().correosListos(c.pf, c.aj) ? 'Ready' : 'Missing something'}`);
      if (M_.alVolverBanda) M_.alVolverBanda(() => { _c = null; cargar(); });
    }
    if (c.leyendo) { _el.innerHTML = '<div class="m-alta-car"><span class="gr">Reading…</span></div>'; return; }
    const pf = c.pf, aj = c.aj;
    const campo = (g, k, et, ph, tipo, falta) => `
      <div class="m-altp-lb${falta ? ' am' : ''}">${et}</div>
      <input class="m-altp-in" data-cg="${g}" data-ck="${k}" type="${tipo || 'text'}" value="${esc((g === 'pf' ? pf : aj)[k] || '')}" placeholder="${esc(ph)}" autocomplete="off"${tipo === 'email' ? ' autocapitalize="none"' : ''}>`;
    _el.innerHTML = `
      <p class="m-alta-exp">Who signs the orders ${esc(corto(loc()))} sends, and where the vendors' replies and the morning email go. The same as Settings › Sender and Emails.</p>
      ${c.error ? `<p class="m-alta-err">${esc(c.error)}</p>` : ''}
      <div class="m-alta-car m-altp">
        ${campo('pf', 'name', 'SIGNED BY', 'Who places the orders', 'text', !String(pf.name || '').trim())}
        ${campo('pf', 'title', 'TITLE', 'Bar manager')}
        ${campo('pf', 'email', 'THEIR EMAIL', 'name@…', 'email')}
        ${campo('pf', 'phone', 'PHONE', '(555) 555-5555', 'tel')}
      </div>
      <div class="m-alta-car m-altp">
        ${campo('aj', 'reply_to_email', 'REPLIES GO TO', 'The vendors answer here', 'email', !A().pareceCorreo(aj.reply_to_email))}
        ${campo('aj', 'morning_recipients', 'MORNING EMAIL ALSO TO', 'gm@…, bar@… (optional)', 'email')}
        <div class="gr m-altv-nota">Each vendor's own email is in step 1.</div>
      </div>
      <div class="m-tx-hueco"></div>
      <button type="button" id="maGo" data-c="sig">Next: Zones ›</button>`;
    _el.querySelectorAll('input[data-cg]').forEach(i => {
      i.onchange = () => {
        let g;
        try { g = A().cambiarCorreo(c, i.dataset.cg, i.dataset.ck, i.value); }
        catch (e) { c.error = String((e && e.message) || e); return pintar(); }
        c.cola = c.cola.then(g).then(() => { c.error = ''; }).catch(e => { c.error = String((e && e.message) || e); })
          .then(() => { if (_c === c) pintar(); });
      };
      i.onkeydown = (ev) => { if (ev.key === 'Enter') i.blur(); };
    });
  }
  function alTocarC(ev) {
    const b = ev.target.closest('[data-c="sig"]');
    if (!b) return;
    // Zones es su panel de Settings, como la fila 4.
    cerrar();
    const S = window.BarStockMobileSettings;
    if (S && S.abrirPanel) S.abrirPanel('zones');
  }

  // ── Paso 5 en el teléfono: las conexiones ───────────────────────────
  // Toast se conecta como en el escritorio (lámina "Connecting Toast ·
  // without Supabase", A): los restaurantes que abre el login, el que se
  // llama como la locación propuesto, lo de otra locación sin botón, y
  // Connect por el SERVIDOR (alta.toastVincular); después la historia de
  // ventas con su avance (alta.toastHistoria). MarginEdge y TripleSeat
  // sólo dicen cómo están: el asistente de MarginEdge es del escritorio.
  async function abrirConexiones() {
    _x = { leyendo: true };
    pintar();
    const x = _x;
    try { Object.assign(x, await A().conexiones()); } catch (e) { x.toast = 'error'; x.toastError = String((e && e.message) || e); }
    x.leyendo = false;
    if (_x !== x) return;
    pintar();
    if (x.toast === 'no') {
      x.rest = { leyendo: true };
      try { x.rest = { lista: await A().toastRestaurantes() }; }
      catch (e) { x.rest = { error: String((e && e.message) || e) }; }
      if (_x === x) pintar();
    }
    if (x.me === 'no' && !(_meAv && _meAv.corriendo)) {
      x.meRest = { leyendo: true };
      try { x.meRest = { lista: await A().meRestaurantes() }; }
      catch (e) { x.meRest = { error: String((e && e.message) || e) }; }
      if (_x === x) pintar();
    }
  }
  // Conectar MarginEdge: el servidor lo guarda y luego el catálogo, las
  // facturas y lo obvio emparejado (alta.meConectar). El avance vive fuera
  // del paso, como el de Toast: salir y volver no lo pierde.
  function conectarMe(unit, nombre) {
    const x = _x;
    x.meError = ''; x.meConectando = unit; x.meNombre = nombre;
    _meAv = { corriendo: true, fase: 0, detalle: {}, pasos: [] };
    pintar();
    A().meConectar(unit, nombre, (e) => { if (e) _meAv = Object.assign({}, e, { corriendo: !!e.corriendo }); if (_x) pintar(); })
      .then(e => {
        if (e) _meAv = Object.assign({}, e, { corriendo: false });
        if (_x) { _x.me = 'si'; _x.meNombre = nombre; _x.meRest = null; }
      })
      .catch(e => {
        // El servidor dijo que no (otra locación lo tiene, la clave no lo
        // ve…): nada se guardó y la lista sigue.
        _meAv = null;
        if (_x) _x.meError = String((e && e.message) || e);
      })
      .then(() => { if (_x) { _x.meConectando = null; pintar(); } });
  }
  function historiaX() {
    if (_hist && _hist.corriendo) return;
    const h = _hist = { n: 0, total: 90, corriendo: true };
    if (_x) pintar();
    A().toastHistoria({ dias: 90, alAvance: (n, total) => { h.n = n; h.total = total; if (_x) pintar(); } })
      .then(r => { h.corriendo = false; if (_x) _x.toastDias = r.cargados; })
      .catch(e => { h.corriendo = false; h.error = String((e && e.message) || e); })
      .then(() => { if (_x) pintar(); });
  }
  function conectarX(guid) {
    const x = _x;
    x.conectando = guid; x.error = '';
    pintar();
    A().toastVincular(guid).then(r => {
      x.toast = 'si'; x.toastNombre = r.nombre || ''; x.toastDias = 0; x.rest = null; x.pegar = false;
      historiaX();
    }).catch(e => { x.error = String((e && e.message) || e); })
      .then(() => { x.conectando = null; if (_x === x) pintar(); });
  }
  function pintarX() {
    const x = _x, M_ = M();
    if (M_ && M_.enBanda) {
      M_.enBanda('Connections', x.leyendo ? 'Step 5 of 7' : `Step 5 of 7 · ${[x.toast === 'si', x.me === 'si' || !!(_meAv && !_meAv.error)].filter(Boolean).length} of 2 connected`);
      if (M_.alVolverBanda) M_.alVolverBanda(() => { _x = null; cargar(); });
    }
    if (x.leyendo) { _el.innerHTML = '<div class="m-alta-car"><span class="gr">Reading…</span></div>'; return; }
    const l = corto(loc());
    const est = (e) => e === 'si' ? '<span class="ok">● Connected</span>' : e === 'no' ? '<span class="am">○ Not connected</span>'
      : e === 'medio' ? '<span class="am">◐ Needs its sheet</span>' : e === 'na' ? '<span class="gr">— Not used here</span>' : '<span class="ma">! Could not read</span>';
    let toast = '';
    if (x.toast === 'si') {
      const h = _hist;
      const pct = h && h.total ? Math.round(100 * h.n / h.total) : 0;
      toast = `<div class="gr m-altv-nota">${x.toastNombre ? `Linked to <b>${esc(x.toastNombre)}</b>` : `${esc(l)}'s restaurant is linked`}: sales turn into bottles, Live and "runs out".</div>
        ${h ? `<div class="m-altv-nota">${h.corriendo ? `Loading sales history · ${h.n} of ${h.total} days` : h.error ? '' : `Sales history loaded · ${h.n} days`}</div>
          ${h.corriendo || h.error ? `<div class="m-altx-barra"><i style="width:${pct}%"></i></div>` : ''}
          ${h.corriendo ? '<div class="gr m-altv-nota">You can keep going: it goes on while the app is open.</div>' : ''}
          ${h.error ? `<p class="m-alta-err">${esc(h.error)}</p><button type="button" class="m-alta-link" data-x="historia">Try again</button>` : ''}`
        : x.toastDias === 0 ? '<button type="button" class="m-altp-todo" data-x="historia">Load 90 days of sales</button>'
        : x.toastDias > 0 ? `<div class="gr m-altv-nota">${x.toastDias} days of sales loaded.</div>` : ''}`;
    } else if (x.toast === 'no') {
      const r = x.rest;
      const pegar = x.pegar
        ? `<input class="m-altp-in" id="maxGuid" placeholder="Restaurant GUID, from Toast Web" autocomplete="off" autocapitalize="none"><button type="button" class="m-altp-todo" data-x="pegar"${x.conectando ? ' disabled' : ''}>Connect</button>`
        : '<button type="button" class="m-alta-link" data-x="verpegar">Not listed? Paste its GUID</button>';
      toast = `<div class="gr m-altv-nota">Pick ${esc(l)}'s restaurant: BarStock checks with Toast that this login opens it.</div>
        ${!r || r.leyendo ? '<div class="gr m-altv-nota">Asking Toast which restaurants this login opens…</div>'
          : r.error ? `<p class="m-alta-err">Could not ask Toast: ${esc(r.error)}</p>`
          : r.lista.map(y => `<div class="m-altx-r${y.propuesto ? ' sug' : ''}"><span><b>${esc(y.nombre)}</b>${y.propuesto ? '<br><span class="gr">looks like this location</span>' : ''}</span>${
              y.enUso ? `<span class="gr">In use · ${esc(corto(y.enUso))}</span>`
              : !y.acceso ? `<span class="gr">Can't open it${y.status ? ' (' + esc(y.status) + ')' : ''}</span>`
              : `<button type="button" class="m-altp-ch${y.propuesto ? ' on' : ''}" data-xg="${esc(y.guid)}"${x.conectando ? ' disabled' : ''}>${x.conectando === y.guid ? 'Connecting…' : y.propuesto ? 'Connect' : 'Use'}</button>`}</div>`).join('')}
        ${pegar}`;
    } else toast = `<p class="m-alta-err">${esc(x.toastError || '')}</p>`;
    let me;
    const av = _meAv;
    if (av && (av.corriendo || av.error || av.hecho)) {
      const pasos = av.pasos && av.pasos.length ? av.pasos : ['Restaurant found', 'Copying the catalog', 'Invoices of this cycle', 'Matching what is obvious'];
      const ids = ['unit', 'cat', 'inv', 'match'];
      me = `<div class="gr m-altv-nota">Paired with <b>${esc(x.meNombre || '')}</b>.</div>` +
        pasos.map((t, i) => {
          const hecho = av.hecho || i < av.fase, aqui = !av.hecho && i === av.fase;
          const mal = aqui && av.error;
          return `<div class="m-altx-p${hecho ? ' hecho' : aqui ? ' run' : ''}"><i>${mal ? '!' : hecho ? '✓' : i + 1}</i><span><b>${esc(t)}</b>${(av.detalle || {})[ids[i]] ? ' · ' + esc(av.detalle[ids[i]]) : ''}</span></div>`;
        }).join('') +
        (av.corriendo ? '<div class="gr m-altv-nota">You can keep going: it goes on while the app is open.</div>' : '') +
        (av.error ? `<p class="m-alta-err">${esc(av.error)}</p>` : '') +
        (av.hecho && av.hecho.dudosos ? `<div class="am m-altv-nota">${av.hecho.dudosos} products need your eye: Settings › MarginEdge › Match products, on the computer.</div>` : '') +
        '<div class="gr m-altv-nota">Matching the rest of its products to your inventory is on the computer: Settings › MarginEdge › Match products.</div>';
    } else if (x.me === 'si') {
      me = `<div class="gr m-altv-nota">Paired with <b>${esc(x.meNombre)}</b>: invoices, prices and what came in.</div>`;
    } else if (x.me === 'no') {
      const r = x.meRest;
      me = `<div class="gr m-altv-nota">Pick ${esc(l)}'s restaurant: invoices, prices and what came in.</div>
        ${x.meError ? `<p class="m-alta-err">${esc(x.meError)}</p>` : ''}
        ${!r || r.leyendo ? '<div class="gr m-altv-nota">Asking MarginEdge which restaurants this key sees…</div>'
          : r.error ? `<p class="m-alta-err">Could not ask MarginEdge: ${esc(r.error)}</p>`
          : !r.lista.length ? '<div class="gr m-altv-nota">This MarginEdge key sees no restaurants.</div>'
          : r.lista.map(y => `<div class="m-altx-r${y.propuesto ? ' sug' : ''}"><span><b>${esc(y.nombre)}</b>${y.propuesto ? '<br><span class="gr">looks like this location</span>' : ''}</span>${
              y.enUso ? `<span class="gr">In use · ${esc(corto(y.enUso))}</span>`
              : `<button type="button" class="m-altp-ch${y.propuesto ? ' on' : ''}" data-xm="${esc(y.id)}" data-xn="${esc(y.nombre)}"${x.meConectando ? ' disabled' : ''}>${x.meConectando === y.id ? 'Connecting…' : y.propuesto ? 'Connect' : 'Use'}</button>`}</div>`).join('')}`;
    } else me = `<p class="m-alta-err">${esc(x.meError || '')}</p>`;
    const tsE = !x.ts ? 'na' : x.tsHoja ? 'si' : 'medio';
    const ts = !x.ts ? `${esc(l)} has no TripleSeat location.` : `Location ${esc(x.ts)}. ${x.tsHoja ? 'Its bar packages are known' + (x.tsMedido ? ', and what each package uses is measured.' : '; what each package uses is not measured yet.') : '<b>No bar packages sheet yet</b>: send it so events are recognized.'}`;
    _el.innerHTML = `
      <p class="m-alta-exp">What ${esc(l)} reads from outside. None of them is needed to count; each one adds something.</p>
      ${x.error ? `<p class="m-alta-err">${esc(x.error)}</p>` : ''}
      <div class="m-alta-car m-altp"><div class="m-altx-t"><b>Toast</b>${est(x.toast)}</div>${toast}</div>
      <div class="m-alta-car m-altp"><div class="m-altx-t"><b>MarginEdge</b>${est(_meAv && !_meAv.error ? 'si' : x.me)}</div>${me}</div>
      <div class="m-alta-car m-altp"><div class="m-altx-t"><b>TripleSeat</b>${est(tsE)}</div><div class="gr m-altv-nota">${ts}</div></div>
      <div class="m-tx-hueco"></div>
      <button type="button" id="maGo" data-x="sig">Next: People ›</button>`;
    const g = _el.querySelector('#maxGuid');
    if (g) g.onkeydown = (ev) => { if (ev.key === 'Enter' && g.value.trim()) conectarX(g.value.trim()); };
  }
  function alTocarX(ev) {
    const x = _x;
    const b = ev.target.closest('[data-x], [data-xg], [data-xm]');
    if (!b || b.disabled) return;
    if (b.dataset.xg) return conectarX(b.dataset.xg);
    if (b.dataset.xm) return conectarMe(b.dataset.xm, b.dataset.xn || '');
    const k = b.dataset.x;
    if (k === 'verpegar') { x.pegar = true; pintar(); const i = _el.querySelector('#maxGuid'); if (i) i.focus(); return; }
    if (k === 'pegar') {
      const i = _el.querySelector('#maxGuid');
      if (!i || !i.value.trim()) return;
      // Un GUID mal escrito lo rechaza toastVincular antes de llamar.
      return conectarX(i.value.trim());
    }
    if (k === 'historia') { _hist = null; return historiaX(); }
    if (k === 'sig') {
      cerrar();
      const S = window.BarStockMobileSettings;
      if (S && S.abrirPanel) S.abrirPanel('bartenders');
    }
  }

  // ── Paso 2 en el teléfono: un producto a la vez (Axel, 2026-12-02, A) ──
  // "Creo que sí debemos permitir set up desde el móvil". Directo al
  // primero al que le falta algo, tarjeta tras tarjeta, sin lista. Lo que
  // falta se fija al entrar (`cola`): un producto que se completa no salta
  // de sitio mientras se está en él. Lo propuesto de las otras locaciones
  // sale en azul con "Use", sólo en lo vacío. Cada toque se guarda al
  // momento, como en la tabla del escritorio, con las MISMAS funciones
  // (alta.guardarUno, sugerencias, BOTELLAS, categorias, nombresVendors).
  // Sin productos, primero los nombres pegados, uno por renglón.
  const master = () => (window.state && window.state.master) || [];
  const filaDe = (n) => master().find(r => r.item === n);
  function abrirProductos() {
    _p = { cola: master().filter(r => A().faltan(r).length).map(r => r.item), i: 0, error: '', cola2: Promise.resolve() };
    pintar();
    if (_el) _el.scrollTop = 0;
    // Lo de las otras locaciones y los vendors de ésta, sin esperar.
    const p = _p;
    A().leerOtras().then(o => { p.idx = A().indice(o); }).catch(e => { p.idx = new Map(); p.idxError = String((e && e.message) || e); })
      .then(() => { if (_p === p) pintar(); });
    // Los números de LOOP de las facturas, para proponer el código.
    A().leerFacturas().then(f => { p.fac = f; }).catch(e => { p.facError = String((e && e.message) || e); })
      .then(() => { if (_p === p) pintar(); });
    Promise.all([window.BarStockVendorMappingCloud.listMappings(), window.BarStockVendorDefaults.getAllDefaults()])
      .then(([m, d]) => { p.vend = A().vendores(m, d); }).catch(() => { p.vend = null; })
      .then(() => { if (_p === p) pintar(); });
  }
  function enFilaP(fn) {
    const p = _p;
    p.cola2 = p.cola2.then(fn).then(() => { p.error = ''; }).catch(e => { p.error = String((e && e.message) || e); })
      .then(() => { if (_p === p) pintar(); });
    return p.cola2;
  }
  const chip = (attr, v, texto, on) => `<button type="button" class="m-altp-ch${on ? ' on' : ''}" ${attr}="${esc(v)}">${esc(texto)}</button>`;
  function tarjetaP(r) {
    const { sug, de, deCodigo } = A().sugerencias(r, _p.idx, _p.fac);
    const falta = A().faltan(r);
    const lb = (k, t) => `<div class="m-altp-lb${falta.includes(k) ? ' am' : ''}">${t}</div>`;
    const usa = (k, t) => sug[k] != null ? `<button type="button" class="m-altp-ch sug" data-pusa="${k}">Use ${esc(t)}</button>` : '';
    const vs = [...new Set(A().nombresVendors(_p.vend).concat(r.vendor && r.vendor !== 'UNKNOWN' ? [r.vendor] : []))];
    const cats = [...new Set(A().categorias().concat(r.category ? [r.category] : []))];
    const hay = Object.keys(sug).length;
    return `
      <div class="m-alta-car m-altp">
        <h3 class="m-altp-nm">${esc(r.item)}</h3>
        ${de.length ? `<div class="gr">like ${esc(de.map(x => corto(x)).join(', '))}</div>` : ''}
        ${hay > 1 ? '<button type="button" class="m-altp-todo" data-p="usar">Use the suggestions</button>' : ''}
        ${lb('suggested', 'PAR')}${parP(r)}
        ${lb('code', 'CODE')}<input class="m-altp-in" id="mapCode" value="${esc(r.code || '')}" placeholder="Code" autocomplete="off" autocapitalize="characters">${sug.code ? `<div class="m-altp-chs">${usa('code', sug.code)}${deCodigo ? `<span class="gr" style="align-self:center">${esc(deCodigo)}</span>` : ''}</div>` : ''}
        ${lb('vendor', 'VENDOR')}<div class="m-altp-chs">${vs.map(v => chip('data-pv', v, v, v === r.vendor)).join('')}${usa('vendor', sug.vendor)}</div>
        ${lb('value', 'PRICE')}<input class="m-altp-in" id="mapPrecio" inputmode="decimal" value="${r.value ? esc(r.value) : ''}" placeholder="$0.00" autocomplete="off"><div class="m-altp-chs">${usa('value', '$' + Number(sug.value || 0).toFixed(2))}</div>
        ${lb('category', 'CATEGORY')}<div class="m-altp-chs">${cats.map(c => chip('data-pc', c, c, c === r.category)).join('')}${usa('category', sug.category)}</div>
        ${lb('bottleSizeMl', 'BOTTLE')}<div class="m-altp-chs">${A().BOTELLAS.map(b => chip('data-pb', b[0], b[1], Number(r.bottleSizeMl) === b[0])).join('')}${usa('bottleSizeMl', A().botella(sug.bottleSizeMl))}</div>
      </div>`;
  }
  // El par, lo primero y grande (Axel, 2026-12-12, lámina "Setup · the Par",
  // A: "entre las principales, fácil de poner y grande"): − y + del tamaño
  // de un dedo y el número en medio, que abre el teclado de la app (sin
  // <input>: nada de zoom de iOS). Sin "Use … like Crown": el par es de cada
  // restaurante. El − y el + van en texto, no con iconos: del tamaño de la
  // cifra y sin esperar a la fuente de iconos.
  function parP(r) {
    const n = Math.max(0, Math.round(Number(r.suggested) || 0));
    return `
      <div class="m-altp-par">
        <button type="button" data-ppar="-1" aria-label="Lower the par"${n > 0 ? '' : ' disabled'}>−</button>
        <button type="button" class="m-altp-parn${n > 0 ? '' : ' vacio'}" data-p="parnum" aria-label="Par ${n > 0 ? n : 'not set'}: type it">${n > 0 ? `<b>${n}</b><small>bottle${n === 1 ? '' : 's'}</small>` : '<b>—</b><small>Set the par</small>'}</button>
        <button type="button" data-ppar="1" aria-label="Raise the par">+</button>
      </div>`;
  }
  // Se ve al momento y se guarda en la fila de siempre: dos toques seguidos
  // no se pisan (cada guardado lleva el número de ese momento). Si falla,
  // vuelve el de antes y se dice.
  function guardarPar(r, n) {
    const antes = r.suggested;
    r.suggested = Math.max(0, Math.round(n));
    const v = r.suggested;
    pintar();
    return enFilaP(() => A().guardarUno(r, 'suggested', v).catch(e => { r.suggested = antes; throw e; }));
  }
  // Previous (Axel, 2026-12-12: "necesito botón previous por si cometimos
  // un error en el anterior"): redondo, a la IZQUIERDA de Next y en el
  // mismo bloque fijo encima del menú, como el + de To buy y Reopen de
  // Sent (#tbAcc, #mhAcc). Sin él en el primero: Next queda solo y a lo
  // ancho, como siempre. Vuelve aunque el anterior ya esté listo: la
  // cola guarda los nombres con los que se abrió y no se encoge.
  function abajoP(i, go) {
    if (!(i > 0)) return go;
    return `<div id="maAcc"><button type="button" id="maAnt" data-p="ant" aria-label="Previous product"><i class="ti ti-chevron-left" aria-hidden="true"></i></button>${go}</div>`;
  }
  function pintarP() {
    const p = _p, m = master();
    const listos = m.filter(r => !A().faltan(r).length).length;
    const M_ = M();
    if (M_ && M_.enBanda) {
      M_.enBanda('Products', m.length ? `Step 2 of 7 · ${listos} of ${m.length} ready` : 'Step 2 of 7');
      if (M_.alVolverBanda) M_.alVolverBanda(volverDeP);
    }
    const err = p.error ? `<p class="m-alta-err">${esc(p.error)}</p>` : '';
    if (!m.length || p.pegar) {
      const res = p.res;
      _el.innerHTML = `
        <p class="m-alta-exp">Paste the names, one per line (a list copied from Excel works). Only the name is needed: par, code, vendor, price, category and bottle come next, one product at a time.</p>
        ${err}
        <textarea class="m-altp-in m-altp-ta" id="mapNombres" rows="8" placeholder="Tito's Handmade&#10;Aperol&#10;Jameson">${esc(p.texto || '')}</textarea>
        <p class="m-alta-exp" id="mapCuenta">${res ? `${res.total} names · <b>${res.nuevos.length} new</b>${res.yaEstan.length ? ` · ${res.yaEstan.length} already here` : ''}` : ''}</p>
        ${m.length ? '<button type="button" class="m-alta-link" data-p="cancelar">Cancel</button>' : ''}
        <div class="m-tx-hueco"></div>
        <button type="button" id="maGo" data-p="anadir"${res && res.nuevos.length ? '' : ' disabled'}>Add ${res && res.nuevos.length ? res.nuevos.length + ' ' : ''}products</button>`;
      return;
    }
    const cola = p.cola.filter(filaDe);
    if (p.i >= cola.length) {
      _el.innerHTML = `
        <div class="m-alta-car m-altp"><h3 class="m-altp-nm">${listos === m.length ? `All ${m.length} products are ready` : `${listos} of ${m.length} ready`}</h3>
        <div class="gr">${listos === m.length ? 'Par, code, vendor, price, category and bottle for every product.' : 'What is still missing can be finished later: the count works without a price.'}</div></div>
        ${err}
        <button type="button" class="m-alta-link" data-p="mas">+ Add more names</button>
        <div class="m-tx-hueco"></div>
        ${abajoP(cola.length, '<button type="button" id="maGo" data-p="fin">Back to Setup</button>')}`;
      return;
    }
    const r = filaDe(cola[p.i]);
    _el.innerHTML = `
      <p class="m-alta-exp">Product ${p.i + 1} of ${cola.length} to finish${p.idxError ? ` · <span class="am">Could not read your other locations: ${esc(p.idxError)}</span>` : ''}${p.facError ? ` · <span class="am">Could not read the invoices for the codes: ${esc(p.facError)}</span>` : ''}</p>
      ${err}
      ${tarjetaP(r)}
      <button type="button" class="m-alta-link" data-p="mas">+ Add more names</button>
      <div class="m-tx-hueco"></div>
      ${abajoP(p.i, `<button type="button" id="maGo" data-p="sig">${p.i + 1 < cola.length ? 'Next ›' : 'Done'}</button>`)}`;
    const code = _el.querySelector('#mapCode'), precio = _el.querySelector('#mapPrecio');
    const enter = (i) => { i.onkeydown = (ev) => { if (ev.key === 'Enter') i.blur(); }; };
    if (code) { code.onchange = () => { const v = code.value; enFilaP(() => A().guardarUno(filaDe(r.item), 'code', v)); }; enter(code); }
    if (precio) { precio.onchange = () => { const v = precio.value; enFilaP(() => A().guardarUno(filaDe(r.item), 'value', v)); }; enter(precio); }
  }
  function volverDeP() {
    _p = null;
    cargar();
    if (_el) _el.scrollTop = 0;
  }
  function alTocarP(ev) {
    const p = _p;
    const b = ev.target.closest('[data-p], [data-pv], [data-pc], [data-pb], [data-pusa], [data-ppar]');
    if (!b || b.disabled) return;
    const cola = p.cola.filter(filaDe);
    const r = cola[p.i] ? filaDe(cola[p.i]) : null;
    const d = b.dataset;
    if (d.p === 'sig') { p.i++; pintar(); if (_el) _el.scrollTop = 0; return; }
    if (d.p === 'ant') { p.i = Math.max(0, Math.min(p.i, cola.length) - 1); pintar(); if (_el) _el.scrollTop = 0; return; }
    if (d.p === 'fin') return volverDeP();
    if (d.p === 'mas') { p.pegar = true; p.texto = ''; p.res = null; return pintar(); }
    if (d.p === 'cancelar') { p.pegar = false; return pintar(); }
    if (d.p === 'anadir') return anadirP();
    if (!r) return;
    if (d.p === 'usar') { const { sug } = A().sugerencias(r, p.idx, p.fac); return enFilaP(() => A().usar(r, sug)); }
    if (d.pusa) { const { sug } = A().sugerencias(r, p.idx, p.fac); return enFilaP(() => A().usar(r, { [d.pusa]: sug[d.pusa] })); }
    // Tocar otra vez el vendor elegido lo quita (Axel, 2026-12-12: si se
    // marca LOOP por error, sólo se podía cambiar por otro, nunca dejarlo
    // sin vendor). Sin vendor se guarda como siempre: UNKNOWN, y el
    // producto vuelve a contar como "missing something".
    if (d.pv) return enFilaP(() => A().guardarUno(r, 'vendor', d.pv === r.vendor ? '' : d.pv));
    if (d.pc) return enFilaP(() => A().guardarUno(r, 'category', d.pc));
    if (d.pb) return enFilaP(() => A().guardarUno(r, 'bottleSizeMl', d.pb));
    if (d.ppar) return guardarPar(r, (Number(r.suggested) || 0) + Number(d.ppar));
    if (d.p === 'parnum') {
      const K = window.BarStockNumPad;
      if (!K || !K.abrir) return;
      const n = Math.round(Number(r.suggested) || 0);
      K.abrir({
        titulo: r.item, sub: 'Par · how many bottles this restaurant keeps',
        inicial: n > 0 ? String(n) : '', medias: false, cero: false,
        boton: (v) => 'Par ' + v,
        guardar: async (v) => { await guardarPar(r, v); return p.error ? { ok: false, error: p.error } : { ok: true }; }
      });
    }
  }
  function anadirP() {
    const p = _p, res = p.res;
    if (!res || !res.nuevos.length) return;
    return enFilaP(async () => {
      await A().anadir(res.nuevos.map(x => A().fila(x, null)));
      const R = window.BarStockInventoryRealtime;
      if (R && R.recargar) await R.recargar();
      const nuevos = new Set(res.nuevos.map(x => x.item));
      // Lo recién añadido, primero: es lo que se viene a llenar.
      const resto = master().filter(r => !nuevos.has(r.item) && A().faltan(r).length).map(r => r.item);
      p.cola = master().filter(r => nuevos.has(r.item)).map(r => r.item).concat(resto);
      p.i = 0; p.pegar = false; p.texto = ''; p.res = null;
    });
  }
  // El texto se lee al escribir sin repintar (se perdería el cursor): sólo
  // la cuenta y el botón.
  function alEscribirP(ev) {
    if (!_p || ev.target.id !== 'mapNombres') return;
    const p = _p;
    p.texto = ev.target.value;
    const sep = A().separar(A().dePegado(p.texto), master());
    p.res = { total: sep.nuevos.length + sep.yaEstan.length, nuevos: sep.nuevos, yaEstan: sep.yaEstan };
    const c = _el.querySelector('#mapCuenta'), b = _el.querySelector('#maGo');
    if (c) c.innerHTML = p.res.total ? `${p.res.total} names · <b>${p.res.nuevos.length} new</b>${p.res.yaEstan.length ? ` · ${p.res.yaEstan.length} already here` : ''}` : '';
    if (b) { b.disabled = !p.res.nuevos.length; b.textContent = `Add ${p.res.nuevos.length ? p.res.nuevos.length + ' ' : ''}products`; }
  }

  function cerrar() {
    _gen++;
    _p = null; _v = null; _c = null; _x = null; _w = null;
    if (_el) _el.remove();
    _el = null;
    if (_quitarIrse) { _quitarIrse(); _quitarIrse = null; }
    const m = M();
    if (m && m.salirBanda) m.salirBanda();
    if (m && m.sinPestana) m.sinPestana(false);
  }

  // opc.bienvenida: empieza por ella (arrancar lo decide con
  // alta.empezado: se abre sola y el alta no se ha empezado).
  function abrir(opc) {
    if (_el || !A() || !puede()) return false;
    if (opc && opc.bienvenida) _w = {};
    const donde = document.getElementById('mScreens') || document.body;
    _el = document.createElement('div');
    _el.className = 'm-alta';
    _el.addEventListener('click', alTocar);
    _el.addEventListener('input', alEscribirP);
    _el.addEventListener('change', alArchivoW);
    donde.appendChild(_el);
    // Cualquier pestaña la cierra y lleva a la suya (como Counts).
    const m = M();
    if (m && m.alIrse) _quitarIrse = m.alIrse(cerrar);
    if (m && m.sinPestana) m.sinPestana(true);
    cargar();
    return true;
  }

  // "Setup" en More, sólo mientras la locación es nueva.
  function marcarMas() {
    const b = document.getElementById('mMoreAlta');
    if (b) b.hidden = !_pendiente;
  }

  // Cerrar el primer conteo termina el alta: "Setup" se va de More y la
  // pantalla se cierra, sin recargar.
  async function comprobarFin() {
    if (!_pendiente) return;
    let hay = false;
    try { hay = await A().hayConteo(); } catch (e) { return; }
    if (!hay) return;
    _pendiente = false;
    marcarMas();
    cerrar();
  }

  // Al abrir la app, en el teléfono: una locación sin un conteo cerrado
  // abre Setup. Si no se puede saber, no se abre (no se da por nueva a
  // ciegas). `decidido` le dice a la bienvenida de antes (onboarding.js)
  // si este se encarga: pedía lo mismo y salía encima.
  const telefono = () => !!(window.matchMedia && !window.matchMedia('(min-width: 641px)').matches);
  async function arrancar() {
    if (!document.body.classList.contains('m-shell') || !telefono() || !A() || !puede()) return _decidir(false);
    let hay;
    try { hay = await A().hayConteo(); } catch (e) { console.warn('[alta]', e); return _decidir(false); }
    if (hay) return _decidir(false);
    _pendiente = true;
    marcarMas();
    if (window.BarStockEvents && window.BarStockEvents.on) window.BarStockEvents.on('inventoryUpdated', comprobarFin);
    // Quien abre en HouStock (lado.js) no viene a dar de alta el bar: Setup
    // le espera en More, al otro lado. true: la bienvenida vieja, tampoco.
    if (window.BarStockLado && window.BarStockLado.actual() === 'house') return _decidir(true);
    // Sin productos ni reglas de códigos, con la bienvenida. Si no se puede
    // saber, sin ella: no se enseña a ciegas.
    let empezado = true;
    try { empezado = await A().empezado(); } catch (e) { console.warn('[alta]', e); }
    _decidir(abrir({ bienvenida: !empezado }));
  }
  function esperar(n) {
    if (!telefono()) return _decidir(false);
    // El armazón pone .m-shell al montar; la locación llega con la sesión.
    if (!document.body.classList.contains('m-shell') || !loc()) {
      if (n < 60) setTimeout(() => esperar(n + 1), 100);
      else _decidir(false);
      return;
    }
    arrancar();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(() => esperar(0), 0));
  else setTimeout(() => esperar(0), 0);

  window.BarStockMobileAlta = { abrir, cerrar, abierta: () => !!_el, pendiente: () => _pendiente, decidido, arrancar,
    _comprobarFin: comprobarFin, _estado: () => ({ r: _r }) };
})();
