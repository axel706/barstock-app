#!/usr/bin/env node
/*
 * ── El licor de la casa: lo que Toast no dice ────────────────────────
 *
 * Axel, 2026-12-08, lámina "Recipes · three changes", cambio 1, las dos
 * opciones juntas. Toast vende la Orange Crush, el Bloody Mary y la
 * Margarita sin decir qué licor llevan; la receta decía "Customer's
 * choice" sin botella y el LIVE no restaba licor (216 tragos en 30 días
 * en Crown).
 *
 *   1. El cálculo (toast-usage): la marca de Toast gana; si no dice, la
 *      botella propia de la línea; si no, la de la casa de su tipo; sin
 *      ninguna, se dice ("No house bottle"), no se inventa.
 *   2. toast-house: guarda sólo house_spirits, por tipo; un fallo se dice
 *      tal cual y sólo nombra la 052 si falta ESA columna.
 *   3. toast-recipes: el tipo vive en la etiqueta de la línea ("Tequila");
 *      crear y editar lo escriben; lo que falta cuenta el cóctel sin
 *      botella para su licor, no el modificador.
 *   4. La pantalla House spirits: una fila por tipo, en ámbar la que una
 *      receta usa sin botella, y elegir guarda.
 *   5. El editor: el tipo, "House · …", y una botella propia que gana.
 *   6. El orden de carga y el correo de la mañana.
 *
 *   node tools/test-licor-casa.js
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);
const espera = () => new Promise(r => setTimeout(r, 0));

function entorno(o) {
  o = o || {};
  const w = new JSDOM('<!doctype html><body><div id="host"></div></body>', { url: 'https://app.barstockpro.com/', runScripts: 'outside-only' }).window;
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://sb.test', SUPABASE_KEY: 'k', LOCATION_NAME: 'Crown Tavern' };
  w.state = { master: ['Pedro Morales', 'Triage Vodka', 'Triage Blood Orange', 'Phillips Triple Sec', 'Casa Noble'].map(item => ({ item, bottleSizeMl: 750 })) };
  w.BarStockInventoryCloud = { fetchLocationId: async () => 'loc' };
  const db = {
    location_settings: o.casa === undefined ? [] : [{ location_id: 'loc', house_spirits: o.casa }],
    toast_recipes: [
      { id: 1, location_id: 'loc', tipo: 'cocktail', toast_name: 'Margarita', also: [], happy_hour: false },
      { id: 2, location_id: 'loc', tipo: 'cocktail', toast_name: 'Orange Crush', also: [], happy_hour: false },
      { id: 3, location_id: 'loc', tipo: 'modifier', toast_name: 'Martini', also: [], happy_hour: false }
    ],
    toast_recipe_lines: [
      { id: 10, recipe_id: 1, position: 0, label: 'Tequila', item_name: null, oz: 2, chosen: true, only_with: null, not_with: [] },
      { id: 11, recipe_id: 1, position: 1, label: 'Phillips Triple Sec', item_name: 'Phillips Triple Sec', oz: 1, chosen: false, only_with: null, not_with: [] },
      { id: 20, recipe_id: 2, position: 0, label: "Customer's choice", item_name: null, oz: 1.5, chosen: true, only_with: null, not_with: [] },
      { id: 30, recipe_id: 3, position: 0, label: "Customer's choice", item_name: null, oz: 2.5, chosen: true, only_with: null, not_with: [] }
    ],
    sig: 100
  };
  w.__db = db; w.__pet = [];
  const resp = (status, body) => ({ ok: status < 400, status, headers: { get: () => null },
    text: async () => typeof body === 'string' ? body : JSON.stringify(body), json: async () => body });
  w.fetch = async (url, op) => {
    op = op || {};
    const u = new URL(String(url));
    const tabla = u.pathname.split('/').pop();
    const metodo = op.method || 'GET';
    const cuerpo = op.body ? JSON.parse(op.body) : null;
    w.__pet.push({ tabla, metodo, url: String(url), cuerpo });
    if (o.falla && tabla === 'location_settings') return resp(400, o.falla);
    const t = db[tabla];
    if (!t) return resp(404, { message: 'no table' });
    const f = [...u.searchParams].filter(([k]) => !['select', 'order', 'on_conflict'].includes(k) && !k.includes('.'));
    const pasa = (x) => f.every(([k, v]) => !v.startsWith('eq.') || String(x[k]) === v.slice(3));
    if (metodo === 'GET') {
      let filas = t.filter(pasa);
      if (tabla === 'toast_recipes') filas = filas.map(r => Object.assign({}, r, { toast_recipe_lines: db.toast_recipe_lines.filter(l => l.recipe_id === r.id).sort((a, b) => a.position - b.position) }));
      return resp(200, filas);
    }
    if (metodo === 'POST') {
      const filas = Array.isArray(cuerpo) ? cuerpo : [cuerpo];
      const out = filas.map(x => {
        if (tabla === 'location_settings') {
          const y = t.find(z => z.location_id === x.location_id);
          if (y) return Object.assign(y, x);
        }
        const n = Object.assign({ id: db.sig++ }, x); t.push(n); return n;
      });
      return resp(201, out);
    }
    if (metodo === 'PATCH') { t.filter(pasa).forEach(x => Object.assign(x, cuerpo)); return resp(204, ''); }
    if (metodo === 'DELETE') { db[tabla] = t.filter(x => !pasa(x)); return resp(204, ''); }
    return resp(405, {});
  };
  // El buscador de botellas: se apunta lo que se abrió para elegir a mano.
  w.BarStockBottleSearch = { abrir: (x) => { w.__bus = x; }, cerrar: () => { w.__bus = null; } };
  w.BarStockToastLinks = { productosDelInventario: () => w.state.master.map(r => r.item), norm: s => String(s || '').toLowerCase().trim(), sugerir: () => ({}) };
  for (const f of ['src/toast-house.js', 'src/toast-recipes.js', 'src/toast-usage.js', 'src/mobile-toast-house.js', 'src/mobile-toast-recipes.js']) w.eval(leer(f));
  return w;
}

(async () => {
  // ── 1 ────────────────────────────────────────────────────────────────
  grupo('1. el cálculo: Toast, la receta, la casa');
  {
    const w = entorno();
    const U = w.BarStockToastUsage;
    const linea = (x) => Object.assign({ id: 1, etiqueta: 'Tequila', oz: 2, producto: null, eleccion: true, tipo: 'tequila', soloCon: null, sinCon: [] }, x);
    const marg = (l) => [{ tipo: 'cocktail', nombre: 'Margarita', pendiente: '', lineas: [l] }];
    const v = [{ business_date: '2026-12-06', toast_item_guid: 'g', toast_item_name: 'Margarita', mods: 'Lime', quantity: 10 }];
    const tam = { 'Pedro Morales': 750, 'Casa Noble': 750 };
    const casa = (t) => t === 'tequila' ? 'Pedro Morales' : null;
    const bot = (r, p) => { const x = r.productos.find(y => y.producto === p); return x ? x.botellas : 0; };

    let r = U.calcular(v, [], marg(linea()), tam, null, null);
    prueba('sin la casa: no se resta de nada y se dice', r.productos.length === 0 && /No house bottle/.test((r.sinConvertir[0] || {}).motivo || ''), JSON.stringify(r.sinConvertir));
    r = U.calcular(v, [], marg(linea()), tam, null, casa);
    prueba('con la casa: 10 × 2 oz de Pedro Morales (≈0.79 botellas)', Math.abs(bot(r, 'Pedro Morales') - 0.789) < 0.01, JSON.stringify(r.productos));
    r = U.calcular(v, [], marg(linea({ producto: 'Casa Noble' })), tam, null, casa);
    prueba('la botella propia de la receta gana a la de la casa', bot(r, 'Casa Noble') > 0 && bot(r, 'Pedro Morales') === 0);
    r = U.calcular(v, [], marg(linea({ tipo: null })), tam, null, casa);
    prueba('una línea sin tipo no toma ninguna casa: se dice', r.productos.length === 0 && r.sinConvertir.length === 1);
    // Un modificador sobre una marca de Toast: la marca manda siempre.
    const mods = [{ tipo: 'modifier', nombre: 'Martini', pendiente: '', lineas: [linea({ etiqueta: "Customer's choice", tipo: null, oz: 2.5, producto: 'Triage Vodka' })] }];
    const vm = [{ business_date: '2026-12-06', toast_item_guid: 'tito', toast_item_name: "Tito's", mods: 'Martini', quantity: 4 }];
    r = U.calcular(vm, [{ toast_item_guid: 'tito', item_name: "Tito's", status: 'confirmed', kind: 'liquor' }], mods, { "Tito's": 750 }, null, casa);
    prueba('en un modificador, la marca que dice Toast gana', bot(r, "Tito's") > 0 && bot(r, 'Triage Vodka') === 0, JSON.stringify(r.productos));
  }

  // ── 2 ────────────────────────────────────────────────────────────────
  grupo('2. toast-house: guardar y leer');
  {
    const w = entorno({ casa: { tequila: 'Pedro Morales', mezcal: 'X' } });
    const H = w.BarStockToastHouse;
    await H.cargar();
    prueba('lee la de la locación', H.botellaDe('tequila') === 'Pedro Morales');
    prueba('un tipo que no conoce no entra', H.botellaDe('mezcal') === null);
    w.__pet = [];
    await H.guardar('vodka', 'Triage Vodka');
    const p = w.__pet.find(x => x.metodo === 'POST');
    prueba('guarda sólo house_spirits (y updated_at)', p && Object.keys(p.cuerpo[0]).sort().join() === 'house_spirits,location_id,updated_at', p && JSON.stringify(p.cuerpo));
    prueba('sin perder las demás', p && p.cuerpo[0].house_spirits.tequila === 'Pedro Morales' && p.cuerpo[0].house_spirits.vodka === 'Triage Vodka');
    prueba('upsert por location_id', p && /on_conflict=location_id/.test(p.url));
    await H.guardar('tequila', null);
    prueba('quitar una la borra', H.botellaDe('tequila') === null && !('tequila' in w.__db.location_settings[0].house_spirits));
    let err = '';
    try { await H.guardar('ron', 'X'); } catch (e) { err = e.message; }
    prueba('un tipo desconocido no se guarda', /Unknown spirit/.test(err));

    const w2 = entorno({ casa: {}, falla: '{"code":"PGRST204","message":"Could not find the \'house_spirits\' column"}' });
    err = ''; try { await w2.BarStockToastHouse.cargar(); } catch (e) { err = e.message; }
    prueba('sin la columna, nombra la 052', /migration 052/.test(err), err);
    const w3 = entorno({ casa: {}, falla: '{"message":"permission denied for table location_settings"}' });
    err = ''; try { await w3.BarStockToastHouse.cargar(); } catch (e) { err = e.message; }
    prueba('otro fallo, tal cual y sin adivinar', /permission denied/.test(err) && !/052/.test(err), err);
  }

  // ── 3 ────────────────────────────────────────────────────────────────
  grupo('3. toast-recipes: el tipo y lo que falta');
  {
    const w = entorno({ casa: {} });
    const T = w.BarStockToastRecipes, H = w.BarStockToastHouse;
    await H.cargar(); await T.cargar();
    const marg = T.recetas().find(R => R.nombre === 'Margarita');
    const crush = T.recetas().find(R => R.nombre === 'Orange Crush');
    const mart = T.recetas().find(R => R.nombre === 'Martini');
    prueba('"Tequila" en la etiqueta es su tipo', marg.lineas[0].tipo === 'tequila');
    prueba('"Customer\'s choice" de antes no tiene tipo', crush.lineas[0].tipo === null);
    prueba('falta: los dos cócteles sin botella, no el Martini', T.porElegir(marg) === 1 && T.porElegir(crush) === 1 && T.porElegir(mart) === 0 && T.faltan() === 2, T.faltan());
    await H.guardar('tequila', 'Pedro Morales');
    prueba('con la casa puesta, la Margarita ya no falta', T.porElegir(marg) === 0 && T.casaDe(marg.lineas[0]) === 'Pedro Morales');

    // Editar: la Orange Crush con su tipo y su botella propia.
    const ls = crush.lineas.map(l => Object.assign({}, l, { tipo: 'vodka', producto: 'Triage Blood Orange' }));
    w.__pet = [];
    await T.guardarReceta(crush.id, { hh: false, lineas: ls });
    const l20 = w.__db.toast_recipe_lines.find(l => l.id === 20);
    prueba('editar escribe el tipo en la etiqueta y la botella propia', l20.label === 'Vodka' && l20.item_name === 'Triage Blood Orange' && l20.chosen === true, JSON.stringify(l20));
    const c2 = T.recetas().find(R => R.nombre === 'Orange Crush');
    prueba('y al releer, vuelve igual', c2.lineas[0].tipo === 'vodka' && c2.lineas[0].producto === 'Triage Blood Orange' && T.porElegir(c2) === 0);

    // Crear una con tipo y sin botella propia.
    await T.crear({ nombre: 'Paloma', hh: false, lineas: [{ eleccion: true, tipo: 'tequila', oz: 2 }] });
    const nueva = w.__db.toast_recipe_lines.find(l => l.label === 'Tequila' && l.id >= 100);
    prueba('crear: la línea nace con su tipo y sin botella propia', nueva && nueva.chosen === true && nueva.item_name === null, JSON.stringify(nueva));
  }

  // ── 4 ────────────────────────────────────────────────────────────────
  grupo('4. la pantalla House spirits');
  {
    const w = entorno({ casa: { vodka: 'Botella Vieja' } });
    const host = w.document.getElementById('host');
    await w.BarStockMobileToastHouse.montar(host, () => '', () => {});
    const filas = host.querySelectorAll('[data-tipo]');
    prueba('una fila por tipo', filas.length === w.BarStockToastHouse.TIPOS.length, filas.length);
    const teq = host.querySelector('[data-tipo="tequila"]');
    prueba('el tequila, en ámbar: la Margarita lo usa sin botella', teq && teq.querySelector('.m-tl-dest.vacio') && /Used by Margarita/.test(teq.textContent), teq && teq.textContent);
    const vod = host.querySelector('[data-tipo="vodka"]');
    prueba('una botella que ya no está en el inventario se dice', /Not in the inventory anymore/.test(vod.textContent) && vod.querySelector('.vacio'));
    prueba('sin la clase de Recipes (no la repinta encima)', !host.querySelector('.m-rc'));
    teq.click();
    prueba('tocarla abre el buscador con el inventario', w.__bus && w.__bus.productos.includes('Pedro Morales'));
    w.__bus.alElegir('Pedro Morales');
    await espera(); await espera();
    prueba('elegir guarda en la nube', w.__db.location_settings[0].house_spirits.tequila === 'Pedro Morales');
    prueba('y la fila lo enseña', /Pedro Morales/.test(host.querySelector('[data-tipo="tequila"]').textContent));
  }

  // ── 5 ────────────────────────────────────────────────────────────────
  grupo('5. el editor de la receta');
  {
    const w = entorno({ casa: { tequila: 'Pedro Morales' } });
    const host = w.document.getElementById('host');
    w.BarStockMobileToastRecipes.montar(host, () => '', () => {});
    await w.BarStockToastRecipes.cargar(); await w.BarStockToastHouse.cargar(true); await espera();
    w.BarStockMobileToastRecipes.pintar();
    const card = [...host.querySelectorAll('.m-rc-card')].find(c => /Margarita/.test(c.textContent));
    prueba('la tarjeta dice de dónde sale: House · Pedro Morales', card && /House · Pedro Morales/.test(card.textContent), card && card.textContent);
    const crush = [...host.querySelectorAll('.m-rc-card')].find(c => /Orange Crush/.test(c.textContent));
    prueba('la Orange Crush sin tipo: "Choose the spirit" en ámbar', crush && crush.querySelector('.m-tl-dest.vacio') && /Choose the spirit/.test(crush.textContent));
    card.querySelector('.m-rc-fila[data-ed]').click();
    prueba('tocar la línea abre el editor', /Edit recipe/.test(host.textContent));
    prueba('el editor enseña el tipo y la casa', host.querySelector('[data-tipo="0"]') && /Tequila/.test(host.querySelector('[data-tipo="0"]').textContent) && /House · Pedro Morales/.test(host.querySelector('[data-casa="0"]').textContent));
    host.querySelector('[data-casa="0"]').click();
    w.__bus.alElegir('Casa Noble');
    prueba('una propia: "only this drink"', /Casa Noble · only this drink/.test(host.querySelector('[data-casa="0"]').textContent));
    host.querySelector('[data-casa="0"]').click();
    prueba('y "Use the house one" la quita', w.__bus.pie.length === 1 && /Use the house one/.test(w.__bus.pie[0].texto));
    w.__bus.alPie('casa');
    prueba('de vuelta a la casa', /House · Pedro Morales/.test(host.querySelector('[data-casa="0"]').textContent));
    host.querySelector('[data-tipo="0"]').click();
    prueba('el tipo se elige de la lista de licores', w.__bus && w.__bus.productos.join() === 'Vodka,Tequila,Gin,Rum,Bourbon,Whiskey');
    w.__bus.alElegir('Gin');
    prueba('elegir Gin cambia el tipo (sin casa de gin: en ámbar)', /No house gin/.test(host.querySelector('[data-casa="0"]').textContent) && host.querySelector('.m-re-casa-b.vacio'));
  }

  // ── 6 ────────────────────────────────────────────────────────────────
  grupo('6. el orden de carga y el correo');
  {
    const html = leer('index.html');
    const p = (f) => html.indexOf('src/' + f + '?');
    prueba('toast-house antes que las recetas y el cálculo', p('toast-house.js') > 0 && p('toast-house.js') < p('toast-recipes.js') && p('toast-house.js') < p('toast-usage.js'));
    prueba('su pantalla antes que Settings', p('mobile-toast-house.js') > 0 && p('mobile-toast-house.js') < p('mobile-settings.js'));
    const M = require(path.join(RAIZ, 'lib/morning-cron.js')).MODULOS;
    prueba('el correo de la mañana calcula con la casa', M.indexOf('toast-house') >= 0 && M.indexOf('toast-house') < M.indexOf('toast-recipes'));
    prueba('Settings › Toast la ofrece', /id: 'toasthouse'/.test(leer('src/mobile-settings.js')));
    prueba('la migración existe', fs.existsSync(path.join(RAIZ, 'database/migrations/052_house_spirits.sql')));
    // La 029 prohibía en la base una botella en la línea del cliente
    // (chosen con item_name), y "only this drink" la guarda justo ahí: el
    // Bloody Mary no se guardaba (2026-12-16). Alguna migración posterior
    // tiene que quitar esa regla.
    const dir = path.join(RAIZ, 'database/migrations');
    const despues = fs.readdirSync(dir).filter(f => /^\d{3}_.*\.sql$/.test(f) && f > '029').map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
    prueba('la regla de la 029 (el licor del cliente sin botella) se quita', /drop\s+constraint\s+if\s+exists\s+toast_recipe_lines_check\b/i.test(despues));
  }

  console.log(`\n${ok} ok · ${mal} mal`);
  process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
