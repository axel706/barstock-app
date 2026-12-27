(() => {
  if (window.BarStockParPaso) return;

  // ── Cuánto se mueve un par hacia la meta de Pour·IQ ──────────────────
  //
  // Un par no salta de golpe: una meta de 19 sobre un par de 12 puede venir
  // de un mes raro. Se mueve un paso por semana, y el paso depende de lo
  // lejos que esté (Axel, 2026-12-26): "si mi par está en 10 y me está
  // sugiriendo 22, sí lo correcto es subir de 2 en 2 o de 3 en 3,
  // dependiendo qué tan lejos está la meta […] si me está sugiriendo 12,
  // pues uno en uno". Los cortes, con su visto bueno:
  //
  //     faltan 1 a 4 → de 1 en 1
  //     faltan 5 a 9 → de 2 en 2
  //     faltan 10 o más → de 3 en 3
  //
  // Igual para subir y para bajar, y nunca se pasa de la meta.
  //
  // A UNA botella de la meta ya está en su par ("On par: within one
  // bottle"): la meta es un redondeo hacia arriba, y perseguir esa botella
  // abría unos 60 productos más por semana sólo en Crown.
  //
  // Éste es el ÚNICO sitio de la regla. Antes había tres: Pour·IQ de 1 en
  // 1, "Do we have" y el correo de 2 en 2, y la ficha de Inventory saltaba
  // directo a la meta. Un producto llegaba a tener tres respuestas.

  const MARGEN = 1;
  const CORTES = [[10, 3], [5, 2], [0, 1]];

  // null y undefined a mano: Number(null) es 0, y cero es una meta
  // legítima (este producto no hace falta).
  function numeros(actual, meta) {
    if (actual == null || meta == null) return null;
    const a = Number(actual), m = Number(meta);
    return isFinite(a) && isFinite(m) ? [a, m] : null;
  }

  // De cuánto en cuánto, por la distancia.
  function de(distancia) {
    const d = Math.abs(Number(distancia) || 0);
    return CORTES.find(c => d >= c[0])[1];
  }

  // El par al que lleva el paso de esta semana, o null si no hay paso. Ese
  // null es la diferencia entre enseñar el botón y no enseñarlo.
  function paso(actual, meta) {
    const x = numeros(actual, meta);
    if (!x) return null;
    const [a, m] = x, d = Math.abs(m - a);
    if (d <= MARGEN) return null;
    return a < m ? Math.min(m, a + de(d)) : Math.max(m, a - de(d));
  }

  // Lo mismo, como diferencia con signo: +2, −1, o 0.
  function ajuste(actual, meta) {
    const p = paso(actual, meta);
    return p === null ? 0 : p - Number(actual);
  }

  // Cuántos pasos (semanas) faltan para quedar en su par, contando el de
  // esta semana si aún no se ha dado.
  function semanas(actual, meta) {
    let n = 0, a = actual, p;
    while ((p = paso(a, meta)) !== null && n < 500) { a = p; n++; }
    return n;
  }

  // ¿Ya se movió en el ciclo de esta semana? Un paso por semana: movido, se
  // queda quieto hasta el ciclo siguiente aunque no haya llegado.
  function movido(row) {
    const dia = row && row.parAdjustedWeek;
    if (!dia) return false;
    let semana = null;
    try {
      const P = window.BarStockParIntelligence;
      if (P && P.getEffectiveWeekStart) semana = P.getEffectiveWeekStart();
    } catch (e) { /* sin semana de referencia, no se bloquea nada */ }
    return !!semana && String(dia) >= String(semana);     // 'YYYY-MM-DD'
  }

  // Lo que Pour·IQ propone para un producto ESTA semana, para cualquier
  // pantalla: { de, a, meta, cada } o null (sin opinión, en su par, o ya
  // movido).
  function propuesta(row, par) {
    if (!row || !par || movido(row)) return null;
    const actual = Number(row.suggested) || 0;
    const a = paso(actual, par.suggestedOptimal);
    return a === null ? null : { de: actual, a, meta: Number(par.suggestedOptimal), cada: Math.abs(a - actual) };
  }

  // Un par se guardó: lo que Pour·IQ tiene en memoria se pone al día, o su
  // pantalla seguiría pidiendo mover el de antes.
  const hoy = () => new Date().toISOString().slice(0, 10);
  function anotar(row, nuevo) {
    const m = window.parAdjustments;
    const p = row && m && m.get ? m.get(row.item + '||' + (row.code || '')) : null;
    if (!p || p.status !== 'active') return;
    p.currentSuggested = nuevo;
    p.delta = nuevo - p.suggestedOptimal;
    p.adjustment = ajuste(nuevo, p.suggestedOptimal);
  }

  window.BarStockParPaso = { paso, ajuste, semanas, de, movido, propuesta, anotar, hoy, MARGEN };
})();
