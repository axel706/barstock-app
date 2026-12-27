#!/usr/bin/env node
/*
 * ── Un producto, varios tamaños (src/tamanos.js) ─────────────────────
 *
 * Axel, 2026-12-27: "el conteo sumar a un solo producto, no sumar una de
 * 750 y tener otro código para una de 1 litro". Lo que se protege:
 *   1. Sin la tabla (migración 065) la app es la de siempre.
 *   2. Un fallo que no dice "no está" no borra lo que ya se sabía.
 *   3. El que se ordena va primero y es la unidad; sin él no hay botones.
 *   4. Una escritura negada no se da por guardada (RLS contesta "bien").
 *   5. La línea punteada de un tamaño no sale sobre otro.
 *
 * Datos inventados.  node tools/test-tamanos.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const leer = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let ok = 0, mal = 0;
function prueba(n, c, d) { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (d !== undefined ? '   → ' + JSON.stringify(d) : '')); } }
const grupo = t => console.log('\n' + t);
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function montar({ estado = 200, filas = [], codigos = [], disco = {}, negar = false } = {}) {
  const w = { console: { warn() {}, log() {} }, Promise, Map, Set, JSON, Math, Date, isFinite, Object, Array, Number, String, encodeURIComponent };
  w.window = w;
  w.localStorage = { getItem: k => (k in disco ? disco[k] : null), setItem: (k, v) => { disco[k] = String(v); }, removeItem: k => { delete disco[k]; } };
  w.BARSTOCK_CONFIG = { ACCOUNT_ID: 'a', LOCATION_NAME: 'Bar', SUPABASE_URL: 'https://s.test', SUPABASE_KEY: 'k' };
  w.BarStockParIntelligence = { fetchLocationId: async () => 'L' };
  w.BarStockRest = { leerTodo: async (r) => /^item_sizes/.test(r) ? filas : codigos };
  w.pedidas = [];
  w.fetch = async (u, o) => {
    const m = (o && o.method) || 'GET';
    w.pedidas.push(m + ' ' + u);
    const di = (s, x) => ({ ok: s < 300, status: s, json: async () => x, text: async () => JSON.stringify(x) });
    if (w.estado !== 200) return di(w.estado, {});
    if (m === 'POST') { if (!negar) filas.push(JSON.parse(o.body)); return di(201, negar ? [] : [JSON.parse(o.body)]); }
    const ml = Number((/size_ml=eq\.(\d+)/.exec(u) || [])[1]), it = decodeURIComponent((/item_name=eq\.([^&]+)/.exec(u) || [])[1] || '');
    const f = filas.filter(x => (!it || x.item_name === it) && (!ml || x.size_ml === ml));
    if (m === 'DELETE') { if (negar) return di(200, []); f.forEach(x => filas.splice(filas.indexOf(x), 1)); }
    return di(200, f);
  };
  w.estado = estado;
  vm.createContext(w);
  vm.runInContext(leer('src/tamanos.js'), w);
  return Object.assign(w, { T: w.BarStockTamanos, disco });
}
const CAP = { item: 'Captain Morgan', bottleSizeMl: 1000 };

(async () => {
  grupo('Sin la tabla, la app de siempre');
  {
    const w = montar({ estado: 404 });
    prueba('cargar dice que no hay', await w.T.cargar() === false);
    prueba('ningún tamaño', igual(w.T.de(CAP), []));
    const v = montar({ estado: 500 });
    prueba('un 500 en un teléfono nuevo tampoco enseña nada', await v.T.cargar() === false && igual(v.T.de(CAP), []));
  }

  grupo('Los tamaños de un producto');
  {
    const w = montar({ filas: [{ item_name: 'Captain Morgan', size_ml: 1750 }, { item_name: 'Captain Morgan', size_ml: 1000 }],
      codigos: [{ item_name: 'captain morgan', size_ml: 750 }, { item_name: 'Otro', size_ml: 375 }] });
    prueba('cargar dice que sí', await w.T.cargar() === true);
    const xs = w.T.de(CAP);
    prueba('el que se ordena primero, sin repetirse', igual(xs.map(t => t.ml), [1000, 750, 1750]), xs);
    prueba('sólo uno es el que se ordena', xs.filter(t => t.orden).length === 1 && xs[0].orden);
    prueba('el de la ficha se puede quitar', xs.find(t => t.ml === 1750).puesto === true);
    prueba('otro producto, sólo el suyo', igual(w.T.de({ item: 'Aperol', bottleSizeMl: 750 }).map(t => t.ml), [750]));
    prueba('sin saber cuál se ordena, ninguno', igual(w.T.de({ item: 'Captain Morgan', bottleSizeMl: null }), []));
    prueba('una de 750 vale 0.75 de litro', w.T.vale(750, 1000) === 0.75);
    prueba('una de litro vale 1.33 de 750', w.T.vale(1000, 750) === 1.33);
    w.estado = 500;
    await w.T.cargar(true);
    prueba('un fallo no borra lo que se sabía', w.T.de(CAP).length > 1);
    const sinRed = montar({ estado: 500, disco: w.disco });
    prueba('al abrir sin señal, lo último leído', sinRed.T.de(CAP).length > 1);
  }

  grupo('Añadir y quitar');
  {
    const w = montar({ filas: [] });
    await w.T.cargar();
    await w.T.agregar('Captain Morgan', 750);
    prueba('añadido, sale', igual(w.T.de(CAP).map(t => t.ml), [1000, 750]));
    prueba('dice en qué columnas choca', w.pedidas.some(p => /^POST.*on_conflict=location_id,item_name,size_ml/.test(p)));
    await w.T.quitar('Captain Morgan', 750);
    prueba('quitado, se va', igual(w.T.de(CAP).map(t => t.ml), [1000]));
    const n = montar({ negar: true });
    await n.T.cargar();
    let e1 = null; try { await n.T.agregar('Captain Morgan', 750); } catch (e) { e1 = e; }
    prueba('negado: lo dice y no lo enseña', !!e1 && n.T.de(CAP).length === 1);
    const q = montar({ negar: true, filas: [{ item_name: 'Captain Morgan', size_ml: 750 }] });
    await q.T.cargar();
    let e2 = null; try { await q.T.quitar('Captain Morgan', 750); } catch (e) { e2 = e; }
    prueba('negado al quitar: lo dice y sigue ahí', !!e2 && q.T.de(CAP).length === 2);
  }

  grupo('La línea punteada, de su tamaño');
  {
    const w = montar();
    const pasadas = [{ sealed: 1, opens: [0.4] }, { sealed: 0, opens: [0.7], sizeMl: 750 }];
    w.state = { master: [CAP] };
    w.BarStockZones = { activas: () => false };
    w.BarStockCountSession = { exists: () => true, passesOf: () => pasadas };
    vm.runInContext(leer('src/marcas-zona.js'), w);
    const M = w.BarStockMarcasZona;
    prueba('sin apunte, las del que se ordena', igual(M.deTamano(CAP.item, [0.4, 0.7], [0.4, 0.7], 1000, 1000), [0.4, 0.7]));
    prueba('sin apunte, ninguna en el otro', igual(M.deTamano(CAP.item, [0.4, 0.7], [0.4, 0.7], 750, 1000), []));
    M.guardar([CAP.item]);
    prueba('la de litro en el litro', igual(M.deTamano(CAP.item, [0.4, 0.7], [0.4, 0.7], 1000, 1000), [0.4]));
    prueba('la de 750 en la de 750', igual(M.deTamano(CAP.item, [0.4, 0.7], [0.4, 0.7], 750, 1000), [0.7]));
    prueba('si otro teléfono contó después, el apunte no vale', igual(M.deTamano(CAP.item, [0.2], [0.2], 750, 1000), []));
  }

  grupo('La migración');
  {
    const s = leer('database/migrations/065_item_sizes.sql').replace(/^--.*$/gm, '');
    prueba('no abre la tabla a cualquiera', !/using\s*\(true\)|with check\s*\(true\)/.test(s));
    prueba('no entra en Realtime', !/supabase_realtime/.test(s));
    prueba('no toca filas que ya hay', !/(update|delete from|insert into)\s+public\.(?!item_sizes)/i.test(s));
  }

  console.log('\n' + ok + ' bien, ' + mal + ' mal');
  process.exit(mal ? 1 : 0);
})();
