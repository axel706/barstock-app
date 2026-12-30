#!/usr/bin/env node
/*
 * ── "White" del teléfono: la letra oscura, generada ───────────────────
 *
 * El fondo liso blanco (src/fondo.js, "Own background"; Axel, 2026-12-30:
 * "blanco letra oscura") es el único que necesita otra letra: la app del
 * teléfono está escrita entera para ir sobre algo oscuro, y lo que va
 * SUELTO sobre el fondo —títulos, rótulos, botones de cristal— es blanco
 * sobre blanco. Las tarjetas no: siguen siendo oscuras, con su letra
 * clara de siempre.
 *
 * Retocar a mano lo suelto es una lista de unas doscientas clases que
 * nadie va a mantener: la pantalla que se quede fuera sale en blanco, sin
 * que nadie lo vea hasta que alguien la abra. Así que se GENERA, como
 * desk-ficha.css. De styles/mobile-app.css se toma cada regla que pone un
 * color y se escribe otra igual, en el mismo orden y con la misma
 * especificidad (el prefijo va en :where), con los DOS colores: el de
 * siempre y su versión oscura. Cuál se usa lo dice --ko, que cada elemento
 * hereda de la superficie en la que está: vacío (`--ko: ;`) es "estoy sobre
 * algo oscuro" y sale el de siempre; `initial` es "voy suelto" y sale el
 * oscuro (`--kc: var(--ko) #9fb0c4; color: var(--kc, #465e7c)`: con --ko sin
 * valor, --kc no vale y entra el de detrás de la coma).
 *
 * Qué superficie es oscura no se apunta a mano: se saca de su propio
 * `background`, y --ko va EN LA MISMA regla que lo pinta. Así, si otra
 * regla le quita el fondo a una tarjeta o la vuelve de cristal, gana
 * también su --ko, sin tener que pensarlo.
 *
 *   node tools/fondo-claro.js           (escribe styles/fondo-claro.css)
 *   node tools/fondo-claro.js --check   (sólo compara; sale 1 si difiere)
 *
 * Todo cuelga de html.fondo-claro: sin el blanco puesto no toca nada.
 */
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
const SALIDA = path.join(RAIZ, 'styles/fondo-claro.css');

// ── Colores ──────────────────────────────────────────────────────────
const RE_COLOR = /#[0-9a-fA-F]{3,8}\b|rgba?\([^()]*\)/g;
function leerColor(t) {
  if (t[0] === '#') {
    let h = t.slice(1);
    if (h.length <= 4) h = h.split('').map(x => x + x).join('');
    const n = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
    return [...n, h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1];
  }
  const v = t.replace(/^rgba?\(|\)$/g, '').split(/[\s,/]+/).filter(Boolean).map(parseFloat);
  return v.length < 3 || v.some(isNaN) ? null : [v[0], v[1], v[2], v[3] === undefined ? 1 : v[3]];
}
const lineal = (v) => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
const luz = (c) => .2126 * lineal(c[0]) + .7152 * lineal(c[1]) + .0722 * lineal(c[2]);
const sobreBlanco = (c) => 1.05 / (luz(c) + .05);
function aHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m, l = (M + m) / 2;
  if (!d) return [0, 0, l];
  const h = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
}
function deHsl(h, s, l) {
  const f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return [f(0), f(8), f(4)];
}
// El mismo tono, oscuro. Cuánto, según lo que era: lo blanco es lo que
// más tiene que leerse, lo gris sigue siendo secundario, y lo de color
// (verde, ámbar, rojo) conserva su color.
function oscuro(c) {
  const L = luz(c), [h, s] = aHsl(c), vivo = s > .45 && L < .82;
  const meta = vivo ? 5.6 : L > .8 ? 15 : L > .55 ? 9.5 : 6.6;
  const hh = s < .04 ? 217 : h, ss = vivo ? Math.min(s, .9) : Math.max(.28, Math.min(s, .45));
  let a = 0, b = 1;
  for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (sobreBlanco(deHsl(hh, ss, m)) < meta) b = m; else a = m; }
  const [r, g, z] = deHsl(hh, ss, a);
  const alfa = c[3] < 1 ? Math.max(.78, c[3]) : 1;
  return alfa < 1 ? 'rgba(' + [r, g, z].join(',') + ',' + +alfa.toFixed(2) + ')' : '#' + [r, g, z].map(x => x.toString(16).padStart(2, '0')).join('');
}
const esClaro = (c) => c[3] > .3 && sobreBlanco(c) < 3.4;

// ── Leer la hoja: reglas con sus @ de fuera, en orden ────────────────
function reglas(css) {
  const t = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  (function anda(i, fin, env) {
    while (i < fin) {
      const a = t.indexOf('{', i);
      if (a < 0 || a >= fin) return;
      const sel = t.slice(i, a).trim().replace(/^[;}\s]+/, '').replace(/\s+/g, ' ');
      let p = 1, j = a + 1;
      while (j < fin && p) { if (t[j] === '{') p++; else if (t[j] === '}') p--; j++; }
      if (/^@(media|supports|container)/.test(sel)) anda(a + 1, j - 1, /max-width:\s*640px\)$/.test(sel) ? env : env.concat(sel));
      else if (sel[0] !== '@') out.push({ sel, env, decl: t.slice(a + 1, j - 1) });
      i = j;
    }
  })(0, t.length, []);
  return out;
}
// Parte por `sep` sin entrar en paréntesis ni comillas.
function partir(s, sep) {
  const o = []; let p = 0, c = '', q = '';
  for (const x of s) {
    if (q) { if (x === q) q = ''; } else if (x === '"' || x === "'") q = x;
    else if (x === '(' || x === '[') p++; else if (x === ')' || x === ']') p--;
    if (x === sep && !p && !q) { o.push(c.trim()); c = ''; } else c += x;
  }
  if (c.trim()) o.push(c.trim());
  return o;
}

// ── Qué superficies son oscuras ──────────────────────────────────────
// Las que no se ven en su `background`: la imagen la pone el JS, o es un
// degradado que sólo oscurece el pie.
const OSCURAS_A_MANO = ['body.m-shell .m-set-bg'];
// Las que son oscuras pero transparentes a propósito: el telón de detrás
// de una hoja y los tintes del desenfoque. No se les pone nada debajo.
const TELON = /sheet-bg|\.m-band\b|\.m-tabs::|\.m-shell(\.fondo-vivo)?::|telon|velo|-bg\b|::(before|after)/;
const PAGINA = /^(html|body)[^\s>+~]*(\s+body[^\s>+~]*)?$/;
function esOscura(v) {
  if (/var\(--(tinta|hero-[\w]+)\)/.test(v)) return true;
  const cs = (v.match(RE_COLOR) || []).map(leerColor).filter(Boolean);
  if (!cs.length) return false;
  const alfa = cs.reduce((s, c) => s + c[3], 0) / cs.length;
  const peso = cs.reduce((s, c) => s + c[3], 0) || 1;
  const L = cs.reduce((s, c) => s + luz(c) * c[3], 0) / peso;
  return (alfa >= .45 && L < .2) || (alfa >= .9 && L < .36);
}

const PROPS = /^(color|background|background-color|border(-(top|right|bottom|left))?(-color)?|-webkit-text-fill-color|fill|stroke|text-shadow|background-(size|position|repeat|clip|origin)|-webkit-background-clip)$/;

const OSCURO = '--ko: ;--kluz:255,255,255;--khueco:1';
const HEREDA = '--ko:inherit;--kluz:inherit;--khueco:inherit';
const SUELTO = '--ko:initial;--kluz:15,23,42;--khueco:.22';

function generar(css) {
  // Letra e iconos: con los dos colores. `x` es la variable, una por
  // propiedad: con la misma, el `fill` de una regla pisaría el `color` de
  // otra.
  const letra = (p, v, imp, x) => {
    if (!(v.match(RE_COLOR) || []).some(t => { const c = leerColor(t); return c && esClaro(c); })) return p + ':' + v + imp;
    const osc = v.replace(RE_COLOR, t => { const c = leerColor(t); return c && esClaro(c) ? oscuro(c) : t; });
    return '--' + x + ':var(--ko) ' + v + imp + ';' + p + ':var(--' + x + ',' + osc + ')' + imp;
  };
  // Cristales y bordes: el blanco translúcido pasa a tinta translúcida, y
  // lo oscuro translúcido (un hueco) se queda en casi nada.
  const cristal = (v) => v.replace(RE_COLOR, t => {
    const c = leerColor(t);
    if (!c || c[3] >= 1 || !c[3]) return t;
    if (Math.min(...c.slice(0, 3)) === 255) return 'rgba(var(--kluz),' + c[3] + ')';
    if (c[3] <= .5 && luz(c) < .03) return 'rgba(' + c.slice(0, 3) + ',calc(' + c[3] + '*var(--khueco)))';
    return t;
  });
  // Los botones de cristal de color (el azul, el verde y el rojo, al 42 %):
  // sobre blanco son un pastel, pero al pasarles una tarjeta por debajo se
  // volvían oscuros con la letra oscura. El mismo pastel, casi opaco.
  const pastel = (v) => {
    const c = leerColor(v);
    if (!c || !/^rgba\([^()]*\)$/.test(v) || c[3] < .3 || c[3] > .7 || luz(c) < .12) return null;
    return 'rgba(' + c.slice(0, 3).map(x => Math.round(x * c[3] + 255 * (1 - c[3]))) + ',.93)';
  };

  const cuerpo = [];
  let env = '';
  for (const r of reglas(css)) {
    const sels = partir(r.sel, ',').filter(s => !/^(from|to|[\d.]+%)$/.test(s));
    if (!sels.length || /^:root/.test(r.sel)) continue;
    const telon = sels.some(s => TELON.test(s));
    // El fondo de la página es de fondo-liso.css: aquí sólo su letra.
    const pagina = sels.every(s => PAGINA.test(s));
    const out = [];
    for (const d of partir(r.decl, ';')) {
      const i = d.indexOf(':');
      const p = d.slice(0, i).trim().toLowerCase();
      if (i < 0 || !PROPS.test(p)) continue;
      const m = /\s*!important\s*$/.exec(d), v = d.slice(i + 1).replace(/\s*!important\s*$/, '').trim().replace(/\s+/g, ' '), imp = m ? ' !important' : '';
      if (/^background(-color)?$/.test(p)) {
        if (pagina) continue;
        const osc = esOscura(v);
        // Una tarjeta translúcida contaba con un fondo oscuro detrás:
        // debajo de ella va ese gris, y se ve como siempre.
        const deja = !telon && osc && !/var\(--tinta/.test(v) &&
          (/var\(--hero/.test(v) || (v.match(RE_COLOR) || []).map(leerColor).filter(Boolean).some(c => c[3] < .97));
        const p1 = !osc && pastel(v);
        if (p1) out.push('--kg:var(--ko) ' + v + imp + ';' + p + ':var(--kg,' + p1 + ')' + imp);
        else if (!osc) out.push(p + ':' + cristal(v) + imp);
        else if (!deja) out.push(p + ':' + v + imp);
        else if (/gradient|url\(|var\(/.test(v)) out.push(p + ':' + v + imp, 'background-color:#43474f' + imp);
        else out.push('background:linear-gradient(' + v + ',' + v + '),#43474f' + imp);
        if (!telon) out.push((osc ? OSCURO : HEREDA).split(';').map(x => x + imp).join(';'));
      } else if (/background-(size|position|repeat|clip|origin)$/.test(p)) {
        // `background` a secas se los lleva por delante: van otra vez.
        if (!pagina) out.push(p + ':' + v + imp);
      } else if (/^border/.test(p)) out.push(p + ':' + cristal(v) + imp);
      else if (p === 'text-shadow') out.push('--ks:var(--ko) ' + v + imp + ';text-shadow:var(--ks,none)' + imp);
      else out.push(letra(p, v, imp, { color: 'kc', fill: 'kf', stroke: 'kt' }[p] || 'kw'));
    }
    if (!out.length) continue;
    const e = r.env.join('{');
    if (e !== env) { cuerpo.push((env ? '}'.repeat(env.split('{').length) : '') + (e ? e + '{' : '')); env = e; }
    cuerpo.push(sels.map(colgar).join(',') + '{' + out.join(';') + '}');
  }
  if (env) cuerpo.push('}'.repeat(env.split('{').length));

  return '/* ── Generado por tools/fondo-claro.js desde styles/mobile-app.css ──\n' +
    '   No se edita a mano: se cambia mobile-app.css (o, lo que sólo es del\n' +
    '   blanco, styles/fondo-liso.css) y se corre `node tools/fondo-claro.js`.\n' +
    '   Es la letra oscura del fondo liso White; qué hace y por qué, allí. */\n' +
    '@media (max-width: 640px) {\n' +
    ':where(html.fondo-claro) body{' + SUELTO + '}\n' +
    // Lo que no es la app del teléfono (las ventanas, la entrada con PIN, el
    // escáner) cuelga de <body> con su propio fondo oscuro, en otra hoja.
    ':where(html.fondo-claro body) > :where(:not(#mScreens, #mBand, #mDock, #mFloor)){' + OSCURO + '}\n' +
    cuerpo.join('\n') + '\n' +
    OSCURAS_A_MANO.map(colgar).join(',') + '{' + OSCURO + '}\n}\n';
}
// :where no suma: cada regla pesa lo mismo que la suya de mobile-app.css.
function colgar(s) {
  if (/^html\b/.test(s)) return s.replace(/^html/, 'html:where(.fondo-claro)');
  return ':where(html.fondo-claro) ' + s;
}

module.exports = { generar, reglas, oscuro, leerColor, sobreBlanco };
if (require.main === module) {
  const css = generar(fs.readFileSync(path.join(RAIZ, 'styles/mobile-app.css'), 'utf8'));
  if (process.argv.includes('--check')) {
    const hay = fs.existsSync(SALIDA) ? fs.readFileSync(SALIDA, 'utf8') : '';
    console.log(hay === css ? 'styles/fondo-claro.css está al día' : 'styles/fondo-claro.css NO está al día: corre node tools/fondo-claro.js');
    process.exit(hay === css ? 0 : 1);
  }
  fs.writeFileSync(SALIDA, css);
  console.log('styles/fondo-claro.css: ' + Math.round(css.length / 1024) + ' KB');
}
