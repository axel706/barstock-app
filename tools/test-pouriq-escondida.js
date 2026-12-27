// La tabla de Pour·IQ no se rehace escondida (2026-12-10).
//
// par-intelligence-section.js rehacía su tabla entera (una fila por
// producto, ~3,300 nodos) en cada aviso del inventario, con la sección
// escondida y también en el teléfono. Lo que no puede volver a pasar:
// que se dibuje sin estar a la vista, y —lo contrario— que al abrirla
// salga vieja o vacía, o que la insignia de la portada deje de ponerse
// al día.
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const leer = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

let ok = 0, mal = 0;
const prueba = (n, c, d) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (d ? '  → ' + d : '')); } };
const espera = (ms) => new Promise(r => setTimeout(r, ms));

function montar(conSeccion) {
  const html = conSeccion
    ? '<div class="card section-card" id="pourIqSection"><div id="pourIqRoot"></div></div>'
    : '<div id="pourIqRoot"></div>';
  const dom = new JSDOM('<!doctype html><body>' + html + '</body>', { url: 'https://x.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  const master = [];
  for (let i = 0; i < 12; i++) master.push({ item: 'Producto ' + i, code: 'ST' + i, vendor: 'SOUTHERN', par: 4, onHand: 2, price: 20 });
  w.state = { master };
  w.parAdjustments = new Map();
  master.forEach((r, i) => w.parAdjustments.set(r.item + '||' + r.code, {
    status: 'ready', normalWeeks: 6, avgUsed: 3, suggestedOptimal: i % 2 ? 6 : 2, currentSuggested: 4, delta: i % 2 ? 2 : -2, adjustment: i % 2 ? 2 : -2,
  }));
  w.insignia = [];
  w.bsUpdatePourIqBadge = (a, b) => w.insignia.push([a, b]);
  w.eval(leer('src/par-paso.js'));
  w.eval(leer('src/par-intelligence-section.js'));
  return w;
}

(async () => {
  console.log('\n1. Escondida, no se dibuja');
  {
    const w = montar(true);
    const root = w.document.getElementById('pourIqRoot');
    let escrituras = 0;
    new w.MutationObserver((l) => { escrituras += l.length; }).observe(root, { childList: true, subtree: true });
    w.PourIqSection.refresh();
    w.PourIqSection.refresh();
    await espera(20);
    prueba('la tabla no se toca con la sección cerrada', escrituras === 0 && root.children.length === 0, escrituras + ' cambios, ' + root.querySelectorAll('*').length + ' nodos');
    prueba('la insignia de la portada sí se pone al día', w.insignia.length === 2 && (w.insignia[1][0] + w.insignia[1][1]) > 0, JSON.stringify(w.insignia));

    console.log('\n2. Al abrirla, sale con lo último');
    w.state.master[0].item = 'Renombrado Uno';
    w.parAdjustments.set('Renombrado Uno||ST0', w.parAdjustments.get('Producto 0||ST0'));
    w.PourIqSection.refresh();
    w.document.getElementById('pourIqSection').classList.add('bs-active-section');
    await espera(20);
    prueba('se dibuja sola al ponerse .bs-active-section', root.children.length > 0, root.innerHTML.slice(0, 80));
    prueba('y con los datos del último aviso, no los del primero', /Renombrado Uno/.test(root.textContent));

    console.log('\n3. Abierta, sigue al día como siempre');
    w.state.master[1].item = 'Otro Nombre';
    w.parAdjustments.set('Otro Nombre||ST1', w.parAdjustments.get('Producto 1||ST1'));
    w.PourIqSection.refresh();
    prueba('un aviso con la sección abierta la repinta al momento', /Otro Nombre/.test(root.textContent));

    console.log('\n4. Abrirla sin nada pendiente no la rehace');
    w.document.getElementById('pourIqSection').classList.remove('bs-active-section');
    await espera(20);
    const marca = root.firstElementChild;
    w.document.getElementById('pourIqSection').classList.add('bs-active-section');
    await espera(20);
    prueba('cerrar y abrir sin avisos deja la misma tabla', root.firstElementChild === marca);
  }

  console.log('\n5. Sin la sección en la página, se pinta como antes');
  {
    const w = montar(false);
    w.PourIqSection.refresh();
    prueba('#pourIqRoot suelto se llena', w.document.getElementById('pourIqRoot').children.length > 0);
  }

  console.log(`\n${ok} ok, ${mal} mal`);
  process.exit(mal ? 1 : 0);
})();
