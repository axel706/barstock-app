// ── Pour·IQ, Admin y Variance del escritorio, su HTML ────────────────────
//
// Las secciones #pourIqSection, #adminSection y #consumptionSection de la
// barra lateral (Pour·IQ, Admin y Variance). Las llenan
// par-intelligence-section.js, admin-panel.js y consumption-match.js.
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
  </div>

  <div class="card section-card" id="consumptionSection">
    <div class="section-header-row">
      <div style="flex:1 1 auto">
        <div class="sectionhead">
          <div>
            <strong><span class="section-title">Variance</span></strong>
            <div class="small muted">What was sold against what was actually poured, by category.</div>
          </div>
        </div>
      </div>
      <button onclick="BarStockConsumptionMatch && BarStockConsumptionMatch.render()" class="section-toggle" title="Refresh"><i class="ti ti-refresh" aria-hidden="true"></i></button>
      <button onclick="toggleFocusMode('consumptionSection','Variance')" class="section-toggle focus-max-btn" data-label="Variance" title="Focus mode"><i class="ti ti-viewport-wide" aria-hidden="true"></i></button>
    </div>
    <div class="section-body" id="consumptionSectionBody">
      <div id="cmBody"></div>
    </div>
  </div>`;
  var aqui = document.currentScript;
  aqui.insertAdjacentHTML('beforebegin', HTML);
  aqui.remove();
})();
