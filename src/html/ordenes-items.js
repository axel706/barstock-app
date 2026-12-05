// ── La ventana de lo pedido en una orden, su HTML ────────────────────────
//
// #ohItemsModal, lo que lleva una orden del historial de antes.
//
// Salió TAL CUAL de index.html (fase 4 de docs/plan-index.md). Este
// <script> va en el index justo donde estaba el HTML: el navegador lo corre
// al llegar ahí, el HTML queda delante de él y él se quita. El DOM es el
// mismo y en el mismo momento. Es texto entre comillas invertidas: una
// comilla invertida, una barra invertida o un "${" van escapados.
(function () {
  var HTML = `<div id="ohItemsModal" class="modalbg hidden">
  <div class="modal" style="width:min(700px,96vw)">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px">
      <div>
        <h3 style="margin:0" id="ohItemsModalTitle">Order Items</h3>
        <div class="small muted" id="ohItemsModalSub"></div>
      </div>
      <button onclick="document.getElementById('ohItemsModal').classList.add('hidden')" style="background:transparent;border:none;cursor:pointer;font-size:20px;color:var(--sub)"><i class="ti ti-x" aria-hidden="true"></i></button>
    </div>
    <div class="tablewrap" style="max-height:420px">
      <table>
        <thead><tr><th>Code</th><th>Item</th><th>Qty</th></tr></thead>
        <tbody id="ohItemsModalBody"></tbody>
      </table>
    </div>
  </div>
</div>`;
  var aqui = document.currentScript;
  aqui.insertAdjacentHTML('beforebegin', HTML);
  aqui.remove();
})();
