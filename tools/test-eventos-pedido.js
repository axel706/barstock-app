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

const ev = (dia, clave, invitados) => ({ id: dia + clave, dia, invitados, paquete: clave ? { clave, nombre: clave } : null });

grupo('2 · lo de más: lo de los eventos menos una semana típica');
{
  const C = B.CONSUMO[15361];
  const sem = C.dias / 7;
  const tipTriage = C.paquetes.silver.invitados * C.paquetes.silver.productos['Triage Vodka'] / 100 / sem;
  const r = E.extra({ locacion: 15361, desde: '2026-12-01', hasta: '2026-12-08', eventos: [ev('2026-12-05', 'silver', 100)] });
  const t = (r.todos || []).find(x => x.producto === 'Triage Vodka');
  prueba('un Silver de 100: Triage Vodka pide 2.83 por los eventos', t && cerca(t.eventos, 2.83), JSON.stringify(t));
  prueba('   menos lo de una semana típica', t && cerca(t.tipico, tipTriage), t && t.tipico + ' vs ' + tipTriage);
  prueba('   y lo de más es la diferencia', t && cerca(t.extra, 2.83 - tipTriage), JSON.stringify(t));
  prueba('   y dice de qué evento sale', t && t.de.length === 1 && t.de[0].dia === '2026-12-05' && cerca(t.de[0].botellas, 2.83), JSON.stringify(t && t.de));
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
  prueba('sólo cuentan los eventos dentro de la ventana (hasta sin incluir)', t3 && cerca(t3.eventos, 2.83 / 2) && f.eventos.length === 1,
    JSON.stringify(t3) + ' ' + f.eventos.length);
}

grupo('3 · lo que no se sabe se dice, no se inventa');
{
  const r = E.extra({ locacion: 15361, desde: '2026-12-01', hasta: '2026-12-08',
    eventos: [ev('2026-12-04', null, 120), ev('2026-12-05', 'gold', 80)] });
  prueba('un bar sin reconocer va aparte, con sus invitados', r.sinMedir.length === 1 && r.sinMedir[0].invitados === 120, JSON.stringify(r.sinMedir));
  prueba('   y no suma botellas', !r.todos.some(x => x.de.some(d => d.dia === '2026-12-04')));
  prueba('el Gold sí suma', r.todos.some(x => x.de.some(d => d.dia === '2026-12-05')));
  const w = E.extra({ locacion: 22225, desde: '2026-12-01', hasta: '2026-12-08', eventos: [ev('2026-12-05', 'silver', 100)] });
  prueba("una locación sin cifras (Will's & Bill's) dice que no las tiene", w.estado === 'sinDatos' && !w.productos.length, JSON.stringify(w));
  const s = E.extra({ locacion: 15361, desde: '2026-12-01', hasta: '2026-12-08', eventos: [ev('2026-12-05', 'silver', 0)] });
  prueba('un evento sin invitados no suma', s.todos.every(x => x.eventos === 0));
}

grupo('4 · los próximos eventos de TripleSeat');
(async () => {
  const llamadas = [];
  const paginas = {
    1: { ok: true, paginas: 2, eventos: [
      { id: 1, dia: '2026-12-03', invitados: 80, estado: 'DEFINITE', paquetes: [{ clave: 'silver', nombre: 'Silver Open Bar', tipo: 'open', horas: 3 }], sinReconocer: 0 },
      { id: 2, dia: '2026-12-04', invitados: 50, estado: 'TENTATIVE', paquetes: [{ clave: 'gold', nombre: 'Gold Open Bar', tipo: 'open' }], sinReconocer: 0 },
      { id: 3, dia: '2026-12-05', invitados: 30, estado: 'DEFINITE', paquetes: [], sinReconocer: 0 }] },
    2: { ok: true, paginas: 2, eventos: [
      { id: 4, dia: '2026-12-06', invitados: 90, estado: 'DEFINITE', paquetes: [], sinReconocer: 1 },
      { id: 5, dia: '2026-12-06', invitados: 40, estado: 'DEFINITE', error: true, estadoDetalle: 429, paquetes: [], sinReconocer: 0 },
      { id: 6, dia: '2026-12-07', invitados: 60, estado: 'DEFINITE', paquetes: [
        { clave: 'consumo', nombre: 'Consumption Bar', tipo: 'consumo' }, { clave: 'gold', nombre: 'Gold Open Bar', tipo: 'open', horas: 2 }], sinReconocer: 0 }] }
  };
  window.BarStockDevPanel = { llamar: async (prov, accion, params) => { llamadas.push({ prov, accion, params }); return paginas[params.page || 1]; } };
  window.BARSTOCK_CONFIG = { LOCATION_NAME: 'The Crown Tavern' };
  E._espera = 0;
  const r = await E.proximos({ dias: 14, hoy: '2026-12-01' });
  prueba('lee de la locación de TripleSeat del restaurante, de hoy a 14 días', llamadas.length && llamadas[0].prov === 'tripleseat' &&
    llamadas[0].accion === 'eventos' && llamadas[0].params.location_id === 15361 && llamadas[0].params.event_start_date === '2026-12-01' &&
    llamadas[0].params.event_end_date === '2026-12-15', JSON.stringify(llamadas[0]));
  prueba('   y todas las páginas', llamadas.length === 2 && llamadas[1].params.page === 2, String(llamadas.length));
  prueba('sólo DEFINITE', r.estado === 'listo' && !r.eventos.some(e => e.id === 2), JSON.stringify(r.eventos.map(e => e.id)));
  prueba('cada uno con su paquete; el open bar manda sobre el consumo', (r.eventos.find(e => e.id === 6) || {}).paquete &&
    r.eventos.find(e => e.id === 6).paquete.clave === 'gold' && r.eventos.find(e => e.id === 1).paquete.horas === 3, JSON.stringify(r.eventos));
  prueba('un bar sin reconocer se queda, sin paquete y marcado', (r.eventos.find(e => e.id === 4) || {}).paquete === null &&
    r.eventos.find(e => e.id === 4).sinReconocer === true, JSON.stringify(r.eventos.find(e => e.id === 4)));
  prueba('sin bebida no es un evento de bar: se cuenta aparte', !r.eventos.some(e => e.id === 3) && r.sinBar === 1, r.sinBar);
  prueba('lo que TripleSeat no dio se cuenta aparte, con su código', !r.eventos.some(e => e.id === 5) && r.sinDetalle === 1, r.sinDetalle);
  prueba('sin nombres ni textos: sólo id, día, invitados y paquete', r.eventos.every(e => Object.keys(e).every(k => ['id', 'dia', 'invitados', 'paquete', 'sinReconocer'].includes(k))),
    JSON.stringify(Object.keys(r.eventos[0] || {})));

  llamadas.length = 0;
  const r2 = await E.proximos({ dias: 14, hoy: '2026-12-01' });
  prueba('la segunda vez sale de lo ya leído (sin volver a pedir)', llamadas.length === 0 && r2.eventos.length === r.eventos.length, String(llamadas.length));

  window.BARSTOCK_CONFIG = { LOCATION_NAME: 'Harvest Seasonal' };
  const h = await E.proximos({ dias: 14, hoy: '2026-12-01' });
  prueba('una locación sin TripleSeat lo dice y no llama', h.estado === 'sinLocacion' && llamadas.length === 0, JSON.stringify(h));

  window.BARSTOCK_CONFIG = { LOCATION_NAME: 'Jockey Tavern' };
  window.BarStockDevPanel = { llamar: async () => ({ ok: false, error: 'TripleSeat contestó 500 a la búsqueda.' }) };
  const x = await E.proximos({ dias: 14, hoy: '2026-12-01' });
  prueba('si falla, dice lo que contestó, no "no hay eventos"', x.estado === 'error' && /500/.test(x.error) && !x.eventos, JSON.stringify(x));

  const html = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
  const i = (f) => html.indexOf('src/' + f + '?v=');
  prueba('index.html carga bar-packages y eventos-pedido después de dev-panel', i('dev-panel.js') > 0 && i('bar-packages.js') > i('dev-panel.js') &&
    i('eventos-pedido.js') > i('bar-packages.js'), [i('dev-panel.js'), i('bar-packages.js'), i('eventos-pedido.js')].join());

  console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
  process.exit(mal ? 1 : 0);
})();
