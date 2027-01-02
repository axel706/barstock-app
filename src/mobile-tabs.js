(() => {
  if (window.BarStockMobileTabs) return;

  // ── Las pestañas que apuntan a pantallas que ya existen ──────────────
  //
  // Inventory y Orders no se reescriben: se abren con bsOpenSection, la
  // misma funcion que usa el escritorio. Una segunda forma de abrir una
  // seccion es una segunda forma de que se desincronice.
  //
  // "More" es una hoja con el resto. Siete pastillas en una tira que se
  // desborda es lo que habia; cuatro pestañas y un cajon es lo que cabe
  // en un pulgar.
  //
  // Este archivo es SOLO registro. Añadir una pestaña se hace aqui y en
  // ningun otro sitio.

  // ── Lo que NO está aquí, y por qué ───────────────────────────────────
  //
  // Costs volvió el 2026-12-12 con su pantalla (mobile-costs.js), y va
  // aparte de MAS como Transfers.
  //
  // Pour·IQ volvió el 2026-12-13 con su pantalla (mobile-pouriq.js):
  // la revisión una por una al frente.
  //
  // Unmatched y Variance abrían la sección del escritorio tal cual:
  // tablas de ocho columnas dentro de un teléfono.
  // Se podía entrar, pero no se podía usar.
  //
  // Una entrada que lleva a algo inservible es peor que no tenerla: la
  // pruebas, no funciona, y a partir de ahí dudas del resto del menú.
  // Vuelven en cuanto cada una tenga pantalla propia, como History.
  const MAS = [];

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c =>
    ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));

  function montarMas(host) {
    // Sin encabezado propio: el logo lo pinta el armazón, fijo y en
    // todas las pantallas.
    host.innerHTML = `
      <div class="m-lab">EVERYTHING ELSE</div>
      <div class="m-list">
        <!-- Cambiar entre BarStock y HouStock (mobile-houstock.js): lo
             mismo que dejar pulsado el logo, para quien no lo sepa. Sólo
             sale con los dos lados. -->
        <button type="button" class="m-item" id="mMoreLado" hidden></button>
        <!-- History e Invoices ya no están aquí: viven dentro de
             Orders, en su segmentado. Dejarlas también en esta lista
             serían dos puertas a la misma habitación, y la segunda
             envejece hasta llevar a otro sitio. -->
        ${MAS.map(m => `
          <button type="button" class="m-item" data-sec="${esc(m.id)}">
            <i class="ti ${esc(m.icon)}" aria-hidden="true"></i>
            <span class="m-item-t">${esc(m.label)}</span>
            <i class="ti ti-chevron-right m-chev" aria-hidden="true"></i>
          </button>`).join('')}
        <!-- Notifications (Axel, 2026-12-13): la campana de la banda pasó
             a ser el botón de Pour·IQ, y las notificaciones viven aquí,
             las primeras, con el número de lo que hay sin leer (lo pinta
             mobile-notif.js). Abre el mismo panel de siempre. -->
        ${window.BarStockMobileNotif ? `
        <button type="button" class="m-item" id="mMoreNotif">
          <i class="ti ti-bell" aria-hidden="true"></i>
          <span class="m-item-t">Notifications</span>
          <span class="m-item-n" id="mMoreNotifN" hidden></span>
          <i class="ti ti-chevron-right m-chev" aria-hidden="true"></i>
        </button>` : ''}
        <!-- Setup de una locación nueva (mobile-alta.js): sólo mientras no
             haya un conteo cerrado. Se monta siempre y se enseña o esconde
             desde allí, porque More se monta una vez y el "¿es nueva?" llega
             después. -->
        <button type="button" class="m-item" id="mMoreAlta"${window.BarStockMobileAlta && window.BarStockMobileAlta.pendiente() ? '' : ' hidden'}>
          <i class="ti ti-rocket" aria-hidden="true"></i>
          <span class="m-item-t">Setup</span>
          <i class="ti ti-chevron-right m-chev" aria-hidden="true"></i>
        </button>
        <!-- Transfers (Axel, 2026-11-18, lámina B): su sección, con el
             número de lo que espera que esta locación lo confirme. -->
        ${window.BarStockMobileTransfers && window.BarStockTransfers && window.BarStockTransfers.puede() ? `
        <button type="button" class="m-item" id="mMoreTrf">
          <i class="ti ti-arrows-exchange" aria-hidden="true"></i>
          <span class="m-item-t">Transfers</span>
          <span class="m-item-n" id="mMoreTrfN"></span>
          <i class="ti ti-chevron-right m-chev" aria-hidden="true"></i>
        </button>` : ''}
        <!-- Costs (Axel, 2026-12-12): ya tiene pantalla propia
             (mobile-costs.js). Es todo dinero: sin "Money", no sale. -->
        ${window.BarStockMobileCosts && window.BarStockMobileCosts.puede() ? `
        <button type="button" class="m-item" id="mMoreCost">
          <i class="ti ti-receipt-2" aria-hidden="true"></i>
          <span class="m-item-t">Costs</span>
          <i class="ti ti-chevron-right m-chev" aria-hidden="true"></i>
        </button>` : ''}
        <!-- Pour·IQ (Axel, 2026-12-13): pantalla propia, con lo que
             espera revisión al lado, como Transfers. -->
        ${window.BarStockMobilePourIq && window.BarStockMobilePourIq.puede() ? `
        <button type="button" class="m-item" id="mMorePiq">
          <i class="ti ti-brain" aria-hidden="true"></i>
          <span class="m-item-t">Pour·IQ</span>
          <span class="m-item-n" id="mMorePiqN" hidden></span>
          <i class="ti ti-chevron-right m-chev" aria-hidden="true"></i>
        </button>` : ''}
        <!-- Trends (Axel, 2026-12-25, lámina): qué sube y qué tiene
             temporada, justo debajo de Pour·IQ. El número es lo que empezó
             a subir desde la última vez que se abrió. Sin datos no sale:
             More se monta una vez, así que se enseña desde el oyente. -->
        ${window.BarStockMobileTrends && window.BarStockTendencias ? `
        <button type="button" class="m-item" id="mMoreTrd"${window.BarStockMobileTrends.hayDatos() ? '' : ' hidden'}>
          <i class="ti ti-trending-up" aria-hidden="true"></i>
          <span class="m-item-t">Trends</span>
          <span class="m-item-n" id="mMoreTrdN" hidden></span>
          <i class="ti ti-chevron-right m-chev" aria-hidden="true"></i>
        </button>` : ''}
        <!-- Lo que se usa de Groceries, sólo en HouStock: su Trends. Lo
             enseña y esconde mobile-houstock.js. -->
        <button type="button" class="m-item" id="mMoreUso" hidden>
          <i class="ti ti-trending-up" aria-hidden="true"></i>
          <span class="m-item-t">Usage</span>
          <span class="m-item-n" id="mMoreUsoN" hidden></span>
          <i class="ti ti-chevron-right m-chev" aria-hidden="true"></i>
        </button>
        <button type="button" class="m-item" id="mMoreSet">
          <i class="ti ti-settings" aria-hidden="true"></i>
          <span class="m-item-t">Settings</span>
          <i class="ti ti-chevron-right m-chev" aria-hidden="true"></i>
        </button>
      </div>

      <!-- El centro de versiones (version-center.js): qué build tiene
           este teléfono —el número va escondido en él— y qué trae. -->
      <div class="m-vc-wrap" id="mVerCenter"></div>

      <!-- Salir vive aquí porque el botón del escritorio está dentro de
           .wrap, y .wrap se esconde mientras hay pantalla propia: desde
           el teléfono no había ninguna forma de cerrar sesión.
           Separado del resto y en rojo: no es una sección más. -->
      <div class="m-list m-list-end">
        <button type="button" class="m-item m-item-out" id="mMoreOut">
          <i class="ti ti-logout" aria-hidden="true"></i>
          <span class="m-item-t">Log out</span>
        </button>
      </div>
`;

    // History tiene pantalla propia en el teléfono: la del escritorio
    // es una tabla que en un móvil no se puede leer. Va aparte de MAS
    // porque no abre una sección, abre una pantalla del armazón.
    if (window.BarStockMobileHouStock) window.BarStockMobileHouStock.filaMore(host);
    const vc = host.querySelector('#mVerCenter');
    if (vc && window.BarStockVersionCenter) window.BarStockVersionCenter.montar(vc);

    const notif = host.querySelector('#mMoreNotif');
    if (notif) {
      notif.onclick = () => { if (window.BarStockMobileNotif) window.BarStockMobileNotif.abrir(); };
      // La lista puede haber llegado antes que More: el número de ahora.
      const N = window.BarStockMobileNotif;
      const el = host.querySelector('#mMoreNotifN');
      const k = N && N.cuantos ? N.cuantos() : 0;
      if (el) { el.textContent = k ? String(k) : ''; el.hidden = !k; }
    }

    const alta = host.querySelector('#mMoreAlta');
    if (alta) alta.onclick = () => { if (window.BarStockMobileAlta) window.BarStockMobileAlta.abrir(); };

    const trf = host.querySelector('#mMoreTrf');
    if (trf) {
      trf.onclick = () => { if (window.BarStockMobile) window.BarStockMobile.ir('transfers'); };
      // El número llega cuando transfer-confirm termina de leer.
      const num = () => {
        const el = host.querySelector('#mMoreTrfN');
        const k = window.BarStockMobileTransfers.pendientes();
        if (el) { el.textContent = k ? String(k) : ''; el.hidden = !k; }
      };
      num();
      const TC = window.BarStockTransferConfirm;
      if (TC && TC.cargar) Promise.resolve(TC.cargar()).then(num);
      if (TC && TC.alCambiar && !montarMas._oyente) { montarMas._oyente = true; TC.alCambiar(() => { const h = document.querySelector('.m-screen[data-screen="more"]'); if (h && h.querySelector('#mMoreTrfN')) { const k = window.BarStockMobileTransfers.pendientes(); const el = h.querySelector('#mMoreTrfN'); el.textContent = k ? String(k) : ''; el.hidden = !k; } }); }
    }

    const cost = host.querySelector('#mMoreCost');
    if (cost) cost.onclick = () => { if (window.BarStockMobile) window.BarStockMobile.ir('costs'); };

    const piq = host.querySelector('#mMorePiq');
    if (piq) {
      piq.onclick = () => { if (window.BarStockMobile) window.BarStockMobile.ir('pouriq'); };
      // Cuántos esperan revisión esta semana; el inventario puede llegar
      // después que esta hoja, por eso también al cambiar.
      const numP = () => {
        const h = document.querySelector('.m-screen[data-screen="more"]') || host;
        const el = h.querySelector('#mMorePiqN');
        const P = window.PourIqSection;
        if (!el || !P || !P.datos) return;
        const c = P.datos().counts;
        const k = (c.over || 0) + (c.under || 0);
        el.textContent = k ? String(k) : ''; el.hidden = !k;
      };
      numP();
      const P = window.PourIqSection;
      if (P && P.alCambiar && !montarMas._oyentePiq) { montarMas._oyentePiq = true; P.alCambiar(numP); }
    }

    const trd = host.querySelector('#mMoreTrd');
    if (trd) {
      const TR = window.BarStockTendencias;
      trd.onclick = () => window.BarStockMobileTrends.abrir();
      const numT = () => {
        const h = document.querySelector('.m-screen[data-screen="more"]') || host;
        const fila = h.querySelector('#mMoreTrd'), el = h.querySelector('#mMoreTrdN');
        if (!fila || !el) return;
        fila.hidden = !window.BarStockMobileTrends.hayDatos();
        const k = TR.sinVer();
        el.textContent = k ? String(k) : ''; el.hidden = !k;
      };
      numT();
      if (!montarMas._oyenteTrd) { montarMas._oyenteTrd = true; TR.alCambiar(numT); }
      TR.cargar().catch(() => {});
    }

    const set = host.querySelector('#mMoreSet');
    if (set) set.onclick = () => {
      if (window.BarStockMobileSettings && window.BarStockMobile) {
        window.BarStockMobile.ir('settings');
        return;
      }
      if (typeof window.openSettingsModal === 'function') window.openSettingsModal();
    };

    const out = host.querySelector('#mMoreOut');
    if (out) out.onclick = async () => {
      // Se pregunta: cerrar sesión por un roce del pulgar, con un conteo
      // a medias, es de las pocas cosas de esta app que cuestan trabajo
      // de verdad deshacer.
      const D = window.BarStockDialog;
      const ok = (D && D.confirmar)
        ? await D.confirmar({
            titulo: 'Log out of BarStock?',
            cuerpo: 'You will have to sign in again on this phone.',
            ok: 'Log out', cancelar: 'Stay', peligro: true
          })
        : window.confirm('Log out of BarStock?');
      if (!ok) return;
      const A = window.BarStockAuth;
      if (A && typeof A.logout === 'function') A.logout();
    };
  }

  // ── TEMPORAL ─────────────────────────────────────────────────────────
  //
  // Hay un hueco oscuro bajo la barra de pestañas que aparece sólo con
  // poco contenido. Hay tres explicaciones posibles y desde fuera del
  // teléfono no se distinguen: que viewport-fit=cover no aplique, que
  // la caja de los elementos fijos excluya la franja del gesto, o que
  // la barra no esté fija en absoluto. Cada una se arregla distinto.
  // Esto mide las tres de una vez. Se borra en cuanto se sepa.
  function registrar() {
    const M = window.BarStockMobile;
    if (!M) return;
    // Inventory ya NO apunta a la seccion del escritorio: tiene
    // pantalla propia en mobile-inventory.js. Si ese archivo no cargara,
    // esta pestaña no existe y es mejor asi — una pestaña que abre una
    // tabla de ocho columnas en un telefono no es un respaldo, es un
    // callejon.
    // Orders tampoco apunta ya a la seccion del escritorio: tiene
    // pantalla propia en mobile-orders.js.
    M.register({ id: 'more',      icon: 'ti-dots',          label: 'More',      tab: true, orden: 50, lado: 'ambos', hou: {}, mount: montarMas });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', registrar);
  else registrar();

  window.BarStockMobileTabs = { MAS };
})();
