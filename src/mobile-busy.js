(() => {
  if (window.BarStockMobileBusy) return;

  // ── Settings › Delivery › Busy weeks (fase 3) ───────────────────────
  //
  // Axel, 2026-12-14, la lámina de la fase 3 ("Sí, constrúyela"): las
  // semanas que se espera vender más, cada una con su %. Una orden que
  // tiene que durar a través de una trae un poco más (lo pinta
  // mobile-orders.js; la cuenta está en ritmo.js). Abajo, lo que los
  // conteos dicen que se usó de verdad: la semana pasada y cada semana
  // fuerte ya pasada, contra las 4 de antes. Ese número es el que se
  // propone el año siguiente para una semana del mismo nombre.
  //
  // Una pantalla de una columna, como las demás de Settings; "Add a busy
  // week" va donde Save, con su cristal, encima de las pestañas. Añadir
  // y cambiar, en la hoja de siempre (#mSheet) con ruedas.

  const R = () => window.BarStockRitmo;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PCTS = [5, 10, 15, 20, 25, 30, 35, 40, 50, 60, 75, 100, 150, 200];

  // Los nombres de siempre, con su semana: tocar uno pone el nombre y la
  // semana que le toca (la del 25 de diciembre, la del 1 de enero, la del
  // cuarto jueves de noviembre, la del 4 de julio).
  function semanaDeFecha(anio, mes, dia) { return R().lunesDe(anio + '-' + String(mes).padStart(2, '0') + '-' + String(dia).padStart(2, '0')); }
  function cuartoJueves(anio) {
    const w = new Date(Date.UTC(anio, 10, 1, 12)).getUTCDay();
    return 1 + ((4 - w + 7) % 7) + 21;
  }
  function proxima(fn, hoyLunes) {
    const anio = Number(hoyLunes.slice(0, 4));
    for (const a of [anio, anio + 1]) { const ws = fn(a); if (ws >= hoyLunes) return ws; }
    return null;
  }
  const FIJAS = [
    { n: 'Christmas week', ws: (a) => semanaDeFecha(a, 12, 25) },
    { n: 'New Year’s week', ws: (a) => semanaDeFecha(a + 1, 1, 1) },
    { n: 'Thanksgiving week', ws: (a) => semanaDeFecha(a, 11, cuartoJueves(a)) },
    { n: 'July 4th week', ws: (a) => semanaDeFecha(a, 7, 4) }
  ];

  let _host = null, _cab = null, _volver = null, _lista = null, _uso = null;

  function montar(host, cab, volver) {
    _host = host; _cab = cab; _volver = volver;
    pintar();
    Promise.all([R().semanas(), R().usoSemanal()]).then(([l, u]) => {
      _lista = l || []; _uso = u || [];
      if (_host === host && host.isConnected) pintar();
    });
  }

  function pintar() {
    const host = _host;
    if (!host || !R()) return;
    const hoy = R().diaNY(), lunes = R().lunesDe(hoy);
    const intro = 'Weeks you expect to sell more. Any order that has to last through one brings a bit more. ' +
      'After each one, BarStock measures from your counts how busy it really was and uses that next year.';
    let cuerpo;
    if (_lista == null) cuerpo = '<div class="m-empty">Loading…</div>';
    else {
      const vienen = _lista.filter(s => R().lunesDe(s.week_start) >= lunes);
      const pasadas = _lista.filter(s => R().lunesDe(s.week_start) < lunes);
      const fila = (s) => {
        const prev = R().sugeridoPara(s.name, _lista, _uso, s.week_start);
        const de = prev == null ? 'you set it' : 'last year +' + prev + '%';
        return '<button type="button" class="m-item m-bw-fila" data-bw="' + esc(s.id) + '">' +
          '<i class="ti ti-calendar-star" aria-hidden="true"></i>' +
          '<span class="m-item-t">' + esc(s.name) + '<small class="m-bw-s">' + esc(R().semanaTxt(R().lunesDe(s.week_start)) + ' · ' + de) + '</small></span>' +
          '<span class="m-bw-pct">+' + esc(s.lift_pct) + '%</span>' +
          '<i class="ti ti-chevron-right m-chev" aria-hidden="true"></i></button>';
      };
      const medida = (titulo, ws, nota) => {
        const m = R().medida(_uso, ws);
        if (!m) return '';
        const cls = m.pct >= 10 ? 'am' : m.pct <= -10 ? 'bj' : 'gr';
        return '<div class="m-item m-set-ps-fila m-bw-fila">' +
          '<i class="ti ti-chart-line" aria-hidden="true"></i>' +
          '<span class="m-item-t">' + esc(titulo) + '<small class="m-bw-s">' + esc(R().semanaTxt(ws) + ' · ' + nota) + '</small></span>' +
          '<span class="m-bw-pct ' + cls + '">' + (m.pct > 0 ? '+' : '') + m.pct + '%</span></div>';
      };
      const ultima = R().masDias(lunes, -7);
      const medidas = [medida('Last week', ultima, 'vs the 4 weeks before')]
        .concat(pasadas.slice().reverse().filter(s => R().lunesDe(s.week_start) !== ultima)
          .map(s => medida(s.name, R().lunesDe(s.week_start), 'measured · kept for next year')))
        .filter(Boolean);
      cuerpo =
        (R().sinTabla() ? '<div class="m-set-off m-bw-off">Busy weeks need a one-time database update before they can be saved.</div>' : '') +
        '<div class="m-lab">COMING UP</div>' +
        (vienen.length ? vienen.map(fila).join('') : '<div class="m-empty">No busy weeks yet.</div>') +
        (medidas.length ? '<div class="m-lab">FROM YOUR COUNTS</div>' + medidas.join('') : '');
    }
    host.innerHTML = _cab('Busy weeks', intro) + cuerpo +
      '<div class="m-tx-hueco"></div>' +
      '<button type="button" class="m-set-save" id="msSave"><i class="ti ti-plus" aria-hidden="true"></i> Add a busy week</button>';
    if (_volver) _volver();
    host.querySelectorAll('[data-bw]').forEach(b => {
      b.onclick = () => abrir((_lista || []).find(s => String(s.id) === b.dataset.bw));
    });
    const add = host.querySelector('#msSave');
    if (add) add.onclick = () => abrir(null);
  }

  function cerrar() { const h = document.getElementById('mSheet'); if (h) h.remove(); }

  function abrir(s) {
    cerrar();
    const hoy = R().diaNY(), lunes = R().lunesDe(hoy);
    const semanas = [];
    for (let i = 0; i < 56; i++) semanas.push(R().masDias(lunes, 7 * i));
    let ws = s ? R().lunesDe(s.week_start) : proxima(FIJAS[0].ws, lunes);
    if (!semanas.includes(ws)) semanas.unshift(ws);
    const pct = s ? Number(s.lift_pct) || 20 : 20;
    const h = document.createElement('div');
    h.className = 'm-sheet';
    h.id = 'mSheet';
    h.innerHTML =
      '<div class="m-sheet-bg"></div>' +
      '<div class="m-sheet-box m-ent-hoja m-bw-hoja" role="dialog" aria-label="Busy week">' +
        '<div class="m-sheet-grip"></div>' +
        '<div class="m-ent-t"><b>' + (s ? esc(s.name) : 'Add a busy week') + '</b></div>' +
        (s ? '' : '<div class="m-chips m-bw-fijas">' + FIJAS.map((f, i) => '<button type="button" class="m-chip" data-fija="' + i + '">' + esc(f.n) + '</button>').join('') + '</div>') +
        '<input type="text" id="mbwNombre" class="m-bw-nombre" maxlength="40" placeholder="Name, e.g. Christmas week" value="' + esc(s ? s.name : FIJAS[0].n) + '" aria-label="Name">' +
        '<div class="m-ent-cada">Week</div>' +
        '<div class="m-ent-ruedas m-ent-uno"><select id="mbwSemana" aria-label="Week">' +
          semanas.map(w => '<option value="' + w + '"' + (w === ws ? ' selected' : '') + '>' + esc(R().semanaTxt(w) + ', ' + w.slice(0, 4)) + '</option>').join('') +
        '</select></div>' +
        '<div class="m-ent-cada">Busier than a usual week</div>' +
        '<div class="m-ent-ruedas m-ent-uno"><select id="mbwPct" aria-label="How much busier">' +
          PCTS.map(n => '<option value="' + n + '"' + (n === pct ? ' selected' : '') + '>+' + n + '%</option>').join('') +
        '</select></div>' +
        '<div class="m-ent-nota m-bw-nota"></div>' +
        '<div class="m-ent-err" hidden></div>' +
        '<button type="button" class="m-set-save" id="mbwOk">Save</button>' +
        (s ? '<button type="button" class="m-tw-b2 m-bw-quitar" id="mbwQuitar">Remove this week</button>' : '') +
      '</div>';
    document.body.appendChild(h);
    if (window.BarStockSheet) window.BarStockSheet.enganchar(h, cerrar);
    h.querySelector('.m-sheet-bg').onclick = cerrar;

    const nombre = h.querySelector('#mbwNombre'), selS = h.querySelector('#mbwSemana'), selP = h.querySelector('#mbwPct');
    const nota = h.querySelector('.m-bw-nota');
    // Lo medido el año pasado para una semana de ese nombre, si lo hay.
    const proponer = (cambiarPct) => {
      const prev = R().sugeridoPara(nombre.value, _lista, _uso, selS.value);
      nota.textContent = prev == null
        ? 'No count from last year for this week yet, so you pick the number. After it, BarStock measures it.'
        : 'Last year your counts showed it ' + Math.abs(prev) + '% ' + (prev >= 0 ? 'busier' : 'quieter') + ' than the 4 weeks before.';
      if (cambiarPct && prev != null && prev > 0) {
        const cerca = PCTS.reduce((a, b) => (Math.abs(b - prev) < Math.abs(a - prev) ? b : a), PCTS[0]);
        selP.value = String(cerca);
      }
    };
    proponer(!s);
    nombre.oninput = () => proponer(!s);
    h.querySelectorAll('[data-fija]').forEach(b => {
      b.onclick = () => {
        const f = FIJAS[Number(b.dataset.fija)];
        nombre.value = f.n;
        const w = proxima(f.ws, lunes);
        if (w && ![...selS.options].some(o => o.value === w)) selS.insertAdjacentHTML('beforeend', '<option value="' + w + '">' + esc(R().semanaTxt(w) + ', ' + w.slice(0, 4)) + '</option>');
        if (w) selS.value = w;
        proponer(true);
      };
    });

    const err = (t) => { const e = h.querySelector('.m-ent-err'); e.textContent = t; e.hidden = !t; };
    const ok = h.querySelector('#mbwOk');
    ok.onclick = async () => {
      if (!nombre.value.trim()) { err('Give it a name.'); return; }
      const otra = (_lista || []).find(x => R().lunesDe(x.week_start) === selS.value && (!s || String(x.id) !== String(s.id)));
      if (otra) { err(otra.name + ' is already that week.'); return; }
      ok.disabled = true; ok.textContent = 'Saving…';
      const r = await R().guardarSemana({ id: s && s.id, name: nombre.value, week_start: selS.value, lift_pct: Number(selP.value) });
      ok.disabled = false; ok.textContent = 'Save';
      if (!r.ok) { err('Not saved: ' + r.error); return; }
      cerrar();
      _lista = await R().semanas();
      pintar();
    };
    const q = h.querySelector('#mbwQuitar');
    if (q) q.onclick = async () => {
      q.disabled = true;
      const r = await R().borrarSemana(s.id);
      q.disabled = false;
      if (!r.ok) { err('Not removed: ' + r.error); return; }
      cerrar();
      _lista = await R().semanas();
      pintar();
    };
  }

  window.BarStockMobileBusy = { montar };
})();
