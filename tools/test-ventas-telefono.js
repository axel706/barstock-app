#!/usr/bin/env node
/*
 * ── Ajustes → Sales on this phone ─────────────────────────────────────
 *
 * Axel, 2026-12-11: "Sí, agrégala". Lo guardado en el teléfono de los
 * días cerrados de Toast (src/toast-usage.js) se ve y se borra desde
 * Settings, grupo Toast. Y se guardan 92 días, no 120: lo más que lee la
 * app (la tarjeta y la pantalla Sales). Lo que se protege:
 *   1. El IndexedDB de verdad (con una copia en memoria de su forma):
 *      guarda, poda a 92 días, resume por locación y borra.
 *   2. El resumen trae el nombre de cada locación y cuándo se habló con
 *      Supabase por última vez; sin almacén lo dice y no rompe.
 *   3. La entrada del menú, para todos (sólo toca este teléfono), con lo
 *      guardado debajo.
 *   4. El panel: cada restaurante con sus días, fechas y tamaño, la
 *      última revisión, y el botón como los de la app (Liquid Glass,
 *      encima de la barra de abajo: #msSave tras .m-tx-hueco).
 *   5. "Clear and re-download" borra y vuelve a bajar los 92 días de la
 *      locación de ahora. Sólo GET: nada se escribe en Supabase.
 *
 *   node tools/test-ventas-telefono.js
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);
const esperar = ms => new Promise(r => setTimeout(r, ms));
// El IndexedDB de mentira contesta con setTimeout, como el de verdad:
// se espera a que pase algo, hasta 3 segundos.
async function hasta(fn) { for (let i = 0; i < 300 && !fn(); i++) await esperar(10); return fn(); }

// ── Un IndexedDB en memoria ────────────────────────────────────────────
// Sólo lo que usa toast-usage.js: open con onupgradeneeded, un almacén
// con keyPath, get, put, clear, openCursor (delete y continue) y
// oncomplete de la transacción cuando ya no queda nada pendiente. Las
// respuestas llegan después, como en el de verdad.
function idbEnMemoria() {
  const bases = new Map();
  const copia = (x) => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
  function Tx(db) {
    const tx = { pend: 0, hecho: false };
    const mirar = () => setTimeout(() => {
      if (tx.pend === 0 && !tx.hecho) { tx.hecho = true; if (tx.oncomplete) tx.oncomplete(); }
    }, 0);
    const pedir = (fn) => {
      const r = {};
      tx.pend++;
      setTimeout(() => { r.result = fn(); if (r.onsuccess) r.onsuccess(); tx.pend--; mirar(); }, 0);
      return r;
    };
    tx.objectStore = (n) => {
      const st = db._st.get(n);
      return {
        get: (k) => pedir(() => copia(st.datos.get(k))),
        put: (v) => { const c = copia(v); return pedir(() => { st.datos.set(c[st.keyPath], c); return c[st.keyPath]; }); },
        clear: () => pedir(() => { st.datos.clear(); }),
        openCursor: () => {
          const r = {};
          // Las claves al llegarle el turno, no al pedirlo: en el de verdad
          // el cursor ve los put que se pidieron antes en la transacción.
          let claves = null;
          let i = 0;
          const paso = () => {
            tx.pend++;
            setTimeout(() => {
              if (!claves) claves = Array.from(st.datos.keys()).sort();
              while (i < claves.length && !st.datos.has(claves[i])) i++;
              if (i < claves.length) {
                const k = claves[i];
                r.result = { value: copia(st.datos.get(k)), delete: () => st.datos.delete(k), continue: () => { i++; paso(); } };
              } else r.result = null;
              if (r.onsuccess) r.onsuccess();
              tx.pend--; mirar();
            }, 0);
          };
          paso();
          return r;
        }
      };
    };
    mirar();
    return tx;
  }
  return {
    bases,
    open: (nombre) => {
      const req = {};
      setTimeout(() => {
        let db = bases.get(nombre), nueva = false;
        if (!db) {
          nueva = true;
          db = { _st: new Map() };
          db.objectStoreNames = { contains: (n) => db._st.has(n) };
          db.createObjectStore = (n, o) => { db._st.set(n, { keyPath: o.keyPath, datos: new Map() }); };
          db.transaction = () => Tx(db);
          bases.set(nombre, db);
        }
        req.result = db;
        if (nueva && req.onupgradeneeded) req.onupgradeneeded();
        if (req.onsuccess) req.onsuccess();
      }, 0);
      return req;
    }
  };
}

// ── Una base de mentira, como la de test-toast-ventas-almacen ───────────
function base() {
  const b = { ventas: [], dias: [], sigId: 1 };
  b.dia = (loc, fecha, n, o) => {
    o = o || {};
    for (let i = 0; i < n; i++) {
      b.ventas.push({ id: b.sigId++, location_id: loc, business_date: fecha, toast_item_guid: 'g' + (i % 3),
        toast_item_name: 'Item ' + (i % 3), toast_group: 'DRINKS', mods: '', quantity: 1 + i, net: 10 * (i + 1), sales_category: 'Liquor' });
    }
    b.dias.push({ location_id: loc, business_date: fecha, complete: true, closed: o.closed !== false,
      fetched_at: fecha + 'T09:00:00Z', hours: null });
  };
  return b;
}
function responder(b, u) {
  const url = new URL(u);
  const ps = url.searchParams;
  const loc = (ps.get('location_id') || '').replace(/^eq\./, '');
  const gt = (ps.getAll('business_date').find(x => x.startsWith('gt.')) || 'gt.0000').slice(3);
  if (url.pathname.endsWith('/toast_sales_days')) {
    return b.dias.filter(d => d.location_id === loc && d.business_date > gt).map(d => Object.assign({}, d));
  }
  if (url.pathname.endsWith('/toast_sales')) {
    const fuera = new Set();
    for (const f of ps.getAll('business_date')) if (f.startsWith('not.in.(')) f.slice(8, -1).split(',').forEach(x => fuera.add(x));
    const sel = ps.get('select').split(',');
    const off = Number(ps.get('offset') || 0), lim = Number(ps.get('limit') || 1e9);
    return b.ventas.filter(v => v.location_id === loc && v.business_date > gt && !fuera.has(v.business_date))
      .sort((x, y) => x.id - y.id).slice(off, off + lim).map(v => Object.fromEntries(sel.map(c => [c, v[c]])));
  }
  return [];
}

function ventana(b, idb) {
  const w = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://app.barstockpro.com/', runScripts: 'outside-only' }).window;
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://sb.test', SUPABASE_KEY: 'k', LOCATION_NAME: 'The Crown Tavern' };
  w.__loc = 'crown';
  w.__pet = [];
  w.fetch = async (url, op) => {
    const u = String(url);
    const cuerpo = responder(b, u);
    w.__pet.push({ url: u, metodo: (op && op.method) || 'GET', filas: cuerpo.length });
    return { ok: true, status: 200, json: async () => cuerpo, text: async () => JSON.stringify(cuerpo) };
  };
  if (idb) w.indexedDB = idb;
  w.BarStockInventoryCloud = { fetchLocationId: async () => w.__loc };
  w.state = { master: [] };
  for (const f of ['src/toast-links.js', 'src/rest-paginado.js', 'src/toast-recipes.js', 'src/toast-usage.js']) w.eval(leer(f));
  w.console.warn = () => {};
  return w;
}

const sumar = (f, n) => new Date(Date.parse(f + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const ventasDe = (w) => w.__pet.filter(p => /\/toast_sales\?/.test(p.url));

(async () => {

grupo('toast-usage: el almacén de verdad guarda 92 días, resume y borra');
const b = base();
const w0 = ventana(base());
const hoy = w0.BarStockToastUsage.diaDeNegocio(Date.now());
for (let d = 120; d >= 1; d--) { b.dia('crown', sumar(hoy, -d), 3); b.dia('wills', sumar(hoy, -d), 2); }
b.dia('crown', hoy, 4, { closed: false });
const idb = idbEnMemoria();
const w = ventana(b, idb);
const U = w.BarStockToastUsage;
prueba('DIAS_ALMACEN es 92', U.DIAS_ALMACEN === 92, U.DIAS_ALMACEN);
{
  const r0 = await U.almacenResumen();
  prueba('vacío: disponible y sin locaciones', r0.disponible === true && r0.locaciones.length === 0 && !r0.revisado, JSON.stringify(r0));
  await U.ventasDesde(sumar(hoy, -110));       // más de 92: lo viejo se lee, pero no se queda
  const r1 = await U.almacenResumen();
  const c = r1.locaciones.find(l => l.loc === 'crown');
  prueba('una locación guardada', r1.locaciones.length === 1 && !!c, JSON.stringify(r1.locaciones));
  prueba('poda: 92 días, del día de hace 92 a ayer', c && c.dias === 92 && c.desde === sumar(hoy, -92) && c.hasta === sumar(hoy, -1),
    c && (c.dias + ' ' + c.desde + ' ' + c.hasta));
  prueba('hoy (abierto) no se guarda', c && c.hasta < hoy);
  prueba('con su nombre y su tamaño', c && c.nombre === 'The Crown Tavern' && c.bytes > 1000, c && (c.nombre + ' ' + c.bytes));
  prueba('y cuándo se revisó con Supabase', r1.revisado > Date.now() - 60000 && c.revisado === r1.revisado);

  // La segunda vez, sólo lo abierto: lo guardado sirve.
  w.__pet = [];
  await U.ventasDesde(sumar(hoy, -92));
  prueba('la segunda vez no baja los días guardados', ventasDe(w).length === 1 && ventasDe(w)[0].filas === 4, ventasDe(w).map(p => p.filas).join(','));

  // Otra locación en el mismo teléfono.
  w.__loc = 'wills'; w.BARSTOCK_CONFIG.LOCATION_NAME = "Will's & Bill's";
  await U.ventasDesde(sumar(hoy, -92));
  const r2 = await U.almacenResumen();
  const wb = r2.locaciones.find(l => l.loc === 'wills');
  prueba('dos locaciones, cada una con su nombre', r2.locaciones.length === 2 && wb && wb.nombre === "Will's & Bill's" && wb.dias === 91,
    JSON.stringify(r2.locaciones.map(l => [l.nombre, l.dias])));
  prueba('la poda de una no toca la otra', r2.locaciones.find(l => l.loc === 'crown').dias === 92);

  prueba('borrar dice que borró', (await U.borrarAlmacen()) === true);
  const r3 = await U.almacenResumen();
  prueba('y no queda nada guardado', r3.locaciones.length === 0, JSON.stringify(r3.locaciones));
  w.__loc = 'crown'; w.BARSTOCK_CONFIG.LOCATION_NAME = 'The Crown Tavern';
  w.__pet = [];
  await U.ventasDesde(sumar(hoy, -92));
  prueba('después de borrar, se baja todo otra vez y se guarda', !ventasDe(w)[0].url.includes('not.in') &&
    (await U.almacenResumen()).locaciones[0].dias === 91);
}

grupo('toast-usage: sin almacén');
{
  const sin = ventana(b);
  prueba('jsdom sin IndexedDB', !sin.indexedDB);
  const r = await sin.BarStockToastUsage.almacenResumen();
  prueba('el resumen dice que no hay', r.disponible === false && r.locaciones.length === 0);
  prueba('borrar no hace nada', (await sin.BarStockToastUsage.borrarAlmacen()) === false);
}

// ── Settings ───────────────────────────────────────────────────────────
function conAjustes(win) {
  const reg = [];
  win.BarStockMobile = Object.assign({ register: x => reg.push(x), ir: () => {}, volver: () => {}, nombreAnterior: () => 'More' },
    require('./lib-cabecera'));
  win.getActiveVendors = () => [];
  win.__avisos = [];
  win.setStatus = (t) => win.__avisos.push(t);
  win.eval(leer('src/vendor-delivery.js'));
  win.eval(leer('src/mobile-settings.js'));
  return reg;
}
async function montado(win) {
  let reg = conAjustes(win);
  if (!reg.length) await new Promise(r => win.document.addEventListener('DOMContentLoaded', r));
  const host = win.document.createElement('div'); win.document.body.appendChild(host);
  const S = reg.find(r => r.id === 'settings');
  S.mount(host);
  await hasta(() => { const e = entrada(host); return e && !/Saved so Sales opens faster/.test(e.textContent); });
  return host;
}
// Las filas de cada restaurante (la de la última revisión es otra).
const restaurantes = (host) => [...host.querySelectorAll('.m-set-ps-fila')].filter(x => x.querySelector('.ti-building-store'))
  .map(x => x.querySelector('.m-item-t').textContent);
const entrada = (host) => [...host.querySelectorAll('[data-p]')].find(x => x.dataset.p === 'phonesales');

grupo('Settings: la entrada, en Toast, para todos');
{
  const idb2 = idbEnMemoria();
  const ws = ventana(b, idb2);
  // Un invitado sin ningún permiso también la ve: sólo toca su teléfono.
  ws.BarStockGuest = { puede: () => false, persona: () => ({ nombre: 'Billie' }) };
  await ws.BarStockToastUsage.ventasDesde(sumar(hoy, -92));
  const host = await montado(ws);
  const e = entrada(host);
  prueba('la entrada sale aunque no tenga permisos', !!e);
  const labs = [...host.querySelectorAll('.m-lab, [data-p]')].map(x => x.dataset.p || x.textContent);
  const iT = labs.indexOf('TOAST'), iE = labs.indexOf('phonesales');
  prueba('va en el grupo Toast', iT >= 0 && iE > iT && !labs.slice(iT + 1, iE).some(x => /^[A-Z ]+$/.test(x)), labs.join(' | '));
  prueba('con su nombre e icono', e && /Sales on this phone/.test(e.textContent) && !!e.querySelector('.ti-device-mobile'));
  prueba('y lo guardado debajo', e && /91 days saved · Up to date/.test(e.querySelector('small').textContent), e && e.querySelector('small').textContent);
}

grupo('Settings: el panel');
{
  const idb3 = idbEnMemoria();
  const ws = ventana(b, idb3);
  const U3 = ws.BarStockToastUsage;
  await U3.ventasDesde(sumar(hoy, -92));
  ws.__loc = 'wills'; ws.BARSTOCK_CONFIG.LOCATION_NAME = "Will's & Bill's";
  await U3.ventasDesde(sumar(hoy, -30));
  ws.__loc = 'crown'; ws.BARSTOCK_CONFIG.LOCATION_NAME = 'The Crown Tavern';
  const host = await montado(ws);
  entrada(host).click();
  await hasta(() => host.querySelector('#msSave'));
  const txt = host.textContent;
  prueba('el título en la banda (o en la página)', /Sales on this phone/.test(ws.document.body.textContent));
  prueba('explica para qué', /Kept here so Running out and Sales open without downloading them again\./.test(txt));
  const filas = restaurantes(host);
  const fecha = (f) => new Date(Date.parse(f + 'T12:00:00Z')).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  prueba('primero la locación de ahora, con sus días y fechas',
    filas[0] && filas[0].startsWith('The Crown Tavern') && filas[0].includes('91 days · ' + fecha(sumar(hoy, -91)) + ' to ' + fecha(sumar(hoy, -1))), filas[0]);
  prueba('luego la otra', filas[1] && filas[1].startsWith("Will's & Bill's") && filas[1].includes('29 days'), filas[1]);
  prueba('con el tamaño', /\d+(\.\d)? (KB|MB)/.test(filas[0] || ''), filas[0]);
  prueba('la última revisión, de hoy', /Up to date with Supabase/.test(txt) && /Checked today at \d{1,2}:\d{2}\s?[AP]M/.test(txt) &&
    !!host.querySelector('.ti-circle-check.m-set-ps-ok'));
  prueba('dice que sólo borra este teléfono y que vuelve a bajar 92 días',
    /Only clears this phone\. The next time Running out or Sales opens, it downloads the 92 days again, about .* per restaurant\./.test(txt));
  const bt = host.querySelector('#msSave');
  prueba('el botón es el de la app: #msSave.m-set-save tras .m-tx-hueco',
    bt && bt.classList.contains('m-set-save') && bt.previousElementSibling && bt.previousElementSibling.classList.contains('m-tx-hueco') &&
    bt.textContent === 'Clear and re-download', bt && bt.outerHTML);
  prueba('las filas sólo informan: no son botones', host.querySelectorAll('button.m-set-ps-fila').length === 0);

  grupo('Settings: Clear and re-download');
  ws.__pet = [];
  bt.click();
  prueba('mientras, el botón no se puede volver a pulsar', bt.disabled === true);
  await hasta(() => ws.__avisos.length && host.querySelector('#msSave') && !host.querySelector('#msSave').disabled);
  const pv = ventasDe(ws);
  prueba('vuelve a bajar la locación de ahora, 92 días, sin not.in',
    pv.length === 1 && pv[0].url.includes('location_id=eq.crown') && pv[0].url.includes('business_date=gt.' + sumar(hoy, -92)) && !pv[0].url.includes('not.in'),
    pv.map(p => p.url).join('\n'));
  prueba('sólo GET: nada se escribe en Supabase', ws.__pet.length > 0 && ws.__pet.every(p => p.metodo === 'GET'), ws.__pet.map(p => p.metodo).join(','));
  const filas2 = restaurantes(host);
  prueba('el panel se vuelve a pintar con lo nuevo (la otra ya no está)', filas2.length === 1 && filas2[0].startsWith('The Crown Tavern') &&
    filas2[0].includes('91 days'), filas2.join(' / '));
  prueba('y lo dice', ws.__avisos.includes('Sales downloaded again.'), ws.__avisos.join(' / '));
  prueba('el botón vuelve a estar listo', host.querySelector('#msSave') && !host.querySelector('#msSave').disabled &&
    host.querySelector('#msSave').textContent === 'Clear and re-download');
}

grupo('Settings: sin almacén');
{
  const ws = ventana(b);
  const host = await montado(ws);
  const e = entrada(host);
  prueba('la entrada dice que este navegador no guarda', e && /Not saved on this browser/.test(e.textContent), e && e.textContent);
  e.click();
  await hasta(() => /doesn't keep sales/.test(host.textContent));
  prueba('el panel lo explica, sin botón de borrar', /doesn't keep sales/.test(host.textContent) && !host.querySelector('#msSave'));
}

console.log('\n' + ok + ' ok, ' + mal + ' mal');
process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
