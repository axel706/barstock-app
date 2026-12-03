(() => {
  if (window.BarStockMobileLocations) return;
  // ── Settings › Locations (Axel, 2026-12-02, lámina B) ────────────────
  //
  // "Así como tenemos opciones para editar accesos a personas, crear
  // nuevos usuarios, no tengo ninguna opción para crear o eliminar
  // locaciones". Crear existía, escondido en el Admin del escritorio, y
  // borrar no existía.
  //
  // Una tarjeta Tinta por locación (productos, último conteo, gente y sus
  // conexiones), su ficha con Archive / Delete, y "+ New location" fijo
  // donde Done. Sólo Axel o un Owner (lo decide /api/admin):
  //   · Archive no borra nada: sale del selector, de los correos y de las
  //     cargas de Toast; Restore la devuelve.
  //   · Delete sólo sin ningún conteo cerrado, escribiendo su nombre, y lo
  //     hace delete_location (migración 048) en una transacción.
  //   · Nueva: sólo el nombre; abrirla lleva al Setup (se abre solo en una
  //     locación sin conteo cerrado).
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const A = () => window.BarStockAdminApi;

  let _host = null, _cab = null, _volver = null;
  let _vista = 'lista', _lista = null, _sin048 = false, _error = '', _sel = null, _borrar = false, _ocupado = false, _creada = null;

  // El color de cada una: siempre el mismo para el mismo nombre.
  const TONOS = ['#60a5fa', '#f472b6', '#fbbf24', '#4ade80', '#a78bfa', '#38bdf8', '#fb923c'];
  function tono(n) { let h = 0; for (const c of String(n)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return TONOS[h % TONOS.length]; }
  const iniciales = (n) => String(n).replace(/^the\s+/i, '').replace(/'s\b/gi, '').split(/[\s&+']+/).filter(Boolean).slice(0, 2).map(p => p.charAt(0).toUpperCase()).join('') || '?';
  const aqui = () => (window.BARSTOCK_CONFIG || {}).LOCATION_NAME || '';

  // ── El logo de cada locación (Axel, 2026-12-02, lámina "Locations ·
  //    with their logos", A: el logo donde iban las iniciales) ──
  // Los dio Axel; viven en assets/locations/, ya preparados para la Tinta:
  // Crown venía en negro sobre negro (el texto pasó a blanco, la corona
  // sigue roja) y Will's & Bill's sobre crema (blanco y su dorado).
  // UNA regla para el teléfono y el escritorio, por el nombre: Will's &
  // Bill's se escribe también con "+". Sin logo, las iniciales de siempre.
  // Si se cambia un archivo, se sube V (el teléfono guarda las imágenes).
  // V 2 (2026-12-03): Crown y Will's & Bill's rehechos de las versiones
  // buenas que mandó Axel (Crown a 880 de ancho, W&B a los 512 de su foto:
  // estirarlo no le da detalle). Lo negro pasa a blanco y la corona y el
  // dorado llevan su color sólido, con la cobertura medida contra ese color.
  // V 3 (2026-12-03): W&B REDIBUJADO en vectores (Axel no tenía una imagen
  // de más de 512 px): ampliada 4x, el negro y el dorado calcados por
  // separado con potrace y pintado a 1200 de ancho. Las letras salen
  // nítidas; los trazos dorados más finos, un pelín más gruesos.
  const V_LOGO = '3';
  const LOGOS = [[/\bCROWN\b/i, 'crown'], [/\bWILL'?S\s*(&|\+|AND)\s*BILL'?S\b/i, 'wills-bills'], [/\bJOCKEY\b/i, 'jockey']];
  function logo(n) {
    const m = LOGOS.find(([re]) => re.test(String(n || '').replace(/[’‘]/g, "'")));
    return m ? 'assets/locations/' + m[1] + '.png?v=' + V_LOGO : null;
  }
  // La insignia de una locación: su logo o, sin él, sus iniciales en su
  // color. Cada pantalla le da sus clases.
  function insignia(n, clsLogo, clsIni) {
    const u = logo(n);
    return u ? '<span class="' + clsLogo + '" style="background-image:url(' + u + ')" role="img" aria-label="' + esc(n) + '"></span>'
      : '<span class="' + clsIni + '" style="--lc:' + tono(n) + '">' + esc(iniciales(n)) + '</span>';
  }
  const DS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function cuando(iso) {
    if (!iso) return '';
    const d = new Date(iso), dias = (Date.now() - d.getTime()) / 864e5;
    const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric' }).formatToParts(d);
    const v = (t) => (p.find(x => x.type === t) || {}).value || '';
    return dias < 6 ? v('weekday') : v('month') + ' ' + v('day');
  }
  const tripleSeat = (n) => { const B = window.BarStockBarPackages; return !!(B && B.locacionDe && B.locacionDe(n)); };

  // La lectura y cada acción, UNA vez: las usan el teléfono y la sección
  // del escritorio (desk-locations.js). Contestan siempre { ok, error }:
  // un fallo dice lo que contestó el servidor.
  async function llamar(nombre, params) {
    try {
      const r = await A().llamar(nombre, params);
      return r && r.ok ? r : { ok: false, error: (r && r.error) || 'The server did not answer.' };
    } catch (e) { return { ok: false, error: (e && e.message) || String(e) }; }
  }
  const leer = () => llamar('locationsSummary');

  async function cargar() {
    _error = '';
    const r = await leer();
    if (!r.ok) { _error = r.error; _lista = _lista || []; return; }
    _lista = r.locations || []; _sin048 = !!r.sin048;
  }

  function titulo() {
    if (_vista === 'ficha' && _sel) return _sel.name;
    if (_vista === 'nueva') return 'New location';
    return 'Locations';
  }
  function pintar() {
    const host = _host;
    if (!host || !host.isConnected) return;
    const err = _error ? '<div class="m-bt-err">' + esc(_error) + '</div>' : '';
    const cuerpo = _vista === 'ficha' ? vistaFicha(err) : _vista === 'nueva' ? vistaNueva(err) : vistaLista(err);
    host.innerHTML = (_cab ? _cab(titulo()) : '') + '<div class="m-bt m-lc">' + cuerpo + '</div>';
    if (_volver) _volver();
    const M = window.BarStockMobile;
    if (_vista !== 'lista' && M && M.alVolverBanda) M.alVolverBanda(aLista);
    enganchar(host);
  }

  function tarjeta(l) {
    const nuevo = !l.counts;
    const chip = (n, on) => '<span class="m-lc-chip' + (on ? ' on' : '') + '">' + n + '</span>';
    return '<button type="button" class="m-lc-card' + (l.archivedAt ? ' arch' : '') + '" data-l="' + esc(l.id) + '">' +
      '<span class="m-lc-ct">' + insignia(l.name, 'm-lc-logo', 'm-lc-ini') +
        '<span class="m-lc-n">' + esc(l.name) + (l.name === aqui() ? '<i class="m-lc-aqui">● Here</i>' : '') + '</span>' +
        (l.archivedAt ? '<span class="m-lc-res" data-res="' + esc(l.id) + '" role="button">Restore</span>' : '<i class="ti ti-chevron-right m-chev" aria-hidden="true"></i>') + '</span>' +
      (l.archivedAt ? '<span class="m-lc-arch">Archived ' + esc(cuando(l.archivedAt)) + (l.archivedBy ? ' · ' + esc(l.archivedBy) : '') + ' · data kept</span>' :
      '<span class="m-lc-tres">' +
        '<span><b>' + l.products + '</b>product' + (l.products === 1 ? '' : 's') + '</span>' +
        '<span><b' + (nuevo ? ' class="amb"' : '') + '>' + (nuevo ? '—' : esc(cuando(l.lastCount))) + '</b>' + (nuevo ? 'setting up' : 'last count') + '</span>' +
        '<span><b>' + l.people + '</b>' + (l.people === 1 ? 'person' : 'people') + '</span></span>' +
      '<span class="m-lc-chips">' + chip('Toast', l.toast) + chip('MarginEdge', l.marginedge) + chip('TripleSeat', tripleSeat(l.name)) + '</span>') +
    '</button>';
  }

  function vistaLista(err) {
    if (_lista === null) return '<div class="m-bt-p">Loading…</div>';
    const act = _lista.filter(l => !l.archivedAt), arch = _lista.filter(l => l.archivedAt);
    const creada = _creada ? '<div class="m-bt-ok"><b>' + esc(_creada.name) + ' is ready</b>' +
        '<small>Open it to set it up: vendors, products, emails and the first count.' + (_creada.aviso ? ' ' + esc(_creada.aviso) : '') + '</small></div>' +
      '<button type="button" class="m-set-save" id="lcAbrir">Open ' + esc(_creada.name) + ' and set it up</button>' : '';
    return err + creada +
      (_sin048 ? '<div class="m-bt-p">Archiving needs migration 048 in Supabase.</div>' : '') +
      act.map(tarjeta).join('') +
      (arch.length ? '<div class="m-lab">ARCHIVED · ' + arch.length + '</div>' + arch.map(tarjeta).join('') : '') +
      '<div class="m-tx-hueco"></div><button type="button" class="m-bt-nueva" id="lcNueva">+ New location</button>';
  }

  function vistaFicha(err) {
    const l = _sel;
    const renglon = (k, v) => '<div class="m-lc-r"><span>' + k + '</span><b>' + v + '</b></div>';
    const con = [l.toast && 'Toast', l.marginedge && 'MarginEdge', tripleSeat(l.name) && 'TripleSeat'].filter(Boolean).join(' · ') || 'None';
    const puedeBorrar = !l.counts;
    const borrar = !_borrar ? '' :
      '<div class="m-lc-borra"><b>Delete ' + esc(l.name) + ' for good?</b>' +
        '<small>Its ' + l.products + ' product' + (l.products === 1 ? '' : 's') + ', zones, settings and who has access are erased. It has never been counted. This can\'t be undone.</small>' +
        '<div class="m-set-f"><input id="lcConf" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Type ' + esc(l.name) + ' to confirm"></div>' +
        '<button type="button" class="m-lc-b rojo" id="lcBorrarSi" disabled>Delete ' + esc(l.name) + '</button>' +
        '<button type="button" class="m-lc-b gris" id="lcBorrarNo">Cancel</button></div>';
    return err +
      '<div class="m-lc-ficha">' +
        renglon('Products', l.products) +
        renglon('Closed counts', l.counts ? l.counts + ' · last ' + esc(cuando(l.lastCount)) : '<span class="amb">None yet · setting up</span>') +
        renglon('People with access', l.people) +
        renglon('Connections', esc(con)) +
      '</div>' +
      (l.archivedAt
        ? '<button type="button" class="m-lc-b ambar" id="lcRestaurar"' + (_ocupado ? ' disabled' : '') + '>Restore location</button>' +
          '<div class="m-bt-p">Archived ' + esc(cuando(l.archivedAt)) + (l.archivedBy ? ' by ' + esc(l.archivedBy) : '') + '. Everything is still there.</div>'
        : '<button type="button" class="m-lc-b ambar" id="lcArchivar"' + (_ocupado ? ' disabled' : '') + '>Archive location</button>' +
          '<div class="m-bt-p">Hidden from everyone: the location list, the morning emails and the Toast loads. Nothing is erased, and you can restore it.</div>') +
      (puedeBorrar
        ? (_borrar ? borrar : '<button type="button" class="m-lc-b rojo" id="lcBorrar">Delete location</button>')
        : '<button type="button" class="m-lc-b gris" disabled>Delete · not possible</button>' +
          '<div class="m-bt-p">It has ' + l.counts + ' closed count' + (l.counts === 1 ? '' : 's') + '. Archive it instead: deleting would erase its inventory, counts, orders and invoices for good.</div>');
  }

  function vistaNueva(err) {
    return err + '<div class="m-set-f"><label for="lcNom">Name</label>' +
        '<input id="lcNom" type="text" autocomplete="off" autocapitalize="words" placeholder="Jockey Tavern">' +
        '<small>As the team calls it. You get access to it, and Setup walks you through the rest.</small></div>' +
      '<div class="m-tx-hueco"></div><button type="button" class="m-set-save" id="lcCrear" disabled>Create location</button>';
  }

  async function aLista() {
    _vista = 'lista'; _sel = null; _borrar = false; _error = ''; pintar();
    await cargar();
    if (_vista === 'lista') pintar();
  }

  // Archivar la locación abierta: la app se pasa a otra activa (sin eso
  // seguiría abierta una que ya no sale en la lista).
  function salirSiEsEsta(l, lista) {
    if (l.name !== aqui()) return false;
    const otra = (lista || _lista || []).find(x => x.id !== l.id && !x.archivedAt);
    const L = window.BarStockLocationAccess;
    if (!otra || !L || !L.setActiveLocationName) return false;
    L.setActiveLocationName(otra.name);
    location.reload();
    return true;
  }
  // Abrir una locación (la recién creada): su Setup sale solo.
  function abrirLocacion(name) {
    const L = window.BarStockLocationAccess;
    if (L && L.setActiveLocationName) { L.setActiveLocationName(name); location.reload(); }
  }

  async function accion(nombre, params, despues) {
    _ocupado = true; _error = ''; pintar();
    const r = await llamar(nombre, params);
    _ocupado = false;
    if (!r.ok) { _error = r.error; pintar(); return null; }
    if (despues) despues(r);
    return r;
  }

  function enganchar(host) {
    host.querySelectorAll('[data-res]').forEach(b => b.onclick = (ev) => {
      ev.stopPropagation();
      accion('restoreLocation', { locationId: b.dataset.res }, () => aLista());
    });
    host.querySelectorAll('[data-l]').forEach(b => b.onclick = () => {
      _sel = (_lista || []).find(l => l.id === b.dataset.l) || null;
      if (!_sel) return;
      _vista = 'ficha'; _borrar = false; _error = ''; _creada = null; pintar();
    });
    const nueva = host.querySelector('#lcNueva');
    if (nueva) nueva.onclick = () => { _vista = 'nueva'; _error = ''; _creada = null; pintar(); const i = host.querySelector('#lcNom'); if (i) i.focus(); };
    const abrir = host.querySelector('#lcAbrir');
    if (abrir) abrir.onclick = () => abrirLocacion(_creada.name);
    const nom = host.querySelector('#lcNom'), crear = host.querySelector('#lcCrear');
    if (nom && crear) {
      nom.oninput = () => { crear.disabled = !nom.value.trim(); };
      crear.onclick = () => {
        const name = nom.value.trim();
        if (!name) return;
        crear.disabled = true; crear.textContent = 'Creating…';
        accion('createLocation', { name }, (r) => { _creada = { name: r.location.name, aviso: r.aviso }; aLista(); });
      };
    }
    const arch = host.querySelector('#lcArchivar');
    if (arch) arch.onclick = () => accion('archiveLocation', { locationId: _sel.id }, () => { if (!salirSiEsEsta(_sel)) aLista(); });
    const res = host.querySelector('#lcRestaurar');
    if (res) res.onclick = () => accion('restoreLocation', { locationId: _sel.id }, () => aLista());
    const bo = host.querySelector('#lcBorrar');
    if (bo) bo.onclick = () => { _borrar = true; pintar(); const i = host.querySelector('#lcConf'); if (i) i.focus(); };
    const no = host.querySelector('#lcBorrarNo');
    if (no) no.onclick = () => { _borrar = false; pintar(); };
    const conf = host.querySelector('#lcConf'), si = host.querySelector('#lcBorrarSi');
    if (conf && si) {
      // El nombre exacto, como lo pide delete_location: el botón no se
      // enciende antes.
      conf.oninput = () => { si.disabled = conf.value.trim() !== _sel.name; };
      si.onclick = () => {
        const l = _sel;
        accion('deleteLocation', { locationId: l.id, confirm: conf.value.trim() }, () => { if (!salirSiEsEsta(l)) aLista(); });
      };
    }
  }

  async function montar(host, cab, volver) {
    _host = host; _cab = cab; _volver = volver;
    _vista = 'lista'; _sel = null; _borrar = false; _error = ''; _creada = null;
    pintar();
    await cargar();
    pintar();
  }

  // Quién la ve en Settings: Axel o un Owner (sólo para enseñarla; decide
  // el servidor).
  function puedeVer() {
    const a = A(), G = window.BarStockGuest;
    return !!(a && a.soyAdmin && a.soyAdmin()) || !!(G && G.rol && G.rol() === 'owner');
  }

  window.BarStockMobileLocations = { montar, puedeVer, leer, llamar, salirSiEsEsta, abrirLocacion,
    tono, iniciales, logo, insignia, cuando, tripleSeat, aqui, _estado: () => ({ vista: _vista, lista: _lista, error: _error }) };
})();
