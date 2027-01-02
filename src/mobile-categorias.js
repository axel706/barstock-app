(() => {
  if (window.BarStockMobileCategorias) return;

  // ── Las categorías de HouStock, en el teléfono ───────────────────────
  //
  // El dato, en house-categorias.js. Aquí, lo que se toca: las pestañas de
  // arriba (las mismas en Inventory, Counts, Orders y Usage), elegir cuál se
  // cuenta, crear una, y Settings › Categories para renombrarlas, moverlas y
  // quitarlas. Las piezas son las que ya conoce: las pestañas de Inventory,
  // la hoja de "New group" y los renglones de Zones.

  const B = () => window.BarStockCategorias;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const aviso = (t) => { const T = window.BarStockToast; if (T && T.show) try { T.show(t); } catch (e) {} };
  const puede = (k) => { const P = window.BarStockGuest; return !P || !P.puede || P.puede(k); };
  const enCasa = () => { const L = window.BarStockLado; return !!L && L.actual() === 'house'; };
  const puedeEditar = () => enCasa() && !!B() && B().estado().hay && puede('editar_productos');

  // ── Las pestañas ─────────────────────────────────────────────────────
  // `num`: lo que va al lado del nombre. Con una sola no hay qué elegir.
  function botones(num) {
    const a = B().actual();
    return B().visibles().map(j => { const n = num ? num(j) : ''; return '<button type="button" class="' + (j === a ? 'on' : '') + '" data-c="' + esc(j.k) + '">' + esc(j.n) + (n || n === 0 ? ' <b>' + n + '</b>' : '') + '</button>'; }).join('');
  }
  const pestanas = (num) => (enCasa() && B() && B().visibles().length > 1 ? '<div class="m-seg" id="miSeg">' + botones(num) + '</div>' : '');
  function atar(host, alElegir) {
    const s = host.querySelector('#miSeg');
    if (!s) return;
    s.querySelectorAll('[data-c]').forEach(b => { b.onclick = () => { B().poner(b.dataset.c); if (alElegir) alElegir(); }; });
    // La elegida, a la vista aunque haya muchas.
    const on = s.querySelector('.on');
    if (on && s.scrollWidth > s.clientWidth) s.scrollLeft = on.offsetLeft - s.offsetLeft - (s.clientWidth - on.offsetWidth) / 2;
  }

  // ── Hojas ────────────────────────────────────────────────────────────
  function hoja(rotulo, dentro, clase) {
    const h = document.createElement('div');
    h.className = 'm-sheet'; h.id = 'mSheet';
    h.innerHTML = '<div class="m-sheet-bg"></div><div class="m-sheet-box ' + (clase || 'm-vend-hoja') + '" role="dialog" aria-label="' + esc(rotulo) + '"><div class="m-sheet-grip"></div><div class="m-edit-n">' + esc(rotulo) + '</div>' + dentro + '</div>';
    document.body.appendChild(h);
    const cerrar = () => h.remove();
    if (window.BarStockSheet) window.BarStockSheet.enganchar(h, cerrar);
    h.querySelector('.m-sheet-bg').onclick = cerrar;
    return { h, cerrar };
  }

  // ¿Cuál? Con una sola ni pregunta. `sub`: qué se dice de cada una.
  function elegir(titulo, js, sub, alElegir) {
    if (js.length === 1) return alElegir(js[0]);
    const { h, cerrar } = hoja(titulo, js.map(j => '<button type="button" class="m-vend-op" data-k="' + esc(j.k) + '"><span class="m-vend-n">' + esc(j.n) + '<small class="hou-sub">' + esc(sub(j)) + '</small></span><i class="ti ti-chevron-right" aria-hidden="true"></i></button>').join(''));
    h.querySelectorAll('[data-k]').forEach(b => { b.onclick = () => { cerrar(); alElegir(js.find(j => j.k === b.dataset.k)); }; });
  }

  // Crear, o renombrar la `c`. Al terminar, `listo` con la nueva.
  function nombrar(c, listo) {
    const { h, cerrar } = hoja(c ? 'Rename ' + c.name : 'New category',
      (c ? '' : '<div class="m-edit-s">It gets its own products, count and order.</div>') +
      '<div class="m-sheet-t">Name</div><div class="m-money m-money-txt"><input id="hcNombre" type="text" maxlength="' + B().LARGO + '" autocomplete="off" autocapitalize="words" placeholder="Supplies" aria-label="Category name" value="' + esc(c ? c.name : '') + '"></div>' +
      '<div class="m-nerr" id="hcErr"></div><div class="m-acts"><button type="button" class="m-act" id="hcNo">Cancel</button><button type="button" class="m-act m-act-ok" id="hcSi">' + (c ? 'Save' : 'Create it') + '</button></div>', 'm-edit');
    const q = (s) => h.querySelector(s);
    q('#hcNo').onclick = cerrar;
    q('#hcNombre').focus();
    q('#hcSi').onclick = async () => {
      const b = q('#hcSi');
      b.disabled = true; q('#hcErr').textContent = '';
      try { const j = c ? await B().renombrar(c.id, q('#hcNombre').value) : await B().agregar(q('#hcNombre').value); cerrar(); if (listo) listo(j); }
      catch (e) { b.disabled = false; q('#hcErr').textContent = String((e && e.message) || e); }
    };
  }

  // ── Settings › Categories ────────────────────────────────────────────
  // Los renglones de Zones, pero cada toque se guarda solo.
  let _err = '';
  function montar(host, cabecera, volver) {
    const pintar = () => {
      if (!host.isConnected || !host.querySelector('.hou-cats')) return;
      dibujar();
    };
    function dibujar() {
      const e = B().estado(), cs = e.cats, n = (k) => { const j = B().juegos().find(x => x.k === k), t = j.g().estado().items.length; return t + (t === 1 ? ' product' : ' products'); };
      const ico = (id, d, i, t, off) => '<button type="button" class="hou-mv" data-mv="' + esc(id) + '" data-d="' + d + '" aria-label="' + t + '"' + (off ? ' disabled' : '') + '><i class="ti ti-' + i + '" aria-hidden="true"></i></button>';
      host.innerHTML = cabecera() + (e.fallo || _err ? '<div class="m-set-err">' + esc(_err || e.fallo) + '</div>' : '') +
        '<div class="m-set-zs hou-cats"><div class="m-set-z"><span class="m-set-zn">Groceries<small class="hou-sub">' + n('groceries') + ', always first</small></span></div>' +
        cs.map((c, i) => '<div class="m-set-z"><button type="button" class="hou-nom" data-nm="' + esc(c.id) + '"><span class="m-set-zn">' + esc(c.name) + '<small class="hou-sub">' + n(c.id) + '</small></span><i class="ti ti-pencil" aria-hidden="true"></i></button>' +
          (cs.length > 1 ? ico(c.id, -1, 'chevron-up', 'Move up', !i) + ico(c.id, 1, 'chevron-down', 'Move down', i === cs.length - 1) : '') +
          '<button type="button" class="m-set-zx" data-rm="' + esc(c.id) + '">Remove</button></div>').join('') + '</div>' +
        '<button type="button" class="m-set-save hou-nueva" id="hcNueva">New category</button>' +
        '<div class="m-set-off">Removing one hides it with its products. Nothing is erased: create it again with the same name and it all comes back.</div>';
      volver();
      const hacer = async (b, fn, bien) => {
        host.querySelectorAll('.hou-cats button').forEach(x => { x.disabled = true; });
        _err = '';
        try { await fn(); if (bien) aviso(bien); } catch (x) { _err = String((x && x.message) || x); }
        pintar();
      };
      const de = (id) => cs.find(c => c.id === id);
      host.querySelector('#hcNueva').onclick = () => { _err = ''; nombrar(null, (j) => { aviso(j.n + ' created'); pintar(); }); };
      host.querySelectorAll('[data-nm]').forEach(b => { b.onclick = () => { _err = ''; nombrar(de(b.dataset.nm), pintar); }; });
      host.querySelectorAll('[data-mv]').forEach(b => { b.onclick = () => hacer(b, () => B().mover(b.dataset.mv, Number(b.dataset.d))); });
      host.querySelectorAll('[data-rm]').forEach(b => { b.onclick = () => {
        if (b.dataset.armado !== '1') {
          b.dataset.armado = '1'; b.textContent = 'Tap again';
          setTimeout(() => { if (b.isConnected && b.dataset.armado === '1') { b.dataset.armado = ''; b.textContent = 'Remove'; } }, 4000);
          return;
        }
        const c = de(b.dataset.rm);
        hacer(b, () => B().quitar(c.id), c.name + ' removed');
      }; });
    }
    _err = '';
    dibujar();
    if (montar._quitar) montar._quitar();
    montar._quitar = B().alCambiar(pintar);
    B().cargar(true);
  }

  window.BarStockMobileCategorias = { pestanas, botones, atar, elegir, nombrar, montar, puedeEditar };
})();
