// ── El parecido de dos nombres ───────────────────────────────────────
//
// Salió TAL CUAL del bloque grande de index.html (fase 2 de
// docs/plan-index.md): cuánto se parece un nombre escrito a mano (un
// archivo de conteo, una línea de factura, lo que no casó) al de un
// producto del maestro, y cuál del maestro se le parece más. Lo usan el
// import del conteo (src/file-import.js), No Match (src/no-match.js), el
// escaneo de facturas (src/invoice-scan.js) y la lista de Unmatched de
// render(), por eso carga justo tras utiles.js, antes de todos ellos.
// bestMatch lee `state` (src/state.js) sólo cuando se le llama.
//
// No es la regla de MarginEdge: src/marginedge-match.js explica por qué
// no le vale ésta.

function sanitizeForTokens(s){ return normalizeName(s).replace(/[^A-Z0-9 ]/g,' '); }
function tokenSet(s){ return Array.from(new Set(sanitizeForTokens(s).split(/\s+/).filter(Boolean))); }
function scoreMatch(rawName, itemName){
  const a = normalizeName(rawName);
  const b = normalizeName(itemName);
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

// Dos funciones de nombres que hoy NADIE llama (paso 32 del plan;
// apuntadas en §3, a quitar en la fase 3). Salieron del bloque grande del
// index sin cambiar.
function normalizeLooseName(s){
  return String(s || '')
    .toUpperCase()
    .replace(/['’.,/#!$%\^&\*;:{}=\-_`~()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
function tokenKey(s){
  return normalizeLooseName(s)
    .split(' ')
    .filter(Boolean)
    .sort()
    .join(' ');
}
