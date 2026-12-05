// ── La portada del escritorio, su HTML ───────────────────────────────────
//
// #bsFocusGrid, la rejilla de tarjetas de la portada de antes. El Home
// del escritorio (desk-home.js) mueve a sus tarjetas los reportes de aquí
// por su id (#fgSub-…, #fgStats-…), que sigue llenando focus-stats.js.
//
// Salió TAL CUAL de index.html (fase 4 de docs/plan-index.md). Este
// <script> va en el index justo donde estaba el HTML: el navegador lo corre
// al llegar ahí, el HTML queda delante de él y él se quita. El DOM es el
// mismo y en el mismo momento. Es texto entre comillas invertidas: una
// comilla invertida, una barra invertida o un "${" van escapados.
(function () {
  var HTML = `  <div id="bsFocusGrid" class="bs-focus-grid">
    <div class="bs-focus-card card" onclick="bsOpenSection('inventory')">
      <div class="bs-focus-head">
        <i class="ti ti-package bs-focus-icon" aria-hidden="true"></i>
        <div class="bs-focus-title">Inventory</div>
      </div>
      <div class="bs-focus-sub" id="fgSub-inventory">Loading...</div>
      <div class="bs-focus-stats" id="fgStats-inventory"></div>
    </div>
    <div class="bs-focus-card card" onclick="bsOpenSection('vendor')">
      <div class="bs-focus-head">
        <i class="ti ti-shopping-cart bs-focus-icon" aria-hidden="true"></i>
        <div class="bs-focus-title">Orders</div>
      </div>
      <div class="bs-focus-sub" id="fgSub-vendor">Review active orders</div>
      <div class="bs-focus-stats" id="fgStats-vendor"></div>
    </div>
    <div class="bs-focus-card card" onclick="bsOpenSection('history')">
      <div class="bs-focus-head">
        <i class="ti ti-history bs-focus-icon" aria-hidden="true"></i>
        <div class="bs-focus-title">History</div>
      </div>
      <div class="bs-focus-sub" id="fgSub-history">Previously placed orders</div>
      <div class="bs-focus-stats" id="fgStats-history"></div>
    </div>
    <div class="bs-focus-card card" onclick="bsOpenSection('noMatch')">
      <div class="bs-focus-head">
        <i class="ti ti-alert-circle bs-focus-icon" aria-hidden="true"></i>
        <div class="bs-focus-title">Unmatched</div>
      </div>
      <div class="bs-focus-sub" id="fgSub-noMatch">Items needing review</div>
      <div class="bs-focus-stats" id="fgStats-noMatch"></div>
    </div>
    <div class="bs-focus-card card" onclick="bsOpenSection('costReport')">
      <div class="bs-focus-head">
        <i class="ti ti-chart-bar bs-focus-icon" aria-hidden="true"></i>
        <div class="bs-focus-title">Costs</div>
      </div>
      <div class="bs-focus-sub" id="fgSub-costReport">Track COGS vs benchmarks</div>
      <div class="bs-focus-stats" id="fgStats-costReport"></div>
    </div>
    <div class="bs-focus-card card" onclick="bsOpenSection('consumption'); if (window.BarStockConsumptionMatch) BarStockConsumptionMatch.render();">
      <div class="bs-focus-head">
        <i class="ti ti-chart-histogram bs-focus-icon" aria-hidden="true"></i>
        <div class="bs-focus-title">Variance</div>
      </div>
      <div class="bs-focus-sub" id="fgSub-consumption">Loss by category</div>
      <div class="bs-focus-stats" id="fgStats-consumption"></div>
    </div>
    <div class="bs-focus-card card" onclick="bsOpenSection('pourIq')">
      <div class="bs-focus-head">
        <i class="ti ti-brain bs-focus-icon" aria-hidden="true"></i>
        <div class="bs-focus-title">Pour-IQ&#x2122;</div>
      </div>
      <div class="bs-focus-sub" id="fgSub-pourIq">Par level intelligence</div>
      <div class="bs-focus-stats" id="fgStats-pourIq"></div>
    </div>

    <!-- Octava tarjeta. Lo que ves aqui es lo que ve TODO el mundo; para
         el admin, auth.js la reemplaza por el acceso a la seccion.
         Se hace en este orden a proposito: si auth.js fallara, todos ven
         "mas en camino" y nadie ve Admin. Al reves, un error dejaria la
         puerta a la vista.
         Ocultarla con display:none no servia: .bs-focus-card trae
         display:flex !important en app.css y le gana al estilo en linea. -->
    <div class="bs-focus-card card" id="bsAdminFocusCard">
      <div class="bs-soon">
        <div class="bs-soon-icons">
          <i class="ti ti-sparkles" aria-hidden="true"></i>
          <i class="ti ti-tools" aria-hidden="true"></i>
          <i class="ti ti-rocket" aria-hidden="true"></i>
        </div>
        <div class="bs-soon-title">More on the way</div>
        <div class="bs-soon-sub">New features in the works</div>
      </div>
    </div>

  </div>`;
  var aqui = document.currentScript;
  aqui.insertAdjacentHTML('beforebegin', HTML);
  aqui.remove();
})();
