// ── El login, su HTML ────────────────────────────────────────────────────
//
// #authOverlay, la tarjeta de entrar: Email | PIN (pin-login.js), Sign up
// y Reset password (auth.js). Va justo antes de la cortina de cambio de
// locación, que sigue escrita en el index porque tiene que pintarse antes
// que nada.
//
// Salió TAL CUAL de index.html (fase 4 de docs/plan-index.md). Este
// <script> va en el index justo donde estaba el HTML: el navegador lo corre
// al llegar ahí, el HTML queda delante de él y él se quita. El DOM es el
// mismo y en el mismo momento. Es texto entre comillas invertidas: una
// comilla invertida, una barra invertida o un "${" van escapados.
(function () {
  var HTML = `<div id="authOverlay">
  <div id="authCard">
    <div id="authCardBrand">
      <!-- Los dos logos (Axel, 2027-01-02, lámina "Login y emails de
           HouStock", la 1): lado a lado en el teléfono, con una raya en
           medio; en pantalla grande, uno arriba del otro (auth.css). -->
      <span class="auth-marcas">
        <span class="auth-brand-type">Bar<b class="bs-stock">Stock</b><span class="auth-brand-dot"></span><span class="auth-brand-pro">PRO</span></span>
        <i class="auth-raya" aria-hidden="true"></i>
        <span class="auth-brand-type marca-hou">Hou<b class="bs-stock">Stock</b><span class="auth-brand-dot"></span><span class="auth-brand-pro">PRO</span></span>
      </span>
    </div>
    <div id="authCardBody">
    <h2 id="authTitle">Welcome back</h2>
    <div id="authSub">Access your inventory and ordering workspace.</div>

    <!-- El aviso va ARRIBA, no debajo del pie.
         Abajo quedaba por debajo de "Sign up" y fuera de la vista con el
         teclado abierto: pulsabas Login, no pasaba nada visible y no
         había forma de enterarse de que faltaba elegir locación. Aquí
         cae en el primer sitio donde se mira al volver del botón. -->
    <div id="authMsg" role="status" aria-live="polite"></div>

    <label class="auth-label" for="authEmail">Email</label>
    <div class="auth-field">
      <input id="authEmail" type="email" autocomplete="username" placeholder="Enter your email">
    </div>

    <div id="authSignupFields" style="display:none;">
      <div class="auth-grid-2">
        <div>
          <label class="auth-label" for="authFirstName">First name</label>
          <div class="auth-field">
            <input id="authFirstName" type="text" placeholder="First name">
          </div>
        </div>
        <div>
          <label class="auth-label" for="authLastName">Last name</label>
          <div class="auth-field">
            <input id="authLastName" type="text" placeholder="Last name">
          </div>
        </div>
        <div>
          <label class="auth-label" for="authBusinessName">Business name</label>
          <div class="auth-field">
            <input id="authBusinessName" type="text" placeholder="Bar or restaurant name">
          </div>
        </div>
        <div>
          <label class="auth-label" for="authPhone">Phone</label>
          <div class="auth-field">
            <input id="authPhone" type="tel" placeholder="Phone number">
          </div>
        </div>
      </div>

      <label class="auth-label" for="authAddress">Address</label>
      <div class="auth-field">
        <input id="authAddress" type="text" placeholder="Enter the business address">
      </div>

      <label class="auth-label" for="authMessage">Message</label>
      <div class="auth-field">
        <textarea id="authMessage" rows="2" placeholder="Tell us a bit about your request"></textarea>
      </div>
    </div>

    <div id="authPasswordGroup">
      <label class="auth-label" for="authPassword">Password</label>
      <div class="auth-field">
        <input id="authPassword" type="password" autocomplete="current-password" placeholder="Enter your password">
      </div>
    </div>

    <div id="authForgot">Forgot password?</div>

    <div id="authLocationStep" style="display:none;">
      <label class="auth-label" for="authLocationSelect">Location</label>
      <div class="auth-field">
        <select id="authLocationSelect"></select>
      </div>
    </div>

    <button id="authLoginBtn">Login</button>

    <div id="authFoot"><span id="authFootLead">Don’t have an account?</span> <span id="authFootAction">Sign up</span></div>
    </div>
  </div>
</div>`;
  var aqui = document.currentScript;
  aqui.insertAdjacentHTML('beforebegin', HTML);
  aqui.remove();
})();
