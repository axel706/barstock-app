// ── La botella de UNA línea de factura (Axel, 2026-12-20) ─────────────
//
// `marginedge_links` dice qué botella es cada producto de MarginEdge, uno
// por producto. Casi siempre basta. Pero MarginEdge a veces usa el MISMO
// producto para dos botellas: el 112331372 es "Casamigos Tequila Blanco"
// en la factura de Fine Wine #190458221 y "Casamigos Reposado" en la PLCB
// #2749229. Enlazado al Reposado, la de Fine Wine no cuadraba con
// CT-0252; enlazarlo al Blanco descuadraría la de PLCB.
//
// Desde el bloque "Invoice doesn't fully match" de Sent (lámina "Fix an
// invoice line from the order", A; Axel: "A, en los dos") se puede decir
// la botella de ESA línea de ESA factura, sin tocar las demás. Se guarda
// aquí, en `invoice_line_links` (migración 062, se corre a mano), y gana
// sobre el enlace del producto en todo lo que lee líneas de factura:
// order-receipts (Sent, LIVE, el informe), invoice-order-auto y Invoices.
//
// Sin la tabla, leer devuelve vacío y todo queda como antes.
//
// ── Y lo que se arregla de un EMPAQUE, una vez o para siempre ─────────
//
// Axel, 2026-12-28, de un precio de factura que está mal: ignorarlo "no
// lo arregla ni hace que desaparezca". Lámina "Arreglar un precio una
// sola vez", opción 1. Lo que se dice al arreglarlo vive en
// `invoice_fixes` (migración 069), con la clave del empaque
// (product_id + packaging_id) y, si vale para una sola factura, su
// order_id: cuántas botellas trae cada unidad, con qué botella cuenta, o
// que ese precio no vale.
//
// Se lee y se marca AQUÍ, junto a lo de la 062, porque es la misma
// pregunta ("qué se dijo de esta línea") y así lo respetan a la vez el
// LIVE, Sent, Invoices, el enlace automático y los precios. Lo dicho para
// UNA línea en Sent gana sobre lo dicho para el empaque.
//
// Sin la 069, `hay` es false y ni se marca ni se ofrece nada.
(() => {
  if (window.BarStockInvoiceLineLinks) return;

  const clave = (orderId, productId) => String(orderId || '') + '|' + String(productId || '');

  const claveArreglo = (productId, packagingId, orderId) =>
    String(productId || '') + '|' + String(packagingId || '') + '|' + String(orderId || '');
  const faltaTabla = (txt) => /invoice_fixes/.test(txt) && /(does not exist|schema cache|Could not find)/i.test(txt);

  // Lo guardado en invoice_fixes. { hay, fallo, de: Map clave → fila }.
  //   hay    la tabla está (si no, la app sigue como antes de la 069);
  //   fallo  no se pudo leer por otra cosa. Quien va a ESCRIBIR precios
  //          no puede seguir como si no hubiera nada arreglado.
  let _hay = false;
  async function leerArreglos({ url, key, locId }) {
    const r = { hay: false, fallo: '', de: new Map() };
    if (!url || !key || !locId) return r;
    try {
      const res = await fetch(`${url}/rest/v1/invoice_fixes?location_id=eq.${encodeURIComponent(locId)}` +
        '&select=product_id,packaging_id,order_id,bottles,item_name,keep_price,line_name,created_at&order=created_at.desc&limit=1000', {
        headers: { apikey: key, Authorization: `Bearer ${key}` }
      });
      if (!res.ok) {
        const txt = await res.text();
        // Sin permiso (sin sesión) es como sin tabla: ahí tampoco se
        // escribe ningún precio.
        if (!faltaTabla(txt) && !/permission denied|42501|JWT/i.test(txt)) r.fallo = txt || String(res.status);
      } else {
        r.hay = true;
        const filas = await res.json();
        for (const f of Array.isArray(filas) ? filas : []) {
          if (f && f.product_id) r.de.set(claveArreglo(f.product_id, f.packaging_id, f.order_id), f);
        }
      }
    } catch (e) { r.fallo = String((e && e.message) || e); }
    _hay = r.hay;
    return r;
  }

  // Map clave → botella (la 062), con `.arreglos` (la 069) al lado. Nunca
  // falla: sin las tablas, vacío.
  async function leer({ url, key, locId }) {
    const m = new Map();
    if (!url || !key || !locId) return m;
    const [, arreglos] = await Promise.all([(async () => {
      try {
        const res = await fetch(`${url}/rest/v1/invoice_line_links?location_id=eq.${encodeURIComponent(locId)}` +
          '&select=order_id,product_id,item_name&order=order_id.asc&limit=5000', {
          headers: { apikey: key, Authorization: `Bearer ${key}` }
        });
        if (!res.ok) return;
        const filas = await res.json();
        for (const f of Array.isArray(filas) ? filas : []) {
          if (f && f.item_name) m.set(clave(f.order_id, f.product_id), String(f.item_name));
        }
      } catch (e) { /* sin la tabla, como antes */ }
    })(), leerArreglos({ url, key, locId })]);
    m.arreglos = arreglos;
    return m;
  }

  // Lo que se dijo de una línea: { propia, item, botellas, sinPrecio }.
  //   propia   la botella dicha para esa línea sola (062);
  //   item     la que cuenta: la propia, o la del empaque; '' = ninguna
  //            de las tuyas; undefined = no se dijo nada.
  // Lo dicho para una factura gana sobre lo dicho para siempre, campo a
  // campo: "esta vez son 4" no borra "este nombre es el Blanco".
  function deLinea(l, porLinea) {
    const propia = (porLinea && porLinea.get(clave(l.order_id, l.product_id))) || '';
    const A = porLinea && porLinea.arreglos && porLinea.arreglos.de;
    const de = (oid) => (A && A.size ? A.get(claveArreglo(l.product_id, l.packaging_id, oid)) : null) || {};
    const una = de(l.order_id || ' '), siempre = de('');
    const dicho = (k) => (una[k] !== null && una[k] !== undefined ? una[k] : siempre[k]);
    const it = dicho('item_name'), n = Number(dicho('bottles')) || 0;
    return { propia, item: propia || (it === null || it === undefined ? undefined : String(it)), botellas: n > 0 ? n : 0,
      sinPrecio: !!una.keep_price };
  }

  // Le pone a cada línea de factura lo que se dijo de ella: `item_linea`
  // (su botella, que gana sobre la del producto), `sin_botella`,
  // `botellas_linea` y `precio_no`. Se puede volver a marcar: primero se
  // quita lo de antes.
  function marcar(lineas, porLinea) {
    if (!porLinea) return lineas;
    for (const l of lineas || []) {
      const d = deLinea(l, porLinea);
      delete l.item_linea; delete l.sin_botella; delete l.botellas_linea; delete l.precio_no; delete l.item_empaque;
      if (d.item) l.item_linea = d.item;
      if (d.item === '') l.sin_botella = true;
      if (d.item !== undefined && !d.propia) l.item_empaque = true;
      if (d.botellas) l.botellas_linea = d.botellas;
      if (d.sinPrecio) l.precio_no = true;
    }
    return lineas;
  }

  async function pedir(url, key, ruta, op) {
    const res = await fetch(`${url}/rest/v1/${ruta}`, Object.assign({
      headers: {
        'Content-Type': 'application/json',
        apikey: key, Authorization: `Bearer ${key}`,
        Prefer: 'return=minimal,resolution=merge-duplicates'
      }
    }, op));
    if (!res.ok) {
      const txt = await res.text();
      const e = new Error(faltaTabla(txt) ? 'The table for price fixes is not set up yet (migration 069).'
        : /invoice_line_links/.test(txt) && /(does not exist|schema cache|Could not find)/i.test(txt)
        ? 'The table for single-line fixes is not set up yet (migration 062).' : txt);
      e.status = res.status;
      throw e;
    }
  }

  async function guardar({ url, key, locId, orderId, productId, item }) {
    if (!url || !key || !locId || !orderId || !productId || !item) throw new Error('Missing data to save this line.');
    await pedir(url, key, 'invoice_line_links?on_conflict=location_id,order_id,product_id', {
      method: 'POST',
      body: JSON.stringify([{ location_id: locId, order_id: String(orderId), product_id: String(productId), item_name: String(item) }])
    });
  }

  async function borrar({ url, key, locId, orderId, productId }) {
    if (!url || !key || !locId || !orderId || !productId) return;
    await pedir(url, key,
      `invoice_line_links?location_id=eq.${encodeURIComponent(locId)}` +
      `&order_id=eq.${encodeURIComponent(String(orderId))}&product_id=eq.${encodeURIComponent(String(productId))}`,
      { method: 'DELETE' });
  }

  // ── Guardar un arreglo ───────────────────────────────────────────────
  //
  // `campos` lleva sólo lo que se dice ahora ({ bottles } o { item_name }
  // o { keep_price }): el merge-duplicates de PostgREST actualiza sólo las
  // columnas que van, así que lo dicho antes del mismo empaque se queda.
  const ON = 'on_conflict=location_id,product_id,packaging_id,order_id';
  async function guardarArreglo({ url, key, locId, productId, packagingId, orderId, nombre, campos }) {
    if (!url || !key || !locId || !productId || !campos) throw new Error('Missing data to save this fix.');
    await pedir(url, key, 'invoice_fixes?' + ON, {
      method: 'POST',
      body: JSON.stringify([Object.assign({ location_id: locId, product_id: String(productId), packaging_id: String(packagingId || ''),
        order_id: String(orderId || ''), line_name: String(nombre || '') }, campos)])
    });
  }
  // Undo: deja la fila como estaba. `antes` es la que había (o nada).
  async function reponerArreglo({ url, key, locId, productId, packagingId, orderId, antes }) {
    if (!url || !key || !locId || !productId) return;
    if (antes) {
      return guardarArreglo({ url, key, locId, productId, packagingId, orderId, nombre: antes.line_name,
        campos: { bottles: antes.bottles == null ? null : antes.bottles, item_name: antes.item_name == null ? null : antes.item_name, keep_price: !!antes.keep_price } });
    }
    await pedir(url, key, `invoice_fixes?location_id=eq.${encodeURIComponent(locId)}` +
      `&product_id=eq.${encodeURIComponent(String(productId))}&packaging_id=eq.${encodeURIComponent(String(packagingId || ''))}` +
      `&order_id=eq.${encodeURIComponent(String(orderId || ''))}`, { method: 'DELETE' });
  }
  // Se eligió a mano la botella del PRODUCTO (Invoices, o "every invoice"
  // en Sent): lo dicho del empaque dejaría esa elección sin efecto.
  async function soltarBotella({ url, key, locId, productId }) {
    if (!_hay || !url || !key || !locId || !productId) return;
    await pedir(url, key, `invoice_fixes?location_id=eq.${encodeURIComponent(locId)}` +
      `&product_id=eq.${encodeURIComponent(String(productId))}&item_name=not.is.null`,
      { method: 'PATCH', body: JSON.stringify({ item_name: null }) });
  }

  window.BarStockInvoiceLineLinks = { leer, marcar, deLinea, guardar, borrar, clave,
    leerArreglos, guardarArreglo, reponerArreglo, soltarBotella, claveArreglo, hay: () => _hay };
})();
