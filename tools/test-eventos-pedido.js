#!/usr/bin/env node
/*
 * ── Lo que piden los eventos de la semana (src/eventos-pedido.js) ─────
 *
 * Axel, 2026-11-29: "tienes tantos eventos de esta capacidad con este
 * tipo de bar; aparte de tu orden normal, para tenerlos cubiertos,
 * deberías ordenar también esto". Sólo eventos DEFINITE. Lo que se
 * protege:
 *
 *   1. Las cifras medidas (seis meses de Crown) viven en UN sitio,
 *      bar-packages.CONSUMO, sólo con los productos de fiar, y cada
 *      paquete no suma más que su total medido.
 *   2. Lo de MÁS es lo que piden los eventos de la ventana menos lo que
 *      trae una semana típica de eventos: la orden normal (Pour·IQ y
 *      Toast) ya lleva la media. Una semana de eventos normal no pide
 *      nada; nunca sale negativo.
 *   3. Un evento con un bar que no se reconoce no se inventa: se dice
 *      aparte, sin botellas. Una locación sin cifras tampoco.
 *   4. La lectura de los próximos eventos: sólo DEFINITE, todas las
 *      páginas, la locación de TripleSeat del restaurante abierto (sin
 *      ella, se dice), y lo que TripleSeat no dio se cuenta aparte.
 *
 *   node tools/test-eventos-pedido.js
 */
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);
const cerca = (a, b, e) => Math.abs(a - b) <= (e || 0.01);

global.window = global;
for (const f of ['src/bar-packages.js', 'src/eventos-pedido.js']) {
  const p = path.join(RAIZ, f);
  if (!fs.existsSync(p)) { console.log('  MAL  falta ' + f); process.exit(1); }
  // Como en el navegador: sin module, cuelgan de window.
  new Function('module', fs.readFileSync(p, 'utf8'))(undefined);
}
const B = window.BarStockBarPackages, E = window.BarStockEventosPedido;

grupo('1 · las cifras medidas, en un sitio');
{
  prueba('cada restaurante sabe su locación de TripleSeat', B.locacionDe('The Crown Tavern') === 15361 &&
    B.locacionDe("Will's & Bill's") === 22225 && B.locacionDe('Jockey Tavern') === 15362 && B.locacionDe('Harvest Seasonal') === null,
    [B.locacionDe('The Crown Tavern'), B.locacionDe("Will's & Bill's"), B.locacionDe('Jockey Tavern'), B.locacionDe('Harvest Seasonal')].join());
  const C = B.CONSUMO && B.CONSUMO[15361];
  prueba('Crown tiene las siete medidas', C && ['silver', 'gold', 'platinum', 'tavern', 'brunch', 'consumo', 'cash'].every(k => C.paquetes[k]),
    C && Object.keys(C.paquetes).join());
  prueba('   con cuántos días se midió', C && C.dias === 183, C && C.dias);
  const sobra = C ? Object.entries(C.paquetes).filter(([k, p]) => Object.values(p.productos).reduce((s, v) => s + v, 0) > p.por100 + 0.05) : [1];
  prueba('ningún paquete suma más productos que su total medido', !sobra.length, JSON.stringify(sobra.map(x => x[0])));
  prueba('las claves son las de la hoja de paquetes', C && Object.keys(C.paquetes).every(k => B.POR_LOCACION[15361].some(p => p.clave === k)));
}

grupo("1b · Will's & Bill's, medido (2026-12-01)");
{
  const W = B.CONSUMO && B.CONSUMO[22225];
  prueba('tiene sus medidas: Main Line, Seasonal, Consumption y Cash', W && ['mainline', 'seasonal', 'consumo', 'cash'].every(k => W.paquetes[k]),
    W && Object.keys(W.paquetes).join());
  prueba('   lo que no tuvo días suficientes (Cosmopolitan, Uptown, Luxe Brunch) no se inventa', W && !W.paquetes.cosmo && !W.paquetes.uptown && !W.paquetes.brunch);
  prueba('   con los días de Toast que se midieron (109)', W && W.dias === 109, W && W.dias);
  prueba('   las claves son las de SU hoja', W && Object.keys(W.paquetes).every(k => B.POR_LOCACION[22225].some(p => p.clave === k)));
  const sobra = W ? Object.entries(W.paquetes).filter(([k, p]) => Object.values(p.productos).reduce((s, v) => s + v, 0) > p.por100 + 0.05) : [1];
  prueba('   ningún paquete suma más productos que su total', !sobra.length, JSON.stringify(sobra.map(x => x[0])));
  const licor = /vodka|rye|bourbon|whiske?y|crown royal|rum|gin\b|tequila/i;
  prueba('   Seasonal (cerveza y vino) sin el licor que salió por casualidad', W && !Object.keys(W.paquetes.seasonal.productos).some(n => licor.test(n)),
    W && Object.keys(W.paquetes.seasonal.productos).join());
  const r = E.extra({ locacion: 22225, desde: '2026-12-01', hasta: '2026-12-08', eventos: [ev2('2026-12-05', 'mainline', 40), ev2('2026-12-06', 'cosmo', 40)] });
  prueba('un Main Line de 40 pide lo suyo; un Cosmopolitan, sin medir, se dice', r.estado === 'listo' && r.todos.some(x => x.producto === 'French Blue Bordeaux Sauvignon Blanc 2022') &&
    r.sinMedir.length === 1 && r.sinMedir[0].paquete === 'cosmo', JSON.stringify([r.estado, r.sinMedir]));
}
function ev2(dia, clave, invitados) { return { id: dia + clave, dia, invitados, paquete: { clave, nombre: clave } }; }

const ev = (dia, clave, invitados) => ({ id: dia + clave, dia, invitados, paquete: clave ? { clave, nombre: clave } : null });

grupo('2 · lo de más: lo de los eventos menos una semana típica');
{
  const C = B.CONSUMO[15361];
  const sem = C.dias / 7;
  // Las cifras se leen de CONSUMO, no se copian: se rehace cada pocos
  // meses (2026-12-07) y lo que se prueba aquí es la cuenta, no el dato.
  const triage = C.paquetes.silver.productos['Triage Vodka'];   // por 100 invitados
  const tipTriage = C.paquetes.silver.invitados * triage / 100 / sem;
  const r = E.extra({ locacion: 15361, desde: '2026-12-01', hasta: '2026-12-08', eventos: [ev('2026-12-05', 'silver', 100)] });
  const t = (r.todos || []).find(x => x.producto === 'Triage Vodka');
  prueba('un Silver de 100: Triage Vodka pide lo suyo por cada 100 invitados', t && cerca(t.eventos, triage), JSON.stringify(t));
  prueba('   menos lo de una semana típica', t && cerca(t.tipico, tipTriage), t && t.tipico + ' vs ' + tipTriage);
  prueba('   y lo de más es la diferencia', t && cerca(t.extra, triage - tipTriage), JSON.stringify(t));
  prueba('   y dice de qué evento sale', t && t.de.length === 1 && t.de[0].dia === '2026-12-05' && cerca(t.de[0].botellas, triage), JSON.stringify(t && t.de));
  prueba('productos sólo trae lo que pide algo de más, lo mayor primero', r.productos.length > 0 && r.productos.every(x => x.extra > 0) &&
    r.productos.every((x, i, a) => !i || a[i - 1].extra >= x.extra), JSON.stringify(r.productos.slice(0, 3)));

  const n = E.extra({ locacion: 15361, desde: '2026-12-01', hasta: '2026-12-08', eventos: [ev('2026-12-05', 'consumo', 40)] });
  const nino = n.todos.find(x => /Nino Ardevi/.test(x.producto));
  prueba('un Consumption de 40 (una semana normal) no pide Prosecco de más', nino && nino.extra === 0 && nino.eventos > 0, JSON.stringify(nino));
  prueba('   ni nada: nunca negativo', n.productos.length === 0 && n.todos.every(x => x.extra >= 0), JSON.stringify(n.productos));

  const v = E.extra({ locacion: 15361, desde: '2026-12-01', hasta: '2026-12-08', eventos: [] });
  prueba('una semana sin eventos no pide nada', v.productos.length === 0 && v.eventos.length === 0, JSON.stringify(v.productos));

  const d = E.extra({ locacion: 15361, desde: '2026-12-01', hasta: '2026-12-15', eventos: [ev('2026-12-05', 'silver', 100)] });
  const t2 = d.todos.find(x => x.producto === 'Triage Vodka');
  prueba('dos semanas: lo típico es el doble', t2 && cerca(t2.tipico, 2 * tipTriage), t2 && t2.tipico);

  const f = E.extra({ locacion: 15361, desde: '2026-12-01', hasta: '2026-12-08',
    eventos: [ev('2026-11-30', 'silver', 100), ev('2026-12-08', 'silver', 100), ev('2026-12-07', 'silver', 50)] });
  const t3 = f.todos.find(x => x.producto === 'Triage Vodka');
  prueba('sólo cuentan los eventos dentro de la ventana (hasta sin incluir)', t3 && cerca(t3.eventos, triage / 2) && f.eventos.length === 1,
    JSON.stringify(t3) + ' ' + f.eventos.length);
}

grupo('2b · lo que se lleva UN evento (la pantalla TripleSeat, 2026-11-29)');
{
  const S = B.CONSUMO[15361].paquetes.silver;
  const d = E.delEvento && E.delEvento(15361, ev('2026-12-05', 'silver', 88));
  prueba('un Silver de 88: lo que suele llevarse, con sus invitados (no los de otro)', d && cerca(d.total, 88 * S.por100 / 100) &&
    cerca(d.productos[0].b, 88 * S.productos['Nino Ardevi Prosecco Extra Dry Veneto Vintage'] / 100) && d.productos[0].producto === 'Nino Ardevi Prosecco Extra Dry Veneto Vintage', JSON.stringify(d && d.productos.slice(0, 2)));
  const d30 = E.delEvento(15361, ev('2026-12-05', 'silver', 30));
  prueba('…y uno de 30, lo suyo', d30 && cerca(d30.total, 30 * S.por100 / 100), d30 && d30.total);
  prueba('vino y licor por separado (por el nombre)', d && d.vino > 0 && d.licor > 0 && cerca(d.vino + d.licor, d.productos.reduce((t, x) => t + x.b, 0)),
    d && [d.vino, d.licor].join());
  prueba('Triage Vodka es licor, el Prosecco y el Canyon Oaks vino', E.esLicor('Triage Vodka') && E.esLicor('KAMORA COFFEE LIQUEUR') && E.esLicor('Phillips Triple Sec') &&
    !E.esLicor('Nino Ardevi Prosecco Extra Dry Veneto Vintage') && !E.esLicor('Canyon Oaks Cabernet Sauvignon 1.5L'));
  prueba('sin paquete, o sin medir, null', E.delEvento(15361, ev('2026-12-05', null, 30)) === null && E.delEvento(22225, ev('2026-12-05', 'silver', 30)) === null);
  prueba('lo que incluye cada paquete, en palabras de la hoja', E.incluye(15361, 'silver') === 'Draught, house wine, house liquor' &&
    E.incluye(15361, 'consumo') === 'The host pays for what is poured' && E.incluye(15361, 'cash') === 'Each guest pays for their own drinks', E.incluye(15361, 'silver'));
}

grupo('3 · lo que no se sabe se dice, no se inventa');
{
  const r = E.extra({ locacion: 15361, desde: '2026-12-01', hasta: '2026-12-08',
    eventos: [ev('2026-12-04', null, 120), ev('2026-12-05', 'gold', 80)] });
  prueba('un bar sin reconocer va aparte, con sus invitados', r.sinMedir.length === 1 && r.sinMedir[0].invitados === 120, JSON.stringify(r.sinMedir));
  prueba('   y no suma botellas', !r.todos.some(x => x.de.some(d => d.dia === '2026-12-04')));
  prueba('el Gold sí suma', r.todos.some(x => x.de.some(d => d.dia === '2026-12-05')));
  const w = E.extra({ locacion: 15362, desde: '2026-12-01', hasta: '2026-12-08', eventos: [ev('2026-12-05', 'silver', 100)] });
  prueba("una locación sin cifras (Jockey) dice que no las tiene", w.estado === 'sinDatos' && !w.productos.length, JSON.stringify(w));
  const s = E.extra({ locacion: 15361, desde: '2026-12-01', hasta: '2026-12-08', eventos: [ev('2026-12-05', 'silver', 0)] });
  prueba('un evento sin invitados no suma', s.todos.every(x => x.eventos === 0));
}

grupo('3b · la semana es de lunes a domingo (Axel, 2026-12-02)');
{
  // Miércoles 2 de diciembre, con el ciclo hasta el domingo 6.
  const w = E.semana(0, { hoy: '2026-12-02', fin: '2026-12-06' });
  prueba('desde hoy hasta el domingo, sin el martes de la siguiente',
    w.desde === '2026-12-02' && w.hasta === '2026-12-07' && !('2026-12-08' >= w.desde && '2026-12-08' < w.hasta), JSON.stringify(w));
  prueba('las barras, de lunes a domingo', w.dias.length === 7 && w.dias[0] === '2026-11-30' && w.dias[6] === '2026-12-06', w.dias.join());
  const w1 = E.semana(1, { hoy: '2026-12-02', fin: '2026-12-06' });
  prueba('la siguiente, entera de lunes a domingo', w1.lunes === '2026-12-07' && w1.desde === '2026-12-07' && w1.hasta === '2026-12-14', JSON.stringify(w1));
  // El domingo con el conteo cerrado, el ciclo ya es la semana que viene.
  const wd = E.semana(0, { hoy: '2026-12-06', fin: '2026-12-13' });
  prueba('domingo con el conteo cerrado: la semana que viene', wd.desde === '2026-12-07' && wd.hasta === '2026-12-14', JSON.stringify(wd));
  // Sin el módulo del ciclo, el domingo del calendario.
  const wc = E.semana(0, { hoy: '2026-12-02' });
  prueba('sin el ciclo, el domingo del calendario', wc.hasta === '2026-12-07', JSON.stringify(wc));
  const lee = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
  prueba('la tarjeta, la pestaña y las dos pantallas la usan (ninguna cuenta 7 días)',
    /EP\.semana\(0\)/.test(lee('src/mobile-home.js')) && /EP\.semana\(k\)/.test(lee('src/mobile-home.js')) &&
    /EP\(\)\.semana\(0\)/.test(lee('src/mobile-tripleseat.js')) && /EP\(\)\.semana\(0\)/.test(lee('src/desk-tripleseat.js')) &&
    !/Next 7 days|next 7 days/.test(lee('src/mobile-home.js') + lee('src/mobile-tripleseat.js') + lee('src/desk-tripleseat.js') + lee('src/desk-home.js')));
}

grupo('4 · los próximos eventos: de la tabla que llena el servidor, nunca de TripleSeat');
(async () => {
  // Las filas de tripleseat_events (migración 050), como las guarda
  // lib/tripleseat-cron.js: snake_case, sin nombres.
  const fila = (o) => Object.assign({ ts_location: 15361, tipo: null, paquetes: [], sin_reconocer: 0, sin_lista: false, error: false, estado_detalle: null }, o);
  let tabla = [
    fila({ event_id: 1, dia: '2026-12-03', invitados: 80, estado: 'DEFINITE', paquetes: [{ clave: 'silver', nombre: 'Silver Open Bar', tipo: 'open', horas: 3 }], tipo: 'Rehearsal dinner' }),
    fila({ event_id: 2, dia: '2026-12-04', invitados: 50, estado: 'TENTATIVE', paquetes: [{ clave: 'gold', nombre: 'Gold Open Bar', tipo: 'open' }] }),
    fila({ event_id: 3, dia: '2026-12-05', invitados: 30, estado: 'DEFINITE' }),
    fila({ event_id: 4, dia: '2026-12-06', invitados: 90, estado: 'DEFINITE', sin_reconocer: 1 }),
    fila({ event_id: 5, dia: '2026-12-06', invitados: 40, estado: 'DEFINITE', error: true, estado_detalle: 429 }),
    fila({ event_id: 6, dia: '2026-12-07', invitados: 60, estado: 'DEFINITE', paquetes: [
      { clave: 'consumo', nombre: 'Consumption Bar', tipo: 'consumo' }, { clave: 'gold', nombre: 'Gold Open Bar', tipo: 'open', horas: 2 }] }),
    fila({ event_id: 7, ts_location: 22225, dia: '2026-12-03', invitados: 70, estado: 'DEFINITE', paquetes: [{ clave: 'silver', nombre: 'Silver Open Bar', tipo: 'open' }] })];
  let sync = { id: 1, fetched_at: '2026-12-01T11:00:05Z', ok: true }, fallaLectura = null;
  const lecturas = [], llamadas = [];
  window.BarStockRest = { leerTodo: async (ruta) => {
    lecturas.push(ruta);
    if (fallaLectura) throw new Error(fallaLectura);
    if (/^tripleseat_sync/.test(ruta)) return sync ? [sync] : [];
    const q = new URLSearchParams(ruta.split('?')[1]);
    const loc = Number(q.get('ts_location').replace('eq.', ''));
    const [de, a] = q.getAll('dia').map(x => x.replace(/^(gte|lt)\./, ''));
    return tabla.filter(f => f.ts_location === loc && f.dia >= de && f.dia < a);
  } };
  window.BarStockDevPanel = { llamar: async (prov, accion, params) => { llamadas.push({ prov, accion, params }); return { ok: true }; } };
  window.BARSTOCK_CONFIG = { LOCATION_NAME: 'The Crown Tavern' };
  E._espera = 0;
  const r = await E.proximos({ dias: 14, hoy: '2026-12-01' });
  prueba('lee la tabla de la locación de TripleSeat del restaurante, de hoy a 14 días', lecturas.some(x => /^tripleseat_events\?ts_location=eq\.15361&dia=gte\.2026-12-01&dia=lt\.2026-12-15/.test(x)), lecturas.join(' | '));
  // Axel, 2026-12-02: cada aparato le preguntaba a TripleSeat, con una
  // petición por evento, y TripleSeat contestó 429 a todos.
  prueba('NUNCA le pregunta a TripleSeat', llamadas.length === 0, JSON.stringify(llamadas));
  prueba('sólo los de su locación', !r.eventos.some(e => e.id === 7));
  prueba('dice cuándo leyó el SERVIDOR (no este aparato)', r.leido === '2026-12-01T11:00:05Z' && r.cargaFallo === null, JSON.stringify({ leido: r.leido, f: r.cargaFallo }));
  prueba('sólo DEFINITE', r.estado === 'listo' && !r.eventos.some(e => e.id === 2), JSON.stringify(r.eventos.map(e => e.id)));
  prueba('cada uno con su paquete; el open bar manda sobre el consumo', (r.eventos.find(e => e.id === 6) || {}).paquete &&
    r.eventos.find(e => e.id === 6).paquete.clave === 'gold' && r.eventos.find(e => e.id === 1).paquete.horas === 3, JSON.stringify(r.eventos));
  prueba('un bar sin reconocer se queda, sin paquete y marcado', (r.eventos.find(e => e.id === 4) || {}).paquete === null &&
    r.eventos.find(e => e.id === 4).sinReconocer === true, JSON.stringify(r.eventos.find(e => e.id === 4)));
  prueba('sin bebida no es un evento de bar: se cuenta aparte', !r.eventos.some(e => e.id === 3) && r.sinBar === 1, r.sinBar);
  prueba('lo que TripleSeat no dio se cuenta aparte, con su código', !r.eventos.some(e => e.id === 5) && r.sinDetalle === 1, r.sinDetalle);
  const fl = E.sinLeer && E.sinLeer(r, '2026-12-01', '2026-12-08');
  prueba('lo no leído se dice: cuántos y que TripleSeat está limitando (429)', !!fl && fl.n === 1 && fl.codigo === 429 &&
    /1 event couldn't be read: TripleSeat is limiting requests \(429\)/.test(fl.frase), JSON.stringify(fl));
  prueba('   sólo en su semana o su día', E.sinLeer(r, '2026-12-08', '2026-12-15') === null && E.sinLeer(r, null, null, '2026-12-06') && E.sinLeer(r, null, null, '2026-12-05') === null);
  const tarjetas = ['src/mobile-home.js', 'src/desk-home.js', 'src/mobile-tripleseat.js', 'src/desk-tripleseat.js'].filter(f => !/sinLeer/.test(fs.readFileSync(path.join(__dirname, '..', f), 'utf8')));
  prueba('   y lo dicen la tarjeta y la pantalla de TripleSeat, en el teléfono y en el escritorio', !tarjetas.length, tarjetas.join(', '));
  prueba('sin nombres ni textos: id, día, invitados, paquete y el tipo que da el servidor', r.eventos.every(e => Object.keys(e).every(k => ['id', 'dia', 'invitados', 'paquete', 'sinReconocer', 'tipo'].includes(k))) &&
    !/Smith/.test(JSON.stringify(r.eventos)), JSON.stringify(Object.keys(r.eventos[0] || {})));
  const e1 = r.eventos.find(e => e.id === 1) || {};
  prueba('el tipo pasa tal cual (2026-12-01)', e1.tipo === 'Rehearsal dinner', JSON.stringify(e1));
  prueba('   sin él (un servidor de antes), null', (r.eventos.find(e => e.id === 6) || {}).tipo === null);

  lecturas.length = 0;
  const r2 = await E.proximos({ dias: 14, hoy: '2026-12-01' });
  prueba('la segunda vez sale de lo ya leído (sin volver a leer)', lecturas.length === 0 && r2.eventos.length === r.eventos.length, String(lecturas.length));

  // Refresh: la carga del servidor (lib/tripleseat-cron.js) y se olvida lo leído.
  const rf = await E.refrescar();
  prueba('Refresh pide la carga al servidor (la acción refrescar) y vuelve a leer la tabla', llamadas.length === 1 && llamadas[0].prov === 'tripleseat' &&
    llamadas[0].accion === 'refrescar' && !!rf, JSON.stringify(llamadas));
  await E.proximos({ dias: 14, hoy: '2026-12-01' });
  prueba('   tras Refresh se lee otra vez', lecturas.length > 0, String(lecturas.length));

  window.BARSTOCK_CONFIG = { LOCATION_NAME: 'Harvest Seasonal' };
  lecturas.length = 0;
  const h = await E.proximos({ dias: 14, hoy: '2026-12-01' });
  prueba('una locación sin TripleSeat lo dice y no lee nada', h.estado === 'sinLocacion' && lecturas.length === 0, JSON.stringify(h));

  window.BARSTOCK_CONFIG = { LOCATION_NAME: 'Jockey Tavern' };
  fallaLectura = 'permission denied for table tripleseat_events';
  const x = await E.proximos({ dias: 14, hoy: '2026-12-01' });
  prueba('si la tabla no se lee, dice lo que contestó, no "no hay eventos"', x.estado === 'error' && /permission denied/.test(x.error) && !x.eventos, JSON.stringify(x));
  fallaLectura = null;
  E._olvidar(); sync = null;
  const nunca = await E.proximos({ dias: 14, hoy: '2026-12-01' });
  prueba('sin ninguna carga del servidor, lo dice (no "no hay eventos")', nunca.estado === 'error' && /not been loaded/.test(nunca.error), JSON.stringify(nunca));
  E._olvidar(); sync = { id: 1, fetched_at: '2026-12-01T11:00:05Z', intento_at: '2026-12-01T15:00:00Z', ok: false, error: 'TripleSeat did not accept the login (401).' };
  window.BARSTOCK_CONFIG = { LOCATION_NAME: 'The Crown Tavern' };
  const vieja = await E.proximos({ dias: 14, hoy: '2026-12-01' });
  prueba('la última carga falló: enseña lo de la buena, con su hora, y lo que contestó', vieja.estado === 'listo' && vieja.eventos.length === r.eventos.length &&
    vieja.leido === '2026-12-01T11:00:05Z' && /401/.test(vieja.cargaFallo || ''), JSON.stringify({ l: vieja.leido, f: vieja.cargaFallo }));

  grupo('5 · el correo del lunes: Events this week (lámina 1C)');
  {
    const M = require(path.join(RAIZ, 'lib/morning-report.js'));
    const SEM = { lunes: '2026-11-23', cargados: 7, total: { dinero: 24310, normalDinero: 22509 }, top: [], plan: [] };
    const base = { local: 'The Crown Tavern', hoy: '2026-11-30', agotan: [], prevision: 'ok' };
    const texto = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&middot;/g, '·').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
    const EV = { eventos: [{ dia: '2026-12-04', paquete: 'Silver Open Bar', invitados: 88 }, { dia: '2026-12-05', paquete: 'Gold Open Bar', invitados: 45 },
      { dia: '2026-12-06', paquete: null, invitados: 30 }],
      extra: [{ producto: 'Triage Vodka', n: 2 }, { producto: 'Nino Ardevi Prosecco Extra Dry Veneto Vintage', n: 2 }], medido: true };
    const t = texto(M.armar(Object.assign({}, base, { semanal: Object.assign({}, SEM, { eventos: EV }) })).html);
    prueba('el semanal lleva "Events this week" con cuántos y cuántos invitados', /Events this week/.test(t) && /3 events with a bar, 163 guests/.test(t), t.slice(t.indexOf('Events'), t.indexOf('Events') + 200));
    prueba('…cada uno con su día, su paquete y sus invitados', /Fri Dec 4 Silver Open Bar 88/.test(t) && /Sun Dec 6 Bar not recognized 30/.test(t), t.slice(t.indexOf('Events'), t.indexOf('Events') + 300));
    prueba('…y lo que hay que pedir por encima de lo de siempre', /Order on top of the usual: Triage Vodka 2 · Nino Ardevi Prosecco Extra Dry Veneto Vintage 2/.test(t), t.slice(t.indexOf('Order on top'), t.indexOf('Order on top') + 140));
    prueba('…después de lo que suele dar la semana (el orden de la lámina)', t.indexOf('Events this week') > t.indexOf('Last week'));
    const t2 = texto(M.armar(Object.assign({}, base, { semanal: Object.assign({}, SEM, { eventos: Object.assign({}, EV, { extra: [] }) }) })).html);
    prueba('una semana de eventos normal lo dice: la orden de siempre los cubre', /the usual order already covers them/.test(t2), t2.slice(t2.indexOf('Events'), t2.indexOf('Events') + 200));
    const t3 = texto(M.armar(Object.assign({}, base, { semanal: Object.assign({}, SEM, { eventos: Object.assign({}, EV, { extra: [], medido: false }) }) })).html);
    prueba('sin cifras para la locación lo dice, sin inventar botellas', /not measured for this location yet/.test(t3) && !/Order on top/.test(t3), t3.slice(t3.indexOf('Events'), t3.indexOf('Events') + 240));
    const t4 = texto(M.armar(Object.assign({}, base, { semanal: Object.assign({}, SEM, { eventos: { error: 'TripleSeat contestó 500 a la búsqueda.' } }) })).html);
    prueba('si TripleSeat falló, lo dice con lo que contestó', /Events this week/.test(t4) && /TripleSeat contestó 500/.test(t4), t4.slice(t4.indexOf('Events'), t4.indexOf('Events') + 200));
    const t5 = texto(M.armar(Object.assign({}, base, { semanal: Object.assign({}, SEM, { eventos: { eventos: [], extra: [], medido: true } }) })).html);
    prueba('una semana sin eventos: sin bloque', !/Events this week/.test(t5));
    const t6 = texto(M.armar(Object.assign({}, base, { semanal: SEM })).html);
    prueba('sin el dato (Harvest, sin TripleSeat): sin bloque', !/Events this week/.test(t6));
    const sucio = M.limpiar(Object.assign({}, base, { semanal: Object.assign({}, SEM, { eventos: { eventos: [{ dia: 'x', paquete: '<b>', invitados: 'mucho' }],
      extra: [{ producto: 'A', n: 0 }, { producto: 'B', n: 3, nota: 'algo' }], medido: true, cliente: 'Smith' } }) }));
    prueba('lo que llega se limpia: días válidos, n ≥ 1, sin claves de más', sucio.semanal.eventos.eventos.length === 0 &&
      JSON.stringify(sucio.semanal.eventos.extra) === '[{"producto":"B","n":3}]' && !('cliente' in sucio.semanal.eventos), JSON.stringify(sucio.semanal.eventos));
  }

  grupo('6 · en el servidor, el correo lee la misma tabla');
  {
    const C = require(path.join(RAIZ, 'lib/morning-cron.js'));
    const i = (m) => C.MODULOS.indexOf(m);
    prueba('el correo carga rest-paginado, bar-packages y eventos-pedido antes de morning-report', i('rest-paginado') >= 0 && i('bar-packages') >= 0 &&
      i('eventos-pedido') > i('bar-packages') && i('eventos-pedido') < i('morning-report'), C.MODULOS.join(','));
    const fuente = fs.readFileSync(path.join(RAIZ, 'lib/morning-cron.js'), 'utf8');
    prueba('…y ya no le pregunta a TripleSeat (sin BarStockDevPanel ni eventosServidor)', !/BarStockDevPanel|eventosServidor/.test(fuente.replace(/\/\/.*$/gm, '')));
    const vj = JSON.parse(fs.readFileSync(path.join(RAIZ, 'vercel.json'), 'utf8'));
    const hora = (re) => { const c = vj.crons.filter(x => re.test(x.path)).map(x => x.schedule.split(' ')); return c.map(([m, h]) => Number(h) * 60 + Number(m)); };
    prueba('la carga de TripleSeat corre ANTES que el correo de la mañana', Math.max(...hora(/provider=tripleseat&cron=sync/)) < Math.min(...hora(/provider=report/)),
      JSON.stringify(vj.crons.map(c => c.path + ' ' + c.schedule)));
  }

  const html = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
  const i = (f) => html.indexOf('src/' + f + '?v=');
  prueba('index.html carga bar-packages y eventos-pedido después de dev-panel', i('dev-panel.js') > 0 && i('bar-packages.js') > i('dev-panel.js') &&
    i('eventos-pedido.js') > i('bar-packages.js'), [i('dev-panel.js'), i('bar-packages.js'), i('eventos-pedido.js')].join());
  prueba('…y después de rest-paginado, con el que lee la tabla', i('rest-paginado.js') > 0 && i('rest-paginado.js') < i('eventos-pedido.js'));

  console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
  process.exit(mal ? 1 : 0);
})();
