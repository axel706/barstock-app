#!/usr/bin/env node
/*
 * ── El correo del código de alta (lib/alta-email.js) ─────────────────
 *
 * Axel, 2026-11-17, sobre lámina: texto 1, pasos en estilo B y, antes
 * del código, YOUR ACCOUNT. Lo que no puede volver a pasar:
 *
 *   1. Que diga una cuenta, unas locaciones o un nombre que no son.
 *   2. Que el código o el enlace no casen (el botón abre el alta).
 *   3. Que vuelva la línea "Starter Guide" que Axel quitó.
 *   4. Que la línea de los pasos vuelva a ser un degradado (Outlook no
 *      lo pinta) o que un nombre con "<" rompa el HTML.
 *
 *   node tools/test-alta-correo.js
 */
const path = require('path');
const RAIZ = path.join(__dirname, '..');
const M = require(path.join(RAIZ, 'lib/alta-email.js'));

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const texto = (h) => h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

const D = { nombre: 'Maria', quien: 'Axel', rol: 'Manager', locaciones: ['The Crown Tavern', "Will's & Bill's"],
  code: '482913', expira: '2026-11-17T23:00:00Z' };
const { asunto, html } = M.armar(D);
const t = texto(html);

console.log('\nlo que dice');
prueba('el asunto, con su nombre', asunto === 'Your BarStock account is ready, Maria', asunto);
prueba('el saludo y quién la creó', /Hi Maria, welcome to BarStock/.test(t) && /Axel just set up your account\. It takes about 5 minutes/.test(t), t.slice(0, 200));
prueba('YOUR ACCOUNT: tipo, locaciones y con qué entra', /Your account/i.test(t) && /Account type Manager/.test(t) &&
  /Locations The Crown Tavern · Will's & Bill's/.test(t) && /Sign in with Your name \(Maria\) and your own PIN/.test(t), t);
prueba('el código, partido en dos', /482 913/.test(t));
prueba('hasta cuándo, en la hora de Nueva York', /Works once, until Tue, Nov 17 at 6:00 PM/.test(t), t);
prueba('los cuatro pasos, en orden', /Add BarStock to your home screen.*Open it from the new icon.*Enter your name and code.*Create your PIN/.test(t));
prueba('el paso 3 con su nombre', /type Maria ?, and enter the code above/.test(t));
prueba('el botón abre el alta con su nombre y su código', html.indexOf('https://app.barstockpro.com/?alta=Maria&amp;c=482913') >= 0 ||
  html.indexOf('https://app.barstockpro.com/?alta=Maria&c=482913') >= 0, (html.match(/href="[^"]*alta[^"]*"/) || [])[0]);
prueba('firma quien la creó', /See you in the app, Axel/.test(t));
prueba('sin la Starter Guide (Axel la quitó)', !/Starter Guide/i.test(t));

console.log('\nlo que no se rompe');
prueba('la línea de los pasos es una celda, no un degradado', !/linear-gradient/.test(html) && (html.match(/background:#bae6fd/g) || []).length === 3);
const raro = M.armar(Object.assign({}, D, { nombre: 'Li <b>', quien: '' }));
prueba('un nombre con "<" no rompe el HTML', raro.html.indexOf('Li <b>') < 0 && raro.html.indexOf('Li &lt;b&gt;') >= 0);
prueba('sin quién, firma sin nombre', /See you in the app\./.test(texto(raro.html)) && !/See you in the app, BarStock/.test(texto(raro.html)));
prueba('el enlace codifica el nombre', M.enlace('Ana María', '000123') === 'https://app.barstockpro.com/?alta=Ana%20Mar%C3%ADa&c=000123');
prueba('en verano, la hora también es la de Nueva York', M.cuando('2026-07-01T22:00:00Z') === 'Wed, Jul 1 at 6:00 PM', M.cuando('2026-07-01T22:00:00Z'));

console.log('\nlo que vio Axel en su correo (2026-11-17)');
{
  // Los datos de la cuenta, al pie: después del botón, antes de la firma.
  const iBoton = html.indexOf('Set up my account'), iCuenta = html.indexOf('Account type'), iFirma = html.indexOf('See you in the app');
  prueba('YOUR ACCOUNT va al pie, después del botón y antes de la firma', iBoton > 0 && iCuenta > iBoton && iFirma > iCuenta, [iBoton, iCuenta, iFirma].join(' '));
  // Con varias locaciones, el encabezado no puede decir sólo una.
  const tres = M.armar(Object.assign({}, D, { locaciones: ['The Crown Tavern', 'DEVELOP', 'Harvest Seasonal Grill'] }));
  const cab = (h) => (h.match(/<span style="font-size:13px;color:#475569;font-weight:500">([^<]*)<\/span>/) || [])[1];
  prueba('con varias locaciones, el encabezado no nombra una sola', cab(tres.html) === '', cab(tres.html));
  prueba('con una, sí', cab(M.armar(Object.assign({}, D, { locaciones: ['The Crown Tavern'] })).html) === 'The Crown Tavern');
  prueba('el saludo no nombra una locación (los datos van al pie)', !/set up your account at/.test(texto(tres.html)) && /Axel just set up your account\./.test(texto(tres.html)), texto(tres.html).slice(0, 160));
  // Sin saber quién, no se inventa "BarStock" como si fuera una persona.
  const nadie = texto(M.armar(Object.assign({}, D, { quien: '' })).html);
  prueba('sin quién: ni "BarStock just set up" ni firma de BarStock', !/BarStock just set up/.test(nadie) && !/See you in the app, BarStock/.test(nadie) && /Your account is ready/.test(nadie), nadie.slice(0, 200));
}

console.log('\nHouStock, BarStock o los dos (Axel, 2027-01-02)');
{
  const de = (...l) => M.armar(Object.assign({}, D, { lados: l }));
  const si = { bar: true, house: false }, hou = { bar: false, house: true }, dos = { bar: true, house: true };
  prueba('sólo BarStock: el mismo correo que sin decirlo', de(si, { bar: true, house: null }).html === html && de(si, si).asunto === asunto);
  const desde = (host) => M.armar(Object.assign({}, D, { lados: [hou, hou], host }));
  for (const u of ['barstock-app-git-develop-x.vercel.app', 'localhost:3000', undefined, 'app.barstockpro.com.otro.com']) {
    const pv = desde(u).html;
    prueba('desde ' + u + ': dice HouStock, pero con la dirección que producción ya tiene', /welcome to HouStock/.test(pv) && !/\/houstock/.test(pv) && pv.includes('https://app.barstockpro.com/?alta=Maria'));
  }
  prueba('desde las dos de producción, la de su icono, sin mirar VERCEL_ENV', ['app.barstockpro.com', 'barstock-app.vercel.app', 'App.BarstockPro.com:443'].every(u => desde(u).html.includes('.com/houstock?alta=Maria')) && !/process\.env\.VERCEL_ENV/.test(require('fs').readFileSync(path.join(RAIZ, 'lib/alta-email.js'), 'utf8')));
  const h = desde('app.barstockpro.com'), th = texto(h.html);
  prueba('sólo HouStock: no nombra BarStock en ninguna parte', h.asunto === 'Your HouStock account is ready, Maria' && !/BarStock/i.test(th.replace(/app\.barstockpro\.com/g, '')), th);
  prueba('y el paso 1 manda a la dirección con su icono', /Add HouStock to your home screen In Safari, open app\.barstockpro\.com\/houstock and tap/.test(th) && h.html.includes('https://app.barstockpro.com/houstock?alta=Maria'), th);
  const a = de(dos, dos), ta = texto(a.html);
  prueba('los dos: el logo, la bienvenida y cómo se cambia', /welcome to BarStock and HouStock/.test(ta) && />Bar<\/span>/.test(a.html) && />Hou<\/span>/.test(a.html) && /Press and hold the logo to switch/.test(ta) && /Opens BarStock and HouStock/.test(ta));
  prueba('con los dos, el icono y el enlace son los de BarStock', /Add BarStock to your home screen/.test(ta) && a.html.includes('https://app.barstockpro.com/?alta=Maria'));
  prueba('uno en cada locación son los dos, y dice dónde', /Opens The Crown Tavern: BarStock · Will's & Bill's: HouStock/.test(texto(de(si, hou).html)) && M.ladoDe([si, hou]) === 'ambos');
  prueba('quién lo manda', M.remitente('bar') === 'BarStock <reports@barstockpro.com>' && /^HouStock </.test(M.remitente('house')) && /^BarStock & HouStock </.test(M.remitente('ambos')));
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
