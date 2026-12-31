#!/usr/bin/env node
/*
 * ── Las marcas de la botella (Axel, 2026-11-21, opción A2·7) ────────
 *
 * Cada silueta puede llevar dónde van sus etiquetas, su sello y sus
 * renglones de texto, para que quien cuenta piense "llega al nombre" en
 * vez de adivinar un porcentaje. Se dibujan en el panel de conteo:
 * etiquetas y sello como contorno punteado y tenue, sin relleno; cada
 * renglón de texto, el nombre incluido, como barras del grueso de sus
 * letras, cortadas donde se cortan sus palabras.
 *
 * Lo que se protege:
 *
 *   1. NINGUNA palabra real (Axel: "no dejes eso como palabra real"):
 *      ni <text>, ni el nombre en los datos.
 *   2. Las marcas no cuentan: el volumen y la línea de llena son los
 *      mismos con y sin ellas.
 *   3. Una silueta sin marcas se dibuja igual que antes (cadena vacía).
 *   4. Woodford, Elijah Craig y Basil Hayden las llevan, bien formadas y
 *      dentro de la botella.
 *   5. El grueso de cada barra es el de sus letras (g de los datos), y
 *      cada renglón tiene una barra por palabra.
 *   6. El panel de conteo las pinta dentro del vidrio, y el CSS las pone
 *      punteadas, tenues y sin relleno.
 *
 *   node tools/test-silueta-marcas.js
 */

const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + d : '')); }
}

global.window = {};
new Function(leer('src/bottle-profiles.js'))();
const B = window.BarStockBottleProfiles;
const W = 200, H = 260, PAD = 12;
// Una silueta de prueba con sólo etiqueta, sello y texto rectos: las de verdad se
// van calcando de la foto. Son las marcas que Woodford llevó hasta la tanda 30.
B.PROFILES._recta = Object.assign({}, B.PROFILES.woodford, { marcas: [
  {tipo: 'etiqueta', y: [0.74, 0.81], ancho: 0.92, renglones: [{g: 0.0276, largo: 0.84, palabras: [4, 4]}]},
  {tipo: 'sello', y: 0.615, r: 0.05, renglones: [{g: 0.03, largo: 1.0, palabras: [2]}]},
  {tipo: 'texto', y: [0.43, 0.47], ancho: 0.86, renglones: [{g: 0.0225, largo: 0.685, palabras: [8, 7]}]},
  {tipo: 'etiqueta', y: [0.13, 0.22], ancho: 0.8, renglones: [{g: 0.0253, largo: 0.72, palabras: [3, 2, 1, 5]}, {g: 0.0253, largo: 0.668, palabras: [5, 7]}]}
] });

// Lo mismo con los arcos, los óvalos, el papel rasgado y un sello corrido: son
// las marcas que Baileys, Buffalo Trace, Jameson y Aperol llevaron hasta la 31.
B.PROFILES._formas = Object.assign({}, B.PROFILES.woodford, { marcas: [
  {tipo: 'etiqueta', y: [0.35, 0.464], ancho: 0.82, arco: [0.13, -0.15], renglones: []},
  {tipo: 'texto', y: [0.365, 0.465], ancho: 0.9, arco: 0.14, renglones: [{g: 0.055, largo: 0.9, palabras: [7]}]},
  {tipo: 'etiqueta', y: [0.32, 0.4], ancho: 0.7, forma: 'ovalo', renglones: []},
  {tipo: 'etiqueta', y: [0.28, 0.45], ancho: 0.95, forma: 'roto', rot: 4, renglones: []},
  {tipo: 'sello', y: 0.174, r: 0.045, x: 0.25, renglones: []}
] });

console.log('\nlas que las llevan');
// Las tres de la lámina A2·7, la tanda 1 (aprobada por Axel el
// 2026-11-22) y la tanda 2 (pendiente de su lámina): las mismas reglas
// para todas.
const TANDA1 = ['jameson', 'buffalo_trace', 'bulleit', 'fireball', 'red_label', 'dewars', 'bacardi', 'campari', 'aperol', 'baileys'];
const TANDA2 = ['grey_goose', 'ketel_one', 'captain_morgan', 'malibu', 'cointreau', 'disaronno', 'patron', 'don_julio_blanco', 't1800'];
// La tanda 3 (2026-11-23, en develop pendiente de su lámina).
const TANDA3 = ['casa_noble', 'glenfiddich', 'chivas', 'monkey_shoulder', 'ciroc', 'empress', 'buchanans', 'tullamore', 'blantons'];
// Las tandas 4 y 5, calcadas: también tienen que estar bien formadas.
const TANDA4 = ['oban', 'boulard', 'balvenie', 'michters', 'skrewball', 'bols', 'two_gingers', 'dads_hat', 'whistlepig'];
const TANDA5 = ['frangelico', 'st_germain', 'mozart', 'averna', 'blade_and_bow', 'don_julio_anejo', 'jura', 'drambuie'];
const TANDA6 = ['v360', 'carlo_rossi', 'bluecoat', 'botanist'];
const TANDA7 = ['belvedere', 'st_elder', 'macallan'];
for (const k of ['woodford', 'elijah_craig', 'basil_hayden'].concat(TANDA1, TANDA2, TANDA3, TANDA4, TANDA5, TANDA6, TANDA7)) {
  const P = B.PROFILES[k];
  const ms = P && P.marcas;
  prueba(k + ': lleva marcas', Array.isArray(ms) && ms.length >= 3, ms && ms.length);
  // Una marca girada (`rot`) puede ser más larga que el ancho de la
  // botella: su ancho corre por el giro (ST-GERMAIN va de arriba abajo por
  // su tira, 1.27; la banda de Red Label la cruza en diagonal).
  prueba(k + ': bien formadas (alturas dentro de la botella, de abajo arriba)', Array.isArray(ms) && ms.every(m =>
    (m.x === undefined || (typeof m.x === 'number' && Math.abs(m.x) < 1)) &&
    (m.tipo === 'dibujo' ? (Array.isArray(m.puntos) && m.puntos.length >= 3 && m.puntos.every(([px, py]) => Math.abs(px) <= 1.2 && py > 0 && py < 1))
      : m.tipo === 'sello' ? (m.y > 0 && m.y < 1 && m.r > 0 && m.r < 0.2)
      : (Array.isArray(m.y) && m.y[0] >= 0 && m.y[1] <= 1 && m.y[0] < m.y[1] && m.ancho > 0 && m.ancho <= (m.rot ? 2 : 1.1))) &&
    (m.tipo === 'dibujo' || Array.isArray(m.renglones)) && (m.renglones || []).every(r => r.g > 0 && r.g < 0.1 && r.largo > 0 && r.largo <= 1 &&
      Array.isArray(r.palabras) && r.palabras.length >= 1 && r.palabras.every(n => Number.isInteger(n) && n > 0))));
  prueba(k + ': en los datos no hay palabras, sólo cuántas letras', Array.isArray(ms) &&
    !JSON.stringify(ms).match(/[A-Za-z]{3,}/g).some(w => !['tipo', 'etiqueta', 'sello', 'texto', 'ancho', 'renglones', 'largo', 'palabras', 'rot', 'arco', 'forma', 'ovalo', 'roto', 'pend', 'dibujo', 'puntos', 'justo', 'true'].includes(w)),
    String(JSON.stringify(ms)).slice(0, 120));
}

console.log('\ninclinadas, curvas y con su forma (Axel: "hay botellas con etiquetas diagonales o textos curvos")');
{
  const dib = (k) => B.marcasFor(k, W, H, PAD);
  // Una banda inclinada cruza la botella de lado a lado (Red Label): puede
  // ser más ancha que ella, la silueta la recorta. Sólo las inclinadas.
  prueba('la banda de Red Label va inclinada (sube a la derecha), con sus renglones', /<g transform="rotate\(-\d+\.\d+ [^"]+">[\s\S]*cp-marca[\s\S]*<\/g>/.test(dib('red_label')));
  prueba('un nombre puede ir en arco (un trazo curvo, no una barra recta)', /class="cp-barra-arco"/.test(dib('_formas')));
  prueba('una ilustración puede ser un óvalo', /<ellipse class="cp-marca"/.test(dib('_formas')));
  prueba('el papel rasgado tiene el borde roto', /<path class="cp-marca" d="M[^"]*Z"/.test(dib('_formas')));
  prueba('una etiqueta puede tener el borde de arriba curvo', /<path class="cp-marca" d="M[^"]* Q/.test(dib('_formas')));
  prueba('lo que no lleva nada de eso se dibuja como antes (la recta de prueba, sin giros ni arcos)', !/rotate|cp-barra-arco|<ellipse|<path/.test(dib('_recta')));
  // Un sello a la derecha del eje, no al centro (x).
  const box = B.boxFor('_formas', W, H, PAD);
  const sello = /<circle class="cp-marca" cx="([\d.]+)"/.exec(dib('_formas'));
  prueba('un sello puede ir corrido del eje (a la derecha)', !!sello && Number(sello[1]) > box.cx + 1, sello && sello[1] + ' vs ' + box.cx);
  // Un texto y una etiqueta también (tanda 2): TEQUILA / BLANCO de Don
  // Julio van a la derecha del sello, no al centro; dibujados en el eje
  // tapaban el sello y mentían dónde está el texto. Se prueba con una
  // silueta de mentira: una barra con x 0.5 va centrada a la derecha del
  // eje, y la misma sin x, en el eje.
  {
    const P = B.PROFILES;
    const base = { name: 'Prueba', asp: 3, yFull: 0.7, p: P.woodford.p };
    const barra = (x) => {
      P.__prueba_x = Object.assign({}, base, { marcas: [{ tipo: 'texto', y: [0.3, 0.32], ancho: 0.4, x, renglones: [{ g: 0.02, largo: 1, palabras: [5] }] },
                                                        { tipo: 'etiqueta', y: [0.2, 0.25], ancho: 0.3, x, renglones: [] }] });
      const s = B.marcasFor('__prueba_x', W, H, PAD);
      delete P.__prueba_x;
      const r = /class="cp-barra" x="([\d.]+)" y="[\d.]+" width="([\d.]+)"/.exec(s);
      const e = /class="cp-marca" x="([\d.]+)" y="[\d.]+" width="([\d.]+)"/.exec(s);
      return { texto: r ? Number(r[1]) + Number(r[2]) / 2 : NaN, etiqueta: e ? Number(e[1]) + Number(e[2]) / 2 : NaN, cx: B.boxFor('woodford', W, H, PAD).cx };
    };
    const corrida = barra(0.5), centrada = barra(undefined);
    prueba('un texto puede ir corrido del eje (x), como el sello', corrida.texto > corrida.cx + 5, corrida.texto + ' vs ' + corrida.cx);
    prueba('y una etiqueta también', corrida.etiqueta > corrida.cx + 5, corrida.etiqueta + ' vs ' + corrida.cx);
    prueba('sin x, en el eje', Math.abs(centrada.texto - centrada.cx) < 0.6 && Math.abs(centrada.etiqueta - centrada.cx) < 0.6, centrada.texto + ' / ' + centrada.etiqueta + ' vs ' + centrada.cx);
  }
  // Bordes con su propia inclinación (Axel, con trazos sobre la foto): la
  // etiqueta de Bulleit no es un rectángulo girado, sus bordes suben
  // distinto, y la tira oscura de encima es una cuña.
  // Desde la tanda 29 van calcados: la primera mitad de los puntos es el borde de arriba.
  const bul = B.PROFILES.bulleit.marcas.filter(m => m.tipo === 'dibujo' && m.puntos.length > 80), alz = (m) => { const q = m.puntos, i = q.findIndex((z, j) => j && q[j + 1] && q[j + 1][0] < z[0]); return q[i][1] - q[0][1]; };
  prueba('Bulleit: la tira oscura es una cuña (su borde de arriba baja y el de la etiqueta sube)', bul.some(m => alz(m) < -0.02) && bul.some(m => alz(m) > 0.01), JSON.stringify(bul.map(alz)));
  prueba("Dewar's: el borde de arriba de su etiqueta se hunde (∪)", /* desde la tanda 38, un trazo medido */ B.PROFILES.dewars.marcas.some(m => { const q = m.puntos || [], a = q[0], z = q[q.length - 1], n = q.length >> 1, b = q[n - 1], c = q[n >> 1]; return n >= 7 && a[1] > 0.5 && a[1] < 0.62 && a[0] < -0.6 && b[0] > 0.6 && c[1] < Math.min(a[1], b[1]) - 0.01; }));
  prueba('el trazo curvo tiene su color en el panel', /\.cp-barra-arco\s*\{[^}]*stroke:/.test(leer('styles/count-panel.css')));
}

console.log('\nse dibujan, sin palabras');
const svg = B.marcasFor ? B.marcasFor('_recta', W, H, PAD) : '';
prueba('marcasFor existe y dibuja', typeof B.marcasFor === 'function' && svg.length > 0);
prueba('ni un <text>', !/<text/i.test(svg));
const contornos = (svg.match(/class="cp-marca"/g) || []).length;
const barras = (svg.match(/class="cp-barra"/g) || []).length;
const M = B.PROFILES._recta.marcas;
prueba('un contorno por etiqueta y por sello', contornos === M.filter(m => m.tipo !== 'texto').length, contornos);
prueba('una barra por palabra', barras === M.reduce((s, m) => s + m.renglones.reduce((t, r) => t + r.palabras.length, 0), 0), barras);
prueba('el texto suelto (el nombre) no lleva contorno', M.some(m => m.tipo === 'texto'));
{
  // El grueso es el de las letras: g de la altura útil.
  const box = B.boxFor('_recta', W, H, PAD);
  const nombre = M.find(m => m.tipo === 'texto').renglones[0];
  const alto = (nombre.g * box.usable).toFixed(2);
  prueba('la barra del nombre tiene el grueso de sus letras', new RegExp('class="cp-barra"[^>]*height="' + alto.replace('.', '\\.') + '"').test(svg), alto);
  // Dentro de la botella: ninguna barra se sale del ancho de su altura.
  const xs = [...svg.matchAll(/class="cp-barra" x="([\d.]+)" y="[\d.]+" width="([\d.]+)"/g)].map(m => [Number(m[1]), Number(m[1]) + Number(m[2])]);
  prueba('todas las barras caben en el ancho de la botella', xs.length > 0 && xs.every(([a, b]) => a >= box.cx - box.maxR && b <= box.cx + box.maxR), JSON.stringify(xs.slice(0, 3)));
}

console.log('\nno cuentan');
{
  const sin = Object.assign({}, B.PROFILES.woodford); delete sin.marcas;
  prueba('el volumen es el mismo con y sin marcas', [0.2, 0.5, 0.66].every(y => B.fractionAt(B.PROFILES.woodford, y) === B.fractionAt(sin, y)));
  prueba('una silueta sin marcas no dibuja nada', B.marcasFor('whiskey', W, H, PAD) === '');
  prueba('y sigue siendo válida', B.isValidProfile(B.PROFILES.woodford));
}

console.log('\nen el panel de conteo');
{
  const cp = leer('src/count-panel.js');
  prueba('el panel las pinta dentro del vidrio, sobre el líquido', /<g clip-path="url\(#cpClip\)">[\s\S]*cp-liquid[\s\S]*marcasFor\(key, VB\.w, VB\.h, VB\.pad\)[\s\S]*<\/g>/.test(cp));
  const css = leer('styles/count-panel.css');
  const regla = (/\.cp-marca\s*\{([^}]*)\}/.exec(css) || [])[1] || '';
  prueba('contorno punteado, tenue y sin relleno', /fill:\s*none/.test(regla) && /stroke-dasharray/.test(regla) && /stroke-opacity:\s*\.3/.test(regla), regla.trim());
  prueba('las barras tienen su color', /\.cp-barra\s*\{[^}]*fill:/.test(css));
}

// Lo que Axel pidió al revisar la tanda 3 (2026-11-24): lo grande va
// aunque sea un dibujo o un relieve, y una etiqueta irregular va en piezas.
console.log('\ntanda 3, revisada: lo grande y lo irregular');
{
  const M = (k) => B.PROFILES[k].marcas;
  // El venado es un dibujo con su contorno (Axel, 2026-11-24: "una shape
  // más cercana al venado, en lugar de 2 óvalos"), sacado de la foto.
  // Desde la tanda 37 va calcado en dos piezas, la cabeza con sus astas y el
  // cuello, de 100 puntos o más entre las dos.
  const ven = M('glenfiddich').filter(m => m.tipo === 'dibujo' && m.puntos.length >= 30 && m.puntos.every(([, y]) => y > 0.45 && y < 0.65));
  prueba('Glenfiddich: el venado es un dibujo con su contorno (100 puntos o más)',
    ven.length === 2 && ven[0].puntos.length + ven[1].puntos.length >= 100, ven.map(m => m.puntos.length).join(' + '));
  prueba('Glenfiddich: sus puntos van entre 0.48 y 0.63 de alto', ven.length === 2 &&
    ven.every(m => m.puntos.every(([px, py]) => py >= 0.48 && py <= 0.63 && Math.abs(px) <= 1)));
  prueba('Glenfiddich: ya no lleva los óvalos', !M('glenfiddich').some(m => m.forma === 'ovalo'));
  prueba('el dibujo se pinta: un trazo cerrado con todos sus puntos',
    (B.marcasFor('glenfiddich', W, H, PAD).match(/<path class="cp-marca cp-dibujo" d="M[^"]*Z"/g) || []).length >= 2);
  // El texto de una cinta va en la cinta y sigue su línea media: medidos
  // aparte, cada uno con su curva, el texto quedaba pegado a un borde.
  const cintas = M('chivas').filter(m => m.tipo === 'etiqueta' && Array.isArray(m.arco) && (m.renglones || []).length);
  prueba('Chivas: las dos cintas llevan su texto dentro', cintas.length === 2, cintas.length);
  prueba('Chivas: ningún texto suelto encima de una cinta', !M('chivas').some(m => m.tipo === 'texto' && m.y[0] >= 0.2 && m.y[1] <= 0.35 && m.ancho > 0.5));
  {
    // Cada palabra, a la mitad entre los dos bordes de su cinta.
    const s = B.marcasFor('chivas', W, H, PAD);
    const num = (t) => t.match(/-?\d+\.?\d*/g).map(Number);
    const bandas = (s.match(/<path class="cp-marca" d="M[^"]*Q[^"]*Q[^"]*Z"/g) || []).map((d) => {
      const [l, ya, cx, ca, r, , , yb, , cb] = num(d);
      const q = (p0, c, p2, t) => (1 - t) * (1 - t) * p0 + 2 * t * (1 - t) * c + t * t * p2;
      // x es lineal en t (el control va al centro): t = (x − l) / (r − l).
      return { l, r, mitad: (x) => { const t = (x - l) / (r - l); return (q(ya, ca, ya, t) + q(yb, cb, yb, t)) / 2; } };
    });
    const palabras = (s.match(/<path class="cp-barra-arco" d="[^"]*"/g) || []).map((d) => {
      const n = num(d); const pts = []; for (let i = 0; i + 1 < n.length; i += 2) pts.push([n[i], n[i + 1]]); return pts;
    });
    let peor = 0, vistas = 0;
    for (const b of bandas) for (const pts of palabras) {
      if (!pts.every(([x]) => x > b.l && x < b.r)) continue;
      const y0 = Math.min(...pts.map((p) => p[1])); if (Math.abs(y0 - b.mitad(pts[0][0])) > 12) continue;
      vistas++;
      for (const [x, y] of pts) peor = Math.max(peor, Math.abs(y - b.mitad(x)));
    }
    prueba('Chivas: el texto de las cintas va por su línea media (a medio px)', vistas >= 5 && peor < 0.5, vistas + ' palabras, ' + peor.toFixed(2) + ' px');
  }
  const chv = M('chivas').filter(m => m.tipo === 'etiqueta' && Array.isArray(m.arco) && m.y[0] >= 0.14 && m.y[1] <= 0.41);
  prueba('Chivas: el escudo y sus dos cintas, cada uno con su arco', chv.length === 3, chv.length);
  prueba('Chivas: la cinta de abajo se hunde (∪) y el escudo sube en cresta',
    chv.some(m => m.arco[0] < 0 && m.arco[1] < 0) && chv.some(m => m.arco[0] > 0.1));
  prueba('Chivas: ningún rectángulo tapa la etiqueta entera', !M('chivas').some(m => m.tipo === 'etiqueta' && !m.arco && !m.forma && m.y[1] - m.y[0] > 0.2));
  prueba('Tullamore: TULLAMORE / HEART of IRELAND, debajo de la etiqueta',
    M('tullamore').filter(m => m.tipo === 'dibujo' && Math.max(...m.puntos.map(q => q[1])) < 0.24).length >= 24);
}

console.log('\ntanda 4: calcada (Axel, 2026-11-24: "calcarlas")');
{
  // La etiqueta crema de WhistlePig termina arriba en un ARCO (Axel: "no
  // tiene el shape correcto"; el primer calco la cortaba plana): alta en
  // el eje, más baja en las esquinas, y simétrica.
  {
    const et = B.PROFILES.whistlepig.marcas.filter((m) => m.tipo === 'dibujo' && m.puntos.some(([x, y]) => x < -0.85 && y > 0.3 && y < 0.39) && m.puntos.some(([x, y]) => Math.abs(x) < 0.1 && y > 0.4 && y < 0.5))
      .sort((a, b) => Math.max(...b.puntos.map((q) => q[1])) - Math.max(...a.puntos.map((q) => q[1])))[0];
    const arriba = (x0, x1) => Math.max(...et.puntos.filter(([x]) => x >= x0 && x <= x1).map((q) => q[1]));
    prueba('WhistlePig: la etiqueta sube en arco (0.43 o más en el eje, 0.39 o menos en las esquinas)',
      arriba(-0.1, 0.1) >= 0.43 && arriba(-0.9, -0.8) <= 0.39 && arriba(0.8, 0.9) <= 0.39,
      arriba(-0.1, 0.1) + ' / ' + arriba(-0.9, -0.8) + ' / ' + arriba(0.8, 0.9));
    // Envuelve la botella: sus lados pasan del borde y la silueta la
    // recorta (dentro del borde se veía cortada por los lados).
    // Desde la tanda 38 sigue la foto de frente: la crema llega al borde de la
    // botella a su altura, que ahí mide .9 del ancho.
    prueba('WhistlePig: la etiqueta llega al borde de la botella',
      Math.min(...et.puntos.map((q) => q[0])) <= -0.85 && Math.max(...et.puntos.map((q) => q[0])) >= 0.85);
    prueba('WhistlePig: simétrica', et.puntos.every(([x, y]) => et.puntos.some(([x2, y2]) => Math.abs(x2 + x) < 0.03 && Math.abs(y2 - y) < 0.004)));
  }
  // Desde la tanda 4 las etiquetas se calcan de la foto: cada botella
  // lleva al menos un `dibujo` con su contorno.
  for (const k of TANDA4) {
    const ms = (B.PROFILES[k] && B.PROFILES[k].marcas) || [];
    prueba(k + ': lleva una etiqueta calcada (un dibujo de 12 puntos o más)', ms.some(m => m.tipo === 'dibujo' && m.puntos.length >= 12));
  }
  // Un contorno de pocos puntos (una etiqueta recta) no puede perder sus
  // esquinas: suavizar con curvas entre los puntos MEDIOS redondeaba un
  // rectángulo hasta la mitad de cada lado (la etiqueta de Skrewball salía
  // con la parte de arriba en arco).
  const P = B.PROFILES;
  P.__prueba_d = { name: 'Prueba', asp: 3, yFull: 0.7, p: P.woodford.p,
    marcas: [{ tipo: 'dibujo', puntos: [[-0.6, 0.2], [0.6, 0.2], [0.6, 0.45], [-0.6, 0.45]] }] };
  const box = B.boxFor('__prueba_d', W, H, PAD);
  const d = /class="cp-marca cp-dibujo" d="([^"]*)"/.exec(B.marcasFor('__prueba_d', W, H, PAD));
  // Los puntos por donde pasa la curva: el de inicio y, en cada Q, su
  // punto medio (t = ½: ¼ del anterior, ½ del control y ¼ del final) y
  // su final. El control en sí no se dibuja: no cuenta.
  const xy = [];
  if (d) {
    const tok = d[1].match(/[MQLZ]|-?\d+\.?\d*/g); let i = 0, cur = null;
    while (i < tok.length) {
      const c = tok[i++];
      if (c === 'M' || c === 'L') { cur = [+tok[i++], +tok[i++]]; xy.push(cur); }
      else if (c === 'Q') {
        const k = [+tok[i++], +tok[i++]], fin = [+tok[i++], +tok[i++]];
        xy.push([(cur[0] + 2 * k[0] + fin[0]) / 4, (cur[1] + 2 * k[1] + fin[1]) / 4], fin); cur = fin;
      }
    }
  }
  const esquinas = [[-0.6, 0.2], [0.6, 0.2], [0.6, 0.45], [-0.6, 0.45]].map(([x, y]) => [box.cx + x * box.maxR, box.base - y * box.usable]);
  const lejos = Math.max(...esquinas.map(([ex, ey]) => Math.min(...xy.map(([x, y]) => Math.hypot(x - ex, y - ey)))));
  const cerca = xy.length > 0 && lejos <= 2;
  prueba('un rectángulo calcado conserva sus esquinas (a 2 px)', cerca, lejos.toFixed(1) + ' px');
  delete P.__prueba_d;
}

console.log('\ntanda 5: calcada, y lo que envuelve llega al borde');
{
  // La F de Frangelico, dentro de su panel (Axel: "la F no va fuera de
  // la etiqueta"). Desde la tanda 38 va calcada: su contorno cabe en el escudo.
  {
    const ds = B.PROFILES.frangelico.marcas.filter(m => m.puntos && m.puntos.length >= 10);
    const cj = (m) => { const x = m.puntos.map(q => q[0]), y = m.puntos.map(q => q[1]); return [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)]; };
    const cs = ds.map(cj), esc = cs.filter(c => c[2] > 0.5 && c[3] < 0.76 && c[3] - c[2] > 0.1);
    prueba('Frangelico: la F, calcada, cabe en su escudo', esc.length > 0 && cs.some(c => c[2] > 0.56 && c[3] < 0.72 && c[0] > -0.25 && c[1] < 0.3 && c[1] - c[0] < 0.4 && c[3] - c[2] > 0.05 && esc.some(e => e[0] < c[0] && e[1] > c[1] && e[2] < c[2] && e[3] > c[3])));
  }
  // Las que se calcaron llevan su contorno; Mozart (la medalla, del mismo
  // tono que el aluminio), Averna (un rombo de bordes rectos) y Jura (dos
  // rectángulos) van con sus esquinas o su óvalo medidos, y lo dice su
  // comentario.
  const CALCADAS = ['frangelico', 'st_germain', 'blade_and_bow', 'don_julio_anejo', 'nikka_coffey', 'drambuie'];
  for (const k of CALCADAS) {
    const ms = (B.PROFILES[k] && B.PROFILES[k].marcas) || [];
    prueba(k + ': lleva una etiqueta calcada (un dibujo de 12 puntos o más)', ms.some(m => m.tipo === 'dibujo' && m.puntos.length >= 12));
  }
  // Lo que da la vuelta a la botella (etiquetas, cápsulas, fundas, el
  // cordón de Frangelico) llega de borde a borde: sus lados pasan del
  // borde y la silueta lo recorta (Axel, sobre WhistlePig: "debe envolver
  // la botella, no cortarse").
  // Don Julio Añejo, desde la tanda 37, va como en su foto: la tira del cuello
  // enseña sus dos lados.
  // Frangelico y Blade and Bow, desde la tanda 38, siguen su foto de frente.
  // Drambuie, desde la tanda 39, igual: su etiqueta termina antes del borde.
  const ENVUELVEN = ['averna', 'jura'];
  for (const k of ENVUELVEN) {
    const ms = (B.PROFILES[k] && B.PROFILES[k].marcas) || [];
    prueba(k + ': lo que envuelve llega al borde por los dos lados', ms.some(m => m.tipo === 'dibujo' &&
      Math.min(...m.puntos.map(q => q[0])) <= -1 && Math.max(...m.puntos.map(q => q[0])) >= 1));
  }
}

console.log('\ntanda 6: calcada, de fotos chicas');
{
  // Fotos de 126 a 235 px de ancho: entra lo que se calca limpio o se mide
  // en la rejilla, nunca la letra chica. St. Elder (la foto es la
  // contraetiqueta), Clase Azul (pintada a mano, sin un borde que calcar) y
  // Don Julio (foto del Reposado; la silueta la comparte el Blanco de 750 y
  // no hay foto para comprobar que su etiqueta sea igual) quedaron fuera.
  for (const k of TANDA6) {
    const ms = (B.PROFILES[k] && B.PROFILES[k].marcas) || [];
    prueba(k + ': lleva al menos una marca calcada o medida como dibujo', ms.some(m => m.tipo === 'dibujo' && m.puntos.length >= 4));
  }
  prueba('Carlo Rossi y V360: su etiqueta o su medallón, calcados (8 puntos o más)',
    ['carlo_rossi', 'v360'].every(k => ((B.PROFILES[k] && B.PROFILES[k].marcas) || []).some(m => m.tipo === 'dibujo' && m.puntos.length >= 8)));
  // Lo que da la vuelta (la cinta de Double Chocolate, el panel blanco y
  // la banda roja del cuello de The Botanist) llega de borde a borde.
  // Desde la tanda 38 van medidas en la foto de frente, de orilla a orilla de su altura.
  for (const [k, y0, y1] of [['v360', 0.3, 0.45], ['botanist', 0.4, 0.5]]) {
    const ms = (B.PROFILES[k] && B.PROFILES[k].marcas) || [];
    prueba(k + ': lo que envuelve llega al borde por los dos lados', ms.some(m => m.puntos && m.puntos.every(q => q[1] >= y0 && q[1] <= y1) &&
      Math.min(...m.puntos.map(q => q[0])) <= -0.93 && Math.max(...m.puntos.map(q => q[0])) >= 0.93));
  }
  // Ninguna barra se sale del dibujo que la contiene (la F de Frangelico se
  // salía de su panel): cada barra cuyo centro cae dentro de un dibujo
  // tiene que caber en el ancho de ese dibujo a su altura.
  const corte = (pts, y) => {
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) xs.push(x1 + (y - y1) * (x2 - x1) / (y2 - y1));
    }
    return xs.sort((a, b) => a - b);
  };
  for (const k of TANDA6) {
    const P = B.PROFILES[k]; if (!P || !P.marcas) continue;
    const bx = B.boxFor(k, W, H, PAD);
    const dib = P.marcas.filter(m => m.tipo === 'dibujo').map(m => m.puntos.map(([x, y]) => [bx.cx + x * bx.maxR, bx.base - y * bx.usable]));
    const barras = [...B.marcasFor(k, W, H, PAD).matchAll(/<rect class="cp-barra" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)].map(m => m.slice(1).map(Number));
    let fuera = 0;
    for (const [x, y, w, h] of barras) {
      const yc = y + h / 2, xc = x + w / 2;
      for (const d of dib) {
        const xs = corte(d, yc);
        for (let i = 0; i + 1 < xs.length; i += 2) {
          if (xc > xs[i] && xc < xs[i + 1] && (x < xs[i] - 0.5 || x + w > xs[i + 1] + 0.5)) fuera++;
        }
      }
    }
    prueba(k + ': ninguna barra se sale de la etiqueta que la contiene', fuera === 0, fuera);
  }
}

console.log('\ntanda 7: calcada, de las fotos de Total Wine');
{
  // Axel mandó fotos de Total Wine (2026-11-25). Entraron Belvedere (la
  // Organic, la que tienen), St. Elder (ahora el
  // frente) y Macallan 12 Double Cask. Fuera: Don Julio Blanco (la foto
  // calza con la silueta redonda, `don_julio_blanco`, no con `don_julio`)
  // y Smirnoff No. 21 (la silueta es la compartida con los sabores).
  for (const k of TANDA7) {
    const ms = (B.PROFILES[k] && B.PROFILES[k].marcas) || [];
    prueba(k + ': lleva al menos una marca calcada o medida como dibujo', ms.some(m => m.tipo === 'dibujo' && m.puntos.length >= 3));
  }
  // La etiqueta de Macallan y su cápsula dan la vuelta: llegan de borde a
  // borde. St. Elder y Belvedere, desde la tanda 32, van como en su foto.
  // Macallan, desde la 37: su etiqueta enseña los dos lados, casi en el borde.
  for (const k of ['macallan']) {
    const ms = (B.PROFILES[k] && B.PROFILES[k].marcas) || [];
    prueba(k + ': lo que envuelve llega al borde por los dos lados', ms.some(m => (m.tipo === 'dibujo' || m.tipo === 'linea') &&
      Math.min(...m.puntos.map(q => q[0])) <= -0.9 && Math.max(...m.puntos.map(q => q[0])) >= 0.9));
  }
  // Las correcciones de Axel sobre la lámina (2026-11-25).
  // Belvedere: tienen la Organic, y su renglón ORGANIC va entre BELVEDERE y
  // VODKA. Desde la tanda 32 las tres palabras van calcadas, letra por letra.
  {
    const c = (a, b) => (B.PROFILES.belvedere.marcas || []).filter(m => m.tipo === 'dibujo' && m.puntos.every(([, y]) => y >= a && y <= b)).length;
    prueba('Belvedere: lleva ORGANIC (7 letras) entre BELVEDERE y VODKA (5)', c(0.21, 0.233) >= 7 && c(0.19, 0.2135) >= 5, c(0.21, 0.233) + ' / ' + c(0.19, 0.2135));
  }
  // St. Elder: la etiqueta es un cartucho con corona arriba y abajo (se
  // estrecha en las puntas), no un rectángulo con muescas.
  {
    const ps = (B.PROFILES.st_elder.marcas || []).filter(m => m.tipo === 'dibujo' && m.puntos.length >= 10).flatMap(m => m.puntos);
    const an = (a, b) => Math.max(...ps.filter(([, y]) => y >= a && y <= b).map(([x]) => Math.abs(x)));
    prueba('St. Elder: la etiqueta se estrecha en la corona de arriba y de abajo', an(0.6, 0.63) < 0.55 && an(0.27, 0.29) < 0.45 && an(0.38, 0.46) > 0.7,
      [an(0.6, 0.63), an(0.38, 0.46), an(0.27, 0.29)].join(' / '));
  }
  // Macallan: la silueta se rehizo de la foto grande. La de antes salía de
  // una foto de 47 px de ancho y era una escalera (el mismo radio en cuatro
  // alturas seguidas); la de verdad se abre hacia el hombro.
  {
    const p = B.PROFILES.macallan.p.filter(([y]) => y > 0.03 && y < 0.68);
    let escalon = 0;
    for (let i = 2; i < p.length; i++) if (p[i][1] === p[i - 1][1] && p[i][1] === p[i - 2][1]) escalon++;
    prueba('Macallan: la silueta sin escalones (nunca tres radios iguales seguidos)', escalon === 0, escalon + ' escalones');
    prueba('Macallan: se abre hacia el hombro (0.85 abajo, 1.0 a 0.67)',
      B.radiusAt('macallan', 0.08) < 0.87 && B.radiusAt('macallan', 0.3) > 0.895 && B.radiusAt('macallan', 0.67) > 0.99,
      [0.08, 0.3, 0.67].map(y => B.radiusAt('macallan', y).toFixed(3)).join(' '));
    // Desde la tanda 37 los renglones van calcados, letra por letra: los tres
    // del párrafo (MATURED IN…) y YEARS OLD bajo el 12.
    const cal = (a, b) => (B.PROFILES.macallan.marcas || []).filter(m => m.tipo === 'dibujo' && m.puntos.every(([, y]) => y >= a && y <= b)).length;
    prueba('Macallan: el párrafo de abajo, calcado (de 0.25 a 0.29)', cal(0.25, 0.29) >= 8, cal(0.25, 0.29));
    prueba('Macallan: YEARS OLD bajo el 12, calcado', cal(0.33, 0.36) >= 2, cal(0.33, 0.36));
  }
  prueba('Smirnoff: la silueta compartida sigue sin marcas', !B.PROFILES.smirnoff.marcas);
  const corte = (pts, y) => {
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) xs.push(x1 + (y - y1) * (x2 - x1) / (y2 - y1));
    }
    return xs.sort((a, b) => a - b);
  };
  for (const k of TANDA7) {
    const P = B.PROFILES[k]; if (!P || !P.marcas) { prueba(k + ': ninguna barra se sale de la etiqueta que la contiene', false, 'sin marcas'); continue; }
    const bx = B.boxFor(k, W, H, PAD);
    const dib = P.marcas.filter(m => m.tipo === 'dibujo').map(m => m.puntos.map(([x, y]) => [bx.cx + x * bx.maxR, bx.base - y * bx.usable]));
    const barras = [...B.marcasFor(k, W, H, PAD).matchAll(/<rect class="cp-barra" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)].map(m => m.slice(1).map(Number));
    let fuera = 0;
    for (const [x, y, w, h] of barras) {
      const yc = y + h / 2, xc = x + w / 2;
      for (const d of dib) {
        const xs = corte(d, yc);
        for (let i = 0; i + 1 < xs.length; i += 2) {
          if (xc > xs[i] && xc < xs[i + 1] && (x < xs[i] - 0.5 || x + w > xs[i + 1] + 0.5)) fuera++;
        }
      }
    }
    prueba(k + ': ninguna barra se sale de la etiqueta que la contiene', fuera === 0, fuera);
  }
}


// ── Tanda 8 (2026-12-02): las fotos de Axel de 360, Tito's, Angel's Envy,
// Caravella, Bombay y Absolut ─────────────────────────────────────────
{
  const W = 200, H = 260, PAD = 12;
  for (const k of ['titos', 'angels_envy', 'caravella', 'bombay', 'v360', 'absolut']) {
    const P = B.PROFILES[k];
    prueba(k + ': su silueta es válida y lleva sus marcas', !!P && B.isValidProfile(P) && Array.isArray(P.marcas) && P.marcas.length >= 6 && B.marcasFor(k, W, H, PAD).length > 0,
      P ? (P.marcas || []).length : 'no existe');
  }
  // 360: la etiqueta de los rayos, que faltaba (Axel: "botellas como 360 que
  // aún no tienen sus etiquetas dibujadas").
  const ray = /* desde la tanda 38, los rayos van trazados de orilla a orilla */ (B.PROFILES.v360.marcas || []).filter(m => m.puntos && m.puntos.length === 4 && m.puntos.some(([x]) => Math.abs(x) > 0.95) && m.puntos.every(([, y]) => y > 0.05 && y < 0.4)).length >= 12;
  prueba('360: lleva la etiqueta grande de los rayos, que envuelve', !!ray);
  // Absolut: de la foto de Raspberri, que Axel mandó por el contraste; la
  // distribución es la misma en todos los sabores. ABSOLUT y el sabor, los
  // dos renglones grandes, uno encima del otro.
  const ab = (B.PROFILES.absolut.marcas || []).filter(m => m.tipo === 'texto').sort((a, b) => b.y[0] - a.y[0]);
  const abG = ab.filter(m => m.y[1] - m.y[0] > 0.05), abD = (B.PROFILES.absolut.marcas || []).filter(m => m.tipo === 'dibujo' && Math.max(...m.puntos.map(q => q[1])) - Math.min(...m.puntos.map(q => q[1])) > 0.055 && Math.min(...m.puntos.map(q => q[1])) > 0.53 && Math.max(...m.puntos.map(q => q[1])) < 0.63);
  prueba('Absolut: ABSOLUT calcado y el sabor debajo, en bloque, los dos grandes', abG.length === 1 && abD.length >= 7 && abG[0].y[1] < 0.55,
    abG.map(m => m.y.join('–')).join(' / ') + ' ' + abD.length);
  // Las reglas de nombre dan su silueta a un producto nuevo.
  global.window.BarStockBottleProfiles = B;
  if (!global.window.BarStockBottleAssign) new Function(require('fs').readFileSync(require('path').join(__dirname, '../src/bottle-assign.js'), 'utf8'))();
  const A = global.window.BarStockBottleAssign;
  const casos = [["Tito's Vodka", 'titos'], ["Angel's Envy Bourbon", 'angels_envy'], ['Bombay Saphire Gin', 'bombay'], ['Caravella Limoncello 56 Proof', 'caravella'], ['Absolut Citron Vodka', 'absolut']];
  for (const [n, k] of casos) prueba('"' + n + '" → ' + k, A && A.byRules({ item: n }).shape === k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
}

// ── Tanda 9 (2026-12-02): Casamigos, Chambord, Crown Royal, Don Julio
// Reposado, E&J VS y VSOP (que es la botella del E&J Apple), Glengoyne y
// Grand Marnier ─────────────────────────────────────────────────────────
{
  const W = 200, H = 260, PAD = 12;
  for (const k of ['casamigos', 'chambord', 'crown_royal', 'don_julio', 'ej_vs', 'ej_vsop', 'glengoyne', 'grand_marnier']) {
    const P = B.PROFILES[k];
    prueba(k + ': su silueta es válida y lleva sus marcas', !!P && B.isValidProfile(P) && Array.isArray(P.marcas) && P.marcas.length >= 8 && B.marcasFor(k, W, H, PAD).length > 0,
      P ? (P.marcas || []).length : 'no existe');
  }
  // Una silueta propia que se mide y se suaviza no puede volver a la
  // escalera: la de Caravella salió a saltos (Axel: "bordes muy
  // irregulares"; la máscara de Casamigos sin suavizar tenía una muesca de
  // 0.41 a 0.21 y vuelta en 0.006 de alto). Una muesca: en menos de 0.03 de
  // alto, el radio baja más de 0.1 por debajo de los dos puntos que la
  // rodean (uno o varios puntos seguidos).
  for (const k of ['casamigos', 'chambord', 'crown_royal', 'ej_vs', 'ej_vsop', 'glengoyne', 'grand_marnier']) {
    const p = B.PROFILES[k].p;
    const muescas = [];
    for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length && p[j][0] - p[i][0] < 0.03; j++) {
      const dentro = Math.min(...p.slice(i + 1, j).map(q => q[1]));
      if (dentro < Math.min(p[i][1], p[j][1]) - 0.1) muescas.push([p[i][0], dentro]);
    }
    prueba(k + ': el contorno no tiene muescas (un radio que baja y vuelve)', muescas.length === 0, JSON.stringify(muescas));
  }
  global.window.BarStockBottleProfiles = B;
  if (!global.window.BarStockBottleAssign) new Function(require('fs').readFileSync(require('path').join(__dirname, '../src/bottle-assign.js'), 'utf8'))();
  const A = global.window.BarStockBottleAssign;
  const casos = [['Casamigos Tequila Reposado', 'casamigos'], ['Chambord Raspberry Liqueur', 'chambord'], ['Crown Royal Regal Apple', 'crown_royal'],
    ['E&J VS Brandy', 'ej_vs'], ['E&J Apple Brandy', 'ej_vsop'], ['Glengoyne Single Malt Scotch Cask Strength Highland', 'glengoyne'], ['Grand Marnier', 'grand_marnier']];
  for (const [n, k] of casos) prueba('"' + n + '" → ' + k, A && A.byRules({ item: n }).shape === k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
  // El mezcal de Casamigos va en otra botella: no se lleva la del tequila.
  prueba('"Casamigos Joven Mezcal" no se lleva la botella del tequila', A.byRules({ item: 'Casamigos Joven Mezcal' }).shape !== 'casamigos');
}

// ── Tanda 10 (2026-12-02): High West, Jack Daniel's, Jacquin's,
// Jägermeister, Jim Beam, Kahlúa, Knob Creek y Lillet ─────────────────────
{
  const W = 200, H = 260, PAD = 12;
  const NUEVAS = ['high_west', 'jack_daniels', 'jacquins', 'jager', 'jim_beam', 'kahlua', 'knob_creek', 'lillet'];
  for (const k of NUEVAS) {
    const P = B.PROFILES[k];
    prueba(k + ': su silueta es válida y lleva sus marcas', !!P && B.isValidProfile(P) && Array.isArray(P.marcas) && P.marcas.length >= 8 && B.marcasFor(k, W, H, PAD).length > 0,
      P ? (P.marcas || []).length : 'no existe');
    // La misma regla de las muescas que la tanda 9: se suavizaron igual.
    const p = P ? P.p : [];
    const muescas = [];
    for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length && p[j][0] - p[i][0] < 0.03; j++) {
      const dentro = Math.min(...p.slice(i + 1, j).map(q => q[1]));
      if (dentro < Math.min(p[i][1], p[j][1]) - 0.1) muescas.push([p[i][0], dentro]);
    }
    prueba(k + ': el contorno no tiene muescas', muescas.length === 0, JSON.stringify(muescas));
  }
  const A = global.window.BarStockBottleAssign;
  // Los nombres tal como están en el inventario de las locaciones.
  const casos = [['High West Double Rye Whiskey 10 Year', 'high_west'], ['Jack Daniels Black', 'jack_daniels'],
    ["Jacquin's Apricot Flavored Brandy", 'jacquins'], ["Jacquin's Creme De Cacao Brown", 'jacquins'], ["Jacquin's Creme De Menthe Green", 'jacquins'],
    ['Jagermeister', 'jager'], ['Jim Beam Bourbon', 'jim_beam'], ['Kahlua', 'kahlua'], ['Kahlua Salted Caramel Coffee Liqueur 750ML', 'kahlua'],
    ['Knob Creek Rye', 'knob_creek'], ['Knob Creek Single Barrel Straight Bourbon', 'knob_creek'], ['Lillet Blanc', 'lillet'], ['Lillet White', 'lillet']];
  for (const [n, k] of casos) prueba('"' + n + '" → ' + k, A && A.byRules({ item: n }).shape === k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
  // Lo que va en otra botella no se lleva ésta.
  for (const [n, k] of [["Jacquin's Sloe Gin", 'jacquins'], ['Jim Beam Black', 'jim_beam'], ['Jack Daniels Single Barrel', 'jack_daniels']])
    prueba('"' + n + '" no se lleva ' + k, A.byRules({ item: n }).shape !== k, A.byRules({ item: n }).shape);
}

// ── Tanda 11 (2026-12-03): Maker's Mark, Milagro, Romana Sambuca,
// Seagram's 7, Tamdhu, Stateside, Smirnoff No. 21 y Tanqueray ──────────────
{
  const W = 200, H = 260, PAD = 12;
  const NUEVAS = ['makers_mark', 'milagro', 'romana', 'seagrams7', 'tamdhu', 'stateside', 'smirnoff_21', 'tanqueray'];
  for (const k of NUEVAS) {
    const P = B.PROFILES[k];
    prueba(k + ': su silueta es válida y lleva sus marcas', !!P && B.isValidProfile(P) && Array.isArray(P.marcas) && P.marcas.length >= 8 && B.marcasFor(k, W, H, PAD).length > 0,
      P ? (P.marcas || []).length : 'no existe');
    const p = P ? P.p : [];
    const muescas = [];
    for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length && p[j][0] - p[i][0] < 0.03; j++) {
      const dentro = Math.min(...p.slice(i + 1, j).map(q => q[1]));
      if (dentro < Math.min(p[i][1], p[j][1]) - 0.1) muescas.push([p[i][0], dentro]);
    }
    prueba(k + ': el contorno no tiene muescas', muescas.length === 0, JSON.stringify(muescas));
  }
  // El No. 21 es la MISMA botella que los sabores: sólo cambian las marcas.
  prueba('smirnoff_21 tiene la forma de smirnoff', JSON.stringify(B.PROFILES.smirnoff_21.p) === JSON.stringify(B.PROFILES.smirnoff.p)
    && B.PROFILES.smirnoff_21.asp === B.PROFILES.smirnoff.asp && B.PROFILES.smirnoff_21.yFull === B.PROFILES.smirnoff.yFull);
  const A = global.window.BarStockBottleAssign;
  // Los nombres tal como están en el inventario de las locaciones.
  const casos = [["Maker's Mark Bourbon", 'makers_mark'], ['Milagro Silver Tequila', 'milagro'], ['Romana Sambuca', 'romana'],
    ["Seagram's 7 Crown Whiskey", 'seagrams7'], ['Tamdhu  12yr Speyside Single Malt Scotch', 'tamdhu'], ['Stateside Urban Craft Vodka', 'stateside'],
    ['Tanqueray Dry Gin', 'tanqueray'], ['SMIRNOFF NO. 21 750ML', 'smirnoff_21']];
  for (const [n, k] of casos) prueba('"' + n + '" → ' + k, A && A.byRules({ item: n }).shape === k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
  // Lo que va en otra botella no se lleva ésta.
  for (const [n, k] of [['Stateside  Vodka  Soda  Orange', 'stateside'], ["Seagram's VO Canadian Whisky", 'seagrams7'],
    ['Tanqueray No. Ten', 'tanqueray'], ['Milagro Select Barrel Reserve Reposado', 'milagro'], ['Smirnoff Vanilla Vodka', 'smirnoff_21']])
    prueba('"' + n + '" no se lleva ' + k, A.byRules({ item: n }).shape !== k, A.byRules({ item: n }).shape);
}

// ── Tanda 12 (2026-12-10): Kentucky Tavern, Jose Cuervo Especial, Pimm's,
// RumChata, Revivalist, Paddy's, Suntory Toki y Southern Comfort ────────────
{
  const W = 200, H = 260, PAD = 12;
  const NUEVAS = ['kentucky_tavern', 'jose_cuervo', 'pimms', 'rumchata', 'revivalist', 'paddys', 'toki', 'southern_comfort'];
  for (const k of NUEVAS) {
    const P = B.PROFILES[k];
    prueba(k + ': su silueta es válida y lleva sus marcas', !!P && B.isValidProfile(P) && Array.isArray(P.marcas) && P.marcas.length >= 8 && B.marcasFor(k, W, H, PAD).length > 0,
      P ? (P.marcas || []).length : 'no existe');
    const p = P ? P.p : [];
    const muescas = [];
    for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length && p[j][0] - p[i][0] < 0.03; j++) {
      const dentro = Math.min(...p.slice(i + 1, j).map(q => q[1]));
      if (dentro < Math.min(p[i][1], p[j][1]) - 0.1) muescas.push([p[i][0], dentro]);
    }
    prueba(k + ': el contorno no tiene muescas', muescas.length === 0, JSON.stringify(muescas));
  }
  const A = global.window.BarStockBottleAssign;
  // Los nombres tal como están en el inventario de las locaciones.
  const casos = [['Kentucky Tavern Bourbon', 'kentucky_tavern'], ['Jose Cuervo Gold Tequila', 'jose_cuervo'], ["Pimm's Cup", 'pimms'],
    ['Rumchata Cream', 'rumchata'], ['Revivalist Jalapeno Gin 750mL', 'revivalist'], ['Paddy Irish Whiskey', 'paddys'],
    ['Suntory Toki Japanese Whiskey', 'toki'], ['Southern Comfort New Orleans Whiskey', 'southern_comfort']];
  for (const [n, k] of casos) prueba('"' + n + '" → ' + k, A && A.byRules({ item: n }).shape === k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
  // Lo que va en otra botella (o no se ha comparado) no se lleva ésta.
  for (const [n, k] of [['Jose Cuervo Tradicional Silver', 'jose_cuervo'], ['Revivalist Garden Gin 1L', 'revivalist'],
    ['Baileys Irish Cream Liqueur', 'rumchata']])
    prueba('"' + n + '" no se lleva ' + k, A.byRules({ item: n }).shape !== k, A.byRules({ item: n }).shape);

  // Ni en la tanda 12 hay palabras, sólo cuántas letras (`circulo` y sus
  // ángulos, `de` y `a`, son claves).
  const CLAVES = ['tipo', 'etiqueta', 'sello', 'texto', 'ancho', 'renglones', 'largo', 'palabras', 'rot', 'arco', 'forma', 'ovalo', 'roto', 'pend', 'dibujo', 'puntos', 'justo', 'true', 'circulo'];
  for (const k of NUEVAS) {
    const j = JSON.stringify((B.PROFILES[k] || {}).marcas || []);
    const raras = (j.match(/[A-Za-z]{3,}/g) || []).filter(w => !CLAVES.includes(w));
    prueba(k + ': en los datos no hay palabras', raras.length === 0, raras.join(', '));
  }

  // Lo que Axel señaló en la primera lámina (2026-12-10).
  const Mk = (k) => B.PROFILES[k].marcas;
  // Kentucky Tavern: "el texto no seguía la inclinación real". KENTUCKY
  // sube 9° y TAVERN 7°, medidos letra por letra; iban a 3° y planos.
  // Desde la tanda 29, el nombre va calcado de la etiqueta, letra por letra.
  const kt = Mk('kentucky_tavern').filter(m => m.tipo === 'dibujo' && m.puntos.length > 60 && m.puntos.every(([, y]) => y > 0.24 && y < 0.4));
  prueba('Kentucky Tavern: KENTUCKY y TAVERN, calcados', kt.length >= 2, kt.length);
  // Pimm's: "por encima de lo dorado a la izquierda, por debajo y chueco a
  // la derecha". Fuera de la cúpula, el borde de arriba es UNO y recto.
  // Desde la tanda 32 el borde se busca entre los trazos: el que tiene la cúpula.
  const bor = Mk('pimms').filter(m => m.tipo === 'dibujo' && m.puntos.length > 8).map(m => m.puntos).find(z => Math.min(...z.map(([x]) => x)) < -0.85 && Math.max(...z.map(([x]) => x)) > 0.85 && z.some(([x, y]) => Math.abs(x) < 0.1 && y > 0.52)) || [];
  const pim = bor.filter(([x, y]) => y > 0.4 && Math.abs(x) >= 0.33 && Math.abs(x) < 0.89).map(([, y]) => y).filter((y, _, a) => y > Math.max(...a) - 0.003);
  prueba("Pimm's: el borde de arriba, fuera de la cúpula, va recto y a la misma altura en los dos lados",
    pim.length >= 4 && Math.max(...pim) - Math.min(...pim) < 0.002, JSON.stringify(pim));
  const cup = bor.filter(([x]) => Math.abs(x) < 0.33);
  prueba("Pimm's: la cúpula es simétrica", cup.length >= 5 && cup.every(([x, y]) => cup.some(([x2, y2]) => Math.abs(x2 + x) < 0.03 && Math.abs(y2 - y) < 0.003)), JSON.stringify(cup));
  // Paddy's: "el texto del círculo no seguía la orientación". Cada palabra
  // del círculo es un trazo cuyos puntos caen TODOS en su círculo.
  const circ = Mk('paddys').filter(m => m.tipo === 'texto' && m.circulo);
  prueba("Paddy's: las palabras del círculo van con `circulo` (8 renglones)", circ.length === 8, circ.length);
  {
    const { maxR, usable, cx, base } = B.boxFor('paddys', W, H, PAD);
    const s = B.marcasFor('paddys', W, H, PAD);
    const trazos = (s.match(/<path class="cp-barra-arco" d="[^"]*"/g) || []).map((d) => {
      const n = d.match(/-?\d+\.?\d*/g).map(Number); const pts = [];
      for (let i = 0; i + 1 < n.length; i += 2) pts.push([n[i], n[i + 1]]);
      return pts;
    });
    const enSuCirculo = (pts) => circ.some(m => {
      const C = m.circulo, ccx = cx + C.x * maxR, ccy = base - C.y * usable, rr = C.r * maxR;
      return pts.every(([x, y]) => Math.abs(Math.hypot(x - ccx, y - ccy) - rr) < 0.05);
    });
    const palabras = circ.reduce((t, m) => t + m.renglones[0].palabras.length, 0);
    const buenos = trazos.filter(enSuCirculo).length;
    prueba("Paddy's: cada palabra del círculo se dibuja sobre su círculo", buenos === palabras, buenos + ' de ' + palabras);
  }
  // La cinta roja, cortada por los lados de su etiqueta (girada como
  // rectángulo, sus puntas se salían).
  const cinta = Mk('paddys').filter(m => m.tipo === 'dibujo' && m.puntos.every(([, y]) => y > 0.11 && y < 0.18));
  prueba("Paddy's: la cinta roja no se sale de su etiqueta", cinta.length === 1 &&
    cinta[0].puntos.every(([x]) => x >= -0.671 && x <= 0.769) && !Mk('paddys').some(m => m.rot && m.y && m.y[1] < 0.18), cinta.length);
}

// ── Tanda 13 (2026-12-10): The Glenlivet 12, Nolet's Silver, Courvoisier
// VS, Amaro Montenegro, Beefeater, Meiomi Pinot Noir, Lunazul Blanco y
// Hendrick's ────────────────────────────────────────────────────────────────
{
  const W = 200, H = 260, PAD = 12;
  const NUEVAS = ['glenlivet', 'nolets', 'courvoisier', 'montenegro', 'beefeater', 'meiomi', 'lunazul', 'hendricks'];
  for (const k of NUEVAS) {
    const P = B.PROFILES[k];
    prueba(k + ': su silueta es válida y lleva sus marcas', !!P && B.isValidProfile(P) && Array.isArray(P.marcas) && P.marcas.length >= 8 && B.marcasFor(k, W, H, PAD).length > 0,
      P ? (P.marcas || []).length : 'no existe');
    const p = P ? P.p : [];
    const muescas = [];
    for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length && p[j][0] - p[i][0] < 0.03; j++) {
      const dentro = Math.min(...p.slice(i + 1, j).map(q => q[1]));
      if (dentro < Math.min(p[i][1], p[j][1]) - 0.1) muescas.push([p[i][0], dentro]);
    }
    prueba(k + ': el contorno no tiene muescas', muescas.length === 0, JSON.stringify(muescas));
    const CLAVES = ['tipo', 'etiqueta', 'sello', 'texto', 'ancho', 'renglones', 'largo', 'palabras', 'rot', 'arco', 'forma', 'ovalo', 'roto', 'pend', 'dibujo', 'puntos', 'justo', 'true', 'circulo'];
    const raras = (JSON.stringify((P || {}).marcas || []).match(/[A-Za-z]{3,}/g) || []).filter(w => !CLAVES.includes(w));
    prueba(k + ': en los datos no hay palabras', raras.length === 0, raras.join(', '));
  }
  const A = global.window.BarStockBottleAssign;
  // Los nombres tal como están en el inventario de las locaciones.
  const casos = [['Glenlivet 12yr Scotch', 'glenlivet'], ["Nolet's Silver Gin", 'nolets'], ['Courvoisier Cognac VS', 'courvoisier'],
    ['Montenegro Amaro', 'montenegro'], ['Beefeater London Dry Gin', 'beefeater'], ['Meiomi Pinot Noir', 'meiomi'],
    ['Lunazul Blanco Tequila', 'lunazul'], ["Hendrick's Gin", 'hendricks'], ['Hendricks Gin 1L', 'hendricks']];
  for (const [n, k] of casos) prueba('"' + n + '" → ' + k, A && A.byRules({ item: n }).shape === k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
  // Lo que va en otra botella (o no se ha comparado) no se lleva ésta; y
  // un pinot noir cualquiera sigue en wine_burgundy.
  for (const [n, k] of [['Courvoisier VSOP', 'courvoisier'], ["Nolet's Reserve Dry Gin", 'nolets'], ['Glenlivet 18', 'glenlivet'],
    ['Beefeater 24', 'beefeater'], ['Lunazul Reposado', 'lunazul'], ['Meiomi Chardonnay', 'meiomi']])
    prueba('"' + n + '" no se lleva ' + k, A.byRules({ item: n }).shape !== k, A.byRules({ item: n }).shape);
  prueba('un pinot noir que no es Meiomi sigue en wine_burgundy', A.byRules({ item: 'La Crema Pinot Noir' }).shape === 'wine_burgundy');

  const Mk = (k) => B.PROFILES[k].marcas;
  // 100% DE AGAVE de la tira del cuello de Lunazul se lee de abajo arriba:
  // una barra girada 90°, dibujada girada.
  const vert = Mk('lunazul').filter(m => m.tipo === 'texto' && m.rot === 90);
  prueba('Lunazul: 100% DE AGAVE va girado 90° en el cuello, con sus tres palabras',
    vert.length === 1 && vert[0].y[0] > 0.85 && JSON.stringify(vert[0].renglones[0].palabras) === '[4,2,5]', JSON.stringify(vert));
  prueba('Lunazul: y se dibuja girado', /<g transform="rotate\(-90(\.0+)? /.test(B.marcasFor('lunazul', W, H, PAD)));
  // HENDRICK'S dorado de la cápsula va en diagonal (sube unos 60°).
  const cap = Mk('hendricks').filter(m => m.tipo === 'texto' && m.y[0] > 0.85);
  prueba("Hendrick's: los HENDRICK'S de la cápsula van en diagonal (55°–78°)",
    cap.length >= 20 && cap.every(m => m.rot >= 55 && m.rot <= 78), JSON.stringify(cap.map(m => m.rot)));
  // SMALL BATCH y HANDCRAFTED siguen su cinta: uno sube, el otro baja, en arco.
  const cintas = Mk('hendricks').filter(m => m.tipo === 'texto' && m.y[0] > 0.49 && m.y[1] < 0.53);
  prueba("Hendrick's: SMALL BATCH sube y HANDCRAFTED baja, los dos en arco",
    cintas.length === 2 && cintas.some(m => m.rot > 10 && m.arco > 0) && cintas.some(m => m.rot < -10 && m.arco > 0), JSON.stringify(cintas.map(m => [m.rot, m.arco])));
}

// ── Tanda 14 (2026-12-10): ocho vinos. Smith & Hook Reserve, Whitehaven
// Sauvignon Blanc, DAOU Cabernet, Browne Cabernet, Jasci Montepulciano,
// William Hill Chardonnay, J. Lohr Riesling y Belle Glos ──────────────────
{
  const W = 200, H = 260, PAD = 12;
  const NUEVAS = ['smith_hook', 'whitehaven', 'daou', 'browne', 'jasci', 'william_hill', 'jlohr', 'belle_glos'];
  for (const k of NUEVAS) {
    const P = B.PROFILES[k];
    prueba(k + ': su silueta es válida y lleva sus marcas', !!P && B.isValidProfile(P) && Array.isArray(P.marcas) && P.marcas.length >= 7 && B.marcasFor(k, W, H, PAD).length > 0,
      P ? (P.marcas || []).length : 'no existe');
    const p = P ? P.p : [];
    const muescas = [];
    for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length && p[j][0] - p[i][0] < 0.03; j++) {
      const dentro = Math.min(...p.slice(i + 1, j).map(q => q[1]));
      if (dentro < Math.min(p[i][1], p[j][1]) - 0.1) muescas.push([p[i][0], dentro]);
    }
    prueba(k + ': el contorno no tiene muescas', muescas.length === 0, JSON.stringify(muescas));
    const CLAVES = ['tipo', 'etiqueta', 'sello', 'texto', 'ancho', 'renglones', 'largo', 'palabras', 'rot', 'arco', 'forma', 'ovalo', 'roto', 'pend', 'dibujo', 'puntos', 'justo', 'true', 'circulo'];
    const raras = (JSON.stringify((P || {}).marcas || []).match(/[A-Za-z]{3,}/g) || []).filter(w => !CLAVES.includes(w));
    prueba(k + ': en los datos no hay palabras', raras.length === 0, raras.join(', '));
  }
  const A = global.window.BarStockBottleAssign;
  // Los nombres tal como están en el inventario (White Haven con espacio).
  const casos = [['Smith & Hook Reserve Cabernet Sauvignon', 'smith_hook'], ['White Haven Sauvignon Blanc', 'whitehaven'],
    ['Daou Cabernet Sauvignon', 'daou'], ['Daou Paso Robles Cabernet Sauvignon', 'daou'], ['Jasci Montepulciano 2017', 'jasci'],
    ['William Hill Chardonnay', 'william_hill'], ['J Lohr Riesling', 'jlohr'], ['J. Lohr Bay Mist Riesling', 'jlohr'],
    ['Belle Glos Clark & Telephone Vineyard Pinot Noir 2023', 'belle_glos'], ['Browne Family Cabernet Sauvignon', 'browne']];
  for (const [n, k] of casos) prueba('"' + n + '" → ' + k, A && A.byRules({ item: n }).shape === k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
  // Lo que no es la botella de la foto no se la lleva: el Pinot de Browne
  // (la foto es el Cabernet), el Smith & Hook sin Reserve (no se ha visto),
  // el Reserve de DAOU, el Chardonnay de J. Lohr. Y las uvas a secas siguen
  // en sus genéricas.
  for (const [n, k] of [['Browne Family Vineyards Pinot Noir Heritage Willamette 2015', 'browne'], ['Smith Hook Cabernet Sauvignon', 'smith_hook'],
    ['Daou Reserve Cabernet Sauvignon', 'daou'], ['J Lohr Chardonnay', 'jlohr'], ['William Hill Cabernet Sauvignon', 'william_hill']])
    prueba('"' + n + '" no se lleva ' + k, A.byRules({ item: n }).shape !== k, A.byRules({ item: n }).shape);
  prueba('el Pinot de Browne sigue en wine_burgundy', A.byRules({ item: 'Browne Family Vineyards Pinot Noir Heritage Willamette 2015' }).shape === 'wine_burgundy');
  prueba('un riesling cualquiera sigue en wine_flute', A.byRules({ item: 'Chateau Ste Michelle Riesling' }).shape === 'wine_flute');
  prueba('un cabernet cualquiera sigue en bordeaux', A.byRules({ item: 'Caymus Cabernet Sauvignon' }).shape === 'bordeaux');

  const Mk = (k) => B.PROFILES[k].marcas;
  const textos = (k) => Mk(k).filter(m => m.tipo === 'texto');
  // Smith & Hook no tiene etiqueta de papel: lo impreso en el vidrio va en
  // un círculo, SMITH por arriba (∩) y HOOK por abajo (∪).
  const letras = (a, b) => Mk('smith_hook').filter(m => m.tipo === 'dibujo' && m.puntos.length > 4 && m.puntos.every(q => q[1] > a && q[1] < b && Math.abs(q[0]) < 0.6))
    .map(m => { const c = (i) => m.puntos.map(q => q[i]), f = (v) => (Math.min(...v) + Math.max(...v)) / 2; return [Math.abs(f(c(0))), f(c(1))]; }).sort((p, q) => p[0] - q[0]);
  const smith = letras(0.485, 0.54), hook = letras(0.39, 0.452);
  prueba('Smith & Hook: SMITH en arco hacia arriba y HOOK hacia abajo', smith.length >= 4 && hook.length >= 3 && smith[0][1] > smith[smith.length - 1][1] && hook[0][1] < hook[hook.length - 1][1],
    JSON.stringify([smith, hook]));
  // WILLIAM y HILL se miden aparte (anchos de letra muy distintos) en el
  // MISMO renglón.
  const wh = textos('william_hill').filter(m => m.renglones[0].palabras.length === 1 && m.y[0] > 0.28 && m.y[1] < 0.32 && m.renglones[0].g > 0.02);
  prueba('William Hill: WILLIAM y HILL, dos marcas en el mismo renglón', wh.length === 2, wh.length);
  // La etiqueta de Browne es un panel al frente: sus costados se ven, no
  // da la vuelta (nada pasa de ±0.9).
  const br = Mk('browne').find(m => m.tipo === 'dibujo' && m.puntos.some(q => q[1] > 0.53 && q[1] < 0.55));
  prueba('Browne: la etiqueta no da la vuelta (sus costados, dentro de ±0.9)',
    !!br && br.puntos.every(q => Math.abs(q[0]) <= 0.9), br ? JSON.stringify(br.puntos.map(q => q[0])) : 'no está');
  // Jasci: las letras sueltas de la cápsula van giradas, cada una a su ángulo.
  // Desde la tanda 29, dibujadas por su contorno.
  const gir = Mk('jasci').filter(m => m.tipo === 'dibujo' && m.puntos.length >= 6 && m.puntos.length < 40 && m.puntos.every(([x, y]) => y > 0.84 && Math.abs(x) < 0.4) && new Set(m.puntos.map(q => q[1])).size > 5);
  prueba('Jasci: las letras sueltas de la cápsula (al menos cinco)', gir.length >= 5, gir.length);
}

// ── Tanda 15 (2026-12-30): Triage Vodka y sus sabores, Nino Ardevi Prosecco
// y Phillips Triple Sec (la de tapa negra) ───────────────────────────────
{
  const W = 200, H = 260, PAD = 12;
  const NUEVAS = ['triage', 'triage_blood_orange', 'triage_vanilla', 'nino_ardevi', 'phillips'];
  for (const k of NUEVAS) {
    const P = B.PROFILES[k];
    prueba(k + ': su silueta es válida y lleva sus marcas', !!P && B.isValidProfile(P) && Array.isArray(P.marcas) && P.marcas.length >= 7 && B.marcasFor(k, W, H, PAD).length > 0,
      P ? (P.marcas || []).length : 'no existe');
    const p = P ? P.p : [];
    const muescas = [];
    for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length && p[j][0] - p[i][0] < 0.03; j++) {
      const dentro = Math.min(...p.slice(i + 1, j).map(q => q[1]));
      if (dentro < Math.min(p[i][1], p[j][1]) - 0.1) muescas.push([p[i][0], dentro]);
    }
    prueba(k + ': el contorno no tiene muescas', muescas.length === 0, JSON.stringify(muescas));
    const CLAVES = ['tipo', 'etiqueta', 'sello', 'texto', 'ancho', 'renglones', 'largo', 'palabras', 'rot', 'arco', 'dibujo', 'puntos', 'justo', 'true'];
    const raras = (JSON.stringify((P || {}).marcas || []).match(/[A-Za-z]{3,}/g) || []).filter(w => !CLAVES.includes(w));
    prueba(k + ': en los datos no hay palabras', raras.length === 0, raras.join(', '));
  }
  const A = global.window.BarStockBottleAssign;
  // Los nombres tal como están en el inventario.
  const casos = [['Triage Vodka', 'triage'], ['Triage House Vodka', 'triage'], ['Triage Blood Orange Vodka', 'triage_blood_orange'], ['Triage Vanilla Vodka', 'triage_vanilla'],
    ['Nino Ardevi Prosecco Extra Dry Veneto Vintage', 'nino_ardevi'], ['Nino Ardevi Prosecco Extra Dry Veneto Nonvintage', 'nino_ardevi'],
    ['Phillips Triple Sec', 'phillips']];
  for (const [n, k] of casos) prueba('"' + n + '" → ' + k, A && A.byRules({ item: n }).shape === k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
  prueba('otro licor de Phillips no se lleva la del Triple Sec', A.byRules({ item: 'Phillips Peppermint Schnapps', category: 'Liqueur' }).shape !== 'phillips');
  prueba('un prosecco cualquiera sigue en sparkling', A.byRules({ item: 'La Marca Prosecco' }).shape === 'sparkling');
  prueba('una vodka cualquiera sigue en vodka', A.byRules({ item: 'Smooth Blood Orange', category: 'Vodka' }).shape === 'vodka');
  // El mismo vidrio: los sabores de Triage se cuentan igual que el Triage.
  for (const k of ['triage_blood_orange', 'triage_vanilla']) prueba(k + ': la misma forma y el mismo lleno que triage',
    JSON.stringify(B.PROFILES.triage.p) === JSON.stringify(B.PROFILES[k].p) && B.PROFILES.triage.yFull === B.PROFILES[k].yFull);
  // Los tres llevan la X (doce puntas, de más de 0.15 de alto): la primera
  // lámina la dejó fuera en los sabores, y también sus nombres (Axel).
  const alto = (m) => Math.max(...m.puntos.map(q => q[1])) - Math.min(...m.puntos.map(q => q[1]));
  for (const k of ['triage', 'triage_blood_orange', 'triage_vanilla']) prueba(k + ': lleva la X',
    B.PROFILES[k].marcas.some(m => m.tipo === 'dibujo' && m.puntos.length === 12 && alto(m) > 0.15));
  const grandes = (k) => B.PROFILES[k].marcas.filter(m => m.tipo === 'texto' && m.y[1] - m.y[0] > 0.04);
  prueba('Blood Orange y Vanilla: el nombre del sabor, a su tamaño, encima de VODKA',
    ['triage_blood_orange', 'triage_vanilla'].every(k => grandes(k).length === 2 && grandes(k)[0].y[0] > grandes(k)[1].y[1]));
  // La botella por defecto (2026-12-30): el vidrio de Phillips, sin marcas, y
  // la misma para lo que no tiene forma.
  const F = B.PROFILES.phillips;
  for (const k of ['vodka', 'generic']) prueba(k + ': el vidrio de Phillips, sin marcas de nadie',
    B.PROFILES[k].asp === F.asp && B.PROFILES[k].yFull === F.yFull && JSON.stringify(B.PROFILES[k].p) === JSON.stringify(F.p) && !B.PROFILES[k].marcas);
  // Nino Ardevi: el vino llega debajo de la cinta negra, no a la cápsula.
  prueba('Nino Ardevi: el lleno, por debajo de la cinta del cuello', B.PROFILES.nino_ardevi.yFull < 0.7);
}

// ── Tanda 16 (2026-12-30): las nueve siguientes de Crown ─────────────────
{
  const W = 200, H = 260, PAD = 12;
  const NUEVAS = ['canyon_oaks_cabernet', 'canyon_oaks_chardonnay', 'cinzano_rosso', 'cinzano_extra_dry', 'kamora', 'canal_grando', 'pedro_morales', 'aviary', 'high_note'];
  for (const k of NUEVAS) {
    const P = B.PROFILES[k];
    prueba(k + ': su silueta es válida y lleva sus marcas', !!P && B.isValidProfile(P) && Array.isArray(P.marcas) && P.marcas.length >= 7 && B.marcasFor(k, W, H, PAD).length > 0,
      P ? (P.marcas || []).length : 'no existe');
    const p = P ? P.p : [];
    const muescas = [];
    for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length && p[j][0] - p[i][0] < 0.03; j++) {
      const dentro = Math.min(...p.slice(i + 1, j).map(q => q[1]));
      if (dentro < Math.min(p[i][1], p[j][1]) - 0.1) muescas.push([p[i][0], dentro]);
    }
    prueba(k + ': el contorno no tiene muescas', muescas.length === 0, JSON.stringify(muescas));
    const CLAVES = ['tipo', 'etiqueta', 'sello', 'texto', 'ancho', 'renglones', 'largo', 'palabras', 'rot', 'arco', 'dibujo', 'puntos', 'justo', 'true'];
    const raras = (JSON.stringify((P || {}).marcas || []).match(/[A-Za-z]{3,}/g) || []).filter(w => !CLAVES.includes(w));
    prueba(k + ': en los datos no hay palabras', raras.length === 0, raras.join(', '));
    // De la base a la boca, cada marca cabe en su botella.
    const fuera = (P.marcas || []).filter(m => (m.puntos ? m.puntos.map(q => q[1]) : [].concat(m.y)).some(y => y < 0 || y > 1));
    prueba(k + ': ninguna marca se sale por arriba ni por abajo', fuera.length === 0, JSON.stringify(fuera));
  }
  const A = global.window.BarStockBottleAssign;
  // Los nombres tal como están en el inventario de Crown.
  const casos = [['Canyon Oaks Cabernet Sauvignon 1.5L', 'canyon_oaks_cabernet'], ['Canyon Oaks Chardonnay', 'canyon_oaks_chardonnay'],
    ['Cinzano Sweet Vermouth', 'cinzano_rosso'], ['Cinzano Dry Vermouth', 'cinzano_extra_dry'], ['KAMORA COFFEE LIQUEUR', 'kamora'],
    ['Canal Grando Pinot Grigio 2021', 'canal_grando'], ['Pedro Morales White Tequila', 'pedro_morales'],
    ['Aviary Cabernet Sauvignon 2021', 'aviary'], ['High Note Malbec 2021', 'high_note']];
  for (const [n, k] of casos) prueba('"' + n + '" → ' + k, A && A.byRules({ item: n }).shape === k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
  // Y lo que va en otra botella no se la lleva.
  for (const [n, k] of [['Canyon Oaks Cabernet 750', 'canyon_oaks_cabernet'], ['Canal Grando Prosecco', 'canal_grando'], ['Cinzano 1757 Sweet Vermouth', 'cinzano_rosso'],
    ['Pedro Morales Gold Tequila', 'pedro_morales'], ['Martini Sweet Vermouth', 'cinzano_rosso']]) prueba('"' + n + '" no es ' + k, A.byRules({ item: n }).shape !== k);
  prueba('un prosecco cualquiera sigue en sparkling', A.byRules({ item: 'Avissi Prosecco' }).shape === 'sparkling');
  // El mismo vidrio se cuenta igual.
  for (const [a, b] of [['canyon_oaks_cabernet', 'canyon_oaks_chardonnay'], ['cinzano_rosso', 'cinzano_extra_dry']]) prueba(b + ': la misma forma y el mismo lleno que ' + a,
    JSON.stringify(B.PROFILES[a].p) === JSON.stringify(B.PROFILES[b].p) && B.PROFILES[a].asp === B.PROFILES[b].asp && B.PROFILES[a].yFull === B.PROFILES[b].yFull);
  // La letra grande de cada nombre va a su tamaño, en su propia marca.
  const letra = (k, alto) => B.PROFILES[k].marcas.some(m => m.tipo === 'texto' && m.renglones[0].justo && m.y[1] - m.y[0] > alto);
  prueba('la Z de CINZANO y la K de KAMORA, grandes y aparte', letra('cinzano_rosso', 0.055) && letra('cinzano_extra_dry', 0.055) && letra('kamora', 0.055));
}

// ── Tanda 17 (2026-12-30): las diez siguientes de Crown ─────────────────
{
  const W = 200, H = 260, PAD = 12;
  const NUEVAS = ['eagle_rare', 'eh_taylor', 'arborist', 'mr_boston_gin', 'laboure_roi', 'mirabeau', 'fabrizia_pistachio', 'combier_mure', 'crossbarn', 'heinz_eifel'];
  for (const k of NUEVAS) {
    const P = B.PROFILES[k];
    prueba(k + ': su silueta es válida y lleva sus marcas', !!P && B.isValidProfile(P) && Array.isArray(P.marcas) && P.marcas.length >= 8 && B.marcasFor(k, W, H, PAD).length > 0,
      P ? (P.marcas || []).length : 'no existe');
    const p = P ? P.p : [];
    const muescas = [];
    for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length && p[j][0] - p[i][0] < 0.03; j++) {
      const dentro = Math.min(...p.slice(i + 1, j).map(q => q[1]));
      if (dentro < Math.min(p[i][1], p[j][1]) - 0.1) muescas.push([p[i][0], dentro]);
    }
    prueba(k + ': el contorno no tiene muescas', muescas.length === 0, JSON.stringify(muescas));
    const CLAVES = ['tipo', 'etiqueta', 'sello', 'texto', 'ancho', 'renglones', 'largo', 'palabras', 'rot', 'arco', 'dibujo', 'puntos', 'justo', 'true'];
    const raras = (JSON.stringify((P || {}).marcas || []).match(/[A-Za-z]{3,}/g) || []).filter(w => !CLAVES.includes(w));
    prueba(k + ': en los datos no hay palabras', raras.length === 0, raras.join(', '));
    // De la base a la boca, cada marca cabe en su botella.
    const fuera = (P.marcas || []).filter(m => (m.puntos ? m.puntos.map(q => q[1]) : [].concat(m.y)).some(y => y < 0 || y > 1));
    prueba(k + ': ninguna marca se sale por arriba ni por abajo', fuera.length === 0, JSON.stringify(fuera));
  }
  const A = global.window.BarStockBottleAssign;
  // Los nombres tal como están en el inventario de Crown.
  const casos = [['Eagle Rare', 'eagle_rare'], ['Colonel E.H. Taylor', 'eh_taylor'], ['The Arborist', 'arborist'], ['Mr Boston English Market Gin', 'mr_boston_gin'],
    ['Laboure Roi Chardonnay', 'laboure_roi'], ['Mirabeau Rose', 'mirabeau'], ['Mirabeau Forever Summer Rosé', 'mirabeau'], ['Pistachio Liqueur', 'fabrizia_pistachio'],
    ['Combier Mure Liqueur', 'combier_mure'], ['Paul Hobbs CrossBarn Sonoma Coast Chardonnay 2007', 'crossbarn'], ['Heinz Eifel Shine Riesling', 'heinz_eifel']];
  for (const [n, k] of casos) prueba('"' + n + '" → ' + k, A && A.byRules({ item: n }).shape === k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
  // Y lo que va en otra botella no se la lleva.
  for (const [n, k] of [['Eagle Rare 17 Year', 'eagle_rare'], ['Taylor Tawny Port', 'eh_taylor'], ['E.H. Taylor Single Barrel', 'eh_taylor'], ['Mr Boston Triple Sec', 'mr_boston_gin'], ['Laboure Roi Pinot Noir', 'laboure_roi'],
    ['Bespoke Pistachio Cream Liqueur', 'fabrizia_pistachio'], ['Combier Triple Sec', 'combier_mure'], ['CrossBarn Pinot Noir', 'crossbarn'], ['Polka Dot Riesling', 'heinz_eifel']]) prueba('"' + n + '" no es ' + k, A.byRules({ item: n }).shape !== k);
  // Lo calcado va punto por punto, y las letras grandes en su propia marca.
  const trazados = (k, n) => B.PROFILES[k].marcas.filter(m => m.tipo === 'dibujo' && m.puntos.length >= n).length;
  prueba('Eagle Rare lleva su nombre y su águila calcados', trazados('eagle_rare', 60) >= 2);
  prueba('Mirabeau lleva FOREVER letra por letra', trazados('mirabeau', 6) >= 7);
  prueba('Fabrizia va calcada en la etiqueta y en el cuello', trazados('fabrizia_pistachio', 150) === 2);
  prueba('la C de COMBIER, grande y aparte', B.PROFILES.combier_mure.marcas.some(m => m.tipo === 'texto' && m.renglones[0].justo && m.y[1] - m.y[0] > 0.035));
}

// ── Tanda 18 (2026-12-30): otras diez de Crown ──────────────────────────
{
  const W = 200, H = 260, PAD = 12;
  const NUEVAS = ['luccio', 'taylor_sherry', 'calypso', 'laurent_perrier', 'gabbiano', 'cadrans', 'proverb', 'cakebread', 'fleur_de_mer', 'line39'];
  for (const k of NUEVAS) {
    const P = B.PROFILES[k];
    prueba(k + ': su silueta es válida y lleva sus marcas', !!P && B.isValidProfile(P) && Array.isArray(P.marcas) && P.marcas.length >= 8 && B.marcasFor(k, W, H, PAD).length > 0,
      P ? (P.marcas || []).length : 'no existe');
    const p = P ? P.p : [];
    const muescas = [];
    for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length && p[j][0] - p[i][0] < 0.03; j++) {
      const dentro = Math.min(...p.slice(i + 1, j).map(q => q[1]));
      if (dentro < Math.min(p[i][1], p[j][1]) - 0.1) muescas.push([p[i][0], dentro]);
    }
    prueba(k + ': el contorno no tiene muescas', muescas.length === 0, JSON.stringify(muescas));
    const CLAVES = ['tipo', 'etiqueta', 'sello', 'texto', 'ancho', 'renglones', 'largo', 'palabras', 'rot', 'arco', 'dibujo', 'puntos', 'justo', 'true'];
    const raras = (JSON.stringify((P || {}).marcas || []).match(/[A-Za-z]{3,}/g) || []).filter(w => !CLAVES.includes(w));
    prueba(k + ': en los datos no hay palabras', raras.length === 0, raras.join(', '));
    // De la base a la boca, cada marca cabe en su botella.
    const fuera = (P.marcas || []).filter(m => (m.puntos ? m.puntos.map(q => q[1]) : [].concat(m.y)).some(y => y < 0 || y > 1));
    prueba(k + ': ninguna marca se sale por arriba ni por abajo', fuera.length === 0, JSON.stringify(fuera));
  }
  const A = global.window.BarStockBottleAssign;
  // Los nombres tal como están en el inventario de Crown.
  const casos = [["Luccio Moscato D'Asti", 'luccio'], ['TAYLOR DRY SHERRY', 'taylor_sherry'], ['Taylor Sherry Dry 3L', 'taylor_sherry'], ['Calypso Silver Rum', 'calypso'], ['Laurent Perrier Brut 2008', 'laurent_perrier'],
    ['Gabbiano Chianti Classico Riserva 2020', 'gabbiano'], ['Chateau Lassegue Les Cadrans De Lassegue Grand Cru 2020', 'cadrans'], ['Proverb Merlot', 'proverb'], ['Chardonnay Cakebread Cellars', 'cakebread'],
    ['Fleur De Mer Cotes De Provence Rose Blend', 'fleur_de_mer'], ['Line 39 Merlot California', 'line39']];
  for (const [n, k] of casos) prueba('"' + n + '" → ' + k, A && A.byRules({ item: n }).shape === k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
  // Y lo que va en otra botella no se la lleva.
  for (const [n, k] of [['Luccio Peach Moscato', 'luccio'], ['Taylor Cream Sherry', 'taylor_sherry'], ['Taylor Dry Sherry 750 ml', 'taylor_sherry'], ['Calypso Spiced Rum', 'calypso'], ['Laurent Perrier Rosé', 'laurent_perrier'],
    ['Gabbiano Chianti Classico', 'gabbiano'], ['Chateau Lassegue Grand Cru 2020', 'cadrans'], ['Proverb Cabernet Sauvignon', 'proverb'], ['Cakebread Chardonnay Reserve', 'cakebread'], ['Line 39 Pinot Noir', 'line39']]) prueba('"' + n + '" no es ' + k, A.byRules({ item: n }).shape !== k);
  // Lo calcado va punto por punto; y las dos que se dejan ver el fondo lo llevan.
  const trazados = (k, n) => B.PROFILES[k].marcas.filter(m => m.tipo === 'dibujo' && m.puntos.length >= n).length;
  prueba('Calypso lleva su nombre letra por letra y la pirata calcada', trazados('calypso', 12) >= 7);
  prueba('Fleur de Mer lleva su nombre manuscrito', trazados('fleur_de_mer', 40) >= 3);
  prueba('Line 39 lleva el 39 calcado', trazados('line39', 15) >= 3);
  prueba('Luccio y Fleur de Mer: el vino rodea su fondo hundido', B.PROFILES.luccio.hueco > 0.1 && B.PROFILES.fleur_de_mer.hueco > 0.09 && !B.floorOf('luccio') && !B.floorOf('fleur_de_mer'));
  prueba('la garrafa de Taylor es más ancha que una de 750', B.PROFILES.taylor_sherry.asp < 2.3);
}

// ── Tanda 19 (2026-12-30): otras diez de Crown ──────────────────────────
{
  const W = 200, H = 260, PAD = 12;
  const NUEVAS = ['bentleys_peach', 'dekuyper_apple', 'dekuyper_watermelon', 'mr_boston_cacao', 'brady_sirah', 'red_schooner', 'san_angelo', 'ridge_east_bench', 'roederer'];
  for (const k of NUEVAS) {
    const P = B.PROFILES[k];
    prueba(k + ': su silueta es válida y lleva sus marcas', !!P && B.isValidProfile(P) && Array.isArray(P.marcas) && P.marcas.length >= 8 && B.marcasFor(k, W, H, PAD).length > 0,
      P ? (P.marcas || []).length : 'no existe');
    const p = P ? P.p : [];
    const muescas = [];
    for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length && p[j][0] - p[i][0] < 0.03; j++) {
      const dentro = Math.min(...p.slice(i + 1, j).map(q => q[1]));
      if (dentro < Math.min(p[i][1], p[j][1]) - 0.1) muescas.push([p[i][0], dentro]);
    }
    prueba(k + ': el contorno no tiene muescas', muescas.length === 0, JSON.stringify(muescas));
    const CLAVES = ['tipo', 'etiqueta', 'sello', 'texto', 'ancho', 'renglones', 'largo', 'palabras', 'rot', 'arco', 'dibujo', 'puntos', 'justo', 'true'];
    const raras = (JSON.stringify((P || {}).marcas || []).match(/[A-Za-z]{3,}/g) || []).filter(w => !CLAVES.includes(w));
    prueba(k + ': en los datos no hay palabras', raras.length === 0, raras.join(', '));
    // De la base a la boca, cada marca cabe en su botella.
    const fuera = (P.marcas || []).filter(m => (m.puntos ? m.puntos.map(q => q[1]) : [].concat(m.y)).some(y => y < 0 || y > 1));
    prueba(k + ': ninguna marca se sale por arriba ni por abajo', fuera.length === 0, JSON.stringify(fuera));
  }
  const A = global.window.BarStockBottleAssign;
  // Los nombres tal como están en el inventario de Crown.
  const casos = [['Bentleys Peach Schnapps', 'bentleys_peach'], ['DeKuyper Sour Apple Schnapps', 'dekuyper_apple'], ['DeKuyper  Pucker  Watermelon  Schnapps', 'dekuyper_watermelon'], ['Mr Boston Creme De Cacao Dark', 'mr_boston_cacao'], ['Mr Boston Creme De Cacao White', 'mr_boston_cacao'],
    ['Brady Petite Sirah 20', 'brady_sirah'], ['Red Schooner Voyague Malbec Argentina Non Vintage', 'red_schooner'], ['Banfi San Angelo Pinot Grigio', 'san_angelo'], ['Zinfandel Ridge Vineyards', 'ridge_east_bench'], ['Roederer Estate Brut Anderson Valley', 'roederer']];
  for (const [n, k] of casos) prueba('"' + n + '" → ' + k, A && A.byRules({ item: n }).shape === k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
  // Y lo que va en otra botella no se la lleva.
  for (const [n, k] of [['Bentleys Triple Sec', 'bentleys_peach'], ['DeKuyper Peachtree Schnapps', 'dekuyper_apple'], ['DeKuyper Watermelon Pucker 1 L', 'dekuyper_watermelon'], ['Mr Boston Peach Schnapps', 'mr_boston_cacao'], ['DeKuyper Creme de Cacao Dark', 'mr_boston_cacao'], ['Brady Cabernet Sauvignon', 'brady_sirah'],
    ['Red Schooner Voyage 10', 'red_schooner'], ['Banfi Chianti Classico', 'san_angelo'], ['Red Tail Ridge Vineyards Riesling', 'ridge_east_bench'], ['Ridge Lytton Springs Zinfandel', 'ridge_east_bench'], ['Roederer Estate Brut Rosé', 'roederer']]) prueba('"' + n + '" no es ' + k, A.byRules({ item: n }).shape !== k);
  const trazados = (k, n) => B.PROFILES[k].marcas.filter(m => m.tipo === 'dibujo' && m.puntos.length >= n).length;
  prueba("Bentley's lleva su nombre de pie", B.PROFILES.bentleys_peach.marcas.some(m => m.tipo === 'texto' && m.rot === 90));
  prueba('los dos Pucker llevan su nombre manuscrito', trazados('dekuyper_apple', 30) >= 3 && trazados('dekuyper_watermelon', 30) >= 3);
  prueba('el San Angelo lleva su nombre manuscrito dos veces, en la etiqueta y en la capsula', trazados('san_angelo', 40) >= 4);
  prueba('San Angelo: el vino rodea su fondo hundido', B.PROFILES.san_angelo.hueco > 0.09 && !B.floorOf('san_angelo'));
  prueba('el Pucker de sandia es la botella de 750, mas chaparra que la de litro', B.PROFILES.dekuyper_watermelon.asp < B.PROFILES.dekuyper_apple.asp);
}

// ── Tanda 20 (2026-12-30): ocho más de Crown ──────────────────────────
{
  const W = 200, H = 260, PAD = 12;
  const NUEVAS = ['hennessy', 'stoli', 'stoli_raspberry', 'monte_alban', 'remy_vsop', 'wild_turkey_101', 'writers_tears', 'luxardo_cherry_gin'];
  for (const k of NUEVAS) {
    const P = B.PROFILES[k];
    prueba(k + ': su silueta es válida y lleva sus marcas', !!P && B.isValidProfile(P) && Array.isArray(P.marcas) && P.marcas.length >= 8 && B.marcasFor(k, W, H, PAD).length > 0,
      P ? (P.marcas || []).length : 'no existe');
    const p = P ? P.p : [];
    const muescas = [];
    for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length && p[j][0] - p[i][0] < 0.03; j++) {
      const dentro = Math.min(...p.slice(i + 1, j).map(q => q[1]));
      if (dentro < Math.min(p[i][1], p[j][1]) - 0.1) muescas.push([p[i][0], dentro]);
    }
    prueba(k + ': el contorno no tiene muescas', muescas.length === 0, JSON.stringify(muescas));
    const CLAVES = ['tipo', 'etiqueta', 'sello', 'texto', 'ancho', 'renglones', 'largo', 'palabras', 'rot', 'arco', 'dibujo', 'puntos', 'justo', 'true'];
    const raras = (JSON.stringify((P || {}).marcas || []).match(/[A-Za-z]{3,}/g) || []).filter(w => !CLAVES.includes(w));
    prueba(k + ': en los datos no hay palabras', raras.length === 0, raras.join(', '));
    // De la base a la boca, cada marca cabe en su botella.
    const fuera = (P.marcas || []).filter(m => (m.puntos ? m.puntos.map(q => q[1]) : [].concat(m.y)).some(y => y < 0 || y > 1));
    prueba(k + ': ninguna marca se sale por arriba ni por abajo', fuera.length === 0, JSON.stringify(fuera));
  }
  const A = global.window.BarStockBottleAssign;
  // Los nombres tal como están en el inventario de Crown.
  const casos = [['Hennessy VS Cognac', 'hennessy'], ['Stolichnaya Vodka', 'stoli'], ['Stolishnaya Razberi Vodka', 'stoli_raspberry'], ['Monte Alban Mezcal', 'monte_alban'], ['Remy Martin Cognac VSOP', 'remy_vsop'],
    ['Wild Turkey 101 Bourbon', 'wild_turkey_101'], ['Writers Tears Copper Pot Irish Whiskey', 'writers_tears'], ['Luxardo Sour Cherry Gin', 'luxardo_cherry_gin']];
  for (const [n, k] of casos) prueba('"' + n + '" → ' + k, A && A.byRules({ item: n }).shape === k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
  // Y lo que va en otra botella no se la lleva.
  for (const [n, k] of [['Hennessy VSOP', 'hennessy'], ['Hennessy X.O', 'hennessy'], ['Stolichnaya Cucumber Vodka', 'stoli'], ['Stolichnaya Vanilla Vodka', 'stoli'], ['Stolichnaya Blueberry Vodka', 'stoli'], ['Stoli Ohranj', 'stoli'], ['Stolichnaya Vodka 750 ml', 'stoli'], ['Stolishnaya Razberi Vodka', 'stoli'],
    ['Remy Martin XO', 'remy_vsop'], ['Remy Martin 1738', 'remy_vsop'], ['Wild Turkey Bourbon 81', 'wild_turkey_101'], ['Wild Turkey 101 Rye', 'wild_turkey_101'], ['Writers Tears Double Oak', 'writers_tears'], ['Luxardo Maraschino', 'luxardo_cherry_gin'], ['Luxardo Cherries', 'luxardo_cherry_gin']]) prueba('"' + n + '" no es ' + k, A.byRules({ item: n }).shape !== k);
  const bloque = (k) => Math.max(...B.PROFILES[k].marcas.filter(m => m.tipo === 'texto' && m.renglones[0].justo).map(m => m.renglones[0].g));
  prueba('las ocho llevan su nombre grande, en bloque', NUEVAS.every(k => bloque(k) > 0.02), NUEVAS.map(bloque).join(' '));
  prueba('las dos Stoli son el mismo vidrio', JSON.stringify(B.PROFILES.stoli.p) === JSON.stringify(B.PROFILES.stoli_raspberry.p) && JSON.stringify(B.PROFILES.stoli.marcas) !== JSON.stringify(B.PROFILES.stoli_raspberry.marcas));
  prueba('las cuatro de vidrio grueso empiezan su nivel encima del fondo', ['hennessy', 'wild_turkey_101', 'writers_tears', 'luxardo_cherry_gin'].every(k => B.PROFILES[k].base && B.floorOf(k) > 0.01));
}

// ── Tanda 21 (2026-12-31): nueve de las once que quedaban en Crown ───────────────
{
  const W = 200, H = 260, PAD = 12;
  const NUEVAS = ['grande_absente', 'svedka_blue_raspberry', 'mr_boston_melon', 'domaine_canton', 'pink_whitney', 'new_amsterdam_mango', 'stoli_cucumber', 'real_mccoy_3', 'taaka_grape'];
  for (const k of NUEVAS) {
    const P = B.PROFILES[k];
    prueba(k + ': su silueta es válida y lleva sus marcas', !!P && B.isValidProfile(P) && Array.isArray(P.marcas) && P.marcas.length >= 8 && B.marcasFor(k, W, H, PAD).length > 0,
      P ? (P.marcas || []).length : 'no existe');
    const p = P ? P.p : [];
    const muescas = [];
    for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length && p[j][0] - p[i][0] < 0.03; j++) {
      const dentro = Math.min(...p.slice(i + 1, j).map(q => q[1]));
      if (dentro < Math.min(p[i][1], p[j][1]) - 0.1) muescas.push([p[i][0], dentro]);
    }
    prueba(k + ': el contorno no tiene muescas', muescas.length === 0, JSON.stringify(muescas));
    const CLAVES = ['tipo', 'etiqueta', 'sello', 'texto', 'ancho', 'renglones', 'largo', 'palabras', 'rot', 'arco', 'dibujo', 'puntos', 'justo', 'true'];
    const raras = (JSON.stringify((P || {}).marcas || []).match(/[A-Za-z]{3,}/g) || []).filter(w => !CLAVES.includes(w));
    prueba(k + ': en los datos no hay palabras', raras.length === 0, raras.join(', '));
    // De la base a la boca, cada marca cabe en su botella.
    const fuera = (P.marcas || []).filter(m => (m.puntos ? m.puntos.map(q => q[1]) : [].concat(m.y)).some(y => y < 0 || y > 1));
    prueba(k + ': ninguna marca se sale por arriba ni por abajo', fuera.length === 0, JSON.stringify(fuera));
  }
  const A = global.window.BarStockBottleAssign;
  // Los nombres tal como están en el inventario de Crown.
  const casos = [['Grande Absente Absinthe', 'grande_absente'], ['Svedka Blue Raspberry Vodka', 'svedka_blue_raspberry'], ['Mr Boston Melon Liqueur', 'mr_boston_melon'], ['Domaine De Canton French Ginger Liqueur', 'domaine_canton'],
    ['New Amsterdam Pink Whitney Pink Lemonade Vodka', 'pink_whitney'], ['New Amsterdam Mango Vodka', 'new_amsterdam_mango'], ['Stolichnaya Cucumber Vodka', 'stoli_cucumber'],
    ['Real McCoy 3yr Rum', 'real_mccoy_3'], ['Taaka Grape Vodka', 'taaka_grape']];
  for (const [n, k] of casos) prueba('"' + n + '" → ' + k, A && A.byRules({ item: n }).shape === k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
  // Y lo que va en otra botella no se la lleva.
  for (const [n, k] of [['Svedka Vodka', 'svedka_blue_raspberry'], ['Svedka Raspberry Vodka', 'svedka_blue_raspberry'], ['Mr Boston Triple Sec', 'mr_boston_melon'], ['DeKuyper Watermelon Pucker', 'mr_boston_melon'], ['New Amsterdam Vodka', 'new_amsterdam_mango'], ['New Amsterdam Vodka', 'pink_whitney'],
    ['New Amsterdam Mango Vodka 750 ml', 'new_amsterdam_mango'], ['Stolichnaya Vodka', 'stoli_cucumber'], ['Real McCoy 5yr Rum', 'real_mccoy_3'], ['Real McCoy 12 Year Rum', 'real_mccoy_3'],
    ['Taaka Vodka', 'taaka_grape'], ['Taaka Cherry Vodka', 'taaka_grape']]) prueba('"' + n + '" no va a ' + k, A && A.byRules({ item: n }).shape !== k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
  const bloque = (k) => Math.max(...B.PROFILES[k].marcas.filter(m => m.tipo === 'texto' && m.renglones[0].justo).map(m => m.renglones[0].g));
  prueba('las nueve llevan su nombre grande, en bloque', NUEVAS.every(k => bloque(k) > 0.015), NUEVAS.map(bloque).join(' '));
  prueba('las tres de vidrio grueso o fondo en cúpula empiezan su nivel encima del fondo', ['grande_absente', 'pink_whitney', 'new_amsterdam_mango'].every(k => B.PROFILES[k].base && B.floorOf(k) > 0.01));
  prueba('Pink Whitney y New Amsterdam Mango no son el mismo vidrio', JSON.stringify(B.PROFILES.pink_whitney.p) !== JSON.stringify(B.PROFILES.new_amsterdam_mango.p));
}

// ── Tanda 22 (2026-12-31): Argiano rehecha, y once de Will's & Bill's ──
{
  const W = 200, H = 260, PAD = 12;
  const NUEVAS = ['argiano_nc', 'ca_del_sarto', 'canal_grando_prosecco', 'j_moreau', 'bentleys_triple_sec', 'canyon_road_chardonnay', 'john_sloat', 'glassblower', 'santa_margherita', 'butter', 'french_blue', 'penny_island'];
  for (const k of NUEVAS) {
    const P = B.PROFILES[k];
    prueba(k + ': su silueta es válida y lleva sus marcas', !!P && B.isValidProfile(P) && Array.isArray(P.marcas) && P.marcas.length >= 8 && B.marcasFor(k, W, H, PAD).length > 0,
      P ? (P.marcas || []).length : 'no existe');
    const p = P ? P.p : [];
    const muescas = [];
    for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length && p[j][0] - p[i][0] < 0.03; j++) {
      const dentro = Math.min(...p.slice(i + 1, j).map(q => q[1]));
      if (dentro < Math.min(p[i][1], p[j][1]) - 0.1) muescas.push([p[i][0], dentro]);
    }
    prueba(k + ': el contorno no tiene muescas', muescas.length === 0, JSON.stringify(muescas));
    const CLAVES = ['tipo', 'etiqueta', 'sello', 'texto', 'ancho', 'renglones', 'largo', 'palabras', 'rot', 'arco', 'dibujo', 'puntos', 'justo', 'true'];
    const raras = (JSON.stringify((P || {}).marcas || []).match(/[A-Za-z]{3,}/g) || []).filter(w => !CLAVES.includes(w));
    prueba(k + ': en los datos no hay palabras', raras.length === 0, raras.join(', '));
    // De la base a la boca, cada marca cabe en su botella.
    const fuera = (P.marcas || []).filter(m => (m.puntos ? m.puntos.map(q => q[1]) : [].concat(m.y)).some(y => y < 0 || y > 1));
    prueba(k + ': ninguna marca se sale por arriba ni por abajo', fuera.length === 0, JSON.stringify(fuera));
  }
  const A = global.window.BarStockBottleAssign;
  // Los nombres tal como están en el inventario de Crown y en el de Will's & Bill's.
  const casos = [['Argiano Non Confunditur Toscana IGT 2023', 'argiano_nc'], ['Ca’ Del Sarto Pinot Grigio', 'ca_del_sarto'], ['Canal Grando Prosecco Veneto', 'canal_grando_prosecco'], ['J Moreau Chardonnay', 'j_moreau'],
    ["Bentley's Triple Sec", 'bentleys_triple_sec'], ['Canyon Road Chardonnay 1.5L', 'canyon_road_chardonnay'], ['John Sloat Cabernet Sauvignon Alexander Valley 2022', 'john_sloat'], ['Glass Blower Cabernet Sauvignon Napa Valley 2022', 'glassblower'],
    ['Santa Margherita Pinot Grigio', 'santa_margherita'], ['Jam Cellars Butter Chardonnay', 'butter'], ['French Blue Bordeaux Sauvignon Blanc 2022', 'french_blue'], ['Penny Island Russian River Valley Pinot Noir 2022', 'penny_island']];
  for (const [n, k] of casos) prueba('"' + n + '" → ' + k, A && A.byRules({ item: n }).shape === k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
  // Y lo que va en otra botella no se la lleva.
  for (const [n, k] of [['Argiano Brunello di Montalcino', 'argiano_nc'], ['Canal Grando Pinot Grigio', 'canal_grando_prosecco'], ['J. Moreau & Fils Chablis Chardonnay', 'j_moreau'], ["Bentley's Peach Schnapps", 'bentleys_triple_sec'],
    ['Phillips Triple Sec', 'bentleys_triple_sec'], ['Canyon Road Cabernet 1.5L', 'canyon_road_chardonnay'], ['Canyon Oaks Chardonnay 1.5L', 'canyon_road_chardonnay'], ['Santa Margherita Prosecco', 'santa_margherita'], ['DeKuyper Buttershots Schnapps', 'butter'],
    ['French Blue Bordeaux Rosé', 'french_blue'], ['Penny Island Chardonnay', 'penny_island']]) prueba('"' + n + '" no va a ' + k, A && A.byRules({ item: n }).shape !== k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
  const bloque = (k) => Math.max(...B.PROFILES[k].marcas.filter(m => m.tipo === 'texto' && m.renglones[0].justo).map(m => m.renglones[0].g));
  prueba('las doce llevan su nombre en bloque', NUEVAS.every(k => bloque(k) > 0.012), NUEVAS.map(bloque).join(' '));
  prueba('en los dos fondos hundidos que se ven, el vino los rodea', ['santa_margherita', 'french_blue'].every(k => B.PROFILES[k].hueco > 0.05 && !B.floorOf(k)));
}

// ── Tanda 23 (2026-12-31): nueve de Will's & Bill's ──
{
  const W = 200, H = 260, PAD = 12;
  const NUEVAS = ["resurgent", "midori", "saint_cosme", "canadian_club", "nonino", "wycliff", "martini_rosso", "martini_dry", "goslings"];
  for (const k of NUEVAS) {
    const P = B.PROFILES[k];
    prueba(k + ': su silueta es válida y lleva sus marcas', !!P && B.isValidProfile(P) && Array.isArray(P.marcas) && P.marcas.length >= 8 && B.marcasFor(k, W, H, PAD).length > 0,
      P ? (P.marcas || []).length : 'no existe');
    const p = P ? P.p : [];
    const muescas = [];
    for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length && p[j][0] - p[i][0] < 0.03; j++) {
      const dentro = Math.min(...p.slice(i + 1, j).map(q => q[1]));
      if (dentro < Math.min(p[i][1], p[j][1]) - 0.1) muescas.push([p[i][0], dentro]);
    }
    prueba(k + ': el contorno no tiene muescas', muescas.length === 0, JSON.stringify(muescas));
    const CLAVES = ['tipo', 'etiqueta', 'sello', 'texto', 'ancho', 'renglones', 'largo', 'palabras', 'rot', 'arco', 'dibujo', 'puntos', 'justo', 'true'];
    const raras = (JSON.stringify((P || {}).marcas || []).match(/[A-Za-z]{3,}/g) || []).filter(w => !CLAVES.includes(w));
    prueba(k + ': en los datos no hay palabras', raras.length === 0, raras.join(', '));
    // De la base a la boca, cada marca cabe en su botella.
    const fuera = (P.marcas || []).filter(m => (m.puntos ? m.puntos.map(q => q[1]) : [].concat(m.y)).some(y => y < 0 || y > 1));
    prueba(k + ': ninguna marca se sale por arriba ni por abajo', fuera.length === 0, JSON.stringify(fuera));
  }
  const A = global.window.BarStockBottleAssign;
  // Los nombres tal como están en el inventario de Crown y en el de Will's & Bill's.
  const casos = [["Resurgent Young Bourbon", "resurgent"], ["Midori Melon Liqueur", "midori"], ["Saint Cosme Cotes Du Rhone 2020", "saint_cosme"], ["Canadian Club Canadian Whisky", "canadian_club"], ["Nonino Quintessentia Amaro", "nonino"], ["Wycliff Brut California Champagne 750ML", "wycliff"], ["Martini & Rossi Sweet Vermouth", "martini_rosso"], ["Martini Rossi Sweet Vermouth", "martini_rosso"], ["Martini & Rossi xtra dry Vermouth", "martini_dry"], ["Gosling's Black Seal Rum", "goslings"]];
  for (const [n, k] of casos) prueba('"' + n + '" → ' + k, A && A.byRules({ item: n }).shape === k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
  // Y lo que va en otra botella no se la lleva.
  for (const [n, k] of [["Resurgent Rye", "resurgent"], ["DeKuyper Melon Liqueur", "midori"], ["Saint Cosme Gigondas", "saint_cosme"], ["Canadian Club 1858", "canadian_club"], ["Canadian Club 100% Rye", "canadian_club"], ["Montenegro Amaro", "nonino"], ["Wycliff Brut Rose", "wycliff"], ["Martini & Rossi Asti", "martini_rosso"], ["Cinzano Dry Vermouth", "martini_dry"], ["Gosling's Gold Seal Rum", "goslings"]]) prueba('"' + n + '" no va a ' + k, A && A.byRules({ item: n }).shape !== k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
  const bloque = (k) => Math.max(...B.PROFILES[k].marcas.filter(m => m.tipo === 'texto' && m.renglones[0].justo).map(m => m.renglones[0].g));
  prueba('todas llevan su nombre en bloque', NUEVAS.every(k => bloque(k) > 0.012), NUEVAS.map(bloque).join(' '));
  prueba('los fondos medidos empiezan su nivel encima del vidrio', ["resurgent", "canadian_club", "nonino"].every(k => B.PROFILES[k].base && B.floorOf(k) > 0.005));
}

// ── Tanda 24 (2026-12-31): once de Will's & Bill's ──
{
  const W = 200, H = 260, PAD = 12;
  const NUEVAS = ["brancaia_tre", "revivalist_garden", "carolans", "mr_boston_peach", "dekuyper_buttershots", "rumple_minze", "planteray", "stoli_blueberry", "stoli_ohranj", "stoli_vanil", "baileys_chocolate"];
  for (const k of NUEVAS) {
    const P = B.PROFILES[k];
    prueba(k + ': su silueta es válida y lleva sus marcas', !!P && B.isValidProfile(P) && Array.isArray(P.marcas) && P.marcas.length >= 8 && B.marcasFor(k, W, H, PAD).length > 0,
      P ? (P.marcas || []).length : 'no existe');
    const p = P ? P.p : [];
    const muescas = [];
    for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length && p[j][0] - p[i][0] < 0.03; j++) {
      const dentro = Math.min(...p.slice(i + 1, j).map(q => q[1]));
      if (dentro < Math.min(p[i][1], p[j][1]) - 0.1) muescas.push([p[i][0], dentro]);
    }
    prueba(k + ': el contorno no tiene muescas', muescas.length === 0, JSON.stringify(muescas));
    const CLAVES = ['tipo', 'etiqueta', 'sello', 'texto', 'ancho', 'renglones', 'largo', 'palabras', 'rot', 'arco', 'dibujo', 'puntos', 'justo', 'true'];
    const raras = (JSON.stringify((P || {}).marcas || []).match(/[A-Za-z]{3,}/g) || []).filter(w => !CLAVES.includes(w));
    prueba(k + ': en los datos no hay palabras', raras.length === 0, raras.join(', '));
    // De la base a la boca, cada marca cabe en su botella.
    const fuera = (P.marcas || []).filter(m => (m.puntos ? m.puntos.map(q => q[1]) : [].concat(m.y)).some(y => y < 0 || y > 1));
    prueba(k + ': ninguna marca se sale por arriba ni por abajo', fuera.length === 0, JSON.stringify(fuera));
  }
  const A = global.window.BarStockBottleAssign;
  // Los nombres tal como están en el inventario de Crown y en el de Will's & Bill's.
  const casos = [["Brancaia TRE Toscana IGT 2022", "brancaia_tre"], ["Revivalist Garden Gin 1L", "revivalist_garden"], ["Revivalist Garden Gin 750Ml", "revivalist_garden"], ["Carolans Irish Cream", "carolans"], ["Mr Boston Peach Schnapps", "mr_boston_peach"], ["DeKuyper Buttershots Schnapps", "dekuyper_buttershots"], ["Rumple Minze Peppermint Schnapps", "rumple_minze"], ["Planteray", "planteray"], ["Stolichnaya Blueberry Vodka", "stoli_blueberry"], ["Stolichnaya Ohranj Vodka", "stoli_ohranj"], ["Stolichnaya Vanilla Vodka", "stoli_vanil"], ["Bailey's Chocolate Liqueur", "baileys_chocolate"], ["Carlo Rossy Chablins", "carlo_rossi"]];
  for (const [n, k] of casos) prueba('"' + n + '" → ' + k, A && A.byRules({ item: n }).shape === k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
  // Y lo que va en otra botella no se la lleva.
  for (const [n, k] of [["Brancaia Chianti Classico", "brancaia_tre"], ["Revivalist Jalapeno Gin 750mL", "revivalist_garden"], ["Mr Boston Amaretto", "mr_boston_peach"], ["DeKuyper Peachtree Schnapps", "dekuyper_buttershots"], ["Planteray 3 Stars Rum", "planteray"], ["Planteray XO 20th Anniversary", "planteray"], ["Stolichnaya Vodka", "stoli_vanil"], ["Stolishnaya Razberi Vodka", "stoli_ohranj"], ["Bailey's Irish Cream", "baileys_chocolate"], ["Bailey's Chocolate Liqueur", "baileys"]]) prueba('"' + n + '" no va a ' + k, A && A.byRules({ item: n }).shape !== k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
  const bloque = (k) => Math.max(...B.PROFILES[k].marcas.filter(m => m.tipo === 'texto' && m.renglones[0].justo).map(m => m.renglones[0].g));
  prueba('todas llevan su nombre en bloque', NUEVAS.every(k => bloque(k) > 0.012), NUEVAS.map(bloque).join(' '));
  prueba('los fondos medidos empiezan su nivel encima del vidrio', ["planteray"].every(k => B.PROFILES[k].base && B.floorOf(k) > 0.005));
}

// ── Tanda 25 (2026-12-31): nueve de Crown que estan en cero ──
{
  const W = 200, H = 260, PAD = 12;
  const NUEVAS = ["mr_boston_amaretto", "mr_boston_sour_apple", "effen_blood_orange", "pinnacle_salted_caramel", "hiram_walker_amaretto", "kapali", "tribuno_dry", "tribuno_sweet", "castillo"];
  for (const k of NUEVAS) {
    const P = B.PROFILES[k];
    prueba(k + ': su silueta es válida y lleva sus marcas', !!P && B.isValidProfile(P) && Array.isArray(P.marcas) && P.marcas.length >= 8 && B.marcasFor(k, W, H, PAD).length > 0,
      P ? (P.marcas || []).length : 'no existe');
    const p = P ? P.p : [];
    const muescas = [];
    for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length && p[j][0] - p[i][0] < 0.03; j++) {
      const dentro = Math.min(...p.slice(i + 1, j).map(q => q[1]));
      if (dentro < Math.min(p[i][1], p[j][1]) - 0.1) muescas.push([p[i][0], dentro]);
    }
    prueba(k + ': el contorno no tiene muescas', muescas.length === 0, JSON.stringify(muescas));
    const CLAVES = ['tipo', 'etiqueta', 'sello', 'texto', 'ancho', 'renglones', 'largo', 'palabras', 'rot', 'arco', 'dibujo', 'puntos', 'justo', 'true'];
    const raras = (JSON.stringify((P || {}).marcas || []).match(/[A-Za-z]{3,}/g) || []).filter(w => !CLAVES.includes(w));
    prueba(k + ': en los datos no hay palabras', raras.length === 0, raras.join(', '));
    // De la base a la boca, cada marca cabe en su botella.
    const fuera = (P.marcas || []).filter(m => (m.puntos ? m.puntos.map(q => q[1]) : [].concat(m.y)).some(y => y < 0 || y > 1));
    prueba(k + ': ninguna marca se sale por arriba ni por abajo', fuera.length === 0, JSON.stringify(fuera));
  }
  const A = global.window.BarStockBottleAssign;
  // Los nombres tal como están en el inventario de Crown y en el de Will's & Bill's.
  const casos = [["Mr Boston Amaretto", "mr_boston_amaretto"], ["Mr Boston Sour Apple Schnapps", "mr_boston_sour_apple"], ["Effen Blood Orange Vodka", "effen_blood_orange"], ["Pinnacle Salted Caramel Vodka", "pinnacle_salted_caramel"], ["Hiram Walker Amaretto", "hiram_walker_amaretto"], ["H Walker Amaretto", "hiram_walker_amaretto"], ["Kapali Coffee Liqueur", "kapali"], ["Tribuno Dry Vermouth", "tribuno_dry"], ["Tribuno Sweet Vermouth", "tribuno_sweet"], ["Casillo Silver Rum", "castillo"], ["Castillo Silver Rum 1L", "castillo"]];
  for (const [n, k] of casos) prueba('"' + n + '" → ' + k, A && A.byRules({ item: n }).shape === k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
  // Y lo que va en otra botella no se la lleva.
  for (const [n, k] of [["Mr Boston Peach Schnapps", "mr_boston_sour_apple"], ["Mr. Boston Gin", "mr_boston_amaretto"], ["Effen Cucumber Vodka", "effen_blood_orange"], ["Pinnacle Whipped Vodka", "pinnacle_salted_caramel"], ["Hiram Walker Triple Sec", "hiram_walker_amaretto"], ["Johnnie Walker Black", "hiram_walker_amaretto"], ["Tribuno Dry Vermouth", "tribuno_sweet"], ["Castillo Gold Rum", "castillo"], ["Castillo de Molina Cabernet", "castillo"]]) prueba('"' + n + '" no va a ' + k, A && A.byRules({ item: n }).shape !== k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
  const bloque = (k) => Math.max(...B.PROFILES[k].marcas.filter(m => m.tipo === 'texto' && m.renglones[0].justo).map(m => m.renglones[0].g));
  prueba('todas llevan su nombre en bloque', NUEVAS.every(k => bloque(k) > 0.012), NUEVAS.map(bloque).join(' '));
}

// ── Tanda 26 (2026-12-31): los vinos que faltaban y las que van sin foto exacta ──
{
  const W = 200, H = 260, PAD = 12;
  const NUEVAS = ["la_crema_rose", "liberty_creek", "rhiannon", "rutherford_ranch", "clos_du_val", "villa_brici", "northbound_rye", "whatever_vodka"];
  for (const k of NUEVAS) {
    const P = B.PROFILES[k];
    prueba(k + ': su silueta es válida y lleva sus marcas', !!P && B.isValidProfile(P) && Array.isArray(P.marcas) && P.marcas.length >= 8 && B.marcasFor(k, W, H, PAD).length > 0,
      P ? (P.marcas || []).length : 'no existe');
    const p = P ? P.p : [];
    const muescas = [];
    for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length && p[j][0] - p[i][0] < 0.03; j++) {
      const dentro = Math.min(...p.slice(i + 1, j).map(q => q[1]));
      if (dentro < Math.min(p[i][1], p[j][1]) - 0.1) muescas.push([p[i][0], dentro]);
    }
    prueba(k + ': el contorno no tiene muescas', muescas.length === 0, JSON.stringify(muescas));
    const CLAVES = ['tipo', 'etiqueta', 'sello', 'texto', 'ancho', 'renglones', 'largo', 'palabras', 'rot', 'arco', 'dibujo', 'puntos', 'justo', 'true'];
    const raras = (JSON.stringify((P || {}).marcas || []).match(/[A-Za-z]{3,}/g) || []).filter(w => !CLAVES.includes(w));
    prueba(k + ': en los datos no hay palabras', raras.length === 0, raras.join(', '));
    // De la base a la boca, cada marca cabe en su botella.
    const fuera = (P.marcas || []).filter(m => (m.puntos ? m.puntos.map(q => q[1]) : [].concat(m.y)).some(y => y < 0 || y > 1));
    prueba(k + ': ninguna marca se sale por arriba ni por abajo', fuera.length === 0, JSON.stringify(fuera));
  }
  const A = global.window.BarStockBottleAssign;
  // Los nombres tal como están en el inventario de Crown y en el de Will's & Bill's.
  const casos = [["La Crema Monterey Pinot Noir Rose", "la_crema_rose"], ["Liberty Creek Pinot Grigio 1.5L", "liberty_creek"], ["Rhiannon Red Blend", "rhiannon"], ["Rutherford Ranch Merlot", "rutherford_ranch"], ["Cabernet Sauvignon Clos du Val The District", "clos_du_val"], ["Villa Brici Pinot Grigio 1.5L", "villa_brici"], ["Northbound Rye - 1L", "northbound_rye"], ["Whatever Vodka", "whatever_vodka"]];
  for (const [n, k] of casos) prueba('"' + n + '" → ' + k, A && A.byRules({ item: n }).shape === k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
  // Y lo que va en otra botella no se la lleva.
  for (const [n, k] of [["La Crema Pinot Noir", "la_crema_rose"], ["Liberty Creek Cabernet", "liberty_creek"], ["Rutherford Hill Merlot", "rutherford_ranch"], ["Rutherford Ranch Cabernet Sauvignon", "rutherford_ranch"], ["Clos du Val Chardonnay", "clos_du_val"], ["Clos du Bois Merlot", "clos_du_val"], ["Northbound Bourbon", "northbound_rye"], ["Northbound Rye 750ml", "northbound_rye"]]) prueba('"' + n + '" no va a ' + k, A && A.byRules({ item: n }).shape !== k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
  const bloque = (k) => Math.max(...B.PROFILES[k].marcas.filter(m => m.tipo === 'texto' && m.renglones[0].justo).map(m => m.renglones[0].g));
  prueba('todas llevan su nombre en bloque', NUEVAS.every(k => bloque(k) > 0.012), NUEVAS.map(bloque).join(' '));
  prueba('los fondos medidos empiezan su nivel encima del vidrio', ["northbound_rye"].every(k => B.PROFILES[k].base && B.floorOf(k) > 0.005));
}

// ── Tanda 27 (2026-12-31): Windsor, Faber y Crown Russe, rehechas ──
{
  const W = 200, H = 260, PAD = 12;
  const NUEVAS = ["windsor", "faber", "crown_russe"];
  for (const k of NUEVAS) {
    const P = B.PROFILES[k];
    prueba(k + ': su silueta es válida y lleva sus marcas', !!P && B.isValidProfile(P) && Array.isArray(P.marcas) && P.marcas.length >= 8 && B.marcasFor(k, W, H, PAD).length > 0,
      P ? (P.marcas || []).length : 'no existe');
    const p = P ? P.p : [];
    const muescas = [];
    for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length && p[j][0] - p[i][0] < 0.03; j++) {
      const dentro = Math.min(...p.slice(i + 1, j).map(q => q[1]));
      if (dentro < Math.min(p[i][1], p[j][1]) - 0.1) muescas.push([p[i][0], dentro]);
    }
    prueba(k + ': el contorno no tiene muescas', muescas.length === 0, JSON.stringify(muescas));
    const CLAVES = ['tipo', 'etiqueta', 'sello', 'texto', 'ancho', 'renglones', 'largo', 'palabras', 'rot', 'arco', 'dibujo', 'puntos', 'justo', 'true'];
    const raras = (JSON.stringify((P || {}).marcas || []).match(/[A-Za-z]{3,}/g) || []).filter(w => !CLAVES.includes(w));
    prueba(k + ': en los datos no hay palabras', raras.length === 0, raras.join(', '));
    // De la base a la boca, cada marca cabe en su botella.
    const fuera = (P.marcas || []).filter(m => (m.puntos ? m.puntos.map(q => q[1]) : [].concat(m.y)).some(y => y < 0 || y > 1));
    prueba(k + ': ninguna marca se sale por arriba ni por abajo', fuera.length === 0, JSON.stringify(fuera));
  }
  const A = global.window.BarStockBottleAssign;
  // Los nombres tal como están en el inventario de Crown y en el de Will's & Bill's.
  const casos = [["Windsor Canadian Whiskey", "windsor"], ["Faber Blue Curacao Flavored Vodka", "faber"], ["Crown Russe Vodka", "crown_russe"]];
  for (const [n, k] of casos) prueba('"' + n + '" → ' + k, A && A.byRules({ item: n }).shape === k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
  // Y lo que va en otra botella no se la lleva.
  for (const [n, k] of [["Windsor Blue Whisky", "windsor"], ["Faber Vodka", "faber"], ["Crown Royal", "crown_russe"], ["Crown Russe Gin", "crown_russe"]]) prueba('"' + n + '" no va a ' + k, A && A.byRules({ item: n }).shape !== k, A ? A.byRules({ item: n }).shape : 'sin bottle-assign');
  const bloque = (k) => Math.max(...B.PROFILES[k].marcas.filter(m => m.tipo === 'texto' && m.renglones[0].justo).map(m => m.renglones[0].g));
  // El vidrio liso no lleva ondas: entre el pie y el hombro el radio no sube y baja.
  for (const k of [...NUEVAS, "goslings", "martini_rosso", "martini_dry", "saint_cosme", "canadian_club", "stoli_blueberry", "dekuyper_buttershots", "pinnacle_salted_caramel", "mr_boston_sour_apple", "mr_boston_amaretto", "tribuno_dry"]) {
    const p = B.PROFILES[k].p, ondas = [];
    for (let i = 1; i < p.length - 1; i++) if (p[i][0] > 0.13 && p[i][0] < 0.55 && (p[i][1] - p[i - 1][1]) * (p[i + 1][1] - p[i][1]) < 0) ondas.push(p[i][0]);
    prueba(k + ': el cuerpo es liso, sin ondas', ondas.length === 0, ondas.join(', '));
  }
  prueba('todas llevan su nombre en bloque', NUEVAS.every(k => bloque(k) > 0.012), NUEVAS.map(bloque).join(' '));
}

// ── Las de las primeras tandas, rehechas con el detalle de hoy ─────────────
// Axel (2026-12-31): "revisar las botellas de las primeras tandas… no son tan
// detalladas como las de las tandas recientes". Cada una sale otra vez de una
// foto: 40 elementos o más, la tapa y el cuello también, y el contorno liso.
{
  const REHECHAS = ['whitehaven', 'titos', 'kentucky_tavern', 'william_hill', 'smirnoff_21', 'smirnoff_vanilla', 'jasci', 'carlo_rossi', 'bulleit', 'grey_goose', 'daou', 'browne', 'jlohr', 'ketel_one', 'elijah_craig', 'makers_mark', 'hendricks', 'woodford', 'bombay', 'knob_creek', 'meiomi', 'casa_noble', 'lunazul', 'baileys', 'aperol', 'empress', 'captain_morgan', 'jameson', 'buffalo_trace', 'tanqueray', 'dads_hat', 'belvedere', 'basil_hayden', 'casamigos', 'pimms', 'st_elder', 'mozart', 'jack_daniels', 'ej_vs', 'belle_glos', 'crown_royal', 'red_label', 'patron', 'cointreau', 'kahlua', 'bluecoat', 'disaronno', 'lillet', 'campari', 'angels_envy', 'rumchata', 'bacardi', 'absolut', 'malibu', 'courvoisier', 'michters', 'tullamore', 'stateside', 'st_germain', 'nikka_coffey', 'smith_hook', 'black_label', 'gold_label', 'caravella', 'beefeater', 'don_julio', 't1800', 'seagrams7', 'seagrams_vo', 'toki', 'milagro', 'southern_comfort', 'nikka_pure', 'blantons', 'chambord', 'glenlivet', 'jose_cuervo', 'don_julio_anejo', 'skrewball', 'macallan', 'balvenie', 'glenfiddich', 'tamdhu', 'frangelico', 'jim_beam', 'v360', 'glengoyne', 'botanist', 'dewars', 'high_west', 'blade_and_bow', 'whistlepig', 'romana', 'don_julio_blanco', 'grand_marnier', 'jager', 'drambuie', 'monkey_shoulder', 'revivalist', 'fireball', 'ej_vsop', 'boulard', 'clase_azul_plata', 'clase_azul'];
  for (const k of REHECHAS) {
    const P = B.PROFILES[k], M = (P || {}).marcas || [], top = (m) => m.puntos ? Math.max(...m.puntos.map(q => q[1])) : Array.isArray(m.y) ? m.y[1] : m.y;
    prueba(k + ': válida y con su detalle (40 elementos o más, dos o más en el cuello)', !!P && B.isValidProfile(P) && M.length >= 40 && M.filter(m => top(m) > 0.8).length >= 2, M.length);
    // En el cuerpo (de .05 a .45) el vidrio liso no sube y baja.
    const c = Array.from({ length: 81 }, (_, i) => B.radiusAt(k, 0.05 + i * 0.005)); let vueltas = 0, d = 0;
    for (let i = 1; i < c.length; i++) { const q = c[i] - c[i - 1]; if (Math.abs(q) > 0.0015) { if (d && Math.sign(q) !== d) vueltas++; d = Math.sign(q); } }
    // Mozart tiene tres de verdad: el labio del pie, la cintura y la bola. Patrón,
    // cuatro: su vidrio va ondulado a mano, y así era ya el de antes. Stateside,
    // la canal de su letrero en relieve.
    prueba(k + ': el cuerpo no tiene ondas', vueltas <= ({ mozart: 3, patron: 4, stateside: 3 }[k] || 2), vueltas);
  }
  const A = global.window.BarStockBottleAssign;
  for (const [n, k] of [['Johnnie Walker Black Scotch', 'black_label'], ['Johnnie Walker Gold Label Reserve Blended Scotch', 'gold_label'], ['Johnnie Walker Red Label Blended Scotch', 'red_label'], ['Smirnoff Vanilla Vodka', 'smirnoff_vanilla'], ['Smirnoff Orange Vodka', 'smirnoff'], ['Smirnoff No. 21 Vodka', 'smirnoff_21']]) prueba('"' + n + '" → ' + k, A.byRules({ item: n }).shape === k, A.byRules({ item: n }).shape);
  // Y lo que lleva otra etiqueta no se las queda.
  for (const n of ['Johnnie Walker Double Black', 'Johnnie Walker Blue Label', 'Evan Williams Black Label']) prueba('"' + n + '" no va a Red, Black ni Gold', !['red_label', 'black_label', 'gold_label'].includes(A.byRules({ item: n }).shape), A.byRules({ item: n }).shape);
}

// ── Los dibujos, escritos cortos ───────────────────────────────────────────
// Con 111 siluetas rehechas el archivo iba a triplicarse. `raya('…')` y
// `dibujo('…')` guardan lo que cambia de un punto al otro (tools/marcas/
// compacta.js) y se abren a los mismos números que escritos largos.
{
  const src = leer('src/bottle-profiles.js'), { corto, abre } = require('./marcas/compacta.js');
  const ini = src.indexOf('  const abre = '), fin = src.indexOf('  const PROFILES = {');
  const app = new Function(src.slice(ini, fin) + 'return { raya, dibujo };')();
  const usos = [...src.matchAll(/^ {8}(raya|dibujo)\('([-\d ]+)'\),?$/gm)];
  prueba('hay dibujos cortos (6000 o más)', usos.length >= 6000, usos.length);
  prueba('la app los abre igual que la herramienta', usos.every(([, f, t]) => JSON.stringify(app[f](t)) === JSON.stringify({ tipo: 'dibujo', puntos: abre(t, f === 'raya') })));
  prueba('ninguno que quepa corto se quedó largo', [...src.matchAll(/^ {8}\{ ?tipo: 'dibujo', puntos: (\[\[[-\d., [\]]*\]\]) ?\}/gm)].every(([, a]) => !corto(JSON.parse(a))));
  for (const p of [[[-0.6, 0.2], [0.6, 0.2], [0.6, 0.45], [-0.6, 0.45]], [[-1.15, 0.8], [0, 0.79], [1.15, 0.8], [1.15, 0.7988], [0, 0.7888], [-1.15, 0.7988]]]) {
    const [, f, t] = corto(p).match(/^(\w+)\('(.*)'\)$/);
    prueba(f + ': ida y vuelta, los mismos puntos', JSON.stringify(app[f](t).puntos) === JSON.stringify(p), JSON.stringify(app[f](t).puntos));
  }
  prueba('una raya guarda sólo la ida', corto([[-1.15, 0.8], [0, 0.79], [1.15, 0.8], [1.15, 0.7988], [0, 0.7888], [-1.15, 0.7988]]) === "raya('-1150 8000 1150-100 1150 100')");
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
