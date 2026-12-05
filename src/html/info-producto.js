// ── La ventana de información de un producto, su HTML ────────────────────
//
// #itemInfoModalBg, la que llena item-info.js (cargado justo antes).
//
// Salió TAL CUAL de index.html (fase 4 de docs/plan-index.md). Este
// <script> va en el index justo donde estaba el HTML: el navegador lo corre
// al llegar ahí, el HTML queda delante de él y él se quita. El DOM es el
// mismo y en el mismo momento. Es texto entre comillas invertidas: una
// comilla invertida, una barra invertida o un "${" van escapados.
(function () {
  var HTML = `<div id="itemInfoModalBg" class="modalbg hidden" onclick="if(event.target===this)document.getElementById('itemInfoModalBg').classList.add('hidden')">
  <div class="modal" style="width:min(560px,96vw);max-height:85vh;display:flex;flex-direction:column">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px">
      <h3 id="itemInfoModalTitle" style="margin:0;font-size:16px"></h3>
      <button onclick="document.getElementById('itemInfoModalBg').classList.add('hidden')" style="background:none;border:none;color:var(--sub);font-size:20px;cursor:pointer">&times;</button>
    </div>
    <div id="itemInfoModalBody" style="overflow-y:auto;flex:1"></div>
  </div>
</div>`;
  var aqui = document.currentScript;
  aqui.insertAdjacentHTML('beforebegin', HTML);
  aqui.remove();
})();
