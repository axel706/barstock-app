// ── Las ventanas de correo y sus avisos, su HTML ─────────────────────────
//
// El correo del reporte de costos, el correo de una orden y los dos avisos
// de "enviado" (#emailCostReportSuccessOverlay, #emailOrderSuccessOverlay).
// Las ventanas de Count fix y Sales fix y el correo de Variance se fueron
// con Variance el 2026-12-12; Fix the count de Counts trae la suya.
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
