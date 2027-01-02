#!/usr/bin/env node
/*
 * ── Una barra reconocida, sin cifras todavía ─────────────────────────
 *
 * Axel, 2026-12-26: Cosmopolitan, Uptown y Luxe Brunch de Will's & Bill's
 * no tienen medida. La orden decía que no reconocía la barra y que la
 * orden de siempre cubría la fiesta, sin saberlo. Lo que se protege:
 *
 *   1. Se dice qué barra, qué día, cuántos invitados y que no hay cifras.
 *   2. No se le inventan botellas.
 *   3. "Lo cubre tu orden de siempre" sólo se dice de lo que tiene cifras.
 *   4. Una barra que de verdad no se reconoce lo sigue diciendo.
 *   5. Con cifras para todas (Crown), nada cambia.
 *
 * Los módulos de verdad y las cifras de verdad; eventos inventados.
 *   node tools/test-barra-sin-numero.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const leer = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let ok = 0, mal = 0;
function prueba(n, c, d) { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + JSON.stringify(d) : '')); } }
const grupo = (t) => console.log('\n' + t);
// Una función del módulo, tal como está escrita (hasta su llave de cierre).
function trozo(f, nombre) {
  const s = leer(f), i = s.indexOf('\n  function ' + nombre + '(');
  if (i < 0) throw new Error(nombre + ' no está en ' + f);
  return s.slice(i, s.indexOf('\n  }\n', i) + 4);
}
const txt = (h) => String(h).replace(/<[^>]*>/g, ' ').replace(/&middot;/g, '·').replace(/\s+/g, ' ').trim();

const w = { console, Date, JSON, Math, Intl, Map, Set, Object, Array, Number, String, Promise };
w.window = w;
vm.createContext(w);
vm.runInContext(leer('src/bar-packages.js'), w);
vm.runInContext(leer('src/eventos-pedido.js'), w);
vm.runInContext(leer('src/home-cartas.js'), w);
const EP = w.BarStockEventosPedido, WB = 22225, CR = 15361;
const ev = (dia, clave, nombre, invitados) => ({ id: dia + clave, dia, invitados, paquete: clave ? { clave, nombre, tipo: 'open' } : null, sinReconocer: !clave });
const UP = ev('2027-01-08', 'uptown', 'Uptown Open Bar', 50), LB = ev('2027-01-09', 'brunch', 'Luxe Brunch Open Bar', 35);
const CO = ev('2027-01-07', 'cosmo', 'Cosmopolitan Open Bar', 25), CS = ev('2027-01-06', 'consumo', 'Consumption Bar', 20);
const NO = ev('2027-01-06', null, null, 30);

grupo('1 · Qué barras no tienen cifras');
prueba("Will's & Bill's: Uptown, Luxe Brunch y Cosmopolitan", [UP, LB, CO].every(e => EP.sinNumero(WB, e)) && !EP.sinNumero(WB, CS));
prueba('Una sin reconocer no es una sin cifras', !EP.sinNumero(WB, NO));
prueba('En Crown, todas tienen', w.BarStockBarPackages.POR_LOCACION[CR].every(p => !EP.sinNumero(CR, { paquete: p })));
prueba('Una locación sin ninguna cifra ya lo dice ella', !EP.sinNumero(15362, ev('2027-01-08', 'pimlico', 'Pimlico Open Bar', 40)));

grupo('2 · Las palabras');
const X = (loc, evs) => EP.extra({ locacion: loc, desde: '2027-01-04', hasta: '2027-01-11', eventos: evs });
prueba('Una', EP.avisos(X(WB, [UP]).sinMedir).join('|') === 'No numbers yet for Uptown (Fri 8, 50 guests). Check this order by hand.', EP.avisos(X(WB, [UP]).sinMedir));
prueba('Dos', EP.avisos(X(WB, [UP, LB]).sinMedir)[0] === 'No numbers yet for Uptown (Fri 8, 50 guests) and Luxe Brunch (Sat 9, 35 guests). Check this order by hand.');
prueba('Tres', /Cosmopolitan \(Thu 7, 25 guests\), Uptown .* and Luxe Brunch/.test(EP.avisos(X(WB, [CO, UP, LB]).sinMedir)[0]));
prueba('La que no se reconoce, aparte', EP.avisos(X(WB, [NO, UP]).sinMedir)[1] === '1 event with a bar not recognized · 30 guests');
prueba('Sin nada que avisar, nada', EP.avisos(X(WB, [CS]).sinMedir).length === 0 && EP.avisos().length === 0);
prueba('Sin botellas inventadas', X(WB, [UP, LB, CO]).todos.length === 0 && EP.delEvento(WB, UP) === null);

grupo('3 · La orden');
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const orden = new Function('EP', 'esc', 'ajustable', 'diaCorto', 'aprox', 'const yaOk = () => "✓", anade = (ls) => ls.length;\n' + trozo('src/mobile-orders.js', 'eventosHtml') + '\nreturn eventosHtml;')(
  () => EP, esc, () => true, (d) => d, Math.round);
const bloque = (loc, evs, nombres) => {
  const pp = EP.paraProveedor({ estado: 'listo', locacion: loc, eventos: evs }, { desde: '2027-01-04', hasta: '2027-01-11', nombres: nombres || [] });
  return txt(orden({ w: { desde: '2027-01-04', hasta: '2027-01-11' }, pp, eventos: pp.eventos, sinMedir: pp.sinMedir, otros: [],
    lineas: pp.lineas.map((l, i) => Object.assign({ i, objetivo: l.n, cubierto: false }, l)) }, 'LOOP'));
};
let t = bloque(WB, [UP]);
prueba('Sólo la de Uptown: el aviso, sin "covers" ni "not recognized"', /1 event · 50 guests No numbers yet for Uptown \(Fri 8, 50 guests\)\. Check this order by hand\./.test(t) && !/covers|not recognized|nothing extra/.test(t), t);
t = bloque(WB, [CS, UP]);
prueba('Con otra que sí tiene cifras: lo cubierto es sólo la otra', /2 events · nothing extra from LOOP Your usual order covers what the other one takes from LOOP\. No numbers yet for Uptown/.test(t), t);
t = bloque(WB, [CS, Object.assign({}, CS, { dia: '2027-01-05' }), UP]);
prueba('Con dos', /covers what the other 2 take from LOOP/.test(t), t);
t = bloque(WB, [CS]);
prueba('Sin ninguna así, como antes', /1 event · nothing extra from LOOP Your usual order covers what they take from LOOP\./.test(t) && !/No numbers/.test(t), t);
t = bloque(WB, [ev('2027-01-06', 'consumo', 'Consumption Bar', 200), UP], ['White Haven Sauvignon Blanc']);
prueba('Con botellas de más de otra fiesta: la tabla sigue, y el aviso debajo', /White Haven Sauvignon Blanc .*\+\d/.test(t) && /No numbers yet for Uptown/.test(t), t);
t = bloque(WB, [NO]);
prueba('Sin reconocer: lo dice, y tampoco dice que está cubierta', /1 event with a bar not recognized · 30 guests/.test(t) && !/covers|No numbers/.test(t), t);

grupo('4 · El Home, en el teléfono y en el escritorio');
const HOY = '2027-01-04';
w.BarStockHomeOrden = { finCicloAhora: () => '2027-01-10' };
// La semana 0 empieza hoy: se fija para que la prueba no dependa del día.
const S0 = EP.semana; EP.semana = (k) => S0(k, { hoy: HOY });
const home = (loc, evs, sinOrders) => new Function('window', '_evHome', 'cargarEventosHome', 'sinOrders',
  trozo('src/mobile-home.js', 'semanaEventos') + trozo('src/mobile-home.js', 'tarjetaEventos') + '\nreturn { S: semanaEventos(), T: tarjetaEventos() };')(
  w, { estado: 'listo', locacion: loc, eventos: evs, fallidos: [] }, () => {}, () => !!sinOrders);
let h = home(WB, [UP]);
prueba('La fila dice la barra, los invitados y que no hay cifras', /Fri 8 Uptown no numbers yet 50/.test(txt(h.T.libre)), txt(h.T.libre));
prueba('…y no "Covered by the usual order"', h.T.vs === '', h.T.vs);
h = home(WB, [CS]);
prueba('Con cifras y sin nada de más, como antes', /Consumption bar 20/.test(txt(h.T.libre)) && h.T.vs === 'Covered by the usual order', h.T);
h = home(WB, [NO]);
prueba('Sin reconocer: lo dice, y no "Covered"', /Bar \? not recognized 30/.test(txt(h.T.libre)) && h.T.vs === '', h.T.vs);
h = home(WB, [CS, CS, CS, UP]);
prueba('Si cae fuera de las tres filas, se dice abajo', h.T.vs === 'and 1 more, 1 with no numbers yet', h.T.vs);
h = home(CR, [ev('2027-01-06', 'silver', 'Silver Open Bar', 10)]);
prueba('Crown, igual que antes', /Silver open bar 10/.test(txt(h.T.libre)) && h.T.vs === 'Covered by the usual order', h.T);
const desk = new Function('window', 'LOGO_TS', 'esc', trozo('src/desk-home.js', 'tarjetaTripleSeat') + '\nreturn tarjetaTripleSeat;')(w, '', esc);
t = txt(desk(home(WB, [UP]).S));
prueba('Escritorio: la misma fila, sin "Covered"', /Fri 8 Uptown no numbers yet 50/.test(t) && !/Covered/.test(t), t);
t = txt(desk(home(WB, [CS]).S));
prueba('Escritorio, con cifras: como antes', /Consumption bar 20 .*Covered by the usual order/.test(t), t);

grupo('5 · La pantalla TripleSeat, en el teléfono y en el escritorio');
const pieDe = (f) => new Function('EP', 'esc', 'sinOrders', trozo(f, 'htmlPie') + '\nreturn htmlPie;')(() => EP, esc, () => false);
for (const [donde, f] of [['Teléfono', 'src/mobile-tripleseat.js'], ['Escritorio', 'src/desk-tripleseat.js']]) {
  const pie = pieDe(f);
  t = txt(pie(X(WB, [UP, LB])));
  prueba(donde + ': sólo barras sin cifras', /Extra not known yet No numbers yet for Uptown \(Fri 8, 50 guests\) and Luxe Brunch \(Sat 9, 35 guests\)\. Check your orders by hand\./.test(t) && !/cover|Nothing extra/.test(t), t);
  t = txt(pie(X(WB, [CS, UP])));
  prueba(donde + ': con otra que sí tiene, lo cubierto es sólo eso', /Nothing extra.*covers the events that have numbers\. No numbers yet for Uptown/.test(t), t);
  t = txt(pie(X(WB, [ev('2027-01-06', 'consumo', 'Consumption Bar', 300), UP])));
  prueba(donde + ': con botellas de más, el aviso debajo', /On top of the usual.*bottles.*No numbers yet for Uptown/.test(t), t);
  t = txt(pie(X(WB, [CS])));
  prueba(donde + ': con cifras para todas, como antes', /Nothing extra.*A usual week of events.*the usual order already covers it\.$/.test(t), t);
  t = txt(pie(X(WB, [NO])));
  prueba(donde + ': sin reconocer, lo dice y no dice que está cubierta', /Extra not known yet 1 event with a bar not recognized · 30 guests/.test(t) && !/cover/.test(t), t);
}

console.log('\n' + ok + ' bien, ' + mal + ' mal');
process.exit(mal ? 1 : 0);
