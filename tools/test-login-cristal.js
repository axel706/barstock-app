#!/usr/bin/env node
/*
 * ── El cristal del login, UNA capa ──────────────────────────────────
 *
 * En el teléfono se veían dos rayas finas en la tarjeta de entrada: una
 * por todo el borde izquierdo y otra en la esquina superior derecha.
 *
 * La causa: `#authCardBrand` y `#authCardBody` pintaban cada uno su
 * propio cristal —mismo `background`, mismo `border`, mismo
 * `box-shadow` interior y su propio `backdrop-filter`— y se unían
 * quitando el borde que se tocaba.
 *
 * Dos `backdrop-filter` hermanos son dos capas de desenfoque
 * independientes: cada una muestrea el fondo por su cuenta, así que en
 * la juntura queda costura, y contra el borde redondeado del padre el
 * desenfoque no llega al último subpíxel y el fondo se cuela como una
 * raya clara.
 *
 * Los dos lados eran idénticos en los dos temas. Nunca fueron dos
 * superficies: eran una, dibujada dos veces.
 *
 * Lo que se protege:
 *
 *   1. El cristal lo pinta SÓLO #authCard.
 *   2. Los hijos no vuelven a tener fondo, borde ni desenfoque.
 *   3. El color del borde está en una variable, no repetido por tema.
 *   4. Ya no hay malabar de bordes en la media query del móvil.
 *
 *   node tools/test-login-cristal.js
 */

const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

const auth = fs.readFileSync(path.join(RAIZ, 'styles/auth.css'), 'utf8');
const movil = fs.readFileSync(path.join(RAIZ, 'styles/mobile.css'), 'utf8');

// El cuerpo de una regla, por su selector exacto.
function bloque(css, selector) {
  const re = new RegExp('(^|[\\n}])\\s*' +
    selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}', 'm');
  const m = re.exec(css);
  return m ? m[2] : null;
}

grupo('el cristal vive en el contenedor');
{
  const card = bloque(auth, '#authCard');
  prueba('#authCard existe', !!card);
  prueba('y lleva el fondo', /background:/.test(card), card);
  prueba('el borde', /border:\s*1px solid/.test(card));
  prueba('el brillo interior', /inset 0 1px 0/.test(card));
  prueba('y el desenfoque', /backdrop-filter:/.test(card));
}

grupo('los hijos no vuelven a pintar cristal');
{
  // Lo que causaba las costuras era el `backdrop-filter` repetido, no
  // un fondo. Un velo plano encima es otra cosa y sí está permitido:
  // es lo que separa la cabecera del formulario.
  for (const sel of ['#authCardBrand', '#authCardBody']) {
    const b = bloque(auth, sel);
    prueba(sel + ' existe', !!b);
    prueba(sel + ' sin borde',      !/border(?!-radius)/.test(b), b);
    prueba(sel + ' sin desenfoque', !/backdrop-filter/.test(b), b);
    prueba(sel + ' sin sombra',     !/box-shadow/.test(b), b);
  }
  const cuerpo = bloque(auth, '#authCardBody');
  prueba('el formulario no tiene fondo propio', !/background/.test(cuerpo), cuerpo);
}

grupo('el velo de la cabecera');
{
  const marca = bloque(auth, '#authCardBrand');
  prueba('lo lleva la marca', /background:\s*var\(--auth-cabecera\)/.test(marca), marca);
  // Por variable, no por valor: claro y oscuro necesitan tintes
  // opuestos —oscuro suma negro, claro suma blanco— y con el valor a
  // pelo el tema claro se vería como un parche sucio.
  prueba('oscuro define su tinte', /--auth-cabecera:\s*rgba\(15,23,42/.test(auth));
  prueba('y claro el suyo, en blanco',
    /--auth-cabecera:\s*rgba\(255,255,255/.test(auth));
  prueba('es un fondo plano, no otro desenfoque',
    !/--auth-cabecera[^;]*blur/.test(auth));
}

grupo('y no vuelve a haber un segundo backdrop-filter en la tarjeta');
{
  // Cualquier hijo con su propio desenfoque reabre el mismo fallo.
  const hijos = (auth.match(/#authCard\w+[^{]*\{[^}]*backdrop-filter[^}]*\}/g) || []);
  prueba('ningún #authCard* hijo lo lleva', hijos.length === 0, hijos.join(' / '));
}

grupo('el color del borde está en una variable, no repetido por tema');
{
  prueba('se define --auth-linea', /--auth-linea:/.test(auth));
  prueba('y el borde la usa', /border:\s*1px solid var\(--auth-linea\)/.test(auth));
  // El tema claro cambia la variable, no tres reglas con tres valores.
  const claro = bloque(auth, 'body.light #authCard');
  prueba('body.light sólo redefine variables', !!claro && !/border:|background:\s*rgba/.test(claro), claro);
}

grupo('la media query del móvil ya no hace malabares con los bordes');
{
  prueba('nada de border-right-style en la marca',
    !/#authCardBrand\s*\{[^}]*border-right-style/.test(movil));
  prueba('nada de border-left-style en el cuerpo',
    !/#authCardBody\s*\{[^}]*border-left-style/.test(movil));
  // La raya bajo la marca sí se queda, pero pedida a propósito y con
  // la variable, no de rebote del box-shadow del cuerpo.
  prueba('la raya bajo la marca se pide con la variable',
    /#authCardBody\s*\{[^}]*border-top:\s*1px solid var\(--auth-linea\)/.test(movil));
}

grupo('el aviso del login se lee antes de volver a pulsar');
{
  // Con el HTML de src/html/ en su sitio, como lo ve el navegador: el login
  // salió a src/html/login.js (fase 4 de docs/plan-index.md).
  const idx = require('./index-entero').indexEntero();
  const i = idx.indexOf('<div id="authOverlay">');
  const card = idx.slice(i, idx.indexOf('id="locCurtain"'));

  const pos = (frag) => card.indexOf(frag);
  const aviso = pos('id="authMsg"');
  prueba('el aviso existe', aviso !== -1);
  // Estaba al final, debajo de "Sign up": con el teclado abierto caía
  // fuera de la vista, así que pulsabas Login y no pasaba nada visible.
  prueba('va por encima del botón de Login', aviso < pos('id="authLoginBtn"'),
    aviso + ' vs ' + pos('id="authLoginBtn"'));
  prueba('y por encima del pie', aviso < pos('id="authFoot"'));
  prueba('justo después del subtítulo', aviso > pos('id="authSub"'));
  // Si no se anuncia, quien usa lector de pantalla sigue sin enterarse.
  prueba('se anuncia solo', /id="authMsg"[^>]*aria-live="polite"/.test(card));

  const b = bloque(auth, '#authMsg:not(:empty)');
  prueba('y separa de lo que viene DEBAJO',
    /margin-bottom/.test(b) && !/margin-top/.test(b), b);
}

grupo('los dos logos (Axel, 2027-01-02, la 1)');
{
  const login = fs.readFileSync(path.join(RAIZ, 'src/html/login.js'), 'utf8');
  prueba('BarStock y HouStock, en ese orden y con la raya en medio',
    /auth-marcas">\s*<span class="auth-brand-type">Bar<b class="bs-stock">Stock<\/b>[\s\S]*?<i class="auth-raya"[\s\S]*?<span class="auth-brand-type marca-hou">Hou<b class="bs-stock">Stock<\/b>/.test(login));
  prueba('los colores de HouStock van con su palabra, también en la computadora',
    /--bs-stock-grad:[^;]*#fb7155/.test(bloque(auth, '.auth-marcas .marca-hou') || '') && /#fb7155/.test(bloque(auth, '.auth-marcas .marca-hou .auth-brand-dot') || ''));
  const fila = bloque(movil, '.auth-marcas') || '', letra = bloque(movil, '.auth-marcas .auth-brand-type') || '';
  prueba('en el teléfono en fila; en la computadora, uno arriba del otro', /flex-direction: row/.test(fila) && /flex-direction:column/.test(bloque(auth, '.auth-marcas') || ''));
  prueba('la cabecera mide lo de antes: 28px de alto', /height: 28px/.test(fila));
  // El ancho de los dos en em de su letra: 5.45 (139px a 24) y 5.8 con aire.
  const [, min, vw, max] = (/clamp\((\d+)px, ([\d.]+)vw, (\d+)px\)/.exec(letra) || []).map(Number);
  for (const w of [320, 360, 375, 393, 430]) {
    const f = Math.min(max, Math.max(min, w * vw / 100)), hueco = Math.min(16, Math.max(9, w * .04));
    prueba('caben en ' + w, f * 5.45 + f * 5.8 + 2 * hueco + 1 <= w - 28 - 2 - 24, (f * 11.25 + 2 * hueco + 1).toFixed(0));
  }
  const ov = bloque(auth, '#authOverlay') || '', card = bloque(auth, '#authCard') || '';
  prueba('más alta que la pantalla (Sign up), se puede subir hasta los logos', /align-items:flex-start/.test(ov) && /margin:auto 0/.test(card));
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') +
            '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
