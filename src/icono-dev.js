/**
 * El icono de develop (Axel, 2026-12-04, lámina "B, construction", B1).
 *
 * Con la app de producción y la de develop las dos en la pantalla de
 * inicio no se sabía cuál era cuál. Fuera de producción, el icono es el
 * PLANO de la B. (guías, arcos de compás y cotas sobre azul de plano:
 * "lo que hay detrás"), y se llama "BarStock Dev".
 *
 * Por qué así y no otro index.html: develop y producción sirven los
 * mismos archivos; lo único que los distingue es la dirección. Y va
 * justo después del favicon, antes que nada más: iOS lee el icono y el
 * nombre del <head> en el momento de "Add to Home Screen", y lo que ya
 * está instalado no cambia. Para ver el icono nuevo hay que quitar la
 * app de develop y volver a añadirla.
 *
 * Producción son las dos direcciones que la sirven; todo lo demás (las
 * Preview de Vercel, localhost) es develop.
 */
(function () {
  var PRODUCCION = ['app.barstockpro.com', 'barstock-app.vercel.app'];
  var host = String((window.location && window.location.hostname) || '').toLowerCase();
  if (PRODUCCION.indexOf(host) !== -1) return;

  // ?v por lo mismo que el de producción: Safari guarda el icono por su dirección.
  var V = '1';
  function poner(sel, attr, valor) {
    var el = document.querySelector(sel);
    if (el) el.setAttribute(attr, valor);
  }
  poner('link[rel="apple-touch-icon"]', 'href', 'assets/icons/dev/apple-touch-icon.png?v=' + V);
  poner('link[rel="manifest"]', 'href', 'manifest-dev.json');
  poner('meta[name="apple-mobile-web-app-title"]', 'content', 'BarStock Dev');
  poner('link[rel="icon"]', 'href', 'assets/icons/dev/favicon.png?v=' + V);
  document.title = 'BarStock Dev';
})();
