#!/usr/bin/env node
/*
 * ── Una pantalla que cabe entera no rueda ────────────────────────────
 *
 * Axel, 2026-12-14, en una llamada: More, Settings (Sender, Emails,
 * Delivery, Zones), Pours, House spirits, Sales on this phone, Typeface
 * y Text size "tienen un pequeñito scroll" aunque todo cabe. Es el alto
 * mínimo de .m-screen.on, que está a propósito (sin él la barra de
 * pestañas sube en la app instalada; lo congela test-banda-acoplada).
 * El arreglo no lo toca: mobile-shell.js frena el arrastre cuando lo que
 * hay en la pantalla termina por encima de la barra.
 *
 * Y People: las pestañas People | Roles se quedan fijas bajo el header y
 * rueda sólo la lista (band-dock.js, como Inventory, Orders y Pour·IQ).
 *
 *   node tools/test-pantalla-cabe.js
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

// jsdom no maqueta: la barra de pestañas empieza a 760 y el contenido
// termina donde diga `fin`.
const TECHO = 760;
function armar() {
  const w = new JSDOM('<!doctype html><html><head></head><body></body></html>',
    { url: 'https://app.example/', runScripts: 'outside-only', pretendToBeVisual: true }).window;
  w.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  w.scrollTo = () => {};
  w.eval(leer('src/mobile-shell.js'));
  if (!w.BarStockMobile.montado()) w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  const estado = { fin: 600 };
  w.BarStockMobile.register({ id: 'more', icon: 'ti-dots', label: 'More', tab: true, orden: 50,
    mount(h) {
      h.innerHTML = '<div class="m-list" id="lista"><button type="button" class="m-item" id="fila">Settings</button></div>' +
        '<input id="campo"><div id="carril" style="overflow-x:auto"><span id="tarjeta">x</span></div>';
    } });
  w.BarStockMobile.ir('more');
  const caja = w.document.querySelector('.m-screen[data-screen="more"]');
  caja.querySelector('#lista').getBoundingClientRect = () => ({ top: 120, bottom: estado.fin, height: estado.fin - 120 });
  const bar = w.document.querySelector('#mTabs .m-tabs-bar');
  if (bar) bar.getBoundingClientRect = () => ({ top: TECHO, bottom: TECHO + 60, height: 60 });
  return { w, caja, estado };
}
// Un arrastre de un dedo: ¿lo frenó alguien?
function arrastre(w, el, desde, hasta) {
  const t0 = new w.Event('touchstart', { bubbles: true, cancelable: true });
  t0.touches = [{ clientX: 200, clientY: desde }]; el.dispatchEvent(t0);
  const t1 = new w.Event('touchmove', { bubbles: true, cancelable: true });
  t1.touches = [{ clientX: 200, clientY: hasta }]; el.dispatchEvent(t1);
  const t2 = new w.Event('touchend', { bubbles: true, cancelable: true });
  t2.changedTouches = [{ clientX: 200, clientY: hasta }]; el.dispatchEvent(t2);
  return t1.defaultPrevented;
}

grupo('1 · lo que cabe no rueda');
{
  const { w, caja, estado } = armar();
  const fila = caja.querySelector('#fila');
  prueba('la barra de pestañas tiene su píldora', !!w.document.querySelector('#mTabs .m-tabs-bar'));
  prueba('More cabe: arrastrar hacia arriba no mueve la página', arrastre(w, fila, 500, 300) === true);
  prueba('ni hacia abajo (sin rebote)', arrastre(w, fila, 300, 340) === true);
  prueba('arrastrar sobre la barra de pestañas tampoco', arrastre(w, w.document.getElementById('mTabs'), 780, 600) === true);
  estado.fin = TECHO;
  prueba('justo hasta la barra, cabe', arrastre(w, fila, 500, 300) === true);

  estado.fin = 980;
  prueba('lo que NO cabe sigue rodando', arrastre(w, fila, 500, 300) === false);
  estado.fin = 600;

  prueba('un campo no se frena', arrastre(w, caja.querySelector('#campo'), 500, 300) === false);
  const carril = caja.querySelector('#carril');
  Object.defineProperty(carril, 'scrollWidth', { value: 900, configurable: true });
  Object.defineProperty(carril, 'clientWidth', { value: 360, configurable: true });
  prueba('algo que rueda a lo ancho por su cuenta no se frena', arrastre(w, caja.querySelector('#tarjeta'), 500, 300) === false);

  w.document.body.classList.add('m-kb');
  prueba('con el teclado abierto no se frena', arrastre(w, fila, 500, 300) === false);
  w.document.body.classList.remove('m-kb');

  w.scrollY = 40;
  prueba('con la página ya bajada no se frena (se puede volver)', arrastre(w, fila, 300, 500) === false);
  w.scrollY = 0;

  w.document.documentElement.classList.add('m-scroll-propio');
  prueba('una pantalla con lista propia la deja a band-dock.js', arrastre(w, fila, 500, 300) === false);
  w.document.documentElement.classList.remove('m-scroll-propio');

  const fuera = w.document.createElement('div'); w.document.body.appendChild(fuera);
  prueba('lo que vive fuera de la pantalla (una hoja, una ficha) no se toca', arrastre(w, fuera, 500, 300) === false);

  // El tirón de recargar sigue: lo lleva el armazón con sus eventos.
  {
    const t0 = new w.Event('touchstart', { bubbles: true, cancelable: true });
    t0.touches = [{ clientX: 200, clientY: 200 }]; fila.dispatchEvent(t0);
    const t1 = new w.Event('touchmove', { bubbles: true, cancelable: true });
    t1.touches = [{ clientX: 200, clientY: 380 }]; fila.dispatchEvent(t1);
    const cinta = w.document.getElementById('mPull');
    prueba('el tirón de recargar sigue saliendo', !!cinta && cinta.classList.contains('on'));
    const t2 = new w.Event('touchcancel', { bubbles: true }); fila.dispatchEvent(t2);
  }
}

grupo('2 · y no se arregló acortando la pantalla');
{
  const css = leer('styles/mobile-app.css');
  const pant = [...css.matchAll(/\.m-screen\.on\s*\{([^}]*)\}/g)].map(m => m[1]).join(';');
  prueba('el alto mínimo sigue en 100dvh − 200px', /min-height:\s*calc\(100dvh - 200px\)/.test(pant));
  const SH = leer('src/mobile-shell.js');
  prueba('se mide al poner el dedo, no en cada movimiento', /frenar:\s*paginaQueCabe\(e\.target\)/.test(SH));
}

grupo('3 · People: las pestañas fijas, rueda la lista');
(async () => {
  const w = new JSDOM('<!doctype html><body></body>', { url: 'https://app.barstockpro.com/', runScripts: 'outside-only' }).window;
  w.BARSTOCK_CONFIG = { LOCATION_NAME: 'Crown', ADMIN_EMAIL: 'a@b.c' };
  w.BarStockMobile = { alVolverBanda() {} };
  const enganches = [];
  w.BarStockBandDock = { enganchar: (o) => enganches.push(o) };
  w.eval(leer('src/bartender-id.js'));
  w.eval(leer('src/permisos.js'));
  const gente = Array.from({ length: 30 }, (_, i) => ({ id: 'p' + i, name: 'Persona ' + i, role: 'bartender', access: [] }));
  w.BarStockAdminApi = { soyAdmin: () => true, llamar: async (a) => a === 'listPeople'
    ? { ok: true, people: gente, roles: [], cuentas: [] }
    : { ok: true, locations: [{ id: 'crown', name: 'Crown' }] } };
  w.eval(leer('src/mobile-bartenders.js'));
  const host = w.document.createElement('div'); host.className = 'm-screen on'; w.document.body.appendChild(host);
  await w.BarStockMobileBartenders.montar(host, (t) => '<div class="cab">' + t + '</div>', () => {});
  const q = s => host.querySelector(s);
  const sc = q(':scope > #btScroll'), peg = q('#btPeg');
  prueba('la lista lleva su propio marco, con .m-bt', !!sc && sc.classList.contains('m-bt'));
  prueba('las pestañas van en el bloque que se pega', !!peg && !!peg.querySelector('[data-tab="people"]') && !!peg.querySelector('[data-tab="roles"]'));
  prueba('y no se repiten en la lista', host.querySelectorAll('[data-tab="people"]').length === 1);
  const e = enganches[enganches.length - 1];
  prueba('se engancha a band-dock como Pour·IQ (scroll, pegado, siempre)', !!e && e.pantalla === host && e.scroll === sc && e.pegado === peg && e.siempre === true);
  prueba('las filas siguen dentro de .m-bt (sus reglas siguen)', !!sc.querySelector('.m-bt-fila') && !!sc.querySelector('#btNuevo'));

  sc.scrollTop = 300;
  // Un repintado en la misma pestaña (llega la lista) no sube arriba.
  peg.querySelector('[data-tab="people"]').click();
  // Tocar la pestaña en la que ya estás es la misma lista: se queda.
  prueba('repintar la misma pestaña no te sube arriba', q('#btScroll').scrollTop === 300, String(q('#btScroll').scrollTop));
  q('#btPeg [data-tab="roles"]').click();
  prueba('otra pestaña es otra lista: arriba', q('#btScroll').scrollTop === 0, String(q('#btScroll').scrollTop));
  prueba('Roles también con las pestañas fijas', !!q('#btPeg [data-tab="roles"].on'));

  q('#btPeg [data-tab="people"]').click();
  q('[data-b="p3"]').click();
  prueba('la ficha de una persona no lleva el marco de la lista', !q('#btScroll') && !!q('.m-bt'));

  console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
  process.exit(mal ? 1 : 0);
})();
