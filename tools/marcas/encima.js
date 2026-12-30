// Pone el dibujo de las marcas ENCIMA de la foto, a la misma escala y con
// la base alineada, para medir en vez de mirar. La silueta y la foto
// tienen la misma proporción, así que una altura o un ángulo en la foto
// es el mismo en el dibujo. Dos rondas a ojo salieron mal (Red Label a
// 32° cuando eran 19°): por eso esto existe.
//
// Uso: node tools/marcas/encima.js <carpeta> clave [clave…]
// <carpeta>/cajas.json: { clave: { f: ruta de la foto, top, bot, l, r, w, h } }
// (la caja de la botella dentro de la foto, en píxeles). Escribe
// <carpeta>/enc-<clave>.png: etiquetas en verde, texto en rosa.
// ALTO=1400 delante la saca al doble, para ver las letras chicas (trazos.py
// necesita la de 700, la de entrada). Dibuja con cairosvg: no hace falta navegador.
// Las fotos NO van al repo (es público): viven fuera de él.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const D = path.resolve(process.argv[2]), RAIZ = path.resolve(process.env.RAIZ || path.join(__dirname, '../..'));
global.window = {};
new Function(fs.readFileSync(path.join(RAIZ, 'src/bottle-profiles.js'), 'utf8'))();
const B = window.BarStockBottleProfiles;
const info = JSON.parse(fs.readFileSync(path.join(D, 'cajas.json'), 'utf8'));
for (const k of process.argv.slice(3)) {
  const c = info[k], H = +(process.env.ALTO || 700), W = Math.round(H / B.PROFILES[k].asp) + 40;
  const bx = B.boxFor(k, W, H, 0), esc = bx.usable / (c.bot - c.top);
  const img = `data:image/${/\.jpe?g$/i.test(c.f) ? 'jpeg' : 'png'};base64,` + fs.readFileSync(path.resolve(c.f)).toString('base64');
  const f = path.join(D, 'enc-' + k);
  fs.writeFileSync(f + '.svg', `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<style>.cp-marca{fill:none;stroke:#0f0;stroke-width:${H / 560}}.cp-barra{fill:#f0f;fill-opacity:.5}.cp-barra-arco{fill:none;stroke:#f0f;stroke-opacity:.5;stroke-linecap:round}</style>
<image xlink:href="${img}" x="${bx.cx - (c.l + c.r) / 2 * esc}" y="${bx.base - c.bot * esc}" width="${c.w * esc}" height="${c.h * esc}"/>
<path d="${B.pathFor(k, W, H, 0)}" fill="none" stroke="#00f" stroke-width="${H / 930}"/><path d="${B.baseFor(k, W, H, 0)}" fill="none" stroke="#f50" stroke-width="${H / 700}"/>${B.marcasFor(k, W, H, 0)}</svg>`);
  execFileSync('python3', ['-c', 'import cairosvg,sys;cairosvg.svg2png(url=sys.argv[1],write_to=sys.argv[2])', f + '.svg', f + '.png']);
  fs.unlinkSync(f + '.svg'); console.log('enc-' + k + '.png');
}
