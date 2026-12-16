// ── Las librerías de Excel, PDF y JPG: sólo cuando se usan ─────────────
//
// xlsx, jspdf (con su autotable) y html2canvas iban en el <head> como
// <script> normales: ~1 MB que el teléfono bajaba y compilaba en CADA
// arranque, antes de pintar nada, y que el `load` de la página esperaba.
// Casi nunca se usan (exportar una orden, un conteo, el Cost Report,
// leer el maestro). Ahora se piden la primera vez que hacen falta y se
// quedan para el resto de la sesión (Axel, 2026-12-16: "Excel y PDF
// sólo al usarlos").
//
// Quien las usa llama a `BarStockLibs.cargar('xlsx' | 'pdf' | 'canvas')`
// antes de tocarlas. Si ya están, la promesa se resuelve al momento.
// Lo SÍNCRONO de antes (exportCsv, exportLoopCsvFromRows…) usa
// `BarStockLibs.con(nombre, fn)`: con la librería ya cargada corre `fn`
// en el acto y devuelve lo mismo que antes (el clic del usuario sigue
// vivo y la descarga no la bloquea el navegador); sin ella, la pide y
// corre `fn` al llegar.
//
// `preparar(nombre)` la empieza a pedir sin esperar: lo llama quien
// abre un menú de exportar, para que al elegir PDF ya esté. En el
// teléfono la hoja de compartir del iPhone necesita el toque todavía
// fresco; si la librería tardara, entregar() cae a la descarga.
//
// Las direcciones son las MISMAS versiones de antes: no cambia nada de
// lo que se exporta.
(function () {
  'use strict';

  const CDN = 'https://cdn.jsdelivr.net/npm/';
  // Cada nombre es una lista: se cargan en orden (autotable se cuelga de
  // jsPDF y tiene que llegar después).
  const URLS = {
    xlsx: [CDN + 'xlsx@0.18.5/dist/xlsx.full.min.js'],
    pdf: [CDN + 'jspdf@2.5.1/dist/jspdf.umd.min.js', CDN + 'jspdf-autotable@3.8.2/dist/jspdf.plugin.autotable.min.js'],
    canvas: [CDN + 'html2canvas@1.4.1/dist/html2canvas.min.js']
  };
  const NOMBRE = { xlsx: 'Excel', pdf: 'PDF', canvas: 'image' };

  // ¿Ya está? Se mira lo que deja cada librería en window, no si la
  // pidió este módulo: así una prueba que pone su propio XLSX de mentira
  // no dispara una descarga.
  function lista(n) {
    if (n === 'xlsx') return !!window.XLSX;
    if (n === 'canvas') return typeof window.html2canvas === 'function';
    if (n === 'pdf') {
      const J = window.jspdf && window.jspdf.jsPDF;
      if (!J) return false;
      // Sin API es un jsPDF de mentira (las pruebas): vale. El de verdad
      // tiene API, y sin autoTable le falta su segunda mitad.
      return !J.API || typeof J.API.autoTable === 'function';
    }
    return false;
  }

  function script(url) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = url;
      s.async = false;
      // Una red que se queda colgada no avisa nunca: a los 20 s se da por
      // fallida y el siguiente clic lo vuelve a intentar.
      const t = setTimeout(() => reject(new Error('tardó demasiado ' + url)), 20000);
      s.onload = () => { clearTimeout(t); resolve(); };
      s.onerror = () => { clearTimeout(t); s.remove(); reject(new Error('no cargó ' + url)); };
      document.head.appendChild(s);
    });
  }

  const enCurso = {};
  function cargar(n) {
    if (!URLS[n]) return Promise.reject(new Error('Unknown library: ' + n));
    if (lista(n)) return Promise.resolve();
    if (enCurso[n]) return enCurso[n];
    // Lo que ya esté (jsPDF sin autotable) no se vuelve a pedir.
    const falta = URLS[n].filter((u, i) => !(n === 'pdf' && i === 0 && window.jspdf && window.jspdf.jsPDF));
    enCurso[n] = falta.reduce((p, u) => p.then(() => script(u)), Promise.resolve())
      .then(() => {
        delete enCurso[n];
        if (!lista(n)) throw new Error('falta tras cargar');
      })
      .catch(() => {
        // Se olvida el intento: el siguiente clic lo vuelve a pedir (sin
        // conexión un momento no deja la exportación rota hasta recargar).
        delete enCurso[n];
        throw new Error('The ' + NOMBRE[n] + ' library did not load. Check the connection and try again.');
      });
    return enCurso[n];
  }

  function preparar(n) {
    cargar(n).catch(() => {});
  }

  // fn corre en el acto si ya está; si no, al llegar. Un fallo al cargar
  // se dice con un aviso y en la línea de estado, como los errores de
  // exportar de siempre.
  function con(n, fn) {
    if (lista(n)) return fn();
    return cargar(n).then(fn, (e) => {
      try { if (typeof window.setStatus === 'function') window.setStatus(e.message); } catch (_) {}
      try { window.alert(e.message); } catch (_) {}
      return false;
    });
  }

  window.BarStockLibs = { cargar, preparar, con, lista, URLS };
})();
