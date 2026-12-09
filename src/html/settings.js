// ── La ventana de Settings del escritorio, su HTML ─────────────────────
//
// Salió TAL CUAL de index.html (fase 4 de docs/plan-index.md: el HTML que
// se usa pasa a su módulo, para que el index deje de ser un monolito).
// Es el #settingsModalBg de siempre, con el menú y cada panel
// (settingsPanel-…); lo que la abre y la llena sigue donde estaba
// (openSettingsModal, showSettingsPanel y cada módulo de su panel).
//
// Por qué así y no pintado por un módulo cuando se abre: así el DOM queda
// EXACTAMENTE como antes y en el mismo momento. Este <script> va justo
// donde estaba el HTML, al final del <body>; el navegador lo corre al
// llegar ahí, pone el HTML delante de él y él se quita. Quien buscaba
// estos ids (al cargar la página, al abrir Settings) los encuentra igual.
//
// Es texto entre comillas invertidas: si algún día lleva una comilla
// invertida o un "${", hay que escaparlos.
(function () {
  var HTML = `<div id="settingsModalBg" class="modalbg hidden">
  <div class="modal" style="width:min(560px,96vw)">
    <h3 style="margin-top:0" id="settingsTitle">Settings</h3>
    <div class="small muted" style="margin-bottom:16px" id="settingsSubtitle">Configuration for this location</div>

    <!-- MENU -->
    <div id="settingsMenu"></div>

    <!-- PANEL: General -->
    <div id="settingsPanel-general" class="settings-panel hidden">
      <button class="settings-back" onclick="backToSettingsMenu()">‹ Back</button>
      <div style="margin:14px 0 20px">
        <label style="display:block;margin-bottom:6px;font-weight:600">Reply-to email <span class="muted small">(optional)</span></label>
        <input id="settingsReplyToEmail" type="email" placeholder="manager@example.com" style="width:100%;margin-bottom:6px">
        <div class="small muted">When a vendor replies to an order email, the reply will go to this address. If empty, replies go to the user who sent the order.</div>
      </div>
      <div style="margin:14px 0 20px">
        <label style="display:block;margin-bottom:6px;font-weight:600">Cost report recipients <span class="muted small">(optional, separate multiple with commas)</span></label>
        <input id="settingsReportRecipients" type="text" placeholder="owner@bar.com, accountant@bar.com" style="width:100%;margin-bottom:6px">
        <div class="small muted">These emails will be pre-filled when sending the Wine &amp; Liquor Cost Report.</div>
      </div>
      <div style="display:flex;gap:10px;justify-content:flex-end">
        <button class="ui-control" onclick="closeSettingsModal()">Cancel</button>
        <button class="ui-control primary" id="settingsSaveBtn" onclick="saveSettings()">Save</button>
      </div>
    </div>

    <!-- PANEL: Sender Profile -->
    <div id="settingsPanel-senderProfile" class="settings-panel hidden">
      <button class="settings-back" onclick="backToSettingsMenu()">‹ Back</button>
      <div style="margin:14px 0 12px">
        <div class="small muted" style="margin-bottom:16px">Your information as it appears on purchase orders sent to vendors.</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px">
          <div>
            <label style="display:block;margin-bottom:4px;font-size:12px;font-weight:600">Full name</label>
            <input id="sp_name" type="text" placeholder="Axel Torres" style="width:100%">
          </div>
          <div>
            <label style="display:block;margin-bottom:4px;font-size:12px;font-weight:600">Title <span class="muted small">(optional)</span></label>
            <input id="sp_title" type="text" placeholder="General Manager" style="width:100%">
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div>
            <label style="display:block;margin-bottom:4px;font-size:12px;font-weight:600">Email</label>
            <input id="sp_email" type="email" placeholder="axel@crowninconcord.com" style="width:100%">
          </div>
          <div>
            <label style="display:block;margin-bottom:4px;font-size:12px;font-weight:600">Phone <span class="muted small">(optional)</span></label>
            <input id="sp_phone" type="text" placeholder="215-555-0198" style="width:100%">
          </div>
        </div>
      </div>
      <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:16px">
        <button class="ui-control" onclick="closeSettingsModal()">Cancel</button>
        <button class="ui-control primary" id="senderProfileSaveBtn" onclick="saveSenderProfile()">Save</button>
      </div>
    </div>

    <!-- PANEL: Order Defaults -->
    <div id="settingsPanel-orderDefaults" class="settings-panel hidden">
      <button class="settings-back" onclick="backToSettingsMenu()">‹ Back</button>
      <div style="margin:14px 0 12px">
        <div class="small muted" style="margin-bottom:10px">Each vendor keeps its own delivery details. Pick one to edit.</div>
        <div id="orderDefaultsVendorTabs" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px"></div>
        <!-- Sin esta linea el formulario no dice de quien es. Las pestanas
             estaban, pero se leian como filtro y no como "estas editando
             esto", asi que uno llena campos sin saber a donde van. -->
        <div id="orderDefaultsWho" class="od-who"></div>
        <div id="orderDefaultsForm" style="display:flex;flex-direction:column;gap:12px">
          <div style="margin-bottom:12px">
            <label style="display:block;margin-bottom:4px;font-size:12px;font-weight:600">Vendor email <span class="muted small">(pre-filled when emailing orders)</span></label>
            <input id="od_vendor_email" type="email" placeholder="orders@vendor.com" style="width:100%">
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
            <div>
              <label style="display:block;margin-bottom:4px;font-size:12px;font-weight:600">Account number <span class="muted small">(optional)</span></label>
              <input id="od_account_number" type="text" placeholder="BT-88412" style="width:100%">
            </div>
            <div>
              <label style="display:block;margin-bottom:4px;font-size:12px;font-weight:600">Rep name <span class="muted small">(optional)</span></label>
              <input id="od_rep_name" type="text" placeholder="Carlos Mendez" style="width:100%">
            </div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
            <div>
              <label style="display:block;margin-bottom:4px;font-size:12px;font-weight:600">Rep phone <span class="muted small">(optional)</span></label>
              <input id="od_rep_phone" type="text" placeholder="215-555-0198" style="width:100%">
            </div>
            <div>
              <label style="display:block;margin-bottom:4px;font-size:12px;font-weight:600">Delivery window <span class="muted small">(optional)</span></label>
              <input id="od_delivery_window" type="text" placeholder="8am – 2pm" style="width:100%">
            </div>
          </div>
          <div>
            <label style="display:block;margin-bottom:4px;font-size:12px;font-weight:600">Delivery address <span class="muted small">(optional)</span></label>
            <input id="od_delivery_address" type="text" placeholder="123 Main St, Concord, CA" style="width:100%">
          </div>
          <div>
            <label style="display:block;margin-bottom:4px;font-size:12px;font-weight:600">Special instructions <span class="muted small">(optional)</span></label>
            <input id="od_special_instructions" type="text" placeholder="Dock entrance, ring bell" style="width:100%">
          </div>
        </div>
      </div>
      <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:16px">
        <button class="ui-control" onclick="closeSettingsModal()">Cancel</button>
        <button class="ui-control primary" id="orderDefaultsSaveBtn" onclick="saveOrderDefaults()">Save</button>
      </div>
    </div>

    <!-- PANEL: Appearance -->
    <div id="settingsPanel-appearance" class="settings-panel hidden">
      <button class="settings-back-btn" onclick="showSettingsPanel(null)">‹ Back</button>

      <h4 style="margin:0 0 4px">Typeface</h4>
      <div class="small muted" style="margin-bottom:14px">Changes the app text. The logo always stays in Manrope.</div>
      <div id="fontGrid" style="display:flex;flex-direction:column;gap:8px;margin-bottom:26px"></div>

      <h4 style="margin:0 0 4px">Background</h4>
      <div class="small muted" style="margin-bottom:16px">Choose a background image for this location</div>
      <div id="bgGrid" style="display:grid;grid-template-columns:repeat(2,1fr);gap:10px;"></div>
      <div style="margin-top:16px;">
        <button id="bgRemoveBtn" class="btn-sm" style="color:var(--bad);background:transparent;border:1px solid var(--bad);border-radius:8px;padding:6px 14px;font-size:13px;cursor:pointer;">Remove background</button>
      </div>
      <div style="margin-top:26px;padding-top:20px;border-top:1px solid rgba(255,255,255,.08)">
        <h4 style="margin:0 0 4px">Sign-in screen</h4>
        <div class="small muted" style="margin-bottom:14px">The background behind the login form.</div>
        <div id="loginBgPicker"></div>
      </div>

      <div style="margin-top:16px">
        <div style="font-size:13px;font-weight:600;margin-bottom:6px">Custom image URL</div>
        <div style="font-size:12px;color:var(--sub);margin-bottom:8px">Paste any image URL (e.g. from Unsplash)</div>
        <div style="display:flex;gap:8px">
          <input id="bgCustomUrl" type="url" placeholder="https://images.unsplash.com/..." style="flex:1;font-size:13px">
          <button id="bgCustomApply" class="ui-control primary" style="white-space:nowrap;font-size:13px">Apply</button>
        </div>
      </div>
    </div>

    <!-- PANEL: Vendor Codes -->
    <div id="settingsPanel-vendorCodes" class="settings-panel hidden">
      <button class="settings-back" onclick="backToSettingsMenu()">‹ Back</button>
      <div style="margin:14px 0 12px">
        <div class="small muted" style="margin-bottom:10px">When loading a master, the app reads each product's code and assigns it to a vendor based on the term it starts with. Edit the terms or add new vendors below. "Numeric" means codes that are only digits (e.g. 12345).</div>
        <div id="vendorCodesList" style="display:flex;flex-direction:column;gap:8px;margin-bottom:10px"></div>
        <button class="ui-control" type="button" onclick="addVendorCodeRow()" style="font-size:13px">+ Add vendor</button>
      </div>
      <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:16px">
        <button class="ui-control" onclick="closeSettingsModal()">Cancel</button>
        <button class="ui-control primary" id="vendorCodesSaveBtn" onclick="saveVendorCodes()">Save</button>
      </div>
    </div>

    <!-- PANEL: Item Categories -->
    <div id="settingsPanel-categories" class="settings-panel hidden">
      <button class="settings-back-btn" onclick="showSettingsPanel(null)">‹ Back</button>
      <h4 style="margin:0 0 4px">Item Categories</h4>
      <div class="small muted" style="margin-bottom:16px">Assign a spirit category to each item for usage reports. Categories are not shown in inventory tables.</div>
      <div style="margin-bottom:10px;display:flex;gap:8px;align-items:center">
        <input id="catSettingsSearch" type="text" placeholder="Search items..." style="flex:1;background:var(--muted);color:var(--text);border:1px solid rgba(255,255,255,.1);border-radius:8px;padding:6px 10px;font-size:13px" oninput="renderCategorySettings()">
        <select id="catSettingsFilter" style="background:var(--muted);color:var(--text);border:1px solid rgba(255,255,255,.1);border-radius:8px;padding:6px 10px;font-size:13px" onchange="renderCategorySettings()">
          <option value="">All items</option>
          <option value="unassigned">Unassigned only</option>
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
      </div>
      <div id="catSettingsList" style="display:flex;flex-direction:column;gap:4px;max-height:420px;overflow-y:auto"></div>
    </div>

    <div id="settingsPanel-zones" class="settings-panel hidden">
      <button class="settings-back-btn" onclick="showSettingsPanel(null)">‹ Back</button>
      <h4 style="margin:0 0 4px">Zones</h4>
      <div class="small muted" style="margin-bottom:16px">
        Where the bottles are: main bar, closet, wine cellar. While scanning you
        pick a zone and everything you scan goes there, so later you can see
        <b>where</b> a bottle is without being at the restaurant.
        The order here is the order of the chips in the scanner, and the
        star marks the zone every new count starts in — two different
        questions, so two different controls.
        No zones means counting works exactly as it does today.
      </div>
      <div id="zonesList"></div>
      <div class="zs-actions">
        <button type="button" id="zonesAdd" class="ui-control"><i class="ti ti-plus" aria-hidden="true"></i> Add zone</button>
        <button type="button" id="zonesSave" class="success ui-control" disabled>Save zones</button>
      </div>
      <div id="zonesNote" class="zs-note"></div>
    </div>

    <div id="settingsPanel-integrations" class="settings-panel hidden">
      <button class="settings-back-btn" onclick="showSettingsPanel(null)">‹ Back</button>
      <h4 style="margin:0 0 4px">Connections</h4>
      <div class="small muted" style="margin-bottom:16px">Where your purchase data comes from.</div>

      <!-- Arriba el estado y lo que necesita tu atención. Abajo, plegado,
           el panel de diagnóstico: los nueve botones de API, el rango de
           fechas y el volcado en crudo. Nos han salvado varias veces,
           pero son herramienta, no la pantalla. -->
      <div id="meConectar"></div>
      <div id="meConexion"></div>
      <div id="meAtencion"></div>
      <div id="meCifras"></div>
      <div id="meOcultos"></div>
      <div id="meAccion"></div>

      <details id="meDiag" class="me-diag">
        <summary>Developer tools</summary>
        <div class="small muted" style="margin:10px 0 12px">
          Preguntas directas a la API de MarginEdge. Nada de lo que salga
          aquí se guarda en tu inventario.
        </div>
        <div id="meEstado" class="small" style="margin-bottom:12px"></div>
        <div id="meFechas" style="margin-bottom:12px"></div>
        <div id="meBotones" style="display:flex;gap:8px;flex-wrap:wrap"></div>
        <div id="meUnits"></div>
        <!-- Los dos sync manuales siguen aquí: el automático trae las
             facturas nuevas, pero copiar el catálogo entero de cero
             sigue siendo una operación que se lanza a mano. -->
        <div style="display:flex;gap:8px;align-items:center;margin-top:14px;flex-wrap:wrap">
          <button type="button" id="meSync" class="ui-control">Sync catalog</button>
          <button type="button" id="meSyncInv" class="ui-control">Sync invoices</button>
          <span id="meSyncNota" class="small muted"></span>
        </div>
        <div id="meSalida" style="margin-top:16px"></div>
      </details>

      <!-- El vino de Toast, emparejado con el inventario: la entrada. La
           pantalla es settingsPanel-toastWine (src/toast-wine-panel.js). -->
      <div id="twEntrada" class="tw-entrada"></div>

      <!-- Lo mismo para TripleSeat. Antes esto se preguntaba pegando
           código en la consola. Sólo lee; los ejemplos crudos traen
           datos de clientes y van plegados. -->
      <details id="tsDiag" class="me-diag">
        <summary>TripleSeat · Developer tools</summary>
        <div class="small muted" style="margin:10px 0 12px">
          Direct questions to the TripleSeat API. Read only: nothing here is saved.
        </div>
        <div id="tsCajas" class="ts-cajas"></div>
        <div id="tsBotones" class="ts-botones"></div>
        <div id="tsSalida" class="ts-salida"></div>
      </details>

      <!-- Y para Toast: las ventas del día en dinero y cómo llama Toast
           a cada trago y a sus modificadores. Antes sólo se veía pegando
           código en la consola del ordenador. Sólo lee. -->
      <details id="toastDiag" class="me-diag">
        <summary>Toast · Developer tools</summary>
        <div class="small muted" style="margin:10px 0 12px">
          Direct questions to the Toast API, for The Crown Tavern. Read only: nothing here is saved.
        </div>
        <div id="tpCajas" class="ts-cajas"></div>
        <div id="tpBotones" class="ts-botones"></div>
        <div id="tpSalida" class="ts-salida"></div>
      </details>
    </div>

    <div id="settingsPanel-toastWine" class="settings-panel hidden">
      <button class="settings-back-btn" onclick="showSettingsPanel('integrations')">‹ Connections</button>
      <div id="twBody"></div>
    </div>

    <div id="settingsPanel-mePurchases" class="settings-panel hidden">
      <button class="settings-back-btn" onclick="showSettingsPanel('integrations')">‹ Integrations</button>
      <h4 style="margin:0 0 4px">What came in</h4>
      <div class="small muted" style="margin-bottom:16px">
        The saved MarginEdge invoices, crossed with the products you matched,
        grouped by item on your shelf. Nothing here is written to your inventory:
        this is the preview before it is.
      </div>
      <div id="mepFechas"></div>
      <div id="mepBody"></div>
    </div>

    <!-- La pregunta al revés: de las facturas hacia tus botellas. Es el
         único sitio desde el que se ve un producto de MarginEdge que
         ninguna botella reclama — y por ahí se cayó una factura entera
         sin que nada lo dijera. -->
    <div id="settingsPanel-meUnclaimed" class="settings-panel hidden">
      <button class="settings-back-btn" onclick="showSettingsPanel('integrations')">‹ Connections</button>
      <h4 style="margin:0 0 4px">Arrived but unclaimed</h4>
      <div id="meuBody"></div>
    </div>

    <div id="settingsPanel-meMatch" class="settings-panel hidden">
      <button class="settings-back-btn" onclick="showSettingsPanel('integrations')">‹ Integrations</button>
      <h4 style="margin:0 0 4px">Match products</h4>
      <div class="small muted" style="margin-bottom:16px">
        Only the 13 beverage categories come through, so you won't see food or
        paper goods here. You do this once: from then on the link is by ID and
        survives a rename on either side.
      </div>
      <div id="memHead"></div>
      <div id="memBody"></div>
      <div class="small muted" style="margin-top:14px">
        Each choice saves as you make it. Close and come back whenever — nothing is lost.
      </div>
    </div>

    <div id="settingsPanel-copyPrices" class="settings-panel hidden">
      <button class="settings-back-btn" onclick="showSettingsPanel(null)">‹ Back</button>
      <h4 style="margin:0 0 4px">Copy Prices</h4>
      <div class="small muted" style="margin-bottom:16px">Copy item prices from another location to this one. Prices are matched by item name and will overwrite existing values.</div>
      <div style="margin-bottom:14px">
        <label style="font-size:13px;font-weight:600;display:block;margin-bottom:6px">Source location</label>
        <select id="copyPricesSource" style="width:100%;background:var(--muted);color:var(--text);border:1px solid rgba(255,255,255,.1);border-radius:8px;padding:8px 10px;font-size:13px">
          <option value="">Select a location...</option>
        </select>
      </div>
      <div id="copyPricesPreview" style="margin-bottom:14px;font-size:13px;color:var(--sub)"></div>
      <div style="display:flex;gap:10px;justify-content:flex-end">
        <button class="ui-control" onclick="showSettingsPanel(null)">Cancel</button>
        <button class="ui-control primary" id="copyPricesBtn" onclick="executeCopyPrices()" disabled>Copy prices</button>
      </div>
    </div>

    </div>

  </div>
</div>`;
  var aqui = document.currentScript;
  aqui.insertAdjacentHTML('beforebegin', HTML);
  aqui.remove();
})();
