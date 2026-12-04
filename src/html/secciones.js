// ── Inventory, Orders, History y Unmatched, su HTML ──────────────────────
//
// Las secciones #inventorySection, #vendorSection, #historySection y
// #noMatchSection. En el escritorio de hoy, Inventory y Orders llevan su
// pantalla nueva encima (desk-inventory, desk-orders) y esconden ésta, que
// render() y los modales siguen usando; History ya no la abre nada;
// Unmatched sigue tal cual.
//
// Salió TAL CUAL de index.html (fase 4 de docs/plan-index.md). Este
// <script> va en el index justo donde estaba el HTML: el navegador lo corre
// al llegar ahí, el HTML queda delante de él y él se quita. El DOM es el
// mismo y en el mismo momento. Es texto entre comillas invertidas: una
// comilla invertida, una barra invertida o un "${" van escapados.
(function () {
  var HTML = `  <div class="card section-card" id="inventorySection">
    <div class="section-header-row">
      <div style="flex:1 1 auto">
        <div class="sectionhead inventory-header-row">
          <div>
            <strong><span class="section-title">Inventory</span></strong>
            <div class="small muted">View, search, and edit all inventory items, counts, suggested levels, and prices.</div>
          </div>
        </div>
      </div>
      <button onclick="BarStockAutoCategory && BarStockAutoCategory.run()" class="section-toggle" title="Assign categories automatically"><i class="ti ti-tags" aria-hidden="true" style="font-size:18px"></i></button>
        <button onclick="BarStockBottleAssign && BarStockBottleAssign.run()" class="section-toggle" title="Assign bottle shapes and sizes"><i class="ti ti-bottle" aria-hidden="true"></i></button>
      <button onclick="toggleFocusMode('inventorySection','Inventory')" class="section-toggle focus-max-btn" title="Focus mode"><i class="ti ti-viewport-wide" aria-hidden="true" style="font-size:18px"></i></button>
    </div>
    <div class="section-body" id="inventorySectionBody">
      <!-- Barra de conteo en curso. Vive aquí, encima de los controles de
           Inventory, porque es donde empieza y donde termina un conteo.
           La rellena count-resume.js y está vacía —sin ocupar sitio—
           mientras no haya una sesión a medias. -->
      <div id="countResumeHost"></div>
      <div class="inventory-controls-top">
        <div class="tabs" id="inventoryVendorTabs"></div>
        <div class="inventory-tools">
          <button id="addInventoryItemBtn">Add New Item</button>
          <!-- Atajo al mismo sitio al que lleva el paso 2 del ciclo. Ya
               no esta oculto tras el candado de admin: mientras lo
               estuvo, nadie del staff podia contar, que es precisamente
               para quien se hizo. -->
          <button id="takeInventoryBtn" type="button" style="display:none"><i class="ti ti-scan" aria-hidden="true" style="font-size:15px;vertical-align:-2px;margin-right:5px"></i>Take inventory</button>
          <input id="searchInput" placeholder="Filter current order" style="margin-left:auto;max-width:240px" />
        </div>
      </div>
      <select id="vendorFilter" class="hidden" aria-hidden="true">
        <option value="ALL">All Vendors</option>
        <option value="LOOP">LOOP</option>
        <option value="SOUTHERN">SOUTHERN</option>
        <option value="BREAKTHRU">BREAKTHRU</option>
        <option value="WINE MERCHANT">WINE MERCHANT</option>
        <option value="UNKNOWN">UNKNOWN</option>
      </select>
      <div class="inv-layout">
        <div class="tablewrap" style="flex:1;min-width:0">
          <table>
            <thead><tr><th class="col-code" style="width:55px">CODE</th><th class="col-item">ITEM</th><th class="col-vendor" style="width:100px">VENDOR</th><th class="col-onhand" style="width:72px">ON HAND</th><th class="col-avg" style="width:68px;cursor:pointer;user-select:none" id="avgWkHeader" onclick="toggleAvgWkColumn()" title="Show/hide AVG/WK">AVG/WK</th><th class="col-sugg" style="width:78px">SUGGESTED</th><th class="col-toorder" style="width:72px">TO ORDER</th><th class="col-value" style="width:72px">VALUE</th></tr></thead>
            <tbody id="inventoryBody"></tbody>
          </table>
        </div>
        <div class="inv-item-panel" id="invItemPanel">
          <!-- El layout va ENTERO en app.css (#invPanelBody). Aqui habia
               un style="display:flex" en linea, y un estilo en linea le
               gana a cualquier regla del CSS: la rejilla de filas fijas
               que se escribio alla nunca llego a aplicarse, y el panel
               siguio repartiendo el sobrante como flex. -->
          <div id="invPanelBody"></div>
        </div>
      </div>
    </div>
  </div>

  <div class="card section-card" id="vendorSection">
    <div class="section-header-row">
      <div style="flex:1 1 auto">
        <div class="sectionhead vendor-header-row">
          <div>
            <strong><span class="section-title">Orders</span></strong>
            <div class="small muted">Review active orders by vendor, adjust final quantities, and place orders.</div>
          </div>
          <div class="vendor-summary" id="vendorSummary">Current list: 0 codes | 0 bottles | 0 edited</div>
        </div>
      </div>
      <button onclick="toggleFocusMode('vendorSection','Orders')" class="section-toggle focus-max-btn" title="Focus mode"><i class="ti ti-viewport-wide" aria-hidden="true" style="font-size:18px"></i></button>
    </div>
    <div class="section-body vendor-section-inner" id="vendorSectionBody">
      <div class="vendor-controls-top">
        <div class="tabs" id="vendorTabs"></div>
      </div>
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:6px;font-size:11px;color:var(--sub)">
        <span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:rgba(239,68,68,.6);margin-right:4px"></span>Urgent (&lt;25% in stock)</span>
        <span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:rgba(245,158,11,.6);margin-right:4px"></span>Low (25–60%)</span>
        <span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:rgba(255,255,255,.2);margin-right:4px"></span>OK (&gt;60%)</span>
      </div>
      <div class="vendor-controls-bottom">
        <button type="button" id="addToOrderBtn" class="tb-pill tb-pill--add" disabled
                aria-label="Add a product to this order"><i class="ti ti-plus" aria-hidden="true"></i><span class="tb-label">Add product</span></button>
        <div class="toolbar-group vendor-export-wrap tb-wrap" style="position:relative">
          <button id="vendorExportMenuBtn" class="tb-pill tb-pill--export" aria-label="Export this order"><i class="ti ti-file-export" aria-hidden="true"></i><span class="tb-label">Export ▾</span></button>
          <div id="vendorExportMenu" class="menu hidden">
            <button id="exportVendorCsvBtn">Export CSV</button>
            <button id="exportVendorXlsxBtn">Export XLSX</button>
            <button id="exportVendorJpgBtn">Export JPG</button>
            <button id="exportVendorLoopBtn">Export LOOP (Upload Ready)</button>
          </div>
        </div>
        <!-- Quick Order no se colapsa. Add product y Export actuan sobre la
             orden que tienes delante; este abre una orden aparte, asi que
             darle la misma pinta que a los otros dos invita a confundirlos.
             Y tres circulos seguidos sin texto son una adivinanza. -->
        <button id="quickOrderBtn" class="success ui-control"><i class="ti ti-bolt" aria-hidden="true" style="font-size:18px;margin-right:7px;vertical-align:-2px"></i>Quick Order</button>
        <input id="vendorSearchInput" placeholder="Filter current order" />
      </div>
      <div class="vsp-layout">
        <div class="vendor-table-shell">
          <div class="tablewrap" id="vendorExportArea">
          <table>
            <colgroup>
              <col class="vendor-col">
              <col class="badge-col">
              <col class="item-col">
              <col class="onhand-col">
              <col class="suggested-col">
              <col class="toorder-col-width">
              <col class="final-col">
            </colgroup>
            <thead><tr><th class="col-vendor">VENDOR</th><th class="badgehead"></th><th class="col-item">ITEM</th><th class="col-onhand">ON HAND</th><th class="col-sugg">SUGGESTED</th><th class="toorder-head col-toorder">TO ORDER</th><th class="col-final">FINAL ORDER</th></tr></thead>
            <tbody id="vendorBody"></tbody>
          </table>
        </div>
        </div>
        <div class="vsp-panel" id="vspPanel">
          <div class="vsp-panel-header" id="vspPanelHeader">
            <i class="ti ti-shopping-cart" style="font-size:22px;color:#38bdf8" aria-hidden="true"></i>
            <span class="vsp-panel-title" id="vspPanelTitle">Order summary</span>
            <button id="orderAnalysisBtn" onclick="openOrderAnalysisModal()" title="AI order analysis" style="background:none;border:1px solid rgba(255,255,255,.12);border-radius:50%;width:28px;height:28px;display:flex;align-items:center;justify-content:center;cursor:pointer;margin-left:auto;flex-shrink:0;transition:border-color .15s"><i class="ti ti-brain" style="font-size:14px;color:#f59e0b" aria-hidden="true"></i></button>
          </div>
          <div class="vsp-panel-body" id="vspPanelBody"></div>
        </div>
      </div>
      <div class="vendor-placebar hidden" id="placeOrderBar" style="display:none !important">
        <div class="vendor-subtotal" id="vendorSubtotalBox">
          <div>
            <div class="label">Order Subtotal</div>
            <div class="amount" id="vendorSubtotalAmount">$0.00</div>
          </div>
        </div>
        <button id="placeOrderBtn" class="success">PLACE ORDER</button>
      </div>
    </div>
  </div>

  <div class="card section-card" id="historySection">
    <div class="section-header-row">
      <div style="flex:1 1 auto">
        <div class="sectionhead">
          <div>
            <strong><span class="section-title">History</span></strong>
            <div class="small muted">Browse previously placed orders, filter them, and export or reopen them when needed.</div>
          </div>
        </div>
      </div>
      <button onclick="toggleFocusMode('historySection','History')" class="section-toggle focus-max-btn" title="Focus mode"><i class="ti ti-viewport-wide" aria-hidden="true" style="font-size:18px"></i></button>
    </div>
    <div class="section-body" id="historySectionBody">
      <!-- Gasto por categoria. Vive en Order History y no en Costs porque
           sale de las ordenes colocadas, que es de lo que trata esta
           seccion. Costs son las facturas capturadas a mano: otra fuente. -->
      <div id="spendByCat" class="sp-wrap"></div>
      <div class="oh-toolbar">
        <button class="bs-btn bs-btn-default" id="ohExportBtn" title="Export order history to JSON">
          <i class="ti ti-upload" aria-hidden="true"></i> Export orders
        </button>
        <button class="bs-btn bs-btn-default" id="ohImportBtn" title="Import order history from JSON">
          <i class="ti ti-download" aria-hidden="true"></i> Import orders
        </button>
        <button class="bs-btn bs-btn-default bs-btn-danger" id="ohResetBtn" title="Delete all order history">
          <i class="ti ti-trash" aria-hidden="true"></i> Reset orders
        </button>
        <input type="file" id="ohImportFile" accept="application/json" style="display:none;">
      </div>
      <div id="historyList" class="history-list"></div>
    </div>
  </div>

  <div class="card section-card" id="noMatchSection">
    <div class="section-header-row">
      <div style="flex:1 1 auto">
        <div class="sectionhead">
          <div>
            <strong><span class="section-title">Unmatched</span></strong>
            <div class="small muted">Resolve unmatched count items by linking them or creating new inventory records.</div>
          </div>
        </div>
      </div>
      <button onclick="toggleFocusMode('noMatchSection','Unmatched')" class="section-toggle focus-max-btn" title="Focus mode"><i class="ti ti-viewport-wide" aria-hidden="true" style="font-size:18px"></i></button>
    </div>
    <div class="section-body" id="noMatchSectionBody">
      <div class="tablewrap">
        <table>
          <thead><tr><th>RAW ITEM</th><th>COUNT</th><th>SUGGESTED MATCH</th><th>ACTIONS</th></tr></thead>
          <tbody id="noMatchBody"></tbody>
        </table>
      </div>
    </div>
  </div>`;
  var aqui = document.currentScript;
  aqui.insertAdjacentHTML('beforebegin', HTML);
  aqui.remove();
})();
