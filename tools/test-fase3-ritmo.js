#!/usr/bin/env node
// Fase 3 del plan de aprendizaje (Axel, 2026-12-14: "Sí, constrúyela").
// Lo que tiene que ser verdad:
//   1. La migración 059 sólo crea busy_weeks y la vista weekly_usage: no
//      toca otras tablas ni entra en Realtime.
//   2. Las cuentas de ritmo.js: el ritmo de un proveedor, lo de más en lo
//      que se quedó corto, lo fuera del ciclo, las busy weeks dentro de
//      una orden y lo medido después con los conteos.
//   3. Las pantallas lo enseñan sin cambiar una cantidad sola: Delivery
//      (línea de ritmo y aviso), la orden del proveedor (+ N y la caja de
//      busy weeks) y Pour·IQ (chip Off-cycle).
//   4. Nada de Realtime en lo nuevo, y todo funciona sin Toast,
//      MarginEdge ni TripleSeat.

const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const RAIZ = path.join(__dirname, '..');
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

(async () => {

grupo('la migración 059');
{
  const sql = leer('database/migrations/059_busy_weeks.sql').replace(/--.*$/gm, '');
  prueba('crea busy_weeks, una semana por locación',
    /create table if not exists public\.busy_weeks/.test(sql) && /unique \(location_id, week_start\)/.test(sql));
  prueba('el % entre 0 y 300, 20 por defecto', /lift_pct\s+integer\s+not null default 20 check \(lift_pct between 0 and 300\)/.test(sql));
  prueba('RLS encendido', /alter table public\.busy_weeks enable row level security/.test(sql));
  prueba('la vista weekly_usage respeta el RLS de quien la lee', /create or replace view public\.weekly_usage\s+with \(security_invoker = true\)/.test(sql));
  prueba('no entra en la publicación de Realtime', !/publication|supabase_realtime/i.test(sql));
  const escribe = (sql.match(/\b(insert\s+into|update|delete\s+from|alter\s+table|drop\s+table|truncate)\s+(public\.)?(\w+)/gi) || [])
    .filter(x => !/busy_weeks/i.test(x) && !/^update\s+using$/i.test(x));
  prueba('no escribe ni cambia ninguna otra tabla', escribe.length === 0, escribe.join(' | '));
}

// ritmo.js en un navegador de mentira, con un perfil de la noche falso.
const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/', runScripts: 'outside-only' });
const w = dom.window;
w.eval(leer('src/ritmo.js'));
const R = w.BarStockRitmo;
const HOY = Date.parse('2026-12-14T15:00:00Z');

grupo('1 · el ritmo de un proveedor');
{
  const p = { proveedores: [
    { prov: 'SOUTHERN', ordenes: 4, dia_orden: 'Mon', cada_semanas: 2 },
    { prov: 'BREAKTHRU', ordenes: 6, dia_orden: 'Tue', cada_semanas: 1 },
    { prov: 'KAMORA', ordenes: 2, dia_orden: 'Wed', cada_semanas: null }
  ] };
  const s = R.ritmoDe(p, 'Southern', 2), s1 = R.ritmoDe(p, 'Southern', 1);
  prueba('coincide con el ciclo puesto', s.estado === 'ok' && R.textoRitmo(s) === '✓ Matches: ordered every 2 weeks, Mondays', R.textoRitmo(s));
  prueba('si no coincide, lo dice', s1.estado === 'distinto' && R.textoRitmo(s1) === 'You order it every 2 weeks', R.textoRitmo(s1));
  const k = R.ritmoDe(p, 'Kamora', 1);
  prueba('con menos de 3 órdenes no opina', k.estado === 'pocas' && R.textoRitmo(k) === 'Not enough orders yet to check');
  prueba('un proveedor sin órdenes tampoco', R.ritmoDe(p, 'Nadie', 1).estado === 'pocas');
  prueba('Keep lo esconde hasta que cambie', !R.mantenido('Southern', s1) && (R.mantener('Southern', s1), R.mantenido('Southern', s1)) &&
    !R.mantenido('Southern', Object.assign({}, s1, { cada: 3 })));
}

grupo('2 · más reserva en lo que se quedó corto');
{
  const p = { compras: [
    { d: '2026-12-09', producto: 'Pistachio  Liqueur', cant: 6, quedaria: -2, casa: 'SOUTHERN', motivo: 'no_alcanzaba' },
    { d: '2026-11-25', producto: 'pistachio liqueur', cant: 1, quedaria: -1.5, casa: 'SOUTHERN', motivo: 'no_alcanzaba' },
    { d: '2026-12-10', producto: 'Tito’s', cant: 3, casa: 'SOUTHERN', motivo: 'alcanzaba' },
    { d: '2026-12-10', producto: 'Kamora', cant: 2, quedaria: -1, casa: 'BREAKTHRU', motivo: 'no_alcanzaba' },
    { d: '2026-09-01', producto: 'Old one', cant: 5, quedaria: -3, casa: 'SOUTHERN', motivo: 'no_alcanzaba' }
  ] };
  const m = R.colchonExtra(p, 'Southern', HOY);
  const x = m.get('pistachio liqueur');
  prueba('sólo lo que no llegaba al camión de ESE proveedor, 8 semanas', m.size === 1 && !!x, [...m.keys()].join(', '));
  prueba('lo de más es lo que faltó de media cada vez, no lo comprado (2 y 1 en 2 veces → 2)', x && x.n === 2 && x.veces === 2 && x.unidades === 3);
  prueba('la frase cuenta las veces y la última',
    R.textoColchon(x, 'SOUTHERN') === 'Extra cushion: it ran short 2 times before its Southern order arrived. The last time, about 2 were missing, and 6 were bought between orders on Wed Dec 9.',
    R.textoColchon(x, 'SOUTHERN'));
  const una = R.colchonExtra({ compras: [p.compras[0]] }, 'Southern', HOY).get('pistachio liqueur');
  prueba('…y con una sola vez, como en la lámina',
    R.textoColchon(una, 'SOUTHERN') === 'Extra cushion: it ran short before the last Southern order arrived. About 2 were missing, and 6 were bought between orders on Wed Dec 9.');
  prueba('el nombre se compara como lo guarda el perfil', R.norm(' Tito’s   Vodka ') === "tito's vodka");
}

grupo('4 · fuera del ciclo (Pour·IQ)');
{
  const p = { compras: [
    { d: '2026-12-01', producto: 'Aperol', cant: 1, motivo: 'no_alcanzaba' },
    { d: '2026-12-08', producto: 'Aperol', cant: 2, motivo: 'alcanzaba' },
    { d: '2026-12-08', producto: 'Aperol', cant: 1, motivo: 'alcanzaba' },
    { d: '2026-12-10', producto: 'Campari', cant: 1, motivo: 'alcanzaba' },
    { d: '2026-12-10', producto: 'Campari', cant: 1, motivo: 'alcanzaba' },
    { d: '2026-10-01', producto: 'Campari', cant: 1, motivo: 'alcanzaba' }
  ] };
  const f = R.fueraDeCiclo(p, HOY);
  const a = f.get('aperol');
  prueba('2 días o más en 4 semanas', f.size === 1 && a && a.veces === 2 && a.unidades === 4 && a.faltas === 1, JSON.stringify([...f]));
  prueba('varias compras el mismo día cuentan una (Campari no entra)', !f.has('campari'));
}

grupo('3 · busy weeks dentro de una orden');
{
  const lista = [{ id: 1, name: 'Christmas week', week_start: '2026-12-21', lift_pct: 20 },
                 { id: 2, name: 'Slow', week_start: '2026-12-28', lift_pct: 0 }];
  const v = R.enVentana(lista, '2026-12-16', '2026-12-30');
  prueba('la semana entera cae en la ventana (7 días)', v.length === 1 && v[0].dias === 7 && v[0].pct === 20 && v[0].ws === '2026-12-21', JSON.stringify(v));
  const media = R.enVentana(lista, '2026-12-16', '2026-12-24');
  prueba('una parte: sólo los días dentro', media.length === 1 && media[0].dias === 3);
  prueba('fuera de la ventana: nada', R.enVentana(lista, '2026-12-01', '2026-12-14').length === 0);
  prueba('lo de más: semana × días/7 × %', Math.abs(R.extraFiesta(10, v) - 2) < 1e-9 && Math.abs(R.extraFiesta(7, media) - 0.6) < 1e-9);
  prueba('sin consumo semanal: 0', R.extraFiesta(0, v) === 0);
  prueba('los textos de la semana', R.semanaTxt('2026-12-21') === 'Dec 21 – 27' && R.semanaTxt('2026-12-28') === 'Dec 28 – Jan 3');
  prueba('el lunes de un día', R.lunesDe('2026-12-24') === '2026-12-21' && R.lunesDe('2026-12-21') === '2026-12-21');
}

grupo('3 · lo medido después con los conteos');
{
  const uso = [
    { ws: '2025-11-24', used: 100 }, { ws: '2025-12-01', used: 100 }, { ws: '2025-12-08', used: 100 },
    { ws: '2025-12-15', used: 100 }, { ws: '2025-12-22', used: 130 }
  ];
  const m = R.medida(uso, '2025-12-22');
  prueba('cuánto más que la media de las 4 contadas antes', m && m.pct === 30 && m.base === 100, JSON.stringify(m));
  prueba('sin 4 semanas antes no mide', R.medida(uso, '2025-12-15') === null);
  const lista = [{ name: 'Christmas Week', week_start: '2025-12-22', lift_pct: 20 }];
  prueba('el año siguiente propone lo medido', R.sugeridoPara('christmas week', lista, uso, '2026-12-14') === 30);
  prueba('un nombre nuevo no propone nada', R.sugeridoPara('Super Bowl', lista, uso, '2026-12-14') === null);
}

grupo('3 · sin la migración 059 no se rompe nada');
{
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://db.test', SUPABASE_KEY: 'k' };
  w.BarStockInventoryCloud = { fetchLocationId: async () => 'loc-1' };
  const pedidos = [];
  w.fetch = async (u) => { pedidos.push(u); return { ok: false, status: 404, text: async () => '' }; };
  const s = await R.semanas({ forzar: true });
  prueba('lee busy_weeks de la locación', pedidos[0] && /\/rest\/v1\/busy_weeks\?location_id=eq\.loc-1/.test(pedidos[0]));
  prueba('404 → lista vacía y lo dice', Array.isArray(s) && s.length === 0 && R.sinTabla() === true);
  w.close();
}

grupo('las pantallas');
{
  const set = leer('src/mobile-settings.js');
  prueba('Delivery: una línea de ritmo bajo cada proveedor', /m-rit m-rit-/.test(set) && /textoRitmo/.test(set));
  prueba('Delivery: el aviso con Keep y Set', /m-rit-aviso/.test(set) && /data-rit-keep/.test(set) && /data-rit-set/.test(set));
  prueba('Delivery: la fila Busy weeks abre su pantalla', /data-busy/.test(set) && /BarStockMobileBusy/.test(set));
  const busy = leer('src/mobile-busy.js');
  prueba('Busy weeks: botón fijo sobre el menú (msSave) y su hoja', /id="msSave"/.test(busy) && /Add a busy week/.test(busy) && /mSheet/.test(busy));
  prueba('Busy weeks: avisa si falta la migración', /one-time database update/.test(busy));
  const ord = leer('src/mobile-orders.js');
  prueba('la orden: + N for la semana y + N extra cushion', /m-ord-fi/.test(ord) && /extra cushion: it ran short/.test(ord) && /diaLargo\(cu\.ultima\.d\)/.test(ord));
  prueba('la orden: la caja de busy weeks con Add all', /m-ord-fi-b/.test(ord) && /fiestasHtml/.test(ord) && /data-evtodo/.test(ord));
  prueba('la orden: nada cambia una cantidad solo (sigue con Use / Add)', !/\.cantidad\s*=\s*[^=]*_fiN|_cuN[^;]*guardar/.test(ord));
  const pq = leer('src/mobile-pouriq.js');
  prueba('Pour·IQ: chip Off-cycle y su filtro', /mpq-offc/.test(pq) && /data-v="OFF"/.test(pq) && /fueraDeCiclo/.test(pq));
  prueba('Pour·IQ: la señal Off-cycle N×', /clase \+ ' off">Off-cycle ' \+ f\.veces/.test(pq));
  const sug = leer('src/sugerencia.js');
  prueba('la sugerencia sólo añade su consumo semanal', /semanal: Number\(dem\.semanal\) \|\| 0/.test(sug));
  const html = leer('index.html');
  const i = (f) => html.indexOf('src/' + f + '?v=');
  prueba('index.html carga ritmo.js tras perfil.js y mobile-busy.js tras mobile-settings.js',
    i('ritmo.js') > i('perfil.js') && i('perfil.js') > 0 && i('mobile-busy.js') > i('mobile-settings.js') && i('mobile-settings.js') > 0);
}

grupo('el teléfono: nada encimado');
{
  const css = leer('styles/mobile-app.css');
  const ultimo = css.slice(css.lastIndexOf('@media (max-width: 640px)'));
  prueba('todo lo nuevo va dentro del bloque del teléfono', /\.m-rit-aviso/.test(ultimo) && /\.m-bw-pct/.test(ultimo) && /\.mpq-offc/.test(ultimo));
  prueba('el texto largo se parte en líneas', /white-space:\s*normal/.test(ultimo));
  prueba('el % de la derecha no se encoge', /\.m-bw-pct[^}]*flex:\s*0 0 auto/.test(ultimo));
}

grupo('sin Realtime, sin Toast, MarginEdge ni TripleSeat');
{
  for (const f of ['src/ritmo.js', 'src/mobile-busy.js']) {
    const s = leer(f).replace(/\/\/.*$/gm, '');
    prueba(f + ': sin Realtime', !/realtime|channel\(|\.subscribe\(/i.test(s));
    prueba(f + ': no depende de Toast, MarginEdge ni TripleSeat', !/toast|marginedge|tripleseat/i.test(s));
  }
}

console.log('\n' + (mal ? mal + ' MAL' : 'todo bien') + '   ·   ' + (ok + mal) + ' comprobaciones');
process.exit(mal ? 1 : 0);
})();
