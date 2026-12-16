#!/usr/bin/env node
/*
 * ── El suelo que desenfoca ───────────────────────────────────────────
 *
 * Es la banda de arriba, espejada: cuatro capas (seis hasta el
 * 2026-12-16, lámina "Blur · today vs lighter"), cada una con más
 * desenfoque que la anterior y recortada a su franja.
 *
 * Lo que hay que proteger son las dos cosas que ya salieron mal:
 *
 *   1. SIN TINTE. Un velo oscuro encima del borde de abajo se lee
 *      como una barra negra pegada. Lo oscuro de esa zona lo pone
 *      `.m-tabs::before`, que tampoco se puede quitar.
 *   2. Que no suba. 118px llevaban el desenfoque hasta media
 *      pantalla y la franja se veía en todas las pantallas.
 *
 *   node tools/test-suelo-blur.js
 */

const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const css = leer('styles/mobile-app.css');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

function montar(movil) {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/' });
  const w = dom.window;
  global.window = w; global.document = w.document;
  w.matchMedia = () => ({ matches: !!movil, addEventListener() {}, removeEventListener() {},
                          addListener() {}, removeListener() {} });
  w.scrollTo = () => {};
  w.CSS = { escape: s => String(s).replace(/[^a-zA-Z0-9_-]/g, '\\$&') };
  w.BarStockEvents = { _h: {}, on(n, f) { (this._h[n] = this._h[n] || []).push(f); },
                       emit(n, d) { (this._h[n] || []).forEach(f => f(d || {})); } };
  w.bsOpenSection = () => {};
  w.bsCloseSection = () => {};
  new Function(leer('src/mobile-shell.js'))();
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  return w;
}

grupo('se monta con el armazón');
{
  const w = montar(true);
  const suelo = w.document.getElementById('mFloor');
  prueba('existe', !!suelo);
  prueba('con cuatro capas, como la banda de arriba',
    !!suelo && suelo.querySelectorAll('i').length === 4,
    suelo && String(suelo.querySelectorAll('i').length));
  prueba('ni se lee ni se toca',
    !!suelo && suelo.getAttribute('aria-hidden') === 'true');
  const hijos = Array.from(w.document.body.children).map(c => c.id);
  prueba('antes que la barra en el DOM',
    hijos.indexOf('mFloor') < hijos.indexOf('mTabs'), hijos.join(','));
  prueba('y en escritorio no existe', !montar(false).document.getElementById('mFloor'));
}

grupo('es la escalera de arriba, al revés');
{
  const capas = css.match(/\.m-floor > i:nth-child\(\d\)\s*\{[^}]*\}/g) || [];
  prueba('cuatro capas en la hoja', capas.length === 4, String(capas.length));
  prueba('todas desenfocan', capas.every(c => /backdrop-filter:\s*blur\(/.test(c)));
  prueba('todas llevan máscara, que es lo que lo hace progresivo',
    capas.every(c => /mask-image/.test(c)));
  prueba('y la máscara va hacia abajo, no hacia arriba',
    capas.every(c => /linear-gradient\(to bottom/.test(c)));
  const grados = capas.map(c => Number(/blur\((\d+)px\)/.exec(c)[1]));
  prueba('el desenfoque crece capa a capa',
    grados.every((g, i) => i === 0 || g > grados[i - 1]), grados.join(' · '));
}

grupo('el velo ya no desenfoca: la foto se desenfoca a sí misma');
{
  // Axel, 2026-12-16 ("se ven igual"): el backdrop-filter de 26 px del
  // velo se rehacía al rodar cualquier lista; el filter de la foto no.
  const sin = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const velo = [...sin.matchAll(/body\.m-shell::after\s*\{([^}]*)\}/g)].map(m => m[1]).join(' ');
  prueba('el velo del teléfono no lleva backdrop-filter', !!velo && !/backdrop-filter\s*:\s*blur/.test(velo), velo.trim().slice(0, 80));
  const foto = /body\.m-shell:not\(\.fondo-vivo\)::before,\s*body\.m-shell:not\(\.fondo-vivo\) > #bgLayer\s*\{([^}]*)\}/.exec(sin);
  prueba('la foto (la de fábrica y la elegida) lleva el mismo desenfoque de 26 px',
    !!foto && /(^|[^-])filter:\s*blur\(26px\) saturate\(125%\)/.test(foto[1]), foto && foto[1].trim());
  prueba('y se pasa de la pantalla, para que no se vea la orilla oscurecida',
    !!foto && /top:\s*-\d+px/.test(foto[1]) && /left:\s*-\d+px/.test(foto[1]) && /right:\s*-\d+px/.test(foto[1]));
  prueba('con un fondo animado, sin desenfoque (se rehará en cada fotograma)', !/body\.m-shell\.fondo-vivo[^{]*\{[^}]*(^|[^-])filter:\s*blur/.test(sin));
}

grupo('las dos cosas que ya salieron mal');
{
  const regla = (/\.m-floor\s*\{([^}]*)\}/.exec(css) || [])[1] || '';
  const capas = css.match(/\.m-floor > i:nth-child\(\d\)\s*\{[^}]*\}/g) || [];
  prueba('ninguna capa lleva tinte', capas.length === 4 &&
    capas.every(c => !/background/.test(c)));
  prueba('ni el suelo entero', !/background/.test(regla), regla.trim());

  const alto = Number((/height:\s*calc\((\d+)px/.exec(regla) || [])[1] || 999);
  prueba('se queda pegado a la barra', alto <= 80, alto + 'px');
  // 62 = 6 + 48 + 6 de relleno + 1 + 1 de borde de .m-tabs-bar. Con
  // más, el desenfoque empieza por encima de la barra y corta lo que
  // queda justo encima (Axel, 2026-12-16).
  prueba('y empieza justo en el borde de arriba de la barra', alto === 62, alto + 'px');
  prueba('por debajo de ella en z-index', /z-index:\s*8990/.test(regla));
  prueba('el borde lo sigue pintando la barra',
    /\.m-tabs::before\s*\{[^}]*height:\s*calc\(16px \+ env\(safe-area-inset-bottom/.test(css));
}

grupo('y no toca nada más del armazón');
{
  // Esto es SÓLO el suelo. Ni contenedor fijo, ni recorte del eje X,
  // ni reglas en el <html>: eso va aparte y se prueba aparte.
  prueba('el body no se fija',
    !/body\.m-shell\.m-on\s*\{[^}]*position:\s*fixed/.test(css));
  prueba('el raíz no se toca',
    !/html:has\(body\.m-shell\.m-on\)/.test(css));
  prueba('#mScreens sigue como estaba',
    !/body\.m-shell\.m-on\s*>\s*\.m-screens/.test(css));
}

grupo('la barra no desenfoca por segunda vez');
{
  // Axel, 2026-12-16, opción C de la lámina "Lighter blur": el suelo
  // (.m-floor, cuatro capas) ya desenfoca lo que pasa por debajo de la
  // barra, y la barra lo volvía a desenfocar a 36 px encima, en cada
  // fotograma del scroll. Ahora sólo el suelo; la barra, sin desenfoque y
  // un poco más oscura (del 38 % al 55 %) para que se siga leyendo.
  const bar = (/\.m-tabs-bar\s*\{([^}]*)\}/.exec(css) || [])[1] || '';
  prueba('sin desenfoque propio, tampoco el de Safari', !/backdrop-filter/.test(bar), bar.trim().slice(0, 160));
  prueba('con el tinte al 55 %', /background:\s*rgba\(10,16,26,\.55\)/.test(bar));
  prueba('el suelo sigue con sus cuatro capas', (css.match(/\.m-floor > i:nth-child\([1-4]\)\s*\{[^}]*backdrop-filter/g) || []).length === 4);
}

console.log('\n' + (mal ? mal + ' fallos' : 'todo bien') +
  '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
