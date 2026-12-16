#!/usr/bin/env node
/*
 * ── Que al abrir con la sesión iniciada no salga el login (2026-12-14) ──
 *
 * Axel: al abrir la app con la sesión ya iniciada se veía uno o dos
 * segundos la pantalla de entrada (correo y contraseña), a veces con el
 * teclado abierto; alguna vez tardaba tanto que empezaba a escribir y a
 * media captura entraba sola.
 *
 * La causa: el login se pinta desde el primer fotograma a propósito (si
 * no, se veía la app sin sesión) y auth.js sólo lo quitaba en el `load`
 * de la página (que espera a todo) y DESPUÉS de preguntarle a Supabase.
 *
 * Lo que se congela:
 *
 *   1. Con una sesión guardada en el equipo, el <head> pone
 *      html.auth-revisando antes del primer píxel. Sin sesión, con una
 *      llave sin refresh_token o desde el enlace de recuperación, no.
 *      Tiene tope: a los 12 s vuelve el login pase lo que pase.
 *   2. El CSS aparta la pantalla de entrada con display:none (iOS no ve
 *      su campo ni abre el teclado) y deja ver #bgLayer, el fondo.
 *   3. auth.js le pregunta a Supabase al cargarse, no en el `load`, y
 *      checkAuth recoge ESA pregunta (una sola, getUser).
 *   4. Con sesión: la app se ve y la clase se va. Sin sesión: el login
 *      vuelve a estar y la clase se va.
 *   5. Pasado el corte de medianoche, la app no asoma: se cierra la
 *      sesión sin enseñarla.
 *
 * Sin jsdom a propósito: un documento de mentira con lo justo.
 *
 *   node tools/test-login-al-abrir.js
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

function clases(ini) {
  const s = new Set(ini || []);
  return { add: (...c) => c.forEach(x => s.add(x)), remove: (...c) => c.forEach(x => s.delete(x)),
           contains: c => s.has(c),
           toggle: (c, v) => (v === undefined ? !s.has(c) : v) ? s.add(c) : s.delete(c) };
}
function almacen(datos) {
  const d = Object.assign({}, datos || {});
  return {
    get length() { return Object.keys(d).length; },
    key: i => Object.keys(d)[i] || null,
    getItem: k => (k in d ? d[k] : null),
    setItem: (k, v) => { d[k] = String(v); },
    removeItem: k => { delete d[k]; }
  };
}
const LLAVE = 'sb-lqmoftpedmbhtuzlbbuh-auth-token';
const SESION = JSON.stringify({ access_token: 'a', refresh_token: 'r', user: { email: 'x@y.z' } });

const html = leer('index.html');
const cabeza = html.slice(0, html.indexOf('</head>'));
const scripts = [...cabeza.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const codigo = scripts.find(s => /window\.__bsRevisado\s*=/.test(s)) || '';

function cabezaCorre(o) {
  const h = { classList: clases() };
  const tiempos = [];
  const w = {};
  new Function('window', 'document', 'localStorage', 'location', 'setTimeout', codigo)(
    w, { documentElement: h }, almacen(o.local), { search: o.search || '' },
    (fn, ms) => tiempos.push({ fn, ms }));
  return { h, tiempos, w };
}

grupo('1. el <head> marca la revisión sólo con sesión guardada');
{
  prueba('el script existe, en línea en el <head>', !!codigo);
  prueba('va antes que la cortina del cambio de locación',
    cabeza.indexOf('window.__bsRevisado') < cabeza.indexOf('barstock.switchingTo'));
  const con = cabezaCorre({ local: { 'barstock.loginMode': 'email', [LLAVE]: SESION } });
  prueba('con sesión: html.auth-revisando', con.h.classList.contains('auth-revisando'));
  const tope = con.tiempos.find(t => t.ms === 12000);
  prueba('con un tope de 12 s', !!tope);
  if (tope) tope.fn();
  prueba('y el tope la quita', !con.h.classList.contains('auth-revisando'));
  const sin = cabezaCorre({ local: { 'barstock.loginMode': 'email' } });
  prueba('sin sesión: nada cambia', !sin.h.classList.contains('auth-revisando') && !sin.tiempos.length);
  const rota = cabezaCorre({ local: { [LLAVE]: '{"access_token":"a"}' } });
  prueba('una llave sin refresh_token no cuenta', !rota.h.classList.contains('auth-revisando'));
  const reset = cabezaCorre({ local: { [LLAVE]: SESION }, search: '?reset=1&email=a%40b.c' });
  prueba('desde el enlace de recuperación, el login se ve', !reset.h.classList.contains('auth-revisando'));
}

grupo('2. el CSS aparta el login sin sacar el teclado y deja el fondo');
{
  const css = leer('styles/auth.css');
  prueba('display:none, no visibility',
    /html\.auth-revisando\s+#authOverlay\s*\{\s*display:\s*none\s*!important;?\s*\}/.test(css));
  const r = css.match(/html\.auth-revisando\s+body\.auth-locked\s*>\s*#bgLayer([^{]*)\{([^}]*)\}/);
  prueba('#bgLayer, visible', !!r && /visibility:\s*visible\s*!important/.test(r[2]));
  prueba('con los dos :not que le ganan a la regla de auth-locked',
    !!r && /:not\(#authOverlay\)/.test(r[1]) && /:not\(#locCurtain\)/.test(r[1]));
  prueba('el index pide la hoja nueva', /styles\/auth\.css\?v=login25/.test(html));
  prueba('y auth.js nuevo', /src\/auth\.js\?v=gate14/.test(html));
}

// ── auth.js en un documento de mentira ─────────────────────────────────
function authCorre(o) {
  o = o || {};
  const h = { classList: clases(o.revisando === false ? [] : ['auth-revisando']) };
  const body = { classList: clases(['auth-locked']), style: {} };
  const overlay = { classList: clases() };
  const els = { authOverlay: overlay };
  const alCargar = [];
  const tiempos = [];
  const preguntas = [];
  let salidas = 0, recargas = 0;
  let resolver;
  const cliente = {
    auth: {
      getUser: () => { const p = new Promise(r => { resolver = r; }); preguntas.push(p); return p; },
      signOut: async () => { salidas++; return {}; }
    }
  };
  const doc = {
    documentElement: h, body,
    getElementById: id => els[id] || null,
    addEventListener() {}, hidden: false
  };
  const w = {
    BARSTOCK_CONFIG: { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'k', ADMIN_EMAIL: 'admin@x' },
    supabase: {},
    BarStockSupabase: { getClient: () => cliente },
    BarStockSessionCutoff: o.cutoff,
    addEventListener: (t, fn) => { if (t === 'load') alCargar.push(fn); },
    scrollTo() {}
  };
  const loc = { search: o.search || '', pathname: '/', reload: () => { recargas++; } };
  const ctx = {
    window: w, document: doc, location: loc, console: { log() {}, error() {} },
    localStorage: almacen(), history: { replaceState() {} },
    setTimeout: (fn, ms) => { tiempos.push({ fn, ms }); return 0; },
    setInterval: () => 0, URLSearchParams, Promise, JSON, Date, Number, String
  };
  vm.createContext(ctx);
  vm.runInContext(leer('src/auth.js'), ctx);
  return {
    h, body, overlay, preguntas, tiempos,
    cargar: () => alCargar.forEach(fn => fn()),
    contestar: v => resolver(v),
    salidas: () => salidas, recargas: () => recargas
  };
}
const esperar = () => new Promise(r => setImmediate(r));
async function hastaCheck(e) {
  e.cargar();
  const t = e.tiempos.find(x => x.ms === 100);
  if (t) t.fn();
  await esperar();
}

(async () => {
grupo('3. la pregunta sale al cargar auth.js, y checkAuth recoge esa');
{
  const e = authCorre();
  prueba('getUser ya salió antes del load', e.preguntas.length === 1);
  await hastaCheck(e);
  prueba('checkAuth no pregunta otra vez', e.preguntas.length === 1, 'preguntas: ' + e.preguntas.length);
  const r = authCorre({ search: '?reset=1' });
  prueba('desde el enlace de recuperación no pregunta', r.preguntas.length === 0);
}

grupo('4. con sesión entra; sin sesión vuelve el login');
{
  const e = authCorre();
  await hastaCheck(e);
  prueba('mientras no contesta, sigue revisando y tapado',
    e.h.classList.contains('auth-revisando') && e.body.classList.contains('auth-locked'));
  e.contestar({ data: { user: { email: 'x@y.z' } }, error: null });
  await esperar();
  prueba('con sesión: la app se ve', !e.body.classList.contains('auth-locked') && e.overlay.classList.contains('auth-ok'));
  prueba('y la revisión se quita', !e.h.classList.contains('auth-revisando'));

  const n = authCorre();
  await hastaCheck(n);
  n.contestar({ data: { user: null }, error: { message: 'Auth session missing!' } });
  await esperar();
  prueba('sin sesión: la app sigue tapada', n.body.classList.contains('auth-locked'));
  prueba('el login está', !n.overlay.classList.contains('auth-ok'));
  prueba('y la revisión se quita (el login vuelve a verse)', !n.h.classList.contains('auth-revisando'));

  const f = authCorre();
  await hastaCheck(f);
  f.contestar(Promise.reject(new Error('red')));
  await esperar(); await esperar();
  prueba('si Supabase falla: login, como siempre',
    f.body.classList.contains('auth-locked') && !f.h.classList.contains('auth-revisando'));
}

grupo('5. pasado el corte de medianoche la app no asoma');
{
  const C = {
    empezar: () => ({ corte: 0, ultimaAntes: null }),
    resolver: (est) => ({ cerrar: true, estado: est }),
    actividad: (est) => est
  };
  const e = authCorre({ cutoff: C });
  await hastaCheck(e);
  e.contestar({ data: { user: { email: 'x@y.z' } }, error: null });
  await esperar(); await esperar();
  prueba('la app no se enseña', e.body.classList.contains('auth-locked') && !e.overlay.classList.contains('auth-ok'));
  prueba('se cierra la sesión y recarga', e.salidas() === 1 && e.recargas() === 1);

  const C2 = Object.assign({}, C, { resolver: (est) => ({ cerrar: false, estado: est }) });
  const g = authCorre({ cutoff: C2 });
  await hastaCheck(g);
  g.contestar({ data: { user: { email: 'x@y.z' } }, error: null });
  await esperar();
  prueba('antes del corte entra como siempre', !g.body.classList.contains('auth-locked') && g.salidas() === 0);
}

console.log('\n' + ok + ' ok, ' + mal + ' mal\n');
process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
