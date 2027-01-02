// ── El correo del código de alta ─────────────────────────────────────
//
// Axel, 2026-11-17, sobre lámina: quien crea a una persona en People
// con "They set it" puede ponerle un correo, y la app le manda su código
// en vez de copiarlo a mano. Texto de la versión 1 ("cálido y corto"),
// pasos en estilo B (números unidos por una línea) y, antes del código,
// lo que es su cuenta (YOUR ACCOUNT: tipo, locaciones y con qué entra),
// que va al pie (Axel, 2026-11-17, al verlo en su correo: arriba
// estorbaba). El encabezado nombra la locación sólo si es una: con
// varias decía "The Crown Tavern" y abajo las tres. Y sin saber quién la
// creó no se firma "BarStock" como si fuera una persona.
//
// El código sólo existe en el momento de crearlo (el servidor guarda su
// huella, no el código): por eso este correo sale al crear la persona o
// al pedir uno nuevo, nunca después.
//
// El marco es el de todos los correos (email-shell.js). La línea entre
// los pasos es una celda de 2 px con fondo y no un degradado: una celda
// mide siempre el alto de su fila, y Outlook no pinta degradados (en la
// lámina, la primera versión con height:100% ni siquiera se veía).
const S = require('./email-shell');
const esc = S.escapeHtml;

const APP = 'https://app.barstockpro.com';

// "Tue, Nov 17 at 6:00 PM", en la hora de Nueva York, que es la de los bares.
function cuando(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const p = (o) => new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: 'America/New_York' }, o)).format(d);
  return p({ weekday: 'short' }) + ', ' + p({ month: 'short', day: 'numeric' }) + ' at ' + p({ hour: 'numeric', minute: '2-digit' });
}

// ── HouStock, BarStock o los dos ─────────────────────────────────────
//
// Axel, 2027-01-02: "al hacer una cuenta, si el permiso es para houstock en
// el email debe decir bienvenido a houstock y todo eso, si el permiso es
// para ambos pues debe decir ambos". Se suman los switches de todas sus
// locaciones: con BarStock en una y HouStock en otra, son los dos. Lo que
// nadie eligió (house en null: allí HouStock está apagado) no se nombra.
//
// Quien sólo tiene HouStock entra por /houstock: esa dirección trae el
// icono y el nombre de HouStock ANTES de que entre (src/icono-houstock.js),
// que es cuando el iPhone los lee. Con los dos, el icono es el de BarStock.
function ladoDe(lados) {
  const l = (lados || []).filter(Boolean);
  const house = l.some(x => x.house === true), bar = !l.length || l.some(x => x.bar !== false);
  return house ? (bar ? 'ambos' : 'house') : 'bar';
}
const NOMBRES = { bar: 'BarStock', house: 'HouStock', ambos: 'BarStock and HouStock' };
// Los correos llevan siempre la dirección de producción, también los que se
// mandan desde develop. Producción sirve /houstock desde la versión que lo
// trae, y el servidor de producción ES esa versión; una Preview no sabe qué
// hay allí y podría mandar un enlace roto. Desde ella va la de siempre: abre
// igual en HouStock, sólo que con el icono de BarStock.
//
// Cuál es se sabe por la dirección a la que llegó la petición (People llama
// a /api/admin de su misma dirección), las dos de icono-dev.js. VERCEL_ENV
// no: depende de un ajuste del proyecto que no se ve desde aquí.
const PRODUCCION = ['app.barstockpro.com', 'barstock-app.vercel.app'];
const esProduccion = (host) => PRODUCCION.indexOf(String(host || '').split(':')[0].trim().toLowerCase()) >= 0;
const conRuta = (lado, host) => lado === 'house' && esProduccion(host);

// La dirección del QR y del botón: el login la lee y la borra al entrar.
function enlace(nombre, code, lado, host) {
  return APP + (conRuta(lado, host) ? '/houstock' : '/') + '?alta=' + encodeURIComponent(nombre) + '&c=' + encodeURIComponent(code);
}

// d = { nombre, quien, rol, locaciones: [nombres], code, expira,
//       lados: [{ bar, house }], uno por locación y en su orden,
//       host: la dirección a la que llegó la petición }
function armar(d) {
  const nombre = String(d.nombre || '').trim();
  const quien = String(d.quien || '').trim();
  const locs = (d.locaciones || []).filter(Boolean);
  const code = String(d.code || '');
  const derecha = locs.length === 1 ? locs[0] : '';
  const lados = d.lados || [], lado = ladoDe(lados), app = NOMBRES[lado];
  const icono = lado === 'house' ? 'HouStock' : 'BarStock';
  const claro = lado === 'house' ? '#fda968' : '#38bdf8', linea = lado === 'house' ? '#fed7aa' : '#bae6fd';
  // Qué abre, y dónde si no es lo mismo en todas. Sólo con BarStock no se
  // dice nada: el correo es el de siempre.
  const suyos = lados.map(x => NOMBRES[ladoDe([x])]);
  const abre = lado === 'bar' ? null : ['Opens', suyos.every(x => x === suyos[0]) ? app
    : locs.map((n, i) => n + ': ' + (suyos[i] || app)).join(' · ')];

  const saludo = S.heading('Hi ' + nombre + ', welcome to ' + app,
    (quien ? quien + ' just set up your account.' : 'Your account is ready.') + ' It takes about 5 minutes to get in.');

  const cuenta = '<p style="margin:26px 0 8px;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#64748b">Your account</p>' +
    S.facts([
      ['Account type', d.rol || ''],
      ['Locations', locs.join(' · ')],
      abre,
      ['Sign in with', 'Your name (' + nombre + ') and your own PIN']
    ]);

  const codigo = '<div style="text-align:center;background:#0b1220;border-radius:14px;padding:22px 16px;margin:0 0 8px">' +
      '<p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:' + claro + '">Your sign-in code</p>' +
      '<p style="margin:0;font-size:38px;font-weight:800;letter-spacing:.18em;color:#f8fafc;font-family:ui-monospace,Menlo,monospace">' +
        esc(code.slice(0, 3) + ' ' + code.slice(3)) + '</p></div>' +
    '<p style="margin:0 0 26px;font-size:13px;color:#64748b;text-align:center">Works once, until ' + esc(cuando(d.expira)) + '. Keep it to yourself.</p>';

  const pasos = [
    ['Add ' + icono + ' to your home screen', 'In Safari, open <b>app.barstockpro.com' + (conRuta(lado, d.host) ? '/houstock' : '') + '</b> and tap <b>⋯</b> › <b>Share</b> › <b>Add to Home Screen</b> › <b>Add</b>.'],
    ['Open it from the new icon', 'That’s how you’ll open it from now on.'],
    ['Enter your name and code', 'Tap <b>PIN</b>, type <b>' + esc(nombre) + '</b>, and enter the code above.'],
    ['Create your PIN', 'Pick 6 digits you’ll remember and type them twice. Done.']
  ];
  const vacia = '<td width="15" style="width:15px;font-size:0;line-height:0">&nbsp;</td>';
  const fila = ([t, txt], i) => {
    const ult = i === pasos.length - 1;
    return '<tr><td colspan="3" width="32" height="32" align="center" valign="middle" style="width:32px;height:32px;border-radius:16px;background:#0b1220;color:' + claro + ';font-size:14px;font-weight:800">' + (i + 1) + '</td>' +
      '<td valign="middle" style="padding:0 0 0 14px"><p style="margin:0;font-size:14px;font-weight:700;color:#0f172a">' + t + '</p></td></tr>' +
      '<tr>' + vacia + '<td width="2" style="width:2px;' + (ult ? '' : 'background:' + linea + ';') + 'font-size:0;line-height:0">&nbsp;</td>' + vacia +
      '<td valign="top" style="padding:4px 0 ' + (ult ? 0 : 22) + 'px 14px"><p style="margin:0;font-size:13px;color:#475569">' + txt + '</p></td></tr>';
  };
  const lista = '<p style="margin:0 0 14px;font-size:15px;font-weight:700;color:#0f172a">Get in · 5 minutes</p>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;border-collapse:separate">' +
    pasos.map(fila).join('') + '</table>';

  const boton = S.action('On your phone right now?', 'Tap below to jump straight to creating your PIN.',
    'Set up my account', enlace(nombre, code, lado, d.host), lado === 'house' ? 'house' : undefined);
  const dos = lado !== 'ambos' ? '' : S.callout('<b>Two sides, one app.</b> BarStock is the bar. HouStock is everything else in the restaurant. Press and hold the logo to switch.');
  const firma = '<p style="margin:0;font-size:15px;color:#0f172a">' +
    (quien ? 'See you in the app,<br><strong>' + esc(quien) + '</strong>' : 'See you in the app.') + '</p>';

  return {
    asunto: 'Your ' + app + ' account is ready, ' + nombre,
    html: S.shell({ right: derecha, footer: 'Your account', lado, body: saludo + codigo + lista + boton + dos + cuenta + firma })
  };
}

// Quién firma el correo en la bandeja.
const remitente = (lado) => (lado === 'ambos' ? 'BarStock & HouStock' : NOMBRES[lado] || 'BarStock') + ' <reports@barstockpro.com>';

module.exports = { armar, enlace, cuando, ladoDe, remitente, APP };
