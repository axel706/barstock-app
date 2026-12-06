#!/usr/bin/env node
/*
 * ── Que la base sepa quién pregunta (src/sesion-rest.js) ─────────────
 *
 * Fase 0, paso 1 (Axel, 2026-12-05): las peticiones a PostgREST que salen
 * con la llave pública salen con la sesión de quien entró, para que un
 * día las políticas puedan decir "sólo tus locaciones". Lo que se protege:
 *
 *   1. Con la llave pública y una sesión vigente, sale con la sesión; la
 *      llave sigue en `apikey`.
 *   2. Sin sesión, o con la sesión caducada, sale como hoy.
 *   3. No toca lo demás: otro servidor, /api/, /auth/, ni lo que ya lleva
 *      otra Authorization (supabase-js con su sesión).
 *   4. Si la base la niega con la sesión, se repite una vez con la llave
 *      (nada deja de funcionar), salvo el 403 del candado del invitado.
 *   5. No cambia el objeto de cabeceras de quien llama.
 *   6. Carga justo después de guest.js y antes de supabase-client.js.
 *   7. Con la sesión caducada pero renovable, espera a que supabase-js la
 *      renueve y sale con la nueva: con RLS, la llave pública leería
 *      vacío y escribiría "OK" sin escribir. Una sola renovación para
 *      todas a la vez; si no sale (error o tope), la llave como antes, y
 *      no se vuelve a esperar en un rato.
 *
 *   node tools/test-sesion-rest.js
 */
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

const URL_DB = 'https://db.test', KEY = 'llave-publica';
function montar({ sesion, respuestas, guest, cliente, tope } = {}) {
  const almacen = {};
  if (sesion) almacen['sb-db-auth-token'] = JSON.stringify(sesion);
  const llamadas = [];
  const cola = (respuestas || []).slice();
  const w = {
    BARSTOCK_CONFIG: { SUPABASE_URL: URL_DB, SUPABASE_KEY: KEY },
    fetch: async (u, o) => { llamadas.push({ u: String(u), o }); const st = cola.length ? cola.shift() : 200; return { status: st, ok: st < 300 }; },
    BarStockGuest: guest ? { activo: () => true } : undefined,
    BarStockSupabase: cliente ? { getClient: () => cliente } : undefined
  };
  // El tope de espera, sin esperarlo de verdad: `tope` dice si salta.
  const st = (fn, ms) => { if (tope) Promise.resolve().then(fn); return 0; };
  const ls = {
    get length() { return Object.keys(almacen).length; },
    key: i => Object.keys(almacen)[i],
    getItem: k => (k in almacen ? almacen[k] : null)
  };
  new Function('window', 'localStorage', 'Headers', 'URL', 'console', 'setTimeout', leer('src/sesion-rest.js'))(w, ls, Headers, URL, { warn() {} }, st);
  return { w, llamadas };
}
const vigente = { access_token: 'TOKEN-USUARIO', expires_at: Math.floor(Date.now() / 1000) + 3600 };
const caducada = { access_token: 'TOKEN-VIEJO', expires_at: Math.floor(Date.now() / 1000) + 10 };
const renovable = Object.assign({ refresh_token: 'R' }, caducada);
const nueva = { access_token: 'TOKEN-NUEVO', expires_at: Math.floor(Date.now() / 1000) + 3600 };
function clienteQue(respuesta) {
  const c = { veces: 0, auth: { getSession: () => { c.veces++; return respuesta(); } } };
  return c;
}
const auth = (o) => new Headers(o.headers).get('Authorization');
const cab = () => ({ apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' });

(async () => {
  grupo('1. la llave pública sale con la sesión');
  {
    const { w, llamadas } = montar({ sesion: vigente });
    await w.fetch(URL_DB + '/rest/v1/inventory_items?select=*', { headers: cab() });
    prueba('Authorization lleva la sesión', auth(llamadas[0].o) === 'Bearer TOKEN-USUARIO', auth(llamadas[0].o));
    prueba('y apikey sigue siendo la llave', new Headers(llamadas[0].o.headers).get('apikey') === KEY);
    prueba('lo cuenta', w.BarStockSesionRest.stats().sesion === 1);
    const h = new Headers(cab());
    await w.fetch(URL_DB + '/rest/v1/locations', { method: 'POST', headers: h, body: '{}' });
    prueba('también con un objeto Headers, y conserva método y cuerpo',
      auth(llamadas[1].o) === 'Bearer TOKEN-USUARIO' && llamadas[1].o.method === 'POST' && llamadas[1].o.body === '{}');
    // Lo crudo de supabase-js en versiones viejas: { currentSession }.
    const { w: w2, llamadas: l2 } = montar({ sesion: { currentSession: vigente } });
    await w2.fetch(URL_DB + '/rest/v1/x', { headers: cab() });
    prueba('lee también la forma vieja de la sesión', auth(l2[0].o) === 'Bearer TOKEN-USUARIO');
  }

  grupo('2. sin sesión vigente, como hoy');
  {
    const { w, llamadas } = montar({});
    await w.fetch(URL_DB + '/rest/v1/x', { headers: cab() });
    prueba('sin sesión: la llave', auth(llamadas[0].o) === 'Bearer ' + KEY);
    const { w: w2, llamadas: l2 } = montar({ sesion: caducada });
    await w2.fetch(URL_DB + '/rest/v1/x', { headers: cab() });
    prueba('a menos de 30 s de caducar: la llave (no un "JWT expired")', auth(l2[0].o) === 'Bearer ' + KEY);
  }

  grupo('3. lo demás no se toca');
  {
    const { w, llamadas } = montar({ sesion: vigente });
    await w.fetch('https://otro.test/rest/v1/x', { headers: cab() });
    await w.fetch('/api/integrations', { headers: { Authorization: 'Bearer ' + KEY } });
    await w.fetch(URL_DB + '/auth/v1/token', { headers: cab() });
    await w.fetch(URL_DB + '/rest/v1/x', { headers: { apikey: KEY, Authorization: 'Bearer OTRO' } });
    await w.fetch(URL_DB + '/rest/v1/x');
    prueba('otro servidor', auth(llamadas[0].o) === 'Bearer ' + KEY);
    prueba('/api/', auth(llamadas[1].o) === 'Bearer ' + KEY);
    prueba('/auth/', auth(llamadas[2].o) === 'Bearer ' + KEY);
    prueba('lo que ya lleva su sesión (supabase-js)', auth(llamadas[3].o) === 'Bearer OTRO');
    prueba('sin cabeceras, tal cual', llamadas[4].o === undefined);
  }

  grupo('4. si la base la niega con la sesión, se repite con la llave');
  {
    const { w, llamadas } = montar({ sesion: vigente, respuestas: [403, 200] });
    const r = await w.fetch(URL_DB + '/rest/v1/x', { headers: cab() });
    prueba('dos llamadas: la sesión y luego la llave',
      llamadas.length === 2 && auth(llamadas[0].o) === 'Bearer TOKEN-USUARIO' && auth(llamadas[1].o) === 'Bearer ' + KEY);
    prueba('devuelve la segunda', r.status === 200);
    prueba('y lo apunta', w.BarStockSesionRest.stats().vuelta === 1);
    const { w: w2, llamadas: l2 } = montar({ sesion: vigente, respuestas: [401, 200] });
    await w2.fetch(URL_DB + '/rest/v1/x', { headers: cab() });
    prueba('también con 401', l2.length === 2);
    const { w: w3, llamadas: l3 } = montar({ sesion: vigente, respuestas: [500] });
    const r3 = await w3.fetch(URL_DB + '/rest/v1/x', { headers: cab() });
    prueba('otro error no se repite', l3.length === 1 && r3.status === 500);
    const { w: w4, llamadas: l4 } = montar({ sesion: vigente, respuestas: [403], guest: true });
    await w4.fetch(URL_DB + '/rest/v1/x', { method: 'POST', headers: cab() });
    prueba('el 403 del candado del invitado no se repite', l4.length === 1);
  }

  grupo('5. el objeto de quien llama no cambia');
  {
    const { w } = montar({ sesion: vigente });
    const h = cab();
    const o = { headers: h };
    await w.fetch(URL_DB + '/rest/v1/x', o);
    prueba('sus cabeceras siguen con la llave', h.Authorization === 'Bearer ' + KEY && o.headers === h);
  }

  grupo('6. el orden de carga');
  {
    const idx = leer('index.html');
    const pos = (f) => idx.indexOf('src/' + f);
    prueba('index.html lo carga', pos('sesion-rest.js') > 0);
    prueba('después de guest.js y antes de supabase-client.js',
      pos('guest.js') < pos('sesion-rest.js') && pos('sesion-rest.js') < pos('supabase-client.js'));
  }

  grupo('7. sesión caducada pero renovable: se espera la nueva, no la llave');
  {
    const cli = clienteQue(() => Promise.resolve({ data: { session: nueva } }));
    const { w, llamadas } = montar({ sesion: renovable, cliente: cli });
    await Promise.all([
      w.fetch(URL_DB + '/rest/v1/locations?select=id', { headers: cab() }),
      w.fetch(URL_DB + '/rest/v1/locations?id=eq.1', { method: 'PATCH', headers: cab(), body: '{}' })
    ]);
    prueba('las dos salen con la sesión renovada',
      llamadas.length === 2 && llamadas.every(l => auth(l.o) === 'Bearer TOKEN-NUEVO'), llamadas.map(l => auth(l.o)).join(', '));
    prueba('una sola renovación para las dos', cli.veces === 1, cli.veces);
    prueba('lo apunta', w.BarStockSesionRest.stats().renovada === 1 && w.BarStockSesionRest.stats().llave === 0);
  }
  {
    const cli = clienteQue(() => Promise.resolve({ data: { session: null }, error: { message: 'Invalid Refresh Token' } }));
    const { w, llamadas } = montar({ sesion: renovable, cliente: cli });
    await w.fetch(URL_DB + '/rest/v1/x', { headers: cab() });
    prueba('si no se renueva: la llave, como antes', auth(llamadas[0].o) === 'Bearer ' + KEY);
    await w.fetch(URL_DB + '/rest/v1/x', { headers: cab() });
    prueba('y no vuelve a esperar enseguida', cli.veces === 1 && auth(llamadas[1].o) === 'Bearer ' + KEY, cli.veces);
    prueba('lo apunta', w.BarStockSesionRest.stats().sinRenovar === 1);
  }
  {
    const cli = clienteQue(() => Promise.reject(new Error('red')));
    const { w, llamadas } = montar({ sesion: renovable, cliente: cli });
    await w.fetch(URL_DB + '/rest/v1/x', { headers: cab() });
    prueba('si la renovación lanza: la llave', auth(llamadas[0].o) === 'Bearer ' + KEY);
  }
  {
    const cli = clienteQue(() => new Promise(() => {}));
    const { w, llamadas } = montar({ sesion: renovable, cliente: cli, tope: true });
    await w.fetch(URL_DB + '/rest/v1/x', { headers: cab() });
    prueba('si tarda más del tope: la llave', llamadas.length === 1 && auth(llamadas[0].o) === 'Bearer ' + KEY);
  }
  {
    const cli = clienteQue(() => Promise.resolve({ data: { session: nueva } }));
    const { w, llamadas } = montar({ sesion: caducada, cliente: cli });
    await w.fetch(URL_DB + '/rest/v1/x', { headers: cab() });
    prueba('sin refresh_token no espera', cli.veces === 0 && auth(llamadas[0].o) === 'Bearer ' + KEY);
  }
  {
    const cli = clienteQue(() => Promise.resolve({ data: { session: nueva } }));
    const { w, llamadas } = montar({ sesion: renovable, cliente: cli });
    await w.fetch(URL_DB + '/auth/v1/token?grant_type=refresh_token', { headers: cab() });
    await w.fetch(URL_DB + '/rest/v1/x', { headers: { apikey: KEY, Authorization: 'Bearer OTRO' } });
    prueba('lo que no va con la llave a /rest/v1/ no espera', cli.veces === 0 && auth(llamadas[1].o) === 'Bearer OTRO');
  }

  console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
  process.exit(mal ? 1 : 0);
})();
