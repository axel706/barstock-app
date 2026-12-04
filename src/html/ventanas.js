// ── Las ventanas del inventario, su HTML ─────────────────────────────────
//
// Las ventanas de antes de los módulos: crear desde Unmatched (#modalBg),
// producto nuevo, editar, enlazar, la vista previa del import, editar la
// fecha de una orden, la categoría y el Quick order de antes (que Q-O
// reemplazó en el escritorio; sigue en el DOM).
//
// Salió TAL CUAL de index.html (fase 4 de docs/plan-index.md). Este
// <script> va en el index justo donde estaba el HTML: el navegador lo corre
// al llegar ahí, el HTML queda delante de él y él se quita. El DOM es el
// mismo y en el mismo momento. Es texto entre comillas invertidas: una
// comilla invertida, una barra invertida o un "${" van escapados.
(function () {
  var HTML = `<div id="modalBg" class="modalbg hidden">
  <div class="modal">
    <h3 style="margin-top:0">Create Item from Unmatched</h3>
    <div class="formgrid">
      <div class="full"><label>Item name<br><input id="nmName" style="width:100%"></label></div>
      <div><label>Code<br><input id="nmCode" style="width:100%"></label></div>
      <div><label>Vendor<br>
        <select id="nmVendor" style="width:100%">
          <option value="LOOP">LOOP</option>
          <option value="SOUTHERN">SOUTHERN</option>
          <option value="BREAKTHRU">BREAKTHRU</option>
          <option value="WINE MERCHANT">WINE MERCHANT</option>
          <option value="UNKNOWN">UNKNOWN</option>
        </select>
      </label></div>
      <div><label>On Hand<br><input id="nmOnHand" type="number" step="0.01" style="width:100%"></label></div>
      <div><label>Suggested<br><input id="nmSuggested" type="number" step="0.01" style="width:100%"></label></div>
    </div>
    <div class="toolbar" style="margin-top:16px;justify-content:flex-end">
      <button id="modalCancel">Cancel</button>
      <button id="modalSave" class="primary">Save Item</button>
    </div>
  </div>
</div>

<div id="newItemModalBg" class="modalbg hidden">
  <div class="modal">
    <h3 style="margin-top:0">Create New Inventory Item</h3>
    <div class="small muted" style="margin-bottom:12px">Add a brand new product directly into Inventory.</div>
    <div class="formgrid">
      <div><label>Code<br><input id="newItemCode" style="width:100%"></label></div>
      <div><label>Vendor<br>
        <select id="newItemVendor" style="width:100%">
          <option value="LOOP">LOOP</option>
          <option value="SOUTHERN">SOUTHERN</option>
          <option value="BREAKTHRU">BREAKTHRU</option>
          <option value="WINE MERCHANT">WINE MERCHANT</option>
          <option value="UNKNOWN">UNKNOWN</option>
        </select>
      </label></div>
      <div class="full"><label>Item name<br><input id="newItemName" style="width:100%"></label></div>
      <div><label>On Hand<br><input id="newItemOnHand" type="number" step="0.01" style="width:100%"></label></div>
      <div><label>Suggested<br><input id="newItemSuggested" type="number" step="0.01" style="width:100%"></label></div>
      <div><label>Value<br><input id="newItemValue" type="number" min="0" step="0.01" style="width:100%" placeholder="0.00"></label></div>
      <div><label>Final Order Override<br><input id="newItemFinalOrder" type="number" step="1" min="0" style="width:100%" placeholder="Leave blank for auto"></label></div>
    </div>
    <div class="toolbar" style="margin-top:16px;justify-content:flex-end">
      <button id="newItemCancel">Cancel</button>
      <button id="newItemSave" class="primary">Save Item</button>
    </div>
  </div>
</div>

<div id="editModalBg" class="modalbg hidden">
  <div class="modal">
    <h3 style="margin-top:0">Edit Inventory Item</h3>
    <div class="formgrid">
      <div><label>Code<br><input id="editCode" style="width:100%"></label></div>
      <div><label>Vendor<br>
        <select id="editVendor" style="width:100%">
          <option value="LOOP">LOOP</option>
          <option value="SOUTHERN">SOUTHERN</option>
          <option value="BREAKTHRU">BREAKTHRU</option>
          <option value="WINE MERCHANT">WINE MERCHANT</option>
          <option value="UNKNOWN">UNKNOWN</option>
        </select>
      </label></div>
      <div class="full"><label>Item name<br><input id="editName" style="width:100%"></label></div>
      <div><label>On Hand<br><input id="editOnHand" type="number" step="0.01" style="width:100%"></label></div>
      <div><label>Suggested<br><input id="editSuggested" type="number" step="0.01" style="width:100%"></label></div>
      <div><label>Value<br><input id="editValue" type="number" step="0.01" min="0" style="width:100%" placeholder="0.00"></label></div>
      <div><label>Final Order Override<br><input id="editFinalOrder" type="number" step="1" min="0" style="width:100%" placeholder="Leave blank for auto"></label></div>
      <!-- La silueta no se edita con un desplegable a propósito. Un menú
           que dice "apothecary_squat" no permite comprobar nada; la
           botella dibujada sí. Se abre el mismo selector que el panel de
           conteo, así que no hay dos parrillas que mantener. -->
      <div class="full"><label>Bottle shape<br>
        <div class="edit-shape" id="editShapeRow">
          <div id="editShapeSil"></div>
          <div class="edit-shape-txt">
            <b id="editShapeName">—</b>
            <span id="editShapeSub"></span>
          </div>
          <button type="button" id="editShapeBtn">Change</button>
        </div>
      </label></div>
    </div>
    <div class="toolbar" style="margin-top:16px;justify-content:space-between">
      <button id="editDelete" class="danger">Delete Item</button>
      <div class="toolbar">
        <button id="editCancel">Cancel</button>
        <button id="editSave" class="primary">Save Changes</button>
      </div>
    </div>
  </div>
</div>

<div id="linkModalBg" class="modalbg hidden">
  <div class="modal">
    <h3 style="margin-top:0">Link Unmatched to Existing Item</h3>
    <div class="small muted" id="linkRawLabel" style="margin-bottom:12px"></div>
    <div class="formgrid">
      <div class="full"><label>Search existing item<br><input id="linkSearch" style="width:100%" placeholder="Type part of the item name"></label></div>
      <div class="full">
        <label>Choose item<br>
          <select id="linkSelect" size="10" style="width:100%;height:260px"></select>
        </label>
      </div>
      <div class="full"><label><input type="checkbox" id="linkUseCount" checked> Use imported count as ON HAND for the linked item</label></div>
    </div>
    <div class="toolbar" style="margin-top:16px;justify-content:flex-end">
      <button id="linkCancel">Cancel</button>
      <button id="linkSave" class="primary">Save Link</button>
    </div>
  </div>
</div>

<div id="previewModalBg" class="modalbg hidden">
  <div class="modal" style="width:min(900px,100%)">
    <h3 style="margin-top:0">Weekly Import Preview</h3>
    <div class="small muted" id="previewLabel" style="margin-bottom:12px"></div>
    <div class="grid" style="grid-template-columns:repeat(4,1fr);margin-top:0">
      <div class="card"><div class="muted">Matched rows</div><div class="metric" id="previewMatchesMetric">0</div></div>
      <div class="card"><div class="muted">No matches</div><div class="metric" id="previewNoMatchesMetric">0</div></div>
      <div class="card"><div class="muted">Rows that change ON HAND</div><div class="metric" id="previewChangesMetric">0</div></div>
      <div class="card"><div class="muted">Items to order after apply</div><div class="metric" id="previewToOrderMetric">0</div></div>
    </div>
    <div class="sectionhead" style="margin-top:6px"><strong>Sample of updates</strong><div class="small muted">First rows only, just to review before you commit.</div></div>
    <div class="tablewrap" style="max-height:260px">
      <table>
        <thead><tr><th>ITEM</th><th>OLD ON HAND</th><th>NEW ON HAND</th><th>NEW TO ORDER</th><th>VENDOR</th></tr></thead>
        <tbody id="previewBody"></tbody>
      </table>
    </div>
    <div class="sectionhead" style="margin-top:14px"><strong>Vendor order snapshot</strong><div class="small muted">Codes and total bottles after this import is applied.</div></div>
    <div class="tablewrap" style="max-height:190px">
      <table>
        <thead><tr><th>VENDOR</th><th>CODES</th><th>BOTTLES</th></tr></thead>
        <tbody id="previewVendorBody"></tbody>
      </table>
    </div>
    <div style="display:flex;align-items:center;gap:10px;margin-top:14px;padding:10px 12px;background:rgba(56,189,248,.06);border-radius:10px;border:1px solid rgba(56,189,248,.15)">
      <i class="ti ti-calendar" style="color:#38bdf8;font-size:16px" aria-hidden="true"></i>
      <span style="font-size:13px;font-weight:600;color:var(--text)">Cycle week start</span>
      <input type="date" id="previewWeekStart" style="font-size:13px;padding:4px 8px;border-radius:6px;border:1px solid rgba(255,255,255,.15);background:var(--card);color:var(--text);margin-left:4px">
      <span class="small muted" id="previewWeekStartHint"></span>
    </div>
    <div class="toolbar" style="margin-top:16px;justify-content:flex-end">
      <button id="previewCancel">Cancel</button>
      <button id="previewApply" class="primary">Apply Import</button>
    </div>
  </div>
</div>

<div id="compareModalBg" class="modalbg hidden">
  <div class="modal" style="width:min(1080px,100%)">
    <h3 style="margin-top:0">Compare Orders</h3>
    <div id="compareModalNote" class="small muted" style="margin-bottom:12px">Compare two saved orders side by side.</div>
    <div id="compareSummary" class="compare-summary-grid"></div>
    <div id="compareSections"></div>
    <div class="toolbar" style="margin-top:16px;justify-content:flex-end">
      <button id="compareModalClose">Close</button>
    </div>
  </div>
</div>

<div id="historyDateEditModalBg" class="modalbg hidden" style="z-index:25000;" onclick="if(event.target===this) closeHistoryDateEdit()">
  <div class="modal" style="width:min(520px,100%);z-index:25001;">
    <h3 style="margin-top:0">Edit Order Date</h3>
    <div class="small muted" id="historyDateEditLabel" style="margin-bottom:12px">Assign a different placed date to this order.</div>
    <div class="formgrid">
      <div class="full"><label>Date<br><input id="historyDateEditInput" type="date" style="width:100%"></label></div>
      <div class="full"><label>Time<br><input id="historyTimeEditInput" type="time" style="width:100%"></label></div>
    </div>
    <div class="toolbar" style="margin-top:16px;justify-content:flex-end">
      <button id="historyDateEditCancel" type="button" onclick="closeHistoryDateEdit()">Cancel</button>
      <button id="historyDateEditSave" type="button" class="primary" onclick="saveHistoryDateEdit()">Save Date</button>
    </div>
  </div>
</div>

<div id="categoryModalBg" class="modalbg hidden">
  <div class="modal" style="width:min(380px,96vw)">
    <h3 style="margin-top:0">Assign Category</h3>
    <div class="small muted" id="categoryModalItem" style="margin-bottom:12px"></div>
    <select id="categoryModalSelect" style="width:100%;background:var(--muted);color:var(--text);border:1px solid rgba(255,255,255,.1);border-radius:8px;padding:8px 10px;font-size:13px;margin-bottom:16px">
      <option value="">— No category —</option>
      <option value="Vodka">Vodka</option>
      <option value="Gin">Gin</option>
      <option value="Tequila &amp; Mezcal">Tequila &amp; Mezcal</option>
      <option value="Whiskey &amp; Bourbon">Whiskey &amp; Bourbon</option>
      <option value="Rum">Rum</option>
      <option value="Brandy &amp; Cognac">Brandy &amp; Cognac</option>
      <option value="Liqueur">Liqueur</option>
      <option value="Wine">Wine</option>
      <option value="Beer &amp; Cider">Beer &amp; Cider</option>
      <option value="Non-Alcoholic">Non-Alcoholic</option>
    </select>
    <div class="toolbar" style="justify-content:flex-end;gap:8px">
      <button onclick="document.getElementById('categoryModalBg').classList.add('hidden')">Cancel</button>
      <button class="primary" onclick="saveCategoryFromModal()">Save</button>
    </div>
  </div>
</div>

<div id="quickOrderModalBg" class="modalbg hidden">
  <div class="modal">
    <h3 style="margin-top:0">Quick Order</h3>
    <div class="small muted" style="margin-bottom:12px">Add all extra items from a store run, then save them together into History.</div>
    <div class="quick-order-shell">
      <div class="quick-order-card">
        <div class="quick-order-top">
          <div>
            <label>Vendor</label>
            <div class="quick-order-vendor-tabs" id="quickOrderVendorTabs"></div>
            <input id="quickOrderVendorInput" type="hidden" value="LOOP">
          </div>
          <div><label>Date<br><input id="quickOrderDateInput" class="ui-control" type="date"></label></div>
          <div><label>Time<br><input id="quickOrderTimeInput" class="ui-control" type="time"></label></div>
          <div><label>Note (optional)<br><input id="quickOrderNoteInput" class="ui-control" placeholder="Emergency store run"></label></div>
        </div>
      </div>

      <div class="quick-order-card">
        <div class="quick-order-entry">
          <div><label>Product<br>
            <input id="quickOrderProductInput" class="ui-control" list="quickOrderProductsList" placeholder="Search or type a product">
            <datalist id="quickOrderProductsList"></datalist>
          </label></div>
          <div><label>Quantity<br><input id="quickOrderQtyInput" class="ui-control" type="number" min="1" step="1" value="1"></label></div>
          <div><label>Price (optional)<br><input id="quickOrderPriceInput" class="ui-control" type="number" min="0" step="0.01" placeholder="Use item price"></label></div>
          <div><button id="quickOrderAddItemBtn" class="success ui-control" type="button" style="width:100%">Add Item</button></div>
        </div>
      </div>

      <div class="quick-order-card">
        <div class="quick-order-items-head">
          <div style="font-weight:800">Quick Order Items</div>
          <div id="quickOrderCount" class="quick-order-count">0 items</div>
        </div>
        <div class="tablewrap quick-order-table">
          <table>
            <thead><tr><th>ITEM</th><th>QTY</th><th>PRICE</th><th>TOTAL</th><th>ACTIONS</th></tr></thead>
            <tbody id="quickOrderItemsBody"></tbody>
          </table>
        </div>
      </div>

      <div class="vendor-placebar" style="position:static;margin-top:0;padding-top:0">
        <div class="vendor-subtotal">
          <div>
            <div class="label">Quick Order Subtotal</div>
            <div class="amount" id="quickOrderSubtotalAmount">$0.00</div>
          </div>
        </div>
        <div class="toolbar" style="margin-left:auto;gap:12px">
          <button id="quickOrderCancelBtn" type="button" class="ui-control">Cancel</button>
          <button id="quickOrderSaveBtn" class="success ui-control" type="button">Save Quick Order</button>
        </div>
      </div>
    </div>
  </div>
</div>`;
  var aqui = document.currentScript;
  aqui.insertAdjacentHTML('beforebegin', HTML);
  aqui.remove();
})();
