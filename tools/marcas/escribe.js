// Escribe un lote de siluetas en src/bottle-profiles.js, entre sus dos
// señales (// <tandaN> … // </tandaN>): se corre las veces que haga falta,
// cada vez reemplaza lo suyo y nada más. Las medidas se dan en la foto y él
// las pasa a las unidades del archivo.
//
// Uso: node tools/marcas/escribe.js <carpeta> <n.º de tanda>
// <carpeta>/perfiles.json sale de contorno.py. <carpeta>/marcas.js:
//   module.exports = { clave: { name: 'Nombre de la botella',
//     vidrio: 'otra_clave',        // opcional: el mismo vidrio, copiado literal
//     base: [centro, orilla],     // si el fondo es de vidrio grueso (más del
//                                  // 3 % del alto): dónde empieza el licor en el
//                                  // eje y en la pared, medido en la foto
//     hueco: alto,                // o si el fondo sube hacia adentro con licor
//                                  // alrededor (nunca junto con base)
//     notas: ['de qué foto sale', 'cómo salió yFull'],
//     marcas(m) { … } } }
// Alturas: de 0 (la base) a 1 (la boca), leídas en rejilla.py. Las x, del eje
// (0) al canto de la parte más ancha (±1), también las de los textos.
//   m.c('qué es lo que sigue')                 un comentario
//   m.t(yIzq, yDer, x0, x1, grueso, palabras, {justo, sag})
//       UN renglón: la altura del centro de sus letras en cada punta (así
//       sale su inclinación), de dónde a dónde va, el alto de las mayúsculas
//       y cuántas letras tiene cada palabra. justo: una letra o un número
//       sueltos, con su ancho exacto. sag: la altura del centro menos la de
//       las puntas (negativo, en sonrisa; positivo, en arco hacia arriba).
//   m.lado(x, y0, y1, grueso, palabras, {rot})
//       un renglón que se lee de lado: de qué altura a qué altura va, y el
//       ancho de sus letras en x. rot: 90 de entrada.
//   m.d([[x, y], …])                            un dibujo o una etiqueta, por su contorno
//   m.raya([[x, y], …])                         una raya fina impresa
//   m.banda(yAbajo, yArriba)                    lo que da la vuelta entera (tapa, cápsula)
//   m.s(x, y, radio)                            un círculo (radio en alturas)
//   m.elip(x, y, rx, ry, puntos)                un óvalo, como m.d
//   m.trazo([x, y], [x, y], grueso)             un trazo grueso en cualquier dirección
//   for (const p of m.calco('aguila')) m.d(p)   lo que calcar-tono.py dejó en
//       <carpeta>/aguila.txt, el dibujo más grande primero
const fs = require('fs'), path = require('path'), { corto } = require('./compacta.js');
const [dir, n] = process.argv.slice(2); const D = path.resolve(dir), RAIZ = path.resolve(process.env.RAIZ || path.join(__dirname, '../..'));
const SRC = RAIZ + '/src/bottle-profiles.js', AB = `    // <tanda${n}>\n`, CI = `    // </tanda${n}>\n`;
let s = fs.readFileSync(SRC, 'utf8'); const i0 = s.indexOf(AB), i1 = s.indexOf(CI);
if (i0 >= 0) s = s.slice(0, i0) + s.slice(i1 + CI.length);
global.window = {}; new Function(s)(); const B = window.BarStockBottleProfiles;
const P = JSON.parse(fs.readFileSync(D + '/perfiles.json')), M = require(D + '/marcas.js');
const r = (v, d = 4) => +v.toFixed(d);
const fmt = (o) => '{' + Object.entries(o).map(([k, v]) => k + ': ' + (typeof v === 'string' ? `'${v}'` : Array.isArray(v) ? '[' + v.map(q => Array.isArray(q) ? '[' + q.join(', ') + ']' : (typeof q === 'object' ? fmt(q) : q)).join(', ') + ']' : v)).join(', ') + '}';
const lapiz = (pr) => {
  const out = [], R = (y) => B.radiusAt(pr, y), pon = (o) => out.push('        ' + (o.tipo === 'dibujo' && corto(o.puntos) || fmt(o)) + ',');
  const m = { out, r, pon, c: (t) => out.push('        // ' + t),
    t(yi, yd, xa, xb, g, palabras, o = {}) {
      const y = (yi + yd) / 2, ra = R(y), rot = r(Math.atan((yd - yi) * pr.asp * 2 / (xb - xa)) * 180 / Math.PI, 1), x = r((xa + xb) / 2 / ra, 3);
      const q = { tipo: 'texto', y: [r(y - g / 2), r(y + g / 2)], ancho: r(Math.hypot(xb - xa, (yd - yi) * pr.asp * 2) / 2 / ra, 3) };
      if (Math.abs(x) > .004) q.x = x; if (Math.abs(rot) >= .5) q.rot = rot; if (o.sag) q.arco = r(o.sag * pr.asp * 2 / (xb - xa), 3);
      const ren = { g: r(g), largo: 1 }; if (o.justo) ren.justo = true; ren.palabras = palabras; q.renglones = [ren]; pon(q);
    },
    d: (puntos) => pon({ tipo: 'dibujo', puntos }),
    raya: (p) => m.d([...p, ...p.slice().reverse().map(([x, y]) => [x, r(y - .0012)])]),
    banda: (a, b) => m.d([[-1.15, b], [1.15, b], [1.15, a], [-1.15, a]]),
    s: (x, y, radio) => pon({ tipo: 'sello', y, x: r(x / R(y), 3), r: radio, renglones: [] }),
    lado(x, y0, y1, grueso, palabras, o = {}) {
      const c = (y0 + y1) / 2, ra = R(c), g = r(grueso / pr.asp / 2);
      pon({ tipo: 'texto', y: [r(c - g / 2), r(c + g / 2)], ancho: r((y1 - y0) * pr.asp / ra, 3), x: r(x / ra, 3), rot: o.rot || 90, renglones: [{ g, largo: 1, palabras }] });
    },
    elip: (x, y, a, b, n = 14) => m.d(Array.from({ length: n }, (_, i) => [r(x + a * Math.cos(i * 2 * Math.PI / n), 3), r(y + b * Math.sin(i * 2 * Math.PI / n))])),
    trazo([x0, y0], [x1, y1], w) {
      const a = 2 * pr.asp, dx = x1 - x0, dy = (y1 - y0) * a, l = Math.hypot(dx, dy), nx = -dy / l * w / 2, ny = dx / l * w / 2 / a;
      m.d([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]].map(q => [r(q[0], 3), r(q[1])]));
    },
    calco: (f) => fs.readFileSync(`${D}/${f}.txt`, 'utf8').split('\n').filter(q => q.startsWith('[[')).map(q => JSON.parse(q)) };
  return m;
};
const hoy = new Date().toISOString().slice(0, 10); let txt = '';
for (const [k, e] of Object.entries(M)) {
  const p = P[e.vidrio || k]; if (!p) throw new Error('sin contorno: ' + (e.vidrio || k));
  const m = lapiz({ ...p, pourable: true }); e.marcas(m);
  txt += `    ${k}: {\n      name: ${JSON.stringify(e.name)}, asp: ${p.asp}, yFull: ${p.yFull}, ${e.base ? `base: [${e.base.join(', ')}], ` : ''}${e.hueco ? `hueco: ${e.hueco}, ` : ''}pourable: true,\n${e.notas.map(l => '      // ' + l).join('\n')}\n      p: [${p.p.map(q => '[' + q.map(v => r(v)).join(',') + ']').join(', ')}],\n      // Las marcas (tanda ${n}, ${hoy}), medidas en la misma foto.\n      marcas: [\n${m.out.join('\n').replace(/,$/, '')}\n      ],\n    },\n`;
}
const prev = `    // </tanda${n - 1}>\n`, en = i0 >= 0 ? i0 : s.indexOf(prev) + prev.length;
if (i0 < 0 && s.indexOf(prev) < 0) throw new Error('no encuentro ' + prev.trim());
fs.writeFileSync(SRC, s.slice(0, en) + AB + txt + CI + s.slice(en)); console.log('escritas', Object.keys(M).join(', '));
