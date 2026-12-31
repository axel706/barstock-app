// El vidrio grueso de la base (Axel, 2026-12-30: "there's not even liquid on
// that bottom part… it should start above that line" y "there's math behind
// that"). El cero es donde empieza el licor, el lleno sigue siendo 100 %, y
// leer, arrastrar y dibujar usan la misma curva.
const fs = require('fs'), path = require('path');
global.window = {};
const root = path.join(__dirname, '..');
require(path.join(root, 'src/bottle-profiles.js'));
const B = global.window.BarStockBottleProfiles;
let mal = 0;
const ok = (c, t) => { if (!c) { mal++; console.log('MAL', t); } };
const cerca = (a, b, e) => Math.abs(a - b) <= e;

const con = Object.keys(B.PROFILES).filter((k) => B.PROFILES[k].base);
for (const k of ['eagle_rare', 'eh_taylor', 'dads_hat', 'empress', 'st_germain', 'whistlepig']) ok(con.includes(k), k + ' tiene base de vidrio');
const W = 200, H = 640, P = 8;
// Los puntos de un trazo hecho de M L H V Q Z: las Q, muestreadas.
function puntos(d) {
  const t = d.match(/[MLHVQZ]|-?[\d.]+/g); let i = 0, x = 0, y = 0, c = ''; const o = [];
  while (i < t.length) {
    if (/[A-Z]/.test(t[i])) c = t[i++];
    if (c === 'Z') continue;
    if (c === 'H') x = +t[i++]; else if (c === 'V') y = +t[i++];
    else if (c === 'Q') {
      const [a, b, m, n] = [+t[i++], +t[i++], +t[i++], +t[i++]];
      for (let s = 1; s <= 10; s++) { const u = s / 10; o.push([(1 - u) ** 2 * x + 2 * u * (1 - u) * a + u * u * m, (1 - u) ** 2 * y + 2 * u * (1 - u) * b + u * u * n]); }
      x = m; y = n; continue;
    } else { x = +t[i++]; y = +t[i++]; }
    o.push([x, y]);
  }
  return o;
}
for (const k of con) {
  const p = B.PROFILES[k], [c, e] = p.base, bajo = Math.min(c, e), alto = Math.max(c, e);
  ok(B.isValidProfile(p), k + ' es válida');
  ok(B.floorOf(k) === bajo, k + ' empieza en su piso');
  ok(B.fractionAt(k, bajo) === 0 && B.fractionAt(k, 0) === 0, k + ': 0 en el vidrio y debajo');
  ok(cerca(B.fractionAt(k, p.yFull), 1, 1e-9), k + ': 1 en la línea de lleno');
  ok(cerca(B.heightFor(k, 0), bajo, 1e-6) && cerca(B.heightFor(k, 1), p.yFull, 1e-6), k + ': alturas de 0 y de 1');
  let antes = -1;
  for (let i = 0; i <= 20; i++) {
    const f = i / 20, y = B.heightFor(k, f);
    ok(y > antes, k + ' sube con el nivel ' + f); antes = y;
    ok(cerca(B.fractionAt(k, y), f, 1e-4), k + ' ida y vuelta en ' + f);
    const d = B.liquidFor(k, y, W, H, P);
    if (!f) { ok(d === '' || !B.heightFor(k, 0) || puntos(d).every((q) => q[1] >= B.yToPx(k, bajo, W, H, P) - .1), k + ' vacía sin licor'); continue; }
    // Ningún punto del licor debajo del vidrio ni encima de su nivel.
    const cx = W / 2, R = B.radiusAt(k, e) * B.boxFor(k, W, H, P).maxR;
    for (const [x, yy] of puntos(d)) {
      const s = Math.min(1, Math.abs(x - cx) / R), piso = B.yToPx(k, c + (e - c) * s * s, W, H, P);
      ok(yy <= piso + .1 && yy >= B.yToPx(k, y, W, H, P) - .1, k + ' licor fuera de sitio en ' + f);
    }
  }
  // A la misma altura, lee menos que sin el vidrio; nunca más.
  const sin = Object.assign({}, p); delete sin.base; B.PROFILES['~' + k] = sin;
  for (const y of [alto + .01, .2, .4, .6]) if (y < p.yFull) ok(B.fractionAt(k, y) < B.fractionAt('~' + k, y), k + ' lee menos a ' + y);
  delete B.PROFILES['~' + k];
  ok(B.baseFor(k, W, H, P).startsWith('M'), k + ' dibuja su vidrio');
}
// Una sin vidrio grueso no cambia: el rectángulo hasta abajo y el cero en la base.
ok(B.floorOf('titos') === 0 && B.baseFor('titos', W, H, P) === '' && B.fractionAt('titos', .02) > 0, 'Tito’s, como siempre');
ok(/^M0 [\d.]+ H200\.00 V640\.00 H0 Z$/.test(B.liquidFor('titos', .4, W, H, P)), 'Tito’s: rectángulo');
for (const b of [[.3, .31], [0, .05], [.05], [.05, .8], 'x']) ok(!B.isValidProfile(Object.assign({}, B.PROFILES.eagle_rare, { base: b })), 'base mala: ' + b);
// ── El fondo hundido del vino (Axel, 2026-12-31: "reduce el volumen… pero
// tiene líquido alrededor… no verse negro"): el licor llega a la base y cubre
// el cono, que sólo es una línea; la cuenta le quita el cono a cada altura.
const hun = Object.keys(B.PROFILES).filter((k) => B.PROFILES[k].hueco);
ok(hun.length >= 19 && ['william_hill', 'whitehaven', 'luccio', 'santa_margherita', 'wycliff'].every((k) => hun.includes(k)), 'los fondos hundidos: ' + hun.length);
for (const k of hun) {
  const p = B.PROFILES[k];
  ok(B.isValidProfile(p) && !p.base, k + ' es válida, sin base de vidrio');
  ok(B.floorOf(k) === 0 && B.fractionAt(k, 0) === 0 && B.fractionAt(k, .02) > 0, k + ' empieza en la base');
  ok(cerca(B.fractionAt(k, p.yFull), 1, 1e-9), k + ': 1 en la línea de lleno');
  // Nada negro: a cualquier nivel el licor es el rectángulo hasta abajo.
  for (const f of [.04, .1, .3, 1]) { const y = B.heightFor(k, f); ok(/^M0 [\d.]+ H200\.00 V640\.00 H0 Z$/.test(B.liquidFor(k, y, W, H, P)), k + ' el licor llega a la base en ' + f); ok(cerca(B.fractionAt(k, y), f, 1e-4), k + ' ida y vuelta en ' + f); }
  // La línea del cono: arriba, su alto; abajo, casi de pared a pared.
  const d = puntos(B.baseFor(k, W, H, P)), arriba = Math.min(...d.map((q) => q[1]));
  ok(cerca(arriba, B.yToPx(k, p.hueco, W, H, P), .5), k + ' su línea sube hasta ' + p.hueco);
  // Cabe menos ahí abajo, y lo que falta es el cono: un domo de tres cuartos del
  // ancho (un poco menos donde el talón redondo ya cierra la botella).
  const sin = Object.assign({}, p); delete sin.hueco; B.PROFILES['~' + k] = sin;
  for (const y of [p.hueco / 2, p.hueco, .3, .6]) if (y < p.yFull) ok(B.fractionAt(k, y) < B.fractionAt('~' + k, y), k + ' lee menos a ' + y);
  const falta = B.volumeTo('~' + k, .5) - B.volumeTo(k, .5), cono = p.hueco * .75 ** 2 / 2;
  ok(falta > cono * .65 && falta < cono * 1.01, k + ' le quita el cono: ' + falta.toFixed(4) + ' de ' + cono.toFixed(4));
  delete B.PROFILES['~' + k];
}
for (const h of [0, -.1, .3, .9, 'x']) ok(!B.isValidProfile(Object.assign({}, B.PROFILES.william_hill, { hueco: h })), 'hueco malo: ' + h);
ok(!B.isValidProfile(Object.assign({}, B.PROFILES.william_hill, { base: [.03, .04] })), 'hueco y base a la vez, no');
// El conteo no deja arrastrar por debajo del vidrio, y los tres dibujos usan el mismo licor.
const lee = (f) => fs.readFileSync(path.join(root, f), 'utf8');
ok(/Math\.max\(P\(\)\.floorOf\(key\), Math\.min\(prof\.yFull, y\)\)/.test(lee('src/count-panel.js')), 'arrastre desde el piso');
for (const f of ['src/count-panel.js', 'src/product-hero.js', 'src/home-cartas.js']) ok(/liquidFor\(/.test(lee(f)), f + ' usa liquidFor');
console.log(mal ? mal + ' mal' : 'todo bien (' + con.length + ' con base de vidrio, ' + hun.length + ' con el fondo hundido)');
process.exit(mal ? 1 : 0);
