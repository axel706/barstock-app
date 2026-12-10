(() => {
  if (window.BarStockItemEdit) return;
  // ── Renombrar, cambiar el código y borrar un artículo ────────────────
  //
  // Axel, 2026-11-13: "no puedo creer que a estas alturas no tengamos la
  // opción de editar un artículo". Nombre, código y borrar, en la hoja
  // del teléfono (mobile-inventory.js, opción A).
  //
  // Renombrar NO es cambiar un campo: el nombre une el producto con una
  // veintena de tablas (Toast, recetas, códigos de barras, zonas,
  // historial…). Lo hace la función rename_inventory_item de la base
  // (migración 038), en una sola transacción: o todo o nada. Aquí sólo se
  // le pasa lo que necesita, con el nombre normalizado por la MISMA
  // normalizeName de la app, para que la regla no viva en dos sitios.
  //
  // Borrar toma antes un respaldo de Time Machine y, si no se puede
  // tomar, no borra. El Delete del escritorio borraba sin rastro (está en
  // los pendientes de CLAUDE.md); éste no.

  const cfg = () => window.BARSTOCK_CONFIG || {};
  const H = () => ({ 'Content-Type': 'application/json', apikey: cfg().SUPABASE_KEY, Authorization: 'Bearer ' + cfg().SUPABASE_KEY });
  const norm = (s) => typeof window.normalizeName === 'function'
    ? window.normalizeName(s) : String(s || '').trim().toUpperCase().replace(/\s+/g, ' ');
  const limpio = (s) => String(s == null ? '' : s).trim().replace(/\s+/g, ' ');

  // Lo que dijo Supabase, tal cual. La función de la base devuelve sus
  // propios mensajes ("There is already an item called…") en `message`.
  async function error(r) {
    const t = await r.text();
    let m = t;
    try { const j = JSON.parse(t); m = j.message || j.error || t; } catch (e) { /* texto */ }
    if (/PGRST202|could not find the function/i.test(t)) {
      return new Error('The rename function is not in the database yet: run migration 038. (' + String(m).slice(0, 160) + ')');
    }
    return new Error(String(m).slice(0, 240));
  }

  // Cambia nombre y/o código. Devuelve lo que contestó la base (cuántas
  // filas de cada tabla), o null si no había nada que cambiar.
  async function renombrar(row, cambios) {
    if (!row) throw new Error('That item is no longer here.');
    const viejo = String(row.item || '');
    const nuevo = limpio(cambios && cambios.nombre != null ? cambios.nombre : viejo);
    const codigoViejo = String(row.code || '').trim();
    const codigoNuevo = cambios && cambios.codigo != null ? String(cambios.codigo).trim() : codigoViejo;
    if (!nuevo) throw new Error('The name can’t be empty.');
    if (nuevo === viejo && codigoNuevo === codigoViejo) return null;
    const loc = await window.BarStockInventoryCloud.fetchLocationId();
    const r = await fetch(cfg().SUPABASE_URL + '/rest/v1/rpc/rename_inventory_item', {
      method: 'POST', headers: H(),
      body: JSON.stringify({ p_location: String(loc), p_old: viejo, p_new: nuevo,
        p_old_norm: norm(viejo), p_new_norm: norm(nuevo),
        p_new_code: codigoNuevo === codigoViejo ? null : codigoNuevo })
    });
    if (!r.ok) throw await error(r);
    let res = null;
    try { res = await r.json(); } catch (e) { res = {}; }

    // La copia de este teléfono, como hace el modal del escritorio: el
    // artículo y los alias que apuntaban a él.
    const vn = norm(viejo), nn = norm(nuevo);
    Object.assign(row, { item: nuevo, itemNorm: nn, code: codigoNuevo });
    if (typeof window.bsRenombrarAliases === 'function') try { window.bsRenombrarAliases(vn, nn); } catch (e) {}
    if (typeof window.saveState === 'function') try { window.saveState(); } catch (e) {}
    return res || {};
  }

  // Borrar: primero el respaldo; sin respaldo, nada.
  async function borrar(row) {
    if (!row) throw new Error('That item is no longer here.');
    const B = window.BarStockBackup;
    const s = B && B.snapshot ? await B.snapshot('Before deleting ' + row.item) : null;
    if (!s || !s.ok) throw new Error('Could not take a backup first, so nothing was deleted.' + (s && s.error ? ' (' + s.error + ')' : ''));
    await window.BarStockInventoryCloud.deleteInventoryItem({ code: String(row.code || '').trim(), item: String(row.item || '').trim() });
    const M = (window.state && window.state.master) || [];
    const i = M.indexOf(row);
    if (i >= 0) M.splice(i, 1);
    if (typeof window.saveState === 'function') try { window.saveState(); } catch (e) {}
    return true;
  }

  // ── Tras renombrar: que nada en este aparato siga con el nombre viejo ──
  //
  // Hasta el 2026-12-10 un renombre RECARGABA la app entera. Axel, en el
  // teléfono: la pantalla quieta "casi 10 segundos", "un flashazo al
  // home" y vuelta al producto. La recarga estaba porque el nombre viejo
  // se queda en lo que varias piezas tienen leído en memoria y no vuelven
  // a pedir solas. Aquí se tira cada una de ésas y se releen el
  // inventario y las órdenes; quien guarda se queda en su pantalla.
  //
  // Vive en UN sitio para los tres que renombran (la pantalla del
  // teléfono, el panel del escritorio y el modal de antes): una memoria
  // nueva que guarde nombres de producto se añade AQUÍ. La lista salió de
  // mirar cada módulo; lo que se relee solo al abrirse (facturas, Sent,
  // Counts, el escáner) no está, y lo que ya escucha inventoryUpdated
  // (el LIVE, Pour·IQ, las pantallas) se pone al día con el aviso.
  async function ponerAlDia() {
    const w = window;
    const tira = (f) => { try { f(); } catch (e) { /* una pieza que falta no para a las demás */ } };
    // Wine y Liquor from Toast: sus filas llevan el producto emparejado.
    tira(() => w.BarStockToastWine && w.BarStockToastWine._reset && w.BarStockToastWine._reset());
    tira(() => w.BarStockToastLiquor && w.BarStockToastLiquor._reset && w.BarStockToastLiquor._reset());
    // Las recetas: el LIVE (toast-usage) sólo las pide si no las tiene, y
    // con las viejas restaría de una botella que ya no se llama así.
    tira(() => w.BarStockToastRecipes && w.BarStockToastRecipes._reset && w.BarStockToastRecipes._reset());
    // Siluetas y "sin movimiento": la recarga del inventario las lee sin
    // forzar, y por nombre el renombrado no tendría ni forma ni fecha.
    tira(() => w.BarStockItemShapes && w.BarStockItemShapes.invalidate && w.BarStockItemShapes.invalidate());
    tira(() => w.BarStockDormant && w.BarStockDormant.invalidate && w.BarStockDormant.invalidate());
    tira(() => w.BarStockCountInsight && w.BarStockCountInsight.invalidate && w.BarStockCountInsight.invalidate());
    // Los reportes del escritorio que guardan semanas por nombre.
    tira(() => w.BarStockConsumptionMatch && w.BarStockConsumptionMatch.reset && w.BarStockConsumptionMatch.reset());
    tira(() => w.BarStockTheoreticalUsage && w.BarStockTheoreticalUsage.olvidar && w.BarStockTheoreticalUsage.olvidar());
    tira(() => w.BarStockTransfers && w.BarStockTransfers.olvidar && w.BarStockTransfers.olvidar());

    // El inventario y las órdenes, de la nube. Si una lectura falla, la
    // otra sigue: el renombre ya está hecho y la fila de memoria ya lleva
    // el nombre nuevo (renombrar() la cambió).
    const lecturas = [];
    if (w.BarStockInventoryRealtime && w.BarStockInventoryRealtime.recargar) lecturas.push(w.BarStockInventoryRealtime.recargar());
    if (typeof w.loadOrdersFromCloud === 'function') lecturas.push(w.loadOrdersFromCloud());
    await Promise.all(lecturas.map(p => Promise.resolve(p).catch(() => {})));

    // Los avisos, al final y siempre: la recarga del inventario no avisa
    // si el tiempo real ya la había hecho antes (misma huella), y entonces
    // el LIVE se habría rehecho con las recetas viejas. toastSalesUpdated
    // tira lo vendido por producto (toast-sales, Sales) y el LIVE.
    const E = w.BarStockEvents;
    if (E && E.emit) for (const ev of ['toastSalesUpdated', 'transfersUpdated', 'inventoryUpdated']) tira(() => E.emit(ev));
  }

  window.BarStockItemEdit = { renombrar, borrar, ponerAlDia };
})();
