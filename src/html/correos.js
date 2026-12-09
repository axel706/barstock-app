// ── Las ventanas de correo y sus avisos, su HTML ─────────────────────────
//
// El correo del reporte de costos, las ventanas de Count fix y Sales fix,
// el correo de Variance, el correo de una orden y los dos avisos de
// "enviado" (#emailCostReportSuccessOverlay, #emailOrderSuccessOverlay).
//
// Salió TAL CUAL de index.html (fase 4 de docs/plan-index.md). Este
// <script> va en el index justo donde estaba el HTML: el navegador lo corre
// al llegar ahí, el HTML queda delante de él y él se quita. El DOM es el
// mismo y en el mismo momento. Es texto entre comillas invertidas: una
// comilla invertida, una barra invertida o un "${" van escapados.
(function () {
  var HTML = `<div id="emailCostReportModalBg" class="modalbg hidden">
  <div class="modal" style="width:min(720px,96vw);max-height:92vh;overflow-y:auto;position:relative;">

    <h3 style="margin-top:0">Email Cost Report</h3>
    <div class="small muted" style="margin-bottom:16px">Wine &amp; Liquor Cost Performance Report</div>
    <label style="display:block;margin-bottom:6px;font-weight:600">To <span class="muted small">(separate multiple with commas)</span></label>
    <input id="emailCostReportTo" type="text" placeholder="manager@example.com, owner@example.com" style="width:100%;margin-bottom:12px">
    <label style="display:block;margin-bottom:6px;font-weight:600">CC <span class="muted small">(optional, separate multiple with commas)</span></label>
    <input id="emailCostReportCc" type="text" placeholder="accountant@example.com" style="width:100%;margin-bottom:16px">
    <div style="margin-bottom:20px">
      <label style="display:block;margin-bottom:6px;font-weight:600">Report preview (will be attached as PDF)</label>
      <div id="emailCostReportPreview" style="border:1px solid rgba(255,255,255,.10);border-radius:10px;padding:8px;background:rgba(255,255,255,.04);max-height:380px;overflow-y:auto;display:flex;align-items:center;justify-content:center;min-height:120px">
        <div class="small muted">Generating preview...</div>
      </div>
    </div>
    <div style="display:flex;gap:10px;justify-content:flex-end">
      <button class="ui-control" onclick="closeEmailCostReportModal()">Cancel</button>
      <button class="ui-control primary" id="emailCostReportSendBtn" onclick="sendEmailCostReport()">Send Email</button>
    </div>
  </div>
</div>

<!-- Envio del reporte de Consumption Match. Mismo esqueleto que el de
     Theoretical Usage, con ids propios: compartirlos habria hecho que
     abrir uno rellenara los campos del otro. -->
<!-- Corregir las ventas de un articulo. Compartido por Theoretical
     Usage y Consumption Match: dos dialogos distintos para lo mismo
     habrian sido la via mas rapida a que las dos pantallas dejaran de
     coincidir. -->
<!-- Corregir el conteo de cierre. Separado del de ventas a proposito:
     este toca el INVENTARIO, y mezclar las dos correcciones en un mismo
     dialogo haria facil aplicar la mecanica equivocada. -->
<div id="cfModalBg" class="modalbg hidden">
  <div class="modal" style="width:min(560px,96vw);max-height:92vh;overflow-y:auto">
    <h3 style="margin-top:0">Fix the count</h3>
    <div class="sf-head">
      <div class="sf-item" id="cfItem"></div>
      <div class="sf-origin" id="cfWeek"></div>
    </div>

    <div class="sf-section">
      <div class="sf-label">What was really on the shelf</div>
      <div class="sf-help">
        The count said <b id="cfCounted">&mdash;</b>. Enter what was actually
        there and the poured figure works itself out &mdash; it is a
        subtraction, not a number you can type.
      </div>
      <div class="sf-numrow">
        <input id="cfActual" type="number" step="0.1" min="0" placeholder="Bottles"
               oninput="window.BarStockCountFix.preview()">
        <input id="cfReason" type="text" placeholder="Why (kept with the figure)">
      </div>
    </div>

    <div class="cf-preview" id="cfPreview"></div>

    <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:16px">
      <button class="ui-control" onclick="window.BarStockCountFix.close()">Cancel</button>
      <button class="ui-control primary" id="cfSaveBtn" onclick="window.BarStockCountFix.save()">Apply</button>
    </div>
  </div>
</div>

<div id="sfModalBg" class="modalbg hidden">
  <div class="modal" style="width:min(620px,96vw);max-height:92vh;overflow-y:auto">
    <h3 style="margin-top:0">Fix sales</h3>
    <div class="sf-head">
      <div class="sf-item" id="sfItem"></div>
      <div class="sf-origin" id="sfOrigin"></div>
    </div>

    <div class="sf-section">
      <div class="sf-label">1 &middot; Link the POS line</div>
      <div class="sf-help">
        The permanent fix. Pick the line from the sales file that is really
        this product and it stays linked every cycle. Pick several if it
        sells by the glass and by the bottle &mdash; they add up.
      </div>
      <input id="sfSearch" type="text" placeholder="Search the sales file&hellip;"
             oninput="window.BarStockSalesFix.setFilter(this.value)"
             style="width:100%;margin-bottom:8px">
      <div class="sf-lines" id="sfLines"></div>
    </div>

    <div class="sf-section">
      <div class="sf-label">2 &middot; Or type the number</div>
      <div class="sf-help">
        For this cycle only, when there is no line to link: the sale was
        never rung in, or it happened outside the system.
      </div>
      <div class="sf-numrow">
        <input id="sfNumber" type="number" step="0.1" min="0" placeholder="Units sold">
        <input id="sfReason" type="text" placeholder="Why (kept with the figure)">
      </div>
    </div>

    <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:16px">
      <button class="ui-control" id="sfClearBtn" onclick="window.BarStockSalesFix.clearNumber()">Remove number</button>
      <button class="ui-control" onclick="window.BarStockSalesFix.close()">Done</button>
      <button class="ui-control primary" id="sfSaveBtn" onclick="window.BarStockSalesFix.saveNumber()">Save number</button>
    </div>
  </div>
</div>

<div id="cmEmailModalBg" class="modalbg hidden">
  <div class="modal" style="width:min(560px,96vw);max-height:92vh;overflow-y:auto;position:relative;">
    <h3 style="margin-top:0">Email Variance Report</h3>
    <div class="small muted" style="margin-bottom:16px">Selected items only, at cost</div>
    <div id="cmEmailSummary" class="small" style="margin-bottom:16px;padding:10px 12px;border-radius:10px;background:rgba(255,255,255,.05)"></div>
    <label style="display:block;margin-bottom:6px;font-weight:600">To <span class="muted small">(separate multiple with commas)</span></label>
    <input id="cmEmailTo" type="text" placeholder="manager@example.com, owner@example.com" style="width:100%;margin-bottom:12px">
    <label style="display:block;margin-bottom:6px;font-weight:600">CC <span class="muted small">(optional)</span></label>
    <input id="cmEmailCc" type="text" placeholder="accountant@example.com" style="width:100%;margin-bottom:18px">
    <div style="display:flex;gap:10px;justify-content:flex-end">
      <button class="ui-control" onclick="window.BarStockConsumptionReport.closeEmail()">Cancel</button>
      <button class="ui-control primary" id="cmEmailSendBtn" onclick="window.BarStockConsumptionReport.sendEmail()">Send</button>
    </div>
  </div>
</div>

<div id="emailOrderModalBg" class="modalbg hidden">
  <div class="modal" style="width:min(720px,96vw);max-height:92vh;overflow-y:auto;position:relative;">

    <h3 style="margin-top:0">Email Order</h3>
    <div class="small muted" id="emailOrderModalLabel" style="margin-bottom:16px"></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px">
      <div>
        <label style="display:block;margin-bottom:6px;font-weight:600">To <span class="muted small">(separate multiple with commas)</span></label>
        <input id="emailOrderTo" type="text" placeholder="vendor@example.com, buyer@example.com" style="width:100%">
      </div>
      <div>
        <label style="display:block;margin-bottom:6px;font-weight:600">Requested delivery date <span class="muted small">(optional)</span></label>
        <input id="emailOrderDeliveryDate" type="date" style="width:100%">
      </div>
    </div>
    <label style="display:block;margin-bottom:6px;font-weight:600">CC <span class="muted small">(optional, separate multiple with commas)</span></label>
    <input id="emailOrderCc" type="text" placeholder="manager@example.com, owner@example.com" style="width:100%;margin-bottom:16px">
    <!-- La nota para el proveedor. Cerrada hasta que se pide: casi
         siempre va vacía. Sale arriba en el correo, no en el PDF, y no
         se guarda en la orden (email-order.js, send-order.js). -->
    <button type="button" class="ui-control" id="emailOrderNoteAdd" style="margin-bottom:16px">+ Add a note for the vendor</button>
    <div id="emailOrderNoteBox" hidden>
      <label for="emailOrderNote" style="display:block;margin-bottom:6px;font-weight:600">Note for the vendor <span class="muted small">(optional · shows at the top of the email, not in the PDF)</span></label>
      <textarea id="emailOrderNote" rows="3" maxlength="1000" placeholder="Delivery window, back door, a substitution…" style="width:100%;margin-bottom:16px;resize:vertical;font:inherit"></textarea>
    </div>
    <div style="margin-bottom:20px">
      <label style="display:block;margin-bottom:6px;font-weight:600">Order preview (will be attached as JPG)</label>
      <div id="emailOrderPreview" style="border:1px solid rgba(255,255,255,.10);border-radius:10px;padding:8px;background:rgba(255,255,255,.04);max-height:380px;overflow-y:auto;display:flex;align-items:center;justify-content:center;min-height:120px">
        <div class="small muted">Generating preview...</div>
      </div>
    </div>
    <div style="display:flex;gap:10px;justify-content:flex-end">
      <button class="ui-control" onclick="closeEmailOrderModal()">Cancel</button>
      <button class="ui-control" id="emailOrderPreviewPdfBtn" onclick="previewOrderPdf()">Preview PDF</button>
      <button class="ui-control primary" id="emailOrderSendBtn" onclick="sendEmailOrder()">Send Email</button>
    </div>
  </div>
</div>





<div id="emailCostReportSuccessOverlay" style="position:fixed;inset:0;backdrop-filter:blur(20px) brightness(0.5);-webkit-backdrop-filter:blur(20px) brightness(0.5);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;opacity:0;pointer-events:none;transition:opacity 0.35s ease;z-index:30000;">
      <div id="emailCostReportCheckCircle" style="width:72px;height:72px;border-radius:50%;background:#22c55e;display:flex;align-items:center;justify-content:center;transform:scale(0);opacity:0;transition:transform 0.4s cubic-bezier(0.34,1.56,0.64,1) 0.15s,opacity 0.25s ease 0.15s;"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" id="emailCostReportCheckSvg"><polyline points="20 6 9 17 4 12"/></svg></div>
      <div id="emailCostReportSuccessMsg" style="font-size:15px;font-weight:500;color:#fff;opacity:0;transform:translateY(8px);transition:opacity 0.3s ease 0.55s,transform 0.3s ease 0.55s;">Cost report sent successfully</div>
      <div id="emailCostReportSuccessSub" style="font-size:13px;color:rgba(255,255,255,0.75);opacity:0;transform:translateY(8px);transition:opacity 0.3s ease 0.7s,transform 0.3s ease 0.7s;"></div>
    </div>

<div id="emailOrderSuccessOverlay" style="position:fixed;inset:0;backdrop-filter:blur(20px) brightness(0.5);-webkit-backdrop-filter:blur(20px) brightness(0.5);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;opacity:0;pointer-events:none;transition:opacity 0.35s ease;z-index:30000;">
      <div id="emailOrderCheckCircle" style="width:72px;height:72px;border-radius:50%;background:#22c55e;display:flex;align-items:center;justify-content:center;transform:scale(0);opacity:0;transition:transform 0.4s cubic-bezier(0.34,1.56,0.64,1) 0.15s,opacity 0.25s ease 0.15s;"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" id="emailOrderCheckSvg"><polyline points="20 6 9 17 4 12"/></svg></div>
      <div id="emailOrderSuccessMsg" style="font-size:15px;font-weight:500;color:#fff;opacity:0;transform:translateY(8px);transition:opacity 0.3s ease 0.55s,transform 0.3s ease 0.55s;">Order sent successfully</div>
      <div id="emailOrderSuccessSub" style="font-size:13px;color:rgba(255,255,255,0.75);opacity:0;transform:translateY(8px);transition:opacity 0.3s ease 0.7s,transform 0.3s ease 0.7s;"></div>
    </div>`;
  var aqui = document.currentScript;
  aqui.insertAdjacentHTML('beforebegin', HTML);
  aqui.remove();
})();
