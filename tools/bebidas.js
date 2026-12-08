/* ── Todas las bebidas de Toast, con sus modificadores, y cómo las cuenta el LIVE ──
 *
 * SÓLO LECTURA. No cambia el motor ni escribe nada.
 *
 *   1. Abre app.barstockpro.com en la locación (mejor en la computadora).
 *   2. Consola. Pega este archivo entero y Enter.
 *   3. (async () => { await bsBebidas(); })();          los últimos 30 días
 *      (async () => { await bsBebidas(60); })();        otros días
 *      (async () => { await bsBebidas(30, 'Margarita'); })();   sólo lo que lleve ese texto
 *
 * Por qué existe (Axel, 2026-12-07, tras el "Recipe missing" que no
 * restaba nada aunque la receta estaba escrita: "no estamos muy claros
 * en el tema de las recetas y puede haber fugas"): Recipes enseña las
 * recetas, pero no lo que Toast vende de verdad ni con qué
 * modificadores, ni qué hace el LIVE con cada venta.
 *
 * Una fila por artículo de Toast y COMBINACIÓN de modificadores (un
 * "Margarita · Spicy" no es un "Margarita"), con:
 *   · cuántos se vendieron, su categoría y su grupo del menú;
 *   · "cuenta como": de qué botellas resta y cuántas onzas por trago,
 *     y por qué camino (su receta, el licor solo con su pour, la receta
 *     del modificador con la marca elegida);
 *   · "no se resta": lo que de esa venta no llegó a ninguna botella, con
 *     su motivo (la fuga).
 *
 * La cuenta es la del LIVE, no una copia: cada combinación pasa por
 * BarStockToastUsage.calcular con los mismos emparejamientos, recetas,
 * tamaños y pours de la locación.
 *
 * Al final baja un CSV con todo (bebidas-AAAA-MM-DD.csv) para mirarlo en
 * Excel: en la consola sólo salen las 60 que más se venden de cada tabla.
 */
(() => {
  const n1 = (x) => (Math.round((Number(x) || 0) * 10) / 10).toFixed(1).replace(/\.0$/, '');
  const n2 = (x) => String(Math.round((Number(x) || 0) * 100) / 100);
  const masDias = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);

  window.bsBebidas = async function (dias, filtro) {
    dias = Number(dias) > 0 ? Number(dias) : 30;
    const U = window.BarStockToastUsage, R = window.BarStockRest, TR = window.BarStockToastRecipes;
    if (!U || !R || !TR) { console.log('Faltan módulos (¿app sin recargar?): ToastUsage, Rest o ToastRecipes.'); return; }
    const desde = masDias(new Date().toISOString().slice(0, 10), -dias);
    const loc = await window.BarStockInventoryCloud.fetchLocationId();

    // Lo mismo que lee el LIVE (toast-usage.ventasDesde).
    const [ventas, enlaces] = await Promise.all([
      R.leerTodo('toast_sales?location_id=eq.' + loc + '&business_date=gt.' + desde +
        '&select=business_date,toast_item_guid,toast_item_name,toast_group,mods,quantity,sales_category&order=id.asc'),
      R.leerTodo('toast_item_links?location_id=eq.' + loc + '&select=toast_item_guid,item_name,pour_oz,status,kind,toast_group&order=id.asc')
    ]);
    if (!TR.datos() || TR.datos().estado !== 'listo') await TR.cargar();
    const recetas = TR.recetas();
    const tamanos = {};
    for (const r of (window.state && window.state.master) || []) if (r && r.item) tamanos[r.item] = r.bottleSizeMl;
    const P = window.BarStockToastPours;
    let pourDe = null;
    if (P) { try { await P.cargar(); pourDe = (g) => P.ozDe(P.medidaDeGrupo(g)); } catch (e) { pourDe = null; } }
    // Los licores de la casa, como el LIVE (toast-usage.casa).
    const casaDe = U.casa ? await U.casa() : null;
    const ml = (p) => Number(tamanos[p]) || U.ML_SIN_TAMANO;

    // Una combinación = el artículo y sus modificadores, sin importar el
    // orden en que se timbraron.
    const grupos = new Map();
    const txt = String(filtro || '').toLowerCase();
    for (const v of ventas) {
      const nombre = String(v.toast_item_name || '').trim();
      const mods = String(v.mods || '').split(' · ').map(s => s.trim()).filter(Boolean).sort();
      const k = nombre + '\u0001' + mods.join(' · ');
      if (txt && !(nombre + ' ' + mods.join(' ')).toLowerCase().includes(txt)) continue;
      if (!grupos.has(k)) grupos.set(k, { nombre, mods: mods.join(' · '), cat: v.sales_category || '', grupo: v.toast_group || '', guid: v.toast_item_guid, ventas: [], q: 0 });
      const g = grupos.get(k);
      g.ventas.push(v); g.q += Number(v.quantity) || 0;
    }

    const porGuid = new Map(enlaces.map(e => [e.toast_item_guid, e]));
    const filas = [];
    for (const g of grupos.values()) {
      if (!(g.q > 0)) continue;
      const c = U.calcular(g.ventas, enlaces, recetas, tamanos, pourDe, casaDe);
      // Las onzas, con lo que va sin redondear (p.de): calcular redondea las
      // botellas a tres decimales y en un grupo chico eso movía la onza.
      const sinRed = (p) => Object.values(p.de || {}).reduce((s, x) => s + x, 0);
      const cuenta = c.productos.map(p => p.producto + ' ' + n2(sinRed(p) * ml(p.producto) / U.ML_POR_OZ / g.q) + ' oz').join(' + ');
      const fuga = (c.sinConvertir || []).map(x => x.motivo + (x.unidades < g.q ? ' (' + n1(x.unidades) + ')' : '')).join(' · ');
      const e = porGuid.get(g.guid);
      const camino = e && e.status === 'ignored' ? 'Marked "not a drink / not in inventory"'
        : e && e.status === 'confirmed' && e.item_name ? (e.kind === 'liquor' ? 'Liquor from Toast' : (e.kind === 'wine' ? 'Wine from Toast' : 'Linked')) + ' → ' + e.item_name
        : (recetas.find(r => r.tipo !== 'modifier' && [r.nombre].concat(r.tambien || []).some(n => n.toLowerCase() === g.nombre.toLowerCase())) ? 'Recipe' : '');
      filas.push({
        'en Toast': g.nombre, modificadores: g.mods, vendidos: n1(g.q), categoria: g.cat, grupo: g.grupo,
        camino, 'cuenta como (por trago)': cuenta, 'botellas': n2(c.productos.reduce((s, p) => s + p.botellas, 0)),
        'no se resta': e && e.status === 'ignored' ? '' : fuga
      });
    }
    filas.sort((a, b) => a.categoria.localeCompare(b.categoria) || b.vendidos - a.vendidos);

    const fugas = filas.filter(f => f['no se resta']);
    const bien = filas.filter(f => !f['no se resta']);
    const top = (l) => l.slice().sort((a, b) => b.vendidos - a.vendidos).slice(0, 60);
    console.log('Toast desde ' + desde + ' (' + dias + ' días)' + (txt ? ' · con "' + filtro + '"' : '') +
      ': ' + grupos.size + ' combinaciones, ' + fugas.length + ' con algo que no se resta.');
    console.log('━━ Lo que NO se resta (todo o en parte), lo más vendido primero ━━');
    if (fugas.length) console.table(top(fugas));
    console.log('━━ Lo que sí se resta ━━');
    if (bien.length) console.table(top(bien));

    // Todo en un CSV para Excel.
    const cols = Object.keys(filas[0] || {});
    const esc = (s) => '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"';
    const csv = [cols.map(esc).join(',')].concat(filas.map(f => cols.map(c => esc(f[c])).join(','))).join('\n');
    try {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
      a.download = 'bebidas-' + new Date().toISOString().slice(0, 10) + '.csv';
      document.body.appendChild(a); a.click(); a.remove();
      console.log('CSV descargado: ' + a.download + ' (' + filas.length + ' filas).');
    } catch (e) { console.log('No se pudo bajar el CSV: ' + (e && e.message || e)); }
    return { filas, fugas };
  };
})();
