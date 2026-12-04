// ── La sección Costs del escritorio, su HTML ─────────────────────────────
//
// El reporte de costos (#costReportSection): Reports › Costs de la barra
// lateral. Lo llenan cost-report.js y cost-report-steps.js.
//
// Salió TAL CUAL de index.html (fase 4 de docs/plan-index.md). Este
// <script> va en el index justo donde estaba el HTML: el navegador lo corre
// al llegar ahí, el HTML queda delante de él y él se quita. El DOM es el
// mismo y en el mismo momento. Es texto entre comillas invertidas: una
// comilla invertida, una barra invertida o un "${" van escapados.
(function () {
  var HTML = `  <div class="card section-card cr-section" id="costReportSection">
    <div class="section-header-row">
      <div style="flex:1 1 auto">
        <div class="sectionhead">
          <div>
            <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
              <strong><span class="section-title">Costs</span></strong>
              <div id="crPeriodToggle" style="display:flex;align-items:center;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);border-radius:20px;padding:2px;gap:2px;">
                <button id="crToggleWeekly" onclick="BarStockCostReport.setPeriodMode('weekly')" style="font-size:11px;font-weight:700;padding:4px 12px;border-radius:18px;border:none;cursor:pointer;background:#38bdf8;color:#0f172a;font-family:inherit;transition:all 0.18s ease;">Weekly</button>
                <button id="crToggleMonthly" onclick="BarStockCostReport.setPeriodMode('monthly')" style="font-size:11px;font-weight:700;padding:4px 12px;border-radius:18px;border:none;cursor:pointer;background:transparent;color:#94a3b8;font-family:inherit;transition:all 0.18s ease;">Monthly</button>
              </div>
            </div>
            <div class="small muted" id="crSectionDesc">Capture weekly invoices by vendor, track COGS against benchmarks, and compare against last year.</div>
          </div>
        </div>
      </div>
      <button onclick="toggleFocusMode('costReportSection','Wine & Liquor Cost')" class="section-toggle focus-max-btn" title="Focus mode"><i class="ti ti-viewport-wide" aria-hidden="true" style="font-size:18px"></i></button>
    </div>
    <div class="section-body" id="costReportSectionBody">

      <div class="cr-stepper" id="crStepper"></div>

      <div class="cr-layout">
      <div class="cr-main">
      <div class="cr-main-scroll">

      <div class="cr-subsection" data-cr-step="1">
        <div class="cr-subsection-header"><h3 class="cr-subsection-title" id="crPeriodQuestion">Which week are you reporting?</h3></div>

        <!-- Tarjetas con los periodos ya calculados. Las pinta
             BarStockCostSteps.renderPeriodStep() -->
        <div id="crPeriodCards" class="cr-period-cards"></div>

        <button type="button" class="cr-custom-toggle" id="crCustomToggle"
                onclick="BarStockCostSteps.toggleCustomRange()">
          <i class="ti ti-calendar-plus" aria-hidden="true"></i> Custom range
        </button>

        <!-- Los inputs de siempre. Se conservan intactos porque getValues()
             lee crPeriodFrom y crPeriodTo; las tarjetas solo los rellenan. -->
        <div class="cr-period-grid" id="crCustomRange" style="display:none">
          <div><label>From</label><input type="date" id="crPeriodFrom" onchange="BarStockCostSteps.onDateEdited()"></div>
          <div><label>To</label><input type="date" id="crPeriodTo" onchange="BarStockCostSteps.onDateEdited()"></div>
        </div>

        <div class="cr-recent-head">Recent periods</div>
        <div id="crRecentPeriods" class="cr-recent-list"></div>
      </div>

      <div class="cr-subsection" id="crMonthlyBuildSection" data-cr-step="1" style="display:none;">
        <div class="cr-subsection-header" style="margin-bottom:10px;">
          <h3 class="cr-subsection-title">Build from weekly reports <span class="small muted" style="font-weight:400;font-size:12px;">(optional)</span></h3>
        </div>
        <div style="font-size:13px;color:var(--text);margin-bottom:10px;opacity:0.8;">Select one or more weekly reports to automatically sum their invoices and sales into this monthly report.</div>
        <div id="crCalendar" style="margin-bottom:12px">
          <div id="crCalendarYears" style="display:flex;gap:6px;margin-bottom:8px;flex-wrap:wrap"></div>
          <div id="crCalendarMonths" style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px"></div>
        </div>
        <div id="crMonthlyReportsList" style="display:flex;flex-direction:column;gap:6px;margin-bottom:12px;"></div>
        <button class="cr-btn-secondary" id="crMonthlyApplyBtn" onclick="BarStockCostReport.applyWeeklyReports()" style="display:none;">Apply selected reports</button>
      </div>

      <div class="cr-subsection" data-cr-step="2">
        <div class="cr-subsection-header">
          <h3 class="cr-subsection-title">Purchases by Vendor</h3>
          <!-- El boton "+ Add custom vendor" se movio al grid, como ultima
               tarjeta, junto a las que va a crear. -->
        </div>
        <div class="cr-vendor-list" id="crVendorsContainer"></div>
      </div>

      <div class="cr-subsection" data-cr-step="3">
        <div class="cr-subsection-header"><h3 class="cr-subsection-title">Sales &amp; Targets</h3></div>

        <!-- Una tarjeta por categoria. Los seis inputs son los MISMOS de
             siempre (crWineSales, crWineTarget, crLiquorSales,
             crLiquorTarget, crWineSalesLY, crLiquorSalesLY): solo cambio
             donde viven. getValues() sigue leyendo exactamente lo mismo.
             Los targets se esconden detras de "edit" porque casi nunca
             cambian; lo que gana espacio es el resultado. -->
        <div class="cr-cat-grid">

          <div class="cr-cat" id="crCatWine">
            <div class="cr-cat-head">
              <i class="ti ti-glass-full" aria-hidden="true"></i>
              <span class="cr-cat-name">Wine</span>
              <span class="cr-cat-flag" id="crWineFlag"></span>
            </div>

            <div class="cr-cat-cost">
              <span><i class="ti ti-receipt" aria-hidden="true"></i> Cost captured</span>
              <strong id="crWineCostEcho">$0.00</strong>
            </div>

            <label class="cr-cat-label" for="crWineSales">Sales this period</label>
            <div class="cr-cat-input"><span>$</span>
              <input type="number" id="crWineSales" step="0.01" placeholder="0.00" oninput="BarStockCostReport.updatePreview()">
            </div>

            <div class="cr-cat-ly">
              <div>
                <label class="cr-cat-label" for="crWineSalesLY">Same period last year</label>
                <div class="cr-cat-input sm"><span>$</span>
                  <input type="number" id="crWineSalesLY" step="0.01" placeholder="0.00" oninput="BarStockCostReport.updatePreview()">
                </div>
              </div>
              <span class="cr-cat-delta" id="crWineDelta"></span>
            </div>

            <div class="cr-cat-result">
              <div class="cr-cat-cogs" id="crWineCogsBig">—</div>
              <div class="cr-cat-target">
                COGS &middot; target <strong id="crWineTargetEcho">22</strong>%
                <button type="button" class="cr-cat-edit" onclick="BarStockCostSteps.toggleTarget('wine')">edit</button>
              </div>
              <div class="cr-cat-input sm cr-target-row" id="crWineTargetRow" style="display:none">
                <input type="number" id="crWineTarget" step="0.01" value="22" oninput="BarStockCostReport.updatePreview()"><span>%</span>
              </div>
              <div class="cr-cat-gap" id="crWineGap"></div>
            </div>
          </div>

          <div class="cr-cat" id="crCatLiquor">
            <div class="cr-cat-head">
              <i class="ti ti-bottle" aria-hidden="true"></i>
              <span class="cr-cat-name">Liquor</span>
              <span class="cr-cat-flag" id="crLiquorFlag"></span>
            </div>

            <div class="cr-cat-cost">
              <span><i class="ti ti-receipt" aria-hidden="true"></i> Cost captured</span>
              <strong id="crLiquorCostEcho">$0.00</strong>
            </div>

            <label class="cr-cat-label" for="crLiquorSales">Sales this period</label>
            <div class="cr-cat-input"><span>$</span>
              <input type="number" id="crLiquorSales" step="0.01" placeholder="0.00" oninput="BarStockCostReport.updatePreview()">
            </div>

            <div class="cr-cat-ly">
              <div>
                <label class="cr-cat-label" for="crLiquorSalesLY">Same period last year</label>
                <div class="cr-cat-input sm"><span>$</span>
                  <input type="number" id="crLiquorSalesLY" step="0.01" placeholder="0.00" oninput="BarStockCostReport.updatePreview()">
                </div>
              </div>
              <span class="cr-cat-delta" id="crLiquorDelta"></span>
            </div>

            <div class="cr-cat-result">
              <div class="cr-cat-cogs" id="crLiquorCogsBig">—</div>
              <div class="cr-cat-target">
                COGS &middot; target <strong id="crLiquorTargetEcho">15</strong>%
                <button type="button" class="cr-cat-edit" onclick="BarStockCostSteps.toggleTarget('liquor')">edit</button>
              </div>
              <div class="cr-cat-input sm cr-target-row" id="crLiquorTargetRow" style="display:none">
                <input type="number" id="crLiquorTarget" step="0.01" value="15" oninput="BarStockCostReport.updatePreview()"><span>%</span>
              </div>
              <div class="cr-cat-gap" id="crLiquorGap"></div>
            </div>
          </div>

        </div>
      </div>

      <div class="cr-subsection" data-cr-step="3">
        <div class="cr-subsection-header"><h3 class="cr-subsection-title">Notes (optional)</h3></div>
        <textarea id="crNotes" placeholder="Add comments about this week's performance, anomalies, special events..."></textarea>
      </div>

      <div class="cr-subsection" data-cr-step="4">
        <div class="cr-subsection-header"><h3 class="cr-subsection-title">Report Preview</h3></div>

        <!-- Pestañas internas. Las cuatro tablas de siempre siguen abajo,
             intactas y con sus mismos ids; solo se muestran de una en una.
             La primera pestaña son los hallazgos, que se generan a partir
             de esas mismas cifras. -->
        <div class="cr-rev-tabs" id="crReviewTabs">
          <button type="button" class="cr-rev-tab active" data-rev="findings" onclick="BarStockCostSteps.reviewTab('findings')">
            <i class="ti ti-bulb" aria-hidden="true"></i> Findings
          </button>
          <button type="button" class="cr-rev-tab" data-rev="purchases" onclick="BarStockCostSteps.reviewTab('purchases')">Purchases</button>
          <button type="button" class="cr-rev-tab" data-rev="benchmark" onclick="BarStockCostSteps.reviewTab('benchmark')">Benchmark</button>
          <button type="button" class="cr-rev-tab" data-rev="yoy" onclick="BarStockCostSteps.reviewTab('yoy')">Year over year</button>
        </div>

        <div class="cr-rev-pane" data-rev-pane="findings">
          <div id="crFindings"></div>
        </div>

        <div class="cr-rev-pane" data-rev-pane="purchases" style="display:none">
        <div class="cr-preview-banner">Purchases Overview</div>
        <div class="cr-preview-table-wrapper">
          <table class="cr-preview-table" id="crPurchasesTable">
            <thead><tr id="crPurchasesHead"></tr></thead>
            <tbody id="crPurchasesBody"></tbody>
            <tfoot><tr id="crPurchasesFoot"></tr></tfoot>
          </table>
        </div>

        <div id="crVendorShare" class="cr-share"></div>
        </div><!-- /pane purchases -->

        <div class="cr-rev-pane" data-rev-pane="benchmark" style="display:none">
        <div class="cr-preview-banner">Cost Benchmark Comparison</div>
        <div class="cr-preview-table-wrapper">
          <table class="cr-preview-table">
            <thead>
              <tr><th>Category</th><th class="cr-right">Sales</th><th class="cr-right">Target %</th><th class="cr-right">Expected Cost</th><th class="cr-right">Real Cost</th></tr>
            </thead>
            <tbody id="crBenchmarkBody"></tbody>
            <tfoot><tr id="crBenchmarkFoot"></tr></tfoot>
          </table>
        </div>

        <div class="cr-preview-banner">Cost Performance</div>
        <div class="cr-preview-table-wrapper">
          <table class="cr-preview-table">
            <thead>
              <tr><th>Category</th><th class="cr-right">Sales</th><th class="cr-right">COGS %</th></tr>
            </thead>
            <tbody id="crPerformanceBody"></tbody>
          </table>
        </div>

        </div><!-- /pane benchmark -->

        <div class="cr-rev-pane" data-rev-pane="yoy" style="display:none">
        <div class="cr-preview-banner">Year-over-Year Comparison</div>
        <div class="cr-preview-table-wrapper">
          <table class="cr-preview-table">
            <thead>
              <tr><th>Category</th><th class="cr-right">Sales LY</th><th class="cr-right">Expected Cost LY</th><th class="cr-right">Sales Chg</th><th class="cr-right">Spend Chg vs LY</th></tr>
            </thead>
            <tbody id="crYoyBody"></tbody>
          </table>
        </div>

        <div id="crSmartNotes"></div>
        </div><!-- /pane yoy -->

      </div>

      <!-- Los botones Reset / Save / PDF / Email vivian aqui. Se movieron
           al panel lateral, donde estan siempre visibles sin tener que
           llegar al final del paso 4. -->

      <div class="cr-subsection" data-cr-step="5">
        <div class="cr-subsection-header"><h3 class="cr-subsection-title">Saved Reports</h3></div>
        <div id="crHistoryContainer"></div>

        <!-- Comparar vivia al fondo del paso 4, huerfano despues del
             preview. Aqui tiene sentido: comparar ES elegir un reporte
             guardado, y los reportes guardados estan justo arriba. -->
        <div id="crCompareSection" style="margin-top:18px;border-top:0.5px solid rgba(255,255,255,.08);padding-top:16px;">
          <div class="cr-subsection-header" style="margin-bottom:10px;">
            <h3 class="cr-subsection-title">Compare with current <span class="small muted" style="font-weight:400;font-size:12px;">(optional)</span></h3>
            <button class="cr-btn-secondary" id="crCompareToggleBtn" onclick="BarStockCostReport.toggleCompareSelector()">+ Select report to compare</button>
          </div>
          <div id="crCompareSelectorWrap" style="display:none;margin-bottom:12px;">
            <select id="crCompareSelect" style="width:100%;" onchange="BarStockCostReport.loadComparison(this.value)">
              <option value="">— Select a saved report —</option>
            </select>
          </div>
          <div id="crComparePreview"></div>
        </div>
      </div>

      </div><!-- /cr-main-scroll -->

      <div class="cr-step-footer" id="crStepFooter">
        <button class="cr-step-back" id="crStepBack" onclick="BarStockCostSteps.back()">
          <i class="ti ti-arrow-left" aria-hidden="true"></i> <span id="crStepBackLabel">Back</span>
        </button>
        <span class="cr-step-pos" id="crStepPos"></span>
        <button class="cr-step-next" id="crStepNext" onclick="BarStockCostSteps.next()">
          <span id="crStepNextLabel">Next</span> <i class="ti ti-arrow-right" aria-hidden="true"></i>
        </button>
      </div>

      </div><!-- /cr-main -->

      <aside class="cr-side" id="crSidePanel"></aside>
      </div><!-- /cr-layout -->

    </div>
  </div>`;
  var aqui = document.currentScript;
  aqui.insertAdjacentHTML('beforebegin', HTML);
  aqui.remove();
})();
