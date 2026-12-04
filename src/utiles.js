// ── Las utilidades de texto y números del index ─────────────────────
//
// Salieron TAL CUAL del bloque grande de index.html (fase 2 de
// docs/plan-index.md, paso 4: primero lo que no depende de nada). Son
// funciones globales con el mismo nombre (normalizeName, parseNum,
// clampNonNegative, fmt, fmtMoney, escapeHtml, escapeJsAttr): las usan el
// index, sus onclick y muchos módulos de src/ por su nombre suelto. Se
// cargan justo ANTES del bloque grande: allí ya existían desde su primera
// línea (una función declarada sube al principio de su <script>), así que
// para él no cambia nada. Ningún módulo que carga antes las usa.
//
// Algunos módulos llevan su propia copia dentro (cost-report.js tiene su
// fmtMoney y su escapeHtml): está apuntado en el plan, se junta aparte.

function normalizeName(s){ return String(s||'').trim().toUpperCase().replace(/\s+/g,' '); }
function parseNum(v){ if(v===null||v===undefined||v==='') return 0; let n = Number(String(v).replace(/,/g,'')); return Number.isFinite(n)?n:0; }
function clampNonNegative(n){
  const num = parseNum(n);
  return num < 0 ? 0 : num;
}

function fmt(v){ return Number.isInteger(v) ? String(v) : Number(v).toFixed(2).replace(/\.00$/,''); }
function fmtMoney(v){ return '$' + parseNum(v).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2}); }
function escapeHtml(s){return String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));}

// Escapa un texto para meterlo dentro de comillas simples en un onclick.
// Ojo: NO sirve la entidad &#39; aqui. El navegador la convierte a apostrofo
// ANTES de que JavaScript lea el atributo, asi que el string se corta igual.
// Hay que escapar a nivel de JavaScript, con barra invertida.
// La barra invertida va primero, si no se escaparia a si misma dos veces.
function escapeJsAttr(s){
  return String(s ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'");
}

// Tres ayudas de la página, del mismo bloque (paso 21 del plan): buscar un
// elemento, engancharlo sólo si existe y el mensaje de #statusBar. toast.js
// carga después y envuelve setStatus para sacar cada mensaje como aviso.
function safeEl(id){
  return document.getElementById(id);
}

function bindIfExists(id, eventName, handler){
  const el = document.getElementById(id);
  if(el) el.addEventListener(eventName, handler);
}

function setStatus(msg){
  const bar = document.getElementById('statusBar');
  if(bar) bar.textContent = msg;
}
