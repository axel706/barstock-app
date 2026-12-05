// ── Received y aplicar el par de Pour·IQ (del Inventory de antes) ────
//
// Salió TAL CUAL del bloque grande de index.html (fase 2 de
// docs/plan-index.md, paso 15). Desde el 2026-12-05, con la tabla de
// Inventory de antes ya fuera, quedan "Received" (openStockIn, que usa el
// Inventory nuevo) y aplicar el par de Pour·IQ (applyInvPourIq, que usa
// la sección de Pour·IQ). Lo congela el grupo 6m de
// tools/test-index-cuentas.js.

// El panel de un producto de la tabla de antes (openInvPanel, en
// #invItemPanel) y su columna AVG/WK que se escondía se fueron con su HTML
// el 2026-12-05 (paso 4 de "Quitar la estructura vieja de Inventory",
// CLAUDE.md). El panel de hoy es el de desk-inventory.js.


// Registrar mercancia que entro sin pasar por una orden de la app: una
// compra en la tienda, un traslado desde otra barra. Ver src/stock-in.js.
function openStockIn(idx) {
  const r = (state.master || [])[idx];
  if (!r || !window.BarStockStockIn) return;
  window.BarStockStockIn.open(r, (guardado) => {
    // El par y el consumo cambian con esto, asi que se repinta. El on
    // hand NO: ese sale de contar.
    if (guardado && typeof render === 'function') render();
  });
}


async function applyInvPourIq(idx, target) {
  const r = state.master[idx];
  if (!r) return;
  // La escritura vive en src/product-weeks.js, que es tambien de donde
  // la llama la ficha del telefono. Aqui queda SOLO lo que es de esta
  // pantalla: repintar. Antes la misma funcion hacia las dos cosas, y por
  // eso no se podia reusar.
  //
  // Si el PATCH falla, se para aqui: repintar como si hubiera guardado
  // deja el numero nuevo en pantalla y el viejo en la base, y la
  // siguiente orden sale con el viejo.
  try {
    await window.BarStockProductWeeks.aplicarPar(r, target);
  } catch (e) {
    console.warn('no se pudo aplicar el par', e);
    if (window.BarStockToast) window.BarStockToast.show('Could not save the par');
    return;
  }
  // Antes también volvía a abrir el panel de la tabla de antes, que ya
  // no existe: sólo se repinta.
  render();
}
window.applyInvPourIq = applyInvPourIq;

