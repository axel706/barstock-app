#!/usr/bin/env node
/*
 * ── El saludo es de quien entró, no de la locación ────────────────────
 *
 * Axel, 2026-12-12: tiene acceso a las tres locaciones. En Crown le
 * saludaba "Hello, Axel" y al pasar a Will's & Bill's le saludaba con el
 * nombre del encargado de allí, porque el nombre salía del perfil de
 * remitente de Ajustes, que es de la LOCACIÓN ("debería detectar qué
 * usuario soy … no con el usuario dueño del restaurante").
 *
 * Lo que se protege (el saludo es el mismo en teléfono y escritorio:
 * desk-shell lo toma de mobile-home):
 *
 *   1. Con nombre en su cuenta, se usa ése, sin pedir el perfil.
 *   2. Sin nombre en su cuenta, el perfil de remitente sólo cuenta si su
 *      correo es el de quien entró.
 *   3. El perfil de otra persona nunca: sale el día, como sin nombre.
 *   4. Quien entra con PIN sigue saludado con su nombre.
 *
 *   node tools/test-saludo-usuario.js
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const RAIZ = path.join(__dirname, '..');
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);
const esperar = () => new Promise(r => setTimeout(r, 20));
const DIAS = /^(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)$/;

// cuenta: el first_name de la sesión ('' = cuenta vieja sin nombre)
// pin: si entró con PIN · correo: el de quien entró · perfil: el de la locación
function entorno({ cuenta = '', pin = false, correo = '', perfil = null }) {
  const w = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/' }).window;
  global.window = w; global.document = w.document;
  w.BARSTOCK_CONFIG = { LOCATION_NAME: "Will's & Bill's" };
  w.__bsUserEmail = correo;
  w.pedidosPerfil = 0;
  w.BarStockGuest = { persona: () => pin, activo: () => pin, nombre: () => cuenta };
  w.BarStockSenderProfile = { getProfile: async () => { w.pedidosPerfil++; return perfil; } };
  new Function(leer('src/mobile-home.js'))();
  return { w, H: w.BarStockMobileHome };
}

(async () => {
  grupo('1 · con nombre en su cuenta, ése');
  {
    const { w, H } = entorno({
      cuenta: 'Axel', correo: 'axel@x.test',
      perfil: { name: 'Alexis Hernandez', email: 'alexis@y.test' }
    });
    prueba('dice Hello, Axel', H.saludo() === 'Hello, Axel', H.saludo());
    await esperar();
    prueba('y sigue igual después', H.saludo() === 'Hello, Axel', H.saludo());
    prueba('sin pedir el perfil de la locación', w.pedidosPerfil === 0, w.pedidosPerfil);
  }

  grupo('2 · sin nombre en su cuenta, el perfil si es SUYO');
  {
    const { H } = entorno({
      correo: 'Alexis@Y.test',
      perfil: { name: 'Alexis Hernandez', email: 'alexis@y.test ' }
    });
    H.saludo(); await esperar();
    prueba('dice Hello, Alexis (mismo correo, sin mirar mayúsculas)', H.saludo() === 'Hello, Alexis', H.saludo());
  }

  grupo('3 · el perfil de otra persona, nunca');
  {
    const { H } = entorno({
      correo: 'axel@icloud.test',
      perfil: { name: 'Alexis Hernandez', email: 'alexis@y.test' }
    });
    H.saludo(); await esperar();
    const s = H.saludo();
    prueba('no saluda con el nombre del encargado', !/Alexis/.test(s), s);
    prueba('sale el día, como sin nombre', DIAS.test(s), s);
  }
  {
    const { w, H } = entorno({ perfil: { name: 'Alexis Hernandez', email: 'alexis@y.test' } });
    H.saludo(); await esperar();
    prueba('sin saber aún quién entró, no decide nada', DIAS.test(H.saludo()) && w.pedidosPerfil === 0, H.saludo() + ' · ' + w.pedidosPerfil);
    w.__bsUserEmail = 'alexis@y.test';
    H.saludo(); await esperar();
    prueba('y en cuanto se sabe, lo mira', H.saludo() === 'Hello, Alexis', H.saludo());
  }

  grupo('4 · quien entra con PIN, con su nombre');
  {
    const { H } = entorno({
      pin: true, cuenta: 'Billie', correo: 'billie@bartenders.test',
      perfil: { name: 'Axel Torres', email: 'axel@x.test' }
    });
    prueba('dice Hello, Billie', H.saludo() === 'Hello, Billie', H.saludo());
  }

  console.log('\n' + (mal ? mal + ' MAL de ' + (ok + mal) : 'todo bien · ' + ok + ' comprobaciones'));
  process.exit(mal ? 1 : 0);
})();
