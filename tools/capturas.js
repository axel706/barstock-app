#!/usr/bin/env node
/*
 * ── Capturas de la app, para mover el index sin cambiar nada ──────────
 *
 * Paso 4 de la red de docs/plan-index.md. Arranca la app de verdad en
 * Chromium, con la sesión, el reloj y los datos de mentira de
 * tools/capturas/ (nada sale a la red: ver falso.js), y saca una captura
 * de cada pantalla en el teléfono, el iPad y el escritorio.
 *
 * No está en `npm test`: necesita Chromium y tarda. Se corre a mano en
 * cada paso de la fase 2:
 *
 *   node tools/capturas.js <carpeta>            saca las de AHORA
 *   node tools/capturas.js <carpeta> --base REF las de REF (un commit,
 *                                               p. ej. HEAD) y las de
 *                                               ahora, y las compara
 *
 * Con --base no hace falta guardar capturas en ningún sitio: la de antes
 * se saca otra vez del commit de antes (git worktree), en la misma
 * máquina y con el mismo Chromium, y por eso un píxel distinto es un
 * cambio de verdad y no del navegador. Las capturas nunca van al repo.
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium, devices } = require('playwright');
const { montar, sesion } = require('./capturas/falso');
const D = require('./capturas/datos');

const RAIZ = path.join(__dirname, '..');
const REF = 'lqmoftpedmbhtuzlbbuh';

// Lo que se ve en cada aparato. `ir` y `fin` corren DENTRO de la página.
// Texto y no funciones: Playwright manda al navegador el CÓDIGO de la
// función, sin lo que tenía alrededor (un `id` de fuera no existe allí).
const M = (id) => "window.BarStockMobile.ir('" + id + "')";
const MO = (sec) => "window.BarStockMobileOrders.abrirSeccion('" + sec + "')";
const DK = (id) => "window.BarStockDeskShell.ir('" + id + "')";
const PANTALLAS = {
  telefono: [
    { n: 'home', ir: null },
    { n: 'inventory', ir: M('inventory') },
    { n: 'orders-open', ir: MO('open') },
    { n: 'orders-sent', ir: MO('sent') },
    { n: 'orders-invoices', ir: MO('inv') },
    { n: 'more', ir: M('more') },
    // Las dos de abajo son pantallas encima de las pestañas: se abren
    // desde el Home y se cierran antes de la siguiente.
    { n: 'running-out', ir: "window.BarStockMobile.ir('home'), window.BarStockRunningOutReview.abrir()",
      fin: 'window.BarStockRunningOutReview.cerrar()' },
    { n: 'counts', ir: 'window.BarStockMobileCounts.abrir()', fin: 'window.BarStockMobileCounts.cerrar()' }
  ],
  ipad: [
    { n: 'home', ir: null },
    { n: 'inventory', ir: DK('inventory') },
    { n: 'orders-open', ir: DK('ordOpen') },
    { n: 'running-out', ir: DK('runningOut') }
  ],
  escritorio: [
    { n: 'home', ir: null },
    { n: 'inventory', ir: DK('inventory') },
    { n: 'orders-open', ir: DK('ordOpen') },
    { n: 'orders-sent', ir: DK('ordSent') },
    { n: 'orders-invoices', ir: DK('ordInv') },
    { n: 'running-out', ir: DK('runningOut') },
    { n: 'counts', ir: DK('counts') }
  ]
};

const APARATOS = {
  telefono: { ...devices['iPhone 13'] },
  ipad: { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1, isMobile: false, hasTouch: true },
  escritorio: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }
};

// Sin animaciones ni cursor que parpadee: dos capturas de lo mismo tienen
// que ser idénticas al píxel.
// El Chromium de esta máquina, no el que pide la versión de Playwright
// del repo (que no está descargado). Fuera de aquí, el de Playwright.
const LANZAR = fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {};

const QUIETO = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}';

async function sacar(raiz, dir, filtro) {
  fs.mkdirSync(dir, { recursive: true });
  const b = await chromium.launch(LANZAR);
  const informe = {};
  try {
    for (const [aparato, lista] of Object.entries(PANTALLAS)) {
      if (filtro && !filtro.includes(aparato)) continue;
      const ctx = await b.newContext({ ...APARATOS[aparato], serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'en-US', timezoneId: 'America/New_York' });
      const log = await montar(ctx, { raiz, tablas: D.tablas(), usuario: D.USUARIO });
      const s = sesion(D.USUARIO, REF);
      await ctx.addInitScript(([k, v]) => {
        try {
          if (!sessionStorage.getItem('__cap')) {
            localStorage.clear();
            localStorage.setItem(k, v);
            localStorage.setItem('barstock.activeLocationName', 'DEVELOP');
            sessionStorage.setItem('__cap', '1');
          }
        } catch (e) {}
      }, [s.clave, s.valor]);
      const p = await ctx.newPage();
      await p.clock.setFixedTime(new Date(D.AHORA));
      const errores = [];
      p.on('pageerror', e => errores.push(e.message));
      await p.goto('https://app.test/');
      await p.waitForTimeout(6000);
      await p.addStyleTag({ content: QUIETO });
      for (const pan of lista) {
        if (pan.ir) { await p.evaluate(pan.ir); await p.waitForTimeout(2500); }
        await p.evaluate(() => window.scrollTo(0, 0));
        await p.waitForTimeout(300);
        // El sello y la nota de la versión cambian en CADA commit (CLAUDE.md:
        // se sube a mano); se tapan para que mover código no se lea como
        // un cambio de pantalla.
        // Hasta que salga igual dos veces seguidas: el header del escritorio
        // se vuelve a medir tras su animación y la primera captura del
        // carril de vistas del iPad salía corrida un píxel unas veces sí y
        // otras no. Una pantalla que no se queda quieta en 8 intentos se
        // apunta (es un cambio de verdad que hay que mirar).
        const foto = () => p.screenshot({ mask: [p.locator('#buildBadge, .m-hero-ver')], maskColor: '#ff00ff' });
        let ant = await foto(), img = null;
        for (let k = 0; k < 8 && !img; k++) {
          await p.waitForTimeout(700);
          const nueva = await foto();
          if (nueva.equals(ant)) img = nueva; else ant = nueva;
        }
        if (!img) { img = ant; (informe.inquietas = informe.inquietas || []).push(aparato + '-' + pan.n); }
        fs.writeFileSync(path.join(dir, aparato + '-' + pan.n + '.png'), img);
        if (pan.fin) { await p.evaluate(pan.fin); await p.waitForTimeout(500); }
      }
      informe[aparato] = { errores, ...log };
      await ctx.close();
    }
  } finally { await b.close(); }
  fs.writeFileSync(path.join(dir, 'informe.json'), JSON.stringify(informe, null, 1));
  return informe;
}

// Compara dos PNG en Chromium (no hay librería de imágenes en el repo):
// cuántos píxeles cambian, y una imagen con ellos en rojo.
async function comparar(a, b, salida) {
  const br = await chromium.launch(LANZAR);
  const p = await br.newPage();
  const res = {};
  try {
    for (const f of fs.readdirSync(a).filter(x => x.endsWith('.png'))) {
      const fa = fs.readFileSync(path.join(a, f));
      const fbPath = path.join(b, f);
      if (!fs.existsSync(fbPath)) { res[f] = 'falta'; continue; }
      const fb = fs.readFileSync(fbPath);
      if (fa.equals(fb)) { res[f] = 0; continue; }
      const r = await p.evaluate(async ([x, y]) => {
        const img = (s) => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.src = 'data:image/png;base64,' + s; });
        const [A, B] = await Promise.all([img(x), img(y)]);
        const w = Math.max(A.width, B.width), h = Math.max(A.height, B.height);
        const px = (I) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(I, 0, 0); return g.getImageData(0, 0, w, h); };
        const da = px(A), db = px(B);
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const g = c.getContext('2d'); g.drawImage(B, 0, 0); g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 0, w, h);
        const out = g.getImageData(0, 0, w, h);
        let n = 0;
        for (let i = 0; i < da.data.length; i += 4) {
          if (da.data[i] !== db.data[i] || da.data[i + 1] !== db.data[i + 1] || da.data[i + 2] !== db.data[i + 2]) {
            n++; out.data[i] = 255; out.data[i + 1] = 0; out.data[i + 2] = 0; out.data[i + 3] = 255;
          }
        }
        g.putImageData(out, 0, 0);
        return { n, dif: c.toDataURL('image/png').split(',')[1] };
      }, [fa.toString('base64'), fb.toString('base64')]);
      res[f] = r.n;
      if (r.n) fs.writeFileSync(path.join(salida, 'dif-' + f), Buffer.from(r.dif, 'base64'));
    }
  } finally { await br.close(); }
  return res;
}

if (require.main === module) {
  (async () => {
    const args = process.argv.slice(2);
    const dir = path.resolve(args[0] || 'capturas');
    const bi = args.indexOf('--base');
    const fi = args.indexOf('--solo');
    const filtro = fi >= 0 ? args[fi + 1].split(',') : null;
    if (bi < 0) {
      const inf = await sacar(RAIZ, dir, filtro);
      for (const [a, x] of Object.entries(inf)) console.log(a, 'errores:', x.errores.length, 'escrituras:', x.escrituras.length, 'fuera:', x.fuera.length);
      console.log('capturas en', dir);
      return;
    }
    const ref = args[bi + 1];
    const wt = path.join(dir, 'base-src');
    fs.rmSync(wt, { recursive: true, force: true });
    try { execFileSync('git', ['worktree', 'remove', '--force', wt], { cwd: RAIZ, stdio: 'ignore' }); } catch (e) {}
    execFileSync('git', ['worktree', 'add', '--detach', wt, ref], { cwd: RAIZ, stdio: 'ignore' });
    try {
      // node_modules no está en el árbol: se enlaza el de aquí (supabase-js).
      fs.symlinkSync(path.join(RAIZ, 'node_modules'), path.join(wt, 'node_modules'));
      await sacar(wt, path.join(dir, 'antes'), filtro);
    } finally {
      execFileSync('git', ['worktree', 'remove', '--force', wt], { cwd: RAIZ, stdio: 'ignore' });
    }
    await sacar(RAIZ, path.join(dir, 'ahora'), filtro);
    const res = await comparar(path.join(dir, 'antes'), path.join(dir, 'ahora'), dir);
    let malas = 0;
    for (const [f, n] of Object.entries(res)) { if (n) malas++; console.log((n ? 'CAMBIA ' : 'igual  ') + f + (n ? '  (' + n + ' px, dif-' + f + ')' : '')); }
    console.log(malas ? malas + ' capturas cambian' : 'todas iguales');
    process.exit(malas ? 1 : 0);
  })().catch(e => { console.error(e); process.exit(2); });
}

module.exports = { sacar, comparar, PANTALLAS };
