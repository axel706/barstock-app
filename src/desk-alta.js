// ── El asistente del alta de una locación nueva (Axel, 2026-12-02) ─────
//
// "Debe haber un ONBOARDING para locaciones vacías como Jockey". Eligió
// O2 sobre lámina: un asistente a pantalla completa, un paso por pantalla
// con Back / Next / "Do it later", que se REABRE SOLO cada vez que se abre
// una locación sin un conteo cerrado, en el paso donde se dejó; y un
// "Setup" en la barra lateral mientras dure, para volver a él.
//
// Los siete pasos (lámina "step 1 and step 2"): 1 vendors (sus códigos y
// su entrega), 2 productos (la tabla A), 3 correos, 4 zonas, 5
// conexiones, 6 gente, 7 el primer conteo. Por ahora está el 1; los demás
// dicen que se están construyendo (Next nunca se bloquea).
//
// El paso 1 escribe en los MISMOS sitios que Settings › Vendor codes y
// Delivery (vendor_code_mappings y vendor_defaults, por locación), con
// las funciones de siempre: lo que se pone aquí ya está allí. Cada cambio
// se guarda al momento, en fila (uno detrás de otro: replaceMappings
// borra y reinserta, y dos a la vez se pisarían).
//
// Las cuentas (qué es un vendor listo, los prefijos, los choques) viven
// en alta-locacion.js; aquí sólo la pantalla.
(() => {
  if (window.BarStockDeskAlta) return;

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const A = () => window.BarStockAlta;
  const loc = () => (window.BARSTOCK_CONFIG || {}).LOCATION_NAME || '';
  const corto = (n) => String(n || '').replace(/^the\s+/i, '').replace(/\s+tavern$/i, '').trim() || 'this location';

  const PASOS = [
    { t: 'Vendors', h: (l) => 'Who sells to ' + l },
    { t: 'Products', h: (l) => 'What ' + l + ' carries' },
    { t: 'Emails', h: () => 'Who signs the orders' },
    { t: 'Zones', h: () => 'Where the bottles are', opcional: true },
    { t: 'Connections', h: () => 'Toast, MarginEdge and TripleSeat' },
    { t: 'People', h: (l) => 'Who works at ' + l, opcional: true },
    { t: 'First count', h: () => 'Count every bottle' }
  ];

  let _el = null, _paso = 1, _vend = null, _error = '', _guardado = '', _otras = [];
  let _cola = Promise.resolve();
  let _borrar = null;   // el vendor con el ✕ ya tocado una vez

  // ¿Quién puede? Quien no está bajo el candado y tiene "Location
  // settings" (las clases las pone guest.js en el <html>).
  function puede() {
    const h = document.documentElement.classList;
    return !h.contains('bs-guest') && !h.contains('bs-sin-ajustes_locacion');
  }

  // ── Leer y guardar ────────────────────────────────────────────────
  async function cargar() {
    _error = '';
    try {
      const M = window.BarStockVendorMappingCloud, D = window.BarStockVendorDefaults;
      const [reglas, fichas] = await Promise.all([M.listMappings(), D.getAllDefaults()]);
      _vend = A().vendores(reglas, fichas);
    } catch (e) {
      _vend = _vend || [];
      _error = 'Could not read the vendors: ' + ((e && e.message) || e);
    }
    A().vendoresDeOtras().then(v => { _otras = v; pintar(); }).catch(() => { _otras = []; });
    pintar();
  }

  // En fila: cada guardado espera al anterior.
  function enFila(fn) {
    _cola = _cola.then(fn).catch(e => { _error = String((e && e.message) || e); pintar(); });
    return _cola;
  }
  async function guardarReglas() {
    await window.BarStockVendorMappingCloud.replaceMappings(A().reglas(_vend));
    if (typeof window.hydrateVendorMappings === 'function') await window.hydrateVendorMappings();
    // Aquí NO se llama a reapplyVendorMapping (lo que hace Settings ›
    // Vendor codes al guardar): le pone a TODO el inventario el vendor de
    // su código, así que un producto sin código pasa a UNKNOWN aunque se le
    // hubiera puesto el vendor a mano (justo lo que hace el paso 2 con lo
    // propuesto de otras locaciones), y reescribe la tabla entera. El
    // vendor de cada producto lo decide el paso 2, fila por fila.
  }
  function dijo(r, que) {
    if (r && r.ok === false) throw new Error('Could not save ' + que + ': ' + r.error);
  }
  function guardado() { _error = ''; _guardado = 'Saved'; pintar(); }

  function cambiar(v, campo, valor) {
    const D = window.BarStockVendorDefaults;
    if (campo === 'prefijos') { v.prefijos = A().prefijos(valor); return enFila(async () => { await guardarReglas(); guardado(); }); }
    if (campo === 'numeros') { v.numeros = !!valor; return enFila(async () => { await guardarReglas(); guardado(); }); }
    if (campo === 'dia' || campo === 'hora') {
      v[campo] = campo === 'dia' ? (valor === '' ? null : Number(valor)) : valor;
      // Sin las dos, no hay horario (vendor-delivery.texto): no se guarda
      // medio horario.
      if (v.dia == null || !v.hora) { pintar(); return _cola; }
      return enFila(async () => { dijo(await D.saveDelivery(v.vendor, v.dia, v.hora), 'the delivery'); guardado(); });
    }
    if (campo === 'email') { v.email = String(valor || '').trim(); return enFila(async () => { dijo(await D.saveEmail(v.vendor, v.email), 'the email'); guardado(); }); }
    return _cola;
  }
  function anadir(nombre) {
    const n = String(nombre || '').trim().toUpperCase();
    if (!n || n === 'UNKNOWN' || _vend.some(v => v.vendor === n)) return _cola;
    _vend.push({ vendor: n, prefijos: [], numeros: false, dia: null, hora: '', email: '' });
    pintar();
    // La ficha con el correo vacío lo guarda aunque aún no tenga código.
    return enFila(async () => { dijo(await window.BarStockVendorDefaults.saveEmail(n, ''), 'the vendor'); guardado(); });
  }
  function quitar(v) {
    _vend = _vend.filter(x => x !== v);
    _borrar = null;
    pintar();
    return enFila(async () => {
      await guardarReglas();
      dijo(await window.BarStockVendorDefaults.removeVendor(v.vendor), 'the vendor');
      guardado();
    });
  }

  // ── Pintar ────────────────────────────────────────────────────────
  function barra() {
    return `<div class="alz-pasos">${PASOS.map((p, i) => `<span class="${i + 1 < _paso ? 'ok' : i + 1 === _paso ? 'on' : ''}" title="${esc(p.t)}"></span>`).join('')}</div>`;
  }
  function filaVendor(v, i) {
    const VD = window.BarStockVendorDelivery || { DIAS: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], HORAS: [], hora: (h) => h };
    const falta = A().faltaVendor(v);
    // En ámbar sólo lo que hace falta para estar listo: el correo no (LOOP
    // sale por CSV y en ámbar parecía que faltaba).
    const am = (k) => falta.includes(k) ? ' alz-vac' : '';
    const dias = `<option value="">Day</option>` + VD.DIAS.map((d, k) => `<option value="${k}"${v.dia === k ? ' selected' : ''}>${d}</option>`).join('');
    const horas = `<option value="">Time</option>` + VD.HORAS.map(h => `<option value="${h}"${v.hora === h ? ' selected' : ''}>${esc(VD.hora(h))}</option>`).join('');
    return `
      <div class="alz-v" data-i="${i}">
        <b class="alz-nm">${esc(v.vendor)}</b>
        <span class="alz-cod">
          <span class="alz-seg"><button type="button" data-num="0" class="${v.numeros ? '' : 'on'}">Start with…</button><button type="button" data-num="1" class="${v.numeros ? 'on' : ''}">Numbers</button></span>
          ${v.numeros ? '' : `<input class="alz-in${am('codes')}" data-c="prefijos" value="${esc(v.prefijos.join(' '))}" placeholder="STN" aria-label="Codes of ${esc(v.vendor)} start with">`}
        </span>
        <span class="alz-ent"><select class="alz-in${am('delivery')}" data-c="dia" aria-label="Delivery day">${dias}</select><select class="alz-in${am('delivery')}" data-c="hora" aria-label="Delivery time">${horas}</select></span>
        <input class="alz-in" data-c="email" type="email" value="${esc(v.email)}" placeholder="${/^LOOP$/.test(v.vendor) ? 'CSV download, no email' : 'orders@…'}" aria-label="Orders go to">
        <button type="button" class="alz-x${_borrar === v ? ' seguro' : ''}" data-x title="Remove">${_borrar === v ? 'Remove?' : '✕'}</button>
      </div>`;
  }
  function paso1() {
    const l = corto(loc());
    const lista = _vend || [];
    const listos = lista.filter(v => A().vendorListo(v)).length;
    const pend = lista.filter(v => !A().vendorListo(v));
    const ch = A().choques(lista);
    const resumen = !_vend ? 'Reading the vendors…'
      : !lista.length ? 'No vendors yet: add the first one below'
      : `${listos} of ${lista.length} vendors ready` + (pend.length ? ` · <em>${esc(pend[0].vendor)}: ${esc(A().faltaVendor(pend[0]).filter(x => x !== 'email').join(' and '))} missing</em>` : '');
    const otras = _otras.filter(v => !lista.some(x => x.vendor === v));
    return `
      <p class="alz-exp">Each vendor with <b>how its codes start at ${esc(l)}</b> (they can differ from your other locations: STN instead of ST), the day and time its delivery arrives (from then an order counts as on the shelf) and the email its orders go to. It is the same list as Settings › Vendor codes and Delivery: what you set here is already there.</p>
      <div class="alz-v alz-cab"><span>Vendor</span><span>Codes at ${esc(l)}</span><span>Delivery arrives</span><span>Orders go to</span><span></span></div>
      <div class="alz-lista">${lista.map(filaVendor).join('')}</div>
      ${ch.length ? `<p class="alz-aviso">${ch.map(c => `${esc(c.prefijo)} is in ${esc(c.vendors.join(' and '))}: a code goes to the first one`).join(' · ')}</p>` : ''}
      <div class="alz-add">Add a vendor:
        ${otras.map(v => `<button type="button" class="alz-chip" data-add="${esc(v)}">+ ${esc(v)}</button>`).join('')}
        <span class="alz-nuevo"><input class="alz-in" id="alzNuevo" placeholder="New vendor" aria-label="New vendor name"><button type="button" class="alz-chip" data-add-nuevo>+ Add</button></span>
        ${otras.length ? '<small>From your other locations, only the name: codes, day and email are this location\'s.</small>' : ''}
      </div>
      <div class="alz-pie"><span class="alz-est">${resumen}</span>${pieBotones()}</div>`;
  }
  function pasoLuego() {
    const p = PASOS[_paso - 1];
    return `
      <p class="alz-exp">This step is being built. "Do it later" keeps your place; Next goes on.</p>
      <div class="alz-pie"><span class="alz-est">${p.opcional ? 'Optional' : ''}</span>${pieBotones()}</div>`;
  }
  function pieBotones() {
    const sig = PASOS[_paso];
    return `${_paso > 1 ? '<button type="button" class="alz-b" data-ir="atras">‹ Back</button>' : ''}
      <button type="button" class="alz-b" data-ir="luego">Do it later</button>
      ${sig ? `<button type="button" class="alz-b alz-b1" data-ir="sig">Next: ${esc(sig.t)} ›</button>` : ''}`;
  }
  function pintar() {
    if (!_el) return;
    const p = PASOS[_paso - 1];
    // Lo que se está escribiendo no se pierde al repintar: se guarda el
    // foco y el cursor y se devuelven.
    const act = document.activeElement && _el.contains(document.activeElement) ? document.activeElement : null;
    const foco = act && act.closest('.alz-v') ? { i: act.closest('.alz-v').dataset.i, c: act.dataset.c, pos: act.selectionStart } : act && act.id === 'alzNuevo' ? { id: 'alzNuevo', v: act.value } : null;
    _el.innerHTML = `
      <div class="alz-caja">
        ${barra()}
        <div class="alz-k">STEP ${_paso} OF 7 · ${esc(p.t.toUpperCase())}${p.opcional ? ' · OPTIONAL' : ''}</div>
        <h2>${esc(p.h(corto(loc())))}</h2>
        ${_error ? `<p class="alz-err">${esc(_error)}</p>` : _guardado ? `<p class="alz-ok">${esc(_guardado)}</p>` : ''}
        ${_paso === 1 ? paso1() : pasoLuego()}
      </div>`;
    if (foco) {
      const el = foco.id ? _el.querySelector('#alzNuevo') : _el.querySelector(`.alz-v[data-i="${foco.i}"] [data-c="${foco.c}"]`);
      if (el) { el.focus(); if (foco.v != null) el.value = foco.v; if (foco.pos != null && el.setSelectionRange) try { el.setSelectionRange(foco.pos, foco.pos); } catch (e) { /* un select no tiene cursor */ } }
    }
    enganchar();
  }

  function enganchar() {
    _el.querySelectorAll('[data-ir]').forEach(b => {
      b.onclick = () => {
        if (b.dataset.ir === 'luego') return cerrar();
        ir(_paso + (b.dataset.ir === 'sig' ? 1 : -1));
      };
    });
    _el.querySelectorAll('.alz-v[data-i]').forEach(fila => {
      const v = _vend[Number(fila.dataset.i)];
      if (!v) return;
      fila.querySelectorAll('[data-num]').forEach(b => { b.onclick = () => { cambiar(v, 'numeros', b.dataset.num === '1'); pintar(); }; });
      // Los campos de texto, al salir de ellos (o con Enter); los
      // desplegables, al elegir.
      fila.querySelectorAll('input[data-c]').forEach(inp => {
        inp.onchange = () => { cambiar(v, inp.dataset.c, inp.value); pintar(); };
        inp.onkeydown = (ev) => { if (ev.key === 'Enter') inp.blur(); };
      });
      fila.querySelectorAll('select[data-c]').forEach(sel => { sel.onchange = () => { cambiar(v, sel.dataset.c, sel.value); pintar(); }; });
      const x = fila.querySelector('[data-x]');
      if (x) x.onclick = () => { if (_borrar === v) quitar(v); else { _borrar = v; pintar(); } };
    });
    _el.querySelectorAll('[data-add]').forEach(b => { b.onclick = () => anadir(b.dataset.add); });
    const nuevo = _el.querySelector('#alzNuevo');
    const anadeNuevo = () => { if (nuevo && nuevo.value.trim()) { const n = nuevo.value; nuevo.value = ''; anadir(n); } };
    const bn = _el.querySelector('[data-add-nuevo]');
    if (bn) bn.onclick = anadeNuevo;
    if (nuevo) nuevo.onkeydown = (ev) => { if (ev.key === 'Enter') anadeNuevo(); };
  }

  function ir(n) {
    _paso = Math.max(1, Math.min(7, n));
    _guardado = '';
    A().guardarPaso(loc(), _paso);
    pintar();
  }

  // ── Abrir y cerrar ────────────────────────────────────────────────
  function abrir(n) {
    if (!A() || !puede()) return false;
    _paso = n || A().pasoGuardado(loc());
    if (!_el) {
      _el = document.createElement('div');
      _el.id = 'alWz';
      _el.setAttribute('role', 'dialog');
      _el.setAttribute('aria-label', 'Set up ' + corto(loc()));
      document.body.appendChild(_el);
    }
    document.body.classList.add('alz-abierto');
    pintar();
    cargar();
    return true;
  }
  // "Do it later": se cierra y se queda en su paso; vuelve a abrirse la
  // próxima vez que se abra la locación (o desde "Setup").
  function cerrar() {
    if (!_el) return;
    A().guardarPaso(loc(), _paso);
    _el.remove();
    _el = null;
    document.body.classList.remove('alz-abierto');
  }

  // "Setup" en la barra lateral mientras la locación sea nueva.
  function ponerSetup() {
    const lista = document.querySelector('#dkLado .dk-lista');
    if (!lista || document.getElementById('dkAltaNav')) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.id = 'dkAltaNav';
    b.className = 'dk-nav';
    b.title = 'Setup';
    b.innerHTML = '<i class="ti ti-rocket" aria-hidden="true"></i><span class="dk-lbl">Setup</span>';
    b.onclick = () => abrir();
    lista.insertBefore(b, lista.firstChild);
  }

  // Al arrancar, en el escritorio: si la locación no ha cerrado un conteo,
  // "Setup" en la barra y el asistente abierto en su paso. Si no se puede
  // saber (la lectura falla), no se abre: no se da por nueva a ciegas.
  async function arrancar() {
    if (!document.body.classList.contains('dk') || !A() || !puede()) return;
    let hay;
    try { hay = await A().hayConteo(); } catch (e) { console.warn('[alta]', e); return; }
    if (hay) return;
    ponerSetup();
    abrir();
  }
  function esperar(n) {
    // El armazón pone .dk y los permisos llegan con la sesión: se espera a
    // las dos cosas, como desk-home.
    if (!document.body.classList.contains('dk') || !(window.BARSTOCK_CONFIG || {}).LOCATION_NAME) {
      if (n < 60) setTimeout(() => esperar(n + 1), 100);
      return;
    }
    arrancar();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(() => esperar(0), 0));
  else setTimeout(() => esperar(0), 0);

  window.BarStockDeskAlta = { abrir, cerrar, arrancar, _estado: () => ({ paso: _paso, vendores: _vend, error: _error }), _cola: () => _cola };
})();
