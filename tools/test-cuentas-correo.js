#!/usr/bin/env node
/*
 * ── Las cuentas de correo en Settings › People, con su nombre ─────────
 *
 * Axel, 2026-12-12: "no puedo ver los perfiles originales que se
 * crearon con correo electrónico… ¿Sería más fácil poder visualizar esos
 * perfiles de correo? Y tener la opción de agregarles un nombre… para no
 * perder el perfil original y simplemente agregar los datos que
 * necesitamos para el saludo." Con nombre y sin PIN (su "Sí").
 *
 * Lo que se protege:
 *
 *   1. People las trae sólo para Axel, aparte de la gente de PIN, y sólo
 *      las que son de correo de verdad (con @).
 *   2. Ponerles nombre toca SÓLO user_metadata.first_name: ni la
 *      contraseña, ni app_metadata, ni sus locaciones, ni lo demás que
 *      tuviera en user_metadata.
 *   3. Sólo Axel. Un Owner con "People and roles" no, y a una persona de
 *      PIN no se le cambia el nombre por aquí (es con lo que entra).
 *   4. El nombre se valida: vacío no, más de 40 no, espacios de más se
 *      quitan.
 *   5. Teléfono y escritorio: el grupo de People y el nombre en Admin ›
 *      Edit access, y con la cuenta propia se pide la sesión otra vez
 *      (de ahí sale el saludo).
 *
 *   node tools/test-cuentas-correo.js
 */
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

const P = require(path.join(RAIZ, 'src/permisos.js'));
const AXEL = 'axeltorressalgado@icloud.com';
const meta = (rol) => ({ role: rol, off: [], on: [], perms: P.efectivos(rol, null, [], []) });

// ── Un Supabase de mentira (el de test-bartenders.js) ──────────────────
const db = { users: [], access: [], cambios: [] };
function reiniciar() {
  db.users = [
    { id: 'axel', email: AXEL, app_metadata: { provider: 'email' }, user_metadata: { email_verified: true } },
    { id: 'crown', email: 'axel@crowninconcord.com', app_metadata: {}, user_metadata: { first_name: 'Axel', last_name: 'Torres' } },
    { id: 'alexis', email: 'alexis@jockeytavern.com', app_metadata: {}, user_metadata: {} },
    { id: 'ana', email: 'ana@bartenders.barstockpro.com', app_metadata: meta('owner'), user_metadata: { first_name: 'Ana' } },
    { id: 'billie', email: 'billie@bartenders.barstockpro.com', app_metadata: meta('bartender'), user_metadata: { first_name: 'Billie' } },
    // Los que Supabase guarda sin correo de verdad: no son de nadie aquí.
    { id: 'raro', email: 'bK3V3VOtGU8B7kSkjaqVVF5UHaKidwTS2XqAn2aF-ew', app_metadata: {}, user_metadata: {} }
  ];
  db.access = [
    { user_id: 'axel', location_id: 'crown', role: 'admin' },
    { user_id: 'axel', location_id: 'wb', role: 'admin' },
    { user_id: 'alexis', location_id: 'wb', role: 'manager' },
    { user_id: 'billie', location_id: 'crown', role: 'bartender' }
  ];
  db.cambios = [];
}
function tabla(nombre) {
  const filtros = [];
  const q = {
    select: () => q, order: () => q, limit: () => q, single: async () => ({ data: null, error: { message: 'no' } }),
    eq: (c, v) => { filtros.push(r => r[c] === v); return q; },
    in: (c, v) => { filtros.push(r => v.includes(r[c])); return q; },
    delete: () => { q._borrar = true; return q; },
    update: (o) => { q._cambio = o; return q; },
    upsert: async () => ({ error: null }),
    insert: async (filas) => { db.access.push(...filas); return { error: null }; },
    then: (res) => {
      const filas = nombre === 'locations' ? [{ id: 'crown', name: 'Crown', account_id: 'wjm-hospitality' }, { id: 'wb', name: "Will's & Bill's", account_id: 'wjm-hospitality' }]
        : nombre === 'user_location_access' ? db.access : [];
      if (q._borrar) { db.access = db.access.filter(r => !filtros.every(f => f(r))); return res({ error: null }); }
      if (q._cambio) { db.access.filter(r => filtros.every(f => f(r))).forEach(r => Object.assign(r, q._cambio)); return res({ error: null }); }
      return res({ data: filas.filter(r => filtros.every(f => f(r))), error: null });
    }
  };
  return q;
}
const rutaSb = require.resolve('@supabase/supabase-js', { paths: [RAIZ] });
require.cache[rutaSb] = { id: rutaSb, filename: rutaSb, loaded: true, exports: { createClient: () => ({
  from: tabla,
  rpc: async () => ({ data: null, error: null }),
  auth: {
    getUser: async (t) => ({ data: { user: db.users.find(u => u.id === t) || null }, error: null }),
    admin: {
      listUsers: async () => ({ data: { users: db.users.slice() }, error: null }),
      getUserById: async (id) => ({ data: { user: db.users.find(u => u.id === id) || null }, error: null }),
      updateUserById: async (id, o) => {
        db.cambios.push({ id, o: JSON.parse(JSON.stringify(o)) });
        const u = db.users.find(x => x.id === id);
        Object.assign(u, o); return { data: { user: u }, error: null };
      },
      deleteUser: async (id) => { db.users = db.users.filter(u => u.id !== id); return { error: null }; }
    }
  }
}) } };
process.env.SUPABASE_URL = 'https://sb.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'srv';
const admin = require(path.join(RAIZ, 'api/admin.js'));

async function llamar(token, action, cuerpo) {
  let codigo = 0, salida = null;
  const res = { setHeader() {}, status(c) { codigo = c; return this; }, json(j) { salida = j; return this; }, end() { return this; } };
  await admin({ method: 'POST', headers: { authorization: 'Bearer ' + token }, body: Object.assign({ action }, cuerpo || {}) }, res);
  return Object.assign({ codigo }, salida);
}
const u = id => db.users.find(x => x.id === id);
const copia = o => JSON.stringify(o);

(async () => {
  grupo('1 · People trae las cuentas de correo, sólo a Axel');
  {
    reiniciar();
    const l = await llamar('axel', 'listPeople');
    const ids = (l.cuentas || []).map(c => c.id);
    prueba('vienen las tres de correo', ids.length === 3 && ['axel', 'crown', 'alexis'].every(i => ids.includes(i)), copia(ids));
    prueba('ni la gente de PIN ni las que no tienen @', !ids.includes('ana') && !ids.includes('billie') && !ids.includes('raro'));
    prueba('la gente de PIN sigue en people, y sólo ella', (l.people || []).map(p => p.id).sort().join() === 'ana,billie', copia((l.people || []).map(p => p.id)));
    const yo = (l.cuentas || [])[0] || {};
    prueba('la propia va primero, marcada como suya y Admin', yo.id === 'axel' && yo.tu === true && yo.admin === true, copia(yo));
    prueba('sin nombre: name vacío, no undefined', yo.name === '');
    prueba('con sus locaciones por nombre', copia(yo.locations) === copia(['Crown', "Will's & Bill's"]), copia(yo.locations));
    const cr = (l.cuentas || []).find(c => c.id === 'crown') || {};
    prueba('la que tiene nombre lo trae (first_name)', cr.name === 'Axel' && cr.admin === false && cr.tu === false, copia(cr));
    prueba('nada de contraseñas ni app_metadata en la respuesta', !/password|app_metadata|provider/.test(copia(l.cuentas)));

    const o = await llamar('ana', 'listPeople');
    prueba('un Owner de PIN con People: su gente, sin cuentas de correo', o.ok && !('cuentas' in o) && (o.people || []).length === 2, copia(Object.keys(o)));
  }

  grupo('2 · ponerle nombre sólo toca el nombre');
  {
    reiniciar();
    const antesApp = copia(u('axel').app_metadata), antesAcc = copia(db.access);
    const r = await llamar('axel', 'setAccountName', { userId: 'axel', name: '  Axel   Torres ' });
    prueba('se guarda', r.ok && r.account && r.account.name === 'Axel Torres', copia(r));
    prueba('first_name queda puesto', u('axel').user_metadata.first_name === 'Axel Torres');
    prueba('lo demás de user_metadata sigue', u('axel').user_metadata.email_verified === true);
    const c = db.cambios[0] || { o: {} };
    prueba('sólo se manda user_metadata: ni password ni app_metadata ni email', Object.keys(c.o).join() === 'user_metadata', copia(Object.keys(c.o)));
    prueba('app_metadata igual', copia(u('axel').app_metadata) === antesApp);
    prueba('sus locaciones igual', copia(db.access) === antesAcc);
    prueba('el correo igual (el Admin va por él)', u('axel').email === AXEL);
    const r2 = await llamar('axel', 'setAccountName', { userId: 'crown', name: 'Axe' });
    prueba('cambiar un nombre que ya había deja el apellido', r2.ok && u('crown').user_metadata.first_name === 'Axe' && u('crown').user_metadata.last_name === 'Torres');
  }

  grupo('3 · sólo Axel, y sólo cuentas de correo');
  {
    reiniciar();
    const r = await llamar('ana', 'setAccountName', { userId: 'alexis', name: 'Alexis' });
    prueba('un Owner de PIN: 403 y nada cambia', r.codigo === 403 && !u('alexis').user_metadata.first_name && !db.cambios.length, copia(r));
    const r2 = await llamar('axel', 'setAccountName', { userId: 'billie', name: 'Bill' });
    prueba('a una persona de PIN no: 400 y sigue Billie', r2.codigo === 400 && u('billie').user_metadata.first_name === 'Billie' && !db.cambios.length, copia(r2));
    const r3 = await llamar('axel', 'setAccountName', { userId: 'nadie', name: 'X' });
    prueba('una cuenta que no existe: 404', r3.codigo === 404, copia(r3));
    const r4 = await llamar('axel', 'setAccountName', { userId: 'raro', name: 'X' });
    prueba('un usuario sin correo de verdad: no', r4.codigo === 400 && !db.cambios.length, copia(r4));
  }

  grupo('4 · el nombre se valida');
  {
    reiniciar();
    const v = await llamar('axel', 'setAccountName', { userId: 'alexis', name: '   ' });
    prueba('vacío: 400', v.codigo === 400 && !db.cambios.length, copia(v));
    const l = await llamar('axel', 'setAccountName', { userId: 'alexis', name: 'x'.repeat(41) });
    prueba('más de 40: 400', l.codigo === 400 && !db.cambios.length, copia(l));
    const s = await llamar('axel', 'setAccountName', { userId: 'alexis', name: 'x'.repeat(40) });
    prueba('40 justos: sí', s.ok === true);
    const f = await llamar('axel', 'findUser', { email: 'alexis@jockeytavern.com' });
    prueba('findUser trae firstName (lo usa Admin del escritorio)', f.user && f.user.firstName === 'x'.repeat(40), copia(f.user && f.user.firstName));
  }

  grupo('5 · teléfono y escritorio');
  {
    const mb = leer('src/mobile-bartenders.js');
    prueba('People guarda las cuentas que llegan', /_cuentas = Array\.isArray\(b\.cuentas\)/.test(mb));
    prueba('su propio grupo, "Email sign-in", bajo la gente de PIN', /EMAIL SIGN-IN/.test(mb) && mb.indexOf('grupoCuentas()') > mb.indexOf('Everyone here signs in with their name and PIN'));
    prueba('sin cuentas, la lista no cambia', /if \(!_cuentas\.length\) return '';/.test(mb));
    prueba('la ficha guarda con setAccountName, sin PIN ni rol', /llamar\('setAccountName', \{ userId: c\.id, name: nombre \}\)/.test(mb) && !/vistaCuenta[\s\S]{0,1200}(btPin|data-fr|data-fp)/.test(mb));
    prueba('Save abajo, fijo como los demás Save (m-set-save tras su hueco)', /m-tx-hueco"><\/div><button type="button" class="m-set-save" id="ctGuardar"/.test(mb));
    prueba('con la cuenta propia se pide la sesión otra vez', /if \(c\.tu\)[\s\S]{0,200}refreshSession/.test(mb));
    const ap = leer('src/admin-panel.js');
    prueba('escritorio: Admin › Edit access con su nombre', /admSaveName/.test(ap) && /callAdmin\('setAccountName'/.test(ap));
    prueba('escritorio: no a la gente de PIN', /esDePin\(_editUser\) \? ''/.test(ap));
    const css = leer('styles/mobile-app.css');
    prueba('estilos del grupo', /\.m-pp-rol-correo/.test(css) && /\.m-bt-dato/.test(css));
    prueba('nada de Realtime en lo nuevo', !/realtime|channel\(/i.test(mb.slice(mb.indexOf('function grupoCuentas'), mb.indexOf('function vistaRoles'))));
  }

  console.log('\n' + (mal ? mal + ' MAL de ' + (ok + mal) : 'todo bien · ' + ok + ' comprobaciones'));
  process.exit(mal ? 1 : 0);
})();
