/*
 * ── Un Supabase de mentira para las capturas ──────────────────────────
 *
 * Por qué existe (docs/plan-index.md, paso 4 de la red): para comparar
 * capturas antes y después de mover código del index, la app tiene que
 * arrancar entera en Chromium SIN tocar la base de verdad. Nada de lo que
 * pida el navegador sale de la máquina: toda petición se contesta aquí.
 *
 *   - lo de la app (app.test) se sirve de los archivos del repo;
 *   - supabase-js, de node_modules (la del CDN no se puede bajar aquí);
 *   - las demás librerías del CDN y las fuentes, vacías: las capturas no
 *     llevan iconos ni Barlow, igual antes y después;
 *   - PostgREST, de las tablas inventadas de datos.js, con los filtros
 *     que usa la app (eq, neq, in, gte, gt, lte, lt, is, not.is, ilike),
 *     order, limit y offset. Lo que no entiende lo IGNORA y lo apunta;
 *   - cualquier escritura se contesta "hecho" sin guardarse y se apunta:
 *     una captura no debe cambiar los datos de la siguiente;
 *   - el tiempo real (websockets) se queda colgado: nunca conecta.
 *
 * Es de mentira a propósito y no pretende ser PostgREST: si una pantalla
 * sale distinta por un filtro que aquí no existe, saldrá distinta igual
 * antes y después, que es lo único que se compara.
 */

const fs = require('fs');
const path = require('path');

const TIPOS = {
  '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html',
  '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json'
};

// Un valor de un filtro de PostgREST ("eq.LOOP") contra el de una fila.
function cumple(valor, filtro) {
  let neg = false;
  if (filtro.startsWith('not.')) { neg = true; filtro = filtro.slice(4); }
  const i = filtro.indexOf('.');
  const op = filtro.slice(0, i), arg = filtro.slice(i + 1);
  let r;
  const num = (x) => (x !== null && x !== '' && !isNaN(Number(x)) ? Number(x) : x);
  const cmp = (a, b) => { a = num(a); b = num(b); return a < b ? -1 : a > b ? 1 : 0; };
  switch (op) {
    case 'eq': r = valor !== null && valor !== undefined && String(valor) === arg; break;
    case 'neq': r = String(valor) !== arg; break;
    case 'gt': r = valor != null && cmp(valor, arg) > 0; break;
    case 'gte': r = valor != null && cmp(valor, arg) >= 0; break;
    case 'lt': r = valor != null && cmp(valor, arg) < 0; break;
    case 'lte': r = valor != null && cmp(valor, arg) <= 0; break;
    case 'is': r = arg === 'null' ? valor == null : String(valor) === arg; break;
    case 'in': {
      const lista = arg.replace(/^\(|\)$/g, '').split(',').map(s => s.replace(/^"|"$/g, ''));
      r = lista.includes(String(valor)); break;
    }
    case 'ilike': case 'like': {
      const re = new RegExp('^' + arg.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/%/g, '.*') + '$', op === 'ilike' ? 'i' : '');
      r = re.test(String(valor == null ? '' : valor)); break;
    }
    default: return null; // no lo entiende
  }
  return neg ? !r : r;
}

const RESERVADAS = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);

function consultar(tablas, tabla, params, apunta) {
  let filas = (tablas[tabla] || []).slice();
  for (const [k, v] of params) {
    if (RESERVADAS.has(k)) continue;
    if (k === 'or' || k === 'and') { apunta('ignoro ' + k + ' en ' + tabla); continue; }
    const antes = filas;
    filas = filas.filter(f => {
      const c = cumple(f[k], v);
      if (c === null) return true;
      return c;
    });
    if (antes.length && cumple(antes[0][k], v) === null) apunta('filtro desconocido ' + tabla + '.' + k + '=' + v);
  }
  const orden = params.get('order');
  if (orden) {
    const claves = orden.split(',').map(s => { const [c, d] = s.split('.'); return { c, desc: d === 'desc' }; });
    filas.sort((a, b) => {
      for (const { c, desc } of claves) {
        const x = a[c], y = b[c];
        if (x === y) continue;
        if (x == null) return 1; if (y == null) return -1;
        const r = x < y ? -1 : 1; return desc ? -r : r;
      }
      return 0;
    });
  }
  const off = Number(params.get('offset') || 0);
  const lim = params.has('limit') ? Number(params.get('limit')) : Infinity;
  return filas.slice(off, off + lim);
}

// Engancha todo al contexto de Playwright. `op`: { raiz, tablas, usuario,
// api(ruta, metodo, cuerpo) → objeto o null }.
async function montar(ctx, op) {
  const raiz = op.raiz;
  const umd = path.join(raiz, 'node_modules/@supabase/supabase-js/dist/umd/supabase.js');
  const log = { escrituras: [], avisos: [], fuera: [], faltan: [] };
  const apunta = (s) => { if (!log.avisos.includes(s)) log.avisos.push(s); };

  await ctx.routeWebSocket(/.*/, () => {});
  await ctx.route('**/*', async (r) => {
    const req = r.request();
    const u = new URL(req.url());
    const m = req.method();

    if (u.host === 'app.test') {
      if (u.pathname.startsWith('/api/')) {
        const cuerpo = req.postData();
        const res = op.api ? op.api(u.pathname + u.search, m, cuerpo) : null;
        if (m !== 'GET') log.escrituras.push(m + ' ' + u.pathname + u.search);
        return r.fulfill({ status: res ? 200 : 404, contentType: 'application/json', body: JSON.stringify(res || { error: 'no en el simulador' }) });
      }
      let f = path.join(raiz, decodeURIComponent(u.pathname));
      if (u.pathname === '/') f = path.join(raiz, 'index.html');
      if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
        log.faltan.push(u.pathname);
        return r.fulfill({ status: 404, body: '' });
      }
      return r.fulfill({ status: 200, contentType: TIPOS[path.extname(f).toLowerCase()] || 'application/octet-stream', body: fs.readFileSync(f) });
    }

    if (u.host === 'cdn.jsdelivr.net' && u.pathname.includes('supabase-js')) {
      return r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(umd) });
    }

    if (u.host.endsWith('.supabase.co')) {
      if (u.pathname.startsWith('/auth/v1/user')) {
        return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(op.usuario) });
      }
      if (u.pathname.startsWith('/auth/v1/')) {
        log.escrituras.push(m + ' ' + u.pathname);
        return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
      }
      const mm = u.pathname.match(/^\/rest\/v1\/(rpc\/)?([^/]+)/);
      if (mm && !mm[1] && (m === 'GET' || m === 'HEAD')) {
        const filas = consultar(op.tablas, mm[2], u.searchParams, apunta);
        if (!(mm[2] in op.tablas)) apunta('tabla sin datos: ' + mm[2]);
        const uno = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
        const cuerpo = uno ? (filas[0] || null) : filas;
        return r.fulfill({
          status: uno && !filas[0] ? 406 : 200,
          contentType: 'application/json',
          headers: { 'content-range': '0-' + Math.max(0, filas.length - 1) + '/' + filas.length },
          body: JSON.stringify(cuerpo)
        });
      }
      log.escrituras.push(m + ' ' + u.pathname + u.search);
      return r.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    }

    // Lo demás (otras librerías del CDN, fuentes, Vercel) no sale.
    log.fuera.push(m + ' ' + u.host + u.pathname);
    const ext = path.extname(u.pathname);
    return r.fulfill({ status: 200, contentType: TIPOS[ext] || 'text/plain', body: '' });
  });
  return log;
}

// La sesión que supabase-js busca en localStorage al arrancar.
function sesion(usuario, ref) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const exp = 4102444800; // 2100: no caduca en una captura
  const token = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: usuario.id, email: usuario.email, role: 'authenticated', exp, aud: 'authenticated' }) + '.firma';
  return {
    clave: 'sb-' + ref + '-auth-token',
    valor: JSON.stringify({ access_token: token, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'falso', user: usuario })
  };
}

module.exports = { montar, sesion, consultar, cumple };
