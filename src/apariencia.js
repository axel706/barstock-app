// ── La apariencia guardada: el tema y las secciones plegadas ─────────
//
// Salió TAL CUAL del principio del bloque grande de index.html (fase 2 de
// docs/plan-index.md, paso 22). Las dos cosas son cómo se ve la página,
// recordado en este navegador (THEME_KEY y SECTION_STATE_KEY viven en
// state.js), y las dos se aplican al cargar el bloque: applyTheme(loadTheme())
// e initSectionToggles(). Por eso cargan justo antes de él. No había un
// dueño antes del bloque: sections.js (abrir y cerrar secciones) carga
// después.
//
// Ojo: hoy ninguna de las secciones de initSectionToggles tiene su botón
// …Toggle en el HTML, así que plegar no hace nada. Apuntado en el plan.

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
function setSectionCollapsed(sectionName, collapsed){
  const body = document.getElementById(sectionName + 'SectionBody');
  const btn = document.getElementById(sectionName + 'Toggle');
  if(!body || !btn) return;
  body.classList.toggle('collapsed', !!collapsed);
  btn.textContent = collapsed ? '+' : '−';
  btn.setAttribute('aria-expanded', String(!collapsed));
  const states = loadSectionStates();
  states[sectionName] = !!collapsed;
  saveSectionStates(states);
}
function initSectionToggles(){
  ['inventory','vendor','history','noMatch','costReport'].forEach(name => {
    const btn = document.getElementById(name + 'Toggle');
    const body = document.getElementById(name + 'SectionBody');
    if(!btn || !body) return;
    btn.addEventListener('click', () => {
      setSectionCollapsed(name, !body.classList.contains('collapsed'));
    });
  });
  const states = loadSectionStates();
  ['inventory','vendor','history','noMatch','costReport'].forEach(name => {
    setSectionCollapsed(name, !!states[name]);
  });
}

// El botón del tema, enganchado al cargar (paso 30 del plan): vivía en el
// bloque grande del index, entre los enganches de los menús.
document.getElementById('themeToggle').addEventListener('click', toggleTheme);
