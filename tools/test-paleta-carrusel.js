#!/usr/bin/env node
/*
 * ── La paleta del carrusel ───────────────────────────────────────────
 *
 * El fallo que esto vino a arreglar no era estético: la tarjeta del
 * ciclo y la de MarginEdge usaban las DOS `tono: 'teal'`. No es que se
 * parecieran — eran el mismo color, y al deslizar de una a otra no
 * cambiaba nada en pantalla. Igual pasaba con el paso "Load the count"
 * del ciclo, que iba en azul, la familia de las órdenes.
 *
 * ── La regla ────────────────────────────────────────────────────────
 *
 * Un tono por FAMILIA de tarjeta, y el tono significa algo:
 *
 *     verde    bienvenida
 *     teal     ciclo
 *     violet   MarginEdge
 *     blue     órdenes
 *     red      se está acabando
 *     amber    necesita que la mires      (estado, no tarjeta)
 *     calm     no hay nada que hacer      (estado, no tarjeta)
 *
 * Amber y calm son transversales a propósito: cualquier tarjeta puede
 * ponerse ámbar si pide atención. Por eso esta prueba NO exige que
 * cada tono se use una sola vez; exige que cada FAMILIA tenga el suyo.
 *
 * Y vigila el degradado, que es lo otro que se deshace solo:
 *
 *   1. Tres paradas. Con dos es una rampa constante y sobre un color
 *      oscuro no se lee como transición, se lee como color plano
 *      sucio.
 *   2. Los siete arrancan del nivel 500 de su familia. El primer
 *      intento mezclaba 500 y 600, y el recorrido solo se veía en dos
 *      de siete porque los 600 ya salen oscuros.
 *   3. El encabezado en blanco. Los tintes pálidos se lavan sobre la
 *      esquina viva.
 *
 *   node tools/test-paleta-carrusel.js
 */

const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const cssCrudo = leer('styles/mobile-app.css').replace(/\/\*[\s\S]*?\*\//g, '');
// Desde el 2026-11-25 cada tono vive en una variable de :root (--hero-*),
// la misma que usa el Home del escritorio. Las reglas dicen
// `var(--hero-red)`: se sustituye por su valor para medir el degradado de
// verdad, el que se pinta. Una variable que no existe se queda como está
// y la regla sale sin paradas: la prueba falla, como debe.
const defs = {};
for (const m of cssCrudo.matchAll(/--(hero-[a-z]+(?:-borde)?):\s*([^;]+);/g)) defs[m[1]] = m[2].trim();
const css = cssCrudo.replace(/var\(--(hero-[a-z]+(?:-borde)?)\)/g, (x, k) => defs[k] || x);
const js = leer('src/mobile-home.js');
const jsLimpio = js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

const TONOS = ['verde', 'teal', 'violet', 'blue', 'red', 'amber', 'calm'];

grupo('cada tono existe y lleva su degradado');
{
  for (const t of TONOS) {
    const m = new RegExp('\\.m-hero-' + t + '\\s*\\{([^}]*)\\}').exec(css);
    if (!m) { prueba(t, false, 'no existe la regla'); continue; }
    const r = m[1];

    const paradas = (r.match(/rgba\([^)]*\)\s+\d+%/g) || []).length;
    prueba(t + ' · tres paradas', paradas === 3, paradas + ' paradas');
  }
}

grupo('todos arrancan con el mismo brío');
{
  // Lo que hace visible la transición es el RECORRIDO de luminosidad.
  // Si un tono arranca oscuro, no tiene de dónde caer. Se mide la
  // luminosidad del primer color de cada degradado: tienen que estar
  // todos en la misma banda, o unos se verán degradados y otros no.
  const luz = [];
  for (const t of TONOS) {
    const m = new RegExp('\\.m-hero-' + t + '\\s*\\{([^}]*)\\}').exec(css);
    const c = /rgba\((\d+),(\d+),(\d+)/.exec(m ? m[1] : '');
    if (!c) { prueba(t + ' · color de salida', false); continue; }
    // luminancia percibida, la fórmula de siempre
    const L = Math.round(.299 * +c[1] + .587 * +c[2] + .114 * +c[3]);
    luz.push([t, L]);
  }
  const vals = luz.map(x => x[1]);
  const min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
  // calm es gris a propósito y queda por debajo; se le perdona. Y el
  // rojo, desde el 2026-11-22: Axel eligió el de la lámina de los fondos
  // ("el tono rojo está espectacular"), un carmesí más profundo
  // (#be123c, luminancia 74) que arranca más oscuro que los demás. Se
  // comprueba aparte, abajo.
  const sinCalm = luz.filter(x => x[0] !== 'calm' && x[0] !== 'red').map(x => x[1]);
  const dMin = Math.min.apply(null, sinCalm), dMax = Math.max.apply(null, sinCalm);
  prueba('ninguno sale demasiado oscuro', dMin >= 90,
    luz.map(x => x[0] + ':' + x[1]).join(' '));
  prueba('ni la diferencia entre ellos es abismal', dMax - dMin <= 90,
    'de ' + dMin + ' a ' + dMax);

  // Y todos tienen que CAER a casi negro, o no hay transición.
  for (const t of TONOS) {
    const m = new RegExp('\\.m-hero-' + t + '\\s*\\{([^}]*)\\}').exec(css);
    // SOLO lo de dentro del linear-gradient. La regla termina con el
    // color del `border`, que es claro a propósito, y cogiendo el
    // último rgba() de todo el bloque se medía el borde en vez de la
    // última parada.
    const grad = /linear-gradient\(([^;]*)\)/.exec(m ? m[1] : '');
    const todas = (grad ? grad[1] : '').match(/rgba\((\d+),(\d+),(\d+)/g) || [];
    const ult = /rgba\((\d+),(\d+),(\d+)/.exec(todas[todas.length - 1] || '');
    const L = ult ? Math.round(.299 * +ult[1] + .587 * +ult[2] + .114 * +ult[3]) : 999;
    prueba(t + ' · cae a casi negro', L <= 30, 'luminancia ' + L);
  }
}

grupo('el rojo de Running out es el de la lámina (Axel, 2026-11-22)');
{
  // "Me encantó el tono rojo degradado que pusiste para Running out first
  // […] tal vez un poquito más oscuro en el lado derecho". El de la
  // lámina: de #be123c a #7f1d1d, opaco; a la derecha, más oscuro que
  // #7f1d1d.
  const m = /\.m-hero-red\s*\{([^}]*)\}/.exec(css);
  const grad = /linear-gradient\(([^;]*)\)/.exec(m ? m[1] : '');
  const todas = ((grad ? grad[1] : '').match(/rgba\((\d+),(\d+),(\d+),\s*([\d.]+)\)/g) || []).map(x => x.match(/[\d.]+/g).map(Number));
  const L = (c) => .299 * c[0] + .587 * c[1] + .114 * c[2];
  prueba('arranca en el carmesí de la lámina (#be123c), opaco', !!todas[0] && todas[0][0] === 190 && todas[0][1] === 18 && todas[0][2] === 60 && todas[0][3] === 1,
    JSON.stringify(todas[0]));
  const ult = todas[todas.length - 1];
  prueba('y a la derecha, más oscuro que el #7f1d1d de la lámina', !!ult && L(ult) < L([127, 29, 29]) && ult[3] === 1, JSON.stringify(ult));
}

grupo('el encabezado se lee sobre la esquina viva');
{
  // Los tintes pálidos de cada familia (#fde68a sobre ámbar) se lavan
  // ahora que la esquina de arriba es mucho más viva.
  prueba('va en blanco',
    /\.m-hero-amber \.m-hero-k[\s\S]{0,400}?color:\s*rgba\(255,255,255/.test(css) ||
    /\.m-hero-k\s*\{\s*color:\s*rgba\(255,255,255/.test(css));

  for (const t of ['amber', 'red', 'teal', 'violet']) {
    const re = new RegExp('\\.m-hero-' + t + ' \\.m-hero-k\\s*\\{\\s*color:\\s*#');
    prueba('nadie dejó un tinte pálido en ' + t, !re.test(css));
  }
}

grupo('cada familia tiene su tono, y no lo comparte');
{
  // Se lee el tono que emite cada constructor, no el CSS.
  // La bienvenida (verde) y MarginEdge (violeta) salieron del carrusel
  // con el rediseño del Home (2026-11-12).
  const dueno = {
    // El rótulo se calcula —un ciclo sin contar dice los días que
    // lleva abierto— así que no puede ir pegado al tono en la misma
    // línea. Lo que importa es que el teal siga siendo del ciclo.
    ciclo:      /tono:\s*'teal',[\s\S]{0,400}?'Cycle open/,
    ordenes:    /tono:\s*'blue',\s*\n?\s*k:\s*'Orders waiting'|tono:\s*'blue',$/m,
    pronto:     /tono:\s*'red'/
  };
  for (const [q, re] of Object.entries(dueno)) {
    prueba(q + ' tiene tono propio', re.test(jsLimpio));
  }

  // El fallo original era el ciclo en teal Y MarginEdge en teal a la
  // vez. La tarjeta de MarginEdge salió del carrusel (2026-11-12): vive
  // en la cifra "Spent this cycle" y su hoja.
  prueba('MarginEdge ya no es una tarjeta del carrusel', !/function tarjetaFacturas/.test(jsLimpio));

  // Y el paso "Load the count" en azul, que es la familia de órdenes.
  prueba('ningún paso del ciclo se va al azul',
    !/tono:\s*'blue', k: 'Cycle/.test(jsLimpio));
}

grupo('mientras sincroniza, se ve');
{
  // El degradado que se movía en la tarjeta de MarginEdge se fue con
  // ella. Lo que queda es el giro de "Sync now" en la hoja de Spent this
  // cycle, con las mismas dos reglas.
  const js2 = jsLimpio;
  prueba('el botón gira mientras busca', /\.m-cfh-sync\.girando \.ti\s*\{[^}]*animation:\s*mSyncGira/.test(css));
  prueba('y se para en TODAS las salidas',
    /const parar = \(\) => \{[\s\S]{0,160}classList\.remove\('girando'\)/.test(js2));

  // Mil milisegundos: un sync rápido es un parpadeo, el botón parece que
  // no hizo nada y se vuelve a pulsar.
  const min = Number((/MINIMO_MS\s*=\s*(\d+)/.exec(js2) || [])[1] || 0);
  prueba('tiene un mínimo en pantalla', min >= 900, min + 'ms');
  prueba('pero no hace esperar de más', min <= 1600, min + 'ms');

  prueba('respeta prefers-reduced-motion',
    /prefers-reduced-motion[\s\S]{0,120}\.m-cfh-sync\.girando \.ti[\s\S]{0,40}animation:\s*none/.test(css));
}

grupo('lo de abajo del Home habla el mismo idioma');
{
  // Mismo degradado de tres paradas que el carrusel. Lo que cambia es
  // qué dice el color, no cómo está hecho.
  //
  // `.m-stat` NO está en la lista a propósito: ver más abajo.
  // Desde 2026-11-12 Top movers y Took off / Went quiet son la tarjeta
  // de Toast Sales (.m-ts): las tres secciones del Home con el mismo
  // molde, que lleva su propio degradado.
  const ts = /\n\s*\.m-ts\s*\{([^}]*)\}/.exec(css);
  prueba('las secciones usan la tarjeta de Toast Sales, con degradado', !!ts && /linear-gradient/.test(ts[1]));

  // ── Las dos cifras se quedan FUERA del sistema ────────────────────
  //
  // Se probaron dos veces dentro: primero con el pizarra del carrusel
  // y luego con una versión apagada de ese pizarra. Las dos veces el
  // recuadro pesaba más que el número que contiene, que es al revés
  // de lo que tiene que hacer una tarjeta de cifra.
  //
  // No son tarjetas: son dos números. El degradado es para lo que
  // arriba se mira y se toca.
  // Desde 2026-11-12 son tres (.m-cf-c, "On the shelf", "Sold
  // yesterday", "Spent this cycle"), con la misma regla.
  const stat = /\.m-cf-c\s*\{([^}]*)\}/.exec(css);
  // Desde el 2026-11-18 el panel liso es Tinta (Axel: "pongámosle tinta
  // a las 3 tarjetas"), el estándar de las tarjetas: sigue fuera de la
  // paleta del carrusel y sin degradado; sólo cambia el blanco al 9 %
  // por la tinta.
  prueba('las cifras van en un panel liso (Tinta), fuera de la paleta del carrusel',
    !!stat && /background:\s*var\(--tinta\)/.test(stat[1]),
    (stat && stat[1] || '').trim().slice(0, 70));
  prueba('sin degradado', !!stat && !/linear-gradient/.test(stat[1]));
  // El gris de antes (#c3d2e2) se fue el 2026-12-02: el rótulo pasó a
  // la letra de póster de los títulos, en blanco (Axel, sobre lámina).
  prueba('y su rótulo, blanco y en la letra de los títulos',
    /\.m-cf-k\s*\{[^}]*color:\s*#fff[^}]*\}/.test(css) && /\.m-cf-k\s*\{[^}]*var\(--m-poster\)/.test(css));

  // Took off y Went quiet conservan color porque ahí el color ES el
  // dato: sube o baja. Ya no en el fondo de dos columnas sino en el
  // texto de cada fila ("was X" y su flecha).
  prueba('lo que sube, verde', /\.m-hb-r \.v small\.up\s*\{[^}]*#86efac/.test(css));
  prueba('lo que baja, rojo', /\.m-hb-r \.v small\.dn\s*\{[^}]*#fca5a5/.test(css));
}

grupo('los botones saltan sobre el fondo oscuro');
{
  // Al nivel 400 de su familia: el 500 es el del relleno y se
  // confundiría con su propia tarjeta.
  for (const t of TONOS.filter(x => x !== 'calm')) {
    // \s+ y no un espacio: los selectores están alineados en columna
    // y llevan dos o tres espacios entre las clases.
    const re = new RegExp('body\\.m-shell\\s+\\.m-hero-' + t + '\\s+\\.m-hero-b\\s*\\{[^}]*background:\\s*#');
    prueba(t + ' tiene botón propio', re.test(css));
  }
}

console.log('\n' + (mal ? mal + ' fallos' : 'todo bien') +
  '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
