// ── El selector de fondos del escritorio (Settings › Appearance) ─────
//
// Movido TAL CUAL desde un <script> escrito dentro de index.html (bloque 11
// del mapa de docs/plan-index.md, 2026-12-05: mover sin cambiar). Se carga
// en el MISMO sitio donde estaba el bloque, así que su escucha del 'load'
// (que define showSettingsPanel y backToSettingsMenu) queda en el mismo
// orden que antes. Lo congela tools/test-fondo.js, que lo carga de aquí.

// ===== BACKGROUND SELECTOR =====
(function(){
  // El catálogo vive en `src/backgrounds.js`, compartido con el fondo de
  // la pantalla de entrada. Antes había dos listas escritas a mano y
  // habían divergido sin que nadie lo decidiera.
  //
  // "Default" no sale del catálogo porque no es una imagen: es quitarla.
  // Con los animados del teléfono (listaEscritorio): su miniatura es un
  // degradado (`mini`), no una imagen.
  const BACKGROUNDS = ((window.BarStockBackgrounds && (window.BarStockBackgrounds.listaEscritorio || window.BarStockBackgrounds.lista)()) || [
    { id: 'wills-bills',    label: "Will's & Bill's",    src: 'assets/backgrounds/wills-bills.jpg' },
    { id: 'jockey-bar',     label: 'The Jockey Tavern',  src: 'assets/backgrounds/jockey-bar.jpg' },
    { id: 'crown-dining',   label: 'Crown Dining',       src: 'assets/backgrounds/crown-dining.jpg' },
    { id: 'crown-lounge',   label: 'Crown Lounge',       src: 'assets/backgrounds/crown-lounge.jpg' }
  ]).concat([
    { id: 'default',        label: 'Default',            src: 'assets/bar-background.jpg' }
  ]);

  // Aplicar, cargar y guardar viven en `src/fondo.js` desde que el
  // teléfono también necesita aplicar un fondo: aquí dentro sólo podía
  // usarlas este selector, y la alternativa era copiarlas. Se mudaron tal
  // cual; los nombres de aquí son alias para no tocar lo de abajo.
  const F = window.BarStockFondo;
  const loadSavedBackground = () => F.cargar();
  const saveBackground = (src) => F.guardar(src);

  function renderBgGrid() {
    const grid = document.getElementById('bgGrid');
    if (!grid) return;
    const current = F.actual();
    grid.innerHTML = BACKGROUNDS.map(bg => `
      <div class="bg-thumb ${current === bg.src ? 'bg-thumb-active' : ''}" data-src="${bg.src}" style="
        ${bg.anim ? `background:${bg.mini};` : `background-image:url('${bg.src}');`}
        background-size:cover;
        background-position:center;
        border-radius:10px;
        height:90px;
        cursor:pointer;
        border:2px solid ${current === bg.src ? 'var(--accent)' : 'transparent'};
        position:relative;
        overflow:hidden;
      ">
        <div style="position:absolute;bottom:0;left:0;right:0;padding:4px 8px;background:rgba(0,0,0,.55);font-size:11px;font-weight:600;color:#fff;">${bg.label}${bg.anim ? ' · Animated' : ''}</div>
      </div>
    `).join('');
    grid.querySelectorAll('.bg-thumb').forEach(el => {
      el.addEventListener('click', () => {
        saveBackground(el.dataset.src);
        renderBgGrid();
      });
    });
    const removeBtn = document.getElementById('bgRemoveBtn');
    if (removeBtn) removeBtn.onclick = () => { saveBackground(null); renderBgGrid(); };

    // Custom URL input
    const urlInput = document.getElementById('bgCustomUrl');
    const urlBtn = document.getElementById('bgCustomApply');
    if (urlInput && urlBtn) {
      urlInput.value = current.startsWith('http') ? current : '';
      urlBtn.onclick = () => {
        const url = urlInput.value.trim();
        if (url) { saveBackground(url); renderBgGrid(); }
      };
    }
  }

  window.addEventListener('load', () => {
    loadSavedBackground();
    window.showSettingsPanel = function(panel) {
      const menu = document.getElementById('settingsMenu');
      const panelIds = ['general', 'vendorCodes', 'orderDefaults', 'senderProfile', 'appearance', 'categories', 'copyPrices', 'zones', 'integrations', 'meMatch', 'mePurchases', 'meUnclaimed', 'toastWine'];
      panelIds.forEach(p => {
        const el = document.getElementById('settingsPanel-' + p);
        if (el) el.classList.add('hidden');
      });
      if (panel === null) {
        if (menu) menu.classList.remove('hidden');
        if (window.BarStockSettingsHome) window.BarStockSettingsHome.render();
        return;
      }
      if (menu) menu.classList.add('hidden');
      const target = document.getElementById('settingsPanel-' + panel);
      if (target) target.classList.remove('hidden');
      if (panel === 'appearance') { renderBgGrid(); if (window.BarStockLoginBg) window.BarStockLoginBg.render(); }
      if (panel === 'categories') setTimeout(renderCategorySettings, 50);
      if (panel === 'copyPrices') setTimeout(initCopyPricesPanel, 50);

      // Registro de ganchos. Antes cada modulo se apropiaba de
      // showSettingsPanel: vendor-codes lo definia, order-defaults lo
      // envolvia, y esta linea de aqui los sobrescribia a los dos al
      // dispararse el evento load. La carga de Order Defaults nunca
      // llegaba a correr y su formulario salia vacio, sin pestanas.
      //
      // Ahora hay un solo dueno de la funcion y los modulos se apuntan
      // en la lista.
      const hook = (window.__settingsHooks || {})[panel];
      if (typeof hook === 'function') { try { hook(); } catch (e) { console.warn('settings hook', panel, e); } }
    };

    // Volver al menu siempre pasa por aqui, para que la portada se
    // redibuje. Antes lo dueno era vendor-codes, que no sabe del mosaico
    // y devolvia a un menu vacio.
    window.backToSettingsMenu = function() { window.showSettingsPanel(null); };
  });

  window.BarStockBackground = { loadSavedBackground, renderBgGrid };
})();
