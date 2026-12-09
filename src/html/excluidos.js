// ── Excluded items y el modo focus, su HTML ──────────────────────────────
//
// #excludedItemsModalBg (los productos con la orden final en 0, con
// Restore) y #focusModeOverlay, el modo focus de las secciones de antes.
//
// Salió TAL CUAL de index.html (fase 4 de docs/plan-index.md). Este
// <script> va en el index justo donde estaba el HTML: el navegador lo corre
// al llegar ahí, el HTML queda delante de él y él se quita. El DOM es el
// mismo y en el mismo momento. Es texto entre comillas invertidas: una
// comilla invertida, una barra invertida o un "${" van escapados.
(function () {
  var HTML = `<div id="excludedItemsModalBg" class="modalbg hidden" onclick="if(event.target===this)closeExcludedModal()">
  <div class="modal" style="width:min(520px,96vw);max-height:80vh;display:flex;flex-direction:column">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px">
      <h3 style="margin:0;font-size:16px">Excluded items</h3>
      <button onclick="closeExcludedModal()" style="background:none;border:none;color:var(--sub);font-size:20px;cursor:pointer;line-height:1">&times;</button>
    </div>
    <div style="font-size:12px;color:var(--sub);margin-bottom:14px">Items with a final order of 0. Click Restore to add them back.</div>
    <div id="excludedItemsList" style="overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:8px"></div>
  </div>
</div>
<div id="focusModeOverlay" style="display:none;position:fixed;inset:0;z-index:9000;overflow-y:auto">
  <div id="focusModeBar" style="display:flex;align-items:center;justify-content:space-between;padding:10px 20px;border-bottom:1px solid rgba(255,255,255,.08);position:sticky;top:0;backdrop-filter:blur(4px);z-index:1">
    <span id="focusModeLabel" style="font-size:15px;font-weight:700"></span>
    <button onclick="exitFocusMode()" style="display:flex;align-items:center;gap:6px;padding:5px 12px;border-radius:8px;font-size:12px;font-weight:600;background:rgba(56,189,248,.1);color:#38bdf8;border:0.5px solid rgba(56,189,248,.3);cursor:pointer"><i class="ti ti-minimize" aria-hidden="true" style="font-size:13px"></i> Exit focus</button>
  </div>
  <div id="focusModeContent" style="padding:16px 20px"></div>
</div>`;
  var aqui = document.currentScript;
  aqui.insertAdjacentHTML('beforebegin', HTML);
  aqui.remove();
})();
