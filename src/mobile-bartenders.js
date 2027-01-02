(() => {
  if (window.BarStockMobileBartenders) return;
  // ── Settings › People: personas con nombre y PIN, y sus roles ────────
  //
  // Nació como "Bartenders" (Axel, 2026-11-12, opción A: "quiero que sean
  // usuarios y un PIN que yo les doy… necesito poder agregarlos desde la
  // app"). Desde el 2026-11-13 es People, con roles (lámina 3A): Owner,
  // Manager, Bartender y los que Axel cree; todos con nombre y PIN; el
  // mismo rol en todas sus locaciones; y por persona, las excepciones
  // ("aun cuando tengan el rol de manager pueda yo quitarle acceso a
  // ciertas funciones"). El archivo conserva su nombre para no mover el
  // orden de carga; la pantalla es People.
  //
  // La ven Axel y quien tenga "People and roles" (mobile-settings.js), y
  // lo que decide es el servidor: /api/admin. Crear o cambiar roles, y dar
  // o quitar Owner, sólo un Owner.
  //
  //   lista  → People / Roles. Cada persona con su rol, sus locaciones,
  //            cuántos permisos se le quitaron y su última entrada
  //   nuevo  → nombre, rol, locaciones y PIN (escrito o "Generate")
  //   creado → el PIN grande, una sola vez, con "Copy name and PIN":
  //            después nadie lo puede leer (Supabase guarda sólo la
  //            huella), sólo cambiarlo
  //   ficha  → rol, locaciones y la lista ENTERA de permisos del rol con
  //            su interruptor (3A): lo apagado sólo para ella lleva "Off
  //            for …" en ámbar; lo que el rol no da, en gris. Change PIN y
  //            Remove (dos toques). Todo se guarda al tocarlo.
  //   rol    → los permisos de un rol, en See y Do, con Save. Owner no se
  //            edita; Manager y Bartender sí, y los nuevos se pueden
  //            borrar si nadie los tiene
  //
  // "Money" sale como "Soon", sin poder tocarse:
  // esconder el dinero cambia cómo se ve la app y
  // está por dibujar. Un interruptor que no hace nada sería una afordancia
  // que miente.
  //
  // El atrás de la banda vuelve a la lista desde todo lo demás, como el
  // editor de Recipes, y al volver la lista se LEE otra vez: la que se
  // trajo al entrar ya no dice lo que se cambió (Axel, 2026-11-13: "lo
  // selecciono, me salgo, regreso y solamente tiene acceso a la locación
  // original").

  const A = () => window.BarStockAdminApi;
  const ID = () => window.BarStockBartenderId;
  const P = () => window.BarStockPermisos;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // Lo que aún no hace nada sale gris, "Soon", sin poder tocarse. Ya no
  // queda ninguno: "Orders and invoices" desde el 2026-12-03 y Money desde
  // el 2026-12-04 (sus once pasos: botellas en vez de dólares, y lo que es
  // sólo dinero, tapado). Un permiso nuevo sin construir vuelve aquí.
  const PRONTO = [];

  let _host = null, _cab = null, _volver = null;
  let _vista = 'lista', _tab = 'people';
  let _lista = null, _roles = null, _locs = null, _error = '';
  let _nuevo = null;       // { nombre, pin, rol, locs:Set }
  let _creado = null;      // { nombre, pin, locs:[nombres] } — se enseña una vez
  let _ficha = null;       // { id, nombre, rol, off:Set, on:Set, locs:Set, pin:null|string, borrar }
  let _rol = null;         // { key|null, nombre, perms:Set, fijo, borrar }
  // Las cuentas de correo (Axel, 2026-12-12): sólo llegan si quien mira
  // es Axel. [] = no hay o no le tocan; la pantalla entonces no cambia.
  let _cuentas = [];
  // ¿Sabe la base quién abre BarStock y quién HouStock (migración 077)? Sin
  // ella, las píldoras de locación de siempre.
  let _lados = false;
  // Los switches no cargaron: de cada quien sólo se sabe, por lo apuntado en
  // su cuenta, dónde no tiene BarStock.
  let _ladosMal = false;
  let _cuenta = null;      // { id, email, nombre, locations:[], admin, tu }

  // Seis dígitos al azar, del generador del navegador y no de Math.random.
  function generar() {
    const a = new Uint32Array(1);
    (window.crypto || window.msCrypto).getRandomValues(a);
    return String(a[0] % 1000000).padStart(6, '0');
  }

  // El último login, para la fila de People (Axel, 2026-11-17: "en lugar
  // de mostrarme sus locaciones ahí, muéstrame su último login"). Hoy y
  // en la última semana con la hora; antes, la fecha.
  function cuando(iso) {
    const d = iso ? new Date(iso) : null;
    if (!d || isNaN(d)) return 'Never signed in';
    const hora = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    const hoy = new Date();
    if (d.toDateString() === hoy.toDateString()) return 'Last in today ' + hora;
    const ayer = new Date(hoy.getTime() - 864e5);
    if (d.toDateString() === ayer.toDateString()) return 'Last in yesterday ' + hora;
    if (hoy - d < 6 * 864e5) return 'Last in ' + d.toLocaleDateString('en-US', { weekday: 'short' }) + ' ' + hora;
    return 'Last in ' + d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  const nombresDe = (ids) => (_locs || []).filter(l => ids.has(l.id)).map(l => l.name);
  const rolDe = (key) => (_roles || []).find(r => r.key === key) || null;
  const nombreRol = (key) => (rolDe(key) || {}).name || key || '—';

  // ¿Soy Owner? Axel (su correo), o una persona de PIN con rol owner. Lo
  // que decide es el servidor; esto es para no enseñar lo que diría que no.
  function soyOwner() {
    const a = A(), G = window.BarStockGuest;
    return !!(a && a.soyAdmin && a.soyAdmin()) || !!(G && G.rol && G.rol() === 'owner');
  }
  // ¿Esta ficha es la mía? El servidor no deja cambiarse a uno mismo.
  function soyYo(id) {
    const G = window.BarStockGuest;
    return !!(id && G && G.id && G.id() === id);
  }

  async function cargar() {
    _error = '';
    try {
      const [b, l] = await Promise.all([
        A().llamar('listPeople'),
        _locs ? Promise.resolve({ ok: true, locations: _locs }) : A().llamar('listLocations')
      ]);
      if (!b || !b.ok) throw new Error((b && b.error) || 'no answer');
      if (!l || !l.ok) throw new Error((l && l.error) || 'no answer');
      _lista = b.people || [];
      _roles = b.roles || [];
      _cuentas = Array.isArray(b.cuentas) ? b.cuentas : [];
      _lados = b.lados === true;
      _ladosMal = b.ladosMal === true;
      if (b.ladosMal) _error = 'The BarStock and HouStock switches could not load. Try again in a moment.';
      _locs = l.locations || [];
    } catch (e) {
      _lista = _lista || [];
      _roles = _roles || [];
      _error = 'Could not load the people: ' + ((e && e.message) || e);
    }
  }

  function chips(sel, attr, t) {
    const no = t ? noToca(t) : '', mio = !!t && soyYo(t.id);
    return '<div class="m-bt-chips">' + (_locs || []).map(l =>
      '<button type="button" class="m-bt-chip' + (sel.has(l.id) ? ' on' : '') + '" ' + attr + '="' + esc(l.id) + '" aria-pressed="' + sel.has(l.id) + '"' +
        (no || (l.puedes && !l.puedes.bar) || (mio && sel.has(l.id)) ? ' disabled' : '') + '>' +
        esc(l.name) + '</button>').join('') + '</div>' + (no ? '<small>' + no + '</small>' : '');
  }
  // ── BarStock y HouStock, por locación (Axel, 2027-01-01, lámina 1) ───
  //
  // Una fila por locación y dos switches: qué abre allí esa persona. Los
  // dos apagados es no tener la locación, así que sustituyen a las
  // píldoras. `t.lados`: { <id>: { bar, house } } de las que tiene; `house`
  // en null es que nadie lo ha tocado: lo abre quien no sea bartender, como
  // antes de haber switches.
  const ladosDe = (access) => Object.fromEntries((access || []).map(a => [a.locationId, { bar: a.bar !== false, house: a.house == null ? null : a.house }]));
  const conCasa = (id) => !!((_locs || []).find(l => l.id === id) || {}).houstock;
  const abreCasa = (t, id) => { const s = t.lados[id]; return !!s && (s.house == null ? conCasa(id) && !t.candado : s.house); };
  const abreBar = (t, id) => !!t.lados[id] && t.lados[id].bar;
  const marca = (k) => '<span class="m-pp-marca' + (k === 'house' ? ' hou' : '') + '">' + (k === 'house' ? 'Hou' : 'Bar') + '<b>Stock</b></span>';
  function cuadro(t, quieto) {
    const mio = soyYo(t.id) || !!t.tu;
    quieto = quieto || noToca(t);
    const filas = (_locs || []).map(l => {
      // El servidor manda (api/admin.js, revisarLocs): aquí sólo se ve quieto
      // lo que allí se negaría. Lo propio de un Owner, sólo para añadir.
      const p = l.puedes || { bar: true, house: true }, b = abreBar(t, l.id), h = abreCasa(t, l.id);
      return '<div class="m-pp-perm"><span>' + esc(l.name) + (conCasa(l.id) ? '' : '<small>HouStock is off here</small>') + '</span>' +
        sw('data-bar', l.id, b ? 'on' : 'off', quieto || !p.bar || (mio && b)) + sw('data-hou', l.id, h ? 'on' : 'off', quieto || !p.house || !conCasa(l.id)) + '</div>';
    }).join('');
    const mira = t.candado && (_locs || []).some(l => abreCasa(t, l.id));
    return '<div class="m-pp-lista m-pp-lados"><div class="m-pp-perm m-pp-cab"><span></span>' + marca('bar') + marca('house') + '</div>' + filas + '</div>' +
      '<small>' + (quieto ? noToca(t) : mio ? 'You can’t turn off your own BarStock.' : mira ? 'With this role they can look at HouStock. To let them count, turn on “Count inventory” too.'
        : 'Both off: that location isn’t on their list. With both on, they hold the logo to switch.') + '</small>';
  }
  // Por qué no se le tocan las locaciones, o nada.
  const noToca = (t) => (soyOwner() ? '' : soyYo(t.id) ? 'You can’t change your own locations.' : t.rol === 'owner' && t.id ? 'Only an owner can change an owner.' : '');
  // Tocar uno. Devuelve los lados nuevos, o null si se quedaría sin nada.
  function tocado(t, id, k) {
    const L = Object.assign({}, t.lados), s = L[id], on = k === 'bar' ? abreBar(t, id) : abreCasa(t, id);
    if (!s) L[id] = k === 'bar' ? { bar: true, house: conCasa(id) ? false : null } : { bar: false, house: true };
    else if (k === 'bar') L[id] = { bar: !on, house: on && abreCasa(t, id) ? true : s.house };
    else L[id] = { bar: s.bar, house: !on };
    if (!L[id].bar && L[id].house !== true) delete L[id];
    return Object.keys(L).length ? L : null;
  }
  // Entre todas sus locaciones: 'bar', 'house' o 'ambos', como el correo de
  // bienvenida (lib/alta-email.js).
  function ladoDe(t) {
    const ids = _lados || _ladosMal ? Object.keys(t.lados || {}) : [];
    const h = ids.some(id => (_ladosMal ? t.lados[id].house === true : abreCasa(t, id))), b = !ids.length || ids.some(id => abreBar(t, id));
    return h ? (b ? 'ambos' : 'house') : 'bar';
  }
  function dice(t, id) {
    const b = abreBar(t, id), h = abreCasa(t, id);
    return b && h ? 'BarStock and HouStock' : b ? 'BarStock' : h ? 'HouStock' : 'no access';
  }
  // Debajo del nombre, en la lista: "BarStock · HouStock in 1 of 2".
  function resumenLados(t) {
    const ids = Object.keys(t.lados), n = ids.length;
    const uno = (k, c) => { const q = ids.filter(id => (k === 'bar' ? abreBar : abreCasa)(t, id)).length;
      return q ? '<b class="' + c + '">' + (k === 'bar' ? 'BarStock' : 'HouStock') + '</b>' + (q < n ? ' in ' + q + ' of ' + n : '') : ''; };
    return '<small class="m-pp-que">' + ([uno('bar', 'bar'), uno('house', 'hou')].filter(Boolean).join(' · ') || 'No locations') + '</small>';
  }
  const SIN_NADA = 'Everyone needs at least one location. To take all access away, remove them.';
  // Lo que se toca se guarda en orden: el servidor quita y vuelve a poner
  // las filas de la persona, y dos a la vez se pisarían.
  let _cola = Promise.resolve();
  function tocarLado(t, id, k, mandar) {
    const L = tocado(t, id, k) || (mandar ? null : {});
    if (!L) { _error = t.correo ? 'This account needs at least one location.' : SIN_NADA; return pintar(); }
    t.lados = L; if (t.locs) t.locs = new Set(Object.keys(L));
    _error = ''; pintar();
    if (!mandar) return;
    _cola = _cola.then(async () => {
      const va = t.lados;
      if (va === t.guardados) return;
      const r = await A().llamar(t.correo ? 'setAccountAccess' : 'setPerson', { userId: t.id, locationIds: Object.keys(va), lados: va }).catch(fallo);
      if (!r || !r.ok) {
        t.lados = t.guardados; if (t.locs) t.locs = new Set(Object.keys(t.lados));
        _error = 'Not saved: ' + ((r && r.error) || 'no answer');
        aviso(_error);
        return pintar();
      }
      t.guardados = va;
      const l = (_locs || []).find(x => x.id === id);
      aviso('Saved · ' + dice(t, id) + (l ? ' in ' + l.name : ''));
    });
    return _cola;
  }
  // ¿Va bajo el candado del bartender? Es quien no abre HouStock de entrada.
  const candadoDe = (perms) => !!P().bajoCandado && P().bajoCandado(perms || []);
  const candadoRol = (key) => candadoDe((rolDe(key) || {}).perms);

  // Los roles como píldoras. Owner sólo si quien mira es Owner (o si la
  // persona ya lo es: se ve, aunque no se pueda cambiar).
  function chipsRol(actual, attr) {
    return '<div class="m-bt-chips">' + (_roles || []).filter(r => r.key !== 'owner' || soyOwner() || actual === 'owner').map(r =>
      '<button type="button" class="m-bt-chip' + (r.key === actual ? ' on' : '') + '" ' + attr + '="' + esc(r.key) + '" aria-pressed="' + (r.key === actual) + '">' +
        esc(r.name) + '</button>').join('') + '</div>';
  }
  // Un interruptor. `estado`: 'on' | 'off' | 'gris'.
  function sw(attr, valor, estado, quieto) {
    return '<button type="button" class="m-pp-sw' + (estado === 'on' ? ' on' : '') + '" role="switch" aria-checked="' + (estado === 'on') + '"' +
      ' ' + attr + '="' + esc(valor) + '"' + (quieto ? ' disabled' : '') + '><i></i></button>';
  }

  function aviso(t) {
    if (window.BarStockToast && window.BarStockToast.show) { try { window.BarStockToast.show(t); } catch (e) {} }
  }

  // ── Pintar ─────────────────────────────────────────────────────────
  function titulo() {
    if (_vista === 'nuevo') return 'Add person';
    if (_vista === 'ficha') return _ficha.nombre;
    if (_vista === 'rol') return _rol.key ? _rol.nombre : 'New role';
    if (_vista === 'cuenta') return _cuenta.nombre || 'Email account';
    return 'People';
  }
  function pintar() {
    const host = _host;
    if (!host || !host.isConnected) return;
    const err = _error ? '<div class="m-bt-err">' + esc(_error) + '</div>' : '';
    let cuerpo = '';
    if (_vista === 'nuevo') cuerpo = vistaNuevo(err);
    else if (_vista === 'ficha') cuerpo = vistaFicha(err);
    else if (_vista === 'rol') cuerpo = vistaRol(err);
    else if (_vista === 'cuenta') cuerpo = vistaCuenta(err);
    else cuerpo = vistaLista(err);
    const cab = _cab ? _cab(titulo()) : '';
    if (_vista === 'lista') {
      // ── People y Roles, fijas bajo el header ──
      //
      // Axel (2026-12-14, en una llamada): "People sí lleva scroll, pero
      // en la parte superior tenemos las opciones People y Roles... deben
      // ser sticky, deben quedarse fijas en el header. Y la lista es la
      // que hace scroll." El mismo patrón que Inventory, Orders y Pour·IQ:
      // la lista con su propio scroll (#btScroll) y las pestañas (#btPeg)
      // pegadas con position: sticky dentro de ella, por band-dock.js,
      // sin nombre porque "People" ya está en la banda. El marco lleva
      // .m-bt para que las reglas de siempre (.m-bt .m-bt-fila…) sigan.
      // Un repintado en la misma pestaña (llega la lista del servidor,
      // un aviso) no te sube arriba; otra pestaña es otra lista y sí.
      const sc0 = host.querySelector(':scope > #btScroll');
      const y = sc0 && _tabPintada === _tab ? sc0.scrollTop : 0;
      host.innerHTML = '<div id="btScroll" class="m-bt">' + cab +
        '<div id="btPeg">' + pestanas() + '</div><div id="btCuerpo">' + cuerpo + '</div></div>';
      _tabPintada = _tab;
      const sc = host.querySelector('#btScroll');
      const D = window.BarStockBandDock;
      if (D && D.enganchar) D.enganchar({ pantalla: host, scroll: sc, pegado: host.querySelector('#btPeg'), siempre: true });
      if (y) sc.scrollTop = y;
    } else {
      _tabPintada = null;
      host.innerHTML = cab + '<div class="m-bt">' + cuerpo + '</div>';
    }
    if (_volver) _volver();
    const M = window.BarStockMobile;
    if (_vista !== 'lista' && M && M.alVolverBanda) M.alVolverBanda(aLista);
    enganchar(host);
  }

  // Las pestañas van aparte de la lista: las pega pintar() bajo el header.
  function pestanas() {
    return '<div class="m-sx-tabs m-pp-tabs" role="tablist">' +
      '<button type="button" data-tab="people" class="' + (_tab === 'people' ? 'on' : '') + '">People</button>' +
      '<button type="button" data-tab="roles" class="' + (_tab === 'roles' ? 'on' : '') + '">Roles</button></div>';
  }
  let _tabPintada = null;

  function vistaLista(err) {
    if (_lista === null) return '<div class="m-bt-p">Loading…</div>';
    if (_tab === 'roles') return err + vistaRoles();
    const creado = _creado && _creado.code ? panelAlta(_creado) : _creado && _creado.pin ? '<div class="m-bt-ok">' +
        '<b>' + esc(_creado.nombre) + ' can sign in now</b>' +
        '<big>' + esc(_creado.pin) + '</big>' +
        '<small>Name: ' + esc(_creado.nombre) + ' · ' + esc(_creado.locs.join(', ')) + '</small>' +
        '<small>This is the only time the PIN is shown.</small>' +
      '</div>' +
      '<button type="button" class="m-set-save" id="btCopiar">Copy name and PIN</button>' : '';
    const filas = _lista.map(b => {
      // "N off": lo que el rol da y a esta persona se le quitó; "N added":
      // lo que el rol no da y se le dio a ella.
      const r = rolDe(b.role);
      const off = (b.off || []).filter(k => r && (r.perms || []).indexOf(k) >= 0).length;
      const mas = b.role === 'owner' ? 0 : (b.on || []).filter(k => !r || (r.perms || []).indexOf(k) < 0).length;
      // Pausada: la fila apagada, "Access off" y OFF en lugar del rol.
      const pz = !!b.pausado;
      return '<button type="button" class="m-item m-bt-fila' + (pz ? ' m-bt-pausa' : '') + '" data-b="' + esc(b.id) + '">' +
        '<span class="m-bt-ini">' + esc((b.name || '?').charAt(0).toUpperCase()) + '</span>' +
        '<span class="m-item-t">' + esc(b.name || '—') +
          // Su último login; las locaciones están en su ficha.
          '<small>' + esc(cuando(b.lastSignIn)) +
            (pz ? ' · <b class="m-bt-off">Access off</b>'
              : b.pendiente ? ' · <b class="m-bt-espera">' + (b.pendiente.vencido ? 'Code expired' : 'Waiting for PIN') + '</b>'
              : (off ? ' · ' + off + ' off' : '') + (mas ? ' · ' + mas + ' added' : '')) + '</small>' +
          (_lados ? resumenLados({ lados: ladosDe(b.access), candado: candadoDe(b.perms) }) : '') +
        '</span>' + (pz ? '<span class="m-pp-rol m-pp-rol-pausa">Off</span>'
          : '<span class="m-pp-rol m-pp-rol-' + esc(b.role) + '">' + esc(nombreRol(b.role)) + '</span>') + '</button>';
    }).join('');
    return err + creado +
      (filas || (!_creado ? '<div class="m-bt-p">No one yet.</div>' : '')) +
      '<div class="m-bt-p">Everyone here signs in with their name and PIN. "off" counts what was taken away from that person, "added" what they got beyond their role.</div>' +
      grupoCuentas() +
      // Abajo, fijo donde Done, con su cristal (Axel, 2026-11-21, como
      // los Save de Settings): al final, tras su hueco.
      '<div class="m-tx-hueco"></div><button type="button" class="m-bt-nueva" id="btNuevo">+ Add person</button>';
  }

  // ── Las cuentas de correo (Axel, 2026-12-12) ─────────────────────────
  //
  // Su propio grupo, debajo de la gente de PIN: entran con correo y
  // contraseña, y aquí sólo se les pone un nombre, el del saludo del
  // Home. Sin rol, sin PIN, sin interruptores: "para no perder el perfil
  // original y simplemente agregar los datos que necesitamos para el
  // saludo". Sus locaciones se leen, no se tocan (eso sigue en Admin).
  function grupoCuentas() {
    if (!_cuentas.length) return '';
    const filas = _cuentas.map(c => '<button type="button" class="m-item m-bt-fila" data-cuenta="' + esc(c.id) + '">' +
        '<span class="m-bt-ini m-bt-ini-correo">' + (c.name ? esc(c.name.charAt(0).toUpperCase()) : '<i class="ti ti-mail" aria-hidden="true"></i>') + '</span>' +
        '<span class="m-item-t">' + esc(c.name || c.email) +
          '<small>' + (c.name ? esc(c.email) : '<b class="m-bt-espera">No name yet</b>') +
            (c.tu ? ' · You' : '') + '</small>' + (_lados ? resumenLados({ lados: ladosDe(c.access) }) : '') +
        '</span><span class="m-pp-rol ' + (c.admin ? 'm-pp-rol-owner' : 'm-pp-rol-correo') + '">' + (c.admin ? 'Admin' : 'Email') + '</span></button>').join('');
    return '<div class="m-lab m-bt-lab">EMAIL SIGN-IN</div>' + filas +
      '<div class="m-bt-p">These sign in with their email and password. ' +
        (_lados ? 'Tap one to give it a name or change what it opens. The password and admin stay as they are.</div>'
          : 'Give them a name for the greeting; their password, admin and locations stay as they are.</div>');
  }

  function vistaCuenta(err) {
    const c = _cuenta;
    return '<div class="m-set-f"><label for="ctNom">Name</label>' +
        '<input id="ctNom" type="text" autocomplete="off" autocapitalize="words" maxlength="40" value="' + esc(c.nombre) + '" placeholder="Axel">' +
        '<small>The Home screen greets them with it.</small></div>' +
      '<div class="m-set-f"><label>Email</label><div class="m-bt-dato">' + esc(c.email) + '</div>' +
        '<small>They sign in with it and their password. Nothing here changes either.</small></div>' +
      '<div class="m-set-f"><label>Locations</label>' + (_lados ? cuadro(c) : '<div class="m-bt-dato">' + esc(c.locations.length ? c.locations.join(', ') : 'None') + '</div>') +
        (c.admin ? '<small>Admin, by this email. That stays as it is.</small>' : '') + '</div>' +
      err +
      '<div class="m-tx-hueco"></div><button type="button" class="m-set-save" id="ctGuardar">Save</button>';
  }

  async function guardarCuenta() {
    const c = _cuenta, b = _host.querySelector('#ctGuardar');
    const nombre = String(c.nombre || '').trim().replace(/\s+/g, ' ');
    if (!nombre) { _error = 'Enter a name.'; return pintar(); }
    if (b) { b.disabled = true; b.textContent = 'Saving…'; }
    const x = await A().llamar('setAccountName', { userId: c.id, name: nombre }).catch(fallo);
    if (!x || !x.ok) { _error = 'Not saved: ' + ((x && x.error) || 'no answer'); return pintar(); }
    // La cuenta propia: se pide la sesión otra vez, que es de donde el
    // Home lee el nombre, y el saludo cambia ya y no a la hora.
    if (c.tu) {
      const sb = window.supabaseAuth;
      try { if (sb && sb.auth && sb.auth.refreshSession) await sb.auth.refreshSession(); } catch (e) {}
    }
    aviso('Saved: ' + nombre);
    _cuenta = null;
    await aLista();
  }

  function vistaRoles() {
    const filas = (_roles || []).map(r => '<button type="button" class="m-item m-bt-fila" data-r="' + esc(r.key) + '">' +
        '<span class="m-item-t">' + esc(r.name) +
          '<small>' + (r.key === 'owner' ? 'Everything' : (r.perms || []).length + ' of ' + P().TODOS.length) + ' · ' +
            (_lista || []).filter(b => b.role === r.key).length + ' people</small>' +
        '</span><span class="m-pp-rol m-pp-rol-' + esc(r.key) + '">' + esc(r.name) + '</span></button>').join('');
    return filas +
      '<div class="m-bt-p">' + (soyOwner() ? 'Changes reach each person the next time they open the app.' : 'Only an owner can change roles.') + '</div>' +
      (soyOwner() ? '<div class="m-tx-hueco"></div><button type="button" class="m-bt-nueva" id="ppNuevoRol">+ New role</button>' : '');
  }

  function vistaNuevo(err) {
    const n = _nuevo;
    return '<div class="m-set-f"><label for="btNom">Name</label>' +
        '<input id="btNom" type="text" autocomplete="off" autocapitalize="words" value="' + esc(n.nombre) + '" placeholder="Maria">' +
        '<small>What they type to sign in. Capitals and spaces don\'t matter.</small></div>' +
      '<div class="m-set-f"><label>Role</label>' + chipsRol(n.rol, 'data-nr') + '</div>' +
      '<div class="m-set-f"><label>Locations</label>' + (_lados ? cuadro(n) : chips(n.locs, 'data-nl')) + '</div>' +
      '<div class="m-set-f"><label>PIN</label>' +
        '<div class="m-sx-tabs m-pp-tabs m-bt-pinmodo" role="tablist">' +
          '<button type="button" data-pinmodo="ellos" class="' + (n.sinPin ? 'on' : '') + '">They set it</button>' +
          '<button type="button" data-pinmodo="ahora" class="' + (n.sinPin ? '' : 'on') + '">Set it now</button></div>' +
        (n.sinPin
          ? '<small>They create their own PIN the first time, with a one-time code from you.</small>' +
            // El código por correo (Axel, 2026-11-17, sobre lámina): opcional.
            '<div class="m-set-f m-bt-mail"><label for="btMail">Email <span>· optional</span></label>' +
              '<input id="btMail" type="email" inputmode="email" autocomplete="off" autocapitalize="off" spellcheck="false" value="' + esc(n.correo || '') + '" placeholder="name@crowntavern.com">' +
              '<small>We email them their code and how to set up. Leave it empty to give it to them yourself.</small></div>'
          : '<div class="m-bt-pinf"><input id="btPin" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" value="' + esc(n.pin) + '">' +
            '<button type="button" class="m-bt-gen" id="btGen">Generate</button></div>') + '</div>' +
      err +
      '<div class="m-tx-hueco"></div><button type="button" class="m-set-save" id="btCrear">' + esc('Create ' + (n.nombre.trim() || 'person')) + '</button>';
  }

  // La lista entera de permisos (3A).
  function permisosDe(f) {
    const r = rolDe(f.rol) || { perms: [], name: f.rol };
    const yo = soyYo(f.id);
    const corto = String(f.nombre || '').split(/\s+/)[0];
    const fila = (p) => {
      const pronto = PRONTO.indexOf(p.k) >= 0;
      const da = f.rol === 'owner' || (r.perms || []).indexOf(p.k) >= 0;
      const quitado = da && f.off.has(p.k);
      // Lo que el rol no da también se puede encender, sólo para ella
      // (Axel, 2026-11-22: "a quien yo quiera aunque su rol sea
      // barrendero"). Antes salía gris y quieto.
      const anadido = !da && f.on.has(p.k);
      const estado = pronto ? 'gris' : (da ? !quitado : anadido) ? 'on' : 'off';
      const sub = pronto ? 'Soon' : !da ? 'Not in ' + r.name : p.d || '';
      return '<div class="m-pp-perm' + (pronto ? ' gris' : '') + '"><span>' + esc(p.n) +
          (quitado ? '<em>Off for ' + esc(corto) + '</em>' : '') +
          (anadido ? '<em class="m-pp-mas">Added for ' + esc(corto) + '</em>' : '') +
          (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>' +
        // Un Owner también lleva excepciones (2026-11-17); sólo otro Owner
        // las toca, como su rol.
        sw('data-fp', p.k, estado, pronto || yo || (f.rol === 'owner' && !soyOwner())) + '</div>';
    };
    const C = P().CATALOGO;
    const nota = yo ? 'You can\'t change your own permissions.'
      : f.rol === 'owner' && !soyOwner() ? 'Only an owner can change an owner.' : 'Changes save as you tap.';
    return '<div class="m-set-f"><label>What ' + esc(corto) + ' can do</label>' +
      '<div class="m-pp-lista">' + C.filter(p => p.ver).map(fila).join('') + '</div>' +
      '<div class="m-pp-lista">' + C.filter(p => !p.ver).map(fila).join('') + '</div>' +
      '<small>' + esc(nota) + '</small></div>';
  }

  function vistaFicha(err) {
    const f = _ficha;
    const pin = f.pin !== null
      ? '<div class="m-set-f"><label for="btPin">New PIN · 6 digits</label>' +
          '<div class="m-bt-pinf"><input id="btPin" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" value="' + esc(f.pin) + '">' +
          '<button type="button" class="m-bt-gen" id="btGen">Generate</button></div>' +
          '<small>The old PIN stops working when you save.</small></div>' +
        '<button type="button" class="m-set-save" id="btPinGuardar">Save PIN</button>'
      : '<button type="button" class="m-bt-sec" id="btPinCambiar">' + (f.pendiente ? 'Set the PIN for ' + esc(f.nombre) : 'Change PIN') + '</button>';
    // Esperando su PIN (alta sin PIN): hasta cuándo vale el código y
    // cómo enseñarlo otra vez. El código mismo no se guarda en ningún
    // sitio que se pueda leer: "otra vez" es uno nuevo.
    const espera = !f.pendiente ? '' :
      '<div class="m-set-f"><div class="m-pp-lista"><div class="m-pp-perm"><span>' +
        (f.pendiente.vencido ? 'Code expired' : 'Waiting for PIN') +
        '<small>' + (f.pendiente.vencido ? 'Make a new one to let ' + esc(f.nombre) + ' set a PIN.'
          : (f.contacto ? 'Code emailed to ' + esc(f.contacto) + ' · works until ' : 'Code works until ') + esc(cuandoPausa(f.pendiente.expira))) + '</small></span></div></div>' +
        (f.contacto ? '<button type="button" class="m-bt-sec" id="btAltaMail">Email a new code</button>' : '') +
        '<button type="button" class="m-bt-sec" id="btAltaOtra">Show code and QR again</button>' +
        (f.contacto ? '<small>Either one makes a new code; the old one stops working.</small>' : '') + '</div>';
    // El acceso, arriba (Axel, 2026-11-15, opción A sobre lámina):
    // pausarlo no borra nada; la persona ve en el login que está pausada.
    // A uno mismo no: se quedaría fuera.
    const corto = String(f.nombre || '').split(' ')[0];
    const acceso = soyYo(f.id) ? '' :
      '<div class="m-set-f"><label>Access</label><div class="m-pp-lista"><div class="m-pp-perm"><span>Can sign in<small>' +
        (f.pausado ? '<span class="m-bt-off">Off since ' + esc(cuandoPausa(f.pausado.at)) + (f.pausado.by ? ' · ' + esc(f.pausado.by) : '') + '</span>'
          : 'Off: the PIN stops working. Nothing is deleted.') + '</small></span>' +
        sw('data-acceso', '1', f.pausado ? 'off' : 'on', f.rol === 'owner' && !soyOwner()) + '</div></div>' +
        (f.pausado ? '<small>' + esc(corto) + ' sees “Hi ' + esc(corto) + ', your access is paused” on sign in. Turn it back on and the same PIN works again.</small>' : '') +
      '</div>';
    return espera + acceso + '<div class="m-set-f"><label>Role</label>' + chipsRol(f.rol, 'data-fr') +
        (f.rol === 'owner' && !soyOwner() ? '<small>Only an owner can change an owner.</small>' : '') + '</div>' +
      '<div class="m-set-f"><label>Locations</label>' + (_lados ? cuadro(f) : chips(f.locs, 'data-fl', f)) + '</div>' +
      permisosDe(f) +
      err + pin +
      (soyYo(f.id) ? '' : '<button type="button" class="m-bt-sec m-bt-del" id="btQuitar">' + esc(f.borrar ? 'Tap again to remove ' + f.nombre : 'Remove ' + f.nombre) + '</button>');
  }

  function vistaRol(err) {
    const r = _rol;
    const edita = soyOwner() && !r.fijo;
    const fila = (p) => {
      const pronto = PRONTO.indexOf(p.k) >= 0;
      const on = r.fijo || r.perms.has(p.k);
      const sub = pronto ? 'Soon' : p.d || '';
      return '<div class="m-pp-perm' + (pronto ? ' gris' : '') + '"><span>' + esc(p.n) +
          (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>' +
        sw('data-rp', p.k, on ? 'on' : 'off', !edita || pronto) + '</div>';
    };
    const C = P().CATALOGO;
    const usan = (_lista || []).filter(b => b.role === r.key).length;
    const nombre = !r.key
      ? '<div class="m-set-f"><label for="ppRolNom">Name</label><input id="ppRolNom" type="text" autocomplete="off" autocapitalize="words" value="' + esc(r.nombre) + '" placeholder="Bar Lead"></div>'
      : '';
    const nota = r.fijo ? 'Owners can do everything. This role can\'t be changed.'
      : !soyOwner() ? 'Only an owner can change roles.'
      : r.key ? usan + (usan === 1 ? ' person has' : ' people have') + ' this role. Saving changes it for them too.' : '';
    return nombre +
      '<div class="m-set-f"><label>See</label><div class="m-pp-lista">' + C.filter(p => p.ver).map(fila).join('') + '</div></div>' +
      '<div class="m-set-f"><label>Do</label><div class="m-pp-lista">' + C.filter(p => !p.ver).map(fila).join('') + '</div>' +
      (nota ? '<small>' + esc(nota) + '</small>' : '') + '</div>' +
      err +
      (edita ? '<button type="button" class="m-set-save" id="ppRolGuardar">' + esc(r.key ? 'Save ' + r.nombre : 'Create role') + '</button>' : '') +
      (edita && r.key && !P().FABRICA[r.key]
        ? '<button type="button" class="m-bt-sec m-bt-del" id="ppRolBorrar">' + esc(r.borrar ? 'Tap again to remove ' + r.nombre : 'Remove ' + r.nombre) + '</button>' : '');
  }

  // ── Lo que hace cada cosa ──────────────────────────────────────────
  function enganchar(host) {
    const q = (s) => host.querySelector(s);
    host.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => { _tab = b.dataset.tab; _creado = null; _error = ''; pintar(); }; });
    if (q('#btNuevo')) q('#btNuevo').onclick = () => {
      const activa = (_locs || []).find(l => l.name === (window.BARSTOCK_CONFIG || {}).LOCATION_NAME);
      // Bartender de entrada: el rol que menos puede. Se cambia con un toque.
      // sinPin de entrada (Axel, 2026-11-16, opción C): la persona pone el suyo.
      _nuevo = { nombre: '', pin: generar(), rol: 'bartender', locs: new Set(activa ? [activa.id] : []), sinPin: true, candado: candadoRol('bartender') };
      _nuevo.lados = ladosDe(activa ? [{ locationId: activa.id, house: activa.houstock ? false : null }] : []);
      _creado = null; _error = ''; _vista = 'nuevo'; pintar();
    };
    if (q('#btCopiar')) q('#btCopiar').onclick = async () => {
      const c = _creado;
      const t = textoPin(c);
      const D = window.BarStockDevPanel;
      const hecho = D && D.copiar ? await D.copiar(t) : false;
      aviso(hecho ? 'Copied.' : 'Could not copy. Write it down: ' + c.nombre + ' · ' + c.pin);
    };
    host.querySelectorAll('[data-b]').forEach(b => { b.onclick = () => {
      const x = (_lista || []).find(y => y.id === b.dataset.b);
      if (!x) return;
      _ficha = { id: x.id, nombre: x.name, rol: x.role, off: new Set(x.off || []), on: new Set(x.on || []),
        locs: new Set(x.access.map(a => a.locationId)), pin: null, borrar: false, pausado: x.pausado || null,
        pendiente: x.pendiente || null, contacto: x.contacto || '', lados: ladosDe(x.access), candado: candadoDe(x.perms) };
      _ficha.guardados = _ficha.lados;
      _creado = null; _error = ''; _vista = 'ficha'; pintar();
    }; });
    host.querySelectorAll('[data-r]').forEach(b => { b.onclick = () => {
      const r = rolDe(b.dataset.r);
      if (!r) return;
      _rol = { key: r.key, nombre: r.name, perms: new Set(r.perms || []), fijo: !!r.fijo || r.key === 'owner', borrar: false };
      _error = ''; _vista = 'rol'; pintar();
    }; });
    if (q('#ppNuevoRol')) q('#ppNuevoRol').onclick = () => {
      _rol = { key: null, nombre: '', perms: new Set(), fijo: false, borrar: false };
      _error = ''; _vista = 'rol'; pintar();
    };

    const nom = q('#btNom'), pin = q('#btPin');
    const soloDigitos = (el) => { el.value = el.value.replace(/\D/g, '').slice(0, 6); };
    if (nom) nom.oninput = () => {
      _nuevo.nombre = nom.value;
      const b = q('#btCrear'); if (b) b.textContent = 'Create ' + (nom.value.trim() || 'person');
    };
    if (pin) pin.oninput = () => {
      soloDigitos(pin);
      if (_vista === 'nuevo') _nuevo.pin = pin.value; else _ficha.pin = pin.value;
    };
    if (q('#btGen')) q('#btGen').onclick = () => {
      const p = generar();
      if (_vista === 'nuevo') _nuevo.pin = p; else _ficha.pin = p;
      if (pin) pin.value = p;
    };
    host.querySelectorAll('[data-nl]').forEach(b => { b.onclick = () => {
      const s = _nuevo.locs; s.has(b.dataset.nl) ? s.delete(b.dataset.nl) : s.add(b.dataset.nl); pintar();
    }; });
    host.querySelectorAll('[data-nr]').forEach(b => { b.onclick = () => { _nuevo.rol = b.dataset.nr; _nuevo.candado = candadoRol(b.dataset.nr); pintar(); }; });
    [['bar', '[data-bar]'], ['house', '[data-hou]']].forEach(([k, sel]) => host.querySelectorAll(sel).forEach(b => {
      b.onclick = () => tocarLado(_vista === 'nuevo' ? _nuevo : _vista === 'cuenta' ? _cuenta : _ficha, b.dataset[k === 'bar' ? 'bar' : 'hou'], k, _vista !== 'nuevo');
    }));
    if (q('#btCrear')) q('#btCrear').onclick = crear;

    host.querySelectorAll('[data-fl]').forEach(b => { b.onclick = () => cambiarLocs(b.dataset.fl); });
    host.querySelectorAll('[data-fr]').forEach(b => { b.onclick = () => cambiarRol(b.dataset.fr); });
    host.querySelectorAll('[data-fp]').forEach(b => { b.onclick = () => cambiarPermiso(b.dataset.fp); });
    if (q('[data-acceso]')) q('[data-acceso]').onclick = cambiarAcceso;
    host.querySelectorAll('[data-pinmodo]').forEach(b => { b.onclick = () => { _nuevo.sinPin = b.dataset.pinmodo === 'ellos'; _error = ''; pintar(); }; });
    if (q('#btAltaOtra')) q('#btAltaOtra').onclick = () => otroCodigo(false);
    if (q('#btAltaMail')) q('#btAltaMail').onclick = () => otroCodigo(true);
    const ml = q('#btMail');
    if (ml) ml.oninput = () => { _nuevo.correo = ml.value; };
    if (q('#btAltaOk')) q('#btAltaOk').onclick = () => { _creado = null; pintar(); };
    if (q('#btPinCambiar')) q('#btPinCambiar').onclick = () => { _ficha.pin = generar(); _error = ''; pintar(); };
    if (q('#btPinGuardar')) q('#btPinGuardar').onclick = guardarPin;
    if (q('#btQuitar')) q('#btQuitar').onclick = quitar;

    const rn = q('#ppRolNom');
    if (rn) rn.oninput = () => { _rol.nombre = rn.value; };
    host.querySelectorAll('[data-rp]').forEach(b => { b.onclick = () => {
      const s = _rol.perms; s.has(b.dataset.rp) ? s.delete(b.dataset.rp) : s.add(b.dataset.rp); pintar();
    }; });
    if (q('#ppRolGuardar')) q('#ppRolGuardar').onclick = guardarRol;
    host.querySelectorAll('[data-cuenta]').forEach(b => { b.onclick = () => {
      const c = _cuentas.find(y => y.id === b.dataset.cuenta);
      if (!c) return;
      _cuenta = { id: c.id, email: c.email, nombre: c.name || '', locations: c.locations || [], admin: !!c.admin, tu: !!c.tu, correo: true, lados: ladosDe(c.access) };
      _cuenta.guardados = _cuenta.lados;
      _creado = null; _error = ''; _vista = 'cuenta'; pintar();
    }; });
    const cn = q('#ctNom');
    if (cn) cn.oninput = () => { _cuenta.nombre = cn.value; };
    if (q('#ctGuardar')) q('#ctGuardar').onclick = guardarCuenta;
    if (q('#ppRolBorrar')) q('#ppRolBorrar').onclick = borrarRol;
  }

  const fallo = (e) => ({ ok: false, error: (e && e.message) || String(e) });

  // Lo que se comprueba aquí es para decirlo antes de llamar; lo que
  // manda es la misma regla en el servidor (src/bartender-id.js).
  // Quién crea a la persona, para firmar su correo: el mismo nombre del
  // saludo del Home (el de la sesión de PIN, o el perfil de remitente si
  // es una cuenta de correo). Sólo el primer nombre, como allí.
  async function quienSoy() {
    const primero = (n) => String(n || '').trim().split(/\s+/)[0] || '';
    try {
      const G = window.BarStockGuest;
      if (G && (G.persona ? G.persona() : G.activo && G.activo())) return primero(G.nombre());
      const S = window.BarStockSenderProfile;
      if (S && S.getProfile) return primero(((await S.getProfile()) || {}).name);
    } catch (e) { /* sin nombre, el correo no firma con uno inventado */ }
    return '';
  }

  async function crear() {
    const n = _nuevo, b = _host.querySelector('#btCrear');
    const nombre = n.nombre.trim();
    _error = !ID().nombreValido(nombre) ? 'Enter a name.'
      : !n.sinPin && !ID().pinValido(n.pin) ? 'The PIN has to be 6 digits.'
      : !n.locs.size ? 'Choose at least one location.' : '';
    if (_error) return pintar();
    if (b) { b.disabled = true; b.textContent = 'Creating…'; }
    const cuerpo = { name: nombre, role: n.rol, locationIds: Array.from(n.locs) };
    if (_lados) cuerpo.lados = n.lados;
    if (!n.sinPin) cuerpo.pin = n.pin;
    else if ((n.correo || '').trim()) { cuerpo.email = n.correo.trim(); cuerpo.quien = await quienSoy(); }
    const r = await A().llamar('createPerson', cuerpo).catch(fallo);
    if (!r || !r.ok) { _error = 'Not created: ' + ((r && r.error) || 'no answer'); return pintar(); }
    _creado = n.sinPin ? { nombre: r.name || nombre, lado: ladoDe(n), code: r.code, expira: r.expira, enviado: r.enviado || '', envioError: r.envioError || '' }
      : { nombre, lado: ladoDe(n), pin: n.pin, locs: nombresDe(n.locs) };
    // Creada, pero sin código de vuelta (un servidor sin el alta): se
    // dice lo que pasó y cómo sacarlo, en vez de un panel vacío.
    const sinCodigo = n.sinPin && !r.code;
    if (sinCodigo) _creado = null;
    _nuevo = null; _vista = 'lista'; _tab = 'people';
    await cargar();
    // Después de cargar, que limpia el error.
    if (sinCodigo) _error = nombre + ' was created, but no code came back. Open ' + nombre + ' and tap “Show code and QR again”.';
    pintar();
  }

  // Tras cambiar el rol, la ficha se rehace con lo que dice el servidor:
  // el rol nuevo borra las excepciones del de antes, y eso lo decide él.
  async function releerFicha() {
    const id = _ficha.id;
    await cargar();
    const x = (_lista || []).find(y => y.id === id);
    if (x && _vista === 'ficha' && _ficha && _ficha.id === id) {
      Object.assign(_ficha, { rol: x.role, off: new Set(x.off || []), on: new Set(x.on || []), locs: new Set(x.access.map(a => a.locationId)), lados: ladosDe(x.access), candado: candadoDe(x.perms) });
      _ficha.guardados = _ficha.lados;
    }
  }

  async function cambiarLocs(id) {
    const f = _ficha;
    const antes = new Set(f.locs);
    f.locs.has(id) ? f.locs.delete(id) : f.locs.add(id);
    if (!f.locs.size) { f.locs = antes; _error = 'Everyone needs at least one location. To take all access away, remove them.'; return pintar(); }
    _error = ''; pintar();
    const r = await A().llamar('setPerson', { userId: f.id, locationIds: Array.from(f.locs) }).catch(fallo);
    if (!r || !r.ok) { f.locs = antes; _error = 'Not saved: ' + ((r && r.error) || 'no answer'); return pintar(); }
    aviso('Saved: ' + f.nombre + ' · ' + nombresDe(f.locs).join(', '));
  }

  async function cambiarRol(key) {
    const f = _ficha;
    if (key === f.rol) return;
    const antes = { rol: f.rol, off: f.off, on: f.on };
    f.rol = key; f.off = new Set(); f.on = new Set(); _error = ''; pintar();
    const r = await A().llamar('setPerson', { userId: f.id, role: key }).catch(fallo);
    if (!r || !r.ok) { Object.assign(f, antes); _error = 'Not saved: ' + ((r && r.error) || 'no answer'); return pintar(); }
    aviso('Saved: ' + f.nombre + ' is ' + nombreRol(key));
    await releerFicha();
    pintar();
  }

  // Lo que su rol da se le QUITA (off); lo que no da se le AÑADE (on).
  async function cambiarPermiso(k) {
    const f = _ficha;
    const r0 = rolDe(f.rol) || { perms: [] };
    const da = f.rol === 'owner' || (r0.perms || []).indexOf(k) >= 0;
    const lista = da ? 'off' : 'on';
    const antes = new Set(f[lista]);
    f[lista].has(k) ? f[lista].delete(k) : f[lista].add(k);
    _error = ''; pintar();
    const r = await A().llamar('setPerson', { userId: f.id, [lista]: Array.from(f[lista]) }).catch(fallo);
    if (!r || !r.ok) { f[lista] = antes; _error = 'Not saved: ' + ((r && r.error) || 'no answer'); return pintar(); }
    const p = P().CATALOGO.find(x => x.k === k);
    const tiene = da ? !f.off.has(k) : f.on.has(k);
    aviso((da ? (tiene ? 'Back on for ' : 'Off for ') : (tiene ? 'Added for ' : 'Removed for ')) + f.nombre + ': ' + (p ? p.n : k));
  }

  // "Sun 3:12 PM": cuándo se pausó, en la hora del teléfono.
  function cuandoPausa(at) {
    const d = at ? new Date(at) : null;
    if (!d || isNaN(d)) return 'now';
    return d.toLocaleDateString('en-US', { weekday: 'short' }) + ' ' +
      d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }

  async function cambiarAcceso() {
    const f = _ficha;
    const antes = f.pausado;
    const pausar = !antes;
    // Se pinta ya; si el servidor dice que no, vuelve atrás.
    f.pausado = pausar ? { at: new Date().toISOString(), by: '' } : null;
    _error = ''; pintar();
    const r = await A().llamar('setPerson', { userId: f.id, pausar }).catch(fallo);
    if (!r || !r.ok) { f.pausado = antes; _error = 'Not saved: ' + ((r && r.error) || 'no answer'); return pintar(); }
    aviso(pausar ? f.nombre + ' can’t sign in now. Nothing was deleted.' : f.nombre + ' can sign in again.');
    // Quién y cuándo, como lo guardó el servidor.
    const id = f.id;
    await cargar();
    const x = (_lista || []).find(y => y.id === id);
    if (x && _vista === 'ficha' && _ficha && _ficha.id === id) _ficha.pausado = x.pausado || null;
    pintar();
  }

  // ── El panel del alta: QR y código (opción C, 2026-11-16) ───────────
  //
  // El QR abre el login con el nombre y el código (pin-login.js lo lee y
  // lo borra de la dirección). Sin la librería del QR (src/qrcode.js),
  // el código sale igual: con nombre y código se entra desde el login.
  // Quien sólo tiene HouStock entra por /houstock: ahí el icono y el nombre
  // son los de HouStock antes de entrar (src/icono-houstock.js).
  const base = () => ((window.location && /^https?:/.test(window.location.origin || '')) ? window.location.origin : 'https://app.barstockpro.com');
  function urlAlta(c) {
    return base() + (c.lado === 'house' ? '/houstock' : '/') + '?alta=' + encodeURIComponent(c.nombre) + '&c=' + c.code;
  }
  // Lo que copia "Copy name and PIN".
  function textoPin(c) {
    const fin = ' as ' + c.nombre + ' with PIN ' + c.pin;
    return c.lado === 'house' ? 'HouStock · open ' + base().replace(/^https?:\/\//, '') + '/houstock and sign in' + fin
      : (c.lado === 'ambos' ? 'BarStock and HouStock' : 'BarStock') + ' · sign in' + fin;
  }
  function qrDe(url) {
    try {
      if (typeof window.qrcode !== 'function') return '';
      const qr = window.qrcode(0, 'M'); qr.addData(url); qr.make();
      return qr.createSvgTag(5, 2);
    } catch (e) { return ''; }
  }
  function panelAlta(c) {
    const url = urlAlta(c), svg = qrDe(url);
    const envio = c.enviado ? '<div class="m-bt-enviado">✓ Code sent to ' + esc(c.enviado) + '</div>'
      : c.envioError ? '<div class="m-bt-envio-mal">Couldn’t send the email: ' + esc(c.envioError) + '. Give ' + esc(c.nombre) + ' this code yourself, or try again from their profile.</div>' : '';
    return '<div class="m-bt-ok m-bt-alta"><b>' + esc(c.nombre) + ' is ready to set a PIN</b>' + envio +
        (svg ? '<div class="m-bt-qr" data-alta-url="' + esc(url) + '">' + svg + '</div><small>Scan with ' + esc(c.nombre) + '’s phone</small>'
          : '<span data-alta-url="' + esc(url) + '"></span>') +
        '<small>' + (svg ? 'or at sign in, name + this code' : 'At sign in: name + this code') + '</small>' +
        '<big>' + esc(String(c.code).slice(0, 3) + ' ' + String(c.code).slice(3)) + '</big>' +
        '<small>Works once · until ' + esc(cuandoPausa(c.expira)) + '</small>' +
      '</div><button type="button" class="m-set-save" id="btAltaOk">Done</button>';
  }

  // enviar: "Email a new code" (al correo guardado); si no, sólo se enseña.
  async function otroCodigo(enviar) {
    const f = _ficha;
    const b = _host.querySelector(enviar ? '#btAltaMail' : '#btAltaOtra');
    if (b) { b.disabled = true; b.textContent = enviar ? 'Sending a new code…' : 'Making a new code…'; }
    const r = await A().llamar('nuevoCodigo', enviar ? { userId: f.id, enviar: true, quien: await quienSoy() } : { userId: f.id }).catch(fallo);
    if (!r || !r.ok) { _error = 'Not done: ' + ((r && r.error) || 'no answer'); return pintar(); }
    _creado = { nombre: f.nombre, lado: ladoDe(f), code: r.code, expira: r.expira, enviado: r.enviado || '', envioError: r.envioError || '' };
    _ficha = null; _vista = 'lista'; _tab = 'people';
    await cargar();
    pintar();
  }

  async function guardarPin() {
    const f = _ficha, b = _host.querySelector('#btPinGuardar');
    if (!ID().pinValido(f.pin)) { _error = 'The PIN has to be 6 digits.'; return pintar(); }
    if (b) { b.disabled = true; b.textContent = 'Saving…'; }
    const r = await A().llamar('setPerson', { userId: f.id, pin: f.pin }).catch(fallo);
    if (!r || !r.ok) { _error = 'Not saved: ' + ((r && r.error) || 'no answer'); return pintar(); }
    // El PIN nuevo se enseña como al crearlo: una vez, en la lista.
    _creado = { nombre: f.nombre, lado: ladoDe(f), pin: f.pin, locs: nombresDe(f.locs) };
    _ficha = null; _vista = 'lista'; _tab = 'people';
    await cargar();
    pintar();
  }

  async function quitar() {
    const f = _ficha;
    if (!f.borrar) { f.borrar = true; pintar(); return; }
    const b = _host.querySelector('#btQuitar');
    if (b) { b.disabled = true; b.textContent = 'Removing…'; }
    const r = await A().llamar('removePerson', { userId: f.id }).catch(fallo);
    if (!r || !r.ok) { f.borrar = false; _error = 'Not removed: ' + ((r && r.error) || 'no answer'); return pintar(); }
    aviso(f.nombre + ' can no longer sign in.');
    _ficha = null; _vista = 'lista';
    await cargar();
    pintar();
  }

  async function guardarRol() {
    const r = _rol, b = _host.querySelector('#ppRolGuardar');
    const nombre = String(r.nombre || '').trim();
    if (!nombre) { _error = 'Enter a name for the role.'; return pintar(); }
    if (b) { b.disabled = true; b.textContent = 'Saving…'; }
    const x = await A().llamar('saveRole', { key: r.key || undefined, name: nombre, perms: Array.from(r.perms) }).catch(fallo);
    if (!x || !x.ok) { _error = 'Not saved: ' + ((x && x.error) || 'no answer'); return pintar(); }
    aviso('Saved: ' + nombre + (x.people ? ' · ' + x.people + (x.people === 1 ? ' person' : ' people') : ''));
    _rol = null; _vista = 'lista'; _tab = 'roles';
    await cargar();
    pintar();
  }

  async function borrarRol() {
    const r = _rol;
    if (!r.borrar) { r.borrar = true; pintar(); return; }
    const x = await A().llamar('removeRole', { key: r.key }).catch(fallo);
    if (!x || !x.ok) { r.borrar = false; _error = 'Not removed: ' + ((x && x.error) || 'no answer'); return pintar(); }
    aviso(r.nombre + ' removed.');
    _rol = null; _vista = 'lista'; _tab = 'roles';
    await cargar();
    pintar();
  }

  // Al volver a la lista se LEE otra vez. Antes se pintaba la que se
  // trajo al entrar: una locación tocada en la ficha se guardaba (salía
  // "Saved"), pero la lista y la ficha, al reabrirla, seguían con la de
  // antes, y parecía que no se había guardado (Axel, 2026-11-13). Se
  // pinta ya con lo que había y se repinta al llegar lo del servidor.
  async function aLista() {
    _vista = 'lista'; _nuevo = null; _ficha = null; _rol = null; _cuenta = null; _error = ''; pintar();
    await cargar();
    if (_vista === 'lista') pintar();
  }

  async function montar(host, cab, volver) {
    _host = host; _cab = cab; _volver = volver;
    _vista = 'lista'; _tab = 'people'; _nuevo = null; _ficha = null; _rol = null; _cuenta = null; _creado = null; _lista = null; _error = '';
    pintar();
    await cargar();
    pintar();
  }

  window.BarStockMobileBartenders = { montar, generar };
})();
