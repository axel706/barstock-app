// ── Pour·IQ y Admin del escritorio, su HTML ──────────────────────────────
//
// Las secciones #pourIqSection y #adminSection de la barra lateral. Las
// llenan par-intelligence-section.js y admin-panel.js. #consumptionSection
// (Variance) se fue el 2026-12-12.
//
// Salió TAL CUAL de index.html (fase 4 de docs/plan-index.md). Este
// <script> va en el index justo donde estaba el HTML: el navegador lo corre
// al llegar ahí, el HTML queda delante de él y él se quita. El DOM es el
// mismo y en el mismo momento. Es texto entre comillas invertidas: una
// comilla invertida, una barra invertida o un "${" van escapados.
(function () {
  var HTML = `  <div class="card section-card" id="pourIqSection">
    <div class="section-header-row">
      <div style="flex:1 1 auto">
        <div class="sectionhead">
          <div>
            <strong><span class="section-title">Pour-IQ&#x2122; &mdash; Par Intelligence</span></strong>
            <div class="small muted">Par level optimization based on historical usage patterns.</div>
          </div>
        </div>
      </div>
      <button onclick="toggleFocusMode('pourIqSection','Pour-IQ')" class="section-toggle focus-max-btn" title="Focus mode"><i class="ti ti-viewport-wide" aria-hidden="true" style="font-size:18px"></i></button><button id="pourIqToggle" class="section-toggle" title="Collapse or expand Pour-IQ">&#x2212;</button>
    </div>
    <div class="section-body" id="pourIqSectionBody">
      <div id="pourIqRoot"></div>
    </div>
  </div>

  <div class="card section-card" id="adminSection">
    <div class="section-header-row">
      <div style="flex:1 1 auto">
        <div class="sectionhead">
          <div>
            <strong><span class="section-title">Admin</span></strong>
            <div class="small muted">Approve sign up requests and manage locations.</div>
          </div>
        </div>
      </div>
      <button onclick="toggleFocusMode('adminSection','Admin')" class="section-toggle focus-max-btn" title="Focus mode"><i class="ti ti-viewport-wide" aria-hidden="true" style="font-size:18px"></i></button><button id="adminToggle" class="section-toggle" title="Collapse or expand Admin">&#x2212;</button>
    </div>
    <div class="section-body" id="adminSectionBody">
      <div id="adminRoot"></div>
    </div>
  </div>`;
  var aqui = document.currentScript;
  aqui.insertAdjacentHTML('beforebegin', HTML);
  aqui.remove();
})();
