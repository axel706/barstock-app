// ── El parecido de dos nombres ───────────────────────────────────────
//
// Salió TAL CUAL del bloque grande de index.html (fase 2 de
// docs/plan-index.md): cuánto se parece un nombre escrito a mano (un
// archivo de conteo, una línea de factura, lo que no casó) al de un
// producto del maestro, y cuál del maestro se le parece más. Lo usan el
// import del conteo (src/file-import.js), No Match (src/no-match.js) y la
// lista de Unmatched de render(), por eso carga justo tras utiles.js, antes
// de todos ellos.
// bestMatch lee `state` (src/state.js) sólo cuando se le llama.
//
// No es la regla de MarginEdge: src/marginedge-match.js explica por qué
// no le vale ésta.

// El apóstrofo se QUITA, no se cambia por un espacio: "TITO'S" es TITOS,
// la palabra que escribe quien no pone apóstrofo (los archivos de conteo,
// las facturas). Partido en TITO y S, "TITOS VODKA" contra "Tito's Vodka"
// se parecía 0.25 y un nombre con apóstrofo y otra palabra no casaba
// (2026-12-04). Rectos y curvos: el teclado del iPhone pone el curvo.
function sinApostrofo(s){ return normalizeName(s).replace(/['\u2018\u2019`\u00B4]/g,''); }
function sanitizeForTokens(s){ return sinApostrofo(s).replace(/[^A-Z0-9 ]/g,' '); }
function tokenSet(s){ return Array.from(new Set(sanitizeForTokens(s).split(/\s+/).filter(Boolean))); }
function scoreMatch(rawName, itemName){
  const a = sinApostrofo(rawName);
  const b = sinApostrofo(itemName);
  if(!a || !b) return 0;
  if(a === b) return 1;
  if(a.includes(b) || b.includes(a)) return 0.92;
  const ta = tokenSet(a), tb = tokenSet(b);
  if(!ta.length || !tb.length) return 0;
  const bset = new Set(tb);
  const inter = ta.filter(t => bset.has(t)).length;
  const union = new Set([...ta, ...tb]).size || 1;
  return inter / union;
}
function bestMatch(rawName){
  let best = null; let bestIndex = -1; let bestScore = 0;
  state.master.forEach((r, idx) => {
    const score = scoreMatch(rawName, r.item);
    if(score > bestScore){ best = r; bestIndex = idx; bestScore = score; }
  });
  return bestScore >= 0.34 ? {row:best, index:bestIndex, score:bestScore} : null;
}
