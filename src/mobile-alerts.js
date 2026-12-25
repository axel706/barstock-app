(() => {
  if (window.BarStockMobileAlerts) return;

  // ── Avisos al teléfono: More › Notifications › Alerts ────────────────
  //
  // Axel, 2026-12-13, la lámina de las cuatro opciones: "TODAS! LO
  // AMEEEEE". Cada persona enciende los avisos en SU teléfono y elige qué
  // le llega:
  //   A · un producto que se acaba antes de la próxima entrega (8 AM)
  //   B · el resumen de la mañana por locación (8 AM)
  //   C · el día de pedido de cada proveedor (8 AM)
  //   D · lo que se vende muy por encima esta noche (durante el servicio)
  // Quien los manda es el servidor (lib/push.js, lib/push-cron.js); esto
  // sólo enciende, apaga, guarda lo elegido y prueba.
  //
  // El service worker (/sw.js) se registra AQUÍ y sólo al encenderlos:
  // quien nunca los enciende sigue sin service worker, como hasta hoy.
  //
  // También es quien abre lo que el aviso dice al tocarlo (?alert=… al
  // arrancar, o el mensaje del service worker con la app ya abierta).

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const M = () => window.BarStockMobile;
  const toast = (t) => { const T = window.BarStockToast; if (T && T.show) try { T.show(t); } catch (e) {} };

  // Lo mismo que muestra la lámina, en el mismo orden.
  const TIPOS = [
    { k: 'A', n: 'Runs out before next delivery', s: 'One per product, 8:00 AM' },
    { k: 'B', n: 'Morning summary', s: 'One per location, 8:00 AM' },
    { k: 'C', n: 'Order day reminder', s: 'Morning of each vendor’s order day' },
    { k: 'D', n: 'Selling fast tonight', s: 'During service, when a product sells far above usual' }
  ];
  const QUIEN = [['admins', 'Admins'], ['orders', 'Anyone who orders'], ['everyone', 'Everyone']];
  // Una prueba de cada tipo (Axel, 2026-12-13), más la simple.
  const PRUEBAS = [['A', 'A product'], ['B', 'Summary'], ['C', 'Order day'], ['D', 'Selling fast'], ['L', 'Selling fast list'], ['T', 'Simple']];
  // Los de fábrica (lámina): A y C encendidos; B y D, apagados.
  const DE_FABRICA = ['A', 'C'];
  const SILENCIO = { start: '01:00', end: '07:30' };

  let _host = null;
  let _est = null;          // lo que devuelve 'estado'
  let _sub = null;          // PushSubscription de este teléfono, o null
  let _kinds = DE_FABRICA.slice();
  let _locs = null;         // Set de location_id elegidas
  let _ocupado = false, _error = '', _prueba = 'A';
  let _guardar = null;      // temporizador del guardado al tocar

  // ── ¿Este teléfono puede? ────────────────────────────────────────
  const esIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent || '') ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const instalada = () => !!(navigator.standalone ||
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches));
  const soporta = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  function impedimento() {
    // En el iPhone, sólo la app de la pantalla de inicio recibe avisos
    // (iOS 16.4 o más): en Safari ni existe PushManager.
    if (esIOS() && !instalada()) return 'On iPhone, alerts only work in BarStock on the Home Screen. In Safari tap Share, then Add to Home Screen, and open BarStock from there. iOS 16.4 or newer.';
    if (!soporta()) return 'This browser can’t receive alerts. On iPhone use BarStock from the Home Screen; on Android or a computer, use Chrome.';
    if (Notification.permission === 'denied') return 'Notifications are blocked for BarStock on this phone. Turn them on in the phone’s Settings › Notifications › BarStock, then come back.';
    return '';
  }

  // ── El servidor ──────────────────────────────────────────────────
  async function api(action, params) {
    const S = window.BarStockSupabase;
    const client = S && S.getClient && S.getClient();
    const { data } = client ? await client.auth.getSession() : { data: null };
    const token = (data && data.session && data.session.access_token) || '';
    const r = await fetch('/api/integrations?provider=push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ action, params: params || {} })
    });
    let j = null;
    try { j = await r.json(); } catch (e) { j = null; }
    return j || { ok: false, error: 'The server did not answer (' + r.status + ').' };
  }

  async function suscripcionActual() {
    if (!soporta()) return null;
    try {
      const reg = await navigator.serviceWorker.getRegistration('/');
      return reg ? await reg.pushManager.getSubscription() : null;
    } catch (e) { return null; }
  }

  // La llave pública VAPID (base64url) → los bytes que pide subscribe().
  function bytes(b64) {
    const p = '='.repeat((4 - b64.length % 4) % 4);
    const s = atob((b64 + p).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(s, c => c.charCodeAt(0));
  }

  async function cargar() {
    _sub = await suscripcionActual();
    const e = await api('estado', { endpoint: _sub ? _sub.endpoint : '' });
    _est = e && e.ok ? e : null;
    _error = e && e.ok ? '' : ((e && e.error) || 'Could not load alerts.');
    const mia = _est && _est.mia;
    // Un teléfono suscrito que el servidor ya no tiene (lo borró por
    // muerto, u otra cuenta): para la pantalla, apagado.
    if (_sub && !mia) _sub = null;
    _kinds = mia && Array.isArray(mia.kinds) ? mia.kinds.slice() : DE_FABRICA.slice();
    const puedo = ((_est && _est.locaciones) || []).filter(l => l.puede).map(l => l.id);
    _locs = new Set(mia && Array.isArray(mia.locations) ? mia.locations.filter(id => puedo.indexOf(id) >= 0) : puedo);
  }

  // "Today 8:02 AM", "Sun 6:14 PM", en la hora de Nueva York.
  function horaRun(iso) {
    const t = Date.parse(iso);
    if (!isFinite(t)) return '';
    const tz = 'America/New_York';
    const dia = (x) => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(x));
    const h = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(new Date(t));
    return (dia(t) === dia(Date.now()) ? 'Today' : new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' }).format(new Date(t))) + ' ' + h;
  }

  // ── Pintar ───────────────────────────────────────────────────────
  const sw = (on, attrs, off) =>
    '<button type="button" class="m-pp-sw' + (on ? ' on' : '') + '" role="switch" aria-checked="' + !!on + '"' +
    (off ? ' disabled' : '') + ' ' + attrs + '><i></i></button>';

  function cabecera() {
    const m = M();
    if (m && m.enBanda && m.enBanda('Alerts', '', '')) {
      if (m.alVolverBanda) m.alVolverBanda(aNotif);
      return '';
    }
    return m && m.cabecera ? m.cabecera({ volverA: 'Notifications', titulo: 'Alerts' }) : '<div class="m-inv-t">Alerts</div>';
  }

  function pintar() {
    if (!_host) return;
    const caja = _host;
    if (!_est && !_error) { caja.innerHTML = cabecera() + '<div class="m-ipie">Loading…</div>'; enganchar(); return; }
    const on = !!_sub;
    const no = impedimento();
    const falta = _est && _est.falta;
    const locs = (_est && _est.locaciones) || [];
    const varias = locs.length > 1;
    let h = cabecera();

    h += '<div class="m-lab">THIS PHONE</div>' +
      '<div class="m-pp-lista"><div class="m-pp-perm"><span>' + (on ? 'Alerts are on' : 'Alerts are off') +
        '<small>' + (on ? 'They arrive on this phone, even with BarStock closed.' : 'Not on yet. The phone asks once when you turn them on.') + '</small></span>' +
        '<em class="m-al-est' + (on ? ' on' : '') + '">' + (on ? 'On' : 'Off') + '</em></div></div>';

    if (_error) h += '<div class="m-al-nota">' + esc(_error) + '</div>';
    if (falta === 'keys') h += '<div class="m-al-nota">Alerts aren’t set up on the server yet (the alert keys are missing).</div>';
    else if (falta === 'table') h += '<div class="m-al-nota">Alerts aren’t set up in Supabase yet (migration 058).</div>';
    if (no && !on) h += '<div class="m-al-nota">' + esc(no) + '</div>';

    h += '<div class="m-lab">WHAT TO SEND</div><div class="m-pp-lista">' +
      TIPOS.map(t => '<div class="m-pp-perm"><span>' + esc(t.n) + '<small>' + esc(t.k + ' · ' + t.s) + '</small></span>' +
        sw(_kinds.indexOf(t.k) >= 0, 'data-k="' + t.k + '"', _ocupado) + '</div>').join('') + '</div>';

    if (locs.length) {
      h += '<div class="m-lab">LOCATIONS</div><div class="m-pp-lista">' +
        locs.map(l => '<div class="m-pp-perm' + (l.puede ? '' : ' gris') + '"><span>' + esc(l.name) +
          (l.puede ? '' : '<small>' + esc(l.who === 'admins' ? 'Only admins can turn alerts on here' : 'Only people who order can turn alerts on here') + '</small>') +
          '</span>' + sw(l.puede && _locs.has(l.id), 'data-l="' + esc(l.id) + '"', _ocupado || !l.puede) + '</div>').join('') +
        '<div class="m-pp-perm"><span>Quiet hours<small>Nothing buzzes in this window</small></span><span class="m-al-q">1:00 – 7:30 AM</span></div>' +
        '</div>';
    } else if (_est) {
      h += '<div class="m-al-nota">Your account has no locations linked yet, so there is nothing to send alerts about.</div>';
    }

    if (_est && _est.admin && locs.length) {
      h += '<div class="m-lab">WHO CAN TURN THEM ON</div>' +
        locs.map(l => (varias ? '<div class="m-al-loc">' + esc(l.name) + '</div>' : '') +
          '<div class="m-seg m-al-seg">' + QUIEN.map(([k, n]) =>
            '<button type="button" class="' + (l.who === k ? 'on' : '') + '" data-w="' + k + '" data-wl="' + esc(l.id) + '"' + (_ocupado ? ' disabled' : '') + '>' + esc(n) + '</button>').join('') +
          '</div>').join('');
    }

    // Qué manda "Send a test alert": un producto real o el resumen real de
    // hoy (como llegarían a las 8 AM), o la prueba simple.
    if (on) {
      h += '<div class="m-lab">TEST ALERT</div><div class="m-seg m-al-seg m-al-pr">' + PRUEBAS.map(([k, n]) =>
        '<button type="button" class="' + (_prueba === k ? 'on' : '') + '" data-t="' + k + '"' + (_ocupado ? ' disabled' : '') + '>' + esc(n) + '</button>').join('') +
        '</div>';
    }

    // Lo que hicieron las corridas automáticas (Axel, 2026-12-13: "Sí,
    // agrégalo"): mande algo o no, cada una deja su fila con la hora y qué
    // pasó. Si falta una hora, esa corrida no pasó.
    const runs = (_est && _est.corridas) || [];
    if (on || runs.length) {
      h += '<div class="m-lab">AUTOMATIC CHECKS</div><div class="m-pp-lista">' +
        (runs.length ? runs.map(r => '<div class="m-pp-perm"><span>' + esc(horaRun(r.at) + ' · ' + (r.run === 'service' ? 'Selling fast' : 'Morning')) +
          (varias && r.local ? ' · ' + esc(r.local) : '') + '<small>' + esc(r.nota || '') + '</small></span>' +
          '<em class="m-al-est' + (r.enviados ? ' on' : '') + '">' + (r.enviados ? esc(String(r.enviados)) + ' sent' : 'None') + '</em></div>').join('')
          : '<div class="m-pp-perm"><span>No checks yet<small>Mornings at 8:00 AM; selling fast every hour from 6 to 10 PM</small></span></div>') +
        '</div>';
    }

    if (on) h += '<button type="button" class="m-al-off" id="alOff"' + (_ocupado ? ' disabled' : '') + '>Turn off on this phone</button>';

    const bloqueado = _ocupado || !!falta || !_est || (!on && !!no);
    h += '<div class="m-tx-hueco"></div><button type="button" class="m-set-save" id="alGo"' + (bloqueado ? ' disabled' : '') + '>' +
      '<i class="ti ' + (on ? 'ti-send' : 'ti-bell-ringing') + '" aria-hidden="true"></i>' +
      (_ocupado ? 'One moment…' : on ? 'Send a test alert' : 'Turn on alerts') + '</button>';

    caja.innerHTML = h;
    enganchar();
  }

  function enganchar() {
    const caja = _host;
    if (!caja) return;
    const at = caja.querySelector('#mAtras');
    if (at) at.onclick = aNotif;
    caja.querySelectorAll('[data-k]').forEach(b => { b.onclick = () => alternar(_kinds, b.dataset.k); });
    caja.querySelectorAll('[data-l]').forEach(b => { b.onclick = () => alternarLoc(b.dataset.l); });
    caja.querySelectorAll('[data-w]').forEach(b => { b.onclick = () => quien(b.dataset.wl, b.dataset.w); });
    caja.querySelectorAll('[data-t]').forEach(b => { b.onclick = () => { _prueba = b.dataset.t; pintar(); }; });
    const go = caja.querySelector('#alGo');
    if (go) go.onclick = () => (_sub ? probar() : encender());
    const off = caja.querySelector('#alOff');
    if (off) off.onclick = apagar;
  }

  // ── Lo que hace cada toque ───────────────────────────────────────
  function alternar(lista, k) {
    const i = lista.indexOf(k);
    if (i >= 0) lista.splice(i, 1); else lista.push(k);
    pintar();
    guardarLuego();
  }
  function alternarLoc(id) {
    if (_locs.has(id)) _locs.delete(id); else _locs.add(id);
    pintar();
    guardarLuego();
  }
  // Encendidos, cada cambio se guarda solo (sin botón Save): medio
  // segundo después del último toque, para no mandar uno por toque.
  function guardarLuego() {
    if (!_sub) return;
    clearTimeout(_guardar);
    _guardar = setTimeout(guardar, 500);
  }
  async function guardar() {
    if (!_sub) return false;
    const r = await api('guardar', { subscription: _sub.toJSON(), locations: [..._locs], kinds: _kinds, quiet: SILENCIO });
    if (!r.ok) toast(r.error || 'Could not save.');
    return !!r.ok;
  }

  async function encender() {
    if (_ocupado) return;
    // El permiso, PRIMERO y sin nada antes: iOS sólo lo pregunta dentro
    // del toque, y cualquier espera antes lo pierde.
    let permiso;
    try { permiso = await Notification.requestPermission(); } catch (e) { permiso = Notification.permission; }
    if (permiso !== 'granted') { toast('Notifications were not allowed.'); pintar(); return; }
    _ocupado = true; pintar();
    try {
      if (!_est || !_est.publicKey) throw new Error('Alerts aren’t set up on the server yet.');
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(_est.publicKey) });
      _sub = sub;
      if (!_locs.size) ((_est && _est.locaciones) || []).filter(l => l.puede).forEach(l => _locs.add(l.id));
      const ok = await guardar();
      if (!ok) { try { await sub.unsubscribe(); } catch (e) {} _sub = null; }
      else toast('Alerts are on for this phone.');
    } catch (e) {
      _sub = null;
      toast(String((e && e.message) || e));
    }
    _ocupado = false;
    pintar();
  }

  async function probar() {
    if (_ocupado || !_sub) return;
    _ocupado = true; pintar();
    const r = await api('prueba', { endpoint: _sub.endpoint, kind: _prueba, locationId: await locacionActual() });
    toast(r.ok ? (_prueba === 'T' ? 'Test alert sent. It should arrive in a few seconds.' : 'Sent: ' + (r.title || 'alert') + (r.nota ? ' (' + r.nota + ')' : '') + '.') : (r.error || 'Could not send the test.'));
    _ocupado = false; pintar();
  }

  async function apagar() {
    if (_ocupado || !_sub) return;
    _ocupado = true; pintar();
    const ep = _sub.endpoint;
    const r = await api('apagar', { endpoint: ep });
    if (r.ok) {
      try { await _sub.unsubscribe(); } catch (e) {}
      _sub = null;
      toast('Alerts are off for this phone.');
    } else toast(r.error || 'Could not turn alerts off.');
    _ocupado = false; pintar();
  }

  async function quien(locId, who) {
    if (_ocupado || !_est) return;
    const l = (_est.locaciones || []).find(x => x.id === locId);
    if (!l || l.who === who) return;
    _ocupado = true; pintar();
    const r = await api('quien', { locationId: locId, who });
    if (r.ok) { await cargar(); } else toast(r.error || 'Could not save.');
    _ocupado = false; pintar();
  }

  // ── Entrar y salir ───────────────────────────────────────────────
  // Atrás vuelve al panel de Notifications, que es de donde se llega.
  function aNotif() {
    const m = M();
    if (m && m.ir) m.ir('more');
    const N = window.BarStockMobileNotif;
    if (N && N.abrir) setTimeout(() => N.abrir(), 60);
  }

  async function montar(host) {
    _host = host;
    _est = null; _error = '';
    pintar();
    try { await cargar(); } catch (e) { _error = String((e && e.message) || e); }
    if (_host === host) pintar();
  }

  function abrir() {
    const m = M();
    if (m && m.ir) m.ir('alerts');
  }

  // Para la fila del panel de Notifications: On u Off, sin preguntar al
  // servidor (es sólo lo que dice este teléfono).
  async function encendidas() { return !!(await suscripcionActual()); }

  // ── Al tocar un aviso ────────────────────────────────────────────
  //
  // El aviso trae /?alert=runout|order|test&loc=…&item=…&vendor=…
  //   runout → Running out (y baja hasta ese producto, si viene)
  //   order  → Orders de ese proveedor
  //   trends → More › Trends (el resumen del lunes, si algo empezó a subir)
  // Si el aviso es de otra locación, primero se cambia a ella: cambiar
  // recarga la página, así que el destino se deja anotado y se retoma
  // al volver a arrancar.
  const PENDIENTE = 'barstock.alertPending';

  function leerAviso(url) {
    try {
      const u = new URL(url, location.origin);
      const tipo = u.searchParams.get('alert');
      if (!tipo) return null;
      return { tipo, loc: u.searchParams.get('loc') || '', item: u.searchParams.get('item') || '', vendor: u.searchParams.get('vendor') || '' };
    } catch (e) { return null; }
  }

  async function locacionActual() {
    const P = window.BarStockParIntelligence;
    try { return P && P.fetchLocationId ? await P.fetchLocationId() : null; } catch (e) { return null; }
  }

  // Espera a que el armazón del teléfono esté montado (hasta ~15 s).
  function listo(n) {
    return new Promise(ok => {
      let k = 0;
      const mira = () => {
        if (document.getElementById('mScreens') && M() && M().ir) return ok(true);
        if (k++ > (n || 50)) return ok(false);
        setTimeout(mira, 300);
      };
      mira();
    });
  }

  async function irAlAviso(a) {
    if (!a || a.tipo === 'test') return;
    if (!(await listo())) return;
    if (a.loc) {
      const aqui = await locacionActual();
      if (aqui && aqui !== a.loc) {
        const LA = window.BarStockLocationAccess;
        try {
          const lista = LA && LA.getAllowedLocations ? await LA.getAllowedLocations() : [];
          const f = (lista || []).find(x => x && x.locationId === a.loc);
          const nombre = f && f.name;
          if (nombre && LA.setActiveLocationName) {
            try { sessionStorage.setItem(PENDIENTE, JSON.stringify(a)); } catch (e) {}
            LA.setActiveLocationName(nombre);
            return;
          }
        } catch (e) { /* sin cambiar: se abre aquí */ }
      }
    }
    if (a.tipo === 'order' && a.vendor) {
      const O = window.BarStockMobileOrders;
      if (O && O.abrirVendor) O.abrirVendor(a.vendor);
      return;
    }
    if (a.tipo === 'trends') {
      if (window.BarStockMobileTrends) window.BarStockMobileTrends.abrir();
      return;
    }
    if (a.tipo === 'runout') {
      const R = window.BarStockRunningOutReview;
      if (R && R.abrir) {
        await R.abrir();
        if (a.item) bajarA(a.item, 0);
      } else if (M() && M().ir) M().ir('home');
    }
  }

  // Baja hasta la tarjeta del producto cuando la pantalla ya la pintó.
  function bajarA(item, k) {
    const sel = '.m-ro [data-item="' + (window.CSS && CSS.escape ? CSS.escape(item) : item.replace(/"/g, '\\"')) + '"]';
    const el = document.querySelector(sel);
    if (el) {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      el.classList.add('m-al-marca');
      setTimeout(() => el.classList.remove('m-al-marca'), 2400);
      return;
    }
    if (k < 20) setTimeout(() => bajarA(item, k + 1), 300);
  }

  function alArrancar() {
    // Lo que quedó anotado antes de cambiar de locación.
    let pend = null;
    try { pend = JSON.parse(sessionStorage.getItem(PENDIENTE) || 'null'); sessionStorage.removeItem(PENDIENTE); } catch (e) { pend = null; }
    const a = leerAviso(location.href);
    if (a) {
      // Se quita de la dirección: recargar no debe volver a abrirlo.
      try {
        const u = new URL(location.href);
        ['alert', 'loc', 'item', 'vendor'].forEach(k => u.searchParams.delete(k));
        history.replaceState(history.state, '', u.pathname + (u.search ? u.search : '') + u.hash);
      } catch (e) {}
    }
    const destino = a || pend;
    if (destino) irAlAviso(Object.assign({}, destino, a ? {} : { loc: '' }));
    if (soporta()) {
      navigator.serviceWorker.addEventListener('message', (ev) => {
        const u = ev && ev.data && ev.data.barstockAlert;
        if (u) irAlAviso(leerAviso(u));
      });
    }
  }

  function registrar() {
    if (!M()) return;
    M().register({
      id: 'alerts', icon: 'ti-bell-ringing', label: 'Alerts', tab: false,
      mount: montar,
      show(host) { montar(host); },
      atras(host, hacerlo) { if (hacerlo) aNotif(); return true; }
    });
  }

  function arrancar() { registrar(); alArrancar(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arrancar);
  else arrancar();

  window.BarStockMobileAlerts = { abrir, encendidas, leerAviso, impedimento, TIPOS, DE_FABRICA,
    _estado: () => ({ est: _est, sub: !!_sub, kinds: _kinds.slice(), locs: _locs ? [..._locs] : null, ocupado: _ocupado }) };
})();
