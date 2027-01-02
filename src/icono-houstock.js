/**
 * El icono y el nombre de HouStock (Axel, 2027-01-01: "si tu cuenta fue
 * creada para housestock tu app instalada es el de HouStock").
 *
 * El iPhone lee el icono y el nombre del <head> al tocar "Add to Home
 * Screen", casi siempre desde el login y antes de que nadie entre. Así que
 * la cuenta no basta; lo dice la primera de estas dos que se sepa:
 *
 *   1. Su cuenta, si ya entró en este navegador: sólo HouStock en todas sus
 *      locaciones (src/acceso.js). Con BarStock en alguna, el de BarStock.
 *   2. La dirección: /houstock. Es la misma app (vercel.json); la llevan el
 *      correo de bienvenida, el QR y el texto de "Copy name and PIN" de
 *      quien sólo tiene HouStock. El manifest también abre ahí.
 *
 * Lo que NO cubre, y no hay cómo: un icono ya puesto no cambia (hay que
 * quitar la app y volver a añadirla), y quien escribe la dirección a secas
 * y la añade antes de entrar se lleva el de BarStock.
 *
 * Va justo después de icono-dev.js: fuera de producción el icono es el
 * mismo y se llama "HouStock Dev".
 */
(function () {
  if (window.BarStockIconoHou) return;
  // ?v: Safari guarda el icono por su dirección.
  var V = '1', DIR = 'assets/icons/houstock/';
  var TODO = [
    ['link[rel="apple-touch-icon"]', 'href', DIR + 'apple-touch-icon.png?v=' + V],
    ['link[rel="manifest"]', 'href', 'manifest-houstock.json'],
    ['link[rel="icon"]', 'href', DIR + 'favicon.png?v=' + V],
    ['meta[name="apple-mobile-web-app-title"]', 'content', 'HouStock']
  ];
  var antes = null;     // lo que había, para volver si le dan BarStock

  function toca() {
    var A = window.BarStockAcceso, sabe = null;
    try { sabe = A && A.soloEnTodas ? A.soloEnTodas() : null; } catch (e) {}
    if (sabe !== null) return sabe;
    return /^\/houstock\/?$/i.test(String((window.location || {}).pathname || ''));
  }
  function poner() {
    var si = toca();
    if (si === !!antes) return;
    var valores = TODO.map(function (t) { return t[2]; }), titulo = 'HouStock Pro';
    if (si) {
      antes = { v: TODO.map(function (t) { var el = document.querySelector(t[0]); return el ? el.getAttribute(t[1]) : null; }), t: document.title };
      if (/ Dev$/.test(antes.t)) { valores[3] = 'HouStock Dev'; titulo = 'HouStock Dev'; }
    } else { valores = antes.v; titulo = antes.t; antes = null; }
    TODO.forEach(function (t, i) {
      var el = document.querySelector(t[0]);
      if (el && valores[i] != null) el.setAttribute(t[1], valores[i]);
    });
    document.title = titulo;
  }
  poner();
  try { window.BarStockAcceso.alCambiar(poner); } catch (e) {}
  window.BarStockIconoHou = { poner: poner, toca: toca };
})();
