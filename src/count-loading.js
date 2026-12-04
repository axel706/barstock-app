// ── La pantalla de carga con frases tras colocar una orden ───────────
//
// Vivía escrita dentro de index.html (el bloque 12 del mapa de
// docs/plan-index.md). Se sacó TAL CUAL, sin cambiar una línea: es el
// primer paso de partir el index ("mover sin cambiar"). Se carga en el
// mismo sitio donde estaba el bloque, justo después del HTML de
// #countLoadingOverlay, así que corre en el mismo momento que antes.
// La llama el bloque grande del index (showCountLoadingOverlay).
(function(){
  var phrases = [
    'FILLING UP YOUR BOTTLES...',
    'COUNTING EVERY LAST DROP...',
    'MAKING SURE NOTHING\'S ON THE ROCKS...'
  ];
  var _clTimer = null;
  var _clPhrase = null;
  var _clInterval = null;

  window.showCountLoadingOverlay = function(){
    var el = document.getElementById('countLoadingOverlay');
    if(!el) return;
    var phraseEl = document.getElementById('cla-phrase');
    var i = 0;
    phraseEl.textContent = phrases[0];

    clearInterval(_clInterval);
    clearTimeout(_clTimer);

    _clInterval = setInterval(function(){
      i = (i + 1) % phrases.length;
      phraseEl.style.opacity = '0';
      setTimeout(function(){ phraseEl.textContent = phrases[i]; phraseEl.style.opacity = '1'; }, 300);
    }, 1800);

    el.style.visibility = 'visible';
    el.style.opacity = '1';
    el.style.pointerEvents = 'all';
    el.style.transition = 'opacity 0.35s ease, visibility 0s linear 0s';

    _clTimer = setTimeout(function(){
      clearInterval(_clInterval);
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
      el.style.visibility = 'hidden';
      el.style.transition = 'opacity 0.35s ease, visibility 0s linear 0.35s';
      if(typeof bsOpenSection === 'function') bsOpenSection('vendor');
    }, 12000);
  };
})();
