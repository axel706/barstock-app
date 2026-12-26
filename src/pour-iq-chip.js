/*
 * ── Pour·IQ en las tablas de antes ─────────────────────────────────────
 *
 * Salió del bloque 2 de index.html sin cambiar (docs/plan-index.md, paso
 * 20). Ningún módulo de antes del bloque era su dueño: par-intelligence.js
 * carga DESPUÉS, y render() pinta getParChipHtml ya al terminar el bloque.
 * Por eso va aquí, justo antes de render.js, que lo usa.
 *
 * refreshParAdjustments llena `parAdjustments` (el `let` de state.js) con
 * lo pendiente de Pour·IQ y avisa; getParChipHtml pinta el chip de cada
 * fila (también lo usa desk-inventory.js).
 */

async function refreshParAdjustments(){
  if(!window.BarStockParIntelligence || !state.master.length) return;
  parAdjustments = await window.BarStockParIntelligence.getPendingAdjustments(state.master);
  window.parAdjustments = parAdjustments;
  // Cuándo se acaba usa Pour·IQ (run-out.js → pedido.demanda), y estos
  // ajustes llegan 2.5 s después del primer cálculo: sin el aviso, el LIVE
  // se quedaba 30 minutos con la demanda sólo de Toast.
  if (window.BarStockEvents && window.BarStockEvents.emit) window.BarStockEvents.emit('parAdjustmentsUpdated', {});
}

function getParChipHtml(row){
  if(!parAdjustments || !parAdjustments.size) return '';
  const k = `${row.item}||${row.code || ''}`;
  const par = parAdjustments.get(k);
  if(!par) return '';
  if(par.status === 'observing') return '';
  // encodeURIComponent NO escapa el apostrofo, y este valor va dentro de
  // comillas simples en el onclick. Sin el %27, un nombre como "Angel's
  // Envy" corta el atributo a la mitad y el chip deja de responder.
  const itemKey = encodeURIComponent(row.item + '||' + (row.code || '')).replace(/'/g, '%27');
  if(par.status === 'never_ordered'){
    const tip = `Suggested: ${par.currentSuggested} · Never ordered in ${par.normalWeeks} normal weeks · Review this item`;
    return `<span class="par-chip par-chip-review" title="${tip}" onclick="openItemInfoModalByKey(event,'${itemKey}')">Pour·IQ™ Review</span>`;
  }
  if(par.adjustment < 0){
    const tip = `Avg used: ${par.avgUsed}/wk · Optimal par: ${par.suggestedOptimal} · Current: ${par.currentSuggested}`;
    return `<span class="par-chip par-chip-down" title="${tip}" onclick="openItemInfoModalByKey(event,'${itemKey}')">Pour·IQ™ −${-par.adjustment}</span>`;
  }
  if(par.adjustment > 0){
    const tip = `Avg used: ${par.avgUsed}/wk · Optimal par: ${par.suggestedOptimal} · Current: ${par.currentSuggested}`;
    return `<span class="par-chip par-chip-up" title="${tip}" onclick="openItemInfoModalByKey(event,'${itemKey}')">Pour·IQ™ +${par.adjustment}</span>`;
  }
  return `<span class="par-chip par-chip-ok" onclick="openItemInfoModalByKey(event,'${itemKey}')">Pour·IQ™ ✓</span>`;
}
