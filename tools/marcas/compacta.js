// Los `dibujo` de src/bottle-profiles.js, escritos cortos.
//
// Un dibujo es una lista de puntos [x, y]; escrita entera, las 111 siluetas
// rehechas llevarían el archivo a 5 MB. Escrito corto pesa la mitad y da LOS
// MISMOS números: cada punto es lo que cambia desde el anterior, en milésimas
// de x y diezmilésimas de y, y una raya (que va y vuelve) guarda sólo la ida.
// Al cargar, `raya('…')` y `dibujo('…')` (arriba de PROFILES) lo vuelven a
// poner como { tipo: 'dibujo', puntos: [[x, y], …] }: quien pinta no se entera.
//
//   node tools/marcas/compacta.js        pasa a corto lo que esté escrito largo
//
// escribe.js ya escribe corto. Lo que no da exacto se queda largo.
const fs = require('fs'), path = require('path');
const r = (v) => +v.toFixed(4), X = (v) => Math.round(v * 1e3), Y = (v) => Math.round(v * 1e4);
const texto = (q) => { let a = 0, b = 0; return q.map(([x, y]) => { const c = X(x) - a, d = Y(y) - b; a += c; b += d; return (c < 0 ? '' : ' ') + c + (d < 0 ? '' : ' ') + d; }).join('').trim(); };
// El espejo de lo que hace la app (tools/test-silueta-marcas.js mira que sean iguales).
const abre = (t, ida) => {
  const n = t.match(/-?\d+/g), q = []; let x = 0, y = 0;
  for (let i = 0; i < n.length; i += 2) { x += +n[i]; y += +n[i + 1]; q.push([x / 1e3, y / 1e4]); }
  if (ida) for (let i = q.length - 1; i >= 0; i--) q.push([q[i][0], (Y(q[i][1]) - 12) / 1e4]);
  return q;
};
const corto = (p) => {
  const k = p.length / 2;
  const ida = Number.isInteger(k) && k >= 2 && p.slice(0, k).every(([x, y], i) => { const [u, v] = p[2 * k - 1 - i]; return u === x && r(y - .0012) === v; });
  const t = texto(ida ? p.slice(0, k) : p);
  return JSON.stringify(abre(t, ida)) === JSON.stringify(p) ? (ida ? 'raya' : 'dibujo') + "('" + t + "')" : null;
};
module.exports = { corto, abre };
if (require.main === module) {
  const F = path.resolve(process.env.RAIZ || path.join(__dirname, '../..'), 'src/bottle-profiles.js'), s = fs.readFileSync(F, 'utf8');
  let si = 0, no = 0;
  const t = s.replace(/\{ ?tipo: 'dibujo', puntos: (\[\[[-\d., [\]]*\]\]) ?\}/g, (m, a) => { const c = corto(JSON.parse(a)); if (c) si++; else no++; return c || m; });
  fs.writeFileSync(F, t); console.log(si + ' a corto, ' + no + ' se quedan largos; ' + Math.round(s.length / 1024) + ' KB → ' + Math.round(t.length / 1024) + ' KB');
}
