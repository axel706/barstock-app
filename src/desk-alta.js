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
// conexiones, 6 gente, 7 el primer conteo. Están del 1 al 5; los demás
// dicen que se están construyendo (Next nunca se bloquea).
//
// El paso 2 es la tabla A: primero los nombres (pegados o de un archivo;
// alta.anadir sólo añade lo que no está), luego una fila por producto con
// lo propuesto de otras locaciones en azul. Cada campo se guarda solo
// (alta.guardarCampos; el código, alta.guardarCodigo por la función de
// renombrar) y las filas NO se reordenan mientras se edita: una fila que
// se completa se queda en su sitio (moverla bajo el cursor desorientaba);
// lo que ya estaba listo al entrar va abajo, en "Ready".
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
  // La bienvenida (lámina "the welcome (W2)", A): {} sin archivo, { res }
  // con el master leído (alta.leerMaster). null, los pasos.
  let _bienv = null;
  let _cola = Promise.resolve();
  let _borrar = null;   // el vendor con el ✕ ya tocado una vez

  // Paso 2 (la tabla A, lámina "step 1 and step 2").
  let _idx = null, _idxError = '';   // lo de las otras locaciones, por nombre
  let _fac = null, _facError = '';   // los números de LOOP de las facturas
  let _orden = null;      // el orden de las filas, fijo mientras se edita
  let _listosAl = null;   // los que ya estaban listos al entrar (abajo)
  let _verListos = false, _anadir = null, _sel = new Set(), _descartados = [];
  let _aviso = '';        // "Accepting 40 of 152…", "Added 171 products"

  // Paso 3: quién firma (sender_profile) y los correos de la locación
  // (location_settings). null = sin leer.
  let _s3 = null;

  // Paso 4: las zonas (locations.zones, zones.js). null = sin leer.
  let _s4 = null;

  // Paso 5: el estado de cada conexión. null = sin leer.
  let _s5 = null;
  // Paso 6: { leyendo } o { gente, roles, locs, locId, nuevo, creado, error }.
  let _s6 = null;

  // Si el asistente se encarga de esta locación. La bienvenida vieja
  // (onboarding.js: Reply To y remitente) lo espera y no sale encima: el
  // paso 3 pide lo mismo.
  let _decidir;
  const decidido = new Promise(r => { _decidir = r; });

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
  // Guardar las reglas de código (lo usa "Teach …?" del paso 2); los
  // cambios de un vendor van por alta-locacion, como en el teléfono.
  const guardarReglas = () => A().guardarReglasDe(_vend);
  function guardado() { _error = ''; _guardado = 'Saved'; pintar(); }

  function cambiar(v, campo, valor) {
    const g = A().cambiarVendor(_vend, v, campo, valor);
    if (!g) { pintar(); return _cola; }
    return enFila(async () => { await g(); guardado(); });
  }
  function anadir(nombre) {
    const g = A().anadirVendor(_vend, nombre);
    if (!g) return _cola;
    pintar();
    return enFila(async () => { await g(); guardado(); });
  }
  function quitar(v) {
    const g = A().quitarVendor(_vend, v);
    _borrar = null;
    pintar();
    return enFila(async () => { await g(); guardado(); });
  }


  // ── Paso 2 · la tabla de los productos (A) ───────────────────────
  const master = () => (window.state && window.state.master) || [];
  // Botellas, categorías, vendors, lo propuesto y el guardado de un campo
  // viven en alta-locacion: los usa también el teléfono (mobile-alta).
  const BOTELLAS = A() ? A().BOTELLAS : [];
  const botella = (ml) => A().botella(ml);
  const categorias = () => A().categorias();
  const listaVendors = () => A().nombresVendors(_vend);
  const sugDe = (r) => A().sugerencias(r, _idx, _fac);
  function ordenar() {
    const m = master();
    const listo = (r) => !A().faltan(r).length;
    _listosAl = new Set(m.filter(listo).map(r => r.item));
    _orden = m.filter(r => !_listosAl.has(r.item)).map(r => r.item);
  }
  async function cargarIndice() {
    if (_idx || _idxError === 'leyendo') return;
    _idxError = 'leyendo';
    A().leerFacturas().then(f => { _fac = f; _facError = ''; }).catch(e => { _facError = String((e && e.message) || e); }).then(pintar);
    try { _idx = A().indice(await A().leerOtras()); _idxError = ''; }
    catch (e) { _idx = new Map(); _idxError = String((e && e.message) || e); }
    pintar();
  }
  const filaDe = (nombre) => master().find(r => r.item === nombre);

  function filaHtml(r) {
    const { sug, de, deCodigo } = sugDe(r);
    const falta = A().faltan(r);
    const am = (k) => falta.includes(k) && sug[k] == null ? ' alz-vac' : '';
    const vs = listaVendors();
    // Lo propuesto, sólo su valor en la primera opción: el azul en cursiva
    // ya dice que es propuesto (" · suggested" no cabía y se cortaba).
    const ph = (v, vacio) => v ? `<option value="" title="Suggested from your other locations">${esc(v)}</option>` : `<option value="">${vacio}</option>`;
    const vOps = ph(sug.vendor, 'Vendor') +
      [...new Set(vs.concat(r.vendor && r.vendor !== 'UNKNOWN' ? [r.vendor] : []))].map(v => `<option${v === r.vendor ? ' selected' : ''}>${esc(v)}</option>`).join('');
    const cats = categorias();
    const cOps = ph(sug.category, 'Category') +
      [...new Set(cats.concat(r.category ? [r.category] : []))].map(c => `<option${c === r.category ? ' selected' : ''}>${esc(c)}</option>`).join('');
    const bOps = ph(sug.bottleSizeMl && botella(sug.bottleSizeMl), 'Bottle') +
      BOTELLAS.concat(r.bottleSizeMl && !BOTELLAS.some(b => b[0] === Number(r.bottleSizeMl)) ? [[Number(r.bottleSizeMl), botella(r.bottleSizeMl)]] : [])
        .map(b => `<option value="${b[0]}"${Number(r.bottleSizeMl) === b[0] ? ' selected' : ''}>${esc(b[1])}</option>`).join('');
    const nota = de.length ? 'like ' + de.map(x => x.replace(/^the\s+/i, '')).join(', ') : _idx && !_idxError ? 'new to the account' : '';
    const hay = Object.keys(sug).length;
    return `
      <div class="alt-f${falta.length ? '' : ' listo'}" data-n="${esc(r.item)}">
        <input type="checkbox" class="alt-sel" aria-label="Select ${esc(r.item)}"${_sel.has(r.item) ? ' checked' : ''}>
        <span class="alt-nm"><b>${esc(r.item)}</b>${nota ? `<small>${esc(nota)}</small>` : ''}</span>
        <input class="alz-in${am('code')}${sug.code ? ' sug' : ''}" data-c="code" value="${esc(r.code || '')}" placeholder="${esc(sug.code || 'Code')}"${sug.code ? ` title="Suggested ${esc(deCodigo || 'from your other locations')}"` : ''} aria-label="Code">
        <select class="alz-in${am('vendor')}${sug.vendor ? ' sug' : ''}" data-c="vendor" aria-label="Vendor">${vOps}</select>
        <input class="alz-in${am('value')}${sug.value ? ' sug' : ''}" data-c="value" inputmode="decimal" value="${r.value ? esc(r.value) : ''}" placeholder="${sug.value ? '$' + esc(Number(sug.value).toFixed(2)) : 'Price'}" aria-label="Price">
        <select class="alz-in${am('category')}${sug.category ? ' sug' : ''}" data-c="category" aria-label="Category">${cOps}</select>
        <select class="alz-in${am('bottleSizeMl')}${sug.bottleSizeMl ? ' sug' : ''}" data-c="bottleSizeMl" aria-label="Bottle">${bOps}</select>
        <input class="alz-in alt-par${am('suggested')}" data-c="suggested" inputmode="numeric" value="${Number(r.suggested) > 0 ? esc(Math.round(Number(r.suggested))) : ''}" placeholder="Par" aria-label="Par">
        ${hay ? '<button type="button" class="alz-chip alt-usar" data-usar title="Use the suggestions of this row">Use</button>' : falta.length ? '<span></span>' : '<span class="alt-ok">✓</span>'}
      </div>`;
  }

  function cajaAnadir() {
    const p = _anadir || {};
    const r = p.res;
    return `
      <div class="alt-add">
        <textarea class="alz-in" id="altNombres" rows="5" placeholder="Paste the names, one per line (or two columns copied from Excel: code and name)">${esc(p.texto || '')}</textarea>
        <div class="alt-add-pie">
          <label class="alz-chip alt-file">Upload Excel / CSV<input type="file" id="altArchivo" accept=".xlsx,.xls,.csv" hidden></label>
          <span>${r ? `${r.total} names · <b>${r.nuevos.length} new</b>${r.yaEstan.length ? ` · ${r.yaEstan.length} already here` : ''}` : 'Only the name is needed; Code and Vendor are read if they are there.'}</span>
          ${master().length ? '<button type="button" class="alz-b" data-alt="cancelar">Cancel</button>' : ''}
          <button type="button" class="alz-b alz-b1" data-alt="anadir"${r && r.nuevos.length ? '' : ' disabled'}>Add ${r ? r.nuevos.length : ''} products</button>
        </div>
      </div>`;
  }

  function paso2() {
    const l = corto(loc());
    const m = master();
    if (_orden === null) ordenar();
    if (!_idx) cargarIndice();
    const abrirAnadir = !m.length || _anadir;
    const pend = _orden.map(filaDe).filter(Boolean);
    const listos = m.filter(r => _listosAl.has(r.item));
    // Lo añadido después de entrar, arriba.
    const nuevos = m.filter(r => !_listosAl.has(r.item) && !_orden.includes(r.item));
    const filas = nuevos.concat(pend);
    const faltanN = m.filter(r => A().faltan(r).length).length;
    const conSug = m.filter(r => Object.keys(sugDe(r).sug).length).length;
    const ap = A().aprender(m, _descartados)[0];
    const head = `
      <p class="alz-exp">${m.length ? '' : 'First the names: paste them, or upload the master (the name column is enough). Then fill the table below. '}<b>Vendor comes from the code</b> with ${esc(l)}'s rules from step 1; code, price, category and bottle are <span class="alt-sugtxt">suggested</span> from the same name in your other locations, and the code also from the invoices. <b>Par is this restaurant's own</b>: write it here, it is never suggested. Each change is saved as you go.</p>`;
    if (!m.length) return head + cajaAnadir() + `<div class="alz-pie"><span class="alz-est">No products yet</span>${pieBotones()}</div>`;
    const sel = _sel.size;
    return head + `
      ${abrirAnadir ? cajaAnadir() : ''}
      <div class="alt-top">
        <b>${m.length} products · <em>${faltanN} to finish</em></b>
        ${_aviso ? `<span class="alt-aviso">${esc(_aviso)}</span>` : ''}
        ${_idxError && _idxError !== 'leyendo' ? `<span class="alt-err">Could not read your other locations: ${esc(_idxError)}</span>` : ''}
        ${_facError ? `<span class="alt-err">Could not read the invoices for the codes: ${esc(_facError)}</span>` : ''}
        <span class="alt-acc">
          ${abrirAnadir ? '' : '<button type="button" class="alz-chip" data-alt="mas">+ Add more names</button>'}
          ${conSug ? `<button type="button" class="alz-chip" data-alt="aceptar">Accept ${conSug} suggestion${conSug === 1 ? '' : 's'}</button>` : ''}
          ${sel ? `<select class="alz-in alt-vsel" id="altVendorSel"><option value="">Vendor for ${sel} selected…</option>${listaVendors().map(v => `<option>${esc(v)}</option>`).join('')}</select>` : ''}
        </span>
      </div>
      <div class="alt-bar"><i style="width:${Math.round(100 * (m.length - faltanN) / m.length)}%"></i></div>
      ${ap ? `<div class="alt-ensena"><span>🎓</span><span><b>Teach ${esc(l)}?</b> ${ap.n} codes start with <b>${esc(ap.prefijo)}</b> and you set them to ${esc(ap.vendor)}. Codes that start with ${esc(ap.prefijo)} would be ${esc(ap.vendor)} from now on.</span><button type="button" class="alz-b" data-ensena="no" data-p="${esc(ap.prefijo)}">No</button><button type="button" class="alz-b alz-b1" data-ensena="si" data-p="${esc(ap.prefijo)}" data-v="${esc(ap.vendor)}">Yes, teach it</button></div>` : ''}
      <div class="alt-f alt-cab"><span></span><span>Product</span><span>Code</span><span>Vendor</span><span>Price</span><span>Category</span><span>Bottle</span><span>Par</span><span></span></div>
      <div class="alt-lista">${filas.map(filaHtml).join('')}</div>
      ${listos.length ? `<button type="button" class="alt-listos" data-alt="listos">${_verListos ? '▾' : '▸'} Ready · ${listos.length}</button>${_verListos ? `<div class="alt-lista">${listos.map(filaHtml).join('')}</div>` : ''}` : ''}
      <div class="alz-pie"><span class="alz-est">${m.length - faltanN} ready${faltanN ? ` · <em>${faltanN} to finish</em> (they can be finished later: the count works without a price)` : ''}</span>${pieBotones()}</div>`;
  }

  // Guardar un campo de una fila.
  function guardarCampo(r, c, valor) {
    return enFila(async () => { await A().guardarUno(r, c, valor); guardado(); });
  }
  // Varias filas a la vez (Accept, vendor para las elegidas), de cuatro en
  // cuatro, con su avance.
  function variasFilas(trabajos, texto) {
    return enFila(async () => {
      let hechos = 0;
      const total = trabajos.length;
      const uno = async () => {
        while (trabajos.length) {
          const t = trabajos.shift();
          await t();
          hechos++;
          _aviso = `${texto} ${hechos} of ${total}…`;
          if (hechos % 10 === 0) pintar();
        }
      };
      await Promise.all([uno(), uno(), uno(), uno()]);
      _aviso = '';
      guardado();
    });
  }
  function aceptarTodo() {
    const t = master().map(r => {
      const { sug } = sugDe(r);
      return Object.keys(sug).length ? () => A().usar(r, sug) : null;
    }).filter(Boolean);
    return variasFilas(t, 'Accepting');
  }
  async function leerNombres(lista) {
    const sep = A().separar(lista, master());
    _anadir = Object.assign(_anadir || {}, { res: { total: lista.length, nuevos: sep.nuevos, yaEstan: sep.yaEstan } });
    pintar();
  }
  function anadirNombres() {
    const res = _anadir && _anadir.res;
    if (!res || !res.nuevos.length) return _cola;
    return enFila(async () => {
      const filas = res.nuevos.map(x => A().fila(x, null));
      const r = await A().anadir(filas);
      const R = window.BarStockInventoryRealtime;
      if (R && R.recargar) await R.recargar();
      _anadir = null;
      _aviso = `Added ${r.anadidos} product${r.anadidos === 1 ? '' : 's'}`;
      guardado();
    });
  }

  function engancharPaso2() {
    const ta = _el.querySelector('#altNombres');
    if (ta) ta.oninput = () => {
      _anadir = Object.assign(_anadir || {}, { texto: ta.value });
      const sep = A().separar(A().dePegado(ta.value), master());
      _anadir.res = { total: sep.nuevos.length + sep.yaEstan.length, nuevos: sep.nuevos, yaEstan: sep.yaEstan };
      // Sólo el pie de la caja: repintar todo movería el cursor del texto.
      const pie = _el.querySelector('.alt-add-pie span');
      const b = _el.querySelector('[data-alt="anadir"]');
      if (pie) pie.innerHTML = `${_anadir.res.total} names · <b>${sep.nuevos.length} new</b>${sep.yaEstan.length ? ` · ${sep.yaEstan.length} already here` : ''}`;
      if (b) { b.disabled = !sep.nuevos.length; b.textContent = `Add ${sep.nuevos.length} products`; }
    };
    const fi = _el.querySelector('#altArchivo');
    if (fi) fi.onchange = async () => {
      const f = fi.files && fi.files[0];
      if (!f || typeof window.parseFile !== 'function') return;
      try { const { rows } = await window.parseFile(f, false); _anadir = { texto: '' }; await leerNombres(A().deFilas(rows)); }
      catch (e) { _error = 'Could not read that file: ' + ((e && e.message) || e); pintar(); }
    };
    _el.querySelectorAll('[data-alt]').forEach(b => {
      b.onclick = () => {
        const a = b.dataset.alt;
        if (a === 'anadir') return anadirNombres();
        if (a === 'cancelar') { _anadir = null; return pintar(); }
        if (a === 'mas') { _anadir = { texto: '' }; return pintar(); }
        if (a === 'aceptar') return aceptarTodo();
        if (a === 'listos') { _verListos = !_verListos; return pintar(); }
      };
    });
    _el.querySelectorAll('[data-ensena]').forEach(b => {
      b.onclick = () => {
        const p = b.dataset.p;
        if (b.dataset.ensena === 'no') { _descartados.push(p); return pintar(); }
        const vn = b.dataset.v;
        let v = (_vend || []).find(x => x.vendor === vn);
        if (!v) { v = { vendor: vn, prefijos: [], numeros: false, dia: null, hora: '', email: '' }; (_vend = _vend || []).push(v); }
        if (!v.numeros && !v.prefijos.includes(p)) v.prefijos.push(p);
        _descartados.push(p);
        enFila(async () => { await guardarReglas(); guardado(); });
      };
    });
    const vsel = _el.querySelector('#altVendorSel');
    if (vsel) vsel.onchange = () => {
      const v = vsel.value;
      if (!v) return;
      const rows = [..._sel].map(filaDe).filter(Boolean);
      _sel = new Set();
      variasFilas(rows.map(r => () => A().guardarCampos(r, { vendor: v })), 'Setting the vendor');
    };
    // La fila en el orden en que se ve, para Enter y para pegar columnas.
    const filasVistas = () => [..._el.querySelectorAll('.alt-f[data-n]')];
    _el.querySelectorAll('.alt-f[data-n]').forEach(f => {
      const r = filaDe(f.dataset.n);
      if (!r) return;
      const ck = f.querySelector('.alt-sel');
      if (ck) ck.onchange = () => { if (ck.checked) _sel.add(r.item); else _sel.delete(r.item); pintar(); };
      const u = f.querySelector('[data-usar]');
      if (u) u.onclick = () => { const { sug } = sugDe(r); enFila(async () => { await A().usar(r, sug); guardado(); }); };
      f.querySelectorAll('[data-c]').forEach(el => {
        const c = el.dataset.c;
        el.onchange = () => guardarCampo(r, c, el.value);
        if (el.tagName !== 'INPUT') return;
        // Enter baja a la misma columna de la fila de abajo, como Excel.
        el.onkeydown = (ev) => {
          if (ev.key !== 'Enter') return;
          ev.preventDefault();
          const fs = filasVistas();
          const sig = fs[fs.indexOf(f) + 1];
          const destino = sig && sig.querySelector(`[data-c="${c}"]`);
          el.blur();
          if (destino) destino.focus();
        };
        // Pegar una columna de Excel: un valor por fila, desde ésta hacia
        // abajo.
        el.onpaste = (ev) => {
          const t = (ev.clipboardData || window.clipboardData || { getData: () => '' }).getData('text');
          if (!/\n/.test(String(t || '').trim())) return;
          ev.preventDefault();
          const vals = String(t).replace(/\r/g, '').split('\n').map(x => x.split('\t')[0].trim());
          while (vals.length && vals[vals.length - 1] === '') vals.pop();
          const fs = filasVistas();
          const desde = fs.indexOf(f);
          vals.forEach((v, k) => {
            const fila = fs[desde + k];
            const rr = fila && filaDe(fila.dataset.n);
            if (rr && v !== '') guardarCampo(rr, c, v);
          });
          _cola.then(() => pintar());
        };
      });
    });
  }


  // ── Paso 3 · quién firma y a dónde van las respuestas ──────────────
  const pareceCorreo = (s) => A().pareceCorreo(s);
  async function cargar3() {
    _s3 = { leyendo: true };
    pintar();
    try {
      const [aj, pf] = await Promise.all([window.BarStockLocationSettings.getSettings(), window.BarStockSenderProfile.getProfile()]);
      _s3 = { aj: aj || {}, pf: pf || {} };
    } catch (e) {
      _s3 = { aj: {}, pf: {} };
      _error = 'Could not read the emails: ' + ((e && e.message) || e);
    }
    pintar();
  }
  // Listo: quién firma (su nombre) y a dónde van las respuestas.
  const listo3 = () => !!(_s3 && A().correosListos(_s3.pf, _s3.aj));
  function paso3() {
    // Leyendo, también con su pie: sin él no había ni Next ni Do it later.
    const leyendo = `<p class="alz-exp">Reading…</p><div class="alz-pie"><span class="alz-est"></span>${pieBotones()}</div>`;
    if (!_s3) { setTimeout(cargar3, 0); return leyendo; }
    if (_s3.leyendo) return leyendo;
    const pf = _s3.pf, aj = _s3.aj;
    const l = corto(loc());
    const conCorreo = (_vend || []).filter(v => v.email).length;
    const campo = (grupo, k, et, ph, tipo) => {
      const v = (grupo === 'pf' ? pf : aj)[k] || '';
      const falta = (k === 'name' && !String(v).trim()) || (k === 'reply_to_email' && !pareceCorreo(v));
      return `<label class="alz-campo"><span>${et}</span><input class="alz-in${falta ? ' alz-vac' : ''}" data-g="${grupo}" data-k="${k}" type="${tipo || 'text'}" value="${esc(v)}" placeholder="${esc(ph)}"></label>`;
    };
    return `
      <p class="alz-exp">Who signs the orders that ${esc(l)} sends, and where the vendors' replies and the reports go. The same as Settings › Sender and Recipients: what you set here is already there.</p>
      <div class="alz-bloque">
        <h3>Signed by</h3>
        <div class="alz-campos">
          ${campo('pf', 'name', 'Name', 'Who places the orders')}
          ${campo('pf', 'title', 'Title', 'Bar manager')}
          ${campo('pf', 'email', 'Email', 'name@…', 'email')}
          ${campo('pf', 'phone', 'Phone', '(555) 555-5555', 'tel')}
        </div>
      </div>
      <div class="alz-bloque">
        <h3>Emails</h3>
        <div class="alz-campos">
          ${campo('aj', 'reply_to_email', 'Replies go to', 'the vendors answer here', 'email')}
          ${campo('aj', 'morning_recipients', 'Morning email also to', 'gm@…, bar@… (optional)')}
        </div>
        <p class="alz-nota">Each vendor's own email is in step 1: ${conCorreo} of ${(_vend || []).length} have one. <button type="button" class="alz-link" data-ir="uno">Edit in step 1</button></p>
      </div>
      <div class="alz-pie"><span class="alz-est">${listo3() ? 'Ready' : `<em>${[!String(pf.name || '').trim() ? 'who signs' : '', !pareceCorreo(aj.reply_to_email) ? 'where replies go' : ''].filter(Boolean).join(' and ')} missing</em>`}</span>${pieBotones()}</div>`;
  }
  // Guardar el remitente y los correos: alta.cambiarCorreo, el mismo del
  // teléfono (los cuatro campos del remitente; los ajustes con TODO lo que
  // ya tenía la locación). Un correo mal escrito no se guarda y se dice.
  function guardar3(g, k, valor) {
    let guardar;
    try { guardar = A().cambiarCorreo(_s3, g, k, valor); }
    catch (e) { _error = String((e && e.message) || e); pintar(); return _cola; }
    return enFila(async () => { await guardar(); guardado(); });
  }
  function engancharPaso3() {
    _el.querySelectorAll('input[data-g]').forEach(inp => {
      inp.onchange = () => guardar3(inp.dataset.g, inp.dataset.k, inp.value);
      inp.onkeydown = (ev) => { if (ev.key === 'Enter') inp.blur(); };
    });
  }


  // ── Paso 4 · las zonas (opcional) ──────────────────────────────────
  // La lista de zones.js, la misma de Settings › Zones: dónde están las
  // botellas, para contar zona por zona y para "¿dónde hay?". Sin zonas el
  // conteo va como siempre, por eso es opcional. Se guarda la lista entera
  // con guardarLista (limpia vacíos y repetidos) a cada cambio.
  async function cargar4() {
    _s4 = { leyendo: true };
    const Zs = window.BarStockZones;
    try {
      const zonas = Zs ? (await Zs.cargar(true)).slice() : [];
      _s4 = { zonas, def: Zs ? Zs.porDefecto() : '', otras: [] };
    } catch (e) {
      _s4 = { zonas: [], def: '', otras: [] };
      _error = 'Could not read the zones: ' + ((e && e.message) || e);
    }
    pintar();
    // Las de las otras locaciones, para añadirlas con un toque.
    try {
      const c = window.BARSTOCK_CONFIG || {};
      const r = await fetch(`${c.SUPABASE_URL}/rest/v1/locations?account_id=eq.${encodeURIComponent(c.ACCOUNT_ID || 'wjm-hospitality')}&select=name,zones`,
        { headers: { apikey: c.SUPABASE_KEY, Authorization: `Bearer ${c.SUPABASE_KEY}` } });
      if (r.ok) {
        const filas = await r.json();
        const otras = [];
        (Array.isArray(filas) ? filas : []).filter(f => f.name !== loc()).forEach(f => (Array.isArray(f.zones) ? f.zones : []).forEach(z => {
          const t = String(z || '').trim();
          if (t && !otras.some(x => x.toLowerCase() === t.toLowerCase())) otras.push(t);
        }));
        if (_s4 && !_s4.leyendo) { _s4.otras = otras; pintar(); }
      }
    } catch (e) { /* sin sugerencias: se escriben a mano */ }
  }
  function paso4() {
    const leyendo = `<p class="alz-exp">Reading…</p><div class="alz-pie"><span class="alz-est"></span>${pieBotones()}</div>`;
    if (!_s4) { setTimeout(cargar4, 0); return leyendo; }
    if (_s4.leyendo) return leyendo;
    const l = corto(loc());
    const z = _s4.zonas;
    const otras = (_s4.otras || []).filter(o => !z.some(x => x.toLowerCase() === o.toLowerCase()));
    return `
      <p class="alz-exp">Where the bottles are at ${esc(l)}: the bar, the back bar, a closet… The count then goes zone by zone, and "Do we have" says where each bottle was counted. Optional: without zones the count works as always. The same list as Settings › Zones.</p>
      <div class="alz-bloque">
        <h3>Zones</h3>
        <div class="alz-zonas">
          ${z.length ? z.map((n, i) => `
            <span class="alz-zona${n === _s4.def ? ' def' : ''}" data-z="${i}">
              <button type="button" class="alz-zdef" data-zdef="${i}" title="${n === _s4.def ? 'Every count starts here' : 'Start every count here'}">${n === _s4.def ? '★' : '☆'}</button>
              <b>${esc(n)}</b>
              <button type="button" class="alz-zx" data-zx="${i}" title="Remove">✕</button>
            </span>`).join('') : '<span class="alz-nota">No zones yet.</span>'}
        </div>
        <div class="alz-add">
          ${otras.map(o => `<button type="button" class="alz-chip" data-zadd="${esc(o)}">+ ${esc(o)}</button>`).join('')}
          <span class="alz-nuevo"><input class="alz-in" id="alzZona" placeholder="New zone" aria-label="New zone name"><button type="button" class="alz-chip" data-zadd-nueva>+ Add</button></span>
          ${otras.length ? '<small>From your other locations.</small>' : ''}
        </div>
        ${z.length ? '<p class="alz-nota">★ is where every new count starts.</p>' : ''}
      </div>
      <div class="alz-pie"><span class="alz-est">${z.length ? `${z.length} zone${z.length === 1 ? '' : 's'}` : 'Optional · you can skip it'}</span>${pieBotones()}</div>`;
  }
  function guardar4(zonas, def) {
    _s4.zonas = zonas;
    _s4.def = zonas.includes(def) ? def : (zonas[0] || '');
    pintar();
    return enFila(async () => {
      const limpias = await window.BarStockZones.guardarLista(zonas, _s4.def);
      _s4.zonas = limpias.slice();
      _s4.def = window.BarStockZones.porDefecto();
      guardado();
    });
  }
  function engancharPaso4() {
    if (!_s4 || _s4.leyendo) return;
    const add = (n) => {
      const t = String(n || '').trim();
      if (!t || _s4.zonas.some(x => x.toLowerCase() === t.toLowerCase())) return;
      guardar4(_s4.zonas.concat([t]), _s4.def);
    };
    _el.querySelectorAll('[data-zadd]').forEach(b => { b.onclick = () => add(b.dataset.zadd); });
    const inp = _el.querySelector('#alzZona');
    const nueva = () => { if (inp && inp.value.trim()) { const v = inp.value; inp.value = ''; add(v); } };
    const bn = _el.querySelector('[data-zadd-nueva]');
    if (bn) bn.onclick = nueva;
    if (inp) inp.onkeydown = (ev) => { if (ev.key === 'Enter') nueva(); };
    _el.querySelectorAll('[data-zx]').forEach(b => { b.onclick = () => { const i = Number(b.dataset.zx); guardar4(_s4.zonas.filter((_, k) => k !== i), _s4.def); }; });
    _el.querySelectorAll('[data-zdef]').forEach(b => { b.onclick = () => guardar4(_s4.zonas.slice(), _s4.zonas[Number(b.dataset.zdef)]); });
  }


  // ── Paso 5 · las conexiones ────────────────────────────────────────
  // Dice cómo está cada una. Toast se conecta AQUÍ; las demás, donde se
  // conectan:
  //   · Toast: la locación tiene su restaurante en
  //     locations.toast_restaurant_guid. Se ponía a mano en Supabase hasta
  //     que Axel preguntó si no debía ser más fácil (2026-12-02, lámina A):
  //     sin él, la lista de restaurantes que abre el login, el que se
  //     llama como la locación propuesto, y Connect lo guarda por el
  //     SERVIDOR (lib/toast.js, `vincular`); después la historia de ventas.
  //   · MarginEdge: el restaurante elegido (location_settings.
  //     marginedge_unit_id, integraciones.cargarUnidad). Desde el
  //     2026-12-02 (lámina "Setup · the welcome, MarginEdge and the master
  //     file", 2) se elige AQUÍ como Toast: la lista que ve la clave, el
  //     propuesto, "In use · Crown", y Connect por el servidor
  //     (alta.meConectar → `vincular` de api/marginedge.js) seguido del
  //     catálogo, las facturas y lo obvio emparejado, con su avance.
  //   · TripleSeat: el id de la locación (bar-packages.locacionDe) y si
  //     tiene su hoja de paquetes de bar y su consumo medido.
  // No bloquea: Toast puede tardar días y la app funciona sin él.
  async function cargar5() {
    // La historia que se está cargando sigue a la vista si se vuelve a leer.
    const hist = _s5 && _s5.hist;
    _s5 = { leyendo: true };
    _s5 = await A().conexiones();
    if (hist) _s5.hist = hist;
    pintar();
    if (_s5.toast === 'no') cargarRest();
    if (_s5.me === 'no' && !(_meAv && _meAv.corriendo)) cargarMe();
  }
  // MarginEdge sin restaurante: los que ve la clave.
  async function cargarMe() {
    const s = _s5;
    s.meRest = { leyendo: true };
    pintar();
    try { s.meRest = { lista: await A().meRestaurantes() }; }
    catch (e) { s.meRest = { error: String((e && e.message) || e) }; }
    if (_s5 === s) pintar();
  }
  // El avance de conectar MarginEdge vive fuera de _s5 (cargar5 lo
  // rehace), como la historia de Toast: cerrar el asistente no lo corta.
  let _meAv = null;
  function conectarMe(unit, nombre) {
    const s = _s5;
    s.meError = ''; s.meConectando = unit; s.meNombre = nombre;
    _meAv = { corriendo: true, fase: 0, detalle: {}, pasos: [] };
    pintar();
    A().meConectar(unit, nombre, (e) => { if (e) _meAv = Object.assign({}, e, { corriendo: !!e.corriendo }); if (_s5 === s) pintar(); })
      .then(e => {
        if (e) _meAv = Object.assign({}, e, { corriendo: false });
        s.me = 'si'; s.meNombre = nombre; s.meRest = null;
      })
      .catch(e => { _meAv = null; s.meError = String((e && e.message) || e); })
      .then(() => { s.meConectando = null; if (_s5 === s) pintar(); });
  }
  function meHtml(s) {
    const av = _meAv;
    if (av && (av.corriendo || av.error || av.hecho)) {
      const pasos = av.pasos && av.pasos.length ? av.pasos : ['Restaurant found', 'Copying the catalog', 'Invoices of this cycle', 'Matching what is obvious'];
      const ids = ['unit', 'cat', 'inv', 'match'];
      return pasos.map((t, i) => {
        const hecho = av.hecho || i < av.fase, aqui = !av.hecho && i === av.fase;
        return `<p class="alz-mep${hecho ? ' hecho' : aqui ? ' run' : ''}"><i>${aqui && av.error ? '!' : hecho ? '✓' : i + 1}</i><span><b>${esc(t)}</b>${(av.detalle || {})[ids[i]] ? ' · ' + esc(av.detalle[ids[i]]) : ''}</span></p>`;
      }).join('') +
        (av.corriendo ? '<p class="alz-nota">You can keep going: it goes on while the app is open.</p>' : '') +
        (av.error ? `<p class="alz-aviso">${esc(av.error)}</p>` : '') +
        (av.hecho && av.hecho.dudosos ? `<p class="alz-nota">${av.hecho.dudosos} products need your eye: <button type="button" class="alz-link" data-ajustes="meMatch">Match products</button></p>` : '');
    }
    if (s.me !== 'no') return '';
    const r = s.meRest;
    const err = s.meError ? `<p class="alz-aviso">${esc(s.meError)}</p>` : '';
    if (!r || r.leyendo) return err + '<p class="alz-nota">Asking MarginEdge which restaurants this key sees…</p>';
    if (r.error) return err + `<p class="alz-aviso">Could not ask MarginEdge: ${esc(r.error)}</p>`;
    if (!r.lista.length) return err + '<p class="alz-nota">This MarginEdge key sees no restaurants.</p>';
    return err + r.lista.map(x => {
      const lado = x.enUso ? `<span class="alz-tl-q">In use · ${esc(corto(x.enUso))}</span>`
        : `<button type="button" class="alz-b${x.propuesto ? ' alz-b1' : ''}" data-t5m="${esc(x.id)}" data-t5n="${esc(x.nombre)}"${s.meConectando ? ' disabled' : ''}>${s.meConectando === x.id ? 'Connecting…' : x.propuesto ? 'Connect' : 'Use'}</button>`;
      return `<div class="alz-tl${x.propuesto ? ' sug' : ''}"><span><b>${esc(x.nombre)}</b>${x.propuesto ? ' <span class="alz-gr">· looks like this location</span>' : ''}</span>${lado}</div>`;
    }).join('');
  }
  // Sin restaurante: qué restaurantes abre el login (lámina A).
  async function cargarRest() {
    const s = _s5;
    s.rest = { leyendo: true };
    pintar();
    try { s.rest = { lista: await A().toastRestaurantes() }; }
    catch (e) { s.rest = { error: String((e && e.message) || e) }; }
    if (_s5 === s) pintar();
  }
  function conectar(guid) {
    const s = _s5;
    s.conectando = guid;
    pintar();
    return enFila(async () => {
      try {
        const r = await A().toastVincular(guid);
        s.toast = 'si'; s.toastNombre = r.nombre || ''; s.toastDias = 0; s.rest = null; s.pegar = false;
        _error = '';
        historia();
      } finally { s.conectando = null; pintar(); }
    });
  }
  // La historia corre sola mientras la app está abierta: el asistente se
  // puede cerrar o seguir al paso siguiente. Su avance vive en _s5.hist.
  function historia() {
    const s = _s5;
    if (s.hist && s.hist.corriendo) return;
    s.hist = { n: 0, total: 90, corriendo: true };
    pintar();
    A().toastHistoria({ dias: 90, alAvance: (n, total) => { s.hist.n = n; s.hist.total = total; if (_s5 === s) pintar(); } })
      .then(r => { s.hist.corriendo = false; s.toastDias = r.cargados; })
      .catch(e => { s.hist.corriendo = false; s.hist.error = String((e && e.message) || e); })
      .then(() => { if (_s5 === s) pintar(); });
  }
  function irAjustes(panel) {
    cerrar();
    if (typeof window.openSettingsModal === 'function') window.openSettingsModal();
    if (typeof window.showSettingsPanel === 'function') window.showSettingsPanel(panel);
  }
  function paso5() {
    const leyendo = `<p class="alz-exp">Reading…</p><div class="alz-pie"><span class="alz-est"></span>${pieBotones()}</div>`;
    if (!_s5) { setTimeout(cargar5, 0); return leyendo; }
    if (_s5.leyendo) return leyendo;
    const s = _s5;
    const l = corto(loc());
    const fila = (nombre, estado, texto, boton, debajo) => `
      <div class="alz-con">
        <b>${nombre}</b>
        <span class="alz-est-${estado}">${estado === 'si' ? '● Connected' : estado === 'no' ? '○ Not connected' : estado === 'medio' ? '◐ Needs its sheet' : estado === 'na' ? '— Not used here' : '! Could not read'}</span>
        <p>${texto}</p>
        ${boton || ''}
        ${debajo ? `<div class="alz-con-deb">${debajo}</div>` : ''}
      </div>`;
    const toast = s.toast === 'si'
      ? fila('Toast', 'si', `${s.toastNombre ? `Linked to <b>${esc(s.toastNombre)}</b>` : `${esc(l)}'s restaurant is linked`}: sales turn into bottles, Live and "runs out".`,
          !s.hist && s.toastDias === 0 ? '<button type="button" class="alz-b alz-b1" data-t5="historia">Load 90 days of sales</button>' : '',
          historiaHtml(s))
      : s.toast === 'no'
        ? fila('Toast', 'no', `Pick ${esc(l)}'s restaurant: BarStock checks with Toast that this login opens it. Without it the inventory works from the counts, without Live or "runs out".`, '', restHtml(s))
        : fila('Toast', 'error', esc(s.toastError || ''));
    const meSi = s.me === 'si' || !!(_meAv && !_meAv.error);
    const me = meSi
      ? fila('MarginEdge', 'si', `Paired with <b>${esc(s.meNombre || '')}</b>: invoices, prices and what came in. Matching the rest of its products: Settings › MarginEdge.`,
          _meAv && _meAv.corriendo ? '' : '<button type="button" class="alz-b" data-ajustes="integrations">Open</button>', meHtml(s))
      : s.me === 'no'
        ? fila('MarginEdge', 'no', `Pick ${esc(l)}'s restaurant: invoices, prices and what came in.`, '', meHtml(s))
        : fila('MarginEdge', 'error', esc(s.meError || ''));
    const ts = !s.ts
      ? fila('TripleSeat', 'na', `${esc(l)} has no TripleSeat location.`)
      // Sin su hoja, "Connected" sería una afordancia que miente: lee los
      // eventos pero no reconoce ningún paquete.
      : fila('TripleSeat', s.tsHoja ? 'si' : 'medio', `Location ${esc(s.ts)}. ${s.tsHoja ? 'Its bar packages are known' : '<b>No bar packages sheet yet</b>: send it so events are recognized'}${s.tsHoja ? (s.tsMedido ? ', and what each package uses is measured.' : '; what each package uses is not measured yet.') : '.'}`);
    return `
      <p class="alz-exp">What ${esc(l)} reads from outside. None of them is needed to count; each one adds something.</p>
      <div class="alz-bloque alz-cons">${toast}${me}${ts}</div>
      <div class="alz-pie"><span class="alz-est">${[s.toast === 'si', meSi].filter(Boolean).length} of 2 connected${s.ts ? ' · TripleSeat ' + (s.tsHoja ? 'ready' : 'waiting for its sheet') : ''}</span>${pieBotones()}</div>`;
  }
  // La lista de restaurantes del login: el propuesto arriba y en azul; lo
  // que usa otra locación o el login no abre, sin botón y diciendo por qué.
  function restHtml(s) {
    const r = s.rest;
    if (!r || r.leyendo) return '<p class="alz-nota">Asking Toast which restaurants this login opens…</p>';
    const pegar = s.pegar
      ? `<div class="alz-tl alz-tl-pega"><input class="alz-in" id="altGuid" placeholder="Restaurant GUID, from Toast Web › Restaurant info" autocomplete="off"><button type="button" class="alz-b alz-b1" data-t5="pegar"${s.conectando ? ' disabled' : ''}>Connect</button></div>`
      : '<button type="button" class="alz-link" data-t5="verpegar">Not listed? Paste its GUID</button>';
    if (r.error) return `<p class="alz-aviso">Could not ask Toast: ${esc(r.error)}</p>${pegar}`;
    return (r.lista.length ? r.lista.map(x => {
      const lado = x.enUso ? `<span class="alz-tl-q">In use · ${esc(corto(x.enUso))}</span>`
        : !x.acceso ? `<span class="alz-tl-q">This login can't open it${x.status ? ' (' + esc(x.status) + ')' : ''}</span>`
        : `<button type="button" class="alz-b${x.propuesto ? ' alz-b1' : ''}" data-t5g="${esc(x.guid)}"${s.conectando ? ' disabled' : ''}>${s.conectando === x.guid ? 'Connecting…' : x.propuesto ? 'Connect' : 'Use'}</button>`;
      return `<div class="alz-tl${x.propuesto ? ' sug' : ''}"><span><b>${esc(x.nombre)}</b>${x.propuesto ? ' <span class="alz-gr">· looks like this location</span>' : ''}</span>${lado}</div>`;
    }).join('') : '<p class="alz-nota">Toast listed no restaurants for this login.</p>') + pegar;
  }
  function historiaHtml(s) {
    const h = s.hist;
    if (!h) return s.toastDias > 0 ? `<p class="alz-nota">${s.toastDias} days of sales loaded.</p>` : '';
    const pct = h.total ? Math.round(100 * h.n / h.total) : 0;
    return `<p class="alz-nota">${h.corriendo ? `Loading sales history · ${h.n} of ${h.total} days` : h.error ? '' : `Sales history loaded · ${h.n} days`}</p>
      ${h.corriendo || h.error ? `<div class="alz-barra"><i style="width:${pct}%"></i></div>` : ''}
      ${h.corriendo ? '<p class="alz-nota">You can keep going: it goes on while the app is open.</p>' : ''}
      ${h.error ? `<p class="alz-aviso">${esc(h.error)} <button type="button" class="alz-link" data-t5="historia">Try again</button></p>` : ''}`;
  }
  function engancharPaso5() {
    _el.querySelectorAll('[data-ajustes]').forEach(b => { b.onclick = () => irAjustes(b.dataset.ajustes); });
    _el.querySelectorAll('[data-t5g]').forEach(b => { b.onclick = () => conectar(b.dataset.t5g); });
    _el.querySelectorAll('[data-t5m]').forEach(b => { b.onclick = () => conectarMe(b.dataset.t5m, b.dataset.t5n || ''); });
    const t = (k) => _el.querySelector(`[data-t5="${k}"]`);
    if (t('verpegar')) t('verpegar').onclick = () => { _s5.pegar = true; pintar(); const i = _el.querySelector('#altGuid'); if (i) i.focus(); };
    const pegar = () => { const i = _el.querySelector('#altGuid'); if (i && i.value.trim()) conectar(i.value.trim()); };
    if (t('pegar')) t('pegar').onclick = pegar;
    const i = _el.querySelector('#altGuid');
    if (i) i.onkeydown = (ev) => { if (ev.key === 'Enter') pegar(); };
    if (t('historia')) t('historia').onclick = () => { _s5.hist = null; historia(); };
  }

  // ── Paso 6 · la gente (opcional) ──────────────────────────────────
  // Es People del teléfono (mobile-bartenders.js), las mismas acciones de
  // api/admin.js: el escritorio no tiene pantalla de People, así que aquí
  // va lo que hace falta para abrir una locación y nada más:
  //   · quién entra ya aquí (con su rol y si espera su PIN),
  //   · dar acceso aquí a alguien de las otras locaciones (setPerson con
  //     sus locaciones de antes MÁS ésta: locationIds las reemplaza),
  //   · añadir a alguien nuevo SIN PIN ("They set it"): el código sale
  //     una sola vez, aquí, y por correo si se da uno. Con PIN puesto por
  //     otro, cambiar roles, permisos o pausar, en People del teléfono.
  // Sin el permiso "People and roles" el servidor contesta que no, y se
  // dice tal cual. Opcional: se puede contar solo.
  async function cargar6() {
    const prev = _s6;
    _s6 = { leyendo: true };
    const s = { nuevo: (prev && prev.nuevo) || null, creado: (prev && prev.creado) || null };
    try {
      const AA = window.BarStockAdminApi;
      if (!AA) throw new Error('People is not loaded');
      const [b, l] = await Promise.all([AA.llamar('listPeople'), AA.llamar('listLocations')]);
      if (!b || !b.ok) throw new Error((b && b.error) || 'no answer');
      if (!l || !l.ok) throw new Error((l && l.error) || 'no answer');
      s.gente = b.people || [];
      s.roles = (b.roles || []).filter(r => r.key !== 'owner');
      s.locs = l.locations || [];
      const aqui = s.locs.find(x => x.name === loc());
      if (!aqui) throw new Error(loc() + ' is not in the list of locations');
      s.locId = aqui.id;
    } catch (e) { s.error = 'Could not read the people: ' + ((e && e.message) || e); }
    if (!s.nuevo && s.roles) s.nuevo = { nombre: '', correo: '', rol: (s.roles.find(r => r.key === 'bartender') || s.roles[0] || {}).key || '' };
    _s6 = s;
    pintar();
  }
  const tieneAqui = (p, id) => (p.access || []).some(a => a.locationId === id);
  function estadoPersona(p) {
    if (p.pausado) return 'Paused';
    if (p.pendiente) return p.pendiente.vencido ? 'Code expired' : 'Waiting for PIN';
    return p.lastSignIn ? 'Has signed in' : 'Never signed in';
  }
  function paso6() {
    const leyendo = `<p class="alz-exp">Reading…</p><div class="alz-pie"><span class="alz-est"></span>${pieBotones()}</div>`;
    if (!_s6) { setTimeout(cargar6, 0); return leyendo; }
    if (_s6.leyendo) return leyendo;
    const s = _s6;
    const l = corto(loc());
    const exp = `<p class="alz-exp">Who can sign in at ${esc(l)}: each person with a name, a 6-digit PIN and a role, the same at all their locations. Optional: you can count alone and add people later. Changing a role, permissions or pausing someone is in People on the phone.</p>`;
    if (s.error) return exp + `<p class="alz-err">${esc(s.error)}</p><div class="alz-pie"><span class="alz-est">Optional · you can skip it</span>${pieBotones()}</div>`;
    const rol = (k) => ((s.roles || []).find(r => r.key === k) || {}).name || (k === 'owner' ? 'Owner' : k || 'Full access');
    const aqui = s.gente.filter(p => tieneAqui(p, s.locId));
    const otras = s.gente.filter(p => !tieneAqui(p, s.locId));
    const n = s.nuevo;
    const c = s.creado;
    return exp + `
      ${c ? `<div class="alz-bloque alz-codigo">
        <h3>${esc(c.nombre)}'s code</h3>
        <b class="alz-cod6">${esc(String(c.code || '').replace(/^(\d{3})(\d{3})$/, '$1 $2'))}</b>
        <p class="alz-nota">${esc(c.nombre)} types it in the PIN boxes when signing in, then sets a PIN. It works for 24 hours and is shown only now${c.enviado ? `; it was also emailed to ${esc(c.enviado)}` : ''}.</p>
        ${c.envioError ? `<p class="alz-aviso">The email did not go out: ${esc(c.envioError)}</p>` : ''}
        <button type="button" class="alz-b" data-p6="listo">Done</button>
      </div>` : ''}
      <div class="alz-bloque">
        <h3>At ${esc(l)} · ${aqui.length}</h3>
        ${aqui.length ? aqui.map(p => `<div class="alz-per"><b>${esc(p.name || p.email)}</b><span>${esc(rol(p.role))}</span><em${p.pendiente || p.pausado ? ' class="am"' : ''}>${esc(estadoPersona(p))}</em></div>`).join('') : '<p class="alz-nota">Nobody yet.</p>'}
      </div>
      ${otras.length ? `<div class="alz-bloque">
        <h3>From your other locations</h3>
        ${otras.map(p => `<div class="alz-per"><b>${esc(p.name || p.email)}</b><span>${esc(rol(p.role))}</span><em>${esc((p.access || []).map(a => corto(a.name)).join(', '))}</em><button type="button" class="alz-chip" data-p6dar="${esc(p.id)}">+ Give access</button></div>`).join('')}
      </div>` : ''}
      <div class="alz-bloque">
        <h3>Add a person</h3>
        <div class="alz-campos">
          <label class="alz-campo">Name<input class="alz-in" id="alpNombre" value="${esc(n.nombre)}" placeholder="Drew" autocomplete="off"></label>
          <label class="alz-campo">Email · optional<input class="alz-in" id="alpCorreo" type="email" value="${esc(n.correo)}" placeholder="To send the code" autocomplete="off"></label>
        </div>
        <div class="alz-add">Role:
          <span class="alz-seg">${(s.roles || []).map(r => `<button type="button" data-p6rol="${esc(r.key)}" class="${r.key === n.rol ? 'on' : ''}">${esc(r.name)}</button>`).join('')}</span>
          <button type="button" class="alz-b alz-b1" data-p6="crear">Add to ${esc(l)}</button>
        </div>
        <p class="alz-nota">They set their own PIN with a code you get here.</p>
      </div>
      <div class="alz-pie"><span class="alz-est">${aqui.length ? `${aqui.length} ${aqui.length === 1 ? 'person' : 'people'} at ${esc(l)}` : 'Optional · you can skip it'}</span>${pieBotones()}</div>`;
  }
  function dar6(id) {
    const s = _s6, p = s.gente.find(x => x.id === id);
    if (!p) return;
    return enFila(async () => {
      const ids = (p.access || []).map(a => a.locationId).concat(s.locId);
      const r = await window.BarStockAdminApi.llamar('setPerson', { userId: p.id, locationIds: ids });
      if (!r || !r.ok) throw new Error('Not saved: ' + ((r && r.error) || 'no answer'));
      p.access = (p.access || []).concat({ locationId: s.locId, name: loc(), role: p.role });
      guardado();
    });
  }
  function crear6() {
    const s = _s6, n = s.nuevo;
    const nombre = n.nombre.trim();
    const ID = window.BarStockBartenderId;
    if (!(ID && ID.nombreValido ? ID.nombreValido(nombre) : nombre)) { _error = 'Enter a name.'; return pintar(); }
    if (!n.rol) { _error = 'Choose a role.'; return pintar(); }
    const correo = n.correo.trim();
    if (correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) { _error = 'That email doesn’t look right.'; return pintar(); }
    return enFila(async () => {
      const cuerpo = { name: nombre, role: n.rol, locationIds: [s.locId] };
      if (correo) cuerpo.email = correo;
      const r = await window.BarStockAdminApi.llamar('createPerson', cuerpo);
      if (!r || !r.ok) throw new Error('Not created: ' + ((r && r.error) || 'no answer'));
      // Creada pero sin código (un servidor sin el alta): se dice cómo
      // sacarlo, en vez de un recuadro vacío.
      s.creado = r.code ? { nombre: r.name || nombre, code: r.code, enviado: r.enviado || '', envioError: r.envioError || '' } : null;
      s.nuevo = Object.assign({}, n, { nombre: '', correo: '' });
      _error = r.code ? '' : nombre + ' was created, but no code came back. In People on the phone, open ' + nombre + ' and tap “Show code and QR again”.';
      const errAntes = _error;
      await cargar6();
      _error = errAntes;
      _guardado = errAntes ? '' : 'Saved';
      pintar();
    });
  }
  function engancharPaso6() {
    if (!_s6 || _s6.leyendo || _s6.error) return;
    const n = _s6.nuevo;
    const nom = _el.querySelector('#alpNombre'), cor = _el.querySelector('#alpCorreo');
    if (nom) { nom.oninput = () => { n.nombre = nom.value; }; nom.onkeydown = (ev) => { if (ev.key === 'Enter') crear6(); }; }
    if (cor) { cor.oninput = () => { n.correo = cor.value; }; cor.onkeydown = (ev) => { if (ev.key === 'Enter') crear6(); }; }
    _el.querySelectorAll('[data-p6rol]').forEach(b => { b.onclick = () => { n.rol = b.dataset.p6rol; pintar(); }; });
    _el.querySelectorAll('[data-p6dar]').forEach(b => { b.onclick = () => dar6(b.dataset.p6dar); });
    const cb = _el.querySelector('[data-p6="crear"]');
    if (cb) cb.onclick = () => crear6();
    const lb = _el.querySelector('[data-p6="listo"]');
    if (lb) lb.onclick = () => { _s6.creado = null; pintar(); };
  }

  // ── Paso 7 · el primer conteo ─────────────────────────────────────
  // El último: lo que cierra el asistente es un conteo CERRADO (el mismo
  // `hayConteo` que decide abrirlo), no un botón. Este paso dice cómo
  // están los productos (lo que les falta no bloquea: se arregla después
  // en Inventory) y empieza el conteo por el camino de siempre, el del
  // botón del ciclo: con el ciclo sin abrir (paso 1), empezarDeNuevo(),
  // que con todo a 0 (una locación nueva) no pregunta nada; luego el
  // escáner, como Count. Sin ese paso 1, Count avisaba "Counting now
  // mixes this week with last week's numbers", que en una locación sin
  // semana anterior no es verdad.
  function paso7() {
    const l = corto(loc());
    const m = master();
    const listos = m.filter(f => !A().faltan(f).length).length;
    const contando = A().contando();
    const resumen = !m.length ? 'No products yet'
      : `${m.length} products · ${listos} ready${m.length - listos ? ` · ${m.length - listos} missing something` : ''}`;
    return `
      <p class="alz-exp">The first count is what ${esc(l)} has on the shelf: every number after it starts from there. It is done like any count, zone by zone, scanning or by name, here or on the phone. Pars start empty: Pour·IQ proposes them once there are a few counts. Setup ends when this count is closed.</p>
      <div class="alz-bloque">
        <h3>Products</h3>
        <p class="alz-prod"><b>${esc(resumen)}</b>${m.length - listos ? ' <button type="button" class="alz-link" data-ir="dos">Fix in step 2</button>' : ''}</p>
        ${m.length && m.length - listos ? '<p class="alz-nota">What is missing does not stop the count: a product without a price or vendor is counted the same, and you can fill it in later in Inventory.</p>' : ''}
        ${!m.length ? '<p class="alz-nota">Add the products in step 2 first: the count goes product by product.</p>' : ''}
      </div>
      <div class="alz-pie"><span class="alz-est">${contando ? 'A count is open' : 'Last step'}</span>${pieBotones()}
        <button type="button" class="alz-b alz-b1" data-p7="contar"${m.length ? '' : ' disabled'}>${contando ? 'Continue the count' : 'Start the first count'}</button></div>`;
  }
  async function contar7() {
    cerrar();
    try { await A().empezarConteo(); } catch (e) {
      // Sin ciclo no se cuenta a ciegas: vuelve el asistente con lo que pasó.
      abrir(7);
      _error = 'Could not start the cycle: ' + ((e && e.message) || e);
      return pintar();
    }
  }
  function engancharPaso7() {
    const b = _el.querySelector('[data-p7="contar"]');
    if (b) b.onclick = () => contar7();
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
  function pieBotones() {
    const sig = PASOS[_paso];
    return `${_paso > 1 ? '<button type="button" class="alz-b" data-ir="atras">‹ Back</button>' : ''}
      <button type="button" class="alz-b" data-ir="luego">Do it later</button>
      ${sig ? `<button type="button" class="alz-b alz-b1" data-ir="sig">Next: ${esc(sig.t)} ›</button>` : ''}`;
  }
  // ── La bienvenida ───────────────────────────────────────────────────
  // La misma del teléfono (el texto es de alta-locacion: QUE_HACE,
  // BLOQUES, A_MANO), en la ventana del asistente: sale cada vez que
  // Setup se abre solo mientras la locación no tiene productos ni reglas de
  // códigos (alta.empezado), y desde "What is Setup?". El botón es subir el master, con la misma lectura del paso 2.
  function bienvenida() {
    const b = _bienv, A_ = A(), r = b.res;
    const logo = document.getElementById('headerLogo');
    const cab = `<div class="alb-cab"><div class="alb-logo brand-logo-type">${logo ? logo.innerHTML : 'BarStock'}</div>
      <h2>Let's set up ${esc(corto(loc()))}</h2><p class="alz-exp">About 20 minutes · it saves as you go</p></div>`;
    const err = b.error ? `<p class="alz-err">${esc(b.error)}</p>` : '';
    const archivo = '<input type="file" id="albArchivo" accept=".xlsx,.xls,.csv" hidden>';
    if (r) return `${cab}
      <div class="alz-bloque alb-res"><b>${esc(r.archivo)}</b>
        <div class="alb-n"><span>Products</span><b>${r.total}</b><span>With a code</span><b>${r.conCodigo}</b><span>Vendor from the code</span><b>${r.conVendor}</b><span>Already here</span><b>${r.yaEstan}</b></div>
        <p class="alz-nota">On hand and par start at 0. Then step 2 fills price, category and bottle, with suggestions from your other locations.</p></div>
      ${err}${archivo}
      <div class="alz-pie"><span class="alz-est"></span>
        <button type="button" class="alz-b" data-alb="otro">Choose another file</button>
        <button type="button" class="alz-b alz-b1" data-alb="${r.nuevos.length ? 'anadir' : 'sin'}"${b.anadiendo ? ' disabled' : ''}>${b.anadiendo ? 'Adding…' : r.nuevos.length ? `Add ${r.nuevos.length} products` : 'Nothing new · Start'}</button></div>`;
    return `${cab}
      <div class="alb-k">WHAT BARSTOCK DOES FOR YOU</div>
      <div class="alz-bloque alb-que">${A_.QUE_HACE.map(x => `<p><i class="ti ${x.ico}" aria-hidden="true"></i><span><b>${esc(x.t)}</b> ${esc(x.d)}</span></p>`).join('')}</div>
      <div class="alb-k">THEN</div>
      <div class="alb-bl">${A_.BLOQUES.map(x => `<span><b>${esc(x.t)}</b>${esc(x.d)}</span>`).join('')}</div>
      <div class="alb-k">HAVE AT HAND</div><p class="alz-exp">${esc(A_.A_MANO)}</p>
      ${err}${archivo}
      <div class="alz-pie"><span class="alz-est"></span>
        <button type="button" class="alz-b" data-alb="sin">${b.desdePasos ? 'Back to Setup' : 'Start without it'}</button>
        <button type="button" class="alz-b alz-b1" data-alb="subir"${b.leyendo ? ' disabled' : ''}>${b.leyendo ? 'Reading the file…' : '<i class="ti ti-upload" aria-hidden="true"></i> Upload the master file'}</button></div>`;
  }
  function engancharBienvenida() {
    const archivo = _el.querySelector('#albArchivo');
    _el.querySelectorAll('[data-alb]').forEach(btn => {
      btn.onclick = () => {
        const k = btn.dataset.alb, b = _bienv;
        if (k === 'subir' || k === 'otro') { if (archivo) archivo.click(); return; }
        if (k === 'sin') { _bienv = null; return pintar(); }
        if (k === 'anadir') {
          b.anadiendo = true; b.error = '';
          pintar();
          A().anadirMaster(b.res).then(r => {
            if (_bienv !== b) return;
            _bienv = null;
            _aviso = `Added ${r.anadidos} product${r.anadidos === 1 ? '' : 's'}`;
            ir(2);
          }).catch(e => { b.anadiendo = false; b.error = String((e && e.message) || e); if (_bienv === b) pintar(); });
        }
      };
    });
    if (archivo) archivo.onchange = () => {
      const f = archivo.files && archivo.files[0];
      if (!f) return;
      const b = _bienv;
      b.leyendo = true; b.error = '';
      pintar();
      A().leerMaster(f).then(res => { b.res = res; }).catch(e => { b.error = String((e && e.message) || e); })
        .then(() => { b.leyendo = false; if (_bienv === b) pintar(); });
    };
  }

  function pintar() {
    if (!_el) return;
    if (_bienv) {
      _el.innerHTML = `<div class="alz-caja alb">${bienvenida()}</div>`;
      return engancharBienvenida();
    }
    const p = PASOS[_paso - 1];
    // Lo que se está escribiendo no se pierde al repintar: se guarda el
    // foco y el cursor y se devuelven.
    const act = document.activeElement && _el.contains(document.activeElement) ? document.activeElement : null;
    const foco = act && act.closest('.alz-v') ? { i: act.closest('.alz-v').dataset.i, c: act.dataset.c, pos: act.selectionStart }
      : act && act.closest('.alt-f[data-n]') && act.dataset.c ? { n: act.closest('.alt-f').dataset.n, c: act.dataset.c, pos: act.selectionStart }
      : act && act.dataset.g ? { g: act.dataset.g, k: act.dataset.k, pos: act.selectionStart }
      : act && (act.id === 'alzNuevo' || act.id === 'altNombres' || act.id === 'alzZona' || act.id === 'alpNombre' || act.id === 'alpCorreo' || act.id === 'altGuid') ? { id: act.id, v: act.value } : null;
    _el.innerHTML = `
      <div class="alz-caja">
        ${barra()}
        <div class="alz-k">STEP ${_paso} OF 7 · ${esc(p.t.toUpperCase())}${p.opcional ? ' · OPTIONAL' : ''}<button type="button" class="alz-link alb-que-es" data-ir="bienvenida">What is Setup?</button></div>
        <h2>${esc(p.h(corto(loc())))}</h2>
        ${_error ? `<p class="alz-err">${esc(_error)}</p>` : _guardado ? `<p class="alz-ok">${esc(_guardado)}</p>` : ''}
        ${_paso === 1 ? paso1() : _paso === 2 ? paso2() : _paso === 3 ? paso3() : _paso === 4 ? paso4() : _paso === 5 ? paso5() : _paso === 6 ? paso6() : paso7()}
      </div>`;
    if (foco) {
      const el = foco.id ? _el.querySelector('#' + foco.id)
        : foco.g ? _el.querySelector(`input[data-g="${foco.g}"][data-k="${foco.k}"]`)
        : foco.n != null ? [..._el.querySelectorAll('.alt-f[data-n]')].find(f => f.dataset.n === foco.n)?.querySelector(`[data-c="${foco.c}"]`)
        : _el.querySelector(`.alz-v[data-i="${foco.i}"] [data-c="${foco.c}"]`);
      if (el) { el.focus(); if (foco.v != null) el.value = foco.v; if (foco.pos != null && el.setSelectionRange) try { el.setSelectionRange(foco.pos, foco.pos); } catch (e) { /* un select no tiene cursor */ } }
    }
    enganchar();
  }

  function enganchar() {
    _el.querySelectorAll('[data-ir]').forEach(b => {
      b.onclick = () => {
        if (b.dataset.ir === 'luego') return cerrar();
        if (b.dataset.ir === 'bienvenida') { _bienv = { desdePasos: true }; return pintar(); }
        if (b.dataset.ir === 'uno') return ir(1);
        if (b.dataset.ir === 'dos') return ir(2);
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
    if (_paso === 2) engancharPaso2();
    if (_paso === 3) engancharPaso3();
    if (_paso === 4) engancharPaso4();
    if (_paso === 5) engancharPaso5();
    if (_paso === 6) engancharPaso6();
    if (_paso === 7) engancharPaso7();
    _el.querySelectorAll('[data-add]').forEach(b => { b.onclick = () => anadir(b.dataset.add); });
    const nuevo = _el.querySelector('#alzNuevo');
    const anadeNuevo = () => { if (nuevo && nuevo.value.trim()) { const n = nuevo.value; nuevo.value = ''; anadir(n); } };
    const bn = _el.querySelector('[data-add-nuevo]');
    if (bn) bn.onclick = anadeNuevo;
    if (nuevo) nuevo.onkeydown = (ev) => { if (ev.key === 'Enter') anadeNuevo(); };
  }

  function ir(n) {
    _paso = Math.max(1, Math.min(7, n));
    if (_paso === 2) { _orden = null; _sel = new Set(); _aviso = ''; }
    if (_paso === 3) _s3 = null;
    if (_paso === 4) _s4 = null;
    if (_paso === 5) _s5 = null;
    if (_paso === 6) _s6 = null;
    _guardado = '';
    A().guardarPaso(loc(), _paso);
    pintar();
  }

  // ── Abrir y cerrar ────────────────────────────────────────────────
  // opc.bienvenida: empieza por ella (arrancar lo decide con
  // alta.empezado: se abre sola y el alta no se ha empezado).
  function abrir(n, opc) {
    if (!A() || !puede()) return false;
    _paso = n || A().pasoGuardado(loc());
    if (opc && opc.bienvenida) _bienv = {};
    _orden = null;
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
    _bienv = null;
    _el.remove();
    _el = null;
    document.body.classList.remove('alz-abierto');
    // El paso 2 guarda sin repintar Inventory (guardarCampos): al cerrar,
    // una vez.
    if (typeof window.render === 'function') try { window.render(); } catch (e) { /* sin Inventory */ }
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
  // Sólo en el escritorio: desk-shell pone .dk también en el teléfono (su
  // hoja actúa por encima de 640 px, el ANCHO de mobile-shell), y en el
  // teléfono el asistente aún no está pensado.
  const escritorio = () => !window.matchMedia || window.matchMedia('(min-width: 641px)').matches;
  async function comprobarFin() {
    if (!document.getElementById('dkAltaNav')) return;
    let hay = false;
    try { hay = await A().hayConteo(); } catch (e) { return; }
    if (!hay) return;
    const b = document.getElementById('dkAltaNav');
    if (b) b.remove();
    cerrar();
  }
  async function arrancar() {
    if (!document.body.classList.contains('dk') || !escritorio() || !A() || !puede()) return _decidir(false);
    let hay;
    try { hay = await A().hayConteo(); } catch (e) { console.warn('[alta]', e); return _decidir(false); }
    if (hay) return _decidir(false);
    ponerSetup();
    // Cerrar el primer conteo termina el alta: se cambia el inventario
    // (inventoryUpdated) y, con un conteo cerrado, "Setup" se va sin
    // esperar a recargar.
    if (window.BarStockEvents && window.BarStockEvents.on) window.BarStockEvents.on('inventoryUpdated', comprobarFin);
    // Sin productos ni reglas de códigos, con la bienvenida. Si no se puede
    // saber, sin ella: no se enseña a ciegas.
    let empezado = true;
    try { empezado = await A().empezado(); } catch (e) { console.warn('[alta]', e); }
    _decidir(abrir(null, { bienvenida: !empezado }));
  }
  function esperar(n) {
    // En el teléfono, de una vez: la bienvenida de siempre no tiene que
    // esperar a nadie.
    if (!escritorio()) return _decidir(false);
    // El armazón pone .dk y los permisos llegan con la sesión: se espera a
    // las dos cosas, como desk-home.
    if (!document.body.classList.contains('dk') || !(window.BARSTOCK_CONFIG || {}).LOCATION_NAME) {
      if (n < 60) setTimeout(() => esperar(n + 1), 100);
      else _decidir(false);
      return;
    }
    arrancar();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(() => esperar(0), 0));
  else setTimeout(() => esperar(0), 0);

  window.BarStockDeskAlta = { abrir, cerrar, arrancar, decidido, _estado: () => ({ paso: _paso, vendores: _vend, error: _error }), _cola: () => _cola, _comprobarFin: comprobarFin };
})();
