(() => {
  if (window.BarStockDeskLocations) return;

  // ── Locations en el escritorio (Axel, 2026-12-02, lámina "Locations ·
  //    on the desktop", A: "es la que sigue el estilo de la aplicación") ──
  //
  // La sección de la barra lateral, chica junto a Settings y Admin, y sólo
  // para Axel o un Owner (como en el teléfono; decide /api/admin). La forma
  // de Sent y Transfers: las locaciones a la izquierda, la elegida a la
  // derecha con sus cifras y conexiones, y Archive / Delete en LA barra de
  // cristal de abajo. Active · Archived son las vistas del header, y el +
  // verde, "New location", se abre en el mismo panel derecho.
  //
  // Nada es nuevo por dentro: la lectura, cada acción, los colores, las
  // iniciales, las fechas y lo de cambiar de locación son los del teléfono
  // (BarStockMobileLocations). El "Create location" del Admin de antes ya
  // pasaba por la misma acción del servidor.
  //
  // La sección existe ANTES de que arranque desk-shell (este archivo se
  // carga antes que él), como Transfers: el armazón vigila las
  // .section-card que encuentra al montar.

  const ML = () => window.BarStockMobileLocations;
  const DH = () => window.BarStockDeskHeader;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const s = (n, uno, varios) => n + ' ' + (n === 1 ? uno : varios);

  let _sec = null, _lista = null, _sin048 = false, _error = '';
  let _vista = 'act', _sel = null, _nueva = false, _borrar = false, _ocupado = false, _creada = null;

  function abierta() { return !!(_sec && _sec.classList.contains('bs-active-section')); }
  const activas = () => (_lista || []).filter(l => !l.archivedAt);
  const archivadas = () => (_lista || []).filter(l => l.archivedAt);
  const deVista = () => (_vista === 'arch' ? archivadas() : activas());
  const elegida = () => (_nueva ? null : deVista().find(l => l.id === _sel) || null);

  async function cargar() {
    const r = await ML().leer();
    if (!r.ok) { _error = r.error; _lista = _lista || []; return; }
    _error = ''; _lista = r.locations || []; _sin048 = !!r.sin048;
  }

  // ── La columna ──
  function pintarLista() {
    const el = _sec.querySelector('#dklcLista');
    if (!el) return;
    if (_lista === null) { el.innerHTML = '<p class="dklc-nada">Loading…</p>'; return; }
    const m = ML(), ls = deVista();
    if (!_nueva && (!_sel || !ls.some(l => l.id === _sel))) _sel = ls.length ? ls[0].id : null;
    el.innerHTML = `<div class="dklc-k">${_vista === 'arch' ? 'Archived' : 'Active'} · ${ls.length}</div>` +
      (ls.length ? ls.map(l => {
        const sub = l.archivedAt ? 'Archived ' + m.cuando(l.archivedAt) + (l.archivedBy ? ' · ' + l.archivedBy : '') + ' · data kept'
          : !l.counts ? null
          : s(l.products, 'product', 'products') + ' · counted ' + m.cuando(l.lastCount) + ' · ' + s(l.people, 'person', 'people');
        return `<button type="button" class="dklc-c${!_nueva && l.id === _sel ? ' sel' : ''}${l.archivedAt ? ' arch' : ''}" data-l="${esc(l.id)}">
          <span class="dklc-ini" style="--lc:${m.tono(l.name)}">${esc(m.iniciales(l.name))}</span>
          <span class="dklc-cn"><b>${esc(l.name)}${l.name === m.aqui() ? '<i class="dklc-aqui">● Here</i>' : ''}</b>
            <small${sub ? '' : ' class="amb"'}>${sub ? esc(sub) : 'Setting up · never counted · ' + esc(s(l.products, 'product', 'products'))}</small></span></button>`;
      }).join('')
      : `<p class="dklc-nada">${_vista === 'arch' ? 'Nothing archived.' : 'No locations.'}</p>`);
  }

  // ── La elegida ──
  function pintarDetalle() {
    const el = _sec.querySelector('#dklcDet');
    if (!el) return;
    const err = _error ? `<p class="dklc-err" aria-live="polite">${esc(_error)}</p>` : '';
    if (_nueva) return pintarNueva(el, err);
    const m = ML(), l = elegida();
    if (!l) {
      el.innerHTML = err + `<div class="dklc-vacio"><span class="dklc-vacio-i"><i class="ti ti-building-store" aria-hidden="true"></i></span>
        <b>${_lista === null ? 'Loading…' : 'No location chosen'}</b><small>Opening a new restaurant? Start with New location.</small></div>`;
      return;
    }
    const nuevo = !l.counts, ts = m.tripleSeat(l.name), aqui = l.name === m.aqui();
    const chip = (n, on) => `<span class="dklc-chip${on ? ' on' : ''}">${on ? '● ' : ''}${n}</span>`;
    const cifra = (v, t, amb) => `<div><b${amb ? ' class="amb"' : ''}>${esc(v)}</b><span>${t}</span></div>`;
    const borrar = !_borrar ? '' :
      `<div class="dklc-borra"><b>Delete ${esc(l.name)} for good?</b>
        <small>Its ${esc(s(l.products, 'product', 'products'))}, zones, settings and who has access are erased. It has never been counted. This can’t be undone.</small>
        <input id="dklcConf" type="text" autocomplete="off" spellcheck="false" placeholder="Type ${esc(l.name)} to confirm"></div>`;
    const pie = l.archivedAt
      ? `<button type="button" class="dki-cr ambar" data-lc="restaurar"${_ocupado ? ' disabled' : ''}><i class="ti ti-arrow-back-up" aria-hidden="true"></i>Restore</button>
         <span class="dklc-pie-t">Archived ${esc(m.cuando(l.archivedAt))}${l.archivedBy ? ' by ' + esc(l.archivedBy) : ''}. Everything is still there.</span>`
      : _borrar
        ? `<button type="button" class="dki-cr rojo" data-lc="borrarSi" disabled>Delete ${esc(l.name)}</button>
           <button type="button" class="dki-cr" data-lc="borrarNo">Cancel</button>`
        : `<button type="button" class="dki-cr ambar" data-lc="archivar"${_ocupado || _sin048 ? ' disabled' : ''}><i class="ti ti-archive" aria-hidden="true"></i>Archive</button>
           ${nuevo ? '<button type="button" class="dki-cr rojo" data-lc="borrar"><i class="ti ti-trash" aria-hidden="true"></i>Delete</button>'
             : '<button type="button" class="dki-cr" disabled>Delete · not possible</button>'}
           <span class="dklc-pie-t">${_sin048 ? 'Archiving needs migration 048 in Supabase.' : 'Archive hides it and keeps everything · Restore brings it back'}</span>`;
    el.innerHTML = err + `<div class="dklc-cab"><span class="dklc-ini grande" style="--lc:${m.tono(l.name)}">${esc(m.iniciales(l.name))}</span>
        <div><h3>${esc(l.name)}</h3><div class="dklc-s">${aqui ? '<span class="dklc-aqui">● You are here</span>'
          : l.archivedAt ? 'Archived' : `<button type="button" class="dklc-abrir" data-lc="abrir">Open it ›</button>`}</div></div></div>
      <div class="dklc-cifras">${cifra(l.products, l.products === 1 ? 'product' : 'products')}${cifra(l.counts, l.counts === 1 ? 'closed count' : 'closed counts')}${
        cifra(nuevo ? '—' : m.cuando(l.lastCount), nuevo ? 'setting up' : 'last count', nuevo)}${cifra(l.people, l.people === 1 ? 'person' : 'people')}</div>
      <div class="dklc-k">Connections</div>
      <div class="dklc-chips">${chip('Toast', l.toast)}${chip('MarginEdge', l.marginedge)}${chip('TripleSeat', ts)}</div>
      <div class="dklc-k">Delete</div>
      <p class="dklc-nota">${nuevo ? 'Possible: it has never been counted. Its products, zones, settings and who has access are erased with it.'
        : `Not possible: it has ${esc(s(l.counts, 'closed count', 'closed counts'))}. Archive it instead: deleting would erase its inventory, counts, orders and invoices for good.`}</p>
      ${borrar}
      <div class="dklc-pie">${pie}</div>`;
  }

  // ── New location, en el panel derecho ──
  function pintarNueva(el, err) {
    if (_creada) {
      el.innerHTML = err + `<div class="dklc-cab"><span class="dklc-ini grande" style="--lc:${ML().tono(_creada.name)}">${esc(ML().iniciales(_creada.name))}</span>
          <div><h3>${esc(_creada.name)} is ready</h3><div class="dklc-s">You have access to it.</div></div></div>
        <p class="dklc-nota">Open it to set it up: vendors, products, emails and the first count. Setup opens by itself.${_creada.aviso ? ' ' + esc(_creada.aviso) : ''}</p>
        <div class="dklc-pie"><button type="button" class="dki-cr verde" data-lc="abrirNueva"><i class="ti ti-arrow-right" aria-hidden="true"></i>Open ${esc(_creada.name)} and set it up</button></div>`;
      return;
    }
    el.innerHTML = err + `<div class="dklc-cab"><span class="dklc-ini grande nueva"><i class="ti ti-plus" aria-hidden="true"></i></span>
        <div><h3>New location</h3><div class="dklc-s">You get access to it, and Setup walks you through the rest.</div></div></div>
      <div class="dklc-k">Name</div>
      <input id="dklcNom" class="dklc-in" type="text" autocomplete="off" placeholder="Jockey Tavern">
      <p class="dklc-nota">As the team calls it.</p>
      <div class="dklc-pie"><button type="button" class="dki-cr verde" data-lc="crear" disabled><i class="ti ti-plus" aria-hidden="true"></i>${_ocupado ? 'Creating…' : 'Create location'}</button></div>`;
  }

  function pintar() {
    if (!_sec || !abierta() || !ML()) return;
    pintarLista();
    pintarDetalle();
    const D = DH();
    if (D && D.refrescar) D.refrescar('locations');
  }

  async function accion(nombre, params, despues) {
    _ocupado = true; _error = ''; pintar();
    const r = await ML().llamar(nombre, params);
    _ocupado = false;
    if (!r.ok) { _error = r.error; pintar(); return; }
    if (despues) await despues(r);
  }
  async function recargar() { await cargar(); pintar(); }

  async function alClic(ev) {
    const c = ev.target.closest('[data-l]');
    if (c) { _nueva = false; _creada = null; _borrar = false; _error = ''; _sel = c.dataset.l; return pintar(); }
    const b = ev.target.closest('[data-lc]');
    if (!b || b.disabled) return;
    const k = b.dataset.lc, m = ML(), l = elegida();
    if (k === 'abrir' && l) return m.abrirLocacion(l.name);
    if (k === 'abrirNueva' && _creada) return m.abrirLocacion(_creada.name);
    if (k === 'archivar' && l) return accion('archiveLocation', { locationId: l.id }, async () => { if (!m.salirSiEsEsta(l, _lista)) await recargar(); });
    if (k === 'restaurar' && l) return accion('restoreLocation', { locationId: l.id }, async () => { _vista = 'act'; _sel = l.id; await recargar(); });
    if (k === 'borrar') { _borrar = true; pintar(); const i = _sec.querySelector('#dklcConf'); if (i) i.focus(); return; }
    if (k === 'borrarNo') { _borrar = false; return pintar(); }
    if (k === 'borrarSi' && l) {
      const conf = (_sec.querySelector('#dklcConf') || {}).value || '';
      return accion('deleteLocation', { locationId: l.id, confirm: conf.trim() }, async () => { _borrar = false; if (!m.salirSiEsEsta(l, _lista)) await recargar(); });
    }
    if (k === 'crear') {
      const name = ((_sec.querySelector('#dklcNom') || {}).value || '').trim();
      if (!name) return;
      return accion('createLocation', { name }, async (r) => { _creada = { name: r.location.name, aviso: r.aviso }; await recargar(); });
    }
  }

  // El nombre exacto, como lo pide delete_location: el botón no se
  // enciende antes. Y Create, sólo con un nombre.
  function alEscribirDentro(ev) {
    const t = ev.target;
    if (t.id === 'dklcConf') {
      const l = elegida(), si = _sec.querySelector('[data-lc="borrarSi"]');
      if (si && l) si.disabled = t.value.trim() !== l.name;
    } else if (t.id === 'dklcNom') {
      const b = _sec.querySelector('[data-lc="crear"]');
      if (b) b.disabled = _ocupado || !t.value.trim();
    }
  }
  function alTecla(ev) {
    if (ev.key !== 'Enter') return;
    const id = ev.target.id;
    const b = _sec.querySelector(id === 'dklcNom' ? '[data-lc="crear"]' : id === 'dklcConf' ? '[data-lc="borrarSi"]' : null);
    if (b && !b.disabled) b.click();
  }

  function nueva() { _nueva = true; _creada = null; _borrar = false; _error = ''; pintar(); const i = _sec && _sec.querySelector('#dklcNom'); if (i) i.focus(); }
  function salirNueva() { _nueva = false; _creada = null; _error = ''; pintar(); }

  // ── El header de sitios fijos ──
  const CAB = {
    titulo: () => (_nueva ? [{ t: 'Locations', miga: 'lc' }, 'New'] : 'Locations'),
    alTitulo() { if (_nueva) salirNueva(); if (window.scrollTo) window.scrollTo(0, 0); },
    // Sin Do we have: aquí no se busca un producto.
    busca: false,
    vistas() {
      const b = (k, t, c) => `<button type="button" data-dkc="vista" data-vista="${k}" class="${_vista === k && !_nueva ? 'on' : ''}"><span class="l">${t}</span><span class="c">${t}</span>${c ? `<em class="a">${c}</em>` : ''}</button>`;
      return `<div class="dkc-seg" role="group" aria-label="View">${b('act', 'Active', activas().length)}${b('arch', 'Archived', archivadas().length)}</div>`;
    },
    afinar() { const D = DH(); return [D.vacio(), D.vacio(), D.vacio()]; },
    acciones() { const D = DH(); return [D.vacio(), D.boton({ acc: 'nueva', icon: 'ti-plus', label: 'New location', tono: 'verde' })]; },
    extras() { return []; },
    alClic(ev, t) {
      const k = t.dataset.dkc;
      if (k === 'vista') { _vista = t.dataset.vista; _nueva = false; _creada = null; _borrar = false; _sel = null; _error = ''; return pintar(); }
      if (k === 'miga') return salirNueva();
      if (k === 'nueva') return nueva();
    },
    alEscribir() {}
  };

  // Al abrir, se lee; cada vez (alguien pudo crear o archivar en el
  // teléfono).
  function alAbrirCerrar() {
    if (!abierta()) return;
    pintar();
    recargar();
  }

  function montar() {
    if (_sec) return;
    const wrap = document.querySelector('.wrap');
    if (!wrap) return;
    _sec = document.createElement('section');
    // dk-pantalla: la forma de las secciones (desk-shell.css, el estándar).
    _sec.className = 'card section-card dk-pantalla dk-lc-sec';
    _sec.id = 'locationsSection';
    _sec.innerHTML = `<div id="dkLoc"><aside class="dklc-col" id="dklcLista" aria-label="Locations"></aside><div class="dklc-det" id="dklcDet"></div></div>`;
    wrap.appendChild(_sec);
    const raiz = _sec.querySelector('#dkLoc');
    raiz.addEventListener('click', alClic);
    raiz.addEventListener('input', alEscribirDentro);
    raiz.addEventListener('keydown', alTecla);
    new MutationObserver(alAbrirCerrar).observe(_sec, { attributes: true, attributeFilter: ['class'] });
    const D = DH();
    if (D && D.registrar) D.registrar('locations', CAB);
  }

  // Quién la ve en la barra lateral: lo mismo que Settings › Locations del
  // teléfono (sólo para enseñarla; decide el servidor).
  const puedeVer = () => !!(ML() && ML().puedeVer && ML().puedeVer());

  if (document.querySelector('.wrap')) montar();
  else document.addEventListener('DOMContentLoaded', montar);

  window.BarStockDeskLocations = { montar, abierta, nueva, puedeVer,
    _estado: () => ({ vista: _vista, sel: _sel, nueva: _nueva, lista: _lista, error: _error, creada: _creada }) };
})();
