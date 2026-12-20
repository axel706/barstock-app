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
(() => {
  if (window.BarStockInvoiceLineLinks) return;

  const clave = (orderId, productId) => String(orderId || '') + '|' + String(productId || '');

  // Map clave → botella. Nunca falla: sin la tabla, vacío.
  async function leer({ url, key, locId }) {
    const m = new Map();
    if (!url || !key || !locId) return m;
    try {
      const res = await fetch(`${url}/rest/v1/invoice_line_links?location_id=eq.${encodeURIComponent(locId)}` +
        '&select=order_id,product_id,item_name&order=order_id.asc&limit=5000', {
        headers: { apikey: key, Authorization: `Bearer ${key}` }
      });
      if (!res.ok) return m;
      const filas = await res.json();
      for (const f of Array.isArray(filas) ? filas : []) {
        if (f && f.item_name) m.set(clave(f.order_id, f.product_id), String(f.item_name));
      }
    } catch (e) { /* sin la tabla, como antes */ }
    return m;
  }

  // Le pone a cada línea de factura `item_linea` cuando tiene la suya.
  // Quien lee las líneas mira eso antes que el enlace del producto.
  function marcar(lineas, porLinea) {
    if (!porLinea || !porLinea.size) return lineas;
    for (const l of lineas || []) {
      const it = porLinea.get(clave(l.order_id, l.product_id));
      if (it) l.item_linea = it;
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
      const e = new Error(/invoice_line_links/.test(txt) && /(does not exist|schema cache|Could not find)/i.test(txt)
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

  window.BarStockInvoiceLineLinks = { leer, marcar, guardar, borrar, clave };
})();
