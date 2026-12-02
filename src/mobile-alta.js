// ── Setup en el teléfono (Axel, 2026-12-02, lámina B) ──────────────────
//
// "El teléfono revisa, la computadora escribe". El asistente del
// escritorio (desk-alta.js) tiene siete pasos; en el teléfono teclear
// códigos y precios de 200 productos no tiene sentido, y lo que se hace
// de pie en la barra sí: las zonas, la gente y el primer conteo. Así que
// es UNA pantalla con los siete pasos y cómo va cada uno:
//   · 1 Vendors, 3 Emails y 5 Connections dicen "Computer" y lo que les
//     falta. No se tocan: no son botones (una fila que se toca y no lleva
//     a ningún sitio mentiría). Axel pidió después hacerlo todo desde el
//     teléfono (lámina "every step, right there"): van pasando aquí uno
//     a uno; 2 Products ya es suyo (abajo).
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
      { n: 1, t: 'Vendors', donde: 'pc', e: err(v) || (!v.total ? { t: 'None yet', tono: 'gr' }
        : { t: `${v.listos} of ${v.total} ready`, tono: v.listos === v.total ? 'ok' : 'am' }) },
      { n: 2, t: 'Products', ir: 'productos', e: err(p) || (!p.total ? { t: 'None yet', tono: 'am' }
        : p.listos === p.total ? { t: `${p.total} ready`, tono: 'ok' }
        : { t: `${p.total} · ${p.total - p.listos} missing something`, tono: 'am' }) },
      { n: 3, t: 'Emails', donde: 'pc', e: err(c) || (c.listo ? { t: 'Ready', tono: 'ok' } : { t: 'Who signs or where replies go missing', tono: 'am' }) },
      { n: 4, t: 'Zones', opc: true, ir: 'zones', e: err(z) || (z.total ? { t: `${z.total} zone${z.total === 1 ? '' : 's'}`, tono: 'ok' } : { t: 'None yet', tono: 'gr' }) },
      { n: 5, t: 'Connections', donde: 'pc', e: err(x) || { t: `${nCon} of 2 connected${x.ts ? (x.tsHoja ? ' · TripleSeat ready' : ' · TripleSeat needs its sheet') : ''}`, tono: nCon === 2 ? 'ok' : 'am' } },
      { n: 6, t: 'People', opc: true, ir: 'bartenders', e: err(g) || { t: g.total ? `${g.total} at ${corto(loc())}` : 'Nobody yet', tono: g.total ? 'ok' : 'gr' } },
      { n: 7, t: 'First count', ir: 'contar', e: k.contando ? { t: 'A count is open', tono: 'am' } : { t: 'Not started', tono: 'gr' } }
    ];
  }

  function pintar() {
    if (!_el) return;
    if (_p) return pintarP();
    banda();
    if (!_r) { _el.innerHTML = '<div class="m-alta-car"><span class="gr">Reading…</span></div>'; return; }
    const fs = filas(_r);
    const prod = _r.productos && !_r.productos.error ? _r.productos.total : 0;
    const contando = !!(_r.conteo && _r.conteo.contando);
    _el.innerHTML = `
      <p class="m-alta-exp">Vendors, emails and connections are done on the computer, in Setup. The rest, right here.</p>
      <div class="m-alta-car">
        ${fs.map(f => {
          const cuerpo = `<span class="m-alta-tx"><b>${f.n} ${esc(f.t)}</b>${f.opc ? ' <span class="gr">optional</span>' : ''}<br><span class="${f.e.tono}">${f.e.tono === 'ma' ? '!' : f.e.tono === 'gr' ? '○' : '●'} ${esc(f.e.t)}</span></span>`;
          return f.ir
            ? `<button type="button" class="m-alta-f" data-ir="${f.ir}">${cuerpo}<i class="ti ti-chevron-right" aria-hidden="true"></i></button>`
            : `<div class="m-alta-f">${cuerpo}<span class="m-alta-pc">Computer</span></div>`;
        }).join('')}
      </div>
      ${!prod ? '<p class="m-alta-exp">The count goes product by product: add the products in step 2 first.</p>' : ''}
      <div class="m-tx-hueco"></div>
      <button type="button" id="maGo"${prod ? '' : ' disabled'}>${contando ? 'Continue the count' : 'Start the first count'}</button>`;
  }

  function banda() {
    const m = M();
    if (!m || !m.enBanda) return;
    const fs = _r ? filas(_r).filter(f => f.donde === 'pc') : [];
    m.enBanda('Setup ' + corto(loc()), _r ? `On the computer: ${fs.filter(f => f.e.tono === 'ok').length} of ${fs.length} ready` : '');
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
    if (_p) return alTocarP(ev);
    const b = ev.target.closest('[data-ir], #maGo');
    if (!b || b.disabled) return;
    const ir = b.id === 'maGo' ? 'contar' : b.dataset.ir;
    if (ir === 'contar') return contar();
    if (ir === 'productos') return abrirProductos();
    // Al panel de Settings: esta pantalla se cierra (es una pantalla de
    // encima) y vuelve con "Setup" de More.
    cerrar();
    const S = window.BarStockMobileSettings;
    if (S && S.abrirPanel) S.abrirPanel(ir);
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
    const { sug, de } = A().sugerencias(r, _p.idx);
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
        ${lb('code', 'CODE')}<input class="m-altp-in" id="mapCode" value="${esc(r.code || '')}" placeholder="Code" autocomplete="off" autocapitalize="characters">
        ${lb('vendor', 'VENDOR')}<div class="m-altp-chs">${vs.map(v => chip('data-pv', v, v, v === r.vendor)).join('')}${usa('vendor', sug.vendor)}</div>
        ${lb('value', 'PRICE')}<input class="m-altp-in" id="mapPrecio" inputmode="decimal" value="${r.value ? esc(r.value) : ''}" placeholder="$0.00" autocomplete="off"><div class="m-altp-chs">${usa('value', '$' + Number(sug.value || 0).toFixed(2))}</div>
        ${lb('category', 'CATEGORY')}<div class="m-altp-chs">${cats.map(c => chip('data-pc', c, c, c === r.category)).join('')}${usa('category', sug.category)}</div>
        ${lb('bottleSizeMl', 'BOTTLE')}<div class="m-altp-chs">${A().BOTELLAS.map(b => chip('data-pb', b[0], b[1], Number(r.bottleSizeMl) === b[0])).join('')}${usa('bottleSizeMl', A().botella(sug.bottleSizeMl))}</div>
      </div>`;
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
        <p class="m-alta-exp">Paste the names, one per line (a list copied from Excel works). Only the name is needed: code, vendor, price, category and bottle come next, one product at a time.</p>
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
        <div class="gr">${listos === m.length ? 'Code, vendor, price, category and bottle for every product.' : 'What is still missing can be finished later: the count works without a price.'}</div></div>
        ${err}
        <button type="button" class="m-alta-link" data-p="mas">+ Add more names</button>
        <div class="m-tx-hueco"></div>
        <button type="button" id="maGo" data-p="fin">Back to Setup</button>`;
      return;
    }
    const r = filaDe(cola[p.i]);
    _el.innerHTML = `
      <p class="m-alta-exp">${p.i + 1} of ${cola.length} missing something${p.idxError ? ` · <span class="am">Could not read your other locations: ${esc(p.idxError)}</span>` : ''}</p>
      ${err}
      ${tarjetaP(r)}
      <button type="button" class="m-alta-link" data-p="mas">+ Add more names</button>
      <div class="m-tx-hueco"></div>
      <button type="button" id="maGo" data-p="sig">${p.i + 1 < cola.length ? 'Next ›' : 'Done'}</button>`;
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
    const b = ev.target.closest('[data-p], [data-pv], [data-pc], [data-pb], [data-pusa]');
    if (!b || b.disabled) return;
    const cola = p.cola.filter(filaDe);
    const r = cola[p.i] ? filaDe(cola[p.i]) : null;
    const d = b.dataset;
    if (d.p === 'sig') { p.i++; pintar(); if (_el) _el.scrollTop = 0; return; }
    if (d.p === 'fin') return volverDeP();
    if (d.p === 'mas') { p.pegar = true; p.texto = ''; p.res = null; return pintar(); }
    if (d.p === 'cancelar') { p.pegar = false; return pintar(); }
    if (d.p === 'anadir') return anadirP();
    if (!r) return;
    if (d.p === 'usar') { const { sug } = A().sugerencias(r, p.idx); return enFilaP(() => A().guardarCampos(r, sug)); }
    if (d.pusa) { const { sug } = A().sugerencias(r, p.idx); return enFilaP(() => A().guardarCampos(r, { [d.pusa]: sug[d.pusa] })); }
    if (d.pv) return enFilaP(() => A().guardarUno(r, 'vendor', d.pv));
    if (d.pc) return enFilaP(() => A().guardarUno(r, 'category', d.pc));
    if (d.pb) return enFilaP(() => A().guardarUno(r, 'bottleSizeMl', d.pb));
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
    _p = null;
    if (_el) _el.remove();
    _el = null;
    if (_quitarIrse) { _quitarIrse(); _quitarIrse = null; }
    const m = M();
    if (m && m.salirBanda) m.salirBanda();
    if (m && m.sinPestana) m.sinPestana(false);
  }

  function abrir() {
    if (_el || !A() || !puede()) return false;
    const donde = document.getElementById('mScreens') || document.body;
    _el = document.createElement('div');
    _el.className = 'm-alta';
    _el.addEventListener('click', alTocar);
    _el.addEventListener('input', alEscribirP);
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
    _decidir(abrir());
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
