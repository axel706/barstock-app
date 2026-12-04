// ── Abrir y cerrar secciones (bsOpenSection, bsCloseSection…) ────────
//
// Movido TAL CUAL desde un <script> escrito dentro de index.html (bloque 10
// del mapa de docs/plan-index.md, fase 2: mover sin cambiar). Lo usan el
// teléfono y el escritorio (desk-shell, count-loading y otros llaman a
// bsOpenSection), así que no es de desk-shell, que además carga después:
// va en el suyo, en el MISMO sitio donde estaba el bloque, con sus
// escuchas de 'load' y de scroll puestas en el mismo orden. Si algo de
// dentro está raro, se apunta en el plan y se arregla aparte.

(function(){
  // Scroll to section
  window.bsScrollTo = function(id) {
    const el = document.getElementById(id);
    if (!el) return;
    const header = document.getElementById('bsHeader') || document.querySelector('.bs-header');
    const headerH = header ? header.offsetHeight : 80;
    const top = el.getBoundingClientRect().top + window.scrollY - headerH - 8;
    window.scrollTo({ top, behavior: 'smooth' });
  };

  // ── Que pastilla se enciende ──────────────────────────────────────
  //
  // La seccion abierta lleva .bs-active-section. Eso es todo: se
  // pregunta cual la tiene y se enciende su pastilla.
  //
  // Antes esto se decidia MIDIENDO donde caia cada seccion en la
  // pantalla, como si se pudiera bajar por todas de una en una. Pero
  // app.css:2402 esconde todas las .section-card sin condicion y solo
  // enseña la activa, asi que las demas median top: 0 — y cero siempre
  // pasa la prueba de "esta por encima de la cabecera". Ganaba la ultima
  // pastilla oculta de la fila: estando en Admin se encendia Pour-IQ, y
  // estando en cualquier otra se encendia Admin.
  //
  // Ademas solo se recalculaba al hacer scroll. Entrar en una seccion
  // corta, sin barra de desplazamiento, dejaba encendida la anterior.
  function updateActiveTab() {
    const open = document.querySelector('.card.section-card.bs-active-section');
    document.querySelectorAll('.bs-nav-tab').forEach(btn => {
      btn.classList.toggle('active',
        !!open && open.id === btn.dataset.section + 'Section');
    });
  }

  // Collapse on scroll
  // Focus mode functions
  window.bsOpenSection = function(name) {
    const wrap = document.querySelector('.wrap');
    wrap.classList.add('bs-focus-mode');
    document.querySelectorAll('.card.section-card').forEach(el => el.classList.remove('bs-active-section'));
    const target = document.getElementById(name + 'Section');
    if (target) {
      target.classList.add('bs-active-section');
      target.appendChild(bsMiniNav);
    }

    // Consumption Match nace vacio y se pinta al entrar. Estaba escrito
    // en el onclick de su tarjeta de portada, asi que llegar por la
    // pastilla del header abria una seccion en blanco.
    if (name === 'consumption' && window.BarStockConsumptionMatch) {
      window.BarStockConsumptionMatch.render();
    }

    updateActiveTab();
    if (typeof setSectionCollapsed === 'function') setSectionCollapsed(name, false);
    const backBtn = document.getElementById('bsNavBackBtn');
    if (backBtn) { backBtn.style.display = 'inline-flex'; backBtn.onclick = bsCloseSection; }
    window.scrollTo({top:0, behavior:'smooth'});

    // Auto-enter focus mode when navigating while in focus mode
    if (_focusSectionId) {
      const nameToId = {
        'inventory': 'inventorySection', 'vendor': 'vendorSection',
        'history': 'historySection', 'noMatch': 'noMatchSection',
        'costReport': 'costReportSection',
          'consumption': 'consumptionSection',
        'pourIq': 'pourIqSection'
      };
      const newId = nameToId[name];
      if (newId && newId !== _focusSectionId) {
        exitFocusMode();
        setTimeout(() => {
          const newLabel = document.querySelector('#' + newId + ' .focus-max-btn')?.dataset.label || name;
          enterFocusMode(newId, newLabel);
        }, 100);
      }
    }
  };

  window.bsCloseSection = function() {
    const wrap = document.querySelector('.wrap');
    wrap.classList.remove('bs-focus-mode');
    document.querySelectorAll('.card.section-card').forEach(el => el.classList.remove('bs-active-section'));
    const backBtn = document.getElementById('bsNavBackBtn');
    if (backBtn) backBtn.style.display = 'none';
    updateActiveTab();   // en la portada no hay seccion abierta: ninguna encendida
    window.scrollTo({top:0, behavior:'smooth'});
  };

  const bsFocusBack = null;

  // Mini nav
  const bsMiniNav = document.createElement('div');
  bsMiniNav.className = 'bs-focus-mininav';
  const miniSections = [
    {id:'inventory', icon:'ti-package', label:'Inventory'},
    {id:'vendor', icon:'ti-shopping-cart', label:'Orders'},
    {id:'history', icon:'ti-history', label:'History'},
    {id:'noMatch', icon:'ti-alert-circle', label:'Unmatched'},
    {id:'costReport', icon:'ti-chart-bar', label:'Costs'},
    {id:'consumption', icon:'ti-chart-histogram', label:'Variance'},
    {id:'pourIq', icon:'ti-brain', label:'Pour-IQ™'},
    // Admin lleva id de elemento para que auth.js pueda mostrarlo. Nace
    // oculto: si no, aparece un instante antes de que se resuelva quien
    // inicio sesion.
    {id:'admin', icon:'ti-shield-lock', label:'Admin', el:'bsAdminMiniCard', hidden:true},
  ];
  miniSections.forEach(s => {
    const el = document.createElement('div');
    el.className = 'bs-focus-minicard';
    if (s.el) el.id = s.el;
    if (s.hidden) el.style.display = 'none';
    el.innerHTML = `<i class="ti ${s.icon}" aria-hidden="true"></i><span class="bs-focus-minicard-title">${s.label}</span>`;
    el.onclick = () => {
      bsOpenSection(s.id);
      // Se dibuja al entrar, y de forma explicita. Envolver bsOpenSection
      // habria sido mas corto, pero este proyecto ya tuvo cuatro modulos
      // peleandose por sobrescribir una funcion compartida, y ganaba el
      // ultimo en cargar.
      if (s.id === 'consumption' && window.BarStockConsumptionMatch) {
        window.BarStockConsumptionMatch.render();
      }
    };
    bsMiniNav.appendChild(el);
  });

  // Update focus grid badges
  function bsUpdateFocusGrid() {
    const itemsMetric = document.getElementById('itemsMetric');
    const toOrderMetric = document.getElementById('toOrderMetric');
    const noMatchMetric = document.getElementById('noMatchMetric');
    if (itemsMetric) {
      document.getElementById('fgSub-inventory').textContent = (itemsMetric.textContent || '0') + ' items loaded';
    }
    if (toOrderMetric) {
      const n = toOrderMetric.textContent || '0';
      const badge = document.getElementById('fgBadge-inventory');
      if (badge) badge.textContent = n > 0 ? n + ' to order' : '';
    }
    if (noMatchMetric) {
      const n = noMatchMetric.textContent || '0';
      const badge = document.getElementById('fgBadge-noMatch');
      if (badge) badge.textContent = n > 0 ? n + ' pending' : '';
    }
  }
  setInterval(bsUpdateFocusGrid, 2000);
  window.addEventListener('load', bsUpdateFocusGrid);

  // ── Status row updater ─────────────────────────────────────────────────────
  window.bsUpdateStatusRow = function() {
    // Cycle + week
    const itemsBadge = document.getElementById('bsStatusItems');
    const itemsText  = document.getElementById('bsStatusItemsText');
    const pourIqBadge = document.getElementById('bsStatusPourIq');
    const pourIqText  = document.getElementById('bsStatusPourIqText');
    const rtBadge  = document.getElementById('bsStatusRealtime');
    const rtDot    = document.getElementById('bsStatusRealtimeDot');
    const rtText   = document.getElementById('bsStatusRealtimeText');

    // El chip de "Cycle open" se elimino. Leia getEffectiveWeekStart() de
    // Pour-IQ, que es su propia semana de calculo y no el ciclo del
    // negocio: por eso decia una fecha y el boton otra. El boton ya lo
    // dice, y lo dice bien.

    // Items
    const itemCount = window.state?.master?.length || 0;
    if (itemsBadge && itemsText) {
      if (itemCount > 0) {
        itemsText.textContent = itemCount + ' items';
        itemsBadge.style.display = 'inline-flex';
      } else {
        itemsBadge.style.display = 'none';
      }
    }

    // Pour-IQ status
    if (pourIqBadge && pourIqText) {
      const adjSize = window.parAdjustments?.size || 0;
      if (adjSize > 0) {
        const counts = { over: 0, under: 0, observing: 0 };
        window.parAdjustments.forEach(v => {
          if (v.status === 'observing') counts.observing++;
          else if (v.adjustment > 0) counts.under++;
          else if (v.adjustment < 0) counts.over++;
        });
        const pending = counts.over + counts.under;
        if (pending > 0) {
          pourIqText.textContent = 'Pour-IQ™ · ' + pending + ' pending';
          pourIqBadge.querySelector('.ti').style.color = '#E24B4A';
        } else if (counts.observing === adjSize) {
          pourIqText.textContent = 'Pour-IQ™ building';
          pourIqBadge.querySelector('.ti').style.color = '#EF9F27';
        } else {
          pourIqText.textContent = 'Pour-IQ™ on track';
          pourIqBadge.querySelector('.ti').style.color = '#1D9E75';
        }
        pourIqBadge.style.display = 'inline-flex';
      } else {
        pourIqBadge.style.display = 'none';
      }
    }

    // Realtime
    if (rtBadge && rtDot && rtText) {
      if (window.__barstockInventoryRealtimeBooted) {
        rtDot.className = 'bs-status-dot bs-status-dot-green';
        rtText.textContent = 'Realtime live';
        rtBadge.style.display = 'inline-flex';
      } else {
        rtBadge.style.display = 'none';
      }
    }
  };

  setInterval(window.bsUpdateStatusRow, 3000);
  window.addEventListener('load', () => setTimeout(window.bsUpdateStatusRow, 2000));

  window.bsUpdatePourIqBadge = function(overCount, underCount) {
    const total = (overCount || 0) + (underCount || 0);
    const badge = document.getElementById('fgBadge-pourIq');
    const sub = document.getElementById('fgSub-pourIq');
    if (badge) badge.textContent = total > 0 ? total + ' pending' : '';
    if (sub) sub.textContent = total > 0 ? total + ' adjustments ready' : 'Par level intelligence';
  };

  // Cada pastilla ya sabe a donde va: la posicion no decide nada.
  document.querySelectorAll('.bs-nav-tab').forEach(btn => {
    btn.onclick = () => bsOpenSection(btn.dataset.section);
  });

  window.addEventListener('scroll', () => {
    const header = document.querySelector('.bs-header');
    if (!header) return;
    if (window.scrollY > 60) {
      header.classList.add('collapsed');
      header.style.marginBottom = '80px';
    } else {
      header.classList.remove('collapsed');
      header.style.marginBottom = '40px';
    }
    updateActiveTab();
  }, { passive: true });
})();

// ── El modo focus de una sección ──────────────────────────────────────
//
// Salió TAL CUAL del bloque grande de index.html (fase 2 de
// docs/plan-index.md): el botón de maximizar de cada sección
// (toggleFocusMode, con su seguro de 300 ms) y entrar y salir. Va aquí,
// con bsOpenSection, que lo usa al cambiar de sección estando en focus.
// Al final del archivo y no al principio da igual: nada lo llama mientras
// carga (sólo un clic, o bsOpenSection, que se llama después). Lo congela
// el grupo 6j de tools/test-index-cuentas.js.

// ── Focus Mode ───────────────────────────────────────────────────────────────
let _focusSectionId = null;
let _focusSectionBody = null;
let _focusSectionNext = null;
let _focusSectionParent = null;

let _focusTransitioning = false;
function toggleFocusMode(sectionId, label) {
  if (_focusTransitioning) return;
  _focusTransitioning = true;
  setTimeout(() => { _focusTransitioning = false; }, 300);
  const prev = _focusSectionId;
  if (prev) {
    exitFocusMode();
  }
  if (prev !== sectionId) {
    enterFocusMode(sectionId, label);
  }
}
window.toggleFocusMode = toggleFocusMode;



function enterFocusMode(sectionId, label) {
  const section = document.getElementById(sectionId);
  if (!section) return;
  _focusSectionId = sectionId;

  const overlay = document.getElementById('focusModeOverlay');
  const content = document.getElementById('focusModeContent');
  const labelEl = document.getElementById('focusModeLabel');

  const body = section.querySelector('.section-body');
  if (!body) return;

  // Save position so we can restore it exactly
  if (labelEl) labelEl.textContent = label;

  // Hide header and all other wrap siblings
  const bsHeader = document.querySelector('.bs-header');
  if (bsHeader) bsHeader.style.display = 'none';
  const wrap = document.querySelector('.wrap');
  if (wrap) {
    Array.from(wrap.children).forEach(el => {
      if (el.id !== sectionId) { el.dataset.fh = '1'; el.style.display = 'none'; }
    });
  }

  // Swap button to minimize — blue + inverted arrows
  const maxBtn = section.querySelector('.focus-max-btn');
  if (maxBtn) {
    maxBtn.innerHTML = '<i class="ti ti-viewport-wide" aria-hidden="true" style="font-size:16px;transform:scaleX(-1);display:inline-block"></i>';
    maxBtn.title = 'Exit focus mode';
    maxBtn.style.background = '#0284c7';
    maxBtn.style.borderColor = '#0284c7';
    maxBtn.style.color = '#ffffff';
  }

  // Expand section to fill screen
  section.style.position = 'fixed';
  section.style.inset = '0';
  section.style.zIndex = '8000';
  section.style.borderRadius = '0';
  section.style.overflowY = 'auto';
  section.style.margin = '0';
  document.body.style.overflow = 'hidden';
}
window.enterFocusMode = enterFocusMode;

function exitFocusMode() {
  const section = _focusSectionId ? document.getElementById(_focusSectionId) : null;
  if (section) {
    section.style.position = '';
    section.style.inset = '';
    section.style.zIndex = '';
    section.style.borderRadius = '';
    section.style.overflowY = '';
    section.style.margin = '';
    const btn = section.querySelector('.focus-max-btn');
    if (btn) {
      btn.innerHTML = '<i class="ti ti-viewport-wide" aria-hidden="true" style="font-size:18px"></i>';
      btn.title = 'Focus mode';
      btn.style.background = '';
      btn.style.borderColor = '';
      btn.style.color = '';
    }
  }
  const bsHeader = document.querySelector('.bs-header');
  if (bsHeader) bsHeader.style.display = '';
  document.querySelectorAll('[data-fh]').forEach(el => { el.style.display = ''; delete el.dataset.fh; });
  document.body.style.overflow = '';
  _focusSectionId = null;
}
window.exitFocusMode = exitFocusMode;
