(() => {
  if (window.BarStockInventoryValue) return;

  // ── Dinero en el anaquel ─────────────────────────────────────────────
  //
  // La cuenta: on hand × precio de state.master, por categoría. La usan el
  // Home (On the shelf) y las cifras de Inventory del escritorio. Su panel
  // propio en el Inventory de antes, con sus colores por categoría, se fue
  // con él (2026-12-05).
  //
  // Todo sale de state.master, que ya esta cargado. Ni una consulta.

  function compute() {
    const master = (window.state && state.master) || [];
    const byCat = new Map();
    let total = 0, items = 0, uncategorized = 0, noPrice = 0;

    master.forEach(r => {
      const onHand = typeof parseNum === 'function' ? parseNum(r.onHand) : Number(r.onHand) || 0;
      const price  = typeof parseNum === 'function' ? parseNum(r.value)  : Number(r.value)  || 0;
      const worth  = onHand * price;

      items++;
      if (!r.category) uncategorized++;
      // Un articulo con existencia y sin precio es dinero invisible: no
      // suma al total y nadie se entera. Se cuenta aparte para poder
      // decirlo en vez de esconderlo.
      if (onHand > 0 && price <= 0) noPrice++;
      if (worth <= 0) return;

      const cat = r.category || '— uncategorized';
      byCat.set(cat, (byCat.get(cat) || 0) + worth);
      total += worth;
    });

    const cats = Array.from(byCat.entries())
      .map(([name, value]) => ({ name, value, pct: total > 0 ? (value / total) * 100 : 0 }))
      .sort((a, b) => b.value - a.value);

    return { total, items, uncategorized, noPrice, cats, llegado: _llegado };
  }

  // ── Lo que llego despues del conteo ──────────────────────────────────
  //
  // `total` es `on hand × precio`, y `on hand` es lo que alguien conto:
  // entre un conteo y el siguiente no se mueve, ni con `Received` ni
  // con una factura, a proposito. `on_hand` es el ancla de la
  // matematica de consumo —inicio + entradas − final = usado— y si una
  // factura lo subiera, Pour·IQ calcularia los pares con basura.
  //
  // Pero el DINERO del estante si se mueve: llega una factura de
  // $2,000 y las botellas estan ahi.
  //
  // Vive aqui y no en cada pantalla porque si no, el Home diria
  // $12,030 y este panel $9,990 sobre lo mismo. Dos lectores del mismo
  // dato con reglas distintas es el fallo que mas veces ha mordido
  // este proyecto.
  //
  // `total` se queda siendo LO CONTADO, no la suma: es lo que suman
  // las categorias de abajo, y un titular que no cuadra con sus partes
  // es peor que un titular viejo. Quien quiera el techo suma los dos.
  let _llegado = 0;

  // Lo pone quien pregunta al modulo de facturas, que es el dueño de
  // esa cuenta: solo el ciclo abierto, solo proveedores de bebida, y
  // `line_price` sin impuesto ni depositos, que es lo unico comparable
  // con el valor del catalogo.
  function recordarLlegado(n) {
    _llegado = Number(n) || 0;
  }

  // render() pintaba #invItemPanel, el panel viejo de Inventory del
  // escritorio; se fue con él (2026-12-05). Lo que queda es la cuenta.
  window.BarStockInventoryValue = { compute, recordarLlegado };
})();
