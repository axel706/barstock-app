// ── La apariencia guardada: el tema y las secciones plegadas ─────────
//
// Salió TAL CUAL del principio del bloque grande de index.html (fase 2 de
// docs/plan-index.md, paso 22). Las dos cosas son cómo se ve la página,
// recordado en este navegador (THEME_KEY y SECTION_STATE_KEY viven en
// state.js); el tema se aplica al cargar el bloque: applyTheme(loadTheme()).
// Por eso carga justo antes de él. No había un dueño antes del bloque: sections.js (abrir y cerrar secciones) carga
// después.
//
// Plegar secciones (setSectionCollapsed, initSectionToggles) se quitó el
// 2026-12-05: ninguna sección tenía su botón …Toggle en el HTML y no hacía
// nada. loadSectionStates / saveSectionStates se quedan porque el respaldo
// de data-tools lleva sectionStates y su formato no cambia.

function loadTheme(){ try{return localStorage.getItem(THEME_KEY) || 'dark';}catch{return 'dark';} }
function saveTheme(theme){ try{localStorage.setItem(THEME_KEY, theme);}catch{} }
function applyTheme(theme){
  const next = theme === 'light' ? 'light' : 'dark';
  document.body.classList.toggle('light', next === 'light');
  const themeIcon = document.getElementById('themeIcon');
  if(themeIcon){
    themeIcon.textContent = next === 'light' ? '☾' : '☀';
  }
}
function toggleTheme(){
  const next = document.body.classList.contains('light') ? 'dark' : 'light';
  applyTheme(next);
  saveTheme(next);
}

function loadSectionStates(){
  try{
    return JSON.parse(localStorage.getItem(SECTION_STATE_KEY) || '{}') || {};
  }catch(e){
    return {};
  }
}
function saveSectionStates(states){
  try{
    localStorage.setItem(SECTION_STATE_KEY, JSON.stringify(states));
  }catch(e){}
}
// El botón del tema, enganchado al cargar (paso 30 del plan): vivía en el
// bloque grande del index, entre los enganches de los menús.
document.getElementById('themeToggle').addEventListener('click', toggleTheme);
